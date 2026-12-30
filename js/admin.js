import { state } from './admin/state.js';
import { escapeHtml } from './admin/utils.js';
import { bindFeedbackEvents, updateFeedbackKpis, renderFeedbackList } from './admin/feedback.js';
import { bindUsersEvents, renderUsersManager } from './admin/users.js';
import { bindFeaturedEvents, loadPublicDecksForFeatured } from './admin/featured.js';
import { loadServiceAnalytics } from './admin/analytics.js';
import { bindAdminChatEvents, loadAdminChats } from './admin/chats.js';
import {
  bindNotificationEvents,
  resetAnnouncementForm,
  loadAnnouncements,
  loadAdminNotificationLogs,
  openDirectNotifyForUser
} from './admin/notifications.js';

const CANDIDATE_FILES = ['./auth.js', './supabaseClient.js', './config.js', './state.js', './utils.js'];

async function resolveSupabase() {
  if (window.supabaseClient) return window.supabaseClient;
  for (const path of CANDIDATE_FILES) {
    try {
      const mod = await import(path);
      const client = mod.supabase || mod.supabaseClient || mod.default;
      if (client && typeof client.from === 'function') {
        window.supabaseClient = client;
        return client;
      }
    } catch (_) {}
  }
  throw new Error('Supabaseクライアントの読み込みに失敗しました');
}

async function initAdminConsole() {
  const guardMsg = document.getElementById('admin-guard-msg');
  try {
    state.supabase = await resolveSupabase();
    const { data: authData } = await state.supabase.auth.getUser();
    const user = authData?.user;
    if (!user) {
      guardMsg.textContent = 'ログインが必要です。トップページへ移動します...';
      setTimeout(() => { window.location.href = './index.html'; }, 1200);
      return;
    }
    state.currentAdminUserId = user.id;

    const { data: profile, error } = await state.supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    if (error || !profile?.is_admin) {
      guardMsg.textContent = 'アクセス権限がありません。トップページへ戻ります...';
      setTimeout(() => { window.location.href = './index.html'; }, 1200);
      return;
    }

    document.getElementById('admin-guard-screen').classList.add('hidden');
    document.getElementById('admin-app').classList.remove('hidden');

    bindEvents();
    resetAnnouncementForm();
    await refreshEverything();
  } catch (err) {
    console.error(err);
    guardMsg.textContent = 'エラー: ' + err.message;
  }
}

async function loadAllData() {
  const listEl = document.getElementById('admin-feedback-list');
  if (listEl) listEl.innerHTML = `<div class="py-12 text-center text-sm text-slate-400">データを読み込み中...</div>`;
  try {
    const [{ data: fbs, error: fbErr }, { data: votes }, { data: profs }, { data: replies }] = await Promise.all([
      state.supabase.from('feedbacks').select('*').order('created_at', { ascending: false }),
      state.supabase.from('feedback_votes').select('feedback_id'),
      state.supabase.from('profiles').select('*'),
      state.supabase.from('feedback_replies').select('*').order('created_at', { ascending: true })
    ]);
    if (fbErr) throw fbErr;

    state.allFeedbacks = fbs || [];
    state.voteCounts = {};
    (votes || []).forEach((v) => {
      state.voteCounts[v.feedback_id] = (state.voteCounts[v.feedback_id] || 0) + 1;
    });

    // スレッド返信を feedback_id ごとにグループ化
    state.repliesByFeedback = {};
    (replies || []).forEach((r) => {
      if (!state.repliesByFeedback[r.feedback_id]) {
        state.repliesByFeedback[r.feedback_id] = [];
      }
      state.repliesByFeedback[r.feedback_id].push(r);
    });

    state.profilesMap = {};
    state.allProfilesList = profs || [];
    state.totalProfilesCount = state.allProfilesList.length;
    state.allProfilesList.forEach((p) => {
      state.profilesMap[p.id] = p.display_name || p.username || p.name || 'ユーザー';
    });

    updateFeedbackKpis();
    renderFeedbackList();
  } catch (err) {
    if (listEl) {
      listEl.innerHTML = `<div class="p-4 rounded-2xl bg-rose-50 text-rose-700 text-sm">取得エラー: ${escapeHtml(err.message)}</div>`;
    }
  }
}

async function refreshEverything() {
  await loadAllData();
  await Promise.all([
    loadAnnouncements(),
    loadPublicDecksForFeatured({ onAnalyticsReload: loadServiceAnalytics }),
    loadServiceAnalytics(),
    loadAdminNotificationLogs()
  ]);
  renderUsersManager({ onRefresh: refreshEverything, onOpenDirectNotify: openDirectNotifyForUser });
}

function bindEvents() {
  document.getElementById('admin-refresh-btn')?.addEventListener('click', refreshEverything);

  document.querySelectorAll('.admin-main-section-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.adminSection;
      document.querySelectorAll('.admin-main-section-tab').forEach((b) => {
        const active = b.dataset.adminSection === target;
        b.className = active
          ? 'admin-main-section-tab py-2.5 px-3 rounded-xl text-xs font-extrabold bg-slate-900 text-white transition'
          : 'admin-main-section-tab py-2.5 px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition';
      });
      ['feedback', 'announcements', 'featured', 'users', 'analytics', 'chats'].forEach((sec) => {
        document.getElementById(`admin-pane-${sec}`)?.classList.toggle('hidden', sec !== target);
      });
      if (target === 'users') renderUsersManager({ onRefresh: refreshEverything, onOpenDirectNotify: openDirectNotifyForUser });
      if (target === 'announcements') loadAdminNotificationLogs();
      if (target === 'chats') loadAdminChats();
    });
  });

  bindFeedbackEvents();
  bindNotificationEvents();
  bindFeaturedEvents({ onAnalyticsReload: loadServiceAnalytics });
  bindUsersEvents({ onRefresh: refreshEverything, onOpenDirectNotify: openDirectNotifyForUser });
  bindAdminChatEvents();
}

initAdminConsole();
