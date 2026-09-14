// EPS/AI -> JPG preview via server-side Ghostscript (/api/raster-eps).
// Client-side MuPDF was removed — CRA/webpack can't bundle the mupdf ESM
// package, and pure PostScript EPS never rendered correctly client-side anyway.

export async function epsToJpgPreview(file, dpi = 200) {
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
    return { blob: new Blob([bytes], { type: 'image/jpeg' }), width: json.width || 1024, height: json.height || 1024, mimeType: 'image/jpeg' };
  }
  throw new Error(json.error || 'EPS raster failed — try exporting with an embedded preview.');
}
