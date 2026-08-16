// Shared vector-tracing engine for the Vectorizer family of tools.
//
// Powers both the B&W silhouette tool (single binary mask) and the new
// full-color Vectorizer (k-means color quantization -> one binary mask per
// color -> marching-squares contours -> Douglas-Peucker simplification ->
// optional Catmull-Rom curve smoothing -> multi-color SVG / EPS).
//
// Everything runs in the browser on typed arrays. No server, no upload,
// no API key.

export const MAX_TRACE_DIM = 1200;
const SEGMENT_TABLE = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[1, 0]],
  [[1, 0], [3, 2]],
  [[2, 0]],
  [[3, 0]],
  [[0, 3]],
  [[0, 2]],
  [[0, 3], [2, 1]],
  [[0, 1]],
  [[1, 3]],
  [[1, 2]],
  [[2, 3]],
  [],
];

export function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Draw an image into an off-DOM canvas capped at MAX_TRACE_DIM on the
// longest side so tracing stays fast. Returns the 2D context + dims.
export function drawScaled(img, maxDim = MAX_TRACE_DIM) {
  const longest = Math.max(img.naturalWidth, img.naturalHeight);
  const scale = longest > maxDim ? maxDim / longest : 1;
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx, w, h, scale };
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- channel blur (denoise) ----
function boxBlur1D(src, dst, w, h, radius, horizontal) {
  if (radius < 1) {
    dst.set(src);
    return;
  }
  const stride = horizontal ? 1 : w;
  const lineLen = horizontal ? w : h;
  const lines = horizontal ? h : w;
  for (let line = 0; line < lines; line += 1) {
    const lineStart = horizontal ? line * w : line;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) {
      const idx = Math.min(lineLen - 1, Math.max(0, k));
      sum += src[lineStart + idx * stride];
    }
    const window = radius * 2 + 1;
    for (let i = 0; i < lineLen; i += 1) {
      dst[lineStart + i * stride] = sum / window;
      const outIdx = Math.min(lineLen - 1, Math.max(0, i - radius));
      const inIdx = Math.min(lineLen - 1, Math.max(0, i + radius + 1));
      sum += src[lineStart + inIdx * stride] - src[lineStart + outIdx * stride];
    }
  }
}

export function blurRgb(rgb, w, h, radius) {
  if (radius < 1) return rgb;
  const channels = 3;
  const n = w * h;
  const out = new Float32Array(rgb.length);
  const tmp = new Float32Array(rgb.length);
  for (let c = 0; c < channels; c += 1) {
    const srcCh = new Float32Array(n);
    const dstCh = new Float32Array(n);
    for (let i = 0; i < n; i += 1) srcCh[i] = rgb[i * channels + c];
    boxBlur1D(srcCh, tmp.subarray(0, n), w, h, radius, true);
    boxBlur1D(tmp.subarray(0, n), dstCh, w, h, radius, false);
    if (radius >= 2) {
      boxBlur1D(dstCh, tmp.subarray(0, n), w, h, radius, true);
      boxBlur1D(tmp.subarray(0, n), dstCh, w, h, radius, false);
    }
    for (let i = 0; i < n; i += 1) out[i * channels + c] = dstCh[i];
  }
  return out;
}

// ---- color quantization (k-means++ on sampled opaque pixels) ----
export function imageDataToRgb(imageData) {
  const { data, width, height } = imageData;
  const n = width * height;
  const rgb = new Float32Array(n * 3);
  const alpha = new Uint8Array(n);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    alpha[p] = data[i + 3] < 8 ? 0 : 1;
    rgb[p * 3] = data[i];
    rgb[p * 3 + 1] = data[i + 1];
    rgb[p * 3 + 2] = data[i + 2];
  }
  return { rgb, alpha };
}

function rgbToHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

const KMEANS_ITERATIONS = 14;
const KMEANS_SAMPLE = 10000;

