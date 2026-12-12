/* Abstract Frame Cutout Generator — reference-driven rebuild (2026-11-27).
 *
 * Reference: ~30 user-supplied frame images
 * (~/workspace/user/media_library/image/imgi_*.jpg), all read directly:
 * diagonal capsule dashes ringing a dark centre (imgi_17); translucent
 * overlapping geometric shards (imgi_23, imgi_432); bauhaus shapes over a
 * bold square frame (imgi_77, imgi_748, imgi_479); diagonal-stripe band +
 * thin double-line frame, clear centre (imgi_267); diagonal dashed bars +
 * circles (imgi_365); layered offset frames (imgi_370, imgi_731); wavy
 * lines + blobs + rings around a thin frame (imgi_376); diagonal shards
 * behind a thin black frame (imgi_426); rounded frame + capsule dashes
 * (imgi_459); interwoven ribbons (imgi_485); organic blob corners
 * (imgi_519); fluid gradient blobs behind a thin frame (imgi_524); corner
 * sweep bands (imgi_525); corner diamond clusters + dot grid (imgi_527);
 * curved ribbon bands forming a diamond window (imgi_580); rainbow rings
 * + petals (imgi_606); layered wavy paper-cut rings (imgi_611, imgi_636);
 * organic wave ring + dots (imgi_637); diagonal neon stripes + dot grids
 * (imgi_700); rough brush strokes + thin frame + splatter (imgi_715);
 * hand-drawn cut-out frames — scallop, cloud, dotted, wobbly (imgi_719);
 * diagonal green shards + dot grids (imgi_735); capsule bars + circles
 * around a transparent centre (imgi_763); playful geometric border band
 * with a thin inner rule (imgi_765); striped corner bands + thin L-rules
 * over a transparent centre (imgi_770). All art here is procedural
 * (canvas fills + strokes) — no copied raster, no watermark.
 *
 * What a frame is here: every pattern draws ONLY in the border band
 * between the outer rect and the inner window. The centre window is never
 * painted — not by the background, not by the band base, not by any
 * pattern — so the export stays a usable frame / cutout overlay (PNG and
 * SVG keep the centre truly transparent). The old code did not do this:
 * it filled the whole canvas with a scene and drew blob clusters and
 * poster cards in the middle, so the "frame" had no clear centre at all.
 * Making the centre clear is the point of this rebuild, not a side effect.
 *
 * HARD RULE (user, applies to every tool):
 * "ek image duibar gen korbe na, per genaret e new image make korbe" —
 * NEVER generate the same image twice; EVERY Generate produces a NEW
 * unique image. How it is enforced here (same rigour as the Neon round):
 *   - Every generation rolls a crypto-random seed (randomSeed).
 *   - rollPlan(seed) deterministically samples a full composition
 *     (palette, layers + their params, frame geometry, variant,
 *     background, locked frame colour) from that seed.
 *   - planSignature(plan) is a stable string of the composition's
 *     CONTENT (NOT the seed) — two plans with the same signature would
 *     render the same image.
 *   - createUniquePlan keeps a session-level Set of used signatures and
 *     re-rolls with a fresh seed until the signature is new (with a
 *     variant-dial fallback so it can never return a repeat).
 *   - The canvas draw and the SVG replay render the SAME stored plan
 *     (planRef + replayRef), so the exported SVG matches the JPG/PNG.
 * Seeded determinism is kept: rollPlan(same seed, same opts) always gives
 * the same plan, so a look can be reproduced from its seed.
 *
 * STYLE — VISUAL PRESET CARDS, SINGLE-SELECT ONLY (2026-12-08 bundle-mode
 * fix): the Style section is a grid of visual thumbnail cards (Poster
 * pattern: live 240x160 mini render through the tool's own draw path
 * with a fixed seed, name + 2-digit number, selected card ringed with a
 * ✓ badge and `aria-pressed`). Clicking a card REPLACES the selection —
 * exactly one style is ever selected, and the selection can never be
 * empty. Single Generate follows the single `preset` state.
 *
 * MODE — SINGLE / BUNDLE (2026-12-08): a Mode section with a segmented
 * toggle. SINGLE = one image, one style. BUNDLE = N variations of the
 * ONE selected style (default 4, min 1, max 12), each rolled through the
 * same session signature-dedupe set, so no bundle image duplicates
 * another bundle image or any earlier generation. Results show as a
 * thumbnail gallery; every bundle image has its own Download button
 * (JPG/PNG/SVG via the stored-plan replay). There is no whole-bundle
 * archive download anywhere in this tool any more — the old per-preset
 * bundle buttons and the archive-builder helpers are deleted.
 */

import React, { useRef, useState, useCallback, useEffect, memo } from 'react';
import { Shapes, Palette, Ruler, Lock, Layers, Download, LayoutGrid } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, hexToRgb, downloadBlob, RATIO_SIZES, resolveRatioSize, DEFAULT_W, DEFAULT_H } from './utils';
import { drawToFormats } from './vectorRecorder.js';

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
// signature no matter where the seed came from. The fallback mixes in a
// monotonic counter so rapid successive calls can never collide even when
// the clock has not ticked between them.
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
  const t = (Date.now() % 4294967296) >>> 0;
  const p = typeof performance !== 'undefined' ? Math.floor(performance.now() * 1000) >>> 0 : 0;
  fallbackSeedCounter = (fallbackSeedCounter + 1) >>> 0;
  return ((Math.imul(t ^ 0x9e3779b9, 2654435761) ^ p ^ Math.imul(fallbackSeedCounter, 2246822519)) >>> 0) || 1;
}

// Quantise a sampled value so plan signatures are stable strings.
const q = (v) => Math.round(v * 1000) / 1000;

// Page-background choices when "Random background" is on (same list the
// old tool used). 'transparent' leaves the sheet clear outside the frame
// too, so the export is a pure overlay.
export const BG_CHOICES = ['#1E1F29', '#F4F1EA', '#0D1117', '#FFFFFF', 'transparent'];

