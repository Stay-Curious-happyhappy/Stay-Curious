// js/deckEditor.js
import { supabaseClient, escapeHtml } from './config.js';
import { state } from './state.js';
import { updateUrlParams, switchDashboardSubView, showView } from './router.js';
import {
  renderRichEditorHtml,
  bindRichEditors,
  getRichEditorValue,
  FONT_OPTIONS
} from './richText.js';
import {
  renderImagePickerHtml,
  bindImagePickers,
  getPickedImageUrl
} from './imageUpload.js';
import { invalidateGlobalSearchCache } from './globalSearch.js';
import { trackRecentAccess } from './recentTracker.js';
import { parseTagsInput, collectUniqueTags } from './studyOptions.js';

const DRAFT_STORAGE_PREFIX = 'sc_deck_edit_draft_';
let draftCards = [];
let deletedCardIds = [];
let draggingIndex = null;
let onSavedCallback = null;
let onCancelCallback = null;
let isEditModeDirty = false;
let isBeforeUnloadBound = false;

// 折りたたみ状態の管理（カードUID単位）
let expandedDetailsUids = new Set(); // 「ページ・問題番号・タグ・フォント」を展開中のUID
let collapsedCardUids = new Set();   // カード自体を1行に折りたたんでいるUID

// セット全体の3面カード用デフォルト要素名
let deckDefaultThreeWayLabels = { a: '要素A', b: '要素B', c: '要素C' };

function getLatestThreeWayLabels() {
  return {
    a: deckDefaultThreeWayLabels.a || '要素A',
    b: deckDefaultThreeWayLabels.b || '要素B',
    c: deckDefaultThreeWayLabels.c || '要素C'
  };
}

function renderThreeWayDefaultBar() {
  const bar = document.getElementById('deck-editor-3way-defaults-bar');
  if (!bar) return;
  const hasThreeWay = draftCards.some((c) => c.card_type === 'three_way');
  if (!hasThreeWay) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  const la = document.getElementById('deck-editor-default-la');
  const lb = document.getElementById('deck-editor-default-lb');
  const lc = document.getElementById('deck-editor-default-lc');
  if (la && document.activeElement !== la) la.value = deckDefaultThreeWayLabels.a;
  if (lb && document.activeElement !== lb) lb.value = deckDefaultThreeWayLabels.b;
  if (lc && document.activeElement !== lc) lc.value = deckDefaultThreeWayLabels.c;
}

/**
 * セット内で初めての3面カードを作るときに、3つの要素名を先に設定するモーダル
 * （設定後はタイトル下の一括変更欄や各カードのラベル欄からいつでも変更可能）
 */
