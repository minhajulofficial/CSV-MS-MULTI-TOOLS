// Background Variation Studio — engine.
//
// Adapted from the user's own "Background Variation Studio" artifact
// (index.html, 1951 lines, refs/xmas1..9.png). The analysis, variation and
// export logic below is a port of that artifact's engine; shared colour,
// font, JPEG and TrueType helpers come from ./orbitPosterEngine (the
// Orbit Poster round's engine, same Stock Builder family). The artifact's
// bundled opentype.js and its 24 embedded base64 fonts are NOT reused:
// text layout uses Orbit's canvas measure + textLayout, and EPS outlines
// use Orbit's parseTTF via a fetch-at-export outline provider (same as
// OrbitPoster.jsx). The artifact's 9 x 2 MB reference PNGs are NOT
// bundled: each reference is a procedural preset (PRESETS below) painted
// with canvas 2D motif painters, then run through the artifact's own
// analyze() — so the whole downstream pipeline is unchanged and the tool
// works fully without the original files. User uploads keep working
// (same IndexedDB + panel-split path as the artifact).
//
// Environment: pure module, no DOM globals at import time. Canvas/ImageData
// access goes through an `env` object ({makeCanvas, makeImageData}) so the
// engine is unit-testable in Node with a software canvas shim; the browser
// default uses document.createElement('canvas') / new ImageData().
// Analyses are passed explicitly (no module-global AN map like the
// artifact): functions take `A` (one analysis) and `analyses` (refId -> A)
// where cross-reference access is needed (remix).

import {
  clamp, smooth, hexToRgb, rgbToHex, mix, rgbToHsl, hslToHex,
  rngFrom, hash32, RAD,
  FAMILIES, textLayout, layoutGlyphOutlines, applyM,
} from './orbitPosterEngine.js';

export const MIN_MP = 4e6;
export const MAX_MP = 100e6;
const SIM_W = 192;

// ---------------------------------------------------------------------------
// Environment (canvas factory) — injected so Node tests can use a shim.
// ---------------------------------------------------------------------------
export function defaultEnv() {
  if (typeof document === 'undefined') {
    throw new Error('Background Variation engine needs a canvas environment (pass env explicitly in Node).');
  }
  return {
    makeCanvas: (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    },
    makeImageData: (w, h) => new ImageData(w, h),
  };
}

const getEnv = (env) => env || defaultEnv();

// Small helpers ----------------------------------------------------------------
const clone = (o) => JSON.parse(JSON.stringify(o));
const dist3 = (r, g, b, R, G, B) => Math.sqrt((r - R) * (r - R) + (g - G) * (g - G) + (b - B) * (b - B));
const rgba = (hex, a) => {
  const c = hexToRgb(hex);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
};
const N2 = (v) => {
  const r = Math.round(v * 100) / 100;
  return (Object.is(r, -0) ? 0 : r).toString();
};
const PSRGB = (hex) => hexToRgb(hex).map((v) => (Math.round((v / 255) * 10000) / 10000).toString()).join(' ');
const psString = (s) => '(' + s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)') + ')';

// ---------------------------------------------------------------------------
// Colour helpers (artifact ports — not in the Orbit engine).
// ---------------------------------------------------------------------------
export function toLab(rgb) {
  const f = (v) => {
    v /= 255;
    v = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    return v;
  };
  const r = f(rgb[0]), g = f(rgb[1]), b = f(rgb[2]);
  const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.9505;
  const Y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.089;
  const t = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  return [116 * t(Y) - 16, 500 * (t(X) - t(Y)), 200 * (t(Y) - t(Z))];
}

export function colorName(rgb) {
  const [h, s, l] = rgbToHsl(...rgb);
  if (l > 0.84) return 'white';
  if (l < 0.14) return 'dark';
  if (s < 0.15) return l > 0.6 ? 'silver' : 'grey';
  const d = h * 360;
  if (d < 15 || d >= 340) return 'red';
  if (d < 40) return l < 0.45 ? 'brown' : 'orange';
  if (d < 55) return s < 0.6 || l < 0.55 ? 'gold' : 'yellow';
  if (d < 170) return 'green';
  if (d < 255) return 'blue';
  if (d < 300) return 'purple';
  return 'pink';
}

export function hueShift(rgb, deg) {
  const [h, s, l] = rgbToHsl(...rgb);
  return hexToRgb(hslToHex(((h + deg / 360) % 1 + 1) % 1, s, l));
}

// ---------------------------------------------------------------------------
// Background fill + dilation (artifact ports).
// ---------------------------------------------------------------------------
export function pushPull(px, hole, W, H) {
  const levels = [];
  let w = W, h = H, v = new Float32Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    if (!hole[i]) {
      v[i * 4] = px[i * 4];
      v[i * 4 + 1] = px[i * 4 + 1];
      v[i * 4 + 2] = px[i * 4 + 2];
      v[i * 4 + 3] = 1;
    }
  }
  levels.push({ w, h, v });
  while (w > 1 || h > 1) {
    const nw = Math.max(1, Math.ceil(w / 2)), nh = Math.max(1, Math.ceil(h / 2)), nv = new Float32Array(nw * nh * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const s = (y * w + x) * 4, t = ((y >> 1) * nw + (x >> 1)) * 4;
        for (let c = 0; c < 4; c++) nv[t + c] += v[s + c];
      }
    }
    levels.push({ w: nw, h: nh, v: nv });
    w = nw; h = nh; v = nv;
  }
  for (let L = levels.length - 2; L >= 0; L--) {
    const A = levels[L], B = levels[L + 1];
    for (let y = 0; y < A.h; y++) {
      for (let x = 0; x < A.w; x++) {
        const s = (y * A.w + x) * 4;
        if (A.v[s + 3] >= 1) continue;
        const fx = clamp((x + 0.5) / 2 - 0.5, 0, B.w - 1), fy = clamp((y + 0.5) / 2 - 0.5, 0, B.h - 1);
        const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(B.w - 1, x0 + 1), y1 = Math.min(B.h - 1, y0 + 1);
        const tx = fx - x0, ty = fy - y0;
        const wts = [[x0, y0, (1 - tx) * (1 - ty)], [x1, y0, tx * (1 - ty)], [x0, y1, (1 - tx) * ty], [x1, y1, tx * ty]];
        let r = 0, g = 0, b = 0;
        for (const [xx, yy, ww] of wts) {
          const t = (yy * B.w + xx) * 4, n = B.v[t + 3] || 1e-9;
          r += (B.v[t] / n) * ww; g += (B.v[t + 1] / n) * ww; b += (B.v[t + 2] / n) * ww;
        }
        const k = 1 - Math.min(1, A.v[s + 3]), n0 = A.v[s + 3] || 0;
        const cr = n0 ? A.v[s] / n0 : 0, cg = n0 ? A.v[s + 1] / n0 : 0, cb = n0 ? A.v[s + 2] / n0 : 0;
        A.v[s] = cr * (1 - k) + r * k;
        A.v[s + 1] = cg * (1 - k) + g * k;
        A.v[s + 2] = cb * (1 - k) + b * k;
        A.v[s + 3] = 1;
      }
    }
  }
  const out = new Float32Array(W * H * 3), V = levels[0].v;
  for (let i = 0; i < W * H; i++) {
    const n = hole[i] ? 1 : V[i * 4 + 3] || 1;
    out[i * 3] = V[i * 4] / n;
    out[i * 3 + 1] = V[i * 4 + 1] / n;
    out[i * 3 + 2] = V[i * 4 + 2] / n;
  }
  return out;
}

export function dilate(m, W, H, R) {
  const t = new Uint8Array(m.length), o = new Uint8Array(m.length);
  for (let y = 0; y < H; y++) {
    let run = -1e9;
    for (let x = 0; x < W; x++) {
      if (m[y * W + x]) run = x;
      if (x - run <= R) t[y * W + x] = 1;
    }
    run = 1e9;
    for (let x = W - 1; x >= 0; x--) {
      if (m[y * W + x]) run = x;
      if (run - x <= R) t[y * W + x] = 1;
    }
  }
  for (let x = 0; x < W; x++) {
    let run = -1e9;
    for (let y = 0; y < H; y++) {
      if (t[y * W + x]) run = y;
      if (y - run <= R) o[y * W + x] = 1;
    }
    run = 1e9;
    for (let y = H - 1; y >= 0; y--) {
      if (t[y * W + x]) run = y;
      if (run - y <= R) o[y * W + x] = 1;
    }
  }
  return o;
}

// ---------------------------------------------------------------------------
// Motif grouping (artifact port).
// ---------------------------------------------------------------------------
export function groupMotifs(motifs) {
  const groups = [];
  for (const m of motifs) {
    const lab = toLab(m.rgb);
    const f = [
      Math.log2(m.ink + 4) * 0.9,
      lab[0] / 28, lab[1] / 28, lab[2] / 28,
      Math.log2((m.w + 1) / (m.h + 1)) * 0.6,
    ];
    let best = null, bd = 1.15;
    for (const g of groups) {
      const dd = Math.hypot(...f.map((v, i) => v - g.f[i]));
      if (dd < bd) {
        bd = dd;
        best = g;
      }
    }
    if (!best) {
      best = { id: 'g' + groups.length, f, members: [], rgb: m.rgb.slice() };
      groups.push(best);
    }
    best.members.push(m.i);
    m.group = best.id;
    const n = best.members.length;
    best.f = best.f.map((v, i) => v + (f[i] - v) / n);
    best.rgb = best.rgb.map((v, i) => v + (m.rgb[i] - v) / n);
  }
  groups.sort((a, b) => b.members.reduce((s, i) => s + motifs[i].ink, 0) - a.members.reduce((s, i) => s + motifs[i].ink, 0));
  const sizeWord = (ink) => (ink > 6000 ? 'Large' : ink > 900 ? 'Medium' : ink > 120 ? 'Small' : 'Tiny');
  groups.forEach((g) => {
    const avg = g.members.reduce((s, i) => s + motifs[i].ink, 0) / g.members.length;
    g.name = `${sizeWord(avg)} ${colorName(g.rgb)} motifs`;
    g.hex = rgbToHex(...g.rgb);
    g.avgInk = avg;
  });
  return groups;
}

// Dominant colour by 4-bit histogram, refined by mean of members (artifact).
function modeColor(px, idxs) {
  const h = new Map();
  let best = -1, bk = 0;
  for (const i of idxs) {
    const k = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
    const v = (h.get(k) || 0) + 1;
    h.set(k, v);
    if (v > best) {
      best = v;
      bk = k;
    }
  }
  let r = 0, g = 0, b = 0, n = 0;
  const cr = ((bk >> 8) << 4) + 8, cg = (((bk >> 4) & 15) << 4) + 8, cb = ((bk & 15) << 4) + 8;
  for (const i of idxs) {
    if (dist3(px[i], px[i + 1], px[i + 2], cr, cg, cb) < 20) {
      r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
    }
  }
  return n ? [r / n, g / n, b / n, best / idxs.length] : [cr, cg, cb, 0];
}

