// Transformers.js background removal — runs fully in-browser (WebGPU
// preferred, WASM fallback). Two models:
//   rmbg14   — BRIA RMBG-1.4 (IS-Net architecture), q8, ~45 MB. Note:
//              BRIA licenses RMBG-1.4 for non-commercial use.
//   birefnet — BiRefNet-lite (MIT licence), fp16 on GPU (~115 MB) —
//              the sharpest hair/fur/glass edges of the set.
// (Older comments called RMBG-1.4 "BiRefNet"; it is not.)
// Weights download once from HuggingFace and are cached by the browser.
//
// Inside the CSV Tree desktop app the same model ships embedded in the
// app bundle (BRIA RMBG-1.4 ONNX + the onnxruntime-web WASM binary,
// exposed via window.electronAPI.getEmbeddedModel). When that bridge is
// present the embedded bytes are loaded through onnxruntime-web directly
// instead of the HuggingFace download — no network, no cache wait.
// Plain browsers (no electronAPI) take the transformers.js path exactly
// as before.

const segmenters = {}; // modelKey -> { promise, device }

// Embedded-model files served by the desktop app's preload bridge
// (see csvtree-pc-app/src/main/preload.js: getEmbeddedModel). The model
// is the same BRIA RMBG-1.4 quantized ONNX the browser path downloads.
const EMBEDDED_MODEL_FILE = 'bria-rmbg-1.4.onnx';
const EMBEDDED_WASM_FILE = 'ort-wasm-simd-threaded.jsep.wasm';
const EMBEDDED_INPUT_SIZE = 1024;

/** True when the desktop app's embedded-model bridge is available. */
export function hasEmbeddedModel() {
  return (
    typeof window !== 'undefined' &&
    typeof window.electronAPI?.getEmbeddedModel === 'function'
  );
}

/**
 * Normalize whatever the bridge returns to an ArrayBuffer (or null).
 * The bridge returns an ArrayBuffer; tolerate a Uint8Array / Node Buffer
 * view and the { buffer } wrapper shape as well.
 */
export function embeddedBytesToArrayBuffer(value) {
  if (!value) return null;
  if (value instanceof ArrayBuffer) return value;
  if (ArrayBuffer.isView(value)) {
    return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
  }
  if (value.buffer) return embeddedBytesToArrayBuffer(value.buffer);
  return null;
}

async function getEmbeddedModelBytes(name) {
  const raw = await window.electronAPI.getEmbeddedModel(name);
  const buf = embeddedBytesToArrayBuffer(raw);
  if (!buf || !buf.byteLength) {
    throw new Error(`Embedded model file unavailable: ${name}`);
  }
  return buf;
}

async function webGpuAvailable() {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) return false;
  try {
    return !!(await navigator.gpu.requestAdapter());
  } catch {
    return false;
  }
}

/**
 * RGBA pixels (size x size) -> NCHW float32 tensor, pixels normalized
 * (x/255 - 0.5) — the RMBG-1.4 input contract, shared with the desktop
 * app's offline remover.
 */
export function rgbaToRmbgTensor(rgba, size = EMBEDDED_INPUT_SIZE) {
  const px = size * size;
  const tensor = new Float32Array(3 * px);
  for (let i = 0; i < px; i++) {
    const p = i * 4;
    tensor[i] = rgba[p] / 255 - 0.5;
    tensor[px + i] = rgba[p + 1] / 255 - 0.5;
    tensor[2 * px + i] = rgba[p + 2] / 255 - 0.5;
  }
  return tensor;
}

/** RMBG-1.4 raw mask output (0..1 floats) -> 8-bit single-channel mask. */
export function rmbgOutputToMask(data, size = EMBEDDED_INPUT_SIZE) {
  const px = size * size;
  const mask = new Uint8ClampedArray(px);
  for (let i = 0; i < px; i++) {
    mask[i] = Math.max(0, Math.min(255, Math.round(data[i] * 255)));
  }
  return { data: mask, width: size, height: size };
}

function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = url;
  });
}

