import { state } from './state.js';
import { escapeHtml, sanitizeAnnouncementHtml, toLocalDatetimeInputValue } from './utils.js';

const ANNOUNCEMENT_TEMPLATES = {
  newyear: {
    title: '🎍 Happy New Year! 新年のご挨拶',
    html: `<div class="bg-gradient-to-br from-rose-600 via-amber-500 to-yellow-400 text-white p-8 sm:p-10 text-center space-y-4">
  <div class="text-6xl animate-bounce">🎍🌅🐍</div>
  <p class="inline-block px-3 py-1 rounded-full bg-white/20 text-xs font-extrabold tracking-widest uppercase">HAPPY NEW YEAR!</p>
  <h2 class="text-3xl sm:text-4xl font-black tracking-tight drop-shadow-xs">あけましておめでとうございます！</h2>
  <p class="text-sm sm:text-base text-white/95 font-medium max-w-md mx-auto leading-relaxed">
    今年も Stay Curious! と一緒に、毎日の積み重ねで目標を達成しましょう！<br>新しい1年もあなたの学びを全力で応援します🦉✨
  </p>
</div>`
  },
  celebration: {
    title: '🎉 季節イベント・お祝いメッセージ',
    html: `<div class="bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 text-white p-8 sm:p-10 text-center space-y-4">
  <div class="text-6xl">🎉✨🎊</div>
  <h2 class="text-2xl sm:text-3xl font-black tracking-tight">いつも学習お疲れさまです！</h2>
  <p class="text-sm sm:text-base text-indigo-100 max-w-md mx-auto leading-relaxed">
    テスト期間や受験シーズンに向けて、今日解いた1問が必ず力になります。<br>まずは今日のノルマ達成を目指してスタートしよう！🔥
  </p>
</div>`
  },
  feature: {
    title: '🚀 新機能アップデートのお知らせ',
    html: `<div class="p-7 sm:p-9 space-y-5 text-left">
  <div class="flex items-center gap-3">
    <span class="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center text-2xl">🚀</span>
    <div>
      <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-indigo-600 text-white">NEW UPDATE</span>
      <h2 class="text-xl sm:text-2xl font-black text-slate-900 mt-1">新機能がリリースされました！</h2>
    </div>
  </div>
  <p class="text-sm text-slate-600 leading-relaxed">いつも Stay Curious! をご利用いただきありがとうございます。より快適に学習を進められる新機能を追加しました！</p>
</div>`
  },
  notice: {
    title: '📢 運営からのお知らせ',
    html: `<div class="p-8 text-center space-y-4">
  <div class="w-14 h-14 rounded-2xl bg-slate-100 text-slate-800 flex items-center justify-center text-3xl mx-auto">🦉</div>
  <h2 class="text-2xl font-black text-slate-900">運営からのお知らせ</h2>
  <p class="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">ここに伝えたいメッセージを入力してください。<br>Tailwind CSSのクラスを使って自由に装飾できます。</p>
</div>`
  }
};

