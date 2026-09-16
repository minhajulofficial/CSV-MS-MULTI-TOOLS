// Browser-side metadata embed for JPG/PNG
// Writes Title, Description, Keywords into XMP (JPG) / tEXt (PNG).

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

function escXml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function buildXmpPacket(title, description, keywords) {
  const kwBag = (keywords || []).filter(Boolean).map((k) => `        <rdf:li>${escXml(k)}</rdf:li>`).join('\n');
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about=""
      xmlns:dc="http://purl.org/dc/elements/1.1/"
      xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">
      <dc:title>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">${escXml(title)}</rdf:li>
        </rdf:Alt>
      </dc:title>
      <dc:description>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">${escXml(description)}</rdf:li>
        </rdf:Alt>
      </dc:description>
      <dc:subject>
        <rdf:Bag>
${kwBag}
        </rdf:Bag>
      </dc:subject>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}
function buildApp1Segment(nsUri, data) {
  const nsBytes = new TextEncoder().encode(nsUri);
  const headerLen = 2 + nsBytes.length + 1;
  const payloadLen = headerLen + data.byteLength;
  const seg = new Uint8Array(4 + payloadLen);
  seg[0] = 0xFF; seg[1] = 0xE1;
  seg[2] = (payloadLen >> 8) & 0xFF; seg[3] = payloadLen & 0xFF;
  seg[4] = 0x01; seg[5] = 0x00;
  seg.set(nsBytes, 6);
  seg[6 + nsBytes.length] = 0x00;
  seg.set(data, 6 + nsBytes.length + 1);
  return seg;
}
function findJpegInsertPos(src) {
  if (src[0] !== 0xFF || src[1] !== 0xD8) return 2;
  let pos = 2;
  while (pos < src.byteLength - 1) {
    if (src[pos] !== 0xFF) { pos++; continue; }
    const marker = src[pos + 1];
    if (marker === 0xD9 || marker === 0xDA) return pos;
    if (marker === 0xE0 || marker === 0xE1 || marker === 0xE2) {
      const len = (src[pos + 2] << 8) | src[pos + 3];
      pos += 2 + len;
    } else {
      return pos;
    }
  }
  return 2;
}

export async function embedMetadata(file, meta) {
  const { title = '', description = '', keywords = [] } = meta || {};
  const kwString = Array.isArray(keywords) ? keywords.join(', ') : String(keywords || '');
  const isJpeg = /jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name);
  const isPng = /png/i.test(file.type) || /\.png$/i.test(file.name);

  const buffer = await file.arrayBuffer();

  if (isJpeg) {
    try {
      const src = new Uint8Array(buffer);
      const kwArr = Array.isArray(keywords) ? keywords : String(keywords || '').split(',').map((k) => k.trim()).filter(Boolean);
      const xmpXml = buildXmpPacket(title, description, kwArr);
      const xmpBytes = new TextEncoder().encode(xmpXml);
      const xmpApp1 = buildApp1Segment('http://ns.adobe.com/xap/1.0/', xmpBytes);
      const exifApp1 = buildApp1Segment('Exif\x00\x00', new Uint8Array(0));
      const insertPos = findJpegInsertPos(src);
      const out = new Uint8Array(src.byteLength + exifApp1.byteLength + xmpApp1.byteLength);
      out.set(src.slice(0, insertPos), 0);
      out.set(exifApp1, insertPos);
      out.set(xmpApp1, insertPos + exifApp1.byteLength);
      out.set(src.slice(insertPos), insertPos + exifApp1.byteLength + xmpApp1.byteLength);
      return new Blob([out], { type: 'image/jpeg' });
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
      const src = new Uint8Array(buffer);
      const first4 = String.fromCharCode(src[0], src[1], src[2], src[3]);
      const isPdfBased = first4 === '%PDF';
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
      const kwArray = kwString.split(',').map((k) => k.trim()).filter(Boolean).slice(0, 50);
      const dscText = [
        title && `%%Title: ${title.slice(0, 200)}`,
        '%%Creator: CSV Tree',
        kwArray.length && `%%Keywords: ${kwArray.join(', ').slice(0, 500)}`,
        description && `%%Description: ${description.slice(0, 1000)}`,
      ].filter(Boolean).join('\n') + '\n';
      const dscBytes = new Uint8Array(dscText.length);
      for (let i = 0; i < dscText.length; i++) dscBytes[i] = dscText.charCodeAt(i) & 0xFF;
      const bbPattern = new Uint8Array([0x25, 0x25, 0x42, 0x6F, 0x75, 0x6E, 0x64, 0x69, 0x6E, 0x67, 0x42, 0x6F, 0x78]);
      let insertPos = -1;
      const searchEnd = Math.min(src.length, 4096);
      for (let i = 2; i < searchEnd - bbPattern.length; i++) {
        let match = true;
        for (let j = 0; j < bbPattern.length; j++) { if (src[i + j] !== bbPattern[j]) { match = false; break; } }
        if (match) { insertPos = i; break; }
      }
      if (insertPos < 0) {
        for (let i = 2; i < searchEnd; i++) { if (src[i] === 0x0A) { insertPos = i + 1; break; } }
      }
      if (insertPos < 0) insertPos = 2;
      while (insertPos < src.length && src[insertPos] !== 0x0A) insertPos++;
      insertPos++;
      const out = new Uint8Array(src.byteLength + dscBytes.byteLength);
      out.set(src.slice(0, insertPos), 0);
      out.set(dscBytes, insertPos);
      out.set(src.slice(insertPos), insertPos + dscBytes.byteLength);
      return new Blob([out], { type: file.type || 'application/postscript' });
    } catch (e) {
      console.error('EPS/AI embed failed:', file.name, e);
      throw new Error(`EPS/AI embed failed for ${file.name}: ${e.message}`);
    }
  }

  console.warn('Unsupported file type for embed:', file.name, file.type);
  return file;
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