// ---------------------------------------------------------------------------
// Multi-background sheet split (artifact port). Finds evenly sized panels
// separated by gutters whose colour differs from the panels' own
// background. A pattern on a white background is never split, because its
// "gaps" have the same colour as its background.
// ---------------------------------------------------------------------------
export function detectPanels(id) {
  const W = id.width, H = id.height, px = id.data, frame = [];
  const fw = Math.max(2, Math.round(Math.min(W, H) * 0.01));
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      if (x < fw || y < fw || x >= W - fw || y >= H - fw) frame.push((y * W + x) * 4);
    }
  }
  const gut = modeColor(px, frame);
  if (gut[3] < 0.5) return null;
  const near = (i, t) => dist3(px[i], px[i + 1], px[i + 2], gut[0], gut[1], gut[2]) < t;
  const runs = (n, sepAt, minW) => {
    const out = [];
    let s = -1;
    for (let i = 0; i <= n; i++) {
      const sep = i < n && sepAt(i);
      if (sep && s < 0) s = i;
      if (!sep && s >= 0) {
        if (i - s >= minW || s === 0 || i === n) out.push([s, i]);
        s = -1;
      }
    }
    return out;
  };
  const segs = (n, cuts, minLen) => {
    const out = [];
    let p = 0;
    for (const [a, b] of cuts) {
      if (a - p >= minLen) out.push([p, a]);
      p = b;
    }
    if (n - p >= minLen) out.push([p, n]);
    return out;
  };
  const colSep = (x) => {
    let k = 0, t = 0;
    for (let y = 0; y < H; y += 3) {
      t++;
      if (near((y * W + x) * 4, 30)) k++;
    }
    return k / t > 0.985;
  };
  const xs = segs(W, runs(W, colSep, Math.max(4, W * 0.006)), W * 0.08);
  const panels = [];
  for (const [x0, x1] of xs) {
    const rowSep = (y) => {
      let k = 0, t = 0;
      for (let x = x0; x < x1; x += 3) {
        t++;
        if (near((y * W + x) * 4, 30)) k++;
      }
      return k / t > 0.985;
    };
    for (const [y0, y1] of segs(H, runs(H, rowSep, Math.max(4, H * 0.006)), H * 0.08)) panels.push([x0, y0, x1, y1]);
  }
  if (panels.length < 2 || panels.length > 12) return null;
  const trimmed = panels.map(([x0, y0, x1, y1]) => {
    const colGut = (x) => {
      let k = 0, t = 0;
      for (let y = y0; y < y1; y += 3) {
        t++;
        if (near((y * W + x) * 4, 70)) k++;
      }
      return k / t;
    };
    const rowGut = (y) => {
      let k = 0, t = 0;
      for (let x = x0; x < x1; x += 3) {
        t++;
        if (near((y * W + x) * 4, 70)) k++;
      }
      return k / t;
    };
    const mx = Math.round((x1 - x0) * 0.03), my = Math.round((y1 - y0) * 0.03), X0 = x0, X1 = x1, Y0 = y0, Y1 = y1;
    while (x0 - X0 < mx && colGut(x0) > 0.5) x0++;
    while (X1 - x1 < mx && colGut(x1 - 1) > 0.5) x1--;
    while (y0 - Y0 < my && rowGut(y0) > 0.5) y0++;
    while (Y1 - y1 < my && rowGut(y1 - 1) > 0.5) y1--;
    return [x0 + 1, y0 + 1, x1 - 1, y1 - 1];
  });
  const ws = trimmed.map((p) => p[2] - p[0]), hs = trimmed.map((p) => p[3] - p[1]);
  const mw = ws.slice().sort((a, b) => a - b)[ws.length >> 1];
  const mh = hs.slice().sort((a, b) => a - b)[hs.length >> 1];
  if (ws.some((w) => Math.abs(w - mw) > mw * 0.2) || hs.some((h) => Math.abs(h - mh) > mh * 0.2)) return null;
  let distinct = 0;
  for (const [x0, y0, x1, y1] of trimmed) {
    const idx = [];
    let nearN = 0;
    for (let y = y0 + 4; y < y1 - 4; y += 4) {
      for (let x = x0 + 4; x < x1 - 4; x += 4) {
        const i = (y * W + x) * 4;
        idx.push(i);
        if (near(i, 30)) nearN++;
      }
    }
    const m = modeColor(px, idx);
    if (dist3(m[0], m[1], m[2], gut[0], gut[1], gut[2]) > 40 || nearN / idx.length < 0.45) distinct++;
  }
  if (distinct < trimmed.length * 0.8) return null;
  return trimmed.map(([x0, y0, x1, y1]) => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }));
}

// ---------------------------------------------------------------------------
// Motif / background analysis (artifact port).
//
// `id` is an ImageData-like {width, height, data}. `srcCanvas` is the canvas
// the pixels came from (kept for the small-original similarity render);
// when omitted, a canvas is rebuilt from `id` via env. Returns
// {W, H, bg, bgRgb, sigma, T0, motifs, groups, plate, flat, orig, env}.
// Each motif: {i, x0, y0, w, h, cx, cy, ink, rgb, edge, group, canvas}.
// ---------------------------------------------------------------------------
export function analyze(id, env, srcCanvas) {
  const e = getEnv(env);
  const W = id.width, H = id.height, px = id.data, N = W * H;
  const all = [];
  for (let i = 0; i < N; i += 7) all.push(i * 4);
  const bg0 = modeColor(px, all);
  // Smooth background field (handles gentle gradients and vignettes).
  const C = 32, gw = Math.ceil(W / C), gh = Math.ceil(H / C);
  const cell = new Float32Array(gw * gh * 3), ok = new Uint8Array(gw * gh);
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      let r = 0, g = 0, b = 0, n = 0, t = 0;
      for (let y = cy * C; y < Math.min(H, cy * C + C); y += 2) {
        for (let x = cx * C; x < Math.min(W, cx * C + C); x += 2) {
          const i = (y * W + x) * 4;
          t++;
          if (dist3(px[i], px[i + 1], px[i + 2], bg0[0], bg0[1], bg0[2]) < 34) {
            r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
          }
        }
      }
      const k = cy * gw + cx;
      if (n > t * 0.15) {
        cell[k * 3] = r / n; cell[k * 3 + 1] = g / n; cell[k * 3 + 2] = b / n;
        ok[k] = 1;
      }
    }
  }
  for (let pass = 0; pass < 200 && ok.includes(0); pass++) {
    const nok = ok.slice();
    for (let cy = 0; cy < gh; cy++) {
      for (let cx = 0; cx < gw; cx++) {
        const k = cy * gw + cx;
        if (ok[k]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
          const j = y * gw + x;
          if (ok[j]) {
            r += cell[j * 3]; g += cell[j * 3 + 1]; b += cell[j * 3 + 2]; n++;
          }
        }
        if (n) {
          cell[k * 3] = r / n; cell[k * 3 + 1] = g / n; cell[k * 3 + 2] = b / n;
          nok[k] = 1;
        }
      }
    }
    ok.set(nok);
  }
  for (let k = 0; k < gw * gh; k++) {
    if (!ok[k]) {
      cell[k * 3] = bg0[0]; cell[k * 3 + 1] = bg0[1]; cell[k * 3 + 2] = bg0[2];
    }
  }
  const bgImg = new Float32Array(N * 3);
  for (let y = 0; y < H; y++) {
    const fy = clamp((y + 0.5) / C - 0.5, 0, gh - 1), y0 = Math.floor(fy), y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = clamp((x + 0.5) / C - 0.5, 0, gw - 1), x0 = Math.floor(fx), x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0, o = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) {
        const a = cell[(y0 * gw + x0) * 3 + c] * (1 - tx) + cell[(y0 * gw + x1) * 3 + c] * tx;
        const b = cell[(y1 * gw + x0) * 3 + c] * (1 - tx) + cell[(y1 * gw + x1) * 3 + c] * tx;
        bgImg[o + c] = a * (1 - ty) + b * ty;
      }
    }
  }
  // Distance from background, noise level, thresholds.
  const d = new Float32Array(N);
  let s1 = 0, s2 = 0, sn = 0;
  for (let i = 0; i < N; i++) {
    const o = i * 4, q = i * 3;
    const v = dist3(px[o], px[o + 1], px[o + 2], bgImg[q], bgImg[q + 1], bgImg[q + 2]);
    d[i] = v;
    if (v < 28 && i % 5 === 0) {
      s1 += v; s2 += v * v; sn++;
    }
  }
  const mean = s1 / sn, sigma = Math.sqrt(Math.max(0, s2 / sn - mean * mean)) + mean;
  const T0 = clamp(sigma * 2.2 + 5, 9, 28), T1 = T0 + 48;
  // Connected components: core pixels linked through a 3 px neighbourhood,
  // so faint motifs stay in one piece.
  const core = new Uint8Array(N);
  for (let i = 0; i < N; i++) core[i] = d[i] > T0 + 5 ? 1 : 0;
  const link = dilate(core, W, H, 3), lab = new Int32Array(N), comps = [], stack = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    if (!link[i] || lab[i]) continue;
    const id_ = comps.length + 1;
    let sp = 0, area = 0, maxd = 0;
    stack[sp++] = i;
    lab[i] = id_;
    while (sp) {
      const p = stack[--sp], x = p % W, y = (p / W) | 0;
      if (core[p]) area++;
      if (d[p] > maxd) maxd = d[p];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const q = ny * W + nx;
          if (link[q] && !lab[q]) {
            lab[q] = id_;
            stack[sp++] = q;
          }
        }
      }
    }
    comps.push({ area, maxd });
  }
  const keep = comps.map((c) => c.area >= 4 || c.maxd > T1);
  for (let i = 0; i < N; i++) if (lab[i] && !keep[lab[i] - 1]) lab[i] = 0;
  // Regions.
  const reg = new Map();
  for (let i = 0; i < N; i++) {
    const l = lab[i];
    if (!l) continue;
    let r = reg.get(l);
    if (!r) {
      r = { x0: W, y0: H, x1: 0, y1: 0, idx: [] };
      reg.set(l, r);
    }
    const x = i % W, y = (i / W) | 0;
    if (x < r.x0) r.x0 = x;
    if (x > r.x1) r.x1 = x;
    if (y < r.y0) r.y0 = y;
    if (y > r.y1) r.y1 = y;
    r.idx.push(i);
  }
  const motifs = [];
  for (const [, r] of reg) {
    const w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1;
    const img = e.makeImageData(w, h);
    let sa = 0, ink = 0;
    const bins = new Float32Array(13 * 4);
    for (const i of r.idx) {
      const x = i % W, y = (i / W) | 0, o = i * 4, q = i * 3;
      const a = smooth((d[i] - T0 * 0.45) / (T1 - T0 * 0.45));
      if (a <= 0.01) continue;
      const k = ((y - r.y0) * w + (x - r.x0)) * 4, inv = 1 / Math.max(a, 0.12);
      for (let c = 0; c < 3; c++) img.data[k + c] = clamp(bgImg[q + c] + (px[o + c] - bgImg[q + c]) * inv, 0, 255);
      img.data[k + 3] = Math.round(a * 255);
      sa += a;
      if (a > 0.5) ink++;
      const hs = rgbToHsl(img.data[k], img.data[k + 1], img.data[k + 2]);
      const bi = hs[1] > 0.25 && hs[2] > 0.08 && hs[2] < 0.94 ? Math.floor(hs[0] * 12) % 12 : 12;
      const wgt = a * (bi < 12 ? 1 : 0.8);
      bins[bi * 4] += img.data[k] * wgt;
      bins[bi * 4 + 1] += img.data[k + 1] * wgt;
      bins[bi * 4 + 2] += img.data[k + 2] * wgt;
      bins[bi * 4 + 3] += wgt;
    }
    if (sa < 2) continue;
    let bb = 0;
    for (let q = 1; q < 13; q++) if (bins[q * 4 + 3] > bins[bb * 4 + 3]) bb = q;
    const sr = bins[bb * 4], sg = bins[bb * 4 + 1], sb = bins[bb * 4 + 2];
    const sw = bins[bb * 4 + 3];
    const c = e.makeCanvas(w, h);
    c.getContext('2d').putImageData(img, 0, 0);
    const edge = r.x0 <= 1 || r.y0 <= 1 || r.x1 >= W - 2 || r.y1 >= H - 2;
    motifs.push({
      i: motifs.length, x0: r.x0, y0: r.y0, w, h,
      cx: r.x0 + w / 2, cy: r.y0 + h / 2, ink,
      rgb: [sr / sw, sg / sw, sb / sw], edge, canvas: c,
    });
  }
  // Plate: original pixels with the motifs filled from the surrounding
  // background (push-pull fill + matched grain).
  const plate = e.makeImageData(W, H);
  plate.data.set(px);
  const hole = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (lab[i] || d[i] > T0 * 0.3) hole[i] = 1;
  hole.set(dilate(hole, W, H, 5));
  const rr = rngFrom(12345), grain = Math.max(0, sigma - mean) * 0.9;
  const fill = pushPull(px, hole, W, H);
  for (let i = 0; i < N; i++) {
    if (hole[i]) {
      const o = i * 4, q = i * 3, n = (rr.f() - 0.5) * 2 * grain;
      plate.data[o] = fill[q] + n;
      plate.data[o + 1] = fill[q + 1] + n;
      plate.data[o + 2] = fill[q + 2] + n;
      plate.data[o + 3] = 255;
    }
  }
  const plateCv = e.makeCanvas(W, H);
  plateCv.getContext('2d').putImageData(plate, 0, 0);
  const groups = groupMotifs(motifs);
  const A = {
    W, H,
    bg: rgbToHex(bg0[0], bg0[1], bg0[2]),
    bgRgb: bg0.slice(0, 3),
    sigma, T0, motifs, groups, plate: plateCv, flat: sigma < 6,
    orig: id, srcCanvas: srcCanvas || null, env: e,
    small: null, baseSim: null,
  };
  return A;
}

