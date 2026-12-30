import { supabaseClient as supabase } from '../config.js';
import { state, PAGE_SIZE, getDisplayName } from './state.js';

export { supabase };

export async function getSessionUser() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) return null;
  return session.user;
}

export async function fetchProfiles(userIds) {
  const missing = [...new Set(userIds.filter(id => id && !state.profileCache.has(id)))];
  if (missing.length === 0) return;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url')
    .in('id', missing);

  if (error) {
    console.warn('profiles取得エラー:', error);
    return;
  }
  (data || []).forEach(p => state.profileCache.set(p.id, p));
}

export async function fetchAllRooms() {
  const { data: rooms, error } = await supabase
    .from('chat_rooms')
    .select('id, type, name, class_id, dm_key, created_by, created_at')
    .order('created_at', { ascending: false });

  if (error) throw error;

  const { data: myMemberships } = await supabase
    .from('chat_room_members')
    .select('room_id, last_read_at, role')
    .eq('user_id', state.currentUser.id);

  const lastReadMap = new Map((myMemberships || []).map(m => [m.room_id, m.last_read_at]));
  const roleMap = new Map((myMemberships || []).map(m => [m.room_id, m.role || 'member']));

  const dmPartnerIds = [];
  (rooms || []).forEach(r => {
    if (r.type === 'dm' && r.dm_key) {
      const ids = r.dm_key.split(':');
      const partnerId = ids.find(id => id !== state.currentUser.id);
      if (partnerId) {
        r.partnerId = partnerId;
        dmPartnerIds.push(partnerId);
      }
    }
  });
  await fetchProfiles(dmPartnerIds);

  // 自分の表示名を取得（メンション判定用）
  await fetchProfiles([state.currentUser.id]);
  const myName = getDisplayName(state.currentUser.id) || '';

  // 参加している全ルームIDから、メンションを含む room_id だけを「1回のクエリ」で取得
  const roomIds = (rooms || []).map(r => r.id);
  const mentionRoomIdSet = new Set();

  if (roomIds.length > 0) {
    const filters = ['body.ilike.%@全員%', 'body.ilike.%@all%'];
    if (myName) {
      const safeName = myName.replace(/[%_]/g, '');
      if (safeName) filters.push(`body.ilike.%@${safeName}%`);
    }

    const { data: mentionRows } = await supabase
      .from('chat_messages')
      .select('room_id')
      .in('room_id', roomIds)
      .neq('user_id', state.currentUser.id)
      .or(filters.join(','));

    (mentionRows || []).forEach(row => mentionRoomIdSet.add(row.room_id));
  }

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
    if (lastMsg && lastMsg.user_id !== state.currentUser.id) {
      hasUnread = !lastReadAt || new Date(lastMsg.created_at) > new Date(lastReadAt);
    }

    return {
      ...r,
      myRole: roleMap.get(r.id) || 'member',
      displayName: getRoomTitle(r),
      lastMsg,
      hasUnread,
      hasMention: mentionRoomIdSet.has(r.id),
      sortTime: lastMsg?.created_at || r.created_at,
    };
  }));

  enriched.sort((a, b) => {
    if (a.type === 'global' && b.type !== 'global') return -1;
    if (b.type === 'global' && a.type !== 'global') return 1;
    return new Date(b.sortTime) - new Date(a.sortTime);
  });

  return enriched;
}

function getRoomTitle(room) {
  if (room.type === 'global') return room.name || '🌐 全体チャット';
  if (room.type === 'dm') return getDisplayName(room.partnerId);
  return room.name || (room.type === 'class' ? 'クラスチャット' : 'グループチャット');
}

export async function getOrCreateDmRoom(targetUserId) {
  const { data: roomId, error } = await supabase.rpc('get_or_create_dm_room', {
    target_user_id: targetUserId,
  });
  if (error) throw error;
  return roomId;
}

export async function markRoomRead(roomId) {
  if (!state.currentUser) return;
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('chat_room_members')
    .upsert(
      { room_id: roomId, user_id: state.currentUser.id, last_read_at: now },
      { onConflict: 'room_id,user_id' }
    );
  if (error) {
    console.warn('markRoomRead error:', error);
  }
}

