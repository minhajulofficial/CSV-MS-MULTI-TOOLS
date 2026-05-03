// AI image upscaler tool tuned for microstock contributors. Two
// execution modes:
//
//  • Browser mode  – UpscalerJS (TensorFlow.js + ESRGAN-slim 2x/3x/4x/8x).
//                    Runs entirely in the user's tab; private and free,
//                    but slow on CPU and heavy on memory at 8x.
//  • Cloud mode    – Replicate's `nightmareai/real-esrgan` (Real-ESRGAN
//                    x4plus, 2x/3x/4x). Sharper output, fewer
//                    compression artifacts → microstock approval.
//                    Pay-per-use; the user pastes their own free
//                    Replicate API token. We do NOT enable
//                    `face_enhance` (GFPGAN) since stock photos are
//                    not the use case.
//
// Multiple images can be queued. They process sequentially so we never
// run two upscalers at the same time (which would freeze the tab on
// browser mode and burn token credit in cloud mode). The current item
// is abortable via an AbortController; the rest of the queue stays
// untouched and can be resumed by hitting "Upscale Queue" again.
//
// All heavy deps (`upscaler`, `@tensorflow/tfjs`, the chosen ESRGAN
// model shard) are dynamically imported the first time a browser-mode
// upscale is requested so the route's main JS chunk stays small.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, ZoomIn, X, Download, Loader2,
  Image as ImageIcon, Sparkles, Sliders, FileImage, Cloud, Cpu,
  Eye, EyeOff, Trash2, StopCircle, Plus, CheckCircle2, ExternalLink,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useToast } from '../contexts/ToastContext';

const SCALE_OPTIONS = [
  { value: 2, label: '2x', blurb: 'Fast' },
  { value: 3, label: '3x', blurb: 'Balanced' },
  { value: 4, label: '4x', blurb: 'High quality' },
  { value: 8, label: '8x', blurb: 'Max detail' },
];

// Cloud mode (Replicate) supports more scales than browser mode would
// be quick at. We expose a sensible subset.
const CLOUD_SCALES = new Set([2, 3, 4]);

const REPLICATE_MODEL_PATH =
  '/v1/models/nightmareai/real-esrgan/predictions';
const REPLICATE_PROXY_PATH = '/api/replicate-proxy';
const REPLICATE_POLL_INTERVAL_MS = 1500;
const REPLICATE_MAX_POLL_MS = 90_000;

// Vercel hobby caps function bodies at ~4.5 MB. Cloud mode posts the
// image as a base64 data URI through our serverless proxy (Replicate
// doesn't allow browser CORS) which inflates by ~4/3, so we have to
// keep the *raw* upload comfortably below the limit.
const CLOUD_MAX_FILE_BYTES = 3 * 1024 * 1024;

const DOWNLOAD_FORMATS = [
  { id: 'png',  label: 'PNG',  ext: 'png',  mime: 'image/png',  lossy: false, blurb: 'Lossless' },
  { id: 'jpeg', label: 'JPG',  ext: 'jpg',  mime: 'image/jpeg', lossy: true,  blurb: 'Smallest' },
  { id: 'webp', label: 'WebP', ext: 'webp', mime: 'image/webp', lossy: true,  blurb: 'Modern' },
];

// Cap input dimensions so a 4K source at 8x doesn't pin the tab. Cloud
// mode also caps because HF charges by input pixel.
const MAX_INPUT_DIMENSION = 1280;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_BATCH_FILES = 20;

// UpscalerJS patch tile size. 32 is small enough that 8x ESRGAN-slim
// runs without OOM on mid-range laptops at the cost of more overhead;
// the alternative was browsers crashing on multi-MP inputs.
const PATCH_SIZE = 32;
const PATCH_PADDING = 4;

const REPLICATE_KEY_STORAGE = 'csvtree_replicate_token';

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

// Re-encode an upscaled image into the user's chosen format. JPEG can't
// preserve transparency so we paint a white background underneath.
async function reencodeImage(srcUrl, format, qualityPct) {
  const fmt = DOWNLOAD_FORMATS.find((f) => f.id === format) || DOWNLOAD_FORMATS[0];
  const img = await loadImageElement(srcUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (fmt.id === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0);
  const quality = fmt.lossy ? Math.max(0.1, Math.min(1, qualityPct / 100)) : undefined;
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode image.'))),
      fmt.mime,
      quality,
    );
  });
  return { blob, format: fmt };
}

