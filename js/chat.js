import { state, el, PAGE_SIZE, COOLDOWN_MS, MAX_LENGTH, QUICK_EMOJIS, getDisplayName } from './chat/state.js';
import { escapeHtml, formatMessageBody, formatTime } from './chat/utils.js';
import {
  supabase,
  getSessionUser,
  fetchProfiles,
  fetchAllRooms,
  getOrCreateDmRoom,
  markRoomRead,
  fetchRoomMessages,
  fetchReactionsForMessages,
  sendMessageApi,
  updateMessageApi,
  deleteMessageApi,
  togglePinApi,
  addReactionApi,
  removeReactionApi,
  fetchCandidateProfiles,
  createGroupRoomApi,
  fetchRoomMembers,
  fetchRoomMembersWithRoles,
  addRoomMembersApi,
  leaveRoomApi,
  renameGroupRoomApi,
  updateMemberRoleApi,
  removeRoomMemberApi,
  deleteGroupRoomApi,
  searchRoomMessagesApi,
  fetchReadByForMessage,
  fetchThreadMessagesApi,
  fetchAllThreadsApi
} from './chat/api.js';
import { renderRoomList, renderAllMessages, renderHomeView, setRealtimeStatus, scrollToBottom } from './chat/render.js';
import { showAlertModal } from './ui.js';

let globalRoomChannel = null;
let searchBar = null;
let searchResults = null;
let membersBtn = null;
let searchToggleBtn = null;
let memberModal = null;
let threadPanelEl = null;
let editingThreadMsgId = null;

const messageHandlers = {
  onJump: jumpToMessage,
  onReply: startReply,
  onOpenThread: (msg) => openThreadPanel(msg),
  onToggleReaction: toggleReaction,
  onTogglePin: togglePin,
  onShowReadInfo: showReadInfo,
  onStartEdit: (msgId) => {
    state.editingMessageId = msgId;
    rerenderMessages();
  },
  onCancelEdit: () => {
    state.editingMessageId = null;
    rerenderMessages();
  },
  onSaveEdit: saveEdit,
  onDelete: deleteMessage,
};

function rerenderMessages() {
  renderAllMessages(messageHandlers);
}

// ===== Google Chat風 URLルーティング =====
function updateUrlForRoom(room, { replace = false } = {}) {
  const url = new URL(window.location.href);
  url.searchParams.delete('view');
  url.searchParams.delete('dm');
  url.searchParams.delete('space');
  url.searchParams.delete('room');
  if (!room) {
    url.searchParams.set('view', 'home');
  } else if (room.type === 'dm') {
    url.searchParams.set('dm', room.id);
  } else {
    url.searchParams.set('space', room.id);
  }
  if (replace) {
    history.replaceState({ roomId: room?.id || null }, '', url);
  } else {
    history.pushState({ roomId: room?.id || null }, '', url);
  }
}

async function applyRouteFromUrl({ replace = true } = {}) {
  const params = new URLSearchParams(window.location.search);
  const spaceId = params.get('space');
  const dmParam = params.get('dm');
  const roomIdParam = params.get('room');
  const targetRoomId = spaceId || roomIdParam;
  if (targetRoomId) {
    const found = state.allRooms.find(r => r.id === targetRoomId);
    if (found) {
      await openRoom(found, { updateUrl: replace ? 'replace' : false });
      return;
    }
  }
  if (dmParam) {
    const existingDm = state.allRooms.find(r => r.id === dmParam);
    if (existingDm) {
      await openRoom(existingDm, { updateUrl: replace ? 'replace' : false });
      return;
    }
    if (dmParam !== state.currentUser.id) {
      await openOrCreateDm(dmParam);
      return;
    }
  }
  showHomeView({ updateUrl: replace ? 'replace' : false });
}

function showHomeView({ updateUrl = 'push' } = {}) {
  cleanupChannel();
  closeThreadPanel();
  state.activeRoom = null;
  state.currentMessages = [];
  state.reactionsMap.clear();
  clearReply();
  state.editingMessageId = null;
  el.pinnedBar.classList.add('hidden');
  searchBar.classList.add('hidden');
  searchToggleBtn.classList.add('hidden');
  membersBtn.classList.add('hidden');
  el.loadMoreWrap.classList.add('hidden');
  el.activeName.textContent = 'ホーム';
  el.activeMeta.textContent = '未読・最近の会話';
  el.input.disabled = true;
  el.sendBtn.disabled = true;
  el.form.classList.add('hidden');
  el.sidebar.classList.remove('hidden');
  el.main.classList.remove('hidden');
  el.main.classList.add('flex');
  renderRoomList(openRoom, () => showHomeView({ updateUrl: 'push' }));
  renderHomeView(openRoom, {
    onSelectThread: async (thread) => {
      const target = state.allRooms.find(r => r.id === thread.roomId);
      if (!target) return;
      await openRoom(target);
      if (thread.rootMsg) {
        openThreadPanel(thread.rootMsg);
      }
    },
  });
  if (updateUrl === 'push') updateUrlForRoom(null);
  else if (updateUrl === 'replace') updateUrlForRoom(null, { replace: true });
}

// ===== 初期化 =====
async function init() {
  const user = await getSessionUser();
  if (!user) {
    alert('ログインが必要です。ホーム画面に戻ります。');
    window.location.href = 'index.html';
    return;
  }
  state.currentUser = user;
  setupDynamicBars();
  setupPhase4UI();
  bindEvents();
  setupNewChatModal();
  setupMentionAutocomplete();
  await loadRooms();
  subscribeGlobalNotifications();
  await applyRouteFromUrl({ replace: true });
  window.addEventListener('popstate', () => {
    applyRouteFromUrl({ replace: false });
  });
  window.addEventListener('beforeunload', () => {
    cleanupChannel();
    if (globalRoomChannel) {
      supabase.removeChannel(globalRoomChannel);
      globalRoomChannel = null;
    }
  });
}

function setupDynamicBars() {
  el.pinnedBar = document.createElement('div');
  el.pinnedBar.id = 'pinned-messages-bar';
  el.pinnedBar.className = 'hidden bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex items-center gap-2 shrink-0';
  el.messagesContainer.parentNode.insertBefore(el.pinnedBar, el.messagesContainer);

  el.replyBar = document.createElement('div');
  el.replyBar.id = 'reply-preview-bar';
  el.replyBar.className = 'hidden bg-indigo-50 border-t border-indigo-200 px-4 py-2 text-xs text-indigo-900 flex items-center justify-between gap-2 shrink-0';
  el.form.parentNode.insertBefore(el.replyBar, el.form);
}

