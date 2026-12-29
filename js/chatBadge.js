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

  // ハンバーガーメニューの赤いドット（通知バッジ等と共用）
  if (dot && count > 0) {
    dot.classList.remove('hidden');
  }
}

export async function refreshChatUnreadBadge() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session?.user) {
    setUnreadUI(0);
    return 0;
  }
  const userId = session.user.id;

  // 自分が参加しているルームの既読時刻を取得
  const { data: memberships, error: memErr } = await supabaseClient
    .from('chat_room_members')
    .select('room_id, last_read_at')
    .eq('user_id', userId);

  if (memErr || !memberships || memberships.length === 0) {
    setUnreadUI(0);
    return 0;
  }

  let unreadRooms = 0;

  await Promise.all(memberships.map(async (m) => {
    const { data: latest } = await supabaseClient
      .from('chat_messages')
      .select('created_at, user_id')
      .eq('room_id', m.room_id)
      .order('created_at', { ascending: false })
      .limit(1);

    const lastMsg = latest?.[0];
    if (!lastMsg) return;
    if (lastMsg.user_id === userId) return;

    if (!m.last_read_at || new Date(lastMsg.created_at) > new Date(m.last_read_at)) {
      unreadRooms += 1;
    }
  }));

  setUnreadUI(unreadRooms);
  return unreadRooms;
}

export async function initChatUnreadBadge() {
  await refreshChatUnreadBadge();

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

// そのまま <script type="module"> で読み込まれた場合も自動起動
initChatUnreadBadge();
