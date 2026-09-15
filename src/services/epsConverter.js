// EPS/AI -> JPG preview via client-side Ghostscript WASM (from public/gs/).
// Fallback chain:
//   1) Ghostscript WASM — full color PostScript rendering
//   2) vectorRasterizer: pdfjs (embedded PDF extraction), TIFF, JPEG
//   3) Placeholder

let _gsFactory = null;
let _gsInstance = null;

async function loadGsFactory() {
  if (_gsFactory) return _gsFactory;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/gs/browser.js';
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/gs/gs.js';
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
  _gsFactory = globalThis.exports && globalThis.exports.Module;
  return _gsFactory;
}

async function getGsInstance() {
  if (_gsInstance) return _gsInstance;
  const Factory = await loadGsFactory();
  if (!Factory) return null;
  _gsInstance = await Factory({ noInitialRun: true });
  return _gsInstance;
}

function canvasToBlob(canvas, quality = 0.92) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', quality));
}

async function renderViaGhostscriptWasm(file, dpi = 200) {
  const mod = await getGsInstance();
  if (!mod || !mod.FS || !mod.callMain) return null;
  try {
    const epsData = new Uint8Array(await file.arrayBuffer());
    const inName = '/tmp_in.eps';
    const outName = '/tmp_out.jpg';
    try { mod.FS.unlink(inName); } catch {}
    try { mod.FS.unlink(outName); } catch {}
    mod.FS.writeFile(inName, epsData);
    mod.callMain([
      'gs',
      '-dSAFER', '-dBATCH', '-dNOPAUSE',
      '-dEPSCrop',
      '-dFIXEDMEDIA',
      '-sPAPERSIZE=a4',
      `-r${dpi}`,
      '-sDEVICE=jpeg',
      '-dJPEGQ=95',
      '-dColorDevice=true',
      '-dColorConversionStrategy=/RGB',
      '-dProcessColorModel=/DeviceRGB',
      `-sOutputFile=${outName}`,
      inName,
    ]);
    const output = mod.FS.readFile(outName);
    mod.FS.unlink(inName);
    mod.FS.unlink(outName);
    if (!output || output.length < 100) return null;
    return { blob: new Blob([output], { type: 'image/jpeg' }), mimeType: 'image/jpeg' };
  } catch (e) {
    console.warn('[epsConverter] GS WASM render failed:', e?.message);
    return null;
  }
}

export async function epsToJpgPreview(file, dpi = 200) {
  // 1) Ghostscript WASM — full color PostScript/EPS/AI rendering
  const gsResult = await renderViaGhostscriptWasm(file, dpi);
  if (gsResult && gsResult.blob) return gsResult;

  // 2) Client-side rasterizer (pdfjs + embedded PDF extraction, TIFF, JPEG)
  const { rasterizeVector } = await import('./vectorRasterizer');
  return rasterizeVector(file);
}
