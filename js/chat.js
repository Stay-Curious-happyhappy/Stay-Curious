import { supabaseClient as supabase } from './config.js';

const PAGE_SIZE = 30;
const COOLDOWN_MS = 1000; // 連投防止: 1秒間隔
const MAX_LENGTH = 1000;
const QUICK_EMOJIS = ['👍', '❤️', '🎉', '😂', '👀'];

let currentUser = null;
let allRooms = [];
let activeRoom = null;
let activeChannel = null;
let earliestMessageAt = null;
let hasMoreMessages = false;
let lastSentAt = 0;
let cooldownTimer = null;
let currentMessages = [];
let reactionsMap = new Map(); // message_id -> [{ id, message_id, user_id, emoji }]
let replyingTo = null;        // 返信対象メッセージ
let editingMessageId = null;  // インライン編集中のメッセージID
const profileCache = new Map();

// DOM要素
const el = {
  roomList: document.getElementById('room-list'),
  roomSearch: document.getElementById('room-search-input'),
  sidebar: document.getElementById('chat-sidebar'),
  main: document.getElementById('chat-main'),
  backBtn: document.getElementById('back-to-rooms-btn'),
  activeName: document.getElementById('active-room-name'),
  activeMeta: document.getElementById('active-room-meta'),
  realtimeStatus: document.getElementById('realtime-status'),
  messagesContainer: document.getElementById('messages-container'),
  loadMoreWrap: document.getElementById('load-more-wrap'),
  loadMoreBtn: document.getElementById('load-more-btn'),
  form: document.getElementById('message-form'),
  input: document.getElementById('message-input'),
  sendBtn: document.getElementById('send-message-btn'),
  charCount: document.getElementById('char-count'),
  cooldownNotice: document.getElementById('cooldown-notice'),
  // グループモーダル
  openGroupBtn: document.getElementById('open-group-modal-btn'),
  closeGroupBtn: document.getElementById('close-group-modal-btn'),
  cancelGroupBtn: document.getElementById('cancel-group-modal-btn'),
  groupModal: document.getElementById('group-modal'),
  groupForm: document.getElementById('group-create-form'),
  groupNameInput: document.getElementById('group-name-input'),
  groupMemberList: document.getElementById('group-member-list'),
  submitGroupBtn: document.getElementById('submit-group-create-btn'),
};

// 動的生成するバー（HTMLを変えなくても動くように自動挿入）
let pinnedBar = null;
let replyBar = null;

// ===== 初期化 =====
async function init() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) {
    alert('ログインが必要です。ホーム画面に戻ります。');
    window.location.href = 'index.html';
    return;
  }
  currentUser = session.user;

  setupDynamicBars();
  bindEvents();
  await loadRooms();

  const params = new URLSearchParams(window.location.search);
  const dmTargetId = params.get('dm');
  const roomIdParam = params.get('room');

  if (dmTargetId && dmTargetId !== currentUser.id) {
    await openOrCreateDm(dmTargetId);
  } else if (roomIdParam) {
    const found = allRooms.find(r => r.id === roomIdParam);
    if (found) await openRoom(found);
  }

  window.addEventListener('beforeunload', cleanupChannel);
}

// ピン留めバーとリプライプレビューバーをJSで自動生成
function setupDynamicBars() {
  // ピン留めバー（messagesContainer の直前に挿入）
  pinnedBar = document.createElement('div');
  pinnedBar.id = 'pinned-messages-bar';
  pinnedBar.className = 'hidden bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center gap-2 shrink-0';
  el.messagesContainer.parentNode.insertBefore(pinnedBar, el.messagesContainer);

  // リプライバー（message-form の直前に挿入）
  replyBar = document.createElement('div');
  replyBar.id = 'reply-preview-bar';
  replyBar.className = 'hidden bg-indigo-50 border-t border-indigo-200 px-4 py-2 text-xs text-indigo-900 flex items-center justify-between gap-2 shrink-0';
  el.form.parentNode.insertBefore(replyBar, el.form);
}

