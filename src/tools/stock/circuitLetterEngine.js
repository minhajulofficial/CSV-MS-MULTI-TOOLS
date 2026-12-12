// Circuit-board backgrounds and ransom-note cut-out letters (Stock Builder v2).

import { makeRng, mix, luminance, fx } from './stockPalettes.js';

// ---------------------------------------------------------------- circuit
export const CIRCUIT_STYLES = ['dark glow', 'line art', 'gold pcb', 'neon traces', 'chip centre'];
const CIRCUIT_LOOKS = {
  'dark glow': { bg: '#04101F', line: '#1E90FF', node: '#7FD4FF', glow: true },
  'line art': { bg: '#F5F6F7', line: '#2B2F36', node: '#2B2F36', glow: false },
  'gold pcb': { bg: '#0F3D2E', line: '#D9B45A', node: '#F2D58A', glow: false },
  'neon traces': { bg: '#090414', line: '#B04DFF', node: '#3DF5FF', glow: true },
  'chip centre': { bg: '#03131A', line: '#18C8B0', node: '#9CFFF0', glow: true },
};

export function buildCircuit({ width: W, height: H, style = 'random', density = 'medium', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const st = CIRCUIT_STYLES.includes(style) ? style : rng.pick(CIRCUIT_STYLES);
  const L = CIRCUIT_LOOKS[st];
  const M = Math.min(W, H);
  const step = M / (density === 'high' ? 60 : density === 'low' ? 28 : 42);
  const cols = Math.floor(W / step), rows = Math.floor(H / step);
  const used = new Set();
  const key = (i, j) => `${i},${j}`;
  const traces = [];
  const nodes = [];
  const chip = st === 'chip centre' ? { i0: Math.floor(cols * 0.38), i1: Math.ceil(cols * 0.62), j0: Math.floor(rows * 0.36), j1: Math.ceil(rows * 0.64) } : null;
  if (chip) for (let i = chip.i0 - 1; i <= chip.i1 + 1; i++) for (let j = chip.j0 - 1; j <= chip.j1 + 1; j++) used.add(key(i, j));
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const count = Math.round((cols * rows) / 9);
  for (let t = 0; t < count; t++) {
    let i, j;
    if (chip && t < 40) {
      // Traces leaving the chip edges.
      const side = t % 4;
      i = side < 2 ? rng.int(chip.i0, chip.i1) : side === 2 ? chip.i0 - 2 : chip.i1 + 2;
      j = side === 0 ? chip.j0 - 2 : side === 1 ? chip.j1 + 2 : rng.int(chip.j0, chip.j1);
    } else { i = rng.int(0, cols); j = rng.int(0, rows); }
    if (used.has(key(i, j))) continue;
    let d = rng.int(0, 3);
    const pts = [[i, j]];
    used.add(key(i, j));
    const len = rng.int(4, 22);
    for (let s = 0; s < len; s++) {
      if (rng.chance(0.22)) {
        // 45° turn either way, then settle back to an axis.
        d = d < 4 ? (d + (rng.chance(0.5) ? 4 : 5)) % 8 : rng.int(0, 3);
      }
      const [dx, dy] = dirs[d];
      const ni = i + dx, nj = j + dy;
      if (ni < 0 || nj < 0 || ni > cols || nj > rows || used.has(key(ni, nj))) break;
      used.add(key(ni, nj));
      i = ni; j = nj;
      pts.push([i, j]);
    }
    if (pts.length < 3) continue;
    traces.push(pts);
    nodes.push(pts[pts.length - 1]);
    if (rng.chance(0.4)) nodes.push(pts[0]);
  }
  const P = ([i, j]) => `${fx(i * step + step / 2)} ${fx(j * step + step / 2)}`;
  const d = traces.map((pts) => 'M' + pts.map(P).join(' L')).join(' ');
  const sw = step * 0.16;
  const out = [];
  if (L.glow) out.push(`<path d="${d}" fill="none" stroke="${L.line}" stroke-opacity=".18" stroke-width="${fx(sw * 4)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  out.push(`<path d="${d}" fill="none" stroke="${L.line}" stroke-width="${fx(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  const nd = nodes.map(([i, j]) => `<circle cx="${fx(i * step + step / 2)}" cy="${fx(j * step + step / 2)}" r="${fx(step * 0.28)}"/>`).join('');
  if (L.glow) out.push(`<g fill="${L.node}" fill-opacity=".25">${nodes.map(([i, j]) => `<circle cx="${fx(i * step + step / 2)}" cy="${fx(j * step + step / 2)}" r="${fx(step * 0.7)}"/>`).join('')}</g>`);
  out.push(`<g fill="${L.bg}" stroke="${L.node}" stroke-width="${fx(sw)}">${nd}</g>`);
  if (chip) {
    const x = chip.i0 * step, y = chip.j0 * step, w = (chip.i1 - chip.i0 + 1) * step, h = (chip.j1 - chip.j0 + 1) * step;
    out.push(`<rect x="${fx(x)}" y="${fx(y)}" width="${fx(w)}" height="${fx(h)}" rx="${fx(step * 0.6)}" fill="${mix(L.bg, L.line, 0.15)}" stroke="${L.node}" stroke-width="${fx(sw * 1.4)}"/>`);
    out.push(`<rect x="${fx(x + w * 0.2)}" y="${fx(y + h * 0.2)}" width="${fx(w * 0.6)}" height="${fx(h * 0.6)}" rx="${fx(step * 0.4)}" fill="none" stroke="${L.line}" stroke-width="${fx(sw)}"/>`);
  }
  let bgEl = `<rect width="${W}" height="${H}" fill="${L.bg}"/>`;
  let defs = '';
  if (L.glow) {
    defs = `<radialGradient id="vig"><stop offset="0" stop-color="${mix(L.bg, L.line, 0.22)}"/><stop offset="1" stop-color="${L.bg}"/></radialGradient>`;
    bgEl += `<ellipse cx="${W / 2}" cy="${H / 2}" rx="${fx(W * 0.7)}" ry="${fx(H * 0.7)}" fill="url(#vig)"/>`;
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>` +
    (background === 'transparent' ? '' : `<g id="Background">${bgEl}</g>`) +
    `<g id="Circuit">${out.join('')}</g></svg>`;
  return { svg, info: `${st} · ${traces.length} traces`, style: st };
}

// ---------------------------------------------------------------- letters
export const LETTER_STYLES = ['alphabet A-Z', 'numbers & symbols', 'word', 'single letter'];
const FONTS = [
  ['Georgia, Times New Roman, serif', '700', 'normal'],
  ['Arial Black, Arial, sans-serif', '900', 'normal'],
  ['Courier New, monospace', '700', 'normal'],
  ['Times New Roman, serif', '400', 'italic'],
  ['Impact, Arial Black, sans-serif', '400', 'normal'],
  ['Verdana, sans-serif', '700', 'normal'],
  ['Trebuchet MS, sans-serif', '700', 'italic'],
];
const PAPERS = ['#F7F3E8', '#FFFFFF', '#1D1D1D', '#E63946', '#F4A261', '#2A9D8F', '#FFD166', '#9B5DE5', '#F15BB5', '#00BBF9', '#D6C7A1', '#8ECAE6'];
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildLetters({ width: W, height: H, style = 'random', look = 'colourful', text = '', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const st = LETTER_STYLES.includes(style) ? style : rng.pick(LETTER_STYLES);
  let chars;
  if (st === 'alphabet A-Z') chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  else if (st === 'numbers & symbols') chars = '0123456789!?&$#@%+'.split('');
  else if (st === 'word') chars = (String(text).trim() || rng.pick(['BREAKING NEWS', 'SALE', 'HELLO WORLD', 'BIG DEAL', 'TOP SECRET', 'LOVE YOU'])).toUpperCase().split('');
  else chars = [(String(text).trim()[0] || rng.pick('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''))).toUpperCase()];
  const papers = look === 'mono' ? ['#FFFFFF', '#1D1D1D', '#F2F2F2', '#3A3A3A'] : look === 'vintage' ? ['#E9DFC7', '#D6C7A1', '#C9B38A', '#F3ECDA', '#8C6E4B', '#2E2A24'] : PAPERS;
  const bg = look === 'mono' ? '#BDBDBD' : look === 'vintage' ? '#3B342C' : rng.pick(['#F1EEE8', '#1C1C1E', '#E7F0F5']);
  const n = chars.length;
  let cols = n === 1 ? 1 : Math.ceil(Math.sqrt(n * (W / H)));
  // Words: one word per row, centred.
  const slots = [];
  if (st === 'word') {
    const words = chars.join('').split(/\s+/).filter(Boolean);
    cols = Math.max(...words.map((w) => w.length));
    words.forEach((w, r) => w.split('').forEach((c, k) => slots.push([c, k + (cols - w.length) / 2, r])));
  } else chars.forEach((c, k) => slots.push([c, k % cols, Math.floor(k / cols)]));
  const rows = st === 'word' ? Math.max(...slots.map((x) => x[2])) + 1 : Math.ceil(n / cols);
  const cw = W / (cols + 0.6), ch = H / (rows + 0.6);
  const ox = (W - cw * cols) / 2, oy = (H - ch * rows) / 2;
  const S = Math.min(cw, ch);
  const out = [];
  slots.forEach(([c, i, j]) => {
    if (c === ' ') return;
    const cx = ox + (i + 0.5) * cw, cy = oy + (j + 0.5) * ch;
    const paper = rng.pick(papers);
    let ink = luminance(paper) > 0.55 ? rng.pick(['#111111', '#1D3557', '#9D0208', '#111111']) : rng.pick(['#FFFFFF', '#FFD166', '#111111']);
    if (Math.abs(luminance(ink) - luminance(paper)) < 0.35) ink = luminance(paper) > 0.5 ? '#111111' : '#FFFFFF';
    const [ff, fw, fs] = rng.pick(FONTS);
    const w = S * rng.range(0.7, 0.92), h = S * rng.range(0.78, 0.95);
    // Rough cut: 5–7 jittered corners.
    const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [x + rng.range(-0.08, 0.08) * w, y + rng.range(-0.08, 0.08) * h]);
    if (rng.chance(0.5)) {
      // Snip one corner: replace it with two points along its edges.
      const k2 = rng.int(0, 3);
      const c0 = pts[k2], a = pts[(k2 + 3) % 4], b = pts[(k2 + 1) % 4];
      const t = rng.range(0.12, 0.25);
      pts.splice(k2, 1, [c0[0] + (a[0] - c0[0]) * t, c0[1] + (a[1] - c0[1]) * t], [c0[0] + (b[0] - c0[0]) * t, c0[1] + (b[1] - c0[1]) * t]);
    }
    const rot = rng.range(-9, 9);
    const poly = pts.map(([x, y]) => `${fx(cx + x)},${fx(cy + y)}`).join(' ');
    const shadow = pts.map(([x, y]) => `${fx(cx + x + S * 0.02)},${fx(cy + y + S * 0.025)}`).join(' ');
    const fsz = h * rng.range(0.6, 0.78);
    out.push(`<g transform="rotate(${fx(rot)} ${fx(cx)} ${fx(cy)})"><polygon points="${shadow}" fill="#000000" fill-opacity=".22"/><polygon points="${poly}" fill="${paper}"/>` +
      `<text x="${fx(cx)}" y="${fx(cy + fsz * 0.35)}" font-family="${ff}" font-weight="${fw}" font-style="${fs}" font-size="${fx(fsz)}" fill="${ink}" text-anchor="middle">${esc(c)}</text></g>`);
  });
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    `<g id="Letters">${out.join('')}</g></svg>`;
  return { svg, info: `${st} · ${look} · ${chars.filter((c) => c !== ' ').length} pieces`, style: st };
}
