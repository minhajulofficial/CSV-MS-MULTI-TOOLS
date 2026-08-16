// Free color vectorizer for microstock contributors.
//
// Vector-Magic-style full-color raster->vector conversion, entirely in the
// browser: k-means color quantization -> background detection -> one contour
// trace per color cluster (marching squares) -> Douglas-Peucker smoothing ->
// optional Catmull-Rom curve smoothing -> multi-color SVG / EPS / PNG.
// No server, no upload, no API key.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, Palette as PaletteIcon, Download, Loader2,
  Trash2, RotateCcw, Eye, FileImage, Layers, Image as ImageIcon,
  CheckCircle2, AlertCircle, X, Package, ZoomIn, ZoomOut, Move,
  Sparkles, Sliders, FileType2, Gauge, Droplets,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { getToolUploadLimit } from '../services/userService';
import {
  loadImageElement,
  drawScaled,
  downloadBlob,
  svgToPngBlob,
  traceColorImageData,
} from '../services/vectorTrace';

const MAX_FILE_BYTES = 25 * 1024 * 1024;

const DEFAULT_OPTS = {
  colors: 8,
  removeBg: true,
  smoothing: 0.5,
  curves: true,
  transparentBg: true,
  bgColor: '#ffffff',
  blur: 0,
  despeckle: 0,
  fillHoles: 0,
};

const FORMATS = [
  { id: 'svg', label: 'SVG', mime: 'image/svg+xml' },
  { id: 'eps', label: 'EPS', mime: 'application/postscript' },
  { id: 'png', label: 'PNG', mime: 'image/png' },
];

function ZoomablePreview({ src, alt, height = 360, busy = false, placeholder }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const wrapRef = useRef(null);
  const dragRef = useRef(null);

  const reset = () => { setZoom(1); setPan({ x: 0, y: 0 }); };

  const onWheel = useCallback((e) => {
    if (!src) return;
    e.preventDefault();
    setZoom((z) => {
      const delta = e.deltaY < 0 ? 0.2 : -0.2;
      return Math.min(8, Math.max(1, +(z + delta).toFixed(2)));
    });
  }, [src]);

  const onPointerDown = (e) => {
    if (zoom <= 1) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({ x: dragRef.current.panX + dx, y: dragRef.current.panY + dy });
  };
  const onPointerUp = (e) => {
    dragRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (_) { /* noop */ }
  };

  return (
    <div className="rounded-xl overflow-hidden bg-[conic-gradient(at_top_left,#eef_25%,#fff_25%_50%,#eef_50%_75%,#fff_75%)] dark:bg-gray-800 relative" style={{ backgroundSize: '20px 20px' }}>
      <div
        ref={wrapRef}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={reset}
        className={`w-full overflow-hidden select-none ${zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'}`}
        style={{ height, touchAction: 'none' }}
      >
        {busy ? (
          <div className="flex items-center justify-center h-full text-gray-500">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : src ? (
          <img
            src={src}
            alt={alt || ''}
            draggable={false}
            className="block w-full h-full object-contain mx-auto pointer-events-none"
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center' }}
          />
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500 text-xs px-4 text-center">
            {placeholder || 'No preview yet.'}
          </div>
        )}
      </div>
      {src && (
        <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-white/90 dark:bg-gray-900/90 backdrop-blur rounded-full border border-gray-200 dark:border-gray-700 px-1 py-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
            className="p-1 rounded-full text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut size={12} />
          </button>
          <input
            type="range"
            min="1"
            max="8"
            step="0.25"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-20 accent-indigo-500"
            aria-label="Zoom"
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(8, +(z + 0.25).toFixed(2)))}
            className="p-1 rounded-full text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn size={12} />
          </button>
          <span className="text-[9px] tabular-nums px-1 text-gray-500 dark:text-gray-400 font-mono">{zoom.toFixed(2)}x</span>
          <button
            type="button"
            onClick={reset}
            className="p-1 rounded-full text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            title="Reset view"
            aria-label="Reset view"
          >
            <RotateCcw size={12} />
          </button>
        </div>
      )}
      {src && zoom > 1 && (
        <div className="absolute top-2 left-2 inline-flex items-center gap-1 bg-white/90 dark:bg-gray-900/90 backdrop-blur rounded-full border border-gray-200 dark:border-gray-700 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 shadow-sm">
          <Move size={10} /> drag to pan
        </div>
      )}
    </div>
  );
}

