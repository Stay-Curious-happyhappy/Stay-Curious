// js/chatBadge.js
import { supabaseClient } from './config.js';

let chatBadgeChannel = null;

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
      // 通知センター側の未読が残っている場合はドットを消さない
      const notifBadge = document.getElementById('notif-unread-badge');
      const hasNotifUnread = notifBadge && !notifBadge.classList.contains('hidden');
      if (!hasNotifUnread) {
        dot.classList.add('hidden');
      }
    }
  }
}

export async function refreshChatUnreadBadge() {
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session?.user) {
      setUnreadUI(0);
      return 0;
    }
    const userId = session.user.id;

    // 1. 参加中のルーム（DM / グループ / クラス / 既読済みの全体チャット）と
    // 2. 全体チャット（type = 'global'）を両方取得して統合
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
  }
}

export async function initChatUnreadBadge() {
  await refreshChatUnreadBadge();

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
      refreshChatUnreadBadge();
    }
  });

  // chat.html から戻ったとき（bfcache / タブ復帰）にも即座に再チェック
  window.addEventListener('pageshow', () => refreshChatUnreadBadge());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshChatUnreadBadge();
  });

  if (chatBadgeChannel) return;
  chatBadgeChannel = supabaseClient
    .channel('index-chat-unread-badge')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages' },
      () => {
        refreshChatUnreadBadge();
      }
    )
    .subscribe();
}

initChatUnreadBadge();
