/**
 * js/icons/index.js
 * 6ファイルに分割したアイコン定義をまとめて renderIcon() を提供
 * SVGの大きさ・色・線の太さをJS側で自動制御する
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

// SVG内のID衝突（グラデーションやclipPathの崩れ）を防ぐ
let iconSvgSeq = 0;
function scopeIconSvgIds(html) {
  const prefix = `ico_${++iconSvgSeq}_`;
  return String(html || '')
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/\burl\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`);
}

/**
 * アイコンをHTML文字列で返す
 * @param {string} name ICON_DEFSのキー
 * @param {object|string} [opts] オプション、またはTailwindクラス文字列
 * @param {string} [opts.className] Tailwindクラス（例: 'w-4 h-4 text-amber-600'）
 * @param {number|string} [opts.size] サイズ(px) 例: 16, 20, '1.2em'
 * @param {string} [opts.color] 色（例: '#e11d48', 'currentColor'）
 * @param {number} [opts.strokeWidth] 線の太さ（線画SVG用）
 * @param {boolean} [opts.keepColor] trueならFigmaの元色を維持（多色SVG用）
 */
export function renderIcon(name, opts = {}) {
  const def = ICON_DEFS[name];
  if (!def) return '';

  const options = typeof opts === 'string' ? { className: opts } : opts;
  const {
    className = 'w-4 h-4 inline-block align-text-bottom shrink-0',
    size,
    color,
    strokeWidth,
    keepColor = false
  } = options;

  let svg = (def.svg || '').trim();
  if (!svg.startsWith('<svg')) {
    return def.emoji || '';
  }

  svg = scopeIconSvgIds(svg);
  svg = svg.replace(/\s(width|height)="[^"]*"/gi, '');

  if (!keepColor) {
    svg = svg
      .replace(/fill="(?!none|url\()[^"]*"/gi, 'fill="currentColor"')
      .replace(/stroke="(?!none|url\()[^"]*"/gi, 'stroke="currentColor"');
  }

  if (strokeWidth !== undefined) {
    svg = svg.replace(/stroke-width="[^"]*"/gi, `stroke-width="${strokeWidth}"`);
  }

  const styles = [];
  if (size !== undefined) {
    const s = typeof size === 'number' ? `${size}px` : size;
    styles.push(`width:${s}`, `height:${s}`);
  }
  if (color) {
    styles.push(`color:${color}`);
  }
  const styleAttr = styles.length > 0 ? ` style="${styles.join(';')}"` : '';

  return svg.replace('<svg', `<svg class="${className}"${styleAttr}`);
}


/**
 * 画面上の絵文字を、svgが登録されているものだけ自動でSVGに置換する
 * ※ HTMLや他のJSファイルで renderIcon() を呼ぶ必要がなくなります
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
  if (emojis.length === 0) return; // SVGが1個も登録されていなければ何もしない

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const tag = node.parentElement?.tagName;
      // 入力欄やscriptの中は絶対に触らない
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
  // 最初の表示時に1回実行
  replaceTextNodeEmojis(document.body);

  // 画面切り替えやJSによる描画のたびに自動実行
  const observer = new MutationObserver(() => {
    replaceTextNodeEmojis(document.body);
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