// ---------------------------------------------------------------------------
// Tinted sprite cache + plate recolour (artifact ports). The tint cache is
// keyed by motif source + tint so repeated renders stay cheap.
// ---------------------------------------------------------------------------
const tintCache = new Map();
export function tinted(m, t, key, env) {
  if (!t || (!t.h && (t.s == null || t.s === 1) && !t.l)) return m.canvas;
  const k = key + '|' + t.h + '|' + t.s + '|' + t.l;
  let c = tintCache.get(k);
  if (c) return c;
  const e = getEnv(env);
  const src = m.canvas.getContext('2d').getImageData(0, 0, m.w, m.h);
  const out = e.makeImageData(m.w, m.h);
  for (let i = 0; i < src.data.length; i += 4) {
    if (!src.data[i + 3]) continue;
    let [h, s, l] = rgbToHsl(src.data[i], src.data[i + 1], src.data[i + 2]);
    h += (t.h || 0) / 360;
    s = clamp(s * (t.s == null ? 1 : t.s), 0, 1);
    l = clamp(l + (t.l || 0), 0, 1);
    const c2 = hexToRgb(hslToHex(h, s, l));
    out.data[i] = c2[0];
    out.data[i + 1] = c2[1];
    out.data[i + 2] = c2[2];
    out.data[i + 3] = src.data[i + 3];
  }
  c = e.makeCanvas(m.w, m.h);
  c.getContext('2d').putImageData(out, 0, 0);
  if (tintCache.size > 1500) tintCache.clear();
  tintCache.set(k, c);
  return c;
}

const plateCache = new Map();
export function platePainted(A, target, env) {
  if (!target || target.toLowerCase() === A.bg.toLowerCase()) return A.plate;
  const k = A.bg + '|' + target;
  let c = plateCache.get(k);
  if (c) return c;
  const e = getEnv(env || A.env);
  const t = hexToRgb(target);
  const dlt = [t[0] - A.bgRgb[0], t[1] - A.bgRgb[1], t[2] - A.bgRgb[2]];
  const src = A.plate.getContext('2d').getImageData(0, 0, A.W, A.H);
  for (let i = 0; i < src.data.length; i += 4) {
    src.data[i] += dlt[0];
    src.data[i + 1] += dlt[1];
    src.data[i + 2] += dlt[2];
  }
  c = e.makeCanvas(A.W, A.H);
  c.getContext('2d').putImageData(src, 0, 0);
  if (plateCache.size > 24) plateCache.clear();
  plateCache.set(k, c);
  return c;
}

export function clearCaches() {
  tintCache.clear();
  plateCache.clear();
}

// ---------------------------------------------------------------------------
// Design model (artifact ports, explicit-analysis form).
// ---------------------------------------------------------------------------
export function defaultArtboard(rw, rh) {
  const r = rw / rh;
  if (Math.abs(r - 1) < 0.02) return { W: 5000, H: 5000 };
  const H = Math.round(Math.sqrt(24e6 / r));
  return { W: Math.round(H * r), H };
}

export function originalDesign(refId, A) {
  return {
    v: 1, ref: refId, label: 'Original', origin: 'original', seed: 0, sim: 1,
    art: { ...defaultArtboard(A.W, A.H), fit: 'cover', tile: 1 },
    bg: { show: true, mode: 'plate', color: A.bg },
    grad: { show: true, type: 'none', c1: '#ffffff', c2: A.bg, angle: 90, amount: 0.35 },
    fx: {
      glow: { on: false, groups: [], color: '#fff1b8', size: 14, amount: 0.7 },
      light: { on: false, x: 0.5, y: 0.35, r: 0.7, amount: 0.18, color: '#ffffff' },
      vignette: { on: false, amount: 0.22 },
    },
    tints: {},
    inst: A.motifs.map((m) => ({
      id: 'm' + m.i, src: refId + ':' + m.i, g: m.group,
      x: m.cx, y: m.cy, s: 1, r: 0, flip: 1, op: 1,
      hidden: false, locked: false, tint: null,
    })),
    deleted: [], texts: [],
  };
}

export function motifOf(analyses, src) {
  const k = src.lastIndexOf(':');
  const A = analyses[src.slice(0, k)];
  return A ? A.motifs[+src.slice(k + 1)] : null;
}

// Artboard mapping: reference pixels -> artboard pixels (artifact port).
export function mapping(D, A) {
  const { W, H, fit, tile } = D.art;
  if (fit === 'repeat') {
    const k = (H / A.H) * (tile || 1), tw = A.W * k, th = A.H * k, tiles = [];
    for (let j = 0; j * th < H; j++) {
      for (let i = 0; i * tw < W; i++) tiles.push([i * tw, j * th]);
    }
    return { k, tiles, tw, th };
  }
  const k = Math.max(W / A.W, H / A.H);
  return { k, tiles: [[(W - A.W * k) / 2, (H - A.H * k) / 2]], tw: A.W * k, th: A.H * k };
}

export function combineTint(a, b) {
  if (!a && !b) return null;
  a = a || {};
  b = b || {};
  return {
    h: (a.h || 0) + (b.h || 0),
    s: (a.s == null ? 1 : a.s) * (b.s == null ? 1 : b.s),
    l: (a.l || 0) + (b.l || 0),
  };
}

export function roundTint(t) {
  return t ? {
    h: Math.round(t.h),
    s: Math.round(t.s * 100) / 100,
    l: Math.round(t.l * 100) / 100,
  } : null;
}

export function designKey(D) {
  return JSON.stringify([
    D.bg, D.grad, D.fx, D.tints,
    D.inst.map((i) => [i.src, Math.round(i.x), Math.round(i.y), +i.s.toFixed(2), Math.round(i.r), i.flip, i.hidden]),
  ]);
}

// ---------------------------------------------------------------------------
// Text layers. The artifact drew text from opentype.js glyph outlines; the
// site uses Orbit's canvas measure + textLayout for layout (identical
// metrics) and fills the same text with fillText on canvas. EPS outlines
// use Orbit's layoutGlyphOutlines with a TTF outline provider (same as
// OrbitPoster.jsx). `t.size` is a fraction of the artboard's short side;
// `t.x/t.y` are fractions of the artboard for the text box top-left.
// ---------------------------------------------------------------------------
export function textModel(t, D) {
  const short = Math.min(D.art.W, D.art.H);
  return {
    el: {
      p: {
        role: 't', size: t.size * short, align: t.align,
        maxW: t.maxW ? t.maxW * D.art.W : 0, split: 0,
      },
    },
    d: {
      type: { t: { font: t.font, weight: t.weight, color: t.color, track: t.track, lead: t.lead } },
      text: { t: t.text },
    },
  };
}

export function textLayoutOf(t, D, measure) {
  const { el, d } = textModel(t, D);
  return textLayout(el, d, measure);
}

export function textMatrix(t, D) {
  const c = Math.cos(t.r * RAD), s = Math.sin(t.r * RAD);
  return [c, s, -s, c, t.x * D.art.W, t.y * D.art.H];
}

// World-space quad of a text block (artboard coords) — for hit-testing and
// the "text runs off the artboard" check.
export function textQuad(t, D, measure) {
  const L = textLayoutOf(t, D, measure);
  const m = textMatrix(t, D);
  const [x0, y0, x1, y1] = L.ink;
  return [
    applyM(m, x0, y0), applyM(m, x1, y0),
    applyM(m, x1, y1), applyM(m, x0, y1),
  ];
}

// World-space quad of a motif instance (first tile, artboard coords).
// `motif` is the analysis motif for it.src (may be null for a borrowed
// motif whose source analysis is missing — falls back to a 40 px box).
export function instQuad(it, D, A, motif) {
  const M = mapping(D, A);
  const w = (motif ? motif.w : 40) * M.k * it.s;
  const h = (motif ? motif.h : 40) * M.k * it.s;
  const cx = M.tiles[0][0] + it.x * M.k, cy = M.tiles[0][1] + it.y * M.k;
  const c = Math.cos(it.r * RAD), s = Math.sin(it.r * RAD);
  const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  return pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
}

function gradientFor(g, D, W, H) {
  const G = D.grad;
  let gr;
  if (G.type === 'radial') {
    gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
  } else {
    const a = G.angle * RAD, L = (Math.abs(Math.cos(a)) * W + Math.abs(Math.sin(a)) * H) / 2;
    gr = g.createLinearGradient(
      W / 2 - Math.cos(a) * L, H / 2 - Math.sin(a) * L,
      W / 2 + Math.cos(a) * L, H / 2 + Math.sin(a) * L,
    );
  }
  gr.addColorStop(0, G.c1);
  gr.addColorStop(1, G.c2);
  return gr;
}