const NOTIF_LOG_CAT_META = {
  announcement: { label: '📢 お知らせ', cls: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
  maintenance:  { label: '🛠️ メンテ',   cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  calendar:     { label: '📅 予定',     cls: 'bg-sky-100 text-sky-700 border-sky-200' },
  study:        { label: '📚 学習',     cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  support:      { label: '💬 サポート', cls: 'bg-purple-100 text-purple-700 border-purple-200' }
};

const LINK_TYPE_LABELS = {
  '': '画面遷移なし',
  library: '📚 ライブラリへ遷移',
  calendar: '📅 カレンダーへ遷移',
  stats: '📊 学習レポートへ遷移',
  feedback: '💡 サポート画面へ遷移'
};

export function bindNotificationEvents() {
  document.querySelectorAll('.ann-tpl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = ANNOUNCEMENT_TEMPLATES[btn.dataset.annTpl];
      if (!tpl) return;
      const titleInput = document.getElementById('ann-title-input');
      if (!titleInput.value.trim()) titleInput.value = tpl.title;
      document.getElementById('ann-html-input').value = tpl.html;
      updateAnnouncementLivePreview();
    });
  });
  document.getElementById('ann-html-input')?.addEventListener('input', updateAnnouncementLivePreview);
  document.getElementById('ann-fullscreen-test-btn')?.addEventListener('click', () => {
    const rawHtml = document.getElementById('ann-html-input').value;
    document.getElementById('admin-ann-test-body').innerHTML = sanitizeAnnouncementHtml(rawHtml);
    document.getElementById('admin-ann-test-modal').classList.remove('hidden');
  });
  document.getElementById('close-admin-ann-test-btn')?.addEventListener('click', () => {
    document.getElementById('admin-ann-test-modal').classList.add('hidden');
  });
  document.getElementById('ann-reset-form-btn')?.addEventListener('click', resetAnnouncementForm);
  document.getElementById('ann-save-btn')?.addEventListener('click', saveAnnouncement);

  document.getElementById('admin-notif-target-mode')?.addEventListener('change', (e) => {
    document.getElementById('admin-notif-user-select-wrap')?.classList.toggle('hidden', e.target.value !== 'single');
  });
  document.querySelectorAll('.push-notif-tpl-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.pushTpl;
      if (t === 'maintenance') {
        document.getElementById('admin-notif-category').value = 'maintenance';
        document.getElementById('admin-notif-title').value = '【メンテナンスのお知らせ】システム更新の実施について';
        document.getElementById('admin-notif-body').value = 'いつも Stay Curious! をご利用いただきありがとうございます。\n下記の日時でサーバーメンテナンスを実施いたします。';
        document.getElementById('admin-notif-important').checked = true;
      } else if (t === 'announcement') {
        document.getElementById('admin-notif-category').value = 'announcement';
        document.getElementById('admin-notif-title').value = '【運営からのお知らせ】新機能を追加しました！';
        document.getElementById('admin-notif-body').value = 'いつもご利用ありがとうございます。学習をより快適にする新機能をリリースしました！ぜひお試しください。';
        document.getElementById('admin-notif-important').checked = false;
      } else if (t === 'warning') {
        document.getElementById('admin-notif-target-mode').value = 'single';
        document.getElementById('admin-notif-user-select-wrap')?.classList.remove('hidden');
        document.getElementById('admin-notif-category').value = 'support';
        document.getElementById('admin-notif-title').value = '【運営より個別のご連絡】公開コンテンツのご確認';
        document.getElementById('admin-notif-body').value = 'あなたが公開しているコンテンツについて、利用規約に基づき確認事項がございます。';
        document.getElementById('admin-notif-important').checked = true;
      }
    });
  });
  document.getElementById('admin-notif-send-btn')?.addEventListener('click', sendAdminInAppNotification);
  document.getElementById('admin-notif-log-mode-filter')?.addEventListener('change', renderAdminNotificationLogs);
  document.getElementById('admin-notif-log-cat-filter')?.addEventListener('change', renderAdminNotificationLogs);
  document.getElementById('admin-notif-log-refresh-btn')?.addEventListener('click', loadAdminNotificationLogs);
}

export function openDirectNotifyForUser(userId) {
  document.querySelector('[data-admin-section="announcements"]')?.click();
  const modeSel = document.getElementById('admin-notif-target-mode');
  const userSel = document.getElementById('admin-notif-target-user');
  const catSel = document.getElementById('admin-notif-category');
  if (modeSel) {
    modeSel.value = 'single';
    document.getElementById('admin-notif-user-select-wrap')?.classList.remove('hidden');
  }
  if (userSel) userSel.value = userId;
  if (catSel) catSel.value = 'support';
  document.getElementById('admin-notif-title')?.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateAnnouncementLivePreview() {
  const rawHtml = document.getElementById('ann-html-input').value;
  document.getElementById('ann-live-preview-body').innerHTML = sanitizeAnnouncementHtml(rawHtml);
}

export function resetAnnouncementForm() {
  document.getElementById('ann-edit-id').value = '';
  document.getElementById('ann-form-heading').textContent = '✨ 新しいフルスクリーンお知らせを作成';
  document.getElementById('ann-reset-form-btn').classList.add('hidden');
  document.getElementById('ann-title-input').value = '';
  document.getElementById('ann-html-input').value = ANNOUNCEMENT_TEMPLATES.newyear.html;
  document.getElementById('ann-starts-at').value = toLocalDatetimeInputValue();
  document.getElementById('ann-ends-at').value = '';
  document.getElementById('ann-is-active').checked = true;
  updateAnnouncementLivePreview();
}

export async function loadAnnouncements() {
  const listEl = document.getElementById('admin-announcements-list');
  if (!listEl) return;
  const { data, error } = await state.supabase
    .from('system_announcements')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) {
    listEl.innerHTML = `<p class="text-xs text-rose-600">取得エラー: ${escapeHtml(error.message)}</p>`;
    return;
  }
  state.allAnnouncements = data || [];
  renderAnnouncementsList();
}

