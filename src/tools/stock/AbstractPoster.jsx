/* Abstract Poster Generator — reference-driven rebuild (2026-11-27).
 *
 * Reference: 50+ user-supplied abstract-poster images
 * (~/workspace/user/media_library/image/imgi_*.jpg + the poster-grid
 * image-7972f4d0.png): distressed art-exhibition prints, post-modern
 * bauhaus grids, gradient liquid blobs, wave ribbons, gradient line
 * rings, circle arcs, halftone dot waves, contour line-art, neon lines,
 * Y2K stars, voronoi mosaics, electro-music circles, radial line fans.
 * All art here is procedural (layered canvas primitives + gradients) —
 * no copied raster, no watermark, no stock-photo bytes.
 *
 * HARD RULE (user, applies to every tool):
 * "ek image duibar gen korbe na, per genaret e new image make korbe" —
 * NEVER generate the same image twice; EVERY Generate produces a NEW
 * unique image. How it is enforced here:
 *   - Every generation rolls a crypto-random seed (randomSeed).
 *   - rollPlan(seed) deterministically samples a full composition
 *     (palette, pattern layers + their params, variant) from that seed.
 *   - planSignature(plan) is a stable string of the composition's
 *     CONTENT (never the seed) — two plans with the same signature
 *     would render the same image.
 *   - createUniquePlan keeps a session-level Set of used signatures and
 *     re-rolls with a fresh seed until the signature is new (with a
 *     variant-dial fallback so it can never return a repeat).
 *   - The canvas draw and the SVG export render the SAME stored plan
 *     (planRef), so the exported SVG matches the JPG on screen.
 * Seeded determinism is kept: rollPlan(same seed, same opts) always
 * gives the same plan, so a look can be reproduced from its seed.
 *
 * PRESET CARDS: the Style section is a grid of visual thumbnail cards
 * (reference: image-7972f4d0.png — a poster grid, label + number per
 * card). Each card renders a live mini preview of its preset through
 * the tool's own draw path at 240x160 with a FIXED seed, so the
 * thumbnail is stable. This is the reference implementation that will
 * roll out to the other tools.
 */

import React, { useRef, useState, useCallback, useEffect, memo } from 'react';
import { Sparkles, Ruler, Palette, Image as ImageIcon, LayoutGrid, Layers, Archive } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, SelectField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, hexToRgb, RATIO_SIZES, resolveRatioSize, downloadBlob } from './utils';
import { VectorRecorder } from './vectorRecorder.js';

const TAU = Math.PI * 2;

// --- Seeded RNG (mulberry32) ------------------------------------------------
// All randomness in this tool flows through a seeded RNG, never through an
// unseeded source. That is what makes a plan reproducible from its seed —
// and what lets the no-repeat rule be enforced on the plan's content
// instead of on luck.
export function createRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + next() * (max - min),
    int: (min, max) => Math.floor(min + next() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
  };
}

// Crypto-random 32-bit seed for every generation. Falls back to a
// time-derived value where WebCrypto is unavailable; uniqueness never
// depends on the seed source alone — createUniquePlan rejects repeats by
// signature no matter where the seed came from.
let fallbackSeedCounter = 0;

export function randomSeed() {
  try {
    // `window` is in the lint env's browser globals; `globalThis` is not.
    // In Node (tests) `window` is undefined and the typeof guard falls
    // through to the time-derived seed below.
    const w = typeof window !== 'undefined' ? window : null;
    const c = w && w.crypto;
    if (c && typeof c.getRandomValues === 'function') {
      const a = new Uint32Array(1);
      c.getRandomValues(a);
      return a[0] >>> 0;
    }
  } catch {
    // fall through to the time-derived seed below
  }
  // The monotonic counter guarantees two fallback seeds can never collide
  // inside one process even if the clocks are coarse: seen live, the
  // time-only fallback gave 86 distinct seeds in 100 under a loaded
  // parallel suite run.
  fallbackSeedCounter = (fallbackSeedCounter + 1) >>> 0;
  const t = (Date.now() % 4294967296) >>> 0;
  const p = typeof performance !== 'undefined' ? Math.floor(performance.now() * 1000) >>> 0 : 0;
  return ((Math.imul(t ^ 0x9e3779b9, 2654435761) ^ p ^ Math.imul(fallbackSeedCounter, 0x9e3779b1)) >>> 0) || 1;
}

// Quantise a sampled value so plan signatures are stable strings.
const q3 = (v) => Math.round(v * 1000) / 1000;

// Deep-quantise every number in a layer tree (coords, sizes, opacities,
// and the floats inside path `d` strings) to 3 decimals, so a plan's
// signature is stable and two equal plans serialise identically.
export function quantiseLayers(layers) {
  const qv = (v) => {
    if (typeof v === 'number') return q3(v);
    if (typeof v === 'string') return v.replace(/-?\d+\.\d+/g, (m) => String(q3(parseFloat(m))));
    if (Array.isArray(v)) return v.map(qv);
    if (v && typeof v === 'object') {
      const out = {};
      for (const k of Object.keys(v)) out[k] = qv(v[k]);
      return out;
    }
    return v;
  };
  return layers.map((l) => qv(l));
}

function lerpColor(a, b, t) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return `rgb(${Math.round(ra.r + (rb.r - ra.r) * t)},${Math.round(ra.g + (rb.g - ra.g) * t)},${Math.round(ra.b + (rb.b - ra.b) * t)})`;
}

// --- Palettes (reference-tuned: bauhaus, summer, neon, gradient, mono) -----
// Each palette is a background + 3 accent colours. Light and dark
// backgrounds are both in the pool — the references span both.
export const PALETTES = [
  { bg: '#f4efe4', colors: ['#e8442e', '#1d2a5e', '#f2a007'] }, // 0 bauhaus cream
  { bg: '#ffffff', colors: ['#1d2a5e', '#ff5a1f', '#ffc61a'] }, // 1 summer fest
  { bg: '#0b0b14', colors: ['#7c5cff', '#ff5da2', '#2dd4ff'] }, // 2 dark neon
  { bg: '#050510', colors: ['#00e5ff', '#ff2fb3', '#7b2fff'] }, // 3 neon night
  { bg: '#1a0512', colors: ['#ff2e63', '#ff7ab8', '#c724b1'] }, // 4 pink wave
  { bg: '#1a0b00', colors: ['#ff7a18', '#ff3d00', '#ffc61a'] }, // 5 ember
  { bg: '#f7f3ea', colors: ['#2a9d8f', '#e76f51', '#f4a261'] }, // 6 teal peach
  { bg: '#ffffff', colors: ['#111111', '#555555', '#a8a8a8'] }, // 7 mono ink
  { bg: '#0e0e0e', colors: ['#ffffff', '#d8d8d8', '#8a8a8a'] }, // 8 mono white
  { bg: '#12082e', colors: ['#7b2fff', '#2dd4ff', '#ff5da2'] }, // 9 royal
  { bg: '#d8e83c', colors: ['#1a1a1a', '#3ddc97', '#ffffff'] }, // 10 lime pop
  { bg: '#e8eef7', colors: ['#2f6fed', '#9db8e8', '#1d2a5e'] }, // 11 blue minimal
  { bg: '#111111', colors: ['#e8442e', '#f2f2f2', '#7a7a7a'] }, // 12 red black
  { bg: '#2b0a1e', colors: ['#ff6b35', '#f7c548', '#c724b1'] }, // 13 sunset
  { bg: '#062a33', colors: ['#2dd4ff', '#7cffb2', '#e8fff4'] }, // 14 ocean
  { bg: '#f3ead8', colors: ['#c96f2e', '#2f5d3a', '#e8b04b'] }, // 15 earth
  { bg: '#0d0018', colors: ['#cc00ff', '#ff0099', '#00e5ff'] }, // 16 electro
  { bg: '#fdf6ec', colors: ['#ff9e9e', '#7ec8e3', '#f9d976'] }, // 17 pastel
  { bg: '#14100a', colors: ['#e8b04b', '#8a6d3b', '#f7e8c8'] }, // 18 gold dark
  { bg: '#fff5f0', colors: ['#ff6b5e', '#1d2a5e', '#ffb3a7'] }, // 19 coral navy
];

