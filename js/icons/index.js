/**
 * js/icons/index.js
 * FigmaのSVGを元の色のまま表示する（未登録なら絵文字を表示）
 */
import { NAV_ICONS } from './nav.js';
import { ACCESS_ICONS } from './access.js';
import { LEARNING_ICONS } from './learning.js';
import { CONTENT_ICONS } from './content.js';
import { FILE_ICONS } from './files.js';
import { ACTION_ICONS } from './actions.js';

const ICON_DEFS = {
  ...NAV_ICONS,
  ...ACCESS_ICONS,
  ...LEARNING_ICONS,
  ...CONTENT_ICONS,
  ...FILE_ICONS,
  ...ACTION_ICONS
};

// グラデーション等のID衝突を防ぐ
let iconSvgSeq = 0;
function scopeIconSvgIds(html) {
  const prefix = `ico_${++iconSvgSeq}_`;
  return String(html || '')
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/\burl\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`);
}

/**
 * アイコンをHTML文字列で返す
 */
export function renderIcon(name, className = 'w-4 h-4 inline-block align-text-bottom shrink-0') {
  const def = ICON_DEFS[name];
  if (!def) return '';

  const svg = (def.svg || '').trim();
  if (!svg.startsWith('<svg')) {
    return def.emoji || '';
  }

  return scopeIconSvgIds(svg)
    .replace(/\s(width|height)="[^"]*"/gi, '')
    .replace('<svg', `<svg class="${className}"`);
}

/**
 * 画面上の絵文字を、svgが登録されているものだけ自動でSVGに置換する
 */
let emojiToNameMap = null;

function buildEmojiMap() {
  if (emojiToNameMap) return emojiToNameMap;
  emojiToNameMap = {};
  Object.entries(ICON_DEFS).forEach(([name, def]) => {
    if (def.emoji && (def.svg || '').trim().startsWith('<svg')) {
      emojiToNameMap[def.emoji] = name;
    }
  });
  return emojiToNameMap;
}

function replaceTextNodeEmojis(root) {
  const map = buildEmojiMap();
  const emojis = Object.keys(map);
  if (emojis.length === 0) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const tag = node.parentElement?.tagName;
      if (!tag || ['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION'].includes(tag)) {
        return NodeFilter.FILTER_REJECT;
      }
      return emojis.some(e => node.nodeValue.includes(e))
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT;
    }
  });

  const targets = [];
  while (walker.nextNode()) targets.push(walker.currentNode);

  targets.forEach(node => {
    let html = node.nodeValue
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>');

    emojis.forEach(emoji => {
      if (html.includes(emoji)) {
        const iconHtml = renderIcon(map[emoji]);
        html = html.split(emoji).join(iconHtml);
      }
    });

    const span = document.createElement('span');
    span.innerHTML = html;
    node.replaceWith(...span.childNodes);
  });
}

export function startAutoIconReplace() {
  replaceTextNodeEmojis(document.body);

  const observer = new MutationObserver(() => {
    replaceTextNodeEmojis(document.body);
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
