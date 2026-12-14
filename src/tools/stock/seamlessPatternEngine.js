// Seamless pattern engine (Stock Builder v2).
// One square tile is designed with toroidal wrap (anything crossing an edge
// is drawn again on the opposite side), then repeated across the canvas.
// The canvas size is snapped to whole tiles when possible, so the file
// itself tiles seamlessly — the thing stock buyers look for in
// "seamless pattern". Output is real vector shapes (no <pattern>/<use>),
// so SVG/EPS open fully editable in Illustrator.

import { makeRng, resolvePalette, fx, luminance, mix } from './stockPalettes.js';

export const STAR_STYLES = ['stars', 'star grid', 'outline stars', 'sparkles', 'confetti'];
export const HEART_STYLES = ['hearts', 'heart grid', 'retro hearts', 'outline hearts'];
export const PATTERN_STYLES = ['boho', 'art deco', 'tropical', 'ikat', 'maze', 'stars', 'star grid', 'outline stars', 'heart grid', 'retro hearts', 'outline hearts', 'wavy lines', 'line geometric', 'memphis', 'terrazzo', 'floral', 'bauhaus', 'polka', 'gingham', 'stripes', 'scallop', 'sparkles', 'hearts', 'confetti', 'leaves'];

const r2 = (v) => fx(v);

// ---- motif painters: return SVG markup centred at (x, y), size s ----------
function star(x, y, r, inner, spikes, rot) {
  const pts = [];
  for (let i = 0; i < spikes * 2; i++) {
    const rr = i % 2 ? r * inner : r;
    const a = rot + (i * Math.PI) / spikes - Math.PI / 2;
    pts.push(`${r2(x + rr * Math.cos(a))},${r2(y + rr * Math.sin(a))}`);
  }
  return pts.join(' ');
}

function sparkle(x, y, r, rot) {
  // 4-point sparkle with concave sides.
  const k = r * 0.18;
  let d = '';
  for (let i = 0; i < 4; i++) {
    const a = rot + (i * Math.PI) / 2;
    const tx = x + r * Math.cos(a), ty = y + r * Math.sin(a);
    const na = a + Math.PI / 2;
    const nx = x + r * Math.cos(na), ny = y + r * Math.sin(na);
    if (i === 0) d += `M${r2(tx)} ${r2(ty)}`;
    d += ` Q${r2(x + k * Math.cos(a + Math.PI / 4))} ${r2(y + k * Math.sin(a + Math.PI / 4))} ${r2(nx)} ${r2(ny)}`;
  }
  return `<path d="${d} Z"`;
}

function heart(x, y, s, rot) {
  const d = `M0 ${r2(s * 0.3)} C${r2(-s * 0.05)} ${r2(s * 0.2)} ${r2(-s * 0.5)} ${r2(-s * 0.05)} ${r2(-s * 0.5)} ${r2(-s * 0.3)} C${r2(-s * 0.5)} ${r2(-s * 0.55)} ${r2(-s * 0.2)} ${r2(-s * 0.62)} 0 ${r2(-s * 0.38)} C${r2(s * 0.2)} ${r2(-s * 0.62)} ${r2(s * 0.5)} ${r2(-s * 0.55)} ${r2(s * 0.5)} ${r2(-s * 0.3)} C${r2(s * 0.5)} ${r2(-s * 0.05)} ${r2(s * 0.05)} ${r2(s * 0.2)} 0 ${r2(s * 0.3)} Z`;
  return `<path transform="translate(${r2(x)} ${r2(y)}) rotate(${r2(rot)})" d="${d}"`;
}

function flower(x, y, s, petals, petalColor, centerColor, rot) {
  const out = [];
  for (let i = 0; i < petals; i++) {
    const a = rot + (i * 360) / petals;
    out.push(`<ellipse cx="0" cy="${r2(-s * 0.32)}" rx="${r2(s * 0.17)}" ry="${r2(s * 0.3)}" fill="${petalColor}" transform="translate(${r2(x)} ${r2(y)}) rotate(${r2(a)})"/>`);
  }
  out.push(`<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(s * 0.17)}" fill="${centerColor}"/>`);
  return out.join('');
}

function leaf(x, y, s, rot, color, vein) {
  const d = `M0 ${r2(-s * 0.5)} C${r2(s * 0.32)} ${r2(-s * 0.25)} ${r2(s * 0.32)} ${r2(s * 0.25)} 0 ${r2(s * 0.5)} C${r2(-s * 0.32)} ${r2(s * 0.25)} ${r2(-s * 0.32)} ${r2(-s * 0.25)} 0 ${r2(-s * 0.5)} Z`;
  return `<g transform="translate(${r2(x)} ${r2(y)}) rotate(${r2(rot)})"><path d="${d}" fill="${color}"/><path d="M0 ${r2(-s * 0.42)} L0 ${r2(s * 0.48)}" stroke="${vein}" stroke-width="${r2(s * 0.035)}" fill="none" stroke-linecap="round"/></g>`;
}

