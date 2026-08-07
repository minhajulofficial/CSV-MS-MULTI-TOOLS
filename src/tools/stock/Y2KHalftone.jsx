/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Shapes, Download, Play, Timer } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, downloadBlob } from './utils';

function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function pick(arr) { return arr[randInt(0, arr.length - 1)]; }
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function randomHslColor(sExcludeHues = []) {
  let h;
  let tries = 0;
  do {
    h = randInt(0, 359);
    tries++;
  } while (sExcludeHues.some(e => Math.abs(e - h) < 35 || Math.abs(e - h) > 325) && tries < 30);
  const s = randInt(55, 90);
  const l = randInt(45, 68);
  return { h, s, l, css: 'hsl(' + h + ' ' + s + '% ' + l + '%)' };
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = x => Math.round(255 * x).toString(16).padStart(2, '0');
  return '#' + to(f(0)) + to(f(8)) + to(f(4));
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > y) !== (yj > y)) &&
      (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function distToPolygon(x, y, poly) {
  let min = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const d = distToSegment(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
    if (d < min) min = d;
  }
  return min;
}

function signedDistancePolygon(x, y, poly) {
  const d = distToPolygon(x, y, poly);
  return pointInPolygon(x, y, poly) ? d : -d;
}

function signedDistanceCircle(x, y, cx, cy, r) {
  return r - Math.hypot(x - cx, y - cy);
}

function bboxOfPoly(poly) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

function starPoints(cx, cy, spikes, outerR, innerR, rotation, bulge = 0) {
  const pts = [];
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = rotation + i * step - Math.PI / 2;
    pts.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
  }
  if (bulge > 0) {
    const withBulge = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      withBulge.push(a);
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const dx = mx - cx, dy = my - cy;
      const len = Math.hypot(dx, dy) || 1;
      const pull = 1 - bulge;
      withBulge.push([cx + dx * pull, cy + dy * pull]);
    }
    return withBulge;
  }
  return pts;
}

function sparklePoints(cx, cy, outerR, rotation) {
  return starPoints(cx, cy, 4, outerR, outerR * 0.13, rotation, 0.45);
}

function crescentPoints(cx, cy, length, curvature, maxWidth, rotation) {
  const N = 28;
  const top = [];
  const bottom = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const ang = -Math.PI * 0.32 + t * Math.PI * 0.62;
    const cxLocal = Math.sin(ang) * length * 0.5;
    const cyLocal = -Math.cos(ang) * length * 0.5 * curvature + (t - 0.5) * length * (1 - curvature);
    const w = maxWidth * Math.pow(Math.sin(Math.PI * t), 0.7);
    const tangAng = ang + Math.PI / 2;
    const nx = Math.cos(tangAng), ny = Math.sin(tangAng);
    top.push([cxLocal + nx * w * 0.5, cyLocal + ny * w * 0.5]);
    bottom.push([cxLocal - nx * w * 0.5, cyLocal - ny * w * 0.5]);
  }
  const raw = top.concat(bottom.reverse());
  const cosr = Math.cos(rotation), sinr = Math.sin(rotation);
  return raw.map(([x, y]) => [cx + x * cosr - y * sinr, cy + x * sinr + y * cosr]);
}

const SHAPE_TYPES = ['star5', 'star6', 'sparkle', 'sparkleSmall', 'crescent', 'circle'];

function haloRatioFor(type) {
  switch (type) {
    case 'circle': return 0.55;
    case 'crescent': return 0.9;
    case 'sparkleSmall': return 0.5;
    case 'sparkle': return 0.22;
    case 'star6': return 0.16;
    case 'star5':
    default: return 0.14;
  }
}

function buildShapeGeometry(type, cx, cy, size, rotation) {
  switch (type) {
    case 'star5':
      return { kind: 'poly', poly: starPoints(cx, cy, 5, size, size * 0.42, rotation) };
    case 'star6':
      return { kind: 'poly', poly: starPoints(cx, cy, 6, size, size * 0.5, rotation) };
    case 'sparkle':
      return { kind: 'poly', poly: sparklePoints(cx, cy, size, rotation) };
    case 'sparkleSmall':
      return { kind: 'poly', poly: sparklePoints(cx, cy, size * 0.6, rotation) };
    case 'crescent':
      return { kind: 'poly', poly: crescentPoints(cx, cy, size * 2.1, rand(0.35, 0.75), size * 0.42, rotation) };
    case 'circle':
    default:
      return { kind: 'circle', cx, cy, r: size };
  }
}

