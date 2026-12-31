// js/statsView.js
import { supabaseClient, escapeHtml } from './config.js';
import { state } from './state.js';
import { getCurrentUserProfileData } from './auth.js';
import { showView, switchDashboardSubView } from './router.js';
import { evaluateAllBadgesWithDates, renderBadgesCollectionHtml } from './achievements.js';
import { checkAndCelebrateNewBadges } from './badgeCelebration.js';
import { renderYearWrappedBanner } from './yearWrapped.js';
import { setCachedDeckLogTimes } from './libraryView.js';

// バッジコレクションの現在フィルター状態
let cachedEvaluatedBadges = [];
let currentBadgeFilterGroup = 'all';
let currentBadgeOnlyUnlocked = false;

// 学習レポートのスマホ表示用状態
let currentStatsChartDays = 14;       // 7 | 14
let currentStatsCalMonthOffset = 0;   // 0 (今月) | -1 (先月)
let selectedStatsCalDateStr = null;   // タップ選択中の日付
let cachedStatsChartPayload = null;
let cachedStatsCalPayload = null;

function getLocalDateStr(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function setBadgeFilterGroup(group) {
  currentBadgeFilterGroup = group || 'all';
  rerenderBadgesCollection();
}

export function setBadgeOnlyUnlocked(flag) {
  currentBadgeOnlyUnlocked = Boolean(flag);
  rerenderBadgesCollection();
}

export function setStatsChartDays(days) {
  currentStatsChartDays = Number(days) === 7 ? 7 : 14;
  renderStatsHistoryChart();
}

export function setStatsCalMonthOffset(offset) {
  currentStatsCalMonthOffset = Number(offset);
  renderStatsMonthlyCalendars();
}

/**
 * Supabaseの1,000行上限を回避して全学習ログをページネーション取得する
 */
async function fetchAllUserLearningLogs(uid, maxRows = 25000) {
  const pageSize = 1000;
  let allRows = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const to = from + pageSize - 1;
    const { data, error } = await supabaseClient
      .from('learning_logs')
      .select('card_id, is_correct, reviewed_at, response_time_ms, cards(deck_id, decks(title))')
      .eq('user_id', uid)
      .order('reviewed_at', { ascending: false })
      .range(from, to);
    if (error || !data || data.length === 0) break;
    allRows = allRows.concat(data);
    if (data.length < pageSize) break;
  }
  return allRows;
}

function rerenderBadgesCollection() {
  const achGridEl = document.getElementById('stats-achievements-grid');
  if (!achGridEl) return;
  achGridEl.innerHTML = renderBadgesCollectionHtml(
    cachedEvaluatedBadges,
    currentBadgeFilterGroup,
    currentBadgeOnlyUnlocked
  );
}