// Draw one text block to a canvas context (fillText, per-character so the
// letter-spacing matches the advance-width layout exactly). Same pattern as
// OrbitPoster.jsx's drawTextOnCanvas.
export function drawTextOnCanvas(g, t, D, measure) {
  const { el, d } = textModel(t, D);
  const L = textLayout(el, d, measure);
  const T = d.type.t;
  const fam = FAMILIES[T.font] || FAMILIES.montserrat;
  g.font = `${T.weight} ${L.size}px "${fam.label}", sans-serif`;
  g.fillStyle = T.color;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  for (const ln of L.live) {
    let x = ln.x;
    for (const ch of ln.str) {
      g.fillText(ch, x, ln.y);
      x += measure.advance(L.file, ch, L.size) + L.trackPx;
    }
  }
}

// ---------------------------------------------------------------------------
// Renderer (artifact port). Layers: 'bg', 'motifs', 'text' — exporters draw
// subsets. opts: {layers, measure, drawText} — drawText defaults to
// drawTextOnCanvas when a measure is supplied; pass drawText: null to skip
// text (similarity renders with texts: [] anyway).
// ---------------------------------------------------------------------------
export function renderDesign(g, D, A, analyses, scale, opts = {}) {
  const { W, H } = D.art;
  const M = mapping(D, A);
  const L = opts.layers || { bg: true, motifs: true, text: true, fx: true };
  const measure = opts.measure || null;
  const drawText = opts.drawText === undefined
    ? (measure ? (gg, t) => drawTextOnCanvas(gg, t, D, measure) : null)
    : opts.drawText;
  g.save();
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  if (L.bg && D.bg.show) {
    if (D.bg.mode === 'plate') {
      const pl = platePainted(A, D.bg.color, A.env);
      for (const [tx, ty] of M.tiles) g.drawImage(pl, tx, ty, M.tw + 0.5, M.th + 0.5);
    } else {
      g.fillStyle = D.bg.color;
      g.fillRect(0, 0, W, H);
    }
  }
  if (L.bg && D.grad.show && D.grad.type !== 'none') {
    g.globalAlpha = D.grad.amount;
    g.fillStyle = gradientFor(g, D, W, H);
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  }
  if (L.fx && D.fx.light.on) {
    const f = D.fx.light, R = f.r * Math.max(W, H);
    const gr = g.createRadialGradient(f.x * W, f.y * H, 0, f.x * W, f.y * H, R);
    gr.addColorStop(0, rgba(f.color, f.amount));
    gr.addColorStop(1, rgba(f.color, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  if (L.motifs) {
    const glowSet = D.fx.glow.on ? new Set(D.fx.glow.groups) : null;
    for (const [tx, ty] of M.tiles) {
      for (const it of D.inst) {
        if (it.hidden) continue;
        const m = motifOf(analyses, it.src);
        if (!m) continue;
        const cx = tx + it.x * M.k, cy = ty + it.y * M.k;
        const ext = Math.max(m.w, m.h) * M.k * it.s;
        if (cx + ext < 0 || cy + ext < 0 || cx - ext > W || cy - ext > H) continue;
        const spr = tinted(m, roundTint(combineTint(D.tints[it.g], it.tint)), it.src, A.env);
        g.save();
        g.translate(cx, cy);
        g.rotate(it.r * RAD);
        g.scale(it.s * it.flip, it.s);
        g.globalAlpha = it.op;
        if (glowSet && glowSet.has(it.g) && L.fx) {
          g.shadowColor = rgba(D.fx.glow.color, D.fx.glow.amount);
          g.shadowBlur = D.fx.glow.size * M.k * scale;
        }
        g.drawImage(spr, (-m.w / 2) * M.k, (-m.h / 2) * M.k, m.w * M.k, m.h * M.k);
        g.restore();
      }
    }
  }
  if (L.fx && D.fx.vignette.on) {
    const R = Math.hypot(W, H) / 2;
    const gr = g.createRadialGradient(W / 2, H / 2, R * 0.35, W / 2, H / 2, R);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,' + D.fx.vignette.amount + ')');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  if (L.text && drawText) {
    for (const t of D.texts) {
      if (t.hidden || !t.text) continue;
      g.save();
      g.globalAlpha = t.op;
      g.transform(...textMatrix(t, D));
      drawText(g, t);
      g.restore();
    }
  }
  g.restore();
}

// Full-size render (artifact port). Returns the canvas; the caller encodes
// it (toBlob) and tags it. opts: {measure} — text needs the canvas measure.
export function renderFull(D, A, analyses, layers, transparent, env, opts = {}) {
  const e = getEnv(env || A.env);
  const { W, H } = D.art;
  const c = e.makeCanvas(W, H);
  const g = c.getContext('2d', { alpha: true, colorSpace: 'srgb' });
  if (!g) throw new Error(`This browser could not create a ${W} × ${H} canvas. Try desktop Chrome or Edge, or a smaller artboard.`);
  if (!transparent) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
  }
  renderDesign(g, D, A, analyses, 1, { layers, measure: opts.measure || null });
  return c;
}

// Upscaled raster detail is softened; a gentle unsharp mask restores edge
// crispness (it cannot add new detail). Browser-only (uses ctx.filter blur).
export function sharpen(c, amount, radius, env) {
  const e = getEnv(env);
  const W = c.width, H = c.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  const b = e.makeCanvas(W, H);
  const bg = b.getContext('2d', { willReadFrequently: true });
  bg.filter = `blur(${radius}px)`;
  bg.drawImage(c, 0, 0);
  bg.filter = 'none';
  const STRIP = 512;
  for (let y = 0; y < H; y += STRIP) {
    const h = Math.min(STRIP, H - y);
    const a = g.getImageData(0, y, W, h), s = bg.getImageData(0, y, W, h);
    const p = a.data, q = s.data;
    for (let i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue;
      for (let k = 0; k < 3; k++) p[i + k] = p[i + k] + (p[i + k] - q[i + k]) * amount;
    }
    g.putImageData(a, 0, y);
  }
  b.width = b.height = 1;
}

export const upscaleFactor = (D, A) => mapping(D, A).k;

// ---------------------------------------------------------------------------
// Similarity to the untouched original (0..1) — artifact port. Compares in
// the reference's own frame, so artboard shape changes don't count as
// design changes. The small original is cached on the analysis.
// ---------------------------------------------------------------------------
export function ensureSmall(A) {
  if (A.small) return A.small;
  const e = getEnv(A.env);
  const h = Math.round(SIM_W * A.H / A.W);
  const c = e.makeCanvas(SIM_W, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  if (A.srcCanvas) {
    g.drawImage(A.srcCanvas, 0, 0, SIM_W, h);
  } else {
    const src = e.makeCanvas(A.W, A.H);
    src.getContext('2d').putImageData(A.orig, 0, 0);
    g.drawImage(src, 0, 0, SIM_W, h);
  }
  A.small = g.getImageData(0, 0, SIM_W, h);
  return A.small;
}

export function similarity(D, A, analyses) {
  const O = ensureSmall(A);
  if (!O) return null;
  const e = getEnv(A.env);
  const h = O.height;
  const c = e.makeCanvas(SIM_W, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  const T = { ...D, art: { W: A.W, H: A.H, fit: 'cover', tile: 1 }, texts: [] };
  renderDesign(g, T, A, analyses, SIM_W / A.W, { drawText: null });
  const P = g.getImageData(0, 0, SIM_W, h).data, Q = O.data;
  let diff = 0;
  const n = SIM_W * h, la = new Float32Array(n), lb = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    diff += (Math.abs(P[o] - Q[o]) + Math.abs(P[o + 1] - Q[o + 1]) + Math.abs(P[o + 2] - Q[o + 2])) / 3;
    la[i] = P[o] * 0.3 + P[o + 1] * 0.59 + P[o + 2] * 0.11;
    lb[i] = Q[o] * 0.3 + Q[o + 1] * 0.59 + Q[o + 2] * 0.11;
  }
  const grad = (l) => {
    const out = new Float32Array(n);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < SIM_W - 1; x++) {
        const i = y * SIM_W + x;
        out[i] = Math.abs(l[i + 1] - l[i - 1]) + Math.abs(l[i + SIM_W] - l[i - SIM_W]);
      }
    }
    return out;
  };
  const ga = grad(la), gb = grad(lb);
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) {
    ma += ga[i]; mb += gb[i];
  }
  ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) {
    const a = ga[i] - ma, b = gb[i] - mb;
    sab += a * b; saa += a * a; sbb += b * b;
  }
  const struct = clamp(sab / Math.sqrt(saa * sbb || 1), 0, 1);
  const color = clamp(1 - diff / n / 110, 0, 1);
  const raw = 0.5 * struct + 0.5 * color;
  return D.__base ? raw : clamp(raw / (baseSim(D.ref, A, analyses) || 1), 0, 1);
}

export function baseSim(refId, A, analyses) {
  if (A.baseSim == null) {
    const O = originalDesign(refId, A);
    O.__base = true;
    A.baseSim = similarity(O, A, analyses);
  }
  return A.baseSim;
}

// ---------------------------------------------------------------------------
// Variation engine (artifact port). Every variation is built from the
// reference's original design (so it can never drift away), keeping the
// user's artboard and text. Strength 0.10 = "up to 10 % change".
// OPS take (D, A, analyses, r, u); `u` is the steering multiplier.
// ---------------------------------------------------------------------------
function pickAccentGroup(A, r) {
  const g = A.groups.filter((x) => rgbToHsl(...x.rgb)[1] > 0.3 && x.members.length >= 2);
  return g.length ? r.pick(g.slice(0, 4)) : null;
}