function promptInitialThreeWayLabels() {
  return new Promise((resolve) => {
    const existing = document.getElementById('sc-3way-init-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'sc-3way-init-modal';
    modal.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4">
        <div class="space-y-1">
          <h3 class="text-base font-extrabold text-slate-900">🃏 3面カードの要素名を設定</h3>
          <p class="text-xs text-slate-500">最初に3つの要素名を決めておくと、以降の3面カードにも自動で引き継がれます。（あとから個別にも一括にも変更できます）</p>
        </div>
        <div class="space-y-2.5">
          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-0.5">要素Aの名前</label>
            <input type="text" id="sc-3way-init-a" value="" placeholder="例: 白文 / 英語 / 単語"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-0.5">要素Bの名前</label>
            <input type="text" id="sc-3way-init-b" value="" placeholder="例: 書き下し文 / 発音 / 読み"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 mb-0.5">要素Cの名前</label>
            <input type="text" id="sc-3way-init-c" value="" placeholder="例: 現代語訳 / 日本語訳 / 意味"
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" id="sc-3way-init-cancel"
            class="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 bg-white hover:bg-slate-100 text-slate-700">
            キャンセル
          </button>
          <button type="button" id="sc-3way-init-ok"
            class="px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-700 text-white shadow-sm">
            この要素名で作成
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const inputA = modal.querySelector('#sc-3way-init-a');
    inputA?.focus();

    const cleanup = (result) => {
      modal.remove();
      resolve(result);
    };

    modal.querySelector('#sc-3way-init-cancel')?.addEventListener('click', () => cleanup(null));
    modal.querySelector('#sc-3way-init-ok')?.addEventListener('click', () => {
      cleanup({
        a: modal.querySelector('#sc-3way-init-a')?.value.trim() || '要素A',
        b: modal.querySelector('#sc-3way-init-b')?.value.trim() || '要素B',
        c: modal.querySelector('#sc-3way-init-c')?.value.trim() || '要素C'
      });
    });
  });
}

function handleBeforeUnload(e) {
  if (!state.isEditingDeck || !isEditModeDirty) return;
  e.preventDefault();
  e.returnValue = '';
}

function bindBeforeUnloadGuard() {
  if (isBeforeUnloadBound) return;
  window.addEventListener('beforeunload', handleBeforeUnload);
  isBeforeUnloadBound = true;
}

/**
 * 編集モード中のみ、各カード内の個別リッチエディタツールバーを非表示にするスタイルを注入
 * （上部固定の共通ツールバーを使うため）
 */
function ensureCompactEditorStyles() {
  if (document.getElementById('deck-editor-compact-styles')) return;
  const style = document.createElement('style');
  style.id = 'deck-editor-compact-styles';
  style.textContent = `
    /* 各カード内の個別ツールバー（クラス名不問・buttonを持つ兄弟div）を完全に非表示 */
    #deck-edit-mode-container .rich-editor-toolbar,
    #deck-edit-mode-container [data-role="toolbar"],
    #deck-edit-mode-container .editor-toolbar,
    #deck-edit-mode-container .rich-toolbar,
    #deck-edit-mode-container .deck-editor-card-row div:has(> [contenteditable="true"]) > div:not([contenteditable="true"]):has(button),
    #deck-edit-mode-container .deck-editor-card-row div:has(> [contenteditable="true"]) > div:first-child:not([contenteditable="true"]) {
      display: none !important;
    }
    /* エディタ本体をコンパクト＆すっきり表示 */
    #deck-edit-mode-container [contenteditable="true"] {
      padding: 0.4rem 0.65rem !important;
      font-size: 0.85rem !important;
      line-height: 1.45 !important;
      border-top-left-radius: 0.5rem !important;
      border-top-right-radius: 0.5rem !important;
    }
  `;
  document.head.appendChild(style);
}

function saveDraftToSession(deckId) {
  if (!deckId) return;
  try {
    syncDraftFromDom();
    const title = document.getElementById('deck-editor-title-input')?.value ?? '';
    const textbook = document.getElementById('deck-editor-textbook-input')?.value ?? '';
    sessionStorage.setItem(
      DRAFT_STORAGE_PREFIX + deckId,
      JSON.stringify({
        title,
        textbook,
        draftCards,
        deletedCardIds,
        defaultThreeWayLabels: deckDefaultThreeWayLabels,
        savedAt: Date.now()
      })
    );
    isEditModeDirty = true;
  } catch {
    // storage制限時は無視
  }
}

function loadDraftFromSession(deckId) {
  if (!deckId) return null;
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_PREFIX + deckId);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearDeckEditDraft(deckId) {
  isEditModeDirty = false;
  if (!deckId) return;
  try {
    sessionStorage.removeItem(DRAFT_STORAGE_PREFIX + deckId);
  } catch {}
}

/**
 * アプリ内ページ遷移前に未保存の編集内容があるか確認するガード
 * （遷移を中止したい場合は true を返す）
 */
export async function confirmLeaveDeckEditMode() {
  if (!state.isEditingDeck || !isEditModeDirty) return false;
  const ok = await showConfirm('編集中の未保存データがあります。このページを離れますか？\n（下書きは自動保存されています）', {
    title: '編集の中断',
    okText: '離れる',
    cancelText: '編集を続ける',
    danger: true
  });
  if (!ok) return true;
  if (state.currentDeck?.id) {
    saveDraftToSession(state.currentDeck.id);
  }
  return false;
}

function createTempId() {
  return 'new_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
}

function buildDefaultContent(cardType, inheritedLabels = null) {
  if (cardType === 'basic') return { front: '', back: '', frontImage: null, backImage: null, font: 'sans' };
  if (cardType === 'three_way') {
    const lb = inheritedLabels || getLatestThreeWayLabels();
    return {
      a: '', b: '', c: '',
      aImage: null, bImage: null, cImage: null,
      labels: { a: lb.a || '要素A', b: lb.b || '要素B', c: lb.c || '要素C' },
      font: 'sans'
    };
  }
  if (cardType === 'order') return { prompt: '', items: ['', ''], image: null, font: 'sans' };
  if (cardType === 'multi_element') return { prompt: '', answers: ['', ''], image: null, font: 'sans' };
  if (cardType === 'cloze') return { text: '', image: null, font: 'sans' };
  return { front: '', back: '', font: 'sans' };
}

function stripHtml(html = '') {
  const div = document.createElement('div');
  div.innerHTML = html || '';
  return (div.textContent || '').trim();
}

function getCardTypeLabel(type) {
  if (type === 'basic') return '一問一答';
  if (type === 'three_way') return '3面';
  if (type === 'order') return '並べ替え';
  if (type === 'multi_element') return '複数要素';
  if (type === 'cloze') return '穴埋め';
  return type;
}

function getCardSummaryText(card) {
  const c = card.content || {};
  if (card.card_type === 'basic') {
    return `${stripHtml(c.front) || '（空）'}  /  ${stripHtml(c.back) || '（空）'}`;
  }
  if (card.card_type === 'three_way') {
    return `${stripHtml(c.a) || '（空）'} / ${stripHtml(c.b) || '（空）'} / ${stripHtml(c.c) || '（空）'}`;
  }
  if (card.card_type === 'order') {
    return `${stripHtml(c.prompt) || '（問題文なし）'} → ${(c.items || []).filter(Boolean).join(' ')}`;
  }
  if (card.card_type === 'multi_element') {
    return `${stripHtml(c.prompt) || '（問題文なし）'} → ${(c.answers || []).filter(Boolean).join(', ')}`;
  }
  if (card.card_type === 'cloze') {
    return stripHtml(c.text) || '（空）';
  }
  return '';
}

function hasCardImage(card) {
  const c = card.content || {};
  return Boolean(c.frontImage || c.backImage || c.aImage || c.bImage || c.cImage || c.image);
}

/**
 * 編集画面上の現在の入力値を draftCards 配列に同期
 */
function syncDraftFromDom() {
  const listEl = document.getElementById('deck-editor-cards-list');
  if (!listEl) return;
  draftCards.forEach((card, idx) => {
    const itemEl = listEl.querySelector(`[data-editor-idx="${idx}"]`);
    if (!itemEl) return;
    const uid = card._uid;
    const fontEl = document.getElementById(`ed-font-${uid}`);
    const pageEl = document.getElementById(`ed-page-${uid}`);
    const qNumEl = document.getElementById(`ed-qnum-${uid}`);
    const tagsEl = document.getElementById(`ed-tags-${uid}`);
    const font = fontEl?.value || card.content?.font || 'sans';
    if (pageEl) card.page_number = pageEl.value !== '' ? parseInt(pageEl.value, 10) : null;
    if (qNumEl) card.question_number = qNumEl.value.trim() || null;
    if (tagsEl) card.tags = parseTagsInput(tagsEl.value);
    if (card.card_type === 'basic') {
      const frontEl = document.getElementById(`ed-front-${uid}`);
      const backEl = document.getElementById(`ed-back-${uid}`);
      if (frontEl || backEl) {
        const frontObj = getRichEditorValue(`ed-front-${uid}`);
        const backObj = getRichEditorValue(`ed-back-${uid}`);
        card.content = {
          ...card.content,
          front: frontObj.html,
          back: backObj.html,
          frontImage: document.getElementById(`ed-front-img-${uid}-url`) ? (getPickedImageUrl(`ed-front-img-${uid}`) || null) : card.content?.frontImage || null,
          backImage: document.getElementById(`ed-back-img-${uid}-url`) ? (getPickedImageUrl(`ed-back-img-${uid}`) || null) : card.content?.backImage || null,
          font
        };
      }
    } else if (card.card_type === 'three_way') {
      const aEl = document.getElementById(`ed-3way-a-${uid}`);
      if (aEl) {
        const aObj = getRichEditorValue(`ed-3way-a-${uid}`);
        const bObj = getRichEditorValue(`ed-3way-b-${uid}`);
        const cObj = getRichEditorValue(`ed-3way-c-${uid}`);
        card.content = {
          ...card.content,
          a: aObj.html,
          b: bObj.html,
          c: cObj.html,
          aImage: document.getElementById(`ed-3way-a-img-${uid}-url`) ? (getPickedImageUrl(`ed-3way-a-img-${uid}`) || null) : card.content?.aImage || null,
          bImage: document.getElementById(`ed-3way-b-img-${uid}-url`) ? (getPickedImageUrl(`ed-3way-b-img-${uid}`) || null) : card.content?.bImage || null,
          cImage: document.getElementById(`ed-3way-c-img-${uid}-url`) ? (getPickedImageUrl(`ed-3way-c-img-${uid}`) || null) : card.content?.cImage || null,
          labels: {
            a: document.getElementById(`ed-3way-la-${uid}`)?.value.trim() || card.content?.labels?.a || '要素A',
            b: document.getElementById(`ed-3way-lb-${uid}`)?.value.trim() || card.content?.labels?.b || '要素B',
            c: document.getElementById(`ed-3way-lc-${uid}`)?.value.trim() || card.content?.labels?.c || '要素C'
          },
          font
        };
      }
    } else if (card.card_type === 'order') {
      const promptEl = document.getElementById(`ed-prompt-${uid}`);
      if (promptEl) {
        const promptObj = getRichEditorValue(`ed-prompt-${uid}`);
        const rawLines = document.getElementById(`ed-items-${uid}`)?.value || '';
        card.content = {
          ...card.content,
          prompt: promptObj.html,
          items: rawLines.split('\n').map(s => s.trim()),
          image: document.getElementById(`ed-img-${uid}-url`) ? (getPickedImageUrl(`ed-img-${uid}`) || null) : card.content?.image || null,
          font
        };
      }
    } else if (card.card_type === 'multi_element') {
      const promptEl = document.getElementById(`ed-prompt-${uid}`);
      if (promptEl) {
        const promptObj = getRichEditorValue(`ed-prompt-${uid}`);
        const rawLines = document.getElementById(`ed-answers-${uid}`)?.value || '';
        card.content = {
          ...card.content,
          prompt: promptObj.html,
          answers: rawLines.split('\n').map(s => s.trim()),
          image: document.getElementById(`ed-img-${uid}-url`) ? (getPickedImageUrl(`ed-img-${uid}`) || null) : card.content?.image || null,
          font
        };
      }
    } else if (card.card_type === 'cloze') {
      const clozeEl = document.getElementById(`ed-cloze-${uid}`);
      if (clozeEl) {
        const clozeObj = getRichEditorValue(`ed-cloze-${uid}`);
        card.content = {
          ...card.content,
          text: clozeObj.html,
          image: document.getElementById(`ed-img-${uid}-url`) ? (getPickedImageUrl(`ed-img-${uid}`) || null) : card.content?.image || null,
          font
        };
      }
    }
  });
}

function renderCardEditorFields(card, showDetails, detailsToggleBtnHtml = '') {
  const uid = card._uid;
  const c = card.content || {};

  // 画像ピッカーと詳細ボタン(↓/↑)を同じ1行・同じ高さで並べるヘルパー
  const renderBottomBar = (pickerHtml) => `
    <div class="mt-1.5 flex items-center justify-between gap-2 min-h-[28px]">
      <div class="flex-1 min-w-0">${pickerHtml}</div>
      ${detailsToggleBtnHtml}
    </div>
  `;

  if (card.card_type === 'basic') {
    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
        <div>
          ${renderRichEditorHtml({ id: `ed-front-${uid}`, initialHtml: c.front || '', placeholder: '表面（問題・単語）', minHeightClass: 'min-h-[38px]' })}
          <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `ed-front-img-${uid}`, initialUrl: c.frontImage || '', label: '表面画像' })}</div>
        </div>
        <div>
          ${renderRichEditorHtml({ id: `ed-back-${uid}`, initialHtml: c.back || '', placeholder: '裏面（答え・意味）', minHeightClass: 'min-h-[38px]' })}
          ${renderBottomBar(renderImagePickerHtml({ id: `ed-back-img-${uid}`, initialUrl: c.backImage || '', label: '裏面画像' }))}
        </div>
      </div>
    `;
  }

  if (card.card_type === 'three_way') {
    const lb = c.labels || {};
    return `
      <div class="space-y-1.5">
        <div class="grid grid-cols-3 gap-1.5">
          <input type="text" id="ed-3way-la-${uid}" value="${escapeHtml(lb.a || '要素A')}" class="w-full border border-slate-300 rounded px-2 py-0.5 text-[11px] font-bold text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="項目名A" title="このカードだけの要素名（全体は変わりません）">
          <input type="text" id="ed-3way-lb-${uid}" value="${escapeHtml(lb.b || '要素B')}" class="w-full border border-slate-300 rounded px-2 py-0.5 text-[11px] font-bold text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="項目名B" title="このカードだけの要素名（全体は変わりません）">
          <input type="text" id="ed-3way-lc-${uid}" value="${escapeHtml(lb.c || '要素C')}" class="w-full border border-slate-300 rounded px-2 py-0.5 text-[11px] font-bold text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500" placeholder="項目名C" title="このカードだけの要素名（全体は変わりません）">
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-1.5">
          <div>
            ${renderRichEditorHtml({ id: `ed-3way-a-${uid}`, initialHtml: c.a || '', placeholder: lb.a || '要素A', minHeightClass: 'min-h-[36px]' })}
            <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `ed-3way-a-img-${uid}`, initialUrl: c.aImage || '', label: '画像A' })}</div>
          </div>
          <div>
            ${renderRichEditorHtml({ id: `ed-3way-b-${uid}`, initialHtml: c.b || '', placeholder: lb.b || '要素B', minHeightClass: 'min-h-[36px]' })}
            <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `ed-3way-b-img-${uid}`, initialUrl: c.bImage || '', label: '画像B' })}</div>
          </div>
          <div>
            ${renderRichEditorHtml({ id: `ed-3way-c-${uid}`, initialHtml: c.c || '', placeholder: lb.c || '要素C', minHeightClass: 'min-h-[36px]' })}
            ${renderBottomBar(renderImagePickerHtml({ id: `ed-3way-c-img-${uid}`, initialUrl: c.cImage || '', label: '画像C' }))}
          </div>
        </div>
      </div>
    `;
  }

  if (card.card_type === 'order') {
    const itemsText = Array.isArray(c.items) ? c.items.join('\n') : '';
    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
        <div>
          ${renderRichEditorHtml({ id: `ed-prompt-${uid}`, initialHtml: c.prompt || '', placeholder: '問題文（日本語訳など）', minHeightClass: 'min-h-[38px]' })}
          <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `ed-img-${uid}`, initialUrl: c.image || '', label: '問題画像' })}</div>
        </div>
        <div class="flex flex-col">
          <textarea id="ed-items-${uid}" rows="3" class="w-full border border-slate-300 rounded-lg p-1.5 text-xs bg-white leading-snug" placeholder="正解順（1行に1つずつ）">${escapeHtml(itemsText)}</textarea>
          <div class="mt-1.5 min-h-[28px] flex items-center justify-end">${detailsToggleBtnHtml}</div>
        </div>
      </div>
    `;
  }

  if (card.card_type === 'multi_element') {
    const ansText = Array.isArray(c.answers) ? c.answers.join('\n') : '';
    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
        <div>
          ${renderRichEditorHtml({ id: `ed-prompt-${uid}`, initialHtml: c.prompt || '', placeholder: '問題文', minHeightClass: 'min-h-[38px]' })}
          <div class="mt-1.5 min-h-[28px] flex items-center">${renderImagePickerHtml({ id: `ed-img-${uid}`, initialUrl: c.image || '', label: '問題画像' })}</div>
        </div>
        <div class="flex flex-col">
          <textarea id="ed-answers-${uid}" rows="3" class="w-full border border-slate-300 rounded-lg p-1.5 text-xs bg-white leading-snug" placeholder="正解要素（1行に1つ・順不同）">${escapeHtml(ansText)}</textarea>
          <div class="mt-1.5 min-h-[28px] flex items-center justify-end">${detailsToggleBtnHtml}</div>
        </div>
      </div>
    `;
  }

  if (card.card_type === 'cloze') {
    return `
      <div>
        ${renderRichEditorHtml({ id: `ed-cloze-${uid}`, initialHtml: c.text || '', placeholder: '穴埋め文章（空欄を {{答え}} で囲む）', minHeightClass: 'min-h-[42px]' })}
        ${renderBottomBar(renderImagePickerHtml({ id: `ed-img-${uid}`, initialUrl: c.image || '', label: '図表・参考画像' }))}
      </div>
    `;
  }

  return '';
}

function renderEditorCardsList() {
  const listEl = document.getElementById('deck-editor-cards-list');
  const countEl = document.getElementById('deck-editor-card-count');
  if (countEl) countEl.textContent = `${draftCards.length}枚`;
  if (!listEl) return;

  if (draftCards.length === 0) {
    listEl.innerHTML = `
      <div class="bg-white p-6 rounded-2xl border-2 border-dashed border-slate-300 text-center space-y-1">
        <p class="text-sm font-bold text-slate-600">カードがまだありません</p>
        <p class="text-xs text-slate-400">下の「＋ 一問一答」などからカードを作成できます。</p>
      </div>
    `;
    renderThreeWayDefaultBar();
    return;
  }

  const existingDeckTags = collectUniqueTags(draftCards);

  listEl.innerHTML = draftCards.map((card, idx) => {
    const uid = card._uid;
    const isCollapsed = collapsedCardUids.has(uid);
    const showDetails = expandedDetailsUids.has(uid);
    const currentFont = card.content?.font || 'sans';
    const cardTags = Array.isArray(card.tags) ? card.tags : [];
    const hasImg = hasCardImage(card);

    // 閉じているときに見えるメタ情報バッジ
    const metaBadges = [
      hasImg ? `<span class="text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200">🖼画像</span>` : '',
      card.page_number !== null && card.page_number !== undefined ? `<span class="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">P.${card.page_number}</span>` : '',
      card.question_number ? `<span class="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">${escapeHtml(card.question_number)}</span>` : '',
      ...cardTags.slice(0, 2).map(t => `<span class="text-[10px] font-bold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700">#${escapeHtml(t)}</span>`),
      cardTags.length > 2 ? `<span class="text-[10px] text-slate-400">+${cardTags.length - 2}</span>` : ''
    ].filter(Boolean).join('');

    const tagSuggestionsHtml = existingDeckTags.length > 0
      ? `
        <div class="flex flex-wrap items-center gap-1 mt-1">
          <span class="text-[10px] text-slate-400">既存タグ:</span>
          ${existingDeckTags.map(t => {
            const hasTag = cardTags.includes(t);
            return `
              <button type="button" data-action="toggle-card-tag" data-idx="${idx}" data-tag="${escapeHtml(t)}"
                class="text-[10px] font-bold px-1.5 py-0.5 rounded-full border transition ${
                  hasTag
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-indigo-400'
                }">
                ${hasTag ? '✓' : '+'}${escapeHtml(t)}
              </button>
            `;
          }).join('')}
        </div>
      `
      : '';

    const detailsToggleBtnHtml = `
      <button type="button" data-action="toggle-details" data-idx="${idx}"
        class="w-7 h-7 shrink-0 flex items-center justify-center rounded-md text-[11px] font-extrabold border transition ${
          showDetails
            ? 'bg-indigo-600 text-white border-indigo-600'
            : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-indigo-50 hover:text-indigo-600'
        }" title="${showDetails ? '詳細を閉じる' : '詳細を開く（ページ・問題番号・タグ・フォント）'}">
        ${showDetails ? '↑' : '↓'}
      </button>
    `;

    return `
      <div data-editor-idx="${idx}" data-editor-uid="${uid}"
        class="deck-editor-card-row bg-white rounded-xl border border-slate-200/90 shadow-2xs transition-all">
        <!-- コンパクト上部バー -->
        <div class="px-2.5 py-1.5 bg-slate-50/90 ${isCollapsed ? 'rounded-xl' : 'border-b border-slate-100 rounded-t-xl'} flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0 flex-1">
            <span class="drag-handle cursor-grab active:cursor-grabbing select-none px-1 py-0.5 rounded hover:bg-slate-200/80 text-slate-400 hover:text-slate-700 font-bold text-xs shrink-0"
              title="ドラッグして順番を入れ替え">⋮⋮</span>
            <button type="button" data-action="toggle-collapse" data-idx="${idx}"
              class="text-xs font-extrabold text-slate-500 hover:text-indigo-700 px-1 shrink-0" title="${isCollapsed ? '展開する' : '折りたたむ'}">
              ${isCollapsed ? '▸' : '▾'}
            </button>
            <span class="text-[11px] font-extrabold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.2 rounded-full shrink-0">
              #${idx + 1}
            </span>
            ${isCollapsed ? `
              <button type="button" data-action="toggle-collapse" data-idx="${idx}"
                class="flex items-center gap-2 min-w-0 flex-1 text-left">
                <span class="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-200/70 text-slate-600 shrink-0">${getCardTypeLabel(card.card_type)}</span>
                <span class="text-xs font-semibold text-slate-700 truncate">${escapeHtml(getCardSummaryText(card))}</span>
              </button>
            ` : `
              <select data-action="change-type" data-idx="${idx}"
                class="text-[11px] font-bold border border-slate-300 rounded-md px-1.5 py-0.5 bg-white text-slate-700 shrink-0">
                <option value="basic" ${card.card_type === 'basic' ? 'selected' : ''}>一問一答</option>
                <option value="three_way" ${card.card_type === 'three_way' ? 'selected' : ''}>3面</option>
                <option value="order" ${card.card_type === 'order' ? 'selected' : ''}>並べ替え</option>
                <option value="multi_element" ${card.card_type === 'multi_element' ? 'selected' : ''}>複数要素</option>
                <option value="cloze" ${card.card_type === 'cloze' ? 'selected' : ''}>穴埋め</option>
              </select>
              <div class="hidden sm:flex items-center gap-1 flex-wrap min-w-0">
                ${metaBadges}
              </div>
            `}
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-action="move-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''}
              class="px-1.5 py-0.5 rounded-md text-[11px] font-bold border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 text-slate-600" title="1つ上へ">↑</button>
            <button type="button" data-action="move-down" data-idx="${idx}" ${idx === draftCards.length - 1 ? 'disabled' : ''}
              class="px-1.5 py-0.5 rounded-md text-[11px] font-bold border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 text-slate-600" title="1つ下へ">↓</button>
            <button type="button" data-action="insert-below" data-idx="${idx}"
              class="px-1.5 py-0.5 rounded-md text-[11px] font-bold border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700" title="この下にカードを挿入">＋</button>
            <button type="button" data-action="delete" data-idx="${idx}"
              class="px-1.5 py-0.5 rounded-md text-[11px] font-bold border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600" title="このカードを削除">🗑</button>
          </div>
        </div>

        <!-- カード編集フォーム本体（折りたたまれていないときのみ表示） -->
        ${!isCollapsed ? `
          <div class="px-2.5 py-2 space-y-2">
            ${renderCardEditorFields(card, showDetails, detailsToggleBtnHtml)}
            ${showDetails ? `
              <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-100">
                <div>
                  <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">フォント</label>
                  <select id="ed-font-${uid}" class="w-full text-[11px] border border-slate-300 rounded-md px-1.5 py-1 bg-white text-slate-700">
                    ${FONT_OPTIONS.map(f => `<option value="${f.id}" ${currentFont === f.id ? 'selected' : ''}>${f.label}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">📖 ページ</label>
                  <input type="number" id="ed-page-${uid}" value="${card.page_number !== null && card.page_number !== undefined ? card.page_number : ''}"
                    class="w-full border border-slate-300 rounded-md px-2 py-1 text-[11px] bg-white" placeholder="例: 42">
                </div>
                <div>
                  <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">🔢 問題番号</label>
                  <input type="text" id="ed-qnum-${uid}" value="${card.question_number ? escapeHtml(card.question_number) : ''}"
                    class="w-full border border-slate-300 rounded-md px-2 py-1 text-[11px] bg-white" placeholder="例: 問3">
                </div>
                <div class="col-span-2">
                  <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">🏷️ タグ（カンマ区切り）</label>
                  <input type="text" id="ed-tags-${uid}" value="${escapeHtml(cardTags.join(', '))}"
                    class="w-full border border-slate-300 rounded-md px-2 py-1 text-[11px] bg-white" placeholder="例: 第1章, 重要">
                  ${tagSuggestionsHtml}
                </div>
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  bindRichEditors(listEl);
  bindImagePickers(listEl);
  bindDragAndDropEvents(listEl);
  renderThreeWayDefaultBar();
}

