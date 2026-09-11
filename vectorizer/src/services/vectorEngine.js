// Pro vector engine — Vector Magic / vectorizer.ai style pipeline:
// preprocess (upscale, denoise, bg-remove) → median-cut palette → tuned trace → stats.
// Input: PNG/JPG/GIF/WebP/BMP → Output: SVG (+ PNG render, stats).

const MAX_DIM = 1600;
const UPSCALE_MIN = 500;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = reject;
    img.src = url;
  });
}

function toCanvas(img, w, h, smooth = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = smooth;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return c;
}

// 3x3 median denoise on RGB (keeps alpha)
function medianDenoise(imgData) {
  const { data, width: w, height: h } = imgData;
  const out = new Uint8ClampedArray(data);
  const at = (x, y, c) => data[(((y < 0 ? 0 : y >= h ? h - 1 : y) * w) + (x < 0 ? 0 : x >= w ? w - 1 : x)) * 4 + c];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 3; c++) {
        const v = [at(x-1,y-1,c),at(x,y-1,c),at(x+1,y-1,c),at(x-1,y,c),at(x,y,c),at(x+1,y,c),at(x-1,y+1,c),at(x,y+1,c),at(x+1,y+1,c)];
        v.sort((a, b) => a - b);
        out[(y * w + x) * 4 + c] = v[4];
      }
    }
  }
  return new ImageData(out, w, h);
}

// Flood-fill background removal from 4 corners (tolerance on RGB distance)
function removeBackground(imgData, tolerance = 32) {
  const { data, width: w, height: h } = imgData;
  const dist2 = (i, r, g, b) => {
    const dr = data[i] - r, dg = data[i + 1] - g, db = data[i + 2] - b;
    return dr * dr + dg * dg + db * db;
  };
  const tol2 = tolerance * tolerance * 3;
  const seeds = [];
  const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
  for (const [cx, cy] of corners) {
    const i = (cy * w + cx) * 4;
    seeds.push([data[i], data[i + 1], data[i + 2]]);
  }
  const r = Math.round(seeds.reduce((s, c) => s + c[0], 0) / 4);
  const g = Math.round(seeds.reduce((s, c) => s + c[1], 0) / 4);
  const b = Math.round(seeds.reduce((s, c) => s + c[2], 0) / 4);
  const seen = new Uint8Array(w * h);
  const stack = [...corners];
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const p = y * w + x;
    if (seen[p]) continue;
    seen[p] = 1;
    const i = p * 4;
    if (dist2(i, r, g, b) > tol2) continue;
    data[i + 3] = 0;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return imgData;
}

// Median-cut quantization → { palette: [{r,g,b,count}], map pixel fn }
function medianCut(pixels, maxColors) {
  // pixels: array of [r,g,b] (opaque only)
  if (!pixels.length) return [];
  let boxes = [pixels];
  while (boxes.length < maxColors) {
    let bi = -1, bestRange = 0;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box.length < 2) continue;
      let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
      for (const p of box) {
        if (p[0] < rMin) rMin = p[0]; if (p[0] > rMax) rMax = p[0];
        if (p[1] < gMin) gMin = p[1]; if (p[1] > gMax) gMax = p[1];
        if (p[2] < bMin) bMin = p[2]; if (p[2] > bMax) bMax = p[2];
      }
      const range = Math.max(rMax - rMin, gMax - gMin, bMax - bMin);
      if (range > bestRange) { bestRange = range; bi = i; }
    }
    if (bi < 0) break;
    const box = boxes[bi];
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
    for (const p of box) {
      if (p[0] < rMin) rMin = p[0]; if (p[0] > rMax) rMax = p[0];
      if (p[1] < gMin) gMin = p[1]; if (p[1] > gMax) gMax = p[1];
      if (p[2] < bMin) bMin = p[2]; if (p[2] > bMax) bMax = p[2];
    }
    const ch = (rMax - rMin >= gMax - gMin && rMax - rMin >= bMax - bMin) ? 0 : (gMax - gMin >= bMax - bMin ? 1 : 2);
    const sorted = [...box].sort((a, b) => a[ch] - b[ch]);
    const mid = Math.floor(sorted.length / 2);
    boxes.splice(bi, 1, sorted.slice(0, mid), sorted.slice(mid));
  }
  return boxes.filter((b) => b.length).map((box) => {
    const n = box.length;
    return {
      r: Math.round(box.reduce((s, p) => s + p[0], 0) / n),
      g: Math.round(box.reduce((s, p) => s + p[1], 0) / n),
      b: Math.round(box.reduce((s, p) => s + p[2], 0) / n),
      count: n,
    };
  }).sort((a, b) => b.count - a.count);
}

function nearest(palette, r, g, b) {
  let bi = 0, bd = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const c = palette[i];
    const d = (c.r - r) ** 2 + (c.g - g) ** 2 + (c.b - b) ** 2;
    if (d < bd) { bd = d; bi = i; }
  }
  return palette[bi];
}

