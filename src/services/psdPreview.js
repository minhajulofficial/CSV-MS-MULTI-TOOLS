// psdPreview.js — decode a PSD file in the browser with no dependency.
// Strategy, in order:
//  1. Embedded JPEG thumbnail (image resource 1036, or 1015) — fastest and
//     always correct when present (Photoshop and most exporters write one).
//  2. Raw / PackBits-RLE planar image-data decode (8-bit RGB / grayscale).
// Anything else (16/32-bit, CMYK, Lab, duotone) returns a placeholder so
// the UI never shows a hallucinated image — the same pattern as
// vectorRasterizer.js (placeholder:true, the original filename is kept
// for the filename-based fallback prompt).
//
// The byte-level parsers are pure (no DOM) and exported for tests.

function u16BE(bytes, off) { return (bytes[off] << 8) | bytes[off + 1]; }
function u32BE(bytes, off) {
  return ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
}
function ascii(bytes, start, end) {
  let s = '';
  for (let i = start; i < end && i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

export function parsePsdHeader(bytes) {
  if (bytes.length < 26 || ascii(bytes, 0, 4) !== '8BPS') {
    throw new Error('Not a PSD file');
  }
  return {
    version: u16BE(bytes, 4),
    channels: u16BE(bytes, 12),
    height: u32BE(bytes, 14),
    width: u32BE(bytes, 18),
    depth: u16BE(bytes, 22),
    colorMode: u16BE(bytes, 24),
  };
}

// Walk the image-resource section. Calls fn(id, dataStart, dataEnd) for
// each block; stops when fn returns false.
function walkPsdResources(bytes, fn) {
  const cmdLen = u32BE(bytes, 26);
  const resLenPos = 30 + cmdLen;
  if (resLenPos + 4 > bytes.length) return;
  const resLen = u32BE(bytes, resLenPos);
  const resStart = resLenPos + 4;
  const resEnd = Math.min(resStart + resLen, bytes.length);
  let pos = resStart;
  while (pos + 8 <= resEnd) {
    if (ascii(bytes, pos, pos + 4) !== '8BIM') break;
    const id = u16BE(bytes, pos + 4);
    const nameLen = bytes[pos + 6];
    const nameField = 1 + nameLen;
    const namePadded = nameField + (nameField % 2 ? 1 : 0);
    const sizePos = pos + 6 + namePadded;
    if (sizePos + 4 > resEnd) break;
    const size = u32BE(bytes, sizePos);
    const dataStart = sizePos + 4;
    const dataEnd = dataStart + size;
    if (dataEnd > resEnd) break;
    if (fn(id, dataStart, dataEnd) === false) return;
    pos = dataEnd + (size % 2 ? 1 : 0);
  }
}

// Embedded JPEG thumbnail (resource 1036 = Photoshop 5.0+, 1015 = 4.0).
// Layout: format u32 (1 = kJpegRGB), width, height, widthBytes, totalSize,
// size, bitsPerPixel, planes, then the JPEG bytes.
export function findPsdThumbnail(bytes) {
  let found = null;
  walkPsdResources(bytes, (id, dataStart, dataEnd) => {
    if (id !== 1036 && id !== 1015) return true;
    if (dataEnd - dataStart < 28) return false;
    const format = u32BE(bytes, dataStart);
    if (format !== 1) return false;
    const width = u32BE(bytes, dataStart + 4);
    const height = u32BE(bytes, dataStart + 8);
    const size = u32BE(bytes, dataStart + 20);
    const jpegStart = dataStart + 28;
    const jpegEnd = Math.min(jpegStart + size, dataEnd);
    if (jpegEnd - jpegStart < 2 || bytes[jpegStart] !== 0xff || bytes[jpegStart + 1] !== 0xd8) return false;
    found = { jpeg: bytes.subarray(jpegStart, jpegEnd), width, height };
    return false;
  });
  return found;
}

// PackBits (RLE) row decoder.
function unpackBits(src, srcStart, srcEnd, width) {
  const out = new Uint8Array(width);
  let w = 0;
  let p = srcStart;
  while (w < width && p < srcEnd) {
    const n = src[p++];
    if (n < 128) {
      const count = n + 1;
      for (let i = 0; i < count && w < width && p < srcEnd; i++) out[w++] = src[p++];
    } else if (n > 128) {
      const count = 257 - n;
      const value = p < srcEnd ? src[p++] : 0;
      for (let i = 0; i < count && w < width; i++) out[w++] = value;
    }
    // n === 128 is a no-op.
  }
  return out;
}

// Decode the merged image data (8-bit RGB / grayscale, raw or RLE).
// Returns { width, height, rgba } with a Uint8ClampedArray. Throws on
// unsupported depth / colour mode / truncated data.
export function decodePsdImageData(bytes) {
  const { width, height, channels, depth, colorMode } = parsePsdHeader(bytes);
  if (depth !== 8) throw new Error(`PSD depth ${depth}-bit is not supported for preview`);
  if (colorMode !== 3 && colorMode !== 1) throw new Error(`PSD colour mode ${colorMode} is not supported for preview`);
  if (!width || !height || width > 20000 || height > 20000) throw new Error('PSD dimensions are invalid');
  const planeCount = colorMode === 1 ? Math.min(channels, 2) : Math.min(channels, 4);
  if (planeCount < (colorMode === 1 ? 1 : 3)) throw new Error('PSD has too few channels for preview');

  const cmdLen = u32BE(bytes, 26);
  const resLenPos = 30 + cmdLen;
  const resLen = u32BE(bytes, resLenPos);
  const layerLenPos = resLenPos + 4 + resLen;
  if (layerLenPos + 4 > bytes.length) throw new Error('Truncated PSD (no layer section)');
  const layerLen = u32BE(bytes, layerLenPos);
  const dataPos = layerLenPos + 4 + layerLen;
  if (dataPos + 2 > bytes.length) throw new Error('Truncated PSD (no image data)');
  const compression = u16BE(bytes, dataPos);
  if (compression !== 0 && compression !== 1) throw new Error(`PSD compression ${compression} is not supported for preview`);

  const planes = [];
  if (compression === 0) {
    let p = dataPos + 2;
    for (let c = 0; c < planeCount; c++) {
      if (p + width * height > bytes.length) throw new Error('Truncated PSD image data');
      planes.push(bytes.subarray(p, p + width * height));
      p += width * height;
    }
  } else {
    // RLE: row byte counts first (one u16 per row per channel), then
    // PackBits data per channel per row.
    const rowCounts = [];
    let p = dataPos + 2;
    for (let c = 0; c < planeCount; c++) {
      const counts = [];
      for (let r = 0; r < height; r++) {
        if (p + 2 > bytes.length) throw new Error('Truncated PSD RLE counts');
        counts.push(u16BE(bytes, p));
        p += 2;
      }
      rowCounts.push(counts);
    }
    for (let c = 0; c < planeCount; c++) {
      const plane = new Uint8Array(width * height);
      for (let r = 0; r < height; r++) {
        const count = rowCounts[c][r];
        if (p + count > bytes.length) throw new Error('Truncated PSD RLE data');
        plane.set(unpackBits(bytes, p, p + count, width), r * width);
        p += count;
      }
      planes.push(plane);
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  const px = width * height;
  if (colorMode === 1) {
    const g = planes[0];
    const a = planes[1];
    for (let i = 0; i < px; i++) {
      rgba[i * 4] = g[i];
      rgba[i * 4 + 1] = g[i];
      rgba[i * 4 + 2] = g[i];
      rgba[i * 4 + 3] = a ? a[i] : 255;
    }
  } else {
    const r = planes[0];
    const g = planes[1];
    const b = planes[2];
    const a = planes[3];
    for (let i = 0; i < px; i++) {
      rgba[i * 4] = r[i];
      rgba[i * 4 + 1] = g[i];
      rgba[i * 4 + 2] = b[i];
      rgba[i * 4 + 3] = a ? a[i] : 255;
    }
  }
  return { width, height, rgba };
}

// Rasterize a PSD file for the vision model / thumbnail. Returns
// { blob, mimeType, width, height } on success, or a placeholder result
// (placeholder: true, blob = the original file, filenameFallback) when
// the PSD cannot be decoded — the caller must not hallucinate a prompt
// from a placeholder.
export async function rasterizePsd(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const placeholder = (message) => ({
    placeholder: true,
    blob: file,
    mimeType: 'image/jpeg',
    filenameFallback: file.name,
    error: message,
  });
  try {
    parsePsdHeader(bytes); // validates the signature before decoding
    const thumb = findPsdThumbnail(bytes);
    if (thumb) {
      return {
        blob: new Blob([thumb.jpeg], { type: 'image/jpeg' }),
        mimeType: 'image/jpeg',
        width: thumb.width,
        height: thumb.height,
      };
    }
    const { width, height, rgba } = decodePsdImageData(bytes);
    if (typeof document === 'undefined') return placeholder('PSD preview needs a browser.');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.putImageData(new ImageData(rgba, width, height), 0, 0);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) return placeholder('PSD canvas export failed.');
    return { blob, mimeType: 'image/jpeg', width, height };
  } catch (err) {
    return placeholder(err?.message || 'PSD decode failed.');
  }
}
