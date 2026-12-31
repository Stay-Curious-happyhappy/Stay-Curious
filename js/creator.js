/**
 * js/creator.js
 * Stay Curious! クリエイター（他ユーザー）プロフィール・獲得バッジ・セット/フォルダ/クラス一覧
 */
import { supabaseClient, escapeHtml } from './config.js';
import { state } from './state.js';
import { updateUrlParams, showView, switchDashboardSubView, captureReturnContext, applyReturnButtonLabel } from './router.js';
import { getAvatarStyle, evaluateAllBadgesWithDates, renderBadgeMedalSvg } from './achievements.js';
import { showToast } from './ui.js';

const BANNER_GRADIENTS = {
  indigo: 'from-indigo-500 via-purple-500 to-pink-500',
  emerald: 'from-emerald-500 via-teal-500 to-cyan-500',
  amber: 'from-amber-400 via-orange-500 to-rose-500',
  rose: 'from-rose-500 via-pink-500 to-purple-500',
  sky: 'from-sky-500 via-blue-500 to-indigo-500',
  violet: 'from-violet-600 via-indigo-600 to-blue-500',
  slate: 'from-slate-700 via-slate-800 to-slate-900'
};

// タブ表示用のローカル状態
let activeCreatorTab = 'decks'; // 'decks' | 'folders' | 'classes'
let creatorItemsCache = {
  isMe: false,
  decks: [],
  folders: [],
  classes: []
};

