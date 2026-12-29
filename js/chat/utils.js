export function escapeHtml(str) {
  const amp = '&' + 'amp;';
  const lt = '&' + 'lt;';
  const gt = '&' + 'gt;';
  const quot = '&' + 'quot;';
  const apos = '&#' + '39;';
  return String(str ?? '')
    .replaceAll('&', amp)
    .replaceAll('<', lt)
    .replaceAll('>', gt)
    .replaceAll('"', quot)
    .replaceAll("'", apos);
}

export function formatMessageBody(raw) {
  let s = escapeHtml(raw);
  s = s.replace(/`([^`\n]+)`/g, '<code class="px-1 py-0.5 rounded bg-black/10 font-mono text-[12px]">$1</code>');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong class="font-extrabold">$1</strong>');
  s = s.replace(/(https?:\/\/[^\s<]+)/g, (url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="underline break-all hover:opacity-80">${url}</a>`;
  });
  const gtEntity = '&' + 'gt; ';
  s = s.split('\n').map(line => {
    if (line.startsWith(gtEntity)) {
      return `<span class="block border-l-2 border-current/40 pl-2 opacity-85 my-0.5">${line.slice(gtEntity.length)}</span>`;
    }
    return line;
  }).join('\n');

  // ★ここに追加：@全員 と @名前 のマーカー表示
  s = s.replace(/(^|\s)(@[^\s@<]+)/g, (match, prefix, mention) => {
    if (mention === '@全員' || mention.toLowerCase() === '@all') {
      return `${prefix}<span class="inline-block px-1.5 py-0.2 rounded-md bg-amber-200/80 text-amber-950 font-extrabold text-[13px] border-b-2 border-amber-500">${mention}</span>`;
    }
    return `${prefix}<span class="inline-block px-1.5 py-0.2 rounded-md bg-sky-100 text-sky-900 font-bold text-[13px] border-b-2 border-sky-400">${mention}</span>`;
  });

  return s;
}

export function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
}

export function getDateKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function formatDateLabel(iso) {
  const d = new Date(iso);
  const now = new Date();
  const todayKey = getDateKey(now.toISOString());
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestKey = getDateKey(yest.toISOString());
  const key = getDateKey(iso);

  if (key === todayKey) return '今日';
  if (key === yestKey) return '昨日';
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}
