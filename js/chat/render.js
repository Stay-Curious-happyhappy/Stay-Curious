import { state, el, QUICK_EMOJIS, getDisplayName } from './state.js';
import { escapeHtml, formatMessageBody, formatTime, getDateKey, formatDateLabel } from './utils.js';

function getRoomBadge(type) {
  switch (type) {
    case 'global': return { label: '全体', cls: 'bg-emerald-100 text-emerald-700' };
    case 'class': return { label: 'クラス', cls: 'bg-amber-100 text-amber-700' };
    case 'group': return { label: 'グループ', cls: 'bg-indigo-100 text-indigo-700' };
    default: return { label: 'DM', cls: 'bg-slate-100 text-slate-600' };
  }
}

function renderAvatarHtml(
  userId,
  fallbackText,
  { size = 'w-9 h-9', textCls = 'text-xs', fallbackCls = 'bg-slate-100 text-slate-600' } = {}
) {
  const profile = userId ? state.profileCache.get(userId) : null;
  const avatarUrl = profile?.avatar_url;

  if (avatarUrl) {
    return `<img src="${escapeHtml(avatarUrl)}" alt="" class="${size} rounded-full object-cover shrink-0 border border-slate-200 bg-white" loading="lazy" />`;
  }
  // 絵文字（サロゲートペア）でも文字化けしないように Array.from で1文字目を取得
  const initial = escapeHtml(Array.from((fallbackText || '?').trim())[0] || '?');
  return `<div class="${size} rounded-full flex items-center justify-center ${textCls} font-extrabold shrink-0 ${fallbackCls}">${initial}</div>`;
}

export function renderRoomList(onSelectRoom, onSelectHome) {
  const q = el.roomSearch.value.trim().toLowerCase();
  const filtered = q
    ? state.allRooms.filter(r => r.displayName.toLowerCase().includes(q))
    : state.allRooms;

  const isHomeActive = !state.activeRoom;
  const unreadTotal = state.allRooms.filter(r => r.hasUnread).length;

  const dmRooms = filtered.filter(r => r.type === 'dm');
  const spaceRooms = filtered.filter(r => r.type !== 'dm');

  el.roomList.innerHTML = '';

  // 1. ホームボタン
  const homeBtn = document.createElement('button');
  homeBtn.type = 'button';
  homeBtn.className = `w-full text-left px-3 py-2 rounded-xl transition flex items-center gap-2.5 mb-3 ${
    isHomeActive ? 'bg-indigo-50 text-indigo-700 font-extrabold ring-1 ring-indigo-200' : 'text-slate-700 hover:bg-slate-50 font-semibold'
  }`;
  homeBtn.innerHTML = `
    <span class="w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 ${
      isHomeActive ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
    }">🏠</span>
    <span class="text-xs flex-1 truncate">ホーム</span>
    ${unreadTotal > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500 text-white tabular-nums">${unreadTotal}</span>` : ''}
  `;
  homeBtn.addEventListener('click', () => {
    if (typeof onSelectHome === 'function') onSelectHome();
  });
  el.roomList.appendChild(homeBtn);

  // ルーム1行を作るヘルパー
  const createRoomBtn = (room) => {
    const isActive = state.activeRoom?.id === room.id;
    const badge = getRoomBadge(room.type);
    const avatarHtml = room.type === 'dm'
      ? renderAvatarHtml(room.partnerId, room.displayName, { size: 'w-7 h-7', textCls: 'text-[10px]', fallbackCls: badge.cls })
      : renderAvatarHtml(null, room.displayName, { size: 'w-7 h-7', textCls: 'text-[10px]', fallbackCls: badge.cls });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full text-left px-2.5 py-1.5 rounded-xl transition flex items-center gap-2.5 ${
      isActive ? 'bg-indigo-50 ring-1 ring-indigo-200' : 'hover:bg-slate-50'
    }`;
    btn.innerHTML = `
      ${avatarHtml}
      <span class="text-xs flex-1 truncate ${room.hasUnread ? 'font-extrabold text-slate-900' : 'font-medium text-slate-700'}">
        ${escapeHtml(room.displayName)}
      </span>
      ${room.hasUnread ? '<span class="w-2 h-2 rounded-full bg-rose-500 shrink-0" title="未読"></span>' : ''}
    `;
    btn.addEventListener('click', () => onSelectRoom(room));
    return btn;
  };

  // セクションを作るヘルパー
  const appendSection = (title, rooms, emptyText) => {
    const sec = document.createElement('div');
    sec.className = 'mb-3';
    sec.innerHTML = `
      <div class="px-2.5 pb-1 flex items-center justify-between">
        <span class="text-[10px] font-extrabold tracking-wider text-slate-400">${title}</span>
        <span class="text-[10px] text-slate-400">${rooms.length}</span>
      </div>
    `;
    const listWrap = document.createElement('div');
    listWrap.className = 'space-y-0.5';
    if (rooms.length === 0) {
      listWrap.innerHTML = `<p class="text-[11px] text-slate-400 px-2.5 py-1.5">${emptyText}</p>`;
    } else {
      rooms.forEach(r => listWrap.appendChild(createRoomBtn(r)));
    }
    sec.appendChild(listWrap);
    el.roomList.appendChild(sec);
  };

  // 2. ダイレクトメッセージ
  appendSection('ダイレクトメッセージ', dmRooms, q ? '一致するDMはありません' : 'DMはありません');

  // 3. スペース（全体・クラス・グループ）
  appendSection('スペース', spaceRooms, q ? '一致するスペースはありません' : 'スペースはありません');
}