// --- Patterns (22 reference looks) ------------------------------------------
// HEAD's 10 themes kept (now seeded): burst, blobCircles, foldedFan,
// gradientBars, quarterCircles, diagonalStripes, wavyLines, arcLayers,
// diamondNegative, softBlend. New from this round's references:
// bauhausGrid, gradientOrbs, halftoneDots, contourLines, grainDistressed,
// orbCircles, waveRibbon, radialLines, neonLines, gradientRings,
// starburstY2K, mosaicTiles.
export const PATTERNS = [
  'burst', 'blobCircles', 'foldedFan', 'gradientBars',
  'quarterCircles', 'diagonalStripes', 'wavyLines', 'arcLayers',
  'diamondNegative', 'softBlend', 'bauhausGrid', 'gradientOrbs',
  'halftoneDots', 'contourLines', 'grainDistressed', 'orbCircles',
  'waveRibbon', 'radialLines', 'neonLines', 'gradientRings',
  'starburstY2K', 'mosaicTiles',
];

// One-click reference looks. `palettes` restricts the palette pool (null =
// any palette); `patterns` is the exact layer stack for that look. Every
// generation still samples fresh params + a fresh seed, so even a fixed
// preset never repeats an image.
export const PRESETS = {
  'Random Mix': { patterns: null, palettes: null },
  'Bauhaus Bold': { patterns: ['bauhausGrid', 'quarterCircles', 'diamondNegative', 'diagonalStripes'], palettes: [0, 1, 6, 15] },
  'Gradient Orbs': { patterns: ['gradientOrbs', 'orbCircles', 'softBlend', 'gradientRings'], palettes: [2, 9, 13, 16] },
  'Neon Lines': { patterns: ['neonLines', 'radialLines', 'diagonalStripes'], palettes: [3, 16, 2] },
  'Contour Line Art': { patterns: ['contourLines', 'wavyLines', 'radialLines'], palettes: [7, 8, 11] },
  'Halftone Pop': { patterns: ['halftoneDots', 'gradientBars'], palettes: [1, 5, 13] },
  'Distressed': { patterns: ['grainDistressed'], palettes: [0, 6, 7] },
  'Wave Flow': { patterns: ['waveRibbon', 'blobCircles', 'softBlend'], palettes: [4, 14, 17] },
  'Y2K Stars': { patterns: ['starburstY2K', 'gradientOrbs'], palettes: [2, 9, 16] },
  'Mosaic Grid': { patterns: ['mosaicTiles', 'bauhausGrid'], palettes: [6, 15, 19] },
};
export const PRESET_NAMES = Object.keys(PRESETS);

// Fixed seed per preset for the thumbnail cards: the same preset always
// shows the same mini preview, so the card grid is stable.
export function presetThumbSeed(name) {
  const idx = PRESET_NAMES.indexOf(name);
  return ((0x51ab ^ Math.imul(idx + 1, 2654435761)) >>> 0) || 1;
}

function pickDistinct(rng, arr, n) {
  const pool = arr.slice();
  const out = [];
  while (out.length < n && pool.length > 0) {
    out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  }
  return out;
}

// --- Pattern layer builders -------------------------------------------------
// Every builder takes (rng, pal) and returns layers in unit coordinates
// (0..1 across the canvas). `pal` is { bg, colors: [c1, c2, c3] }.
// Layer shapes (same model as HEAD, so the renderer + SVG path are
// unchanged): circle { cx, cy, r, fill, opacity }, rect
// { x, y, w, h, rx, fill, opacity }, polygon { points, fill, opacity },
// path { d, fill, stroke, strokeWidth, opacity }. Fills are hex strings
// or { type: 'linear'|'radial', ... } gradient specs.

function quarterCirclePath(x, y, w, h, corner, color, opacity) {
  const r = Math.min(w, h);
  let d;
  if (corner === 'tl') d = `M ${x} ${y} L ${x + r} ${y} A ${r} ${r} 0 0 1 ${x} ${y + r} Z`;
  else if (corner === 'tr') d = `M ${x + w} ${y} L ${x + w} ${y + r} A ${r} ${r} 0 0 1 ${x + w - r} ${y} Z`;
  else if (corner === 'bl') d = `M ${x} ${y + h} L ${x} ${y + h - r} A ${r} ${r} 0 0 1 ${x + r} ${y + h} Z`;
  else d = `M ${x + w} ${y + h} L ${x + w - r} ${y + h} A ${r} ${r} 0 0 1 ${x + w} ${y + h - r} Z`;
  return { type: 'path', d, fill: color, opacity };
}

// Full circle as a stroked path (two semicircle arcs — a single arc with
// sweep TAU would render as its complement in the bezier approx).
function circlePath(cx, cy, r) {
  return `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy} A ${r} ${r} 0 0 1 ${cx - r} ${cy} Z`;
}

function arcBandPath(cx, cy, rOuter, rInner, startA, sweep) {
  const endA = startA + sweep;
  const p1 = [cx + Math.cos(startA) * rOuter, cy + Math.sin(startA) * rOuter];
  const p2 = [cx + Math.cos(endA) * rOuter, cy + Math.sin(endA) * rOuter];
  const p3 = [cx + Math.cos(endA) * rInner, cy + Math.sin(endA) * rInner];
  const p4 = [cx + Math.cos(startA) * rInner, cy + Math.sin(startA) * rInner];
  const largeArc = sweep > Math.PI ? 1 : 0;
  return `M ${p1[0]} ${p1[1]} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2[0]} ${p2[1]} L ${p3[0]} ${p3[1]} A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4[0]} ${p4[1]} Z`;
}

// --- HEAD's 10 themes, now seeded -------------------------------------------

function patternBurst(rng, pal) {
  const layers = [];
  const cx = rng.range(0.3, 0.7);
  const cy = rng.range(0.25, 0.55);
  const rays = rng.int(14, 26);
  const rOuter = rng.range(0.55, 0.85);
  const rInner = rng.range(0.03, 0.08);
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * TAU;
    const a1 = a0 + (TAU / rays) * rng.range(0.35, 0.55);
    const color = i % 2 === 0 ? pal.colors[0] : pal.colors[1];
    layers.push({
      type: 'polygon',
      points: [
        [cx + Math.cos(a0) * rInner, cy + Math.sin(a0) * rInner],
        [cx + Math.cos(a0) * rOuter, cy + Math.sin(a0) * rOuter],
        [cx + Math.cos(a1) * rOuter, cy + Math.sin(a1) * rOuter],
        [cx + Math.cos(a1) * rInner, cy + Math.sin(a1) * rInner],
      ],
      fill: color,
      opacity: rng.range(0.85, 1),
    });
  }
  layers.push({ type: 'circle', cx, cy, r: rInner * 1.6, fill: pal.colors[2] || pal.colors[0], opacity: 1 });
  return layers;
}

function patternBlobCircles(rng, pal) {
  const layers = [];
  const n = rng.int(2, 4);
  for (let i = 0; i < n; i++) {
    const cx = rng.range(0.1, 0.9);
    const cy = rng.range(0.1, 0.9);
    const r = rng.range(0.2, 0.5);
    const c1 = rng.pick(pal.colors);
    const c2 = rng.pick(pal.colors);
    layers.push({
      type: 'circle', cx, cy, r,
      fill: { type: 'linear', x1: 0, y1: 0, x2: 1, y2: 1, stops: [[0, c1], [1, c2]] },
      opacity: rng.range(0.85, 1),
    });
  }
  return layers;
}

