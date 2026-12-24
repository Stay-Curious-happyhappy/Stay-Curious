// js/templates/modals.js
export function injectModals() {
  if (document.getElementById('sc-modals-root')) return;
  const root = document.createElement('div');
  root.id = 'sc-modals-root';
  root.innerHTML = `
    <!-- カレンダー予定追加・編集モーダル -->
    <div id="calendar-event-modal" class="hidden fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-slate-100 max-h-[90vh] overflow-y-auto">
        <div class="flex justify-between items-center border-b border-slate-100 pb-3">
          <h3 id="cal-ev-modal-title" class="text-base font-extrabold text-slate-900">📅 新しい予定を登録</h3>
          <button type="button" id="close-cal-event-modal-btn" class="text-slate-400 hover:text-slate-700 text-lg font-bold px-2">✕</button>
        </div>
        <input type="hidden" id="cal-ev-edit-id" value="">
        <div class="space-y-3 text-xs">
          <div>
            <label class="block font-bold text-slate-600 mb-1">タイトル *</label>
            <input type="text" id="cal-ev-title" placeholder="例: 2学期期末考査 / 全統記述模試 / 英単語1周目" class="w-full border border-slate-300 rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block font-bold text-slate-600 mb-1">カテゴリ</label>
              <select id="cal-ev-category" class="w-full border border-slate-300 rounded-xl p-2.5 bg-white">
                <option value="personal">📘 個人予定</option>
                <option value="exam">📝 定期テスト</option>
                <option value="mock_exam">📊 模試</option>
                <option value="assignment">📌 課題・提出物</option>
                <option value="event">🏫 学校行事</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">公開範囲</label>
              <select id="cal-ev-visibility" class="w-full border border-slate-300 rounded-xl p-2.5 bg-white">
                <option value="private">🔒 自分専用</option>
                <option value="class">🏫 クラス限定公開</option>
                <option value="public">🌐 全ユーザー公開（学校全体）</option>
              </select>
            </div>
          </div>
          <div id="cal-ev-class-wrap" class="hidden">
            <label class="block font-bold text-slate-600 mb-1">公開先のクラス</label>
            <select id="cal-ev-class-id" class="w-full border border-slate-300 rounded-xl p-2.5 bg-white"></select>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block font-bold text-slate-600 mb-1">開始日 *</label>
              <input type="date" id="cal-ev-start-date" class="w-full border border-slate-300 rounded-xl p-2.5">
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">終了日（複数日テスト用）</label>
              <input type="date" id="cal-ev-end-date" class="w-full border border-slate-300 rounded-xl p-2.5">
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block font-bold text-slate-600 mb-1">開始時刻（空欄で終日）</label>
              <input type="time" id="cal-ev-start-time" class="w-full border border-slate-300 rounded-xl p-2.5">
            </div>
            <div>
              <label class="block font-bold text-slate-600 mb-1">🔔 リマインド通知</label>
              <select id="cal-ev-remind" class="w-full border border-slate-300 rounded-xl p-2.5 bg-white">
                <option value="none">通知しない</option>
                <option value="0">当日（開始時刻 / 朝8:00）</option>
                <option value="60">1時間前</option>
                <option value="1440" selected>1日前（前日）</option>
                <option value="4320">3日前</option>
                <option value="10080">1週間前</option>
              </select>
            </div>
          </div>
          <label class="flex items-center justify-between p-3 rounded-xl bg-indigo-50/80 border border-indigo-200/80 cursor-pointer select-none hover:bg-indigo-50 transition">
            <div class="pr-2">
              <span class="block text-xs font-extrabold text-indigo-950">📌 ホームのカウントダウンに固定表示</span>
              <span class="block text-[10px] text-indigo-700/80 mt-0.5">ONにするとホーム画面上部の「あと◯日」に最優先で表示されます</span>
            </div>
            <div class="relative inline-flex items-center shrink-0">
              <input type="checkbox" id="cal-ev-pin-home" class="sr-only peer">
              <div class="w-10 h-6 bg-slate-300 rounded-full peer peer-checked:bg-indigo-600 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-4 shadow-2xs"></div>
            </div>
          </label>
          <div>
            <label class="block font-bold text-slate-600 mb-1">📚 対策する単語帳を紐づける（任意）</label>
            <select id="cal-ev-linked-deck" class="w-full border border-slate-300 rounded-xl p-2.5 bg-white"></select>
          </div>
          <div>
            <label class="block font-bold text-slate-600 mb-1">メモ・範囲など（任意）</label>
            <textarea id="cal-ev-desc" rows="2" placeholder="例: テスト範囲はP.40〜P.88まで" class="w-full border border-slate-300 rounded-xl p-2.5"></textarea>
          </div>
        </div>
        <button type="button" id="save-cal-event-btn" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold py-3 rounded-xl shadow transition">
          予定を登録する
        </button>
      </div>
    </div>

    <!-- クイック新規作成モーダル（セット / フォルダ / クラス） -->
    <div id="quick-create-modal" class="hidden fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-slate-100">
        <div class="flex justify-between items-center border-b border-slate-100 pb-3">
          <h3 class="text-lg font-extrabold text-slate-800">✨ 新規作成</h3>
          <button type="button" id="close-quick-create-btn" class="text-slate-400 hover:text-slate-700 text-lg font-bold px-2">✕</button>
        </div>
        <div class="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button type="button" data-quick-create-tab="deck"
            class="quick-create-tab py-2 px-2 rounded-lg text-xs font-extrabold bg-white text-indigo-700 shadow-2xs transition">
            📚 セット
          </button>
          <button type="button" data-quick-create-tab="folder"
            class="quick-create-tab py-2 px-2 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition">
            📁 フォルダ
          </button>
          <button type="button" data-quick-create-tab="class"
            class="quick-create-tab py-2 px-2 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition">
            🏫 クラス
          </button>
        </div>
        <form id="create-deck-form" data-quick-create-pane="deck" class="quick-create-pane space-y-3" onsubmit="return false;">
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">セットタイトル *</label>
            <input type="text" id="deck-title" class="w-full border border-slate-300 rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" placeholder="例: ターゲット1900 / 日本史一問一答">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">教科書名・カテゴリ（任意）</label>
            <input type="text" id="textbook-name" class="w-full border border-slate-300 rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" placeholder="例: 英語表現II">
          </div>
          <div class="flex gap-2 pt-2">
            <button type="button" class="cancel-quick-create-btn w-1/3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition">キャンセル</button>
            <button id="create-deck-btn" type="button" class="w-2/3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-2.5 rounded-xl shadow transition">作成してカードを追加 →</button>
          </div>
        </form>
        <form id="quick-create-folder-form" data-quick-create-pane="folder" class="quick-create-pane hidden space-y-3" onsubmit="return false;">
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">フォルダ名 *</label>
            <input type="text" id="quick-folder-title" class="w-full border border-slate-300 rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="例: 2学期中間テスト範囲">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">メモ・説明（任意）</label>
            <input type="text" id="quick-folder-desc" class="w-full border border-slate-300 rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="例: 英語と古典のセットまとめ">
          </div>
          <div class="flex gap-2 pt-2">
            <button type="button" class="cancel-quick-create-btn w-1/3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition">キャンセル</button>
            <button id="quick-create-folder-btn" type="button" class="w-2/3 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold py-2.5 rounded-xl shadow transition">フォルダを作成 →</button>
          </div>
        </form>
        <form id="quick-create-class-form" data-quick-create-pane="class" class="quick-create-pane hidden space-y-3" onsubmit="return false;">
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">クラス名 *</label>
            <input type="text" id="quick-class-name" class="w-full border border-slate-300 rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" placeholder="例: 2年A組 英語演習">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">説明・メモ（任意）</label>
            <input type="text" id="quick-class-desc" class="w-full border border-slate-300 rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" placeholder="例: 小テスト対策用の共有クラス">
          </div>
          <div class="flex gap-2 pt-2">
            <button type="button" class="cancel-quick-create-btn w-1/3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition">キャンセル</button>
            <button id="quick-create-class-btn" type="button" class="w-2/3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-2.5 rounded-xl shadow transition">クラスを作成 →</button>
          </div>
        </form>
      </div>
    </div>

    <!-- リッチ・プロフィール＆アカウント管理モーダル -->
    <div id="profile-edit-modal" class="hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h3 class="text-base font-extrabold text-slate-900">マイプロフィール・アカウント設定</h3>
          <button type="button" id="close-profile-modal-btn" class="text-slate-400 hover:text-slate-600 text-lg font-bold px-2">✕</button>
        </div>
        <div class="px-6 pt-3 border-b border-slate-100 flex gap-2 bg-slate-50/70 shrink-0">
          <button type="button" id="prof-tab-profile" class="px-4 py-2 text-xs font-extrabold rounded-t-xl border-b-2 border-indigo-600 text-indigo-700 bg-white">
            🦉 プロフィール編集
          </button>
          <button type="button" id="prof-tab-account" class="px-4 py-2 text-xs font-bold rounded-t-xl border-b-2 border-transparent text-slate-500 hover:text-slate-800">
            🔐 アカウント・セキュリティ
          </button>
        </div>
        <div class="p-6 overflow-y-auto space-y-5 flex-1">
          <div id="prof-panel-profile" class="space-y-4">
            <div class="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
              <div id="prof-preview-banner" class="h-14 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500"></div>
              <div class="px-4 pb-3.5 -mt-7 flex items-end gap-3">
                <div id="prof-preview-avatar" class="w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-700 border-2 border-white flex items-center justify-center text-3xl shrink-0 shadow-xs overflow-hidden">🦉</div>
                <div class="min-w-0 flex-1 pt-7">
                  <div class="flex items-center gap-2 flex-wrap">
                    <p id="prof-preview-name" class="font-extrabold text-slate-900 text-sm truncate">ユーザー名</p>
                    <span id="prof-preview-tag" class="hidden text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700"></span>
                  </div>
                  <p id="prof-preview-bio" class="text-xs text-slate-500 truncate mt-0.5">自己紹介文がここに表示されます</p>
                </div>
              </div>
            </div>
            <div class="bg-slate-50/70 p-3.5 rounded-2xl border border-slate-200/80 space-y-2.5">
              <div class="flex items-center justify-between">
                <label class="text-xs font-extrabold text-slate-700">アイコン画像 / 絵文字</label>
                <div class="flex items-center gap-2">
                  <label class="cursor-pointer inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white transition shadow-2xs">
                    <span>📷 写真をアップロード</span>
                    <input type="file" id="prof-avatar-file-input" accept="image/*" class="hidden">
                  </label>
                  <button type="button" id="prof-avatar-remove-btn" class="hidden text-xs font-bold px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition">
                    絵文字に戻す
                  </button>
                </div>
              </div>
              <p id="prof-avatar-upload-status" class="hidden text-[11px] font-semibold"></p>
              <input type="hidden" id="prof-input-avatar-url" value="">
              <div id="prof-emoji-color-wrapper" class="space-y-2.5 pt-1">
                <div>
                  <span class="text-[11px] font-bold text-slate-500 block mb-1">絵文字アイコン</span>
                  <div id="prof-emoji-picker" class="flex flex-wrap gap-1.5"></div>
                </div>
                <div>
                  <span class="text-[11px] font-bold text-slate-500 block mb-1">アイコン背景＆カバーテーマ色</span>
                  <div id="prof-color-picker" class="flex flex-wrap gap-1.5"></div>
                </div>
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">ユーザー名 <span class="text-rose-500">*</span></label>
                <input type="text" id="prof-input-name" maxlength="30" placeholder="例: ケンタ" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">肩書き・ステータスバッジ</label>
                <input type="text" id="prof-input-tag" maxlength="24" placeholder="例: 高3・理系 / 英検準1級挑戦中" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none">
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="sm:col-span-2">
                <label class="block text-xs font-bold text-slate-700 mb-1">🎯 学習目標（任意）</label>
                <input type="text" id="prof-input-goal-title" maxlength="40" placeholder="例: 共通テスト英語 180点突破！" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">📅 目標日（任意）</label>
                <input type="date" id="prof-input-goal-date" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none">
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">自己紹介</label>
              <textarea id="prof-input-bio" rows="3" maxlength="200" placeholder="得意科目や使っている参考書、学習の意気込みなどを書こう！" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"></textarea>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">🏷️ 学習中・得意科目タグ（カンマ区切り・最大5個）</label>
                <input type="text" id="prof-input-study-tags" placeholder="例: 英語, 世界史, TOEIC, 情報I" class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none">
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">🔗 外部リンク（SNS・ブログ等・任意）</label>
                <input type="url" id="prof-input-external-url" placeholder="https://..." class="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none">
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">📌 プロフィールに飾るバッジ（獲得済みから最大3つ）</label>
              <div id="prof-pinned-badges-picker" class="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 min-h-[44px]">
                <span class="text-xs text-slate-400">読み込み中...</span>
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">🔥 1日の学習目標（カード枚数）</label>
              <div class="flex flex-wrap items-center gap-2">
                <input type="number" id="prof-input-goal" min="1" max="500" value="20" class="w-24 px-3 py-1.5 text-sm font-bold border border-slate-300 rounded-xl">
                <span class="text-xs text-slate-500">枚 / 日</span>
                <div class="flex gap-1.5 ml-auto">
                  <button type="button" data-goal-preset="10" class="prof-goal-preset px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600">10枚</button>
                  <button type="button" data-goal-preset="20" class="prof-goal-preset px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600">20枚</button>
                  <button type="button" data-goal-preset="50" class="prof-goal-preset px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600">50枚</button>
                </div>
              </div>
            </div>
          </div>
          <div id="prof-panel-account" class="hidden space-y-5">
            <div id="account-feedback-banner" class="hidden text-xs p-3 rounded-xl font-semibold"></div>
            <div class="border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <h4 class="text-xs font-extrabold text-slate-900">Googleアカウント連携</h4>
                  <p id="google-link-status-text" class="text-[11px] text-slate-500 mt-0.5">連携状況を確認中...</p>
                </div>
                <button type="button" id="toggle-google-link-btn" class="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition shrink-0">
                  Googleと連携する
                </button>
              </div>
            </div>
            <div class="border border-slate-200 rounded-2xl p-4 space-y-3">
              <div>
                <h4 class="text-xs font-extrabold text-slate-900">メールアドレスの変更</h4>
                <p class="text-[11px] text-slate-500 mt-0.5">現在: <strong id="account-current-email" class="text-slate-800">-</strong></p>
              </div>
              <div class="flex gap-2">
                <input type="email" id="account-new-email" placeholder="新しいメールアドレス" class="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <button type="button" id="send-email-change-btn" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shrink-0 transition">
                  確認コード送信
                </button>
              </div>
              <div id="email-change-otp-box" class="hidden bg-indigo-50 border border-indigo-100 rounded-xl p-3 space-y-2">
                <p class="text-[11px] font-bold text-indigo-900">新しいメールアドレスに届いた8桁コードを入力してください</p>
                <div class="flex gap-2">
                  <input type="text" id="email-change-otp-input" inputmode="numeric" maxlength="8" placeholder="00000000" class="flex-1 border border-indigo-300 rounded-xl px-3 py-1.5 text-center font-mono text-sm font-extrabold tracking-widest bg-white">
                  <button type="button" id="verify-email-change-btn" class="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shrink-0">
                    変更確定
                  </button>
                </div>
              </div>
            </div>
            <div class="border border-slate-200 rounded-2xl p-4 space-y-2.5">
              <h4 class="text-xs font-extrabold text-slate-900">パスワードの変更</h4>
              <p class="text-[11px] text-slate-500">Googleログインのみの方も、ここからパスワードを設定すればメールでもログインできます。</p>
              <input type="password" id="account-new-pw1" autocomplete="new-password" placeholder="新しいパスワード（6文字以上）" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500">
              <input type="password" id="account-new-pw2" autocomplete="new-password" placeholder="新しいパスワード（確認のため再入力）" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500">
              <button type="button" id="update-account-pw-btn" class="w-full py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white transition">
                パスワードを更新する
              </button>
            </div>
            <div class="border border-rose-200 bg-rose-50/50 rounded-2xl p-4 space-y-2.5">
              <h4 class="text-xs font-extrabold text-rose-800">アカウントの完全削除（退会）</h4>
              <p class="text-[11px] text-rose-700 leading-relaxed">
                作成した単語帳・カード・学習履歴・フォルダ・クラス参加情報がすべて完全に削除され、元に戻せません。
              </p>
              <div class="flex gap-2 pt-1">
                <input type="text" id="delete-account-confirm-input" placeholder="確認のため「削除する」と入力" class="flex-1 border border-rose-300 bg-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500">
                <button type="button" id="delete-account-btn" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shrink-0 transition">
                  完全に削除
                </button>
              </div>
            </div>
          </div>
        </div>
        <div id="prof-modal-footer" class="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex justify-end gap-2 shrink-0">
          <button type="button" id="cancel-profile-modal-btn" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200/70 transition">キャンセル</button>
          <button type="button" id="save-profile-modal-btn" class="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition">変更を保存</button>
        </div>
      </div>
    </div>

    <!-- 利用規約・プライバシーポリシー初回同意モーダル -->
    <div id="terms-consent-modal" class="hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
        <div class="flex items-center gap-2.5">
          <span class="text-2xl">🦉</span>
          <div>
            <h3 class="text-base font-extrabold text-slate-900">利用規約・プライバシーポリシーへの同意</h3>
            <p class="text-xs text-slate-500">Stay Curious! をご利用いただく前にご確認ください</p>
          </div>
        </div>
        <p class="text-xs text-slate-600 leading-relaxed">
          本サービスをご利用いただくには、以下の「利用規約」および「プライバシーポリシー」の内容をご確認のうえ、同意していただく必要があります。
        </p>
        <div class="flex gap-2">
          <a href="./legal.html?tab=terms" target="_blank" class="flex-1 text-center py-2.5 px-3 rounded-xl text-xs font-bold border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 transition">
            利用規約を読む ↗
          </a>
          <a href="./legal.html?tab=privacy" target="_blank" class="flex-1 text-center py-2.5 px-3 rounded-xl text-xs font-bold border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 transition">
            プライバシーポリシーを読む ↗
          </a>
        </div>
        <label class="flex items-start gap-2.5 p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 cursor-pointer select-none">
          <input type="checkbox" id="modal-agree-terms-checkbox" class="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500">
          <span class="text-xs font-bold text-slate-800 leading-relaxed">
            利用規約およびプライバシーポリシーに同意します
          </span>
        </label>
        <div class="flex gap-2 pt-1">
          <button type="button" id="decline-terms-btn" class="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition">
            ログアウト
          </button>
          <button type="button" id="accept-terms-btn" disabled class="flex-1 py-2.5 rounded-xl text-xs font-extrabold bg-indigo-600 text-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-indigo-700 transition">
            同意してはじめる
          </button>
        </div>
      </div>
    </div>

    <!-- 🔀 複数セット統合モーダル -->
    <div id="merge-decks-modal" class="hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        <div class="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-slate-900">🔀 複数の単語帳を1つに統合</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">元の単語帳は残したまま、選んだセットを合体させた新しい単語帳を作成します</p>
          </div>
          <button type="button" id="close-merge-decks-modal-btn" class="text-slate-400 hover:text-slate-700 font-bold px-2 py-1 rounded-lg hover:bg-slate-200/70">✕</button>
        </div>
        <div class="p-5 overflow-y-auto space-y-4">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">新しい単語帳のタイトル</label>
              <input type="text" id="merge-new-deck-title" placeholder="空欄なら選択したセット名から自動作成"
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">教科書名・カテゴリ（任意）</label>
              <input type="text" id="merge-new-deck-textbook" placeholder="未入力なら元のセットから引き継ぎ"
                class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
            </div>
            <label class="md:col-span-2 flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
              <input type="checkbox" id="merge-skip-duplicates-checkbox" checked class="rounded text-indigo-600 focus:ring-indigo-500">
              <span>同じ問題文の重複カードは自動的に1枚にまとめる</span>
            </label>
          </div>
          <div id="merge-selected-order-box" class="hidden space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-extrabold text-indigo-900">📋 結合する順番（↑↓で入れ替え）</span>
              <span id="merge-selected-summary" class="text-xs font-bold text-indigo-600">0セット選択中</span>
            </div>
            <div id="merge-selected-order-list" class="space-y-1.5 max-h-36 overflow-y-auto"></div>
          </div>
          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-extrabold text-slate-700">統合するセットを2つ以上選択：</span>
              <div class="flex items-center gap-1">
                <button type="button" data-source-filter="all" class="merge-source-filter-btn text-[11px] font-extrabold px-2.5 py-1 rounded-lg bg-indigo-600 text-white">すべて</button>
                <button type="button" data-source-filter="mine" class="merge-source-filter-btn text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200">マイ単語帳</button>
                <button type="button" data-source-filter="saved" class="merge-source-filter-btn text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200">⭐ 保存済み</button>
              </div>
            </div>
            <input type="text" id="merge-deck-search-input" placeholder="🔍 タイトル・教科書名・フォルダ名で絞り込み..."
              class="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
            <div id="merge-candidate-decks-list" class="space-y-2 max-h-60 overflow-y-auto pr-1"></div>
          </div>
        </div>
        <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button type="button" id="cancel-merge-decks-btn" class="px-4 py-2 rounded-xl text-xs font-bold border border-slate-300 bg-white hover:bg-slate-100 text-slate-700">
            キャンセル
          </button>
          <button type="button" id="execute-merge-decks-btn" disabled
            class="px-5 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 text-white shadow-sm transition">
            ✨ 新しい単語帳として統合する
          </button>
        </div>
      </div>
    </div>

    <!-- 📢 Admin配信・フルスクリーンお知らせモーダル -->
    <div id="system-announcement-modal" class="hidden fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div class="w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-white/20 flex flex-col max-h-[90vh] animate-[fadeIn_0.25s_ease-out]">
        <div id="system-announcement-body" class="overflow-y-auto flex-1"></div>
        <div class="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 flex justify-center shrink-0">
          <button type="button" id="close-system-announcement-btn"
            class="w-full sm:w-auto min-w-[220px] px-8 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white text-sm font-extrabold shadow-md transition">
            閉じる
          </button>
        </div>
      </div>
    </div>

    <!-- 📱 QRコード表示モーダル（クラス招待・単語帳共有） -->
    <div id="qr-display-modal" class="hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div class="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-sm w-full p-6 space-y-4 text-center">
        <div class="flex items-center justify-between">
          <span id="qr-display-badge" class="text-xs font-extrabold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700">📱 QRコード</span>
          <button type="button" id="close-qr-display-modal-btn" class="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 font-bold transition">✕</button>
        </div>
        <div>
          <h3 id="qr-display-title" class="text-lg font-extrabold text-slate-900 line-clamp-2">タイトル</h3>
          <p id="qr-display-subtitle" class="text-xs text-slate-500 mt-1">カメラで読み取るとすぐに開けます</p>
        </div>
        <div class="bg-white p-4 rounded-2xl border-2 border-slate-200 inline-flex items-center justify-center mx-auto shadow-2xs">
          <div id="qr-display-canvas-box" class="w-[220px] h-[220px] flex items-center justify-center"></div>
        </div>
        <div id="qr-display-code-box" class="hidden bg-slate-50 border border-slate-200 rounded-xl py-2 px-3">
          <p class="text-[10px] font-bold text-slate-400">招待コード</p>
          <p id="qr-display-code-text" class="text-lg font-mono font-black text-indigo-700 tracking-widest mt-0.5"></p>
        </div>
        <div class="flex gap-2 pt-1">
          <button type="button" id="download-qr-image-btn" class="flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold bg-slate-100 hover:bg-slate-200 text-slate-800 transition">
            💾 画像を保存
          </button>
          <button type="button" id="close-qr-display-footer-btn" class="flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white transition">
            閉じる
          </button>
        </div>
      </div>
    </div>

    <!-- 📷 アプリ内カメラQRリーダーモーダル -->
    <div id="qr-scanner-modal" class="hidden fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden flex flex-col">
        <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-slate-900">📷 QRコードを読み取る</h3>
            <p class="text-[11px] text-slate-500">クラス招待・共有単語帳のQRコードを枠内に映してください</p>
          </div>
          <button type="button" id="close-qr-scanner-btn" class="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 font-bold transition">✕</button>
        </div>
        <div class="relative bg-slate-900 aspect-square w-full overflow-hidden flex items-center justify-center">
          <video id="qr-scanner-video" class="w-full h-full object-cover" playsinline muted></video>
          <canvas id="qr-scanner-canvas" class="hidden"></canvas>
          <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div class="w-56 h-56 border-2 border-white/80 rounded-3xl shadow-[0_0_0_9999px_rgba(15,23,42,0.45)] relative">
              <span class="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-teal-400 rounded-tl-xl"></span>
              <span class="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-teal-400 rounded-tr-xl"></span>
              <span class="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-teal-400 rounded-bl-xl"></span>
              <span class="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-teal-400 rounded-br-xl"></span>
            </div>
          </div>
          <p id="qr-scanner-status" class="absolute bottom-3 left-3 right-3 text-center text-xs font-bold text-white bg-slate-900/75 px-3 py-1.5 rounded-full">
            カメラを起動中...
          </p>
        </div>
        <div class="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
          <label class="cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 transition">
            <span>🖼️ 画像から読み取る</span>
            <input type="file" id="qr-scanner-file-input" accept="image/*" class="hidden">
          </label>
          <button type="button" id="cancel-qr-scanner-btn" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200/70 transition">
            キャンセル
          </button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(root);
}
