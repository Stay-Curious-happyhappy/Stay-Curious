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
    } catch (_) {}
  }

  bodyEl.innerHTML = `
    <!-- 1. プロフィール -->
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

    <!-- 2. 単語帳一覧 -->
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
            <div id="modal-deck-cards-${escapeHtml(d.id)}" class="hidden bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2 max-h-96 overflow-y-auto"></div>
          </div>
        `).join('')
      }
    </div>

    <!-- 3. クラス＆フォルダ -->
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

    <!-- 4. 直近の学習ログ -->
    <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2">
      <h4 class="font-extrabold text-slate-900">🕒 直近の学習履歴（最新20件）</h4>
      ${logsList.length === 0
        ? `<p class="text-slate-400">学習履歴なし</p>`
        : `<div class="space-y-1 max-h-40 overflow-y-auto">
            ${logsList.map((l) => {
              const c = l.cards || {};
              const contentObj = (c.content && typeof c.content === 'object') ? c.content : null;
              const label =
                contentObj?.front ||
                contentObj?.text ||
                contentObj?.a ||
                c.front_text || c.front || c.question || c.term || '(削除済カード)';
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

      const decodeHtmlEntities = (str) => {
        if (!str) return '';
        const txt = document.createElement('textarea');
        txt.innerHTML = String(str);
        return txt.value;
      };

      const pickField = (obj, keys) => {
        if (!obj || typeof obj !== 'object') return '';
        for (const k of keys) {
          if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') {
            return decodeHtmlEntities(String(obj[k]));
          }
        }
        return '';
      };

      const renderClozeText = (rawText) => {
        const escaped = escapeHtml(decodeHtmlEntities(rawText));
        return escaped.replace(/\{\{(.+?)\}\}/g, (_, ans) =>
          `<span class="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-extrabold">${ans}</span>`
        );
      };

      const CARD_TYPE_META = {
        basic:     { label: '一問一答', cls: 'bg-indigo-50 text-indigo-700' },
        cloze:     { label: '穴埋め',   cls: 'bg-amber-50 text-amber-800' },
        three_way: { label: '3面カード', cls: 'bg-emerald-50 text-emerald-700' }
      };

      const IGNORE_KEYS = new Set(['id', 'deck_id', 'user_id', 'created_at', 'updated_at', 'position', 'order_index', 'sort_order', 'card_type', 'tags', 'tag']);

      box.innerHTML = `
        <div class="flex items-center justify-between border-b border-slate-200 pb-1.5 mb-2">
          <p class="text-[11px] font-extrabold text-slate-700">収録カード全 ${cards.length} 枚</p>
        </div>
        <div class="space-y-2">
        ${cards.map((c, i) => {
          let contentObj = null;
          if (c.content && typeof c.content === 'object') {
            contentObj = c.content;
          } else if (typeof c.content === 'string') {
            try { contentObj = JSON.parse(c.content); } catch (_) {}
          }

          const cardType = c.card_type ? String(c.card_type) : '';
          const typeMeta = CARD_TYPE_META[cardType] || { label: cardType || 'カード', cls: 'bg-slate-100 text-slate-700' };
          const pageVal = pickField(c, ['page_number', 'page', 'page_num']);
          const qNumVal = pickField(c, ['question_number', 'q_number', 'number', 'no']);
          const tagsArr = Array.isArray(c.tags) ? c.tags : (c.tag ? [c.tag] : []);

          let bodyHtml = '';

          if (cardType === 'cloze' && contentObj && (contentObj.text || contentObj.image)) {
            const clozeImg = contentObj.image ? String(contentObj.image) : '';
            bodyHtml = `
              <div class="bg-slate-50 border border-slate-100 p-2.5 rounded-lg">
                <span class="text-[10px] font-extrabold text-amber-600 block mb-1">穴埋め本文（黄色が解答箇所）</span>
                <p class="whitespace-pre-wrap break-words text-slate-900 font-medium leading-relaxed">${renderClozeText(contentObj.text || '')}</p>
                ${clozeImg ? `<a href="${escapeHtml(clozeImg)}" target="_blank" rel="noopener"><img src="${escapeHtml(clozeImg)}" class="mt-2 max-h-28 rounded-lg border border-slate-200"></a>` : ''}
              </div>
            `;
          } else if (cardType === 'three_way' && contentObj && (contentObj.a || contentObj.b || contentObj.c || contentObj.aImage || contentObj.bImage || contentObj.cImage)) {
            const labels = contentObj.labels || {};
            const sides = [
              { key: 'a', label: decodeHtmlEntities(labels.a || 'A面'), val: contentObj.a, img: contentObj.aImage, boxCls: 'bg-slate-50 border-slate-100', lblCls: 'text-slate-500' },
              { key: 'b', label: decodeHtmlEntities(labels.b || 'B面'), val: contentObj.b, img: contentObj.bImage, boxCls: 'bg-indigo-50/40 border-indigo-100/80', lblCls: 'text-indigo-500' },
              { key: 'c', label: decodeHtmlEntities(labels.c || 'C面'), val: contentObj.c, img: contentObj.cImage, boxCls: 'bg-emerald-50/40 border-emerald-100/80', lblCls: 'text-emerald-600' }
            ];
            bodyHtml = `
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                ${sides.map((s) => `
                  <div class="${s.boxCls} border p-2.5 rounded-lg">
                    <span class="text-[10px] font-extrabold ${s.lblCls} block mb-1">${escapeHtml(s.label)}</span>
                    <p class="whitespace-pre-wrap break-words text-slate-900 font-medium leading-relaxed">${escapeHtml(decodeHtmlEntities(s.val || '（なし）'))}</p>
                    ${s.img ? `<a href="${escapeHtml(String(s.img))}" target="_blank" rel="noopener"><img src="${escapeHtml(String(s.img))}" class="mt-2 max-h-24 rounded-lg border border-slate-200"></a>` : ''}
                  </div>
                `).join('')}
              </div>
            `;
          } else {
            const frontVal = pickField(contentObj, ['front', 'front_text', 'question', 'term', 'word', 'prompt', 'side1'])
                          || pickField(c, ['front_text', 'front', 'question', 'term', 'word', 'prompt', 'side1']);
            const backVal  = pickField(contentObj, ['back', 'back_text', 'answer', 'meaning', 'definition', 'side2'])
                          || pickField(c, ['back_text', 'back', 'answer', 'meaning', 'definition', 'side2']);
            const thirdVal = pickField(contentObj, ['third', 'third_text', 'sub_text', 'explanation', 'note', 'memo', 'side3'])
                          || pickField(c, ['third_text', 'third', 'sub_text', 'explanation', 'note', 'memo', 'side3']);
            const frontImg = pickField(contentObj, ['front_image_url', 'front_image', 'image_url', 'front_img'])
                          || pickField(c, ['front_image_url', 'front_image', 'image_url', 'front_img']);
            const backImg  = pickField(contentObj, ['back_image_url', 'back_image', 'back_img'])
                          || pickField(c, ['back_image_url', 'back_image', 'back_img']);

            if (frontVal || backVal || thirdVal || frontImg || backImg) {
              bodyHtml = `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div class="bg-slate-50 border border-slate-100 p-2.5 rounded-lg">
                    <span class="text-[10px] font-extrabold text-slate-400 block mb-1">表面（問題）</span>
                    <p class="whitespace-pre-wrap break-words text-slate-900 font-medium leading-relaxed">${escapeHtml(frontVal || '（テキストなし）')}</p>
                    ${frontImg ? `<a href="${escapeHtml(frontImg)}" target="_blank" rel="noopener"><img src="${escapeHtml(frontImg)}" class="mt-2 max-h-24 rounded-lg border border-slate-200"></a>` : ''}
                  </div>
                  <div class="bg-indigo-50/40 border border-indigo-100/80 p-2.5 rounded-lg">
                    <span class="text-[10px] font-extrabold text-indigo-500 block mb-1">裏面（答え）</span>
                    <p class="whitespace-pre-wrap break-words text-slate-900 font-bold leading-relaxed">${escapeHtml(backVal || '（テキストなし）')}</p>
                    ${backImg ? `<a href="${escapeHtml(backImg)}" target="_blank" rel="noopener"><img src="${escapeHtml(backImg)}" class="mt-2 max-h-24 rounded-lg border border-slate-200"></a>` : ''}
                  </div>
                </div>
                ${thirdVal ? `
                  <div class="bg-amber-50/50 border border-amber-100 p-2.5 rounded-lg">
                    <span class="text-[10px] font-extrabold text-amber-600 block mb-1">補足 / 3面</span>
                    <p class="whitespace-pre-wrap break-words text-slate-800 leading-relaxed">${escapeHtml(thirdVal)}</p>
                  </div>
                ` : ''}
              `;
            } else {
              const fallbackDump = Object.entries(c)
                .filter(([k, v]) => !IGNORE_KEYS.has(k) && v !== null && v !== '')
                .map(([k, v]) => `<div><span class="font-mono text-[10px] text-indigo-600 font-bold">${escapeHtml(k)}:</span> <span class="text-slate-800">${escapeHtml(typeof v === 'object' ? JSON.stringify(v) : String(v))}</span></div>`)
                .join('');
              bodyHtml = `<div class="bg-slate-50 p-2.5 rounded-lg space-y-1">${fallbackDump || '<span class="text-slate-400">（空のレコード）</span>'}</div>`;
            }
          }

          return `
            <div class="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs text-xs space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <div class="flex items-center gap-1.5">
                  <span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-extrabold text-[10px]">#${i + 1}</span>
                  <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${typeMeta.cls}">${escapeHtml(typeMeta.label)}</span>
                  ${tagsArr.map((t) => `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">${escapeHtml(t)}</span>`).join('')}
                </div>
                ${(pageVal || qNumVal) ? `
                  <span class="text-[10px] font-bold text-slate-400">
                    ${pageVal ? `P.${escapeHtml(pageVal)} ` : ''}${qNumVal ? `No.${escapeHtml(qNumVal)}` : ''}
                  </span>
                ` : ''}
              </div>
              ${bodyHtml}
            </div>
          `;
        }).join('')}
        </div>
      `;
    });
  });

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
