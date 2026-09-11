import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload, Image as ImageIcon, Download, Copy, Check, Loader2,
  Scissors, X, FileArchive, Zap, Maximize2,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import VecSideNav from '../components/VecSideNav';
import FullscreenPreview from '../components/FullscreenPreview';
import Footer from '../components/Footer';
import { useAuth } from '../contexts/AuthContext';
import { vectorizeImage } from '../services/vectorEngine';
import { consumeCredits, COST_PER_IMAGE } from '../services/credits';

const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,image/bmp';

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

function hexToRgb(hex) {
  const m = String(hex || '').replace('#', '');
  const v = m.length === 3 ? m.split('').map((c) => c + c).join('') : m;
  return { r: parseInt(v.slice(0, 2), 16) || 0, g: parseInt(v.slice(2, 4), 16) || 0, b: parseInt(v.slice(4, 6), 16) || 0 };
}

export default function Tool() {
  const { currentUser } = useAuth();
  const [mode, setMode] = useState('single');
  const [traceMode, setTraceMode] = useState('color');
  const [imageType, setImageType] = useState('auto');
  const [detail, setDetail] = useState('medium');
  const [paletteMode, setPaletteMode] = useState('auto');
  const [colors, setColors] = useState(16);
  const [denoise, setDenoise] = useState(0);
  const [removeBg, setRemoveBg] = useState(false);
  const [showSeg, setShowSeg] = useState(false);
  const [customColors, setCustomColors] = useState(null);
  const [items, setItems] = useState([]);
  const [globalBusy, setGlobalBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [pngScale, setPngScale] = useState(2);
  const [fsId, setFsId] = useState(null);
  const [fsOpts, setFsOpts] = useState(null);
  const guideRef = useRef(null);
  const itemsRef = useRef([]);
  itemsRef.current = items;

  const fsItem = fsId ? itemsRef.current.find((x) => x.id === fsId) : null;

  function openFullscreen(id) {
    setFsOpts(currentOpts());
    setFsId(id);
    document.body.style.overflow = 'hidden';
  }
  function closeFullscreen() {
    setFsId(null);
    setFsOpts(null);
    document.body.style.overflow = '';
  }
  function scrollGuide() {
    guideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function currentOpts() {
    return {
      mode: traceMode,
      imageType,
      detail,
      colorCount: colors,
      paletteMode,
      customPalette: paletteMode === 'custom' && customColors ? customColors.map(hexToRgb) : [],
      denoise,
      removeBackground: removeBg,
    };
  }

  async function traceFile(file, opts, id, quiet = false) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'tracing', error: '' } : it)));
    try {
      if (currentUser) await consumeCredits(currentUser.uid, COST_PER_IMAGE);
      const res = await vectorizeImage(file, opts);
      if (mode === 'single' && res.palette) setCustomColors(res.palette.map((c) => c.hex));
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'done', ...res } : it)));
    } catch (e) {
      if (!quiet) setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'error', error: e.message } : it)));
      else setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'done', error: e.message } : it)));
    }
  }

  // Fullscreen live-optimize re-trace (no global lock, item spinner only).
  // On failure the previous result is restored so the preview never blanks.
  async function retraceQuiet(id, overrideOpts) {
    const it = itemsRef.current.find((x) => x.id === id);
    if (!it || it._busy) return;
    it._busy = true;
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, status: 'tracing', error: '' } : x)));
    try {
      if (currentUser) await consumeCredits(currentUser.uid, COST_PER_IMAGE);
      const res = await vectorizeImage(it.file, overrideOpts || currentOpts());
      setItems((prev) => prev.map((x) => (x.id === id ? { ...x, status: 'done', ...res } : x)));
    } catch {
      setItems((prev) => prev.map((x) => (x.id === id ? { ...x, status: x.svg ? 'done' : 'error', error: x.svg ? '' : 'Re-trace failed.' } : x)));
    } finally {
      it._busy = false;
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
    const opts = currentOpts();
    for (const m of mapped) {
      // eslint-disable-next-line no-await-in-loop
      await traceFile(m.file, opts, m.id);
    }
    setGlobalBusy(false);
  }, [mode, traceMode, imageType, detail, paletteMode, colors, denoise, removeBg, customColors, currentUser]);

  async function retrace(id) {
    const it = itemsRef.current.find((x) => x.id === id);
    if (!it || globalBusy) return;
    setGlobalBusy(true);
    await traceFile(it.file, currentOpts(), id);
    setGlobalBusy(false);
  }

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
      <Topbar />
      <VecSideNav mode={mode} setMode={setMode} bulkCount={mode === 'bulk' ? items.length : 0} onGuide={scrollGuide} />
      <main className="flex-1 flex flex-col pt-[56px] lg:pl-[220px]">
        <div className="flex-1 w-full max-w-5xl mx-auto px-4 py-6">
          {/* Hero */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-green-600 via-emerald-600 to-teal-700 text-white text-center px-4 py-8 md:py-10 mb-5 shadow-xl shadow-green-600/20">
            <div className="absolute inset-0 opacity-20 pointer-events-none">
              <div className="absolute -top-16 -left-16 w-56 h-56 rounded-full bg-white/20 blur-3xl" />
              <div className="absolute -bottom-16 right-0 w-56 h-56 rounded-full bg-emerald-300/30 blur-3xl" />
            </div>
            <div className="relative">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-[11px] font-bold uppercase tracking-wider">
                <Zap size={11} /> AI Vectorizer
              </span>
              <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight mt-3">Convert Images to Vectors</h1>
              <p className="text-green-50/90 text-xs md:text-sm mt-1.5">PNG · JPG · GIF · WebP · BMP → SVG vectors · {COST_PER_IMAGE} credit per image</p>
              <div className="inline-flex items-center gap-1 mt-4 p-1 rounded-xl bg-black/20 backdrop-blur">
                <button type="button" onClick={() => setMode('single')} className={`px-5 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${mode === 'single' ? 'bg-white text-green-700 shadow' : 'text-white/80 hover:text-white'}`}>Single</button>
                <button type="button" onClick={() => setMode('bulk')} className={`px-5 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${mode === 'bulk' ? 'bg-white text-green-700 shadow' : 'text-white/80 hover:text-white'}`}>Bulk · 100</button>
              </div>
            </div>
          </div>

          <div className="mb-4 rounded-xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/10 px-4 py-2.5 text-xs text-green-700 dark:text-green-300 text-center">
            Tracing uses your shared CSV Tree credits — 1 credit per image.
          </div>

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

          {/* Settings — Vector Magic style wizard */}
          <div className="mt-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-4 space-y-4">
            <div className="grid sm:grid-cols-3 gap-4">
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
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-2">Image type</p>
                <div className="flex gap-1.5">
                  {[['auto', 'Auto'], ['photo', 'Photo'], ['artwork', 'Art'], ['sharp', 'Sharp']].map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setImageType(v)} className={`flex-1 px-2 py-2 rounded-lg text-xs font-bold transition-colors ${imageType === v ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>{l}</button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-2">Detail level</p>
                <div className="flex gap-1.5">
                  {[['low', 'Low'], ['medium', 'Med'], ['high', 'High']].map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setDetail(v)} className={`flex-1 px-2 py-2 rounded-lg text-xs font-bold transition-colors ${detail === v ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>{l}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-2">Palette · {paletteMode === 'custom' ? 'Custom' : `${traceMode === 'bw' ? 2 : colors} auto`}</p>
                <div className="flex gap-1.5 mb-2">
                  {[['auto', 'Auto'], ['custom', 'Custom']].map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setPaletteMode(v)} disabled={traceMode === 'bw'} className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-40 ${paletteMode === v ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>{l}</button>
                  ))}
                </div>
                {paletteMode === 'custom' && traceMode !== 'bw' && (
                  <input type="range" min={2} max={32} value={colors} onChange={(e) => setColors(Number(e.target.value))} />
                )}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-2">Denoise · {['Off', 'Soft', 'Strong'][denoise]}</p>
                <div className="flex gap-1.5">
                  {[0, 1, 2].map((v) => (
                    <button key={v} type="button" onClick={() => setDenoise(v)} className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${denoise === v ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>{['Off', 'Soft', 'Strong'][v]}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-end gap-2 pb-0.5">
                <button type="button" onClick={() => setRemoveBg((v) => !v)} className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${removeBg ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                  BG Remove {removeBg ? 'ON' : 'OFF'}
                </button>
                <button type="button" onClick={() => setShowSeg((v) => !v)} className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${showSeg ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                  Segments {showSeg ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
            {paletteMode === 'custom' && customColors && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 mb-2">Edit palette — click a color, then Re-trace</p>
                <div className="flex flex-wrap gap-1.5">
                  {customColors.map((hex, i) => (
                    <label key={i} className="relative w-8 h-8 rounded-lg overflow-hidden border border-gray-300 dark:border-gray-600 cursor-pointer" style={{ background: hex }} title={hex}>
                      <input type="color" value={hex} onChange={(e) => setCustomColors((prev) => prev.map((c, j) => (j === i ? e.target.value : c)))} className="absolute inset-0 opacity-0 cursor-pointer" />
                    </label>
                  ))}
                </div>
              </div>
            )}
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
                  {it.status === 'done' && it.svg && (
                    <button type="button" onClick={() => openFullscreen(it.id)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 text-[10px] font-bold hover:bg-green-100 dark:hover:bg-green-900/40" title="Fullscreen preview">
                      <Maximize2 size={10} /> Fullscreen
                    </button>
                  )}
                  <button type="button" onClick={() => removeItem(it.id)} className="p-1 text-gray-400 hover:text-red-500" aria-label="Remove"><X size={13} /></button>
                </div>
                {it.status === 'done' && it.svg ? (
                  <>
                    <CompareSlider original={showSeg && it.segPreview ? it.segPreview : it.url} vector={it.svg} />
                    {(it.pathCount != null || it.palette) && (
                      <p className="mt-1.5 text-[10px] font-bold text-gray-400">
                        {it.pathCount != null && <span>{it.pathCount.toLocaleString()} paths</span>}
                        {it.palette && <span> · {it.palette.length} colors</span>}
                        {it.sizeKB != null && <span> · {it.sizeKB} KB</span>}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <button type="button" onClick={() => retrace(it.id)} disabled={globalBusy} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 text-[11px] font-bold hover:bg-green-50 dark:hover:bg-green-900/20 disabled:opacity-40">Re-trace</button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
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
            <div ref={guideRef} className="mt-6 grid sm:grid-cols-3 gap-3 scroll-mt-20">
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
      {fsItem && fsOpts && (
        <FullscreenPreview
          item={fsItem}
          opts={fsOpts}
          onOptsChange={setFsOpts}
          onRetrace={(o) => retraceQuiet(fsItem.id, o)}
          busy={fsItem.status === 'tracing'}
          onDownloadSvg={downloadSvg}
          onDownloadPng={(it) => downloadPng(it, pngScale)}
          onCopySvg={copySvg}
          copied={copiedId === fsItem.id}
          onClose={closeFullscreen}
        />
      )}
    </div>
  );
}
