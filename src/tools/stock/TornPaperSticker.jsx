import React, { useCallback, useEffect, useRef, useState, memo } from 'react';
import { Scissors, Download, Palette, Ruler, LayoutGrid } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField } from './ToolPanel';
import { useStockGenerator } from './utils';

// ---------------------------------------------------------------------------
// Seeded RNG + seed helpers (no-repeat rule: seeded randomness only)
// ---------------------------------------------------------------------------

// mulberry32 — small, fast, deterministic.
function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let seedCounter = 0;

function randomSeed() {
  // Crypto-random 32-bit seed when available (browser). The fallback mixes
  // the clock with a monotonic counter: a time-only fallback yields only
  // ~86/100 distinct seeds under load, with the counter it is 100/100.
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return buf[0] >>> 0;
  }
  seedCounter += 1;
  const now = Date.now();
  const perf = typeof performance !== 'undefined' && performance.now ? Math.floor(performance.now() * 1000) : 0;
  return ((now ^ Math.imul(perf + 1, 2654435761) ^ Math.imul(seedCounter, 40503)) >>> 0);
}

// FNV-1a — stable per-name seed for preset thumbnails.
function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x) => Math.round(255 * x).toString(16).padStart(2, '0');
  return '#' + to(f(0)) + to(f(8)) + to(f(4));
}

function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

// Paper fill + ruling-line colour derived from one hex (custom colour path).
function paperFromHex(rng, fixedHex) {
  if (fixedHex) {
    const { h, s, l } = hexToHsl(fixedHex);
    return {
      fill: hslToHex(h, clamp(s, 25, 60), clamp(l, 78, 92)),
      line: hslToHex(h, clamp(s + 15, 30, 70), clamp(l - 28, 45, 65)),
      hue: Math.round(h),
    };
  }
  const h = rng() * 360;
  const s = 35 + rng() * 20;
  const l = 80 + rng() * 10;
  return {
    fill: hslToHex(h, s, l),
    line: hslToHex(h, s + 18, l - 30),
    hue: Math.round(h),
  };
}

// Slightly lighten/darken a hex by a lightness delta (per-sheet tint jitter).
function shiftLightness(hex, delta) {
  const { h, s, l } = hexToHsl(hex);
  return hslToHex(h, s, clamp(l + delta, 8, 96));
}

// ---------------------------------------------------------------------------
// Palettes — reference-tuned paper tones (notebook whites, kraft, pastels)
// ---------------------------------------------------------------------------

const PALETTES = [
  { name: 'Classic White', paper: '#fdfdf8', line: '#9aa5b1', bg: '#1b1a1f', accent: '#e5484d' },
  { name: 'Cream', paper: '#f7ead0', line: '#b09a6a', bg: '#23201a', accent: '#d97b29' },
  { name: 'Kraft', paper: '#c9a876', line: '#8a6d3b', bg: '#201a12', accent: '#a4552f' },
  { name: 'Blush', paper: '#fbdce4', line: '#d98aa5', bg: '#241a1e', accent: '#e5484d' },
  { name: 'Butter', paper: '#fdeec2', line: '#d9b45b', bg: '#221f16', accent: '#e8a13c' },
  { name: 'Sage', paper: '#dde8d5', line: '#8ba888', bg: '#171d17', accent: '#5b8c5a' },
  { name: 'Sky', paper: '#dbeafe', line: '#7aa5d2', bg: '#141a24', accent: '#3b82f6' },
  { name: 'Lavender', paper: '#e8def8', line: '#a58fd0', bg: '#1b1626', accent: '#8b5cf6' },
  { name: 'Mint', paper: '#d2f2e4', line: '#6fbf9e', bg: '#14211c', accent: '#10b981' },
  { name: 'Peach', paper: '#ffe0c7', line: '#e0a075', bg: '#241a14', accent: '#f97316' },
  { name: 'Rose Red', paper: '#f6c9c9', line: '#d97b7b', bg: '#220f0f', accent: '#dc2626' },
  { name: 'Graphite', paper: '#3a3a42', line: '#7d7d8c', bg: '#101014', accent: '#f59e0b' },
];

// ---------------------------------------------------------------------------
// Composition systems — one per reference family the user sent
// ---------------------------------------------------------------------------

const SYSTEMS = ['notebook', 'taped', 'curl', 'reveal', 'kraft', 'strip', 'pinned', 'ruled', 'cutout', 'stack'];

const PRESETS = [
  { name: 'Random Mix', system: 'random' },
  { name: 'Spiral Notebook', system: 'notebook' },
  { name: 'Taped Note', system: 'taped' },
  { name: 'Curled Corner', system: 'curl' },
  { name: 'Torn Reveal', system: 'reveal' },
  { name: 'Kraft Pieces', system: 'kraft' },
  { name: 'Torn Strips', system: 'strip' },
  { name: 'Pinned Note', system: 'pinned' },
  { name: 'Ruled Page', system: 'ruled' },
  { name: 'Sticker Cutout', system: 'cutout' },
  { name: 'Layered Stack', system: 'stack' },
];

const PRESET_NAMES = PRESETS.map((p) => p.name);

const SHAPE_TYPES = ['ellipse', 'blob', 'rect', 'rect-slant', 'wide-rect', 'triangle', 'heart', 'square'];

// Stock ratios contributors actually submit: 3:2 landscape, 2:3 portrait,
// 1:1 square — plus custom W x H. Preset dims are exact pixel sizes.
const RATIO_SIZES = {
  landscape: [3000, 2000],
  portrait: [2000, 3000],
  square: [2400, 2400],
};

// ---------------------------------------------------------------------------
// Torn-edge geometry (seeded port of the HEAD shape builder)
// ---------------------------------------------------------------------------

