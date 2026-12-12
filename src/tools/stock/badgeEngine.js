// Sale badges, seals, ribbons and labels (Stock Builder v2).
// "Set of badges" sheets are a steady microstock seller, so besides one big
// badge the engine lays out 6 or 9 different badges on one sheet. All
// shapes are vector paths; text is live <text> (editable in Illustrator).

import { makeRng, resolvePalette, mix, luminance, fx } from './stockPalettes.js';

export const BADGE_SHAPES = ['burst', 'seal', 'ring', 'ribbon', 'tag', 'shield', 'rosette', 'pill'];
export const BADGE_WORDS = ['SALE', 'NEW', '50% OFF', 'BEST SELLER', 'HOT DEAL', 'FREE SHIPPING', 'LIMITED', 'PREMIUM', 'TOP QUALITY', 'SPECIAL OFFER', 'EXCLUSIVE', 'BIG SALE', '100% ORGANIC', 'GUARANTEE', 'BEST PRICE', 'NEW ARRIVAL'];
const SUBS = ['ONLY TODAY', 'LIMITED TIME', 'SHOP NOW', 'BEST CHOICE', 'SINCE 2026', 'PREMIUM QUALITY', 'DON’T MISS', 'THIS WEEK'];
const FONT = "font-family=\"Arial Black, Arial, Helvetica, sans-serif\" font-weight=\"900\"";

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function polyStar(cx, cy, R, r, n, rot = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < n * 2; i++) {
    const rr = i % 2 ? r : R;
    const a = rot + (i * Math.PI) / n;
    p.push(`${fx(cx + rr * Math.cos(a))},${fx(cy + rr * Math.sin(a))}`);
  }
  return p.join(' ');
}

function scallop(cx, cy, R, bumps) {
  // Circle edge made of small outward arcs.
  let d = '';
  for (let i = 0; i <= bumps; i++) {
    const a = (i / bumps) * Math.PI * 2;
    const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
    if (i === 0) d += `M${fx(x)} ${fx(y)}`;
    else d += ` A${fx((Math.PI * R) / bumps * 0.62)} ${fx((Math.PI * R) / bumps * 0.62)} 0 0 1 ${fx(x)} ${fx(y)}`;
  }
  return d + ' Z';
}

function splitLines(text) {
  const t = String(text || '').trim().toUpperCase();
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 2 || t.length <= 8) return [t];
  let best = [t], score = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const s = Math.abs(a.length - b.length);
    if (s < score) { score = s; best = [a, b]; }
  }
  return best;
}

function textBlock(lines, cx, cy, maxW, maxH, color, sub, subColor) {
  const longest = Math.max(...lines.map((l) => l.length), 1);
  let fs = Math.min(maxH / (lines.length * 1.05 + (sub ? 0.5 : 0)), maxW / (longest * 0.68));
  const lh = fs * 1.02;
  const subFs = fs * 0.32;
  const total = lines.length * lh + (sub ? subFs * 1.6 : 0);
  let y = cy - total / 2 + fs * 0.82;
  const out = lines.map((l) => {
    const s = `<text x="${fx(cx)}" y="${fx(y)}" ${FONT} font-size="${fx(fs)}" fill="${color}" text-anchor="middle">${esc(l)}</text>`;
    y += lh;
    return s;
  });
  if (sub) {
    const sfs = Math.min(subFs, maxW / (sub.length * 0.62));
    out.push(`<text x="${fx(cx)}" y="${fx(y + sfs * 0.35)}" font-family="Arial, Helvetica, sans-serif" font-weight="700" letter-spacing="${fx(sfs * 0.12)}" font-size="${fx(sfs)}" fill="${subColor}" text-anchor="middle">${esc(sub)}</text>`);
  }
  return out.join('');
}

