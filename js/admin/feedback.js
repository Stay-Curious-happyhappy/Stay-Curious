import { state } from './state.js';
import { escapeHtml } from './utils.js';

const CATEGORY_META = {
  report:  { label: '🚨 不適切通報',     badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' },
  bug:     { label: '🐛 バグ・不具合',   badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' },
  feature: { label: '💡 機能リクエスト', badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  other:   { label: '💬 その他・感想',   badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' }
};

/**
 * 最後のやり取りがユーザー（要返信）か判定
 */
function needsAdminReply(item) {
  const replies = state.repliesByFeedback?.[item.id] || [];
  if (replies.length > 0) {
    const last = replies[replies.length - 1];
    return !last.is_admin;
  }
  return item.status === 'open' && !item.admin_reply;
}

/**
 * スレッドの最新日時（なければフィードバック作成日時）をミリ秒で返す
 */
function getLastActivityTime(item) {
  const replies = state.repliesByFeedback?.[item.id] || [];
  if (replies.length > 0) {
    return new Date(replies[replies.length - 1].created_at).getTime();
  }
  return new Date(item.created_at).getTime();
}

export function bindFeedbackEvents() {
  document.querySelectorAll('.admin-cat-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catFilter = btn.dataset.catFilter;
      state.visibleFeedbackCount = 10;
      document.querySelectorAll('.admin-cat-tab').forEach((b) => {
        const active = b.dataset.catFilter === state.catFilter;
        b.className = active
          ? 'admin-cat-tab px-3 py-1.5 rounded-xl text-xs font-extrabold bg-slate-900 text-white'
          : 'admin-cat-tab px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200';
      });
      renderFeedbackList();
    });
  });

  document.getElementById('admin-status-filter')?.addEventListener('change', (e) => {
    state.statusFilter = e.target.value;
    state.visibleFeedbackCount = 10;
    renderFeedbackList();
  });

  document.getElementById('admin-sort-select')?.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    state.visibleFeedbackCount = 10;
    renderFeedbackList();
  });
}

export function updateFeedbackKpis() {
  const openItems = state.allFeedbacks.filter((f) => f.status === 'open' || f.status === 'in_progress');
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setText('kpi-open-total', openItems.length);
  setText('kpi-open-reports', openItems.filter((f) => f.category === 'report').length);
  setText('kpi-open-bugs', openItems.filter((f) => f.category === 'bug').length);
  setText('kpi-resolved-total', state.allFeedbacks.filter((f) => f.status === 'resolved').length);
}