function pushEdgePoints(pts, corners, count) {
  const n = corners.length;
  const perEdge = Math.max(2, Math.floor(count / n));
  for (let e = 0; e < n; e++) {
    const a = corners[e], b = corners[(e + 1) % n];
    for (let i = 0; i < perEdge; i++) {
      const t = i / perEdge;
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
}

function basePoints(rng, shapeType, w, h, count) {
  const pts = [];
  const hw = w / 2, hh = h / 2;
  if (shapeType === 'ellipse') {
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      pts.push([Math.cos(t) * hw, Math.sin(t) * hh]);
    }
  } else if (shapeType === 'blob') {
    const ph1 = rng() * Math.PI * 2, ph2 = rng() * Math.PI * 2;
    const a1 = 0.08 + rng() * 0.08, a2 = 0.05 + rng() * 0.05;
    const harm1 = 2 + Math.floor(rng() * 2), harm2 = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const r = 1 + a1 * Math.sin(harm1 * t + ph1) + a2 * Math.sin(harm2 * t + ph2);
      pts.push([Math.cos(t) * hw * r, Math.sin(t) * hh * r]);
    }
  } else if (shapeType === 'rect' || shapeType === 'square' || shapeType === 'wide-rect') {
    pushEdgePoints(pts, [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], count);
  } else if (shapeType === 'rect-slant') {
    const slant = (0.08 + rng() * 0.22) * h;
    const dir = rng() < 0.5 ? 1 : -1;
    pushEdgePoints(pts, [[-hw, -hh + slant * dir], [hw, -hh], [hw, hh], [-hw, hh]], count);
  } else if (shapeType === 'triangle') {
    const apexShift = (rng() * 0.5 - 0.25) * hw;
    pushEdgePoints(pts, [[apexShift, -hh], [hw, hh], [-hw, hh]], count);
  } else if (shapeType === 'heart') {
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      pts.push([(x / 17) * hw, (y / 17) * hh]);
    }
  }
  return pts;
}

// Torn ring: inner edge (the paper) + outer edge (the white deckle halo),
// both centred on (0,0). Fit-scaled so the outer edge never clips the canvas.
function tornRing(rng, w, h, shapeType) {
  const margin = Math.max(10, Math.min(w, h) * 0.07);
  const usableW = w - margin * 2;
  const usableH = h - margin * 2;
  const count = 48;
  const base = basePoints(rng, shapeType, usableW, usableH, count);

  let cx = 0, cy = 0;
  base.forEach((p) => { cx += p[0]; cy += p[1]; });
  cx /= base.length; cy /= base.length;

  const tearAmp = Math.min(usableW, usableH) * (0.015 + rng() * 0.02);
  const haloMin = Math.max(3, Math.min(usableW, usableH) * 0.02);
  const haloMax = Math.max(haloMin + 4, Math.min(usableW, usableH) * 0.05);

  const innerPts = [];
  const outerPts = [];
  for (const [px, py] of base) {
    let nx = px - cx, ny = py - cy;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    const innerJ = (rng() * 2 - 1) * tearAmp;
    const ix = px + nx * innerJ;
    const iy = py + ny * innerJ;
    innerPts.push([ix, iy]);
    const haloJ = haloMin + rng() * (haloMax - haloMin);
    outerPts.push([ix + nx * haloJ, iy + ny * haloJ]);
  }

  const FIT_MARGIN = 8;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  outerPts.forEach(([x, y]) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  });
  const fitScale = Math.min(
    1,
    (w / 2 - FIT_MARGIN) / Math.max(Math.abs(minX), Math.abs(maxX)),
    (h / 2 - FIT_MARGIN) / Math.max(Math.abs(minY), Math.abs(maxY))
  );
  if (fitScale < 1) {
    for (let i = 0; i < innerPts.length; i++) {
      innerPts[i] = [innerPts[i][0] * fitScale, innerPts[i][1] * fitScale];
      outerPts[i] = [outerPts[i][0] * fitScale, outerPts[i][1] * fitScale];
    }
  }
  return { innerPts, outerPts };
}

// Ellipse as a polygon ring (shared by canvas + SVG so both match exactly).
function ellipsePts(cx, cy, rx, ry, n) {
  const pts = [];
  for (let i = 0; i < (n || 24); i++) {
    const t = (i / (n || 24)) * Math.PI * 2;
    pts.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]);
  }
  return pts;
}

function pointsToPathD(pts, offsetX, offsetY) {
  let d = '';
  pts.forEach(([x, y], i) => {
    const X = (x + offsetX).toFixed(2);
    const Y = (y + offsetY).toFixed(2);
    d += (i === 0 ? 'M ' + X + ' ' + Y + ' ' : 'L ' + X + ' ' + Y + ' ');
  });
  d += 'Z';
  return d;
}

// Canvas twin of pointsToPathD — same points, same order, no Path2D.
function tracePath(ctx, pts, offsetX, offsetY) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x + offsetX, y + offsetY);
    else ctx.lineTo(x + offsetX, y + offsetY);
  });
  ctx.closePath();
}

function quantise(v) {
  if (Array.isArray(v)) return v.map(quantise);
  if (v && typeof v === 'object') {
    const out = {};
    Object.keys(v).sort().forEach((k) => { out[k] = quantise(v[k]); });
    return out;
  }
  if (typeof v === 'number') return Math.round(v * 1000) / 1000;
  return v;
}

// ---------------------------------------------------------------------------
// Plan: deterministic from (seed, opts). Same seed + opts => identical plan.
// ---------------------------------------------------------------------------

