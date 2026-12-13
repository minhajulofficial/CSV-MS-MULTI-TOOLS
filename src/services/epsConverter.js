// EPS/AI -> JPG preview via client-side Ghostscript WASM (from public/gs/).
// Fallback chain:
//   1) Ghostscript WASM — full color PostScript rendering
//   2) vectorRasterizer: pdfjs (embedded PDF extraction), TIFF, JPEG
//   3) Placeholder

let _gsInstance = null;

async function getGsInstance() {
  if (_gsInstance) return _gsInstance;
  try {
    if (typeof window.Module !== 'function' && !(window.exports && typeof window.exports.Module === 'function')) {
      await new Promise((resolve, reject) => {
        const s1 = document.createElement('script');
        s1.src = '/gs/browser.js';
        s1.onload = () => {
          const s2 = document.createElement('script');
          s2.src = '/gs/gs.js';
          s2.onload = resolve;
          s2.onerror = () => reject(new Error('gs.js load failed'));
          document.head.appendChild(s2);
        };
        s1.onerror = () => reject(new Error('browser.js load failed'));
        document.head.appendChild(s1);
      });
    }
    const factory = (window.exports && typeof window.exports.Module === 'function')
      ? window.exports.Module
      : typeof window.Module === 'function' ? window.Module : null;
    if (!factory) { console.warn('[epsConverter] GS factory not found'); return null; }
    _gsInstance = await factory({ noInitialRun: true, locateFile: (p) => `/gs/${p}` });
    if (!_gsInstance || !_gsInstance.FS || !_gsInstance.callMain) { console.warn('[epsConverter] GS missing FS/callMain'); return null; }
    await _gsInstance.ready;
    return _gsInstance;
  } catch (e) { console.warn('[epsConverter] GS init failed:', e); return null; }
}

async function renderViaGhostscriptWasm(file, dpi = 200, quality = 95) {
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
      '-dSAFER', '-dBATCH', '-dNOPAUSE',
      '-dEPSCrop',
      // Anti-aliased text and vector edges (without these every curve and
      // letter came out jagged).
      '-dTextAlphaBits=4',
      '-dGraphicsAlphaBits=4',
      // Multi-page PDF / AI: render the first page only (all pages used to
      // be written over each other into the same output file).
      '-dFirstPage=1',
      '-dLastPage=1',
      '-r' + dpi,
      '-sDEVICE=jpeg',
      '-dJPEGQ=' + quality,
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

export async function epsToJpgPreview(file, dpi = 200, quality = 95) {
  // 1) Ghostscript WASM — full color PostScript/EPS/AI rendering
  try {
    const gsResult = await renderViaGhostscriptWasm(file, dpi, quality);
    if (gsResult && gsResult.blob) return gsResult;
  } catch (e) {
    console.warn('[epsConverter] GS path error:', e);
  }

  // 2) Client-side rasterizer (pdfjs + embedded PDF extraction, TIFF, JPEG)
  const { rasterizeVector } = await import('./vectorRasterizer');
  return rasterizeVector(file);
}
