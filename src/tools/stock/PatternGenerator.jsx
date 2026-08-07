/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { LayoutGrid, Download, Play, Square, Timer, RotateCcw } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, downloadBlob } from './utils';

const rnd = {
  int(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; },
  float(a, b) { return Math.random() * (b - a) + a; },
  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
  bool(p = 0.5) { return Math.random() < p; },
  hex() { return '#' + Math.floor(Math.random() * 0xFFFFFF).toString(16).padStart(6, '0'); }
};
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function hexToRgb(hex) {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const num = parseInt(hex, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}
function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const [R, G, B] = [r, g, b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}
function contrastRatio(h1, h2) {
  const l1 = luminance(h1) + 0.05, l2 = luminance(h2) + 0.05;
  return l1 > l2 ? l1 / l2 : l2 / l1;
}
function randomContrastingColor(bg, minRatio = 2.3) {
  let c, tries = 0;
  do { c = rnd.hex(); tries++; } while (contrastRatio(c, bg) < minRatio && tries < 50);
  return c;
}

const PATTERNS = [
  { id: 'grid', name: 'Grid Lines', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(18, 46), sw = r.float(1, 3).toFixed(2);
    let s = '';
    for (let x = 0; x <= w; x += cell) s += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + h + '" stroke="' + fg + '" stroke-width="' + sw + '"/>';
    for (let y = 0; y <= h; y += cell) s += '<line x1="0" y1="' + y + '" x2="' + w + '" y2="' + y + '" stroke="' + fg + '" stroke-width="' + sw + '"/>';
    return s;
  }},
  { id: 'diag-cross', name: 'Diagonal Crosshatch', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(14, 34), sw = r.float(1, 2.4).toFixed(2);
    const diag = Math.sqrt(w * w + h * h) * 1.3, cx = w / 2, cy = h / 2;
    let lines = '';
    for (let x = -diag; x <= diag; x += cell) lines += '<line x1="' + x + '" y1="' + (-diag) + '" x2="' + x + '" y2="' + diag + '" stroke="' + fg + '" stroke-width="' + sw + '"/>';
    return '<g transform="translate(' + cx + ',' + cy + ') rotate(45)">' + lines + '</g><g transform="translate(' + cx + ',' + cy + ') rotate(-45)">' + lines + '</g>';
  }},
  { id: 'checker', name: 'Checkerboard', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(24, 64);
    let s = '';
    for (let y = 0, row = 0; y < h; y += cell, row++)
      for (let x = 0, col = 0; x < w; x += cell, col++)
        if ((row + col) % 2 === 0) s += '<rect x="' + x + '" y="' + y + '" width="' + cell + '" height="' + cell + '" fill="' + fg + '"/>';
    return s;
  }},
  { id: 'chevron', name: 'Chevron Zigzag', draw(w, h, fg, bg, tr, r) {
    const amp = r.int(10, 22), step = r.int(16, 30), rowH = r.int(18, 34), sw = r.float(2, 4).toFixed(2);
    let s = '';
    for (let y = 0; y <= h + rowH; y += rowH) {
      let pts = [], up = true;
      for (let x = 0; x <= w + step; x += step) { pts.push(x + ',' + (y + (up ? 0 : amp))); up = !up; }
      s += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + fg + '" stroke-width="' + sw + '"/>';
    }
    return s;
  }},
  { id: 'diamond-lattice', name: 'Diamond Lattice', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(26, 54), sw = r.float(1.5, 3).toFixed(2);
    let s = '';
    for (let y = -cell, row = 0; y < h + cell; y += cell, row++) {
      const off = (row % 2) ? cell / 2 : 0;
      for (let x = -cell + off; x < w + cell; x += cell) {
        s += '<path d="M' + x + ' ' + (y - cell / 2) + ' L' + (x + cell / 2) + ' ' + y + ' L' + x + ' ' + (y + cell / 2) + ' L' + (x - cell / 2) + ' ' + y + ' Z" fill="none" stroke="' + fg + '" stroke-width="' + sw + '"/>';
      }
    }
    return s;
  }},
  { id: 'basket-weave', name: 'Basket Weave', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(28, 50), bar = cell * 0.42;
    let s = '';
    for (let y = 0, row = 0; y < h; y += cell, row++)
      for (let x = 0, col = 0; x < w; x += cell, col++) {
        if ((row + col) % 2 === 0) s += '<rect x="' + x + '" y="' + (y + (cell - bar) / 2) + '" width="' + cell + '" height="' + bar + '" fill="' + fg + '"/>';
        else s += '<rect x="' + (x + (cell - bar) / 2) + '" y="' + y + '" width="' + bar + '" height="' + cell + '" fill="' + fg + '"/>';
      }
    return s;
  }},
  { id: 'dots', name: 'Dot Grid', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(18, 36), rad = (cell * r.float(0.18, 0.34)).toFixed(2);
    let s = '';
    for (let y = cell / 2, row = 0; y < h; y += cell, row++) {
      const off = (row % 2) ? cell / 2 : 0;
      for (let x = cell / 2 + off; x < w; x += cell) s += '<circle cx="' + x + '" cy="' + y + '" r="' + rad + '" fill="' + fg + '"/>';
    }
    return s;
  }},
  { id: 'triangles', name: 'Triangle Mosaic', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(30, 56);
    let s = '';
    for (let y = 0, row = 0; y < h; y += cell, row++)
      for (let x = 0, col = 0; x < w; x += cell, col++) {
        if ((row + col) % 2 === 0) s += '<path d="M' + x + ' ' + y + ' L' + (x + cell) + ' ' + y + ' L' + x + ' ' + (y + cell) + ' Z" fill="' + fg + '"/>';
        else s += '<path d="M' + (x + cell) + ' ' + y + ' L' + (x + cell) + ' ' + (y + cell) + ' L' + x + ' ' + (y + cell) + ' Z" fill="' + fg + '"/>';
      }
    return s;
  }},
  { id: 'brick', name: 'Brick Courses', draw(w, h, fg, bg, tr, r) {
    const bw = r.int(36, 64), bh = r.int(14, 22), gap = r.float(1.5, 3);
    let s = '';
    for (let y = 0, row = 0; y < h; y += bh + gap, row++) {
      const off = (row % 2) ? -(bw / 2) : 0;
      for (let x = off; x < w; x += bw + gap) s += '<rect x="' + x + '" y="' + y + '" width="' + (bw - gap) + '" height="' + bh + '" fill="none" stroke="' + fg + '" stroke-width="' + gap.toFixed(2) + '"/>';
    }
    return s;
  }},
  { id: 'herringbone', name: 'Herringbone', draw(w, h, fg, bg, tr, r) {
    const bw = r.int(50, 80), bh = bw / 4, sw = r.float(1.4, 2.4).toFixed(2);
    let s = '';
    for (let y = -bw; y < h + bw; y += bh * 2)
      for (let x = -bw; x < w + bw; x += bh * 2) {
        s += '<g transform="translate(' + x + ',' + y + ') rotate(45)"><rect width="' + bw + '" height="' + bh + '" fill="none" stroke="' + fg + '" stroke-width="' + sw + '"/></g>';
        s += '<g transform="translate(' + (x + bh) + ',' + (y + bh) + ') rotate(-45)"><rect width="' + bw + '" height="' + bh + '" fill="none" stroke="' + fg + '" stroke-width="' + sw + '"/></g>';
      }
    return s;
  }},
  { id: 'wavy', name: 'Wavy Lines', draw(w, h, fg, bg, tr, r) {
    const rowH = r.int(14, 26), amp = r.int(6, 14), freq = r.float(0.02, 0.05), sw = r.float(1.4, 2.8).toFixed(2);
    let s = '';
    for (let y = 0; y <= h; y += rowH) {
      let d = 'M0 ' + y;
      for (let x = 0; x <= w; x += 8) d += ' L' + x + ' ' + (y + Math.sin(x * freq + y) * amp).toFixed(1);
      s += '<path d="' + d + '" fill="none" stroke="' + fg + '" stroke-width="' + sw + '"/>';
    }
    return s;
  }},
  { id: 'concentric', name: 'Concentric Rings', draw(w, h, fg, bg, tr, r) {
    const cx = w / 2, cy = h / 2, maxR = Math.sqrt(w * w + h * h) / 2, step = r.int(14, 26), sw = r.float(1.2, 2.6).toFixed(2);
    let s = '';
    for (let rad = step; rad < maxR; rad += step) s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rad.toFixed(1) + '" fill="none" stroke="' + fg + '" stroke-width="' + sw + '"/>';
    return s;
  }},
  { id: 'crosses', name: 'Cross Grid', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(26, 48), arm = cell * 0.32, sw = r.float(2, 4).toFixed(2);
    let s = '';
    for (let y = cell / 2; y < h; y += cell)
      for (let x = cell / 2; x < w; x += cell) {
        s += '<line x1="' + (x - arm) + '" y1="' + y + '" x2="' + (x + arm) + '" y2="' + y + '" stroke="' + fg + '" stroke-width="' + sw + '"/>';
        s += '<line x1="' + x + '" y1="' + (y - arm) + '" x2="' + x + '" y2="' + (y + arm) + '" stroke="' + fg + '" stroke-width="' + sw + '"/>';
      }
    return s;
  }},
  { id: 'argyle', name: 'Argyle Diamond', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(40, 70);
    let s = '';
    for (let y = -cell, row = 0; y < h + cell; y += cell, row++)
      for (let x = -cell, col = 0; x < w + cell; x += cell, col++)
        if ((row + col) % 2 === 0) {
          const cx = x + cell / 2, cy = y + cell / 2;
          s += '<path d="M' + cx + ' ' + y + ' L' + (x + cell) + ' ' + cy + ' L' + cx + ' ' + (y + cell) + ' L' + x + ' ' + cy + ' Z" fill="' + fg + '"/>';
        }
    return s;
  }},
  { id: 'plaid', name: 'Plaid / Tartan', draw(w, h, fg, bg, tr, r) {
    const bands = []; const n = r.int(6, 10);
    for (let i = 0; i < n; i++) bands.push(r.bool(0.4) ? r.int(10, 18) : r.int(2, 5));
    let s = '', x = 0, i = 0;
    while (x < w) { const bw = bands[i % bands.length]; s += '<rect x="' + x + '" y="0" width="' + bw + '" height="' + h + '" fill="' + fg + '" opacity="0.85"/>'; x += bw * 2.2; i++; }
    let y = 0; i = 0;
    while (y < h) { const bh = bands[i % bands.length]; s += '<rect x="0" y="' + y + '" width="' + w + '" height="' + bh + '" fill="' + fg + '" opacity="0.85"/>'; y += bh * 2.2; i++; }
    return s;
  }},
  { id: 'mesh', name: 'Polygon Mesh', draw(w, h, fg, bg, tr, r) {
    const cell = r.int(50, 90), sw = r.float(1, 2).toFixed(2);
    const pts = [];
    for (let y = 0; y <= h + cell; y += cell) {
      const row = [];
      for (let x = 0; x <= w + cell; x += cell) row.push([x + r.float(-cell * 0.3, cell * 0.3), y + r.float(-cell * 0.3, cell * 0.3)]);
      pts.push(row);
    }
    let s = '';
    for (let ry = 0; ry < pts.length; ry++)
      for (let cx = 0; cx < pts[ry].length; cx++) {
        const [px, py] = pts[ry][cx];
        if (pts[ry][cx + 1]) { const [nx, ny] = pts[ry][cx + 1]; s += '<line x1="' + px.toFixed(1) + '" y1="' + py.toFixed(1) + '" x2="' + nx.toFixed(1) + '" y2="' + ny.toFixed(1) + '" stroke="' + fg + '" stroke-width="' + sw + '"/>'; }
        if (pts[ry + 1] && pts[ry + 1][cx]) { const [nx, ny] = pts[ry + 1][cx]; s += '<line x1="' + px.toFixed(1) + '" y1="' + py.toFixed(1) + '" x2="' + nx.toFixed(1) + '" y2="' + ny.toFixed(1) + '" stroke="' + fg + '" stroke-width="' + sw + '"/>'; }
        if (pts[ry + 1] && pts[ry + 1][cx + 1] && r.bool(0.5)) { const [nx, ny] = pts[ry + 1][cx + 1]; s += '<line x1="' + px.toFixed(1) + '" y1="' + py.toFixed(1) + '" x2="' + nx.toFixed(1) + '" y2="' + ny.toFixed(1) + '" stroke="' + fg + '" stroke-width="' + sw + '"/>'; }
      }
    return s;
  }},
];

