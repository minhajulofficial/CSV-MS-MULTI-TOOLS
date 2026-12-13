// Curated palettes for the Stock Builder v2 generators (Dec 2026).
// Chosen against the 2026 stock trend reports: "Blue Hour" calm blues,
// saturated sensory colour, earthy/analog tones, florals ("Petal Power")
// and playful "kidult" brights. Pure data + tiny colour helpers, no React,
// so the engines that use it stay testable outside the app.

export const PALETTES = {
  blueHour: { label: 'Blue Hour', dark: true, colors: ['#0B1B3F', '#1E3A8A', '#3B82F6', '#93C5FD', '#F9A8D4'] },
  sunset: { label: 'Sunset', dark: true, colors: ['#2D1B4E', '#7C3AED', '#F43F5E', '#FB923C', '#FDE68A'] },
  neonNight: { label: 'Neon Night', dark: true, colors: ['#060818', '#7C3AED', '#EC4899', '#06B6D4', '#A3E635'] },
  ocean: { label: 'Ocean', dark: true, colors: ['#03045E', '#0077B6', '#00B4D8', '#90E0EF', '#CAF0F8'] },
  forest: { label: 'Forest', dark: true, colors: ['#0F2A1D', '#1F5135', '#3A7D44', '#9DC08B', '#EDF1D6'] },
  peach: { label: 'Peach Fuzz', dark: false, colors: ['#FFE8DD', '#FFB4A2', '#E5989B', '#B5838D', '#6D6875'] },
  lavender: { label: 'Lavender', dark: false, colors: ['#F5EEFF', '#D8B4FE', '#A78BFA', '#818CF8', '#F9A8D4'] },
  mint: { label: 'Mint Fresh', dark: false, colors: ['#ECFDF5', '#A7F3D0', '#5EEAD4', '#38BDF8', '#FDE68A'] },
  holo: { label: 'Holographic', dark: false, colors: ['#EEF2FF', '#F0ABFC', '#A5F3FC', '#FDE68A', '#C4B5FD'] },
  earthy: { label: 'Earthy', dark: false, colors: ['#F5EBDD', '#D4A373', '#CCD5AE', '#A3B18A', '#BC6C25'] },
  petal: { label: 'Petal', dark: false, colors: ['#FFF1F2', '#FDA4AF', '#FB7185', '#F9A8D4', '#FCD34D'] },
  kidult: { label: 'Playful', dark: false, colors: ['#FFF8E7', '#FFD23F', '#EE4266', '#3BCEAC', '#540D6E'] },
  candy: { label: 'Candy', dark: false, colors: ['#FFFBEA', '#FFADAD', '#FFD6A5', '#CAFFBF', '#9BF6FF', '#BDB2FF'] },
  mono: { label: 'Monochrome', dark: false, colors: ['#F4F4F2', '#1C1C1C', '#555555', '#9A9A9A', '#D6D6D6'] },
};

export const PALETTE_IDS = Object.keys(PALETTES);
export const PALETTE_OPTIONS = ['random', ...PALETTE_IDS];

// Small seeded PRNG so every result has a reproducible seed.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + next() * (hi - lo),
    int: (lo, hi) => Math.floor(lo + next() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    shuffle: (arr) => {
      const b = arr.slice();
      for (let i = b.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [b[i], b[j]] = [b[j], b[i]];
      }
      return b;
    },
  };
}

// Crypto-random seed (fresh every call; see src/tools/uniqueGen.js for
// the never-repeat registry built on top of it).
export const newSeed = () => {
  try { const a = new Uint32Array(1); crypto.getRandomValues(a); return (a[0] % 0x7ffffffe) + 1; } catch { return Math.floor(Math.random() * 0x7fffffff) + 1; }
};

export function resolvePalette(id, rng) {
  const key = id && PALETTES[id] ? id : rng.pick(PALETTE_IDS);
  return { id: key, ...PALETTES[key] };
}

