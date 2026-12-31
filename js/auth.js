// js/auth.js
import { supabaseClient, escapeHtml } from './config.js';
import { state } from './state.js';
import { getInitialRouteFromUrl, updateUrlParams, showView, switchDashboardSubView } from './router.js';
import { loadDecks, loadSavedDecks, loadPublicDecks, loadLearningStats, renderHomeCompactSummaries } from './dashboard.js';
import { openDeck, openDeckByShareId } from './deckDetail.js';
import { openCreatorPage } from './creator.js';
import { loadMyClasses, openClassPage, joinClassByCode } from './classes.js';
import { loadMyFolders, openFolderPage } from './folders.js';
import { uploadAvatarImage } from './imageUpload.js';
import { AVATAR_EMOJIS, AVATAR_COLORS, getAvatarStyle, evaluateAllBadgesWithDates } from './achievements.js';
import { startNotificationService } from './notifications.js';

const INACTIVE_DAYS_LIMIT = 45;
const PENDING_ROUTE_KEY = 'stay_curious_pending_route';
const PENDING_SIGNUP_NAME_KEY = 'stay_curious_pending_signup_name';
const PENDING_TERMS_AGREED_KEY = 'stay_curious_pending_terms_agreed';
const PROFILE_CACHE_STORAGE_KEY = 'sc_user_profile_cache_v1';

const BANNER_GRADIENTS = {
  indigo: 'from-indigo-500 via-purple-500 to-pink-500',
  emerald: 'from-emerald-500 via-teal-500 to-cyan-500',
  amber: 'from-amber-400 via-orange-500 to-rose-500',
  rose: 'from-rose-500 via-pink-500 to-purple-500',
  sky: 'from-sky-500 via-blue-500 to-indigo-500',
  violet: 'from-violet-600 via-indigo-600 to-blue-500',
  slate: 'from-slate-700 via-slate-800 to-slate-900'
};

let otpFlowState = {
  mode: null, // 'signup' | 'recovery' | 'inactive_login'
  email: '',
  pendingUsername: ''
};
let pendingNewEmailForChange = '';
let isGateChecking = false;

let currentUserProfileData = {
  display_name: 'ユーザー',
  avatar_emoji: '🦉',
  avatar_color: 'indigo',
  avatar_url: '',
  banner_color: 'indigo',
  status_tag: '',
  bio: '',
  goal_title: '',
  goal_date: '',
  study_tags: [],
  external_url: '',
  pinned_badges: [],
  daily_goal: 20,
  terms_agreed_at: null
};

export function getCurrentUserProfileData() {
  return currentUserProfileData;
}

