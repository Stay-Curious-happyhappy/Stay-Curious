import { state } from './state.js';
import { escapeHtml } from './utils.js';

let allRooms = [];
let activeRoomId = null;
let currentTypeFilter = 'all';

function getRoomTypeBadge(type) {
  switch (type) {
    case 'global': return { label: '全体', cls: 'bg-emerald-100 text-emerald-700' };
    case 'class': return { label: 'クラス', cls: 'bg-amber-100 text-amber-700' };
    case 'group': return { label: 'グループ', cls: 'bg-indigo-100 text-indigo-700' };
    default: return { label: 'DM', cls: 'bg-slate-200 text-slate-700' };
  }
}

function getRoomTitle(room) {
  if (room.type === 'global') return room.name || '全体チャット';
  if (room.type === 'dm' && room.dm_key) {
    const ids = room.dm_key.split(':');
    const names = ids.map((id) => state.profilesMap[id] || 'ユーザー');
    return names.join(' ↔ ');
  }
  return room.name || (room.type === 'class' ? 'クラスチャット' : 'グループチャット');
}

function formatDateTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getProfileMeta(userId) {
  const list = state.allProfilesList || [];
  const p = list.find((item) => item.id === userId);
  const name = state.profilesMap[userId] || p?.display_name || p?.username || p?.name || 'ユーザー';
  return {
    name,
    avatarUrl: p?.avatar_url || null,
    initial: Array.from(name.trim())[0] || '?',
  };
}

function renderAvatar(userId, sizeCls = 'w-8 h-8') {
  const { name, avatarUrl, initial } = getProfileMeta(userId);
  if (avatarUrl) {
    return `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(name)}" class="${sizeCls} rounded-full object-cover border border-slate-200 shrink-0" />`;
  }
  return `<div class="${sizeCls} rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-extrabold shrink-0">${escapeHtml(initial)}</div>`;
}

function formatBody(text) {
  if (!text) return '';
  let safe = escapeHtml(text);
  // @メンションを軽くハイライト
  safe = safe.replace(/(^|\s)(@[^\s@<]+)/g, '$1<span class="px-1 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">$2</span>');
  // URLをリンク化
  safe = safe.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer" class="text-sky-600 hover:underline break-all">$1</a>');
  return safe;
}

export async function loadAdminChats() {
  const listEl = document.getElementById('admin-chat-room-list');
  if (!listEl || !state.supabase) return;
  listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">読み込み中...</p>`;

  try {
    const { data: rooms, error } = await state.supabase
      .from('chat_rooms')
      .select('id, type, name, class_id, dm_key, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    allRooms = (rooms || []).map((r) => ({
      ...r,
      displayName: getRoomTitle(r),
    }));

    renderRoomList();
  } catch (err) {
    console.error(err);
    listEl.innerHTML = `<p class="text-xs text-rose-500 p-4">取得エラー: ${escapeHtml(err.message)}</p>`;
  }
}

function renderRoomList() {
  const listEl = document.getElementById('admin-chat-room-list');
  const q = (document.getElementById('admin-chat-room-search')?.value || '').trim().toLowerCase();
  if (!listEl) return;

  const filtered = allRooms.filter((r) => {
    if (currentTypeFilter !== 'all' && r.type !== currentTypeFilter) return false;
    if (q && !r.displayName.toLowerCase().includes(q)) return false;
    return true;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">一致するルームがありません</p>`;
    return;
  }

  listEl.innerHTML = filtered.map((r) => {
    const badge = getRoomTypeBadge(r.type);
    const active = r.id === activeRoomId;
    return `
      <button type="button" data-room-id="${escapeHtml(r.id)}"
        class="admin-chat-room-btn w-full text-left px-3.5 py-2.5 flex items-center gap-2.5 transition ${
          active ? 'bg-indigo-50' : 'hover:bg-white'
        }">
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${badge.cls}">${badge.label}</span>
        <span class="text-xs font-bold text-slate-800 truncate flex-1">${escapeHtml(r.displayName)}</span>
      </button>
    `;
  }).join('');

  listEl.querySelectorAll('.admin-chat-room-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = allRooms.find((r) => r.id === btn.dataset.roomId);
      if (target) openAdminChatRoom(target);
    });
  });
}