export async function fetchRoomMessages(roomId, { before = null } = {}) {
  let query = supabase
    .from('chat_messages')
    .select('id, room_id, user_id, body, created_at, updated_at, reply_to_id, is_pinned, thread_root_id')
    .eq('room_id', roomId)
    .order('created_at', { ascending: false })
    .limit(PAGE_SIZE);

  if (before) query = query.lt('created_at', before);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function fetchReactionsForMessages(messageIds) {
  if (!messageIds || messageIds.length === 0) return [];
  const { data, error } = await supabase
    .from('chat_reactions')
    .select('id, message_id, user_id, emoji')
    .in('message_id', messageIds);

  if (error) {
    console.warn('reactions取得エラー:', error);
    return [];
  }
  return data || [];
}

export async function sendMessageApi({ roomId, body, replyToId = null, threadRootId = null }) {
  const { data, error } = await supabase
    .from('chat_messages')
    .insert({
      room_id: roomId,
      user_id: state.currentUser.id,
      body,
      reply_to_id: replyToId,
      thread_root_id: threadRootId,
    })
    .select('id, room_id, user_id, body, created_at, updated_at, reply_to_id, is_pinned, thread_root_id')
    .single();
  if (error) throw error;
  return data;
}

export async function updateMessageApi(msgId, body) {
  const updatedAt = new Date().toISOString();
  const { error } = await supabase
    .from('chat_messages')
    .update({ body, updated_at: updatedAt })
    .eq('id', msgId)
    .eq('user_id', state.currentUser.id);
  if (error) throw error;
  return updatedAt;
}

export async function deleteMessageApi(msgId) {
  const { error } = await supabase
    .from('chat_messages')
    .delete()
    .eq('id', msgId)
    .eq('user_id', state.currentUser.id);
  if (error) throw error;
}

export async function togglePinApi(msgId, nextVal) {
  const { error } = await supabase
    .from('chat_messages')
    .update({ is_pinned: nextVal })
    .eq('id', msgId)
    .eq('user_id', state.currentUser.id);
  if (error) throw error;
}

export async function addReactionApi(messageId, emoji) {
  const { data, error } = await supabase
    .from('chat_reactions')
    .insert({ message_id: messageId, user_id: state.currentUser.id, emoji })
    .select('id, message_id, user_id, emoji')
    .single();
  if (error) throw error;
  return data;
}

export async function removeReactionApi(reactionId) {
  const { error } = await supabase
    .from('chat_reactions')
    .delete()
    .eq('id', reactionId)
    .eq('user_id', state.currentUser.id);
  if (error) throw error;
}

export async function fetchCandidateProfiles() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name')
    .neq('id', state.currentUser.id)
    .order('display_name', { ascending: true })
    .limit(50);
  if (error) throw error;
  return data || [];
}

export async function createGroupRoomApi(name, memberIds) {
  const { data: room, error: roomError } = await supabase
    .from('chat_rooms')
    .insert({ type: 'group', name, created_by: state.currentUser.id })
    .select('id')
    .single();

  if (roomError || !room) throw roomError || new Error('ルーム作成失敗');

  // 作成者を 'owner'、招待メンバーを 'member' として登録
  const memberRows = [
    { room_id: room.id, user_id: state.currentUser.id, role: 'owner' },
    ...memberIds.map(uid => ({
      room_id: room.id,
      user_id: uid,
      role: 'member',
    })),
  ];

  const { error: memberError } = await supabase.from('chat_room_members').insert(memberRows);
  if (memberError) console.error(memberError);

  return room.id;
}

// ===== Phase 4: グループメンバー管理 & 権限 & 検索 =====
export async function fetchRoomMembers(roomId) {
  const { data, error } = await supabase
    .from('chat_room_members')
    .select('user_id')
    .eq('room_id', roomId);
  if (error) throw error;
  const ids = (data || []).map(m => m.user_id);
  await fetchProfiles(ids);
  return ids;
}

// メンバー一覧を role（権限）付きで取得
export async function fetchRoomMembersWithRoles(roomId) {
  const { data, error } = await supabase
    .from('chat_room_members')
    .select('user_id, role')
    .eq('room_id', roomId);
  if (error) throw error;
  const list = data || [];
  await fetchProfiles(list.map(m => m.user_id));
  return list;
}

export async function addRoomMembersApi(roomId, userIds) {
  if (!userIds || userIds.length === 0) return;
  const rows = userIds.map(uid => ({ room_id: roomId, user_id: uid, role: 'member' }));
  const { error } = await supabase.from('chat_room_members').insert(rows);
  if (error) throw error;
}

