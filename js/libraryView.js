// js/libraryView.js
import { supabaseClient, escapeHtml } from './config.js';
import { state } from './state.js';
import { fetchDisplayNames } from './auth.js';
import { sortByRecentUsage } from './recentTracker.js';
import { renderLibraryClassesList } from './classes.js';
import { renderLibraryFoldersList } from './folders.js';
import { renderUniversalDeckCard } from './universalCards.js';
import { renderHomeFeaturedSection } from './homeView.js';

export let cachedMyDecks = [];
export let cachedSavedDecks = [];
export let cachedPublicDecks = [];
export let cachedFeaturedDecks = [];
let cachedDeckLogTimes = {};

// ライブラリ内の現在状態
let currentLibraryTab = 'sets';       // 'sets' | 'folders' | 'classes'
let currentSetFilter = 'all';         // 'all' | 'mine' | 'saved' | 'public' | 'featured'
let currentSetSort = 'last_studied';  // 'last_studied' | 'likes' | 'created_or_edited' | 'name'

const PAGE_SIZE = 24;
let visibleSetLimit = PAGE_SIZE;

export function setCachedDeckLogTimes(timesMap) {
  cachedDeckLogTimes = timesMap || {};
}

export function getCachedDeckLogTimes() {
  return cachedDeckLogTimes;
}

export function getCurrentLibraryTab() {
  return currentLibraryTab;
}

export function getCurrentSetFilter() {
  return currentSetFilter;
}

export function setCurrentSetSort(sortMode) {
  currentSetSort = sortMode;
  visibleSetLimit = PAGE_SIZE;
}

/**
 * 作成済み・保存済み・学習履歴のあるセットを重複なしでまとめる
 */
function getAllMyAndStudiedDecks() {
  const map = new Map();
  // 1. 自分が作成したセット
  cachedMyDecks.forEach(d => map.set(d.id, d));
  // 2. 自分が保存したセット
  cachedSavedDecks.forEach(d => {
    if (!map.has(d.id)) map.set(d.id, d);
  });
  // 3. 学習したことがある全体公開・ピックアップセット
  [...cachedPublicDecks, ...cachedFeaturedDecks].forEach(d => {
    if (!map.has(d.id) && cachedDeckLogTimes[d.id]) {
      map.set(d.id, d);
    }
  });
  return [...map.values()];
}

function updateFilterCountBadges() {
  const counts = {
    all: getAllMyAndStudiedDecks().length,
    mine: cachedMyDecks.length,
    saved: cachedSavedDecks.length,
    public: cachedPublicDecks.length,
    featured: cachedFeaturedDecks.length
  };
  document.querySelectorAll('[data-filter-count]').forEach(el => {
    const key = el.dataset.filterCount;
    if (key in counts) {
      el.textContent = String(counts[key]);
    }
    const isActive = key === currentSetFilter;
    el.className = isActive
      ? 'text-[10px] px-1.5 py-0.5 rounded-full bg-white/20 text-white tabular-nums'
      : 'text-[10px] px-1.5 py-0.5 rounded-full bg-slate-200/80 text-slate-600 tabular-nums';
  });
}

function renderDeckCardHtml(deck, options = {}) {
  const { isSaved = false, isPublic = false, badgeLabel = null, isFeatured = false } = options;
  const variant = isFeatured
    ? 'featured'
    : isSaved
      ? 'saved'
      : isPublic
        ? 'public'
        : 'auto';
  return renderUniversalDeckCard(deck, {
    variant,
    isSaved,
    isPublic,
    isFeatured,
    badgeLabel,
    creatorName: state.profileCache[deck.user_id] || '作成者',
    lastStudiedTs: cachedDeckLogTimes[deck.id],
    showCreator: isSaved || isPublic || isFeatured,
    actionLabel: '開く →'
  });
}

function sortDecksList(decks, sortMode) {
  const arr = [...decks];
  if (sortMode === 'likes') {
    return arr.sort((a, b) => Number(b.likes_count || 0) - Number(a.likes_count || 0));
  }
  if (sortMode === 'name') {
    return arr.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ja'));
  }
  if (sortMode === 'created_or_edited') {
    return arr.sort((a, b) => {
      const ta = new Date(a.updated_at || a.created_at || 0).getTime();
      const tb = new Date(b.updated_at || b.created_at || 0).getTime();
      return tb - ta;
    });
  }
  return sortByRecentUsage(arr, 'decks', cachedDeckLogTimes);
}

