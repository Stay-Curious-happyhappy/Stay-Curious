/**
 * js/ui.js
 * トースト通知 / カスタム確認モーダル / 自動カスタムドロップダウン
 * ※ すべてDOM要素なので、icons/index.js の自動SVG置換がそのまま効きます
 */

// --------------------------------------------------
// 1. トースト通知（alert() の代わり）
// --------------------------------------------------
export function showToast(message, type = 'info', duration = 3000) {
  let container = document.getElementById('sc-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'sc-toast-container';
    container.className = 'fixed bottom-5 right-5 z-[9999] flex flex-col gap-2 pointer-events-none max-w-sm w-[calc(100vw-2.5rem)]';
    document.body.appendChild(container);
  }

  const colors = {
    info:    'bg-slate-800 text-white border-slate-700',
    success: 'bg-emerald-600 text-white border-emerald-500',
    error:   'bg-rose-600 text-white border-rose-500',
    warning: 'bg-amber-500 text-white border-amber-400'
  };

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-center gap-2 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium transition-all duration-200 translate-y-2 opacity-0 ${colors[type] || colors.info}`;
  toast.textContent = String(message ?? '');
  container.appendChild(toast);

  // 表示アニメーション
  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  });

  // 自動で消える
  setTimeout(() => {
    toast.classList.add('translate-y-2', 'opacity-0');
    setTimeout(() => toast.remove(), 220);
  }, duration);
}

// --------------------------------------------------
// 2. カスタム確認モーダル（confirm() の代わり）
// 使い方: const ok = await showConfirm('削除しますか？');
// --------------------------------------------------
export function showConfirm(message, options = {}) {
  const {
    title = '確認',
    okText = 'OK',
    cancelText = 'キャンセル',
    danger = false
  } = options;

  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4 opacity-0 transition-opacity duration-150';

    const okBtnClass = danger
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : 'bg-slate-800 hover:bg-slate-900 text-white';

    overlay.innerHTML = `
      <div class="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 p-5 scale-95 transition-transform duration-150">
        <h3 class="text-base font-bold text-slate-900 mb-2">${title}</h3>
        <p class="text-sm text-slate-600 whitespace-pre-line leading-relaxed mb-5">${String(message ?? '')}</p>
        <div class="flex justify-end gap-2">
          <button type="button" data-action="cancel" class="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition">
            ${cancelText}
          </button>
          <button type="button" data-action="ok" class="px-4 py-2 rounded-lg text-sm font-medium transition ${okBtnClass}">
            ${okText}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    const panel = overlay.firstElementChild;

    requestAnimationFrame(() => {
      overlay.classList.remove('opacity-0');
      panel.classList.remove('scale-95');
    });

    const close = result => {
      overlay.classList.add('opacity-0');
      panel.classList.add('scale-95');
      setTimeout(() => {
        overlay.remove();
        resolve(result);
      }, 150);
    };

    overlay.addEventListener('click', e => {
      if (e.target === overlay || e.target.closest('[data-action="cancel"]')) close(false);
      if (e.target.closest('[data-action="ok"]')) close(true);
    });
  });
}

// --------------------------------------------------
// 3. <select> を自動でカスタムドロップダウン化
// --------------------------------------------------
function enhanceSelect(select) {
  if (select.dataset.scEnhanced === '1' || select.multiple || select.size > 1) return;
  if (select.dataset.nativeSelect === '1') return; // 個別に除外したい場合用
  select.dataset.scEnhanced = '1';

  // 元のselectは裏側で値保持＆changeイベント発火用に残す
  select.classList.add('hidden');

  const wrapper = document.createElement('div');
  wrapper.className = 'relative inline-block w-full';
  select.parentNode.insertBefore(wrapper, select);
  wrapper.appendChild(select);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-slate-800 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 transition';

  const label = document.createElement('span');
  label.className = 'truncate text-left flex items-center gap-1.5';

  const arrow = document.createElement('span');
  arrow.className = 'text-slate-400 text-xs shrink-0 transition-transform duration-150';
  arrow.textContent = '▾';

  button.append(label, arrow);

  const menu = document.createElement('div');
  menu.className = 'hidden absolute left-0 right-0 mt-1.5 z-[999] bg-white border border-slate-200 rounded-xl shadow-lg py-1 max-h-64 overflow-y-auto';

  wrapper.append(button, menu);

  const syncLabel = () => {
    const selected = select.options[select.selectedIndex];
    label.textContent = selected ? selected.textContent : '';
  };

  const buildMenu = () => {
    menu.innerHTML = '';
    Array.from(select.options).forEach((opt, idx) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.disabled = opt.disabled;
      const isSelected = idx === select.selectedIndex;
      item.className = `w-full text-left px-3 py-2 text-sm flex items-center gap-1.5 transition ${
        isSelected
          ? 'bg-sky-50 text-sky-700 font-medium'
          : 'text-slate-700 hover:bg-slate-50'
      } ${opt.disabled ? 'opacity-40 cursor-not-allowed' : ''}`;
      item.textContent = opt.textContent;

      item.addEventListener('click', () => {
        if (opt.disabled) return;
        select.selectedIndex = idx;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        syncLabel();
        closeMenu();
      });
      menu.appendChild(item);
    });
  };

  const closeMenu = () => {
    menu.classList.add('hidden');
    arrow.classList.remove('rotate-180');
  };

  button.addEventListener('click', e => {
    e.stopPropagation();
    const isOpen = !menu.classList.contains('hidden');
    // 他の開いているドロップダウンを閉じる
    document.querySelectorAll('[data-sc-menu-open="1"]').forEach(el => {
      el.classList.add('hidden');
      delete el.dataset.scMenuOpen;
    });
    if (isOpen) {
      closeMenu();
    } else {
      buildMenu();
      menu.classList.remove('hidden');
      menu.dataset.scMenuOpen = '1';
      arrow.classList.add('rotate-180');
    }
  });

  // 元のselect側で値が変わった場合にも表示を合わせる
  select.addEventListener('change', syncLabel);

  document.addEventListener('click', e => {
    if (!wrapper.contains(e.target)) closeMenu();
  });

  syncLabel();
}

export function startAutoUIEnhance() {
  document.querySelectorAll('select').forEach(enhanceSelect);

  const observer = new MutationObserver(() => {
    document.querySelectorAll('select').forEach(enhanceSelect);
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
