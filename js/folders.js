/**
 * js/folders.js
 * Stay Curious! フォルダ一覧・フォルダ詳細・公開設定・複数フォルダ統合
 */
import { supabaseClient, escapeHtml } from './config.js';
import { state } from './state.js';
import { fetchDisplayNames } from './auth.js';
import { updateUrlParams, showView, switchDashboardSubView, captureReturnContext, applyReturnButtonLabel } from './router.js';
import { startQuizSession } from './study.js';
import { loadUserStarredCards, openStudySetupModal } from './studyOptions.js';
import { sortByRecentUsage } from './recentTracker.js';
import { renderUniversalDeckCard } from './universalCards.js';

let cachedFolders = [];
let availableFolderCandidateDecks = [];
let selectedFolderDeckIds = new Set();
let folderCandidateSourceFilter = 'all'; // 'all' | 'mine' | 'saved'
let isFolderAddPickerOpen = false;
let isEditingFolderCode = false;

/**
 * showToast がグローバルにある前提で呼び出し、万一なければ console/alert にフォールバック
 */
function notify(message, type = 'info') {
  if (typeof window.showToast === 'function') {
    window.showToast(message, type);
  } else if (typeof showToast === 'function') {
    showToast(message, type);
  } else {
    alert(message);
  }
}

/**
 * Supabase の 1,000件上限を回避するためのページネーション取得ヘルパー
 */
