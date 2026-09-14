// EPS/AI -> JPG preview.
// Fallback chain:
//   1) vectorRasterizer: pdfjs (with embedded PDF extraction from AI11EPS), TIFF, JPEG
//   2) MuPDF WASM via CDN (if loaded, may handle some formats)

export async function epsToJpgPreview(file, dpi = 200) {
  // Primary: client-side rasterizer with embedded PDF extraction
  const { rasterizeVector } = await import('./vectorRasterizer');
  const out = await rasterizeVector(file);
  if (out.blob && !out.placeholder) return out;

  // Fallback: try MuPDF WASM if available (loaded from CDN in index.html)
  if (window.__mupdf && out.placeholder) {
    try {
      const mupdf = window.__mupdf;
      const buf = new Uint8Array(await file.arrayBuffer());
      const doc = mupdf.Document.openDocument(buf, 'application/postscript');
      const page = doc.loadPage(0);
      const scale = dpi / 72;
      const pixmap = page.toPixmap([scale, 0, 0, scale, 0, 0], mupdf.ColorSpace.DeviceRGB, false, true);
      const w = pixmap.getWidth();
      const h = pixmap.getHeight();
      if (w >= 10 && h >= 10) {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        const imgData = ctx.createImageData(w, h);
        imgData.data.set(pixmap.getPixels());
        ctx.putImageData(imgData, 0, 0);
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
        pixmap.destroy(); page.destroy(); doc.destroy();
        return { blob, width: w, height: h, mimeType: 'image/jpeg' };
      }
      pixmap.destroy(); page.destroy(); doc.destroy();
    } catch {}
  }

  return out;
}
