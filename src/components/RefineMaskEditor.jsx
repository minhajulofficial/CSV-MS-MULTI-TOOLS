import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X, Brush, Eraser, Undo2, Check, Loader2 } from 'lucide-react';

// Foreground/background touch-up brush for BG Remover cutouts.
// Restore paints original pixels back; Erase makes pixels transparent.
// Edits apply on the result canvas; Save re-exports a PNG blob.

const HISTORY_CAP = 20;

export default function RefineMaskEditor({ originalUrl, resultUrl, fileName, onSave, onClose }) {
  const canvasRef = useRef(null);
  const [mode, setMode] = useState('restore'); // restore | erase
  const [size, setSize] = useState(40);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  // BR-2: history lives in a ref, so paint strokes never re-render.
  // Mirror its length in state so Undo enables after a stroke.
  const [historyLen, setHistoryLen] = useState(0);
  // BR-3: surface load/save failures in the modal instead of vanishing.
  const [error, setError] = useState('');
  const drawing = useRef(false);
  const history = useRef([]);
  const origImg = useRef(null);
  const dims = useRef({ w: 0, h: 0 });

  const pushHistory = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    try {
      history.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
      if (history.current.length > HISTORY_CAP) history.current.shift();
      setHistoryLen(history.current.length);
    } catch { /* tainted canvas — ignore */ }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setBusy(true);
      const load = (src) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
      try {
        const [orig, res] = await Promise.all([load(originalUrl), load(resultUrl)]);
        if (cancelled) return;
        origImg.current = orig;
        const w = res.naturalWidth || res.width;
        const h = res.naturalHeight || res.height;
        dims.current = { w, h };
        const canvas = canvasRef.current;
        // BATCH 2: the canvas MUST exist here. It used to render only when
        // !busy, so on first mount (busy === true) this was always null and
        // `canvas.width = w` threw — every open showed the BR-3 error banner
        // even though both images had loaded fine. The canvas now stays
        // mounted (hidden while busy) and a missing canvas is a genuine
        // failure that falls through to the banner below.
        if (!canvas) throw new Error('Refine canvas is not mounted.');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(res, 0, 0, w, h);
        history.current = [];
        setHistoryLen(0);
        setError('');
      } catch {
        if (!cancelled) setError('Could not load the cutout images. Close this editor and try refining again.');
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
    // BATCH 2: onClose is not used inside this effect, so it must not be a
    // dep. ToolBgRemover passes an inline `() => setRefineId(null)` that
    // gets a new identity on every parent render; listing it here re-ran
    // this effect (reloading both images and wiping the brush history) on
    // any parent re-render while the editor was open.
  }, [originalUrl, resultUrl]);

  function canvasPos(e) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const cx = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    const cy = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
    return { x: (cx / rect.width) * canvas.width, y: (cy / rect.height) * canvas.height };
  }

  function paint(e) {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { x, y } = canvasPos(e);
    const r = Math.max(2, size / 2);
    if (mode === 'erase') {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const orig = origImg.current;
      if (!orig) return;
      const { w, h } = dims.current;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(orig, 0, 0, w, h);
      ctx.restore();
    }
  }

  function onDown(e) {
    if (busy) return;
    e.preventDefault();
    pushHistory();
    drawing.current = true;
    paint(e);
  }
  function onMove(e) {
    if (!drawing.current || busy) return;
    e.preventDefault();
    paint(e);
  }
  function onUp() { drawing.current = false; }

  function undo() {
    const canvas = canvasRef.current;
    if (!canvas || !history.current.length) return;
    const ctx = canvas.getContext('2d');
    ctx.putImageData(history.current.pop(), 0, 0);
    setHistoryLen(history.current.length);
  }

  async function save() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    setError('');
    try {
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode PNG.'))), 'image/png');
      });
      onSave(blob);
    } catch {
      setError('Could not save the refined cutout — the image failed to encode. Try again or close without saving.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-4xl max-h-[calc(100vh-2rem)] rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2">
          <Brush size={14} className="text-pink-500" />
          <p className="text-sm font-bold flex-1 truncate">Refine cutout — {fileName}</p>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-gray-800">
            <button type="button" onClick={() => setMode('restore')} className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${mode === 'restore' ? 'bg-white dark:bg-gray-700 shadow-sm text-green-600 dark:text-green-400' : 'text-gray-500'}`}>
              <Brush size={11} /> Restore
            </button>
            <button type="button" onClick={() => setMode('erase')} className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${mode === 'erase' ? 'bg-white dark:bg-gray-700 shadow-sm text-red-500' : 'text-gray-500'}`}>
              <Eraser size={11} /> Erase
            </button>
          </div>
          <div className="flex items-center gap-2 flex-1 min-w-[140px]">
            <span className="text-[10px] font-bold text-gray-400 uppercase">Size</span>
            <input type="range" min={4} max={160} value={size} onChange={(e) => setSize(Number(e.target.value))} className="flex-1" />
            <span className="text-[11px] font-bold w-8 text-right">{size}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-gray-400 uppercase">Zoom</span>
            <input type="range" min={50} max={300} value={Math.round(zoom * 100)} onChange={(e) => setZoom(Number(e.target.value) / 100)} className="w-24" />
          </div>
          <button type="button" onClick={undo} disabled={!historyLen} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed">
            <Undo2 size={11} /> Undo
          </button>
        </div>

        {error ? (
          <div className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/40 px-3 py-2.5 text-xs text-red-700 dark:text-red-300" role="alert">
            {error}
          </div>
        ) : null}

        {/* BATCH 2: the canvas wrapper stays mounted while loading (hidden,
            not unmounted) — the load effect above draws into this canvas
            while busy === true, so conditionally rendering it on !busy made
            every open fail with "Could not load the cutout images". The
            spinner is an overlay on top instead. */}
        <div className="relative flex-1 overflow-auto p-4 flex items-start justify-center bg-gray-50 dark:bg-gray-950/50 min-h-[200px]">
          <div
            className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 touch-none select-none"
            style={{
              width: `${Math.round(dims.current.w * zoom)}px`,
              maxWidth: 'none',
              visibility: busy ? 'hidden' : 'visible',
              backgroundImage: 'linear-gradient(45deg, #2222 25%, transparent 25%), linear-gradient(-45deg, #2222 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2222 75%), linear-gradient(-45deg, transparent 75%, #2222 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
            }}
          >
            <canvas
              ref={canvasRef}
              className="block w-full h-auto cursor-crosshair"
              onMouseDown={onDown}
              onMouseMove={onMove}
              onMouseUp={onUp}
              onMouseLeave={onUp}
              onTouchStart={onDown}
              onTouchMove={onMove}
              onTouchEnd={onUp}
            />
          </div>
          {busy ? (
            <p className="absolute inset-0 flex items-center justify-center text-xs text-gray-400 gap-1.5 pointer-events-none"><Loader2 size={13} className="animate-spin" /> Loading cutout…</p>
          ) : null}
        </div>

        <div className="px-4 py-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end gap-2">
          <p className="text-[10px] text-gray-400 mr-auto hidden sm:block">Restore paints original pixels back · Erase cuts them out</p>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300">Cancel</button>
          <button type="button" onClick={save} disabled={busy || saving || !!error} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-pink-500 hover:bg-pink-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold">
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save cutout
          </button>
        </div>
      </div>
    </div>
  );
}
