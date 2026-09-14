// EPS/AI -> JPG preview, pure client-side.
// Uses vectorRasterizer which handles:
//   1) pdfjs for PDF-compatible EPS/AI
//   2) Embedded TIFF preview (uncompressed + JPEG-compressed)
//   3) Embedded raw JPEG
//   4) Placeholder fallback

export async function epsToJpgPreview(file, dpi = 200) {
  const { rasterizeVector } = await import('./vectorRasterizer');
  const out = await rasterizeVector(file);
  return out;
}