async function loadModelForScale(scale) {
  switch (scale) {
    case 2: return (await import('@upscalerjs/esrgan-slim/2x')).default;
    case 3: return (await import('@upscalerjs/esrgan-slim/3x')).default;
    case 4: return (await import('@upscalerjs/esrgan-slim/4x')).default;
    case 8: return (await import('@upscalerjs/esrgan-slim/8x')).default;
    default: throw new Error(`Unsupported scale ${scale}`);
  }
}

// Browser-side run. Returns { url, blob, w, h }.
async function runBrowserUpscale({ file, scale, onProgress, signal }) {
  const objUrl = URL.createObjectURL(file);
  let upscaler;
  try {
    onProgress(2, 'Loading AI model…');
    const [{ default: Upscaler }, model] = await Promise.all([
      import('upscaler'),
      loadModelForScale(scale),
    ]);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    upscaler = new Upscaler({ model });
    onProgress(8, 'Preparing image…');

    const img = await loadImageElement(objUrl);
    if (img.naturalWidth > MAX_INPUT_DIMENSION || img.naturalHeight > MAX_INPUT_DIMENSION) {
      throw new Error(
        `Image too large. Resize to under ${MAX_INPUT_DIMENSION}px on the longest side first.`,
      );
    }
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    onProgress(12, 'Upscaling…');
    const dataUrl = await upscaler.upscale(img, {
      patchSize: PATCH_SIZE,
      padding: PATCH_PADDING,
      output: 'base64',
      progress: (rate) => {
        if (signal?.aborted) {
          // UpscalerJS doesn't natively read AbortSignal, so we throw
          // from inside the progress callback to break out.
          throw new DOMException('Aborted', 'AbortError');
        }
        const pct = Math.min(95, Math.round(12 + rate * 83));
        onProgress(pct, 'Upscaling…');
      },
    });
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const blob = await dataUrlToBlob(dataUrl);
    const url = URL.createObjectURL(blob);
    const out = await loadImageElement(url);
    onProgress(100, 'Done.');
    return { url, blob, w: out.naturalWidth, h: out.naturalHeight };
  } finally {
    URL.revokeObjectURL(objUrl);
    if (upscaler) {
      try { upscaler.dispose(); } catch { /* dispose can throw on partial init */ }
    }
  }
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

async function callReplicate({ apiKey, method, path, body, signal }) {
  const res = await fetch(REPLICATE_PROXY_PATH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ method, path, body }),
    signal,
  });

  let json;
  let text;
  try {
    text = await res.text();
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || res.statusText };
  }

  if (res.status === 401 || res.status === 403) {
    throw new Error('Replicate rejected the token. Double-check the value at replicate.com/account/api-tokens.');
  }
  if (res.status === 402) {
    throw new Error(
      'Replicate needs a payment method on file before it releases the monthly free credit. Add a card at replicate.com/account/billing and try again — you will not be charged while you are inside the free credit (~2,000 upscales/month).',
    );
  }
  if (res.status === 413) {
    throw new Error(`Image too large for cloud mode (max ${formatBytes(CLOUD_MAX_FILE_BYTES)}). Resize first or switch to browser mode.`);
  }
  if (res.status === 429) {
    throw new Error('Replicate rate-limited the request. Wait a minute and try again.');
  }
  if (!res.ok) {
    const detail = json?.detail || json?.error || `${res.status} ${res.statusText}`;
    throw new Error(`Replicate error: ${String(detail).slice(0, 200)}`);
  }
  return json;
}

