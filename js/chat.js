// ※既存の supabaseClient.js がある場合は、下の3行を差し替えて import してください
const SUPABASE_URL = 'YOUR_SUPABASE_URL';
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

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

  // ページ離脱時に確実に Realtime 接続を切る
  window.addEventListener('beforeunload', cleanupChannel);
}

// ===== イベント登録 =====
function bindEvents() {
  el.roomSearch.addEventListener('input', () => renderRoomList());

  el.backBtn.addEventListener('click', () => {
    cleanupChannel();
    activeRoom = null;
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
    .select('id, display_name, username, avatar_url')
    .in('id', missing);

  if (error) {
    console.warn('profiles取得エラー:', error);
    return;
  }
  (data || []).forEach(p => profileCache.set(p.id, p));
}

function getDisplayName(userId) {
  const p = profileCache.get(userId);
  return p?.display_name || p?.username || 'ユーザー';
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

  // 自分の last_read_at を取得
  const { data: myMemberships } = await supabase
    .from('chat_room_members')
    .select('room_id, last_read_at')
    .eq('user_id', currentUser.id);

  const lastReadMap = new Map((myMemberships || []).map(m => [m.room_id, m.last_read_at]));

  // DMの相手IDを抽出してプロフィールを事前取得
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

  // 最新メッセージと未読有無を取得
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

  // 並び順：global を先頭、それ以降は最新メッセージ順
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
  earliestMessageAt = null;
  hasMoreMessages = false;

  // スマホ表示切替
  el.sidebar.classList.add('hidden');
  el.sidebar.classList.add('md:flex');
  el.main.classList.remove('hidden');
  el.main.classList.add('flex');

  // ヘッダー・入力欄を有効化
  el.activeName.textContent = room.displayName;
  el.activeMeta.textContent =
    room.type === 'global' ? '全ユーザーが参加できるチャット' :
    room.type === 'class' ? 'クラスメンバー専用' :
    room.type === 'group' ? 'グループチャット' : '1対1のダイレクトメッセージ';

  el.input.disabled = false;
  el.sendBtn.disabled = false;

  // 未読解除
  room.hasUnread = false;
  renderRoomList();
  markRoomRead(room.id);

  // 最新30件読み込み
  el.messagesContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">読み込み中...</p>`;
  await fetchMessages(room.id, { initial: true });

  // Realtime 購読開始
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
    .select('id, room_id, user_id, body, created_at')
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

  const list = (data || []).reverse(); // 古い順→新しい順に
  hasMoreMessages = (data || []).length === PAGE_SIZE;
  el.loadMoreWrap.classList.toggle('hidden', !hasMoreMessages);

  if (list.length > 0) {
    earliestMessageAt = list[0].created_at;
    await fetchProfiles(list.map(m => m.user_id));
  }

  if (initial) {
    el.messagesContainer.innerHTML = '';
    if (list.length === 0) {
      el.messagesContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">まだメッセージがありません。最初に話しかけてみましょう！</p>`;
    } else {
      list.forEach(m => appendMessageElement(m, false));
      scrollToBottom();
    }
  } else {
    const prevHeight = el.messagesContainer.scrollHeight;
    const frag = document.createDocumentFragment();
    list.forEach(m => frag.appendChild(createMessageNode(m)));
    el.messagesContainer.prepend(frag);
    el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight - prevHeight;
  }
}

// ===== メッセージ描画 =====
function createMessageNode(msg) {
  const isMe = msg.user_id === currentUser.id;
  const senderName = isMe ? 'あなた' : getDisplayName(msg.user_id);
  const timeStr = formatTime(msg.created_at);

  const row = document.createElement('div');
  row.dataset.msgId = msg.id;
  row.className = `flex flex-col ${isMe ? 'items-end' : 'items-start'}`;

  row.innerHTML = `
    <span class="text-[10px] font-bold text-slate-400 mb-0.5 px-1">${escapeHtml(senderName)}</span>
    <div class="flex items-end gap-1.5 max-w-[82%] ${isMe ? 'flex-row-reverse' : 'flex-row'}">
      <div class="px-3.5 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words shadow-2xs ${
        isMe
          ? 'bg-indigo-600 text-white rounded-br-sm'
          : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
      }">${escapeHtml(msg.body)}</div>
      <div class="flex flex-col ${isMe ? 'items-end' : 'items-start'} shrink-0">
        <span class="text-[10px] text-slate-400 tabular-nums">${timeStr}</span>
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

function appendMessageElement(msg, autoScroll = true) {
  // 空メッセージ案内があれば消す
  if (el.messagesContainer.children.length === 1 && !el.messagesContainer.firstElementChild.dataset.msgId) {
    el.messagesContainer.innerHTML = '';
  }
  // 二重表示防止
  if (el.messagesContainer.querySelector(`[data-msg-id="${msg.id}"]`)) return;

  el.messagesContainer.appendChild(createMessageNode(msg));
  if (autoScroll) scrollToBottom();
}

function scrollToBottom() {
  el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight;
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
  const node = el.messagesContainer.querySelector(`[data-msg-id="${msgId}"]`);
  if (node) node.remove();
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
        appendMessageElement(msg, true);
        if (msg.user_id !== currentUser.id) markRoomRead(roomId);
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
      (payload) => {
        const node = el.messagesContainer.querySelector(`[data-msg-id="${payload.old.id}"]`);
        if (node) node.remove();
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
    .select('id, display_name, username')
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
      <span class="font-bold text-slate-700 truncate">${escapeHtml(p.display_name || p.username || 'ユーザー')}</span>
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

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

init();
