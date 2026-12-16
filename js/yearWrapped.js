// js/yearWrapped.js
import { escapeHtml } from './config.js';
import { state } from './state.js';
import { getCurrentUserProfileData } from './auth.js';
import { renderBadgeMedalSvg } from './achievements.js';

function getLocalDateStr(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDurationJp(ms) {
  if (!ms || ms <= 0) return '計測データなし';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}秒`;
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  return hours > 0 ? `${hours}時間${mins}分` : `${mins}分`;
}

/**
 * 12月15日〜12月31日の期間内か、またはURLに ?wrapped=1 が付いているかを判定
 */
export function isYearWrappedSeason(now = new Date()) {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('wrapped') === '1') return true;
  } catch (_) {}
  const month = now.getMonth(); // 11 = 12月
  const day = now.getDate();
  return month === 11 && day >= 15 && day <= 31;
}

/**
 * SVG内のグラデーションID衝突を防ぐためのスコープ化
 */
let wrappedSvgSeq = 0;
function scopeSvgIds(svgHtml) {
  const prefix = `wsvg_${++wrappedSvgSeq}_`;
  return String(svgHtml || '')
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/\burl\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`);
}

/**
 * バッジの「レア度（頑張らないと取れない難易度）」スコアと日本語ラベルを算出
 */
function getBadgeRarityInfo(badge) {
  const rankWeights = {
    royal: 500000,
    emerald: 350000,
    gold: 200000,
    silver: 100000,
    bronze: 40000
  };
  const rankLabels = {
    royal: { label: 'MYTHIC / ROYAL', cls: 'bg-blue-500/30 text-sky-200 border-sky-300/50' },
    emerald: { label: 'EPIC / EMERALD', cls: 'bg-emerald-500/30 text-emerald-200 border-emerald-300/50' },
    gold: { label: 'RARE / GOLD', cls: 'bg-amber-500/30 text-amber-200 border-amber-300/50' },
    silver: { label: 'UNCOMMON / SILVER', cls: 'bg-slate-400/30 text-slate-200 border-slate-300/50' },
    bronze: { label: 'STARTER / BRONZE', cls: 'bg-orange-500/30 text-orange-200 border-orange-300/50' }
  };

  const rKey = badge?.rank || 'bronze';
  const baseWeight = rankWeights[rKey] || 40000;
  // threshold（例: 100000問, 365日連続など）が大きいほど同ランク内でも上位にくるよう加算
  const thresholdBonus = Number(badge?.threshold || 0);
  // 「はじめて系（first_）」は取れやすいので少し控えめに調整
  const firstPenalty = String(badge?.id || '').startsWith('first_') ? -25000 : 0;

  return {
    score: baseWeight + thresholdBonus + firstPenalty,
    badgeMeta: rankLabels[rKey] || rankLabels.bronze
  };
}

/**
 * 対象年（今年）の学習ログ・バッジからまとめ用データを詳細集計
 */