async function fetchAllByRange(buildQuery, pageSize = 1000) {
  let all = [];
  let from = 0;
  while (true) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) {
      console.error('fetchAllByRange error:', error);
      break;
    }
    if (!data || data.length === 0) break;
    all = all.concat(data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

export async function getUserFolders() {
  if (!state.currentUser) return [];
  const { data } = await supabaseClient
    .from('folders')
    .select('*, folder_decks(deck_id)')
    .eq('user_id', state.currentUser.id)
    .order('created_at', { ascending: false });
  return data || [];
}

export function renderLibraryFoldersList() {
  const listEl = document.getElementById('folders-list');
  if (!listEl) return;
  const sortMode = document.getElementById('lib-folders-sort')?.value || 'recent';
  const keyword = (document.getElementById('library-search-input')?.value || '').trim().toLowerCase();

  let filtered = keyword
    ? cachedFolders.filter(f =>
        (f.title || '').toLowerCase().includes(keyword) ||
        (f.description || '').toLowerCase().includes(keyword)
      )
    : [...cachedFolders];

  if (sortMode === 'name') {
    filtered.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ja'));
  } else {
    filtered = sortByRecentUsage(filtered, 'folders');
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `<p class="col-span-full text-slate-500 text-sm bg-white p-6 rounded-2xl border border-slate-200/80 text-center">${
      keyword
        ? '一致するフォルダが見つかりません。'
        : 'まだフォルダはありません。下のフォームや「＋ 作成」から科目やテスト範囲ごとにセットをまとめられます。'
    }</p>`;
    return;
  }

  listEl.innerHTML = filtered.map(folder => {
    const count = (folder.folder_decks || []).length;
    const vis = folder.visibility || 'private';
    const visBadgeCls = vis === 'public'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
      : vis === 'link'
        ? 'bg-amber-100 text-amber-800 border-amber-300/80'
        : 'bg-slate-100 text-slate-600 border-slate-200/80';
    const visLabel = vis === 'public' ? '🌐 公開' : vis === 'link' ? '🔑 限定' : '🔒 非公開';
    return `
      <div onclick="window.openFolderPage('${folder.id}')" class="sc-item-card sc-item-card-folder cursor-pointer">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-extrabold px-2 py-0.5 rounded-md border ${visBadgeCls}">${visLabel}</span>
            <span class="text-[11px] font-extrabold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/70 tabular-nums">${count} セット</span>
          </div>
          <div class="space-y-1">
            <h3 class="sc-card-title text-[15px] font-extrabold truncate">${escapeHtml(folder.title)}</h3>
            <p class="text-xs text-slate-500 line-clamp-1">${folder.description ? escapeHtml(folder.description) : 'セットまとめフォルダ'}</p>
          </div>
        </div>
        <div class="pt-3 border-t border-amber-100/80 flex items-center justify-between">
          <span class="text-[11px] font-semibold text-amber-800/70">📁 マイフォルダ</span>
          <span class="sc-card-arrow text-xs font-extrabold text-amber-700">開く →</span>
        </div>
      </div>
    `;
  }).join('');
}

export async function loadMyFolders() {
  if (!state.currentUser) return;
  const listEl = document.getElementById('folders-list');
  if (listEl) listEl.innerHTML = '<p class="text-slate-500 text-sm">読み込み中...</p>';
  cachedFolders = await getUserFolders();
  renderLibraryFoldersList();
}

/**
 * フォルダオーナーのみ、公開設定（全体公開 / コード限定 / 非公開）＆インラインコード変更UIを表示
 */
function renderFolderVisibilityPanel(folder) {
  const descEl = document.getElementById('folder-detail-desc');
  if (!descEl || !descEl.parentElement) return;
  let panel = document.getElementById('folder-visibility-panel');
  const isOwner = state.currentUser && folder.user_id === state.currentUser.id;
  if (!isOwner) {
    if (panel) panel.classList.add('hidden');
    return;
  }
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'folder-visibility-panel';
    panel.className = 'mt-3 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 flex flex-wrap items-center justify-between gap-2.5 text-xs';
    descEl.insertAdjacentElement('afterend', panel);
  }
  const vis = folder.visibility || 'private';
  const currentCode = folder.access_code || '';
  panel.classList.remove('hidden');

  const codeEditorHtml = isEditingFolderCode
    ? `
      <div class="flex flex-wrap items-center gap-1.5">
        <input type="text" id="folder-access-code-input" value="${escapeHtml(currentCode)}"
          placeholder="例: 1234 / test2026"
          class="border border-amber-300 bg-white rounded-lg px-2.5 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 w-36">
        <button type="button" id="save-folder-access-code-btn"
          class="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-extrabold transition">保存</button>
        <button type="button" id="cancel-folder-access-code-btn"
          class="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 font-bold transition">キャンセル</button>
      </div>
    `
    : `
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-bold text-amber-800">現在のコード:</span>
        <code class="px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-900 font-mono font-bold">${currentCode ? escapeHtml(currentCode) : '未設定'}</code>
        <button type="button" id="edit-folder-access-code-btn"
          class="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-extrabold transition">
          ✎ コードを変更
        </button>
      </div>
    `;

  panel.innerHTML = `
    <div class="flex flex-wrap items-center gap-2">
      <span class="font-extrabold text-amber-900">公開設定:</span>
      <select id="folder-visibility-select"
        class="border border-amber-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500">
        <option value="private" ${vis === 'private' ? 'selected' : ''}>🔒 非公開（自分のみ）</option>
        <option value="link" ${vis === 'link' ? 'selected' : ''}>🔑 コード限定（パスワード）</option>
        <option value="public" ${vis === 'public' ? 'selected' : ''}>🌐 全体公開</option>
      </select>
    </div>
    <div id="folder-access-code-row" class="${(vis === 'link' || isEditingFolderCode) ? 'flex' : 'hidden'} flex-wrap items-center gap-2">
      ${codeEditorHtml}
    </div>
  `;

  document.getElementById('folder-visibility-select')?.addEventListener('change', async (e) => {
    const nextVis = e.target.value;
    if (nextVis === 'link' && !currentCode) {
      isEditingFolderCode = true;
      renderFolderVisibilityPanel({ ...state.currentFolder, visibility: 'link' });
      document.getElementById('folder-access-code-input')?.focus();
      notify('アクセスコードを入力して「保存」を押してください', 'info');
      return;
    }
    const { data, error } = await supabaseClient.rpc('update_folder_settings', {
      p_folder_id: state.currentFolder.id,
      p_visibility: nextVis,
      p_access_code: nextVis === 'link' ? currentCode : null
    });
    if (error) {
      notify(`公開設定の更新に失敗しました: ${error.message}`, 'error');
      e.target.value = state.currentFolder.visibility || 'private';
    } else if (data) {
      isEditingFolderCode = false;
      state.currentFolder = data;
      renderFolderVisibilityPanel(data);
      notify('公開設定を更新しました', 'success');
    }
  });

  document.getElementById('edit-folder-access-code-btn')?.addEventListener('click', () => {
    isEditingFolderCode = true;
    renderFolderVisibilityPanel(state.currentFolder);
    document.getElementById('folder-access-code-input')?.focus();
  });

  document.getElementById('cancel-folder-access-code-btn')?.addEventListener('click', () => {
    isEditingFolderCode = false;
    renderFolderVisibilityPanel(state.currentFolder);
  });

  document.getElementById('save-folder-access-code-btn')?.addEventListener('click', async () => {
    const inputEl = document.getElementById('folder-access-code-input');
    const nextCode = (inputEl?.value || '').trim();
    if (!nextCode) {
      notify('アクセスコードを入力してください', 'warning');
      inputEl?.focus();
      return;
    }
    const { data, error } = await supabaseClient.rpc('update_folder_settings', {
      p_folder_id: state.currentFolder.id,
      p_visibility: 'link',
      p_access_code: nextCode
    });
    if (error) {
      notify(`コードの更新に失敗しました: ${error.message}`, 'error');
    } else if (data) {
      isEditingFolderCode = false;
      state.currentFolder = data;
      renderFolderVisibilityPanel(data);
      notify('アクセスコードを更新しました', 'success');
    }
  });
}

