// Y2K halftone shapes (Stock Builder v2): sticker-sheet sets of sparkles,
// stars, hearts, spheres and flowers filled with real vector halftone dots
// (dot size follows a linear or radial gradient, clipped to the shape).

import { makeRng, resolvePalette, luminance, fx } from './stockPalettes.js';

export const Y2K_SHAPES = ['sparkle', 'star8', 'star5', 'heart', 'sphere', 'flower', 'cross', 'burst', 'blob'];
export const Y2K_LAYOUTS = ['sheet 12', 'sheet 20', 'single'];

function starPts(cx, cy, R, r, n, rot = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 ? r : R;
    const a = rot + (i * Math.PI) / n;
    p.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return p;
}
const poly = (p) => 'M' + p.map(([x, y]) => `${fx(x)} ${fx(y)}`).join(' L') + ' Z';

function shapePath(rng, kind, cx, cy, R) {
  if (kind === 'sparkle') {
    // 4-point sparkle with concave sides.
    let d = '';
    const k = R * 0.16;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 - Math.PI / 2;
      const tx = cx + R * Math.cos(a), ty = cy + R * Math.sin(a);
      const b = a + Math.PI / 2;
      const nx = cx + R * Math.cos(b), ny = cy + R * Math.sin(b);
      if (!i) d += `M${fx(tx)} ${fx(ty)}`;
      d += ` Q${fx(cx + k * Math.cos(a + Math.PI / 4))} ${fx(cy + k * Math.sin(a + Math.PI / 4))} ${fx(nx)} ${fx(ny)}`;
    }
    return d + ' Z';
  }
  if (kind === 'star8') return poly(starPts(cx, cy, R, R * 0.42, 8));
  if (kind === 'star5') return poly(starPts(cx, cy, R, R * 0.45, 5));
  if (kind === 'burst') return poly(starPts(cx, cy, R, R * 0.72, 16));
  if (kind === 'cross') {
    const w = R * 0.36;
    return `M${fx(cx - w)} ${fx(cy - R)} H${fx(cx + w)} V${fx(cy - w)} H${fx(cx + R)} V${fx(cy + w)} H${fx(cx + w)} V${fx(cy + R)} H${fx(cx - w)} V${fx(cy + w)} H${fx(cx - R)} V${fx(cy - w)} H${fx(cx - w)} Z`;
  }
  if (kind === 'heart') {
    const s = R * 2;
    return `M${fx(cx)} ${fx(cy + s * 0.42)} C${fx(cx - s * 0.08)} ${fx(cy + s * 0.3)} ${fx(cx - s * 0.5)} ${fx(cy + s * 0.05)} ${fx(cx - s * 0.5)} ${fx(cy - s * 0.18)} C${fx(cx - s * 0.5)} ${fx(cy - s * 0.45)} ${fx(cx - s * 0.18)} ${fx(cy - s * 0.52)} ${fx(cx)} ${fx(cy - s * 0.28)} C${fx(cx + s * 0.18)} ${fx(cy - s * 0.52)} ${fx(cx + s * 0.5)} ${fx(cy - s * 0.45)} ${fx(cx + s * 0.5)} ${fx(cy - s * 0.18)} C${fx(cx + s * 0.5)} ${fx(cy + s * 0.05)} ${fx(cx + s * 0.08)} ${fx(cy + s * 0.3)} ${fx(cx)} ${fx(cy + s * 0.42)} Z`;
  }
  if (kind === 'flower') {
    const n = 6;
    let d = '';
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const r0 = R * 0.62;
      const p0 = [cx + r0 * Math.cos(a0), cy + r0 * Math.sin(a0)];
      const p1 = [cx + r0 * Math.cos(a1), cy + r0 * Math.sin(a1)];
      const am = (a0 + a1) / 2;
      const c = [cx + R * 1.25 * Math.cos(am), cy + R * 1.25 * Math.sin(am)];
      d += (i ? '' : `M${fx(p0[0])} ${fx(p0[1])}`) + ` Q${fx(c[0])} ${fx(c[1])} ${fx(p1[0])} ${fx(p1[1])}`;
    }
    return d + ' Z';
  }
  if (kind === 'blob') {
    const n = 8;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = R * rng.range(0.65, 1);
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    let d = '';
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      d += (i ? '' : `M${fx((pts[n - 1][0] + p[0]) / 2)} ${fx((pts[n - 1][1] + p[1]) / 2)}`) + ` Q${fx(p[0])} ${fx(p[1])} ${fx(m[0])} ${fx(m[1])}`;
    }
    return d + ' Z';
  }
  // sphere
  return `M${fx(cx - R)} ${fx(cy)} A${fx(R)} ${fx(R)} 0 1 0 ${fx(cx + R)} ${fx(cy)} A${fx(R)} ${fx(R)} 0 1 0 ${fx(cx - R)} ${fx(cy)} Z`;
}

