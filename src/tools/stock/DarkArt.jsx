/* Circuit Generator — Dark Art rework (2026-11-27).
 *
 * User scope: rename the tool to "Circuit Generator"; keep ONLY the
 * Circuit preset (main) and add closely-related Circuit variants; drop
 * every other preset design. The old multi-style presets and their draw
 * code are gone — this file draws circuit boards only.
 *
 * HARD RULE (user, applies to every tool):
 * "ek image duibar gen korbe na, per genaret e new image make korbe" —
 * NEVER generate the same image twice; EVERY Generate produces a NEW
 * unique image. How it is enforced here (same pattern as Neon):
 *   - Every generation rolls a crypto-random seed (randomSeed).
 *   - rollPlan(seed) deterministically samples a full board (grid,
 *     traces, nodes, buses, variant) from that seed.
 *   - planSignature(plan) is a stable string of the board's content
 *     (NOT the seed) — two plans with the same signature would render
 *     the same image.
 *   - createUniquePlan keeps a session-level Set of used signatures and
 *     re-rolls with a fresh seed until the signature is new (with a
 *     variant-bump fallback so it can never return a repeat).
 *   - The canvas draw and the SVG replay render the SAME stored plan
 *     (planRef), so the exported SVG matches the JPG on screen.
 * Seeded determinism is kept: rollPlan(same seed, same opts) always gives
 * the same plan, so a board can be reproduced from its seed.
 */

import React, { useRef, useState, useCallback } from 'react';
import { CircuitBoard, Palette, Ruler, Image as ImageIcon, RefreshCw, ArrowLeftRight, Layers, Archive } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, RATIO_SIZES, resolveRatioSize, downloadBlob } from './utils';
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
// monotonic counter, so two calls in the same microsecond still get
// different seeds (a bare time-derived value collides in a tight loop).
let fallbackCounter = 0;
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
  fallbackCounter = (fallbackCounter + 1) >>> 0;
  return ((Math.imul(t ^ 0x9e3779b9, 2654435761) ^ p ^ Math.imul(fallbackCounter, 0x85ebca6b)) >>> 0) || 1;
}

// Quantise a sampled value so plan signatures are stable strings.
const q = (v) => Math.round(v * 1000) / 1000;

function hexToRgba(hex, alpha = 1) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// A fresh random palette (for the "Randomize Colors" button) from one
// seeded RNG — three accent colours + a dark board background.
export function randomPalette(seed) {
  const rng = createRng(seed >>> 0 || 1);
  const colorFromRng = () => {
    const hue = Math.floor(rng.next() * 360);
    const sat = Math.floor(70 + rng.next() * 30);
    const lig = Math.floor(40 + rng.next() * 30);
    return hslToHex(hue, sat, lig);
  };
  const bgs = [
    '#000000', '#050508', '#030308', '#02020a',
    '#080010', '#001008', '#100800', '#080008',
    '#000510', '#001520', '#150010', '#100500',
  ];
  return {
    c1: colorFromRng(),
    c2: colorFromRng(),
    c3: colorFromRng(),
    bg: bgs[rng.int(0, bgs.length - 1)],
  };
}

