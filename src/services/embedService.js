// embedService.js — embed generated metadata (title / description / keywords)
// into the downloaded file bytes themselves, so stock sites read the values
// straight from the file (XMP / EXIF / IPTC / PNG text chunks / SVG metadata).
//
// Guarantees:
//  * The embedder NEVER throws and NEVER loses the file: on any failure it
//    returns the original file bytes untouched (see embedMetadataWithReport).
//  * Re-embedding replaces the previous packet instead of appending a
//    duplicate (JPEG APP1 XMP/EXIF and APP13 are stripped first, PNG text
//    chunks are stripped first, SVG <metadata> is replaced, EPS %%Title
//    lines are replaced, PSD 1060/1028 resource blocks are replaced).
//  * Segment lengths follow the JPEG spec: the length field counts itself
//    (2 bytes) plus the payload. (The previous build wrote lengths 2 bytes
//    short and prefixed the XMP namespace with 0x01 0x00, so strict readers
//    such as exiftool / Adobe could not find the packet — fixed 2026-11-24.)
//
// Branding: Software / Author / CreatorTool fields say "CSV Tree".

const XMP_NS = 'http://ns.adobe.com/xap/1.0/';
const XMP_PACKET_ID = 'W5M0MpCehiHzreSzNTczkc9d';
const SOFTWARE_NAME = 'CSV Tree';

// ---------------------------------------------------------------------------
// Byte helpers
// ---------------------------------------------------------------------------

function utf8(str) {
  return new TextEncoder().encode(String(str || ''));
}

function utf16le(str) {
  const s = String(str || '');
  const out = new Uint8Array((s.length + 1) * 2);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[i * 2] = c & 0xff;
    out[i * 2 + 1] = (c >> 8) & 0xff;
  }
  // Trailing 0x0000 (UTF-16 NUL) is already zero-filled.
  return out;
}

function latin1(str) {
  // Latin-1 (ISO-8859-1) encoding. Characters outside Latin-1 are replaced
  // with '?' — never silently mangled with `& 0xff`, which corrupts text.
  const s = String(str || '');
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[i] = c <= 0xff ? c : 0x3f; // '?'
  }
  return out;
}

export function isLatin1Text(str) {
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) > 0xff) return false;
  }
  return true;
}

