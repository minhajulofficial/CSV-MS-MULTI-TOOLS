// EPS/AI -> JPG preview via client-side Ghostscript WASM (from public/gs/).
// Fallback chain:
//   1) Ghostscript WASM — full color PostScript rendering
//   2) vectorRasterizer: pdfjs (embedded PDF extraction), TIFF, JPEG
//   3) Placeholder

let _gsInstance = null;

async function getGsInstance() {
  if (_gsInstance) return _gsInstance;

  // Set up CommonJS globals that gs.js expects before loading it
  window.exports = window.exports || {};
  window.module = undefined; // Must NOT exist so gs.js picks the browser branch

  // Load gs.js via a classic script tag (not module) so it runs in global scope
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/gs/gs.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('gs.js load failed'));
    document.head.appendChild(s);
  });

  // gs.js sets exports["Module"] = Module factory
  const Factory = window.exports && window.exports.Module;
  if (!Factory || typeof Factory !== 'function') {
    console.warn('[epsConverter] GS Module factory not found on window.exports.Module');
    return null;
  }

  try {
    _gsInstance = await Factory({ noInitialRun: true });
    if (!_gsInstance || !_gsInstance.FS || !_gsInstance.callMain) {
      console.warn('[epsConverter] GS instance missing FS/callMain');
      _gsInstance = null;
      return null;
    }
    return _gsInstance;
  } catch (e) {
    console.warn('[epsConverter] GS WASM init failed:', e);
    return null;
  }
}

async function renderViaGhostscriptWasm(file, dpi = 200) {
  const mod = await getGsInstance();
  if (!mod) return null;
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
      '-r' + dpi,
      '-sDEVICE=jpeg',
      '-dJPEGQ=95',
      '-dColorDevice=true',
      '-dColorConversionStrategy=/RGB',
      '-dProcessColorModel=/DeviceRGB',
      '-sOutputFile=' + outName,
      inName,
    ]);
    const output = mod.FS.readFile(outName);
    try { mod.FS.unlink(inName); } catch {}
    try { mod.FS.unlink(outName); } catch {}
    if (!output || output.length < 100) return null;
    return { blob: new Blob([output], { type: 'image/jpeg' }), mimeType: 'image/jpeg' };
  } catch (e) {
    console.warn('[epsConverter] GS WASM render failed:', e);
    return null;
  }
}

export async function epsToJpgPreview(file, dpi = 200) {
  // 1) Ghostscript WASM — full color PostScript/EPS/AI rendering
  try {
    const gsResult = await renderViaGhostscriptWasm(file, dpi);
    if (gsResult && gsResult.blob) return gsResult;
  } catch (e) {
    console.warn('[epsConverter] GS path error:', e);
  }

  // 2) Client-side rasterizer (pdfjs + embedded PDF extraction, TIFF, JPEG)
  const { rasterizeVector } = await import('./vectorRasterizer');
  return rasterizeVector(file);
}
