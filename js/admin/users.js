export async function openUserDetailModal(userId, { onRefresh, onOpenDirectNotify }) {
  const modal = document.getElementById('admin-user-detail-modal');
  const titleEl = document.getElementById('admin-user-modal-title');
  const bodyEl = document.getElementById('admin-user-modal-body');
  if (!modal || !bodyEl) return;

  const user = state.allProfilesList.find((u) => u.id === userId);
  if (!user) return;

  const isSelf = user.id === state.currentAdminUserId;
  const isAdmin = Boolean(user.is_admin);
  const isSuspended = Boolean(user.is_suspended);

  titleEl.textContent = `🕵️ ${user.display_name || 'ユーザー'} の完全調査ビュー`;
  bodyEl.innerHTML = `<div class="py-10 text-center text-slate-400">全データを取得中...</div>`;
  modal.classList.remove('hidden');

  const [
    { data: userDecks },
    { data: userFolders },
    { data: userClasses },
    { data: recentUserLogs }
  ] = await Promise.all([
    state.supabase.from('decks').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    state.supabase.from('folders').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    state.supabase.from('classes').select('*').eq('owner_id', userId).order('created_at', { ascending: false }),
    state.supabase.from('learning_logs').select('reviewed_at, is_correct, cards(*)').eq('user_id', userId).order('reviewed_at', { ascending: false }).limit(20)
  ]);

  const decksList = userDecks || [];
  const foldersList = userFolders || [];
  const classesList = userClasses || [];
  const logsList = recentUserLogs || [];

  // クラスのメンバー数を先にまとめて取得（テーブルがある場合のみ）
  const classIds = classesList.map((c) => c.id);
  let classMembersMap = {};
  if (classIds.length > 0) {
    try {
      const { data: members } = await state.supabase
        .from('class_members')
        .select('*')
        .in('class_id', classIds);
      (members || []).forEach((m) => {
        if (!classMembersMap[m.class_id]) classMembersMap[m.class_id] = [];
        classMembersMap[m.class_id].push(m);
      });
    } catch (_) {
      // class_members テーブル名が違う場合は個別クリック時にフォールバック
    }
  }

  bodyEl.innerHTML = `
    <!-- 1. アカウント・プロフィール全情報 -->
    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          ${user.avatar_url
            ? `<a href="${escapeHtml(user.avatar_url)}" target="_blank" rel="noopener"><img src="${escapeHtml(user.avatar_url)}" class="w-14 h-14 rounded-2xl object-cover border border-slate-300"></a>`
            : `<div class="w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center text-2xl">${escapeHtml(user.avatar_emoji || '🦉')}</div>`
          }
          <div class="min-w-0 flex-1">
            <p class="text-sm font-extrabold text-slate-900">
              ${escapeHtml(user.display_name || 'ユーザー')}
              ${user.status_tag ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 ml-1">${escapeHtml(user.status_tag)}</span>` : ''}
            </p>
            <p class="text-[11px] font-mono text-slate-500 break-all">ID: ${escapeHtml(user.id)}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5 shrink-0">
          <button type="button" id="modal-direct-notify-btn"
            class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-2xs transition">
            ✉️ 個別通知
          </button>
          ${!isSelf ? `
            <button type="button" id="modal-toggle-admin-btn"
              class="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold transition">
              ${isAdmin ? '🛡️ 管理者解除' : '🛡️ 管理者付与'}
            </button>
            <button type="button" id="modal-toggle-suspend-btn"
              class="px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                isSuspended ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
              }">
              ${isSuspended ? '🔓 停止解除' : '⛔ 利用停止'}
            </button>
          ` : ''}
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
        <p><span class="text-slate-400 font-bold">1日の目標:</span> <strong>${user.daily_goal || 20}問</strong></p>
        <p><span class="text-slate-400 font-bold">登録日時:</span> ${user.created_at ? new Date(user.created_at).toLocaleString('ja-JP') : '未記録'}</p>
        <p><span class="text-slate-400 font-bold">規約同意日時:</span> ${user.terms_agreed_at ? new Date(user.terms_agreed_at).toLocaleString('ja-JP') : '未同意/未記録'}</p>
        <p><span class="text-slate-400 font-bold">最終認証日時:</span> ${user.last_verified_login_at ? new Date(user.last_verified_login_at).toLocaleString('ja-JP') : '未記録'}</p>
        <p class="sm:col-span-2"><span class="text-slate-400 font-bold">学習目標:</span> ${escapeHtml(user.goal_title || '未設定')} ${user.goal_date ? `(${escapeHtml(user.goal_date)})` : ''}</p>
      </div>
      ${user.bio ? `<div class="bg-white p-2.5 rounded-xl border border-slate-200 text-slate-700 whitespace-pre-wrap">${escapeHtml(user.bio)}</div>` : ''}
      ${user.external_url ? `<p><span class="text-slate-400 font-bold">外部URL:</span> <a href="${escapeHtml(user.external_url)}" target="_blank" rel="noopener" class="text-indigo-600 underline break-all">${escapeHtml(user.external_url)}</a></p>` : ''}
      ${Array.isArray(user.study_tags) && user.study_tags.length > 0 ? `<p><span class="text-slate-400 font-bold">学習タグ:</span> ${user.study_tags.map((t) => `<span class="inline-block bg-white border border-slate-200 px-2 py-0.5 rounded mr-1">${escapeHtml(t)}</span>`).join('')}</p>` : ''}
    </div>

    <!-- 2. 作成した全単語帳（非公開含む）＆中身プレビュー -->
    <div class="space-y-2">
      <h4 class="font-extrabold text-slate-900">📚 作成した単語帳一覧（非公開含む全 ${decksList.length}件）</h4>
      ${decksList.length === 0
        ? `<p class="text-slate-400 p-4 text-center bg-slate-50 rounded-xl">作成した単語帳はありません</p>`
        : decksList.map((d) => `
          <div class="p-3 rounded-xl border border-slate-200 space-y-2 bg-white">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="text-[10px] font-extrabold px-2 py-0.5 rounded ${
                    d.visibility === 'public' ? 'bg-emerald-100 text-emerald-800' :
                    d.visibility === 'unlisted' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700'
                  }">${escapeHtml(d.visibility || 'private')}</span>
                  <p class="font-extrabold text-slate-900 truncate">${escapeHtml(d.title)}</p>
                </div>
                <p class="text-[11px] text-slate-500 mt-0.5">
                  教科書: ${escapeHtml(d.textbook_name || 'なし')} ・ 作成: ${new Date(d.created_at).toLocaleString('ja-JP')}
                </p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-modal-inspect-deck="${escapeHtml(d.id)}"
                  class="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold">
                  🃏 中身を見る
                </button>
                ${d.visibility === 'public' ? `
                  <button type="button" data-modal-unpublish-deck="${escapeHtml(d.id)}"
                    class="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold">
                    🔒 非公開化
                  </button>
                ` : ''}
              </div>
            </div>
            <div id="modal-deck-cards-${escapeHtml(d.id)}" class="hidden bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2 max-h-72 overflow-y-auto"></div>
          </div>
        `).join('')
      }
    </div>

    <!-- 3. 作成クラス（中身・メンバー一覧付き）＆フォルダ（中身付き） -->
    <div class="grid grid-cols-1 gap-3">
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
        <h4 class="font-extrabold text-slate-900">🏫 作成クラス（${classesList.length}件）</h4>
        ${classesList.length === 0 ? `<p class="text-slate-400">なし</p>` : classesList.map((c) => {
          const members = classMembersMap[c.id] || [];
          return `
            <div class="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="font-extrabold text-slate-900">${escapeHtml(c.name)}</p>
                  <p class="text-[10px] text-slate-500">
                    招待コード: <code class="bg-slate-100 px-1.5 py-0.5 rounded font-bold">${escapeHtml(c.invite_code || '-')}</code>
                    ・ 作成: ${c.created_at ? new Date(c.created_at).toLocaleDateString('ja-JP') : '-'}
                  </p>
                </div>
                <button type="button" data-modal-inspect-class="${escapeHtml(c.id)}"
                  class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold">
                  👥 メンバー・詳細を見る (${members.length}人)
                </button>
              </div>
              <div id="modal-class-detail-${escapeHtml(c.id)}" class="hidden bg-slate-50 rounded-lg p-2.5 border border-slate-200 space-y-1.5 text-[11px]"></div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
        <h4 class="font-extrabold text-slate-900">📁 作成フォルダ（${foldersList.length}件）</h4>
        ${foldersList.length === 0 ? `<p class="text-slate-400">なし</p>` : foldersList.map((f) => {
          // folder_id で単語帳が紐づいている場合をカウント
          const inFolderDecks = decksList.filter((d) => d.folder_id === f.id);
          return `
            <div class="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="font-extrabold text-slate-900">${escapeHtml(f.title)}</p>
                  <p class="text-[10px] text-slate-500">${escapeHtml(f.description || '説明なし')}</p>
                </div>
                ${inFolderDecks.length > 0 ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">収録 ${inFolderDecks.length}件</span>` : ''}
              </div>
              ${inFolderDecks.length > 0 ? `
                <div class="flex flex-wrap gap-1 pt-1">
                  ${inFolderDecks.map((d) => `<span class="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded">📚 ${escapeHtml(d.title)}</span>`).join('')}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- 4. 直近の学習ログ（異常連打・ボットチェック） -->
    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
      <h4 class="font-extrabold text-slate-900">🕒 直近の学習履歴（最新20件）</h4>
      ${logsList.length === 0
        ? `<p class="text-slate-400">学習履歴なし</p>`
        : `<div class="space-y-1 max-h-40 overflow-y-auto">
            ${logsList.map((l) => {
              const c = l.cards || {};
              const label = c.front_text || c.front || c.question || c.term || '(削除済カード)';
              return `
                <div class="flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-slate-200/80 text-[11px]">
                  <span class="truncate flex-1 pr-2">${l.is_correct ? '⭕' : '❌'} ${escapeHtml(label)}</span>
                  <span class="text-slate-400 shrink-0 font-mono">${new Date(l.reviewed_at).toLocaleString('ja-JP')}</span>
                </div>
              `;
            }).join('')}
          </div>`
      }
    </div>
  `;

  // ボタンイベント紐付け
  document.getElementById('modal-direct-notify-btn')?.addEventListener('click', () => {
    modal.classList.add('hidden');
    onOpenDirectNotify(userId);
  });

  document.getElementById('modal-toggle-admin-btn')?.addEventListener('click', async () => {
    if (!confirm(`「${user.display_name || userId}」の管理者権限を${isAdmin ? '解除' : '付与'}しますか？`)) return;
    await updateUserFlags(userId, { p_is_admin: !isAdmin }, onRefresh);
    modal.classList.add('hidden');
  });

  document.getElementById('modal-toggle-suspend-btn')?.addEventListener('click', async () => {
    if (!isSuspended) {
      const reason = prompt(`「${user.display_name || userId}」を利用停止にします。\n停止理由を入力してください（任意）:`, '利用規約違反のため');
      if (reason === null) return;
      await updateUserFlags(userId, { p_is_suspended: true, p_suspended_reason: reason.trim() }, onRefresh);
    } else {
      if (!confirm(`「${user.display_name || userId}」の利用停止を解除しますか？`)) return;
      await updateUserFlags(userId, { p_is_suspended: false, p_suspended_reason: '' }, onRefresh);
    }
    modal.classList.add('hidden');
  });

  // クラスのメンバー・詳細プレビュー
  bodyEl.querySelectorAll('[data-modal-inspect-class]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const classId = btn.dataset.modalInspectClass;
      const box = document.getElementById(`modal-class-detail-${classId}`);
      if (!box) return;
      if (!box.classList.contains('hidden')) {
        box.classList.add('hidden');
        return;
      }
      box.classList.remove('hidden');
      const members = classMembersMap[classId] || [];
      if (members.length === 0) {
        box.innerHTML = `<p class="text-slate-400">メンバーはいません（または取得できませんでした）</p>`;
        return;
      }
      box.innerHTML = `
        <p class="font-extrabold text-slate-700">参加メンバー（${members.length}人）</p>
        <div class="space-y-1 max-h-40 overflow-y-auto">
          ${members.map((m) => {
            const mName = state.profilesMap[m.user_id] || m.user_id || 'ユーザー';
            const role = m.role ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold ml-1">${escapeHtml(m.role)}</span>` : '';
            return `
              <div class="flex items-center justify-between bg-white px-2 py-1 rounded border border-slate-200">
                <span>${escapeHtml(mName)}${role}</span>
                <span class="text-[10px] font-mono text-slate-400">${m.user_id ? escapeHtml(m.user_id.slice(0, 8)) + '...' : ''}</span>
              </div>
            `;
          }).join('')}
        </div>
      `;
    });
  });

  // カード中身プレビュー（カラム名自動判定＋全フィールド表示）
  bodyEl.querySelectorAll('[data-modal-inspect-deck]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const deckId = btn.dataset.modalInspectDeck;
      const box = document.getElementById(`modal-deck-cards-${deckId}`);
      if (!box) return;
      if (!box.classList.contains('hidden')) {
        box.classList.add('hidden');
        return;
      }
      box.classList.remove('hidden');
      box.innerHTML = `<p class="text-[11px] text-slate-400">カード全件を読み込み中...</p>`;

      const { data: cards, error } = await state.supabase
        .from('cards')
        .select('*')
        .eq('deck_id', deckId)
        .order('created_at', { ascending: true });

      if (error) {
        box.innerHTML = `<p class="text-[11px] text-rose-600">取得エラー: ${escapeHtml(error.message)}</p>`;
        return;
      }
      if (!cards || cards.length === 0) {
        box.innerHTML = `<p class="text-[11px] text-slate-400">カードが0枚です</p>`;
        return;
      }

      const pickField = (obj, keys) => {
        for (const k of keys) {
          if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
            return String(obj[k]);
          }
        }
        return '';
      };
      const IGNORE_KEYS = new Set(['id', 'deck_id', 'user_id', 'created_at', 'updated_at', 'position', 'order_index', 'sort_order']);

      box.innerHTML = `
        <p class="text-[11px] font-extrabold text-slate-700">収録カード全 ${cards.length} 枚</p>
        ${cards.map((c, i) => {
          const frontVal = pickField(c, ['front_text', 'front', 'question', 'term', 'word', 'prompt', 'side1']);
          const backVal = pickField(c, ['back_text', 'back', 'answer', 'meaning', 'definition', 'side2']);
          const thirdVal = pickField(c, ['third_text', 'third', 'sub_text', 'explanation', 'note', 'memo', 'side3']);
          const frontImg = pickField(c, ['front_image_url', 'front_image', 'image_url', 'front_img']);
          const backImg = pickField(c, ['back_image_url', 'back_image', 'back_img']);
          const pageVal = pickField(c, ['page_number', 'page', 'page_num']);
          const qNumVal = pickField(c, ['question_number', 'q_number', 'number', 'no']);
          const tagsRaw = c.tags || c.tag;
          const tagsStr = Array.isArray(tagsRaw) ? tagsRaw.join(', ') : (tagsRaw ? String(tagsRaw) : '');
          const hasKnownContent = Boolean(frontVal || backVal || thirdVal || frontImg || backImg);
          const fallbackDump = !hasKnownContent
            ? Object.entries(c)
                .filter(([k, v]) => !IGNORE_KEYS.has(k) && v !== null && v !== '')
                .map(([k, v]) => `<div><span class="font-mono text-[10px] text-indigo-600 font-bold">${escapeHtml(k)}:</span> <span class="text-slate-800">${escapeHtml(typeof v === 'object' ? JSON.stringify(v) : String(v))}</span></div>`)
                .join('')
            : '';

          return `
            <div class="bg-white p-2.5 rounded-lg border border-slate-200 text-[11px] space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                <span class="font-extrabold text-slate-600">#${i + 1}</span>
                <span>
                  ${pageVal ? `P.${escapeHtml(pageVal)} ` : ''}
                  ${qNumVal ? `No.${escapeHtml(qNumVal)} ` : ''}
                  ${tagsStr ? `[${escapeHtml(tagsStr)}]` : ''}
                </span>
              </div>
              ${hasKnownContent ? `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div class="bg-slate-50 p-2 rounded">
                    <span class="text-[10px] font-bold text-slate-400 block">表面</span>
                    <p class="whitespace-pre-wrap break-words text-slate-800">${escapeHtml(frontVal || '（テキストなし）')}</p>
                    ${frontImg ? `<a href="${escapeHtml(frontImg)}" target="_blank" rel="noopener"><img src="${escapeHtml(frontImg)}" class="mt-1.5 max-h-24 rounded border border-slate-200"></a>` : ''}
                  </div>
                  <div class="bg-slate-50 p-2 rounded">
                    <span class="text-[10px] font-bold text-slate-400 block">裏面</span>
                    <p class="whitespace-pre-wrap break-words text-slate-800">${escapeHtml(backVal || '（テキストなし）')}</p>
                    ${backImg ? `<a href="${escapeHtml(backImg)}" target="_blank" rel="noopener"><img src="${escapeHtml(backImg)}" class="mt-1.5 max-h-24 rounded border border-slate-200"></a>` : ''}
                  </div>
                </div>
                ${thirdVal ? `
                  <div class="bg-indigo-50/60 p-2 rounded">
                    <span class="text-[10px] font-bold text-indigo-500 block">補足 / 3面</span>
                    <p class="whitespace-pre-wrap break-words text-slate-800">${escapeHtml(thirdVal)}</p>
                  </div>
                ` : ''}
              ` : `
                <div class="bg-slate-50 p-2 rounded space-y-1">
                  ${fallbackDump || '<span class="text-slate-400">（空のレコード）</span>'}
                </div>
              `}
            </div>
          `;
        }).join('')}
      `;
    });
  });

  // 強制非公開ボタン
  bodyEl.querySelectorAll('[data-modal-unpublish-deck]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const deckId = btn.dataset.modalUnpublishDeck;
      if (!confirm('この単語帳を強制的に非公開（private）に変更しますか？')) return;
      try {
        const { error } = await state.supabase.rpc('admin_unpublish_deck', { p_deck_id: deckId });
        if (error) throw error;
        alert('非公開に変更しました。');
        await onRefresh();
        openUserDetailModal(userId, { onRefresh, onOpenDirectNotify });
      } catch (err) {
        alert('非公開化エラー: ' + err.message);
      }
    });
  });
}
