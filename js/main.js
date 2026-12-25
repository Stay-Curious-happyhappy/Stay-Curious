// js/main.js
import { registerRouteHandlers, initRouterEvents, restoreExternalReturnScrollIfAny } from './router.js';
import { initAuthEvents, initAuthSession } from './auth.js';
import { initDashboardEvents } from './dashboard.js';
import { openDeck, openDeckByShareId, initDeckDetailEvents } from './deckDetail.js';
import { initStudyEvents } from './study.js';
import { openCreatorPage, initCreatorEvents } from './creator.js';
import { openClassPage, initClassEvents } from './classes.js';
import { openFolderPage, initFolderEvents } from './folders.js';
import { initStudyOptionEvents } from './studyOptions.js';
import { initTestModeEvents } from './testMode.js';
import { initCalendarEvents, refreshCalendar } from './calendar.js';
import { initNotificationEvents, startNotificationService } from './notifications.js';
import { initMaintenanceGuard, refreshMaintenanceRole } from './maintenance.js';
import { initQrEvents } from './qrShare.js';
import { startAutoIconReplace } from './icons/index.js';
import { startAutoUIEnhance, showToast, showConfirm } from './ui.js';

startAutoIconReplace();
startAutoUIEnhance();

registerRouteHandlers({
  openDeck,
  openDeckByShareId,
  openCreatorPage,
  openClassPage,
  openFolderPage
});

initRouterEvents();
initAuthEvents();
initDashboardEvents();
initDeckDetailEvents();
initStudyEvents();
initCreatorEvents();
initClassEvents();
initFolderEvents();
initStudyOptionEvents();
initTestModeEvents();
initCalendarEvents({ openDeck });
initNotificationEvents({ openDeck, refreshCalendar });
initQrEvents();

window.openDeckByShareId = openDeckByShareId;
window.refreshCalendar = refreshCalendar;
window.startNotificationService = startNotificationService;
window.refreshMaintenanceRole = refreshMaintenanceRole;
window.showToast = showToast;
window.showConfirm = showConfirm;

// 1. 起動直後にメンテナンス状態をチェック＆監視開始
initMaintenanceGuard();

// 2. セッション復元＆初期画面描画が終わってから、権限制御と外部サイト復帰スクロール復元を実行
Promise.resolve(initAuthSession()).finally(() => {
  refreshMaintenanceRole();
  restoreExternalReturnScrollIfAny();
});
