import React, { useState, useRef, useEffect, useCallback } from 'react';
import { X, ZoomIn, ZoomOut, Maximize, Download, Copy, Check, Loader2, RotateCw, Move } from 'lucide-react';

function useViewport() {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    function onR() { setVp({ w: window.innerWidth, h: window.innerHeight }); }
    window.addEventListener('resize', onR);
    return () => window.removeEventListener('resize', onR);
  }, []);
  return vp;
}

export default function FullscreenPreview({
  item, opts, onOptsChange, onRetrace, busy,
  onDownloadSvg, onDownloadPng, onCopySvg, copied, onClose,
}) {
  const vp = useViewport();
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [view, setView] = useState('vector');
  const [drag, setDrag] = useState(null);
  const stageRef = useRef(null);
  const firstRun = useRef(true);

  // Live optimize: debounce settings change → re-trace
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    const t = setTimeout(() => onRetrace(opts), 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(opts)]);

  // Wheel zoom (non-passive)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    function onWheel(e) {
      e.preventDefault();
      setScale((s) => Math.max(0.2, Math.min(10, Math.round(s * (e.deltaY < 0 ? 1.12 : 0.89) * 100) / 100)));
    }
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Fit: base box from image aspect, capped to viewport
  const aspect = (item.width || 4) / (item.height || 3);
  const panelW = vp.w >= 1024 ? 320 : 0;
  const availW = Math.max(280, vp.w - panelW - 48);
  const availH = Math.max(280, vp.h - 56 - 48);
  let baseW = availW, baseH = baseW / aspect;
  if (baseH > availH) { baseH = availH; baseW = baseH * aspect; }
  baseW = Math.round(baseW); baseH = Math.round(baseH);

  function startDrag(e) {
    const p = e.touches ? e.touches[0] : e;
    setDrag({ x: p.clientX - offset.x, y: p.clientY - offset.y });
  }
  function moveDrag(e) {
    if (!drag) return;
    const p = e.touches ? e.touches[0] : e;
    setOffset({ x: p.clientX - drag.x, y: p.clientY - drag.y });
  }
  function resetView() { setScale(1); setOffset({ x: 0, y: 0 }); }
  function zoom(f) { setScale((s) => Math.max(0.2, Math.min(10, Math.round(s * f * 100) / 100))); }

  const seg = (label, active, onClick) => (
    <button key={label} type="button" onClick={onClick} className={`flex-1 px-2 py-2 rounded-lg text-xs font-bold transition-colors ${active ? 'bg-green-600 text-white shadow-sm' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}`}>{label}</button>
  );

  const baseSrc = view === 'segments' && item.segPreview ? item.segPreview : item.url;

  return (
    <div className="fixed inset-0 z-[80] bg-[#0b0f0e]/95 backdrop-blur flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 md:px-4 py-2.5 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 shrink-0">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-extrabold truncate">{item.name}</p>
          <p className="text-[10px] text-gray-400 font-semibold">
            {item.width}×{item.height}
            {item.pathCount != null ? ` · ${item.pathCount.toLocaleString()} paths` : ''}
            {item.sizeKB != null ? ` · ${item.sizeKB} KB` : ''}
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-1 mr-1">
          <button type="button" onClick={() => zoom(0.8)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500" aria-label="Zoom out"><ZoomOut size={15} /></button>
          <button type="button" onClick={() => setScale(1)} className="px-2 py-1 rounded-lg text-xs font-extrabold hover:bg-gray-100 dark:hover:bg-gray-800 min-w-[56px]">{Math.round(scale * 100)}%</button>
          <button type="button" onClick={() => zoom(1.25)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500" aria-label="Zoom in"><ZoomIn size={15} /></button>
          <button type="button" onClick={resetView} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500" aria-label="Reset view"><Maximize size={15} /></button>
        </div>
        <button type="button" onClick={onClose} className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700" aria-label="Close"><X size={16} /></button>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Canvas */}
        <div
          ref={stageRef}
          className="flex-1 relative overflow-hidden select-none"
          style={{ touchAction: 'none', cursor: drag ? 'grabbing' : 'grab' }}
          onMouseDown={startDrag}
          onMouseMove={moveDrag}
          onMouseUp={() => setDrag(null)}
          onMouseLeave={() => setDrag(null)}
          onTouchStart={startDrag}
          onTouchMove={moveDrag}
          onTouchEnd={() => setDrag(null)}
          onDoubleClick={() => (scale === 1 ? setScale(2.5) : resetView())}
        >
          {/* checkerboard */}
          <div className="absolute inset-0 bg-[repeating-conic-gradient(#d1d5db_0%_25%,#f9fafb_0%_50%)] bg-[size:24px_24px] dark:bg-[repeating-conic-gradient(#1f2937_0%_25%,#030712_0%_50%)]" />
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div style={{ width: baseW, height: baseH, transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`, transition: drag ? 'none' : 'transform 0.12s ease-out' }} className="shrink-0 shadow-2xl rounded-sm overflow-hidden bg-white">
              {view === 'vector' && item.svg ? (
                <div className="[&>svg]:block [&>svg]:w-full [&>svg]:h-full" style={{ width: baseW, height: baseH }} dangerouslySetInnerHTML={{ __html: item.svg }} />
              ) : (
                <img src={baseSrc} alt="" style={{ width: baseW, height: baseH }} className="object-fill block" draggable={false} />
              )}
            </div>
          </div>

          {/* View tabs */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1 p-1.5 rounded-2xl bg-white/95 dark:bg-gray-900/95 shadow-xl border border-gray-200 dark:border-gray-700">
            {[['vector', 'Vector'], ['original', 'Pixels'], ...(item.segPreview ? [['segments', 'Segments']] : [])].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setView(v)} className={`px-4 py-1.5 rounded-xl text-xs font-extrabold transition-colors ${view === v ? 'bg-green-600 text-white shadow' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'}`}>{l}</button>
            ))}
          </div>

          {/* Mobile zoom */}
          <div className="sm:hidden absolute bottom-4 right-3 flex flex-col gap-1.5">
            <button type="button" onClick={() => zoom(1.3)} className="w-10 h-10 rounded-full bg-white dark:bg-gray-900 shadow-lg border border-gray-200 dark:border-gray-700 flex items-center justify-center"><ZoomIn size={16} /></button>
            <button type="button" onClick={() => zoom(0.77)} className="w-10 h-10 rounded-full bg-white dark:bg-gray-900 shadow-lg border border-gray-200 dark:border-gray-700 flex items-center justify-center"><ZoomOut size={16} /></button>
          </div>

          {busy && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-full bg-black/75 text-white text-xs font-bold shadow-xl">
              <Loader2 size={13} className="animate-spin" /> Optimizing...
            </div>
          )}
          <div className="absolute top-4 right-4 hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 text-white text-[10px] font-semibold">
            <Move size={11} /> Drag to pan · Scroll to zoom · Double-click to fit
          </div>
        </div>

        {/* Optimize panel */}
        <div className="w-full lg:w-80 shrink-0 bg-white dark:bg-gray-900 border-t lg:border-t-0 lg:border-l border-gray-200 dark:border-gray-700 overflow-y-auto max-h-[44vh] lg:max-h-none">
          <div className="p-4 space-y-4">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-gray-400 mb-2">Trace mode</p>
              <div className="flex gap-1.5">
                {seg('Full Color', opts.mode !== 'bw', () => onOptsChange({ ...opts, mode: 'color' }))}
                {seg('B&W', opts.mode === 'bw', () => onOptsChange({ ...opts, mode: 'bw' }))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-gray-400 mb-2">Image type</p>
              <div className="grid grid-cols-4 gap-1.5">
                {[['auto', 'Auto'], ['photo', 'Photo'], ['artwork', 'Art'], ['sharp', 'Sharp']].map(([v, l]) => seg(l, (opts.imageType || 'auto') === v, () => onOptsChange({ ...opts, imageType: v })))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-gray-400 mb-2">Detail level</p>
              <div className="flex gap-1.5">
                {[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([v, l]) => seg(l, (opts.detail || 'medium') === v, () => onOptsChange({ ...opts, detail: v })))}
              </div>
            </div>
            {opts.mode !== 'bw' && (
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-gray-400 mb-2">Colors · {opts.colorCount}</p>
                <input type="range" min={2} max={64} value={opts.colorCount} onChange={(e) => onOptsChange({ ...opts, colorCount: Number(e.target.value) })} />
              </div>
            )}
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-gray-400 mb-2">Denoise</p>
              <div className="flex gap-1.5">{[0, 1, 2].map((v) => seg(['Off', 'Soft', 'Strong'][v], (opts.denoise || 0) === v, () => onOptsChange({ ...opts, denoise: v })))}</div>
            </div>
            <button type="button" onClick={() => onOptsChange({ ...opts, removeBackground: !opts.removeBackground })} className={`w-full px-3 py-2.5 rounded-xl text-xs font-extrabold transition-colors ${opts.removeBackground ? 'bg-green-600 text-white shadow' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}`}>
              Background Remove {opts.removeBackground ? 'ON' : 'OFF'}
            </button>
            <button type="button" onClick={() => onRetrace(opts)} disabled={busy} className="w-full px-3 py-2.5 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-extrabold disabled:opacity-50 flex items-center justify-center gap-1.5">
              <RotateCw size={13} className={busy ? 'animate-spin' : ''} /> Re-trace now
            </button>
            <div className="grid grid-cols-3 gap-1.5">
              <button type="button" onClick={() => onDownloadSvg(item)} className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-extrabold transition-colors"><Download size={12} /> SVG</button>
              <button type="button" onClick={() => onDownloadPng(item)} className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-extrabold transition-colors"><Download size={12} /> PNG</button>
              <button type="button" onClick={() => onCopySvg(item)} className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl border-2 border-gray-200 dark:border-gray-700 text-xs font-extrabold transition-colors">{copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
