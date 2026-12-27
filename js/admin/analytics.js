import { state } from './state.js';
import { escapeHtml, getLocalDateStr } from './utils.js';
import { setDeckFeaturedStatus } from './featured.js';

/**
 * Supabaseの1,000件上限を回避して、直近14日間の学習ログを全件取得する
 */
async function fetchAllRecentLogs(sinceIso) {
  const PAGE_SIZE = 1000;
  let from = 0;
  let allRows = [];

  while (true) {
    const { data, error } = await state.supabase
      .from('learning_logs')
      .select('user_id, reviewed_at, cards(deck_id)')
      .gte('reviewed_at', sinceIso)
      .order('reviewed_at', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;

    allRows = allRows.concat(data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return allRows;
}

export async function loadServiceAnalytics() {
  const chartEl = document.getElementById('stat-svc-14d-chart');
  const topDecksEl = document.getElementById('stat-svc-top-decks');
  if (!chartEl || !topDecksEl) return;

  try {
    const since14 = new Date();
    since14.setDate(since14.getDate() - 13);
    since14.setHours(0, 0, 0, 0);

    const [
      { count: totalLogsCount },
      recentLogs,
      { data: allDecksMeta }
    ] = await Promise.all([
      state.supabase.from('learning_logs').select('*', { count: 'exact', head: true }),
      fetchAllRecentLogs(since14.toISOString()),
      state.supabase.from('decks').select('id, title, user_id, visibility, is_featured')
    ]);

    const logsArr = recentLogs || [];
    state.allDecksCache = allDecksMeta || [];

    const decksMap = {};
    let publicCount = 0;
    state.allDecksCache.forEach((d) => {
      decksMap[d.id] = d;
      if (d.visibility === 'public') publicCount++;
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = getLocalDateStr(today);
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 6);

    const dauUsers = new Set();
    const wauUsers = new Set();
    const dailyCounts = {};
    const dailyUsers = {};
    const deckUsageCounts = {};
    state.user14dLogsCountMap = {};

    logsArr.forEach((l) => {
      if (!l.reviewed_at) return;
      const dt = new Date(l.reviewed_at);
      const dStr = getLocalDateStr(dt);
      dailyCounts[dStr] = (dailyCounts[dStr] || 0) + 1;
      if (!dailyUsers[dStr]) dailyUsers[dStr] = new Set();
      if (l.user_id) {
        dailyUsers[dStr].add(l.user_id);
        state.user14dLogsCountMap[l.user_id] = (state.user14dLogsCountMap[l.user_id] || 0) + 1;
      }
      if (dStr === todayStr && l.user_id) dauUsers.add(l.user_id);
      if (dt >= weekAgo && l.user_id) wauUsers.add(l.user_id);
      const deckId = l.cards?.deck_id;
      if (deckId) deckUsageCounts[deckId] = (deckUsageCounts[deckId] || 0) + 1;
    });

    document.getElementById('stat-svc-users').textContent = state.totalProfilesCount.toLocaleString();
    document.getElementById('stat-svc-dau').textContent = dauUsers.size.toLocaleString();
    document.getElementById('stat-svc-wau').textContent = wauUsers.size.toLocaleString();
    document.getElementById('stat-svc-public-decks').textContent = publicCount.toLocaleString();
    document.getElementById('stat-svc-total-logs').textContent = (totalLogsCount ?? logsArr.length).toLocaleString();

    const days14 = [];
    let sum14 = 0;
    for (let offset = -13; offset <= 0; offset++) {
      const d = new Date(today);
      d.setDate(d.getDate() + offset);
      const dStr = getLocalDateStr(d);
      const cnt = dailyCounts[dStr] || 0;
      const uCnt = dailyUsers[dStr]?.size || 0;
      sum14 += cnt;
      days14.push({ date: d, dStr, cnt, uCnt, isToday: offset === 0 });
    }
    document.getElementById('stat-svc-14d-summary').textContent = `14日間合計: ${sum14.toLocaleString()}問`;
    const max14 = Math.max(1, ...days14.map((x) => x.cnt));
    chartEl.style.gridTemplateColumns = 'repeat(14, minmax(0, 1fr))';
    chartEl.innerHTML = days14.map((item) => {
      const hPct = item.cnt === 0 ? 5 : Math.max(12, Math.round((item.cnt / max14) * 100));
      const barCls = item.isToday ? 'bg-indigo-600' : item.cnt > 0 ? 'bg-emerald-500' : 'bg-slate-200';
      return `
        <div class="flex flex-col items-center justify-end h-full gap-1" title="${item.dStr}: ${item.cnt}問 (${item.uCnt}人)">
          <span class="text-[9px] font-extrabold text-slate-600 leading-none">${item.cnt > 0 ? item.cnt : ''}</span>
          <div class="w-full max-w-[24px] rounded-t-md ${barCls} transition-all" style="height: ${hPct}%"></div>
          <span class="text-[9px] font-bold ${item.isToday ? 'text-indigo-600' : 'text-slate-400'}">${item.date.getDate()}日</span>
          <span class="text-[8px] font-semibold text-slate-400 leading-none">${item.uCnt > 0 ? `${item.uCnt}人` : '-'}</span>
        </div>
      `;
    }).join('');

    const rankedDecks = Object.entries(deckUsageCounts)
      .map(([deckId, count]) => ({ deckId, count, deck: decksMap[deckId] }))
      .filter((x) => x.deck)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    if (rankedDecks.length === 0) {
      topDecksEl.innerHTML = `<p class="text-xs text-slate-400 p-4 text-center">直近14日間の学習データがありません</p>`;
    } else {
      topDecksEl.innerHTML = rankedDecks.map((item, idx) => {
        const d = item.deck;
        const author = state.profilesMap[d.user_id] || 'ユーザー';
        const isPublic = d.visibility === 'public';
        const isFeat = Boolean(d.is_featured);
        return `
          <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <span class="w-7 h-7 rounded-lg ${idx < 3 ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-700'} font-black text-xs flex items-center justify-center shrink-0">
                ${idx + 1}
              </span>
              <div class="min-w-0">
                <p class="text-sm font-extrabold text-slate-900 truncate">${escapeHtml(d.title)}</p>
                <p class="text-xs text-slate-500">作成者: ${escapeHtml(author)} ・ ${isPublic ? '🌐 全体公開' : '🔒 非公開/限定'}</p>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <span class="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700">${item.count.toLocaleString()} 問演習</span>
              ${isPublic ? `
                <button type="button" data-rank-feat-id="${d.id}" data-rank-feat-next="${!isFeat}"
                  class="px-3 py-1.5 rounded-lg text-xs font-bold transition ${isFeat ? 'bg-amber-100 text-amber-800' : 'bg-white border border-slate-300 hover:bg-amber-50 text-slate-700'}">
                  ${isFeat ? '🌟 ピックアップ中' : '＋ ピックアップ'}
                </button>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');

      topDecksEl.querySelectorAll('[data-rank-feat-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const next = btn.dataset.rankFeatNext === 'true';
          await setDeckFeaturedStatus(btn.dataset.rankFeatId, next, next ? 10 : 0, loadServiceAnalytics);
        });
      });
    }
  } catch (err) {
    console.warn('サービス全体統計の取得エラー:', err);
  }
}
