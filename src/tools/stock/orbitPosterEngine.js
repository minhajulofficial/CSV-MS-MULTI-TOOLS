// Orbit Poster Studio — pure scene engine (DOM-free).
//
// Original reimplementation for CSV Tree's Stock Builder, adapted from the
// behavioural analysis of the user's Orbit Poster Studio artifact
// (~/workspace/csvtree-all-tools-fix/orbit-poster-studio/ARTIFACT-ANALYSIS.md):
// the seeded RNG (mulberry32 + FNV-1a sub-streams), the composition maths,
// the palette data and the EPS/JPG export rules were re-derived from that
// analysis and rewritten here in the site's own code. No artifact source
// was copied verbatim, no font files are embedded, and there are no
// credentials or endpoints anywhere in this file.
//
// Architecture (same as the artifact's stated principle): ONE design model
// drives three outputs — the live canvas preview, the 5000 px JPG and the
// EPS. Everything is drawn from opaque vector primitives ({d, fill} /
// {d, stroke, lw, ...} with commands M/L/C/Z), rendered three ways
// (canvas Path2D, EPS PostScript, JPG via the canvas renderer).
//
// Fonts: the site loads the 8 display families as webfonts (Google Fonts
// link in public/index.html) and measures/draws text with the canvas 2D
// API. EPS text-to-outlines uses a small built-in TrueType parser below
// (parseTTF) over TTF files fetched at export time from the google/fonts
// repository — see FONT_TTF_URL. Variable fonts outline at their default
// instance (see the caveat in REPORT-ORBIT-POSTER-STUDIO.md).

export const S = 5000;
export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

export function hexToRgb(h) {
  h = String(h || '#000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

export function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  t = clamp(t, 0, 1);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}

export function lum(h) {
  return hexToRgb(h)
    .map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
}

export function contrastRatio(a, b) {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h =
      mx === r
        ? (g - b) / d + (g < b ? 6 : 0)
        : mx === g
          ? (b - r) / d + 2
          : (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}

export function hslToHex(h, s, l) {
  h = ((h % 1) + 1) % 1;
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

export function multiplySelf(hex) {
  const c = hexToRgb(hex);
  return rgbToHex((c[0] * c[0]) / 255, (c[1] * c[1]) / 255, (c[2] * c[2]) / 255);
}

export function deepen(hex, t) {
  const [h, s, l] = rgbToHsl(...hexToRgb(hex));
  return hslToHex(h, clamp(s + 0.25 * t, 0, 1), clamp(l - 0.18 * t, 0, 1));
}

export function textColorsFor(bg) {
  const dark = lum(bg) < 0.4;
  return dark
    ? { title: '#ffffff', subtitle: '#ffffff', body: '#e6e6ee', number: '#ffffff', side: '#d9d9e6' }
    : { title: '#0d0d10', subtitle: '#0d0d10', body: '#1a1a1f', number: '#0d0d10', side: '#2a2a33' };
}

// ---------------------------------------------------------------------------
// Seeded RNG — mulberry32 + FNV-1a keyed sub-streams (seeded, reproducible)
// ---------------------------------------------------------------------------

export function rngFrom(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    f,
    range: (lo, hi) => lo + (hi - lo) * f(),
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * f()),
    pick: (arr) => arr[Math.floor(f() * arr.length)],
    chance: (p) => f() < p,
    sign: () => (f() < 0.5 ? -1 : 1),
    weighted(items, w) {
      const tot = w.reduce((s, v) => s + v, 0);
      let x = f() * tot;
      for (let i = 0; i < items.length; i++) {
        x -= w[i];
        if (x <= 0) return items[i];
      }
      return items[items.length - 1];
    },
    shuffle(arr) {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(f() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

export function hash32(seed, key) {
  let h = (2166136261 ^ seed) >>> 0;
  key = String(key);
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const subRng = (seed, key) => rngFrom(hash32(seed, key));

// ---------------------------------------------------------------------------
// Fonts — 8 families. `w` maps weight -> embedded-style file id (kept so
// generate()/textLayout() resolve exactly like the artifact). The site
// loads these families as Google Fonts webfonts for preview/JPG; EPS
// outlines fetch the matching TTF at export time (FONT_TTF_URL).
// ---------------------------------------------------------------------------

export const FAMILIES = {
  montserrat: {
    label: 'Montserrat',
    w: { 300: 'Montserrat-Light', 400: 'Montserrat-Regular', 500: 'Montserrat-Medium', 600: 'Montserrat-SemiBold', 700: 'Montserrat-Bold', 800: 'Montserrat-ExtraBold', 900: 'Montserrat-Black' },
  },
  poppins: {
    label: 'Poppins',
    w: { 300: 'Poppins-Light', 400: 'Poppins-Regular', 600: 'Poppins-SemiBold', 700: 'Poppins-Bold', 800: 'Poppins-ExtraBold' },
  },
  inter: {
    label: 'Inter',
    w: { 400: 'Inter-Regular', 600: 'Inter-SemiBold', 800: 'Inter-ExtraBold' },
  },
  spacegrotesk: {
    label: 'Space Grotesk',
    w: { 300: 'SpaceGrotesk-Light', 500: 'SpaceGrotesk-Medium', 700: 'SpaceGrotesk-Bold' },
  },
  sora: { label: 'Sora', w: { 300: 'sora-300', 600: 'sora-600' } },
  syne: { label: 'Syne', w: { 800: 'syne-800' } },
  unbounded: { label: 'Unbounded', w: { 400: 'unbounded-400', 800: 'unbounded-800' } },
  archivo: { label: 'Archivo Black', w: { 400: 'archivo-900' } },
};

export const WEIGHT_NAMES = {
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'SemiBold',
  700: 'Bold',
  800: 'ExtraBold',
  900: 'Black',
};

export function fontWeights(fam) {
  return Object.keys((FAMILIES[fam] || FAMILIES.montserrat).w).map(Number);
}

export function nearestWeight(fam, wt) {
  const ws = fontWeights(fam);
  return ws.reduce((a, b) => (Math.abs(b - wt) < Math.abs(a - wt) ? b : a), ws[0]);
}

export function fontFile(fam, wt) {
  const F = FAMILIES[fam] || FAMILIES.montserrat;
  return F.w[nearestWeight(fam, wt)];
}

// PostScript names used by the live-text EPS path (%%DocumentNeededResources).
export const FONT_PS = {
  'Montserrat-Light': 'Montserrat-Light',
  'Montserrat-Regular': 'Montserrat-Regular',
  'Montserrat-Medium': 'Montserrat-Medium',
  'Montserrat-SemiBold': 'Montserrat-SemiBold',
  'Montserrat-Bold': 'Montserrat-Bold',
  'Montserrat-ExtraBold': 'Montserrat-ExtraBold',
  'Montserrat-Black': 'Montserrat-Black',
  'Poppins-Light': 'Poppins-Light',
  'Poppins-Regular': 'Poppins-Regular',
  'Poppins-SemiBold': 'Poppins-SemiBold',
  'Poppins-Bold': 'Poppins-Bold',
  'Poppins-ExtraBold': 'Poppins-ExtraBold',
  'Inter-Regular': 'Inter-Regular',
  'Inter-SemiBold': 'Inter-SemiBold',
  'Inter-ExtraBold': 'Inter-ExtraBold',
  'SpaceGrotesk-Light': 'SpaceGrotesk-Light',
  'SpaceGrotesk-Medium': 'SpaceGrotesk-Medium',
  'SpaceGrotesk-Bold': 'SpaceGrotesk-Bold',
  'sora-300': 'Sora-Light',
  'sora-600': 'Sora-SemiBold',
  'syne-800': 'Syne-ExtraBold',
  'unbounded-400': 'Unbounded-Regular',
  'unbounded-800': 'Unbounded-ExtraBold',
  'archivo-900': 'ArchivoBlack-Regular',
};

// TTF sources for EPS text-to-outlines, fetched at export time from public
// OFL-licensed repositories. Static per-weight files where they exist
// (Montserrat via the JulietaUla/Montserrat repo, Poppins + Archivo Black
// via google/fonts); variable fonts elsewhere — those outline at their
// default instance (see report caveat).
const GF = 'https://raw.githubusercontent.com/google/fonts/main/ofl/';
const MON = 'https://raw.githubusercontent.com/JulietaUla/Montserrat/master/fonts/ttf/';
export const FONT_TTF_URL = {
  'Montserrat-Light': `${MON}Montserrat-Light.ttf`,
  'Montserrat-Regular': `${MON}Montserrat-Regular.ttf`,
  'Montserrat-Medium': `${MON}Montserrat-Medium.ttf`,
  'Montserrat-SemiBold': `${MON}Montserrat-SemiBold.ttf`,
  'Montserrat-Bold': `${MON}Montserrat-Bold.ttf`,
  'Montserrat-ExtraBold': `${MON}Montserrat-ExtraBold.ttf`,
  'Montserrat-Black': `${MON}Montserrat-Black.ttf`,
  'Poppins-Light': `${GF}poppins/Poppins-Light.ttf`,
  'Poppins-Regular': `${GF}poppins/Poppins-Regular.ttf`,
  'Poppins-SemiBold': `${GF}poppins/Poppins-SemiBold.ttf`,
  'Poppins-Bold': `${GF}poppins/Poppins-Bold.ttf`,
  'Poppins-ExtraBold': `${GF}poppins/Poppins-ExtraBold.ttf`,
  'Inter-Regular': `${GF}inter/Inter%5Bopsz%2Cwght%5D.ttf`,
  'Inter-SemiBold': `${GF}inter/Inter%5Bopsz%2Cwght%5D.ttf`,
  'Inter-ExtraBold': `${GF}inter/Inter%5Bopsz%2Cwght%5D.ttf`,
  'SpaceGrotesk-Light': `${GF}spacegrotesk/SpaceGrotesk%5Bwght%5D.ttf`,
  'SpaceGrotesk-Medium': `${GF}spacegrotesk/SpaceGrotesk%5Bwght%5D.ttf`,
  'SpaceGrotesk-Bold': `${GF}spacegrotesk/SpaceGrotesk%5Bwght%5D.ttf`,
  'sora-300': `${GF}sora/Sora%5Bwght%5D.ttf`,
  'sora-600': `${GF}sora/Sora%5Bwght%5D.ttf`,
  'syne-800': `${GF}syne/Syne%5Bwght%5D.ttf`,
  'unbounded-400': `${GF}unbounded/Unbounded%5Bwght%5D.ttf`,
  'unbounded-800': `${GF}unbounded/Unbounded%5Bwght%5D.ttf`,
  'archivo-900': `${GF}archivoblack/ArchivoBlack-Regular.ttf`,
};

// ---------------------------------------------------------------------------
// Palettes — 22 named palettes. `tone` is the system-suitability tag.
// ---------------------------------------------------------------------------

export const PALETTES = {
  ultraviolet: { name: 'Ultraviolet Glow', tone: 'dark', bg: '#050208', c: ['#b43cff', '#e978ff', '#7420d8', '#ffa6f7', '#4a0f9c'] },
  electric: { name: 'Electric Blue', tone: 'dark', bg: '#01040b', c: ['#1f7dff', '#3fb2ff', '#0b48d6', '#93d4ff', '#122f9a'] },
  solar: { name: 'Solar Orange', tone: 'dark', bg: '#060302', c: ['#ff7a12', '#ffa245', '#e65400', '#ffd08f', '#a83c00'] },
  crimson: { name: 'Crimson Pulse', tone: 'dark', bg: '#070105', c: ['#ff1d5c', '#ff5590', '#d10c46', '#ff9cbc', '#8e0833'] },
  iris: { name: 'Iris Mist', tone: 'light', bg: '#ffffff', c: ['#2c36d6', '#38b6f7', '#e46ad8', '#8b5cff', '#7fd8ff'] },
  lagoon: { name: 'Lagoon Haze', tone: 'light', bg: '#fbfcff', c: ['#2b7cff', '#25d4e6', '#a65bff', '#ff7ac8', '#c9f2ff'] },
  prism: { name: 'Prism Gradient', tone: 'field', bg: '#f1f3ff', c: ['#ff7a18', '#2fd3ff', '#7a2cff', '#ff3d9b', '#ffd23f'] },
  aurora: { name: 'Aurora Candy', tone: 'field', bg: '#f6f2ff', c: ['#5b2bff', '#ff4fb5', '#22d9ff', '#ffe066', '#ff8a3d'] },
  sunset: { name: 'Sunset Blur', tone: 'field', bg: '#d9284d', c: ['#ff2a52', '#ffb51f', '#ff6a00', '#c2187f', '#1f8cff'] },
  ember: { name: 'Ember Field', tone: 'field', bg: '#c41d48', c: ['#ffd23d', '#ff6a1a', '#e01563', '#ff9a5c', '#7a1fb8'] },
  spectrum: { name: 'Spectrum Loop', tone: 'dark', bg: '#000000', c: ['#ff2fa8', '#ff8a00', '#ffe600', '#2dff8a', '#00b4ff', '#7b3cff'] },
  violetLine: { name: 'Violet Stripes', tone: 'light', bg: '#ffffff', c: ['#3a5bff', '#a43cff', '#ff3cd9', '#5ec8ff', '#ffffff'] },
  limeLine: { name: 'Lime Stripes', tone: 'light', bg: '#ffffff', c: ['#d9ff1a', '#5cff2e', '#1fcf3f', '#fff35c', '#ffffff'] },
  redLine: { name: 'Signal Stripes', tone: 'light', bg: '#ffffff', c: ['#ff1f1f', '#ff3ca8', '#7a2cff', '#3a6bff', '#ffffff'] },
  aquaPeach: { name: 'Aqua Peach', tone: 'light', bg: '#ffffff', c: ['#00e1ff', '#2fb0ff', '#ff9d3c', '#ffcfa3', '#ffffff'] },
  neonAmber: { name: 'Neon Amber', tone: 'dark', bg: '#000000', c: ['#ff8a1f', '#ffb15c', '#ff5d00', '#ffd9a8', '#9a3a00'] },
  neonPink: { name: 'Neon Magenta', tone: 'dark', bg: '#000000', c: ['#ff2d9a', '#ff6fc0', '#e0007a', '#ffb3dc', '#8a0050'] },
  neonCyan: { name: 'Neon Cyan', tone: 'dark', bg: '#000000', c: ['#1aa8ff', '#5cc8ff', '#006fe0', '#b0e4ff', '#003f8a'] },
  neonMint: { name: 'Neon Mint', tone: 'dark', bg: '#000000', c: ['#1fe68a', '#62ffb3', '#00b865', '#b4ffd9', '#006b3a'] },
  midnightGold: { name: 'Midnight Gold', tone: 'dark', bg: '#070a1c', c: ['#f2b84b', '#ffd98a', '#c27a1a', '#fff1cc', '#3a4a9e'] },
  monoInk: { name: 'Mono Ink', tone: 'light', bg: '#f3f2ee', c: ['#141414', '#5a5a5a', '#9a9a9a', '#2c2c2c', '#d0d0d0'] },
  deepTeal: { name: 'Deep Teal', tone: 'dark', bg: '#02090c', c: ['#19d3c5', '#5cf0e2', '#0a8f9e', '#c2fff8', '#0b4f6b'] },
};

export const PALETTE_IDS = Object.keys(PALETTES);

// ---------------------------------------------------------------------------
// References, roles, defaults
// ---------------------------------------------------------------------------

export const REFERENCES = [
  { id: 'ref1', label: 'Ref 1 · Overlapping glow circles', system: 'orbitRings' },
  { id: 'ref2', label: 'Ref 2 · Soft orb on white', system: 'softBlob' },
  { id: 'ref3', label: 'Ref 3 · Gradient field + glass sphere', system: 'prismField' },
  { id: 'ref4', label: 'Ref 4 · Rainbow loop ribbon', system: 'rainbowLoop' },
  { id: 'ref5', label: 'Ref 5 · Gradient stripes', system: 'stripes' },
  { id: 'ref6', label: 'Ref 6 · Neon tube shapes', system: 'neonTubes' },
  { id: 'ref7', label: 'Ref 7 · Warm blur + glass ring', system: 'sunsetOrb' },
];

export const ROLES = ['subtitle', 'title', 'body', 'number', 'side'];
export const ROLE_LABEL = {
  subtitle: 'Subtitle',
  title: 'Title',
  body: 'Supporting text',
  number: 'Number',
  side: 'Side label',
};
export const DEFAULT_TEXT = {
  subtitle: 'ABSTRACT',
  title: 'POSTER',
  body: 'TEMPLATE',
  number: '01',
  side: 'CREATIVE',
};
export const DEFAULT_PRM = {
  count: 5,
  density: 5,
  lw: 5,
  spacing: 5,
  shape: 5,
  circle: 5,
  orbits: 3,
  arrange: 'auto',
};
export const ARRANGEMENTS = {
  auto: 'Auto (system decides)',
  cluster: 'Cluster',
  sweep: 'Sweeping arc',
  diagonal: 'Diagonal',
  radial: 'Radial / centred',
  scatter: 'Scatter',
};
export const GEO_TYPES = [
  'glow', 'halo', 'orb', 'orbit', 'ring', 'glass', 'loop', 'tube',
  'lines', 'dots', 'stars', 'marks', 'disc', 'rect', 'stripes', 'cells',
];
export const TYPE_LABEL = {
  glow: 'Glow', halo: 'Glow circle', orb: 'Planet', orbit: 'Orbit', ring: 'Ring',
  glass: 'Glass sphere', loop: 'Loop ribbon', tube: 'Neon tube', lines: 'Line pattern',
  dots: 'Dot grid', stars: 'Star field', marks: 'Square marks', disc: 'Circle',
  rect: 'Rectangle', stripes: 'Stripe pattern', cells: 'Cell grid', text: 'Text',
};

// ---------------------------------------------------------------------------
// Path helpers — commands are ['M',x,y] / ['L',x,y] / ['C',x1,y1,x2,y2,x,y] / ['Z']
// ---------------------------------------------------------------------------

export const KAPPA = 0.5522847498;

export function ellipse(cx, cy, rx, ry, rot = 0) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const T = (x, y) => [cx + x * c - y * s, cy + x * s + y * c];
  const p = [
    [rx, 0], [rx, ry * KAPPA], [rx * KAPPA, ry], [0, ry],
    [-rx * KAPPA, ry], [-rx, ry * KAPPA], [-rx, 0], [-rx, -ry * KAPPA],
    [-rx * KAPPA, -ry], [0, -ry], [rx * KAPPA, -ry], [rx, -ry * KAPPA], [rx, 0],
  ].map((q) => T(q[0], q[1]));
  const o = [['M', ...p[0]]];
  for (let i = 0; i < 4; i++) o.push(['C', ...p[1 + i * 3], ...p[2 + i * 3], ...p[3 + i * 3]]);
  o.push(['Z']);
  return o;
}

export const circle = (cx, cy, r) => ellipse(cx, cy, r, r, 0);

export function arc(cx, cy, rx, ry, rot, a0, a1, cont) {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2)));
  const d = (a1 - a0) / n;
  const k = (4 / 3) * Math.tan(d / 4);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const T = (x, y) => [cx + x * rx * c - y * ry * s, cy + x * rx * s + y * ry * c];
  const o = [];
  for (let i = 0; i < n; i++) {
    const t0 = a0 + i * d;
    const t1 = t0 + d;
    const p0 = [Math.cos(t0), Math.sin(t0)];
    const p3 = [Math.cos(t1), Math.sin(t1)];
    if (i === 0) o.push([cont ? 'L' : 'M', ...T(p0[0], p0[1])]);
    o.push([
      'C',
      ...T(p0[0] - k * p0[1], p0[1] + k * p0[0]),
      ...T(p3[0] + k * p3[1], p3[1] - k * p3[0]),
      ...T(p3[0], p3[1]),
    ]);
  }
  return o;
}

export const poly = (pts, close) => {
  const o = pts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]);
  if (close) o.push(['Z']);
  return o;
};

