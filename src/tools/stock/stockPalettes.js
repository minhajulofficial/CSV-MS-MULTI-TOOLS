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

export const newSeed = () => Math.floor(Math.random() * 0x7fffffff) + 1;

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
