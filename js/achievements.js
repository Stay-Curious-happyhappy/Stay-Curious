// js/achievements.js
import { escapeHtml } from './config.js';
import { CUSTOM_BADGE_SVGS } from './badgeSvgs.js';

export const AVATAR_EMOJIS = [
  '🦉', '🦊', '🐱', '🐶', '🐼', '🦁', '🐧', '🦄',
  '🚀', '📚', '🎓', '🔥', '⚡', '🌟', '🍀', '🎯'
];

export const AVATAR_COLORS = [
  { id: 'indigo', label: 'インディゴ', bg: 'bg-indigo-100', text: 'text-indigo-700', ring: 'ring-indigo-400', badge: 'bg-indigo-600' },
  { id: 'emerald', label: 'エメラルド', bg: 'bg-emerald-100', text: 'text-emerald-700', ring: 'ring-emerald-400', badge: 'bg-emerald-600' },
  { id: 'amber', label: 'アンバー', bg: 'bg-amber-100', text: 'text-amber-700', ring: 'ring-amber-400', badge: 'bg-amber-500' },
  { id: 'rose', label: 'ローズ', bg: 'bg-rose-100', text: 'text-rose-700', ring: 'ring-rose-400', badge: 'bg-rose-600' },
  { id: 'violet', label: 'バイオレット', bg: 'bg-violet-100', text: 'text-violet-700', ring: 'ring-violet-400', badge: 'bg-violet-600' },
  { id: 'sky', label: 'スカイ', bg: 'bg-sky-100', text: 'text-sky-700', ring: 'ring-sky-400', badge: 'bg-sky-600' }
];

export function getAvatarStyle(colorId) {
  return AVATAR_COLORS.find(c => c.id === colorId) || AVATAR_COLORS[0];
}

// ==========================================
// ランク別カラーパレット（5段階）
// ==========================================
const RANK_PALETTES = {
  bronze:  { outer: '#FDBA74', inner: '#C2410C', stroke: '#431407' },
  silver:  { outer: '#E2E8F0', inner: '#64748B', stroke: '#0F172A' },
  gold:    { outer: '#F6C82F', inner: '#F59E0B', stroke: '#451A03' },
  emerald: { outer: '#6EE7B7', inner: '#059669', stroke: '#064E3B' },
  royal:   { outer: '#93C5FD', inner: '#2563EB', stroke: '#1E3A8A' }
};

// ==========================================
// 全11種シンボル定義（カスタムSVG未登録時のデフォルト表示用）
// ==========================================
function getSymbolInnerSvg(symbolKey, strokeColor) {
  switch (symbolKey) {
    case 'cap':
      return `
        <g transform="translate(19, 13.5)">
          <path d="M13 1L1 6L13 11L25 6L13 1Z" stroke="${strokeColor}" stroke-width="0.8" stroke-linejoin="round" fill="none"/>
          <path d="M5.5 8V12.5C5.5 14 8.8 15.2 13 15.2C17.2 15.2 20.5 14 20.5 12.5V8" stroke="${strokeColor}" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          <path d="M23.5 6.8V12.5" stroke="${strokeColor}" stroke-width="0.8" stroke-linecap="round"/>
          <circle cx="23.5" cy="13.2" r="0.8" fill="${strokeColor}"/>
        </g>
      `;
    case 'sprout':
      return `
        <g transform="translate(21, 12.5) scale(0.95)">
          <path d="M10.3672 3.81743C10.0251 3.27154 9.65442 2.94892 9.24985 2.60144C8.84106 2.25783 8.39379 1.98462 7.8909 1.7691C6.89032 1.33523 5.70993 1.10311 4.55278 0.955962C3.39164 0.812097 2.26265 0.744263 1.4086 0.71529C0.56336 0.679388 -0.0014022 0.685835 -0.0014022 0.685835C-0.0014022 0.685835 0.37259 1.14786 1.01809 1.76953C1.66373 2.39262 2.59013 3.17271 3.67793 3.81743C4.75652 4.45932 6.01115 4.96524 7.22999 5.06936C8.44079 5.17658 9.65389 4.75834 10.3672 3.81743Z" stroke="${strokeColor}" stroke-width="0.8" fill="none"/>
          <path d="M15.9894 2.60252C16.3692 2.32692 16.7304 2.0494 17.0371 1.76867C17.356 1.49371 17.6448 1.2399 17.8738 1.00981C18.1035 0.777149 18.3024 0.590636 18.4339 0.452835C18.5648 0.318239 18.6348 0.236202 18.6348 0.236202C18.6348 0.236202 18.1459 0.127882 17.3823 0.0528931C17.0018 0.0170009 16.563 -0.00286845 16.0779 0.000336212C15.5922 0.00354087 15.068 0.0343089 14.5502 0.118912C13.4992 0.272095 12.4405 0.629091 11.6302 1.22836C11.2369 1.53793 10.9071 1.90134 10.6735 2.32179C10.4566 2.74994 10.3456 3.24089 10.3707 3.77863C11.4601 4.25292 12.4887 4.21062 13.4261 3.93887C13.9054 3.80427 14.3584 3.60814 14.7773 3.37292C15.2059 3.14411 15.6185 2.88389 15.9894 2.60252Z" stroke="${strokeColor}" stroke-width="0.8" fill="none"/>
          <path d="M0.367188 16.5C0.367188 16.5 4.21982 13.0904 10.8672 13.0015C17.5907 12.9115 21.3672 16.5 21.3672 16.5" stroke="${strokeColor}" stroke-width="0.8" stroke-linecap="round" fill="none"/>
          <path d="M10.3672 3.5C10.3672 3.5 10.848 7.03773 10.8666 9C10.8814 10.5651 10.6166 13 10.6166 13" stroke="${strokeColor}" stroke-width="0.6" stroke-linecap="round" fill="none"/>
        </g>
      `;
    case 'flame':
      return `
        <g transform="translate(26, 12.5) scale(0.75)">
          <path d="M3.16631 6.24484C3.06938 7.27851 3.00137 9.10783 3.61181 9.88649C3.61181 9.88649 3.32444 7.87695 5.90055 5.35568C6.9378 4.34071 7.17755 2.96022 6.81537 1.92485C6.60962 1.33831 6.23383 0.853773 5.90735 0.51545C5.71691 0.316536 5.86314 -0.0115858 6.14031 0.000314958C7.8169 0.07512 10.5341 0.540951 11.6887 3.43795C12.1954 4.70963 12.2328 6.02382 11.9914 7.36011C11.8384 8.21357 11.2942 10.1109 12.5355 10.3438C13.4214 10.5104 13.8499 9.80658 14.0421 9.29995C14.122 9.08913 14.3992 9.03643 14.5488 9.20474C16.0452 10.9066 16.1727 12.911 15.8632 14.6366C15.2647 17.9722 11.886 20.4 8.52937 20.4C4.33618 20.4 0.998292 18.0011 0.132787 13.659C-0.215795 11.9062 -0.0389532 8.43799 2.66469 5.98982C2.86533 5.80621 3.19351 5.96942 3.16631 6.24484Z" stroke="${strokeColor}" stroke-width="1.05" fill="none"/>
          <path d="M9.93993 12.2945C8.41668 10.279 9.09871 7.97915 9.4724 7.06267C9.52267 6.94208 9.38861 6.82838 9.28304 6.90246C8.62782 7.3607 7.28555 8.43911 6.6605 9.95682C5.81425 12.0086 5.87457 13.0129 6.37562 14.2395C6.67726 14.9785 6.32702 15.1353 6.15107 15.1628C5.98014 15.1904 5.82262 15.0733 5.69694 14.9509C5.33538 14.5941 5.07773 14.1407 4.95291 13.6417C4.9261 13.5349 4.79036 13.5056 4.72836 13.5935C4.25915 14.2601 4.01617 15.3299 4.00444 16.0862C3.96757 18.4239 5.84608 20.3189 8.1184 20.3189C10.9822 20.3189 13.0686 17.063 11.423 14.3411C10.9454 13.5487 10.4963 13.0301 9.93993 12.2945Z" stroke="${strokeColor}" stroke-width="1.05" fill="none"/>
        </g>
      `;
    case 'folder':
      return `
        <g transform="translate(23, 13.5) scale(0.92)">
          <path d="M9.47214 1.73607L6.63344 0.316718C6.21687 0.108435 5.75753 0 5.2918 0H2.5C1.11929 0 0 1.11929 0 2.5V13.5C0 14.8807 1.11929 16 2.5 16H16.5C17.8807 16 19 14.8797 19 13.499V4.50067C19 3.11996 17.8807 2 16.5 2H10.5902C10.2021 2 9.81927 1.90964 9.47214 1.73607Z" stroke="${strokeColor}" stroke-width="0.85" fill="none"/>
          <path d="M0 5.5C0 4.11929 1.11929 3 2.5 3H16.5C17.8807 3 19 4.12027 19 5.50098" stroke="${strokeColor}" stroke-width="0.85" fill="none"/>
        </g>
      `;
    case 'sun':
      return `
        <g transform="translate(24, 12.5) scale(0.73)">
          <circle cx="11.0259" cy="11.0256" r="5.48" stroke="${strokeColor}" stroke-width="1.1" fill="none"/>
          <path d="M11 0.7V2.7M11 19.3V21.3M21.3 11H19.3M2.7 11H0.7M3.4 3.4L4.8 4.8M17.2 17.2L18.6 18.6M18.6 3.4L17.2 4.8M4.8 17.2L3.4 18.6" stroke="${strokeColor}" stroke-width="1.1" stroke-linecap="round"/>
        </g>
      `;
    case 'moon':
      return `
        <g transform="translate(25, 13) scale(0.76)">
          <path d="M9.01656 0.778257C8.99206 0.681804 8.99119 0.580976 9.01401 0.484123C9.03683 0.38727 9.08269 0.297179 9.14778 0.221311C9.21288 0.145443 9.29534 0.0859815 9.38834 0.0478506C9.48134 0.00971972 9.5822 -0.00598332 9.68257 0.0020421C14.8983 0.416023 19 4.7261 19 9.98433C19 15.5163 14.4596 20 8.85766 20C7.08159 20.0007 5.33649 19.5406 3.7971 18.6659C2.25771 17.7911 0.978046 16.5323 0.0862336 15.0155C0.0365992 14.9314 0.00750783 14.8371 0.00127051 14.7399C-0.0049668 14.6428 0.0118219 14.5455 0.0503028 14.4559C0.0887837 14.3663 0.147896 14.2868 0.222945 14.2237C0.297993 14.1606 0.38691 14.1156 0.48263 14.0924C1.8341 13.7644 3.48307 13.2378 4.97907 12.4198C6.4776 11.5994 7.77666 10.511 8.50184 9.07874C9.9505 6.21844 9.56763 2.94832 9.01656 0.778257Z" stroke="${strokeColor}" stroke-width="1.05" fill="none"/>
        </g>
      `;
    case 'pencil':
      return `
        <g transform="translate(24.5, 13) scale(0.8)">
          <path d="M2.70628 13.2039L15.9165 0.000906212L18.9164 3.00081L5.70009 16.2103L2.70628 13.2039Z" stroke="${strokeColor}" stroke-width="1.0" fill="none"/>
          <path d="M2.70703 13.2031L0.0270319 18.5138C-0.081214 18.7283 0.145931 18.9571 0.361217 18.8504L5.70605 16.2021L2.70703 13.2031Z" stroke="${strokeColor}" stroke-width="1.0" fill="none"/>
          <path d="M15.707 0.203125L18.707 3.20312L16.6945 5.18892L13.7072 2.20011L15.707 0.203125Z" stroke="${strokeColor}" stroke-width="1.0" fill="none"/>
        </g>
      `;
    case 'book':
      return `
        <g transform="translate(21, 13.5)">
          <path d="M11 13.5C11 13.5 9.5 11.5 6 11.5C2.5 11.5 1 12.5 1 12.5V1.5C1 1.5 2.5 0.5 6 0.5C9.5 0.5 11 2.5 11 2.5M11 13.5C11 13.5 12.5 11.5 16 11.5C19.5 11.5 21 12.5 21 12.5V1.5C21 1.5 19.5 0.5 16 0.5C12.5 0.5 11 2.5 11 2.5M11 2.5V13.5" stroke="${strokeColor}" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          <path d="M2.5 3.2H5.5M2.5 5.5H7.5M2.5 7.8H6.5M19.5 3.2H16.5M19.5 5.5H14.5M19.5 7.8H15.5" stroke="${strokeColor}" stroke-width="0.7" stroke-linecap="round"/>
        </g>
      `;
    case 'calendar':
      return `
        <g transform="translate(24, 13) scale(0.88)">
          <rect x="1" y="2.5" width="16" height="14.5" rx="2" stroke="${strokeColor}" stroke-width="0.9" fill="none"/>
          <line x1="1" y1="6.5" x2="17" y2="6.5" stroke="${strokeColor}" stroke-width="0.9"/>
          <line x1="4.5" y1="1" x2="4.5" y2="4" stroke="${strokeColor}" stroke-width="0.9" stroke-linecap="round"/>
          <line x1="13.5" y1="1" x2="13.5" y2="4" stroke="${strokeColor}" stroke-width="0.9" stroke-linecap="round"/>
          <circle cx="4.5" cy="9.5" r="0.8" fill="${strokeColor}"/>
          <circle cx="9" cy="9.5" r="0.8" fill="${strokeColor}"/>
          <circle cx="13.5" cy="9.5" r="0.8" fill="${strokeColor}"/>
          <circle cx="4.5" cy="13.5" r="0.8" fill="${strokeColor}"/>
          <circle cx="9" cy="13.5" r="0.8" fill="${strokeColor}"/>
          <circle cx="13.5" cy="13.5" r="0.8" fill="${strokeColor}"/>
        </g>
      `;
    case 'shield':
      return `
        <g transform="translate(24.5, 12.5) scale(0.82)">
          <path d="M9 1C12.5 1 16.5 2 16.5 4.5C16.5 10 13 16.5 9 18.5C5 16.5 1.5 10 1.5 4.5C1.5 2 5.5 1 9 1Z" stroke="${strokeColor}" stroke-width="0.95" stroke-linejoin="round" fill="none"/>
          <path d="M9 3C11.3 3 14.5 3.8 14.5 5.5C14.5 9.5 11.8 14.5 9 16.3C6.2 14.5 3.5 9.5 3.5 5.5C3.5 3.8 6.7 3 9 3Z" stroke="${strokeColor}" stroke-width="0.7" stroke-linejoin="round" fill="none"/>
          <path d="M9 5.5V12.5M7 8.5H11" stroke="${strokeColor}" stroke-width="0.8" stroke-linecap="round"/>
        </g>
      `;
    case 'crown':
    default:
      return `
        <g transform="translate(21, 13.5)">
          <path d="M2 13.5H20L21 5L16.5 9L11 2L5.5 9L1 5L2 13.5Z" stroke="${strokeColor}" stroke-width="0.8" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
          <line x1="2" y1="11.5" x2="20" y2="11.5" stroke="${strokeColor}" stroke-width="0.7"/>
          <circle cx="1" cy="4.5" r="0.9" fill="${strokeColor}"/>
          <circle cx="11" cy="1.5" r="0.9" fill="${strokeColor}"/>
          <circle cx="21" cy="4.5" r="0.9" fill="${strokeColor}"/>
          <circle cx="5.5" cy="8.5" r="0.6" fill="${strokeColor}"/>
          <circle cx="16.5" cy="8.5" r="0.6" fill="${strokeColor}"/>
        </g>
      `;
  }
}