function patternFoldedFan(rng, pal) {
  const layers = [];
  const cx = rng.range(0.35, 0.65);
  const cy = rng.range(0.4, 0.7);
  const blades = rng.int(9, 15);
  const len = rng.range(0.35, 0.55);
  const spread = rng.range(1.6, 2.6);
  const startA = rng.range(0, TAU);
  for (let i = 0; i < blades; i++) {
    const a0 = startA + (i / blades) * spread;
    const a1 = startA + ((i + 1) / blades) * spread;
    const mid = (a0 + a1) / 2;
    const shade = i % 2 === 0 ? pal.colors[1] : pal.colors[0];
    layers.push({
      type: 'polygon',
      points: [
        [cx, cy],
        [cx + Math.cos(a0) * len, cy + Math.sin(a0) * len],
        [cx + Math.cos(mid) * (len * 1.06), cy + Math.sin(mid) * (len * 1.06)],
        [cx + Math.cos(a1) * len, cy + Math.sin(a1) * len],
      ],
      fill: shade,
      opacity: rng.range(0.9, 1),
    });
  }
  return layers;
}

function patternGradientBars(rng, pal) {
  const layers = [];
  const n = rng.int(3, 6);
  const gap = rng.range(0.02, 0.05);
  const totalW = 1 - gap * (n + 1);
  const barW = totalW / n;
  for (let i = 0; i < n; i++) {
    const x = gap + i * (barW + gap);
    const h = rng.range(0.4, 0.9);
    const y = (1 - h) / 2 + rng.range(-0.05, 0.05);
    const c1 = pal.colors[0];
    const c2 = pal.colors[1];
    layers.push({
      type: 'rect', x, y, w: barW, h, rx: barW * 0.4,
      fill: { type: 'linear', x1: 0, y1: 0, x2: 0, y2: 1, stops: [[0, 'transparent'], [0.5, c2], [0.5 + 0.001, c1], [1, 'transparent']] },
      opacity: 1,
    });
  }
  return layers;
}

function patternQuarterCircles(rng, pal) {
  const layers = [];
  const cols = 2;
  const rows = 2;
  const cw = 1 / cols;
  const ch = 1 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * ch;
      const corner = rng.pick(['tl', 'tr', 'bl', 'br']);
      const color = rng.pick(pal.colors);
      layers.push(quarterCirclePath(x, y, cw, ch, corner, color, rng.range(0.85, 1)));
    }
  }
  return layers;
}

function patternDiagonalStripes(rng, pal) {
  const layers = [];
  const n = rng.int(6, 11);
  const angle = rng.pick([20, -20, 15, -15]);
  const skew = Math.tan((angle * Math.PI) / 180);
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) - 0.2;
    const w = (1 / n) * rng.range(0.5, 0.9);
    const color = i % 2 === 0 ? pal.colors[0] : pal.colors[1];
    const d = `M ${x0} 0 L ${x0 + w} 0 L ${x0 + w + skew} 1 L ${x0 + skew} 1 Z`;
    layers.push({ type: 'path', d, fill: color, opacity: rng.range(0.8, 1) });
  }
  return layers;
}

function patternWavyLines(rng, pal) {
  const layers = [];
  const n = rng.int(10, 18);
  const amp = rng.range(0.05, 0.15);
  const freq = rng.range(1, 2.5);
  for (let i = 0; i < n; i++) {
    const xBase = (i / (n - 1));
    let d = '';
    const steps = 24;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = xBase + Math.sin(t * Math.PI * freq + i) * amp * (0.3 + xBase);
      const y = t;
      d += (s === 0 ? 'M ' : 'L ') + x + ' ' + y + ' ';
    }
    const color = rng.pick(pal.colors);
    layers.push({ type: 'path', d, fill: 'none', stroke: color, strokeWidth: rng.range(0.003, 0.008), opacity: rng.range(0.6, 1) });
  }
  return layers;
}

function patternArcLayers(rng, pal) {
  const layers = [];
  // Centre clamped well inside the canvas: the old range (cx up to 1.1, cy up
  // to 0.9) put the centre at/outside a corner, so the concentric bands
  // clustered around that corner and the opposite side stayed bare background
  // (audit gen-027/044: ink 0.082/0.065, empty bands 23-35% of a dimension).
  const cx = rng.range(0.3, 0.7);
  const cy = rng.range(0.3, 0.7);
  const n = rng.int(6, 9);
  for (let i = 0; i < n; i++) {
    const r = 0.25 + i * rng.range(0.08, 0.14);
    const color = rng.pick(pal.colors);
    layers.push({
      type: 'path',
      // Wide sweep, staggered starts, thicker bands: the old 1.2-2.4 rad
      // sectors from independent random starts left most of the canvas bare
      // even with a centred origin. Sweep stays under PI on purpose:
      // arcToBezierApprox ignores the large-arc flag, so a sweep > PI renders
      // as its complement (verified: sweep 4-6 rad gave LESS ink than 2.4-3.1).
      // Staggering the starts spreads the bands over all directions instead
      // of letting them cluster on one side.
      d: arcBandPath(cx, cy, r, r * 0.8, (i * TAU) / n + rng.range(0, TAU / n), rng.range(2.4, 3.1)),
      fill: color,
      opacity: rng.range(0.75, 1),
    });
  }
  return layers;
}

function patternDiamondNegative(rng, pal) {
  const layers = [];
  layers.push(quarterCirclePath(0, 0, 0.5, 1, 'tr', pal.colors[0], 1));
  layers.push(quarterCirclePath(0.5, 0, 0.5, 1, 'bl', pal.colors[1], 1));
  const cx = 0.5;
  const cy = 0.5;
  const r = rng.range(0.18, 0.28);
  layers.push({
    type: 'polygon',
    points: [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]],
    fill: pal.bg,
    opacity: 1,
  });
  return layers;
}

function patternSoftBlend(rng, pal) {
  const layers = [];
  const n = rng.int(3, 5);
  for (let i = 0; i < n; i++) {
    const cx = rng.range(0.1, 0.9);
    const cy = rng.range(0.1, 0.9);
    const r = rng.range(0.3, 0.6);
    const color = rng.pick(pal.colors);
    layers.push({
      type: 'circle', cx, cy, r,
      fill: { type: 'radial', cx: 0.5, cy: 0.5, r: 0.5, stops: [[0, color], [1, 'transparent']] },
      opacity: rng.range(0.5, 0.85),
    });
  }
  return layers;
}

// --- New patterns from this round's references ------------------------------

