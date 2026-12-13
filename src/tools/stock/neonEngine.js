// Neon backgrounds (Stock Builder v2): retro synthwave, glowing neon
// shapes, speed streaks and neon frames. Glow is built from stacked
// strokes of falling opacity, so it stays vector.

import { makeRng, mix, fx, smoothPath } from './stockPalettes.js';

export const NEON_STYLES = ['synthwave', 'neon shape', 'speed lines', 'neon frame', 'neon waves'];
const NEON_SETS = [
  ['#FF2BD6', '#00E5FF', '#7A3CFF'],
  ['#FF3D7F', '#FFB13D', '#FF2BD6'],
  ['#00F5A0', '#00E5FF', '#2D6BFF'],
  ['#B026FF', '#FF2BD6', '#FF8A3D'],
  ['#3DFF6B', '#E8FF3D', '#00E5FF'],
];

// A glowing stroke: four layers from wide/faint to thin/bright.
function neon(d, color, w, extra = '') {
  return [
    [w * 8, 0.1], [w * 4, 0.24], [w * 2, 0.6],
  ].map(([sw, op]) => `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="${fx(sw)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`).join('') +
    `<path d="${d}" fill="none" stroke="${mix(color, '#FFFFFF', 0.65)}" stroke-width="${fx(w * 0.7)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
}

const polyD = (pts) => 'M' + pts.map(([x, y]) => `${fx(x)} ${fx(y)}`).join(' L') + ' Z';

export function buildNeon({ width: W, height: H, style = 'random', palette = 'random', seed }) {
  const rng = makeRng(seed);
  const st = NEON_STYLES.includes(style) ? style : rng.pick(NEON_STYLES);
  const cols = rng.pick(NEON_SETS);
  const [c1, c2, c3] = cols;
  const M = Math.min(W, H);
  const defs = [];
  const out = [];
  const bg = mix('#05030F', c3, 0.12);
  const lw = M * 0.006;

  if (st === 'synthwave') {
    const hz = H * 0.58;
    defs.push(`<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix('#05030F', c3, 0.25)}"/><stop offset="1" stop-color="${mix('#05030F', c1, 0.45)}"/></linearGradient>`);
    out.push(`<rect width="${W}" height="${fx(hz)}" fill="url(#sky)"/>`);
    // Sun with horizontal cut stripes.
    const R = M * 0.3, sx = W / 2, sy = hz - R * 0.25;
    defs.push(`<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE45C"/><stop offset=".55" stop-color="${c2 === '#00E5FF' ? '#FF8A3D' : c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`);
    defs.push(`<clipPath id="sunclip"><rect x="0" y="0" width="${W}" height="${fx(hz)}"/></clipPath>`);
    let stripes = '';
    for (let i = 0; i < 6; i++) {
      const y = sy + R * (0.05 + i * 0.15);
      stripes += `<rect x="${fx(sx - R)}" y="${fx(y)}" width="${fx(R * 2)}" height="${fx(R * 0.025 * (i + 1))}" fill="${mix('#05030F', c1, 0.45)}"/>`;
    }
    out.push(`<g clip-path="url(#sunclip)"><circle cx="${fx(sx)}" cy="${fx(sy)}" r="${fx(R * 1.25)}" fill="${c1}" fill-opacity=".12"/><circle cx="${fx(sx)}" cy="${fx(sy)}" r="${fx(R)}" fill="url(#sun)"/>${stripes}</g>`);
    // Mountains with neon edge.
    const pts = [[0, hz]];
    for (let i = 0; i <= 12; i++) {
      const x = (i / 12) * W;
      const far = Math.abs(x - sx) / W;
      pts.push([x, hz - H * (i % 2 ? rng.range(0.04, 0.1) : rng.range(0.12, 0.22)) * Math.min(1, far * 2.4)]);
    }
    pts.push([W, hz]);
    out.push(`<path d="${polyD(pts)}" fill="#07051A"/>`);
    out.push(neon('M' + pts.slice(1, -1).map(([x, y]) => `${fx(x)} ${fx(y)}`).join(' L'), c2, lw * 0.6));
    // Floor + perspective grid.
    out.push(`<rect y="${fx(hz)}" width="${W}" height="${fx(H - hz)}" fill="#05030F"/>`);
    let grid = '';
    for (let i = -14; i <= 14; i++) grid += `M${fx(sx + i * W * 0.02)} ${fx(hz)} L${fx(sx + i * W * 0.16)} ${fx(H)} `;
    for (let j = 1; j <= 9; j++) {
      const y = hz + (H - hz) * Math.pow(j / 9, 1.8);
      grid += `M0 ${fx(y)} L${W} ${fx(y)} `;
    }
    out.push(neon(grid.trim(), c1, lw * 0.45));
    out.push(neon(`M0 ${fx(hz)} L${W} ${fx(hz)}`, c2, lw));
  } else if (st === 'neon shape') {
    // Seed varies: shape (8 kinds incl. star, hexagon, heart, arch,
    // nested), size, position, rotation and an echo / nested outline.
    const cx = W / 2 + rng.range(-0.15, 0.15) * W, cy = H / 2 + rng.range(-0.1, 0.1) * H, R = M * rng.range(0.22, 0.36);
    const kind = rng.int(0, 7);
    const spin = rng.chance(0.4) ? rng.range(-25, 25) : 0;
    const ngon = (n, r, off = -Math.PI / 2) => polyD(Array.from({ length: n }, (_, i) => { const a = off + (i * Math.PI * 2) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }));
    let d;
    if (kind === 0) d = polyD([[cx, cy - R], [cx + R * 0.95, cy + R * 0.7], [cx - R * 0.95, cy + R * 0.7]]);
    else if (kind === 1) d = `M${fx(cx - R)} ${fx(cy)} A${fx(R)} ${fx(R)} 0 1 0 ${fx(cx + R)} ${fx(cy)} A${fx(R)} ${fx(R)} 0 1 0 ${fx(cx - R)} ${fx(cy)} Z`;
    else if (kind === 2) d = `M${fx(cx - R * 1.3)} ${fx(cy - R * 0.8)} H${fx(cx + R * 1.3)} V${fx(cy + R * 0.8)} H${fx(cx - R * 1.3)} Z`;
    else if (kind === 3) d = polyD([[cx, cy - R], [cx + R, cy], [cx, cy + R], [cx - R, cy]]);
    else if (kind === 4) d = ngon(6, R);
    else if (kind === 5) { const n = rng.int(5, 8); d = polyD(Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / n; const rr = i % 2 ? R * 0.45 : R; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; })); }
    else if (kind === 6) d = `M${fx(cx)} ${fx(cy + R * 0.8)} C${fx(cx - R * 1.5)} ${fx(cy - R * 0.1)} ${fx(cx - R * 0.7)} ${fx(cy - R * 1.1)} ${fx(cx)} ${fx(cy - R * 0.35)} C${fx(cx + R * 0.7)} ${fx(cy - R * 1.1)} ${fx(cx + R * 1.5)} ${fx(cy - R * 0.1)} ${fx(cx)} ${fx(cy + R * 0.8)} Z`;
    else d = `M${fx(cx - R * 0.8)} ${fx(cy + R)} V${fx(cy - R * 0.2)} A${fx(R * 0.8)} ${fx(R * 0.8)} 0 0 1 ${fx(cx + R * 0.8)} ${fx(cy - R * 0.2)} V${fx(cy + R)}`;
    const ex = spin ? ` transform="rotate(${fx(spin)} ${fx(cx)} ${fx(cy)})"` : '';
    // Floor reflection haze.
    defs.push(`<radialGradient id="haze"><stop offset="0" stop-color="${c1}" stop-opacity=".35"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient>`);
    out.push(`<ellipse cx="${fx(cx)}" cy="${fx(cy)}" rx="${fx(R * 2.2)}" ry="${fx(R * 1.6)}" fill="url(#haze)"/>`);
    out.push(neon(d, c1, lw * rng.range(1, 1.8), ex));
    const echo = rng.int(0, 2);
    if (echo === 0) out.push(`<g transform="translate(${fx(R * 0.08)} ${fx(R * 0.08)})">${neon(d, c2, lw * 0.6, ex)}</g>`);
    else if (echo === 1) out.push(`<g transform="translate(${fx(cx * 0.3)} ${fx(cy * 0.3)}) scale(.7)">${neon(d, c2, lw * 0.8, ex)}</g>`);
  } else if (st === 'speed lines') {
    const ang = rng.range(-35, -15);
    const n = 26;
    for (let i = 0; i < n; i++) {
      const y = rng.range(-0.2, 1.2) * H;
      const x = rng.range(-0.2, 1) * W;
      const len = W * rng.range(0.15, 0.55);
      out.push(`<g transform="rotate(${fx(ang)} ${fx(W / 2)} ${fx(H / 2)})">${neon(`M${fx(x)} ${fx(y)} L${fx(x + len)} ${fx(y)}`, rng.pick(cols), lw * rng.range(0.4, 1.2))}</g>`);
    }
  } else if (st === 'neon frame') {
    const m = M * 0.1;
    const r = M * 0.05;
    const d = `M${fx(m + r)} ${fx(m)} H${fx(W - m - r)} Q${fx(W - m)} ${fx(m)} ${fx(W - m)} ${fx(m + r)} V${fx(H - m - r)} Q${fx(W - m)} ${fx(H - m)} ${fx(W - m - r)} ${fx(H - m)} H${fx(m + r)} Q${fx(m)} ${fx(H - m)} ${fx(m)} ${fx(H - m - r)} V${fx(m + r)} Q${fx(m)} ${fx(m)} ${fx(m + r)} ${fx(m)} Z`;
    out.push(neon(d, c1, lw * 1.2));
    const m2 = m + M * 0.035;
    out.push(neon(`M${fx(m2)} ${fx(m2 + M * 0.12)} V${fx(m2)} H${fx(m2 + M * 0.12)} M${fx(W - m2)} ${fx(H - m2 - M * 0.12)} V${fx(H - m2)} H${fx(W - m2 - M * 0.12)}`, c2, lw * 0.8));
    for (let i = 0; i < 5; i++) {
      const x = rng.range(0.05, 0.95) * W, y = rng.chance(0.5) ? rng.range(0.02, 0.08) * H : rng.range(0.92, 0.98) * H;
      out.push(neon(`M${fx(x)} ${fx(y)} l${fx(M * 0.02)} 0`, rng.pick(cols), lw));
    }
  } else {
    for (let k = 0; k < 4; k++) {
      const y0 = H * (0.3 + k * 0.14);
      const amp = H * rng.range(0.05, 0.12);
      const ph = rng.range(0, 6);
      const pts = [];
      for (let i = 0; i <= 16; i++) pts.push([(i / 16) * W * 1.1 - W * 0.05, y0 + amp * Math.sin(ph + (i / 16) * Math.PI * 2.2)]);
      out.push(neon(smoothPath(pts), cols[k % 3], lw * (1.2 - k * 0.2)));
    }
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>` +
    `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g><g id="Neon">${out.join('')}</g></svg>`;
  return { svg, info: `${st}`, style: st };
}
