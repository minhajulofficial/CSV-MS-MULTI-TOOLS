// Vectorizer Pro — raster to clean, smooth, layered vector (SVG / EPS),
// single or batch, all in the browser (Web Worker). Modes: full colour,
// gradient (fitted linear + radial fills), one colour, silhouette.
// Engine: src/tools/vectorizer/vectorizeEngine.js.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Shapes, Upload, Download, Trash2, Layers, SlidersHorizontal, Palette, Loader2, Check, X, Sparkles,
  Eye, ZoomIn, ZoomOut, FileArchive, RefreshCw, Blend, Contrast,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner from '../components/ToolGateBanner';
import { svgToEps } from '../services/magicLayerSvg';
import { downloadBlob, ensureMinPixels } from '../tools/stock/utils';
import { paintSvg } from '../tools/stock/stockPalettes';

const TOOL_KEY = 'vectorizerPro';
const ACCEPT = 'image/png,image/jpeg,image/webp,image/bmp,image/gif';
const MAX_FILES = 50;

const MODES = [
  { id: 'color', label: 'Full color', desc: 'Flat colour shapes', Icon: Palette },
  { id: 'gradient', label: 'Gradient', desc: 'Smooth fitted gradients', Icon: Blend },
  { id: 'onecolor', label: 'One color', desc: 'Single ink, stencil', Icon: Contrast },
  { id: 'silhouette', label: 'Silhouette', desc: 'Solid subject shape', Icon: Shapes },
];
const DEFAULTS = {
  mode: 'color', colors: 'auto', detail: 'medium', smoothness: 50, corners: 'auto', align: true,
  removeBackground: false, color: '#111111', invert: false, threshold: 0, fillHoles: true, quality: 'hq',
};
const SETTINGS_KEY = 'csvtree-vectorizer-v1';