function buildYearWrappedStats(targetYear, allLogs = [], evaluatedBadges = []) {
  const yearLogs = (allLogs || []).filter((l) => {
    if (!l.reviewed_at) return false;
    return new Date(l.reviewed_at).getFullYear() === targetYear;
  });

  const totalAnswers = yearLogs.length;
  const totalCorrect = yearLogs.filter((l) => l.is_correct).length;
  const accuracy = totalAnswers > 0 ? Math.round((totalCorrect / totalAnswers) * 100) : 0;

  let totalTimeMs = 0;
  let timedCount = 0;
  const activeDatesSet = new Set();
  const dailyCountMap = {};
  const deckMap = {};
  const uniqueCardsSet = new Set();
  const wrongEverSet = new Set();
  const revengedSet = new Set();
  const bandCounts = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  const monthlyCounts = new Array(12).fill(0);

  // 時系列順（古い順）に並べてリベンジ克服や連続記録を正確に計算
  const sortedYearLogs = [...yearLogs].sort(
    (a, b) => new Date(a.reviewed_at) - new Date(b.reviewed_at)
  );

  sortedYearLogs.forEach((l) => {
    const rMs = Number(l.response_time_ms || 0);
    if (rMs > 0 && rMs < 300000) {
      totalTimeMs += rMs;
      timedCount++;
    }

    const cId = l.card_id || l.cards?.id;
    if (cId) {
      uniqueCardsSet.add(cId);
      if (!l.is_correct) {
        wrongEverSet.add(cId);
      } else if (wrongEverSet.has(cId)) {
        revengedSet.add(cId);
      }
    }

    const dt = new Date(l.reviewed_at);
    const dStr = getLocalDateStr(dt);
    activeDatesSet.add(dStr);
    dailyCountMap[dStr] = (dailyCountMap[dStr] || 0) + 1;

    monthlyCounts[dt.getMonth()]++;
    weekdayCounts[dt.getDay()]++;

    const h = dt.getHours();
    if (h >= 5 && h < 12) bandCounts.morning++;
    else if (h >= 12 && h < 17) bandCounts.afternoon++;
    else if (h >= 17 && h < 22) bandCounts.evening++;
    else bandCounts.night++;

    const dId = l.cards?.deck_id;
    const dTitle = l.cards?.decks?.title;
    if (dId) {
      if (!deckMap[dId]) {
        deckMap[dId] = { id: dId, title: dTitle || '単語帳セット', count: 0, correct: 0 };
      }
      deckMap[dId].count++;
      if (l.is_correct) deckMap[dId].correct++;
    }
  });

  const avgSec = timedCount > 0 ? (totalTimeMs / timedCount / 1000).toFixed(1) : null;

  // 最も頑張った月（MVP月）
  let bestMonthIdx = 0;
  let bestMonthCount = 0;
  monthlyCounts.forEach((cnt, idx) => {
    if (cnt > bestMonthCount) {
      bestMonthCount = cnt;
      bestMonthIdx = idx;
    }
  });

  // 最も集中できた曜日
  const weekdayLabels = ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'];
  const weekdayShort = ['日', '月', '火', '水', '木', '金', '土'];
  let bestWeekdayIdx = 0;
  let bestWeekdayCount = 0;
  weekdayCounts.forEach((cnt, idx) => {
    if (cnt > bestWeekdayCount) {
      bestWeekdayCount = cnt;
      bestWeekdayIdx = idx;
    }
  });

  // 年間最長連続ストリーク＆1日最高記録の算出
  const sortedDates = Array.from(activeDatesSet).sort();
  let longestStreak = 0;
  let currentStreak = 0;
  let prevDateObj = null;

  sortedDates.forEach((dStr) => {
    const [y, m, d] = dStr.split('-').map(Number);
    const cur = new Date(y, m - 1, d);
    if (prevDateObj) {
      const diffDays = Math.round((cur - prevDateObj) / (1000 * 60 * 60 * 24));
      currentStreak = diffDays === 1 ? currentStreak + 1 : 1;
    } else {
      currentStreak = 1;
    }
    if (currentStreak > longestStreak) longestStreak = currentStreak;
    prevDateObj = cur;
  });

  let bestDayStr = null;
  let bestDayCount = 0;
  Object.entries(dailyCountMap).forEach(([dStr, cnt]) => {
    if (cnt > bestDayCount) {
      bestDayCount = cnt;
      bestDayStr = dStr;
    }
  });

  // 学習ボリュームランク称号
  let learnerTierLabel = 'CURIOUS EXPLORER';
  let learnerPercentileText = '着実に知識を広げる探究者';
  if (totalAnswers >= 10000) {
    learnerTierLabel = 'TOP 1% GRAND MASTER';
    learnerPercentileText = '全学習者の中でもトップ1%級の圧倒的演習量！';
  } else if (totalAnswers >= 3000) {
    learnerTierLabel = 'TOP 5% ELITE SCHOLAR';
    learnerPercentileText = '上位5%に入る驚異の学習ボリュームです！';
  } else if (totalAnswers >= 1000) {
    learnerTierLabel = 'TOP 15% DEDICATED LEARNER';
    learnerPercentileText = '上位15%の努力家！確かな実力が定着しています。';
  } else if (totalAnswers >= 200) {
    learnerTierLabel = 'RISING CHALLENGER';
    learnerPercentileText = '素晴らしいペースで学習習慣が育っています！';
  }

  // 最もやり込んだ単語帳 TOP3
  const topDecks = Object.values(deckMap)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((d) => ({
      ...d,
      acc: d.count > 0 ? Math.round((d.correct / d.count) * 100) : 0
    }));

  // 学習スタイル称号判定
  const bandsArr = [
    { key: 'morning', label: '朝（5時〜11時）', count: bandCounts.morning, icon: '🌅', title: '朝活の開拓者タイプ', desc: '朝の澄んだ頭で知識を吸収する、理想的な朝型学習スタイルです！' },
    { key: 'afternoon', label: '日中（12時〜16時）', count: bandCounts.afternoon, icon: '☀️', title: '昼下がりの実践派タイプ', desc: 'スキマ時間や日中の集中力を活かして着実に積み上げるスタイルです！' },
    { key: 'evening', label: '夕方〜夜（17時〜21時）', count: bandCounts.evening, icon: '🌆', title: '夕暮れの努力家タイプ', desc: '1日の終わりにしっかり復習して記憶を定着させる王道スタイルです！' },
    { key: 'night', label: '深夜（22時〜4時）', count: bandCounts.night, icon: '🦉', title: '真夜中の集中フクロウタイプ', desc: '静かな夜に驚異の集中力を発揮する、まさに Stay Curious! の象徴です！' }
  ];
  bandsArr.sort((a, b) => b.count - a.count);
  const topBand = bandsArr[0];
  let persona = topBand;

  if (longestStreak >= 14 && totalAnswers >= 300) {
    persona = {
      key: 'streak',
      icon: '🔥',
      title: '鉄壁のストリーク職人タイプ',
      desc: `最長${longestStreak}日連続達成！毎日の習慣化を武器にする最強の学習者です。`
    };
  } else if (accuracy >= 92 && totalAnswers >= 200) {
    persona = {
      key: 'precision',
      icon: '🎯',
      title: '精密スナイパータイプ',
      desc: `年間正答率 ${accuracy}%！一問一問を確実に仕留める圧倒的な定着力の持ち主です。`
    };
  } else if (totalAnswers === 0) {
    persona = {
      key: 'starter',
      icon: '🌱',
      title: '好奇心の芽生えタイプ',
      desc: '来年に向けて知識の種をまく準備は万端！最初の一歩を応援します。'
    };
  }

  // 獲得済みバッジをレア度（頑張らないと取れない順）に降順ソート
  const unlockedAll = (evaluatedBadges || [])
    .filter((b) => b.isUnlocked)
    .map((b) => {
      const rarity = getBadgeRarityInfo(b);
      return {
        ...b,
        rarityScore: rarity.score,
        rarityMeta: rarity.badgeMeta
      };
    })
    .sort((a, b) => b.rarityScore - a.rarityScore);

  // 今年獲得したバッジ数（earnedDate の年が targetYear と一致するもの）
  const yearEarnedBadges = unlockedAll.filter((b) => {
    const dStr = String(b.earnedDate || b.unlockedAt || '');
    return dStr.startsWith(String(targetYear));
  });

  const bookCount = Math.max(1, Math.round(totalAnswers / 150));
  const funFact = totalAnswers >= 100
    ? `問題集およそ ${bookCount} 冊分（計 ${uniqueCardsSet.size.toLocaleString()} 種類のカード）を制覇！`
    : '1問1問の積み重ねが、確かな力に変わっています！';

  return {
    year: targetYear,
    totalAnswers,
    totalCorrect,
    accuracy,
    totalTimeMs,
    avgSec,
    uniqueCardsCount: uniqueCardsSet.size,
    revengedCount: revengedSet.size,
    activeDays: activeDatesSet.size,
    longestStreak,
    bestDayStr,
    bestDayCount,
    learnerTierLabel,
    learnerPercentileText,
    monthlyCounts,
    bestMonthIdx,
    bestMonthCount,
    weekdayCounts,
    weekdayShort,
    bestWeekdayLabel: weekdayLabels[bestWeekdayIdx],
    bestWeekdayCount,
    topBandLabel: topBand.label,
    topDecks,
    persona,
    unlockedAllBadges: unlockedAll,
    yearEarnedCount: yearEarnedBadges.length,
    funFact
  };
}

/**
 * アニメーション用CSSを1度だけ注入
 */
