/* Neon Background Generator — reference-driven rebuild (2026-11-27).
 *
 * Reference: ~90 user-supplied "Neon Background vector" images
 * (~/workspace/user/media_library/image/imgi_*.jpg): glowing neon tubes and
 * lines, perspective + flat grids, rectangular/circular frames, flowing
 * waves, geometric line-art shapes, deep dark backgrounds, strong glow /
 * bloom, pink / cyan / blue / purple / green palettes. All art here is
 * procedural (canvas strokes + gradients) — no copied raster, no watermark.
 *
 * HARD RULE (user, applies to every tool from this one on):
 * "ek image duibar gen korbe na, per genaret e new image make korbe" —
 * NEVER generate the same image twice; EVERY Generate produces a NEW
 * unique image. How it is enforced here:
 *   - Every generation rolls a crypto-random seed (randomSeed).
 *   - rollPlan(seed) deterministically samples a full composition (palette,
 *     layers + their params, variant, bokeh, frame) from that seed.
 *   - planSignature(plan) is a stable string of the composition's content
 *     (NOT the seed) — two plans with the same signature would render the
 *     same image.
 *   - createUniquePlan keeps a session-level Set of used signatures and
 *     re-rolls with a fresh seed until the signature is new (with a
 *     variant-bump fallback so it can never return a repeat).
 *   - The canvas draw and the SVG replay render the SAME stored plan
 *     (replayRef), so the exported SVG matches the JPG on screen.
 * Seeded determinism is kept: rollPlan(same seed, same opts) always gives
 * the same plan, so a look can be reproduced from its seed.
 */

import React, { useRef, useState, useCallback, useEffect, memo } from 'react';
import { Wand2, Ruler, Image as ImageIcon, Palette, Sparkles, Layers } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, SelectField, NumberField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, hexToRgb, RATIO_SIZES, resolveRatioSize, downloadBlob, DEFAULT_W, DEFAULT_H } from './utils';
import { drawToFormats } from './vectorRecorder.js';

// --- Seeded RNG (mulberry32) ------------------------------------------------
// All randomness in this tool flows through a seeded RNG, never through an
// unseeded source.
// That is what makes a plan reproducible from its seed — and what lets the
// no-repeat rule be enforced on the plan's content instead of on luck.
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
  const t = (Date.now() % 4294967296) >>> 0;
  const p = typeof performance !== 'undefined' ? Math.floor(performance.now() * 1000) >>> 0 : 0;
  return ((Math.imul(t ^ 0x9e3779b9, 2654435761) ^ p) >>> 0) || 1;
}

// Quantise a sampled value so plan signatures are stable strings.
const q = (v) => Math.round(v * 1000) / 1000;

// --- Palettes (reference-tuned: pink / cyan / blue / purple / green) --------
export const PALETTES = [
  { bg: '#050010', c1: '#ff00aa', c2: '#00e5ff', c3: '#ff0099', frame: '#aa44ff' },
  { bg: '#0a0018', c1: '#cc00ff', c2: '#0088ff', c3: '#ff0099', frame: '#aa44ff' },
  { bg: '#000a00', c1: '#00ff44', c2: '#00ddbb', c3: '#88ff00', frame: '#22ff88' },
  { bg: '#100000', c1: '#ff3300', c2: '#ff8800', c3: '#ffcc00', frame: '#ff5500' },
  { bg: '#000510', c1: '#00ccff', c2: '#0044ff', c3: '#8800ff', frame: '#0099ff' },
  { bg: '#0a0005', c1: '#ff0066', c2: '#ff44aa', c3: '#cc0088', frame: '#ff22aa' },
  { bg: '#000808', c1: '#00ffdd', c2: '#00aaff', c3: '#44ff99', frame: '#00eebb' },
  { bg: '#080400', c1: '#ffaa00', c2: '#ff6600', c3: '#ffee00', frame: '#ffcc00' },
  { bg: '#040010', c1: '#6600ff', c2: '#cc00ff', c3: '#0044ff', frame: '#8800ff' },
  { bg: '#001008', c1: '#00ff88', c2: '#00ffee', c3: '#88ff44', frame: '#44ffaa' },
  { bg: '#100004', c1: '#ff4400', c2: '#ff0044', c3: '#ffaa00', frame: '#ff6600' },
  { bg: '#000010', c1: '#4400ff', c2: '#0088ff', c3: '#00ffcc', frame: '#2244ff' },
  { bg: '#080010', c1: '#ff00ff', c2: '#aa00ff', c3: '#ff0088', frame: '#dd00ff' },
  { bg: '#001000', c1: '#66ff00', c2: '#00ff66', c3: '#00ffcc', frame: '#88ff22' },
  { bg: '#0a0002', c1: '#ff0022', c2: '#ff5500', c3: '#ffcc00', frame: '#ff3300' },
  { bg: '#000208', c1: '#00aaff', c2: '#0055ff', c3: '#00ffaa', frame: '#0088ff' },
  { bg: '#050008', c1: '#cc44ff', c2: '#ff44bb', c3: '#8844ff', frame: '#ff00cc' },
  { bg: '#000a06', c1: '#00ff99', c2: '#22ffdd', c3: '#aaff22', frame: '#00ffbb' },
  { bg: '#0d0014', c1: '#ff2fb3', c2: '#7b2fff', c3: '#00d4ff', frame: '#ff2fb3' },
  { bg: '#020a08', c1: '#00ffb2', c2: '#00c2ff', c3: '#b6ff00', frame: '#00ffb2' },
];

// --- Patterns (16 reference looks) ------------------------------------------
export const PATTERNS = [
  'tubeCluster', 'chevronTunnel', 'diagonalRain', 'waveTubes',
  'nestedShapes', 'dotBurst', 'contourFrame', 'smokeFrame',
  'laserLattice', 'lightBars', 'perspectiveGrid', 'energyRings',
  'halftoneWave', 'laserFan', 'zigzagTube', 'retroSun',
];

// One-click reference looks. `palettes` restricts the palette pool (null =
// any palette); `patterns` is the exact layer stack for that look. Every
// generation still samples fresh params + a fresh seed, so even a fixed
// preset never repeats an image.
export const PRESETS = {
  'Random Mix': { patterns: null, palettes: null },
  'Synthwave Grid': { patterns: ['perspectiveGrid', 'retroSun'], palettes: [0, 1, 18, 5] },
  'Neon Tunnel': { patterns: ['chevronTunnel'], palettes: [1, 8, 11, 18] },
  'Tube Waves': { patterns: ['waveTubes', 'contourFrame'], palettes: null },
  'Glow Frame': { patterns: ['smokeFrame'], palettes: [0, 4, 5, 11] },
  'Laser Rain': { patterns: ['diagonalRain', 'laserLattice'], palettes: [0, 4, 11] },
  'Energy Rings': { patterns: ['energyRings'], palettes: [6, 4, 2, 19] },
  'Halftone Wave': { patterns: ['halftoneWave'], palettes: [2, 13, 6] },
  'Laser Fan': { patterns: ['laserFan'], palettes: [0, 4, 3] },
};
export const PRESET_NAMES = Object.keys(PRESETS);