// SVG内のID衝突（線の太り・表示崩れ）を防ぐスコープ付与ヘルパー
let creatorSvgSeq = 0;
function scopeCreatorSvgIds(html) {
  const prefix = `csv_${++creatorSvgSeq}_`;
  return String(html || '')
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/\burl\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`);
}

// 獲得バッジ一覧の展開状態
let isCreatorBadgesExpanded = false;
window.toggleCreatorBadgesExpand = function(totalCount) {
  const previewEl = document.getElementById('creator-badges-preview');
  const fullEl = document.getElementById('creator-badges-full');
  const btnEl = document.getElementById('creator-badges-toggle-btn');
  if (!previewEl || !fullEl || !btnEl) return;
  isCreatorBadgesExpanded = !isCreatorBadgesExpanded;
  if (isCreatorBadgesExpanded) {
    previewEl.classList.add('hidden');
    fullEl.classList.remove('hidden');
    btnEl.textContent = '折りたたむ ▲';
  } else {
    previewEl.classList.remove('hidden');
    fullEl.classList.add('hidden');
    btnEl.textContent = `すべて見る（全${totalCount}個） ▼`;
  }
};

function renderCompactCreatorBadgeCard(b) {
  const svgHtml = scopeCreatorSvgIds(
    renderBadgeMedalSvg({
      id: b.id,
      symbolKey: b.symbolKey,
      rank: b.rank,
      numberText: b.numberText,
      isUnlocked: true,
      sizeClass: 'w-14 h-14'
    })
  );
  return `
    <button type="button"
      onclick="window.openBadgeDetailModal && window.openBadgeDetailModal('${escapeHtml(b.id)}')"
      class="p-2 rounded-xl border border-indigo-200/80 bg-indigo-50/30 hover:bg-indigo-50/70 flex flex-col items-center text-center gap-1 hover:shadow-sm transition cursor-pointer">
      ${svgHtml}
      <p class="text-[10px] font-bold text-slate-800 leading-tight line-clamp-2 w-full">${escapeHtml(b.title)}</p>
    </button>
  `;
}

// Supabaseの1,000行上限を回避して学習ログを全件取得
async function fetchAllLearningLogsForCreator(userId) {
  const pageSize = 1000;
  let allRows = [];
  for (let from = 0; from < 25000; from += pageSize) {
    const { data, error } = await supabaseClient
      .from('learning_logs')
      .select('card_id, is_correct, reviewed_at, response_time_ms, cards(deck_id, decks(title))')
      .eq('user_id', userId)
      .order('reviewed_at', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !data || data.length === 0) break;
    allRows = allRows.concat(data);
    if (data.length < pageSize) break;
  }
  return allRows;
}

// セット／フォルダ／クラスの切り替えタブバーを #creator-decks-list の上に配置
function ensureCreatorTabsBar(listEl) {
  if (!listEl || !listEl.parentElement) return null;
  let tabsBar = document.getElementById('creator-content-tabs');
  if (!tabsBar) {
    tabsBar = document.createElement('div');
    tabsBar.id = 'creator-content-tabs';
    tabsBar.className = 'flex items-center gap-2 mb-4 p-1 bg-slate-100 rounded-2xl w-fit max-w-full overflow-x-auto';
    listEl.parentElement.insertBefore(tabsBar, listEl);
  }
  const { decks, folders, classes } = creatorItemsCache;
  const tabs = [
    { id: 'decks',   label: '📚 セット',   count: decks.length },
    { id: 'folders', label: '📁 フォルダ', count: folders.length },
    { id: 'classes', label: '🏫 クラス',   count: classes.length }
  ];
  tabsBar.innerHTML = tabs.map(t => {
    const isActive = activeCreatorTab === t.id;
    return `
      <button type="button"
        onclick="window.switchCreatorTab('${t.id}')"
        class="px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition flex items-center gap-1.5 ${
          isActive
            ? 'bg-white text-indigo-700 shadow-sm'
            : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
        }">
        <span>${t.label}</span>
        <span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
          isActive ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200/80 text-slate-600'
        }">${t.count}</span>
      </button>
    `;
  }).join('');
  return tabsBar;
}

function renderActiveCreatorTabList() {
  const listEl = document.getElementById('creator-decks-list');
  const summaryEl = document.getElementById('creator-page-summary');
  if (!listEl) return;

  ensureCreatorTabsBar(listEl);

  const { isMe, decks, folders, classes } = creatorItemsCache;

  // 📚 セット一覧
  if (activeCreatorTab === 'decks') {
    if (decks.length === 0) {
      if (summaryEl) summaryEl.textContent = '単語帳はまだありません';
      listEl.innerHTML = '<p class="col-span-full text-slate-500 text-sm bg-white p-4 rounded-xl border border-slate-200/80">このユーザーの単語帳はまだありません。</p>';
      return;
    }
    if (summaryEl) summaryEl.textContent = `${decks.length}個の単語帳セット`;
    listEl.innerHTML = decks.map(deck => {
      const isPublic = deck.visibility === 'public';
      const isCodeLocked = deck.visibility === 'link';
      const isUnlocked = Boolean(isMe || isPublic || (isCodeLocked && deck.is_unlocked));
      const accentCls = isPublic
        ? 'sc-item-card-public'
        : isCodeLocked
          ? 'sc-item-card-deck border-amber-300/80 bg-amber-50/10'
          : 'sc-item-card-deck opacity-85 bg-slate-50/60';

      const visBadge = isMe
        ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-md ${
            isPublic
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
              : isCodeLocked
                ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
          }">${isPublic ? '🌐 全体公開' : isCodeLocked ? '🔑 コード限定' : '🔒 非公開'}</span>`
        : isPublic
          ? `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80">🌐 全体公開</span>`
          : isCodeLocked
            ? (isUnlocked
                ? `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80">🔓 認証済み</span>`
                : `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80">🔑 コード限定</span>`)
            : `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/80">🔒 非公開</span>`;

      const actionLabel = isUnlocked
        ? '開く →'
        : isCodeLocked
          ? '🔑 コード入力 →'
          : '🔒 閲覧不可';

      return `
        <div onclick="window.handleProfileDeckClick('${deck.id}', '${deck.visibility || 'private'}', ${isMe}, ${isUnlocked})"
          class="sc-item-card ${accentCls} cursor-pointer">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              ${visBadge}
              <span class="text-[11px] font-medium text-slate-400 tabular-nums">作成 ${new Date(deck.created_at).toLocaleDateString('ja-JP')}</span>
            </div>
            <div class="space-y-1">
              <h3 class="sc-card-title text-[15px] font-extrabold line-clamp-1">${escapeHtml(deck.title)}</h3>
              <p class="text-xs text-indigo-600/90 font-semibold line-clamp-1">${deck.textbook_name ? escapeHtml(deck.textbook_name) : '教科書未指定'}</p>
            </div>
          </div>
          <div class="pt-3 border-t border-slate-100 flex items-center justify-between">
            <span class="text-[11px] font-semibold text-slate-400">単語帳セット</span>
            <span class="sc-card-arrow text-xs font-extrabold ${isUnlocked ? 'text-indigo-600' : isCodeLocked ? 'text-amber-600' : 'text-slate-400'}">${actionLabel}</span>
          </div>
        </div>
      `;
    }).join('');
    return;
  }

  // 📁 フォルダ一覧
  if (activeCreatorTab === 'folders') {
    if (folders.length === 0) {
      if (summaryEl) summaryEl.textContent = 'フォルダはまだありません';
      listEl.innerHTML = '<p class="col-span-full text-slate-500 text-sm bg-white p-4 rounded-xl border border-slate-200/80">このユーザーのフォルダはまだありません。</p>';
      return;
    }
    if (summaryEl) summaryEl.textContent = `${folders.length}個のフォルダ`;
    listEl.innerHTML = folders.map(folder => {
      const vis = folder.visibility || 'private';
      const isPublic = vis === 'public';
      const isCodeLocked = vis === 'link';
      const isUnlocked = Boolean(isMe || isPublic || (isCodeLocked && folder.is_unlocked));
      const count = folder.deck_count ?? (folder.folder_decks || []).length ?? 0;

      const visBadge = isMe
        ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-md ${
            isPublic
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
              : isCodeLocked
                ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
          }">${isPublic ? '🌐 全体公開' : isCodeLocked ? '🔑 コード限定' : '🔒 非公開'}</span>`
        : isPublic
          ? `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80">🌐 全体公開</span>`
          : isCodeLocked
            ? (isUnlocked
                ? `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80">🔓 認証済み</span>`
                : `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80">🔑 コード限定</span>`)
            : `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/80">🔒 非公開</span>`;

      const actionLabel = isUnlocked
        ? '開く →'
        : isCodeLocked
          ? '🔑 コード入力 →'
          : '🔒 閲覧不可';

      return `
        <div onclick="window.handleProfileFolderClick('${folder.id}', '${vis}', ${isMe}, ${isUnlocked})"
          class="sc-item-card sc-item-card-folder cursor-pointer ${!isUnlocked && !isCodeLocked ? 'opacity-85 bg-slate-50/60' : ''}">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              ${visBadge}
              <span class="text-[11px] font-bold text-amber-800/80 tabular-nums">${count} セット</span>
            </div>
            <div class="space-y-1">
              <h3 class="sc-card-title text-[15px] font-extrabold truncate">${escapeHtml(folder.title)}</h3>
              <p class="text-xs text-slate-500 line-clamp-1">${folder.description ? escapeHtml(folder.description) : 'セットまとめフォルダ'}</p>
            </div>
          </div>
          <div class="pt-3 border-t border-amber-100/80 flex items-center justify-between">
            <span class="text-[11px] font-semibold text-amber-800/70">📁 フォルダ</span>
            <span class="sc-card-arrow text-xs font-extrabold ${isUnlocked ? 'text-amber-700' : isCodeLocked ? 'text-amber-600' : 'text-slate-400'}">${actionLabel}</span>
          </div>
        </div>
      `;
    }).join('');
    return;
  }

  // 🏫 クラス一覧
  if (classes.length === 0) {
    if (summaryEl) summaryEl.textContent = 'クラスはまだありません';
    listEl.innerHTML = '<p class="col-span-full text-slate-500 text-sm bg-white p-4 rounded-xl border border-slate-200/80">このユーザーが作成したクラスはまだありません。</p>';
    return;
  }
  if (summaryEl) summaryEl.textContent = `${classes.length}個のクラス`;
  listEl.innerHTML = classes.map(cls => {
    const isMember = Boolean(isMe || cls.is_member);
    const memberCount = cls.member_count ?? 1;
    const deckCount = cls.deck_count ?? 0;

    const statusBadge = isMe
      ? `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-teal-600 text-white">👑 管理者</span>`
      : isMember
        ? `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/80">✅ 参加済み</span>`
        : `<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80">🔑 招待コード限定</span>`;

    const actionLabel = isMember ? '入る →' : '🔑 コードで参加 →';

    return `
      <div onclick="window.handleProfileClassClick('${cls.id}', ${isMember})"
        class="sc-item-card sc-item-card-class cursor-pointer">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            ${statusBadge}
            <span class="text-[11px] font-bold text-teal-800/80 tabular-nums">${memberCount}人・${deckCount}セット</span>
          </div>
          <div class="space-y-1">
            <h3 class="sc-card-title text-[15px] font-extrabold truncate">${escapeHtml(cls.name)}</h3>
            <p class="text-xs text-slate-500 line-clamp-1">${cls.description ? escapeHtml(cls.description) : 'クラス共有スペース'}</p>
          </div>
        </div>
        <div class="pt-3 border-t border-teal-100/80 flex items-center justify-between">
          <span class="text-[11px] font-semibold text-teal-800/70">🏫 共有スペース</span>
          <span class="sc-card-arrow text-xs font-extrabold ${isMember ? 'text-teal-700' : 'text-amber-600'}">${actionLabel}</span>
        </div>
      </div>
    `;
  }).join('');
}

