// AI image upscaler tool tuned for microstock contributors.
//
// Two modes:
//
//   • Cloud  – Calls Replicate's Real-ESRGAN through the
//                /api/upscale-proxy serverless function. The actual
//                model runs on Replicate's GPU (~5–15 s/image at 4x),
//                so the user's CPU/GPU stays idle and the tab does not
//                slow down. Charges 1 tool credit per successful run.
//                Requires the user to add a Replicate API token.
//   • Browser – Legacy path: runs entirely in the user's tab using
//                UpscalerJS (TensorFlow.js + ESRGAN). No signup, no
//                server round-trip, but slow on consumer hardware
//                because WebGL has to do all of the ML compute.
//                Quality tier picks which ESRGAN variant to load:
//                  - Fast    – ESRGAN-slim   (~1 MB, default)
//                  - Better  – ESRGAN-medium (~5 MB, sharper)
//                  - Best    – ESRGAN-thick  (~12 MB, sharpest, slow)
//                Free, no credits charged.
//
// Each mode supports 2x/3x/4x/8x scales. Output is denoised and
// re-detailed enough that microstock sites usually clear it on first
// pass.
//
// Multiple images can be queued. They process sequentially so we never
// run two upscalers at the same time (which would freeze the tab on
// CPU in Browser mode and burn redundant credits in Cloud mode). The
// current item is abortable via an AbortController; the rest of the
// queue stays untouched and can be resumed by hitting "Upscale Queue"
// again.
//
// All heavy Browser-mode deps (`upscaler`, `@tensorflow/tfjs`, the
// chosen ESRGAN model shard) are dynamically imported the first time
// an upscale is requested so the route's main JS chunk stays small.
// Cloud mode has no heavy client-side deps.

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, ZoomIn, X, Download, Loader2,
  Image as ImageIcon, Sparkles, Sliders, FileImage,
  Eye, Trash2, StopCircle, Plus, CheckCircle2,
  Cpu, Lock, BookOpen, ExternalLink,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import AuthModal from '../components/AuthModal';
import {
  REPLICATE_MODELS as DEFAULT_REPLICATE_MODELS,
  runReplicateUpscale,
} from '../services/replicateUpscale';
import {
  isAdmin,
  isPremium,
  subscribeToUpscalerModels,
} from '../services/userService';

const SCALE_OPTIONS = [
  { value: 2, label: '2x', blurb: 'Fast' },
  { value: 3, label: '3x', blurb: 'Balanced' },
  { value: 4, label: '4x', blurb: 'High quality' },
  { value: 8, label: '8x', blurb: 'Max detail' },
];

// Cloud mode skips the 3x option — Replicate's Real-ESRGAN integer
// scale parameter still accepts it, but in practice users running on
// the cloud GPU pick 2/4/8 (4 is the same default the Colab notebook
// shipped with). Keeping the set small also makes the credit cost
// predictable.
const CLOUD_SCALE_OPTIONS = [
  { value: 2, label: '2x', blurb: 'Fast' },
  { value: 4, label: '4x', blurb: 'High quality' },
  { value: 8, label: '8x', blurb: 'Max detail' },
];

const MODE_OPTIONS = [
  {
    id: 'cloud',
    label: 'Premium',
    blurb: 'GPU-accelerated upscale — fast, doesn\'t slow your PC',
    Icon: Sparkles,
  },
  {
    id: 'browser',
    label: 'Browser',
    blurb: 'Runs in your tab — free, slow on big images',
    Icon: Cpu,
  },
];

// External link the Browser-mode helper offers as an alternative to
// the slow in-tab path. Opens csvtree's branded Real-ESRGAN notebook
// straight from this repo via Colab's GitHub loader. The branch name
// `devin/initial-ui` contains a `/`, so it has to be URL-encoded as
// `%2F` — otherwise Colab's URL parser splits the path at the first
// slash and treats `devin` as the ref + `initial-ui/colab/...` as the
// file path, which 404s. Users can click "Save a copy in Drive"
// inside Colab to make it their own.
const COLAB_NOTEBOOK_URL = 'https://colab.research.google.com/github/minhajulofficial/microstock-metadata-generator-ui/blob/devin%2Finitial-ui/colab/csvtree-upscaler.ipynb';