function ascii(bytes, start, end) {
  let s = '';
  for (let i = start; i < end && i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

function startsWithBytes(bytes, offset, str) {
  for (let i = 0; i < str.length; i++) {
    if (bytes[offset + i] !== str.charCodeAt(i)) return false;
  }
  return true;
}

function u16BE(bytes, off) { return (bytes[off] << 8) | bytes[off + 1]; }
function u32BE(bytes, off) {
  return ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
}
function u32LE(bytes, off) {
  return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
}
function setU16LE(out, off, v) { out[off] = v & 0xff; out[off + 1] = (v >> 8) & 0xff; }
function setU32LE(out, off, v) {
  out[off] = v & 0xff; out[off + 1] = (v >> 8) & 0xff; out[off + 2] = (v >> 16) & 0xff; out[off + 3] = (v >> 24) & 0xff;
}
function setU32BE(out, off, v) {
  out[off] = (v >> 24) & 0xff; out[off + 1] = (v >> 16) & 0xff; out[off + 2] = (v >> 8) & 0xff; out[off + 3] = v & 0xff;
}

// CRC-32 (IEEE 802.3) for PNG chunks.
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(bytes) {
  let c = -1;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

// ---------------------------------------------------------------------------
// XML / XMP
// ---------------------------------------------------------------------------

export function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Escape for contexts that must stay pure ASCII (EPS PostScript text):
// anything above 0x7F becomes a numeric character reference. Done with
// a code-point test (not a regex class) so no control-character literal
// is needed — the react-app ESLint config flags those.
export function escapeXmlAscii(value) {
  return Array.from(
    escapeXml(value),
    (ch) => (ch.charCodeAt(0) > 0x7f ? `&#${ch.charCodeAt(0)};` : ch),
  ).join('');
}

// The shared RDF body used by the JPEG XMP packet, the SVG <metadata> block
// and the EPS/AI XML packet. `format` is the dc:format MIME type.
export function buildXmpRdf(meta, format = 'image/jpeg') {
  const title = meta?.title || '';
  const description = meta?.description || '';
  const keywords = (meta?.keywords || []).filter(Boolean);
  const esc = meta?.asciiSafe ? escapeXmlAscii : escapeXml;
  return (
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
    'xmlns:xmp="http://ns.adobe.com/xap/1.0/" ' +
    'xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">' +
    `<dc:format>${esc(format)}</dc:format>` +
    `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></dc:title>` +
    `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${esc(description)}</rdf:li></rdf:Alt></dc:description>` +
    `<dc:subject><rdf:Bag>${keywords.map((k) => `<rdf:li>${esc(k)}</rdf:li>`).join('')}</rdf:Bag></dc:subject>` +
    `<photoshop:Headline>${esc(title)}</photoshop:Headline>` +
    `<xmp:CreatorTool>${esc(SOFTWARE_NAME)}</xmp:CreatorTool>` +
    '</rdf:Description></rdf:RDF>'
  );
}

export function buildXmpPacket(meta, format = 'image/jpeg') {
  return (
    `<?xpacket begin="\uFEFF" id="${XMP_PACKET_ID}"?>\n` +
    '<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="XMP Core 4.4.0">\n' +
    buildXmpRdf(meta, format) +
    '\n</x:xmpmeta>\n<?xpacket end="w"?>'
  );
}

// Same RDF body as buildXmpRdf, but one element per line, Adobe-style.
// Used for EPS, where the old single-line RDF (one ~1500-char line for a
// 25-keyword packet) broke Illustrator's DSC parser. No line exceeds
// ~200 chars for normal metadata.
export function buildXmpRdfMultiline(meta, format = 'application/postscript') {
  const title = meta?.title || '';
  const description = meta?.description || '';
  const keywords = (meta?.keywords || []).filter(Boolean);
  const esc = meta?.asciiSafe ? escapeXmlAscii : escapeXml;
  return [
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">',
    `<dc:format>${esc(format)}</dc:format>`,
    '<dc:title><rdf:Alt>',
    `<rdf:li xml:lang="x-default">${esc(title)}</rdf:li>`,
    '</rdf:Alt></dc:title>',
    '<dc:description><rdf:Alt>',
    `<rdf:li xml:lang="x-default">${esc(description)}</rdf:li>`,
    '</rdf:Alt></dc:description>',
    '<dc:subject><rdf:Bag>',
    ...keywords.map((k) => `<rdf:li>${esc(k)}</rdf:li>`),
    '</rdf:Bag></dc:subject>',
    `<photoshop:Headline>${esc(title)}</photoshop:Headline>`,
    `<xmp:CreatorTool>${esc(SOFTWARE_NAME)}</xmp:CreatorTool>`,
    '</rdf:Description></rdf:RDF>',
  ];
}

// ---------------------------------------------------------------------------
// JPEG: APP1 (XMP / EXIF) and APP13 (IPTC) segments
// ---------------------------------------------------------------------------

// Wrap an arbitrary payload in a JPEG APP1 segment: FF E1, length (counts
// itself: 2 + payload length), payload.
export function buildApp1Raw(payload) {
  const data = payload instanceof Uint8Array ? payload : utf8(payload);
  const len = 2 + data.length;
  const seg = new Uint8Array(4 + data.length);
  seg[0] = 0xff; seg[1] = 0xe1;
  seg[2] = (len >> 8) & 0xff; seg[3] = len & 0xff;
  seg.set(data, 4);
  return seg;
}

// Build a JPEG APP1 XMP segment: namespace NUL + XMP XML. Length = 2 +
// namespace bytes + XML bytes.
export function buildApp1Segment(nsUri, data) {
  const ns = utf8(`${nsUri}\0`);
  const payload = data instanceof Uint8Array ? data : utf8(data);
  const combined = new Uint8Array(ns.length + payload.length);
  combined.set(ns, 0);
  combined.set(payload, ns.length);
  return buildApp1Raw(combined);
}

// Minimal TIFF IFD0 writer for real EXIF tags (little-endian "II").
// Tags written: ImageDescription (0x010E, ASCII), Software (0x0131, ASCII),
// XPTitle (0x9C9B), XPComment (0x9C9C), XPKeywords (0x9C9E), XPSubject
// (0x9C9F) — the XP* tags are BYTE arrays holding UTF-16LE text, which is
// what Windows Explorer / Adobe read. Returns the full APP1 segment, or
// null when there is nothing to write.
export function buildExifApp1(meta) {
  const title = meta?.title || '';
  const description = meta?.description || '';
  const keywords = (meta?.keywords || []).filter(Boolean);
  const entries = [];
  if (description) entries.push({ tag: 0x010e, type: 2, value: utf8(`${description}\0`) });
  entries.push({ tag: 0x0131, type: 2, value: utf8(`${SOFTWARE_NAME}\0`) });
  if (title) entries.push({ tag: 0x9c9b, type: 1, value: utf16le(title) });
  if (description) entries.push({ tag: 0x9c9c, type: 1, value: utf16le(description) });
  if (keywords.length) entries.push({ tag: 0x9c9e, type: 1, value: utf16le(keywords.join('; ')) });
  if (keywords.length) entries.push({ tag: 0x9c9f, type: 1, value: utf16le(keywords.join(', ')) });
  if (!entries.length) return null;
  entries.sort((a, b) => a.tag - b.tag);

  const ifdSize = 2 + entries.length * 12 + 4;
  let valueArea = 8 + ifdSize;
  const values = entries.map((e) => {
    const inline = e.value.length <= 4;
    const offset = inline ? null : valueArea;
    if (!inline) valueArea += e.value.length;
    return { ...e, offset, inline };
  });
  const tiff = new Uint8Array(valueArea);
  tiff[0] = 0x49; tiff[1] = 0x49; // "II"
  setU16LE(tiff, 2, 42);
  setU32LE(tiff, 4, 8);
  setU16LE(tiff, 8, entries.length);
  values.forEach((e, i) => {
    const at = 10 + i * 12;
    setU16LE(tiff, at, e.tag);
    setU16LE(tiff, at + 2, e.type);
    setU32LE(tiff, at + 4, e.value.length);
    if (e.inline) {
      tiff.set(e.value, at + 8);
    } else {
      setU32LE(tiff, at + 8, e.offset);
      tiff.set(e.value, e.offset);
    }
  });
  setU32LE(tiff, 10 + entries.length * 12, 0); // next IFD: none

  const header = utf8('Exif\0\0');
  const payload = new Uint8Array(header.length + tiff.length);
  payload.set(header, 0);
  payload.set(tiff, header.length);
  return buildApp1Raw(payload);
}

// IPTC-IIM datasets. Always declares UTF-8 via the CodedCharacterSet
// dataset (2:90 = ESC % G) so non-Latin-1 text round-trips correctly.
export function buildIptcData(meta) {
  const out = [];
  const push = (rec, tag, buf) => {
    out.push(0x1c, rec, tag, (buf.length >> 8) & 0xff, buf.length & 0xff);
    for (const b of buf) out.push(b);
  };
  push(2, 0, new Uint8Array([0, 2])); // record version 2:00
  push(2, 90, new Uint8Array([0x1b, 0x25, 0x47])); // UTF-8 charset
  const title = meta?.title || '';
  const description = meta?.description || '';
  const keywords = (meta?.keywords || []).filter(Boolean);
  if (title) push(2, 5, utf8(title)); // ObjectName
  if (description) push(2, 120, utf8(description)); // Caption/Abstract
  for (const kw of keywords) push(2, 25, utf8(kw)); // Keywords (repeatable)
  return new Uint8Array(out);
}

// IPTC wrapped in a Photoshop IRB (8BIM 0x0404) inside an APP13 segment:
// "Photoshop 3.0\0" + resource block. Length counts itself.
export function buildIptcApp13(meta) {
  const data = buildIptcData(meta);
  const header = utf8('Photoshop 3.0\0');
  const irb = new Uint8Array(12 + data.length + (data.length % 2 ? 1 : 0));
  irb.set(utf8('8BIM'), 0);
  irb[4] = 0x04; irb[5] = 0x04; // resource id 0x0404 (IPTC-NAA)
  irb[6] = 0x00; irb[7] = 0x00; // empty Pascal name + pad byte
  setU32BE(irb, 8, data.length);
  irb.set(data, 12);
  const payload = new Uint8Array(header.length + irb.length);
  payload.set(header, 0);
  payload.set(irb, header.length);
  const len = 2 + payload.length;
  const seg = new Uint8Array(4 + payload.length);
  seg[0] = 0xff; seg[1] = 0xed; // APP13
  seg[2] = (len >> 8) & 0xff; seg[3] = len & 0xff;
  seg.set(payload, 4);
  return seg;
}

// Remove existing APP1 XMP / APP1 Exif and APP13 (IPTC) segments from a
// JPEG, keeping everything else byte-identical (scan data copied verbatim).
// Also repairs the previous build's malformed XMP: that segment's declared
// length was 2 bytes short and its payload starts with 0x01 0x00 before the
// namespace — we detect the signature and skip 2 extra bytes so the rest
// of the file still parses.
export function stripJpegMetadata(src) {
  const bytes = src instanceof Uint8Array ? src : new Uint8Array(src);
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const out = [0xff, 0xd8];
  let pos = 2;
  while (pos + 3 < bytes.length) {
    if (bytes[pos] !== 0xff) break;
    const marker = bytes[pos + 1];
    if (marker === 0xd9 || marker === 0xda) {
      for (let i = pos; i < bytes.length; i++) out.push(bytes[i]);
      return new Uint8Array(out);
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(bytes[pos], bytes[pos + 1]);
      pos += 2;
      continue;
    }
    const len = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (len < 2 || pos + 2 + len > bytes.length) break;
    let end = pos + 2 + len;
    let drop = false;
    if (marker === 0xe1) {
      const payloadStart = pos + 4;
      if (startsWithBytes(bytes, payloadStart, XMP_NS) || startsWithBytes(bytes, payloadStart, 'Exif')) {
        drop = true;
      } else if (
        bytes[payloadStart] === 0x01 && bytes[payloadStart + 1] === 0x00 &&
        (startsWithBytes(bytes, payloadStart + 2, XMP_NS) || startsWithBytes(bytes, payloadStart + 2, 'Exif'))
      ) {
        // Malformed segment from the old build: its payload starts with
        // the 0x01 0x00 prefix, so the namespace / Exif header sits at
        // offset 2 instead of 0 (this catches the old empty Exif segment
        // as well as the old XMP segment).
        drop = true;
      }
    } else if (marker === 0xed) {
      drop = true; // APP13 (Photoshop IPTC)
    }
    if (drop) {
      // Repair the old build's 2-bytes-short length: when the declared
      // end does not land on the next marker but end + 2 does, the
      // segment is really 2 bytes longer (applies to the empty Exif
      // segment and the prefixed XMP segment alike).
      if (bytes[end] !== 0xff && end + 2 <= bytes.length && bytes[end + 2] === 0xff) end += 2;
    }
    if (!drop) {
      for (let i = pos; i < end; i++) out.push(bytes[i]);
    }
    pos = end;
  }
  for (let i = pos; i < bytes.length; i++) out.push(bytes[i]);
  return new Uint8Array(out);
}

// Offset right after SOI + any APP0 (JFIF) segment — the conventional spot
// for APP1/APP13 segments.
function jpegInsertOffset(bytes) {
  let pos = 2;
  while (pos + 3 < bytes.length && bytes[pos] === 0xff && bytes[pos + 1] === 0xe0) {
    const len = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (len < 2 || pos + 2 + len > bytes.length) break;
    pos += 2 + len;
  }
  return pos;
}

export function embedJpegBytes(arrayBuffer, meta) {
  const src = new Uint8Array(arrayBuffer);
  if (src.length < 4 || src[0] !== 0xff || src[1] !== 0xd8) {
    throw new Error('Not a JPEG file');
  }
  const stripped = stripJpegMetadata(src);
  const at = jpegInsertOffset(stripped);
  const segs = [];
  const exif = buildExifApp1(meta);
  if (exif) segs.push(exif);
  segs.push(buildApp1Segment(XMP_NS, utf8(buildXmpPacket(meta, 'image/jpeg'))));
  segs.push(buildIptcApp13(meta));
  const total = segs.reduce((s, x) => s + x.length, 0);
  const out = new Uint8Array(stripped.length + total);
  out.set(stripped.subarray(0, at), 0);
  let w = at;
  for (const s of segs) { out.set(s, w); w += s.length; }
  out.set(stripped.subarray(at), w);
  return out;
}

// ---------------------------------------------------------------------------
// PNG: tEXt / iTXt chunks (replace-don't-append + iTXt XMP packet)
// ---------------------------------------------------------------------------

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// Keywords we own. Re-embedding strips these first so a second embed never
// leaves a duplicate behind.
const PNG_OWNED_KEYWORDS = new Set([
  'title', 'description', 'keywords', 'comment', 'author', 'xml:com.adobe.xmp',
]);

export function parsePngChunks(bytes) {
  const chunks = [];
  if (bytes.length < 8 || !PNG_SIG.every((b, i) => bytes[i] === b)) return chunks;
  let pos = 8;
  while (pos + 8 <= bytes.length) {
    const len = u32BE(bytes, pos);
    const type = ascii(bytes, pos + 4, pos + 8);
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) break;
    chunks.push({ type, dataStart, dataEnd, start: pos, end: dataEnd + 4 });
    pos = dataEnd + 4;
    if (type === 'IEND') break;
  }
  return chunks;
}

function pngChunk(type, data) {
  const len = data.length;
  const out = new Uint8Array(12 + len);
  setU32BE(out, 0, len);
  out.set(utf8(type), 4);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  setU32BE(out, 8 + len, crc);
  return out;
}

// tEXt chunk: keyword NUL Latin-1 text. Returns null when the text is not
// representable in Latin-1 — callers must route those fields to iTXt
// instead, never silently corrupt them.
export function makeTextChunk(keyword, text) {
  if (!isLatin1Text(text)) return null;
  const kw = latin1(String(keyword).slice(0, 79));
  const tx = latin1(String(text || ''));
  const data = new Uint8Array(kw.length + 1 + tx.length);
  data.set(kw, 0);
  data[kw.length] = 0;
  data.set(tx, kw.length + 1);
  return pngChunk('tEXt', data);
}

// iTXt chunk: keyword NUL compressionFlag compressionMethod languageTag NUL
// translatedKeyword NUL UTF-8 text. Used for the XMP packet and for any
// field whose text is not Latin-1.
export function makeItxtChunk(keyword, text, languageTag = '', translatedKeyword = '') {
  const kw = latin1(String(keyword).slice(0, 79));
  const lang = utf8(languageTag);
  const trans = utf8(translatedKeyword);
  const tx = utf8(String(text || ''));
  const data = new Uint8Array(kw.length + 1 + 1 + 1 + lang.length + 1 + trans.length + 1 + tx.length);
  let w = 0;
  data.set(kw, w); w += kw.length;
  data[w++] = 0; // NUL after keyword
  data[w++] = 0; // compression flag: uncompressed
  data[w++] = 0; // compression method
  data.set(lang, w); w += lang.length;
  data[w++] = 0; // NUL after language tag
  data.set(trans, w); w += trans.length;
  data[w++] = 0; // NUL after translated keyword
  data.set(tx, w);
  return pngChunk('iTXt', data);
}

// Drop our owned tEXt/iTXt chunks from a parsed PNG, keeping the rest.
export function stripPngMetadataChunks(bytes, chunks) {
  const keep = [];
  for (const c of chunks) {
    if ((c.type === 'tEXt' || c.type === 'iTXt') && c.dataStart < c.dataEnd) {
      let nul = c.dataStart;
      while (nul < c.dataEnd && bytes[nul] !== 0) nul++;
      const keyword = ascii(bytes, c.dataStart, nul).toLowerCase();
      if (PNG_OWNED_KEYWORDS.has(keyword)) continue;
    }
    keep.push(c);
  }
  return keep;
}

export function embedPngBytes(arrayBuffer, meta) {
  const bytes = new Uint8Array(arrayBuffer);
  const chunks = parsePngChunks(bytes);
  if (!chunks.length) throw new Error('Not a PNG file');
  const kept = stripPngMetadataChunks(bytes, chunks);
  const iend = kept.find((c) => c.type === 'IEND');
  const before = kept.filter((c) => c !== iend);

  const add = [];
  const putField = (keyword, value) => {
    if (!value) return;
    const textChunk = makeTextChunk(keyword, value);
    if (textChunk) add.push(textChunk);
    else add.push(makeItxtChunk(keyword, value)); // non-Latin-1 → UTF-8 iTXt
  };
  putField('Title', meta?.title || '');
  putField('Description', meta?.description || '');
  const keywords = (meta?.keywords || []).filter(Boolean);
  if (keywords.length) putField('Keywords', keywords.join(', '));
  putField('Comment', meta?.description || '');
  // Full XMP packet as iTXt (UTF-8).
  add.push(makeItxtChunk('XML:com.adobe.xmp', buildXmpPacket(meta, 'image/png')));

  const parts = [new Uint8Array(PNG_SIG)];
  for (const c of before) parts.push(bytes.subarray(c.start, c.end));
  parts.push(...add);
  if (iend) parts.push(bytes.subarray(iend.start, iend.end));
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let w = 0;
  for (const p of parts) { out.set(p, w); w += p.length; }
  return out;
}

// ---------------------------------------------------------------------------
// SVG: <metadata> block with an XMP packet (strip-first, single block)
// ---------------------------------------------------------------------------

export function embedSvgText(text, meta) {
  let svg = String(text);
  // Strip any existing <metadata> block so re-embedding never duplicates it.
  svg = svg.replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
  // Replace existing <title> / <desc> with the new values (strip-first).
  svg = svg.replace(/<title[\s\S]*?<\/title>/gi, '');
  svg = svg.replace(/<desc[\s\S]*?<\/desc>/gi, '');
  const rdf = buildXmpRdf(meta, 'image/svg+xml');
  const metadata =
    '<metadata>' +
    `<?xpacket begin="\uFEFF" id="${XMP_PACKET_ID}"?>\n` +
    '<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="XMP Core 4.4.0">\n' +
    rdf +
    '\n</x:xmpmeta>\n<?xpacket end="w"?>' +
    '</metadata>';
  const inner =
    `<title>${escapeXml(meta?.title || '')}</title>` +
    `<desc>${escapeXml(meta?.description || '')}</desc>` +
    metadata;
  const m = svg.match(/<svg\b[^>]*>/i);
  if (!m) throw new Error('Not an SVG file');
  const at = m.index + m[0].length;
  return svg.slice(0, at) + inner + svg.slice(at);
}

export function embedSvgBytes(arrayBuffer, meta) {
  const text = new TextDecoder().decode(arrayBuffer);
  return utf8(embedSvgText(text, meta));
}

// ---------------------------------------------------------------------------
// EPS / AI (PostScript): DSC lines + XMP packet, binary-header offset fix
// ---------------------------------------------------------------------------

export function hasBinaryEpsHeader(bytes) {
  return bytes.length >= 30 &&
    bytes[0] === 0xc5 && bytes[1] === 0xd0 && bytes[2] === 0xd3 && bytes[3] === 0xc6;
}

// Split PostScript text into lines, keeping each line's ending. DSC work
// must preserve the file's dominant line ending (real Illustrator EPS
// files are CRLF); the old code always inserted LF-only lines.
function splitPsLines(text) {
  const out = [];
  let start = 0;
  while (start < text.length) {
    const nl = text.indexOf('\n', start);
    if (nl === -1) { out.push({ content: text.slice(start), ending: '' }); break; }
    const hasCr = nl > start && text[nl - 1] === '\r';
    out.push({ content: text.slice(start, hasCr ? nl - 1 : nl), ending: hasCr ? '\r\n' : '\n' });
    start = nl + 1;
  }
  return out;
}

function joinPsLines(lines) {
  return lines.map((l) => l.content + l.ending).join('');
}

// The line ending the file's header uses (CRLF for real Illustrator EPS).
function detectPsEol(text) {
  return text.slice(0, 4096).includes('\r\n') ? '\r\n' : '\n';
}

// Set (or insert) one DSC line. The replacement is done by line surgery,
// not String.replace, so `$&` / `$'` / `` $` `` in the metadata cannot be
// read as back-references and corrupt the line (the old regex version had
// exactly that latent bug). The line ending is normalised to the file's own.
function setDscLine(text, key, value, eol = '\n') {
  const lines = splitPsLines(text);
  const idx = lines.findIndex((l) => l.content.startsWith(key));
  if (idx !== -1) {
    // Replace in place, normalising the line ending to the file's own.
    lines[idx] = { content: value, ending: lines[idx].ending ? eol : lines[idx].ending };
    return joinPsLines(lines);
  }
  lines.splice(1, 0, { content: value, ending: eol });
  return joinPsLines(lines);
}

// Wrap keywords into %%Keywords: + %%+ continuation lines, each at most
// 200 chars (DSC lines should stay well under the 255-char limit — the old
// code wrote all 25 keywords on ONE ~400-500 char line). A %%+ line is a
// pure continuation (concatenated verbatim), so the ', ' separator is kept
// at the END of the line being continued — otherwise the last keyword of
// one line and the first of the next would merge into one.
function wrapDscKeywords(keywords) {
  const MAX = 200;
  const clean = (keywords || [])
    .filter(Boolean)
    .map((k) => String(k).replace(/[\r\n]+/g, ' ').trim())
    .filter(Boolean);
  const joined = clean.join(', ');
  const lines = [];
  let prefix = '%%Keywords: ';
  let rest = joined;
  while (rest.length > 0) {
    const avail = MAX - prefix.length;
    if (rest.length <= avail) { lines.push(prefix + rest); rest = ''; break; }
    // Break after a ', ' separator that still ends within the line.
    const cut = rest.lastIndexOf(', ', avail - 2);
    if (cut === -1) {
      // One keyword alone exceeds the line: keep it whole, separator and
      // all, on its own line.
      const comma = rest.indexOf(', ');
      if (comma === -1) { lines.push(prefix + rest); rest = ''; }
      else { lines.push(prefix + rest.slice(0, comma + 2)); rest = rest.slice(comma + 2); }
    } else {
      lines.push(prefix + rest.slice(0, cut + 2));
      rest = rest.slice(cut + 2);
    }
    prefix = '%%+ ';
  }
  if (!lines.length) lines.push('%%Keywords: ');
  return lines;
}

// Replace the old %%Keywords line AND any %%+ lines immediately after it
// (by DSC rules those belong to the Keywords comment), so re-embedding is
// idempotent instead of accumulating continuation lines.
function setDscKeywords(text, keywords, eol = '\n') {
  const lines = splitPsLines(text);
  const block = wrapDscKeywords(keywords).map((content) => ({ content, ending: eol }));
  const idx = lines.findIndex((l) => l.content.startsWith('%%Keywords:'));
  if (idx === -1) {
    lines.splice(1, 0, ...block);
  } else {
    let end = idx + 1;
    while (end < lines.length && lines[end].content.startsWith('%%+')) end++;
    lines.splice(idx, end - idx, ...block);
  }
  return joinPsLines(lines);
}

// The XMP packet for EPS, Adobe-style: one RDF element per line (the old
// code wrote the whole RDF on ONE ~1500-char line) and the real UTF-8 BOM
// bytes in the xpacket begin attribute. In the latin1-encoded PS section
// the BOM is the three characters U+00EF U+00BB U+00BF, which latin1()
// encodes to exactly EF BB BF — the same bytes Illustrator writes. (The
// old code used U+FEFF here, which latin1() replaced with a literal '?'.)
function epsXmpBlock(meta, eol = '\n') {
  const rdfLines = buildXmpRdfMultiline({ ...meta, asciiSafe: true }, 'application/postscript');
  const lines = [
    '%BeginXMLPacket',
    `<?xpacket begin="\u00EF\u00BB\u00BF" id="${XMP_PACKET_ID}"?>`,
    '<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="XMP Core 4.4.0">',
    ...rdfLines,
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
    '%EndXMLPacket',
  ];
  return lines.join(eol) + eol;
}

export function embedEpsBytes(arrayBuffer, meta) {
  const bytes = new Uint8Array(arrayBuffer);
  const isBinary = hasBinaryEpsHeader(bytes);
  let psStart = 0;
  let psLength = bytes.length;
  if (isBinary) {
    psStart = u32LE(bytes, 4);
    psLength = u32LE(bytes, 8);
    if (psStart < 30 || psStart + psLength > bytes.length) {
      throw new Error('Binary EPS header points outside the file');
    }
  }
  const textEnd = psStart + psLength;
  let text = ascii(bytes, psStart, textEnd);
  if (!text.startsWith('%!PS-Adobe')) throw new Error('Not an EPS/AI PostScript file');

  // Real Illustrator EPS files are CRLF; the old code always inserted
  // LF-only DSC lines and XMP packets into them (mixed line endings).
  const eol = detectPsEol(text);
  const keywords = (meta?.keywords || []).filter(Boolean);
  // DSC values must stay on one line: strip CR/LF from the metadata.
  const dsc = (v) => latin1(String(v || '').replace(/[\r\n]+/g, ' ')).reduce((s, b) => s + String.fromCharCode(b), '');
  text = setDscLine(text, '%%Title:', `%%Title: ${dsc(meta?.title || '')}`, eol);
  text = setDscLine(text, '%%Creator:', `%%Creator: ${SOFTWARE_NAME}`, eol);
  text = setDscKeywords(text, keywords, eol);
  text = setDscLine(text, '%%Description:', `%%Description: ${dsc(meta?.description || '')}`, eol);

  const block = epsXmpBlock(meta, eol);
  const beginIdx = text.indexOf('%BeginXMLPacket');
  if (beginIdx !== -1) {
    const endIdx = text.indexOf('%EndXMLPacket', beginIdx);
    if (endIdx !== -1) {
      const after = text.indexOf('\n', endIdx);
      text = text.slice(0, beginIdx) + block + text.slice(after === -1 ? text.length : after + 1);
    } else {
      text += block;
    }
  } else {
    const m = text.match(/^%%EndComments[^\n]*\n/m);
    if (m) {
      const at = m.index + m[0].length;
      text = text.slice(0, at) + block + text.slice(at);
    } else {
      const firstNl = text.indexOf('\n');
      text = firstNl === -1 ? text + eol + block : text.slice(0, firstNl + 1) + block + text.slice(firstNl + 1);
    }
  }

  const newText = latin1(text);
  if (!isBinary) return newText;

  // Binary EPS: fix the header offsets by the byte delta and recompute the
  // 16-bit checksum over bytes 0..27.
  const delta = newText.length - psLength;
  const out = new Uint8Array(bytes.length + delta);
  out.set(bytes.subarray(0, 30), 0);
  setU32LE(out, 8, psLength + delta);
  const wmfStart = u32LE(bytes, 12);
  if (wmfStart) setU32LE(out, 12, wmfStart + delta);
  const tiffStart = u32LE(bytes, 20);
  if (tiffStart) setU32LE(out, 20, tiffStart + delta);
  out.set(newText, psStart);
  out.set(bytes.subarray(textEnd), psStart + newText.length);
  let sum = 0;
  for (let i = 0; i < 28; i++) sum += out[i];
  setU16LE(out, 28, sum & 0xffff);
  return out;
}

// ---------------------------------------------------------------------------
// PSD: image-resource blocks 1060 (XMP) / 1028 (IPTC), replace-don't-append
// ---------------------------------------------------------------------------

function buildPsdResource(id, data) {
  const padded = data.length + (data.length % 2 ? 1 : 0);
  const block = new Uint8Array(4 + 2 + 2 + 4 + padded);
  block.set(utf8('8BIM'), 0);
  block[4] = (id >> 8) & 0xff; block[5] = id & 0xff;
  block[6] = 0x00; // empty Pascal name
  block[7] = 0x00; // pad byte (name field must be even)
  setU32BE(block, 8, data.length);
  block.set(data, 12);
  return block;
}

export function embedPsdBytes(arrayBuffer, meta) {
  const bytes = new Uint8Array(arrayBuffer);
  if (bytes.length < 34 || ascii(bytes, 0, 4) !== '8BPS') {
    throw new Error('Not a PSD file');
  }
  const cmdLen = u32BE(bytes, 26);
  const resLenPos = 30 + cmdLen;
  if (resLenPos + 4 > bytes.length) throw new Error('Truncated PSD color-mode section');
  const resLen = u32BE(bytes, resLenPos);
  const resStart = resLenPos + 4;
  const resEnd = resStart + resLen;
  if (resEnd > bytes.length) throw new Error('Truncated PSD resource section');

  const kept = [];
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
    const blockEnd = dataStart + size + (size % 2 ? 1 : 0);
    if (blockEnd > resEnd) break;
    if (id !== 1060 && id !== 1028) kept.push([pos, blockEnd]);
    pos = blockEnd;
  }

  const xmpBlock = buildPsdResource(1060, utf8(buildXmpPacket(meta, 'image/vnd.adobe.photoshop')));
  const iptcBlock = buildPsdResource(1028, buildIptcData(meta));
  const newResLen = kept.reduce((s, [a, b]) => s + (b - a), 0) + xmpBlock.length + iptcBlock.length;
  const out = new Uint8Array(bytes.length - resLen + newResLen);
  out.set(bytes.subarray(0, resLenPos), 0);
  setU32BE(out, resLenPos, newResLen);
  let w = resLenPos + 4;
  for (const [a, b] of kept) { out.set(bytes.subarray(a, b), w); w += b - a; }
  out.set(xmpBlock, w); w += xmpBlock.length;
  out.set(iptcBlock, w); w += iptcBlock.length;
  out.set(bytes.subarray(resEnd), w);
  return out;
}

// ---------------------------------------------------------------------------
// PDF: byte-preserving XMP injection
// ---------------------------------------------------------------------------
// Illustrator .ai files (and most PDFs) already carry a /Metadata stream
// with a full XMP packet. pdf-lib's load+save rewrites the whole file and
// drops objects it does not model — notably the catalog's /PieceInfo
// (Illustrator's private data) — and writes NO XMP stream at all, only the
// legacy Info dict, which Illustrator's File Info does not read. So for
// files that already have a Metadata stream we never rewrite the file: we
// update the owned fields inside the existing XMP packet and either write
// it back in place (padding the slack with spaces, Adobe's standard trick)
// or, when it no longer fits, append a new Metadata stream via a PDF
// incremental update (original bytes untouched, new xref stream).
// Files with no Metadata stream keep the pdf-lib path below.

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function lastIndexOfBytes(haystack, needle) {
  for (let i = haystack.length - needle.length; i >= 0; i--) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) { ok = false; break; }
    }
    if (ok) return i;
  }
  return -1;
}