export const rectPath = (x, y, w, h) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true);

export function capsulePath(x0, y0, x1, y1, r) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const o = arc(x1, y1, r, r, 0, a - Math.PI / 2, a + Math.PI / 2);
  o.push(...arc(x0, y0, r, r, 0, a + Math.PI / 2, a + Math.PI * 1.5, true));
  o.push(['Z']);
  return o;
}

export function boundsOf(cmds, pad, b) {
  for (const c of cmds) {
    for (let i = 1; i < c.length; i += 2) {
      const x = c[i];
      const y = c[i + 1];
      if (x - pad < b[0]) b[0] = x - pad;
      if (y - pad < b[1]) b[1] = y - pad;
      if (x + pad > b[2]) b[2] = x + pad;
      if (y + pad > b[3]) b[3] = y + pad;
    }
  }
  return b;
}

// ---------------------------------------------------------------------------
// Element transforms — [a, b, c, d, e, f] as in CanvasRenderingContext2D
// ---------------------------------------------------------------------------

export function elMatrix(el) {
  const c = Math.cos(el.r * RAD) * el.s;
  const s = Math.sin(el.r * RAD) * el.s;
  return [c, s, -s, c, el.x, el.y];
}

export const applyM = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export function invM(m) {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-9;
  return [
    m[3] / det, -m[1] / det, -m[2] / det, m[0] / det,
    (m[2] * m[5] - m[3] * m[4]) / det,
    (m[1] * m[4] - m[0] * m[5]) / det,
  ];
}

// ---------------------------------------------------------------------------
// Gradient field — soft glows / glass haze composited into opaque tiles,
// so the JPG and EPS match exactly with no transparency.
// ---------------------------------------------------------------------------

const FIELD_TYPES = new Set(['glow', 'glass']);

export function prepField(d) {
  const items = [];
  for (const el of d.elements) {
    if (el.hidden || !FIELD_TYPES.has(el.type)) continue;
    const m = elMatrix(el);
    const inv = invM(m);
    if (el.type === 'glow') {
      items.push({
        t: 0, inv, rx: el.p.rx, ry: el.p.ry, core: el.p.core,
        a: el.p.strength, rgb: hexToRgb(el.p.cols[0]), screen: d.blend === 'screen',
      });
    } else if (el.p.haze > 0) {
      items.push({ t: 1, inv, r: el.p.r, a: el.p.haze, rgb: hexToRgb(el.p.tint || '#ffffff') });
    }
  }
  return { bg: hexToRgb(d.bg), items };
}

export function fieldRGB(F, x, y) {
  let r = F.bg[0];
  let g = F.bg[1];
  let b = F.bg[2];
  for (const it of F.items) {
    const m = it.inv;
    const u = m[0] * x + m[2] * y + m[4];
    const v = m[1] * x + m[3] * y + m[5];
    let a;
    if (it.t === 0) {
      const q = Math.sqrt((u / it.rx) * (u / it.rx) + (v / it.ry) * (v / it.ry));
      if (q > 2.3) continue;
      const g0 = q <= it.core ? 0 : (q - it.core) / (1 - it.core);
      a = it.a * Math.exp(-g0 * g0 * 2.4);
      if (it.screen) {
        r = 255 - (255 - r) * (1 - (it.rgb[0] / 255) * a);
        g = 255 - (255 - g) * (1 - (it.rgb[1] / 255) * a);
        b = 255 - (255 - b) * (1 - (it.rgb[2] / 255) * a);
        continue;
      }
    } else {
      const dist = Math.sqrt(u * u + v * v);
      const e = it.r - dist;
      if (e < -it.r * 0.05) continue;
      const inside = smooth(e / (it.r * 0.05) + 0.5);
      a = it.a * inside * (0.45 + 0.55 * Math.exp(-Math.pow(e / (it.r * 0.16), 2)));
    }
    r += (it.rgb[0] - r) * a;
    g += (it.rgb[1] - g) * a;
    b += (it.rgb[2] - b) * a;
  }
  return [r, g, b];
}

export const fieldHex = (F, x, y) => {
  const c = fieldRGB(F, x, y);
  return rgbToHex(c[0], c[1], c[2]);
};

export function fieldKey(d) {
  return JSON.stringify([
    d.bg,
    d.blend,
    d.elements
      .filter((e) => !e.hidden && FIELD_TYPES.has(e.type))
      .map((e) => [e.x, e.y, e.s, e.r, e.p]),
  ]);
}

export function stripesCoverAll(d) {
  return d.elements.some(
    (e) =>
      e.type === 'stripes' &&
      !e.hidden &&
      e.r % 360 === 0 &&
      e.x - (e.p.w * e.s) / 2 <= 0 &&
      e.x + (e.p.w * e.s) / 2 >= d.W &&
      e.y - (e.p.h * e.s) / 2 <= 0 &&
      e.y + (e.p.h * e.s) / 2 >= d.H,
  );
}

const fieldCache = new Map();

