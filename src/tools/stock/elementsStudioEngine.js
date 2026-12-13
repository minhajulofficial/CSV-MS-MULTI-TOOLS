// Elements Studio (Phase 4): frames and design-element sets — the
// "decorative elements" pack types that sell on microstock. Frames are
// single compositions with copy space; sets are evenly laid out sheets.

import { makeRng, resolvePalette, mix, luminance, fx } from './stockPalettes.js';

export const ELEMENT_STYLES = ['floral frame', 'wreath', 'geometric frame', 'corners', 'dividers', 'ribbons', 'labels', 'arrows', 'doodles', 'bursts'];

const pp = (a) => a.map(([x, y]) => `${fx(x)},${fx(y)}`).join(' ');

function leaf(x, y, L, ang, col) {
  return `<path d="M0 0 Q${fx(L * 0.5)} ${fx(-L * 0.28)} ${fx(L)} 0 Q${fx(L * 0.5)} ${fx(L * 0.28)} 0 0 Z" fill="${col}" transform="translate(${fx(x)} ${fx(y)}) rotate(${fx(ang)})"/>`;
}
function flower(x, y, R, petals, col, center, rot = 0) {
  let s = '';
  for (let k = 0; k < petals; k++) s += `<ellipse cx="${fx(x)}" cy="${fx(y - R * 0.55)}" rx="${fx(R * 0.34)}" ry="${fx(R * 0.55)}" fill="${col}" transform="rotate(${fx(rot + (k * 360) / petals)} ${fx(x)} ${fx(y)})"/>`;
  return `${s}<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(R * 0.24)}" fill="${center}"/>`;
}