function bindDragAndDropEvents(listEl) {
  const rows = listEl.querySelectorAll('.deck-editor-card-row');
  rows.forEach((row) => {
    const idx = Number(row.dataset.editorIdx);
    const handle = row.querySelector('.drag-handle');
    if (handle) {
      handle.addEventListener('pointerdown', () => {
        row.setAttribute('draggable', 'true');
      });
    }

    row.addEventListener('dragstart', (e) => {
      draggingIndex = idx;
      row.classList.add('opacity-50', 'border-indigo-500');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(idx));
      }
    });

    row.addEventListener('dragend', () => {
      row.removeAttribute('draggable');
      row.classList.remove('opacity-50', 'border-indigo-500');
      listEl.querySelectorAll('.deck-editor-card-row').forEach(r => {
        r.classList.remove('ring-2', 'ring-indigo-500');
      });
      draggingIndex = null;
    });

    row.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (draggingIndex === null || draggingIndex === idx) return;
      row.classList.add('ring-2', 'ring-indigo-500');
    });

    row.addEventListener('dragleave', () => {
      row.classList.remove('ring-2', 'ring-indigo-500');
    });

    row.addEventListener('drop', (e) => {
      e.preventDefault();
      row.classList.remove('ring-2', 'ring-indigo-500');
      if (draggingIndex === null || draggingIndex === idx) return;
      syncDraftFromDom();
      const [moved] = draftCards.splice(draggingIndex, 1);
      draftCards.splice(idx, 0, moved);
      draggingIndex = null;
      renderEditorCardsList();
      if (state.currentDeck?.id) saveDraftToSession(state.currentDeck.id);
    });
  });
}

