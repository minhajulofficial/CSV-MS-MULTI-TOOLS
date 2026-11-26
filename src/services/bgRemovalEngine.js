// BiRefNet (RMBG-1.4) background removal via transformers.js — runs fully
// in-browser (WebGPU preferred, WASM fallback). Fine edge
// quality for hair/fur/glass, vs the older IS-Net path.
//
// Model weights (~170 MB) download once from HuggingFace and are cached
// by the browser (IndexedDB + HTTP cache).

let segmenterPromise = null;
let segmenterDevice = null;

async function getSegmenter(onProgress, signal) {
  if (segmenterPromise && segmenterDevice) return segmenterPromise;
  const { pipeline } = await import('@huggingface/transformers');
  const tryDevices = ['webgpu', 'wasm'];
  let lastErr = null;
  for (const device of tryDevices) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      onProgress?.(8, device === 'webgpu' ? 'Loading BiRefNet (GPU)…' : 'Loading BiRefNet (CPU)…');
      segmenterPromise = pipeline('image-segmentation', 'briaai/RMBG-1.4', {
        device,
        dtype: 'q8',
        progress_callback: (info) => {
          if (info?.status === 'progress' && info?.progress != null) {
            onProgress?.(8 + Math.round((info.progress / 100) * 40), 'Downloading BiRefNet weights…');
          }
        },
      });
      const seg = await raceWithAbort(segmenterPromise, signal);
      segmenterDevice = device;
      return seg;
    } catch (err) {
      lastErr = err;
      segmenterPromise = null;
    }
  }
  throw lastErr || new Error('Could not load the BiRefNet model.');
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
}

// BR-6: race a promise against an AbortSignal so Stop stays responsive
// while a model download / inference stalls with no progress events.
// The underlying work keeps running, but the caller unblocks and the
// item is marked cancelled.
export function raceWithAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
      (e) => { signal.removeEventListener('abort', onAbort); reject(e); },
    );
  });
}

// Mask alpha channel → Uint8 array at mask resolution (handles RGBA or
// single-channel mask buffers).
function maskToAlpha(mask) {
  const { data, width, height } = mask;
  const px = width * height;
  const alpha = new Uint8ClampedArray(px);
  if (data.length === px) {
    alpha.set(data);
  } else {
    for (let i = 0; i < px; i++) alpha[i] = data[i * 4];
  }
  return { alpha, width, height };
}

export async function runRmbgRemoval({ file, onProgress, signal }) {
  const url = URL.createObjectURL(file);
  try {
    const segmenter = await getSegmenter(onProgress, signal);
    throwIfAborted(signal);
    onProgress?.(55, 'Analyzing subject (BiRefNet)…');

    const outputs = await raceWithAbort(segmenter(url), signal);
    throwIfAborted(signal);
    if (!outputs || !outputs.length || !outputs[0].mask) {
      throw new Error('BiRefNet returned no mask.');
    }
    onProgress?.(80, 'Cutting out subject…');
    const { alpha, width: mw, height: mh } = maskToAlpha(outputs[0].mask);

    // BR-5: render at SOURCE resolution, not mask resolution. The BiRefNet
    // mask is smaller than the original, so upscale it (bilinear) and
    // stamp it onto the full-size original via destination-in — large
    // originals no longer come out downscaled to mask size.
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = mw;
    maskCanvas.height = mh;
    const mctx = maskCanvas.getContext('2d');
    const maskImg = mctx.createImageData(mw, mh);
    for (let i = 0; i < mw * mh; i++) {
      maskImg.data[i * 4] = 255;
      maskImg.data[i * 4 + 1] = 255;
      maskImg.data[i * 4 + 2] = 255;
      maskImg.data[i * 4 + 3] = alpha[i];
    }
    mctx.putImageData(maskImg, 0, 0);
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, sw, sh);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(maskCanvas, 0, 0, sw, sh);
    ctx.globalCompositeOperation = 'source-over';
    onProgress?.(95, 'Encoding PNG…');

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode PNG.'))), 'image/png');
    });
    throwIfAborted(signal);
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Soften only the alpha channel (edge feather / fringe cleanup).
export function featherAlpha(imageData, radius) {
  const r = Math.max(0, Math.round(radius));
  if (!r) return imageData;
  const { data, width: w, height: h } = imageData;
  const src = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) src[i] = data[i * 4 + 3];
  // Separable box blur on alpha.
  const tmp = new Float32Array(w * h);
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) {
        const xx = Math.min(w - 1, Math.max(0, x + k));
        s += src[y * w + xx]; n++;
      }
      tmp[y * w + x] = s / n;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -r; k <= r; k++) {
        const yy = Math.min(h - 1, Math.max(0, y + k));
        s += tmp[yy * w + x]; n++;
      }
      out[y * w + x] = Math.round(s / n);
    }
  }
  for (let i = 0; i < w * h; i++) data[i * 4 + 3] = out[i];
  return imageData;
}