function pickDistinct(rng, arr, n) {
  const pool = arr.slice();
  const out = [];
  while (out.length < n && pool.length > 0) {
    out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  }
  return out;
}

// --- Plan sampling (deterministic from a seed) ------------------------------
// Every param is a unit fraction (0..1) or a small integer, quantised to 3
// decimals — plans are resolution-independent, so the same plan renders at
// any canvas size and its signature is stable.
export function sampleParams(name, rng) {
  switch (name) {
    case 'tubeCluster':
      return { corner: rng.int(0, 3), tubes: rng.int(3, 7), spread: q(rng.range(0.15, 0.45)), segs: rng.int(3, 5), circles: rng.int(1, 3) };
    case 'chevronTunnel':
      return { cx: q(rng.range(0.3, 0.7)), cy: q(rng.range(0.3, 0.7)), chevrons: rng.int(6, 14), w: q(rng.range(0.25, 0.45)), h: q(rng.range(0.2, 0.4)), mirror: rng.chance(0.5) ? 1 : 0 };
    case 'diagonalRain':
      return { count: rng.int(40, 110), angle: q(rng.range(-1.2, -0.4)), lenMin: q(rng.range(0.03, 0.1)), lenMax: q(rng.range(0.12, 0.35)) };
    case 'waveTubes':
      return { waves: rng.int(3, 7), amp: q(rng.range(0.05, 0.22)), freq: q(rng.range(0.5, 1.6)), bands: rng.int(1, 4) };
    case 'nestedShapes':
      return { shape: rng.pick(['triangle', 'diamond', 'square', 'circle']), count: rng.int(3, 7), cx: q(rng.range(0.3, 0.7)), cy: q(rng.range(0.3, 0.7)), rot: q(rng.range(0, 1.57)) };
    case 'dotBurst':
      return { cx: q(rng.range(0.2, 0.8)), cy: q(rng.range(0.2, 0.8)), cols: rng.int(12, 28), rows: rng.int(8, 18), rays: rng.int(12, 40) };
    case 'contourFrame':
      return { rings: rng.int(8, 18), wobble: q(rng.range(0.02, 0.09)), cx: q(rng.range(0.35, 0.65)), cy: q(rng.range(0.35, 0.65)) };
    case 'smokeFrame':
      return { margin: q(rng.range(0.04, 0.12)), marginY: q(rng.range(0.08, 0.18)), radius: q(rng.range(0, 18)), smoke: rng.int(3, 6), reflect: rng.chance(0.6) ? 1 : 0 };
    case 'laserLattice':
      return { angle: q(rng.range(0.5, 1.1)), spacing: q(rng.range(0.05, 0.14)), floor: q(rng.range(0.12, 0.22)) };
    case 'lightBars':
      return { bars: rng.int(24, 64), vertical: rng.chance(0.8) ? 1 : 0, wash: q(rng.range(0.2, 0.6)) };
    case 'perspectiveGrid':
      return { horizon: q(rng.range(0.32, 0.55)), cx: q(rng.range(0.35, 0.65)), rows: rng.int(6, 12), cols: rng.int(6, 12), stars: rng.int(20, 80) };
    case 'energyRings':
      return { cx: q(rng.range(0.25, 0.75)), cy: q(rng.range(0.25, 0.75)), rings: rng.int(3, 6), beams: rng.int(2, 5), dashed: rng.chance(0.5) ? 1 : 0 };
    case 'halftoneWave':
      return { cols: rng.int(24, 48), rows: rng.int(12, 24), amp: q(rng.range(0.1, 0.35)), tilt: q(rng.range(-0.25, 0.25)) };
    case 'laserFan':
      return { cx: q(rng.range(0.3, 0.7)), rays: rng.int(7, 15), spread: q(rng.range(0.9, 1.5)), glow: q(rng.range(0.1, 0.3)) };
    case 'zigzagTube':
      return { points: rng.int(5, 9), amp: q(rng.range(0.1, 0.35)), y: q(rng.range(0.3, 0.7)), echo: rng.chance(0.6) ? 1 : 0 };
    case 'retroSun':
      return { cx: q(rng.range(0.3, 0.7)), cy: q(rng.range(0.2, 0.45)), r: q(rng.range(0.12, 0.28)), stripes: rng.int(4, 8), grid: rng.chance(0.7) ? 1 : 0 };
    default:
      return {};
  }
}

// A plan is the complete, deterministic recipe for one image. Same seed +
// same opts => byte-identical plan (deepEqual), so any look can be
// reproduced from its seed.
export function rollPlan(seed, opts = {}) {
  const rng = createRng(seed);
  const presetId = opts.preset && PRESETS[opts.preset] ? opts.preset : 'Random Mix';
  const preset = PRESETS[presetId];
  const custom = opts.customPalette || null;
  let paletteIndex = -1;
  let palette = custom;
  if (!custom) {
    const pool = preset.palettes || PALETTES.map((_, i) => i);
    paletteIndex = pool[rng.int(0, pool.length - 1)];
    palette = PALETTES[paletteIndex];
  }
  const layerNames = preset.patterns
    ? preset.patterns.slice()
    : pickDistinct(rng, PATTERNS, rng.int(2, 4));
  const layers = layerNames.map((name) => ({
    name,
    alpha: q(rng.range(0.65, 1)),
    params: sampleParams(name, rng),
  }));
  // variant: a small global rotation + offset applied at render time. It is
  // part of the signature, so two otherwise-identical compositions with
  // different variants are different images — and it gives the re-roll
  // fallback a guaranteed way to mint a fresh signature.
  const variant = rng.int(0, 999);
  const bokeh = { count: rng.int(20, 70) };
  const hasFrameLayer = layerNames.includes('smokeFrame') || layerNames.includes('contourFrame');
  const frame = (!hasFrameLayer && rng.chance(0.5))
    ? { margin: q(rng.range(0.04, 0.12)), marginY: q(rng.range(0.08, 0.18)), radius: q(rng.range(0, 18)), color: rng.int(0, 2) }
    : null;
  return {
    seed: seed >>> 0,
    preset: presetId,
    paletteIndex,
    palette,
    custom: !!custom,
    layers,
    variant,
    bokeh,
    frame,
  };
}

