// Browser-side metadata stripper for the "AI Label Remover" tool.
//
// Removes provenance / identification metadata losslessly — pixels are never
// re-encoded, so quality is preserved exactly:
//
//   * JPEG  — drops APP1 (EXIF + XMP), APP11 (C2PA manifest store), APP13
//             (Photoshop/IPTC), non-ICC APP2 and COM segments. Keeps APP0
//             (JFIF), APP14 (Adobe) and the APP2 ICC profile so colour stays
//             exact; a rotated photo gets a minimal EXIF with only the
//             Orientation tag so it does not turn sideways.
//   * PNG   — drops text / EXIF / time chunks: tEXt, zTXt, iTXt (XMP & C2PA
//             live in iTXt), eXIf, tIME and caBX (C2PA JUMBF). Pixel data
//             (IDAT) is untouched.
//   * WebP  — drops EXIF, XMP and C2PA chunks (ICC profile kept).
//
// All reading/writing happens with typed arrays — no canvas round-trip, so
// nothing is uploaded and nothing is recompressed.
//
// FIXES vs. the shipped version (2026-11-20):
//   1. WebP chunk sizes are LITTLE-endian (RIFF), not big-endian. The old
//      readUint32BE() mis-parsed every chunk size, so inspectWebp() found
//      nothing and stripWebp() either copied the file unchanged or, when a
//      metadata chunk came first, swallowed every following chunk and
//      emitted a 12-byte corrupt file.
//   2. PNG C2PA lives in a 'caBX' (JUMBF) chunk, which was not dropped or
//      reported. It is now dropped and reported as 'c2pa'. (The only other
//      PNG C2PA carrier is the iTXt keyword 'C2PA', which was already
//      handled; there is no other standard C2PA PNG chunk.)
//   3. JPEG inspectJpeg() read only an 8-byte head, so the XMP header
//      'http://ns.adobe.com/...' (29 bytes) could never match and every
//      XMP APP1 was mislabelled 'exif'. It now reads a 32-byte head.
//   4. WebP: kept odd-sized chunks now keep their padding byte, and when
//      EXIF/XMP/ICCP chunks are dropped the VP8X flags for those chunks
//      (ICC 0x20, Exif 0x08, XMP 0x04) are cleared, so decoders do not
//      still advertise metadata that is gone. Alpha/animation bits kept.
//   5. Defensive parsing: a truncated file or a chunk/segment length that
//      runs past the end of the file now throws a clear error instead of
//      silently producing a corrupt file (missing PNG IEND / JPEG EOI too).
//   6. Verification: stripImageMetadata() re-inspects its own output and
//      throws if any C2PA/XMP/EXIF survives, so processImage() can never
//      hand the user a download that still carries the AI label.
//
// 2026-12: ICC profiles are kept (dropping them shifted colours of P3 /
// Adobe RGB images), EXIF Orientation is preserved, and output is built
// from slices of the input instead of one JS array push per byte.
//   - ToolAiLabelRemover.jsx never calls gate.charge(), so runs are
//     currently free. Credit/charging behaviour is NOT changed here.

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

// RIFF/WebP chunk sizes are little-endian (the old code used BE here).
function readUint32LE(bytes, offset) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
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

// Join Uint8Array slices into one array (fast, no per-byte copies).
function concatParts(parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// --- JPEG ---------------------------------------------------------------

function isIccApp2(bytes, dataStart) {
  return ascii(bytes, dataStart + 2, dataStart + 14) === 'ICC_PROFILE\0';
}

// Orientation (1-8) from an EXIF APP1 payload, or 0.
function exifOrientation(bytes, dataStart, dataEnd) {
  try {
    if (ascii(bytes, dataStart + 2, dataStart + 6) !== 'Exif') return 0;
    const t = dataStart + 8;
    const le = bytes[t] === 0x49;
    const u16 = (o) => (le ? bytes[o] | (bytes[o + 1] << 8) : (bytes[o] << 8) | bytes[o + 1]);
    const u32 = (o) => (le ? readUint32LE(bytes, o) : readUint32BE(bytes, o));
    const ifd = t + u32(t + 4);
    if (ifd + 2 > dataEnd) return 0;
    const count = u16(ifd);
    for (let i = 0; i < count; i += 1) {
      const e = ifd + 2 + (i * 12);
      if (e + 12 > dataEnd) break;
      if (u16(e) === 0x0112) return u16(e + 8);
    }
  } catch { /* unreadable EXIF */ }
  return 0;
}

// APP1 segment holding a TIFF header with ONE IFD0 entry: Orientation.
function orientationOnlyApp1(orientation) {
  const tiff = [0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0, 0, 0];
  const payload = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = payload.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 0xff, ...payload]);
}

