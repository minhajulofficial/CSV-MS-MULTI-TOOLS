// Vector-file rasterizer.
//
// The metadata generator is a vision LLM that needs a raster image. SVG, AI
// and EPS are vector formats browsers cannot hand straight to a vision model,
// so we convert the *first frame / preview* to a JPEG blob here.
//
//   • SVG  -> mouse onto a canvas (exact rendering, client-side)
//   • AI   -> Illustrator files ≥ CS are PDF-compatible -> render page 1 via
//             pdfjs-dist (dynamically imported)
//   • EPS  -> Adobe `.eps` often embeds a TIFF preview; we extract and decode
//             that. Else we re-dispatch to pdfjs (some EPS parse as PDF); if
//             neither works we throw a clear, actionable error.
//
// Everything returns { blob, mimeType, originalSize } so the caller can feed
// it straight into the AI's image field.

let _pdfjsLib = null;
async function getPdfJs() {
  if (_pdfjsLib) return _pdfjsLib;
  const lib = await import('pdfjs-dist/build/pdf.mjs');
  const ver = lib.version || '5.6.205';
  lib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${ver}/build/pdf.worker.min.mjs`;
  _pdfjsLib = lib;
  return lib;
}

export function isVectorFile(file) {
  const name = String(file?.name || '').toLowerCase();
  if (file.type === 'image/svg+xml' || /\.svg$/.test(name)) return true;
  if (name.endsWith('.ai')) return true;
  if (name.endsWith('.eps')) return true;
  return false;
}

function classify(name) {
  const n = (name || '').toLowerCase();
  if (n.endsWith('.svg') || n === 'image/svg+xml') return 'svg';
  if (n.endsWith('.ai')) return 'ai';
  if (n.endsWith('.eps')) return 'eps';
  return null;
}

function canvasToJpegBlob(canvas, quality = 0.9) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))), 'image/jpeg', quality);
  });
}

function getImageDimensions(blob) {
  // A decode failure is an error, not a 1024x768 image: callers fall
  // through to the next fallback (or the placeholder) instead of treating
  // an undecodable embedded JPEG as a valid result.
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const width = img.naturalWidth || 0;
      const height = img.naturalHeight || 0;
      if (!width || !height) reject(new Error('Could not decode the embedded JPEG.'));
      else resolve({ width, height });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not decode the embedded JPEG.')); };
    img.src = url;
  });
}

async function svgToJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Could not decode the SVG. It may reference external files or use unsupported features.'));
      i.src = url;
    });
    const W = Math.max(50, Math.min(2000, img.naturalWidth || 1024));
    const H = Math.max(50, Math.min(2000, img.naturalHeight || Math.round(W * 0.66)) || 768);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    return { blob: await canvasToJpegBlob(canvas), width: W, height: H };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function findPdfHeader(buf) {
  const marker = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF
  for (let i = 0; i < buf.length - 4; i++) {
    if (buf[i] === marker[0] && buf[i + 1] === marker[1] && buf[i + 2] === marker[2] && buf[i + 3] === marker[3]) {
      return i;
    }
  }
  return -1;
}

async function pdfFileToJpeg(file, { whiteBg = true } = {}) {
  const lib = await getPdfJs();
  const buf = await file.arrayBuffer();
  let data = new Uint8Array(buf);
  // Many EPS files (AI11EPS from Illustrator) embed a full PDF section
  // starting with %PDF-. Extract it so pdfjs can render it with color.
  const pdfHeader = findPdfHeader(data);
  if (pdfHeader > 0) {
    data = data.slice(pdfHeader);
  }
  const doc = await lib.getDocument({ data: data, isEvalSupported: false }).promise;
  if (!doc.numPages) throw new Error('PDF has no pages.');
  const page = await doc.getPage(1);
  const scale = 1.5;
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d');
  if (whiteBg) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  await doc.cleanup();
  return { blob: await canvasToJpegBlob(canvas), width: canvas.width, height: canvas.height };
}

/**
 * Decode and read an embedded TIFF preview out of an EPS file.
 * EPS previews are usually uncompressed RGB or RGBA little- or big-endian
 * TIFFs. We parse the header + first IFD + one (packed) strip of image data.
 * Also supports JPEG-compressed TIFF (comp=6) by extracting the JPEG stream.
 * Returns a JPEG blob on success, or null if the TIFF is not supported.
 */
async function epsEmbeddedPreview(file) {
  const buf = new Uint8Array(await file.arrayBuffer());

  // Find a TIFF header. Some writers put it after %AI5_BeginPreview; we just
  // scan for the little-/big-endian TIFF signature.
  let tiffStart = -1;
  for (let i = 0; i < buf.length - 4; i++) {
    if (buf[i] === 0x49 && buf[i + 1] === 0x49 && buf[i + 2] === 0x2A && buf[i + 3] === 0x00) { tiffStart = i; break; }
    if (buf[i] === 0x4D && buf[i + 1] === 0x4D && buf[i + 2] === 0x00 && buf[i + 3] === 0x2A) { tiffStart = i; break; }
  }
  if (tiffStart < 0) return { kind: 'none', blob: null };

  const le = buf[tiffStart] === 0x49;
  const u16 = (o) => (le ? (buf[o] | (buf[o + 1] << 8)) : ((buf[o] << 8) | buf[o + 1]));
  const u32 = (o) =>
    (le
      ? (buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16) | (buf[o + 3] << 24))
      : ((buf[o] << 24) | (buf[o + 1] << 16) | (buf[o + 2] << 8) | buf[o + 3]));

  const ifdOff = u32(tiffStart + 4);
  if (ifdOff < 8 || tiffStart + ifdOff + 2 > buf.length) return { kind: 'unsupported', blob: null };
  const entries = u16(tiffStart + ifdOff);
  // TIFF tag values: type SHORT (3) / LONG (4) / BYTE (1) / ASCII (2).
  // A single value lives inline at o+8; count > 1 means o+8 holds an
  // offset (relative to the TIFF header) to the value array. The old code
  // read only the first value of multi-value tags, so StripOffsets with
  // type SHORT returned just strip 0 and RowsPerStrip was ignored.
  const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 };
  const readTagValues = (o) => {
    const type = u16(o + 2);
    const count = u32(o + 4);
    const size = TYPE_SIZE[type] || 0;
    if (!size || !count) return [];
    const readOne = (at) => (type === 3 ? u16(at) : type === 4 ? u32(at) : buf[at]);
    if (count === 1) return [readOne(o + 8)];
    const valOff = tiffStart + u32(o + 8);
    const out = [];
    for (let i = 0; i < count; i++) {
      const at = valOff + i * size;
      if (at + size > buf.length) break;
      out.push(readOne(at));
    }
    return out;
  };
  const tags = {};
  for (let e = 0; e < entries; e++) {
    const o = tiffStart + ifdOff + 2 + e * 12;
    if (o + 12 > buf.length) break;
    const tag = u16(o);
    const values = readTagValues(o);
    if (values.length) tags[tag] = values.length === 1 ? values[0] : values;
  }
  const W = tags[256];
  const H = tags[257];
  const bps = tags[258] || 8;
  const comp = tags[259] || 1;
  const spp = tags[277] || 1;
  const stripOffsets = tags[273] == null ? [] : (Array.isArray(tags[273]) ? tags[273] : [tags[273]]);
  const rowsPerStrip = tags[278] || H;
  if (!W || !H || !stripOffsets.length) {
    return { kind: 'unsupported', blob: null };
  }
  // Sanity bound before allocating a W x H canvas: a corrupt/garbage TIFF
  // header must not attempt a giant allocation.
  const MAX_PREVIEW_DIMENSION = 4096;
  const MAX_PREVIEW_PIXELS = 16 * 1024 * 1024;
  if (W > MAX_PREVIEW_DIMENSION || H > MAX_PREVIEW_DIMENSION || W * H > MAX_PREVIEW_PIXELS) {
    return { kind: 'unsupported', blob: null };
  }

  // JPEG-compressed TIFF (comp=6) — extract the JPEG stream directly
  if (comp === 6) {
    const stripOff = tiffStart + stripOffsets[0];
    // Find JPEG SOI (FF D8) at strip offset, read until EOI (FF D9)
    let jpegStart = -1;
    for (let i = stripOff; i < Math.min(stripOff + 16, buf.length - 1); i++) {
      if (buf[i] === 0xFF && buf[i + 1] === 0xD8) { jpegStart = i; break; }
    }
    if (jpegStart < 0) return { kind: 'unsupported', blob: null };
    let jpegEnd = -1;
    for (let i = jpegStart + 2; i < buf.length - 1; i++) {
      if (buf[i] === 0xFF && buf[i + 1] === 0xD9) { jpegEnd = i + 2; break; }
    }
    if (jpegEnd < 0) jpegEnd = buf.length;
    const jpegData = buf.slice(jpegStart, jpegEnd);
    return { kind: 'ok', blob: new Blob([jpegData], { type: 'image/jpeg' }), width: W, height: H };
  }

  // Uncompressed (comp=1) RGB/RGBA/grayscale
  if (comp !== 1 || bps !== 8) {
    return { kind: 'unsupported', blob: null };
  }
  const bytesPerRow = W * spp;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  // Multi-strip TIFFs: each strip holds rowsPerStrip rows starting at its
  // own offset (the old code read every row from strip 0's offset).
  for (let s = 0; s < stripOffsets.length; s++) {
    const stripOff = tiffStart + stripOffsets[s];
    const stripRows = Math.min(rowsPerStrip, H - s * rowsPerStrip);
    if (stripRows <= 0) break;
    for (let row = 0; row < stripRows; row++) {
      const src = stripOff + row * bytesPerRow;
      if (src + bytesPerRow > buf.length) break;
      const dst = (s * rowsPerStrip + row) * W * 4;
      if (spp === 3) {
        for (let x = 0; x < W; x++) {
          img.data[dst + x * 4] = buf[src + x * 3];
          img.data[dst + x * 4 + 1] = buf[src + x * 3 + 1];
          img.data[dst + x * 4 + 2] = buf[src + x * 3 + 2];
          img.data[dst + x * 4 + 3] = 255;
        }
      } else if (spp === 4) {
        for (let x = 0; x < W; x++) {
          img.data[dst + x * 4] = buf[src + x * 4];
          img.data[dst + x * 4 + 1] = buf[src + x * 4 + 1];
          img.data[dst + x * 4 + 2] = buf[src + x * 4 + 2];
          img.data[dst + x * 4 + 3] = buf[src + x * 4 + 3];
        }
      } else {
        for (let x = 0; x < W; x++) {
          img.data[dst + x * 4] = buf[src + x];
          img.data[dst + x * 4 + 1] = buf[src + x];
          img.data[dst + x * 4 + 2] = buf[src + x];
          img.data[dst + x * 4 + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return { kind: 'ok', blob: await canvasToJpegBlob(canvas), width: W, height: H };
}

/**
 * Extract a raw JPEG embedded directly in an EPS file (not wrapped in TIFF).
 * Scans for JPEG SOI (FF D8 FF) and reads until EOI (FF D9).
 */
function extractEmbeddedJpeg(buf) {
  for (let i = 0; i < buf.length - 3; i++) {
    if (buf[i] === 0xFF && buf[i + 1] === 0xD8 && buf[i + 2] === 0xFF) {
      for (let j = i + 3; j < buf.length - 1; j++) {
        if (buf[j] === 0xFF && buf[j + 1] === 0xD9) {
          return buf.slice(i, j + 2);
        }
      }
    }
  }
  return null;
}

/**
 * Main entry point. Returns { blob, width, height, mimeType } for a vector
 * file, or throws a friendly error explaining what went wrong.
 */
export async function rasterizeVector(file) {
  const kind = classify(file.name || file.type);
  if (!kind) throw new Error('Unsupported vector file type.');

  try {
    if (kind === 'svg') {
      const out = await svgToJpeg(file);
      return { ...out, mimeType: 'image/jpeg' };
    }
  } catch (err) {
    throw new Error(`SVG preview failed: ${err.message}`);
  }

  // AI and EPS are often PDF. Try pdfjs first.
  try {
    if (kind === 'ai' || kind === 'eps') {
      const out = await pdfFileToJpeg(file);
      return { ...out, mimeType: 'image/jpeg' };
    }
  } catch (e) {
    void e;
  }

  if (kind === 'ai') {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = '#22c55e'; ctx.font = 'bold 24px Inter, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('AI Preview', 512, 480);
    ctx.fillStyle = '#6b7280'; ctx.font = '14px Inter, sans-serif';
    ctx.fillText(file.name, 512, 510);
    ctx.fillText('No PDF preview — metadata from filename', 512, 530);
    return { blob: await canvasToJpegBlob(canvas), width: 1024, height: 1024, mimeType: 'image/jpeg', placeholder: true };
  }

  // EPS fallback → embedded TIFF preview, embedded JPEG, then placeholder.
  // NOTE: pdfjs was already tried once above (the "AI and EPS are often
  // PDF" attempt, same file, same whiteBg default) — it is NOT retried
  // here. The old code called pdfFileToJpeg up to 3x per EPS, re-reading
  // the file and re-parsing with pdfjs each time.
  // For EPS without any renderable preview we still need a raster for the
  // vision model, but we flag it as placeholder so the metadata prompt can
  // fall back to filename-based generation instead of describing the
  // placeholder image (which is why titles were hallucinating).
  if (kind === 'eps') {
    // 1) Try embedded TIFF preview
    let blob = null;
    let width = 0;
    let height = 0;
    try {
      const r = await epsEmbeddedPreview(file);
      if (r.kind === 'ok') { blob = r.blob; width = r.width || 0; height = r.height || 0; }
    } catch {
      /* fall through */
    }
    if (blob) return { blob, width, height, mimeType: 'image/jpeg' };
    // 2) Try embedded JPEG
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const jpegData = extractEmbeddedJpeg(buf);
      if (jpegData && jpegData.length > 500) {
        const jpgBlob = new Blob([jpegData], { type: 'image/jpeg' });
        const dim = await getImageDimensions(jpgBlob);
        return { blob: jpgBlob, width: dim.width, height: dim.height, mimeType: 'image/jpeg' };
      }
    } catch {
      /* fall through to placeholder */
    }
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = '#22c55e'; ctx.font = 'bold 24px Inter, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('EPS Preview', 512, 480);
    ctx.fillStyle = '#6b7280'; ctx.font = '14px Inter, sans-serif';
    ctx.fillText(file.name, 512, 510);
    ctx.fillText('Preview raster failed — metadata from filename', 512, 530);
    return { blob: await canvasToJpegBlob(canvas), width: 1024, height: 1024, mimeType: 'image/jpeg', placeholder: true, filenameFallback: file.name };
  }

  throw new Error('Could not rasterize this vector file for previewing.');
}