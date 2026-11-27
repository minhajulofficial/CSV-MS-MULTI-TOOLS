/* eslint-disable */

import React, { useRef, useState, useCallback } from 'react';
import { Wand2, Ruler, Image as ImageIcon, Palette, Sun } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, SelectField, RatioSizeFields, RangeField } from './ToolPanel';
import { useStockGenerator, rand, randInt, pick, RATIO_SIZES, resolveRatioSize } from './utils';

// Local hex parser (kept in-file so the pure layout/draw/SVG helpers below
// are self-contained: the tests eval that section without the utils import).
function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}

// ---------------------------------------------------------------------------
// Light Flare — procedural lens flares, starbursts, sparkles, anamorphic
// streaks and bokeh fields.
//
// Everything is drawn from ONE layout object (buildFlareLayout) so the
// canvas raster and the true-vector SVG export describe the SAME art: same
// centre, rays, rings, bokeh and sparkles. No reference pixels are used —
// every shape is generated from the theme + the seeded layout below.
// (The user's reference images were studied for the LOOK only — flare
// types, colours, composition. No reference pixel or watermark is copied.)
//
// Audit lessons applied (Stock Builder audit, 2026-11-26):
//  - Art stays inside the canvas with a margin: the longest ray is
//    clamped to 96% of the distance from the centre to the nearest edge,
//    so no ray tip is ever clipped (the HeartPattern 50/50 clip defect).
//  - No shadowBlur: glow is layered gradients + layered strokes, which
//    rasterise fast in headless Chrome AND map 1:1 onto SVG elements.
//  - Every type must carry real ink: the layout guarantees a minimum
//    ray/ring/bokeh/sparkle count per type (the DarkArt Neon LED /
//    StageFX sparse-render failures were near-empty by design).
// ---------------------------------------------------------------------------

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi, dflt) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.max(lo, Math.min(hi, n));
};
const clampInt = (v, lo, hi, dflt) => Math.round(clamp(v, lo, hi, dflt));

export const FLARE_TYPES = [
  { id: 'starburst', label: 'Starburst' },
  { id: 'lens', label: 'Lens Flare' },
  { id: 'sparkle', label: 'Sparkles' },
  { id: 'streak', label: 'Anamorphic Streak' },
  { id: 'bokeh', label: 'Bokeh Field' },
];

export const FLARE_THEMES = {
  gold: { label: 'Gold', core: '#fff8e0', mid: '#ffcf4d', edge: '#ff9500', ring: '#ffd34d' },
  blue: { label: 'Blue', core: '#eaf7ff', mid: '#59b7ff', edge: '#1e6fff', ring: '#8fd4ff' },
  purple: { label: 'Purple', core: '#f6e8ff', mid: '#c77dff', edge: '#7b2fbe', ring: '#e0aaff' },
  white: { label: 'White', core: '#ffffff', mid: '#eef2ff', edge: '#9fb4d8', ring: '#ffffff' },
  warm: { label: 'Warm', core: '#fff1d6', mid: '#ff9d45', edge: '#ff4d2e', ring: '#ffb36b' },
  cool: { label: 'Cool', core: '#e6fff9', mid: '#4de3c2', edge: '#0f8f7a', ring: '#7ff0d8' },
};

// Minimum element counts per type — a flare with too few elements reads as
// an empty canvas (the sparse-render failure class from the audit).
const TYPE_MINIMUMS = {
  starburst: { rays: 12, rings: 0, bokeh: 0, sparkles: 0, streak: false },
  lens: { rays: 8, rings: 2, bokeh: 6, sparkles: 1, streak: true },
  sparkle: { rays: 0, rings: 0, bokeh: 0, sparkles: 5, streak: false },
  streak: { rays: 4, rings: 0, bokeh: 2, sparkles: 2, streak: true },
  bokeh: { rays: 0, rings: 1, bokeh: 18, sparkles: 2, streak: false },
};

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

