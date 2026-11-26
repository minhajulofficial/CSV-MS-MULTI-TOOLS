// Dither Studio — premium image dithering, cloned feature-for-feature from
// ditherstudio.designwithabir.com into the CSV Tree tool framework.
//
// Pure browser-side: thresholds, Bayer ordered dithering, error diffusion
// (Floyd–Steinberg / Atkinson / Sierra / Jarvis / Stucki / Burkes),
// scanlines, crosshatch and dot halftone, plus adjustments, effects,
// palette mapping and PNG / SVG / clipboard export.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Upload, RefreshCw, Trash2, Download, Copy,
  Image as ImageIcon, Grid3x3, Sliders, Sparkles, Move,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';

const MAX_FILE_BYTES = 25 * 1024 * 1024;

// Bayer matrices (ordered dithering).
const BAYER2 = [[0, 2], [3, 1]].map((r) => r.map((t) => (t + 0.5) / 4));
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
].map((r) => r.map((t) => (t + 0.5) / 16));
const BAYER8 = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
].map((r) => r.map((t) => (t + 0.5) / 64));
const BAYER2_RAW = [[0, 2], [3, 1]];
// 16x16 Bayer, built by the standard quadrant recursion from BAYER2
// (top-left 4M, top-right 4M+2, bottom-left 4M+3, bottom-right 4M+1).
// The old bit-interleave formula was wrong: it produced a permutation
// of 0..255 but not a Bayer matrix (255/256 cells differed from the
// recursive construction, and it did not even reproduce BAYER2).
function expandBayer(m) {
  const n = m.length;
  const out = Array.from({ length: n * 2 }, () => Array(n * 2).fill(0));
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      out[y][x] = 4 * m[y][x];
      out[y][x + n] = 4 * m[y][x] + 2;
      out[y + n][x] = 4 * m[y][x] + 3;
      out[y + n][x + n] = 4 * m[y][x] + 1;
    }
  }
  return out;
}
const BAYER16 = expandBayer(expandBayer(expandBayer(BAYER2_RAW)))
  .map((r) => r.map((t) => (t + 0.5) / 256));

// Error diffusion kernels.
const DIFFUSION = {
  atkinson: {
    matrix: [
      { dx: 1, dy: 0, factor: 1 }, { dx: 2, dy: 0, factor: 1 },
      { dx: -1, dy: 1, factor: 1 }, { dx: 0, dy: 1, factor: 1 },
      { dx: 1, dy: 1, factor: 1 }, { dx: 0, dy: 2, factor: 1 },
    ],
    divisor: 8,
  },
  floydSteinberg: {
    matrix: [
      { dx: 1, dy: 0, factor: 7 }, { dx: -1, dy: 1, factor: 3 },
      { dx: 0, dy: 1, factor: 5 }, { dx: 1, dy: 1, factor: 1 },
    ],
    divisor: 16,
  },
  // Full Sierra (3-row), not Sierra Lite: 10 taps, divisor 32.
  sierra: {
    matrix: [
      { dx: 1, dy: 0, factor: 5 }, { dx: 2, dy: 0, factor: 3 },
      { dx: -2, dy: 1, factor: 2 }, { dx: -1, dy: 1, factor: 4 },
      { dx: 0, dy: 1, factor: 5 }, { dx: 1, dy: 1, factor: 4 },
      { dx: 2, dy: 1, factor: 2 },
      { dx: -1, dy: 2, factor: 2 }, { dx: 0, dy: 2, factor: 3 },
      { dx: 1, dy: 2, factor: 2 },
    ],
    divisor: 32,
  },
  jarvis: {
    matrix: [
      { dx: 1, dy: 0, factor: 7 }, { dx: 2, dy: 0, factor: 5 },
      { dx: -2, dy: 1, factor: 3 }, { dx: -1, dy: 1, factor: 5 },
      { dx: 0, dy: 1, factor: 7 }, { dx: 1, dy: 1, factor: 5 },
      { dx: 2, dy: 1, factor: 3 },
      { dx: -2, dy: 2, factor: 1 }, { dx: -1, dy: 2, factor: 3 },
      { dx: 0, dy: 2, factor: 5 }, { dx: 1, dy: 2, factor: 3 },
      { dx: 2, dy: 2, factor: 1 },
    ],
    divisor: 48,
  },
  stucki: {
    matrix: [
      { dx: 1, dy: 0, factor: 8 }, { dx: 2, dy: 0, factor: 4 },
      { dx: -2, dy: 1, factor: 2 }, { dx: -1, dy: 1, factor: 4 },
      { dx: 0, dy: 1, factor: 8 }, { dx: 1, dy: 1, factor: 4 },
      { dx: 2, dy: 1, factor: 2 },
      { dx: -2, dy: 2, factor: 1 }, { dx: -1, dy: 2, factor: 2 },
      { dx: 0, dy: 2, factor: 4 }, { dx: 1, dy: 2, factor: 2 },
      { dx: 2, dy: 2, factor: 1 },
    ],
    divisor: 42,
  },
  burkes: {
    matrix: [
      { dx: 1, dy: 0, factor: 8 }, { dx: 2, dy: 0, factor: 4 },
      { dx: -2, dy: 1, factor: 2 }, { dx: -1, dy: 1, factor: 4 },
      { dx: 0, dy: 1, factor: 8 }, { dx: 1, dy: 1, factor: 4 },
      { dx: 2, dy: 1, factor: 2 },
    ],
    divisor: 32,
  },
};

function hexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function nearestColor(r, g, b, palette) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < palette.length; i += 1) {
    const [cr, cg, cb] = palette[i];
    const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return palette[best];
}

// Ordered dither (Bayer).
function applyOrderedDither(data, w, h, matrix, palette, threshold = 127) {
  const mlen = matrix.length;
  const bias = (127 - threshold) / 255;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const d = (y * w + x) * 4;
      const lum = (data[d] + data[d + 1] + data[d + 2]) / 3 / 255;
      const thresh = matrix[y % mlen][x % mlen];
      const v = (lum + bias >= thresh) ? 1 : 0;
      const idx = Math.min(palette.length - 1, Math.floor(v * (palette.length - 1)));
      const [r, g, b] = palette[idx];
      data[d] = r; data[d + 1] = g; data[d + 2] = b;
    }
  }
}

// Error diffusion.
function applyDiffusion(data, w, h, kernel, palette, threshold = 127) {
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const d = (y * w + x) * 4;
      const r = data[d]; const g = data[d + 1]; const b = data[d + 2];
      const [pr, pg, pb] = nearestColor(r, g, b, palette);
      const er = r - pr; const eg = g - pg; const eb = b - pb;
      data[d] = pr; data[d + 1] = pg; data[d + 2] = pb;
      for (const { dx, dy, factor } of kernel.matrix) {
        const nx = x + dx; const ny = y + dy;
        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          const nd = (ny * w + nx) * 4;
          const c = factor / kernel.divisor;
          data[nd] = Math.max(0, Math.min(255, data[nd] + er * c));
          data[nd + 1] = Math.max(0, Math.min(255, data[nd + 1] + eg * c));
          data[nd + 2] = Math.max(0, Math.min(255, data[nd + 2] + eb * c));
        }
      }
    }
  }
}

function applyThreshold(data, palette, threshold) {
  for (let i = 0; i < data.length; i += 4) {
    const on = (data[i] + data[i + 1] + data[i + 2]) / 3 >= threshold ? 1 : 0;
    const idx = Math.min(palette.length - 1, Math.floor(on * (palette.length - 1)));
    const [r, g, b] = palette[idx];
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
  }
}

function applyRandomNoise(data, palette, threshold) {
  for (let i = 0; i < data.length; i += 4) {
    const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
    const on = (lum + (Math.random() - 0.5) * 50) >= threshold ? 1 : 0;
    const idx = Math.min(palette.length - 1, Math.floor(on * (palette.length - 1)));
    const [r, g, b] = palette[idx];
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
  }
}

// Scanlines (h = horizontal lines, v = vertical).
function applyScanlines(data, w, h, vertical, palette, threshold) {
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const d = (y * w + x) * 4;
      const lum = (data[d] + data[d + 1] + data[d + 2]) / 3;
      const on = ((vertical ? x % 2 === 0 : y % 2 === 0) && lum >= threshold) ? 1 : 0;
      const idx = Math.min(palette.length - 1, Math.floor(on * (palette.length - 1)));
      const [r, g, b] = palette[idx];
      data[d] = r; data[d + 1] = g; data[d + 2] = b;
    }
  }
}

function applyCrosshatch(data, w, h, palette, threshold = 127) {
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const d = (y * w + x) * 4;
      const lum = (data[d] + data[d + 1] + data[d + 2]) / 3;
      const f = Math.max(0, Math.min(255, threshold - 27));
      const m = Math.max(0, Math.min(255, threshold + 73));
      const on = (y % 4 === 0 || x % 4 === 0) ? (lum >= f ? 1 : 0) : (lum >= m ? 1 : 0);
      const idx = Math.min(palette.length - 1, Math.floor(on * (palette.length - 1)));
      const [r, g, b] = palette[idx];
      data[d] = r; data[d + 1] = g; data[d + 2] = b;
    }
  }
}