export const OPS = {
  color(D, A, analyses, r, u) {
    const modes = r.shuffle(['bg', 'accent', 'accent2']).slice(0, r.int(1, 2));
    for (const m of modes) {
      if (m === 'bg') {
        const [h, s, l] = rgbToHsl(...hexToRgb(D.bg.color));
        D.bg.color = hslToHex(
          h + (r.sign() * r.range(10, 22) * u) / 360,
          clamp(s * (1 + r.range(-0.15, 0.25) * u), 0, 1),
          clamp(l + r.range(-0.03, 0.03) * u, 0.02, 0.98),
        );
      } else {
        const g = pickAccentGroup(A, r);
        if (g) {
          D.tints[g.id] = {
            h: r.sign() * r.range(18, 40) * u,
            s: 1 + r.range(-0.1, 0.25) * u,
            l: r.range(-0.04, 0.04) * u,
          };
        }
      }
    }
    return 'Colour';
  },
  gradient(D, A, analyses, r, u) {
    const [h, s, l] = rgbToHsl(...hexToRgb(D.bg.color)), light = l > 0.5;
    D.grad = {
      show: true, type: r.pick(['linear', 'radial', 'linear']),
      angle: r.pick([90, 45, 135, 0, 60, 120]),
      amount: clamp(r.range(0.45, 0.75) * Math.min(1.3, u), 0.15, 0.9),
      c1: hslToHex(h + r.range(-0.03, 0.03), s, clamp(l + (light ? 0.05 : 0.12) * u, 0, 1)),
      c2: hslToHex(h + (r.sign() * r.range(0.02, 0.06) * u), clamp(s * 1.1, 0, 1), clamp(l - (light ? 0.07 : 0.06) * u, 0, 1)),
    };
    return 'Gradient';
  },
  background(D, A, analyses, r, u) {
    const [h, s, l] = rgbToHsl(...hexToRgb(D.bg.color)), mode = r.pick(['tone', 'depth', 'clean']);
    if (mode === 'tone') {
      D.bg.color = hslToHex(
        h + (r.sign() * r.range(6, 14) * u) / 360,
        clamp(s + r.range(-0.08, 0.12) * u, 0, 1),
        clamp(l + (r.sign() * r.range(0.03, 0.06) * u), 0.02, 0.98),
      );
    } else if (mode === 'depth') {
      D.fx.vignette = { on: true, amount: clamp(0.18 * u, 0.06, 0.45) };
      D.bg.color = hslToHex(h, clamp(s * (1 + 0.1 * u), 0, 1), clamp(l - 0.02 * u, 0, 1));
    } else {
      D.bg.mode = 'flat';
      D.bg.color = hslToHex(h + (r.range(-4, 4) * u) / 360, s, clamp(l + r.range(-0.03, 0.03) * u, 0, 1));
    }
    return 'Background';
  },
  shape(D, A, analyses, r, u) {
    const mov = D.inst.filter((i) => { const m = motifOf(analyses, i.src); return !i.locked && m && !m.edge; });
    const n = Math.max(1, Math.round(mov.length * 0.12 * u));
    for (const it of r.shuffle(mov).slice(0, n)) {
      const op = r.pick(['swap', 'rot', 'scale', 'flip', 'swap']);
      const g = A.groups.find((x) => x.id === it.g);
      if (op === 'swap' && g && g.members.length > 1) {
        const other = g.members[r.int(0, g.members.length - 1)];
        if (!A.motifs[other].edge) it.src = D.ref + ':' + other;
      } else if (op === 'rot') it.r += r.sign() * r.range(8, 22) * Math.min(1.5, u);
      else if (op === 'scale') it.s *= 1 + (r.sign() * r.range(0.07, 0.15) * Math.min(1.5, u));
      else it.flip *= -1;
    }
    return 'Shape';
  },
  pattern(D, A, analyses, r, u) {
    const mov = D.inst.filter((i) => { const m = motifOf(analyses, i.src); return !i.locked && m && !m.edge; });
    const j = Math.min(A.W, A.H) * 0.022 * u;
    for (const it of mov) {
      if (r.chance(0.6)) {
        it.x += r.range(-j, j);
        it.y += r.range(-j, j);
      }
    }
    const byG = {};
    for (const it of mov) (byG[it.g] = byG[it.g] || []).push(it);
    for (const arr of Object.values(byG)) {
      const k = Math.round(arr.length * 0.12 * u);
      for (let q = 0; q < k; q++) {
        const a = r.pick(arr), b = r.pick(arr);
        [a.src, b.src] = [b.src, a.src];
      }
    }
    return 'Pattern';
  },
  lighting(D, A, analyses, r, u) {
    const bright = A.groups.filter((g) => {
      const [h, s, l] = rgbToHsl(...g.rgb);
      return l > 0.6 || (h > 0.08 && h < 0.17 && s > 0.35);
    }).map((g) => g.id);
    const light = rgbToHsl(...hexToRgb(D.bg.color))[2] > 0.6;
    if (bright.length && (!light || r.chance(0.4))) {
      D.fx.glow = {
        on: true, groups: bright.slice(0, 3),
        color: r.pick(['#fff1b8', '#ffffff', '#ffe08a']),
        size: r.range(10, 20) * u, amount: clamp(r.range(0.5, 0.8), 0, 1),
      };
    }
    D.fx.light = {
      on: true, x: r.range(0.25, 0.75), y: r.range(0.2, 0.5), r: r.range(0.5, 0.8),
      amount: clamp(r.range(0.12, 0.22) * u, 0.05, 0.45),
      color: light ? '#ffffff' : r.pick(['#ffffff', '#ffe9b0']),
    };
    return 'Lighting';
  },
  premium(D, A, analyses, r, u) {
    const [h, s, l] = rgbToHsl(...hexToRgb(D.bg.color)), light = l > 0.5;
    D.bg.color = hslToHex(h, clamp(s * (1 + 0.12 * u), 0, 1), clamp(l + (light ? 0.01 : -0.03) * u, 0, 1));
    D.grad = {
      show: true, type: 'radial', angle: 90, amount: clamp(0.55 * u, 0.15, 0.8),
      c1: hslToHex(h, s, clamp(l + (light ? 0.04 : 0.1), 0, 1)),
      c2: hslToHex(h, clamp(s * 1.15, 0, 1), clamp(l - (light ? 0.08 : 0.05), 0, 1)),
    };
    OPS.lighting(D, A, analyses, r, u * 0.8);
    D.fx.vignette = { on: true, amount: clamp((light ? 0.1 : 0.2) * u, 0.05, 0.4) };
    const g = A.groups.find((x) => {
      const c = rgbToHsl(...x.rgb);
      return c[0] > 0.08 && c[0] < 0.17 && c[1] > 0.3;
    });
    if (g) D.tints[g.id] = { h: 0, s: 1 + 0.2 * u, l: 0.03 * u };
    return 'Premium';
  },
  remix(D, A, analyses, r, u) {
    const others = Object.keys(analyses).filter((k) => k !== D.ref);
    if (!others.length) return OPS.shape(D, A, analyses, r, u);
    const pool = [];
    for (const k of others) {
      analyses[k].motifs.forEach((m) => {
        if (!m.edge && m.ink > 60) pool.push({ src: k + ':' + m.i, m });
      });
    }
    const mov = D.inst.filter((i) => { const m = motifOf(analyses, i.src); return !i.locked && m && !m.edge && m.ink > 60; });
    const n = Math.max(1, Math.round(mov.length * 0.1 * u));
    for (const it of r.shuffle(mov).slice(0, n)) {
      const m0 = motifOf(analyses, it.src);
      const cands = pool.filter((p) => p.m.ink > m0.ink * 0.55 && p.m.ink < m0.ink * 1.8);
      if (!cands.length) continue;
      const lab0 = toLab(m0.rgb);
      cands.sort((a, b) => Math.hypot(...toLab(a.m.rgb).map((v, i) => v - lab0[i])) - Math.hypot(...toLab(b.m.rgb).map((v, i) => v - lab0[i])));
      const p = cands[Math.min(cands.length - 1, r.int(0, 4))];
      it.src = p.src;
      it.s *= Math.sqrt(m0.ink / p.m.ink);
      it.g = 'x:' + p.src;
    }
    return 'Collection remix';
  },
};

export const ACTIONS = {
  variation: { label: 'Variation', ops: (r) => r.shuffle(['color', 'shape', 'pattern', 'lighting', 'gradient']).slice(0, 2) },
  color: { label: 'Colour variation', ops: () => ['color'] },
  shape: { label: 'Shape variation', ops: () => ['shape'] },
  background: { label: 'Background variation', ops: (r) => (r.chance(0.5) ? ['background', 'gradient'] : ['background']) },
  similar: { label: 'Similar design', ops: () => ['pattern', 'shape'] },
  premium: { label: 'Premium variation', ops: () => ['premium'] },
  random: { label: 'Random variation', ops: (r) => r.shuffle(['color', 'shape', 'pattern', 'lighting', 'gradient', 'background', 'remix']).slice(0, r.int(1, 3)) },
  remix: { label: 'From the collection', ops: () => ['remix', 'pattern'] },
};

// Build a variation and steer its strength until its similarity to the
// original lands near the target (artifact port).
export function makeVariation(base, action, strength, seed, others, A, analyses) {
  const target = 1 - strength;
  const tries = [];
  let u = strength / 0.1;
  for (let t = 0; t < 7; t++) {
    const r = rngFrom(hash32(seed, 'v' + t));
    const D = clone(originalDesign(base.ref, A));
    D.art = { ...base.art };
    D.texts = clone(base.texts);
    for (const it of base.inst) {
      if (it.locked) {
        const i = D.inst.findIndex((x) => x.id === it.id);
        const c = clone(it);
        if (i >= 0) D.inst[i] = c;
        else D.inst.push(c);
      }
    }
    const ops = ACTIONS[action].ops(r);
    const names = [];
    for (const o of ops) names.push(OPS[o](D, A, analyses, r, u));
    D.origin = action;
    D.seed = seed;
    D.label = ACTIONS[action].label;
    D.ops = names;
    const sim = similarity(D, A, analyses);
    D.sim = sim;
    const dup = others && others.some((o) => designKey(o) === designKey(D));
    tries.push({ D, sim, dup });
    if (!dup && sim >= target - 0.035 && sim <= Math.min(0.985, target + 0.06)) return D;
    if (sim < target - 0.035) u *= 0.7;
    else u *= 1.35;
  }
  tries.sort((a, b) => (a.dup - b.dup) || Math.abs(a.sim - target) - Math.abs(b.sim - target));
  return tries[0].D;
}

// ---------------------------------------------------------------------------
// Artboards + stock size info (artifact ports).
// ---------------------------------------------------------------------------
export const RATIOS = {
  ref: 'Match reference', '1:1': 'Square 5000 × 5000', '3:2': '3:2 landscape (6000 × 4000)',
  '4:3': '4:3 (5600 × 4200)', '16:9': '16:9 (6400 × 3600)', '2:3': '2:3 portrait (4000 × 6000)',
  '4:5': '4:5 portrait (4400 × 5500)', '9:16': '9:16 story (3600 × 6400)', custom: 'Custom size',
};
export const RATIO_SIZE = {
  '1:1': [5000, 5000], '3:2': [6000, 4000], '4:3': [5600, 4200], '16:9': [6400, 3600],
  '2:3': [4000, 6000], '4:5': [4400, 5500], '9:16': [3600, 6400],
};

export function ratioKey(D, A) {
  const def = defaultArtboard(A.W, A.H);
  if (D.art.W === def.W && D.art.H === def.H) return 'ref';
  for (const [k, [w, h]] of Object.entries(RATIO_SIZE)) {
    if (w === D.art.W && h === D.art.H) return k;
  }
  return 'custom';
}

export function stockInfo(W, H) {
  const mp = (W * H) / 1e6;
  return {
    mp,
    adobeOk: mp >= 4 && mp <= 100,
    shutterOk: mp >= 4,
    text: `${W} × ${H} px = ${mp.toFixed(1)} MP. Adobe Stock JPEG: 4–100 MP ${mp >= 4 && mp <= 100 ? '✓' : '✗'} · Shutterstock JPEG: at least 4 MP ${mp >= 4 ? '✓' : '✗'}.`,
  };
}

// ---------------------------------------------------------------------------
// Live validation checks (artifact port). `sim` is the design's similarity
// (0..1, null while uncomputed); `measure` is the canvas measure for text
// bounds / missing-glyph checks.
// ---------------------------------------------------------------------------
export function checkDesign(D, A, refName, measure, sim) {
  const out = [];
  const mp = (D.art.W * D.art.H) / 1e6;
  out.push({
    ok: mp >= 4 && mp <= 100,
    t: `Artboard ${D.art.W} × ${D.art.H} px (${mp.toFixed(1)} MP) ${mp >= 4 && mp <= 100 ? 'meets' : 'is outside'} Adobe Stock and Shutterstock JPEG size limits`,
  });
  out.push({ ok: true, t: 'One background per artboard, edge to edge with no margins' });
  out.push({ ok: true, t: `Original "${refName}" stored unchanged` });
  if (sim != null) {
    out.push({
      ok: sim >= 0.8,
      t: `${Math.round(sim * 100)}% similar to the original reference${sim < 0.8 ? ': more than 20% changed' : ''}`,
    });
  }
  if (measure) {
    const clipped = D.texts.filter((t) => {
      if (t.hidden || !t.text) return false;
      const q = textQuad(t, D, measure);
      return q.some((p) => p[0] < 0 || p[1] < 0 || p[0] > D.art.W || p[1] > D.art.H);
    });
    if (D.texts.length) {
      out.push(clipped.length
        ? { ok: false, t: 'Text runs off the artboard: ' + clipped.map((t) => '"' + t.text.slice(0, 16) + '"').join(', ') }
        : { ok: true, t: 'All text sits inside the artboard' });
    }
    const miss = new Set();
    D.texts.forEach((t) => textLayoutOf(t, D, measure).missing.forEach((c) => miss.add(c)));
    if (miss.size) out.push({ ok: false, t: 'Characters missing from the chosen font: ' + [...miss].join(' ') });
  }
  return out;
}