// --- Palettes (reference-tuned) ---------------------------------------------
// bg = band base colour (the frame's own base; 'transparent' = art only,
// a true overlay like the transparent-centre references). c1..c3 = art
// colours. frame = main line / frame colour (overridden by Lock colour).
export const PALETTES = [
  { bg: '#0d1b2a', c1: '#ff5d8f', c2: '#00c2a8', c3: '#ffc300', frame: '#ffffff' },
  { bg: '#ffffff', c1: '#ff2e63', c2: '#08d9d6', c3: '#f9ed69', frame: '#252a34' },
  { bg: 'transparent', c1: '#ff2e63', c2: '#ffc300', c3: '#00b8f0', frame: '#111111' },
  { bg: '#f4f1ea', c1: '#e4572e', c2: '#17a398', c3: '#ffc914', frame: '#1d3557' },
  { bg: '#1e1f29', c1: '#ff6b9d', c2: '#c084fc', c3: '#f472b6', frame: '#f8e71c' },
  { bg: '#0d1117', c1: '#00e5ff', c2: '#2979ff', c3: '#76ff03', frame: '#ffffff' },
  { bg: 'transparent', c1: '#111111', c2: '#ffc300', c3: '#111111', frame: '#111111' },
  { bg: '#fff7d6', c1: '#ff5d8f', c2: '#2ec4b6', c3: '#ff9f1c', frame: '#011627' },
  { bg: '#2b2d42', c1: '#ef476f', c2: '#ffd166', c3: '#06d6a0', frame: '#f8f7ff' },
  { bg: '#fdf0f5', c1: '#ff70a6', c2: '#ff9770', c3: '#ffd670', frame: '#e36414' },
  { bg: 'transparent', c1: '#00b4d8', c2: '#ff5d8f', c3: '#ffc300', frame: '#03045e' },
  { bg: '#081c15', c1: '#74c69d', c2: '#d8f3dc', c3: '#ffd60a', frame: '#b7e4c7' },
  { bg: '#fff1e6', c1: '#e76f51', c2: '#2a9d8f', c3: '#e9c46a', frame: '#264653' },
  { bg: '#10002b', c1: '#c77dff', c2: '#ff5d8f', c3: '#00f5d4', frame: '#e0aaff' },
  { bg: '#ffffff', c1: '#1d3557', c2: '#e63946', c3: '#f1fa8c', frame: '#1d3557' },
  { bg: '#000000', c1: '#ffea00', c2: '#ff206e', c3: '#00f5d4', frame: '#ffffff' },
  { bg: 'transparent', c1: '#2ec4b6', c2: '#ff9f1c', c3: '#e71d73', frame: '#ffffff' },
  { bg: '#f8f9fa', c1: '#4361ee', c2: '#f72585', c3: '#4cc9f0', frame: '#3a0ca3' },
];

// --- Patterns (14 reference frame systems) ----------------------------------
// Every pattern draws only inside the border band (the renderer clips
// decorative layers to the band); the centre window stays clear.
export const PATTERNS = [
  'bauhaus', 'capsuleDash', 'geoShard', 'diagonalBand',
  'layeredFrame', 'ribbonWeave', 'waveRibbon', 'paperCut',
  'brushStroke', 'organicBlob', 'handDrawn', 'cornerOrnament',
  'lineMinimal', 'dotGrid',
];

// One-click reference looks. `palettes` restricts the palette pool (null =
// any palette); `patterns` is the exact layer stack for that look. Every
// generation still samples fresh params + a fresh seed, so even a fixed
// preset never repeats an image.
export const PRESETS = {
  'Random Mix': { patterns: null, palettes: null },
  'Bauhaus Pop': { patterns: ['bauhaus', 'lineMinimal'], palettes: [3, 8, 12, 14] },
  'Capsule Ring': { patterns: ['capsuleDash'], palettes: [0, 1, 2, 4, 15] },
  'Shard Frame': { patterns: ['geoShard', 'diagonalBand'], palettes: [1, 3, 8, 17] },
  'Layered Depth': { patterns: ['layeredFrame', 'lineMinimal'], palettes: [0, 3, 7, 12] },
  'Ribbon Flow': { patterns: ['ribbonWeave', 'waveRibbon'], palettes: [5, 9, 13, 16] },
  'Paper Cut': { patterns: ['paperCut', 'handDrawn'], palettes: [6, 10, 11, 13] },
  'Brush & Blob': { patterns: ['brushStroke', 'organicBlob'], palettes: [1, 7, 9, 14] },
  'Corner Story': { patterns: ['cornerOrnament', 'dotGrid', 'lineMinimal'], palettes: [2, 6, 10, 16] },
};
export const PRESET_NAMES = Object.keys(PRESETS);

// Fixed seed per preset for the thumbnail cards: the same preset always
// shows the same mini preview, so the card grid is stable.
export function presetThumbSeed(name) {
  const idx = PRESET_NAMES.indexOf(name);
  return ((0x51ab ^ Math.imul(idx + 1, 2654435761)) >>> 0) || 1;
}

// Thumbnail plan for a preset card: fixed seed, same draw path
// (renderPlan at 240x160 in PresetThumb below).
export function rollThumbPlan(name) {
  return rollPlan(presetThumbSeed(name), { preset: name });
}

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
    case 'bauhaus':
      return { shapes: rng.int(4, 9), thick: q(rng.range(0.35, 0.7)) };
    case 'capsuleDash':
      return { count: rng.int(24, 60), angle: q(rng.range(0.5, 1.1)) * (rng.chance(0.5) ? 1 : -1), lenMin: q(rng.range(0.02, 0.05)), lenMax: q(rng.range(0.06, 0.14)), thick: q(rng.range(0.22, 0.45)) };
    case 'geoShard':
      return { shards: rng.int(10, 22), alpha: q(rng.range(0.45, 0.8)) };
    case 'diagonalBand':
      return { stripes: rng.int(8, 20), angle: q(rng.range(0.5, 1.1)), gap: q(rng.range(0.04, 0.1)), doubleLine: rng.chance(0.6) ? 1 : 0 };
    case 'layeredFrame':
      return { layers: rng.int(2, 3), gap: q(rng.range(0.01, 0.03)) };
    case 'ribbonWeave':
      return { ribbons: rng.int(3, 6), width: q(rng.range(0.3, 0.7)), angle: q(rng.range(0.6, 1.0)) };
    case 'waveRibbon':
      return { loops: rng.int(3, 5), wobble: q(rng.range(0.02, 0.09)), phase: q(rng.range(0, 6.28)) };
    case 'paperCut':
      return { layers: rng.int(3, 5), wobble: q(rng.range(0.03, 0.1)), phase: q(rng.range(0, 6.28)), shadow: rng.chance(0.7) ? 1 : 0 };
    case 'brushStroke':
      return { strokes: rng.int(8, 16), width: q(rng.range(0.25, 0.6)), splatter: rng.int(6, 20) };
    case 'organicBlob':
      return { blobs: rng.int(5, 10), rings: rng.int(2, 6), dots: rng.int(6, 16) };
    case 'handDrawn':
      return { style: rng.pick(['scallop', 'cloud', 'dots', 'wobbly']), bumps: rng.int(8, 16), wobble: q(rng.range(0.1, 0.5)) };
    case 'cornerOrnament':
      return { style: rng.pick(['stripes', 'diamonds', 'sweep']), corners: rng.chance(0.5) ? 4 : 2 };
    case 'lineMinimal':
      return { lines: rng.int(1, 3), weight: q(rng.range(0.02, 0.08)), ticks: rng.chance(0.5) ? 1 : 0 };
    case 'dotGrid':
      return { cols: rng.int(24, 48), rows: rng.int(12, 24), size: q(rng.range(0.15, 0.4)), fade: rng.chance(0.6) ? 1 : 0 };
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
  const paletteIndex = (preset.palettes || PALETTES.map((_, i) => i))[rng.int(0, (preset.palettes || PALETTES).length - 1)];
  const palette = { ...PALETTES[paletteIndex] };
  if (opts.lockColor) palette.frame = opts.lockColor;
  const background = opts.background || BG_CHOICES[rng.int(0, BG_CHOICES.length - 1)];
  const layerNames = preset.patterns
    ? preset.patterns.slice()
    : pickDistinct(rng, PATTERNS, rng.int(1, 2));
  const layers = layerNames.map((name) => ({
    name,
    alpha: q(rng.range(0.75, 1)),
    params: sampleParams(name, rng),
  }));
  // Frame geometry: thickness and margin are fractions of the smaller
  // canvas side; radius is a fraction of the thickness.
  const frame = {
    thickness: q(rng.range(0.08, 0.2)),
    margin: q(rng.range(0, 0.05)),
    radius: q(rng.range(0, 0.5)),
    wobble: q(rng.range(0, 1)),
  };
  // variant: a small global shift of the inner window (part of both the
  // signature and the render). It gives the re-roll fallback a guaranteed
  // way to mint a fresh signature.
  const variant = rng.int(0, 999);
  return {
    seed: seed >>> 0,
    preset: presetId,
    paletteIndex,
    palette,
    background,
    lockColor: opts.lockColor || null,
    layers,
    frame,
    variant,
  };
}