// Dot halftone: 4x4 cell, radius ∝ local luminance.
function applyDotHalftone(data, w, h, palette, threshold = 127, n = 4) {
  const bias = (127 - threshold) / 255;
  for (let cy = 0; cy < h; cy += n) {
    for (let cx = 0; cx < w; cx += n) {
      let sum = 0;
      let count = 0;
      for (let oy = 0; oy < n && cy + oy < h; oy += 1) {
        for (let ox = 0; ox < n && cx + ox < w; ox += 1) {
          const d = ((cy + oy) * w + (cx + ox)) * 4;
          sum += (data[d] + data[d + 1] + data[d + 2]) / 3;
          count += 1;
        }
      }
      const avg = sum / count;
      const radius = Math.max(0, Math.min(1, avg / 255 + bias)) * (n / 2);
      for (let oy = 0; oy < n && cy + oy < h; oy += 1) {
        for (let ox = 0; ox < n && cx + ox < w; ox += 1) {
          const d = ((cy + oy) * w + (cx + ox)) * 4;
          const dist = Math.sqrt((ox - n / 2) ** 2 + (oy - n / 2) ** 2);
          const on = dist <= radius ? 1 : 0;
          const idx = Math.min(palette.length - 1, Math.floor(on * (palette.length - 1)));
          const [r, g, b] = palette[idx];
          data[d] = r; data[d + 1] = g; data[d + 2] = b;
        }
      }
    }
  }
}

// Highlights / midtones / shadows — trapezoid blend from the source app.
function applyToneAdjustment(data, highlights, midtones, shadows) {
  const hE = (highlights + 100) / 100;
  const mE = (midtones + 100) / 100;
  const sE = (shadows + 100) / 100;
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c += 1) {
      let v = data[i + c] / 255;
      const d = (1 - v) ** 2;
      const g = v ** 2;
      const m = 1 - d - g;
      v = v * d * sE + v * m * mE + v * g * hE;
      data[i + c] = Math.max(0, Math.min(255, v * 255));
    }
  }
}

function applyBrightnessContrast(data, brightness, contrast) {
  const b = (brightness / 100) * 255;
  const cf = (contrast + 100) / 100;
  const off = 128 * (1 - cf);
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c += 1) {
      let v = data[i + c];
      v = v * cf + off + b;
      data[i + c] = Math.max(0, Math.min(255, v));
    }
  }
}

function applyInvert(data) {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255 - data[i];
    data[i + 1] = 255 - data[i + 1];
    data[i + 2] = 255 - data[i + 2];
  }
}

// Box blur, separable (two 1-D passes) so radius 20 stays fast:
// O(w*h) per pass instead of O(r^2) per pixel. Edge windows are
// clipped the same way as the old 2-D loop, so results match.
function applyBlur(data, w, h, radius) {
  if (radius <= 0) return;
  const tmp = new Float32Array(data.length);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let r = 0; let g = 0; let b = 0; let n = 0;
      for (let dx = -radius; dx <= radius; dx += 1) {
        const px = x + dx;
        if (px >= 0 && px < w) {
          const d = (y * w + px) * 4;
          r += data[d]; g += data[d + 1]; b += data[d + 2]; n += 1;
        }
      }
      const d = (y * w + x) * 4;
      tmp[d] = r / n; tmp[d + 1] = g / n; tmp[d + 2] = b / n;
    }
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let r = 0; let g = 0; let b = 0; let n = 0;
      for (let dy = -radius; dy <= radius; dy += 1) {
        const py = y + dy;
        if (py >= 0 && py < h) {
          const d = (py * w + x) * 4;
          r += tmp[d]; g += tmp[d + 1]; b += tmp[d + 2]; n += 1;
        }
      }
      const d = (y * w + x) * 4;
      data[d] = r / n; data[d + 1] = g / n; data[d + 2] = b / n;
    }
  }
}

function applyGrain(data, amount) {
  if (amount <= 0) return;
  const scale = amount / 100;
  for (let i = 0; i < data.length; i += 4) {
    const n = (Math.random() - 0.5) * 510 * scale;
    data[i] = Math.max(0, Math.min(255, data[i] + n));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
  }
}

function applyPosterize(data, levels) {
  if (levels <= 0 || levels >= 255) return;
  const q = 255 / (levels - 1);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.round(data[i] / q) * q;
    data[i + 1] = Math.round(data[i + 1] / q) * q;
    data[i + 2] = Math.round(data[i + 2] / q) * q;
  }
}