function readCachedProfile(userId) {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.id === userId ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedProfile(userId, prof) {
  try {
    localStorage.setItem(PROFILE_CACHE_STORAGE_KEY, JSON.stringify({ id: userId, ...prof }));
  } catch {}
}

function getLocalDateStr(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function translateAuthError(msg = '') {
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials')) return 'メールアドレスまたはパスワードが正しくありません。';
  if (m.includes('email not confirmed')) return 'メールアドレスの認証が完了していません。届いた8桁コードで認証してください。';
  if (m.includes('user already registered') || m.includes('already been registered')) return 'このメールアドレスはすでに別のアカウントで使用されています。';
  if (m.includes('token has expired') || m.includes('invalid token') || m.includes('otp')) return '認証コードが正しくないか、有効期限が切れています。再送信をお試しください。';
  if (m.includes('rate limit') || m.includes('too many requests') || m.includes('security purposes')) return '短時間にリクエストが集中しています。1分ほど待ってから再度お試しください。';
  if (m.includes('password should be at least')) return 'パスワードは6文字以上で入力してください。';
  if (m.includes('manual linking')) return 'Supabase側で手動アカウントリンク（Allow manual linking）を有効にする必要があります。';
  if (m.includes('single identity')) return '最後のログイン手段のため解除できません。先にパスワードまたは別の連携を設定してください。';
  return msg;
}

function showAuthFeedback(message, type = 'error') {
  const el = document.getElementById('auth-feedback-banner');
  if (!el) return;
  if (!message) {
    el.classList.add('hidden');
    return;
  }
  el.textContent = message;
  el.className = type === 'success'
    ? 'text-xs p-3 rounded-xl mb-4 font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200'
    : 'text-xs p-3 rounded-xl mb-4 font-semibold bg-rose-50 text-rose-800 border border-rose-200';
  el.classList.remove('hidden');
}

function showAccountFeedback(message, type = 'error') {
  const el = document.getElementById('account-feedback-banner');
  if (!el) return;
  if (!message) {
    el.classList.add('hidden');
    return;
  }
  el.textContent = message;
  el.className = type === 'success'
    ? 'text-xs p-3 rounded-xl font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200'
    : 'text-xs p-3 rounded-xl font-semibold bg-rose-50 text-rose-800 border border-rose-200';
  el.classList.remove('hidden');
}

function switchAuthSubView(viewName) {
  showAuthFeedback('');
  const views = ['login', 'signup', 'otp', 'forgot', 'reset-pw'];
  views.forEach(v => {
    document.getElementById(`auth-view-${v}`)?.classList.toggle('hidden', v !== viewName);
  });
  const heading = document.getElementById('auth-heading');
  const sub = document.getElementById('auth-subheading');
  if (!heading || !sub) return;
  if (viewName === 'login') {
    heading.textContent = 'Stay Curious! にログイン';
    sub.textContent = 'すべての学習機能を完全無料で利用できます';
  } else if (viewName === 'signup') {
    heading.textContent = '新規アカウント登録';
    sub.textContent = '登録メールアドレスに8桁の確認コードをお送りします';
  } else if (viewName === 'otp') {
    heading.textContent = 'ワンタイムパスコード認証';
    sub.textContent = 'メールに届いた8桁の数字を入力してください';
  } else if (viewName === 'forgot') {
    heading.textContent = 'パスワードの再設定';
    sub.textContent = '本人確認用の8桁コードをメールで送信します';
  } else if (viewName === 'reset-pw') {
    heading.textContent = '新しいパスワードの設定';
    sub.textContent = '次回から使用するパスワードを入力してください';
  }
}

function capturePendingDeepLinkIfNeeded() {
  const route = getInitialRouteFromUrl();
  if (route.shareId || route.deckId || route.creatorId || route.classId || route.joinCode || route.folderId) {
    try {
      sessionStorage.setItem(PENDING_ROUTE_KEY, JSON.stringify(route));
    } catch {}
    return true;
  }
  try {
    return Boolean(sessionStorage.getItem(PENDING_ROUTE_KEY));
  } catch {
    return false;
  }
}

function consumePendingRoute() {
  try {
    const raw = sessionStorage.getItem(PENDING_ROUTE_KEY);
    if (raw) {
      sessionStorage.removeItem(PENDING_ROUTE_KEY);
      return JSON.parse(raw);
    }
  } catch {}
  return getInitialRouteFromUrl();
}

export async function fetchDisplayNames(userIds) {
  const uniqueMissing = [...new Set(userIds.filter(id => id && !state.profileCache[id]))];
  if (uniqueMissing.length === 0) return;
  const { data } = await supabaseClient
    .from('profiles')
    .select('id, display_name, avatar_emoji')
    .in('id', uniqueMissing);
  (data || []).forEach(p => {
    state.profileCache[p.id] = p.display_name || 'ユーザー';
  });
  uniqueMissing.forEach(id => {
    if (!state.profileCache[id]) state.profileCache[id] = 'ユーザー';
  });
}

function applyHeaderProfileUI(prof) {
  const nameEl = document.getElementById('user-display-name');
  const badgeEl = document.getElementById('header-avatar-badge');
  if (nameEl) nameEl.textContent = prof.display_name || 'ユーザー';
  if (badgeEl) {
    const st = getAvatarStyle(prof.avatar_color);
    if (prof.avatar_url) {
      badgeEl.innerHTML = `<img src="${escapeHtml(prof.avatar_url)}" alt="avatar" class="w-full h-full object-cover">`;
      badgeEl.className = 'w-6 h-6 rounded-lg overflow-hidden shrink-0 border border-slate-200';
    } else {
      badgeEl.textContent = prof.avatar_emoji || '🦉';
      badgeEl.className = `w-6 h-6 rounded-lg ${st.bg} ${st.text} flex items-center justify-center text-sm`;
    }
  }
}

export async function loadCurrentUserProfile(useCacheFirst = false) {
  if (!state.currentUser) return null;
  // キャッシュがあれば即座にUIへ反映して通信待ちをスキップ
  if (useCacheFirst) {
    const cached = readCachedProfile(state.currentUser.id);
    if (cached && cached.terms_agreed_at) {
      currentUserProfileData = { ...currentUserProfileData, ...cached };
      state.profileCache[state.currentUser.id] = currentUserProfileData.display_name;
      applyHeaderProfileUI(currentUserProfileData);
      // 裏側で最新プロフィールを静かに同期
      loadCurrentUserProfile(false).catch(() => {});
      return currentUserProfileData;
    }
  }

  let pendingSignupName = '';
  let pendingTermsAgreed = '';
  try {
    pendingSignupName = sessionStorage.getItem(PENDING_SIGNUP_NAME_KEY) || '';
    if (pendingSignupName) sessionStorage.removeItem(PENDING_SIGNUP_NAME_KEY);
    pendingTermsAgreed = sessionStorage.getItem(PENDING_TERMS_AGREED_KEY) || '';
    if (pendingTermsAgreed) sessionStorage.removeItem(PENDING_TERMS_AGREED_KEY);
  } catch {}

  const metaName = state.currentUser.user_metadata?.full_name || state.currentUser.user_metadata?.display_name || '';
  const metaTermsAgreed = state.currentUser.user_metadata?.terms_agreed_at || '';
  const effectiveTermsAgreed = pendingTermsAgreed || metaTermsAgreed || '';
  const fallbackName = pendingSignupName || metaName || (state.currentUser.email ? state.currentUser.email.split('@')[0] : 'ユーザー');

  const { data } = await supabaseClient
    .from('profiles')
    .select('display_name, avatar_emoji, avatar_color, avatar_url, banner_color, status_tag, bio, goal_title, goal_date, study_tags, external_url, pinned_badges, daily_goal, last_verified_login_at, terms_agreed_at')
    .eq('id', state.currentUser.id)
    .maybeSingle();

  if (data && data.display_name) {
    const resolvedAgreedAt = effectiveTermsAgreed || data.terms_agreed_at || null;
    currentUserProfileData = {
      display_name: pendingSignupName || data.display_name,
      avatar_emoji: data.avatar_emoji || '🦉',
      avatar_color: data.avatar_color || 'indigo',
      avatar_url: data.avatar_url || '',
      banner_color: data.banner_color || data.avatar_color || 'indigo',
      status_tag: data.status_tag || '',
      bio: data.bio || '',
      goal_title: data.goal_title || '',
      goal_date: data.goal_date || '',
      study_tags: Array.isArray(data.study_tags) ? data.study_tags : [],
      external_url: data.external_url || '',
      pinned_badges: Array.isArray(data.pinned_badges) ? data.pinned_badges : [],
      daily_goal: Number(data.daily_goal) > 0 ? Number(data.daily_goal) : 20,
      last_verified_login_at: data.last_verified_login_at || null,
      terms_agreed_at: resolvedAgreedAt
    };
    const updates = {};
    if (pendingSignupName) updates.display_name = pendingSignupName;
    if (effectiveTermsAgreed && !data.terms_agreed_at) updates.terms_agreed_at = effectiveTermsAgreed;
    if (Object.keys(updates).length > 0) {
      supabaseClient.from('profiles').update(updates).eq('id', state.currentUser.id).then(() => {});
    }
  } else {
    const nowIso = new Date().toISOString();
    currentUserProfileData = {
      display_name: fallbackName,
      avatar_emoji: '🦉',
      avatar_color: 'indigo',
      avatar_url: '',
      banner_color: 'indigo',
      status_tag: '',
      bio: '',
      goal_title: '',
      goal_date: null,
      study_tags: [],
      external_url: '',
      pinned_badges: [],
      daily_goal: 20,
      last_verified_login_at: nowIso,
      terms_agreed_at: effectiveTermsAgreed || null
    };
    await supabaseClient.from('profiles').upsert([{
      id: state.currentUser.id,
      ...currentUserProfileData
    }]);
  }

  state.profileCache[state.currentUser.id] = currentUserProfileData.display_name;
  writeCachedProfile(state.currentUser.id, currentUserProfileData);
  applyHeaderProfileUI(currentUserProfileData);
  return currentUserProfileData;
}

function touchVerifiedLoginTimestamp() {
  if (!state.currentUser) return;
  const nowIso = new Date().toISOString();
  currentUserProfileData.last_verified_login_at = nowIso;
  // 画面描画をブロックしないようバックグラウンドで更新
  supabaseClient
    .from('profiles')
    .update({ last_verified_login_at: nowIso })
    .eq('id', state.currentUser.id)
    .then(() => {});
}

export async function handleInitialRouting() {
  const route = consumePendingRoute();
  if (route.joinCode) {
    await joinClassByCode(route.joinCode, true);
  } else if (route.classId) {
    await openClassPage(route.classId, true);
  } else if (route.folderId) {
    await openFolderPage(route.folderId, true);
  } else if (route.shareId) {
    await openDeckByShareId(route.shareId, route.mode);
  } else if (route.deckId) {
    await openDeck(route.deckId, route.mode, true);
  } else if (route.creatorId) {
    await openCreatorPage(route.creatorId, true);
  } else {
    switchDashboardSubView(route.tab || 'home', false);
    showView('dashboard');
    if (window.refreshDashboard) {
      await window.refreshDashboard();
    } else {
      // 全データを直列ではなく完全並列で取得
      const [safeLogs] = await Promise.all([
        loadLearningStats(),
        loadDecks(),
        loadMyFolders(),
        loadMyClasses(),
        loadSavedDecks(),
        loadPublicDecks()
      ]);
      await renderHomeCompactSummaries(safeLogs);
    }
  }
  // お知らせチェックは画面描画を待たせず裏で実行
  checkAndShowSystemAnnouncement().catch(() => {});
}

async function refreshAccountSecurityUI() {
  if (!state.currentUser) return;
  showAccountFeedback('');
  const emailEl = document.getElementById('account-current-email');
  if (emailEl) emailEl.textContent = state.currentUser.email || '未設定';
  document.getElementById('account-new-email').value = '';
  document.getElementById('email-change-otp-box')?.classList.add('hidden');
  document.getElementById('account-new-pw1').value = '';
  document.getElementById('account-new-pw2').value = '';
  document.getElementById('delete-account-confirm-input').value = '';
  pendingNewEmailForChange = '';

  const statusText = document.getElementById('google-link-status-text');
  const toggleBtn = document.getElementById('toggle-google-link-btn');
  if (!statusText || !toggleBtn) return;

  const { data } = await supabaseClient.auth.getUserIdentities();
  const identities = data?.identities || state.currentUser.identities || [];
  const googleIdentity = identities.find(id => id.provider === 'google');

  if (googleIdentity) {
    const gEmail = googleIdentity.identity_data?.email || '';
    statusText.textContent = `✓ 連携済み${gEmail ? `（${gEmail}）` : ''}`;
    statusText.className = 'text-[11px] font-bold text-emerald-700 mt-0.5';
    if (identities.length > 1) {
      toggleBtn.textContent = '連携を解除する';
      toggleBtn.disabled = false;
      toggleBtn.dataset.action = 'unlink';
      toggleBtn.dataset.identityId = googleIdentity.id;
      toggleBtn.className = 'px-3.5 py-2 rounded-xl text-xs font-bold border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition shrink-0';
    } else {
      toggleBtn.textContent = '連携済み';
      toggleBtn.disabled = true;
      toggleBtn.dataset.action = 'none';
      toggleBtn.className = 'px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed shrink-0';
    }
  } else {
    statusText.textContent = '未連携（連携するとGoogleでもワンクリックログインできます）';
    statusText.className = 'text-[11px] text-slate-500 mt-0.5';
    toggleBtn.textContent = 'Googleと連携する';
    toggleBtn.disabled = false;
    toggleBtn.dataset.action = 'link';
    toggleBtn.className = 'px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition shrink-0';
  }
}

export function initAuthEvents() {
  // パスワード表示/非表示トグル
  document.querySelectorAll('.pw-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.togglePw);
      if (!target) return;
      const isHidden = target.type === 'password';
      target.type = isHidden ? 'text' : 'password';
      btn.textContent = isHidden ? '🙈' : '👁️';
    });
  });

  // 画面切り替えボタン
  document.getElementById('goto-signup-btn')?.addEventListener('click', () => switchAuthSubView('signup'));
  document.getElementById('goto-forgot-btn')?.addEventListener('click', () => {
    const loginEmail = document.getElementById('auth-email')?.value.trim();
    if (loginEmail) document.getElementById('forgot-email').value = loginEmail;
    switchAuthSubView('forgot');
  });
  document.querySelectorAll('.back-to-login-btn').forEach(btn => {
    btn.addEventListener('click', () => switchAuthSubView('login'));
  });

  // 1. Googleアカウントでログイン
  document.getElementById('google-login-btn')?.addEventListener('click', async () => {
    capturePendingDeepLinkIfNeeded();
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin + window.location.pathname
      }
    });
    if (error) showAuthFeedback(`Googleログインエラー: ${translateAuthError(error.message)}`);
  });

  // 2. メール＋パスワードでログイン
  document.getElementById('auth-login-form')?.addEventListener('submit', async () => {
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;
    if (!email || !password) return showAuthFeedback('メールアドレスとパスワードを入力してください。');
    capturePendingDeepLinkIfNeeded();
    const btn = document.getElementById('login-btn');
    btn.disabled = true;
    btn.textContent = 'ログイン確認中...';
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    btn.disabled = false;
    btn.textContent = 'ログイン';
    if (error) {
      if (error.message.toLowerCase().includes('email not confirmed')) {
        otpFlowState = { mode: 'signup', email, pendingUsername: '' };
        document.getElementById('otp-target-email').textContent = email;
        document.getElementById('otp-purpose-text').textContent = 'メールアドレスの未認証アカウントです。8桁の確認コードを入力してください。';
        await supabaseClient.auth.resend({ type: 'signup', email });
        switchAuthSubView('otp');
        showAuthFeedback('確認コードを再送信しました。メールをご確認ください。', 'success');
      } else {
        showAuthFeedback(translateAuthError(error.message));
      }
    }
  });

  // 3. 新規登録（ユーザー名・メール・パスワード2回・利用規約同意 → 8桁OTP画面へ）
  document.getElementById('auth-signup-form')?.addEventListener('submit', async () => {
    const username = document.getElementById('signup-username').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const pw1 = document.getElementById('signup-password').value;
    const pw2 = document.getElementById('signup-password-confirm').value;
    const agreed = document.getElementById('signup-agree-terms')?.checked;
    if (!username) return showAuthFeedback('ユーザー名を入力してください。');
    if (!email) return showAuthFeedback('メールアドレスを入力してください。');
    if (pw1.length < 6) return showAuthFeedback('パスワードは6文字以上で入力してください。');
    if (pw1 !== pw2) return showAuthFeedback('確認用パスワードが一致していません。もう一度ご確認ください。');
    if (!agreed) return showAuthFeedback('利用規約およびプライバシーポリシーに同意のうえ、チェックを入れてください。');

    capturePendingDeepLinkIfNeeded();
    const btn = document.getElementById('signup-submit-btn');
    btn.disabled = true;
    btn.textContent = '確認コードを送信中...';

    const agreedAtIso = new Date().toISOString();
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password: pw1,
      options: {
        data: {
          display_name: username,
          terms_agreed_at: agreedAtIso
        }
      }
    });

    btn.disabled = false;
    btn.textContent = '確認コードを送信して登録する';
    if (error) {
      showAuthFeedback(translateAuthError(error.message));
      return;
    }
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      showAuthFeedback('このメールアドレスはすでに登録されています。ログイン画面からログインしてください。');
      return;
    }
    try {
      sessionStorage.setItem(PENDING_SIGNUP_NAME_KEY, username);
      sessionStorage.setItem(PENDING_TERMS_AGREED_KEY, agreedAtIso);
    } catch {}
    otpFlowState = { mode: 'signup', email, pendingUsername: username };
    document.getElementById('otp-target-email').textContent = email;
    document.getElementById('otp-purpose-text').textContent = '新規登録の本人確認：メールに届いた8桁のコードを入力してください。';
    document.getElementById('otp-code-input').value = '';
    switchAuthSubView('otp');
    showAuthFeedback('8桁の確認コードをメールで送信しました！', 'success');
  });

  // 4. パスワード忘れた場合 → 8桁リセットコード送信
  document.getElementById('auth-forgot-form')?.addEventListener('submit', async () => {
    const email = document.getElementById('forgot-email').value.trim();
    if (!email) return showAuthFeedback('メールアドレスを入力してください。');
    const btn = document.getElementById('send-reset-otp-btn');
    btn.disabled = true;
    btn.textContent = '送信中...';
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email);
    btn.disabled = false;
    btn.textContent = '再設定コードを送信する';
    if (error) {
      showAuthFeedback(translateAuthError(error.message));
      return;
    }
    otpFlowState = { mode: 'recovery', email, pendingUsername: '' };
    document.getElementById('otp-target-email').textContent = email;
    document.getElementById('otp-purpose-text').textContent = 'パスワード再設定の本人確認：届いた8桁コードを入力してください。';
    document.getElementById('otp-code-input').value = '';
    switchAuthSubView('otp');
    showAuthFeedback('再設定用の8桁コードを送信しました！', 'success');
  });

  // 5. 8桁ワンタイムパスコード（OTP）の検証
  document.getElementById('auth-otp-form')?.addEventListener('submit', async () => {
    const token = document.getElementById('otp-code-input').value.trim().replace(/\s+/g, '');
    if (token.length < 6 || token.length > 8) return showAuthFeedback('メールに届いた8桁の数字を入力してください。');
    const btn = document.getElementById('verify-otp-btn');
    btn.disabled = true;
    btn.textContent = 'コードを照合中...';
    const verifyType = otpFlowState.mode === 'recovery'
      ? 'recovery'
      : otpFlowState.mode === 'inactive_login'
        ? 'email'
        : 'signup';
    const { error } = await supabaseClient.auth.verifyOtp({
      email: otpFlowState.email,
      token,
      type: verifyType
    });
    btn.disabled = false;
    btn.textContent = '認証して進む';
    if (error) {
      showAuthFeedback(translateAuthError(error.message));
      return;
    }
    if (otpFlowState.mode === 'recovery') {
      switchAuthSubView('reset-pw');
      return;
    }
    otpFlowState.mode = null;
    if (state.currentUser) {
      await loadCurrentUserProfile(false);
      touchVerifiedLoginTimestamp();
      document.getElementById('user-status')?.classList.remove('hidden');
      await handleInitialRouting();
    }
  });

  // OTP再送信＆キャンセル
  document.getElementById('resend-otp-btn')?.addEventListener('click', async () => {
    if (!otpFlowState.email) return;
    let res;
    if (otpFlowState.mode === 'recovery') {
      res = await supabaseClient.auth.resetPasswordForEmail(otpFlowState.email);
    } else if (otpFlowState.mode === 'inactive_login') {
      res = await supabaseClient.auth.signInWithOtp({ email: otpFlowState.email, options: { shouldCreateUser: false } });
    } else {
      res = await supabaseClient.auth.resend({ type: 'signup', email: otpFlowState.email });
    }
    if (res?.error) showAuthFeedback(translateAuthError(res.error.message));
    else showAuthFeedback('新しい8桁コードを再送信しました！', 'success');
  });

  document.getElementById('cancel-otp-btn')?.addEventListener('click', async () => {
    if (otpFlowState.mode === 'inactive_login') {
      await supabaseClient.auth.signOut();
    }
    otpFlowState = { mode: null, email: '', pendingUsername: '' };
    switchAuthSubView('login');
  });

  // 6. パスワード再設定後の新パスワード保存
  document.getElementById('auth-reset-pw-form')?.addEventListener('submit', async () => {
    const pw1 = document.getElementById('reset-new-password').value;
    const pw2 = document.getElementById('reset-new-password-confirm').value;
    if (pw1.length < 6) return showAuthFeedback('パスワードは6文字以上で入力してください。');
    if (pw1 !== pw2) return showAuthFeedback('確認用パスワードが一致していません。');
    const btn = document.getElementById('save-new-password-btn');
    btn.disabled = true;
    btn.textContent = '更新中...';
    const { error } = await supabaseClient.auth.updateUser({ password: pw1 });
    btn.disabled = false;
    btn.textContent = '新しいパスワードを保存してログイン';
    if (error) {
      showAuthFeedback(translateAuthError(error.message));
      return;
    }
    otpFlowState = { mode: null, email: '', pendingUsername: '' };
    await loadCurrentUserProfile(false);
    touchVerifiedLoginTimestamp();
    document.getElementById('user-status')?.classList.remove('hidden');
    await handleInitialRouting();
  });

  // ログアウト
  document.getElementById('logout-btn')?.addEventListener('click', async () => {
    otpFlowState = { mode: null, email: '', pendingUsername: '' };
    try { localStorage.removeItem(PROFILE_CACHE_STORAGE_KEY); } catch {}
    await supabaseClient.auth.signOut();
    updateUrlParams({}, true);
  });

  // 初回利用規約・プライバシーポリシー同意モーダルの制御
  const modalAgreeCheckbox = document.getElementById('modal-agree-terms-checkbox');
  const acceptTermsBtn = document.getElementById('accept-terms-btn');
  modalAgreeCheckbox?.addEventListener('change', () => {
    if (acceptTermsBtn) acceptTermsBtn.disabled = !modalAgreeCheckbox.checked;
  });
  acceptTermsBtn?.addEventListener('click', async () => {
    if (!state.currentUser || !modalAgreeCheckbox?.checked) return;
    acceptTermsBtn.disabled = true;
    acceptTermsBtn.textContent = '保存中...';
    const nowIso = new Date().toISOString();
    const safeDisplayName =
      currentUserProfileData.display_name ||
      state.currentUser.user_metadata?.full_name ||
      state.currentUser.user_metadata?.display_name ||
      (state.currentUser.email ? state.currentUser.email.split('@')[0] : 'ユーザー');
    const { error } = await supabaseClient
      .from('profiles')
      .upsert(
        [{
          id: state.currentUser.id,
          display_name: safeDisplayName,
          terms_agreed_at: nowIso
        }],
        { onConflict: 'id' }
      );
    if (error) {
      console.error('利用規約同意の保存エラー:', error);
      showToast(`同意情報の保存に失敗しました。通信環境をご確認のうえ、もう一度お試しください。\n(${error.message})`, 'error');
      acceptTermsBtn.disabled = false;
      acceptTermsBtn.textContent = '同意してはじめる';
      return;
    }
    currentUserProfileData.display_name = safeDisplayName;
    currentUserProfileData.terms_agreed_at = nowIso;
    writeCachedProfile(state.currentUser.id, currentUserProfileData);
    document.getElementById('terms-consent-modal')?.classList.add('hidden');
    acceptTermsBtn.textContent = '同意してはじめる';
    touchVerifiedLoginTimestamp();
    document.getElementById('user-status')?.classList.remove('hidden');
    await handleInitialRouting();
  });

  document.getElementById('decline-terms-btn')?.addEventListener('click', async () => {
    document.getElementById('terms-consent-modal')?.classList.add('hidden');
    try { localStorage.removeItem(PROFILE_CACHE_STORAGE_KEY); } catch {}
    await supabaseClient.auth.signOut();
  });

  // ヘッダー＆ドロワーの「マイプロフィール」導線
  const goMyProfile = () => {
    if (!state.currentUser) return;
    openCreatorPage(state.currentUser.id);
  };
  document.getElementById('header-my-profile-btn')?.addEventListener('click', goMyProfile);
  document.getElementById('drawer-my-profile-btn')?.addEventListener('click', () => {
    document.getElementById('close-nav-drawer-btn')?.click();
    goMyProfile();
  });

  // ==========================================================================
  // リッチ・プロフィール＆アカウント管理モーダル制御
  // ==========================================================================
  const profModal = document.getElementById('profile-edit-modal');
  let draftEmoji = '🦉';
  let draftColor = 'indigo';
  let draftAvatarUrl = '';
  let draftPinnedBadges = [];

  const switchProfileModalTab = (tabName) => {
    const isProfile = tabName === 'profile';
    document.getElementById('prof-panel-profile')?.classList.toggle('hidden', !isProfile);
    document.getElementById('prof-panel-account')?.classList.toggle('hidden', isProfile);
    document.getElementById('prof-modal-footer')?.classList.toggle('hidden', !isProfile);
    const tabProf = document.getElementById('prof-tab-profile');
    const tabAcc = document.getElementById('prof-tab-account');
    if (tabProf && tabAcc) {
      tabProf.className = isProfile
        ? 'px-4 py-2 text-xs font-extrabold rounded-t-xl border-b-2 border-indigo-600 text-indigo-700 bg-white'
        : 'px-4 py-2 text-xs font-bold rounded-t-xl border-b-2 border-transparent text-slate-500 hover:text-slate-800';
      tabAcc.className = !isProfile
        ? 'px-4 py-2 text-xs font-extrabold rounded-t-xl border-b-2 border-indigo-600 text-indigo-700 bg-white'
        : 'px-4 py-2 text-xs font-bold rounded-t-xl border-b-2 border-transparent text-slate-500 hover:text-slate-800';
    }
    if (!isProfile) refreshAccountSecurityUI();
  };
  document.getElementById('prof-tab-profile')?.addEventListener('click', () => switchProfileModalTab('profile'));
  document.getElementById('prof-tab-account')?.addEventListener('click', () => switchProfileModalTab('account'));

  const updateProfilePreview = () => {
    const nameVal = document.getElementById('prof-input-name')?.value.trim() || 'ユーザー名';
    const tagVal = document.getElementById('prof-input-tag')?.value.trim() || '';
    const bioVal = document.getElementById('prof-input-bio')?.value.trim() || '';
    const st = getAvatarStyle(draftColor);
    const bannerEl = document.getElementById('prof-preview-banner');
    if (bannerEl) {
      const grad = BANNER_GRADIENTS[draftColor] || BANNER_GRADIENTS.indigo;
      bannerEl.className = `h-14 bg-gradient-to-r ${grad}`;
    }
    const avEl = document.getElementById('prof-preview-avatar');
    const removeBtn = document.getElementById('prof-avatar-remove-btn');
    if (avEl) {
      if (draftAvatarUrl) {
        avEl.innerHTML = `<img src="${escapeHtml(draftAvatarUrl)}" alt="preview" class="w-full h-full object-cover">`;
        avEl.className = 'w-14 h-14 rounded-2xl bg-white border-2 border-white flex items-center justify-center shrink-0 shadow-xs overflow-hidden';
        removeBtn?.classList.remove('hidden');
      } else {
        avEl.textContent = draftEmoji;
        avEl.className = `w-14 h-14 rounded-2xl ${st.bg} ${st.text} border-2 border-white flex items-center justify-center text-3xl shrink-0 shadow-xs`;
        removeBtn?.classList.add('hidden');
      }
    }
    const prevNameEl = document.getElementById('prof-preview-name');
    if (prevNameEl) prevNameEl.textContent = nameVal;
    const tagEl = document.getElementById('prof-preview-tag');
    if (tagEl) {
      if (tagVal) {
        tagEl.textContent = tagVal;
        tagEl.classList.remove('hidden');
      } else {
        tagEl.classList.add('hidden');
      }
    }
    const prevBioEl = document.getElementById('prof-preview-bio');
    if (prevBioEl) prevBioEl.textContent = bioVal || '自己紹介文がここに表示されます';
    document.querySelectorAll('.prof-emoji-btn').forEach(btn => {
      const active = btn.dataset.emoji === draftEmoji && !draftAvatarUrl;
      btn.className = `prof-emoji-btn text-xl p-1.5 rounded-xl border transition ${active ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-200' : 'bg-white border-slate-200 hover:bg-slate-50'}`;
    });
    document.querySelectorAll('.prof-color-btn').forEach(btn => {
      const active = btn.dataset.color === draftColor;
      const cObj = getAvatarStyle(btn.dataset.color);
      btn.className = `prof-color-btn px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${active ? `${cObj.bg} ${cObj.text} border-current ring-2 ${cObj.ring}` : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`;
    });
  };

  // アイコン画像アップロード＆削除ハンドラ
  document.getElementById('prof-avatar-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const statusEl = document.getElementById('prof-avatar-upload-status');
    try {
      if (statusEl) {
        statusEl.textContent = '⏳ アイコン画像を最適化してアップロード中...';
        statusEl.className = 'text-[11px] font-semibold text-indigo-600';
        statusEl.classList.remove('hidden');
      }
      const url = await uploadAvatarImage(file);
      draftAvatarUrl = url;
      const urlInput = document.getElementById('prof-input-avatar-url');
      if (urlInput) urlInput.value = url;
      updateProfilePreview();
      if (statusEl) {
        statusEl.textContent = '✓ アイコン画像を設定しました（「保存する」で反映されます）';
        statusEl.className = 'text-[11px] font-semibold text-emerald-600';
      }
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = `❌ アップロード失敗: ${err.message}`;
        statusEl.className = 'text-[11px] font-semibold text-rose-600';
      }
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('prof-avatar-remove-btn')?.addEventListener('click', () => {
    draftAvatarUrl = '';
    const urlInput = document.getElementById('prof-input-avatar-url');
    if (urlInput) urlInput.value = '';
    document.getElementById('prof-avatar-upload-status')?.classList.add('hidden');
    updateProfilePreview();
  });

  // ピン留めバッジピッカーの描画（1,000行上限回避＋全174種バッジ完全判定）
  const renderPinnedBadgePicker = async () => {
    const pickerEl = document.getElementById('prof-pinned-badges-picker');
    if (!pickerEl || !state.currentUser) return;
    const uid = state.currentUser.id;
    // Supabaseの1,000行上限を回避して全学習ログをページネーション取得
    const fetchAllLogs = async () => {
      const pageSize = 1000;
      let allRows = [];
      for (let from = 0; from < 25000; from += pageSize) {
        const { data, error } = await supabaseClient
          .from('learning_logs')
          .select('card_id, is_correct, reviewed_at, response_time_ms, cards(deck_id, decks(title))')
          .eq('user_id', uid)
          .order('reviewed_at', { ascending: true })
          .range(from, from + pageSize - 1);
        if (error || !data || data.length === 0) break;
        allRows = allRows.concat(data);
        if (data.length < pageSize) break;
      }
      return allRows;
    };
    const [
      logsAsc,
      { data: myDecksRows },
      { data: foldersRows },
      { data: ownedClassesRows },
      { data: joinedClassesRows },
      { data: savedDecksRows }
    ] = await Promise.all([
      fetchAllLogs(),
      supabaseClient.from('decks').select('id, visibility, created_at').eq('user_id', uid).order('created_at', { ascending: true }),
      supabaseClient.from('folders').select('id, created_at').eq('user_id', uid).order('created_at', { ascending: true }),
      supabaseClient.from('classes').select('id, created_at').eq('owner_id', uid).order('created_at', { ascending: true }),
      supabaseClient.from('class_members').select('class_id, joined_at, classes(owner_id, created_at)').eq('user_id', uid),
      supabaseClient.from('saved_decks').select('deck_id, created_at').eq('user_id', uid).order('created_at', { ascending: true })
    ]);
    const myDecksList = myDecksRows || [];
    let myCardsAsc = [];
    if (myDecksList.length > 0) {
      const { data: cardsRows } = await supabaseClient
        .from('cards')
        .select('id, created_at')
        .in('deck_id', myDecksList.map(d => d.id))
        .order('created_at', { ascending: true });
      myCardsAsc = cardsRows || [];
    }
    const joinedOtherClasses = (joinedClassesRows || []).filter(r => r.classes?.owner_id !== uid);
    const evaluated = evaluateAllBadgesWithDates({
      userId: uid,
      logsAsc,
      myDecksAsc: myDecksList,
      myCardsAsc,
      foldersAsc: foldersRows || [],
      ownedClassesAsc: ownedClassesRows || [],
      joinedClassesAsc: joinedOtherClasses,
      savedDecksAsc: savedDecksRows || [],
      dailyGoal: Number(currentUserProfileData.daily_goal) || 20
    }).filter(b => b.isUnlocked);
    if (evaluated.length === 0) {
      pickerEl.innerHTML = '<span class="text-xs text-slate-400">まだ獲得したバッジがありません（学習を進めると解放されます）</span>';
      return;
    }
    const redraw = () => {
      pickerEl.innerHTML = evaluated.map(b => {
        const isSelected = draftPinnedBadges.includes(b.id);
        const icon = b.emoji || '🏅';
        const title = b.title || '実績バッジ';
        return `
          <button type="button" data-badge-id="${b.id}" class="prof-pin-badge-btn inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-xl border transition ${
            isSelected
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
          }">
            <span>${icon}</span>
            <span>${escapeHtml(title)}</span>
            ${isSelected ? '<span class="text-[10px] ml-0.5">✓</span>' : ''}
          </button>
        `;
      }).join('');
      pickerEl.querySelectorAll('.prof-pin-badge-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.badgeId;
          if (draftPinnedBadges.includes(id)) {
            draftPinnedBadges = draftPinnedBadges.filter(x => x !== id);
          } else {
            if (draftPinnedBadges.length >= 3) {
              showToast('ピン留めできるバッジは最大3つまでです。', 'warning');
              return;
            }
            draftPinnedBadges.push(id);
          }
          redraw();
        });
      });
    };
    redraw();
  };

  // 絵文字・カラーピッカー初期化
  const emojiPickerEl = document.getElementById('prof-emoji-picker');
  if (emojiPickerEl) {
    emojiPickerEl.innerHTML = AVATAR_EMOJIS.map(em =>
      `<button type="button" data-emoji="${em}" class="prof-emoji-btn text-xl p-1.5 rounded-xl border">${em}</button>`
    ).join('');
    emojiPickerEl.querySelectorAll('.prof-emoji-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        draftEmoji = btn.dataset.emoji;
        updateProfilePreview();
      });
    });
  }

  const colorPickerEl = document.getElementById('prof-color-picker');
  if (colorPickerEl) {
    colorPickerEl.innerHTML = AVATAR_COLORS.map(c =>
      `<button type="button" data-color="${c.id}" class="prof-color-btn"><span class="w-2.5 h-2.5 rounded-full ${c.badge}"></span><span>${c.label}</span></button>`
    ).join('');
    colorPickerEl.querySelectorAll('.prof-color-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        draftColor = btn.dataset.color;
        updateProfilePreview();
      });
    });
  }

  ['prof-input-name', 'prof-input-tag', 'prof-input-bio'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', updateProfilePreview);
  });

  document.querySelectorAll('.prof-goal-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      const goalInput = document.getElementById('prof-input-goal');
      if (goalInput) goalInput.value = btn.dataset.goalPreset;
    });
  });

  const openProfileEditModal = () => {
    if (!state.currentUser) return;
    draftEmoji = currentUserProfileData.avatar_emoji || '🦉';
    draftColor = currentUserProfileData.avatar_color || 'indigo';
    draftAvatarUrl = currentUserProfileData.avatar_url || '';
    draftPinnedBadges = Array.isArray(currentUserProfileData.pinned_badges) ? [...currentUserProfileData.pinned_badges] : [];
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };
    setVal('prof-input-avatar-url', draftAvatarUrl);
    document.getElementById('prof-avatar-upload-status')?.classList.add('hidden');
    setVal('prof-input-name', currentUserProfileData.display_name || '');
    setVal('prof-input-tag', currentUserProfileData.status_tag || '');
    setVal('prof-input-goal-title', currentUserProfileData.goal_title || '');
    setVal('prof-input-goal-date', currentUserProfileData.goal_date || '');
    setVal('prof-input-bio', currentUserProfileData.bio || '');
    setVal('prof-input-study-tags', (currentUserProfileData.study_tags || []).join(', '));
    setVal('prof-input-external-url', currentUserProfileData.external_url || '');
    setVal('prof-input-goal', currentUserProfileData.daily_goal || 20);
    updateProfilePreview();
    renderPinnedBadgePicker();
    switchProfileModalTab('profile');
    profModal?.classList.remove('hidden');
  };

  document.getElementById('edit-profile-btn')?.addEventListener('click', openProfileEditModal);
  document.getElementById('creator-open-edit-btn')?.addEventListener('click', openProfileEditModal);
  document.getElementById('close-profile-modal-btn')?.addEventListener('click', () => profModal?.classList.add('hidden'));
  document.getElementById('cancel-profile-modal-btn')?.addEventListener('click', () => profModal?.classList.add('hidden'));

  document.getElementById('save-profile-modal-btn')?.addEventListener('click', async () => {
    if (!state.currentUser) return;
    const trimmedName = document.getElementById('prof-input-name')?.value.trim() || '';
    if (!trimmedName) return showToast('ユーザー名を入力してください', 'warning');
    const statusTag = document.getElementById('prof-input-tag')?.value.trim() || '';
    const goalTitle = document.getElementById('prof-input-goal-title')?.value.trim() || '';
    const goalDateRaw = document.getElementById('prof-input-goal-date')?.value.trim() || '';
    const bio = document.getElementById('prof-input-bio')?.value.trim() || '';
    const rawTags = document.getElementById('prof-input-study-tags')?.value || '';
    const studyTags = rawTags
      .split(/[,、\s#＃]+/)
      .map(t => t.trim())
      .filter(Boolean)
      .slice(0, 5);
    const externalUrl = document.getElementById('prof-input-external-url')?.value.trim() || '';
    const goalNum = Math.max(1, Math.min(500, parseInt(document.getElementById('prof-input-goal')?.value, 10) || 20));
    const payload = {
      id: state.currentUser.id,
      display_name: trimmedName,
      avatar_emoji: draftEmoji,
      avatar_color: draftColor,
      avatar_url: draftAvatarUrl || '',
      banner_color: draftColor,
      status_tag: statusTag,
      goal_title: goalTitle,
      goal_date: goalDateRaw || null,
      bio,
      study_tags: studyTags,
      external_url: externalUrl,
      pinned_badges: draftPinnedBadges.slice(0, 3),
      daily_goal: goalNum,
      updated_at: new Date().toISOString()
    };
    const { error } = await supabaseClient.from('profiles').upsert([payload]);
    if (error) {
      showToast(`プロフィールの更新に失敗しました: ${error.message}`, 'error');
      return;
    }
    currentUserProfileData = { ...currentUserProfileData, ...payload };
    state.profileCache[state.currentUser.id] = trimmedName;
    writeCachedProfile(state.currentUser.id, currentUserProfileData);
    applyHeaderProfileUI(currentUserProfileData);
    profModal?.classList.add('hidden');
    if (window.refreshDashboard) await window.refreshDashboard();
    const creatorSection = document.getElementById('creator-section');
    if (creatorSection && !creatorSection.classList.contains('hidden')) {
      await openCreatorPage(state.currentUser.id, true);
    }
  });

  // ==========================================================================
  // アカウント・セキュリティタブのイベント
  // ==========================================================================
  document.getElementById('toggle-google-link-btn')?.addEventListener('click', async (e) => {
    const action = e.currentTarget.dataset.action;
    if (action === 'link') {
      const { error } = await supabaseClient.auth.linkIdentity({
        provider: 'google',
        options: { redirectTo: window.location.origin + window.location.pathname }
      });
      if (error) showAccountFeedback(`Google連携エラー: ${translateAuthError(error.message)}`);
    } else if (action === 'unlink') {
      if (!confirm('Googleアカウントとの連携を解除しますか？')) return;
      const { data } = await supabaseClient.auth.getUserIdentities();
      const googleIdentity = data?.identities?.find(id => id.provider === 'google');
      if (!googleIdentity) return;
      const { error } = await supabaseClient.auth.unlinkIdentity(googleIdentity);
      if (error) {
        showAccountFeedback(`連携解除エラー: ${translateAuthError(error.message)}`);
      } else {
        await refreshAccountSecurityUI();
        showAccountFeedback('Googleアカウントの連携を解除しました。', 'success');
      }
    }
  });

  document.getElementById('send-email-change-btn')?.addEventListener('click', async () => {
    const newEmail = document.getElementById('account-new-email').value.trim();
    if (!newEmail) return showAccountFeedback('新しいメールアドレスを入力してください。');
    if (newEmail === state.currentUser?.email) return showAccountFeedback('現在と同じメールアドレスです。');
    const btn = document.getElementById('send-email-change-btn');
    btn.disabled = true;
    btn.textContent = '送信中...';
    const { error } = await supabaseClient.auth.updateUser({ email: newEmail });
    btn.disabled = false;
    btn.textContent = '確認コード送信';
    if (error) {
      showAccountFeedback(translateAuthError(error.message));
      return;
    }
    pendingNewEmailForChange = newEmail;
    document.getElementById('email-change-otp-input').value = '';
    document.getElementById('email-change-otp-box')?.classList.remove('hidden');
    showAccountFeedback(`${newEmail} 宛に確認コードを送信しました。届いた8桁コードを入力してください。`, 'success');
  });

  document.getElementById('verify-email-change-btn')?.addEventListener('click', async () => {
    const token = document.getElementById('email-change-otp-input').value.trim().replace(/\s+/g, '');
    if (!pendingNewEmailForChange || token.length < 6 || token.length > 8) {
      return showAccountFeedback('新しいメールアドレスに届いた8桁コードを入力してください。');
    }
    const btn = document.getElementById('verify-email-change-btn');
    btn.disabled = true;
    btn.textContent = '確認中...';
    const { data, error } = await supabaseClient.auth.verifyOtp({
      email: pendingNewEmailForChange,
      token,
      type: 'email_change'
    });
    btn.disabled = false;
    btn.textContent = '変更確定';
    if (error) {
      showAccountFeedback(translateAuthError(error.message));
      return;
    }
    if (data?.user) state.currentUser = data.user;
    await refreshAccountSecurityUI();
    showAccountFeedback('メールアドレスの変更が完了しました！', 'success');
  });

  document.getElementById('update-account-pw-btn')?.addEventListener('click', async () => {
    const pw1 = document.getElementById('account-new-pw1').value;
    const pw2 = document.getElementById('account-new-pw2').value;
    if (pw1.length < 6) return showAccountFeedback('新しいパスワードは6文字以上で入力してください。');
    if (pw1 !== pw2) return showAccountFeedback('確認用パスワードが一致していません。');
    const btn = document.getElementById('update-account-pw-btn');
    btn.disabled = true;
    btn.textContent = '更新中...';
    const { error } = await supabaseClient.auth.updateUser({ password: pw1 });
    btn.disabled = false;
    btn.textContent = 'パスワードを更新する';
    if (error) {
      showAccountFeedback(translateAuthError(error.message));
      return;
    }
    document.getElementById('account-new-pw1').value = '';
    document.getElementById('account-new-pw2').value = '';
    showAccountFeedback('パスワードを更新しました！', 'success');
  });

  document.getElementById('delete-account-btn')?.addEventListener('click', async () => {
    const confirmText = document.getElementById('delete-account-confirm-input').value.trim();
    if (confirmText !== '削除する') {
      return showAccountFeedback('確認のため、入力欄に「削除する」と正確に入力してください。');
    }
    const ok = await showConfirm('本当にアカウントとすべての学習データを完全に削除しますか？\nこの操作は取り消せません。', {
      title: 'アカウントの削除',
      okText: '完全に削除',
      danger: true
    });
    if (!ok) return;
    const btn = document.getElementById('delete-account-btn');
    btn.disabled = true;
    btn.textContent = '削除処理中...';
    const { error } = await supabaseClient.rpc('delete_own_account');
    if (error) {
      btn.disabled = false;
      btn.textContent = '完全に削除';
      showAccountFeedback(`削除エラー: ${error.message}`);
      return;
    }
    try { localStorage.removeItem(PROFILE_CACHE_STORAGE_KEY); } catch {}
    await supabaseClient.auth.signOut();
    profModal?.classList.add('hidden');
    updateUrlParams({}, true);
    showToast('アカウントとすべてのデータを完全に削除しました。ご利用ありがとうございました。', 'success');
  });
}

let initializedUserId = null;

async function handleAuthSessionChange(event, session) {
  if (isGateChecking) return;
  const nextUser = session ? session.user : null;
  state.currentUser = nextUser;
  const userStatusEl = document.getElementById('user-status');
  const shareNoticeEl = document.getElementById('share-login-notice');

  if (state.currentUser) {
    if (otpFlowState.mode === 'recovery') {
      userStatusEl?.classList.add('hidden');
      showView('auth');
      switchAuthSubView('reset-pw');
      return;
    }
    // すでに同じユーザーで初期描画が完了している場合（別タブ復帰・トークン自動更新など）は再描画しない
    if (
      initializedUserId === state.currentUser.id &&
      otpFlowState.mode !== 'signup' &&
      otpFlowState.mode !== 'inactive_login'
    ) {
      return;
    }
    isGateChecking = true;
    try {
      // 初回起動時はローカルキャッシュから即座にプロフィールを復元し、DB通信待ちをゼロにする
      const useCache = event === 'INITIAL_SESSION' && otpFlowState.mode !== 'signup';
      const prof = await loadCurrentUserProfile(useCache);
      // 利用規約・プライバシーポリシー未同意の場合は同意モーダルを表示
      if (!prof?.terms_agreed_at) {
        const cb = document.getElementById('modal-agree-terms-checkbox');
        const btn = document.getElementById('accept-terms-btn');
        if (cb) cb.checked = false;
        if (btn) btn.disabled = true;
        document.getElementById('terms-consent-modal')?.classList.remove('hidden');
        return;
      }
      // 45日以上ログインがなかった場合は追加で8桁OTP本人確認を要求
      if (event === 'SIGNED_IN' && prof?.last_verified_login_at && otpFlowState.mode !== 'signup') {
        const lastMs = new Date(prof.last_verified_login_at).getTime();
        const diffDays = (Date.now() - lastMs) / (1000 * 60 * 60 * 24);
        if (!Number.isNaN(diffDays) && diffDays >= INACTIVE_DAYS_LIMIT && state.currentUser.email) {
          otpFlowState = { mode: 'inactive_login', email: state.currentUser.email, pendingUsername: '' };
          userStatusEl?.classList.add('hidden');
          showView('auth');
          document.getElementById('otp-target-email').textContent = state.currentUser.email;
          document.getElementById('otp-purpose-text').textContent = `お久しぶりです（${Math.floor(diffDays)}日ぶりのログイン）！セキュリティ保護のため、登録メール宛に8桁の確認コードを送信しました。`;
          document.getElementById('otp-code-input').value = '';
          switchAuthSubView('otp');
          const { error: otpErr } = await supabaseClient.auth.signInWithOtp({
            email: state.currentUser.email,
            options: { shouldCreateUser: false }
          });
          if (otpErr) {
            showAuthFeedback(`確認コード送信エラー: ${translateAuthError(otpErr.message)}`);
          } else {
            showAuthFeedback('8桁の確認コードを送信しました。メールをご確認ください。', 'success');
          }
          return;
        }
      }
      touchVerifiedLoginTimestamp();
      userStatusEl?.classList.remove('hidden');
      initializedUserId = state.currentUser.id;
      startNotificationService();
      await handleInitialRouting();
      // モバイルブラウザ等でリロード復帰した直後の場合は元のスクロール位置を復元
      const { restoreExternalReturnScrollIfAny } = await import('./router.js');
      restoreExternalReturnScrollIfAny();
    } finally {
      isGateChecking = false;
    }
  } else {
    initializedUserId = null;
    try { localStorage.removeItem(PROFILE_CACHE_STORAGE_KEY); } catch {}
    userStatusEl?.classList.add('hidden');
    showView('auth');
    if (!otpFlowState.mode) {
      switchAuthSubView('login');
    }
    const hasPending = capturePendingDeepLinkIfNeeded();
    if (hasPending) {
      shareNoticeEl?.classList.remove('hidden');
    } else {
      shareNoticeEl?.classList.add('hidden');
    }
  }
}

function readFastLocalSession() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed?.user?.id && parsed?.access_token) {
          return parsed;
        }
      }
    }
  } catch {}
  return null;
}