function buildFullSvg(w, h, patternDef, fg, bg, transparent) {
  const body = patternDef.draw(w, h, fg, bg, transparent, rnd);
  const bgRect = transparent ? '' : '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="' + bg + '"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
    '<defs><clipPath id="board-clip"><rect x="0" y="0" width="' + w + '" height="' + h + '"/></clipPath></defs>' +
    bgRect +
    '<g clip-path="url(#board-clip)">' + body + '</g>' +
    '</svg>';
}

function svgToDataUrl(svgString) {
  return 'data:image/svg+xml;charset=utf-8;base64,' + btoa(unescape(encodeURIComponent(svgString)));
}

function rasterize(svgString, pxW, pxH) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = pxW; canvas.height = pxH;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, pxW, pxH);
      resolve(canvas);
    };
    img.onerror = reject;
    img.src = svgToDataUrl(svgString);
  });
}

function computeRasterDims(w, h) {
  const SUPERSCALE = 3, MAXDIM = 4500;
  let pw = w * SUPERSCALE, ph = h * SUPERSCALE;
  if (pw > MAXDIM || ph > MAXDIM) { const f = MAXDIM / Math.max(pw, ph); pw *= f; ph *= f; }
  return { pw: Math.round(pw), ph: Math.round(ph) };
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

export default function PatternGenerator() {
  const canvasRef = useRef(null);
  const latestRef = useRef(() => {});
  const lastRef = useRef(null);
  const usedCombosRef = useRef(new Set());
  const patternPoolRef = useRef(null);
  const autoDownloadRef = useRef(false);

  const [randomSize, setRandomSize] = useState(true);
  const [width, setWidth] = useState('800');
  const [height, setHeight] = useState('800');
  const [randomBg, setRandomBg] = useState(true);
  const [bg, setBg] = useState('#f2f1ec');
  const [randomFg, setRandomFg] = useState(true);
  const [fg, setFg] = useState('#111111');
  const [format, setFormat] = useState('random');
  const [interval, setInterval] = useState('4');
  const [auto, setAuto] = useState(false);
  const [autoDownload, setAutoDownload] = useState(false);
  const [count, setCount] = useState(0);
  const [info, setInfo] = useState('');

  autoDownloadRef.current = autoDownload;

  const renderToCanvas = useCallback(async (svgStr, w, h) => {
    const { pw, ph } = computeRasterDims(w, h);
    return rasterize(svgStr, pw, ph);
  }, []);

  const generate = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let w, h;
    if (randomSize) { w = rnd.int(400, 1400); h = rnd.int(400, 1400); }
    else { w = clamp(parseInt(width, 10) || 800, 50, 4000); h = clamp(parseInt(height, 10) || 800, 50, 4000); }

    let bgHex = randomBg ? rnd.hex() : bg;
    let fgHex = randomFg ? randomContrastingColor(bgHex) : fg;

    let fmt = format;
    if (fmt === 'random') fmt = rnd.pick(['png', 'jpg', 'svg']);

    let patternDef, comboKey, tries = 0;
    let pool = PATTERNS.filter(p => p.id !== patternPoolRef.current);
    do {
      patternDef = rnd.pick(pool.length ? pool : PATTERNS);
      comboKey = patternDef.id + '|' + fgHex + '|' + bgHex + '|' + w + '|' + h + '|' + fmt;
      tries++;
      if (tries > 40) {
        w += rnd.int(1, 9); h += rnd.int(1, 9);
        if (randomFg) fgHex = randomContrastingColor(bgHex);
        comboKey = patternDef.id + '|' + fgHex + '|' + bgHex + '|' + w + '|' + h + '|' + fmt;
        break;
      }
    } while (usedCombosRef.current.has(comboKey));

    const svgFull = buildFullSvg(w, h, patternDef, fgHex, bgHex, false);
    const svgTransparent = buildFullSvg(w, h, patternDef, fgHex, bgHex, true);
    patternPoolRef.current = patternDef.id;

    const src = await renderToCanvas(svgFull, w, h);
    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(src, 0, 0);

    usedCombosRef.current.add(comboKey);
    setCount(c => c + 1);
    setInfo(patternDef.name + ' · ' + w + '×' + h + 'px · FG ' + fgHex + ' · BG ' + (fmt === 'png' ? 'transparent' : bgHex) + ' · ' + fmt.toUpperCase());

    lastRef.current = { svgFull, svgTransparent, fg: fgHex, bg: bgHex, w, h, format: fmt };
  }, [randomSize, width, height, randomBg, bg, randomFg, fg, format]);

  latestRef.current = generate;

  useEffect(() => {
    latestRef.current().catch(console.error);
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => {
      latestRef.current()
        .then(() => { if (autoDownloadRef.current) download(); })
        .catch(console.error);
    }, (parseInt(interval, 10) || 4) * 1000);
    return () => clearInterval(id);
  }, [auto, interval]);

  function download() {
    const last = lastRef.current;
    const canvas = canvasRef.current;
    if (!last || !canvas) return;
    const fname = last.format + '-' + last.w + 'x' + last.h + '-' + Date.now() + '.' + (last.format === 'jpg' ? 'jpg' : last.format);
    if (last.format === 'svg') {
      downloadBlob(new Blob([last.svgFull], { type: 'image/svg+xml;charset=utf-8' }), fname);
      return;
    }
    if (last.format === 'png') {
      renderToCanvas(last.svgTransparent, last.w, last.h).then(temp => {
        downloadCanvas(temp, fname, 'png');
      }).catch(console.error);
      return;
    }
    downloadCanvas(canvas, fname, 'jpg');
  }

  function handleGenerate() {
    generate().catch(console.error);
  }

  function recolorIfPossible(newFg, newBg) {
    const last = lastRef.current;
    const canvas = canvasRef.current;
    if (!last || !canvas) return;
    if (randomFg || randomBg) return;
    const recolored = last.svgFull.split(last.fg).join(newFg).split(last.bg).join(newBg);
    renderToCanvas(recolored, last.w, last.h).then(src => {
      canvas.width = src.width;
      canvas.height = src.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(src, 0, 0);
      last.fg = newFg;
      last.bg = newBg;
      last.svgFull = recolored;
      last.svgTransparent = recolored;
      setInfo(lastRef.current ? 'Recolored · ' + last.w + '×' + last.h + 'px' : info);
    }).catch(console.error);
  }

  function resetMemory() {
    usedCombosRef.current.clear();
    patternPoolRef.current = null;
    setCount(0);
  }

  const numField = (label, value, onChange) => (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="number" value={value} onChange={(e) => onChange(e.target.value)} disabled={randomSize} className={inputCls + ' w-24'} />
    </label>
  );

  const colorField = (label, value, onChange, disabled) => (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className="h-8 w-14 rounded border border-gray-200 dark:border-gray-700 bg-transparent cursor-pointer" />
    </label>
  );

  function onFgChange(v) {
    setFg(v);
    if (!randomFg && !randomBg) recolorIfPossible(v, bg);
  }

  function onBgChange(v) {
    setBg(v);
    if (!randomFg && !randomBg) recolorIfPossible(fg, v);
  }

  return (
    <ToolPanel
      icon={LayoutGrid}
      title="Pattern Generator"
      subtitle="Random tiling patterns with unique color / size / format combos"
      accent="from-teal-400 to-cyan-600"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', borderRadius: '0.75rem' }} className="block" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={handleGenerate} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-400 to-emerald-600 text-white shadow-md hover:opacity-90 transition-opacity">
              <LayoutGrid size={14} /> Generate
            </button>
            <button onClick={() => setAuto(a => !a)} className={'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ' + (auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800')}>
              {auto ? <Square size={13} /> : <Play size={13} />} Auto
            </button>
            <button onClick={download} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Download size={14} /> Download
            </button>
            <button onClick={resetMemory} title="Reset uniqueness memory" className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
              <RotateCcw size={12} /> Reset
            </button>
          </div>
          <p className="text-[10px] text-gray-500 dark:text-gray-400">{count > 0 ? '#' + String(count).padStart(3, '0') : '#000'} unique designs this session{info ? ' · ' + info : ''}</p>
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section title="Width × Height">
            <Toggle checked={randomSize} onChange={setRandomSize} label="Random size" />
            {numField('Width', width, setWidth)}
            {numField('Height', height, setHeight)}
          </Section>
          <Section title="Pattern Color">
            {colorField('FG color', fg, onFgChange, randomFg)}
            <Toggle checked={randomFg} onChange={setRandomFg} label="Random (contrast-safe)" />
          </Section>
          <Section title="Background">
            {colorField('BG color', bg, onBgChange, randomBg)}
            <Toggle checked={randomBg} onChange={setRandomBg} label="Random" />
          </Section>
          <Section title="File Format">
            <select value={format} onChange={(e) => setFormat(e.target.value)} className={inputCls}>
              <option value="random">Random (PNG/JPG/SVG)</option>
              <option value="png">PNG — transparent</option>
              <option value="jpg">JPG</option>
              <option value="svg">SVG — vector</option>
            </select>
          </Section>
          <Section icon={Timer} title="Auto Generate">
            <Toggle checked={auto} onChange={setAuto} label="Auto loop" />
            <Toggle checked={autoDownload} onChange={setAutoDownload} label="Auto download each tick" />
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Interval</span>
              <input type="number" min="2" max="60" value={interval} onChange={(e) => setInterval(e.target.value)} className={inputCls + ' w-20'} />
            </label>
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