function validateCardBeforeSave(card, indexNum) {
  const c = card.content || {};
  if (card.card_type === 'basic') {
    if ((!stripHtml(c.front) && !c.frontImage) || (!stripHtml(c.back) && !c.backImage)) {
      return `カード #${indexNum}（一問一答）：表面と裏面の両方に文字または画像を入力してください。`;
    }
  } else if (card.card_type === 'three_way') {
    if ((!stripHtml(c.a) && !c.aImage) || (!stripHtml(c.b) && !c.bImage) || (!stripHtml(c.c) && !c.cImage)) {
      return `カード #${indexNum}（3面カード）：要素A・B・Cすべてに文字または画像を入力してください。`;
    }
  } else if (card.card_type === 'order') {
    const items = (c.items || []).filter(Boolean);
    if (!stripHtml(c.prompt) || items.length < 2) {
      return `カード #${indexNum}（並べ替え）：問題文と2つ以上の並べ替え要素を入力してください。`;
    }
    card.content.items = items;
  } else if (card.card_type === 'multi_element') {
    const answers = (c.answers || []).filter(Boolean);
    if (!stripHtml(c.prompt) || answers.length < 2) {
      return `カード #${indexNum}（複数要素）：問題文と2つ以上の正解要素を入力してください。`;
    }
    card.content.answers = answers;
  } else if (card.card_type === 'cloze') {
    const plain = stripHtml(c.text);
    if (!plain || [...plain.matchAll(/\{\{(.+?)\}\}/g)].length === 0) {
      return `カード #${indexNum}（穴埋め）：空欄にしたい部分を {{答え}} で囲んでください。`;
    }
  }
  return null;
}

