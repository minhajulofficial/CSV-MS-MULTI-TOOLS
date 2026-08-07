/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Sparkles, Download, Palette, Ruler, Image as ImageIcon, Play, Square } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas } from './utils';

const TAU = Math.PI * 2;

function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function choice(arr) { return arr[randInt(0, arr.length - 1)]; }
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = x => Math.round(255 * x).toString(16).padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

const PRESET_PALETTES = [
  { bg: '#0d0d12', colors: ['#7c5cff', '#d8e83c', '#3a2f6b'] },
  { bg: '#12100e', colors: ['#e8792c', '#ffb98a', '#1a1512'] },
  { bg: '#0b1020', colors: ['#4d5bd9', '#e8433f', '#1c2340'] },
  { bg: '#0e0e0e', colors: ['#ffffff', '#f2f2f2', '#c9c9c9'] },
  { bg: '#101816', colors: ['#3ddc97', '#0f4c3a', '#e8e8e8'] },
  { bg: '#170a12', colors: ['#ff5da2', '#ffd166', '#2a0f1e'] }
];

function randomPalette(forceBgHex, forcePaletteColors) {
  let base;
  if (Math.random() < 0.35) {
    base = choice(PRESET_PALETTES);
    base = { bg: base.bg, colors: base.colors.slice() };
  } else {
    const h1 = rand(0, 360);
    const scheme = choice(['analogous', 'complementary', 'triad']);
    let h2, h3;
    if (scheme === 'analogous') { h2 = h1 + rand(25, 45); h3 = h1 - rand(25, 45); }
    else if (scheme === 'complementary') { h2 = h1 + 180; h3 = h1 + rand(-30, 30); }
    else { h2 = h1 + 120; h3 = h1 + 240; }
    const dark = Math.random() < 0.75;
    base = {
      bg: dark ? hslToHex(h1, rand(20, 45), rand(6, 12)) : hslToHex(h1, rand(10, 25), rand(92, 97)),
      colors: [
        hslToHex(h1, rand(55, 90), rand(45, 65)),
        hslToHex(h2, rand(55, 90), rand(50, 70)),
        hslToHex(h3, rand(40, 80), dark ? rand(15, 25) : rand(80, 90))
      ]
    };
  }
  if (forceBgHex) base.bg = forceBgHex;
  if (forcePaletteColors && forcePaletteColors.length) base.colors = forcePaletteColors;
  return base;
}

function themeBurst(pal) {
  const layers = [];
  const cx = rand(0.3, 0.7), cy = rand(0.25, 0.55);
  const rays = randInt(14, 26);
  const rOuter = rand(0.55, 0.85);
  const rInner = rand(0.03, 0.08);
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * TAU;
    const a1 = a0 + (TAU / rays) * rand(0.35, 0.55);
    const color = i % 2 === 0 ? pal.colors[0] : pal.colors[1];
    layers.push({
      type: 'polygon',
      points: [
        [cx + Math.cos(a0) * rInner, cy + Math.sin(a0) * rInner],
        [cx + Math.cos(a0) * rOuter, cy + Math.sin(a0) * rOuter],
        [cx + Math.cos(a1) * rOuter, cy + Math.sin(a1) * rOuter],
        [cx + Math.cos(a1) * rInner, cy + Math.sin(a1) * rInner]
      ],
      fill: color,
      opacity: rand(0.85, 1)
    });
  }
  layers.push({ type: 'circle', cx, cy, r: rInner * 1.6, fill: pal.colors[2] || pal.colors[0], opacity: 1 });
  return layers;
}

function themeBlobCircles(pal) {
  const layers = [];
  const n = randInt(2, 4);
  for (let i = 0; i < n; i++) {
    const cx = rand(0.1, 0.9), cy = rand(0.1, 0.9), r = rand(0.2, 0.5);
    const c1 = choice(pal.colors), c2 = choice(pal.colors);
    layers.push({
      type: 'circle', cx, cy, r,
      fill: { type: 'linear', x1: 0, y1: 0, x2: 1, y2: 1, stops: [[0, c1], [1, c2]] },
      opacity: rand(0.85, 1)
    });
  }
  return layers;
}

function themeFoldedFan(pal) {
  const layers = [];
  const cx = rand(0.35, 0.65), cy = rand(0.4, 0.7);
  const blades = randInt(9, 15);
  const len = rand(0.35, 0.55);
  const spread = rand(1.6, 2.6);
  const startA = rand(0, TAU);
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
        [cx + Math.cos(a1) * len, cy + Math.sin(a1) * len]
      ],
      fill: shade,
      opacity: rand(0.9, 1)
    });
  }
  return layers;
}

