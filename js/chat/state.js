export const PAGE_SIZE = 30;
export const COOLDOWN_MS = 1000;
export const MAX_LENGTH = 1000;
export const QUICK_EMOJIS = ['👍', '❤️', '🎉', '😂', '👀'];

export const state = {
  currentUser: null,
  allRooms: [],
  activeRoom: null,
  activeChannel: null,
  earliestMessageAt: null,
  hasMoreMessages: false,
  lastSentAt: 0,
  cooldownTimer: null,
  currentMessages: [],
  reactionsMap: new Map(), // message_id -> [{ id, message_id, user_id, emoji }]
  replyingTo: null,
  editingMessageId: null,
  profileCache: new Map(),
  activeThreadRoot: null,   // 現在右パネルで開いている親メッセージ
  threadMessages: [],       // そのスレッド内の返信一覧
};

export const el = {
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
  // 動的生成バー
  pinnedBar: null,
  replyBar: null,
};

export function getDisplayName(userId) {
  const p = state.profileCache.get(userId);
  return p?.display_name || 'ユーザー';
}
