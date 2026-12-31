// js/deckDetail.js
import { supabaseClient, escapeHtml } from './config.js';
import { state } from './state.js';
import { fetchDisplayNames } from './auth.js';
import { updateUrlParams, showView, captureReturnContext, applyReturnButtonLabel } from './router.js';
import { getUserClasses } from './classes.js';
import { startQuizSession } from './study.js';
import { getUserFolders } from './folders.js';
import {
  loadUserStarredCards,
  updateDeckStarCountUI,
  parseTagsInput,
  collectUniqueTags
} from './studyOptions.js';
import { initImportExportEvents } from './importExport.js';
import {
  renderRichEditorHtml,
  bindRichEditors,
  getRichEditorValue,
  sanitizeRichHtml,
  getFontClass,
  FONT_OPTIONS
} from './richText.js';
import {
  renderImagePickerHtml,
  bindImagePickers,
  getPickedImageUrl,
  renderCardImageHtml
} from './imageUpload.js';
import { trackRecentAccess } from './recentTracker.js';
import { extractCardPlainText, invalidateGlobalSearchCache } from './globalSearch.js';
import { openDeckEditMode, exitDeckEditMode } from './deckEditor.js';
import { renderUniversalFlashcardItem } from './universalCards.js';
import { renderTargetBestRecordsPanel } from './testLeaderboard.js';
import { showToast, showConfirm } from './ui.js';

let latestStatsByCard = {};
let activeCardFilterMode = 'all';
let isCurrentDeckLiked = false;
let currentDeckLikesCount = 0;

/**
 * カード毎編集（インラインフォーム）でも各入力欄内の個別ツールバーを隠し、
 * 上部共通ツールバー＋コンパクト表示にするCSSを注入
 */
function ensureInlineCardEditorStyles() {
  if (document.getElementById('deck-detail-inline-editor-styles')) return;
  const style = document.createElement('style');
  style.id = 'deck-detail-inline-editor-styles';
  style.textContent = `
    /* インライン編集フォーム内の個別ツールバー（クラス名不問・buttonを持つ兄弟div）を完全に非表示 */
    [id^="card-edit-form-"] .rich-editor-toolbar,
    [id^="card-edit-form-"] [data-role="toolbar"],
    [id^="card-edit-form-"] .editor-toolbar,
    [id^="card-edit-form-"] .rich-toolbar,
    [id^="card-edit-form-"] div:has(> [contenteditable="true"]) > div:not([contenteditable="true"]):has(button),
    [id^="card-edit-form-"] div:has(> [contenteditable="true"]) > div:first-child:not([contenteditable="true"]) {
      display: none !important;
    }
    /* エディタ本体をコンパクト＆すっきり表示 */
    [id^="card-edit-form-"] [contenteditable="true"] {
      padding: 0.4rem 0.65rem !important;
      font-size: 0.85rem !important;
      line-height: 1.45 !important;
      border-top-left-radius: 0.5rem !important;
      border-top-right-radius: 0.5rem !important;
    }
  `;
  document.head.appendChild(style);
}

/**
 * インライン共通ツールバーからの装飾コマンド実行
 */
function applyInlineFormatCommand(cmd, value = null) {
  const active = document.activeElement;
  if (!active || !active.isContentEditable) {
    showToast('装飾したいテキストを選択（または入力欄をタップ）してからボタンを押してください。', 'warning');
    return;
  }
  if (cmd === 'foreColor' || cmd === 'hiliteColor') {
    document.execCommand(cmd, false, value);
  } else {
    document.execCommand(cmd, false, null);
  }
  active.dispatchEvent(new Event('input', { bubbles: true }));
}

function updateLikeButtonUI() {
  const btn = document.getElementById('toggle-like-deck-btn');
  const icon = document.getElementById('like-deck-icon');
  const countEl = document.getElementById('like-deck-count');
  if (!btn || !icon || !countEl) return;
  icon.textContent = isCurrentDeckLiked ? '❤️' : '🤍';
  countEl.textContent = String(currentDeckLikesCount);
  btn.title = isCurrentDeckLiked ? '高評価を取り消す' : 'この単語帳に高評価する';
  btn.className = isCurrentDeckLiked
    ? 'border-2 border-rose-400 bg-rose-100 hover:bg-rose-200 text-rose-800 px-3 py-2 rounded-xl font-extrabold text-xs shadow-2xs transition flex items-center gap-1'
    : 'border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 px-3 py-2 rounded-xl font-bold text-xs shadow-2xs transition flex items-center gap-1';
}