function themeGradientBars(pal) {
  const layers = [];
  const n = randInt(3, 6);
  const gap = rand(0.02, 0.05);
  const totalW = 1 - gap * (n + 1);
  const barW = totalW / n;
  for (let i = 0; i < n; i++) {
    const x = gap + i * (barW + gap);
    const h = rand(0.4, 0.9);
    const y = (1 - h) / 2 + rand(-0.05, 0.05);
    const c1 = pal.colors[0], c2 = pal.colors[1];
    layers.push({
      type: 'rect', x, y, w: barW, h, rx: barW * 0.4,
      fill: { type: 'linear', x1: 0, y1: 0, x2: 0, y2: 1, stops: [[0, 'transparent'], [0.5, c2], [0.5 + 0.001, c1], [1, 'transparent']] },
      opacity: 1
    });
  }
  return layers;
}

function quarterCirclePath(x, y, w, h, corner, color, opacity) {
  let cx, cy;
  if (corner === 'tl') { cx = x; cy = y; }
  else if (corner === 'tr') { cx = x + w; cy = y; }
  else if (corner === 'bl') { cx = x; cy = y + h; }
  else { cx = x + w; cy = y + h; }
  const r = Math.min(w, h);
  let d;
  if (corner === 'tl') d = `M ${x} ${y} L ${x + r} ${y} A ${r} ${r} 0 0 1 ${x} ${y + r} Z`;
  else if (corner === 'tr') d = `M ${x + w} ${y} L ${x + w} ${y + r} A ${r} ${r} 0 0 1 ${x + w - r} ${y} Z`;
  else if (corner === 'bl') d = `M ${x} ${y + h} L ${x} ${y + h - r} A ${r} ${r} 0 0 1 ${x + r} ${y + h} Z`;
  else d = `M ${x + w} ${y + h} L ${x + w - r} ${y + h} A ${r} ${r} 0 0 1 ${x + w} ${y + h - r} Z`;
  return { type: 'path', d, fill: color, opacity };
}

function themeQuarterCircles(pal) {
  const layers = [];
  const cols = 2, rows = 2;
  const cw = 1 / cols, ch = 1 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw, y = r * ch;
      const corner = choice(['tl', 'tr', 'bl', 'br']);
      const color = choice(pal.colors);
      layers.push(quarterCirclePath(x, y, cw, ch, corner, color, rand(0.85, 1)));
    }
  }
  return layers;
}

function themeDiagonalStripes(pal) {
  const layers = [];
  const n = randInt(6, 11);
  const angle = choice([20, -20, 15, -15]);
  const skew = Math.tan((angle * Math.PI) / 180);
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) - 0.2;
    const w = (1 / n) * rand(0.5, 0.9);
    const color = i % 2 === 0 ? pal.colors[0] : pal.colors[1];
    const d = `M ${x0} 0 L ${x0 + w} 0 L ${x0 + w + skew} 1 L ${x0 + skew} 1 Z`;
    layers.push({ type: 'path', d, fill: color, opacity: rand(0.8, 1) });
  }
  return layers;
}

function themeWavyLines(pal) {
  const layers = [];
  const n = randInt(10, 18);
  const amp = rand(0.05, 0.15);
  const freq = rand(1, 2.5);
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
    const color = choice(pal.colors);
    layers.push({ type: 'path', d, fill: 'none', stroke: color, strokeWidth: rand(0.003, 0.008), opacity: rand(0.6, 1) });
  }
  return layers;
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

function themeArcLayers(pal) {
  const layers = [];
  const cx = rand(0.6, 1.1), cy = rand(0.5, 0.9);
  const n = randInt(4, 7);
  for (let i = 0; i < n; i++) {
    const r = 0.15 + i * rand(0.08, 0.14);
    const color = choice(pal.colors);
    layers.push({
      type: 'path',
      d: arcBandPath(cx, cy, r, r * 0.9, rand(0, TAU), rand(1.2, 2.4)),
      fill: color,
      opacity: rand(0.75, 1)
    });
  }
  return layers;
}

