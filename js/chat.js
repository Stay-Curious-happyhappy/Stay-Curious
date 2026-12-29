import { state, el, PAGE_SIZE, COOLDOWN_MS, MAX_LENGTH, getDisplayName } from './chat/state.js';
import { escapeHtml } from './chat/utils.js';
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
} from './chat/api.js';
import { renderRoomList, renderAllMessages, setRealtimeStatus, scrollToBottom } from './chat/render.js';

const messageHandlers = {
  onJump: jumpToMessage,
  onReply: startReply,
  onToggleReaction: toggleReaction,
  onTogglePin: togglePin,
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
  bindEvents();
  await loadRooms();

  const params = new URLSearchParams(window.location.search);
  const dmTargetId = params.get('dm');
  const roomIdParam = params.get('room');

  if (dmTargetId && dmTargetId !== state.currentUser.id) {
    await openOrCreateDm(dmTargetId);
  } else if (roomIdParam) {
    const found = state.allRooms.find(r => r.id === roomIdParam);
    if (found) await openRoom(found);
  }

  window.addEventListener('beforeunload', cleanupChannel);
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

function bindEvents() {
  el.roomSearch.addEventListener('input', () => renderRoomList(openRoom));

  el.backBtn.addEventListener('click', () => {
    cleanupChannel();
    state.activeRoom = null;
    state.currentMessages = [];
    state.reactionsMap.clear();
    clearReply();
    state.editingMessageId = null;
    el.pinnedBar.classList.add('hidden');
    el.main.classList.add('hidden');
    el.main.classList.remove('flex');
    el.sidebar.classList.remove('hidden');
  });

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

// ===== ルーム関連 =====
async function loadRooms() {
  el.roomList.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">読み込み中...</p>`;
  try {
    state.allRooms = await fetchAllRooms();
    renderRoomList(openRoom);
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
    if (room) await openRoom(room);
  } catch (err) {
    console.error(err);
    alert('チャットルームの作成に失敗しました。');
  }
}

async function openRoom(room) {
  cleanupChannel();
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

  el.input.disabled = false;
  el.sendBtn.disabled = false;

  room.hasUnread = false;
  renderRoomList(openRoom);
  markRoomRead(room.id);

  el.messagesContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">読み込み中...</p>`;
  await fetchMessages(room.id, { initial: true });
  subscribeToRoom(room.id);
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
    await sendMessageApi({
      roomId: state.activeRoom.id,
      body,
      replyToId: state.replyingTo ? state.replyingTo.id : null,
    });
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
  if (!target) return;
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
        if (state.currentMessages.some(m => m.id === msg.id)) return;
        await fetchProfiles([msg.user_id]);
        state.currentMessages.push(msg);
        rerenderMessages();
        scrollToBottom();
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
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
      (payload) => {
        state.currentMessages = state.currentMessages.filter(m => m.id !== payload.old.id);
        rerenderMessages();
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_reactions' },
      (payload) => {
        const r = payload.new;
        if (!state.currentMessages.some(m => m.id === r.message_id)) return;
        const list = state.reactionsMap.get(r.message_id) || [];
        if (!list.some(x => x.id === r.id)) {
          list.push(r);
          state.reactionsMap.set(r.message_id, list);
          rerenderMessages();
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

init();