// Returns {G, cells: Uint8ClampedArray RGBA per cell, runs: [[x,y,w,h,hex]]}
// or null when the background is a flat colour.
export function renderField(d, G) {
  G = G || d.fieldRes || 250;
  const F = prepField(d);
  if (!F.items.length || stripesCoverAll(d)) return null;
  const key = `${G}|${fieldKey(d)}`;
  const hit = fieldCache.get(key);
  if (hit) return hit;
  const W = d.W;
  const H = d.H;
  const cells = new Uint8ClampedArray(G * G * 4);
  const runs = [];
  const xs = [];
  for (let i = 0; i <= G; i++) xs.push(Math.round((i * W) / G));
  const ys = [];
  for (let i = 0; i <= G; i++) ys.push(Math.round((i * H) / G));
  for (let j = 0; j < G; j++) {
    let runStart = 0;
    let runHex = null;
    for (let i = 0; i < G; i++) {
      const c = fieldRGB(F, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
      const o = (j * G + i) * 4;
      cells[o] = c[0];
      cells[o + 1] = c[1];
      cells[o + 2] = c[2];
      cells[o + 3] = 255;
      const hx = rgbToHex(cells[o], cells[o + 1], cells[o + 2]);
      if (hx !== runHex) {
        if (runHex !== null) runs.push([xs[runStart], ys[j], xs[i] - xs[runStart], ys[j + 1] - ys[j], runHex]);
        runStart = i;
        runHex = hx;
      }
    }
    runs.push([xs[runStart], ys[j], W - xs[runStart], ys[j + 1] - ys[j], runHex]);
  }
  const v = { G, cells, runs, key };
  if (fieldCache.size > 12) fieldCache.clear();
  fieldCache.set(key, v);
  return v;
}

export function clearCaches() {
  fieldCache.clear();
  primCache.clear();
}

// ---------------------------------------------------------------------------
// Text layout — advance-width layout, no kerning (so live EPS text placed
// with `ashow` lands exactly where the preview draws it).
//
// `measure` is supplied by the caller because this module is DOM-free:
//   measure.advance(file, ch, size) -> advance width in design px
//   measure.capHeight(file, size)   -> cap height in design px
//   measure.hasGlyph(file, ch)      -> boolean (missing-glyph check)
// In the browser the component provides a canvas-2D implementation over
// the Google Fonts webfonts; tests provide a fixed-metric stub.
// ---------------------------------------------------------------------------

export function lineWidthOf(measure, file, str, size, trackPx) {
  let w = 0;
  const chars = [...str];
  for (let i = 0; i < chars.length; i++) {
    w += measure.advance(file, chars[i], size);
    if (i < chars.length - 1) w += trackPx;
  }
  return w;
}

export function wrapWords(measure, file, para, size, trackPx, maxW) {
  if (!maxW || lineWidthOf(measure, file, para, size, trackPx) <= maxW) return [para];
  const out = [];
  let cur = null;
  for (const w of para.split(' ')) {
    const t = cur === null ? w : `${cur} ${w}`;
    if (cur === null || lineWidthOf(measure, file, t, size, trackPx) <= maxW) cur = t;
    else {
      out.push(cur);
      cur = w;
    }
  }
  out.push(cur === null ? '' : cur);
  return out;
}

// Returns {file, ps, size, trackPx, live, lines, box, ink, missing}.
// `live` = per-line {str, x, y} in element-local coordinates (y = baseline
// from the top of the typographic box); `box` is the typographic box;
// `ink` is the true ink box (descenders estimated at 0.25 * size).
export function textLayout(el, d, measure) {
  const role = el.p.role;
  const T = d.type[role];
  const file = fontFile(T.font, T.weight);
  const txt = d.text[role] || '';
  const size = el.p.size;
  const trackPx = (T.track * size) / 1000;
  const lead = T.lead;
  const capH = measure.capHeight(file, size);
  let rows = [];
  for (const para of txt.split('\n')) {
    if (el.p.split > 0 && para.length > el.p.split) {
      const chars = [...para];
      for (let i = 0; i < chars.length; i += el.p.split) {
        const chunk = chars.slice(i, i + el.p.split).join('');
        rows.push(chunk.trim() || chunk);
      }
    } else rows.push(...wrapWords(measure, file, para, size, trackPx, el.p.maxW));
  }
  const lines = rows.map((s) => ({ str: s, w: lineWidthOf(measure, file, s, size, trackPx) }));
  const bw = Math.max(1, ...lines.map((l) => l.w));
  const step = size * lead;
  const ax = el.p.align === 'center' ? bw / 2 : el.p.align === 'right' ? bw : 0;
  const live = lines.map((ln, i) => ({
    str: ln.str,
    x: (el.p.align === 'center' ? (bw - ln.w) / 2 : el.p.align === 'right' ? bw - ln.w : 0) - ax,
    y: capH + i * step,
  }));
  const box = [-ax, 0, bw - ax, capH + (lines.length - 1) * step];
  const desc = size * 0.25;
  const ink = lines.length && txt.length
    ? [-ax, 0, bw - ax, capH + (lines.length - 1) * step + desc]
    : box.slice();
  const missing = [];
  const seen = new Set();
  for (const ch of txt) {
    if (/\s/.test(ch) || seen.has(ch)) continue;
    seen.add(ch);
    if (!measure.hasGlyph(file, ch)) missing.push(ch);
  }
  return { file, ps: FONT_PS[file] || file, size, trackPx, live, lines: lines.length, box, ink, missing };
}

// ---------------------------------------------------------------------------
// Element geometry — each returns primitives {d, fill} or
// {d, stroke, lw, cap, join} in local coordinates. `ctx` supplies the
// background / field sampler. `glow` returns [] — glows never draw as
// shapes; they only feed the field.
// ---------------------------------------------------------------------------

export const GEO = {
  glow() {
    return [];
  },
  // Overlapping glowing circles: a bright rim fading inward to the
  // background, open centre.
  halo(el, ctx) {
    const p = el.p;
    const bw = p.r * p.band;
    const N = Math.round(clamp(bw / 18, 26, 80));
    const out = [];
    const bg = ctx.bgAt(el.x, el.y);
    const ca = Math.cos(p.dir);
    const sa = Math.sin(p.dir);
    const rim = p.cols[0];
    const hi = p.cols[1];
    for (let k = N - 1; k >= 0; k--) {
      const t = k / (N - 1);
      const rr = p.r - bw * t;
      const off = bw * t * p.shift;
      const col = t < 0.1 ? mix(hi, rim, t / 0.1) : mix(rim, bg, Math.pow(smooth((t - 0.1) / 0.9), 0.75));
      out.push({ d: circle(ca * off, sa * off, rr), stroke: col, lw: (bw / (N - 1)) * 2.6 });
    }
    out.push({ d: circle(0, 0, p.r), stroke: hi, lw: Math.max(5, p.r * 0.006) });
    return out;
  },
  // Shaded planet sphere with optional atmosphere and a ring (back half
  // behind the sphere, front half in front).
  orb(el, ctx) {
    const p = el.p;
    const out = [];
    const bg = ctx.bgAt(el.x, el.y);
    const [dark, base, hi] = [p.cols[0], p.cols[1], p.cols[2]];
    const ring = p.ring;
    const rs = ring ? { stroke: ring.col, lw: ring.lw, cap: 'round' } : null;
    if (p.atmo > 0) {
      for (let k = 0; k < 14; k++) {
        const t = k / 13;
        out.push({ d: circle(0, 0, p.r * (1 + p.atmo * (1 - t))), fill: mix(bg, base, 0.04 + 0.3 * smooth(t)) });
      }
    }
    if (ring) out.push({ d: arc(0, 0, ring.rx, ring.ry, ring.rot, Math.PI, TAU), ...rs });
    if (p.flat) {
      out.push({ d: circle(0, 0, p.r), fill: base });
    } else {
      const N = 36;
      for (let k = 0; k < N; k++) {
        const t = k / (N - 1);
        const rr = p.r * (1 - t * 0.9);
        const off = p.r * 0.46 * t;
        const col = t < 0.55 ? mix(dark, base, smooth(t / 0.55)) : mix(base, hi, smooth((t - 0.55) / 0.45) * 0.9);
        out.push({ d: circle(p.lx * off, p.ly * off, rr), fill: col });
      }
    }
    if (ring) out.push({ d: arc(0, 0, ring.rx, ring.ry, ring.rot, 0, Math.PI), ...rs });
    return out;
  },
  orbit(el) {
    const p = el.p;
    const out = [{
      d: ellipse(0, 0, p.rx, p.ry, p.rot),
      stroke: p.cols[0], lw: p.lw, cap: 'round', dash: p.dash || null,
    }];
    const c = Math.cos(p.rot);
    const s = Math.sin(p.rot);
    for (const m of p.moons || []) {
      const x = p.rx * Math.cos(m.a);
      const y = p.ry * Math.sin(m.a);
      const mx = x * c - y * s;
      const my = x * s + y * c;
      out.push({ d: circle(mx, my, m.r), fill: p.cols[1] || p.cols[0] });
      if (m.r > 30) {
        out.push({
          d: circle(mx - m.r * 0.28, my - m.r * 0.28, m.r * 0.5),
          fill: mix(p.cols[1] || p.cols[0], '#ffffff', 0.45),
        });
      }
    }
    return out;
  },
  // Thin ring; in glass mode each arc segment is coloured from the field
  // underneath (translucent look without transparency).
  ring(el, ctx) {
    const p = el.p;
    if (!p.glass) return [{ d: ellipse(0, 0, p.rx, p.ry, 0), stroke: p.cols[0], lw: p.lw }];
    const m = elMatrix(el);
    const out = [];
    const N = 96;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * TAU;
      const a1 = ((i + 1) / N) * TAU;
      const am = (a0 + a1) / 2;
      const w = applyM(m, p.rx * Math.cos(am), p.ry * Math.sin(am));
      out.push({
        d: arc(0, 0, p.rx, p.ry, 0, a0, a1),
        stroke: mix(ctx.fieldHex(w[0], w[1]), p.cols[0], p.mixAmt),
        lw: p.lw, cap: 'round',
      });
    }
    return out;
  },
  // Frosted glass disc: the haze lives in the field, the rim is drawn here
  // as 3 passes of 120 arc segments coloured from the field underneath.
  glass(el, ctx) {
    const p = el.p;
    const m = elMatrix(el);
    const out = [];
    const N = 120;
    const seg = (r, lw, amt, a0 = 0, a1 = TAU, n = N) => {
      for (let i = 0; i < n; i++) {
        const s0 = a0 + ((a1 - a0) * i) / n;
        const s1 = a0 + ((a1 - a0) * (i + 1)) / n;
        const am = (s0 + s1) / 2;
        const w = applyM(m, r * Math.cos(am), r * Math.sin(am));
        out.push({
          d: arc(0, 0, r, r, 0, s0, s1),
          stroke: mix(ctx.fieldHex(w[0], w[1]), p.cols[0], amt),
          lw, cap: 'round',
        });
      }
    };
    seg(p.r * 0.985, p.lw * 3.2, p.rimAmt * 0.35);
    seg(p.r, p.lw, p.rimAmt);
    if (p.arcHi) seg(p.r * 0.93, p.lw * 1.4, p.rimAmt * 0.8, p.arcHi[0], p.arcHi[1], 40);
    return out;
  },
  // Rainbow loop ribbon: a prolate cycloid drawn as short round-capped
  // segments, colour interpolated along the palette.
  loop(el) {
    const p = el.p;
    const pts = loopPoints(p);
    const out = [];
    const n = pts.length - 1;
    const cols = p.cols;
    const colAt = (t) => {
      const u = t * (cols.length - 1);
      const i = Math.min(Math.floor(u), cols.length - 2);
      return mix(cols[i], cols[i + 1], u - i);
    };
    for (let i = 0; i < n; i++) {
      out.push({ d: poly([pts[i], pts[i + 1]]), stroke: colAt(i / (n - 1)), lw: p.w, cap: 'round', join: 'round' });
    }
    return out;
  },
  // Glowing neon tube: soft halo, bright rim, darker hollow centre.
  tube(el, ctx) {
    const p = el.p;
    const d = tubePath(p);
    const bg = ctx.bgAt(el.x, el.y);
    const col = p.cols[0];
    const hi = p.cols[1] || mix(col, '#ffffff', 0.4);
    const out = [];
    const G = 9;
    for (let k = 0; k < G; k++) {
      const t = k / (G - 1);
      out.push({
        d, stroke: mix(bg, col, 0.03 + 0.32 * Math.pow(t, 1.6)),
        lw: p.w * lerp(3.4, 1.12, t), cap: 'round', join: 'round',
      });
    }
    out.push({ d, stroke: mix(col, hi, 0.35), lw: p.w, cap: 'round', join: 'round' });
    out.push({ d, stroke: col, lw: p.w * 0.82, cap: 'round', join: 'round' });
    out.push({ d, stroke: mix(col, bg, 0.45), lw: p.w * 0.6, cap: 'round', join: 'round' });
    out.push({ d, stroke: mix(col, bg, 0.72), lw: p.w * 0.36, cap: 'round', join: 'round' });
    return out;
  },
  // Parallel lines clipped to a circle or a rectangle.
  lines(el) {
    const p = el.p;
    const out = [];
    const a = p.angle;
    const dir = [Math.cos(a), Math.sin(a)];
    const nr = [-dir[1], dir[0]];
    if (p.shape === 'circle') {
      for (let o = -p.r + p.gap / 2; o <= p.r; o += p.gap) {
        const h = Math.sqrt(Math.max(p.r * p.r - o * o, 0));
        if (h < p.lw) continue;
        out.push({
          d: poly([
            [nr[0] * o - dir[0] * h, nr[1] * o - dir[1] * h],
            [nr[0] * o + dir[0] * h, nr[1] * o + dir[1] * h],
          ]),
          stroke: p.cols[0], lw: p.lw, cap: p.cap || 'butt',
        });
      }
    } else {
      const hw = p.w / 2;
      const hh = p.h / 2;
      if (Math.abs(Math.sin(a)) < 1e-6) {
        for (let y = -hh + p.gap / 2; y <= hh; y += p.gap) {
          out.push({ d: poly([[-hw, y], [hw, y]]), stroke: p.cols[0], lw: p.lw, cap: 'butt' });
        }
      } else {
        for (let x = -hw + p.gap / 2; x <= hw; x += p.gap) {
          out.push({ d: poly([[x, -hh], [x, hh]]), stroke: p.cols[0], lw: p.lw, cap: 'butt' });
        }
      }
    }
    return out;
  },
  dots(el) {
    const p = el.p;
    const out = [];
    for (let j = 0; j < p.rows; j++) {
      for (let i = 0; i < p.cols_n; i++) {
        const x = (i - (p.cols_n - 1) / 2) * p.gap;
        const y = (j - (p.rows - 1) / 2) * p.gap;
        const k = p.fade ? 1 - (j / Math.max(1, p.rows - 1)) * p.fade : 1;
        out.push({ d: circle(x, y, p.r * k), fill: p.cols[0] });
      }
    }
    return out;
  },
  stars(el) {
    return el.p.pts.map((q) => ({ d: circle(q[0], q[1], q[2]), fill: el.p.cols[0] }));
  },
  marks(el) {
    const p = el.p;
    const out = [];
    for (let i = 0; i < p.n; i++) {
      const o = i * (p.size + p.gap);
      out.push({
        d: p.vertical ? rectPath(0, o, p.size, p.size) : rectPath(o, 0, p.size, p.size),
        fill: p.cols[0],
      });
    }
    return out;
  },
  disc(el) {
    const p = el.p;
    if (p.a1 - p.a0 >= TAU - 1e-6) return [{ d: circle(0, 0, p.r), fill: p.cols[0] }];
    const d = arc(0, 0, p.r, p.r, 0, p.a0, p.a1);
    d.push(['L', 0, 0], ['Z']);
    return [{ d, fill: p.cols[0] }];
  },
  rect(el) {
    return [{ d: rectPath(-el.p.w / 2, -el.p.h / 2, el.p.w, el.p.h), fill: el.p.cols[0] }];
  },
  // Vertical gradient stripes: samples the field, darkens toward its own
  // square, lightens the left edge.
  stripes(el, ctx) {
    const p = el.p;
    const m = elMatrix(el);
    const out = [];
    const sw = p.w / p.n;
    const sub = Math.max(12, Math.round(sw / 14));
    const rows = 160;
    const rh = p.h / rows;
    for (let s = 0; s < p.n; s++) {
      for (let k = 0; k < sub; k++) {
        const u = (k + 0.5) / sub;
        const x0 = -p.w / 2 + s * sw + (k * sw) / sub;
        let runY = 0;
        let runCol = null;
        for (let j = 0; j <= rows; j++) {
          let col = null;
          if (j < rows) {
            const w = applyM(m, x0 + sw / sub / 2, -p.h / 2 + (j + 0.5) * rh);
            let c = ctx.fieldHex(w[0], w[1]);
            c = mix(c, multiplySelf(c), 0.62 * Math.pow(u, 1.3));
            c = mix(c, '#ffffff', p.hl * Math.pow(1 - u, 2.6));
            col = c;
          }
          if (col !== runCol) {
            if (runCol !== null) {
              out.push({
                d: rectPath(x0, -p.h / 2 + runY * rh, (sw / sub) * 1.6, (j - runY) * rh + rh * 0.6),
                fill: runCol,
              });
            }
            runY = j;
            runCol = col;
          }
        }
      }
    }
    return out;
  },
  // Grid of geometric cells.
  cells(el) {
    const p = el.p;
    const out = [];
    const cs = p.cell;
    const half = cs / 2;
    p.items.forEach((it, idx) => {
      const i = idx % p.cols_n;
      const j = Math.floor(idx / p.cols_n);
      const cx = (i - (p.cols_n - 1) / 2) * (cs + p.gap);
      const cy = (j - (p.rows - 1) / 2) * (cs + p.gap);
      const col = p.cols[it.c % p.cols.length];
      const r = half * 0.92;
      if (it.k === 'disc') out.push({ d: circle(cx, cy, r), fill: col });
      else if (it.k === 'ring') out.push({ d: circle(cx, cy, r - p.lw / 2), stroke: col, lw: p.lw });
      else if (it.k === 'half') {
        const d = arc(cx, cy, r, r, 0, it.a, it.a + Math.PI);
        d.push(['Z']);
        out.push({ d, fill: col });
      } else if (it.k === 'quarter') {
        const ox = cx + (it.a & 1 ? half : -half);
        const oy = cy + (it.a & 2 ? half : -half);
        const st = Math.atan2(cy - oy, cx - ox) - Math.PI / 4;
        const d = arc(ox, oy, cs, cs, 0, st, st + Math.PI / 2);
        d.push(['L', ox, oy], ['Z']);
        out.push({ d, fill: col });
      } else if (it.k === 'dot') out.push({ d: circle(cx, cy, r * 0.28), fill: col });
      else if (it.k === 'lines') {
        for (let o = -r + p.lw * 2; o < r; o += p.lw * 3.2) {
          const h = Math.sqrt(r * r - o * o);
          out.push({ d: poly([[cx - h, cy + o], [cx + h, cy + o]]), stroke: col, lw: p.lw, cap: 'butt' });
        }
      } else if (it.k === 'orb') {
        for (let k = 0; k < 16; k++) {
          const t = k / 15;
          out.push({
            d: circle(cx + r * 0.3 * t, cy - r * 0.3 * t, r * (1 - 0.85 * t)),
            fill: mix(mix(col, '#000000', 0.45), mix(col, '#ffffff', 0.55), t),
          });
        }
      }
    });
    return out;
  },
};

export function loopPoints(p) {
  const N = 320;
  const T = p.turns * TAU;
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = -T / 2 + (T * i) / N;
    pts.push([p.a * t - p.b * Math.sin(t + p.ph), p.b * Math.cos(t + p.ph) * p.squash]);
  }
  const ext = 2 * Math.max(Math.abs(pts[0][0]), Math.abs(pts[N][0]));
  const sc = p.len / ext;
  return pts.map((q) => [q[0] * sc, q[1] * sc]);
}

export function tubePath(p) {
  const L = p.len;
  const H = p.span;
  switch (p.shape) {
    case 'chevron':
      return poly([[-L / 2, -H / 2], [L / 2, 0], [-L / 2, H / 2]]);
    case 'serpent': {
      const n = p.rows;
      const gap = H / (n - 1);
      const o = [];
      for (let i = 0; i < n; i++) {
        const y = -H / 2 + i * gap;
        const ltr = i % 2 === 0;
        const x0 = ltr ? -L / 2 : L / 2;
        const x1 = ltr ? L / 2 : -L / 2;
        o.push([i ? 'L' : 'M', x0, y], ['L', x1, y]);
        if (i < n - 1) {
          o.push(
            ...arc(x1, y + gap / 2, gap / 2, gap / 2, 0, ltr ? -Math.PI / 2 : Math.PI * 1.5, Math.PI / 2, true).slice(1),
          );
        }
      }
      return o;
    }
    case 'link': {
      const r = L * 0.22;
      return [
        ...capsulePath(-r * 0.75, -H / 2 + r, -r * 0.75, H * 0.18, r),
        ...capsulePath(r * 0.75, -H * 0.18, r * 0.75, H / 2 - r, r),
      ];
    }
    case 'bars': {
      const o = [];
      const n = p.rows;
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * (H / n);
        o.push(['M', -L / 2 + off * 0.2, off + L * 0.28], ['L', L / 2 + off * 0.2, off - L * 0.28]);
      }
      return o;
    }
    default:
      return poly([[-L / 2, 0], [L / 2, 0]]);
  }
}

// ---------------------------------------------------------------------------
// Primitives with memo + bounds + canvas drawing
// ---------------------------------------------------------------------------

export function makeCtx(d) {
  let F = null;
  const getF = () => F || (F = prepField(d));
  return { bgAt: (x, y) => fieldHex(getF(), x, y), fieldHex: (x, y) => fieldHex(getF(), x, y) };
}

const NEEDS_FIELD = new Set(['halo', 'orb', 'tube', 'ring', 'glass', 'stripes']);
const primCache = new Map();

// Text elements need a `measure` to lay out; the caller passes it via
// `opt.measure` (drawScene / buildEPS). Without one, text has no
// primitives (its ink box falls back to the typographic box).
export function elPrims(el, d, ctx, measure) {
  if (el.type === 'text') {
    // Text is drawn by the caller's drawText hook (canvas fillText) or
    // emitted as outlines/live text by buildEPS — never from primitives.
    return [];
  }
  const key =
    el.type +
    '|' +
    JSON.stringify(el.p) +
    (NEEDS_FIELD.has(el.type)
      ? '|' + fieldKey(d) + '|' +
        (el.type === 'halo' || el.type === 'orb' || el.type === 'tube'
          ? `${Math.round(el.x)},${Math.round(el.y)}`
          : JSON.stringify([el.x, el.y, el.s, el.r]))
      : '');
  let v = primCache.get(key);
  if (!v) {
    v = (GEO[el.type] || (() => []))(el, ctx || makeCtx(d));
    if (primCache.size > 600) primCache.clear();
    primCache.set(key, v);
  }
  return v;
}