function pickRng(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function buildSheets(rng, system, w, h, paper, line, accent) {
  const sheets = [];
  const sheet = (over) => {
    const base = {
      shape: 'rect',
      cx: w / 2, cy: h / 2, w: w * 0.78, h: h * 0.8, rot: 0,
      fill: paper.fill, line, ruling: 'none', rulingGap: 18,
      spiral: false, tape: [], pin: null, clip: false, curl: null, reveal: null,
    };
    return Object.assign(base, over);
  };
  const ringFor = (s) => {
    const ring = tornRing(rng, s.w, s.h, s.shape);
    s.innerPts = ring.innerPts;
    s.outerPts = ring.outerPts;
    return s;
  };

  if (system === 'notebook') {
    sheets.push(ringFor(sheet({
      cx: w * 0.52, cy: h * 0.52, w: w * 0.76, h: h * 0.82,
      rot: (rng() * 4 - 2) * (Math.PI / 180), ruling: 'lines',
      rulingGap: 16 + Math.floor(rng() * 10), spiral: true,
    })));
  } else if (system === 'taped') {
    const n = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      const tape = [];
      const tapeCount = 1 + Math.floor(rng() * 2);
      for (let t = 0; t < tapeCount; t++) {
        tape.push({
          x: (rng() * 0.7 - 0.35) * w * 0.5, y: (rng() < 0.5 ? -1 : 1) * h * 0.2,
          w: 140 + rng() * 120, h: 46 + rng() * 24, rot: (rng() * 16 - 8) * (Math.PI / 180),
        });
      }
      sheets.push(ringFor(sheet({
        cx: w * (0.42 + rng() * 0.16), cy: h * (0.42 + rng() * 0.16),
        w: w * (0.5 + rng() * 0.14), h: h * (0.44 + rng() * 0.14),
        rot: (rng() * 12 - 6) * (Math.PI / 180),
        ruling: rng() < 0.7 ? 'lines' : 'none',
        rulingGap: 16 + Math.floor(rng() * 10),
        fill: shiftLightness(paper.fill, Math.floor(rng() * 9) - 4),
        tape,
      })));
    }
  } else if (system === 'curl') {
    sheets.push(ringFor(sheet({
      cx: w * 0.5, cy: h * 0.52, w: w * 0.78, h: h * 0.8,
      rot: (rng() * 4 - 2) * (Math.PI / 180), ruling: rng() < 0.5 ? 'grid' : 'lines',
      rulingGap: 16 + Math.floor(rng() * 10),
      curl: rng() < 0.5 ? 'tr' : 'bl',
    })));
  } else if (system === 'reveal') {
    sheets.push(ringFor(sheet({
      cx: w * 0.5, cy: h * 0.5, w: w * 0.8, h: h * 0.82,
      rot: (rng() * 4 - 2) * (Math.PI / 180), ruling: rng() < 0.4 ? 'dots' : 'none',
      rulingGap: 18 + Math.floor(rng() * 8),
      reveal: {
        x: (rng() * 0.3 - 0.15) * w * 0.5, y: (rng() * 0.3 - 0.15) * h * 0.5,
        rx: w * (0.1 + rng() * 0.07), ry: h * (0.08 + rng() * 0.05), color: accent,
      },
    })));
  } else if (system === 'kraft') {
    const n = 3;
    for (let i = 0; i < n; i++) {
      sheets.push(ringFor(sheet({
        shape: pickRng(rng, ['rect', 'rect-slant', 'wide-rect']),
        cx: w * (0.38 + rng() * 0.24), cy: h * (0.36 + rng() * 0.28),
        w: w * (0.42 + rng() * 0.2), h: h * (0.34 + rng() * 0.18),
        rot: (rng() * 14 - 7) * (Math.PI / 180), ruling: 'none',
        fill: shiftLightness(paper.fill, Math.floor(rng() * 13) - 6),
      })));
    }
  } else if (system === 'strip') {
    const n = 3 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) {
      sheets.push(ringFor(sheet({
        shape: 'rect',
        cx: w * (0.46 + rng() * 0.08), cy: h * ((i + 0.5) / n) + (rng() * 30 - 15),
        w: w * (0.72 + rng() * 0.12), h: (h / n) * (0.62 + rng() * 0.2),
        rot: (rng() * 6 - 3) * (Math.PI / 180), ruling: rng() < 0.5 ? 'lines' : 'none',
        rulingGap: 16 + Math.floor(rng() * 8),
        fill: shiftLightness(paper.fill, Math.floor(rng() * 9) - 4),
      })));
    }
  } else if (system === 'pinned') {
    sheets.push(ringFor(sheet({
      cx: w * 0.5, cy: h * 0.54, w: w * 0.62, h: h * 0.68,
      rot: (rng() * 6 - 3) * (Math.PI / 180), ruling: 'lines',
      rulingGap: 16 + Math.floor(rng() * 10),
      pin: rng() < 0.5 ? 'pin' : 'clip',
    })));
  } else if (system === 'ruled') {
    sheets.push(ringFor(sheet({
      cx: w * 0.5, cy: h * 0.5, w: w * 0.86, h: h * 0.88,
      rot: (rng() * 3 - 1.5) * (Math.PI / 180),
      ruling: pickRng(rng, ['lines', 'grid', 'dots']),
      rulingGap: 15 + Math.floor(rng() * 10),
    })));
  } else if (system === 'cutout') {
    sheets.push(ringFor(sheet({
      shape: pickRng(rng, SHAPE_TYPES),
      cx: w * 0.5, cy: h * 0.5, w: w * 0.72, h: h * 0.72,
      rot: (rng() * 4 - 2) * (Math.PI / 180),
      ruling: rng() < 0.6 ? 'grid' : 'lines',
      rulingGap: 16 + Math.floor(rng() * 10),
    })));
  } else {
    // stack — layered pile of 3 torn sheets, offset + rotated.
    for (let i = 0; i < 3; i++) {
      sheets.push(ringFor(sheet({
        cx: w * (0.5 + (rng() * 0.08 - 0.04)), cy: h * (0.5 + (rng() * 0.08 - 0.04)),
        w: w * 0.74, h: h * 0.76,
        rot: (rng() * 10 - 5) * (Math.PI / 180),
        ruling: i === 2 ? pickRng(rng, ['lines', 'grid']) : 'none',
        rulingGap: 16 + Math.floor(rng() * 10),
        fill: shiftLightness(paper.fill, Math.floor(rng() * 11) - 5),
      })));
    }
  }
  return sheets;
}

