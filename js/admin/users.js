import { state } from './state.js';
import { escapeHtml, formatRelativeTime } from './utils.js';

export function bindUsersEvents({ onRefresh, onOpenDirectNotify }) {
  document.getElementById('admin-users-search-input')?.addEventListener('input', () => renderUsersManager({ onRefresh, onOpenDirectNotify }));
  document.getElementById('admin-users-filter-select')?.addEventListener('change', () => renderUsersManager({ onRefresh, onOpenDirectNotify }));
  document.getElementById('admin-users-sort-select')?.addEventListener('change', () => renderUsersManager({ onRefresh, onOpenDirectNotify }));
  document.getElementById('admin-users-csv-btn')?.addEventListener('click', exportUsersCsv);
  document.getElementById('close-admin-user-modal-btn')?.addEventListener('click', () => {
    document.getElementById('admin-user-detail-modal')?.classList.add('hidden');
  });
}

function getFilteredUsers() {
  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;

  const deckCountByUser = {};
  const publicDeckCountByUser = {};
  state.allDecksCache.forEach((d) => {
    if (!d.user_id) return;
    deckCountByUser[d.user_id] = (deckCountByUser[d.user_id] || 0) + 1;
    if (d.visibility === 'public') {
      publicDeckCountByUser[d.user_id] = (publicDeckCountByUser[d.user_id] || 0) + 1;
    }
  });

  const kw = (document.getElementById('admin-users-search-input')?.value || '').trim().toLowerCase();
  const filterMode = document.getElementById('admin-users-filter-select')?.value || 'all';
  const sortMode = document.getElementById('admin-users-sort-select')?.value || 'last_login';

  let filtered = state.allProfilesList.filter((p) => {
    const lastMs = p.last_verified_login_at ? new Date(p.last_verified_login_at).getTime() : 0;
    if (filterMode === 'admins' && !p.is_admin) return false;
    if (filterMode === 'suspended' && !p.is_suspended) return false;
    if (filterMode === 'active7d' && (!lastMs || nowMs - lastMs > sevenDaysMs)) return false;
    if (filterMode === 'dormant14d' && lastMs && nowMs - lastMs <= fourteenDaysMs) return false;
    if (filterMode === 'has_decks' && !(deckCountByUser[p.id] > 0)) return false;

    if (!kw) return true;
    return (
      (p.display_name || '').toLowerCase().includes(kw) ||
      (p.id || '').toLowerCase().includes(kw) ||
      (p.status_tag || '').toLowerCase().includes(kw) ||
      (p.goal_title || '').toLowerCase().includes(kw)
    );
  });

  filtered.sort((a, b) => {
    if (sortMode === 'decks') return (deckCountByUser[b.id] || 0) - (deckCountByUser[a.id] || 0);
    if (sortMode === 'logs') return (state.user14dLogsCountMap[b.id] || 0) - (state.user14dLogsCountMap[a.id] || 0);
    if (sortMode === 'name') return (a.display_name || '').localeCompare(b.display_name || '', 'ja');
    if (sortMode === 'created_at') {
      const cA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const cB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return cB - cA;
    }
    const tA = a.last_verified_login_at ? new Date(a.last_verified_login_at).getTime() : 0;
    const tB = b.last_verified_login_at ? new Date(b.last_verified_login_at).getTime() : 0;
    return tB - tA;
  });

  return { filtered, deckCountByUser, publicDeckCountByUser };
}