// Post-modern bauhaus grid (imgi_721, imgi_185, imgi_777): a grid of
// cells, each one a flat geometric motif — triangle, semicircle,
// quarter circle, dot, stripes, concentric rings, diamond.
function patternBauhausGrid(rng, pal) {
  const layers = [];
  const n = rng.pick([2, 3, 3, 4]);
  const cw = 1 / n;
  const ch = 1 / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = c * cw;
      const y = r * ch;
      const motif = rng.pick(['triangle', 'semicircle', 'quarter', 'dot', 'stripes', 'rings', 'diamond', 'half']);
      const color = rng.pick(pal.colors);
      const color2 = rng.pick(pal.colors);
      const ccx = x + cw / 2;
      const ccy = y + ch / 2;
      const rr = Math.min(cw, ch) / 2;
      if (motif === 'triangle') {
        layers.push({ type: 'polygon', points: [[x, y + ch], [x + cw, y + ch], [ccx, y]], fill: color, opacity: 1 });
      } else if (motif === 'semicircle') {
        layers.push({ type: 'path', d: `M ${ccx - rr} ${y + ch} A ${rr} ${rr} 0 0 1 ${ccx + rr} ${y + ch} Z`, fill: color, opacity: 1 });
      } else if (motif === 'quarter') {
        layers.push(quarterCirclePath(x, y, cw, ch, rng.pick(['tl', 'tr', 'bl', 'br']), color, 1));
      } else if (motif === 'dot') {
        layers.push({ type: 'circle', cx: ccx, cy: ccy, r: rr * 0.64, fill: color, opacity: 1 });
      } else if (motif === 'stripes') {
        for (let s = 0; s < 3; s++) {
          layers.push({ type: 'rect', x: x + cw * 0.15, y: y + ch * (0.15 + s * 0.25), w: cw * 0.7, h: ch * 0.12, rx: 0, fill: s % 2 ? color : color2, opacity: 1 });
        }
      } else if (motif === 'rings') {
        layers.push({ type: 'circle', cx: ccx, cy: ccy, r: rr * 0.84, fill: color, opacity: 1 });
        layers.push({ type: 'circle', cx: ccx, cy: ccy, r: rr * 0.48, fill: pal.bg, opacity: 1 });
        layers.push({ type: 'circle', cx: ccx, cy: ccy, r: rr * 0.2, fill: color2, opacity: 1 });
      } else if (motif === 'diamond') {
        layers.push({ type: 'polygon', points: [[ccx, y], [x + cw, ccy], [ccx, y + ch], [x, ccy]], fill: color, opacity: 1 });
      } else {
        layers.push({ type: 'path', d: `M ${ccx - rr} ${y} A ${rr} ${rr} 0 0 0 ${ccx + rr} ${y} Z`, fill: color, opacity: 1 });
      }
    }
  }
  return layers;
}

// Large soft gradient orbs on dark (the 01–04 gradient posters,
// imgi_730's purple/blue orbs): big circles with a radial falloff.
function patternGradientOrbs(rng, pal) {
  const layers = [];
  const n = rng.int(2, 4);
  for (let i = 0; i < n; i++) {
    const cx = rng.range(0.15, 0.85);
    const cy = rng.range(0.15, 0.85);
    const r = rng.range(0.25, 0.55);
    const c1 = rng.pick(pal.colors);
    const c2 = rng.pick(pal.colors);
    layers.push({
      type: 'circle', cx, cy, r,
      fill: { type: 'radial', cx, cy, r, stops: [[0, c1], [0.7, c2], [1, 'transparent']] },
      opacity: rng.range(0.75, 1),
    });
  }
  const dots = rng.int(1, 4);
  for (let i = 0; i < dots; i++) {
    layers.push({ type: 'circle', cx: rng.range(0.05, 0.95), cy: rng.range(0.05, 0.95), r: rng.range(0.02, 0.06), fill: rng.pick(pal.colors), opacity: 1 });
  }
  return layers;
}

// Halftone dot field, size modulated by a wave (imgi_760's orange dot
// wave, imgi_714's halftone patches).
function patternHalftoneDots(rng, pal) {
  const layers = [];
  const cols = rng.int(10, 18);
  const rows = rng.int(7, 12);
  const amp = rng.range(0.1, 0.4);
  const freq = rng.range(1, 3);
  const vertical = rng.chance(0.5);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const u = vertical ? j / rows : i / cols;
      const v = vertical ? i / cols : j / rows;
      const wave = 0.5 + 0.5 * Math.sin(u * Math.PI * freq + v * Math.PI * 2);
      const r = Math.max(0.004, wave * 0.028 * (1 + amp));
      layers.push({ type: 'circle', cx: (i + 0.5) / cols, cy: (j + 0.5) / rows, r, fill: pal.colors[(i + j) % pal.colors.length], opacity: 0.9 });
    }
  }
  return layers;
}

// Wavy contour rings, stroked (the black-on-white line-art posters and
// imgi_263's thin curved line bundles).
function patternContourLines(rng, pal) {
  const layers = [];
  const cx = rng.range(0.3, 0.7);
  const cy = rng.range(0.3, 0.7);
  const rings = rng.int(6, 12);
  const wobble = rng.range(0.02, 0.08);
  const phase = rng.range(0, TAU);
  const color = pal.colors[0];
  for (let i = 0; i < rings; i++) {
    const t = i / Math.max(1, rings - 1);
    const baseR = 0.06 + t * 0.42;
    const steps = 64;
    let d = '';
    for (let s = 0; s <= steps; s++) {
      const a = (s / steps) * TAU;
      const wob = Math.sin(a * 3 + phase) * wobble + Math.sin(a * 5 + phase * 1.7) * wobble * 0.5;
      const r = baseR + wob;
      const x = cx + Math.cos(a) * r * 1.3;
      const y = cy + Math.sin(a) * r;
      d += (s === 0 ? 'M ' : 'L ') + x + ' ' + y + ' ';
    }
    d += 'Z';
    layers.push({ type: 'path', d, fill: 'none', stroke: color, strokeWidth: rng.range(0.002, 0.005), opacity: rng.range(0.7, 1) });
  }
  return layers;
}

// Distressed art-exhibition print (imgi_32 / imgi_720): big flat circles,
// thin ring outlines, and a grunge speckle field — background-coloured
// speckles worn over a colour band, colour speckles elsewhere.
function patternGrainDistressed(rng, pal) {
  const layers = [];
  const bandY = rng.range(0.4, 0.6);
  const bandH = rng.range(0.35, 0.55);
  const bandColor = pal.colors[0];
  layers.push({ type: 'rect', x: 0, y: bandY, w: 1, h: bandH, rx: 0, fill: bandColor, opacity: 1 });
  layers.push({ type: 'circle', cx: rng.range(0.15, 0.35), cy: rng.range(0.2, 0.4), r: rng.range(0.12, 0.2), fill: pal.colors[1], opacity: 1 });
  layers.push({ type: 'circle', cx: rng.range(0.6, 0.85), cy: rng.range(0.3, 0.55), r: rng.range(0.15, 0.25), fill: pal.colors[2], opacity: 1 });
  const ringN = rng.int(1, 3);
  for (let i = 0; i < ringN; i++) {
    layers.push({
      type: 'path',
      d: circlePath(rng.range(0.2, 0.8), rng.range(0.2, 0.7), rng.range(0.12, 0.3)),
      fill: 'none', stroke: pal.colors[0], strokeWidth: rng.range(0.0015, 0.003), opacity: rng.range(0.7, 1),
    });
  }
  const speckles = rng.int(180, 320);
  for (let i = 0; i < speckles; i++) {
    const inBand = rng.chance(0.65);
    const x = rng.range(0, 1);
    const y = inBand ? rng.range(bandY, bandY + bandH) : rng.range(0, 1);
    const s = rng.range(0.002, 0.009);
    layers.push({ type: 'rect', x, y, w: s, h: s * rng.range(0.5, 2), rx: 0, fill: inBand ? pal.bg : rng.pick(pal.colors), opacity: rng.range(0.25, 0.7) });
  }
  return layers;
}

// Overlapping translucent gradient circles on dark (imgi_770's blue /
// orange / yellow orbs, the electro-music circles).
function patternOrbCircles(rng, pal) {
  const layers = [];
  const n = rng.int(3, 5);
  for (let i = 0; i < n; i++) {
    const cx = rng.range(0.2, 0.8);
    const cy = rng.range(0.2, 0.8);
    const r = rng.range(0.18, 0.35);
    const c1 = rng.pick(pal.colors);
    const c2 = rng.pick(pal.colors);
    layers.push({
      type: 'circle', cx, cy, r,
      fill: { type: 'radial', cx, cy, r, stops: [[0, c1], [0.65, c2], [1, 'transparent']] },
      opacity: rng.range(0.8, 0.95),
    });
  }
  const rings = rng.int(1, 3);
  for (let i = 0; i < rings; i++) {
    layers.push({
      type: 'path',
      d: circlePath(rng.range(0.2, 0.8), rng.range(0.2, 0.8), rng.range(0.1, 0.3)),
      fill: 'none', stroke: rng.pick(pal.colors), strokeWidth: rng.range(0.002, 0.004), opacity: 0.9,
    });
  }
  return layers;
}

