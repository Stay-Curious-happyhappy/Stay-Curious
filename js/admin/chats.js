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
      .select('id, user_id, body, created_at, is_pinned, thread_root_id')
      .eq('room_id', room.id)
      .order('created_at', { ascending: true })
      .limit(300);

    if (error) throw error;

    if (!messages || messages.length === 0) {
      msgsEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-12">まだメッセージがありません</p>`;
      return;
    }

    msgsEl.innerHTML = messages.map((m) => {
      const senderName = state.profilesMap[m.user_id] || 'ユーザー';
      return `
        <div class="bg-white rounded-2xl border border-slate-200/80 px-3.5 py-2.5 shadow-2xs ${
          m.thread_root_id ? 'ml-6 border-l-4 border-l-indigo-300' : ''
        }">
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="text-[11px] font-extrabold text-slate-800">
              ${m.is_pinned ? '📌 ' : ''}${m.thread_root_id ? '💬 ' : ''}${escapeHtml(senderName)}
            </span>
            <span class="text-[10px] text-slate-400 tabular-nums">${formatDateTime(m.created_at)}</span>
          </div>
          <p class="text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed">${escapeHtml(m.body || '')}</p>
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
