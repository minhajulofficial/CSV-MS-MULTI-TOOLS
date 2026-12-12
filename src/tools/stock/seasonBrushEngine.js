// Stock Builder v3: Seasonal Pack (holiday frames, patterns, banners) and
// Brush & Grunge elements (brush strokes, ink splatter, grunge frame, swash).

import { makeRng, mix, fx, smoothPath } from './stockPalettes.js';

// ------------------------------------------------------------ seasonal
export const SEASONS = {
  christmas: { label: 'Christmas', bg: '#0F3B2E', cols: ['#C8102E', '#F4D35E', '#FFFFFF', '#2E7D32'], text: 'Merry Christmas', motifs: ['snowflake', 'star', 'ornament', 'tree'] },
  newyear: { label: 'New Year', bg: '#0B0F2A', cols: ['#F4D35E', '#FFFFFF', '#E9C46A', '#B8C0FF'], text: 'Happy New Year', motifs: ['star', 'confetti', 'sparkle', 'dot'] },
  valentine: { label: "Valentine's", bg: '#FFE3EA', cols: ['#E63946', '#FF8FAB', '#C9184A', '#FFFFFF'], text: 'Happy Valentine’s Day', motifs: ['heart', 'heart', 'sparkle', 'dot'] },
  eid: { label: 'Eid / Ramadan', bg: '#0E2A47', cols: ['#F4D35E', '#E9C46A', '#FFFFFF', '#2A9D8F'], text: 'Eid Mubarak', motifs: ['crescent', 'star', 'lantern', 'sparkle'] },
  diwali: { label: 'Diwali', bg: '#3A0D2B', cols: ['#FFB703', '#FB8500', '#E63946', '#F4D35E'], text: 'Happy Diwali', motifs: ['diya', 'mandala', 'sparkle', 'dot'] },
  halloween: { label: 'Halloween', bg: '#1A1027', cols: ['#FF7518', '#F4D35E', '#8E44AD', '#FFFFFF'], text: 'Happy Halloween', motifs: ['pumpkin', 'bat', 'moon', 'star'] },
  easter: { label: 'Easter', bg: '#F3F7E8', cols: ['#F9C6D3', '#B8E0D2', '#FFE5A3', '#C3B1E1'], text: 'Happy Easter', motifs: ['egg', 'flower', 'dot', 'egg'] },
};
export const SEASON_IDS = Object.keys(SEASONS);
export const SEASON_LAYOUTS = ['frame border', 'pattern', 'banner'];

function starPts(x, y, R, r, n, rot = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r : R; const a = rot + (i * Math.PI) / n; p.push(`${fx(x + rr * Math.cos(a))},${fx(y + rr * Math.sin(a))}`); }
  return p.join(' ');
}

