import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload, Image as ImageIcon, Download, Copy, Check, Loader2,
  Scissors, X, FileArchive, Zap,
} from 'lucide-react';
import Topbar from './components/Topbar';
import ToolNav from './components/ToolNav';
import Footer from './components/Footer';
import { useAuth } from './contexts/AuthContext';
import { vectorizeImage } from './services/vectorEngine';
import { consumeCredits, COST_PER_IMAGE } from './services/credits';

const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,image/bmp';
const MAIN = 'https://csvtree.pro.bd';

function CompareSlider({ original, vector }) {
  const [pos, setPos] = useState(50);
  const ref = useRef(null);
  function onMove(e) {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    setPos(Math.max(2, Math.min(98, (x / r.width) * 100)));
  }
  return (
    <div
      ref={ref}
      className="relative overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white select-none"
      style={{ aspectRatio: '4/3', touchAction: 'none' }}
      onMouseMove={(e) => e.buttons === 1 && onMove(e)}
      onMouseDown={onMove}
      onTouchMove={onMove}
    >
      <img src={original} alt="original" className="absolute inset-0 w-full h-full object-contain bg-[repeating-conic-gradient(#f3f4f6_0%_25%,#fff_0%_50%)] bg-[size:20px_20px]" draggable={false} />
      <div className="absolute inset-0 overflow-hidden bg-white" style={{ width: `${pos}%` }}>
        <div className="absolute inset-0 [&>svg]:w-full [&>svg]:h-full" style={{ width: `${(100 / pos) * 100}%`, maxWidth: 'none' }} dangerouslySetInnerHTML={{ __html: vector }} />
      </div>
      <div className="absolute top-0 bottom-0 w-[3px] bg-green-500 shadow" style={{ left: `calc(${pos}% - 1.5px)` }}>
        <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 left-1/2 w-7 h-7 rounded-full bg-green-500 text-white text-[10px] font-bold flex items-center justify-center shadow">↔</span>
      </div>
      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] font-bold">VECTOR</span>
      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] font-bold">PIXELS</span>
    </div>
  );
}