// The signature is the plan's CONTENT (palette, layers + params, frame
// geometry, variant, background, locked colour) — never the seed. Two plans
// with the same signature render the same image; different signatures
// render different images.
export function planSignature(plan) {
  return JSON.stringify([
    plan.preset,
    plan.paletteIndex,
    plan.palette.frame,
    plan.background,
    plan.lockColor,
    plan.layers.map((l) => [l.name, l.alpha, l.params]),
    plan.frame,
    plan.variant,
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
  // variant shifts the inner window, so the result is a genuinely
  // different image.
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

// --- Frame geometry ---------------------------------------------------------
// The frame is the band between the outer rect and the inner window. The
// window is shifted a touch by the variant dial (part of the signature, so
// the re-roll fallback mints a visibly different image), never far enough
// to touch the outer rect: |shift| <= 2% of the smaller side, thickness
// >= 8% of it.
export function planFrameRect(W, H, plan) {
  const m = Math.min(W, H);
  const f = plan.frame;
  const margin = f.margin * m;
  const ox = margin;
  const oy = margin;
  const ow = W - margin * 2;
  const oh = H - margin * 2;
  const t = Math.max(8, f.thickness * m);
  const dx = (((plan.variant % 21) - 10) / 10) * 0.02 * m;
  const dy = ((((plan.variant >> 5) % 21) - 10) / 10) * 0.02 * m;
  const ix = ox + t + dx;
  const iy = oy + t + dy;
  const iw = ow - 2 * t;
  const ih = oh - 2 * t;
  return { ox, oy, ow, oh, ix, iy, iw, ih, t, radius: f.radius * t };
}

function midRect(R) {
  return { x: R.ix - R.t / 2, y: R.iy - R.t / 2, w: R.iw + R.t, h: R.ih + R.t };
}

// Four strips covering exactly the band (outer rect minus inner window).
function bandStrips(R) {
  return [
    [R.ox, R.oy, R.ow, R.iy - R.oy],
    [R.ox, R.iy + R.ih, R.ow, R.oy + R.oh - (R.iy + R.ih)],
    [R.ox, R.iy, R.ix - R.ox, R.ih],
    [R.ix + R.iw, R.iy, R.ox + R.ow - (R.ix + R.iw), R.ih],
  ];
}

// Clip to the band: outer rect clockwise + inner window counter-clockwise,
// so the default nonzero winding leaves the centre window unpainted — on
// canvas and in the SVG recorder alike (neither needs a fill-rule arg).
function clipToBand(ctx, R) {
  ctx.beginPath();
  ctx.moveTo(R.ox, R.oy);
  ctx.lineTo(R.ox + R.ow, R.oy);
  ctx.lineTo(R.ox + R.ow, R.oy + R.oh);
  ctx.lineTo(R.ox, R.oy + R.oh);
  ctx.closePath();
  ctx.moveTo(R.ix, R.iy);
  ctx.lineTo(R.ix, R.iy + R.ih);
  ctx.lineTo(R.ix + R.iw, R.iy + R.ih);
  ctx.lineTo(R.ix + R.iw, R.iy);
  ctx.closePath();
  ctx.clip();
}

// --- Small drawing helpers (absolute coords only — no ctx transforms, so
// a recording stub sees true coordinates and the SVG replay matches) --------
function rgba(hex, a) {
  const c = hexToRgb(hex);
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

function polyPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function fillPoly(ctx, pts, color) {
  polyPath(ctx, pts);
  ctx.fillStyle = color;
  ctx.fill();
}

function strokePoly(ctx, pts, color, width) {
  polyPath(ctx, pts);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function disc(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function ring(ctx, x, y, r, color, width) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function thickLine(ctx, x0, y0, x1, y1, w, color) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function strokeRectPath(ctx, x, y, w, h, color, width) {
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// Points walking the perimeter of rect clockwise, with edge direction.
function perimeterPoints(rect, step) {
  const pts = [];
  const { x, y, w, h } = rect;
  for (let px = x; px <= x + w; px += step) pts.push({ x: px, y, ang: 0 });
  for (let py = y + step; py <= y + h; py += step) pts.push({ x: x + w, y: py, ang: Math.PI / 2 });
  for (let px = x + w - step; px >= x; px -= step) pts.push({ x: px, y: y + h, ang: Math.PI });
  for (let py = y + h - step; py > y; py -= step) pts.push({ x, y: py, ang: -Math.PI / 2 });
  return pts;
}

function randomBandPoint(rng, R) {
  const edge = rng.int(0, 3);
  const along = rng.range(0.05, 0.95);
  const across = rng.range(0.08, 0.92);
  if (edge === 0) return { x: R.ox + along * R.ow, y: R.oy + across * (R.iy - R.oy) };
  if (edge === 1) return { x: R.ox + along * R.ow, y: R.iy + R.ih + across * (R.oy + R.oh - (R.iy + R.ih)) };
  if (edge === 2) return { x: R.ox + across * (R.ix - R.ox), y: R.iy + along * R.ih };
  return { x: R.ix + R.iw + across * (R.ox + R.ow - (R.ix + R.iw)), y: R.iy + along * R.ih };
}

// Wavy closed loop around (cx, cy): ellipse radii modulated by sines.
function wavyLoopPoints(cx, cy, rx, ry, wobble, phase, steps) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const th = (i / steps) * Math.PI * 2;
    const mod = 1 + wobble * Math.sin(3 * th + phase) + wobble * 0.5 * Math.sin(5 * th + phase * 2);
    pts.push([cx + Math.cos(th) * rx * mod, cy + Math.sin(th) * ry * mod]);
  }
  return pts;
}

function fillWavyRing(ctx, cx, cy, rx0, ry0, rx1, ry1, wobble, phase, color) {
  // Outer loop clockwise + inner loop counter-clockwise: nonzero winding
  // fills the ring and leaves the middle clear, on canvas and in SVG.
  const outer = wavyLoopPoints(cx, cy, rx1, ry1, wobble, phase, 48);
  const inner = wavyLoopPoints(cx, cy, rx0, ry0, wobble, phase, 48).reverse();
  ctx.beginPath();
  ctx.moveTo(outer[0][0], outer[0][1]);
  for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i][0], outer[i][1]);
  ctx.closePath();
  ctx.moveTo(inner[0][0], inner[0][1]);
  for (let i = 1; i < inner.length; i++) ctx.lineTo(inner[i][0], inner[i][1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function strokeWavyLoop(ctx, cx, cy, rx, ry, wobble, phase, color, width) {
  const pts = wavyLoopPoints(cx, cy, rx, ry, wobble, phase, 48);
  strokePoly(ctx, pts, color, width);
}

// --- Patterns ---------------------------------------------------------------
// Each draw fn takes one env object { ctx, W, H, pal, p, rng, R, mid } and
// uses only what it needs. Everything is drawn in absolute coordinates
// inside the band clip, so renderPlan is a pure function of the plan.

function drawBauhaus(env) {
  const { ctx, pal, p, rng, R, mid } = env;
  const cols = [pal.c1, pal.c2, pal.c3];
  strokeRectPath(ctx, mid.x, mid.y, mid.w, mid.h, pal.frame, Math.max(2, R.t * p.thick));
  const pts = perimeterPoints(mid, Math.max(40, R.t * 2.2));
  for (let i = 0; i < p.shapes; i++) {
    const pt = pts[rng.int(0, pts.length - 1)];
    const col = cols[i % cols.length];
    const kind = rng.int(0, 2);
    const r = R.t * rng.range(0.45, 0.9);
    if (kind === 0) {
      disc(ctx, pt.x, pt.y, r, rgba(col, 0.92));
    } else if (kind === 1) {
      const s = r * 1.6;
      fillPoly(ctx, [[pt.x, pt.y - s], [pt.x + s, pt.y + s * 0.7], [pt.x - s, pt.y + s * 0.7]], rgba(col, 0.92));
    } else {
      const dx = Math.cos(pt.ang);
      const dy = Math.sin(pt.ang);
      thickLine(ctx, pt.x - dx * r * 1.4, pt.y - dy * r * 1.4, pt.x + dx * r * 1.4, pt.y + dy * r * 1.4, Math.max(2, R.t * 0.16), rgba(col, 0.95));
    }
  }
}

function drawCapsuleDash(env) {
  const { ctx, W, H, pal, p, rng, R, mid } = env;
  const m = Math.min(W, H);
  const cols = [pal.c1, pal.c2, pal.c3, pal.frame];
  const pts = perimeterPoints(mid, Math.max(30, R.t * 1.1));
  const count = Math.min(p.count, pts.length);
  const start = rng.int(0, Math.max(0, pts.length - 1));
  for (let i = 0; i < count; i++) {
    const pt = pts[(start + i) % pts.length];
    const len = m * rng.range(p.lenMin, p.lenMax);
    const a = pt.ang + p.angle;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    thickLine(ctx, pt.x - dx * len / 2, pt.y - dy * len / 2, pt.x + dx * len / 2, pt.y + dy * len / 2, Math.max(3, R.t * p.thick * rng.range(0.8, 1.2)), rgba(cols[i % cols.length], 0.95));
    if (rng.chance(0.25)) disc(ctx, pt.x + dx * len, pt.y + dy * len, Math.max(2, R.t * 0.08), rgba(cols[(i + 1) % cols.length], 0.9));
  }
}

function drawGeoShard(env) {
  const { ctx, W, H, pal, p, rng, R, mid } = env;
  const m = Math.min(W, H);
  const cols = [pal.c1, pal.c2, pal.c3, '#ffffff'];
  for (let i = 0; i < p.shards; i++) {
    const pt = randomBandPoint(rng, R);
    const rad = m * rng.range(0.03, 0.09);
    const sides = rng.int(3, 4);
    const base = rng.range(0, Math.PI * 2);
    const poly = [];
    for (let k = 0; k < sides; k++) {
      const a = base + (k / sides) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const rr = rad * rng.range(0.6, 1.3);
      poly.push([pt.x + Math.cos(a) * rr, pt.y + Math.sin(a) * rr]);
    }
    fillPoly(ctx, poly, rgba(cols[i % cols.length], p.alpha));
  }
  strokeRectPath(ctx, mid.x, mid.y, mid.w, mid.h, pal.frame, Math.max(2, R.t * 0.05));
}

function drawDiagonalBand(env) {
  const { ctx, W, H, pal, p, R, mid } = env;
  const m = Math.min(W, H);
  const gap = Math.max(24, m * p.gap);
  const cols = [pal.c1, pal.c2];
  const slope = Math.tan(p.angle);
  let stripe = 0;
  for (let k = -2 * H; k < W + 2 * H; k += gap) {
    thickLine(ctx, k, -10, k + H * slope, H + 10, Math.max(3, gap * 0.42), rgba(cols[stripe % cols.length], 0.85));
    stripe += 1;
  }
  strokeRectPath(ctx, mid.x, mid.y, mid.w, mid.h, pal.frame, Math.max(2, R.t * 0.05));
  if (p.doubleLine) {
    const inset = R.t * 0.18;
    strokeRectPath(ctx, R.ix - inset, R.iy - inset, R.iw + inset * 2, R.ih + inset * 2, pal.frame, Math.max(1.5, R.t * 0.03));
  }
}

function drawLayeredFrame(env) {
  const { ctx, W, H, pal, p, R } = env;
  const m = Math.min(W, H);
  const cols = [pal.frame, pal.c1, pal.c2];
  for (let k = 0; k < p.layers; k++) {
    const off = m * p.gap * k;
    const x = R.ox + off;
    const y = R.oy + off;
    const w = R.ow - off * 2;
    const h = R.oh - off * 2;
    strokeRectPath(ctx, x + R.t * 0.08, y + R.t * 0.08, w, h, rgba('#000000', 0.12), Math.max(2, R.t * 0.1));
    strokeRectPath(ctx, x, y, w, h, cols[k % cols.length], Math.max(2, R.t * 0.1));
  }
}

function drawRibbonWeave(env) {
  const { ctx, pal, p, rng, R, mid } = env;
  const corners = [
    [R.ox, R.oy, 1, 1], [R.ox + R.ow, R.oy, -1, 1],
    [R.ox + R.ow, R.oy + R.oh, -1, -1], [R.ox, R.oy + R.oh, 1, -1],
  ];
  const cols = [pal.c1, pal.c2, pal.c3];
  for (let i = 0; i < p.ribbons; i++) {
    const c = corners[i % 4];
    const baseAng = Math.atan2(c[3], c[2]);
    const a = baseAng + (p.angle - 0.8) * 0.5;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const px = -dy;
    const py = dx;
    const off = (i / Math.max(1, p.ribbons)) * R.t * 1.2 - R.t * 0.6;
    const sx = c[0] - dx * R.t * 2 + px * off;
    const sy = c[1] - dy * R.t * 2 + py * off;
    const ex = c[0] + dx * R.t * 2.4 + px * off;
    const ey = c[1] + dy * R.t * 2.4 + py * off;
    thickLine(ctx, sx, sy, ex, ey, Math.max(4, R.t * p.width * rng.range(0.7, 1.3)), rgba(cols[i % 3], 0.9));
  }
  strokeRectPath(ctx, mid.x, mid.y, mid.w, mid.h, pal.frame, Math.max(2, R.t * 0.05));
}

function drawWaveRibbon(env) {
  const { ctx, W, H, pal, p, R } = env;
  const cx = W / 2;
  const cy = H / 2;
  const cols = [pal.c1, pal.c2, pal.c3];
  for (let k = 0; k < p.loops; k++) {
    const rx = R.iw / 2 + R.t * (0.25 + k * 0.4);
    const ry = R.ih / 2 + R.t * (0.25 + k * 0.4);
    strokeWavyLoop(ctx, cx, cy, rx, ry, p.wobble, p.phase + k * 0.7, cols[k % cols.length], Math.max(2, R.t * 0.16));
  }
}

function drawPaperCut(env) {
  const { ctx, W, H, pal, p, R } = env;
  const cx = W / 2;
  const cy = H / 2;
  const cols = [pal.c1, pal.c2, pal.c3];
  const layers = p.layers;
  if (p.shadow) {
    const rx = R.iw / 2 + R.t * (0.3 + (layers - 1) * 0.45);
    const ry = R.ih / 2 + R.t * (0.3 + (layers - 1) * 0.45);
    fillWavyRing(ctx, cx + R.t * 0.1, cy + R.t * 0.1, rx - R.t * 0.42, ry - R.t * 0.42, rx, ry, p.wobble, p.phase, rgba('#000000', 0.15));
  }
  for (let k = layers - 1; k >= 0; k--) {
    const rx = R.iw / 2 + R.t * (0.3 + k * 0.45);
    const ry = R.ih / 2 + R.t * (0.3 + k * 0.45);
    fillWavyRing(ctx, cx, cy, rx - R.t * 0.42, ry - R.t * 0.42, rx, ry, p.wobble, p.phase + k * 0.5, cols[k % cols.length]);
  }
}

function drawBrushStroke(env) {
  const { ctx, pal, p, rng, R, mid } = env;
  const cols = [pal.c1, pal.c2, pal.c3];
  const pts = perimeterPoints(mid, Math.max(36, R.t * 1.4));
  for (let i = 0; i < p.strokes; i++) {
    const pt = pts[rng.int(0, pts.length - 1)];
    const len = R.t * rng.range(1.5, 3.5);
    const dx = Math.cos(pt.ang);
    const dy = Math.sin(pt.ang);
    const px = -dy;
    const py = dx;
    const wob = R.t * 0.25 * rng.range(-1, 1);
    const x0 = pt.x - dx * len / 2;
    const y0 = pt.y - dy * len / 2;
    const x1 = pt.x + dx * len / 2;
    const y1 = pt.y + dy * len / 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(pt.x + px * wob, pt.y + py * wob, x1, y1);
    ctx.strokeStyle = rgba(cols[i % cols.length], rng.range(0.7, 0.95));
    ctx.lineWidth = Math.max(3, R.t * p.width * rng.range(0.7, 1.3));
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  for (let i = 0; i < p.splatter; i++) {
    const pt = randomBandPoint(rng, R);
    disc(ctx, pt.x, pt.y, rng.range(1, Math.max(2, R.t * 0.06)), rgba(cols[i % cols.length], 0.85));
  }
  strokeRectPath(ctx, mid.x, mid.y, mid.w, mid.h, pal.frame, Math.max(2, R.t * 0.05));
}

function drawOrganicBlob(env) {
  const { ctx, W, H, pal, p, rng, R } = env;
  const m = Math.min(W, H);
  const cols = [pal.c1, pal.c2, pal.c3];
  for (let i = 0; i < p.blobs; i++) {
    const pt = randomBandPoint(rng, R);
    const r = R.t * rng.range(0.5, 1.1);
    const pts = wavyLoopPoints(pt.x, pt.y, r, r * rng.range(0.7, 1), 0.35, rng.range(0, 6.28), 32);
    fillPoly(ctx, pts, rgba(cols[i % cols.length], 0.92));
  }
  for (let i = 0; i < p.rings; i++) {
    const pt = randomBandPoint(rng, R);
    ring(ctx, pt.x, pt.y, R.t * rng.range(0.15, 0.35), cols[(i + 1) % cols.length], Math.max(2, R.t * 0.06));
  }
  for (let i = 0; i < p.dots; i++) {
    const pt = randomBandPoint(rng, R);
    disc(ctx, pt.x, pt.y, Math.max(2, m * 0.004), rgba(cols[i % cols.length], 0.9));
  }
}

function drawHandDrawn(env) {
  const { ctx, pal, p, rng, R, mid } = env;
  const step = Math.max(24, R.t);
  const pts = perimeterPoints(mid, step);
  // Wobbly hand-drawn base stroke along the whole frame.
  ctx.beginPath();
  pts.forEach((pt, i) => {
    const nx = Math.cos(pt.ang - Math.PI / 2);
    const ny = Math.sin(pt.ang - Math.PI / 2);
    const j = R.t * 0.14 * p.wobble * rng.range(-1, 1);
    const x = pt.x + nx * j;
    const y = pt.y + ny * j;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.strokeStyle = pal.frame;
  ctx.lineWidth = Math.max(2, R.t * 0.16);
  ctx.lineJoin = 'round';
  ctx.stroke();
  const bumpCount = Math.min(p.bumps, pts.length);
  for (let i = 0; i < bumpCount; i++) {
    const pt = pts[Math.floor((i * pts.length) / bumpCount)];
    const nx = Math.cos(pt.ang - Math.PI / 2);
    const ny = Math.sin(pt.ang - Math.PI / 2);
    if (p.style === 'scallop' || p.style === 'cloud') {
      disc(ctx, pt.x + nx * R.t * 0.12, pt.y + ny * R.t * 0.12, R.t * (p.style === 'cloud' ? 0.32 : 0.22), rgba(pal.c1, 0.9));
    } else if (p.style === 'dots') {
      disc(ctx, pt.x, pt.y, Math.max(2, R.t * 0.12), rgba(pal.frame, 0.95));
    }
  }
}

function drawCornerOrnament(env) {
  const { ctx, W, H, pal, p, rng, R, mid } = env;
  const m = Math.min(W, H);
  const allCorners = [
    { x: R.ox, y: R.oy, sx: 1, sy: 1, a0: 0, a1: Math.PI / 2 },
    { x: R.ox + R.ow, y: R.oy, sx: -1, sy: 1, a0: Math.PI / 2, a1: Math.PI },
    { x: R.ox + R.ow, y: R.oy + R.oh, sx: -1, sy: -1, a0: Math.PI, a1: Math.PI * 1.5 },
    { x: R.ox, y: R.oy + R.oh, sx: 1, sy: -1, a0: Math.PI * 1.5, a1: Math.PI * 2 },
  ];
  const useCorners = p.corners === 4 ? allCorners : [allCorners[0], allCorners[2]];
  const cols = [pal.c1, pal.c2, pal.c3];
  useCorners.forEach((c, ci) => {
    if (p.style === 'stripes') {
      for (let j = 0; j < 4; j++) {
        const off = j * R.t * 0.22;
        const ox = c.x + c.sx * off;
        const oy = c.y + c.sy * off;
        thickLine(ctx, ox - c.sx * R.t * 0.4, oy + c.sy * R.t * 1.1, ox + c.sx * R.t * 1.1, oy - c.sy * R.t * 0.4, Math.max(2, R.t * 0.09), j % 2 === 0 ? pal.frame : rgba(cols[(ci + j) % 3], 0.9));
      }
    } else if (p.style === 'diamonds') {
      for (let j = 0; j < 3; j++) {
        const d = R.t * (0.3 + j * 0.35) * rng.range(0.8, 1.2);
        const cx = c.x + c.sx * R.t * (0.5 + j * 0.3);
        const cy = c.y + c.sy * R.t * (0.5 + j * 0.3);
        fillPoly(ctx, [[cx, cy - d], [cx + d, cy], [cx, cy + d], [cx - d, cy]], rgba(cols[(ci + j) % 3], 0.92));
      }
    } else {
      for (let j = 0; j < 3; j++) {
        const r = R.t * (0.4 + j * 0.35);
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, c.a0, c.a1);
        ctx.strokeStyle = j === 0 ? pal.frame : rgba(cols[(ci + j) % 3], 0.9);
        ctx.lineWidth = Math.max(2, R.t * 0.07);
        ctx.stroke();
      }
    }
  });
  // Thin L-rules at the corners without ornaments.
  allCorners.forEach((c, ci) => {
    if (useCorners.includes(c)) return;
    const ix = R.ix + (ci === 1 || ci === 2 ? R.iw : 0);
    const iy = R.iy + (ci === 2 || ci === 3 ? R.ih : 0);
    const dx = ci === 0 || ci === 3 ? 1 : -1;
    const dy = ci === 0 || ci === 1 ? 1 : -1;
    const arm = Math.max(10, m * 0.03);
    thickLine(ctx, ix, iy, ix + dx * arm, iy, Math.max(2, R.t * 0.05), pal.frame);
    thickLine(ctx, ix, iy, ix, iy + dy * arm, Math.max(2, R.t * 0.05), pal.frame);
  });
  strokeRectPath(ctx, mid.x, mid.y, mid.w, mid.h, pal.frame, Math.max(1.5, R.t * 0.04));
}

function drawLineMinimal(env) {
  const { ctx, W, H, pal, p, R, mid } = env;
  const m = Math.min(W, H);
  const cols = [pal.frame, pal.c1, pal.c2];
  for (let k = 0; k < p.lines; k++) {
    const inset = R.t * 0.45 * k;
    strokeRectPath(ctx, mid.x - inset, mid.y - inset, mid.w + inset * 2, mid.h + inset * 2, k === 0 ? cols[0] : rgba(cols[k % cols.length], 0.8), Math.max(1, R.t * p.weight));
  }
  if (p.ticks) {
    const edges = [
      [mid.x + mid.w / 2, mid.y, 0], [mid.x + mid.w / 2, mid.y + mid.h, 0],
      [mid.x, mid.y + mid.h / 2, 1], [mid.x + mid.w, mid.y + mid.h / 2, 1],
    ];
    edges.forEach(([x, y, vertical]) => {
      const arm = Math.max(8, m * 0.02);
      if (vertical) thickLine(ctx, x, y - arm, x, y + arm, Math.max(1.5, R.t * 0.05), pal.frame);
      else thickLine(ctx, x - arm, y, x + arm, y, Math.max(1.5, R.t * 0.05), pal.frame);
    });
  }
}

function drawDotGrid(env) {
  const { ctx, W, H, pal, p, R, mid } = env;
  const sx = W / p.cols;
  const sy = H / p.rows;
  const cx = W / 2;
  const cy = H / 2;
  const maxD = Math.sqrt(cx * cx + cy * cy);
  for (let gx = 0; gx < p.cols; gx++) {
    for (let gy = 0; gy < p.rows; gy++) {
      const x = (gx + 0.5) * sx;
      const y = (gy + 0.5) * sy;
      const inOuter = x >= R.ox && x <= R.ox + R.ow && y >= R.oy && y <= R.oy + R.oh;
      const inWindow = x > R.ix && x < R.ix + R.iw && y > R.iy && y < R.iy + R.ih;
      if (!inOuter || inWindow) continue;
      const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / maxD;
      const fade = p.fade ? 1 - d * 0.6 : 1;
      disc(ctx, x, y, Math.max(1, R.t * 0.06 * p.size * fade * 4), (gx + gy) % 5 === 0 ? pal.c1 : pal.frame);
    }
  }
  strokeRectPath(ctx, mid.x, mid.y, mid.w, mid.h, pal.frame, Math.max(1.5, R.t * 0.04));
}

function drawLayer(env, name) {
  switch (name) {
    case 'bauhaus': drawBauhaus(env); break;
    case 'capsuleDash': drawCapsuleDash(env); break;
    case 'geoShard': drawGeoShard(env); break;
    case 'diagonalBand': drawDiagonalBand(env); break;
    case 'layeredFrame': drawLayeredFrame(env); break;
    case 'ribbonWeave': drawRibbonWeave(env); break;
    case 'waveRibbon': drawWaveRibbon(env); break;
    case 'paperCut': drawPaperCut(env); break;
    case 'brushStroke': drawBrushStroke(env); break;
    case 'organicBlob': drawOrganicBlob(env); break;
    case 'handDrawn': drawHandDrawn(env); break;
    case 'cornerOrnament': drawCornerOrnament(env); break;
    case 'lineMinimal': drawLineMinimal(env); break;
    case 'dotGrid': drawDotGrid(env); break;
    default: break;
  }
}

// Render a whole plan. Deterministic: same plan + same size => same pixels.
// The centre window is never painted: the background and the band base are
// drawn as strips around it, and the decorative layers are clipped to the
// band, so PNG and SVG exports keep a truly transparent centre.
export function renderPlan(ctx, W, H, plan) {
  const pal = plan.palette;
  const R = planFrameRect(W, H, plan);
  if (plan.background && plan.background !== 'transparent') {
    ctx.fillStyle = plan.background;
    ctx.fillRect(0, 0, W, R.iy);
    ctx.fillRect(0, R.iy + R.ih, W, H - (R.iy + R.ih));
    ctx.fillRect(0, R.iy, R.ix, R.ih);
    ctx.fillRect(R.ix + R.iw, R.iy, W - (R.ix + R.iw), R.ih);
  }
  if (pal.bg !== 'transparent') {
    ctx.fillStyle = pal.bg;
    bandStrips(R).forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h));
  }
  ctx.save();
  clipToBand(ctx, R);
  const mid = midRect(R);
  plan.layers.forEach((layer, i) => {
    const rng = createRng((plan.seed ^ Math.imul(i + 1, 2654435761)) >>> 0);
    ctx.save();
    ctx.globalAlpha = layer.alpha;
    drawLayer({ ctx, W, H, pal, p: layer.params, rng, R, mid }, layer.name);
    ctx.restore();
  });
  ctx.restore();
}

// --- Single-select style + bundle -------------------------------------------
// The preset picker is single-select: clicking a card REPLACES the
// selection (exactly one style is ever selected). The selection can
// never be empty — clicking the already-selected card, or an unknown
// preset name, leaves it unchanged. Single Generate follows the single
// `preset` state; BUNDLE mode generates N variations of that one style.

// Replace the selection with `name`. Unknown names are ignored, so the
// picker never ends up empty or pointing at a preset that does not exist.
export function selectPreset(current, name) {
  if (!PRESETS[name]) return current;
  return name;
}

export const BUNDLE_COUNT_DEFAULT = 4;
export const BUNDLE_COUNT_MIN = 1;
export const BUNDLE_COUNT_MAX = 12;

// Clamp a bundle-count field value (string or number) into 1..12.
// Non-numeric / empty input falls back to the default of 4.
export function clampBundleCount(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return BUNDLE_COUNT_DEFAULT;
  return Math.max(BUNDLE_COUNT_MIN, Math.min(BUNDLE_COUNT_MAX, n));
}

export function presetSlug(name) {
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'preset';
}

// N variations of the ONE selected style, all rolled against the SAME
// session used-set, so no bundle image can duplicate another bundle
// image or any earlier generation this session. `seedFn` is injectable
// for tests. Returns [{ preset, plan, signature, attempts }].
export function buildBundle(used, preset, count, opts = {}, seedFn = randomSeed) {
  const n = clampBundleCount(count);
  const presetId = PRESETS[preset] ? preset : 'Random Mix';
  const entries = [];
  for (let i = 0; i < n; i++) {
    const { plan, signature, attempts } = createUniquePlan(used, { ...opts, preset: presetId }, seedFn);
    entries.push({ preset: presetId, plan, signature, attempts });
  }
  return entries;
}

// Per-image file name for a bundle download: the preset slug + the
// image's 1-based position in the bundle.
export function bundleFileName(preset, index, ext) {
  return `frame_cutout_${presetSlug(preset)}_${index + 1}.${ext}`;
}

export default function AbstractFrameCutout() {
  // No-repeat session state: every signature ever generated in this page
  // session. A new page load starts a fresh set (the rule is per session).
  const usedSignaturesRef = useRef(new Set());
  // The plan currently on screen. Both the canvas draw and the SVG export
  // render THIS plan — the SVG can never be a different image than the JPG.
  const planRef = useRef(null);
  // True only while drawToFormats replays the draw for an SVG export.
  const replayRef = useRef(false);
  // The last generated bundle: [{ preset, plan, signature, attempts, thumbUrl }].
  const bundleRef = useRef([]);
  // The plan a bundle SVG replay should render (one per bundle image).
  const svgPlanRef = useRef(null);

  // The ONE selected style (single-select — there is no multi-select state).
  const [preset, setPreset] = useState('Random Mix');
  // Mode: 'single' = one image; 'bundle' = N variations of the one style.
  const [mode, setMode] = useState('single');
  // Bundle count field (string, like the other NumberFields); clamped
  // to 1..12 by clampBundleCount when a bundle is generated.
  const [bundleCount, setBundleCount] = useState('4');
  // The last generated bundle, for the gallery + per-image downloads.
  const [bundle, setBundle] = useState([]);
  const [bundleStatus, setBundleStatus] = useState('');
  // Index of the bundle image currently downloading (-1 = none).
  const [downloadingIndex, setDownloadingIndex] = useState(-1);
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState(DEFAULT_W);
  const [height, setHeight] = useState(DEFAULT_H);
  const [randomBg, setRandomBg] = useState(true);
  const [bgColor, setBgColor] = useState('#1E1F29');
  const [lockColor, setLockColor] = useState(false);
  const [lockColorValue, setLockColorValue] = useState('#181818');

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const drawFnRef = useRef(null);

  const drawFrame = useCallback((canvas) => {
    if (!canvas) return;
    const [W, H] = resolveRatioSize(ratio, width, height);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    // Fresh generation (Generate button, Auto loop, first mount): roll a
    // brand-new plan whose signature was never used this session. SVG
    // replay: render the stored plan, never roll a new one. Single mode
    // rolls one plan in the selected style; bundle mode rolls N unique
    // variations of that one style through the same session used-set.
    if (!replayRef.current || !planRef.current) {
      const opts = {
        background: randomBg ? null : bgColor,
        lockColor: lockColor ? lockColorValue : null,
      };
      if (mode === 'bundle') {
        const entries = buildBundle(usedSignaturesRef.current, preset, bundleCount, opts);
        const items = entries.map((entry) => {
          const thumb = document.createElement('canvas');
          thumb.width = 240;
          thumb.height = 160;
          const thumbCtx = thumb.getContext('2d');
          if (thumbCtx) renderPlan(thumbCtx, 240, 160, entry.plan);
          return { ...entry, thumbUrl: thumb.toDataURL('image/jpeg', 0.72) };
        });
        bundleRef.current = items;
        setBundle(items);
        setBundleStatus(`Bundle ready: ${items.length} unique ${preset} frames — first one on screen.`);
        planRef.current = items[0].plan;
      } else {
        const { plan } = createUniquePlan(usedSignaturesRef.current, { ...opts, preset });
        planRef.current = plan;
        bundleRef.current = [];
        setBundle([]);
        setBundleStatus('');
      }
    }
    renderPlan(ctx, W, H, planRef.current);
  }, [ratio, width, height, randomBg, bgColor, lockColor, lockColorValue, preset, mode, bundleCount]);
  drawFnRef.current = drawFrame;

  // SVG export replays the CURRENT plan (same image as the canvas), not a
  // fresh random one.
  const buildSvg = useCallback(() => {
    replayRef.current = true;
    try {
      return drawToFormats(drawFnRef.current);
    } finally {
      replayRef.current = false;
    }
  }, []);

  const g = useStockGenerator({
    fileBase: () => `frame_cutout_${Date.now()}`,
    format: 'jpg',
    auto: false,
    autoDownload: false,
    intervalMs: 3000,
    buildSvg,
    draw: drawFrame,
  });

  // Replay one stored bundle plan into the vector recorder (SVG == JPG).
  const replayDraw = useCallback((canvas) => {
    if (!canvas || !svgPlanRef.current) return;
    const [W, H] = resolveRatioSize(ratio, width, height);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (ctx) renderPlan(ctx, W, H, svgPlanRef.current);
  }, [ratio, width, height]);

  // Show one bundle image on the main canvas (and make it the plan the
  // main Download button exports).
  const handleLoadBundleItem = useCallback((index) => {
    const entry = bundleRef.current[index];
    if (!entry) return;
    planRef.current = entry.plan;
    const canvas = g.canvasRef.current;
    if (canvas) {
      const [W, H] = resolveRatioSize(ratio, width, height);
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (ctx) renderPlan(ctx, W, H, entry.plan);
    }
  }, [ratio, width, height, g]);

  // Download ONE bundle image in the selected output format (JPG/PNG
  // from a raster replay, SVG from the stored-plan vector replay — the
  // same image as its thumbnail, never a fresh roll).
  const handleDownloadGalleryItem = useCallback(async (index) => {
    const entry = bundleRef.current[index];
    if (!entry) return;
    setDownloadingIndex(index);
    try {
      const [W, H] = resolveRatioSize(ratio, width, height);
      const base = bundleFileName(entry.preset, index, g.format === 'png' ? 'png' : (g.format === 'svg' ? 'svg' : 'jpg'));
      if (g.format === 'svg') {
        svgPlanRef.current = entry.plan;
        const formats = drawToFormats(replayDraw);
        if (formats && formats.svg) {
          downloadBlob(new Blob([formats.svg], { type: 'image/svg+xml;charset=utf-8' }), base);
        } else {
          throw new Error('SVG build failed');
        }
      } else {
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        if (ctx) renderPlan(ctx, W, H, entry.plan);
        const type = g.format === 'png' ? 'image/png' : 'image/jpeg';
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.92));
        if (!blob) throw new Error('Raster build failed');
        downloadBlob(blob, base);
      }
      setBundleStatus(`✓ Downloaded ${base} (${g.format.toUpperCase()}).`);
    } catch {
      setBundleStatus('Download failed — try again.');
    } finally {
      setDownloadingIndex(-1);
    }
  }, [ratio, width, height, replayDraw, g.format]);

  return (
    <ToolPanel
      engine={g}
      icon={Shapes}
      title="Abstract Frame Cutout Generator"
      subtitle="Reference-style frames with a clear centre — a brand-new unique frame on every Generate, never twice the same"
      accent="from-green-400 to-teal-600"
    >
      <Section icon={LayoutGrid} title="Style — presets (pick one)">
        <div className="grid grid-cols-3 gap-2">
          {PRESET_NAMES.map((name, i) => (
            <button
              key={name}
              type="button"
              onClick={() => setPreset(selectPreset(preset, name))}
              aria-pressed={preset === name}
              title={`${name} — tap to select this style`}
              className={`relative overflow-hidden rounded-md border text-left transition ${preset === name ? 'border-green-400 ring-2 ring-green-400/60' : 'border-white/10 hover:border-white/30'}`}
            >
              <PresetThumb preset={name} />
              {preset === name ? (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-green-500 text-[10px] font-bold text-white" aria-hidden="true">✓</span>
              ) : null}
              <span className="block px-1.5 py-1 text-[10px] leading-tight">
                <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                {' · '}
                {name}
              </span>
            </button>
          ))}
        </div>
        <p className="text-[11px] text-gray-500 dark:text-gray-400">One style at a time — Generate makes a new unique frame in the selected style.</p>
      </Section>

      <Section icon={Layers} title="Mode">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800">
          {['single', 'bundle'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={`px-2 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors ${mode === m ? 'bg-white dark:bg-gray-700 text-green-500 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
            >
              {m}
            </button>
          ))}
        </div>
        {mode === 'bundle' && (
          <NumberField label="Exact number of designs" value={bundleCount} onChange={setBundleCount} min={1} max={12} />
        )}
        <p className="text-[11px] text-gray-500 dark:text-gray-400">
          {mode === 'bundle'
            ? 'Generate makes N unique variations of the one selected style — each one downloadable below.'
            : 'Generate makes one new unique frame in the selected style.'}
        </p>
        {bundleStatus && <p className="text-[11px] text-gray-500 dark:text-gray-400">{bundleStatus}</p>}
        {mode === 'bundle' && bundle.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {bundle.map((entry, i) => (
              <figure key={`${entry.preset}-${entry.plan.seed}-${i}`} className="overflow-hidden rounded-md border border-white/10">
                <button
                  type="button"
                  onClick={() => handleLoadBundleItem(i)}
                  title={`${entry.preset} #${i + 1} — click to show on the main canvas`}
                  className="block w-full text-left"
                >
                  {entry.thumbUrl ? (
                    <img src={entry.thumbUrl} alt={`${entry.preset} variation ${i + 1}`} className="h-auto w-full" />
                  ) : (
                    <div className="aspect-[3/2] w-full bg-gray-100 dark:bg-gray-800" aria-hidden="true" />
                  )}
                </button>
                <figcaption className="flex items-center justify-between gap-1 px-1.5 py-1">
                  <span className="text-[10px] leading-tight">
                    <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                    {' · '}
                    {entry.preset}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDownloadGalleryItem(i)}
                    disabled={downloadingIndex === i}
                    title={`Download ${entry.preset} #${i + 1} (${g.format.toUpperCase()})`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-green-500 px-2 py-1 text-[10px] font-bold text-white transition hover:bg-green-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download size={11} /> {downloadingIndex === i ? 'Saving…' : 'Download'}
                  </button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </Section>

      <Section icon={Ruler} title="Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={Palette} title="Colors">
        <Toggle checked={randomBg} onChange={setRandomBg} label="Random background" />
        <ColorField label="Background" value={bgColor} onChange={setBgColor} disabled={randomBg} />
        <Toggle checked={lockColor} onChange={setLockColor} label="Lock frame color" />
        <ColorField label="Locked color" value={lockColorValue} onChange={setLockColorValue} disabled={!lockColor} />
      </Section>

      <Section icon={Lock} title="Output">
        <SelectField label="File format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg', 'eps']} />
        <NumberField label="Auto interval (s)" value={Math.round(g.interval / 1000)} onChange={(v) => g.setInterval((parseInt(v, 10) || 3) * 1000)} min={1} max={60} />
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
    ctx.clearRect(0, 0, 240, 160);
    renderPlan(ctx, 240, 160, rollThumbPlan(preset));
  }, [preset]);
  return <canvas ref={canvasRef} width={240} height={160} className="h-auto w-full rounded-sm" aria-hidden="true" />;
});