export async function openFolderPage(folderId, skipPushState = false, isBackNav = false) {
  if (!isBackNav) {
    captureReturnContext({ type: 'folder', id: folderId });
  }
  const { data: folder, error } = await supabaseClient
    .from('folders')
    .select('*')
    .eq('id', folderId)
    .single();
  if (error || !folder) {
    notify('フォルダが見つからないか、閲覧権限がありません', 'warning');
    updateUrlParams({}, true);
    showView('dashboard');
    return;
  }
  state.currentFolder = folder;
  isFolderAddPickerOpen = false;
  isEditingFolderCode = false;
  if (!skipPushState) updateUrlParams({ folder: folder.id });
  applyReturnButtonLabel('folder-back-btn', '← ライブラリ（フォルダ）に戻る');
  showView('folder');
  document.getElementById('folder-detail-title').textContent = folder.title;
  document.getElementById('folder-detail-desc').textContent = folder.description || '説明なし';
  renderFolderVisibilityPanel(folder);
  await loadFolderDecksAndSelector(folder.id);
}

function getFilteredFolderCandidates() {
  const kw = (document.getElementById('folder-multi-deck-search')?.value || '').trim().toLowerCase();
  return availableFolderCandidateDecks.filter(d => {
    if (folderCandidateSourceFilter === 'mine' && d.sourceType !== 'mine') return false;
    if (folderCandidateSourceFilter === 'saved' && d.sourceType !== 'saved') return false;
    if (!kw) return true;
    return (
      (d.title || '').toLowerCase().includes(kw) ||
      (d.textbook_name || '').toLowerCase().includes(kw)
    );
  });
}

