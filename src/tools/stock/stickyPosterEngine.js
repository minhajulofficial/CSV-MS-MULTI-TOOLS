// Sticky notes and abstract poster backgrounds (Stock Builder v2).

import { makeRng, resolvePalette, mix, fx, smoothPath } from './stockPalettes.js';

// ---------------------------------------------------------------- sticky
export const STICKY_STYLES = ['single note', 'note grid', 'board', 'lined notes'];
const NOTE_COLS = ['#FFE66D', '#FF9EBB', '#8FD3FF', '#B8F28B', '#FFB870', '#D7B5FF'];

function note(rng, x, y, s, color, opts, n) {
  const { lined, attach } = opts;
  const curl = s * rng.range(0.12, 0.2);
  const out = [];
  // Soft shadow under the curled corner.
  out.push(`<ellipse cx="${fx(x + s * 0.72)}" cy="${fx(y + s * 0.97)}" rx="${fx(s * 0.32)}" ry="${fx(s * 0.04)}" fill="url(#shadow)"/>`);
  out.push(`<path d="M${fx(x)} ${fx(y)} H${fx(x + s)} V${fx(y + s - curl)} L${fx(x + s - curl)} ${fx(y + s)} H${fx(x)} Z" fill="${color}"/>`);
  out.push(`<path d="M${fx(x)} ${fx(y)} H${fx(x + s)} V${fx(y + s * 0.12)} H${fx(x)} Z" fill="${mix(color, '#000000', 0.06)}"/>`);
  out.push(`<path d="M${fx(x + s)} ${fx(y + s - curl)} L${fx(x + s - curl)} ${fx(y + s)} Q${fx(x + s - curl * 0.9)} ${fx(y + s - curl * 0.9)} ${fx(x + s - curl * 1.05)} ${fx(y + s - curl * 1.05)} Q${fx(x + s - curl * 0.5)} ${fx(y + s - curl * 1.1)} ${fx(x + s)} ${fx(y + s - curl)} Z" fill="url(#curl${n})"/>`);
  if (lined) {
    for (let ly = y + s * 0.28; ly < y + s * 0.85; ly += s * 0.11) out.push(`<line x1="${fx(x + s * 0.1)}" y1="${fx(ly)}" x2="${fx(x + s * 0.86)}" y2="${fx(ly)}" stroke="${mix(color, '#3A6EA5', 0.35)}" stroke-width="${fx(s * 0.006)}"/>`);
  }
  if (attach === 'pin') {
    const px = x + s / 2, py = y + s * 0.07;
    out.push(`<ellipse cx="${fx(px + s * 0.03)}" cy="${fx(py + s * 0.05)}" rx="${fx(s * 0.04)}" ry="${fx(s * 0.015)}" fill="#000000" fill-opacity=".25"/>`);
    out.push(`<circle cx="${fx(px)}" cy="${fx(py)}" r="${fx(s * 0.045)}" fill="#E53935"/><circle cx="${fx(px - s * 0.014)}" cy="${fx(py - s * 0.014)}" r="${fx(s * 0.014)}" fill="#FFFFFF" fill-opacity=".7"/>`);
  } else if (attach === 'tape') {
    const tw = s * 0.36, th = s * 0.1;
    out.push(`<rect x="${fx(x + s / 2 - tw / 2)}" y="${fx(y - th / 2)}" width="${fx(tw)}" height="${fx(th)}" fill="#F3EFE2" fill-opacity=".8" transform="rotate(${fx(rng.range(-6, 6))} ${fx(x + s / 2)} ${fx(y)})"/>`);
  }
  return out.join('');
}