// ===== イベント登録 =====
function bindEvents() {
  el.roomSearch.addEventListener('input', () => renderRoomList());

  el.backBtn.addEventListener('click', () => {
    cleanupChannel();
    activeRoom = null;
    currentMessages = [];
    reactionsMap.clear();
    clearReply();
    editingMessageId = null;
    pinnedBar.classList.add('hidden');
    el.main.classList.add('hidden');
    el.main.classList.remove('flex');
    el.sidebar.classList.remove('hidden');
  });

  el.loadMoreBtn.addEventListener('click', () => {
    if (activeRoom && earliestMessageAt) {
      fetchMessages(activeRoom.id, { before: earliestMessageAt });
    }
  });

  el.input.addEventListener('input', () => {
    const len = el.input.value.length;
    el.charCount.textContent = `${len} / ${MAX_LENGTH}`;
    el.charCount.classList.toggle('text-rose-500', len >= MAX_LENGTH);

    el.input.style.height = 'auto';
    el.input.style.height = `${Math.min(el.input.scrollHeight, 128)}px`;
  });

  // Enterで送信 / Shift+Enterで改行
  el.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!el.sendBtn.disabled && el.input.value.trim()) {
        el.form.requestSubmit();
      }
    }
    if (e.key === 'Escape' && replyingTo) {
      clearReply();
    }
  });

  el.form.addEventListener('submit', handleSendMessage);

  el.openGroupBtn.addEventListener('click', openGroupModal);
  el.closeGroupBtn.addEventListener('click', closeGroupModal);
  el.cancelGroupBtn.addEventListener('click', closeGroupModal);
  el.groupForm.addEventListener('submit', handleCreateGroup);
}

// ===== プロフィール取得（キャッシュ付き） =====
async function fetchProfiles(userIds) {
  const missing = [...new Set(userIds.filter(id => id && !profileCache.has(id)))];
  if (missing.length === 0) return;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url')
    .in('id', missing);

  if (error) {
    console.warn('profiles取得エラー:', error);
    return;
  }
  (data || []).forEach(p => profileCache.set(p.id, p));
}

function getDisplayName(userId) {
  const p = profileCache.get(userId);
  return p?.display_name || 'ユーザー';
}

// ===== ルーム一覧読み込み（未読判定付き） =====
async function loadRooms() {
  el.roomList.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">読み込み中...</p>`;

  const { data: rooms, error } = await supabase
    .from('chat_rooms')
    .select('id, type, name, class_id, dm_key, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    console.error(error);
    el.roomList.innerHTML = `<p class="text-xs text-rose-500 text-center py-8">ルームの取得に失敗しました</p>`;
    return;
  }

  const { data: myMemberships } = await supabase
    .from('chat_room_members')
    .select('room_id, last_read_at')
    .eq('user_id', currentUser.id);

  const lastReadMap = new Map((myMemberships || []).map(m => [m.room_id, m.last_read_at]));

  const dmPartnerIds = [];
  (rooms || []).forEach(r => {
    if (r.type === 'dm' && r.dm_key) {
      const ids = r.dm_key.split(':');
      const partnerId = ids.find(id => id !== currentUser.id);
      if (partnerId) {
        r.partnerId = partnerId;
        dmPartnerIds.push(partnerId);
      }
    }
  });
  await fetchProfiles(dmPartnerIds);

  const enriched = await Promise.all((rooms || []).map(async (r) => {
    const { data: latest } = await supabase
      .from('chat_messages')
      .select('body, created_at, user_id')
      .eq('room_id', r.id)
      .order('created_at', { ascending: false })
      .limit(1);

    const lastMsg = latest?.[0] || null;
    const lastReadAt = lastReadMap.get(r.id);

    let hasUnread = false;
    if (lastMsg && lastMsg.user_id !== currentUser.id && lastReadAt) {
      hasUnread = new Date(lastMsg.created_at) > new Date(lastReadAt);
    }

    return {
      ...r,
      displayName: getRoomTitle(r),
      lastMsg,
      hasUnread,
      sortTime: lastMsg?.created_at || r.created_at,
    };
  }));

  enriched.sort((a, b) => {
    if (a.type === 'global' && b.type !== 'global') return -1;
    if (b.type === 'global' && a.type !== 'global') return 1;
    return new Date(b.sortTime) - new Date(a.sortTime);
  });

  allRooms = enriched;
  renderRoomList();
}

function getRoomTitle(room) {
  if (room.type === 'global') return room.name || '🌐 全体チャット';
  if (room.type === 'dm') return getDisplayName(room.partnerId);
  return room.name || (room.type === 'class' ? 'クラスチャット' : 'グループチャット');
}

