// Magic Layer Pro — image to fully layered, editable SVG / EPS.
//
// One AI vision call (the site's runVisionAi: the user's own keys or the
// shared pool, same path as the Metadata Generator) redraws the whole
// design as a hand-built SVG: named <g> layers, clean shapes, gradients,
// live <text>. The engine (services/magicLayerSvg.js) then, without AI:
//   * fills each photo region with the REAL photo cropped from the
//     upload, inside the clipping mask the model drew,
//   * removes the old baked-in text from those photo crops, so only the
//     live editable text remains on top,
//   * if the model drew no photo at all, asks once for photo outlines and
//     places the photos itself,
//   * writes xlink:href so Illustrator finds the embedded photos,
//   * exports EPS (shapes, gradients, live text, clipped photos).
// "Mark photos" lets the user fix photo regions by hand — no AI, no credit.
// Old SVGs dropped here are fixed for Illustrator for free.
//
// Honest limits shown on the page: the AI redraws from scratch, so
// results differ run to run; numbers and names must be checked; text
// in EPS uses Arial and Latin characters only.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload, Download, Trash2, Loader2, CheckCircle2, XCircle, PenTool, Wand2,
  Play, Square, Layers, Image as ImageIcon, Info, Copy, RefreshCw, Eye, EyeOff,
  FileCode, Crop, Archive,
} from 'lucide-react';
import JSZip from 'jszip';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import { useSiteSettings } from '../contexts/SettingsContext';
import { getToolUploadLimit } from '../services/userService';
import { runVisionAi, withLongGeneration } from '../services/aiApi';
import {
  rebuildSvg, svgToEps, svgStats, setLayerVisible, applyMarks, marksFromSvg,
  fixSvgForIllustrator, refinePhotos, StoppedError,
} from '../services/magicLayerSvg';
import { ensureTesseract, ensureInpaintWorker, waitForInpaintWorker, cleanPhotoWithInpaint } from '../services/svgVectorizerService';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const SETTINGS_KEY = 'csvtree-magic-layer-pro-v2';
const TOOL_KEY = 'svgVectorizer';
const IMAGE_RE = /\.(jpe?g|png|webp|bmp)$/i;
const DEFAULT_SETTINGS = { font: 'Arial, Helvetica, sans-serif', epsInZip: true };

function loadSettings() {
  try {
    const p = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || '{}');
    return {
      font: typeof p.font === 'string' && p.font.trim() ? p.font : DEFAULT_SETTINGS.font,
      epsInZip: p.epsInZip !== false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

const baseName = (n) => String(n || 'image').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '_') || 'image';
const uid = () => Math.random().toString(36).slice(2);

function saveBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// textMode: plain-text answer (Gemini would otherwise force JSON output).
// withLongGeneration: a whole SVG can take minutes — longer timeout, and no
// parallel "hedge" calls to other providers while the first one is writing.
const visionCall = (onFallback) => async (prompt, base64, mimeType, opts) => {
  const out = await withLongGeneration(() => runVisionAi(prompt, base64, mimeType, {
    maxTokens: (opts && opts.maxTokens) || undefined,
    textMode: true,
    // Quality first: the -lite model draws weak, misplaced layouts.
    geminiModels: ['gemini-3.8-flash'],
    // Only models that can draw a whole design. Llama-class models on
    // Cloudflare/Groq/etc. return near-empty SVGs (seen in the live test).
    providers: ['gemini', 'anthropic', 'openai'],
    providersMessage: 'Magic Layer Pro needs a Gemini, Claude (Anthropic) or OpenAI key. Add one in API settings, or wait if your Gemini key hit its limit.',
    onFallback,
  }));
  return { text: out && out.text ? out.text : '' };
};


// ---------------------------------------------------------------- photo text removal
// Tesseract (CDN, already used by the old FREE mode) finds the baked-in text
// inside each photo crop; the OpenCV inpaint worker removes it. Both are
// best-effort: if either fails to load, the engine falls back to a simpler fill.
const OCR_MIN_CONFIDENCE = 55;

async function ocrPhoto(canvas) {
  const worker = await ensureTesseract();
  // small crops read better at 2x
  const up = Math.max(1, Math.min(3, Math.round(900 / Math.max(canvas.width, canvas.height)) || 1));
  let src = canvas;
  if (up > 1) {
    src = document.createElement('canvas');
    src.width = canvas.width * up;
    src.height = canvas.height * up;
    const g = src.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, 0, 0, src.width, src.height);
  }
  const out = await worker.recognize(src);
  const words = (out && out.data && out.data.words) || [];
  return words
    .filter((w) => w && typeof w.text === 'string' && /[A-Za-z0-9]{2,}/.test(w.text) && Number(w.confidence) >= OCR_MIN_CONFIDENCE)
    .map((w) => {
      const b = w.bbox || {};
      return { x: (b.x0 || 0) / up, y: (b.y0 || 0) / up, w: ((b.x1 || 0) - (b.x0 || 0)) / up, h: ((b.y1 || 0) - (b.y0 || 0)) / up };
    })
    .filter((b) => b.w > 2 && b.h > 2);
}