// Quantize an image to K colors. Runs k-means++ on a capped random sample
// of opaque pixels, then hard-assigns every pixel to the nearest centroid.
// Returns { colors: [{r,g,b,hex,pop}], assignments: Int32Array (-1 = transparent) }.
export function kmeansQuantize(rgb, alpha, w, h, K, iterations = KMEANS_ITERATIONS) {
  const n = w * h;
  const assignments = new Int32Array(n).fill(-1);
  const opaque = [];
  for (let i = 0; i < n; i += 1) if (alpha[i]) opaque.push(i);
  if (!opaque.length) return { colors: [], assignments };

  const sampleN = Math.min(opaque.length, KMEANS_SAMPLE);
  const sample = new Uint32Array(sampleN);
  for (let s = 0; s < sampleN; s += 1) sample[s] = opaque[Math.floor(Math.random() * opaque.length)];

  const Kc = Math.max(1, Math.min(K, opaque.length));
  const centroids = new Float64Array(Kc * 3);

  // k-means++ seeding on the sample.
  centroids[0] = rgb[sample[0] * 3];
  centroids[1] = rgb[sample[0] * 3 + 1];
  centroids[2] = rgb[sample[0] * 3 + 2];
  for (let k = 1; k < Kc; k += 1) {
    let bestIdx = 0;
    let bestDist = -1;
    const candidates = Math.min(sampleN, 512);
    for (let s = 0; s < candidates; s += 1) {
      const idx = sample[Math.floor(Math.random() * sampleN)];
      const r = rgb[idx * 3];
      const g = rgb[idx * 3 + 1];
      const b = rgb[idx * 3 + 2];
      let nearest = Infinity;
      for (let kk = 0; kk < k; kk += 1) {
        const dr = r - centroids[kk * 3];
        const dg = g - centroids[kk * 3 + 1];
        const db = b - centroids[kk * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < nearest) nearest = d;
      }
      if (nearest > bestDist) {
        bestDist = nearest;
        bestIdx = idx;
      }
    }
    centroids[k * 3] = rgb[bestIdx * 3];
    centroids[k * 3 + 1] = rgb[bestIdx * 3 + 1];
    centroids[k * 3 + 2] = rgb[bestIdx * 3 + 2];
  }

  const sampleAssign = new Uint16Array(sampleN);
  const sums = new Float64Array(Kc * 3);
  const counts = new Uint32Array(Kc);
  for (let iter = 0; iter < iterations; iter += 1) {
    sums.fill(0);
    counts.fill(0);
    for (let s = 0; s < sampleN; s += 1) {
      const idx = sample[s];
      const r = rgb[idx * 3];
      const g = rgb[idx * 3 + 1];
      const b = rgb[idx * 3 + 2];
      let bestK = 0;
      let bestD = Infinity;
      for (let k = 0; k < Kc; k += 1) {
        const dr = r - centroids[k * 3];
        const dg = g - centroids[k * 3 + 1];
        const db = b - centroids[k * 3 + 2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestD) {
          bestD = d;
          bestK = k;
        }
      }
      sampleAssign[s] = bestK;
      sums[bestK * 3] += r;
      sums[bestK * 3 + 1] += g;
      sums[bestK * 3 + 2] += b;
      counts[bestK] += 1;
    }
    for (let k = 0; k < Kc; k += 1) {
      if (!counts[k]) continue;
      centroids[k * 3] = sums[k * 3] / counts[k];
      centroids[k * 3 + 1] = sums[k * 3 + 1] / counts[k];
      centroids[k * 3 + 2] = sums[k * 3 + 2] / counts[k];
    }
  }

  // Full-res assignment.
  const pixelCounts = new Uint32Array(Kc);
  for (let i = 0; i < n; i += 1) {
    if (!alpha[i]) continue;
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    let bestK = 0;
    let bestD = Infinity;
    for (let k = 0; k < Kc; k += 1) {
      const dr = r - centroids[k * 3];
      const dg = g - centroids[k * 3 + 1];
      const db = b - centroids[k * 3 + 2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) {
        bestD = d;
        bestK = k;
      }
    }
    assignments[i] = bestK;
    pixelCounts[bestK] += 1;
  }

  const colors = [];
  for (let k = 0; k < Kc; k += 1) {
    if (!pixelCounts[k]) continue;
    const r = Math.round(centroids[k * 3]);
    const g = Math.round(centroids[k * 3 + 1]);
    const b = Math.round(centroids[k * 3 + 2]);
    colors.push({ r, g, b, hex: rgbToHex(r, g, b), pop: pixelCounts[k] / (n || 1) });
  }
  colors.sort((a, b) => b.pop - a.pop);

  // Remap assignments to the compact color index.
  const remap = new Int32Array(Kc).fill(-1);
  for (let i = 0; i < colors.length; i += 1) remap[findOrig(centroids, colors[i])] = i;
  for (let i = 0; i < n; i += 1) {
    if (assignments[i] >= 0) assignments[i] = remap[assignments[i]];
  }
  return { colors, assignments };

  function findOrig(cent, c) {
    for (let k = 0; k < Kc; k += 1) {
      if (Math.round(cent[k * 3]) === c.r
        && Math.round(cent[k * 3 + 1]) === c.g
        && Math.round(cent[k * 3 + 2]) === c.b) return k;
    }
    return 0;
  }
}