// The signature is the plan's CONTENT (palette, layers + params, variant,
// bokeh, frame) — never the seed. Two plans with the same signature render
// the same image; different signatures render different images.
export function planSignature(plan) {
  const palKey = plan.custom
    ? [plan.palette.bg, plan.palette.c1, plan.palette.c2, plan.palette.c3, plan.palette.frame]
    : plan.paletteIndex;
  return JSON.stringify([
    plan.preset,
    palKey,
    plan.layers.map((l) => [l.name, l.alpha, l.params]),
    plan.variant,
    plan.bokeh.count,
    plan.frame,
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
  // walk the variant dial on one plan until its signature is new. The
  // variant changes the render, so the result is a genuinely different image.
  let plan = rollPlan(seedFn(), opts);
  for (let v = 0; v < 10000; v++) {
    plan = { ...plan, variant: v };
    const sig = planSignature(plan);
    if (!used.has(sig)) {
      used.add(sig);
      return { plan, signature: sig, attempts: 201 + v, rerolled: true };
    }
  }
  // Last resort (only if all 10,000 variants were somehow used): fresh seed.
  plan = rollPlan(seedFn(), opts);
  const sig = planSignature(plan);
  used.add(sig);
  return { plan, signature: sig, attempts: 10201, rerolled: true };
}

// --- Rendering (deterministic given a plan) ----------------------------------
// Every draw fn takes (ctx, W, H, pal, params, rng) and draws only from those
// inputs, so renderPlan is a pure function of the plan — the same plan always
// renders the same pixels, on canvas and in the SVG replay alike.

function lerpColor(a, b, t) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return `rgb(${Math.round(ra.r + (rb.r - ra.r) * t)},${Math.round(ra.g + (rb.g - ra.g) * t)},${Math.round(ra.b + (rb.b - ra.b) * t)})`;
}

// The reference neon-tube look: wide coloured halo + mid pass + bright white
// core. drawPath must rebuild the path on every call (it is invoked 3×).
function neonStroke(ctx, drawPath, color, width, glow) {
  const rgb = hexToRgb(color);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowBlur = glow;
  ctx.shadowColor = color;
  ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.55)`;
  ctx.lineWidth = width;
  drawPath();
  ctx.stroke();
  ctx.shadowBlur = glow * 0.35;
  ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.85)`;
  ctx.lineWidth = Math.max(0.8, width * 0.55);
  drawPath();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(0.7, width * 0.28);
  drawPath();
  ctx.stroke();
  ctx.restore();
}

function strokeLine(ctx, x0, y0, x1, y1, color, width, glow, alpha) {
  const rgb = hexToRgb(color);
  ctx.save();
  ctx.shadowBlur = glow;
  ctx.shadowColor = color;
  ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

function drawBokeh(ctx, W, H, pal, count, rng) {
  const colors = [pal.c1, pal.c2, pal.c3, pal.frame, '#ffffff'];
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, W);
    const y = rng.range(0, H);
    const r = rng.range(2, W * 0.025);
    const color = rng.pick(colors);
    const rgb = hexToRgb(color);
    const alpha = rng.range(0.05, 0.5);
    ctx.save();
    ctx.shadowBlur = rng.range(10, 40);
    ctx.shadowColor = color;
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.5, `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha * 0.7})`);
    g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlanFrame(ctx, W, H, pal, f) {
  const margin = f.margin * W;
  const mY = f.marginY * H;
  const x = margin;
  const y = mY;
  const fw = W - margin * 2;
  const fh = H - mY * 2;
  const color = [pal.frame, pal.c1, pal.c2][f.color % 3];
  const rgb = hexToRgb(color);
  const passes = [
    { blur: 40, alpha: 0.5, w: 8 },
    { blur: 20, alpha: 0.8, w: 3 },
    { blur: 6, alpha: 1, w: 1.5 },
  ];
  for (const pass of passes) {
    ctx.save();
    ctx.shadowBlur = pass.blur;
    ctx.shadowColor = color;
    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${pass.alpha})`;
    ctx.lineWidth = pass.w;
    ctx.beginPath();
    ctx.roundRect(x, y, fw, fh, f.radius);
    ctx.stroke();
    ctx.restore();
  }
}

// Corner cluster of rounded polyline tubes + small ring circles
// (reference: imgi_16 — purple/pink tubes tucked into opposite corners).
function drawTubeCluster(ctx, W, H, pal, p, rng) {
  const colors = [pal.c1, pal.c2, pal.c3, pal.frame];
  const corners = [
    { x: 0, y: 0, sx: 1, sy: 1 },
    { x: W, y: 0, sx: -1, sy: 1 },
    { x: 0, y: H, sx: 1, sy: -1 },
    { x: W, y: H, sx: -1, sy: -1 },
  ];
  const corner = corners[p.corner % 4];
  const other = corners[(p.corner + 2) % 4];
  const origins = rng.chance(0.6) ? [corner, other] : [corner];
  for (const origin of origins) {
    for (let t = 0; t < p.tubes; t++) {
      const color = colors[(t + rng.int(0, 3)) % colors.length];
      const ox = origin.x + rng.range(0, W * 0.12) * origin.sx;
      const oy = origin.y + rng.range(0, H * 0.12) * origin.sy;
      const pts = [{ x: ox, y: oy }];
      let px = ox;
      let py = oy;
      for (let s = 0; s < p.segs; s++) {
        px += rng.range(W * 0.04, W * 0.16) * origin.sx * (rng.chance(0.7) ? 1 : -0.4);
        py += rng.range(H * 0.03, H * 0.14) * origin.sy * (rng.chance(0.7) ? 1 : -0.4);
        pts.push({ x: px, y: py });
      }
      const width = rng.range(2, 6);
      neonStroke(ctx, () => {
        ctx.beginPath();
        pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      }, color, width, rng.range(12, 30));
    }
    for (let c = 0; c < p.circles; c++) {
      const color = colors[rng.int(0, colors.length - 1)];
      const cx = origin.x + rng.range(W * 0.05, W * 0.3) * origin.sx;
      const cy = origin.y + rng.range(H * 0.05, H * 0.3) * origin.sy;
      const r = rng.range(8, W * 0.035);
      neonStroke(ctx, () => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }, color, rng.range(1.5, 4), rng.range(10, 24));
    }
  }
}

// Symmetric nested chevrons receding to a vanishing point
// (reference: imgi_43 X-tunnel, imgi_439 perspective chevron tunnel).
function drawChevronTunnel(ctx, W, H, pal, p, rng) {
  const cx = p.cx * W;
  const cy = p.cy * H;
  const colors = [pal.c1, pal.c2, pal.c3, pal.frame];
  for (let i = 0; i < p.chevrons; i++) {
    const t = i / Math.max(1, p.chevrons - 1);
    const s = 1 - t * 0.85;
    const hw = p.w * W * s;
    const hh = p.h * H * s;
    const color = colors[i % colors.length];
    const width = 1.5 + (1 - t) * 5;
    const path = p.mirror
      ? () => {
          ctx.beginPath();
          ctx.moveTo(cx - hw * 0.4, cy - hh);
          ctx.lineTo(cx - hw, cy);
          ctx.lineTo(cx - hw * 0.4, cy + hh);
          ctx.moveTo(cx + hw * 0.4, cy - hh);
          ctx.lineTo(cx + hw, cy);
          ctx.lineTo(cx + hw * 0.4, cy + hh);
        }
      : () => {
          ctx.beginPath();
          ctx.moveTo(cx - hw, cy - hh * 0.4);
          ctx.lineTo(cx, cy - hh);
          ctx.lineTo(cx + hw, cy - hh * 0.4);
          ctx.moveTo(cx - hw, cy + hh * 0.4);
          ctx.lineTo(cx, cy + hh);
          ctx.lineTo(cx + hw, cy + hh * 0.4);
        };
    neonStroke(ctx, path, color, width, 8 + (1 - t) * 22);
  }
  // Fine hatch lines flanking the tunnel, like the reference's line work.
  for (let i = 0; i < 10; i++) {
    const color = colors[rng.int(0, colors.length - 1)];
    const y0 = rng.range(0, H);
    strokeLine(ctx, rng.range(0, W * 0.2), y0, rng.range(W * 0.2, W * 0.5), y0 + rng.range(-H * 0.1, H * 0.1), color, rng.range(0.7, 1.8), rng.range(4, 12), rng.range(0.3, 0.7));
  }
}

// Diagonal glowing rain streaks (reference: imgi_61).
function drawDiagonalRain(ctx, W, H, pal, p, rng) {
  const colors = [pal.c1, pal.c2, pal.c3];
  const dx = Math.cos(p.angle);
  const dy = Math.sin(p.angle);
  for (let i = 0; i < p.count; i++) {
    const x = rng.range(-W * 0.2, W * 1.2);
    const y = rng.range(-H * 0.2, H * 1.2);
    const len = rng.range(p.lenMin, p.lenMax) * Math.max(W, H);
    const color = colors[i % colors.length];
    strokeLine(ctx, x, y, x + dx * len, y + dy * len, color, rng.range(1, 4), rng.range(6, 18), rng.range(0.4, 1));
  }
}

// Flowing sine tubes with a white core over diagonal translucent bands
// (reference: imgi_68 wavy tubes, imgi_89 nested triangles + smoke).
function drawWaveTubes(ctx, W, H, pal, p, rng) {
  const colors = [pal.c1, pal.c2, pal.c3];
  for (let b = 0; b < p.bands; b++) {
    const color = colors[b % colors.length];
    const rgb = hexToRgb(color);
    ctx.save();
    ctx.translate(W * rng.range(0.1, 0.6), H * rng.range(0.1, 0.6));
    ctx.rotate(rng.range(-0.6, 0.6));
    ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${rng.range(0.04, 0.1)})`;
    ctx.fillRect(-W, -H * 0.08, W * 3, H * 0.16);
    ctx.restore();
  }
  for (let w = 0; w < p.waves; w++) {
    const color = colors[w % colors.length];
    const amp = p.amp * H;
    const freq = (p.freq * Math.PI * 2) / W;
    const yBase = rng.range(H * 0.2, H * 0.8);
    const phase = rng.range(0, Math.PI * 2);
    const width = rng.range(2, 5);
    neonStroke(ctx, () => {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 4) {
        const y = yBase + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3 + phase * 1.7) * amp * 0.4;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }, color, width, rng.range(10, 30));
  }
}

