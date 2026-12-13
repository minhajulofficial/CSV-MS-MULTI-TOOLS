// Background-removal edge refinement (runs after any model).
//
// 1. HD edges — guided filter (He et al.) on the alpha matte with the
//    full-resolution photo as the guide. Models predict the mask at
//    ~1024 px and it is upscaled, so edges come out soft and slightly
//    off; the guided filter snaps the matte to the real image edges
//    (hair strands, fur, product outlines) at source resolution.
// 2. Remove colour fringe — colour decontamination: in semi-transparent
//    edge pixels the old background colour is mixed in (green/white
//    halo). The background colour is estimated from nearby fully
//    transparent pixels and un-mixed: F = (I − (1 − α)·B) / α, blended
//    with the nearby solid foreground colour where α is small.
//
// Works in horizontal strips so a 24 MP photo never needs more than a
// few MB of float buffers, and yields between strips so the page stays
// responsive. Pure pixel math, no DOM (callers pass ImageData-likes).

const yieldUi = () => new Promise((r) => setTimeout(r, 0));

// In-place box mean over a strip (rows × W) for several channels.
// Horizontal running sums then vertical running sums, edges clamped.
function boxMean(chs, W, rows, r) {
  const tmp = new Float32Array(W * rows);
  const acc = new Float32Array(W);
  const k = 1 / (2 * r + 1);
  for (const ch of chs) {
    for (let y = 0; y < rows; y++) {
      const o = y * W;
      let s = ch[o] * (r + 1);
      for (let i = 1; i <= r; i++) s += ch[o + (i < W ? i : W - 1)];
      for (let x = 0; x < W; x++) {
        tmp[o + x] = s * k;
        const a = x + r + 1, b = x - r;
        s += ch[o + (a < W ? a : W - 1)] - ch[o + (b > 0 ? b : 0)];
      }
    }
    for (let x = 0; x < W; x++) acc[x] = tmp[x] * (r + 1);
    for (let i = 1; i <= r; i++) { const o = (i < rows ? i : rows - 1) * W; for (let x = 0; x < W; x++) acc[x] += tmp[o + x]; }
    for (let y = 0; y < rows; y++) {
      const o = y * W, a = (y + r + 1 < rows ? y + r + 1 : rows - 1) * W, b = (y - r > 0 ? y - r : 0) * W;
      for (let x = 0; x < W; x++) { ch[o + x] = acc[x] * k; acc[x] += tmp[a + x] - tmp[b + x]; }
    }
  }
}

// Rows that contain any semi-transparent pixel (± pad): the only rows
// where refinement can change anything.
function bandRows(alpha, W, H, pad) {
  const has = new Uint8Array(H);
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) {
      const a = alpha[o + x];
      if (a > 3 && a < 252) { has[y] = 1; break; }
      // A hard 0/255 step also counts (masks from some models are binary).
      if (x && (a > 127) !== (alpha[o + x - 1] > 127)) { has[y] = 1; break; }
    }
  }
  const out = new Uint8Array(H);
  for (let y = 0; y < H; y++) if (has[y]) for (let d = -pad; d <= pad; d++) { const yy = y + d; if (yy >= 0 && yy < H) out[yy] = 1; }
  return out;
}

/**
 * Guided-filter refinement of the alpha channel of `img` (RGBA, alpha =
 * cutout matte), guided by the same pixels' luminance.
 * r: window radius (px), eps: regularisation (in [0,1]² luminance units).
 */
