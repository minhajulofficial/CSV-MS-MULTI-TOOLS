/* eslint-disable */

// Light Effects Pro — procedural lens flare / bokeh / light streaks / sparks /
// glow-orb generators for the Stock Image Builder workspace.
//
// One scene lives in a 0..1 coordinate space, then maps onto:
//   - JPG  : solid dark-navy background, up to 4MP raster
//   - PNG  : transparent background, up to 4MP raster
//   - SVG  : true vector gradients on a 15MP-class viewBox (resolution-independent)
//
// Every style is a plain list of drawable parts, so the canvas renderer and
// the SVG serializer stay perfectly in sync.

import React, { useRef, useState, useCallback } from 'react';
import { Sun, Download, Palette, Ruler, Layers } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField } from './ToolPanel';
import { useStockGenerator, guardDim } from './utils';

const TAU = Math.PI * 2;
const DARK_BG = '#05060c';

function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function pick(arr) { return arr[randInt(0, arr.length - 1)]; }

function hexToRgb(hex) {
  const m = hex.replace('#', '');
  return {
    r: parseInt(m.substring(0, 2), 16),
    g: parseInt(m.substring(2, 4), 16),
    b: parseInt(m.substring(4, 6), 16),
  };
}
function rgba(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x) => Math.round(255 * x).toString(16).padStart(2, '0');
  return '#' + to(f(0)) + to(f(8)) + to(f(4));
}
function lighten(hex, amount) {
  const { r, g, b } = hexToRgb(hex);
  const mix = (c) => Math.round(c + (255 - c) * amount);
  return '#' + mix(r).toString(16).padStart(2, '0') + mix(g).toString(16).padStart(2, '0') + mix(b).toString(16).padStart(2, '0');
}

function buildSchemeHues(scheme) {
  if (scheme === 'cyan') return [195, 215, 235];
  if (scheme === 'gold') return [38, 52, 72];
  if (scheme === 'pink') return [330, 350, 18];
  if (scheme === 'violet') return [268, 285, 310];
  if (scheme === 'green') return [95, 130, 160];
  const base = randInt(0, 359);
  const kind = pick(['mono', 'complementary', 'triad', 'analogous']);
  if (kind === 'mono') return [base, (base + 10) % 360, (base - 10 + 360) % 360];
  if (kind === 'complementary') return [base, (base + 180) % 360, (base + 60) % 360];
  if (kind === 'triad') return [base, (base + 120) % 360, (base + 240) % 360];
  return [base, (base + 30) % 360, (base + 55) % 360];
}

function buildPalette(scheme) {
  const hues = buildSchemeHues(scheme);
  return hues.map((h) => hslToHex(h, randInt(60, 95), randInt(58, 74)));
}

// -- scene builders (0..1 coords) -------------------------------------------

function buildFlare(palette) {
  const parts = [];
  const n = randInt(1, 3);
  for (let i = 0; i < n; i++) {
    const col = pick(palette);
    const x = rand(0.16, 0.84);
    const y = rand(0.12, 0.6);
    const r = rand(0.1, 0.2);
    const rings = randInt(2, 4);
    for (let rk = 0; rk < rings; rk++) {
      parts.push({
        kind: 'ring', x, y, rx: r * (1 + rk * 0.55), ry: r * (0.18 + rk * 0.1),
        col, alpha: 0.2 - rk * 0.04, w: 1,
      });
    }
    parts.push({ kind: 'glow', x, y, r: r * 1.7, col, alpha: 0.5 });
    parts.push({ kind: 'core', x, y, r: r * 0.26, col: '#ffffff', alpha: 0.95 });
    // anamorphic streak
    parts.push({
      kind: 'streak', x, y, len: rand(0.5, 0.9), w: rand(0.02, 0.05),
      col, alpha: 0.4, angle: Math.random() < 0.5 ? 0 : Math.PI / 2,
    });
    // rays
    const rays = randInt(6, 10);
    for (let k = 0; k < rays; k++) {
      parts.push({
        kind: 'ray', x, y, a: (k / rays) * TAU + rand(-0.06, 0.06),
        len: rand(0.3, 0.55), w: rand(0.002, 0.006), col, alpha: 0.14,
      });
    }
  }
  return parts;
}

