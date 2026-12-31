// js/router.js
import { state } from './state.js';
import { confirmLeaveDeckEditMode } from './deckEditor.js';

let routeHandlers = {
  openDeck: null,
  openDeckByShareId: null,
  openCreatorPage: null,
  openClassPage: null,
  openFolderPage: null
};

// 直前の遷移元コンテキスト（詳細画面の「← 〇〇に戻る」＆スクロール位置復元用）
let returnContext = null;

// 画面ごとの直前スクロール位置メモ
const scrollPositionsByKey = new Map();
const EXTERNAL_SCROLL_KEY = 'sc_external_return_scroll';
let isRestoringExternalReturn = false;

function getCurrentPageKey() {
  return window.location.search || '__home__';
}

function saveCurrentScrollPosition() {
  if (isRestoringExternalReturn) return;
  const y = window.scrollY || 0;
  scrollPositionsByKey.set(getCurrentPageKey(), y);
  try {
    sessionStorage.setItem(
      EXTERNAL_SCROLL_KEY,
      JSON.stringify({ key: getCurrentPageKey(), scrollY: y, ts: Date.now() })
    );
  } catch {}
}

function scrollToPageTop() {
  if (isRestoringExternalReturn) return;
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

export function restoreScrollPosition(targetY = 0) {
  const y = Math.max(0, Number(targetY) || 0);
  if (y <= 0) return;
  isRestoringExternalReturn = true;

  const apply = () => window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  apply();
  requestAnimationFrame(apply);
  setTimeout(apply, 100);
  setTimeout(apply, 300);
  setTimeout(() => {
    apply();
    isRestoringExternalReturn = false;
  }, 600);
}

/**
 * 別サイトや他タブから戻ってきたときに直前のスクロール位置を復元する
 */
export function restoreExternalReturnScrollIfAny() {
  try {
    const raw = sessionStorage.getItem(EXTERNAL_SCROLL_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && saved.key === getCurrentPageKey() && saved.scrollY > 0) {
      restoreScrollPosition(saved.scrollY);
    }
  } catch {}
}

export function registerRouteHandlers(handlers) {
  routeHandlers = { ...routeHandlers, ...handlers };
}

export function getInitialRouteFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return {
    tab: params.get('tab'),
    libTab: params.get('libTab'),
    deckId: params.get('deck'),
    shareId: params.get('share'),
    mode: params.get('mode'),
    creatorId: params.get('creator'),
    classId: params.get('class'),
    folderId: params.get('folder')
  };
}

export function updateUrlParams(paramsObj, replace = false) {
  if (!replace) {
    saveCurrentScrollPosition();
  }
  const url = new URL(window.location.href);
  url.search = '';
  Object.entries(paramsObj).forEach(([key, val]) => {
    if (val !== null && val !== undefined && val !== '') {
      url.searchParams.set(key, val);
    }
  });
  if (replace) window.history.replaceState({}, '', url);
  else window.history.pushState({}, '', url);
}

/**
 * 現在表示中の画面から「次に開く詳細画面の戻り先コンテキスト」を自動生成して保存する
 */
export function captureReturnContext(nextTarget = {}) {
  const savedScrollY = window.scrollY || 0;
  saveCurrentScrollPosition();

  const isShown = (id) => {
    const el = document.getElementById(id);
    return el && !el.classList.contains('hidden');
  };

  if (isShown('class-detail-section') && state.currentClass && nextTarget.type !== 'class') {
    returnContext = {
      type: 'class',
      id: state.currentClass.id,
      label: `← 「${state.currentClass.name}」に戻る`,
      scrollY: savedScrollY
    };
    return;
  }

  if (isShown('folder-detail-section') && state.currentFolder && nextTarget.type !== 'folder') {
    returnContext = {
      type: 'folder',
      id: state.currentFolder.id,
      label: `← 「${state.currentFolder.title}」に戻る`,
      scrollY: savedScrollY
    };
    return;
  }

  if (isShown('deck-detail-section') && state.currentDeck && nextTarget.type !== 'deck') {
    returnContext = {
      type: 'deck',
      id: state.currentDeck.id,
      label: `← 「${state.currentDeck.title}」に戻る`,
      scrollY: savedScrollY
    };
    return;
  }

  if (isShown('creator-section') && nextTarget.type !== 'creator') {
    const creatorId = new URLSearchParams(window.location.search).get('creator');
    const creatorName = document.getElementById('creator-page-name')?.textContent?.trim();
    if (creatorId) {
      returnContext = {
        type: 'creator',
        id: creatorId,
        label: creatorName ? `← ${creatorName}さんのページに戻る` : '← 作成者ページに戻る',
        scrollY: savedScrollY
      };
      return;
    }
  }

  if (isShown('dashboard-section')) {
    if (isShown('dash-subview-home')) {
      returnContext = { type: 'home', label: '← ホームに戻る', scrollY: savedScrollY };
      return;
    }
    if (isShown('dash-subview-calendar')) {
      returnContext = { type: 'subview', subView: 'calendar', label: '← カレンダーに戻る', scrollY: savedScrollY };
      return;
    }
    if (isShown('dash-subview-stats')) {
      returnContext = { type: 'subview', subView: 'stats', label: '← 学習レポートに戻る', scrollY: savedScrollY };
      return;
    }
    if (isShown('dash-subview-library')) {
      if (isShown('lib-pane-folders')) {
        returnContext = { type: 'library', libTab: 'folders', label: '← ライブラリ（フォルダ）に戻る', scrollY: savedScrollY };
      } else if (isShown('lib-pane-classes')) {
        returnContext = { type: 'library', libTab: 'classes', label: '← ライブラリ（クラス）に戻る', scrollY: savedScrollY };
      } else {
        returnContext = { type: 'library', libTab: 'sets', label: '← ライブラリ（セット）に戻る', scrollY: savedScrollY };
      }
      return;
    }
  }

  returnContext = null;
}