export async function openCreatorPage(creatorId, skipPushState = false, isBackNav = false) {
  if (!isBackNav) {
    captureReturnContext({ type: 'creator', id: creatorId });
  }
  applyReturnButtonLabel('creator-back-btn', '← ホームに戻る');
  if (!skipPushState) updateUrlParams({ creator: creatorId });
  showView('creator');
  isCreatorBadgesExpanded = false;
  activeCreatorTab = 'decks';

  const nameEl = document.getElementById('creator-page-name');
  const summaryEl = document.getElementById('creator-page-summary');
  const listEl = document.getElementById('creator-decks-list');
  const bannerEl = document.getElementById('creator-banner-bg');
  const avatarBox = document.getElementById('creator-avatar-box');
  const tagEl = document.getElementById('creator-status-tag');
  const extLinkEl = document.getElementById('creator-external-link');
  const extLinkTextEl = document.getElementById('creator-external-link-text');
  const goalBannerEl = document.getElementById('creator-goal-banner');
  const goalTitleEl = document.getElementById('creator-goal-title-text');
  const goalCountdownEl = document.getElementById('creator-goal-countdown');
  const bioEl = document.getElementById('creator-bio-text');
  const studyTagsBox = document.getElementById('creator-study-tags-box');
  const pinnedBoxEl = document.getElementById('creator-pinned-badges-box');
  const pinnedListEl = document.getElementById('creator-pinned-badges-list');
  const myActionsEl = document.getElementById('creator-my-actions');
  const otherActionsEl = document.getElementById('creator-other-actions'); // ← 追加
  const dmLinkEl = document.getElementById('creator-dm-link');             // ← 追加
  const badgesBoxEl = document.getElementById('creator-badges-box');
  const badgesListEl = document.getElementById('creator-badges-list');

  if (nameEl) nameEl.textContent = '読み込み中...';
  if (summaryEl) summaryEl.textContent = '';
  if (bioEl) bioEl.textContent = '';
  tagEl?.classList.add('hidden');
  extLinkEl?.classList.add('hidden');
  goalBannerEl?.classList.add('hidden');
  studyTagsBox?.classList.add('hidden');
  pinnedBoxEl?.classList.add('hidden');

  if (listEl) listEl.innerHTML = '<p class="text-slate-500 text-sm">読み込み中...</p>';

  const isMe = state.currentUser && creatorId === state.currentUser.id;
  if (myActionsEl) myActionsEl.classList.toggle('hidden', !isMe);
  if (otherActionsEl) {
    // ログイン中 かつ 自分以外のプロフィール のときだけ表示
    const showDmBtn = Boolean(state.currentUser && !isMe);
    otherActionsEl.classList.toggle('hidden', !showDmBtn);
    if (showDmBtn && dmLinkEl) {
      dmLinkEl.href = `chat.html?dm=${encodeURIComponent(creatorId)}`;
    }
  }

  const { data: prof } = await supabaseClient
    .from('profiles')
    .select('display_name, avatar_emoji, avatar_color, avatar_url, banner_color, status_tag, bio, goal_title, goal_date, study_tags, external_url, pinned_badges, daily_goal')
    .eq('id', creatorId)
    .maybeSingle();

  const creatorName = prof?.display_name || state.profileCache[creatorId] || 'ユーザー';
  state.profileCache[creatorId] = creatorName;

  if (nameEl) nameEl.textContent = isMe ? `${creatorName}（あなた）` : creatorName;

  const themeColor = prof?.banner_color || prof?.avatar_color || 'indigo';
  if (bannerEl) {
    const grad = BANNER_GRADIENTS[themeColor] || BANNER_GRADIENTS.indigo;
    bannerEl.className = `h-24 sm:h-28 bg-gradient-to-r ${grad} transition-colors`;
  }

  const st = getAvatarStyle(prof?.avatar_color || 'indigo');
  if (avatarBox) {
    if (prof?.avatar_url) {
      avatarBox.innerHTML = `<img src="${escapeHtml(prof.avatar_url)}" alt="${escapeHtml(creatorName)}" class="w-full h-full object-cover">`;
      avatarBox.className = 'w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-white border-4 border-white shadow-md overflow-hidden shrink-0';
    } else {
      avatarBox.textContent = prof?.avatar_emoji || '🦉';
      avatarBox.className = `w-20 h-20 sm:w-24 sm:h-24 rounded-3xl ${st.bg} ${st.text} border-4 border-white shadow-md flex items-center justify-center text-4xl font-bold shrink-0`;
    }
  }

  if (tagEl) {
    if (prof?.status_tag) {
      tagEl.textContent = prof.status_tag;
      tagEl.classList.remove('hidden');
    } else {
      tagEl.classList.add('hidden');
    }
  }

  if (extLinkEl && extLinkTextEl && prof?.external_url && /^https?:\/\//i.test(prof.external_url)) {
    extLinkEl.href = prof.external_url;
    try {
      extLinkTextEl.textContent = new URL(prof.external_url).hostname.replace(/^www\./, '');
    } catch {
      extLinkTextEl.textContent = 'リンク';
    }
    extLinkEl.classList.remove('hidden');
  }

  if (goalBannerEl && goalTitleEl && (prof?.goal_title || prof?.goal_date)) {
    goalTitleEl.textContent = prof.goal_title || '目標日に向けて学習中！';
    if (goalCountdownEl && prof.goal_date) {
      const target = new Date(`${prof.goal_date}T00:00:00`);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
      if (!Number.isNaN(diffDays)) {
        goalCountdownEl.textContent = diffDays > 0
          ? `目標日まであと ${diffDays} 日`
          : diffDays === 0
            ? '🔥 目標日当日！'
            : `目標日から ${Math.abs(diffDays)} 日経過`;
        goalCountdownEl.classList.remove('hidden');
      }
    } else {
      goalCountdownEl?.classList.add('hidden');
    }
    goalBannerEl.classList.remove('hidden');
  }

  if (bioEl) {
    bioEl.textContent = prof?.bio || (isMe ? '「✎ プロフィールを編集」から自己紹介や目標を設定できます。' : '');
  }

  const studyTags = Array.isArray(prof?.study_tags) ? prof.study_tags : [];
  if (studyTagsBox && studyTags.length > 0) {
    studyTagsBox.innerHTML = studyTags.map(t =>
      `<span class="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">#${escapeHtml(t)}</span>`
    ).join('');
    studyTagsBox.classList.remove('hidden');
  }

  // セット・フォルダ・クラスを一括取得
  let safeDecks = [];
  let safeFolders = [];
  let safeClasses = [];

  if (isMe) {
    const [
      { data: decks, error: deckErr },
      { data: folders },
      { data: classes }
    ] = await Promise.all([
      supabaseClient.from('decks').select('*').eq('user_id', creatorId).order('created_at', { ascending: false }),
      supabaseClient.from('folders').select('*, folder_decks(deck_id)').eq('user_id', creatorId).order('created_at', { ascending: false }),
      supabaseClient.from('classes').select('*, class_members(user_id), class_decks(deck_id)').eq('owner_id', creatorId).order('created_at', { ascending: false })
    ]);
    if (deckErr) {
      if (listEl) listEl.innerHTML = `<p class="text-rose-500 text-sm">読み込みエラー: ${escapeHtml(deckErr.message)}</p>`;
      return;
    }
    safeDecks = decks || [];
    safeFolders = folders || [];
    safeClasses = (classes || []).map(c => ({
      ...c,
      member_count: (c.class_members || []).length || 1,
      deck_count: (c.class_decks || []).length || 0,
      is_member: true
    }));
  } else {
    const [
      { data: decks, error: deckErr },
      { data: folders },
      { data: classes }
    ] = await Promise.all([
      supabaseClient.rpc('get_creator_overview_decks', { p_creator_id: creatorId }),
      supabaseClient.rpc('get_creator_overview_folders', { p_creator_id: creatorId }),
      supabaseClient.rpc('get_creator_overview_classes', { p_creator_id: creatorId })
    ]);
    if (deckErr) {
      if (listEl) listEl.innerHTML = `<p class="text-rose-500 text-sm">読み込みエラー: ${escapeHtml(deckErr.message)}</p>`;
      return;
    }
    safeDecks = decks || [];
    safeFolders = folders || [];
    safeClasses = classes || [];
  }

  creatorItemsCache = {
    isMe,
    decks: safeDecks,
    folders: safeFolders,
    classes: safeClasses
  };

  const deckIds = safeDecks.map(d => d.id);
  let totalCardsCount = 0;
  let totalStarsCount = 0;
  if (deckIds.length > 0) {
    const [{ count: cardCnt }, { count: starCnt }] = await Promise.all([
      supabaseClient.from('cards').select('*', { count: 'exact', head: true }).in('deck_id', deckIds),
      supabaseClient.from('saved_decks').select('*', { count: 'exact', head: true }).in('deck_id', deckIds)
    ]);
    totalCardsCount = cardCnt || 0;
    totalStarsCount = starCnt || 0;
  }

  const publicCount = safeDecks.filter(d => d.visibility === 'public').length;
  const statDecksEl = document.getElementById('creator-stat-decks');
  const statCardsEl = document.getElementById('creator-stat-cards');
  const statStarsEl = document.getElementById('creator-stat-stars');
  if (statDecksEl) statDecksEl.textContent = isMe ? `${safeDecks.length} (公開${publicCount})` : `${safeDecks.length}`;
  if (statCardsEl) statCardsEl.textContent = `${totalCardsCount.toLocaleString()}枚`;
  if (statStarsEl) statStarsEl.textContent = `${totalStarsCount}`;

  // 実績バッジ算出（全174種完全判定）
  let unlockedBadges = [];
  try {
    if (isMe) {
      const [
        logsAsc,
        { data: joinedClassesRows },
        { data: savedDecksRows }
      ] = await Promise.all([
        fetchAllLearningLogsForCreator(creatorId),
        supabaseClient.from('class_members').select('class_id, joined_at, classes(owner_id, created_at)').eq('user_id', creatorId),
        supabaseClient.from('saved_decks').select('deck_id, created_at').eq('user_id', creatorId).order('created_at', { ascending: true })
      ]);
      let myCardsAsc = [];
      if (deckIds.length > 0) {
        const { data: cardsRows } = await supabaseClient
          .from('cards')
          .select('id, created_at')
          .in('deck_id', deckIds)
          .order('created_at', { ascending: true });
        myCardsAsc = cardsRows || [];
      }
      const myDecksAsc = [...safeDecks].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      const joinedOtherClasses = (joinedClassesRows || []).filter(r => r.classes?.owner_id !== creatorId);
      unlockedBadges = evaluateAllBadgesWithDates({
        userId: creatorId,
        logsAsc,
        myDecksAsc,
        myCardsAsc,
        foldersAsc: safeFolders,
        ownedClassesAsc: safeClasses,
        joinedClassesAsc: joinedOtherClasses,
        savedDecksAsc: savedDecksRows || [],
        dailyGoal: Number(prof?.daily_goal) || 20
      }).filter(b => b.isUnlocked);
    } else {
      const myDecksAsc = [...safeDecks].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      unlockedBadges = evaluateAllBadgesWithDates({
        userId: creatorId,
        logsAsc: [],
        myDecksAsc,
        myCardsAsc: [],
        foldersAsc: [],
        ownedClassesAsc: [],
        joinedClassesAsc: [],
        savedDecksAsc: [],
        dailyGoal: 20
      }).filter(b => b.isUnlocked);
    }
  } catch (badgeErr) {
    console.warn('Badge evaluation skipped:', badgeErr);
  }

  // ピン留めお気に入りバッジの表示
  const pinnedIds = Array.isArray(prof?.pinned_badges) ? prof.pinned_badges : [];
  const pinnedObjects = pinnedIds
    .map(id => unlockedBadges.find(b => b.id === id))
    .filter(Boolean);
  if (pinnedBoxEl && pinnedListEl && pinnedObjects.length > 0) {
    pinnedListEl.className = 'flex flex-wrap gap-3';
    pinnedListEl.innerHTML = pinnedObjects.map(b => {
      const svgHtml = scopeCreatorSvgIds(
        renderBadgeMedalSvg({
          id: b.id,
          symbolKey: b.symbolKey,
          rank: b.rank,
          numberText: b.numberText,
          isUnlocked: true,
          sizeClass: 'w-20 h-20 sm:w-24 sm:h-24'
        })
      );
      return `
        <button type="button"
          onclick="window.openBadgeDetailModal && window.openBadgeDetailModal('${escapeHtml(b.id)}')"
          class="inline-flex flex-col items-center gap-1.5 p-3 rounded-2xl border border-amber-200 bg-amber-50/70 hover:bg-amber-50 hover:shadow-md transition cursor-pointer">
          ${svgHtml}
          <span class="text-xs font-extrabold text-slate-800 max-w-[120px] truncate">${escapeHtml(b.title)}</span>
        </button>
      `;
    }).join('');
    pinnedBoxEl.classList.remove('hidden');
  }

  // 獲得バッジ一覧の表示
  if (badgesBoxEl && badgesListEl) {
    const PREVIEW_LIMIT = 10;
    const renderListContent = (items) => {
      if (items.length === 0) {
        return '<p class="text-xs text-slate-400">まだ獲得したバッジはありません（学習レポートから目標を確認できます）</p>';
      }
      const hasMore = items.length > PREVIEW_LIMIT;
      const previewItems = items.slice(0, PREVIEW_LIMIT);
      return `
        <div id="creator-badges-preview" class="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
          ${previewItems.map(renderCompactCreatorBadgeCard).join('')}
        </div>
        ${hasMore ? `
          <div id="creator-badges-full" class="hidden grid grid-cols-3 sm:grid-cols-5 gap-2.5">
            ${items.map(renderCompactCreatorBadgeCard).join('')}
          </div>
          <div class="pt-2.5 text-center">
            <button type="button"
              id="creator-badges-toggle-btn"
              onclick="window.toggleCreatorBadgesExpand(${items.length})"
              class="text-xs font-extrabold px-4 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 text-slate-700 shadow-2xs transition">
              すべて見る（全${items.length}個） ▼
            </button>
          </div>
        ` : ''}
      `;
    };
    badgesListEl.className = 'block';
    if (isMe) {
      badgesBoxEl.classList.remove('hidden');
      badgesListEl.innerHTML = renderListContent(unlockedBadges);
    } else if (unlockedBadges.length > 0) {
      badgesBoxEl.classList.remove('hidden');
      badgesListEl.innerHTML = renderListContent(unlockedBadges);
    } else {
      badgesBoxEl.classList.add('hidden');
    }
  }

  // タブバー＆現在のタブの中身を描画
  renderActiveCreatorTabList();
}

