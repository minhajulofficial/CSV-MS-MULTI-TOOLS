// Abstract frames / cut-out borders (Stock Builder v2): wavy cut-out frame,
// memphis confetti frame, organic blob corners, scalloped frame and a
// 6-frame set. The centre stays blank for the buyer's text or photo.

import { makeRng, resolvePalette, mix, luminance, fx, smoothPath } from './stockPalettes.js';

export const FRAME_STYLES = ['wavy cutout', 'memphis border', 'organic blobs', 'scalloped', 'frame set'];

const ell = (cx, cy, rx, ry) => `M${fx(cx - rx)} ${fx(cy)} A${fx(rx)} ${fx(ry)} 0 1 0 ${fx(cx + rx)} ${fx(cy)} A${fx(rx)} ${fx(ry)} 0 1 0 ${fx(cx - rx)} ${fx(cy)} Z`;
const rectPath = (x, y, w, h) => `M${fx(x)} ${fx(y)} H${fx(x + w)} V${fx(y + h)} H${fx(x)} Z`;

// Wavy closed outline around a rectangle: n waves per side.
function wavyRect(x, y, w, h, amp, waves) {
  const pts = [];
  const side = (x0, y0, x1, y1, nx, ny) => {
    const steps = waves * 8;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const s = Math.sin(t * Math.PI * 2 * waves) * amp;
      pts.push([x0 + (x1 - x0) * t + nx * s, y0 + (y1 - y0) * t + ny * s]);
    }
  };
  side(x, y, x + w, y, 0, -1);
  side(x + w, y, x + w, y + h, 1, 0);
  side(x + w, y + h, x, y + h, 0, 1);
  side(x, y + h, x, y, -1, 0);
  return smoothPath(pts, true);
}

function scallopRect(x, y, w, h, r) {
  let d = `M${fx(x)} ${fx(y)}`;
  const run = (len, dx, dy) => {
    const n = Math.max(2, Math.round(len / (2 * r)));
    const step = len / n;
    for (let i = 0; i < n; i++) {
      const ex = dx * step, ey = dy * step;
      d += ` a${fx(step / 2)} ${fx(step / 2)} 0 0 1 ${fx(ex)} ${fx(ey)}`;
    }
  };
  run(w, 1, 0); run(h, 0, 1); run(w, -1, 0); run(h, 0, -1);
  return d + ' Z';
}