function geometryBBox(geo, halo) {
  if (geo.kind === 'circle') {
    return {
      minX: geo.cx - geo.r - halo, maxX: geo.cx + geo.r + halo,
      minY: geo.cy - geo.r - halo, maxY: geo.cy + geo.r + halo
    };
  }
  const b = bboxOfPoly(geo.poly);
  return { minX: b.minX - halo, maxX: b.maxX + halo, minY: b.minY - halo, maxY: b.maxY + halo };
}

function signedDistance(geo, x, y) {
  return geo.kind === 'circle'
    ? signedDistanceCircle(x, y, geo.cx, geo.cy, geo.r)
    : signedDistancePolygon(x, y, geo.poly);
}

function dotRadiusFor(d, halo, baseR) {
  const t = d / halo;
  if (t > 0.3) return baseR;
  const clamped = Math.max(-1, Math.min(0.3, t));
  const norm = (clamped + 1) / 1.3;
  const eased = norm * norm * (3 - 2 * norm);
  return baseR * eased;
}

function computeDots(geo, halo, spacing) {
  const bb = geometryBBox(geo, halo);
  const baseR = spacing * 0.46;
  const dots = [];
  let row = 0;
  for (let y = bb.minY; y <= bb.maxY; y += spacing * 0.87) {
    const offset = (row % 2 === 0) ? 0 : spacing / 2;
    for (let x = bb.minX + offset; x <= bb.maxX; x += spacing) {
      const d = signedDistance(geo, x, y);
      if (d > halo * 0.3) continue;
      if (d < -halo) continue;
      const r = dotRadiusFor(d, halo, baseR);
      if (r > spacing * 0.06) dots.push({ x, y, r });
    }
    row++;
  }
  return dots;
}

function coreOutline(geo, halo) {
  if (geo.kind === 'circle') {
    const r = Math.max(0, geo.r - halo * 0.55);
    return { kind: 'circle', cx: geo.cx, cy: geo.cy, r };
  }
  let cx = 0, cy = 0;
  for (const [x, y] of geo.poly) { cx += x; cy += y; }
  cx /= geo.poly.length; cy /= geo.poly.length;
  const inset = geo.poly.map(([x, y]) => {
    const dx = x - cx, dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const pull = Math.max(0, len - halo * 0.55) / len;
    return [cx + dx * pull, cy + dy * pull];
  });
  return { kind: 'poly', poly: inset };
}

const FOLDER_WORDS = ['Batch', 'Set', 'Drop', 'Series', 'Pack', 'Session', 'Mix'];

function approxHalfExtent(type, size, halo) {
  switch (type) {
    case 'crescent': return size * 1.35 + halo;
    case 'circle': return size + halo;
    default: return size * 1.1 + halo;
  }
}

function bboxesOverlapRatio(a, b) {
  const ix = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
  const iy = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
  const interArea = ix * iy;
  const smaller = Math.min((a.maxX - a.minX) * (a.maxY - a.minY), (b.maxX - b.minX) * (b.maxY - b.minY));
  return smaller > 0 ? interArea / smaller : 0;
}