function motif(rng, kind, x, y, s, c, c2, bg) {
  const rot = rng.range(-20, 20);
  const g = (inner) => `<g transform="rotate(${fx(rot)} ${fx(x)} ${fx(y)})">${inner}</g>`;
  switch (kind) {
    case 'snowflake': {
      let d = '';
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const ex = x + s * Math.cos(a), ey = y + s * Math.sin(a);
        d += `M${fx(x)} ${fx(y)} L${fx(ex)} ${fx(ey)} `;
        const mx = x + s * 0.6 * Math.cos(a), my = y + s * 0.6 * Math.sin(a);
        for (const o of [-0.6, 0.6]) d += `M${fx(mx)} ${fx(my)} L${fx(mx + s * 0.3 * Math.cos(a + o))} ${fx(my + s * 0.3 * Math.sin(a + o))} `;
      }
      return `<path d="${d}" stroke="${c}" stroke-width="${fx(s * 0.1)}" stroke-linecap="round" fill="none"/>`;
    }
    case 'star': return `<polygon points="${starPts(x, y, s, s * 0.45, 5)}" fill="${c}"/>`;
    case 'sparkle': return `<polygon points="${starPts(x, y, s, s * 0.22, 4)}" fill="${c}"/>`;
    case 'dot': return `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.25)}" fill="${c}"/>`;
    case 'confetti': return g(`<rect x="${fx(x - s * 0.5)}" y="${fx(y - s * 0.15)}" width="${fx(s)}" height="${fx(s * 0.3)}" rx="${fx(s * 0.1)}" fill="${c}"/>`);
    case 'ornament': return `<line x1="${fx(x)}" y1="${fx(y - s * 1.4)}" x2="${fx(x)}" y2="${fx(y - s * 0.9)}" stroke="${c2}" stroke-width="${fx(s * 0.06)}"/><rect x="${fx(x - s * 0.18)}" y="${fx(y - s * 1.05)}" width="${fx(s * 0.36)}" height="${fx(s * 0.2)}" fill="${c2}"/><circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.85)}" fill="${c}"/><path d="M${fx(x - s * 0.8)} ${fx(y)} Q${fx(x)} ${fx(y + s * 0.3)} ${fx(x + s * 0.8)} ${fx(y)}" stroke="${c2}" stroke-width="${fx(s * 0.12)}" fill="none"/>`;
    case 'tree': return `<polygon points="${fx(x)},${fx(y - s * 1.2)} ${fx(x + s * 0.55)},${fx(y - s * 0.2)} ${fx(x + s * 0.3)},${fx(y - s * 0.2)} ${fx(x + s * 0.8)},${fx(y + s * 0.7)} ${fx(x - s * 0.8)},${fx(y + s * 0.7)} ${fx(x - s * 0.3)},${fx(y - s * 0.2)} ${fx(x - s * 0.55)},${fx(y - s * 0.2)}" fill="${c}"/><rect x="${fx(x - s * 0.12)}" y="${fx(y + s * 0.7)}" width="${fx(s * 0.24)}" height="${fx(s * 0.3)}" fill="${c2}"/>`;
    case 'heart': return g(`<path d="M${fx(x)} ${fx(y + s * 0.8)} C${fx(x - s * 1.2)} ${fx(y)} ${fx(x - s * 0.8)} ${fx(y - s * 1.1)} ${fx(x)} ${fx(y - s * 0.4)} C${fx(x + s * 0.8)} ${fx(y - s * 1.1)} ${fx(x + s * 1.2)} ${fx(y)} ${fx(x)} ${fx(y + s * 0.8)} Z" fill="${c}"/>`);
    case 'crescent': return `<path fill-rule="evenodd" d="M${fx(x - s)} ${fx(y)} A${fx(s)} ${fx(s)} 0 1 0 ${fx(x + s)} ${fx(y)} A${fx(s)} ${fx(s)} 0 1 0 ${fx(x - s)} ${fx(y)} Z M${fx(x - s * 0.45)} ${fx(y - s * 0.25)} A${fx(s * 0.85)} ${fx(s * 0.85)} 0 1 0 ${fx(x + s * 1.25)} ${fx(y - s * 0.25)} A${fx(s * 0.85)} ${fx(s * 0.85)} 0 1 0 ${fx(x - s * 0.45)} ${fx(y - s * 0.25)} Z" fill="${c}"/>`;
    case 'lantern': return `<line x1="${fx(x)}" y1="${fx(y - s * 1.6)}" x2="${fx(x)}" y2="${fx(y - s * 1.05)}" stroke="${c}" stroke-width="${fx(s * 0.06)}"/><path d="M${fx(x - s * 0.3)} ${fx(y - s * 1.05)} H${fx(x + s * 0.3)} L${fx(x + s * 0.55)} ${fx(y - s * 0.6)} V${fx(y + s * 0.5)} L${fx(x + s * 0.3)} ${fx(y + s * 0.8)} H${fx(x - s * 0.3)} L${fx(x - s * 0.55)} ${fx(y + s * 0.5)} V${fx(y - s * 0.6)} Z" fill="${c}"/><ellipse cx="${fx(x)}" cy="${fx(y - s * 0.05)}" rx="${fx(s * 0.25)}" ry="${fx(s * 0.4)}" fill="${c2}"/>`;
    case 'diya': return `<path d="M${fx(x - s)} ${fx(y)} Q${fx(x)} ${fx(y + s * 1.1)} ${fx(x + s)} ${fx(y)} Z" fill="${c}"/><path d="M${fx(x)} ${fx(y - s * 0.9)} Q${fx(x + s * 0.3)} ${fx(y - s * 0.3)} ${fx(x)} ${fx(y - s * 0.05)} Q${fx(x - s * 0.3)} ${fx(y - s * 0.3)} ${fx(x)} ${fx(y - s * 0.9)} Z" fill="${c2}"/>`;
    case 'mandala': {
      let m = '';
      for (let i = 0; i < 8; i++) m += `<ellipse cx="${fx(x)}" cy="${fx(y - s * 0.55)}" rx="${fx(s * 0.2)}" ry="${fx(s * 0.45)}" fill="${i % 2 ? c : c2}" transform="rotate(${i * 45} ${fx(x)} ${fx(y)})"/>`;
      return m + `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.25)}" fill="${c2}"/>`;
    }
    case 'pumpkin': return `<ellipse cx="${fx(x - s * 0.35)}" cy="${fx(y)}" rx="${fx(s * 0.5)}" ry="${fx(s * 0.7)}" fill="${c}"/><ellipse cx="${fx(x + s * 0.35)}" cy="${fx(y)}" rx="${fx(s * 0.5)}" ry="${fx(s * 0.7)}" fill="${c}"/><ellipse cx="${fx(x)}" cy="${fx(y)}" rx="${fx(s * 0.5)}" ry="${fx(s * 0.72)}" fill="${mix(c, '#FFFFFF', 0.12)}"/><rect x="${fx(x - s * 0.08)}" y="${fx(y - s * 0.95)}" width="${fx(s * 0.16)}" height="${fx(s * 0.3)}" fill="#3B7D3B"/>`;
    case 'bat': return `<path d="M${fx(x)} ${fx(y - s * 0.2)} Q${fx(x - s * 0.4)} ${fx(y - s * 0.6)} ${fx(x - s * 1.2)} ${fx(y - s * 0.3)} Q${fx(x - s * 0.9)} ${fx(y)} ${fx(x - s * 0.95)} ${fx(y + s * 0.3)} Q${fx(x - s * 0.6)} ${fx(y + s * 0.05)} ${fx(x - s * 0.4)} ${fx(y + s * 0.3)} Q${fx(x - s * 0.2)} ${fx(y + s * 0.05)} ${fx(x)} ${fx(y + s * 0.35)} Q${fx(x + s * 0.2)} ${fx(y + s * 0.05)} ${fx(x + s * 0.4)} ${fx(y + s * 0.3)} Q${fx(x + s * 0.6)} ${fx(y + s * 0.05)} ${fx(x + s * 0.95)} ${fx(y + s * 0.3)} Q${fx(x + s * 0.9)} ${fx(y)} ${fx(x + s * 1.2)} ${fx(y - s * 0.3)} Q${fx(x + s * 0.4)} ${fx(y - s * 0.6)} ${fx(x)} ${fx(y - s * 0.2)} Z" fill="${c2 === '#FFFFFF' ? '#111111' : '#111111'}"/>`;
    case 'moon': return `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s)}" fill="${c}"/><circle cx="${fx(x + s * 0.3)}" cy="${fx(y - s * 0.2)}" r="${fx(s * 0.15)}" fill="${mix(c, bg, 0.25)}"/>`;
    case 'egg': return `<path d="M${fx(x)} ${fx(y - s)} C${fx(x + s * 0.75)} ${fx(y - s)} ${fx(x + s * 0.8)} ${fx(y + s * 0.8)} ${fx(x)} ${fx(y + s * 0.8)} C${fx(x - s * 0.8)} ${fx(y + s * 0.8)} ${fx(x - s * 0.75)} ${fx(y - s)} ${fx(x)} ${fx(y - s)} Z" fill="${c}"/><path d="M${fx(x - s * 0.68)} ${fx(y)} Q${fx(x - s * 0.35)} ${fx(y - s * 0.2)} ${fx(x)} ${fx(y)} T${fx(x + s * 0.68)} ${fx(y)}" stroke="${c2}" stroke-width="${fx(s * 0.12)}" fill="none"/>`;
    case 'flower': {
      let f = '';
      for (let i = 0; i < 5; i++) f += `<ellipse cx="${fx(x)}" cy="${fx(y - s * 0.45)}" rx="${fx(s * 0.28)}" ry="${fx(s * 0.45)}" fill="${c}" transform="rotate(${i * 72} ${fx(x)} ${fx(y)})"/>`;
      return f + `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.22)}" fill="${c2}"/>`;
    }
    default: return '';
  }
}