function getRoomBadge(type) {
  switch (type) {
    case 'global': return { label: '全体', cls: 'bg-emerald-100 text-emerald-700' };
    case 'class': return { label: 'クラス', cls: 'bg-amber-100 text-amber-700' };
    case 'group': return { label: 'グループ', cls: 'bg-indigo-100 text-indigo-700' };
    default: return { label: 'DM', cls: 'bg-slate-100 text-slate-600' };
  }
}

function renderRoomList() {
  const q = el.roomSearch.value.trim().toLowerCase();
  const filtered = q
    ? allRooms.filter(r => r.displayName.toLowerCase().includes(q))
    : allRooms;

  if (filtered.length === 0) {
    el.roomList.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">ルームがありません</p>`;
    return;
  }

  el.roomList.innerHTML = '';
  filtered.forEach(room => {
    const isActive = activeRoom?.id === room.id;
    const badge = getRoomBadge(room.type);
    const preview = room.lastMsg ? room.lastMsg.body : 'まだメッセージはありません';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full text-left px-3 py-2.5 rounded-xl transition flex items-start gap-2.5 ${
      isActive ? 'bg-indigo-50 ring-1 ring-indigo-200' : 'hover:bg-slate-50'
    }`;

    btn.innerHTML = `
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-1.5 mb-0.5">
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${badge.cls} shrink-0">${badge.label}</span>
          <span class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(room.displayName)}</span>
          ${room.hasUnread ? '<span class="w-2 h-2 rounded-full bg-rose-500 shrink-0 ml-auto" title="未読"></span>' : ''}
        </div>
        <p class="text-[11px] text-slate-500 truncate">${escapeHtml(preview)}</p>
      </div>
    `;
    btn.addEventListener('click', () => openRoom(room));
    el.roomList.appendChild(btn);
  });
}

// ===== DMルーム作成または取得 =====
async function openOrCreateDm(targetUserId) {
  const { data: roomId, error } = await supabase.rpc('get_or_create_dm_room', {
    target_user_id: targetUserId,
  });

  if (error) {
    console.error(error);
    alert('チャットルームの作成に失敗しました。');
    return;
  }

  await loadRooms();
  const room = allRooms.find(r => r.id === roomId);
  if (room) await openRoom(room);
}

// ===== ルームを開く =====
async function openRoom(room) {
  cleanupChannel();
  activeRoom = room;
  currentMessages = [];
  reactionsMap.clear();
  clearReply();
  editingMessageId = null;
  earliestMessageAt = null;
  hasMoreMessages = false;

  el.sidebar.classList.add('hidden');
  el.sidebar.classList.add('md:flex');
  el.main.classList.remove('hidden');
  el.main.classList.add('flex');

  el.activeName.textContent = room.displayName;
  el.activeMeta.textContent =
    room.type === 'global' ? '全ユーザーが参加できるチャット' :
    room.type === 'class' ? 'クラスメンバー専用' :
    room.type === 'group' ? 'グループチャット' : '1対1のダイレクトメッセージ';

  el.input.disabled = false;
  el.sendBtn.disabled = false;

  room.hasUnread = false;
  renderRoomList();
  markRoomRead(room.id);

  el.messagesContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">読み込み中...</p>`;
  await fetchMessages(room.id, { initial: true });

  subscribeToRoom(room.id);
}

async function markRoomRead(roomId) {
  await supabase
    .from('chat_room_members')
    .update({ last_read_at: new Date().toISOString() })
    .eq('room_id', roomId)
    .eq('user_id', currentUser.id);
}

// ===== メッセージ取得（30件ずつ＋リアクション一括取得） =====
async function fetchMessages(roomId, { initial = false, before = null } = {}) {
  let query = supabase
    .from('chat_messages')
    .select('id, room_id, user_id, body, created_at, updated_at, reply_to_id, is_pinned')
    .eq('room_id', roomId)
    .order('created_at', { ascending: false })
    .limit(PAGE_SIZE);

  if (before) {
    query = query.lt('created_at', before);
  }

  const { data, error } = await query;
  if (error) {
    console.error(error);
    if (initial) {
      el.messagesContainer.innerHTML = `<p class="text-xs text-rose-500 text-center py-8">メッセージの取得に失敗しました</p>`;
    }
    return;
  }

  const list = (data || []).reverse();
  hasMoreMessages = (data || []).length === PAGE_SIZE;
  el.loadMoreWrap.classList.toggle('hidden', !hasMoreMessages);

  if (list.length > 0) {
    earliestMessageAt = list[0].created_at;
    await fetchProfiles(list.map(m => m.user_id));
    await fetchReactionsForMessages(list.map(m => m.id));
  }

  if (initial) {
    currentMessages = list;
    renderAllMessages();
    scrollToBottom();
  } else {
    const prevHeight = el.messagesContainer.scrollHeight;
    currentMessages = [...list, ...currentMessages];
    renderAllMessages();
    el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight - prevHeight;
  }
}

async function fetchReactionsForMessages(messageIds) {
  if (!messageIds || messageIds.length === 0) return;
  const { data, error } = await supabase
    .from('chat_reactions')
    .select('id, message_id, user_id, emoji')
    .in('message_id', messageIds);

  if (error) {
    console.warn('reactions取得エラー:', error);
    return;
  }
  (data || []).forEach(r => {
    const arr = reactionsMap.get(r.message_id) || [];
    if (!arr.some(x => x.id === r.id)) {
      arr.push(r);
      reactionsMap.set(r.message_id, arr);
    }
  });
}

// ===== ピン留めバー描画 =====
function renderPinnedBar() {
  const pinned = currentMessages.filter(m => m.is_pinned);
  if (pinned.length === 0) {
    pinnedBar.classList.add('hidden');
    pinnedBar.innerHTML = '';
    return;
  }
  const latest = pinned[pinned.length - 1];
  pinnedBar.classList.remove('hidden');
  pinnedBar.innerHTML = `
    <span class="shrink-0 font-bold">📌 ピン留め (${pinned.length})</span>
    <button type="button" class="flex-1 text-left truncate hover:underline">${escapeHtml(latest.body)}</button>
  `;
  pinnedBar.querySelector('button').addEventListener('click', () => jumpToMessage(latest.id));
}

// ===== メッセージ一覧を描画 =====
function renderAllMessages() {
  renderPinnedBar();
  el.messagesContainer.innerHTML = '';

  if (currentMessages.length === 0) {
    el.messagesContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">まだメッセージがありません。最初に話しかけてみましょう！</p>`;
    return;
  }

  const frag = document.createDocumentFragment();
  let lastDateKey = null;
  let lastMsg = null;

  currentMessages.forEach((msg) => {
    const dateKey = getDateKey(msg.created_at);
    if (dateKey !== lastDateKey) {
      frag.appendChild(createDateSeparator(msg.created_at));
      lastDateKey = dateKey;
      lastMsg = null;
    }

    const isGrouped = isSameGroup(lastMsg, msg);
    frag.appendChild(createMessageNode(msg, { isGrouped }));
    lastMsg = msg;
  });

  el.messagesContainer.appendChild(frag);
}

function isSameGroup(prev, curr) {
  if (!prev || !curr) return false;
  if (prev.user_id !== curr.user_id) return false;
  if (curr.reply_to_id) return false; // リプライは区切って見やすく
  const diffMs = new Date(curr.created_at) - new Date(prev.created_at);
  return diffMs >= 0 && diffMs < 5 * 60 * 1000;
}

function createDateSeparator(iso) {
  const wrap = document.createElement('div');
  wrap.className = 'flex items-center gap-3 my-3 select-none';
  wrap.innerHTML = `
    <div class="flex-1 h-px bg-slate-200"></div>
    <span class="text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">${escapeHtml(formatDateLabel(iso))}</span>
    <div class="flex-1 h-px bg-slate-200"></div>
  `;
  return wrap;
}

// ===== メッセージ描画（リアクション・返信・編集・ピン） =====
function createMessageNode(msg, { isGrouped = false } = {}) {
  const isMe = msg.user_id === currentUser.id;
  const senderName = isMe ? 'あなた' : getDisplayName(msg.user_id);
  const timeStr = formatTime(msg.created_at);
  const isEditing = editingMessageId === msg.id;

  const row = document.createElement('div');
  row.dataset.msgId = msg.id;
  row.className = `group flex flex-col ${isMe ? 'items-end' : 'items-start'} ${isGrouped ? '-mt-1' : 'mt-1'} transition-colors rounded-lg`;

  // 返信元の引用表示
  let replyHtml = '';
  if (msg.reply_to_id) {
    const parent = currentMessages.find(m => m.id === msg.reply_to_id);
    const parentText = parent ? `${getDisplayName(parent.user_id)}: ${parent.body}` : '元のメッセージ';
    replyHtml = `
      <button type="button" data-jump-id="${msg.reply_to_id}" class="jump-reply-btn max-w-[78%] text-[11px] text-slate-500 bg-slate-100 hover:bg-slate-200 border-l-2 border-indigo-400 px-2 py-0.5 rounded mb-0.5 truncate text-left">
        ↩ ${escapeHtml(parentText)}
      </button>
    `;
  }

  // 本文またはインライン編集フォーム
  let bubbleHtml = '';
  if (isEditing) {
    bubbleHtml = `
      <div class="w-full max-w-[360px] bg-white border border-indigo-300 rounded-xl p-2 shadow-sm">
        <textarea class="edit-textarea w-full text-sm text-slate-800 border border-slate-200 rounded-lg p-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none" rows="2">${escapeHtml(msg.body)}</textarea>
        <div class="flex justify-end gap-1.5 mt-1.5">
          <button type="button" class="cancel-edit-btn text-[11px] px-2 py-1 rounded bg-slate-100 text-slate-600 hover:bg-slate-200">キャンセル</button>
          <button type="button" class="save-edit-btn text-[11px] px-2.5 py-1 rounded bg-indigo-600 text-white font-bold hover:bg-indigo-700">保存</button>
        </div>
      </div>
    `;
  } else {
    bubbleHtml = `
      <div class="px-3.5 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words shadow-2xs ${
        isMe
          ? 'bg-indigo-600 text-white rounded-br-sm'
          : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
      } ${msg.is_pinned ? 'ring-2 ring-amber-300' : ''}">${formatMessageBody(msg.body)}</div>
    `;
  }

  // アクションツールバー（ホバー時に表示）
  const actionsHtml = `
    <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition bg-white border border-slate-200 rounded-full px-1 py-0.5 shadow-xs mt-0.5">
      ${QUICK_EMOJIS.map(em => `<button type="button" data-emoji="${em}" class="react-btn text-xs hover:scale-125 transition px-1" title="${em}">${em}</button>`).join('')}
      <button type="button" class="reply-btn text-[10px] text-slate-500 hover:text-indigo-600 px-1.5 border-l border-slate-200">返信</button>
      ${isMe ? `<button type="button" class="pin-btn text-[10px] text-slate-500 hover:text-amber-600 px-1">${msg.is_pinned ? '解除' : 'ピン'}</button>` : ''}
      ${isMe ? `<button type="button" class="edit-btn text-[10px] text-slate-500 hover:text-indigo-600 px-1">編集</button>` : ''}
      ${isMe ? `<button type="button" class="delete-msg-btn text-[10px] text-slate-500 hover:text-rose-500 px-1">削除</button>` : ''}
    </div>
  `;

  // 付与済みリアクションのピル表示
  const reactionList = reactionsMap.get(msg.id) || [];
  const counts = new Map();
  reactionList.forEach(r => {
    const entry = counts.get(r.emoji) || { count: 0, mine: false };
    entry.count += 1;
    if (r.user_id === currentUser.id) entry.mine = true;
    counts.set(r.emoji, entry);
  });

  let reactionsHtml = '';
  if (counts.size > 0) {
    reactionsHtml = `<div class="flex flex-wrap gap-1 mt-1 px-1">` +
      [...counts.entries()].map(([emoji, info]) => `
        <button type="button" data-emoji="${emoji}" class="react-btn inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full border transition ${
          info.mine
            ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-bold'
            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
        }">${emoji}<span>${info.count}</span></button>
      `).join('') +
      `</div>`;
  }

  row.innerHTML = `
    ${isGrouped ? '' : `<span class="text-[10px] font-bold text-slate-400 mb-0.5 px-1">${msg.is_pinned ? '📌 ' : ''}${escapeHtml(senderName)}</span>`}
    ${replyHtml}
    <div class="flex items-end gap-1.5 max-w-[85%] ${isMe ? 'flex-row-reverse' : 'flex-row'}">
      ${bubbleHtml}
      <span class="text-[10px] text-slate-400 tabular-nums shrink-0">${timeStr}${msg.updated_at ? ' (編集済)' : ''}</span>
    </div>
    ${reactionsHtml}
    ${isEditing ? '' : actionsHtml}
  `;

  // イベント紐づけ
  row.querySelectorAll('.react-btn').forEach(btn => {
    btn.addEventListener('click', () => toggleReaction(msg.id, btn.dataset.emoji));
  });
  const replyBtn = row.querySelector('.reply-btn');
  if (replyBtn) replyBtn.addEventListener('click', () => startReply(msg));

  const jumpBtn = row.querySelector('.jump-reply-btn');
  if (jumpBtn) jumpBtn.addEventListener('click', () => jumpToMessage(jumpBtn.dataset.jumpId));

  if (isMe) {
    const pinBtn = row.querySelector('.pin-btn');
    if (pinBtn) pinBtn.addEventListener('click', () => togglePin(msg));

    const editBtn = row.querySelector('.edit-btn');
    if (editBtn) editBtn.addEventListener('click', () => {
      editingMessageId = msg.id;
      renderAllMessages();
    });

    const delBtn = row.querySelector('.delete-msg-btn');
    if (delBtn) delBtn.addEventListener('click', () => deleteMessage(msg.id));
  }

  if (isEditing) {
    const textarea = row.querySelector('.edit-textarea');
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    row.querySelector('.cancel-edit-btn').addEventListener('click', () => {
      editingMessageId = null;
      renderAllMessages();
    });
    row.querySelector('.save-edit-btn').addEventListener('click', () => saveEdit(msg.id, textarea.value));
  }

  return row;
}

// ===== リプライ =====
function startReply(msg) {
  replyingTo = msg;
  replyBar.classList.remove('hidden');
  replyBar.innerHTML = `
    <span class="truncate"><strong>${escapeHtml(getDisplayName(msg.user_id))}</strong> に返信: ${escapeHtml(msg.body)}</span>
    <button type="button" id="cancel-reply-btn" class="text-indigo-600 hover:text-indigo-800 font-bold shrink-0">✕</button>
  `;
  replyBar.querySelector('#cancel-reply-btn').addEventListener('click', clearReply);
  el.input.focus();
}

function clearReply() {
  replyingTo = null;
  if (replyBar) {
    replyBar.classList.add('hidden');
    replyBar.innerHTML = '';
  }
}

function jumpToMessage(msgId) {
  const target = el.messagesContainer.querySelector(`[data-msg-id="${msgId}"]`);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.classList.add('bg-amber-100');
  setTimeout(() => target.classList.remove('bg-amber-100'), 1400);
}

// ===== メッセージ編集 =====
async function saveEdit(msgId, newBodyRaw) {
  const body = newBodyRaw.trim();
  if (!body) return;
  if (body.length > MAX_LENGTH) {
    alert(`メッセージは${MAX_LENGTH}文字以内で入力してください。`);
    return;
  }

  const { error } = await supabase
    .from('chat_messages')
    .update({ body, updated_at: new Date().toISOString() })
    .eq('id', msgId)
    .eq('user_id', currentUser.id);

  if (error) {
    console.error(error);
    alert('編集の保存に失敗しました。');
    return;
  }

  editingMessageId = null;
  const idx = currentMessages.findIndex(m => m.id === msgId);
  if (idx !== -1) {
    currentMessages[idx] = { ...currentMessages[idx], body, updated_at: new Date().toISOString() };
  }
  renderAllMessages();
}

// ===== ピン留め =====
async function togglePin(msg) {
  const nextVal = !msg.is_pinned;
  const { error } = await supabase
    .from('chat_messages')
    .update({ is_pinned: nextVal })
    .eq('id', msg.id)
    .eq('user_id', currentUser.id);

  if (error) {
    console.error(error);
    alert('ピン留めの更新に失敗しました。');
    return;
  }
  msg.is_pinned = nextVal;
  renderAllMessages();
}

// ===== 絵文字リアクション =====
async function toggleReaction(messageId, emoji) {
  const list = reactionsMap.get(messageId) || [];
  const existing = list.find(r => r.user_id === currentUser.id && r.emoji === emoji);

  if (existing) {
    const { error } = await supabase
      .from('chat_reactions')
      .delete()
      .eq('id', existing.id)
      .eq('user_id', currentUser.id);
    if (error) {
      console.error(error);
      return;
    }
    reactionsMap.set(messageId, list.filter(r => r.id !== existing.id));
    renderAllMessages();
  } else {
    const { data, error } = await supabase
      .from('chat_reactions')
      .insert({ message_id: messageId, user_id: currentUser.id, emoji })
      .select('id, message_id, user_id, emoji')
      .single();
    if (error) {
      console.error(error);
      return;
    }
    const updated = reactionsMap.get(messageId) || [];
    if (!updated.some(r => r.id === data.id)) {
      updated.push(data);
      reactionsMap.set(messageId, updated);
    }
    renderAllMessages();
  }
}

function appendMessage(msg, autoScroll = true) {
  if (currentMessages.some(m => m.id === msg.id)) return;
  currentMessages.push(msg);
  renderAllMessages();
  if (autoScroll) scrollToBottom();
}

function scrollToBottom() {
  el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight;
}

// ===== 本文フォーマット（URL自動リンク / 太字 / コード / 引用） =====
function formatMessageBody(raw) {
  let s = escapeHtml(raw);
  s = s.replace(/`([^`\n]+)`/g, '<code class="px-1 py-0.5 rounded bg-black/10 font-mono text-[12px]">$1</code>');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong class="font-extrabold">$1</strong>');
  s = s.replace(/(https?:\/\/[^\s<]+)/g, (url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="underline break-all hover:opacity-80">${url}</a>`;
  });
  const gtEntity = '&' + 'gt; ';
  s = s.split('\n').map(line => {
    if (line.startsWith(gtEntity)) {
      return `<span class="block border-l-2 border-current/40 pl-2 opacity-85 my-0.5">${line.slice(gtEntity.length)}</span>`;
    }
    return line;
  }).join('\n');
  return s;
}

