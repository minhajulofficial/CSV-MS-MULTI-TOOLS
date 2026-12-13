// Vectorizer Pro engine — pure functions, no DOM (runs in a Web Worker
// and in tests). Raster → clean, smooth, layered SVG:
//
//  1. light edge-preserving denoise (blur only where colour is close)
//  2. colour quantisation: k-means++ in CIE Lab, similar colours merged
//  3. label-map cleanup: majority filter + small-region merge (no specks)
//  4. stacked layers: each layer's shape also covers every layer above
//     it, so there are never hairline gaps between colours
//  5. sub-pixel contours: marching squares on a lightly blurred mask
//  6. corner detection → straight lines (snapped to the axes when nearly
//     horizontal/vertical) and smooth cubic Béziers (Schneider fit)
//  7. per-region linear gradients fitted from the original pixels
//
// Modes: 'color' (full colour), 'gradient' (colour + fitted gradients),
// 'onecolor' (one ink colour, Otsu threshold), 'silhouette' (solid shape
// of the subject; holes enclosed by the subject are filled).

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r2 = (v) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------- colour
function srgbToLin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) LIN[i] = srgbToLin(i);
function rgbToLab(r, g, b, out, o) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  let y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  let z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x); y = f(y); z = f(z);
  out[o] = 116 * y - 16; out[o + 1] = 500 * (x - y); out[o + 2] = 200 * (y - z);
}
export const hex = (r, g, b) => `#${[r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;

function makeRng(seed = 12345) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- filters
// Separable box blur on a Float32 single channel (r = radius), edges
// clamped. Tight loops, no per-pixel calls — this runs once per layer.
function boxBlur(src, W, H, r, tmp, out) {
  if (r <= 0) { out.set(src); return out; }
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    let acc = src[row] * (r + 1);
    for (let i = 1; i <= r; i++) acc += src[row + (i < W ? i : W - 1)];
    for (let x = 0; x < W; x++) {
      tmp[row + x] = acc * k;
      const add = x + r + 1, rem = x - r;
      acc += src[row + (add < W ? add : W - 1)] - src[row + (rem > 0 ? rem : 0)];
    }
  }
  // Vertical pass row by row (cache friendly): one running sum per column.
  const acc = new Float32Array(W);
  for (let x = 0; x < W; x++) acc[x] = tmp[x] * (r + 1);
  for (let i = 1; i <= r; i++) { const row = (i < H ? i : H - 1) * W; for (let x = 0; x < W; x++) acc[x] += tmp[row + x]; }
  for (let y = 0; y < H; y++) {
    const row = y * W, add = (y + r + 1 < H ? y + r + 1 : H - 1) * W, rem = (y - r > 0 ? y - r : 0) * W;
    for (let x = 0; x < W; x++) {
      out[row + x] = acc[x] * k;
      acc[x] += tmp[add + x] - tmp[rem + x];
    }
  }
  return out;
}
// ~Gaussian via 3 box passes.
function gauss(src, W, H, sigma) {
  if (sigma < 0.3) return src.slice();
  const r = Math.max(1, Math.round(sigma * 0.8));
  const tmp = new Float32Array(W * H), a = new Float32Array(W * H), b = new Float32Array(W * H);
  boxBlur(src, W, H, r, tmp, a);
  boxBlur(a, W, H, r, tmp, b);
  return boxBlur(b, W, H, r, tmp, a);
}

// Edge-preserving smoothing: average with the 3×3 neighbours whose Lab
// distance is under `tol` (a cheap bilateral). Removes JPEG noise and
// grain without moving edges.
function denoiseLab(lab, W, H, tol, passes) {
  let cur = lab;
  const t2 = tol * tol;
  for (let p = 0; p < passes; p++) {
    const out = new Float32Array(cur.length);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 3;
        const L = cur[i], A = cur[i + 1], B = cur[i + 2];
        let sl = 0, sa = 0, sb = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx; if (xx < 0 || xx >= W) continue;
            const j = (yy * W + xx) * 3;
            const d = (cur[j] - L) ** 2 + (cur[j + 1] - A) ** 2 + (cur[j + 2] - B) ** 2;
            if (d <= t2) { sl += cur[j]; sa += cur[j + 1]; sb += cur[j + 2]; n++; }
          }
        }
        out[i] = sl / n; out[i + 1] = sa / n; out[i + 2] = sb / n;
      }
    }
    cur = out;
  }
  return cur;
}

// ---------------------------------------------------------------- k-means
function kmeans(lab, N, mask, k, rng, iters = 14) {
  // Sample up to 60k pixels.
  const idx = [];
  const step = Math.max(1, Math.floor(N / 60000));
  for (let i = 0; i < N; i += step) if (!mask || mask[i]) idx.push(i);
  if (!idx.length) return [];
  k = Math.min(k, idx.length);
  const C = [];
  const first = idx[Math.floor(rng() * idx.length)] * 3;
  C.push([lab[first], lab[first + 1], lab[first + 2]]);
  const d2 = new Float64Array(idx.length).fill(Infinity);
  while (C.length < k) {
    const c = C[C.length - 1];
    let sum = 0;
    for (let s = 0; s < idx.length; s++) {
      const j = idx[s] * 3;
      const d = (lab[j] - c[0]) ** 2 + (lab[j + 1] - c[1]) ** 2 + (lab[j + 2] - c[2]) ** 2;
      if (d < d2[s]) d2[s] = d;
      sum += d2[s];
    }
    if (sum === 0) break;
    let t = rng() * sum, pick = 0;
    for (let s = 0; s < idx.length; s++) { t -= d2[s]; if (t <= 0) { pick = s; break; } }
    const j = idx[pick] * 3;
    C.push([lab[j], lab[j + 1], lab[j + 2]]);
  }
  const assign = new Int32Array(idx.length);
  for (let it = 0; it < iters; it++) {
    const acc = C.map(() => [0, 0, 0, 0]);
    for (let s = 0; s < idx.length; s++) {
      const j = idx[s] * 3;
      let best = 0, bd = Infinity;
      for (let c = 0; c < C.length; c++) {
        const d = (lab[j] - C[c][0]) ** 2 + (lab[j + 1] - C[c][1]) ** 2 + (lab[j + 2] - C[c][2]) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      assign[s] = best;
      const a = acc[best]; a[0] += lab[j]; a[1] += lab[j + 1]; a[2] += lab[j + 2]; a[3]++;
    }
    let moved = 0;
    for (let c = 0; c < C.length; c++) {
      const a = acc[c];
      if (!a[3]) continue;
      const nc = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
      moved += Math.abs(nc[0] - C[c][0]) + Math.abs(nc[1] - C[c][1]) + Math.abs(nc[2] - C[c][2]);
      C[c] = nc;
    }
    if (moved < 0.05 * C.length) break;
  }
  return C;
}

// Merge centres closer than `de` (ΔE76), weighted by population.
function mergeCentres(C, counts, de) {
  const items = C.map((c, i) => ({ c, n: counts[i] || 0 })).filter((x) => x.n > 0);
  let merged = true;
  while (merged && items.length > 1) {
    merged = false;
    let bi = -1, bj = -1, bd = Infinity;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i].c, b = items[j].c;
      const d = Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    if (bd < de) {
      const A = items[bi], B = items[bj], n = A.n + B.n;
      A.c = [(A.c[0] * A.n + B.c[0] * B.n) / n, (A.c[1] * A.n + B.c[1] * B.n) / n, (A.c[2] * A.n + B.c[2] * B.n) / n];
      A.n = n; items.splice(bj, 1); merged = true;
    }
  }
  return items.map((x) => x.c);
}

function labelPixels(lab, N, C, mask) {
  const lbl = new Int16Array(N).fill(-1);
  for (let i = 0; i < N; i++) {
    if (mask && !mask[i]) continue;
    const j = i * 3;
    let best = 0, bd = Infinity;
    for (let c = 0; c < C.length; c++) {
      const d = (lab[j] - C[c][0]) ** 2 + (lab[j + 1] - C[c][1]) ** 2 + (lab[j + 2] - C[c][2]) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    lbl[i] = best;
  }
  return lbl;
}

// 3×3 majority filter (keeps -1 = transparent untouched).
function majority(lbl, W, H, K, passes) {
  let cur = lbl;
  const cnt = new Int32Array(K + 1);
  for (let p = 0; p < passes; p++) {
    const out = cur.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const me = cur[i];
      if (me < 0) continue;
      let bestL = me, bestN = 0;
      const seen = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const l = cur[i + dy * W + dx];
        if (l < 0) continue;
        if (!cnt[l]) seen.push(l);
        cnt[l]++;
      }
      for (const l of seen) { if (cnt[l] > bestN) { bestN = cnt[l]; bestL = l; } }
      for (const l of seen) cnt[l] = 0;
      if (bestN >= 5) out[i] = bestL;
    }
    cur = out;
  }
  return cur;
}

// Merge 4-connected regions smaller than minArea into the neighbouring
// label they share the longest border with.
function mergeSmall(lbl, W, H, minArea, centres = null) {
  const N = W * H;
  for (let round = 0; round < 3; round++) {
    const comp = new Int32Array(N).fill(-1);
    const stack = new Int32Array(N);
    let changed = 0;
    for (let s = 0; s < N; s++) {
      if (comp[s] >= 0 || lbl[s] < 0) continue;
      const L = lbl[s];
      let sp = 0, size = 0, edge = 0;
      stack[sp++] = s; comp[s] = s;
      const members = [];
      const border = new Map();
      while (sp) {
        const i = stack[--sp];
        members.push(i); size++;
        const x = i % W, y = (i - x) / W;
        const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
        let onEdge = false;
        for (const j of nb) {
          if (j < 0) continue;
          const lj = lbl[j];
          if (lj === L) { if (comp[j] < 0) { comp[j] = s; stack[sp++] = j; } }
          else { onEdge = true; if (lj >= 0) border.set(lj, (border.get(lj) || 0) + 1); }
        }
        if (onEdge) edge++;
      }
      if (!border.size) continue;
      let target = -1;
      if (size < minArea) {
        let bn = -1;
        border.forEach((n, l) => { if (n > bn) { bn = n; target = l; } });
      } else if (centres && edge / size > 0.5 && size < minArea * 80) {
        // Thin component: an anti-alias / JPEG halo if its colour lies
        // between the two colours it separates. Real thin lines (a dark
        // outline, a frame border) have their own colour and stay.
        const nbs = [...border.entries()].sort((a, b) => b[1] - a[1]);
        const c = centres[L];
        const a = centres[nbs[0][0]], b = nbs[1] ? centres[nbs[1][0]] : null;
        const dA = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
        let between = dA < 6;
        let pick = nbs[0][0];
        if (b && !between) {
          const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          const L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
          const t = Math.max(0, Math.min(1, (ab[0] * ac[0] + ab[1] * ac[1] + ab[2] * ac[2]) / L2));
          const off = Math.hypot(ac[0] - ab[0] * t, ac[1] - ab[1] * t, ac[2] - ab[2] * t);
          between = off < Math.max(5, Math.sqrt(L2) * 0.22);
          pick = t < 0.5 ? nbs[0][0] : nbs[1][0];
        }
        if (between) target = pick;
      }
      if (target >= 0) {
        for (const i of members) lbl[i] = target;
        changed++;
      }
    }
    if (!changed) break;
  }
  return lbl;
}

// Gradient mode: regions that meet along a soft boundary (small colour
// jump across it) are bands of one gradient — join them so the gradient
// fit sees the whole area and no seams appear. Real edges stay.
function mergeSoftBoundaries(lbl, lab, W, H, K, thr) {
  const sumD = new Float64Array(K * K), cnt = new Float64Array(K * K);
  const de = (i, j) => Math.sqrt((lab[i * 3] - lab[j * 3]) ** 2 + (lab[i * 3 + 1] - lab[j * 3 + 1]) ** 2 + (lab[i * 3 + 2] - lab[j * 3 + 2]) ** 2);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x, a = lbl[i];
    if (a < 0) continue;
    const b1 = lbl[i + 1];
    if (b1 >= 0 && b1 !== a) { const k = Math.min(a, b1) * K + Math.max(a, b1); sumD[k] += de(i - 1, i + 2); cnt[k]++; }
    const b2 = lbl[i + W];
    if (b2 >= 0 && b2 !== a) { const k = Math.min(a, b2) * K + Math.max(a, b2); sumD[k] += de(i - W, i + 2 * W); cnt[k]++; }
  }
  const area = new Float64Array(K);
  for (let i = 0; i < lbl.length; i++) if (lbl[i] >= 0) area[lbl[i]]++;
  const big = lbl.length * 0.004; // gradients span big areas; small bits are details
  const parent = [...Array(K).keys()];
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let a = 0; a < K; a++) for (let b = a + 1; b < K; b++) {
    const k = a * K + b;
    if (cnt[k] > 20 && area[a] > big && area[b] > big && sumD[k] / cnt[k] < thr) { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; }
  }
  const map = new Int16Array(K);
  for (let l = 0; l < K; l++) map[l] = find(l);
  for (let i = 0; i < lbl.length; i++) if (lbl[i] >= 0) lbl[i] = map[lbl[i]];
  return lbl;
}

// ---------------------------------------------------------------- contours
// Marching squares on field f (W×H, padded internally) at level 0.5.
// Returns closed loops of [x, y] in pixel-edge coordinates.
function marching(f, W, H) {
  const Wp = W + 2, Hp = H + 2;
  const v = new Float32Array(Wp * Hp);
  for (let y = 0; y < H; y++) v.set(f.subarray(y * W, y * W + W), (y + 1) * Wp + 1);
  const pts = []; // flat x,y per crossing id
  const ids = new Map();
  const link = []; // per crossing: [a, b]
  const cross = (key, x, y) => {
    let id = ids.get(key);
    if (id === undefined) { id = pts.length / 2; ids.set(key, id); pts.push(x, y); link.push(-1, -1); }
    return id;
  };
  const connect = (a, b) => {
    if (link[a * 2] < 0) link[a * 2] = b; else link[a * 2 + 1] = b;
    if (link[b * 2] < 0) link[b * 2] = a; else link[b * 2 + 1] = a;
  };
  const T = 0.5;
  const bin = new Uint8Array(Wp * Hp);
  for (let i = 0; i < bin.length; i++) bin[i] = v[i] > T ? 1 : 0;
  for (let y = 0; y < Hp - 1; y++) {
    const r0 = y * Wp, r1 = r0 + Wp;
    for (let x = 0; x < Wp - 1; x++) {
      const code = (bin[r0 + x] << 3) | (bin[r0 + x + 1] << 2) | (bin[r1 + x + 1] << 1) | bin[r1 + x];
      if (code === 0 || code === 15) continue;
      const a = v[r0 + x], b = v[r0 + x + 1], c = v[r1 + x + 1], d = v[r1 + x];
      // Edge crossings (coords shifted back by the 1px pad, +0.5 so the
      // sample sits at the pixel centre).
      const top = () => cross((y * Wp + x) * 2, x + (T - a) / (b - a) - 0.5, y - 0.5);
      const right = () => cross((y * Wp + x + 1) * 2 + 1, x + 1 - 0.5, y + (T - b) / (c - b) - 0.5);
      const bottom = () => cross(((y + 1) * Wp + x) * 2, x + (T - d) / (c - d) - 0.5, y + 1 - 0.5);
      const left = () => cross((y * Wp + x) * 2 + 1, x - 0.5, y + (T - a) / (d - a) - 0.5);
      switch (code) {
        case 1: case 14: connect(left(), bottom()); break;
        case 2: case 13: connect(bottom(), right()); break;
        case 3: case 12: connect(left(), right()); break;
        case 4: case 11: connect(top(), right()); break;
        case 6: case 9: connect(top(), bottom()); break;
        case 7: case 8: connect(left(), top()); break;
        case 5: case 10: {
          const mid = (a + b + c + d) / 4;
          if ((mid > T) === (code === 5)) { connect(left(), top()); connect(bottom(), right()); }
          else { connect(left(), bottom()); connect(top(), right()); }
          break;
        }
        default: break;
      }
    }
  }
  const n = pts.length / 2;
  const used = new Uint8Array(n);
  const loops = [];
  for (let s = 0; s < n; s++) {
    if (used[s]) continue;
    const loop = [];
    let prev = -1, cur = s;
    while (cur >= 0 && !used[cur]) {
      used[cur] = 1;
      loop.push([pts[cur * 2], pts[cur * 2 + 1]]);
      const a = link[cur * 2], b = link[cur * 2 + 1];
      const nx = a !== prev && !used[a] ? a : (b !== prev && b >= 0 && !used[b] ? b : -1);
      prev = cur; cur = nx;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

const loopArea = (p) => { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[i], r = p[(i + 1) % n]; a += q[0] * r[1] - r[0] * q[1]; } return a / 2; };

// ---------------------------------------------------------------- curve fit
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const len = (a) => Math.hypot(a[0], a[1]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };

function bez(p, t) {
  const u = 1 - t;
  return [u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
    u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]];
}
function chordParams(P) {
  const u = [0];
  for (let i = 1; i < P.length; i++) u.push(u[i - 1] + len(sub(P[i], P[i - 1])));
  const L = u[u.length - 1] || 1;
  return u.map((x) => x / L);
}
function genBez(P, u, t1, t2) {
  const p0 = P[0], p3 = P[P.length - 1];
  let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
  for (let i = 0; i < P.length; i++) {
    const t = u[i], s = 1 - t;
    const b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t;
    const A1 = mul(t1, b1), A2 = mul(t2, b2);
    c00 += dot(A1, A1); c01 += dot(A1, A2); c11 += dot(A2, A2);
    const tmp = sub(P[i], add(mul(p0, b0 + b1), mul(p3, b2 + b3)));
    x0 += dot(A1, tmp); x1 += dot(A2, tmp);
  }
  const det = c00 * c11 - c01 * c01;
  let a1 = 0, a2 = 0;
  if (Math.abs(det) > 1e-12) { a1 = (x0 * c11 - x1 * c01) / det; a2 = (c00 * x1 - c01 * x0) / det; }
  const seg = len(sub(p3, p0));
  if (a1 < seg * 1e-3 || a2 < seg * 1e-3 || a1 > seg * 2 || a2 > seg * 2) { a1 = a2 = seg / 3; }
  return [p0, add(p0, mul(t1, a1)), add(p3, mul(t2, a2)), p3];
}
function maxErr(P, bz, u) {
  let m = 0, at = Math.floor(P.length / 2);
  for (let i = 1; i < P.length - 1; i++) { const d = len(sub(bez(bz, u[i]), P[i])); if (d > m) { m = d; at = i; } }
  return [m, at];
}
function reparam(P, bz, u) {
  return u.map((t, i) => {
    const q = bez(bz, t);
    const q1 = [3 * ((1 - t) ** 2 * (bz[1][0] - bz[0][0]) + 2 * (1 - t) * t * (bz[2][0] - bz[1][0]) + t * t * (bz[3][0] - bz[2][0])), 3 * ((1 - t) ** 2 * (bz[1][1] - bz[0][1]) + 2 * (1 - t) * t * (bz[2][1] - bz[1][1]) + t * t * (bz[3][1] - bz[2][1]))];
    const q2 = [6 * ((1 - t) * (bz[2][0] - 2 * bz[1][0] + bz[0][0]) + t * (bz[3][0] - 2 * bz[2][0] + bz[1][0])), 6 * ((1 - t) * (bz[2][1] - 2 * bz[1][1] + bz[0][1]) + t * (bz[3][1] - 2 * bz[2][1] + bz[1][1]))];
    const d = sub(q, P[i]);
    const den = dot(q1, q1) + dot(d, q2);
    return den ? clamp(t - dot(d, q1) / den, 0, 1) : t;
  });
}
// Schneider: fit P with cubics, tangents t1 (out of start) / t2 (into end, pointing back).
function fitCubic(P, t1, t2, tol, out, depth = 0) {
  if (P.length === 2) {
    const d = len(sub(P[1], P[0])) / 3;
    out.push([P[0], add(P[0], mul(t1, d)), add(P[1], mul(t2, d)), P[1]]);
    return;
  }
  let u = chordParams(P);
  let bz = genBez(P, u, t1, t2);
  let [e, at] = maxErr(P, bz, u);
  if (e <= tol) { out.push(bz); return; }
  if (e <= tol * 4) {
    for (let k = 0; k < 4; k++) {
      u = reparam(P, bz, u); bz = genBez(P, u, t1, t2); [e, at] = maxErr(P, bz, u);
      if (e <= tol) { out.push(bz); return; }
    }
  }
  if (depth > 12 || P.length < 4) { out.push(bz); return; }
  at = clamp(at, 1, P.length - 2);
  const tc = norm(sub(P[at - 1], P[at + 1]));
  fitCubic(P.slice(0, at + 1), t1, tc, tol, out, depth + 1);
  fitCubic(P.slice(at), mul(tc, -1), t2, tol, out, depth + 1);
}

// Tangent estimate at an end of a point run, averaged over a few px.
function endTangent(P, fromStart) {
  const n = P.length;
  // Look a few px past the (slightly rounded) corner for a stable direction.
  const k = Math.min(n - 1, Math.max(3, Math.min(9, Math.floor(n / 4))));
  return fromStart ? norm(sub(P[k], P[0])) : norm(sub(P[n - 1 - k], P[n - 1]));
}


// Total-least-squares line through the interior of a run (corner ends
// trimmed). Returns { p, d, err } — point, unit direction, max residual.
function fitLine(P) {
  const trim = P.length > 12 ? 4 : P.length > 6 ? 1 : 0;
  const Q = P.slice(trim, P.length - trim);
  if (Q.length < 2) return { p: P[0], d: norm(sub(P[P.length - 1], P[0])), err: 0 };
  let mx = 0, my = 0;
  for (const q of Q) { mx += q[0]; my += q[1]; }
  mx /= Q.length; my /= Q.length;
  let a = 0, b = 0, c = 0;
  for (const q of Q) { const x = q[0] - mx, y = q[1] - my; a += x * x; b += x * y; c += y * y; }
  const th = 0.5 * Math.atan2(2 * b, a - c);
  const d = [Math.cos(th), Math.sin(th)];
  let err = 0, ss = 0;
  for (const q of Q) { const e = Math.abs((q[0] - mx) * d[1] - (q[1] - my) * d[0]); ss += e * e; if (e > err) err = e; }
  return { p: [mx, my], d, err, rms: Math.sqrt(ss / Q.length) };
}
function intersect(l1, l2) {
  const det = l1.d[0] * l2.d[1] - l1.d[1] * l2.d[0];
  if (Math.abs(det) < 0.15) return null; // nearly parallel
  const t = ((l2.p[0] - l1.p[0]) * l2.d[1] - (l2.p[1] - l1.p[1]) * l2.d[0]) / det;
  return [l1.p[0] + l1.d[0] * t, l1.p[1] + l1.d[1] * t];
}
const projectOn = (l, q) => { const t = dot(sub(q, l.p), l.d); return add(l.p, mul(l.d, t)); };

// Light smoothing of a closed point loop (keeps corners because the
// window is tiny); removes marching-squares stair noise.
function smoothLoop(L, passes) {
  let cur = L;
  for (let p = 0; p < passes; p++) {
    const n = cur.length, out = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = cur[(i - 1 + n) % n], b = cur[i], c = cur[(i + 1) % n];
      out[i] = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4];
    }
    cur = out;
  }
  return cur;
}

// Smooth an open run, endpoints fixed.
function smoothRun(P, passes) {
  let cur = P;
  for (let p = 0; p < passes; p++) {
    const out = cur.slice();
    for (let i = 1; i < cur.length - 1; i++) out[i] = [(cur[i - 1][0] + 2 * cur[i][0] + cur[i + 1][0]) / 4, (cur[i - 1][1] + 2 * cur[i][1] + cur[i + 1][1]) / 4];
    cur = out;
  }
  return cur;
}

// Drop points closer than `d` to the previous kept one.
function resample(L, d) {
  const out = [L[0]];
  for (let i = 1; i < L.length; i++) if (len(sub(L[i], out[out.length - 1])) >= d) out.push(L[i]);
  if (out.length > 3 && len(sub(out[0], out[out.length - 1])) < d) out.pop();
  return out;
}

// Loop → SVG path data. cornerDeg: turn angle that makes a corner.
function loopToPath(loop, o) {
  // Snap points hugging the image border onto it, so shapes meet the
  // canvas edge exactly (no sliver of the layer below).
  const snapB = (v, max) => (v < 1.2 ? 0 : v > max - 1.2 ? max : v);
  let L = resample(smoothLoop(loop, 1), 0.7).map((q) => [snapB(q[0], o.W), snapB(q[1], o.H)]);
  const n = L.length;
  if (n < 3) return '';
  if (n < 8) return `M${L.map((p) => `${r2(p[0] * o.s)} ${r2(p[1] * o.s)}`).join(' L')}Z`;
  // Corner detection: turn angle over a ±k window, non-max suppressed.
  // Corners: big turn over a ±6 window that is concentrated (most of it
  // already visible over ±2). Smooth arcs turn gradually, so their short-
  // window turn is small relative to the long one and they stay curves.
  const k = 6;
  const turn = new Float32Array(n), turnS = new Float32Array(n);
  const Ld = smoothLoop(L, 3); // detection only: ignores pixel noise
  const ang = (i, w) => {
    const a = norm(sub(Ld[i], Ld[(i - w + n) % n])), b = norm(sub(Ld[(i + w) % n], Ld[i]));
    return Math.acos(clamp(dot(a, b), -1, 1));
  };
  for (let i = 0; i < n; i++) { turn[i] = ang(i, k); turnS[i] = ang(i, 2); }
  const thr = (o.cornerDeg * Math.PI) / 180;
  let corners = [];
  for (let i = 0; i < n; i++) {
    if (turn[i] < thr || turnS[i] < turn[i] * 0.42) continue;
    let isMax = true;
    for (let j = -k; j <= k; j++) if (j && turn[(i + j + n) % n] > turn[i]) { isMax = false; break; }
    if (isMax) corners.push(i);
  }
  // Too many corners → it is noise / a tiny blob: treat as smooth.
  if (corners.length > n / 3) corners = [];
  const P = (i) => L[(i + n) % n];
  const segs = [];
  if (!corners.length) {
    // Closed smooth curve: start anywhere, matching end tangents.
    L = smoothLoop(L, o.smoothPasses);
    const pts = L.concat([L[0]]);
    const kw = Math.min(5, Math.floor(n / 4));
    const t = norm(sub(L[kw], L[n - kw]));
    const out = [];
    fitCubic(pts, t, mul(t, -1), o.tol, out);
    return `M${r2(L[0][0] * o.s)} ${r2(L[0][1] * o.s)}${out.map((b) => `C${r2(b[1][0] * o.s)} ${r2(b[1][1] * o.s)} ${r2(b[2][0] * o.s)} ${r2(b[2][1] * o.s)} ${r2(b[3][0] * o.s)} ${r2(b[3][1] * o.s)}`).join('')}Z`;
  }
  // Corner coordinates (may be snapped by the align step).
  const C = corners.map((i) => L[i].slice());
  for (let c = 0; c < corners.length; c++) {
    const i0 = corners[c], i1 = c + 1 < corners.length ? corners[c + 1] : corners[0] + n;
    const pts = [];
    for (let i = i0; i <= i1; i++) pts.push(P(i));
    const sm = smoothRun(pts, o.smoothPasses);
    const chord = len(sub(pts[pts.length - 1], pts[0]));
    const fl = pts.length >= 4 ? fitLine(pts) : null;
    // Straight if the run hugs a line on average (noise-robust) and never
    // strays far — a gentle curve fails the max test, a noisy edge passes.
    const tl = Math.max(o.lineTol, chord * 0.008);
    const line = pts.length < 4 || (fl.rms < tl * 0.55 && fl.err < tl * 2.2);
    segs.push({ pts: sm, a: c, b: (c + 1) % corners.length, line, fl: line && pts.length >= 6 ? fl : null });
  }
  // A "curve" that is really two straight edges whose shared corner got
  // eaten by noise: find the split that makes both halves lines.
  const isLine = (fl, chord) => { const tl = Math.max(o.lineTol, chord * 0.008); return fl.rms < tl * 0.55 && fl.err < tl * 2.2; };
  const trySplit = (pts) => {
    const n2 = pts.length;
    if (n2 < 30 || len(sub(pts[n2 - 1], pts[0])) < 24) return -1;
    let best = -1, bestR = Infinity;
    for (let m = Math.floor(n2 * 0.15); m <= Math.ceil(n2 * 0.85); m += 2) {
      const A = pts.slice(0, m + 1), B = pts.slice(m);
      const fa = fitLine(A), fb = fitLine(B);
      if (!isLine(fa, len(sub(A[A.length - 1], A[0]))) || !isLine(fb, len(sub(B[B.length - 1], B[0])))) continue;
      if (Math.abs(dot(fa.d, fb.d)) > Math.cos((22 * Math.PI) / 180)) continue; // not a real bend
      if (len(sub(A[A.length - 1], A[0])) < 12 || len(sub(B[B.length - 1], B[0])) < 12) continue;
      const X = intersect(fa, fb);
      if (!X || len(sub(X, pts[m])) > 3 + o.sigma * 2) continue; // lines must meet at the bend
      const r = fa.rms + fb.rms;
      if (r < bestR) { bestR = r; best = m; }
    }
    return best;
  };
  {
    const nC = [], nS = [];
    segs.forEach((sg) => {
      const start = nC.length;
      nC.push(C[sg.a]);
      if (!sg.line) {
        const m = trySplit(sg.pts);
        if (m > 0) {
          const A = sg.pts.slice(0, m + 1), B = sg.pts.slice(m);
          const fa = fitLine(A), fb = fitLine(B);
          nC.push(intersect(fa, fb) || sg.pts[m]);
          nS.push({ pts: A, line: true, fl: fa }, { pts: B, line: true, fl: fb });
          return;
        }
      }
      nS.push({ ...sg });
      void start;
    });
    nS.forEach((sg, i) => { sg.a = i; sg.b = (i + 1) % nS.length; });
    C.length = 0; C.push(...nC);
    segs.length = 0; segs.push(...nS);
  }
  // Exact corners: where two straight edges meet, put the corner on their
  // intersection (blur rounds corners inward); next to one straight edge,
  // project the corner onto it.
  const nc = C.length;
  for (let c = 0; c < nc; c++) {
    const before = segs[(c - 1 + nc) % nc], after = segs[c];
    const reach = o.sigma * 4 + 2;
    let q = null;
    if (before.fl && after.fl) q = intersect(before.fl, after.fl);
    else if (before.fl) q = projectOn(before.fl, C[c]);
    else if (after.fl) q = projectOn(after.fl, C[c]);
    if (q && len(sub(q, C[c])) <= reach) C[c] = q;
  }
  if (o.align) {
    const snap = (4 * Math.PI) / 180;
    for (const sg of segs) {
      if (!sg.line) continue;
      const A = C[sg.a], B = C[sg.b];
      const ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
      const h = Math.abs(Math.sin(ang)), v = Math.abs(Math.cos(ang));
      if (h < Math.sin(snap)) { const y = (A[1] + B[1]) / 2; A[1] = y; B[1] = y; }
      else if (v < Math.sin(snap)) { const x = (A[0] + B[0]) / 2; A[0] = x; B[0] = x; }
    }
  }
  let d = `M${r2(C[0][0] * o.s)} ${r2(C[0][1] * o.s)}`;
  for (const sg of segs) {
    const A = C[sg.a], B = C[sg.b];
    if (sg.line) { d += `L${r2(B[0] * o.s)} ${r2(B[1] * o.s)}`; continue; }
    const pts = sg.pts.slice();
    pts[0] = A; pts[pts.length - 1] = B;
    const out = [];
    fitCubic(pts, endTangent(pts, true), endTangent(pts, false), o.tol, out);
    for (const b of out) d += `C${r2(b[1][0] * o.s)} ${r2(b[1][1] * o.s)} ${r2(b[2][0] * o.s)} ${r2(b[2][1] * o.s)} ${r2(b[3][0] * o.s)} ${r2(b[3][1] * o.s)}`;
  }
  return `${d}Z`;
}

function maskToPath(mask, W, H, o0) {
  const o = { ...o0, W, H };
  // Work only inside the mask's bounding box (+ margin): upper layers are
  // small, so this cuts most of the cost.
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) if (mask[row + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return { d: '', nodes: 0, loops: 0 };
  const m = 6;
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W - 1, x1 + m); y1 = Math.min(H - 1, y1 + m);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const f = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f[y * w + x] = mask[(y + y0) * W + x + x0] ? 1 : 0;
  // Blur with clamped edges only where the crop touches the image border;
  // inside the image the margin already holds real zeros.
  const field = gauss(f, w, h, o.sigma);
  const loops = marching(field, w, h)
    .map((l) => l.map((q) => [q[0] + x0, q[1] + y0]))
    .filter((l) => Math.abs(loopArea(l)) >= o.minLoop);
  const d = loops.map((l) => loopToPath(l, o)).filter(Boolean).join('');
  return { d, nodes: (d.match(/[CLM]/g) || []).length, loops: loops.length };
}

// ---------------------------------------------------------------- gradients
function fitGradient(rgb, W, H, lbl0, L, cx, cy) {
  // Use only interior pixels: anti-aliased edge pixels are a blend with
  // the neighbour colour and would drag the end stops toward it.
  const lbl = new Int16Array(lbl0.length).fill(-1);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    if (lbl0[i] === L && lbl0[i - 1] === L && lbl0[i + 1] === L && lbl0[i - W] === L && lbl0[i + W] === L) lbl[i] = L;
  }
  // Least squares c = a + b·x + c·y per channel over the region.
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  const sc = [0, 0, 0], sxc = [0, 0, 0], syc = [0, 0, 0];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = y * W + x;
    if (lbl[i] !== L) continue;
    const X = x - cx, Y = y - cy;
    n++; sx += X; sy += Y; sxx += X * X; syy += Y * Y; sxy += X * Y;
    for (let k = 0; k < 3; k++) { const v = rgb[i * 4 + k]; sc[k] += v; sxc[k] += X * v; syc[k] += Y * v; }
  }
  if (n < 50) return null;
  const mx = sx / n, my = sy / n;
  const vxx = sxx / n - mx * mx, vyy = syy / n - my * my, vxy = sxy / n - mx * my;
  const det = vxx * vyy - vxy * vxy;
  if (Math.abs(det) < 1e-6) return null;
  const gx = [], gy = [], mean = [];
  for (let k = 0; k < 3; k++) {
    const m = sc[k] / n;
    const cxv = sxc[k] / n - mx * m, cyv = syc[k] / n - my * m;
    gx.push((cxv * vyy - cyv * vxy) / det);
    gy.push((cyv * vxx - cxv * vxy) / det);
    mean.push(m);
  }
  // Principal direction of colour change.
  let a = 0, b = 0, c = 0;
  for (let k = 0; k < 3; k++) { a += gx[k] * gx[k]; b += gx[k] * gy[k]; c += gy[k] * gy[k]; }
  const th = 0.5 * Math.atan2(2 * b, a - c);
  const dx = Math.cos(th), dy = Math.sin(th);
  // Linear: bins along the principal direction. Radial: bins by distance
  // from the centroid. Keep whichever explains more colour variation.
  let tmin = Infinity, tmax = -Infinity, rmax = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    if (lbl[y * W + x] !== L) continue;
    const t = (x - cx) * dx + (y - cy) * dy;
    if (t < tmin) tmin = t; if (t > tmax) tmax = t;
    const r = Math.hypot(x - cx, y - cy); if (r > rmax) rmax = r;
  }
  if (!(tmax - tmin > 4)) return null;
  const B = 8;
  const binsL = Array.from({ length: B }, () => [0, 0, 0, 0]), binsR = Array.from({ length: B }, () => [0, 0, 0, 0]);
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = y * W + x;
    if (lbl[i] !== L) continue;
    const t = ((x - cx) * dx + (y - cy) * dy - tmin) / (tmax - tmin);
    const rr = Math.hypot(x - cx, y - cy) / (rmax || 1);
    for (const [bins, v] of [[binsL, t], [binsR, rr]]) {
      const bn = bins[Math.min(B - 1, Math.floor(v * B))];
      bn[0] += rgb[i * 4]; bn[1] += rgb[i * 4 + 1]; bn[2] += rgb[i * 4 + 2]; bn[3]++;
    }
  }
  const score = (bins) => {
    let tot = 0, n2 = 0;
    const m = [0, 0, 0];
    for (const bn of bins) { m[0] += bn[0]; m[1] += bn[1]; m[2] += bn[2]; n2 += bn[3]; }
    m[0] /= n2; m[1] /= n2; m[2] /= n2;
    for (const bn of bins) if (bn[3]) tot += bn[3] * ((bn[0] / bn[3] - m[0]) ** 2 + (bn[1] / bn[3] - m[1]) ** 2 + (bn[2] / bn[3] - m[2]) ** 2);
    return tot / n2;
  };
  const radial = score(binsR) > score(binsL) * 1.25;
  const bins = radial ? binsR : binsL;
  const stops = bins.map((bn, i) => (bn[3] > 8 ? { o: (i + 0.5) / B, c: [bn[0] / bn[3], bn[1] / bn[3], bn[2] / bn[3]] } : null)).filter(Boolean);
  if (stops.length < 2) return null;
  let span = 0;
  for (const st of stops) span = Math.max(span, Math.hypot(st.c[0] - stops[0].c[0], st.c[1] - stops[0].c[1], st.c[2] - stops[0].c[2]));
  if (span < 14) return null; // visually flat → solid fill is cleaner
  if (radial) return { type: 'radial', cx, cy, r: rmax, stops };
  return { type: 'linear', x1: cx + dx * tmin, y1: cy + dy * tmin, x2: cx + dx * tmax, y2: cy + dy * tmax, stops };
}

// ---------------------------------------------------------------- main
export const VECTOR_MODES = ['color', 'gradient', 'onecolor', 'silhouette'];

export function vectorize(img, opts = {}, onProgress = () => {}) {
  const { width: W, height: H, data } = img;
  const N = W * H;
  const mode = VECTOR_MODES.includes(opts.mode) ? opts.mode : 'color';
  const outW = opts.outWidth || W, outH = opts.outHeight || H;
  const s = outW / W;
  const detail = opts.detail || 'medium';
  const smooth = clamp(opts.smoothness == null ? 0.5 : opts.smoothness, 0, 1);
  const minArea = Math.max(6, Math.round(N * ({ low: 0.0004, medium: 0.00012, high: 0.00003 }[detail] || 0.00012)));
  const o = {
    s,
    sigma: 0.7 + smooth * 0.9,
    smoothPasses: 2 + Math.round(smooth * 6),
    tol: 0.5 + smooth * 1.6,
    lineTol: 0.7 + smooth * 0.6,
    cornerDeg: opts.corners === 'round' ? 65 : opts.corners === 'sharp' ? 32 : 45,
    align: opts.align !== false,
    minLoop: minArea * 0.6,
  };
  const rng = makeRng(opts.seed || 7);
  const alpha = new Uint8Array(N);
  let anyTransparent = false;
  for (let i = 0; i < N; i++) { alpha[i] = data[i * 4 + 3] >= 128 ? 1 : 0; if (!alpha[i]) anyTransparent = true; }

  onProgress(0.05, 'Reading colours');
  let lab = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], lab, i * 3);
  onProgress(0.12, 'Cleaning noise');
  lab = denoiseLab(lab, W, H, mode === 'gradient' ? 6 : 9, detail === 'high' ? 1 : 2);

  const layers = [];
  const defs = [];
  let bgHex = null;

  if (mode === 'onecolor' || mode === 'silhouette') {
    let mask = new Uint8Array(N);
    if (mode === 'onecolor') {
      // Otsu on L*.
      const hist = new Float64Array(101);
      let tot = 0;
      for (let i = 0; i < N; i++) if (alpha[i]) { hist[clamp(Math.round(lab[i * 3]), 0, 100)]++; tot++; }
      let sum = 0; for (let t = 0; t <= 100; t++) sum += t * hist[t];
      let sB = 0, wB = 0, best = 0, thr = 50;
      for (let t = 0; t <= 100; t++) {
        wB += hist[t]; if (!wB) continue;
        const wF = tot - wB; if (!wF) break;
        sB += t * hist[t];
        const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2;
        if (v > best) { best = v; thr = t; }
      }
      thr += (opts.threshold || 0);
      const inv = !!opts.invert;
      for (let i = 0; i < N; i++) mask[i] = alpha[i] && ((lab[i * 3] <= thr) !== inv) ? 1 : 0;
    } else {
      // Background = flood from the border over colours close to the
      // border median (or transparency); everything else is the subject.
      const bl = [];
      for (let x = 0; x < W; x += 3) { bl.push(x, (H - 1) * W + x); }
      for (let y = 0; y < H; y += 3) { bl.push(y * W, y * W + W - 1); }
      const med = [0, 1, 2].map((k) => { const v = bl.map((i) => lab[i * 3 + k]).sort((a, b) => a - b); return v[v.length >> 1]; });
      const tol = 14 + (opts.threshold || 0);
      const isBg = (i) => !alpha[i] || Math.hypot(lab[i * 3] - med[0], lab[i * 3 + 1] - med[1], lab[i * 3 + 2] - med[2]) < tol;
      const seen = new Uint8Array(N), st = [];
      for (const i of bl) if (isBg(i) && !seen[i]) { seen[i] = 1; st.push(i); }
      while (st.length) {
        const i = st.pop(), x = i % W, y = (i - x) / W;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
          if (j >= 0 && !seen[j] && isBg(j)) { seen[j] = 1; st.push(j); }
        }
      }
      // Fill holes (default): only background reachable from the border is
      // removed. Off: every background-coloured pixel is removed.
      if (opts.fillHoles === false) for (let i = 0; i < N; i++) mask[i] = isBg(i) ? 0 : 1;
      else for (let i = 0; i < N; i++) mask[i] = seen[i] ? 0 : 1;
    }
    // Clean specks and pin-holes.
    const lbl = new Int16Array(N);
    for (let i = 0; i < N; i++) lbl[i] = mask[i];
    mergeSmall(majority(lbl, W, H, 2, 2), W, H, minArea).forEach((v, i) => { mask[i] = v; });
    onProgress(0.5, 'Drawing curves');
    const color = opts.color || '#111111';
    const p = maskToPath(mask, W, H, o);
    layers.push({ fill: color, d: p.d, nodes: p.nodes, area: 1 });
  } else {
    onProgress(0.2, 'Finding colours');
    const want = opts.colors && opts.colors !== 'auto' ? clamp(Number(opts.colors), 2, 48) : 0;
    let C = kmeans(lab, N, anyTransparent ? alpha : null, want || 24, rng);
    let lbl = labelPixels(lab, N, C, anyTransparent ? alpha : null);
    let counts = new Array(C.length).fill(0);
    for (let i = 0; i < N; i++) if (lbl[i] >= 0) counts[lbl[i]]++;
    // Merge near-identical colours; in auto mode merge more and drop
    // colours that cover almost nothing.
    const de = want ? 2 : mode === 'gradient' ? ({ low: 10, medium: 7, high: 5 }[detail] || 7) : ({ low: 12, medium: 6, high: 4 }[detail] || 6);
    C = mergeCentres(C, counts, de);
    if (!want) {
      lbl = labelPixels(lab, N, C, anyTransparent ? alpha : null);
      counts = new Array(C.length).fill(0);
      for (let i = 0; i < N; i++) if (lbl[i] >= 0) counts[lbl[i]]++;
      C = C.filter((_, i) => counts[i] > N * 0.0002);
    }
    if (want && C.length > want) C = C.slice(0, want);
    lbl = labelPixels(lab, N, C, anyTransparent ? alpha : null);
    onProgress(0.35, 'Cleaning shapes');
    lbl = majority(lbl, W, H, C.length, 2);
    lbl = mergeSmall(lbl, W, H, minArea, C);
    if (mode === 'gradient') lbl = mergeSoftBoundaries(lbl, lab, W, H, C.length, { low: 6, medium: 4.2, high: 3 }[detail] || 4.2);
    // Join labels that ended up the same colour after cleanup.
    {
      const K0 = C.length, m = Array.from({ length: K0 }, () => [0, 0, 0, 0]);
      for (let i = 0; i < N; i++) { const l = lbl[i]; if (l < 0) continue; const q = m[l]; q[0] += lab[i * 3]; q[1] += lab[i * 3 + 1]; q[2] += lab[i * 3 + 2]; q[3]++; }
      const map = [...Array(K0).keys()];
      for (let a = 0; a < K0; a++) for (let b = a + 1; b < K0; b++) {
        if (!m[a][3] || !m[b][3] || map[b] !== b) continue;
        const d = Math.hypot(m[a][0] / m[a][3] - m[b][0] / m[b][3], m[a][1] / m[a][3] - m[b][1] / m[b][3], m[a][2] / m[a][3] - m[b][2] / m[b][3]);
        if (d < 3.5) map[b] = map[a];
      }
      for (let i = 0; i < N; i++) if (lbl[i] >= 0) lbl[i] = map[lbl[i]];
    }
    const K = C.length;
    // Representative sRGB per label = mean of original pixels.
    const sum = Array.from({ length: K }, () => [0, 0, 0, 0, 0, 0]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, l = lbl[i];
      if (l < 0) continue;
      const S = sum[l]; S[0] += data[i * 4]; S[1] += data[i * 4 + 1]; S[2] += data[i * 4 + 2]; S[3]++; S[4] += x; S[5] += y;
    }
    // Background: label dominating the border.
    const bc = new Array(K).fill(0);
    let bt = 0;
    for (let x = 0; x < W; x++) for (const y of [0, H - 1]) { const l = lbl[y * W + x]; if (l >= 0) { bc[l]++; bt++; } }
    for (let y = 0; y < H; y++) for (const x of [0, W - 1]) { const l = lbl[y * W + x]; if (l >= 0) { bc[l]++; bt++; } }
    let bg = -1;
    bc.forEach((n, l) => { if (bt && n / bt > 0.5 && (bg < 0 || n > bc[bg])) bg = l; });
    const order = [...Array(K).keys()].filter((l) => sum[l][3] > 0).sort((a, b) => {
      if (a === bg) return -1; if (b === bg) return 1;
      return sum[b][3] - sum[a][3];
    });
    const rank = new Int16Array(K).fill(-1);
    order.forEach((l, r) => { rank[l] = r; });
    const removeBg = !!opts.removeBackground || anyTransparent;
    const addGrad = (g) => {
      const id = `g${defs.length}`;
      const stops = g.stops.map((st) => `<stop offset="${r2(st.o)}" stop-color="${hex(...st.c)}"/>`).join('');
      defs.push(g.type === 'radial'
        ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${r2(g.cx * s)}" cy="${r2(g.cy * s)}" r="${r2(g.r * s)}">${stops}</radialGradient>`
        : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${r2(g.x1 * s)}" y1="${r2(g.y1 * s)}" x2="${r2(g.x2 * s)}" y2="${r2(g.y2 * s)}">${stops}</linearGradient>`);
      return `url(#${id})`;
    };
    const mask = new Uint8Array(N);
    order.forEach((l, r) => {
      onProgress(0.4 + (0.55 * r) / order.length, `Drawing layer ${r + 1}/${order.length}`);
      const S = sum[l];
      const fillHex = hex(S[0] / S[3], S[1] / S[3], S[2] / S[3]);
      if (l === bg) {
        bgHex = fillHex;
        if (removeBg) return;
        let bgFill = fillHex;
        if (mode === 'gradient') {
          const g = fitGradient(data, W, H, lbl, l, S[4] / S[3], S[5] / S[3]);
          if (g) bgFill = addGrad(g);
        }
        layers.push({ fill: bgFill, swatch: fillHex, rect: true, nodes: 4, area: S[3] });
        return;
      }
      // Stacked shape: this label plus everything drawn above it.
      for (let i = 0; i < N; i++) { const lv = lbl[i]; mask[i] = lv >= 0 && rank[lv] >= r ? 1 : 0; }
      const p = maskToPath(mask, W, H, o);
      if (!p.d) return;
      let fill = fillHex;
      if (mode === 'gradient') {
        const g = fitGradient(data, W, H, lbl, l, S[4] / S[3], S[5] / S[3]);
        if (g) fill = addGrad(g);
      }
      layers.push({ fill, swatch: fillHex, d: p.d, nodes: p.nodes, area: S[3] });
    });
  }

  onProgress(0.97, 'Writing SVG');
  const body = layers.map((L, i) => (L.rect
    ? `<rect id="layer-${i + 1}" width="${outW}" height="${outH}" fill="${L.fill}"/>`
    : `<path id="layer-${i + 1}" fill="${L.fill}" fill-rule="evenodd" d="${L.d}"/>`)).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${outW} ${outH}">${defs.length ? `<defs>${defs.join('')}</defs>` : ''}<g id="Vector">${body}</g></svg>`;
  const palette = layers.map((L) => L.swatch || L.fill).filter((c) => c[0] === '#');
  onProgress(1, 'Done');
  return {
    svg,
    stats: { layers: layers.length, nodes: layers.reduce((a, L) => a + L.nodes, 0), gradients: defs.length, bytes: svg.length, background: bgHex },
    palette,
  };
}
