import { state } from './state.js';
import { escapeHtml } from './utils.js';

export function bindFeaturedEvents({ onAnalyticsReload }) {
  document.getElementById('admin-featured-search-input')?.addEventListener('input', () => {
    renderFeaturedManager({ onAnalyticsReload });
  });
}

export async function loadPublicDecksForFeatured({ onAnalyticsReload } = {}) {
  const { data, error } = await state.supabase
    .from('decks')
    .select('id, title, textbook_name, user_id, visibility, is_featured, featured_order, created_at')
    .eq('visibility', 'public')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    console.warn('ピックアップ単語帳の取得エラー:', error.message);
    return;
  }
  state.publicDecksList = data || [];
  renderFeaturedManager({ onAnalyticsReload });
}

export function renderFeaturedManager({ onAnalyticsReload } = {}) {
  const activeListEl = document.getElementById('admin-featured-active-list');
  const catalogEl = document.getElementById('admin-public-decks-catalog');
  const badgeEl = document.getElementById('featured-count-badge');
  if (!activeListEl || !catalogEl) return;

  const featuredDecks = state.publicDecksList
    .filter((d) => d.is_featured)
    .sort((a, b) => (b.featured_order || 0) - (a.featured_order || 0));

  if (badgeEl) badgeEl.textContent = featuredDecks.length;

  if (featuredDecks.length === 0) {
    activeListEl.innerHTML = `<p class="col-span-full text-xs text-amber-800/80 bg-white/80 p-3.5 rounded-xl border border-amber-200/70">現在ピックアップ指定されている単語帳はありません。下の一覧から「🌟 ピックアップON」を押して追加できます。</p>`;
  } else {
    activeListEl.innerHTML = featuredDecks.map((d) => {
      const author = state.profilesMap[d.user_id] || 'ユーザー';
      return `
        <div class="bg-white p-3.5 rounded-xl border border-amber-300 shadow-2xs flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="text-xs font-extrabold text-slate-900 truncate">🌟 ${escapeHtml(d.title)}</p>
            <p class="text-[11px] text-slate-500 mt-0.5">作成: ${escapeHtml(author)} / 優先度: <strong>${d.featured_order || 0}</strong></p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-feat-order-id="${d.id}" data-feat-cur-order="${d.featured_order || 0}"
              class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700">順位変更</button>
            <button type="button" data-feat-toggle-id="${d.id}" data-feat-next="false"
              class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-rose-600">解除</button>
          </div>
        </div>
      `;
    }).join('');
  }

  const kw = (document.getElementById('admin-featured-search-input')?.value || '').trim().toLowerCase();
  const filteredCatalog = kw
    ? state.publicDecksList.filter((d) =>
        (d.title || '').toLowerCase().includes(kw) ||
        (d.textbook_name || '').toLowerCase().includes(kw) ||
        (state.profilesMap[d.user_id] || '').toLowerCase().includes(kw)
      )
    : state.publicDecksList;

  if (filteredCatalog.length === 0) {
    catalogEl.innerHTML = `<p class="text-xs text-slate-400 p-6 text-center">該当する全体公開単語帳が見つかりません</p>`;
  } else {
    catalogEl.innerHTML = filteredCatalog.map((d) => {
      const author = state.profilesMap[d.user_id] || 'ユーザー';
      const isFeat = Boolean(d.is_featured);
      return `
        <div class="p-3.5 rounded-xl border ${isFeat ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200 bg-slate-50/50'} flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              ${isFeat ? `<span class="text-[10px] font-extrabold px-2 py-0.5 rounded bg-amber-500 text-white">🌟 ピックアップ中</span>` : ''}
              <p class="text-sm font-extrabold text-slate-900 truncate">${escapeHtml(d.title)}</p>
            </div>
            <p class="text-xs text-slate-500 mt-0.5">
              教科書: ${escapeHtml(d.textbook_name || '未指定')} ・ 作成者: ${escapeHtml(author)} ・ 作成日: ${new Date(d.created_at).toLocaleDateString('ja-JP')}
            </p>
          </div>
          <button type="button" data-feat-toggle-id="${d.id}" data-feat-next="${!isFeat}"
            class="px-3.5 py-2 rounded-xl text-xs font-extrabold transition shrink-0 ${
              isFeat ? 'bg-slate-200 hover:bg-slate-300 text-slate-700' : 'bg-amber-500 hover:bg-amber-600 text-white shadow-2xs'
            }">
            ${isFeat ? '解除する' : '🌟 ピックアップON'}
          </button>
        </div>
      `;
    }).join('');
  }

  document.querySelectorAll('[data-feat-toggle-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextVal = btn.dataset.featNext === 'true';
      await setDeckFeaturedStatus(btn.dataset.featToggleId, nextVal, nextVal ? 10 : 0, onAnalyticsReload);
    });
  });

  document.querySelectorAll('[data-feat-order-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const cur = btn.dataset.featCurOrder || '0';
      const input = prompt('表示優先度を入力してください（数字が大きいほど先頭に表示されます）:', cur);
      if (input === null) return;
      await setDeckFeaturedStatus(btn.dataset.featOrderId, true, parseInt(input, 10) || 0, onAnalyticsReload);
    });
  });
}

export async function setDeckFeaturedStatus(deckId, isFeatured, featuredOrder, onAnalyticsReload) {
  try {
    const { error } = await state.supabase.rpc('admin_set_deck_featured', {
      p_deck_id: deckId,
      p_is_featured: isFeatured,
      p_featured_order: featuredOrder
    });
    if (error) throw error;
    await loadPublicDecksForFeatured({ onAnalyticsReload });
    if (onAnalyticsReload) await onAnalyticsReload();
  } catch (err) {
    alert('ピックアップ更新エラー: ' + err.message);
  }
}