function setupPhase4UI() {
  const statusParent = el.realtimeStatus.parentNode;
  const actionsWrap = document.createElement('div');
  actionsWrap.className = 'flex items-center gap-1.5 shrink-0';

  searchToggleBtn = document.createElement('button');
  searchToggleBtn.type = 'button';
  searchToggleBtn.className = 'hidden text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition active:scale-95';
  searchToggleBtn.textContent = '🔍 検索';
  searchToggleBtn.addEventListener('click', toggleSearchBar);

  membersBtn = document.createElement('button');
  membersBtn.type = 'button';
  membersBtn.className = 'hidden text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition active:scale-95';
  membersBtn.textContent = '👥 メンバー';
  membersBtn.addEventListener('click', openMembersModal);

  actionsWrap.appendChild(searchToggleBtn);
  actionsWrap.appendChild(membersBtn);
  statusParent.insertBefore(actionsWrap, el.realtimeStatus);

  // ルーム内検索バー
  searchBar = document.createElement('div');
  searchBar.className = 'hidden bg-slate-50 border-b border-slate-200 px-4 py-2 shrink-0';
  searchBar.innerHTML = `
    <div class="flex items-center gap-2">
      <input id="room-msg-search-input" type="text" placeholder="このルームのメッセージを検索..." class="flex-1 text-xs bg-white border border-slate-200 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-sky-300" />
      <button id="room-msg-search-btn" type="button" class="text-xs font-bold px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition">検索</button>
      <button id="room-msg-search-close" type="button" class="text-xs text-slate-500 hover:text-slate-800 px-1">✕</button>
    </div>
    <div id="room-msg-search-results" class="hidden mt-2 max-h-44 overflow-y-auto divide-y divide-slate-100 bg-white border border-slate-200 rounded-xl"></div>
  `;
  el.pinnedBar.parentNode.insertBefore(searchBar, el.pinnedBar);

  searchResults = searchBar.querySelector('#room-msg-search-results');
  const searchInput = searchBar.querySelector('#room-msg-search-input');
  searchBar.querySelector('#room-msg-search-btn').addEventListener('click', runMessageSearch);
  searchBar.querySelector('#room-msg-search-close').addEventListener('click', toggleSearchBar);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runMessageSearch();
    }
  });

  // グループメンバー・権限管理モーダル（Soft Cloudデザイン）
  memberModal = document.createElement('div');
  memberModal.className = 'hidden fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-[3px] flex items-center justify-center p-4';
  memberModal.innerHTML = `
    <div class="bg-white w-full max-w-sm rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[85vh]">
      <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <h3 class="text-sm font-extrabold text-slate-900 tracking-tight">メンバー・グループ管理</h3>
        <button id="close-member-modal-btn" type="button" class="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center text-sm font-bold transition active:scale-95">✕</button>
      </div>
      <div class="p-5 overflow-y-auto space-y-4">
        <!-- グループ名変更（オーナーのみ表示） -->
        <div id="rename-group-section" class="hidden space-y-1.5">
          <p class="text-[11px] font-bold text-slate-500">グループ名を変更</p>
          <div class="flex gap-1.5">
            <input id="rename-group-input" type="text" class="flex-1 text-xs bg-[#f3f6fb] focus:bg-white border border-transparent focus:border-sky-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sky-100 transition" placeholder="新しいグループ名" />
            <button id="rename-group-btn" type="button" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 transition active:scale-95">保存</button>
          </div>
        </div>

        <div>
          <p class="text-[11px] font-bold text-slate-500 mb-1.5">参加中</p>
          <div id="current-members-list" class="space-y-1.5"></div>
        </div>

        <div id="invite-members-section">
          <p class="text-[11px] font-bold text-slate-500 mb-1.5">メンバーを追加</p>
          <div id="invite-members-list" class="border border-slate-200/80 rounded-2xl max-h-36 overflow-y-auto divide-y divide-slate-100"></div>
          <button id="confirm-invite-btn" type="button" class="mt-2 w-full py-2 rounded-full bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white text-xs font-bold shadow-2xs transition active:scale-95 disabled:opacity-50">選択したユーザーを追加</button>
        </div>

        <div id="leave-room-section" class="pt-3 border-t border-slate-100 space-y-2">
          <button id="leave-room-btn" type="button" class="w-full py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 transition active:scale-95">このグループから退出する</button>
          <button id="delete-room-btn" type="button" class="hidden w-full py-2 rounded-full bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100 transition active:scale-95">このグループを完全に削除する</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(memberModal);
  memberModal.querySelector('#close-member-modal-btn').addEventListener('click', () => memberModal.classList.add('hidden'));
  memberModal.querySelector('#confirm-invite-btn').addEventListener('click', handleInviteMembers);
  memberModal.querySelector('#leave-room-btn').addEventListener('click', handleLeaveRoom);
  memberModal.querySelector('#rename-group-btn').addEventListener('click', handleRenameGroup);
  memberModal.querySelector('#delete-room-btn').addEventListener('click', handleDeleteGroup);
}

function bindEvents() {
  el.roomSearch.addEventListener('input', () => renderRoomList(openRoom, () => showHomeView({ updateUrl: 'push' })));
  el.backBtn.addEventListener('click', () => {
    showHomeView({ updateUrl: 'push' });
  });

  const chatHomeLink = document.getElementById('chat-home-link');
  if (chatHomeLink) {
    chatHomeLink.addEventListener('click', (e) => {
      e.preventDefault();
      showHomeView({ updateUrl: 'push' });
    });
  }

  el.loadMoreBtn.addEventListener('click', () => {
    if (state.activeRoom && state.earliestMessageAt) {
      fetchMessages(state.activeRoom.id, { before: state.earliestMessageAt });
    }
  });

  el.input.addEventListener('input', () => {
    const len = el.input.value.length;
    el.charCount.textContent = `${len} / ${MAX_LENGTH}`;
    el.charCount.classList.toggle('text-rose-500', len >= MAX_LENGTH);
    el.input.style.height = 'auto';
    el.input.style.height = `${Math.min(el.input.scrollHeight, 128)}px`;
  });

  el.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!el.sendBtn.disabled && el.input.value.trim()) {
        el.form.requestSubmit();
      }
    }
    if (e.key === 'Escape' && state.replyingTo) {
      clearReply();
    }
  });

  el.form.addEventListener('submit', handleSendMessage);
  el.openGroupBtn.addEventListener('click', openGroupModal);
  el.closeGroupBtn.addEventListener('click', closeGroupModal);
  el.cancelGroupBtn.addEventListener('click', closeGroupModal);
  el.groupForm.addEventListener('submit', handleCreateGroup);
}

// ===== グローバル未読通知 =====
function subscribeGlobalNotifications() {
  if (globalRoomChannel) return;
  globalRoomChannel = supabase
    .channel('chat-global-notifications')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages' },
      (payload) => {
        const msg = payload.new;
        const room = state.allRooms.find(r => r.id === msg.room_id);
        if (!room) {
          loadRooms();
          return;
        }
        room.lastMsg = { body: msg.body, created_at: msg.created_at, user_id: msg.user_id };
        room.sortTime = msg.created_at;
        if (state.activeRoom?.id !== msg.room_id && msg.user_id !== state.currentUser.id) {
          room.hasUnread = true;
          const myName = getDisplayName(state.currentUser?.id) || '';
          const bodyText = msg.body || '';
          const isMentionAll = /(^|\s)(@全員|@all)(\s|$)/i.test(bodyText);
          const isMentionMe = myName && bodyText.includes(`@${myName}`);
          if (isMentionAll || isMentionMe) {
            room.hasMention = true;
          }
        }
        state.allRooms.sort((a, b) => {
          if (a.type === 'global' && b.type !== 'global') return -1;
          if (b.type === 'global' && a.type !== 'global') return 1;
          return new Date(b.sortTime) - new Date(a.sortTime);
        });
        renderRoomList(openRoom, () => showHomeView({ updateUrl: 'push' }));
      }
    )
    .subscribe();
}

// ===== ルーム関連 =====
async function loadRooms() {
  el.roomList.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">読み込み中...</p>`;
  try {
    state.allRooms = await fetchAllRooms();
    state.allThreads = await fetchAllThreadsApi(state.allRooms.map(r => r.id));
    renderRoomList(openRoom, () => showHomeView({ updateUrl: 'push' }));
  } catch (err) {
    console.error(err);
    el.roomList.innerHTML = `<p class="text-xs text-rose-500 text-center py-8">ルームの取得に失敗しました</p>`;
  }
}