// --- Presets: Circuit family only -------------------------------------------
// Every preset is a parameter set for the same board sampler — grid pitch,
// trace count / length / width, glow, node count, and whether the board
// carries parallel bus lines. Nothing outside the Circuit family ships.
export const PRESETS = {
  circuit: {
    label: 'Circuit',
    grid: [0.03, 0.08],
    traces: [20, 50],
    segs: [4, 20],
    steps: [1, 5],
    width: [0.0004, 0.001],
    glow: 10,
    nodes: [10, 30],
    nodeR: [0.1, 0.3],
    bus: false,
  },
  'circuit-dense': {
    label: 'Dense Circuit',
    grid: [0.015, 0.03],
    traces: [60, 120],
    segs: [4, 16],
    steps: [1, 4],
    width: [0.0002, 0.0005],
    glow: 6,
    nodes: [20, 50],
    nodeR: [0.08, 0.2],
    bus: false,
  },
  'circuit-minimal': {
    label: 'Minimal Circuit',
    grid: [0.06, 0.12],
    traces: [8, 16],
    segs: [6, 24],
    steps: [2, 8],
    width: [0.0002, 0.0005],
    glow: 0,
    nodes: [4, 10],
    nodeR: [0.1, 0.25],
    bus: false,
  },
  'circuit-glow': {
    label: 'Glow Circuit',
    grid: [0.03, 0.07],
    traces: [15, 35],
    segs: [4, 18],
    steps: [1, 5],
    width: [0.0007, 0.0017],
    glow: 18,
    nodes: [15, 35],
    nodeR: [0.15, 0.35],
    bus: false,
  },
  'circuit-bus': {
    label: 'Bus Circuit',
    grid: [0.04, 0.08],
    traces: [12, 28],
    segs: [3, 10],
    steps: [1, 4],
    width: [0.0004, 0.0009],
    glow: 8,
    nodes: [10, 25],
    nodeR: [0.1, 0.3],
    bus: true,
  },
};
export const PRESET_NAMES = Object.keys(PRESETS);

// --- Plan sampling (deterministic from a seed) ------------------------------
// Positions are grid-cell integers; the cell is square in pixels
// (cell = gridSize * W), so a plan is resolution-independent apart from
// the aspect it was rolled for (stored on the plan; the component always
// rolls a fresh plan when the ratio changes).
function sampleBuses(rng, preset, cols, rows) {
  if (!preset.bus) return [];
  const count = rng.int(3, 6);
  const buses = [];
  for (let b = 0; b < count; b++) {
    const orient = rng.int(0, 1); // 0 = horizontal, 1 = vertical
    const pos = orient === 0 ? rng.int(1, rows - 1) : rng.int(1, cols - 1);
    buses.push({
      orient,
      pos,
      color: rng.int(0, 2),
      width: q(rng.range(0.0006, 0.0012)),
    });
  }
  return buses;
}

function sampleTraces(rng, preset, cols, rows, buses) {
  const count = rng.int(preset.traces[0], preset.traces[1]);
  const traces = [];
  for (let t = 0; t < count; t++) {
    // Half the traces on a bus board branch off a bus line, starting on
    // the bus and leaving it at a right angle — the classic bus + stub
    // look. The rest start anywhere on the grid.
    let gx;
    let gy;
    let onBus = null;
    if (preset.bus && buses.length > 0 && rng.chance(0.5)) {
      onBus = buses[rng.int(0, buses.length - 1)];
      if (onBus.orient === 1) {
        gx = onBus.pos;
        gy = rng.int(0, rows);
      } else {
        gx = rng.int(0, cols);
        gy = onBus.pos;
      }
    } else {
      gx = rng.int(0, cols);
      gy = rng.int(0, rows);
    }
    const pts = [[gx, gy]];
    const segs = rng.int(preset.segs[0], preset.segs[1]);
    for (let s = 0; s < segs; s++) {
      let dir;
      if (s === 0 && onBus) {
        // First step leaves the bus at a right angle.
        dir = onBus.orient === 1 ? rng.pick([0, 2]) : rng.pick([1, 3]);
      } else {
        dir = rng.int(0, 3);
      }
      const steps = rng.int(preset.steps[0], preset.steps[1]);
      if (dir === 0) gx = Math.min(cols, gx + steps);
      else if (dir === 1) gy = Math.min(rows, gy + steps);
      else if (dir === 2) gx = Math.max(0, gx - steps);
      else gy = Math.max(0, gy - steps);
      const last = pts[pts.length - 1];
      if (last[0] !== gx || last[1] !== gy) pts.push([gx, gy]);
    }
    traces.push({
      pts,
      color: rng.int(0, 2),
      alpha: q(rng.range(0.3, 0.9)),
      width: q(rng.range(preset.width[0], preset.width[1])),
    });
  }
  return traces;
}

