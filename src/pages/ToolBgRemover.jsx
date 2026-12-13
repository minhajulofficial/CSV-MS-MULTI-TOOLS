// AI background remover for microstock contributors.
//
// Uses @imgly/background-removal (IS-Net ONNX model) running entirely
// in the user's tab. No signup, no API key, no upload — model
// shards are fetched once from staticimgly.com and cached by the
// browser. Each successful removal costs 1 credit (see the cost badge
// in the header).
//
// Multiple images can be queued and are processed sequentially so we
// never run two segmentation passes at the same time (which would
// freeze the tab on CPU).

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  Upload, ImageMinus, X, Download, Loader2,
  Image as ImageIcon, Sparkles, Sliders, FileImage,
  Eye, Trash2, StopCircle, Plus, SplitSquareHorizontal, Brush,
} from 'lucide-react';
import RefineMaskEditor from '../components/RefineMaskEditor';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { getToolUploadLimit } from '../services/userService';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import {
  BACKDROP_COLORS, STUDIO_GREEN, GRADIENT_PRESETS, EDGE_PRESETS,
  DEFAULT_BACKDROP, DEFAULT_SHADOW, BACKDROP_TYPES, BG_SETTINGS_STORAGE,
  applyEdgePreset, resolveEdgePreset, paintBackdrop, paintCutout,
  backdropPreviewStyle, effectiveBackdrop, resolveDownloadMime,
  clampQuality, formatHasAlpha,
} from '../services/bgExport';

const MODEL_OPTIONS = [
  {
    id: 'isnet_quint8',
    label: 'Fast',
    blurb: 'Quantised IS-Net — ~40 MB, fastest',
  },
  {
    id: 'isnet_fp16',
    label: 'Balanced',
    blurb: 'Half-precision IS-Net — sharper edges',
  },
  {
    id: 'rmbg14',
    label: 'Pro',
    blurb: 'RMBG-1.4 — fine hair/fur edges, ~45 MB first load',
  },
  {
    id: 'birefnet',
    label: 'Pro HD',
    blurb: 'BiRefNet — sharpest hair, fur & glass edges. Best on a GPU (~115 MB once); slow on CPU-only devices',
  },
  {
    id: 'isnet',
    label: 'Max',
    blurb: 'Full-precision IS-Net — slowest, sharpest IS-Net matte',
  },
];

const DOWNLOAD_FORMATS = [
  { id: 'png',  label: 'PNG',  ext: 'png', blurb: 'Transparent', alpha: true  },
  { id: 'webp', label: 'WebP', ext: 'webp', blurb: 'Smaller',     alpha: true  },
  { id: 'jpeg', label: 'JPEG', ext: 'jpg', blurb: 'No transparency', alpha: false },
];

const MAX_FILE_BYTES = 25 * 1024 * 1024;
// MAX_BATCH_FILES is now admin-configurable via settings.tools.bgRemover.uploadLimit
// (read at render-time below). 0 / blank → Infinity (no batch cap).
const MODEL_STORAGE = 'csvtree_bg_remover_model';

// Backdrop / shadow / edge-preset / export settings, persisted under
// BG_SETTINGS_STORAGE ('csvtree_bg_remover_settings'). Validated on
// load so a stale or hand-edited value can never break the page.
function loadExportSettings() {
  try {
    const raw = localStorage.getItem(BG_SETTINGS_STORAGE);
    if (!raw) return {};
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return {};
    const out = {};
    if (s.backdrop && typeof s.backdrop === 'object'
      && BACKDROP_TYPES.some((t) => t.id === s.backdrop.type)) {
      out.backdrop = { ...DEFAULT_BACKDROP, ...s.backdrop };
    }
    if (s.shadow && typeof s.shadow === 'object') {
      out.shadow = { ...DEFAULT_SHADOW, ...s.shadow };
    }
    if (typeof s.edgePreset === 'string' && EDGE_PRESETS.some((p) => p.id === s.edgePreset)) {
      out.edgePreset = s.edgePreset;
    }
    if (typeof s.downloadFormat === 'string'
      && DOWNLOAD_FORMATS.some((f) => f.id === s.downloadFormat)) {
      out.downloadFormat = s.downloadFormat;
    }
    if (typeof s.downloadQuality === 'number') {
      out.downloadQuality = Math.max(50, Math.min(100, s.downloadQuality));
    }
    return out;
  } catch { return {}; }
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Composite the cut-out onto the chosen backdrop and re-encode.
// Order: edge preset (threshold + shift the alpha mask) → feather
// (soften alpha) → backdrop paint → drop shadow + cutout → encode.
// JPEG has no alpha, so a transparent backdrop falls back to white
// (see effectiveBackdrop). `originalBlobUrl` is only needed for the
// blurred backdrop, which reuses the original photo.
async function composeWithBackground(srcBlobUrl, backdrop, format, qualityPct, featherPx = 0, edgePresetId = 'clean', shadow = DEFAULT_SHADOW, originalBlobUrl = null) {
  const fmt = DOWNLOAD_FORMATS.find((f) => f.id === format) || DOWNLOAD_FORMATS[0];
  const img = await loadImageElement(srcBlobUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const edged = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyEdgePreset(edged, resolveEdgePreset(edgePresetId));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.putImageData(edged, 0, 0);
  if (featherPx > 0) {
    const { featherAlpha } = await import('../services/bgRemovalEngine');
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    featherAlpha(imgData, featherPx);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.putImageData(imgData, 0, 0);
  }
  const effBackdrop = effectiveBackdrop(backdrop, fmt.id);
  const fg = ctx.getImageData(0, 0, canvas.width, canvas.height);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  let originalImg = null;
  if (effBackdrop.type === 'blur' && originalBlobUrl) {
    try { originalImg = await loadImageElement(originalBlobUrl); } catch { originalImg = null; }
  }
  paintBackdrop(ctx, canvas.width, canvas.height, effBackdrop, originalImg);
  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = canvas.width;
  fgCanvas.height = canvas.height;
  fgCanvas.getContext('2d').putImageData(fg, 0, 0);
  paintCutout(ctx, fgCanvas, canvas.width, canvas.height, shadow, effBackdrop.type !== 'transparent');
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode image.'))),
      resolveDownloadMime(fmt.id),
      clampQuality(qualityPct),
    );
  });
  return { blob, format: fmt };
}

