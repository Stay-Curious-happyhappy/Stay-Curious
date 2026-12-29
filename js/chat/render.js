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
  { size = 'w-8 h-8', textCls = 'text-xs', fallbackCls = 'bg-slate-100 text-slate-600', clickable = false } = {}
) {
  const profile = userId ? state.profileCache.get(userId) : null;
  const avatarUrl = profile?.avatar_url;
  const attrs = clickable && userId ? `data-profile-uid="${escapeHtml(userId)}" role="button" tabindex="0" title="プロフィールを表示"` : '';
  const cursorCls = clickable && userId ? 'cursor-pointer hover:ring-2 hover:ring-sky-300 transition' : '';
  if (avatarUrl) {
    return `<img src="${escapeHtml(avatarUrl)}" alt="" ${attrs} class="${size} rounded-full object-cover shrink-0 border border-slate-200 bg-white ${cursorCls}" loading="lazy" />`;
  }
  const initial = escapeHtml(Array.from((fallbackText || '?').trim())[0] || '?');
  return `<div ${attrs} class="${size} rounded-full flex items-center justify-center ${textCls} font-extrabold shrink-0 ${fallbackCls} ${cursorCls}">${initial}</div>`;
}

// ===== ミニプロフィール・ポップアップ =====
let profilePopupEl = null;
function ensureProfilePopup() {
  if (profilePopupEl) return profilePopupEl;
  profilePopupEl = document.createElement('div');
  profilePopupEl.id = 'mini-profile-popup';
  profilePopupEl.className = 'hidden fixed z-50 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/80 p-4 transition-opacity';
  document.body.appendChild(profilePopupEl);
  document.addEventListener('click', (e) => {
    if (!profilePopupEl || profilePopupEl.classList.contains('hidden')) return;
    if (!profilePopupEl.contains(e.target) && !e.target.closest('[data-profile-uid]')) {
      profilePopupEl.classList.add('hidden');
    }
  });
  return profilePopupEl;
}

function showMiniProfile(anchorEl, userId) {
  const popup = ensureProfilePopup();
  const profile = state.profileCache.get(userId) || {};
  const name = profile.display_name || getDisplayName(userId) || 'ユーザー';
  const bio = profile.bio || profile.status_message || '';
  const roleLabel = userId === state.currentUser?.id ? 'あなた' : (profile.role || 'StayCurious メンバー');
  const classLabel = profile.class_name || profile.grade || '';
  const joinedStr = profile.created_at
    ? new Date(profile.created_at).toLocaleDateString('ja-JP', { year: 'numeric', month: 'short', day: 'numeric' })
    : '';
  const isMe = userId === state.currentUser?.id;

  popup.innerHTML = `
    <div class="flex items-center gap-3 mb-3">
      ${renderAvatarHtml(userId, name, { size: 'w-14 h-14', textCls: 'text-lg', fallbackCls: 'bg-sky-100 text-sky-700' })}
      <div class="min-w-0 flex-1">
        <p class="text-sm font-extrabold text-slate-900 truncate">${escapeHtml(name)}</p>
        <p class="text-[11px] font-semibold text-sky-700 truncate">${escapeHtml(roleLabel)}</p>
      </div>
    </div>
    ${bio ? `<p class="text-xs text-slate-600 mb-3 line-clamp-3 leading-relaxed bg-slate-50 rounded-xl px-2.5 py-2">${escapeHtml(bio)}</p>` : ''}
    <div class="space-y-1 mb-3 text-[11px] text-slate-500">
      ${classLabel ? `<div class="flex items-center gap-1.5"><span class="text-slate-400">クラス:</span><span class="font-bold text-slate-700">${escapeHtml(classLabel)}</span></div>` : ''}
      ${joinedStr ? `<div class="flex items-center gap-1.5"><span class="text-slate-400">参加日:</span><span class="font-semibold text-slate-700">${escapeHtml(joinedStr)}</span></div>` : ''}
    </div>
    <div class="flex flex-col gap-1.5">
      ${isMe ? '' : `
        <a href="chat.html?dm=${encodeURIComponent(userId)}"
          class="w-full text-center text-xs font-bold py-2 rounded-full bg-[#c2e7ff] hover:bg-[#a8d8f8] text-[#001d35] transition">
          メッセージを送る
        </a>
      `}
      <a href="index.html?profile=${encodeURIComponent(userId)}"
        class="w-full text-center text-xs font-bold py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition">
        StayCuriousでプロフィールを見る
      </a>
    </div>
  `;

  popup.classList.remove('hidden');
  const rect = anchorEl.getBoundingClientRect();
  const popupWidth = 256;
  let left = rect.right + 8;
  if (left + popupWidth > window.innerWidth - 12) {
    left = Math.max(12, rect.left - popupWidth - 8);
  }
  let top = Math.min(rect.top, window.innerHeight - 280);
  top = Math.max(12, top);
  popup.style.left = `${left}px`;
  popup.style.top = `${top}px`;
}

