/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Heart, Download, RefreshCw, Shuffle, Play, Square, Palette, Ruler, Image as ImageIcon, Timer } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas, rand, randInt, pick } from './utils';

const HEART_PATH_D =
  "M50,100 L42.75,92.81 C17,67.36 0,50.58 0,29.98 " +
  "C0,13.18 12.11,0 27.5,0 C36.2,0 44.55,4.42 50,11.39 " +
  "C55.45,4.42 63.8,0 72.5,0 C87.89,0 100,13.18 100,29.98 " +
  "C100,50.58 83,67.36 57.25,92.81 Z";

const PATTERN_TYPES = [
  "grid", "puzzle", "split", "facet",
  "pinwheel", "shatter", "brick", "xcross"
];

const PATTERN_LABEL = {
  grid: "Grid Heart",
  puzzle: "Puzzle Heart",
  split: "Split Heart",
  facet: "Facet Heart",
  pinwheel: "Pinwheel Heart",
  shatter: "Shatter Heart",
  brick: "Brick Heart",
  xcross: "X-Cross Heart"
};

const BOUNDS = { x0: -8, y0: -8, x1: 108, y1: 108 };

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

function rndPct(a, b) { return a + Math.random() * (b - a); }

function centroid(poly) {
  let x = 0, y = 0;
  poly.forEach(p => { x += p[0]; y += p[1]; });
  return [x / poly.length, y / poly.length];
}

function heartPath2D() {
  return new Path2D(HEART_PATH_D);
}

function hslHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = x => Math.round(255 * x).toString(16).padStart(2, "0");
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.round(r + (255 - r) * amt);
  g = Math.round(g + (255 - g) * amt);
  b = Math.round(b + (255 - b) * amt);
  return `#${[r, g, b].map(x => x.toString(16).padStart(2, "0")).join("")}`;
}

function buildScene() {
  return {
    hillBase: rndPct(52, 72),
    hillAmp: rndPct(4, 11),
    hillFreq: rndPct(0.03, 0.09),
    hillPhase: rand(0, Math.PI * 2),
    clouds: Array.from({ length: randInt(2, 4) }, () => ({
      x: rndPct(5, 95),
      y: rndPct(6, Math.max(18, 40)),
      scale: rndPct(0.6, 1.3)
    }))
  };
}

function hillY(scene, x) {
  return scene.hillBase + Math.sin(x * scene.hillFreq + scene.hillPhase) * scene.hillAmp;
}

function drawCloudCanvas(ctx, x, y, s) {
  const r = 4.5 * s;
  [[0, 0], [r * 1.1, -r * 0.3], [-r * 1.1, -r * 0.2], [r * 2.1, 0.2], [-r * 2.0, 0.3]]
    .forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, r * 0.95, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    });
}

function drawSceneCanvas(ctx, palette, scene) {
  const M = 40;
  const grad = ctx.createLinearGradient(0, -M, 0, 100 + M);
  grad.addColorStop(0, palette.sky2);
  grad.addColorStop(0.6, palette.sky);
  grad.addColorStop(1, palette.sky);
  ctx.fillStyle = grad;
  ctx.fillRect(-M, -M, 100 + 2 * M, 100 + 2 * M);

  ctx.fillStyle = palette.cloud;
  scene.clouds.forEach(c => {
    drawCloudCanvas(ctx, c.x, c.y, c.scale);
  });

  ctx.beginPath();
  ctx.moveTo(-M, hillY(scene, -M));
  for (let x = -M; x <= 100 + M; x += 4) {
    ctx.lineTo(x, hillY(scene, x));
  }
  ctx.lineTo(100 + M, 100 + M);
  ctx.lineTo(-M, 100 + M);
  ctx.closePath();
  ctx.fillStyle = palette.hill;
  ctx.fill();
}

function rectPoly(x0, y0, x1, y1) {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}

function jitterLine(x0, y0, x1, y1, segments, amp) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    let x = x0 + (x1 - x0) * t;
    let y = y0 + (y1 - y0) * t;
    if (i > 0 && i < segments) {
      const nx = -(y1 - y0), ny = (x1 - x0);
      const len = Math.hypot(nx, ny) || 1;
      const bump = Math.sin(t * Math.PI * randInt(1, 2)) * amp * (Math.random() < 0.5 ? 1 : -1);
      x += (nx / len) * bump;
      y += (ny / len) * bump;
    }
    pts.push([x, y]);
  }
  return pts;
}

