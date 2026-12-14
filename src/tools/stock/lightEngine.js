// Light effects (Stock Builder v2): lens flares & flare sets (Light Flare),
// spotlight beam cones (Spotlight) and concert stage rigs (Stage FX).
// Built from radial/linear gradients with transparency, so the PNG export
// on a transparent background drops straight onto any design.

import { makeRng, mix, fx } from './stockPalettes.js';

export const FLARE_STYLES = ['lens flare', 'starburst', 'sparkle', 'anamorphic', 'flare set'];
export const SPOT_STYLES = ['single beam', 'beam row', 'crossing beams', 'beam set'];
export const STAGE_STYLES = ['concert rig', 'beam wall', 'top wash', 'laser show'];
export const LIGHT_TINTS = ['random', 'gold', 'white', 'blue', 'purple', 'warm', 'rainbow'];

const TINTS = {
  gold: ['#FFD27A', '#FFB347', '#FFF2C6'],
  white: ['#FFFFFF', '#DCEBFF', '#F4F7FF'],
  blue: ['#5AA9FF', '#2D6BFF', '#B9DCFF'],
  purple: ['#B26BFF', '#7A3CFF', '#F08CFF'],
  warm: ['#FF8A3D', '#FFC46B', '#FF5E5E'],
  rainbow: ['#FF4D6D', '#FFD23F', '#3BCEAC', '#4D8BFF', '#B26BFF'],
};

let gid = 0;
const id = (p) => `${p}${gid++}`;

function glow(defs, cx, cy, r, color, a = 1, ry = r, rot = 0) {
  const g = id('g');
  defs.push(`<radialGradient id="${g}"><stop offset="0" stop-color="#FFFFFF" stop-opacity="${a}"/><stop offset=".12" stop-color="${color}" stop-opacity="${fx(a * 85) / 100}"/><stop offset=".45" stop-color="${color}" stop-opacity="${fx(a * 22) / 100}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`);
  return `<ellipse cx="${fx(cx)}" cy="${fx(cy)}" rx="${fx(r)}" ry="${fx(ry)}" fill="url(#${g})"${rot ? ` transform="rotate(${fx(rot)} ${fx(cx)} ${fx(cy)})"` : ''}/>`;
}

// Thin tapered ray from the centre (a long diamond with a fading gradient).
function ray(defs, cx, cy, len, w, ang, color, a) {
  const g = id('r');
  defs.push(`<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="${a}"/><stop offset=".3" stop-color="${color}" stop-opacity="${fx(a * 60) / 100}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`);
  return `<path d="M0 0 L${fx(len * 0.1)} ${fx(-w / 2)} L${fx(len)} 0 L${fx(len * 0.1)} ${fx(w / 2)} Z" fill="url(#${g})" transform="translate(${fx(cx)} ${fx(cy)}) rotate(${fx(ang)})"/>`;
}

function flare(rng, defs, kind, cx, cy, S, cols, W, H) {
  const c = cols[0], c2 = cols[1 % cols.length], c3 = cols[2 % cols.length];
  const out = [];
  if (kind === 'starburst' || kind === 'lens flare') {
    out.push(glow(defs, cx, cy, S * 0.55, c, 0.75));
    const n = kind === 'starburst' ? rng.int(10, 16) : rng.int(4, 6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 360 + rng.range(-8, 8);
      out.push(ray(defs, cx, cy, S * rng.range(0.6, 1.2), S * rng.range(0.012, 0.03), a, c2, rng.range(0.6, 1)));
    }
    out.push(glow(defs, cx, cy, S * 0.12, '#FFFFFF', 1));
    if (kind === 'lens flare') {
      // Ghosts along the line through the centre of the frame.
      const vx = W / 2 - cx, vy = H / 2 - cy;
      for (let i = 0; i < 6; i++) {
        const t = rng.range(0.4, 2);
        const r = S * rng.range(0.03, 0.12);
        const g = id('o');
        const col = rng.pick(cols);
        defs.push(`<radialGradient id="${g}"><stop offset="0" stop-color="${col}" stop-opacity=".05"/><stop offset=".8" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`);
        out.push(`<circle cx="${fx(cx + vx * t)}" cy="${fx(cy + vy * t)}" r="${fx(r)}" fill="url(#${g})"/>`);
      }
      out.push(`<circle cx="${fx(cx)}" cy="${fx(cy)}" r="${fx(S * 0.32)}" fill="none" stroke="${c3}" stroke-opacity=".18" stroke-width="${fx(S * 0.012)}"/>`);
    }
  } else if (kind === 'sparkle') {
    out.push(glow(defs, cx, cy, S * 0.4, c, 0.7));
    [0, 90, 180, 270].forEach((a) => out.push(ray(defs, cx, cy, S * 0.9, S * 0.05, a, c2, 1)));
    [45, 135, 225, 315].forEach((a) => out.push(ray(defs, cx, cy, S * 0.4, S * 0.025, a, c2, 0.7)));
    out.push(glow(defs, cx, cy, S * 0.1, '#FFFFFF', 1));
  } else {
    // anamorphic: long horizontal streak.
    out.push(glow(defs, cx, cy, S * 1.6, c2, 0.55, S * 0.035));
    out.push(glow(defs, cx, cy, S * 0.9, c, 0.8, S * 0.012));
    out.push(glow(defs, cx, cy, S * 0.35, c, 0.6));
    out.push(glow(defs, cx, cy, S * 0.09, '#FFFFFF', 1));
  }
  return out.join('');
}