// ===== サイドバー（Google Chat風） =====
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

  // 1. ホームボタン（ピル型）
  const homeBtn = document.createElement('button');
  homeBtn.type = 'button';
  homeBtn.className = `w-full text-left px-3 py-2 rounded-full transition flex items-center gap-2.5 mb-3 ${
    isHomeActive
      ? 'bg-[#c2e7ff] text-[#001d35] font-extrabold'
      : 'text-slate-700 hover:bg-slate-200/60 font-semibold'
  }`;
  homeBtn.innerHTML = `
    <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs shrink-0">🏠</span>
    <span class="text-xs flex-1 truncate">ホーム</span>
    ${unreadTotal > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500 text-white tabular-nums">${unreadTotal}</span>` : ''}
  `;
  homeBtn.addEventListener('click', () => {
    if (typeof onSelectHome === 'function') onSelectHome();
  });
  el.roomList.appendChild(homeBtn);

  const createRoomBtn = (room) => {
    const isActive = state.activeRoom?.id === room.id;
    const badge = getRoomBadge(room.type);
    const avatarHtml = room.type === 'dm'
      ? renderAvatarHtml(room.partnerId, room.displayName, { size: 'w-6 h-6', textCls: 'text-[10px]', fallbackCls: badge.cls })
      : renderAvatarHtml(null, room.displayName, { size: 'w-6 h-6', textCls: 'text-[10px]', fallbackCls: badge.cls });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full text-left px-3 py-1.5 rounded-full transition flex items-center gap-2.5 ${
      isActive
        ? 'bg-[#c2e7ff] text-[#001d35] font-extrabold'
        : 'text-slate-700 hover:bg-slate-200/60'
    }`;
    btn.innerHTML = `
      ${avatarHtml}
      <span class="text-xs flex-1 truncate ${room.hasUnread ? 'font-extrabold text-slate-900' : ''}">
        ${escapeHtml(room.displayName)}
      </span>
      ${room.hasMention
        ? '<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950 shrink-0 leading-none" title="メンションあり">@</span>'
        : room.hasUnread
          ? '<span class="w-2 h-2 rounded-full bg-rose-500 shrink-0" title="未読"></span>'
          : ''}
    `;
    btn.addEventListener('click', () => onSelectRoom(room));
    return btn;
  };

  const appendSection = (title, rooms, emptyText) => {
    const sec = document.createElement('div');
    sec.className = 'mb-3';
    sec.innerHTML = `
      <div class="px-3 pb-1 flex items-center justify-between">
        <span class="text-[10px] font-extrabold tracking-wider text-slate-500">${title}</span>
        <span class="text-[10px] text-slate-400">${rooms.length}</span>
      </div>
    `;
    const listWrap = document.createElement('div');
    listWrap.className = 'space-y-0.5';
    if (rooms.length === 0) {
      listWrap.innerHTML = `<p class="text-[11px] text-slate-400 px-3 py-1.5">${emptyText}</p>`;
    } else {
      rooms.forEach(r => listWrap.appendChild(createRoomBtn(r)));
    }
    sec.appendChild(listWrap);
    el.roomList.appendChild(sec);
  };

  appendSection('ダイレクトメッセージ', dmRooms, q ? '一致するDMはありません' : 'DMはありません');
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