function sampleNodes(rng, preset, cols, rows) {
  const count = rng.int(preset.nodes[0], preset.nodes[1]);
  const nodes = [];
  for (let n = 0; n < count; n++) {
    nodes.push({
      gx: rng.int(0, cols),
      gy: rng.int(0, rows),
      r: q(rng.range(preset.nodeR[0], preset.nodeR[1])),
      color: rng.int(0, 2),
    });
  }
  return nodes;
}

// A plan is the complete, deterministic recipe for one board. Same seed +
// same opts => byte-identical plan (deepEqual), so any board can be
// reproduced from its seed.
export function rollPlan(seed, opts = {}) {
  const rng = createRng(seed);
  const presetId = opts.preset && PRESETS[opts.preset] ? opts.preset : 'circuit';
  const preset = PRESETS[presetId];
  const palette = opts.customPalette || { bg: '#000000', c1: '#0066ff', c2: '#00ffff', c3: '#ff0066' };
  const aspect = opts.aspect && opts.aspect > 0 ? q(opts.aspect) : 1.5;
  const gridSize = q(rng.range(preset.grid[0], preset.grid[1]));
  const cols = Math.max(4, Math.floor(1 / gridSize));
  const rows = Math.max(4, Math.floor(1 / (gridSize * aspect)));
  const buses = sampleBuses(rng, preset, cols, rows);
  const traces = sampleTraces(rng, preset, cols, rows, buses);
  const nodes = sampleNodes(rng, preset, cols, rows);
  // variant: a small global rotation + offset applied at render time. It is
  // part of the signature, so two otherwise-identical boards with
  // different variants are different images — and it gives the re-roll
  // fallback a guaranteed way to mint a fresh signature.
  const variant = rng.int(0, 999);
  return {
    seed: seed >>> 0,
    preset: presetId,
    palette,
    custom: !!opts.customPalette,
    aspect,
    gridSize,
    lineAlpha: q(rng.range(0.1, 0.25)),
    glow: preset.glow,
    cols,
    rows,
    buses,
    traces,
    nodes,
    variant,
  };
}

