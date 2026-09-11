import React, { useState, useRef, useEffect } from 'react';
import { X, ZoomIn, ZoomOut, Maximize, Download, Copy, Check, Loader2, RotateCw } from 'lucide-react';

export default function FullscreenPreview({
  item, opts, onOptsChange, onRetrace, busy,
  onDownloadSvg, onDownloadPng, onCopySvg, copied, onClose,
}) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [view, setView] = useState('vector'); // vector | original | segments
  const [drag, setDrag] = useState(null);
  const firstRun = useRef(true);

  // Live optimize: debounce settings change → re-trace
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    const t = setTimeout(() => onRetrace(opts), 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(opts)]);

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
  function zoom(f) { setScale((s) => Math.max(0.25, Math.min(8, Math.round(s * f * 100) / 100))); }

  function segBtn(key, label, active, onClick) {
    return (
      <button key={key} type="button" onClick={onClick} className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${active ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>{label}</button>
    );
  }

  const baseSrc = view === 'segments' && item.segPreview ? item.segPreview : item.url;

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
        <p className="text-xs font-bold truncate flex-1">{item.name}</p>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => zoom(0.8)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Zoom out"><ZoomOut size={14} /></button>
          <button type="button" onClick={() => setScale(1)} className="px-2 py-1 rounded-lg text-[11px] font-bold hover:bg-gray-100 dark:hover:bg-gray-800 min-w-[52px]">{Math.round(scale * 100)}%</button>
          <button type="button" onClick={() => zoom(1.25)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Zoom in"><ZoomIn size={14} /></button>
          <button type="button" onClick={resetView} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Reset view"><Maximize size={14} /></button>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Close"><X size={16} /></button>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Canvas */}
        <div
          className="flex-1 relative overflow-hidden bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#fff_0%_50%)] bg-[size:22px_22px] dark:bg-[repeating-conic-gradient(#1f2937_0%_25%,#111827_0%_50%)] cursor-grab active:cursor-grabbing"
          onMouseDown={startDrag}
          onMouseMove={moveDrag}
          onMouseUp={() => setDrag(null)}
          onMouseLeave={() => setDrag(null)}
          onTouchStart={startDrag}
          onTouchMove={moveDrag}
          onTouchEnd={() => setDrag(null)}
          onDoubleClick={() => (scale === 1 ? setScale(2.5) : resetView())}
        >
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <div style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`, transition: drag ? 'none' : 'transform 0.15s' }} className="max-w-full max-h-full">
              {view === 'vector' && item.svg ? (
                <div className="[&>svg]:max-w-[80vw] [&>svg]:max-h-[70vh] [&>svg]:w-auto [&>svg]:h-auto bg-white shadow-2xl" dangerouslySetInnerHTML={{ __html: item.svg }} />
              ) : (
                <img src={baseSrc} alt="" className="max-w-[80vw] max-h-[70vh] object-contain bg-white shadow-2xl" draggable={false} />
              )}
            </div>
          </div>
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1 p-1 rounded-xl bg-white/90 dark:bg-gray-900/90 shadow-lg border border-gray-200 dark:border-gray-700">
            {[['vector', 'Vector'], ['original', 'Pixels'], ...(item.segPreview ? [['segments', 'Segments']] : [])].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setView(v)} className={`px-3 py-1 rounded-lg text-[11px] font-bold ${view === v ? 'bg-green-600 text-white' : 'text-gray-500'}`}>{l}</button>
            ))}
          </div>
          {busy && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 text-white text-[11px] font-bold">
              <Loader2 size={12} className="animate-spin" /> Optimizing...
            </div>
          )}
        </div>

        {/* Live optimize panel */}
        <div className="w-full lg:w-64 shrink-0 bg-white dark:bg-gray-900 border-t lg:border-t-0 lg:border-l border-gray-200 dark:border-gray-700 p-3 overflow-y-auto max-h-[42vh] lg:max-h-none">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-2">Live optimize</p>
          <div className="space-y-3">
            <div>
              <p className="text-[11px] font-bold text-gray-500 mb-1.5">Mode</p>
              <div className="flex gap-1">{segBtn('color', 'Full Color', opts.mode === 'color', () => onOptsChange({ ...opts, mode: 'color' }))}{segBtn('bw', 'B&W', opts.mode === 'bw', () => onOptsChange({ ...opts, mode: 'bw' }))}</div>
            </div>
            <div>
              <p className="text-[11px] font-bold text-gray-500 mb-1.5">Image type</p>
              <div className="flex gap-1">{[['auto', 'Auto'], ['photo', 'Photo'], ['artwork', 'Art'], ['sharp', 'Sharp']].map(([v, l]) => segBtn(v, l, opts.imageType === v, () => onOptsChange({ ...opts, imageType: v })))}</div>
            </div>
            <div>
              <p className="text-[11px] font-bold text-gray-500 mb-1.5">Detail</p>
              <div className="flex gap-1">{[['low', 'Low'], ['medium', 'Med'], ['high', 'High']].map(([v, l]) => segBtn(v, l, opts.detail === v, () => onOptsChange({ ...opts, detail: v })))}</div>
            </div>
            {opts.mode !== 'bw' && (
              <div>
                <p className="text-[11px] font-bold text-gray-500 mb-1.5">Colors · {opts.colorCount}</p>
                <input type="range" min={2} max={64} value={opts.colorCount} onChange={(e) => onOptsChange({ ...opts, colorCount: Number(e.target.value) })} />
              </div>
            )}
            <div>
              <p className="text-[11px] font-bold text-gray-500 mb-1.5">Denoise</p>
              <div className="flex gap-1">{[0, 1, 2].map((v) => segBtn(v, ['Off', 'Soft', 'Strong'][v], opts.denoise === v, () => onOptsChange({ ...opts, denoise: v })))}</div>
            </div>
            <button type="button" onClick={() => onOptsChange({ ...opts, removeBackground: !opts.removeBackground })} className={`w-full px-3 py-2 rounded-lg text-xs font-bold transition-colors ${opts.removeBackground ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
              BG Remove {opts.removeBackground ? 'ON' : 'OFF'}
            </button>
            <button type="button" onClick={() => onRetrace(opts)} disabled={busy} className="w-full px-3 py-2 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-1.5">
              <RotateCw size={12} className={busy ? 'animate-spin' : ''} /> Re-trace now
            </button>
            {(item.pathCount != null) && (
              <p className="text-[10px] font-bold text-gray-400 text-center">{item.pathCount.toLocaleString()} paths{item.sizeKB != null ? ` · ${item.sizeKB} KB` : ''}</p>
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button type="button" onClick={() => onDownloadSvg(item)} className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-green-600 text-white text-[11px] font-bold"><Download size={11} /> SVG</button>
              <button type="button" onClick={() => onDownloadPng(item)} className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-[11px] font-bold"><Download size={11} /> PNG</button>
              <button type="button" onClick={() => onCopySvg(item)} className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-[11px] font-bold">{copied ? <Check size={11} /> : <Copy size={11} />} {copied ? 'Copied' : 'Copy'}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