export function buildSticky({ width: W, height: H, style = 'random', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const st = STICKY_STYLES.includes(style) ? style : rng.pick(STICKY_STYLES);
  const defs = [`<radialGradient id="shadow"><stop offset="0" stop-color="#000000" stop-opacity=".35"/><stop offset="1" stop-color="#000000" stop-opacity="0"/></radialGradient>`];
  const out = [];
  const cols = rng.shuffle(NOTE_COLS);
  let bg = '#EEF0F2';
  let n = 0;
  const add = (x, y, s, color, opts, rot) => {
    defs.push(`<linearGradient id="curl${n}" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${mix(color, '#FFFFFF', 0.4)}"/><stop offset="1" stop-color="${mix(color, '#000000', 0.18)}"/></linearGradient>`);
    out.push(`<g id="Note_${n + 1}" transform="rotate(${fx(rot)} ${fx(x + s / 2)} ${fx(y + s / 2)})">${note(rng, x, y, s, color, opts, n)}</g>`);
    n++;
  };
  if (st === 'single note') {
    const s = Math.min(W, H) * 0.62;
    add(W / 2 - s / 2, H / 2 - s / 2, s, cols[0], { attach: rng.pick(['pin', 'tape', 'none']), lined: rng.chance(0.3) }, rng.range(-4, 4));
  } else {
    const cc = 3, rr = st === 'note grid' ? 2 : 2;
    const cw = W / cc, ch = H / rr;
    const s = Math.min(cw, ch) * 0.7;
    if (st === 'board') bg = rng.pick(['#C79A63', '#2B2F36', '#3A4A3F']);
    for (let i = 0; i < cc * rr; i++) {
      const cx = (i % cc + 0.5) * cw, cy = (Math.floor(i / cc) + 0.5) * ch;
      const jx = st === 'board' ? rng.range(-0.1, 0.1) * cw : 0;
      add(cx - s / 2 + jx, cy - s / 2, s, cols[i % cols.length], { attach: st === 'board' ? 'pin' : rng.pick(['pin', 'tape', 'none']), lined: st === 'lined notes' }, st === 'note grid' ? rng.range(-3, 3) : rng.range(-8, 8));
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    out.join('') + '</svg>';
  return { svg, info: `${st} · ${n} note${n > 1 ? 's' : ''}`, style: st };
}

// ---------------------------------------------------------------- poster
export const POSTER_STYLES = ['retro curves', 'corporate wave', 'gradient flow', 'bauhaus blocks', 'swoosh'];

export function buildPoster({ width: W, height: H, style = 'random', palette = 'random', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = POSTER_STYLES.includes(style) ? style : rng.pick(POSTER_STYLES);
  const bg = pal.colors[0];
  const cols = pal.colors.slice(1);
  const defs = [];
  const out = [];
  const M = Math.min(W, H);

  if (st === 'retro curves') {
    // Thick parallel stripes following one S curve (70s poster).
    const n = cols.length + 1;
    const band = W * rng.range(0.05, 0.08);
    const base = [];
    for (let i = 0; i <= 10; i++) base.push([W * 0.35 + Math.sin((i / 10) * Math.PI * 1.6 + 0.4) * W * 0.18, -H * 0.05 + (i / 10) * H * 1.1]);
    for (let k = n - 1; k >= 0; k--) {
      const off = (k - n / 2) * band;
      const left = base.map(([x, y]) => [x + off, y]);
      const right = base.map(([x, y]) => [x + off + band * 1.02, y]).reverse();
      out.push(`<path d="${smoothPath(left)} L${smoothPath(right).slice(1)} Z" fill="${k === n - 1 ? mix(bg, cols[0], 0.3) : cols[k % cols.length]}"/>`);
    }
  } else if (st === 'corporate wave') {
    for (let k = 0; k < 4; k++) {
      const g = `cw${k}`;
      const c = cols[k % cols.length];
      defs.push(`<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, cols[(k + 1) % cols.length], 0.6)}"/></linearGradient>`);
      const y0 = H * (0.62 + k * 0.08);
      const d = `M0 ${fx(y0)} C${fx(W * 0.3)} ${fx(y0 - H * 0.25)} ${fx(W * 0.6)} ${fx(y0 + H * 0.2)} ${fx(W)} ${fx(y0 - H * (0.25 - k * 0.04))} V${H} H0 Z`;
      out.push(`<path d="${d}" fill="url(#${g})" fill-opacity="${fx(1 - k * 0.12)}"/>`);
    }
  } else if (st === 'gradient flow') {
    for (let k = 0; k < 6; k++) {
      const g = `gf${k}`;
      const c = cols[k % cols.length];
      defs.push(`<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${cols[(k + 2) % cols.length]}"/></linearGradient>`);
      const pts = [];
      const y0 = H * (k / 6) - H * 0.1;
      for (let i = 0; i <= 8; i++) pts.push([(i / 8) * W * 1.1 - W * 0.05, y0 + Math.sin(i * 0.8 + k) * H * 0.08 + (i / 8) * H * 0.3]);
      out.push(`<path d="${smoothPath(pts)} L${fx(W * 1.05)} ${fx(H * 1.2)} L${fx(-W * 0.05)} ${fx(H * 1.2)} Z" fill="url(#${g})"/>`);
    }
  } else if (st === 'bauhaus blocks') {
    const cc = 4, rr = Math.max(2, Math.round((H / W) * 4));
    const cw = W / cc, ch = H / rr;
    for (let i = 0; i < cc; i++) {
      for (let j = 0; j < rr; j++) {
        const x = i * cw, y = j * ch;
        const a = rng.pick(cols);
        let b = rng.pick(cols);
        if (a === b) b = bg;
        out.push(`<rect x="${fx(x)}" y="${fx(y)}" width="${fx(cw + 1)}" height="${fx(ch + 1)}" fill="${a}"/>`);
        const r = Math.min(cw, ch);
        const k = rng.int(0, 3);
        if (k === 0) out.push(`<circle cx="${fx(x + cw / 2)}" cy="${fx(y + ch / 2)}" r="${fx(r * 0.38)}" fill="${b}"/>`);
        else if (k === 1) out.push(`<path d="M${fx(x)} ${fx(y + ch)} A${fx(r)} ${fx(r)} 0 0 1 ${fx(x + r)} ${fx(y + ch - r)} V${fx(y + ch)} Z" fill="${b}"/>`);
        else if (k === 2) out.push(`<path d="M${fx(x)} ${fx(y + ch / 2)} A${fx(cw / 2)} ${fx(ch / 2)} 0 0 1 ${fx(x + cw)} ${fx(y + ch / 2)} Z" fill="${b}"/>`);
        else out.push(`<polygon points="${fx(x)},${fx(y)} ${fx(x + cw)},${fx(y)} ${fx(x)},${fx(y + ch)}" fill="${b}"/>`);
      }
    }
  } else {
    // swoosh: big curved ribbons from one edge with a soft gradient.
    for (let k = 0; k < 3; k++) {
      const g = `sw${k}`;
      const c = cols[k % cols.length];
      defs.push(`<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset="1" stop-color="${mix(c, '#FFFFFF', 0.4)}" stop-opacity=".6"/></linearGradient>`);
      const t = M * (0.05 + k * 0.03);
      const y = H * (0.15 + k * 0.08);
      out.push(`<path d="M${fx(-W * 0.05)} ${fx(y + H * 0.5)} Q${fx(W * 0.45)} ${fx(y - H * 0.15)} ${fx(W * 1.05)} ${fx(y)} L${fx(W * 1.05)} ${fx(y + t)} Q${fx(W * 0.45)} ${fx(y - H * 0.15 + t * 3)} ${fx(-W * 0.05)} ${fx(y + H * 0.5 + t)} Z" fill="url(#${g})"/>`);
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>` +
    `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g><g id="Poster">${out.join('')}</g></svg>`;
  return { svg, info: `${st} · ${pal.label}`, palette: pal, style: st };
}