export function renderLibrarySetsGrid() {
  updateFilterCountBadges();

  const gridEl = document.getElementById('library-sets-grid');
  const moreWrap = document.getElementById('library-sets-more-wrap');
  const moreBtn = document.getElementById('library-sets-more-btn');
  if (!gridEl) return;

  const keyword = (document.getElementById('library-search-input')?.value || '').trim().toLowerCase();
  let sourceList = [];
  let emptyText = '';
  let renderOpts = {};

  if (currentSetFilter === 'all') {
    sourceList = getAllMyAndStudiedDecks();
    emptyText = keyword
      ? '検索条件に一致するセットが見つかりません。'
      : 'まだセットがありません。「＋ 作成」から作るか、「全体公開」から学習・保存してみましょう。';
    renderOpts = { autoDetectVariant: true };
  } else if (currentSetFilter === 'mine') {
    sourceList = cachedMyDecks;
    emptyText = keyword
      ? '検索条件に一致するマイセットが見つかりません。'
      : 'まだ作成したセットがありません。右上の「＋ 作成」から作成しましょう。';
    renderOpts = {};
  } else if (currentSetFilter === 'saved') {
    sourceList = cachedSavedDecks;
    emptyText = keyword
      ? '検索条件に一致する保存済みセットがありません。'
      : 'まだ保存したセットはありません。「全体公開」から気に入ったセットを保存できます。';
    renderOpts = { isSaved: true };
  } else if (currentSetFilter === 'featured') {
    sourceList = [...cachedFeaturedDecks];
    emptyText = keyword
      ? '検索条件に一致する運営ピックアップセットがありません。'
      : '現在、運営ピックアップのセットはありません。';
    renderOpts = { isPublic: true, isFeatured: true, badgeLabel: '🌟 運営ピックアップ' };
  } else {
    sourceList = [...cachedPublicDecks];
    emptyText = keyword
      ? '検索条件に一致する全体公開セットがありません。'
      : '現在公開されているセットはありません。';
    renderOpts = { isPublic: true };
  }

  const filtered = keyword
    ? sourceList.filter(d =>
        (d.title || '').toLowerCase().includes(keyword) ||
        (d.textbook_name || '').toLowerCase().includes(keyword) ||
        (state.profileCache[d.user_id] || '').toLowerCase().includes(keyword)
      )
    : sourceList;

  const sorted = sortDecksList(filtered, currentSetSort);

  if (currentSetFilter === 'featured') {
    sorted.sort((a, b) => (b.featured_order || 0) - (a.featured_order || 0));
  }

  if (sorted.length === 0) {
    gridEl.innerHTML = `<p class="col-span-full text-slate-500 text-sm bg-white p-6 rounded-2xl border border-slate-200/80 text-center">${emptyText}</p>`;
    if (moreWrap) moreWrap.classList.add('hidden');
    return;
  }

  const visibleItems = sorted.slice(0, visibleSetLimit);
  const myIdSet = new Set(cachedMyDecks.map(d => d.id));
  const savedIdSet = new Set(cachedSavedDecks.map(d => d.id));

  gridEl.innerHTML = visibleItems.map(d => {
    if (renderOpts.autoDetectVariant) {
      const isMine = myIdSet.has(d.id) || (state.currentUser && d.user_id === state.currentUser.id);
      const isSaved = !isMine && savedIdSet.has(d.id);
      const isPublic = !isMine && !isSaved;
      return renderDeckCardHtml(d, { isSaved, isPublic });
    }
    return renderDeckCardHtml(d, renderOpts);
  }).join('');

  if (moreWrap && moreBtn) {
    const remain = sorted.length - visibleItems.length;
    if (remain > 0) {
      moreWrap.classList.remove('hidden');
      moreBtn.textContent = `もっと見る（残り ${remain} 件）`;
      moreBtn.onclick = () => {
        visibleSetLimit += PAGE_SIZE;
        renderLibrarySetsGrid();
      };
    } else {
      moreWrap.classList.add('hidden');
    }
  }
}