export async function guidedRefineAlpha(img, { r, eps = 1e-3, strength = 1 } = {}) {
  const { data, width: W, height: H } = img;
  // Default radius follows the mask's upscale factor (models predict at
  // ~1024 px): the soft transition is about that many source pixels wide.
  r = Math.max(2, Math.round(r || 3 * Math.max(1, Math.max(W, H) / 1024) + 1));
  const N = W * H;
  const alpha = new Uint8ClampedArray(N);
  for (let i = 0; i < N; i++) alpha[i] = data[i * 4 + 3];
  const band = bandRows(alpha, W, H, 2 * r + 2);
  const STRIP = 192;
  for (let y0 = 0; y0 < H; y0 += STRIP) {
    const y1 = Math.min(H, y0 + STRIP);
    let any = false;
    for (let y = y0; y < y1; y++) if (band[y]) { any = true; break; }
    if (!any) continue;
    // Strip with 2r context above/below (two box passes).
    const s0 = Math.max(0, y0 - 2 * r), s1 = Math.min(H, y1 + 2 * r), rows = s1 - s0, n = rows * W;
    const I = new Float32Array(n), P = new Float32Array(n), IP = new Float32Array(n), II = new Float32Array(n);
    for (let y = s0; y < s1; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, j = (y - s0) * W + x, q = i * 4;
      const l = (0.299 * data[q] + 0.587 * data[q + 1] + 0.114 * data[q + 2]) / 255;
      const p = alpha[i] / 255;
      I[j] = l; P[j] = p; IP[j] = l * p; II[j] = l * l;
    }
    const mI = I.slice(), mP = P.slice();
    boxMean([mI, mP, IP, II], W, rows, r);
    const A = IP, B = II; // reuse buffers
    for (let j = 0; j < n; j++) {
      const varI = II[j] - mI[j] * mI[j];
      const cov = IP[j] - mI[j] * mP[j];
      const a = cov / (varI + eps);
      A[j] = a;
      B[j] = mP[j] - a * mI[j];
    }
    boxMean([A, B], W, rows, r);
    for (let y = y0; y < y1; y++) {
      if (!band[y]) continue;
      for (let x = 0; x < W; x++) {
        const i = y * W + x, j = (y - s0) * W + x;
        const q = A[j] * I[j] + B[j];
        const orig = alpha[i] / 255;
        // Only touch the edge zone: deep inside/outside stays exactly as is.
        // Never invent haze in clear background or holes in solid areas:
        // the filter may only reshape the existing soft edge.
        if (orig < 0.03 && q < 0.35) continue;
        if (orig > 0.97 && q > 0.65) continue;
        const v = orig + (Math.min(1, Math.max(0, q)) - orig) * strength;
        data[i * 4 + 3] = Math.round(v * 255);
      }
    }
    await yieldUi();
  }
  return img;
}

/**
 * Colour decontamination of semi-transparent edge pixels. `original` is
 * the source photo (RGBA, same size) — the cutout's own RGB may already
 * be premultiplied/cleaned by the model, the photo is the truth.
 */
