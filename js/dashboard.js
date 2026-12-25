// js/dashboard.js
import { supabaseClient } from './config.js';
import { state } from './state.js';
import { openDeck } from './deckDetail.js';
import { showView, switchDashboardSubView, getInitialRouteFromUrl, updateUrlParams } from './router.js';
import { initGlobalSearchEvents, invalidateGlobalSearchCache } from './globalSearch.js';
import { loadMyClasses, openClassPage, renderLibraryClassesList } from './classes.js';
import { loadMyFolders, openFolderPage, renderLibraryFoldersList } from './folders.js';
import { initDeckMergeEvents } from './deckMerge.js';
import {
  renderLibrarySetsGrid,
  switchLibraryTab,
  setLibrarySetFilter,
  getCurrentLibraryTab,
  setCurrentSetSort,
  loadDecks,
  loadSavedDecks,
  loadPublicDecks
} from './libraryView.js';
import {
  renderHomeCompactSummaries,
  saveHomeDashboardSnapshot
} from './homeView.js';
import {
  loadLearningStats,
  setBadgeFilterGroup,
  setBadgeOnlyUnlocked,
  setStatsChartDays,
  setStatsCalMonthOffset
} from './statsView.js';

// 他ファイルからの既存 import を壊さないための re-export
export {
  renderLibrarySetsGrid,
  switchLibraryTab,
  loadDecks,
  loadSavedDecks,
  loadPublicDecks
} from './libraryView.js';
export { renderHomeCompactSummaries } from './homeView.js';
export { loadLearningStats } from './statsView.js';