function PaletteStrip({ layers }) {
  if (!layers || !layers.length) return null;
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1 mb-2">
        <Droplets size={11} /> Vector colors
      </p>
      <div className="flex flex-wrap gap-1.5">
        {layers.map((l, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <span
              className="w-9 h-9 rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm"
              style={{ backgroundColor: l.color.hex }}
              title={`${l.color.hex} · ${(l.coverage * 100).toFixed(1)}% of image`}
            />
            <span className="text-[8px] font-mono text-gray-400">{Math.round(l.coverage * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function QualityPanel({ metrics }) {
  if (!metrics) return null;
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1 mb-2">
        <Gauge size={11} /> Trace details
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
        <div>
          <p className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-0.5">Colors</p>
          <p className="text-[11px] font-bold tabular-nums">{metrics.colors}</p>
        </div>
        <div>
          <p className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-0.5">Shapes</p>
          <p className="text-[11px] font-bold tabular-nums">{metrics.polyCount.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-0.5">Points</p>
          <p className="text-[11px] font-bold tabular-nums">{metrics.pointCount.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-0.5">BG removed</p>
          <p className="text-[11px] font-bold tabular-nums">{metrics.removedBg ? 'Yes' : 'No'}</p>
        </div>
      </div>
    </div>
  );
}

function FormatChecks({ value, onChange, includePng = true }) {
  const list = includePng ? FORMATS : FORMATS.filter((f) => f.id !== 'png');
  return (
    <div className={`flex flex-wrap gap-1.5 ${includePng ? 'mt-1' : ''}`}>
      {list.map((f) => {
        const checked = value.includes(f.id);
        return (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              if (checked) onChange(value.filter((v) => v !== f.id));
              else onChange([...value, f.id]);
            }}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border transition-colors ${
              checked
                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-indigo-400 dark:hover:border-indigo-500'
            }`}
            aria-pressed={checked}
          >
            <FileType2 size={10} /> {f.label}
          </button>
        );
      })}
    </div>
  );
}

function RangeRow({ label, value, setValue, min, max, step, unit, hint, format }) {
  const fmt = format || ((v) => `${v}`);
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          {label}
        </label>
        <span className="text-[11px] tabular-nums text-gray-700 dark:text-gray-200 font-mono">{fmt(value)}{unit ? ` ${unit}` : ''}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
        className="w-full accent-indigo-500"
      />
      {hint && (
        <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{hint}</p>
      )}
    </div>
  );
}

export default function ToolColorVectorizer() {
  const toast = useToast();
  const { settings: siteSettings } = useSiteSettings();
  const maxBatchFiles = getToolUploadLimit(siteSettings, 'colorVectorizer');
  const hasBatchCap = Number.isFinite(maxBatchFiles);
  const fileInputRef = useRef();

  const [imageFile, setImageFile] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [imageData, setImageData] = useState(null);
  const [traceDim, setTraceDim] = useState({ w: 0, h: 0 });

  const [colors, setColors] = useState(DEFAULT_OPTS.colors);
  const [removeBg, setRemoveBg] = useState(DEFAULT_OPTS.removeBg);
  const [smoothing, setSmoothing] = useState(DEFAULT_OPTS.smoothing);
  const [curves, setCurves] = useState(DEFAULT_OPTS.curves);
  const [transparentBg, setTransparentBg] = useState(DEFAULT_OPTS.transparentBg);
  const [bgColor, setBgColor] = useState(DEFAULT_OPTS.bgColor);
  const [blur, setBlur] = useState(DEFAULT_OPTS.blur);
  const [despeckle, setDespeckle] = useState(DEFAULT_OPTS.despeckle);
  const [fillHoles, setFillHoles] = useState(DEFAULT_OPTS.fillHoles);

  const [svgString, setSvgString] = useState('');
  const [epsString, setEpsString] = useState('');
  const [metrics, setMetrics] = useState(null);
  const [layers, setLayers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [exportFormats, setExportFormats] = useState(['svg', 'eps']);
  const [pngScale, setPngScale] = useState(2);

  const [mode, setMode] = useState('single');
  const [batchItems, setBatchItems] = useState([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchDragOver, setBatchDragOver] = useState(false);
  const [batchExportFormats, setBatchExportFormats] = useState(['svg', 'eps']);
  const batchInputRef = useRef();

  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  // Recompute SVG + EPS whenever any knob changes.
  useEffect(() => {
    if (!imageData) return;
    const { w, h } = traceDim;
    if (!w || !h) return;
    setBusy(true);
    const t = setTimeout(() => {
      const out = traceColorImageData(imageData, w, h, {
        colors, removeBg, smoothing, curves, transparentBg, bgColor,
        blur, despeckle, fillHoles, title: imageFile?.name || 'vector',
      });
      setSvgString(out.svgString);
      setEpsString(out.epsString);
      setMetrics(out.metrics);
      setLayers(out.layers);
      setBusy(false);
    }, 30);
    return () => clearTimeout(t);
  }, [imageData, traceDim, colors, removeBg, smoothing, curves, transparentBg, bgColor, blur, despeckle, fillHoles, imageFile]);

  const onPickFile = useCallback(async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Pick an image file (PNG, JPG, or WebP).');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error('File too large (max 25 MB).');
      return;
    }
    setBusy(true);
    try {
      const url = URL.createObjectURL(file);
      const img = await loadImageElement(url);
      const { ctx, w, h } = drawScaled(img);
      const data = ctx.getImageData(0, 0, w, h);
      setImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setImageFile(file);
      setImageData(data);
      setTraceDim({ w, h });
    } catch (err) {
      toast.error(err?.message || 'Could not load this image.');
    } finally {
      setBusy(false);
    }
  }, [toast]);

  const onFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) onPickFile(file);
    e.target.value = '';
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onPickFile(file);
  };

  const clearAll = () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(null);
    setImageFile(null);
    setImageData(null);
    setSvgString('');
    setEpsString('');
    setMetrics(null);
    setLayers([]);
    setTraceDim({ w: 0, h: 0 });
  };

  const baseName = useMemo(
    () => (imageFile?.name || 'vector').replace(/\.[^.]+$/, ''),
    [imageFile],
  );

  const onDownloadOne = useCallback(async (fmt) => {
    if (!svgString) return;
    if (fmt === 'svg') {
      const blob = new Blob([svgString], { type: 'image/svg+xml' });
      downloadBlob(blob, `${baseName}-vector.svg`);
    } else if (fmt === 'eps') {
      const blob = new Blob([epsString], { type: 'application/postscript' });
      downloadBlob(blob, `${baseName}-vector.eps`);
    } else if (fmt === 'png') {
      try {
        const blob = await svgToPngBlob(svgString, traceDim.w, traceDim.h, pngScale, transparentBg);
        downloadBlob(blob, `${baseName}-vector@${pngScale}x.png`);
      } catch (err) {
        toast.error(err?.message || 'Could not export PNG.');
      }
    }
  }, [svgString, epsString, baseName, traceDim, pngScale, transparentBg, toast]);

  const onDownloadSelected = useCallback(async () => {
    if (!exportFormats.length) {
      toast.error('Pick at least one format.');
      return;
    }
    if (exportFormats.length === 1) {
      await onDownloadOne(exportFormats[0]);
      return;
    }
    setBusy(true);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      if (exportFormats.includes('svg')) zip.file(`${baseName}-vector.svg`, svgString);
      if (exportFormats.includes('eps')) zip.file(`${baseName}-vector.eps`, epsString);
      if (exportFormats.includes('png')) {
        const blob = await svgToPngBlob(svgString, traceDim.w, traceDim.h, pngScale, transparentBg);
        zip.file(`${baseName}-vector@${pngScale}x.png`, blob);
      }
      const out = await zip.generateAsync({ type: 'blob' });
      downloadBlob(out, `${baseName}-vector-pack.zip`);
    } catch (err) {
      toast.error(err?.message || 'Could not build the pack.');
    } finally {
      setBusy(false);
    }
  }, [exportFormats, onDownloadOne, baseName, svgString, epsString, traceDim, pngScale, transparentBg, toast]);

  // ---- batch ----
  const traceBatchItem = useCallback((item, opts) => {
    const out = traceColorImageData(item.imageData, item.traceDim.w, item.traceDim.h, {
      ...opts, title: item.name,
    });
    return { ...item, svgString: out.svgString, epsString: out.epsString, metrics: out.metrics, layers: out.layers, status: 'done' };
  }, []);

  const onBatchPickFiles = useCallback(async (files) => {
    const accepted = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!accepted.length) {
      toast.error('Pick image files (PNG, JPG, or WebP).');
      return;
    }
    const oversize = accepted.find((f) => f.size > MAX_FILE_BYTES);
    if (oversize) {
      toast.error(`Skipped "${oversize.name}" — over 25 MB.`);
    }
    let filtered = accepted.filter((f) => f.size <= MAX_FILE_BYTES);
    if (!filtered.length) return;
    if (hasBatchCap) {
      const remaining = Math.max(0, maxBatchFiles - batchItems.length);
      if (remaining <= 0) {
        toast.error(`Batch full (max ${maxBatchFiles}). Remove a file first.`);
        return;
      }
      if (filtered.length > remaining) {
        toast.error(`Only ${remaining} of ${filtered.length} files added (queue limit ${maxBatchFiles}).`);
        filtered = filtered.slice(0, remaining);
      }
    }
    setBatchBusy(true);
    const next = [];
    for (const file of filtered) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const item = {
        id, file, name: file.name, thumbUrl: '',
        imageData: null, traceDim: { w: 0, h: 0 },
        svgString: '', epsString: '', metrics: null, layers: [],
        status: 'queued', error: '',
      };
      try {
        const url = URL.createObjectURL(file);
        const img = await loadImageElement(url);
        const { ctx, w, h } = drawScaled(img);
        const data = ctx.getImageData(0, 0, w, h);
        item.thumbUrl = url;
        item.imageData = data;
        item.traceDim = { w, h };
        const traced = traceBatchItem(item, {
          colors, removeBg, smoothing, curves, transparentBg, bgColor,
          blur, despeckle, fillHoles,
        });
        next.push(traced);
      } catch (err) {
        item.status = 'error';
        item.error = err?.message || 'Failed to load.';
        next.push(item);
      }
    }
    setBatchItems((prev) => [...prev, ...next]);
    setBatchBusy(false);
  }, [toast, colors, removeBg, smoothing, curves, transparentBg, bgColor, blur, despeckle, fillHoles, traceBatchItem, hasBatchCap, maxBatchFiles, batchItems.length]);

  // Re-trace every batch item whenever shared knobs change.
  useEffect(() => {
    if (!batchItems.length) return;
    let cancelled = false;
    (async () => {
      const updated = batchItems.map((item) => {
        if (!item.imageData) return item;
        const out = traceColorImageData(item.imageData, item.traceDim.w, item.traceDim.h, {
          colors, removeBg, smoothing, curves, transparentBg, bgColor,
          blur, despeckle, fillHoles, title: item.name,
        });
        return { ...item, svgString: out.svgString, epsString: out.epsString, metrics: out.metrics, layers: out.layers, status: 'done' };
      });
      if (!cancelled) setBatchItems(updated);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colors, removeBg, smoothing, curves, transparentBg, bgColor, blur, despeckle, fillHoles]);

  const onBatchFileChange = (e) => {
    const files = e.target.files;
    if (files?.length) onBatchPickFiles(files);
    e.target.value = '';
  };

  const onBatchDrop = (e) => {
    e.preventDefault();
    setBatchDragOver(false);
    const files = e.dataTransfer.files;
    if (files?.length) onBatchPickFiles(files);
  };

  const onBatchRemoveItem = (id) => {
    setBatchItems((prev) => {
      const found = prev.find((p) => p.id === id);
      if (found?.thumbUrl) URL.revokeObjectURL(found.thumbUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const clearBatch = () => {
    batchItems.forEach((item) => {
      if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
    });
    setBatchItems([]);
  };

  const onBatchDownloadOne = async (item, fmt) => {
    if (item.status !== 'done') return;
    const base = item.name.replace(/\.[^.]+$/, '');
    if (fmt === 'svg') {
      downloadBlob(new Blob([item.svgString], { type: 'image/svg+xml' }), `${base}-vector.svg`);
    } else if (fmt === 'eps') {
      downloadBlob(new Blob([item.epsString], { type: 'application/postscript' }), `${base}-vector.eps`);
    } else if (fmt === 'png') {
      try {
        const blob = await svgToPngBlob(item.svgString, item.traceDim.w, item.traceDim.h, pngScale, transparentBg);
        downloadBlob(blob, `${base}-vector@${pngScale}x.png`);
      } catch (err) {
        toast.error(err?.message || 'Could not export PNG.');
      }
    }
  };

  const onBatchDownloadZip = async () => {
    const ready = batchItems.filter((i) => i.status === 'done' && i.svgString);
    if (!ready.length) {
      toast.error('Nothing to download yet.');
      return;
    }
    if (!batchExportFormats.length) {
      toast.error('Pick at least one format for the ZIP.');
      return;
    }
    setBatchBusy(true);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const used = new Map();
      for (const item of ready) {
        const base = item.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_\-. ]/g, '_').slice(0, 80) || 'vector';
        const count = (used.get(base) || 0) + 1;
        used.set(base, count);
        const stem = count === 1 ? base : `${base}-${count}`;
        if (batchExportFormats.includes('svg')) zip.file(`${stem}-vector.svg`, item.svgString);
        if (batchExportFormats.includes('eps')) zip.file(`${stem}-vector.eps`, item.epsString);
        if (batchExportFormats.includes('png')) {
          // eslint-disable-next-line no-await-in-loop
          const blob = await svgToPngBlob(item.svgString, item.traceDim.w, item.traceDim.h, pngScale, transparentBg);
          zip.file(`${stem}-vector@${pngScale}x.png`, blob);
        }
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      downloadBlob(blob, `vectors-batch-${ts}.zip`);
    } catch (err) {
      toast.error(err?.message || 'Could not build the ZIP.');
    } finally {
      setBatchBusy(false);
    }
  };

  const batchReadyCount = useMemo(
    () => batchItems.filter((i) => i.status === 'done').length,
    [batchItems],
  );

  const svgPreviewSrc = useMemo(() => {
    if (!svgString) return null;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svgString)}`;
  }, [svgString]);

  const onResetAll = () => {
    setColors(DEFAULT_OPTS.colors);
    setRemoveBg(DEFAULT_OPTS.removeBg);
    setSmoothing(DEFAULT_OPTS.smoothing);
    setCurves(DEFAULT_OPTS.curves);
    setTransparentBg(DEFAULT_OPTS.transparentBg);
    setBgColor(DEFAULT_OPTS.bgColor);
    setBlur(DEFAULT_OPTS.blur);
    setDespeckle(DEFAULT_OPTS.despeckle);
    setFillHoles(DEFAULT_OPTS.fillHoles);
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('colorVectorizer') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/tools/generator" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-400 to-orange-500 text-white flex items-center justify-center shadow-lg shrink-0">
              <PaletteIcon size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Color Vectorizer</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Turn any photo into a clean, multi-color vector — automatic color quantization, background removal
                and smooth curve tracing, like a desktop vector-magic tool. Download as SVG, EPS or PNG, fully in your browser.
              </p>
            </div>
          </header>

          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-gray-100 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-800 mb-5">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors ${
                mode === 'single'
                  ? 'bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-300 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <ImageIcon size={12} /> Single image
            </button>
            <button
              type="button"
              onClick={() => setMode('batch')}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors ${
                mode === 'batch'
                  ? 'bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-300 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Layers size={12} /> Batch (multiple)
              {batchItems.length > 0 && (
                <span className="ml-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-500 text-white text-[9px] tabular-nums">
                  {batchItems.length}
                </span>
              )}
            </button>
          </div>

          {mode === 'single' && !imageUrl ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={`w-full min-h-[280px] md:min-h-[360px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors ${
                dragOver
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20'
                  : 'border-gray-200 dark:border-gray-700 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-400 to-orange-500 text-white flex items-center justify-center mb-3 shadow-md">
                <Upload size={22} />
              </div>
              <p className="text-sm font-bold mb-1">Drop a photo or click to browse</p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                PNG, JPG, or WebP · up to 25 MB · processed locally · auto color-quantized + background removed
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={onFileChange}
                className="hidden"
              />
            </button>
          ) : mode === 'single' ? (
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5">
              <div className="space-y-4">
                <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold flex items-center gap-1.5 min-w-0 flex-1">
                      <FileImage size={12} className="text-indigo-500 shrink-0" />
                      <span className="truncate">{imageFile?.name}</span>
                    </p>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        <Upload size={11} /> Replace
                      </button>
                      <button
                        onClick={clearAll}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        <Trash2 size={11} /> Clear
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={onFileChange}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5 flex items-center gap-1">
                        <Eye size={10} /> Original
                      </p>
                      <ZoomablePreview src={imageUrl} alt={imageFile?.name || 'Source'} height={320} />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5 flex items-center gap-1">
                        <PaletteIcon size={10} /> Color vector
                      </p>
                      <ZoomablePreview
                        src={svgPreviewSrc}
                        alt="Traced color vector"
                        height={320}
                        busy={busy}
                        placeholder="Vectorizing…"
                      />
                    </div>
                  </div>
                </div>

                <QualityPanel metrics={metrics} />
                <PaletteStrip layers={layers} />
              </div>

              <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 space-y-4 lg:sticky lg:top-[72px] h-fit">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1">
                  <Sparkles size={11} /> Cleanup
                </p>
                <RangeRow
                  label="Denoise (blur)"
                  value={blur}
                  setValue={setBlur}
                  min={0} max={6} step={1} unit="px"
                  hint="Smooths grainy edges before color quantization."
                />
                <RangeRow
                  label="Despeckle"
                  value={despeckle}
                  setValue={setDespeckle}
                  min={0} max={400} step={5} unit="px²"
                  hint="Drops tiny floating specks under this area."
                />
                <RangeRow
                  label="Fill holes"
                  value={fillHoles}
                  setValue={setFillHoles}
                  min={0} max={400} step={5} unit="px²"
                  hint="Closes interior holes smaller than this area."
                />

                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <Sliders size={11} /> Trace
                </p>
                <RangeRow
                  label="Color count"
                  value={colors}
                  setValue={setColors}
                  min={2} max={24} step={1} unit=""
                  format={(v) => `${v} colors`}
                  hint="How many distinct colors the image is reduced to."
                />
                <RangeRow
                  label="Smoothing"
                  value={smoothing}
                  setValue={setSmoothing}
                  min={0} max={3} step={0.1} unit="px"
                  format={(v) => v.toFixed(1)}
                  hint="Higher = fewer points, cleaner curves."
                />

                <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                  <span className="text-[11px] font-bold">Smooth curves (Catmull-Rom)</span>
                  <input
                    type="checkbox"
                    checked={curves}
                    onChange={(e) => setCurves(e.target.checked)}
                    className="accent-indigo-500"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                  <span className="text-[11px] font-bold">Remove background</span>
                  <input
                    type="checkbox"
                    checked={removeBg}
                    onChange={(e) => setRemoveBg(e.target.checked)}
                    className="accent-indigo-500"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                  <span className="text-[11px] font-bold">Transparent background</span>
                  <input
                    type="checkbox"
                    checked={transparentBg}
                    onChange={(e) => setTransparentBg(e.target.checked)}
                    className="accent-indigo-500"
                  />
                </label>

                {!transparentBg && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                      Background color
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={bgColor}
                        onChange={(e) => setBgColor(e.target.value)}
                        className="w-9 h-9 rounded-lg border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer"
                      />
                      <input
                        type="text"
                        value={bgColor}
                        onChange={(e) => setBgColor(e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-mono"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1">
                    <Download size={11} /> Export
                  </p>
                  <FormatChecks value={exportFormats} onChange={setExportFormats} />
                  {exportFormats.includes('png') && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        PNG scale
                      </label>
                      <select
                        value={pngScale}
                        onChange={(e) => setPngScale(Number(e.target.value))}
                        className="text-[11px] px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 font-mono"
                      >
                        {[1, 2, 3, 4].map((s) => <option key={s} value={s}>{s}x</option>)}
                      </select>
                    </div>
                  )}
                  <button
                    onClick={onDownloadSelected}
                    disabled={!svgString || !exportFormats.length || busy}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-br from-rose-500 to-orange-600 hover:from-rose-600 hover:to-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[11px] font-bold uppercase tracking-wider shadow-md transition-all"
                  >
                    {busy ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                    {exportFormats.length > 1 ? `Download ${exportFormats.length}-format pack` : `Download ${exportFormats[0]?.toUpperCase() || ''}`}
                  </button>
                  <button
                    onClick={onResetAll}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-gray-400 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 transition-colors"
                  >
                    <RotateCcw size={11} /> Reset settings
                  </button>
                </div>
              </aside>
            </div>
          ) : (
            <BatchPanel
              items={batchItems}
              busy={batchBusy}
              dragOver={batchDragOver}
              setDragOver={setBatchDragOver}
              onDrop={onBatchDrop}
              onPickClick={() => batchInputRef.current?.click()}
              onFileChange={onBatchFileChange}
              onRemove={onBatchRemoveItem}
              onClearAll={clearBatch}
              onDownloadOne={onBatchDownloadOne}
              onDownloadZip={onBatchDownloadZip}
              readyCount={batchReadyCount}
              fileInputRef={batchInputRef}
              colors={colors}
              setColors={setColors}
              removeBg={removeBg}
              setRemoveBg={setRemoveBg}
              smoothing={smoothing}
              setSmoothing={setSmoothing}
              curves={curves}
              setCurves={setCurves}
              transparentBg={transparentBg}
              setTransparentBg={setTransparentBg}
              bgColor={bgColor}
              setBgColor={setBgColor}
              blur={blur}
              setBlur={setBlur}
              despeckle={despeckle}
              setDespeckle={setDespeckle}
              fillHoles={fillHoles}
              setFillHoles={setFillHoles}
              exportFormats={batchExportFormats}
              setExportFormats={setBatchExportFormats}
              pngScale={pngScale}
              setPngScale={setPngScale}
              onResetAll={onResetAll}
            />
          )}

          <section className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">Vector-Magic-style color tracing</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                k-means color quantization + per-color marching-squares contours + optional smooth curves. Multi-color SVG/EPS output, fully in your browser.
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">Automatic background removal</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Detects the dominant border color and drops it, leaving a clean subject with transparent background — ideal for logos and icons.
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">Live preview, batch ZIP</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Zoom &amp; pan the preview, watch colors and metrics react in real time, then bundle dozens of vectors into a ZIP.
              </p>
            </div>
          </section>
        </div>
        <Footer />
      </main>
    </div>
  );
}

function BatchPanel({
  items, busy, dragOver, setDragOver, onDrop, onPickClick, onFileChange,
  onRemove, onClearAll, onDownloadOne, onDownloadZip, readyCount, fileInputRef,
  colors, setColors, removeBg, setRemoveBg, smoothing, setSmoothing,
  curves, setCurves, transparentBg, setTransparentBg, bgColor, setBgColor,
  blur, setBlur, despeckle, setDespeckle, fillHoles, setFillHoles,
  exportFormats, setExportFormats, pngScale, setPngScale, onResetAll,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5">
      <div className="space-y-4">
        <button
          type="button"
          onClick={onPickClick}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={`w-full min-h-[140px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 py-6 transition-colors ${
            dragOver
              ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20'
              : 'border-gray-200 dark:border-gray-700 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
          }`}
        >
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-400 to-orange-500 text-white flex items-center justify-center mb-2 shadow-md">
            <Layers size={20} />
          </div>
          <p className="text-sm font-bold mb-1">Drop multiple photos or click to browse</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
            PNG, JPG, or WebP · up to 25 MB each · everything traced locally · auto color-quantized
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

        {items.length > 0 && (
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <Layers size={12} className="text-indigo-500" />
                {items.length} image{items.length === 1 ? '' : 's'} · {readyCount} ready
              </p>
              <div className="flex gap-1.5">
                <button
                  onClick={onPickClick}
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <Upload size={11} /> Add more
                </button>
                <button
                  onClick={onClearAll}
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                >
                  <Trash2 size={11} /> Clear all
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {items.map((item) => {
                const previewSrc = item.svgString
                  ? `data:image/svg+xml;utf8,${encodeURIComponent(item.svgString)}`
                  : null;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/40 p-3 flex flex-col"
                  >
                    <div className="flex items-start gap-2 mb-2">
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shrink-0">
                        {item.thumbUrl ? (
                          <img src={item.thumbUrl} alt={item.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-400">
                            <ImageIcon size={16} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold truncate" title={item.name}>{item.name}</p>
                        <div className="flex items-center gap-1 mt-1 text-[10px] flex-wrap">
                          {item.status === 'done' && (
                            <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400">
                              <CheckCircle2 size={10} /> Ready
                            </span>
                          )}
                          {item.status === 'done' && item.metrics && (
                            <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300 font-bold tabular-nums">
                              <Droplets size={10} /> {item.metrics.colors} colors
                            </span>
                          )}
                          {item.status === 'error' && (
                            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                              <AlertCircle size={10} /> {item.error || 'Error'}
                            </span>
                          )}
                          {item.status === 'queued' && (
                            <span className="inline-flex items-center gap-1 text-gray-500">
                              <Loader2 size={10} className="animate-spin" /> Tracing…
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => onRemove(item.id)}
                        className="p-1 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                        title="Remove"
                      >
                        <X size={12} />
                      </button>
                    </div>

                    <div className="mb-2 aspect-square">
                      <ZoomablePreview src={previewSrc} alt={`${item.name} vector`} height={'100%'} />
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 mt-auto">
                      <button
                        onClick={() => onDownloadOne(item, 'svg')}
                        disabled={item.status !== 'done'}
                        className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-indigo-500 hover:bg-indigo-600 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        SVG
                      </button>
                      <button
                        onClick={() => onDownloadOne(item, 'eps')}
                        disabled={item.status !== 'done'}
                        className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border border-gray-300 dark:border-gray-600 hover:border-indigo-400 dark:hover:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        EPS
                      </button>
                      <button
                        onClick={() => onDownloadOne(item, 'png')}
                        disabled={item.status !== 'done'}
                        className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border border-gray-300 dark:border-gray-600 hover:border-indigo-400 dark:hover:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        PNG
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 space-y-4 lg:sticky lg:top-[72px] h-fit">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 -mb-2">
          Shared settings
        </p>
        <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
          Settings below apply to every image in the batch and re-trace live.
        </p>

        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1 pt-2 border-t border-gray-100 dark:border-gray-800">
          <Sparkles size={11} /> Cleanup
        </p>
        <RangeRow label="Denoise (blur)" value={blur} setValue={setBlur} min={0} max={6} step={1} unit="px" />
        <RangeRow label="Despeckle" value={despeckle} setValue={setDespeckle} min={0} max={400} step={5} unit="px²" />
        <RangeRow label="Fill holes" value={fillHoles} setValue={setFillHoles} min={0} max={400} step={5} unit="px²" />

        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1 pt-2 border-t border-gray-100 dark:border-gray-800">
          <Sliders size={11} /> Trace
        </p>
        <RangeRow label="Color count" value={colors} setValue={setColors} min={2} max={24} step={1} format={(v) => `${v} colors`} />
        <RangeRow label="Smoothing" value={smoothing} setValue={setSmoothing} min={0} max={3} step={0.1} unit="px" format={(v) => v.toFixed(1)} />

        <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
          <span className="text-[11px] font-bold">Smooth curves (Catmull-Rom)</span>
          <input
            type="checkbox"
            checked={curves}
            onChange={(e) => setCurves(e.target.checked)}
            className="accent-indigo-500"
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
          <span className="text-[11px] font-bold">Remove background</span>
          <input
            type="checkbox"
            checked={removeBg}
            onChange={(e) => setRemoveBg(e.target.checked)}
            className="accent-indigo-500"
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
          <span className="text-[11px] font-bold">Transparent background</span>
          <input
            type="checkbox"
            checked={transparentBg}
            onChange={(e) => setTransparentBg(e.target.checked)}
            className="accent-indigo-500"
          />
        </label>

        {!transparentBg && (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
              Background color
            </p>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-9 h-9 rounded-lg border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-mono"
              />
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1">
            <Package size={11} /> ZIP formats
          </p>
          <FormatChecks value={exportFormats} onChange={setExportFormats} />
          {exportFormats.includes('png') && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                PNG scale
              </label>
              <select
                value={pngScale}
                onChange={(e) => setPngScale(Number(e.target.value))}
                className="text-[11px] px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 font-mono"
              >
                {[1, 2, 3, 4].map((s) => <option key={s} value={s}>{s}x</option>)}
              </select>
            </div>
          )}
          <button
            onClick={onDownloadZip}
            disabled={!readyCount || busy || !exportFormats.length}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-br from-rose-500 to-orange-600 hover:from-rose-600 hover:to-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[11px] font-bold uppercase tracking-wider shadow-md transition-all"
          >
            {busy ? <Loader2 size={12} className="animate-spin" /> : <Package size={12} />}
            Download ZIP ({readyCount})
          </button>
          <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
            Bundles selected formats for every ready image into one ZIP.
          </p>
          <button
            onClick={onResetAll}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-gray-400 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 transition-colors"
          >
            <RotateCcw size={11} /> Reset settings
          </button>
        </div>
      </aside>
    </div>
  );
}