function genGrid() {
  const cols = randInt(4, 7), rows = randInt(5, 8);
  const w = (BOUNDS.x1 - BOUNDS.x0) / cols, h = (BOUNDS.y1 - BOUNDS.y0) / rows;
  const cells = [], edges = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const poly = rectPoly(
        BOUNDS.x0 + c * w, BOUNDS.y0 + r * h,
        BOUNDS.x0 + (c + 1) * w, BOUNDS.y0 + (r + 1) * h
      );
      cells.push({ poly, t: null });
      edges.push(poly);
    }
  }
  return { name: "grid", cells, edges };
}

function genPuzzle() {
  const cols = randInt(3, 5), rows = randInt(4, 6);
  const w = (BOUNDS.x1 - BOUNDS.x0) / cols, h = (BOUNDS.y1 - BOUNDS.y0) / rows;
  const cells = [], edges = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = BOUNDS.x0 + c * w, y0 = BOUNDS.y0 + r * h;
      const x1 = x0 + w, y1 = y0 + h;
      const amp = Math.min(w, h) * 0.18;
      const top = jitterLine(x0, y0, x1, y0, 6, amp);
      const right = jitterLine(x1, y0, x1, y1, 6, amp);
      const bottom = jitterLine(x1, y1, x0, y1, 6, amp);
      const left = jitterLine(x0, y1, x0, y0, 6, amp);
      const poly = [...top, ...right, ...bottom, ...left];
      cells.push({ poly, t: null });
      edges.push(poly);
    }
  }
  return { name: "puzzle", cells, edges };
}

function genSplit() {
  const n = randInt(2, 4);
  const cx = 50, cy = 55;
  const angles = [];
  let a = rand(0, Math.PI * 2);
  for (let i = 0; i < n; i++) { angles.push(a); a += (Math.PI * 2 / n) * rndPct(0.7, 1.3); }
  angles.sort((p, q) => p - q);
  const far = 140;
  const boundaryPts = angles.map(ang => [cx + Math.cos(ang) * far, cy + Math.sin(ang) * far]);
  const cells = [], edges = [];
  for (let i = 0; i < n; i++) {
    const p1 = boundaryPts[i];
    const p2 = boundaryPts[(i + 1) % n];
    const poly = [[cx, cy], p1, p2];
    const c = centroid(poly);
    const dx = rndPct(-3, 3), dy = rndPct(-3, 3), rot = rndPct(-6, 6);
    cells.push({ poly, t: { tx: dx, ty: dy, rot, scale: rndPct(0.94, 1) } });
    edges.push(poly);
  }
  return { name: "split", cells, edges };
}

function genFacet() {
  const n = randInt(9, 15);
  const cx = 50, cy = 52;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + rndPct(-0.15, 0.15);
    const rad = rndPct(48, 75);
    pts.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad * 1.15]);
  }
  const cells = [], edges = [];
  for (let i = 0; i < n; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % n];
    const poly = [[cx, cy], p1, p2];
    cells.push({ poly, t: { tx: 0, ty: 0, rot: 0, scale: rndPct(0.95, 1.02) } });
    edges.push(poly);
  }
  return { name: "facet", cells, edges };
}

function genPinwheel() {
  const blades = randInt(5, 8);
  const cx = 50, cy = 52, rad = 85;
  const cells = [], edges = [];
  const twist = rndPct(6, 16) * (Math.random() < 0.5 ? 1 : -1);
  const shrink = rndPct(0.82, 0.93);
  for (let i = 0; i < blades; i++) {
    const a0 = (i / blades) * Math.PI * 2;
    const a1 = ((i + 1) / blades) * Math.PI * 2;
    const skew = (a1 - a0) * 0.35;
    const p1 = [cx + Math.cos(a0) * rad, cy + Math.sin(a0) * rad];
    const p2 = [cx + Math.cos(a1 - skew) * rad, cy + Math.sin(a1 - skew) * rad];
    const poly = [[cx, cy], p1, p2];
    const c = centroid(poly);
    const shrunk = poly.map(([x, y]) => [
      c[0] + (x - c[0]) * shrink,
      c[1] + (y - c[1]) * shrink
    ]);
    cells.push({ poly: shrunk, t: { tx: 0, ty: 0, rot: twist, scale: 1 } });
    edges.push(shrunk);
  }
  return { name: "pinwheel", cells, edges };
}