async function saveAllEdits() {
  if (!state.currentDeck || !state.isDeckOwner) return;
  const titleInput = document.getElementById('deck-editor-title-input');
  const textbookInput = document.getElementById('deck-editor-textbook-input');
  const newTitle = titleInput?.value.trim() || '';
  const newTextbook = textbookInput?.value.trim() || null;

  if (!newTitle) {
    showToast('単語帳のタイトルを入力してください。', 'warning');
    titleInput?.focus();
    return;
  }

  syncDraftFromDom();

  for (let i = 0; i < draftCards.length; i++) {
    const errMsg = validateCardBeforeSave(draftCards[i], i + 1);
    if (errMsg) {
      alert(errMsg);
      return;
    }
  }

  const saveBtns = document.querySelectorAll('.deck-editor-save-btn');
  saveBtns.forEach(b => {
    b.disabled = true;
    b.textContent = '保存中...';
  });

  try {
    const deckId = state.currentDeck.id;
    const cardsPayload = draftCards.map(card => ({
      id: card.id || null,
      card_type: card.card_type,
      content: card.content,
      page_number: card.page_number ?? null,
      question_number: card.question_number ?? null,
      tags: Array.isArray(card.tags) ? card.tags : []
    }));

    const { error } = await supabaseClient.rpc('save_deck_edits_batch', {
      p_deck_id: deckId,
      p_title: newTitle,
      p_textbook_name: newTextbook,
      p_deleted_ids: deletedCardIds,
      p_cards: cardsPayload
    });
    if (error) throw error;

    clearDeckEditDraft(deckId);
    trackRecentAccess('decks', deckId);
    invalidateGlobalSearchCache();
    exitDeckEditMode(true);
    if (onSavedCallback) await onSavedCallback();
  } catch (err) {
    console.error('Save deck edits failed:', err);
    alert('保存中にエラーが発生しました: ' + (err.message || JSON.stringify(err)));
  } finally {
    saveBtns.forEach(b => {
      b.disabled = false;
      b.textContent = '✓ 保存して完了';
    });
  }
}

