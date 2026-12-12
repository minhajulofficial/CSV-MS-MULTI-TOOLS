import React, { useRef, useState, useCallback, useEffect, memo } from 'react';
import { Ruler, Image as ImageIcon, Palette, Sun, Layers, Package } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, SelectField, RatioSizeFields, RangeField, NumberField } from './ToolPanel';
import { useStockGenerator, downloadBlob, downloadText, RATIO_SIZES, resolveRatioSize, DEFAULT_W, DEFAULT_H } from './utils';

// Local hex parser (kept in-file so the pure layout/draw/SVG helpers below
// are self-contained: the tests eval that section without the utils import).
function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------
// Light Flare — procedural lens flares, starbursts, sparkles, anamorphic
// streaks, sunbursts, eclipse rings, comets, rainbow cores, flare grids,
// god rays and bokeh fields.
//
// Everything is drawn from ONE plan object (rollPlan) so the canvas raster
// and the true-vector SVG export describe the SAME art: same centre, rays,
// rings, bokeh, sparkles, shafts and cores. No reference pixels are used —
// every shape is generated from the theme + the seeded plan below.
// (The user's reference images were studied for the LOOK only — flare
// types, colours, composition. No reference pixel or watermark is copied.)
//
// No-repeat rule (user rule for every tool): every Generate rolls a fresh
// crypto-random seed through a seeded RNG and the plan's content signature
// is checked against the session's used set, so no image is ever generated
// twice. See rollPlan / planSignature / createUniquePlan below.
//
// Audit lessons applied (Stock Builder audit, 2026-11-26):
//  - Art stays inside the canvas with a margin: the longest ray is
//    clamped to 96% of the distance from the centre to the nearest edge,
//    so no ray tip is ever clipped (the HeartPattern 50/50 clip defect).
//    God-ray shafts deliberately start above the canvas, but their
//    gradient fades in from zero, so no hard edge ever shows at the border.
//  - No shadowBlur: glow is layered gradients + layered strokes, which
//    rasterise fast in headless Chrome AND map 1:1 onto SVG elements.
//  - Every type must carry real ink: the layout guarantees a minimum
//    ray/ring/bokeh/sparkle count per type (the DarkArt Neon LED /
//    StageFX sparse-render failures were near-empty by design).
// ---------------------------------------------------------------------------

// FNV-1a hash — stable per string, used for the fixed preset-thumb seeds.
export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Seeded RNG (mulberry32). All randomness in this tool flows through a
// seeded RNG, never through an unseeded source. That is what makes a plan
// reproducible from its seed — and what lets the no-repeat rule be enforced
// on the plan's content instead of on luck.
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

// Deep-quantise every number in a layout tree (coords, sizes, opacities)
// to 3 decimals, so a plan's signature is stable and two equal plans
// serialise identically.
export function quantiseLayout(layout) {
  const qv = (v) => {
    if (typeof v === 'number') return q3(v);
    if (Array.isArray(v)) return v.map(qv);
    if (v && typeof v === 'object') {
      const out = {};
      for (const k of Object.keys(v)) out[k] = qv(v[k]);
      return out;
    }
    return v;
  };
  return qv(layout);
}

const clamp = (v, lo, hi, dflt) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.max(lo, Math.min(hi, n));
};
const clampInt = (v, lo, hi, dflt) => Math.round(clamp(v, lo, hi, dflt));

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

// --- Flare types ------------------------------------------------------------
// HEAD's 5 kept (starburst, lens, sparkle, streak, bokeh) + 6 new ones
// mapped to the reference families in this round's ~30 images:
//  - sunburst: dense golden sunburst, many thin rays + dust motes
//  - eclipse: glowing eclipse ring, dark disc inside, rim sparkles
//  - comet: diagonal light-streak with a bright head + fading tail
//  - rainbow: multi-colour lens flare, coloured cores along the axis
//  - flaregrid: grid of small star flares (red/blue/white reference grids)
//  - godrays: diagonal parallel light shafts falling from above
export const FLARE_TYPES = [
  { id: 'starburst', label: 'Starburst' },
  { id: 'lens', label: 'Lens Flare' },
  { id: 'sparkle', label: 'Sparkles' },
  { id: 'streak', label: 'Anamorphic Streak' },
  { id: 'bokeh', label: 'Bokeh Field' },
  { id: 'sunburst', label: 'Golden Sunburst' },
  { id: 'eclipse', label: 'Eclipse Ring' },
  { id: 'comet', label: 'Comet Trail' },
  { id: 'rainbow', label: 'Rainbow Lens' },
  { id: 'flaregrid', label: 'Flare Grid' },
  { id: 'godrays', label: 'God Rays' },
];

// Reference-tuned themes: HEAD's 6 kept + 6 new (red, green, pink, orange,
// cyan, magenta) for the coloured neon-line, eclipse and flare-grid refs.
export const FLARE_THEMES = {
  gold: { label: 'Gold', core: '#fff8e0', mid: '#ffcf4d', edge: '#ff9500', ring: '#ffd34d' },
  blue: { label: 'Blue', core: '#eaf7ff', mid: '#59b7ff', edge: '#1e6fff', ring: '#8fd4ff' },
  purple: { label: 'Purple', core: '#f6e8ff', mid: '#c77dff', edge: '#7b2fbe', ring: '#e0aaff' },
  white: { label: 'White', core: '#ffffff', mid: '#eef2ff', edge: '#9fb4d8', ring: '#ffffff' },
  warm: { label: 'Warm', core: '#fff1d6', mid: '#ff9d45', edge: '#ff4d2e', ring: '#ffb36b' },
  cool: { label: 'Cool', core: '#e6fff9', mid: '#4de3c2', edge: '#0f8f7a', ring: '#7ff0d8' },
  red: { label: 'Red', core: '#ffe9e9', mid: '#ff5a5a', edge: '#c81e1e', ring: '#ff8a8a' },
  green: { label: 'Green', core: '#e9ffee', mid: '#4ade80', edge: '#15803d', ring: '#86efac' },
  pink: { label: 'Pink', core: '#ffe9f6', mid: '#ff7ac8', edge: '#db2777', ring: '#f9a8d4' },
  orange: { label: 'Orange', core: '#fff3e0', mid: '#ffb347', edge: '#ea580c', ring: '#fdba74' },
  cyan: { label: 'Cyan', core: '#e6feff', mid: '#22d3ee', edge: '#0e7490', ring: '#67e8f9' },
  magenta: { label: 'Magenta', core: '#ffe9fb', mid: '#e879f9', edge: '#a21caf', ring: '#f0abfc' },
};

// Minimum element counts per type — a flare with too few elements reads as
// an empty canvas (the sparse-render failure class from the audit).
const TYPE_MINIMUMS = {
  starburst: { rays: 12, rings: 0, bokeh: 0, sparkles: 0 },
  lens: { rays: 8, rings: 2, bokeh: 6, sparkles: 1 },
  sparkle: { rays: 0, rings: 0, bokeh: 0, sparkles: 5 },
  streak: { rays: 4, rings: 0, bokeh: 2, sparkles: 2 },
  bokeh: { rays: 0, rings: 1, bokeh: 18, sparkles: 2 },
  sunburst: { rays: 28, rings: 0, bokeh: 0, sparkles: 0 },
  eclipse: { rays: 0, rings: 1, bokeh: 2, sparkles: 2 },
  comet: { rays: 0, rings: 0, bokeh: 0, sparkles: 4 },
  rainbow: { rays: 6, rings: 2, bokeh: 8, sparkles: 2 },
  flaregrid: { rays: 0, rings: 0, bokeh: 0, sparkles: 0 },
  godrays: { rays: 0, rings: 0, bokeh: 4, sparkles: 0 },
};