// Build the full geometry of one flare. Deterministic for a given rnd
// (pass mulberry32(seed) in tests). Every coordinate is inside the canvas:
// the centre sits in the middle 30% box and every ray tip, ring and bokeh
// circle is clamped to stay inside with a margin.
export function buildFlareLayout(W, H, type, themeId, opts, rnd) {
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
  if (t === 'sparkle' || t === 'bokeh') o.rays = 0;
  if (t === 'starburst' || t === 'sparkle' || t === 'bokeh') o.rings = t === 'bokeh' ? Math.max(1, o.rings) : 0;
  if (t === 'starburst') o.bokeh = 0;

  const cx = W * (0.35 + rnd() * 0.3);
  const cy = H * (0.35 + rnd() * 0.3);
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
    const base = (i / o.rays) * Math.PI * 2;
    const angle = base + (rnd() - 0.5) * (Math.PI / o.rays);
    const hero = i % 6 === 0;
    const long = i % 2 === 0 || hero;
    const len = long ? rayLenPx : rayLenPx * (0.3 + rnd() * 0.25);
    const halfW = rayLenPx * (hero ? 0.028 : 0.008 + rnd() * 0.012);
    rays.push({ angle, len, halfW, alpha: 0.55 + rnd() * 0.4, hero });
  }

  // Flare axis: the diagonal line the rings and bokeh sit on (lens flares
  // always run their artefacts along one axis through the core).
  const axis = rnd() * Math.PI;
  const ax = Math.cos(axis);
  const ay = Math.sin(axis);

  const rings = [];
  // One halo ring hugs the core itself.
  if (t === 'lens' || t === 'bokeh') {
    rings.push({ x: cx, y: cy, r: coreR * 2.2, width: Math.max(1.5, minDim * 0.002), alpha: 0.7 });
  }
  const extraRings = o.rings - rings.length;
  for (let i = 0; i < extraRings; i++) {
    const d = (rnd() < 0.5 ? -1 : 1) * (0.08 + rnd() * 0.38) * minDim;
    const r = minDim * (0.03 + rnd() * 0.13);
    // Place on the axis, then clamp the CENTRE into the canvas with the
    // radius as margin — the whole ring stays inside.
    const x = Math.max(r + 2, Math.min(W - r - 2, cx + ax * d));
    const y = Math.max(r + 2, Math.min(H - r - 2, cy + ay * d));
    rings.push({ x, y, r, width: Math.max(1.5, minDim * (0.001 + rnd() * 0.003)), alpha: 0.35 + rnd() * 0.45 });
  }

  const bokeh = [];
  for (let i = 0; i < o.bokeh; i++) {
    let x0;
    let y0;
    if (t === 'bokeh') {
      x0 = W * (0.06 + rnd() * 0.88);
      y0 = H * (0.06 + rnd() * 0.88);
    } else {
      const d = (rnd() - 0.5) * 0.9 * minDim;
      x0 = cx + ax * d + (rnd() - 0.5) * minDim * 0.12;
      y0 = cy + ay * d + (rnd() - 0.5) * minDim * 0.12;
    }
    const r = minDim * (0.008 + rnd() * 0.05);
    // Clamp the centre into the canvas with the radius as margin — the
    // whole disc stays inside.
    const x = Math.max(r + 2, Math.min(W - r - 2, x0));
    const y = Math.max(r + 2, Math.min(H - r - 2, y0));
    bokeh.push({ x, y, r, alpha: 0.15 + rnd() * 0.45, ring: rnd() < 0.4 });
  }

  // Sparkles: 4-point stars. Sparkle type gets a field of them; lens and
  // streak get a few small accents near the core.
  const sparkles = [];
  const sparkCount = t === 'sparkle' ? Math.max(5, Math.round(5 + rnd() * 5)) : (t === 'lens' || t === 'streak' || t === 'bokeh') ? 2 + Math.floor(rnd() * 3) : 0;
  for (let i = 0; i < sparkCount; i++) {
    const x = t === 'sparkle' ? W * (0.08 + rnd() * 0.84) : cx + (rnd() - 0.5) * minDim * 0.5;
    const y = t === 'sparkle' ? H * (0.08 + rnd() * 0.84) : cy + (rnd() - 0.5) * minDim * 0.5;
    const r = minDim * (t === 'sparkle' ? 0.02 + rnd() * 0.07 : 0.01 + rnd() * 0.03);
    sparkles.push({ x, y, r: Math.min(r, Math.min(x, y, W - x, H - y) * 0.95), rot: rnd() * Math.PI, alpha: 0.6 + rnd() * 0.4 });
  }

  // Anamorphic streak: a wide horizontal glow band through the core.
  // The band is an ellipse (wide, short) whose gradient fades to zero in
  // every direction, so it never shows a hard cut at the canvas edge.
  const streak = t === 'lens' || t === 'streak'
    ? { halfH: minDim * (0.008 + rnd() * 0.014), alpha: 0.55 + rnd() * 0.35 }
    : null;

  return { W, H, type: t, theme, cx, cy, coreR, glowR, rays, rings, bokeh, sparkles, streak, glow: o.glow, opts: o };
}