function layoutShapes(width, height, minCount, maxCount) {
  const count = randInt(minCount, maxCount);
  const typePool = shuffle(SHAPE_TYPES);
  const placed = [];
  const overlapAllowance = rand(0.08, 0.28);

  for (let i = 0; i < count; i++) {
    const type = typePool[i % typePool.length];
    const minDim = Math.min(width, height);
    let accepted = null;

    for (let attempt = 0; attempt < 45 && !accepted; attempt++) {
      let size = rand(minDim * 0.10, minDim * 0.30);
      const rotation = rand(0, Math.PI * 2);
      const halo = size * haloRatioFor(type);
      const halfExt = approxHalfExtent(type, size, halo);

      if (halfExt * 2 > Math.min(width, height) * 0.95) {
        size *= 0.6;
      }

      let cx = rand(0, width);
      let cy = rand(0, height);

      const geo0 = buildShapeGeometry(type, cx, cy, size, rotation);
      const bb0 = geometryBBox(geo0, halo);

      let dx = 0, dy = 0;
      if (bb0.minX < 0) dx = -bb0.minX;
      if (bb0.maxX > width) dx = Math.min(dx, width - bb0.maxX);
      if (bb0.minY < 0) dy = -bb0.minY;
      if (bb0.maxY > height) dy = Math.min(dy, height - bb0.maxY);
      cx += dx; cy += dy;

      const geo = buildShapeGeometry(type, cx, cy, size, rotation);
      const bb = geometryBBox(geo, halo);
      if (bb.minX < -0.01 || bb.minY < -0.01 || bb.maxX > width + 0.01 || bb.maxY > height + 0.01) continue;

      const overlapsTooMuch = placed.some(p => bboxesOverlapRatio(bb, p.bbox) > overlapAllowance);
      if (overlapsTooMuch) continue;

      accepted = { type, cx, cy, size, rotation, halo, bbox: bb };
    }

    if (accepted) placed.push(accepted);
  }
  return placed;
}

function buildPalette(n, bgHue, forcedHex) {
  if (forcedHex) return new Array(n).fill(forcedHex);
  const usedHues = [bgHue];
  const colors = [];
  for (let i = 0; i < n; i++) {
    const c = randomHslColor(usedHues);
    usedHues.push(c.h);
    colors.push(hslToHex(c.h, c.s, c.l));
  }
  return colors;
}

function drawShapeToCanvas(c, shape, spacingScale) {
  const geo = buildShapeGeometry(shape.type, shape.cx, shape.cy, shape.size, shape.rotation);
  const halo = shape.halo;
  const core = coreOutline(geo, halo);

  c.fillStyle = shape.color;

  c.beginPath();
  if (core.kind === 'circle') {
    c.arc(core.cx, core.cy, Math.max(core.r, 0), 0, Math.PI * 2);
  } else {
    core.poly.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
    c.closePath();
  }
  c.fill();

  const spacing = Math.max(3.5, shape.size * 0.055) * spacingScale;
  const dots = computeDots(geo, halo, spacing);
  for (const d of dots) {
    c.beginPath();
    c.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    c.fill();
  }
}

function renderDesign(c, design, transparentBg = false) {
  c.clearRect(0, 0, design.width, design.height);
  if (!transparentBg) {
    c.fillStyle = design.bg;
    c.fillRect(0, 0, design.width, design.height);
  }
  for (const shape of design.shapes) drawShapeToCanvas(c, shape, 1);
}

function svgPathFromPoly(poly) {
  return poly.map(([x, y], i) => (i === 0 ? 'M' : 'L') + x.toFixed(2) + ',' + y.toFixed(2)).join(' ') + ' Z';
}

function buildSVG(design) {
  const parts = [];
  parts.push('<?xml version="1.0" encoding="UTF-8" standalone="no"?>');
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="' + design.width + '" height="' + design.height + '" viewBox="0 0 ' + design.width + ' ' + design.height + '">');
  parts.push('<title>Y2K Halftone Shapes</title>');
  parts.push('<rect x="0" y="0" width="' + design.width + '" height="' + design.height + '" fill="' + design.bg + '" fill-opacity="0"/>');

  for (const shape of design.shapes) {
    const geo = buildShapeGeometry(shape.type, shape.cx, shape.cy, shape.size, shape.rotation);
    const halo = shape.halo;
    const core = coreOutline(geo, halo);
    const spacing = Math.max(3.5, shape.size * 0.055);
    const dots = computeDots(geo, halo, spacing);

    parts.push('<g fill="' + shape.color + '">');
    if (core.kind === 'circle') {
      parts.push('<circle cx="' + core.cx.toFixed(2) + '" cy="' + core.cy.toFixed(2) + '" r="' + Math.max(core.r, 0).toFixed(2) + '"/>');
    } else {
      parts.push('<path d="' + svgPathFromPoly(core.poly) + '"/>');
    }
    const dotStrings = dots.map(d => '<circle cx="' + d.x.toFixed(2) + '" cy="' + d.y.toFixed(2) + '" r="' + d.r.toFixed(2) + '"/>');
    parts.push(dotStrings.join(''));
    parts.push('</g>');
  }

  parts.push('</svg>');
  return parts.join('\n');
}