async function openOrCreateDm(targetUserId) {
  try {
    const roomId = await getOrCreateDmRoom(targetUserId);
    await loadRooms();
    const room = state.allRooms.find(r => r.id === roomId);
    if (room) await openRoom(room, { updateUrl: 'replace' });
  } catch (err) {
    console.error(err);
    alert('チャットルームの作成に失敗しました。');
  }
}

async function openRoom(room, { updateUrl = 'push' } = {}) {
  if (updateUrl === 'push') updateUrlForRoom(room);
  else if (updateUrl === 'replace') updateUrlForRoom(room, { replace: true });
  cleanupChannel();
  closeThreadPanel();
  state.activeRoom = room;
  state.currentMessages = [];
  state.reactionsMap.clear();
  clearReply();
  state.editingMessageId = null;
  state.earliestMessageAt = null;
  state.hasMoreMessages = false;
  el.sidebar.classList.add('hidden');
  el.sidebar.classList.add('md:flex');
  el.main.classList.remove('hidden');
  el.main.classList.add('flex');
  el.activeName.textContent = room.displayName;
  el.activeMeta.textContent =
    room.type === 'global' ? '全ユーザーが参加できるチャット' :
    room.type === 'class' ? 'クラスメンバー専用' :
    room.type === 'group' ? 'グループチャット' : '1対1のダイレクトメッセージ';
  searchToggleBtn.classList.remove('hidden');
  membersBtn.classList.toggle('hidden', room.type !== 'group' && room.type !== 'class');
  searchBar.classList.add('hidden');
  searchResults.classList.add('hidden');
  el.input.disabled = false;
  el.sendBtn.disabled = false;
  el.form.classList.remove('hidden');
  room.hasUnread = false;
  room.hasMention = false;
  renderRoomList(openRoom, () => showHomeView({ updateUrl: 'push' }));
  markRoomRead(room.id);
  el.messagesContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">読み込み中...</p>`;
  await fetchMessages(room.id, { initial: true });
  subscribeToRoom(room.id);
}

// ===== ルーム内メッセージ検索 =====
function toggleSearchBar() {
  const willOpen = searchBar.classList.contains('hidden');
  searchBar.classList.toggle('hidden', !willOpen);
  if (willOpen) {
    const input = searchBar.querySelector('#room-msg-search-input');
    input.value = '';
    searchResults.classList.add('hidden');
    input.focus();
  }
}

async function runMessageSearch() {
  if (!state.activeRoom) return;
  const keyword = searchBar.querySelector('#room-msg-search-input').value.trim();
  if (!keyword) return;
  searchResults.classList.remove('hidden');
  searchResults.innerHTML = `<p class="text-xs text-slate-400 text-center py-3">検索中...</p>`;
  try {
    const hits = await searchRoomMessagesApi(state.activeRoom.id, keyword);
    if (hits.length === 0) {
      searchResults.innerHTML = `<p class="text-xs text-slate-400 text-center py-3">一致するメッセージはありません</p>`;
      return;
    }
    searchResults.innerHTML = '';
    hits.forEach(m => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'w-full text-left px-3 py-2 hover:bg-indigo-50 transition';
      btn.innerHTML = `
        <div class="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
          <span class="font-bold text-slate-600">${escapeHtml(getDisplayName(m.user_id))}</span>
          <span>${formatTime(m.created_at)}</span>
        </div>
        <p class="text-xs text-slate-800 truncate">${escapeHtml(m.body)}</p>
      `;
      btn.addEventListener('click', () => jumpToMessage(m.id));
      searchResults.appendChild(btn);
    });
  } catch (err) {
    console.error(err);
    searchResults.innerHTML = `<p class="text-xs text-rose-500 text-center py-3">検索に失敗しました</p>`;
  }
}