export async function leaveRoomApi(roomId) {
  const { error } = await supabase
    .from('chat_room_members')
    .delete()
    .eq('room_id', roomId)
    .eq('user_id', state.currentUser.id);
  if (error) throw error;
}

// グループ名を変更
export async function renameGroupRoomApi(roomId, newName) {
  const { error } = await supabase
    .from('chat_rooms')
    .update({ name: newName })
    .eq('id', roomId);
  if (error) throw error;
}

// メンバーの権限を変更（'owner' / 'member'）
export async function updateMemberRoleApi(roomId, userId, newRole) {
  const { error } = await supabase
    .from('chat_room_members')
    .update({ role: newRole })
    .eq('room_id', roomId)
    .eq('user_id', userId);
  if (error) throw error;
}

// メンバーを強制退出（キック）
export async function removeRoomMemberApi(roomId, userId) {
  const { error } = await supabase
    .from('chat_room_members')
    .delete()
    .eq('room_id', roomId)
    .eq('user_id', userId);
  if (error) throw error;
}

// グループを完全削除（先にメッセージ・メンバーを削除）
export async function deleteGroupRoomApi(roomId) {
  await supabase.from('chat_messages').delete().eq('room_id', roomId);
  await supabase.from('chat_room_members').delete().eq('room_id', roomId);
  const { error } = await supabase
    .from('chat_rooms')
    .delete()
    .eq('id', roomId);
  if (error) throw error;
}

export async function searchRoomMessagesApi(roomId, keyword) {
  const { data, error } = await supabase
    .from('chat_messages')
    .select('id, user_id, body, created_at')
    .eq('room_id', roomId)
    .ilike('body', `%${keyword}%`)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw error;
  const list = data || [];
  await fetchProfiles(list.map(m => m.user_id));
  return list;
}

// 指定したメッセージ以降を既読にしたメンバーIDを取得
export async function fetchReadByForMessage(roomId, messageCreatedAt) {
  const { data, error } = await supabase
    .from('chat_room_members')
    .select('user_id, last_read_at')
    .eq('room_id', roomId)
    .gte('last_read_at', messageCreatedAt);

  if (error) {
    console.warn('既読情報の取得に失敗:', error);
    return [];
  }
  return data || [];
}

// 指定した親メッセージのスレッド返信一覧を取得
export async function fetchThreadMessagesApi(threadRootId) {
  const { data, error } = await supabase
    .from('chat_messages')
    .select('id, room_id, user_id, body, created_at, updated_at, reply_to_id, is_pinned, thread_root_id')
    .eq('thread_root_id', threadRootId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  const list = data || [];
  await fetchProfiles(list.map(m => m.user_id));
  return list;
}

// ホーム画面用：全ルームのスレッド一覧を取得
export async function fetchAllThreadsApi(roomIds) {
  if (!roomIds || roomIds.length === 0) return [];

  // 1. スレッド返信のあるメッセージを取得（新しい順）
  const { data: replies, error } = await supabase
    .from('chat_messages')
    .select('id, room_id, user_id, body, created_at, thread_root_id')
    .in('room_id', roomIds)
    .not('thread_root_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error || !replies || replies.length === 0) return [];

  // 2. thread_root_id ごとに集計
  const threadMap = new Map();
  replies.forEach((r) => {
    const existing = threadMap.get(r.thread_root_id);
    if (!existing) {
      threadMap.set(r.thread_root_id, {
        rootId: r.thread_root_id,
        roomId: r.room_id,
        replyCount: 1,
        lastReply: r,
        sortTime: r.created_at,
      });
    } else {
      existing.replyCount += 1;
    }
  });

  // 3. 親メッセージを取得
  const rootIds = [...threadMap.keys()];
  const { data: roots } = await supabase
    .from('chat_messages')
    .select('id, room_id, user_id, body, created_at, updated_at, reply_to_id, is_pinned, thread_root_id')
    .in('id', rootIds);

  const rootMap = new Map((roots || []).map(m => [m.id, m]));

  // 4. プロフィールを補完
  const uids = [
    ...replies.map(r => r.user_id),
    ...(roots || []).map(m => m.user_id),
  ];
  await fetchProfiles(uids);

  // 5. 整形して新しい順に返す
  return [...threadMap.values()]
    .map(t => ({ ...t, rootMsg: rootMap.get(t.rootId) || null }))
    .filter(t => t.rootMsg)
    .sort((a, b) => new Date(b.sortTime) - new Date(a.sortTime));
}