function buildBokeh(layout, palette) {
  const parts = [];
  const quality = layout.quality; // 1..3
  const count = 24 * quality;
  for (let i = 0; i < count; i++) {
    const r = Math.pow(Math.random(), 2.2) * 0.07 + 0.008;
    const x = rand(0, 1);
    const y = rand(0, 1);
    if (Math.random() < 0.3) {
      parts.push({ kind: 'glow', x, y, r: r * 3.2, col: pick(palette), alpha: rand(0.05, 0.14) });
    } else {
      parts.push({ kind: 'orb', x, y, r, col: pick(palette), alpha: rand(0.35, 0.9) });
    }
  }
  for (let i = 0; i < quality; i++) {
    parts.push({ kind: 'glow', x: rand(0.1, 0.9), y: rand(0.2, 0.85), r: rand(0.28, 0.5), col: pick(palette), alpha: 0.06 });
  }
  return parts;
}

function buildParticles(layout, palette) {
  const parts = [];
  const quality = layout.quality === 1 ? 1 : 2;
  const bursts = randInt(2, 4);
  for (let b = 0; b < bursts; b++) {
    const bx = rand(0.12, 0.88);
    const by = rand(0.12, 0.72);
    parts.push({ kind: 'glow', x: bx, y: by, r: rand(0.12, 0.22), col: pick(palette), alpha: 0.3 });
    const n = 34 * quality;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const dst = Math.pow(Math.random(), 1.5) * rand(0.12, 0.5);
      parts.push({ kind: 'spark', x: bx + Math.cos(a) * dst, y: by + Math.sin(a) * dst, r: rand(0.0016, 0.006), col: pick(palette), alpha: rand(0.4, 1) });
    }
    for (let i = 0; i < 5 * quality; i++) {
      const a = rand(0, TAU);
      const d1 = rand(0.04, 0.16);
      const d2 = d1 + rand(0.03, 0.1);
      parts.push({
        kind: 'sparkline',
        x1: bx + Math.cos(a) * d1, y1: by + Math.sin(a) * d1,
        x2: bx + Math.cos(a) * d2, y2: by + Math.sin(a) * d2,
        w: rand(0.002, 0.005), col: pick(palette), alpha: rand(0.4, 0.9),
      });
    }
  }
  return parts;
}

function buildStreaks(layout, palette) {
  const parts = [];
  const quality = layout.quality === 1 ? 4 : 8;
  for (let i = 0; i < quality; i++) {
    const col = pick(palette);
    if (Math.random() < 0.45) {
      parts.push({ kind: 'glowbar', x: rand(0.12, 0.88), y0: rand(0.6, 0.95), y1: rand(-0.12, 0.15), w: rand(0.03, 0.1), col, alpha: rand(0.5, 0.9), horiz: false });
    } else {
      parts.push({ kind: 'glowbar', x: rand(0.06, 0.9), y: rand(0.1, 0.9), w: rand(0.03, 0.1), col, alpha: rand(0.5, 0.9), horiz: true });
    }
  }
  parts.push({ kind: 'halo', r: rand(0.34, 0.5), col: palette[0], alpha: 0.05 });
  return parts;
}

function buildOrb(layout, palette) {
  const parts = [];
  const cx = rand(0.4, 0.6);
  const cy = rand(0.32, 0.5);
  const col = pick(palette);
  const r = rand(0.2, 0.32);
  parts.push({ kind: 'glow', x: cx, y: cy, r: r * 2.4, col, alpha: 0.5 });
  parts.push({ kind: 'glow', x: cx, y: cy, r: r * 1.4, col, alpha: 0.85 });
  for (let k = 0; k < 3; k++) {
    const rr = r * (1 + k * 0.45);
    parts.push({ kind: 'ring', x: cx, y: cy, rx: rr, ry: rr, col, alpha: 0.34 - k * 0.08, w: 1 });
  }
  const rays = randInt(16, 24);
  for (let k = 0; k < rays; k++) {
    parts.push({ kind: 'ray', x: cx, y: cy, a: (k / rays) * TAU + rand(-0.02, 0.02), len: r * rand(1.2, 1.8), w: rand(0.003, 0.008), col, alpha: rand(0.25, 0.55) });
  }
  parts.push({ kind: 'core', x: cx, y: cy, r: r * 0.3, col: lighten(col, 0.85), alpha: 0.95 });
  return parts;
}

function buildScene(style, layout, palette) {
  switch (style) {
    case 'flare': return buildFlare(palette);
    case 'bokeh': return buildBokeh(layout, palette);
    case 'sparks': return buildParticles(layout, palette);
    case 'streaks': return buildStreaks(layout, palette);
    default: return buildOrb(layout, palette);
  }
}

// -- canvas rendering -------------------------------------------------------