// ===== メッセージ送信 =====
async function handleSendMessage(e) {
  e.preventDefault();
  if (!activeRoom) return;

  const body = el.input.value.trim();
  if (!body) return;
  if (body.length > MAX_LENGTH) {
    alert(`メッセージは${MAX_LENGTH}文字以内で入力してください。`);
    return;
  }

  const now = Date.now();
  if (now - lastSentAt < COOLDOWN_MS) {
    showCooldownNotice();
    return;
  }

  el.sendBtn.disabled = true;
  const payload = {
    room_id: activeRoom.id,
    user_id: currentUser.id,
    body,
    reply_to_id: replyingTo ? replyingTo.id : null,
  };

  const { error } = await supabase.from('chat_messages').insert(payload);

  if (error) {
    console.error(error);
    alert('送信に失敗しました。');
    el.sendBtn.disabled = false;
    return;
  }

  lastSentAt = Date.now();
  el.input.value = '';
  el.input.style.height = 'auto';
  el.charCount.textContent = `0 / ${MAX_LENGTH}`;
  clearReply();
  el.sendBtn.disabled = false;
  el.input.focus();
  showCooldownNotice();
}

function showCooldownNotice() {
  if (cooldownTimer) clearTimeout(cooldownTimer);
  el.cooldownNotice.textContent = '連投防止中（1秒お待ちください）';
  cooldownTimer = setTimeout(() => {
    el.cooldownNotice.textContent = '';
  }, COOLDOWN_MS);
}