function renderFolderMultiSelectPicker() {
  const selectEl = document.getElementById('folder-add-deck-select');
  const addBtn = document.getElementById('folder-add-deck-btn');
  if (!selectEl || !addBtn) return;

  // 古いドロップダウンがCSS競合で表示されるのを確実に防ぐ
  selectEl.classList.add('hidden');
　selectEl.style.setProperty('display', 'none', 'important');

  const wrapper = selectEl.parentElement;
  let pickerEl = document.getElementById('folder-multi-deck-picker');
  if (!pickerEl) {
    pickerEl = document.createElement('div');
    pickerEl.id = 'folder-multi-deck-picker';
    pickerEl.className = 'w-full space-y-2.5';
    wrapper.insertBefore(pickerEl, selectEl);
  }

  if (!isFolderAddPickerOpen) {
    addBtn.classList.add('hidden');
    const remainCount = availableFolderCandidateDecks.length;
    pickerEl.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <button type="button" id="open-folder-deck-picker-btn"
          class="inline-flex items-center gap-2 text-xs font-extrabold px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 transition">
          <span>＋ フォルダにセットを追加する</span>
          ${remainCount > 0 ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-amber-700">${remainCount}件追加可</span>` : ''}
        </button>
      </div>
    `;
    pickerEl.querySelector('#open-folder-deck-picker-btn')?.addEventListener('click', () => {
      isFolderAddPickerOpen = true;
      renderFolderMultiSelectPicker();
    });
    return;
  }

  addBtn.classList.remove('hidden');
  if (availableFolderCandidateDecks.length === 0) {
    pickerEl.innerHTML = `
      <div class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
        <p class="text-xs text-slate-500">追加できるセットがありません（マイ単語帳・保存ライブラリはすべて追加済みです）</p>
        <button type="button" id="close-folder-deck-picker-btn" class="text-xs font-bold text-slate-500 hover:text-slate-800 shrink-0">▲ 閉じる</button>
      </div>
    `;
    pickerEl.querySelector('#close-folder-deck-picker-btn')?.addEventListener('click', () => {
      isFolderAddPickerOpen = false;
      renderFolderMultiSelectPicker();
    });
    addBtn.classList.add('hidden');
    return;
  }

  const existingSearch = document.getElementById('folder-multi-deck-search')?.value || '';
  pickerEl.innerHTML = `
    <div class="flex items-center justify-between pb-1">
      <span class="text-xs font-extrabold text-slate-700">フォルダに追加するセットを選択</span>
      <button type="button" id="close-folder-deck-picker-btn"
        class="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition">
        ▲ 閉じる
      </button>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <div class="flex items-center gap-1 bg-slate-100 p-1 rounded-xl shrink-0">
        <button type="button" data-folder-src="all" class="folder-src-tab px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition">すべて</button>
        <button type="button" data-folder-src="mine" class="folder-src-tab px-2.5 py-1 rounded-lg text-[11px] font-bold transition">📚 マイ単語帳</button>
        <button type="button" data-folder-src="saved" class="folder-src-tab px-2.5 py-1 rounded-lg text-[11px] font-bold transition">⭐ 保存済み</button>
      </div>
      <input type="text" id="folder-multi-deck-search" value="${escapeHtml(existingSearch)}"
        placeholder="🔍 タイトル・教科書名で絞り込み..."
        class="flex-1 min-w-[160px] border border-slate-300 rounded-xl px-3 py-2 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
      <button type="button" id="folder-multi-select-all-btn"
        class="text-xs font-bold px-3 py-2 rounded-xl bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-800 transition">
        表示中をすべて選択
      </button>
      <button type="button" id="folder-multi-clear-btn"
        class="text-xs font-bold px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition">
        選択解除
      </button>
    </div>
    <div id="folder-multi-deck-checklist" class="max-h-52 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50"></div>
  `;

  const updateSourceTabsUI = () => {
    pickerEl.querySelectorAll('.folder-src-tab').forEach(btn => {
      const active = btn.dataset.folderSrc === folderCandidateSourceFilter;
      btn.className = active
        ? 'folder-src-tab px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-white text-amber-800 shadow-2xs transition'
        : 'folder-src-tab px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:text-slate-900 transition';
    });
  };

  const renderChecklist = () => {
    updateSourceTabsUI();
    const listContainer = document.getElementById('folder-multi-deck-checklist');
    if (!listContainer) return;
    const filtered = getFilteredFolderCandidates();
    if (filtered.length === 0) {
      listContainer.innerHTML = `<p class="p-3 text-xs text-slate-400 text-center">一致するセットがありません</p>`;
    } else {
      listContainer.innerHTML = filtered.map(d => {
        const checked = selectedFolderDeckIds.has(d.id);
        const isMine = d.sourceType === 'mine';
        return `
          <label class="flex items-center gap-2.5 px-3 py-2.5 cursor-pointer hover:bg-amber-50/60 transition select-none ${checked ? 'bg-amber-50/80' : ''}">
            <input type="checkbox" value="${d.id}" ${checked ? 'checked' : ''} class="folder-deck-checkbox w-4 h-4 rounded text-amber-500 focus:ring-amber-500">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${isMine ? 'bg-indigo-50 text-indigo-700' : 'bg-amber-100 text-amber-800'}">
              ${isMine ? '📚 マイ' : '⭐ 保存'}
            </span>
            <div class="min-w-0 flex-1">
              <p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(d.title)}</p>
              ${d.textbook_name ? `<p class="text-[11px] text-indigo-600 truncate">${escapeHtml(d.textbook_name)}</p>` : ''}
            </div>
          </label>
        `;
      }).join('');
    }
    const count = selectedFolderDeckIds.size;
    addBtn.disabled = count === 0;
    if (count > 0) {
      addBtn.textContent = `選択した ${count} 件をフォルダに追加`;
      addBtn.className = 'bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold px-5 py-2.5 rounded-xl shadow-xs transition cursor-pointer';
    } else {
      addBtn.textContent = '追加するセットを選択してください';
      addBtn.className = 'bg-slate-200 text-slate-500 text-xs font-bold px-5 py-2.5 rounded-xl cursor-not-allowed';
    }
  };

  pickerEl.querySelector('#close-folder-deck-picker-btn')?.addEventListener('click', () => {
    isFolderAddPickerOpen = false;
    renderFolderMultiSelectPicker();
  });
  pickerEl.querySelectorAll('.folder-src-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      folderCandidateSourceFilter = btn.dataset.folderSrc;
      renderChecklist();
    });
  });
  pickerEl.querySelector('#folder-multi-deck-search')?.addEventListener('input', renderChecklist);
  pickerEl.querySelector('#folder-multi-select-all-btn')?.addEventListener('click', () => {
    getFilteredFolderCandidates().forEach(d => selectedFolderDeckIds.add(d.id));
    renderChecklist();
  });
  pickerEl.querySelector('#folder-multi-clear-btn')?.addEventListener('click', () => {
    selectedFolderDeckIds.clear();
    renderChecklist();
  });
  pickerEl.querySelector('#folder-multi-deck-checklist')?.addEventListener('change', (e) => {
    const cb = e.target.closest('.folder-deck-checkbox');
    if (!cb) return;
    if (cb.checked) selectedFolderDeckIds.add(cb.value);
    else selectedFolderDeckIds.delete(cb.value);
    renderChecklist();
  });
  renderChecklist();
}

export async function loadFolderDecksAndSelector(folderId) {
  const listEl = document.getElementById('folder-decks-list');
  listEl.innerHTML = '<p class="text-slate-500 text-sm">読み込み中...</p>';
  const [
    { data: folderRows },
    { data: myDecks },
    { data: savedRows }
  ] = await Promise.all([
    supabaseClient.from('folder_decks').select('deck_id, added_at, decks(*)').eq('folder_id', folderId).order('added_at', { ascending: false }),
    supabaseClient.from('decks').select('id, title, textbook_name, user_id').eq('user_id', state.currentUser.id).order('created_at', { ascending: false }),
    supabaseClient.from('saved_decks').select('deck_id, decks(id, title, textbook_name, user_id)').eq('user_id', state.currentUser.id)
  ]);

  const inFolderIds = new Set((folderRows || []).map(r => r.deck_id));
  const candidateMap = new Map();
  (myDecks || []).forEach(d => {
    if (!inFolderIds.has(d.id)) {
      candidateMap.set(d.id, { ...d, source: 'マイ単語帳', sourceType: 'mine' });
    }
  });
  (savedRows || []).forEach(r => {
    if (r.decks && !inFolderIds.has(r.decks.id) && !candidateMap.has(r.decks.id)) {
      candidateMap.set(r.decks.id, { ...r.decks, source: '保存ライブラリ', sourceType: 'saved' });
    }
  });

  availableFolderCandidateDecks = [...candidateMap.values()];
  selectedFolderDeckIds = new Set(
    [...selectedFolderDeckIds].filter(id => availableFolderCandidateDecks.some(d => d.id === id))
  );
  renderFolderMultiSelectPicker();

  const validRows = (folderRows || []).filter(r => r.decks);
  document.getElementById('folder-decks-count').textContent = validRows.length;
  await loadFolderStudyStats(validRows.map(r => r.decks.id));

  if (validRows.length === 0) {
    listEl.innerHTML = '<p class="col-span-full text-slate-500 text-sm bg-white p-5 rounded-2xl border border-slate-200/80 text-center">このフォルダにはまだセットが入っていません。「＋ フォルダにセットを追加する」から追加しましょう！</p>';
    return;
  }

  await fetchDisplayNames(validRows.map(r => r.decks.user_id));
  listEl.innerHTML = validRows.map(row => {
    const deck = row.decks;
    const isMine = deck.user_id === state.currentUser.id;
    const creatorName = state.profileCache[deck.user_id] || '作成者';
    return renderUniversalDeckCard(deck, {
      variant: isMine ? 'mine' : 'saved',
      creatorName,
      showCreator: true,
      actionLabel: '開く →',
      removeAction: {
        label: 'フォルダから外す',
        onClick: `window.removeDeckFromFolder('${folderId}','${deck.id}')`
      }
    });
  }).join('');
}

async function loadFolderStudyStats(deckIds) {
  await loadUserStarredCards();
  if (!deckIds || deckIds.length === 0) {
    state.folderAllCards = [];
    state.folderWeakCards = [];
    updateFolderStudyButtonsUI(0, 0, 0);
    return;
  }

  let cards = await fetchAllByRange(() =>
    supabaseClient
      .from('cards')
      .select('*')
      .in('deck_id', deckIds)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true })
  );

  if (cards.length === 0) {
    const fallback = await fetchAllByRange(() =>
      supabaseClient
        .from('cards')
        .select('*')
        .in('deck_id', deckIds)
        .order('created_at', { ascending: true })
    );
    cards = fallback;
  }

  state.folderAllCards = cards.map(c => ({
    ...c,
    tags: Array.isArray(c.tags) ? c.tags : []
  }));

  if (state.folderAllCards.length === 0) {
    state.folderWeakCards = [];
    updateFolderStudyButtonsUI(0, 0, 0);
    return;
  }

  const cardIds = state.folderAllCards.map(c => c.id);
  const logs = await fetchAllByRange(() =>
    supabaseClient
      .from('learning_logs')
      .select('card_id, is_correct, reviewed_at')
      .eq('user_id', state.currentUser.id)
      .in('card_id', cardIds)
      .order('reviewed_at', { ascending: false })
  );

  const statsByCard = {};
  logs.forEach(log => {
    if (!statsByCard[log.card_id]) statsByCard[log.card_id] = { attempts: 0, correct: 0, lastResult: log.is_correct };
    statsByCard[log.card_id].attempts++;
    if (log.is_correct) statsByCard[log.card_id].correct++;
  });

  state.folderWeakCards = state.folderAllCards.filter(card => {
    const st = statsByCard[card.id];
    if (!st || st.attempts === 0) return false;
    return st.lastResult === false || (st.correct / st.attempts) < 0.7;
  });

  const starredCount = state.folderAllCards.filter(c => state.starredCardIds.has(c.id)).length;
  updateFolderStudyButtonsUI(state.folderAllCards.length, state.folderWeakCards.length, starredCount);
}

function updateFolderStudyButtonsUI(totalCount, weakCount = 0, starredCount = 0) {
  const allBtn = document.getElementById('folder-start-all-btn');
  const testBtn = document.getElementById('folder-start-test-btn');
  const totalEl = document.getElementById('folder-total-cards-count');
  if (totalEl) totalEl.textContent = totalCount;
  if (allBtn) allBtn.disabled = totalCount === 0;
  if (testBtn) testBtn.disabled = totalCount === 0;

  // 学習ボタンの直下に「全問 / 苦手 / 星付き」の内訳バッジを自動表示
  let statsRow = document.getElementById('folder-study-stats-badges');
  if (!statsRow && totalEl && totalEl.parentElement) {
    statsRow = document.createElement('div');
    statsRow.id = 'folder-study-stats-badges';
    statsRow.className = 'flex flex-wrap items-center gap-1.5 mt-2';
    totalEl.parentElement.insertAdjacentElement('afterend', statsRow);
  }
  if (statsRow) {
    statsRow.innerHTML = `
      <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 tabular-nums">全 ${totalCount} 問</span>
      <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 tabular-nums">🔥 苦手 ${weakCount} 問</span>
      <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 tabular-nums">⭐ 星付き ${starredCount} 問</span>
    `;
  }
}

/**
 * 🔀 複数フォルダ統合モーダル（HTMLに要素がなくても自動で生成）
 */
function ensureMergeFoldersModal() {
  let modal = document.getElementById('merge-folders-modal');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'merge-folders-modal';
  modal.className = 'hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4';
  modal.innerHTML = `
    <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
      <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-extrabold text-slate-900">🔀 複数フォルダを統合</h3>
          <p class="text-[11px] text-slate-500 mt-0.5">選んだフォルダ内のセットを1つの新しいフォルダにまとめます（重複セットは自動で整理）</p>
        </div>
        <button type="button" id="close-merge-folders-modal-btn"
          class="text-slate-400 hover:text-slate-700 text-lg leading-none px-2 py-1 rounded-lg hover:bg-slate-100 transition">✕</button>
      </div>
      <div class="p-5 space-y-4 overflow-y-auto">
        <div class="space-y-1.5">
          <label class="text-xs font-extrabold text-slate-700">1. 統合するフォルダを選択（2つ以上）</label>
          <div id="merge-folders-checklist" class="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50"></div>
        </div>
        <div class="space-y-2">
          <label for="merge-folders-title-input" class="text-xs font-extrabold text-slate-700 block">2. 新しいフォルダ名</label>
          <input type="text" id="merge-folders-title-input"
            placeholder="例: 英語・テスト範囲まとめ"
            class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100">
          <input type="text" id="merge-folders-desc-input"
            placeholder="メモ・説明（任意）"
            class="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100">
        </div>
        <label class="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 cursor-pointer select-none">
          <input type="checkbox" id="merge-folders-delete-originals" class="mt-0.5 w-4 h-4 rounded text-amber-600 focus:ring-amber-500">
          <span class="text-xs text-amber-900 leading-relaxed">
            <strong class="font-extrabold">統合後に元のフォルダを削除する</strong><br>
            <span class="text-[11px] text-amber-800/80">※中の単語帳セット自体は削除されず、ライブラリと新しいフォルダに残ります。</span>
          </span>
        </label>
      </div>
      <div class="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2">
        <button type="button" id="cancel-merge-folders-btn"
          class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200/70 transition">キャンセル</button>
        <button type="button" id="submit-merge-folders-btn"
          class="px-5 py-2 rounded-xl text-xs font-extrabold bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition disabled:opacity-50 disabled:cursor-not-allowed">
          統合して作成
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const closeModal = () => modal.classList.add('hidden');
  modal.querySelector('#close-merge-folders-modal-btn')?.addEventListener('click', closeModal);
  modal.querySelector('#cancel-merge-folders-btn')?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  modal.querySelector('#submit-merge-folders-btn')?.addEventListener('click', async () => {
    if (!state.currentUser) return;
    const checkedIds = [...modal.querySelectorAll('.merge-folder-checkbox:checked')].map(el => el.value);
    if (checkedIds.length < 2) {
      notify('統合するフォルダを2つ以上選択してください', 'warning');
      return;
    }
    const titleInput = modal.querySelector('#merge-folders-title-input');
    const descInput = modal.querySelector('#merge-folders-desc-input');
    const deleteOriginals = Boolean(modal.querySelector('#merge-folders-delete-originals')?.checked);
    const title = (titleInput?.value || '').trim();
    if (!title) {
      notify('新しいフォルダ名を入力してください', 'warning');
      titleInput?.focus();
      return;
    }
    if (deleteOriginals && !confirm(`選択した ${checkedIds.length} 個の元フォルダを削除します。よろしいですか？`)) {
      return;
    }

    const submitBtn = modal.querySelector('#submit-merge-folders-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = '統合中...';

    try {
      // 1. 元フォルダに含まれる全セットIDを重複なしで収集
      const { data: rows, error: fetchErr } = await supabaseClient
        .from('folder_decks')
        .select('deck_id')
        .in('folder_id', checkedIds);
      if (fetchErr) throw fetchErr;
      const uniqueDeckIds = [...new Set((rows || []).map(r => r.deck_id).filter(Boolean))];

      // 2. 新しいフォルダを作成
      const { data: created, error: createErr } = await supabaseClient
        .from('folders')
        .insert([{
          user_id: state.currentUser.id,
          title,
          description: (descInput?.value || '').trim() || null
        }])
        .select()
        .single();
      if (createErr || !created) throw createErr || new Error('フォルダ作成に失敗しました');

      // 3. セットを新しいフォルダへ紐付け
      if (uniqueDeckIds.length > 0) {
        const insertRows = uniqueDeckIds.map(deckId => ({
          folder_id: created.id,
          deck_id: deckId
        }));
        const { error: linkErr } = await supabaseClient
          .from('folder_decks')
          .upsert(insertRows, { onConflict: 'folder_id,deck_id', ignoreDuplicates: true });
        if (linkErr) throw linkErr;
      }

      // 4. オプションで元フォルダを削除
      if (deleteOriginals) {
        await supabaseClient
          .from('folders')
          .delete()
          .in('id', checkedIds)
          .eq('user_id', state.currentUser.id);
      }

      closeModal();
      notify(`「${title}」に統合しました（${uniqueDeckIds.length}セット）`, 'success');
      await loadMyFolders();
      await openFolderPage(created.id);
    } catch (err) {
      console.error('Merge folders error:', err);
      notify(`フォルダ統合エラー: ${err.message || err}`, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '統合して作成';
    }
  });

  return modal;
}

export async function openMergeFoldersModal() {
  if (!state.currentUser) return;
  if (cachedFolders.length === 0) {
    cachedFolders = await getUserFolders();
  }
  if (cachedFolders.length < 2) {
    notify('フォルダを統合するには2つ以上のフォルダが必要です', 'warning');
    return;
  }

  const modal = ensureMergeFoldersModal();
  const checklist = modal.querySelector('#merge-folders-checklist');
  checklist.innerHTML = cachedFolders.map(f => {
    const count = (f.folder_decks || []).length;
    return `
      <label class="flex items-center gap-2.5 px-3 py-2.5 cursor-pointer hover:bg-amber-50/60 transition select-none">
        <input type="checkbox" value="${f.id}" class="merge-folder-checkbox w-4 h-4 rounded text-amber-600 focus:ring-amber-500">
        <div class="min-w-0 flex-1">
          <p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(f.title)}</p>
          ${f.description ? `<p class="text-[11px] text-slate-500 truncate">${escapeHtml(f.description)}</p>` : ''}
        </div>
        <span class="text-[11px] font-bold text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-full shrink-0 tabular-nums">${count}セット</span>
      </label>
    `;
  }).join('');

  modal.querySelector('#merge-folders-title-input').value = '';
  modal.querySelector('#merge-folders-desc-input').value = '';
  modal.querySelector('#merge-folders-delete-originals').checked = false;
  modal.classList.remove('hidden');
}

export function initFolderEvents() {
  document.getElementById('open-merge-folders-modal-btn')?.addEventListener('click', () => {
    openMergeFoldersModal();
  });

  document.getElementById('create-folder-btn')?.addEventListener('click', async () => {
    const titleEl = document.getElementById('new-folder-title');
    const descEl = document.getElementById('new-folder-desc');
    const title = titleEl.value.trim();
    const desc = descEl.value.trim();
    if (!title) return notify('フォルダ名を入力してください', 'warning');
    if (!state.currentUser) return;
    const { data: created, error } = await supabaseClient
      .from('folders')
      .insert([{ user_id: state.currentUser.id, title, description: desc || null }])
      .select()
      .single();
    if (error || !created) {
      notify(`フォルダ作成エラー: ${error ? error.message : '作成に失敗しました'}`, 'error');
      return;
    }
    titleEl.value = '';
    descEl.value = '';
    notify('フォルダを作成しました', 'success');
    await openFolderPage(created.id);
  });

  document.getElementById('folder-add-deck-btn')?.addEventListener('click', async () => {
    if (!state.currentFolder || !state.currentUser) return;
    const deckIds = [...selectedFolderDeckIds];
    if (deckIds.length === 0) return notify('追加するセットを1つ以上選択してください', 'warning');
    const btn = document.getElementById('folder-add-deck-btn');
    btn.disabled = true;
    btn.textContent = '追加中...';
    const rows = deckIds.map(deckId => ({
      folder_id: state.currentFolder.id,
      deck_id: deckId
    }));
    const { error } = await supabaseClient
      .from('folder_decks')
      .upsert(rows, { onConflict: 'folder_id,deck_id', ignoreDuplicates: true });
    if (error) {
      notify(`追加エラー: ${error.message}`, 'error');
      btn.disabled = false;
    } else {
      selectedFolderDeckIds.clear();
      isFolderAddPickerOpen = false;
      notify(`${deckIds.length}件のセットをフォルダに追加しました`, 'success');
      await loadFolderDecksAndSelector(state.currentFolder.id);
    }
  });

  document.getElementById('folder-start-all-btn')?.addEventListener('click', () => {
    openStudySetupModal({
      allCards: state.folderAllCards,
      weakCards: state.folderWeakCards,
      title: `📁 ${state.currentFolder.title}`,
      onStart: ({ scope, selectedCards, rangeSummary }) => {
        const baseLabel = scope === 'starred'
          ? `📁 ${state.currentFolder.title}・⭐ 星付き`
          : scope === 'weak'
            ? `📁 ${state.currentFolder.title}・🔥 苦手`
            : `📁 ${state.currentFolder.title}・全問学習`;
        const label = rangeSummary ? `${baseLabel} (${rangeSummary})` : baseLabel;
        startQuizSession(selectedCards, {
          isWeakMode: scope === 'weak',
          scope,
          modeLabel: label,
          context: 'folder'
        });
      }
    });
  });

  document.getElementById('edit-folder-btn')?.addEventListener('click', async () => {
    if (!state.currentFolder) return;
    const newTitle = prompt('新しいフォルダ名:', state.currentFolder.title);
    if (newTitle === null) return;
    const trimmed = newTitle.trim();
    if (!trimmed) return notify('フォルダ名を入力してください', 'warning');
    const newDesc = prompt('フォルダの説明（任意）:', state.currentFolder.description || '');
    const finalDesc = newDesc !== null ? (newDesc.trim() || null) : state.currentFolder.description;
    const { data: updated, error } = await supabaseClient.rpc('update_folder_info', {
      p_folder_id: state.currentFolder.id,
      p_title: trimmed,
      p_description: finalDesc
    });
    if (error) notify(`更新エラー: ${error.message}`, 'error');
    else if (updated) {
      state.currentFolder = updated;
      document.getElementById('folder-detail-title').textContent = updated.title;
      document.getElementById('folder-detail-desc').textContent = updated.description || '説明なし';
      notify('フォルダ情報を更新しました', 'success');
    }
  });

  document.getElementById('delete-folder-btn')?.addEventListener('click', async () => {
    if (!state.currentFolder) return;
    if (!confirm('このフォルダを削除しますか？（中の単語帳セット自体は削除されず、ライブラリに残ります）')) return;
    const { error } = await supabaseClient.from('folders').delete().eq('id', state.currentFolder.id);
    if (error) notify(`削除エラー: ${error.message}`, 'error');
    else {
      state.currentFolder = null;
      notify('フォルダを削除しました', 'success');
      switchDashboardSubView('library', true, false, { libTab: 'folders' });
      showView('dashboard');
      if (window.refreshDashboard) await window.refreshDashboard();
    }
  });

  window.openFolderPage = openFolderPage;
  window.openMergeFoldersModal = openMergeFoldersModal;
  window.promptAndSaveFolderAccessCode = () => {
    if (!state.currentFolder || !state.currentUser) return;
    if (state.currentFolder.user_id !== state.currentUser.id) return;
    isEditingFolderCode = true;
    renderFolderVisibilityPanel(state.currentFolder);
    document.getElementById('folder-access-code-input')?.focus();
  };

  window.removeDeckFromFolder = async function(folderId, deckId) {
    await supabaseClient.from('folder_decks').delete().eq('folder_id', folderId).eq('deck_id', deckId);
    notify('フォルダから外しました', 'info');
    await loadFolderDecksAndSelector(folderId);
  };
}
