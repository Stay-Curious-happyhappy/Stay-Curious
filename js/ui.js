/**
 * js/ui.js
 * トースト通知 / 重要アラート(OKボタン付き) / カスタム確認モーダル / 自動カスタムドロップダウン
 * ※ すべてDOM要素なので、icons/index.js の自動SVG置換がそのまま効きます
 */

// --------------------------------------------------
// 1. 通知（success/infoは上部中央トースト、warning/errorはOKボタン付きモーダル）
// --------------------------------------------------
export function showToast(message, type = 'info', duration = 3200) {
  // warning / error は見逃し防止のため、OKボタン付きモーダルで表示
  if (type === 'warning' || type === 'error') {
    return showAlertModal(message, type);
  }

  let container = document.getElementById('sc-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'sc-toast-container';
    // 画面上部・中央に配置（邪魔にならず一番目立つ位置）
    container.className = 'fixed top-5 left-1/2 -translate-x-1/2 z-[9999] flex flex-col items-center gap-2 pointer-events-none w-full max-w-md px-4';
    document.body.appendChild(container);
  }

  const styles = {
    info:    { box: 'bg-slate-900/95 text-white border-slate-700', dot: 'bg-sky-400' },
    success: { box: 'bg-emerald-600 text-white border-emerald-500', dot: 'bg-white' }
  };
  const s = styles[type] || styles.info;

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-full border shadow-xl text-sm font-bold tracking-wide transition-all duration-200 -translate-y-3 opacity-0 ${s.box}`;
  toast.innerHTML = `<span class="w-2 h-2 rounded-full shrink-0 ${s.dot}"></span><span></span>`;
  toast.querySelector('span:last-child').textContent = String(message ?? '');
  container.appendChild(toast);

  // 表示アニメーション
  requestAnimationFrame(() => {
    toast.classList.remove('-translate-y-3', 'opacity-0');
  });

  // 自動で消える
  setTimeout(() => {
    toast.classList.add('-translate-y-3', 'opacity-0');
    setTimeout(() => toast.remove(), 220);
  }, duration);
}

// --------------------------------------------------
// 1-B. OKボタン付きアラートモーダル（warning / error 用）
// --------------------------------------------------
export function showAlertModal(message, type = 'warning') {
  const isError = type === 'error';
  const isInfo = type === 'info';
  const title = isError ? 'エラー' : isInfo ? 'お知らせ' : '確認してください';
  const badgeClass = isError
    ? 'bg-rose-100 text-rose-600'
    : isInfo
      ? 'bg-sky-100 text-sky-600'
      : 'bg-amber-100 text-amber-600';
  const btnClass = isError
    ? 'bg-rose-600 hover:bg-rose-700 text-white'
    : isInfo
      ? 'bg-sky-600 hover:bg-sky-700 text-white'
      : 'bg-amber-500 hover:bg-amber-600 text-white';
  const symbol = isInfo ? 'i' : '!';
  
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[10001] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 opacity-0 transition-opacity duration-150';

    overlay.innerHTML = `
      <div class="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 p-5 scale-95 transition-transform duration-150">
        <div class="flex items-start gap-3 mb-4">
          <div class="w-9 h-9 rounded-full flex items-center justify-center font-extrabold text-lg shrink-0 ${badgeClass}">
            ${symbol}
          </div>
          <div class="min-w-0">
            <h3 class="text-base font-bold text-slate-900 mb-1">${title}</h3>
            <p class="text-sm text-slate-600 whitespace-pre-line leading-relaxed"></p>
          </div>
        </div>
        <div class="flex justify-end">
          <button type="button" data-action="ok" class="px-5 py-2 rounded-lg text-sm font-bold transition shadow-sm ${btnClass}">
            OK
          </button>
        </div>
      </div>
    `;
    overlay.querySelector('p').textContent = String(message ?? '');

    document.body.appendChild(overlay);
    const panel = overlay.firstElementChild;
    const okBtn = overlay.querySelector('[data-action="ok"]');

    requestAnimationFrame(() => {
      overlay.classList.remove('opacity-0');
      panel.classList.remove('scale-95');
      okBtn.focus();
    });

    const close = () => {
      overlay.classList.add('opacity-0');
      panel.classList.add('scale-95');
      setTimeout(() => {
        overlay.remove();
        resolve();
      }, 150);
    };

    overlay.addEventListener('click', e => {
      if (e.target.closest('[data-action="ok"]')) close();
    });
  });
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
    overlay.className = 'fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 opacity-0 transition-opacity duration-150';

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
  if (select.dataset.nativeSelect === '1') return;
  select.dataset.scEnhanced = '1';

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