// 4-point star path (8 vertices, alternating outer/inner radius).
function starPath(ctx, x, y, r, rot) {
  const inner = r * 0.12;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * Math.PI * 2;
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
    ctx.arc(cx, cy, gr, 0, Math.PI * 2);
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
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    band(1, halfH, alpha);
    band(0.7, halfH * 0.3, alpha);
  }

  // Rings: three layered strokes per ring (soft halo, mid, crisp core line).
  for (const ring of layout.rings) {
    for (const [wMul, aMul] of [[3, 0.18], [1.6, 0.4], [1, 1]]) {
      ctx.strokeStyle = rgba(theme.ring, ring.alpha * aMul);
      ctx.lineWidth = Math.max(0.75, ring.width * wMul);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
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
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    if (b.ring) {
      ctx.strokeStyle = rgba(theme.ring, b.alpha * 0.9);
      ctx.lineWidth = Math.max(1, b.r * 0.06);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.82, 0, Math.PI * 2);
      ctx.stroke();
    }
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

  // Hot core: radial gradient disc + a solid white-hot centre.
  const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 3);
  cg.addColorStop(0, rgba('#ffffff', 1));
  cg.addColorStop(0.25, rgba(theme.core, 0.95 * glowA));
  cg.addColorStop(0.6, rgba(theme.mid, 0.55 * glowA));
  cg.addColorStop(1, rgba(theme.mid, 0));
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.arc(cx, cy, coreR * 0.35, 0, Math.PI * 2);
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
    const a = s.rot + (i / 8) * Math.PI * 2;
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

  // Streak: two ellipses (wide band + bright core line).
  if (layout.streak) {
    const { halfH } = layout.streak;
    body.push(`<ellipse cx="${n2(cx)}" cy="${n2(cy)}" rx="${n2(W / 2)}" ry="${n2(halfH)}" fill="url(#lfStreak)"/>`);
    body.push(`<ellipse cx="${n2(cx)}" cy="${n2(cy)}" rx="${n2((W / 2) * 0.7)}" ry="${n2(halfH * 0.3)}" fill="url(#lfStreak)"/>`);
  }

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

  // Sparkles: 4-point star paths.
  for (const s of layout.sparkles) {
    body.push(`<path d="${sparklePathD(s, s.r)}" fill="url(#lfSpark)" opacity="${n2(s.alpha)}"/>`);
  }

  // Hot core: gradient disc + white-hot centre.
  body.push(`<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(coreR * 3)}" fill="url(#lfCore)"/>`);
  body.push(`<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(coreR * 0.35)}" fill="#ffffff" fill-opacity="0.95"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function LightFlare() {
  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [flareType, setFlareType] = useState('random');
  const [themeId, setThemeId] = useState('gold');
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

  const lastLayoutRef = useRef(null);
  const lastThemeRef = useRef(FLARE_THEMES.gold);
  const lastBgRef = useRef('transparent');
  const lastSizeRef = useRef([3000, 2000]);

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const drawFlare = useCallback((canvas) => {
    if (!canvas) return;
    const [W, H] = resolveRatioSize(ratio, width, height);
    const type = flareType === 'random' ? pick(FLARE_TYPES.map((t) => t.id)) : flareType;
    const theme = useCustom
      ? { label: 'Custom', core: colorCore, mid: colorMid, edge: colorEdge, ring: colorMid }
      : FLARE_THEMES[themeId];
    const layout = buildFlareLayout(W, H, type, themeId, {
      rays: Number(rays),
      rayLen: Number(rayLen) / 100,
      glow: Number(glow) / 100,
      core: Number(coreSize) / 100,
      rings: Number(rings),
      bokeh: Number(bokeh),
    }, Math.random);
    lastLayoutRef.current = layout;
    lastThemeRef.current = theme;
    lastBgRef.current = background;
    lastSizeRef.current = [W, H];

    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    drawFlareLayout(ctx, W, H, layout, theme, background);
  }, [ratio, width, height, flareType, themeId, background, rays, rayLen, glow, coreSize, rings, bokeh, useCustom, colorCore, colorMid, colorEdge]);

  const buildSvg = useCallback(() => {
    const layout = lastLayoutRef.current;
    if (!layout) return null;
    const [W, H] = lastSizeRef.current;
    return { svg: buildFlareSVG(W, H, layout, lastThemeRef.current, lastBgRef.current) };
  }, []);

  const g = useStockGenerator({
    fileBase: () => `light_flare_${Date.now()}`,
    format: 'png',
    buildSvg,
    draw: drawFlare,
  });

  return (
    <ToolPanel
      engine={g}
      icon={Sun}
      title="Light Flare Generator"
      subtitle="Lens flares, starbursts, sparkles and bokeh — transparent PNG or true vector SVG"
      accent="from-amber-400 to-orange-600"
    >
      <Section icon={Ruler} title="Canvas Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={Sun} title="Flare">
        <SelectField label="Flare type" value={flareType} onChange={setFlareType} options={['random', 'starburst', 'lens', 'sparkle', 'streak', 'bokeh']} />
        <SelectField label="Colour theme" value={themeId} onChange={setThemeId} options={['gold', 'blue', 'purple', 'white', 'warm', 'cool']} />
        <SelectField label="Background" value={background} onChange={setBackground} options={['transparent', 'dark']} />
        <RangeField label="Rays" value={rays} onChange={setRays} min={8} max={48} step={1} />
        <RangeField label="Ray length %" value={rayLen} onChange={setRayLen} min={30} max={100} step={1} />
        <RangeField label="Glow %" value={glow} onChange={setGlow} min={10} max={100} step={1} />
        <RangeField label="Core size %" value={coreSize} onChange={setCoreSize} min={2} max={12} step={1} />
        <RangeField label="Rings" value={rings} onChange={setRings} min={0} max={6} step={1} />
        <RangeField label="Bokeh dots" value={bokeh} onChange={setBokeh} min={0} max={40} step={1} />
      </Section>

      <Section icon={Palette} title="Custom Colours">
        <Toggle checked={useCustom} onChange={setUseCustom} label="Use custom colours" />
        <ColorField label="Core" value={colorCore} onChange={setColorCore} disabled={!useCustom} />
        <ColorField label="Mid glow" value={colorMid} onChange={setColorMid} disabled={!useCustom} />
        <ColorField label="Outer edge" value={colorEdge} onChange={setColorEdge} disabled={!useCustom} />
      </Section>

      <Section icon={ImageIcon} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['png', 'jpg', 'svg']} />
      </Section>
    </ToolPanel>
  );
}