// Nested triangle / diamond / square / circle outlines
// (reference: imgi_89, imgi_472 concentric diamonds).
function drawNestedShapes(ctx, W, H, pal, p, rng) {
  const cx = p.cx * W;
  const cy = p.cy * H;
  const colors = [pal.c1, pal.c2, pal.c3, pal.frame];
  const maxR = Math.min(W, H) * 0.45;
  for (let i = 0; i < p.count; i++) {
    const t = i / Math.max(1, p.count - 1);
    const r = maxR * (1 - t * 0.82);
    const color = colors[i % colors.length];
    const rot = p.rot + t * 0.35;
    const sides = p.shape === 'triangle' ? 3 : p.shape === 'diamond' ? 4 : p.shape === 'square' ? 4 : 0;
    if (sides === 0) {
      neonStroke(ctx, () => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }, color, rng.range(1.5, 4), rng.range(8, 22));
    } else {
      const startAngle = p.shape === 'diamond' ? -Math.PI / 2 + rot : rot;
      neonStroke(ctx, () => {
        ctx.beginPath();
        for (let s = 0; s <= sides; s++) {
          const a = startAngle + (s / sides) * Math.PI * 2;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }, color, rng.range(1.5, 4), rng.range(8, 22));
    }
  }
}

// Dot grid with a bright centre + radial light rays
// (reference: imgi_130 dot starburst).
function drawDotBurst(ctx, W, H, pal, p, rng) {
  const cx = p.cx * W;
  const cy = p.cy * H;
  const colors = [pal.c1, pal.c2, pal.c3, '#ffffff'];
  const maxD = Math.hypot(W, H) * 0.5;
  for (let r = 0; r < p.rays; r++) {
    const angle = (r / p.rays) * Math.PI * 2 + rng.range(-0.08, 0.08);
    const len = rng.range(maxD * 0.4, maxD);
    const color = colors[r % colors.length];
    const rgb = hexToRgb(color);
    ctx.save();
    ctx.shadowBlur = rng.range(6, 18);
    ctx.shadowColor = color;
    const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
    grad.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},${rng.range(0.6, 0.9)})`);
    grad.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = rng.range(0.7, 2.5);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
    ctx.stroke();
    ctx.restore();
  }
  const cw = W / p.cols;
  const ch = H / p.rows;
  for (let j = 0; j < p.rows; j++) {
    for (let i = 0; i < p.cols; i++) {
      const x = (i + 0.5) * cw;
      const y = (j + 0.5) * ch;
      const d = Math.hypot(x - cx, y - cy) / maxD;
      const r = Math.max(1, (1 - d) * Math.min(cw, ch) * 0.32 + rng.range(0, 2));
      const color = colors[(i + j) % colors.length];
      const rgb = hexToRgb(color);
      const alpha = Math.max(0.15, 1 - d * 0.9);
      ctx.save();
      ctx.shadowBlur = 10;
      ctx.shadowColor = color;
      ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// Layered wavy contour lines framing a dark centre
// (reference: imgi_172 blue→magenta contour frame).
function drawContourFrame(ctx, W, H, pal, p, rng) {
  const cx = p.cx * W;
  const cy = p.cy * H;
  const maxR = Math.min(W, H) * 0.48;
  const phase = rng.range(0, Math.PI * 2);
  for (let i = 0; i < p.rings; i++) {
    const t = i / Math.max(1, p.rings - 1);
    const baseR = maxR * (0.25 + t * 0.75);
    const color = lerpColor(pal.c2, pal.c1, t);
    const steps = 90;
    neonStroke(ctx, () => {
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const wob = Math.sin(a * 3 + phase) * p.wobble * maxR + Math.sin(a * 5 + phase * 1.7) * p.wobble * maxR * 0.5;
        const r = baseR + wob;
        const x = cx + Math.cos(a) * r * 1.25;
        const y = cy + Math.sin(a) * r;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }, color, rng.range(1.5, 4), rng.range(8, 20));
  }
}

// Glow frame + soft smoke orbs + optional floor reflection
// (reference: imgi_193 smoky frame, imgi_283 zigzag + floor).
function drawSmokeFrame(ctx, W, H, pal, p, rng) {
  const colors = [pal.c1, pal.c2, pal.c3];
  for (let i = 0; i < p.smoke; i++) {
    const x = rng.range(W * 0.05, W * 0.95);
    const y = rng.range(H * 0.05, H * 0.95);
    const r = rng.range(W * 0.08, W * 0.28);
    const color = colors[i % colors.length];
    const rgb = hexToRgb(color);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},${rng.range(0.12, 0.28)})`);
    g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawPlanFrame(ctx, W, H, pal, { margin: p.margin, marginY: p.marginY, radius: p.radius, color: rng.int(0, 2) });
  if (p.reflect) {
    const color = pal.c1;
    const rgb = hexToRgb(color);
    ctx.save();
    ctx.globalAlpha = 0.12;
    const g = ctx.createLinearGradient(0, H * 0.82, 0, H);
    g.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},0.9)`);
    g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, H * 0.82, W, H * 0.18);
    ctx.restore();
  }
}

// Crossing diagonal laser lines + floor band
// (reference: imgi_371 laser lattice, imgi_324 chevron + halftone).
function drawLaserLattice(ctx, W, H, pal, p, rng) {
  const colors = [pal.c1, pal.c2, pal.c3];
  const floorY = H * (1 - p.floor);
  const step = p.spacing * Math.max(W, H);
  const slope = Math.tan(p.angle);
  for (let k = -Math.ceil(H / step); k < Math.ceil((W + H) / step); k++) {
    const color = colors[Math.abs(k) % colors.length];
    const x0 = k * step;
    strokeLine(ctx, x0, 0, x0 + H / slope, H, color, rng.range(1, 3), rng.range(6, 16), rng.range(0.5, 0.95));
    const x1 = W - k * step;
    strokeLine(ctx, x1, 0, x1 - H / slope, H, color, rng.range(1, 3), rng.range(6, 16), rng.range(0.5, 0.95));
  }
  const rgb = hexToRgb(pal.c1);
  ctx.save();
  ctx.globalAlpha = 0.14;
  const g = ctx.createLinearGradient(0, floorY, 0, H);
  g.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},0.8)`);
  g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, floorY, W, H - floorY);
  ctx.restore();
  strokeLine(ctx, 0, floorY, W, floorY, pal.c2, 2, 14, 0.8);
}

