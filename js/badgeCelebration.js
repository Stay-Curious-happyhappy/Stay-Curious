// js/badgeCelebration.js
import { escapeHtml } from './config.js';
import { renderBadgeMedalSvg } from './achievements.js';

// 祝福モーダル（A）の対象となる特別な初回達成バッジID
const SPECIAL_MODAL_IDS = new Set([
  'first_study',
  'first_daily_goal',
  'perfect_session'
]);

// 祝福モーダル（A）の対象となる上位ランク
const SPECIAL_MODAL_RANKS = new Set(['gold', 'emerald', 'royal']);

function isSpecialCelebrationBadge(badge) {
  if (!badge) return false;
  return SPECIAL_MODAL_IDS.has(badge.id) || SPECIAL_MODAL_RANKS.has(badge.rank);
}

function getStorageKey(userId) {
  return `sc_badge_celebrated_${userId || 'guest'}`;
}

function loadCelebratedSet(userId) {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return null; // null = 初回同期未完了
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : null;
  } catch {
    return null;
  }
}

function saveCelebratedSet(userId, idSet) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(Array.from(idSet)));
  } catch {
    // ignore storage quota errors
  }
}

// ==========================================
// 演出用CSSの動的注入（1回のみ）
// ==========================================
let stylesInjected = false;
function ensureCelebrationStyles() {
  if (stylesInjected || typeof document === 'undefined') return;
  stylesInjected = true;

  const style = document.createElement('style');
  style.id = 'sc-badge-celebration-styles';
  style.textContent = `
    @keyframes scMedalPopIn {
      0% { transform: scale(0.3) rotate(-25deg); opacity: 0; }
      60% { transform: scale(1.12) rotate(6deg); opacity: 1; }
      80% { transform: scale(0.96) rotate(-2deg); }
      100% { transform: scale(1) rotate(0deg); opacity: 1; }
    }
    @keyframes scGlowPulse {
      0%, 100% { box-shadow: 0 0 0 0 rgba(245, 158, 11, 0.35); }
      50% { box-shadow: 0 0 28px 10px rgba(245, 158, 11, 0.55); }
    }
    @keyframes scConfettiFall {
      0% { transform: translateY(-10vh) rotate(0deg); opacity: 1; }
      100% { transform: translateY(105vh) rotate(720deg); opacity: 0; }
    }
    @keyframes scToastSlideIn {
      0% { transform: translate(-50%, -120%); opacity: 0; }
      100% { transform: translate(-50%, 0); opacity: 1; }
    }
    @keyframes scToastSlideOut {
      0% { transform: translate(-50%, 0); opacity: 1; }
      100% { transform: translate(-50%, -120%); opacity: 0; }
    }
    .sc-medal-pop {
      animation: scMedalPopIn 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .sc-medal-glow {
      animation: scGlowPulse 2.2s infinite ease-in-out;
    }
    .sc-confetti-piece {
      position: fixed;
      top: -12px;
      width: 8px;
      height: 14px;
      border-radius: 2px;
      pointer-events: none;
      z-index: 10002;
      animation: scConfettiFall linear forwards;
    }
    .sc-toast-enter {
      animation: scToastSlideIn 0.38s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .sc-toast-exit {
      animation: scToastSlideOut 0.32s ease-in forwards;
    }
  `;
  document.head.appendChild(style);
}

// ==========================================
// 紙吹雪パーティクル生成（軽量DOM）
// ==========================================
function spawnConfettiBurst(count = 36) {
  const colors = ['#F59E0B', '#3B82F6', '#10B981', '#EC4899', '#8B5CF6', '#FBBF24'];
  const container = document.createElement('div');
  container.className = 'fixed inset-0 pointer-events-none z-[10002] overflow-hidden';

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    piece.className = 'sc-confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.backgroundColor = colors[i % colors.length];
    piece.style.animationDuration = `${1.8 + Math.random() * 1.4}s`;
    piece.style.animationDelay = `${Math.random() * 0.35}s`;
    piece.style.transform = `rotate(${Math.random() * 360}deg)`;
    container.appendChild(piece);
  }

  document.body.appendChild(container);
  setTimeout(() => {
    container.remove();
  }, 3600);
}