export function buildSeasonal({ width: W, height: H, style = 'random', layout = 'frame border', text = '', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const id = SEASONS[style] ? style : rng.pick(SEASON_IDS);
  const S = SEASONS[id];
  const M = Math.min(W, H);
  const out = [];
  const place = (x, y, s) => {
    const k = rng.pick(S.motifs);
    const c = rng.pick(S.cols);
    let c2 = rng.pick(S.cols);
    if (c2 === c) c2 = S.cols[(S.cols.indexOf(c) + 1) % S.cols.length];
    out.push(motif(rng, k, x, y, s, c, c2, S.bg));
  };
  if (layout === 'pattern') {
    const step = M / 7;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) place(x + rng.range(-0.25, 0.25) * step, y + rng.range(-0.25, 0.25) * step, step * rng.range(0.18, 0.3));
  } else {
    const band = M * (layout === 'banner' ? 0.28 : 0.18);
    const N = layout === 'banner' ? 70 : 110;
    for (let i = 0; i < N; i++) {
      let x, y;
      if (layout === 'banner') { x = rng.chance(0.5) ? rng.range(0, band) : rng.range(W - band, W); y = rng.range(0, H); }
      else {
        const side = rng.int(0, 3);
        if (side === 0) { x = rng.range(0, W); y = rng.range(0, band); }
        else if (side === 1) { x = rng.range(0, W); y = rng.range(H - band, H); }
        else if (side === 2) { x = rng.range(0, band); y = rng.range(0, H); }
        else { x = rng.range(W - band, W); y = rng.range(0, H); }
      }
      place(x, y, M * rng.range(0.018, 0.045));
    }
  }
  let title = '';
  if (layout !== 'pattern') {
    const t = String(text).trim() || S.text;
    const fs = Math.min(M * 0.12, (W * 0.62) / (t.length * 0.55));
    title = `<g id="Title"><text x="${fx(W / 2)}" y="${fx(H / 2 + fs * 0.35)}" font-family="Georgia, Times New Roman, serif" font-weight="700" font-size="${fx(fs)}" fill="${S.cols[1] === '#FFFFFF' ? S.cols[0] : S.cols[1]}" text-anchor="middle">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></g>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${S.bg}"/></g>`) +
    `<g id="Decor">${out.join('')}</g>${title}</svg>`;
  return { svg, info: `${S.label} · ${layout}`, style: id };
}