// True when an APP1 EXIF carries nothing but the Orientation tag.
function isOrientationOnlyExif(bytes, dataStart, dataEnd) {
  if (ascii(bytes, dataStart + 2, dataStart + 6) !== 'Exif') return false;
  const t = dataStart + 8;
  const le = bytes[t] === 0x49;
  const u16 = (o) => (le ? bytes[o] | (bytes[o + 1] << 8) : (bytes[o] << 8) | bytes[o + 1]);
  const u32 = (o) => (le ? readUint32LE(bytes, o) : readUint32BE(bytes, o));
  const ifd = t + u32(t + 4);
  if (ifd + 6 > dataEnd) return false;
  return u16(ifd) === 1 && u16(ifd + 2) === 0x0112;
}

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
  if (bytes.length < 2 || bytes[0] !== 0xff || bytes[1] !== JPEG_SOI) {
    throw new Error('Invalid JPEG: missing SOI marker.');
  }
  const parts = [bytes.subarray(0, 2)];
  let i = 2;
  let sawEoi = false;
  let orientation = 0;
  let orientationAt = -1; // parts index to insert the minimal EXIF after

  while (i < bytes.length - 1) {
    // Find the next marker start.
    while (i < bytes.length && bytes[i] !== 0xff) i++;
    if (i >= bytes.length - 1) break;
    const marker = bytes[i + 1];
    if (marker === 0x00) { i += 2; continue; } // stuffed byte in entropy data

    if (marker === JPEG_EOI) {
      parts.push(bytes.subarray(i, i + 2));
      sawEoi = true;
      break;
    }
    if (isStandaloneMarker(marker)) {
      parts.push(bytes.subarray(i, i + 2));
      i += 2;
      continue;
    }

    // Segments with a length field.
    if (i + 4 > bytes.length) {
      throw new Error('Truncated JPEG: segment header runs past the end of the file.');
    }
    const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
    if (segLen < 2) {
      throw new Error('Invalid JPEG: segment length is less than 2.');
    }
    const dataStart = i + 2;
    const dataEnd = dataStart + segLen;
    if (dataEnd > bytes.length) {
      throw new Error('Truncated JPEG: segment length runs past the end of the file.');
    }

    if (marker === 0xe1 && !orientation) orientation = exifOrientation(bytes, dataStart, dataEnd);
    const keep = !isMetadataSegment(marker) || (marker === 0xe2 && isIccApp2(bytes, dataStart));
    if (keep) parts.push(bytes.subarray(i, dataEnd));
    // The minimal EXIF goes right after APP0 (JFIF) or SOI.
    if (orientationAt < 0 && marker !== 0xe0) orientationAt = parts.length - (keep ? 1 : 0);

    if (marker === JPEG_SOS) {
      // Copy entropy-coded data verbatim until the next real marker.
      let k = dataEnd;
      while (k < bytes.length - 1) {
        const b = bytes[k];
        if (b === 0xff && bytes[k + 1] !== 0x00 && !(bytes[k + 1] >= 0xd0 && bytes[k + 1] <= 0xd7)) break;
        k++;
      }
      parts.push(bytes.subarray(dataEnd, k));
      i = k; // points at the 0xff of the next marker
    } else {
      i = dataEnd;
    }
  }

  if (!sawEoi) {
    throw new Error('Truncated JPEG: missing EOI marker.');
  }
  if (orientation > 1 && orientation <= 8) {
    parts.splice(orientationAt < 1 ? 1 : orientationAt, 0, orientationOnlyApp1(orientation));
  }
  return concatParts(parts);
}