const Chip = ({ on, children, ...p }) => (
  <button type="button" {...p} className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${on ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'border-gray-200 dark:border-gray-700 hover:border-violet-400'}`}>{children}</button>
);
const Panel = ({ icon: I, title, children, right }) => (
  <section className="border-b border-gray-100 dark:border-gray-800 px-4 py-3">
    <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500"><I size={12} /> {title}<span className="ml-auto normal-case tracking-normal font-semibold">{right}</span></div>
    {children}
  </section>
);
const Toggle = ({ on, onChange, label, hint }) => (
  <label className="flex items-center gap-2 text-xs cursor-pointer select-none" title={hint}>
    <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="accent-violet-600" /> {label}
  </label>
);

// Work size: the engine runs on a resampled copy. Small images are
// upscaled (smoother curves), large ones capped (speed).
function workSize(w, h, quality) {
  const long = Math.max(w, h);
  const [lo, hi] = quality === 'hq' ? [1800, 2400] : [1100, 1500];
  const target = Math.min(hi, Math.max(lo, long));
  const k = target / long;
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

const baseName = (n) => n.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'vector';
const outlineSvg = (svg) => svg
  .replace(/<defs>[\s\S]*?<\/defs>/, '')
  .replace(/<rect id="layer-[^"]*"[^>]*\/>/g, '')
  .replace(/fill="[^"]*"/g, 'fill="none" stroke="#7C3AED" stroke-width="1" vector-effect="non-scaling-stroke"')
  .replace('<g id="Vector">', '<rect width="100%" height="100%" fill="#ffffff"/><g id="Vector">');

export default function ToolVectorizerPro() {
  const toast = useToast();
  const gate = useToolGate(TOOL_KEY);
  const [items, setItems] = useState([]);
  const [selId, setSelId] = useState(null);
  const [opts, setOpts] = useState(() => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return DEFAULTS; } });
  const [view, setView] = useState('split');
  const [split, setSplit] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [zipBusy, setZipBusy] = useState('');
  const [zipEps, setZipEps] = useState(true);
  const [zipPng, setZipPng] = useState(false);
  const [drag, setDrag] = useState(false);
  const workerRef = useRef(null);
  const busyRef = useRef(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const fileInput = useRef(null);

  const sel = items.find((it) => it.id === selId) || items[0] || null;
  const set = (patch) => setOpts((o) => { const n = { ...o, ...patch }; try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(n)); } catch { /* storage off */ } return n; });
  const patchItem = useCallback((id, patch) => setItems((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it))), []);
  const engineOpts = useMemo(() => ({
    mode: opts.mode, colors: opts.colors, detail: opts.detail, smoothness: opts.smoothness / 100, corners: opts.corners,
    align: opts.align, removeBackground: opts.removeBackground, color: opts.color, invert: opts.invert,
    threshold: Number(opts.threshold) || 0, fillHoles: opts.fillHoles,
  }), [opts]);
  const optsKey = JSON.stringify(engineOpts) + opts.quality;

  useEffect(() => () => {
    if (workerRef.current) workerRef.current.terminate();
    itemsRef.current.forEach((it) => URL.revokeObjectURL(it.url));
  }, []);

  const getWorker = useCallback(() => {
    if (!workerRef.current) workerRef.current = new Worker(new URL('../tools/vectorizer/vectorizer.worker.js', import.meta.url));
    return workerRef.current;
  }, []);

  // Run one item through the worker.
  const runItem = useCallback(async (it, eo, quality, key) => {
    const bmp = await createImageBitmap(it.file);
    const [w, h] = workSize(bmp.width, bmp.height, quality);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const outW = bmp.width, outH = bmp.height;
    bmp.close && bmp.close();
    return new Promise((resolve, reject) => {
      const wk = getWorker();
      const onMsg = (e) => {
        const m = e.data;
        if (!m || m.id !== it.id) return;
        if (m.type === 'progress') patchItem(it.id, { progress: m.p, label: m.label });
        else {
          wk.removeEventListener('message', onMsg);
          if (m.type === 'done') resolve({ svg: m.svg, stats: m.stats, palette: m.palette, ms: m.ms, key });
          else reject(new Error(m.message));
        }
      };
      wk.addEventListener('message', onMsg);
      wk.postMessage({ id: it.id, width: w, height: h, buffer: img.data.buffer, opts: { ...eo, outWidth: outW, outHeight: outH } }, [img.data.buffer]);
    });
  }, [getWorker, patchItem]);

  // Queue pump: one at a time, selected item first.
  const pump = useCallback(async () => {
    if (busyRef.current) return;
    const list = itemsRef.current;
    const pending = list.filter((it) => it.status === 'queued');
    if (!pending.length) return;
    const pre = gate.preflight();
    if (!pre.allowed) return;
    const it = pending.find((p) => p.id === selId) || pending[0];
    busyRef.current = true;
    const key = it.wantKey;
    patchItem(it.id, { status: 'working', progress: 0, label: 'Starting' });
    try {
      const res = await runItem(it, it.wantOpts, it.wantQuality, key);
      const cur = itemsRef.current.find((x) => x.id === it.id);
      // Settings changed while it ran → run again with the new ones.
      patchItem(it.id, { ...res, status: cur && cur.wantKey !== key ? 'queued' : 'done', doneKey: key, progress: 1 });
      try { await gate.charge({ file: it.name }); } catch { /* charge best-effort */ }
    } catch (err) {
      patchItem(it.id, { status: 'error', error: err.message || 'Failed' });
    } finally {
      busyRef.current = false;
      setTimeout(() => pumpRef.current && pumpRef.current(), 0);
    }
  }, [gate, runItem, selId, patchItem]);
  const pumpRef = useRef(pump);
  pumpRef.current = pump;
  useEffect(() => { pump(); }, [items, pump]);

  // Settings change → re-run the selected item (debounced). Others are
  // re-run with "Apply to all".
  useEffect(() => {
    if (!sel || sel.wantKey === optsKey) return undefined;
    const t = setTimeout(() => patchItem(sel.id, { status: sel.status === 'working' ? 'working' : 'queued', wantOpts: engineOpts, wantQuality: opts.quality, wantKey: optsKey }), 350);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optsKey, sel && sel.id]);

  const applyAll = () => setItems((list) => list.map((it) => (it.doneKey === optsKey && it.status === 'done' ? it : { ...it, status: it.status === 'working' ? 'working' : 'queued', wantOpts: engineOpts, wantQuality: opts.quality, wantKey: optsKey })));

  const addFiles = (files) => {
    const arr = [...files].filter((f) => /^image\//.test(f.type));
    if (!arr.length) { toast?.error?.('Drop JPG, PNG, WebP, BMP or GIF images'); return; }
    const room = MAX_FILES - itemsRef.current.length;
    if (room <= 0) { toast?.error?.(`Up to ${MAX_FILES} images at a time`); return; }
    const add = arr.slice(0, room).map((f, i) => ({
      id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`, name: f.name, file: f, url: URL.createObjectURL(f),
      status: 'queued', wantOpts: engineOpts, wantQuality: opts.quality, wantKey: optsKey,
    }));
    setItems((list) => [...list, ...add]);
    if (!selId) setSelId(add[0].id);
  };
  const removeItem = (id) => setItems((list) => { const it = list.find((x) => x.id === id); if (it) URL.revokeObjectURL(it.url); return list.filter((x) => x.id !== id); });

  // Paste support.
  useEffect(() => {
    const onPaste = (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) addFiles(fs); };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const exportOne = async (it, fmt) => {
    if (!it?.svg) return;
    const name = baseName(it.name);
    if (fmt === 'svg') downloadBlob(new Blob([it.svg], { type: 'image/svg+xml;charset=utf-8' }), `${name}.svg`);
    else if (fmt === 'eps') downloadBlob(new Blob([await svgToEps(it.svg, name)], { type: 'application/postscript' }), `${name}.eps`);
    else {
      const blob = await rasterize(it, fmt);
      if (blob) downloadBlob(blob, `${name}.${fmt}`);
    }
  };
  const rasterize = async (it, fmt) => {
    const m = it.svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    const [W, H] = ensureMinPixels(Math.round(Number(m[1])), Math.round(Number(m[2])), 4000000, 8000);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    if (fmt === 'jpg') { const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); }
    await paintSvg(cv, it.svg, W, H);
    return new Promise((r) => cv.toBlob(r, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.95));
  };
  const exportZip = async () => {
    const done = items.filter((it) => it.svg);
    if (!done.length || zipBusy) return;
    const zip = new JSZip();
    for (let i = 0; i < done.length; i++) {
      const it = done[i], name = baseName(it.name);
      setZipBusy(`${i + 1}/${done.length}`);
      zip.file(`svg/${name}.svg`, it.svg);
      try { if (zipEps) zip.file(`eps/${name}.eps`, await svgToEps(it.svg, name)); } catch { /* skip */ }
      try { if (zipPng) { const b = await rasterize(it, 'png'); if (b) zip.file(`png/${name}.png`, b); } } catch { /* skip */ }
    }
    downloadBlob(await zip.generateAsync({ type: 'blob' }), `vectors_${Date.now()}.zip`);
    setZipBusy('');
  };

  const svgUrl = useMemo(() => (sel?.svg ? URL.createObjectURL(new Blob([view === 'outline' ? outlineSvg(sel.svg) : sel.svg], { type: 'image/svg+xml' })) : null), [sel?.svg, view]);
  useEffect(() => () => { if (svgUrl) URL.revokeObjectURL(svgUrl); }, [svgUrl]);

  const doneCount = items.filter((it) => it.status === 'done').length;
  const working = items.some((it) => it.status === 'working' || it.status === 'queued');
  const mono = opts.mode === 'onecolor' || opts.mode === 'silhouette';

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo(TOOL_KEY) || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1500px] mx-auto px-3 py-4">
          <header className="flex flex-wrap items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white flex items-center justify-center shadow-lg shadow-violet-500/30"><Shapes size={20} /></div>
            <div className="min-w-0">
              <h1 className="text-xl md:text-2xl font-extrabold tracking-tight">Vectorizer <span className="text-violet-600">Pro</span></h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">Image → smooth, layered vector · full color, gradient, one color, silhouette · sharp corners, aligned lines, fitted gradients · single or batch · SVG / EPS / PNG</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-bold text-white shadow"><Upload size={14} /> Add images</button>
              <input ref={fileInput} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { addFiles(e.target.files || []); e.target.value = ''; }} />
            </div>
          </header>
          <ToolGateBanner gate={gate} toolLabel="Vectorizer Pro" onSignIn={() => { window.location.href = '/login'; }} />

          <div className="grid gap-3 lg:grid-cols-[230px_minmax(0,1fr)_300px]">
            {/* Queue */}
            <aside className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 lg:sticky lg:top-[64px] lg:max-h-[calc(100vh-80px)] flex flex-col overflow-hidden">
              <div className="px-3 py-2.5 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                <Layers size={12} /> Images <span className="ml-auto normal-case tracking-normal">{doneCount}/{items.length}</span>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {items.map((it) => (
                  <div key={it.id} role="button" tabIndex={0} onClick={() => setSelId(it.id)} onKeyDown={(e) => { if (e.key === 'Enter') setSelId(it.id); }}
                    className={`group flex items-center gap-2 p-1.5 rounded-xl border cursor-pointer transition-colors ${sel && sel.id === it.id ? 'border-violet-500 bg-violet-50 dark:bg-violet-500/10' : 'border-transparent hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
                    <img src={it.url} alt="" className="w-11 h-11 rounded-lg object-cover bg-gray-100 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold truncate">{it.name}</p>
                      <p className="text-[10px] text-gray-500 truncate">
                        {it.status === 'done' && <span className="text-emerald-600 inline-flex items-center gap-0.5"><Check size={10} /> {it.stats?.layers} layers · {it.stats?.nodes} nodes</span>}
                        {it.status === 'working' && <span className="text-violet-600">{Math.round((it.progress || 0) * 100)}% · {it.label}</span>}
                        {it.status === 'queued' && 'Waiting…'}
                        {it.status === 'error' && <span className="text-red-500">{it.error}</span>}
                      </p>
                      {it.status === 'working' && <div className="mt-1 h-1 rounded bg-gray-100 dark:bg-gray-800 overflow-hidden"><div className="h-full bg-violet-500 transition-all" style={{ width: `${Math.round((it.progress || 0) * 100)}%` }} /></div>}
                    </div>
                    <button type="button" onClick={(e) => { e.stopPropagation(); removeItem(it.id); }} className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500" aria-label="Remove"><X size={12} /></button>
                  </div>
                ))}
                {!items.length && <p className="text-[11px] text-gray-400 text-center py-6">No images yet</p>}
              </div>
              {items.length > 0 && (
                <div className="p-2 border-t border-gray-100 dark:border-gray-800 space-y-1.5">
                  <button type="button" onClick={applyAll} className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-violet-300 dark:border-violet-700 py-1.5 text-[11px] font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-500/10"><RefreshCw size={12} /> Apply settings to all</button>
                  <button type="button" onClick={() => { items.forEach((it) => URL.revokeObjectURL(it.url)); setItems([]); setSelId(null); }} className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold text-gray-500 hover:text-red-500"><Trash2 size={12} /> Clear all</button>
                </div>
              )}
            </aside>

            {/* Preview */}
            <section className="min-w-0">
              {!items.length ? (
                <div
                  onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files || []); }}
                  onClick={() => fileInput.current?.click()}
                  role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') fileInput.current?.click(); }}
                  className={`h-[460px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${drag ? 'border-violet-500 bg-violet-50 dark:bg-violet-500/10' : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-violet-400'}`}
                >
                  <div className="w-14 h-14 rounded-2xl bg-violet-100 dark:bg-violet-500/15 text-violet-600 flex items-center justify-center"><Upload size={24} /></div>
                  <p className="mt-3 text-sm font-bold">Drop images, paste, or click to upload</p>
                  <p className="mt-1 text-xs text-gray-500">JPG · PNG · WebP · BMP · GIF — up to {MAX_FILES} at once, processed in your browser</p>
                  <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-left max-w-xl">
                    {MODES.map(({ id, label, desc, Icon }) => (
                      <div key={id} className="rounded-xl border border-gray-200 dark:border-gray-800 p-2.5"><Icon size={14} className="text-violet-600" /><p className="mt-1 text-[11px] font-bold">{label}</p><p className="text-[10px] text-gray-500">{desc}</p></div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden"
                  onDragOver={(e) => { e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files || []); }}>
                  <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-gray-100 dark:border-gray-800">
                    {[['split', 'Compare'], ['vector', 'Vector'], ['original', 'Original'], ['outline', 'Outline']].map(([id, l]) => <Chip key={id} on={view === id} onClick={() => setView(id)}>{l}</Chip>)}
                    <span className="mx-1 h-4 w-px bg-gray-200 dark:bg-gray-700" />
                    <button type="button" onClick={() => setZoom((z) => Math.max(1, z / 2))} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Zoom out"><ZoomOut size={14} /></button>
                    <span className="text-[11px] font-bold tabular-nums w-9 text-center">{zoom}×</span>
                    <button type="button" onClick={() => setZoom((z) => Math.min(8, z * 2))} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Zoom in"><ZoomIn size={14} /></button>
                    {sel?.stats && <span className="ml-auto text-[10px] text-gray-500 tabular-nums">{sel.stats.layers} layers · {sel.stats.nodes} nodes{sel.stats.gradients ? ` · ${sel.stats.gradients} gradients` : ''} · {Math.max(1, Math.round(sel.stats.bytes / 1024))} KB · {(sel.ms / 1000).toFixed(1)}s</span>}
                  </div>
                  <div className="relative h-[min(70vh,640px)] overflow-auto bg-[conic-gradient(#f3f4f6_25%,#fff_0_50%,#f3f4f6_0_75%,#fff_0)] dark:bg-[conic-gradient(#111827_25%,#0b1220_0_50%,#111827_0_75%,#0b1220_0)] [background-size:18px_18px]">
                    {sel && (
                      <div className="relative mx-auto" style={{ width: `${zoom * 100}%`, minHeight: '100%' }}>
                        <div className="relative w-full" style={{ aspectRatio: sel.svg ? undefined : 'auto' }}>
                          {(view === 'original' || view === 'split' || !svgUrl) && <img src={sel.url} alt="Original" className="block w-full h-auto select-none" draggable={false} />}
                          {svgUrl && view !== 'original' && (
                            <img src={svgUrl} alt="Vector" draggable={false}
                              className={`block w-full h-auto select-none ${view === 'split' ? 'absolute inset-0' : ''}`}
                              style={view === 'split' ? { clipPath: `inset(0 0 0 ${split}%)` } : undefined} />
                          )}
                          {view === 'split' && svgUrl && (
                            <>
                              <div className="absolute top-0 bottom-0 w-0.5 bg-violet-600 shadow pointer-events-none" style={{ left: `${split}%` }} />
                              <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} aria-label="Compare" className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize" />
                              <span className="absolute top-2 left-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/60 text-white pointer-events-none">Original</span>
                              <span className="absolute top-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-600 text-white pointer-events-none">Vector</span>
                            </>
                          )}
                        </div>
                        {sel.status === 'working' && (
                          <div className="absolute inset-0 flex items-center justify-center bg-white/40 dark:bg-black/30 backdrop-blur-[1px]">
                            <div className="rounded-xl bg-white dark:bg-gray-900 shadow-lg px-4 py-3 flex items-center gap-2 text-xs font-semibold"><Loader2 size={14} className="animate-spin text-violet-600" /> {sel.label || 'Working'} · {Math.round((sel.progress || 0) * 100)}%</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {sel?.palette?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-t border-gray-100 dark:border-gray-800">
                      <Palette size={12} className="text-gray-400 mr-1" />
                      {sel.palette.map((c, i) => <span key={`${c}${i}`} title={c} className="w-5 h-5 rounded-md border border-black/10" style={{ background: c }} />)}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Settings */}
            <aside className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 lg:sticky lg:top-[64px] lg:max-h-[calc(100vh-80px)] overflow-y-auto">
              <Panel icon={Sparkles} title="Mode">
                <div className="grid grid-cols-2 gap-1.5">
                  {MODES.map(({ id, label, Icon }) => (
                    <button key={id} type="button" onClick={() => set({ mode: id })} className={`flex items-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-bold transition-colors ${opts.mode === id ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'border-gray-200 dark:border-gray-700 hover:border-violet-400'}`}>
                      <Icon size={13} /> {label}
                    </button>
                  ))}
                </div>
              </Panel>

              {!mono && (
                <Panel icon={Palette} title="Colors" right={opts.colors === 'auto' ? 'Auto' : opts.colors}>
                  <div className="flex items-center gap-2">
                    <Chip on={opts.colors === 'auto'} onClick={() => set({ colors: 'auto' })}>Auto</Chip>
                    <input type="range" min={2} max={32} value={opts.colors === 'auto' ? 12 : opts.colors} onChange={(e) => set({ colors: Number(e.target.value) })} className="flex-1 accent-violet-600" aria-label="Number of colors" />
                  </div>
                  <div className="mt-2"><Toggle on={opts.removeBackground} onChange={(v) => set({ removeBackground: v })} label="Remove background (transparent)" /></div>
                </Panel>
              )}

              {mono && (
                <Panel icon={Contrast} title={opts.mode === 'silhouette' ? 'Silhouette' : 'One color'}>
                  <div className="flex items-center gap-2">
                    <input type="color" value={opts.color} onChange={(e) => set({ color: e.target.value })} className="w-9 h-8 rounded-lg border border-gray-200 dark:border-gray-700 bg-transparent" aria-label="Fill color" />
                    {['#111111', '#FFFFFF', '#E11D48', '#2563EB', '#059669'].map((c) => <button key={c} type="button" onClick={() => set({ color: c })} className={`w-6 h-6 rounded-md border ${opts.color.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-violet-500' : 'border-gray-300'}`} style={{ background: c }} aria-label={c} />)}
                  </div>
                  <label className="mt-2 block text-[11px] text-gray-500">{opts.mode === 'silhouette' ? 'Background tolerance' : 'Threshold'} <span className="float-right tabular-nums">{opts.threshold > 0 ? '+' : ''}{opts.threshold}</span>
                    <input type="range" min={-30} max={30} value={opts.threshold} onChange={(e) => set({ threshold: Number(e.target.value) })} className="w-full accent-violet-600" />
                  </label>
                  <div className="mt-1 space-y-1.5">
                    {opts.mode === 'onecolor' && <Toggle on={opts.invert} onChange={(v) => set({ invert: v })} label="Invert (trace the light parts)" />}
                    {opts.mode === 'silhouette' && <Toggle on={opts.fillHoles} onChange={(v) => set({ fillHoles: v })} label="Fill holes inside the shape" />}
                  </div>
                </Panel>
              )}

              <Panel icon={SlidersHorizontal} title="Shape quality">
                <p className="text-[11px] text-gray-500 mb-1">Detail</p>
                <div className="grid grid-cols-3 gap-1">{['low', 'medium', 'high'].map((d) => <Chip key={d} on={opts.detail === d} onClick={() => set({ detail: d })}>{d[0].toUpperCase() + d.slice(1)}</Chip>)}</div>
                <label className="mt-2.5 block text-[11px] text-gray-500">Smoothness <span className="float-right tabular-nums">{opts.smoothness}</span>
                  <input type="range" min={0} max={100} value={opts.smoothness} onChange={(e) => set({ smoothness: Number(e.target.value) })} className="w-full accent-violet-600" />
                </label>
                <p className="mt-1.5 text-[11px] text-gray-500 mb-1">Corners</p>
                <div className="grid grid-cols-3 gap-1">{[['sharp', 'Sharp'], ['auto', 'Auto'], ['round', 'Round']].map(([id, l]) => <Chip key={id} on={opts.corners === id} onClick={() => set({ corners: id })}>{l}</Chip>)}</div>
                <div className="mt-2.5"><Toggle on={opts.align} onChange={(v) => set({ align: v })} label="Align straight lines to horizontal / vertical" /></div>
                <p className="mt-2.5 text-[11px] text-gray-500 mb-1">Quality</p>
                <div className="grid grid-cols-2 gap-1">{[['standard', 'Standard'], ['hq', 'HQ (slower)']].map(([id, l]) => <Chip key={id} on={opts.quality === id} onClick={() => set({ quality: id })}>{l}</Chip>)}</div>
              </Panel>

              <Panel icon={Download} title="Export" right={sel?.svg ? baseName(sel.name) : ''}>
                <div className="grid grid-cols-4 gap-1">
                  {['svg', 'eps', 'png', 'jpg'].map((f) => (
                    <button key={f} type="button" disabled={!sel?.svg} onClick={() => exportOne(sel, f).catch(() => toast?.error?.('Export failed'))} className="rounded-lg bg-gray-900 dark:bg-white dark:text-gray-900 text-white py-2 text-[11px] font-bold uppercase disabled:opacity-30">{f}</button>
                  ))}
                </div>
                <p className="mt-1.5 text-[10px] text-gray-400">PNG/JPG export at 4MP or more.</p>
                <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 space-y-1.5">
                  <p className="text-[11px] font-bold flex items-center gap-1"><FileArchive size={12} /> Batch ZIP ({items.filter((it) => it.svg).length} ready)</p>
                  <div className="flex flex-wrap gap-3"><Toggle on label="SVG" onChange={() => {}} /><Toggle on={zipEps} onChange={setZipEps} label="EPS" /><Toggle on={zipPng} onChange={setZipPng} label="PNG" /></div>
                  <button type="button" disabled={!items.some((it) => it.svg) || !!zipBusy} onClick={exportZip} className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 py-2 text-[11px] font-bold text-white disabled:opacity-40">
                    {zipBusy ? <><Loader2 size={12} className="animate-spin" /> Packing {zipBusy}</> : <><FileArchive size={12} /> Download all (ZIP)</>}
                  </button>
                  {working && <p className="text-[10px] text-violet-600 flex items-center gap-1"><Loader2 size={10} className="animate-spin" /> Converting in the background…</p>}
                </div>
              </Panel>
              <div className="px-4 py-3 text-[10px] text-gray-400 flex items-start gap-1.5"><Eye size={12} className="shrink-0 mt-0.5" /> Images never leave your browser. Outline view shows the clean node structure.</div>
            </aside>
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>
      <Footer />
    </div>
  );
}