// ==========================================
// カスタムSVGサニタイズ＆ランク自動配色＆サイズ自動フィットヘルパー
// （丸形 <circle>・六角形 <polygon>・<path> のすべてに対応）
// ==========================================
function setAttrFillAndOpacity(tag, targetFill) {
  let updated = tag;
  if (/\bfill\s*=\s*["'][^"']*["']/i.test(updated)) {
    updated = updated.replace(/\bfill\s*=\s*["'][^"']*["']/i, `fill="${targetFill}"`);
  } else {
    updated = updated.replace(/\/?>$/, (end) => ` fill="${targetFill}"${end}`);
  }
  if (/\bfill-opacity\s*=\s*["'][^"']*["']/i.test(updated)) {
    updated = updated.replace(/\bfill-opacity\s*=\s*["'][^"']*["']/i, `fill-opacity="0.5"`);
  } else {
    updated = updated.replace(/\/?>$/, (end) => ` fill-opacity="0.5"${end}`);
  }
  return updated;
}

function applyRankColorsToCustomSvg(svgHtml, rank) {
  const palette = RANK_PALETTES[rank] || RANK_PALETTES.gold;

  // 1. もし data-role="outer" / data-role="inner" が付いているSVGなら、その2要素だけ塗る
  if (/data-role\s*=\s*["'](outer|inner)["']/i.test(svgHtml)) {
    return svgHtml.replace(/<(circle|polygon|path|rect)\b[^>]*>/gi, (tag) => {
      if (/data-role\s*=\s*["']outer["']/i.test(tag)) {
        return setAttrFillAndOpacity(tag, palette.outer);
      }
      if (/data-role\s*=\s*["']inner["']/i.test(tag)) {
        return setAttrFillAndOpacity(tag, palette.inner);
      }
      return tag;
    });
  }

  // 2. data-role がない場合：最初の2つの土台図形（circle / polygon / path）を自動で塗る
  //    （※丸形でも六角形でも、これまでと同じ外側=outer・内側=inner・opacity=0.5になる）
  let shapeCount = 0;
  return svgHtml.replace(/<(circle|polygon|path)\b[^>]*>/gi, (tag) => {
    shapeCount++;
    if (shapeCount > 2) return tag;
    const targetFill = shapeCount === 1 ? palette.outer : palette.inner;
    return setAttrFillAndOpacity(tag, targetFill);
  });
}

function formatCustomBadgeSvg(rawSvg, rank, isUnlocked, sizeClass) {
  const trimmed = String(rawSvg || '').trim();
  if (!trimmed || !trimmed.startsWith('<svg')) return null;
  const stateClass = isUnlocked
    ? `${sizeClass} shrink-0 select-none drop-shadow-2xs`
    : `${sizeClass} shrink-0 select-none opacity-55 grayscale`;
  const recolored = applyRankColorsToCustomSvg(trimmed, rank);
  return recolored.replace(/<svg\b([^>]*)>/i, (_, attrs) => {
    let cleanedAttrs = attrs
      .replace(/\s+width\s*=\s*["'][^"']*["']/gi, '')
      .replace(/\s+height\s*=\s*["'][^"']*["']/gi, '');
    if (/\bclass\s*=\s*["']/i.test(cleanedAttrs)) {
      cleanedAttrs = cleanedAttrs.replace(/\bclass\s*=\s*["']([^"']*)["']/i, `class="$1 ${stateClass}"`);
    } else {
      cleanedAttrs += ` class="${stateClass}"`;
    }
    return `<svg${cleanedAttrs}>`;
  });
}

// ==========================================
// バッジSVG描画ビルダー
// ==========================================
export function renderBadgeMedalSvg({ id = '', symbolKey = 'cap', rank = 'gold', numberText = '', isUnlocked = true, sizeClass = 'w-24 h-24' }) {
  if (id && CUSTOM_BADGE_SVGS[id]) {
    const customHtml = formatCustomBadgeSvg(CUSTOM_BADGE_SVGS[id], rank, isUnlocked, sizeClass);
    if (customHtml) return customHtml;
  }

  const palette = isUnlocked
    ? (RANK_PALETTES[rank] || RANK_PALETTES.gold)
    : { outer: '#CBD5E1', inner: '#94A3B8', stroke: '#475569' };
  const textStr = String(numberText || '');
  let fontSize = 11.5;
  if (textStr.length >= 5) fontSize = 7.2;
  else if (textStr.length === 4) fontSize = 8.4;
  else if (textStr.length === 3) fontSize = 9.8;

  const symbolSvg = isUnlocked
    ? getSymbolInnerSvg(symbolKey, palette.stroke)
    : `
      <g transform="translate(26, 13.5)">
        <rect x="2" y="6" width="8" height="7" rx="1.5" stroke="${palette.stroke}" stroke-width="0.9" fill="none"/>
        <path d="M3.8 6V4C3.8 2.8 4.8 1.8 6 1.8C7.2 1.8 8.2 2.8 8.2 4V6" stroke="${palette.stroke}" stroke-width="0.9" stroke-linecap="round" fill="none"/>
        <circle cx="6" cy="9.5" r="0.8" fill="${palette.stroke}"/>
      </g>
    `;

  return `
    <svg viewBox="0 0 64 64" class="${sizeClass} shrink-0 select-none ${isUnlocked ? 'drop-shadow-2xs' : 'opacity-65 grayscale'}" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="32" cy="32" r="30" fill="${palette.outer}" fill-opacity="0.5"/>
      <circle cx="32" cy="32" r="28" fill="${palette.inner}" fill-opacity="0.5"/>
      <circle cx="32" cy="32" r="28" stroke="${palette.stroke}" stroke-width="0.5" stroke-opacity="0.25"/>
      <g stroke="${palette.stroke}" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M27.5 55.5C19.5 52.2 13.8 44.5 13.2 35.2C12.7 27.6 15.6 20.5 20.4 15.2"/>
        <path d="M19.8 16.5C17.2 16.8 15.5 18.5 15.6 20.5C17.6 20.3 19.3 18.6 19.8 16.5Z"/>
        <path d="M16.5 22.2C13.8 22.8 12.2 24.8 12.6 27.0C14.7 26.5 16.3 24.5 16.5 22.2Z"/>
        <path d="M14.3 28.8C11.6 29.8 10.3 32.1 11.1 34.3C13.2 33.4 14.4 31.1 14.3 28.8Z"/>
        <path d="M13.6 36.0C11.1 37.5 10.3 40.0 11.5 42.0C13.5 40.7 14.2 38.2 13.6 36.0Z"/>
        <path d="M15.0 43.0C12.9 45.0 12.7 47.6 14.3 49.3C16.0 47.6 16.2 45.0 15.0 43.0Z"/>
        <path d="M18.6 49.2C17.1 51.6 17.5 54.2 19.5 55.5C20.8 53.4 20.4 50.8 18.6 49.2Z"/>
        <path d="M36.5 55.5C44.5 52.2 50.2 44.5 50.8 35.2C51.3 27.6 48.4 20.5 43.6 15.2"/>
        <path d="M44.2 16.5C46.8 16.8 48.5 18.5 48.4 20.5C46.4 20.3 44.7 18.6 44.2 16.5Z"/>
        <path d="M47.5 22.2C50.2 22.8 51.8 24.8 51.4 27.0C49.3 26.5 47.7 24.5 47.5 22.2Z"/>
        <path d="M49.7 28.8C52.4 29.8 53.7 32.1 52.9 34.3C50.8 33.4 49.6 31.1 49.7 28.8Z"/>
        <path d="M50.4 36.0C52.9 37.5 53.7 40.0 52.5 42.0C50.5 40.7 49.8 38.2 50.4 36.0Z"/>
        <path d="M49.0 43.0C51.1 45.0 51.3 47.6 49.7 49.3C48.0 47.6 47.8 45.0 49.0 43.0Z"/>
        <path d="M45.4 49.2C46.9 51.6 46.5 54.2 44.5 55.5C43.2 53.4 43.6 50.8 45.4 49.2Z"/>
        <path d="M27.5 55.5L32 53.5L36.5 55.5"/>
        <path d="M29.2 55.0L27.5 58.2"/>
        <path d="M34.8 55.0L36.5 58.2"/>
      </g>
      ${symbolSvg}
      <text
        x="32"
        y="39.5"
        text-anchor="middle"
        dominant-baseline="middle"
        fill="${palette.stroke}"
        font-family="system-ui, -apple-system, 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif"
        font-weight="900"
        font-size="${fontSize}"
        letter-spacing="-0.3"
      >${escapeHtml(textStr)}</text>
    </svg>
  `;
}

// ==========================================
// 数値コンパクト表記＆ランク自動判定ヘルパー
// ==========================================
function formatCompactNumber(num, suffix = '') {
  if (num >= 10000 && num % 1000 === 0) {
    return `${Math.round(num / 1000)}K${suffix}`;
  }
  if (num >= 1000 && num % 1000 === 0) {
    return `${num / 1000}K${suffix}`;
  }
  return `${num.toLocaleString()}${suffix}`;
}

function getTierRank(index, totalSteps) {
  const ratio = index / Math.max(1, totalSteps - 1);
  if (ratio < 0.22) return 'bronze';
  if (ratio < 0.45) return 'silver';
  if (ratio < 0.70) return 'gold';
  if (ratio < 0.92) return 'emerald';
  return 'royal';
}

// ==========================================
// 段階定義（純粋な数値ステップ）
// ==========================================
const STREAK_DAYS_STEPS = [3, 5, 7, 10, 14, 21, 30, 45, 60, 75, 90, 100, 120, 150, 180, 200, 250, 300, 365, 500, 730, 1000];
const STREAK_WEEKS_STEPS = [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 30, 36, 40, 48, 52, 65, 78, 90, 104];
const SOLVED_STEPS = [10, 30, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 30000, 50000, 75000, 100000];
const CREATED_CARDS_STEPS = [10, 30, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 30000, 50000];
const DECK_COUNT_STEPS = [1, 3, 5, 10, 15, 20, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500, 1000];

// ==========================================
// セクションメタ情報（全10セクション・合計174個）
// ==========================================
const BADGE_SECTIONS = [
  { key: 'learning_milestones', group: 'learning', title: '🎯 学習・はじめて＆基本達成', subtitle: 'アプリの第一歩と基本的な達成記録（10個）' },
  { key: 'lifestyle_time', group: 'learning', title: '⏰ ライフスタイル・時間帯マスター', subtitle: '学習する時間帯・曜日・スピードの記録（8個）' },
  { key: 'accuracy_mastery', group: 'learning', title: '🛡️ 精度・連続正解＆復習マスター', subtitle: '正確さ・苦手克服・反復定着の実力記録（12個）' },
  { key: 'community_goals', group: 'learning', title: '🏛️ 整理・コミュニティ＆継続目標', subtitle: 'ライブラリ整理・クラス活動・目標の積み重ね（10個）' },
  { key: 'streak_days', group: 'streak', title: '🔥 連続学習日数', subtitle: '毎日の継続ストリーク（3日〜1,000日・22個）' },
  { key: 'streak_weeks', group: 'streak', title: '🗓️ 連続学習週数', subtitle: '週間単位での継続記録（1週〜104週・20個）' },
  { key: 'total_solved', group: 'cumulative', title: '📖 累計解答数', subtitle: 'これまでに解いた問題の総数（10問〜100,000問・22個）' },
  { key: 'total_cards', group: 'cumulative', title: '✏️ 作成カード枚数', subtitle: '作成した単語カードの総数（10枚〜50,000枚・20個）' },
  { key: 'created_decks', group: 'cumulative', title: '📁 作成セット数', subtitle: '作成した単語帳セットの総数（1〜1,000個・20個）' },
  { key: 'studied_decks', group: 'cumulative', title: '🎓 学習セット数', subtitle: '演習した単語帳セットの種類数（1〜1,000個・20個）' }
];

export function buildAllBadgesCatalog() {
  const list = [];

  // 1. 学習・はじめて＆基本達成（10個）
  const milestones = [
    { id: 'first_study', sectionKey: 'learning_milestones', group: 'learning', subGroup: 'はじめて', symbolKey: 'sprout', rank: 'emerald', emoji: '🌱', numberText: '初学習', title: '最初の学習', desc: '初めてカードを1問解いた' },
    { id: 'first_deck', sectionKey: 'learning_milestones', group: 'learning', subGroup: 'はじめて', symbolKey: 'sprout', rank: 'emerald', emoji: '🃏', numberText: '初セット', title: '最初のセット作成', desc: '初めて単語帳セットを作成した' },
    { id: 'first_test_complete', sectionKey: 'learning_milestones', group: 'learning', subGroup: 'はじめて', symbolKey: 'sprout', rank: 'emerald', emoji: '📝', numberText: '初完走', title: '最初のセット完走・テスト', desc: '1つのセットで5問以上連続演習した' },
    { id: 'first_folder', sectionKey: 'learning_milestones', group: 'learning', subGroup: 'はじめて', symbolKey: 'sprout', rank: 'emerald', emoji: '📁', numberText: '初フォルダ', title: '最初のフォルダ作成', desc: '初めてフォルダを作成した' },
    { id: 'first_class_create', sectionKey: 'learning_milestones', group: 'learning', subGroup: 'はじめて', symbolKey: 'sprout', rank: 'emerald', emoji: '🏫', numberText: '初クラス', title: '最初のクラス作成', desc: '初めてクラスを作成した' },
    { id: 'first_class_join', sectionKey: 'learning_milestones', group: 'learning', subGroup: 'はじめて', symbolKey: 'sprout', rank: 'emerald', emoji: '🤝', numberText: '初参加', title: '最初のクラス参加', desc: '初めて他の人のクラスに参加した' },
    { id: 'first_saved_deck', sectionKey: 'learning_milestones', group: 'learning', subGroup: 'はじめて', symbolKey: 'sprout', rank: 'emerald', emoji: '⭐', numberText: '初保存', title: '最初のセット保存', desc: '初めて公開セットを保存した' },
    { id: 'first_daily_goal', sectionKey: 'learning_milestones', group: 'learning', subGroup: '達成', symbolKey: 'crown', rank: 'gold', emoji: '🎯', numberText: '100%', title: '最初のデイリー目標達成', desc: '1日の目標問題数を達成した' },
    { id: 'perfect_session', sectionKey: 'learning_milestones', group: 'learning', subGroup: '達成', symbolKey: 'crown', rank: 'gold', emoji: '💯', numberText: '全問正解', title: 'パーフェクト達成', desc: '10問以上のセットで正答率100%を記録' },
    { id: 'early_bird_study', sectionKey: 'learning_milestones', group: 'learning', subGroup: '習慣', symbolKey: 'sun', rank: 'gold', emoji: '🌅', numberText: '朝活', title: '朝活学習デビュー', desc: '朝5時〜9時の間に学習した' }
  ];
  list.push(...milestones);

  // 2. ライフスタイル・時間帯マスター（8個）
  const lifestyleBadges = [
    { id: 'night_owl_study', sectionKey: 'lifestyle_time', group: 'learning', subGroup: '時間帯', symbolKey: 'moon', rank: 'royal', emoji: '🦉', numberText: '深夜', title: 'ナイトオウル', desc: '深夜0時〜3時の間に学習した' },
    { id: 'evening_study', sectionKey: 'lifestyle_time', group: 'learning', subGroup: '時間帯', symbolKey: 'moon', rank: 'silver', emoji: '🌇', numberText: '夕暮れ', title: '夕暮れスタディ', desc: '夕方17時〜19時の間に10問以上学習した' },
    { id: 'lunch_time_study', sectionKey: 'lifestyle_time', group: 'learning', subGroup: '時間帯', symbolKey: 'sun', rank: 'bronze', emoji: '🍱', numberText: '昼活', title: 'ランチタイム学習', desc: 'お昼12時〜13時の間に10問以上学習した' },
    { id: 'weekend_warrior', sectionKey: 'lifestyle_time', group: 'learning', subGroup: '曜日', symbolKey: 'sun', rank: 'silver', emoji: '🗓️', numberText: '週末達成', title: '週末ウォリアー', desc: '土曜と日曜の両方で学習を達成した' },
    { id: 'weekly_perfect_7', sectionKey: 'lifestyle_time', group: 'learning', subGroup: '週間', symbolKey: 'sun', rank: 'gold', emoji: '🌟', numberText: '7日皆勤', title: '週間パーフェクト', desc: '月曜から日曜まで1週間毎日欠かさず学習した' },
    { id: 'speed_star', sectionKey: 'lifestyle_time', group: 'learning', subGroup: 'ペース', symbolKey: 'calendar', rank: 'gold', emoji: '⚡', numberText: '高速演習', title: 'スピードスター', desc: '1分間に15問以上のハイペースで演習した' },
    { id: 'session_sprint_50', sectionKey: 'lifestyle_time', group: 'learning', subGroup: '集中力', symbolKey: 'calendar', rank: 'emerald', emoji: '🏃', numberText: '50問集中', title: '一気駆け（スプリント）', desc: '1回の学習セッションで50問以上連続演習した' },
    { id: 'session_marathon_100', sectionKey: 'lifestyle_time', group: 'learning', subGroup: '集中力', symbolKey: 'calendar', rank: 'royal', emoji: '🏅', numberText: '100問集中', title: 'マラソンランナー', desc: '1回の学習セッションで100問以上連続演習した' }
  ];
  list.push(...lifestyleBadges);

  // 3. 精度・連続正解＆復習マスター（12個）
  const accuracyBadges = [
    { id: 'combo_10', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '連続正解', symbolKey: 'shield', rank: 'bronze', emoji: '🎯', numberText: '10連続', title: 'スナイパー（10連続正解）', desc: 'ミスなしで10問連続正解した' },
    { id: 'combo_25', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '連続正解', symbolKey: 'shield', rank: 'silver', emoji: '🎯', numberText: '25連続', title: 'シャープシューター（25連続正解）', desc: 'ミスなしで25問連続正解した' },
    { id: 'combo_50', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '連続正解', symbolKey: 'shield', rank: 'gold', emoji: '🎯', numberText: '50連続', title: 'マスタースナイパー（50連続正解）', desc: 'ミスなしで50問連続正解した' },
    { id: 'combo_100', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '連続正解', symbolKey: 'shield', rank: 'royal', emoji: '👑', numberText: '100連続', title: 'アンタッチャブル（100連続正解）', desc: 'ミスなしで100問連続正解した' },
    { id: 'revenge_success', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '苦手克服', symbolKey: 'shield', rank: 'silver', emoji: '🔥', numberText: 'リベンジ', title: 'リベンジ成功', desc: '間違えた問題をその日のうちに解き直し5問正解した' },
    { id: 'iron_memory_50', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '苦手克服', symbolKey: 'shield', rank: 'emerald', emoji: '🛡️', numberText: '50問克服', title: '鉄壁の記憶', desc: '過去に間違えた問題を累計50問解き直して正解した', metricKey: 'revengeCorrectTotal', threshold: 50 },
    { id: 'repeat_deck_3', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '反復定着', symbolKey: 'shield', rank: 'silver', emoji: '🔄', numberText: '3回反復', title: '記憶の定着者', desc: '同じ学習セットを別々の日に合計3回学習した' },
    { id: 'repeat_deck_5', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '反復定着', symbolKey: 'shield', rank: 'gold', emoji: '💎', numberText: '5回反復', title: '知識の結晶', desc: '同じ学習セットを別々の日に合計5回学習した' },
    { id: 'perfect_count_5', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '精度累計', symbolKey: 'crown', rank: 'emerald', emoji: '💯', numberText: '満点×5', title: 'パーフェクトハンター', desc: '10問以上のセットで正答率100%を累計5回達成', metricKey: 'perfectSessionCount', threshold: 5 },
    { id: 'perfect_count_20', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '精度累計', symbolKey: 'crown', rank: 'royal', emoji: '🏆', numberText: '満点×20', title: 'パーフェクトキング', desc: '10問以上のセットで正答率100%を累計20回達成', metricKey: 'perfectSessionCount', threshold: 20 },
    { id: 'daily_50_solved', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '1日突破', symbolKey: 'book', rank: 'gold', emoji: '🚀', numberText: '1日50問', title: '1日50問突破', desc: '1日の合計解答数が50問に到達した', metricKey: 'maxDailySolved', threshold: 50 },
    { id: 'daily_100_solved', sectionKey: 'accuracy_mastery', group: 'learning', subGroup: '1日突破', symbolKey: 'book', rank: 'royal', emoji: '🌋', numberText: '1日100問', title: '1日100問突破（百問達成）', desc: '1日の合計解答数が100問に到達した', metricKey: 'maxDailySolved', threshold: 100 }
  ];
  list.push(...accuracyBadges);

  // 4. 整理・コミュニティ＆継続目標（10個）
  const communityBadges = [
    { id: 'folders_3', sectionKey: 'community_goals', group: 'learning', subGroup: '整理', symbolKey: 'folder', rank: 'bronze', emoji: '🗂️', numberText: '3フォルダ', title: '整理上手', desc: 'フォルダを3個以上作成してセットを整理した', metricKey: 'totalFolders', threshold: 3 },
    { id: 'folders_10', sectionKey: 'community_goals', group: 'learning', subGroup: '整理', symbolKey: 'folder', rank: 'gold', emoji: '🏛️', numberText: '10フォルダ', title: '知識の建築家', desc: 'フォルダを10個以上作成してライブラリを構築した', metricKey: 'totalFolders', threshold: 10 },
    { id: 'saved_decks_5', sectionKey: 'community_goals', group: 'learning', subGroup: '保存', symbolKey: 'folder', rank: 'silver', emoji: '💎', numberText: '5個保存', title: 'コレクター', desc: '他の人の公開セットを5個以上保存した', metricKey: 'totalSavedDecks', threshold: 5 },
    { id: 'saved_decks_20', sectionKey: 'community_goals', group: 'learning', subGroup: '保存', symbolKey: 'folder', rank: 'emerald', emoji: '📚', numberText: '20個保存', title: '大図書館の館長', desc: '他の人の公開セットを20個以上保存した', metricKey: 'totalSavedDecks', threshold: 20 },
    { id: 'class_study_50', sectionKey: 'community_goals', group: 'learning', subGroup: 'クラス', symbolKey: 'cap', rank: 'silver', emoji: '🎓', numberText: 'クラス50問', title: 'クラスの優等生', desc: '参加しているクラスのセットを累計50問以上学習した', metricKey: 'classStudiedSolved', threshold: 50 },
    { id: 'class_study_300', sectionKey: 'community_goals', group: 'learning', subGroup: 'クラス', symbolKey: 'cap', rank: 'gold', emoji: '👑', numberText: 'クラス300問', title: 'クラスのレジェンド', desc: '参加しているクラスのセットを累計300問以上学習した', metricKey: 'classStudiedSolved', threshold: 300 },
    { id: 'goal_streak_3', sectionKey: 'community_goals', group: 'learning', subGroup: '目標連続', symbolKey: 'flame', rank: 'bronze', emoji: '🔥', numberText: '目標3日', title: '目標達成 3日連続', desc: 'デイリー目標を3日連続で達成した', metricKey: 'maxGoalStreakDays', threshold: 3 },
    { id: 'goal_streak_7', sectionKey: 'community_goals', group: 'learning', subGroup: '目標連続', symbolKey: 'flame', rank: 'silver', emoji: '🔥', numberText: '目標7日', title: '目標達成 7日連続', desc: 'デイリー目標を7日連続で達成した', metricKey: 'maxGoalStreakDays', threshold: 7 },
    { id: 'goal_streak_30', sectionKey: 'community_goals', group: 'learning', subGroup: '目標連続', symbolKey: 'flame', rank: 'gold', emoji: '🔥', numberText: '目標30日', title: '目標達成 30日連続', desc: 'デイリー目標を30日連続で達成した', metricKey: 'maxGoalStreakDays', threshold: 30 },
    { id: 'goal_total_50', sectionKey: 'community_goals', group: 'learning', subGroup: '目標累計', symbolKey: 'crown', rank: 'royal', emoji: '🏅', numberText: '目標50回', title: 'デイリー目標 累計50回', desc: '1日の目標問題数を累計50回達成した', metricKey: 'totalGoalDays', threshold: 50 }
  ];
  list.push(...communityBadges);

  // 5. 連続学習日数（22個）
  STREAK_DAYS_STEPS.forEach((days, idx) => {
    list.push({
      id: `streak_days_${days}`,
      sectionKey: 'streak_days',
      group: 'streak',
      subGroup: '連続日数',
      symbolKey: 'flame',
      rank: getTierRank(idx, STREAK_DAYS_STEPS.length),
      emoji: '🔥',
      numberText: formatCompactNumber(days, '日'),
      title: `${days.toLocaleString()}日連続学習`,
      desc: `${days.toLocaleString()}日間途切れずに学習を継続`,
      metricKey: 'maxStreakDays',
      threshold: days
    });
  });

  // 6. 連続学習週数（20個）
  STREAK_WEEKS_STEPS.forEach((weeks, idx) => {
    list.push({
      id: `streak_weeks_${weeks}`,
      sectionKey: 'streak_weeks',
      group: 'streak',
      subGroup: '連続週数',
      symbolKey: 'calendar',
      rank: getTierRank(idx, STREAK_WEEKS_STEPS.length),
      emoji: '🗓️',
      numberText: `${weeks}週`,
      title: `${weeks}週連続学習`,
      desc: `${weeks}週間（${weeks * 7}日）連続で学習を継続`,
      metricKey: 'maxStreakWeeks',
      threshold: weeks
    });
  });

  // 7. 累計解答数（22個）
  SOLVED_STEPS.forEach((cnt, idx) => {
    list.push({
      id: `total_solved_${cnt}`,
      sectionKey: 'total_solved',
      group: 'cumulative',
      subGroup: '解答数',
      symbolKey: 'book',
      rank: getTierRank(idx, SOLVED_STEPS.length),
      emoji: '📖',
      numberText: formatCompactNumber(cnt, '問'),
      title: `累計 ${cnt.toLocaleString()}問 解答`,
      desc: `これまでに合計${cnt.toLocaleString()}問の問題を解いた`,
      metricKey: 'totalSolved',
      threshold: cnt
    });
  });

  // 8. 作成カード枚数（20個）
  CREATED_CARDS_STEPS.forEach((cnt, idx) => {
    list.push({
      id: `total_cards_${cnt}`,
      sectionKey: 'total_cards',
      group: 'cumulative',
      subGroup: '作成カード',
      symbolKey: 'pencil',
      rank: getTierRank(idx, CREATED_CARDS_STEPS.length),
      emoji: '✏️',
      numberText: formatCompactNumber(cnt, '枚'),
      title: `カード ${cnt.toLocaleString()}枚 作成`,
      desc: `これまでに合計${cnt.toLocaleString()}枚のカードを作成した`,
      metricKey: 'totalCreatedCards',
      threshold: cnt
    });
  });

  // 9. 作成セット数（20個）
  DECK_COUNT_STEPS.forEach((cnt, idx) => {
    list.push({
      id: `created_decks_${cnt}`,
      sectionKey: 'created_decks',
      group: 'cumulative',
      subGroup: '作成セット',
      symbolKey: 'folder',
      rank: getTierRank(idx, DECK_COUNT_STEPS.length),
      emoji: '📁',
      numberText: formatCompactNumber(cnt, '個'),
      title: `セット ${cnt.toLocaleString()}個 作成`,
      desc: `単語帳セットを合計${cnt.toLocaleString()}個作成した`,
      metricKey: 'totalCreatedDecks',
      threshold: cnt
    });
  });

  // 10. 学習セット数（20個）
  DECK_COUNT_STEPS.forEach((cnt, idx) => {
    const isSpecial1k = cnt === 1000;
    list.push({
      id: `studied_decks_${cnt}`,
      sectionKey: 'studied_decks',
      group: 'cumulative',
      subGroup: '学習セット',
      symbolKey: 'cap',
      rank: isSpecial1k ? 'gold' : getTierRank(idx, DECK_COUNT_STEPS.length),
      emoji: '🎓',
      numberText: isSpecial1k ? '1K' : formatCompactNumber(cnt, '個'),
      title: `セット ${cnt.toLocaleString()}個 学習`,
      desc: `合計${cnt.toLocaleString()}種類のセットで学習した`,
      metricKey: 'totalStudiedDecks',
      threshold: cnt
    });
  });

  return list;
}

export const ALL_BADGES_CATALOG = buildAllBadgesCatalog();

function toYmd(isoOrDate) {
  if (!isoOrDate) return null;
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function loadStoredEarnedDates(userId) {
  try {
    const raw = localStorage.getItem(`sc_badge_earned_dates_${userId || 'guest'}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredEarnedDates(userId, mapObj) {
  try {
    localStorage.setItem(`sc_badge_earned_dates_${userId || 'guest'}`, JSON.stringify(mapObj));
  } catch {
    // ignore
  }
}

export function evaluateAllBadgesWithDates({
  userId,
  logsAsc = [],
  myDecksAsc = [],
  myCardsAsc = [],
  foldersAsc = [],
  ownedClassesAsc = [],
  joinedClassesAsc = [],
  savedDecksAsc = [],
  dailyGoal = 20
}) {
  const storedDates = loadStoredEarnedDates(userId);
  const computedDates = {};
  const todayStr = toYmd(new Date());

  const recordDate = (badgeId, dateStr) => {
    if (!dateStr) return;
    if (!computedDates[badgeId] || dateStr < computedDates[badgeId]) {
      computedDates[badgeId] = dateStr;
    }
  };

  const joinedClassIds = new Set(
    joinedClassesAsc.map(c => c.class_id || c.id).filter(Boolean)
  );
  const studiedDeckSet = new Set();
  const dailyCountMap = {};
  const dailyHourlyBuckets = {};
  const deckSessionStats = {};
  const deckStudiedDatesMap = {};
  const activeDatesAsc = [];
  const activeDateSeen = new Set();
  let runningCombo = 0;
  let sessionCount = 0;
  let prevLogTime = null;
  const recentTimestamps = [];
  const wrongCardIdsEver = new Set();
  const dailyWrongCardIds = {};
  const dailyRevengeStreak = {};
  let revengeCorrectTotal = 0;
  let perfectSessionCount = 0;
  let classStudiedSolved = 0;
  let maxDailySolved = 0;

  logsAsc.forEach((log, idx) => {
    const dt = new Date(log.reviewed_at);
    const dStr = toYmd(dt);
    if (!dStr) return;
    const ts = dt.getTime();
    const hour = dt.getHours();
    const cardId = log.card_id || log.cards?.id;
    const deckId = log.cards?.deck_id;
    const deckClassId = log.cards?.decks?.class_id || log.class_id;

    if (idx === 0) recordDate('first_study', dStr);
    if (hour >= 5 && hour < 9) recordDate('early_bird_study', dStr);
    if (hour >= 0 && hour < 3) recordDate('night_owl_study', dStr);
    if (!dailyHourlyBuckets[dStr]) dailyHourlyBuckets[dStr] = { lunch: 0, evening: 0 };
    if (hour >= 12 && hour < 13) {
      dailyHourlyBuckets[dStr].lunch++;
      if (dailyHourlyBuckets[dStr].lunch === 10) recordDate('lunch_time_study', dStr);
    }
    if (hour >= 17 && hour < 19) {
      dailyHourlyBuckets[dStr].evening++;
      if (dailyHourlyBuckets[dStr].evening === 10) recordDate('evening_study', dStr);
    }
    if (!isNaN(ts)) {
      recentTimestamps.push(ts);
      while (recentTimestamps.length > 0 && ts - recentTimestamps[0] > 60 * 1000) {
        recentTimestamps.shift();
      }
      if (recentTimestamps.length >= 15) {
        recordDate('speed_star', dStr);
      }
      if (prevLogTime !== null && ts - prevLogTime <= 15 * 60 * 1000) {
        sessionCount++;
      } else {
        sessionCount = 1;
      }
      prevLogTime = ts;
      if (sessionCount >= 50) recordDate('session_sprint_50', dStr);
      if (sessionCount >= 100) recordDate('session_marathon_100', dStr);
    }
    if (log.is_correct) {
      runningCombo++;
      if (runningCombo >= 10) recordDate('combo_10', dStr);
      if (runningCombo >= 25) recordDate('combo_25', dStr);
      if (runningCombo >= 50) recordDate('combo_50', dStr);
      if (runningCombo >= 100) recordDate('combo_100', dStr);
    } else {
      runningCombo = 0;
    }
    if (!dailyWrongCardIds[dStr]) dailyWrongCardIds[dStr] = new Set();
    if (!log.is_correct) {
      if (cardId) {
        wrongCardIdsEver.add(cardId);
        dailyWrongCardIds[dStr].add(cardId);
      }
      dailyRevengeStreak[dStr] = 0;
    } else {
      if (cardId && wrongCardIdsEver.has(cardId)) {
        revengeCorrectTotal++;
        if (revengeCorrectTotal >= 50) recordDate('iron_memory_50', dStr);
      }
      if (cardId && dailyWrongCardIds[dStr].has(cardId)) {
        dailyRevengeStreak[dStr] = (dailyRevengeStreak[dStr] || 0) + 1;
        if (dailyRevengeStreak[dStr] >= 5) recordDate('revenge_success', dStr);
      }
    }
    const solvedSoFar = idx + 1;
    SOLVED_STEPS.forEach(step => {
      if (solvedSoFar === step) recordDate(`total_solved_${step}`, dStr);
    });
    if (deckId) {
      if (!studiedDeckSet.has(deckId)) {
        studiedDeckSet.add(deckId);
        const cnt = studiedDeckSet.size;
        DECK_COUNT_STEPS.forEach(step => {
          if (cnt === step) recordDate(`studied_decks_${step}`, dStr);
        });
      }
      if (!deckStudiedDatesMap[deckId]) deckStudiedDatesMap[deckId] = new Set();
      deckStudiedDatesMap[deckId].add(dStr);
      if (deckStudiedDatesMap[deckId].size >= 3) recordDate('repeat_deck_3', dStr);
      if (deckStudiedDatesMap[deckId].size >= 5) recordDate('repeat_deck_5', dStr);
      if (!deckSessionStats[deckId]) {
        deckSessionStats[deckId] = { total: 0, correct: 0, countedPerfect: false };
      }
      deckSessionStats[deckId].total++;
      if (log.is_correct) deckSessionStats[deckId].correct++;
      if (deckSessionStats[deckId].total === 5) {
        recordDate('first_test_complete', dStr);
      }
      if (
        deckSessionStats[deckId].total >= 10 &&
        deckSessionStats[deckId].correct === deckSessionStats[deckId].total
      ) {
        recordDate('perfect_session', dStr);
        if (!deckSessionStats[deckId].countedPerfect) {
          deckSessionStats[deckId].countedPerfect = true;
          perfectSessionCount++;
          if (perfectSessionCount >= 5) recordDate('perfect_count_5', dStr);
          if (perfectSessionCount >= 20) recordDate('perfect_count_20', dStr);
        }
      }
    }
    if (deckClassId && joinedClassIds.has(deckClassId)) {
      classStudiedSolved++;
      if (classStudiedSolved >= 50) recordDate('class_study_50', dStr);
      if (classStudiedSolved >= 300) recordDate('class_study_300', dStr);
    }
    dailyCountMap[dStr] = (dailyCountMap[dStr] || 0) + 1;
    if (dailyCountMap[dStr] > maxDailySolved) maxDailySolved = dailyCountMap[dStr];
    if (dailyCountMap[dStr] === dailyGoal) recordDate('first_daily_goal', dStr);
    if (dailyCountMap[dStr] === 50) recordDate('daily_50_solved', dStr);
    if (dailyCountMap[dStr] === 100) recordDate('daily_100_solved', dStr);
    if (!activeDateSeen.has(dStr)) {
      activeDateSeen.add(dStr);
      activeDatesAsc.push(dStr);
    }
  });

  let maxStreakDays = 0;
  let runningStreak = 0;
  let prevDateObj = null;
  let maxGoalStreakDays = 0;
  let runningGoalStreak = 0;
  let prevGoalDateObj = null;
  let totalGoalDays = 0;

  activeDatesAsc.forEach(dStr => {
    const curObj = new Date(`${dStr}T00:00:00`);
    const dayOfWeek = curObj.getDay();
    if (prevDateObj) {
      const diff = Math.round((curObj - prevDateObj) / (1000 * 60 * 60 * 24));
      runningStreak = diff === 1 ? runningStreak + 1 : 1;
    } else {
      runningStreak = 1;
    }
    prevDateObj = curObj;
    if (runningStreak > maxStreakDays) maxStreakDays = runningStreak;
    if (dayOfWeek === 0 && runningStreak >= 2) {
      recordDate('weekend_warrior', dStr);
    }
    if (dayOfWeek === 0 && runningStreak >= 7) {
      recordDate('weekly_perfect_7', dStr);
    }
    STREAK_DAYS_STEPS.forEach(step => {
      if (runningStreak >= step) recordDate(`streak_days_${step}`, dStr);
    });
    const weeksReached = Math.floor(runningStreak / 7);
    STREAK_WEEKS_STEPS.forEach(wStep => {
      if (weeksReached >= wStep) recordDate(`streak_weeks_${wStep}`, dStr);
    });
    if ((dailyCountMap[dStr] || 0) >= dailyGoal) {
      totalGoalDays++;
      if (totalGoalDays >= 50) recordDate('goal_total_50', dStr);
      if (prevGoalDateObj) {
        const gDiff = Math.round((curObj - prevGoalDateObj) / (1000 * 60 * 60 * 24));
        runningGoalStreak = gDiff === 1 ? runningGoalStreak + 1 : 1;
      } else {
        runningGoalStreak = 1;
      }
      prevGoalDateObj = curObj;
      if (runningGoalStreak > maxGoalStreakDays) maxGoalStreakDays = runningGoalStreak;
      if (runningGoalStreak >= 3) recordDate('goal_streak_3', dStr);
      if (runningGoalStreak >= 7) recordDate('goal_streak_7', dStr);
      if (runningGoalStreak >= 30) recordDate('goal_streak_30', dStr);
    }
  });

  myDecksAsc.forEach((d, idx) => {
    const dStr = toYmd(d.created_at) || todayStr;
    if (idx === 0) recordDate('first_deck', dStr);
    const cnt = idx + 1;
    DECK_COUNT_STEPS.forEach(step => {
      if (cnt === step) recordDate(`created_decks_${step}`, dStr);
    });
  });

  myCardsAsc.forEach((c, idx) => {
    const dStr = toYmd(c.created_at) || todayStr;
    const cnt = idx + 1;
    CREATED_CARDS_STEPS.forEach(step => {
      if (cnt === step) recordDate(`total_cards_${step}`, dStr);
    });
  });

  foldersAsc.forEach((f, idx) => {
    const dStr = toYmd(f.created_at) || todayStr;
    if (idx === 0) recordDate('first_folder', dStr);
    if (idx + 1 === 3) recordDate('folders_3', dStr);
    if (idx + 1 === 10) recordDate('folders_10', dStr);
  });

  if (ownedClassesAsc.length > 0) {
    recordDate('first_class_create', toYmd(ownedClassesAsc[0].created_at) || todayStr);
  }
  if (joinedClassesAsc.length > 0) {
    recordDate('first_class_join', toYmd(joinedClassesAsc[0].joined_at || joinedClassesAsc[0].created_at) || todayStr);
  }
  savedDecksAsc.forEach((s, idx) => {
    const dStr = toYmd(s.created_at) || todayStr;
    if (idx === 0) recordDate('first_saved_deck', dStr);
    if (idx + 1 === 5) recordDate('saved_decks_5', dStr);
    if (idx + 1 === 20) recordDate('saved_decks_20', dStr);
  });

  const mergedDates = { ...computedDates, ...storedDates };
  Object.keys(computedDates).forEach(k => {
    if (!mergedDates[k]) mergedDates[k] = computedDates[k];
  });
  saveStoredEarnedDates(userId, mergedDates);

  const metrics = {
    maxStreakDays,
    maxStreakWeeks: Math.floor(maxStreakDays / 7),
    totalSolved: logsAsc.length,
    totalCreatedCards: myCardsAsc.length,
    totalCreatedDecks: myDecksAsc.length,
    totalStudiedDecks: studiedDeckSet.size,
    revengeCorrectTotal,
    perfectSessionCount,
    maxDailySolved,
    totalFolders: foldersAsc.length,
    totalSavedDecks: savedDecksAsc.length,
    classStudiedSolved,
    maxGoalStreakDays,
    totalGoalDays
  };

  return ALL_BADGES_CATALOG.map(badge => {
    const earnedDate = mergedDates[badge.id] || null;
    const isUnlocked = Boolean(earnedDate);
    const currentVal = badge.metricKey ? (metrics[badge.metricKey] || 0) : (isUnlocked ? 1 : 0);
    const progressPct = isUnlocked
      ? 100
      : badge.threshold
        ? Math.min(99, Math.round((currentVal / badge.threshold) * 100))
        : 0;
    return {
      ...badge,
      isUnlocked,
      earnedDate,
      currentVal,
      progressPct
    };
  });
}

// ==========================================
// 獲得済みバッジ拡大モーダル（画面の7〜8割表示）
// ==========================================
const latestBadgeStateMap = new Map();

const RANK_LABELS = {
  bronze: 'ブロンズ',
  silver: 'シルバー',
  gold: 'ゴールド',
  emerald: 'エメラルド',
  royal: 'ロイヤル'
};

function ensureBadgeDetailModal() {
  let modal = document.getElementById('badge-detail-modal');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'badge-detail-modal';
  modal.className = 'hidden fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4';
  modal.innerHTML = `
    <div id="badge-detail-modal-card"
      class="relative w-full max-w-[80vw] max-h-[85vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 sm:p-8 flex flex-col items-center text-center gap-5"
      onclick="event.stopPropagation()">
      <button type="button" id="badge-detail-modal-close"
        aria-label="閉じる"
        class="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-lg flex items-center justify-center transition">
        ×
      </button>
      <div id="badge-detail-modal-svg" class="flex items-center justify-center py-2"></div>
      <div class="space-y-2 max-w-xl">
        <div class="flex items-center justify-center gap-2 flex-wrap">
          <span id="badge-detail-modal-subgroup" class="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600"></span>
          <span id="badge-detail-modal-rank" class="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800"></span>
        </div>
        <h3 id="badge-detail-modal-title" class="text-xl sm:text-2xl font-black text-slate-900"></h3>
        <p id="badge-detail-modal-desc" class="text-sm sm:text-base text-slate-600 leading-relaxed"></p>
      </div>
      <div class="w-full max-w-md pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-3">
        <span id="badge-detail-modal-date" class="text-xs sm:text-sm font-extrabold px-3.5 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200"></span>
      </div>
    </div>
  `;

  modal.addEventListener('click', () => {
    window.closeBadgeDetailModal();
  });
  modal.querySelector('#badge-detail-modal-close')?.addEventListener('click', () => {
    window.closeBadgeDetailModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      window.closeBadgeDetailModal();
    }
  });

  document.body.appendChild(modal);
  return modal;
}

if (typeof window !== 'undefined') {
  window.openBadgeDetailModal = function(badgeId) {
    const b = latestBadgeStateMap.get(badgeId);
    // 未獲得バッジは全画面表示不可
    if (!b || !b.isUnlocked) return;

    const modal = ensureBadgeDetailModal();
    const svgBox = modal.querySelector('#badge-detail-modal-svg');
    const subEl = modal.querySelector('#badge-detail-modal-subgroup');
    const rankEl = modal.querySelector('#badge-detail-modal-rank');
    const titleEl = modal.querySelector('#badge-detail-modal-title');
    const descEl = modal.querySelector('#badge-detail-modal-desc');
    const dateEl = modal.querySelector('#badge-detail-modal-date');

    const rawLargeSvg = renderBadgeMedalSvg({
      id: b.id,
      symbolKey: b.symbolKey,
      rank: b.rank,
      numberText: b.numberText,
      isUnlocked: true,
      sizeClass: 'w-52 h-52 sm:w-64 sm:h-64 md:w-72 md:h-72'
    });

    svgBox.innerHTML = scopeBadgeSvgIds(rawLargeSvg);
    subEl.textContent = b.subGroup || 'バッジ';
    rankEl.textContent = `${RANK_LABELS[b.rank] || b.rank}ランク`;
    titleEl.textContent = b.title;
    descEl.textContent = b.desc;

    const dateText = b.earnedDate && b.earnedDate !== '達成済み'
      ? `📅 ${String(b.earnedDate).replace(/-/g, '/')} に獲得`
      : '✓ 獲得済み';
    dateEl.textContent = dateText;

    modal.classList.remove('hidden');
    document.body.classList.add('overflow-hidden');
  };

  window.closeBadgeDetailModal = function() {
    const modal = document.getElementById('badge-detail-modal');
    if (modal) modal.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
  };
}

// ==========================================
// 1枚のバッジカードHTML生成ヘルパー（バッジを大きく・説明をコンパクトに）
// ==========================================
function renderSingleBadgeCardHtml(b) {
  latestBadgeStateMap.set(b.id, b);

  const rankCardStyles = {
    bronze:  { card: 'bg-gradient-to-br from-orange-50/90 via-white to-amber-50/50 border-orange-300', datePill: 'bg-orange-100 text-orange-800' },
    silver:  { card: 'bg-gradient-to-br from-slate-100/90 via-white to-slate-50/70 border-slate-300', datePill: 'bg-slate-200 text-slate-800' },
    gold:    { card: 'bg-gradient-to-br from-amber-50/90 via-white to-yellow-50/70 border-amber-300', datePill: 'bg-amber-100 text-amber-800' },
    emerald: { card: 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60 border-emerald-300', datePill: 'bg-emerald-100 text-emerald-800' },
    royal:   { card: 'bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/60 border-blue-300', datePill: 'bg-blue-100 text-blue-800' }
  };
  const accent = rankCardStyles[b.rank] || rankCardStyles.gold;

  const medalSvg = renderBadgeMedalSvg({
    id: b.id,
    symbolKey: b.symbolKey,
    rank: b.rank,
    numberText: b.numberText,
    isUnlocked: b.isUnlocked,
    sizeClass: 'w-28 h-28 sm:w-32 sm:h-32'
  });

  if (b.isUnlocked) {
    const formattedDate = b.earnedDate && b.earnedDate !== '達成済み'
      ? b.earnedDate.replace(/-/g, '/')
      : '達成';
    return `
      <button type="button"
        onclick="window.openBadgeDetailModal('${escapeHtml(b.id)}')"
        class="w-full text-center p-3 rounded-2xl border ${accent.card} shadow-2xs flex flex-col items-center justify-between gap-2 transition hover:shadow-md hover:-translate-y-0.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-400">
        <div class="w-full flex items-center justify-center pt-1">
          ${medalSvg}
        </div>
        <div class="w-full min-w-0 space-y-0.5">
          <p class="text-[11px] font-extrabold text-slate-900 truncate">${escapeHtml(b.title)}</p>
          <p class="text-[10px] text-slate-500 leading-tight line-clamp-1">${escapeHtml(b.desc)}</p>
        </div>
        <div class="w-full pt-1.5 border-t border-slate-200/60 flex items-center justify-between gap-1">
          <span class="text-[9px] font-extrabold px-2 py-0.5 rounded-full ${accent.datePill}">
            ${formattedDate}
          </span>
          <span class="text-[9px] font-black text-emerald-600">✓ 拡大</span>
        </div>
      </button>
    `;
  }

  // 未獲得バッジ：拡大不可
  return `
    <div
      aria-disabled="true"
      title="未獲得のため拡大できません"
      class="w-full text-center p-3 rounded-2xl border border-slate-200/80 bg-white flex flex-col items-center justify-between gap-2 opacity-80 cursor-not-allowed select-none">
      <div class="w-full flex items-center justify-center pt-1">
        ${medalSvg}
      </div>
      <div class="w-full min-w-0 space-y-0.5">
        <p class="text-[11px] font-extrabold text-slate-600 truncate">${escapeHtml(b.title)}</p>
        <p class="text-[10px] text-slate-400 leading-tight line-clamp-1">${escapeHtml(b.desc)}</p>
      </div>
      <div class="w-full space-y-1 pt-1">
        <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
          <div class="h-full bg-slate-400 rounded-full" style="width: ${b.progressPct}%"></div>
        </div>
        <div class="flex justify-between text-[9px] font-bold text-slate-400">
          <span>🔒 未獲得</span>
          <span>${b.threshold ? `${b.currentVal.toLocaleString()} / ${b.threshold.toLocaleString()}` : '未達成'}</span>
        </div>
      </div>
    </div>
  `;
}

function pickPreviewBadges(items, limit = 4) {
  if (items.length <= limit) return items;
  const unlocked = items.filter(x => x.isUnlocked);
  const locked = items.filter(x => !x.isUnlocked);
  if (unlocked.length === 0) return locked.slice(0, limit);
  if (locked.length === 0) return unlocked.slice(-limit);
  const recentUnlocked = unlocked.slice(-(limit - 1));
  const nextGoal = locked.slice(0, limit - recentUnlocked.length);
  return [...recentUnlocked, ...nextGoal];
}

const expandedSectionKeys = new Set();

if (typeof window !== 'undefined') {
  window.toggleBadgeSectionExpand = function(sectionKey) {
    const previewEl = document.getElementById(`badge-sec-preview-${sectionKey}`);
    const fullEl = document.getElementById(`badge-sec-full-${sectionKey}`);
    const btnEl = document.getElementById(`badge-sec-btn-${sectionKey}`);
    if (!previewEl || !fullEl || !btnEl) return;
    const isExpanded = expandedSectionKeys.has(sectionKey);
    if (isExpanded) {
      expandedSectionKeys.delete(sectionKey);
      previewEl.classList.remove('hidden');
      fullEl.classList.add('hidden');
      btnEl.textContent = `すべて見る（全${btnEl.dataset.totalCount}個） ▼`;
    } else {
      expandedSectionKeys.add(sectionKey);
      previewEl.classList.add('hidden');
      fullEl.classList.remove('hidden');
      btnEl.textContent = '折りたたむ ▲';
    }
  };
}

let badgeSvgRenderSeq = 0;

function scopeBadgeSvgIds(html) {
  const prefix = `bsvg_${++badgeSvgRenderSeq}_`;
  return html
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${prefix}${id}"`)
    .replace(/\burl\(#([^)]+)\)/g, (_, id) => `url(#${prefix}${id})`);
}

export function renderBadgesCollectionHtml(evaluatedBadges, filterGroup = 'all', onlyUnlocked = false) {
  const targetSections = BADGE_SECTIONS.filter(sec => filterGroup === 'all' || sec.group === filterGroup);
  const sectionsHtml = targetSections.map(sec => {
    const allInSection = evaluatedBadges.filter(b => b.sectionKey === sec.key);
    const unlockedCount = allInSection.filter(b => b.isUnlocked).length;
    const totalCount = allInSection.length;
    const pct = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;
    const visibleItems = onlyUnlocked ? allInSection.filter(b => b.isUnlocked) : allInSection;
    if (onlyUnlocked && visibleItems.length === 0) return '';
    const PREVIEW_LIMIT = 4;
    const hasMore = visibleItems.length > PREVIEW_LIMIT;
    const isExpanded = expandedSectionKeys.has(sec.key);
    const previewItems = pickPreviewBadges(visibleItems, PREVIEW_LIMIT);

    return `
      <div class="col-span-full bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <h4 class="text-sm font-extrabold text-slate-900">${escapeHtml(sec.title)}</h4>
              <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${unlockedCount > 0 ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-600'}">
                獲得 ${unlockedCount} / ${totalCount}
              </span>
            </div>
            <p class="text-[11px] text-slate-500 mt-0.5">${escapeHtml(sec.subtitle)}</p>
          </div>
          <div class="flex items-center gap-3 shrink-0">
            <div class="hidden sm:flex items-center gap-2">
              <div class="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                <div class="h-full bg-indigo-600 rounded-full transition-all" style="width: ${pct}%"></div>
              </div>
              <span class="text-[11px] font-extrabold text-slate-500 w-8 text-right">${pct}%</span>
            </div>
            ${hasMore ? `
              <button type="button"
                id="badge-sec-btn-${sec.key}"
                data-total-count="${visibleItems.length}"
                onclick="window.toggleBadgeSectionExpand('${sec.key}')"
                class="text-xs font-extrabold px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 text-slate-700 shadow-2xs transition">
                ${isExpanded ? '折りたたむ ▲' : `すべて見る（全${visibleItems.length}個） ▼`}
              </button>
            ` : ''}
          </div>
        </div>
        <div id="badge-sec-preview-${sec.key}" class="${isExpanded ? 'hidden' : ''} grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          ${previewItems.map(b => scopeBadgeSvgIds(renderSingleBadgeCardHtml(b))).join('')}
        </div>
        ${hasMore ? `
          <div id="badge-sec-full-${sec.key}" class="${isExpanded ? '' : 'hidden'} grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            ${visibleItems.map(b => scopeBadgeSvgIds(renderSingleBadgeCardHtml(b))).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }).filter(Boolean).join('');

  if (!sectionsHtml) {
    return `<p class="col-span-full text-xs text-slate-400 py-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">条件に一致するバッジがまだありません。学習を進めてバッジを集めよう！</p>`;
  }
  return sectionsHtml;
}

export function evaluateAchievements(metrics = {}) {
  const streak = Number(metrics.streak || 0);
  const solved = Number(metrics.solved || 0);
  const decks = Number(metrics.decks || 0);
  const cards = Number(metrics.cards || 0);

  return ALL_BADGES_CATALOG.map(b => {
    let isUnlocked = false;
    if (b.id === 'first_study') isUnlocked = solved >= 1;
    else if (b.id === 'first_deck') isUnlocked = decks >= 1;
    else if (b.id === 'first_test_complete') isUnlocked = solved >= 5;
    else if (b.metricKey === 'maxStreakDays') isUnlocked = streak >= b.threshold;
    else if (b.metricKey === 'maxStreakWeeks') isUnlocked = Math.floor(streak / 7) >= b.threshold;
    else if (b.metricKey === 'totalSolved') isUnlocked = solved >= b.threshold;
    else if (b.metricKey === 'totalCreatedCards') isUnlocked = cards >= b.threshold;
    else if (b.metricKey === 'totalCreatedDecks') isUnlocked = decks >= b.threshold;
    else if (b.metricKey === 'totalStudiedDecks') isUnlocked = decks >= b.threshold;
    return {
      ...b,
      level: isUnlocked ? 1 : 0,
      isUnlocked,
      earnedDate: isUnlocked ? '達成済み' : null,
      currentVal: 0,
      progressPct: isUnlocked ? 100 : 0
    };
  });
}

export function renderAchievementCardsHtml(evaluatedList = []) {
  const unlocked = evaluatedList.filter(b => b.isUnlocked);
  if (unlocked.length === 0) {
    return `<p class="col-span-full text-xs text-slate-400 py-4 text-center">まだ獲得しているバッジはありません。</p>`;
  }
  return unlocked.slice(0, 12).map(b => {
    latestBadgeStateMap.set(b.id, b);
    return `
      <button type="button"
        onclick="window.openBadgeDetailModal('${escapeHtml(b.id)}')"
        class="p-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 flex flex-col items-center text-center gap-1.5 hover:shadow-md transition cursor-pointer">
        ${scopeBadgeSvgIds(renderBadgeMedalSvg({
          id: b.id,
          symbolKey: b.symbolKey,
          rank: b.rank,
          numberText: b.numberText,
          isUnlocked: true,
          sizeClass: 'w-20 h-20'
        }))}
        <div class="w-full min-w-0">
          <p class="text-[11px] font-extrabold text-slate-900 truncate">${escapeHtml(b.title)}</p>
          <p class="text-[9px] text-slate-500 truncate">${escapeHtml(b.desc)}</p>
        </div>
      </button>
    `;
  }).join('');
}
