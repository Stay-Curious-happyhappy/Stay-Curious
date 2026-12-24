// js/homeView.js
import { supabaseClient, escapeHtml } from './config.js';
import { state } from './state.js';
import { sortByRecentUsage, getRecentDeckIdsFromStorage } from './recentTracker.js';
import { getPinnedHomeEventId } from './calendar.js';
import {
  cachedMyDecks,
  cachedSavedDecks,
  cachedPublicDecks,
  cachedFeaturedDecks,
  getCachedDeckLogTimes
} from './libraryView.js';

function getLocalDateStr(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function renderHomeFeaturedSection(featuredList = cachedFeaturedDecks) {
  const section = document.getElementById('home-featured-decks-section');
  const listEl = document.getElementById('home-featured-decks-list');
  if (!section || !listEl) return;
  if (!featuredList || featuredList.length === 0) {
    section.classList.add('hidden');
    listEl.innerHTML = '';
    return;
  }
  section.classList.remove('hidden');
  listEl.innerHTML = featuredList.map(deck => {
    const title = escapeHtml(deck.title || '無題');
    const creatorName = escapeHtml(state.profileCache[deck.user_id] || '公式・運営');
    const subText = deck.textbook_name ? escapeHtml(deck.textbook_name) : 'おすすめ単語帳';
    const likesCount = Number(deck.likes_count || 0);
    return `
      <div onclick="window.openDeck('${deck.id}')" class="sc-item-card sc-item-card-saved cursor-pointer">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-1.5">
            <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200/80 truncate">🌟 ピックアップ</span>
            <span class="text-[11px] font-bold text-rose-500 tabular-nums shrink-0">♥ ${likesCount}</span>
          </div>
          <div class="space-y-1">
            <h3 class="sc-card-title text-sm font-extrabold line-clamp-2 leading-snug">${title}</h3>
            <p class="text-[11px] text-indigo-600 font-semibold truncate">${subText}</p>
          </div>
        </div>
        <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span class="truncate">👤 ${creatorName}</span>
          <span class="sc-card-arrow font-extrabold text-indigo-600 shrink-0">学習する →</span>
        </div>
      </div>
    `;
  }).join('');
}

async function renderHomeEventCountdown() {
  const titleEl = document.getElementById('home-countdown-title');
  const daysEl = document.getElementById('home-countdown-days');
  const prefixEl = document.getElementById('home-countdown-prefix');
  const unitEl = document.getElementById('home-countdown-unit');
  const dateEl = document.getElementById('home-countdown-date');
  const badgeEl = document.getElementById('home-countdown-badge');
  if (!titleEl || !daysEl || !state.currentUser) return;
  const todayStr = getLocalDateStr(new Date());
  const { data: events } = await supabaseClient
    .from('calendar_events')
    .select('*')
    .gte('end_date', todayStr)
    .order('start_date', { ascending: true })
    .limit(30);
  const list = events || [];
  if (list.length === 0) {
    badgeEl.textContent = '📅 カレンダー予定';
    dateEl.textContent = 'タップしてカレンダーを開く';
    titleEl.textContent = 'テストや目標日を登録しよう';
    prefixEl.textContent = 'あと';
    daysEl.textContent = '--';
    unitEl.textContent = '日';
    return;
  }
  const pinnedId = getPinnedHomeEventId();
  const pinnedEv = pinnedId ? list.find(e => e.id === pinnedId) : null;
  const targetEv = pinnedEv || list.find(e => e.category === 'exam' || e.category === 'mock_exam') || list[0];
  const todayMidnight = new Date(`${todayStr}T00:00:00`);
  const startMidnight = new Date(`${targetEv.start_date}T00:00:00`);
  const diffDays = Math.ceil((startMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
  const catLabels = {
    exam: '📝 定期テスト',
    mock_exam: '📊 模試',
    assignment: '📌 課題・提出物',
    event: '🏫 学校行事',
    personal: '📘 予定'
  };
  const baseLabel = catLabels[targetEv.category] || '📅 カレンダー予定';
  badgeEl.textContent = pinnedEv ? `📌 固定中 ・ ${baseLabel}` : baseLabel;
  dateEl.textContent = targetEv.end_date !== targetEv.start_date
    ? `${targetEv.start_date} 〜 ${targetEv.end_date}`
    : targetEv.start_date;
  if (diffDays <= 0) {
    titleEl.textContent = `${targetEv.title}（期間中・当日）`;
    prefixEl.textContent = '';
    daysEl.textContent = '当日';
    unitEl.textContent = '';
  } else {
    titleEl.textContent = `${targetEv.title} まで`;
    prefixEl.textContent = 'あと';
    daysEl.textContent = String(diffDays);
    unitEl.textContent = '日';
  }
}

export async function renderHomeCompactSummaries(safeLogs = []) {
  if (!state.currentUser) return;
  await renderHomeEventCountdown();
  renderHomeFeaturedSection(cachedFeaturedDecks);
  const { data: foldersData } = await supabaseClient
    .from('folders')
    .select('id, title, description, created_at, folder_decks(deck_id)')
    .eq('user_id', state.currentUser.id)
    .order('created_at', { ascending: false });
  const folders = foldersData || [];
  const recentDeckIds = [];
  const seenDeckIds = new Set();
  getRecentDeckIdsFromStorage().forEach(id => {
    if (!seenDeckIds.has(id)) {
      seenDeckIds.add(id);
      recentDeckIds.push(id);
    }
  });
  (safeLogs || []).forEach(log => {
    const dId = log.cards?.deck_id;
    if (dId && !seenDeckIds.has(dId)) {
      seenDeckIds.add(dId);
      recentDeckIds.push(dId);
    }
  });
  [...cachedMyDecks, ...cachedSavedDecks].forEach(d => {
    if (!seenDeckIds.has(d.id)) {
      seenDeckIds.add(d.id);
      recentDeckIds.push(d.id);
    }
  });
  const deckMap = new Map();
  [...cachedMyDecks, ...cachedSavedDecks, ...cachedPublicDecks, ...cachedFeaturedDecks].forEach(d => deckMap.set(d.id, d));
  const missingIds = recentDeckIds.slice(0, 8).filter(id => !deckMap.has(id));
  if (missingIds.length > 0) {
    const { data: fetchedDecks } = await supabaseClient.from('decks').select('*').in('id', missingIds);
    (fetchedDecks || []).forEach(d => deckMap.set(d.id, d));
  }
  const orderedDecks = recentDeckIds.map(id => deckMap.get(id)).filter(Boolean);
  const orderedFolders = sortByRecentUsage(folders, 'folders');
  const logTimes = getCachedDeckLogTimes();
  const combinedItems = [];
  orderedDecks.forEach((deck, idx) => {
    const ts = logTimes[deck.id] || new Date(deck.created_at || 0).getTime() - idx;
    combinedItems.push({ type: 'deck', ts, data: deck });
  });
  orderedFolders.forEach((folder, idx) => {
    const ts = new Date(folder.created_at || 0).getTime() - idx;
    combinedItems.push({ type: 'folder', ts, data: folder });
  });
  combinedItems.sort((a, b) => b.ts - a.ts);
  const top8Contents = combinedItems.slice(0, 8);
  const recentContentsEl = document.getElementById('home-recent-contents-list');
  if (recentContentsEl) {
    if (top8Contents.length === 0) {
      recentContentsEl.innerHTML = `
        <div class="col-span-full bg-white p-7 rounded-2xl border border-dashed border-slate-300 text-center space-y-2.5">
          <p class="text-sm font-bold text-slate-700">まだセットやフォルダがありません</p>
          <p class="text-xs text-slate-400">最初の単語帳セットを作成して学習を始めましょう</p>
          <button type="button" onclick="document.getElementById('open-quick-create-btn').click()" class="sc-btn-primary text-xs px-4 py-2 mt-1">＋ 最初のセットを作成する</button>
        </div>
      `;
    } else {
      recentContentsEl.innerHTML = top8Contents.map(item => {
        if (item.type === 'folder') {
          const f = item.data;
          const cnt = (f.folder_decks || []).length;
          return `
            <div onclick="window.openFolderPage('${f.id}')" class="sc-item-card sc-item-card-folder cursor-pointer">
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-amber-100/90 text-amber-900 border border-amber-200/80">📁 フォルダ</span>
                  <span class="text-[11px] font-bold text-amber-800/70 tabular-nums">${cnt}セット</span>
                </div>
                <div class="space-y-1">
                  <h3 class="sc-card-title text-sm font-extrabold line-clamp-1">${escapeHtml(f.title)}</h3>
                  <p class="text-[11px] text-slate-500 line-clamp-1">${f.description ? escapeHtml(f.description) : 'セットまとめフォルダ'}</p>
                </div>
              </div>
              <div class="pt-2.5 border-t border-amber-100/80 flex items-center justify-between">
                <span class="text-[11px] font-semibold text-amber-800/70">フォルダ</span>
                <span class="sc-card-arrow text-xs font-extrabold text-amber-700">開く →</span>
              </div>
            </div>
          `;
        }
        const d = item.data;
        const isMine = d.user_id === state.currentUser.id;
        return `
          <div onclick="window.openDeck('${d.id}')" class="sc-item-card ${isMine ? 'sc-item-card-deck' : 'sc-item-card-saved'} cursor-pointer">
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md ${
                  isMine
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/80'
                    : 'bg-amber-50 text-amber-800 border border-amber-200/80'
                }">
                  ${isMine ? '🃏 マイセット' : '⭐ 保存済み'}
                </span>
              </div>
              <div class="space-y-1">
                <h3 class="sc-card-title text-sm font-extrabold line-clamp-1">${escapeHtml(d.title)}</h3>
                <p class="text-[11px] text-indigo-600/90 font-semibold line-clamp-1">${d.textbook_name ? escapeHtml(d.textbook_name) : '教科書未指定'}</p>
              </div>
            </div>
            <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between">
              <span class="text-[11px] font-medium text-slate-400">単語帳</span>
              <span class="sc-card-arrow text-xs font-extrabold text-indigo-600">学習する →</span>
            </div>
          </div>
        `;
      }).join('');
    }
  }
  const homeClassesEl = document.getElementById('home-classes-list');
  if (homeClassesEl) {
    const { data: memberships, error: classErr } = await supabaseClient
      .from('class_members')
      .select('class_id, role, classes(id, name, description, created_at)')
      .eq('user_id', state.currentUser.id);
    const classes = (memberships || [])
      .filter(m => m.classes)
      .map(m => ({ ...m.classes, myRole: m.role }));
    if (classErr || classes.length === 0) {
      homeClassesEl.innerHTML = '<p class="col-span-full text-xs text-slate-400 bg-white p-5 rounded-2xl border border-slate-200/80">参加中のクラスはまだありません。「＋ 作成」またはライブラリから作成・参加できます。</p>';
    } else {
      const recentClasses = sortByRecentUsage(classes, 'classes').slice(0, 4);
      homeClassesEl.innerHTML = recentClasses.map(cls => `
        <div onclick="window.openClassPage('${cls.id}')" class="sc-item-card sc-item-card-class cursor-pointer">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0 space-y-1.5">
              <div class="flex items-center gap-2">
                <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/80 shrink-0">🏫 クラス</span>
                <p class="sc-card-title text-sm font-extrabold truncate">${escapeHtml(cls.name)}</p>
              </div>
              <p class="text-xs text-slate-500 truncate">${cls.description ? escapeHtml(cls.description) : 'クラス共有スペース'}</p>
            </div>
            <span class="sc-card-arrow text-xs font-extrabold text-teal-700 shrink-0 mt-1">入る →</span>
          </div>
        </div>
      `).join('');
    }
  }
}

export function saveHomeDashboardSnapshot() {
  try {
    const snap = {
      countdownBadge: document.getElementById('home-countdown-badge')?.textContent || '',
      countdownDate: document.getElementById('home-countdown-date')?.textContent || '',
      countdownTitle: document.getElementById('home-countdown-title')?.textContent || '',
      countdownPrefix: document.getElementById('home-countdown-prefix')?.textContent || '',
      countdownDays: document.getElementById('home-countdown-days')?.textContent || '--',
      countdownUnit: document.getElementById('home-countdown-unit')?.textContent || '',
      streakDays: document.getElementById('home-streak-days')?.textContent || '0',
      streakBadge: document.getElementById('home-streak-badge')?.textContent || '',
      weekDotsHtml: document.getElementById('home-week-dots')?.innerHTML || '',
      dailyGoalText: document.getElementById('home-daily-goal-text')?.textContent || '',
      dailyGoalSub: document.getElementById('home-daily-goal-sub')?.textContent || '',
      dailyGoalPct: document.getElementById('home-daily-goal-pct')?.textContent || '0%',
      dailyGoalBarWidth: document.getElementById('home-daily-goal-bar')?.style.width || '0%',
      totalLogs: document.getElementById('home-total-logs')?.textContent || '0',
      accuracy: document.getElementById('home-accuracy')?.textContent || '--%',
      recentContentsHtml: document.getElementById('home-recent-contents-list')?.innerHTML || '',
      classesHtml: document.getElementById('home-classes-list')?.innerHTML || ''
    };
    localStorage.setItem('sc_home_snapshot_v1', JSON.stringify(snap));
  } catch {}
}