// Detect a dominant, reasonably solid background color: the cluster that
// covers the most of the image border. Returns the compact color index or -1.
export function detectBackground(assignments, w, h, colorCount) {
  if (w < 3 || h < 3 || colorCount < 2) return -1;
  const counts = new Uint32Array(colorCount);
  let borderPixels = 0;
  for (let x = 0; x < w; x += 1) {
    const t = assignments[x];
    const b = assignments[(h - 1) * w + x];
    if (t >= 0) counts[t] += 1;
    if (b >= 0) counts[b] += 1;
    borderPixels += 2;
  }
  for (let y = 1; y < h - 1; y += 1) {
    const l = assignments[y * w];
    const r = assignments[y * w + w - 1];
    if (l >= 0) counts[l] += 1;
    if (r >= 0) counts[r] += 1;
    borderPixels += 2;
  }
  if (!borderPixels) return -1;
  let best = -1;
  let bestCount = 0;
  for (let k = 0; k < colorCount; k += 1) {
    if (counts[k] > bestCount) {
      bestCount = counts[k];
      best = k;
    }
  }
  // Require the border color to be clearly dominant (> 55% of the rim).
  return bestCount / borderPixels > 0.55 ? best : -1;
}

// ---- mask cleanup + contour tracing (marching squares) ----
function labelComponents(mask, w, h, target) {
  const labels = new Int32Array(w * h);
  const sizes = [0];
  const queue = new Int32Array(w * h);
  let nextId = 1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      if (labels[idx] || mask[idx] !== target) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = idx;
      labels[idx] = nextId;
      let count = 0;
      while (head < tail) {
        const p = queue[head++];
        count += 1;
        const px = p % w;
        const py = (p - px) / w;
        if (px > 0) {
          const n = p - 1;
          if (!labels[n] && mask[n] === target) { labels[n] = nextId; queue[tail++] = n; }
        }
        if (px < w - 1) {
          const n = p + 1;
          if (!labels[n] && mask[n] === target) { labels[n] = nextId; queue[tail++] = n; }
        }
        if (py > 0) {
          const n = p - w;
          if (!labels[n] && mask[n] === target) { labels[n] = nextId; queue[tail++] = n; }
        }
        if (py < h - 1) {
          const n = p + w;
          if (!labels[n] && mask[n] === target) { labels[n] = nextId; queue[tail++] = n; }
        }
      }
      sizes.push(count);
      nextId += 1;
    }
  }
  return { labels, sizes };
}