// Race a promise against an AbortSignal so Stop stays responsive even
// while a model download stalls with no progress events (BR-6). The
// underlying download keeps running in the background and is cached,
// but the queue unblocks and the item is marked cancelled.
function raceWithAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
      (e) => { signal.removeEventListener('abort', onAbort); reject(e); },
    );
  });
}

// Model cutout → optional HD edge refinement + colour-fringe removal
// against the original photo (src/services/bgRefine.js).
async function runRemoveBackground({ file, model, onProgress, signal, refine = {} }) {
  const blob = await runModel({ file, model, onProgress, signal });
  if (!refine.hdEdges && !refine.defringe) return blob;
  try {
    const { refineCutoutBlob } = await import('../services/bgRefine');
    const out = await raceWithAbort(refineCutoutBlob(blob, file, { ...refine, onProgress }), signal);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return out || blob;
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return blob; // refinement is best-effort: keep the model cutout
  }
}

async function runModel({ file, model, onProgress, signal }) {
  if (model === 'rmbg14' || model === 'birefnet') {
    const { runRmbgRemoval } = await import('../services/bgRemovalEngine');
    return runRmbgRemoval({ file, onProgress, signal, modelKey: model });
  }
  const { removeBackground } = await import('@imgly/background-removal');
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const blob = await raceWithAbort(removeBackground(file, {
    model,
    output: { format: 'image/png', quality: 1 },
    progress: (key, current, total) => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const stage = key.startsWith('fetch') ? 'Loading AI model…' : 'Removing background…';
      const pct = total ? Math.min(95, Math.round((current / total) * 90) + 5) : 50;
      onProgress(pct, stage);
    },
  }), signal);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return blob;
}