function badge(rng, shape, cx, cy, S, word, colors, shadow) {
  const { fill, ink, accent, shade } = colors;
  const lines = splitLines(word);
  const sub = !['pill', 'ribbon'].includes(shape) && rng.chance(0.6) ? rng.pick(SUBS) : '';
  const parts = [];
  const sh = shadow ? S * 0.035 : 0;
  const both = (markup) => {
    if (shadow) parts.push(markup.replace(/fill="[^"]*"/g, `fill="${shade}"`).replace(/stroke="[^"]*"/g, `stroke="${shade}"`).replace('<', `<g transform="translate(${fx(sh)} ${fx(sh)})"><`) + '</g>');
    parts.push(markup);
  };
  let tw = S * 0.62, th = S * 0.4;

  if (shape === 'burst') {
    const n = rng.pick([16, 20, 24]);
    both(`<polygon points="${polyStar(cx, cy, S * 0.5, S * 0.43, n)}" fill="${fill}"/>`);
    parts.push(`<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(S * 0.36)}" fill="none" stroke="${ink}" stroke-width="${fx(S * 0.012)}" stroke-dasharray="${fx(S * 0.03)} ${fx(S * 0.02)}"/>`);
    tw = S * 0.6; th = S * 0.42;
  } else if (shape === 'seal' || shape === 'rosette') {
    if (shape === 'rosette') {
      [-1, 1].forEach((d) => {
        const x = cx + d * S * 0.14;
        both(`<polygon points="${fx(x - S * 0.1)},${fx(cy + S * 0.2)} ${fx(x + S * 0.1)},${fx(cy + S * 0.2)} ${fx(x + S * 0.1 + d * S * 0.06)},${fx(cy + S * 0.62)} ${fx(x + d * S * 0.03)},${fx(cy + S * 0.53)} ${fx(x - S * 0.1 + d * S * 0.06)},${fx(cy + S * 0.62)}" fill="${accent}"/>`);
      });
      cy -= S * 0.1;
      S *= 0.8;
    }
    both(`<path d="${scallop(cx, cy, S * 0.48, 28)}" fill="${fill}"/>`);
    parts.push(`<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(S * 0.39)}" fill="none" stroke="${ink}" stroke-width="${fx(S * 0.018)}"/>`);
    parts.push(`<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(S * 0.355)}" fill="none" stroke="${ink}" stroke-width="${fx(S * 0.007)}"/>`);
    tw = S * 0.58; th = S * 0.4;
  } else if (shape === 'ring') {
    both(`<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(S * 0.48)}" fill="${fill}"/>`);
    parts.push(`<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(S * 0.42)}" fill="none" stroke="${ink}" stroke-width="${fx(S * 0.02)}"/>`);
    [-1, 1].forEach((d) => parts.push(`<polygon points="${polyStar(cx + d * S * 0.34, cy, S * 0.04, S * 0.017, 5)}" fill="${ink}"/>`));
    parts.push(`<path d="M${fx(cx - S * 0.2)} ${fx(cy - S * 0.27)} H${fx(cx + S * 0.2)} M${fx(cx - S * 0.2)} ${fx(cy + S * 0.27)} H${fx(cx + S * 0.2)}" stroke="${ink}" stroke-width="${fx(S * 0.012)}"/>`);
    tw = S * 0.52; th = S * 0.4;
  } else if (shape === 'ribbon') {
    const w = S * 0.96, h = S * 0.34, t = h * 0.6;
    [-1, 1].forEach((d) => {
      const x0 = cx + d * (w / 2 - h * 0.15);
      both(`<polygon points="${fx(x0)},${fx(cy - h * 0.2)} ${fx(x0 + d * t)},${fx(cy - h * 0.2)} ${fx(x0 + d * t * 0.6)},${fx(cy + h * 0.3)} ${fx(x0 + d * t)},${fx(cy + h * 0.8)} ${fx(x0)},${fx(cy + h * 0.8)}" fill="${accent}"/>`);
      parts.push(`<polygon points="${fx(x0)},${fx(cy + h * 0.5)} ${fx(x0 - d * h * 0.15)},${fx(cy + h * 0.5)} ${fx(x0)},${fx(cy + h * 0.8)}" fill="${shade}"/>`);
    });
    both(`<rect x="${fx(cx - w / 2 + h * 0.15)}" y="${fx(cy - h / 2)}" width="${fx(w - h * 0.3)}" height="${fx(h)}" fill="${fill}"/>`);
    parts.push(`<rect x="${fx(cx - w / 2 + h * 0.25)}" y="${fx(cy - h / 2 + h * 0.1)}" width="${fx(w - h * 0.5)}" height="${fx(h * 0.8)}" fill="none" stroke="${ink}" stroke-width="${fx(S * 0.008)}" stroke-dasharray="${fx(S * 0.02)} ${fx(S * 0.012)}"/>`);
    tw = w * 0.72; th = h * 0.72;
  } else if (shape === 'tag') {
    const w = S * 0.9, h = S * 0.5, r = h * 0.18;
    both(`<path d="M${fx(cx - w / 2 + h * 0.4)} ${fx(cy - h / 2)} H${fx(cx + w / 2 - r)} Q${fx(cx + w / 2)} ${fx(cy - h / 2)} ${fx(cx + w / 2)} ${fx(cy - h / 2 + r)} V${fx(cy + h / 2 - r)} Q${fx(cx + w / 2)} ${fx(cy + h / 2)} ${fx(cx + w / 2 - r)} ${fx(cy + h / 2)} H${fx(cx - w / 2 + h * 0.4)} L${fx(cx - w / 2)} ${fx(cy)} Z" fill="${fill}"/>`);
    parts.push(`<circle cx="${fx(cx - w / 2 + h * 0.36)}" cy="${fx(cy)}" r="${fx(h * 0.09)}" fill="${ink}"/>`);
    tw = w * 0.62; th = h * 0.7;
    cx += w * 0.1;
  } else if (shape === 'shield') {
    const w = S * 0.74, h = S * 0.9;
    both(`<path d="M${fx(cx)} ${fx(cy - h / 2)} L${fx(cx + w / 2)} ${fx(cy - h / 2 + h * 0.12)} V${fx(cy + h * 0.05)} Q${fx(cx + w / 2)} ${fx(cy + h * 0.35)} ${fx(cx)} ${fx(cy + h / 2)} Q${fx(cx - w / 2)} ${fx(cy + h * 0.35)} ${fx(cx - w / 2)} ${fx(cy + h * 0.05)} V${fx(cy - h / 2 + h * 0.12)} Z" fill="${fill}"/>`);
    parts.push(`<path d="M${fx(cx)} ${fx(cy - h * 0.42)} L${fx(cx + w * 0.42)} ${fx(cy - h * 0.32)} V${fx(cy + h * 0.04)} Q${fx(cx + w * 0.42)} ${fx(cy + h * 0.3)} ${fx(cx)} ${fx(cy + h * 0.42)} Q${fx(cx - w * 0.42)} ${fx(cy + h * 0.3)} ${fx(cx - w * 0.42)} ${fx(cy + h * 0.04)} V${fx(cy - h * 0.32)} Z" fill="none" stroke="${ink}" stroke-width="${fx(S * 0.012)}"/>`);
    tw = w * 0.7; th = h * 0.42;
  } else {
    const w = S * 0.96, h = S * 0.38;
    both(`<rect x="${fx(cx - w / 2)}" y="${fx(cy - h / 2)}" width="${fx(w)}" height="${fx(h)}" rx="${fx(h / 2)}" fill="${fill}"/>`);
    parts.push(`<rect x="${fx(cx - w / 2 + h * 0.1)}" y="${fx(cy - h / 2 + h * 0.1)}" width="${fx(w - h * 0.2)}" height="${fx(h * 0.8)}" rx="${fx(h * 0.4)}" fill="none" stroke="${ink}" stroke-width="${fx(S * 0.01)}"/>`);
    tw = w * 0.78; th = h * 0.7;
  }
  parts.push(textBlock(lines, cx, cy, tw, th, ink, sub, ink));
  return parts.join('');
}