// Halftone dots across the shape's box; size from a gradient field.
function halftone(rng, kind, cx, cy, R, color, cells) {
  const step = (2 * R) / cells;
  const radial = kind === 'sphere' || rng.chance(0.4);
  const ang = rng.range(0, Math.PI * 2);
  const hx = cx - R * 0.35, hy = cy - R * 0.35;
  const out = [];
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      const x = cx - R + i * step + (j % 2 ? step / 2 : 0);
      const y = cy - R + j * step;
      let t;
      if (radial) t = Math.min(1, Math.hypot(x - hx, y - hy) / (R * 1.5));
      else t = ((x - cx) * Math.cos(ang) + (y - cy) * Math.sin(ang)) / (2 * R) + 0.5;
      const r = step * 0.62 * Math.max(0, Math.min(1, t * 1.15));
      if (r > step * 0.05) out.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r)}"/>`);
    }
  }
  return `<g fill="${color}">${out.join('')}</g>`;
}

export function buildY2K({ width: W, height: H, style = 'random', palette = 'mono', layout = 'sheet 12', look = 'black & white', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  let bg, ink;
  if (look === 'black & white') {
    const dark = rng.chance(0.5);
    bg = dark ? '#0E0E0E' : '#F2F2F0';
    ink = dark ? '#F2F2F0' : '#0E0E0E';
  } else if (look === 'acid colour') {
    bg = rng.pick(['#C6F432', '#E8262E', '#2F6BFF', '#FF5FB0']);
    ink = luminance(bg) > 0.55 ? '#0E0E0E' : '#F2F2F0';
  } else {
    bg = pal.colors[0];
    ink = pal.colors[pal.colors.length - 1];
    if (Math.abs(luminance(bg) - luminance(ink)) < 0.3) ink = luminance(bg) > 0.5 ? '#111111' : '#F5F5F5';
  }
  const n = layout === 'single' ? 1 : layout === 'sheet 20' ? 20 : 12;
  const cols = n === 1 ? 1 : n === 12 ? 4 : 5;
  const rows = Math.ceil(n / cols);
  const cw = W / cols, ch = H / rows;
  const R = Math.min(cw, ch) * (n === 1 ? 0.4 : 0.36);
  const cells = n === 1 ? 46 : n === 12 ? 26 : 22;
  const order = rng.shuffle(Y2K_SHAPES);
  const defs = [];
  const items = [];
  for (let i = 0; i < n; i++) {
    const cx = (i % cols + 0.5) * cw, cy = (Math.floor(i / cols) + 0.5) * ch;
    const kind = Y2K_SHAPES.includes(style) ? style : order[i % order.length];
    const d = shapePath(rng, kind, cx, cy, R);
    defs.push(`<clipPath id="y${i}"><path d="${d}"/></clipPath>`);
    const solid = rng.chance(0.25);
    items.push(`<g id="Shape_${i + 1}">` + (solid
      ? `<path d="${d}" fill="${ink}"/>`
      : `<g clip-path="url(#y${i})">${halftone(rng, kind, cx, cy, R * 1.15, ink, cells)}</g>`) + '</g>');
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    items.join('') + '</svg>';
  return { svg, info: `${n === 1 ? 'single shape' : `${n}-shape sheet`} · ${look}`, style };
}