// ---------------------------------------------------------------------------
// PNG sRGB chunk + CRC32 (artifact ports). Returns a Uint8Array; the caller
// wraps it in a Blob.
// ---------------------------------------------------------------------------
export function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function pngWithSRGB(u) {
  for (let i = 8; i < Math.min(u.length, 400);) {
    const len = (((u[i] << 24) | (u[i + 1] << 16) | (u[i + 2] << 8) | u[i + 3]) >>> 0);
    const t = String.fromCharCode(u[i + 4], u[i + 5], u[i + 6], u[i + 7]);
    if (t === 'sRGB' || t === 'iCCP') return u;
    if (t === 'IDAT') break;
    i += 12 + len;
  }
  const chunk = new Uint8Array(13);
  chunk.set([0, 0, 0, 1, 0x73, 0x52, 0x47, 0x42, 0]);
  const crc = crc32(chunk.subarray(4, 9));
  chunk.set([crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255], 9);
  const out = new Uint8Array(u.length + 13);
  out.set(u.subarray(0, 33), 0);
  out.set(chunk, 33);
  out.set(u.subarray(33), 46);
  return out;
}

// ---------------------------------------------------------------------------
// EPS (PostScript Level 3) — artifact port.
//
// Vector: background colour, background gradient (as fine solid bands),
// text (outlines via Orbit's layoutGlyphOutlines, or live). Embedded
// raster: the illustrated motifs (and glow), one image masked by colour key
// so the vector background shows through. When the background is a textured
// plate or uses light/vignette effects, the background is part of the raster
// too.
//
// Honesty note (shown in the tool UI, same as the artifact): the background
// colour, gradient and text are true vectors; the illustrated motifs are an
// embedded raster image, because the references are raster artwork. Adobe
// Stock and Shutterstock reject vector files that contain raster images, so
// upload these designs as JPG illustrations. Use the EPS for your own
// Illustrator work.
//
// `opt`: {outline, half, title, measure, outlineProvider, deflate}.
// `deflate` defaults to the browser's CompressionStream; Node tests inject
// zlib.deflateSync.
// ---------------------------------------------------------------------------
export function ascii85(u8) {
  const out = [];
  let line = '';
  const push = (s) => {
    line += s;
    if (line.length >= 76) {
      out.push(line);
      line = '';
    }
  };
  for (let i = 0; i < u8.length; i += 4) {
    const n = Math.min(4, u8.length - i);
    let v = 0;
    for (let k = 0; k < 4; k++) v = v * 256 + (k < n ? u8[i + k] : 0);
    if (n === 4 && v === 0) {
      push('z');
      continue;
    }
    const c = [];
    for (let k = 0; k < 5; k++) {
      c.unshift(String.fromCharCode(33 + (v % 85)));
      v = Math.floor(v / 85);
    }
    push(c.slice(0, n + 1).join(''));
  }
  if (line) out.push(line);
  out.push('~>');
  return out.join('\n');
}

export async function defaultDeflate(u8) {
  const cs = new CompressionStream('deflate');
  const w = cs.writable.getWriter();
  w.write(u8);
  w.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

export async function exportEPS(D, A, analyses, opt = {}) {
  const W = D.art.W, H = D.art.H;
  const k = opt.half ? 0.5 : 1;
  const iw = Math.round(W * k), ih = Math.round(H * k);
  const e = getEnv(opt.env || A.env);
  const deflate = opt.deflate || defaultDeflate;
  const rasterBg = D.bg.show && (D.bg.mode === 'plate' || D.fx.light.on || D.fx.vignette.on);
  const vecBg = D.bg.show && !rasterBg;
  const out = [], notes = [];
  const P = (x, y) => N2(x) + ' ' + N2(H - y);
  const c = e.makeCanvas(iw, ih);
  const g = c.getContext('2d', { willReadFrequently: true });
  let keyColor = null;
  let px;
  if (rasterBg) {
    renderDesign(g, D, A, analyses, k, { layers: { bg: true, motifs: true, text: false, fx: true } });
    notes.push('background texture/lighting is part of the embedded image');
    px = g.getImageData(0, 0, iw, ih).data;
  } else {
    const mot = e.makeCanvas(iw, ih);
    const mg = mot.getContext('2d', { willReadFrequently: true });
    renderDesign(mg, D, A, analyses, k, { layers: { bg: false, motifs: true, text: false, fx: true } });
    if (vecBg) renderDesign(g, D, A, analyses, k, { layers: { bg: true, motifs: false, text: false, fx: false } });
    g.drawImage(mot, 0, 0);
    keyColor = hexToRgb(D.bg.show ? D.bg.color : '#ffffff');
    const a = mg.getImageData(0, 0, iw, ih).data;
    const im = g.getImageData(0, 0, iw, ih);
    const p = im.data;
    for (let i = 0; i < p.length; i += 4) {
      if (a[i + 3] < 3) {
        p[i] = keyColor[0]; p[i + 1] = keyColor[1]; p[i + 2] = keyColor[2];
      } else if (!vecBg) {
        const t = a[i + 3] / 255;
        for (let q = 0; q < 3; q++) p[i + q] = Math.round(a[i + q] * t + keyColor[q] * (1 - t));
      }
    }
    g.putImageData(im, 0, 0);
    // putImageData wrote exactly im's pixels back, so the canvas now holds
    // im.data byte-for-byte — re-reading it would allocate a second 100 MB
    // copy for nothing at 5000x5000. Reuse im.data instead.
    px = im.data;
    mot.width = mot.height = 1;
  }
  const rgb = new Uint8Array(iw * ih * 3);
  for (let i = 0, j = 0; i < px.length; i += 4) {
    rgb[j++] = px[i]; rgb[j++] = px[i + 1]; rgb[j++] = px[i + 2];
  }
  c.width = c.height = 1;
  const data = ascii85(await deflate(rgb));
  out.push('gsave', '0 0 m ' + W + ' 0 l ' + W + ' ' + H + ' l 0 ' + H + ' l h clip newpath');
  if (vecBg) {
    out.push('% Vector background colour');
    out.push(PSRGB(D.bg.color) + ' rg 0 0 ' + W + ' ' + H + ' R');
    if (D.grad.show && D.grad.type !== 'none') {
      out.push('% Vector background gradient (solid bands)');
      const G = D.grad, B = 256, bgc = D.bg.color;
      if (G.type === 'radial') {
        const R0 = Math.hypot(W, H) / 2;
        for (let i = B; i >= 1; i--) {
          const t = i / B, col = mix(bgc, mix(G.c1, G.c2, t), G.amount);
          out.push(PSRGB(col) + ' rg ' + N2(W / 2 + R0 * t) + ' ' + N2(H / 2) + ' m ' + N2(W / 2) + ' ' + N2(H / 2) + ' ' + N2(R0 * t) + ' 0 360 arc h f');
        }
      } else {
        const a = G.angle * RAD, ca = Math.cos(a), sa = Math.sin(a);
        const L = (Math.abs(ca) * W + Math.abs(sa) * H) / 2, ext = Math.hypot(W, H);
        for (let i = 0; i < B; i++) {
          const t0 = i / B, t1 = (i + 1.02) / B;
          const col = mix(bgc, mix(G.c1, G.c2, (i + 0.5) / B), G.amount);
          const d0 = -L + 2 * L * t0, d1 = -L + 2 * L * t1;
          const pt = (d, ee) => [W / 2 + ca * d - sa * ee, H / 2 + sa * d + ca * ee];
          const q = [pt(d0, -ext), pt(d1, -ext), pt(d1, ext), pt(d0, ext)];
          out.push(PSRGB(col) + ' rg ' + q.map((v, j) => P(v[0], v[1]) + (j ? ' l' : ' m')).join(' ') + ' h f');
        }
      }
    }
  }
  out.push('% Embedded raster image: illustrated motifs' + (rasterBg ? ' and background' : '') + ' (' + iw + ' x ' + ih + ' px)');
  out.push('gsave 0 0 translate ' + W + ' ' + H + ' scale /DeviceRGB setcolorspace');
  out.push('<< /ImageType ' + (keyColor ? 4 : 1) + ' /Width ' + iw + ' /Height ' + ih + ' /BitsPerComponent 8 /Decode [0 1 0 1 0 1] /ImageMatrix [' + iw + ' 0 0 -' + ih + ' 0 ' + ih + ']' + (keyColor ? ' /MaskColor [' + keyColor.join(' ') + ']' : '') + ' /DataSource currentfile /ASCII85Decode filter /FlateDecode filter >> image');
  out.push(data, 'grestore');
  // Vector text.
  const fonts = new Set();
  const measure = opt.measure || null;
  for (const t of D.texts) {
    if (t.hidden || !t.text) continue;
    const m = textMatrix(t, D);
    const col = t.op < 1 ? mix(D.bg.color, t.color, t.op) : t.color;
    if (opt.outline && measure && opt.outlineProvider) {
      const { el, d } = textModel(t, D);
      const { glyphs } = layoutGlyphOutlines(el, d, measure, opt.outlineProvider);
      out.push('% Text (outlined vector): ' + t.text.replace(/[^\x20-\x7e]/g, '?').slice(0, 40));
      out.push(PSRGB(col) + ' rg');
      for (const gl of glyphs) {
        out.push(
          gl.map((c2) => (c2[0] === 'M'
            ? P(...applyM(m, c2[1], c2[2])) + ' m'
            : c2[0] === 'L'
              ? P(...applyM(m, c2[1], c2[2])) + ' l'
              : c2[0] === 'C'
                ? P(...applyM(m, c2[1], c2[2])) + ' ' + P(...applyM(m, c2[3], c2[4])) + ' ' + P(...applyM(m, c2[5], c2[6])) + ' c'
                : 'h')).join('\n'),
          'f',
        );
      }
      continue;
    }
    if (!measure) {
      notes.push('text exported without outlines (no font measure available)');
      continue;
    }
    const L = textLayoutOf(t, D, measure);
    out.push('% Text (live): ' + t.text.replace(/[^\x20-\x7e]/g, '?').slice(0, 40));
    for (const ln of L.live) {
      if (!ln.str.trim()) continue;
      if (/^[\x20-\x7e]*$/.test(ln.str)) {
        fonts.add(L.ps);
        const q = applyM(m, ln.x, ln.y);
        out.push(PSRGB(col) + ' rg /' + L.ps + ' findfont ' + N2(L.size) + ' scalefont setfont');
        out.push('gsave ' + P(q[0], q[1]) + ' translate ' + N2(-t.r) + ' rotate 0 0 moveto ' + N2(L.trackPx) + ' 0 ' + psString(ln.str) + ' ashow grestore');
      } else {
        notes.push('a line with accented characters was outlined');
      }
    }
  }
  out.push('grestore');
  const head = [
    '%!PS-Adobe-3.0 EPSF-3.0',
    '%%Creator: Background Variation Studio',
    '%%Title: ' + (opt.title || 'Background').replace(/[^\x20-\x7e]/g, ''),
    '%%CreationDate: ' + new Date().toISOString(),
    '%%BoundingBox: 0 0 ' + W + ' ' + H,
    '%%HiResBoundingBox: 0.0000 0.0000 ' + W + '.0000 ' + H + '.0000',
    '%%DocumentData: Clean7Bit',
    '%%LanguageLevel: 3',
    '%%Pages: 1',
    ...(fonts.size ? ['%%DocumentNeededResources: ' + [...fonts].map((f) => 'font ' + f).join('\n%%+ ')] : []),
    '% Contents: vector background ' + (vecBg ? 'yes' : 'no') + ', embedded raster image yes (' + iw + 'x' + ih + '), vector text ' + (D.texts.some((t) => !t.hidden && t.text) ? 'yes' : 'none'),
    '%%EndComments',
    '%%BeginProlog',
    '/OPS 24 dict def OPS begin',
    '/m {moveto} bind def /l {lineto} bind def /c {curveto} bind def /h {closepath} bind def',
    '/f {fill} bind def /rg {setrgbcolor} bind def',
    '/R {4 -2 roll moveto dup 0 exch rlineto exch 0 rlineto neg 0 exch rlineto closepath fill} bind def',
    'end',
    '%%EndProlog',
    '%%Page: 1 1',
    'OPS begin',
  ];
  const text = head.concat(out, ['end', 'showpage', '%%Trailer', '%%EOF', '']).join('\n');
  return { text, notes, vecBg, rasterBg, iw, ih };
}

export function validateEPS(txt, W, H) {
  const errs = [];
  if (!txt.startsWith('%!PS-Adobe-3.0 EPSF-3.0')) errs.push('missing EPS header');
  if (!txt.includes(`%%BoundingBox: 0 0 ${W} ${H}`)) errs.push('BoundingBox mismatch');
  if (!txt.includes('%%EOF')) errs.push('missing %%EOF');
  if (!txt.includes('showpage')) errs.push('missing showpage');
  // The embedded raster is ASCII85 text: the trigram "NaN" occurs in it by
  // chance (~1-2 per MB of payload), so the undefined/NaN check must only
  // run on the PostScript code around the payload — never on the payload
  // itself. This was the live EPS failure: at full artboard sizes the
  // payload is ~1 MB and the check tripped on random base85 bytes, so
  // doEPS threw "EPS check failed: undefined/NaN in output" even though
  // the EPS was valid. '~' is outside the base85 alphabet, so the EOD
  // marker '~>' occurs exactly once, at the end of the payload.
  const ds = txt.indexOf('/DataSource currentfile');
  if (ds >= 0) {
    const eod = txt.indexOf('~>', ds);
    if (eod < 0) errs.push('raster payload is truncated');
    else if (/undefined|NaN/.test(txt.slice(0, ds) + txt.slice(eod + 2))) errs.push('undefined/NaN in output');
  } else if (/undefined|NaN/.test(txt)) errs.push('undefined/NaN in output');
  const paths = (txt.match(/\bm\b/g) || []).length;
  return { ok: errs.length === 0, errs, paths };
}

// ---------------------------------------------------------------------------
// Procedural reference presets.
//
// The artifact shipped 9 x ~2 MB reference PNGs. Those are NOT bundled:
// each reference is a procedural preset derived from its measured palette
// and motif inventory (see ARTIFACT-SPEC.md), painted with the canvas 2D
// motif painters below, then run through the artifact's own analyze() — so
// the whole downstream pipeline (variations, similarity, exports) is
// unchanged and the tool works fully without the original files. User
// upload keeps working (same IndexedDB + panel-split path as the artifact).
//
// Trade-off: outputs are clean illustrated backgrounds (flat colours, soft
// shading) rather than photographic ones. The painters keep the originals'
// palettes, motif types and layouts, so a variation of a preset still reads
// as the same design family.
//
// Painting note: analyze() extracts motifs by distance from the background,
// so low-contrast motifs get faint alpha. On light backgrounds the "white"
// motifs are therefore painted in pale icy tones (#e6edf0 range) instead of
// pure white — they read as white/silver to the eye but extract cleanly.
// On dark backgrounds pure white is used (full contrast).
// ---------------------------------------------------------------------------
export const PRESET_W = 1536;
export const PRESET_H = 1024;

function withTransform(g, x, y, rot, fn) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  fn();
  g.restore();
}