export function localBounds(el, d, measure) {
  if (el.type === 'text') {
    if (!measure) return [-50, -50, 50, 50];
    const L = textLayout(el, d, measure);
    return L.ink[0] < L.ink[2] ? L.ink : L.box;
  }
  if (el.type === 'glow') return [-el.p.rx, -el.p.ry, el.p.rx, el.p.ry];
  const b = [1e9, 1e9, -1e9, -1e9];
  for (const pr of elPrims(el, d)) boundsOf(pr.d, pr.stroke ? pr.lw / 2 : 0, b);
  if (el.type === 'glass') {
    b[0] = Math.min(b[0], -el.p.r);
    b[1] = Math.min(b[1], -el.p.r);
    b[2] = Math.max(b[2], el.p.r);
    b[3] = Math.max(b[3], el.p.r);
  }
  return b[0] <= b[2] ? b : [-50, -50, 50, 50];
}

export function worldQuad(el, d, measure) {
  const b = localBounds(el, d, measure);
  const m = elMatrix(el);
  return [applyM(m, b[0], b[1]), applyM(m, b[2], b[1]), applyM(m, b[2], b[3]), applyM(m, b[0], b[3])];
}

export function worldBox(el, d, measure) {
  const q = worldQuad(el, d, measure);
  return [
    Math.min(...q.map((p) => p[0])),
    Math.min(...q.map((p) => p[1])),
    Math.max(...q.map((p) => p[0])),
    Math.max(...q.map((p) => p[1])),
  ];
}

export const isText = (el) => el.type === 'text';
export const visibleText = (d) => d.elements.filter((e) => isText(e) && !e.hidden && (d.text[e.p.role] || '').length);
export const artEls = (d) => d.elements.filter((e) => !isText(e) && !e.hidden);

export function toPath2D(cmds) {
  const p = new Path2D();
  for (const c of cmds) {
    if (c[0] === 'M') p.moveTo(c[1], c[2]);
    else if (c[0] === 'L') p.lineTo(c[1], c[2]);
    else if (c[0] === 'C') p.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
    else p.closePath();
  }
  return p;
}

export function drawPrim(g, pr) {
  const path = toPath2D(pr.d);
  if (pr.fill) {
    g.fillStyle = pr.fill;
    g.fill(path, 'nonzero');
  }
  if (pr.stroke) {
    g.strokeStyle = pr.stroke;
    g.lineWidth = pr.lw;
    g.lineCap = pr.cap || 'butt';
    g.lineJoin = pr.join || 'round';
    g.setLineDash(pr.dash || []);
    g.stroke(path);
    if (pr.dash) g.setLineDash([]);
  }
}

// Draw the whole scene to a 2d context.
// opt.fieldRes: field grid (default d.fieldRes); opt.fieldCanvas: a canvas
// holding the field cells (preview — drawn scaled, smoothing off);
// otherwise the field is drawn as individual tile rects (export).
// opt.drawText(g, el, layout, d): draws one visible text block (the
// component's canvas fillText renderer). Without it, text is skipped —
// callers that need text must supply the hook (or outlineFor + glyphs).
export function drawScene(g, d, scale, opt = {}) {
  const W = d.W;
  const H = d.H;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.fillStyle = d.bg;
  g.fillRect(0, 0, W, H);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  const fld = renderField(d, opt.fieldRes);
  if (fld) {
    if (opt.fieldCanvas) {
      g.imageSmoothingEnabled = false;
      g.drawImage(opt.fieldCanvas, 0, 0, W, H);
      g.imageSmoothingEnabled = true;
    } else {
      for (const r of fld.runs) {
        g.fillStyle = r[4];
        g.fillRect(r[0], r[1], r[2] + (r[0] + r[2] < W ? 1 : 0), r[3] + (r[1] + r[3] < H ? 1 : 0));
      }
    }
  }
  const ctx = makeCtx(d);
  for (const el of artEls(d)) {
    if (el.type === 'glow') continue;
    g.save();
    g.transform(...elMatrix(el));
    for (const pr of elPrims(el, d, ctx)) drawPrim(g, pr);
    g.restore();
  }
  if (opt.drawText && opt.measure) {
    for (const el of visibleText(d)) {
      g.save();
      g.transform(...elMatrix(el));
      opt.drawText(g, el, textLayout(el, d, opt.measure), d);
      g.restore();
    }
  }
  g.restore();
}

// ---------------------------------------------------------------------------
// Composition systems — 11 systems. Each build(c) draws with the seeded
// rng `r`, the normalised sliders `k(n) = (prm[n]-1)/9`, and `c.add()`.
// ---------------------------------------------------------------------------

export function slotColor(d, spec) {
  if (spec === 'text') return d.type.number.color;
  if (!Array.isArray(spec)) return null;
  const c = d.pal.c[spec[0] % d.pal.c.length];
  const m = spec[1] || 0;
  return m >= 0 ? mix(c, '#ffffff', m) : mix(c, '#000000', -m);
}

export function recolorEl(d, el) {
  if (!el.p.slots) return;
  el.p.slots.forEach((s, i) => {
    const c = slotColor(d, s);
    if (c) el.p.cols[i] = c;
  });
}

