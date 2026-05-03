// AI image upscaler tool. Runs entirely in the browser using UpscalerJS
// (TensorFlow.js + ESRGAN-slim models hosted on jsDelivr/unpkg). No
// server, no API key, no rate limit — the whole pipeline lives in the
// user's tab.
//
// Heavy deps (`upscaler`, `@tensorflow/tfjs`, the chosen ESRGAN model
// shard) are imported dynamically inside `runUpscale` so they're only
// pulled in when a visit actually clicks "Upscale". The route itself is
// also lazy-loaded in App.js, which keeps the main bundle untouched for
// users who never open this page.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Upload, ZoomIn, X, Download, Loader2, AlertCircle,
  Image as ImageIcon, Sparkles, Sliders, FileImage,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { useToast } from '../contexts/ToastContext';

const SCALE_OPTIONS = [
  { value: 2, label: '2x', blurb: 'Fast · ~5–15s' },
  { value: 3, label: '3x', blurb: 'Balanced' },
  { value: 4, label: '4x', blurb: 'High quality' },
  { value: 8, label: '8x', blurb: 'Slow · max detail' },
];

// Output formats the user can pick at download time. PNG is lossless
// (largest), WebP gets the best compression with a quality knob, JPG is
// the universal fallback. Quality only applies to lossy formats; PNG
// ignores it.
const DOWNLOAD_FORMATS = [
  { id: 'png',  label: 'PNG',  ext: 'png',  mime: 'image/png',  lossy: false, blurb: 'Lossless' },
  { id: 'jpeg', label: 'JPG',  ext: 'jpg',  mime: 'image/jpeg', lossy: true,  blurb: 'Smallest' },
  { id: 'webp', label: 'WebP', ext: 'webp', mime: 'image/webp', lossy: true,  blurb: 'Modern' },
];

// Cap the input dimensions so an 8x upscale on a 4K source doesn't pin
// the user's tab forever. The `patchSize` knob below means very large
// inputs *can* technically be processed in tiles, but the UX gets bad
// quickly and we'd rather the user resize first.
const MAX_INPUT_DIMENSION = 1280;

// Tile size used by UpscalerJS for patch-based processing. Smaller tiles
// = lower peak memory but more overhead. 64 keeps memory low enough that
// the 8x ESRGAN-slim model runs on mid-range laptops without crashing.
const PATCH_SIZE = 64;
const PATCH_PADDING = 4;