export async function decontaminateColors(img, original, opts = {}) {
  let { r } = opts;
  const { data, width: W, height: H } = img;
  const src = original.data;
  // Two search radii: near (precise local colour) and far (when the soft
  // edge is wider than the near window and holds no pure pixels).
  r = Math.max(4, Math.round(r || 4 * Math.max(1, Math.max(W, H) / 1024) + 2));
  const R2 = r * 4;
  const N = W * H;
  const alpha = new Uint8ClampedArray(N);
  for (let i = 0; i < N; i++) alpha[i] = data[i * 4 + 3];
  const band = bandRows(alpha, W, H, 1);
  // Global fallbacks.
  const gB = [0, 0, 0, 0], gF = [0, 0, 0, 0];
  for (let i = 0; i < N; i += 7) { const a = alpha[i], q = i * 4, t = a < 13 ? gB : a > 242 ? gF : null; if (t) { t[0] += src[q]; t[1] += src[q + 1]; t[2] += src[q + 2]; t[3]++; } }
  const STRIP = 128;
  for (let y0 = 0; y0 < H; y0 += STRIP) {
    const y1 = Math.min(H, y0 + STRIP);
    let any = false;
    for (let y = y0; y < y1; y++) if (band[y]) { any = true; break; }
    if (!any) continue;
    const s0 = Math.max(0, y0 - R2), s1 = Math.min(H, y1 + R2), rows = s1 - s0, n = rows * W;
    const mk = () => Array.from({ length: 9 }, () => new Float32Array(n));
    const near = mk();
    for (let y = s0; y < s1; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, j = (y - s0) * W + x, q = i * 4, a = alpha[i];
      if (a < 13) { near[0][j] = src[q]; near[1][j] = src[q + 1]; near[2][j] = src[q + 2]; near[3][j] = 1; near[8][j] = src[q] * src[q] + src[q + 1] * src[q + 1] + src[q + 2] * src[q + 2]; }
      else if (a > 242) { near[4][j] = src[q]; near[5][j] = src[q + 1]; near[6][j] = src[q + 2]; near[7][j] = 1; }
    }
    const far = near.map((c) => c.slice());
    boxMean(near, W, rows, r);
    boxMean(far, W, rows, R2);
    const pick = (j, o) => (near[o + 3][j] > 0.002 ? [near[o][j] / near[o + 3][j], near[o + 1][j] / near[o + 3][j], near[o + 2][j] / near[o + 3][j]]
      : far[o + 3][j] > 0.0005 ? [far[o][j] / far[o + 3][j], far[o + 1][j] / far[o + 3][j], far[o + 2][j] / far[o + 3][j]] : null);
    for (let y = y0; y < y1; y++) {
      if (!band[y]) continue;
      for (let x = 0; x < W; x++) {
        const i = y * W + x, a8 = alpha[i];
        if (a8 <= 3 || a8 >= 250) continue;
        const j = (y - s0) * W + x, q = i * 4, a0 = a8 / 255;
        const Bc = pick(j, 0) || (gB[3] ? [gB[0] / gB[3], gB[1] / gB[3], gB[2] / gB[3]] : null);
        const Fc = pick(j, 4) || (gF[3] ? [gF[0] / gF[3], gF[1] / gF[3], gF[2] / gF[3]] : null);
        let R = src[q], G = src[q + 1], B = src[q + 2];
        let a = a0;
        if (Bc && opts.keyAlpha !== false) {
          // Colour keying inside the soft edge: a pixel that looks like the
          // local background loses opacity (gaps between hair strands);
          // on a plain background a pixel far from it gains opacity.
          const nb = near[3][j];
          const std = nb > 0.002 ? Math.sqrt(Math.max(0, near[8][j] / nb - (Bc[0] * Bc[0] + Bc[1] * Bc[1] + Bc[2] * Bc[2]))) : 60;
          const dist = Math.hypot(R - Bc[0], G - Bc[1], B - Bc[2]);
          const lo = 6 + std, hi = 30 + 2 * std;
          const t = Math.min(1, Math.max(0, (dist - lo) / (hi - lo)));
          a *= t * t * (3 - 2 * t);
          if (std < 18 && Fc) {
            const fb = Math.hypot(Fc[0] - Bc[0], Fc[1] - Bc[1], Fc[2] - Bc[2]);
            if (fb > 50) a = Math.max(a, Math.min(1, dist / (0.85 * fb)));
          }
          data[q + 3] = Math.round(a * 255);
        }
        if (Bc) {
          // Un-mix with the larger of keyed/model α (keyed α may undershoot
          // on thin strands) and only 80 %: over-unmixing shifts the hue.
          const au = Math.max(a, a0 * 0.85), k = Math.max(au, 0.12);
          const uR = (R - (1 - au) * Bc[0]) / k, uG = (G - (1 - au) * Bc[1]) / k, uB = (B - (1 - au) * Bc[2]) / k;
          R += (uR - R) * 0.8; G += (uG - G) * 0.8; B += (uB - B) * 0.8;
        }
        if (Fc && !Bc) {
          // No background estimate: faint pixels lean on the nearby solid colour.
          const w = Math.min(0.5, Math.max(0, (0.35 - a) / 0.5));
          R = R * (1 - w) + Fc[0] * w; G = G * (1 - w) + Fc[1] * w; B = B * (1 - w) + Fc[2] * w;
        }
        data[q] = R < 0 ? 0 : R > 255 ? 255 : R;
        data[q + 1] = G < 0 ? 0 : G > 255 ? 255 : G;
        data[q + 2] = B < 0 ? 0 : B > 255 ? 255 : B;
      }
    }
    await yieldUi();
  }
  return img;
}

/**
 * Refine a cutout PNG blob against its source file. Returns a new PNG
 * blob (or the input blob when there is nothing to do / on failure).
 */
export async function refineCutoutBlob(cutoutBlob, sourceFile, { hdEdges = true, defringe = true, onProgress } = {}) {
  if (!hdEdges && !defringe) return cutoutBlob;
  const [cut, orig] = await Promise.all([createImageBitmap(cutoutBlob), createImageBitmap(sourceFile)]);
  const W = cut.width, H = cut.height;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(orig, 0, 0, W, H);
  const source = ctx.getImageData(0, 0, W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(cut, 0, 0);
  const img = ctx.getImageData(0, 0, W, H);
  cut.close && cut.close(); orig.close && orig.close();
  // The cutout's RGB is the photo where it is visible; use photo colours
  // everywhere so the guided filter sees real edges.
  if (hdEdges) {
    onProgress?.(96, 'Refining edges (HD)…');
    const guide = { data: source.data.slice(), width: W, height: H };
    for (let i = 0; i < W * H; i++) guide.data[i * 4 + 3] = img.data[i * 4 + 3];
    await guidedRefineAlpha(guide);
    for (let i = 0; i < W * H; i++) img.data[i * 4 + 3] = guide.data[i * 4 + 3];
  }
  if (defringe) {
    onProgress?.(98, 'Removing colour fringe…');
    await decontaminateColors(img, source);
  }
  ctx.putImageData(img, 0, 0);
  return new Promise((resolve) => cv.toBlob((b) => resolve(b || cutoutBlob), 'image/png'));
}