async function inpaintPhoto(canvas, boxes) {
  await waitForInpaintWorker(20000);
  return cleanPhotoWithInpaint(canvas, { x: 0, y: 0, w: canvas.width, h: canvas.height }, boxes, 'jpeg');
}

function preloadPhotoEngines() {
  ensureTesseract().catch(() => {});
  ensureInpaintWorker().catch(() => {});
}

// ---------------------------------------------------------------- viewer pieces
function CompareView({ origUrl, svgUrl }) {
  const [cut, setCut] = useState(50);
  return (
    <div>
      <div className="relative rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-[repeating-conic-gradient(#f3f4f6_0_25%,#fff_0_50%)] dark:bg-[repeating-conic-gradient(#0b1220_0_25%,#111827_0_50%)] bg-[length:20px_20px]">
        <img src={origUrl} alt="Original" className="block w-full h-auto" />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${cut}%)` }}>
          <img src={svgUrl} alt="Vector" className="w-full h-full" />
        </div>
        <div className="absolute top-0 bottom-0 w-0.5 bg-emerald-500 pointer-events-none" style={{ left: `${cut}%` }}>
          <span className="absolute top-1/2 -left-3 -translate-y-1/2 w-6 h-6 rounded-full bg-emerald-500 border-[3px] border-white shadow" />
        </div>
        <span className="absolute top-2 left-2 px-2.5 py-1 rounded-full bg-gray-900/75 text-white text-[11px] font-semibold">Original</span>
        <span className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-gray-900/75 text-white text-[11px] font-semibold">Vector</span>
      </div>
      <input type="range" min="0" max="100" value={cut} onChange={(e) => setCut(Number(e.target.value))} className="w-full mt-2 accent-emerald-600" aria-label="Compare position" />
    </div>
  );
}

function MarkView({ entry, onApply }) {
  const ctx = entry.ctx;
  const [marks, setMarks] = useState(() => (ctx && entry.svgText ? marksFromSvg(ctx, entry.svgText) : []));
  const [drag, setDrag] = useState(null);
  const boxRef = useRef(null);
  if (!ctx) return <p className="text-sm text-gray-500 py-10 text-center">Photos can be marked only on images converted here.</p>;
  const pt = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const onDown = (e) => {
    if (e.target.closest('[data-del]') || e.target.closest('[data-mark]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pt(e);
    setDrag({ s: p, e: p });
  };
  const onMove = (e) => { if (drag) setDrag({ ...drag, e: pt(e) }); };
  const onUp = () => {
    if (!drag) return;
    const x = Math.min(drag.s[0], drag.e[0]), y = Math.min(drag.s[1], drag.e[1]);
    const w = Math.abs(drag.e[0] - drag.s[0]), h = Math.abs(drag.e[1] - drag.s[1]);
    setDrag(null);
    if (w * ctx.w >= 8 && h * ctx.h >= 8) {
      setMarks((m) => [...m, { x: Math.round(x * ctx.w), y: Math.round(y * ctx.h), w: Math.round(w * ctx.w), h: Math.round(h * ctx.h) }]);
    }
  };
  const pct = (b) => ({ left: `${(b.x / ctx.w) * 100}%`, top: `${(b.y / ctx.h) * 100}%`, width: `${(b.w / ctx.w) * 100}%`, height: `${(b.h / ctx.h) * 100}%` });
  const live = drag && {
    left: `${Math.min(drag.s[0], drag.e[0]) * 100}%`, top: `${Math.min(drag.s[1], drag.e[1]) * 100}%`,
    width: `${Math.abs(drag.e[0] - drag.s[0]) * 100}%`, height: `${Math.abs(drag.e[1] - drag.s[1]) * 100}%`,
  };
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <p className="flex-1 min-w-[220px] text-xs text-gray-500 dark:text-gray-400">
          Drag on the picture to mark each photo. Marked areas become the original photo, AI shapes drawn over them are removed, text stays. No AI and no credit.
        </p>
        <button type="button" disabled={!marks.length} onClick={() => onApply(marks)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold uppercase disabled:opacity-40">
          <Crop size={14} /> Apply photos
        </button>
        <button type="button" onClick={() => setMarks([])} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold uppercase">Clear marks</button>
      </div>
      <div className="relative rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800">
        <img src={entry.previewUrl} alt="Original" className="block w-full h-auto select-none" draggable={false} />
        <div ref={boxRef} className="absolute inset-0 cursor-crosshair touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
          {marks.map((b, i) => (
            <div key={`${b.x}-${b.y}-${i}`} data-mark className="absolute border-2 border-emerald-500 bg-emerald-500/15 rounded" style={pct(b)}>
              <span className="absolute -top-5 -left-0.5 px-1.5 py-0.5 rounded-t bg-emerald-500 text-white text-[10px] font-bold whitespace-nowrap">Photo {i + 1}</span>
              <button type="button" data-del aria-label="Remove mark" onClick={() => setMarks((m) => m.filter((_, j) => j !== i))} className="absolute -top-3 -right-3 w-6 h-6 rounded-full border-2 border-white bg-gray-900 text-white text-xs leading-none">×</button>
            </div>
          ))}
          {live && <div className="absolute border-2 border-emerald-500 bg-emerald-500/15 rounded" style={live} />}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- page
export default function ToolSvgVectorizer() {
  const toast = useToast();
  const gate = useToolGate(TOOL_KEY);
  const { settings } = useSiteSettings();
  const maxFiles = getToolUploadLimit(settings, TOOL_KEY);
  const fileInputRef = useRef(null);
  const stopRef = useRef(false);
  const [opts, setOpts] = useState(loadSettings);
  const [keepPhotos, setKeepPhotos] = useState(true); // always starts ON (an OFF switch made everything vector)
  const [files, setFiles] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [view, setView] = useState('compare');
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(opts)); } catch {}
  }, [opts]);

  const filesRef = useRef(files);
  filesRef.current = files;
  useEffect(() => () => {
    filesRef.current.forEach((f) => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      if (f.svgUrl) URL.revokeObjectURL(f.svgUrl);
    });
  }, []);

  const updateEntry = useCallback((id, patch) => {
    setFiles((prev) => prev.map((x) => {
      if (x.id !== id) return x;
      const next = { ...x, ...patch };
      if (patch.svgText !== undefined && patch.svgText !== x.svgText) {
        if (x.svgUrl) URL.revokeObjectURL(x.svgUrl);
        next.svgUrl = patch.svgText ? URL.createObjectURL(new Blob([patch.svgText], { type: 'image/svg+xml' })) : null;
        next.eps = null;
      }
      return next;
    }));
  }, []);

  const addFiles = useCallback((list) => {
    const arr = Array.from(list || []);
    const added = [];
    for (const f of arr) {
      const isSvg = /\.svg$/i.test(f.name) || f.type === 'image/svg+xml';
      if (!isSvg && !IMAGE_RE.test(f.name) && !/^image\/(jpeg|png|webp|bmp)$/.test(f.type)) continue;
      if (f.size > MAX_FILE_BYTES) { toast.error(`${f.name}: file too large (max 25 MB each).`); continue; }
      added.push({ id: uid(), name: f.name, size: f.size, file: f, isSvg, status: isSvg ? 'processing' : 'pending', progress: isSvg ? 'Reading…' : null, previewUrl: isSvg ? null : URL.createObjectURL(f) });
    }
    if (!added.length) { toast.error('Upload JPG, PNG, WebP or BMP images (or an old SVG to fix).'); return; }
    const room = Math.max(0, (maxFiles || 999) - filesRef.current.length);
    if (added.length > room) {
      toast.info(`Only ${room} more file${room !== 1 ? 's' : ''} allowed at once.`);
      added.slice(room).forEach((a) => { if (a.previewUrl) URL.revokeObjectURL(a.previewUrl); });
    }
    const kept = added.slice(0, room);
    if (!kept.length) return;
    setFiles((prev) => [...prev, ...kept]);
    setSelectedId((cur) => cur || kept[0].id);
    kept.filter((a) => a.isSvg).forEach((a) => {
      a.file.text().then((t) => {
        const svg = fixSvgForIllustrator(t);
        updateEntry(a.id, { status: 'done', progress: null, svgText: svg, previewUrl: URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), note: 'Fixed for Illustrator' });
      }).catch(() => updateEntry(a.id, { status: 'error', error: 'Cannot read this SVG.', progress: null }));
    });
  }, [maxFiles, toast, updateEntry]);

  const convertOne = useCallback(async (entry) => {
    updateEntry(entry.id, { status: 'processing', progress: 'Checking credits…', error: null });
    try {
      const pre = gate.preflight();
      if (!pre.allowed) {
        updateEntry(entry.id, { status: 'error', error: pre.reason === 'out-of-credits' ? 'Out of credits.' : 'Access denied.', progress: null });
        return false;
      }
      if (keepPhotos) preloadPhotoEngines();
      const result = await rebuildSvg(entry.file, {
        keepPhotos,
        ocr: ocrPhoto,
        inpaint: inpaintPhoto,
        font: opts.font,
        visionCall: visionCall((f) => { if (f && f.to) updateEntry(entry.id, { progress: `Switched AI provider (${f.to})…` }); }),
        onProgress: (label) => updateEntry(entry.id, { progress: label }),
        isStopped: () => stopRef.current,
      });
      updateEntry(entry.id, {
        status: 'done', progress: null, svgText: result.svg, ctx: result.ctx,
        note: result.photoMode === 'placed' ? 'Photos placed by the app' : null,
      });
      try { await gate.charge({ mode: 'ai' }); } catch (chargeErr) {
        toast.warn(`Result ready, but the credit charge failed: ${chargeErr.message}`);
      }
      return true;
    } catch (e) {
      const msg = e instanceof StoppedError ? 'Stopped by you.' : (e && e.message) || 'Processing failed.';
      updateEntry(entry.id, { status: 'error', error: msg, progress: null });
      return false;
    }
  }, [gate, keepPhotos, opts.font, toast, updateEntry]);

  const processAll = useCallback(async (only) => {
    if (!gate.allowed) { toast.error('Access denied.'); return; }
    const pending = only ? [only] : files.filter((f) => !f.isSvg && (f.status === 'pending' || f.status === 'error'));
    if (!pending.length) { toast.info('Nothing to convert'); return; }
    setProcessing(true);
    stopRef.current = false;
    let done = 0;
    for (const entry of pending) {
      if (stopRef.current) break;
      if (await convertOne(entry)) done++;
    }
    setProcessing(false);
    stopRef.current = false;
    toast.success(`Converted ${done}/${pending.length} file${pending.length !== 1 ? 's' : ''}`);
  }, [convertOne, files, gate.allowed, toast]);

  const selected = files.find((f) => f.id === selectedId) || null;
  const stats = useMemo(() => (selected && selected.svgText ? svgStats(selected.svgText) : null), [selected]);

  const epsOf = useCallback(async (entry) => {
    if (entry.eps) return entry.eps;
    const eps = await svgToEps(entry.svgText, baseName(entry.name));
    updateEntry(entry.id, { eps });
    return eps;
  }, [updateEntry]);

  const applyPhotoMarks = async (entry, marks) => {
    const placed = applyMarks(entry.ctx, entry.svgText, marks);
    updateEntry(entry.id, { svgText: placed, status: 'processing', progress: 'Removing old text from photos…' });
    setView('compare');
    preloadPhotoEngines();
    try {
      const refined = await refinePhotos(entry.ctx, placed, { ocr: ocrPhoto, inpaint: inpaintPhoto, onProgress: (l) => updateEntry(entry.id, { progress: l }) });
      updateEntry(entry.id, { svgText: refined, status: 'done', progress: null });
      toast.success('Photos applied');
    } catch (e) {
      updateEntry(entry.id, { status: 'done', progress: null });
      toast.warn('Photos applied, but old text could not be removed from them.');
    }
  };

  const downloadSvgFile = (entry) => saveBlob(`${baseName(entry.name)}.svg`, new Blob([fixSvgForIllustrator(entry.svgText)], { type: 'image/svg+xml' }));
  const downloadEpsFile = async (entry) => {
    try {
      const eps = await epsOf(entry);
      saveBlob(`${baseName(entry.name)}.eps`, new Blob([eps], { type: 'application/postscript' }));
    } catch (e) {
      toast.error(`Could not build the EPS file: ${e.message}`);
    }
  };
  const copyCode = async (entry) => {
    try { await navigator.clipboard.writeText(fixSvgForIllustrator(entry.svgText)); toast.success('SVG code copied'); } catch { toast.error('Copy failed'); }
  };
  const downloadZip = async () => {
    const done = files.filter((f) => f.status === 'done' && f.svgText);
    if (!done.length) { toast.info('Nothing to download'); return; }
    const zip = new JSZip();
    const used = {};
    for (const f of done) {
      let n = baseName(f.name);
      while (used[n]) n += '_';
      used[n] = 1;
      zip.file(`${n}.svg`, fixSvgForIllustrator(f.svgText));
      if (opts.epsInZip) { try { zip.file(`${n}.eps`, await epsOf(f)); } catch {} }
    }
    saveBlob(`magic-layer-pro-${Date.now()}.zip`, await zip.generateAsync({ type: 'blob' }));
    toast.success(`ZIP downloaded (${done.length} file${done.length !== 1 ? 's' : ''})`);
  };
  const removeEntry = (id) => {
    setFiles((prev) => prev.filter((f) => {
      if (f.id === id) { if (f.previewUrl) URL.revokeObjectURL(f.previewUrl); if (f.svgUrl) URL.revokeObjectURL(f.svgUrl); }
      return f.id !== id;
    }));
    if (selectedId === id) setSelectedId(null);
  };
  const clearAll = () => {
    files.forEach((f) => { if (f.previewUrl) URL.revokeObjectURL(f.previewUrl); if (f.svgUrl) URL.revokeObjectURL(f.svgUrl); });
    setFiles([]);
    setSelectedId(null);
  };

  const pendingCount = files.filter((f) => !f.isSvg && (f.status === 'pending' || f.status === 'error')).length;
  const doneCount = files.filter((f) => f.status === 'done').length;
  const btn = 'inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide transition-colors disabled:opacity-40';
  const tabs = [['compare', 'Compare'], ['vector', 'Vector'], ['original', 'Original'], ['mark', 'Mark photos'], ['code', 'Code']];

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo(TOOL_KEY) || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1280px] mx-auto px-4 py-6">
          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 shrink-0">
              <PenTool size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Magic Layer <span className="text-emerald-500">Pro</span></h1>
                <CreditCostBadge cost={gate.cost} />
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-500/15 rounded-full px-2.5 py-1">SVG + EPS</span>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-3xl leading-relaxed">
                AI redraws your slide or poster as a fully layered vector: named layers, clean shapes, gradients and live editable text.
                Photos stay real photos inside clipping masks, with their old text removed. Download SVG or EPS for Illustrator.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="Magic Layer Pro" onSignIn={() => { window.location.href = '/login'; }} />

          <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-5 items-start">
            {/* ---------- left rail */}
            <aside className="space-y-4">
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current && fileInputRef.current.click()}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current && fileInputRef.current.click(); } }}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}
                className={`grid place-items-center text-center gap-2 px-4 py-7 rounded-2xl border-2 border-dashed cursor-pointer transition-colors bg-gradient-to-b from-emerald-50 to-white dark:from-emerald-950/30 dark:to-gray-900 ${dragOver ? 'border-emerald-500' : 'border-emerald-300/70 dark:border-emerald-800 hover:border-emerald-500'}`}
              >
                <span className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 grid place-items-center"><Upload size={22} /></span>
                <b className="text-base">Drop images here</b>
                <span className="text-xs text-gray-500 dark:text-gray-400">or click to browse · JPG, PNG, WebP · many at once<br />Drop an old SVG to fix its photos for Illustrator</span>
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/bmp,.svg,image/svg+xml" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
              </div>

              <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 space-y-3">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Settings</h2>
                <label className="block text-xs font-semibold">
                  Font family in the file
                  <input type="text" value={opts.font} disabled={processing} onChange={(e) => setOpts((o) => ({ ...o, font: e.target.value }))} className="mt-1 w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2.5 text-sm font-normal" />
                </label>
                <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input type="checkbox" checked={keepPhotos} disabled={processing} onChange={(e) => setKeepPhotos(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
                  Keep photos as real image layers
                </label>
                <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input type="checkbox" checked={opts.epsInZip} onChange={(e) => setOpts((o) => ({ ...o, epsInZip: e.target.checked }))} className="w-4 h-4 accent-emerald-600" />
                  Add EPS files to the zip
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={processing || !pendingCount || !gate.allowed} onClick={() => processAll()} className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/25`}>
                    {processing ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Convert {pendingCount ? `(${pendingCount})` : ''}
                  </button>
                  <button type="button" disabled={!processing} onClick={() => { stopRef.current = true; toast.info('Stopping after the current step…'); }} className={`${btn} border border-gray-200 dark:border-gray-700`}>
                    <Square size={14} /> Stop
                  </button>
                  <button type="button" disabled={!doneCount} onClick={downloadZip} className={`${btn} border border-gray-200 dark:border-gray-700`}>
                    <Archive size={14} /> Zip all
                  </button>
                  <button type="button" disabled={processing || !files.length} onClick={clearAll} className={`${btn} border border-gray-200 dark:border-gray-700`}>
                    <Trash2 size={14} /> Clear
                  </button>
                </div>
                <p className="flex gap-1.5 text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  <Info size={13} className="shrink-0 mt-0.5" />
                  {gate.cost ? `${gate.cost} credit per converted image. ` : ''}Each image is redrawn from scratch by AI, so results differ a little each run. Always check numbers and names.
                </p>
              </div>

              {files.length > 0 && (
                <div className="space-y-2 max-h-[46vh] overflow-auto pr-1">
                  {files.map((f) => (
                    <div key={f.id} role="button" tabIndex={0} onClick={() => setSelectedId(f.id)} onKeyDown={(e) => { if (e.key === 'Enter') setSelectedId(f.id); }}
                      className={`flex items-center gap-3 p-2 rounded-xl border bg-white dark:bg-gray-900 cursor-pointer ${selectedId === f.id ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-gray-200 dark:border-gray-800 hover:border-emerald-300'}`}>
                      {f.previewUrl ? <img src={f.previewUrl} alt="" className="w-14 h-10 object-cover rounded-lg bg-gray-100 dark:bg-gray-800" /> : <span className="w-14 h-10 rounded-lg bg-gray-100 dark:bg-gray-800 grid place-items-center"><FileCode size={16} className="text-gray-400" /></span>}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate">{f.name}</div>
                        <div className={`text-[11px] truncate flex items-center gap-1 ${f.status === 'done' ? 'text-emerald-600' : f.status === 'error' ? 'text-red-500' : 'text-gray-500'}`}>
                          {f.status === 'processing' && <Loader2 size={11} className="animate-spin" />}
                          {f.status === 'done' && <CheckCircle2 size={11} />}
                          {f.status === 'error' && <XCircle size={11} />}
                          {f.status === 'processing' ? f.progress : f.status === 'error' ? f.error : f.status === 'done' ? (f.note || 'Done') : 'Waiting'}
                        </div>
                      </div>
                      <button type="button" disabled={processing && f.status === 'processing'} onClick={(e) => { e.stopPropagation(); removeEntry(f.id); }} className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 disabled:opacity-30" aria-label="Remove">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </aside>

            {/* ---------- viewer */}
            <section className="space-y-4 min-w-0">
              <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-extrabold truncate">{selected ? selected.name : 'No image selected'}</h2>
                  <div className="flex flex-wrap gap-1 bg-gray-100 dark:bg-gray-800 rounded-xl p-1">
                    {tabs.map(([k, l]) => (
                      <button key={k} type="button" onClick={() => setView(k)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${view === k ? 'bg-white dark:bg-gray-900 shadow text-gray-900 dark:text-white' : 'text-gray-500'}`}>{l}</button>
                    ))}
                  </div>
                </div>

                {selected && selected.status === 'processing' && (
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <Loader2 size={14} className="animate-spin text-emerald-500" />{selected.progress}
                    <div className="flex-1 h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden"><div className="h-full w-1/3 bg-emerald-500 rounded-full animate-pulse" /></div>
                  </div>
                )}

                {!selected && (
                  <div className="py-16 grid place-items-center text-center gap-2 text-gray-500">
                    <span className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 grid place-items-center"><ImageIcon size={22} /></span>
                    <b className="text-lg text-gray-900 dark:text-white">Nothing here yet</b>
                    Add an image on the left, then press Convert.
                  </div>
                )}

                {selected && view === 'code' && (
                  <pre className="max-h-[420px] overflow-auto rounded-xl bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 p-3 text-[11.5px] leading-snug whitespace-pre-wrap break-all">{selected.svgText || 'No SVG yet.'}</pre>
                )}
                {selected && view === 'mark' && (
                  selected.svgText
                    ? <MarkView key={selected.id + (selected.svgText ? selected.svgText.length : 0)} entry={selected} onApply={(marks) => applyPhotoMarks(selected, marks)} />
                    : <p className="text-sm text-gray-500 py-10 text-center">Convert the image first, then mark its photos.</p>
                )}
                {selected && (view === 'original' || ((view === 'compare' || view === 'vector') && !selected.svgUrl)) && selected.previewUrl && (
                  <div>
                    <img src={selected.previewUrl} alt="Original" className="block w-full h-auto rounded-xl border border-gray-200 dark:border-gray-800" />
                    {view !== 'original' && <p className="text-xs text-gray-500 mt-2">The vector appears here once this image is converted.</p>}
                  </div>
                )}
                {selected && view === 'vector' && selected.svgUrl && (
                  <img src={selected.svgUrl} alt="Vector" className="block w-full h-auto rounded-xl border border-gray-200 dark:border-gray-800" />
                )}
                {selected && view === 'compare' && selected.svgUrl && selected.previewUrl && !selected.isSvg && (
                  <CompareView origUrl={selected.previewUrl} svgUrl={selected.svgUrl} />
                )}
                {selected && view === 'compare' && selected.isSvg && selected.svgUrl && (
                  <img src={selected.svgUrl} alt="Vector" className="block w-full h-auto rounded-xl border border-gray-200 dark:border-gray-800" />
                )}

                {selected && selected.svgText && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => downloadSvgFile(selected)} className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}><Download size={14} /> Download SVG</button>
                    <button type="button" onClick={() => downloadEpsFile(selected)} className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}><Download size={14} /> Download EPS</button>
                    <button type="button" onClick={() => copyCode(selected)} className={`${btn} border border-gray-200 dark:border-gray-700`}><Copy size={14} /> Copy SVG code</button>
                    {!selected.isSvg && (
                      <button type="button" disabled={processing || !gate.allowed} onClick={() => processAll(selected)} className={`${btn} border border-gray-200 dark:border-gray-700`}><RefreshCw size={14} /> Redraw</button>
                    )}
                  </div>
                )}
              </div>

              {stats && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[[stats.shapes, 'vector shapes', Layers], [stats.texts, 'live text', FileCode], [stats.gradients, 'gradients', Wand2], [stats.photos, 'photo layers', ImageIcon], [stats.groups, 'named groups', Layers]].map(([n, l, Icon]) => (
                    <div key={l} className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-3 flex items-center gap-3">
                      <span className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 grid place-items-center shrink-0"><Icon size={16} /></span>
                      <div><b className="block text-xl font-extrabold leading-none">{n}</b><span className="text-[11px] text-gray-500">{l}</span></div>
                    </div>
                  ))}
                </div>
              )}

              {stats && stats.layers.length > 0 && (
                <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2">Layers</h3>
                  <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                    {stats.layers.map((ly, i) => (
                      <li key={`${ly.id}-${i}`} className="flex items-center gap-3 py-2 text-sm">
                        <button type="button" aria-label={ly.hidden ? 'Show layer' : 'Hide layer'} onClick={() => updateEntry(selected.id, { svgText: setLayerVisible(selected.svgText, i, ly.hidden) })} className={`p-1.5 rounded-lg ${ly.hidden ? 'text-gray-400' : 'text-emerald-600'}`}>
                          {ly.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                        <span className="flex-1 font-medium break-all">{ly.id}</span>
                        <span className="text-[11px] text-gray-500 whitespace-nowrap">{ly.count} items</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>
      <Footer />
    </div>
  );
}