let UID = 0;
export const uid = () => `e${(++UID).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

function mkCtx(d, r) {
  const k = (n) => (d.prm[n] - 1) / 9;
  return {
    d,
    r,
    k,
    arrange(def) {
      return d.prm.arrange !== 'auto' && def.includes(d.prm.arrange) ? d.prm.arrange : r.pick(def);
    },
    add(type, x, y, p, o = {}) {
      const el = { id: uid(), type, name: o.name || null, x, y, s: 1, r: o.rot || 0, locked: false, hidden: false, p };
      if (p.slots) {
        p.cols = p.cols || [];
        recolorEl(d, el);
      }
      d.elements.push(el);
      return el;
    },
  };
}

const polar = (cx, cy, rad, a) => [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];

function bezier(p0, p1, p2, t) {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
}

function centers(c, n, arr, R) {
  const { r, k } = c;
  const sp = lerp(0.55, 1.3, k('spacing'));
  const out = [];
  if (arr === 'sweep') {
    const side = r.int(0, 3);
    const A = [
      [r.range(-600, 900), r.range(-600, 900)],
      [r.range(4100, 5600), r.range(-600, 900)],
      [r.range(4100, 5600), r.range(4100, 5600)],
      [r.range(-600, 900), r.range(4100, 5600)],
    ];
    const p0 = A[side];
    const p2 = A[(side + r.pick([1, 2, 3])) % 4];
    const p1 = [r.range(1500, 3500), r.range(1500, 3500)];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : lerp(0.5 - 0.5 * Math.min(1, sp), 0.5 + 0.5 * Math.min(1, sp), i / (n - 1));
      const q = bezier(p0, p1, p2, t);
      out.push([q[0] + r.range(-200, 200), q[1] + r.range(-200, 200)]);
    }
  } else if (arr === 'diagonal') {
    const flip = r.chance(0.5);
    const a = [r.range(3600, 5200), r.range(-300, 1300)];
    const b = [r.range(-300, 1400), r.range(3700, 5300)];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const x = lerp(a[0], b[0], 0.5 + (t - 0.5) * sp);
      const y = lerp(a[1], b[1], 0.5 + (t - 0.5) * sp);
      out.push([flip ? S - x : x, y + r.range(-250, 250)]);
    }
  } else if (arr === 'radial') {
    const cx = 2500 + r.range(-500, 500);
    const cy = 2500 + r.range(-500, 500);
    const a0 = r.range(0, TAU);
    for (let i = 0; i < n; i++) {
      out.push(polar(cx, cy, R * 0.55 * sp * (i ? 1 : 0.15), a0 + (i * TAU) / Math.max(1, n - 1)));
    }
  } else if (arr === 'scatter') {
    for (let i = 0; i < n; i++) out.push([r.range(300, 4700), r.range(300, 4700)]);
  } else {
    // cluster, pulled to one side
    const cx = r.pick([r.range(2900, 3900), r.range(1100, 2100), 2500]);
    const cy = r.range(2200, 3600);
    for (let i = 0; i < n; i++) out.push(polar(cx, cy, R * r.range(0.15, 1.05) * sp, r.range(0, TAU)));
  }
  return out;
}

const slot = (i, m = 0) => [i, m];

export const SYSTEMS = {
  orbitRings: {
    name: 'Overlapping glow circles', ref: 1, tone: 'dark',
    palettes: ['ultraviolet', 'electric', 'solar', 'crimson'], layouts: ['corner'],
    build(c) {
      const { r, k } = c;
      const n = Math.round(lerp(4, 11, k('count')));
      const R0 = lerp(1000, 2000, k('circle'));
      const arr = c.arrange(['sweep', 'cluster', 'diagonal', 'sweep']);
      const dir = r.range(0, TAU);
      const pts = centers(c, n, arr, R0);
      const main = r.pick([0, 0, 1]);
      const rads = pts.map(() => R0 * r.range(0.7, 1.15) * lerp(0.85, 1.15, k('shape')));
      // Keep the corner title zone readable: push centres away from (760,520).
      pts.forEach((q, i) => {
        const ax = 760;
        const ay = 520;
        const dd = Math.hypot(q[0] - ax, q[1] - ay);
        const need = rads[i] + 620;
        if (dd < need) {
          const ux = dd ? (q[0] - ax) / dd : 0.7;
          const uy = dd ? (q[1] - ay) / dd : 0.7;
          q[0] = ax + ux * need;
          q[1] = ay + uy * need;
        }
      });
      pts.forEach((q, i) => {
        const s = r.chance(0.75) ? main : r.pick([0, 1, 2]);
        c.add('halo', q[0], q[1], {
          r: rads[i],
          band: lerp(0.45, 0.85, k('density')) * r.range(0.9, 1.1),
          shift: r.range(0.88, 1),
          dir: dir + r.range(-0.45, 0.45),
          steps: 26,
          slots: [slot(s, 0), slot(s, 0.55)],
        }, { name: 'Glow circle' });
      });
      return arr;
    },
  },
  softBlob: {
    name: 'Soft orb with glass rings', ref: 2, tone: 'light',
    palettes: ['iris', 'lagoon'], layouts: ['corner'],
    build(c) {
      const { r, k, d } = c;
      const cx = 2500 + r.range(-450, 450);
      const cy = 2550 + r.range(-400, 400);
      const R = lerp(1050, 1750, k('circle'));
      const n = Math.round(lerp(3, 7, k('count')));
      const sp = lerp(0.5, 1.3, k('spacing'));
      c.add('glow', cx, cy, { rx: R * 1.55, ry: R * 1.4, core: 0.1, strength: 0.32, slots: [slot(4, 0.3)] }, { name: 'Ambient glow' });
      for (let i = 0; i < n; i++) {
        const q = polar(cx, cy, R * r.range(0.1, 0.5) * sp, r.range(0, TAU));
        const rx = R * r.range(0.6, 0.95);
        c.add('glow', q[0], q[1], {
          rx, ry: rx * r.range(0.75, 1.2), core: r.range(0.05, 0.3),
          strength: r.range(0.8, 0.95), slots: [slot(i % 4, 0)],
        }, { rot: r.range(0, 360), name: 'Colour glow' });
      }
      const nr = Math.round(lerp(2, 7, k('density')));
      for (let i = 0; i < nr; i++) {
        const q = polar(cx, cy, R * r.range(0.02, 0.18), r.range(0, TAU));
        const rx = R * r.range(0.85, 1.15);
        c.add('ring', q[0], q[1], {
          rx, ry: rx * r.range(0.86, 1.04), lw: lerp(5, 24, k('lw')),
          glass: true, mixAmt: 0.62, cols: ['#ffffff'],
        }, { rot: r.range(0, 360), name: 'Glass ring' });
      }
      d.blend = 'normal';
      return 'cluster';
    },
  },
  prismField: {
    name: 'Gradient field + glass sphere', ref: 3, tone: 'field',
    palettes: ['prism', 'aurora'], layouts: ['corner'],
    build(c) {
      const { r, k, d } = c;
      const n = Math.round(lerp(3, 7, k('count')));
      const spots = r.shuffle([[0, 0], [5000, 0], [5000, 5000], [0, 5000], [2500, -400], [5400, 2500], [2500, 5400], [-400, 2500]]);
      c.add('glow', 2500, 2500, { rx: 3200, ry: 3200, core: 0.2, strength: 0.75, slots: [slot(r.int(0, 4), 0.15)] }, { name: 'Base glow' });
      for (let i = 0; i < n; i++) {
        const q = spots[i % spots.length];
        const rx = r.range(1700, 3000) * lerp(0.8, 1.2, k('shape'));
        c.add('glow', q[0] + r.range(-500, 500), q[1] + r.range(-500, 500), {
          rx, ry: rx * r.range(0.7, 1.3), core: r.range(0.15, 0.4),
          strength: r.range(0.85, 1), slots: [slot(i % 5, 0)],
        }, { rot: r.range(0, 360), name: 'Colour glow' });
      }
      const R = lerp(1050, 1750, k('circle'));
      const cx = 2500 + r.range(-350, 350);
      const cy = 2650 + r.range(-350, 300);
      const lw = lerp(6, 22, k('lw'));
      const a0 = r.range(0, TAU);
      c.add('glass', cx, cy, {
        r: R, lw, haze: r.range(0.16, 0.3), rimAmt: 0.62,
        arcHi: [a0, a0 + r.range(0.8, 1.8)], cols: ['#ffffff'],
      }, { name: 'Glass sphere' });
      if (k('count') > 0.25 || r.chance(0.5)) {
        const R2 = R * r.range(0.45, 0.7);
        const q = polar(cx, cy, (R - R2) * r.range(0, 0.9), r.range(0, TAU));
        c.add('glass', q[0], q[1], {
          r: R2, lw: lw * 0.9, haze: r.range(0.12, 0.22), rimAmt: 0.55, arcHi: null, cols: ['#ffffff'],
        }, { name: 'Inner glass' });
      }
      d.blend = 'normal';
      return 'radial';
    },
  },
  sunsetOrb: {
    name: 'Warm blur + glass ring', ref: 7, tone: 'field',
    palettes: ['sunset', 'ember'], layouts: ['cornerTopNum'],
    build(c) {
      const { r, k, d } = c;
      const n = Math.round(lerp(4, 8, k('count')));
      for (let i = 0; i < n; i++) {
        const rx = r.range(1500, 2700) * lerp(0.8, 1.2, k('shape'));
        c.add('glow', r.range(-400, 5400), r.range(-400, 5400), {
          rx, ry: rx * r.range(0.6, 1.4), core: r.range(0.1, 0.35),
          strength: r.range(0.8, 1), slots: [slot(i % 5, 0)],
        }, { rot: r.range(0, 360), name: 'Colour glow' });
      }
      const R = lerp(1100, 1700, k('circle'));
      const a0 = r.range(0, TAU);
      c.add('glass', 2500 + r.range(-300, 300), 2550 + r.range(-300, 300), {
        r: R, lw: lerp(6, 20, k('lw')), haze: r.range(0.06, 0.14), rimAmt: 0.55,
        arcHi: [a0, a0 + r.range(1, 2.2)], cols: ['#ffffff'],
      }, { name: 'Glass ring' });
      d.blend = 'normal';
      return 'radial';
    },
  },
  rainbowLoop: {
    name: 'Rainbow loop ribbon', ref: 4, tone: 'dark',
    palettes: ['spectrum'], layouts: ['corner'],
    build(c) {
      const { r, k } = c;
      const n = k('count') > 0.65 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const nc = r.int(2, 4);
        const st = r.int(0, 5);
        const slots = [];
        for (let j = 0; j < nc; j++) slots.push(slot((st + j) % 6, 0));
        if (r.chance(0.5)) slots.reverse();
        c.add('loop', 2500 + r.range(-500, 500) + (i ? r.range(-900, 900) : 0), 2500 + r.range(-500, 500), {
          a: 1, b: r.range(1.7, 2.8),
          turns: r.pick([1.5, 2, 2.5, 3]) * lerp(0.8, 1.2, k('density')),
          ph: r.range(0, TAU), squash: r.range(0.8, 1.25),
          len: r.range(5200, 7400) * lerp(0.8, 1.15, k('shape')) * (i ? 0.7 : 1),
          w: lerp(150, 430, k('lw')) * (i ? 0.75 : 1),
          slots, cols: [],
        }, { rot: r.range(-180, 180), name: 'Loop ribbon' });
      }
      return 'sweep';
    },
  },
  stripes: {
    name: 'Gradient stripes', ref: 5, tone: 'light',
    palettes: ['violetLine', 'limeLine', 'redLine', 'aquaPeach'], layouts: ['stacked'],
    build(c) {
      const { r, k, d } = c;
      const n = Math.round(lerp(2, 5, k('count')));
      for (let i = 0; i < n; i++) {
        const rx = r.range(1900, 3000) * lerp(0.8, 1.25, k('circle'));
        c.add('glow', r.range(600, 4400), r.range(400, 4600), {
          rx, ry: rx * r.range(0.9, 1.6), core: r.range(0.3, 0.55),
          strength: r.range(0.9, 1), slots: [slot(i % 4, 0)],
        }, { rot: r.range(0, 360), name: 'Colour glow' });
      }
      c.add('stripes', 2500, 2500, {
        w: 5000, h: 5000, n: Math.round(lerp(6, 17, k('density'))), hl: lerp(0.25, 0.65, k('lw')),
      }, { name: 'Stripe pattern' });
      d.blend = 'normal';
      return 'scatter';
    },
  },
  neonTubes: {
    name: 'Neon tube shapes', ref: 6, tone: 'dark',
    palettes: ['neonAmber', 'neonPink', 'neonCyan', 'neonMint'], layouts: ['corner'],
    build(c) {
      const { r, k, d } = c;
      const shape = r.pick(['chevron', 'serpent', 'link', 'bars']);
      const L = lerp(1700, 3100, k('shape'));
      const w = lerp(160, 360, k('lw'));
      const cx = 2500 + r.range(-350, 350);
      const cy = 2500 + r.range(-300, 300);
      c.add('glow', cx, cy, { rx: 2300, ry: 2300, core: 0.05, strength: 0.18, slots: [slot(0, -0.2)] }, { name: 'Ambient glow' });
      const rot = shape === 'chevron'
        ? r.pick([0, 180, 90, -90]) + r.range(-12, 12)
        : shape === 'bars' ? r.range(-10, 10) : r.pick([0, 90]) + r.range(-6, 6);
      c.add('tube', cx, cy, {
        shape, len: L, span: L * r.range(0.9, 1.25),
        rows: shape === 'serpent' ? Math.round(lerp(3, 6, k('density'))) : Math.round(lerp(2, 4, k('density'))),
        w, slots: [slot(0, 0), slot(0, 0.45)],
      }, { rot, name: 'Neon tube' });
      if (k('count') > 0.6) {
        const s2 = r.pick(['chevron', 'serpent', 'link', 'bars'].filter((x) => x !== shape));
        c.add('tube', r.pick([900, 4100]), r.pick([900, 4100]), {
          shape: s2, len: L * 0.45, span: L * 0.5, rows: 3, w: w * 0.55,
          slots: [slot(1, 0), slot(1, 0.45)],
        }, { rot: r.range(-30, 30), name: 'Neon tube (small)' });
      }
      d.blend = 'screen';
      return 'radial';
    },
  },
  planetary: {
    name: 'Planet with orbits', ref: 0, tone: 'dark',
    palettes: ['midnightGold', 'deepTeal', 'electric', 'ultraviolet', 'solar'],
    layouts: ['bottomLeft', 'corner'],
    build(c) {
      const { r, k, d } = c;
      const R = lerp(650, 1400, k('circle'));
      const arr = c.arrange(['radial', 'diagonal', 'cluster']);
      const pos = arr === 'radial'
        ? [2500, 2350]
        : arr === 'diagonal'
          ? [r.pick([1500, 3500]), r.pick([1400, 3200])]
          : [r.range(1800, 3400), r.range(1600, 3000)];
      const n = d.prm.orbits;
      const rot = r.range(-0.55, 0.55);
      const sp = lerp(0.3, 0.7, k('spacing'));
      const st = [];
      for (let i = 0; i < Math.round(lerp(30, 220, k('density'))); i++) {
        st.push([r.range(0, 5000), r.range(0, 5000), r.range(4, 13)]);
      }
      c.add('stars', 0, 0, { pts: st, slots: [slot(3, 0.6)] }, { name: 'Star field' });
      c.add('glow', pos[0], pos[1], { rx: R * 2.4, ry: R * 2.4, core: 0.1, strength: 0.4, slots: [slot(0, -0.1)] }, { name: 'Planet glow' });
      for (let i = 0; i < n; i++) {
        const rx = R * (1.35 + i * sp * lerp(0.8, 1.3, k('shape')));
        const moons = [];
        const nm = r.int(0, 2);
        for (let j = 0; j < nm; j++) moons.push({ a: r.range(0, TAU), r: r.range(22, 80) });
        c.add('orbit', pos[0], pos[1], {
          rx, ry: rx * r.range(0.28, 0.42), rot: rot + r.range(-0.08, 0.08),
          lw: lerp(4, 18, k('lw')), dash: r.chance(0.25) ? [1, lerp(30, 70, k('lw'))] : null,
          moons, slots: [slot(1, 0.25), slot(2, 0.3)],
        }, { name: 'Orbit' });
      }
      c.add('orb', pos[0], pos[1], {
        r: R, lx: -0.55, ly: -0.6, atmo: 0.22,
        ring: r.chance(0.5)
          ? { rx: R * 1.75, ry: R * 0.38, rot, lw: R * 0.045, col: slotColor(d, slot(1, 0.35)) }
          : null,
        slots: [slot(4, -0.55), slot(0, 0), slot(0, 0.65)],
      }, { name: 'Planet' });
      if (r.chance(0.7)) {
        const q = polar(pos[0], pos[1], R * r.range(2, 2.8), r.range(0, TAU));
        c.add('orb', q[0], q[1], {
          r: R * r.range(0.12, 0.22), lx: -0.55, ly: -0.6, atmo: 0,
          slots: [slot(4, -0.5), slot(2, 0), slot(2, 0.6)],
        }, { name: 'Moon' });
      }
      d.blend = 'screen';
      return arr;
    },
  },
  lineGeometry: {
    name: 'Minimal geometry + line patterns', ref: 0, tone: 'any',
    palettes: ['monoInk', 'midnightGold', 'crimson', 'electric', 'iris', 'deepTeal'],
    layouts: ['editorial'],
    build(c) {
      const { r, k } = c;
      const R = lerp(900, 1550, k('circle'));
      const arr = c.arrange(['diagonal', 'cluster', 'radial']);
      const base = arr === 'diagonal' ? [3300, 2900] : arr === 'radial' ? [2900, 2700] : [r.range(2700, 3400), r.range(2500, 3300)];
      const gap = lerp(150, 46, k('density'));
      const ang = r.pick([0, Math.PI / 4, -Math.PI / 4, Math.PI / 2]);
      c.add('lines', base[0], base[1], {
        shape: 'circle', r: R, gap, lw: gap * lerp(0.15, 0.5, k('lw')), angle: ang, slots: [slot(0, 0)],
      }, { name: 'Line circle' });
      const off = R * lerp(0.4, 1.0, k('spacing'));
      const a = r.range(0, TAU);
      const q = polar(base[0], base[1], off, a);
      c.add('disc', q[0], q[1], {
        r: R * r.range(0.45, 0.7) * lerp(0.8, 1.2, k('shape')), a0: 0, a1: TAU, slots: [slot(1, 0)],
      }, { name: 'Solid circle' });
      const nExtra = Math.round(lerp(1, 5, k('count')));
      for (let i = 0; i < nExtra; i++) {
        const t = r.pick(['half', 'ring', 'dot', 'lines']);
        const q2 = polar(base[0], base[1], R * r.range(1, 1.7), a + Math.PI + r.range(-1.2, 1.2));
        if (t === 'half') {
          const h0 = r.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
          c.add('disc', q2[0], q2[1], { r: R * r.range(0.25, 0.45), a0: h0, a1: h0 + Math.PI, slots: [slot(2, 0)] }, { name: 'Half circle' });
        } else if (t === 'ring') {
          c.add('orbit', q2[0], q2[1], {
            rx: R * r.range(0.3, 0.6), ry: R * r.range(0.3, 0.6), rot: 0,
            lw: lerp(8, 30, k('lw')), slots: [slot(r.int(0, 2), 0)],
          }, { name: 'Ring' });
        } else if (t === 'dot') {
          c.add('disc', q2[0], q2[1], { r: R * r.range(0.07, 0.16), a0: 0, a1: TAU, slots: [slot(r.int(0, 3), 0)] }, { name: 'Dot' });
        } else {
          c.add('lines', q2[0], q2[1], {
            shape: 'circle', r: R * r.range(0.3, 0.5), gap: gap * 0.8, lw: gap * 0.25,
            angle: ang + Math.PI / 2, slots: [slot(2, 0)],
          }, { name: 'Line circle (small)' });
        }
      }
      return arr;
    },
  },
  dotGrid: {
    name: 'Grid of geometric cells', ref: 0, tone: 'any',
    palettes: ['monoInk', 'midnightGold', 'iris', 'solar', 'deepTeal', 'crimson'],
    layouts: ['gridTop'],
    build(c) {
      const { r, k } = c;
      const nc = Math.round(lerp(3, 7, k('density')));
      const gap = lerp(0, 140, k('spacing'));
      const cell = (5000 - gap * (nc - 1)) / nc;
      const rows = Math.max(1, Math.floor((3350 + gap) / (cell + gap)));
      const kinds = ['disc', 'ring', 'half', 'quarter', 'dot', 'lines', 'orb'];
      const wts = [3, 2, 3, 3, 1, lerp(0.5, 2.5, k('count')), lerp(0.5, 2, k('count'))];
      const items = [];
      for (let i = 0; i < nc * rows; i++) {
        items.push({ k: r.weighted(kinds, wts), c: r.int(0, 3), a: r.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2, 1, 2, 3]) });
      }
      items.forEach((it) => {
        if (it.k === 'quarter') it.a = r.int(0, 3);
      });
      const h = rows * cell + (rows - 1) * gap;
      c.add('cells', 2500, S - h / 2, {
        cols_n: nc, rows, cell, gap, lw: lerp(8, 40, k('lw')), items,
        slots: [slot(0, 0), slot(1, 0), slot(2, 0), slot(3, 0)],
      }, { name: 'Cell grid' });
      return 'grid';
    },
  },
  boldType: {
    name: 'Bold type over orbit structures', ref: 0, tone: 'any',
    palettes: ['ultraviolet', 'electric', 'crimson', 'iris', 'midnightGold', 'solar'],
    layouts: ['center'],
    build(c) {
      const { r, k, d } = c;
      const n = Math.round(lerp(3, 8, k('count')));
      const R = lerp(700, 1400, k('circle'));
      const arr = c.arrange(['radial', 'sweep', 'radial']);
      const sp = lerp(0.5, 1.3, k('spacing'));
      const a0 = r.range(0, TAU);
      const dir = r.range(0, TAU);
      for (let i = 0; i < n; i++) {
        const q = arr === 'radial'
          ? polar(2500, 2500, R * 0.75 * sp, a0 + (i * TAU) / n)
          : [lerp(-300, 5300, i / Math.max(1, n - 1)), 2500 + Math.sin((i / Math.max(1, n - 1)) * Math.PI) * -900 * sp];
        c.add('halo', q[0], q[1], {
          r: R * r.range(0.85, 1.1),
          band: lerp(0.25, 0.55, k('density')),
          shift: r.range(0.4, 0.75),
          dir: arr === 'radial' ? a0 + (i * TAU) / n + Math.PI : dir,
          steps: 24,
          slots: [slot(i % 3, 0), slot(i % 3, 0.55)],
        }, { name: 'Glow circle' });
      }
      for (let i = 0; i < d.prm.orbits; i++) {
        const rx = 1300 + i * 380 * sp;
        c.add('orbit', 2500, 2500, {
          rx, ry: rx * r.range(0.3, 0.5), rot: r.range(-0.4, 0.4),
          lw: lerp(4, 14, k('lw')), moons: [], slots: [slot(3, 0.3)],
        }, { name: 'Orbit line' });
      }
      return arr;
    },
  },
};

export const SYSTEM_IDS = Object.keys(SYSTEMS);

// ---------------------------------------------------------------------------
// Typography — generated styles + the 7 text layouts
// ---------------------------------------------------------------------------

const DISPLAY_FAMS = ['montserrat', 'poppins', 'inter', 'spacegrotesk', 'sora', 'syne', 'unbounded', 'archivo'];

export function pickType(r) {
  const fam = r.weighted(DISPLAY_FAMS, [7, 2, 1.5, 1.5, 1, 0.7, 0.7, 0.5]);
  const lightFam = fontWeights(fam)[0] <= 400 ? fam : 'montserrat';
  return {
    subtitle: { font: lightFam, weight: nearestWeight(lightFam, r.pick([300, 400])), color: '#ffffff', track: 10, lead: 1.0 },
    title: { font: fam, weight: nearestWeight(fam, r.pick([700, 800])), color: '#ffffff', track: fam === 'unbounded' ? -10 : 10, lead: 1.0 },
    number: { font: fam, weight: nearestWeight(fam, 700), color: '#ffffff', track: -10, lead: 1.0 },
    body: { font: lightFam, weight: nearestWeight(lightFam, 500), color: '#ffffff', track: 160, lead: 1.35 },
    side: { font: lightFam, weight: nearestWeight(lightFam, 400), color: '#ffffff', track: 380, lead: 1.2 },
  };
}

function textEl(d, role, x, y, size, align, o = {}) {
  const el = {
    id: `text-${role}`, type: 'text', name: ROLE_LABEL[role], x, y, s: 1, r: o.rot || 0,
    locked: false, hidden: !!o.hidden,
    p: { role, size, align, maxW: o.maxW || 0, split: o.split || 0 },
  };
  d.elements.push(el);
  return el;
}

export function placeText(d, kind, measure) {
  const M = 330;
  const R = S - M;
  const tl = (el) => textLayout(el, d, measure);
  if (kind === 'cornerTopNum') {
    textEl(d, 'number', M, M, 430, 'left');
    const t = textEl(d, 'title', R, 0, 215, 'right', { maxW: 3600 });
    const s = textEl(d, 'subtitle', R, 0, 215, 'right', { maxW: 3600 });
    t.y = S - M - tl(t).box[3];
    s.y = t.y - tl(s).box[3] - 215 * 0.3;
    textEl(d, 'body', R, M + 40, 110, 'right', { hidden: true });
    textEl(d, 'side', R, M, 110, 'left', { rot: 90, hidden: true });
  } else if (kind === 'stacked') {
    d.type.subtitle.track = 0;
    d.type.title.track = 0;
    const s = textEl(d, 'subtitle', M, M, 340, 'left', { split: 4 });
    textEl(d, 'title', M, M + tl(s).box[3] + 340 * 0.3, 340, 'left', { split: 4 });
    textEl(d, 'body', M + 150, S - M - 80, 100, 'left');
    textEl(d, 'number', R, M, 300, 'right', { hidden: true });
    textEl(d, 'side', R, M, 110, 'left', { rot: 90, hidden: true });
    d.marks = { x: M, y: S - M - 85, n: 1, size: 85 };
  } else if (kind === 'center') {
    const s = textEl(d, 'subtitle', 2500, 1850, 190, 'center');
    const t = textEl(d, 'title', 2500, 2120, 700, 'center', { maxW: 4400 });
    d.type.subtitle.track = 400;
    const th = tl(t).box[3];
    t.y = 2500 - th / 2;
    s.y = t.y - 190 - 170;
    textEl(d, 'body', 2500, t.y + th + 230, 120, 'center');
    textEl(d, 'number', 2500, S - M - 200 * 0.72, 200, 'center');
    textEl(d, 'side', R, M, 110, 'left', { rot: 90 });
  } else if (kind === 'bottomLeft') {
    textEl(d, 'number', M, M, 330, 'left');
    textEl(d, 'side', R, M, 110, 'left', { rot: 90 });
    const t = textEl(d, 'title', M, 0, 560, 'left', { maxW: 4300 });
    t.y = S - M - tl(t).box[3];
    textEl(d, 'subtitle', M, t.y - 230 - 130, 230, 'left');
    textEl(d, 'body', R, S - M - 120 * 0.72, 120, 'right', { hidden: true });
  } else if (kind === 'gridTop') {
    textEl(d, 'subtitle', M, M, 200, 'left');
    d.type.subtitle.track = 250;
    textEl(d, 'title', M, M + 200 + 110, 520, 'left', { maxW: 3400 });
    textEl(d, 'number', R, M, 300, 'right');
    textEl(d, 'body', R, M + 300 * 0.72 + 110, 110, 'right');
    textEl(d, 'side', R, 3400, 110, 'left', { rot: 90, hidden: true });
  } else if (kind === 'editorial') {
    textEl(d, 'subtitle', M, M, 150, 'left');
    d.type.subtitle.track = 300;
    textEl(d, 'title', M, M + 330, 620, 'left', { maxW: 2800 });
    d.type.title.lead = 0.98;
    textEl(d, 'number', R, M, 300, 'right');
    const b = textEl(d, 'body', M, 0, 115, 'left', { maxW: 2400 });
    b.y = S - M - tl(b).box[3];
    textEl(d, 'side', R, 3400, 110, 'left', { rot: 90, hidden: true });
  } else {
    // corner (references 1, 2, 3, 4, 6)
    const s = textEl(d, 'subtitle', M, M, 235, 'left', { maxW: 3900 });
    textEl(d, 'title', M, M + tl(s).box[3] + 235 * 0.3, 235, 'left', { maxW: 3900 });
    textEl(d, 'side', R, M, 112, 'left', { rot: 90 });
    const n = textEl(d, 'number', R, 0, 440, 'right');
    const b = textEl(d, 'body', R, 0, 118, 'right');
    b.y = S - M - tl(b).box[3];
    n.y = b.y - 120 - tl(n).box[3];
    d.marks = { x: M, y: S - M - 70, n: 1, size: 70 };
  }
  fitTextToCanvas(d, measure);
}

export function fitTextToCanvas(d, measure) {
  if (!measure) return;
  for (const el of d.elements) {
    if (!isText(el) || !(d.text[el.p.role] || '').length) continue;
    for (let i = 0; i < 30; i++) {
      const b = worldBox(el, d, measure);
      if (b[0] >= 120 && b[2] <= d.W - 120 && b[1] >= 120 && b[3] <= d.H - 120) break;
      el.p.size = Math.round(el.p.size * 0.94);
    }
  }
}

// Shrink one block (typing) until its world box fits a 60 px inset.
export function fitOne(el, d, measure) {
  if (!measure) return;
  for (let i = 0; i < 40; i++) {
    const b = worldBox(el, d, measure);
    if (b[0] >= 60 && b[2] <= d.W - 60 && b[1] >= 60 && b[3] <= d.H - 60) break;
    if (el.p.size <= 30) break;
    el.p.size = Math.max(30, Math.round(el.p.size * 0.95));
  }
}

export function addMarks(d) {
  if (!d.marks) return;
  const m = d.marks;
  const num = parseInt(d.text.number, 10);
  const n = m.n || (isFinite(num) && num > 0 && num < 9 ? num : 1);
  d.elements.push({
    id: 'marks', type: 'marks', name: 'Square marks', x: m.x, y: m.y, s: 1, r: 0,
    locked: false, hidden: false,
    p: { n, size: m.size, gap: m.size * 0.75, vertical: false, cols: [d.type.number.color], slots: ['text'] },
  });
  delete d.marks;
}

// Judge text colour from the artwork behind each block (not just the
// background). `sampler(box)` returns a hex colour; the default samples
// the gradient field at the box centre (DOM-free fallback).
export function applyTextColors(d, sampler) {
  const at = sampler || ((b) => {
    const F = prepField(d);
    return fieldHex(F, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
  });
  for (const role of ROLES) {
    const el = d.elements.find((e) => isText(e) && e.p.role === role);
    if (!el) continue;
    d.type[role].color = textColorsFor(at(worldBox(el, d)))[role];
  }
}

// ---------------------------------------------------------------------------
// Palettes + system choice
// ---------------------------------------------------------------------------

export function palById(id, custom) {
  if (PALETTES[id]) return { id, ...PALETTES[id], c: PALETTES[id].c.slice() };
  const c = (custom || []).find((p) => p.id === id);
  return c ? { ...c, c: c.c.slice() } : { id: 'ultraviolet', ...PALETTES.ultraviolet, c: PALETTES.ultraviolet.c.slice() };
}

export function pickPalette(r, sys, custom, avoid) {
  if (custom && custom.length && r.chance(0.6)) return r.pick(custom).id;
  const toneOk = (id) =>
    sys.tone === 'any' ||
    PALETTES[id].tone === sys.tone ||
    (sys.tone === 'field' && PALETTES[id].tone === 'light' && PALETTES[id].c.length >= 5);
  let pool = r.chance(0.78) ? sys.palettes.slice() : PALETTE_IDS.filter(toneOk);
  if (pool.length > 1) pool = pool.filter((p) => p !== avoid);
  return r.pick(pool);
}

export function systemWeights(primarySys, filter) {
  return SYSTEM_IDS.map((id) => {
    if (filter && filter !== 'mix' && filter !== 'refs') return id === filter ? 1 : 0;
    const ref = REFERENCES.find((x) => x.system === id);
    if (filter === 'refs' && !ref && id !== primarySys) return 0;
    if (id === primarySys) return 3.2;
    return ref ? 1.2 : 0.75;
  });
}

const w0 = (opts) => opts.filter === 'mix' || opts.filter === 'refs' || !opts.filter;

// ---------------------------------------------------------------------------
// generate — deterministic given {seed, system, paletteId, prm, text, prev,
// keep, custom, primarySystem, filter, avoidSystem, measure, sampler}.
// Element ids use Math.random (session-unique only, never rendered), and
// the reference-palette 25% decision is seeded (subRng 'custom') so a
// seed recall reproduces the original design exactly.
// ---------------------------------------------------------------------------

export function generate(opts) {
  const seed = opts.seed >>> 0;
  const r = subRng(seed, 'main');
  let sysId = opts.system;
  if (!sysId) {
    const w = systemWeights(opts.primarySystem || 'orbitRings', opts.filter).map((v, i) =>
      SYSTEM_IDS[i] === opts.avoidSystem && w0(opts) ? v * 0.05 : v,
    );
    sysId = w.some((v) => v > 0) ? r.weighted(SYSTEM_IDS, w) : 'orbitRings';
  }
  const sys = SYSTEMS[sysId];
  const prev = opts.prev;
  const keep = opts.keep || {};
  // Seeded equivalent of the artifact's unseeded 25% reference-palette draw.
  const customPool = (opts.custom || []).length && subRng(seed, 'custom').chance(0.25)
    ? opts.custom
    : [];
  const palId =
    opts.paletteId ||
    (keep.palette && prev ? prev.palId : pickPalette(subRng(seed, 'pal'), sys, customPool, prev && prev.palId));
  const pal =
    keep.palette && prev && !opts.paletteId
      ? { ...prev.pal, c: prev.pal.c.slice() }
      : palById(palId, opts.custom);
  const d = {
    v: 1, W: S, H: S, seed, system: sysId, palId, pal,
    bg: keep.palette && prev && !opts.paletteId ? prev.bg : pal.bg,
    blend: 'normal',
    fieldRes: (prev && prev.fieldRes) || 250,
    arrangement: '', layout: '',
    text: { ...DEFAULT_TEXT, ...(opts.text || {}) },
    type: keep.fonts && prev ? JSON.parse(JSON.stringify(prev.type)) : pickType(subRng(seed, 'type')),
    prm: { ...DEFAULT_PRM, ...(opts.prm || {}) },
    elements: [],
  };
  const ctx = mkCtx(d, subRng(seed, 'art'));
  d.arrangement = sys.build(ctx) || '';
  d.layout = subRng(seed, 'layout').pick(sys.layouts);
  if (keep.textLayout && prev && prev.elements.some(isText)) {
    for (const el of prev.elements) if (isText(el)) d.elements.push(JSON.parse(JSON.stringify(el)));
    const pm = prev.elements.find((e) => e.type === 'marks');
    if (pm) d.elements.push(JSON.parse(JSON.stringify(pm)));
    if (!keep.fonts) {
      for (const role of ROLES) {
        d.type[role].track = prev.type[role].track;
        d.type[role].lead = prev.type[role].lead;
      }
    }
  } else {
    placeText(d, d.layout, opts.measure);
  }
  if (!(keep.palette && keep.fonts && prev)) applyTextColors(d, opts.sampler);
  else for (const role of ROLES) d.type[role].color = prev.type[role].color;
  addMarks(d);
  for (const el of d.elements) if (el.type === 'marks') recolorEl(d, el);
  // Locked elements from the previous design stay exactly as they were.
  if (prev) {
    prev.elements.forEach((el, idx) => {
      if (!el.locked) return;
      const copy = JSON.parse(JSON.stringify(el));
      if (isText(el) || el.type === 'marks') {
        const i = d.elements.findIndex((e) => e.id === el.id);
        if (i >= 0) d.elements[i] = copy;
        else d.elements.push(copy);
        if (isText(el)) d.type[el.p.role] = JSON.parse(JSON.stringify(prev.type[el.p.role]));
      } else {
        const clash = d.elements.find((e) => e.id === el.id);
        if (clash) clash.id = uid();
        d.elements.splice(Math.min(idx, d.elements.filter((e) => !isText(e)).length), 0, copy);
      }
    });
  }
  orderTextOnTop(d);
  return d;
}

export function orderTextOnTop(d) {
  const art = d.elements.filter((e) => !isText(e) && e.type !== 'marks');
  const marks = d.elements.filter((e) => e.type === 'marks');
  const txt = d.elements.filter(isText);
  d.elements = [...art, ...marks, ...txt];
}

// Apply a palette to the current design: unlocked elements and text follow
// the palette slots; text colours are re-derived from the artwork.
export function applyPalette(d, pal, keepBg, sampler) {
  d.pal = { ...pal, c: pal.c.slice() };
  d.palId = pal.id;
  if (!keepBg) d.bg = pal.bg;
  for (const el of d.elements) if (!el.locked && !isText(el)) recolorEl(d, el);
  const at = sampler || ((b) => {
    const F = prepField(d);
    return fieldHex(F, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
  });
  for (const role of ROLES) {
    const el = d.elements.find((e) => isText(e) && e.p.role === role);
    if (el && el.locked) continue;
    const b = el ? worldBox(el, d) : [2500, 2500, 2500, 2500];
    d.type[role].color = textColorsFor(at(b))[role];
  }
  for (const el of d.elements) if (el.type === 'marks' && !el.locked) recolorEl(d, el);
}

// ---------------------------------------------------------------------------
// Uniqueness — signature + 24x24 cosine-similarity fingerprint.
// fingerprintFromRGB takes a flat RGB array (24*24*3) rendered by the
// caller (canvas in the browser), so this module stays DOM-free.
// ---------------------------------------------------------------------------

export const designSignature = (d) => [d.system, d.palId, d.layout, d.arrangement].join('|');

export function fingerprintFromRGB(rgb) {
  const v = new Float32Array(rgb.length);
  let m = 0;
  for (let i = 0; i < rgb.length; i++) {
    v[i] = rgb[i];
    m += rgb[i];
  }
  m /= v.length;
  let n = 0;
  for (let i = 0; i < v.length; i++) {
    v[i] -= m;
    n += v[i] * v[i];
  }
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}

export const simOf = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

// ---------------------------------------------------------------------------
// Reference-image analysis — k-means over downscaled pixels (pure).
// `px` is a Uint8ClampedArray of RGBA pixels, N x N. The image itself is
// never placed in the artwork; only its palette/tone/system are derived.
// ---------------------------------------------------------------------------

export function analyzePixels(px, N) {
  const pts = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      pts.push([px[o], px[o + 1], px[o + 2]]);
    }
  }
  const dist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
  const kmeans = (P, K) => {
    const sorted = P.slice().sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
    let cen = Array.from({ length: K }, (_, i) => sorted[Math.floor(((i + 0.5) / K) * sorted.length)].slice());
    let cnt = [];
    for (let it = 0; it < 10; it++) {
      const sum = cen.map(() => [0, 0, 0]);
      cnt = cen.map(() => 0);
      for (const p of P) {
        let bi = 0;
        let bd = 1e9;
        cen.forEach((q, i) => {
          const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
          if (dd < bd) {
            bd = dd;
            bi = i;
          }
        });
        sum[bi][0] += p[0];
        sum[bi][1] += p[1];
        sum[bi][2] += p[2];
        cnt[bi]++;
      }
      const cntNow = cnt;
      const sumNow = sum;
      cen = cen.map((q, i) => (cntNow[i] ? sumNow[i].map((v) => v / cntNow[i]) : q));
    }
    return { cen, cnt };
  };
  const k1 = kmeans(pts, 6);
  const big = k1.cnt.indexOf(Math.max(...k1.cnt));
  const bgc = k1.cen[big].map(Math.round);
  const bg = rgbToHex(...bgc);
  let acc = pts.filter(
    (p) =>
      dist(p, bgc) > 60 &&
      rgbToHsl(...p)[1] > 0.3 &&
      rgbToHsl(...p)[2] > 0.12 &&
      rgbToHsl(...p)[2] < 0.92,
  );
  if (acc.length < pts.length * 0.03) acc = pts.filter((p) => dist(p, bgc) > 60);
  const k2 = acc.length >= 8 ? kmeans(acc, 7) : { cen: [], cnt: [] };
  let cand = k2.cen
    .map((q, i) => ({ hex: rgbToHex(...q), n: k2.cnt[i], sat: rgbToHsl(...q)[1], q }))
    .filter((x) => x.n > 0);
  const score = (x) => x.n * (0.3 + x.sat) * (0.35 + rgbToHsl(...x.q)[2]);
  cand.sort((a, b) => score(b) - score(a));
  const uniq = [];
  for (const x of cand) if (!uniq.some((u) => dist(u.q, x.q) < 45)) uniq.push(x);
  cand = uniq;
  let colors = cand.map((x) => x.hex);
  if (!colors.length) colors = [lum(bg) < 0.4 ? '#9b87ff' : '#3a3aff'];
  while (colors.length < 5) {
    const base = colors[colors.length % Math.max(1, cand.length) || 0];
    const [h, s0, l] = rgbToHsl(...hexToRgb(base));
    colors.push(hslToHex(h + 0.06 * colors.length, s0, clamp(l + (colors.length % 2 ? 0.18 : -0.15), 0.15, 0.85)));
  }
  colors = colors.slice(0, 6);
  const [, bs, bl] = rgbToHsl(...bgc);
  const tone = bl < 0.3 ? 'dark' : bs > 0.35 && bl < 0.8 ? 'field' : 'light';
  const hues = new Set(cand.filter((x) => x.sat > 0.35).map((x) => Math.round(rgbToHsl(...x.q)[0] * 6) % 6)).size;
  const system = tone === 'dark' ? (hues >= 4 ? 'rainbowLoop' : 'orbitRings') : tone === 'field' ? 'prismField' : hues >= 4 ? 'stripes' : 'softBlob';
  return { bg, colors, tone, system };
}

// ---------------------------------------------------------------------------
// Live validation checks (same 8 checks as the artifact, in order).
// ctx: { measure, uniqueCount, backdrop(box) -> [hex, ...] | null }.
// The contrast check needs a backdrop sampler (canvas render of the
// artwork without text); without one it reports "not measured" as a pass.
// ---------------------------------------------------------------------------

export function checkDesign(d, ctx = {}) {
  const { measure, uniqueCount = 0, backdrop = null } = ctx;
  const out = [];
  out.push({ ok: d.W === 5000 && d.H === 5000, t: `Canvas ${d.W} × ${d.H} px, background runs edge to edge (no safe margins)` });
  const bleed = artEls(d).filter((el) => {
    const b = worldBox(el, d, measure);
    return b[0] <= 0 || b[1] <= 0 || b[2] >= d.W || b[3] >= d.H;
  }).length;
  out.push({ ok: true, t: bleed ? `${bleed} graphic element${bleed > 1 ? 's' : ''} intentionally bleed off the edge` : 'All graphics sit inside the canvas' });
  const texts = visibleText(d);
  const boxes = [];
  const clipped = [];
  const miss = new Set();
  const low = [];
  for (const el of texts) {
    const L = measure ? textLayout(el, d, measure) : null;
    const m = elMatrix(el);
    const ink = L ? L.ink : [-50, -50, 50, 50];
    const q = [
      [ink[0], ink[1]], [ink[2], ink[1]], [ink[2], ink[3]], [ink[0], ink[3]],
    ].map((p) => applyM(m, p[0], p[1]));
    const b = [
      Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])),
      Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1])),
    ];
    boxes.push({ el, b });
    if (b[0] < 0 || b[1] < 0 || b[2] > d.W || b[3] > d.H) clipped.push(ROLE_LABEL[el.p.role]);
    if (L) L.missing.forEach((ch) => miss.add(ch));
    if (backdrop) {
      const under = backdrop(b) || [];
      const tc = d.type[el.p.role].color;
      const poor = under.filter((c) => contrastRatio(c, tc) < 2).length;
      if (under.length && poor / under.length > 0.35) low.push(ROLE_LABEL[el.p.role]);
    }
  }
  out.push(clipped.length
    ? { ok: false, t: `Text clipped by the canvas edge: ${clipped.join(', ')}` }
    : { ok: true, t: 'All text fits inside the canvas (no clipping)' });
  const hits = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].b;
      const b = boxes[j].b;
      if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) {
        hits.push(`${ROLE_LABEL[boxes[i].el.p.role]} / ${ROLE_LABEL[boxes[j].el.p.role]}`);
      }
    }
  }
  out.push(hits.length
    ? { ok: false, t: `Text blocks overlap: ${hits.join(', ')}` }
    : { ok: true, t: 'No text collisions' });
  out.push(miss.size
    ? { ok: false, t: `Characters not in the chosen font: ${[...miss].join(' ')} — pick another font` }
    : { ok: true, t: 'Every character is available in its font' });
  out.push(backdrop
    ? low.length
      ? { ok: false, t: `Low contrast against the artwork behind: ${low.join(', ')} — move it or change its colour` }
      : { ok: true, t: 'Text is readable against the artwork behind it' }
    : { ok: true, t: 'Text contrast not measured (no preview render)' });
  const locked = d.elements.filter((e) => e.locked).length;
  if (locked) out.push({ ok: true, t: `${locked} locked element${locked > 1 ? 's' : ''} will stay unchanged on Random Design` });
  out.push({ ok: true, t: `${uniqueCount} unique design${uniqueCount === 1 ? '' : 's'} this session; repeats and near-duplicates are skipped` });
  return out;
}

// ---------------------------------------------------------------------------
// EPS — genuine PostScript Level 2, artboard = canvas size in points.
// opt: { outline (default true), title, measure, outlineProvider }.
// outlineProvider: { unitsPerEm(file), glyph(file, ch) -> {adv, cmds} | null }
//   where cmds are M/L/C/Z commands in font units, y already negated
//   (design y-down, like opentype's glyph.path.commands after conversion).
// Lines that cannot be outlined fall back to live text with a note.
// ---------------------------------------------------------------------------

const N2 = (v) => {
  const r = Math.round(v * 100) / 100;
  return (Object.is(r, -0) ? 0 : r).toString();
};

const PSRGB = (hex) =>
  hexToRgb(hex)
    .map((v) => (Math.round((v / 255) * 10000) / 10000).toString())
    .join(' ');

function psString(s) {
  return '(' + s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)') + ')';
}

// Positioned glyph outlines for one text element: [{cmds}] in element-local
// coordinates, in the same order as textLayout's live lines (so the live
// path's glyph index stays aligned).
export function layoutGlyphOutlines(el, d, measure, outlineProvider) {
  const L = textLayout(el, d, measure);
  const out = [];
  if (!outlineProvider) return { layout: L, glyphs: out };
  const sc = L.size / outlineProvider.unitsPerEm(L.file);
  for (const ln of L.live) {
    let x = ln.x;
    for (const ch of ln.str) {
      const g = outlineProvider.glyph(L.file, ch);
      if (g && g.cmds.length) {
        const xNow = x;
        out.push(
          g.cmds.map((c) => {
            const o = [c[0]];
            for (let q = 1; q < c.length; q += 2) o.push(xNow + c[q] * sc, ln.y + c[q + 1] * sc);
            return o;
          }),
        );
      }
      x += (g ? g.adv : 0) * sc + L.trackPx;
    }
  }
  return { layout: L, glyphs: out };
}

export function buildEPS(d, opt = {}) {
  const W = d.W;
  const H = d.H;
  const outline = opt.outline !== false;
  const measure = opt.measure;
  const provider = opt.outlineProvider || null;
  const out = [];
  const fonts = new Set();
  const notes = new Set();
  let st = {};
  const reset = () => {
    st = { col: null, w: null, J: null, j: null, dash: null };
  };
  reset();
  const setCol = (hex) => {
    if (st.col !== hex) {
      out.push(`${PSRGB(hex)} rg`);
      st.col = hex;
    }
  };
  const P = (m, x, y) => {
    const q = m ? applyM(m, x, y) : [x, y];
    return `${N2(q[0])} ${N2(H - q[1])}`;
  };
  const path = (cmds, m) => {
    const o = [];
    for (const c of cmds) {
      o.push(
        c[0] === 'M' ? `${P(m, c[1], c[2])} m`
        : c[0] === 'L' ? `${P(m, c[1], c[2])} l`
        : c[0] === 'C' ? `${P(m, c[1], c[2])} ${P(m, c[3], c[4])} ${P(m, c[5], c[6])} c`
        : 'h',
      );
    }
    return o.join('\n');
  };
  const prim = (pr, m, sc) => {
    if (pr.fill) {
      setCol(pr.fill);
      out.push(path(pr.d, m), 'f');
    }
    if (pr.stroke) {
      setCol(pr.stroke);
      const w = N2(pr.lw * sc);
      const J = pr.cap === 'round' ? 1 : pr.cap === 'square' ? 2 : 0;
      const j = (pr.join || 'round') === 'round' ? 1 : 0;
      const dash = `[${(pr.dash || []).map((v) => N2(v * sc)).join(' ')}] 0`;
      const ops = [];
      if (st.w !== w) { ops.push(`${w} w`); st.w = w; }
      if (st.J !== J) { ops.push(`${J} J`); st.J = J; }
      if (st.j !== j) { ops.push(`${j} j`); st.j = j; }
      if (st.dash !== dash) { ops.push(`${dash} d`); st.dash = dash; }
      if (ops.length) out.push(ops.join(' '));
      out.push(path(pr.d, m), 's');
    }
  };
  out.push('gsave', `0 0 m ${W} 0 l ${W} ${H} l 0 ${H} l h clip newpath`);
  out.push('% Background');
  setCol(d.bg);
  out.push(`0 0 ${W} ${H} R`);
  const fld = renderField(d);
  if (fld) {
    out.push(`% Gradient field: ${fld.runs.length} vector tiles`);
    for (const r of fld.runs) {
      const w = r[2] + (r[0] + r[2] < W ? 1 : 0);
      const h = r[3] + (r[1] + r[3] < H ? 1 : 0);
      setCol(r[4]);
      out.push(`${N2(r[0])} ${N2(H - r[1] - h)} ${N2(w)} ${N2(h)} R`);
    }
  }
  const ctx = makeCtx(d);
  for (const el of artEls(d)) {
    if (el.type === 'glow') continue;
    out.push(`% Element: ${el.name || el.type} [${el.id}]`);
    const m = elMatrix(el);
    for (const pr of elPrims(el, d, ctx)) prim(pr, m, el.s);
  }
  out.push('% Text');
  for (const el of visibleText(d)) {
    const col = d.type[el.p.role].color;
    const m = elMatrix(el);
    if (!measure) {
      notes.add('Text was skipped: no font metrics were available.');
      continue;
    }
    if (outline && provider) {
      const { glyphs } = layoutGlyphOutlines(el, d, measure, provider);
      out.push(`% Text (outlined): ${ROLE_LABEL[el.p.role]}`);
      for (const g of glyphs) prim({ d: g, fill: col }, m, el.s);
      continue;
    }
    const L = textLayout(el, d, measure);
    out.push(`% Text (live): ${ROLE_LABEL[el.p.role]}`);
    const { glyphs } = provider ? layoutGlyphOutlines(el, d, measure, provider) : { glyphs: [] };
    let gi = 0;
    for (const ln of L.live) {
      const nGlyphs = [...ln.str].filter((ch) => ch !== ' ').length;
      if (/^[\x20-\x7e]*$/.test(ln.str)) {
        if (ln.str.trim().length) {
          fonts.add(L.ps);
          setCol(col);
          const q = applyM(m, ln.x, ln.y);
          out.push(`/${L.ps} findfont ${N2(L.size)} scalefont setfont`);
          out.push(
            `gsave ${N2(q[0])} ${N2(H - q[1])} translate ${N2(-el.r)} rotate ${N2(el.s)} dup scale 0 0 moveto ${N2(L.trackPx)} 0 ${psString(ln.str)} ashow grestore`,
          );
        }
      } else {
        notes.add('A line with accented or special characters was outlined so it keeps its exact shape.');
        for (let i = 0; i < nGlyphs && gi + i < glyphs.length; i++) prim({ d: glyphs[gi + i], fill: col }, m, el.s);
      }
      gi += nGlyphs;
    }
  }
  out.push('grestore');
  const head = [
    '%!PS-Adobe-3.0 EPSF-3.0',
    '%%Creator: Orbit Poster Studio',
    `%%Title: ${(opt.title || 'Artwork').replace(/[^\x20-\x7e]/g, '')} ${W}x${H}`,
    `%%CreationDate: ${new Date().toISOString()}`,
    `%%BoundingBox: 0 0 ${W} ${H}`,
    `%%HiResBoundingBox: 0.0000 0.0000 ${W}.0000 ${H}.0000`,
    '%%DocumentData: Clean7Bit',
    '%%LanguageLevel: 2',
    '%%Pages: 1',
    ...(fonts.size ? [`%%DocumentNeededResources: ${[...fonts].map((f) => `font ${f}`).join('\n%%+ ')}`] : []),
    '%%EndComments',
    '%%BeginProlog',
    '/OPS 24 dict def OPS begin',
    '/m {moveto} bind def /l {lineto} bind def /c {curveto} bind def /h {closepath} bind def',
    '/f {fill} bind def /s {stroke} bind def /rg {setrgbcolor} bind def /w {setlinewidth} bind def',
    '/J {setlinecap} bind def /j {setlinejoin} bind def /d {setdash} bind def',
    '/R {4 -2 roll moveto dup 0 exch rlineto exch 0 rlineto neg 0 exch rlineto closepath fill} bind def',
    'end',
    '%%EndProlog',
    '%%Page: 1 1',
    'OPS begin',
  ];
  const tail = ['end', 'showpage', '%%Trailer', '%%EOF', ''];
  return { text: head.concat(out, tail).join('\n'), notes: [...notes], fonts: [...fonts] };
}

export function validateEPS(txt, W, H) {
  const errs = [];
  if (!txt.startsWith('%!PS-Adobe-3.0 EPSF-3.0\n')) errs.push('missing EPSF header');
  if (!txt.includes(`\n%%BoundingBox: 0 0 ${W} ${H}\n`)) errs.push(`bounding box does not match the ${W} × ${H} artboard`);
  if (!/%%EOF\s*$/.test(txt)) errs.push('missing end-of-file marker');
  const gs = (txt.match(/\bgsave\b/g) || []).length;
  const gr = (txt.match(/\bgrestore\b/g) || []).length;
  if (gs !== gr) errs.push('unbalanced graphics state');
  if (/\b(NaN|Infinity|undefined|null)\b/.test(txt)) errs.push('invalid number in output');
  let nonAscii = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt.charCodeAt(i);
    if (!((c >= 0x20 && c <= 0x7e) || c === 0x09 || c === 0x0a || c === 0x0d)) { nonAscii = true; break; }
  }
  if (nonAscii) errs.push('non-ASCII bytes in file');
  if (txt.split('\n').some((l) => l.length > 255)) errs.push('line longer than 255 characters');
  return {
    ok: !errs.length,
    errs,
    paths: (txt.match(/\n[fs]\n/g) || []).length + (txt.match(/ R\n/g) || []).length,
  };
}

// ---------------------------------------------------------------------------
// JPG — tagging (pure byte transforms; the raster itself comes from the
// browser canvas at 5000x5000, quality 1.0, via the component).
// ---------------------------------------------------------------------------

export const JPG_EXPORT = { w: 5000, h: 5000, quality: 1.0, dpi: 300 };

export function jpegInfo(u8) {
  if (u8[0] !== 0xff || u8[1] !== 0xd8) return null;
  let i = 2;
  let icc = false;
  let dpi = null;
  while (i < u8.length - 9) {
    if (u8[i] !== 0xff) {
      i++;
      continue;
    }
    const mk = u8[i + 1];
    const len = (u8[i + 2] << 8) | u8[i + 3];
    if (mk === 0xe2 && String.fromCharCode(...u8.slice(i + 4, i + 15)) === 'ICC_PROFILE') icc = true;
    if (mk === 0xe0 && String.fromCharCode(...u8.slice(i + 4, i + 8)) === 'JFIF') {
      dpi = u8[i + 11] === 1 ? (u8[i + 12] << 8) | u8[i + 13] : null;
    }
    if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) {
      return { h: (u8[i + 5] << 8) | u8[i + 6], w: (u8[i + 7] << 8) | u8[i + 8], comps: u8[i + 9], icc, dpi };
    }
    i += 2 + len;
  }
  return null;
}

// Minimal sRGB ICC profile, built programmatically (no copied profile
// bytes): v2 header, D50 white point, sRGB D50 primaries, and 256-entry
// sRGB EOTF tone curves. ~2 KB.
export function buildSRGBICC() {
  const s15 = (v) => Math.round(v * 65536);
  const tagData = [];
  const push = (...bytes) => {
    for (const b of bytes) tagData.push(b & 255);
  };
  const pushU32 = (v) => push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  const pushU16 = (v) => push((v >>> 8) & 255, v & 255);
  const pushS15 = (v) => pushU32(s15(v) >>> 0);
  const pushStr = (s) => {
    for (let i = 0; i < s.length; i++) push(s.charCodeAt(i));
  };
  // desc (textDescriptionType, ASCII only + empty unicode/scriptcode)
  const descStart = tagData.length;
  pushStr('desc');
  pushU32(0);
  pushU32(18);
  pushStr('sRGB IEC61966-2.1');
  push(0);
  pushU32(0);
  pushU16(0);
  push(0);
  for (let i = 0; i < 67; i++) push(0);
  // wtpt + primaries (XYZ, D50)
  const xyz = (x, y, z) => {
    const at = tagData.length;
    pushStr('XYZ ');
    pushU32(0);
    pushS15(x);
    pushS15(y);
    pushS15(z);
    return at;
  };
  const wtptStart = xyz(0.9642, 1.0, 0.8249);
  const rXYZStart = xyz(0.4360657, 0.2224884, 0.0139160);
  const gXYZStart = xyz(0.3851476, 0.7168732, 0.0970767);
  const bXYZStart = xyz(0.1430661, 0.0606072, 0.7140964);
  // TRC curves (256-entry sRGB EOTF tables)
  const curve = () => {
    const at = tagData.length;
    pushStr('curv');
    pushU32(0);
    pushU32(256);
    for (let i = 0; i < 256; i++) {
      const v = i / 255;
      const lin = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      pushU16(Math.round(lin * 65535));
    }
    return at;
  };
  const rTRCStart = curve();
  const gTRCStart = curve();
  const bTRCStart = curve();
  const dataLen = tagData.length;
  const headerLen = 128 + 4 + 9 * 12;
  const total = headerLen + dataLen;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, total);
  const setStr = (off, s) => {
    for (let i = 0; i < 4; i++) out[off + i] = s.charCodeAt(i);
  };
  setStr(4, 'mntr');
  dv.setUint32(8, 0x02100000);
  setStr(12, 'acsp');
  setStr(16, 'RGB ');
  setStr(20, 'XYZ ');
  // creation date: 2026-01-01 (fixed; the profile content never changes)
  dv.setUint16(24, 2026);
  dv.setUint16(26, 1);
  dv.setUint16(28, 1);
  setStr(32, 'acsp');
  setStr(36, 'CSV ');
  setStr(40, '    ');
  dv.setUint32(64, 0); // rendering intent: perceptual
  dv.setUint32(68, s15(0.9642));
  dv.setUint32(72, s15(1.0));
  dv.setUint32(76, s15(0.8249));
  setStr(80, 'CSV ');
  // tag table
  dv.setUint32(128, 9);
  const entries = [
    ['desc', descStart, 104],
    ['wtpt', wtptStart, 20],
    ['rXYZ', rXYZStart, 20],
    ['gXYZ', gXYZStart, 20],
    ['bXYZ', bXYZStart, 20],
    ['rTRC', rTRCStart, 524],
    ['gTRC', gTRCStart, 524],
    ['bTRC', bTRCStart, 524],
    ['cprt', descStart, 100], // placeholder replaced below
  ];
  // cprt shares the desc payload shape; give it its own copy instead.
  const cprtStart = tagData.length;
  const cprt = [];
  const cpush = (...bytes) => {
    for (const b of bytes) cprt.push(b & 255);
  };
  const cpushU32 = (v) => cpush((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  const cpushU16 = (v) => cpush((v >>> 8) & 255, v & 255);
  const cpushStr = (s) => {
    for (let i = 0; i < s.length; i++) cpush(s.charCodeAt(i));
  };
  cpushStr('desc');
  cpushU32(0);
  cpushU32(13);
  cpushStr('Public domain');
  cpush(0);
  cpushU32(0);
  cpushU16(0);
  cpush(0);
  for (let i = 0; i < 67; i++) cpush(0);
  entries[8] = ['cprt', cprtStart, cprt.length];
  const finalTotal = headerLen + dataLen + cprt.length;
  const final = new Uint8Array(finalTotal);
  final.set(out.subarray(0, headerLen), 0);
  final.set(tagData, headerLen);
  final.set(cprt, headerLen + dataLen);
  const fdv = new DataView(final.buffer);
  fdv.setUint32(0, finalTotal);
  entries.forEach(([sig, off, len], i) => {
    const o = 132 + i * 12;
    for (let j = 0; j < 4; j++) final[o + j] = sig.charCodeAt(j);
    fdv.setUint32(o + 4, headerLen + off);
    fdv.setUint32(o + 8, len);
  });
  return final;
}

// Rewrite the JFIF density to 300 dpi and insert the sRGB ICC profile
// (unless one is already present). Pure bytes in, pure bytes out.
export function tagJPEGBytes(u8) {
  const icc = buildSRGBICC();
  const info = jpegInfo(u8.slice(0, 65536));
  let wroteICC = !!(info && info.icc);
  const parts = [];
  let total = 0;
  const pushPart = (p) => {
    parts.push(p);
    total += p.length;
  };
  pushPart(u8.slice(0, 2));
  const app2 = () => {
    const id = new TextEncoder().encode('ICC_PROFILE\0');
    const len = 2 + id.length + 2 + icc.length;
    const seg = new Uint8Array(2 + len);
    seg.set([0xff, 0xe2, len >> 8, len & 255]);
    seg.set(id, 4);
    seg[4 + id.length] = 1;
    seg[5 + id.length] = 1;
    seg.set(icc, 6 + id.length);
    return seg;
  };
  let i = 2;
  while (i < u8.length) {
    if (i + 3 >= u8.length) {
      pushPart(u8.slice(i));
      break;
    }
    const mk = u8[i + 1];
    const len = (u8[i + 2] << 8) | u8[i + 3];
    if (mk === 0xe0) {
      const seg = u8.slice(i, i + 2 + len);
      if (String.fromCharCode(...seg.slice(4, 8)) === 'JFIF') {
        seg[11] = 1;
        seg[12] = 300 >> 8;
        seg[13] = 300 & 255;
        seg[14] = 300 >> 8;
        seg[15] = 300 & 255;
      }
      pushPart(seg);
      i += 2 + len;
      continue;
    }
    if (!wroteICC) {
      pushPart(app2());
      wroteICC = true;
    }
    pushPart(u8.slice(i));
    break;
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ---------------------------------------------------------------------------
// TrueType outline parser — the EPS text-to-outlines path.
//
// Parses a TTF ArrayBuffer (no dependency, no DOM): cmap format 4 / 12,
// loca (short/long), glyf simple + composite glyphs, hmtx advances,
// OS/2 sCapHeight, name-table PostScript name. Quadratic outlines are
// converted to cubic (the same Q->C conversion the artifact's glyphCmds
// does) and y is negated to the design's y-down convention, in font units.
// Variable fonts outline at their default instance (gvar deltas are not
// applied) — see REPORT-ORBIT-POSTER-STUDIO.md.
// ---------------------------------------------------------------------------

export function parseTTF(input) {
  const buf = input instanceof Uint8Array ? input : new Uint8Array(input);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const u16 = (o) => dv.getUint16(o, false);
  const i16 = (o) => dv.getInt16(o, false);
  const u32 = (o) => dv.getUint32(o, false);
  const tag = (o) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
  if (buf.length < 12) throw new Error('Not a font file (too short)');
  const numTables = u16(4);
  const tables = {};
  for (let i = 0; i < numTables; i++) {
    const o = 12 + i * 16;
    tables[tag(o)] = { offset: u32(o + 8), length: u32(o + 12) };
  }
  const need = ['head', 'maxp', 'hhea', 'hmtx', 'loca', 'glyf', 'cmap'];
  for (const t of need) if (!tables[t]) throw new Error(`TTF is missing the ${t} table`);
  const unitsPerEm = u16(tables.head.offset + 18);
  const indexToLocFormat = i16(tables.head.offset + 50);
  const numGlyphs = u16(tables.maxp.offset + 4);
  const numberOfHmetrics = u16(tables.hhea.offset + 34);
  const ascender = i16(tables.hhea.offset + 4);

  // ---- cmap: prefer format 12, else format 4 -------------------------
  const cmapBase = tables.cmap.offset;
  const numSub = u16(cmapBase + 2);
  let fmt4 = null;
  let fmt12 = null;
  for (let i = 0; i < numSub; i++) {
    const o = cmapBase + 4 + i * 8;
    const platform = u16(o);
    const encoding = u16(o + 2);
    const subOff = cmapBase + u32(o + 4);
    const format = u16(subOff);
    if (format === 12) fmt12 = subOff;
    else if (format === 4 && !fmt4) fmt4 = subOff;
    void platform;
    void encoding;
  }
  const glyphIndex = (code) => {
    if (fmt12 !== null) {
      const nGroups = u32(fmt12 + 12);
      let lo = 0;
      let hi = nGroups - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const o = fmt12 + 16 + mid * 12;
        const start = u32(o);
        const end = u32(o + 4);
        if (code < start) hi = mid - 1;
        else if (code > end) lo = mid + 1;
        else return u32(o + 8) + (code - start);
      }
      return 0;
    }
    if (fmt4 !== null) {
      const segCount = u16(fmt4 + 6) / 2;
      const endBase = fmt4 + 14;
      const startBase = endBase + segCount * 2 + 2;
      const deltaBase = startBase + segCount * 2;
      const rangeBase = deltaBase + segCount * 2;
      for (let i = 0; i < segCount; i++) {
        const end = u16(endBase + i * 2);
        const start = u16(startBase + i * 2);
        if (code < start || code > end) continue;
        const delta = i16(deltaBase + i * 2);
        const rangeOff = u16(rangeBase + i * 2);
        if (rangeOff === 0) return (code + delta) & 0xffff;
        const addr = rangeBase + i * 2 + rangeOff + (code - start) * 2;
        const g = u16(addr);
        return g ? (g + delta) & 0xffff : 0;
      }
      return 0;
    }
    return 0;
  };

  // ---- loca / glyf ------------------------------------------------------
  const locaBase = tables.loca.offset;
  const glyfBase = tables.glyf.offset;
  const glyphOffset = (gi) => {
    if (indexToLocFormat === 0) return [u16(locaBase + gi * 2) * 2, u16(locaBase + (gi + 1) * 2) * 2];
    return [u32(locaBase + gi * 4), u32(locaBase + (gi + 1) * 4)];
  };

  const advanceWidth = (gi) => {
    if (gi < numberOfHmetrics) return u16(tables.hmtx.offset + gi * 4);
    return u16(tables.hmtx.offset + (numberOfHmetrics - 1) * 4);
  };

  // Convert one contour's points to M/L/C/Z commands (font units, y down).
  // pts: [{x, y, on}] in font units, y up.
  const contourCmds = (pts) => {
    const out = [];
    if (!pts.length) return out;
    // Find a starting on-curve point (or the midpoint between the last
    // and first points when the contour starts off-curve).
    let startIdx = pts.findIndex((p) => p.on);
    let sx;
    let sy;
    if (startIdx === -1) {
      const a = pts[pts.length - 1];
      const b = pts[0];
      sx = (a.x + b.x) / 2;
      sy = (a.y + b.y) / 2;
      startIdx = 0;
    } else {
      sx = pts[startIdx].x;
      sy = pts[startIdx].y;
    }
    out.push(['M', sx, -sy]);
    let cx = sx;
    let cy = sy;
    const n = pts.length;
    for (let k = 0; k < n; k++) {
      const p = pts[(startIdx + k) % n];
      if (p.on) {
        if (p.x !== cx || p.y !== cy) {
          out.push(['L', p.x, -p.y]);
          cx = p.x;
          cy = p.y;
        }
      } else {
        const nxt = pts[(startIdx + k + 1) % n];
        const ex = nxt.on ? nxt.x : (p.x + nxt.x) / 2;
        const ey = nxt.on ? nxt.y : (p.y + nxt.y) / 2;
        out.push([
          'C',
          cx + (2 / 3) * (p.x - cx), -(cy + (2 / 3) * (p.y - cy)),
          ex + (2 / 3) * (p.x - ex), -(ey + (2 / 3) * (p.y - ey)),
          ex, -ey,
        ]);
        cx = ex;
        cy = ey;
        if (!nxt.on) k++;
      }
    }
    out.push(['Z']);
    return out;
  };

  const readGlyph = (gi, depth) => {
    if (depth > 4 || gi >= numGlyphs) return [];
    const [o0, o1] = glyphOffset(gi);
    if (o1 <= o0) return [];
    const base = glyfBase + o0;
    const numContours = i16(base);
    if (numContours >= 0) {
      const endPts = [];
      for (let i = 0; i < numContours; i++) endPts.push(u16(base + 10 + i * 2));
      const numPts = numContours ? endPts[numContours - 1] + 1 : 0;
      let p = base + 10 + numContours * 2;
      const instrLen = u16(p);
      p += 2 + instrLen;
      const flags = [];
      while (flags.length < numPts) {
        const f = buf[p++];
        flags.push(f);
        if (f & 0x08) {
          const rep = buf[p++];
          for (let i = 0; i < rep; i++) flags.push(f);
        }
      }
      const xs = [];
      let x = 0;
      for (let i = 0; i < numPts; i++) {
        const f = flags[i];
        if (f & 0x02) {
          const d = buf[p++];
          x += f & 0x10 ? d : -d;
        } else if (!(f & 0x10)) {
          x += i16(p);
          p += 2;
        }
        xs.push(x);
      }
      const ys = [];
      let y = 0;
      for (let i = 0; i < numPts; i++) {
        const f = flags[i];
        if (f & 0x04) {
          const d = buf[p++];
          y += f & 0x20 ? d : -d;
        } else if (!(f & 0x20)) {
          y += i16(p);
          p += 2;
        }
        ys.push(y);
      }
      const cmds = [];
      let start = 0;
      for (const end of endPts) {
        const contour = [];
        for (let i = start; i <= end; i++) {
          contour.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 0x01) });
        }
        cmds.push(...contourCmds(contour));
        start = end + 1;
      }
      return cmds;
    }
    // Composite glyph.
    let p = base + 10;
    const out = [];
    for (;;) {
      const flags = u16(p);
      const compGi = u16(p + 2);
      p += 4;
      let arg1;
      let arg2;
      if (flags & 0x0001) {
        arg1 = i16(p);
        arg2 = i16(p + 2);
        p += 4;
      } else {
        arg1 = dv.getInt8(p);
        arg2 = dv.getInt8(p + 1);
        p += 2;
      }
      const xyArgs = !!(flags & 0x0002);
      let a = 1;
      let b = 0;
      let c = 0;
      let d = 1;
      if (flags & 0x0008) {
        a = i16(p) / 16384;
        d = a;
        p += 2;
      } else if (flags & 0x0040) {
        a = i16(p) / 16384;
        d = i16(p + 2) / 16384;
        p += 4;
      } else if (flags & 0x0080) {
        a = i16(p) / 16384;
        b = i16(p + 2) / 16384;
        c = i16(p + 4) / 16384;
        d = i16(p + 6) / 16384;
        p += 8;
      }
      const e = xyArgs ? arg1 : 0;
      const f = xyArgs ? arg2 : 0;
      for (const cmd of readGlyph(compGi, depth + 1)) {
        const t = [cmd[0]];
        for (let q = 1; q < cmd.length; q += 2) {
          const px = cmd[q];
          const py = cmd[q + 1];
          // Note: stored y is already negated, so the transform must
          // negate the y-scale terms to stay consistent.
          t.push(a * px + c * -py + e, -(b * px + d * -py + f));
        }
        out.push(t);
      }
      if (!(flags & 0x0020)) break;
    }
    return out;
  };

  // ---- name table: PostScript name (id 6) -------------------------------
  let postScriptName = null;
  if (tables.name) {
    const nb = tables.name.offset;
    const count = u16(nb + 2);
    const strOff = nb + u16(nb + 4);
    for (let i = 0; i < count; i++) {
      const o = nb + 6 + i * 12;
      if (u16(o + 6) !== 6) continue;
      const platform = u16(o);
      const encoding = u16(o + 2);
      const len = u16(o + 8);
      const off = strOff + u16(o + 10);
      if (platform === 3 && encoding === 1) {
        let s = '';
        for (let j = 0; j < len; j += 2) s += String.fromCharCode(u16(off + j));
        postScriptName = s;
        break;
      }
      if (!postScriptName && platform === 1 && encoding === 0) {
        let s = '';
        for (let j = 0; j < len; j++) s += String.fromCharCode(buf[off + j]);
        postScriptName = s;
      }
    }
  }

  // ---- OS/2 sCapHeight (offset 88) ---------------------------------------
  let capHeight = Math.round(ascender * 0.7);
  if (tables['OS/2'] && tables['OS/2'].length >= 90) {
    const v = i16(tables['OS/2'].offset + 88);
    if (v > 0) capHeight = v;
  }

  const cache = new Map();
  return {
    unitsPerEm,
    capHeight,
    ascender,
    postScriptName,
    glyphCount: numGlyphs,
    glyph(ch) {
      const code = typeof ch === 'string' ? ch.codePointAt(0) : ch;
      if (cache.has(code)) return cache.get(code);
      const gi = glyphIndex(code);
      if (!gi) {
        cache.set(code, null);
        return null;
      }
      const result = { adv: advanceWidth(gi), cmds: readGlyph(gi, 0) };
      cache.set(code, result);
      return result;
    },
  };
}