const DETAIL_PRESETS = {
  low: { blurradius: 4, blurdelta: 48, mincolorratio: 0.05, ltres: 2, qtres: 2, pathomit: 16, autoColors: 8 },
  medium: { blurradius: 2, blurdelta: 24, mincolorratio: 0.02, ltres: 1, qtres: 1, pathomit: 8, autoColors: 16 },
  high: { blurradius: 0, blurdelta: 0, mincolorratio: 0, ltres: 1, qtres: 1, pathomit: 2, autoColors: 32 },
};

export async function vectorizeImage(file, opts = {}) {
  const {
    mode = 'color',           // color | bw
    imageType = 'auto',       // auto | photo | artwork | sharp
    detail = 'medium',        // low | medium | high
    colorCount = 16,
    paletteMode = 'auto',     // auto | custom
    customPalette = null,     // [{r,g,b}] edited by user
    denoise = 0,              // 0..2 (off/soft/strong)
    removeBackground = false,
  } = opts;

  const preset = DETAIL_PRESETS[detail] || DETAIL_PRESETS.medium;

  // 1. Load + normalize size
  const img = await loadImage(file);
  let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  if (w > MAX_DIM || h > MAX_DIM) {
    const r = Math.min(MAX_DIM / w, MAX_DIM / h);
    w = Math.round(w * r); h = Math.round(h * r);
  } else if (Math.max(w, h) < UPSCALE_MIN) {
    const r = UPSCALE_MIN / Math.max(w, h);
    w = Math.round(w * r); h = Math.round(h * r);
  }
  const canvas = toCanvas(img, w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let imgData = ctx.getImageData(0, 0, w, h);

  // 2. Denoise
  if (denoise > 0) {
    imgData = medianDenoise(imgData);
    if (denoise > 1) imgData = medianDenoise(imgData);
    ctx.putImageData(imgData, 0, 0);
  }

  // 3. Background removal
  if (removeBackground) {
    imgData = removeBackground(imgData, 36);
    ctx.putImageData(imgData, 0, 0);
  }

  // 4. Palette (median-cut on opaque pixels; B&W = 2-tone threshold)
  let palette;
  if (mode === 'bw') {
    palette = [{ r: 0, g: 0, b: 0, count: 1 }, { r: 255, g: 255, b: 255, count: 1 }];
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = lum > 128 ? 255 : 0;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  } else if (paletteMode === 'custom' && Array.isArray(customPalette) && customPalette.length) {
    palette = customPalette.map((c) => ({ r: c.r | 0, g: c.g | 0, b: c.b | 0, count: 0 }));
  } else {
    const px = [];
    const d = imgData.data;
    const step = Math.max(1, Math.floor((w * h) / 20000));
    for (let p = 0; p < w * h; p += step) {
      if (d[p * 4 + 3] === 0) continue;
      px.push([d[p * 4], d[p * 4 + 1], d[p * 4 + 2]]);
    }
    palette = medianCut(px, Math.min(64, Math.max(2, colorCount || preset.autoColors)));
  }

  // 5. Quantize pixels to palette
  const d = imgData.data;
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (d[i + 3] === 0) continue;
    const c = nearest(palette, d[i], d[i + 1], d[i + 2]);
    d[i] = c.r; d[i + 1] = c.g; d[i + 2] = c.b;
  }
  ctx.putImageData(imgData, 0, 0);
  const segPreview = canvas.toDataURL('image/png');

  // 6. Trace with tuned options
  const sharp = imageType === 'sharp' || (imageType === 'auto' && mode === 'bw');
  const mod = await import('imagetracerjs');
  const ImageTracer = mod.default || mod.ImageTracer || mod;
  const svg = ImageTracer.imagedataToSVG(imgData, {
    ltres: preset.ltres,
    qtres: preset.qtres,
    pathomit: preset.pathomit,
    rightangleenhance: sharp,
    numberofcolors: Math.min(64, Math.max(2, palette.length)),
    mincolorratio: preset.mincolorratio,
    scale: 1,
    roundcoords: 1,
    viewbox: true,
    desc: false,
    blurradius: preset.blurradius,
    blurdelta: preset.blurdelta,
    strokewidth: 0,
    linefilter: false,
  });

  const pathCount = (svg.match(/<path[\s>]/g) || []).length;
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');
  return {
    svg,
    width: w,
    height: h,
    segPreview,
    palette: palette.map((c) => ({ ...c, hex: hex(c) })),
    pathCount,
    sizeKB: Math.round(new Blob([svg]).size / 102.4) / 10,
  };
}

export function svgToEps() {
  throw new Error('EPS export coming with the engine upgrade.');
}

export function svgToDxf() {
  throw new Error('DXF export coming with the engine upgrade.');
}