function ensureWrappedAnimationStyles() {
  if (document.getElementById('sc-wrapped-anim-styles')) return;
  const style = document.createElement('style');
  style.id = 'sc-wrapped-anim-styles';
  style.textContent = `
    @keyframes sc-w-pop-up {
      0% { opacity: 0; transform: translateY(24px) scale(0.95); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes sc-w-scale-burst {
      0% { opacity: 0; transform: scale(0.55) rotate(-6deg); }
      70% { opacity: 1; transform: scale(1.06) rotate(1.5deg); }
      100% { opacity: 1; transform: scale(1) rotate(0deg); }
    }
    @keyframes sc-w-bar-grow {
      0% { transform: scaleY(0.05); opacity: 0.3; }
      100% { transform: scaleY(1); opacity: 1; }
    }
    @keyframes sc-w-aurora {
      0% { transform: translate(-12%, -10%) rotate(0deg) scale(1); }
      50% { transform: translate(10%, 12%) rotate(180deg) scale(1.18); }
      100% { transform: translate(-12%, -10%) rotate(360deg) scale(1); }
    }
    @keyframes sc-w-spin-slow {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes sc-w-float {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-7px); }
    }
    .w-anim-item {
      opacity: 0;
      animation: sc-w-pop-up 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .w-anim-burst {
      opacity: 0;
      animation: sc-w-scale-burst 0.65s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
    }
    .w-anim-bar {
      transform-origin: bottom;
      animation: sc-w-bar-grow 0.7s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    .w-aurora-blob {
      animation: sc-w-aurora 16s linear infinite;
    }
    .w-spin-aura {
      animation: sc-w-spin-slow 12s linear infinite;
    }
    .w-float {
      animation: sc-w-float 3s ease-in-out infinite;
    }
  `;
  document.head.appendChild(style);
}

/**
 * 全画面ストーリーズモーダルを開く
 */