const inputCls = 'w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-violet-400 disabled:opacity-40 disabled:cursor-not-allowed';

function Section({ title, children }) {
  return (
    <div className="pb-4 border-b border-gray-100 dark:border-gray-800 last:border-0 last:pb-0">
      <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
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
      <span className={'relative inline-flex h-5 w-9 items-center rounded-full transition-colors ' + (checked ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-700')}>
        <span className={'inline-block h-4 w-4 transform rounded-full bg-white transition-transform ' + (checked ? 'translate-x-4' : 'translate-x-0.5')} />
      </span>
    </button>
  );
}

export default function Y2KHalftone() {
  const canvasRef = useRef(null);
  const latestRef = useRef(() => {});
  const designRef = useRef(null);

  const [lockSize, setLockSize] = useState(false);
  const [width, setWidth] = useState('1200');
  const [height, setHeight] = useState('1200');
  const [lockBg, setLockBg] = useState(false);
  const [bgColor, setBgColor] = useState('#121214');
  const [lockShape, setLockShape] = useState(false);
  const [shapeColor, setShapeColor] = useState('#ffffff');
  const [format, setFormat] = useState('random');
  const [minShapes, setMinShapes] = useState('3');
  const [maxShapes, setMaxShapes] = useState('6');
  const [auto, setAuto] = useState(false);
  const [autoDownload, setAutoDownload] = useState(false);
  const [interval, setInterval] = useState('2');
  const [info, setInfo] = useState('');
  const [status, setStatus] = useState('Ready to generate an auto Y2K halftone design.');

  let lastSignature = '';

  const generateAndRender = useCallback((download = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pickDim = () => {
      if (lockSize) return Math.max(200, parseInt(width || '1200', 10) || 800);
      return randInt(500, 2000);
    };

    const designWidth = pickDim();
    const designHeight = pickDim();

    let bgHex, bgHue;
    if (lockBg) {
      bgHex = bgColor;
      bgHue = 0;
    } else {
      const isDark = Math.random() < 0.65;
      const bg = randomHslColor([]);
      bgHex = hslToHex(bg.h, isDark ? randInt(15, 35) : randInt(70, 92), isDark ? randInt(6, 16) : randInt(85, 95));
      bgHue = bg.h;
      setBgColor(bgHex);
    }

    const mn = Math.max(1, parseInt(minShapes, 10) || 3);
    const mx = Math.max(mn, parseInt(maxShapes, 10) || 6);
    const shapes = layoutShapes(designWidth, designHeight, mn, mx);

    const forcedColor = lockShape ? shapeColor : null;
    const palette = buildPalette(shapes.length, bgHue, forcedColor);
    shapes.forEach((s, i) => { s.color = palette[i]; });
    if (!forcedColor && palette[0]) setShapeColor(palette[0]);

    let fmt = format;
    if (fmt === 'random') fmt = pick(['png', 'jpg', 'svg']);

    const design = { width: designWidth, height: designHeight, bg: bgHex, shapes, format: fmt };

    const sig = JSON.stringify({ w: designWidth, h: designHeight, bg: bgHex, shapes: shapes.map(s => [s.type, Math.round(s.cx), Math.round(s.cy), Math.round(s.size)]) });
    if (sig === lastSignature && shapes.length) {
      shapes[0].rotation += 0.37;
      shapes[0].cx = Math.min(designWidth - 4, shapes[0].cx + 6);
    }
    lastSignature = sig;

    designRef.current = design;

    canvas.width = designWidth;
    canvas.height = designHeight;
    const ctx = canvas.getContext('2d');
    renderDesign(ctx, design, false);

    setInfo(designWidth + ' × ' + designHeight + 'px · ' + design.format.toUpperCase());
    setStatus(shapes.length + ' shapes · format ' + design.format.toUpperCase());

    if (download) exportDesign(design);
  }, [lockSize, width, height, lockBg, bgColor, lockShape, shapeColor, format, minShapes, maxShapes]);

  latestRef.current = generateAndRender;

  useEffect(() => {
    latestRef.current(false);
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => latestRef.current(autoDownload), parseFloat(interval) * 1000);
    return () => clearInterval(id);
  }, [auto, autoDownload, interval]);

  function exportDesign(design) {
    const folder = pick(FOLDER_WORDS) + '-' + randInt(1000, 9999);
    const fname = 'y2k-shape-' + Date.now() + '-' + randInt(100, 999) + '.' + (design.format === 'jpg' ? 'jpg' : design.format);
    if (design.format === 'svg') {
      downloadBlob(new Blob([buildSVG(design)], { type: 'image/svg+xml' }), fname);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (design.format === 'png') {
      canvas.width = design.width;
      canvas.height = design.height;
      const ctx = canvas.getContext('2d');
      renderDesign(ctx, design, true);
    }
    downloadCanvas(canvas, fname, design.format);
  }

  function handleGenerate() {
    generateAndRender(false);
  }

  function handleDownload() {
    const design = designRef.current;
    if (!design) return;
    exportDesign(design);
  }

  const numField = (label, value, onChange) => (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="number" value={value} onChange={(e) => onChange(e.target.value)} disabled={lockSize} className={inputCls + ' w-24'} />
    </label>
  );

  return (
    <ToolPanel
      icon={Shapes}
      title="Y2K Halftone Shape Generator"
      subtitle="Retro halftone dot-fringe shapes on bold backgrounds"
      accent="from-fuchsia-500 to-purple-600"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', borderRadius: '0.75rem' }} className="block" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={handleGenerate} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-400 to-emerald-600 text-white shadow-md hover:opacity-90 transition-opacity">
              <Shapes size={14} /> Generate
            </button>
            <button onClick={() => setAuto(a => !a)} className={'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ' + (auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800')}>
              <Play size={13} /> {auto ? 'Auto On' : 'Auto Off'}
            </button>
            <button onClick={handleDownload} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          {info && <p className="text-[10px] text-gray-500 dark:text-gray-400">{info}</p>}
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">{status}</p>
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section title="Canvas Size">
            <Toggle checked={lockSize} onChange={setLockSize} label="Lock size (no random)" />
            {numField('Width', width, setWidth)}
            {numField('Height', height, setHeight)}
          </Section>
          <Section title="Colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Background</span>
              <div className="flex items-center gap-2">
                <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} disabled={!lockBg} className="h-8 w-14 rounded border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer" />
                <input type="checkbox" checked={lockBg} onChange={(e) => setLockBg(e.target.checked)} className="accent-green-500" />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Shape</span>
              <div className="flex items-center gap-2">
                <input type="color" value={shapeColor} onChange={(e) => setShapeColor(e.target.value)} disabled={!lockShape} className="h-8 w-14 rounded border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer" />
                <input type="checkbox" checked={lockShape} onChange={(e) => setLockShape(e.target.checked)} className="accent-green-500" />
              </div>
            </div>
          </Section>
          <Section title="File Format">
            <select value={format} onChange={(e) => setFormat(e.target.value)} className={inputCls}>
              <option value="random">Random (PNG / JPG / SVG)</option>
              <option value="png">PNG (Transparent)</option>
              <option value="jpg">JPG</option>
              <option value="svg">SVG (Vector)</option>
            </select>
          </Section>
          <Section title="Shape Count">
            {numField('Min', minShapes, setMinShapes)}
            {numField('Max', maxShapes, setMaxShapes)}
          </Section>
          <Section icon={Timer} title="Auto Generate">
            <Toggle checked={autoDownload} onChange={setAutoDownload} label="Auto download each tick" />
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Interval (s)</span>
              <input type="range" min="0.5" max="10" step="0.5" value={interval} onChange={(e) => setInterval(e.target.value)} className="w-28 accent-green-500" />
            </label>
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