function drawPart(c, p) {
  switch (p.kind) {
    case 'glow': {
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, rgba(p.col, p.alpha));
      g.addColorStop(1, rgba(p.col, 0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, TAU);
      c.fill();
      break;
    }
    case 'orb': {
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, rgba('#ffffff', p.alpha));
      g.addColorStop(0.35, rgba(p.col, p.alpha));
      g.addColorStop(1, rgba(p.col, 0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, TAU);
      c.fill();
      break;
    }
    case 'core': {
      c.fillStyle = rgba(p.col, p.alpha);
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, TAU);
      c.fill();
      break;
    }
    case 'ring': {
      c.strokeStyle = rgba(p.col, p.alpha);
      c.lineWidth = p.w;
      c.beginPath();
      c.ellipse(p.x, p.y, p.rx, p.ry || p.rx, 0, 0, TAU);
      c.stroke();
      break;
    }
    case 'ray':
    case 'streak': {
      c.strokeStyle = rgba(p.col, p.alpha);
      c.lineWidth = p.w;
      c.beginPath();
      const a = p.kind === 'ray' ? p.a : p.angle;
      c.moveTo(p.x, p.y);
      c.lineTo(p.x + Math.cos(a) * p.len, p.y + Math.sin(a) * p.len);
      c.stroke();
      break;
    }
    case 'spark': {
      c.fillStyle = rgba(p.col, p.alpha);
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, TAU);
      c.fill();
      break;
    }
    case 'sparkline': {
      c.strokeStyle = rgba(p.col, p.alpha);
      c.lineWidth = p.w;
      c.beginPath();
      c.moveTo(p.x1, p.y1);
      c.lineTo(p.x2, p.y2);
      c.stroke();
      break;
    }
    case 'glowbar': {
      const g = c.createLinearGradient(0, 0, p.horiz ? 1 : 0, p.horiz ? 0 : 1);
      g.addColorStop(0, rgba(p.col, 0));
      g.addColorStop(0.5, rgba(p.col, p.alpha));
      g.addColorStop(1, rgba(p.col, 0));
      c.fillStyle = g;
      if (p.horiz) c.fillRect(0, p.y - p.w / 2, 1, p.w);
      else c.fillRect(p.x - p.w / 2, 0, p.w, 1);
      break;
    }
    case 'halo': {
      const g = c.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, p.r);
      g.addColorStop(0, rgba(p.col, p.alpha));
      g.addColorStop(1, rgba(p.col, 0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(0.5, 0.5, p.r, 0, TAU);
      c.fill();
      break;
    }
    default: break;
  }
}

function renderParts(c, parts) {
  c.globalCompositeOperation = 'lighter';
  for (const p of parts) drawPart(c, p);
  c.globalCompositeOperation = 'source-over';
}

// -- SVG serializer (15MP-class viewBox) ------------------------------------

