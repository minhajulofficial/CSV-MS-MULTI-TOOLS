// Backdrop, drop-shadow and edge-quality helpers for the BG Remover
// export path.
//
// Everything in this module is plain JavaScript with no imports, so the
// pure pixel functions can be unit-tested in Node and the canvas
// functions run unchanged in the browser. No new dependencies, no
// network calls, no model or engine code lives here — the removal
// engines stay in bgRemovalEngine.js / @imgly.
//
// The preset VALUES (colours, gradient stops, edge thresholds) match
// the reference implementation's data; all labels, UI copy and code
// below are written fresh for CSV Tree.

// Settings are persisted under this key (csvtree_*, never the
// reference app's csvnest_* key).
export const BG_SETTINGS_STORAGE = 'csvtree_bg_remover_settings';

// ── Backdrop colour presets ──────────────────────────────────────────
// Plain colour values, reused as data. Labels are our own.
export const BACKDROP_COLORS = [
  { id: 'pure-white',   label: 'Pure White',  value: '#ffffff', blurb: 'E-commerce' },
  { id: 'studio-gray',  label: 'Studio Gray', value: '#e2e8f0', blurb: '' },
  { id: 'neutral-dark', label: 'Neutral Dark', value: '#0f172a', blurb: '' },
  { id: 'warm-beige',   label: 'Warm Beige',  value: '#f5efe6', blurb: '' },
  { id: 'mint-soft',    label: 'Mint Soft',   value: '#e6f4ea', blurb: '' },
  { id: 'powder-blue',  label: 'Powder Blue', value: '#e8f0fe', blurb: '' },
  { id: 'dusty-rose',   label: 'Dusty Rose',  value: '#fce8e6', blurb: '' },
  { id: 'amazon-white', label: 'Amazon White', value: '#ffffff', blurb: 'Pure white' },
];

// Kept from the previous Background options so the studio-green
// workflow (and the sidebar tip) survives the upgrade.
export const STUDIO_GREEN = { id: 'studio-green', label: 'Studio Green', value: '#00b140', blurb: '' };

// ── Gradient presets ─────────────────────────────────────────────────
export const GRADIENT_PRESETS = [
  { id: 'studio-spotlight', label: 'Studio Spotlight', from: '#ffffff', to: '#cbd5e1', type: 'radial' },
  { id: 'cyber-neon',       label: 'Cyber Neon',       from: '#3b82f6', to: '#1d4ed8', type: 'linear' },
  { id: 'warm-sunset',      label: 'Warm Sunset',      from: '#fef08a', to: '#f97316', type: 'linear' },
  { id: 'midnight-glow',    label: 'Midnight Glow',    from: '#1e293b', to: '#020617', type: 'radial' },
  { id: 'emerald-depth',    label: 'Emerald Depth',    from: '#10b981', to: '#064e3b', type: 'radial' },
];

// ── Edge quality presets ─────────────────────────────────────────────
// noise / solid are alpha thresholds (0–1): at or below noise the
// pixel is fully transparent, at or above solid it is fully opaque,
// between them the alpha is remapped with a smoothstep curve.
// shiftEdge moves the mask edge: negative contracts inward (kills
// light halos), positive expands outward (preserves hair/fur wisps).
// smooth is a post blur + re-contrast pass (0 = off).
export const EDGE_PRESETS = [
  {
    id: 'clean', label: 'Clean Cut', badge: 'Recommended',
    desc: 'Zero background noise, sharp natural boundaries.',
    noise: 0.15, solid: 0.85, shiftEdge: 0, smooth: 0,
  },
  {
    id: 'aggressive', label: 'Ultra Studio', badge: 'Strip halo',
    desc: 'Contracts edges inward to remove light halos.',
    noise: 0.2, solid: 0.82, shiftEdge: -20, smooth: 0,
  },
  {
    id: 'fine', label: 'Fine Detail', badge: 'Soft edge',
    desc: 'Expands the boundary to keep delicate wisps and strands.',
    noise: 0.08, solid: 0.9, shiftEdge: 10, smooth: 0,
  },
];

export const DEFAULT_BACKDROP = {
  type: 'transparent',
  color: '#ffffff',
  gradientFrom: '#f1f5f9',
  gradientTo: '#94a3b8',
  gradientType: 'radial',
  blurAmount: 16,
};

export const DEFAULT_SHADOW = {
  enabled: false,
  blur: 20,
  opacity: 0.35,
  offsetY: 12,
  color: '#000000',
};

export const BACKDROP_TYPES = [
  { id: 'transparent', label: 'Transparent' },
  { id: 'color', label: 'Colour' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'blur', label: 'Blur' },
];

