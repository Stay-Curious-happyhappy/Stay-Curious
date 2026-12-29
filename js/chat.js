import { supabaseClient as supabase } from './config.js';

const PAGE_SIZE = 30;
const COOLDOWN_MS = 1000; // 連投防止: 1秒間隔
const MAX_LENGTH = 1000;

let currentUser = null;
let allRooms = [];
let activeRoom = null;
let activeChannel = null;
let earliestMessageAt = null;
let hasMoreMessages = false;
let lastSentAt = 0;
let cooldownTimer = null;
let currentMessages = []; // 日付区切り・グルーピング計算用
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

// ===== 初期化 =====
async function init() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) {
    alert('ログインが必要です。ホーム画面に戻ります。');
    window.location.href = 'index.html';
    return;
  }
  currentUser = session.user;

  bindEvents();
  await loadRooms();

  // URLパラメータ確認 (?dm=userId または ?room=roomId)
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

// ===== イベント登録 =====
function bindEvents() {
  el.roomSearch.addEventListener('input', () => renderRoomList());

  el.backBtn.addEventListener('click', () => {
    cleanupChannel();
    activeRoom = null;
    currentMessages = [];
    el.main.classList.add('hidden');
    el.main.classList.remove('flex');
    el.sidebar.classList.remove('hidden');
  });

  el.loadMoreBtn.addEventListener('click', () => {
    if (activeRoom && earliestMessageAt) {
      fetchMessages(activeRoom.id, { before: earliestMessageAt });
    }
  });

  // 入力文字数カウント & テキストエリア高さ自動調整
  el.input.addEventListener('input', () => {
    const len = el.input.value.length;
    el.charCount.textContent = `${len} / ${MAX_LENGTH}`;
    el.charCount.classList.toggle('text-rose-500', len >= MAX_LENGTH);

    el.input.style.height = 'auto';
    el.input.style.height = `${Math.min(el.input.scrollHeight, 128)}px`;
  });

  // Enterで送信 / Shift+Enterで改行（日本語変換中は送信しない）
  el.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!el.sendBtn.disabled && el.input.value.trim()) {
        el.form.requestSubmit();
      }
    }
  });

  el.form.addEventListener('submit', handleSendMessage);

  // グループ作成モーダル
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

// ===== メッセージ取得（30件ずつ） =====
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

// ===== メッセージ一覧を丸ごと描画（日付区切り・連続投稿グルーピング） =====
function renderAllMessages() {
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
      lastMsg = null; // 日付をまたいだらグルーピングをリセット
    }

    const isGrouped = isSameGroup(lastMsg, msg);
    frag.appendChild(createMessageNode(msg, { isGrouped }));
    lastMsg = msg;
  });

  el.messagesContainer.appendChild(frag);
}

// 同じ人が5分以内に連続投稿したか判定
function isSameGroup(prev, curr) {
  if (!prev || !curr) return false;
  if (prev.user_id !== curr.user_id) return false;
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

// ===== メッセージ描画 =====
function createMessageNode(msg, { isGrouped = false } = {}) {
  const isMe = msg.user_id === currentUser.id;
  const senderName = isMe ? 'あなた' : getDisplayName(msg.user_id);
  const timeStr = formatTime(msg.created_at);
  const formattedBody = formatMessageBody(msg.body);

  const row = document.createElement('div');
  row.dataset.msgId = msg.id;
  row.className = `flex flex-col ${isMe ? 'items-end' : 'items-start'} ${isGrouped ? '-mt-1.5' : ''}`;

  row.innerHTML = `
    ${isGrouped ? '' : `<span class="text-[10px] font-bold text-slate-400 mb-0.5 px-1">${escapeHtml(senderName)}</span>`}
    <div class="flex items-end gap-1.5 max-w-[82%] ${isMe ? 'flex-row-reverse' : 'flex-row'}">
      <div class="px-3.5 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words shadow-2xs ${
        isMe
          ? 'bg-indigo-600 text-white rounded-br-sm'
          : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
      }">${formattedBody}</div>
      <div class="flex flex-col ${isMe ? 'items-end' : 'items-start'} shrink-0">
        <span class="text-[10px] text-slate-400 tabular-nums">${timeStr}${msg.updated_at ? ' (編集済)' : ''}</span>
        ${isMe ? `<button type="button" class="delete-msg-btn text-[10px] text-slate-400 hover:text-rose-500 transition">削除</button>` : ''}
      </div>
    </div>
  `;

  if (isMe) {
    const delBtn = row.querySelector('.delete-msg-btn');
    delBtn.addEventListener('click', () => deleteMessage(msg.id));
  }
  return row;
}

function appendMessage(msg, autoScroll = true) {
  // 二重表示防止
  if (currentMessages.some(m => m.id === msg.id)) return;
  currentMessages.push(msg);
  renderAllMessages();
  if (autoScroll) scrollToBottom();
}

function scrollToBottom() {
  el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight;
}

// ===== メッセージ本文の安全フォーマット（URL自動リンク / 太字 / コード / 引用） =====
function formatMessageBody(raw) {
  // まず全体を完全にエスケープ（XSS対策）
  let s = escapeHtml(raw);

  // インラインコード `code`
  s = s.replace(/`([^`\n]+)`/g, '<code class="px-1 py-0.5 rounded bg-black/10 font-mono text-[12px]">$1</code>');

  // 太字 **bold**
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong class="font-extrabold">$1</strong>');

  // URL自動リンク化 (http:// または https://)
  s = s.replace(/(https?:\/\/[^\s<]+)/g, (url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="underline break-all hover:opacity-80">${url}</a>`;
  });

  // 行頭の引用 (> text)
  s = s.split('\n').map(line => {
    if (line.startsWith('> ')) {
      return `<span class="block border-l-2 border-current/40 pl-2 opacity-85 my-0.5">${line.slice(5)}</span>`;
    }
    return line;
  }).join('\n');

  return s;
}

// ===== メッセージ送信（1秒クールダウン付き） =====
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
  const elapsed = now - lastSentAt;
  if (elapsed < COOLDOWN_MS) {
    showCooldownNotice();
    return;
  }

  el.sendBtn.disabled = true;
  const { error } = await supabase
    .from('chat_messages')
    .insert({
      room_id: activeRoom.id,
      user_id: currentUser.id,
      body,
    });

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

// ===== 自分のメッセージ削除 =====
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

// ===== Realtime 購読 =====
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
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

init();
