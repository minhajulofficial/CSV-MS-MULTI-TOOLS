// EPS/AI -> JPG preview via Ghostscript WASM at 150 dpi.
// 1) pdfjs for PDF-compatible EPS/AI (fast, no extra download)
// 2) Ghostscript WASM ps2pdf -> pdfjs render (true vector raster, no placeholder)
// 3) Placeholder only if both fail (metadata then falls back to filename).

async function rasterViaGhostscript(file, dpi = 150) {
  // Try MuPDF first (handles PDF-compatible EPS/AI)
  try {
    const mupdf = await import('mupdf');
    const buf = new Uint8Array(await file.arrayBuffer());
    const doc = mupdf.Document.openDocument(buf, file.name.endsWith('.ai') ? 'ai' : 'eps');
    const page = doc.loadPage(0);
    const scale = dpi / 72;
    const pixmap = page.toPixmap([scale, 0, 0, scale, 0, 0], mupdf.ColorSpace.DeviceRGB, false, true);
    const w = pixmap.getWidth(), h = pixmap.getHeight();
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(w, h);
    const src = pixmap.getSamples();
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
      imgData.data[p] = src[i * 3];
      imgData.data[p + 1] = src[i * 3 + 1];
      imgData.data[p + 2] = src[i * 3 + 2];
      imgData.data[p + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    pixmap.destroy(); page.destroy(); doc.destroy();
    return { blob, width: w, height: h, mimeType: 'image/jpeg' };
  } catch {}
  // Fallback to Ghostscript WASM for pure PostScript EPS (no PDF header)
  try {
    const gs = await import('ghostscript-wasm');
    const buf = new Uint8Array(await file.arrayBuffer());
    // Ghostscript ps2pdf: convert PS -> PDF bytes, then raster via pdfjs/mupdf
    const pdfBytes = await gs.ps2pdf(buf, { dpi });
    const pdfBlob = new Blob([pdfBytes], { type: 'application/pdf' });
    const pdfFile = new File([pdfBlob], file.name.replace(/\.[^.]+$/, '.pdf'), { type: 'application/pdf' });
    const { rasterizeVector } = await import('./vectorRasterizer');
    const out = await rasterizeVector(pdfFile);
    if (out.blob) return out;
  } catch {}
  throw new Error('MuPDF raster failed');
}

export async function epsToJpgPreview(file, dpi = 150) {
  // 1) pdfjs for PDF-compatible EPS/AI
  try {
    const { rasterizeVector } = await import('./vectorRasterizer');
    const out = await rasterizeVector(file);
    if (out.blob && !out.placeholder) return out;
  } catch {}
  // 2) Ghostscript ps2pdf -> pdfjs render at 150 dpi
  try {
    const out = await rasterViaGhostscript(file, dpi);
    if (out.blob) return out;
  } catch {}
  // 3) <img> trick for EPS that embed JPEG preview as image
  try {
    const url = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    URL.revokeObjectURL(url);
    const scale = dpi / 96;
    const W = Math.min(2000, Math.round((img.naturalWidth || 1024) * scale));
    const H = Math.min(2000, Math.round((img.naturalHeight || 768) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    return { blob, width: W, height: H, mimeType: 'image/jpeg' };
  } catch {}
  throw new Error('Could not rasterize EPS for preview. Try exporting with embedded preview.');
}