// Cloud-mode run via Replicate's nightmareai/real-esrgan model. Submit
// a prediction, poll its `urls.get` endpoint until status is final, then
// fetch the result image. Real-ESRGAN x4plus produces sharp, denoised
// output that microstock sites tend to approve.
async function runCloudUpscale({ file, scale, apiKey, onProgress, signal }) {
  if (!CLOUD_SCALES.has(scale)) {
    throw new Error(`Cloud mode supports ${[...CLOUD_SCALES].join('/')}x only. Switch to browser mode for ${scale}x.`);
  }
  if (!apiKey) {
    throw new Error('Add your Replicate API token to use cloud mode.');
  }

  onProgress(4, 'Encoding image…');
  const dataUrl = await fileToDataUrl(file);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  onProgress(10, 'Submitting to Replicate…');
  const created = await callReplicate({
    apiKey,
    method: 'POST',
    path: REPLICATE_MODEL_PATH,
    body: {
      input: {
        image: dataUrl,
        scale,
        face_enhance: false,
      },
    },
    signal,
  });

  const pollPath = (() => {
    try {
      const u = new URL(created?.urls?.get || '');
      return u.pathname;
    } catch {
      return null;
    }
  })();
  if (!pollPath) {
    throw new Error('Replicate did not return a poll URL. Try again in a moment.');
  }

  const startedAt = Date.now();
  let prediction = created;

  while (prediction.status !== 'succeeded' && prediction.status !== 'failed' && prediction.status !== 'canceled') {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (Date.now() - startedAt > REPLICATE_MAX_POLL_MS) {
      throw new Error('Replicate took longer than expected. Try again in a moment.');
    }
    const elapsed = (Date.now() - startedAt) / 1000;
    const pct = Math.min(85, 15 + Math.round(elapsed * 1.5));
    onProgress(pct, prediction.status === 'starting' ? 'Replicate warming up…' : 'Real-ESRGAN running on GPU…');
    await new Promise((r) => setTimeout(r, REPLICATE_POLL_INTERVAL_MS));
    prediction = await callReplicate({ apiKey, method: 'GET', path: pollPath, signal });
  }

  if (prediction.status !== 'succeeded') {
    const detail = prediction.error || prediction.status;
    throw new Error(`Replicate ${prediction.status}: ${String(detail).slice(0, 200)}`);
  }

  const outputUrl = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
  if (!outputUrl || typeof outputUrl !== 'string') {
    throw new Error('Replicate finished but returned no image.');
  }

  onProgress(92, 'Downloading result…');
  let outRes;
  try {
    outRes = await fetch(outputUrl, { signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error('Could not download the upscaled image from Replicate.');
  }
  if (!outRes.ok) {
    throw new Error(`Replicate result download failed (HTTP ${outRes.status}).`);
  }
  const blob = await outRes.blob();
  const url = URL.createObjectURL(blob);
  const out = await loadImageElement(url);
  onProgress(100, 'Done.');
  return { url, blob, w: out.naturalWidth, h: out.naturalHeight };
}

function statusBadge(status) {
  switch (status) {
    case 'queued':     return { text: 'Queued',     cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300' };
    case 'processing': return { text: 'Working',    cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' };
    case 'done':       return { text: 'Done',       cls: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' };
    case 'failed':     return { text: 'Failed',     cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' };
    case 'cancelled':  return { text: 'Cancelled',  cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };
    default:           return { text: status,       cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300' };
  }
}

export default function ToolUpscaler() {
  const toast = useToast();
  const fileInputRef = useRef();
  const abortRef = useRef(null);

  const [items, setItems] = useState([]);
  const [scale, setScale] = useState(4);
  const [mode, setMode] = useState('browser');
  const [replicateToken, setReplicateToken] = useState(() => {
    try { return localStorage.getItem(REPLICATE_KEY_STORAGE) || ''; }
    catch { return ''; }
  });
  const [showToken, setShowToken] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [downloadFormat, setDownloadFormat] = useState('png');
  const [downloadQuality, setDownloadQuality] = useState(92);
  const [expandedId, setExpandedId] = useState(null);
  const [sliderPos, setSliderPos] = useState(50);
  const [dragOver, setDragOver] = useState(false);

  // Persist Replicate token across reloads. Stored in plain
  // localStorage; it's the user's own token on their own device.
  useEffect(() => {
    try {
      if (replicateToken) localStorage.setItem(REPLICATE_KEY_STORAGE, replicateToken);
      else localStorage.removeItem(REPLICATE_KEY_STORAGE);
    } catch { /* private mode / disabled storage */ }
  }, [replicateToken]);

  // Revoke object URLs on unmount so we don't leak blob memory across
  // navigations.
  useEffect(() => () => {
    setItems((curr) => {
      curr.forEach((it) => {
        if (it.originalUrl) URL.revokeObjectURL(it.originalUrl);
        if (it.resultUrl)   URL.revokeObjectURL(it.resultUrl);
      });
      return [];
    });
  }, []);

  // If the user switches to cloud mode while on an unsupported scale,
  // bump to the nearest supported one so the Upscale button stays valid.
  useEffect(() => {
    if (mode === 'cloud' && !CLOUD_SCALES.has(scale)) setScale(4);
  }, [mode, scale]);

  const queueCount = useMemo(() => items.filter((i) => i.status === 'queued').length, [items]);
  const doneCount  = useMemo(() => items.filter((i) => i.status === 'done').length, [items]);
  const failedCount = useMemo(() => items.filter((i) => i.status === 'failed').length, [items]);
  const expandedItem = useMemo(
    () => items.find((i) => i.id === expandedId) || null,
    [items, expandedId],
  );

  const updateItem = useCallback((id, patch) => {
    setItems((curr) => curr.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  const addFiles = useCallback(async (rawFiles) => {
    const valid = [];
    for (const f of rawFiles) {
      if (!f.type.startsWith('image/')) continue;
      if (f.size > MAX_FILE_BYTES) {
        toast.error(`${f.name}: file too large (max ${formatBytes(MAX_FILE_BYTES)}).`);
        continue;
      }
      valid.push(f);
    }
    setItems((curr) => {
      const remaining = MAX_BATCH_FILES - curr.length;
      if (remaining <= 0) {
        toast.error(`Queue full (max ${MAX_BATCH_FILES}). Remove a file first.`);
        return curr;
      }
      const accepted = valid.slice(0, remaining);
      if (valid.length > accepted.length) {
        toast.error(`Only ${accepted.length} of ${valid.length} files added (queue limit ${MAX_BATCH_FILES}).`);
      }
      const next = accepted.map((file) => {
        const originalUrl = URL.createObjectURL(file);
        return {
          id: uid(),
          file,
          originalUrl,
          originalDims: null,
          status: 'queued',
          progress: 0,
          stage: '',
          resultUrl: null,
          resultDims: null,
          resultSize: null,
          error: '',
          scaleUsed: null,
        };
      });
      return [...curr, ...next];
    });

    // Probe dimensions in the background; non-blocking.
    valid.slice(0, MAX_BATCH_FILES).forEach((file) => {
      const probeUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        setItems((curr) => curr.map((it) => (
          it.file === file && !it.originalDims
            ? { ...it, originalDims: { w: img.naturalWidth, h: img.naturalHeight } }
            : it
        )));
        URL.revokeObjectURL(probeUrl);
      };
      img.onerror = () => URL.revokeObjectURL(probeUrl);
      img.src = probeUrl;
    });
  }, [toast]);

  function onFileChange(e) {
    const files = Array.from(e.target.files || []);
    if (files.length) addFiles(files);
    e.target.value = '';
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) addFiles(files);
  }

  function removeItem(id) {
    setItems((curr) => {
      const next = curr.filter((it) => {
        if (it.id !== id) return true;
        if (it.originalUrl) URL.revokeObjectURL(it.originalUrl);
        if (it.resultUrl)   URL.revokeObjectURL(it.resultUrl);
        return false;
      });
      return next;
    });
    if (expandedId === id) setExpandedId(null);
  }

  function clearAll() {
    if (processing) return;
    setItems((curr) => {
      curr.forEach((it) => {
        if (it.originalUrl) URL.revokeObjectURL(it.originalUrl);
        if (it.resultUrl)   URL.revokeObjectURL(it.resultUrl);
      });
      return [];
    });
    setExpandedId(null);
  }

  async function runQueue() {
    if (processing) return;
    if (mode === 'cloud' && !replicateToken.trim()) {
      toast.error('Add your Replicate API token to use cloud mode.');
      return;
    }
    if (mode === 'cloud' && !CLOUD_SCALES.has(scale)) {
      toast.error('Cloud mode supports 2x and 4x only.');
      return;
    }

    const queued = items.filter((it) => it.status === 'queued');
    if (!queued.length) {
      toast.error('Queue is empty. Drop some images first.');
      return;
    }

    setProcessing(true);
    abortRef.current = new AbortController();

    try {
      for (const item of queued) {
        if (abortRef.current?.signal.aborted) {
          updateItem(item.id, { status: 'cancelled', stage: '' });
          continue;
        }
        if (mode === 'cloud' && item.file.size > CLOUD_MAX_FILE_BYTES) {
          updateItem(item.id, {
            status: 'failed',
            error: `Cloud mode caps uploads at ${formatBytes(CLOUD_MAX_FILE_BYTES)} (Vercel proxy limit). Use browser mode for this file.`,
            stage: '',
            progress: 0,
          });
          continue;
        }
        updateItem(item.id, { status: 'processing', progress: 0, stage: 'Starting…', error: '' });

        const onProgress = (pct, stage) => {
          updateItem(item.id, { progress: pct, stage });
        };

        try {
          const result = mode === 'browser'
            ? await runBrowserUpscale({
                file: item.file,
                scale,
                onProgress,
                signal: abortRef.current.signal,
              })
            : await runCloudUpscale({
                file: item.file,
                scale,
                apiKey: replicateToken.trim(),
                onProgress,
                signal: abortRef.current.signal,
              });

          updateItem(item.id, {
            status: 'done',
            progress: 100,
            stage: 'Done.',
            resultUrl: result.url,
            resultDims: { w: result.w, h: result.h },
            resultSize: result.blob.size,
            scaleUsed: scale,
          });
        } catch (err) {
          if (err?.name === 'AbortError' || err?.message === 'Aborted') {
            updateItem(item.id, { status: 'cancelled', stage: '', progress: 0 });
          } else {
            updateItem(item.id, {
              status: 'failed',
              error: err?.message || 'Upscale failed.',
              stage: '',
              progress: 0,
            });
            toast.error(`${item.file.name}: ${err?.message || 'failed'}`);
          }
        }
      }
    } finally {
      setProcessing(false);
      abortRef.current = null;
    }
  }

  function cancelQueue() {
    abortRef.current?.abort();
    // Items still queued get marked as cancelled too so the UI doesn't
    // imply they'll be picked up by a different run.
    setItems((curr) => curr.map((it) => (
      it.status === 'queued' ? { ...it, status: 'cancelled' } : it
    )));
  }

  async function downloadItem(item) {
    if (!item.resultUrl) return;
    try {
      const { blob, format } = await reencodeImage(item.resultUrl, downloadFormat, downloadQuality);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const baseName = (item.file?.name || 'image').replace(/\.[^.]+$/, '');
      a.download = `${baseName}-upscaled-${item.scaleUsed || scale}x.${format.ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err?.message || 'Could not export image.');
    }
  }

  async function downloadAll() {
    const ready = items.filter((it) => it.status === 'done' && it.resultUrl);
    if (!ready.length) {
      toast.error('No upscaled images yet.');
      return;
    }
    for (const it of ready) {
      // Sequential downloads with a small gap so the browser doesn't
      // collapse them into a single dialog / lose blobs.
      // eslint-disable-next-line no-await-in-loop
      await downloadItem(it);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title="Image Upscaler"
        description="Free AI image upscaler for microstock contributors. Enlarge photos 2x, 3x, 4x, or 8x in your browser using ESRGAN super-resolution — no signup, no API key. Optional Replicate cloud mode for GPU-class Real-ESRGAN x4plus quality."
      />
      <Topbar hideSidebarToggle sidebarCollapsed onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-400 to-cyan-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <ZoomIn size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Image Upscaler</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Upload a batch of images and enlarge them 2x to 8x with AI — sharper, denoised output that microstock sites accept. Browser mode runs locally for free. Cloud mode uses Replicate's Real-ESRGAN x4plus on GPU for the best quality.
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">
            {/* Main panel: uploader + queue */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
              {items.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  className={`w-full min-h-[260px] md:min-h-[360px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors ${
                    dragOver
                      ? 'border-green-500 bg-green-50 dark:bg-green-900/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-green-400 dark:hover:border-green-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-400 to-cyan-600 text-white flex items-center justify-center mb-3 shadow-md">
                    <Upload size={20} />
                  </div>
                  <p className="text-sm font-bold mb-1">Drop images here or click to browse</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                    PNG, JPG, or WebP · up to {formatBytes(MAX_FILE_BYTES)} each · {MAX_BATCH_FILES} images per batch · keep dimensions under {MAX_INPUT_DIMENSION}px
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={onFileChange}
                    className="hidden"
                  />
                </button>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold">
                      Queue · {items.length} {items.length === 1 ? 'image' : 'images'}
                      <span className="text-gray-500 dark:text-gray-400 font-normal ml-2">
                        ({doneCount} done{failedCount ? `, ${failedCount} failed` : ''}{queueCount ? `, ${queueCount} pending` : ''})
                      </span>
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={processing || items.length >= MAX_BATCH_FILES}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <Plus size={11} /> Add
                      </button>
                      <button
                        onClick={clearAll}
                        disabled={processing}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <Trash2 size={11} /> Clear
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={onFileChange}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    {items.map((item) => {
                      const badge = statusBadge(item.status);
                      return (
                        <div
                          key={item.id}
                          className={`flex items-stretch gap-3 p-2 rounded-xl border transition-colors ${
                            expandedId === item.id
                              ? 'border-green-400 bg-green-50/40 dark:bg-green-900/10'
                              : 'border-gray-100 dark:border-gray-800 hover:border-gray-200 dark:hover:border-gray-700'
                          }`}
                        >
                          <div className="w-14 h-14 shrink-0 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                            {item.originalUrl
                              ? <img src={item.originalUrl} alt={item.file.name} className="w-full h-full object-cover" />
                              : <ImageIcon size={18} className="text-gray-400" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-medium truncate" title={item.file.name}>{item.file.name}</p>
                              <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shrink-0 ${badge.cls}`}>
                                {badge.text}
                              </span>
                            </div>
                            <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
                              {item.originalDims ? `${item.originalDims.w}×${item.originalDims.h}` : '…'}
                              {item.resultDims && (
                                <>
                                  <span className="mx-1">→</span>
                                  <span className="text-blue-600 dark:text-cyan-300 font-medium">
                                    {item.resultDims.w}×{item.resultDims.h}
                                  </span>
                                  {item.resultSize && (
                                    <span className="text-gray-500 dark:text-gray-400"> · {formatBytes(item.resultSize)}</span>
                                  )}
                                </>
                              )}
                            </p>
                            {item.status === 'processing' && (
                              <div className="mt-1.5">
                                <div className="flex items-center justify-between text-[10px] text-gray-500 dark:text-gray-400 mb-0.5">
                                  <span className="flex items-center gap-1">
                                    <Loader2 size={10} className="animate-spin" /> {item.stage}
                                  </span>
                                  <span>{item.progress}%</span>
                                </div>
                                <div className="h-1 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-blue-400 to-cyan-500 transition-all"
                                    style={{ width: `${item.progress}%` }}
                                  />
                                </div>
                              </div>
                            )}
                            {item.error && (
                              <p className="mt-1 text-[10px] text-red-600 dark:text-red-400 line-clamp-2">{item.error}</p>
                            )}
                          </div>
                          <div className="flex flex-col items-end justify-center gap-1 shrink-0">
                            {item.resultUrl && (
                              <button
                                onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                                className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors flex items-center gap-1"
                                title="View before/after"
                              >
                                <Eye size={11} /> View
                              </button>
                            )}
                            {item.resultUrl && (
                              <button
                                onClick={() => downloadItem(item)}
                                className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-cyan-300 hover:bg-blue-50 dark:hover:bg-cyan-900/20 transition-colors flex items-center gap-1"
                                title={`Download as ${downloadFormat.toUpperCase()}`}
                              >
                                <Download size={11} />
                              </button>
                            )}
                            <button
                              onClick={() => removeItem(item.id)}
                              disabled={processing && item.status === 'processing'}
                              className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors flex items-center gap-1"
                              title="Remove from queue"
                            >
                              <X size={11} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {expandedItem && expandedItem.resultUrl && (
                    <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-bold truncate">{expandedItem.file.name}</p>
                        <button
                          onClick={() => setExpandedId(null)}
                          className="p-1 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                          title="Close preview"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <BeforeAfter
                        beforeUrl={expandedItem.originalUrl}
                        afterUrl={expandedItem.resultUrl}
                        sliderPos={sliderPos}
                        onSliderChange={setSliderPos}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sidebar controls */}
            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px]">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
                <Sliders size={11} /> Settings
              </div>

              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Mode</p>
              <div className="grid grid-cols-2 gap-2 mb-4">
                <button
                  onClick={() => setMode('browser')}
                  disabled={processing}
                  className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all border ${
                    mode === 'browser'
                      ? 'bg-green-500 border-green-500 text-white'
                      : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-green-400'
                  } ${processing ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <Cpu size={12} /> Browser
                </button>
                <button
                  onClick={() => setMode('cloud')}
                  disabled={processing}
                  className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all border ${
                    mode === 'cloud'
                      ? 'bg-green-500 border-green-500 text-white'
                      : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-green-400'
                  } ${processing ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <Cloud size={12} /> Cloud
                </button>
              </div>

              {mode === 'cloud' && (
                <div className="mb-4">
                  <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Replicate API Token</p>
                  <div className="relative">
                    <input
                      type={showToken ? 'text' : 'password'}
                      value={replicateToken}
                      onChange={(e) => setReplicateToken(e.target.value)}
                      placeholder="r8_..."
                      disabled={processing}
                      className="w-full px-2.5 py-1.5 pr-8 rounded-lg text-[11px] font-mono bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 focus:border-green-400 dark:focus:border-green-500 focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                      tabIndex={-1}
                      title={showToken ? 'Hide token' : 'Show token'}
                    >
                      {showToken ? <EyeOff size={12} /> : <Eye size={12} />}
                    </button>
                  </div>
                  <a
                    href="https://replicate.com/account/api-tokens"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-blue-600 dark:text-cyan-400 hover:underline"
                  >
                    Get your token <ExternalLink size={9} />
                  </a>
                  <div className="mt-2 rounded-md border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-900/20 p-2 text-[10px] text-amber-800 dark:text-amber-200 leading-snug">
                    <p className="font-semibold mb-0.5">First time on Replicate?</p>
                    <p>
                      Replicate now requires a card on file before unlocking the monthly free credit. Add one at{' '}
                      <a
                        href="https://replicate.com/account/billing"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-medium"
                      >
                        replicate.com/account/billing
                      </a>{' '}
                      — you stay free up to ~2,000 upscales/month, then pay-as-you-go (~$0.0023/image).
                    </p>
                  </div>
                  <p className="mt-1.5 text-[10px] text-gray-500 dark:text-gray-400 leading-snug">
                    Token stays in your browser; we never see it.
                  </p>
                  <p className="mt-1 text-[10px] text-amber-600 dark:text-amber-400 leading-snug">
                    Cloud mode caps uploads at {formatBytes(CLOUD_MAX_FILE_BYTES)} per image. Larger files: switch to Browser.
                  </p>
                </div>
              )}

              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Scale</p>
              <div className="grid grid-cols-2 gap-2 mb-4">
                {SCALE_OPTIONS.map((opt) => {
                  const disabled = processing || (mode === 'cloud' && !CLOUD_SCALES.has(opt.value));
                  const cloudUnsupported = mode === 'cloud' && !CLOUD_SCALES.has(opt.value);
                  return (
                    <button
                      key={opt.value}
                      onClick={() => setScale(opt.value)}
                      disabled={disabled}
                      title={cloudUnsupported ? 'Browser mode only' : ''}
                      className={`px-2 py-2.5 rounded-lg text-left transition-all border ${
                        scale === opt.value && !cloudUnsupported
                          ? 'bg-green-500 border-green-500 text-white'
                          : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-green-400 dark:hover:border-green-500'
                      } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
                    >
                      <p className="text-base font-bold leading-none">{opt.label}</p>
                      <p className={`text-[9px] mt-1 ${
                        scale === opt.value && !cloudUnsupported
                          ? 'text-green-100'
                          : 'text-gray-400 dark:text-gray-500'
                      }`}>
                        {cloudUnsupported ? 'Browser only' : opt.blurb}
                      </p>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={runQueue}
                disabled={!queueCount || processing}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {processing
                  ? 'Working…'
                  : queueCount
                    ? `Upscale Queue · ${queueCount} pending`
                    : `Upscale ${scale}x`}
              </button>

              {processing && (
                <button
                  onClick={cancelQueue}
                  className="w-full mt-2 px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-700/60 text-red-600 dark:text-red-400 text-xs font-bold uppercase tracking-wider hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex items-center justify-center gap-2"
                >
                  <StopCircle size={14} /> Stop Queue
                </button>
              )}

              {doneCount > 0 && !processing && (
                <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                    <FileImage size={11} /> Download Format
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 mb-3">
                    {DOWNLOAD_FORMATS.map((fmt) => (
                      <button
                        key={fmt.id}
                        onClick={() => setDownloadFormat(fmt.id)}
                        className={`px-2 py-1.5 rounded-lg text-center transition-all border ${
                          downloadFormat === fmt.id
                            ? 'bg-green-500 border-green-500 text-white'
                            : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-green-400 dark:hover:border-green-500'
                        }`}
                      >
                        <p className="text-[11px] font-bold leading-none">{fmt.label}</p>
                        <p className={`text-[9px] mt-0.5 ${downloadFormat === fmt.id ? 'text-green-100' : 'text-gray-400 dark:text-gray-500'}`}>
                          {fmt.blurb}
                        </p>
                      </button>
                    ))}
                  </div>

                  {DOWNLOAD_FORMATS.find((f) => f.id === downloadFormat)?.lossy && (
                    <div className="mb-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Quality</span>
                        <span className="text-[11px] font-bold text-gray-900 dark:text-white">{downloadQuality}%</span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={100}
                        step={1}
                        value={downloadQuality}
                        onChange={(e) => setDownloadQuality(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  )}

                  <button
                    onClick={downloadAll}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors flex items-center justify-center gap-2"
                  >
                    <Download size={14} />
                    Download All ({doneCount})
                  </button>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">Browser mode:</strong>{' '}
                  ESRGAN-slim via UpscalerJS. Free, private, but slow on CPU. 8x can take 1–2 min.
                </p>
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">Cloud mode:</strong>{' '}
                  Real-ESRGAN x4plus on Replicate GPU (2x/3x/4x). Sharper, denoised output that microstock sites tend to approve. Pay-as-you-go after monthly free credit; ~5–10 s per image.
                </p>
                <p>
                  <strong className="text-gray-700 dark:text-gray-300">Tip:</strong>{' '}
                  Start with 4x browser mode for the best speed/quality trade-off.
                </p>
              </div>
            </aside>
          </div>
        </div>
        <Footer />
      </main>
    </div>
  );
}

// Side-by-side reveal slider. Single positioned image clipped via inline
// style on a wrapper div so we don't have to maintain two stacked
// renders that drift on resize.
function BeforeAfter({ beforeUrl, afterUrl, sliderPos, onSliderChange }) {
  const containerRef = useRef(null);
  const draggingRef = useRef(false);

  const updateFromClientX = useCallback((clientX) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    onSliderChange(Math.max(0, Math.min(100, pct)));
  }, [onSliderChange]);

  useEffect(() => {
    function onMove(e) {
      if (!draggingRef.current) return;
      const x = e.touches ? e.touches[0].clientX : e.clientX;
      updateFromClientX(x);
    }
    function onUp() { draggingRef.current = false; }
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchend', onUp);
    };
  }, [updateFromClientX]);

  function startDrag(e) {
    draggingRef.current = true;
    const x = e.touches ? e.touches[0].clientX : e.clientX;
    updateFromClientX(x);
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full select-none rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-100 dark:border-gray-800"
      onMouseDown={startDrag}
      onTouchStart={startDrag}
    >
      <img
        src={afterUrl}
        alt="Upscaled"
        className="block w-full h-auto max-h-[480px] object-contain mx-auto"
        draggable={false}
      />
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none"
        style={{ width: `${sliderPos}%` }}
      >
        <img
          src={beforeUrl}
          alt="Original"
          className="block w-auto h-full object-cover absolute top-0 left-0"
          style={{ width: `${(100 / Math.max(sliderPos, 1)) * 100}%`, maxWidth: 'none' }}
          draggable={false}
        />
      </div>
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-lg pointer-events-none"
        style={{ left: `${sliderPos}%` }}
      >
        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-white shadow-md flex items-center justify-center text-gray-700">
          <CheckCircle2 size={12} />
        </div>
      </div>
      <div className="absolute top-2 left-2 px-2 py-0.5 bg-black/60 text-white text-[10px] uppercase tracking-wider font-bold rounded">
        Before
      </div>
      <div className="absolute top-2 right-2 px-2 py-0.5 bg-black/60 text-white text-[10px] uppercase tracking-wider font-bold rounded">
        After
      </div>
    </div>
  );
}