function buildSvg(parts, W, H, bg, transparent) {
  let gid = 0;
  const defs = [];
  const body = [];
  const f = (v) => (v * W).toFixed(2);
  const fy = (v) => (v * H).toFixed(2);
  const fnum = (v) => v.toFixed(3);

  for (const p of parts) {
    switch (p.kind) {
      case 'glow': {
        const id = 'gl' + gid++;
        defs.push('<radialGradient id="' + id + '">' +
          '<stop offset="0" stop-color="' + p.col + '" stop-opacity="' + fnum(p.alpha) + '"/>' +
          '<stop offset="1" stop-color="' + p.col + '" stop-opacity="0"/>' +
          '</radialGradient>');
        body.push('<ellipse cx="' + f(p.x) + '" cy="' + fy(p.y) + '" rx="' + f(p.r) + '" ry="' + fy(p.r) + '" fill="url(#' + id + ')"/>');
        break;
      }
      case 'orb': {
        const id = 'gl' + gid++;
        defs.push('<radialGradient id="' + id + '">' +
          '<stop offset="0" stop-color="rgb(255,255,255)" stop-opacity="' + fnum(p.alpha) + '"/>' +
          '<stop offset="0.35" stop-color="' + p.col + '" stop-opacity="' + fnum(p.alpha) + '"/>' +
          '<stop offset="1" stop-color="' + p.col + '" stop-opacity="0"/>' +
          '</radialGradient>');
        body.push('<ellipse cx="' + f(p.x) + '" cy="' + fy(p.y) + '" rx="' + f(p.r) + '" ry="' + fy(p.r) + '" fill="url(#' + id + ')"/>');
        break;
      }
      case 'core': {
        body.push('<ellipse cx="' + f(p.x) + '" cy="' + fy(p.y) + '" rx="' + f(p.r) + '" ry="' + fy(p.r) + '" fill="' + p.col + '" fill-opacity="' + fnum(p.alpha) + '"/>');
        break;
      }
      case 'ring': {
        body.push('<ellipse cx="' + f(p.x) + '" cy="' + fy(p.y) + '" rx="' + f(p.rx) + '" ry="' + fy(p.ry || p.rx) + '" fill="none" stroke="' + p.col + '" stroke-opacity="' + fnum(p.alpha) + '" stroke-width="' + fnum(p.w * (Math.min(W, H) / 1200)) + '"/>');
        break;
      }
      case 'ray':
      case 'streak': {
        const a = p.kind === 'ray' ? p.a : p.angle;
        const x2 = p.x + Math.cos(a) * p.len;
        const y2 = p.y + Math.sin(a) * p.len;
        body.push('<line x1="' + f(p.x) + '" y1="' + fy(p.y) + '" x2="' + f(x2) + '" y2="' + fy(y2) + '" stroke="' + p.col + '" stroke-opacity="' + fnum(p.alpha) + '" stroke-width="' + fnum(p.w * (Math.min(W, H) / 1200)) + '"/>');
        break;
      }
      case 'spark': {
        body.push('<ellipse cx="' + f(p.x) + '" cy="' + fy(p.y) + '" rx="' + f(p.r) + '" ry="' + fy(p.r) + '" fill="' + p.col + '" fill-opacity="' + fnum(p.alpha) + '"/>');
        break;
      }
      case 'sparkline': {
        body.push('<line x1="' + f(p.x1) + '" y1="' + fy(p.y1) + '" x2="' + f(p.x2) + '" y2="' + fy(p.y2) + '" stroke="' + p.col + '" stroke-opacity="' + fnum(p.alpha) + '" stroke-width="' + fnum(p.w * (Math.min(W, H) / 1200)) + '"/>');
        break;
      }
      case 'glowbar': {
        const id = 'gl' + gid++;
        const x1 = p.horiz ? 0 : f(p.x);
        const y1 = p.horiz ? fy(p.y) : 0;
        const x2 = p.horiz ? f(1) : f(p.x);
        const y2 = p.horiz ? fy(p.y) : fy(1);
        defs.push('<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" gradientUnits="userSpaceOnUse">' +
          '<stop offset="0" stop-color="' + p.col + '" stop-opacity="0"/>' +
          '<stop offset="0.5" stop-color="' + p.col + '" stop-opacity="' + fnum(p.alpha) + '"/>' +
          '<stop offset="1" stop-color="' + p.col + '" stop-opacity="0"/>' +
          '</linearGradient>');
        if (p.horiz) body.push('<rect x="0" y="' + fy(p.y - p.w / 2) + '" width="' + f(1) + '" height="' + fy(p.w) + '" fill="url(#' + id + ')"/>');
        else body.push('<rect x="' + f(p.x - p.w / 2) + '" y="0" width="' + f(p.w) + '" height="' + fy(1) + '" fill="url(#' + id + ')"/>');
        break;
      }
      case 'halo': {
        const id = 'gl' + gid++;
        defs.push('<radialGradient id="' + id + '">' +
          '<stop offset="0" stop-color="' + p.col + '" stop-opacity="' + fnum(p.alpha) + '"/>' +
          '<stop offset="1" stop-color="' + p.col + '" stop-opacity="0"/>' +
          '</radialGradient>');
        body.push('<ellipse cx="' + f(0.5) + '" cy="' + fy(0.5) + '" rx="' + f(p.r) + '" ry="' + fy(p.r) + '" fill="url(#' + id + ')"/>');
        break;
      }
      default: break;
    }
  }

  const bgRect = transparent ? '' : '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="' + bg + '"/>';
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">',
    '<title>Light Effects Pro</title>',
    bgRect,
    defs.length ? '<defs>' + defs.join('') + '</defs>' : '',
    body.join('\n'),
    '</svg>',
  ].join('\n');
}

const STYLES = [
  { id: 'flare',   label: 'Lens Flare' },
  { id: 'bokeh',   label: 'Bokeh' },
  { id: 'streaks', label: 'Light Streaks' },
  { id: 'sparks',  label: 'Sparks & Particles' },
  { id: 'orb',     label: 'Glow Orb / Ray Burst' },
];

const SCHEMES = ['random', 'cyan', 'gold', 'pink', 'violet', 'green'];