function chip(rng, x, y, s) {
  const n = rng.int(5, 7);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const r = s * rng.range(0.55, 1);
    pts.push(`${r2(x + r * Math.cos(a))},${r2(y + r * Math.sin(a))}`);
  }
  return `<polygon points="${pts.join(' ')}"`;
}

// Scatter points in a T×T torus with a minimum toroidal distance.
function scatter(rng, T, count, minD) {
  const pts = [];
  let tries = 0;
  while (pts.length < count && tries < count * 60) {
    tries++;
    const p = [rng.range(0, T), rng.range(0, T)];
    const ok = pts.every(([x, y]) => {
      let dx = Math.abs(x - p[0]); dx = Math.min(dx, T - dx);
      let dy = Math.abs(y - p[1]); dy = Math.min(dy, T - dy);
      return dx * dx + dy * dy >= minD * minD;
    });
    if (ok) pts.push(p);
  }
  return pts;
}

// Draw `fn(x, y)` at a point and at its wrapped copies when near an edge.
function wrapped(T, x, y, reach, fn) {
  const out = [];
  for (const dx of [-T, 0, T]) {
    for (const dy of [-T, 0, T]) {
      const X = x + dx, Y = y + dy;
      if (X + reach < 0 || X - reach > T || Y + reach < 0 || Y - reach > T) continue;
      out.push(fn(X, Y));
    }
  }
  return out.join('');
}