export function cleanMask(mask, w, h, despeckleArea, fillHolesArea) {
  let out = mask;
  if (despeckleArea > 0) {
    const { labels, sizes } = labelComponents(out, w, h, 1);
    const next = new Uint8Array(out);
    for (let i = 0; i < next.length; i += 1) {
      const id = labels[i];
      if (id && sizes[id] < despeckleArea) next[i] = 0;
    }
    out = next;
  }
  if (fillHolesArea > 0) {
    const { labels, sizes } = labelComponents(out, w, h, 0);
    const touchesEdge = new Uint8Array(sizes.length);
    for (let x = 0; x < w; x += 1) {
      const top = labels[x];
      const bot = labels[(h - 1) * w + x];
      if (top) touchesEdge[top] = 1;
      if (bot) touchesEdge[bot] = 1;
    }
    for (let y = 0; y < h; y += 1) {
      const left = labels[y * w];
      const right = labels[y * w + w - 1];
      if (left) touchesEdge[left] = 1;
      if (right) touchesEdge[right] = 1;
    }
    const next = new Uint8Array(out);
    for (let i = 0; i < next.length; i += 1) {
      const id = labels[i];
      if (id && !touchesEdge[id] && sizes[id] < fillHolesArea) next[i] = 1;
    }
    out = next;
  }
  return out;
}

export function tracePolygons(mask, w, h) {
  const get = (x, y) => ((x < 0 || y < 0 || x >= w || y >= h) ? 0 : mask[y * w + x]);
  const segments = [];
  const fromMap = new Map();

  for (let cy = -1; cy < h; cy += 1) {
    for (let cx = -1; cx < w; cx += 1) {
      const tl = get(cx, cy);
      const tr = get(cx + 1, cy);
      const br = get(cx + 1, cy + 1);
      const bl = get(cx, cy + 1);
      const code = tl * 8 + tr * 4 + br * 2 + bl;
      const segs = SEGMENT_TABLE[code];
      for (const [from, to] of segs) {
        const fromPt = edgeMidpoint(cx, cy, from);
        const toPt = edgeMidpoint(cx, cy, to);
        const idx = segments.length;
        segments.push({ from: fromPt, to: toPt });
        const key = `${fromPt[0]},${fromPt[1]}`;
        const list = fromMap.get(key);
        if (list) list.push(idx);
        else fromMap.set(key, [idx]);
      }
    }
  }

  const used = new Uint8Array(segments.length);
  const polygons = [];
  for (let i = 0; i < segments.length; i += 1) {
    if (used[i]) continue;
    const polygon = [];
    let curIdx = i;
    let safety = 0;
    while (curIdx !== undefined && !used[curIdx] && safety < segments.length + 1) {
      used[curIdx] = 1;
      const seg = segments[curIdx];
      polygon.push(seg.from);
      const key = `${seg.to[0]},${seg.to[1]}`;
      const candidates = fromMap.get(key) || [];
      curIdx = candidates.find((j) => !used[j]);
      safety += 1;
    }
    if (polygon.length >= 3) polygons.push(polygon);
  }
  return polygons;
}

function edgeMidpoint(cx, cy, edge) {
  switch (edge) {
    case 0: return [cx * 2 + 1, cy * 2];
    case 1: return [cx * 2 + 2, cy * 2 + 1];
    case 2: return [cx * 2 + 1, cy * 2 + 2];
    default: return [cx * 2, cy * 2 + 1];
  }
}

function pointToLineDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const tc = Math.max(0, Math.min(1, t));
  const cx = a[0] + tc * dx;
  const cy = a[1] + tc * dy;
  return Math.hypot(p[0] - cx, p[1] - cy);
}

