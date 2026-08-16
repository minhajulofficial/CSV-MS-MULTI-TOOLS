// Free B&W silhouette vectorizer for microstock contributors.
//
// Loads an image entirely client-side, runs an optional clean-up
// pipeline (Gaussian blur denoise → contrast boost → luminance
// threshold → despeckle small islands → fill tiny holes), traces
// contours via marching-squares and emits a clean SVG / EPS / PNG.
// No server, no upload, no API key.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, Scissors, Download, Loader2, Wand2,
  Trash2, RotateCcw, Eye, FileImage, Layers, Image as ImageIcon,
  CheckCircle2, AlertCircle, X, Package, ZoomIn, ZoomOut, Move,
  Sparkles, Sliders, FileType2, Gauge, Droplets,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import ColorVectorizerPane from './ToolColorVectorizer';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { getToolUploadLimit } from '../services/userService';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TRACE_DIM = 1200;

const DEFAULT_OPTS = {
  threshold: 128,
  invert: false,
  smoothing: 0.6,
  color: '#0a1a0f',
  transparentBg: true,
  bgColor: '#ffffff',
  blur: 0,
  contrast: 0,
  despeckle: 0,
  fillHoles: 0,
};

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

const SEGMENT_TABLE = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[1, 0]],
  [[1, 0], [3, 2]],
  [[2, 0]],
  [[3, 0]],
  [[0, 3]],
  [[0, 2]],
  [[0, 3], [2, 1]],
  [[0, 1]],
  [[1, 3]],
  [[1, 2]],
  [[2, 3]],
  [],
];

function edgeMidpoint(cx, cy, edge) {
  switch (edge) {
    case 0: return [cx * 2 + 1, cy * 2];
    case 1: return [cx * 2 + 2, cy * 2 + 1];
    case 2: return [cx * 2 + 1, cy * 2 + 2];
    default: return [cx * 2, cy * 2 + 1];
  }
}

// Pack imageData into a luminance buffer (Float32) with alpha multiplied
// in so transparent pixels sit at white (255), keeping them out of the
// silhouette regardless of threshold direction.
function imageDataToLuma(imageData) {
  const { data, width, height } = imageData;
  const out = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const a = data[i + 3];
    if (a < 8) {
      out[p] = 255;
      continue;
    }
    out[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return out;
}

// Separable box blur on a 1-channel buffer. Two passes approximate a
// Gaussian well enough for silhouette work and avoid the cost of a full
// kernel multiply.
function boxBlur1D(src, dst, w, h, radius, horizontal) {
  if (radius < 1) {
    dst.set(src);
    return;
  }
  const stride = horizontal ? 1 : w;
  const lineLen = horizontal ? w : h;
  const lines = horizontal ? h : w;
  for (let line = 0; line < lines; line += 1) {
    const lineStart = horizontal ? line * w : line;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) {
      const idx = Math.min(lineLen - 1, Math.max(0, k));
      sum += src[lineStart + idx * stride];
    }
    const window = radius * 2 + 1;
    for (let i = 0; i < lineLen; i += 1) {
      dst[lineStart + i * stride] = sum / window;
      const outIdx = Math.min(lineLen - 1, Math.max(0, i - radius));
      const inIdx = Math.min(lineLen - 1, Math.max(0, i + radius + 1));
      sum += src[lineStart + inIdx * stride] - src[lineStart + outIdx * stride];
    }
  }
}

function blurLuma(luma, w, h, radius) {
  if (radius < 1) return luma;
  const tmp = new Float32Array(luma.length);
  const out = new Float32Array(luma.length);
  boxBlur1D(luma, tmp, w, h, radius, true);
  boxBlur1D(tmp, out, w, h, radius, false);
  // Two passes for a smoother (Gaussian-ish) result on stronger blur.
  if (radius >= 2) {
    boxBlur1D(out, tmp, w, h, radius, true);
    boxBlur1D(tmp, out, w, h, radius, false);
  }
  return out;
}