function themeDiamondNegative(pal) {
  const layers = [];
  layers.push(quarterCirclePath(0, 0, 0.5, 1, 'tr', pal.colors[0], 1));
  layers.push(quarterCirclePath(0.5, 0, 0.5, 1, 'bl', pal.colors[1], 1));
  const cx = 0.5, cy = 0.5, r = rand(0.18, 0.28);
  layers.push({
    type: 'polygon',
    points: [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]],
    fill: pal.bg,
    opacity: 1
  });
  return layers;
}

function themeSoftBlend(pal) {
  const layers = [];
  const n = randInt(3, 5);
  for (let i = 0; i < n; i++) {
    const cx = rand(0.1, 0.9), cy = rand(0.1, 0.9), r = rand(0.3, 0.6);
    const color = choice(pal.colors);
    layers.push({
      type: 'circle', cx, cy, r,
      fill: { type: 'radial', cx: 0.5, cy: 0.5, r: 0.5, stops: [[0, color], [1, 'transparent']] },
      opacity: rand(0.5, 0.85)
    });
  }
  return layers;
}

const THEMES = [
  themeBurst, themeBlobCircles, themeFoldedFan, themeGradientBars,
  themeQuarterCircles, themeDiagonalStripes, themeWavyLines,
  themeArcLayers, themeDiamondNegative, themeSoftBlend
];

const LABEL_WORDS = ['MODERN', 'DESIGN', 'ABSTRACT', 'CREATIVE', 'STUDIO', 'VISUAL', 'FORM', 'FLUX', 'GRID', 'MONO'];

function maybeTextLayer(pal, w_h_ratio) {
  if (Math.random() < 0.55) {
    const word = choice(LABEL_WORDS);
    const pos = choice(['tl', 'tr', 'bl']);
    const x = pos === 'tr' ? 0.92 : 0.08;
    const y = pos === 'bl' ? 0.93 : 0.09;
    const anchor = pos === 'tr' ? 'end' : 'start';
    const color = Math.random() < 0.5 ? pal.colors[0] : '#ffffff';
    return [{
      type: 'text', x, y, text: word, size: 0.035, weight: 700,
      color, anchor, opacity: 0.95, letterSpacing: 0.04
    }];
  }
  return [];
}

function designSignature(design) {
  const compact = design.layers.map(l => {
    const base = [l.type];
    if (l.type === 'circle') base.push(l.cx.toFixed(3), l.cy.toFixed(3), l.r.toFixed(3));
    else if (l.type === 'rect') base.push(l.x.toFixed(3), l.y.toFixed(3), l.w.toFixed(3), l.h.toFixed(3));
    else if (l.type === 'polygon') base.push(l.points.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(';'));
    else if (l.type === 'path') base.push(l.d.slice(0, 40));
    else if (l.type === 'text') base.push(l.text, l.x.toFixed(2), l.y.toFixed(2));
    if (typeof l.fill === 'string') base.push(l.fill);
    return base.join('|');
  }).join('~');
  return `${design.width}x${design.height}|${design.background.color}|${compact}`.slice(0, 2000);
}

function generateDesign(opts) {
  opts = opts || {};
  const width = opts.width || randInt(800, 1400);
  const height = opts.height || randInt(1000, 1800);
  const pal = randomPalette(opts.bgColor, opts.paletteColors);
  const transparent = !!opts.transparent;

  const themeCount = Math.random() < 0.7 ? 1 : 2;
  const chosenThemes = shuffle(THEMES).slice(0, themeCount);
  let layers = [];
  chosenThemes.forEach(fn => { layers = layers.concat(fn(pal)); });
  layers = layers.concat(maybeTextLayer(pal, width / height));

  const design = {
    width, height,
    background: { color: transparent ? 'transparent' : pal.bg },
    palette: pal,
    layers
  };
  return design;
}

function generateUniqueDesign(opts, history) {
  let design, sig, tries = 0;
  do {
    design = generateDesign(opts);
    sig = designSignature(design);
    tries++;
  } while (history && history.has(sig) && tries < 6);
  if (history) history.add(sig);
  return design;
}

function resolveColor(c) { return c === 'transparent' ? 'rgba(0,0,0,0)' : c; }

function canvasFillFromSpec(ctx, fill, w, h) {
  if (typeof fill === 'string') return resolveColor(fill);
  if (fill.type === 'linear') {
    const g = ctx.createLinearGradient(fill.x1 * w, fill.y1 * h, fill.x2 * w, fill.y2 * h);
    fill.stops.forEach(([off, col]) => g.addColorStop(off, resolveColor(col)));
    return g;
  }
  if (fill.type === 'radial') {
    const cx = fill.cx * w, cy = fill.cy * h, r = fill.r * Math.max(w, h);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    fill.stops.forEach(([off, col]) => g.addColorStop(off, resolveColor(col)));
    return g;
  }
  return '#000000';
}

