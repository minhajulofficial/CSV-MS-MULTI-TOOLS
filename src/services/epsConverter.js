// EPS/AI -> JPG preview via Ghostscript-style rendering.
// For browser, we use a lightweight approach: try pdfjs first (PDF-compatible EPS/AI),
// then fall back to rendering the EPS as an image via <img> + canvas draw at high DPI.
// If both fail, we create a placeholder but flag it so metadata gen can warn.

export async function epsToJpgPreview(file, dpi = 150) {
  // Try pdfjs for PDF-compatible EPS/AI
  try {
    const { rasterizeVector } = await import('./vectorRasterizer');
    const out = await rasterizeVector(file);
    if (out.blob && !out.placeholder) return out;
    if (out.blob) return out; // placeholder case still returns blob, but we can improve
  } catch {}
  // Fallback: try to load as image (some EPS have JPEG preview that browser can decode via <img> trick)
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