/**
 * 単語帳（セット）を完全に削除する
 */
async function deleteCurrentDeck() {
  if (!state.currentDeck || !state.isDeckOwner) return;
  const title = state.currentDeck.title || 'この単語帳';
  const ok = await showConfirm(`「${title}」を完全に削除しますか？\n含まれるカードや学習履歴も削除され、元に戻せません。`, {
    title: '単語帳の削除',
    okText: '削除する',
    danger: true
  });
  if (!ok) return;

  const delBtn = document.getElementById('deck-editor-delete-deck-btn');
  if (delBtn) {
    delBtn.disabled = true;
    delBtn.textContent = '削除中...';
  }
  
  const deckId = state.currentDeck.id;
  try {
    await Promise.all([
      supabaseClient.from('folder_decks').delete().eq('deck_id', deckId),
      supabaseClient.from('class_decks').delete().eq('deck_id', deckId),
      supabaseClient.from('saved_decks').delete().eq('deck_id', deckId),
      supabaseClient.from('cards').delete().eq('deck_id', deckId)
    ]);
    const { error } = await supabaseClient.from('decks').delete().eq('id', deckId);
    if (error) throw error;

    clearDeckEditDraft(deckId);
    state.currentDeck = null;
    invalidateGlobalSearchCache();
    exitDeckEditMode(true);
    switchDashboardSubView('library', true, false, { libTab: 'sets' });
    showView('dashboard');
    if (window.refreshDashboard) await window.refreshDashboard();
  } catch (err) {
    console.error('Delete deck error:', err);
    alert(`単語帳の削除に失敗しました: ${err.message || err}`);
    if (delBtn) {
      delBtn.disabled = false;
      delBtn.textContent = '🗑 この単語帳を削除';
    }
  }
}

/**
 * 共通ツールバーからの装飾コマンド実行
 */