function renderAnnouncementsList() {
  const listEl = document.getElementById('admin-announcements-list');
  if (state.allAnnouncements.length === 0) {
    listEl.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">まだ登録されたお知らせはありません</div>`;
    return;
  }
  const now = Date.now();
  listEl.innerHTML = state.allAnnouncements.map((item) => {
    const startMs = new Date(item.starts_at).getTime();
    const endMs = item.ends_at ? new Date(item.ends_at).getTime() : null;
    let statusBadge = `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800">🟢 公開中</span>`;
    if (!item.is_active) statusBadge = `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-200 text-slate-700">⏸️ 非公開</span>`;
    else if (startMs > now) statusBadge = `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800">🕒 公開予約中</span>`;
    else if (endMs && endMs < now) statusBadge = `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-100 text-slate-500">🏁 終了</span>`;

    return `
      <div class="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
        <div class="space-y-1 min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            ${statusBadge}
            <span class="text-sm font-extrabold text-slate-900 truncate">${escapeHtml(item.title)}</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-500">Ver.${item.reset_version || 1}</span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" data-ann-edit="${item.id}" class="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-extrabold">✎ 編集</button>
          <button type="button" data-ann-toggle="${item.id}" class="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold">${item.is_active ? '⏸️ 停止' : '▶️ 公開'}</button>
          <button type="button" data-ann-delete="${item.id}" class="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold">削除</button>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('[data-ann-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.allAnnouncements.find((a) => a.id === btn.dataset.annEdit);
      if (!target) return;
      document.getElementById('ann-edit-id').value = target.id;
      document.getElementById('ann-form-heading').textContent = `✎ 編集中: ${target.title}`;
      document.getElementById('ann-reset-form-btn').classList.remove('hidden');
      document.getElementById('ann-title-input').value = target.title;
      document.getElementById('ann-html-input').value = target.html_content;
      document.getElementById('ann-starts-at').value = toLocalDatetimeInputValue(target.starts_at);
      document.getElementById('ann-ends-at').value = target.ends_at ? toLocalDatetimeInputValue(target.ends_at) : '';
      document.getElementById('ann-is-active').checked = Boolean(target.is_active);
      updateAnnouncementLivePreview();
    });
  });
  listEl.querySelectorAll('[data-ann-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = state.allAnnouncements.find((a) => a.id === btn.dataset.annToggle);
      if (!target) return;
      const { error } = await state.supabase.from('system_announcements').update({ is_active: !target.is_active }).eq('id', target.id);
      if (error) return alert('切替エラー: ' + error.message);
      await loadAnnouncements();
    });
  });
  listEl.querySelectorAll('[data-ann-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('このお知らせを削除しますか？')) return;
      const { error } = await state.supabase.from('system_announcements').delete().eq('id', btn.dataset.annDelete);
      if (error) return alert('削除エラー: ' + error.message);
      await loadAnnouncements();
    });
  });
}

async function saveAnnouncement() {
  const editId = document.getElementById('ann-edit-id').value.trim();
  const title = document.getElementById('ann-title-input').value.trim();
  const htmlContent = document.getElementById('ann-html-input').value.trim();
  const startsVal = document.getElementById('ann-starts-at').value;
  const endsVal = document.getElementById('ann-ends-at').value;
  const isActive = document.getElementById('ann-is-active').checked;
  if (!title || !htmlContent || !startsVal) return alert('必須項目を入力してください');

  const payload = {
    title,
    html_content: htmlContent,
    starts_at: new Date(startsVal).toISOString(),
    ends_at: endsVal ? new Date(endsVal).toISOString() : null,
    is_active: isActive
  };

  try {
    const query = editId
      ? state.supabase.from('system_announcements').update(payload).eq('id', editId)
      : state.supabase.from('system_announcements').insert([payload]);
    const { error } = await query;
    if (error) throw error;
    alert(editId ? '更新しました！' : '登録しました！');
    resetAnnouncementForm();
    await loadAnnouncements();
  } catch (err) {
    alert('保存エラー: ' + err.message);
  }
}

async function sendAdminInAppNotification() {
  const mode = document.getElementById('admin-notif-target-mode')?.value || 'single';
  const targetUserId = mode === 'single' ? (document.getElementById('admin-notif-target-user')?.value || '') : null;
  const category = document.getElementById('admin-notif-category')?.value || 'announcement';
  const title = (document.getElementById('admin-notif-title')?.value || '').trim();
  const body = (document.getElementById('admin-notif-body')?.value || '').trim();
  const linkType = document.getElementById('admin-notif-link-type')?.value || '';
  const isImportant = Boolean(document.getElementById('admin-notif-important')?.checked);

  if (mode === 'single' && !targetUserId) return alert('送信先のユーザーを選択してください。');
  if (!title) return alert('通知タイトルを入力してください。');
  if (!confirm('この内容でアプリ内通知を送信しますか？')) return;

  try {
    const { data: sentCount, error } = await state.supabase.rpc('admin_send_notification', {
      p_target_user_id: targetUserId,
      p_category: category,
      p_title: title,
      p_body: body,
      p_link_type: linkType,
      p_link_id: '',
      p_is_important: isImportant
    });
    if (error) throw error;
    alert(`送信完了しました！（配信件数: ${sentCount ?? 1}件）`);
    document.getElementById('admin-notif-title').value = '';
    document.getElementById('admin-notif-body').value = '';
    document.getElementById('admin-notif-important').checked = false;
    await loadAdminNotificationLogs();
  } catch (err) {
    alert('送信エラー: ' + err.message);
  }
}

export async function loadAdminNotificationLogs() {
  const listEl = document.getElementById('admin-notif-logs-list');
  if (!listEl) return;
  const { data, error } = await state.supabase.rpc('admin_get_notification_logs');
  if (error) {
    listEl.innerHTML = `<p class="text-xs text-rose-600 p-3">送信履歴の取得エラー: ${escapeHtml(error.message)}</p>`;
    return;
  }
  state.adminNotifLogsList = data || [];
  renderAdminNotificationLogs();
}

function renderAdminNotificationLogs() {
  const listEl = document.getElementById('admin-notif-logs-list');
  if (!listEl) return;
  const modeFilter = document.getElementById('admin-notif-log-mode-filter')?.value || 'all';
  const catFilterVal = document.getElementById('admin-notif-log-cat-filter')?.value || 'all';

  const filtered = state.adminNotifLogsList.filter((item) => {
    if (modeFilter === 'single' && item.target_mode !== 'single') return false;
    if (modeFilter === 'all_users' && item.target_mode !== 'all') return false;
    if (catFilterVal !== 'all' && item.category !== catFilterVal) return false;
    return true;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">該当する送信履歴はまだありません</div>`;
    return;
  }

  listEl.innerHTML = filtered.map((item) => {
    const catMeta = NOTIF_LOG_CAT_META[item.category] || NOTIF_LOG_CAT_META.announcement;
    const linkLabel = LINK_TYPE_LABELS[item.link_type || ''] || item.link_type;
    const targetBadge = item.target_mode === 'all'
      ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-800 text-white">🌐 全員一斉（${item.recipient_count}人）</span>`
      : `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-sky-100 text-sky-800">👤 個別: ${escapeHtml(state.profilesMap[item.target_user_id] || 'ユーザー')}</span>`;

    return `
      <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            ${targetBadge}
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${catMeta.cls}">${catMeta.label}</span>
          </div>
          <span class="text-[11px] text-slate-400">🕒 ${new Date(item.created_at).toLocaleString('ja-JP')}</span>
        </div>
        <p class="text-xs font-extrabold text-slate-900">${escapeHtml(item.title)}</p>
        ${item.body ? `<p class="text-[11px] text-slate-600 whitespace-pre-line">${escapeHtml(item.body)}</p>` : ''}
        <p class="text-[10px] text-slate-400">${escapeHtml(linkLabel)}</p>
      </div>
    `;
  }).join('');
}