// ------------------------------------------------------------ brush & grunge
export const BRUSH_STYLES = ['brush strokes', 'ink splatter', 'grunge frame', 'paint swash'];

// Variable-width rough stroke along a curve: two offset edges with jitter.
function brushStroke(rng, pts, width, rough) {
  const left = [], right = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
    const dx = q[0] - o[0], dy = q[1] - o[1], L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    const t = i / (pts.length - 1);
    const w = width * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)) * (0.75 + 0.25 * Math.sin(t * 9));
    left.push([p[0] + nx * (w / 2 + rng.range(-rough, rough)), p[1] + ny * (w / 2 + rng.range(-rough, rough))]);
    right.push([p[0] - nx * (w / 2 + rng.range(-rough, rough)), p[1] - ny * (w / 2 + rng.range(-rough, rough))]);
  }
  const poly = left.concat(right.reverse());
  return 'M' + poly.map(([x, y]) => `${fx(x)} ${fx(y)}`).join(' L') + ' Z';
}

function curvePts(rng, x0, y0, x1, y1, bend, n = 60) {
  const mx = (x0 + x1) / 2 + rng.range(-bend, bend), my = (y0 + y1) / 2 + rng.range(-bend, bend);
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([(1 - t) ** 2 * x0 + 2 * (1 - t) * t * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * my + t * t * y1]); }
  return pts;
}

