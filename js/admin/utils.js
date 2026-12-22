export function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

export function sanitizeAnnouncementHtml(rawHtml) {
  if (window.DOMPurify) {
    return window.DOMPurify.sanitize(rawHtml || '', {
      ALLOWED_TAGS: ['div', 'span', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'img', 'hr'],
      ALLOWED_ATTR: ['class', 'href', 'target', 'rel', 'src', 'alt', 'style']
    });
  }
  return rawHtml || '';
}

export function toLocalDatetimeInputValue(isoStr) {
  const d = isoStr ? new Date(isoStr) : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function getLocalDateStr(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatRelativeTime(isoStr) {
  if (!isoStr) return '未記録';
  const diffMs = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'たった今';
  if (mins < 60) return `${mins}分前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}時間前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}日前`;
  return new Date(isoStr).toLocaleDateString('ja-JP');
}
