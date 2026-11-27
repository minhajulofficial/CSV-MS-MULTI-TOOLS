/* eslint-disable */

import React, { useRef, useState, useCallback } from 'react';
import { Scissors, Download, Palette, Ruler } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField } from './ToolPanel';
import { useStockGenerator } from './utils';

function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function choice(arr) { return arr[randInt(0, arr.length - 1)]; }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function randomId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function randomPaperColor(fixedHex) {
  if (fixedHex) {
    const { h, s, l } = hexToHsl(fixedHex);
    return {
      fill: hslToHex(h, clamp(s, 25, 60), clamp(l, 78, 92)),
      line: hslToHex(h, clamp(s + 15, 30, 70), clamp(l - 28, 45, 65)),
      hue: Math.round(h)
    };
  }
  const h = rand(0, 360);
  const s = rand(35, 55);
  const l = rand(80, 90);
  return {
    fill: hslToHex(h, s, l),
    line: hslToHex(h, s + 18, l - 30),
    hue: Math.round(h)
  };
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = x => Math.round(255 * x).toString(16).padStart(2, '0');
  return '#' + to(f(0)) + to(f(8)) + to(f(4));
}

function hexToHsl(hex) {
  let r = parseInt(hex.slice(1, 3), 16) / 255;
  let g = parseInt(hex.slice(3, 5), 16) / 255;
  let b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;
  if (max === min) { h = s = 0; }
  else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

const SHAPE_TYPES = ['ellipse', 'blob', 'rect', 'rect-slant', 'wide-rect', 'triangle', 'heart', 'square'];

function basePoints(shapeType, w, h, count) {
  const pts = [];
  const hw = w / 2, hh = h / 2;
  if (shapeType === 'ellipse') {
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      pts.push([Math.cos(t) * hw, Math.sin(t) * hh]);
    }
  } else if (shapeType === 'blob') {
    const ph1 = rand(0, Math.PI * 2), ph2 = rand(0, Math.PI * 2);
    const a1 = rand(0.08, 0.16), a2 = rand(0.05, 0.1);
    const harm1 = randInt(2, 3), harm2 = randInt(4, 6);
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const r = 1 + a1 * Math.sin(harm1 * t + ph1) + a2 * Math.sin(harm2 * t + ph2);
      pts.push([Math.cos(t) * hw * r, Math.sin(t) * hh * r]);
    }
  } else if (shapeType === 'rect' || shapeType === 'square' || shapeType === 'wide-rect') {
    pushEdgePoints(pts, [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], count);
  } else if (shapeType === 'rect-slant') {
    const slant = rand(0.08, 0.3) * h;
    pushEdgePoints(pts, [[-hw, -hh + slant * choice([1, -1])], [hw, -hh], [hw, hh], [-hw, hh]], count);
  } else if (shapeType === 'triangle') {
    const apexShift = rand(-0.25, 0.25) * hw;
    pushEdgePoints(pts, [[apexShift, -hh], [hw, hh], [-hw, hh]], count);
  } else if (shapeType === 'heart') {
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      pts.push([x / 17 * hw, y / 17 * hh]);
    }
  }
  return pts;
}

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

function buildTornShape(shapeType, w, h) {
  const margin = Math.max(10, Math.min(w, h) * 0.07);
  const usableW = w - margin * 2;
  const usableH = h - margin * 2;
  const count = 64;
  const base = basePoints(shapeType, usableW, usableH, count);

  let cx = 0, cy = 0;
  base.forEach(p => { cx += p[0]; cy += p[1]; });
  cx /= base.length; cy /= base.length;

  const tearAmp = Math.min(usableW, usableH) * rand(0.015, 0.035);
  const haloMin = Math.max(3, Math.min(usableW, usableH) * 0.02);
  const haloMax = Math.max(haloMin + 4, Math.min(usableW, usableH) * 0.05);

  const innerPts = [];
  const outerPts = [];
  for (const [px, py] of base) {
    let nx = px - cx, ny = py - cy;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;

    const innerJ = rand(-tearAmp, tearAmp);
    const ix = px + nx * innerJ;
    const iy = py + ny * innerJ;
    innerPts.push([ix, iy]);

    const haloJ = rand(haloMin, haloMax);
    outerPts.push([ix + nx * haloJ, iy + ny * haloJ]);
  }

  // Fit the sheet inside the canvas. The base shape alone can already
  // exceed the margin — blob radius reaches 1.26x (top/sides off-canvas in
  // ~40% of blob draws) and the rect-slant corner sits up to 0.3h above
  // the top edge (~48% of slant draws) — and the tear + halo then push it
  // further out (audit: 3/50 top-clipped, top edgeTouch up to 0.74).
  // Scale the whole shape about the canvas centre so the outer torn edge
  // fits with a clear margin; shapes that already fit are untouched
  // (scale 1), so the composition only changes where it was clipped.
  const FIT_MARGIN = 8;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  outerPts.forEach(([x, y]) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  });
  // Points are centred on (0,0); the canvas spans [-w/2, w/2] x [-h/2, h/2].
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

const usedKeys = new Set();