// One-click reference looks. `types` pins the flare-type pool (null = any
// type); `themes` pins the theme pool (null = any theme). Every generation
// still samples fresh params + a fresh seed, so even a fixed preset never
// repeats an image.
export const PRESETS = {
  'Random Mix': { types: null, themes: null },
  'Golden Sunburst': { types: ['sunburst', 'starburst'], themes: ['gold', 'warm', 'orange'] },
  'Lens Rainbow': { types: ['rainbow', 'lens'], themes: ['blue', 'purple', 'cyan', 'magenta', 'pink'] },
  'Starburst Field': { types: ['sparkle', 'flaregrid', 'starburst'], themes: ['white', 'blue', 'red', 'gold', 'cyan'] },
  'Anamorphic Lines': { types: ['streak'], themes: ['blue', 'orange', 'red', 'green', 'purple', 'magenta'] },
  'Eclipse Glow': { types: ['eclipse', 'lens'], themes: ['cyan', 'blue', 'red', 'orange', 'white'] },
  'Comet Trail': { types: ['comet', 'streak'], themes: ['gold', 'orange', 'blue', 'green', 'white'] },
  'Bokeh Dream': { types: ['bokeh', 'lens'], themes: ['gold', 'pink', 'purple', 'blue', 'warm'] },
  'Neon Sparkle': { types: ['sparkle', 'flaregrid'], themes: ['magenta', 'cyan', 'green', 'pink', 'purple'] },
  'God Rays': { types: ['godrays', 'sunburst'], themes: ['gold', 'orange', 'warm', 'white'] },
};
export const PRESET_NAMES = Object.keys(PRESETS);

// Fixed seed per preset for the thumbnail cards: the same preset always
// shows the same mini preview, so the card grid is stable.
export function presetThumbSeed(name) {
  return hashString(name) || 1;
}

// Colours for the rainbow cores — the multi-colour lens-flare references
// are rainbow regardless of the picked theme.
const RAINBOW_COLORS = ['#ff5a5a', '#ffb347', '#ffe14d', '#4ade80', '#38bdf8', '#c77dff'];