function genShatter() {
  const centers = Array.from({ length: randInt(2, 3) }, () => [rndPct(15, 85), rndPct(15, 85)]);
  const pts = [];
  const total = randInt(14, 22);
  for (let i = 0; i < total; i++) pts.push([rndPct(BOUNDS.x0, BOUNDS.x1), rndPct(BOUNDS.y0, BOUNDS.y1)]);

  const cells = [], edges = [];
  centers.forEach(center => {
    const near = pts
      .map(p => ({ p, d: Math.hypot(p[0] - center[0], p[1] - center[1]), a: Math.atan2(p[1] - center[1], p[0] - center[0]) }))
      .filter(o => o.d < 55)
      .sort((a, b) => a.a - b.a);
    for (let i = 0; i < near.length; i++) {
      const p1 = near[i].p, p2 = near[(i + 1) % near.length].p;
      const poly = [center, p1, p2];
      const rot = rndPct(-14, 14);
      const scale = rndPct(0.82, 1.05);
      const tx = rndPct(-2, 2), ty = rndPct(-2, 2);
      cells.push({ poly, t: { tx, ty, rot, scale } });
      edges.push(poly);
    }
  });
  return { name: "shatter", cells, edges };
}

function genBrick() {
  const rows = randInt(6, 10);
  const h = (BOUNDS.y1 - BOUNDS.y0) / rows;
  const cells = [], edges = [];
  for (let r = 0; r < rows; r++) {
    const cols = randInt(4, 6);
    const w = (BOUNDS.x1 - BOUNDS.x0) / cols;
    const offset = (r % 2) * (w / 2);
    for (let c = -1; c < cols + 1; c++) {
      const x0 = BOUNDS.x0 + c * w + offset;
      const x1 = x0 + w * 0.94;
      const y0 = BOUNDS.y0 + r * h;
      const y1 = y0 + h * 0.92;
      const poly = rectPoly(x0, y0, x1, y1);
      cells.push({ poly, t: null });
      edges.push(poly);
    }
  }
  return { name: "brick", edges, cells };
}

function genXCross() {
  const cx = 50, cy = 55;
  const corners = [[BOUNDS.x0, BOUNDS.y0], [BOUNDS.x1, BOUNDS.y0], [BOUNDS.x1, BOUNDS.y1], [BOUNDS.x0, BOUNDS.y1]];
  const cells = [], edges = [];
  for (let i = 0; i < 4; i++) {
    const p1 = corners[i];
    const p2 = corners[(i + 1) % 4];
    const mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
    const poly = [[cx, cy], p1, mid];
    const poly2 = [[cx, cy], mid, p2];
    [poly, poly2].forEach(p => {
      cells.push({ poly: p, t: null });
      edges.push(p);
    });
  }
  return { name: "xcross", cells, edges };
}

const GENERATORS = {
  grid: genGrid,
  puzzle: genPuzzle,
  split: genSplit,
  facet: genFacet,
  pinwheel: genPinwheel,
  shatter: genShatter,
  brick: genBrick,
  xcross: genXCross
};

function buildPatternGeometry(type) {
  return GENERATORS[type]();
}

function renderDesignToCanvas(canvas, design) {
  const ctx = canvas.getContext("2d");
  canvas.width = design.pxWidth;
  canvas.height = design.pxHeight;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (design.bgVisible) {
    ctx.fillStyle = design.bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.save();
  ctx.scale(canvas.width / 100, canvas.height / 100);

  ctx.save();
  ctx.clip(heartPath2D());

  design.geometry.cells.forEach(cell => {
    ctx.save();
    const p = new Path2D();
    cell.poly.forEach(([x, y], i) => (i === 0 ? p.moveTo(x, y) : p.lineTo(x, y)));
    p.closePath();
    ctx.clip(p);

    if (cell.t) {
      const c = centroid(cell.poly);
      ctx.translate(c[0] + cell.t.tx, c[1] + cell.t.ty);
      ctx.rotate((cell.t.rot * Math.PI) / 180);
      ctx.scale(cell.t.scale, cell.t.scale);
      ctx.translate(-c[0], -c[1]);
    }
    drawSceneCanvas(ctx, design.palette, design.scene);
    ctx.restore();
  });

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = design.palette.line;
  ctx.lineWidth = design.lineWidth;
  design.geometry.edges.forEach(poly => {
    ctx.beginPath();
    poly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.stroke();
  });

  ctx.restore();

  ctx.lineWidth = design.lineWidth * 1.3;
  ctx.strokeStyle = design.palette.line;
  ctx.stroke(heartPath2D());

  if (design.grain) {
    addGrainCanvas(ctx, design.grain);
  }

  ctx.restore();
}

function addGrainCanvas(ctx, intensity) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const imgData = ctx.getImageData(0, 0, W, H);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const n = (Math.random() - 0.5) * intensity;
    d[i] = Math.min(255, Math.max(0, d[i] + n));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + n));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + n));
  }
  ctx.putImageData(imgData, 0, 0);
  ctx.restore();
}