// Load the embedded model through onnxruntime-web and return a segmenter
// with the same call shape as the transformers.js pipeline:
// segmenter(url) -> [{ mask: { data, width, height } }].
async function loadEmbeddedSegmenter(onProgress, signal) {
  const ort = await import('onnxruntime-web');
  // Point onnxruntime-web at the embedded WASM binary so no wasm file is
  // fetched from a CDN. If the embedded binary is missing, keep the
  // default bundled wasm paths — the model load below still uses the
  // embedded bytes.
  try {
    const wasmBuf = await getEmbeddedModelBytes(EMBEDDED_WASM_FILE);
    ort.env.wasm.wasmBinary = wasmBuf;
    ort.env.wasm.numThreads = 1;
  } catch {
    // Fall back to the default wasm loading.
  }
  throwIfAborted(signal);
  onProgress?.(20, 'Loading embedded RMBG-1.4…');
  const modelBuf = await getEmbeddedModelBytes(EMBEDDED_MODEL_FILE);
  throwIfAborted(signal);
  const providers = (await webGpuAvailable()) ? ['webgpu', 'wasm'] : ['wasm'];
  let session;
  try {
    session = await raceWithAbort(
      ort.InferenceSession.create(modelBuf, {
        executionProviders: providers,
        graphOptimizationLevel: 'all',
      }),
      signal,
    );
  } catch (err) {
    if (providers[0] === 'webgpu') {
      // GPU init failed (e.g. no adapter after all): retry on WASM, same
      // as the browser path's webgpu -> wasm fallback.
      session = await raceWithAbort(
        ort.InferenceSession.create(modelBuf, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        }),
        signal,
      );
    } else {
      throw err;
    }
  }
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  return async (url) => {
    const img = await loadImageElement(url);
    const canvas = document.createElement('canvas');
    canvas.width = EMBEDDED_INPUT_SIZE;
    canvas.height = EMBEDDED_INPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not get 2D rendering context for preprocessing');
    ctx.drawImage(img, 0, 0, EMBEDDED_INPUT_SIZE, EMBEDDED_INPUT_SIZE);
    const { data: rgba } = ctx.getImageData(0, 0, EMBEDDED_INPUT_SIZE, EMBEDDED_INPUT_SIZE);
    const tensor = rgbaToRmbgTensor(rgba, EMBEDDED_INPUT_SIZE);
    const feeds = {
      [inputName]: new ort.Tensor('float32', tensor, [1, 3, EMBEDDED_INPUT_SIZE, EMBEDDED_INPUT_SIZE]),
    };
    const results = await raceWithAbort(session.run(feeds), signal);
    const output = results?.[outputName];
    if (!output || !output.data) throw new Error('RMBG-1.4 returned no mask.');
    return [{ mask: rmbgOutputToMask(output.data, EMBEDDED_INPUT_SIZE) }];
  };
}

const HF_MODELS = {
  rmbg14: { id: 'briaai/RMBG-1.4', name: 'RMBG-1.4', dtype: () => 'q8' },
  birefnet: { id: 'onnx-community/BiRefNet_lite-ONNX', name: 'BiRefNet', dtype: (device) => (device === 'webgpu' ? 'fp16' : 'fp32') },
};

export async function getSegmenter(onProgress, signal, modelKey = 'rmbg14') {
  const cached = segmenters[modelKey];
  if (cached && cached.device) return cached.promise;
  if (modelKey === 'rmbg14' && hasEmbeddedModel()) {
    try {
      // Pre-check: raceWithAbort short-circuits on an already-aborted
      // signal without consuming the load promise, so an abort here
      // would leave its rejection unhandled.
      throwIfAborted(signal);
      onProgress?.(8, 'Loading embedded RMBG-1.4…');
      const promise = loadEmbeddedSegmenter(onProgress, signal);
      segmenters[modelKey] = { promise, device: null };
      const seg = await raceWithAbort(promise, signal);
      segmenters[modelKey].device = 'embedded';
      return seg;
    } catch (err) {
      delete segmenters[modelKey];
      if (signal?.aborted || err?.name === 'AbortError') throw err;
      // Embedded load failed (missing file, bad bytes): fall through to
      // the browser path below so removal still works online.
    }
  }
  const spec = HF_MODELS[modelKey] || HF_MODELS.rmbg14;
  const { pipeline } = await import('@huggingface/transformers');
  const tryDevices = (await webGpuAvailable()) ? ['webgpu', 'wasm'] : ['wasm'];
  let lastErr = null;
  for (const device of tryDevices) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      onProgress?.(8, `Loading ${spec.name} (${device === 'webgpu' ? 'GPU' : 'CPU'})…`);
      const promise = pipeline('image-segmentation', spec.id, {
        device,
        dtype: spec.dtype(device),
        progress_callback: (info) => {
          if (info?.status === 'progress' && info?.progress != null) {
            onProgress?.(8 + Math.round((info.progress / 100) * 40), `Downloading ${spec.name} weights…`);
          }
        },
      });
      segmenters[modelKey] = { promise, device: null };
      const seg = await raceWithAbort(promise, signal);
      segmenters[modelKey].device = device;
      return seg;
    } catch (err) {
      lastErr = err;
      delete segmenters[modelKey];
    }
  }
  throw lastErr || new Error(`Could not load the ${spec.name} model.`);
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

export async function runRmbgRemoval({ file, onProgress, signal, modelKey = 'rmbg14' }) {
  const url = URL.createObjectURL(file);
  try {
    const segmenter = await getSegmenter(onProgress, signal, modelKey);
    throwIfAborted(signal);
    onProgress?.(55, `Analyzing subject (${(HF_MODELS[modelKey] || HF_MODELS.rmbg14).name})…`);

    const outputs = await raceWithAbort(segmenter(url), signal);
    throwIfAborted(signal);
    if (!outputs || !outputs.length || !outputs[0].mask) {
      throw new Error('The model returned no mask.');
    }
    onProgress?.(80, 'Cutting out subject…');
    const { alpha, width: mw, height: mh } = maskToAlpha(outputs[0].mask);

    // BR-5: render at SOURCE resolution, not mask resolution. The model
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