function tileContent(st, rng, T, pal) {
  const ink = pal.colors.slice(1);
  const bg = pal.colors[0];
  const dark = luminance(bg) < 0.4;
  const parts = [];
  const P = () => rng.pick(ink);

  if (st === 'art deco') {
    // Fan / shell motif with gold lines, rows offset (classic deco repeat).
    // Seed varies: fans per tile, ring count, fan direction, line weight,
    // optional filled core and sun rays.
    const k = rng.pick([2, 3, 4]), sz = T / k;
    const gold = ink.find((c) => luminance(c) > 0.5) || '#D4AF37';
    const rings = rng.int(2, 5);
    const flip = rng.chance(0.5);
    const sweep = flip ? 0 : 1;
    const sw = sz * rng.range(0.018, 0.04);
    const core = rng.chance(0.45);
    const rays = rng.chance(0.4) ? rng.int(5, 9) : 0;
    const fills = rng.chance(0.35);
    for (let row = 0; row <= k * 2; row++) {
      for (let col = -1; col <= k; col++) {
        const x = col * sz + (row % 2 ? sz / 2 : 0) + sz / 2, y = (flip ? row + 1 : row) * sz / 2;
        parts.push(`<path d="M${r2(x - sz / 2)} ${r2(y)} A${r2(sz / 2)} ${r2(sz / 2)} 0 0 ${sweep} ${r2(x + sz / 2)} ${r2(y)} Z" fill="${fills ? mix(bg, gold, 0.12) : bg}"/>`);
        for (let q = 0; q < rings; q++) {
          const f = 0.5 - (q * (0.4 / rings));
          parts.push(`<path d="M${r2(x - sz * f)} ${r2(y)} A${r2(sz * f)} ${r2(sz * f)} 0 0 ${sweep} ${r2(x + sz * f)} ${r2(y)}" fill="none" stroke="${gold}" stroke-width="${r2(sw)}"/>`);
        }
        const dir = flip ? 1 : -1;
        for (let q = 1; q < rays; q++) {
          const a = (q / rays) * Math.PI;
          parts.push(`<line x1="${r2(x)}" y1="${r2(y)}" x2="${r2(x + Math.cos(a) * sz * 0.5)}" y2="${r2(y + (dir * Math.sin(a) * sz * 0.5))}" stroke="${gold}" stroke-width="${r2(sw * 0.7)}"/>`);
        }
        if (core) parts.push(`<path d="M${r2(x - sz * 0.1)} ${r2(y)} A${r2(sz * 0.1)} ${r2(sz * 0.1)} 0 0 ${sweep} ${r2(x + sz * 0.1)} ${r2(y)} Z" fill="${gold}"/>`);
      }
    }
  } else if (st === 'ikat') {
    // Seed varies: motifs per tile, layer count, diamond proportions,
    // jagged-edge strength and a half-drop offset.
    const k = rng.pick([1, 2, 3]), sz = T / k;
    const cs = rng.shuffle(ink).slice(0, 2);
    const layers = rng.int(2, 5);
    const fs = Array.from({ length: layers }, (_, n) => 1 - (n / layers));
    const wk = rng.range(0.3, 0.48);
    const hk = rng.range(0.38, 0.5);
    const jagK = rng.range(0, 0.07);
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
      const x = i * sz + sz / 2, y = j * sz + sz / 2;
      fs.forEach((f, n) => {
        const w = sz * wk * f, h = sz * hk * f;
        const jag = sz * jagK;
        parts.push(`<polygon points="${r2(x)},${r2(y - h)} ${r2(x + w * 0.5 + jag)},${r2(y - h * 0.5)} ${r2(x + w)},${r2(y)} ${r2(x + w * 0.5 - jag)},${r2(y + h * 0.5)} ${r2(x)},${r2(y + h)} ${r2(x - w * 0.5 + jag)},${r2(y + h * 0.5)} ${r2(x - w)},${r2(y)} ${r2(x - w * 0.5 - jag)},${r2(y - h * 0.5)}" fill="${n % 2 ? bg : cs[(i + j + n) % 2]}"/>`);
      });
    }
  } else if (st === 'maze') {
    // Truchet quarter-arc maze lines.
    const k = 6, sz = T / k;
    const c = ink[ink.length - 1 - rng.int(0, 1)];
    let d = '';
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
      const x = i * sz, y = j * sz, h = sz / 2;
      d += rng.chance(0.5)
        ? `M${r2(x + h)} ${r2(y)} A${r2(h)} ${r2(h)} 0 0 1 ${r2(x)} ${r2(y + h)} M${r2(x + sz)} ${r2(y + h)} A${r2(h)} ${r2(h)} 0 0 0 ${r2(x + h)} ${r2(y + sz)} `
        : `M${r2(x + h)} ${r2(y)} A${r2(h)} ${r2(h)} 0 0 0 ${r2(x + sz)} ${r2(y + h)} M${r2(x)} ${r2(y + h)} A${r2(h)} ${r2(h)} 0 0 1 ${r2(x + h)} ${r2(y + sz)} `;
    }
    parts.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${r2(sz * 0.14)}" stroke-linecap="round"/>`);
  } else if (st === 'star grid' || st === 'heart grid') {
    // Classic half-drop grid of one motif in two sizes.
    // Seed varies: grid size, star points / sharpness, motif sizes,
    // tilt, outline vs fill and the small in-between motif.
    const k = rng.pick([1, 2, 3]);
    const s = T / k;
    const c1 = P();
    let c2 = P();
    if (c2 === c1 && ink.length > 1) c2 = ink[(ink.indexOf(c1) + 1) % ink.length];
    const spikes = rng.pick([4, 5, 5, 6, 8]);
    const inner = rng.range(0.32, 0.55);
    const bigK = rng.range(0.24, 0.36);
    const smallK = bigK * rng.range(0.35, 0.6);
    const tilt = rng.chance(0.5) ? 0 : rng.range(-25, 25);
    const outline = rng.chance(0.3);
    const smallKind = rng.int(0, 2); // 0 same motif, 1 dot, 2 none
    const paint = (c, w) => (outline ? `fill="none" stroke="${c}" stroke-width="${r2(w)}" stroke-linejoin="round"` : `fill="${c}"`);
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) {
        const big = [i * s + s / 2, j * s + s / 2];
        const small = [i * s, j * s];
        if (st === 'star grid') {
          parts.push(`<polygon points="${star(big[0], big[1], s * bigK, inner, spikes, (tilt * Math.PI) / 180)}" ${paint(c1, s * 0.03)}/>`);
          if (smallKind === 0) parts.push(wrapped(T, small[0], small[1], s * 0.2, (X, Y) => `<polygon points="${star(X, Y, s * smallK, inner, spikes, (tilt * Math.PI) / 180)}" ${paint(c2, s * 0.02)}/>`));
        } else {
          parts.push(`${heart(big[0], big[1], s * bigK * 1.9, tilt)} ${paint(c1, s * 0.03)}/>`);
          if (smallKind === 0) parts.push(wrapped(T, small[0], small[1], s * 0.25, (X, Y) => `${heart(X, Y, s * smallK * 1.9, -tilt)} ${paint(c2, s * 0.02)}/>`));
        }
        if (smallKind === 1) parts.push(wrapped(T, small[0], small[1], s * 0.1, (X, Y) => `<circle cx="${r2(X)}" cy="${r2(Y)}" r="${r2(s * smallK * 0.35)}" fill="${c2}"/>`));
      }
    }
  } else if (st === 'retro hearts') {
    // Concentric hearts on a grid — the 70s groovy look.
    // Seed varies: hearts per tile, ring count, size, tilt and a
    // checkerboard flip of alternate hearts.
    const k = rng.pick([1, 2, 3]);
    const s = T / k;
    const cs = rng.shuffle(ink).slice(0, 3);
    const rings = rng.int(3, 6);
    const size = rng.range(0.78, 0.98);
    const tilt = rng.chance(0.5) ? 0 : rng.range(-18, 18);
    const flipAlt = rng.chance(0.4);
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) {
        const cx = i * s + s / 2, cy = j * s + s / 2 + s * 0.05;
        const rot = flipAlt && (i + j) % 2 ? 180 + tilt : tilt;
        for (let n = 0; n < rings; n++) {
          const f = 1 - (n / rings);
          parts.push(`${heart(cx, cy, s * size * f, rot)} fill="${n % 2 ? bg : cs[(i + j + (n >> 1)) % cs.length]}"/>`);
        }
      }
    }
  } else if (st === 'wavy lines') {
    // Op-art wavy stroke lines; whole sine periods per tile keep the wrap.
    const k = rng.pick([6, 8, 10]);
    const gap = T / k;
    const amp = gap * rng.range(0.6, 1.4);
    const per = rng.pick([1, 2]);
    const sw = gap * rng.range(0.28, 0.45);
    const c = ink[ink.length - 1 - rng.int(0, 1)];
    for (let i = -1; i <= k; i++) {
      let d = '';
      for (let s = 0; s <= 48; s++) {
        const x = (s / 48) * T;
        const y = i * gap + amp * Math.sin((x / T) * Math.PI * 2 * per);
        d += `${s ? ' L' : 'M'}${r2(x)} ${r2(y)}`;
      }
      parts.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${r2(sw)}" stroke-linecap="butt"/>`);
    }
  } else if (st === 'line geometric') {
    // Isometric cube / chevron line art on a k×k grid.
    // Seed varies: grid size, line weight and one of five line motifs.
    const k = rng.pick([2, 3, 4]);
    const s = T / k;
    const c = ink[ink.length - 1 - rng.int(0, 1)];
    const sw = r2(s * rng.range(0.035, 0.08));
    const motif = rng.int(0, 4);
    const cube = motif === 0;
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) {
        const x = i * s, y = j * s;
        if (motif === 2) {
          // Diamond lattice with an inner diamond.
          parts.push(`<path d="M${r2(x + s / 2)} ${r2(y)} L${r2(x + s)} ${r2(y + s / 2)} L${r2(x + s / 2)} ${r2(y + s)} L${r2(x)} ${r2(y + s / 2)} Z M${r2(x + s / 2)} ${r2(y + s * 0.25)} L${r2(x + s * 0.75)} ${r2(y + s / 2)} L${r2(x + s / 2)} ${r2(y + s * 0.75)} L${r2(x + s * 0.25)} ${r2(y + s / 2)} Z" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linejoin="round"/>`);
          continue;
        }
        if (motif === 3) {
          // Concentric squares.
          parts.push([0.42, 0.28, 0.14].map((f) => `<rect x="${r2(x + s / 2 - s * f)}" y="${r2(y + s / 2 - s * f)}" width="${r2(s * f * 2)}" height="${r2(s * f * 2)}" fill="none" stroke="${c}" stroke-width="${sw}"/>`).join(''));
          continue;
        }
        if (motif === 4) {
          // Quarter-circle arcs (alternating corners).
          const flip = (i + j) % 2;
          parts.push(`<path d="${flip ? `M${r2(x)} ${r2(y + s * 0.5)} A${r2(s * 0.5)} ${r2(s * 0.5)} 0 0 0 ${r2(x + s * 0.5)} ${r2(y)} M${r2(x + s * 0.5)} ${r2(y + s)} A${r2(s * 0.5)} ${r2(s * 0.5)} 0 0 1 ${r2(x + s)} ${r2(y + s * 0.5)}` : `M${r2(x + s * 0.5)} ${r2(y)} A${r2(s * 0.5)} ${r2(s * 0.5)} 0 0 0 ${r2(x + s)} ${r2(y + s * 0.5)} M${r2(x)} ${r2(y + s * 0.5)} A${r2(s * 0.5)} ${r2(s * 0.5)} 0 0 1 ${r2(x + s * 0.5)} ${r2(y + s)}`}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`);
          continue;
        }
        parts.push(cube
          ? `<path d="M${r2(x + s / 2)} ${r2(y)} L${r2(x + s)} ${r2(y + s / 4)} L${r2(x + s)} ${r2(y + s * 0.75)} L${r2(x + s / 2)} ${r2(y + s)} L${r2(x)} ${r2(y + s * 0.75)} L${r2(x)} ${r2(y + s / 4)} Z M${r2(x)} ${r2(y + s / 4)} L${r2(x + s / 2)} ${r2(y + s / 2)} L${r2(x + s)} ${r2(y + s / 4)} M${r2(x + s / 2)} ${r2(y + s / 2)} L${r2(x + s / 2)} ${r2(y + s)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linejoin="round"/>`
          : `<path d="M${r2(x)} ${r2(y + s * 0.2)} L${r2(x + s / 2)} ${r2(y + s * 0.55)} L${r2(x + s)} ${r2(y + s * 0.2)} M${r2(x)} ${r2(y + s * 0.55)} L${r2(x + s / 2)} ${r2(y + s * 0.9)} L${r2(x + s)} ${r2(y + s * 0.55)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="square"/>`);
      }
    }
  } else if (st === 'polka') {
    const r = T * rng.range(0.07, 0.12);
    const c = P();
    const c2 = rng.chance(0.5) ? P() : c;
    [[T * 0.25, T * 0.25, c], [T * 0.75, T * 0.75, c2]].forEach(([x, y, col]) => parts.push(`<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r)}" fill="${col}"/>`));
  } else if (st === 'gingham') {
    // Seed varies: checks per tile, band width, plain / tartan overlay.
    const c = P();
    const m = rng.pick([1, 2, 3]);
    const cell = T / m;
    const band = cell * rng.range(0.35, 0.6);
    const light = mix(bg, c, rng.range(0.35, 0.55));
    for (let i = 0; i < m; i++) {
      parts.push(`<rect x="${r2(i * cell)}" y="0" width="${r2(band)}" height="${r2(T)}" fill="${light}"/>`);
      parts.push(`<rect x="0" y="${r2(i * cell)}" width="${r2(T)}" height="${r2(band)}" fill="${light}"/>`);
    }
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) parts.push(`<rect x="${r2(i * cell)}" y="${r2(j * cell)}" width="${r2(band)}" height="${r2(band)}" fill="${c}"/>`);
    if (rng.chance(0.4)) {
      // Tartan-style thin lines through the open squares.
      const lc = P();
      const lw = cell * 0.04;
      for (let i = 0; i < m; i++) {
        const o = i * cell + band + ((cell - band) / 2);
        parts.push(`<rect x="${r2(o - lw / 2)}" y="0" width="${r2(lw)}" height="${r2(T)}" fill="${lc}"/>`);
        parts.push(`<rect x="0" y="${r2(o - lw / 2)}" width="${r2(T)}" height="${r2(lw)}" fill="${lc}"/>`);
      }
    }
  } else if (st === 'stripes') {
    // Diagonal 45° stripes; every band is also drawn one tile left/right
    // so the wrap is exact.
    const k = rng.pick([2, 4]);
    const w = T / k;
    const half = w * rng.range(0.35, 0.55);
    const cs = [P(), P()];
    for (let i = 0; i < k; i++) {
      for (const m of [-1, 0, 1]) {
        const o = i * w + m * T;
        parts.push(`<polygon points="${r2(o)},0 ${r2(o + half)},0 ${r2(o + half + T)},${r2(T)} ${r2(o + T)},${r2(T)}" fill="${cs[i % 2]}"/>`);
      }
    }
  } else if (st === 'scallop') {
    // Fish-scale: overlapping circles, each lower row drawn on top.
    // Seed varies: scale size, ring count, colour rhythm and an optional
    // outline-only look.
    const m = rng.pick([1, 2, 3]);
    const s = T / m;
    const cs = rng.shuffle(ink).slice(0, rng.int(2, 3));
    const rings = rng.int(1, 4);
    const outline = rng.chance(0.3);
    // Colour accents keyed by (row, column within the tile) so the wrapped
    // copy at the tile edge gets the same colour (no seam).
    const accent = Array.from({ length: m * 2 }, () => Array.from({ length: m }, () => (rng.chance(0.15) ? 1 : 0)));
    for (let row = 0; row < m * 2; row++) {
      const y = row * s / 2 + s / 2;
      for (let col = -1; col <= m; col++) {
        const x = col * s + (row % 2 ? s / 2 : 0) + s / 2;
        const c = cs[(row + accent[row][((col % m) + m) % m]) % cs.length];
        if (outline) {
          parts.push(`<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(s / 2)}" fill="${bg}" stroke="${c}" stroke-width="${r2(s * 0.04)}"/>`);
        } else {
          parts.push(`<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(s / 2)}" fill="${c}"/>`);
        }
        for (let q = 1; q <= rings; q++) {
          const f = 0.5 - (q * (0.42 / (rings + 1)));
          parts.push(outline
            ? `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(s * f)}" fill="none" stroke="${c}" stroke-width="${r2(s * 0.025)}"/>`
            : `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(s * f)}" fill="${mix(c, bg, q / (rings + 1))}"/>`);
        }
      }
    }
  } else if (st === 'bauhaus') {
    // Truchet-style grid of quarter / half circles and squares.
    const k = 2;
    const s = T / k;
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) {
        const x = i * s, y = j * s;
        const cellBg = P();
        let fg = P();
        if (fg === cellBg) fg = bg;
        parts.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(s)}" height="${r2(s)}" fill="${cellBg}"/>`);
        const kind = rng.int(0, 3);
        const corner = rng.int(0, 3);
        const cx = x + (corner % 2) * s, cy = y + (corner > 1 ? s : 0);
        if (kind === 0) {
          const sx = corner % 2 ? -1 : 1, sy = corner > 1 ? -1 : 1;
          parts.push(`<path d="M${r2(cx)} ${r2(cy)} L${r2(cx + sx * s)} ${r2(cy)} A${r2(s)} ${r2(s)} 0 0 ${sx * sy > 0 ? 1 : 0} ${r2(cx)} ${r2(cy + sy * s)} Z" fill="${fg}"/>`);
        } else if (kind === 1) {
          parts.push(`<circle cx="${r2(x + s / 2)}" cy="${r2(y + s / 2)}" r="${r2(s * 0.32)}" fill="${fg}"/>`);
        } else if (kind === 2) {
          const vert = rng.chance(0.5);
          parts.push(vert
            ? `<path d="M${r2(x + s / 2)} ${r2(y)} A${r2(s / 2)} ${r2(s / 2)} 0 0 1 ${r2(x + s / 2)} ${r2(y + s)} Z" fill="${fg}"/>`
            : `<path d="M${r2(x)} ${r2(y + s / 2)} A${r2(s / 2)} ${r2(s / 2)} 0 0 1 ${r2(x + s)} ${r2(y + s / 2)} Z" fill="${fg}"/>`);
        } else {
          parts.push(`<polygon points="${r2(x)},${r2(y + s)} ${r2(x + s)},${r2(y + s)} ${r2(x + (corner % 2 ? s : 0))},${r2(y)}" fill="${fg}"/>`);
        }
      }
    }
  } else {
    // Scattered motif styles.
    const density = { boho: 9, tropical: 7, stars: 14, 'outline stars': 12, 'outline hearts': 9, memphis: 14, terrazzo: 24, floral: 7, sparkles: 10, hearts: 8, confetti: 22, leaves: 11 }[st] || 12;
    const sizeK = { boho: 0.16, tropical: 0.24, stars: 0.1, 'outline stars': 0.11, 'outline hearts': 0.16, memphis: 0.1, terrazzo: 0.06, floral: 0.2, sparkles: 0.13, hearts: 0.18, confetti: 0.05, leaves: 0.2 }[st] || 0.1;
    const pts = scatter(rng, T, density, T * sizeK * 1.9);
    // Floral: leaves fill the gaps between flowers.
    if (st === 'floral') {
      scatter(rng, T, 10, T * 0.12).forEach(([x, y]) => {
        const s = T * rng.range(0.08, 0.12);
        const c = mix(ink[ink.length - 1], dark ? '#FFFFFF' : '#2F5D3A', 0.45);
        const lr = rng.range(0, 360);
        parts.push(wrapped(T, x, y, s, (X, Y) => leaf(X, Y, s, lr, c, mix(c, bg, 0.4))));
      });
    }
    pts.forEach(([x, y]) => {
      const s = T * sizeK * rng.range(0.75, 1.25);
      const c = P();
      const rot = rng.range(0, 360);
      let fn;
      if (st === 'memphis') {
        const kind = rng.int(0, 5);
        const sw = r2(s * 0.22);
        if (kind === 0) fn = (X, Y) => `<circle cx="${r2(X)}" cy="${r2(Y)}" r="${r2(s * 0.5)}" fill="${c}"/>`;
        else if (kind === 1) fn = (X, Y) => `<circle cx="${r2(X)}" cy="${r2(Y)}" r="${r2(s * 0.5)}" fill="none" stroke="${c}" stroke-width="${sw}"/>`;
        else if (kind === 2) fn = (X, Y) => `<polygon points="${star(X, Y, s * 0.65, 0.999, 3, (rot * Math.PI) / 180)}" fill="${c}"/>`;
        else if (kind === 3) fn = (X, Y) => `<path transform="translate(${r2(X)} ${r2(Y)}) rotate(${r2(rot)})" d="M${r2(-s)} 0 Q${r2(-s / 2)} ${r2(-s / 2)} 0 0 T${r2(s)} 0" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`;
        else if (kind === 4) fn = (X, Y) => `<path transform="translate(${r2(X)} ${r2(Y)}) rotate(${r2(rot)})" d="M${r2(-s * 0.5)} 0 L${r2(s * 0.5)} 0 M0 ${r2(-s * 0.5)} L0 ${r2(s * 0.5)}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`;
        else fn = (X, Y) => `<path transform="translate(${r2(X)} ${r2(Y)}) rotate(${r2(rot)})" d="M${r2(-s)} ${r2(s * 0.2)} L${r2(-s * 0.5)} ${r2(-s * 0.2)} L0 ${r2(s * 0.2)} L${r2(s * 0.5)} ${r2(-s * 0.2)} L${r2(s)} ${r2(s * 0.2)}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
      } else if (st === 'terrazzo') {
        const pc = chip(rng, 0, 0, s);
        fn = (X, Y) => `<g transform="translate(${r2(X)} ${r2(Y)})">${pc} fill="${c}"/></g>`;
      } else if (st === 'floral') {
        const petals = rng.int(5, 8);
        let center = rng.pick(ink);
        if (center === c) center = bg;
        fn = (X, Y) => flower(X, Y, s, petals, c, center, rot);
      } else if (st === 'sparkles') {
        const r = s * (rng.chance(0.3) ? 0.4 : 0.6);
        fn = rng.chance(0.25)
          ? (X, Y) => `<circle cx="${r2(X)}" cy="${r2(Y)}" r="${r2(s * 0.1)}" fill="${c}"/>`
          : (X, Y) => `${sparkle(X, Y, r, 0)} fill="${c}"/>`;
      } else if (st === 'boho') {
        const earth = ['#C96F4A', '#E3B587', '#7D8F69', '#B5651D', '#8C5A3C'];
        const kind = rng.int(0, 2);
        const cs2 = rng.shuffle(earth);
        fn = kind === 0
          ? (X, Y) => [1, 0.7, 0.4].map((f, n) => `<path d="M${r2(X - s * f)} ${r2(Y + s * 0.4)} A${r2(s * f)} ${r2(s * f)} 0 0 1 ${r2(X + s * f)} ${r2(Y + s * 0.4)}" fill="none" stroke="${cs2[n]}" stroke-width="${r2(s * 0.24)}"/>`).join('')
          : kind === 1
            ? (X, Y) => `<circle cx="${r2(X)}" cy="${r2(Y)}" r="${r2(s * 0.4)}" fill="${cs2[0]}"/>` + Array.from({ length: 10 }, (_, q) => { const a = (q / 10) * Math.PI * 2; return `<line x1="${r2(X + s * 0.55 * Math.cos(a))}" y1="${r2(Y + s * 0.55 * Math.sin(a))}" x2="${r2(X + s * 0.85 * Math.cos(a))}" y2="${r2(Y + s * 0.85 * Math.sin(a))}" stroke="${cs2[0]}" stroke-width="${r2(s * 0.08)}" stroke-linecap="round"/>`; }).join('')
            : (X, Y) => `<path d="M${r2(X - s * 0.6)} ${r2(Y + s * 0.6)} V${r2(Y)} A${r2(s * 0.6)} ${r2(s * 0.6)} 0 0 1 ${r2(X + s * 0.6)} ${r2(Y)} V${r2(Y + s * 0.6)} Z" fill="${cs2[1]}"/>`;
      } else if (st === 'tropical') {
        const green = mix(rng.pick(['#2D6A4F', '#40916C', '#1B4332', '#52B788']), c, 0.15);
        const lr = rot;
        // Monstera-style leaf: big blade with slits cut in the bg colour.
        fn = (X, Y) => `<g transform="translate(${r2(X)} ${r2(Y)}) rotate(${r2(lr)})"><path d="M0 ${r2(-s)} C${r2(s * 0.9)} ${r2(-s * 0.8)} ${r2(s * 0.9)} ${r2(s * 0.6)} 0 ${r2(s)} C${r2(-s * 0.9)} ${r2(s * 0.6)} ${r2(-s * 0.9)} ${r2(-s * 0.8)} 0 ${r2(-s)} Z" fill="${green}"/>` +
          [-0.5, -0.15, 0.2, 0.55].map((t) => `<path d="M${r2(s * 0.15)} ${r2(s * t)} L${r2(s * 0.85)} ${r2(s * (t - 0.15))} M${r2(-s * 0.15)} ${r2(s * t)} L${r2(-s * 0.85)} ${r2(s * (t - 0.15))}" stroke="${bg}" stroke-width="${r2(s * 0.07)}"/>`).join('') +
          `<path d="M0 ${r2(-s * 0.9)} V${r2(s * 1.1)}" stroke="${mix(green, '#000', 0.25)}" stroke-width="${r2(s * 0.05)}"/></g>`;
      } else if (st === 'stars' || st === 'outline stars') {
        const r = s * (rng.chance(0.35) ? 0.45 : 0.7);
        const ol = st === 'outline stars';
        fn = (X, Y) => `<polygon points="${star(X, Y, r, 0.42, 5, (rot * Math.PI) / 180)}" ${ol ? `fill="none" stroke="${c}" stroke-width="${r2(r * 0.12)}" stroke-linejoin="round"` : `fill="${c}"`}/>`;
      } else if (st === 'outline hearts') {
        const tilt = rng.range(-25, 25);
        fn = (X, Y) => `${heart(X, Y, s, tilt)} fill="none" stroke="${c}" stroke-width="${r2(s * 0.06)}"/>`;
      } else if (st === 'hearts') {
        const tilt = rng.range(-25, 25);
        fn = (X, Y) => `${heart(X, Y, s, tilt)} fill="${c}"/>`;
      } else if (st === 'confetti') {
        const kind = rng.int(0, 2);
        fn = kind === 0
          ? (X, Y) => `<circle cx="${r2(X)}" cy="${r2(Y)}" r="${r2(s * 0.45)}" fill="${c}"/>`
          : kind === 1
            ? (X, Y) => `<rect x="${r2(X - s * 0.8)}" y="${r2(Y - s * 0.25)}" width="${r2(s * 1.6)}" height="${r2(s * 0.5)}" rx="${r2(s * 0.25)}" fill="${c}" transform="rotate(${r2(rot)} ${r2(X)} ${r2(Y)})"/>`
            : (X, Y) => `<polygon points="${star(X, Y, s * 0.7, 0.999, 3, (rot * Math.PI) / 180)}" fill="${c}"/>`;
      } else {
        const vein = mix(c, bg, 0.5);
        fn = (X, Y) => leaf(X, Y, s, rot, c, vein);
      }
      // Rotation-dependent lambdas captured above keep each copy identical.
      parts.push(wrapped(T, x, y, s * 1.2, fn));
    });
  }
  return parts.join('');
}

// Pick a tile count across so that H is a whole number of tiles too.
function chooseTiles(W, H, target) {
  for (let d = 0; d <= 4; d++) {
    for (const n of [target - d, target + d]) {
      if (n < 2) continue;
      const T = W / n;
      const rows = H / T;
      if (Math.abs(rows - Math.round(rows)) < 1e-6) return { n, T, seamless: true };
    }
  }
  return { n: target, T: W / target, seamless: false };
}

export function buildSeamlessPattern({ width: W, height: H, style = 'random', palette = 'random', scale = 'medium', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const pal = resolvePalette(palette, rng);
  const st = PATTERN_STYLES.includes(style) ? style : rng.pick(PATTERN_STYLES);
  const target = scale === 'large' ? 3 : scale === 'small' ? 9 : 6;
  const { n, T, seamless } = chooseTiles(W, H, target);
  const tile = tileContent(st, rng, T, pal);
  const rows = Math.ceil(H / T);
  const transparent = background === 'transparent';
  const tiles = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < n; i++) tiles.push(`<g transform="translate(${r2(i * T)} ${r2(j * T)})">${tile}</g>`);
  }
  const clip = `<clipPath id="tile_clip"><rect width="${W}" height="${H}"/></clipPath>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs>${clip}</defs>` +
    (transparent ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${pal.colors[0]}"/></g>`) +
    `<g id="Pattern" clip-path="url(#tile_clip)">${tiles.join('')}</g></svg>`;
  return {
    svg,
    seamless,
    info: `${st} · ${pal.label} · ${n}×${rows} tiles of ${Math.round(T)}px${seamless ? ' · seamless' : ''}`,
    palette: pal,
    style: st,
  };
}
