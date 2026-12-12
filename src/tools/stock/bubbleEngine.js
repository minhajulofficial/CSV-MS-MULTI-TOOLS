// Speech / thought bubbles (Stock Builder v2): comic, thought cloud, shout
// burst, chat box and paper-cut styles, single or as a 6/9 sheet.
// Vector paths with live text.

import { makeRng, resolvePalette, mix, luminance, fx, smoothPath } from './stockPalettes.js';

export const BUBBLE_SHAPES = ['speech', 'thought', 'shout', 'chat', 'paper cut', 'round'];
const WORDS = ['WOW!', 'HELLO!', 'OMG!', 'YES!', 'HI!', 'BOOM!', 'NEW!', 'LOL', 'COOL!', 'SALE!', 'OOPS!', 'THANKS!', 'HEY!', 'YAY!', 'ZZZ', 'OK!'];
const FONT = "font-family=\"Arial Black, Arial, Helvetica, sans-serif\" font-weight=\"900\"";
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function ellipsePts(cx, cy, rx, ry, n, wob, rng) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (rng ? rng.range(-wob, wob) : 0);
    pts.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]);
  }
  return pts;
}

// Speech outline: ellipse with a tail merged into the path.
function speechPath(cx, cy, rx, ry, side, rng) {
  const n = 40;
  const tailA = side > 0 ? Math.PI * 0.62 : Math.PI * 0.38;
  const width = 0.5;
  const tip = [cx + side * -rx * 0.72, cy + ry * 1.5];
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = tailA + width / 2 + (i / n) * (Math.PI * 2 - width);
    const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    d += i === 0 ? `M${fx(x)} ${fx(y)}` : ` L${fx(x)} ${fx(y)}`;
  }
  const qx = cx + rx * 0.75 * Math.cos(tailA), qy = cy + ry * 1.05;
  d += ` Q${fx(qx)} ${fx(qy)} ${fx(tip[0])} ${fx(tip[1])} Q${fx(qx - side * rx * 0.12)} ${fx(qy)} ${fx(cx + rx * Math.cos(tailA + width / 2))} ${fx(cy + ry * Math.sin(tailA + width / 2))} Z`;
  return d;
}

function bubble(rng, shape, cx, cy, S, word, c) {
  const parts = [];
  const rx = S * 0.46, ry = S * 0.32;
  const side = rng.chance(0.5) ? 1 : -1;
  const stroke = c.line;
  const sw = S * 0.018;
  let tw = rx * 1.4, th = ry * 1.0;

  if (shape === 'speech' || shape === 'round') {
    const d = shape === 'round'
      ? speechPath(cx, cy, S * 0.4, S * 0.38, side, rng)
      : speechPath(cx, cy - S * 0.06, rx, ry, side, rng);
    parts.push(`<path d="${d}" data-s="1" transform="translate(${fx(S * 0.03)} ${fx(S * 0.03)})" fill="${c.shade}"/>`);
    parts.push(`<path d="${d}" fill="${c.fill}" stroke="${stroke}" stroke-width="${fx(sw)}" stroke-linejoin="round"/>`);
    if (shape === 'round') { tw = S * 0.56; th = S * 0.5; } else cy -= S * 0.06;
  } else if (shape === 'thought') {
    const pts = [];
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push([cx + rx * 0.82 * Math.cos(a), cy - S * 0.05 + ry * 0.82 * Math.sin(a), S * rng.range(0.11, 0.15)]);
    }
    const cloud = pts.map(([x, y, r]) => `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r)}"/>`).join('');
    const core = `<ellipse cx="${fx(cx)}" cy="${fx(cy - S * 0.05)}" rx="${fx(rx * 0.86)}" ry="${fx(ry * 0.86)}"/>`;
    const dots = [[0.5, 1.45, 0.07], [0.72, 1.85, 0.045], [0.88, 2.15, 0.03]].map(([kx, ky, r]) => `<circle cx="${fx(cx - side * rx * kx)}" cy="${fx(cy - S * 0.05 + ry * ky * 0.75)}" r="${fx(S * r)}"/>`).join('');
    parts.push(`<g data-s="1" fill="${stroke}" transform="translate(${fx(sw)} ${fx(sw)})">${cloud.replace(/r="([\d.]+)"/g, (m, r) => `r="${fx(+r + sw)}"`)}${core}${dots.replace(/r="([\d.]+)"/g, (m, r) => `r="${fx(+r + sw)}"`)}</g>`);
    parts.push(`<g fill="${c.fill}">${cloud}${core}${dots}</g>`);
    cy -= S * 0.05;
  } else if (shape === 'shout') {
    const n = 14;
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const k = i % 2 ? rng.range(0.72, 0.8) : rng.range(0.98, 1.12);
      pts.push(`${fx(cx + rx * 1.05 * k * Math.cos(a))},${fx(cy + ry * 1.2 * k * Math.sin(a))}`);
    }
    parts.push(`<polygon points="${pts.join(' ')}" data-s="1" transform="translate(${fx(S * 0.03)} ${fx(S * 0.03)})" fill="${c.shade}"/>`);
    parts.push(`<polygon points="${pts.join(' ')}" fill="${c.fill}" stroke="${stroke}" stroke-width="${fx(sw)}" stroke-linejoin="round"/>`);
    tw = rx * 1.2; th = ry * 0.9;
  } else if (shape === 'chat') {
    const w = S * 0.9, h = S * 0.55, r = h * 0.22;
    const x0 = cx - w / 2, y0 = cy - h / 2 - S * 0.05;
    const tx = side > 0 ? x0 + w * 0.2 : x0 + w * 0.8;
    const d = `M${fx(x0 + r)} ${fx(y0)} H${fx(x0 + w - r)} Q${fx(x0 + w)} ${fx(y0)} ${fx(x0 + w)} ${fx(y0 + r)} V${fx(y0 + h - r)} Q${fx(x0 + w)} ${fx(y0 + h)} ${fx(x0 + w - r)} ${fx(y0 + h)} H${fx(tx + S * 0.07)} L${fx(tx - side * S * 0.05)} ${fx(y0 + h + S * 0.14)} L${fx(tx - S * 0.03)} ${fx(y0 + h)} H${fx(x0 + r)} Q${fx(x0)} ${fx(y0 + h)} ${fx(x0)} ${fx(y0 + h - r)} V${fx(y0 + r)} Q${fx(x0)} ${fx(y0)} ${fx(x0 + r)} ${fx(y0)} Z`;
    parts.push(`<path d="${d}" fill="${c.fill}" stroke="${stroke}" stroke-width="${fx(sw)}" stroke-linejoin="round"/>`);
    cy -= S * 0.05; tw = w * 0.8; th = h * 0.6;
  } else {
    // paper cut: 3 stacked wobbly layers, each offset — tactile analog look.
    const layers = [c.shade, c.mid, c.fill];
    const base = ellipsePts(cx, cy - S * 0.05, rx, ry, 16, 0.06, rng);
    const tip = [cx - side * rx * 0.75, cy + ry * 1.35];
    const tailAt = side > 0 ? 5 : 3;
    layers.forEach((col, i) => {
      const off = (2 - i) * S * 0.025;
      const pts = base.map(([x, y]) => [x + off, y + off]);
      const withTail = pts.slice(0, tailAt + 1).concat([[tip[0] + off, tip[1] + off]], pts.slice(tailAt + 1));
      parts.push(`<path${i < 2 ? ' data-s="1"' : ''} d="${smoothPath(withTail, true)}" fill="${col}"/>`);
    });
    cy -= S * 0.05;
  }
  const t = String(word || '').toUpperCase();
  const fs = Math.min(th * 0.75, tw / (Math.max(t.length, 2) * 0.7));
  parts.push(`<text x="${fx(cx)}" y="${fx(cy + fs * 0.35)}" ${FONT} font-size="${fx(fs)}" fill="${c.text}" text-anchor="middle">${esc(t)}</text>`);
  return parts.join('');
}

