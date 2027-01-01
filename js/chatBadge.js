// js/chatBadge.js
import { supabaseClient } from './config.js';

let chatBadgeChannel = null;
let isFetching = false;
let lastFetchedAt = 0;
let realtimeTimer = null;

// 最低この間隔（ミリ秒）は再取得しない（15秒）
const MIN_REFRESH_INTERVAL_MS = 15000;

function setUnreadUI(count) {
  const badge = document.getElementById('drawer-chat-badge');
  const dot = document.getElementById('header-menu-notif-dot');

  if (badge) {
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  if (dot) {
    if (count > 0) {
      dot.classList.remove('hidden');
    } else {
      const notifBadge = document.getElementById('notif-unread-badge');
      const hasNotifUnread = notifBadge && !notifBadge.classList.contains('hidden');
      if (!hasNotifUnread) {
        dot.classList.add('hidden');
      }
    }
  }
}

export async function refreshChatUnreadBadge(force = false) {
  const now = Date.now();
  // 実行中、または直近15秒以内に取得済みならスキップ（force=trueのときだけ強行）
  if (isFetching) return 0;
  if (!force && now - lastFetchedAt < MIN_REFRESH_INTERVAL_MS) return 0;

  isFetching = true;
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session?.user) {
      setUnreadUI(0);
      return 0;
    }
    const userId = session.user.id;
    lastFetchedAt = Date.now();

    const [{ data: memberships }, { data: globalRooms }] = await Promise.all([
      supabaseClient
        .from('chat_room_members')
        .select('room_id, last_read_at')
        .eq('user_id', userId),
      supabaseClient
        .from('chat_rooms')
        .select('id')
        .eq('type', 'global'),
    ]);

    const readMap = new Map();
    (memberships || []).forEach((m) => {
      readMap.set(m.room_id, m.last_read_at || null);
    });
    (globalRooms || []).forEach((g) => {
      if (!readMap.has(g.id)) {
        readMap.set(g.id, null);
      }
    });

    if (readMap.size === 0) {
      setUnreadUI(0);
      return 0;
    }

    let unreadRooms = 0;

    await Promise.all([...readMap.entries()].map(async ([roomId, lastReadAt]) => {
      const { data: latest } = await supabaseClient
        .from('chat_messages')
        .select('created_at, user_id')
        .eq('room_id', roomId)
        .order('created_at', { ascending: false })
        .limit(1);

      const lastMsg = latest?.[0];
      if (!lastMsg || lastMsg.user_id === userId) return;

      if (!lastReadAt || new Date(lastMsg.created_at) > new Date(lastReadAt)) {
        unreadRooms += 1;
      }
    }));

    setUnreadUI(unreadRooms);
    return unreadRooms;
  } catch (err) {
    console.error('[chatBadge] error:', err);
    return 0;
  } finally {
    isFetching = false;
  }
}

export async function initChatUnreadBadge() {
  // 初回だけ強制実行
  await refreshChatUnreadBadge(true);

  supabaseClient.auth.onAuthStateChange((event, session) => {
    // すでに直近で取得済みならクールダウンで自動スキップされる
    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
      refreshChatUnreadBadge(false);
    }
  });

  // chat.html から戻ったとき（bfcache復帰）
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) refreshChatUnreadBadge(true);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshChatUnreadBadge(false);
  });

  if (chatBadgeChannel) return;
  chatBadgeChannel = supabaseClient
    .channel('index-chat-unread-badge')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages' },
      () => {
        // 連投されても2秒待ってから1回だけ更新
        if (realtimeTimer) clearTimeout(realtimeTimer);
        realtimeTimer = setTimeout(() => {
          realtimeTimer = null;
          refreshChatUnreadBadge(false);
        }, 2000);
      }
    )
    .subscribe();
}

initChatUnreadBadge();