// スマホ長押しで開いたアクションバーを閉じる用
let activeTouchBubble = null;
document.addEventListener('click', (e) => {
  if (activeTouchBubble && !activeTouchBubble.contains(e.target)) {
    activeTouchBubble.classList.remove('is-action-open');
    activeTouchBubble = null;
  }
});

export function renderAllMessages(handlers) {
  renderPinnedBar(handlers.onJump);
  el.messagesContainer.innerHTML = '';

  // スレッド返信の件数マップを作成
  const threadCountMap = new Map();
  state.currentMessages.forEach((m) => {
    if (m.thread_root_id) {
      threadCountMap.set(m.thread_root_id, (threadCountMap.get(m.thread_root_id) || 0) + 1);
    }
  });

  // メイン画面にはスレッド返信以外を表示
  const mainMessages = state.currentMessages.filter(m => !m.thread_root_id);

  if (mainMessages.length === 0) {
    el.messagesContainer.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">まだメッセージがありません。最初に話しかけてみましょう！</p>`;
    return;
  }

  const frag = document.createDocumentFragment();
  let lastDateKey = null;
  let lastMsg = null;
  mainMessages.forEach((msg) => {
    const dateKey = getDateKey(msg.created_at);
    if (dateKey !== lastDateKey) {
      frag.appendChild(createDateSeparator(msg.created_at));
      lastDateKey = dateKey;
      lastMsg = null;
    }
    const isGrouped = isSameGroup(lastMsg, msg);
    const threadCount = threadCountMap.get(msg.id) || 0;
    frag.appendChild(createMessageNode(msg, { isGrouped, threadCount }, handlers));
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
  wrap.className = 'flex items-center gap-3 my-2.5 select-none';
  wrap.innerHTML = `
    <div class="flex-1 h-px bg-slate-200/80"></div>
    <span class="text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">${escapeHtml(formatDateLabel(iso))}</span>
    <div class="flex-1 h-px bg-slate-200/80"></div>
  `;
  return wrap;
}

function createMessageNode(msg, { isGrouped = false, threadCount = 0 }, handlers) {
  const isMe = msg.user_id === state.currentUser.id;
  const senderName = isMe ? 'あなた' : getDisplayName(msg.user_id);
  const timeStr = formatTime(msg.created_at);
  const isEditing = state.editingMessageId === msg.id;

  // ★ @全員 / @あなた メンション判定 & マーカー
  const myName = getDisplayName(state.currentUser?.id) || '';
  const bodyText = msg.body || '';
  const hasMentionAll = /(^|\s)(@全員|@all)(\s|$)/i.test(bodyText);
  const hasMentionMe = myName && bodyText.includes(`@${myName}`);
  const isMentionedToMe = !isMe && (hasMentionAll || hasMentionMe);

  const mentionBadge = !isMentionedToMe
    ? ''
    : hasMentionAll
      ? '<span class="ml-1 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-200 text-amber-900">@全員</span>'
      : '<span class="ml-1 text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-sky-200 text-sky-900">@あなた</span>';

  const row = document.createElement('div');
  row.dataset.msgId = msg.id;
  row.className = `relative flex flex-col ${isMe ? 'items-end' : 'items-start'} ${isGrouped ? 'mt-0.5' : 'mt-2.5'} transition-colors rounded-xl ${
    isMentionedToMe
      ? (hasMentionAll
          ? 'bg-amber-50/70 border-l-4 border-amber-400 pl-2 pr-1.5 py-1'
          : 'bg-sky-50/80 border-l-4 border-sky-400 pl-2 pr-1.5 py-1')
      : ''
  }`;

  let replyHtml = '';
  if (msg.reply_to_id) {
    const parent = state.currentMessages.find(m => m.id === msg.reply_to_id);
    const parentText = parent ? `${getDisplayName(parent.user_id)}: ${parent.body}` : '元のメッセージ';
    replyHtml = `
      <button type="button" data-jump-id="${msg.reply_to_id}" class="jump-reply-btn max-w-[90%] text-[11px] text-slate-500 bg-slate-100 hover:bg-slate-200 border-l-2 border-sky-400 px-2 py-0.5 rounded mb-0.5 truncate text-left">
        ↩ ${escapeHtml(parentText)}
      </button>
    `;
  }

  let bubbleHtml = '';
  if (isEditing) {
    bubbleHtml = `
      <div class="w-full max-w-[360px] bg-white border border-sky-300 rounded-xl p-2 shadow-sm">
        <textarea class="edit-textarea w-full text-sm text-slate-800 border border-slate-200 rounded-lg p-1.5 focus:outline-none focus:ring-2 focus:ring-sky-400 resize-none" rows="2">${escapeHtml(msg.body)}</textarea>
        <div class="flex justify-end gap-1.5 mt-1.5">
          <button type="button" class="cancel-edit-btn text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200">キャンセル</button>
          <button type="button" class="save-edit-btn text-[11px] px-2.5 py-1 rounded-full bg-indigo-600 text-white font-bold hover:bg-indigo-700">保存</button>
        </div>
      </div>
    `;
  } else {
    bubbleHtml = `
      <div class="px-3 py-1.5 rounded-2xl text-sm leading-snug whitespace-pre-wrap break-words ${
        isMe
          ? 'bg-[#c2e7ff] text-[#001d35] rounded-br-sm'
          : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-sm shadow-2xs'
      } ${msg.is_pinned ? 'ring-2 ring-amber-300' : ''}">${formatMessageBody(msg.body)}</div>
    `;
  }

  // 吹き出しの上にカーソルが来たときだけ反応する（group/bubble）
  const actionsHtml = `
    <div class="msg-action-bar pointer-events-none opacity-0 group-hover/bubble:opacity-100 group-hover/bubble:pointer-events-auto group-[.is-action-open]/bubble:opacity-100 group-[.is-action-open]/bubble:pointer-events-auto transition-opacity duration-150 absolute -top-7 ${isMe ? 'right-0' : 'left-0'} z-20 flex items-center gap-0.5 bg-white border border-slate-200 rounded-full px-1.5 py-0.5 shadow-md">
      ${QUICK_EMOJIS.map(em => `<button type="button" data-emoji="${em}" class="react-btn text-xs hover:scale-125 transition px-1" title="${em}">${em}</button>`).join('')}
      <button type="button" class="reply-btn text-[10px] font-bold text-slate-500 hover:text-sky-600 px-1.5 border-l border-slate-200 whitespace-nowrap shrink-0" title="返信">↩</button>
      <button type="button" class="thread-btn text-[10px] font-bold text-slate-500 hover:text-indigo-600 px-1.5 border-l border-slate-200 whitespace-nowrap shrink-0" title="スレッドで返信">💬</button>
      <div class="relative border-l border-slate-200 pl-0.5">
        <button type="button" class="more-btn text-[11px] font-extrabold text-slate-500 hover:text-slate-800 px-1.5 leading-none" title="その他">•••</button>
        <div class="more-menu hidden absolute ${isMe ? 'right-0' : 'left-0'} top-6 z-30 w-36 bg-white border border-slate-200 rounded-xl shadow-lg py-1 text-[11px] font-bold text-slate-700">
          <button type="button" class="read-info-btn w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2">
            <span>👁</span><span>既読を確認</span>
          </button>
          <button type="button" class="copy-btn w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2">
            <span>📋</span><span>コピー</span>
          </button>
          ${isMe ? `
            <div class="my-1 border-t border-slate-100"></div>
            <button type="button" class="pin-btn w-full text-left px-3 py-1.5 hover:bg-amber-50 text-amber-700 flex items-center gap-2">
              <span>📌</span><span>${msg.is_pinned ? 'ピン解除' : 'ピン留め'}</span>
            </button>
            <button type="button" class="edit-btn w-full text-left px-3 py-1.5 hover:bg-sky-50 text-sky-700 flex items-center gap-2">
              <span>✏️</span><span>編集</span>
            </button>
            <button type="button" class="delete-msg-btn w-full text-left px-3 py-1.5 hover:bg-rose-50 text-rose-600 flex items-center gap-2">
              <span>🗑</span><span>削除</span>
            </button>
          ` : ''}
        </div>
      </div>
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
    reactionsHtml = `<div class="flex flex-wrap gap-1 mt-0.5 px-1">` +
      [...counts.entries()].map(([emoji, info]) => `
        <button type="button" data-emoji="${emoji}" class="react-btn inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full border transition ${
          info.mine
            ? 'bg-sky-50 border-sky-300 text-sky-700 font-bold'
            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
        }">${emoji}<span>${info.count}</span></button>
      `).join('') +
      `</div>`;
  }

  const threadSummaryHtml = threadCount > 0
    ? `<button type="button" class="thread-btn mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 px-2.5 py-0.5 rounded-full transition">
         💬 ${threadCount}件の返信
       </button>`
    : '';

  const avatarHtml = isMe
    ? ''
    : (isGrouped
        ? '<div class="w-7 shrink-0"></div>'
        : renderAvatarHtml(msg.user_id, senderName, {
            size: 'w-7 h-7',
            textCls: 'text-[10px]',
            fallbackCls: 'bg-slate-200 text-slate-600',
            clickable: true,
          }));

  row.innerHTML = `
    <div class="flex items-start gap-2 w-full ${isMe ? 'justify-end' : 'justify-start'}">
      ${avatarHtml}
      <div class="flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[82%] min-w-0">
        ${isGrouped || isMe ? '' : `<span class="text-[10px] font-bold text-slate-500 mb-0.5 px-1 flex items-center">${msg.is_pinned ? '📌 ' : ''}${escapeHtml(senderName)}${mentionBadge}</span>`}
        ${replyHtml}
        <div class="flex items-end gap-1.5 max-w-full ${isMe ? 'flex-row-reverse' : 'flex-row'}">
          <div class="group/bubble relative max-w-full">
            ${isEditing ? '' : actionsHtml}
            ${bubbleHtml}
          </div>
          <span class="text-[9px] text-slate-400 tabular-nums shrink-0 leading-none pb-0.5">${timeStr}${msg.updated_at ? ' 編' : ''}</span>
        </div>
        ${reactionsHtml}
        ${threadSummaryHtml}
      </div>
    </div>
  `;

  const bubbleWrap = row.querySelector('.group\\/bubble');

  // スマホ / iPad 長押しでアクションバー表示
  if (!isEditing && bubbleWrap) {
    let pressTimer = null;
    const clearPress = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    };
    bubbleWrap.addEventListener('touchstart', () => {
      clearPress();
      pressTimer = setTimeout(() => {
        if (activeTouchBubble && activeTouchBubble !== bubbleWrap) {
          activeTouchBubble.classList.remove('is-action-open');
        }
        bubbleWrap.classList.add('is-action-open');
        activeTouchBubble = bubbleWrap;
      }, 420);
    }, { passive: true });
    bubbleWrap.addEventListener('touchend', clearPress, { passive: true });
    bubbleWrap.addEventListener('touchmove', clearPress, { passive: true });
  }

  // アイコンクリックでミニプロフィール表示
  const avatarBtn = row.querySelector('[data-profile-uid]');
  if (avatarBtn) {
    avatarBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showMiniProfile(avatarBtn, avatarBtn.dataset.profileUid);
    });
  }

  row.querySelectorAll('.react-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      bubbleWrap?.classList.remove('is-action-open');
      handlers.onToggleReaction(msg.id, btn.dataset.emoji);
    });
  });

  const replyBtn = row.querySelector('.reply-btn');
  if (replyBtn) replyBtn.addEventListener('click', () => {
    bubbleWrap?.classList.remove('is-action-open');
    handlers.onReply(msg);
  });

  // スレッドボタン（アクションバー & 返信件数ピル）
  row.querySelectorAll('.thread-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      bubbleWrap?.classList.remove('is-action-open');
      if (typeof handlers.onOpenThread === 'function') {
        handlers.onOpenThread(msg);
      }
    });
  });

  // ••• メニュー開閉
  const moreBtn = row.querySelector('.more-btn');
  const moreMenu = row.querySelector('.more-menu');
  if (moreBtn && moreMenu) {
    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelectorAll('.more-menu').forEach(m => {
        if (m !== moreMenu) m.classList.add('hidden');
      });
      moreMenu.classList.toggle('hidden');
    });
  }

  // コピー
  const copyBtn = row.querySelector('.copy-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      moreMenu?.classList.add('hidden');
      bubbleWrap?.classList.remove('is-action-open');
      try {
        await navigator.clipboard.writeText(msg.body || '');
        copyBtn.textContent = '✓ コピー済み';
        setTimeout(() => { copyBtn.innerHTML = '<span>📋</span><span>コピー</span>'; }, 1200);
      } catch {
        alert('コピーに失敗しました');
      }
    });
  }

  // 既読を確認
  const readInfoBtn = row.querySelector('.read-info-btn');
  if (readInfoBtn) {
    readInfoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      moreMenu?.classList.add('hidden');
      bubbleWrap?.classList.remove('is-action-open');
      if (typeof handlers.onShowReadInfo === 'function') {
        handlers.onShowReadInfo(msg);
      }
    });
  }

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

export function renderHomeView(onSelectRoom, { onlyUnread = false, onlyMention = false, showThreads = false, onSelectThread = null } = {}) {
  const container = el.messagesContainer;
  if (!container) return;

  const list = state.allRooms
    .filter(r => {
      if (onlyMention && !r.hasMention) return false;
      if (onlyUnread && !r.hasUnread) return false;
      return true;
    })
    .slice()
    .sort((a, b) => new Date(b.sortTime || 0) - new Date(a.sortTime || 0));

  const threads = state.allThreads || [];
  const unreadCount = state.allRooms.filter(r => r.hasUnread).length;
  const mentionCount = state.allRooms.filter(r => r.hasMention).length;
  const threadCount = threads.length;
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
        class="home-room-row w-full text-left px-4 py-2.5 flex items-center gap-3 transition hover:bg-slate-50 ${
          room.hasMention ? 'bg-amber-50/50' : room.hasUnread ? 'bg-sky-50/50' : ''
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
          ${room.hasMention
            ? '<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950 leading-none">@</span>'
            : room.hasUnread
              ? '<span class="w-2 h-2 rounded-full bg-sky-600"></span>'
              : ''}
        </div>
      </button>
    `;
  };

  const renderSection = (title, rooms) => {
    if (rooms.length === 0) return '';
    return `
      <section class="space-y-1.5">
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

  const renderThreadsSection = () => {
    if (!showThreads) return '';
    if (threads.length === 0) {
      return `
        <section class="space-y-1.5">
          <div class="flex items-center gap-2 px-1">
            <h3 class="text-[11px] font-extrabold tracking-wider text-indigo-600">スレッド</h3>
            <div class="flex-1 h-px bg-slate-200/80"></div>
          </div>
          <div class="bg-white rounded-2xl border border-slate-200/80 py-6 text-center text-xs text-slate-400">
            表示できるスレッドはありません
          </div>
        </section>
      `;
    }
    const rowsHtml = threads.map((t) => {
      const room = state.allRooms.find(r => r.id === t.roomId);
      const roomName = room ? room.displayName : 'ルーム';
      const lastAuthor = getDisplayName(t.lastReply?.user_id);
      const timeLabel = t.lastReply ? formatTime(t.lastReply.created_at) : '';
      return `
        <button type="button" data-thread-root-id="${t.rootId}"
          class="home-thread-row w-full text-left px-4 py-2.5 flex items-center gap-3 transition hover:bg-indigo-50/40">
          <div class="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-extrabold shrink-0">💬</div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-xs font-extrabold text-slate-800 truncate">${escapeHtml(t.rootMsg.body || '')}</span>
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">${escapeHtml(roomName)}</span>
            </div>
            <p class="text-[11px] text-slate-500 truncate">
              <span class="font-bold text-indigo-700">${t.replyCount}件の返信</span> ・ 最新: ${escapeHtml(lastAuthor)}: ${escapeHtml(t.lastReply?.body || '')}
            </p>
          </div>
          <span class="text-[10px] text-slate-400 tabular-nums shrink-0">${timeLabel}</span>
        </button>
      `;
    }).join('');

    return `
      <section class="space-y-1.5">
        <div class="flex items-center gap-2 px-1">
          <h3 class="text-[11px] font-extrabold tracking-wider text-indigo-600">スレッド</h3>
          <span class="text-[10px] font-bold text-slate-400">${threads.length}</span>
          <div class="flex-1 h-px bg-slate-200/80"></div>
        </div>
        <div class="divide-y divide-slate-100 bg-white rounded-2xl border border-indigo-200/70 overflow-hidden shadow-2xs">
          ${rowsHtml}
        </div>
      </section>
    `;
  };

  container.innerHTML = `
    <div class="max-w-3xl mx-auto w-full py-2 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
        <div>
          <h2 class="text-base font-extrabold text-slate-900">ホーム</h2>
          <p class="text-[11px] text-slate-500">未読や最近の会話をまとめて確認できます</p>
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          <button id="home-unread-toggle" type="button"
            class="text-xs font-bold px-3 py-1.5 rounded-full border transition ${
              onlyUnread
                ? 'bg-[#c2e7ff] text-[#001d35] border-sky-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }">
            未読のみ ${unreadCount > 0 ? `(${unreadCount})` : ''}
          </button>
          <button id="home-mention-toggle" type="button"
            class="text-xs font-bold px-3 py-1.5 rounded-full border transition ${
              onlyMention
                ? 'bg-amber-200 text-amber-950 border-amber-300'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }">
            @メンション ${mentionCount > 0 ? `(${mentionCount})` : ''}
          </button>
          <button id="home-thread-toggle" type="button"
            class="text-xs font-bold px-3 py-1.5 rounded-full border transition ${
              showThreads
                ? 'bg-[#c2e7ff] text-[#001d35] border-sky-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }">
            スレッドも表示 ${threadCount > 0 ? `(${threadCount})` : ''}
          </button>
        </div>
      </div>
      ${renderThreadsSection()}
      ${list.length === 0
        ? `<div class="bg-white rounded-2xl border border-slate-200/80 py-12 text-center text-xs text-slate-400">
             ${onlyMention ? 'メンションされた会話はありません' : onlyUnread ? '未読の会話はありません 🎉' : '表示できる会話がありません'}
           </div>`
        : `${renderSection('今日', todayRooms)}${renderSection('それ以前', earlierRooms)}`
      }
    </div>
  `;

  const opts = { onlyUnread, onlyMention, showThreads, onSelectThread };
  container.querySelector('#home-unread-toggle').addEventListener('click', () => {
    renderHomeView(onSelectRoom, { ...opts, onlyUnread: !onlyUnread });
  });
  container.querySelector('#home-mention-toggle').addEventListener('click', () => {
    renderHomeView(onSelectRoom, { ...opts, onlyMention: !onlyMention });
  });
  container.querySelector('#home-thread-toggle').addEventListener('click', () => {
    renderHomeView(onSelectRoom, { ...opts, showThreads: !showThreads });
  });
  container.querySelectorAll('.home-room-row').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = state.allRooms.find(r => r.id === btn.dataset.roomId);
      if (target) onSelectRoom(target);
    });
  });
  container.querySelectorAll('.home-thread-row').forEach(btn => {
    btn.addEventListener('click', () => {
      const thread = threads.find(t => t.rootId === btn.dataset.threadRootId);
      if (thread && typeof onSelectThread === 'function') onSelectThread(thread);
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
