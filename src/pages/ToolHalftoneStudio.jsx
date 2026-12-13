// Halftone Studio — professional halftone & stippling generator in the
// CSV Tree tool framework.
//
// Pure browser-side: amplitude-modulation dot grids (square / hexagonal /
// radial) with circle / square / triangle / hexagon / character shapes,
// plus a threshold-matrix mode. Exports PNG / JPG / SVG / clipboard.
// Beyond the reference tool: a built-in procedural sample image (no
// upload needed), named presets, before/after compare, zoom + pan +
// fit-to-view, and every slider labelled with its min/max range.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Upload, RefreshCw, Trash2, Download, Copy,
  Image as ImageIcon, Dices, Sliders, Sparkles, Move,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
// A grid denser than this freezes the tab: every dot is several canvas
// ops on the main thread, re-run on every slider tick.
const MAX_DOTS = 400000;
// A threshold-matrix SVG is one <rect> per inked pixel; past this size
// the string alone would be tens of megabytes.
const MAX_SVG_PIXELS = 1500000;
const MAX_EXPORT_DIMENSION = 16384;
const RENDER_DEBOUNCE_MS = 150;

const DEFAULT_SETTINGS = {
  algorithm: 'am',
  fitMode: 'fit',
  baseResolution: 2000,
  blur: 0,
  gamma: 1,
  contrast: 0,
  gridType: 'square',
  spacing: 10,
  rotation: 0,
  jitterX: 0,
  jitterY: 0,
  jitterRotation: 0,
  channel: 'luminance',
  invertChannel: false,
  rendererType: 'circle',
  outlineMode: false,
  minSize: 0.1,
  maxSize: 1,
  globalSize: 1,
  characterString: '@#*+=-:. ',
  fontFamily: 'monospace',
  fontSize: 12,
  fontWeight: 400,
  foregroundColor: '#000000',
  backgroundColor: '#ffffff',
  transparent: false,
  useSourceColors: false,
  // Classic linear dot size; off = dot AREA follows the tone (true AM).
  linearDots: false,
};

// Named presets. Each one is a full settings set layered over
// DEFAULT_SETTINGS (applyPreset spreads the defaults first), so applying
// a preset always resets every other control — a preset never leaves a
// stale value behind from whatever was tweaked before it.
const PRESETS = [
  {
    id: 'classic-print',
    name: 'Classic Print',
    hint: 'Tight round dots, like newsprint',
    settings: {
      algorithm: 'am', gridType: 'square', spacing: 12, rotation: 0,
      channel: 'luminance', invertChannel: false, rendererType: 'circle',
      outlineMode: false, minSize: 0.1, maxSize: 1, globalSize: 1,
      blur: 0, gamma: 1, contrast: 0,
      foregroundColor: '#000000', backgroundColor: '#ffffff', useSourceColors: false,
    },
  },
  {
    id: 'comic-dots',
    name: 'Comic Dots',
    hint: 'Big bold hexagonal dots, comic-book style',
    settings: {
      algorithm: 'am', gridType: 'hexagonal', spacing: 18, rotation: 0,
      channel: 'luminance', invertChannel: false, rendererType: 'circle',
      outlineMode: false, minSize: 0.25, maxSize: 1, globalSize: 1.3,
      blur: 0, gamma: 1, contrast: 25,
      foregroundColor: '#000000', backgroundColor: '#ffffff', useSourceColors: false,
    },
  },
  {
    id: 'fine-detail',
    name: 'Fine Detail',
    hint: 'Dense small dots that keep fine detail',
    settings: {
      algorithm: 'am', gridType: 'square', spacing: 6, rotation: 0,
      channel: 'luminance', invertChannel: false, rendererType: 'circle',
      outlineMode: false, minSize: 0.05, maxSize: 0.9, globalSize: 1,
      blur: 0, gamma: 1, contrast: 0,
      foregroundColor: '#000000', backgroundColor: '#ffffff', useSourceColors: false,
    },
  },
  {
    id: 'ascii-type',
    name: 'ASCII Type',
    hint: 'Characters instead of dots',
    settings: {
      algorithm: 'am', gridType: 'square', spacing: 12, rotation: 0,
      channel: 'luminance', invertChannel: false, rendererType: 'character',
      outlineMode: false, minSize: 0.1, maxSize: 1, globalSize: 1,
      characterString: '@#*+=-:. ', fontFamily: 'monospace', fontSize: 14, fontWeight: 700,
      blur: 0, gamma: 1, contrast: 0,
      foregroundColor: '#000000', backgroundColor: '#ffffff', useSourceColors: false,
    },
  },
  {
    id: 'inverted-pop',
    name: 'Inverted Pop',
    hint: 'White dots on dark — the negative of Classic Print',
    settings: {
      algorithm: 'am', gridType: 'square', spacing: 10, rotation: 0,
      channel: 'inverseLuminance', invertChannel: false, rendererType: 'circle',
      outlineMode: false, minSize: 0.1, maxSize: 1, globalSize: 1,
      blur: 0, gamma: 1, contrast: 0,
      foregroundColor: '#ffffff', backgroundColor: '#000000', useSourceColors: false,
    },
  },
];

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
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

// Built-in sample image, drawn procedurally to a canvas — no asset file,
// no network fetch, so the tool works instantly with no upload. The
// scene (gradient sky, sun, hills, foreground) exercises every channel
// and shape, and the black-to-white ramp along the bottom shows the
// dot-size response across the full tonal range at a glance.
function makeSampleImageDataUrl() {
  const w = 800;
  const h = 600;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 420);
  sky.addColorStop(0, '#7db8e8');
  sky.addColorStop(0.6, '#cfe8f7');
  sky.addColorStop(1, '#f6d9a8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, 420);
  const sun = ctx.createRadialGradient(620, 110, 8, 620, 110, 78);
  sun.addColorStop(0, '#fff7c0');
  sun.addColorStop(0.55, '#ffd76e');
  sun.addColorStop(1, '#ffb347');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(620, 110, 78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8aa8b8';
  ctx.beginPath();
  ctx.moveTo(0, 420);
  ctx.lineTo(210, 210);
  ctx.lineTo(430, 420);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5d7d8a';
  ctx.beginPath();
  ctx.moveTo(300, 420);
  ctx.lineTo(540, 180);
  ctx.lineTo(800, 420);
  ctx.closePath();
  ctx.fill();
  const ground = ctx.createLinearGradient(0, 420, 0, 520);
  ground.addColorStop(0, '#4e7a4a');
  ground.addColorStop(1, '#2c4d2a');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 420, w, 100);
  ctx.fillStyle = '#1e3a1c';
  ctx.beginPath();
  ctx.arc(150, 470, 42, 0, Math.PI * 2);
  ctx.arc(640, 465, 55, 0, Math.PI * 2);
  ctx.fill();
  const ramp = ctx.createLinearGradient(0, 0, w, 0);
  ramp.addColorStop(0, '#000000');
  ramp.addColorStop(1, '#ffffff');
  ctx.fillStyle = ramp;
  ctx.fillRect(0, 520, w, 80);
  return cv.toDataURL('image/png');
}

