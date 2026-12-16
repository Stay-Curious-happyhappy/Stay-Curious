// js/yearWrapped.js
import { escapeHtml } from './config.js';
import { state } from './state.js';
import { getCurrentUserProfileData } from './auth.js';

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
 * 実績バッジのカスタムSVGを生成・取得する（アプリ本体のSVG仕様に対応）
 */
function renderWrappedBadgeSvg(badge, idx = 0) {
  // 1. バッジオブジェクト自体に生SVG文字列が含まれている場合はそれを優先使用
  const rawSvg = badge?.svg || badge?.iconSvg || badge?.badgeSvg || badge?.svgHtml;
  if (typeof rawSvg === 'string' && rawSvg.includes('<svg')) {
    return `<div class="w-12 h-12 mx-auto flex items-center justify-center [&>svg]:w-12 [&>svg]:h-12 drop-shadow-md">${rawSvg}</div>`;
  }

  // 2. 既存SVG要素がDOM内（実績一覧など）に存在すればクローンして再利用
  if (badge?.id) {
    const existingSvg = document.querySelector(`[data-badge-id="${badge.id}"] svg, #badge-icon-${badge.id} svg`);
    if (existingSvg) {
      const cloned = existingSvg.cloneNode(true);
      cloned.classList.remove('w-6', 'h-6', 'w-8', 'h-8', 'w-10', 'h-10');
      cloned.classList.add('w-12', 'h-12', 'mx-auto', 'drop-shadow-md');
      return cloned.outerHTML;
    }
  }

  // 3. フォールバック：アプリデザイン準拠の六角形/ロゼット型カスタムSVGバッジ
  const palettes = [
    { grad1: '#fde047', grad2: '#f59e0b', ring: '#fef08a', core: '#78350f' }, // ゴールド
    { grad1: '#38bdf8', grad2: '#6366f1', ring: '#bae6fd', core: '#1e1b4b' }, // サファイア
    { grad1: '#34d399', grad2: '#059669', ring: '#a7f3d0', core: '#064e3b' }, // エメラルド
    { grad1: '#f472b6', grad2: '#db2777', ring: '#fbcfe8', core: '#831843' }  // ルビー
  ];
  const tier = String(badge?.tier || badge?.rank || '').toLowerCase();
  const p = tier.includes('gold') || tier.includes('legend')
    ? palettes[0]
    : tier.includes('diamond') || tier.includes('platinum')
      ? palettes[1]
      : palettes[idx % palettes.length];

  const uid = `sc-wbadge-${idx}-${Math.floor(Math.random() * 10000)}`;
  const category = String(badge?.category || badge?.type || badge?.id || '').toLowerCase();

  // カテゴリ別の内部シンボルパス
  let symbolPath = `
    <path d="M24 14.5l2.7 5.5 6.1.9-4.4 4.3 1 6.1L24 28.4l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L24 14.5z"
      fill="#ffffff" stroke="${p.core}" stroke-width="1.2" stroke-linejoin="round"/>
  `;
  if (category.includes('streak') || category.includes('day')) {
    // 炎アイコンSVG
    symbolPath = `
      <path d="M24.8 13.5c.4 3.4-1.6 5.4-3.3 7.1-1.4 1.4-2.5 2.7-2.5 4.7 0 2.9 2.3 5.2 5.2 5.2s5.3-2.3 5.3-5.4c0-2.6-1.4-4.7-2.8-6.4-.3 1.4-1.1 2.2-2.1 2.4.7-2.4.6-5.2.2-7.6z"
        fill="#ffffff" stroke="${p.core}" stroke-width="1.2" stroke-linejoin="round"/>
    `;
  } else if (category.includes('accuracy') || category.includes('perfect') || category.includes('master')) {
    // 王冠アイコンSVG
    symbolPath = `
      <path d="M15.5 28.5h17l1.3-9.5-5.1 3.7L24 16.5l-4.7 6.2-5.1-3.7 1.3 9.5zm1.2 2.2h14.6"
        fill="#ffffff" stroke="${p.core}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    `;
  } else if (category.includes('speed') || category.includes('fast') || category.includes('time')) {
    // 稲妻アイコンSVG
    symbolPath = `
      <path d="M25.5 13.5L17 24.5h6.2l-1.2 9.5 9-11.2h-6.3l.8-9.3z"
        fill="#ffffff" stroke="${p.core}" stroke-width="1.2" stroke-linejoin="round"/>
    `;
  }

  return `
    <svg class="w-12 h-12 mx-auto drop-shadow-md" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${uid}" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${p.grad1}"/>
          <stop offset="100%" stop-color="${p.grad2}"/>
        </linearGradient>
      </defs>
      <!-- リボン足 -->
      <path d="M17 34l-3 9 6-2.5L24 43v-8" fill="${p.grad2}" opacity="0.9"/>
      <path d="M31 34l3 9-6-2.5L24 43v-8" fill="${p.grad1}" opacity="0.9"/>
      <!-- 外枠シールド/メダル -->
      <circle cx="24" cy="23" r="16.5" fill="url(#${uid})" stroke="${p.ring}" stroke-width="2.2"/>
      <circle cx="24" cy="23" r="13" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="2.5 2"/>
      ${symbolPath}
    </svg>
  `;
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
  const bandCounts = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  const monthlyCounts = new Array(12).fill(0);

  yearLogs.forEach((l) => {
    const rMs = Number(l.response_time_ms || 0);
    if (rMs > 0 && rMs < 300000) {
      totalTimeMs += rMs;
      timedCount++;
    }

    if (l.card_id) uniqueCardsSet.add(l.card_id);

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

  // 平均解答スピード（秒）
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

  // 今年獲得したバッジ（または現在獲得済みのバッジ）
  const unlockedBadges = (evaluatedBadges || []).filter((b) => b.isUnlocked);
  const yearUnlockedBadges = unlockedBadges.filter((b) => {
    if (!b.unlockedAt) return false;
    return new Date(b.unlockedAt).getFullYear() === targetYear;
  });
  const displayBadges = yearUnlockedBadges.length > 0 ? yearUnlockedBadges : unlockedBadges;

  // ユニーク換算メッセージ
  const bookCount = Math.max(1, Math.round(totalAnswers / 150));
  const funFact = totalAnswers >= 100
    ? `単語帳・問題集およそ ${bookCount} 冊分（計 ${uniqueCardsSet.size.toLocaleString()} 種類のカード）を学習しました！`
    : '1問1問の積み重ねが、確かな力に変わっています！';

  return {
    year: targetYear,
    totalAnswers,
    totalCorrect,
    accuracy,
    totalTimeMs,
    avgSec,
    uniqueCardsCount: uniqueCardsSet.size,
    activeDays: activeDatesSet.size,
    longestStreak,
    bestDayStr,
    bestDayCount,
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
    unlockedTotalCount: unlockedBadges.length,
    yearBadgesCount: displayBadges.length,
    highlightBadges: displayBadges.slice(0, 4),
    funFact
  };
}

/**
 * 全画面ストーリーズモーダルを開く
 */
export function openYearWrappedModal(statsData) {
  const existing = document.getElementById('sc-year-wrapped-modal');
  if (existing) existing.remove();

  const userProf = getCurrentUserProfileData();
  const userName = escapeHtml(userProf.display_name || state.currentUser?.email?.split('@')[0] || '学習者');
  const y = statsData.year;
  const maxMonthVal = Math.max(1, ...statsData.monthlyCounts);
  const maxWeekdayVal = Math.max(1, ...statsData.weekdayCounts);

  const slides = [
    // Slide 0: オープニング
    {
      bg: 'from-slate-950 via-indigo-950 to-purple-950',
      html: `
        <div class="flex-1 flex flex-col items-center justify-center text-center px-6 space-y-6">
          <div class="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/10 border border-white/20 text-amber-300 text-xs font-extrabold tracking-widest uppercase">
            ✨ ${y} YEAR IN REVIEW
          </div>
          <div class="text-7xl animate-bounce">🦉🎁</div>
          <div class="space-y-3">
            <h2 class="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
              ${userName} さんの<br><span class="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-pink-300 to-indigo-300">${y}年 学習まとめ</span>
            </h2>
            <p class="text-sm text-indigo-200 max-w-xs mx-auto leading-relaxed">
              1年間で積み重ねた好奇心の軌跡を、8つのデータで振り返りましょう。
            </p>
          </div>
          <p class="text-[11px] font-bold text-white/50 pt-4">画面をタップして次へ →</p>
        </div>
      `
    },
    // Slide 1: 総学習量＆スピード
    {
      bg: 'from-indigo-900 via-blue-900 to-cyan-900',
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-5">
          <div class="space-y-1">
            <p class="text-xs font-extrabold text-cyan-300 tracking-wider uppercase">TOTAL EFFORT</p>
            <h3 class="text-2xl font-black text-white">${y}年に解いた問題数</h3>
          </div>
          <div class="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-5 text-center space-y-1.5">
            <p class="text-5xl sm:text-6xl font-black text-white tabular-nums tracking-tight">
              ${statsData.totalAnswers.toLocaleString()}<span class="text-xl font-extrabold text-cyan-300 ml-1">問</span>
            </p>
            <p class="text-xs font-bold text-cyan-100">正答数 ${statsData.totalCorrect.toLocaleString()}問 ・ 正答率 ${statsData.accuracy}%</p>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div class="bg-white/10 border border-white/15 rounded-2xl p-3.5">
              <p class="text-[11px] font-bold text-indigo-200">⏱ 累計学習時間</p>
              <p class="text-base font-black text-white mt-1 tabular-nums">${formatDurationJp(statsData.totalTimeMs)}</p>
            </div>
            <div class="bg-white/10 border border-white/15 rounded-2xl p-3.5">
              <p class="text-[11px] font-bold text-indigo-200">⚡ 平均解答テンポ</p>
              <p class="text-base font-black text-cyan-300 mt-1 tabular-nums">${statsData.avgSec ? `${statsData.avgSec}秒 / 問` : '計測中'}</p>
            </div>
            <div class="bg-white/10 border border-white/15 rounded-2xl p-3.5">
              <p class="text-[11px] font-bold text-indigo-200">📅 学習した日数</p>
              <p class="text-base font-black text-white mt-1 tabular-nums">${statsData.activeDays}日</p>
            </div>
            <div class="bg-white/10 border border-white/15 rounded-2xl p-3.5">
              <p class="text-[11px] font-bold text-indigo-200">🔥 1日の最高記録</p>
              <p class="text-base font-black text-amber-300 mt-1 tabular-nums">${statsData.bestDayCount.toLocaleString()}問</p>
              ${statsData.bestDayStr ? `<p class="text-[10px] text-white/60">${statsData.bestDayStr}</p>` : ''}
            </div>
          </div>
          <div class="bg-cyan-500/20 border border-cyan-300/30 rounded-2xl p-3 text-center">
            <p class="text-xs font-extrabold text-cyan-100">📚 ${escapeHtml(statsData.funFact)}</p>
          </div>
        </div>
      `
    },
    // Slide 2: 月別アクティビティグラフ＆MVP月
    {
      bg: 'from-sky-950 via-indigo-950 to-slate-900',
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-5">
          <div class="space-y-1">
            <p class="text-xs font-extrabold text-sky-300 tracking-wider uppercase">MONTHLY RHYTHM</p>
            <h3 class="text-2xl font-black text-white">12ヶ月の学習リズム</h3>
          </div>

          <div class="bg-gradient-to-r from-amber-400/20 to-sky-400/20 border border-amber-300/40 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <p class="text-[11px] font-extrabold text-amber-300">🏆 最も頑張った MVP月</p>
              <p class="text-2xl font-black text-white mt-0.5">${statsData.bestMonthIdx + 1}月</p>
            </div>
            <div class="text-right">
              <p class="text-2xl font-black text-amber-300 tabular-nums">${statsData.bestMonthCount.toLocaleString()}<span class="text-xs ml-0.5">問</span></p>
              <p class="text-[10px] text-white/70">月間ベスト記録</p>
            </div>
          </div>

          <div class="bg-white/10 border border-white/15 rounded-3xl p-4 pt-6">
            <div class="h-36 flex items-end justify-between gap-1.5">
              ${statsData.monthlyCounts.map((cnt, idx) => {
                const hPct = cnt > 0 ? Math.max(10, Math.round((cnt / maxMonthVal) * 100)) : 4;
                const isBest = idx === statsData.bestMonthIdx && cnt > 0;
                return `
                  <div class="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span class="text-[9px] font-bold ${isBest ? 'text-amber-300' : 'text-white/60'} tabular-nums">${cnt > 0 ? cnt : ''}</span>
                    <div class="w-full rounded-t-md transition-all ${isBest ? 'bg-gradient-to-t from-amber-500 to-yellow-300 shadow-md shadow-amber-400/30' : cnt > 0 ? 'bg-sky-400/80' : 'bg-white/10'}" style="height: ${hPct}%"></div>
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
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-5">
          <div class="space-y-1">
            <p class="text-xs font-extrabold text-violet-300 tracking-wider uppercase">GOLDEN SCHEDULE</p>
            <h3 class="text-2xl font-black text-white">あなたの黄金タイム</h3>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="bg-white/10 border border-white/20 rounded-2xl p-4">
              <p class="text-[11px] font-bold text-violet-200">📆 一番強い曜日</p>
              <p class="text-xl font-black text-amber-300 mt-1">${statsData.bestWeekdayLabel}</p>
              <p class="text-[11px] text-white/70 mt-0.5 tabular-nums">計 ${statsData.bestWeekdayCount.toLocaleString()}問</p>
            </div>
            <div class="bg-white/10 border border-white/20 rounded-2xl p-4">
              <p class="text-[11px] font-bold text-violet-200">⏰ 集中時間帯</p>
              <p class="text-sm font-black text-white mt-1 leading-snug">${statsData.topBandLabel}</p>
            </div>
          </div>

          <div class="bg-white/10 border border-white/15 rounded-3xl p-4 space-y-3">
            <p class="text-xs font-extrabold text-violet-200">曜日別アクティビティバランス</p>
            <div class="grid grid-cols-7 gap-2 items-end h-28 pt-2">
              ${statsData.weekdayCounts.map((cnt, idx) => {
                const hPct = cnt > 0 ? Math.max(12, Math.round((cnt / maxWeekdayVal) * 100)) : 6;
                const isTop = cnt === statsData.bestWeekdayCount && cnt > 0;
                return `
                  <div class="flex flex-col items-center gap-1.5 h-full justify-end">
                    <div class="w-full rounded-lg ${isTop ? 'bg-gradient-to-t from-pink-500 to-amber-300' : cnt > 0 ? 'bg-violet-400/75' : 'bg-white/10'}" style="height: ${hPct}%"></div>
                    <span class="text-xs font-black ${isTop ? 'text-amber-300' : 'text-white/80'}">${statsData.weekdayShort[idx]}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `
    },
    // Slide 4: やり込んだ単語帳 TOP3
    {
      bg: 'from-emerald-950 via-teal-900 to-slate-900',
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-5">
          <div class="space-y-1">
            <p class="text-xs font-extrabold text-emerald-300 tracking-wider uppercase">TOP DECKS</p>
            <h3 class="text-2xl font-black text-white">${y}年 最もやり込んだセット</h3>
          </div>
          ${statsData.topDecks.length === 0
            ? `<div class="bg-white/10 border border-white/15 rounded-2xl p-6 text-center text-sm text-emerald-100">今年はまだ演習記録がありません。新しい単語帳でスタートしよう！</div>`
            : `<div class="space-y-3">
                ${statsData.topDecks.map((d, idx) => {
                  const medals = ['👑', '🥈', '🥉'];
                  const cardCls = idx === 0
                    ? 'bg-gradient-to-r from-amber-400/25 to-emerald-400/20 border-amber-300/50 scale-[1.02]'
                    : 'bg-white/10 border-white/15';
                  return `
                    <div class="rounded-2xl border p-4 ${cardCls} flex items-center justify-between gap-3">
                      <div class="flex items-center gap-3 min-w-0">
                        <span class="text-2xl shrink-0">${medals[idx] || '🏅'}</span>
                        <div class="min-w-0">
                          <p class="text-[10px] font-extrabold text-emerald-300">第${idx + 1}位</p>
                          <p class="text-sm font-black text-white truncate">${escapeHtml(d.title)}</p>
                          <p class="text-[11px] text-emerald-100/80">正答率 ${d.acc}%</p>
                        </div>
                      </div>
                      <span class="text-base font-black text-white tabular-nums shrink-0">${d.count.toLocaleString()}問</span>
                    </div>
                  `;
                }).join('')}
              </div>`
          }
        </div>
      `
    },
    // Slide 5: 学習スタイル診断
    {
      bg: 'from-purple-950 via-fuchsia-900 to-rose-900',
      html: `
        <div class="flex-1 flex flex-col justify-center text-center px-6 space-y-6">
          <div class="space-y-1">
            <p class="text-xs font-extrabold text-pink-300 tracking-wider uppercase">YOUR STUDY STYLE</p>
            <h3 class="text-xl font-black text-white">あなたの${y}年 学習タイプ</h3>
          </div>
          <div class="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 space-y-3">
            <div class="text-6xl">${statsData.persona.icon}</div>
            <h4 class="text-2xl font-black text-amber-300">${escapeHtml(statsData.persona.title)}</h4>
            <p class="text-xs sm:text-sm text-pink-100 leading-relaxed">${escapeHtml(statsData.persona.desc)}</p>
          </div>
          <div class="bg-white/10 border border-white/15 rounded-2xl p-4 flex items-center justify-around">
            <div>
              <p class="text-[11px] font-bold text-pink-200">年間最長連続記録</p>
              <p class="text-2xl font-black text-white tabular-nums mt-0.5">${statsData.longestStreak}<span class="text-xs ml-0.5">日連続</span></p>
            </div>
            <div class="w-px h-10 bg-white/20"></div>
            <div>
              <p class="text-[11px] font-bold text-pink-200">学習したカード種</p>
              <p class="text-2xl font-black text-white tabular-nums mt-0.5">${statsData.uniqueCardsCount.toLocaleString()}<span class="text-xs ml-0.5">枚</span></p>
            </div>
          </div>
        </div>
      `
    },
    // Slide 6: 実績バッジハイライト（本物のカスタムSVG描画）
    {
      bg: 'from-amber-950 via-orange-900 to-slate-950',
      html: `
        <div class="flex-1 flex flex-col justify-center px-6 space-y-5">
          <div class="space-y-1 text-center">
            <p class="text-xs font-extrabold text-amber-300 tracking-wider uppercase">ACHIEVEMENTS</p>
            <h3 class="text-2xl font-black text-white">獲得した実績バッジ</h3>
            <p class="text-xs text-amber-100/80">累計 ${statsData.unlockedTotalCount} 個のバッジを解除中！</p>
          </div>
          ${statsData.highlightBadges.length === 0
            ? `<div class="bg-white/10 border border-white/15 rounded-2xl p-6 text-center text-sm text-amber-100">学習を続けて最初のバッジを獲得しよう！</div>`
            : `<div class="grid grid-cols-2 gap-3">
                ${statsData.highlightBadges.map((b, i) => `
                  <div class="bg-white/10 backdrop-blur-xs border border-amber-300/35 rounded-2xl p-4 text-center space-y-2 shadow-inner">
                    ${renderWrappedBadgeSvg(b, i)}
                    <p class="text-xs font-black text-white line-clamp-1">${escapeHtml(b.title || b.name || '実績バッジ')}</p>
                    <p class="text-[10px] text-amber-200/80 line-clamp-2 leading-snug">${escapeHtml(b.description || '')}</p>
                  </div>
                `).join('')}
              </div>`
          }
        </div>
      `
    },
    // Slide 7: シェア用サマリーカード
    {
      bg: 'from-slate-950 via-indigo-950 to-slate-900',
      html: `
        <div class="flex-1 flex flex-col justify-center px-5 space-y-4">
          <div id="sc-wrapped-share-card" class="rounded-3xl bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-600 p-5 text-white shadow-2xl border border-white/25 space-y-3.5">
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
                <p class="text-[10px] text-amber-200 font-bold">📆 黄金の曜日</p>
                <p class="font-black truncate">${statsData.bestWeekdayLabel}</p>
              </div>
            </div>
            ${statsData.topDecks[0] ? `
              <div class="bg-white/15 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span class="font-bold text-amber-200 shrink-0">👑 No.1セット</span>
                <span class="font-extrabold truncate">${escapeHtml(statsData.topDecks[0].title)}</span>
              </div>
            ` : ''}
          </div>

          <div class="flex flex-col gap-2 pt-1 relative z-20">
            <button type="button" id="sc-wrapped-copy-btn"
              class="w-full py-3 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-black text-xs sm:text-sm shadow-lg transition active:scale-[0.98]">
              📋 記録テキストをコピーしてシェア
            </button>
            <button type="button" id="sc-wrapped-done-btn"
              class="w-full py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition">
              閉じる
            </button>
          </div>
        </div>
      `
    }
  ];

  let currentIdx = 0;

  const modal = document.createElement('div');
  modal.id = 'sc-year-wrapped-modal';
  modal.className = 'fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 select-none';
  modal.innerHTML = `
    <div id="sc-wrapped-stage" class="relative w-full h-full sm:w-[400px] sm:h-[680px] sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col bg-gradient-to-br ${slides[0].bg} transition-all duration-300 cursor-pointer">
      <!-- 上部プログレスバー -->
      <div class="relative z-30 pt-3.5 px-3.5 flex items-center gap-1.5">
        ${slides.map((_, i) => `
          <div class="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
            <div data-wrapped-bar="${i}" class="h-full bg-white transition-all duration-300 ${i === 0 ? 'w-full' : 'w-0'}"></div>
          </div>
        `).join('')}
      </div>

      <!-- ヘッダー閉じるボタン -->
      <div class="relative z-30 px-4 pt-2.5 flex items-center justify-between">
        <span class="text-[11px] font-extrabold text-white/80">🦉 Stay Curious! まとめ</span>
        <button type="button" id="sc-wrapped-close-btn"
          class="w-8 h-8 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center text-sm font-bold cursor-pointer">
          ✕
        </button>
      </div>

      <!-- スライド本体 -->
      <div id="sc-wrapped-slide-body" class="relative z-10 flex-1 flex flex-col overflow-y-auto">
        ${slides[0].html}
      </div>

      <!-- 下部ナビゲーションガイド -->
      <div id="sc-wrapped-footer-nav" class="relative z-30 px-5 pb-4 pt-2 flex items-center justify-between text-[11px] font-bold text-white/60">
        <button type="button" id="sc-wrapped-prev-btn" class="px-3 py-1.5 rounded-lg hover:bg-white/10 transition invisible">
          ← 前へ
        </button>
        <span id="sc-wrapped-page-indicator" class="tabular-nums">1 / ${slides.length}</span>
        <button type="button" id="sc-wrapped-next-btn" class="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition">
          次へ →
        </button>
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

  const renderSlide = (idx) => {
    currentIdx = Math.max(0, Math.min(slides.length - 1, idx));
    const isLast = currentIdx === slides.length - 1;

    stageEl.className = `relative w-full h-full sm:w-[400px] sm:h-[680px] sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col bg-gradient-to-br ${slides[currentIdx].bg} transition-all duration-300 ${isLast ? '' : 'cursor-pointer'}`;
    bodyEl.innerHTML = slides[currentIdx].html;

    modal.querySelectorAll('[data-wrapped-bar]').forEach((bar, i) => {
      bar.style.width = i <= currentIdx ? '100%' : '0%';
    });

    if (pageIndicator) {
      pageIndicator.textContent = `${currentIdx + 1} / ${slides.length}`;
    }
    if (prevBtn) {
      prevBtn.classList.toggle('invisible', currentIdx === 0);
    }
    if (footerNav) {
      footerNav.classList.toggle('hidden', isLast);
    }

    if (isLast) {
      modal.querySelector('#sc-wrapped-done-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closeModal();
      });
      modal.querySelector('#sc-wrapped-copy-btn')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        const topDeckLine = statsData.topDecks[0] ? `\n👑 No.1セット: ${statsData.topDecks[0].title}` : '';
        const shareText = [
          `🦉 Stay Curious! ${y}年の学習まとめ`,
          `📝 年間解答数: ${statsData.totalAnswers.toLocaleString()}問（正答率 ${statsData.accuracy}%）`,
          `📅 学習日数: ${statsData.activeDays}日 / 最長連続: ${statsData.longestStreak}日`,
          `🏆 MVP月: ${statsData.bestMonthIdx + 1}月（${statsData.bestMonthCount.toLocaleString()}問）`,
          `${statsData.persona.icon} 診断タイプ: ${statsData.persona.title}${topDeckLine}`,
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
    document.removeEventListener('keydown', onKeyDown);
    modal.remove();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') closeModal();
    else if (e.key === 'ArrowRight' || e.key === ' ') renderSlide(currentIdx + 1);
    else if (e.key === 'ArrowLeft') renderSlide(currentIdx - 1);
  };

  stageEl.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    if (currentIdx === slides.length - 1) return;

    const rect = stageEl.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    if (clickX < rect.width * 0.3) {
      renderSlide(currentIdx - 1);
    } else {
      renderSlide(currentIdx + 1);
    }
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
              年間 ${statsData.totalAnswers.toLocaleString()}問・MVP月 ${statsData.bestMonthIdx + 1}月の軌跡をチェック →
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