export function renderFeedbackList() {
  const listEl = document.getElementById('admin-feedback-list');
  if (!listEl) return;

  let filtered = [...state.allFeedbacks];
  if (state.catFilter !== 'all') {
    filtered = filtered.filter((f) => f.category === state.catFilter);
  }
  if (state.statusFilter === 'unfinished') {
    filtered = filtered.filter((f) => f.status === 'open' || f.status === 'in_progress');
  } else if (state.statusFilter === 'needs_reply') {
    filtered = filtered.filter((f) => needsAdminReply(f));
  } else if (state.statusFilter !== 'all') {
    filtered = filtered.filter((f) => f.status === state.statusFilter);
  }
  
  if (state.sortBy === 'votes') {
    filtered.sort((a, b) => (state.voteCounts[b.id] || 0) - (state.voteCounts[a.id] || 0));
  } else {
    // 要返信を優先して上に表示 → 次に最新アクティビティ（返信含む）順
    filtered.sort((a, b) => {
      const diffReply = Number(needsAdminReply(b)) - Number(needsAdminReply(a));
      if (diffReply !== 0) return diffReply;
      return getLastActivityTime(b) - getLastActivityTime(a);
    });
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">該当する項目はありません 🎉</div>`;
    return;
  }

  const limit = state.visibleFeedbackCount || 10;
  const visibleItems = filtered.slice(0, limit);
  const hasMore = filtered.length > limit;

  listEl.innerHTML = visibleItems.map((item) => {
    const cat = CATEGORY_META[item.category] || CATEGORY_META.other;
    const senderName = state.profilesMap[item.user_id] || item.user_id.slice(0, 8);
    const votes = state.voteCounts[item.id] || 0;
    const dateStr = new Date(item.created_at).toLocaleString('ja-JP');
    const replies = state.repliesByFeedback?.[item.id] || [];
    const isNeedsReply = needsAdminReply(item);

    const threadHtml = replies.map((rep) => {
      const timeStr = new Date(rep.created_at).toLocaleString('ja-JP', {
        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
      });
      if (rep.is_admin) {
        return `
          <div class="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-950 ml-4">
            <div class="flex items-center justify-between gap-2 mb-0.5">
              <span class="font-extrabold text-emerald-700">🦉 開発者（あなた）</span>
              <span class="text-[10px] text-emerald-600/80">${timeStr}</span>
            </div>
            <div class="whitespace-pre-wrap break-words">${escapeHtml(rep.message)}</div>
          </div>
        `;
      }
      return `
        <div class="rounded-xl bg-indigo-50/70 border border-indigo-200 px-3.5 py-2.5 text-xs text-slate-900">
          <div class="flex items-center justify-between gap-2 mb-0.5">
            <span class="font-extrabold text-indigo-700">👤 ${escapeHtml(senderName)}</span>
            <span class="text-[10px] text-slate-500">${timeStr}</span>
          </div>
          <div class="whitespace-pre-wrap break-words">${escapeHtml(rep.message)}</div>
        </div>
      `;
    }).join('');

    return `
      <article class="rounded-2xl border p-5 shadow-2xs space-y-4 ${
        isNeedsReply
          ? 'bg-rose-50/40 border-rose-300 ring-1 ring-rose-200'
          : 'bg-white border-slate-200'
      }">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            ${isNeedsReply ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-600 text-white animate-pulse">🔴 要返信</span>` : ''}
            <span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${cat.badgeClass}">${cat.label}</span>
            ${item.is_public_request ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-indigo-600 text-white">👍 ${votes} 票</span>` : ''}
            ${replies.length > 0 ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">💬 返信 ${replies.length}件</span>` : ''}
            <span class="text-xs font-bold text-slate-500">送信者: ${escapeHtml(senderName)}</span>
            <span class="text-xs text-slate-400">${dateStr}</span>
          </div>
          <select data-status-id="${item.id}" class="admin-status-select rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-extrabold bg-slate-50">
            <option value="open" ${item.status === 'open' ? 'selected' : ''}>⏳ 未対応 (open)</option>
            <option value="in_progress" ${item.status === 'in_progress' ? 'selected' : ''}>🔥 対応中 (in_progress)</option>
            <option value="resolved" ${item.status === 'resolved' ? 'selected' : ''}>✅ 解決・実装済み (resolved)</option>
            <option value="closed" ${item.status === 'closed' ? 'selected' : ''}>🔒 クローズ (closed)</option>
          </select>
        </div>

        <div>
          <h3 class="text-base font-extrabold text-slate-900">${escapeHtml(item.title)}</h3>
          <p class="text-sm text-slate-700 mt-1.5 whitespace-pre-wrap leading-relaxed">${escapeHtml(item.body)}</p>
        </div>

        ${item.target_id ? `
          <div class="rounded-xl bg-rose-50 border border-rose-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span class="font-extrabold text-rose-800">🚩 対象 (${escapeHtml(item.target_type || '')}):</span>
              <span class="font-bold text-rose-900 ml-1">${escapeHtml(item.target_label || item.target_id)}</span>
              <code class="ml-1 text-[11px] text-rose-600">(${escapeHtml(item.target_id)})</code>
            </div>
            ${item.target_type === 'deck' ? `
              <button type="button" data-unpublish-deck="${escapeHtml(item.target_id)}"
                class="admin-unpublish-btn px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold transition">
                🔒 この単語帳を強制非公開にする
              </button>
            ` : ''}
          </div>
        ` : ''}

        ${item.device_info ? `
          <details class="text-xs text-slate-500 bg-slate-50 rounded-xl p-2.5 border border-slate-200">
            <summary class="cursor-pointer font-bold text-slate-600">🖥️ 環境情報・URLを表示</summary>
            <p class="mt-1.5 font-mono text-[11px] break-all">URL: ${escapeHtml(item.page_url || '')}</p>
            <p class="mt-1 font-mono text-[11px] break-all">${escapeHtml(item.device_info)}</p>
          </details>
        ` : ''}

        <!-- 既存の初回返信・ステータス保存（通知ベル連動） -->
        <div class="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
          <input type="text" id="reply-input-${item.id}" value="${escapeHtml(item.admin_reply || '')}"
            placeholder="初回返信・結論コメント（保存すると相手の通知ベルに届きます）"
            class="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none">
          <button type="button" data-save-reply-id="${item.id}"
            class="admin-save-reply-btn px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shrink-0 transition">
            💬 返信＆ステータス保存
          </button>
        </div>

        <!-- スレッド返信履歴＆追記フォーム（折りたたみ式） -->
        <details class="pt-3 border-t border-slate-100">
          <summary class="cursor-pointer list-none inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 hover:text-emerald-900 select-none">
            <span>${replies.length > 0 ? `🧵 スレッドを開く（${replies.length}件）` : '🧵 スレッド返信を開く'}</span>
          </summary>
          <div class="mt-2.5 space-y-2.5">
            ${threadHtml ? `<div class="space-y-2">${threadHtml}</div>` : `<p class="text-[11px] text-slate-400">まだ追加のやり取りはありません。</p>`}
            <form class="admin-thread-reply-form flex flex-col sm:flex-row gap-2" data-feedback-id="${item.id}">
              <textarea
                rows="1"
                required
                maxlength="1000"
                placeholder="スレッドに管理者として返信する..."
                class="admin-thread-reply-input flex-1 rounded-xl border border-emerald-300 bg-emerald-50/30 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none resize-y"
              ></textarea>
              <button type="submit"
                class="shrink-0 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition">
                🦉 スレッド返信を送信
              </button>
            </form>
          </div>
        </details>
      </article>
    `;
  }).join('') + (hasMore ? `
    <div class="pt-2 text-center">
      <button type="button" id="admin-load-more-fb-btn"
        class="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-700 transition">
        以前のフィードバックをさらに表示（残り ${filtered.length - limit}件）
      </button>
    </div>
  ` : '');

  document.getElementById('admin-load-more-fb-btn')?.addEventListener('click', () => {
    state.visibleFeedbackCount = (state.visibleFeedbackCount || 10) + 10;
    renderFeedbackList();
  });

  document.querySelectorAll('.admin-status-select').forEach((sel) => {
    sel.addEventListener('change', async () => {
      await updateFeedback(sel.dataset.statusId, { status: sel.value });
    });
  });

  document.querySelectorAll('.admin-save-reply-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.saveReplyId;
      const replyVal = document.getElementById(`reply-input-${id}`).value.trim();
      const statusSel = document.querySelector(`.admin-status-select[data-status-id="${id}"]`);
      await updateFeedback(id, {
        status: statusSel ? statusSel.value : 'resolved',
        admin_reply: replyVal
      });
    });
  });

  document.querySelectorAll('.admin-thread-reply-form').forEach((form) => {
    form.addEventListener('submit', handleAdminThreadReply);
  });

  document.querySelectorAll('.admin-unpublish-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const deckId = btn.dataset.unpublishDeck;
      if (!confirm('この単語帳を全体公開から強制的に非公開（private）に変更しますか？')) return;
      try {
        const { error } = await state.supabase.rpc('admin_unpublish_deck', { p_deck_id: deckId });
        if (error) throw error;
        alert('単語帳を強制非公開にしました。');
      } catch (err) {
        alert('非公開化に失敗しました: ' + err.message);
      }
    });
  });
}

async function handleAdminThreadReply(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const feedbackId = form.dataset.feedbackId;
  const textarea = form.querySelector('.admin-thread-reply-input');
  const submitBtn = form.querySelector('button[type="submit"]');
  const message = textarea?.value.trim();
  if (!message) return;

  submitBtn.disabled = true;
  submitBtn.textContent = '送信中...';

  try {
    const { data, error } = await state.supabase
      .from('feedback_replies')
      .insert({
        feedback_id: feedbackId,
        sender_id: state.currentAdminUserId,
        is_admin: true,
        message
      })
      .select()
      .single();

    if (error) throw error;

    if (!state.repliesByFeedback) state.repliesByFeedback = {};
    if (!state.repliesByFeedback[feedbackId]) state.repliesByFeedback[feedbackId] = [];
    state.repliesByFeedback[feedbackId].push(data);

    alert('スレッドに返信を送信しました！');
    renderFeedbackList();
  } catch (err) {
    console.error('Admin thread reply error:', err);
    alert('スレッド返信の送信に失敗しました: ' + (err.message || err));
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = '🦉 スレッド返信を送信';
  }
}

async function updateFeedback(id, patch) {
  try {
    const { error } = await state.supabase.rpc('admin_update_feedback', {
      p_id: id,
      p_status: patch.status ?? null,
      p_admin_reply: patch.admin_reply ?? null
    });
    if (error) throw error;
    alert('更新しました！（解決済み・返信の場合はユーザーへ自動通知されます）');
    const target = state.allFeedbacks.find((f) => f.id === id);
    if (target) {
      if (patch.status) target.status = patch.status;
      if (patch.admin_reply !== undefined) target.admin_reply = patch.admin_reply;
    }
    updateFeedbackKpis();
    renderFeedbackList();
  } catch (err) {
    alert('更新エラー: ' + err.message);
  }
}