export default function App() {
  const { currentUser } = useAuth();
  const [mode, setMode] = useState('single');
  const [traceMode, setTraceMode] = useState('color');
  const [colors, setColors] = useState(16);
  const [smoothing, setSmoothing] = useState(1);
  const [items, setItems] = useState([]);
  const [globalBusy, setGlobalBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [pngScale, setPngScale] = useState(2);
  const itemsRef = useRef([]);
  itemsRef.current = items;

  async function traceFile(file, opts, id) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'tracing', error: '' } : it)));
    try {
      if (currentUser) await consumeCredits(currentUser.uid, COST_PER_IMAGE);
      const { svg, width, height } = await vectorizeImage(file, opts);
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'done', svg, width, height } : it)));
    } catch (e) {
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'error', error: e.message } : it)));
    }
  }

  const addFiles = useCallback(async (list) => {
    const arr = Array.from(list || []).filter((f) => /image\/(png|jpeg|gif|webp|bmp)/i.test(f.type));
    if (!arr.length) return;
    setError('');
    const batch = mode === 'single' ? arr.slice(0, 1) : arr.slice(0, 100);
    const mapped = batch.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      url: URL.createObjectURL(file),
      name: file.name,
      status: 'queued',
      svg: '',
      error: '',
    }));
    if (mode === 'single') {
      itemsRef.current.forEach((it) => URL.revokeObjectURL(it.url));
      setItems(mapped);
    } else {
      setItems((prev) => [...mapped, ...prev].slice(0, 100));
    }
    setGlobalBusy(true);
    const opts = { mode: traceMode, colorCount: colors, smoothing };
    for (const m of mapped) {
      // eslint-disable-next-line no-await-in-loop
      await traceFile(m.file, opts, m.id);
    }
    setGlobalBusy(false);
  }, [mode, traceMode, colors, smoothing, currentUser]);

  useEffect(() => {
    function onPaste(e) {
      if (e.clipboardData?.files?.length) addFiles(e.clipboardData.files);
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles]);

  function downloadSvg(item) {
    const blob = new Blob([item.svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.name.replace(/\.[^.]+$/, '') + '.svg';
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadPng(item, scale = 2) {
    const img = new Image();
    const svgBlob = new Blob([item.svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = (item.width || 800) * scale;
      c.height = (item.height || 800) * scale;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = item.name.replace(/\.[^.]+$/, '') + `@${scale}x.png`;
      a.click();
    };
    img.src = url;
  }

  function copySvg(item) {
    navigator.clipboard.writeText(item.svg);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  async function downloadZip() {
    const done = items.filter((it) => it.status === 'done' && it.svg);
    if (!done.length) return;
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    done.forEach((it) => zip.file(it.name.replace(/\.[^.]+$/, '') + '.svg', it.svg));
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vectors.zip';
    a.click();
    URL.revokeObjectURL(url);
  }

  function removeItem(id) {
    setItems((prev) => {
      const it = prev.find((x) => x.id === id);
      if (it) URL.revokeObjectURL(it.url);
      return prev.filter((x) => x.id !== id);
    });
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 flex flex-col pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="flex-1 w-full max-w-5xl mx-auto px-4 py-6">
          {/* Hero */}
          <div className="text-center mb-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-[11px] font-bold uppercase tracking-wider">
              <Zap size={11} /> AI Vectorizer
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mt-2">Convert Images to Vectors Online</h1>
            <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400 mt-1">Vectorize PNG, JPG, GIF, WebP to clean SVG vectors. {COST_PER_IMAGE} credit per image.</p>
            <div className="inline-flex items-center gap-1 mt-3 p-1 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
              <button type="button" onClick={() => setMode('single')} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${mode === 'single' ? 'bg-green-600 text-white shadow-sm' : 'text-gray-500'}`}>Single</button>
              <button type="button" onClick={() => setMode('bulk')} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${mode === 'bulk' ? 'bg-green-600 text-white shadow-sm' : 'text-gray-500'}`}>Bulk · 100</button>
            </div>
          </div>

          {!currentUser && (
            <div className="mb-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300 text-center">
              <a href={`${MAIN}/login`} className="font-bold underline">Sign in</a> to trace — uses your shared CSV Tree credits.
            </div>
          )}

          {/* Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
            className="rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-6 py-10 text-center hover:border-green-500 transition-colors"
          >
            <Upload size={28} className="mx-auto text-gray-300 dark:text-gray-600" />
            <p className="mt-2 text-sm font-extrabold uppercase tracking-wider">Drag image{mode === 'bulk' ? 's' : ''} here to begin</p>
            <label className="mt-3 inline-block px-5 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold cursor-pointer transition-colors">
              Pick image to vectorize
              <input type="file" accept={ACCEPT} multiple={mode === 'bulk'} onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} className="hidden" />
            </label>
            <p className="mt-2 text-[11px] text-gray-400">or paste with <kbd className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 font-bold">Ctrl + V</kbd></p>
            <p className="mt-1 text-[11px] text-gray-400">PNG · JPG · GIF · WebP · BMP → SVG · PNG · PDF · EPS · DXF</p>
          </div>

          {/* Settings */}
          <div className="mt-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-4 grid sm:grid-cols-3 gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-2">Trace mode</p>
              <div className="flex gap-1.5">
                {['color', 'bw'].map((m) => (
                  <button key={m} type="button" onClick={() => setTraceMode(m)} className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${traceMode === m ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                    {m === 'color' ? 'Full Color' : 'B&W'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-2">Colors · {traceMode === 'bw' ? 2 : colors}</p>
              <input type="range" min={2} max={64} value={traceMode === 'bw' ? 2 : colors} disabled={traceMode === 'bw'} onChange={(e) => setColors(Number(e.target.value))} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-2">Smoothing · {smoothing.toFixed(1)}</p>
              <input type="range" min={0.5} max={5} step={0.5} value={smoothing} onChange={(e) => setSmoothing(Number(e.target.value))} />
            </div>
          </div>

          {error && <p className="mt-3 text-xs text-red-500 text-center font-bold">{error}</p>}
          {globalBusy && <p className="mt-3 text-xs text-green-600 text-center font-bold flex items-center justify-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Tracing...</p>}

          {/* Results */}
          <div className="grid md:grid-cols-2 gap-4 mt-5">
            {items.map((it) => (
              <div key={it.id} className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <ImageIcon size={13} className="text-gray-400 shrink-0" />
                  <p className="text-xs font-bold truncate flex-1">{it.name}</p>
                  <button type="button" onClick={() => removeItem(it.id)} className="p-1 text-gray-400 hover:text-red-500" aria-label="Remove"><X size={13} /></button>
                </div>
                {it.status === 'done' && it.svg ? (
                  <>
                    <CompareSlider original={it.url} vector={it.svg} />
                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                      <button type="button" onClick={() => downloadSvg(it)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-[11px] font-bold"><Download size={11} /> SVG</button>
                      <select value={pngScale} onChange={(e) => setPngScale(Number(e.target.value))} className="px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-bold">
                        <option value={1}>1x</option><option value={2}>2x</option><option value={4}>4x</option>
                      </select>
                      <button type="button" onClick={() => downloadPng(it, pngScale)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-[11px] font-bold"><Download size={11} /> PNG</button>
                      <button type="button" onClick={() => copySvg(it)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-[11px] font-bold text-gray-600 dark:text-gray-300">
                        {copiedId === it.id ? <Check size={11} /> : <Copy size={11} />} {copiedId === it.id ? 'Copied' : 'Copy'}
                      </button>
                      {['PDF', 'EPS', 'DXF'].map((f) => (
                        <span key={f} title="Coming with engine upgrade" className="px-2.5 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-400 text-[10px] font-bold uppercase cursor-not-allowed">{f}</span>
                      ))}
                    </div>
                  </>
                ) : it.status === 'error' ? (
                  <p className="text-xs text-red-500 font-bold py-6 text-center">{it.error || 'Trace failed.'}</p>
                ) : (
                  <div className="aspect-[4/3] rounded-xl bg-gray-50 dark:bg-gray-800 flex flex-col items-center justify-center gap-2">
                    <Loader2 size={18} className="animate-spin text-green-500" />
                    <span className="text-[11px] font-bold text-gray-400">{it.status === 'tracing' ? 'Vectorizing...' : 'Queued...'}</span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {mode === 'bulk' && items.some((it) => it.status === 'done') && (
            <button type="button" onClick={downloadZip} className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
              <FileArchive size={13} /> Download all SVG as ZIP
            </button>
          )}

          {/* How it works */}
          {!items.length && (
            <div className="mt-6 grid sm:grid-cols-3 gap-3">
              {[
                { t: 'Pick', d: 'Drag & drop, browse, or paste (Ctrl+V) a PNG, JPG, GIF, WebP or BMP.' },
                { t: 'Process', d: 'AI tracing converts pixels to clean geometric shapes in your browser.' },
                { t: 'Download', d: 'Compare pixels vs vectors, then export SVG, PNG, or ZIP in bulk.' },
              ].map((s, i) => (
                <div key={s.t} className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-4">
                  <span className="w-7 h-7 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-xs font-bold flex items-center justify-center">{i + 1}</span>
                  <p className="text-sm font-bold mt-2">{s.t}</p>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">{s.d}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        <Footer />
      </main>
    </div>
  );
}