// ===== メンバー・グループ管理モーダル =====
async function openMembersModal() {
  if (!state.activeRoom) return;
  memberModal.classList.remove('hidden');

  const currentList = memberModal.querySelector('#current-members-list');
  const inviteList = memberModal.querySelector('#invite-members-list');
  const inviteSection = memberModal.querySelector('#invite-members-section');
  const leaveSection = memberModal.querySelector('#leave-room-section');
  const renameSection = memberModal.querySelector('#rename-group-section');
  const renameInput = memberModal.querySelector('#rename-group-input');
  const deleteRoomBtn = memberModal.querySelector('#delete-room-btn');

  currentList.innerHTML = `<p class="text-xs text-slate-400">読み込み中...</p>`;
  inviteList.innerHTML = `<p class="text-xs text-slate-400 p-2">読み込み中...</p>`;

  const isGroup = state.activeRoom.type === 'group' || state.activeRoom.type === 'class';
  inviteSection.classList.toggle('hidden', !isGroup);
  leaveSection.classList.toggle('hidden', !isGroup);

  try {
    const members = await fetchRoomMembersWithRoles(state.activeRoom.id);
    const myEntry = members.find(m => m.user_id === state.currentUser.id);
    const hasAnyOwner = members.some(m => m.role === 'owner');
    const isOwner = isGroup && (myEntry?.role === 'owner' || (!hasAnyOwner && state.activeRoom.created_by === state.currentUser.id));

    renameSection.classList.toggle('hidden', !isOwner);
    deleteRoomBtn.classList.toggle('hidden', !isOwner);
    if (isOwner && renameInput) renameInput.value = state.activeRoom.displayName || '';

    currentList.innerHTML = members.map(m => {
      const uid = m.user_id;
      const isMe = uid === state.currentUser.id;
      const roleIsOwner = m.role === 'owner';
      return `
        <div class="px-3 py-2 rounded-2xl bg-[#f4f7fb] flex items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-bold text-slate-800 truncate">${escapeHtml(getDisplayName(uid))}${isMe ? ' (あなた)' : ''}</span>
            ${roleIsOwner ? '<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0">オーナー</span>' : ''}
          </div>
          ${isOwner && !isMe ? `
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-uid="${uid}" data-next-role="${roleIsOwner ? 'member' : 'owner'}"
                class="toggle-role-btn text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 hover:bg-amber-50 hover:text-amber-700 transition">
                ${roleIsOwner ? '解除' : 'オーナー化'}
              </button>
              <button type="button" data-uid="${uid}"
                class="kick-member-btn text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 transition">
                退出
              </button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('') || `<p class="text-xs text-slate-400">メンバーがいません</p>`;

    // 権限切り替えボタン
    currentList.querySelectorAll('.toggle-role-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          await updateMemberRoleApi(state.activeRoom.id, btn.dataset.uid, btn.dataset.nextRole);
          await openMembersModal();
        } catch (err) {
          console.error(err);
          await showAlertModal('権限の変更に失敗しました。', 'error');
        }
      });
    });

    // 強制退出（キック）ボタン
    currentList.querySelectorAll('.kick-member-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const uid = btn.dataset.uid;
        if (!confirm(`${getDisplayName(uid)} さんをグループから退出させますか？`)) return;
        try {
          await removeRoomMemberApi(state.activeRoom.id, uid);
          await openMembersModal();
        } catch (err) {
          console.error(err);
          await showAlertModal('メンバーの退出処理に失敗しました。', 'error');
        }
      });
    });

    if (isGroup) {
      const memberIds = members.map(m => m.user_id);
      const candidates = await fetchCandidateProfiles();
      const nonMembers = candidates.filter(p => !memberIds.includes(p.id));
      if (nonMembers.length === 0) {
        inviteList.innerHTML = `<p class="text-xs text-slate-400 text-center py-3">追加できるユーザーはいません</p>`;
      } else {
        inviteList.innerHTML = nonMembers.map(p => `
          <label class="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer text-xs">
            <input type="checkbox" value="${p.id}" class="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
            <span class="font-bold text-slate-700 truncate">${escapeHtml(p.display_name || 'ユーザー')}</span>
          </label>
        `).join('');
      }
    }
  } catch (err) {
    console.error(err);
    currentList.innerHTML = `<p class="text-xs text-rose-500">取得に失敗しました</p>`;
  }
}

async function handleRenameGroup() {
  if (!state.activeRoom) return;
  const input = memberModal.querySelector('#rename-group-input');
  const newName = input ? input.value.trim() : '';
  if (!newName) return;
  try {
    await renameGroupRoomApi(state.activeRoom.id, newName);
    state.activeRoom.displayName = newName;
    el.activeName.textContent = newName;
    await loadRooms();
    await showAlertModal('グループ名を変更しました。', 'info');
  } catch (err) {
    console.error(err);
    await showAlertModal('グループ名の変更に失敗しました。', 'error');
  }
}

async function handleInviteMembers() {
  if (!state.activeRoom) return;
  const checked = [...memberModal.querySelectorAll('#invite-members-list input[type="checkbox"]:checked')].map(i => i.value);
  if (checked.length === 0) return;
  const btn = memberModal.querySelector('#confirm-invite-btn');
  btn.disabled = true;
  try {
    await addRoomMembersApi(state.activeRoom.id, checked);
    await openMembersModal();
  } catch (err) {
    console.error(err);
    alert('メンバーの追加に失敗しました。');
  } finally {
    btn.disabled = false;
  }
}

async function handleLeaveRoom() {
  if (!state.activeRoom) return;
  if (!confirm(`「${state.activeRoom.displayName}」から退出しますか？`)) return;
  try {
    await leaveRoomApi(state.activeRoom.id);
    memberModal.classList.add('hidden');
    showHomeView({ updateUrl: 'push' });
    await loadRooms();
  } catch (err) {
    console.error(err);
    alert('退出に失敗しました。');
  }
}

async function handleDeleteGroup() {
  if (!state.activeRoom) return;
  if (!confirm(`本当に「${state.activeRoom.displayName}」を削除しますか？\nすべてのメッセージも削除され、元に戻せません。`)) return;
  try {
    await deleteGroupRoomApi(state.activeRoom.id);
    memberModal.classList.add('hidden');
    showHomeView({ updateUrl: 'push' });
    await loadRooms();
  } catch (err) {
    console.error(err);
    await showAlertModal('グループの削除に失敗しました。', 'error');
  }
}

// ===== メッセージ取得・操作 =====
async function fetchMessages(roomId, { initial = false, before = null } = {}) {
  try {
    const raw = await fetchRoomMessages(roomId, { before });
    const list = raw.reverse();
    state.hasMoreMessages = raw.length === PAGE_SIZE;
    el.loadMoreWrap.classList.toggle('hidden', !state.hasMoreMessages);
    if (list.length > 0) {
      state.earliestMessageAt = list[0].created_at;
      await fetchProfiles(list.map(m => m.user_id));
      const reactions = await fetchReactionsForMessages(list.map(m => m.id));
      reactions.forEach(r => {
        const arr = state.reactionsMap.get(r.message_id) || [];
        if (!arr.some(x => x.id === r.id)) {
          arr.push(r);
          state.reactionsMap.set(r.message_id, arr);
        }
      });
    }
    if (initial) {
      state.currentMessages = list;
      rerenderMessages();
      scrollToBottom();
    } else {
      const prevHeight = el.messagesContainer.scrollHeight;
      state.currentMessages = [...list, ...state.currentMessages];
      rerenderMessages();
      el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight - prevHeight;
    }
  } catch (err) {
    console.error(err);
    if (initial) {
      el.messagesContainer.innerHTML = `<p class="text-xs text-rose-500 text-center py-8">メッセージの取得に失敗しました</p>`;
    }
  }
}

