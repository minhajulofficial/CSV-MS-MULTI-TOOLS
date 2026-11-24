// Pure image-dimension reader — no dependencies, no native modules.
//
// Reads width/height from the file header of PNG, JPEG, GIF and WebP
// buffers. Used by POST /api/upscale to enforce the caps (AI input
// <= 4 MP, output <= 40 MP) without decoding the pixels — Sharp is NOT
// a dependency of this repo (adding it would need a synced
// package-lock.json, which this round cannot produce), so the header
// parser is the server-side dimension source. The HuggingFace Space
// enforces the AI cap again on its side; this is the early, clear 400.
//
// Returns { width, height, format } or null when the buffer is not a
// recognisable image of one of the four types (callers treat null as
// "unreadable image").

function readPng(buf) {
  // PNG: 8-byte signature, then IHDR chunk (length 4 + 'IHDR' 4 +
  // width BE32 + height BE32).
  if (buf.length < 24) return null;
  if (buf.readUInt32BE(16) === 0 || buf.readUInt32BE(20) === 0) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), format: 'png' };
}

function readGif(buf) {
  // GIF87a / GIF89a header: width LE16 at 6, height LE16 at 8.
  if (buf.length < 10) return null;
  return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8), format: 'gif' };
}

function readWebp(buf) {
  // RIFF....WEBP then VP8X (10-byte chunk: flags + 24-bit w-1/h-1 at
  // offset 4/7 of the chunk payload), VP8L (4-byte signature + 14-bit
  // w-1/h-1 packed at payload offset 1) or VP8 (lossy: 14-bit w/h at
  // payload offset 6/8, after the 3-byte frame tag + 3-byte magic).
  if (buf.length < 20) return null;
  if (buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    if (buf.length < 30) return null;
    const w = buf.readUIntLE(24, 3) + 1;
    const h = buf.readUIntLE(27, 3) + 1;
    return { width: w, height: h, format: 'webp' };
  }
  if (chunk === 'VP8L') {
    if (buf.length < 25) return null;
    const bits = buf.readUInt32LE(21);
    const w = (bits & 0x3fff) + 1;
    const h = ((bits >> 14) & 0x3fff) + 1;
    return { width: w, height: h, format: 'webp' };
  }
  if (chunk === 'VP8 ') {
    if (buf.length < 30) return null;
    // Lossy VP8: frame tag (3) + magic (3) + 14-bit width/height.
    const w = buf.readUInt16LE(26) & 0x3fff;
    const h = buf.readUInt16LE(28) & 0x3fff;
    if (!w || !h) return null;
    return { width: w, height: h, format: 'webp' };
  }
  return null;
}

function readJpeg(buf) {
  // Walk the marker segments until a Start-Of-Frame marker (C0/C1/C2,
  // C3/C5/C6/C7, C9/CA/CB, CD/CE/CF — excluding C4 DHT, C8 JPG, CC DAC).
  // SOF layout: length(2) + precision(1) + height BE16 + width BE16.
  let off = 2; // skip SOI (FFD8)
  while (off + 9 <= buf.length) {
    if (buf[off] !== 0xff) return null;
    let marker = buf[off + 1];
    // Skip padding 0xFF bytes and fill bytes.
    while (marker === 0xff) {
      off += 1;
      marker = buf[off + 1];
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      off += 2;
      continue; // standalone markers carry no length
    }
    if (off + 4 > buf.length) return null;
    const len = buf.readUInt16BE(off + 2);
    if (len < 2 || off + 2 + len > buf.length) return null;
    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isSof) {
      const h = buf.readUInt16BE(off + 5);
      const w = buf.readUInt16BE(off + 7);
      if (!w || !h) return null;
      return { width: w, height: h, format: 'jpeg' };
    }
    off += 2 + len;
  }
  return null;
}

function getImageDimensions(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 10) return null;
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return readPng(buf);
  }
  // JPEG SOI: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return readJpeg(buf);
  }
  // GIF87a / GIF89a
  const head6 = buf.toString('ascii', 0, 6);
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return readGif(buf);
  }
  // RIFF....WEBP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.length >= 12) {
    return readWebp(buf);
  }
  return null;
}

module.exports = { getImageDimensions };