export function switchLibraryTab(tabName = 'sets', setFilterOverride = null) {
  const validTabs = ['sets', 'folders', 'classes'];
  currentLibraryTab = validTabs.includes(tabName) ? tabName : 'sets';
  document.querySelectorAll('.lib-main-tab').forEach(btn => {
    const active = btn.dataset.libTab === currentLibraryTab;
    btn.className = active
      ? 'lib-main-tab py-2 px-3 rounded-lg text-xs md:text-sm font-extrabold bg-white text-slate-900 shadow-2xs transition'
      : 'lib-main-tab py-2 px-3 rounded-lg text-xs md:text-sm font-bold text-slate-500 hover:text-slate-900 transition';
  });
  document.querySelectorAll('.lib-pane').forEach(pane => {
    pane.classList.toggle('hidden', pane.id !== `lib-pane-${currentLibraryTab}`);
  });
  if (setFilterOverride && ['all', 'mine', 'saved', 'public', 'featured'].includes(setFilterOverride)) {
    setLibrarySetFilter(setFilterOverride);
  } else if (currentLibraryTab === 'sets') {
    renderLibrarySetsGrid();
  } else if (currentLibraryTab === 'folders') {
    renderLibraryFoldersList();
  } else if (currentLibraryTab === 'classes') {
    renderLibraryClassesList();
  }
}

export function setLibrarySetFilter(filterMode) {
  currentSetFilter = filterMode;
  visibleSetLimit = PAGE_SIZE;
  document.querySelectorAll('.lib-set-filter-btn').forEach(btn => {
    const mode = btn.dataset.setFilter;
    const active = mode === currentSetFilter;
    if (active) {
      const colorCls = mode === 'all'
        ? 'bg-slate-800 text-white shadow-2xs'
        : mode === 'saved'
          ? 'bg-amber-500 text-white shadow-2xs'
          : mode === 'public'
            ? 'bg-emerald-600 text-white shadow-2xs'
            : mode === 'featured'
              ? 'bg-rose-500 text-white shadow-2xs'
              : 'bg-indigo-600 text-white shadow-2xs';
      btn.className = `lib-set-filter-btn px-3 py-1.5 rounded-lg text-xs font-extrabold ${colorCls} transition inline-flex items-center gap-1.5`;
    } else {
      btn.className = 'lib-set-filter-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition inline-flex items-center gap-1.5';
    }
  });
  renderLibrarySetsGrid();
}

export async function loadDecks() {
  if (!state.currentUser) return;
  const { data: decks, error } = await supabaseClient
    .from('decks')
    .select('*')
    .eq('user_id', state.currentUser.id)
    .order('created_at', { ascending: false });
  if (error) {
    const gridEl = document.getElementById('library-sets-grid');
    if (gridEl && (currentSetFilter === 'mine' || currentSetFilter === 'all')) {
      gridEl.innerHTML = `<p class="text-rose-500 text-sm">読み込みエラー: ${escapeHtml(error.message)}</p>`;
    }
    return;
  }
  cachedMyDecks = decks || [];
  updateFilterCountBadges();
  if (currentLibraryTab === 'sets' && (currentSetFilter === 'mine' || currentSetFilter === 'all')) {
    renderLibrarySetsGrid();
  }
}

export async function loadSavedDecks() {
  if (!state.currentUser) return;
  const { data: rows, error } = await supabaseClient
    .from('saved_decks')
    .select('deck_id, decks(*)')
    .eq('user_id', state.currentUser.id);
  if (error) return;
  cachedSavedDecks = (rows || []).map(r => r.decks).filter(Boolean);
  await fetchDisplayNames(cachedSavedDecks.map(d => d.user_id));
  updateFilterCountBadges();
  if (currentLibraryTab === 'sets' && (currentSetFilter === 'saved' || currentSetFilter === 'all')) {
    renderLibrarySetsGrid();
  }
}

export async function loadPublicDecks() {
  if (!state.currentUser) return;
  const [{ data: decks, error }, { data: featuredRows }] = await Promise.all([
    supabaseClient
      .from('decks')
      .select('*')
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(500),
    supabaseClient
      .from('decks')
      .select('*')
      .eq('visibility', 'public')
      .eq('is_featured', true)
      .order('featured_order', { ascending: false })
      .order('created_at', { ascending: false })
  ]);
  if (!error) {
    cachedPublicDecks = decks || [];
  }
  cachedFeaturedDecks = featuredRows || [];
  const creatorIds = [
    ...cachedPublicDecks.map(d => d.user_id),
    ...cachedFeaturedDecks.map(d => d.user_id)
  ];
  await fetchDisplayNames(creatorIds);
  renderHomeFeaturedSection(cachedFeaturedDecks);
  updateFilterCountBadges();
  if (currentLibraryTab === 'sets' && (currentSetFilter === 'public' || currentSetFilter === 'featured' || currentSetFilter === 'all')) {
    renderLibrarySetsGrid();
  }
}