export function buildBrush({ width: W, height: H, style = 'random', ink = 'black', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const st = BRUSH_STYLES.includes(style) ? style : rng.pick(BRUSH_STYLES);
  const inks = { black: ['#111111'], colour: ['#E63946', '#F4A261', '#2A9D8F', '#264653', '#9B5DE5', '#00BBF9'], gold: ['#C9A227', '#E9C46A', '#B8860B'] }[ink] || ['#111111'];
  const bg = ink === 'gold' ? '#121212' : '#FFFFFF';
  const M = Math.min(W, H);
  const out = [];
  const P = () => rng.pick(inks);
  if (st === 'brush strokes') {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const y = H * (0.12 + (i / n) * 0.8);
      const pts = curvePts(rng, W * 0.12, y, W * 0.88, y + rng.range(-0.04, 0.04) * H, M * 0.05);
      const w = M * rng.range(0.06, 0.1);
      out.push(`<path d="${brushStroke(rng, pts, w, w * 0.06)}" fill="${P()}"/>`);
      // Dry-brush gaps.
      for (let g = 0; g < 4; g++) {
        const off = rng.range(-0.3, 0.3) * w;
        const seg = pts.slice(rng.int(20, 40));
        out.push(`<path d="M${seg.map(([x, yy]) => `${fx(x)} ${fx(yy + off)}`).join(' L')}" stroke="${bg}" stroke-width="${fx(w * 0.03)}" fill="none"/>`);
      }
    }
  } else if (st === 'ink splatter') {
    const n = rng.int(2, 4);
    for (let k = 0; k < n; k++) {
      const cx = rng.range(0.2, 0.8) * W, cy = rng.range(0.2, 0.8) * H, R = M * rng.range(0.08, 0.15);
      const c = P();
      const pts = [];
      for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; pts.push([cx + R * rng.range(0.7, 1.15) * Math.cos(a), cy + R * rng.range(0.7, 1.15) * Math.sin(a)]); }
      out.push(`<path d="${smoothPath(pts, true)}" fill="${c}"/>`);
      for (let i = 0; i < 40; i++) {
        const a = rng.range(0, Math.PI * 2), d = R * rng.range(1.1, 3.2), r = M * rng.range(0.002, 0.014) * (2.5 - d / R / 1.5);
        const x = cx + d * Math.cos(a), y = cy + d * Math.sin(a);
        if (rng.chance(0.3)) out.push(`<path d="M${fx(cx + R * 0.9 * Math.cos(a))} ${fx(cy + R * 0.9 * Math.sin(a))} L${fx(x)} ${fx(y)}" stroke="${c}" stroke-width="${fx(Math.max(1, r))}" stroke-linecap="round"/>`);
        out.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(Math.max(1, r))}" fill="${c}"/>`);
      }
    }
  } else if (st === 'grunge frame') {
    const m = M * 0.08, w = M * 0.05;
    const c = P();
    [[m, m, W - m, m], [W - m, m, W - m, H - m], [W - m, H - m, m, H - m], [m, H - m, m, m]].forEach(([x0, y0, x1, y1]) => {
      out.push(`<path d="${brushStroke(rng, curvePts(rng, x0, y0, x1, y1, M * 0.01, 80), w, w * 0.18)}" fill="${c}"/>`);
    });
    for (let i = 0; i < 60; i++) out.push(`<circle cx="${fx(rng.range(0, W))}" cy="${fx(rng.chance(0.5) ? rng.range(0, m * 1.6) : rng.range(H - m * 1.6, H))}" r="${fx(M * rng.range(0.001, 0.005))}" fill="${c}"/>`);
  } else {
    const n = rng.int(2, 3);
    for (let i = 0; i < n; i++) {
      const pts = curvePts(rng, W * rng.range(0.05, 0.2), H * rng.range(0.6, 0.9), W * rng.range(0.8, 0.95), H * rng.range(0.1, 0.4), M * 0.35, 90);
      out.push(`<path d="${brushStroke(rng, pts, M * rng.range(0.12, 0.2), M * 0.004)}" fill="${P()}" fill-opacity="${i ? 0.9 : 1}"/>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    `<g id="Brush">${out.join('')}</g></svg>`;
  return { svg, info: `${st} · ${ink}`, style: st };
}