function clampInt(v, min, max, fallback) {
  const n = parseInt(v, 10);
  if (isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export default function HeartPattern() {
  const canvasRef = useRef(null);
  const latestRef = useRef(() => {});
  const lastPatternRef = useRef(null);
  const lastHuesRef = useRef({ sky: null, hill: null, bg: null });
  const designRef = useRef(null);

  const [randomSize, setRandomSize] = useState(true);
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(900);
  const [sizeMin, setSizeMin] = useState(400);
  const [sizeMax, setSizeMax] = useState(2200);
  const [format, setFormat] = useState('random');
  const [randomColors, setRandomColors] = useState(true);
  const [skyColor, setSkyColor] = useState('#6fb3f7');
  const [hillColor, setHillColor] = useState('#5fd37a');
  const [cloudColor, setCloudColor] = useState('#ffffff');
  const [lineColor, setLineColor] = useState('#12141c');
  const [randomBg, setRandomBg] = useState(true);
  const [bgColor, setBgColor] = useState('#14171f');
  const [autoGen, setAutoGen] = useState(false);
  const [autoInterval, setAutoInterval] = useState(2);
  const [autoDownload, setAutoDownload] = useState(false);
  const [patternLabel, setPatternLabel] = useState('—');
  const [dimText, setDimText] = useState('— × —');
  const [formatText, setFormatText] = useState('—');

  const freshHue = useCallback((key, min = 45) => {
    let h;
    do { h = Math.random() * 360; } while (lastHuesRef.current[key] !== null && Math.abs(h - lastHuesRef.current[key]) < min);
    lastHuesRef.current[key] = h;
    return h;
  }, []);

  const randomPalette = useCallback(() => {
    const skyHue = freshHue("sky", 30);
    const hillHue = freshHue("hill", 30);
    return {
      sky: hslHex(skyHue, rndPct(55, 85), rndPct(58, 78)),
      sky2: hslHex(skyHue, rndPct(45, 70), rndPct(85, 94)),
      hill: hslHex(hillHue, rndPct(45, 80), rndPct(38, 58)),
      cloud: Math.random() < 0.8 ? "#ffffff" : hslHex(skyHue, 20, 96),
      line: Math.random() < 0.7 ? "#12141c" : hslHex(Math.random() * 360, 30, 15)
    };
  }, [freshHue]);

  const pickPattern = useCallback(() => {
    let p;
    do { p = PATTERN_TYPES[Math.floor(Math.random() * PATTERN_TYPES.length)]; }
    while (p === lastPatternRef.current && PATTERN_TYPES.length > 1);
    lastPatternRef.current = p;
    return p;
  }, []);

  const readSize = useCallback(() => {
    if (randomSize) {
      const min = clampInt(sizeMin, 64, 6000, 400);
      const max = clampInt(sizeMax, 64, 6000, 2200);
      const lo = Math.min(min, max), hi = Math.max(min, max);
      return { w: randInt(lo, hi), h: randInt(lo, hi) };
    }
    return {
      w: clampInt(width, 64, 6000, 800),
      h: clampInt(height, 64, 6000, 900)
    };
  }, [randomSize, sizeMin, sizeMax, width, height]);

  const resolveFormat = useCallback(() => {
    if (format !== "random") return format;
    return pick(["png", "jpg", "svg"]);
  }, [format]);

  const generate = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h } = readSize();
    const fmt = resolveFormat();
    const patternType = pickPattern();
    const geometry = buildPatternGeometry(patternType);

    const palette = randomColors
      ? randomPalette()
      : {
          sky: skyColor,
          sky2: lighten(skyColor, 0.35),
          hill: hillColor,
          cloud: cloudColor,
          line: lineColor
        };

    const bgHue = freshHue("bg", 40);
    const bg = randomBg ? hslHex(bgHue, rndPct(15, 45), rndPct(12, 24)) : bgColor;

    const longSide = Math.max(w, h);
    const exportScale = fmt === "svg" ? 1 : Math.max(2.5, 3600 / longSide, 1);

    const design = {
      patternType,
      format: fmt,
      width: w,
      height: h,
      pxWidth: Math.round(w * exportScale),
      pxHeight: Math.round(h * exportScale),
      palette,
      lineWidth: rndPct(0.6, 1.8),
      scene: buildScene(),
      geometry,
      bgVisible: fmt !== "png",
      bgColor: bg,
      grain: fmt !== "svg" ? rndPct(4, 10) : 0
    };

    designRef.current = design;
    renderDesignToCanvas(canvas, design);
    setPatternLabel(PATTERN_LABEL[patternType]);
    setDimText(`${w} × ${h}px`);
    setFormatText(fmt.toUpperCase());

    if (autoDownload) {
      const ext = fmt === 'jpg' ? 'jpg' : fmt;
      downloadCanvas(canvas, `heart_${patternType}_${Date.now().toString(36)}.${ext}`, fmt);
    }
  }, [readSize, resolveFormat, pickPattern, randomColors, randomPalette, skyColor, hillColor, cloudColor, lineColor, randomBg, freshHue, bgColor, autoDownload]);

  latestRef.current = generate;

  useEffect(() => {
    latestRef.current();
  }, []);

  useEffect(() => {
    if (!autoGen) return;
    const id = setInterval(() => latestRef.current(), Math.max(0.5, parseFloat(autoInterval) || 2) * 1000);
    return () => clearInterval(id);
  }, [autoGen, autoInterval]);

  function shuffleColors() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!designRef.current) { generate(); return; }
    const design = designRef.current;
    design.palette = randomPalette();
    if (randomBg) {
      const bgHue = freshHue("bg", 40);
      design.bgColor = hslHex(bgHue, rndPct(15, 45), rndPct(12, 24));
    }
    renderDesignToCanvas(canvas, design);
  }

  function download() {
    const canvas = canvasRef.current;
    if (!canvas || !designRef.current) return;
    const fmt = designRef.current.format || resolveFormat();
    const ext = fmt === 'jpg' ? 'jpg' : fmt;
    downloadCanvas(canvas, `heart_${designRef.current.patternType}_${Date.now().toString(36)}.${ext}`, fmt);
  }

  return (
    <ToolPanel
      icon={Heart}
      title="Heart Pattern Studio"
      subtitle="Scene-filled heart silhouettes, 8 pattern geometries"
      accent="from-pink-500 to-rose-600"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%', height: 'auto', borderRadius: '0.75rem' }} className="block bg-gray-900" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => generate()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-400 to-emerald-600 text-white shadow-md hover:opacity-90 transition-opacity">
              <RefreshCw size={14} /> Generate
            </button>
            <button onClick={shuffleColors} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-pink-500 to-rose-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Shuffle size={14} /> Shuffle Colors
            </button>
            <button onClick={() => setAutoGen(a => !a)} className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ${autoGen ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
              {autoGen ? <Square size={13} /> : <Play size={13} />} Auto
            </button>
            <button onClick={download} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          <p className="text-[10px] text-gray-500 dark:text-gray-400">
            {patternLabel} · {dimText} · {formatText}
          </p>
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section icon={Timer} title="Auto Generate">
            <Toggle checked={autoGen} onChange={setAutoGen} label="Auto generate" />
            <NumberField label="Interval (s)" value={autoInterval} onChange={setAutoInterval} min={0.5} />
            <Toggle checked={autoDownload} onChange={setAutoDownload} label="Auto download each" />
          </Section>

          <Section icon={Ruler} title="Size">
            <Toggle checked={randomSize} onChange={setRandomSize} label="Random width/height" />
            <NumberField label="Width (px)" value={width} onChange={setWidth} min={64} max={6000} disabled={randomSize} />
            <NumberField label="Height (px)" value={height} onChange={setHeight} min={64} max={6000} disabled={randomSize} />
            <NumberField label="Min" value={sizeMin} onChange={setSizeMin} min={64} max={6000} disabled={!randomSize} />
            <NumberField label="Max" value={sizeMax} onChange={setSizeMax} min={64} max={6000} disabled={!randomSize} />
          </Section>

          <Section icon={ImageIcon} title="Format">
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Format</span>
              <select value={format} onChange={(e) => setFormat(e.target.value)} className={`${inputCls} w-28`}>
                <option value="random">Random</option>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="svg">SVG</option>
              </select>
            </label>
          </Section>

          <Section icon={Palette} title="Colors">
            <Toggle checked={randomColors} onChange={setRandomColors} label="Random colors" />
            <ColorField label="Sky" value={skyColor} onChange={setSkyColor} disabled={randomColors} />
            <ColorField label="Hill" value={hillColor} onChange={setHillColor} disabled={randomColors} />
            <ColorField label="Cloud" value={cloudColor} onChange={setCloudColor} disabled={randomColors} />
            <ColorField label="Line" value={lineColor} onChange={setLineColor} disabled={randomColors} />
            <Toggle checked={randomBg} onChange={setRandomBg} label="Random background" />
            <ColorField label="Background" value={bgColor} onChange={setBgColor} disabled={randomBg} />
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