// Layered flowing ribbon waves (imgi_737's blue/red ribbons, imgi_738's
// gradient poster): filled sine bands with a horizontal gradient.
function patternWaveRibbon(rng, pal) {
  const layers = [];
  const ribbons = rng.int(3, 5);
  for (let i = 0; i < ribbons; i++) {
    const yBase = rng.range(0.15, 0.85);
    const amp = rng.range(0.06, 0.18);
    const freq = rng.range(0.8, 2.2);
    const thick = rng.range(0.08, 0.2);
    const phase = rng.range(0, TAU);
    const c1 = pal.colors[i % pal.colors.length];
    const c2 = pal.colors[(i + 1) % pal.colors.length];
    const steps = 32;
    let dTop = '';
    let dBot = '';
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const yT = yBase + Math.sin(t * Math.PI * freq + phase) * amp;
      const yB = yT + thick + Math.sin(t * Math.PI * freq * 1.3 + phase * 1.5) * amp * 0.4;
      dTop += (s === 0 ? 'M ' : 'L ') + t + ' ' + yT + ' ';
      dBot = 'L ' + t + ' ' + yB + ' ' + dBot;
    }
    layers.push({
      type: 'path', d: dTop + dBot + 'Z',
      fill: { type: 'linear', x1: 0, y1: 0, x2: 1, y2: 0, stops: [[0, c1], [1, c2]] },
      opacity: rng.range(0.85, 1),
    });
  }
  return layers;
}

// Radial line fan (the "house music" line posters, imgi_738's line
// bundles): thin stroked lines radiating from a point.
function patternRadialLines(rng, pal) {
  const layers = [];
  const cx = rng.range(0.3, 0.7);
  const cy = rng.range(0.3, 0.7);
  const n = rng.int(24, 60);
  const spread = rng.range(0.8, TAU);
  const startA = rng.range(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = startA + (i / n) * spread;
    const len = rng.range(0.3, 0.75);
    const x1 = cx + Math.cos(a) * len;
    const y1 = cy + Math.sin(a) * len;
    layers.push({
      type: 'path',
      d: `M ${cx} ${cy} L ${x1} ${y1}`,
      fill: 'none', stroke: pal.colors[i % pal.colors.length], strokeWidth: rng.range(0.002, 0.006), opacity: rng.range(0.6, 1),
    });
  }
  layers.push({ type: 'circle', cx, cy, r: 0.03, fill: pal.colors[0], opacity: 1 });
  return layers;
}

// Thin bright diagonal lines + dots on dark (the neon-line posters).
function patternNeonLines(rng, pal) {
  const layers = [];
  const n = rng.int(14, 30);
  const angle = rng.pick([20, -20, 15, -15, 35, -35]);
  const skew = Math.tan((angle * Math.PI) / 180);
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) - 0.25;
    const color = pal.colors[i % pal.colors.length];
    layers.push({
      type: 'path',
      d: `M ${x0} 0 L ${x0 + skew} 1`,
      fill: 'none', stroke: color, strokeWidth: rng.range(0.002, 0.005), opacity: rng.range(0.7, 1),
    });
  }
  const dots = rng.int(4, 10);
  for (let i = 0; i < dots; i++) {
    layers.push({ type: 'circle', cx: rng.range(0.05, 0.95), cy: rng.range(0.05, 0.95), r: rng.range(0.008, 0.025), fill: rng.pick(pal.colors), opacity: 1 });
  }
  return layers;
}

// Gradient-stroke rings on black (imgi_120 / imgi_730): concentric
// gradient rings, a line-art swirl, or a segmented ring.
function patternGradientRings(rng, pal) {
  const layers = [];
  const motif = rng.pick(['rings', 'swirl', 'segments']);
  const cx = rng.range(0.3, 0.7);
  const cy = rng.range(0.3, 0.7);
  const c1 = pal.colors[0];
  const c2 = pal.colors[1];
  if (motif === 'rings') {
    const n = rng.int(4, 7);
    for (let i = 0; i < n; i++) {
      const r = 0.08 + (i / n) * 0.32;
      layers.push({ type: 'path', d: circlePath(cx, cy, r), fill: 'none', stroke: lerpColor(c1, c2, i / Math.max(1, n - 1)), strokeWidth: rng.range(0.004, 0.01), opacity: 1 });
    }
  } else if (motif === 'swirl') {
    const arms = rng.int(5, 9);
    for (let i = 0; i < arms; i++) {
      const a0 = (i / arms) * TAU;
      const a1 = a0 + rng.range(0.8, 1.6);
      const r0 = rng.range(0.08, 0.15);
      const r1 = rng.range(0.3, 0.45);
      const steps = 24;
      let d = '';
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const a = a0 + (a1 - a0) * t;
        const r = r0 + (r1 - r0) * t;
        const x = cx + Math.cos(a) * r * 1.3;
        const y = cy + Math.sin(a) * r;
        d += (s === 0 ? 'M ' : 'L ') + x + ' ' + y + ' ';
      }
      layers.push({ type: 'path', d, fill: 'none', stroke: lerpColor(c1, c2, i / arms), strokeWidth: rng.range(0.006, 0.014), opacity: 1 });
    }
  } else {
    const segs = rng.int(8, 14);
    const r = rng.range(0.25, 0.4);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * TAU;
      const a1 = a0 + (TAU / segs) * rng.range(0.5, 0.9);
      const steps = 8;
      let d = '';
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const a = a0 + (a1 - a0) * t;
        const x = cx + Math.cos(a) * r * 1.3;
        const y = cy + Math.sin(a) * r;
        d += (s === 0 ? 'M ' : 'L ') + x + ' ' + y + ' ';
      }
      layers.push({ type: 'path', d, fill: 'none', stroke: i % 2 ? c1 : c2, strokeWidth: rng.range(0.02, 0.05), opacity: 1 });
    }
  }
  return layers;
}

// Y2K four-point stars + sparkles over a gradient wash (the star posters).
function patternStarburstY2K(rng, pal) {
  const layers = [];
  layers.push({
    type: 'circle', cx: 0.5, cy: 0.5, r: 0.7,
    fill: { type: 'radial', cx: 0.5, cy: 0.5, r: 0.5, stops: [[0, pal.colors[0]], [1, 'transparent']] },
    opacity: 0.5,
  });
  const stars = rng.int(3, 6);
  for (let i = 0; i < stars; i++) {
    const cx = rng.range(0.15, 0.85);
    const cy = rng.range(0.15, 0.85);
    const outer = rng.range(0.08, 0.2);
    const inner = outer * rng.range(0.15, 0.3);
    const rot = rng.range(0, 0.4);
    const pts = [];
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * TAU + rot;
      const r = s % 2 === 0 ? outer : inner;
      pts.push([cx + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r]);
    }
    layers.push({ type: 'polygon', points: pts, fill: rng.pick(pal.colors), opacity: 1 });
  }
  const sparks = rng.int(6, 14);
  for (let i = 0; i < sparks; i++) {
    layers.push({ type: 'circle', cx: rng.range(0.05, 0.95), cy: rng.range(0.05, 0.95), r: rng.range(0.005, 0.02), fill: '#ffffff', opacity: rng.range(0.5, 1) });
  }
  return layers;
}