export function initCreatorEvents() {
  window.openCreatorPage = openCreatorPage;

  window.switchCreatorTab = (tabId) => {
    if (!['decks', 'folders', 'classes'].includes(tabId)) return;
    activeCreatorTab = tabId;
    renderActiveCreatorTabList();
  };

  document.getElementById('creator-open-stats-btn')?.addEventListener('click', () => {
    switchDashboardSubView('stats', true);
    showView('dashboard');
    if (window.refreshDashboard) window.refreshDashboard();
  });

  // 📚 セットタップ時
  window.handleProfileDeckClick = async (deckId, visibility, isOwner, isUnlocked = false) => {
    if (isOwner || visibility === 'public' || isUnlocked) {
      window.openDeck(deckId);
      return;
    }
    if (visibility === 'private') {
      showToast('🔒 この単語帳は非公開のため、閲覧権限がありません。','warning');
      return;
    }
    const inputCode = prompt('🔑 この単語帳を開くには、アクセスコード（合言葉・パスワード）を入力してください：');
    if (inputCode === null) return;
    const trimmed = inputCode.trim();
    if (!trimmed) return showToast('コードを入力してください。','warning');

    try {
      const { data: ok, error } = await supabaseClient.rpc('verify_deck_access_code', {
        p_deck_id: deckId,
        p_input_code: trimmed
      });
      if (error) return showToast('アクセスコード検証中にエラーが発生しました: ' + error.message,'error');
      if (!ok) return showToast('❌ アクセスコードが違います。','warning');
      window.openDeck(deckId);
    } catch (err) {
      showToast('エラーが発生しました: ' + (err.message || err),'error');
    }
  };

  // 📁 フォルダタップ時
  window.handleProfileFolderClick = async (folderId, visibility, isOwner, isUnlocked = false) => {
    if (isOwner || visibility === 'public' || isUnlocked) {
      if (window.openFolderPage) window.openFolderPage(folderId);
      return;
    }
    if (visibility === 'private') {
      showToast('🔒 このフォルダは非公開のため、閲覧権限がありません。','warning');
      return;
    }
    const inputCode = prompt('🔑 このフォルダを開くには、アクセスコード（合言葉・パスワード）を入力してください：');
    if (inputCode === null) return;
    const trimmed = inputCode.trim();
    if (!trimmed) return showToast('コードを入力してください。','warning');

    try {
      const { data: ok, error } = await supabaseClient.rpc('verify_folder_access_code', {
        p_folder_id: folderId,
        p_input_code: trimmed
      });
      if (error) return showToast('アクセスコード検証中にエラーが発生しました: ' + error.message,'error');
      if (!ok) return showToast('❌ アクセスコードが違います。','warning');
      if (window.openFolderPage) window.openFolderPage(folderId);
    } catch (err) {
      showToast('エラーが発生しました: ' + (err.message || err),'error');
    }
  };

  // 🏫 クラスタップ時
  window.handleProfileClassClick = async (classId, isMember = false) => {
    if (isMember) {
      if (window.openClassPage) window.openClassPage(classId);
      return;
    }
    const inputCode = prompt('🔑 このクラスに参加するには、招待コードを入力してください：');
    if (inputCode === null) return;
    const trimmed = inputCode.trim();
    if (!trimmed) return showToast('招待コードを入力してください。','warning');

    if (window.joinClassByCode) {
      await window.joinClassByCode(trimmed);
    }
  };
}