// ==========================================
// 演出A：特別バッジ用 祝福モーダル
// ==========================================
function showSpecialBadgeModal(primaryBadge, extraBadges = [], onNavigateBadges = null) {
  ensureCelebrationStyles();
  const existing = document.getElementById('sc-badge-celebration-modal');
  if (existing) existing.remove();

  const rankLabels = {
    bronze:  { text: 'BRONZE BADGE', pill: 'bg-orange-100 text-orange-800 border-orange-300' },
    silver:  { text: 'SILVER BADGE', pill: 'bg-slate-200 text-slate-800 border-slate-300' },
    gold:    { text: 'GOLD BADGE', pill: 'bg-amber-100 text-amber-800 border-amber-300' },
    emerald: { text: 'EMERALD BADGE', pill: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
    royal:   { text: 'ROYAL BADGE', pill: 'bg-blue-100 text-blue-800 border-blue-300' }
  };
  const rankMeta = rankLabels[primaryBadge.rank] || rankLabels.gold;

  const medalSvg = renderBadgeMedalSvg({
    id: primaryBadge.id,
    symbolKey: primaryBadge.symbolKey,
    rank: primaryBadge.rank,
    numberText: primaryBadge.numberText,
    isUnlocked: true,
    sizeClass: 'w-28 h-28'
  });

  const extraHtml = extraBadges.length > 0
    ? `
      <div class="mt-4 pt-3 border-t border-slate-100 text-left">
        <p class="text-[11px] font-extrabold text-slate-400 mb-2">＋ 同時に獲得したバッジ（${extraBadges.length}個）</p>
        <div class="flex flex-wrap gap-1.5">
          ${extraBadges.slice(0, 4).map(b => `
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
              <span>${escapeHtml(b.emoji || '🏅')}</span>
              <span class="truncate max-w-[140px]">${escapeHtml(b.title)}</span>
            </span>
          `).join('')}
          ${extraBadges.length > 4 ? `<span class="text-[11px] font-bold text-slate-400 self-center">他${extraBadges.length - 4}個</span>` : ''}
        </div>
      </div>
    `
    : '';

  const modal = document.createElement('div');
  modal.id = 'sc-badge-celebration-modal';
  modal.className = 'fixed inset-0 z-[10001] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs transition-opacity';
  modal.innerHTML = `
    <div class="relative w-full max-w-sm bg-white rounded-3xl p-6 text-center shadow-2xl border border-slate-100 overflow-hidden">
      <div class="inline-block px-3 py-1 rounded-full text-[10px] font-black tracking-widest border ${rankMeta.pill} mb-3">
        🎉 ${rankMeta.text} UNLOCKED!
      </div>

      <div class="my-2 flex justify-center">
        <div class="rounded-full p-2 sc-medal-glow sc-medal-pop">
          ${medalSvg}
        </div>
      </div>

      <p class="text-xs font-extrabold text-indigo-600 mt-3">${escapeHtml(primaryBadge.subGroup || '実績達成')}</p>
      <h3 class="text-xl font-black text-slate-900 mt-0.5 leading-snug">${escapeHtml(primaryBadge.title)}</h3>
      <p class="text-xs text-slate-600 mt-2 leading-relaxed">${escapeHtml(primaryBadge.desc)}</p>

      ${extraHtml}

      <div class="mt-6 flex flex-col gap-2">
        <button type="button" id="sc-badge-modal-close" class="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-extrabold text-sm shadow-md transition">
          やったね！閉じる
        </button>
        ${typeof onNavigateBadges === 'function' ? `
          <button type="button" id="sc-badge-modal-view" class="w-full py-2 rounded-xl text-xs font-extrabold text-slate-500 hover:text-indigo-600 transition">
            バッジ一覧を見る →
          </button>
        ` : ''}
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  spawnConfettiBurst(38);

  const closeModal = () => {
    modal.classList.add('opacity-0');
    setTimeout(() => modal.remove(), 220);
  };

  modal.querySelector('#sc-badge-modal-close')?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  if (typeof onNavigateBadges === 'function') {
    modal.querySelector('#sc-badge-modal-view')?.addEventListener('click', () => {
      closeModal();
      onNavigateBadges(primaryBadge);
    });
  }
}

// ==========================================
// 演出B：通常バッジ用 スライドイン・トースト通知
// ==========================================
function showStandardBadgeToast(badge, extraCount = 0, onNavigateBadges = null) {
  ensureCelebrationStyles();
  const existing = document.getElementById('sc-badge-celebration-toast');
  if (existing) existing.remove();

  const medalSvg = renderBadgeMedalSvg({
    id: badge.id,
    symbolKey: badge.symbolKey,
    rank: badge.rank,
    numberText: badge.numberText,
    isUnlocked: true,
    sizeClass: 'w-12 h-12'
  });

  const toast = document.createElement('div');
  toast.id = 'sc-badge-celebration-toast';
  toast.className = 'fixed top-4 left-1/2 z-[10000] w-[calc(100%-2rem)] max-w-sm bg-white/95 backdrop-blur-md border border-indigo-200 rounded-2xl p-3 shadow-xl flex items-center gap-3 cursor-pointer sc-toast-enter';
  toast.innerHTML = `
    ${medalSvg}
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-1.5">
        <span class="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
          🏅 バッジ獲得
        </span>
        ${extraCount > 0 ? `<span class="text-[10px] font-extrabold text-slate-400">＋他${extraCount}個</span>` : ''}
      </div>
      <p class="text-xs font-extrabold text-slate-900 truncate mt-0.5">${escapeHtml(badge.title)}</p>
      <p class="text-[11px] text-slate-500 truncate">${escapeHtml(badge.desc)}</p>
    </div>
    <button type="button" aria-label="閉じる" class="text-slate-400 hover:text-slate-600 p-1 text-xs font-bold">✕</button>
  `;

  document.body.appendChild(toast);

  let dismissed = false;
  const dismissToast = () => {
    if (dismissed) return;
    dismissed = true;
    toast.classList.remove('sc-toast-enter');
    toast.classList.add('sc-toast-exit');
    setTimeout(() => toast.remove(), 340);
  };

  const autoTimer = setTimeout(dismissToast, 4500);

  toast.querySelector('button')?.addEventListener('click', (e) => {
    e.stopPropagation();
    clearTimeout(autoTimer);
    dismissToast();
  });

  toast.addEventListener('click', () => {
    clearTimeout(autoTimer);
    dismissToast();
    if (typeof onNavigateBadges === 'function') {
      onNavigateBadges(badge);
    }
  });
}

// ==========================================
// メイン判定＆演出トリガー関数
// ==========================================
/**
 * 評価済みバッジ配列から「未演出の新規獲得バッジ」を検知して演出を表示する
 *
 * @param {string} userId - ユーザーID
 * @param {Array} evaluatedBadges - evaluateAllBadgesWithDates() の戻り値
 * @param {Object} [options]
 * @param {boolean} [options.silentOnFirstSync=true] - 初回同期時に過去獲得分の大量通知を防ぐ安全装置
 * @param {Function} [options.onNavigateBadges] - 通知クリック時にバッジ一覧タブへ遷移するコールバック
 * @returns {Array} 今回新しく検出されたバッジ一覧
 */
export function checkAndCelebrateNewBadges(userId, evaluatedBadges = [], options = {}) {
  if (typeof window === 'undefined' || !Array.isArray(evaluatedBadges)) return [];

  const {
    silentOnFirstSync = true,
    onNavigateBadges = null
  } = options;

  const unlockedBadges = evaluatedBadges.filter(b => b.isUnlocked);
  const celebratedSet = loadCelebratedSet(userId);

  // 初回同期（localStorage未保存）時は既存獲得分を静かに同期して大量演出を防止
  if (celebratedSet === null) {
    const initialSet = new Set(unlockedBadges.map(b => b.id));
    saveCelebratedSet(userId, initialSet);
    if (silentOnFirstSync) {
      return [];
    }
  }

  const knownSet = celebratedSet || new Set();
  const newlyUnlocked = unlockedBadges.filter(b => !knownSet.has(b.id));

  if (newlyUnlocked.length === 0) return [];

  // 演出済みとして即時記録（リロード等での重複発火を防止）
  newlyUnlocked.forEach(b => knownSet.add(b.id));
  saveCelebratedSet(userId, knownSet);

  // 特別演出（A）と通常トースト（B）に振り分け
  const rankWeight = { royal: 5, emerald: 4, gold: 3, silver: 2, bronze: 1 };
  const sortedNew = [...newlyUnlocked].sort((a, b) => (rankWeight[b.rank] || 0) - (rankWeight[a.rank] || 0));

  const specialBadges = sortedNew.filter(isSpecialCelebrationBadge);

  if (specialBadges.length > 0) {
    const primary = specialBadges[0];
    const extras = sortedNew.filter(b => b.id !== primary.id);
    showSpecialBadgeModal(primary, extras, onNavigateBadges);
  } else {
    const primary = sortedNew[0];
    showStandardBadgeToast(primary, sortedNew.length - 1, onNavigateBadges);
  }

  return newlyUnlocked;
}

/**
 * デバッグ・テスト用：演出履歴をリセットまたは任意のバッジ演出をプレビュー再生
 */
export function previewBadgeCelebration(badge, mode = 'auto') {
  if (!badge) return;
  if (mode === 'modal' || (mode === 'auto' && isSpecialCelebrationBadge(badge))) {
    showSpecialBadgeModal(badge, []);
  } else {
    showStandardBadgeToast(badge, 0);
  }
}