async function handleSendMessage(e) {
  e.preventDefault();
  if (!state.activeRoom) return;
  const body = el.input.value.trim();
  if (!body) return;
  if (body.length > MAX_LENGTH) {
    alert(`メッセージは${MAX_LENGTH}文字以内で入力してください。`);
    return;
  }
  if (Date.now() - state.lastSentAt < COOLDOWN_MS) {
    showCooldownNotice();
    return;
  }
  el.sendBtn.disabled = true;
  try {
    const inserted = await sendMessageApi({
      roomId: state.activeRoom.id,
      body,
      replyToId: state.replyingTo ? state.replyingTo.id : null,
    });

    // Realtime を待たずにその場で画面へ反映（後から届いても id で重複防止される）
    if (inserted && !state.currentMessages.some(m => m.id === inserted.id)) {
      state.currentMessages.push(inserted);
      rerenderMessages();
      scrollToBottom();
    }

    // サイドバー・ホームの最新メッセージも即時更新
    state.activeRoom.lastMsg = {
      body: inserted?.body || body,
      created_at: inserted?.created_at || new Date().toISOString(),
      user_id: state.currentUser.id,
    };
    state.activeRoom.sortTime = state.activeRoom.lastMsg.created_at;
    renderRoomList(openRoom, () => showHomeView({ updateUrl: 'push' }));

    state.lastSentAt = Date.now();
    el.input.value = '';
    el.input.style.height = 'auto';
    el.charCount.textContent = `0 / ${MAX_LENGTH}`;
    clearReply();
    el.input.focus();
    showCooldownNotice();
  } catch (err) {
    console.error(err);
    alert('送信に失敗しました。');
  } finally {
    el.sendBtn.disabled = false;
  }
}

function showCooldownNotice() {
  if (state.cooldownTimer) clearTimeout(state.cooldownTimer);
  el.cooldownNotice.textContent = '連投防止中（1秒お待ちください）';
  state.cooldownTimer = setTimeout(() => {
    el.cooldownNotice.textContent = '';
  }, COOLDOWN_MS);
}

function startReply(msg) {
  state.replyingTo = msg;
  el.replyBar.classList.remove('hidden');
  el.replyBar.innerHTML = `
    <span class="truncate"><strong>${escapeHtml(getDisplayName(msg.user_id))}</strong> に返信: ${escapeHtml(msg.body)}</span>
    <button type="button" id="cancel-reply-btn" class="text-indigo-600 hover:text-indigo-800 font-bold shrink-0">✕</button>
  `;
  el.replyBar.querySelector('#cancel-reply-btn').addEventListener('click', clearReply);
  el.input.focus();
}

function clearReply() {
  state.replyingTo = null;
  if (el.replyBar) {
    el.replyBar.classList.add('hidden');
    el.replyBar.innerHTML = '';
  }
}

function jumpToMessage(msgId) {
  const target = el.messagesContainer.querySelector(`[data-msg-id="${msgId}"]`);
  if (!target) {
    alert('このメッセージは現在の表示範囲外にあります。「過去のメッセージを読み込む」を押してください。');
    return;
  }
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.classList.add('bg-amber-100');
  setTimeout(() => target.classList.remove('bg-amber-100'), 1400);
}

async function saveEdit(msgId, newBodyRaw) {
  const body = newBodyRaw.trim();
  if (!body) return;
  if (body.length > MAX_LENGTH) {
    alert(`メッセージは${MAX_LENGTH}文字以内で入力してください。`);
    return;
  }
  try {
    const updatedAt = await updateMessageApi(msgId, body);
    state.editingMessageId = null;
    const idx = state.currentMessages.findIndex(m => m.id === msgId);
    if (idx !== -1) {
      state.currentMessages[idx] = { ...state.currentMessages[idx], body, updated_at: updatedAt };
    }
    rerenderMessages();
  } catch (err) {
    console.error(err);
    alert('編集の保存に失敗しました。');
  }
}

async function togglePin(msg) {
  const nextVal = !msg.is_pinned;
  try {
    await togglePinApi(msg.id, nextVal);
    msg.is_pinned = nextVal;
    rerenderMessages();
  } catch (err) {
    console.error(err);
    alert('ピン留めの更新に失敗しました。');
  }
}

async function deleteMessage(msgId) {
  if (!confirm('このメッセージを削除しますか？')) return;
  try {
    await deleteMessageApi(msgId);
    state.currentMessages = state.currentMessages.filter(m => m.id !== msgId);
    rerenderMessages();
  } catch (err) {
    console.error(err);
    alert('削除に失敗しました。');
  }
}

async function toggleReaction(messageId, emoji) {
  const list = state.reactionsMap.get(messageId) || [];
  const existing = list.find(r => r.user_id === state.currentUser.id && r.emoji === emoji);
  try {
    if (existing) {
      await removeReactionApi(existing.id);
      state.reactionsMap.set(messageId, list.filter(r => r.id !== existing.id));
    } else {
      const data = await addReactionApi(messageId, emoji);
      const updated = state.reactionsMap.get(messageId) || [];
      if (!updated.some(r => r.id === data.id)) {
        updated.push(data);
        state.reactionsMap.set(messageId, updated);
      }
    }
    rerenderMessages();
  } catch (err) {
    console.error(err);
  }
}

