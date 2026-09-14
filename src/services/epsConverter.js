// EPS/AI -> JPG preview via MuPDF at 150 dpi.
// 1) pdfjs for PDF-compatible EPS/AI (fast)
// 2) MuPDF raster at 150-300 dpi (handles pure PostScript EPS)
// 3) Server Ghostscript (Vercel) for true PS raster
// 4) Tiny TIFF preview scaled to fill card if small
// 5) Placeholder only if all fail (metadata then falls back to filename).

async function rasterViaGhostscript(file, dpi = 150) {
  for (const type of ['eps', 'ps', 'pdf']) {
    try {
      const mupdf = await import('mupdf');
      const buf = new Uint8Array(await file.arrayBuffer());
      const doc = mupdf.Document.openDocument(buf, type);
      const page = doc.loadPage(0);
      const scale = dpi / 72;
      const pixmap = page.toPixmap([scale, 0, 0, scale, 0, 0], mupdf.ColorSpace.DeviceRGB, false, true);
      const w = pixmap.getWidth(), h = pixmap.getHeight();
      if (w < 10 || h < 10) { try { pixmap.destroy(); page.destroy(); doc.destroy(); } catch {} continue; }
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
      try { pixmap.destroy(); page.destroy(); doc.destroy(); } catch {}
      return { blob, width: w, height: h, mimeType: 'image/jpeg' };
    } catch {}
  }
  throw new Error('MuPDF raster failed');
}

export async function epsToJpgPreview(file, dpi = 150) {
  // 1) pdfjs for PDF-compatible EPS/AI
  try {
    const { rasterizeVector } = await import('./vectorRasterizer');
    const out = await rasterizeVector(file);
    if (out.blob && !out.placeholder) {
      // Ensure preview fills card — re-render small TIFF previews at higher DPI
      if (out.width < 300 || out.height < 300) {
        try {
          const hi = await rasterViaGhostscript(file, Math.max(dpi, 300));
          if (hi.blob && hi.width > out.width) return hi;
        } catch {}
      }
      return out;
    }
  } catch {}
  // 2) MuPDF raster at 150-300 dpi (handles pure PostScript EPS)
  for (const tryDpi of [dpi, 300, 150]) {
    try {
      const out = await rasterViaGhostscript(file, tryDpi);
      if (out.blob) return out;
    } catch {}
  }
  // 3) Server Ghostscript for pure PS EPS with no preview
  try {
    const b64 = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1]);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    const resp = await fetch('/api/raster-eps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: b64, filename: file.name, dpi }),
    });
    const json = await resp.json().catch(() => ({}));
    if (resp.ok && json.jpeg) {
      const bin = atob(json.jpeg);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { blob: new Blob([bytes], { type: 'image/jpeg' }), width: 1024, height: 1024, mimeType: 'image/jpeg' };
    }
  } catch {}
  // 3) Server Ghostscript (Vercel) for pure PostScript EPS with no preview
  try {
    const b64 = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1]);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    const resp = await fetch('/api/raster-eps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: b64, filename: file.name, dpi }),
    });
    const json = await resp.json().catch(() => ({}));
    if (resp.ok && json.jpeg) {
      const bin = atob(json.jpeg);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { blob: new Blob([bytes], { type: 'image/jpeg' }), width: 1024, height: 1024, mimeType: 'image/jpeg' };
    }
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