export function openYearWrappedModal(statsData) {
  ensureWrappedAnimationStyles();

  const existing = document.getElementById('sc-year-wrapped-modal');
  if (existing) existing.remove();

  const userProf = getCurrentUserProfileData();
  const userName = escapeHtml(userProf.display_name || state.currentUser?.email?.split('@')[0] || '学習者');
  const y = statsData.year;
  const maxMonthVal = Math.max(1, ...statsData.monthlyCounts);
  const maxWeekdayVal = Math.max(1, ...statsData.weekdayCounts);

  const topRarityBadge = statsData.unlockedAllBadges[0] || null;
  const runnerUpBadges = statsData.unlockedAllBadges.slice(1, 4);

  const slides = [
    // Slide 0: オープニング
    {
      bg: 'from-slate-950 via-indigo-950 to-purple-950',
      duration: 5000,
      html: `
        <div class="flex-1 flex flex-col items-center justify-center text-center px-6 space-y-6">
          <div class="w-anim-item inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/10 border border-white/20 text-amber-300 text-xs font-extrabold tracking-widest uppercase" style="animation-delay: 0.05s">
            ✨ ${y} YEAR IN REVIEW
          </div>
          <div class="w-anim-burst text-7xl w-float" style="animation-delay: 0.18s">🦉🎁</div>
          <div class="space-y-3">
            <h2 class="w-anim-item text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight" style="animation-delay: 0.3s">
              ${userName} さんの<br><span class="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-pink-300 to-indigo-300">${y}年 学習まとめ</span>
            </h2>
            <p class="w-anim-item text-sm text-indigo-200 max-w-xs mx-auto leading-relaxed" style="animation-delay: 0.45s">
              1年間で積み重ねた好奇心の軌跡を、特別なストーリーで振り返りましょう。
            </p>
          </div>
          <p class="w-anim-item text-[11px] font-bold text-white/50 pt-4" style="animation-delay: 0.6s">
            タップで次へ ・ 長押しで一時停止
          </p>
        </div>
      `
    },
    // Slide 1: 総学習量＆スピード
    {
      bg: 'from-indigo-950 via-blue-900 to-cyan-950',
      duration: 6000,
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-4">
          <div class="w-anim-item space-y-1" style="animation-delay: 0.05s">
            <p class="text-xs font-extrabold text-cyan-300 tracking-wider uppercase">TOTAL EFFORT</p>
            <h3 class="text-2xl font-black text-white">${y}年に解いた問題数</h3>
          </div>
          <div class="w-anim-burst bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-5 text-center space-y-1.5" style="animation-delay: 0.18s">
            <p class="text-5xl sm:text-6xl font-black text-white tabular-nums tracking-tight">
              <span data-count-to="${statsData.totalAnswers}">0</span><span class="text-xl font-extrabold text-cyan-300 ml-1">問</span>
            </p>
            <p class="text-xs font-bold text-cyan-100">
              正答数 <span data-count-to="${statsData.totalCorrect}">0</span>問 ・ 正答率 <span data-count-to="${statsData.accuracy}">0</span>%
            </p>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-3.5" style="animation-delay: 0.3s">
              <p class="text-[11px] font-bold text-indigo-200">⏱ 累計学習時間</p>
              <p class="text-base font-black text-white mt-1 tabular-nums">${formatDurationJp(statsData.totalTimeMs)}</p>
            </div>
            <div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-3.5" style="animation-delay: 0.38s">
              <p class="text-[11px] font-bold text-indigo-200">⚡ 平均解答テンポ</p>
              <p class="text-base font-black text-cyan-300 mt-1 tabular-nums">${statsData.avgSec ? `${statsData.avgSec}秒 / 問` : '計測中'}</p>
            </div>
            <div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-3.5" style="animation-delay: 0.46s">
              <p class="text-[11px] font-bold text-indigo-200">📅 学習した日数</p>
              <p class="text-base font-black text-white mt-1 tabular-nums"><span data-count-to="${statsData.activeDays}">0</span>日</p>
            </div>
            <div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-3.5" style="animation-delay: 0.54s">
              <p class="text-[11px] font-bold text-indigo-200">🔥 1日の最高記録</p>
              <p class="text-base font-black text-amber-300 mt-1 tabular-nums"><span data-count-to="${statsData.bestDayCount}">0</span>問</p>
              ${statsData.bestDayStr ? `<p class="text-[10px] text-white/60">${statsData.bestDayStr}</p>` : ''}
            </div>
          </div>
          <div class="w-anim-item bg-cyan-500/20 border border-cyan-300/30 rounded-2xl p-3 text-center" style="animation-delay: 0.62s">
            <p class="text-xs font-extrabold text-cyan-100">📚 ${escapeHtml(statsData.funFact)}</p>
          </div>
        </div>
      `
    },
    // Slide 2: 12ヶ月アクティビティグラフ＆MVP月
    {
      bg: 'from-sky-950 via-indigo-950 to-slate-900',
      duration: 6000,
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-5">
          <div class="w-anim-item space-y-1" style="animation-delay: 0.05s">
            <p class="text-xs font-extrabold text-sky-300 tracking-wider uppercase">MONTHLY RHYTHM</p>
            <h3 class="text-2xl font-black text-white">12ヶ月の学習リズム</h3>
          </div>

          <div class="w-anim-burst bg-gradient-to-r from-amber-400/25 to-sky-400/20 border border-amber-300/45 rounded-2xl p-4 flex items-center justify-between" style="animation-delay: 0.18s">
            <div>
              <p class="text-[11px] font-extrabold text-amber-300">🏆 最も頑張った MVP月</p>
              <p class="text-3xl font-black text-white mt-0.5">${statsData.bestMonthIdx + 1}月</p>
            </div>
            <div class="text-right">
              <p class="text-2xl font-black text-amber-300 tabular-nums"><span data-count-to="${statsData.bestMonthCount}">0</span><span class="text-xs ml-0.5">問</span></p>
              <p class="text-[10px] text-white/70">月間ベスト記録</p>
            </div>
          </div>

          <div class="w-anim-item bg-white/10 border border-white/15 rounded-3xl p-4 pt-6" style="animation-delay: 0.3s">
            <div class="h-36 flex items-end justify-between gap-1.5">
              ${statsData.monthlyCounts.map((cnt, idx) => {
                const hPct = cnt > 0 ? Math.max(10, Math.round((cnt / maxMonthVal) * 100)) : 4;
                const isBest = idx === statsData.bestMonthIdx && cnt > 0;
                const delay = (0.35 + idx * 0.04).toFixed(2);
                return `
                  <div class="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span class="text-[9px] font-bold ${isBest ? 'text-amber-300' : 'text-white/60'} tabular-nums">${cnt > 0 ? cnt : ''}</span>
                    <div class="w-full rounded-t-md w-anim-bar ${isBest ? 'bg-gradient-to-t from-amber-500 to-yellow-300 shadow-md shadow-amber-400/30' : cnt > 0 ? 'bg-sky-400/80' : 'bg-white/10'}"
                      style="height: ${hPct}%; animation-delay: ${delay}s"></div>
                    <span class="text-[10px] font-extrabold ${isBest ? 'text-amber-300' : 'text-white/75'}">${idx + 1}月</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `
    },
    // Slide 3: ゴールデンタイム＆得意な曜日分析
    {
      bg: 'from-violet-950 via-purple-900 to-indigo-950',
      duration: 5800,
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-5">
          <div class="w-anim-item space-y-1" style="animation-delay: 0.05s">
            <p class="text-xs font-extrabold text-violet-300 tracking-wider uppercase">GOLDEN SCHEDULE</p>
            <h3 class="text-2xl font-black text-white">あなたの黄金タイム</h3>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="w-anim-item bg-white/10 border border-white/20 rounded-2xl p-4" style="animation-delay: 0.18s">
              <p class="text-[11px] font-bold text-violet-200">📆 一番強い曜日</p>
              <p class="text-xl font-black text-amber-300 mt-1">${statsData.bestWeekdayLabel}</p>
              <p class="text-[11px] text-white/70 mt-0.5 tabular-nums">計 <span data-count-to="${statsData.bestWeekdayCount}">0</span>問</p>
            </div>
            <div class="w-anim-item bg-white/10 border border-white/20 rounded-2xl p-4" style="animation-delay: 0.28s">
              <p class="text-[11px] font-bold text-violet-200">⏰ 集中時間帯</p>
              <p class="text-sm font-black text-white mt-1 leading-snug">${statsData.topBandLabel}</p>
            </div>
          </div>

          <div class="w-anim-item bg-white/10 border border-white/15 rounded-3xl p-4 space-y-3" style="animation-delay: 0.36s">
            <p class="text-xs font-extrabold text-violet-200">曜日別アクティビティバランス</p>
            <div class="grid grid-cols-7 gap-2 items-end h-28 pt-2">
              ${statsData.weekdayCounts.map((cnt, idx) => {
                const hPct = cnt > 0 ? Math.max(12, Math.round((cnt / maxWeekdayVal) * 100)) : 6;
                const isTop = cnt === statsData.bestWeekdayCount && cnt > 0;
                const delay = (0.4 + idx * 0.05).toFixed(2);
                return `
                  <div class="flex flex-col items-center gap-1.5 h-full justify-end">
                    <div class="w-full rounded-lg w-anim-bar ${isTop ? 'bg-gradient-to-t from-pink-500 to-amber-300' : cnt > 0 ? 'bg-violet-400/75' : 'bg-white/10'}"
                      style="height: ${hPct}%; animation-delay: ${delay}s"></div>
                    <span class="text-xs font-black ${isTop ? 'text-amber-300' : 'text-white/80'}">${statsData.weekdayShort[idx]}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `
    },
    // Slide 4: リベンジ＆定着力・ランク評価
    {
      bg: 'from-rose-950 via-amber-950 to-slate-950',
      duration: 5800,
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-5">
          <div class="w-anim-item space-y-1" style="animation-delay: 0.05s">
            <p class="text-xs font-extrabold text-amber-300 tracking-wider uppercase">MASTERY & GRIT</p>
            <h3 class="text-2xl font-black text-white">粘り強さと記憶の定着</h3>
          </div>

          <div class="w-anim-burst bg-gradient-to-br from-amber-400/20 via-rose-500/20 to-purple-500/20 border border-amber-300/40 rounded-3xl p-5 text-center space-y-2" style="animation-delay: 0.18s">
            <span class="inline-block px-3 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[10px] font-black tracking-wider">
              ${statsData.learnerTierLabel}
            </span>
            <p class="text-base sm:text-lg font-black text-white pt-1">${escapeHtml(statsData.learnerPercentileText)}</p>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-4" style="animation-delay: 0.32s">
              <p class="text-[11px] font-bold text-rose-200">🔥 苦手リベンジ克服</p>
              <p class="text-2xl font-black text-amber-300 mt-1 tabular-nums"><span data-count-to="${statsData.revengedCount}">0</span><span class="text-xs ml-0.5">問</span></p>
              <p class="text-[10px] text-white/65 mt-0.5">間違えた問題を解き直して正解</p>
            </div>
            <div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-4" style="animation-delay: 0.42s">
              <p class="text-[11px] font-bold text-rose-200">🃏 触れたカード種類</p>
              <p class="text-2xl font-black text-white mt-1 tabular-nums"><span data-count-to="${statsData.uniqueCardsCount}">0</span><span class="text-xs ml-0.5">枚</span></p>
              <p class="text-[10px] text-white/65 mt-0.5">幅広い知識を吸収</p>
            </div>
          </div>
        </div>
      `
    },
    // Slide 5: やり込んだ単語帳 TOP3
    {
      bg: 'from-emerald-950 via-teal-900 to-slate-900',
      duration: 6000,
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-5">
          <div class="w-anim-item space-y-1" style="animation-delay: 0.05s">
            <p class="text-xs font-extrabold text-emerald-300 tracking-wider uppercase">TOP DECKS</p>
            <h3 class="text-2xl font-black text-white">${y}年 最もやり込んだセット</h3>
          </div>
          ${statsData.topDecks.length === 0
            ? `<div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-6 text-center text-sm text-emerald-100" style="animation-delay: 0.2s">今年はまだ演習記録がありません。新しい単語帳でスタートしよう！</div>`
            : `<div class="space-y-3">
                ${statsData.topDecks.map((d, idx) => {
                  const medals = ['👑', '🥈', '🥉'];
                  const cardCls = idx === 0
                    ? 'bg-gradient-to-r from-amber-400/25 to-emerald-400/20 border-amber-300/50 scale-[1.02]'
                    : 'bg-white/10 border-white/15';
                  const delay = (0.18 + idx * 0.14).toFixed(2);
                  return `
                    <div class="w-anim-item rounded-2xl border p-4 ${cardCls} flex items-center justify-between gap-3" style="animation-delay: ${delay}s">
                      <div class="flex items-center gap-3 min-w-0">
                        <span class="text-2xl shrink-0">${medals[idx] || '🏅'}</span>
                        <div class="min-w-0">
                          <p class="text-[10px] font-extrabold text-emerald-300">第${idx + 1}位</p>
                          <p class="text-sm font-black text-white truncate">${escapeHtml(d.title)}</p>
                          <p class="text-[11px] text-emerald-100/80">正答率 ${d.acc}%</p>
                        </div>
                      </div>
                      <span class="text-base font-black text-white tabular-nums shrink-0"><span data-count-to="${d.count}">0</span>問</span>
                    </div>
                  `;
                }).join('')}
              </div>`
          }
        </div>
      `
    },
    // Slide 6: 学習スタイル診断
    {
      bg: 'from-purple-950 via-fuchsia-900 to-rose-900',
      duration: 6000,
      html: `
        <div class="flex-1 flex flex-col justify-center text-center px-6 space-y-6">
          <div class="w-anim-item space-y-1" style="animation-delay: 0.05s">
            <p class="text-xs font-extrabold text-pink-300 tracking-wider uppercase">YOUR STUDY STYLE</p>
            <h3 class="text-xl font-black text-white">あなたの${y}年 学習タイプ</h3>
          </div>
          <div class="w-anim-burst bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 space-y-3" style="animation-delay: 0.2s">
            <div class="text-6xl w-float">${statsData.persona.icon}</div>
            <h4 class="text-2xl font-black text-amber-300">${escapeHtml(statsData.persona.title)}</h4>
            <p class="text-xs sm:text-sm text-pink-100 leading-relaxed">${escapeHtml(statsData.persona.desc)}</p>
          </div>
          <div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-4 flex items-center justify-around" style="animation-delay: 0.38s">
            <div>
              <p class="text-[11px] font-bold text-pink-200">年間最長連続記録</p>
              <p class="text-2xl font-black text-white tabular-nums mt-0.5"><span data-count-to="${statsData.longestStreak}">0</span><span class="text-xs ml-0.5">日連続</span></p>
            </div>
            <div class="w-px h-10 bg-white/20"></div>
            <div>
              <p class="text-[11px] font-bold text-pink-200">学習した日数</p>
              <p class="text-2xl font-black text-white tabular-nums mt-0.5"><span data-count-to="${statsData.activeDays}">0</span><span class="text-xs ml-0.5">日</span></p>
            </div>
          </div>
        </div>
      `
    },
    // Slide 7: 獲得した実績メダル（レア度順特大表示 ＋ 全獲得メダル一覧ボタン）
    {
      bg: 'from-amber-950 via-orange-950 to-slate-950',
      duration: 7500,
      html: `
        <div class="flex-1 flex flex-col justify-center px-5 space-y-3.5">
          <div class="w-anim-item space-y-0.5 text-center" style="animation-delay: 0.05s">
            <p class="text-[11px] font-extrabold text-amber-300 tracking-wider uppercase">RAREST ACHIEVEMENTS</p>
            <h3 class="text-xl font-black text-white">最もレアな獲得メダル</h3>
            <p class="text-[11px] text-amber-100/80">
              全 <span class="font-black text-amber-300">${statsData.unlockedAllBadges.length}</span> 個獲得中${statsData.yearEarnedCount > 0 ? `（今年 ${statsData.yearEarnedCount}個達成）` : ''}
            </p>
          </div>

          ${!topRarityBadge
            ? `<div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-6 text-center text-sm text-amber-100" style="animation-delay: 0.2s">学習を続けて最初のメダルを獲得しよう！</div>`
            : `
              <!-- レア度 No.1 特大ヒーローメダル -->
              <div class="w-anim-burst relative rounded-3xl bg-gradient-to-br from-amber-400/25 via-orange-500/20 to-purple-500/20 border border-amber-300/50 p-4 text-center space-y-1.5 overflow-hidden" style="animation-delay: 0.18s">
                <div class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[9px] font-black tracking-wider ${topRarityBadge.rarityMeta.cls}">
                  👑 MOST RARE • ${topRarityBadge.rarityMeta.label}
                </div>
                <div class="relative w-24 h-24 mx-auto flex items-center justify-center my-1">
                  <div class="absolute inset-0 rounded-full bg-gradient-to-tr from-amber-400/40 via-yellow-200/20 to-pink-400/40 blur-md w-spin-aura"></div>
                  <div class="relative z-10 w-float">
                    ${scopeSvgIds(renderBadgeMedalSvg({
                      id: topRarityBadge.id,
                      symbolKey: topRarityBadge.symbolKey,
                      rank: topRarityBadge.rank,
                      numberText: topRarityBadge.numberText,
                      isUnlocked: true,
                      sizeClass: 'w-22 h-22'
                    }))}
                  </div>
                </div>
                <h4 class="text-base font-black text-white">${escapeHtml(topRarityBadge.title)}</h4>
                <p class="text-[11px] text-amber-100/85 line-clamp-1">${escapeHtml(topRarityBadge.desc)}</p>
              </div>

              <!-- レア度 2〜4位 サブメダル -->
              ${runnerUpBadges.length > 0 ? `
                <div class="grid grid-cols-3 gap-2">
                  ${runnerUpBadges.map((b, i) => `
                    <div class="w-anim-item bg-white/10 border border-white/15 rounded-2xl p-2.5 text-center space-y-1" style="animation-delay: ${(0.32 + i * 0.08).toFixed(2)}s">
                      <div class="flex justify-center">
                        ${scopeSvgIds(renderBadgeMedalSvg({
                          id: b.id,
                          symbolKey: b.symbolKey,
                          rank: b.rank,
                          numberText: b.numberText,
                          isUnlocked: true,
                          sizeClass: 'w-12 h-12'
                        }))}
                      </div>
                      <p class="text-[10px] font-black text-white truncate">${escapeHtml(b.title)}</p>
                    </div>
                  `).join('')}
                </div>
              ` : ''}

              <!-- 獲得した全メダル一覧を開くボタン -->
              <div class="w-anim-item pt-0.5 relative z-30" style="animation-delay: 0.52s">
                <button type="button" id="sc-wrapped-open-all-medals-btn"
                  class="w-full py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-amber-300/40 text-amber-200 font-black text-xs transition flex items-center justify-center gap-1.5 cursor-pointer">
                  🏅 獲得した全メダルを見る（全${statsData.unlockedAllBadges.length}個）
                </button>
              </div>
            `
          }
        </div>
      `
    },
    // Slide 8: シェア用サマリーカード
    {
      bg: 'from-slate-950 via-indigo-950 to-slate-900',
      duration: 0,
      html: `
        <div class="flex-1 flex flex-col justify-center px-5 space-y-4">
          <div id="sc-wrapped-share-card" class="w-anim-burst rounded-3xl bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-600 p-5 text-white shadow-2xl border border-white/25 space-y-3" style="animation-delay: 0.1s">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-black tracking-widest uppercase bg-black/25 px-2.5 py-1 rounded-full shrink-0">
                🦉 Stay Curious! ${y}
              </span>
              <span class="text-xs font-extrabold text-amber-200 truncate">${statsData.persona.icon} ${escapeHtml(statsData.persona.title)}</span>
            </div>
            <div>
              <p class="text-xs text-white/80 font-bold">${userName} の${y}年学習記録</p>
              <p class="text-4xl font-black tracking-tight tabular-nums mt-0.5">
                ${statsData.totalAnswers.toLocaleString()}<span class="text-base font-extrabold ml-1">問解答</span>
              </p>
            </div>
            <div class="grid grid-cols-3 gap-2 bg-black/20 rounded-2xl p-2.5 text-center">
              <div>
                <p class="text-[10px] text-white/75 font-bold">正答率</p>
                <p class="text-base font-black tabular-nums">${statsData.accuracy}%</p>
              </div>
              <div>
                <p class="text-[10px] text-white/75 font-bold">学習日数</p>
                <p class="text-base font-black tabular-nums">${statsData.activeDays}日</p>
              </div>
              <div>
                <p class="text-[10px] text-white/75 font-bold">最長連続</p>
                <p class="text-base font-black tabular-nums">${statsData.longestStreak}日</p>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <div class="bg-white/15 rounded-xl px-3 py-2">
                <p class="text-[10px] text-amber-200 font-bold">🏆 MVP月</p>
                <p class="font-black truncate">${statsData.bestMonthIdx + 1}月（${statsData.bestMonthCount.toLocaleString()}問）</p>
              </div>
              <div class="bg-white/15 rounded-xl px-3 py-2">
                <p class="text-[10px] text-amber-200 font-bold">🏅 獲得メダル</p>
                <p class="font-black truncate">計 ${statsData.unlockedAllBadges.length}個</p>
              </div>
            </div>
            ${statsData.topDecks[0] ? `
              <div class="bg-white/15 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span class="font-bold text-amber-200 shrink-0">👑 No.1セット</span>
                <span class="font-extrabold truncate">${escapeHtml(statsData.topDecks[0].title)}</span>
              </div>
            ` : ''}
          </div>

          <div class="w-anim-item flex flex-col gap-2 pt-1 relative z-30" style="animation-delay: 0.3s">
            <button type="button" id="sc-wrapped-copy-btn"
              class="w-full py-3 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-black text-xs sm:text-sm shadow-lg transition active:scale-[0.98] cursor-pointer">
              📋 記録テキストをコピーしてシェア
            </button>
            <button type="button" id="sc-wrapped-done-btn"
              class="w-full py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition cursor-pointer">
              閉じる
            </button>
          </div>
        </div>
      `
    }
  ];

  let currentIdx = 0;
  let autoProgressRaf = null;
  let slideStartTime = 0;
  let pausedElapsed = 0;
  let isPaused = false;
  let isGalleryOpen = false;

  const modal = document.createElement('div');
  modal.id = 'sc-year-wrapped-modal';
  modal.className = 'fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 select-none';
  modal.innerHTML = `
    <div id="sc-wrapped-stage" class="relative w-full h-full sm:w-[400px] sm:h-[690px] sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col bg-gradient-to-br ${slides[0].bg} transition-colors duration-500 cursor-pointer">
      <!-- 背景オーロラ演出レイヤー -->
      <div class="pointer-events-none absolute -inset-24 opacity-35 overflow-hidden">
        <div class="w-full h-full rounded-full bg-gradient-to-tr from-pink-500/40 via-indigo-400/30 to-amber-300/40 blur-3xl w-aurora-blob"></div>
      </div>

      <!-- 上部プログレスバー -->
      <div class="relative z-30 pt-3.5 px-3.5 flex items-center gap-1">
        ${slides.map((_, i) => `
          <div class="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
            <div data-wrapped-bar="${i}" class="h-full bg-white" style="width: 0%"></div>
          </div>
        `).join('')}
      </div>

      <!-- ヘッダー -->
      <div class="relative z-30 px-4 pt-2.5 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-extrabold text-white/85">🦉 Stay Curious! まとめ</span>
          <span id="sc-wrapped-paused-badge" class="hidden text-[9px] font-black px-1.5 py-0.5 rounded bg-white/20 text-white">II PAUSED</span>
        </div>
        <button type="button" id="sc-wrapped-close-btn"
          class="w-8 h-8 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center text-sm font-bold cursor-pointer">
          ✕
        </button>
      </div>

      <!-- スライド本体 -->
      <div id="sc-wrapped-slide-body" class="relative z-10 flex-1 flex flex-col overflow-y-auto"></div>

      <!-- 下部ナビゲーション -->
      <div id="sc-wrapped-footer-nav" class="relative z-30 px-5 pb-4 pt-2 flex items-center justify-between text-[11px] font-bold text-white/65">
        <button type="button" id="sc-wrapped-prev-btn" class="px-3 py-1.5 rounded-lg hover:bg-white/10 transition invisible cursor-pointer">
          ← 前へ
        </button>
        <span id="sc-wrapped-page-indicator" class="tabular-nums">1 / ${slides.length}</span>
        <button type="button" id="sc-wrapped-next-btn" class="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition cursor-pointer">
          次へ →
        </button>
      </div>

      <!-- 獲得した全メダル一覧オーバーレイ（スライド7から展開） -->
      <div id="sc-wrapped-all-medals-drawer" class="hidden absolute inset-0 z-40 bg-slate-950/95 backdrop-blur-md flex flex-col">
        <div class="px-4 py-3.5 border-b border-white/15 flex items-center justify-between shrink-0">
          <div>
            <h4 class="text-sm font-black text-white">🏅 獲得した全メダル一覧</h4>
            <p class="text-[10px] text-amber-300 font-bold">レア度（獲得難易度）順 ・ 全${statsData.unlockedAllBadges.length}個</p>
          </div>
          <button type="button" id="sc-wrapped-close-medals-btn"
            class="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold cursor-pointer">
            戻る ✕
          </button>
        </div>
        <div class="flex-1 overflow-y-auto p-4 grid grid-cols-2 gap-2.5 content-start">
          ${statsData.unlockedAllBadges.map((b) => `
            <div class="rounded-2xl bg-white/10 border border-white/15 p-3 flex flex-col items-center text-center gap-1.5">
              ${scopeSvgIds(renderBadgeMedalSvg({
                id: b.id,
                symbolKey: b.symbolKey,
                rank: b.rank,
                numberText: b.numberText,
                isUnlocked: true,
                sizeClass: 'w-14 h-14'
              }))}
              <span class="text-[8px] font-black px-2 py-0.5 rounded-full border ${b.rarityMeta.cls}">
                ${b.rarityMeta.label.split('/')[0].trim()}
              </span>
              <p class="text-xs font-black text-white leading-tight line-clamp-1">${escapeHtml(b.title)}</p>
              <p class="text-[10px] text-white/65 line-clamp-2 leading-snug">${escapeHtml(b.desc)}</p>
              ${b.earnedDate ? `<span class="text-[9px] font-bold text-amber-300/90 mt-auto">📅 ${escapeHtml(String(b.earnedDate).replace(/-/g, '/'))}</span>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const stageEl = modal.querySelector('#sc-wrapped-stage');
  const bodyEl = modal.querySelector('#sc-wrapped-slide-body');
  const prevBtn = modal.querySelector('#sc-wrapped-prev-btn');
  const nextBtn = modal.querySelector('#sc-wrapped-next-btn');
  const pageIndicator = modal.querySelector('#sc-wrapped-page-indicator');
  const footerNav = modal.querySelector('#sc-wrapped-footer-nav');
  const pausedBadge = modal.querySelector('#sc-wrapped-paused-badge');
  const medalsDrawer = modal.querySelector('#sc-wrapped-all-medals-drawer');

  // 数値カウントアップアニメーションを実行
  const animateCountUps = () => {
    bodyEl.querySelectorAll('[data-count-to]').forEach((el) => {
      const target = Number(el.dataset.countTo || 0);
      if (target <= 0) {
        el.textContent = '0';
        return;
      }
      const start = performance.now();
      const dur = 950;
      const step = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = Math.round(target * eased).toLocaleString();
        if (t < 1) requestAnimationFrame(step);
        else el.textContent = target.toLocaleString();
      };
      requestAnimationFrame(step);
    });
  };

  // プログレスバーの自動進行ループ
  const stopAutoProgress = () => {
    if (autoProgressRaf) {
      cancelAnimationFrame(autoProgressRaf);
      autoProgressRaf = null;
    }
  };

  const startAutoProgress = () => {
    stopAutoProgress();
    const dur = slides[currentIdx].duration;
    const bars = modal.querySelectorAll('[data-wrapped-bar]');

    bars.forEach((bar, i) => {
      if (i < currentIdx) bar.style.width = '100%';
      else if (i > currentIdx) bar.style.width = '0%';
      else bar.style.width = dur === 0 ? '100%' : '0%';
    });

    if (dur <= 0) return;

    slideStartTime = performance.now() - pausedElapsed;
    const tick = (now) => {
      if (isPaused || isGalleryOpen) {
        autoProgressRaf = requestAnimationFrame(tick);
        return;
      }
      const elapsed = now - slideStartTime;
      const pct = Math.min(100, (elapsed / dur) * 100);
      if (bars[currentIdx]) {
        bars[currentIdx].style.width = `${pct}%`;
      }
      if (pct >= 100) {
        if (currentIdx < slides.length - 1) {
          renderSlide(currentIdx + 1);
        }
      } else {
        autoProgressRaf = requestAnimationFrame(tick);
      }
    };
    autoProgressRaf = requestAnimationFrame(tick);
  };

  const renderSlide = (idx) => {
    currentIdx = Math.max(0, Math.min(slides.length - 1, idx));
    const isLast = currentIdx === slides.length - 1;
    pausedElapsed = 0;
    isPaused = false;
    pausedBadge?.classList.add('hidden');

    stageEl.className = `relative w-full h-full sm:w-[400px] sm:h-[690px] sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col bg-gradient-to-br ${slides[currentIdx].bg} transition-colors duration-500 ${isLast ? '' : 'cursor-pointer'}`;
    bodyEl.innerHTML = slides[currentIdx].html;

    if (pageIndicator) {
      pageIndicator.textContent = `${currentIdx + 1} / ${slides.length}`;
    }
    if (prevBtn) {
      prevBtn.classList.toggle('invisible', currentIdx === 0);
    }
    if (footerNav) {
      footerNav.classList.toggle('hidden', isLast);
    }

    animateCountUps();
    startAutoProgress();

    // スライド7「獲得した全メダルを見る」ボタン
    modal.querySelector('#sc-wrapped-open-all-medals-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      isGalleryOpen = true;
      medalsDrawer?.classList.remove('hidden');
    });

    if (isLast) {
      modal.querySelector('#sc-wrapped-done-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeModal();
      });
      modal.querySelector('#sc-wrapped-copy-btn')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        const topDeckLine = statsData.topDecks[0] ? `\n👑 No.1セット: ${statsData.topDecks[0].title}` : '';
        const rarestLine = topRarityBadge ? `\n🏅 最レア獲得メダル: ${topRarityBadge.title}` : '';
        const shareText = [
          `🦉 Stay Curious! ${y}年の学習まとめ`,
          `📝 年間解答数: ${statsData.totalAnswers.toLocaleString()}問（正答率 ${statsData.accuracy}%）`,
          `📅 学習日数: ${statsData.activeDays}日 / 最長連続: ${statsData.longestStreak}日`,
          `🏆 MVP月: ${statsData.bestMonthIdx + 1}月（${statsData.bestMonthCount.toLocaleString()}問）`,
          `${statsData.persona.icon} 診断タイプ: ${statsData.persona.title}${rarestLine}${topDeckLine}`,
          `#StayCurious`
        ].join('\n');
        try {
          await navigator.clipboard.writeText(shareText);
          const copyBtn = modal.querySelector('#sc-wrapped-copy-btn');
          if (copyBtn) copyBtn.textContent = '✅ クリップボードにコピーしました！';
        } catch (_) {
          alert(shareText);
        }
      });
    }
  };

  const closeModal = () => {
    stopAutoProgress();
    document.removeEventListener('keydown', onKeyDown);
    modal.remove();
  };

  const onKeyDown = (e) => {
    if (isGalleryOpen) {
      if (e.key === 'Escape') {
        isGalleryOpen = false;
        medalsDrawer?.classList.add('hidden');
      }
      return;
    }
    if (e.key === 'Escape') closeModal();
    else if (e.key === 'ArrowRight' || e.key === ' ') renderSlide(currentIdx + 1);
    else if (e.key === 'ArrowLeft') renderSlide(currentIdx - 1);
  };

  // 長押しホールドで一時停止（Spotify / Instagram Stories風）
  let pressTimer = null;
  let wasLongPress = false;

  const handlePressStart = (e) => {
    if (isGalleryOpen || e.target.closest('button')) return;
    wasLongPress = false;
    pressTimer = setTimeout(() => {
      wasLongPress = true;
      isPaused = true;
      pausedElapsed = performance.now() - slideStartTime;
      pausedBadge?.classList.remove('hidden');
    }, 180);
  };

  const handlePressEnd = () => {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
    if (isPaused) {
      isPaused = false;
      slideStartTime = performance.now() - pausedElapsed;
      pausedBadge?.classList.add('hidden');
    }
  };

  stageEl.addEventListener('pointerdown', handlePressStart);
  stageEl.addEventListener('pointerup', handlePressEnd);
  stageEl.addEventListener('pointercancel', handlePressEnd);

  stageEl.addEventListener('click', (e) => {
    if (wasLongPress) {
      wasLongPress = false;
      return;
    }
    if (isGalleryOpen || e.target.closest('button')) return;
    if (currentIdx === slides.length - 1) return;

    const rect = stageEl.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    if (clickX < rect.width * 0.3) {
      renderSlide(currentIdx - 1);
    } else {
      renderSlide(currentIdx + 1);
    }
  });

  modal.querySelector('#sc-wrapped-close-medals-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    isGalleryOpen = false;
    medalsDrawer?.classList.add('hidden');
  });

  prevBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    renderSlide(currentIdx - 1);
  });
  nextBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    renderSlide(currentIdx + 1);
  });
  modal.querySelector('#sc-wrapped-close-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeModal();
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', onKeyDown);

  // 初回スライドを描画開始
  renderSlide(0);
}