function applyPixelate(data, w, h, size) {
  if (size <= 0) return;
  for (let y = 0; y < h; y += size) {
    for (let x = 0; x < w; x += size) {
      const d = (y * w + x) * 4;
      const r = data[d]; const g = data[d + 1]; const b = data[d + 2];
      for (let oy = 0; oy < size && y + oy < h; oy += 1) {
        for (let ox = 0; ox < size && x + ox < w; ox += 1) {
          const nd = ((y + oy) * w + (x + ox)) * 4;
          data[nd] = r; data[nd + 1] = g; data[nd + 2] = b;
        }
      }
    }
  }
}

const ALGORITHMS = [
  { group: 'Basic', value: 'threshold', label: 'Threshold' },
  { group: 'Basic', value: 'random', label: 'Random Noise' },
  { group: 'Ordered (Bayer)', value: 'bayer2', label: 'Bayer 2x2' },
  { group: 'Ordered (Bayer)', value: 'bayer4', label: 'Bayer 4x4' },
  { group: 'Ordered (Bayer)', value: 'bayer8', label: 'Bayer 8x8' },
  { group: 'Ordered (Bayer)', value: 'bayer16', label: 'Bayer 16x16' },
  { group: 'Diffusion', value: 'floyd-steinberg', label: 'Floyd-Steinberg' },
  { group: 'Diffusion', value: 'atkinson', label: 'Atkinson' },
  { group: 'Diffusion', value: 'sierra', label: 'Sierra' },
  { group: 'Diffusion', value: 'jarvis', label: 'Jarvis-Judice-Ninke' },
  { group: 'Diffusion', value: 'stucki', label: 'Stucki' },
  { group: 'Diffusion', value: 'burkes', label: 'Burkes' },
  { group: 'Pattern', value: 'scanlines', label: 'Horizontal Scanlines' },
  { group: 'Pattern', value: 'scanlines-v', label: 'Vertical Scanlines' },
  { group: 'Pattern', value: 'crosshatch', label: 'Crosshatch' },
  { group: 'Pattern', value: 'halftone', label: 'Dot Halftone' },
];

const EXPORT_SCALES = [1, 2, 4, 8];

// Error-diffusion methods: the Filter Threshold slider does not apply
// to them (applyDiffusion quantises to the nearest palette colour),
// so the slider is disabled for these (see the Algorithm section).
const DIFFUSION_METHODS = ['floyd-steinberg', 'atkinson', 'sierra', 'jarvis', 'stucki', 'burkes'];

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

function runPipeline(data, w, h, settings) {
  if (settings.blur > 0) applyBlur(data, w, h, settings.blur);
  if (settings.grain > 0) applyGrain(data, settings.grain);
  if (settings.posterize > 0) applyPosterize(data, settings.posterize);
  if (settings.pixelate > 0) applyPixelate(data, w, h, settings.pixelate);
  if (settings.highlights || settings.midtones || settings.shadows) {
    applyToneAdjustment(data, settings.highlights, settings.midtones, settings.shadows);
  }
  if (settings.brightness || settings.contrast) {
    applyBrightnessContrast(data, settings.brightness, settings.contrast);
  }
  if (settings.invert) applyInvert(data);

  const palette = settings.palette.map(hexToRgb);

  // Downsample when pixel size > 1 so blocks are chunky (matches the source app).
  let workW = w;
  let workH = h;
  let work = data;
  let offscreen = null;
  if (settings.pixelSize > 1) {
    workW = Math.max(1, Math.floor(w / settings.pixelSize));
    workH = Math.max(1, Math.floor(h / settings.pixelSize));
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = w;
    srcCanvas.height = h;
    srcCanvas.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
    const small = document.createElement('canvas');
    small.width = workW;
    small.height = workH;
    const sctx = small.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(srcCanvas, 0, 0, workW, workH);
    work = sctx.getImageData(0, 0, workW, workH).data;
    offscreen = small;
  }

  switch (settings.algorithm) {
    case 'threshold': applyThreshold(work, palette, settings.threshold); break;
    case 'random': applyRandomNoise(work, palette, settings.threshold); break;
    case 'bayer2': applyOrderedDither(work, workW, workH, BAYER2, palette, settings.threshold); break;
    case 'bayer4': applyOrderedDither(work, workW, workH, BAYER4, palette, settings.threshold); break;
    case 'bayer8': applyOrderedDither(work, workW, workH, BAYER8, palette, settings.threshold); break;
    case 'bayer16': applyOrderedDither(work, workW, workH, BAYER16, palette, settings.threshold); break;
    case 'floyd-steinberg': applyDiffusion(work, workW, workH, DIFFUSION.floydSteinberg, palette, settings.threshold); break;
    case 'atkinson': applyDiffusion(work, workW, workH, DIFFUSION.atkinson, palette, settings.threshold); break;
    case 'sierra': applyDiffusion(work, workW, workH, DIFFUSION.sierra, palette, settings.threshold); break;
    case 'jarvis': applyDiffusion(work, workW, workH, DIFFUSION.jarvis, palette, settings.threshold); break;
    case 'stucki': applyDiffusion(work, workW, workH, DIFFUSION.stucki, palette, settings.threshold); break;
    case 'burkes': applyDiffusion(work, workW, workH, DIFFUSION.burkes, palette, settings.threshold); break;
    case 'scanlines': applyScanlines(work, workW, workH, false, palette, settings.threshold); break;
    case 'scanlines-v': applyScanlines(work, workW, workH, true, palette, settings.threshold); break;
    case 'crosshatch': applyCrosshatch(work, workW, workH, palette, settings.threshold); break;
    case 'halftone': applyDotHalftone(work, workW, workH, palette, settings.threshold); break;
    default: break;
  }

  if (offscreen) {
    offscreen.getContext('2d').putImageData(new ImageData(work, workW, workH), 0, 0);
    const back = document.createElement('canvas');
    back.width = w;
    back.height = h;
    const bctx = back.getContext('2d');
    bctx.imageSmoothingEnabled = false;
    bctx.drawImage(offscreen, 0, 0, w, h);
    return bctx.getImageData(0, 0, w, h).data;
  }
  return data;
}