const MODE_STORAGE = 'csvtree_upscaler_mode';
const CLOUD_MODEL_STORAGE = 'csvtree_upscaler_cloud_model';
const FACE_ENHANCE_STORAGE = 'csvtree_upscaler_face_enhance';

const QUALITY_OPTIONS = [
  {
    id: 'fast',
    label: 'Fast',
    blurb: 'Lightest model, snappiest result',
    pkg: 'esrgan-slim',
  },
  {
    id: 'better',
    label: 'Better',
    blurb: 'Sharper details — stock-friendly',
    pkg: 'esrgan-medium',
  },
  {
    id: 'best',
    label: 'Best',
    blurb: 'Sharpest — slow at 8x',
    pkg: 'esrgan-thick',
  },
];

const DOWNLOAD_FORMATS = [
  { id: 'png',  label: 'PNG',  ext: 'png',  mime: 'image/png',  lossy: false, blurb: 'Lossless' },
  { id: 'jpeg', label: 'JPG',  ext: 'jpg',  mime: 'image/jpeg', lossy: true,  blurb: 'Smallest' },
  { id: 'webp', label: 'WebP', ext: 'webp', mime: 'image/webp', lossy: true,  blurb: 'Modern' },
];

// Cap input dimensions so a 4K source at 8x doesn't pin the tab.
const MAX_INPUT_DIMENSION = 1600;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_BATCH_FILES = 20;

// UpscalerJS patch tile size. Patch=32 generated ~350 tiny patches per
// 512px image and was dominated by per-patch overhead — a single
// 4x upscale would take minutes on a fast laptop. 64/8 fits in WebGL
// texture limits even at 8x scale (output patch 512px) while cutting
// patch count ~4x for a real-world speed-up. 8x scale drops to a
// smaller patch to stay safely under WebGL's MAX_TEXTURE_SIZE on
// mid-range GPUs (output patch 384px).
const PATCH_SIZE_DEFAULT = 64;
const PATCH_SIZE_8X = 48;
const PATCH_PADDING = 8;

const QUALITY_STORAGE = 'csvtree_upscaler_quality';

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

// `import()` template literals don't get tree-shaken, so each
// (quality, scale) variant has to be enumerated explicitly. UpscalerJS
// publishes 2x/3x/4x/8x for each ESRGAN tier.
async function loadModelForQuality(quality, scale) {
  if (quality === 'best') {
    switch (scale) {
      case 2: return (await import('@upscalerjs/esrgan-thick/2x')).default;
      case 3: return (await import('@upscalerjs/esrgan-thick/3x')).default;
      case 4: return (await import('@upscalerjs/esrgan-thick/4x')).default;
      case 8: return (await import('@upscalerjs/esrgan-thick/8x')).default;
      default: throw new Error(`Unsupported scale ${scale}`);
    }
  }
  if (quality === 'better') {
    switch (scale) {
      case 2: return (await import('@upscalerjs/esrgan-medium/2x')).default;
      case 3: return (await import('@upscalerjs/esrgan-medium/3x')).default;
      case 4: return (await import('@upscalerjs/esrgan-medium/4x')).default;
      case 8: return (await import('@upscalerjs/esrgan-medium/8x')).default;
      default: throw new Error(`Unsupported scale ${scale}`);
    }
  }
  switch (scale) {
    case 2: return (await import('@upscalerjs/esrgan-slim/2x')).default;
    case 3: return (await import('@upscalerjs/esrgan-slim/3x')).default;
    case 4: return (await import('@upscalerjs/esrgan-slim/4x')).default;
    case 8: return (await import('@upscalerjs/esrgan-slim/8x')).default;
    default: throw new Error(`Unsupported scale ${scale}`);
  }
}