// ===== Realtime 購読 =====
function subscribeToRoom(roomId) {
  setRealtimeStatus('接続中...', 'bg-amber-100 text-amber-700');
  state.activeChannel = supabase
    .channel(`chat-room-${roomId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
      async (payload) => {
        const msg = payload.new;
        if (!state.currentMessages.some(m => m.id === msg.id)) {
          await fetchProfiles([msg.user_id]);
          state.currentMessages.push(msg);
          rerenderMessages();
          if (!msg.thread_root_id) {
            scrollToBottom();
          }
        }
        if (state.activeThreadRoot && msg.thread_root_id === state.activeThreadRoot.id) {
          if (!state.threadMessages.some(m => m.id === msg.id)) {
            state.threadMessages.push(msg);
            renderThreadPanel();
          }
        }
        if (msg.user_id !== state.currentUser.id) markRoomRead(roomId);
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
      (payload) => {
        const updated = payload.new;
        const idx = state.currentMessages.findIndex(m => m.id === updated.id);
        if (idx !== -1) {
          state.currentMessages[idx] = updated;
          rerenderMessages();
        }
        if (state.activeThreadRoot?.id === updated.id) {
          state.activeThreadRoot = updated;
          renderThreadPanel();
        } else {
          const tIdx = state.threadMessages.findIndex(m => m.id === updated.id);
          if (tIdx !== -1) {
            state.threadMessages[tIdx] = updated;
            renderThreadPanel();
          }
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
      (payload) => {
        const delId = payload.old.id;
        state.currentMessages = state.currentMessages.filter(m => m.id !== delId);
        rerenderMessages();
        if (state.activeThreadRoot?.id === delId) {
          closeThreadPanel();
        } else if (state.threadMessages.some(m => m.id === delId)) {
          state.threadMessages = state.threadMessages.filter(m => m.id !== delId);
          renderThreadPanel();
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_reactions' },
      (payload) => {
        const r = payload.new;
        const inMain = state.currentMessages.some(m => m.id === r.message_id);
        const inThread = state.activeThreadRoot?.id === r.message_id || state.threadMessages.some(m => m.id === r.message_id);
        if (!inMain && !inThread) return;
        const list = state.reactionsMap.get(r.message_id) || [];
        if (!list.some(x => x.id === r.id)) {
          list.push(r);
          state.reactionsMap.set(r.message_id, list);
          rerenderMessages();
          if (inThread) renderThreadPanel();
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'chat_reactions' },
      (payload) => {
        const oldId = payload.old.id;
        for (const [msgId, list] of state.reactionsMap.entries()) {
          if (list.some(x => x.id === oldId)) {
            state.reactionsMap.set(msgId, list.filter(x => x.id !== oldId));
            rerenderMessages();
            if (state.activeThreadRoot) renderThreadPanel();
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
  if (state.activeChannel) {
    supabase.removeChannel(state.activeChannel);
    state.activeChannel = null;
  }
  setRealtimeStatus('未接続', 'bg-slate-100 text-slate-500');
}

// ===== グループチャット新規作成 =====
async function openGroupModal() {
  el.groupModal.classList.remove('hidden');
  el.groupNameInput.value = '';
  el.groupMemberList.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">ユーザーを読み込み中...</p>`;
  try {
    const data = await fetchCandidateProfiles();
    if (data.length === 0) {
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
  } catch (err) {
    console.error(err);
    el.groupMemberList.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">招待できるユーザーがいません</p>`;
  }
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
  try {
    const roomId = await createGroupRoomApi(name, checkedIds);
    closeGroupModal();
    await loadRooms();
    const created = state.allRooms.find(r => r.id === roomId);
    if (created) await openRoom(created);
  } catch (err) {
    console.error(err);
    alert('グループの作成に失敗しました。');
  } finally {
    el.submitGroupBtn.disabled = false;
  }
}

// ===== 新しいチャット（DM / スペース）モーダルのタブ切替 & DM一覧 =====
function setupNewChatModal() {
  const tabDm = document.getElementById('tab-new-dm');
  const tabSpace = document.getElementById('tab-new-space');
  const panelDm = document.getElementById('panel-new-dm');
  const formSpace = document.getElementById('group-create-form');
  const dmUserList = document.getElementById('dm-user-list');
  const openBtn = document.getElementById('open-group-modal-btn');
  if (!tabDm || !tabSpace || !panelDm || !formSpace) return;

  const ACTIVE_TAB = 'flex-1 py-1.5 rounded-full text-xs font-bold bg-[#c2e7ff] text-[#001d35] transition';
  const INACTIVE_TAB = 'flex-1 py-1.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition';

  const switchTab = (mode) => {
    if (mode === 'dm') {
      tabDm.className = ACTIVE_TAB;
      tabSpace.className = INACTIVE_TAB;
      panelDm.classList.remove('hidden');
      formSpace.classList.add('hidden');
      renderDmUserList();
    } else {
      tabDm.className = INACTIVE_TAB;
      tabSpace.className = ACTIVE_TAB;
      panelDm.classList.add('hidden');
      formSpace.classList.remove('hidden');
    }
  };

  const renderDmUserList = async () => {
    if (!dmUserList) return;
    dmUserList.innerHTML = `<p class="text-[11px] text-slate-400 text-center py-6">読み込み中...</p>`;
    try {
      const users = await fetchCandidateProfiles();
      if (!users || users.length === 0) {
        dmUserList.innerHTML = `<p class="text-[11px] text-slate-400 text-center py-6">表示できるユーザーがいません</p>`;
        return;
      }
      dmUserList.innerHTML = users.map(u => {
        const name = u.display_name || 'ユーザー';
        const initial = Array.from(name.trim())[0] || '?';
        const avatar = u.avatar_url
          ? `<img src="${escapeHtml(u.avatar_url)}" alt="" class="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0" />`
          : `<div class="w-8 h-8 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-extrabold shrink-0">${escapeHtml(initial)}</div>`;
        return `
          <button type="button" data-dm-uid="${escapeHtml(u.id)}"
            class="dm-pick-btn w-full text-left px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-50 transition">
            ${avatar}
            <span class="text-xs font-bold text-slate-800 truncate flex-1">${escapeHtml(name)}</span>
            <span class="text-[10px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full">DM</span>
          </button>
        `;
      }).join('');
      dmUserList.querySelectorAll('.dm-pick-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const uid = btn.dataset.dmUid;
          const existing = state.allRooms.find(r => r.type === 'dm' && r.partnerId === uid);
          el.groupModal?.classList.add('hidden');
          if (existing) {
            openRoom(existing);
          } else {
            openOrCreateDm(uid);
          }
        });
      });
    } catch (err) {
      console.error(err);
      dmUserList.innerHTML = `<p class="text-[11px] text-rose-500 text-center py-6">ユーザーの取得に失敗しました</p>`;
    }
  };

  tabDm.addEventListener('click', () => switchTab('dm'));
  tabSpace.addEventListener('click', () => switchTab('space'));
  if (openBtn) {
    openBtn.addEventListener('click', () => switchTab('dm'));
  }
}

async function showReadInfo(msg) {
  if (!state.activeRoom) return;
  try {
    const rows = await fetchReadByForMessage(state.activeRoom.id, msg.created_at);
    const readers = rows
      .filter(r => r.user_id !== msg.user_id)
      .map(r => getDisplayName(r.user_id));
    if (readers.length === 0) {
      await showAlertModal('まだ誰も既読にしていません。', 'info');
    } else {
      await showAlertModal(`既読（${readers.length}人）:\n・${readers.join('\n・')}`, 'info');
    }
  } catch (err) {
    console.error(err);
    await showAlertModal('既読情報の取得に失敗しました。', 'error');
  }
}