// Voronoi-style mosaic (the teal→orange mosaic reference): a jittered
// grid of quads, each split into two triangles or kept whole.
function patternMosaicTiles(rng, pal) {
  const layers = [];
  const cols = rng.int(4, 7);
  const rows = rng.int(3, 5);
  const cw = 1 / cols;
  const ch = 1 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * ch;
      const jx = () => rng.range(-0.08, 0.08) * cw;
      const jy = () => rng.range(-0.08, 0.08) * ch;
      const color = rng.pick(pal.colors);
      const p1 = [x + jx(), y + jy()];
      const p2 = [x + cw + jx(), y + jy()];
      const p3 = [x + cw + jx(), y + ch + jy()];
      const p4 = [x + jx(), y + ch + jy()];
      if (rng.chance(0.5)) {
        if (rng.chance(0.5)) {
          layers.push({ type: 'polygon', points: [p1, p2, p3], fill: color, opacity: 1 });
          layers.push({ type: 'polygon', points: [p1, p3, p4], fill: rng.pick(pal.colors), opacity: 1 });
        } else {
          layers.push({ type: 'polygon', points: [p2, p3, p4], fill: color, opacity: 1 });
          layers.push({ type: 'polygon', points: [p1, p2, p4], fill: rng.pick(pal.colors), opacity: 1 });
        }
      } else {
        layers.push({ type: 'polygon', points: [p1, p2, p3, p4], fill: color, opacity: 1 });
      }
    }
  }
  return layers;
}

const PATTERN_BUILDERS = {
  burst: patternBurst,
  blobCircles: patternBlobCircles,
  foldedFan: patternFoldedFan,
  gradientBars: patternGradientBars,
  quarterCircles: patternQuarterCircles,
  diagonalStripes: patternDiagonalStripes,
  wavyLines: patternWavyLines,
  arcLayers: patternArcLayers,
  diamondNegative: patternDiamondNegative,
  softBlend: patternSoftBlend,
  bauhausGrid: patternBauhausGrid,
  gradientOrbs: patternGradientOrbs,
  halftoneDots: patternHalftoneDots,
  contourLines: patternContourLines,
  grainDistressed: patternGrainDistressed,
  orbCircles: patternOrbCircles,
  waveRibbon: patternWaveRibbon,
  radialLines: patternRadialLines,
  neonLines: patternNeonLines,
  gradientRings: patternGradientRings,
  starburstY2K: patternStarburstY2K,
  mosaicTiles: patternMosaicTiles,
};

// Build the layers for one pattern name. Unknown names yield no layers.
export function samplePattern(name, rng, pal) {
  const fn = PATTERN_BUILDERS[name];
  return fn ? fn(rng, pal) : [];
}

export function buildLayers(names, rng, pal) {
  let layers = [];
  for (const name of names) layers = layers.concat(samplePattern(name, rng, pal));
  return layers;
}

// --- Plan sampling (deterministic from a seed) ------------------------------
// Every param is a unit fraction (0..1) or a small integer, quantised to 3
// decimals — plans are resolution-independent, so the same plan renders at
// any canvas size and its signature is stable.
export function rollPlan(seed, opts = {}) {
  const variant = opts.variant != null ? opts.variant : 0;
  // The variant is mixed into the RNG seed: two plans that differ only by
  // variant sample different params, so the variant dial always mints a
  // genuinely different image (used by the createUniquePlan fallback).
  const rng = createRng(((seed >>> 0) ^ Math.imul(variant + 1, 2654435761)) >>> 0);
  const presetId = opts.preset && PRESETS[opts.preset] ? opts.preset : 'Random Mix';
  const preset = PRESETS[presetId];
  const width = opts.width || 3000;
  const height = opts.height || 2000;
  const pool = preset.palettes || PALETTES.map((_, i) => i);
  const pickedIdx = pool[rng.int(0, pool.length - 1)];
  const sampled = PALETTES[pickedIdx];
  const custom = !!(opts.bgColor || opts.paletteColors || opts.transparent);
  const palette = {
    bg: opts.transparent ? 'transparent' : (opts.bgColor || sampled.bg),
    colors: opts.paletteColors ? opts.paletteColors.slice(0, 3) : sampled.colors.slice(),
  };
  const patternNames = preset.patterns
    ? preset.patterns.slice()
    : pickDistinct(rng, PATTERNS, rng.chance(0.7) ? 1 : 2);
  const layers = quantiseLayers(buildLayers(patternNames, rng, palette));
  return {
    seed: seed >>> 0,
    variant,
    preset: presetId,
    paletteIndex: custom ? -1 : pickedIdx,
    palette,
    custom,
    width,
    height,
    background: { color: palette.bg },
    layers,
    patternIds: patternNames,
  };
}

// The signature is the plan's CONTENT (preset, palette, variant, layers)
// — never the seed. Two plans with the same signature render the same
// image; different signatures render different images.
export function planSignature(plan) {
  return JSON.stringify([
    plan.preset,
    plan.palette.bg,
    plan.palette.colors,
    plan.variant,
    plan.layers,
  ]);
}

// Roll fresh crypto-random plans until one is new to this session. `used` is
// a Set of signatures (session-level; a new page load starts a fresh set).
// `seedFn` is injectable so tests can force collisions. Returns
// { plan, signature, attempts, rerolled }.
export function createUniquePlan(used, opts = {}, seedFn = randomSeed) {
  for (let attempt = 1; attempt <= 200; attempt++) {
    const plan = rollPlan(seedFn(), opts);
    const sig = planSignature(plan);
    if (!used.has(sig)) {
      used.add(sig);
      return { plan, signature: sig, attempts: attempt, rerolled: attempt > 1 };
    }
  }
  // Practically unreachable (200 fresh 32-bit seeds colliding on content):
  // walk the variant dial — each variant re-rolls the params from a
  // different RNG stream, so it can never return a repeat.
  for (let v = 0; v < 10000; v++) {
    const plan = rollPlan(seedFn(), { ...opts, variant: v });
    const sig = planSignature(plan);
    if (!used.has(sig)) {
      used.add(sig);
      return { plan, signature: sig, attempts: 201 + v, rerolled: true };
    }
  }
  // Last resort (only if all 10,000 variants were somehow used): fresh seed.
  const plan = rollPlan(seedFn(), opts);
  const sig = planSignature(plan);
  used.add(sig);
  return { plan, signature: sig, attempts: 10201, rerolled: true };
}

// Thumbnail plan for a preset card: fixed seed, small size, same draw path.
export function rollThumbPlan(name) {
  return rollPlan(presetThumbSeed(name), { preset: name, width: 240, height: 160 });
}

// --- Rendering (deterministic given a plan) ----------------------------------
// Kept from HEAD: the layer model + renderer are proven, and the SVG
// export replays the same design object through VectorRecorder, so the
// exported SVG matches the JPG on screen.
function resolveColor(c) { return c === 'transparent' ? 'rgba(0,0,0,0)' : c; }

function canvasFillFromSpec(ctx, fill, w, h) {
  if (typeof fill === 'string') return resolveColor(fill);
  if (fill.type === 'linear') {
    const g = ctx.createLinearGradient(fill.x1 * w, fill.y1 * h, fill.x2 * w, fill.y2 * h);
    fill.stops.forEach(([off, col]) => g.addColorStop(off, resolveColor(col)));
    return g;
  }
  if (fill.type === 'radial') {
    const cx = fill.cx * w;
    const cy = fill.cy * h;
    const r = fill.r * Math.max(w, h);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    fill.stops.forEach(([off, col]) => g.addColorStop(off, resolveColor(col)));
    return g;
  }
  return '#000000';
}