// Parse a PDF dict starting at `<<`. Returns the index just past the
// matching `>>`, or -1. Handles nested dicts, literal strings, hex
// strings and % comments.
function scanPdfDict(s, start) {
  let depth = 0;
  let i = start;
  while (i < s.length - 1) {
    const ch = s[i];
    if (ch === '%') {
      const nl = s.indexOf('\n', i);
      i = nl === -1 ? s.length : nl + 1;
      continue;
    }
    if (ch === '(') {
      let d = 1;
      i++;
      while (i < s.length && d > 0) {
        if (s[i] === '\\') { i += 2; continue; }
        if (s[i] === '(') d++;
        else if (s[i] === ')') d--;
        i++;
      }
      continue;
    }
    if (ch === '<') {
      if (s[i + 1] === '<') { depth++; i += 2; continue; }
      const gt = s.indexOf('>', i + 1);
      i = gt === -1 ? s.length : gt + 1;
      continue;
    }
    if (ch === '>' && s[i + 1] === '>') {
      depth--;
      i += 2;
      if (depth === 0) return i;
      continue;
    }
    i++;
  }
  return -1;
}

// Find the file's /Metadata stream object (if any). Returns
// { num, streamStart, streamEnd, filter } or null. The stream object
// header is plain text even in xref-stream files whose catalog lives in
// a compressed object stream, so no xref parsing is needed here.
export function findPdfMetadataStream(bytes) {
  const s = ascii(bytes, 0, bytes.length);
  const re = /(?:^|[\r\n])(\d+)\s+0\s+obj\s*<</g;
  let m;
  // Keep the LAST match: in an incrementally updated PDF the last
  // definition of an object is the current one.
  let last = null;
  while ((m = re.exec(s))) {
    const num = Number(m[1]);
    const dictStart = s.indexOf('<<', m.index);
    const dictEnd = scanPdfDict(s, dictStart);
    if (dictEnd === -1) continue;
    const dict = s.slice(dictStart, dictEnd);
    if (!/\/Type\s*\/Metadata\b/.test(dict)) continue;
    const after = s.slice(dictEnd);
    const sm = /^\s*stream(\r\n|\n|\r)/.exec(after);
    if (!sm) continue;
    const streamStart = dictEnd + sm[0].length;
    const lm = /\/Length\s+(\d+)/.exec(dict);
    let streamEnd;
    if (lm) streamEnd = streamStart + Number(lm[1]);
    else {
      const em = /\r?\nendstream/.exec(s.slice(streamStart));
      if (!em) continue;
      streamEnd = streamStart + em.index;
    }
    if (streamEnd > bytes.length) continue;
    const fm = /\/Filter\s*(\/[A-Za-z0-9]+|\[[^\]]*\])/.exec(dict);
    last = { num, dictStart, dictEnd, streamStart, streamEnd, filter: fm ? fm[1] : null };
  }
  return last;
}

