// js/chatBadge.js
import { supabaseClient } from './config.js';

let chatBadgeChannel = null;

function setUnreadUI(count) {
  const badge = document.getElementById('drawer-chat-badge');
  const dot = document.getElementById('header-menu-notif-dot');

  console.log('[chatBadge] setUnreadUI:', { count, hasBadge: !!badge, hasDot: !!dot });

  if (badge) {
    if (count > 0) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  if (dot && count > 0) {
    dot.classList.remove('hidden');
  }
}

export async function refreshChatUnreadBadge() {
  try {
    const { data: { session }, error: sessErr } = await supabaseClient.auth.getSession();
    if (sessErr) {
      console.warn('[chatBadge] session error:', sessErr);
      return 0;
    }
    if (!session?.user) {
      console.log('[chatBadge] 未ログインのためスキップ');
      setUnreadUI(0);
      return 0;
    }
    const userId = session.user.id;

    // 自分が参加しているルーム（DM / グループ / クラス）
    const { data: memberships, error: memErr } = await supabaseClient
      .from('chat_room_members')
      .select('room_id, last_read_at')
      .eq('user_id', userId);

    if (memErr) {
      console.warn('[chatBadge] chat_room_members error:', memErr);
      return 0;
    }

    console.log('[chatBadge] memberships:', memberships);

    if (!memberships || memberships.length === 0) {
      setUnreadUI(0);
      return 0;
    }

    let unreadRooms = 0;

    await Promise.all(memberships.map(async (m) => {
      const { data: latest, error: msgErr } = await supabaseClient
        .from('chat_messages')
        .select('created_at, user_id')
        .eq('room_id', m.room_id)
        .order('created_at', { ascending: false })
        .limit(1);

      if (msgErr) {
        console.warn('[chatBadge] chat_messages error:', m.room_id, msgErr);
        return;
      }

      const lastMsg = latest?.[0];
      const isUnread =
        !!lastMsg &&
        lastMsg.user_id !== userId &&
        (!m.last_read_at || new Date(lastMsg.created_at) > new Date(m.last_read_at));

      console.log('[chatBadge] room check:', {
        room_id: m.room_id,
        last_read_at: m.last_read_at,
        last_msg_at: lastMsg?.created_at || null,
        is_mine: lastMsg ? lastMsg.user_id === userId : null,
        isUnread,
      });

      if (isUnread) unreadRooms += 1;
    }));
    
    setUnreadUI(unreadRooms);
    return unreadRooms;
  } catch (err) {
    console.error('[chatBadge] unexpected error:', err);
    return 0;
  }
}

export async function initChatUnreadBadge() {
  await refreshChatUnreadBadge();

  // セッション復元が後から完了するケースにも対応
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (session?.user) refreshChatUnreadBadge();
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