function arcToBezierApprox(ctx, x0, y0, x1, y1, r, largeArc, sweep) {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const dx = x1 - x0, dy = y1 - y0;
  const distSq = dx * dx + dy * dy;
  const h2 = Math.max(r * r - distSq / 4, 0);
  const h = Math.sqrt(h2);
  const ux = -dy / Math.sqrt(distSq), uy = dx / Math.sqrt(distSq);
  const c1 = [mx + ux * h, my + uy * h];
  const c2 = [mx - ux * h, my - uy * h];
  const center = sweep === 1 ? c1 : c2;
  const a0 = Math.atan2(y0 - center[1], x0 - center[0]);
  let a1 = Math.atan2(y1 - center[1], x1 - center[0]);
  ctx.arc(center[0], center[1], r, a0, a1, sweep === 0);
}

function pathDToCanvas(ctx, d, w, h) {
  const tokens = d.trim().split(/\s+/);
  let i = 0, cur = [0, 0];
  ctx.beginPath();
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === 'M' || cmd === 'L') {
      const x = parseFloat(tokens[i++]) * w, y = parseFloat(tokens[i++]) * h;
      if (cmd === 'M') ctx.moveTo(x, y); else ctx.lineTo(x, y);
      cur = [x, y];
    } else if (cmd === 'A') {
      const rx = parseFloat(tokens[i++]) * w, ry = parseFloat(tokens[i++]) * h;
      i++;
      const largeArc = parseFloat(tokens[i++]);
      const sweep = parseFloat(tokens[i++]);
      const x = parseFloat(tokens[i++]) * w, y = parseFloat(tokens[i++]) * h;
      arcToBezierApprox(ctx, cur[0], cur[1], x, y, rx, largeArc, sweep);
      cur = [x, y];
    } else if (cmd === 'Z' || cmd === 'z') {
      ctx.closePath();
    }
  }
}

function drawSpacedText(ctx, text, x, y, spacing, anchor) {
  let chars = text.split('');
  let widths = chars.map(c => ctx.measureText(c).width);
  let total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = anchor === 'end' ? x - total : x;
  ctx.textAlign = 'left';
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i] + spacing;
  });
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

function renderDesignToCanvas(design, canvas) {
  canvas.width = design.width;
  canvas.height = design.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, design.width, design.height);
  if (design.background.color !== 'transparent') {
    ctx.fillStyle = design.background.color;
    ctx.fillRect(0, 0, design.width, design.height);
  }
  design.layers.forEach(l => {
    ctx.save();
    ctx.globalAlpha = l.opacity != null ? l.opacity : 1;
    if (l.type === 'rect') {
      const x = l.x * design.width, y = l.y * design.height, w = l.w * design.width, h = l.h * design.height;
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
        const x = px * design.width, y = py * design.height;
        idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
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
    } else if (l.type === 'text') {
      const size = l.size * Math.min(design.width, design.height);
      ctx.font = `${l.weight || 700} ${size}px Arial, sans-serif`;
      ctx.fillStyle = resolveColor(l.color);
      ctx.textAlign = l.anchor === 'end' ? 'right' : 'left';
      ctx.textBaseline = 'alphabetic';
      const x = l.x * design.width, y = l.y * design.height;
      if (l.letterSpacing) {
        drawSpacedText(ctx, l.text, x, y, size * l.letterSpacing, l.anchor);
      } else {
        ctx.fillText(l.text, x, y);
      }
    }
    ctx.restore();
  });
}

const inputCls = 'w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-violet-400 disabled:opacity-40 disabled:cursor-not-allowed';