// Replace-or-insert our owned fields inside an existing XMP packet,
// preserving every other byte (thumbnails, history, producer, ...).
// Returns the new packet text, or null when the packet has no
// rdf:Description block to work on.
export function updateXmpPacketFields(packet, meta) {
  const title = String(meta?.title || '').replace(/[\r\n]+/g, ' ');
  const description = String(meta?.description || '').replace(/[\r\n]+/g, ' ');
  const keywords = (meta?.keywords || [])
    .filter(Boolean)
    .map((k) => String(k).replace(/[\r\n]+/g, ' ').trim())
    .filter(Boolean);
  const esc = escapeXml;
  const descRe = /<rdf:Description\b[^>]*>[\s\S]*?<\/rdf:Description>/g;
  let m;
  let target = null;
  while ((m = descRe.exec(packet))) {
    if (!target) target = m;
    if (m[0].includes('<dc:title')) { target = m; break; }
  }
  if (!target) return null;
  let desc = target[0];
  const openEnd = desc.indexOf('>');
  let openTag = desc.slice(0, openEnd + 1);
  const body = desc.slice(openEnd + 1, desc.length - '</rdf:Description>'.length);
  const indent = ((/\n([ \t]*)</.exec(body) || [])[1]) || '   ';
  // Make sure the namespaces our elements use are declared on the
  // Description tag (reusing any prefix the file already declares).
  const ensureNs = (preferred, uri) => {
    const found = new RegExp(`xmlns:([A-Za-z0-9_.-]+)="${escapeRegExp(uri)}"`).exec(openTag);
    if (found) return found[1];
    openTag = openTag.slice(0, -1) + ` xmlns:${preferred}="${uri}">`;
    return preferred;
  };
  const dcP = ensureNs('dc', 'http://purl.org/dc/elements/1.1/');
  const xmpP = ensureNs('xmp', 'http://ns.adobe.com/xap/1.0/');
  const psP = ensureNs('photoshop', 'http://ns.adobe.com/photoshop/1.0/');
  const upsert = (text, tag, element, anchorClose) => {
    const re = new RegExp(`<${escapeRegExp(tag)}>[\\s\\S]*?</${escapeRegExp(tag)}>`);
    if (re.test(text)) return text.replace(re, () => element);
    if (anchorClose) {
      const idx = text.indexOf(anchorClose);
      if (idx !== -1) {
        const at = idx + anchorClose.length;
        return text.slice(0, at) + '\n' + indent + element + text.slice(at);
      }
    }
    return '\n' + indent + element + text;
  };
  let b = body;
  b = upsert(b, `${dcP}:title`, `<${dcP}:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></${dcP}:title>`, null);
  b = upsert(b, `${dcP}:description`, `<${dcP}:description><rdf:Alt><rdf:li xml:lang="x-default">${esc(description)}</rdf:li></rdf:Alt></${dcP}:description>`, `</${dcP}:title>`);
  b = upsert(b, `${dcP}:subject`, `<${dcP}:subject><rdf:Bag>${keywords.map((k) => `<rdf:li>${esc(k)}</rdf:li>`).join('')}</rdf:Bag></${dcP}:subject>`, `</${dcP}:description>`);
  b = upsert(b, `${psP}:Headline`, `<${psP}:Headline>${esc(title)}</${psP}:Headline>`, `</${dcP}:subject>`);
  b = upsert(b, `${xmpP}:CreatorTool`, `<${xmpP}:CreatorTool>${esc(SOFTWARE_NAME)}</${xmpP}:CreatorTool>`, `</${psP}:Headline>`);
  desc = openTag + b + '</rdf:Description>';
  return packet.slice(0, target.index) + desc + packet.slice(target.index + target[0].length);
}