function formatStudyDurationShort(ms) {
  if (!ms || ms <= 0) return '0分';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}秒`;
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  return hours > 0 ? `${hours}時間${mins}分` : `${mins}分`;
}

function renderStatsHistoryChart() {
  const chartEl = document.getElementById('stats-14days-chart');
  const scrollWrap = document.getElementById('stats-14days-chart-scroll');
  if (!chartEl || !cachedStatsChartPayload) return;
  const { today, logsCountByDate, dailyGoal } = cachedStatsChartPayload;
  const daysCount = currentStatsChartDays;
  const daysList = [];
  let sumCount = 0;
  for (let offset = -(daysCount - 1); offset <= 0; offset++) {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    const dStr = getLocalDateStr(d);
    const cnt = logsCountByDate[dStr] || 0;
    sumCount += cnt;
    daysList.push({
      date: d,
      dStr,
      cnt,
      isToday: offset === 0,
      isFirstOfMonth: d.getDate() === 1
    });
  }
  const maxVal = Math.max(1, ...daysList.map(x => x.cnt));
  if (daysCount === 14) {
    chartEl.style.minWidth = '500px';
    chartEl.style.gridTemplateColumns = 'repeat(14, minmax(32px, 1fr))';
    chartEl.style.gap = '4px';
  } else {
    chartEl.style.minWidth = '100%';
    chartEl.style.gridTemplateColumns = 'repeat(7, minmax(0, 1fr))';
    chartEl.style.gap = '8px';
  }
  chartEl.innerHTML = daysList.map(item => {
    const hPct = item.cnt === 0 ? 5 : Math.max(12, Math.round((item.cnt / maxVal) * 100));
    const barColor = item.isToday
      ? 'bg-indigo-600 ring-2 ring-indigo-200'
      : item.cnt >= dailyGoal
        ? 'bg-emerald-500'
        : item.cnt > 0
          ? 'bg-indigo-400'
          : 'bg-slate-200';
    const dateLabel = item.isToday
      ? '今日'
      : (item.isFirstOfMonth || daysCount === 7)
        ? `${item.date.getMonth() + 1}/${item.date.getDate()}`
        : `${item.date.getDate()}日`;
    return `
      <div class="flex flex-col items-center justify-end h-full gap-1.5 group" title="${item.dStr}: ${item.cnt}問">
        <span class="text-[10px] sm:text-[11px] font-extrabold ${item.cnt > 0 ? 'text-slate-700' : 'text-transparent'} tabular-nums leading-none">
          ${item.cnt > 0 ? item.cnt : '0'}
        </span>
        <div class="w-full max-w-[22px] sm:max-w-[24px] rounded-t-md ${barColor} transition-all group-hover:brightness-95" style="height: ${hPct}%"></div>
        <span class="text-[10px] font-bold tabular-nums whitespace-nowrap ${item.isToday ? 'text-indigo-600 font-extrabold' : 'text-slate-400'}">
          ${dateLabel}
        </span>
      </div>
    `;
  }).join('');
  const headingEl = document.getElementById('stats-chart-heading');
  const totalEl = document.getElementById('stats-14days-total');
  const avgEl = document.getElementById('stats-14days-avg');
  if (headingEl) headingEl.textContent = `📈 直近${daysCount}日間の学習推移`;
  if (totalEl) totalEl.textContent = `${daysCount}日間合計: ${sumCount.toLocaleString()}問`;
  if (avgEl) avgEl.textContent = `1日平均: ${(sumCount / daysCount).toFixed(1)}問`;
  if (scrollWrap && daysCount === 14) {
    requestAnimationFrame(() => {
      scrollWrap.scrollLeft = scrollWrap.scrollWidth;
    });
  }
}

function updateStatsCalendarDayDetail(dStr) {
  const detailEl = document.getElementById('stats-calendar-day-detail');
  if (!detailEl || !cachedStatsCalPayload || !dStr) return;
  const { logsCountByDate, timeMsByDate, dailyGoal, todayStr } = cachedStatsCalPayload;
  const cnt = logsCountByDate[dStr] || 0;
  const ms = timeMsByDate[dStr] || 0;
  const [y, m, d] = dStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const wLabels = ['日', '月', '火', '水', '木', '金', '土'];
  const isToday = dStr === todayStr;
  const achieved = cnt >= dailyGoal;
  detailEl.innerHTML = `
    <div class="flex items-center gap-2">
      <span class="font-extrabold text-slate-900 tabular-nums">
        ${m}月${d}日（${wLabels[dt.getDay()]}）${isToday ? '・今日' : ''}
      </span>
      ${achieved
        ? '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">🎯 目標達成</span>'
        : cnt > 0
          ? '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">✨ 学習あり</span>'
          : '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-500">記録なし</span>'
      }
    </div>
    <div class="flex items-center gap-3 font-extrabold tabular-nums">
      <span class="text-indigo-700">解答数: ${cnt.toLocaleString()}問</span>
      <span class="text-slate-600">学習時間: ${formatStudyDurationShort(ms)}</span>
    </div>
  `;
}

function renderStatsMonthlyCalendars() {
  const monthlyCalEl = document.getElementById('monthly-activity-calendars');
  if (!monthlyCalEl || !cachedStatsCalPayload) return;
  const { today, todayStr, logsCountByDate, dailyGoal } = cachedStatsCalPayload;
  const safeGoal = Math.max(1, Number(dailyGoal) || 20);
  const dayHeaders = ['日', '月', '火', '水', '木', '金', '土'];
  const monthsHtml = [];
  for (let mOffset = -1; mOffset <= 0; mOffset++) {
    const targetDate = new Date(today.getFullYear(), today.getMonth() + mOffset, 1);
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth();
    const firstWeekday = targetDate.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let monthTotalLogs = 0;
    let activeDaysInMonth = 0;
    const cells = [];
    for (let blank = 0; blank < firstWeekday; blank++) {
      cells.push('<div class="h-11 sm:h-12 rounded-xl bg-transparent"></div>');
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dObj = new Date(year, month, day);
      const dStr = getLocalDateStr(dObj);
      const cnt = logsCountByDate[dStr] || 0;
      monthTotalLogs += cnt;
      if (cnt > 0) activeDaysInMonth++;
      const isToday = dStr === todayStr;
      const isSelected = dStr === selectedStatsCalDateStr;
      const ratio = cnt / safeGoal;
      let cardCls = 'bg-slate-50/80 border-slate-200/70 text-slate-400';
      let countTextCls = 'text-slate-300';
      if (ratio >= 1.0) {
        cardCls = 'bg-indigo-600 border-indigo-700 text-white';
        countTextCls = 'text-indigo-100';
      } else if (ratio >= 0.5) {
        cardCls = 'bg-indigo-200 border-indigo-300 text-indigo-950';
        countTextCls = 'text-indigo-800';
      } else if (cnt >= 1) {
        cardCls = 'bg-indigo-50 border-indigo-200 text-indigo-900';
        countTextCls = 'text-indigo-600';
      }
      const ringCls = isSelected
        ? 'ring-2 ring-amber-500 ring-offset-1 scale-[1.03]'
        : isToday
          ? 'ring-2 ring-slate-900 ring-offset-1'
          : '';
      cells.push(`
        <button type="button" data-stats-cal-date="${dStr}" title="${dStr}: ${cnt}問"
          class="stats-cal-day-cell h-11 sm:h-12 rounded-xl border p-1 flex flex-col justify-between items-center transition tabular-nums cursor-pointer active:scale-95 ${cardCls} ${ringCls}">
          <span class="text-[11px] font-extrabold leading-none">${day}</span>
          <span class="text-[9px] font-bold leading-none ${countTextCls}">${cnt > 0 ? `${cnt}<span class="hidden sm:inline">問</span>` : '-'}</span>
        </button>
      `);
    }
    const mobileVisibilityCls = mOffset === currentStatsCalMonthOffset ? 'block' : 'hidden md:block';
    monthsHtml.push(`
      <div class="${mobileVisibilityCls} bg-slate-50/60 border border-slate-200/80 rounded-2xl p-3 sm:p-3.5 space-y-2.5">
        <div class="flex justify-between items-center px-1 gap-2">
          <span class="text-sm font-extrabold text-slate-900 tabular-nums">${year}年 ${month + 1}月</span>
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-bold text-slate-500 tabular-nums">${activeDaysInMonth}日学習</span>
            <span class="sc-pill sc-pill-accent tabular-nums">計 ${monthTotalLogs}問</span>
          </div>
        </div>
        <div class="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold text-slate-400">
          ${dayHeaders.map((h, i) => `<span class="${i === 0 ? 'text-rose-400' : i === 6 ? 'text-indigo-400' : ''}">${h}</span>`).join('')}
        </div>
        <div class="grid grid-cols-7 gap-1">
          ${cells.join('')}
        </div>
      </div>
    `);
  }
  monthlyCalEl.innerHTML = monthsHtml.join('');
  monthlyCalEl.querySelectorAll('.stats-cal-day-cell').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedStatsCalDateStr = btn.dataset.statsCalDate;
      renderStatsMonthlyCalendars();
      updateStatsCalendarDayDetail(selectedStatsCalDateStr);
    });
  });
  if (selectedStatsCalDateStr) {
    updateStatsCalendarDayDetail(selectedStatsCalDateStr);
  }
}

/**
 * 学習統計・レポート・バッジコレクションの読み込みと描画
 */
export async function loadLearningStats() {
  if (!state.currentUser) return [];
  const uid = state.currentUser.id;
  const [
    { data: myDecksRows },
    logs,
    { count: exactTotalLogsCount },
    { count: exactTotalCorrectCount },
    { data: foldersRows },
    { data: ownedClassesRows },
    { data: joinedClassesRows },
    { data: savedDecksRows }
  ] = await Promise.all([
    supabaseClient.from('decks').select('id, title, visibility, created_at').eq('user_id', uid).order('created_at', { ascending: true }),
    fetchAllUserLearningLogs(uid, 25000),
    supabaseClient.from('learning_logs').select('*', { count: 'exact', head: true }).eq('user_id', uid),
    supabaseClient.from('learning_logs').select('*', { count: 'exact', head: true }).eq('user_id', uid).eq('is_correct', true),
    supabaseClient.from('folders').select('id, created_at').eq('user_id', uid).order('created_at', { ascending: true }),
    supabaseClient.from('classes').select('id, created_at').eq('owner_id', uid).order('created_at', { ascending: true }),
    supabaseClient.from('class_members').select('class_id, joined_at, classes(owner_id, created_at)').eq('user_id', uid),
    supabaseClient.from('saved_decks').select('deck_id, created_at').eq('user_id', uid).order('created_at', { ascending: true })
  ]);
  const myDecksList = myDecksRows || [];
  const createdCount = myDecksList.length;
  const statCreatedEl = document.getElementById('stat-created-decks');
  if (statCreatedEl) statCreatedEl.textContent = createdCount;
  let myCardsAsc = [];
  if (createdCount > 0) {
    const { data: cardsRows } = await supabaseClient
      .from('cards')
      .select('id, created_at')
      .in('deck_id', myDecksList.map(d => d.id))
      .order('created_at', { ascending: true });
    myCardsAsc = cardsRows || [];
  }
  const safeLogs = logs || [];
  const totalLogs = typeof exactTotalLogsCount === 'number' ? exactTotalLogsCount : safeLogs.length;
  const totalCorrect = typeof exactTotalCorrectCount === 'number'
    ? exactTotalCorrectCount
    : safeLogs.filter(l => l.is_correct).length;
  const accText = totalLogs > 0 ? `${Math.round((totalCorrect / totalLogs) * 100)}%` : '--%';

  // 回答時間の集計
  let totalTimeMs = 0;
  let timedLogsCount = 0;
  const timeMsByDate = {};
  const studiedDeckIds = new Set();
  const activeDatesSet = new Set();
  const logsCountByDate = {};
  const latestLogTimeByDeck = {};
  const deckStatsMap = {};
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  const timeBandCounts = { morning: 0, afternoon: 0, evening: 0, night: 0 };

  safeLogs.forEach(log => {
    const dId = log.cards?.deck_id;
    const dTitle = log.cards?.decks?.title;
    const rMs = Number(log.response_time_ms || 0);
    if (rMs > 0) {
      totalTimeMs += rMs;
      timedLogsCount++;
    }
    if (dId) {
      studiedDeckIds.add(dId);
      if (!deckStatsMap[dId]) {
        deckStatsMap[dId] = { id: dId, title: dTitle || '単語帳セット', attempts: 0, correct: 0, timeMs: 0, timedCount: 0 };
      }
      deckStatsMap[dId].attempts++;
      if (log.is_correct) deckStatsMap[dId].correct++;
      if (rMs > 0) {
        deckStatsMap[dId].timeMs += rMs;
        deckStatsMap[dId].timedCount++;
      }
      if (log.reviewed_at) {
        const ts = new Date(log.reviewed_at).getTime();
        if (!latestLogTimeByDeck[dId] || ts > latestLogTimeByDeck[dId]) {
          latestLogTimeByDeck[dId] = ts;
        }
      }
    }
    if (log.reviewed_at) {
      const dt = new Date(log.reviewed_at);
      const dateStr = getLocalDateStr(dt);
      activeDatesSet.add(dateStr);
      logsCountByDate[dateStr] = (logsCountByDate[dateStr] || 0) + 1;
      if (rMs > 0) {
        timeMsByDate[dateStr] = (timeMsByDate[dateStr] || 0) + rMs;
      }
      weekdayCounts[dt.getDay()]++;
      const h = dt.getHours();
      if (h >= 5 && h < 12) timeBandCounts.morning++;
      else if (h >= 12 && h < 17) timeBandCounts.afternoon++;
      else if (h >= 17 && h < 22) timeBandCounts.evening++;
      else timeBandCounts.night++;
    }
  });

  const statTotalEl = document.getElementById('stat-total-logs');
  const statAccEl = document.getElementById('stat-overall-accuracy');
  if (statTotalEl) statTotalEl.textContent = totalLogs.toLocaleString();
  if (statAccEl) {
    const avgSecText = timedLogsCount > 0 ? ` ・ 平均 ${(totalTimeMs / timedLogsCount / 1000).toFixed(1)}秒/問` : '';
    statAccEl.textContent = `正答率 ${accText}${avgSecText}`;
  }
  const homeTotalEl = document.getElementById('home-total-logs');
  const homeAccEl = document.getElementById('home-accuracy');
  if (homeTotalEl) homeTotalEl.textContent = totalLogs.toLocaleString();
  if (homeAccEl) homeAccEl.textContent = accText;

  // libraryView 側の最近学習時刻マップを更新
  setCachedDeckLogTimes(latestLogTimeByDeck);

  const statStudiedEl = document.getElementById('stat-studied-decks');
  if (statStudiedEl) statStudiedEl.textContent = studiedDeckIds.size;

  // 連続ストリーク計算
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const todayStr = getLocalDateStr(today);
  const yesterdayStr = getLocalDateStr(yesterday);

  // 学習時間サマリーバーをレポート画面へ自動挿入・更新
  const todayTimeMs = timeMsByDate[todayStr] || 0;
  const statsSubView = document.getElementById('dash-subview-stats');
  if (statsSubView && statTotalEl) {
    let timeBanner = document.getElementById('stats-study-time-banner');
    if (!timeBanner) {
      const kpiGrid = statTotalEl.closest('.grid');
      if (kpiGrid) {
        timeBanner = document.createElement('div');
        timeBanner.id = 'stats-study-time-banner';
        timeBanner.className = 'grid grid-cols-3 gap-2.5 sm:gap-3';
        kpiGrid.insertAdjacentElement('afterend', timeBanner);
      }
    }
    if (timeBanner) {
      const avgSec = timedLogsCount > 0 ? `${(totalTimeMs / timedLogsCount / 1000).toFixed(1)}秒` : '--秒';
      timeBanner.innerHTML = `
        <div class="bg-white border border-slate-200/80 rounded-2xl p-2.5 sm:p-3.5 shadow-2xs text-center sm:text-left">
          <p class="text-[10px] sm:text-[11px] font-bold text-slate-400 whitespace-nowrap">
            <span class="sm:hidden">⏱ 今日</span>
            <span class="hidden sm:inline">⏱ 今日の学習時間</span>
          </p>
          <p class="text-sm sm:text-lg font-extrabold text-indigo-700 mt-0.5 tabular-nums whitespace-nowrap">${formatStudyDurationShort(todayTimeMs)}</p>
        </div>
        <div class="bg-white border border-slate-200/80 rounded-2xl p-2.5 sm:p-3.5 shadow-2xs text-center sm:text-left">
          <p class="text-[10px] sm:text-[11px] font-bold text-slate-400 whitespace-nowrap">
            <span class="sm:hidden">📚 累計</span>
            <span class="hidden sm:inline">📚 累計学習時間</span>
          </p>
          <p class="text-sm sm:text-lg font-extrabold text-slate-900 mt-0.5 tabular-nums whitespace-nowrap">${formatStudyDurationShort(totalTimeMs)}</p>
        </div>
        <div class="bg-white border border-slate-200/80 rounded-2xl p-2.5 sm:p-3.5 shadow-2xs text-center sm:text-left">
          <p class="text-[10px] sm:text-[11px] font-bold text-slate-400 whitespace-nowrap">
            <span class="sm:hidden">⚡ 平均速度</span>
            <span class="hidden sm:inline">⚡ 平均回答速度</span>
          </p>
          <p class="text-sm sm:text-lg font-extrabold text-sky-700 mt-0.5 tabular-nums whitespace-nowrap">${avgSec}<span class="text-[10px] sm:text-[11px] font-bold text-slate-400">/問</span></p>
        </div>
      `;
    }
  }

  let streakDays = 0;
  let checkCursor = null;
  if (activeDatesSet.has(todayStr)) checkCursor = new Date(today);
  else if (activeDatesSet.has(yesterdayStr)) checkCursor = new Date(yesterday);
  if (checkCursor) {
    while (activeDatesSet.has(getLocalDateStr(checkCursor))) {
      streakDays++;
      checkCursor.setDate(checkCursor.getDate() - 1);
    }
  }

  // 週の連続記録（Quizlet方式：日曜〜土曜の1週間に1回以上学習していれば継続）
  const getWeekStartStr = (dateObj) => {
    const d = new Date(dateObj);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - d.getDay());
    return getLocalDateStr(d);
  };
  const activeWeeksSet = new Set();
  activeDatesSet.forEach((dStr) => {
    const [y, m, d] = dStr.split('-').map(Number);
    activeWeeksSet.add(getWeekStartStr(new Date(y, m - 1, d)));
  });
  const currentWeekStart = new Date(today);
  currentWeekStart.setDate(currentWeekStart.getDate() - currentWeekStart.getDay());
  const lastWeekStart = new Date(currentWeekStart);
  lastWeekStart.setDate(lastWeekStart.getDate() - 7);
  let streakWeeks = 0;
  let weekCursor = null;
  if (activeWeeksSet.has(getLocalDateStr(currentWeekStart))) {
    weekCursor = new Date(currentWeekStart);
  } else if (activeWeeksSet.has(getLocalDateStr(lastWeekStart))) {
    weekCursor = new Date(lastWeekStart);
  }
  if (weekCursor) {
    while (activeWeeksSet.has(getLocalDateStr(weekCursor))) {
      streakWeeks++;
      weekCursor.setDate(weekCursor.getDate() - 7);
    }
  }

  const statStreakEl = document.getElementById('stat-streak-days');
  const statWeeksEl = document.getElementById('stat-streak-weeks');
  if (statStreakEl) statStreakEl.textContent = streakDays;
  if (statWeeksEl) statWeeksEl.textContent = `（${streakWeeks}週連続）`;
  const homeStreakEl = document.getElementById('home-streak-days');
  if (homeStreakEl) homeStreakEl.textContent = streakDays;

  // 今日の学習進捗率
  const userProf = getCurrentUserProfileData();
  const dailyGoal = Math.max(1, Number(userProf.daily_goal || 20));
  const todaySolved = logsCountByDate[todayStr] || 0;
  const rawGoalPct = Math.round((todaySolved / dailyGoal) * 100);
  const clampedBarPct = Math.min(100, rawGoalPct);
  const statsGoalLabel = document.getElementById('stats-daily-goal-label');
  const statsGoalBar = document.getElementById('stats-daily-goal-bar');
  if (statsGoalLabel) statsGoalLabel.textContent = `${todaySolved} / ${dailyGoal}問 (${rawGoalPct}%)`;
  if (statsGoalBar) {
    statsGoalBar.style.width = `${clampedBarPct}%`;
    statsGoalBar.className = rawGoalPct >= 100
      ? 'h-full bg-emerald-500 rounded-full transition-all duration-500'
      : 'h-full bg-indigo-600 rounded-full transition-all duration-500';
  }

  const homeGoalBar = document.getElementById('home-daily-goal-bar');
  const homeGoalText = document.getElementById('home-daily-goal-text');
  const homeGoalSub = document.getElementById('home-daily-goal-sub');
  const homeGoalPct = document.getElementById('home-daily-goal-pct');
  const homeGoalRing = document.getElementById('home-daily-goal-ring');
  if (homeGoalBar) {
    homeGoalBar.style.width = `${clampedBarPct}%`;
    homeGoalBar.className = rawGoalPct >= 100
      ? 'h-full bg-emerald-500 rounded-full transition-all duration-500'
      : 'h-full bg-indigo-600 rounded-full transition-all duration-500';
  }
  if (homeGoalText) homeGoalText.textContent = `${todaySolved} / ${dailyGoal}問`;
  if (homeGoalPct) homeGoalPct.textContent = `${rawGoalPct}%`;
  if (homeGoalSub) {
    const overCount = todaySolved - dailyGoal;
    if (overCount > 0) {
      homeGoalSub.textContent = `🔥 目標を +${overCount}問 突破中！`;
    } else if (overCount === 0) {
      homeGoalSub.textContent = '🎉 本日の目標をクリアしました！';
    } else {
      homeGoalSub.textContent = `あと ${Math.abs(overCount)}問 で目標達成`;
    }
  }

  if (homeGoalRing) {
    const circumference = 201.06;
    const svgEl = homeGoalRing.closest('svg');
    const ringContainer = svgEl?.parentElement;
    const goalCardEl = ringContainer?.closest('.bg-white') || ringContainer?.parentElement;
    homeGoalRing.classList.remove('transition-all', 'duration-700', 'ease-out');
    homeGoalRing.setAttribute('stroke-dasharray', String(circumference));

    let lapArc = svgEl?.querySelector('#home-daily-goal-lap-arc');
    let tipShadow = svgEl?.querySelector('#home-daily-goal-tip-shadow');
    let tipCap = svgEl?.querySelector('#home-daily-goal-tip-cap');
    if (svgEl) {
      const ns = 'http://www.w3.org/2000/svg';
      if (!lapArc) {
        lapArc = document.createElementNS(ns, 'circle');
        lapArc.id = 'home-daily-goal-lap-arc';
        lapArc.setAttribute('cx', '40');
        lapArc.setAttribute('cy', '40');
        lapArc.setAttribute('r', '32');
        lapArc.setAttribute('stroke-width', '7');
        lapArc.setAttribute('stroke-linecap', 'round');
        lapArc.setAttribute('stroke', 'currentColor');
        lapArc.setAttribute('fill', 'transparent');
        lapArc.setAttribute('stroke-dasharray', String(circumference));
        svgEl.appendChild(lapArc);
      }
      if (!tipShadow) {
        tipShadow = document.createElementNS(ns, 'circle');
        tipShadow.id = 'home-daily-goal-tip-shadow';
        tipShadow.setAttribute('r', '3.9');
        tipShadow.setAttribute('fill', 'rgba(15, 23, 42, 0.36)');
        svgEl.appendChild(tipShadow);
      }
      if (!tipCap) {
        tipCap = document.createElementNS(ns, 'circle');
        tipCap.id = 'home-daily-goal-tip-cap';
        tipCap.setAttribute('r', '3.5');
        tipCap.setAttribute('fill', 'currentColor');
        svgEl.appendChild(tipCap);
      }
    }

    if (ringContainer) {
      let lapPill = ringContainer.querySelector('#home-daily-goal-lap-pill');
      if (rawGoalPct >= 200) {
        if (!lapPill) {
          lapPill = document.createElement('span');
          lapPill.id = 'home-daily-goal-lap-pill';
          lapPill.className = 'absolute -bottom-1.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black shadow-xs tracking-tight leading-none pointer-events-none';
          ringContainer.appendChild(lapPill);
        }
        const completedLaps = Math.floor(rawGoalPct / 100);
        lapPill.textContent = `🔥 ${completedLaps}周達成`;
        lapPill.classList.remove('hidden');
      } else if (lapPill) {
        lapPill.classList.add('hidden');
      }
    }

    const launchCardConfetti = (targetCard) => {
      if (!targetCard) return;
      if (getComputedStyle(targetCard).position === 'static') {
        targetCard.style.position = 'relative';
      }
      targetCard.style.overflow = 'hidden';
      if (!document.getElementById('sc-goal-confetti-style')) {
        const style = document.createElement('style');
        style.id = 'sc-goal-confetti-style';
        style.textContent = `
          @keyframes sc-card-confetti-fall {
            0% {
              transform: translate3d(0, -10px, 0) rotate(0deg) scale(0.7);
              opacity: 0;
            }
            15% {
              opacity: 1;
            }
            100% {
              transform: translate3d(var(--dx, 0px), 135px, 0) rotate(var(--rot, 360deg)) scale(1);
              opacity: 0;
            }
          }
        `;
        document.head.appendChild(style);
      }
      const layer = document.createElement('div');
      layer.className = 'pointer-events-none absolute inset-0 overflow-hidden z-10';
      const colors = ['#10b981', '#6366f1', '#f59e0b', '#ec4899', '#38bdf8', '#a855f7'];
      const pieceCount = 26;
      for (let i = 0; i < pieceCount; i++) {
        const piece = document.createElement('span');
        const leftPct = 6 + Math.random() * 88;
        const dx = Math.round((Math.random() - 0.5) * 70);
        const rot = Math.round((Math.random() > 0.5 ? 1 : -1) * (240 + Math.random() * 360));
        const delay = (Math.random() * 0.25).toFixed(2);
        const dur = (1.1 + Math.random() * 0.55).toFixed(2);
        const color = colors[i % colors.length];
        const isCircle = i % 3 === 0;
        piece.style.cssText = `
          position: absolute;
          top: 4px;
          left: ${leftPct}%;
          width: ${isCircle ? '6px' : '7px'};
          height: ${isCircle ? '6px' : '4px'};
          border-radius: ${isCircle ? '9999px' : '1.5px'};
          background-color: ${color};
          --dx: ${dx}px;
          --rot: ${rot}deg;
          animation: sc-card-confetti-fall ${dur}s cubic-bezier(0.22, 1, 0.36, 1) ${delay}s forwards;
        `;
        layer.appendChild(piece);
      }
      targetCard.appendChild(layer);
      setTimeout(() => layer.remove(), 2000);
    };

    const drawAtPct = (pct) => {
      const isOver100 = pct >= 100;
      const colorCls = isOver100 ? 'text-emerald-500' : 'text-indigo-600';
      homeGoalRing.classList.remove('text-indigo-600', 'text-emerald-500');
      homeGoalRing.classList.add(colorCls);
      if (pct <= 100) {
        const offset = circumference - (Math.max(0, pct) / 100) * circumference;
        homeGoalRing.setAttribute('stroke-dashoffset', offset.toFixed(2));
        homeGoalRing.style.strokeDashoffset = offset.toFixed(2);
        lapArc?.classList.add('hidden');
        tipShadow?.classList.add('hidden');
        tipCap?.classList.add('hidden');
      } else {
        homeGoalRing.setAttribute('stroke-dashoffset', '0');
        homeGoalRing.style.strokeDashoffset = '0';
        const rem = pct % 100;
        const lapPct = rem === 0 ? 100 : rem;
        const lapOffset = circumference - (lapPct / 100) * circumference;
        if (lapArc) {
          lapArc.classList.remove('text-indigo-600', 'text-emerald-500', 'hidden');
          lapArc.classList.add(colorCls);
          lapArc.setAttribute('stroke-dashoffset', lapOffset.toFixed(2));
          lapArc.style.strokeDashoffset = lapOffset.toFixed(2);
        }
        const rad = (lapPct / 100) * 2 * Math.PI;
        const cx = 40 + 32 * Math.cos(rad);
        const cy = 40 + 32 * Math.sin(rad);
        const sdx = -Math.sin(rad) * 2.8;
        const sdy = Math.cos(rad) * 2.8;
        if (tipShadow) {
          tipShadow.classList.remove('hidden');
          tipShadow.setAttribute('cx', (cx + sdx).toFixed(2));
          tipShadow.setAttribute('cy', (cy + sdy).toFixed(2));
        }
        if (tipCap) {
          tipCap.classList.remove('text-indigo-600', 'text-emerald-500', 'hidden');
          tipCap.classList.add(colorCls);
          tipCap.setAttribute('cx', cx.toFixed(2));
          tipCap.setAttribute('cy', cy.toFixed(2));
        }
      }
    };

    if (window._homeGoalRingDelayTimer) {
      clearTimeout(window._homeGoalRingDelayTimer);
      window._homeGoalRingDelayTimer = null;
    }
    if (window._homeGoalRingAnimId) {
      cancelAnimationFrame(window._homeGoalRingAnimId);
      window._homeGoalRingAnimId = null;
    }
    drawAtPct(0);
    if (homeGoalPct) homeGoalPct.textContent = '0%';
    if (rawGoalPct > 0) {
      window._homeGoalRingDelayTimer = setTimeout(() => {
        const startTime = performance.now();
        const laps = rawGoalPct / 100;
        const durationMs = Math.min(2400, Math.max(1300, 1100 + laps * 130));
        let hasCelebrated100 = false;
        const animate = (now) => {
          const t = Math.min(1, (now - startTime) / durationMs);
          const eased = t < 0.5
            ? 4 * t * t * t
            : 1 - Math.pow(-2 * t + 2, 3) / 2;
          const currentPct = rawGoalPct * eased;
          if (!hasCelebrated100 && currentPct >= 100) {
            hasCelebrated100 = true;
            launchCardConfetti(goalCardEl);
          }
          drawAtPct(currentPct);
          if (homeGoalPct) {
            homeGoalPct.textContent = `${Math.round(currentPct)}%`;
          }
          if (t < 1) {
            window._homeGoalRingAnimId = requestAnimationFrame(animate);
          } else {
            drawAtPct(rawGoalPct);
            if (homeGoalPct) homeGoalPct.textContent = `${rawGoalPct}%`;
            window._homeGoalRingAnimId = null;
          }
        };
        window._homeGoalRingAnimId = requestAnimationFrame(animate);
      }, 450);
    }
  }

  const weekDotsEl = document.getElementById('home-week-dots');
  if (weekDotsEl) {
    const dayLabels = ['日', '月', '火', '水', '木', '金', '土'];
    const dotsHtml = [];
    for (let offset = -6; offset <= 0; offset++) {
      const d = new Date(today);
      d.setDate(d.getDate() + offset);
      const dStr = getLocalDateStr(d);
      const done = (logsCountByDate[dStr] || 0) > 0;
      const isToday = offset === 0;
      dotsHtml.push(`
        <div class="flex flex-col items-center gap-1">
          <span class="text-[9px] font-bold ${isToday ? 'text-orange-600' : 'text-slate-400'}">${dayLabels[d.getDay()]}</span>
          <div class="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-extrabold transition ${
            done
              ? 'bg-orange-500 text-white shadow-2xs'
              : isToday
                ? 'bg-white border-2 border-dashed border-orange-300 text-orange-400'
                : 'bg-slate-100 text-slate-300'
          }">
            ${done ? '✓' : '・'}
          </div>
        </div>
      `);
    }
    weekDotsEl.innerHTML = dotsHtml.join('');
  }

  const badgeEl = document.getElementById('streak-status-badge');
  const homeBadgeEl = document.getElementById('home-streak-badge');
  let badgeText = '🌱 今日から連続記録スタート';
  let badgeCls = 'text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600';
  if (activeDatesSet.has(todayStr)) {
    badgeText = todaySolved >= dailyGoal ? '👑 今日の目標達成！' : '✨ 今日の学習記録あり';
    badgeCls = 'text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200/80';
  } else if (streakDays > 0) {
    badgeText = '⏳ 今日学習して継続！';
    badgeCls = 'text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200/80';
  }
  if (badgeEl) { badgeEl.textContent = badgeText; badgeEl.className = badgeCls; }
  if (homeBadgeEl) { homeBadgeEl.textContent = badgeText; homeBadgeEl.className = badgeCls; }

  // 直近14日間の学習推移グラフ
  cachedStatsChartPayload = { today, logsCountByDate, dailyGoal };
  renderStatsHistoryChart();

  // 月別学習カレンダー
  if (!selectedStatsCalDateStr) {
    selectedStatsCalDateStr = todayStr;
  }
  cachedStatsCalPayload = { today, todayStr, logsCountByDate, timeMsByDate, dailyGoal };
  renderStatsMonthlyCalendars();

  // 実績バッジ評価
  const joinedOtherClasses = (joinedClassesRows || []).filter(r => r.classes?.owner_id !== uid);
  cachedEvaluatedBadges = evaluateAllBadgesWithDates({
    userId: uid,
    logsAsc: [...safeLogs].reverse(),
    myDecksAsc: myDecksList,
    myCardsAsc,
    foldersAsc: foldersRows || [],
    ownedClassesAsc: ownedClassesRows || [],
    joinedClassesAsc: joinedOtherClasses,
    savedDecksAsc: savedDecksRows || [],
    dailyGoal
  });
  checkAndCelebrateNewBadges(uid, cachedEvaluatedBadges, {
    onNavigateBadges: () => {
      switchDashboardSubView('stats', true);
      showView('dashboard');
      setTimeout(() => {
        document.getElementById('stats-achievements-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  });
  const unlockedCount = cachedEvaluatedBadges.filter(b => b.isUnlocked).length;
  const totalBadges = cachedEvaluatedBadges.length;
  const achCountEl = document.getElementById('stats-total-badges-count');
  if (achCountEl) {
    const pct = totalBadges > 0 ? Math.round((unlockedCount / totalBadges) * 100) : 0;
    achCountEl.textContent = `獲得 ${unlockedCount} / ${totalBadges} (${pct}%)`;
  }
  rerenderBadgesCollection();

  // 苦手セット TOP3 & よく学習しているセットの習熟度
  const allDeckStatsArr = Object.values(deckStatsMap);
  const weakEl = document.getElementById('stats-weak-decks-list');
  if (weakEl) {
    const weakTop3 = allDeckStatsArr
      .filter(ds => ds.attempts >= 3)
      .map(ds => ({ ...ds, pct: Math.round((ds.correct / ds.attempts) * 100) }))
      .filter(ds => ds.pct < 85)
      .sort((a, b) => a.pct - b.pct)
      .slice(0, 3);
    if (weakTop3.length === 0) {
      weakEl.innerHTML = `<p class="text-xs text-slate-500 bg-emerald-50/60 p-3.5 rounded-xl border border-emerald-200/70">✨ 現在、正答率85%未満の苦手セットはありません。素晴らしい定着度です！</p>`;
    } else {
      weakEl.innerHTML = weakTop3.map((ds, idx) => `
        <div onclick="window.openDeck('${ds.id}')" class="p-3 sm:p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 hover:border-rose-300 active:scale-[0.99] cursor-pointer transition flex items-center justify-between gap-2.5 group">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 shrink-0">#${idx + 1}</span>
              <p class="text-xs sm:text-sm font-extrabold text-slate-900 truncate">${escapeHtml(ds.title)}</p>
            </div>
            <div class="flex items-center gap-2 mt-1.5">
              <div class="w-24 h-1.5 bg-slate-200 rounded-full overflow-hidden shrink-0">
                <div class="h-full bg-rose-500 rounded-full" style="width: ${ds.pct}%"></div>
              </div>
              <p class="text-[11px] font-bold text-rose-600 tabular-nums">正答率 ${ds.pct}%（${ds.attempts}問）</p>
            </div>
          </div>
          <button type="button" onclick="event.stopPropagation(); window.openDeck('${ds.id}', 'weak')"
            class="shrink-0 text-[11px] font-extrabold px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white shadow-2xs transition">
            🔥 苦手復習 →
          </button>
        </div>
      `).join('');
    }
  }

  const masteryEl = document.getElementById('stats-deck-mastery-list');
  if (masteryEl) {
    const deckStatsArr = [...allDeckStatsArr].sort((a, b) => b.attempts - a.attempts).slice(0, 5);
    if (deckStatsArr.length === 0) {
      masteryEl.innerHTML = '<p class="text-xs text-slate-400 py-3 text-center">まだ学習履歴がありません。</p>';
    } else {
      masteryEl.innerHTML = deckStatsArr.map(ds => {
        const pct = Math.round((ds.correct / ds.attempts) * 100);
        const barColor = pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-indigo-600' : 'bg-rose-500';
        const badgeColor = pct >= 80 ? 'text-emerald-700' : pct >= 50 ? 'text-indigo-700' : 'text-rose-600';
        const avgSecTag = ds.timedCount > 0 ? ` ・ ⚡${(ds.timeMs / ds.timedCount / 1000).toFixed(1)}秒` : '';
        return `
          <div onclick="window.openDeck('${ds.id}')" class="p-3 rounded-xl border border-slate-200/80 hover:border-indigo-300 cursor-pointer transition space-y-1.5">
            <div class="flex justify-between items-center gap-2">
              <p class="text-xs font-extrabold text-slate-800 truncate">${escapeHtml(ds.title)}</p>
              <span class="text-xs font-extrabold ${badgeColor} tabular-nums shrink-0">正答率 ${pct}% <span class="text-[11px] font-medium text-slate-400">(${ds.attempts}問${avgSecTag})</span></span>
            </div>
            <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full ${barColor} rounded-full transition-all duration-500" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  // 曜日別・時間帯別の学習リズム
  const weekdayEl = document.getElementById('stats-weekday-chart');
  const timebandEl = document.getElementById('stats-timeband-summary');
  if (weekdayEl) {
    const labels = ['日', '月', '火', '水', '木', '金', '土'];
    const maxCnt = Math.max(1, ...weekdayCounts);
    const topWeekdayCnt = Math.max(...weekdayCounts);
    weekdayEl.innerHTML = weekdayCounts.map((cnt, idx) => {
      const hPct = cnt === 0 ? 6 : Math.max(14, Math.round((cnt / maxCnt) * 100));
      const isPeak = cnt > 0 && cnt === topWeekdayCnt;
      const barCls = isPeak
        ? 'bg-indigo-600 ring-2 ring-indigo-200'
        : cnt > 0
          ? 'bg-indigo-400'
          : 'bg-slate-200';
      return `
        <div class="flex flex-col items-center justify-end h-full gap-1">
          <span class="text-[10px] font-bold ${isPeak ? 'text-indigo-700 font-extrabold' : 'text-slate-500'} tabular-nums">${cnt}</span>
          <div class="w-full max-w-[30px] rounded-t-lg ${barCls} transition-all" style="height: ${hPct}%"></div>
          <span class="text-[11px] font-extrabold ${isPeak ? 'text-indigo-700' : idx === 0 ? 'text-rose-500' : idx === 6 ? 'text-indigo-500' : 'text-slate-600'}">${labels[idx]}</span>
        </div>
      `;
    }).join('');
  }
  if (timebandEl) {
    const bands = [
      { label: '🌅 朝 (5-12時)', count: timeBandCounts.morning },
      { label: '☀️ 昼 (12-17時)', count: timeBandCounts.afternoon },
      { label: '🌆 夜 (17-22時)', count: timeBandCounts.evening },
      { label: '🌙 深夜 (22-5時)', count: timeBandCounts.night }
    ];
    const maxBand = Math.max(...bands.map(b => b.count));
    timebandEl.innerHTML = bands.map(b => {
      const isTop = b.count > 0 && b.count === maxBand;
      return `
        <div class="p-2.5 rounded-xl border transition ${isTop ? 'bg-indigo-50/80 border-indigo-300' : 'bg-slate-50 border-slate-200/70'}">
          <p class="text-[10px] font-bold ${isTop ? 'text-indigo-800' : 'text-slate-500'}">${b.label}</p>
          <p class="text-xs sm:text-sm font-extrabold ${isTop ? 'text-indigo-700' : 'text-slate-900'} mt-0.5 tabular-nums">${b.count.toLocaleString()}問${isTop ? ' 🔥' : ''}</p>
        </div>
      `;
    }).join('');
  }

  renderYearWrappedBanner(safeLogs, cachedEvaluatedBadges);
  return safeLogs;
}
