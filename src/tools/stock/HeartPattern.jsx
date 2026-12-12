/* eslint-disable */

import React, { useRef, useState, useCallback } from 'react';
import { Heart, Palette, Ruler, Image as ImageIcon, Timer } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField, RatioSizeFields } from './ToolPanel';
import { useStockGenerator, rand, randInt, pick, RATIO_SIZES, resolveRatioSize, DEFAULT_W, DEFAULT_H } from './utils';
import { VectorRecorder, VectorPath2D } from './vectorRecorder.js';

const HEART_PATH_D =
  "M50,100 L42.75,92.81 C17,67.36 0,50.58 0,29.98 " +
  "C0,13.18 12.11,0 27.5,0 C36.2,0 44.55,4.42 50,11.39 " +
  "C55.45,4.42 63.8,0 72.5,0 C87.89,0 100,13.18 100,29.98 " +
  "C100,50.58 83,67.36 57.25,92.81 Z";

const PATTERN_TYPES = [
  "grid", "puzzle", "split", "facet",
  "pinwheel", "shatter", "brick", "xcross"
];

const BOUNDS = { x0: -8, y0: -8, x1: 108, y1: 108 };

function rndPct(a, b) { return a + Math.random() * (b - a); }

function centroid(poly) {
  let x = 0, y = 0;
  poly.forEach(p => { x += p[0]; y += p[1]; });
  return [x / poly.length, y / poly.length];
}

function heartPath2D(canvas) {
  if (canvas && canvas.__vectorCanvas) return new VectorPath2D(HEART_PATH_D);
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
  // Wedges must tile the full circle. The old random walk let n=2 collapse
  // the two wedge triangles into one thin diagonal band (~90% of the heart
  // bare, audit gen-011), and let a wide angular gap leave a whole wedge
  // of the heart uncovered (audit gen-044/050 signature: bare tip/lobes).
  // So: n>=3, evenly spaced with only a small jitter. The fan polygon then
  // always contains a disc of radius 140*cos(maxGap/2) around the centre
  // (>= ~64 units; the heart reaches ~60 units from (50,55)), so every
  // wedge fan covers the whole heart.
  const n = randInt(3, 4);
  const cx = 50, cy = 55;
  const base = rand(0, Math.PI * 2);
  const jitter = n === 3 ? 0.05 : 0.25; // rad; keeps every gap <= ~126 deg
  const angles = [];
  for (let i = 0; i < n; i++) angles.push(base + (i * Math.PI * 2) / n + rndPct(-jitter, jitter));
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
  // Impact centres must span the heart. Uniformly-random centres can all
  // land in one region, so the shard fans cluster there while the lobes or
  // the tip stay bare background (audit gen-044/050: clusters near 2-3
  // random centres, extremities bare). Anchor one centre in each lobe and
  // one near the tip instead, and seed each fan with ring points so no
  // angular sector is left without a shard: a random point cloud can leave
  // a wide angular gap and the fan triangles miss a whole wedge.
  const centers = [
    [rndPct(18, 38), rndPct(8, 30)],   // left lobe
    [rndPct(62, 82), rndPct(8, 30)],   // right lobe
    [rndPct(35, 65), rndPct(62, 92)],  // lower body / tip
  ];
  const pts = [];
  const total = randInt(14, 22);
  for (let i = 0; i < total; i++) pts.push([rndPct(BOUNDS.x0, BOUNDS.x1), rndPct(BOUNDS.y0, BOUNDS.y1)]);
  // Guaranteed-coverage ring points around each centre (radius 50-54,
  // inside the 55 near-filter): the fan around a centre then has no
  // angular gap wider than ~51 deg, so its triangles cover a disc of
  // ~44 units around the centre, and the three anchored discs together
  // cover the whole heart.
  centers.forEach(([ccx, ccy]) => {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + rndPct(-0.05, 0.05);
      const r = rndPct(50, 54);
      pts.push([ccx + Math.cos(a) * r, ccy + Math.sin(a) * r]);
    }
  });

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
  // Uniform scale, centred: the old non-uniform (W/100, H/100) scale
  // stretched the heart wide on landscape ratios and tall on portrait.
  // Inset the heart: at scale min(W,H)/100 the path (0..100) filled the
  // short axis exactly, so the outline stroke (up to lineWidth*1.3 wide,
  // centred on the path) was half-clipped at the top and bottom edges in
  // every render (audit: 47/50 top-row ink, 45/50 bottom-row ink). A 0.92
  // inset leaves (100/0.92-100)/2 = 4.35 path units of margin on the short
  // axis — more than the widest stroke half-width (1.8*1.3/2 = 1.17) — so
  // the full outline stays inside the canvas at every ratio.
  const HEART_INSET = 0.92;
  const heartScale = (Math.min(canvas.width, canvas.height) / 100) * HEART_INSET;
  ctx.translate((canvas.width - 100 * heartScale) / 2, (canvas.height - 100 * heartScale) / 2);
  ctx.scale(heartScale, heartScale);

  ctx.save();
  ctx.clip(heartPath2D(canvas));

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
  ctx.stroke(heartPath2D(canvas));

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

