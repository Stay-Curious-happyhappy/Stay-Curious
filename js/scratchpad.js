// js/scratchpad.js
// 学習モード・テストモード共通の手書きメモ（高精細・曲線スムージング対応）
(function () {
    const state = {
        study: { open: false, canvas: null, ctx: null, drawing: false, initialized: false, points: [], pointerId: null },
        test:  { open: false, canvas: null, ctx: null, drawing: false, initialized: false, points: [], pointerId: null },
    };

    const PEN_COLOR = '#1e293b'; // ダークスレート
    const PEN_WIDTH = 2.4;

    /**
     * 高解像度（最低2倍・最大3倍）のキャンバスサイズ調整（描画内容を保持）
     */
    function resizeCanvas(mode) {
        const s = state[mode];
        if (!s || !s.canvas) return;
        const rect = s.canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        // 既存の内容を一時退避
        let snapshot = null;
        if (s.canvas.width > 0 && s.canvas.height > 0) {
            snapshot = document.createElement('canvas');
            snapshot.width = s.canvas.width;
            snapshot.height = s.canvas.height;
            snapshot.getContext('2d').drawImage(s.canvas, 0, 0);
        }

        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
        s.canvas.width = Math.round(rect.width * dpr);
        s.canvas.height = Math.round(rect.height * dpr);

        const ctx = s.canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = PEN_COLOR;
        ctx.fillStyle = PEN_COLOR;
        ctx.lineWidth = PEN_WIDTH;
        s.ctx = ctx;

        // 退避した内容を復元
        if (snapshot) {
            ctx.drawImage(snapshot, 0, 0, rect.width, rect.height);
        }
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

        toggleBtn.addEventListener('click', () => open(mode));
        if (closeBtn) closeBtn.addEventListener('click', () => close(mode));
        if (clearBtn) clearBtn.addEventListener('click', () => clear(mode));

        // テキスト選択の残骸を解除して描画に集中させる
        const clearSelection = () => {
            try {
                const sel = window.getSelection();
                if (sel && sel.rangeCount > 0) sel.removeAllRanges();
            } catch (_) {}
        };

        const blockDefault = (e) => e.preventDefault();
        container.addEventListener('selectstart', blockDefault);
        container.addEventListener('contextmenu', blockDefault);
        canvas.addEventListener('touchstart', blockDefault, { passive: false });
        canvas.addEventListener('touchmove', blockDefault, { passive: false });
        canvas.addEventListener('selectstart', blockDefault);
        canvas.addEventListener('contextmenu', blockDefault);

        // 描画開始
        canvas.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            if (s.drawing) return;

            e.preventDefault();
            clearSelection();

            // キャンバスサイズが未初期化(0x0)のままなら即座に合わせる
            if (canvas.width === 0 || canvas.height === 0) {
                resizeCanvas(mode);
            }

            s.drawing = true;
            s.pointerId = e.pointerId;
            s.points = [];

            try { canvas.setPointerCapture(e.pointerId); } catch (_) {}

            const pos = getPos(canvas, e);
            s.points.push(pos);

            // 筆圧に応じた線の太さ
            const pressure = (e.pointerType === 'pen' && e.pressure > 0) ? e.pressure : 0.5;
            const width = PEN_WIDTH * (0.65 + pressure * 0.7);
            s.ctx.lineWidth = width;
            s.ctx.fillStyle = PEN_COLOR;
            s.ctx.strokeStyle = PEN_COLOR;

            // タップだけでも綺麗な丸点を描画
            s.ctx.beginPath();
            s.ctx.arc(pos.x, pos.y, width / 2, 0, Math.PI * 2);
            s.ctx.fill();
        });

        // 描画中（二次ベジェ曲線で滑らかにつなぐ）
        canvas.addEventListener('pointermove', (e) => {
            if (!s.drawing || (s.pointerId !== null && e.pointerId !== s.pointerId)) return;
            e.preventDefault();

            const events = (typeof e.getCoalescedEvents === 'function')
                ? e.getCoalescedEvents()
                : [e];

            for (const ev of events) {
                const pos = getPos(canvas, ev);
                const last = s.points[s.points.length - 1];
                if (last && Math.hypot(pos.x - last.x, pos.y - last.y) < 0.8) continue;

                s.points.push(pos);

                const pressure = (ev.pointerType === 'pen' && ev.pressure > 0) ? ev.pressure : 0.5;
                s.ctx.lineWidth = PEN_WIDTH * (0.65 + pressure * 0.7);

                if (s.points.length >= 3) {
                    const p0 = s.points[s.points.length - 3];
                    const p1 = s.points[s.points.length - 2];
                    const p2 = s.points[s.points.length - 1];

                    const mid1X = (p0.x + p1.x) / 2;
                    const mid1Y = (p0.y + p1.y) / 2;
                    const mid2X = (p1.x + p2.x) / 2;
                    const mid2Y = (p1.y + p2.y) / 2;

                    s.ctx.beginPath();
                    s.ctx.moveTo(mid1X, mid1Y);
                    s.ctx.quadraticCurveTo(p1.x, p1.y, mid2X, mid2Y);
                    s.ctx.stroke();
                } else if (s.points.length === 2) {
                    const p0 = s.points[0];
                    const p1 = s.points[1];
                    const midX = (p0.x + p1.x) / 2;
                    const midY = (p0.y + p1.y) / 2;

                    s.ctx.beginPath();
                    s.ctx.moveTo(p0.x, p0.y);
                    s.ctx.lineTo(midX, midY);
                    s.ctx.stroke();
                }
            }
        });

        // 描画終了
        const stopDrawing = (e) => {
            if (!s.drawing) return;
            if (s.pointerId !== null && e.pointerId !== undefined && e.pointerId !== s.pointerId) return;

            if (s.points.length >= 2) {
                const pLast = s.points[s.points.length - 1];
                const pPrev = s.points[s.points.length - 2];
                const midX = (pPrev.x + pLast.x) / 2;
                const midY = (pPrev.y + pLast.y) / 2;
                s.ctx.beginPath();
                s.ctx.moveTo(midX, midY);
                s.ctx.lineTo(pLast.x, pLast.y);
                s.ctx.stroke();
            }

            s.drawing = false;
            s.pointerId = null;
            s.points = [];
            try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        };

        canvas.addEventListener('pointerup', stopDrawing);
        canvas.addEventListener('pointercancel', stopDrawing);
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
        s.ctx.save();
        s.ctx.setTransform(1, 0, 0, 1, 0, 0);
        s.ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
        s.ctx.restore();
    }

    function reset(mode) {
        clear(mode);
        close(mode);
    }

    window.addEventListener('resize', () => {
        ['study', 'test'].forEach((mode) => {
            if (state[mode].open) resizeCanvas(mode);
        });
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            initPad('study');
            initPad('test');
        });
    } else {
        initPad('study');
        initPad('test');
    }

    window.Scratchpad = {
        open,
        close,
        clear,
        reset,
    };
})();
