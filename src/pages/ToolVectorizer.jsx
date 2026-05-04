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
  Trash2, RotateCcw, Eye, FileImage,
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
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const buildVectorFrom = useCallback((source, t, inv, sm, col, transparent, bg) => {
    if (!source) return '';
    const { w, h } = traceDim;
    if (!w || !h) return '';
    const mask = imageDataToBinary(source, t, inv);
    const polys = tracePolygons(mask, w, h);
    const path = polygonsToSvgPath(polys, sm);
    return buildSvgString({
      pathData: path,
      width: w,
      height: h,
      color: col,
      transparentBg: transparent,
      bgColor: bg,
    });
  }, [traceDim]);

  // Recompute the SVG whenever knobs change.
  useEffect(() => {
    if (!imageData) return;
    setSvgString(buildVectorFrom(imageData, threshold, invert, smoothing, color, transparentBg, bgColor));
  }, [imageData, threshold, invert, smoothing, color, transparentBg, bgColor, buildVectorFrom]);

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

  const onDownloadPng = async () => {
    if (!svgString) return;
    try {
      const blob = new Blob([svgString], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const img = await loadImageElement(url);
      const canvas = document.createElement('canvas');
      canvas.width = traceDim.w;
      canvas.height = traceDim.h;
      const ctx = canvas.getContext('2d');
      if (!transparentBg) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      const out = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed.'))), 'image/png');
      });
      downloadBlob(out, `${baseName}-silhouette.png`);
    } catch (err) {
      toast.error(err?.message || 'Could not export PNG.');
    }
  };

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

          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-400 to-purple-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Scissors size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">B&amp;W Silhouette Vectorizer</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Drop a photo and trace it into a clean black &amp; white silhouette SVG — perfect for microstock contributors.
                Runs entirely in your browser. Your image never leaves your device.
              </p>
            </div>
          </header>

          {!imageUrl ? (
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
          ) : (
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
                    onClick={onDownloadPng}
                    disabled={!svgString}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-indigo-400 dark:hover:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-[11px] font-bold uppercase tracking-wider transition-colors"
                  >
                    <Download size={12} /> Download PNG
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
          )}

          <section className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">100% in your browser</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Tracing runs locally with marching-squares. No upload, no server, no API key.
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">Microstock-ready SVG</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Single-fill silhouette with transparent background and even-odd holes — accepted by AdobeStock, Shutterstock, Vecteezy and Freepik.
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">Smooth or sharp</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Use the smoothing slider to balance file size and detail — from pixel-perfect outlines to silky curves.
              </p>
            </div>
          </section>
        </div>
        <Footer />
      </main>
    </div>
  );
}