// Build the full geometry of one flare. Deterministic for a given rng
// (pass createRng(seed) in tests). Every coordinate is inside the canvas:
// the centre sits in the middle 30% box and every ray tip, ring and bokeh
// circle is clamped to stay inside with a margin.
export function buildFlareLayout(W, H, type, themeId, opts, rng) {
  const t = FLARE_TYPES.some((x) => x.id === type) ? type : 'starburst';
  const theme = FLARE_THEMES[themeId] ? themeId : 'gold';
  const minDim = Math.min(W, H);
  const mins = TYPE_MINIMUMS[t];
  const o = {
    rays: Math.max(mins.rays, clampInt(opts.rays, 4, 64, 24)),
    rayLen: clamp(opts.rayLen, 0.2, 1, 0.85),
    glow: clamp(opts.glow, 0.1, 1, 0.8),
    core: clamp(opts.core, 0.01, 0.2, 0.05),
    rings: Math.max(mins.rings, clampInt(opts.rings, 0, 8, 3)),
    bokeh: Math.max(mins.bokeh, clampInt(opts.bokeh, 0, 60, 12)),
  };
  if (t === 'sparkle' || t === 'bokeh' || t === 'comet' || t === 'flaregrid' || t === 'godrays') o.rays = 0;
  if (t === 'eclipse') o.rays = Math.min(o.rays, 6);
  if (t === 'starburst' || t === 'sparkle' || t === 'bokeh') o.rings = t === 'bokeh' ? Math.max(1, o.rings) : 0;
  if (t === 'starburst') o.bokeh = 0;

  const cx = W * (0.35 + rng.next() * 0.3);
  const cy = H * (0.35 + rng.next() * 0.3);
  // Nearest-edge clearance: the centre is at least 0.35 * minDim from every
  // edge, so the longest ray can never be clipped by the canvas border.
  const edgeClear = Math.min(cx, cy, W - cx, H - cy);
  const rayLenPx = Math.min(o.rayLen * minDim, edgeClear * 0.96);
  const coreR = Math.max(4, Math.min(o.core * minDim, edgeClear * 0.3));
  const glowR = Math.min(rayLenPx * 1.3, edgeClear * 0.98);

  // Rays: evenly spaced with jitter; lengths alternate long/short, and
  // every 6th ray is a wider "hero" ray (the dominant spikes in a real
  // starburst). Each ray is a triangle: wide at the core, a point at the tip.
  const rays = [];
  for (let i = 0; i < o.rays; i++) {
    const base = (i / o.rays) * TAU;
    const angle = base + (rng.next() - 0.5) * (Math.PI / o.rays);
    const hero = i % 6 === 0;
    const long = i % 2 === 0 || hero;
    const len = long ? rayLenPx : rayLenPx * (0.3 + rng.next() * 0.25);
    const halfW = rayLenPx * (hero ? 0.028 : 0.008 + rng.next() * 0.012);
    rays.push({ angle, len, halfW, alpha: 0.55 + rng.next() * 0.4, hero });
  }

  // Flare axis: the diagonal line the rings and bokeh sit on (lens flares
  // always run their artefacts along one axis through the core).
  const axis = rng.next() * Math.PI;
  const ax = Math.cos(axis);
  const ay = Math.sin(axis);

  const rings = [];
  // One halo ring hugs the core itself.
  if (t === 'lens' || t === 'bokeh') {
    rings.push({ x: cx, y: cy, r: coreR * 2.2, width: Math.max(1.5, minDim * 0.002), alpha: 0.7 });
  }
  const extraRings = o.rings - rings.length;
  for (let i = 0; i < extraRings; i++) {
    const d = (rng.next() < 0.5 ? -1 : 1) * (0.08 + rng.next() * 0.38) * minDim;
    const r = minDim * (0.03 + rng.next() * 0.13);
    // Place on the axis, then clamp the CENTRE into the canvas with the
    // radius as margin — the whole ring stays inside.
    const x = Math.max(r + 2, Math.min(W - r - 2, cx + ax * d));
    const y = Math.max(r + 2, Math.min(H - r - 2, cy + ay * d));
    rings.push({ x, y, r, width: Math.max(1.5, minDim * (0.001 + rng.next() * 0.003)), alpha: 0.35 + rng.next() * 0.45 });
  }

  const bokeh = [];
  for (let i = 0; i < o.bokeh; i++) {
    let x0;
    let y0;
    if (t === 'bokeh') {
      x0 = W * (0.06 + rng.next() * 0.88);
      y0 = H * (0.06 + rng.next() * 0.88);
    } else {
      const d = (rng.next() - 0.5) * 0.9 * minDim;
      x0 = cx + ax * d + (rng.next() - 0.5) * minDim * 0.12;
      y0 = cy + ay * d + (rng.next() - 0.5) * minDim * 0.12;
    }
    const r = minDim * (0.008 + rng.next() * 0.05);
    // Clamp the centre into the canvas with the radius as margin — the
    // whole disc stays inside.
    const x = Math.max(r + 2, Math.min(W - r - 2, x0));
    const y = Math.max(r + 2, Math.min(H - r - 2, y0));
    bokeh.push({ x, y, r, alpha: 0.15 + rng.next() * 0.45, ring: rng.next() < 0.4 });
  }

  // Sparkles: 4-point stars. Sparkle type gets a field of them; lens,
  // streak, bokeh, eclipse and comet get a few small accents near the core.
  const sparkles = [];
  const sparkCount = t === 'sparkle'
    ? Math.max(5, Math.round(5 + rng.next() * 5))
    : t === 'comet'
      ? 4 + Math.floor(rng.next() * 3)
      : (t === 'lens' || t === 'streak' || t === 'bokeh' || t === 'eclipse' || t === 'rainbow')
        ? 2 + Math.floor(rng.next() * 3)
        : 0;
  for (let i = 0; i < sparkCount; i++) {
    const x = t === 'sparkle' ? W * (0.08 + rng.next() * 0.84) : cx + (rng.next() - 0.5) * minDim * 0.5;
    const y = t === 'sparkle' ? H * (0.08 + rng.next() * 0.84) : cy + (rng.next() - 0.5) * minDim * 0.5;
    const r = minDim * (t === 'sparkle' ? 0.02 + rng.next() * 0.07 : 0.01 + rng.next() * 0.03);
    sparkles.push({ x, y, r: Math.min(r, Math.min(x, y, W - x, H - y) * 0.95), rot: rng.next() * Math.PI, alpha: 0.6 + rng.next() * 0.4 });
  }

  // Anamorphic streak: a wide horizontal glow band through the core.
  // The band is an ellipse (wide, short) whose gradient fades to zero in
  // every direction, so it never shows a hard cut at the canvas edge.
  const streak = t === 'lens' || t === 'streak' || t === 'rainbow'
    ? { halfH: minDim * (0.008 + rng.next() * 0.014), alpha: 0.55 + rng.next() * 0.35 }
    : null;

  // Sunburst dust: tiny bright motes scattered in a disc around the core.
  const dust = [];
  if (t === 'sunburst') {
    const n = 24 + rng.int(0, 16);
    for (let i = 0; i < n; i++) {
      const a = rng.next() * TAU;
      const d = Math.sqrt(rng.next()) * glowR * 0.9;
      dust.push({
        x: cx + Math.cos(a) * d,
        y: cy + Math.sin(a) * d,
        r: minDim * (0.002 + rng.next() * 0.006),
        alpha: 0.3 + rng.next() * 0.6,
      });
    }
  }

  // Eclipse halo: one big glowing ring around the core, dark disc inside.
  // The ring radius is clamped to 90% of the edge clearance so the whole
  // ring stays visible.
  const halo = t === 'eclipse'
    ? {
      x: cx,
      y: cy,
      r: Math.max(coreR * 3, Math.min(coreR * (5 + rng.next() * 3), edgeClear * 0.9)),
      width: Math.max(1.5, minDim * (0.002 + rng.next() * 0.003)),
      alpha: 0.7 + rng.next() * 0.3,
    }
    : null;

  // Comet: bright head + fading tail along a diagonal, sparks along the
  // tail. The tail tip is clamped into the canvas so it never clips.
  let comet = null;
  if (t === 'comet') {
    const angle = rng.next() * TAU;
    const len = minDim * (0.5 + rng.next() * 0.35);
    const hx = cx + Math.cos(angle) * minDim * 0.08;
    const hy = cy + Math.sin(angle) * minDim * 0.08;
    const tx = Math.max(4, Math.min(W - 4, hx - Math.cos(angle) * len));
    const ty = Math.max(4, Math.min(H - 4, hy - Math.sin(angle) * len));
    const sparks = [];
    const nS = 4 + rng.int(0, 4);
    for (let i = 0; i < nS; i++) {
      const f = 0.15 + rng.next() * 0.7;
      const sx = hx - Math.cos(angle) * len * f + (rng.next() - 0.5) * minDim * 0.06;
      const sy = hy - Math.sin(angle) * len * f + (rng.next() - 0.5) * minDim * 0.06;
      sparks.push({
        x: Math.max(4, Math.min(W - 4, sx)),
        y: Math.max(4, Math.min(H - 4, sy)),
        r: minDim * (0.006 + rng.next() * 0.02),
        alpha: 0.5 + rng.next() * 0.5,
      });
    }
    comet = { hx, hy, tx, ty, angle, headR: coreR * (1.6 + rng.next() * 0.8), alpha: 0.7 + rng.next() * 0.3, sparks };
  }

  // Rainbow cores: 3-5 coloured cores strung along the flare axis.
  const cores = [];
  if (t === 'rainbow') {
    const n = 3 + rng.int(0, 2);
    for (let i = 0; i < n; i++) {
      const f = (n === 1 ? 0 : (i / (n - 1)) - 0.5) * 0.7;
      const d = f * minDim;
      const x0 = cx + ax * d + (rng.next() - 0.5) * minDim * 0.08;
      const y0 = cy + ay * d + (rng.next() - 0.5) * minDim * 0.08;
      const r = minDim * (0.02 + rng.next() * 0.05);
      const x = Math.max(r + 2, Math.min(W - r - 2, x0));
      const y = Math.max(r + 2, Math.min(H - r - 2, y0));
      cores.push({ x, y, r, color: rng.pick(RAINBOW_COLORS), alpha: 0.6 + rng.next() * 0.4 });
    }
  }

  // Flare grid: a jittered grid of small star flares.
  let grid = null;
  if (t === 'flaregrid') {
    const cols = 3 + rng.int(0, 1);
    const rows = 3 + rng.int(0, 1);
    const cells = [];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const x = W * ((gx + 0.5) / cols) + (rng.next() - 0.5) * (W / cols) * 0.4;
        const y = H * ((gy + 0.5) / rows) + (rng.next() - 0.5) * (H / rows) * 0.4;
        cells.push({
          x, y,
          r: minDim * (0.015 + rng.next() * 0.045),
          rot: rng.next() * Math.PI,
          alpha: 0.5 + rng.next() * 0.5,
          white: rng.chance(0.35),
        });
      }
    }
    grid = { cols, rows, cells };
  }

  // God rays: parallel diagonal light shafts falling from above the canvas.
  // Each shaft is a soft ellipse (radial gradient fades in every direction),
  // so the top of the shaft fades in instead of showing a hard cut.
  const shafts = [];
  if (t === 'godrays') {
    const angle = (0.5 + rng.next() * 0.35) * (rng.chance(0.5) ? 1 : -1);
    const n = 5 + rng.int(0, 4);
    const span = W * (0.3 + rng.next() * 0.5);
    const x0 = cx - span / 2;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i / (n - 1 || 1)) * span + (rng.next() - 0.5) * span * 0.06;
      shafts.push({
        x,
        y: -minDim * 0.05,
        angle,
        len: H * (0.9 + rng.next() * 0.4),
        width: minDim * (0.015 + rng.next() * 0.035),
        alpha: 0.08 + rng.next() * 0.18,
      });
    }
  }

  return { W, H, type: t, theme, cx, cy, coreR, glowR, rays, rings, bokeh, sparkles, streak, glow: o.glow, dust, halo, comet, cores, grid, shafts, opts: o };
}