// Beam cone from a lamp at (x0,y0) to a floor point (x1,y1).
function beam(defs, x0, y0, x1, y1, spread, color, a, floor = true) {
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const len = Math.hypot(x1 - x0, y1 - y0);
  const g = id('b');
  defs.push(`<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="${a}"/><stop offset=".15" stop-color="${color}" stop-opacity="${fx(a * 55) / 100}"/><stop offset="1" stop-color="${color}" stop-opacity="${fx(a * 8) / 100}"/></linearGradient>`);
  const hw = len * Math.tan(spread);
  const out = [`<path d="M0 ${fx(-len * 0.006)} L${fx(len)} ${fx(-hw)} L${fx(len)} ${fx(hw)} L0 ${fx(len * 0.006)} Z" fill="url(#${g})" transform="translate(${fx(x0)} ${fx(y0)}) rotate(${fx((ang * 180) / Math.PI)})"/>`];
  if (floor) out.push(glow(defs, x1, y1, hw * 1.1, color, a * 0.7, hw * 0.22));
  out.push(glow(defs, x0, y0, len * 0.035, color, 1));
  return out.join('');
}

function tint(rng, t) {
  const k = TINTS[t] ? t : rng.pick(Object.keys(TINTS));
  return { key: k, cols: TINTS[k] };
}

