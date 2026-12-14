// Template Studio (Phase 5): editable layout templates — year calendar,
// monthly planner, certificate, quote poster, infographic steps, timeline,
// sale flyer and invitation. Text stays live <text> so buyers can edit it.

import { makeRng, resolvePalette, mix, luminance, fx } from './stockPalettes.js';

export const TEMPLATE_STYLES = ['calendar', 'planner', 'certificate', 'quote', 'infographic', 'timeline', 'sale flyer', 'invitation'];
export const TEMPLATE_SIZES = { calendar: [4200, 5940], planner: [4200, 5940], certificate: [5940, 4200], quote: [4000, 5000], infographic: [5200, 3200], timeline: [6000, 3000], 'sale flyer': [4000, 5000], invitation: [3500, 4900] };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const QUOTES = ['Make today count', 'Small steps every day', 'Stay curious, keep growing', 'Dream big, start small', 'Good things take time', 'Create your own sunshine', 'Less worry, more living', 'Progress over perfection'];
const SANS = 'Arial, Helvetica, sans-serif';
const SERIF = 'Georgia, Times New Roman, serif';

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const T = (x, y, s, txt, { fill = '#111', size, weight = 400, font = SANS, anchor = 'middle', ls = 0, op = 1 } = {}) =>
  `<text x="${fx(x)}" y="${fx(y)}" font-family="${font}" font-size="${fx(size || s)}" font-weight="${weight}" fill="${fill}"${op < 1 ? ` fill-opacity="${op}"` : ''} text-anchor="${anchor}"${ls ? ` letter-spacing="${fx(ls)}"` : ''}>${esc(txt)}</text>`;