function paintSnowflake(g, x, y, r, color) {
  withTransform(g, x, y, 0, () => {
    g.strokeStyle = color;
    g.lineWidth = Math.max(1.2, r * 0.09);
    g.lineCap = 'round';
    for (let a = 0; a < 6; a++) {
      const ang = (a * Math.PI) / 3;
      const c = Math.cos(ang), s = Math.sin(ang);
      const px = (u, v) => [u * c - v * s, u * s + v * c];
      const [x1, y1] = px(r, 0);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(x1, y1);
      g.stroke();
      for (const t of [0.45, 0.7]) {
        for (const side of [-1, 1]) {
          const [bx, by] = px(r * t, 0);
          const [tx, ty] = px(r * t + r * 0.28, side * r * 0.22);
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(tx, ty);
          g.stroke();
        }
      }
    }
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, r * 0.1, 0, Math.PI * 2);
    g.fill();
  });
}

function paintStar4(g, x, y, r, color) {
  withTransform(g, x, y, 0, () => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, -r);
    g.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0);
    g.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
    g.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0);
    g.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
    g.fill();
  });
}

function paintBauble(g, x, y, r, body, dark, gold) {
  // String + cap.
  g.strokeStyle = '#8a8a8a';
  g.lineWidth = Math.max(1, r * 0.05);
  g.beginPath();
  g.moveTo(x, y - r * 1.7);
  g.lineTo(x, y - r * 0.95);
  g.stroke();
  g.fillStyle = gold;
  g.fillRect(x - r * 0.14, y - r * 1.08, r * 0.28, r * 0.18);
  // Body: radial highlight + ribs.
  const gr = g.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.08, x, y, r * 1.15);
  gr.addColorStop(0, 'rgba(255,255,255,0.65)');
  gr.addColorStop(0.3, body);
  gr.addColorStop(1, dark);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  g.strokeStyle = dark;
  g.globalAlpha = 0.35;
  g.lineWidth = Math.max(1, r * 0.05);
  for (const f of [-0.6, -0.3, 0, 0.3, 0.6]) {
    g.beginPath();
    g.moveTo(x + f * r, y - r);
    g.quadraticCurveTo(x + f * r * 1.25, y, x + f * r, y + r);
    g.stroke();
  }
  g.restore();
}

function paintPineSprig(g, x, y, len, rot, color) {
  withTransform(g, x, y, rot, () => {
    g.strokeStyle = color;
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.5, len * 0.035);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, len);
    g.stroke();
    const n = 9;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      const yy = t * len;
      const nl = len * 0.2 * (1 - t * 0.55);
      g.lineWidth = Math.max(1, len * 0.02);
      for (const side of [-1, 1]) {
        g.beginPath();
        g.moveTo(0, yy);
        g.lineTo(side * nl * 0.85, yy - nl * 0.55);
        g.stroke();
      }
    }
  });
}

function paintPineBranch(g, x, y, len, rot, color) {
  withTransform(g, x, y, rot, () => {
    g.strokeStyle = color;
    g.lineCap = 'round';
    g.lineWidth = Math.max(2, len * 0.03);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, len);
    g.stroke();
    const n = 6;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      const yy = t * len;
      const bl = len * 0.42 * (1 - t * 0.5);
      for (const side of [-1, 1]) {
        g.save();
        g.translate(0, yy);
        g.rotate(side * 0.7);
        g.lineWidth = Math.max(1.2, len * 0.018);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, bl);
        g.stroke();
        const m = 6;
        for (let j = 1; j <= m; j++) {
          const tt = j / (m + 1);
          const nl = bl * 0.22 * (1 - tt * 0.5);
          for (const s2 of [-1, 1]) {
            g.beginPath();
            g.moveTo(0, tt * bl);
            g.lineTo(s2 * nl * 0.85, tt * bl - nl * 0.55);
            g.stroke();
          }
        }
        g.restore();
      }
    }
  });
}

function paintCandyCane(g, x, y, len, rot, red, white, env) {
  const w = Math.round(len * 0.62), h = Math.round(len * 1.05);
  const tmp = env.makeCanvas(w, h);
  const t = tmp.getContext('2d');
  const ox = w / 2, oy = h - len * 0.08;
  const path = () => {
    t.beginPath();
    t.moveTo(0, 0);
    t.lineTo(0, -len * 0.6);
    t.quadraticCurveTo(0, -len * 0.95, len * 0.28, -len * 0.95);
    t.quadraticCurveTo(len * 0.52, -len * 0.95, len * 0.52, -len * 0.7);
  };
  t.save();
  t.translate(ox, oy);
  t.strokeStyle = white;
  t.lineWidth = len * 0.16;
  t.lineCap = 'round';
  path();
  t.stroke();
  // Red diagonal stripes clipped to the cane (source-atop).
  t.globalCompositeOperation = 'source-atop';
  t.save();
  t.rotate(-Math.PI / 4);
  t.fillStyle = red;
  for (let yy = -len * 1.4; yy < len * 0.4; yy += len * 0.34) {
    t.fillRect(-len, yy, len * 2, len * 0.17);
  }
  t.restore();
  t.restore();
  withTransform(g, x, y, rot, () => {
    g.drawImage(tmp, -w / 2, -h + len * 0.08);
  });
}