function arcToBezierApprox(ctx, x0, y0, x1, y1, r, largeArc, sweep) {
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const distSq = dx * dx + dy * dy;
  const h2 = Math.max(r * r - distSq / 4, 0);
  const h = Math.sqrt(h2);
  const ux = -dy / Math.sqrt(distSq);
  const uy = dx / Math.sqrt(distSq);
  const c1 = [mx + ux * h, my + uy * h];
  const c2 = [mx - ux * h, my - uy * h];
  const center = sweep === 1 ? c1 : c2;
  const a0 = Math.atan2(y0 - center[1], x0 - center[0]);
  const a1 = Math.atan2(y1 - center[1], x1 - center[0]);
  ctx.arc(center[0], center[1], r, a0, a1, sweep === 0);
}

function pathDToCanvas(ctx, d, w, h) {
  const tokens = d.trim().split(/\s+/);
  let i = 0;
  let cur = [0, 0];
  ctx.beginPath();
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === 'M' || cmd === 'L') {
      const x = parseFloat(tokens[i++]) * w;
      const y = parseFloat(tokens[i++]) * h;
      if (cmd === 'M') ctx.moveTo(x, y); else ctx.lineTo(x, y);
      cur = [x, y];
    } else if (cmd === 'A') {
      const rx = parseFloat(tokens[i++]) * w;
      i++; // ry token: arcs use rx only (HEAD's approximation)
      i++;
      const largeArc = parseFloat(tokens[i++]);
      const sweep = parseFloat(tokens[i++]);
      const x = parseFloat(tokens[i++]) * w;
      const y = parseFloat(tokens[i++]) * h;
      arcToBezierApprox(ctx, cur[0], cur[1], x, y, rx, largeArc, sweep);
      cur = [x, y];
    } else if (cmd === 'Z' || cmd === 'z') {
      ctx.closePath();
    }
  }
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderDesignToCanvas(design, canvas) {
  canvas.width = design.width;
  canvas.height = design.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, design.width, design.height);
  if (design.background.color !== 'transparent') {
    ctx.fillStyle = design.background.color;
    ctx.fillRect(0, 0, design.width, design.height);
  }
  design.layers.forEach((l) => {
    ctx.save();
    ctx.globalAlpha = l.opacity != null ? l.opacity : 1;
    if (l.type === 'rect') {
      const x = l.x * design.width;
      const y = l.y * design.height;
      const w = l.w * design.width;
      const h = l.h * design.height;
      const rx = (l.rx || 0) * design.width;
      ctx.fillStyle = canvasFillFromSpec(ctx, l.fill, design.width, design.height);
      roundRectPath(ctx, x, y, w, h, rx);
      ctx.fill();
    } else if (l.type === 'circle') {
      ctx.beginPath();
      ctx.arc(l.cx * design.width, l.cy * design.height, l.r * Math.min(design.width, design.height), 0, TAU);
      ctx.fillStyle = canvasFillFromSpec(ctx, l.fill, design.width, design.height);
      ctx.fill();
    } else if (l.type === 'polygon') {
      ctx.beginPath();
      l.points.forEach(([px, py], idx) => {
        const x = px * design.width;
        const y = py * design.height;
        if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = canvasFillFromSpec(ctx, l.fill, design.width, design.height);
      ctx.fill();
    } else if (l.type === 'path') {
      pathDToCanvas(ctx, l.d, design.width, design.height);
      if (l.fill && l.fill !== 'none') {
        ctx.fillStyle = canvasFillFromSpec(ctx, l.fill, design.width, design.height);
        ctx.fill();
      }
      if (l.stroke) {
        ctx.strokeStyle = resolveColor(l.stroke);
        ctx.lineWidth = (l.strokeWidth || 0.005) * Math.min(design.width, design.height);
        ctx.stroke();
      }
    }
    ctx.restore();
  });
}

// --- Multi-preset + bundle ---------------------------------------------------
// The preset picker lets the user select several presets at once; Generate
// Bundle then makes one unique image per selected preset, in a single run.
// The same no-repeat session set backs single Generate AND bundles, so a
// bundle image can never repeat another bundle image or any earlier image.
// The ZIP reuses the upscaler's buildUpscaleZip (JSZip, one JPG + one SVG
// per image, file names carrying the preset name).
export function togglePresetSelection(selected, name) {
  const list = Array.isArray(selected) ? selected.slice() : [];
  const i = list.indexOf(name);
  if (i >= 0) list.splice(i, 1);
  else list.push(name);
  return list;
}

export function bundleSelectionStatus(selected) {
  const count = Array.isArray(selected) ? selected.length : 0;
  if (count === 0) return { count, canBundle: false, message: 'Select at least 2 presets to build a bundle.' };
  if (count === 1) return { count, canBundle: false, message: 'Select at least one more preset to build a bundle.' };
  return { count, canBundle: true, message: `${count} presets selected — ready to build a bundle.` };
}

export function presetSlug(name) {
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return slug || 'preset';
}

export function bundleZipFileNames(fileBase, selected) {
  const list = Array.isArray(selected) ? selected : [];
  return list.map((preset) => {
    const slug = presetSlug(preset);
    return { preset, jpg: `${fileBase}_${slug}.jpg`, svg: `${fileBase}_${slug}.svg` };
  });
}

// ZIP entries for a finished bundle: one JPG + one SVG per image, named
// after the preset. Passed straight to the upscaler's buildUpscaleZip.
export function bundleZipEntries(items) {
  const out = [];
  (Array.isArray(items) ? items : []).forEach((it) => {
    if (!it) return;
    if (it.jpgBlob) out.push({ name: it.jpg, blob: it.jpgBlob });
    if (it.svgText) out.push({ name: it.svg, blob: new Blob([it.svgText], { type: 'image/svg+xml' }) });
  });
  return out;
}

function canvasToJpgBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.92);
  });
}