// ===== @メンション補完（メイン入力欄 & スレッド入力欄 共通） =====
function setupMentionAutocomplete(targetInput = el.input, targetWrap = null) {
  const input = targetInput;
  const wrap = targetWrap || input?.closest('.max-w-4xl') || el.form;
  if (!input || !wrap) return;
  wrap.classList.add('relative');

  const menu = document.createElement('div');
  menu.className = 'hidden absolute left-2 right-2 sm:right-auto sm:w-64 bottom-full mb-2 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 max-h-56 overflow-y-auto';
  wrap.appendChild(menu);

  let candidates = [];
  let activeIndex = 0;
  let mentionStart = -1;

  const hideMenu = () => {
    menu.classList.add('hidden');
    candidates = [];
    mentionStart = -1;
  };

  const insertMention = (name) => {
    if (mentionStart === -1) return;
    const cursor = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, mentionStart);
    const after = input.value.slice(cursor);
    const inserted = `@${name} `;
    input.value = before + inserted + after;
    const newCursor = before.length + inserted.length;
    input.focus();
    input.setSelectionRange(newCursor, newCursor);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    hideMenu();
  };

  const renderMenu = () => {
    if (candidates.length === 0) {
      hideMenu();
      return;
    }
    menu.innerHTML = candidates.map((u, idx) => {
      const initial = Array.from(u.name.trim())[0] || '?';
      const avatar = u.isAll
        ? `<div class="w-6 h-6 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-xs font-extrabold shrink-0">📢</div>`
        : u.avatar_url
          ? `<img src="${escapeHtml(u.avatar_url)}" alt="" class="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0" />`
          : `<div class="w-6 h-6 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center text-[10px] font-extrabold shrink-0">${escapeHtml(initial)}</div>`;
      return `
        <button type="button" data-idx="${idx}"
          class="mention-item w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs transition ${
            idx === activeIndex ? 'bg-[#e8f0fe] text-[#001d35] font-bold' : 'text-slate-700 hover:bg-slate-50 font-medium'
          }">
          ${avatar}
          <span class="truncate flex-1">@${escapeHtml(u.name)}</span>
          ${u.isAll ? '<span class="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full">全員</span>' : ''}
        </button>
      `;
    }).join('');
    menu.classList.remove('hidden');

    menu.querySelectorAll('.mention-item').forEach(btn => {
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const idx = Number(btn.dataset.idx);
        if (candidates[idx]) insertMention(candidates[idx].name);
      });
    });
  };

  input.addEventListener('input', () => {
    const cursor = input.selectionStart ?? input.value.length;
    const textBeforeCursor = input.value.slice(0, cursor);
    const match = textBeforeCursor.match(/(?:^|\s)@([^\s@]*)$/);
    if (!match) {
      hideMenu();
      return;
    }
    const query = match[1].toLowerCase();
    mentionStart = textBeforeCursor.lastIndexOf('@');

    const myId = state.currentUser?.id;
    const allMembers = [...state.profileCache.entries()]
      .filter(([uid, p]) => uid && uid !== myId && p?.display_name)
      .map(([uid, p]) => ({
        id: uid,
        name: p.display_name,
        avatar_url: p.avatar_url || null,
        isAll: false,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ja'));

    const allOption = {
      id: '__all__',
      name: '全員',
      avatar_url: null,
      isAll: true,
    };

    const list = [allOption, ...allMembers];
    candidates = list
      .filter(u => u.name.toLowerCase().includes(query) || (u.isAll && 'all'.includes(query)))
      .slice(0, 8);
    activeIndex = 0;
    renderMenu();
  });

  input.addEventListener('keydown', (e) => {
    if (menu.classList.contains('hidden')) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % candidates.length;
      renderMenu();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + candidates.length) % candidates.length;
      renderMenu();
    } else if ((e.key === 'Enter' || e.key === 'Tab') && !e.isComposing) {
      e.preventDefault();
      e.stopPropagation();
      if (candidates[activeIndex]) insertMention(candidates[activeIndex].name);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      hideMenu();
    }
  }, true);

  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target) && e.target !== input) hideMenu();
  });
}

// ===== スレッド右サイドパネル =====
function ensureThreadPanel() {
  if (threadPanelEl) return threadPanelEl;
  threadPanelEl = document.createElement('aside');
  threadPanelEl.id = 'thread-panel';
  threadPanelEl.className = 'hidden fixed inset-y-0 right-0 z-40 w-full sm:w-96 bg-white border-l border-slate-200 shadow-2xl flex flex-col';
  threadPanelEl.innerHTML = `
    <div class="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50/80">
      <div class="min-w-0">
        <h3 class="text-sm font-extrabold text-slate-900">スレッド</h3>
        <p id="thread-panel-count" class="text-[11px] text-slate-500">0件の返信</p>
      </div>
      <button type="button" id="thread-panel-close" class="w-8 h-8 rounded-full hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold transition" title="閉じる">✕</button>
    </div>
    <div id="thread-panel-body" class="flex-1 overflow-y-auto px-3 py-2 space-y-2"></div>
    <form id="thread-panel-form" class="relative p-3 border-t border-slate-200 bg-white flex items-end gap-2">
      <textarea id="thread-panel-input" rows="1" placeholder="スレッドに返信... (@でメンション)" class="flex-1 text-sm border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none max-h-28"></textarea>
      <button type="submit" id="thread-panel-send" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 transition">送信</button>
    </form>
  `;
  document.body.appendChild(threadPanelEl);

  threadPanelEl.querySelector('#thread-panel-close').addEventListener('click', closeThreadPanel);

  const form = threadPanelEl.querySelector('#thread-panel-form');
  const input = threadPanelEl.querySelector('#thread-panel-input');

  setupMentionAutocomplete(input, form);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const root = state.activeThreadRoot;
    const body = input.value.trim();
    if (!root || !body || !state.activeRoom) return;

    input.disabled = true;
    try {
      const inserted = await sendMessageApi({
        roomId: state.activeRoom.id,
        body,
        threadRootId: root.id,
      });
      input.value = '';
      if (inserted && !state.threadMessages.some(m => m.id === inserted.id)) {
        state.threadMessages.push(inserted);
      }
      if (inserted && !state.currentMessages.some(m => m.id === inserted.id)) {
        state.currentMessages.push(inserted);
      }
      renderThreadPanel();
      rerenderMessages();
    } catch (err) {
      console.error('スレッド返信エラー:', err);
      await showAlertModal('返信の送信に失敗しました。', 'error');
    } finally {
      input.disabled = false;
      input.focus();
    }
  });

  return threadPanelEl;
}