export default function HeartPattern() {
  const lastPatternRef = useRef(null);
  const lastHuesRef = useRef({ sky: null, hill: null, bg: null });
  const lastDesignRef = useRef(null);

  const [ratio, setRatio] = useState('landscape');
  const [width, setWidth] = useState(DEFAULT_W);
  const [height, setHeight] = useState(DEFAULT_H);
  const [randomColors, setRandomColors] = useState(true);
  const [skyColor, setSkyColor] = useState('#6fb3f7');
  const [hillColor, setHillColor] = useState('#5fd37a');
  const [cloudColor, setCloudColor] = useState('#ffffff');
  const [lineColor, setLineColor] = useState('#12141c');
  const [randomBg, setRandomBg] = useState(true);
  const [bgColor, setBgColor] = useState('#14171f');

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

  const handleRatioChange = (v) => {
    setRatio(v);
    if (RATIO_SIZES[v]) { setWidth(String(RATIO_SIZES[v][0])); setHeight(String(RATIO_SIZES[v][1])); }
  };

  const g = useStockGenerator({
    fileBase: () => `heart_${lastPatternRef.current || 'pattern'}_${Date.now()}`,
    format: 'jpg',
    intervalMs: 2000,
    buildSvg: () => {
      if (!lastDesignRef.current) return null;
      const design = lastDesignRef.current;
      const rec = new VectorRecorder(design.pxWidth, design.pxHeight);
      renderDesignToCanvas(rec.canvas, design);
      return { svg: rec.toSVG(), eps: rec.toEPS(), ai: rec.toAI() };
    },
    draw: useCallback((canvas) => {
      if (!canvas) return;
      const fmt = g.format === 'random' ? pick(['png', 'jpg', 'svg']) : g.format;
      const [w, h] = resolveRatioSize(ratio, width, height);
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

      // Raster at exactly the declared size — the old 2.5x+ superscale made
      // the download bigger than the fields showed (and the grain pass ran
      // getImageData over up to 16MP for nothing).
      const design = {
        patternType,
        format: fmt,
        width: w,
        height: h,
        pxWidth: w,
        pxHeight: h,
        palette,
        lineWidth: rndPct(0.6, 1.8),
        scene: buildScene(),
        geometry,
        bgVisible: fmt !== "png",
        bgColor: bg,
        grain: fmt !== "svg" ? rndPct(4, 10) : 0
      };

      renderDesignToCanvas(canvas, design);
      lastDesignRef.current = design;
    }, [ratio, width, height, pickPattern, randomColors, randomPalette, skyColor, hillColor, cloudColor, lineColor, randomBg, freshHue, bgColor]),
  });

  return (
    <ToolPanel
      engine={g}
      icon={Heart}
      title="Heart Pattern Studio"
      subtitle="Scene-filled heart silhouettes, 8 pattern geometries"
      accent="from-pink-500 to-rose-600"
    >
      <Section icon={Timer} title="Auto Generate">
        <Toggle checked={g.auto} onChange={g.setAuto} label="Auto generate" />
        <NumberField label="Interval (s)" value={Math.round(g.interval / 1000)} onChange={(v) => g.setInterval((parseFloat(v) || 2) * 1000)} min={1} />
        <Toggle checked={g.autosave} onChange={g.setAutosave} label="Auto download each" />
      </Section>

      <Section icon={Ruler} title="Size">
        <RatioSizeFields ratio={ratio} onRatio={handleRatioChange} width={width} height={height} onWidth={setWidth} onHeight={setHeight} />
      </Section>

      <Section icon={ImageIcon} title="Format">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['jpg', 'png', 'svg', 'eps']} />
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
    </ToolPanel>
  );
}