// Remap luminance around 128 to push darks darker / lights lighter.
// amount in [-100, 100]; positive boosts contrast.
function applyContrast(luma, amount) {
  if (amount === 0) return luma;
  const f = (amount + 100) / 100;
  const out = new Float32Array(luma.length);
  for (let i = 0; i < luma.length; i += 1) {
    const v = (luma[i] - 128) * f + 128;
    out[i] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  return out;
}

function lumaToBinary(luma, w, h, threshold, invert) {
  const out = new Uint8Array(w * h);
  for (let i = 0; i < luma.length; i += 1) {
    let on = luma[i] < threshold;
    if (invert) on = !on;
    out[i] = on ? 1 : 0;
  }
  return out;
}

function otsuFromLuma(luma) {
  const hist = new Array(256).fill(0);
  let total = 0;
  for (let i = 0; i < luma.length; i += 1) {
    const v = Math.round(luma[i]);
    if (v >= 0 && v <= 255) {
      hist[v] += 1;
      total += 1;
    }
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

// 4-connected flood fill labelling: returns labels[w*h] (0 = unset,
// otherwise component id) and component sizes in pixels.
function labelComponents(mask, w, h, target) {
  const labels = new Int32Array(w * h);
  const sizes = [0]; // index 0 unused
  const queue = new Int32Array(w * h);
  let nextId = 1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      if (labels[idx] || mask[idx] !== target) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = idx;
      labels[idx] = nextId;
      let count = 0;
      while (head < tail) {
        const p = queue[head++];
        count += 1;
        const px = p % w;
        const py = (p - px) / w;
        if (px > 0) {
          const n = p - 1;
          if (!labels[n] && mask[n] === target) { labels[n] = nextId; queue[tail++] = n; }
        }
        if (px < w - 1) {
          const n = p + 1;
          if (!labels[n] && mask[n] === target) { labels[n] = nextId; queue[tail++] = n; }
        }
        if (py > 0) {
          const n = p - w;
          if (!labels[n] && mask[n] === target) { labels[n] = nextId; queue[tail++] = n; }
        }
        if (py < h - 1) {
          const n = p + w;
          if (!labels[n] && mask[n] === target) { labels[n] = nextId; queue[tail++] = n; }
        }
      }
      sizes.push(count);
      nextId += 1;
    }
  }
  return { labels, sizes };
}

// Erase tiny ON-islands (< despeckleArea) and tiny OFF-holes that sit
// inside ON regions (< fillHolesArea).
function cleanMask(mask, w, h, despeckleArea, fillHolesArea) {
  let out = mask;
  if (despeckleArea > 0) {
    const { labels, sizes } = labelComponents(out, w, h, 1);
    const next = new Uint8Array(out);
    for (let i = 0; i < next.length; i += 1) {
      const id = labels[i];
      if (id && sizes[id] < despeckleArea) next[i] = 0;
    }
    out = next;
  }
  if (fillHolesArea > 0) {
    const { labels, sizes } = labelComponents(out, w, h, 0);
    // Determine which 0-components touch the image border — those are
    // background and should never be filled.
    const touchesEdge = new Uint8Array(sizes.length);
    for (let x = 0; x < w; x += 1) {
      const top = labels[x];
      const bot = labels[(h - 1) * w + x];
      if (top) touchesEdge[top] = 1;
      if (bot) touchesEdge[bot] = 1;
    }
    for (let y = 0; y < h; y += 1) {
      const left = labels[y * w];
      const right = labels[y * w + w - 1];
      if (left) touchesEdge[left] = 1;
      if (right) touchesEdge[right] = 1;
    }
    const next = new Uint8Array(out);
    for (let i = 0; i < next.length; i += 1) {
      const id = labels[i];
      if (id && !touchesEdge[id] && sizes[id] < fillHolesArea) next[i] = 1;
    }
    out = next;
  }
  return out;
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

function simplifyPolygons(polygons, simplifyTolerance) {
  return polygons
    .map((poly) => {
      let pts = poly.map(([x, y]) => [x * 0.5, y * 0.5]);
      if (simplifyTolerance > 0) pts = douglasPeucker(pts, simplifyTolerance);
      return pts;
    })
    .filter((pts) => pts.length >= 3);
}

function polygonsToSvgPath(simplified) {
  return simplified
    .map((pts) => pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`)
      .join(' ') + ' Z')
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

function polygonsToEpsCommands(simplified, height) {
  const lines = [];
  for (const pts of simplified) {
    pts.forEach((p, i) => {
      const x = p[0].toFixed(2);
      const y = (height - p[1]).toFixed(2);
      lines.push(`${x} ${y} ${i === 0 ? 'moveto' : 'lineto'}`);
    });
    lines.push('closepath');
  }
  return lines.join('\n');
}

function buildEpsString({ simplified, width, height, color, transparentBg, bgColor, title }) {
  const [r, g, b] = hexToRgb(color);
  const safeTitle = (title || 'silhouette').replace(/[()\\]/g, '_').slice(0, 80);
  const date = new Date().toISOString();
  const pathCmds = polygonsToEpsCommands(simplified, height);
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

// Rasterize an SVG string to a PNG blob at integer scale. Uses an
// off-DOM Image + canvas so it stays fully client-side.
function svgToPngBlob(svgString, width, height, scale = 2, transparentBg = true) {
  return new Promise((resolve, reject) => {
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!transparentBg) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode PNG.'));
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('Could not rasterize SVG.'));
    img.src = url;
  });
}

// Quality score: rewards low jitter (few points relative to perimeter)
// and a coverage that sits in a "sensible" silhouette range.
function qualityScore({ pixelCoverage, polyCount, pointCount, area }) {
  if (!area) return 0;
  // Density of vertices per polygon (lower = cleaner edges).
  const avgPts = polyCount ? pointCount / polyCount : 0;
  const cleanness = Math.max(0, 1 - Math.min(1, (avgPts - 8) / 240));
  // Coverage between 5% and 60% is the typical microstock sweet spot.
  let cov = pixelCoverage;
  if (cov < 0.02 || cov > 0.85) cov = 0.05;
  const covScore = cov < 0.05 ? cov / 0.05
    : cov > 0.6 ? Math.max(0, 1 - (cov - 0.6) / 0.4)
    : 1;
  // Penalize too many polygons (noise) but allow ornate silhouettes.
  const polyPenalty = polyCount > 60 ? Math.max(0.4, 1 - (polyCount - 60) / 180) : 1;
  return Math.round(Math.min(1, 0.55 * cleanness + 0.3 * covScore + 0.15 * polyPenalty) * 100);
}

function traceImageData(imageData, w, h, opts) {
  const merged = { ...DEFAULT_OPTS, ...opts };
  const {
    threshold, invert, smoothing, color, transparentBg, bgColor, title,
    blur, contrast, despeckle, fillHoles,
  } = merged;
  let luma = imageDataToLuma(imageData);
  if (blur > 0) luma = blurLuma(luma, w, h, Math.round(blur));
  if (contrast !== 0) luma = applyContrast(luma, contrast);
  let mask = lumaToBinary(luma, w, h, threshold, invert);
  if (despeckle > 0 || fillHoles > 0) {
    mask = cleanMask(mask, w, h, despeckle, fillHoles);
  }
  let onCount = 0;
  for (let i = 0; i < mask.length; i += 1) if (mask[i]) onCount += 1;
  const polygons = tracePolygons(mask, w, h);
  const simplified = simplifyPolygons(polygons, smoothing);
  const pathData = polygonsToSvgPath(simplified);
  const svgString = buildSvgString({
    pathData, width: w, height: h, color, transparentBg, bgColor,
  });
  const epsString = buildEpsString({
    simplified, width: w, height: h, color, transparentBg, bgColor, title,
  });
  const pointCount = simplified.reduce((s, p) => s + p.length, 0);
  const metrics = {
    pixelCoverage: onCount / (w * h),
    polyCount: simplified.length,
    pointCount,
    score: qualityScore({
      pixelCoverage: onCount / (w * h),
      polyCount: simplified.length,
      pointCount,
      area: w * h,
    }),
  };
  return { polygons: simplified, svgString, epsString, metrics };
}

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

function QualityPanel({ metrics }) {
  if (!metrics) return null;
  const score = metrics.score;
  const tone = score >= 75 ? 'green' : score >= 50 ? 'amber' : 'red';
  const toneClasses = {
    green: 'from-green-400 to-emerald-500 text-green-700 dark:text-green-300',
    amber: 'from-amber-400 to-orange-500 text-amber-700 dark:text-amber-300',
    red:   'from-red-400 to-rose-500 text-red-700 dark:text-red-300',
  }[tone];
  const label = score >= 75 ? 'Microstock-ready' : score >= 50 ? 'Decent — tweak settings' : 'Needs cleanup';
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1">
          <Gauge size={11} /> Trace quality
        </p>
        <span className={`text-[10px] font-bold ${toneClasses.split(' ').slice(2).join(' ')}`}>{label}</span>
      </div>
      <div className="flex items-baseline gap-2 mb-2">
        <span className="text-2xl font-bold tabular-nums">{score}</span>
        <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono">/ 100</span>
      </div>
      <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden mb-3">
        <div
          className={`h-full bg-gradient-to-r ${toneClasses.split(' ').slice(0, 2).join(' ')}`}
          style={{ width: `${score}%` }}
        />
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-0.5">Coverage</p>
          <p className="text-[11px] font-bold tabular-nums">{(metrics.pixelCoverage * 100).toFixed(1)}%</p>
        </div>
        <div>
          <p className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-0.5">Shapes</p>
          <p className="text-[11px] font-bold tabular-nums">{metrics.polyCount}</p>
        </div>
        <div>
          <p className="text-[9px] uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-0.5">Points</p>
          <p className="text-[11px] font-bold tabular-nums">{metrics.pointCount.toLocaleString()}</p>
        </div>
      </div>
    </div>
  );
}

function FormatChecks({ value, onChange, includePng = true, compact = false }) {
  const list = includePng ? FORMATS : FORMATS.filter((f) => f.id !== 'png');
  return (
    <div className={`flex flex-wrap gap-1.5 ${compact ? '' : 'mt-1'}`}>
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

export default function ToolVectorizer() {
  const toast = useToast();
  const { settings: siteSettings } = useSiteSettings();
  const maxBatchFiles = getToolUploadLimit(siteSettings, 'vectorizer');
  const hasBatchCap = Number.isFinite(maxBatchFiles);
  const fileInputRef = useRef();

  const [imageFile, setImageFile] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [imageData, setImageData] = useState(null);
  const [traceDim, setTraceDim] = useState({ w: 0, h: 0 });

  const [threshold, setThreshold] = useState(DEFAULT_OPTS.threshold);
  const [invert, setInvert] = useState(DEFAULT_OPTS.invert);
  const [smoothing, setSmoothing] = useState(DEFAULT_OPTS.smoothing);
  const [color, setColor] = useState(DEFAULT_OPTS.color);
  const [transparentBg, setTransparentBg] = useState(DEFAULT_OPTS.transparentBg);
  const [bgColor, setBgColor] = useState(DEFAULT_OPTS.bgColor);

  const [blur, setBlur] = useState(DEFAULT_OPTS.blur);
  const [contrast, setContrast] = useState(DEFAULT_OPTS.contrast);
  const [despeckle, setDespeckle] = useState(DEFAULT_OPTS.despeckle);
  const [fillHoles, setFillHoles] = useState(DEFAULT_OPTS.fillHoles);

  const [svgString, setSvgString] = useState('');
  const [epsString, setEpsString] = useState('');
  const [metrics, setMetrics] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [exportFormats, setExportFormats] = useState(['svg', 'eps']);
  const [pngScale, setPngScale] = useState(2);

  const [mode, setMode] = useState('single');
  const [subTool, setSubTool] = useState('bw');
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
    const out = traceImageData(imageData, w, h, {
      threshold, invert, smoothing, color, transparentBg, bgColor,
      blur, contrast, despeckle, fillHoles,
      title: imageFile?.name || 'silhouette',
    });
    setSvgString(out.svgString);
    setEpsString(out.epsString);
    setMetrics(out.metrics);
  }, [imageData, traceDim, threshold, invert, smoothing, color, transparentBg, bgColor, blur, contrast, despeckle, fillHoles, imageFile]);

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
      const luma = imageDataToLuma(data);
      const auto = otsuFromLuma(luma);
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
    let luma = imageDataToLuma(imageData);
    if (blur > 0) luma = blurLuma(luma, traceDim.w, traceDim.h, Math.round(blur));
    if (contrast !== 0) luma = applyContrast(luma, contrast);
    setThreshold(otsuFromLuma(luma));
  };

  const clearAll = () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(null);
    setImageFile(null);
    setImageData(null);
    setSvgString('');
    setEpsString('');
    setMetrics(null);
    setTraceDim({ w: 0, h: 0 });
  };

  const baseName = useMemo(
    () => (imageFile?.name || 'silhouette').replace(/\.[^.]+$/, ''),
    [imageFile],
  );

  const onDownloadOne = useCallback(async (fmt) => {
    if (!svgString) return;
    if (fmt === 'svg') {
      const blob = new Blob([svgString], { type: 'image/svg+xml' });
      downloadBlob(blob, `${baseName}-silhouette.svg`);
    } else if (fmt === 'eps') {
      const blob = new Blob([epsString], { type: 'application/postscript' });
      downloadBlob(blob, `${baseName}-silhouette.eps`);
    } else if (fmt === 'png') {
      try {
        const blob = await svgToPngBlob(svgString, traceDim.w, traceDim.h, pngScale, transparentBg);
        downloadBlob(blob, `${baseName}-silhouette@${pngScale}x.png`);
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
      if (exportFormats.includes('svg')) zip.file(`${baseName}-silhouette.svg`, svgString);
      if (exportFormats.includes('eps')) zip.file(`${baseName}-silhouette.eps`, epsString);
      if (exportFormats.includes('png')) {
        const blob = await svgToPngBlob(svgString, traceDim.w, traceDim.h, pngScale, transparentBg);
        zip.file(`${baseName}-silhouette@${pngScale}x.png`, blob);
      }
      const out = await zip.generateAsync({ type: 'blob' });
      downloadBlob(out, `${baseName}-silhouette-pack.zip`);
    } catch (err) {
      toast.error(err?.message || 'Could not build the pack.');
    } finally {
      setBusy(false);
    }
  }, [exportFormats, onDownloadOne, baseName, svgString, epsString, traceDim, pngScale, transparentBg, toast]);

  // ---- batch ----
  const traceBatchItem = useCallback((item, opts) => {
    const out = traceImageData(item.imageData, item.traceDim.w, item.traceDim.h, {
      ...opts, title: item.name,
    });
    return { ...item, svgString: out.svgString, epsString: out.epsString, metrics: out.metrics, status: 'done' };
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
      // Use the current state via the functional setter check below — we
      // can't read batchItems here without putting it in deps. So we cap
      // against a snapshot taken right before append.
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
        imageData: null, traceDim: { w: 0, h: 0 }, autoThreshold: 128,
        svgString: '', epsString: '', metrics: null,
        status: 'queued', error: '',
      };
      try {
        const url = URL.createObjectURL(file);
        const img = await loadImageElement(url);
        const { ctx, w, h } = drawScaled(img);
        const data = ctx.getImageData(0, 0, w, h);
        const luma = imageDataToLuma(data);
        const auto = otsuFromLuma(luma);
        item.thumbUrl = url;
        item.imageData = data;
        item.traceDim = { w, h };
        item.autoThreshold = auto;
        const traced = traceBatchItem(item, {
          threshold: auto, invert, smoothing, color, transparentBg, bgColor,
          blur, contrast, despeckle, fillHoles,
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
  }, [toast, invert, smoothing, color, transparentBg, bgColor, blur, contrast, despeckle, fillHoles, traceBatchItem, hasBatchCap, maxBatchFiles, batchItems.length]);

  // Re-trace every batch item whenever shared knobs change.
  useEffect(() => {
    if (!batchItems.length) return;
    let cancelled = false;
    (async () => {
      const updated = batchItems.map((item) => {
        if (!item.imageData) return item;
        const out = traceImageData(item.imageData, item.traceDim.w, item.traceDim.h, {
          threshold: item.autoThreshold,
          invert, smoothing, color, transparentBg, bgColor,
          blur, contrast, despeckle, fillHoles, title: item.name,
        });
        return { ...item, svgString: out.svgString, epsString: out.epsString, metrics: out.metrics, status: 'done' };
      });
      if (!cancelled) setBatchItems(updated);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invert, smoothing, color, transparentBg, bgColor, blur, contrast, despeckle, fillHoles]);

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
      downloadBlob(new Blob([item.svgString], { type: 'image/svg+xml' }), `${base}-silhouette.svg`);
    } else if (fmt === 'eps') {
      downloadBlob(new Blob([item.epsString], { type: 'application/postscript' }), `${base}-silhouette.eps`);
    } else if (fmt === 'png') {
      try {
        const blob = await svgToPngBlob(item.svgString, item.traceDim.w, item.traceDim.h, pngScale, transparentBg);
        downloadBlob(blob, `${base}-silhouette@${pngScale}x.png`);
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
        const base = item.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_\-. ]/g, '_').slice(0, 80) || 'silhouette';
        const count = (used.get(base) || 0) + 1;
        used.set(base, count);
        const stem = count === 1 ? base : `${base}-${count}`;
        if (batchExportFormats.includes('svg')) zip.file(`${stem}-silhouette.svg`, item.svgString);
        if (batchExportFormats.includes('eps')) zip.file(`${stem}-silhouette.eps`, item.epsString);
        if (batchExportFormats.includes('png')) {
          // eslint-disable-next-line no-await-in-loop
          const blob = await svgToPngBlob(item.svgString, item.traceDim.w, item.traceDim.h, pngScale, transparentBg);
          zip.file(`${stem}-silhouette@${pngScale}x.png`, blob);
        }
      }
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

  const onResetAll = () => {
    setThreshold(DEFAULT_OPTS.threshold);
    setInvert(DEFAULT_OPTS.invert);
    setSmoothing(DEFAULT_OPTS.smoothing);
    setColor(DEFAULT_OPTS.color);
    setTransparentBg(DEFAULT_OPTS.transparentBg);
    setBgColor(DEFAULT_OPTS.bgColor);
    setBlur(DEFAULT_OPTS.blur);
    setContrast(DEFAULT_OPTS.contrast);
    setDespeckle(DEFAULT_OPTS.despeckle);
    setFillHoles(DEFAULT_OPTS.fillHoles);
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('vectorizer') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/tools/generator" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-400 to-purple-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Scissors size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Vectorizer</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Two models in one tool. Trace photos into clean black &amp; white silhouettes, or full-color vectors with automatic quantization and background removal — denoise, despeckle, and tweak with live preview, then download as SVG, EPS or PNG.
                Microstock-ready (Adobe Stock, Shutterstock, Vecteezy, Magnific (freepik)). Runs entirely in your browser.
              </p>
            </div>
          </header>

          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-gray-100 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-800 mb-5">
            <button
              type="button"
              onClick={() => setSubTool('bw')}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors ${
                subTool === 'bw'
                  ? 'bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-300 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Scissors size={12} /> B&amp;W silhouette
            </button>
            <button
              type="button"
              onClick={() => setSubTool('color')}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-colors ${
                subTool === 'color'
                  ? 'bg-white dark:bg-gray-900 text-indigo-600 dark:text-indigo-300 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Droplets size={12} /> Color
            </button>
          </div>

          {subTool === 'color' ? (
            <ColorVectorizerPane />
          ) : (
          <>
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
                        <Scissors size={10} /> SVG silhouette
                      </p>
                      <ZoomablePreview
                        src={svgPreviewSrc}
                        alt="Traced silhouette"
                        height={320}
                        busy={busy}
                        placeholder="Adjust the threshold to trace."
                      />
                    </div>
                  </div>
                </div>

                <QualityPanel metrics={metrics} />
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
                  hint="Smooths grainy edges before tracing."
                />
                <RangeRow
                  label="Contrast"
                  value={contrast}
                  setValue={setContrast}
                  min={-50} max={80} step={1} unit=""
                  hint="Boost separation between subject and background."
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

                <RangeRow
                  label="Smoothing"
                  value={smoothing}
                  setValue={setSmoothing}
                  min={0} max={3} step={0.1} unit="px"
                  format={(v) => v.toFixed(1)}
                  hint="Higher = fewer points, cleaner curves."
                />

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
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[11px] font-bold uppercase tracking-wider shadow-md transition-all"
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
              blur={blur}
              setBlur={setBlur}
              contrast={contrast}
              setContrast={setContrast}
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
              <p className="font-bold mb-1">100% in your browser</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Tracing runs locally with marching-squares. No upload, no server, no API key.
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">SVG · EPS · PNG, microstock-ready</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Single-fill silhouette with transparent background and even-odd holes. Accepted by Adobe Stock, Shutterstock, Vecteezy and Magnific (freepik).
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4">
              <p className="font-bold mb-1">Live preview, batch ZIP</p>
              <p className="text-gray-500 dark:text-gray-400 leading-relaxed">
                Zoom &amp; pan the preview, watch the trace-quality score react in real time, then bundle dozens of silhouettes into a ZIP.
              </p>
            </div>
          </section>
          </>
          )}
        </div>
        <Footer />
      </main>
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

function BatchPanel({
  items, busy, dragOver, setDragOver, onDrop, onPickClick, onFileChange,
  onRemove, onClearAll, onDownloadOne, onDownloadZip, readyCount, fileInputRef,
  invert, setInvert, smoothing, setSmoothing,
  color, setColor, transparentBg, setTransparentBg, bgColor, setBgColor,
  blur, setBlur, contrast, setContrast, despeckle, setDespeckle, fillHoles, setFillHoles,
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
                const score = item.metrics?.score;
                const tone = score == null ? 'gray' : score >= 75 ? 'green' : score >= 50 ? 'amber' : 'red';
                const toneText = {
                  gray:  'text-gray-500',
                  green: 'text-green-600 dark:text-green-300',
                  amber: 'text-amber-600 dark:text-amber-300',
                  red:   'text-red-600 dark:text-red-300',
                }[tone];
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
                            <>
                              <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400">
                                <CheckCircle2 size={10} /> Ready
                              </span>
                              {score != null && (
                                <span className={`inline-flex items-center gap-1 ${toneText} font-bold tabular-nums`}>
                                  <Gauge size={10} /> {score}
                                </span>
                              )}
                            </>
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
                      <ZoomablePreview src={previewSrc} alt={`${item.name} silhouette`} height={'100%'} />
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
          Threshold uses each image's own auto-Otsu. Settings below apply to every image in the batch and re-trace live.
        </p>

        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1 pt-2 border-t border-gray-100 dark:border-gray-800">
          <Sparkles size={11} /> Cleanup
        </p>
        <RangeRow label="Denoise (blur)" value={blur} setValue={setBlur} min={0} max={6} step={1} unit="px" />
        <RangeRow label="Contrast" value={contrast} setValue={setContrast} min={-50} max={80} step={1} unit="" />
        <RangeRow label="Despeckle" value={despeckle} setValue={setDespeckle} min={0} max={400} step={5} unit="px²" />
        <RangeRow label="Fill holes" value={fillHoles} setValue={setFillHoles} min={0} max={400} step={5} unit="px²" />

        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 inline-flex items-center gap-1 pt-2 border-t border-gray-100 dark:border-gray-800">
          <Sliders size={11} /> Trace
        </p>
        <RangeRow label="Smoothing" value={smoothing} setValue={setSmoothing} min={0} max={3} step={0.1} unit="px" format={(v) => v.toFixed(1)} />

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
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[11px] font-bold uppercase tracking-wider shadow-md transition-all"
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