// Deterministic pseudo-random from an integer seed. The jitter used to
// re-roll from Math.random() on every render and every export, so the
// preview, the PNG and the SVG never showed the same dots. With a seed
// derived from the point index, the same grid always draws the same dots.
function hashRand(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Separable sliding-window box blur: O(w*h) regardless of radius, and
// equal (within ±1 rounding) to the naive nested-loop blur it replaces.
// The radius is floored first: a fractional radius used to index a
// Uint8ClampedArray with fractional offsets, which read as `undefined`,
// poisoned the sums with NaN and turned the whole image black.
function boxBlurImageData(imageData, radius) {
  const r = Math.floor(radius);
  if (r <= 0) return;
  const { width: w, height: h, data } = imageData;
  const src = new Uint8ClampedArray(data);
  const tmp = new Uint8ClampedArray(data.length);
  // Horizontal pass: src -> tmp.
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    let rs = 0; let gs = 0; let bs = 0;
    for (let xx = 0; xx <= Math.min(w - 1, r); xx += 1) {
      const i = (row + xx) * 4;
      rs += src[i]; gs += src[i + 1]; bs += src[i + 2];
    }
    for (let x = 0; x < w; x += 1) {
      const i = (row + x) * 4;
      const n = Math.min(w - 1, x + r) - Math.max(0, x - r) + 1;
      tmp[i] = rs / n; tmp[i + 1] = gs / n; tmp[i + 2] = bs / n; tmp[i + 3] = src[i + 3];
      const outIdx = x - r;
      if (outIdx >= 0) {
        const o = (row + outIdx) * 4;
        rs -= src[o]; gs -= src[o + 1]; bs -= src[o + 2];
      }
      const inIdx = x + r + 1;
      if (inIdx < w) {
        const j = (row + inIdx) * 4;
        rs += src[j]; gs += src[j + 1]; bs += src[j + 2];
      }
    }
  }
  // Vertical pass: tmp -> data.
  for (let x = 0; x < w; x += 1) {
    let rs = 0; let gs = 0; let bs = 0;
    for (let yy = 0; yy <= Math.min(h - 1, r); yy += 1) {
      const i = (yy * w + x) * 4;
      rs += tmp[i]; gs += tmp[i + 1]; bs += tmp[i + 2];
    }
    for (let y = 0; y < h; y += 1) {
      const i = (y * w + x) * 4;
      const n = Math.min(h - 1, y + r) - Math.max(0, y - r) + 1;
      data[i] = rs / n; data[i + 1] = gs / n; data[i + 2] = bs / n;
      const outIdx = y - r;
      if (outIdx >= 0) {
        const o = (outIdx * w + x) * 4;
        rs -= tmp[o]; gs -= tmp[o + 1]; bs -= tmp[o + 2];
      }
      const inIdx = y + r + 1;
      if (inIdx < h) {
        const j = (inIdx * w + x) * 4;
        rs += tmp[j]; gs += tmp[j + 1]; bs += tmp[j + 2];
      }
    }
  }
}

// Fit / fill / fitSquare / stretch to baseResolution, then copy pixels.
// The four fit modes are genuinely different now — they used to collapse
// into two behaviours ('fill' was identical to 'fit', 'fitSquare'
// identical to 'stretch'): fit keeps aspect inside a base x base box,
// fill covers base x base with a centre crop, fitSquare fits then pads
// with the background colour to an exact square, stretch squashes to
// base x base.
function processSource(img, settings) {
  const base = settings.baseResolution;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  let dw;
  let dh;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  let dx = 0;
  let dy = 0;
  let drawW = 0;
  let drawH = 0;
  const padSquare = settings.fitMode === 'fitSquare';
  switch (settings.fitMode) {
    case 'fill': {
      const scale = Math.max(base / iw, base / ih);
      dw = base; dh = base;
      sw = base / scale; sh = base / scale;
      sx = (iw - sw) / 2; sy = (ih - sh) / 2;
      break;
    }
    case 'fitSquare': {
      const scale = Math.min(base / iw, base / ih);
      dw = base; dh = base;
      drawW = Math.max(1, Math.floor(iw * scale));
      drawH = Math.max(1, Math.floor(ih * scale));
      dx = Math.floor((base - drawW) / 2);
      dy = Math.floor((base - drawH) / 2);
      break;
    }
    case 'stretch':
      dw = base; dh = base;
      break;
    case 'fit':
    default: {
      const scale = Math.min(base / iw, base / ih);
      dw = Math.max(1, Math.floor(iw * scale));
      dh = Math.max(1, Math.floor(ih * scale));
      break;
    }
  }
  const cv = document.createElement('canvas');
  cv.width = dw;
  cv.height = dh;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (padSquare) {
    ctx.fillStyle = settings.backgroundColor;
    ctx.fillRect(0, 0, dw, dh);
    ctx.drawImage(img, dx, dy, drawW, drawH);
  } else if (settings.fitMode === 'fill') {
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  } else {
    ctx.drawImage(img, 0, 0, dw, dh);
  }
  const data = ctx.getImageData(0, 0, dw, dh);

  // Blur (separable sliding-window box blur — see boxBlurImageData).
  if (settings.blur > 0) boxBlurImageData(data, settings.blur);

  // Gamma + contrast on every pixel (clamp always applied like source).
  const { data: px } = data;
  const cf = 259 * (settings.contrast + 255) / (255 * (259 - settings.contrast));
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i]; let g = px[i + 1]; let b = px[i + 2];
    if (settings.gamma !== 1) {
      r = Math.pow(r / 255, settings.gamma) * 255;
      g = Math.pow(g / 255, settings.gamma) * 255;
      b = Math.pow(b / 255, settings.gamma) * 255;
    }
    if (settings.contrast !== 0) {
      r = cf * (r - 128) + 128;
      g = cf * (g - 128) + 128;
      b = cf * (b - 128) + 128;
    }
    px[i] = Math.max(0, Math.min(255, r));
    px[i + 1] = Math.max(0, Math.min(255, g));
    px[i + 2] = Math.max(0, Math.min(255, b));
  }
  // Return the raw pixel array, NOT the ImageData object: every consumer
  // (samplePixel, getPixelColor, renderThresholdMatrix, renderSVG) indexes
  // imageData.data numerically, so a nested ImageData object read as
  // undefined, brightness went NaN, and ctx.arc(NaN radius) drew nothing —
  // the default Circle preview was a blank white canvas while Character
  // still rendered (its NaN index fell back to '@'). Pre-existing since
  // the original clone, not a Batch 1 regression.
  return { data: data.data, width: dw, height: dh };
}