function renderThreadPanel() {
  const panel = ensureThreadPanel();
  const root = state.activeThreadRoot;
  if (!root) return;

  const countEl = panel.querySelector('#thread-panel-count');
  const bodyEl = panel.querySelector('#thread-panel-body');
  const replies = state.threadMessages || [];
  countEl.textContent = `${replies.length}件の返信`;

  const renderReactionsHtml = (msgId) => {
    const list = state.reactionsMap.get(msgId) || [];
    const counts = new Map();
    list.forEach(r => {
      const entry = counts.get(r.emoji) || { count: 0, mine: false };
      entry.count += 1;
      if (r.user_id === state.currentUser.id) entry.mine = true;
      counts.set(r.emoji, entry);
    });
    if (counts.size === 0) return '';
    return `<div class="flex flex-wrap gap-1 mt-1">` +
      [...counts.entries()].map(([emoji, info]) => `
        <button type="button" data-msg-id="${msgId}" data-emoji="${emoji}"
          class="thread-react-btn inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full border transition ${
            info.mine
              ? 'bg-sky-50 border-sky-300 text-sky-700 font-bold'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }">${emoji}<span>${info.count}</span></button>
      `).join('') +
      `</div>`;
  };

  const renderItem = (m, isRoot = false) => {
    const isMe = m.user_id === state.currentUser?.id;
    const name = isMe ? 'あなた' : getDisplayName(m.user_id);
    const timeStr = formatTime(m.created_at);
    const isEditing = editingThreadMsgId === m.id;

    const actionsHtml = isEditing ? '' : `
      <div class="opacity-0 group-hover/tmsg:opacity-100 transition-opacity flex items-center gap-0.5 bg-white border border-slate-200 rounded-full px-1 py-0.5 shadow-sm whitespace-nowrap shrink-0">
        ${QUICK_EMOJIS.map(em => `<button type="button" data-msg-id="${m.id}" data-emoji="${em}" class="thread-react-btn text-[11px] hover:scale-125 transition px-0.5" title="${em}">${em}</button>`).join('')}
        ${isMe ? `
          <button type="button" data-msg-id="${m.id}" class="thread-edit-btn text-[10px] text-slate-500 hover:text-sky-600 px-1 border-l border-slate-200" title="編集">✏️</button>
          <button type="button" data-msg-id="${m.id}" class="thread-del-btn text-[10px] text-slate-500 hover:text-rose-600 px-1" title="削除">🗑</button>
        ` : ''}
      </div>
    `;

    const bodyHtml = isEditing
      ? `
        <div class="mt-1 space-y-1.5">
          <textarea class="thread-edit-textarea w-full text-xs text-slate-800 border border-indigo-300 rounded-lg p-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none" rows="2">${escapeHtml(m.body)}</textarea>
          <div class="flex justify-end gap-1.5">
            <button type="button" class="thread-edit-cancel text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200">キャンセル</button>
            <button type="button" data-msg-id="${m.id}" class="thread-edit-save text-[10px] px-2.5 py-0.5 rounded-full bg-indigo-600 text-white font-bold hover:bg-indigo-700">保存</button>
          </div>
        </div>
      `
      : `<div class="text-xs text-slate-800 whitespace-pre-wrap break-words leading-snug">${formatMessageBody(m.body)}</div>`;

    return `
      <div class="group/tmsg ${isRoot ? 'bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-2' : 'pl-2 border-l-2 border-indigo-200 py-1'}">
        <div class="flex items-center justify-between gap-2 mb-0.5">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-[11px] font-extrabold ${isMe ? 'text-indigo-700' : 'text-slate-700'} truncate">${escapeHtml(name)}</span>
            <span class="text-[10px] text-slate-400 tabular-nums shrink-0">${timeStr}${m.updated_at ? ' 編' : ''}</span>
          </div>
          ${actionsHtml}
        </div>
        ${bodyHtml}
        ${renderReactionsHtml(m.id)}
      </div>
    `;
  };

  bodyEl.innerHTML =
    renderItem(root, true) +
    `<div class="flex items-center gap-2 py-0.5">
       <div class="flex-1 h-px bg-slate-200"></div>
       <span class="text-[10px] font-bold text-slate-400">${replies.length}件の返信</span>
       <div class="flex-1 h-px bg-slate-200"></div>
     </div>` +
    (replies.length === 0
      ? '<p class="text-xs text-slate-400 text-center py-6">まだ返信がありません</p>'
      : replies.map(r => renderItem(r, false)).join(''));

  bodyEl.querySelectorAll('.thread-react-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      await toggleReaction(btn.dataset.msgId, btn.dataset.emoji);
      renderThreadPanel();
    });
  });

  bodyEl.querySelectorAll('.thread-edit-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      editingThreadMsgId = btn.dataset.msgId;
      renderThreadPanel();
      const ta = bodyEl.querySelector('.thread-edit-textarea');
      if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    });
  });

  bodyEl.querySelectorAll('.thread-edit-cancel').forEach(btn => {
    btn.addEventListener('click', () => {
      editingThreadMsgId = null;
      renderThreadPanel();
    });
  });

  bodyEl.querySelectorAll('.thread-edit-save').forEach(btn => {
    btn.addEventListener('click', async () => {
      const msgId = btn.dataset.msgId;
      const ta = bodyEl.querySelector('.thread-edit-textarea');
      const body = ta ? ta.value.trim() : '';
      if (!body) return;
      try {
        const updatedAt = await updateMessageApi(msgId, body);
        editingThreadMsgId = null;
        if (state.activeThreadRoot?.id === msgId) {
          state.activeThreadRoot = { ...state.activeThreadRoot, body, updated_at: updatedAt };
        }
        const tIdx = state.threadMessages.findIndex(m => m.id === msgId);
        if (tIdx !== -1) state.threadMessages[tIdx] = { ...state.threadMessages[tIdx], body, updated_at: updatedAt };
        const cIdx = state.currentMessages.findIndex(m => m.id === msgId);
        if (cIdx !== -1) state.currentMessages[cIdx] = { ...state.currentMessages[cIdx], body, updated_at: updatedAt };
        renderThreadPanel();
        rerenderMessages();
      } catch (err) {
        console.error(err);
        await showAlertModal('編集の保存に失敗しました。', 'error');
      }
    });
  });

  bodyEl.querySelectorAll('.thread-del-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const msgId = btn.dataset.msgId;
      if (!confirm('このメッセージを削除しますか？')) return;
      try {
        await deleteMessageApi(msgId);
        state.threadMessages = state.threadMessages.filter(m => m.id !== msgId);
        state.currentMessages = state.currentMessages.filter(m => m.id !== msgId);
        if (state.activeThreadRoot?.id === msgId) {
          closeThreadPanel();
        } else {
          renderThreadPanel();
        }
        rerenderMessages();
      } catch (err) {
        console.error(err);
        await showAlertModal('削除に失敗しました。', 'error');
      }
    });
  });

  if (!editingThreadMsgId) {
    bodyEl.scrollTop = bodyEl.scrollHeight;
  }
}

async function openThreadPanel(rootMsg) {
  editingThreadMsgId = null;
  state.activeThreadRoot = rootMsg;
  state.threadMessages = [];
  const panel = ensureThreadPanel();
  panel.classList.remove('hidden');
  renderThreadPanel();
  try {
    const replies = await fetchThreadMessagesApi(rootMsg.id);
    if (state.activeThreadRoot?.id === rootMsg.id) {
      state.threadMessages = replies;
      const reactions = await fetchReactionsForMessages(replies.map(m => m.id));
      reactions.forEach(r => {
        const arr = state.reactionsMap.get(r.message_id) || [];
        if (!arr.some(x => x.id === r.id)) {
          arr.push(r);
          state.reactionsMap.set(r.message_id, arr);
        }
      });
      renderThreadPanel();
    }
  } catch (err) {
    console.error('スレッド取得エラー:', err);
  }
}

function closeThreadPanel() {
  editingThreadMsgId = null;
  state.activeThreadRoot = null;
  state.threadMessages = [];
  if (threadPanelEl) threadPanelEl.classList.add('hidden');
}

init();