export function buildFrame({ width: W, height: H, style = 'random', palette = 'random', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = FRAME_STYLES.includes(style) ? style : rng.pick(FRAME_STYLES);
  const bg = pal.colors[0];
  const inks = pal.colors.slice(1);
  const M = Math.min(W, H);
  const out = [];
  const centre = luminance(bg) > 0.5 ? '#FFFFFF' : mix(bg, '#FFFFFF', 0.92);

  if (st === 'wavy cutout') {
    const c = rng.pick(inks);
    const m = M * 0.06;
    const outer = wavyRect(m, m, W - 2 * m, H - 2 * m, M * 0.025, rng.int(4, 7));
    const bw = M * rng.range(0.1, 0.16);
    const inner = wavyRect(m + bw, m + bw, W - 2 * (m + bw), H - 2 * (m + bw), M * 0.02, rng.int(4, 7));
    out.push(`<path fill-rule="evenodd" d="${outer} ${inner}" fill="${c}"/>`);
    out.push(`<path d="${inner}" fill="${centre}"/>`);
  } else if (st === 'scalloped') {
    // Seed varies: margin, scallop sizes, band width, an optional second
    // colour band, the inner rule (dashed / dotted / double / none) and
    // corner dots.
    const c = rng.pick(inks);
    const m = M * rng.range(0.03, 0.1);
    out.push(`<path d="${scallopRect(m, m, W - 2 * m, H - 2 * m, M * rng.range(0.018, 0.05))}" fill="${c}"/>`);
    let m2 = m + M * rng.range(0.04, 0.09);
    if (rng.chance(0.4)) {
      const c2 = rng.pick(inks.filter((x) => x !== c)) || mix(c, '#FFFFFF', 0.4);
      out.push(`<path d="${scallopRect(m2, m2, W - 2 * m2, H - 2 * m2, M * rng.range(0.015, 0.03))}" fill="${c2}"/>`);
      m2 += M * 0.03;
    }
    out.push(`<path d="${scallopRect(m2, m2, W - 2 * m2, H - 2 * m2, M * rng.range(0.012, 0.03))}" fill="${centre}"/>`);
    const m3 = m2 + M * rng.range(0.02, 0.045);
    const rule = rng.int(0, 3);
    const rr = rng.chance(0.4) ? M * 0.03 : 0;
    if (rule === 0) out.push(`<rect x="${fx(m3)}" y="${fx(m3)}" width="${fx(W - 2 * m3)}" height="${fx(H - 2 * m3)}" rx="${fx(rr)}" fill="none" stroke="${c}" stroke-width="${fx(M * 0.004)}" stroke-dasharray="${fx(M * 0.014)} ${fx(M * 0.01)}"/>`);
    else if (rule === 1) out.push(`<rect x="${fx(m3)}" y="${fx(m3)}" width="${fx(W - 2 * m3)}" height="${fx(H - 2 * m3)}" rx="${fx(rr)}" fill="none" stroke="${c}" stroke-width="${fx(M * 0.006)}" stroke-dasharray="0 ${fx(M * 0.016)}" stroke-linecap="round"/>`);
    else if (rule === 2) [0, M * 0.012].forEach((o) => out.push(`<rect x="${fx(m3 + o)}" y="${fx(m3 + o)}" width="${fx(W - 2 * (m3 + o))}" height="${fx(H - 2 * (m3 + o))}" rx="${fx(rr)}" fill="none" stroke="${c}" stroke-width="${fx(M * 0.003)}"/>`));
    if (rng.chance(0.5)) {
      const d = m3 + M * 0.04;
      [[d, d], [W - d, d], [d, H - d], [W - d, H - d]].forEach(([x, y]) => out.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(M * 0.012)}" fill="${c}"/>`));
    }
  } else if (st === 'memphis border') {
    // Confetti of shapes in a band around a blank centre card.
    const band = M * 0.2;
    const count = 90;
    for (let i = 0; i < count; i++) {
      let x, y;
      const side = rng.int(0, 3);
      if (side === 0) { x = rng.range(0, W); y = rng.range(0, band); }
      else if (side === 1) { x = rng.range(0, W); y = rng.range(H - band, H); }
      else if (side === 2) { x = rng.range(0, band); y = rng.range(0, H); }
      else { x = rng.range(W - band, W); y = rng.range(0, H); }
      const s = M * rng.range(0.012, 0.035);
      const c = rng.pick(inks);
      const rot = rng.range(0, 360);
      const k = rng.int(0, 4);
      if (k === 0) out.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s)}" fill="${c}"/>`);
      else if (k === 1) out.push(`<rect x="${fx(x - s)}" y="${fx(y - s * 0.4)}" width="${fx(s * 2.4)}" height="${fx(s * 0.8)}" rx="${fx(s * 0.4)}" fill="${c}" transform="rotate(${fx(rot)} ${fx(x)} ${fx(y)})"/>`);
      else if (k === 2) out.push(`<polygon points="${fx(x)},${fx(y - s)} ${fx(x + s)},${fx(y + s * 0.8)} ${fx(x - s)},${fx(y + s * 0.8)}" fill="${c}" transform="rotate(${fx(rot)} ${fx(x)} ${fx(y)})"/>`);
      else if (k === 3) out.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s)}" fill="none" stroke="${c}" stroke-width="${fx(s * 0.35)}"/>`);
      else out.push(`<path d="M${fx(x - s * 1.4)} ${fx(y)} q${fx(s * 0.35)} ${fx(-s * 0.7)} ${fx(s * 0.7)} 0 t${fx(s * 0.7)} 0 t${fx(s * 0.7)} 0 t${fx(s * 0.7)} 0" fill="none" stroke="${c}" stroke-width="${fx(s * 0.35)}" stroke-linecap="round" transform="rotate(${fx(rot)} ${fx(x)} ${fx(y)})"/>`);
    }
    const m = band * 0.9;
    out.push(`<rect x="${fx(m)}" y="${fx(m)}" width="${fx(W - 2 * m)}" height="${fx(H - 2 * m)}" rx="${fx(M * 0.02)}" fill="${centre}"/>`);
  } else if (st === 'organic blobs') {
    const corners = [[0, 0], [W, 0], [0, H], [W, H], [W / 2, 0], [W / 2, H], [0, H / 2], [W, H / 2]];
    rng.shuffle(corners).slice(0, rng.int(5, 8)).forEach(([cx, cy]) => {
      const layers = rng.int(1, 2);
      for (let l = 0; l < layers; l++) {
        const R = M * rng.range(0.16, 0.3) * (1 - l * 0.35);
        const n = 9;
        const pts = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const r = R * rng.range(0.7, 1.1);
          pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
        }
        out.push(`<path d="${smoothPath(pts, true)}" fill="${rng.pick(inks)}"/>`);
      }
      // Line doodle and dots near each blob.
      const c = mix(rng.pick(inks), '#000000', 0.3);
      out.push(`<circle cx="${fx(cx + rng.range(-1, 1) * M * 0.2)}" cy="${fx(cy + rng.range(-1, 1) * M * 0.2)}" r="${fx(M * 0.008)}" fill="${c}"/>`);
    });
    const m = M * 0.16;
    out.push(`<rect x="${fx(m)}" y="${fx(m)}" width="${fx(W - 2 * m)}" height="${fx(H - 2 * m)}" rx="${fx(M * 0.04)}" fill="${centre}"/>`);
  } else {
    // A set of small frames. Seed varies: grid (2×2 / 3×2 / 4×2 / 3×3),
    // which of 9 cut-out shapes appear and in what order, band width.
    const [cols, rows] = rng.pick([[2, 2], [3, 2], [3, 2], [4, 2], [3, 3]]);
    const cw = W / cols, ch = H / rows;
    const kinds = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const bk = rng.range(0.08, 0.17);
    const fill = rng.range(0.68, 0.82);
    const co = rng.int(0, 3);
    for (let i = 0; i < cols * rows; i++) {
      const cx = (i % cols + 0.5) * cw, cy = (Math.floor(i / cols) + 0.5) * ch;
      const w = cw * fill, h = ch * fill;
      const x = cx - w / 2, y = cy - h / 2;
      const c = inks[(i + co) % inks.length];
      const k = kinds[i % kinds.length];
      const b = Math.min(w, h) * bk;
      let outer, inner;
      if (k === 0) { outer = wavyRect(x, y, w, h, b * 0.25, 4); inner = wavyRect(x + b, y + b, w - 2 * b, h - 2 * b, b * 0.2, 4); }
      else if (k === 1) { outer = scallopRect(x, y, w, h, b * 0.35); inner = rectPath(x + b, y + b, w - 2 * b, h - 2 * b); }
      else if (k === 2) { outer = `M${fx(x + b)} ${fx(y)} H${fx(x + w - b)} A${fx(b)} ${fx(b)} 0 0 0 ${fx(x + w)} ${fx(y + b)} V${fx(y + h - b)} A${fx(b)} ${fx(b)} 0 0 0 ${fx(x + w - b)} ${fx(y + h)} H${fx(x + b)} A${fx(b)} ${fx(b)} 0 0 0 ${fx(x)} ${fx(y + h - b)} V${fx(y + b)} A${fx(b)} ${fx(b)} 0 0 0 ${fx(x + b)} ${fx(y)} Z`; inner = rectPath(x + b * 0.8, y + b * 0.8, w - 1.6 * b, h - 1.6 * b); }
      else if (k === 3) { outer = ell(cx, cy, w / 2, h / 2); inner = ell(cx, cy, w / 2 - b, h / 2 - b); }
      else if (k === 4) { outer = rectPath(x, y, w, h); inner = scallopRect(x + b, y + b, w - 2 * b, h - 2 * b, b * 0.3); }
      else if (k === 5) { const pts = []; for (let a = 0; a < 18; a++) { const t = (a / 18) * Math.PI * 2; const r = 1 + (a % 2 ? -0.06 : 0.06); pts.push([cx + (w / 2) * r * Math.cos(t), cy + (h / 2) * r * Math.sin(t)]); } outer = smoothPath(pts, true); inner = ell(cx, cy, w / 2 - b, h / 2 - b); }
      else if (k === 6) {
        // Stamp edge (zigzag).
        const teeth = Math.max(6, Math.round(w / (b * 0.7)));
        const zz = [];
        const add = (x0, y0, x1, y1, nx, ny) => { for (let q = 0; q < teeth; q++) { const t = q / teeth; zz.push([x0 + (x1 - x0) * t + (q % 2 ? nx * b * 0.35 : 0), y0 + (y1 - y0) * t + (q % 2 ? ny * b * 0.35 : 0)]); } };
        add(x, y, x + w, y, 0, 1); add(x + w, y, x + w, y + h, -1, 0); add(x + w, y + h, x, y + h, 0, -1); add(x, y + h, x, y, 1, 0);
        outer = `M${zz.map((p) => `${fx(p[0])} ${fx(p[1])}`).join(' L')} Z`;
        inner = rectPath(x + b, y + b, w - 2 * b, h - 2 * b);
      } else if (k === 7) {
        // Arch window.
        const r = w / 2;
        outer = `M${fx(x)} ${fx(y + h)} V${fx(y + r)} A${fx(r)} ${fx(r)} 0 0 1 ${fx(x + w)} ${fx(y + r)} V${fx(y + h)} Z`;
        const r2i = r - b;
        inner = `M${fx(x + b)} ${fx(y + h - b)} V${fx(y + r)} A${fx(r2i)} ${fx(r2i)} 0 0 1 ${fx(x + w - b)} ${fx(y + r)} V${fx(y + h - b)} Z`;
      } else {
        // Hexagon.
        const hx = (rx, ry) => { const p = []; for (let q = 0; q < 6; q++) { const a = (q * Math.PI) / 3; p.push(`${fx(cx + rx * Math.cos(a))} ${fx(cy + ry * Math.sin(a))}`); } return `M${p.join(' L')} Z`; };
        outer = hx(w / 2, h / 2);
        inner = hx(w / 2 - b * 1.2, h / 2 - b * 1.2);
      }
      out.push(`<path fill-rule="evenodd" d="${outer} ${inner}" fill="${c}"/>`);
      out.push(`<path d="${inner}" fill="${centre}"/>`);
    }
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    `<g id="Frame">${out.join('')}</g></svg>`;
  return { svg, info: `${st} · ${pal.label}`, palette: pal, style: st };
}