export function hexToRgbObj(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

export function mix(a, b, t) {
  const A = hexToRgbObj(a);
  const B = hexToRgbObj(b);
  return rgbToHex({ r: A.r + (B.r - A.r) * t, g: A.g + (B.g - A.g) * t, b: A.b + (B.b - A.b) * t });
}

export function luminance(hex) {
  const { r, g, b } = hexToRgbObj(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export const fx = (n) => {
  const v = Math.round(n * 10) / 10;
  return Object.is(v, -0) ? '0' : String(v);
};

// Smooth closed/open path through points (Catmull-Rom -> cubic Bezier).
export function smoothPath(pts, closed = false) {
  const n = pts.length;
  if (n < 2) return '';
  const P = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${fx(pts[0][0])} ${fx(pts[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${fx(c1x)} ${fx(c1y)} ${fx(c2x)} ${fx(c2y)} ${fx(p2[0])} ${fx(p2[1])}`;
  }
  return closed ? d + ' Z' : d;
}

// Paint an SVG string onto a canvas at w×h (async). Resolves true when the
// pixels are on the canvas, false if the canvas was resized meanwhile.
export function paintSvg(canvas, svg, w, h, after) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (canvas.width !== w || canvas.height !== h) return resolve(false);
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      if (after) after(ctx);
      resolve(true);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(false); };
    img.src = url;
  });
}

// Film grain: one small noise tile, laid over the canvas with 'overlay'.
// Cheap at 15MP (no per-pixel loop over the full image).
let grainTile = null;
export function applyGrain(ctx, w, h, amount) {
  if (!amount || amount <= 0) return;
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 256;
    const g = grainTile.getContext('2d');
    const id = g.createImageData(256, 256);
    for (let i = 0; i < id.data.length; i += 4) {
      const v = Math.random() * 255;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
      id.data[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
  }
  ctx.save();
  ctx.globalAlpha = Math.min(0.6, amount / 100);
  ctx.globalCompositeOperation = 'overlay';
  const scale = Math.max(1, Math.round(Math.min(w, h) / 2200));
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = ctx.createPattern(grainTile, 'repeat');
  ctx.fillRect(0, 0, w / scale + 1, h / scale + 1);
  ctx.restore();
}

// Crumpled-paper finish (raster). `paperSvg` holds only the paper shapes;
// they are painted off-screen, shaded with random fold lines (each fold
// darkens one side and lightens the other, clipped to the paper with
// source-atop), then laid over the main render. Vector exports stay clean.
export function crumpleOver(ctx, paperSvg, w, h, seed, strength = 1) {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  return paintSvg(off, paperSvg, w, h).then((ok) => {
    if (!ok) return false;
    const o = off.getContext('2d');
    const rng = makeRng(seed ^ 0x5bd1e995);
    // Turn the paper silhouette into a neutral-grey shading layer; it is
    // composited with hard-light, so grey leaves the art (lines, tape,
    // text) untouched and only the folds darken or lighten it.
    o.globalCompositeOperation = 'source-in';
    o.fillStyle = '#808080';
    o.fillRect(0, 0, w, h);
    o.globalCompositeOperation = 'source-atop';
    const M = Math.max(w, h);
    // Crumpled paper as a real surface, not random shards: a height field
    // made of fold lines (ridges / valleys across the sheet) plus gentle
    // bumps, triangulated on a coarse jittered grid; every facet is lit
    // from its actual slope (top-left light), so neighbouring facets
    // share light and read as folds. Drawn on its own layer, softened a
    // touch, then clipped to the paper silhouette.
    const cell = M / 20;
    const cols = Math.ceil(w / cell) + 3, rows = Math.ceil(h / cell) + 3;
    // Many short creases (each fades out along its length) — the way a
    // real crumpled sheet looks — instead of a few sheet-wide folds.
    const folds = [];
    const nF = Math.round(36 * (w * h) / (M * M) + 16);
    for (let i = 0; i < nF; i++) {
      const a = rng.range(0, Math.PI);
      folds.push({ x: rng.range(0, w), y: rng.range(0, h), nx: Math.cos(a), ny: Math.sin(a), tx: -Math.sin(a), ty: Math.cos(a), len: M * rng.range(0.08, 0.22), k: rng.range(0.25, 0.55) * (rng.chance(0.5) ? 1 : -1) });
    }
    const height = (x, y) => {
      let z = 0;
      for (const f of folds) {
        const dx = x - f.x, dy = y - f.y;
        const t = (dx * f.tx + dy * f.ty) / f.len;
        if (t > 2 || t < -2) continue;
        const d = Math.abs(dx * f.nx + dy * f.ny);
        z += f.k * Math.max(0, f.len * 0.35 - d) * Math.exp(-t * t);
      }
      return z;
    };
    const P = [];
    for (let j = 0; j < rows; j++) {
      P.push([]);
      for (let i = 0; i < cols; i++) {
        const x = (i - 1) * cell + rng.range(-0.3, 0.3) * cell, y = (j - 1) * cell + rng.range(-0.3, 0.3) * cell;
        P[j].push([x, y, height(x, y) + rng.range(-0.22, 0.22) * cell]);
      }
    }
    const L = [-0.55, -0.65, 0.52]; // light from top-left, above
    const shades = [];
    const facet = (a1, b1, c1) => {
      const ux = b1[0] - a1[0], uy = b1[1] - a1[1], uz = b1[2] - a1[2];
      const vx = c1[0] - a1[0], vy = c1[1] - a1[1], vz = c1[2] - a1[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const nl = Math.hypot(nx, ny, nz) || 1;
      shades.push([a1, b1, c1, (nx * L[0] + ny * L[1] + nz * L[2]) / nl]);
    };
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const p00 = P[j][i], p10 = P[j][i + 1], p01 = P[j + 1][i], p11 = P[j + 1][i + 1];
        if (rng.chance(0.5)) { facet(p00, p10, p11); facet(p00, p11, p01); } else { facet(p00, p10, p01); facet(p10, p11, p01); }
      }
    }
    const mean = shades.reduce((acc, t) => acc + t[3], 0) / (shades.length || 1);
    const sh = document.createElement('canvas');
    sh.width = w; sh.height = h;
    const sc = sh.getContext('2d');
    for (const [a1, b1, c1, v0] of shades) {
      const v = Math.max(-1, Math.min(1, (v0 - mean) * 2.2));
      const al = Math.abs(v) * 0.15 * strength;
      sc.fillStyle = v > 0 ? `rgba(255,255,255,${al.toFixed(3)})` : `rgba(0,0,0,${al.toFixed(3)})`;
      // Slight overdraw (stroke in the same colour) hides hairline seams.
      sc.strokeStyle = sc.fillStyle;
      sc.lineWidth = 1;
      sc.beginPath(); sc.moveTo(a1[0], a1[1]); sc.lineTo(b1[0], b1[1]); sc.lineTo(c1[0], c1[1]); sc.closePath(); sc.fill(); sc.stroke();
    }
    o.save();
    o.filter = `blur(${Math.max(0.6, M / 2400).toFixed(2)}px)`;
    o.drawImage(sh, 0, 0);
    o.restore();
    // Fine paper fibre noise.
    o.globalCompositeOperation = 'source-atop';
    applyGrainAtop(o, w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'hard-light';
    ctx.drawImage(off, 0, 0);
    ctx.restore();
    return true;
  });
}

function applyGrainAtop(o, w, h) {
  const t = document.createElement('canvas');
  t.width = t.height = 128;
  const g = t.getContext('2d');
  const id = g.createImageData(128, 128);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = 110 + Math.random() * 40;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
    id.data[i + 3] = 8; // faint paper fibre, not visible noise
  }
  g.putImageData(id, 0, 0);
  o.fillStyle = o.createPattern(t, 'repeat');
  o.fillRect(0, 0, w, h);
}