function Section({ icon: Icon, title, children }) {
  return (
    <div className="pb-4 border-b border-gray-100 dark:border-gray-800 last:border-0 last:pb-0">
      <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
        {Icon && <Icon size={11} />}
        <span>{title}</span>
      </div>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="w-full flex items-center justify-between gap-2 py-0.5 text-left">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${checked ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-700'}`}>
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

function ColorField({ label, value, onChange, disabled }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className="h-7 w-10 cursor-pointer rounded border border-gray-200 dark:border-gray-700 bg-transparent p-0.5 disabled:opacity-40" />
    </label>
  );
}

function NumberField({ label, value, onChange, min, max, disabled }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="number" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={`${inputCls} w-24`} />
    </label>
  );
}

export default function AbstractPoster() {
  const canvasRef = useRef(null);
  const historyRef = useRef(new Set());
  const latestRef = useRef(() => {});

  const [randomSize, setRandomSize] = useState(true);
  const [width, setWidth] = useState(1080);
  const [height, setHeight] = useState(1350);
  const [randomBg, setRandomBg] = useState(true);
  const [randomPalette, setRandomPalette] = useState(true);
  const [bgColor, setBgColor] = useState('#0e0e12');
  const [colorA, setColorA] = useState('#7c5cff');
  const [colorB, setColorB] = useState('#d8e83c');
  const [transparent, setTransparent] = useState(false);
  const [highRes, setHighRes] = useState(true);
  const [format, setFormat] = useState('random');
  const [designInfo, setDesignInfo] = useState(null);
  const [auto, setAuto] = useState(false);

  const generate = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const opts = {};
    if (!randomSize) {
      opts.width = Math.max(200, Math.min(4000, parseInt(width, 10) || 1080));
      opts.height = Math.max(200, Math.min(4000, parseInt(height, 10) || 1350));
    }
    if (!randomBg) opts.bgColor = bgColor;
    if (!randomPalette) opts.paletteColors = [colorA, colorB, bgColor];
    opts.transparent = transparent;
    let design = generateUniqueDesign(opts, historyRef.current);
    if (highRes) {
      design = Object.assign({}, design, {
        width: Math.round(design.width * 2.2),
        height: Math.round(design.height * 2.2)
      });
    }
    renderDesignToCanvas(design, canvas);
    setDesignInfo(design);
    setBgColor(design.background.color === 'transparent' ? bgColor : design.background.color);
    setColorA(design.palette.colors[0]);
    setColorB(design.palette.colors[1]);
    setWidth(design.width);
    setHeight(design.height);
  }, [randomSize, width, height, randomBg, randomPalette, bgColor, colorA, colorB, transparent, highRes]);

  latestRef.current = generate;

  useEffect(() => {
    latestRef.current();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => latestRef.current(), 2500);
    return () => clearInterval(id);
  }, [auto]);

  const resolveFormat = useCallback(() => {
    if (format !== 'random') return format;
    if (transparent) return 'png';
    const pool = ['png', 'jpg', 'svg'];
    return pool[Math.floor(Math.random() * pool.length)];
  }, [format, transparent]);

  function download() {
    const canvas = canvasRef.current;
    if (!canvas || !designInfo) return;
    const fmt = resolveFormat();
    const ext = fmt === 'jpg' ? 'jpg' : fmt;
    const fname = `abstract_${designInfo.width}x${designInfo.height}_${Date.now()}.${ext}`;
    downloadCanvas(canvas, fname, fmt);
  }

  return (
    <ToolPanel
      icon={Sparkles}
      title="Abstract Poster Generator"
      subtitle="Unique vector-style poster art from layered primitives"
      accent="from-violet-400 to-purple-600"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%' }} className="block h-auto" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => generate()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-500 to-emerald-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Sparkles size={14} /> Generate
            </button>
            <button onClick={() => setAuto(a => !a)} className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ${auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
              {auto ? <Square size={13} /> : <Play size={13} />} Auto
            </button>
            <button onClick={download} disabled={!designInfo} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          {designInfo && (
            <p className="text-[10px] text-gray-500 dark:text-gray-400">
              {designInfo.width} × {designInfo.height}px · {designInfo.background.color === 'transparent' ? 'Transparent' : designInfo.background.color} · {designInfo.layers.length} layers
            </p>
          )}
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section icon={Ruler} title="Size">
            <Toggle checked={randomSize} onChange={setRandomSize} label="Random size" />
            <NumberField label="Width (px)" value={width} onChange={setWidth} min={200} max={4000} disabled={randomSize} />
            <NumberField label="Height (px)" value={height} onChange={setHeight} min={200} max={4000} disabled={randomSize} />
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
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Format</span>
              <select value={format} onChange={(e) => setFormat(e.target.value)} className={`${inputCls} w-28`}>
                <option value="random">Random</option>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="svg">SVG</option>
              </select>
            </label>
            <Toggle checked={highRes} onChange={setHighRes} label="High resolution (2.2x)" />
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