// Vertical gradient light bars (reference: imgi_403 pink→blue bars).
function drawLightBars(ctx, W, H, pal, p, rng) {
  const vertical = p.vertical === 1;
  const n = p.bars;
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1);
    const color = lerpColor(pal.c1, pal.c2, t);
    const rgb = hexToRgb(color);
    const env = 0.35 + 0.65 * Math.abs(Math.sin(t * Math.PI * 2 + rng.range(0, 0.4)));
    const alpha = Math.min(1, env * p.wash * 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},1)`;
    if (vertical) {
      const bw = W / n;
      ctx.fillRect(i * bw, 0, Math.max(1, bw * 0.55), H);
    } else {
      const bh = H / n;
      ctx.fillRect(0, i * bh, W, Math.max(1, bh * 0.55));
    }
    ctx.restore();
  }
  const glowRgb = hexToRgb(pal.c3);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const g = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.6);
  g.addColorStop(0, `rgba(${glowRgb.r},${glowRgb.g},${glowRgb.b},0.18)`);
  g.addColorStop(1, `rgba(${glowRgb.r},${glowRgb.g},${glowRgb.b},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// Synthwave floor grid in perspective + horizon glow + stars
// (reference: the classic retro grid + sun images in the set).
function drawPerspectiveGrid(ctx, W, H, pal, p, rng) {
  const horizon = p.horizon * H;
  const cx = p.cx * W;
  const colors = [pal.c1, pal.c2];
  // Sky: subtle vertical tint above the horizon.
  const skyRgb = hexToRgb(pal.c2);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, pal.bg);
  sky.addColorStop(1, `rgba(${skyRgb.r},${skyRgb.g},${skyRgb.b},0.22)`);
  ctx.save();
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon);
  ctx.restore();
  // Stars.
  for (let i = 0; i < p.stars; i++) {
    const x = rng.range(0, W);
    const y = rng.range(0, horizon * 0.9);
    const r = rng.range(0.8, 2.4);
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${rng.range(0.3, 0.9)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Horizon glow.
  const glowRgb = hexToRgb(pal.c1);
  const glow = ctx.createLinearGradient(0, horizon - H * 0.06, 0, horizon + H * 0.06);
  glow.addColorStop(0, `rgba(${glowRgb.r},${glowRgb.g},${glowRgb.b},0)`);
  glow.addColorStop(0.5, `rgba(${glowRgb.r},${glowRgb.g},${glowRgb.b},0.55)`);
  glow.addColorStop(1, `rgba(${glowRgb.r},${glowRgb.g},${glowRgb.b},0)`);
  ctx.save();
  ctx.fillStyle = glow;
  ctx.fillRect(0, horizon - H * 0.06, W, H * 0.12);
  ctx.restore();
  // Converging verticals.
  for (let i = -p.cols; i <= p.cols; i++) {
    const color = colors[Math.abs(i) % colors.length];
    const xTop = cx + i * (W * 0.045);
    const xBottom = cx + i * (W * 0.22);
    strokeLine(ctx, xTop, horizon, xBottom, H, color, rng.range(1, 2.5), rng.range(6, 14), rng.range(0.5, 0.9));
  }
  // Horizontals with exponential spacing toward the horizon.
  for (let j = 0; j < p.rows; j++) {
    const t = j / Math.max(1, p.rows - 1);
    const y = horizon + (H - horizon) * (t * t);
    const color = colors[j % colors.length];
    strokeLine(ctx, 0, y, W, y, color, rng.range(1, 2.2), rng.range(5, 12), 0.35 + t * 0.55);
  }
}

// Concentric glowing rings + diagonal beams (reference: imgi_781).
function drawEnergyRings(ctx, W, H, pal, p, rng) {
  const cx = p.cx * W;
  const cy = p.cy * H;
  const colors = [pal.c1, pal.c2, pal.c3, pal.frame];
  for (let i = 0; i < p.rings; i++) {
    const r = (W * 0.08) + (i / Math.max(1, p.rings - 1)) * W * 0.3;
    const color = colors[i % colors.length];
    const arc = rng.range(Math.PI * 0.6, Math.PI * 2);
    const start = rng.range(0, Math.PI * 2);
    if (p.dashed) ctx.setLineDash([rng.range(8, 20), rng.range(6, 14)]);
    neonStroke(ctx, () => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, start + arc);
    }, color, rng.range(2, 5), rng.range(12, 28));
    if (p.dashed) ctx.setLineDash([]);
  }
  for (let b = 0; b < p.beams; b++) {
    const angle = rng.range(-0.6, 0.6) + (b % 2 === 0 ? 0.5 : -0.5);
    const len = Math.max(W, H) * rng.range(0.6, 1.1);
    const color = colors[(b + 1) % colors.length];
    const x0 = cx - Math.cos(angle) * len;
    const y0 = cy - Math.sin(angle) * len;
    const x1 = cx + Math.cos(angle) * len;
    const y1 = cy + Math.sin(angle) * len;
    strokeLine(ctx, x0, y0, x1, y1, color, rng.range(1.5, 4), rng.range(10, 24), rng.range(0.4, 0.8));
  }
  for (let i = 0; i < 24; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(W * 0.1, W * 0.4);
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${rng.range(0.3, 0.9)})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, rng.range(1, 3), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// Perspective halftone dot field (reference: imgi_733 green wave,
// imgi_324 chevron over halftone dots).
function drawHalftoneWave(ctx, W, H, pal, p, rng) {
  const colors = [pal.c1, pal.c2, pal.c3];
  const cw = W / p.cols;
  const ch = H / p.rows;
  for (let j = 0; j < p.rows; j++) {
    for (let i = 0; i < p.cols; i++) {
      const x = (i + 0.5) * cw;
      const y = (j + 0.5) * ch + Math.sin((i / p.cols) * Math.PI * 2 + p.tilt * 4) * p.amp * H * (j / p.rows);
      const wave = 0.5 + 0.5 * Math.sin((i / p.cols) * Math.PI * 3 + (j / p.rows) * Math.PI * 2);
      const persp = 1 - (j / p.rows) * 0.55;
      const r = Math.max(0.6, wave * Math.min(cw, ch) * 0.42 * persp);
      const color = colors[(i + j) % colors.length];
      const rgb = hexToRgb(color);
      ctx.save();
      ctx.shadowBlur = 4;
      ctx.shadowColor = color;
      ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${0.35 + wave * 0.55})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  void rng;
}

// Fan of laser lines from a bottom point + floor glow
// (reference: imgi_503 brick-wall laser fan).
function drawLaserFan(ctx, W, H, pal, p, rng) {
  const cx = p.cx * W;
  const cy = H * 0.98;
  const colors = [pal.c1, pal.c2, pal.c3];
  const glowRgb = hexToRgb(pal.c1);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.35);
  g.addColorStop(0, `rgba(${glowRgb.r},${glowRgb.g},${glowRgb.b},${p.glow})`);
  g.addColorStop(1, `rgba(${glowRgb.r},${glowRgb.g},${glowRgb.b},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, W * 0.35, H * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  for (let i = 0; i < p.rays; i++) {
    const t = p.rays === 1 ? 0.5 : i / (p.rays - 1);
    const angle = -Math.PI / 2 + (t - 0.5) * p.spread * 2;
    const len = rng.range(H * 0.5, H * 1.05);
    const color = colors[i % colors.length];
    strokeLine(ctx, cx, cy, cx + Math.cos(angle) * len, cy + Math.sin(angle) * len, color, rng.range(1.5, 4), rng.range(10, 26), rng.range(0.6, 1));
  }
}

// Angular zigzag neon tube with an echo line
// (reference: imgi_283 zigzag + floor, imgi_601 sparse blue zigzag).
function drawZigzagTube(ctx, W, H, pal, p, rng) {
  const colors = [pal.c1, pal.c2, pal.c3];
  const pts = [];
  const stepX = W / (p.points - 1);
  for (let i = 0; i < p.points; i++) {
    const y = p.y * H + (i % 2 === 0 ? -1 : 1) * p.amp * H * rng.range(0.4, 1);
    pts.push({ x: i * stepX, y: Math.max(H * 0.05, Math.min(H * 0.95, y)) });
  }
  const color = colors[rng.int(0, colors.length - 1)];
  neonStroke(ctx, () => {
    ctx.beginPath();
    pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  }, color, rng.range(2.5, 5), rng.range(14, 30));
  if (p.echo) {
    const color2 = colors[(rng.int(0, colors.length - 1) + 1) % colors.length];
    ctx.save();
    ctx.globalAlpha = 0.45;
    neonStroke(ctx, () => {
      ctx.beginPath();
      pts.forEach((pt, i) => {
        const y = pt.y + H * 0.12;
        if (i === 0) ctx.moveTo(pt.x, y);
        else ctx.lineTo(pt.x, y);
      });
    }, color2, rng.range(1.5, 3), rng.range(8, 18));
    ctx.restore();
  }
}

// Striped retro sun + mountain silhouettes + optional grid floor
// (reference: the synthwave sun + grid images in the set).
function drawRetroSun(ctx, W, H, pal, p, rng) {
  const cx = p.cx * W;
  const cy = p.cy * H;
  const r = p.r * Math.min(W, H);
  const g = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  g.addColorStop(0, pal.c3);
  g.addColorStop(0.55, pal.c1);
  g.addColorStop(1, pal.c2);
  ctx.save();
  ctx.shadowBlur = 40;
  ctx.shadowColor = pal.c1;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Stripe gaps across the lower half of the disc.
  ctx.save();
  ctx.fillStyle = pal.bg;
  for (let i = 0; i < p.stripes; i++) {
    const t = i / p.stripes;
    const y = cy + t * r;
    const h = 1 + t * t * r * 0.12;
    ctx.fillRect(cx - r - 2, y, r * 2 + 4, h);
  }
  ctx.restore();
  // Mountain silhouettes.
  ctx.save();
  ctx.fillStyle = pal.bg;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.moveTo(0, H);
  let mx = 0;
  let my = H * rng.range(0.68, 0.8);
  ctx.lineTo(mx, my);
  while (mx < W) {
    mx += rng.range(W * 0.08, W * 0.2);
    my = H * rng.range(0.62, 0.82);
    ctx.lineTo(Math.min(mx, W), my);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  if (p.grid) {
    const horizon = H * 0.78;
    for (let i = -8; i <= 8; i++) {
      strokeLine(ctx, cx + i * W * 0.03, horizon, cx + i * W * 0.14, H, pal.c2, 1, 6, 0.4);
    }
    for (let j = 0; j < 5; j++) {
      const t = j / 4;
      strokeLine(ctx, 0, horizon + (H - horizon) * t * t, W, horizon + (H - horizon) * t * t, pal.c2, 1, 6, 0.3 + t * 0.4);
    }
  }
}

function drawLayer(ctx, W, H, pal, layer, rng) {
  const p = layer.params;
  switch (layer.name) {
    case 'tubeCluster': drawTubeCluster(ctx, W, H, pal, p, rng); break;
    case 'chevronTunnel': drawChevronTunnel(ctx, W, H, pal, p, rng); break;
    case 'diagonalRain': drawDiagonalRain(ctx, W, H, pal, p, rng); break;
    case 'waveTubes': drawWaveTubes(ctx, W, H, pal, p, rng); break;
    case 'nestedShapes': drawNestedShapes(ctx, W, H, pal, p, rng); break;
    case 'dotBurst': drawDotBurst(ctx, W, H, pal, p, rng); break;
    case 'contourFrame': drawContourFrame(ctx, W, H, pal, p, rng); break;
    case 'smokeFrame': drawSmokeFrame(ctx, W, H, pal, p, rng); break;
    case 'laserLattice': drawLaserLattice(ctx, W, H, pal, p, rng); break;
    case 'lightBars': drawLightBars(ctx, W, H, pal, p, rng); break;
    case 'perspectiveGrid': drawPerspectiveGrid(ctx, W, H, pal, p, rng); break;
    case 'energyRings': drawEnergyRings(ctx, W, H, pal, p, rng); break;
    case 'halftoneWave': drawHalftoneWave(ctx, W, H, pal, p, rng); break;
    case 'laserFan': drawLaserFan(ctx, W, H, pal, p, rng); break;
    case 'zigzagTube': drawZigzagTube(ctx, W, H, pal, p, rng); break;
    case 'retroSun': drawRetroSun(ctx, W, H, pal, p, rng); break;
    default: break;
  }
}

// Render a whole plan. Deterministic: same plan + same size => same pixels.
export function renderPlan(ctx, W, H, plan) {
  const pal = plan.palette;
  const bgRgb = hexToRgb(pal.bg);
  const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.8);
  bgGrad.addColorStop(0, `rgba(${Math.min(255, bgRgb.r + 20)},${Math.min(255, bgRgb.g + 20)},${Math.min(255, bgRgb.b + 20)},1)`);
  bgGrad.addColorStop(1, pal.bg);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);
  // Small global rotation + offset from the variant dial.
  const rot = ((plan.variant % 360) * 0.01 * Math.PI) / 180;
  const ox = ((plan.variant >> 4) % 41) - 20;
  const oy = ((plan.variant >> 9) % 41) - 20;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(rot);
  ctx.translate(-W / 2 + ox, -H / 2 + oy);
  plan.layers.forEach((layer, i) => {
    const rng = createRng((plan.seed ^ Math.imul(i + 1, 2654435761)) >>> 0);
    ctx.save();
    ctx.globalAlpha = layer.alpha;
    drawLayer(ctx, W, H, pal, layer, rng);
    ctx.restore();
  });
  ctx.restore();
  drawBokeh(ctx, W, H, pal, plan.bokeh.count, createRng((plan.seed ^ 0x51ab) >>> 0));
  if (plan.frame) drawPlanFrame(ctx, W, H, pal, plan.frame);
}

// --- Single-select style + bundle mode -------------------------------------
// Style is ONE preset at a time: picking a card REPLACES the selection
// (the old multi-select array state allowed several presets at once —
// that was the multi-select bug, now deleted). The "never empty" guard
// lives in pickPreset: an unknown name keeps the current preset, so the
// selection can never become empty.
// Bundle is a MODE, not a preset list: BUNDLE generates N variations of
// the ONE selected style, each rolled through the same session used-set
// as single Generate, so N images are unique vs each other AND vs every
// earlier generation this session. There is no ZIP anywhere in this tool
// any more — every bundle image downloads individually (JPG/SVG).
export function presetThumbSeed(name) {
  const idx = PRESET_NAMES.indexOf(name);
  return ((0x51ab ^ Math.imul(idx + 1, 2654435761)) >>> 0) || 1;
}

// Thumbnail plan for a style card: fixed seed, small size, same draw path
// (renderPlan) — the same preset always shows the same mini preview, so
// the card grid is stable.
export function rollThumbPlan(name) {
  return rollPlan(presetThumbSeed(name), { preset: name });
}

// Single-select pick: a known preset name replaces the selection; anything
// else keeps the current preset (selection never empty).
export function pickPreset(current, name) {
  return PRESET_NAMES.includes(name) ? name : current;
}

// Bundle count: default 4, clamped to 1..12. Accepts the raw NumberField
// string value; anything unparseable falls back to the default.
export function clampBundleCount(value, fallback = 4) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(12, Math.max(1, n));
}

export function presetSlug(name) {
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return slug || 'preset';
}

// File name for ONE bundle image's individual download: base + 2-digit
// index + style slug + format extension. No ZIP, no shared archive name.
export function bundleFileName(fileBase, index, preset, format) {
  const n = String(index + 1).padStart(2, '0');
  const ext = format === 'svg' ? 'svg' : 'jpg';
  return `${fileBase}_${n}_${presetSlug(preset)}.${ext}`;
}

function canvasToJpgBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', 0.92);
  });
}

export default function NeonBackground() {
  // No-repeat session state: every signature ever generated in this page
  // session. A new page load starts a fresh set (the rule is per session:
  // no image twice while you keep generating).
  const usedSignaturesRef = useRef(new Set());
  // The plan currently on screen. Both the canvas draw and the SVG export
  // render THIS plan — the SVG can never be a different image than the JPG.
  const planRef = useRef(null);
  // True only while drawToFormats replays the draw for an SVG export.
  const replayRef = useRef(false);

  const [preset, setPreset] = useState('Random Mix');
  // Bundle mode: 'single' = today's one-image Generate; 'bundle' =
  // N variations of the ONE selected style. Count defaults to 4 (1..12).
  const [mode, setMode] = useState('single');
  const [bundleCount, setBundleCount] = useState('4');
  const [bundle, setBundle] = useState(null);
  const [bundleBase, setBundleBase] = useState('');
  const [bundleNotice, setBundleNotice] = useState('');
  // Index of the bundle image currently downloading (-1 = none).
  const [downloadingIdx, setDownloadingIdx] = useState(-1);
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState(DEFAULT_W);
  const [height, setHeight] = useState(DEFAULT_H);
  const [useCustom, setUseCustom] = useState(false);
  const [colorBg, setColorBg] = useState('#000000');
  const [color1, setColor1] = useState('#ff00cc');
  const [color2, setColor2] = useState('#00eaff');
  const [color3, setColor3] = useState('#aaff00');
  const [colorFrame, setColorFrame] = useState('#ffffff');

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const drawFnRef = useRef(null);

  const drawNeon = useCallback((canvas) => {
    if (!canvas) return;
    const [W, H] = resolveRatioSize(ratio, width, height);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    // Fresh generation (Generate button, Auto loop, first mount): roll a
    // brand-new plan whose signature was never used this session. SVG
    // replay: render the stored plan, never roll a new one.
    if (!replayRef.current || !planRef.current) {
      const customPalette = useCustom
        ? { bg: colorBg, c1: color1, c2: color2, c3: color3, frame: colorFrame }
        : null;
      // BUNDLE mode: the main Generate rolls N variations of the ONE
      // selected style through the same session used-set — variation #1
      // goes on the main canvas, the rest into the gallery below.
      // SINGLE mode is today's one-image Generate.
      if (mode === 'bundle') {
        const count = clampBundleCount(bundleCount, 4);
        const base = `neon_bundle_${Date.now()}`;
        const items = [];
        for (let i = 0; i < count; i++) {
          const { plan } = createUniquePlan(usedSignaturesRef.current, { preset, customPalette });
          const thumb = document.createElement('canvas');
          thumb.width = W;
          thumb.height = H;
          const tctx = thumb.getContext('2d');
          if (tctx) {
            tctx.clearRect(0, 0, W, H);
            renderPlan(tctx, W, H, plan);
          }
          items.push({ label: preset, index: i, thumbUrl: thumb.toDataURL('image/jpeg', 0.55), plan });
        }
        setBundleBase(base);
        setBundle(items);
        setBundleNotice(`Bundle ready — ${items.length} unique ${preset} images.`);
        planRef.current = items[0].plan;
      } else {
        const { plan } = createUniquePlan(usedSignaturesRef.current, { preset, customPalette });
        planRef.current = plan;
        setBundle(null);
        setBundleNotice('');
      }
    }
    renderPlan(ctx, W, H, planRef.current);
  }, [ratio, width, height, useCustom, colorBg, color1, color2, color3, colorFrame, preset, mode, bundleCount]);
  drawFnRef.current = drawNeon;

  // SVG export replays the CURRENT plan (same image as the canvas), not a
  // fresh random one — the old code re-rolled on every export, so the SVG
  // never matched the JPG on screen.
  const buildSvg = useCallback(() => {
    replayRef.current = true;
    try {
      return drawToFormats(drawFnRef.current);
    } finally {
      replayRef.current = false;
    }
  }, []);

  const g = useStockGenerator({
    fileBase: () => `neon_bg_${Date.now()}`,
    format: 'jpg',
    buildSvg,
    draw: drawNeon,
  });

  // Single-select: picking a card REPLACES the style. Clicking the
  // already-selected card keeps it — the selection is never empty.
  const pickPresetCard = (name) => {
    setPreset((prev) => pickPreset(prev, name));
  };

  // One gallery image, downloaded on its own in the current output format
  // (JPG or SVG), replayed from its stored plan at click time — the SVG
  // is the stored-plan replay, so it matches its thumbnail.
  const downloadGalleryImage = async (item, index) => {
    if (!item || !item.plan || downloadingIdx >= 0) return;
    setDownloadingIdx(index);
    try {
      const fmt = g.format === 'svg' ? 'svg' : 'jpg';
      const name = bundleFileName(bundleBase, index, item.label, fmt);
      if (fmt === 'svg') {
        const prevPlan = planRef.current;
        planRef.current = item.plan;
        try {
          const built = buildSvg();
          if (!built || !built.svg) throw new Error('No SVG for this image');
          downloadBlob(new Blob([built.svg], { type: 'image/svg+xml' }), name);
        } finally {
          planRef.current = prevPlan;
        }
      } else {
        const [W, H] = resolveRatioSize(ratio, width, height);
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, W, H);
        renderPlan(ctx, W, H, item.plan);
        const jpgBlob = await canvasToJpgBlob(canvas);
        downloadBlob(jpgBlob, name);
      }
      setBundleNotice(`Downloaded ${name}.`);
    } catch {
      setBundleNotice('Download failed — try again.');
    } finally {
      setDownloadingIdx(-1);
    }
  };

  return (
    <ToolPanel
      engine={g}
      icon={Wand2}
      title="Neon Background Generator"
      subtitle="Glowing layered vector-style backgrounds — a brand-new unique image on every Generate, never twice the same"
      accent="from-fuchsia-500 to-purple-600"
    >
      <Section icon={Sparkles} title="Style">
        <div className="grid grid-cols-3 gap-2">
          {PRESET_NAMES.map((name, i) => (
            <button
              key={name}
              type="button"
              onClick={() => pickPresetCard(name)}
              aria-pressed={preset === name}
              title={`${name} — tap to select this style`}
              className={`relative overflow-hidden rounded-md border text-left transition ${preset === name ? 'border-fuchsia-400 ring-2 ring-fuchsia-400/60' : 'border-white/10 hover:border-white/30'}`}
            >
              <PresetThumb preset={name} />
              {preset === name ? (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-fuchsia-500 text-[10px] font-bold text-white" aria-hidden="true">✓</span>
              ) : null}
              <span className="block px-1.5 py-1 text-[10px] leading-tight">
                <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                {' · '}
                {name}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-gray-600 dark:text-gray-300">One style at a time — Generate makes a brand-new image in the selected style, never twice the same.</p>
      </Section>

      <Section icon={Layers} title="Mode">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800">
          {['single', 'bundle'].map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={`px-2 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors ${mode === m ? 'bg-white dark:bg-gray-700 text-fuchsia-500 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
            >
              {m}
            </button>
          ))}
        </div>
        {mode === 'bundle' ? (
          <>
            <div className="mt-2">
              <NumberField label="Exact number of designs" value={bundleCount} onChange={setBundleCount} min={1} max={12} />
            </div>
            <p className="mt-2 text-[11px] text-gray-600 dark:text-gray-300">Bundle — Generate makes N unique variations of the selected style, each downloadable below.</p>
            {bundleNotice ? <p className="mt-2 text-[11px] text-gray-600 dark:text-gray-300">{bundleNotice}</p> : null}
            {bundle && bundle.length ? (
              <div className="mt-2 grid grid-cols-3 gap-2">
                {bundle.map((it, i) => (
                  <figure key={it.index} className="overflow-hidden rounded-md border border-white/10">
                    <img src={it.thumbUrl} alt={it.label} className="h-auto w-full" />
                    <figcaption className="block px-1.5 py-1 text-[10px] leading-tight">
                      <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                      {' · '}
                      {it.label}
                    </figcaption>
                    <button
                      type="button"
                      onClick={() => downloadGalleryImage(it, i)}
                      disabled={downloadingIdx >= 0}
                      className="mx-1.5 mb-1.5 block w-[calc(100%-12px)] rounded-md bg-fuchsia-500 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-fuchsia-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {downloadingIdx === i ? 'Saving…' : `Download ${g.format === 'svg' ? 'SVG' : 'JPG'}`}
                    </button>
                  </figure>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <p className="mt-2 text-[11px] text-gray-600 dark:text-gray-300">Single — one brand-new image in the selected style. Switch to Bundle for several variations of the same style at once.</p>
        )}
      </Section>

      <Section icon={Ruler} title="Canvas Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg', 'eps']} />
      </Section>

      <Section icon={Palette} title="Custom Palette">
        <Toggle checked={useCustom} onChange={setUseCustom} label="Use custom colors" />
        <ColorField label="Background" value={colorBg} onChange={setColorBg} disabled={!useCustom} />
        <ColorField label="Accent 1" value={color1} onChange={setColor1} disabled={!useCustom} />
        <ColorField label="Accent 2" value={color2} onChange={setColor2} disabled={!useCustom} />
        <ColorField label="Accent 3" value={color3} onChange={setColor3} disabled={!useCustom} />
        <ColorField label="Frame" value={colorFrame} onChange={setColorFrame} disabled={!useCustom} />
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
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderPlan(ctx, 240, 160, rollThumbPlan(preset));
  }, [preset]);
  return <canvas ref={canvasRef} width={240} height={160} className="h-auto w-full rounded-sm" aria-hidden="true" />;
});