// RLE-style SVG: merges horizontal runs into 1px-tall rects, then vertically
// merges identical runs into taller rects (matches source getSVGString).
function toSvgString(data, w, h) {
  const runsByColor = new Map();
  let prev = [];
  for (let y = 0; y <= h; y += 1) {
    const row = [];
    if (y < h) {
      let startX = -1;
      let color = '';
      for (let x = 0; x <= w; x += 1) {
        let cur = '';
        if (x < w) {
          const d = (y * w + x) * 4;
          if (data[d + 3] >= 128) {
            cur = `#${data[d].toString(16).padStart(2, '0')}${data[d + 1].toString(16).padStart(2, '0')}${data[d + 2].toString(16).padStart(2, '0')}`;
          }
        }
        if (cur !== color) {
          if (color !== '') row.push({ startX, startY: y, width: x - startX, height: 1, color, updated: false });
          startX = x;
          color = cur;
        }
      }
    }
    const merged = [];
    prev.forEach((r) => { r.updated = false; });
    for (const r of row) {
      const match = prev.find((p) => !p.updated && p.startX === r.startX && p.width === r.width && p.color === r.color);
      if (match) { match.height += 1; match.updated = true; merged.push(match); }
      else { r.updated = true; merged.push(r); }
    }
    for (const r of prev) {
      if (!r.updated) {
        if (!runsByColor.has(r.color)) runsByColor.set(r.color, []);
        runsByColor.get(r.color).push(`M${r.startX},${r.startY} h${r.width} v${r.height} h-${r.width} z`);
      }
    }
    prev = merged;
  }
  // No background rect: transparent pixels have no shape, so a rect
  // would paint an arbitrary colour over them. Fully opaque images
  // are already covered edge to edge by the run paths.
  let svg = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">`;
  runsByColor.forEach((paths, color) => { svg += `<path d="${paths.join('')}" fill="${color}" />`; });
  svg += '</svg>';
  return svg;
}