export function initDashboardEvents() {
  const drawerPanel = document.getElementById('nav-drawer-panel');
  const drawerBackdrop = document.getElementById('nav-drawer-backdrop');
  const notifPopover = document.getElementById('notif-popover');
  const notifBtn = document.getElementById('open-notif-popover-btn');
  const notifChevron = document.getElementById('drawer-notif-chevron');

  const syncNotifBtnState = () => {
    const isOpen = notifPopover && !notifPopover.classList.contains('hidden');
    if (notifBtn) {
      notifBtn.setAttribute('aria-expanded', String(isOpen));
      notifBtn.className = isOpen
        ? 'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left bg-indigo-50 text-indigo-700 font-extrabold transition'
        : 'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 transition';
    }
    if (notifChevron) notifChevron.textContent = isOpen ? '◀' : '▶';
  };

  const openDrawer = () => {
    drawerBackdrop?.classList.remove('hidden');
    drawerPanel?.classList.remove('-translate-x-full');
  };

  const closeDrawer = () => {
    notifPopover?.classList.add('hidden');
    syncNotifBtnState();
    drawerPanel?.classList.add('-translate-x-full');
    drawerBackdrop?.classList.add('hidden');
  };

  document.getElementById('open-nav-drawer-btn')?.addEventListener('click', openDrawer);
  document.getElementById('close-nav-drawer-btn')?.addEventListener('click', closeDrawer);
  drawerBackdrop?.addEventListener('click', closeDrawer);

  document.getElementById('close-notif-side-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    notifPopover?.classList.add('hidden');
    syncNotifBtnState();
  });

  const notifBadge = document.getElementById('notif-unread-badge');
  const menuDot = document.getElementById('header-menu-notif-dot');
  notifBtn?.addEventListener('click', () => {
    setTimeout(syncNotifBtnState, 0);
  });

  if (notifBadge && menuDot) {
    const syncMenuDot = () => {
      const hasUnread = !notifBadge.classList.contains('hidden') && Number(notifBadge.textContent || 0) > 0;
      menuDot.classList.toggle('hidden', !hasUnread);
    };
    const obs = new MutationObserver(syncMenuDot);
    obs.observe(notifBadge, { attributes: true, childList: true, characterData: true });
    syncMenuDot();
  }

  document.querySelectorAll('.nav-drawer-item').forEach(btn => {
    btn.addEventListener('click', async () => {
      const target = btn.dataset.navTarget;
      closeDrawer();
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

  document.querySelectorAll('[data-go-subview]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const target = btn.dataset.goSubview;
      switchDashboardSubView(target, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (target === 'stats' && window.refreshDashboard) {
        await window.refreshDashboard();
      }
    });
  });

  document.querySelectorAll('[data-go-library-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const libTab = btn.dataset.goLibraryTab || 'sets';
      switchDashboardSubView('library', true, false, { libTab });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.getElementById('home-go-public-library-btn')?.addEventListener('click', () => {
    switchDashboardSubView('library', true, false, { libTab: 'sets' });
    setLibrarySetFilter('featured');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  document.querySelectorAll('.lib-main-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.libTab;
      switchLibraryTab(tab);
      updateUrlParams(tab === 'sets' ? { tab: 'library' } : { tab: 'library', libTab: tab }, true);
    });
  });

  document.querySelectorAll('.lib-set-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setLibrarySetFilter(btn.dataset.setFilter);
    });
  });

  document.getElementById('lib-sets-sort')?.addEventListener('change', (e) => {
    setCurrentSetSort(e.target.value);
    renderLibrarySetsGrid();
  });

  document.getElementById('lib-folders-sort')?.addEventListener('change', () => {
    renderLibraryFoldersList();
  });

  document.getElementById('lib-classes-sort')?.addEventListener('change', () => {
    renderLibraryClassesList();
  });

  document.getElementById('library-search-input')?.addEventListener('input', () => {
    const tab = getCurrentLibraryTab();
    if (tab === 'sets') renderLibrarySetsGrid();
    else if (tab === 'folders') renderLibraryFoldersList();
    else if (tab === 'classes') renderLibraryClassesList();
  });

  document.querySelectorAll('.badge-group-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      const group = btn.dataset.badgeGroup || 'all';
      document.querySelectorAll('.badge-group-tab').forEach(b => {
        const active = b.dataset.badgeGroup === group;
        b.className = active
          ? 'badge-group-tab px-3 py-1.5 rounded-lg text-xs font-extrabold bg-slate-900 text-white transition'
          : 'badge-group-tab px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition';
      });
      setBadgeFilterGroup(group);
    });
  });

  document.querySelectorAll('.stats-chart-range-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const days = Number(btn.dataset.chartRange) === 7 ? 7 : 14;
      document.querySelectorAll('.stats-chart-range-btn').forEach(b => {
        const active = Number(b.dataset.chartRange) === days;
        b.className = active
          ? 'stats-chart-range-btn px-2 py-1 rounded-md text-[11px] font-extrabold bg-white text-indigo-700 shadow-2xs transition'
          : 'stats-chart-range-btn px-2 py-1 rounded-md text-[11px] font-bold text-slate-600 hover:text-slate-900 transition';
      });
      setStatsChartDays(days);
    });
  });

  document.querySelectorAll('.stats-cal-month-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      const offset = Number(btn.dataset.calMonthTab);
      document.querySelectorAll('.stats-cal-month-tab').forEach(b => {
        const active = Number(b.dataset.calMonthTab) === offset;
        b.className = active
          ? 'stats-cal-month-tab py-1.5 px-3 rounded-lg text-xs font-extrabold bg-white text-slate-900 shadow-2xs transition'
          : 'stats-cal-month-tab py-1.5 px-3 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-900 transition';
      });
      setStatsCalMonthOffset(offset);
    });
  });

  document.getElementById('badges-only-unlocked-toggle')?.addEventListener('change', (e) => {
    setBadgeOnlyUnlocked(Boolean(e.target.checked));
  });

  // クイック新規作成モーダル
  const quickModal = document.getElementById('quick-create-modal');
  const switchQuickCreateTab = (targetTab = 'deck') => {
    document.querySelectorAll('.quick-create-tab').forEach(btn => {
      const active = btn.dataset.quickCreateTab === targetTab;
      btn.className = active
        ? 'quick-create-tab py-2 px-2 rounded-lg text-xs font-extrabold bg-white text-indigo-700 shadow-2xs transition'
        : 'quick-create-tab py-2 px-2 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition';
    });
    document.querySelectorAll('.quick-create-pane').forEach(pane => {
      pane.classList.toggle('hidden', pane.dataset.quickCreatePane !== targetTab);
    });
    setTimeout(() => {
      if (targetTab === 'deck') document.getElementById('deck-title')?.focus();
      else if (targetTab === 'folder') document.getElementById('quick-folder-title')?.focus();
      else if (targetTab === 'class') document.getElementById('quick-class-name')?.focus();
    }, 20);
  };

  document.querySelectorAll('.quick-create-tab').forEach(btn => {
    btn.addEventListener('click', () => switchQuickCreateTab(btn.dataset.quickCreateTab));
  });

  const openQuickModal = (initialTab = 'deck') => {
    closeDrawer();
    quickModal?.classList.remove('hidden');
    switchQuickCreateTab(initialTab);
  };

  const closeQuickModal = () => quickModal?.classList.add('hidden');
  document.getElementById('open-quick-create-btn')?.addEventListener('click', () => openQuickModal('deck'));
  document.getElementById('drawer-quick-create-btn')?.addEventListener('click', () => openQuickModal('deck'));
  document.getElementById('close-quick-create-btn')?.addEventListener('click', closeQuickModal);
  document.querySelectorAll('.cancel-quick-create-btn').forEach(btn => {
    btn.addEventListener('click', closeQuickModal);
  });

  // 1. セット作成
  document.getElementById('create-deck-btn')?.addEventListener('click', async () => {
    const titleInput = document.getElementById('deck-title');
    const textbookInput = document.getElementById('textbook-name');
    const title = titleInput.value.trim();
    const textbookName = textbookInput.value.trim();
    if (!title) return showToast('セットタイトルを入力してください', 'warning');
    if (!state.currentUser) return;
    const { data: createdDeck, error } = await supabaseClient
      .from('decks')
      .insert([{ user_id: state.currentUser.id, title, textbook_name: textbookName || null }])
      .select()
      .single();
    if (error || !createdDeck) {
      showToast(`作成エラー: ${error ? error.message : 'データの取得に失敗しました'}`, 'error');
      return;
    }
    titleInput.value = '';
    textbookInput.value = '';
    closeQuickModal();
    invalidateGlobalSearchCache();
    await openDeck(createdDeck.id, null, false, 'add');
  });

  // 2. フォルダ作成
  document.getElementById('quick-create-folder-btn')?.addEventListener('click', async () => {
    const titleEl = document.getElementById('quick-folder-title');
    const descEl = document.getElementById('quick-folder-desc');
    const title = titleEl.value.trim();
    const desc = descEl.value.trim();
    if (!title) return showToast('フォルダ名を入力してください', 'warning');
    if (!state.currentUser) return;
    const { data: created, error } = await supabaseClient
      .from('folders')
      .insert([{ user_id: state.currentUser.id, title, description: desc || null }])
      .select()
      .single();
    if (error || !created) {
      showToast(`フォルダ作成エラー: ${error ? error.message : '作成に失敗しました'}`, 'error');
      return;
    }
    titleEl.value = '';
    descEl.value = '';
    closeQuickModal();
    invalidateGlobalSearchCache();
    await openFolderPage(created.id);
  });

  // 3. クラス作成
  document.getElementById('quick-create-class-btn')?.addEventListener('click', async () => {
    const nameEl = document.getElementById('quick-class-name');
    const descEl = document.getElementById('quick-class-desc');
    const name = nameEl.value.trim();
    const desc = descEl.value.trim();
    if (!name) return showToast('クラス名を入力してください', 'warning');
    if (!state.currentUser) return;
    const { data: created, error } = await supabaseClient
      .from('classes')
      .insert([{ name, description: desc || null, owner_id: state.currentUser.id }])
      .select()
      .single();
    if (error || !created) {
      showToast(`クラス作成エラー: ${error ? error.message : '作成に失敗しました'}`, 'error');
      return;
    }
    await supabaseClient.from('class_members').insert([{ class_id: created.id, user_id: state.currentUser.id, role: 'owner' }]);
    nameEl.value = '';
    descEl.value = '';
    closeQuickModal();
    invalidateGlobalSearchCache();
    await openClassPage(created.id);
  });

  initGlobalSearchEvents();
  initDeckMergeEvents();
  window.switchLibraryTab = switchLibraryTab;

  const initialRoute = getInitialRouteFromUrl();
  switchDashboardSubView(initialRoute.tab || 'home', false, false, { libTab: initialRoute.libTab || 'sets' });

  window.refreshDashboard = async function() {
    invalidateGlobalSearchCache();
    if (!state.currentUser) return;
    const uid = state.currentUser.id;
    const [recentLogsRes] = await Promise.all([
      supabaseClient
        .from('learning_logs')
        .select('reviewed_at, cards(deck_id)')
        .eq('user_id', uid)
        .order('reviewed_at', { ascending: false })
        .limit(120),
      loadDecks(),
      loadMyFolders(),
      loadMyClasses(),
      loadSavedDecks(),
      loadPublicDecks()
    ]);
    await renderHomeCompactSummaries(recentLogsRes?.data || []);
    renderLibrarySetsGrid();
    saveHomeDashboardSnapshot();

    loadLearningStats()
      .then(() => saveHomeDashboardSnapshot())
      .catch(() => {});
  };
}