function douglasPeucker(points, epsilon) {
  if (points.length < 3 || epsilon <= 0) return points;
  let maxDist = 0;
  let maxIdx = 0;
  const a = points[0];
  const b = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = pointToLineDist(points[i], a, b);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = douglasPeucker(points.slice(0, maxIdx + 1), epsilon);
    const right = douglasPeucker(points.slice(maxIdx), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}

// Simplified polygons in real pixel coordinates (0.5 px scale), ready to
// be serialized. smoothing is the Douglas-Peucker tolerance.
export function simplifyPolygons(polygons, smoothing) {
  return polygons
    .map((poly) => {
      let pts = poly.map(([x, y]) => [x * 0.5, y * 0.5]);
      if (smoothing > 0) pts = douglasPeucker(pts, smoothing);
      return pts;
    })
    .filter((pts) => pts.length >= 3);
}

export function polygonsToSvgPath(simplified) {
  return simplified
    .map((pts) => pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`)
      .join(' ') + ' Z')
    .join(' ');
}

// Catmull-Rom spline through a closed polygon, emitted as cubic Beziers.
// Produces Vector-Magic-style smooth curves instead of hard line segments.
export function polygonToSmoothPath(pts) {
  if (pts.length < 3) return polygonsToSvgPath([pts]);
  const n = pts.length;
  const parts = [`M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    parts.push(`C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

export function layersToSmoothPath(layers) {
  return layers
    .map((l) => l.polygons.map((pts) => polygonToSmoothPath(pts)).join(' '))
    .join(' ');
}

// ---- multi-color document builders ----
export function buildColorSvgString({ layers, width, height, transparentBg, bgColor, curves }) {
  const bg = transparentBg
    ? ''
    : `<rect width="${width}" height="${height}" fill="${bgColor}"/>`;
  const body = layers
    .map((l) => `<path d="${curves ? layersToSmoothPath([l]) : polygonsToSvgPath(l.polygons)}" fill="${l.color.hex}" fill-rule="evenodd"/>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${bg}${body}</svg>`;
}

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return [0, 0, 0];
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
}

function polygonsToEpsCommands(simplified, height, curves) {
  const lines = [];
  for (const pts of simplified) {
    if (curves && pts.length >= 4) {
      const n = pts.length;
      for (let i = 0; i < n; i += 1) {
        const p0 = pts[(i - 1 + n) % n];
        const p1 = pts[i];
        const p2 = pts[(i + 1) % n];
        const p3 = pts[(i + 2) % n];
        const c1x = (p1[0] + (p2[0] - p0[0]) / 6).toFixed(2);
        const c1y = (height - (p1[1] + (p2[1] - p0[1]) / 6)).toFixed(2);
        const c2x = (p2[0] - (p3[0] - p1[0]) / 6).toFixed(2);
        const c2y = (height - (p2[1] - (p3[1] - p1[1]) / 6)).toFixed(2);
        const x = p2[0].toFixed(2);
        const y = (height - p2[1]).toFixed(2);
        if (i === 0) lines.push(`${p1[0].toFixed(2)} ${(height - p1[1]).toFixed(2)} moveto`);
        lines.push(`${c1x} ${c1y} ${c2x} ${c2y} ${x} ${y} curveto`);
      }
      lines.push('closepath');
    } else {
      pts.forEach((p, i) => {
        const x = p[0].toFixed(2);
        const y = (height - p[1]).toFixed(2);
        lines.push(`${x} ${y} ${i === 0 ? 'moveto' : 'lineto'}`);
      });
      lines.push('closepath');
    }
  }
  return lines.join('\n');
}

export function buildColorEpsString({ layers, width, height, transparentBg, bgColor, curves, title }) {
  const safeTitle = (title || 'vector').replace(/[()\\]/g, '_').slice(0, 80);
  const date = new Date().toISOString();
  let bg = '';
  if (!transparentBg) {
    const [br, bg2, bb] = hexToRgb(bgColor);
    bg = `${br.toFixed(3)} ${bg2.toFixed(3)} ${bb.toFixed(3)} setrgbcolor\n0 0 ${width} ${height} rectfill\n`;
  }
  const colorBlocks = layers
    .map((l) => {
      const [r, g, b] = hexToRgb(l.color.hex);
      return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} setrgbcolor\nnewpath\n${polygonsToEpsCommands(l.polygons, height, curves)}\neofill`;
    })
    .join('\n');
  return `%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 ${width} ${height}
%%HiResBoundingBox: 0 0 ${width} ${height}
%%Creator: CSV Tree Color Vectorizer (csvtree.pro.bd)
%%Title: ${safeTitle}
%%CreationDate: ${date}
%%LanguageLevel: 2
%%Pages: 1
%%EndComments
%%Page: 1 1
gsave
${bg}${colorBlocks}
grestore
showpage
%%EOF
`;
}

// ---- full color trace pipeline ----
// Quantizes the image, optionally drops the dominant border (background)
// color, then traces each remaining color cluster as its own contour set.
// Returns { svgString, epsString, metrics, layers } where layers are
// [{ color: {hex,pop}, polygons }] ordered by population (background-ish
// colors first so overlaps never hide the important subject).
export function traceColorImageData(imageData, w, h, opts) {
  const {
    colors = 8,
    removeBg = true,
    smoothing = 0.5,
    curves = true,
    transparentBg = true,
    bgColor = '#ffffff',
    blur = 0,
    despeckle = 0,
    fillHoles = 0,
    title = 'vector',
  } = opts;

  let { rgb, alpha } = imageDataToRgb(imageData);
  if (blur > 0) rgb = blurRgb(rgb, w, h, Math.round(blur));

  const { colors: palette, assignments } = kmeansQuantize(rgb, alpha, w, h, colors);
  const colorCount = palette.length;
  if (!colorCount) {
    return { svgString: '', epsString: '', metrics: null, layers: [] };
  }

  let bgIndex = -1;
  if (removeBg) bgIndex = detectBackground(assignments, w, h, colorCount);

  const layers = [];
  for (let c = 0; c < colorCount; c += 1) {
    if (c === bgIndex) continue;
    const mask = new Uint8Array(w * h);
    let onCount = 0;
    for (let i = 0; i < assignments.length; i += 1) {
      if (assignments[i] === c) {
        mask[i] = 1;
        onCount += 1;
      }
    }
    if (!onCount) continue;
    let cleaned = mask;
    if (despeckle > 0 || fillHoles > 0) {
      cleaned = cleanMask(mask, w, h, despeckle, fillHoles);
    }
    const polygons = tracePolygons(cleaned, w, h);
    if (!polygons.length) continue;
    const simplified = simplifyPolygons(polygons, smoothing);
    if (!simplified.length) continue;
    layers.push({ color: palette[c], polygons: simplified, coverage: onCount / (w * h) });
  }

  // Order background-ish colors first (largest coverage at the front) so
  // smaller foreground shapes render crisply on top.
  layers.sort((a, b) => b.coverage - a.coverage);

  const svgString = buildColorSvgString({
    layers, width: w, height: h, transparentBg, bgColor, curves,
  });
  const epsString = buildColorEpsString({
    layers, width: w, height: h, transparentBg, bgColor, curves, title,
  });

  const pointCount = layers.reduce((s, l) => s + l.polygons.reduce((ss, p) => ss + p.length, 0), 0);
  const polyCount = layers.reduce((s, l) => s + l.polygons.length, 0);
  const metrics = {
    colors: layers.length,
    totalColors: colorCount,
    polyCount,
    pointCount,
    removedBg: bgIndex >= 0,
  };

  return { svgString, epsString, metrics, layers };
}

// Rasterize an SVG string to a PNG blob at integer scale. Fully client-side.
export function svgToPngBlob(svgString, width, height, scale = 2, transparentBg = true) {
  return new Promise((resolve, reject) => {
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!transparentBg) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode PNG.'));
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('Could not rasterize SVG.'));
    img.src = url;
  });
}