export function initAuthSession() {
  // 1. Supabaseの内部ロックや通信を待たず、0msでローカルセッションから起動
  const fastSession = readFastLocalSession();
  if (fastSession) {
    handleAuthSessionChange('INITIAL_SESSION', fastSession);
  }
  // 2. 裏側でセッション整合性を確認
  supabaseClient.auth.getSession().then(({ data }) => {
    if (!fastSession || !data?.session) {
      handleAuthSessionChange('INITIAL_SESSION', data?.session || null);
    } else {
      state.currentUser = data.session.user;
    }
  });
  // 3. ログイン・ログアウト・トークン更新の監視
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return;
    handleAuthSessionChange(event, session);
  });
}

// ==========================================================================
// 📢 Admin配信・フルスクリーンお知らせの表示＆既読管理
// ==========================================================================
const READ_ANNOUNCEMENTS_KEY = 'sc_read_announcements_v1';

function getReadAnnouncementTokens() {
  try {
    return JSON.parse(localStorage.getItem(READ_ANNOUNCEMENTS_KEY) || '[]');
  } catch {
    return [];
  }
}

function markAnnouncementAsRead(token) {
  try {
    const list = getReadAnnouncementTokens();
    if (!list.includes(token)) {
      list.push(token);
      localStorage.setItem(READ_ANNOUNCEMENTS_KEY, JSON.stringify(list));
    }
  } catch {}
}