// Stock ratios contributors actually submit: 3:2 landscape, 2:3 portrait,
// 1:1 square — plus a custom W x H option (custom has no fixed aspect).
const ASPECTS = {
  landscape: 3 / 2,
  portrait: 2 / 3,
  square: 1,
};

export default function LightFXPro() {
  const partsRef = useRef([]);
  const gRef = useRef(null);

  const [style, setStyle] = useState('flare');
  const [scheme, setScheme] = useState('random');
  const [orientation, setOrientation] = useState('landscape');
  const [quality, setQuality] = useState('2');
  const [lockScheme, setLockScheme] = useState(false);
  const [bg, setBg] = useState(DARK_BG);
  const [customWidth, setCustomWidth] = useState('3000');
  const [customHeight, setCustomHeight] = useState('2000');

  const draw = useCallback((canvas) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const palette = buildPalette(lockScheme ? scheme : 'random');
    const parts = buildScene(style, { quality: parseInt(quality, 10) || 1 }, palette);
    partsRef.current = parts;

    let W, H;
    if (orientation === 'custom') {
      [W, H] = guardDim(parseInt(customWidth, 10) || 3000, parseInt(customHeight, 10) || 2000, 4000000);
    } else {
      const aspect = ASPECTS[orientation] || 3 / 2;
      W = Math.round(Math.sqrt(4000000 * aspect));
      H = Math.round(Math.sqrt(4000000 / aspect));
      [W, H] = guardDim(W, H, 4000000);
    }

    canvas.width = W;
    canvas.height = H;
    ctx.save();
    ctx.setTransform(W, 0, 0, H, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    // PNG exports are transparent (see the note under Format); only JPG gets the solid bg.
    const resolved = gRef.current ? gRef.current.format : 'jpg';
    if (resolved !== 'png') {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1, 1);
    }
    renderParts(ctx, parts);
    ctx.restore();
  }, [style, quality, lockScheme, scheme, bg, orientation, customWidth, customHeight]);

  const g = useStockGenerator({
    fileBase: () => `light_effects_${style}_${Date.now()}`,
    format: 'jpg',
    intervalMs: 2500,
    buildSvg: () => {
      const parts = partsRef.current || [];
      let vW, vH;
      if (orientation === 'custom') {
        [vW, vH] = guardDim(parseInt(customWidth, 10) || 3000, parseInt(customHeight, 10) || 2000, 15000000);
      } else {
        const aspect = ASPECTS[orientation] || 3 / 2;
        vW = Math.round(Math.sqrt(15000000 * aspect));
        vH = Math.round(Math.sqrt(15000000 / aspect));
      }
      return buildSvg(parts, vW, vH, bg, true);
    },
    draw,
  });

  gRef.current = g;

  return (
    <ToolPanel
      engine={g}
      icon={Sun}
      title="Light Effects Pro"
      subtitle="Lens flares, bokeh, streaks, sparks and glow orbs — 4MP raster, 15MP vector"
      accent="from-sky-500 to-indigo-600"
    >
      <Section icon={Layers} title="Style">
        <SelectField
          label="Effect"
          value={style}
          onChange={setStyle}
          options={STYLES.map((s) => s.id)}
        />
        <SelectField
          label="Color scheme"
          value={scheme}
          onChange={setScheme}
          options={SCHEMES}
          disabled={!lockScheme}
        />
        <Toggle checked={lockScheme} onChange={setLockScheme} label="Lock color scheme" />
      </Section>

      <Section icon={Ruler} title="Canvas">
        <SelectField
          label="Ratio"
          value={orientation}
          onChange={setOrientation}
          options={['landscape', 'portrait', 'square', 'custom']}
        />
        <NumberField label="Width (px)" value={customWidth} onChange={setCustomWidth} min={200} max={6000} disabled={orientation !== 'custom'} />
        <NumberField label="Height (px)" value={customHeight} onChange={setCustomHeight} min={200} max={6000} disabled={orientation !== 'custom'} />
        <SelectField
          label="Density"
          value={quality}
          onChange={setQuality}
          options={['1', '2', '3']}
        />
      </Section>

      <Section icon={Palette} title="Background (JPG)">
        <ColorField label="Solid bg" value={bg} onChange={setBg} />
      </Section>

      <Section icon={Download} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg']} />
        <p className="text-[10px] text-gray-400 dark:text-gray-500 leading-relaxed">
          PNG is transparent · SVG exports as true vector up to 15MP · JPG fills the solid background.
        </p>
      </Section>
    </ToolPanel>
  );
}