// ── Small helpers ────────────────────────────────────────────────────

export function hexToRgba(hex, alpha) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return `rgba(0, 0, 0, ${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function clampQuality(pct) {
  return Math.max(0.4, Math.min(1, pct / 100));
}

export function resolveDownloadMime(formatId) {
  if (formatId === 'jpeg') return 'image/jpeg';
  if (formatId === 'webp') return 'image/webp';
  return 'image/png';
}

export function formatHasAlpha(formatId) {
  return formatId !== 'jpeg';
}

// JPEG has no alpha channel: a transparent backdrop would encode as
// black, so fall back to white. Every other format keeps the backdrop.
export function effectiveBackdrop(backdrop, formatId) {
  const b = backdrop || DEFAULT_BACKDROP;
  if (formatId === 'jpeg' && b.type === 'transparent') {
    return { ...b, type: 'color', color: '#ffffff' };
  }
  return b;
}

export function resolveEdgePreset(preset) {
  if (typeof preset === 'string') {
    return EDGE_PRESETS.find((p) => p.id === preset) || EDGE_PRESETS[0];
  }
  if (preset && typeof preset === 'object') {
    return { ...EDGE_PRESETS[0], ...preset };
  }
  return EDGE_PRESETS[0];
}

// Reference geometry: a |shiftEdge| of 100 moves the edge by up to
// 12 px on a 1024 px mask. Scale that radius with the image so the
// effect is the same at any resolution.
export function edgeShiftRadiusPx(shiftEdge, width, height) {
  return (Math.abs(shiftEdge) / 100) * 12 * (Math.max(width, height) / 1024);
}

// ── Alpha-mask post-processing (pure pixel code) ─────────────────────

function smoothstep01(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function thresholdAlpha(alpha, noise, solid) {
  const lo = noise * 255;
  const hi = solid * 255;
  const span = Math.max(1, hi - lo);
  const out = new Uint8ClampedArray(alpha.length);
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i];
    if (a <= lo) out[i] = 0;
    else if (a >= hi) out[i] = 255;
    else out[i] = Math.round(smoothstep01((a - lo) / span) * 255);
  }
  return out;
}

// One separable min/max pass at an integer radius (edge-clamped).
function minMaxPass(alpha, w, h, r, isMax) {
  const tmp = new Uint8ClampedArray(alpha.length);
  const out = new Uint8ClampedArray(alpha.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = isMax ? 0 : 255;
      for (let k = -r; k <= r; k++) {
        const xx = Math.min(w - 1, Math.max(0, x + k));
        const v = alpha[y * w + xx];
        best = isMax ? Math.max(best, v) : Math.min(best, v);
      }
      tmp[y * w + x] = best;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = isMax ? 0 : 255;
      for (let k = -r; k <= r; k++) {
        const yy = Math.min(h - 1, Math.max(0, y + k));
        const v = tmp[yy * w + x];
        best = isMax ? Math.max(best, v) : Math.min(best, v);
      }
      out[y * w + x] = best;
    }
  }
  return out;
}

// Erode (shift < 0, min filter) or dilate (shift > 0, max filter) the
// alpha mask. A fractional radius blends the floor/ceil results, the
// same interpolation the reference uses.
function shiftAlpha(alpha, w, h, radius, isMax) {
  const r0 = Math.floor(radius);
  const r1 = Math.ceil(radius);
  const frac = radius - r0;
  const at0 = minMaxPass(alpha, w, h, r0, isMax);
  if (r1 === r0 || frac === 0) return at0;
  const at1 = minMaxPass(alpha, w, h, r1, isMax);
  const out = new Uint8ClampedArray(alpha.length);
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.round(at0[i] * (1 - frac) + at1[i] * frac);
  }
  return out;
}

// Box blur on alpha (separable, sliding-window sums) + smoothstep
// re-contrast. Only used when a preset sets smooth > 0; all shipped
// presets use 0, so this path is dormant but implemented, not faked.
function smoothAlpha(alpha, w, h, smooth) {
  const radius = Math.max(1, Math.round((smooth / 100) * 3.5 * (Math.max(w, h) / 1024)));
  const tmp = new Float32Array(alpha.length);
  const blurred = new Float32Array(alpha.length);
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) {
      sum += alpha[y * w + Math.min(w - 1, Math.max(0, k))];
    }
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / (2 * radius + 1);
      const xOut = x - radius;
      const xIn = x + radius + 1;
      sum -= alpha[y * w + Math.min(w - 1, Math.max(0, xOut))];
      sum += alpha[y * w + Math.min(w - 1, Math.max(0, xIn))];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) {
      sum += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
    }
    for (let y = 0; y < h; y++) {
      blurred[y * w + x] = sum / (2 * radius + 1);
      const yOut = y - radius;
      const yIn = y + radius + 1;
      sum -= tmp[Math.min(h - 1, Math.max(0, yOut)) * w + x];
      sum += tmp[Math.min(h - 1, Math.max(0, yIn)) * w + x];
    }
  }
  const out = new Uint8ClampedArray(alpha.length);
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.round(smoothstep01(blurred[i] / 255) * 255);
  }
  return out;
}

// Apply one edge preset to an ImageData's alpha channel, in place.
// RGB is untouched; only alpha is remapped / shifted / smoothed.
export function applyEdgePreset(imageData, preset) {
  const { data, width: w, height: h } = imageData;
  const p = resolveEdgePreset(preset);
  const px = w * h;
  const alpha = new Uint8ClampedArray(px);
  for (let i = 0; i < px; i++) alpha[i] = data[i * 4 + 3];
  let out = thresholdAlpha(alpha, p.noise, p.solid);
  if (p.shiftEdge) {
    out = shiftAlpha(out, w, h, edgeShiftRadiusPx(p.shiftEdge, w, h), p.shiftEdge > 0);
  }
  if (p.smooth) {
    out = smoothAlpha(out, w, h, p.smooth);
  }
  for (let i = 0; i < px; i++) data[i * 4 + 3] = out[i];
  return imageData;
}

// ── Canvas compositing ───────────────────────────────────────────────

// Paint the backdrop onto ctx (which must already be cleared / empty).
// `originalImage` is only needed for the blur backdrop; without it we
// fall back to a dark fill, like the reference does on load failure.
export function paintBackdrop(ctx, width, height, backdrop, originalImage) {
  const b = backdrop || DEFAULT_BACKDROP;
  if (b.type === 'color') {
    ctx.fillStyle = b.color || '#ffffff';
    ctx.fillRect(0, 0, width, height);
  } else if (b.type === 'gradient') {
    let grad;
    if (b.gradientType === 'linear') {
      grad = ctx.createLinearGradient(0, 0, width, height);
    } else {
      grad = ctx.createRadialGradient(
        width / 2, height * 0.45, Math.min(width, height) * 0.1,
        width / 2, height / 2, Math.max(width, height) * 0.7,
      );
    }
    grad.addColorStop(0, b.gradientFrom || '#ffffff');
    grad.addColorStop(1, b.gradientTo || '#94a3b8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (b.type === 'blur') {
    if (originalImage) {
      const scale = 1.06;
      const pw = width * scale;
      const ph = height * scale;
      ctx.save();
      ctx.filter = `blur(${b.blurAmount ?? 16}px)`;
      ctx.drawImage(originalImage, (width - pw) / 2, (height - ph) / 2, pw, ph);
      ctx.restore();
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);
    }
  }
  // 'transparent': nothing to paint.
}

// Draw the cutout (`source` canvas/image) onto ctx, with a drop
// shadow underneath when enabled and a backdrop is present. The
// shadow pass draws the cutout once with shadow settings, then the
// cutout is drawn again plain so the foreground stays crisp.
export function paintCutout(ctx, source, width, height, shadow, hasBackdrop) {
  const s = shadow || DEFAULT_SHADOW;
  if (s.enabled && hasBackdrop) {
    ctx.save();
    ctx.shadowColor = hexToRgba(s.color || '#000000', s.opacity ?? 0.35);
    ctx.shadowBlur = s.blur ?? 20;
    ctx.shadowOffsetY = s.offsetY ?? 12;
    ctx.shadowOffsetX = 0;
    ctx.drawImage(source, 0, 0, width, height);
    ctx.restore();
  }
  ctx.drawImage(source, 0, 0, width, height);
}

// CSS background for the compare-slider preview overlay. Returns null
// for transparent (the caller falls back to the checker pattern).
// The blur preview reuses the original photo uncovered — an
// approximation of the exported blurred backdrop.
export function backdropPreviewStyle(backdrop, originalUrl) {
  const b = backdrop || DEFAULT_BACKDROP;
  if (b.type === 'color') {
    return { backgroundColor: b.color || '#ffffff' };
  }
  if (b.type === 'gradient') {
    const from = b.gradientFrom || '#ffffff';
    const to = b.gradientTo || '#94a3b8';
    if (b.gradientType === 'linear') {
      return { backgroundImage: `linear-gradient(135deg, ${from}, ${to})` };
    }
    return { backgroundImage: `radial-gradient(ellipse at 50% 45%, ${from}, ${to})` };
  }
  if (b.type === 'blur' && originalUrl) {
    return {
      backgroundImage: `url(${originalUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  return null;
}