export function buildElements({ width: W, height: H, style = 'random', palette = 'random', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = ELEMENT_STYLES.includes(style) ? style : rng.pick(ELEMENT_STYLES);
  const M = Math.min(W, H);
  const cols = pal.colors.slice(1);
  const bg = pal.dark ? mix(pal.colors[0], '#FFFFFF', 0.92) : mix(pal.colors[0], '#FFFFFF', 0.4);
  const ink = luminance(cols[3] || cols[0]) > 0.6 ? mix(cols[3] || cols[0], '#000000', 0.55) : (cols[3] || cols[0]);
  const c = (i) => { const col = cols[i % cols.length]; return Math.abs(luminance(col) - luminance(bg)) < 0.3 ? mix(col, '#000000', 0.35) : col; };
  const leafCol = (i) => mix(c(i), '#2F6B3B', 0.55);
  const out = [];
  const cells = (n, m) => { const r = []; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) r.push([(i + 0.5) * W / n, (j + 0.5) * H / m, Math.min(W / n, H / m)]); return r; };
  // Sets: the seed picks the grid, shuffles which variant goes in which
  // cell (no longer fixed by position) and jitters size, weight and tilt
  // per element, so every generation is a different sheet.
  const grid = (...opts) => cells(...rng.pick(opts));
  const kindSeq = (n) => { const base = rng.shuffle(Array.from({ length: n }, (_, i) => i)); return (k) => (k < n ? base[k] : rng.int(0, n - 1)); };
  const jit = () => rng.range(0.8, 1.2);
  const tilt = rng.chance(0.4) ? 12 : 0;
  const rot = (x, y, svg) => (tilt ? `<g transform="rotate(${fx(rng.range(-tilt, tilt))} ${fx(x)} ${fx(y)})">${svg}</g>` : svg);
  const coff = rng.int(0, 3);

  if (st === 'floral frame' || st === 'wreath') {
    const cx = W / 2, cy = H / 2;
    if (st === 'floral frame') {
      const fw = W * 0.64, fh = H * 0.64;
      out.push(`<rect x="${fx(cx - fw / 2)}" y="${fx(cy - fh / 2)}" width="${fx(fw)}" height="${fx(fh)}" rx="${fx(M * 0.01)}" fill="#FFFFFF" fill-opacity=".85" stroke="${c(0)}" stroke-width="${fx(M * 0.006)}"/>`);
      // Clusters on two opposite corners.
      [[cx - fw / 2, cy - fh / 2, 1], [cx + fw / 2, cy + fh / 2, -1]].forEach(([x, y, d]) => {
        for (let i = 0; i < 14; i++) { const a = rng.range(-40, 130) * d; const L = M * rng.range(0.05, 0.09); out.push(leaf(x + d * rng.range(-0.06, 0.12) * M, y + d * rng.range(-0.06, 0.12) * M, L, d > 0 ? a + 180 : a, leafCol(i))); }
        for (let i = 0; i < 6; i++) out.push(flower(x + d * rng.range(-0.04, 0.1) * M, y + d * rng.range(-0.04, 0.1) * M, M * rng.range(0.025, 0.05), rng.int(5, 7), c(i), c(i + 2), rng.range(0, 60)));
      });
    } else {
      const R = M * 0.33;
      out.push(`<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(R)}" fill="none" stroke="${leafCol(0)}" stroke-width="${fx(M * 0.004)}"/>`);
      const n = 46;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 1.75 + Math.PI * 0.6;
        const x = cx + R * Math.cos(t), y = cy + R * Math.sin(t), deg = (t * 180) / Math.PI + 90;
        out.push(leaf(x, y, M * rng.range(0.04, 0.065), deg + (i % 2 ? 35 : -35), leafCol(i)));
      }
      for (let i = 0; i < 7; i++) { const t = Math.PI * (0.45 + i * 0.05) + rng.range(-0.02, 0.02); out.push(flower(cx + R * Math.cos(t), cy + R * Math.sin(t), M * rng.range(0.028, 0.045), 6, c(i), c(i + 2), rng.range(0, 60))); }
    }
  } else if (st === 'geometric frame') {
    const cx = W / 2, cy = H / 2;
    const shape = rng.pick(['hex', 'diamond', 'double']);
    const R = M * 0.36;
    const gold = mix(c(1), '#C9A227', 0.6);
    const poly = (r, n, rot) => pp(Array.from({ length: n }, (_, i) => { const a = rot + (i * Math.PI * 2) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }));
    if (shape === 'hex') { out.push(`<polygon points="${poly(R, 6, Math.PI / 6)}" fill="none" stroke="${gold}" stroke-width="${fx(M * 0.008)}"/><polygon points="${poly(R * 0.93, 6, Math.PI / 6)}" fill="none" stroke="${gold}" stroke-width="${fx(M * 0.003)}"/>`); }
    else if (shape === 'diamond') { out.push(`<polygon points="${poly(R * 1.1, 4, 0)}" fill="none" stroke="${gold}" stroke-width="${fx(M * 0.008)}"/><rect x="${fx(cx - R * 0.7)}" y="${fx(cy - R * 0.7)}" width="${fx(R * 1.4)}" height="${fx(R * 1.4)}" fill="none" stroke="${gold}" stroke-width="${fx(M * 0.003)}"/>`); }
    else { out.push(`<rect x="${fx(cx - R * 1.2)}" y="${fx(cy - R * 0.8)}" width="${fx(R * 2.4)}" height="${fx(R * 1.6)}" fill="none" stroke="${gold}" stroke-width="${fx(M * 0.008)}"/><rect x="${fx(cx - R * 1.1)}" y="${fx(cy - R * 0.92)}" width="${fx(R * 2.2)}" height="${fx(R * 1.84)}" fill="none" stroke="${gold}" stroke-width="${fx(M * 0.003)}"/>`); }
    for (let i = 0; i < 16; i++) out.push(leaf(cx - R * 0.9 + rng.range(-0.05, 0.1) * M, cy + R * 0.75 + rng.range(-0.05, 0.05) * M, M * rng.range(0.06, 0.1), rng.range(-150, -20), leafCol(i)));
    for (let i = 0; i < 4; i++) out.push(flower(cx - R * 0.85 + i * M * 0.05, cy + R * 0.75 - i * M * 0.03, M * 0.05, 6, c(i), gold, i * 20));
  } else if (st === 'corners') {
    const cornerKind = rng.int(0, 2);
    const dots = rng.int(0, 5);
    const curve = rng.range(0.15, 0.4);
    cells(2, 2).forEach(([x, y, s], k) => {
      const ox = x - s * 0.35, oy = y - s * 0.35, L = s * 0.7, col = c(k + coff);
      const flip0 = `transform="rotate(${k * 90} ${fx(x)} ${fx(y)})"`;
      if (cornerKind === 1) {
        // Leafy corner spray.
        let g = `<path d="M${fx(ox)} ${fx(oy + L)} V${fx(oy + L * curve)} Q${fx(ox)} ${fx(oy)} ${fx(ox + L * curve)} ${fx(oy)} H${fx(ox + L)}" fill="none" stroke="${col}" stroke-width="${fx(s * 0.012)}" stroke-linecap="round"/>`;
        for (let q = 0; q < 7; q++) { const t = 0.15 + (q * 0.12); g += leaf(ox + L * t, oy, s * 0.08 * jit(), -60 + (q % 2 ? 0 : 40), leafCol(q)) + leaf(ox, oy + L * t, s * 0.08 * jit(), 150 + (q % 2 ? 0 : -40), leafCol(q + 1)); }
        g += flower(ox + s * 0.04, oy + s * 0.04, s * 0.07, rng.int(5, 7), col, c(k + 2));
        out.push(`<g ${flip0}>${g}</g>`);
        return;
      }
      if (cornerKind === 2) {
        // Double-line art-deco step corner.
        const st3 = `fill="none" stroke="${col}" stroke-width="${fx(s * 0.012)}"`;
        const step = L * 0.18;
        out.push(`<g ${flip0}><path d="M${fx(ox)} ${fx(oy + L)} V${fx(oy + step)} H${fx(ox + step)} V${fx(oy)} H${fx(ox + L)}" ${st3}/><path d="M${fx(ox + step * 0.6)} ${fx(oy + L * 0.8)} V${fx(oy + step * 1.6)} H${fx(ox + step * 1.6)} V${fx(oy + step * 0.6)} H${fx(ox + L * 0.8)}" ${st3}/><rect x="${fx(ox + step * 0.25)}" y="${fx(oy + step * 0.25)}" width="${fx(step * 0.5)}" height="${fx(step * 0.5)}" fill="${col}"/></g>`);
        return;
      }
      const flip = `transform="rotate(${k * 90} ${fx(x)} ${fx(y)})"`;
      out.push(`<g ${flip}><path d="M${fx(ox)} ${fx(oy + L)} V${fx(oy + L * 0.25)} Q${fx(ox)} ${fx(oy)} ${fx(ox + L * 0.25)} ${fx(oy)} H${fx(ox + L)}" fill="none" stroke="${col}" stroke-width="${fx(s * 0.02)}" stroke-linecap="round"/><path d="M${fx(ox + L * 0.12)} ${fx(oy + L * 0.75)} C${fx(ox + L * 0.12)} ${fx(oy + L * 0.3)} ${fx(ox + L * 0.3)} ${fx(oy + L * 0.12)} ${fx(ox + L * 0.75)} ${fx(oy + L * 0.12)}" fill="none" stroke="${col}" stroke-width="${fx(s * 0.008)}" stroke-linecap="round"/><circle cx="${fx(ox + L * 0.1)}" cy="${fx(oy + L * 0.1)}" r="${fx(s * 0.03)}" fill="${col}"/>${Array.from({ length: dots }, (_, q) => 0.4 + (q * 0.5) / Math.max(1, dots)).map((t) => `<circle cx="${fx(ox + L * t)}" cy="${fx(oy - s * 0.035)}" r="${fx(s * 0.012)}" fill="${col}"/><circle cx="${fx(ox - s * 0.035)}" cy="${fx(oy + L * t)}" r="${fx(s * 0.012)}" fill="${col}"/>`).join('')}</g>`);
    });
  } else if (st === 'dividers') {
    const n = rng.int(4, 7);
    const kindOf = kindSeq(6);
    const L0 = W * rng.range(0.24, 0.4);
    const zz = rng.int(12, 32);
    for (let i = 0; i < n; i++) {
      const y = ((i + 0.5) * H) / n, cx = W / 2, L = L0 * jit(), col = c(i + coff), sw = M * 0.005 * jit();
      const kind = kindOf(i);
      let s = '';
      if (kind === 0) s = `<path d="M${fx(cx - L)} ${fx(y)} H${fx(cx - M * 0.03)} M${fx(cx + M * 0.03)} ${fx(y)} H${fx(cx + L)}" stroke="${col}" stroke-width="${fx(sw)}" stroke-linecap="round"/><polygon points="${pp([[cx, y - M * 0.02], [cx + M * 0.02, y], [cx, y + M * 0.02], [cx - M * 0.02, y]])}" fill="${col}"/>`;
      else if (kind === 1) { const w = []; for (let k = 0; k <= zz; k++) w.push([cx - L + (k * 2 * L) / zz, y + (k % 2 ? -1 : 1) * M * 0.012]); s = `<polyline points="${pp(w)}" fill="none" stroke="${col}" stroke-width="${fx(sw)}" stroke-linejoin="round"/>`; }
      else if (kind === 2) s = `<path d="M${fx(cx - L)} ${fx(y)} C${fx(cx - L * 0.5)} ${fx(y - M * 0.04)} ${fx(cx - L * 0.2)} ${fx(y + M * 0.04)} ${fx(cx)} ${fx(y)} C${fx(cx + L * 0.2)} ${fx(y - M * 0.04)} ${fx(cx + L * 0.5)} ${fx(y + M * 0.04)} ${fx(cx + L)} ${fx(y)}" fill="none" stroke="${col}" stroke-width="${fx(sw)}" stroke-linecap="round"/>${flower(cx, y, M * 0.025, 6, col, c(i + 1))}`;
      else if (kind === 3) s = Array.from({ length: 15 }, (_, k) => `<circle cx="${fx(cx - L + (k * 2 * L) / 14)}" cy="${fx(y)}" r="${fx(M * (k % 7 === 0 ? 0.008 : 0.004))}" fill="${col}"/>`).join('');
      else if (kind === 4) s = `<path d="M${fx(cx - L)} ${fx(y - M * 0.008)} H${fx(cx + L)} M${fx(cx - L)} ${fx(y + M * 0.008)} H${fx(cx + L)}" stroke="${col}" stroke-width="${fx(sw * 0.6)}"/>${[-1, 1].map((d) => leaf(cx + d * M * 0.005, y, M * 0.04, d > 0 ? -20 : 200, leafCol(i))).join('')}`;
      else s = `<path d="M${fx(cx - L)} ${fx(y)} H${fx(cx + L)}" stroke="${col}" stroke-width="${fx(sw * 0.6)}"/>${[-0.6, 0, 0.6].map((t) => `<polygon points="${pp([[cx + t * L, y - M * 0.025], [cx + t * L + M * 0.008, y - M * 0.008], [cx + t * L + M * 0.025, y], [cx + t * L + M * 0.008, y + M * 0.008], [cx + t * L, y + M * 0.025], [cx + t * L - M * 0.008, y + M * 0.008], [cx + t * L - M * 0.025, y], [cx + t * L - M * 0.008, y - M * 0.008]])}" fill="${col}"/>`).join('')}`;
      out.push(s);
    }
  } else if (st === 'ribbons') {
    const kindOf = kindSeq(3);
    grid([2, 3], [3, 2], [2, 2], [3, 3]).forEach(([x, y, s], k) => {
      const w = s * 0.8 * jit(), h = s * 0.22 * jit(), col = c(k + coff), dark = mix(col, '#000000', 0.3);
      const kind = kindOf(k);
      if (kind === 0) out.push(`<polygon points="${pp([[x - w / 2 - h * 0.6, y - h * 0.2], [x - w / 2 + h * 0.2, y - h * 0.2], [x - w / 2 + h * 0.2, y + h * 0.8], [x - w / 2 - h * 0.6, y + h * 0.8], [x - w / 2 - h * 0.3, y + h * 0.3]])}" fill="${dark}"/><polygon points="${pp([[x + w / 2 + h * 0.6, y - h * 0.2], [x + w / 2 - h * 0.2, y - h * 0.2], [x + w / 2 - h * 0.2, y + h * 0.8], [x + w / 2 + h * 0.6, y + h * 0.8], [x + w / 2 + h * 0.3, y + h * 0.3]])}" fill="${dark}"/><rect x="${fx(x - w / 2)}" y="${fx(y - h / 2)}" width="${fx(w)}" height="${fx(h)}" fill="${col}"/>`);
      else if (kind === 1) out.push(`<path d="M${fx(x - w / 2)} ${fx(y - h / 2)} Q${fx(x)} ${fx(y - h * 1.3)} ${fx(x + w / 2)} ${fx(y - h / 2)} L${fx(x + w / 2)} ${fx(y + h / 2)} Q${fx(x)} ${fx(y - h * 0.3)} ${fx(x - w / 2)} ${fx(y + h / 2)} Z" fill="${col}"/>`);
      else out.push(`<polygon points="${pp([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2 - h * 0.35, y], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2], [x - w / 2 + h * 0.35, y]])}" fill="${col}"/><rect x="${fx(x - w / 2 + h * 0.5)}" y="${fx(y - h * 0.32)}" width="${fx(w - h)}" height="${fx(h * 0.64)}" fill="none" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="${fx(s * 0.006)}" stroke-dasharray="${fx(s * 0.02)} ${fx(s * 0.015)}"/>`);
    });
  } else if (st === 'labels') {
    const kindOf = kindSeq(6);
    const teeth = rng.pick([24, 32, 40]);
    grid([3, 2], [2, 2], [4, 2], [3, 3]).forEach(([x, y, s], k) => {
      const r = s * 0.34 * jit(), col = c(k + coff), kind = kindOf(k);
      if (kind === 0) { const p = []; for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2; const rr = i % 2 ? r * 0.88 : r; p.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]); } out.push(`<polygon points="${pp(p)}" fill="${col}"/><circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r * 0.7)}" fill="none" stroke="#FFFFFF" stroke-width="${fx(s * 0.008)}"/>`); }
      else if (kind === 1) out.push(`<rect x="${fx(x - r * 1.2)}" y="${fx(y - r * 0.6)}" width="${fx(r * 2.4)}" height="${fx(r * 1.2)}" rx="${fx(r * 0.6)}" fill="${col}"/>`);
      else if (kind === 2) out.push(`<path d="M${fx(x - r)} ${fx(y - r * 0.7)} H${fx(x + r * 0.6)} L${fx(x + r * 1.1)} ${fx(y)} L${fx(x + r * 0.6)} ${fx(y + r * 0.7)} H${fx(x - r)} Z" fill="${col}"/><circle cx="${fx(x + r * 0.55)}" cy="${fx(y)}" r="${fx(r * 0.12)}" fill="${bg}"/>`);
      else if (kind === 3) out.push(`<path d="M${fx(x - r)} ${fx(y - r)} H${fx(x + r)} V${fx(y + r * 0.4)} L${fx(x)} ${fx(y + r)} L${fx(x - r)} ${fx(y + r * 0.4)} Z" fill="${col}"/>`);
      else if (kind === 4) out.push(`<rect x="${fx(x - r * 1.1)}" y="${fx(y - r * 0.75)}" width="${fx(r * 2.2)}" height="${fx(r * 1.5)}" fill="${col}"/><rect x="${fx(x - r * 0.95)}" y="${fx(y - r * 0.6)}" width="${fx(r * 1.9)}" height="${fx(r * 1.2)}" fill="none" stroke="#FFFFFF" stroke-width="${fx(s * 0.006)}"/>`);
      else { const p = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } out.push(`<polygon points="${pp(p)}" fill="${col}"/><polygon points="${pp(p.map(([px, py]) => [x + (px - x) * 0.82, y + (py - y) * 0.82]))}" fill="none" stroke="#FFFFFF" stroke-width="${fx(s * 0.006)}"/>`); }
    });
  } else if (st === 'arrows') {
    const kindOf = kindSeq(6);
    const swK = rng.range(0.012, 0.03);
    grid([4, 3], [3, 3], [4, 2], [5, 3]).forEach(([x, y, s], k) => {
      const L = s * 0.32 * jit(), col = (k + coff) % 2 ? ink : c(k + coff), sw = s * swK, kind = kindOf(k);
      const push0 = out.push.bind(out);
      const out2 = { push: (svg) => push0(rot(x, y, svg)) };
      const head = (hx, hy, a) => `<path d="M${fx(hx + Math.cos(a + 2.6) * s * 0.09)} ${fx(hy + Math.sin(a + 2.6) * s * 0.09)} L${fx(hx)} ${fx(hy)} L${fx(hx + Math.cos(a - 2.6) * s * 0.09)} ${fx(hy + Math.sin(a - 2.6) * s * 0.09)}" fill="none" stroke="${col}" stroke-width="${fx(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`;
      const line = (d) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${fx(sw)}" stroke-linecap="round"/>`;
      if (kind === 0) out2.push(line(`M${fx(x - L)} ${fx(y)} H${fx(x + L)}`) + head(x + L, y, 0));
      else if (kind === 1) out2.push(line(`M${fx(x - L)} ${fx(y + L * 0.5)} Q${fx(x)} ${fx(y - L)} ${fx(x + L)} ${fx(y)}`) + head(x + L, y, 0.5));
      else if (kind === 2) out2.push(line(`M${fx(x - L)} ${fx(y)} C${fx(x - L * 0.2)} ${fx(y - L)} ${fx(x + L * 0.4)} ${fx(y + L)} ${fx(x)} ${fx(y + L * 0.1)} S${fx(x + L * 0.6)} ${fx(y - L * 0.6)} ${fx(x + L)} ${fx(y - L * 0.3)}`) + head(x + L, y - L * 0.3, -0.3));
      else if (kind === 3) out2.push(`<polygon points="${pp([[x - L, y - L * 0.2], [x + L * 0.2, y - L * 0.2], [x + L * 0.2, y - L * 0.5], [x + L, y], [x + L * 0.2, y + L * 0.5], [x + L * 0.2, y + L * 0.2], [x - L, y + L * 0.2]])}" fill="${col}"/>`);
      else if (kind === 4) out2.push(line(`M${fx(x - L * 0.6)} ${fx(y + L * 0.6)} A${fx(L * 0.8)} ${fx(L * 0.8)} 0 1 1 ${fx(x + L * 0.6)} ${fx(y + L * 0.5)}`) + head(x + L * 0.6, y + L * 0.5, 2.2));
      else out2.push(line(`M${fx(x - L)} ${fx(y + L * 0.3)} C${fx(x - L * 0.3)} ${fx(y + L * 0.5)} ${fx(x - L * 0.4)} ${fx(y - L * 0.5)} ${fx(x)} ${fx(y - L * 0.2)} C${fx(x + L * 0.3)} ${fx(y)} ${fx(x + L * 0.2)} ${fx(y - L * 0.5)} ${fx(x + L)} ${fx(y - L * 0.4)}`) + head(x + L, y - L * 0.4, -0.1));
    });
  } else if (st === 'doodles') {
    const kindOf = kindSeq(7);
    const swK = rng.range(0.01, 0.028);
    grid([5, 3], [4, 3], [6, 3], [4, 2]).forEach(([x, y, s], k) => {
      const r = s * 0.25 * jit(), col = c(k + coff), sw = s * swK, kind = kindOf(k);
      const st2 = `fill="none" stroke="${col}" stroke-width="${fx(sw)}" stroke-linecap="round" stroke-linejoin="round"`;
      if (kind === 0) out.push(`<path d="M${fx(x)} ${fx(y - r)} Q${fx(x)} ${fx(y)} ${fx(x + r)} ${fx(y)} Q${fx(x)} ${fx(y)} ${fx(x)} ${fx(y + r)} Q${fx(x)} ${fx(y)} ${fx(x - r)} ${fx(y)} Q${fx(x)} ${fx(y)} ${fx(x)} ${fx(y - r)} Z" fill="${col}"/>`);
      else if (kind === 1) { let d = `M${fx(x - r)} ${fx(y)}`; for (let i = 0; i < 3; i++) d += ` c${fx(r * 0.3)} ${fx(-r * 0.6)} ${fx(r * 0.5)} ${fx(r * 0.6)} ${fx(r * 0.66)} 0`; out.push(`<path d="${d}" ${st2}/>`); }
      else if (kind === 2) out.push(`<path d="M${fx(x)} ${fx(y)} m${fx(-r * 0.1)} 0 a${fx(r * 0.1)} ${fx(r * 0.1)} 0 1 1 ${fx(r * 0.2)} 0 a${fx(r * 0.3)} ${fx(r * 0.3)} 0 1 1 ${fx(-r * 0.5)} 0 a${fx(r * 0.55)} ${fx(r * 0.55)} 0 1 1 ${fx(r * 0.9)} 0" ${st2}/>`);
      else if (kind === 3) out.push(`<path d="${Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `M${fx(x + Math.cos(a) * r * 0.35)} ${fx(y + Math.sin(a) * r * 0.35)} L${fx(x + Math.cos(a) * r)} ${fx(y + Math.sin(a) * r)}`; }).join(' ')}" ${st2}/>`);
      else if (kind === 4) out.push(`<path d="M${fx(x)} ${fx(y + r * 0.8)} C${fx(x - r * 1.4)} ${fx(y - r * 0.1)} ${fx(x - r * 0.6)} ${fx(y - r)} ${fx(x)} ${fx(y - r * 0.3)} C${fx(x + r * 0.6)} ${fx(y - r)} ${fx(x + r * 1.4)} ${fx(y - r * 0.1)} ${fx(x)} ${fx(y + r * 0.8)} Z" ${st2}/>`);
      else if (kind === 5) out.push(`<path d="M${fx(x - r)} ${fx(y + r * 0.2)} L${fx(x - r * 0.3)} ${fx(y - r * 0.5)} L${fx(x + r * 0.1)} ${fx(y + r * 0.2)} L${fx(x + r * 0.6)} ${fx(y - r * 0.5)} L${fx(x + r)} ${fx(y + r * 0.1)}" ${st2}/>`);
      else out.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r * 0.6)}" ${st2} stroke-dasharray="${fx(sw * 0.1)} ${fx(sw * 2)}"/><circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r * 0.25)}" fill="${col}"/>`);
    });
  } else {
    // bursts: starbursts / price stickers / speech flashes
    grid([3, 2], [4, 2], [2, 2], [3, 3]).forEach(([x, y, s], k) => {
      const r = s * 0.38 * rng.range(0.85, 1.05), col = c(k + coff), spikes = rng.int(8, 28), depth = rng.range(0.6, 0.92);
      const p = [];
      for (let i = 0; i < spikes * 2; i++) { const a = (i / (spikes * 2)) * Math.PI * 2; const rr = i % 2 ? r * depth : r; p.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]); }
      out.push(`<polygon points="${pp(p)}" fill="${col}" stroke="${mix(col, '#000000', 0.25)}" stroke-width="${fx(s * 0.006)}" stroke-linejoin="round"/><circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r * depth * 0.78)}" fill="none" stroke="#FFFFFF" stroke-opacity=".8" stroke-width="${fx(s * 0.006)}"/>`);
    });
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bg}"/></g>`) +
    `<g id="Elements">${out.join('')}</g></svg>`;
  return { svg, style: st, palette: pal, info: `${st} · ${pal.label}` };
}