// Sample a single-channel brightness (0..1) at (x, y).
function samplePixel(imageData, x, y, settings) {
  const { width, height, data } = imageData;
  x = Math.max(0, Math.min(width - 1, Math.floor(x)));
  y = Math.max(0, Math.min(height - 1, Math.floor(y)));
  const i = (y * width + x) * 4;
  const r = data[i]; const g = data[i + 1]; const b = data[i + 2]; const a = data[i + 3];
  let v;
  switch (settings.channel) {
    case 'luminance': v = 0.299 * r + 0.587 * g + 0.114 * b; break;
    case 'inverseLuminance': v = 255 - (0.299 * r + 0.587 * g + 0.114 * b); break;
    case 'red': v = r; break;
    case 'green': v = g; break;
    case 'blue': v = b; break;
    case 'alpha': v = a; break;
    default: v = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  if (settings.invertChannel) v = 255 - v;
  return v / 255;
}

function getPixelColor(imageData, x, y) {
  const { width, height, data } = imageData;
  x = Math.max(0, Math.min(width - 1, Math.floor(x)));
  y = Math.max(0, Math.min(height - 1, Math.floor(y)));
  const i = (y * width + x) * 4;
  return `rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`;
}

// Generate the dot grid centers (square / hexagonal / radial) with jitter.
function generateGrid(w, h, settings) {
  const pts = [];
  const s = settings.spacing;
  let n = 0;
  const j = () => hashRand(n++) - 0.5;
  switch (settings.gridType) {
    case 'square':
      for (let y = 0; y <= h + s; y += s) {
        for (let x = 0; x <= w + s; x += s) {
          pts.push({
            x: x + j() * settings.jitterX,
            y: y + j() * settings.jitterY,
            rotation: settings.rotation + j() * settings.jitterRotation,
          });
        }
      }
      break;
    case 'hexagonal': {
      // True hex packing: rows are s*sqrt(3)/2 apart, not s*sqrt(3) —
      // the old spacing made the grid twice as sparse vertically as
      // horizontally.
      const rowH = s * Math.sqrt(3) / 2;
      for (let row = 0; row * rowH <= h + rowH; row += 1) {
        const off = (row % 2) * (s / 2);
        for (let x = 0; x * s <= w + s; x += 1) {
          const px = x * s + off;
          const py = row * rowH;
          pts.push({
            x: px + j() * settings.jitterX,
            y: py + j() * settings.jitterY,
            rotation: settings.rotation + j() * settings.jitterRotation,
          });
        }
      }
      break;
    }
    case 'radial': {
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.sqrt(cx * cx + cy * cy);
      // The centre dot: the rings used to start at r = spacing, leaving
      // a hole in the middle of every radial render.
      pts.push({
        x: cx + j() * settings.jitterX,
        y: cy + j() * settings.jitterY,
        rotation: settings.rotation + j() * settings.jitterRotation,
      });
      for (let r = s; r < maxR; r += s) {
        const circ = 2 * Math.PI * r;
        const count = Math.floor(circ / s);
        for (let i = 0; i < count; i += 1) {
          const ang = (i / count) * 2 * Math.PI + settings.rotation * (Math.PI / 180);
          const px = cx + r * Math.cos(ang);
          const py = cy + r * Math.sin(ang);
          if (px >= 0 && px < w && py >= 0 && py < h) {
            pts.push({
              x: px + j() * settings.jitterX,
              y: py + j() * settings.jitterY,
              // Rotation is in degrees everywhere (canvas rotate and SVG
              // rotate both take degrees); the angle itself is in radians.
              rotation: ang * (180 / Math.PI) + j() * settings.jitterRotation,
            });
          }
        }
      }
      break;
    }
    default:
      break;
  }
  return pts;
}

// Cheap dot-count estimate, used to refuse grids that would freeze the
// tab (spacing 1 on a 2000px canvas is ~4M dots, drawn one canvas op at
// a time). Square/hexagonal are exact; radial is an area approximation.
function estimateGridCount(w, h, settings) {
  const s = Math.max(1, settings.spacing);
  if (settings.gridType === 'hexagonal') {
    const rowH = s * Math.sqrt(3) / 2;
    const rows = Math.floor((h + rowH) / rowH) + 1;
    const cols = Math.floor((w + s) / s) + 1;
    return rows * cols;
  }
  if (settings.gridType === 'radial') {
    const maxR = Math.sqrt((w / 2) * (w / 2) + (h / 2) * (h / 2));
    // Points outside the canvas are dropped, so the count is bounded by
    // the canvas area, not the full disc.
    return Math.ceil(Math.min(Math.PI * maxR * maxR, w * h) / (s * s)) + 1;
  }
  const cols = Math.floor((w + s) / s) + 1;
  const rows = Math.floor((h + s) / s) + 1;
  return cols * rows;
}

function drawShape(ctx, type, size, settings, brightness) {
  const t = size;
  const strokeOrFill = () => {
    if (settings.outlineMode) {
      ctx.lineWidth = Math.max(1, t * 0.1);
      ctx.stroke();
    } else {
      ctx.fill();
    }
  };
  switch (type) {
    case 'circle':
      ctx.beginPath();
      ctx.arc(0, 0, t / 2, 0, Math.PI * 2);
      strokeOrFill();
      break;
    case 'square': {
      const n = t / 2;
      if (settings.outlineMode) {
        ctx.lineWidth = Math.max(1, t * 0.1);
        ctx.strokeRect(-n, -n, t, t);
      } else {
        ctx.fillRect(-n, -n, t, t);
      }
      break;
    }
    case 'triangle': {
      const n = t * Math.sqrt(3) / 2;
      ctx.beginPath();
      ctx.moveTo(0, -n / 2);
      ctx.lineTo(-t / 2, n / 2);
      ctx.lineTo(t / 2, n / 2);
      ctx.closePath();
      strokeOrFill();
      break;
    }
    case 'hexagon': {
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const ang = Math.PI / 3 * i;
        const px = t / 2 * Math.cos(ang);
        const py = t / 2 * Math.sin(ang);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      strokeOrFill();
      break;
    }
    case 'character': {
      const chars = settings.characterString || '@#*+=-:. ';
      const idx = Math.floor(brightness * (chars.length - 1));
      ctx.font = `${settings.fontWeight} ${settings.fontSize}px ${settings.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(chars[idx] || chars[0], 0, 0);
      break;
    }
    default:
      ctx.beginPath();
      ctx.arc(0, 0, t / 2, 0, Math.PI * 2);
      strokeOrFill();
  }
}

// Threshold-matrix (4x4 Bayer) render. Writes pixels straight into an
// ImageData (one fillRect per pixel took seconds on a 2000 px image).
const BAYER4_HT = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
function hexRgb(hex) {
  const h = String(hex || '#000000').replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  return [parseInt(f.slice(0, 2), 16) || 0, parseInt(f.slice(2, 4), 16) || 0, parseInt(f.slice(4, 6), 16) || 0];
}
function ditherOn(s, i, x, y) {
  const lum = ((0.299 * s[i]) + (0.587 * s[i + 1]) + (0.114 * s[i + 2])) / 255;
  return lum <= BAYER4_HT[y % 4][x % 4] / 16;
}
function renderThresholdMatrix(ctx, imageData, settings) {
  const n = imageData.width;
  const a = imageData.height;
  const s = imageData.data;
  const out = ctx.getImageData(0, 0, n, a);
  const o = out.data;
  const [fr, fg, fb] = hexRgb(settings.foregroundColor);
  for (let y = 0; y < a; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const i = ((y * n) + x) * 4;
      if (ditherOn(s, i, x, y)) { o[i] = fr; o[i + 1] = fg; o[i + 2] = fb; o[i + 3] = 255; }
    }
  }
  ctx.putImageData(out, 0, 0);
}

// Dot size factor for a 0-1 brightness. A dot's ink is its AREA, so the
// diameter follows sqrt(darkness): a 50% grey now prints ~50% ink instead
// of ~20% (the linear mapping made every halftone too light and hollow).
// Characters keep the linear mapping (their glyph is picked separately).
function dotTone(brightness, settings) {
  const dark = Math.max(0, 1 - brightness);
  return settings.linearDots || settings.rendererType === 'character' ? dark : Math.sqrt(dark);
}

// Render the AM dot grid onto a canvas.
function renderAM(ctx, points, imageData, settings) {
  for (const p of points) {
    const brightness = samplePixel(imageData, p.x, p.y, settings);
    const size = (settings.minSize + (settings.maxSize - settings.minSize) * dotTone(brightness, settings))
      * settings.globalSize * settings.spacing;
    if (size < 0.1) continue;
    let color = settings.foregroundColor;
    if (settings.useSourceColors) color = getPixelColor(imageData, p.x, p.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.rotation) ctx.rotate(p.rotation * Math.PI / 180);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    drawShape(ctx, settings.rendererType, size, settings, brightness);
    ctx.restore();
  }
}

// Full render. Returns the canvas plus the grid points, so exports can
// reuse the exact dots the preview shows (same seeded jitter, same
// points) instead of generating a second, different grid.
function renderHalftone(processed, settings, reusePoints) {
  const { width, height } = processed;
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d');
  if (!settings.transparent) {
    ctx.fillStyle = settings.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }
  let points = null;
  if (settings.algorithm === 'dithering') {
    renderThresholdMatrix(ctx, processed, settings);
  } else {
    points = reusePoints || generateGrid(width, height, settings);
    renderAM(ctx, points, processed, settings);
  }
  return {
    canvas: cv,
    width,
    height,
    imageData: ctx.getImageData(0, 0, width, height),
    points,
  };
}

function svgEsc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// SVG export mirroring renderHalftone's output as vector primitives.
// Pass the preview's points (reusePoints) so the SVG matches the preview.
function renderSVG(processed, settings, reusePoints) {
  const n = processed.width;
  const a = processed.height;
  if (settings.algorithm === 'dithering') {
    let out = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${a}" viewBox="0 0 ${n} ${a}">`;
    if (!settings.transparent) out += `\n  <rect width="${n}" height="${a}" fill="${settings.backgroundColor}"/>`;
    // Horizontal runs merged into one path (a <rect> per pixel made SVGs
    // of millions of elements that browsers and editors choke on).
    const s = processed.data;
    const d = [];
    for (let y = 0; y < a; y += 1) {
      let start = -1;
      for (let x = 0; x <= n; x += 1) {
        const on = x < n && ditherOn(s, ((y * n) + x) * 4, x, y);
        if (on && start < 0) start = x;
        if (!on && start >= 0) { d.push(`M${start} ${y}h${x - start}v1h-${x - start}z`); start = -1; }
      }
    }
    out += `\n  <path fill="${settings.foregroundColor}" d="${d.join('')}"/>`;
    return `${out}\n</svg>`;
  }

  const points = reusePoints || generateGrid(n, a, settings);
  let out = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${a}" viewBox="0 0 ${n} ${a}">`;
  if (!settings.transparent) out += `\n  <rect width="${n}" height="${a}" fill="${settings.backgroundColor}"/>`;
  out += '\n  <g>';
  for (const p of points) {
    if (p.x < 0 || p.x > n || p.y < 0 || p.y > a) continue;
    const d = samplePixel(processed, p.x, p.y, settings);
    const size = (settings.minSize + (settings.maxSize - settings.minSize) * dotTone(d, settings))
      * settings.globalSize * settings.spacing;
    if (size < 0.1) continue;
    let color = settings.foregroundColor;
    if (settings.useSourceColors) color = getPixelColor(processed, p.x, p.y);
    const rot = p.rotation || 0;
    const transform = `translate(${p.x}, ${p.y})${rot !== 0 ? ` rotate(${rot})` : ''}`;
    const fill = settings.outlineMode ? 'none' : color;
    const stroke = settings.outlineMode ? color : 'none';
    const strokeW = settings.outlineMode ? Math.max(1, size * 0.1) : 0;
    switch (settings.rendererType) {
      case 'circle':
        out += `\n    <circle transform="${transform}" r="${size / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
        break;
      case 'square': {
        const half = size / 2;
        out += `\n    <rect transform="${transform}" x="${-half}" y="${-half}" width="${size}" height="${size}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
        break;
      }
      case 'triangle': {
        const n3 = size * Math.sqrt(3) / 2;
        out += `\n    <polygon transform="${transform}" points="0,${-n3 / 2} ${-size / 2},${n3 / 2} ${size / 2},${n3 / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
        break;
      }
      case 'hexagon': {
        let pts = '';
        for (let i = 0; i < 6; i += 1) {
          const ang = Math.PI / 3 * i;
          pts += `${size / 2 * Math.cos(ang)},${size / 2 * Math.sin(ang)} `;
        }
        out += `\n    <polygon transform="${transform}" points="${pts.trim()}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
        break;
      }
      case 'character': {
        const chars = settings.characterString || '@#*+=-:. ';
        const idx = Math.floor(d * (chars.length - 1));
        out += `\n    <text transform="${transform}" font-family="${svgEsc(settings.fontFamily)}" font-size="${settings.fontSize}" font-weight="${settings.fontWeight}" text-anchor="middle" dominant-baseline="central" fill="${color}">${svgEsc(chars[idx] || chars[0])}</text>`;
        break;
      }
      default:
        out += `\n    <circle transform="${transform}" r="${size / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>`;
    }
  }
  return `${out}\n  </g>\n</svg>`;
}

// Shared gate handling: module-level so it is not a hook dependency.
function handleGateBlock(pre, toast) {
  if (pre.reason === 'sign-in-required') {
    window.location.href = '/login';
    return;
  }
  if (pre.reason === 'loading') {
    toast.error('Checking access — please try again in a moment.');
    return;
  }
  toast.error('You can’t use Halftone Studio right now. See the banner above for details.');
}

function Section({ title, defaultOpen, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-gray-100 dark:border-gray-800">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.15em] text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
      >
        <span className="flex items-center gap-1.5"><Sliders size={11} /> {title}</span>
        <span className={`transform transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
      </button>
      {open && <div className="px-3 pb-3 space-y-3">{children}</div>}
    </div>
  );
}

function Control({ label, value, children }) {
  // Every slider shows its min/max range under the track (the reference
  // labels none). The range is read off the slider's own min/max props,
  // so a control can never display a range its slider does not have.
  const child = React.Children.only(children);
  const min = child && child.props ? child.props.min : undefined;
  const max = child && child.props ? child.props.max : undefined;
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{label}</label>
        <span className="text-[11px] font-bold text-gray-900 dark:text-white">{value}</span>
      </div>
      {children}
      {min !== undefined && max !== undefined && (
        <div className="flex items-center justify-between text-[9px] font-bold text-gray-400 dark:text-gray-500 mt-0.5">
          <span>{min}</span>
          <span>{max}</span>
        </div>
      )}
    </div>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <div>
      <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-bold focus:border-green-500 focus:ring-2 focus:ring-green-500/30 focus:outline-none"
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function Checkbox({ label, checked, onChange }) {
  return (
    <div className="flex items-center justify-between">
      <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{label}</label>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

export default function ToolHalftoneStudio() {
  const toast = useToast();
  const gate = useToolGate('halftoneStudio');
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const viewportRef = useRef(null);
  const panRef = useRef(null);
  const itemsRef = useRef([]);
  const denseRef = useRef(false);
  const [items, setItems] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [activePreset, setActivePreset] = useState(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [exportScale, setExportScale] = useState(1);
  const [dragOver, setDragOver] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [denseWarning, setDenseWarning] = useState(null);
  const [outSize, setOutSize] = useState(null);
  const processedRef = useRef(null);

  // Any manual tweak clears the active preset — the settings no longer
  // match the preset exactly, so the highlight must not claim they do.
  const patch = (key, value) => {
    setActivePreset(null);
    setSettings((s) => ({ ...s, [key]: value }));
  };

  function applyPreset(preset) {
    setSettings({ ...DEFAULT_SETTINGS, ...preset.settings });
    setActivePreset(preset.id);
  }

  function fitToView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function zoomBy(factor) {
    setZoom((z) => Math.max(0.1, Math.min(5, z * factor)));
  }

  // Built-in sample image: same single-image replace semantics as an
  // upload (addFiles), but the source is the procedural canvas image,
  // so no file picker and no gate surprise after the click — the gate is
  // checked first, exactly like an upload.
  async function loadSampleImage() {
    const pre = gate.preflight();
    if (!pre.allowed) { handleGateBlock(pre, toast); return; }
    const url = makeSampleImageDataUrl();
    try {
      const img = await loadImageElement(url);
      setItems((curr) => {
        curr.forEach((it) => { if (it.url && !it.url.startsWith('data:')) URL.revokeObjectURL(it.url); });
        return [{ id: uid(), url, img, name: 'Sample image' }];
      });
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setShowOriginal(false);
      setDenseWarning(null);
    } catch {
      toast.error('Could not build the sample image.');
    }
  }

  // Single-image tool: a new image always replaces the current one.
  // (Replace used to append while the preview/export always used
  // items[0], so the new image was completely invisible.)
  const addFiles = useCallback(async (rawFiles) => {
    const pre = gate.preflight();
    if (!pre.allowed) { handleGateBlock(pre, toast); return; }
    const valid = [];
    for (const f of rawFiles) {
      if (!f.type.startsWith('image/')) { toast.error(`${f.name}: not an image file.`); continue; }
      if (f.size > MAX_FILE_BYTES) { toast.error(`${f.name}: file too large (max 25 MB).`); continue; }
      valid.push(f);
    }
    if (!valid.length) return;
    if (valid.length > 1) toast.info('Halftone Studio works on one image at a time — using the first image.');
    const file = valid[0];
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(url);
      setItems((curr) => {
        curr.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
        return [{ id: uid(), url, img, name: file.name }];
      });
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setShowOriginal(false);
      setDenseWarning(null);
    } catch {
      URL.revokeObjectURL(url);
      toast.error(`${file.name}: could not read image.`);
    }
  }, [toast, gate]);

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

  function clearAll() {
    setItems((curr) => {
      curr.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
      return [];
    });
    processedRef.current = null;
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setShowOriginal(false);
    setDenseWarning(null);
    setOutSize(null);
  }

  // Restores every control to its default — settings and palette
  // (foreground/background live in DEFAULT_SETTINGS), plus the view and
  // export state that belongs to those settings (zoom, pan, compare
  // toggle, PNG scale, active preset). The loaded image is kept: reset
  // is about the settings, not the work.
  function resetSettings() {
    setSettings(DEFAULT_SETTINGS);
    setActivePreset(null);
    setShowOriginal(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setExportScale(1);
  }

  useEffect(() => { itemsRef.current = items; }, [items]);

  useEffect(() => () => {
    itemsRef.current.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
  }, []);

  const source = items[0];
  const sourceImg = source?.img || null;

  function randomizeColors() {
    const rand = () => `#${Array.from({ length: 6 }, () => '0123456789ABCDEF'[Math.floor(Math.random() * 16)]).join('')}`;
    setActivePreset(null);
    setSettings((s) => ({ ...s, foregroundColor: rand(), backgroundColor: rand() }));
  }

  function resetColors() {
    setActivePreset(null);
    setSettings((s) => ({ ...s, foregroundColor: '#000000', backgroundColor: '#ffffff' }));
  }

  // Process + render, debounced so dragging a slider re-renders once
  // instead of once per tick, and guarded so a grid too dense to draw
  // (e.g. spacing 1 on a 2000px canvas) never freezes the tab.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !sourceImg) return undefined;
    const timer = setTimeout(() => {
      const processed = processSource(sourceImg, settings);
      if (settings.algorithm === 'am') {
        const est = estimateGridCount(processed.width, processed.height, settings);
        if (est > MAX_DOTS) {
          if (!denseRef.current) {
            toast.error(`Grid too dense (about ${est.toLocaleString()} dots) — increase Spacing or lower Output Resolution.`);
          }
          denseRef.current = true;
          setDenseWarning({ dots: est });
          processedRef.current = { processed, points: null };
          return;
        }
      }
      denseRef.current = false;
      setDenseWarning(null);
      const out = renderHalftone(processed, settings);
      processedRef.current = { processed, points: out.points };
      cv.width = out.width;
      cv.height = out.height;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.putImageData(out.imageData, 0, 0);
      setOutSize({ width: out.width, height: out.height });
    }, RENDER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [sourceImg, settings, toast]);

  // Wheel zoom needs a non-passive listener: the React onWheel handler
  // cannot preventDefault, so scrolling over the canvas used to zoom
  // AND scroll the page at the same time.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !sourceImg) return undefined;
    const onWheelNative = (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      setZoom((z) => Math.max(0.1, Math.min(5, z * factor)));
    };
    el.addEventListener('wheel', onWheelNative, { passive: false });
    return () => el.removeEventListener('wheel', onWheelNative);
  }, [sourceImg]);

  // Pointer-based pan: works with mouse and touch (the old mouse-only
  // handlers left touch users unable to pan at all).
  function onPointerDown(e) {
    if (!sourceImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panRef.current = { x: e.clientX, y: e.clientY };
  }

  function onPointerMove(e) {
    if (!panRef.current) return;
    const dx = e.clientX - panRef.current.x;
    const dy = e.clientY - panRef.current.y;
    panRef.current = { x: e.clientX, y: e.clientY };
    setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
  }

  function onPointerUp() {
    panRef.current = null;
  }

  // Exports re-render from the stored processed image (reusing the
  // preview's exact grid points) instead of copying the display canvas,
  // which could be blank or stale if the render had not run yet.
  function renderExportCanvas() {
    const ref = processedRef.current;
    if (!ref) return null;
    const out = renderHalftone(ref.processed, settings, ref.points);
    const w = Math.round(out.width * exportScale);
    const h = Math.round(out.height * exportScale);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.drawImage(out.canvas, 0, 0, w, h);
    return cv;
  }

  function checkExportReady() {
    if (!sourceImg || !processedRef.current) return false;
    if (denseWarning) {
      toast.error('Grid too dense — increase Spacing or lower Output Resolution before exporting.');
      return false;
    }
    const pre = gate.preflight();
    if (!pre.allowed) { handleGateBlock(pre, toast); return false; }
    return true;
  }

  // Shared export-size guard: PNG and JPG share the same browser limit
  // and the same message, so a too-large export fails identically in
  // both formats instead of one silently succeeding.
  function checkExportSize() {
    const outW = Math.round(processedRef.current.processed.width * exportScale);
    const outH = Math.round(processedRef.current.processed.height * exportScale);
    if (outW > MAX_EXPORT_DIMENSION || outH > MAX_EXPORT_DIMENSION) {
      toast.error('Export too large for this browser — choose a smaller PNG Scale.');
      return null;
    }
    return { outW, outH };
  }

  function downloadPng() {
    if (!checkExportReady()) return;
    if (!checkExportSize()) return;
    const cv = renderExportCanvas();
    if (!cv) return;
    cv.toBlob((b) => {
      if (!b) {
        toast.error('Export failed — the image is too large for this browser. Try a smaller PNG Scale.');
        return;
      }
      downloadBlob(b, `halftone-${Date.now()}.png`);
      gate.charge().catch(() => {});
    }, 'image/png');
  }

  function downloadJpg() {
    if (!checkExportReady()) return;
    if (!checkExportSize()) return;
    const cv = renderExportCanvas();
    if (!cv) return;
    // JPEG has no alpha channel: a transparent halftone would export on
    // black, so flatten onto white first (same white the preview shows
    // behind a transparent background is not guaranteed — be explicit).
    let jpgCanvas = cv;
    if (settings.transparent) {
      jpgCanvas = document.createElement('canvas');
      jpgCanvas.width = cv.width;
      jpgCanvas.height = cv.height;
      const jctx = jpgCanvas.getContext('2d');
      jctx.fillStyle = '#ffffff';
      jctx.fillRect(0, 0, jpgCanvas.width, jpgCanvas.height);
      jctx.drawImage(cv, 0, 0);
    }
    jpgCanvas.toBlob((b) => {
      if (!b) {
        toast.error('Export failed — the image is too large for this browser. Try a smaller PNG Scale.');
        return;
      }
      downloadBlob(b, `halftone-${Date.now()}.jpg`);
      gate.charge().catch(() => {});
    }, 'image/jpeg', 0.92);
  }

  function downloadSvg() {
    if (!checkExportReady()) return;
    const ref = processedRef.current;
    if (settings.algorithm === 'dithering' && ref.processed.width * ref.processed.height > MAX_SVG_PIXELS) {
      toast.error('Threshold-matrix SVG would be too large — download PNG instead, or lower Output Resolution.');
      return;
    }
    if (settings.algorithm === 'am' && (ref.points?.length || 0) > MAX_DOTS) {
      toast.error('Grid too dense — increase Spacing or lower Output Resolution before exporting.');
      return;
    }
    const svg = renderSVG(ref.processed, settings, ref.points);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `halftone-${Date.now()}.svg`);
    gate.charge().catch(() => {});
  }

  async function copyToClipboard() {
    if (!checkExportReady() || exporting) return;
    if (typeof ClipboardItem === 'undefined') {
      toast.error('Clipboard image copy isn’t supported in this browser — download the PNG instead.');
      return;
    }
    setExporting(true);
    try {
      const cv = renderExportCanvas();
      if (!cv) return;
      const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
      if (!blob) {
        toast.error('Copy failed — the image is too large for this browser. Try a smaller PNG Scale.');
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast.success('Image copied to clipboard!');
      gate.charge().catch(() => {});
    } catch {
      toast.error('Failed to copy image to clipboard.');
    } finally {
      setExporting(false);
    }
  }

  const isAM = settings.algorithm === 'am';
  const isDither = settings.algorithm === 'dithering';
  const modeLabel = isAM ? 'Halftone' : 'Threshold Matrix';
  // Explicit export pixel dimensions at the chosen scale, shown in the
  // Export section so a download is never a surprise size.
  const exportDims = outSize
    ? { width: Math.round(outSize.width * exportScale), height: Math.round(outSize.height * exportScale) }
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('halftoneStudio') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1200px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-6 animate-slide-up">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-red-500 text-white flex items-center justify-center shadow-lg shrink-0">
              <Dices size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold">Halftone Studio</h1>
                <CreditCostBadge cost={gate.cost} />
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Professional halftone & stippling generator — amplitude-modulation dot grids, threshold matrices and character patterns. Export PNG, JPG, SVG or copy to clipboard — or start instantly with the built-in sample image.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="Halftone Studio" onSignIn={() => window.location.href = '/login'} />

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5">
            {/* Left: workspace */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-4 sm:p-5">
              {!sourceImg ? (
                <div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={onDrop}
                    className={`w-full min-h-[300px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors ${
                      dragOver
                        ? 'border-orange-500 bg-orange-50 dark:bg-orange-900/20'
                        : 'border-gray-200 dark:border-gray-700 hover:border-orange-400 dark:hover:border-orange-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-red-500 text-white flex items-center justify-center mb-3 shadow-md">
                      <Upload size={20} />
                    </div>
                    <p className="text-sm font-bold mb-1">Choose Image</p>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">or drag and drop · up to 25 MB</p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={onFileChange}
                      className="hidden"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={loadSampleImage}
                    className="mt-3 w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                  >
                    <ImageIcon size={12} /> Try a sample image — no upload needed
                  </button>
                  <p className="mt-2 text-center text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                    Built-in sample: gradient sky, sun and hills over a black-to-white ramp — try every style, grid and preset instantly.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold truncate max-w-[220px]">{source.name || 'image'}</p>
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

                  {denseWarning && (
                    <div className="mb-3 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-100 px-3 py-2 text-[11px] font-bold leading-relaxed">
                      Grid too dense (about {denseWarning.dots.toLocaleString()} dots) — increase Spacing or lower Output Resolution. Exports are paused until the grid fits.
                    </div>
                  )}

                  <div
                    ref={viewportRef}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                    className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-100 dark:border-gray-800 flex items-center justify-center relative touch-none"
                    style={{ height: 'min(60vh, 480px)', cursor: 'grab' }}
                  >
                    <canvas
                      ref={canvasRef}
                      className="max-w-full max-h-full"
                      style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, imageRendering: 'pixelated', transformOrigin: 'center', display: showOriginal ? 'none' : undefined }}
                    />
                    {/* Before/after: the untouched source image, under the
                        same zoom/pan transform as the halftone canvas, so
                        the compare is at the same position and scale. */}
                    <img
                      src={source.url}
                      alt="Original"
                      draggable={false}
                      className="max-w-full max-h-full"
                      style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center', display: showOriginal ? undefined : 'none' }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                    <div className="flex items-center gap-1.5">
                      <div className="flex rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700">
                        <button
                          type="button"
                          onClick={() => setShowOriginal(false)}
                          className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${!showOriginal ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                        >
                          Halftone
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowOriginal(true)}
                          className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${showOriginal ? 'bg-orange-500 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
                        >
                          Original
                        </button>
                      </div>
                      <button
                        type="button"
                        onPointerDown={() => setShowOriginal(true)}
                        onPointerUp={() => setShowOriginal(false)}
                        onPointerLeave={() => setShowOriginal(false)}
                        onPointerCancel={() => setShowOriginal(false)}
                        className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        Hold to compare
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => zoomBy(1 / 1.25)}
                        aria-label="Zoom out"
                        className="w-6 h-6 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        −
                      </button>
                      <span className="text-[10px] text-gray-500 dark:text-gray-400">Zoom: <b className="text-gray-800 dark:text-gray-200">{Math.round(zoom * 100)}%</b></span>
                      <button
                        type="button"
                        onClick={() => zoomBy(1.25)}
                        aria-label="Zoom in"
                        className="w-6 h-6 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={fitToView}
                        className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        Fit to view
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[10px] text-gray-500 dark:text-gray-400">
                    <div className="flex gap-3">
                      <span>Mode: <b className="text-gray-800 dark:text-gray-200">{modeLabel}</b></span>
                      <span>Dimensions: <b className="text-gray-800 dark:text-gray-200">{outSize ? `${outSize.width} x ${outSize.height}` : `${sourceImg.naturalWidth} x ${sourceImg.naturalHeight}`}</b></span>
                    </div>
                    <span className="flex items-center gap-1"><Move size={10} /> drag to pan · scroll to zoom</span>
                  </div>
                </div>
              )}
            </div>

            {/* Right: controls */}
            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden h-fit lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-88px)] overflow-y-auto">
              <Section title="Presets" defaultOpen>
                <div className="grid grid-cols-2 gap-1.5">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p)}
                      title={p.hint}
                      className={`px-2 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-colors ${
                        activePreset === p.id
                          ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white shadow-sm'
                          : 'border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  A preset resets every setting, then applies its look. Tweak any control after applying — the highlight clears once you do.
                </p>
              </Section>

              <Section title="Canvas & Adjustments" defaultOpen>
                <Select
                  label="Algorithm"
                  value={settings.algorithm}
                  onChange={(v) => patch('algorithm', v)}
                  options={[
                    { value: 'am', label: 'Amplitude Modulation' },
                    { value: 'dithering', label: 'Threshold Matrix' },
                  ]}
                />
                <Select
                  label="Fit Mode"
                  value={settings.fitMode}
                  onChange={(v) => patch('fitMode', v)}
                  options={[
                    { value: 'fit', label: 'Fit' },
                    { value: 'fill', label: 'Fill' },
                    { value: 'fitSquare', label: 'Fit to Square' },
                    { value: 'stretch', label: 'Stretch' },
                  ]}
                />
                <Select
                  label="Output Resolution"
                  value={String(settings.baseResolution)}
                  onChange={(v) => patch('baseResolution', Number(v))}
                  options={[
                    { value: '1000', label: '1000 px' },
                    { value: '1500', label: '1500 px' },
                    { value: '2000', label: '2000 px' },
                    { value: '3000', label: '3000 px' },
                  ]}
                />
                <Control label="Blur" value={settings.blur}>
                  <input type="range" min={0} max={20} step={0.1} value={settings.blur} onChange={(e) => patch('blur', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Gamma" value={settings.gamma}>
                  <input type="range" min={0.1} max={5} step={0.1} value={settings.gamma} onChange={(e) => patch('gamma', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Contrast" value={settings.contrast}>
                  <input type="range" min={-100} max={100} value={settings.contrast} onChange={(e) => patch('contrast', Number(e.target.value))} className="w-full" />
                </Control>
              </Section>

              {isAM && (
                <Section title="Grid Settings" defaultOpen>
                  <Select
                    label="Grid Type"
                    value={settings.gridType}
                    onChange={(v) => patch('gridType', v)}
                    options={[
                      { value: 'square', label: 'Square' },
                      { value: 'hexagonal', label: 'Hexagonal' },
                      { value: 'radial', label: 'Radial' },
                    ]}
                  />
                  <Control label="Spacing" value={settings.spacing}>
                    <input type="range" min={1} max={200} value={settings.spacing} onChange={(e) => patch('spacing', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Rotation" value={settings.rotation}>
                    <input type="range" min={-360} max={360} value={settings.rotation} onChange={(e) => patch('rotation', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Jitter X" value={settings.jitterX}>
                    <input type="range" min={0} max={50} step={0.1} value={settings.jitterX} onChange={(e) => patch('jitterX', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Jitter Y" value={settings.jitterY}>
                    <input type="range" min={0} max={50} step={0.1} value={settings.jitterY} onChange={(e) => patch('jitterY', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Jitter Rotation" value={settings.jitterRotation}>
                    <input type="range" min={0} max={180} value={settings.jitterRotation} onChange={(e) => patch('jitterRotation', Number(e.target.value))} className="w-full" />
                  </Control>
                </Section>
              )}

              {!isDither && (
                <Section title="Sampling & Channels">
                  <Select
                    label="Channel"
                    value={settings.channel}
                    onChange={(v) => patch('channel', v)}
                    options={[
                      { value: 'luminance', label: 'Luminance' },
                      { value: 'inverseLuminance', label: 'Inverse Luminance' },
                      { value: 'red', label: 'Red' },
                      { value: 'green', label: 'Green' },
                      { value: 'blue', label: 'Blue' },
                      { value: 'alpha', label: 'Alpha' },
                    ]}
                  />
                  <Checkbox label="Invert Channel" checked={settings.invertChannel} onChange={(v) => patch('invertChannel', v)} />
                </Section>
              )}

              {isAM && (
                <Section title="Dots & Patterns">
                  <Select
                    label="Style"
                    value={settings.rendererType}
                    onChange={(v) => patch('rendererType', v)}
                    options={[
                      { value: 'circle', label: 'Circle' },
                      { value: 'square', label: 'Square' },
                      { value: 'triangle', label: 'Triangle' },
                      { value: 'hexagon', label: 'Hexagon' },
                      { value: 'character', label: 'Character' },
                    ]}
                  />
                  <Checkbox label="Outline Mode" checked={settings.outlineMode} onChange={(v) => patch('outlineMode', v)} />
                  <Checkbox label="Classic linear dots (lighter)" checked={!!settings.linearDots} onChange={(v) => patch('linearDots', v)} />
                  <Control label="Min Size" value={settings.minSize}>
                    <input type="range" min={0} max={2} step={0.01} value={settings.minSize} onChange={(e) => patch('minSize', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Max Size" value={settings.maxSize}>
                    <input type="range" min={0} max={2} step={0.01} value={settings.maxSize} onChange={(e) => patch('maxSize', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Global Size" value={settings.globalSize}>
                    <input type="range" min={0.1} max={3} step={0.1} value={settings.globalSize} onChange={(e) => patch('globalSize', Number(e.target.value))} className="w-full" />
                  </Control>
                </Section>
              )}

              {isAM && settings.rendererType === 'character' && (
                <Section title="Character Settings" defaultOpen>
                  <div>
                    <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">Characters</label>
                    <input
                      type="text"
                      value={settings.characterString}
                      placeholder="@#*+=-:. "
                      onChange={(e) => patch('characterString', e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-mono focus:border-green-500 focus:ring-2 focus:ring-green-500/30 focus:outline-none"
                    />
                    <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed mt-1">
                      Type the characters to draw with — darkest first, lightest last. A single character draws that character everywhere.
                    </p>
                  </div>
                  <Select
                    label="Font Family"
                    value={settings.fontFamily}
                    onChange={(v) => patch('fontFamily', v)}
                    options={[
                      { value: 'monospace', label: 'Monospace' },
                      { value: 'serif', label: 'Serif' },
                      { value: 'sans-serif', label: 'Sans Serif' },
                      { value: 'cursive', label: 'Cursive' },
                    ]}
                  />
                  <Control label="Font Size" value={settings.fontSize}>
                    <input type="range" min={6} max={48} value={settings.fontSize} onChange={(e) => patch('fontSize', Number(e.target.value))} className="w-full" />
                  </Control>
                  <Control label="Font Weight" value={settings.fontWeight}>
                    <input type="range" min={100} max={900} step={100} value={settings.fontWeight} onChange={(e) => patch('fontWeight', Number(e.target.value))} className="w-full" />
                  </Control>
                </Section>
              )}

              <Section title="Colors & Palette">
                {!isDither && (
                  <Select
                    label="Color Count"
                    value={settings.useSourceColors ? 'source' : '2'}
                    onChange={(v) => patch('useSourceColors', v === 'source')}
                    options={[
                      { value: '2', label: '2 Colors' },
                      { value: 'source', label: 'Source Colors' },
                    ]}
                  />
                )}
                <Checkbox label="Transparent Background" checked={!!settings.transparent} onChange={(v) => patch('transparent', v)} />
                {(!settings.useSourceColors || isDither) && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">Foreground</label>
                        <input
                          type="color"
                          value={settings.foregroundColor}
                          onChange={(e) => patch('foregroundColor', e.target.value)}
                          className="w-full h-9 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">Background</label>
                        <input
                          type="color"
                          value={settings.backgroundColor}
                          onChange={(e) => patch('backgroundColor', e.target.value)}
                          className="w-full h-9 rounded-lg border border-gray-200 dark:border-gray-700 cursor-pointer"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={randomizeColors}
                        className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-sm hover:opacity-90 transition-opacity"
                      >
                        <RefreshCw size={11} /> Randomize
                      </button>
                      <button
                        onClick={resetColors}
                        className="px-2 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        Reset
                      </button>
                    </div>
                  </>
                )}
              </Section>

              <Section title="Export">
                <div>
                  <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">PNG Scale</label>
                  <select
                    value={exportScale}
                    onChange={(e) => setExportScale(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-bold focus:border-green-500 focus:ring-2 focus:ring-green-500/30 focus:outline-none"
                  >
                    {[1, 2, 4, 8].map((s) => <option key={s} value={s}>{s}x Scale</option>)}
                  </select>
                </div>
                {exportDims ? (
                  <p className="text-[10px] text-gray-500 dark:text-gray-400">
                    Export size: <b className="text-gray-800 dark:text-gray-200">{exportDims.width} × {exportDims.height} px</b> at {exportScale}x
                  </p>
                ) : (
                  <p className="text-[10px] text-gray-500 dark:text-gray-400">Export size: load an image to see dimensions.</p>
                )}
                <button
                  onClick={downloadPng}
                  disabled={!sourceImg || !gate.allowed}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                >
                  <Download size={12} /> Download PNG
                </button>
                <button
                  onClick={downloadJpg}
                  disabled={!sourceImg || !gate.allowed}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 text-white text-[10px] font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                >
                  <Download size={12} /> Download JPG
                </button>
                <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  JPG has no transparency — a transparent background exports on white.
                </p>
                <button
                  onClick={downloadSvg}
                  disabled={!sourceImg || !gate.allowed}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ImageIcon size={12} /> Download SVG (Vector)
                </button>
                <button
                  onClick={copyToClipboard}
                  disabled={!sourceImg || exporting || !gate.allowed}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Copy size={12} /> {exporting ? 'Copying…' : 'Copy to Clipboard'}
                </button>
              </Section>

              <div className="px-3 py-3 border-t border-gray-100 dark:border-gray-800">
                <button
                  onClick={resetSettings}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <RefreshCw size={12} /> Reset Settings
                </button>
              </div>

              <div className="px-3 py-3 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed space-y-1.5">
                <p><strong className="text-gray-700 dark:text-gray-300">100% local:</strong> everything runs in your browser — nothing is uploaded.</p>
                <p><strong className="text-gray-700 dark:text-gray-300">Tip:</strong> try a Preset first, or bump <em>Spacing</em> up for stippling, or switch to <em>Character</em> style for ASCII-like halftone. Hold the compare button to peek at the original.</p>
                <p className="flex items-center gap-1"><Sparkles size={10} className="text-orange-500" /> Created with ❤️ by CSV Tree.</p>
              </div>
            </aside>
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>
    </div>
  );
}
