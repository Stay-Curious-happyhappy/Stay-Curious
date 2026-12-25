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