export function buildBubbles({ width: W, height: H, style = 'random', palette = 'random', layout = 'single', text = '', background = 'palette', look = 'crumpled paper', seed }) {
  const paperLook = look === 'crumpled paper';
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const bg = pal.colors[0];
  const n = layout === 'set of 9' ? 9 : layout === 'set of 6' ? 6 : 1;
  const cols = n === 1 ? 1 : 3;
  const rows = Math.ceil(n / cols);
  const cw = W / cols, ch = H / rows;
  const S = Math.min(cw, ch * 1.25) * (n === 1 ? 0.8 : 0.78);
  const words = rng.shuffle(WORDS);
  const shapes = rng.shuffle(BUBBLE_SHAPES);
  const dark = luminance(bg) < 0.4;
  const items = [];
  const paperItems = [];
  for (let i = 0; i < n; i++) {
    const cx = (i % cols + 0.5) * cw, cy = (Math.floor(i / cols) + 0.45) * ch;
    const shape = BUBBLE_SHAPES.includes(style) ? style : shapes[i % shapes.length];
    const accent = pal.colors[1 + (i % (pal.colors.length - 1))];
    const fill = shape === 'paper cut' || rng.chance(0.5) ? accent : '#FFFFFF';
    const line = dark ? '#0B0B0F' : mix(pal.colors[pal.colors.length - 1], '#000000', 0.7);
    const txt = luminance(fill) > 0.55 ? line : '#FFFFFF';
    let c = { fill, line, text: txt, shade: mix(accent, '#000000', 0.35), mid: mix(accent, '#FFFFFF', 0.35) };
    let word = n === 1 && String(text).trim() ? text : words[i % words.length];
    if (paperLook) {
      // White/grey paper bubbles, blank unless the user typed text — the
      // best-selling "crumpled paper speech bubble" look.
      const paper = rng.pick(['#F6F4F0', '#EFEDE8', '#F9F8F5', '#E9E6E0']);
      const sh = mix(bg, '#000000', 0.4);
      c = { fill: paper, line: sh, text: '#2A2A2A', shade: sh, mid: mix(paper, '#000000', 0.08) };
      word = String(text).trim() ? text : '';
    }
    let markup = bubble(rng, shape, cx, cy, S, word, c);
    if (paperLook) markup = markup.replace(/ stroke="[^"]*"/g, '').replace(/ stroke-width="[^"]*"/g, '');
    items.push(`<g id="Bubble_${i + 1}">${markup}</g>`);
    if (paperLook) {
      paperItems.push(markup
        .replace(/<text[^>]*>[^<]*<\/text>/g, '')
        .replace(/<g data-s="1"[^>]*>.*?<\/g>/g, '')
        .replace(/<[a-z]+ [^>]*data-s="1"[^>]*\/>/g, '')
        .replace(/<path data-s="1"[^>]*\/>/g, ''));
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    items.join('') + '</svg>';
  const paperSvg = paperLook
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${paperItems.join('')}</svg>`
    : null;
  return { svg, paperSvg, info: `${n === 1 ? 'single bubble' : `${n} bubbles`} · ${look} · ${pal.label}`, palette: pal, style };
}