function paintHolly(g, x, y, r, rot, green, dark, red) {
  withTransform(g, x, y, rot, () => {
    for (const a of [-0.7, 0, 0.7]) {
      g.save();
      g.rotate(a);
      g.fillStyle = green;
      g.strokeStyle = dark;
      g.lineWidth = Math.max(1, r * 0.03);
      const L = r, Wd = r * 0.42;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Wd * 0.5, -L * 0.22);
      g.lineTo(Wd * 0.3, -L * 0.38);
      g.lineTo(Wd * 0.62, -L * 0.55);
      g.lineTo(Wd * 0.28, -L * 0.7);
      g.lineTo(Wd * 0.42, -L * 0.86);
      g.lineTo(0, -L);
      g.lineTo(-Wd * 0.42, -L * 0.86);
      g.lineTo(-Wd * 0.28, -L * 0.7);
      g.lineTo(-Wd * 0.62, -L * 0.55);
      g.lineTo(-Wd * 0.3, -L * 0.38);
      g.lineTo(-Wd * 0.5, -L * 0.22);
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = dark;
      g.globalAlpha = 0.5;
      g.beginPath();
      g.moveTo(0, -L * 0.08);
      g.lineTo(0, -L * 0.92);
      g.stroke();
      g.globalAlpha = 1;
      g.restore();
    }
    // Berries at the base.
    for (const [bx, by, br] of [[-r * 0.2, r * 0.12, r * 0.17], [r * 0.18, r * 0.1, r * 0.18], [0, r * 0.3, r * 0.16]]) {
      g.fillStyle = red;
      g.beginPath();
      g.arc(bx, by, br, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath();
      g.arc(bx - br * 0.3, by - br * 0.3, br * 0.3, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function paintBow(g, x, y, r, rot, color, dark) {
  withTransform(g, x, y, rot, () => {
    g.fillStyle = color;
    g.strokeStyle = dark;
    g.lineWidth = Math.max(1, r * 0.03);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(side * r * 0.5, -r * 0.75, side * r * 1.15, -r * 0.7, side * r * 1.05, -r * 0.05);
      g.bezierCurveTo(side * r * 1.1, r * 0.5, side * r * 0.45, r * 0.42, 0, 0);
      g.closePath();
      g.fill();
      g.stroke();
    }
    // Tails.
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * r * 0.08, r * 0.15);
      g.lineTo(side * r * 0.5, r * 0.95);
      g.lineTo(side * r * 0.18, r * 0.95);
      g.lineTo(-side * r * 0.05, r * 0.2);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.fillStyle = dark;
    g.beginPath();
    g.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    g.fill();
  });
}

function paintPinecone(g, x, y, r, rot, brown, dark) {
  withTransform(g, x, y, rot, () => {
    g.fillStyle = brown;
    g.strokeStyle = dark;
    g.lineWidth = Math.max(1, r * 0.04);
    for (let row = 0; row < 5; row++) {
      const yy = -r + row * r * 0.42;
      const w = r * (1.05 - row * 0.16);
      const n = 4 - Math.min(2, row >> 1);
      for (let i = 0; i < n; i++) {
        const xx = -w / 2 + (i + 0.5) * (w / n) + (row % 2 ? w / n / 2 : 0);
        if (xx > w / 2) continue;
        g.beginPath();
        g.arc(xx, yy, r * 0.24, Math.PI, 0);
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
  });
}

function paintBerries(g, x, y, r, red) {
  const pts = [[0, 0, 0.38], [-0.55, 0.35, 0.32], [0.55, 0.32, 0.33], [-0.3, -0.5, 0.3], [0.32, -0.48, 0.29]];
  for (const [dx, dy, s] of pts) {
    g.fillStyle = red;
    g.beginPath();
    g.arc(x + dx * r, y + dy * r, s * r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath();
    g.arc(x + dx * r - s * r * 0.3, y + dy * r - s * r * 0.3, s * r * 0.28, 0, Math.PI * 2);
    g.fill();
  }
}

// Scatter helper: n placements inside the frame with a margin.
function scatter(rng, W, H, n, margin = 50) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push([margin + rng.f() * (W - margin * 2), margin + rng.f() * (H - margin * 2)]);
  }
  return out;
}

export const PRESETS = [
  {
    id: 'xmas1', name: 'Blush pine & snowflakes', bg: '#f6d3c4',
    paint(g, W, H, rng, env) {
      const u = W / 1536;
      for (const [x, y] of scatter(rng, W, H, 55)) paintSnowflake(g, x, y, rng.range(8, 26) * u, '#ffffff');
      for (const [x, y] of scatter(rng, W, H, 14)) paintPineSprig(g, x, y, rng.range(60, 150) * u, rng.range(0, Math.PI * 2), '#2f6b4f');
      for (const [x, y] of scatter(rng, W, H, 22)) paintBerries(g, x, y, rng.range(12, 20) * u, '#c8102e');
      for (const [x, y] of scatter(rng, W, H, 12)) paintStar4(g, x, y, rng.range(10, 24) * u, '#e8b64c');
    },
  },
  {
    id: 'xmas2', name: 'Burgundy pinecones', bg: '#580808',
    paint(g, W, H, rng, env) {
      const u = W / 1536;
      for (const [x, y] of scatter(rng, W, H, 50)) paintSnowflake(g, x, y, rng.range(8, 24) * u, '#ffffff');
      for (const [x, y] of scatter(rng, W, H, 12)) paintPineSprig(g, x, y, rng.range(70, 150) * u, rng.range(0, Math.PI * 2), '#2e5b3f');
      for (const [x, y] of scatter(rng, W, H, 8)) paintPinecone(g, x, y, rng.range(30, 55) * u, rng.range(0, Math.PI * 2), '#8a5a2b', '#5f3a1a');
      for (const [x, y] of scatter(rng, W, H, 14)) paintStar4(g, x, y, rng.range(10, 22) * u, '#e8b64c');
      for (const [x, y] of scatter(rng, W, H, 16)) paintBerries(g, x, y, rng.range(10, 18) * u, '#c8102e');
    },
  },
  {
    id: 'xmas3', name: 'Candy canes & holly', bg: '#f7f4ec',
    paint(g, W, H, rng, env) {
      const u = W / 1536;
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 5; col++) {
          const x = (col + 0.5) * (W / 5) + rng.range(-30, 30) * u;
          const y = (row + 0.62) * (H / 3) + rng.range(-20, 20) * u;
          paintCandyCane(g, x, y, rng.range(220, 330) * u, rng.range(-0.24, 0.24), '#d21f2b', '#ffffff', env);
        }
      }
      for (const [x, y] of scatter(rng, W, H, 10)) paintHolly(g, x, y, rng.range(55, 90) * u, rng.range(0, Math.PI * 2), '#2e6b3c', '#1e4d2a', '#c8102e');
    },
  },
  {
    id: 'xmas4', name: 'Cream bows & holly', bg: '#f8f4e0',
    paint(g, W, H, rng, env) {
      const u = W / 1536;
      for (const [x, y] of scatter(rng, W, H, 8)) paintBow(g, x, y, rng.range(60, 110) * u, rng.range(0, Math.PI * 2), '#c8102e', '#7d0a1a');
      for (const [x, y] of scatter(rng, W, H, 12)) paintHolly(g, x, y, rng.range(50, 85) * u, rng.range(0, Math.PI * 2), '#2e6b3c', '#1e4d2a', '#c8102e');
      for (const [x, y] of scatter(rng, W, H, 40)) paintSnowflake(g, x, y, rng.range(6, 14) * u, '#e6e2d2');
      for (const [x, y] of scatter(rng, W, H, 12)) paintStar4(g, x, y, rng.range(10, 20) * u, '#e8b64c');
    },
  },
  {
    id: 'xmas5', name: 'Snowy pine & ornaments', bg: '#f7f4ec',
    paint(g, W, H, rng, env) {
      const u = W / 1536;
      const starts = [[120, -40], [560, -40], [1000, -40], [1420, -40], [-40, 500]];
      for (const [x, y] of starts) paintPineBranch(g, x * u, y * u, rng.range(500, 800) * u, (-35 + rng.range(-10, 10)) * (Math.PI / 180), '#2f6b4f');
      for (let i = 0; i < 10; i++) {
        const x = (i + 0.5) * (W / 10) + rng.range(-40, 40) * u;
        paintBauble(g, x, rng.range(180, 420) * u, rng.range(40, 70) * u, '#c8102e', '#7d0a1a', '#e8b64c');
      }
      for (const [x, y] of scatter(rng, W, H, 20)) paintBerries(g, x, y, rng.range(10, 16) * u, '#c8102e');
    },
  },
  {
    id: 'xmas6', name: 'Holly & sparkles', bg: '#f7f4ec',
    paint(g, W, H, rng, env) {
      const u = W / 1536;
      for (const [x, y] of scatter(rng, W, H, 7)) paintHolly(g, x, y, rng.range(120, 200) * u, rng.range(0, Math.PI * 2), '#2e6b3c', '#1e4d2a', '#c8102e');
      for (const [x, y] of scatter(rng, W, H, 12)) paintBerries(g, x, y, rng.range(14, 22) * u, '#c8102e');
      for (const [x, y] of scatter(rng, W, H, 30)) paintStar4(g, x, y, rng.range(8, 18) * u, rng.pick(['#cdd6da', '#ffffff', '#e6edf0']));
    },
  },
  {
    id: 'xmas7', name: 'Red ornaments & pine', bg: '#f7f4ec',
    paint(g, W, H, rng, env) {
      const u = W / 1536;
      for (const [x, y] of scatter(rng, W, H, 9)) paintBauble(g, x, y, rng.range(60, 110) * u, '#c8102e', '#7d0a1a', '#e8b64c');
      for (const [x, y] of scatter(rng, W, H, 10)) paintPineSprig(g, x, y, rng.range(80, 160) * u, rng.range(0, Math.PI * 2), '#2f6b4f');
      for (const [x, y] of scatter(rng, W, H, 40)) paintSnowflake(g, x, y, rng.range(8, 16) * u, '#d21f2b');
    },
  },
  {
    id: 'xmas8', name: 'Evergreen baubles', bg: '#0a2a18',
    paint(g, W, H, rng, env) {
      const u = W / 1536;
      for (const [x, y] of scatter(rng, W, H, 10)) paintBauble(g, x, y, rng.range(50, 90) * u, '#c8102e', '#7d0a1a', '#e8b64c');
      for (const [x, y] of scatter(rng, W, H, 40)) paintSnowflake(g, x, y, rng.range(8, 22) * u, '#ffffff');
      for (const [x, y] of scatter(rng, W, H, 16)) paintStar4(g, x, y, rng.range(10, 22) * u, '#e8b64c');
      for (const [x, y] of scatter(rng, W, H, 8)) paintPineSprig(g, x, y, rng.range(70, 140) * u, rng.range(0, Math.PI * 2), '#3a7d4f');
    },
  },
  {
    id: 'xmas9', name: 'Ivory pine & stars', bg: '#f8f4e0',
    paint(g, W, H, rng, env) {
      const u = W / 1536;
      for (const [x, y] of scatter(rng, W, H, 50)) {
        paintSnowflake(g, x, y, rng.range(8, 22) * u, rng.chance(0.6) ? '#e8b64c' : '#e6edf0');
      }
      for (const [x, y] of scatter(rng, W, H, 10)) paintPineSprig(g, x, y, rng.range(70, 150) * u, rng.range(0, Math.PI * 2), '#2f6b4f');
      for (const [x, y] of scatter(rng, W, H, 16)) paintBerries(g, x, y, rng.range(10, 18) * u, '#c8102e');
      for (const [x, y] of scatter(rng, W, H, 12)) paintStar4(g, x, y, rng.range(10, 20) * u, '#c8102e');
    },
  },
];

export const PRESET_IDS = PRESETS.map((p) => p.id);

// Paint a preset's original to a canvas (deterministic for a given seed).
export function paintPreset(preset, env, seed = 1, W = PRESET_W, H = PRESET_H) {
  const e = getEnv(env);
  const c = e.makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = preset.bg;
  g.fillRect(0, 0, W, H);
  const rng = rngFrom(hash32(seed, preset.id));
  preset.paint(g, W, H, rng, e);
  return c;
}

// Analyse a preset (paint + the artifact's analyze). Returns {canvas, analysis}.
export function analyzePreset(preset, env, seed = 1) {
  const e = getEnv(env);
  const canvas = paintPreset(preset, e, seed);
  const id = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const analysis = analyze(id, e, canvas);
  analysis.refId = preset.id;
  return { canvas, analysis };
}
