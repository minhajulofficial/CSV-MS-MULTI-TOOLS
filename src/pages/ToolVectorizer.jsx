// Free B&W silhouette vectorizer for microstock contributors.
//
// Loads an image entirely client-side, converts it to a binary mask
// (luminance threshold + optional invert), traces contours via a small
// marching-squares implementation, and emits a clean SVG with a single
// black fill and transparent background. No server upload, no API key,
// no signup.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, Scissors, Download, Loader2, Wand2,
  Trash2, RotateCcw, Eye, FileImage, Layers, Image as ImageIcon,
  CheckCircle2, AlertCircle, X, Package,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TRACE_DIM = 1200; // longest side after downscale, keeps SVG fast

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Marching-squares segment table. Cell corners are TL,TR,BR,BL packed
// into a 4-bit code (TL=8, TR=4, BR=2, BL=1). Each segment lists the
// edges crossed (0=top, 1=right, 2=bottom, 3=left) ordered so the ON
// region sits on the right of the walk direction (screen y-down).
const SEGMENT_TABLE = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[1, 0]],
  [[1, 0], [3, 2]], // saddle
  [[2, 0]],
  [[3, 0]],
  [[0, 3]],
  [[0, 2]],
  [[0, 3], [2, 1]], // saddle
  [[0, 1]],
  [[1, 3]],
  [[1, 2]],
  [[2, 3]],
  [],
];

// Map an edge index of cell (cx, cy) to its midpoint in a 2x integer
// grid so coordinates are unique and exact.
function edgeMidpoint(cx, cy, edge) {
  switch (edge) {
    case 0: return [cx * 2 + 1, cy * 2];
    case 1: return [cx * 2 + 2, cy * 2 + 1];
    case 2: return [cx * 2 + 1, cy * 2 + 2];
    default: return [cx * 2, cy * 2 + 1];
  }
}

function imageDataToBinary(imageData, threshold, invert) {
  const { data, width, height } = imageData;
  const out = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const a = data[i + 3];
    let on;
    if (a < 128) {
      on = false;
    } else {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      on = lum < threshold;
    }
    if (invert) on = !on;
    out[p] = on ? 1 : 0;
  }
  return out;
}

function otsuThreshold(imageData) {
  const { data } = imageData;
  const hist = new Array(256).fill(0);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    hist[lum] += 1;
    total += 1;
  }
  if (!total) return 128;
  let sumAll = 0;
  for (let i = 0; i < 256; i += 1) sumAll += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 128;
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxVar) {
      maxVar = between;
      threshold = t;
    }
  }
  return threshold;
}

function tracePolygons(mask, w, h) {
  const get = (x, y) => ((x < 0 || y < 0 || x >= w || y >= h) ? 0 : mask[y * w + x]);
  const segments = [];
  const fromMap = new Map();

  for (let cy = -1; cy < h; cy += 1) {
    for (let cx = -1; cx < w; cx += 1) {
      const tl = get(cx, cy);
      const tr = get(cx + 1, cy);
      const br = get(cx + 1, cy + 1);
      const bl = get(cx, cy + 1);
      const code = tl * 8 + tr * 4 + br * 2 + bl;
      const segs = SEGMENT_TABLE[code];
      for (const [from, to] of segs) {
        const fromPt = edgeMidpoint(cx, cy, from);
        const toPt = edgeMidpoint(cx, cy, to);
        const idx = segments.length;
        segments.push({ from: fromPt, to: toPt });
        const key = `${fromPt[0]},${fromPt[1]}`;
        const list = fromMap.get(key);
        if (list) list.push(idx);
        else fromMap.set(key, [idx]);
      }
    }
  }

  const used = new Uint8Array(segments.length);
  const polygons = [];
  for (let i = 0; i < segments.length; i += 1) {
    if (used[i]) continue;
    const polygon = [];
    let curIdx = i;
    let safety = 0;
    while (curIdx !== undefined && !used[curIdx] && safety < segments.length + 1) {
      used[curIdx] = 1;
      const seg = segments[curIdx];
      polygon.push(seg.from);
      const key = `${seg.to[0]},${seg.to[1]}`;
      const candidates = fromMap.get(key) || [];
      curIdx = candidates.find((j) => !used[j]);
      safety += 1;
    }
    if (polygon.length >= 3) polygons.push(polygon);
  }
  return polygons;
}

function pointToLineDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const tc = Math.max(0, Math.min(1, t));
  const cx = a[0] + tc * dx;
  const cy = a[1] + tc * dy;
  return Math.hypot(p[0] - cx, p[1] - cy);
}

function douglasPeucker(points, epsilon) {
  if (points.length < 3 || epsilon <= 0) return points;
  let maxDist = 0;
  let maxIdx = 0;
  const a = points[0];
  const b = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = pointToLineDist(points[i], a, b);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = douglasPeucker(points.slice(0, maxIdx + 1), epsilon);
    const right = douglasPeucker(points.slice(maxIdx), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}

function polygonsToSvgPath(polygons, simplifyTolerance) {
  return polygons
    .map((poly) => {
      let pts = poly.map(([x, y]) => [x * 0.5, y * 0.5]);
      if (simplifyTolerance > 0) pts = douglasPeucker(pts, simplifyTolerance);
      if (pts.length < 3) return '';
      return pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`)
        .join(' ') + ' Z';
    })
    .filter(Boolean)
    .join(' ');
}

function buildSvgString({ pathData, width, height, color, transparentBg, bgColor }) {
  const bg = transparentBg
    ? ''
    : `<rect width="${width}" height="${height}" fill="${bgColor}"/>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${bg}<path d="${pathData}" fill="${color}" fill-rule="evenodd"/></svg>`;
}

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return [0, 0, 0];
  return [
    parseInt(m[1], 16) / 255,
    parseInt(m[2], 16) / 255,
    parseInt(m[3], 16) / 255,
  ];
}

// PostScript origin sits at the bottom-left, SVG at the top-left, so
// every y is flipped against the bounding box. Even-odd fill matches
// SVG fill-rule="evenodd" so nested polygons render as holes.
function polygonsToEpsCommands(polygons, simplifyTolerance, height) {
  const lines = [];
  for (const poly of polygons) {
    let pts = poly.map(([x, y]) => [x * 0.5, y * 0.5]);
    if (simplifyTolerance > 0) pts = douglasPeucker(pts, simplifyTolerance);
    if (pts.length < 3) continue;
    pts.forEach((p, i) => {
      const x = p[0].toFixed(2);
      const y = (height - p[1]).toFixed(2);
      lines.push(`${x} ${y} ${i === 0 ? 'moveto' : 'lineto'}`);
    });
    lines.push('closepath');
  }
  return lines.join('\n');
}

function buildEpsString({ polygons, simplifyTolerance, width, height, color, transparentBg, bgColor, title }) {
  const [r, g, b] = hexToRgb(color);
  const safeTitle = (title || 'silhouette').replace(/[()\\]/g, '_').slice(0, 80);
  const date = new Date().toISOString();
  const pathCmds = polygonsToEpsCommands(polygons, simplifyTolerance, height);
  let bg = '';
  if (!transparentBg) {
    const [br, bg2, bb] = hexToRgb(bgColor);
    bg = `${br.toFixed(3)} ${bg2.toFixed(3)} ${bb.toFixed(3)} setrgbcolor\n0 0 ${width} ${height} rectfill\n`;
  }
  return `%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 ${width} ${height}
%%HiResBoundingBox: 0 0 ${width} ${height}
%%Creator: CSV Tree Vectorizer (csvtree.pro.bd)
%%Title: ${safeTitle}
%%CreationDate: ${date}
%%LanguageLevel: 2
%%Pages: 1
%%EndComments
%%Page: 1 1
gsave
${bg}${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} setrgbcolor
newpath
${pathCmds}
eofill
grestore
showpage
%%EOF
`;
}

// Run the full trace pipeline on already-decoded ImageData and return
// everything callers need (mask polygons + serialized SVG + EPS).
function traceImageData(imageData, w, h, opts) {
  const {
    threshold, invert, smoothing, color, transparentBg, bgColor, title,
  } = opts;
  const mask = imageDataToBinary(imageData, threshold, invert);
  const polygons = tracePolygons(mask, w, h);
  const pathData = polygonsToSvgPath(polygons, smoothing);
  const svgString = buildSvgString({
    pathData, width: w, height: h, color, transparentBg, bgColor,
  });
  const epsString = buildEpsString({
    polygons, simplifyTolerance: smoothing, width: w, height: h,
    color, transparentBg, bgColor, title,
  });
  return { polygons, svgString, epsString };
}

// Resize an HTMLImageElement onto a canvas capped at MAX_TRACE_DIM.
function drawScaled(img) {
  const longest = Math.max(img.naturalWidth, img.naturalHeight);
  const scale = longest > MAX_TRACE_DIM ? MAX_TRACE_DIM / longest : 1;
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx, w, h, scale };
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ToolVectorizer() {
  const toast = useToast();
  const fileInputRef = useRef();

  const [imageFile, setImageFile] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [imageData, setImageData] = useState(null);
  const [traceDim, setTraceDim] = useState({ w: 0, h: 0 });

  const [threshold, setThreshold] = useState(128);
  const [invert, setInvert] = useState(false);
  const [smoothing, setSmoothing] = useState(0.6);
  const [color, setColor] = useState('#0a1a0f');
  const [transparentBg, setTransparentBg] = useState(true);
  const [bgColor, setBgColor] = useState('#ffffff');

  const [svgString, setSvgString] = useState('');
  const [epsString, setEpsString] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [mode, setMode] = useState('single');
  const [batchItems, setBatchItems] = useState([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchDragOver, setBatchDragOver] = useState(false);
  const batchInputRef = useRef();

  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  // Recompute SVG + EPS whenever knobs change.
  useEffect(() => {
    if (!imageData) return;
    const { w, h } = traceDim;
    if (!w || !h) return;
    const out = traceImageData(imageData, w, h, {
      threshold, invert, smoothing, color, transparentBg, bgColor,
      title: imageFile?.name || 'silhouette',
    });
    setSvgString(out.svgString);
    setEpsString(out.epsString);
  }, [imageData, traceDim, threshold, invert, smoothing, color, transparentBg, bgColor, imageFile]);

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
      const auto = otsuThreshold(data);
      setImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setImageFile(file);
      setImageData(data);
      setTraceDim({ w, h });
      setThreshold(auto);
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

  const onAutoThreshold = () => {
    if (!imageData) return;
    setThreshold(otsuThreshold(imageData));
  };

  const clearAll = () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(null);
    setImageFile(null);
    setImageData(null);
    setSvgString('');
    setEpsString('');
    setTraceDim({ w: 0, h: 0 });
  };

  const baseName = useMemo(
    () => (imageFile?.name || 'silhouette').replace(/\.[^.]+$/, ''),
    [imageFile],
  );

  const onDownloadSvg = () => {
    if (!svgString) return;
    const blob = new Blob([svgString], { type: 'image/svg+xml' });
    downloadBlob(blob, `${baseName}-silhouette.svg`);
  };

  const onDownloadEps = () => {
    if (!epsString) return;
    const blob = new Blob([epsString], { type: 'application/postscript' });
    downloadBlob(blob, `${baseName}-silhouette.eps`);
  };

  const traceBatchItem = useCallback(async (item, opts) => {
    const { threshold: t, invert: inv, smoothing: sm, color: col, transparentBg: tr, bgColor: bgc } = opts;
    const out = traceImageData(item.imageData, item.traceDim.w, item.traceDim.h, {
      threshold: t, invert: inv, smoothing: sm, color: col,
      transparentBg: tr, bgColor: bgc, title: item.name,
    });
    return { ...item, svgString: out.svgString, epsString: out.epsString, status: 'done' };
  }, []);

  const onBatchPickFiles = useCallback(async (files) => {
    const accepted = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!accepted.length) {
      toast.error('Pick image files (PNG, JPG, or WebP).');
      return;
    }
    const oversize = accepted.find((f) => f.size > MAX_FILE_BYTES);
    if (oversize) {
      toast.error(`Skipped "${oversize.name}" — over 25 MB. Try smaller files.`);
    }
    const filtered = accepted.filter((f) => f.size <= MAX_FILE_BYTES);
    if (!filtered.length) return;
    setBatchBusy(true);
    const next = [];
    for (const file of filtered) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const item = {
        id,
        file,
        name: file.name,
        thumbUrl: '',
        imageData: null,
        traceDim: { w: 0, h: 0 },
        autoThreshold: 128,
        svgString: '',
        epsString: '',
        status: 'queued',
        error: '',
      };
      try {
        const url = URL.createObjectURL(file);
        const img = await loadImageElement(url);
        const { ctx, w, h } = drawScaled(img);
        const data = ctx.getImageData(0, 0, w, h);
        const auto = otsuThreshold(data);
        item.thumbUrl = url;
        item.imageData = data;
        item.traceDim = { w, h };
        item.autoThreshold = auto;
        const traced = await traceBatchItem(item, {
          threshold: auto, invert, smoothing, color, transparentBg, bgColor,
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
  }, [toast, invert, smoothing, color, transparentBg, bgColor, traceBatchItem]);

  // Re-trace every batch item whenever shared knobs change. Auto-threshold
  // per item is preserved so each photo keeps its Otsu starting point.
  useEffect(() => {
    if (!batchItems.length) return;
    let cancelled = false;
    (async () => {
      const updated = await Promise.all(batchItems.map(async (item) => {
        if (!item.imageData) return item;
        const out = traceImageData(item.imageData, item.traceDim.w, item.traceDim.h, {
          threshold: item.autoThreshold,
          invert, smoothing, color, transparentBg, bgColor, title: item.name,
        });
        return { ...item, svgString: out.svgString, epsString: out.epsString, status: 'done' };
      }));
      if (!cancelled) setBatchItems(updated);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invert, smoothing, color, transparentBg, bgColor]);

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

  const onBatchDownloadOne = (item, kind) => {
    if (kind === 'svg' && item.svgString) {
      const base = item.name.replace(/\.[^.]+$/, '');
      const blob = new Blob([item.svgString], { type: 'image/svg+xml' });
      downloadBlob(blob, `${base}-silhouette.svg`);
    } else if (kind === 'eps' && item.epsString) {
      const base = item.name.replace(/\.[^.]+$/, '');
      const blob = new Blob([item.epsString], { type: 'application/postscript' });
      downloadBlob(blob, `${base}-silhouette.eps`);
    }
  };

  const onBatchDownloadZip = async () => {
    const ready = batchItems.filter((i) => i.status === 'done' && i.svgString && i.epsString);
    if (!ready.length) {
      toast.error('Nothing to download yet.');
      return;
    }
    setBatchBusy(true);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const used = new Map();
      ready.forEach((item) => {
        const base = item.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_\-. ]/g, '_').slice(0, 80) || 'silhouette';
        const count = (used.get(base) || 0) + 1;
        used.set(base, count);
        const stem = count === 1 ? base : `${base}-${count}`;
        zip.file(`${stem}-silhouette.svg`, item.svgString);
        zip.file(`${stem}-silhouette.eps`, item.epsString);
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      downloadBlob(blob, `silhouettes-batch-${ts}.zip`);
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

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('vectorizer') || {})} />
      <Topbar hideSidebarToggle sidebarCollapsed onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-400 to-purple-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Scissors size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">B&amp;W Silhouette Vectorizer</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Drop a photo and trace it into a clean black &amp; white silhouette — download as SVG <em>or</em> EPS, perfect for microstock submission.
                Runs entirely in your browser. Your image never leaves your device.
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
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-400 to-purple-600 text-white flex items-center justify-center mb-3 shadow-md">
                <Upload size={22} />
              </div>
              <p className="text-sm font-bold mb-1">Drop a photo or click to browse</p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                PNG, JPG, or WebP · up to 25 MB · processed locally · auto-threshold (Otsu) on load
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
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">
              <div className="space-y-4">
                <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold truncate flex items-center gap-1.5">
                      <FileImage size={12} className="text-indigo-500" />
                      {imageFile?.name}
                    </p>
                    <div className="flex gap-1.5">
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
                      <div className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800">
                        <img
                          src={imageUrl}
                          alt={imageFile?.name || 'Source'}
                          className="block w-full h-auto max-h-[360px] object-contain mx-auto"
                        />
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5 flex items-center gap-1">
                        <Scissors size={10} /> SVG silhouette
                      </p>
                      <div
                        className="rounded-xl overflow-hidden bg-[conic-gradient(at_top_left,#eef_25%,#fff_25%_50%,#eef_50%_75%,#fff_75%)] dark:bg-gray-800"
                        style={{ backgroundSize: '20px 20px' }}
                      >
                        {busy ? (
                          <div className="flex items-center justify-center h-[280px] text-gray-500">
                            <Loader2 size={18} className="animate-spin" />
                          </div>
                        ) : svgPreviewSrc ? (
                          <img
                            src={svgPreviewSrc}
                            alt="Traced silhouette"
                            className="block w-full h-auto max-h-[360px] object-contain mx-auto"
                          />
                        ) : (
                          <div className="flex items-center justify-center h-[280px] text-gray-500 text-xs">
                            Adjust the threshold to trace.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 space-y-4 lg:sticky lg:top-[72px] h-fit">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Threshold
                    </label>
                    <span className="text-[11px] tabular-nums text-gray-700 dark:text-gray-200 font-mono">{threshold}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="255"
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <button
                    onClick={onAutoThreshold}
                    className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors"
                  >
                    <Wand2 size={11} /> Auto (Otsu)
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Smoothing
                    </label>
                    <span className="text-[11px] tabular-nums text-gray-700 dark:text-gray-200 font-mono">{smoothing.toFixed(1)} px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="3"
                    step="0.1"
                    value={smoothing}
                    onChange={(e) => setSmoothing(Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                    Higher values produce a smoother SVG with fewer points.
                  </p>
                </div>

                <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                  <span className="text-[11px] font-bold">Invert</span>
                  <input
                    type="checkbox"
                    checked={invert}
                    onChange={(e) => setInvert(e.target.checked)}
                    className="accent-indigo-500"
                  />
                </label>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
                    Silhouette color
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-9 h-9 rounded-lg border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-mono"
                    />
                  </div>
                </div>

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
                  <button
                    onClick={onDownloadSvg}
                    disabled={!svgString}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[11px] font-bold uppercase tracking-wider shadow-md transition-all"
                  >
                    <Download size={12} /> Download SVG
                  </button>
                  <button
                    onClick={onDownloadEps}
                    disabled={!epsString}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-indigo-400 dark:hover:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-[11px] font-bold uppercase tracking-wider transition-colors"
                  >
                    <Download size={12} /> Download EPS
                  </button>
                  <button
                    onClick={() => {
                      setThreshold(128);
                      setInvert(false);
                      setSmoothing(0.6);
                      setColor('#0a1a0f');
                      setTransparentBg(true);
                      setBgColor('#ffffff');
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-gray-400 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 transition-colors"
                  >
                    <RotateCcw size={11} /> Reset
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
              invert={invert}
              setInvert={setInvert}
              smoothing={smoothing}
              setSmoothing={setSmoothing}
              color={color}
              setColor={setColor}
              transparentBg={transparentBg}
              setTransparentBg={setTransparentBg}
              bgColor={bgColor}
              setBgColor={setBgColor}
            />
          )}

          <section className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">100% in your browser</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Tracing runs locally with marching-squares. No upload, no server, no API key.
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">SVG + EPS, microstock-ready</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Single-fill silhouette with transparent background and even-odd holes. EPS PostScript export accepted by AdobeStock, Shutterstock, Vecteezy and Magnific.
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">Single or batch</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Trace one image or queue dozens at once — batch mode bundles every silhouette as SVG + EPS into a single ZIP.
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
  invert, setInvert, smoothing, setSmoothing,
  color, setColor, transparentBg, setTransparentBg, bgColor, setBgColor,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">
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
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-400 to-purple-600 text-white flex items-center justify-center mb-2 shadow-md">
            <Layers size={20} />
          </div>
          <p className="text-sm font-bold mb-1">Drop multiple photos or click to browse</p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
            PNG, JPG, or WebP · up to 25 MB each · everything traced locally · per-image auto-threshold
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
                        <div className="flex items-center gap-1 mt-1 text-[10px]">
                          {item.status === 'done' && (
                            <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400">
                              <CheckCircle2 size={10} /> Ready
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

                    <div className="rounded-lg overflow-hidden bg-[conic-gradient(at_top_left,#eef_25%,#fff_25%_50%,#eef_50%_75%,#fff_75%)] dark:bg-gray-800 mb-2 aspect-square" style={{ backgroundSize: '14px 14px' }}>
                      {previewSrc ? (
                        <img src={previewSrc} alt={`${item.name} silhouette`} className="w-full h-full object-contain" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400">
                          <Loader2 size={14} className="animate-spin" />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 mt-auto">
                      <button
                        onClick={() => onDownloadOne(item, 'svg')}
                        disabled={item.status !== 'done'}
                        className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-indigo-500 hover:bg-indigo-600 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        <Download size={10} /> SVG
                      </button>
                      <button
                        onClick={() => onDownloadOne(item, 'eps')}
                        disabled={item.status !== 'done'}
                        className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider border border-gray-300 dark:border-gray-600 hover:border-indigo-400 dark:hover:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        <Download size={10} /> EPS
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
          Threshold uses each image's auto (Otsu) value. The settings below apply to every image in the batch.
        </p>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Smoothing
            </label>
            <span className="text-[11px] tabular-nums text-gray-700 dark:text-gray-200 font-mono">{smoothing.toFixed(1)} px</span>
          </div>
          <input
            type="range"
            min="0"
            max="3"
            step="0.1"
            value={smoothing}
            onChange={(e) => setSmoothing(Number(e.target.value))}
            className="w-full accent-indigo-500"
          />
        </div>

        <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
          <span className="text-[11px] font-bold">Invert</span>
          <input
            type="checkbox"
            checked={invert}
            onChange={(e) => setInvert(e.target.checked)}
            className="accent-indigo-500"
          />
        </label>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
            Silhouette color
          </p>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-9 h-9 rounded-lg border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer"
            />
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-mono"
            />
          </div>
        </div>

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
          <button
            onClick={onDownloadZip}
            disabled={!readyCount || busy}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[11px] font-bold uppercase tracking-wider shadow-md transition-all"
          >
            {busy ? <Loader2 size={12} className="animate-spin" /> : <Package size={12} />}
            Download ZIP ({readyCount})
          </button>
          <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
            Bundles SVG + EPS for every ready image into a single ZIP.
          </p>
        </div>
      </aside>
    </div>
  );
}
