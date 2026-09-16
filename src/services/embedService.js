// Browser-side metadata embed for JPG/PNG
// Writes Title, Description, Keywords into EXIF/XMP/IPTC where possible.
// For MVP: JPG via piexifjs (EXIF), PNG via tEXt/zTXt chunks.

import piexif from 'piexifjs';

function ensureExifObj(raw) {
  try {
    const o = piexif.load(raw);
    if (!o['0th']) o['0th'] = {};
    if (!o['Exif']) o['Exif'] = {};
    if (!o['GPS']) o['GPS'] = {};
    if (!o['1st']) o['1st'] = {};
    if (!o['thumbnail']) o['thumbnail'] = null;
    return o;
  } catch {
    return { '0th': {}, 'Exif': {}, 'GPS': {}, '1st': {}, 'thumbnail': null };
  }
}

// PNG tEXt injection helpers
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();
function crc32(buf, start, len) {
  let c = 0xffffffff;
  for (let i = start; i < start + len; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function strToBytes(s) {
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 0xff;
  return a;
}
function makeTextChunk(keyword, text) {
  const kw = strToBytes(String(keyword).slice(0, 79));
  const tx = strToBytes(String(text || ''));
  const data = new Uint8Array(kw.length + 1 + tx.length);
  data.set(kw, 0);
  data[kw.length] = 0;
  data.set(tx, kw.length + 1);
  const type = strToBytes('tEXt');
  const len = data.length;
  const chunk = new Uint8Array(12 + len);
  chunk[0] = (len >>> 24) & 0xff; chunk[1] = (len >>> 16) & 0xff; chunk[2] = (len >>> 8) & 0xff; chunk[3] = len & 0xff;
  chunk.set(type, 4);
  chunk.set(data, 8);
  const crc = crc32(chunk, 4, 4 + len);
  chunk[8 + len] = (crc >>> 24) & 0xff; chunk[9 + len] = (crc >>> 16) & 0xff; chunk[10 + len] = (crc >>> 8) & 0xff; chunk[11 + len] = crc & 0xff;
  return chunk;
}
function injectPngText(buffer, fields) {
  const src = new Uint8Array(buffer);
  for (let i = 0; i < 8; i++) if (src[i] !== PNG_SIG[i]) throw new Error('Not a PNG');
  const chunks = [];
  let pos = 8;
  let iendPos = -1;
  while (pos + 8 <= src.length) {
    const len = (src[pos] << 24) | (src[pos + 1] << 16) | (src[pos + 2] << 8) | src[pos + 3];
    const type = String.fromCharCode(src[pos + 4], src[pos + 5], src[pos + 6], src[pos + 7]);
    const total = 12 + len;
    if (type === 'IEND') { iendPos = pos; break; }
    chunks.push(src.slice(pos, pos + total));
    pos += total;
  }
  if (iendPos < 0) throw new Error('PNG IEND not found');
  const add = [];
  if (fields.Title) add.push(makeTextChunk('Title', fields.Title));
  if (fields.Description) add.push(makeTextChunk('Description', fields.Description));
  if (fields.Keywords) add.push(makeTextChunk('Keywords', fields.Keywords));
  // also add standard 'Comment' as alias for Description for wider viewer support
  if (fields.Description) add.push(makeTextChunk('Comment', fields.Description));
  const iend = src.slice(iendPos);
  let size = 8;
  for (const c of chunks) size += c.length;
  for (const c of add) size += c.length;
  size += iend.length;
  const out = new Uint8Array(size);
  out.set(src.slice(0, 8), 0);
  let off = 8;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  for (const c of add) { out.set(c, off); off += c.length; }
  out.set(iend, off);
  return out.buffer;
}

function escapeXml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function injectSvgMetadata(svgText, fields) {
  let out = String(svgText || '');
  // Remove existing title/desc/metadata to avoid duplication
  out = out.replace(/<title>[\s\S]*?<\/title>/gi, '').replace(/<desc>[\s\S]*?<\/desc>/gi, '').replace(/<metadata>[\s\S]*?<\/metadata>/gi, '');
  const kwArray = String(fields.keywords || '').split(',').map((k) => k.trim()).filter(Boolean).slice(0, 50);
  const kwRdf = kwArray.map((k) => `<rdf:li>${escapeXml(k)}</rdf:li>`).join('');
  const metaBlock = `<metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/"><rdf:Description rdf:about=""><dc:title>${escapeXml(fields.title || '')}</dc:title><dc:description>${escapeXml(fields.description || '')}</dc:description><dc:subject><rdf:Bag>${kwRdf}</rdf:Bag></dc:subject></rdf:Description></rdf:RDF></metadata>`;
  const titleTag = fields.title ? `<title>${escapeXml(fields.title)}</title>` : '';
  const descTag = fields.description ? `<desc>${escapeXml(fields.description)}</desc>` : '';
  // Inject after <svg ...> open tag
  const m = out.match(/<svg[^>]*>/i);
  if (!m) return out;
  const idx = m.index + m[0].length;
  return out.slice(0, idx) + titleTag + descTag + metaBlock + out.slice(idx);
}

export async function embedMetadata(file, meta) {
  const { title = '', description = '', keywords = [] } = meta || {};
  const kwString = Array.isArray(keywords) ? keywords.join(', ') : String(keywords || '');
  const isJpeg = /jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name);
  const isPng = /png/i.test(file.type) || /\.png$/i.test(file.name);

  const buffer = await file.arrayBuffer();

  if (isJpeg) {
    try {
      const dataUrl = `data:${file.type || 'image/jpeg'};base64,${arrayBufferToBase64(buffer)}`;
      const exifObj = ensureExifObj(dataUrl);
      if (!exifObj['0th']) exifObj['0th'] = {};
      if (!exifObj['Exif']) exifObj['Exif'] = {};
      if (title) exifObj['0th'][piexif.ImageIFD.ImageDescription] = String(title).slice(0, 200);
      exifObj['0th'][piexif.ImageIFD.Software] = 'CSV Tree';
      if (kwString) exifObj['0th'][piexif.ImageIFD.XPKeywords] = kwString.slice(0, 500);
      const userComment = [description && `Description: ${description}`, kwString && `Keywords: ${kwString}`].filter(Boolean).join('\n').slice(0, 1000);
      if (userComment) exifObj['Exif'][piexif.ExifIFD.UserComment] = userComment;
      const exifBytes = piexif.dump(exifObj);
      const newDataUrl = piexif.insert(exifBytes, dataUrl);
      const newBuffer = base64ToArrayBuffer(newDataUrl.split(',')[1]);
      return new Blob([newBuffer], { type: 'image/jpeg' });
    } catch (e) {
      console.error('JPEG embed failed:', file.name, e);
      throw new Error(`JPEG embed failed for ${file.name}: ${e.message}`);
    }
  }

  if (isPng) {
    try {
      const out = injectPngText(buffer, { Title: title.slice(0, 200), Description: description.slice(0, 1000), Keywords: kwString.slice(0, 500) });
      return new Blob([out], { type: 'image/png' });
    } catch (e) {
      console.error('PNG embed failed:', file.name, e);
      throw new Error(`PNG embed failed for ${file.name}: ${e.message}`);
    }
  }

  const isSvg = /svg/i.test(file.type) || /\.svg$/i.test(file.name);
  if (isSvg) {
    try {
      const text = new TextDecoder().decode(buffer);
      const out = injectSvgMetadata(text, { title: title.slice(0, 200), description: description.slice(0, 1000), keywords: kwString.slice(0, 500) });
      return new Blob([out], { type: 'image/svg+xml' });
    } catch (e) {
      console.error('SVG embed failed:', file.name, e);
      throw new Error(`SVG embed failed for ${file.name}: ${e.message}`);
    }
  }

  const isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name);
  if (isPdf) {
    try {
      const { PDFDocument } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.load(buffer);
      pdfDoc.setTitle(title.slice(0, 200));
      pdfDoc.setSubject(description.slice(0, 1000));
      const kwArr = kwString.split(',').map((k) => k.trim()).filter(Boolean).slice(0, 50);
      if (kwArr.length) pdfDoc.setKeywords(kwArr);
      pdfDoc.setCreator('CSV Tree');
      pdfDoc.setProducer('CSV Tree Embed');
      const pdfBytes = await pdfDoc.save();
      return new Blob([pdfBytes], { type: 'application/pdf' });
    } catch (e) {
      console.error('PDF embed failed:', file.name, e);
      throw new Error(`PDF embed failed for ${file.name}: ${e.message}`);
    }
  }

  const isEps = /\.eps$/i.test(file.name);
  const isAi = /\.ai$/i.test(file.name);
  if (isEps || isAi) {
    try {
      const firstBytes = new Uint8Array(buffer.slice(0, 16));
      const isPdfBased = firstBytes[0] === 0x25 && firstBytes[1] === 0x50 && firstBytes[2] === 0x44 && firstBytes[3] === 0x46;
      if (isPdfBased) {
        const { PDFDocument } = await import('pdf-lib');
        const pdfDoc = await PDFDocument.load(buffer);
        if (title) pdfDoc.setTitle(String(title).slice(0, 200));
        if (description) pdfDoc.setSubject(String(description).slice(0, 1000));
        const kwArr = kwString.split(',').map((k) => k.trim()).filter(Boolean).slice(0, 50);
        if (kwArr.length) pdfDoc.setKeywords(kwArr);
        pdfDoc.setCreator('CSV Tree');
        const pdfBytes = await pdfDoc.save();
        return new Blob([pdfBytes], { type: file.type || 'application/pdf' });
      }
      const headerEnd = Math.min(buffer.byteLength, 4096);
      const headerText = new TextDecoder('latin1').decode(buffer.slice(0, headerEnd));
      const kwArray = kwString.split(',').map((k) => k.trim()).filter(Boolean).slice(0, 50);
      const dscLines = [
        title && `%%Title: ${title.slice(0, 200)}`,
        '%%Creator: CSV Tree',
        kwArray.length && `%%Keywords: ${kwArray.join(', ').slice(0, 500)}`,
        description && `%%Description: ${description.slice(0, 1000)}`,
      ].filter(Boolean).join('\n');
      const insertAfter = (() => {
        const bbIdx = headerText.indexOf('%%HiResBoundingBox');
        if (bbIdx >= 0) { const eol = headerText.indexOf('\n', bbIdx); return eol >= 0 ? eol + 1 : headerEnd; }
        const bb2 = headerText.indexOf('%%BoundingBox');
        if (bb2 >= 0) { const eol = headerText.indexOf('\n', bb2); return eol >= 0 ? eol + 1 : headerEnd; }
        const ln = headerText.indexOf('\n');
        return ln >= 0 ? ln + 1 : headerEnd;
      })();
      const before = buffer.slice(0, insertAfter);
      const after = buffer.slice(insertAfter);
      const dscBuf = new TextEncoder().encode(dscLines + '\n');
      const merged = new Uint8Array(before.byteLength + dscBuf.byteLength + after.byteLength);
      merged.set(new Uint8Array(before), 0);
      merged.set(dscBuf, before.byteLength);
      merged.set(new Uint8Array(after), before.byteLength + dscBuf.byteLength);
      return new Blob([merged], { type: file.type || 'application/postscript' });
    } catch (e) {
      console.error('EPS/AI embed failed:', file.name, e);
      throw new Error(`EPS/AI embed failed for ${file.name}: ${e.message}`);
    }
  }
      throw new Error(`EPS/AI embed failed for ${file.name}: ${e.message}`);
    }
  }

  console.warn('Unsupported file type for embed:', file.name, file.type);
  return file;
}

function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function isEmbedAllowed(plan, embedTier) {
  if (!embedTier || embedTier === 'none') return false;
  if (embedTier === 'all') return true;
  if (Array.isArray(embedTier)) return embedTier.includes(plan);
  return embedTier === plan || (embedTier === 'free' && plan === 'free') || (embedTier === 'pro' && ['pro', 'plus'].includes(plan));
}

export function isEmbedFileAllowed(fileName, types) {
  if (!types) return true;
  const ext = (fileName || '').split('.').pop().toLowerCase();
  if (types[ext] !== undefined) return types[ext];
  return true;
}