// ❤️ 高評価トグル（ファイル読み込み直後にグローバル登録）
window.handleToggleLikeDeck = async function() {
  if (!state.currentUser) {
    showToast('ログインが必要です', 'warning');
    return;
  }
  if (!state.currentDeck) return;
  const btn = document.getElementById('toggle-like-deck-btn');
  if (btn) btn.disabled = true;
  try {
    const { data, error } = await supabaseClient.rpc('toggle_deck_like', {
      p_deck_id: state.currentDeck.id
    });
    if (error) throw error;
    if (data) {
      isCurrentDeckLiked = Boolean(data.liked);
      currentDeckLikesCount = Number(data.likes_count || 0);
      state.currentDeck.likes_count = currentDeckLikesCount;
      updateLikeButtonUI();
    }
  } catch (err) {
    console.error('Like error:', err);
    showToast('高評価の更新に失敗しました: ' + (err.message || err), 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

// 📋 複製して自分用にする（ファイル読み込み直後にグローバル登録）
window.handleDuplicateDeck = async function() {
  if (!state.currentUser) {
    showToast('ログインが必要です', 'warning');
    return;
  }
  if (!state.currentDeck) return;
  const defaultTitle = `${state.currentDeck.title}（コピー）`;
  const newTitle = prompt('自分の単語帳として複製します。新しいタイトルを入力してください:', defaultTitle);
  if (newTitle === null) return;
  const btn = document.getElementById('duplicate-deck-btn');
  const origText = btn ? btn.textContent : '📋 複製';
  if (btn) {
    btn.disabled = true;
    btn.textContent = '複製中...';
  }
  try {
    const { data: newDeckId, error } = await supabaseClient.rpc('duplicate_deck', {
      p_source_deck_id: state.currentDeck.id,
      p_new_title: newTitle.trim() || defaultTitle
    });
    if (error) throw error;
    invalidateGlobalSearchCache();
    showToast('自分の単語帳として複製しました！編集画面を開きます。', 'success');
    await openDeck(newDeckId, 'edit', false);
  } catch (err) {
    console.error('Duplicate error:', err);
    showToast('複製に失敗しました: ' + (err.message || err), 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
};

function setDeckToolsDrawerState(isOpen, targetTab = null) {
  const drawer = document.getElementById('deck-tools-drawer');
  const toggleBtn = document.getElementById('toggle-deck-tools-btn');
  const chevron = document.getElementById('deck-tools-chevron');
  if (!drawer) return;
  if (isOpen) {
    drawer.classList.remove('hidden');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'true');
    if (chevron) chevron.textContent = '▲';
    switchDeckToolTab(targetTab);
  } else {
    drawer.classList.add('hidden');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
    if (chevron) chevron.textContent = '▼';
    switchDeckToolTab(null);
  }
}

function switchDeckToolTab(tabId) {
  const panesWrapper = document.getElementById('deck-tool-panes-wrapper');
  document.querySelectorAll('.deck-tool-tab').forEach(btn => {
    const active = tabId && btn.dataset.toolTab === tabId;
    btn.className = active
      ? 'deck-tool-tab text-xs font-extrabold px-3.5 py-2 rounded-xl bg-indigo-600 text-white shadow-2xs transition'
      : 'deck-tool-tab text-xs font-extrabold px-3.5 py-2 rounded-xl bg-white text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 border border-slate-200 shadow-2xs transition';
  });
  document.querySelectorAll('.deck-tool-pane').forEach(pane => {
    pane.classList.toggle('hidden', !tabId || pane.id !== `tool-pane-${tabId}`);
  });
  if (panesWrapper) {
    panesWrapper.classList.toggle('hidden', !tabId);
  }
}

function ensureDeckBestRecordsSlot() {
  let slot = document.getElementById('deck-best-records-slot');
  if (slot) return slot;
  const statAnchor = document.getElementById('stat-total-cards')?.closest('.grid');
  if (statAnchor && statAnchor.parentElement) {
    slot = document.createElement('div');
    slot.id = 'deck-best-records-slot';
    slot.className = 'my-4';
    statAnchor.insertAdjacentElement('afterend', slot);
    return slot;
  }
  const cardsListEl = document.getElementById('cards-list');
  if (cardsListEl && cardsListEl.parentElement) {
    slot = document.createElement('div');
    slot.id = 'deck-best-records-slot';
    slot.className = 'mb-4';
    cardsListEl.parentElement.insertBefore(slot, cardsListEl);
    return slot;
  }
  return null;
}

export async function openDeck(deckId, autoStudyMode = null, skipPushState = false, initialToolTab = null, isBackNav = false) {
  if (state.isEditingDeck && state.currentDeck?.id === deckId && autoStudyMode === null) {
    showView('detail');
    return;
  }
  if (!isBackNav) {
    captureReturnContext({ type: 'deck', id: deckId });
  }
  const { data: deck, error } = await supabaseClient.from('decks').select('*').eq('id', deckId).single();
  if (error || !deck) {
    showToast('単語帳が見つからないか、アクセス権限がありません', 'error');
    updateUrlParams({}, true);
    showView('dashboard');
    return;
  }
  applyReturnButtonLabel('back-to-dashboard-btn', '← ライブラリ（セット）に戻る');
  await setupAndRenderDeck(deck, autoStudyMode, skipPushState, initialToolTab);
}

export async function openDeckByShareId(shareId, autoStudyMode = null) {
  const { data: deck, error } = await supabaseClient.from('decks').select('*').eq('share_id', shareId).single();
  if (error || !deck) {
    showToast('共有リンクが無効か、非公開に設定されています', 'error');
    updateUrlParams({}, true);
    showView('dashboard');
    return;
  }
  await setupAndRenderDeck(deck, autoStudyMode, true, null);
}

function enterEditModeFromDetail(skipPushState = false) {
  if (!state.currentDeck || !state.isDeckOwner) return;
  setDeckToolsDrawerState(false);
  openDeckEditMode(state.currentDeck, state.currentCards, {
    skipPushState,
    onSaved: async () => {
      await openDeck(state.currentDeck.id, null, false);
    },
    onCancel: () => {
      updateUrlParams({ deck: state.currentDeck.id });
    }
  });
}

export async function setupAndRenderDeck(deck, autoStudyMode = null, skipPushState = false, initialToolTab = null) {
  state.currentDeck = deck;
  trackRecentAccess('decks', deck.id);
  state.isDeckOwner = state.currentUser && deck.user_id === state.currentUser.id;
  activeCardFilterMode = 'all';
  if (autoStudyMode !== 'edit') {
    exitDeckEditMode(true);
  }
  const searchInput = document.getElementById('deck-card-search-input');
  const searchClear = document.getElementById('deck-card-search-clear');
  if (searchInput) searchInput.value = '';
  if (searchClear) searchClear.classList.add('hidden');
  updateFilterChipUI();
  if (!skipPushState) {
    const params = deck.share_id && !state.isDeckOwner ? { share: deck.share_id } : { deck: deck.id };
    if (autoStudyMode) params.mode = autoStudyMode;
    updateUrlParams(params);
  }
  document.getElementById('detail-deck-title').textContent = deck.title;
  document.getElementById('detail-deck-textbook').textContent = deck.textbook_name ? `教科書: ${deck.textbook_name}` : '教科書未指定';
  await fetchDisplayNames([deck.user_id]);
  document.getElementById('detail-creator-name').textContent = state.profileCache[deck.user_id] || '作成者';
  document.getElementById('detail-creator-btn').onclick = () => window.openCreatorPage(deck.user_id);
  const sharedDeckBadge = document.getElementById('shared-deck-badge');
  const shareSettingsPanel = document.getElementById('share-settings-panel');
  const bulkImportOwnerBox = document.getElementById('bulk-import-owner-box');
  const enterEditBtn = document.getElementById('enter-deck-edit-mode-btn');
  if (state.isDeckOwner) {
    sharedDeckBadge.classList.add('hidden');
    shareSettingsPanel.classList.remove('hidden');
    if (bulkImportOwnerBox) bulkImportOwnerBox.classList.remove('hidden');
    if (enterEditBtn) enterEditBtn.classList.remove('hidden');
    document.getElementById('deck-visibility-select').value = deck.visibility || 'private';
    updateShareLinkBox(deck);
    await renderDeckClassShareToggles(deck.id);
  } else {
    sharedDeckBadge.classList.remove('hidden');
    shareSettingsPanel.classList.add('hidden');
    if (bulkImportOwnerBox) bulkImportOwnerBox.classList.add('hidden');
    if (enterEditBtn) enterEditBtn.classList.add('hidden');
  }
  await Promise.all([
    checkAndRenderLikeButton(deck),
    checkAndRenderSaveButton(deck.id),
    renderDeckFolderToggles(deck.id)
  ]);
  if (initialToolTab && state.isDeckOwner) {
    setDeckToolsDrawerState(true, initialToolTab);
  } else {
    setDeckToolsDrawerState(false, null);
  }
  await loadCardsAndStats(deck.id);
  if (autoStudyMode === 'edit' && state.isDeckOwner) {
    showView('detail');
    enterEditModeFromDetail(true);
  } else if (autoStudyMode === 'study' && state.currentCards.length > 0) {
    startQuizSession(state.currentCards, { isWeakMode: false, modeLabel: '全問学習', context: 'deck', skipPushState: true });
  } else if (autoStudyMode === 'weak' && state.weakCards.length > 0) {
    startQuizSession(state.weakCards, { isWeakMode: true, modeLabel: '🔥 苦手だけ復習', context: 'deck', skipPushState: true });
  } else {
    showView('detail');
  }
}

async function checkAndRenderLikeButton(deck) {
  const btn = document.getElementById('toggle-like-deck-btn');
  if (!btn) return;
  currentDeckLikesCount = Number(deck.likes_count || 0);
  isCurrentDeckLiked = false;
  if (state.currentUser) {
    const { data } = await supabaseClient
      .from('deck_likes')
      .select('deck_id')
      .eq('deck_id', deck.id)
      .eq('user_id', state.currentUser.id)
      .maybeSingle();
    isCurrentDeckLiked = Boolean(data);
  }
  updateLikeButtonUI();
}

function updateFilterChipUI() {
  document.querySelectorAll('.card-filter-chip').forEach(btn => {
    const isActive = btn.dataset.cardFilter === activeCardFilterMode;
    btn.className = isActive
      ? 'card-filter-chip text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-600 text-white transition'
      : 'card-filter-chip text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition';
  });
}

function updateShareLinkBox(deck) {
  const box = document.getElementById('share-link-box');
  if (!box) return;
  if (deck.visibility === 'link' || deck.visibility === 'public') {
    box.classList.remove('hidden');
    const shareUrl = new URL(window.location.href);
    shareUrl.search = `?share=${deck.share_id}`;
    const urlInput = document.getElementById('share-url-input');
    if (urlInput) urlInput.value = shareUrl.toString();
  } else {
    box.classList.add('hidden');
  }
  // アクセスコード管理エリア（linkのときだけ表示）
  let codeRow = document.getElementById('deck-access-code-row');
  if (!codeRow) {
    codeRow = document.createElement('div');
    codeRow.id = 'deck-access-code-row';
    codeRow.className = 'mt-2 pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs';
    box.appendChild(codeRow);
  }
  if (deck.visibility === 'link' && state.isDeckOwner) {
    const currentCode = deck.access_code || '';
    codeRow.classList.remove('hidden');
    codeRow.innerHTML = `
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="font-bold text-amber-800 shrink-0">🔑 現在のコード:</span>
        <code class="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-mono font-bold truncate">${currentCode ? escapeHtml(currentCode) : '未設定'}</code>
      </div>
      <button type="button" id="edit-deck-access-code-btn"
        class="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-extrabold transition shrink-0">
        ✎ コードを変更
      </button>
    `;
    document.getElementById('edit-deck-access-code-btn')?.addEventListener('click', () => {
      window.promptAndSaveDeckAccessCode();
    });
  } else {
    codeRow.classList.add('hidden');
    codeRow.innerHTML = '';
  }
}

async function checkAndRenderSaveButton(deckId) {
  const btn = document.getElementById('toggle-save-deck-btn');
  if (!state.currentUser || state.isDeckOwner) {
    btn.classList.add('hidden');
    return;
  }
  btn.classList.remove('hidden');
  const { data } = await supabaseClient.from('saved_decks').select('deck_id').eq('user_id', state.currentUser.id).eq('deck_id', deckId).maybeSingle();
  state.isCurrentDeckSaved = Boolean(data);
  updateSaveButtonUI();
}

function updateSaveButtonUI() {
  const btn = document.getElementById('toggle-save-deck-btn');
  if (state.isCurrentDeckSaved) {
    btn.textContent = '⭐ ライブラリ保存済み';
    btn.className = 'border-2 border-amber-500 bg-amber-400 hover:bg-amber-500 text-slate-900 px-3.5 py-2 rounded-xl font-bold text-xs shadow-2xs transition';
  } else {
    btn.textContent = '☆ ライブラリに保存';
    btn.className = 'border-2 border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-800 px-3.5 py-2 rounded-xl font-bold text-xs shadow-2xs transition';
  }
}

async function renderDeckClassShareToggles(deckId) {
  const box = document.getElementById('deck-class-share-box');
  const toggles = document.getElementById('deck-class-toggles');
  const userClasses = await getUserClasses();
  if (userClasses.length === 0) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  const { data: sharedRows } = await supabaseClient.from('class_decks').select('class_id').eq('deck_id', deckId);
  const sharedSet = new Set((sharedRows || []).map(r => r.class_id));
  toggles.innerHTML = userClasses.map(cls => {
    const isShared = sharedSet.has(cls.id);
    return `
      <button type="button" onclick="window.toggleDeckClassShare('${deckId}','${cls.id}', ${isShared})"
        class="text-xs px-2.5 py-1 rounded-full font-semibold border transition ${isShared ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400'}">
        ${isShared ? '✓' : '+'}${escapeHtml(cls.name)}
      </button>
    `;
  }).join('');
}

async function renderDeckFolderToggles(deckId) {
  const box = document.getElementById('deck-folder-share-box');
  const toggles = document.getElementById('deck-folder-toggles');
  if (!box || !toggles || !state.currentUser) return;
  const folders = await getUserFolders();
  if (folders.length === 0) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  toggles.innerHTML = folders.map(folder => {
    const inFolder = (folder.folder_decks || []).some(fd => fd.deck_id === deckId);
    return `
      <button type="button" onclick="window.toggleDeckFolder('${deckId}','${folder.id}', ${inFolder})"
        class="text-xs px-2.5 py-1 rounded-full font-semibold border transition ${inFolder ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-slate-600 border-slate-300 hover:border-amber-400'}">
        ${inFolder ? '✓📁' : '+📁'}${escapeHtml(folder.title)}
      </button>
    `;
  }).join('');
}

export async function loadCardsAndStats(deckId) {
  const cardsListEl = document.getElementById('cards-list');
  cardsListEl.innerHTML = '<p class="text-slate-500 text-sm">カードと学習履歴を読み込み中...</p>';
  await loadUserStarredCards();
  const bestRecordsSlot = ensureDeckBestRecordsSlot();
  if (bestRecordsSlot) {
    renderTargetBestRecordsPanel(bestRecordsSlot, { targetType: 'deck', targetId: deckId });
  }
  let { data: cards, error } = await supabaseClient
    .from('cards')
    .select('*')
    .eq('deck_id', deckId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });
  if (error && String(error.message || '').includes('position')) {
    const fallback = await supabaseClient
      .from('cards')
      .select('*')
      .eq('deck_id', deckId)
      .order('created_at', { ascending: true });
    cards = fallback.data;
    error = fallback.error;
  }
  if (error) {
    cardsListEl.innerHTML = `<p class="text-rose-500 text-sm">読み込みエラー: ${escapeHtml(error.message)}</p>`;
    return;
  }
  state.currentCards = (cards || []).map(c => ({
    ...c,
    tags: Array.isArray(c.tags) ? c.tags : []
  }));
  document.getElementById('cards-count').textContent = state.currentCards.length;
  document.getElementById('stat-total-cards').textContent = `${state.currentCards.length}枚`;
  updateDeckStarCountUI();
  if (state.currentCards.length === 0) {
    state.weakCards = [];
    latestStatsByCard = {};
    updateStatsUI(0, 0, 0);
    cardsListEl.innerHTML = `
      <div class="bg-white p-6 rounded-2xl border border-dashed border-slate-300 text-center space-y-2">
        <p class="text-sm font-bold text-slate-600">まだカードがありません</p>
        ${state.isDeckOwner ? `<button type="button" id="empty-deck-open-edit-btn" class="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2 rounded-xl transition">✎ 編集モードでカードを追加する</button>` : ''}
      </div>
    `;
    document.getElementById('empty-deck-open-edit-btn')?.addEventListener('click', () => enterEditModeFromDetail(false));
    return;
  }
  const cardIds = state.currentCards.map(c => c.id);
  const { data: logs } = await supabaseClient
    .from('learning_logs')
    .select('card_id, is_correct, reviewed_at')
    .eq('user_id', state.currentUser.id)
    .in('card_id', cardIds)
    .order('reviewed_at', { ascending: false });
  const statsByCard = {};
  let totalAttempts = 0;
  let totalCorrect = 0;
  (logs || []).forEach(log => {
    totalAttempts++;
    if (log.is_correct) totalCorrect++;
    if (!statsByCard[log.card_id]) statsByCard[log.card_id] = { attempts: 0, correct: 0, lastResult: log.is_correct };
    statsByCard[log.card_id].attempts++;
    if (log.is_correct) statsByCard[log.card_id].correct++;
  });
  latestStatsByCard = statsByCard;
  state.weakCards = state.currentCards.filter(card => {
    const st = statsByCard[card.id];
    if (!st || st.attempts === 0) return false;
    return st.lastResult === false || (st.correct / st.attempts) < 0.7;
  });
  updateStatsUI(totalAttempts, totalCorrect, state.weakCards.length);
  renderFilteredCardsList();
}

export function renderFilteredCardsList() {
  const cardsListEl = document.getElementById('cards-list');
  if (!cardsListEl) return;
  const rawQuery = document.getElementById('deck-card-search-input')?.value.trim().toLowerCase() || '';
  const filteredCards = state.currentCards.filter(card => {
    const isWeak = state.weakCards.some(w => w.id === card.id);
    const isStarred = state.starredCardIds.has(card.id);
    if (activeCardFilterMode === 'weak' && !isWeak) return false;
    if (activeCardFilterMode === 'starred' && !isStarred) return false;
    if (rawQuery) {
      const plain = extractCardPlainText(card).toLowerCase();
      const meta = `${card.page_number !== null && card.page_number !== undefined ? `p.${card.page_number} ${card.page_number}` : ''} ${card.question_number || ''}`.toLowerCase();
      const tagsText = (card.tags || []).map(t => `#${t} ${t}`).join(' ').toLowerCase();
      if (!plain.includes(rawQuery) && !meta.includes(rawQuery) && !tagsText.includes(rawQuery)) return false;
    }
    return true;
  });
  if (filteredCards.length === 0) {
    cardsListEl.innerHTML = '<p class="text-slate-500 text-xs bg-white p-4 rounded-xl border border-slate-200/80 text-center">条件に一致するカードがありません。</p>';
    return;
  }
  cardsListEl.innerHTML = filteredCards.map((card, idx) => {
    return renderUniversalFlashcardItem(card, idx, {
      stat: latestStatsByCard[card.id],
      isWeak: state.weakCards.some(w => w.id === card.id),
      isStarred: state.starredCardIds.has(card.id),
      isOwner: state.isDeckOwner
    });
  }).join('');
}

function updateStatsUI(totalAttempts, totalCorrect, weakCount) {
  document.getElementById('stat-accuracy-rate').textContent = totalAttempts > 0 ? `${Math.round((totalCorrect / totalAttempts) * 100)}%` : '--%';
  document.getElementById('stat-weak-cards').textContent = `${weakCount}枚`;
  const weakCountEl = document.getElementById('weak-cards-count');
  const weakBtnEl = document.getElementById('start-weak-study-btn');
  if (weakCountEl) weakCountEl.textContent = weakCount;
  if (weakBtnEl) weakBtnEl.disabled = weakCount === 0;
}

export function initDeckDetailEvents() {
  ensureInlineCardEditorStyles();
  const drawer = document.getElementById('deck-tools-drawer');
  document.getElementById('toggle-deck-tools-btn')?.addEventListener('click', () => {
    const isCurrentlyOpen = drawer && !drawer.classList.contains('hidden');
    setDeckToolsDrawerState(!isCurrentlyOpen, null);
  });
  document.getElementById('close-deck-tools-btn')?.addEventListener('click', () => {
    setDeckToolsDrawerState(false);
  });
  document.querySelectorAll('.deck-tool-tab').forEach(btn => {
    btn.addEventListener('click', () => switchDeckToolTab(btn.dataset.toolTab));
  });
  document.getElementById('enter-deck-edit-mode-btn')?.addEventListener('click', () => {
    enterEditModeFromDetail(false);
  });

  // アクセスコードを入力して保存する共通関数
  window.promptAndSaveDeckAccessCode = async function() {
    if (!state.currentDeck || !state.isDeckOwner) return;
    const currentCode = state.currentDeck.access_code || '';
    const input = prompt(
      '🔑 新しいアクセスコード（パスワード）を入力してください\n（例: 1234 / english2026）',
      currentCode
    );
    if (input === null) return;
    const nextCode = input.trim();
    if (!nextCode) {
      showToast('コードを入力してください。', 'warning');
      return;
    }
    const { data, error } = await supabaseClient.rpc('update_deck_settings', {
      p_deck_id: state.currentDeck.id,
      p_visibility: 'link',
      p_access_code: nextCode
    });
    if (error) {
      showToast(`コードの更新に失敗しました: ${error.message}`, 'error');
    } else if (data) {
      state.currentDeck = data;
      updateShareLinkBox(data);
      showToast('アクセスコードを更新しました！', 'success');
    }
  };

  window.openDeckTool = (tabId) => {
    if (tabId === 'edit' || tabId === 'add') {
      enterEditModeFromDetail(false);
    } else {
      setDeckToolsDrawerState(true, tabId);
    }
  };

  const cardSearchInput = document.getElementById('deck-card-search-input');
  const cardSearchClear = document.getElementById('deck-card-search-clear');
  if (cardSearchInput) {
    cardSearchInput.addEventListener('input', () => {
      if (cardSearchClear) cardSearchClear.classList.toggle('hidden', cardSearchInput.value.length === 0);
      renderFilteredCardsList();
    });
  }
  if (cardSearchClear) {
    cardSearchClear.addEventListener('click', () => {
      cardSearchInput.value = '';
      cardSearchClear.classList.add('hidden');
      renderFilteredCardsList();
      cardSearchInput.focus();
    });
  }
  document.querySelectorAll('.card-filter-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      activeCardFilterMode = btn.dataset.cardFilter || 'all';
      updateFilterChipUI();
      renderFilteredCardsList();
    });
  });

  document.getElementById('toggle-save-deck-btn').addEventListener('click', async () => {
    if (!state.currentUser || !state.currentDeck || state.isDeckOwner) return;
    if (state.isCurrentDeckSaved) {
      await supabaseClient.from('saved_decks').delete().eq('user_id', state.currentUser.id).eq('deck_id', state.currentDeck.id);
      state.isCurrentDeckSaved = false;
    } else {
      await supabaseClient.from('saved_decks').insert([{ user_id: state.currentUser.id, deck_id: state.currentDeck.id }]);
      state.isCurrentDeckSaved = true;
    }
    invalidateGlobalSearchCache();
    updateSaveButtonUI();
  });

  document.getElementById('deck-visibility-select').addEventListener('change', async (e) => {
    if (!state.currentDeck || !state.isDeckOwner) return;
    const nextVis = e.target.value;
    let nextCode = null;
    if (nextVis === 'link') {
      const currentCode = state.currentDeck.access_code || '';
      const input = prompt('🔑 アクセスコード（パスワード）を設定してください（例: 1234 / english2026）', currentCode);
      if (input === null) {
        // キャンセルされたら元の選択状態に戻す
        e.target.value = state.currentDeck.visibility || 'private';
        return;
      }
      nextCode = input.trim();
      if (!nextCode) {
        showToast('コードを入力してください。', 'warning');
        e.target.value = state.currentDeck.visibility || 'private';
        return;
      }
    }
    const { data, error } = await supabaseClient.rpc('update_deck_settings', {
      p_deck_id: state.currentDeck.id,
      p_visibility: nextVis,
      p_access_code: nextCode
    });
    if (error) {
      showToast(`公開設定の更新に失敗しました: ${error.message}`, 'error');
      e.target.value = state.currentDeck.visibility || 'private';
    } else if (data) {
      state.currentDeck = data;
      updateShareLinkBox(data);
    }
  });

  document.getElementById('copy-share-url-btn').addEventListener('click', async () => {
    const input = document.getElementById('share-url-input');
    const btn = document.getElementById('copy-share-url-btn');
    try {
      await navigator.clipboard.writeText(input.value);
      const orig = btn.textContent;
      btn.textContent = '✓ コピー完了！';
      setTimeout(() => { btn.textContent = orig; }, 2000);
    } catch {
      input.select();
      document.execCommand('copy');
      showToast('共有URLをコピーしました！', 'success');
    }
  });

  initImportExportEvents(loadCardsAndStats);
  window.openDeck = openDeck;

  window.toggleDeckClassShare = async function(deckId, classId, currentlyShared) {
    if (!state.currentUser) return;
    if (currentlyShared) {
      await supabaseClient.from('class_decks').delete().eq('class_id', classId).eq('deck_id', deckId);
    } else {
      await supabaseClient.from('class_decks').insert([{ class_id: classId, deck_id: deckId, added_by: state.currentUser.id }]);
    }
    await renderDeckClassShareToggles(deckId);
  };

  window.toggleDeckFolder = async function(deckId, folderId, currentlyInFolder) {
    if (!state.currentUser) return;
    if (currentlyInFolder) {
      await supabaseClient.from('folder_decks').delete().eq('folder_id', folderId).eq('deck_id', deckId);
    } else {
      await supabaseClient.from('folder_decks').insert([{ folder_id: folderId, deck_id: deckId }]);
    }
    await renderDeckFolderToggles(deckId);
  };

  window.deleteCard = async function(cardId) {
    if (!state.isDeckOwner) return;
    const ok = await showConfirm('このカードを削除しますか？', {
      title: 'カードの削除',
      okText: '削除する',
      danger: true
    });
    if (!ok) return;
    const { error } = await supabaseClient.from('cards').delete().eq('id', cardId);
    if (error) {
      showToast(`削除エラー: ${error.message}`, 'error');
    } else if (state.currentDeck) {
      invalidateGlobalSearchCache();
      await loadCardsAndStats(state.currentDeck.id);
      showToast('カードを削除しました', 'success');
    }
  };

  window.toggleInlineEditTag = function(cardId, tag) {
    const input = document.getElementById(`edit-tags-${cardId}`);
    if (!input) return;
    const cur = new Set(parseTagsInput(input.value));
    if (cur.has(tag)) cur.delete(tag);
    else cur.add(tag);
    input.value = [...cur].join(', ');
  };

  // インライン詳細パネル（↓ / ↑）の開閉
  window.toggleInlineEditDetails = function(cardId) {
    const panel = document.getElementById(`edit-details-panel-${cardId}`);
    const btn = document.getElementById(`edit-details-toggle-${cardId}`);
    const labelsPanel = document.getElementById(`edit-3way-labels-panel-${cardId}`);
    if (!panel || !btn) return;
    const isHidden = panel.classList.toggle('hidden');
    btn.textContent = isHidden ? '↓' : '↑';
    btn.title = isHidden ? '詳細を開く（ページ・問題番号・タグ・フォント）' : '詳細を閉じる';
    btn.className = isHidden
      ? 'w-7 h-7 shrink-0 flex items-center justify-center rounded-md text-[11px] font-extrabold border transition bg-slate-50 text-slate-400 border-slate-200 hover:bg-indigo-50 hover:text-indigo-600'
      : 'w-7 h-7 shrink-0 flex items-center justify-center rounded-md text-[11px] font-extrabold border transition bg-indigo-600 text-white border-indigo-600';
  };

  // コンパクト化したカード毎インライン編集フォーム
  window.openEditCard = function(cardId) {
    ensureInlineCardEditorStyles();
    if (!state.isDeckOwner) return;
    const card = state.currentCards.find(c => c.id === cardId);
    const formBox = document.getElementById(`card-edit-form-${cardId}`);
    if (!card || !formBox) return;
    if (!formBox.classList.contains('hidden')) {
      formBox.classList.add('hidden');
      return;
    }
    const detailsToggleBtnHtml = `
      <button type="button" id="edit-details-toggle-${cardId}" onclick="window.toggleInlineEditDetails('${cardId}')"
        class="w-7 h-7 shrink-0 flex items-center justify-center rounded-md text-[11px] font-extrabold border transition bg-slate-50 text-slate-400 border-slate-200 hover:bg-indigo-50 hover:text-indigo-600"
        title="詳細を開く（ページ・問題番号・タグ・フォント）">
        ↓
      </button>
    `;
    // 画像挿入ボタンと ↓ ボタンを同じ1行・同じ高さで並べるヘルパー
    const renderBottomBar = (pickerHtml) => `
      <div class="mt-1.5 flex items-center justify-between gap-2 min-h-[28px]">
        <div class="flex-1 min-w-0">${pickerHtml}</div>
        ${detailsToggleBtnHtml}
      </div>
    `;
    const currentFont = card.content?.font || 'sans';
    let fieldsHtml = '';
    if (card.card_type === 'basic') {
      fieldsHtml = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            ${renderRichEditorHtml({ id: `edit-front-${cardId}`, initialHtml: card.content.front, placeholder: '表面（問題・単語）', minHeightClass: 'min-h-[38px]' })}
            <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `edit-front-img-${cardId}`, initialUrl: card.content.frontImage || '', label: '表面画像' })}</div>
          </div>
          <div>
            ${renderRichEditorHtml({ id: `edit-back-${cardId}`, initialHtml: card.content.back, placeholder: '裏面（答え・意味）', minHeightClass: 'min-h-[38px]' })}
            ${renderBottomBar(renderImagePickerHtml({ id: `edit-back-img-${cardId}`, initialUrl: card.content.backImage || '', label: '裏面画像' }))}
          </div>
        </div>
      `;
    } else if (card.card_type === 'three_way') {
      const lb = card.content.labels || {};
      fieldsHtml = `
        <div class="space-y-1.5">
          <div id="edit-3way-labels-panel-${cardId}" class="grid grid-cols-3 gap-1.5">
            <input type="text" id="edit-3way-label-a-${cardId}" value="${escapeHtml(lb.a || '要素A')}" class="w-full border border-slate-300 rounded px-2 py-0.5 text-[11px] bg-white" placeholder="項目名A">
            <input type="text" id="edit-3way-label-b-${cardId}" value="${escapeHtml(lb.b || '要素B')}" class="w-full border border-slate-300 rounded px-2 py-0.5 text-[11px] bg-white" placeholder="項目名B">
            <input type="text" id="edit-3way-label-c-${cardId}" value="${escapeHtml(lb.c || '要素C')}" class="w-full border border-slate-300 rounded px-2 py-0.5 text-[11px] bg-white" placeholder="項目名C">
          </div>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-1.5">
            <div>
              ${renderRichEditorHtml({ id: `edit-3way-a-${cardId}`, initialHtml: card.content.a, placeholder: lb.a || '要素A', minHeightClass: 'min-h-[36px]' })}
              <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `edit-3way-a-img-${cardId}`, initialUrl: card.content.aImage || '', label: '画像A' })}</div>
            </div>
            <div>
              ${renderRichEditorHtml({ id: `edit-3way-b-${cardId}`, initialHtml: card.content.b, placeholder: lb.b || '要素B', minHeightClass: 'min-h-[36px]' })}
              <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `edit-3way-b-img-${cardId}`, initialUrl: card.content.bImage || '', label: '画像B' })}</div>
            </div>
            <div>
              ${renderRichEditorHtml({ id: `edit-3way-c-${cardId}`, initialHtml: card.content.c, placeholder: lb.c || '要素C', minHeightClass: 'min-h-[36px]' })}
              ${renderBottomBar(renderImagePickerHtml({ id: `edit-3way-c-img-${cardId}`, initialUrl: card.content.cImage || '', label: '画像C' }))}
            </div>
          </div>
        </div>
      `;
    } else if (card.card_type === 'order') {
      fieldsHtml = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            ${renderRichEditorHtml({ id: `edit-prompt-${cardId}`, initialHtml: card.content.prompt, placeholder: '問題文', minHeightClass: 'min-h-[38px]' })}
            <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `edit-img-${cardId}`, initialUrl: card.content.image || '', label: '問題画像' })}</div>
          </div>
          <div class="flex flex-col">
            <textarea id="edit-items-${cardId}" rows="3" class="w-full border border-slate-300 rounded-lg p-1.5 text-xs bg-white leading-snug" placeholder="正解順（1行に1つずつ）">${escapeHtml(card.content.items.join('\n'))}</textarea>
            <div class="mt-1.5 min-h-[28px] flex items-center justify-end">${detailsToggleBtnHtml}</div>
          </div>
        </div>
      `;
    } else if (card.card_type === 'multi_element') {
      fieldsHtml = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            ${renderRichEditorHtml({ id: `edit-prompt-${cardId}`, initialHtml: card.content.prompt, placeholder: '問題文', minHeightClass: 'min-h-[38px]' })}
            <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `edit-img-${cardId}`, initialUrl: card.content.image || '', label: '問題画像' })}</div>
          </div>
          <div class="flex flex-col">
            <textarea id="edit-answers-${cardId}" rows="3" class="w-full border border-slate-300 rounded-lg p-1.5 text-xs bg-white leading-snug" placeholder="正解要素（1行に1つ・順不同）">${escapeHtml(card.content.answers.join('\n'))}</textarea>
            <div class="mt-1.5 min-h-[28px] flex items-center justify-end">${detailsToggleBtnHtml}</div>
          </div>
        </div>
      `;
    } else if (card.card_type === 'cloze') {
      fieldsHtml = `
        <div>
          ${renderRichEditorHtml({ id: `edit-cloze-${cardId}`, initialHtml: card.content.text, placeholder: '穴埋め文章（{{語句}} で空欄指定）', minHeightClass: 'min-h-[42px]' })}
          ${renderBottomBar(renderImagePickerHtml({ id: `edit-img-${cardId}`, initialUrl: card.content.image || '', label: '図表・参考画像' }))}
        </div>
      `;
    }
    const existingDeckTags = collectUniqueTags(state.currentCards);
    const cardTags = Array.isArray(card.tags) ? card.tags : [];
    const tagQuickChips = existingDeckTags.length > 0
      ? `
        <div class="flex flex-wrap items-center gap-1 mt-1">
          <span class="text-[10px] text-slate-400">既存タグ:</span>
          ${existingDeckTags.map(t => `
            <button type="button" onclick="window.toggleInlineEditTag('${cardId}','${escapeHtml(t)}')"
              class="text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-slate-300 bg-white text-slate-600 hover:border-indigo-400">
              +${escapeHtml(t)}
            </button>
          `).join('')}
        </div>
      `
      : '';
    formBox.innerHTML = `
      <div class="space-y-2">
        <!-- 共通装飾ツールバー（インライン編集用） -->
        <div class="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center gap-1 text-xs">
          <span class="text-[10px] font-bold text-slate-400 mr-1 hidden sm:inline">装飾:</span>
          <button type="button" data-inline-fmt-cmd="bold" class="inline-fmt-btn px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-indigo-50 font-black text-slate-800" title="太字">B</button>
          <button type="button" data-inline-fmt-cmd="italic" class="inline-fmt-btn px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-indigo-50 italic font-serif text-slate-800" title="斜体">I</button>
          <button type="button" data-inline-fmt-cmd="underline" class="inline-fmt-btn px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-indigo-50 underline text-slate-800" title="下線">U</button>
          <span class="w-px h-4 bg-slate-300 mx-0.5"></span>
          <button type="button" data-inline-fmt-cmd="foreColor" data-inline-fmt-val="#dc2626" class="inline-fmt-btn px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-rose-50 font-bold text-rose-600" title="赤文字">A</button>
          <button type="button" data-inline-fmt-cmd="foreColor" data-inline-fmt-val="#2563eb" class="inline-fmt-btn px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-blue-50 font-bold text-blue-600" title="青文字">A</button>
          <button type="button" data-inline-fmt-cmd="foreColor" data-inline-fmt-val="#059669" class="inline-fmt-btn px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-emerald-50 font-bold text-emerald-600" title="緑文字">A</button>
          <span class="w-px h-4 bg-slate-300 mx-0.5"></span>
          <button type="button" data-inline-fmt-cmd="hiliteColor" data-inline-fmt-val="#fef08a" class="inline-fmt-btn px-2 py-0.5 rounded border border-amber-200 bg-amber-100 hover:bg-amber-200 font-bold text-amber-900" title="黄マーカー">マーカー</button>
          <button type="button" data-inline-fmt-cmd="removeFormat" class="inline-fmt-btn px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 ml-auto text-[11px] font-bold" title="書式クリア">クリア</button>
        </div>
        ${fieldsHtml}
        <!-- 折りたたみ詳細エリア（フォント・ページ番号・問題番号・タグ） -->
        <div id="edit-details-panel-${cardId}" class="hidden grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-100">
          <div>
            <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">フォント</label>
            <select id="edit-font-${cardId}" class="w-full text-[11px] border border-slate-300 rounded-md px-1.5 py-1 bg-white text-slate-700">
              ${FONT_OPTIONS.map(f => `<option value="${f.id}" ${currentFont === f.id ? 'selected' : ''}>${f.label}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">📖 ページ</label>
            <input type="number" id="edit-page-${cardId}" value="${card.page_number !== null && card.page_number !== undefined ? card.page_number : ''}" class="w-full border border-slate-300 rounded-md px-2 py-1 text-[11px] bg-white" placeholder="例: 42">
          </div>
          <div>
            <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">🔢 問題番号</label>
            <input type="text" id="edit-qnum-${cardId}" value="${card.question_number ? escapeHtml(card.question_number) : ''}" class="w-full border border-slate-300 rounded-md px-2 py-1 text-[11px] bg-white" placeholder="例: 問3">
          </div>
          <div class="col-span-2">
            <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">🏷️ タグ（カンマ区切り可）</label>
            <input type="text" id="edit-tags-${cardId}" value="${escapeHtml(cardTags.join(', '))}" placeholder="例: 第1章, 重要" class="w-full border border-slate-300 rounded-md px-2 py-1 text-[11px] bg-white">
            ${tagQuickChips}
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" onclick="document.getElementById('card-edit-form-${cardId}').classList.add('hidden')" class="text-xs bg-white border border-slate-300 text-slate-600 px-3 py-1 rounded-lg font-semibold">キャンセル</button>
          <button type="button" onclick="window.saveEditedCard('${cardId}')" class="text-xs bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1 rounded-lg font-bold">✓ 変更を保存</button>
        </div>
      </div>
    `;
    formBox.classList.remove('hidden');
    bindRichEditors(formBox);
    bindImagePickers(formBox);
    // 共通ツールバーのイベント（mousedownで選択範囲を保持）
    formBox.querySelectorAll('.inline-fmt-btn').forEach(btn => {
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        applyInlineFormatCommand(btn.dataset.inlineFmtCmd, btn.dataset.inlineFmtVal || null);
      });
    });
  };

  window.saveEditedCard = async function(cardId) {
    if (!state.isDeckOwner || !state.currentDeck) return;
    const card = state.currentCards.find(c => c.id === cardId);
    if (!card) return;
    const font = document.getElementById(`edit-font-${cardId}`)?.value || card.content?.font || 'sans';
    let newContent = null;
    if (card.card_type === 'basic') {
      const frontObj = getRichEditorValue(`edit-front-${cardId}`);
      const backObj = getRichEditorValue(`edit-back-${cardId}`);
      const frontImage = getPickedImageUrl(`edit-front-img-${cardId}`) || null;
      const backImage = getPickedImageUrl(`edit-back-img-${cardId}`) || null;
      if ((!frontObj.text && !frontImage) || (!backObj.text && !backImage)) {
        return showToast('表面と裏面の両方に文字または画像を入力してください', 'warning');
      }
      newContent = { front: frontObj.html, back: backObj.html, frontImage, backImage, font };
    } else if (card.card_type === 'three_way') {
      const aObj = getRichEditorValue(`edit-3way-a-${cardId}`);
      const bObj = getRichEditorValue(`edit-3way-b-${cardId}`);
      const cObj = getRichEditorValue(`edit-3way-c-${cardId}`);
      const aImage = getPickedImageUrl(`edit-3way-a-img-${cardId}`) || null;
      const bImage = getPickedImageUrl(`edit-3way-b-img-${cardId}`) || null;
      const cImage = getPickedImageUrl(`edit-3way-c-img-${cardId}`) || null;
      if ((!aObj.text && !aImage) || (!bObj.text && !bImage) || (!cObj.text && !cImage)) {
        return showToast('要素A・要素B・要素Cの3つすべてに文字または画像を入力してください', 'warning');
      }
      const labelA = document.getElementById(`edit-3way-label-a-${cardId}`)?.value.trim() || card.content?.labels?.a || '要素A';
      const labelB = document.getElementById(`edit-3way-label-b-${cardId}`)?.value.trim() || card.content?.labels?.b || '要素B';
      const labelC = document.getElementById(`edit-3way-label-c-${cardId}`)?.value.trim() || card.content?.labels?.c || '要素C';
      newContent = {
        a: aObj.html,
        b: bObj.html,
        c: cObj.html,
        aImage,
        bImage,
        cImage,
        labels: { a: labelA, b: labelB, c: labelC },
        font
      };
    } else if (card.card_type === 'order') {
      const promptObj = getRichEditorValue(`edit-prompt-${cardId}`);
      const image = getPickedImageUrl(`edit-img-${cardId}`) || null;
      const items = document.getElementById(`edit-items-${cardId}`).value.split('\n').map(s => s.trim()).filter(Boolean);
      if (!promptObj.text || items.length < 2) return showToast('問題文と2つ以上の要素を入力してください', 'warning');
      newContent = { prompt: promptObj.html, items, image, font };
    } else if (card.card_type === 'multi_element') {
      const promptObj = getRichEditorValue(`edit-prompt-${cardId}`);
      const image = getPickedImageUrl(`edit-img-${cardId}`) || null;
      const answers = document.getElementById(`edit-answers-${cardId}`).value.split('\n').map(s => s.trim()).filter(Boolean);
      if (!promptObj.text || answers.length < 2) return showToast('問題文と2つ以上の正解要素を入力してください', 'warning');
      newContent = { prompt: promptObj.html, answers, image, font };
    } else if (card.card_type === 'cloze') {
      const clozeObj = getRichEditorValue(`edit-cloze-${cardId}`);
      const image = getPickedImageUrl(`edit-img-${cardId}`) || null;
      if (!clozeObj.text || [...clozeObj.text.matchAll(/\{\{(.+?)\}\}/g)].length === 0) return showToast('空欄部分を {{答え}} で囲んでください', 'warning');
      newContent = { text: clozeObj.html, image, font };
    }
    const pageStr = document.getElementById(`edit-page-${cardId}`)?.value;
    const pageVal = pageStr !== undefined && pageStr !== '' ? parseInt(pageStr, 10) : (pageStr === '' ? null : card.page_number ?? null);
    const qNumEl = document.getElementById(`edit-qnum-${cardId}`);
    const qNumVal = qNumEl ? (qNumEl.value.trim() || null) : (card.question_number ?? null);
    const tagsEl = document.getElementById(`edit-tags-${cardId}`);
    const tagsVal = tagsEl ? parseTagsInput(tagsEl.value) : (Array.isArray(card.tags) ? card.tags : []);
    const { error } = await supabaseClient.rpc('update_card_item', {
      p_card_id: cardId,
      p_content: newContent,
      p_page_number: pageVal,
      p_question_number: qNumVal,
      p_tags: tagsVal
    });
    if (error) showToast(`カード更新エラー: ${error.message}`, 'error');
    else {
      trackRecentAccess('decks', state.currentDeck.id);
      invalidateGlobalSearchCache();
      await loadCardsAndStats(state.currentDeck.id);
      showToast('変更を保存しました', 'success');
    }
  };
}