export function inspectJpeg(bytes) {
  if (bytes.length < 2 || bytes[0] !== 0xff || bytes[1] !== JPEG_SOI) {
    throw new Error('Invalid JPEG: missing SOI marker.');
  }
  const found = [];
  let i = 2;
  while (i < bytes.length - 1) {
    while (i < bytes.length && bytes[i] !== 0xff) i++;
    if (i >= bytes.length - 1) break;
    const marker = bytes[i + 1];
    if (marker === 0x00) { i += 2; continue; }
    if (marker === JPEG_EOI || isStandaloneMarker(marker)) { i += 2; continue; }
    if (i + 4 > bytes.length) {
      throw new Error('Truncated JPEG: segment header runs past the end of the file.');
    }
    const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
    if (segLen < 2) {
      throw new Error('Invalid JPEG: segment length is less than 2.');
    }
    const dataStart = i + 2;
    const dataEnd = dataStart + segLen;
    if (dataEnd > bytes.length) {
      throw new Error('Truncated JPEG: segment length runs past the end of the file.');
    }

    if (marker === 0xe1) {
      // Payload starts at dataStart + 2 (after the 2-byte length field).
      // XMP's header 'http://ns.adobe.com/xap/1.0/\0' is 29 bytes, so an
      // 8-byte head could never match it — read 32 bytes instead.
      const head = ascii(bytes, dataStart + 2, dataStart + 34);
      if (head.startsWith('Exif')) found.push(isOrientationOnlyExif(bytes, dataStart, dataEnd) ? 'orientation' : 'exif');
      else if (head.startsWith('http://ns.adobe.com')) found.push('xmp');
      // Any other APP1 payload (e.g. an XMP-extension segment) is NOT
      // EXIF — report it as APP1 so the "Removed …" list never mislabels it.
      else found.push('app1');
    } else if (marker === 0xeb) {
      found.push('c2pa');
    } else if (marker === 0xe2) {
      found.push(isIccApp2(bytes, dataStart) ? 'icc' : 'app2');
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

// 'caBX' is the C2PA/JUMBF chunk — previously missing, so a PNG AI label
// survived stripping entirely.
const PNG_DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME', 'caBX']);

function chunkType(bytes, offset) {
  return ascii(bytes, offset + 4, offset + 8);
}

export function stripPng(bytes) {
  if (bytes.length < 8 || detectFormat(bytes) !== 'png') {
    throw new Error('Invalid PNG: bad signature.');
  }
  const parts = [bytes.subarray(0, 8)];
  let i = 8;
  let sawIend = false;
  while (i + 8 <= bytes.length) {
    const len = readUint32BE(bytes, i);
    const type = chunkType(bytes, i);
    const total = 12 + len; // length + type + data + crc
    if (i + total > bytes.length) {
      throw new Error(`Truncated PNG: '${type}' chunk length runs past the end of the file.`);
    }
    if (!PNG_DROP.has(type)) parts.push(bytes.subarray(i, i + total));
    i += total;
    if (type === 'IEND') { sawIend = true; break; }
  }
  if (!sawIend) {
    throw new Error('Truncated PNG: missing IEND chunk.');
  }
  return concatParts(parts);
}

export function inspectPng(bytes) {
  if (bytes.length < 8 || detectFormat(bytes) !== 'png') {
    throw new Error('Invalid PNG: bad signature.');
  }
  const found = [];
  let i = 8;
  while (i + 8 <= bytes.length) {
    const len = readUint32BE(bytes, i);
    const type = chunkType(bytes, i);
    if (i + 12 + len > bytes.length) {
      throw new Error(`Truncated PNG: '${type}' chunk length runs past the end of the file.`);
    }
    if (type === 'eXIf') {
      found.push('exif');
    } else if (type === 'caBX') {
      found.push('c2pa');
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

const WEBP_DROP = new Set(['EXIF', 'XMP ', 'c2pa']);

// VP8X flag bits (libwebp): ICC 0x20, Alpha 0x10, Exif 0x08, XMP 0x04,
// Animation 0x02. Clear only the bits for chunks we dropped (ICC is kept).
const VP8X_DROPPED_FLAGS = 0x08 | 0x04;

// Parse RIFF chunks with bounds checks. Returns [{ four, size, start, dataStart, dataEnd, pad }].
function parseWebpChunks(bytes) {
  if (bytes.length < 12 || ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 12) !== 'WEBP') {
    throw new Error('Invalid WebP: bad RIFF/WEBP header.');
  }
  const chunks = [];
  let i = 12;
  while (i < bytes.length) {
    if (i + 8 > bytes.length) {
      throw new Error('Truncated WebP: chunk header runs past the end of the file.');
    }
    const four = ascii(bytes, i, i + 4);
    const size = readUint32LE(bytes, i + 4);
    const dataStart = i + 8;
    const dataEnd = dataStart + size;
    if (dataEnd > bytes.length) {
      throw new Error(`Truncated WebP: '${four}' chunk length runs past the end of the file.`);
    }
    const pad = size % 2 === 1 && dataEnd < bytes.length ? 1 : 0;
    chunks.push({ four, size, start: i, dataStart, dataEnd, pad });
    i = dataEnd + pad;
  }
  return chunks;
}

export function stripWebp(bytes) {
  const chunks = parseWebpChunks(bytes);
  const dropped = new Set(chunks.filter((c) => WEBP_DROP.has(c.four)).map((c) => c.four));
  const clearVp8x = dropped.has('EXIF') || dropped.has('XMP ');

  const parts = [bytes.slice(0, 12)]; // RIFF header + 'WEBP' (copied: size is patched)
  for (const c of chunks) {
    if (WEBP_DROP.has(c.four)) continue;
    // Keep the padding byte of odd-sized chunks, or the next chunk lands
    // on an odd offset and the file is corrupt.
    const end = c.dataEnd + c.pad;
    if (clearVp8x && c.four === 'VP8X') {
      const copy = bytes.slice(c.start, end);
      copy[8] &= ~VP8X_DROPPED_FLAGS;
      parts.push(copy);
    } else {
      parts.push(bytes.subarray(c.start, end));
    }
  }
  const out = concatParts(parts);
  // Patch the RIFF size field (bytes 4..7, little-endian).
  const riffSize = out.length - 8;
  out[4] = riffSize & 0xff;
  out[5] = (riffSize >>> 8) & 0xff;
  out[6] = (riffSize >>> 16) & 0xff;
  out[7] = (riffSize >>> 24) & 0xff;
  return out;
}

export function inspectWebp(bytes) {
  const found = [];
  for (const c of parseWebpChunks(bytes)) {
    if (c.four === 'EXIF') found.push('exif');
    else if (c.four === 'XMP ') found.push('xmp');
    else if (c.four === 'ICCP') found.push('icc');
    else if (c.four === 'c2pa') found.push('c2pa');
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
  let stripped;
  if (format === 'jpeg') stripped = stripJpeg(bytes);
  else if (format === 'png') stripped = stripPng(bytes);
  else stripped = stripWebp(bytes);
  // Verification: re-inspect the output. If any provenance label
  // survives, fail loudly instead of offering a download that still
  // carries the AI label.
  const remaining = inspectImageMetadata(stripped).found
    .filter((k) => k === 'c2pa' || k === 'xmp' || k === 'exif');
  if (remaining.length) {
    throw new Error(
      `Verification failed: ${[...new Set(remaining)].join(', ')} metadata is still present after stripping. The file was not cleaned.`,
    );
  }
  return stripped;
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
  app1: 'APP1 segment (unknown metadata)',
  c2pa: 'C2PA (Content Credentials / AI label)',
  icc: 'ICC colour profile (kept — needed for correct colour)',
  app2: 'APP2 segment (extra data)',
  orientation: 'Orientation (kept — keeps the photo upright)',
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