// Force a WebGL backend on the first upscale call. Without this, TF.js
// silently falls back to the CPU backend on browsers where WebGL fails
// to initialise, which makes a single image take literally minutes
// instead of seconds. We surface that condition as a real error
// message rather than an apparent hang at 12%.
let tfBackendReady = null;
async function ensureWebGLBackend() {
  if (tfBackendReady) return tfBackendReady;
  tfBackendReady = (async () => {
    const tf = await import('@tensorflow/tfjs');
    try {
      await tf.setBackend('webgl');
      await tf.ready();
    } catch {
      // Fall through; tf.getBackend() will report what we actually got.
    }
    const backend = tf.getBackend();
    if (backend !== 'webgl') {
      throw new Error(
        'WebGL is unavailable in this browser, so AI upscaling would take many minutes per image. Enable hardware acceleration in your browser settings (or try Chrome / Edge / Firefox) and reload.',
      );
    }
    return backend;
  })();
  try {
    return await tfBackendReady;
  } catch (err) {
    // Allow a retry on next call (user may have toggled hw accel).
    tfBackendReady = null;
    throw err;
  }
}

// Browser-side upscale. Returns { url, blob, w, h }.
async function runUpscale({ file, scale, quality, onProgress, signal }) {
  const objUrl = URL.createObjectURL(file);
  let upscaler;
  try {
    onProgress(2, 'Loading AI model…');
    const [{ default: Upscaler }, model] = await Promise.all([
      import('upscaler'),
      loadModelForQuality(quality, scale),
      ensureWebGLBackend(),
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

    const patchSize = scale >= 8 ? PATCH_SIZE_8X : PATCH_SIZE_DEFAULT;

    onProgress(12, 'Upscaling…');
    const dataUrl = await upscaler.upscale(img, {
      patchSize,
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
  const gate = useToolGate('upscaler');
  const fileInputRef = useRef();
  const abortRef = useRef(null);
  const { currentUser, userDoc } = useAuth();
  const admin = isAdmin(currentUser);
  const premium = isPremium({ ...(currentUser || {}), plan: userDoc?.plan });

  const [showAuth, setShowAuth] = useState(false);
  const [items, setItems] = useState([]);
  const [scale, setScale] = useState(4);
  const [quality, setQuality] = useState(() => {
    try {
      const saved = localStorage.getItem(QUALITY_STORAGE);
      if (saved && QUALITY_OPTIONS.some((q) => q.id === saved)) return saved;
    } catch { /* private mode / disabled storage */ }
    return 'fast';
  });
  // Mode picker. Default to Premium (cloud) for everyone now that the
  // admin-provisioned Replicate token means users don't need to bring
  // their own key. Browser is still a fallback if Premium is offline.
  const [mode, setMode] = useState(() => {
    try {
      const saved = localStorage.getItem(MODE_STORAGE);
      if (saved === 'cloud' || saved === 'browser') return saved;
    } catch { /* private mode / disabled storage */ }
    return 'cloud';
  });

  // Live model registry from Firestore (`settings/upscaler_models`).
  // Falls back to the static list shipped in replicateUpscale.js until
  // the subscription delivers the first snapshot, so the picker is
  // never empty even on a cold reload.
  const [models, setModels] = useState(() =>
    DEFAULT_REPLICATE_MODELS.map((m) => ({
      id: m.id,
      label: m.label,
      enabled: true,
      accessLevel: m.accessLevel,
    })),
  );
  useEffect(() => {
    const unsub = subscribeToUpscalerModels((list) => {
      // Public read; non-admin reads are allowed because this is a
      // settings doc, not the privileged token doc.
      setModels(list);
    });
    return () => { try { unsub && unsub(); } catch { /* ignore */ } };
  }, []);

  // Models the picker actually shows: enabled ones, with the static
  // metadata from replicateUpscale.js merged in (blurb, supportsFaceEnhance).
  const visibleModels = useMemo(() => {
    return models
      .filter((m) => m.enabled !== false)
      .map((m) => {
        const meta = DEFAULT_REPLICATE_MODELS.find((d) => d.id === m.id);
        return {
          ...meta,
          ...m,
          // Premium gating in the picker: free users can't actually
          // start a run, but they still see the model with a lock.
          locked: m.accessLevel === 'premium' && !premium,
        };
      });
  }, [models, premium]);

  const [cloudModel, setCloudModel] = useState(() => {
    try {
      const saved = localStorage.getItem(CLOUD_MODEL_STORAGE);
      if (saved && DEFAULT_REPLICATE_MODELS.some((m) => m.id === saved)) return saved;
    } catch { /* ignore */ }
    return DEFAULT_REPLICATE_MODELS[0].id;
  });
  const [faceEnhance, setFaceEnhance] = useState(() => {
    try {
      return localStorage.getItem(FACE_ENHANCE_STORAGE) === '1';
    } catch { return false; }
  });
  const [processing, setProcessing] = useState(false);
  const [downloadFormat, setDownloadFormat] = useState('png');
  const [downloadQuality, setDownloadQuality] = useState(92);
  const [expandedId, setExpandedId] = useState(null);
  const [sliderPos, setSliderPos] = useState(50);
  const [dragOver, setDragOver] = useState(false);

  // Resolve metadata for the currently-selected model, falling back to
  // the first enabled+visible option if the saved selection has been
  // disabled or removed since the user's last visit.
  const cloudModelMeta = useMemo(
    () =>
      visibleModels.find((m) => m.id === cloudModel)
      || visibleModels[0]
      || DEFAULT_REPLICATE_MODELS[0],
    [visibleModels, cloudModel],
  );
  // Auto-snap the selection if the saved model has been disabled or
  // hidden so the user doesn't see an empty/locked picker.
  useEffect(() => {
    if (!visibleModels.length) return;
    const stillVisible = visibleModels.find((m) => m.id === cloudModel);
    if (!stillVisible) {
      setCloudModel(visibleModels[0].id);
    } else if (stillVisible.locked) {
      // Free user: bump them off the locked model to the first free one
      // so the run button isn't stuck in a locked state.
      const free = visibleModels.find((m) => !m.locked);
      if (free) setCloudModel(free.id);
    }
  }, [visibleModels, cloudModel]);

  // Persist quality picker across reloads.
  useEffect(() => {
    try { localStorage.setItem(QUALITY_STORAGE, quality); }
    catch { /* private mode / disabled storage */ }
  }, [quality]);

  useEffect(() => {
    try { localStorage.setItem(MODE_STORAGE, mode); }
    catch { /* ignore */ }
    // Cloud mode only exposes 2/4/8x. If the user was on 3x in Browser
    // mode and switches over, snap to 4x so the picker doesn't render
    // an "orphan" selection.
    if (mode === 'cloud' && !CLOUD_SCALE_OPTIONS.some((o) => o.value === scale)) {
      setScale(4);
    }
  }, [mode, scale]);

  useEffect(() => {
    try { localStorage.setItem(CLOUD_MODEL_STORAGE, cloudModel); }
    catch { /* ignore */ }
  }, [cloudModel]);

  useEffect(() => {
    try { localStorage.setItem(FACE_ENHANCE_STORAGE, faceEnhance ? '1' : '0'); }
    catch { /* ignore */ }
  }, [faceEnhance]);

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

  // Mode-aware preflight. Browser mode is free, so we accept the run
  // even when the credit gate would refuse for `out-of-credits`. We
  // still respect login / disabled / blocked / premium gating from the
  // shared hook because those are about *whether* the tool is available
  // at all, not about pricing.
  function preflightForMode(currentMode) {
    const pre = gate.preflight();
    if (currentMode === 'browser' && pre.reason === 'out-of-credits') {
      return { allowed: true, reason: null, cost: 0 };
    }
    return pre;
  }

  async function runQueue() {
    if (processing) return;

    const queued = items.filter((it) => it.status === 'queued');
    if (!queued.length) {
      toast.error('Queue is empty. Drop some images first.');
      return;
    }

    if (mode === 'cloud' && cloudModelMeta?.locked) {
      toast.error(`${cloudModelMeta.label} is a Premium model. Upgrade your plan or pick a different model.`);
      return;
    }

    // Pre-flight gate check — block here so the user sees the gate
    // banner reason rather than a generic toast.
    const pre = preflightForMode(mode);
    if (!pre.allowed) {
      if (pre.reason === 'sign-in-required') setShowAuth(true);
      else toast.error('You can\'t run the upscaler right now. See the banner above for details.');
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
        // Re-check before each item — credits may have run out mid-batch.
        const itemPre = preflightForMode(mode);
        if (!itemPre.allowed) {
          updateItem(item.id, {
            status: 'failed',
            error: itemPre.reason === 'out-of-credits'
              ? `Out of credits — need ${itemPre.cost}, have ${gate.credits}.`
              : 'Locked. Please review the banner above.',
            stage: '', progress: 0,
          });
          continue;
        }
        updateItem(item.id, { status: 'processing', progress: 0, stage: 'Starting…', error: '' });

        const onProgress = (pct, stage) => {
          updateItem(item.id, { progress: pct, stage });
        };

        try {
          const result = mode === 'cloud'
            ? await runReplicateUpscale({
                file: item.file,
                scale,
                model: cloudModel,
                faceEnhance,
                onProgress,
                signal: abortRef.current.signal,
              })
            : await runUpscale({
                file: item.file,
                scale,
                quality,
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
            modeUsed: mode,
          });

          // Charge credits only on a successful Cloud run. Browser mode
          // is free — the user paid in CPU cycles, no need to also
          // charge them in tool credits.
          if (mode === 'cloud') {
            gate.charge({ scale, mode, model: cloudModel, faceEnhance }).catch(() => {});
          }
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
      <SiteMeta {...(getToolSeo('upscaler') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[220px]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>

          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-400 to-cyan-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <ZoomIn size={22} />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold">Image Upscaler</h1>
                {mode === 'cloud'
                  ? <CreditCostBadge cost={gate.cost} />
                  : <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300 border border-gray-200 dark:border-gray-700">Free</span>}
                {mode === 'browser' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-200 dark:border-amber-700/60">Legacy / slow</span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                {mode === 'cloud'
                  ? 'GPU-accelerated upscaling — fast and crisp, without slowing down your browser. Charges 1 credit per successful upscale.'
                  : 'Legacy in-browser path — free but slow on big images. Switch to Premium above for the fast cloud-GPU path.'}
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="Image Upscaler" onSignIn={() => setShowAuth(true)} />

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

              {/* Mode picker (Cloud vs Browser). */}
              <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Mode</p>
              <div className="grid grid-cols-2 gap-2 mb-2">
                {MODE_OPTIONS.map((opt) => {
                  const Icon = opt.Icon;
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => setMode(opt.id)}
                      disabled={processing}
                      className={`px-2 py-2 rounded-lg text-left transition-all border ${
                        active
                          ? 'bg-green-500 border-green-500 text-white'
                          : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-green-400 dark:hover:border-green-500'
                      } ${processing ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon size={12} />
                        <p className="text-[11px] font-bold leading-none">{opt.label}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug mb-4">
                {MODE_OPTIONS.find((m) => m.id === mode)?.blurb}
              </p>

              {mode === 'cloud' ? (
                <CloudSettings
                  cloudModel={cloudModel}
                  setCloudModel={setCloudModel}
                  faceEnhance={faceEnhance}
                  setFaceEnhance={setFaceEnhance}
                  scale={scale}
                  setScale={setScale}
                  processing={processing}
                  cloudModelMeta={cloudModelMeta}
                  visibleModels={visibleModels}
                  toast={toast}
                />
              ) : (
                <>
                  <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Quality</p>
                  <div className="grid grid-cols-3 gap-2 mb-1">
                    {QUALITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setQuality(opt.id)}
                        disabled={processing}
                        className={`px-2 py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all border ${
                          quality === opt.id
                            ? 'bg-green-500 border-green-500 text-white'
                            : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-green-400'
                        } ${processing ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug mb-4">
                    {QUALITY_OPTIONS.find((q) => q.id === quality)?.blurb}
                    {' · '}
                    {quality === 'best' && 'first run downloads ~12 MB model'}
                    {quality === 'better' && 'first run downloads ~5 MB model'}
                    {quality === 'fast' && 'first run downloads ~1 MB model'}
                  </p>

                  <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Scale</p>
                  <div className="grid grid-cols-2 gap-2 mb-4">
                    {SCALE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => setScale(opt.value)}
                        disabled={processing}
                        className={`px-2 py-2.5 rounded-lg text-left transition-all border ${
                          scale === opt.value
                            ? 'bg-green-500 border-green-500 text-white'
                            : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-green-400 dark:hover:border-green-500'
                        } ${processing ? 'opacity-40 cursor-not-allowed' : ''}`}
                      >
                        <p className="text-base font-bold leading-none">{opt.label}</p>
                        <p className={`text-[9px] mt-1 ${
                          scale === opt.value ? 'text-green-100' : 'text-gray-400 dark:text-gray-500'
                        }`}>
                          {opt.blurb}
                        </p>
                      </button>
                    ))}
                  </div>
                </>
              )}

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
                    : `${mode === 'cloud' ? 'Premium Upscale' : 'Browser Upscale'} ${scale}x`}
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

              {/* Public-facing helper: every signed-in user sees the
                  Colab option. It's framed as another way to upscale
                  (free, on Google's GPU) and ships with an inline
                  tutorial so a brand-new user can follow along without
                  prior Colab experience. The admin notes block below
                  is hidden from regular users so the sidebar stays
                  clean. */}
              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-3 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                <div className="rounded-xl border border-amber-200 dark:border-amber-700/60 bg-amber-50/60 dark:bg-amber-900/20 p-3 space-y-3">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
                      Another way to upscale · Free
                    </p>
                    <p className="text-[12px] font-extrabold text-amber-900 dark:text-amber-100 mt-1 leading-snug">
                      Upscale on a free Colab GPU
                    </p>
                    <p className="text-[10.5px] text-amber-900/80 dark:text-amber-100/80 mt-1.5 leading-relaxed">
                      Runs the same <strong>Real-ESRGAN</strong> model the Premium mode uses, but on Google&apos;s free Colab GPU instead. No credits, no Replicate bill, no browser slowdown — just a one-minute one-time setup. Best for batch jobs of 10+ images.
                    </p>
                  </div>

                  <a
                    href={COLAB_NOTEBOOK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white text-[11px] font-bold uppercase tracking-wider transition-colors shadow-sm"
                  >
                    <BookOpen size={13} />
                    Open Colab Upscaler
                    <ExternalLink size={11} />
                  </a>

                  <details className="group text-[10.5px] text-amber-900/85 dark:text-amber-100/85 leading-relaxed">
                    <summary className="cursor-pointer list-none flex items-center justify-between gap-2 font-bold text-amber-800 dark:text-amber-200 hover:text-amber-900 dark:hover:text-amber-100 select-none">
                      <span>How to use this · Step-by-step tutorial</span>
                      <span className="text-[14px] leading-none transition-transform group-open:rotate-45 select-none" aria-hidden="true">+</span>
                    </summary>

                    <div className="mt-3 space-y-2.5 pl-0.5">
                      <p>
                        <strong className="text-amber-900 dark:text-amber-100">Who is this for?</strong>{' '}
                        Anyone who wants to upscale images without spending credits or paying Replicate. You only need a free Google account.
                      </p>

                      <ol className="space-y-2 list-decimal pl-4 marker:font-bold marker:text-amber-700 dark:marker:text-amber-300">
                        <li>
                          <strong className="text-amber-900 dark:text-amber-100">Open the notebook.</strong>{' '}
                          Click <em>Open Colab Upscaler</em> above. Google will ask you to sign in if you aren&apos;t already.
                        </li>
                        <li>
                          <strong className="text-amber-900 dark:text-amber-100">Save your own copy.</strong>{' '}
                          In Colab&apos;s top-left, click <em>File → Save a copy in Drive</em>. Now you have your personal editable copy that you can re-run anytime from your Google Drive.
                        </li>
                        <li>
                          <strong className="text-amber-900 dark:text-amber-100">Switch to a GPU runtime.</strong>{' '}
                          Top menu: <em>Runtime → Change runtime type → T4 GPU → Save</em>. Without a GPU it still works, but it is much slower.
                        </li>
                        <li>
                          <strong className="text-amber-900 dark:text-amber-100">Run Step 1 — Setup.</strong>{' '}
                          Click the ▶ button on the first cell. It installs Real-ESRGAN and (optionally) connects your Google Drive so results auto-save there. Takes about 60–90 seconds.
                        </li>
                        <li>
                          <strong className="text-amber-900 dark:text-amber-100">Run Step 2 — Upload.</strong>{' '}
                          Click ▶ on the upload cell. Drag in your image files (or a <code>.zip</code>), or paste a path to a file already inside your Google Drive.
                        </li>
                        <li>
                          <strong className="text-amber-900 dark:text-amber-100">Run Step 3 — Upscale.</strong>{' '}
                          Pick your model and scale on the right-hand form (use <strong>4x</strong> for most microstock work), then click ▶. Each image takes about 5–15 seconds on a T4 GPU. The notebook bundles every result into a ZIP, downloads it automatically, and also copies everything to your Google Drive if it&apos;s connected.
                        </li>
                      </ol>

                      <div className="rounded-md border border-amber-300/60 dark:border-amber-600/40 bg-amber-100/60 dark:bg-amber-900/30 px-2.5 py-2 text-[10px] leading-relaxed">
                        <strong className="text-amber-900 dark:text-amber-100">Tip:</strong>{' '}
                        Colab spins up a fresh runtime every time, so Step 1 has to run once per session. Steps 2 and 3 can be re-run as many times as you like — upload more images, change settings, hit ▶ again.
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="rounded-md bg-amber-100/50 dark:bg-amber-900/30 px-2 py-1.5">
                          <p className="text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">Pros</p>
                          <p className="text-[10px] text-amber-900/85 dark:text-amber-100/85 mt-0.5">Free · Same model · Drive backup · Batch friendly</p>
                        </div>
                        <div className="rounded-md bg-amber-100/50 dark:bg-amber-900/30 px-2 py-1.5">
                          <p className="text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">Cons</p>
                          <p className="text-[10px] text-amber-900/85 dark:text-amber-100/85 mt-0.5">Manual setup · Needs Google account · Colab can disconnect on long idles</p>
                        </div>
                      </div>
                    </div>
                  </details>
                </div>

                {admin && (
                  <div className="space-y-2 pt-2 border-t border-dashed border-gray-200 dark:border-gray-800">
                    <p className="text-[9px] font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider">
                      Admin notes
                    </p>
                    {mode === 'cloud' ? (
                      <>
                        <p>
                          <strong className="text-gray-700 dark:text-gray-300">Fast cloud GPU:</strong>{' '}
                          Real-ESRGAN runs on Replicate — your CPU/GPU stays idle, no model downloads, no tab freeze. Typical 4x upscale finishes in 5–15 s per image.
                        </p>
                        <p>
                          <strong className="text-gray-700 dark:text-gray-300">Pricing:</strong>{' '}
                          1 credit per successful upscale. Replicate also bills your own account for the GPU seconds (~$0.01–$0.03 per 4x upscale).
                        </p>
                        <p>
                          <strong className="text-gray-700 dark:text-gray-300">Tip:</strong>{' '}
                          Toggle face-enhance on for portraits. Source images are auto-resized to 1600px before sending so very large files still work without timing out.
                        </p>
                      </>
                    ) : (
                      <>
                        <p>
                          <strong className="text-gray-700 dark:text-gray-300">100% free &amp; private:</strong>{' '}
                          Everything runs in your browser via UpscalerJS + TensorFlow.js. Images never leave your device.
                        </p>
                        <p>
                          <strong className="text-gray-700 dark:text-gray-300">Quality tiers:</strong>{' '}
                          Fast = ESRGAN-slim, Better = ESRGAN-medium, Best = ESRGAN-thick. Higher tiers download a bigger model the first time and run slower, but produce sharper output that's closer to stock-site QC standards.
                        </p>
                        <p>
                          <strong className="text-gray-700 dark:text-gray-300">Slower than Premium mode:</strong>{' '}
                          Browser ML is bottlenecked by WebGL on consumer hardware. Switch to Premium above for the GPU-accelerated path.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
        <Footer />
      </main>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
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

// Sidebar block shown when the user has Premium mode selected. Lives
// in this file because it's tightly coupled to the upscaler's state —
// the abstraction wouldn't pay for itself outside of this page.
//
// `visibleModels` is the live list from Firestore filtered to enabled
// models, with a `locked` boolean attached for free users vs premium
// models so the picker can show a lock icon + "Premium only" tooltip
// without re-deriving the gating here.
function CloudSettings({
  cloudModel, setCloudModel,
  faceEnhance, setFaceEnhance,
  scale, setScale,
  processing,
  cloudModelMeta,
  visibleModels,
  toast,
}) {
  return (
    <>
      {/* Premium model picker. Free users see all models but premium
          ones are dimmed with a lock icon — clicking surfaces a tooltip
          asking them to upgrade so they understand why they can't pick
          it (instead of silently failing on run). */}
      <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Model</p>
      <div className="grid grid-cols-1 gap-2 mb-1">
        {visibleModels.length === 0 ? (
          <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug">
            No upscaler models are enabled. Ask the admin to enable one
            in the Premium Upscaler settings.
          </p>
        ) : visibleModels.map((m) => {
          const selected = cloudModel === m.id;
          const blurb = m.blurb || '';
          const onClick = () => {
            if (m.locked) {
              toast.error(`${m.label} is a Premium model. Contact the admin to upgrade your plan.`);
              return;
            }
            setCloudModel(m.id);
          };
          return (
            <button
              key={m.id}
              onClick={onClick}
              disabled={processing}
              title={m.locked ? 'Premium only — contact admin to upgrade' : undefined}
              className={`relative px-2 py-2 rounded-lg text-left transition-all border ${
                selected
                  ? 'bg-green-500 border-green-500 text-white'
                  : m.locked
                    ? 'bg-gray-50 dark:bg-gray-800/40 border-gray-100 dark:border-gray-800 text-gray-400 dark:text-gray-500 hover:border-amber-300 dark:hover:border-amber-700/60'
                    : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-green-400'
              } ${processing ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold leading-none flex-1">{m.label}</p>
                {m.locked && (
                  <span className="inline-flex items-center gap-1 px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[8px] font-bold uppercase tracking-wider">
                    <Lock size={9} /> Premium
                  </span>
                )}
                {!m.locked && m.accessLevel === 'premium' && !selected && (
                  <span className="inline-flex items-center px-1 py-0.5 rounded bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 text-[8px] font-bold uppercase tracking-wider">
                    Premium
                  </span>
                )}
              </div>
              <p className={`text-[9px] mt-1 ${selected ? 'text-green-100' : 'text-gray-400 dark:text-gray-500'}`}>
                {blurb}
              </p>
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug mb-4">
        Runs on a cloud GPU — ~5–15 s per image at 4x.
      </p>

      {/* Face Enhance toggle (only when the model supports it). */}
      {cloudModelMeta?.supportsFaceEnhance && (
        <label className="flex items-start gap-2 mb-4 cursor-pointer">
          <input
            type="checkbox"
            checked={faceEnhance}
            onChange={(e) => setFaceEnhance(e.target.checked)}
            disabled={processing}
            className="mt-0.5 accent-green-500 disabled:opacity-50"
          />
          <span className="flex-1">
            <span className="block text-[11px] font-bold text-gray-900 dark:text-gray-100">Face enhance</span>
            <span className="block text-[10px] text-gray-500 dark:text-gray-400 leading-snug">
              Adds GFPGAN face restoration. Best for portraits; slightly slower.
            </span>
          </span>
        </label>
      )}

      {/* Cloud scale (2/4/8). */}
      <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Scale</p>
      <div className="grid grid-cols-3 gap-2 mb-4">
        {CLOUD_SCALE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => setScale(opt.value)}
            disabled={processing}
            className={`px-2 py-2.5 rounded-lg text-left transition-all border ${
              scale === opt.value
                ? 'bg-green-500 border-green-500 text-white'
                : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-green-400 dark:hover:border-green-500'
            } ${processing ? 'opacity-40 cursor-not-allowed' : ''}`}
          >
            <p className="text-base font-bold leading-none">{opt.label}</p>
            <p className={`text-[9px] mt-1 ${
              scale === opt.value ? 'text-green-100' : 'text-gray-400 dark:text-gray-500'
            }`}>
              {opt.blurb}
            </p>
          </button>
        ))}
      </div>
    </>
  );
}
