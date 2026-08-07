/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Scissors, Download, Play, Square } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, downloadBlob } from './utils';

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

function pickFormat() {
  return choice(['png', 'jpg', 'svg']);
}

function buildDesign(opts) {
  let design, key, tries = 0;
  do {
    const shapeType = choice(SHAPE_TYPES);
    const format = pickFormat();
    let w = opts.randomSize ? randInt(220, 760) : clamp(opts.width, 80, 3000);
    let h = opts.randomSize ? randInt(180, 620) : clamp(opts.height, 80, 3000);
    if (opts.randomSize && shapeType === 'wide-rect') h = Math.round(w * rand(0.22, 0.42));
    if (opts.randomSize && shapeType === 'square') h = w = Math.round((w + h) / 2);
    if (opts.randomSize && shapeType === 'heart') { if (h < w) h = Math.round(w * rand(0.9, 1.1)); }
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

function renderToCanvas(design) {
  const w = design.w;
  const h = design.h;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (design.format === 'jpg') {
    ctx.fillStyle = design.bg;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.clearRect(0, 0, w, h);
  }

  const cx = w / 2, cy = h / 2;
  const outerPath = new Path2D(pointsToPathD(design.shape.outerPts, cx, cy));
  const innerPath = new Path2D(pointsToPathD(design.shape.innerPts, cx, cy));

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fill(outerPath);

  ctx.save();
  ctx.clip(innerPath);
  ctx.fillStyle = design.color.fill;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = design.color.line;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  const gap = design.gridGap;
  for (let x = 0; x <= w + gap; x += gap) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y <= h + gap; y += gap) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  ctx.restore();
  return canvas;
}

const SHAPE_LABELS = {
  ellipse: 'Ellipse', blob: 'Blob', rect: 'Rectangle', 'rect-slant': 'Torn Strip',
  'wide-rect': 'Wide Strip', triangle: 'Triangle', heart: 'Heart', square: 'Square'
};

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

export default function TornPaperSticker() {
  const canvasRef = useRef(null);
  const latestRef = useRef(() => {});

  const [randomSize, setRandomSize] = useState(true);
  const [width, setWidth] = useState('420');
  const [height, setHeight] = useState('320');
  const [customColor, setCustomColor] = useState(false);
  const [color, setColor] = useState('#fbc4d4');
  const [customBg, setCustomBg] = useState(false);
  const [bgColor, setBgColor] = useState('#1b1a1f');
  const [auto, setAuto] = useState(false);
  const [intervalMs, setIntervalMs] = useState('2000');
  const [info, setInfo] = useState('');
  const [status, setStatus] = useState('Ready. Click Generate for a new torn paper sticker.');

  const designRef = useRef(null);

  const renderPreview = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const opts = {
      randomSize,
      width: parseInt(width, 10) || 420,
      height: parseInt(height, 10) || 320,
      customColor: customColor ? color : null,
      customBg: customBg ? bgColor : null
    };
    const design = buildDesign(opts);
    designRef.current = design;

    const src = renderToCanvas(design);
    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(src, 0, 0);

    const label = SHAPE_LABELS[design.shapeType] || design.shapeType;
    setInfo(design.w + ' × ' + design.h + 'px · ' + label + ' · ' + design.format.toUpperCase());
    setStatus('Unique torn paper: ' + label + ' · ' + design.w + '×' + design.h + 'px');
  }, [randomSize, width, height, customColor, color, customBg, bgColor]);

  latestRef.current = renderPreview;

  useEffect(() => {
    latestRef.current();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => latestRef.current(), parseInt(intervalMs, 10) || 2000);
    return () => clearInterval(id);
  }, [auto, intervalMs]);

  function download() {
    const design = designRef.current;
    const canvas = canvasRef.current;
    if (!design || !canvas) return;
    const fname = 'torn-paper-' + design.seed + '.' + (design.format === 'jpg' ? 'jpg' : design.format);
    if (design.format === 'svg') {
      downloadBlob(new Blob([buildSvgMarkup(design, true)], { type: 'image/svg+xml;charset=utf-8' }), fname);
      return;
    }
    downloadCanvas(canvas, fname, design.format);
    setStatus('Downloading ' + design.w + '×' + design.h + 'px ' + design.format.toUpperCase() + '…');
  }

  const numField = (label, value, onChange) => (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="number" value={value} onChange={(e) => onChange(e.target.value)} disabled={randomSize} className={inputCls + ' w-24'} />
    </label>
  );

  return (
    <ToolPanel
      icon={Scissors}
      title="Torn Paper Sticker Generator"
      subtitle="Unique torn-paper grid notebook shapes with deckle edges"
      accent="from-amber-400 to-orange-600"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="mb-3 rounded-2xl p-2 bg-[repeating-conic-gradient(#eee_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] dark:bg-[repeating-conic-gradient(#0f2415_0%_25%,#0a1a0f_0%_50%)] dark:bg-[length:16px_16px] border border-gray-200 dark:border-gray-800">
            <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', borderRadius: '0.75rem' }} className="block" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => renderPreview()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-400 to-emerald-600 text-white shadow-md hover:opacity-90 transition-opacity">
              <Scissors size={14} /> Generate
            </button>
            <button onClick={() => setAuto(a => !a)} className={'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ' + (auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800')}>
              {auto ? <Square size={13} /> : <Play size={13} />} Auto
            </button>
            <button onClick={download} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          {info && <p className="text-[10px] text-gray-500 dark:text-gray-400">{info}</p>}
          <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">{status}</p>
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section title="Size">
            <Toggle checked={randomSize} onChange={setRandomSize} label="Random size each click" />
            {numField('Width', width, setWidth)}
            {numField('Height', height, setHeight)}
          </Section>
          <Section title="Paper Color">
            <Toggle checked={customColor} onChange={setCustomColor} label="Use custom color" />
            <div className="flex items-center gap-2">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} disabled={!customColor} className="h-8 w-14 rounded border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer" />
              <span className="text-[11px] text-gray-500 dark:text-gray-400">Pastel is used when unchecked</span>
            </div>
          </Section>
          <Section title="Background (JPG/SVG)">
            <Toggle checked={customBg} onChange={setCustomBg} label="Use custom background" />
            <div className="flex items-center gap-2">
              <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} disabled={!customBg} className="h-8 w-14 rounded border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer" />
              <span className="text-[11px] text-gray-500 dark:text-gray-400">PNG is always transparent</span>
            </div>
          </Section>
          <Section title="Auto Generate">
            <Toggle checked={auto} onChange={setAuto} label="Auto-generate loop" />
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Interval</span>
              <select value={intervalMs} onChange={(e) => setIntervalMs(e.target.value)} className={inputCls + ' w-28'}>
                <option value="1000">1 second</option>
                <option value="2000">2 seconds</option>
                <option value="5000">5 seconds</option>
              </select>
            </label>
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
