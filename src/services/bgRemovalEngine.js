// BiRefNet (RMBG-1.4) background removal via transformers.js — runs fully
// in-browser (WebGPU preferred, WASM fallback). PhotoRoom-class edge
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
      const seg = await segmenterPromise;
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

    const outputs = await segmenter(url);
    throwIfAborted(signal);
    if (!outputs || !outputs.length || !outputs[0].mask) {
      throw new Error('BiRefNet returned no mask.');
    }
    onProgress?.(80, 'Cutting out subject…');
    const { alpha, width: mw, height: mh } = maskToAlpha(outputs[0].mask);

    // Draw the original at mask resolution, then stamp the mask alpha.
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = mw;
    canvas.height = mh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, mw, mh);
    const imgData = ctx.getImageData(0, 0, mw, mh);
    // Upscale alpha if mask is smaller than the draw size (nearest match).
    const d = imgData.data;
    for (let i = 0; i < mw * mh; i++) {
      d[i * 4 + 3] = alpha[i];
    }
    ctx.putImageData(imgData, 0, 0);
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
