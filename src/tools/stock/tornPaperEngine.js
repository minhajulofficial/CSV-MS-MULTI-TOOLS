// Torn / ripped paper graphics (Stock Builder v2): ripped edges with the
// white paper core showing, torn strips, torn notes with tape, and a ripped
// hole. Shapes are vector; the crumpled-paper finish is raster-only
// (paperSvg feeds crumpleOver in the tool).

import { makeRng, resolvePalette, mix, luminance, fx } from './stockPalettes.js';

export const TORN_STYLES = ['ripped edge', 'torn strips', 'torn notes', 'ripped hole'];
const PAPERS = ['#F7F5F0', '#F2EFE8', '#FBFAF7', '#EDE8DD'];

// Jagged edge from (x0,y0) to (x1,y1): random walk + fine jitter.
function tornLine(rng, x0, y0, x1, y1, amp) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(12, Math.round(len / (amp * 0.9)));
  const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  const pts = [];
  let walk = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    walk = walk * 0.75 + rng.range(-1, 1) * amp * 0.6;
    const j = walk + rng.range(-0.5, 0.5) * amp;
    const e = i === 0 || i === n ? 0 : j;
    pts.push([x0 + (x1 - x0) * t + nx * e, y0 + (y1 - y0) * t + ny * e]);
  }
  return pts;
}
const pl = (pts) => pts.map((p) => `${fx(p[0])},${fx(p[1])}`).join(' ');
const off = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);

// Rectangle whose chosen sides are torn.
function tornRect(rng, x, y, w, h, sides, amp) {
  const T = (a, b, c, d, torn) => (torn ? tornLine(rng, a, b, c, d, amp) : [[a, b], [c, d]]);
  const top = T(x, y, x + w, y, sides.includes('t'));
  const right = T(x + w, y, x + w, y + h, sides.includes('r')).slice(1);
  const bottom = T(x + w, y + h, x, y + h, sides.includes('b')).slice(1);
  const left = T(x, y + h, x, y, sides.includes('l')).slice(1, -1);
  return top.concat(right, bottom, left);
}