// Stock ratios contributors actually submit: 3:2 landscape, 2:3 portrait,
// 1:1 square — plus custom W x H. Preset dims are exact pixel sizes.
const RATIO_SIZES = {
  landscape: [3000, 2000],
  portrait: [2000, 3000],
  square: [2400, 2400],
};

function buildDesign(opts) {
  let design, key, tries = 0;
  do {
    const shapeType = choice(SHAPE_TYPES);
    const format = opts.format || 'jpg';
    // The canvas is exactly the declared ratio: shapes fit inside it and
    // must never resize it (the old wide-rect/square/heart overrides did).
    const w = clamp(opts.width, 80, 3000);
    const h = clamp(opts.height, 80, 3000);
    const color = randomPaperColor(opts.customColor || null);
    const gridGap = randInt(14, 26);
    const bg = opts.customBg || 'hsl(' + randInt(0, 360) + ', ' + randInt(15, 35) + '%, ' + randInt(12, 22) + '%)';
    const seed = randomId();

    key = shapeType + '|' + format + '|' + w + 'x' + h + '|' + color.hue + '|' + seed;
    const shape = buildTornShape(shapeType, w, h);
    design = { shapeType, format, w, h, color, gridGap, bg, seed, shape, key };
    tries++;
  } while (usedKeys.has(key) && tries < 30);

  usedKeys.add(key);
  return design;
}

function buildSvgMarkup(design, forExport) {
  const { w, h, shape, color, gridGap, format, bg } = design;
  const cx = w / 2, cy = h / 2;
  const innerD = pointsToPathD(shape.innerPts, cx, cy);
  const outerD = pointsToPathD(shape.outerPts, cx, cy);
  const patId = 'grid_' + design.seed.replace(/[^a-zA-Z0-9]/g, '');

  const showBg = forExport && format !== 'png';
  const bgRect = showBg
    ? '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + bg + '"/>'
    : '';

  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">\n' +
    '<defs>\n' +
    '<pattern id="' + patId + '" patternUnits="userSpaceOnUse" width="' + gridGap + '" height="' + gridGap + '">\n' +
    '<rect x="0" y="0" width="' + gridGap + '" height="' + gridGap + '" fill="' + color.fill + '"/>\n' +
    '<path d="M ' + gridGap + ' 0 L 0 0 0 ' + gridGap + '" fill="none" stroke="' + color.line + '" stroke-width="1" stroke-opacity="0.55"/>\n' +
    '</pattern>\n' +
    '</defs>\n' +
    bgRect + '\n' +
    '<path d="' + outerD + '" fill="#ffffff"/>\n' +
    '<path d="' + innerD + '" fill="url(#' + patId + ')"/>\n' +
    '</svg>';
}

export default function TornPaperSticker() {
  const designRef = useRef(null);
  const gRef = useRef(null);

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

  const g = useStockGenerator({
    fileBase: () => `torn_paper_${Date.now()}`,
    format: 'jpg',
    intervalMs: 2500,
    buildSvg: () => {
      const design = designRef.current;
      if (!design) return '';
      return buildSvgMarkup(design, true);
    },
    draw: useCallback((canvas) => {
      if (!canvas) return;
      const preset = RATIO_SIZES[ratio];
      const opts = {
        width: ratio === 'custom' ? (parseInt(width, 10) || 3000) : preset[0],
        height: ratio === 'custom' ? (parseInt(height, 10) || 2000) : preset[1],
        customColor: customColor ? color : null,
        customBg: customBg ? bgColor : null,
        format: gRef.current ? gRef.current.format : 'jpg'
      };
      const design = buildDesign(opts);
      designRef.current = design;

      canvas.width = design.w;
      canvas.height = design.h;
      const ctx = canvas.getContext('2d');

      const resolved = gRef.current ? gRef.current.format : 'random';
      if (resolved === 'jpg') {
        ctx.fillStyle = design.bg;
        ctx.fillRect(0, 0, design.w, design.h);
      } else {
        ctx.clearRect(0, 0, design.w, design.h);
      }

      const cx = design.w / 2, cy = design.h / 2;
      const outerPath = new Path2D(pointsToPathD(design.shape.outerPts, cx, cy));
      const innerPath = new Path2D(pointsToPathD(design.shape.innerPts, cx, cy));

      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.fill(outerPath);

      ctx.save();
      ctx.clip(innerPath);
      ctx.fillStyle = design.color.fill;
      ctx.fillRect(0, 0, design.w, design.h);

      ctx.strokeStyle = design.color.line;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      const gap = design.gridGap;
      for (let x = 0; x <= design.w + gap; x += gap) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, design.h); ctx.stroke();
      }
      for (let y = 0; y <= design.h + gap; y += gap) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(design.w, y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      ctx.restore();
    }, [ratio, width, height, customColor, color, customBg, bgColor]),
  });

  gRef.current = g;

  return (
    <ToolPanel
      engine={g}
      icon={Scissors}
      title="Torn Paper Sticker Generator"
      subtitle="Unique torn-paper grid notebook shapes with deckle edges"
      accent="from-amber-400 to-orange-600"
    >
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
