// js/scratchpad.js
// 学習モード・テストモード共通の手書きメモ
// 高精細・ベジェ曲線スムージング・色(黒/赤/青)・消しゴム(カーソルサイズ表示)・1つ戻る(Undo)対応
(function () {
    const MAX_HISTORY = 30;
    const PEN_WIDTH = 2.4;
    const ERASER_WIDTH = 18;

    const state = {
        study: {
            open: false, canvas: null, ctx: null, drawing: false, initialized: false,
            points: [], pointerId: null, color: '#1e293b', isEraser: false, history: [],
            eraserCursor: null
        },
        test: {
            open: false, canvas: null, ctx: null, drawing: false, initialized: false,
            points: [], pointerId: null, color: '#1e293b', isEraser: false, history: [],
            eraserCursor: null
        },
    };

    function resizeCanvas(mode) {
        const s = state[mode];
        if (!s || !s.canvas) return;
        const rect = s.canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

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
        ctx.strokeStyle = s.color;
        ctx.fillStyle = s.color;
        ctx.lineWidth = PEN_WIDTH;
        s.ctx = ctx;

        if (snapshot) {
            ctx.drawImage(snapshot, 0, 0, rect.width, rect.height);
        }
    }

    function saveHistory(mode) {
        const s = state[mode];
        if (!s || !s.canvas || s.canvas.width === 0 || s.canvas.height === 0) return;
        try {
            const snap = s.ctx.getImageData(0, 0, s.canvas.width, s.canvas.height);
            s.history.push(snap);
            if (s.history.length > MAX_HISTORY) {
                s.history.shift();
            }
        } catch (_) {}
    }

    function undo(mode) {
        const s = state[mode];
        if (!s || !s.canvas || !s.ctx) return;
        if (s.history.length === 0) return;
        const prev = s.history.pop();
        s.ctx.save();
        s.ctx.setTransform(1, 0, 0, 1, 0, 0);
        s.ctx.putImageData(prev, 0, 0);
        s.ctx.restore();
    }

    function getPos(canvas, e) {
        const rect = canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
    }

    function applyToolStyle(s, pressure = 0.5) {
        if (s.isEraser) {
            s.ctx.globalCompositeOperation = 'destination-out';
            s.ctx.lineWidth = ERASER_WIDTH;
        } else {
            s.ctx.globalCompositeOperation = 'source-over';
            s.ctx.strokeStyle = s.color;
            s.ctx.fillStyle = s.color;
            s.ctx.lineWidth = PEN_WIDTH * (0.65 + pressure * 0.7);
        }
    }

    function initPad(mode) {
        const s = state[mode];
        if (!s || s.initialized) return;

        const container = document.getElementById(`${mode}-scratchpad`);
        const toggleBtn = document.getElementById(`${mode}-scratchpad-toggle`);
        const closeBtn  = document.getElementById(`${mode}-scratchpad-close`);
        const clearBtn  = document.getElementById(`${mode}-scratchpad-clear`);
        const eraserBtn = document.getElementById(`${mode}-scratchpad-eraser`);
        const undoBtn   = document.getElementById(`${mode}-scratchpad-undo`);
        const canvas    = document.getElementById(`${mode}-scratchpad-canvas`);

        if (!container || !toggleBtn || !canvas) return;

        s.canvas = canvas;
        s.ctx = canvas.getContext('2d');
        s.initialized = true;

        // 消しゴムカーソル用の丸いガイド要素を作成
        const eraserCursor = document.createElement('div');
        eraserCursor.className = 'scratchpad-eraser-cursor';
        eraserCursor.style.width = `${ERASER_WIDTH}px`;
        eraserCursor.style.height = `${ERASER_WIDTH}px`;
        document.body.appendChild(eraserCursor);
        s.eraserCursor = eraserCursor;

        const moveEraserCursor = (e) => {
            if (!s.isEraser || !s.open) {
                eraserCursor.style.display = 'none';
                return;
            }
            eraserCursor.style.display = 'block';
            eraserCursor.style.left = `${e.clientX}px`;
            eraserCursor.style.top = `${e.clientY}px`;
        };
        const hideEraserCursor = () => {
            eraserCursor.style.display = 'none';
        };

        const colorBtns = container.querySelectorAll('.scratchpad-color-btn');
        colorBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                s.isEraser = false;
                hideEraserCursor();
                s.color = btn.getAttribute('data-color') || '#1e293b';
                colorBtns.forEach((b) => b.classList.remove('is-active'));
                btn.classList.add('is-active');
                if (eraserBtn) eraserBtn.classList.remove('is-active');
            });
        });

        if (eraserBtn) {
            eraserBtn.addEventListener('click', () => {
                s.isEraser = !s.isEraser;
                eraserBtn.classList.toggle('is-active', s.isEraser);
                if (s.isEraser) {
                    colorBtns.forEach((b) => b.classList.remove('is-active'));
                } else {
                    hideEraserCursor();
                    colorBtns.forEach((b) => {
                        if (b.getAttribute('data-color') === s.color) {
                            b.classList.add('is-active');
                        }
                    });
                }
            });
        }

        if (undoBtn) undoBtn.addEventListener('click', () => undo(mode));
        toggleBtn.addEventListener('click', () => open(mode));
        if (closeBtn) closeBtn.addEventListener('click', () => close(mode));
        if (clearBtn) clearBtn.addEventListener('click', () => clear(mode));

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

        // 消しゴムガイドの追従・非表示イベント
        canvas.addEventListener('pointerenter', moveEraserCursor);
        canvas.addEventListener('pointerleave', hideEraserCursor);

        canvas.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            if (s.drawing) return;

            e.preventDefault();
            clearSelection();
            moveEraserCursor(e);

            if (canvas.width === 0 || canvas.height === 0) {
                resizeCanvas(mode);
            }

            // 描画開始前の状態を履歴に保存（Undo用）
            saveHistory(mode);

            s.drawing = true;
            s.pointerId = e.pointerId;
            s.points = [];

            try { canvas.setPointerCapture(e.pointerId); } catch (_) {}

            const pos = getPos(canvas, e);
            s.points.push(pos);

            const pressure = (e.pointerType === 'pen' && e.pressure > 0) ? e.pressure : 0.5;
            applyToolStyle(s, pressure);

            s.ctx.beginPath();
            s.ctx.arc(pos.x, pos.y, s.ctx.lineWidth / 2, 0, Math.PI * 2);
            s.ctx.fill();
        });

        canvas.addEventListener('pointermove', (e) => {
            moveEraserCursor(e);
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
                applyToolStyle(s, pressure);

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

        const stopDrawing = (e) => {
            if (e.pointerType === 'touch' || e.type === 'pointercancel') {
                hideEraserCursor();
            }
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

            s.ctx.globalCompositeOperation = 'source-over';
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
        if (s.eraserCursor) s.eraserCursor.style.display = 'none';
        container.classList.remove('is-open');
        if (toggleBtn) toggleBtn.classList.remove('hidden');
    }

    function clear(mode) {
        const s = state[mode];
        if (!s || !s.canvas || !s.ctx) return;
        saveHistory(mode);
        s.ctx.save();
        s.ctx.setTransform(1, 0, 0, 1, 0, 0);
        s.ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
        s.ctx.restore();
    }

    function reset(mode) {
        const s = state[mode];
        if (s) s.history = [];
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
        undo,
    };
})();