async function loadModelForScale(scale) {
  switch (scale) {
    case 2: return (await import('@upscalerjs/esrgan-slim/2x')).default;
    case 3: return (await import('@upscalerjs/esrgan-slim/3x')).default;
    case 4: return (await import('@upscalerjs/esrgan-slim/4x')).default;
    case 8: return (await import('@upscalerjs/esrgan-slim/8x')).default;
    default: throw new Error(`Unsupported scale ${scale}`);
  }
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

// Render a base64 PNG to a target Blob so the user gets a clean download
// rather than a navigated-away data URL.
async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

// Re-encode the result image into the user's chosen format. JPEG can't
// preserve transparency, so we paint a white background underneath
// before drawing to avoid the default black fill.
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

export default function ToolUpscaler() {
  const toast = useToast();
  const fileInputRef = useRef();

  const [file, setFile] = useState(null);
  const [originalUrl, setOriginalUrl] = useState(null);
  const [originalDims, setOriginalDims] = useState(null);
  const [scale, setScale] = useState(4);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [resultUrl, setResultUrl] = useState(null);
  const [resultDims, setResultDims] = useState(null);
  const [resultSize, setResultSize] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [sliderPos, setSliderPos] = useState(50);
  const [downloadFormat, setDownloadFormat] = useState('png');
  const [downloadQuality, setDownloadQuality] = useState(92);
  const [estimatedSize, setEstimatedSize] = useState(null);
  const [estimating, setEstimating] = useState(false);

  // Object-URL housekeeping. Revoke when the original is replaced or the
  // component unmounts so we don't leak blob memory across multiple
  // upscale runs.
  useEffect(() => () => {
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (resultUrl) URL.revokeObjectURL(resultUrl);
  }, [originalUrl, resultUrl]);

  const reset = useCallback(() => {
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setFile(null);
    setOriginalUrl(null);
    setOriginalDims(null);
    setResultUrl(null);
    setResultDims(null);
    setResultSize(null);
    setErrorMsg('');
    setProgress(0);
    setStage('');
    setSliderPos(50);
  }, [originalUrl, resultUrl]);

  const acceptFile = useCallback(async (f) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      toast.error('Please select an image file (PNG, JPG, WebP).');
      return;
    }
    if (f.size > 25 * 1024 * 1024) {
      toast.error('Image is larger than 25 MB. Please choose a smaller file.');
      return;
    }
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    const url = URL.createObjectURL(f);
    setFile(f);
    setOriginalUrl(url);
    setResultUrl(null);
    setResultDims(null);
    setResultSize(null);
    setErrorMsg('');
    setProgress(0);
    setStage('');

    try {
      const img = await loadImageElement(url);
      setOriginalDims({ w: img.naturalWidth, h: img.naturalHeight });
      if (img.naturalWidth > MAX_INPUT_DIMENSION || img.naturalHeight > MAX_INPUT_DIMENSION) {
        toast.error(`Input is ${img.naturalWidth}×${img.naturalHeight}. Resize under ${MAX_INPUT_DIMENSION}px before upscaling — large inputs are very slow on browser GPUs.`);
      }
    } catch {
      toast.error('Could not read this image. Try a different file.');
    }
  }, [originalUrl, resultUrl, toast]);

  function onFileChange(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    acceptFile(f);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    acceptFile(f);
  }

  async function runUpscale() {
    if (!file || !originalUrl) {
      toast.error('Drop an image first.');
      return;
    }
    if (originalDims && (originalDims.w > MAX_INPUT_DIMENSION || originalDims.h > MAX_INPUT_DIMENSION)) {
      toast.error(`Input is ${originalDims.w}×${originalDims.h}. Resize under ${MAX_INPUT_DIMENSION}px first.`);
      return;
    }

    setProcessing(true);
    setProgress(0);
    setErrorMsg('');
    setResultUrl(null);
    setResultDims(null);
    setResultSize(null);
    setStage('Loading AI model…');

    let upscaler;
    try {
      const [{ default: Upscaler }, model] = await Promise.all([
        import('upscaler'),
        loadModelForScale(scale),
      ]);
      upscaler = new Upscaler({ model });

      setStage('Upscaling…');
      const img = await loadImageElement(originalUrl);
      const upscaled = await upscaler.upscale(img, {
        output: 'base64',
        patchSize: PATCH_SIZE,
        padding: PATCH_PADDING,
        progress: (rate) => setProgress(Math.min(99, Math.round(rate * 100))),
      });

      const blob = await dataUrlToBlob(upscaled);
      const url = URL.createObjectURL(blob);
      const out = await loadImageElement(url);
      setResultUrl(url);
      setResultDims({ w: out.naturalWidth, h: out.naturalHeight });
      setResultSize(blob.size);
      setProgress(100);
      setStage('Done.');
      toast.success(`Upscaled to ${out.naturalWidth}×${out.naturalHeight}`);
    } catch (err) {
      const message = err?.message || 'Upscale failed. Try a smaller image or a lower scale.';
      setErrorMsg(message);
      setStage('');
      toast.error(message);
    } finally {
      // Free GPU/WebGL memory between runs so multiple upscales don't
      // pile up tensors in the TF.js backend.
      if (upscaler) {
        try { upscaler.dispose(); } catch { /* dispose can throw on partial init */ }
      }
      setProcessing(false);
    }
  }

  // Recompute the estimated download size whenever the user changes
  // format or quality. The PNG case can reuse the original blob size we
  // captured during upscale, which avoids re-encoding the (often very
  // large) bitmap on every slider tick.
  useEffect(() => {
    if (!resultUrl) {
      setEstimatedSize(null);
      return undefined;
    }
    if (downloadFormat === 'png' && resultSize) {
      setEstimatedSize(resultSize);
      setEstimating(false);
      return undefined;
    }
    let cancelled = false;
    setEstimating(true);
    const t = setTimeout(async () => {
      try {
        const { blob } = await reencodeImage(resultUrl, downloadFormat, downloadQuality);
        if (!cancelled) setEstimatedSize(blob.size);
      } catch {
        if (!cancelled) setEstimatedSize(null);
      } finally {
        if (!cancelled) setEstimating(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [resultUrl, downloadFormat, downloadQuality, resultSize]);

  async function handleDownload() {
    if (!resultUrl) return;
    try {
      const { blob, format } = await reencodeImage(resultUrl, downloadFormat, downloadQuality);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const baseName = (file?.name || 'image').replace(/\.[^.]+$/, '');
      a.download = `${baseName}-upscaled-${scale}x.${format.ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Revoke on the next tick — some browsers need the URL alive
      // long enough for the click handler to grab it.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      const message = err?.message || 'Could not export image.';
      toast.error(message);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title="Image Upscaler"
        description="Free AI image upscaler. Enlarge photos 2x, 3x, 4x, or 8x in your browser using ESRGAN super-resolution — no signup, no API key."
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
                AI super-resolution that runs 100% in your browser. No upload to any server, no API key — pick an image and a scale, then download the enlarged result.
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">
            {/* Main panel: upload / preview */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
              {!originalUrl ? (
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
                  <p className="text-sm font-bold mb-1">Drop image here or click to browse</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                    PNG, JPG, or WebP · up to 25 MB · keep dimensions under {MAX_INPUT_DIMENSION}px for best speed
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={onFileChange}
                    className="hidden"
                  />
                </button>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <ImageIcon size={14} className="text-gray-500 dark:text-gray-400 shrink-0" />
                      <p className="text-xs font-medium truncate" title={file?.name}>{file?.name}</p>
                      {originalDims && (
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 shrink-0">
                          {originalDims.w}×{originalDims.h}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={reset}
                      disabled={processing}
                      className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 disabled:opacity-40 transition-colors"
                      aria-label="Remove image"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {resultUrl ? (
                    <BeforeAfter
                      beforeUrl={originalUrl}
                      afterUrl={resultUrl}
                      sliderPos={sliderPos}
                      onSliderChange={setSliderPos}
                    />
                  ) : (
                    <div className="rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 overflow-hidden">
                      <img
                        src={originalUrl}
                        alt="Original"
                        className="block w-full h-auto max-h-[480px] object-contain mx-auto"
                      />
                    </div>
                  )}

                  {processing && (
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400 mb-1.5">
                        <span className="flex items-center gap-1.5">
                          <Loader2 size={12} className="animate-spin" />
                          {stage}
                        </span>
                        <span>{progress}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-400 to-cyan-500 transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {errorMsg && !processing && (
                    <div className="mt-4 flex items-start gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-xs">
                      <AlertCircle size={14} className="shrink-0 mt-0.5" />
                      <p>{errorMsg}</p>
                    </div>
                  )}

                  {resultUrl && resultDims && !processing && (
                    <div className="mt-4 grid grid-cols-2 gap-3 text-[11px]">
                      <div className="rounded-lg bg-gray-50 dark:bg-gray-800/50 p-2.5">
                        <p className="text-gray-500 dark:text-gray-400 uppercase tracking-wider text-[9px] font-bold mb-0.5">Original</p>
                        <p className="font-medium">{originalDims?.w}×{originalDims?.h}</p>
                      </div>
                      <div className="rounded-lg bg-gradient-to-br from-blue-50 to-cyan-50 dark:from-blue-900/20 dark:to-cyan-900/20 p-2.5">
                        <p className="text-blue-600 dark:text-cyan-300 uppercase tracking-wider text-[9px] font-bold mb-0.5">Upscaled · {scale}x</p>
                        <p className="font-medium">
                          {resultDims.w}×{resultDims.h}
                          {resultSize ? <span className="text-gray-500 dark:text-gray-400 font-normal"> · {formatBytes(resultSize)}</span> : null}
                        </p>
                      </div>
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
                    } ${processing ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <p className="text-base font-bold leading-none">{opt.label}</p>
                    <p className={`text-[9px] mt-1 ${scale === opt.value ? 'text-green-100' : 'text-gray-400 dark:text-gray-500'}`}>
                      {opt.blurb}
                    </p>
                  </button>
                ))}
              </div>

              <button
                onClick={runUpscale}
                disabled={!file || processing}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {processing ? 'Working…' : `Upscale ${scale}x`}
              </button>

              {resultUrl && !processing && (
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

                  <p className="text-[10px] text-gray-500 dark:text-gray-400 mb-2">
                    Estimated size:{' '}
                    <span className="font-medium text-gray-700 dark:text-gray-200">
                      {estimating ? '…' : (estimatedSize ? formatBytes(estimatedSize) : '—')}
                    </span>
                  </p>

                  <button
                    onClick={handleDownload}
                    disabled={!resultUrl || processing}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                  >
                    <Download size={14} />
                    Download {DOWNLOAD_FORMATS.find((f) => f.id === downloadFormat)?.label || 'Image'}
                  </button>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                <p><strong className="text-gray-700 dark:text-gray-300">Privacy:</strong> images never leave your browser.</p>
                <p><strong className="text-gray-700 dark:text-gray-300">Model:</strong> ESRGAN-slim via UpscalerJS (TensorFlow.js).</p>
                <p><strong className="text-gray-700 dark:text-gray-300">Tip:</strong> 8x on a 1000px image can take 1–2 minutes on CPU. Use 4x for balanced speed.</p>
              </div>
            </aside>
          </div>
        </div>
        <Footer />
      </main>
    </div>
  );
}

// Side-by-side reveal slider. Uses a single positioned image clipped via
// inline-style on a wrapper div so we don't have to maintain two stacked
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
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove);
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [updateFromClientX]);

  return (
    <div
      ref={containerRef}
      className="relative rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800 overflow-hidden select-none cursor-ew-resize"
      onMouseDown={(e) => { draggingRef.current = true; updateFromClientX(e.clientX); }}
      onTouchStart={(e) => { draggingRef.current = true; updateFromClientX(e.touches[0].clientX); }}
    >
      {/* Upscaled image fills the box and sets its dimensions. */}
      <img
        src={afterUrl}
        alt="Upscaled"
        draggable={false}
        className="block w-full h-auto max-h-[480px] object-contain mx-auto pointer-events-none"
      />
      {/* Original is overlaid and clipped to a left strip controlled by sliderPos. */}
      <div
        className="absolute inset-0 pointer-events-none overflow-hidden"
        style={{ width: `${sliderPos}%` }}
      >
        <img
          src={beforeUrl}
          alt="Original"
          draggable={false}
          className="block w-full h-full object-contain mx-auto"
          style={{ width: containerRef.current ? `${containerRef.current.clientWidth}px` : '100%' }}
        />
      </div>
      {/* Reveal handle */}
      <div
        className="absolute top-0 bottom-0 w-px bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.2)] pointer-events-none"
        style={{ left: `${sliderPos}%` }}
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white shadow-md flex items-center justify-center">
          <span className="text-[10px] font-bold text-gray-700">↔</span>
        </div>
      </div>
      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-bold uppercase tracking-wider">Original</span>
      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-blue-500/90 text-white text-[9px] font-bold uppercase tracking-wider">Upscaled</span>
    </div>
  );
}