export function applyReturnButtonLabel(btnId, fallbackLabel) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.textContent = (returnContext && returnContext.label) ? returnContext.label : fallbackLabel;
}

export async function navigateBackSmart(fallbackLibTab = 'sets') {
  if (!state.currentUser) return;
  const ctx = returnContext;
  returnContext = null;

  if (ctx) {
    const savedY = ctx.scrollY ?? 0;

    if (ctx.type === 'class' && ctx.id && routeHandlers.openClassPage) {
      await routeHandlers.openClassPage(ctx.id, false, true);
      restoreScrollPosition(savedY);
      return;
    }
    if (ctx.type === 'folder' && ctx.id && routeHandlers.openFolderPage) {
      await routeHandlers.openFolderPage(ctx.id, false, true);
      restoreScrollPosition(savedY);
      return;
    }
    if (ctx.type === 'deck' && ctx.id && routeHandlers.openDeck) {
      await routeHandlers.openDeck(ctx.id, null, false, null, true);
      restoreScrollPosition(savedY);
      return;
    }
    if (ctx.type === 'creator' && ctx.id && routeHandlers.openCreatorPage) {
      await routeHandlers.openCreatorPage(ctx.id, false, true);
      restoreScrollPosition(savedY);
      return;
    }
    if (ctx.type === 'home') {
      state.currentDeck = null;
      state.currentClass = null;
      state.currentFolder = null;
      switchDashboardSubView('home', true);
      showView('dashboard');
      if (window.refreshDashboard) await window.refreshDashboard();
      restoreScrollPosition(savedY);
      return;
    }
    if (ctx.type === 'subview' && ctx.subView) {
      state.currentDeck = null;
      state.currentClass = null;
      state.currentFolder = null;
      switchDashboardSubView(ctx.subView, true);
      showView('dashboard');
      restoreScrollPosition(savedY);
      return;
    }
    if (ctx.type === 'library') {
      state.currentDeck = null;
      state.currentClass = null;
      state.currentFolder = null;
      switchDashboardSubView('library', true, false, { libTab: ctx.libTab || fallbackLibTab });
      showView('dashboard');
      if (window.refreshDashboard) await window.refreshDashboard();
      restoreScrollPosition(savedY);
      return;
    }
  }

  state.currentDeck = null;
  state.currentClass = null;
  state.currentFolder = null;
  if (fallbackLibTab === 'home') {
    switchDashboardSubView('home', true);
  } else {
    switchDashboardSubView('library', true, false, { libTab: fallbackLibTab });
  }
  showView('dashboard');
  if (window.refreshDashboard) await window.refreshDashboard();
  restoreScrollPosition(scrollPositionsByKey.get(getCurrentPageKey()) || 0);
}

export function switchDashboardSubView(subView = 'home', syncUrl = false, replace = false, extraParams = {}) {
  let target = subView || 'home';
  if (target === 'classes') {
    target = 'library';
    extraParams = { libTab: 'classes', ...extraParams };
  } else if (target === 'explore') {
    target = 'library';
    extraParams = { libTab: 'sets', setFilter: 'public', ...extraParams };
  }

  const validViews = ['home', 'library', 'stats', 'calendar', 'feedback'];
  if (!validViews.includes(target)) target = 'home';

  validViews.forEach(name => {
    const el = document.getElementById(`dash-subview-${name}`);
    if (el) el.classList.toggle('hidden', name !== target);
  });

  document.querySelectorAll('.nav-drawer-item').forEach(btn => {
    const isActive = btn.dataset.navTarget === target;
    const alignClass = btn.dataset.navTarget === 'calendar' ? 'justify-between' : 'gap-3';
    btn.className = isActive
      ? `nav-drawer-item w-full flex items-center ${alignClass} px-3.5 py-2.5 rounded-xl text-left transition bg-indigo-50 text-indigo-700 font-extrabold`
      : `nav-drawer-item w-full flex items-center ${alignClass} px-3.5 py-2.5 rounded-xl text-left transition text-slate-600 hover:bg-slate-100 hover:text-slate-900`;
  });

  if (target === 'library' && window.switchLibraryTab) {
    window.switchLibraryTab(extraParams.libTab || 'sets', extraParams.setFilter || null);
  }
  if (target === 'calendar' && window.refreshCalendar) {
    window.refreshCalendar();
  }
  if (target === 'feedback' && window.refreshFeedbackView) {
    window.refreshFeedbackView();
  }

  if (syncUrl) {
    if (target === 'home') {
      updateUrlParams({}, replace);
    } else if (target === 'library' && extraParams.libTab && extraParams.libTab !== 'sets') {
      updateUrlParams({ tab: 'library', libTab: extraParams.libTab }, replace);
    } else {
      updateUrlParams({ tab: target }, replace);
    }
  }

  scrollToPageTop();
}

