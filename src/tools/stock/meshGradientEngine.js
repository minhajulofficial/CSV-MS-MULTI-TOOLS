// Mesh / aurora gradient backgrounds (Stock Builder v2).
// Output is a real SVG: a base fill plus soft radial-gradient blobs, so it
// stays editable and scales to any size. Grain is a raster-only finish
// applied by the tool after painting (see applyGrain in stockPalettes).

import { makeRng, resolvePalette, mix, fx } from './stockPalettes.js';

export const MESH_STYLES = ['mesh', 'aurora', 'corner glow', 'holographic', 'sunrise', 'blob'];

function blob(defs, body, id, cx, cy, rx, ry, rot, color, alpha, soft) {
  defs.push(
    `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${fx(alpha * 100) / 100}"/>` +
      `<stop offset="${soft}" stop-color="${color}" stop-opacity="${fx(alpha * 55) / 100}"/>` +
      `<stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`,
  );
  body.push(`<ellipse cx="${fx(cx)}" cy="${fx(cy)}" rx="${fx(rx)}" ry="${fx(ry)}" fill="url(#${id})"${rot ? ` transform="rotate(${fx(rot)} ${fx(cx)} ${fx(cy)})"` : ''}/>`);
}

export function buildMeshGradient({ width: W, height: H, style = 'random', palette = 'random', complexity = 'medium', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = MESH_STYLES.includes(style) ? style : rng.pick(MESH_STYLES);
  const cols = pal.colors.slice(1);
  const base = pal.colors[0];
  const M = Math.max(W, H);
  const k = complexity === 'low' ? 0.7 : complexity === 'high' ? 1.5 : 1;
  const defs = [];
  const body = [];
  let n = 0;
  const id = () => `m${n++}`;

  // Base: subtle two-stop linear gradient so empty areas never look flat.
  const ang = rng.range(0, 360);
  const baseB = mix(base, rng.pick(cols), pal.dark ? 0.22 : 0.18);
  defs.push(`<linearGradient id="base" gradientTransform="rotate(${fx(ang)} .5 .5)"><stop offset="0" stop-color="${base}"/><stop offset="1" stop-color="${baseB}"/></linearGradient>`);
  body.push(`<rect width="${W}" height="${H}" fill="url(#base)"/>`);

  if (st === 'mesh' || st === 'holographic') {
    const count = Math.round((st === 'holographic' ? 11 : 7) * k);
    const order = rng.shuffle(cols);
    for (let i = 0; i < count; i++) {
      const r = M * rng.range(st === 'holographic' ? 0.22 : 0.32, st === 'holographic' ? 0.45 : 0.62);
      blob(defs, body, id(), rng.range(-0.1, 1.1) * W, rng.range(-0.1, 1.1) * H, r, r * rng.range(0.7, 1.3), rng.range(0, 180), order[i % order.length], rng.range(0.75, 1), 0.45);
    }
  } else if (st === 'aurora') {
    // Elongated ellipses strung along one or two flowing bands.
    const bands = rng.int(1, 2);
    for (let b = 0; b < bands; b++) {
      const y0 = H * rng.range(0.25, 0.75);
      const amp = H * rng.range(0.12, 0.3);
      const ph = rng.range(0, Math.PI * 2);
      const steps = Math.round(7 * k);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = -0.1 * W + t * 1.2 * W;
        const y = y0 + amp * Math.sin(ph + t * Math.PI * 2 * rng.range(0.6, 1.1));
        const dy = amp * Math.cos(ph + t * Math.PI * 1.6);
        const rot = (Math.atan2(dy, W / steps) * 180) / Math.PI - 15 + rng.range(-10, 10);
        blob(defs, body, id(), x, y, M * rng.range(0.22, 0.34), H * rng.range(0.07, 0.15), rot, cols[(i + b * 2) % cols.length], rng.range(0.55, 0.8), 0.25);
      }
    }
    // Atmospheric glow behind the bands.
    blob(defs, body, id(), W * rng.range(0.3, 0.7), H * 1.05, M * 0.7, H * 0.5, 0, cols[0], 0.5, 0.5);
  } else if (st === 'corner glow') {
    const corners = rng.shuffle([[0, 0], [W, 0], [0, H], [W, H]]).slice(0, rng.int(2, 3));
    corners.forEach(([cx, cy], i) => blob(defs, body, id(), cx, cy, M * rng.range(0.55, 0.8), M * rng.range(0.45, 0.7), 0, cols[i % cols.length], 0.95, 0.4));
    blob(defs, body, id(), W * rng.range(0.35, 0.65), H * rng.range(0.35, 0.65), M * 0.25, M * 0.2, 0, cols[cols.length - 1], 0.35, 0.5);
  } else if (st === 'sunrise') {
    // Big horizon glow: concentric warm blobs rising from the bottom edge.
    const cx = W * rng.range(0.3, 0.7);
    const ring = cols.slice().reverse();
    ring.forEach((c, i) => blob(defs, body, id(), cx, H * 1.02, M * (0.95 - i * 0.17), H * (0.95 - i * 0.16), 0, c, 0.95, 0.5));
    blob(defs, body, id(), W * rng.range(0, 1), 0, M * 0.6, H * 0.4, 0, cols[0], 0.45, 0.5);
  } else {
    // 'blob': a few larger, crisper shapes — liquid look.
    const count = Math.round(5 * k);
    for (let i = 0; i < count; i++) {
      const r = M * rng.range(0.25, 0.45);
      blob(defs, body, id(), rng.range(0, 1) * W, rng.range(0, 1) * H, r, r * rng.range(0.6, 1.1), rng.range(0, 180), cols[i % cols.length], 1, 0.7);
    }
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs>${defs.join('')}</defs><g id="Background">${body[0]}</g><g id="Gradient_blobs">${body.slice(1).join('')}</g></svg>`;
  return { svg, info: `${st} · ${pal.label} · ${n} blobs`, palette: pal, style: st };
}
