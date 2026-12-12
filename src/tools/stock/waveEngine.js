// Fluid wave backgrounds (Stock Builder v2): layered hills, flowing line
// art and ribbons. Every shape is a smooth Bezier path, so SVG/EPS output
// is fully editable vector with named layer groups.

import { makeRng, resolvePalette, mix, smoothPath, luminance, fx } from './stockPalettes.js';

export const WAVE_STYLES = ['layered', 'flow lines', 'ribbons', 'top & bottom'];

function waveFn(rng, W, amp) {
  const h = [];
  const n = rng.int(2, 3);
  for (let i = 0; i < n; i++) h.push({ f: rng.range(0.6, 2.4) * (i + 1), p: rng.range(0, Math.PI * 2), a: amp / (i + 1.2) });
  return (x) => h.reduce((s, k) => s + k.a * Math.sin(k.p + (x / W) * Math.PI * k.f), 0);
}

function samplePts(W, y0, fn, steps = 14) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const x = -0.05 * W + (i / steps) * 1.1 * W;
    pts.push([x, y0 + fn(x)]);
  }
  return pts;
}

export function buildWaves({ width: W, height: H, style = 'random', palette = 'random', layers = 6, seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = WAVE_STYLES.includes(style) ? style : rng.pick(WAVE_STYLES);
  const cols = pal.colors.slice(1);
  const bg = pal.colors[0];
  const defs = [];
  const body = [];
  const N = Math.max(3, Math.min(12, parseInt(layers, 10) || 6));

  if (st === 'layered' || st === 'top & bottom') {
    const fromTop = st === 'top & bottom';
    // Colour ramp across the stack, light→deep (or the reverse on dark).
    const a = cols[0];
    const b = cols[cols.length - 1];
    const count = fromTop ? Math.ceil(N / 2) : N;
    const drawStack = (top) => {
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 1 : i / (count - 1);
        const color = mix(a, b, t);
        const gid = `w${body.length}`;
        defs.push(`<linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${mix(color, rng.pick(cols), 0.35)}"/></linearGradient>`);
        const frac = fromTop ? 0.08 + t * 0.26 : 0.22 + t * 0.62;
        const y0 = top ? H * frac : H * (1 - (fromTop ? frac : 1 - frac));
        const fn = waveFn(rng, W, H * rng.range(0.03, 0.08));
        const pts = samplePts(W, top ? y0 : y0, fn);
        const line = smoothPath(pts);
        const edge = top ? `L${fx(W * 1.05)} ${fx(-10)} L${fx(-W * 0.05)} ${fx(-10)} Z` : `L${fx(W * 1.05)} ${fx(H + 10)} L${fx(-W * 0.05)} ${fx(H + 10)} Z`;
        body.push(`<path d="${line} ${edge}" fill="url(#${gid})"/>`);
      }
    };
    if (fromTop) {
      // Top stack drawn deepest-first so the lightest band sits at the edge.
      const before = body.length;
      drawStack(true);
      const top = body.splice(before).reverse();
      body.push(...top);
      drawStack(false);
    } else {
      drawStack(false);
    }
  } else if (st === 'flow lines') {
    const lines = 40 + N * 12;
    const fnA = waveFn(rng, W, H * rng.range(0.12, 0.22));
    const fnB = waveFn(rng, W, H * rng.range(0.12, 0.22));
    const yA = H * rng.range(0.15, 0.4);
    const yB = H * rng.range(0.6, 0.85);
    const sw = Math.max(1.5, Math.min(W, H) / 900);
    const c1 = cols[0], c2 = cols[cols.length - 1];
    for (let i = 0; i < lines; i++) {
      const t = i / (lines - 1);
      const pts = samplePts(W, 0, (x) => yA + fnA(x) + (yB + fnB(x) - yA - fnA(x)) * t, 24);
      body.push(`<path d="${smoothPath(pts)}" fill="none" stroke="${mix(c1, c2, t)}" stroke-width="${fx(sw)}" stroke-linecap="round"/>`);
    }
  } else {
    // ribbons: a few wide gradient bands crossing the canvas.
    const count = Math.max(3, Math.round(N / 2));
    for (let i = 0; i < count; i++) {
      const y0 = H * rng.range(0.15, 0.85);
      const thick = H * rng.range(0.08, 0.2);
      const fn = waveFn(rng, W, H * rng.range(0.12, 0.25));
      const top = samplePts(W, y0, fn, 16);
      const fn2 = waveFn(rng, W, thick * 0.4);
      const bottom = top.map(([x, y]) => [x, y + thick + fn2(x)]).reverse();
      const gid = `r${i}`;
      const c = cols[i % cols.length];
      defs.push(`<linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset=".5" stop-color="${mix(c, cols[(i + 1) % cols.length], 0.6)}"/><stop offset="1" stop-color="${c}" stop-opacity=".9"/></linearGradient>`);
      const d = smoothPath(top) + ' L' + smoothPath(bottom).slice(1) + ' Z';
      body.push(`<path d="${d}" fill="url(#${gid})"/>`);
    }
  }

  const bgFill = st === 'flow lines' && luminance(bg) > 0.5 ? bg : bg;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs>${defs.join('')}</defs><g id="Background"><rect width="${W}" height="${H}" fill="${bgFill}"/></g>` +
    `<g id="Waves">${body.join('')}</g></svg>`;
  return { svg, info: `${st} · ${pal.label} · ${body.length} paths`, palette: pal, style: st };
}