// The signature is the plan's CONTENT (preset, palette, grid, traces,
// nodes, buses, variant) — never the seed. Two plans with the same
// signature render the same image; different signatures render different
// images.
export function planSignature(plan) {
  return JSON.stringify([
    plan.preset,
    plan.palette,
    plan.gridSize,
    plan.aspect,
    plan.lineAlpha,
    plan.glow,
    plan.buses,
    plan.traces,
    plan.nodes,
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
// renderPlan is a pure function of the plan — the same plan always renders
// the same pixels, on canvas and in the SVG replay alike.
export function renderPlan(ctx, W, H, plan) {
  const pal = plan.palette;
  const COLORS = [pal.c1, pal.c2, pal.c3];
  const cell = plan.gridSize * W;

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);

  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, hexToRgba(pal.c1, 0.05));
  bgGrad.addColorStop(1, hexToRgba(pal.c2, 0.08));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Small global rotation + offset from the variant dial.
  const rot = ((plan.variant % 360) * 0.01 * Math.PI) / 180;
  const ox = (((plan.variant >> 4) % 41) - 20) * (W / 3000);
  const oy = (((plan.variant >> 9) % 41) - 20) * (W / 3000);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(rot);
  ctx.translate(-W / 2 + ox, -H / 2 + oy);

  // Faint grid.
  ctx.strokeStyle = hexToRgba(pal.c1, plan.lineAlpha * 0.3);
  ctx.lineWidth = 0.5;
  for (let x = 0; x <= W; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += cell) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Parallel bus lines (Bus Circuit only).
  for (const bus of plan.buses) {
    const col = COLORS[bus.color];
    ctx.strokeStyle = hexToRgba(col, 0.85);
    ctx.lineWidth = Math.max(0.5, bus.width * W);
    ctx.shadowBlur = plan.glow * (W / 3000);
    ctx.shadowColor = col;
    ctx.beginPath();
    if (bus.orient === 0) {
      ctx.moveTo(0, bus.pos * cell);
      ctx.lineTo(W, bus.pos * cell);
    } else {
      ctx.moveTo(bus.pos * cell, 0);
      ctx.lineTo(bus.pos * cell, H);
    }
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Traces: Manhattan polylines with a glowing end pad.
  for (const tr of plan.traces) {
    const col = COLORS[tr.color];
    ctx.strokeStyle = hexToRgba(col, tr.alpha);
    ctx.lineWidth = Math.max(0.5, tr.width * W);
    ctx.shadowBlur = plan.glow * (W / 3000);
    ctx.shadowColor = col;
    ctx.beginPath();
    tr.pts.forEach(([gx, gy], i) => {
      const x = gx * cell;
      const y = gy * cell;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    const last = tr.pts[tr.pts.length - 1];
    ctx.fillStyle = hexToRgba(col, tr.alpha);
    ctx.beginPath();
    ctx.arc(last[0] * cell, last[1] * cell, cell * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Nodes: glowing pads.
  for (const nd of plan.nodes) {
    const nx = nd.gx * cell;
    const ny = nd.gy * cell;
    const nr = nd.r * cell;
    const nc = COLORS[nd.color];
    const nGrad = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr * 5);
    nGrad.addColorStop(0, hexToRgba('#ffffff', 0.9));
    nGrad.addColorStop(0.3, hexToRgba(nc, 0.8));
    nGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = nGrad;
    ctx.beginPath();
    ctx.arc(nx, ny, nr * 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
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

export default function DarkArt() {
  // No-repeat session state: every signature ever generated in this page
  // session. A new page load starts a fresh set (the rule is per session:
  // no image twice while you keep generating).
  const usedSignaturesRef = useRef(new Set());
  // The plan currently on screen. Both the canvas draw and the SVG export
  // render THIS plan — the SVG can never be a different image than the JPG.
  const planRef = useRef(null);
  // True only while drawToFormats replays the draw for an SVG export.
  const replayRef = useRef(false);

  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [style, setStyle] = useState('circuit');
  const [selectedPresets, setSelectedPresets] = useState(['circuit']);
  const [bundle, setBundle] = useState(null);
  const [bundleBase, setBundleBase] = useState('');
  const [bundleBusy, setBundleBusy] = useState(false);
  const [bundleNotice, setBundleNotice] = useState('');
  const [zipBusy, setZipBusy] = useState(false);
  const [color1, setColor1] = useState('#0066ff');
  const [color2, setColor2] = useState('#00ffff');
  const [color3, setColor3] = useState('#ff0066');
  const [bgColor, setBgColor] = useState('#000000');
  const [folder, setFolder] = useState('Circuit_Exports');

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const drawFnRef = useRef(null);

  const drawCircuitArt = useCallback((canvas) => {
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
      const { plan } = createUniquePlan(usedSignaturesRef.current, {
        preset: style,
        customPalette: { bg: bgColor, c1: color1, c2: color2, c3: color3 },
        aspect: W / H,
      });
      planRef.current = plan;
    }
    renderPlan(ctx, W, H, planRef.current);
  }, [ratio, width, height, style, bgColor, color1, color2, color3]);
  drawFnRef.current = drawCircuitArt;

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
    fileBase: () => `${folder}_${Date.now()}`,
    format: 'jpg',
    auto: false,
    autoDownload: false,
    intervalMs: 3000,
    buildSvg,
    draw: drawCircuitArt,
  });

  function swapDims() {
    if (ratio === 'landscape') handleRatioChange('portrait');
    else if (ratio === 'portrait') handleRatioChange('landscape');
    else {
      const t = width;
      setWidth(height);
      setHeight(t);
      setRatio('custom');
    }
  }

  function randomizeColors() {
    const p = randomPalette(Date.now());
    setColor1(p.c1);
    setColor2(p.c2);
    setColor3(p.c3);
    setBgColor(p.bg);
  }

  // Multi-select: toggling a preset adds/removes it from the bundle set.
  // Single Generate keeps following the latest picked preset, so the
  // one-image flow is unchanged when only one preset is selected.
  const togglePreset = (id) => {
    if (!selectedPresets.includes(id)) setStyle(id);
    setSelectedPresets((prev) => togglePresetSelection(prev, id));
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
      const [W, H] = resolveRatioSize(ratio, width, height);
      const base = `${folder}_bundle_${Date.now()}`;
      const names = bundleZipFileNames(base, selectedPresets);
      const items = [];
      for (const entry of names) {
        const { plan } = createUniquePlan(usedSignaturesRef.current, {
          preset: entry.preset,
          customPalette: { bg: bgColor, c1: color1, c2: color2, c3: color3 },
          aspect: W / H,
        });
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, W, H);
        renderPlan(ctx, W, H, plan);
        const jpgBlob = await canvasToJpgBlob(canvas);
        planRef.current = plan;
        const built = buildSvg();
        const svgText = built && built.svg ? built.svg : null;
        if (!svgText) throw new Error('SVG build failed');
        items.push({ ...entry, label: PRESETS[entry.preset].label, jpgBlob, svgText, thumbUrl: canvas.toDataURL('image/jpeg', 0.55), plan });
      }
      setBundleBase(base);
      setBundle(items);
      // Show the first bundle image on the main canvas.
      const first = items[0];
      if (first && g.canvasRef.current) {
        const c = g.canvasRef.current;
        c.width = W;
        c.height = H;
        const mainCtx = c.getContext('2d');
        mainCtx.clearRect(0, 0, W, H);
        renderPlan(mainCtx, W, H, first.plan);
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
      icon={CircuitBoard}
      title="Circuit Generator"
      subtitle="PCB traces, pads and bus lines — a brand-new unique board on every Generate, never twice the same"
      accent="from-cyan-500 to-blue-700"
    >
      <Section icon={Ruler} title="Dimensions">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
        <button onClick={swapDims} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
          <ArrowLeftRight size={12} /> Swap orientation
        </button>
      </Section>

      <Section icon={CircuitBoard} title="Circuit Style">
        <div className="grid grid-cols-2 gap-1.5">
          {PRESET_NAMES.map((id) => (
            <button key={id} onClick={() => togglePreset(id)} aria-pressed={selectedPresets.includes(id)} title={`${PRESETS[id].label} — tap to ${selectedPresets.includes(id) ? 'remove from' : 'add to'} the bundle`} className={`px-2 py-1.5 rounded-lg text-[11px] font-bold transition-all border ${selectedPresets.includes(id) ? 'bg-cyan-500 border-cyan-500 text-white' : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-cyan-400'}`}>
              {selectedPresets.includes(id) ? '✓ ' : ''}{PRESETS[id].label}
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
            className="flex-1 rounded-lg bg-cyan-500 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-cyan-600 disabled:cursor-not-allowed disabled:opacity-40"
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

      <Section icon={Palette} title="Color Control">
        <div className="grid grid-cols-2 gap-2">
          <ColorField label="Primary" value={color1} onChange={setColor1} />
          <ColorField label="Secondary" value={color2} onChange={setColor2} />
          <ColorField label="Accent" value={color3} onChange={setColor3} />
          <ColorField label="Background" value={bgColor} onChange={setBgColor} />
        </div>
        <button onClick={randomizeColors} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
          <RefreshCw size={12} /> Randomize Colors
        </button>
      </Section>

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'svg']} />
        <NumberField label="Auto every (seconds)" value={Math.round(g.interval / 1000)} onChange={(v) => g.setInterval((parseInt(v, 10) || 3) * 1000)} min={1} max={60} />
        <Toggle checked={g.autosave} onChange={g.setAutosave} label="Auto download" />
        <label className="block">
          <span className="block text-[11px] text-gray-600 dark:text-gray-300 mb-1">Filename prefix</span>
          <input type="text" value={folder} onChange={(e) => setFolder(e.target.value)} className="w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-cyan-400" />
        </label>
      </Section>
    </ToolPanel>
  );
}