export function renderPinnedBar(onJump) {
  const pinned = state.currentMessages.filter(m => m.is_pinned);
  if (pinned.length === 0) {
    el.pinnedBar.classList.add('hidden');
    el.pinnedBar.innerHTML = '';
    return;
  }
  const latest = pinned[pinned.length - 1];
  el.pinnedBar.classList.remove('hidden');
  el.pinnedBar.innerHTML = `
    <span class="shrink-0 font-bold">📌 ピン留め (${pinned.length})</span>
    <button type="button" class="flex-1 text-left truncate hover:underline">${escapeHtml(latest.body)}</button>
  `;
  el.pinnedBar.querySelector('button').addEventListener('click', () => onJump(latest.id));
}

export function renderAllMessages(handlers) {
  renderPinnedBar(handlers.onJump);
  el.messagesContainer.innerHTML = '';

  if (state.currentMessages.length === 0) {
    el.messagesContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">まだメッセージがありません。最初に話しかけてみましょう！</p>`;
    return;
  }

  const frag = document.createDocumentFragment();
  let lastDateKey = null;
  let lastMsg = null;

  state.currentMessages.forEach((msg) => {
    const dateKey = getDateKey(msg.created_at);
    if (dateKey !== lastDateKey) {
      frag.appendChild(createDateSeparator(msg.created_at));
      lastDateKey = dateKey;
      lastMsg = null;
    }

    const isGrouped = isSameGroup(lastMsg, msg);
    frag.appendChild(createMessageNode(msg, { isGrouped }, handlers));
    lastMsg = msg;
  });

  el.messagesContainer.appendChild(frag);
}

