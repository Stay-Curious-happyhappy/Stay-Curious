/**
 * js/icons/index.js
 * 分割したアイコン定義をまとめて renderIcon() を提供
 */
import { STATUS_ICONS } from './status.js';
import { CONTENT_ICONS } from './content.js';
import { ACTION_ICONS } from './actions.js';

const ICON_DEFS = {
  ...STATUS_ICONS,
  ...CONTENT_ICONS,
  ...ACTION_ICONS
};

let iconSvgSeq = 0;
function scopeIconSvgIds(html) {
  const prefix = `ico_${++iconSvgSeq}_`;
  return String(html || '')
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/\burl\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`);
}

export function renderIcon(name, className = 'w-4 h-4 inline-block align-text-bottom shrink-0') {
  const def = ICON_DEFS[name];
  if (!def) return '';

  const svg = (def.svg || '').trim();
  if (svg.startsWith('<svg')) {
    return scopeIconSvgIds(svg).replace('<svg', `<svg class="${className}"`);
  }
  return def.emoji || '';
}