// ===== メッセージ削除 =====
async function deleteMessage(msgId) {
  if (!confirm('このメッセージを削除しますか？')) return;

  const { error } = await supabase
    .from('chat_messages')
    .delete()
    .eq('id', msgId)
    .eq('user_id', currentUser.id);

  if (error) {
    console.error(error);
    alert('削除に失敗しました。');
    return;
  }
  currentMessages = currentMessages.filter(m => m.id !== msgId);
  renderAllMessages();
}

// ===== Realtime 購読（メッセージ + リアクション） =====
function subscribeToRoom(roomId) {
  setRealtimeStatus('接続中...', 'bg-amber-100 text-amber-700');

  activeChannel = supabase
    .channel(`chat-room-${roomId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
      async (payload) => {
        const msg = payload.new;
        await fetchProfiles([msg.user_id]);
        appendMessage(msg, true);
        if (msg.user_id !== currentUser.id) markRoomRead(roomId);
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
      (payload) => {
        const updated = payload.new;
        const idx = currentMessages.findIndex(m => m.id === updated.id);
        if (idx !== -1) {
          currentMessages[idx] = updated;
          renderAllMessages();
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
      (payload) => {
        currentMessages = currentMessages.filter(m => m.id !== payload.old.id);
        renderAllMessages();
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_reactions' },
      (payload) => {
        const r = payload.new;
        if (!currentMessages.some(m => m.id === r.message_id)) return;
        const list = reactionsMap.get(r.message_id) || [];
        if (!list.some(x => x.id === r.id)) {
          list.push(r);
          reactionsMap.set(r.message_id, list);
          renderAllMessages();
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'chat_reactions' },
      (payload) => {
        const oldId = payload.old.id;
        for (const [msgId, list] of reactionsMap.entries()) {
          if (list.some(x => x.id === oldId)) {
            reactionsMap.set(msgId, list.filter(x => x.id !== oldId));
            renderAllMessages();
            break;
          }
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setRealtimeStatus('リアルタイム接続中', 'bg-emerald-100 text-emerald-700');
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
        setRealtimeStatus('切断', 'bg-rose-100 text-rose-700');
      }
    });
}

function cleanupChannel() {
  if (activeChannel) {
    supabase.removeChannel(activeChannel);
    activeChannel = null;
  }
  setRealtimeStatus('未接続', 'bg-slate-100 text-slate-500');
}

function setRealtimeStatus(text, cls) {
  el.realtimeStatus.textContent = text;
  el.realtimeStatus.className = `text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${cls}`;
}

// ===== グループチャット新規作成 =====
async function openGroupModal() {
  el.groupModal.classList.remove('hidden');
  el.groupNameInput.value = '';
  el.groupMemberList.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">ユーザーを読み込み中...</p>`;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name')
    .neq('id', currentUser.id)
    .order('display_name', { ascending: true })
    .limit(50);

  if (error || !data || data.length === 0) {
    el.groupMemberList.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">招待できるユーザーがいません</p>`;
    return;
  }

  el.groupMemberList.innerHTML = '';
  data.forEach(p => {
    const label = document.createElement('label');
    label.className = 'flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 cursor-pointer text-xs';
    label.innerHTML = `
      <input type="checkbox" value="${p.id}" class="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
      <span class="font-bold text-slate-700 truncate">${escapeHtml(p.display_name || 'ユーザー')}</span>
    `;
    el.groupMemberList.appendChild(label);
  });
}

function closeGroupModal() {
  el.groupModal.classList.add('hidden');
}

async function handleCreateGroup(e) {
  e.preventDefault();
  const name = el.groupNameInput.value.trim();
  const checkedIds = [...el.groupMemberList.querySelectorAll('input[type="checkbox"]:checked')].map(i => i.value);
  if (!name) return;

  el.submitGroupBtn.disabled = true;

  const { data: room, error: roomError } = await supabase
    .from('chat_rooms')
    .insert({ type: 'group', name, created_by: currentUser.id })
    .select('id')
    .single();

  if (roomError || !room) {
    console.error(roomError);
    alert('グループの作成に失敗しました。');
    el.submitGroupBtn.disabled = false;
    return;
  }

  const memberRows = [currentUser.id, ...checkedIds].map(uid => ({
    room_id: room.id,
    user_id: uid,
  }));

  const { error: memberError } = await supabase.from('chat_room_members').insert(memberRows);
  if (memberError) {
    console.error(memberError);
  }

  el.submitGroupBtn.disabled = false;
  closeGroupModal();
  await loadRooms();
  const created = allRooms.find(r => r.id === room.id);
  if (created) await openRoom(created);
}

// ===== ユーティリティ =====
function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
}

function getDateKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function formatDateLabel(iso) {
  const d = new Date(iso);
  const now = new Date();
  const todayKey = getDateKey(now.toISOString());
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestKey = getDateKey(yest.toISOString());
  const key = getDateKey(iso);

  if (key === todayKey) return '今日';
  if (key === yestKey) return '昨日';
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function escapeHtml(str) {
  const amp = '&' + 'amp;';
  const lt = '&' + 'lt;';
  const gt = '&' + 'gt;';
  const quot = '&' + 'quot;';
  const apos = '&#' + '39;';
  return String(str ?? '')
    .replaceAll('&', amp)
    .replaceAll('<', lt)
    .replaceAll('>', gt)
    .replaceAll('"', quot)
    .replaceAll("'", apos);
}

init();