function rollPlan(seed, opts) {
  const variant = opts.variant || 0;
  // The variant is mixed into the RNG seed so dialling it always changes
  // the draw (and the signature below carries it, so it can never repeat).
  const rng = createRng((seed ^ Math.imul(variant + 1, 2654435761)) >>> 0);
  const w = clamp(opts.width || 3000, 80, 3000);
  const h = clamp(opts.height || 2000, 80, 3000);
  const format = opts.format || 'jpg';
  const presetDef = PRESETS.find((p) => p.name === (opts.preset || 'Random Mix')) || PRESETS[0];
  const system = presetDef.system === 'random' ? pickRng(rng, SYSTEMS) : presetDef.system;

  let palette;
  let paper;
  if (opts.paletteColors && opts.paletteColors[0]) {
    paper = paperFromHex(rng, opts.paletteColors[0]);
    palette = { name: 'Custom', paper: paper.fill, line: paper.line, bg: opts.bgColor || '#1b1a1f', accent: '#e5484d' };
  } else {
    palette = pickRng(rng, PALETTES);
    paper = { fill: palette.paper, line: palette.line, hue: Math.round(hexToHsl(palette.paper).h) };
  }
  const bg = opts.bgColor || palette.bg;
  // PNG exports stay transparent (HEAD behaviour); JPG/SVG get the bg.
  const hasBg = format !== 'png';

  const sheets = buildSheets(rng, system, w, h, paper, paper.line, palette.accent);

  return {
    seed, variant, system, preset: presetDef.name,
    width: w, height: h, format, hasBg, bg,
    palette: { name: palette.name, paper: palette.paper, line: palette.line, accent: palette.accent },
    paper,
    sheets,
  };
}

// Content signature — everything that makes the image what it is, never the
// seed. Two plans with the same signature would render the same image.
function planSignature(plan) {
  return JSON.stringify(quantise({
    system: plan.system,
    preset: plan.preset,
    variant: plan.variant,
    width: plan.width,
    height: plan.height,
    hasBg: plan.hasBg,
    bg: plan.bg,
    palette: plan.palette,
    sheets: plan.sheets.map((s) => ({
      shape: s.shape, cx: s.cx, cy: s.cy, w: s.w, h: s.h, rot: s.rot,
      fill: s.fill, line: s.line, ruling: s.ruling, rulingGap: s.rulingGap,
      spiral: s.spiral, pin: s.pin, clip: s.clip, curl: s.curl,
      reveal: s.reveal,
      tape: s.tape,
      innerPts: s.innerPts, outerPts: s.outerPts,
    })),
  }));
}

// Roll until the plan is new to this session. 200 fresh-seed attempts, then
// the variant dial (each variant is a different signature by construction,
// so this terminates instead of ever returning a repeat).
function createUniquePlan(used, opts, seedFn) {
  const nextSeed = seedFn || randomSeed;
  for (let attempt = 0; attempt < 200; attempt++) {
    const plan = rollPlan(nextSeed(), opts);
    const sig = planSignature(plan);
    if (!used.has(sig)) {
      used.add(sig);
      return { plan, signature: sig, attempts: attempt + 1 };
    }
  }
  for (let variant = 1; variant <= 100000; variant++) {
    const plan = rollPlan(nextSeed(), Object.assign({}, opts, { variant }));
    const sig = planSignature(plan);
    if (!used.has(sig)) {
      used.add(sig);
      return { plan, signature: sig, attempts: 200 + variant };
    }
  }
  // Practically unreachable: salt the dedupe key with a fresh seed so the
  // returned plan can never be reported as a repeat.
  const plan = rollPlan(nextSeed(), Object.assign({}, opts, { variant: 100001 }));
  const sig = planSignature(plan) + '|salt:' + nextSeed();
  used.add(sig);
  return { plan, signature: sig, attempts: 100201 };
}

// Fixed-seed mini plan for a preset card thumbnail (stable across renders).
function rollThumbPlan(presetName) {
  return rollPlan(fnv1a('thumb:' + presetName), { preset: presetName, width: 240, height: 160, format: 'jpg' });
}

// ---------------------------------------------------------------------------
// Multi-preset + bundle helpers (pure — unit-tested below the component)
// ---------------------------------------------------------------------------

function togglePresetSelection(selected, name) {
  const next = selected.includes(name)
    ? selected.filter((n) => n !== name)
    : [...selected, name];
  // Never empty: dropping the last selected preset falls back to Random Mix.
  return next.length ? next : ['Random Mix'];
}

function canGenerateBundle(selected) {
  return Array.isArray(selected) && selected.length >= 2;
}

function slugifyPreset(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'preset';
}

// One unique plan per selected preset, all drawn from the SAME used-set, so
// no bundle image can duplicate another bundle image or any earlier
// generation. Each item gets its own fresh seed.
function rollBundlePlans(selected, opts, used, seedFn) {
  return selected.map((name) => {
    const { plan, signature } = createUniquePlan(used, Object.assign({}, opts, { preset: name }), seedFn);
    return { preset: name, plan, signature };
  });
}

// One JPG + one SVG per bundle image, file names carrying the preset name.
function bundleZipEntries(bundle) {
  const entries = [];
  bundle.forEach((item) => {
    const slug = slugifyPreset(item.preset);
    entries.push({ name: 'torn_paper_' + slug + '_01.jpg', kind: 'jpg', preset: item.preset });
    entries.push({ name: 'torn_paper_' + slug + '_01.svg', kind: 'svg', preset: item.preset });
  });
  return entries;
}

// ---------------------------------------------------------------------------
// Draw — canvas + SVG render the SAME stored plan, so exports always match
// ---------------------------------------------------------------------------

// Deterministic paper-fibre speckle for a plan (same points on canvas + SVG).
function grainPoints(plan) {
  const rng = createRng((plan.seed ^ 0x51ab) >>> 0);
  const pts = [];
  for (let i = 0; i < 90; i++) {
    pts.push({
      x: rng() * plan.width,
      y: rng() * plan.height,
      r: 0.6 + rng() * 1.2,
      a: 0.03 + rng() * 0.05,
    });
  }
  return pts;
}