function isSameGroup(prev, curr) {
  if (!prev || !curr) return false;
  if (prev.user_id !== curr.user_id) return false;
  if (curr.reply_to_id) return false;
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

function createMessageNode(msg, { isGrouped = false }, handlers) {
  const isMe = msg.user_id === state.currentUser.id;
  const senderName = isMe ? 'あなた' : getDisplayName(msg.user_id);
  const timeStr = formatTime(msg.created_at);
  const isEditing = state.editingMessageId === msg.id;

  const row = document.createElement('div');
  row.dataset.msgId = msg.id;
  row.className = `group flex flex-col ${isMe ? 'items-end' : 'items-start'} ${isGrouped ? '-mt-1' : 'mt-1'} transition-colors rounded-lg`;

  let replyHtml = '';
  if (msg.reply_to_id) {
    const parent = state.currentMessages.find(m => m.id === msg.reply_to_id);
    const parentText = parent ? `${getDisplayName(parent.user_id)}: ${parent.body}` : '元のメッセージ';
    replyHtml = `
      <button type="button" data-jump-id="${msg.reply_to_id}" class="jump-reply-btn max-w-[78%] text-[11px] text-slate-500 bg-slate-100 hover:bg-slate-200 border-l-2 border-indigo-400 px-2 py-0.5 rounded mb-0.5 truncate text-left">
        ↩ ${escapeHtml(parentText)}
      </button>
    `;
  }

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

  const actionsHtml = `
    <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition bg-white border border-slate-200 rounded-full px-1 py-0.5 shadow-xs mt-0.5">
      ${QUICK_EMOJIS.map(em => `<button type="button" data-emoji="${em}" class="react-btn text-xs hover:scale-125 transition px-1" title="${em}">${em}</button>`).join('')}
      <button type="button" class="reply-btn text-[10px] text-slate-500 hover:text-indigo-600 px-1.5 border-l border-slate-200">返信</button>
      ${isMe ? `<button type="button" class="pin-btn text-[10px] text-slate-500 hover:text-amber-600 px-1">${msg.is_pinned ? '解除' : 'ピン'}</button>` : ''}
      ${isMe ? `<button type="button" class="edit-btn text-[10px] text-slate-500 hover:text-indigo-600 px-1">編集</button>` : ''}
      ${isMe ? `<button type="button" class="delete-msg-btn text-[10px] text-slate-500 hover:text-rose-500 px-1">削除</button>` : ''}
    </div>
  `;

  const reactionList = state.reactionsMap.get(msg.id) || [];
  const counts = new Map();
  reactionList.forEach(r => {
    const entry = counts.get(r.emoji) || { count: 0, mine: false };
    entry.count += 1;
    if (r.user_id === state.currentUser.id) entry.mine = true;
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

  const avatarHtml = isMe
    ? ''
    : (isGrouped
        ? '<div class="w-7 shrink-0"></div>'
        : renderAvatarHtml(msg.user_id, senderName, {
            size: 'w-7 h-7',
            textCls: 'text-[10px]',
            fallbackCls: 'bg-slate-200 text-slate-600',
          }));

  row.innerHTML = `
    <div class="flex items-start gap-2 w-full ${isMe ? 'justify-end' : 'justify-start'}">
      ${avatarHtml}
      <div class="flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[82%] min-w-0">
        ${isGrouped ? '' : `<span class="text-[10px] font-bold text-slate-400 mb-0.5 px-1">${msg.is_pinned ? '📌 ' : ''}${escapeHtml(senderName)}</span>`}
        ${replyHtml}
        <div class="flex items-end gap-1.5 max-w-full ${isMe ? 'flex-row-reverse' : 'flex-row'}">
          ${bubbleHtml}
          <span class="text-[10px] text-slate-400 tabular-nums shrink-0">${timeStr}${msg.updated_at ? ' (編集済)' : ''}</span>
        </div>
        ${reactionsHtml}
        ${isEditing ? '' : actionsHtml}
      </div>
    </div>
  `;

  row.querySelectorAll('.react-btn').forEach(btn => {
    btn.addEventListener('click', () => handlers.onToggleReaction(msg.id, btn.dataset.emoji));
  });
  const replyBtn = row.querySelector('.reply-btn');
  if (replyBtn) replyBtn.addEventListener('click', () => handlers.onReply(msg));

  const jumpBtn = row.querySelector('.jump-reply-btn');
  if (jumpBtn) jumpBtn.addEventListener('click', () => handlers.onJump(jumpBtn.dataset.jumpId));

  if (isMe) {
    const pinBtn = row.querySelector('.pin-btn');
    if (pinBtn) pinBtn.addEventListener('click', () => handlers.onTogglePin(msg));

    const editBtn = row.querySelector('.edit-btn');
    if (editBtn) editBtn.addEventListener('click', () => handlers.onStartEdit(msg.id));

    const delBtn = row.querySelector('.delete-msg-btn');
    if (delBtn) delBtn.addEventListener('click', () => handlers.onDelete(msg.id));
  }

  if (isEditing) {
    const textarea = row.querySelector('.edit-textarea');
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    row.querySelector('.cancel-edit-btn').addEventListener('click', () => handlers.onCancelEdit());
    row.querySelector('.save-edit-btn').addEventListener('click', () => handlers.onSaveEdit(msg.id, textarea.value));
  }

  return row;
}

export function renderHomeView(onSelectRoom, { onlyUnread = false } = {}) {
  const container = el.messagesContainer;
  if (!container) return;

  const list = state.allRooms
    .filter(r => (onlyUnread ? r.hasUnread : true))
    .slice()
    .sort((a, b) => new Date(b.sortTime || 0) - new Date(a.sortTime || 0));

  const unreadCount = state.allRooms.filter(r => r.hasUnread).length;
  const todayKey = getDateKey(new Date().toISOString());

  const todayRooms = list.filter(r => r.lastMsg && getDateKey(r.lastMsg.created_at) === todayKey);
  const earlierRooms = list.filter(r => !r.lastMsg || getDateKey(r.lastMsg.created_at) !== todayKey);

  const createRowHtml = (room) => {
    const badge = getRoomBadge(room.type);
    const preview = room.lastMsg ? room.lastMsg.body : 'まだメッセージはありません';
    const timeLabel = room.lastMsg ? formatTime(room.lastMsg.created_at) : '';
    const avatarHtml = room.type === 'dm'
      ? renderAvatarHtml(room.partnerId, room.displayName, { fallbackCls: badge.cls })
      : renderAvatarHtml(null, room.displayName, { fallbackCls: badge.cls });
    
    return `
      <button type="button" data-room-id="${room.id}"
        class="home-room-row w-full text-left px-4 py-3 flex items-center gap-3 transition hover:bg-slate-50 ${
          room.hasUnread ? 'bg-indigo-50/40' : ''
        }">
        ${avatarHtml}
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-sm truncate ${room.hasUnread ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-700'}">
              ${escapeHtml(room.displayName)}
            </span>
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${badge.cls} shrink-0">${badge.label}</span>
          </div>
          <p class="text-xs truncate ${room.hasUnread ? 'text-slate-800 font-semibold' : 'text-slate-500'}">
            ${escapeHtml(preview)}
          </p>
        </div>
        <div class="flex flex-col items-end gap-1 shrink-0">
          <span class="text-[10px] text-slate-400 tabular-nums">${timeLabel}</span>
          ${room.hasUnread ? '<span class="w-2.5 h-2.5 rounded-full bg-indigo-600"></span>' : ''}
        </div>
      </button>
    `;
  };

  const renderSection = (title, rooms) => {
    if (rooms.length === 0) return '';
    return `
      <section class="space-y-2">
        <div class="flex items-center gap-2 px-1">
          <h3 class="text-[11px] font-extrabold tracking-wider text-slate-500">${title}</h3>
          <span class="text-[10px] font-bold text-slate-400">${rooms.length}</span>
          <div class="flex-1 h-px bg-slate-200/80"></div>
        </div>
        <div class="divide-y divide-slate-100 bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          ${rooms.map(createRowHtml).join('')}
        </div>
      </section>
    `;
  };

  container.innerHTML = `
    <div class="max-w-3xl mx-auto w-full py-2 space-y-5">
      <div class="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
        <div>
          <h2 class="text-base font-extrabold text-slate-900">ホーム</h2>
          <p class="text-[11px] text-slate-500">未読や最近の会話をまとめて確認できます</p>
        </div>
        <button id="home-unread-toggle" type="button"
          class="text-xs font-bold px-3 py-1.5 rounded-full border transition ${
            onlyUnread
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }">
          未読のみ ${unreadCount > 0 ? `(${unreadCount})` : ''}
        </button>
      </div>
      ${list.length === 0
        ? `<div class="bg-white rounded-2xl border border-slate-200/80 py-12 text-center text-xs text-slate-400">
             ${onlyUnread ? '未読の会話はありません 🎉' : '表示できる会話がありません'}
           </div>`
        : `${renderSection('今日', todayRooms)}${renderSection('それ以前', earlierRooms)}`
      }
    </div>
  `;

  container.querySelector('#home-unread-toggle').addEventListener('click', () => {
    renderHomeView(onSelectRoom, { onlyUnread: !onlyUnread });
  });

  container.querySelectorAll('.home-room-row').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = state.allRooms.find(r => r.id === btn.dataset.roomId);
      if (target) onSelectRoom(target);
    });
  });
}

export function setRealtimeStatus(text, cls) {
  el.realtimeStatus.textContent = text;
  el.realtimeStatus.className = `text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${cls}`;
}

export function scrollToBottom() {
  el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight;
}