// Collapse the whitespace padding between </x:xmpmeta> and the closing
// xpacket PI to a single newline. Adobe packets carry generous trailing
// space padding; trimming it before measuring is what lets an updated
// packet fit back into its stream (the padding is re-added on write).
function normalizeXmpPacketPadding(packet) {
  return packet.replace(/(<\/x:xmpmeta>)[ \t\r\n]*(<\?xpacket end="w"\?>)/, '$1\n$2');
}

async function inflateBytes(bytes) {
  // Bare global (not globalThis): the react-app lint env does not know
  // `globalThis`; typeof on an undeclared global is lint-safe.
  const DS = typeof DecompressionStream !== 'undefined' ? DecompressionStream : undefined;
  if (typeof DS !== 'function') throw new Error('DecompressionStream unavailable');
  const ds = new DS('deflate');
  const out = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(out);
}

// Encode a PDF string: literal (...) when printable ASCII (escaping
// parens/backslash), else UTF-16BE hex <FEFF...>. Mirrors pdf-lib.
function pdfString(value) {
  const s = String(value || '');
  if (/^[\x20-\x7e]*$/.test(s)) return `(${s.replace(/([()\\])/g, '\\$1')})`;
  let hex = 'FEFF';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c <= 0xffff) hex += c.toString(16).padStart(4, '0');
    else {
      const v = c - 0x10000;
      hex += (0xd800 + (v >> 10)).toString(16).padStart(4, '0');
      hex += (0xdc00 + (v & 0x3ff)).toString(16).padStart(4, '0');
    }
  }
  return `<${hex.toUpperCase()}>`;
}