// 4-point star path (8 vertices, alternating outer/inner radius).
function starPath(ctx, x, y, r, rot) {
  const inner = r * 0.12;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * TAU;
    const rr = i % 2 === 0 ? r : inner;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// Paint one layout to a 2d context. `bg` is 'transparent' (default — the
// canvas is left clear so PNG exports keep real alpha) or 'dark' (a
// near-black fill first; JPG flattens onto black either way).
export function drawFlareLayout(ctx, W, H, layout, theme, bg) {
  ctx.clearRect(0, 0, W, H);
  if (bg === 'dark') {
    ctx.fillStyle = '#040407';
    ctx.fillRect(0, 0, W, H);
  }
  const { cx, cy, coreR, glowR } = layout;
  const glowA = layout.glow;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Ambient glow: three layered radial gradients, brightest at the core.
  // A 2 px blur on the glow pass breaks up the 8-bit quantisation bands a
  // single large radial gradient leaves across a 3000 px canvas (visible as
  // faint concentric rings without it). The blur applies only to the glow
  // discs; rays/rings stay crisp.
  ctx.filter = 'blur(2px)';
  const glowStops = [
    [glowR, 0.55],
    [glowR * 0.55, 0.75],
    [glowR * 0.28, 0.9],
  ];
  for (const [gr, a] of glowStops) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, gr);
    g.addColorStop(0, rgba(theme.mid, a * glowA));
    g.addColorStop(0.5, rgba(theme.edge, a * 0.45 * glowA));
    g.addColorStop(1, rgba(theme.edge, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, gr, 0, TAU);
    ctx.fill();
  }
  ctx.filter = 'none';

  // Rays: each ray is two nested triangles (wide faint halo + narrow bright
  // spike) filled with a linear gradient that fades from the core to the tip.
  for (const ray of layout.rays) {
    const tx = cx + Math.cos(ray.angle) * ray.len;
    const ty = cy + Math.sin(ray.angle) * ray.len;
    const px = -Math.sin(ray.angle);
    const py = Math.cos(ray.angle);
    for (const [wMul, aMul] of [[3, 0.22], [1, 1]]) {
      const hw = ray.halfW * wMul;
      const grad = ctx.createLinearGradient(cx, cy, tx, ty);
      grad.addColorStop(0, rgba(theme.mid, ray.alpha * aMul * glowA));
      grad.addColorStop(0.3, rgba(theme.mid, ray.alpha * 0.5 * aMul * glowA));
      grad.addColorStop(1, rgba(theme.mid, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx + px * hw, cy + py * hw);
      ctx.lineTo(cx - px * hw, cy - py * hw);
      ctx.lineTo(tx, ty);
      ctx.closePath();
      ctx.fill();
    }
  }

  // God-ray shafts: soft ellipses falling from above the canvas. The radial
  // gradient lives in the ellipse's own scaled space, so it fades to zero
  // in every direction and never shows a hard cut at the canvas edge.
  for (const s of layout.shafts) {
    ctx.save();
    ctx.translate(s.x, s.y + s.len / 2);
    ctx.rotate(s.angle);
    ctx.scale(s.width, s.len / 2);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgba(theme.mid, s.alpha * glowA));
    g.addColorStop(0.6, rgba(theme.mid, s.alpha * 0.5 * glowA));
    g.addColorStop(1, rgba(theme.mid, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Anamorphic streak: two soft ellipses (wide band + bright core line).
  // The radial gradient lives in the ellipse's own scaled space, so it
  // fades to zero in every direction and never shows a hard cut at the
  // canvas edge.
  if (layout.streak) {
    const { halfH, alpha } = layout.streak;
    const band = (rxMul, ry, a) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale((W / 2) * rxMul, ry);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, rgba(theme.core, a * glowA));
      g.addColorStop(0.35, rgba(theme.mid, a * 0.7 * glowA));
      g.addColorStop(1, rgba(theme.mid, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, TAU);
      ctx.fill();
      ctx.restore();
    };
    band(1, halfH, alpha);
    band(0.7, halfH * 0.3, alpha);
  }

  // Eclipse halo: glow disc, dark disc, three layered ring strokes.
  if (layout.halo) {
    const halo = layout.halo;
    const hg = ctx.createRadialGradient(halo.x, halo.y, 0, halo.x, halo.y, halo.r * 1.8);
    hg.addColorStop(0, rgba(theme.ring, halo.alpha * 0.5 * glowA));
    hg.addColorStop(0.6, rgba(theme.edge, halo.alpha * 0.25 * glowA));
    hg.addColorStop(1, rgba(theme.edge, 0));
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(halo.x, halo.y, halo.r * 1.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(5,5,10,0.85)';
    ctx.beginPath();
    ctx.arc(halo.x, halo.y, halo.r * 0.96, 0, TAU);
    ctx.fill();
    for (const [wMul, aMul] of [[3, 0.18], [1.6, 0.4], [1, 1]]) {
      ctx.strokeStyle = rgba(theme.ring, halo.alpha * aMul);
      ctx.lineWidth = Math.max(0.75, halo.width * wMul);
      ctx.beginPath();
      ctx.arc(halo.x, halo.y, halo.r, 0, TAU);
      ctx.stroke();
    }
  }

  // Rainbow cores: one soft disc per colour along the flare axis, each
  // with a small white-hot centre.
  for (const c of layout.cores) {
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
    g.addColorStop(0, rgba('#ffffff', 0.9));
    g.addColorStop(0.35, rgba(c.color, 0.75 * glowA));
    g.addColorStop(1, rgba(c.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r * 0.22, 0, TAU);
    ctx.fill();
  }

  // Rings: three layered strokes per ring (soft halo, mid, crisp core line).
  for (const ring of layout.rings) {
    for (const [wMul, aMul] of [[3, 0.18], [1.6, 0.4], [1, 1]]) {
      ctx.strokeStyle = rgba(theme.ring, ring.alpha * aMul);
      ctx.lineWidth = Math.max(0.75, ring.width * wMul);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, TAU);
      ctx.stroke();
    }
  }

  // Bokeh: soft radial-gradient discs, some with a thin ring.
  for (const b of layout.bokeh) {
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    g.addColorStop(0, rgba('#ffffff', b.alpha * 0.8));
    g.addColorStop(0.45, rgba(theme.mid, b.alpha * 0.6));
    g.addColorStop(1, rgba(theme.mid, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
    if (b.ring) {
      ctx.strokeStyle = rgba(theme.ring, b.alpha * 0.9);
      ctx.lineWidth = Math.max(1, b.r * 0.06);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.82, 0, TAU);
      ctx.stroke();
    }
  }

  // Sunburst dust: tiny bright motes around the core.
  for (const d of layout.dust) {
    const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r);
    g.addColorStop(0, rgba('#ffffff', d.alpha));
    g.addColorStop(0.5, rgba(theme.mid, d.alpha * 0.6));
    g.addColorStop(1, rgba(theme.mid, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, TAU);
    ctx.fill();
  }

  // Flare grid: one 4-point star per cell, white or theme-coloured.
  for (const cell of layout.grid ? layout.grid.cells : []) {
    const col = cell.white ? '#ffffff' : theme.mid;
    const g = ctx.createRadialGradient(cell.x, cell.y, 0, cell.x, cell.y, cell.r);
    g.addColorStop(0, rgba('#ffffff', cell.alpha));
    g.addColorStop(0.4, rgba(col, cell.alpha * 0.7));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    starPath(ctx, cell.x, cell.y, cell.r, cell.rot);
    ctx.fill();
  }

  // Sparkles: 4-point stars with a radial-gradient fill.
  for (const s of layout.sparkles) {
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
    g.addColorStop(0, rgba('#ffffff', s.alpha));
    g.addColorStop(0.4, rgba(theme.mid, s.alpha * 0.7));
    g.addColorStop(1, rgba(theme.mid, 0));
    ctx.fillStyle = g;
    starPath(ctx, s.x, s.y, s.r, s.rot);
    ctx.fill();
  }

  // Comet: fading tail triangle + bright head + sparks along the tail.
  if (layout.comet) {
    const cm = layout.comet;
    const px = -Math.sin(cm.angle);
    const py = Math.cos(cm.angle);
    const grad = ctx.createLinearGradient(cm.hx, cm.hy, cm.tx, cm.ty);
    grad.addColorStop(0, rgba(theme.mid, cm.alpha * glowA));
    grad.addColorStop(0.4, rgba(theme.mid, cm.alpha * 0.4 * glowA));
    grad.addColorStop(1, rgba(theme.mid, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cm.hx + px * cm.headR, cm.hy + py * cm.headR);
    ctx.lineTo(cm.hx - px * cm.headR, cm.hy - py * cm.headR);
    ctx.lineTo(cm.tx, cm.ty);
    ctx.closePath();
    ctx.fill();
    const hg = ctx.createRadialGradient(cm.hx, cm.hy, 0, cm.hx, cm.hy, cm.headR * 2.5);
    hg.addColorStop(0, rgba('#ffffff', 1));
    hg.addColorStop(0.3, rgba(theme.core, 0.9 * glowA));
    hg.addColorStop(1, rgba(theme.mid, 0));
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(cm.hx, cm.hy, cm.headR * 2.5, 0, TAU);
    ctx.fill();
    for (const sp of cm.sparks) {
      const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sp.r);
      g.addColorStop(0, rgba('#ffffff', sp.alpha));
      g.addColorStop(0.4, rgba(theme.mid, sp.alpha * 0.7));
      g.addColorStop(1, rgba(theme.mid, 0));
      ctx.fillStyle = g;
      starPath(ctx, sp.x, sp.y, sp.r, 0);
      ctx.fill();
    }
  }

  // Hot core: radial gradient disc + a solid white-hot centre.
  const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 3);
  cg.addColorStop(0, rgba('#ffffff', 1));
  cg.addColorStop(0.25, rgba(theme.core, 0.95 * glowA));
  cg.addColorStop(0.6, rgba(theme.mid, 0.55 * glowA));
  cg.addColorStop(1, rgba(theme.mid, 0));
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 0.35, 0, TAU);
  ctx.fill();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// True-vector SVG export. Built from the SAME layout object as the canvas
// draw, so the SVG is the same art — real <circle>/<polygon>/<path>/
// <ellipse> elements with gradient fills. No <image>, no embedded raster.
// ---------------------------------------------------------------------------
const n2 = (v) => Math.round(v * 100) / 100;

function rayPolygon(ray, cx, cy) {
  const tx = cx + Math.cos(ray.angle) * ray.len;
  const ty = cy + Math.sin(ray.angle) * ray.len;
  const px = -Math.sin(ray.angle);
  const py = Math.cos(ray.angle);
  const hw = ray.halfW;
  return {
    points: `${n2(cx + px * hw)},${n2(cy + py * hw)} ${n2(cx - px * hw)},${n2(cy - py * hw)} ${n2(tx)},${n2(ty)}`,
    tx: n2(tx),
    ty: n2(ty),
  };
}

function sparklePathD(s, r) {
  const inner = r * 0.12;
  let d = '';
  for (let i = 0; i < 8; i++) {
    const a = s.rot + (i / 8) * TAU;
    const rr = i % 2 === 0 ? r : inner;
    const x = n2(s.x + Math.cos(a) * rr);
    const y = n2(s.y + Math.sin(a) * rr);
    d += (i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`);
  }
  return d + ' Z';
}

export function buildFlareSVG(W, H, layout, theme, bg) {
  const { cx, cy, coreR, glowR } = layout;
  const glowA = layout.glow;
  const defs = [];
  const body = [];
  if (bg === 'dark') body.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#040407"/>`);

  // Shared gradients.
  defs.push(`<radialGradient id="lfGlow"><stop offset="0" stop-color="${theme.mid}" stop-opacity="${n2(0.55 * glowA)}"/><stop offset="0.5" stop-color="${theme.edge}" stop-opacity="${n2(0.25 * glowA)}"/><stop offset="1" stop-color="${theme.edge}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="lfCore"><stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset="0.25" stop-color="${theme.core}" stop-opacity="${n2(0.95 * glowA)}"/><stop offset="0.6" stop-color="${theme.mid}" stop-opacity="${n2(0.55 * glowA)}"/><stop offset="1" stop-color="${theme.mid}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="lfBokeh"><stop offset="0" stop-color="#ffffff" stop-opacity="0.8"/><stop offset="0.45" stop-color="${theme.mid}" stop-opacity="0.6"/><stop offset="1" stop-color="${theme.mid}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="lfSpark"><stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset="0.4" stop-color="${theme.mid}" stop-opacity="0.7"/><stop offset="1" stop-color="${theme.mid}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="lfStreak"><stop offset="0" stop-color="${theme.core}" stop-opacity="0.9"/><stop offset="0.35" stop-color="${theme.mid}" stop-opacity="0.6"/><stop offset="1" stop-color="${theme.mid}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="lfHalo"><stop offset="0" stop-color="${theme.ring}" stop-opacity="0.5"/><stop offset="0.6" stop-color="${theme.edge}" stop-opacity="0.25"/><stop offset="1" stop-color="${theme.edge}" stop-opacity="0"/></radialGradient>`);
  defs.push(`<radialGradient id="lfShaft"><stop offset="0" stop-color="${theme.mid}" stop-opacity="0.9"/><stop offset="0.6" stop-color="${theme.mid}" stop-opacity="0.45"/><stop offset="1" stop-color="${theme.mid}" stop-opacity="0"/></radialGradient>`);
  // One radial gradient per rainbow core (each core has its own colour).
  layout.cores.forEach((c, i) => {
    defs.push(`<radialGradient id="lfRainbow${i}"><stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="0.35" stop-color="${c.color}" stop-opacity="0.75"/><stop offset="1" stop-color="${c.color}" stop-opacity="0"/></radialGradient>`);
  });
  // Comet head + tail gradients.
  if (layout.comet) {
    const cm = layout.comet;
    defs.push(`<linearGradient id="lfCometTail" gradientUnits="userSpaceOnUse" x1="${n2(cm.hx)}" y1="${n2(cm.hy)}" x2="${n2(cm.tx)}" y2="${n2(cm.ty)}"><stop offset="0" stop-color="${theme.mid}" stop-opacity="${n2(cm.alpha * glowA)}"/><stop offset="0.4" stop-color="${theme.mid}" stop-opacity="${n2(cm.alpha * 0.4 * glowA)}"/><stop offset="1" stop-color="${theme.mid}" stop-opacity="0"/></linearGradient>`);
    defs.push(`<radialGradient id="lfCometHead"><stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset="0.3" stop-color="${theme.core}" stop-opacity="0.9"/><stop offset="1" stop-color="${theme.mid}" stop-opacity="0"/></radialGradient>`);
  }

  // Ambient glow: three circles, same radii as the canvas layers.
  for (const gr of [glowR, glowR * 0.55, glowR * 0.28]) {
    body.push(`<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(gr)}" fill="url(#lfGlow)"/>`);
  }

  // Rays: two nested triangles per ray (wide faint + narrow bright).
  layout.rays.forEach((ray, i) => {
    const poly = rayPolygon(ray, cx, cy);
    defs.push(`<linearGradient id="lfRay${i}" gradientUnits="userSpaceOnUse" x1="${n2(cx)}" y1="${n2(cy)}" x2="${poly.tx}" y2="${poly.ty}"><stop offset="0" stop-color="${theme.mid}" stop-opacity="${n2(ray.alpha * glowA)}"/><stop offset="0.3" stop-color="${theme.mid}" stop-opacity="${n2(ray.alpha * 0.5 * glowA)}"/><stop offset="1" stop-color="${theme.mid}" stop-opacity="0"/></linearGradient>`);
    const wide = rayPolygon({ ...ray, halfW: ray.halfW * 3 }, cx, cy);
    body.push(`<polygon points="${wide.points}" fill="url(#lfRay${i})" opacity="0.22"/>`);
    body.push(`<polygon points="${poly.points}" fill="url(#lfRay${i})"/>`);
  });

  // God-ray shafts: soft ellipses, rotated about their own centre.
  for (const s of layout.shafts) {
    const scx = n2(s.x);
    const scy = n2(s.y + s.len / 2);
    const deg = n2((s.angle * 180) / Math.PI);
    body.push(`<ellipse cx="${scx}" cy="${scy}" rx="${n2(s.width)}" ry="${n2(s.len / 2)}" fill="url(#lfShaft)" opacity="${n2(s.alpha)}" transform="rotate(${deg} ${scx} ${scy})"/>`);
  }

  // Streak: two ellipses (wide band + bright core line).
  if (layout.streak) {
    const { halfH } = layout.streak;
    body.push(`<ellipse cx="${n2(cx)}" cy="${n2(cy)}" rx="${n2(W / 2)}" ry="${n2(halfH)}" fill="url(#lfStreak)"/>`);
    body.push(`<ellipse cx="${n2(cx)}" cy="${n2(cy)}" rx="${n2((W / 2) * 0.7)}" ry="${n2(halfH * 0.3)}" fill="url(#lfStreak)"/>`);
  }

  // Eclipse halo: glow disc, dark disc, three layered ring strokes.
  if (layout.halo) {
    const halo = layout.halo;
    body.push(`<circle cx="${n2(halo.x)}" cy="${n2(halo.y)}" r="${n2(halo.r * 1.8)}" fill="url(#lfHalo)" opacity="${n2(halo.alpha)}"/>`);
    body.push(`<circle cx="${n2(halo.x)}" cy="${n2(halo.y)}" r="${n2(halo.r * 0.96)}" fill="#05050a" fill-opacity="0.85"/>`);
    for (const [wMul, aMul] of [[3, 0.18], [1.6, 0.4], [1, 1]]) {
      body.push(`<circle cx="${n2(halo.x)}" cy="${n2(halo.y)}" r="${n2(halo.r)}" fill="none" stroke="${theme.ring}" stroke-opacity="${n2(halo.alpha * aMul)}" stroke-width="${n2(Math.max(0.75, halo.width * wMul))}"/>`);
    }
  }

  // Rainbow cores: one soft disc per colour + white-hot centre.
  layout.cores.forEach((c, i) => {
    body.push(`<circle cx="${n2(c.x)}" cy="${n2(c.y)}" r="${n2(c.r)}" fill="url(#lfRainbow${i})" opacity="${n2(c.alpha)}"/>`);
    body.push(`<circle cx="${n2(c.x)}" cy="${n2(c.y)}" r="${n2(c.r * 0.22)}" fill="#ffffff" fill-opacity="0.9"/>`);
  });

  // Rings: three layered strokes per ring.
  for (const ring of layout.rings) {
    for (const [wMul, aMul] of [[3, 0.18], [1.6, 0.4], [1, 1]]) {
      body.push(`<circle cx="${n2(ring.x)}" cy="${n2(ring.y)}" r="${n2(ring.r)}" fill="none" stroke="${theme.ring}" stroke-opacity="${n2(ring.alpha * aMul)}" stroke-width="${n2(Math.max(0.75, ring.width * wMul))}"/>`);
    }
  }

  // Bokeh: gradient discs, some with a thin ring.
  for (const b of layout.bokeh) {
    body.push(`<circle cx="${n2(b.x)}" cy="${n2(b.y)}" r="${n2(b.r)}" fill="url(#lfBokeh)" opacity="${n2(b.alpha)}"/>`);
    if (b.ring) {
      body.push(`<circle cx="${n2(b.x)}" cy="${n2(b.y)}" r="${n2(b.r * 0.82)}" fill="none" stroke="${theme.ring}" stroke-opacity="${n2(b.alpha * 0.9)}" stroke-width="${n2(Math.max(1, b.r * 0.06))}"/>`);
    }
  }

  // Sunburst dust: tiny bright discs.
  for (const d of layout.dust) {
    body.push(`<circle cx="${n2(d.x)}" cy="${n2(d.y)}" r="${n2(d.r)}" fill="url(#lfBokeh)" opacity="${n2(d.alpha)}"/>`);
  }

  // Flare grid: one 4-point star path per cell.
  for (const cell of layout.grid ? layout.grid.cells : []) {
    body.push(`<path d="${sparklePathD(cell, cell.r)}" fill="url(#lfSpark)" opacity="${n2(cell.alpha)}"/>`);
  }

  // Sparkles: 4-point star paths.
  for (const s of layout.sparkles) {
    body.push(`<path d="${sparklePathD(s, s.r)}" fill="url(#lfSpark)" opacity="${n2(s.alpha)}"/>`);
  }

  // Comet: tail triangle + bright head + sparks.
  if (layout.comet) {
    const cm = layout.comet;
    const px = -Math.sin(cm.angle);
    const py = Math.cos(cm.angle);
    const tailPoints = `${n2(cm.hx + px * cm.headR)},${n2(cm.hy + py * cm.headR)} ${n2(cm.hx - px * cm.headR)},${n2(cm.hy - py * cm.headR)} ${n2(cm.tx)},${n2(cm.ty)}`;
    body.push(`<polygon points="${tailPoints}" fill="url(#lfCometTail)"/>`);
    body.push(`<circle cx="${n2(cm.hx)}" cy="${n2(cm.hy)}" r="${n2(cm.headR * 2.5)}" fill="url(#lfCometHead)"/>`);
    for (const sp of cm.sparks) {
      body.push(`<path d="${sparklePathD({ x: sp.x, y: sp.y, rot: 0 }, sp.r)}" fill="url(#lfSpark)" opacity="${n2(sp.alpha)}"/>`);
    }
  }

  // Hot core: gradient disc + white-hot centre.
  body.push(`<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(coreR * 3)}" fill="url(#lfCore)"/>`);
  body.push(`<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(coreR * 0.35)}" fill="#ffffff" fill-opacity="0.95"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`;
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

  // Type: an explicit type override wins; 'random' samples all types;
  // 'preset' (default) lets the preset's type pool decide; Random Mix
  // samples all types.
  let type;
  if (opts.type && opts.type !== 'preset' && opts.type !== 'random' && FLARE_TYPES.some((t) => t.id === opts.type)) {
    type = opts.type;
  } else if (opts.type === 'random') {
    type = rng.pick(FLARE_TYPES.map((t) => t.id));
  } else if (preset.types) {
    type = rng.pick(preset.types);
  } else {
    type = rng.pick(FLARE_TYPES.map((t) => t.id));
  }

  // Theme: custom colours win; then an explicit theme; then the preset
  // pool; Random Mix samples all themes.
  let themeId = 'gold';
  let theme = null;
  let custom = false;
  if (opts.customTheme) {
    custom = true;
    themeId = 'custom';
    theme = { label: 'Custom', core: opts.customTheme.core, mid: opts.customTheme.mid, edge: opts.customTheme.edge, ring: opts.customTheme.mid };
  } else if (opts.themeId && opts.themeId !== 'preset' && FLARE_THEMES[opts.themeId]) {
    themeId = opts.themeId;
    theme = FLARE_THEMES[themeId];
  } else if (preset.themes) {
    themeId = rng.pick(preset.themes);
    theme = FLARE_THEMES[themeId];
  } else {
    themeId = rng.pick(Object.keys(FLARE_THEMES));
    theme = FLARE_THEMES[themeId];
  }

  const background = opts.background === 'dark' ? 'dark' : 'transparent';
  const layout = quantiseLayout(buildFlareLayout(width, height, type, themeId, {
    rays: opts.rays,
    rayLen: opts.rayLen,
    glow: opts.glow,
    core: opts.core,
    rings: opts.rings,
    bokeh: opts.bokeh,
  }, rng));
  return {
    seed: seed >>> 0,
    variant,
    preset: presetId,
    type,
    themeId,
    theme,
    custom,
    background,
    width,
    height,
    layout,
  };
}

// The signature is the plan's CONTENT (preset, type, theme, background,
// variant, layout) — never the seed. Two plans with the same signature
// render the same image; different signatures render different images.
export function planSignature(plan) {
  return JSON.stringify([
    plan.preset,
    plan.type,
    plan.themeId,
    plan.theme,
    plan.background,
    plan.variant,
    plan.layout,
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

// --- Single-select preset + bundle ----------------------------------------
// The preset cards are SINGLE-select: clicking a card REPLACES the
// selection. The selection is never empty — clicking the already-selected
// card keeps it, so Generate always has a preset to work from.
export function togglePreset(current, name) {
  if (typeof name === 'string' && PRESET_NAMES.includes(name)) return name;
  return typeof current === 'string' && PRESET_NAMES.includes(current) ? current : 'Random Mix';
}

// Bundle count: "Exact number of designs", default 4, min 1, max 12.
export function clampBundleCount(value, dflt = 4) {
  return clampInt(value, 1, 12, dflt);
}

export function slugifyPreset(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'preset';
}

// N variations of ONE preset (the selected style), all checked against the
// SAME used set, so no bundle image repeats another bundle image or any
// earlier single generation. Returns [{ preset, plan, signature, attempts }].
// `count` is the exact number to roll (0..12); the caller clamps the UI
// count with clampBundleCount and rolls variation #1 itself for the main
// canvas, so this rolls the remaining count - 1.
export function rollBundlePlans(used, count, opts = {}, seedFn = randomSeed) {
  const n = Math.max(0, Math.min(12, Math.round(Number(count) || 0)));
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = createUniquePlan(used, opts, seedFn);
    out.push({ preset: opts.preset || 'Random Mix', plan: r.plan, signature: r.signature, attempts: r.attempts });
  }
  return out;
}

// Per-image file names for a bundle image: one PNG + one JPG + one SVG,
// each file name carrying its preset name + 2-digit index. The per-image
// Download button saves ONE of the three — the one matching the tool's
// current selected Output format (no ZIP — the old three-file set belonged
// to the removed ZIP and is not preserved).
export function bundleFileNames(entries, base) {
  const out = [];
  entries.forEach((entry, i) => {
    const stem = `${base}_${slugifyPreset(entry.preset)}_${String(i + 1).padStart(2, '0')}`;
    out.push({ name: `${stem}.png`, format: 'png', preset: entry.preset });
    out.push({ name: `${stem}.jpg`, format: 'jpg', preset: entry.preset });
    out.push({ name: `${stem}.svg`, format: 'svg', preset: entry.preset });
  });
  return out;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function LightFlare() {
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState(DEFAULT_W);
  const [height, setHeight] = useState(DEFAULT_H);
  const [flareType, setFlareType] = useState('preset');
  const [themeId, setThemeId] = useState('preset');
  const [background, setBackground] = useState('transparent');
  const [rays, setRays] = useState(24);
  const [rayLen, setRayLen] = useState(85);
  const [glow, setGlow] = useState(80);
  const [coreSize, setCoreSize] = useState(5);
  const [rings, setRings] = useState(3);
  const [bokeh, setBokeh] = useState(12);
  const [useCustom, setUseCustom] = useState(false);
  const [colorCore, setColorCore] = useState('#fff8e0');
  const [colorMid, setColorMid] = useState('#ffcf4d');
  const [colorEdge, setColorEdge] = useState('#ff9500');
  const [preset, setPreset] = useState('Random Mix');
  const [mode, setMode] = useState('single');
  const [bundleCount, setBundleCount] = useState(4);
  const [bundle, setBundle] = useState([]);
  const [downloadingIdx, setDownloadingIdx] = useState(null);
  const [bundleStatus, setBundleStatus] = useState('');

  const usedSignaturesRef = useRef(new Set());
  const planRef = useRef(null);

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const drawFlare = useCallback((canvas) => {
    if (!canvas) return;
    const [W, H] = resolveRatioSize(ratio, width, height);
    const opts = {
      width: W,
      height: H,
      preset,
      type: flareType,
      themeId,
      background,
      rays: Number(rays),
      rayLen: Number(rayLen) / 100,
      glow: Number(glow) / 100,
      core: Number(coreSize) / 100,
      rings: Number(rings),
      bokeh: Number(bokeh),
      customTheme: useCustom ? { core: colorCore, mid: colorMid, edge: colorEdge } : null,
    };
    const { plan } = createUniquePlan(usedSignaturesRef.current, opts);
    planRef.current = plan;

    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawFlareLayout(ctx, W, H, plan.layout, plan.theme, plan.background);

    // BUNDLE mode: the main canvas shows variation #1; the remaining
    // N - 1 variations are rolled through the SAME session used-set, so
    // no bundle image repeats another bundle image or any earlier single
    // generation. The gallery below shows all N variations.
    if (mode === 'bundle') {
      const total = clampBundleCount(bundleCount);
      const extras = rollBundlePlans(usedSignaturesRef.current, total - 1, opts);
      const all = [{ preset, plan, signature: planSignature(plan), attempts: 1 }, ...extras];
      const thumbs = all.map(({ preset: p, plan: pl }) => {
        const full = document.createElement('canvas');
        full.width = W;
        full.height = H;
        const fctx = full.getContext('2d');
        if (fctx) drawFlareLayout(fctx, W, H, pl.layout, pl.theme, pl.background);
        const thumb = document.createElement('canvas');
        thumb.width = 240;
        thumb.height = 160;
        const tctx = thumb.getContext('2d');
        if (tctx) tctx.drawImage(full, 0, 0, 240, 160);
        return { preset: p, plan: pl, width: W, height: H, thumb: thumb.toDataURL('image/png') };
      });
      setBundle(thumbs);
      setBundleStatus(`✓ Bundle ready — ${thumbs.length} unique images`);
    }
  }, [ratio, width, height, preset, flareType, themeId, background, rays, rayLen, glow, coreSize, rings, bokeh, useCustom, colorCore, colorMid, colorEdge, mode, bundleCount]);

  // SVG export replays the CURRENT plan (same image as the canvas), not a
  // fresh random one.
  const buildSvg = useCallback(() => {
    const plan = planRef.current;
    if (!plan) return null;
    return { svg: buildFlareSVG(plan.width, plan.height, plan.layout, plan.theme, plan.background) };
  }, []);

  const g = useStockGenerator({
    fileBase: () => `light_flare_${Date.now()}`,
    format: 'png',
    buildSvg,
    draw: drawFlare,
  });

  // Download ONE gallery image as ONE file, in the tool's current
  // selected Output format — the same as the ActionBar single download
  // (PNG/JPG from a raster replay, SVG as the true vector from the
  // stored plan). One click, one file.
  const downloadGalleryImage = useCallback(async (index) => {
    const entry = bundle[index];
    if (!entry || downloadingIdx !== null) return;
    setDownloadingIdx(index);
    setBundleStatus('Saving image…');
    try {
      const W = entry.width;
      const H = entry.height;
      const format = g.format === 'svg' ? 'svg' : (g.format === 'jpg' ? 'jpg' : 'png');
      const files = bundleFileNames(bundle, 'light_flare');
      const file = files[index * 3 + (format === 'png' ? 0 : format === 'jpg' ? 1 : 2)];
      if (format === 'svg') {
        const svg = buildFlareSVG(W, H, entry.plan.layout, entry.plan.theme, entry.plan.background);
        downloadText(svg, file.name, 'image/svg+xml;charset=utf-8');
      } else {
        const full = document.createElement('canvas');
        full.width = W;
        full.height = H;
        const fctx = full.getContext('2d');
        if (!fctx) throw new Error('no canvas context');
        drawFlareLayout(fctx, W, H, entry.plan.layout, entry.plan.theme, entry.plan.background);
        const blob = await new Promise((resolve) => { full.toBlob(resolve, format === 'jpg' ? 'image/jpeg' : 'image/png', 0.92); });
        if (!blob) throw new Error('raster build failed');
        downloadBlob(blob, file.name);
      }
      setBundleStatus(`✓ Saved ${entry.preset} #${index + 1} (${format.toUpperCase()})`);
    } catch {
      setBundleStatus('Download failed — try again');
    } finally {
      setDownloadingIdx(null);
    }
  }, [bundle, downloadingIdx, g.format]);

  return (
    <ToolPanel
      engine={g}
      icon={Sun}
      title="Light Flare Generator"
      subtitle="Lens flares, starbursts, sparkles and bokeh — transparent PNG or true vector SVG"
      accent="from-amber-400 to-orange-600"
    >
      <Section icon={Layers} title="Presets — pick one">
        <div className="grid grid-cols-3 gap-2">
          {PRESET_NAMES.map((name, i) => {
            const selected = preset === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setPreset((prev) => togglePreset(prev, name))}
                aria-pressed={selected}
                title={name}
                className={`overflow-hidden rounded-md border text-left transition ${selected ? 'border-violet-400 ring-2 ring-violet-400/60' : 'border-white/10 hover:border-white/30'}`}
              >
                <PresetThumb preset={name} />
                <span className="block px-1.5 py-1 text-[10px] leading-tight">
                  <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                  {' · '}
                  {name}
                  {selected ? ' ✓' : ''}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-[10px] text-gray-500 dark:text-gray-400">
          {preset} — one style at a time; clicking a card switches the style.
        </p>
      </Section>

      <Section icon={Layers} title="Mode">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800">
          {['single', 'bundle'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); if (m === 'single') { setBundle([]); setBundleStatus(''); } }}
              aria-pressed={mode === m}
              className={`px-2 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors ${mode === m ? 'bg-white dark:bg-gray-700 text-amber-500 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
            >
              {m}
            </button>
          ))}
        </div>
        {mode === 'bundle' && (
          <NumberField label="Exact number of designs" value={bundleCount} onChange={(v) => setBundleCount(clampBundleCount(v))} min={1} max={12} />
        )}
        <p className="text-[10px] text-gray-500 dark:text-gray-400">
          {mode === 'single'
            ? 'Single — Generate makes one image of the selected style.'
            : 'Bundle — Generate makes N unique variations of the selected style.'}
        </p>
      </Section>

      <Section icon={Ruler} title="Canvas Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={Sun} title="Flare">
        <SelectField label="Flare type" value={flareType} onChange={setFlareType} options={['preset', 'random', 'starburst', 'lens', 'sparkle', 'streak', 'bokeh', 'sunburst', 'eclipse', 'comet', 'rainbow', 'flaregrid', 'godrays']} />
        <SelectField label="Colour theme" value={themeId} onChange={setThemeId} options={['preset', 'gold', 'blue', 'purple', 'white', 'warm', 'cool', 'red', 'green', 'pink', 'orange', 'cyan', 'magenta']} />
        <SelectField label="Background" value={background} onChange={setBackground} options={['transparent', 'dark']} />
        <RangeField label="Rays" value={rays} onChange={setRays} min={8} max={48} step={1} />
        <RangeField label="Ray length %" value={rayLen} onChange={setRayLen} min={30} max={100} step={1} />
        <RangeField label="Core size %" value={coreSize} onChange={setCoreSize} min={2} max={12} step={1} />
        <RangeField label="Glow %" value={glow} onChange={setGlow} min={10} max={100} step={1} />
        <RangeField label="Rings" value={rings} onChange={setRings} min={0} max={6} step={1} />
        <RangeField label="Bokeh dots" value={bokeh} onChange={setBokeh} min={0} max={40} step={1} />
      </Section>

      <Section icon={Palette} title="Custom Colours">
        <Toggle checked={useCustom} onChange={setUseCustom} label="Use custom colours" />
        <ColorField label="Core" value={colorCore} onChange={setColorCore} disabled={!useCustom} />
        <ColorField label="Mid glow" value={colorMid} onChange={setColorMid} disabled={!useCustom} />
        <ColorField label="Outer edge" value={colorEdge} onChange={setColorEdge} disabled={!useCustom} />
      </Section>

      {bundle.length > 0 && (
        <Section icon={Package} title={`Bundle — ${bundle.length} designs`}>
          <div className="grid grid-cols-3 gap-2">
            {bundle.map((entry, i) => (
              <span key={`${entry.preset}-${i}`} className="overflow-hidden rounded-md border border-gray-200 dark:border-gray-700">
                <img src={entry.thumb} alt={`${entry.preset} ${i + 1}`} className="h-auto w-full bg-[#0b0b14]" />
                <span className="block px-1.5 py-1 text-[10px] leading-tight text-gray-600 dark:text-gray-300">{entry.preset} · {String(i + 1).padStart(2, '0')}</span>
                <button
                  type="button"
                  onClick={() => downloadGalleryImage(i)}
                  disabled={downloadingIdx !== null}
                  className="m-1 w-[calc(100%-8px)] rounded-md bg-gradient-to-r from-sky-500 to-blue-600 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {downloadingIdx === i ? 'Saving…' : 'Download'}
                </button>
              </span>
            ))}
          </div>
          {bundleStatus && <p className="text-[10px] text-gray-500 dark:text-gray-400 tabular-nums">{bundleStatus}</p>}
        </Section>
      )}

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['png', 'jpg', 'svg', 'eps']} />
      </Section>
    </ToolPanel>
  );
}

// --- Visual preset card ------------------------------------------------------
// One thumbnail per preset: a live mini render of the preset through the
// tool's own draw path (rollThumbPlan — fixed seed, 240x160), cached in
// the canvas itself (renders once per preset, never on re-render).
// Defined below the component so the pure helpers above stay JSX-free.
// The dark wrapper matters: flares are bright art on a transparent
// background, so the thumbnail needs a dark backdrop to be visible.
const PresetThumb = memo(function PresetThumb({ preset }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const plan = rollThumbPlan(preset);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawFlareLayout(ctx, 240, 160, plan.layout, plan.theme, plan.background);
  }, [preset]);
  return (
    <span className="block bg-[#0b0b14]">
      <canvas ref={canvasRef} width={240} height={160} className="h-auto w-full rounded-sm" aria-hidden="true" />
    </span>
  );
});
