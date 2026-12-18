/**
 * js/scratchpad.js
 * 学習モード・テストモード共通の手書きメモ（スクラッチパッド）
 * Apple Pencil / サードパーティ製スタイラス / タッチ / マウス対応
 */
(function () {
    const state = {
        study: { open: false, canvas: null, ctx: null, drawing: false, initialized: false },
        test:  { open: false, canvas: null, ctx: null, drawing: false, initialized: false },
    };

    const PEN_COLOR = '#1e293b'; // ダークスレート
    const PEN_WIDTH = 2.5;

    /**
     * 高解像度（Retina / iPad）対応のキャンバスサイズ調整
     */
    function resizeCanvas(mode) {
        const s = state[mode];
        if (!s || !s.canvas) return;
        const rect = s.canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        const dpr = window.devicePixelRatio || 1;
        s.canvas.width = Math.round(rect.width * dpr);
        s.canvas.height = Math.round(rect.height * dpr);
        s.ctx = s.canvas.getContext('2d');
        s.ctx.scale(dpr, dpr);
        s.ctx.lineCap = 'round';
        s.ctx.lineJoin = 'round';
        s.ctx.strokeStyle = PEN_COLOR;
        s.ctx.lineWidth = PEN_WIDTH;
    }

    /**
     * ポインター座標をキャンバス内座標に変換
     */
    function getPos(canvas, e) {
        const rect = canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
    }

    /**
     * 1つのモード（'study' or 'test'）のイベントを初期化
     */
    function initPad(mode) {
        const s = state[mode];
        if (!s || s.initialized) return;

        const container = document.getElementById(`${mode}-scratchpad`);
        const toggleBtn = document.getElementById(`${mode}-scratchpad-toggle`);
        const closeBtn  = document.getElementById(`${mode}-scratchpad-close`);
        const clearBtn  = document.getElementById(`${mode}-scratchpad-clear`);
        const canvas    = document.getElementById(`${mode}-scratchpad-canvas`);

        if (!container || !toggleBtn || !canvas) return;

        s.canvas = canvas;
        s.ctx = canvas.getContext('2d');
        s.initialized = true;

        // 「↑」ボタン：上に開く（開いたらセット終了までそのまま維持）
        toggleBtn.addEventListener('click', () => {
            open(mode);
        });

        // 「↓」ボタン：手動でしまいたい場合
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                close(mode);
            });
        }

        // 「消去」ボタン：手動で全消し
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                clear(mode);
            });
        }

        // Pointer Events（Apple Pencil / 互換ペン / 指 / マウスを統一処理）
        canvas.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            e.preventDefault();
            s.drawing = true;
            canvas.setPointerCapture(e.pointerId);

            // 筆圧が取れるペン（Apple Pencil等）は少し太さを変える
            const pressure = (e.pointerType === 'pen' && e.pressure > 0) ? e.pressure : 0.5;
            s.ctx.lineWidth = PEN_WIDTH * (0.6 + pressure * 0.9);

            const pos = getPos(canvas, e);
            s.ctx.beginPath();
            s.ctx.moveTo(pos.x, pos.y);
            // 点を打つだけでも描けるようにする
            s.ctx.lineTo(pos.x + 0.1, pos.y + 0.1);
            s.ctx.stroke();
        });

        canvas.addEventListener('pointermove', (e) => {
            if (!s.drawing) return;
            e.preventDefault();
            const pos = getPos(canvas, e);
            s.ctx.lineTo(pos.x, pos.y);
            s.ctx.stroke();
        });

        const stopDrawing = (e) => {
            if (!s.drawing) return;
            s.drawing = false;
            try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        };

        canvas.addEventListener('pointerup', stopDrawing);
        canvas.addEventListener('pointercancel', stopDrawing);
        canvas.addEventListener('pointerleave', stopDrawing);
    }

    function open(mode) {
        const s = state[mode];
        if (!s || !s.initialized) initPad(mode);
        const container = document.getElementById(`${mode}-scratchpad`);
        const toggleBtn = document.getElementById(`${mode}-scratchpad-toggle`);
        if (!container) return;

        s.open = true;
        container.classList.add('is-open');
        if (toggleBtn) toggleBtn.classList.add('hidden');

        // 開いた直後にサイズを再計算（非表示状態だと幅0になるため）
        requestAnimationFrame(() => resizeCanvas(mode));
    }

    function close(mode) {
        const s = state[mode];
        if (!s) return;
        const container = document.getElementById(`${mode}-scratchpad`);
        const toggleBtn = document.getElementById(`${mode}-scratchpad-toggle`);
        if (!container) return;

        s.open = false;
        container.classList.remove('is-open');
        if (toggleBtn) toggleBtn.classList.remove('hidden');
    }

    function clear(mode) {
        const s = state[mode];
        if (!s || !s.canvas || !s.ctx) return;
        s.ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
    }

    /**
     * セット終了・リセット時：中身を消して下にしまう
     */
    function reset(mode) {
        clear(mode);
        close(mode);
    }

    // ウィンドウリサイズ時は、開いているパッドのみ再調整
    window.addEventListener('resize', () => {
        ['study', 'test'].forEach((mode) => {
            if (state[mode].open) resizeCanvas(mode);
        });
    });

    // DOM準備完了時に自動初期化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            initPad('study');
            initPad('test');
        });
    } else {
        initPad('study');
        initPad('test');
    }

    // 外部（study.js / testMode.js）から呼べるAPIを公開
    window.Scratchpad = {
        open,
        close,
        clear,
        reset,
    };
})();