/**
 * ホーム画面＆学習レポート画面に期間限定「1年のまとめ」バナーを自動挿入・更新
 */
export function renderYearWrappedBanner(allLogs = [], evaluatedBadges = []) {
  const now = new Date();
  const active = isYearWrappedSeason(now);
  const targetYear = now.getFullYear();

  const homeSubView = document.getElementById('dash-subview-home');
  const statsSubView = document.getElementById('dash-subview-stats');

  if (!active) {
    document.getElementById('sc-home-wrapped-banner')?.remove();
    document.getElementById('sc-stats-wrapped-banner')?.remove();
    return;
  }

  const statsData = buildYearWrappedStats(targetYear, allLogs, evaluatedBadges);

  const createBannerElement = (id) => {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = 'rounded-2xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 p-4 sm:p-5 text-white shadow-md cursor-pointer hover:brightness-105 active:scale-[0.99] transition relative overflow-hidden';
    }
    el.innerHTML = `
      <div class="flex items-center justify-between gap-3 relative z-10">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-2xl shrink-0">
            🎁
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-300 text-slate-900">12月限定</span>
              <span class="text-[11px] font-bold text-white/85">${targetYear}年振り返り</span>
            </div>
            <p class="text-sm sm:text-base font-black truncate mt-0.5">
              ${targetYear}年の学習まとめが届きました！
            </p>
            <p class="text-[11px] text-white/85 truncate">
              年間 ${statsData.totalAnswers.toLocaleString()}問・獲得メダル ${statsData.unlockedAllBadges.length}個の軌跡を見る →
            </p>
          </div>
        </div>
        <span class="px-3 py-2 rounded-xl bg-white text-indigo-700 font-black text-xs shrink-0 shadow-2xs">
          見る ✨
        </span>
      </div>
    `;
    el.onclick = () => openYearWrappedModal(statsData);
    return el;
  };

  if (homeSubView) {
    const banner = createBannerElement('sc-home-wrapped-banner');
    if (!banner.parentElement) {
      homeSubView.insertAdjacentElement('afterbegin', banner);
    }
  }

  if (statsSubView) {
    const banner = createBannerElement('sc-stats-wrapped-banner');
    if (!banner.parentElement) {
      statsSubView.insertAdjacentElement('afterbegin', banner);
    }
  }
}