export function showView(viewName) {
  const sections = [
    'auth-section',
    'dashboard-section',
    'deck-detail-section',
    'study-section',
    'creator-section',
    'class-detail-section',
    'folder-detail-section'
  ];
  sections.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });

  const targetMap = {
    auth: 'auth-section',
    dashboard: 'dashboard-section',
    detail: 'deck-detail-section',
    study: 'study-section',
    creator: 'creator-section',
    class: 'class-detail-section',
    folder: 'folder-detail-section'
  };

  const targetEl = document.getElementById(targetMap[viewName]);
  if (targetEl) targetEl.classList.remove('hidden');

  const drawerBtn = document.getElementById('open-nav-drawer-btn');
  if (drawerBtn) {
    drawerBtn.classList.toggle('hidden', viewName === 'auth');
  }

  scrollToPageTop();
}

export function initRouterEvents() {
  window.addEventListener('scroll', saveCurrentScrollPosition, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      saveCurrentScrollPosition();
    } else if (document.visibilityState === 'visible') {
      restoreExternalReturnScrollIfAny();
    }
  });

  window.addEventListener('pagehide', saveCurrentScrollPosition);
  window.addEventListener('pageshow', restoreExternalReturnScrollIfAny);

  window.addEventListener('popstate', async () => {
    if (!state.currentUser) return;
    returnContext = null;
    const savedY = scrollPositionsByKey.get(getCurrentPageKey()) || 0;
    const route = getInitialRouteFromUrl();
    if (route.classId && routeHandlers.openClassPage) {
      await routeHandlers.openClassPage(route.classId, true, true);
    } else if (route.folderId && routeHandlers.openFolderPage) {
      await routeHandlers.openFolderPage(route.folderId, true, true);
    } else if (route.shareId && routeHandlers.openDeckByShareId) {
      await routeHandlers.openDeckByShareId(route.shareId, route.mode);
    } else if (route.deckId && routeHandlers.openDeck) {
      await routeHandlers.openDeck(route.deckId, route.mode, true, null, true);
    } else if (route.creatorId && routeHandlers.openCreatorPage) {
      await routeHandlers.openCreatorPage(route.creatorId, true, true);
    } else {
      switchDashboardSubView(route.tab || 'home', false, false, { libTab: route.libTab || 'sets' });
      showView('dashboard');
    }
    restoreScrollPosition(savedY);
  });

  const goHome = async () => {
    if (!state.currentUser) return;
    if (await confirmLeaveDeckEditMode()) return;
    returnContext = null;
    state.currentDeck = null;
    state.currentClass = null;
    state.currentFolder = null;
    switchDashboardSubView('home', true);
    showView('dashboard');
    if (window.refreshDashboard) await window.refreshDashboard();
  };

  document.getElementById('home-logo')?.addEventListener('click', goHome);

  document.getElementById('back-to-dashboard-btn')?.addEventListener('click', async () => {
    if (await confirmLeaveDeckEditMode()) return;
    navigateBackSmart('sets');
  });

  document.getElementById('class-back-btn')?.addEventListener('click', async () => {
    if (await confirmLeaveDeckEditMode()) return;
    navigateBackSmart('classes');
  });

  document.getElementById('folder-back-btn')?.addEventListener('click', async () => {
    if (await confirmLeaveDeckEditMode()) return;
    navigateBackSmart('folders');
  });

  document.getElementById('creator-back-btn')?.addEventListener('click', async () => {
    if (await confirmLeaveDeckEditMode()) return;
    navigateBackSmart('home');
  });

  document.querySelectorAll('[data-footer-nav]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!state.currentUser) {
        scrollToPageTop();
        return;
      }
      if (await confirmLeaveDeckEditMode()) return;
      returnContext = null;
      const target = btn.dataset.footerNav;
      state.currentDeck = null;
      state.currentClass = null;
      state.currentFolder = null;
      switchDashboardSubView(target, true);
      showView('dashboard');
      if ((target === 'home' || target === 'stats') && window.refreshDashboard) {
        await window.refreshDashboard();
      }
    });
  });
}