export function buildBadges({ width: W, height: H, style = 'random', palette = 'random', layout = 'single', text = '', shadow = 'on', background = 'palette', look = 'colour', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  let bg = pal.colors[0];
  const inks = pal.colors.slice(1).filter((c) => Math.abs(luminance(c) - luminance(bg)) > 0.12);
  let fills = inks.length ? inks : pal.colors.slice(1);
  if (look === 'vintage mono') {
    // One-colour retro labels (whiskey / barber / premium-quality look).
    const darkSheet = rng.chance(0.5);
    bg = darkSheet ? '#17171A' : '#F2ECDF';
    fills = [darkSheet ? '#EDE4CF' : '#1D1D1F'];
    shadow = 'off';
  } else if (look === 'red labels') {
    bg = rng.pick(['#FFFFFF', '#F4F4F4']);
    fills = ['#D7262E', '#B71C24', '#E53935'];
  }
  const n = layout === 'set of 9' ? 9 : layout === 'set of 6' ? 6 : 1;
  const cols = n === 9 ? 3 : n === 6 ? 3 : 1;
  const rows = Math.ceil(n / cols);
  const cw = W / cols, ch = H / rows;
  const S = Math.min(cw, ch) * (n === 1 ? 0.78 : 0.8);
  const words = rng.shuffle(BADGE_WORDS);
  const shapes = rng.shuffle(BADGE_SHAPES);
  const items = [];
  for (let i = 0; i < n; i++) {
    const cx = (i % cols + 0.5) * cw, cy = (Math.floor(i / cols) + 0.5) * ch;
    const shape = BADGE_SHAPES.includes(style) ? style : shapes[i % shapes.length];
    const fill = fills[i % fills.length];
    const ink = luminance(fill) > 0.55 ? mix(fill, '#000000', 0.78) : '#FFFFFF';
    const accent = mix(fill, '#000000', 0.25);
    const shade = mix(fill, '#000000', 0.45);
    const word = n === 1 && text.trim() ? text : words[i % words.length];
    const tilt = n === 1 ? rng.range(-6, 6) : rng.range(-8, 8);
    items.push(`<g id="Badge_${i + 1}" transform="rotate(${fx(tilt)} ${fx(cx)} ${fx(cy)})">${badge(rng, shape, cx, cy, S, word, { fill, ink, accent, shade }, shadow === 'on')}</g>`);
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    items.join('') + '</svg>';
  return { svg, info: `${n === 1 ? 'single badge' : `${n} badges`} · ${pal.label}`, palette: pal, style };
}