function statusBadge(status) {
  switch (status) {
    case 'queued':     return { text: 'Queued',    cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300' };
    case 'processing': return { text: 'Working',   cls: 'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300' };
    case 'done':       return { text: 'Done',      cls: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' };
    case 'failed':     return { text: 'Failed',    cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' };
    case 'cancelled':  return { text: 'Cancelled', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };
    default:           return { text: status,      cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300' };
  }
}

// Before/after comparison slider for one finished item.
//
// The two images render with `object-contain` inside a `max-h-[480px]`
// box, so for a tall (or square) photo the visible picture is a centred
// column NARROWER than the container — the flanks are empty. The split
// must therefore be measured against the rendered *content* box of the
// photo, not the container: mapping the pointer to the container (what
// HEAD did) leaves dead zones over the flanks where the handle moves
// but the photo's split does not — for a 1200x1800 portrait in a
// ~660px panel, ~52% of the handle's travel did nothing visible.
// The result overlay is clipped on its LEFT edge, so the ORIGINAL
// stays on the left and the RESULT on the right — the before/after
// convention the labels already state (HEAD clipped the result to the
// left, so the labels were backwards).
export function CompareSlider({ originalUrl, resultUrl, backdrop, checkerStyle }) {
  const containerRef = useRef(null);
  const imgRef = useRef(null);
  const [sliderPos, setSliderPos] = useState(50);
  const dragging = useRef(false);
  // Rendered content box of the photo, relative to the container:
  // { containerWidth, contentLeft, contentWidth }. Null until the
  // photo has loaded and been measured; until then the split falls
  // back to container coordinates, exactly like HEAD.
  const [layout, setLayout] = useState(null);
  // Backdrop preview for the result side; transparent falls back to
  // the checker pattern. The blur preview reuses the original photo
  // (unblurred) — the export itself is really blurred.
  const previewStyle = backdropPreviewStyle(backdrop, originalUrl);

  // object-fit: contain — the photo is centred in the element box.
  // Returns the measured layout and stores it, or null when the photo
  // has not loaded yet (naturalWidth is 0).
  const measureLayout = useCallback(() => {
    const container = containerRef.current;
    const img = imgRef.current;
    if (!container || !img) return null;
    const cRect = container.getBoundingClientRect();
    const iRect = img.getBoundingClientRect();
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (!cRect.width || !iRect.width || !iw || !ih) return null;
    const scale = Math.min(iRect.width / iw, iRect.height / ih);
    const contentWidth = iw * scale;
    const next = {
      containerWidth: cRect.width,
      contentLeft: (iRect.left - cRect.left) + (iRect.width - contentWidth) / 2,
      contentWidth,
    };
    setLayout((prev) => (
      prev && prev.containerWidth === next.containerWidth
      && prev.contentLeft === next.contentLeft
      && prev.contentWidth === next.contentWidth ? prev : next
    ));
    return next;
  }, []);

  // Measure once the photo loads (a cached photo may already be
  // complete before this effect runs) and whenever it changes.
  useEffect(() => {
    measureLayout();
  }, [originalUrl, measureLayout]);

  // Re-measure when the panel resizes (sidebar collapse, window resize).
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const container = containerRef.current;
    if (!container) return undefined;
    const ro = new ResizeObserver(() => measureLayout());
    ro.observe(container);
    return () => ro.disconnect();
  }, [measureLayout]);

  // Opaque checkerboard for the compare overlay ONLY (live check
  // 2026-12-01). The page-wide checkerStyle is a FAINT TRANSPARENT
  // pattern (#2222 on transparent): where the result cutout is
  // transparent the original photo shows through from the layer
  // underneath, so the "Result" side could never read as a clean
  // cutout-on-checkerboard — at the left edge the sharp original
  // background stayed visible across the whole photo. This local
  // style keeps the same 16px tile (same look) but on an opaque white
  // base with opaque gray squares, so transparent regions of the
  // cutout read as transparency instead of leaking the original.
  // The global checkerStyle is untouched: the queue thumbnails use it
  // (line ~775) and keep the faint look.
  const compareCheckerStyle = {
    backgroundColor: '#ffffff',
    backgroundImage:
      'linear-gradient(45deg, #d4d4d4 25%, transparent 25%), linear-gradient(-45deg, #d4d4d4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d4d4d4 75%), linear-gradient(-45deg, transparent 75%, #d4d4d4 75%)',
    backgroundSize: '16px 16px',
    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
  };

  // sliderPos is the split as a percentage *within the photo* (0 = all
  // result, 100 = all original) once the layout is known: the handle
  // at the photo's left edge shows the whole Result, at the right edge
  // the whole Original — the standard before/after convention matching
  // the Original-left / Result-right labels. (An earlier comment had
  // this backwards; the live check 2026-12-01 confirmed the code's
  // behaviour is the label-consistent one.)
  const updatePos = useCallback((clientX) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const l = layout || measureLayout();
    if (!l) {
      const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
      setSliderPos((x / rect.width) * 100);
      return;
    }
    const x = Math.max(0, Math.min(clientX - rect.left - l.contentLeft, l.contentWidth));
    setSliderPos((x / l.contentWidth) * 100);
  }, [layout, measureLayout]);

  const onPointerDown = useCallback((e) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updatePos(e.clientX);
  }, [updatePos]);

  const onPointerMove = useCallback((e) => {
    if (!dragging.current) return;
    updatePos(e.clientX);
  }, [updatePos]);

  const onPointerUp = useCallback(() => {
    dragging.current = false;
  }, []);

  // Split edge in container pixels; the overlay (inset-0) is clipped
  // on its left edge, as a percentage of the container width.
  const splitX = layout
    ? layout.contentLeft + (sliderPos / 100) * layout.contentWidth
    : null;
  const clipLeftPct = layout
    ? (splitX / layout.containerWidth) * 100
    : sliderPos;

  return (
    <div
      ref={containerRef}
      className="compare-slider relative w-full rounded-xl overflow-hidden border border-gray-100 dark:border-gray-800 cursor-col-resize select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      {/* Original (full width behind) */}
      <img
        ref={imgRef}
        src={originalUrl}
        alt="Original"
        className="block w-full h-auto max-h-[480px] object-contain mx-auto"
        draggable={false}
        onLoad={measureLayout}
      />
      {/* Result overlay clipped at slider — result on the right */}
        <div
          className="compare-slider__overlay"
          style={{
            clipPath: `inset(0 0 0 ${clipLeftPct}%)`,
            ...(previewStyle || compareCheckerStyle),
          }}
        >
        <img
          src={resultUrl}
          alt="Result"
          className="block w-full h-auto max-h-[480px] object-contain mx-auto"
          draggable={false}
        />
      </div>
      {/* Slider handle */}
      <div
        className="compare-slider__handle"
        style={splitX === null
          ? { left: `${sliderPos}%`, transform: 'translateX(-50%)' }
          : { left: splitX, transform: 'translateX(-50%)' }}
      />
      {/* Labels */}
      <span className="absolute top-2 left-2 text-[9px] font-bold uppercase tracking-wider bg-black/50 text-white px-2 py-0.5 rounded pointer-events-none">
        Original
      </span>
      <span className="absolute top-2 right-2 text-[9px] font-bold uppercase tracking-wider bg-pink-500/80 text-white px-2 py-0.5 rounded pointer-events-none">
        Result
      </span>
    </div>
  );
}