export default function AbstractPoster() {
  const usedSignaturesRef = useRef(new Set());
  // The plan currently on screen. Both the canvas draw and the SVG export
  // render THIS plan — the SVG can never be a different image than the JPG.
  const planRef = useRef(null);

  const [preset, setPreset] = useState('Random Mix');
  const [selectedPresets, setSelectedPresets] = useState(['Random Mix']);
  const [bundle, setBundle] = useState(null);
  const [bundleBase, setBundleBase] = useState('');
  const [bundleBusy, setBundleBusy] = useState(false);
  const [bundleNotice, setBundleNotice] = useState('');
  const [zipBusy, setZipBusy] = useState(false);
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [randomBg, setRandomBg] = useState(true);
  const [randomPalette, setRandomPalette] = useState(true);
  const [bgColor, setBgColor] = useState('#0e0e12');
  const [colorA, setColorA] = useState('#7c5cff');
  const [colorB, setColorB] = useState('#d8e83c');
  const [transparent, setTransparent] = useState(false);

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  // SVG export replays the CURRENT plan (same image as the canvas), not a
  // fresh random one.
  const buildSvg = useCallback(() => {
    if (!planRef.current) return null;
    const design = planRef.current;
    const rec = new VectorRecorder(design.width, design.height);
    renderDesignToCanvas(design, rec.canvas);
    return { svg: rec.toSVG(), eps: rec.toEPS(), ai: rec.toAI() };
  }, []);

  const g = useStockGenerator({
    fileBase: () => `abstract_${Date.now()}`,
    format: 'jpg',
    auto: false,
    autoDownload: false,
    intervalMs: 2500,
    buildSvg,
    draw: useCallback((canvas) => {
      if (!canvas) return;
      const [dw, dh] = resolveRatioSize(ratio, width, height);
      const opts = { width: dw, height: dh, preset };
      if (!randomBg) opts.bgColor = bgColor;
      if (!randomPalette) opts.paletteColors = [colorA, colorB, bgColor];
      opts.transparent = transparent;
      const { plan } = createUniquePlan(usedSignaturesRef.current, opts);
      planRef.current = plan;
      renderDesignToCanvas(plan, canvas);
      setBgColor(plan.background.color === 'transparent' ? bgColor : plan.background.color);
      setColorA(plan.palette.colors[0]);
      setColorB(plan.palette.colors[1]);
    }, [ratio, width, height, randomBg, randomPalette, bgColor, colorA, colorB, transparent, preset]),
  });

  // Multi-select: toggling a preset adds/removes it from the bundle set.
  // Single Generate keeps following the latest picked preset, so the
  // one-image flow is unchanged when only one preset is selected.
  const togglePreset = (name) => {
    if (!selectedPresets.includes(name)) setPreset(name);
    setSelectedPresets((prev) => togglePresetSelection(prev, name));
  };

  // One unique image per selected preset, in a single run. Every image
  // rolls through the same session used-set as single Generate, so no
  // bundle image can repeat another bundle image or any earlier image.
  // Each image's SVG comes from the same stored plan through buildSvg,
  // so it always matches its JPG.
  const generateBundle = async () => {
    const status = bundleSelectionStatus(selectedPresets);
    if (!status.canBundle || bundleBusy) {
      setBundleNotice(status.message);
      return;
    }
    setBundleBusy(true);
    setBundleNotice('');
    try {
      const [dw, dh] = resolveRatioSize(ratio, width, height);
      const base = `abstract_bundle_${Date.now()}`;
      const names = bundleZipFileNames(base, selectedPresets);
      const items = [];
      for (const entry of names) {
        const opts = { width: dw, height: dh, preset: entry.preset };
        if (!randomBg) opts.bgColor = bgColor;
        if (!randomPalette) opts.paletteColors = [colorA, colorB, bgColor];
        opts.transparent = transparent;
        const { plan } = createUniquePlan(usedSignaturesRef.current, opts);
        const canvas = document.createElement('canvas');
        renderDesignToCanvas(plan, canvas);
        const jpgBlob = await canvasToJpgBlob(canvas);
        planRef.current = plan;
        const built = buildSvg();
        const svgText = built && built.svg ? built.svg : null;
        if (!svgText) throw new Error('SVG build failed');
        items.push({ ...entry, label: entry.preset, jpgBlob, svgText, thumbUrl: canvas.toDataURL('image/jpeg', 0.55), plan });
      }
      setBundleBase(base);
      setBundle(items);
      // Show the first bundle image on the main canvas.
      const first = items[0];
      if (first && g.canvasRef.current) {
        renderDesignToCanvas(first.plan, g.canvasRef.current);
        planRef.current = first.plan;
      }
      setBundleNotice(`Bundle ready — ${items.length} unique images, one per preset.`);
    } catch {
      setBundleNotice('Bundle failed — try again.');
    } finally {
      setBundleBusy(false);
    }
  };

  // The whole bundle as one ZIP (one JPG + one SVG per image), through the
  // upscaler's buildUpscaleZip. The service is loaded on demand so the
  // upscaler service (and its local-AI chain) never joins this tool's
  // first-load bundle.
  const downloadBundleZip = async () => {
    if (!bundle || !bundle.length || zipBusy) return;
    setZipBusy(true);
    try {
      const { buildUpscaleZip } = await import('../../services/upscalerService');
      const zipBlob = await buildUpscaleZip(bundleZipEntries(bundle), { mode: 'bundle' });
      downloadBlob(zipBlob, `${bundleBase}_bundle.zip`);
      setBundleNotice(`Bundle ZIP downloaded — ${bundle.length} images (JPG + SVG each).`);
    } catch {
      setBundleNotice('Could not build the ZIP — download the images one by one instead.');
    } finally {
      setZipBusy(false);
    }
  };

  const bundleStatus = bundleSelectionStatus(selectedPresets);

  return (
    <ToolPanel
      engine={g}
      icon={Sparkles}
      title="Abstract Poster Generator"
      subtitle="Unique vector-style poster art from layered primitives"
      accent="from-violet-400 to-purple-600"
    >
      <Section icon={LayoutGrid} title="Style">
        <div className="grid grid-cols-3 gap-2">
          {PRESET_NAMES.map((name, i) => (
            <button
              key={name}
              type="button"
              onClick={() => togglePreset(name)}
              aria-pressed={selectedPresets.includes(name)}
              title={`${name} — tap to ${selectedPresets.includes(name) ? 'remove from' : 'add to'} the bundle`}
              className={`relative overflow-hidden rounded-md border text-left transition ${selectedPresets.includes(name) ? 'border-violet-400 ring-2 ring-violet-400/60' : 'border-white/10 hover:border-white/30'}`}
            >
              <PresetThumb preset={name} />
              {selectedPresets.includes(name) ? (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-violet-500 text-[10px] font-bold text-white" aria-hidden="true">✓</span>
              ) : null}
              <span className="block px-1.5 py-1 text-[10px] leading-tight">
                <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                {' · '}
                {name}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-gray-600 dark:text-gray-300">Tap presets to select more than one — the bundle makes one image per selected preset.</p>
      </Section>

      <Section icon={Layers} title="Bundle">
        <p className="mb-2 text-[11px] text-gray-600 dark:text-gray-300">{bundleStatus.message}</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={generateBundle}
            disabled={!bundleStatus.canBundle || bundleBusy}
            className="flex-1 rounded-lg bg-violet-500 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-violet-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {bundleBusy ? 'Building…' : 'Generate Bundle'}
          </button>
          <button
            type="button"
            onClick={downloadBundleZip}
            disabled={!bundle || !bundle.length || zipBusy}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            <Archive size={12} /> Download Bundle (.zip)
          </button>
        </div>
        {bundleNotice ? <p className="mt-2 text-[11px] text-gray-600 dark:text-gray-300">{bundleNotice}</p> : null}
        {bundle && bundle.length ? (
          <div className="mt-2 grid grid-cols-3 gap-2">
            {bundle.map((it, i) => (
              <figure key={it.preset} className="overflow-hidden rounded-md border border-white/10">
                <img src={it.thumbUrl} alt={it.label} className="h-auto w-full" />
                <figcaption className="block px-1.5 py-1 text-[10px] leading-tight">
                  <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                  {' · '}
                  {it.label}
                </figcaption>
              </figure>
            ))}
          </div>
        ) : null}
      </Section>

      <Section icon={Ruler} title="Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={Palette} title="Colors">
        <Toggle checked={randomBg} onChange={setRandomBg} label="Random background" />
        <ColorField label="Background" value={bgColor} onChange={setBgColor} disabled={randomBg} />
        <Toggle checked={randomPalette} onChange={setRandomPalette} label="Random palette" />
        <ColorField label="Color A" value={colorA} onChange={setColorA} disabled={randomPalette} />
        <ColorField label="Color B" value={colorB} onChange={setColorB} disabled={randomPalette} />
        <Toggle checked={transparent} onChange={setTransparent} label="Transparent PNG" />
      </Section>

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg']} />
      </Section>
    </ToolPanel>
  );
}

// --- Visual preset card ------------------------------------------------------
// One thumbnail per preset: a live mini render of the preset through the
// tool's own draw path (rollThumbPlan — fixed seed, 240x160), cached in
// the canvas itself (renders once per preset, never on re-render).
// Defined below the component so the pure helpers above stay JSX-free.
const PresetThumb = memo(function PresetThumb({ preset }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderDesignToCanvas(rollThumbPlan(preset), canvas);
  }, [preset]);
  return <canvas ref={canvasRef} width={240} height={160} className="h-auto w-full rounded-sm" aria-hidden="true" />;
});