function applySharedFormatCommand(cmd, value = null) {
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

/**
 * 編集モード画面を開く（?deck=xxx&mode=edit）
 */
export function openDeckEditMode(deck, cards, { skipPushState = false, onSaved = null, onCancel = null } = {}) {
  if (!deck || !state.isDeckOwner) return;
  ensureCompactEditorStyles();
  bindBeforeUnloadGuard();

  onSavedCallback = onSaved;
  onCancelCallback = onCancel;
  state.isEditingDeck = true;
  expandedDetailsUids.clear();
  collapsedCardUids.clear();

  const savedDraft = loadDraftFromSession(deck.id);
  const hasRestoredDraft = Boolean(savedDraft && Array.isArray(savedDraft.draftCards));

  if (hasRestoredDraft) {
    deletedCardIds = Array.isArray(savedDraft.deletedCardIds) ? savedDraft.deletedCardIds : [];
    draftCards = savedDraft.draftCards.map((c) => ({
      ...c,
      _uid: c._uid || String(c.id || createTempId())
    }));
    isEditModeDirty = true;
  } else {
    deletedCardIds = [];
    draftCards = (cards || []).map((c) => ({
      ...c,
      content: JSON.parse(JSON.stringify(c.content || {})),
      tags: Array.isArray(c.tags) ? [...c.tags] : [],
      _uid: String(c.id)
    }));
    isEditModeDirty = false;
  }

  // デフォルトの3面カード要素名を復元
  if (hasRestoredDraft && savedDraft.defaultThreeWayLabels) {
    deckDefaultThreeWayLabels = {
      a: savedDraft.defaultThreeWayLabels.a || '要素A',
      b: savedDraft.defaultThreeWayLabels.b || '要素B',
      c: savedDraft.defaultThreeWayLabels.c || '要素C'
    };
  } else {
    const first3 = draftCards.find((c) => c.card_type === 'three_way' && c.content?.labels);
    deckDefaultThreeWayLabels = first3
      ? {
          a: first3.content.labels.a || '要素A',
          b: first3.content.labels.b || '要素B',
          c: first3.content.labels.c || '要素C'
        }
      : { a: '要素A', b: '要素B', c: '要素C' };
  }

  const initialTitle = hasRestoredDraft && typeof savedDraft.title === 'string' ? savedDraft.title : (deck.title || '');
  const initialTextbook = hasRestoredDraft && typeof savedDraft.textbook === 'string' ? savedDraft.textbook : (deck.textbook_name || '');

  if (!skipPushState) {
    updateUrlParams({ deck: deck.id, mode: 'edit' });
  }

  document.getElementById('deck-view-mode-container')?.classList.add('hidden');
  const editContainer = document.getElementById('deck-edit-mode-container');
  if (!editContainer) return;

  editContainer.classList.remove('hidden');
  editContainer.innerHTML = `
    <!-- 編集モード 上部固定ヘッダー＋共通リッチテキストツールバー -->
    <div class="sticky top-14 z-20 bg-white/95 backdrop-blur-xs rounded-2xl shadow-md border-2 border-indigo-200 overflow-hidden">
      <div class="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="px-2 py-0.5 rounded-lg bg-indigo-600 text-white text-xs font-extrabold">✎ 編集</span>
          <span class="text-xs font-bold text-slate-600"><strong id="deck-editor-card-count" class="text-slate-900">${draftCards.length}枚</strong></span>
          ${hasRestoredDraft ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">📝 下書き復元</span>' : ''}
          <button type="button" id="deck-editor-collapse-all-btn"
            class="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 transition">
            すべて折りたたむ
          </button>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" id="deck-editor-cancel-btn"
            class="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 transition">
            キャンセル
          </button>
          <button type="button"
            class="deck-editor-save-btn px-4 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition">
            ✓ 保存して完了
          </button>
        </div>
      </div>
      <!-- 画面上部固定の共通装飾ツールバー -->
      <div id="deck-editor-shared-toolbar" class="px-3.5 py-1.5 bg-slate-50 flex flex-wrap items-center gap-1 text-xs">
        <span class="text-[10px] font-bold text-slate-400 mr-1 hidden sm:inline">選択文字を装飾:</span>
        <button type="button" data-fmt-cmd="bold" class="shared-fmt-btn px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-indigo-50 font-black text-slate-800" title="太字">B</button>
        <button type="button" data-fmt-cmd="italic" class="shared-fmt-btn px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-indigo-50 italic font-serif text-slate-800" title="斜体">I</button>
        <button type="button" data-fmt-cmd="underline" class="shared-fmt-btn px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-indigo-50 underline text-slate-800" title="下線">U</button>
        <span class="w-px h-4 bg-slate-300 mx-0.5"></span>
        <button type="button" data-fmt-cmd="foreColor" data-fmt-val="#dc2626" class="shared-fmt-btn px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-rose-50 font-bold text-rose-600" title="赤文字">A</button>
        <button type="button" data-fmt-cmd="foreColor" data-fmt-val="#2563eb" class="shared-fmt-btn px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-blue-50 font-bold text-blue-600" title="青文字">A</button>
        <button type="button" data-fmt-cmd="foreColor" data-fmt-val="#059669" class="shared-fmt-btn px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-emerald-50 font-bold text-emerald-600" title="緑文字">A</button>
        <span class="w-px h-4 bg-slate-300 mx-0.5"></span>
        <button type="button" data-fmt-cmd="hiliteColor" data-fmt-val="#fef08a" class="shared-fmt-btn px-2 py-1 rounded-md border border-amber-200 bg-amber-100 hover:bg-amber-200 font-bold text-amber-900" title="黄マーカー">マーカー</button>
        <button type="button" data-fmt-cmd="removeFormat" class="shared-fmt-btn px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 ml-auto text-[11px] font-bold" title="書式クリア">クリア</button>
      </div>
    </div>

    <!-- タイトル・教科書名の編集（コンパクト） -->
    <div class="bg-white p-3.5 rounded-2xl shadow-2xs border border-slate-200/80 space-y-3">
      <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
        <div class="md:col-span-5">
          <label class="block text-[11px] font-bold text-slate-500 mb-0.5">タイトル <span class="text-rose-500">*</span></label>
          <input type="text" id="deck-editor-title-input" value="${escapeHtml(initialTitle)}"
            class="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="単語帳のタイトル">
        </div>
        <div class="md:col-span-4">
          <label class="block text-[11px] font-bold text-slate-500 mb-0.5">教科書名・カテゴリ（任意）</label>
          <input type="text" id="deck-editor-textbook-input" value="${escapeHtml(initialTextbook)}"
            class="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="例: ターゲット1900 / 世界史B">
        </div>
        <div class="md:col-span-3 flex justify-end">
          <button type="button" id="deck-editor-delete-deck-btn"
            class="text-xs font-bold px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition w-full md:w-auto">
            🗑 この単語帳を削除
          </button>
        </div>
      </div>

      <!-- 3面カードのデフォルト要素名 ＆ 一括変更欄（3面カードがあるときだけ表示） -->
      <div id="deck-editor-3way-defaults-bar" class="hidden pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
        <span class="text-[11px] font-extrabold text-teal-700 mr-1 shrink-0">🃏 3面カードの要素名:</span>
        <div class="grid grid-cols-3 gap-1.5 flex-1 min-w-[240px]">
          <input type="text" id="deck-editor-default-la" value="${escapeHtml(deckDefaultThreeWayLabels.a)}"
            class="w-full border border-teal-200 rounded-lg px-2 py-1 text-xs font-bold bg-teal-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500" placeholder="要素A">
          <input type="text" id="deck-editor-default-lb" value="${escapeHtml(deckDefaultThreeWayLabels.b)}"
            class="w-full border border-teal-200 rounded-lg px-2 py-1 text-xs font-bold bg-teal-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500" placeholder="要素B">
          <input type="text" id="deck-editor-default-lc" value="${escapeHtml(deckDefaultThreeWayLabels.c)}"
            class="w-full border border-teal-200 rounded-lg px-2 py-1 text-xs font-bold bg-teal-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500" placeholder="要素C">
        </div>
        <button type="button" id="deck-editor-apply-3way-labels-btn"
          class="px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs transition shrink-0">
          全3面カードに一括適用
        </button>
      </div>
    </div>

    <!-- カード一覧（コンパクト＋折りたたみ＋ドラッグ並び替え） -->
    <div id="deck-editor-cards-list" class="space-y-2"></div>

    <!-- 下部アクション（カード追加＆保存） -->
    <div class="bg-white p-3 rounded-2xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-add-card-type="basic" class="deck-editor-add-btn px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition">＋ 一問一答</button>
        <button type="button" data-add-card-type="three_way" class="deck-editor-add-btn px-2.5 py-1.5 rounded-xl text-xs font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition">＋ 3面</button>
        <button type="button" data-add-card-type="order" class="deck-editor-add-btn px-2.5 py-1.5 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition">＋ 並べ替え</button>
        <button type="button" data-add-card-type="multi_element" class="deck-editor-add-btn px-2.5 py-1.5 rounded-xl text-xs font-bold bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 transition">＋ 複数要素</button>
        <button type="button" data-add-card-type="cloze" class="deck-editor-add-btn px-2.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition">＋ 穴埋め</button>
      </div>
      <button type="button"
        class="deck-editor-save-btn px-5 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition">
        ✓ 保存して完了
      </button>
    </div>
  `;

  renderEditorCardsList();

  // タイトル下の「要素名」入力変更時はデフォルト値のみ更新（既存カードは変えない）
  ['a', 'b', 'c'].forEach((k) => {
    document.getElementById(`deck-editor-default-l${k}`)?.addEventListener('input', (e) => {
      deckDefaultThreeWayLabels[k] = e.target.value.trim() || `要素${k.toUpperCase()}`;
    });
  });

  // 「全3面カードに一括適用」ボタン
  document.getElementById('deck-editor-apply-3way-labels-btn')?.addEventListener('click', () => {
    const newLabels = {
      a: document.getElementById('deck-editor-default-la')?.value.trim() || '要素A',
      b: document.getElementById('deck-editor-default-lb')?.value.trim() || '要素B',
      c: document.getElementById('deck-editor-default-lc')?.value.trim() || '要素C'
    };
    deckDefaultThreeWayLabels = { ...newLabels };

    syncDraftFromDom();
    draftCards.forEach((c) => {
      if (c.card_type !== 'three_way') return;
      c.content = c.content || {};
      c.content.labels = { ...newLabels };
    });
    renderEditorCardsList();
    saveDraftToSession(deck.id);
  });

  // 共通ツールバーのイベント（mousedownでフォーカスを奪わない）
  editContainer.querySelectorAll('.shared-fmt-btn').forEach(btn => {
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const cmd = btn.dataset.fmtCmd;
      const val = btn.dataset.fmtVal || null;
      applySharedFormatCommand(cmd, val);
    });
  });

  // すべて折りたたむ / すべて展開
  const collapseAllBtn = document.getElementById('deck-editor-collapse-all-btn');
  collapseAllBtn?.addEventListener('click', () => {
    syncDraftFromDom();
    const shouldCollapseAll = collapsedCardUids.size < draftCards.length;
    if (shouldCollapseAll) {
      draftCards.forEach(c => collapsedCardUids.add(c._uid));
      collapseAllBtn.textContent = 'すべて展開';
    } else {
      collapsedCardUids.clear();
      collapseAllBtn.textContent = 'すべて折りたたむ';
    }
    renderEditorCardsList();
  });

  // 自動下書き保存
  let draftSaveTimer = null;
  const scheduleDraftSave = () => {
    isEditModeDirty = true;
    clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(() => saveDraftToSession(deck.id), 300);
  };
  editContainer.addEventListener('input', scheduleDraftSave);
  editContainer.addEventListener('change', scheduleDraftSave);

  const listEl = document.getElementById('deck-editor-cards-list');
  listEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const idx = Number(btn.dataset.idx);
    const card = draftCards[idx];
    if (!card) return;

    syncDraftFromDom();

    if (action === 'toggle-collapse') {
      if (collapsedCardUids.has(card._uid)) collapsedCardUids.delete(card._uid);
      else collapsedCardUids.add(card._uid);
      if (collapseAllBtn) {
        collapseAllBtn.textContent = collapsedCardUids.size === draftCards.length ? 'すべて展開' : 'すべて折りたたむ';
      }
      renderEditorCardsList();
    } else if (action === 'toggle-details') {
      if (expandedDetailsUids.has(card._uid)) expandedDetailsUids.delete(card._uid);
      else expandedDetailsUids.add(card._uid);
      renderEditorCardsList();
    } else if (action === 'move-up' && idx > 0) {
      [draftCards[idx - 1], draftCards[idx]] = [draftCards[idx], draftCards[idx - 1]];
      renderEditorCardsList();
      saveDraftToSession(deck.id);
    } else if (action === 'move-down' && idx < draftCards.length - 1) {
      [draftCards[idx], draftCards[idx + 1]] = [draftCards[idx + 1], draftCards[idx]];
      renderEditorCardsList();
      saveDraftToSession(deck.id);
    } else if (action === 'insert-below') {
      const prevType = card.card_type || 'basic';
      draftCards.splice(idx + 1, 0, {
        id: null,
        _uid: createTempId(),
        card_type: prevType,
        content: buildDefaultContent(prevType, card.content?.labels || null),
        page_number: card.page_number ?? null,
        question_number: null,
        tags: [...(card.tags || [])]
      });
      renderEditorCardsList();
      saveDraftToSession(deck.id);
    } else if (action === 'toggle-card-tag') {
      const tag = btn.dataset.tag;
      if (tag) {
        const cur = new Set(card.tags || []);
        if (cur.has(tag)) cur.delete(tag);
        else cur.add(tag);
        card.tags = [...cur];
        renderEditorCardsList();
        saveDraftToSession(deck.id);
      }
    } else if (action === 'delete') {
      if (card.id) deletedCardIds.push(card.id);
      expandedDetailsUids.delete(card._uid);
      collapsedCardUids.delete(card._uid);
      draftCards.splice(idx, 1);
      renderEditorCardsList();
      saveDraftToSession(deck.id);
    }
  });

  listEl?.addEventListener('change', async (e) => {
    const sel = e.target.closest('select[data-action="change-type"]');
    if (!sel) return;
    const idx = Number(sel.dataset.idx);
    const newType = sel.value;
    syncDraftFromDom();

    let inheritedLabels = null;
    if (newType === 'three_way') {
      const hasOtherThreeWay = draftCards.some((c, i) => i !== idx && c.card_type === 'three_way');
      if (!hasOtherThreeWay) {
        const picked = await promptInitialThreeWayLabels();
        if (picked) {
          deckDefaultThreeWayLabels = { ...picked };
          inheritedLabels = picked;
        }
      }
    }

    draftCards[idx].card_type = newType;
    draftCards[idx].content = buildDefaultContent(newType, inheritedLabels);
    renderEditorCardsList();
    saveDraftToSession(deck.id);
  });

  editContainer.querySelectorAll('.deck-editor-add-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      syncDraftFromDom();
      const type = btn.dataset.addCardType || 'basic';

      let inheritedLabels = null;
      if (type === 'three_way') {
        const hasExistingThreeWay = draftCards.some((c) => c.card_type === 'three_way');
        if (!hasExistingThreeWay) {
          const picked = await promptInitialThreeWayLabels();
          if (!picked) return; // キャンセル時は追加しない
          deckDefaultThreeWayLabels = { ...picked };
          inheritedLabels = picked;
        }
      }

      const lastCard = draftCards[draftCards.length - 1];
      draftCards.push({
        id: null,
        _uid: createTempId(),
        card_type: type,
        content: buildDefaultContent(type, inheritedLabels),
        page_number: null,
        question_number: null,
        tags: lastCard?.tags ? [...lastCard.tags] : []
      });
      renderEditorCardsList();
      saveDraftToSession(deck.id);
      const lastEl = document.getElementById('deck-editor-cards-list')?.lastElementChild;
      lastEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  editContainer.querySelectorAll('.deck-editor-save-btn').forEach((btn) => {
    btn.addEventListener('click', saveAllEdits);
  });

  document.getElementById('deck-editor-delete-deck-btn')?.addEventListener('click', deleteCurrentDeck);

  document.getElementById('deck-editor-cancel-btn')?.addEventListener('click', async () => {
    const ok = await showConfirm('編集中の内容を破棄して閲覧モードに戻りますか？', {
      title: '編集の破棄',
      okText: '破棄する',
      cancelText: '編集を続ける',
      danger: true
    });
    if (!ok) return;
    clearDeckEditDraft(deck.id);
    exitDeckEditMode(false);
    if (onCancelCallback) onCancelCallback();
  });
}

/**
 * 編集モードを終了して閲覧モードに戻す
 */
export function exitDeckEditMode(skipPushState = false) {
  state.isEditingDeck = false;
  isEditModeDirty = false;
  expandedDetailsUids.clear();
  collapsedCardUids.clear();

  const editContainer = document.getElementById('deck-edit-mode-container');
  if (editContainer) {
    editContainer.classList.add('hidden');
    editContainer.innerHTML = '';
  }
  document.getElementById('deck-view-mode-container')?.classList.remove('hidden');

  if (!skipPushState && state.currentDeck) {
    updateUrlParams({ deck: state.currentDeck.id });
  }
}