function monthGrid(year, m) {
  const first = (new Date(year, m, 1).getDay() + 6) % 7; // Monday first
  const days = new Date(year, m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  return cells;
}

export function buildTemplate({ width: W, height: H, style = 'random', palette = 'random', headline = '', month = 'auto', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = TEMPLATE_STYLES.includes(style) ? style : rng.pick(TEMPLATE_STYLES);
  const M = Math.min(W, H);
  const cols = pal.colors.slice(1);
  const c = (i) => cols[i % cols.length];
  const paper = pal.dark ? '#FFFFFF' : mix(pal.colors[0], '#FFFFFF', 0.55);
  const ink = '#1F2937';
  const accent = luminance(c(1)) > 0.5 ? mix(c(1), '#000000', 0.4) : c(1);
  const accent2 = luminance(c(2)) > 0.5 ? mix(c(2), '#000000', 0.4) : c(2);
  const now = new Date();
  const year = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  const out = [`<rect width="${W}" height="${H}" fill="${paper}"/>`];
  const head = String(headline).trim();
  const blob = (x, y, r, col, op = 1) => {
    const p = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const rr = r * rng.range(0.8, 1.15); p.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]); }
    let d = '';
    for (let i = 0; i < 8; i++) { const a = p[i], b = p[(i + 1) % 8]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; d += i ? ` Q${fx(a[0])} ${fx(a[1])} ${fx(mx)} ${fx(my)}` : `M${fx(mx)} ${fx(my)}`; }
    const a = p[0], b = p[1];
    return `<path d="${d} Q${fx(a[0])} ${fx(a[1])} ${fx((a[0] + b[0]) / 2)} ${fx((a[1] + b[1]) / 2)} Z" fill="${col}" fill-opacity="${op}"/>`;
  };

  if (st === 'calendar') {
    out.push(blob(W * 0.05, H * 0.03, M * 0.22, c(0), 0.5), blob(W * 0.98, H * 0.12, M * 0.16, c(2), 0.45));
    out.push(T(W / 2, H * 0.11, 0, head || String(year), { size: M * 0.13, weight: 700, fill: accent, font: SERIF }));
    const gx = W * 0.07, gy = H * 0.17, cw = (W * 0.86) / 3, ch = (H * 0.79) / 4;
    for (let m = 0; m < 12; m++) {
      const x0 = gx + (m % 3) * cw, y0 = gy + Math.floor(m / 3) * ch, pad = cw * 0.06, cell = (cw - pad * 2) / 7;
      out.push(T(x0 + cw / 2, y0 + ch * 0.1, 0, MONTHS[m].toUpperCase(), { size: cell * 0.62, weight: 700, fill: m % 2 ? accent2 : accent, ls: cell * 0.08 }));
      DAYS.forEach((d, i) => out.push(T(x0 + pad + (i + 0.5) * cell, y0 + ch * 0.2, 0, d[0], { size: cell * 0.42, weight: 700, fill: i > 4 ? accent : ink, op: 0.7 })));
      monthGrid(year, m).forEach((d, i) => { if (d) out.push(T(x0 + pad + ((i % 7) + 0.5) * cell, y0 + ch * 0.2 + (Math.floor(i / 7) + 1) * cell * 0.92, 0, String(d), { size: cell * 0.42, fill: i % 7 > 4 ? accent : ink })); });
    }
  } else if (st === 'planner') {
    const m = month === 'auto' || !MONTHS.includes(month) ? (now.getMonth() + 1) % 12 : MONTHS.indexOf(month);
    const yr = month === 'auto' && now.getMonth() === 11 ? now.getFullYear() + 1 : year;
    out.push(`<rect width="${W}" height="${fx(H * 0.2)}" fill="${c(0)}" fill-opacity=".55"/>`, blob(W * 0.9, H * 0.08, M * 0.18, c(2), 0.5));
    out.push(T(W * 0.07, H * 0.12, 0, head || MONTHS[m], { size: M * 0.12, weight: 700, fill: ink, font: SERIF, anchor: 'start' }));
    out.push(T(W * 0.07, H * 0.17, 0, `${yr} · MONTHLY PLANNER`, { size: M * 0.03, weight: 700, fill: ink, anchor: 'start', ls: M * 0.006, op: 0.7 }));
    const gx = W * 0.06, gy = H * 0.25, gw = W * 0.88, cell = gw / 7, rh = (H * 0.55) / 6;
    DAYS.forEach((d, i) => out.push(`<rect x="${fx(gx + i * cell)}" y="${fx(gy)}" width="${fx(cell)}" height="${fx(rh * 0.45)}" fill="${i > 4 ? accent : ink}"/>`, T(gx + (i + 0.5) * cell, gy + rh * 0.31, 0, d.toUpperCase(), { size: rh * 0.2, weight: 700, fill: '#FFFFFF', ls: rh * 0.02 })));
    monthGrid(yr, m).forEach((d, i) => {
      const x = gx + (i % 7) * cell, y = gy + rh * 0.45 + Math.floor(i / 7) * rh;
      out.push(`<rect x="${fx(x)}" y="${fx(y)}" width="${fx(cell)}" height="${fx(rh)}" fill="none" stroke="${mix(ink, paper, 0.7)}" stroke-width="${fx(M * 0.002)}"/>`);
      if (d) out.push(T(x + cell * 0.1, y + rh * 0.25, 0, String(d), { size: rh * 0.2, weight: 700, fill: i % 7 > 4 ? accent : ink, anchor: 'start' }));
    });
    const ny = gy + rh * 0.45 + rh * 6 + H * 0.03;
    out.push(T(gx, ny + M * 0.03, 0, 'NOTES', { size: M * 0.025, weight: 700, fill: accent, anchor: 'start', ls: M * 0.005 }));
    for (let i = 1; i <= 3; i++) out.push(`<line x1="${fx(gx)}" y1="${fx(ny + M * 0.03 + i * H * 0.035)}" x2="${fx(gx + gw)}" y2="${fx(ny + M * 0.03 + i * H * 0.035)}" stroke="${mix(ink, paper, 0.6)}" stroke-width="${fx(M * 0.002)}"/>`);
  } else if (st === 'certificate') {
    const gold = mix(c(1), '#C9A227', 0.65);
    out[0] = `<rect width="${W}" height="${H}" fill="#FFFDF7"/>`;
    // Seed varies: border (double / thick+thin / dotted / rounded),
    // corner ornaments (triangles / quarter circles / L brackets / bars /
    // none), award wording, seal position and seal teeth.
    const bk = rng.int(0, 3);
    const m1 = M * rng.range(0.03, 0.06), m2 = m1 + M * rng.range(0.02, 0.04);
    const rr = bk === 3 ? M * 0.03 : 0;
    if (bk === 2) out.push(`<rect x="${fx(m1)}" y="${fx(m1)}" width="${fx(W - m1 * 2)}" height="${fx(H - m1 * 2)}" fill="none" stroke="${accent}" stroke-width="${fx(M * 0.008)}" stroke-dasharray="0 ${fx(M * 0.018)}" stroke-linecap="round"/>`);
    else out.push(`<rect x="${fx(m1)}" y="${fx(m1)}" width="${fx(W - m1 * 2)}" height="${fx(H - m1 * 2)}" rx="${fx(rr)}" fill="none" stroke="${accent}" stroke-width="${fx(M * (bk === 1 ? 0.025 : 0.012))}"/>`);
    out.push(`<rect x="${fx(m2)}" y="${fx(m2)}" width="${fx(W - m2 * 2)}" height="${fx(H - m2 * 2)}" rx="${fx(rr * 0.7)}" fill="none" stroke="${gold}" stroke-width="${fx(M * 0.004)}"/>`);
    const corner = rng.int(0, 4);
    const cs0 = M * rng.range(0.14, 0.26);
    [[0, 0], [W, 0], [0, H], [W, H]].forEach(([x, y]) => {
      const sx = x ? -1 : 1, sy = y ? -1 : 1;
      if (corner === 0) out.push(`<polygon points="${fx(x)},${fx(y)} ${fx(x + sx * cs0)},${fx(y)} ${fx(x)},${fx(y + sy * cs0)}" fill="${accent}"/>`);
      else if (corner === 1) out.push(`<path d="M${fx(x)} ${fx(y)} L${fx(x + sx * cs0)} ${fx(y)} A${fx(cs0)} ${fx(cs0)} 0 0 ${sx * sy > 0 ? 1 : 0} ${fx(x)} ${fx(y + sy * cs0)} Z" fill="${accent}"/>`);
      else if (corner === 2) { const o = m2 + M * 0.02, L = cs0 * 0.6; out.push(`<path d="M${fx(x + sx * o)} ${fx(y + sy * (o + L))} V${fx(y + sy * o)} H${fx(x + sx * (o + L))}" fill="none" stroke="${gold}" stroke-width="${fx(M * 0.008)}"/>`); }
      else if (corner === 3) out.push(`<rect x="${fx(sx > 0 ? x : x - cs0 * 1.4)}" y="${fx(sy > 0 ? y + m1 * 2 : y - m1 * 2 - M * 0.02)}" width="${fx(cs0 * 1.4)}" height="${fx(M * 0.02)}" fill="${accent}"/>`);
    });
    const award = rng.pick(['OF ACHIEVEMENT', 'OF APPRECIATION', 'OF COMPLETION', 'OF EXCELLENCE', 'OF RECOGNITION', 'OF PARTICIPATION']);
    out.push(T(W / 2, H * 0.24, 0, head || rng.pick(['CERTIFICATE', 'CERTIFICATE', 'AWARD']), { size: M * 0.1, weight: 700, fill: accent, font: SERIF, ls: M * 0.01 }));
    out.push(T(W / 2, H * 0.32, 0, award, { size: M * 0.035, weight: 700, fill: gold, ls: M * 0.012 }));
    out.push(T(W / 2, H * 0.42, 0, 'This certificate is proudly presented to', { size: M * 0.028, fill: ink, op: 0.75 }));
    out.push(T(W / 2, H * 0.54, 0, 'Recipient Name', { size: M * 0.085, fill: ink, font: SERIF, weight: 400 }));
    out.push(`<line x1="${fx(W * 0.3)}" y1="${fx(H * 0.57)}" x2="${fx(W * 0.7)}" y2="${fx(H * 0.57)}" stroke="${gold}" stroke-width="${fx(M * 0.003)}"/>`);
    out.push(T(W / 2, H * 0.64, 0, 'For outstanding performance and dedication', { size: M * 0.026, fill: ink, op: 0.7 }));
    [[0.27, 'DATE'], [0.73, 'SIGNATURE']].forEach(([fxr, lab]) => out.push(`<line x1="${fx(W * (fxr - 0.12))}" y1="${fx(H * 0.8)}" x2="${fx(W * (fxr + 0.12))}" y2="${fx(H * 0.8)}" stroke="${ink}" stroke-width="${fx(M * 0.002)}"/>`, T(W * fxr, H * 0.845, 0, lab, { size: M * 0.022, weight: 700, fill: ink, ls: M * 0.006, op: 0.7 })));
    // seal
    const sealAt = rng.pick([0.5, 0.5, 0.86]);
    const teeth = rng.pick([32, 48, 64]);
    const sx = W * sealAt, sy = sealAt === 0.5 ? H * 0.8 : H * 0.24, sr = M * rng.range(0.07, 0.1), p = [];
    for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2; p.push(`${fx(sx + (i % 2 ? sr * 0.9 : sr) * Math.cos(a))},${fx(sy + (i % 2 ? sr * 0.9 : sr) * Math.sin(a))}`); }
    out.push(`<polygon points="${fx(sx - sr * 0.5)},${fx(sy)} ${fx(sx - sr * 0.8)},${fx(sy + sr * 1.6)} ${fx(sx - sr * 0.35)},${fx(sy + sr * 1.3)} ${fx(sx)},${fx(sy)}" fill="${accent}"/><polygon points="${fx(sx + sr * 0.5)},${fx(sy)} ${fx(sx + sr * 0.8)},${fx(sy + sr * 1.6)} ${fx(sx + sr * 0.35)},${fx(sy + sr * 1.3)} ${fx(sx)},${fx(sy)}" fill="${accent}"/><polygon points="${p.join(' ')}" fill="${gold}"/><circle cx="${fx(sx)}" cy="${fx(sy)}" r="${fx(sr * 0.7)}" fill="none" stroke="#FFFFFF" stroke-width="${fx(M * 0.004)}"/>`);
  } else if (st === 'quote') {
    const dark = rng.chance(0.5);
    const bg = dark ? mix(c(3) || c(0), '#000000', 0.55) : mix(c(0), '#FFFFFF', 0.55);
    const fg = dark ? '#FFFFFF' : ink;
    out[0] = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
    out.push(blob(W * 0.1, H * 0.12, M * 0.25, c(1), 0.35), blob(W * 0.92, H * 0.9, M * 0.3, c(2), 0.35));
    out.push(T(W * 0.5, H * 0.33, 0, '“', { size: M * 0.4, fill: accent, font: SERIF, weight: 700 }));
    const q = head || rng.pick(QUOTES);
    const words = q.split(' '), lines = [];
    words.forEach((w) => { const l = lines[lines.length - 1]; if (l && `${l} ${w}`.length <= 14) lines[lines.length - 1] = `${l} ${w}`; else lines.push(w); });
    const fs = Math.min(M * 0.12, (W * 0.8) / (Math.max(...lines.map((l) => l.length)) * 0.52));
    lines.forEach((l, i) => out.push(T(W / 2, H * 0.45 + i * fs * 1.15, 0, l, { size: fs, weight: 700, fill: fg, font: SERIF })));
    out.push(`<line x1="${fx(W * 0.42)}" y1="${fx(H * 0.45 + lines.length * fs * 1.15)}" x2="${fx(W * 0.58)}" y2="${fx(H * 0.45 + lines.length * fs * 1.15)}" stroke="${accent}" stroke-width="${fx(M * 0.006)}"/>`);
  } else if (st === 'infographic' || st === 'timeline') {
    const n = st === 'infographic' ? rng.int(4, 5) : rng.int(5, 6);
    out.push(T(W / 2, H * 0.13, 0, head || (st === 'infographic' ? 'Infographic Steps' : 'Project Timeline'), { size: M * 0.08, weight: 700, fill: ink }));
    out.push(T(W / 2, H * 0.19, 0, 'Lorem ipsum dolor sit amet, consectetur adipiscing elit', { size: M * 0.028, fill: ink, op: 0.6 }));
    const x0 = W * 0.08, span = W * 0.84, step = span / n;
    // Seed varies: marker shape, zig-zag vs straight rows, connector style,
    // timeline line style and box layout.
    const marker = rng.int(0, 3);
    const zig = st === 'infographic' && rng.chance(0.45);
    const conn = rng.int(0, 2);
    const allUp = st === 'timeline' && rng.chance(0.3);
    const lineKind = rng.int(0, 2);
    const boxR = rng.pick([0, 0.01, 0.02, 0.04]);
    const shapeAt = (x, y, r, fill) => {
      if (marker === 1) return `<rect x="${fx(x - r)}" y="${fx(y - r)}" width="${fx(r * 2)}" height="${fx(r * 2)}" rx="${fx(r * 0.3)}" fill="${fill}"/>`;
      if (marker === 2) return `<polygon points="${[0, 1, 2, 3, 4, 5].map((q) => { const a = Math.PI / 6 + (q * Math.PI) / 3; return `${fx(x + r * 1.1 * Math.cos(a))},${fx(y + r * 1.1 * Math.sin(a))}`; }).join(' ')}" fill="${fill}"/>`;
      if (marker === 3) return `<polygon points="${fx(x)},${fx(y - r * 1.2)} ${fx(x + r * 1.2)},${fx(y)} ${fx(x)},${fx(y + r * 1.2)} ${fx(x - r * 1.2)},${fx(y)}" fill="${fill}"/>`;
      return `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r)}" fill="${fill}"/>`;
    };
    if (st === 'timeline') {
      const ly = H * 0.55, lc = mix(ink, paper, 0.5);
      if (lineKind === 1) out.push(`<line x1="${fx(x0)}" y1="${fx(ly)}" x2="${fx(x0 + span)}" y2="${fx(ly)}" stroke="${lc}" stroke-width="${fx(M * 0.006)}" stroke-dasharray="${fx(M * 0.02)} ${fx(M * 0.012)}"/>`);
      else if (lineKind === 2) { let d = `M${fx(x0)} ${fx(ly)}`; for (let q = 0; q < n; q++) d += ` q${fx(step / 2)} ${fx((q % 2 ? 1 : -1) * M * 0.04)} ${fx(step)} 0`; out.push(`<path d="${d}" fill="none" stroke="${lc}" stroke-width="${fx(M * 0.008)}" stroke-linecap="round"/>`); }
      else out.push(`<line x1="${fx(x0)}" y1="${fx(ly)}" x2="${fx(x0 + span)}" y2="${fx(ly)}" stroke="${lc}" stroke-width="${fx(M * 0.008)}" stroke-linecap="round"/>`);
    }
    for (let i = 0; i < n; i++) {
      const cx = x0 + step * (i + 0.5), col = c(i);
      const dcol = luminance(col) > 0.5 ? mix(col, '#000000', 0.35) : col;
      if (st === 'infographic') {
        const cy = H * 0.5 + (zig ? (i % 2 ? 1 : -1) * M * 0.06 : 0), r = Math.min(step * 0.36, M * 0.13);
        out.push(shapeAt(cx, cy, r, dcol) + (marker === 0 ? `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(r * 0.78)}" fill="none" stroke="#FFFFFF" stroke-width="${fx(M * 0.004)}" stroke-opacity=".8"/>` : ''));
        out.push(T(cx, cy + r * 0.25, 0, String(i + 1).padStart(2, '0'), { size: r * 0.7, weight: 700, fill: '#FFFFFF' }));
        if (i < n - 1 && conn === 0) out.push(`<polygon points="${fx(cx + step / 2 - M * 0.012)},${fx(cy - M * 0.02)} ${fx(cx + step / 2 + M * 0.012)},${fx(cy)} ${fx(cx + step / 2 - M * 0.012)},${fx(cy + M * 0.02)}" fill="${mix(ink, paper, 0.5)}"/>`);
        else if (i < n - 1 && conn === 1) out.push(`<line x1="${fx(cx + r)}" y1="${fx(cy)}" x2="${fx(cx + step - r)}" y2="${fx(H * 0.5 + (zig ? (i % 2 ? -1 : 1) * M * 0.06 : 0))}" stroke="${mix(ink, paper, 0.5)}" stroke-width="${fx(M * 0.004)}" stroke-dasharray="${fx(M * 0.01)} ${fx(M * 0.008)}"/>`);
        out.push(T(cx, cy + r + M * 0.07, 0, `STEP ${i + 1}`, { size: M * 0.032, weight: 700, fill: dcol, ls: M * 0.004 }));
        out.push(T(cx, cy + r + M * 0.12, 0, 'Short description', { size: M * 0.024, fill: ink, op: 0.65 }));
        out.push(T(cx, cy + r + M * 0.155, 0, 'goes here', { size: M * 0.024, fill: ink, op: 0.65 }));
      } else {
        const up = allUp || i % 2 === 0, cy = H * 0.55;
        out.push(shapeAt(cx, cy, M * 0.035, dcol) + `<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(M * 0.015)}" fill="#FFFFFF"/>`);
        const by = up ? cy - M * 0.28 : cy + M * 0.09, bw = step * 0.86;
        out.push(`<line x1="${fx(cx)}" y1="${fx(up ? cy - M * 0.035 : cy + M * 0.035)}" x2="${fx(cx)}" y2="${fx(up ? by + M * 0.19 : by)}" stroke="${dcol}" stroke-width="${fx(M * 0.004)}" stroke-dasharray="${fx(M * 0.01)} ${fx(M * 0.008)}"/>`);
        out.push(`<rect x="${fx(cx - bw / 2)}" y="${fx(by)}" width="${fx(bw)}" height="${fx(M * 0.19)}" rx="${fx(M * boxR)}" fill="${dcol}" fill-opacity=".12" stroke="${dcol}" stroke-width="${fx(M * 0.003)}"/>`);
        out.push(T(cx, by + M * 0.07, 0, String(year + i - Math.floor(n / 2)), { size: M * 0.05, weight: 700, fill: dcol }));
        out.push(T(cx, by + M * 0.13, 0, 'Milestone title', { size: M * 0.024, fill: ink, op: 0.7 }));
      }
    }
  } else if (st === 'sale flyer') {
    const bg = mix(c(3) || c(0), '#000000', 0.45);
    out[0] = `<rect width="${W}" height="${H}" fill="${bg}"/>`;
    out.push(blob(W * 0.15, H * 0.15, M * 0.35, c(0), 0.8), blob(W * 0.9, H * 0.55, M * 0.3, c(1), 0.7), blob(W * 0.2, H * 0.92, M * 0.28, c(2), 0.7));
    const r = M * 0.3, cx = W / 2, cy = H * 0.42, p = [];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; p.push(`${fx(cx + (i % 2 ? r * 0.9 : r) * Math.cos(a))},${fx(cy + (i % 2 ? r * 0.9 : r) * Math.sin(a))}`); }
    out.push(`<polygon points="${p.join(' ')}" fill="#FFFFFF"/>`);
    out.push(T(cx, cy - r * 0.25, 0, head || 'MEGA SALE', { size: r * 0.28, weight: 900, fill: bg }));
    out.push(T(cx, cy + r * 0.32, 0, '50%', { size: r * 0.55, weight: 900, fill: accent }));
    out.push(T(cx, cy + r * 0.58, 0, 'OFF', { size: r * 0.18, weight: 900, fill: bg, ls: r * 0.03 }));
    out.push(`<rect x="${fx(W * 0.3)}" y="${fx(H * 0.78)}" width="${fx(W * 0.4)}" height="${fx(H * 0.07)}" rx="${fx(H * 0.035)}" fill="${accent}"/>`, T(W / 2, H * 0.825, 0, 'SHOP NOW', { size: H * 0.03, weight: 900, fill: '#FFFFFF', ls: H * 0.005 }));
    out.push(T(W / 2, H * 0.92, 0, 'Limited time offer · www.yourwebsite.com', { size: M * 0.025, fill: '#FFFFFF', op: 0.8 }));
  } else {
    // invitation
    out.push(`<rect x="${fx(M * 0.06)}" y="${fx(M * 0.06)}" width="${fx(W - M * 0.12)}" height="${fx(H - M * 0.12)}" rx="${fx(M * 0.02)}" fill="none" stroke="${accent}" stroke-width="${fx(M * 0.004)}"/>`);
    for (let i = 0; i < 18; i++) { const x = rng.range(0, W * 0.28), y = rng.range(0, H * 0.17), L = M * rng.range(0.05, 0.1); out.push(`<path d="M0 0 Q${fx(L / 2)} ${fx(-L * 0.28)} ${fx(L)} 0 Q${fx(L / 2)} ${fx(L * 0.28)} 0 0 Z" fill="${mix(c(i), '#2F6B3B', 0.5)}" transform="translate(${fx(x)} ${fx(y)}) rotate(${fx(rng.range(0, 90))})"/>`); }
    for (let i = 0; i < 18; i++) { const x = W - rng.range(0, W * 0.28), y = H - rng.range(0, H * 0.15), L = M * rng.range(0.05, 0.1); out.push(`<path d="M0 0 Q${fx(L / 2)} ${fx(-L * 0.28)} ${fx(L)} 0 Q${fx(L / 2)} ${fx(L * 0.28)} 0 0 Z" fill="${mix(c(i), '#2F6B3B', 0.5)}" transform="translate(${fx(x)} ${fx(y)}) rotate(${fx(rng.range(180, 270))})"/>`); }
    out.push(T(W / 2, H * 0.3, 0, 'YOU ARE INVITED', { size: M * 0.04, weight: 700, fill: accent, ls: M * 0.012 }));
    out.push(T(W / 2, H * 0.42, 0, head || 'Celebration', { size: M * 0.13, fill: ink, font: SERIF }));
    out.push(`<line x1="${fx(W * 0.35)}" y1="${fx(H * 0.47)}" x2="${fx(W * 0.65)}" y2="${fx(H * 0.47)}" stroke="${accent}" stroke-width="${fx(M * 0.003)}"/>`);
    ['SATURDAY · 12 JUNE', '6:00 PM', 'Venue Name, City'].forEach((t, i) => out.push(T(W / 2, H * (0.55 + i * 0.06), 0, t, { size: M * (i === 0 ? 0.04 : 0.032), weight: i === 0 ? 700 : 400, fill: ink, ls: i === 0 ? M * 0.006 : 0 })));
    out.push(T(W / 2, H * 0.8, 0, 'RSVP · name@email.com', { size: M * 0.026, fill: ink, op: 0.65 }));
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g id="Template">${out.join('')}</g></svg>`;
  return { svg, style: st, palette: pal, info: `${st} template · ${pal.label}` };
}