function Section({ title, defaultOpen, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-gray-100 dark:border-gray-800">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
      >
        <span className="flex items-center gap-1.5"><Sliders size={11} /> {title}</span>
        <span className={`transform transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
      </button>
      {open && <div className="px-3 pb-3 space-y-3">{children}</div>}
    </div>
  );
}

function Control({ label, value, children }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{label}</label>
        <span className="text-[11px] font-bold text-gray-900 dark:text-white">{value}</span>
      </div>
      {children}
    </div>
  );
}

export default function ToolDitherStudio() {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const [items, setItems] = useState([]); // [{ id, url, img }]
  const [settings, setSettings] = useState({
    algorithm: 'bayer8',
    pixelSize: 1,
    threshold: 127,
    palette: ['#000000', '#ffffff'],
    highlights: 0,
    midtones: 0,
    shadows: 0,
    brightness: 0,
    contrast: 0,
    invert: false,
    blur: 0,
    grain: 0,
    posterize: 0,
    pixelate: 0,
    colorCount: 2,
  });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [exportScale, setExportScale] = useState(1);
  const [dragOver, setDragOver] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Which queued image is being edited (null = first in the queue).
  const [activeId, setActiveId] = useState(null);
  // Set by the Replace button so the next picker choice replaces the
  // queue instead of appending to it (D1).
  const replaceNextRef = useRef(false);
  // Latest items for the unmount cleanup (revokes object URLs).
  const itemsRef = useRef([]);

  const patch = (key, value) => setSettings((s) => ({ ...s, [key]: value }));

  const addFiles = useCallback(async (rawFiles, replace = false) => {
    const valid = [];
    for (const f of rawFiles) {
      if (!f.type.startsWith('image/')) continue;
      if (f.size > MAX_FILE_BYTES) { toast.error(`${f.name}: file too large (max 25 MB).`); continue; }
      valid.push(f);
    }
    if (!valid.length) return;
    const loaded = await Promise.all(valid.map(async (file) => {
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImageElement(url);
        return { id: uid(), url, img, name: file.name };
      } catch {
        URL.revokeObjectURL(url);
        toast.error(`${file.name}: could not read image.`);
        return null;
      }
    }));
    const next = loaded.filter(Boolean);
    if (!next.length) return;
    if (replace) {
      // Replace: clear the old queue (revoking its object URLs) so the
      // new image is the one previewed and exported — never appended
      // behind the old one.
      setItems((curr) => {
        curr.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
        return next;
      });
      setActiveId(next[0].id);
    } else {
      const hadItems = itemsRef.current.length > 0;
      setItems((curr) => [...curr, ...next]);
      if (!hadItems) setActiveId(next[0].id);
    }
  }, [toast]);

  function onFileChange(e) {
    const files = Array.from(e.target.files || []);
    const replace = replaceNextRef.current;
    replaceNextRef.current = false;
    if (files.length) addFiles(files, replace);
    e.target.value = '';
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) addFiles(files);
  }

  function removeItem(id) {
    if (id === activeId) setActiveId(null);
    setItems((curr) => curr.filter((it) => {
      if (it.id !== id) return true;
      if (it.url) URL.revokeObjectURL(it.url);
      return false;
    }));
  }

  function clearAll() {
    setActiveId(null);
    setItems((curr) => {
      curr.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
      return [];
    });
  }

  useEffect(() => { itemsRef.current = items; });

  useEffect(() => () => {
    itemsRef.current.forEach((it) => { if (it.url) URL.revokeObjectURL(it.url); });
  }, []);

  const source = items.find((it) => it.id === activeId) || items[0];
  const sourceImg = source?.img || null;
  const isDiffusion = DIFFUSION_METHODS.includes(settings.algorithm);

  function changeColorCount(count) {
    setSettings((s) => {
      const cur = [...s.palette];
      if (cur.length < count) {
        while (cur.length < count) cur.push('#ffffff');
      } else {
        cur.length = count;
      }
      return { ...s, palette: cur, colorCount: count };
    });
  }

  function randomizePalette() {
    setSettings((s) => ({
      ...s,
      palette: s.palette.map(() => `#${Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0')}`),
    }));
  }

  // Render the dithered preview onto the canvas (synchronous).
  const renderPreview = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv || !sourceImg) return;
    const W = sourceImg.naturalWidth;
    const H = sourceImg.naturalHeight;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const octx = off.getContext('2d');
    octx.drawImage(sourceImg, 0, 0);
    const imageData = octx.getImageData(0, 0, W, H);
    const out = runPipeline(imageData.data, W, H, settings);
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.putImageData(new ImageData(out, W, H), 0, 0);
  }, [sourceImg, settings]);

  // Render preview, debounced: the full-res pipeline re-runs on every
  // slider tick, so wait for the user to pause before re-rendering.
  // Exports call renderPreview() directly first, so they never export
  // a stale (pre-debounce) canvas.
  useEffect(() => {
    const t = setTimeout(renderPreview, 120);
    return () => clearTimeout(t);
  }, [renderPreview]);

  function downloadPng() {
    if (!sourceImg) return;
    renderPreview();
    const cv = canvasRef.current;
    const out = document.createElement('canvas');
    out.width = cv.width * exportScale;
    out.height = cv.height * exportScale;
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = false;
    octx.drawImage(cv, 0, 0, out.width, out.height);
    out.toBlob((b) => {
      if (b) downloadBlob(b, 'dithered-image.png');
      else toast.error('Could not create PNG — please try again.');
    }, 'image/png');
  }

  function downloadSvg() {
    if (!sourceImg) return;
    renderPreview();
    const cv = canvasRef.current;
    const data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const svg = toSvgString(data, cv.width, cv.height);
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'dithered-image.svg');
  }

  async function copyToClipboard() {
    if (!sourceImg || exporting) return;
    setExporting(true);
    try {
      renderPreview();
      const cv = canvasRef.current;
      const out = document.createElement('canvas');
      out.width = cv.width * exportScale;
      out.height = cv.height * exportScale;
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = false;
      octx.drawImage(cv, 0, 0, out.width, out.height);
      const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG encode failed');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      toast.success('PNG copied to clipboard!');
    } catch {
      try {
        await navigator.clipboard.writeText(downloadSvgText());
        toast.success('SVG code copied to clipboard (PNG copy not supported in this browser).');
      } catch {
        toast.error('Could not copy image.');
      }
    } finally {
      setExporting(false);
    }
  }

  function downloadSvgText() {
    if (!sourceImg) return '';
    const cv = canvasRef.current;
    const data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    return toSvgString(data, cv.width, cv.height);
  }

  function onWheel(e) {
    if (!sourceImg) return;
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom((z) => Math.max(0.1, Math.min(8, z * factor)));
  }

  function onMouseDown(e) {
    if (!sourceImg || e.button !== 0) return;
    let sx = e.clientX;
    let sy = e.clientY;
    const move = (ev) => {
      setPan((p) => ({ x: p.x + ev.clientX - sx, y: p.y + ev.clientY - sy }));
      sx = ev.clientX;
      sy = ev.clientY;
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  const grouped = [];
  ALGORITHMS.forEach((a) => {
    const last = grouped[grouped.length - 1];
    if (last && last.group === a.group) last.items.push(a);
    else grouped.push({ group: a.group, items: [a] });
  });

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('ditherStudio') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1200px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-6 animate-slide-up">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-lime-400 to-green-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Grid3x3 size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Dither Studio</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Premium image dithering — thresholds, Bayer matrices, error diffusion, scanlines, crosshatch and dot halftone. Export PNG, SVG or copy to clipboard.
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5">
            {/* Left: workspace */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-5 sm:p-6">
              {!sourceImg ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  className={`w-full min-h-[300px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors ${
                    dragOver
                      ? 'border-lime-500 bg-lime-50 dark:bg-lime-900/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-lime-400 dark:hover:border-lime-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-lime-400 to-green-600 text-white flex items-center justify-center mb-3 shadow-md">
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
              ) : (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold truncate max-w-[220px]">{source.name || 'image'}</p>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => { replaceNextRef.current = true; fileInputRef.current?.click(); }}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                      >
                        <Upload size={11} /> Replace
                      </button>
                      <button
                        onClick={clearAll}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        <Trash2 size={11} /> Clear All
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

                  <div
                    onWheel={onWheel}
                    onMouseDown={onMouseDown}
                    className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-100 dark:border-gray-800 flex items-center justify-center relative"
                    style={{ height: 'min(60vh, 480px)', cursor: 'grab' }}
                  >
                    <canvas
                      ref={canvasRef}
                      className="max-w-full max-h-full"
                      style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, imageRendering: 'pixelated', transformOrigin: 'center' }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[10px] text-gray-500 dark:text-gray-400">
                    <div className="flex gap-3">
                      <span>Zoom: <b className="text-gray-800 dark:text-gray-200">{Math.round(zoom * 100)}%</b></span>
                      <span>Mode: <b className="text-gray-800 dark:text-gray-200">Dithered</b></span>
                      <span>Dimensions: <b className="text-gray-800 dark:text-gray-200">{sourceImg.naturalWidth} x {sourceImg.naturalHeight}</b></span>
                    </div>
                    <span className="flex items-center gap-1"><Move size={10} /> drag to pan · scroll to zoom</span>
                  </div>
                </div>
              )}
            </div>

            {/* Right: controls */}
            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden h-fit lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-88px)] lg:overflow-y-auto">
              {items.length > 1 && (
                <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-800">
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5">Queue</p>
                  <div className="flex gap-1.5 flex-wrap">
                    {items.map((it, idx) => (
                      <div key={it.id} className={`relative w-10 h-10 rounded-md overflow-hidden border ${(it.id === activeId || (!activeId && idx === 0)) ? 'border-lime-500 ring-1 ring-lime-500' : 'border-gray-200 dark:border-gray-700'}`}>
                        <button
                          type="button"
                          onClick={() => setActiveId(it.id)}
                          title={it.name ? `${it.name} — click to edit` : 'Click to edit this image'}
                          className="block w-full h-full"
                        >
                          <img src={it.url} alt="" className="w-full h-full object-cover" />
                        </button>
                        <button
                          onClick={() => removeItem(it.id)}
                          aria-label={`Remove ${it.name || 'image'}`}
                          className="absolute top-0 right-0 w-3.5 h-3.5 bg-red-500 text-white text-[8px] flex items-center justify-center"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Section title="Image Adjustments" defaultOpen>
                <Control label="Highlights" value={settings.highlights}>
                  <input type="range" min={-100} max={100} value={settings.highlights} onChange={(e) => patch('highlights', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Midtones" value={settings.midtones}>
                  <input type="range" min={-100} max={100} value={settings.midtones} onChange={(e) => patch('midtones', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Shadows" value={settings.shadows}>
                  <input type="range" min={-100} max={100} value={settings.shadows} onChange={(e) => patch('shadows', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Brightness" value={settings.brightness}>
                  <input type="range" min={-100} max={100} value={settings.brightness} onChange={(e) => patch('brightness', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Contrast" value={settings.contrast}>
                  <input type="range" min={-100} max={100} value={settings.contrast} onChange={(e) => patch('contrast', Number(e.target.value))} className="w-full" />
                </Control>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Invert Source</label>
                  <input type="checkbox" checked={settings.invert} onChange={(e) => patch('invert', e.target.checked)} />
                </div>
              </Section>

              <Section title="Algorithm" defaultOpen>
                <div>
                  <label className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">Method</label>
                  <select
                    value={settings.algorithm}
                    onChange={(e) => patch('algorithm', e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-bold"
                  >
                    {grouped.map((g) => (
                      <optgroup key={g.group} label={g.group}>
                        {g.items.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <Control label="Pixel Size" value={settings.pixelSize}>
                  <input type="range" min={1} max={16} value={settings.pixelSize} onChange={(e) => patch('pixelSize', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Filter Threshold" value={settings.threshold}>
                  <input type="range" min={0} max={255} value={settings.threshold} disabled={isDiffusion} onChange={(e) => patch('threshold', Number(e.target.value))} className="w-full disabled:opacity-40" />
                  {isDiffusion && (
                    <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1">Threshold doesn&apos;t apply to error-diffusion methods — the nearest palette colour decides each pixel.</p>
                  )}
                </Control>
              </Section>

              <Section title="Image Effects">
                <Control label="Blur" value={settings.blur}>
                  <input type="range" min={0} max={20} value={settings.blur} onChange={(e) => patch('blur', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Grain" value={settings.grain}>
                  <input type="range" min={0} max={100} value={settings.grain} onChange={(e) => patch('grain', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Posterize" value={settings.posterize}>
                  <input type="range" min={0} max={64} value={settings.posterize} onChange={(e) => patch('posterize', Number(e.target.value))} className="w-full" />
                </Control>
                <Control label="Pixelate" value={settings.pixelate}>
                  <input type="range" min={0} max={32} value={settings.pixelate} onChange={(e) => patch('pixelate', Number(e.target.value))} className="w-full" />
                </Control>
              </Section>

              <Section title="Colors & Palette">
                <div>
                  <label className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">Color Count</label>
                  <select
                    value={settings.colorCount}
                    onChange={(e) => changeColorCount(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-bold"
                  >
                    {[2, 4, 8, 10].map((c) => <option key={c} value={c}>{c} Colors</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {settings.palette.map((color, i) => (
                    <div key={i} className="relative w-full aspect-square rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden" style={{ backgroundColor: color }}>
                      <input
                        type="color"
                        value={color}
                        onChange={(e) => {
                          const next = [...settings.palette];
                          next[i] = e.target.value;
                          patch('palette', next);
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  ))}
                </div>
                <button
                  onClick={randomizePalette}
                  className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <RefreshCw size={11} /> Randomize Palette
                </button>
              </Section>

              <Section title="Export">
                <div>
                  <label className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1 block">PNG Scale</label>
                  <select
                    value={exportScale}
                    onChange={(e) => setExportScale(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-bold"
                  >
                    {EXPORT_SCALES.map((s) => <option key={s} value={s}>{s}x Scale</option>)}
                  </select>
                </div>
                <button
                  onClick={downloadPng}
                  disabled={!sourceImg}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-lime-500 to-green-600 text-white text-[10px] font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                >
                  <Download size={12} /> Download PNG
                </button>
                <button
                  onClick={downloadSvg}
                  disabled={!sourceImg}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ImageIcon size={12} /> Download SVG (Vector)
                </button>
                <button
                  onClick={copyToClipboard}
                  disabled={!sourceImg || exporting}
                  className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <Copy size={12} /> {exporting ? 'Copying…' : 'Copy to Clipboard'}
                </button>
              </Section>

              <div className="px-3 py-3 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed space-y-1.5">
                <p><strong className="text-gray-700 dark:text-gray-300">100% local:</strong> everything runs in your browser — nothing is uploaded.</p>
                <p><strong className="text-gray-700 dark:text-gray-300">Tip:</strong> select a diffusion method (Floyd–Steinberg, Atkinson…) for smooth gradients, or Bayer for crisp ordered dots.</p>
                <p className="flex items-center gap-1"><Sparkles size={10} className="text-lime-500" /> Created with ❤️ by CSV Tree.</p>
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
