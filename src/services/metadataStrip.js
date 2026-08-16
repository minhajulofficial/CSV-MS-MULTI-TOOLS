// Browser-side metadata stripper for the "AI Label Remover" tool.
//
// Removes provenance / identification metadata losslessly — pixels are never
// re-encoded, so quality is preserved exactly:
//
//   * JPEG  — drops APP1 (EXIF + XMP), APP11 (C2PA manifest store), APP2 (ICC),
//             APP13 (Photoshop/IPTC) and COM comment segments. Keeps APP0
//             (JFIF) and APP14 (Adobe) so decoding / color stays intact.
//   * PNG   — drops text / EXIF / time chunks: tEXt, zTXt, iTXt (XMP & C2PA
//             live in iTXt), eXIf and tIME. Pixel data (IDAT) is untouched.
//   * WebP  — drops EXIF, XMP, ICCP and C2PA chunks from the RIFF container.
//
// All reading/writing happens with typed arrays — no canvas round-trip, so
// nothing is uploaded and nothing is recompressed.

const JPEG_SOI = 0xd8;
const JPEG_EOI = 0xd9;
const JPEG_SOS = 0xda;
const JPEG_COM = 0xfe;

function ascii(bytes, from, to) {
  let s = '';
  for (let i = from; i < to && i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

function readUint32BE(bytes, offset) {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function detectFormat(bytes) {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'png';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return 'webp';
  return null;
}

// --- JPEG ---------------------------------------------------------------

// True for segments we strip (provenance / identification metadata).
// APP0 (JFIF) and APP14 (Adobe) are kept — they're needed for decoding/color.
function isMetadataSegment(marker) {
  if (marker === JPEG_COM) return true;
  if (marker >= 0xe0 && marker <= 0xef) return marker !== 0xe0 && marker !== 0xee;
  return false;
}

function isStandaloneMarker(marker) {
  return marker === JPEG_SOI || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);
}

export function stripJpeg(bytes) {
  const out = [];
  out.push(0xff, JPEG_SOI);
  let i = 2;

  while (i < bytes.length - 1) {
    // Find the next marker start.
    while (i < bytes.length && bytes[i] !== 0xff) i++;
    if (i >= bytes.length - 1) break;
    const marker = bytes[i + 1];
    if (marker === 0x00) { i += 2; continue; } // stuffed byte in entropy data

    if (marker === JPEG_EOI) {
      out.push(0xff, JPEG_EOI);
      break;
    }
    if (isStandaloneMarker(marker)) {
      out.push(0xff, marker);
      i += 2;
      continue;
    }

    // Segments with a length field.
    if (i + 4 > bytes.length) break;
    const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
    const dataStart = i + 2;
    const dataEnd = Math.min(bytes.length, dataStart + segLen);

    if (!isMetadataSegment(marker)) {
      out.push(0xff, marker);
      for (let j = dataStart; j < dataEnd; j++) out.push(bytes[j]);
    }

    if (marker === JPEG_SOS) {
      // Copy entropy-coded data verbatim until the next real marker.
      let k = dataEnd;
      while (k < bytes.length - 1) {
        const b = bytes[k];
        if (b === 0xff && bytes[k + 1] !== 0x00 && !(bytes[k + 1] >= 0xd0 && bytes[k + 1] <= 0xd7)) break;
        out.push(b);
        k++;
      }
      i = k; // points at the 0xff of the next marker
    } else {
      i = dataEnd;
    }
  }

  return new Uint8Array(out);
}

export function inspectJpeg(bytes) {
  const found = [];
  let i = 2;
  while (i < bytes.length - 1) {
    while (i < bytes.length && bytes[i] !== 0xff) i++;
    if (i >= bytes.length - 1) break;
    const marker = bytes[i + 1];
    if (marker === 0x00) { i += 2; continue; }
    if (marker === JPEG_EOI || isStandaloneMarker(marker)) { i += 2; continue; }
    if (i + 4 > bytes.length) break;
    const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
    const dataStart = i + 2;
    const dataEnd = Math.min(bytes.length, dataStart + segLen);

    if (marker === 0xe1) {
      const head = ascii(bytes, dataStart + 2, dataStart + 10);
      if (head.startsWith('Exif')) found.push('exif');
      else if (head.startsWith('http://ns.adobe.com')) found.push('xmp');
      else found.push('exif');
    } else if (marker === 0xeb) {
      found.push('c2pa');
    } else if (marker === 0xe2) {
      found.push('icc');
    } else if (marker === 0xed) {
      found.push('iptc');
    } else if (marker === JPEG_COM) {
      found.push('comment');
    }

    if (marker === JPEG_SOS) {
      let k = dataEnd;
      while (k < bytes.length - 1) {
        const b = bytes[k];
        if (b === 0xff && bytes[k + 1] !== 0x00 && !(bytes[k + 1] >= 0xd0 && bytes[k + 1] <= 0xd7)) break;
        k++;
      }
      i = k;
    } else {
      i = dataEnd;
    }
  }
  return found;
}

// --- PNG ----------------------------------------------------------------

const PNG_DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);

function chunkType(bytes, offset) {
  return ascii(bytes, offset + 4, offset + 8);
}

export function stripPng(bytes) {
  const out = [];
  for (let j = 0; j < 8; j++) out.push(bytes[j]);
  let i = 8;
  while (i + 8 <= bytes.length) {
    const len = readUint32BE(bytes, i);
    const type = chunkType(bytes, i);
    const total = 12 + len; // length + type + data + crc
    if (PNG_DROP.has(type)) {
      i += total;
      continue;
    }
    for (let j = i; j < Math.min(bytes.length, i + total); j++) out.push(bytes[j]);
    i += total;
    if (type === 'IEND') break;
  }
  return new Uint8Array(out);
}

export function inspectPng(bytes) {
  const found = [];
  let i = 8;
  while (i + 8 <= bytes.length) {
    const len = readUint32BE(bytes, i);
    const type = chunkType(bytes, i);
    if (type === 'eXIf') {
      found.push('exif');
    } else if (type === 'iTXt') {
      // keyword is NUL-terminated after the compression fields
      let k = i + 8;
      let kw = '';
      while (k < bytes.length && bytes[k] !== 0) { kw += String.fromCharCode(bytes[k]); k++; }
      if (kw.startsWith('XML:com.adobe.xmp')) found.push('xmp');
      else if (kw === 'C2PA') found.push('c2pa');
      else found.push('text');
    } else if (type === 'tEXt' || type === 'zTXt') {
      found.push('text');
    } else if (type === 'tIME') {
      found.push('time');
    }
    i += 12 + len;
    if (type === 'IEND') break;
  }
  return found;
}

// --- WebP ---------------------------------------------------------------

const WEBP_DROP = new Set(['EXIF', 'XMP ', 'ICCP', 'c2pa']);

export function stripWebp(bytes) {
  const out = [];
  // RIFF header + 'WEBP'
  for (let j = 0; j < 12; j++) out.push(bytes[j]);
  let i = 12;
  while (i + 8 <= bytes.length) {
    const four = ascii(bytes, i, i + 4);
    const size = readUint32BE(bytes, i + 4);
    const dataStart = i + 8;
    const dataEnd = dataStart + size;
    if (!WEBP_DROP.has(four)) {
      for (let j = i; j < Math.min(bytes.length, dataEnd); j++) out.push(bytes[j]);
    }
    i = dataEnd + (size % 2); // chunks are word-aligned
  }
  // Patch the RIFF size field (bytes 4..7, little-endian).
  const riffSize = out.length - 8;
  out[4] = riffSize & 0xff;
  out[5] = (riffSize >>> 8) & 0xff;
  out[6] = (riffSize >>> 16) & 0xff;
  out[7] = (riffSize >>> 24) & 0xff;
  return new Uint8Array(out);
}

export function inspectWebp(bytes) {
  const found = [];
  let i = 12;
  while (i + 8 <= bytes.length) {
    const four = ascii(bytes, i, i + 4);
    const size = readUint32BE(bytes, i + 4);
    if (four === 'EXIF') found.push('exif');
    else if (four === 'XMP ') found.push('xmp');
    else if (four === 'ICCP') found.push('icc');
    else if (four === 'c2pa') found.push('c2pa');
    i += 8 + size + (size % 2);
  }
  return found;
}

// --- Public API ---------------------------------------------------------

export function detectImageFormat(bytes) {
  return detectFormat(bytes);
}

export function inspectImageMetadata(bytes) {
  const format = detectFormat(bytes);
  if (!format) return { format: null, found: [] };
  if (format === 'jpeg') return { format, found: inspectJpeg(bytes) };
  if (format === 'png') return { format, found: inspectPng(bytes) };
  return { format, found: inspectWebp(bytes) };
}

export function stripImageMetadata(bytes) {
  const format = detectFormat(bytes);
  if (!format) throw new Error('Unsupported file. Drop a JPG, PNG or WebP image.');
  if (format === 'jpeg') return stripJpeg(bytes);
  if (format === 'png') return stripPng(bytes);
  return stripWebp(bytes);
}

const FORMAT_MIME = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const FORMAT_EXT = { jpeg: 'jpg', png: 'png', webp: 'webp' };

const FOUND_LABELS = {
  exif: 'EXIF (camera / GPS data)',
  xmp: 'XMP (AI tool metadata)',
  c2pa: 'C2PA (Content Credentials / AI label)',
  icc: 'ICC colour profile',
  iptc: 'IPTC (Photoshop keywords)',
  comment: 'Comments',
  text: 'Embedded text',
  time: 'Modified-time stamp',
};

export function foundToLabels(found) {
  return found.map((k) => FOUND_LABELS[k] || k);
}

/** Process a File in-browser. Returns { blob, format, found, before, after }. */
export async function processImage(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const { format, found } = inspectImageMetadata(bytes);
  if (!format) throw new Error('Unsupported file. Drop a JPG, PNG or WebP image.');
  const stripped = stripImageMetadata(bytes);
  const blob = new Blob([stripped], { type: FORMAT_MIME[format] });
  return {
    blob,
    format,
    ext: FORMAT_EXT[format],
    found,
    before: bytes.length,
    after: stripped.length,
  };
}