function buildPdfInfoDict(meta) {
  const now = new Date();
  const pad2 = (n) => String(n).padStart(2, '0');
  const modDate = `D:${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;
  const keywords = (meta?.keywords || []).filter(Boolean);
  return (
    '<< ' +
    `/Title ${pdfString(meta?.title || '')} ` +
    `/Author ${pdfString(SOFTWARE_NAME)} ` +
    `/Subject ${pdfString(meta?.description || '')} ` +
    `/Keywords ${pdfString(keywords.join(' '))} ` +
    `/Creator ${pdfString(SOFTWARE_NAME)} ` +
    `/Producer ${pdfString(SOFTWARE_NAME)} ` +
    `/ModDate (${modDate}) ` +
    '>>'
  );
}

// Read the current xref stream's trailer info (startxref -> object).
// Returns { prev, size, root, info, infoNum, id, encrypt } or null when the
// file does not use an xref stream (classic xref tables are not supported
// for incremental update; the caller falls back to pdf-lib then).
function parsePdfXrefInfo(bytes) {
  const tailStart = Math.max(0, bytes.length - 8192);
  const s = ascii(bytes, tailStart, bytes.length);
  const matches = [...s.matchAll(/startxref\s*(\d+)/g)];
  if (!matches.length) return null;
  const offset = Number(matches[matches.length - 1][1]);
  const objText = ascii(bytes, offset, Math.min(bytes.length, offset + 4096));
  const hm = /^(\d+)\s+0\s+obj\s*<</.exec(objText);
  if (!hm) return null;
  const dictStart = objText.indexOf('<<');
  const dictEnd = scanPdfDict(objText, dictStart);
  if (dictEnd === -1) return null;
  const dict = objText.slice(dictStart, dictEnd);
  if (!/\/Type\s*\/XRef\b/.test(dict)) return null;
  const size = /\/Size\s+(\d+)/.exec(dict);
  const root = /\/Root\s+(\d+)\s+0\s+R/.exec(dict);
  const info = /\/Info\s+(\d+)\s+0\s+R/.exec(dict);
  const id = /\/ID\s*(\[[^\]]*\])/.exec(dict);
  if (!size || !root) return null;
  return {
    prev: offset,
    size: Number(size[1]),
    root: `${root[1]} 0 R`,
    info: info ? `${info[1]} 0 R` : null,
    infoNum: info ? Number(info[1]) : null,
    id: id ? id[1] : null,
    encrypt: /\/Encrypt\b/.test(dict),
  };
}

// Append a PDF incremental update: new versions of the given objects plus
// a new xref stream, leaving every original byte untouched. `objects` is
// [{ num, body }] where body is the object content without `endobj`.
function appendPdfIncrementalUpdate(bytes, objects, xrefInfo) {
  const enc = new TextEncoder();
  const chunks = [];
  let pos = bytes.length;
  const push = (u8) => { chunks.push(u8); pos += u8.length; };
  if (bytes[bytes.length - 1] !== 0x0a) push(enc.encode('\n'));
  const offsets = [];
  for (const obj of objects) {
    offsets.push({ num: obj.num, offset: pos });
    push(enc.encode(`${obj.num} 0 obj\n`));
    push(obj.body instanceof Uint8Array ? obj.body : enc.encode(obj.body));
    push(enc.encode('\nendobj\n'));
  }
  const xrefNum = Math.max(xrefInfo.size, ...offsets.map((o) => o.num + 1));
  const xrefOffset = pos;
  offsets.push({ num: xrefNum, offset: xrefOffset });
  const entries = [];
  for (const o of offsets) {
    entries.push(1, (o.offset >> 24) & 0xff, (o.offset >> 16) & 0xff, (o.offset >> 8) & 0xff, o.offset & 0xff, 0, 0);
  }
  const indexParts = offsets.map((o) => `${o.num} 1`).join(' ');
  const dict = [
    '<<',
    '/Type /XRef',
    `/Size ${xrefNum + 1}`,
    '/W [1 4 2]',
    `/Index [${indexParts}]`,
    `/Prev ${xrefInfo.prev}`,
    `/Root ${xrefInfo.root}`,
    ...(xrefInfo.info ? [`/Info ${xrefInfo.info}`] : []),
    ...(xrefInfo.id ? [`/ID ${xrefInfo.id}`] : []),
    `/Length ${entries.length}`,
    '>>',
  ].join('\n');
  push(enc.encode(`${xrefNum} 0 obj\n${dict}\nstream\n`));
  push(new Uint8Array(entries));
  push(enc.encode('\nendstream\nendobj\n'));
  push(enc.encode(`startxref\n${xrefOffset}\n%%EOF\n`));
  const total = bytes.length + chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  out.set(bytes, 0);
  let w = bytes.length;
  for (const c of chunks) { out.set(c, w); w += c.length; }
  return out;
}

// Byte-preserving PDF/XMP embed. Returns the new file bytes, or null when
// this route does not apply (no Metadata stream) or cannot be done safely
// (the caller falls back to the pdf-lib path). The in-place branch leaves
// the Info dict untouched — it usually lives in a compressed object
// stream, and the XMP is what Illustrator and stock sites read. The
// incremental branch rewrites the Info dict fresh (CreationDate is not
// preserved there).
export async function embedPdfPreserving(file, meta) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const found = findPdfMetadataStream(bytes);
  if (!found) return null;
  let packet = null;
  if (!found.filter) {
    packet = new TextDecoder('utf-8').decode(bytes.subarray(found.streamStart, found.streamEnd));
  } else if (found.filter === '/FlateDecode') {
    try {
      const raw = await inflateBytes(bytes.subarray(found.streamStart, found.streamEnd));
      packet = new TextDecoder('utf-8').decode(raw);
    } catch { packet = null; }
  }
  let newPacket = packet ? updateXmpPacketFields(packet, meta) : null;
  if (!newPacket) newPacket = buildXmpPacket(meta, 'application/pdf');
  newPacket = normalizeXmpPacketPadding(newPacket);
  const newPacketBytes = new TextEncoder().encode(newPacket);
  const streamLen = found.streamEnd - found.streamStart;
  // In place when the stream is unfiltered and the new packet fits.
  if (!found.filter && newPacketBytes.length <= streamLen) {
    const out = new Uint8Array(bytes);
    const endPi = new TextEncoder().encode('<?xpacket end="w"?>');
    const endPos = lastIndexOfBytes(newPacketBytes, endPi);
    if (endPos !== -1) {
      // Pad with spaces BEFORE the closing xpacket PI (Adobe's convention),
      // so the packet keeps its exact byte length and every offset stays valid.
      out.set(newPacketBytes.subarray(0, endPos), found.streamStart);
      const padStart = found.streamStart + endPos;
      const padEnd = found.streamStart + streamLen - endPi.length;
      out.fill(0x20, padStart, padEnd);
      out.set(endPi, padEnd);
    } else {
      out.set(newPacketBytes, found.streamStart);
      out.fill(0x20, found.streamStart + newPacketBytes.length, found.streamEnd);
    }
    return out;
  }
  // Otherwise: incremental update — new Metadata stream under the same
  // object number (the catalog keeps pointing at it) + fresh Info dict +
  // new xref stream. Every original byte stays untouched.
  const xrefInfo = parsePdfXrefInfo(bytes);
  if (!xrefInfo || xrefInfo.encrypt) return null;
  const enc = new TextEncoder();
  const metaDict = `<< /Type /Metadata /Subtype /XML /Length ${newPacketBytes.length} >>\nstream\n`;
  const metaBody = new Uint8Array(enc.encode(metaDict).length + newPacketBytes.length + enc.encode('\nendstream').length);
  metaBody.set(enc.encode(metaDict), 0);
  metaBody.set(newPacketBytes, enc.encode(metaDict).length);
  metaBody.set(enc.encode('\nendstream'), enc.encode(metaDict).length + newPacketBytes.length);
  const objects = [{ num: found.num, body: metaBody }];
  if (xrefInfo.infoNum) {
    objects.push({ num: xrefInfo.infoNum, body: enc.encode(buildPdfInfoDict(meta)) });
  } else {
    objects.push({ num: xrefInfo.size, body: enc.encode(buildPdfInfoDict(meta)) });
    xrefInfo.info = `${xrefInfo.size} 0 R`;
  }
  return appendPdfIncrementalUpdate(bytes, objects, xrefInfo);
}

async function embedPdfBytes(file, meta) {
  // Byte-preserving XMP injection first: files that already carry a
  // /Metadata stream keep every original byte (PieceInfo included).
  try {
    const preserving = await embedPdfPreserving(file, meta);
    if (preserving) return preserving;
  } catch (err) {
    console.warn('[embed] byte-preserving PDF path failed, using pdf-lib:', err?.message);
  }
  const { PDFDocument } = await import('pdf-lib');
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes);
  doc.setTitle(meta?.title || '');
  doc.setAuthor(SOFTWARE_NAME);
  doc.setSubject(meta?.description || '');
  doc.setKeywords(meta?.keywords || []);
  doc.setCreator(SOFTWARE_NAME);
  doc.setProducer(SOFTWARE_NAME);
  return new Uint8Array(await doc.save());
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const EMBEDDABLE_EXTS = ['jpg', 'jpeg', 'png', 'svg', 'pdf', 'eps', 'ai', 'psd'];

// Plan-like first arguments: the plan/tier call shape. (Extension names
// never collide with these, so a single plan-like arg is unambiguous.)
const PLAN_NAMES = ['free', 'pro', 'plus', 'all', 'none'];

// Whether embedding is allowed — TWO call shapes, both live in the repo:
//   isEmbedAllowed(plan, embedTier) — GeneratorWorkbench's plan gate
//     (plan 'free' + tier 'all' → true; tier 'none' → false).
//   isEmbedAllowed(ext) — extension check ('jpg', '.png' → true).
// The metadata rewrite shipped only the extension shape, so the workbench's
// plan/tier call silently returned false for every user and made embed
// admin-only (canEmbed fell back to isAdmin). Both shapes must keep working.
export function isEmbedAllowed(a, b) {
  const isPlanShape =
    b !== undefined ||
    Array.isArray(a) ||
    (typeof a === 'string' && PLAN_NAMES.includes(a.toLowerCase()));
  if (isPlanShape) return isEmbedAllowedForPlan(a, b);
  return EMBEDDABLE_EXTS.includes(String(a || '').toLowerCase().replace(/^\./, ''));
}

// The pre-rewrite plan/tier semantics, restored verbatim:
// 'none' → never, 'all' → every plan, array → membership, otherwise the
// tier must match the plan (a 'pro' tier also covers 'plus').
function isEmbedAllowedForPlan(plan, embedTier) {
  if (!embedTier || embedTier === 'none') return false;
  if (embedTier === 'all') return true;
  if (Array.isArray(embedTier)) return embedTier.includes(plan);
  return (
    embedTier === plan ||
    (embedTier === 'free' && plan === 'free') ||
    (embedTier === 'pro' && ['pro', 'plus'].includes(plan))
  );
}

// Whether a file may be embedded — TWO call shapes, both live in the repo:
//   isEmbedFileAllowed(fileName, types) — GeneratorWorkbench passes the
//     filename STRING plus the admin per-type map (embedConfig.types).
//   isEmbedFileAllowed(file) — a File/Blob-like object (the metadata
//     round's shape).
// The rewrite shipped only the File-object shape, so the workbench's
// string call read `.name` off a string (undefined) and returned false
// for EVERY file — the ZIP silently got the original files. The admin
// per-type map is restored too: types[ext] === false blocks that type,
// an absent entry (or no map at all) allows it.
export function isEmbedFileAllowed(fileOrName, types) {
  const name = typeof fileOrName === 'string' ? fileOrName : fileOrName?.name || '';
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  if (!isEmbedAllowed(ext)) return false;
  if (!types) return true;
  if (types[ext] !== undefined) return types[ext];
  return true;
}

// Embed metadata and report the outcome. NEVER throws and NEVER loses the
// file: on any failure (unsupported format, corrupt bytes, pdf-lib error)
// the original file is returned with embedded: false and a reason.
export async function embedMetadataWithReport(file, meta, options = {}) {
  const name = file?.name || '';
  const type = file?.type || '';
  try {
    const norm = {
      title: meta?.title || '',
      description: meta?.description || '',
      keywords: (meta?.keywords || []).filter(Boolean),
    };
    let out = null;
    if (/\.(jpe?g)$/i.test(name) || type === 'image/jpeg') {
      out = embedJpegBytes(await file.arrayBuffer(), norm);
    } else if (/\.png$/i.test(name) || type === 'image/png') {
      out = embedPngBytes(await file.arrayBuffer(), norm);
    } else if (/\.svg$/i.test(name) || type === 'image/svg+xml') {
      out = embedSvgBytes(await file.arrayBuffer(), norm);
    } else if (/\.psd$/i.test(name) || type === 'image/vnd.adobe.photoshop') {
      out = embedPsdBytes(await file.arrayBuffer(), norm);
    } else if (/\.pdf$/i.test(name) || type === 'application/pdf') {
      out = await embedPdfBytes(file, norm);
    } else if (/\.(eps|ai)$/i.test(name)) {
      // PDF-based .ai files go through the PDF path; PostScript .ai/.eps
      // get DSC + XMP injection.
      const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
      if (ascii(head, 0, 5) === '%PDF-') out = await embedPdfBytes(file, norm);
      else out = embedEpsBytes(await file.arrayBuffer(), norm);
    }
    if (!out) return { blob: file, embedded: false, reason: 'unsupported' };
    return {
      blob: new Blob([out], { type: file.type || 'application/octet-stream' }),
      embedded: true,
      reason: null,
    };
  } catch (err) {
    console.warn('[embed] failed, keeping original file:', err?.message);
    return { blob: file, embedded: false, reason: err?.message || 'embed failed' };
  }
}

// Backwards-compatible wrapper: returns the embedded Blob, or the original
// file when embedding is unsupported or fails. Never throws.
export async function embedMetadata(file, meta, options = {}) {
  const result = await embedMetadataWithReport(file, meta, options);
  return result.blob;
}