function renderMessageRow(m, msgById, { isThreadReply = false } = {}) {
  const { name } = getProfileMeta(m.user_id);
  const replyTarget = !isThreadReply && m.reply_to_id ? msgById.get(m.reply_to_id) : null;
  const replyPreview = replyTarget
    ? `
      <div class="mb-1.5 pl-2.5 py-1 border-l-2 border-slate-300 bg-slate-50 rounded-r-lg text-[11px] text-slate-500 truncate">
        <span class="font-bold text-slate-600">${escapeHtml(getProfileMeta(replyTarget.user_id).name)}:</span>
        ${escapeHtml(replyTarget.body || '')}
      </div>
    `
    : '';

  return `
    <div class="flex items-start gap-2.5 ${isThreadReply ? 'py-2' : 'px-3 py-2.5 rounded-2xl hover:bg-slate-50/90 transition'}">
      ${renderAvatar(m.user_id, isThreadReply ? 'w-7 h-7' : 'w-9 h-9')}
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs font-extrabold text-slate-900">${escapeHtml(name)}</span>
          <span class="text-[10px] font-medium text-slate-400 tabular-nums">${formatDateTime(m.created_at)}</span>
          ${m.is_pinned ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">📌 ピン留め</span>' : ''}
          ${m.updated_at ? '<span class="text-[10px] text-slate-400">(編集済)</span>' : ''}
        </div>
        ${replyPreview}
        <p class="mt-0.5 text-[13px] text-slate-800 whitespace-pre-wrap break-words leading-relaxed">${formatBody(m.body || '')}</p>
      </div>
    </div>
  `;
}

async function openAdminChatRoom(room) {
  activeRoomId = room.id;
  renderRoomList();

  const titleEl = document.getElementById('admin-chat-active-title');
  const metaEl = document.getElementById('admin-chat-active-meta');
  const msgsEl = document.getElementById('admin-chat-messages');

  if (titleEl) titleEl.textContent = room.displayName;
  if (metaEl) metaEl.textContent = `Room ID: ${room.id}`;
  if (msgsEl) msgsEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">メッセージを取得中...</p>`;

  try {
    const { data: messages, error } = await state.supabase
      .from('chat_messages')
      .select('id, user_id, body, created_at, updated_at, reply_to_id, is_pinned, thread_root_id')
      .eq('room_id', room.id)
      .order('created_at', { ascending: true })
      .limit(500);

    if (error) throw error;

    if (!messages || messages.length === 0) {
      msgsEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-12">まだメッセージがありません</p>`;
      return;
    }

    const msgById = new Map(messages.map((m) => [m.id, m]));
    const threadsByRoot = new Map();
    const topLevelMessages = [];

    messages.forEach((m) => {
      if (m.thread_root_id && msgById.has(m.thread_root_id)) {
        if (!threadsByRoot.has(m.thread_root_id)) {
          threadsByRoot.set(m.thread_root_id, []);
        }
        threadsByRoot.get(m.thread_root_id).push(m);
      } else {
        topLevelMessages.push(m);
      }
    });

    msgsEl.className = 'flex-1 overflow-y-auto px-4 py-4 space-y-2 bg-white';
    msgsEl.innerHTML = topLevelMessages.map((m) => {
      const replies = threadsByRoot.get(m.id) || [];
      if (replies.length === 0) {
        return renderMessageRow(m, msgById);
      }
      return `
        <div class="rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
          <div class="px-1 pt-1">
            ${renderMessageRow(m, msgById)}
          </div>
          <div class="ml-11 mr-3 mb-3 mt-1 pl-3 border-l-2 border-indigo-300 bg-indigo-50/40 rounded-r-xl">
            <div class="pt-2 pb-1 flex items-center gap-1.5 text-[11px] font-extrabold text-indigo-700">
              <span>💬 スレッド（${replies.length}件の返信）</span>
            </div>
            <div class="divide-y divide-indigo-100/80">
              ${replies.map((r) => renderMessageRow(r, msgById, { isThreadReply: true })).join('')}
            </div>
          </div>
        </div>
      `;
    }).join('');

    msgsEl.scrollTop = msgsEl.scrollHeight;
  } catch (err) {
    console.error(err);
    msgsEl.innerHTML = `<p class="text-xs text-rose-500 text-center py-8">取得エラー: ${escapeHtml(err.message)}</p>`;
  }
}

export function bindAdminChatEvents() {
  document.getElementById('admin-chat-room-search')?.addEventListener('input', renderRoomList);
  document.querySelectorAll('.admin-chat-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentTypeFilter = btn.dataset.type || 'all';
      document.querySelectorAll('.admin-chat-filter-btn').forEach((b) => {
        const active = b.dataset.type === currentTypeFilter;
        b.className = active
          ? 'admin-chat-filter-btn px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-900 text-white'
          : 'admin-chat-filter-btn px-2.5 py-1 rounded-full text-[10px] font-bold bg-white text-slate-600 border border-slate-200';
      });
      renderRoomList();
    });
  });
}
