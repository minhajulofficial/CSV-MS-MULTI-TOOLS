// Pure color helpers for the Color Palette tool.
//
// Everything in this module is DOM-free and framework-free so it can be
// unit-tested in plain Node: WCAG contrast, tints/shades, preset palettes,
// copy/export builders (Tailwind, CSS, HEX list, SVG, ASE) and the
// loupe/pixel-picking geometry. The component in src/pages/ToolPalette.jsx
// imports from here; the k-means extraction itself stays in that file,
// untouched.

export function rgbToHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

// Parse '#RRGGBB', 'RRGGBB' or '#RGB' (any case). Returns { r, g, b }
// or null for anything else.
export function hexToRgb(hex) {
  if (typeof hex !== 'string') return null;
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3
    ? clean.split('').map((ch) => ch + ch).join('')
    : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

// Accept { r, g, b }, { hex } or a hex string; anything else -> null.
export function normalizeColor(color) {
  if (!color) return null;
  if (typeof color === 'string') return hexToRgb(color);
  if (typeof color.r === 'number' && typeof color.g === 'number' && typeof color.b === 'number') {
    return {
      r: Math.max(0, Math.min(255, Math.round(color.r))),
      g: Math.max(0, Math.min(255, Math.round(color.g))),
      b: Math.max(0, Math.min(255, Math.round(color.b))),
    };
  }
  if (typeof color.hex === 'string') return hexToRgb(color.hex);
  return null;
}

function colorToHex(color) {
  const rgb = normalizeColor(color);
  return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : null;
}

// WCAG 2.1 relative luminance: linearise each sRGB channel, then weight
// 0.2126 R + 0.7152 G + 0.0722 B. Black -> 0, white -> 1.
export function relativeLuminance(r, g, b) {
  const linear = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

// WCAG contrast ratio between two colors (each { r, g, b }, { hex } or a
// hex string). Identical colors -> 1, black vs white -> 21.
export function contrastRatio(a, b) {
  const ra = normalizeColor(a);
  const rb = normalizeColor(b);
  if (!ra || !rb) return null;
  const la = relativeLuminance(ra.r, ra.g, ra.b);
  const lb = relativeLuminance(rb.r, rb.g, rb.b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

// WCAG 2.1 text thresholds: AA needs 4.5:1 (normal text), AAA needs 7:1.
export function wcagResult(ratio) {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
    return { aa: false, aaa: false };
  }
  return { aa: ratio >= 4.5, aaa: ratio >= 7 };
}

// Tints mix toward white, shades mix toward black, in steps of 16%.
// Returns { tints, shades }, each an array of `steps` uppercase hex
// strings. Tints are lightest-first; shades are darkest-first.
export function tintsAndShades(r, g, b, steps = 5) {
  const tints = [];
  const shades = [];
  for (let step = 1; step <= steps; step += 1) {
    const d = step * 0.16;
    tints.push(rgbToHex(
      r + (255 - r) * d,
      g + (255 - g) * d,
      b + (255 - b) * d,
    ));
    shades.push(rgbToHex(
      r * (1 - d),
      g * (1 - d),
      b * (1 - d),
    ));
  }
  return { tints: tints.reverse(), shades };
}

// Curated preset palettes. Names and hex values are plain palette data
// (verified against the reference file's previewColors lists); the
// taglines, artwork and UI around them are our own.
export const PRESET_PALETTES = [
  {
    id: 'cyberpunk',
    name: 'Cyberpunk Neon',
    colors: ['#00F0FF', '#7000FF', '#FF007A', '#FFE600', '#0B0D19'],
  },
  {
    id: 'sunset',
    name: 'Golden Sunset',
    colors: ['#FFD166', '#FF9F1C', '#E71D36', '#9B1D20', '#2E0818'],
  },
  {
    id: 'nordic',
    name: 'Nordic Forest',
    colors: ['#1B4332', '#2D6A4F', '#52B788', '#B7E4C7', '#1E232A'],
  },
  {
    id: 'pastel',
    name: 'Pastel Dream',
    colors: ['#FFCAD4', '#B5E2FA', '#C5A3FF', '#EDF67D', '#F4F1DE'],
  },
  {
    id: 'editorial',
    name: 'Editorial Earth',
    colors: ['#8B5A2B', '#A0522D', '#556B2F', '#D2B48C', '#2F241D'],
  },
];

// A preset as working-palette entries in the extractor's shape
// ({ r, g, b, pop }), each color an equal share.
export function presetToPalette(preset) {
  const hexes = Array.isArray(preset) ? preset : preset.colors;
  const n = hexes.length || 1;
  return hexes
    .map((hex) => hexToRgb(hex))
    .filter(Boolean)
    .map((rgb) => ({ ...rgb, pop: 1 / n }));
}

// Tailwind color map: { "palette-100": "#...", "palette-200": ... }.
export function paletteToTailwind(colors) {
  const out = {};
  colors.forEach((c, i) => {
    const hex = colorToHex(c);
    if (hex) out[`palette-${(i + 1) * 100}`] = hex;
  });
  return JSON.stringify(out, null, 2);
}

// One uppercase hex per line.
export function paletteToHexList(colors) {
  return colors.map((c) => colorToHex(c)).filter(Boolean).join('\n');
}

// SVG swatch sheet: equal chips in a row with the hex printed under each.
export function paletteToSvg(colors, width = 800, height = 200) {
  const hexes = colors.map((c) => colorToHex(c)).filter(Boolean);
  const n = Math.max(1, hexes.length);
  const chipW = width / n;
  const chipH = height - 40;
  const chips = hexes.map((hex, i) => [
    `  <rect x="${(i * chipW).toFixed(2)}" y="0" width="${chipW.toFixed(2)}" height="${chipH}" fill="${hex}" />`,
    `  <text x="${(i * chipW + chipW / 2).toFixed(2)}" y="${height - 14}" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#111111">${hex}</text>`,
  ].join('\n')).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n`
    + `  <rect width="${width}" height="${height}" fill="#ffffff" />\n`
    + `${chips}\n</svg>\n`;
}

// Adobe Swatch Exchange (.ase), built to the public ASE spec:
// header "ASEF", version 1.0, block count, then one color block per
// swatch — block type 1, UTF-16BE name (length in code units, NUL
// terminated), model "RGB ", three big-endian float32 channels
// (0..1), color type 2 (normal). Returns a Uint8Array.
export function paletteToAse(colors) {
  const hexes = colors.map((c) => colorToHex(c)).filter(Boolean);
  const blocks = hexes.map((hex, i) => {
    const rgb = hexToRgb(hex);
    const name = `Palette ${i + 1}`;
    // Name field: uint16 length (code units incl. NUL) + UTF-16BE chars
    // + NUL terminator.
    const nameFieldBytes = 2 + (name.length + 1) * 2;
    const bodyLength = nameFieldBytes + 4 + 12 + 2;
    const block = new Uint8Array(6 + bodyLength);
    const view = new DataView(block.buffer);
    view.setUint16(0, 1, false); // block type: color entry
    view.setUint32(2, bodyLength, false);
    let o = 6;
    view.setUint16(o, name.length + 1, false);
    o += 2;
    for (let k = 0; k < name.length; k += 1) {
      view.setUint16(o, name.charCodeAt(k), false);
      o += 2;
    }
    view.setUint16(o, 0, false); // NUL terminator
    o += 2;
    block[o] = 0x52; // 'R'
    block[o + 1] = 0x47; // 'G'
    block[o + 2] = 0x42; // 'B'
    block[o + 3] = 0x20; // ' '
    o += 4;
    view.setFloat32(o, rgb.r / 255, false);
    view.setFloat32(o + 4, rgb.g / 255, false);
    view.setFloat32(o + 8, rgb.b / 255, false);
    o += 12;
    view.setUint16(o, 2, false); // color type: normal
    return block;
  });
  const total = 12 + blocks.reduce((sum, b) => sum + b.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  out[0] = 0x41; // 'A'
  out[1] = 0x53; // 'S'
  out[2] = 0x45; // 'E'
  out[3] = 0x46; // 'F'
  view.setUint32(4, 65536, false); // version 1.0
  view.setUint32(8, blocks.length, false);
  let offset = 12;
  for (const block of blocks) {
    out.set(block, offset);
    offset += block.length;
  }
  return out;
}

// Read one pixel out of an ImageData-like { width, height, data } and
// return its uppercase hex, or null outside the image / fully
// transparent pixels. Pure — the component feeds it the ImageData of
// an offscreen canvas holding the source image at natural size.
export function pickPixelColor(imageData, x, y) {
  if (!imageData || !imageData.data) return null;
  const { width, height, data } = imageData;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const i = (y * width + x) * 4;
  if (data[i + 3] < 8) return null;
  return rgbToHex(data[i], data[i + 1], data[i + 2]);
}

// Map a pointer position (client coords) on an <img> rendered with
// object-fit: contain into natural image pixel coords. `rect` is the
// img's getBoundingClientRect(). Returns { x, y } or null when the
// pointer is on the letterbox area outside the image. Works for small
// images too: the mapping is by ratio, not by display pixel.
export function clientToImagePixel(clientX, clientY, rect, naturalWidth, naturalHeight) {
  if (!rect || !naturalWidth || !naturalHeight) return null;
  const scale = Math.min(rect.width / naturalWidth, rect.height / naturalHeight);
  if (!(scale > 0)) return null;
  const shownW = naturalWidth * scale;
  const shownH = naturalHeight * scale;
  const offsetX = (rect.width - shownW) / 2;
  const offsetY = (rect.height - shownH) / 2;
  const x = Math.floor((clientX - rect.left - offsetX) / scale);
  const y = Math.floor((clientY - rect.top - offsetY) / scale);
  if (x < 0 || y < 0 || x >= naturalWidth || y >= naturalHeight) return null;
  return { x, y };
}

// The source rectangle the loupe magnifies: a `size` x `size` window
// centred on (px, py), clamped inside the image. For images smaller
// than the window it returns the whole image.
export function loupeSourceRect(px, py, width, height, size = 7) {
  const sw = Math.min(size, width);
  const sh = Math.min(size, height);
  const sx = Math.max(0, Math.min(px - Math.floor(sw / 2), width - sw));
  const sy = Math.max(0, Math.min(py - Math.floor(sh / 2), height - sh));
  return { sx, sy, sw, sh };
}