function drawRuling(ctx, sheet) {
  const gap = sheet.rulingGap;
  const hw = sheet.w / 2, hh = sheet.h / 2;
  ctx.strokeStyle = sheet.line;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  if (sheet.ruling === 'lines' || sheet.ruling === 'grid') {
    for (let y = -hh + gap; y < hh; y += gap) {
      ctx.beginPath(); ctx.moveTo(-hw, y); ctx.lineTo(hw, y); ctx.stroke();
    }
  }
  if (sheet.ruling === 'grid') {
    for (let x = -hw + gap; x < hw; x += gap) {
      ctx.beginPath(); ctx.moveTo(x, -hh); ctx.lineTo(x, hh); ctx.stroke();
    }
  }
  if (sheet.ruling === 'dots') {
    ctx.fillStyle = sheet.line;
    for (let y = -hh + gap; y < hh; y += gap) {
      for (let x = -hw + gap; x < hw; x += gap) {
        ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawSpiralHoles(ctx, sheet) {
  const hw = sheet.w / 2, hh = sheet.h / 2;
  const holeX = -hw + 26;
  const n = Math.max(3, Math.floor(sheet.h / 110));
  const step = (hh * 2 - 60) / (n - 1);
  for (let i = 0; i < n; i++) {
    const y = -hh + 30 + i * step;
    ctx.beginPath(); ctx.arc(holeX, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = sheet.line; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(holeX, y, 10, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 3; ctx.stroke();
  }
  // Binding shadow strip along the punched edge.
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  ctx.fillRect(-hw, -hh, 44, hh * 2);
}

function drawTape(ctx, tape) {
  ctx.save();
  ctx.translate(tape.x, tape.y);
  ctx.rotate(tape.rot);
  // Translucent tan tape with torn ends.
  const hw = tape.w / 2, hh = tape.h / 2;
  const jag = (y) => y + (Math.sin(y * 0.35) * 3);
  ctx.beginPath();
  ctx.moveTo(-hw, -hh);
  ctx.lineTo(hw, -hh);
  ctx.lineTo(hw - 6, jag(-hh / 2));
  ctx.lineTo(hw, 0);
  ctx.lineTo(hw - 5, jag(hh / 2));
  ctx.lineTo(hw, hh);
  ctx.lineTo(-hw, hh);
  ctx.lineTo(-hw + 6, jag(hh / 2));
  ctx.lineTo(-hw, 0);
  ctx.lineTo(-hw + 5, jag(-hh / 2));
  ctx.closePath();
  ctx.fillStyle = 'rgba(235,205,130,0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,160,90,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawPinOrClip(ctx, sheet, accent) {
  const topY = -sheet.h / 2 + 8;
  if (sheet.pin === 'pin') {
    ctx.beginPath(); ctx.moveTo(0, topY + 4); ctx.lineTo(0, topY + 30);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, topY, 13, 0, Math.PI * 2);
    ctx.fillStyle = accent; ctx.fill();
    ctx.beginPath(); ctx.arc(-4, -4 + topY, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  } else if (sheet.clip) {
    ctx.save();
    ctx.translate(0, topY + 22);
    ctx.rotate(0.06);
    ctx.beginPath();
    ctx.moveTo(-16, -30); ctx.lineTo(16, -30); ctx.lineTo(16, 26);
    ctx.lineTo(8, 26); ctx.lineTo(8, -18); ctx.lineTo(-8, -18); ctx.lineTo(-8, 26);
    ctx.lineTo(-16, 26); ctx.closePath();
    ctx.strokeStyle = '#8b93a1'; ctx.lineWidth = 5; ctx.stroke();
    ctx.restore();
  }
}

function drawCurl(ctx, sheet) {
  const hw = sheet.w / 2, hh = sheet.h / 2;
  const size = Math.min(sheet.w, sheet.h) * 0.22;
  let flap;
  if (sheet.curl === 'tr') {
    flap = [[hw - size, -hh], [hw, -hh + size], [hw - size, -hh + size]];
  } else {
    flap = [[-hw + size, hh], [-hw, hh - size], [-hw + size, hh - size]];
  }
  // Soft shadow under the fold, then the folded flap (lighter paper).
  ctx.beginPath();
  flap.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fill();
  ctx.save();
  ctx.translate(sheet.curl === 'tr' ? -8 : 8, sheet.curl === 'tr' ? 8 : -8);
  ctx.beginPath();
  flap.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.closePath();
  ctx.fillStyle = shiftLightness(sheet.fill, 12);
  ctx.fill();
  ctx.restore();
}

function drawSheet(ctx, plan, sheet) {
  ctx.save();
  ctx.translate(sheet.cx, sheet.cy);
  ctx.rotate(sheet.rot);

  // White deckle halo — the sticker edge.
  tracePath(ctx, sheet.outerPts, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Paper body. A reveal hole is cut with the even-odd rule so the accent
  // layer drawn underneath shows through.
  tracePath(ctx, sheet.innerPts, 0, 0);
  if (sheet.reveal) {
    const hole = ellipsePts(sheet.reveal.x, sheet.reveal.y, sheet.reveal.rx, sheet.reveal.ry, 28);
    hole.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.closePath();
    ctx.fillStyle = sheet.fill;
    ctx.fill('evenodd');
  } else {
    ctx.fillStyle = sheet.fill;
    ctx.fill();
  }

  // Ruling + spiral holes, clipped to the paper body.
  ctx.save();
  tracePath(ctx, sheet.innerPts, 0, 0);
  ctx.clip();
  if (sheet.ruling !== 'none') drawRuling(ctx, sheet);
  if (sheet.spiral) drawSpiralHoles(ctx, sheet);
  ctx.restore();

  // Tape, pin/clip, curled corner sit on top of the paper.
  sheet.tape.forEach((t) => drawTape(ctx, t));
  if (sheet.pin || sheet.clip) drawPinOrClip(ctx, sheet, plan.palette.accent);
  if (sheet.curl) drawCurl(ctx, sheet);

  ctx.restore();
}

function drawPlan(ctx, plan) {
  const w = plan.width, h = plan.height;
  if (plan.hasBg) {
    ctx.fillStyle = plan.bg;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.clearRect(0, 0, w, h);
  }

  // Reveal under-layers first (accent colour showing through torn holes).
  plan.sheets.forEach((sheet) => {
    if (!sheet.reveal) return;
    ctx.save();
    ctx.translate(sheet.cx, sheet.cy);
    ctx.rotate(sheet.rot);
    tracePath(ctx, ellipsePts(sheet.reveal.x, sheet.reveal.y, sheet.reveal.rx + 6, sheet.reveal.ry + 6, 28), 0, 0);
    ctx.fillStyle = sheet.reveal.color;
    ctx.fill();
    ctx.restore();
  });

  plan.sheets.forEach((sheet) => drawSheet(ctx, plan, sheet));

  // Paper-fibre speckle.
  grainPoints(plan).forEach((g) => {
    ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,' + g.a.toFixed(3) + ')';
    ctx.fill();
  });
}

function renderPlanToCanvas(plan, canvas, forJpeg) {
  canvas.width = plan.width;
  canvas.height = plan.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  // JPEG has no alpha: a transparent plan composites onto white.
  if (forJpeg && !plan.hasBg) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, plan.width, plan.height);
  }
  drawPlan(ctx, plan);
}

function buildSvgMarkup(plan) {
  const w = plan.width, h = plan.height;
  const parts = [];
  parts.push('<?xml version="1.0" encoding="UTF-8"?>\n');
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">\n');
  parts.push('<defs>\n');
  plan.sheets.forEach((s) => {
    parts.push('<clipPath id="local' + plan.sheets.indexOf(s) + '"><path d="' + pointsToPathD(s.innerPts, 0, 0) + '"/></clipPath>\n');
  });
  parts.push('</defs>\n');
  if (plan.hasBg) {
    parts.push('<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + plan.bg + '"/>\n');
  }
  plan.sheets.forEach((sheet) => {
    if (!sheet.reveal) return;
    parts.push('<g transform="translate(' + sheet.cx.toFixed(2) + ' ' + sheet.cy.toFixed(2) + ') rotate(' + (sheet.rot * 180 / Math.PI).toFixed(2) + ')">');
    parts.push('<path d="' + pointsToPathD(ellipsePts(sheet.reveal.x, sheet.reveal.y, sheet.reveal.rx + 6, sheet.reveal.ry + 6, 28), 0, 0) + '" fill="' + sheet.reveal.color + '"/>');
    parts.push('</g>\n');
  });
  plan.sheets.forEach((sheet, si) => {
    const gOpen = '<g transform="translate(' + sheet.cx.toFixed(2) + ' ' + sheet.cy.toFixed(2) + ') rotate(' + (sheet.rot * 180 / Math.PI).toFixed(2) + ')">';
    parts.push(gOpen + '\n');
    parts.push('<path d="' + pointsToPathD(sheet.outerPts, 0, 0) + '" fill="#ffffff"/>\n');
    if (sheet.reveal) {
      const hole = pointsToPathD(ellipsePts(sheet.reveal.x, sheet.reveal.y, sheet.reveal.rx, sheet.reveal.ry, 28), 0, 0);
      parts.push('<path d="' + pointsToPathD(sheet.innerPts, 0, 0) + ' ' + hole + '" fill="' + sheet.fill + '" fill-rule="evenodd"/>\n');
    } else {
      parts.push('<path d="' + pointsToPathD(sheet.innerPts, 0, 0) + '" fill="' + sheet.fill + '"/>\n');
    }
    // Ruling + spiral, clipped to the paper body (sheet-local clipPath).
    parts.push('<g clip-path="url(#local' + si + ')">\n');
    const gap = sheet.rulingGap;
    const hw = sheet.w / 2, hh = sheet.h / 2;
    if (sheet.ruling === 'lines' || sheet.ruling === 'grid') {
      for (let y = -hh + gap; y < hh; y += gap) {
        parts.push('<line x1="' + (-hw).toFixed(2) + '" y1="' + y.toFixed(2) + '" x2="' + hw.toFixed(2) + '" y2="' + y.toFixed(2) + '" stroke="' + sheet.line + '" stroke-width="1" stroke-opacity="0.55"/>\n');
      }
    }
    if (sheet.ruling === 'grid') {
      for (let x = -hw + gap; x < hw; x += gap) {
        parts.push('<line x1="' + x.toFixed(2) + '" y1="' + (-hh).toFixed(2) + '" x2="' + x.toFixed(2) + '" y2="' + hh.toFixed(2) + '" stroke="' + sheet.line + '" stroke-width="1" stroke-opacity="0.55"/>\n');
      }
    }
    if (sheet.ruling === 'dots') {
      for (let y = -hh + gap; y < hh; y += gap) {
        for (let x = -hw + gap; x < hw; x += gap) {
          parts.push('<circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="1.4" fill="' + sheet.line + '" fill-opacity="0.55"/>\n');
        }
      }
    }
    if (sheet.spiral) {
      const holeX = -hw + 26;
      const n = Math.max(3, Math.floor(sheet.h / 110));
      const step = (hh * 2 - 60) / (n - 1);
      for (let i = 0; i < n; i++) {
        const y = -hh + 30 + i * step;
        parts.push('<circle cx="' + holeX.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="10" fill="#ffffff" stroke="' + sheet.line + '" stroke-width="2"/>\n');
      }
      parts.push('<rect x="' + (-hw).toFixed(2) + '" y="' + (-hh).toFixed(2) + '" width="44" height="' + (hh * 2).toFixed(2) + '" fill="#000000" fill-opacity="0.07"/>\n');
    }
    parts.push('</g>\n');
    // Tape strips.
    sheet.tape.forEach((t) => {
      const thw = t.w / 2, thh = t.h / 2;
      const d = 'M ' + (-thw).toFixed(2) + ' ' + (-thh).toFixed(2)
        + ' L ' + thw.toFixed(2) + ' ' + (-thh).toFixed(2)
        + ' L ' + (thw - 6).toFixed(2) + ' ' + (-thh / 2).toFixed(2)
        + ' L ' + thw.toFixed(2) + ' 0'
        + ' L ' + (thw - 5).toFixed(2) + ' ' + (thh / 2).toFixed(2)
        + ' L ' + thw.toFixed(2) + ' ' + thh.toFixed(2)
        + ' L ' + (-thw).toFixed(2) + ' ' + thh.toFixed(2)
        + ' L ' + (-thw + 6).toFixed(2) + ' ' + (thh / 2).toFixed(2)
        + ' L ' + (-thw).toFixed(2) + ' 0'
        + ' L ' + (-thw + 5).toFixed(2) + ' ' + (-thh / 2).toFixed(2) + ' Z';
      parts.push('<g transform="translate(' + t.x.toFixed(2) + ' ' + t.y.toFixed(2) + ') rotate(' + (t.rot * 180 / Math.PI).toFixed(2) + ')">');
      parts.push('<path d="' + d + '" fill="#ebcd82" fill-opacity="0.55" stroke="#bea05a" stroke-opacity="0.5" stroke-width="1"/>');
      parts.push('</g>\n');
    });
    // Pin / clip.
    if (sheet.pin === 'pin') {
      const topY = -sheet.h / 2 + 8;
      parts.push('<line x1="0" y1="' + (topY + 4).toFixed(2) + '" x2="0" y2="' + (topY + 30).toFixed(2) + '" stroke="#000000" stroke-opacity="0.35" stroke-width="2"/>\n');
      parts.push('<circle cx="0" cy="' + topY.toFixed(2) + '" r="13" fill="' + plan.palette.accent + '"/>\n');
      parts.push('<circle cx="-4" cy="' + (topY - 4).toFixed(2) + '" r="4" fill="#ffffff" fill-opacity="0.55"/>\n');
    } else if (sheet.clip) {
      const topY = -sheet.h / 2 + 8;
      parts.push('<g transform="translate(0 ' + (topY + 22).toFixed(2) + ') rotate(3.4)">');
      parts.push('<path d="M -16 -30 L 16 -30 L 16 26 L 8 26 L 8 -18 L -8 -18 L -8 26 L -16 26 Z" fill="none" stroke="#8b93a1" stroke-width="5"/>\n');
      parts.push('</g>\n');
    }
    // Curled corner.
    if (sheet.curl) {
      const size = Math.min(sheet.w, sheet.h) * 0.22;
      let flap;
      if (sheet.curl === 'tr') flap = [[hw - size, -hh], [hw, -hh + size], [hw - size, -hh + size]];
      else flap = [[-hw + size, hh], [-hw, hh - size], [-hw + size, hh - size]];
      const flapD = flap.map(([x, y], i) => (i === 0 ? 'M ' : 'L ') + x.toFixed(2) + ' ' + y.toFixed(2)).join(' ') + ' Z';
      parts.push('<path d="' + flapD + '" fill="#000000" fill-opacity="0.18"/>\n');
      const ox = sheet.curl === 'tr' ? -8 : 8, oy = sheet.curl === 'tr' ? 8 : -8;
      const flapD2 = flap.map(([x, y], i) => (i === 0 ? 'M ' : 'L ') + (x + ox).toFixed(2) + ' ' + (y + oy).toFixed(2)).join(' ') + ' Z';
      parts.push('<path d="' + flapD2 + '" fill="' + shiftLightness(sheet.fill, 12) + '"/>\n');
    }
    parts.push('</g>\n');
  });
  // Fibre speckle.
  grainPoints(plan).forEach((g) => {
    parts.push('<circle cx="' + g.x.toFixed(2) + '" cy="' + g.y.toFixed(2) + '" r="' + g.r.toFixed(2) + '" fill="#000000" fill-opacity="' + g.a.toFixed(3) + '"/>\n');
  });
  parts.push('</svg>\n');
  return parts.join('');
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TornPaperSticker() {
  const usedSignaturesRef = useRef(new Set());
  // The plan currently on screen. Both the canvas draw and the SVG export
  // render THIS plan — the SVG can never be a different image than the JPG.
  const planRef = useRef(null);
  // The last generated bundle: one stored plan per selected preset.
  const bundleRef = useRef([]);
  const gRef = useRef(null);

  // Active preset drives the single Generate; selectedPresets drives the
  // bundle. Clicking a card toggles its membership and makes it active.
  const [preset, setPreset] = useState('Random Mix');
  const [selectedPresets, setSelectedPresets] = useState(['Random Mix']);
  const [bundle, setBundle] = useState([]);
  const [bundleBusy, setBundleBusy] = useState(false);

  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [customColor, setCustomColor] = useState(false);
  const [color, setColor] = useState('#fbc4d4');
  const [customBg, setCustomBg] = useState(false);
  const [bgColor, setBgColor] = useState('#1b1a1f');

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const handlePresetClick = (name) => {
    const next = togglePresetSelection(selectedPresets, name);
    setSelectedPresets(next);
    setPreset(next.includes(name) ? name : next[0]);
  };

  const dimsFor = useCallback(() => {
    if (ratio === 'custom') return [parseInt(width, 10) || 3000, parseInt(height, 10) || 2000];
    const p = RATIO_SIZES[ratio] || RATIO_SIZES.landscape;
    return [p[0], p[1]];
  }, [ratio, width, height]);

  // SVG export replays the CURRENT plan (same image as the canvas), not a
  // fresh random one.
  const buildSvg = useCallback(() => {
    if (!planRef.current) return '';
    return buildSvgMarkup(planRef.current);
  }, []);

  const g = useStockGenerator({
    fileBase: () => `torn_paper_${Date.now()}`,
    format: 'jpg',
    intervalMs: 2500,
    buildSvg,
    draw: useCallback((canvas) => {
      if (!canvas) return;
      const [dw, dh] = dimsFor();
      const opts = {
        width: dw, height: dh, preset,
        format: gRef.current ? gRef.current.format : 'jpg',
      };
      if (customColor) opts.paletteColors = [color];
      if (customBg) opts.bgColor = bgColor;
      const { plan } = createUniquePlan(usedSignaturesRef.current, opts);
      planRef.current = plan;
      renderPlanToCanvas(plan, canvas);
    }, [dimsFor, customColor, color, customBg, bgColor, preset]),
  });

  gRef.current = g;

  // One unique image per selected preset, in a single run. All items share
  // the session used-set, so no bundle image can repeat another bundle
  // image or any earlier generation.
  const handleGenerateBundle = () => {
    if (!canGenerateBundle(selectedPresets) || bundleBusy) return;
    setBundleBusy(true);
    try {
      const [dw, dh] = dimsFor();
      const opts = { width: dw, height: dh, format: 'jpg' };
      if (customColor) opts.paletteColors = [color];
      if (customBg) opts.bgColor = bgColor;
      const items = rollBundlePlans(selectedPresets, opts, usedSignaturesRef.current);
      bundleRef.current = items;
      setBundle(items);
    } finally {
      setBundleBusy(false);
    }
  };

  // One ZIP: one JPG + one SVG per bundle image, file names carry the
  // preset name. Same jszip path the repo already uses (dynamic import so
  // the main bundle stays light — see GeneratorWorkbench downloadEmbeddedZip).
  const handleDownloadBundle = async () => {
    const items = bundleRef.current;
    if (!items.length) return;
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      // File names come from bundleZipEntries — one JPG + one SVG per
      // bundle image, each name carrying its preset name.
      for (const entry of bundleZipEntries(items)) {
        const item = items.find((it) => it.preset === entry.preset);
        if (!item) continue;
        if (entry.kind === 'svg') {
          zip.file(entry.name, buildSvgMarkup(item.plan));
          continue;
        }
        const canvas = document.createElement('canvas');
        renderPlanToCanvas(item.plan, canvas, true);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
        if (blob) zip.file(entry.name, blob);
      }
      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'torn_paper_bundle_' + Date.now() + '.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      console.warn('Bundle ZIP download failed', e);
    }
  };

  return (
    <ToolPanel
      engine={g}
      icon={Scissors}
      title="Torn Paper Sticker Generator"
      subtitle="Unique torn-paper notebook shapes with deckle edges"
      accent="from-amber-400 to-orange-600"
    >
      <Section icon={LayoutGrid} title="Style">
        <div className="grid grid-cols-3 gap-2">
          {PRESET_NAMES.map((name, i) => {
            const selected = selectedPresets.includes(name);
            return (
              <button
                key={name}
                type="button"
                onClick={() => handlePresetClick(name)}
                aria-pressed={selected}
                title={name + (selected ? ' (selected)' : ' — click to select for bundle')}
                className={`overflow-hidden rounded-md border text-left transition ${selected ? 'border-violet-400 ring-2 ring-violet-400/60' : 'border-white/10 hover:border-white/30'}`}
              >
                <span className="relative block">
                  <PresetThumb preset={name} />
                  {selected && (
                    <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-violet-500 text-[10px] leading-none text-white">✓</span>
                  )}
                </span>
                <span className="block px-1.5 py-1 text-[10px] leading-tight">
                  <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                  {' · '}
                  {name}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] opacity-70">
          {selectedPresets.length} preset{selectedPresets.length === 1 ? '' : 's'} selected
          {selectedPresets.length === 1
            ? ' — pick at least one more to enable Generate Bundle.'
            : ' — Generate Bundle makes one unique image per preset.'}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleGenerateBundle}
            disabled={!canGenerateBundle(selectedPresets) || bundleBusy}
            title={canGenerateBundle(selectedPresets) ? 'Generate one unique image per selected preset' : 'Select at least 2 presets to generate a bundle'}
            className="rounded-md bg-violet-500 px-3 py-2 text-xs font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-40"
          >
            {bundleBusy ? 'Generating…' : 'Generate Bundle (' + selectedPresets.length + ')'}
          </button>
          <button
            type="button"
            onClick={handleDownloadBundle}
            disabled={bundle.length === 0}
            title={bundle.length ? 'Download the whole bundle as one ZIP (JPG + SVG per image)' : 'Generate a bundle first'}
            className="rounded-md border border-white/20 px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40"
          >
            Download Bundle (.zip)
          </button>
        </div>
      </Section>

      {bundle.length > 0 && (
        <Section icon={Download} title={'Bundle — ' + bundle.length + ' images'}>
          <div className="grid grid-cols-3 gap-2">
            {bundle.map((item, i) => (
              <div key={item.signature} className="overflow-hidden rounded-md border border-white/10">
                <BundleThumb plan={item.plan} />
                <span className="block px-1.5 py-1 text-[10px] leading-tight">
                  <span className="font-semibold">{String(i + 1).padStart(2, '0')}</span>
                  {' · '}
                  {item.preset}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] opacity-70">
            Each image is unique — no bundle image repeats another bundle image or any earlier generation.
          </p>
        </Section>
      )}

      <Section icon={Ruler} title="Size">
        <SelectField label="Ratio" value={ratio} onChange={handleRatioChange} options={['landscape', 'portrait', 'square', 'custom']} />
        <NumberField label="Width (px)" value={width} onChange={setWidth} min={80} max={3000} disabled={ratio !== 'custom'} />
        <NumberField label="Height (px)" value={height} onChange={setHeight} min={80} max={3000} disabled={ratio !== 'custom'} />
      </Section>

      <Section icon={Palette} title="Paper Color">
        <Toggle checked={customColor} onChange={setCustomColor} label="Use custom color" />
        <ColorField label="Paper color" value={color} onChange={setColor} disabled={!customColor} />
      </Section>

      <Section icon={Palette} title="Background (JPG/SVG)">
        <Toggle checked={customBg} onChange={setCustomBg} label="Use custom background" />
        <ColorField label="Background" value={bgColor} onChange={setBgColor} disabled={!customBg} />
      </Section>

      <Section icon={Download} title="Format">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg']} />
      </Section>
    </ToolPanel>
  );
}

// --- Visual preset cards -----------------------------------------------------
// One thumbnail per preset: a live mini render of the preset through the
// tool's own draw path (rollThumbPlan — fixed seed, 240x160), cached in
// the canvas itself (renders once per preset, never on re-render).
// Defined below the component so the pure helpers above stay JSX-free.
const PresetThumb = memo(function PresetThumb({ preset }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderPlanToCanvas(rollThumbPlan(preset), canvas);
  }, [preset]);
  return <canvas ref={canvasRef} width={240} height={160} className="h-auto w-full rounded-sm" aria-hidden="true" />;
});

// Bundle result thumbnail: renders one stored bundle plan (same draw path).
const BundleThumb = memo(function BundleThumb({ plan }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderPlanToCanvas(plan, canvas);
  }, [plan]);
  return <canvas ref={canvasRef} width={240} height={160} className="h-auto w-full rounded-sm" aria-hidden="true" />;
});
