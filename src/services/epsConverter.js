// EPS/AI -> JPG preview. Full-color rendering via MuPDF WASM loaded from CDN
// at runtime (bypasses CRA/webpack which can't bundle ESM-only mupdf).
// Fallback chain:
//   1) MuPDF WASM via CDN (full color PostScript rendering)
//   2) pdfjs for PDF-compatible EPS/AI
//   3) Embedded TIFF/JPEG preview extraction
//   4) Placeholder

function waitForMuPdf(timeoutMs = 8000) {
  if (window.__mupdf) return Promise.resolve(window.__mupdf);
  return new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      if (window.__mupdf) return resolve(window.__mupdf);
      if (Date.now() - start > timeoutMs) return resolve(null);
      setTimeout(check, 200);
    };
    check();
  });
}

function canvasToBlob(canvas, quality = 0.92) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', quality));
}

async function renderViaMuPdf(file, dpi = 200) {
  const mupdf = await waitForMuPdf(6000);
  if (!mupdf) return null;
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    const doc = mupdf.Document.openDocument(buf, 'application/postscript');
    const page = doc.loadPage(0);
    const scale = dpi / 72;
    const pixmap = page.toPixmap(
      [scale, 0, 0, scale, 0, 0],
      mupdf.ColorSpace.DeviceRGB,
      false,
      true
    );
    const w = pixmap.getWidth();
    const h = pixmap.getHeight();
    if (w < 10 || h < 10) {
      pixmap.destroy(); page.destroy(); doc.destroy();
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const pixels = pixmap.getPixels();
    const imgData = ctx.createImageData(w, h);
    imgData.data.set(pixels);
    ctx.putImageData(imgData, 0, 0);
    const blob = await canvasToBlob(canvas);
    pixmap.destroy(); page.destroy(); doc.destroy();
    return { blob, width: w, height: h, mimeType: 'image/jpeg' };
  } catch (e) {
    console.warn('[epsConverter] MuPDF render failed:', e?.message);
    return null;
  }
}

export async function epsToJpgPreview(file, dpi = 200) {
  const mupdfResult = await renderViaMuPdf(file, dpi);
  if (mupdfResult && mupdfResult.blob) return mupdfResult;

  const { rasterizeVector } = await import('./vectorRasterizer');
  return rasterizeVector(file);
}