export async function checkAndShowSystemAnnouncement() {
  const modal = document.getElementById('system-announcement-modal');
  const bodyEl = document.getElementById('system-announcement-body');
  const closeBtn = document.getElementById('close-system-announcement-btn');
  if (!modal || !bodyEl || !closeBtn) return;

  const nowIso = new Date().toISOString();
  const { data, error } = await supabaseClient
    .from('system_announcements')
    .select('*')
    .eq('is_active', true)
    .lte('starts_at', nowIso)
    .or(`ends_at.is.null,ends_at.gte.${nowIso}`)
    .order('created_at', { ascending: false });

  if (error || !data || data.length === 0) return;

  const readTokens = getReadAnnouncementTokens();
  const unread = data.find((ann) => {
    const token = `${ann.id}:v${ann.reset_version || 1}`;
    return !readTokens.includes(token);
  });
  if (!unread) return;

  const cleanHtml = window.DOMPurify
    ? window.DOMPurify.sanitize(unread.html_content || '', {
        ALLOWED_TAGS: ['div', 'span', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'img', 'hr'],
        ALLOWED_ATTR: ['class', 'href', 'target', 'rel', 'src', 'alt', 'style']
      })
    : unread.html_content || '';

  bodyEl.innerHTML = cleanHtml;
  modal.classList.remove('hidden');

  const currentToken = `${unread.id}:v${unread.reset_version || 1}`;
  closeBtn.onclick = () => {
    markAnnouncementAsRead(currentToken);
    modal.classList.add('hidden');
  };
}