export default function ToolBgRemover() {
  const toast = useToast();
  const { settings: siteSettings } = useSiteSettings();
  const maxBatchFiles = getToolUploadLimit(siteSettings, 'bgRemover');
  const hasBatchCap = Number.isFinite(maxBatchFiles);
  const gate = useToolGate('bgRemover');
  const fileInputRef = useRef();
  const abortRef = useRef(null);

    const [items, setItems] = useState([]);
  const [model, setModel] = useState(() => {
    try {
      const saved = localStorage.getItem(MODEL_STORAGE);
      if (saved && MODEL_OPTIONS.some((m) => m.id === saved)) return saved;
    } catch { /* private mode */ }
    return 'isnet_fp16';
  });
  const [savedSettings] = useState(loadExportSettings);
  const [backdrop, setBackdrop] = useState(savedSettings.backdrop || DEFAULT_BACKDROP);
  const [shadow, setShadow] = useState(savedSettings.shadow || DEFAULT_SHADOW);
  const [edgePreset, setEdgePreset] = useState(savedSettings.edgePreset || 'clean');
  const [downloadFormat, setDownloadFormat] = useState(savedSettings.downloadFormat || 'png');
  const [downloadQuality, setDownloadQuality] = useState(savedSettings.downloadQuality ?? 95);
  const [feather, setFeather] = useState(0);
  // Edge refinement after the model (HD edges + colour-fringe removal).
  const [refineOpts, setRefineOpts] = useState(() => {
    try { return { hdEdges: true, defringe: true, ...JSON.parse(localStorage.getItem('csvtree_bg_refine_v1') || '{}') }; } catch { return { hdEdges: true, defringe: true }; }
  });
  const setRefine = (patch) => setRefineOpts((o) => { const n = { ...o, ...patch }; try { localStorage.setItem('csvtree_bg_refine_v1', JSON.stringify(n)); } catch { /* */ } return n; });
  const [refineId, setRefineId] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(MODEL_STORAGE, model); } catch { /* */ }
  }, [model]);

  useEffect(() => {
    try {
      localStorage.setItem(BG_SETTINGS_STORAGE, JSON.stringify({
        backdrop, shadow, edgePreset, downloadFormat, downloadQuality,
      }));
    } catch { /* private mode */ }
  }, [backdrop, shadow, edgePreset, downloadFormat, downloadQuality]);

  useEffect(() => () => {
    setItems((curr) => {
      curr.forEach((it) => {
        if (it.originalUrl) URL.revokeObjectURL(it.originalUrl);
        if (it.resultUrl)   URL.revokeObjectURL(it.resultUrl);
      });
      return [];
    });
  }, []);

  const queueCount = useMemo(() => items.filter((i) => i.status === 'queued').length, [items]);
  const doneCount  = useMemo(() => items.filter((i) => i.status === 'done').length, [items]);
  const failedCount = useMemo(() => items.filter((i) => i.status === 'failed').length, [items]);
  const expandedItem = useMemo(
    () => items.find((i) => i.id === expandedId) || null,
    [items, expandedId],
  );

  const updateItem = useCallback((id, patch) => {
    setItems((curr) => curr.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  const addFiles = useCallback(async (rawFiles) => {
    const valid = [];
    for (const f of rawFiles) {
      if (!f.type.startsWith('image/')) {
        toast.error(`${f.name}: not an image file — skipped.`);
        continue;
      }
      if (f.size > MAX_FILE_BYTES) {
        toast.error(`${f.name}: file too large (max ${formatBytes(MAX_FILE_BYTES)}).`);
        continue;
      }
      valid.push(f);
    }
    setItems((curr) => {
      let accepted;
      if (!hasBatchCap) {
        accepted = valid;
      } else {
        const remaining = maxBatchFiles - curr.length;
        if (remaining <= 0) {
          toast.error(`Queue full (max ${maxBatchFiles}). Remove a file first.`);
          return curr;
        }
        accepted = valid.slice(0, remaining);
        if (valid.length > accepted.length) {
          toast.error(`Only ${accepted.length} of ${valid.length} files added (queue limit ${maxBatchFiles}).`);
        }
      }
      const next = accepted.map((file) => {
        const originalUrl = URL.createObjectURL(file);
        return {
          id: uid(),
          file,
          originalUrl,
          status: 'queued',
          progress: 0,
          stage: '',
          resultUrl: null,
          resultSize: null,
          error: '',
        };
      });
      return [...curr, ...next];
    });
  }, [toast, hasBatchCap, maxBatchFiles]);

  function onFileChange(e) {
    const files = Array.from(e.target.files || []);
    if (files.length) addFiles(files);
    e.target.value = '';
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) addFiles(files);
  }

  function removeItem(id) {
    setItems((curr) => curr.filter((it) => {
      if (it.id !== id) return true;
      if (it.originalUrl) URL.revokeObjectURL(it.originalUrl);
      if (it.resultUrl)   URL.revokeObjectURL(it.resultUrl);
      return false;
    }));
    if (expandedId === id) setExpandedId(null);
  }

  function clearAll() {
    if (processing) return;
    setItems((curr) => {
      curr.forEach((it) => {
        if (it.originalUrl) URL.revokeObjectURL(it.originalUrl);
        if (it.resultUrl)   URL.revokeObjectURL(it.resultUrl);
      });
      return [];
    });
    setExpandedId(null);
  }

  async function runQueue() {
    if (processing) return;
    const queued = items.filter((it) => it.status === 'queued');
    if (!queued.length) {
      toast.error('Queue is empty. Drop some images first.');
      return;
    }
    const pre = gate.preflight();
    if (!pre.allowed) {
      if (pre.reason === 'sign-in-required') window.location.href = '/login';
      else toast.error('You can\'t run BG Remover right now. See the banner above for details.');
      return;
    }
    setProcessing(true);
    abortRef.current = new AbortController();
    try {
      for (const item of queued) {
        if (abortRef.current?.signal.aborted) {
          updateItem(item.id, { status: 'cancelled', stage: '' });
          continue;
        }
        const itemPre = gate.preflight();
        if (!itemPre.allowed) {
          updateItem(item.id, {
            status: 'failed',
            error: itemPre.reason === 'out-of-credits'
              ? `Out of credits — need ${itemPre.cost}, have ${gate.credits}.`
              : 'Locked. Please review the banner above.',
            stage: '', progress: 0,
          });
          continue;
        }
        updateItem(item.id, { status: 'processing', progress: 0, stage: 'Starting…', error: '' });
        const onProgress = (pct, stage) => updateItem(item.id, { progress: pct, stage });
        try {
          const blob = await runRemoveBackground({
            file: item.file,
            model,
            onProgress,
            signal: abortRef.current.signal,
            refine: refineOpts,
          });
          const url = URL.createObjectURL(blob);
          updateItem(item.id, {
            status: 'done',
            progress: 100,
            stage: 'Done.',
            resultUrl: url,
            resultSize: blob.size,
          });
          gate.charge({ model }).catch(() => {});
        } catch (err) {
          if (err?.name === 'AbortError' || err?.message === 'Aborted') {
            updateItem(item.id, { status: 'cancelled', stage: '', progress: 0 });
          } else {
            updateItem(item.id, {
              status: 'failed',
              error: err?.message || 'Background removal failed.',
              stage: '',
              progress: 0,
            });
            toast.error(`${item.file.name}: ${err?.message || 'failed'}`);
          }
        }
      }
    } finally {
      setProcessing(false);
      abortRef.current = null;
    }
  }

  function cancelQueue() {
    abortRef.current?.abort();
    setItems((curr) => curr.map((it) => (
      it.status === 'queued' ? { ...it, status: 'cancelled' } : it
    )));
  }

  function handleRefineSave(blob) {
    if (!refineId) return;
    const url = URL.createObjectURL(blob);
    setItems((curr) => curr.map((it) => {
      if (it.id !== refineId) return it;
      if (it.resultUrl) URL.revokeObjectURL(it.resultUrl);
      return { ...it, resultUrl: url, resultSize: blob.size };
    }));
    setRefineId(null);
    toast.success('Cutout refined.');
  }

  async function downloadItem(item) {
    if (!item.resultUrl) return;
    try {
      const { blob, format } = await composeWithBackground(
        item.resultUrl, backdrop, downloadFormat, downloadQuality,
        feather, edgePreset, shadow, item.originalUrl,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const baseName = (item.file?.name || 'image').replace(/\.[^.]+$/, '');
      a.download = `${baseName}-no-bg.${format.ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err?.message || 'Could not export image.');
    }
  }

  async function downloadAll() {
    const ready = items.filter((it) => it.status === 'done' && it.resultUrl);
    if (!ready.length) {
      toast.error('No processed images yet.');
      return;
    }
    for (const it of ready) {
      // eslint-disable-next-line no-await-in-loop
      await downloadItem(it);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  // Checker pattern background for the preview area so transparent
  // results read as "transparent" rather than as black.
  const checkerStyle = {
    backgroundImage:
      'linear-gradient(45deg, #2222 25%, transparent 25%), linear-gradient(-45deg, #2222 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2222 75%), linear-gradient(-45deg, transparent 75%, #2222 75%)',
    backgroundSize: '16px 16px',
    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('bgRemover') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-6 animate-slide-up">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-pink-400 to-fuchsia-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <ImageMinus size={22} />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold">Background Remover</h1>
                <CreditCostBadge cost={gate.cost} />
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Drop a batch of images and AI will cut the subject out and give you a clean transparent PNG. Runs entirely in your browser — Balanced/Fast use IS-Net (ONNX), Pro uses BiRefNet (RMBG-1.4) for fine hair and fur edges. Private, no upload to any server.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="Background Remover" onSignIn={() => window.location.href = '/login'} />

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-5">
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
              {items.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  className={`w-full min-h-[260px] md:min-h-[360px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors ${
                    dragOver
                      ? 'border-pink-500 bg-pink-50 dark:bg-pink-900/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-pink-400 dark:hover:border-pink-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-pink-400 to-fuchsia-600 text-white flex items-center justify-center mb-3 shadow-md">
                    <Upload size={20} />
                  </div>
                  <p className="text-sm font-bold mb-1">Drop images here or click to browse</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                    PNG, JPG, or WebP · up to {formatBytes(MAX_FILE_BYTES)} each{hasBatchCap ? ` · ${maxBatchFiles} images per batch` : ''}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={onFileChange}
                    className="hidden"
                  />
                </button>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold">
                      Queue · {items.length} {items.length === 1 ? 'image' : 'images'}
                      <span className="text-gray-500 dark:text-gray-400 font-normal ml-2">
                        ({doneCount} done{failedCount ? `, ${failedCount} failed` : ''}{queueCount ? `, ${queueCount} pending` : ''})
                      </span>
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={processing || (hasBatchCap && items.length >= maxBatchFiles)}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <Plus size={11} /> Add
                      </button>
                      <button
                        onClick={clearAll}
                        disabled={processing}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <Trash2 size={11} /> Clear
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={onFileChange}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 stagger-children">
                    {items.map((item) => {
                      const badge = statusBadge(item.status);
                      const previewSrc = item.resultUrl || item.originalUrl;
                      return (
                        <div
                          key={item.id}
                          className={`rounded-2xl border overflow-hidden transition-all bg-white dark:bg-gray-900 ${
                            expandedId === item.id
                              ? 'border-pink-400 shadow-lg shadow-pink-500/10'
                              : 'border-gray-200 dark:border-gray-800 hover:border-pink-300 dark:hover:border-pink-700 hover:shadow-md'
                          }`}
                        >
                          <div
                            className="relative aspect-square bg-gray-100 dark:bg-gray-800 flex items-center justify-center overflow-hidden cursor-pointer"
                            style={
                              item.resultUrl
                                ? {
                                    backgroundImage: 'linear-gradient(45deg, #2222 25%, transparent 25%), linear-gradient(-45deg, #2222 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2222 75%), linear-gradient(-45deg, transparent 75%, #2222 75%)',
                                    backgroundSize: '16px 16px',
                                    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                                  }
                                : undefined
                            }
                            onClick={() => { if (item.resultUrl) setExpandedId(expandedId === item.id ? null : item.id); }}
                            title={item.resultUrl ? 'Click to compare' : item.file.name}
                          >
                            {previewSrc
                              ? <img src={previewSrc} alt={item.file.name} className="w-full h-full object-contain" />
                              : <ImageIcon size={24} className="text-gray-400" />}
                            <span className={`absolute top-2 left-2 text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${badge.cls}`}>
                              {badge.text}
                            </span>
                            {item.status === 'processing' && (
                              <span className="absolute inset-x-0 bottom-0 h-1 bg-gray-200 dark:bg-gray-700">
                                <span className="block h-full bg-gradient-to-r from-pink-400 to-fuchsia-500 transition-all" style={{ width: `${item.progress}%` }} />
                              </span>
                            )}
                          </div>
                          <div className="p-2.5">
                            <p className="text-[11px] font-bold truncate" title={item.file.name}>{item.file.name}</p>
                            <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                              {formatBytes(item.file.size)}
                              {item.resultSize && (
                                <span className="text-pink-600 dark:text-pink-300 font-medium">
                                  {' · '}cutout {formatBytes(item.resultSize)}
                                </span>
                              )}
                            </p>
                            {item.status === 'processing' && (
                              <p className="mt-1 text-[10px] text-gray-500 dark:text-gray-400 flex items-center gap-1">
                                <Loader2 size={10} className="animate-spin" />
                                <span className="truncate">{item.stage} · {item.progress}%</span>
                              </p>
                            )}
                            {item.error && (
                              <p className="mt-1 text-[10px] text-red-600 dark:text-red-400 line-clamp-2">{item.error}</p>
                            )}
                            <div className="flex items-center gap-1 mt-2">
                              {item.resultUrl && (
                                <button
                                  onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                                  title="Preview cutout"
                                >
                                  <Eye size={11} /> View
                                </button>
                              )}
                              {item.resultUrl && (
                                <button
                                  onClick={() => setRefineId(item.id)}
                                  className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                                  title="Refine cutout with brush"
                                >
                                  <Brush size={11} />
                                </button>
                              )}
                              {item.resultUrl && (
                                <button
                                  onClick={() => downloadItem(item)}
                                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-white bg-gradient-to-r from-pink-500 to-fuchsia-500 hover:opacity-90 transition-opacity"
                                  title={`Download as ${downloadFormat.toUpperCase()}`}
                                >
                                  <Download size={11} />
                                </button>
                              )}
                              <button
                                onClick={() => removeItem(item.id)}
                                disabled={processing && item.status === 'processing'}
                                className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                title="Remove from queue"
                              >
                                <X size={11} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {expandedItem && expandedItem.resultUrl && (
                    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 animate-slide-up">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-xs font-bold flex items-center gap-1.5 min-w-0 flex-1">
                          <SplitSquareHorizontal size={13} className="text-pink-500 shrink-0" />
                          <span className="truncate">{expandedItem.file.name}</span>
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1 text-[9px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                            <span className="w-2.5 h-2.5 rounded-full bg-gray-300 dark:bg-gray-600" /> Original
                            <span className="w-2.5 h-2.5 rounded-full bg-pink-400 ml-1" /> Result
                          </div>
                          <button
                            onClick={() => setExpandedId(null)}
                            className="p-1 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                            title="Close preview"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                      <CompareSlider
                        originalUrl={expandedItem.originalUrl}
                        resultUrl={expandedItem.resultUrl}
                        backdrop={backdrop}
                        checkerStyle={checkerStyle}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px]">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
                <Sliders size={11} /> Settings
              </div>

              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Model</p>
              <div className="grid grid-cols-2 gap-2 mb-1">
                {MODEL_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setModel(opt.id)}
                    disabled={processing}
                    className={`px-2 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all border ${
                      model === opt.id
                        ? 'bg-pink-500 border-pink-500 text-white'
                        : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-pink-400'
                    } ${processing ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug mb-3">
                {MODEL_OPTIONS.find((m) => m.id === model)?.blurb}
              </p>
              <div className="mb-4 space-y-1.5 rounded-lg border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 p-2.5">
                <label className="flex items-start gap-2 cursor-pointer" title="Snaps the cutout edge to the real photo edges at full resolution">
                  <input type="checkbox" className="mt-0.5 accent-pink-500" checked={!!refineOpts.hdEdges} disabled={processing} onChange={(e) => setRefine({ hdEdges: e.target.checked })} />
                  <span><span className="block text-[11px] font-bold text-gray-900 dark:text-white">HD edges</span><span className="block text-[10px] text-gray-500 dark:text-gray-400 leading-snug">Sharper hair, fur and outlines at full resolution</span></span>
                </label>
                <label className="flex items-start gap-2 cursor-pointer" title="Removes the old background colour from semi-transparent edge pixels and clears gaps between hair strands">
                  <input type="checkbox" className="mt-0.5 accent-pink-500" checked={!!refineOpts.defringe} disabled={processing} onChange={(e) => setRefine({ defringe: e.target.checked })} />
                  <span><span className="block text-[11px] font-bold text-gray-900 dark:text-white">Remove color fringe</span><span className="block text-[10px] text-gray-500 dark:text-gray-400 leading-snug">No green/white halo; clean gaps between strands</span></span>
                </label>
              </div>

              <div className="mb-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Edge feather</span>
                  <span className="text-[11px] font-bold text-gray-900 dark:text-white">{feather}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={1}
                  value={feather}
                  onChange={(e) => setFeather(Number(e.target.value))}
                  className="w-full"
                  title="Soften cutout edges on export"
                />
              </div>

              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Edge quality</p>
              <div className="space-y-1.5 mb-4">
                {EDGE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => setEdgePreset(preset.id)}
                    className={`w-full px-2.5 py-2 rounded-lg text-left transition-all border ${
                      edgePreset === preset.id
                        ? 'border-pink-500 bg-pink-50 dark:bg-pink-900/20'
                        : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 hover:border-pink-400'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-gray-900 dark:text-white">{preset.label}</span>
                      <span className="text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-pink-100 dark:bg-pink-900/40 text-pink-700 dark:text-pink-300">{preset.badge}</span>
                    </span>
                    <span className="block text-[10px] text-gray-500 dark:text-gray-400 leading-snug mt-0.5">{preset.desc}</span>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug -mt-2 mb-4">
                Applies when you download — the queued cutout itself is untouched.
              </p>

              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Background</p>
              <div className="grid grid-cols-4 gap-1.5 mb-2">
                {BACKDROP_TYPES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setBackdrop((b) => ({ ...b, type: t.id }))}
                    className={`px-1 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all border ${
                      backdrop.type === t.id
                        ? 'bg-pink-500 border-pink-500 text-white'
                        : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-pink-400'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {backdrop.type === 'color' && (
                <div className="grid grid-cols-2 gap-2 mb-2">
                  {[...BACKDROP_COLORS, STUDIO_GREEN].map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setBackdrop((b) => ({ ...b, type: 'color', color: opt.value }))}
                      className={`px-2 py-2 rounded-lg text-left transition-all border flex items-center gap-2 ${
                        backdrop.color === opt.value
                          ? 'border-pink-500 bg-pink-50 dark:bg-pink-900/20 text-gray-900 dark:text-white'
                          : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-pink-400'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded border border-gray-200 dark:border-gray-700 shrink-0"
                        style={{ backgroundColor: opt.value }}
                      />
                      <span className="text-[10px] font-bold uppercase tracking-wider leading-tight">{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {backdrop.type === 'color' && (
                <label className="flex items-center gap-2 mb-4 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Custom
                  <input
                    type="color"
                    value={backdrop.color}
                    onChange={(e) => setBackdrop((b) => ({ ...b, type: 'color', color: e.target.value }))}
                    className="w-8 h-6 p-0 border-0 bg-transparent cursor-pointer"
                    title="Pick any background colour"
                  />
                  <span className="normal-case tracking-normal text-gray-900 dark:text-white">{backdrop.color}</span>
                </label>
              )}

              {backdrop.type === 'gradient' && (
                <div className="mb-4">
                  <div className="grid grid-cols-2 gap-2 mb-2">
                    {GRADIENT_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        onClick={() => setBackdrop((b) => ({
                          ...b, type: 'gradient',
                          gradientFrom: preset.from, gradientTo: preset.to, gradientType: preset.type,
                        }))}
                        className={`px-2 py-2 rounded-lg text-left transition-all border flex items-center gap-2 ${
                          backdrop.gradientFrom === preset.from && backdrop.gradientTo === preset.to
                            ? 'border-pink-500 bg-pink-50 dark:bg-pink-900/20'
                            : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 hover:border-pink-400'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded border border-gray-200 dark:border-gray-700 shrink-0"
                          style={{ backgroundImage: `linear-gradient(135deg, ${preset.from}, ${preset.to})` }}
                        />
                        <span className="text-[10px] font-bold uppercase tracking-wider leading-tight text-gray-700 dark:text-gray-300">{preset.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <label className="flex items-center gap-1.5 text-[10px] font-bold text-gray-500 dark:text-gray-400">
                      From
                      <input
                        type="color"
                        value={backdrop.gradientFrom}
                        onChange={(e) => setBackdrop((b) => ({ ...b, gradientFrom: e.target.value }))}
                        className="w-8 h-6 p-0 border-0 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-[10px] font-bold text-gray-500 dark:text-gray-400">
                      To
                      <input
                        type="color"
                        value={backdrop.gradientTo}
                        onChange={(e) => setBackdrop((b) => ({ ...b, gradientTo: e.target.value }))}
                        className="w-8 h-6 p-0 border-0 bg-transparent cursor-pointer"
                      />
                    </label>
                    <div className="flex gap-1 ml-auto">
                      {['radial', 'linear'].map((gt) => (
                        <button
                          key={gt}
                          onClick={() => setBackdrop((b) => ({ ...b, gradientType: gt }))}
                          className={`px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider border ${
                            backdrop.gradientType === gt
                              ? 'bg-pink-500 border-pink-500 text-white'
                              : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          {gt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {backdrop.type === 'blur' && (
                <div className="mb-4">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Blur strength</span>
                    <span className="text-[11px] font-bold text-gray-900 dark:text-white">{backdrop.blurAmount}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={1}
                    value={backdrop.blurAmount}
                    onChange={(e) => setBackdrop((b) => ({ ...b, blurAmount: Number(e.target.value) }))}
                    className="w-full"
                    title="Blur the original photo behind the cutout"
                  />
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug mt-1">
                    Blurs your original photo behind the cutout.
                  </p>
                </div>
              )}

              {backdrop.type === 'transparent' && <div className="mb-4" />}

              <div className="mb-4">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Drop shadow</span>
                  <button
                    onClick={() => setShadow((s) => ({ ...s, enabled: !s.enabled }))}
                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider transition-colors ${
                      shadow.enabled
                        ? 'bg-pink-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    {shadow.enabled ? 'On' : 'Off'}
                  </button>
                </div>
                {shadow.enabled && backdrop.type === 'transparent' && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 leading-snug mb-2">
                    Shadow needs a background — pick a colour, gradient or blur above.
                  </p>
                )}
                {shadow.enabled && (
                  <>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Blur</span>
                      <span className="text-[11px] font-bold text-gray-900 dark:text-white">{shadow.blur}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={1}
                      value={shadow.blur}
                      onChange={(e) => setShadow((s) => ({ ...s, blur: Number(e.target.value) }))}
                      className="w-full"
                    />
                    <div className="flex items-center justify-between mb-1 mt-2">
                      <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Opacity</span>
                      <span className="text-[11px] font-bold text-gray-900 dark:text-white">{Math.round(shadow.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={Math.round(shadow.opacity * 100)}
                      onChange={(e) => setShadow((s) => ({ ...s, opacity: Number(e.target.value) / 100 }))}
                      className="w-full"
                    />
                    <div className="flex items-center justify-between mb-1 mt-2">
                      <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Offset</span>
                      <span className="text-[11px] font-bold text-gray-900 dark:text-white">{shadow.offsetY}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      step={1}
                      value={shadow.offsetY}
                      onChange={(e) => setShadow((s) => ({ ...s, offsetY: Number(e.target.value) }))}
                      className="w-full"
                    />
                    <label className="flex items-center gap-2 mt-2 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Colour
                      <input
                        type="color"
                        value={shadow.color}
                        onChange={(e) => setShadow((s) => ({ ...s, color: e.target.value }))}
                        className="w-8 h-6 p-0 border-0 bg-transparent cursor-pointer"
                      />
                      <span className="normal-case tracking-normal text-gray-900 dark:text-white">{shadow.color}</span>
                    </label>
                  </>
                )}
              </div>

              <button
                onClick={runQueue}
                disabled={!queueCount || processing}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-500 text-white text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {processing
                  ? 'Working…'
                  : queueCount
                    ? `Remove BG · ${queueCount} pending`
                    : 'Remove Background'}
              </button>

              {processing && (
                <button
                  onClick={cancelQueue}
                  className="w-full mt-2 px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-700/60 text-red-600 dark:text-red-400 text-xs font-bold uppercase tracking-wider hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex items-center justify-center gap-2"
                >
                  <StopCircle size={14} /> Stop Queue
                </button>
              )}

              {doneCount > 0 && !processing && (
                <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                    <FileImage size={11} /> Download Format
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 mb-3">
                    {DOWNLOAD_FORMATS.map((fmt) => (
                      <button
                        key={fmt.id}
                        onClick={() => setDownloadFormat(fmt.id)}
                        className={`px-2 py-1.5 rounded-lg text-center transition-all border ${
                          downloadFormat === fmt.id
                            ? 'bg-pink-500 border-pink-500 text-white'
                            : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-pink-400'
                        }`}
                      >
                        <p className="text-[11px] font-bold leading-none">{fmt.label}</p>
                        <p className={`text-[9px] mt-0.5 ${downloadFormat === fmt.id ? 'text-pink-100' : 'text-gray-400 dark:text-gray-500'}`}>
                          {fmt.blurb}
                        </p>
                      </button>
                    ))}
                  </div>

                  {downloadFormat !== 'png' && (
                    <div className="mb-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Quality</span>
                        <span className="text-[11px] font-bold text-gray-900 dark:text-white">{downloadQuality}%</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={100}
                        step={1}
                        value={downloadQuality}
                        onChange={(e) => setDownloadQuality(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  )}

                  {!formatHasAlpha(downloadFormat) && (
                    <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug mb-3">
                      JPEG has no transparency — a transparent backdrop exports as white.
                    </p>
                  )}

                  <button
                    onClick={downloadAll}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2"
                  >
                    <Download size={14} />
                    Download All ({doneCount})
                  </button>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">1 credit per image &amp; private:</strong>{' '}
                  IS-Net (ONNX) or BiRefNet (RMBG-1.4) running in your browser. Images never leave your device.
                </p>
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">First run:</strong>{' '}
                  Downloads model weights once (~40 MB IS-Net, ~170 MB BiRefNet — cached for next time).
                </p>
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">Tip:</strong>{' '}
                  Use the studio-green background to drop the cut-out into other editors.
                </p>
              </div>
            </aside>
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>

      {(() => {
        const target = items.find((it) => it.id === refineId);
        if (!target?.resultUrl) return null;
        return (
          <RefineMaskEditor
            originalUrl={target.originalUrl}
            resultUrl={target.resultUrl}
            fileName={target.file?.name || 'image'}
            onSave={handleRefineSave}
            onClose={() => setRefineId(null)}
          />
        );
      })()}
          </div>
  );
}