export function renderUsersManager({ onRefresh, onOpenDirectNotify }) {
  const listEl = document.getElementById('admin-users-list');
  if (!listEl) return;

  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;

  const adminCount = state.allProfilesList.filter((p) => p.is_admin).length;
  const suspendedCount = state.allProfilesList.filter((p) => p.is_suspended).length;
  const recentCount = state.allProfilesList.filter((p) => {
    if (!p.last_verified_login_at) return false;
    return (nowMs - new Date(p.last_verified_login_at).getTime()) <= sevenDaysMs;
  }).length;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val.toLocaleString();
  };
  setText('usr-kpi-total', state.allProfilesList.length);
  setText('usr-kpi-admins', adminCount);
  setText('usr-kpi-recent', recentCount);
  setText('usr-kpi-suspended', suspendedCount);

  // 通知送信先のセレクトボックス同期
  const targetUserSel = document.getElementById('admin-notif-target-user');
  if (targetUserSel) {
    const prevVal = targetUserSel.value;
    targetUserSel.innerHTML = `<option value="">ユーザーを選択...</option>` +
      state.allProfilesList.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.display_name || 'ユーザー')} (${escapeHtml(p.id.slice(0, 8))}...)</option>`).join('');
    if (prevVal) targetUserSel.value = prevVal;
  }

  const { filtered, deckCountByUser, publicDeckCountByUser } = getFilteredUsers();
  const isTable = listEl.tagName === 'TBODY';

  if (filtered.length === 0) {
    listEl.innerHTML = isTable
      ? `<tr><td colspan="7" class="py-10 text-center text-xs text-slate-400">条件に一致するユーザーが見つかりません</td></tr>`
      : `<div class="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">条件に一致するユーザーが見つかりません</div>`;
    return;
  }

  listEl.innerHTML = filtered.map((u) => {
    const isSelf = u.id === state.currentAdminUserId;
    const isAdmin = Boolean(u.is_admin);
    const isSuspended = Boolean(u.is_suspended);
    const totalDecks = deckCountByUser[u.id] || 0;
    const pubDecks = publicDeckCountByUser[u.id] || 0;
    const recentLogs = state.user14dLogsCountMap[u.id] || 0;
    const lastMs = u.last_verified_login_at ? new Date(u.last_verified_login_at).getTime() : 0;
    const isDormant = !lastMs || (nowMs - lastMs > fourteenDaysMs);
    const relLogin = formatRelativeTime(u.last_verified_login_at);
    const createdStr = u.created_at ? new Date(u.created_at).toLocaleDateString('ja-JP') : '-';

    const avatarHtml = u.avatar_url
      ? `<img src="${escapeHtml(u.avatar_url)}" alt="avatar" class="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0">`
      : `<div class="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100 flex items-center justify-center text-lg shrink-0">${escapeHtml(u.avatar_emoji || '🦉')}</div>`;

    const statusBadges = [
      isSelf ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-800 text-white">あなた</span>` : '',
      isAdmin ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200">🛡️ 管理者</span>` : '',
      isSuspended ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-600 text-white">⛔ 停止中</span>` : '',
      (!isSuspended && recentLogs >= 50) ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">🔥 ヘビー</span>` : '',
      (!isSuspended && isDormant) ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">💤 休眠</span>` : ''
    ].filter(Boolean).join(' ');

    if (isTable) {
      return `
        <tr class="hover:bg-slate-50/80 transition ${isSuspended ? 'bg-rose-50/30' : ''}">
          <td class="py-3 px-4">
            <div class="flex items-center gap-2.5 min-w-[200px]">
              ${avatarHtml}
              <div class="min-w-0">
                <p class="font-extrabold text-slate-900 truncate">${escapeHtml(u.display_name || 'ユーザー')}</p>
                <p class="text-[10px] font-mono text-slate-400 truncate">${escapeHtml(u.id.slice(0, 13))}...</p>
              </div>
            </div>
          </td>
          <td class="py-3 px-3 whitespace-nowrap"><div class="flex flex-wrap gap-1">${statusBadges || '<span class="text-slate-400">通常</span>'}</div></td>
          <td class="py-3 px-3 whitespace-nowrap"><strong>${totalDecks}</strong> <span class="text-slate-400">(公開 ${pubDecks})</span></td>
          <td class="py-3 px-3 whitespace-nowrap"><strong>${recentLogs.toLocaleString()}</strong> 問</td>
          <td class="py-3 px-3 whitespace-nowrap text-slate-500">${createdStr}</td>
          <td class="py-3 px-3 whitespace-nowrap" title="${u.last_verified_login_at ? new Date(u.last_verified_login_at).toLocaleString('ja-JP') : ''}">
            <span class="${isDormant ? 'text-slate-400' : 'text-emerald-700 font-bold'}">${relLogin}</span>
          </td>
          <td class="py-3 px-4 text-right whitespace-nowrap space-x-1">
            <button type="button" data-usr-notify-id="${escapeHtml(u.id)}" class="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold" title="個別通知">✉️</button>
            <button type="button" data-usr-detail-id="${escapeHtml(u.id)}" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold">詳細</button>
            ${!isSelf ? `
              <button type="button" data-usr-suspend-id="${escapeHtml(u.id)}" data-next-suspend="${!isSuspended}"
                class="px-2 py-1 rounded-lg font-bold ${isSuspended ? 'bg-emerald-600 text-white' : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'}">
                ${isSuspended ? '解除' : '停止'}
              </button>
            ` : ''}
          </td>
        </tr>
      `;
    }

    // 既存のカード表示（TBODY以外のdivの場合）にも対応
    return `
      <div class="bg-white rounded-2xl border ${isSuspended ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'} p-4 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-start gap-3 min-w-0 flex-1">
          ${avatarHtml}
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <p class="text-sm font-extrabold text-slate-900 truncate">${escapeHtml(u.display_name || 'ユーザー')}</p>
              ${statusBadges}
            </div>
            <p class="text-[11px] font-mono text-slate-400 truncate">ID: ${escapeHtml(u.id)}</p>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 pt-0.5">
              <span>📚 作成セット: <strong>${totalDecks}</strong>（公開 ${pubDecks}）</span>
              <span>✅ 直近14日: <strong>${recentLogs.toLocaleString()}</strong>問</span>
              <span>🕒 最終認証: <strong>${relLogin}</strong></span>
            </div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" data-usr-notify-id="${escapeHtml(u.id)}" class="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold">✉️ 個別通知</button>
          <button type="button" data-usr-detail-id="${escapeHtml(u.id)}" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">🔍 詳細</button>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-usr-notify-id]').forEach((btn) => {
    btn.addEventListener('click', () => onOpenDirectNotify(btn.dataset.usrNotifyId));
  });
  listEl.querySelectorAll('[data-usr-detail-id]').forEach((btn) => {
    btn.addEventListener('click', () => openUserDetailModal(btn.dataset.usrDetailId, { onRefresh, onOpenDirectNotify }));
  });
  listEl.querySelectorAll('[data-usr-suspend-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const targetId = btn.dataset.usrSuspendId;
      const nextSuspend = btn.dataset.nextSuspend === 'true';
      const targetUser = state.allProfilesList.find((x) => x.id === targetId);
      const name = targetUser?.display_name || targetId;
      if (nextSuspend) {
        const reason = prompt(`「${name}」を利用停止にします。\n停止理由を入力してください（任意）:`, '利用規約違反のため');
        if (reason === null) return;
        await updateUserFlags(targetId, { p_is_suspended: true, p_suspended_reason: reason.trim() }, onRefresh);
      } else {
        if (!confirm(`「${name}」の利用停止を解除しますか？`)) return;
        await updateUserFlags(targetId, { p_is_suspended: false, p_suspended_reason: '' }, onRefresh);
      }
    });
  });
}

function exportUsersCsv() {
  const { filtered, deckCountByUser, publicDeckCountByUser } = getFilteredUsers();
  const header = ['id', 'display_name', 'is_admin', 'is_suspended', 'total_decks', 'public_decks', 'logs_14d', 'created_at', 'last_login'];
  const rows = filtered.map((u) => [
    u.id,
    `"${(u.display_name || '').replace(/"/g, '""')}"`,
    Boolean(u.is_admin),
    Boolean(u.is_suspended),
    deckCountByUser[u.id] || 0,
    publicDeckCountByUser[u.id] || 0,
    state.user14dLogsCountMap[u.id] || 0,
    u.created_at || '',
    u.last_verified_login_at || ''
  ].join(','));
  const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `stay_curious_users_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function updateUserFlags(targetUserId, params, onRefresh) {
  try {
    const { error } = await state.supabase.rpc('admin_update_user_flags', {
      p_target_user_id: targetUserId,
      p_is_admin: params.p_is_admin ?? null,
      p_is_suspended: params.p_is_suspended ?? null,
      p_suspended_reason: params.p_suspended_reason ?? null
    });
    if (error) throw error;
    alert('ユーザー設定を更新しました！');
    await onRefresh();
  } catch (err) {
    alert('更新エラー: ' + err.message);
  }
}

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

  titleEl.textContent = `🕵️ ${user.display_name || 'ユーザー'} の詳細`;
  bodyEl.innerHTML = `<div class="py-10 text-center text-slate-400">全データを取得中...</div>`;
  modal.classList.remove('hidden');

  const [{ data: userDecks }, { data: userFolders }, { data: userClasses }, { data: recentUserLogs }] = await Promise.all([
    state.supabase.from('decks').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    state.supabase.from('folders').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    state.supabase.from('classes').select('*').eq('owner_id', userId).order('created_at', { ascending: false }),
    state.supabase.from('learning_logs').select('reviewed_at, is_correct, cards(*)').eq('user_id', userId).order('reviewed_at', { ascending: false }).limit(20)
  ]);

  const decksList = userDecks || [];
  const foldersList = userFolders || [];
  const classesList = userClasses || [];
  const logsList = recentUserLogs || [];

  bodyEl.innerHTML = `
    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <p class="text-sm font-extrabold text-slate-900">${escapeHtml(user.display_name || 'ユーザー')}</p>
          <p class="text-[11px] font-mono text-slate-500 break-all">ID: ${escapeHtml(user.id)}</p>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button type="button" id="modal-direct-notify-btn" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold">✉️ 個別通知</button>
          ${!isSelf ? `
            <button type="button" id="modal-toggle-admin-btn" class="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold">
              ${isAdmin ? '🛡️ 管理者解除' : '🛡️ 管理者付与'}
            </button>
            <button type="button" id="modal-toggle-suspend-btn" class="px-3 py-1.5 rounded-xl text-xs font-extrabold ${isSuspended ? 'bg-emerald-600 text-white' : 'bg-rose-50 text-rose-700 border border-rose-200'}">
              ${isSuspended ? '🔓 停止解除' : '⛔ 利用停止'}
            </button>
          ` : ''}
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] pt-1">
        <p><span class="text-slate-400 font-bold">1日の目標:</span> <strong>${user.daily_goal || 20}問</strong></p>
        <p><span class="text-slate-400 font-bold">最終認証:</span> ${user.last_verified_login_at ? new Date(user.last_verified_login_at).toLocaleString('ja-JP') : '未記録'}</p>
        <p><span class="text-slate-400 font-bold">学習目標:</span> ${escapeHtml(user.goal_title || '未設定')}</p>
        <p><span class="text-slate-400 font-bold">登録日:</span> ${user.created_at ? new Date(user.created_at).toLocaleString('ja-JP') : '未記録'}</p>
      </div>
    </div>

    <div class="space-y-2">
      <h4 class="font-extrabold text-slate-900">📚 作成した単語帳（${decksList.length}件）</h4>
      ${decksList.length === 0 ? `<p class="text-slate-400 p-4 text-center bg-slate-50 rounded-xl">なし</p>` : decksList.map((d) => `
        <div class="p-3 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">${escapeHtml(d.visibility || 'private')}</span>
            <span class="font-extrabold text-slate-900 ml-1">${escapeHtml(d.title)}</span>
          </div>
          ${d.visibility === 'public' ? `<button type="button" data-modal-unpublish-deck="${escapeHtml(d.id)}" class="px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-bold">🔒 非公開化</button>` : ''}
        </div>
      `).join('')}
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3"><h4 class="font-extrabold">🏫 クラス (${classesList.length})</h4></div>
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3"><h4 class="font-extrabold">📁 フォルダ (${foldersList.length})</h4></div>
    </div>

    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-1.5">
      <h4 class="font-extrabold text-slate-900">🕒 直近の学習履歴（最新20件）</h4>
      ${logsList.length === 0 ? `<p class="text-slate-400">なし</p>` : logsList.map((l) => {
        const c = l.cards || {};
        const label = c.front_text || c.front || c.question || c.term || '(削除済カード)';
        return `<div class="flex justify-between bg-white px-2 py-1 rounded border text-[11px]"><span class="truncate">${l.is_correct ? '⭕' : '❌'} ${escapeHtml(label)}</span><span class="text-slate-400 shrink-0">${new Date(l.reviewed_at).toLocaleDateString('ja-JP')}</span></div>`;
      }).join('')}
    </div>
  `;

  document.getElementById('modal-direct-notify-btn')?.addEventListener('click', () => {
    modal.classList.add('hidden');
    onOpenDirectNotify(userId);
  });
  document.getElementById('modal-toggle-admin-btn')?.addEventListener('click', async () => {
    if (!confirm(`管理者権限を${isAdmin ? '解除' : '付与'}しますか？`)) return;
    await updateUserFlags(userId, { p_is_admin: !isAdmin }, onRefresh);
    modal.classList.add('hidden');
  });
  document.getElementById('modal-toggle-suspend-btn')?.addEventListener('click', async () => {
    if (!isSuspended) {
      const reason = prompt('停止理由（任意）:', '利用規約違反のため');
      if (reason === null) return;
      await updateUserFlags(userId, { p_is_suspended: true, p_suspended_reason: reason.trim() }, onRefresh);
    } else {
      if (!confirm('利用停止を解除しますか？')) return;
      await updateUserFlags(userId, { p_is_suspended: false, p_suspended_reason: '' }, onRefresh);
    }
    modal.classList.add('hidden');
  });
  bodyEl.querySelectorAll('[data-modal-unpublish-deck]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('この単語帳を強制非公開にしますか？')) return;
      const { error } = await state.supabase.rpc('admin_unpublish_deck', { p_deck_id: btn.dataset.modalUnpublishDeck });
      if (error) return alert('エラー: ' + error.message);
      await onRefresh();
      openUserDetailModal(userId, { onRefresh, onOpenDirectNotify });
    });
  });
}