export function buildTornPaper({ width: W, height: H, style = 'random', palette = 'random', layout = 'set', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = TORN_STYLES.includes(style) ? style : rng.pick(TORN_STYLES);
  const bg = pal.colors[0];
  const inks = pal.colors.slice(1);
  const M = Math.max(W, H);
  const shade = mix(bg, '#000000', luminance(bg) > 0.5 ? 0.22 : 0.55);
  const art = [];
  const paper = [];
  const sh = M * 0.006;
  const add = (pts, fill, isPaper = true, shadow = true) => {
    if (shadow) art.push(`<polygon points="${pl(off(pts, sh, sh * 1.4))}" fill="${shade}"/>`);
    const el = `<polygon points="${pl(pts)}" fill="${fill}"/>`;
    art.push(el);
    if (isPaper) paper.push(el);
  };

  if (st === 'ripped edge') {
    // Coloured sheet torn across, white core strip along the tear.
    const sheet = rng.pick(inks);
    const edges = rng.int(1, 2);
    for (let e = 0; e < edges; e++) {
      const top = e === 0;
      const yy = top ? H * rng.range(0.3, 0.55) : H * rng.range(0.7, 0.85);
      const tear = tornLine(rng, -10, yy, W + 10, yy + rng.range(-0.08, 0.08) * H, M * 0.012);
      const core = tear.map(([x, y], i) => [x, y + (top ? 1 : -1) * (M * 0.008 + Math.abs(Math.sin(i * 1.7)) * M * 0.006 + rng.range(0, M * 0.004))]);
      const side = top ? [[W + 10, -10], [-10, -10]] : [[W + 10, H + 10], [-10, H + 10]];
      add(core.concat(side), rng.pick(PAPERS));
      add(tear.concat(side), e === 0 ? sheet : mix(sheet, '#000000', 0.15), true, false);
    }
  } else if (st === 'ripped hole') {
    const sheet = rng.pick(PAPERS);
    art.push(`<rect width="${W}" height="${H}" fill="${rng.pick(inks)}"/>`);
    const cx = W / 2, cy = H / 2;
    const rx = W * rng.range(0.25, 0.33), ry = H * rng.range(0.22, 0.3);
    const ring = (k, jit) => {
      const n = 90;
      const pts = [];
      let walk = 0;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        walk = walk * 0.7 + rng.range(-1, 1) * jit;
        pts.push([cx + rx * k * Math.cos(a) * (1 + walk), cy + ry * k * Math.sin(a) * (1 + walk)]);
      }
      return pts;
    };
    const outer = [[0, 0], [W, 0], [W, H], [0, H], [0, 0]];
    const coreRing = ring(1.0, 0.03);
    const holeRing = ring(0.94, 0.035);
    const evenOdd = (r) => `<path fill-rule="evenodd" d="M${pl(outer).replace(/ /g, ' L')} Z M${pl(r).replace(/ /g, ' L')} Z"`;
    art.push(`${evenOdd(holeRing)} fill="#FFFFFF"/>`);
    art.push(`${evenOdd(coreRing)} fill="${sheet}"/>`);
    paper.push(`${evenOdd(holeRing)} fill="#FFFFFF"/>`, `${evenOdd(coreRing)} fill="${sheet}"/>`);
  } else {
    const n = layout === 'single' ? 1 : st === 'torn strips' ? rng.int(5, 7) : 6;
    if (st === 'torn strips') {
      const h = (H * 0.8) / n;
      for (let i = 0; i < n; i++) {
        const w = W * rng.range(0.45, 0.8);
        const x = (W - w) / 2 + rng.range(-0.08, 0.08) * W;
        const y = H * 0.1 + i * h + h * 0.18;
        const pts = tornRect(rng, x, y, w, h * 0.64, ['l', 'r', rng.chance(0.4) ? 't' : ''], M * 0.006);
        const rot = rng.range(-3, 3);
        const fill = rng.chance(0.3) ? rng.pick(inks) : rng.pick(PAPERS);
        art.push(`<g transform="rotate(${fx(rot)} ${fx(W / 2)} ${fx(y)})">`);
        paper.push(`<g transform="rotate(${fx(rot)} ${fx(W / 2)} ${fx(y)})">`);
        add(pts, fill);
        art.push('</g>');
        paper.push('</g>');
      }
    } else {
      const cols = n === 1 ? 1 : 3, rows = Math.ceil(n / cols);
      const cw = W / cols, ch = H / rows;
      for (let i = 0; i < n; i++) {
        const cx = (i % cols + 0.5) * cw, cy = (Math.floor(i / cols) + 0.5) * ch;
        const w = cw * rng.range(0.6, 0.78), h = ch * rng.range(0.58, 0.75);
        const sides = rng.shuffle(['t', 'r', 'b', 'l']).slice(0, rng.int(1, 4));
        const pts = tornRect(rng, cx - w / 2, cy - h / 2, w, h, sides, M * 0.006);
        const rot = rng.range(-6, 6);
        const fill = rng.chance(0.35) ? mix(rng.pick(inks), '#FFFFFF', 0.25) : rng.pick(PAPERS);
        const g = `<g transform="rotate(${fx(rot)} ${fx(cx)} ${fx(cy)})">`;
        art.push(g); paper.push(g);
        add(pts, fill);
        // Notebook lines on some white notes.
        if (fill.startsWith('#F') && rng.chance(0.4)) {
          for (let y = cy - h / 2 + h * 0.2; y < cy + h / 2 - h * 0.08; y += h * 0.11) {
            art.push(`<line x1="${fx(cx - w * 0.42)}" y1="${fx(y)}" x2="${fx(cx + w * 0.42)}" y2="${fx(y)}" stroke="#9EC5E8" stroke-width="${fx(M * 0.0012)}"/>`);
          }
        }
        art.push('</g>'); paper.push('</g>');
        if (rng.chance(0.6)) {
          const tw = w * 0.32, th = h * 0.12;
          const tx = cx + rng.range(-0.2, 0.2) * w, ty = cy - h / 2;
          const tape = tornRect(rng, tx - tw / 2, ty - th / 2, tw, th, ['l', 'r'], M * 0.003);
          art.push(`<polygon points="${pl(tape)}" fill="${mix(rng.pick(inks), '#FFFFFF', 0.55)}" fill-opacity=".85" transform="rotate(${fx(rng.range(-10, 10))} ${fx(tx)} ${fx(ty)})"/>`);
        }
      }
    }
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    `<g id="Paper">${art.join('')}</g></svg>`;
  const paperSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${paper.join('')}</svg>`;
  return { svg, paperSvg, crumple: 0.7, info: `${st} · ${pal.label}`, palette: pal, style: st };
}