export function buildLight({ width: W, height: H, mode = 'flare', style = 'random', tint: tintIn = 'random', background = 'dark', seed }) {
  gid = 0;
  const rng = makeRng(seed);
  const { key, cols } = tint(rng, tintIn);
  const defs = [];
  const out = [];
  const M = Math.min(W, H);
  const list = mode === 'spot' ? SPOT_STYLES : mode === 'stage' ? STAGE_STYLES : FLARE_STYLES;
  const st = list.includes(style) ? style : rng.pick(list);
  let bgFill = '#05060A';

  if (mode === 'flare') {
    if (st === 'flare set') {
      const kinds = ['starburst', 'sparkle', 'anamorphic', 'lens flare', 'sparkle', 'starburst'];
      for (let i = 0; i < 6; i++) {
        const cx = (i % 3 + 0.5) * (W / 3), cy = (Math.floor(i / 3) + 0.5) * (H / 2);
        out.push(flare(rng, defs, kinds[i], cx, cy, M * 0.22, rng.shuffle(cols), W, H));
      }
    } else {
      out.push(flare(rng, defs, st, W * rng.range(0.3, 0.7), H * rng.range(0.3, 0.6), M * 0.6, cols, W, H));
    }
  } else if (mode === 'spot') {
    bgFill = mix('#05060A', cols[0], 0.06);
    const floorY = H * 0.86;
    if (st === 'single beam') {
      // Seed varies: lamp position, aim, cone width, brightness and an
      // optional soft second cone or dust specks in the beam.
      const x0 = W * rng.range(0.2, 0.8);
      const x1 = W / 2 + rng.range(-0.25, 0.25) * W;
      const spread = rng.range(0.1, 0.3);
      out.push(beam(defs, x0, -H * rng.range(0.02, 0.12), x1, floorY, spread, cols[0], rng.range(0.7, 0.95)));
      if (rng.chance(0.4)) out.push(beam(defs, x0, -H * 0.05, x1, floorY, spread * 1.6, cols[1 % cols.length], 0.25, false));
      if (rng.chance(0.5)) {
        for (let k = 0; k < rng.int(20, 50); k++) {
          const t = rng.range(0.15, 1);
          const px = x0 + ((x1 - x0) * t) + (rng.range(-1, 1) * Math.tan(spread) * floorY * t * 0.8);
          out.push(`<circle cx="${fx(px)}" cy="${fx(floorY * t)}" r="${fx(M * rng.range(0.001, 0.004))}" fill="#FFFFFF" fill-opacity="${fx(rng.range(0.2, 0.7))}"/>`);
        }
      }
    } else if (st === 'beam row') {
      const n = rng.int(3, 6);
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * W;
        out.push(beam(defs, x, -H * 0.02, x + rng.range(-0.04, 0.04) * W, floorY, 0.12, cols[i % cols.length], 0.75));
      }
    } else if (st === 'crossing beams') {
      const n = rng.int(4, 7);
      for (let i = 0; i < n; i++) {
        const x0 = ((i + 0.5) / n) * W;
        out.push(beam(defs, x0, -H * 0.02, W - x0 + rng.range(-0.1, 0.1) * W, floorY, 0.07, cols[i % cols.length], 0.6));
      }
    } else {
      // beam set: separate beams for designers to cut out. Seed varies the
      // count, widths, lengths and tilt.
      const n = rng.int(3, 5);
      const widths = rng.shuffle(Array.from({ length: n }, (_, i) => 0.07 + ((i * 0.22) / n)));
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * W;
        const tilt = rng.chance(0.4) ? rng.range(-0.08, 0.08) * W : 0;
        out.push(beam(defs, x, H * rng.range(0.05, 0.15), x + tilt, H * rng.range(0.7, 0.85), widths[i], cols[i % cols.length], rng.range(0.7, 0.9)));
      }
    }
  } else {
    // Stage FX.
    bgFill = mix('#03040A', cols[0], 0.1);
    const floorY = H * 0.82;
    if (st === 'laser show') {
      const sources = [[W * 0.5, floorY], [W * 0.2, floorY], [W * 0.8, floorY]];
      sources.forEach(([sx, sy]) => {
        for (let i = 0; i < 9; i++) {
          const ex = rng.range(-0.2, 1.2) * W, ey = rng.range(-0.1, 0.35) * H;
          const c = rng.pick(cols);
          out.push(`<line x1="${fx(sx)}" y1="${fx(sy)}" x2="${fx(ex)}" y2="${fx(ey)}" stroke="${c}" stroke-opacity=".35" stroke-width="${fx(M * 0.008)}"/><line x1="${fx(sx)}" y1="${fx(sy)}" x2="${fx(ex)}" y2="${fx(ey)}" stroke="#FFFFFF" stroke-opacity=".9" stroke-width="${fx(M * 0.0018)}"/>`);
        }
        out.push(glow(defs, sx, sy, M * 0.06, rng.pick(cols), 1));
      });
    } else {
      const rows = st === 'beam wall' ? 2 : 1;
      // Top wash varies per seed: lamp count, fan-out, cone width, a
      // symmetric or sweeping aim and every-other-lamp dimming.
      const washFan = rng.range(-0.1, 0.45);
      const washSweep = rng.chance(0.35) ? rng.range(-0.3, 0.3) : 0;
      const washSpread = rng.range(0.09, 0.2);
      const washDim = rng.chance(0.4);
      for (let r = 0; r < rows; r++) {
        const n = st === 'top wash' ? rng.int(4, 10) : rng.int(6, 9);
        const y0 = H * (0.04 + r * 0.14);
        for (let i = 0; i < n; i++) {
          const x = ((i + 0.5) / n) * W;
          const tx = st === 'concert rig' ? x + rng.range(-0.25, 0.25) * W
            : st === 'top wash' ? x + (x - W / 2) * washFan + washSweep * W
              : x + (x - W / 2) * 0.25;
          const alpha = st === 'top wash' ? (washDim && i % 2 ? 0.3 : 0.55) : 0.7;
          out.push(beam(defs, x, y0, tx, floorY, st === 'top wash' ? washSpread : 0.06, cols[(i + r) % cols.length], alpha));
        }
        // Truss bar.
        out.push(`<rect x="0" y="${fx(y0 - M * 0.012)}" width="${W}" height="${fx(M * 0.012)}" fill="#1A1C24"/>`);
      }
    }
    // Stage floor with reflection.
    const fg = id('f');
    defs.push(`<linearGradient id="${fg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cols[0]}" stop-opacity=".25"/><stop offset="1" stop-color="#000000" stop-opacity=".9"/></linearGradient>`);
    out.push(`<rect x="0" y="${fx(floorY)}" width="${W}" height="${fx(H - floorY)}" fill="url(#${fg})"/>`);
    // Haze.
    out.push(glow(defs, W / 2, floorY, W * 0.7, cols[0], 0.25, H * 0.25));
  }

  const transparent = background === 'transparent';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>` +
    (transparent ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="${bgFill}"/></g>`) +
    `<g id="Light">${out.join('')}</g></svg>`;
  return { svg, info: `${st} · ${key}${transparent ? ' · transparent' : ''}`, style: st };
}
