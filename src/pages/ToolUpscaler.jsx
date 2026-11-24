// Image Upscaler — internal since 2026-11-24 (all-in-one round).
//
// Upload -> choose a scale (2x-8x) -> upscale -> download. The upscale
// itself runs server-side (POST /api/upscale -> Replicate Real-ESRGAN);
// this page never sees an API key. 1 credit per successful upscale,
// charged via gate.charge() AFTER success only — a failed upscale never
// charges (same pattern as the Background Remover).
//
// This route used to not exist: the landing "Try Image Upscaler" CTA
// linked here and hit NotFound. It lands here now.

import React, { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import SiteMeta from '../components/SiteMeta';
import AdSlot from '../components/AdSlot';
import Footer from '../components/Footer';
import { getToolSeo } from '../data/toolSeo';
import { useAuth } from '../contexts/AuthContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner from '../components/ToolGateBanner';
import {
  ZoomIn,
  Upload,
  Download,
  RefreshCw,
  X,
  Loader2,
  ExternalLink,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import {
  UPSCALE_SCALES,
  UPSCALE_DEFAULT_SCALE,
  validateUpscaleFile,
  validateUpscaleDimensions,
  fileToDataUri,
  imageDimensions,
  upscaleImage,
  fetchUpscaledImage,
} from '../services/upscalerService';

function extForBlob(blob) {
  if (blob && blob.type === 'image/jpeg') return 'jpg';
  if (blob && blob.type === 'image/webp') return 'webp';
  return 'png';
}

function baseName(name) {
  return String(name || 'image').replace(/\.[^.]+$/, '') || 'image';
}

export default function ToolUpscaler() {
  const meta = getToolSeo('upscaler') || {};
  const { currentUser } = useAuth();
  const gate = useToolGate('upscaler');
  const navigate = useNavigate();
  const fileRef = useRef(null);

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [dims, setDims] = useState(null);
  const [scale, setScale] = useState(UPSCALE_DEFAULT_SCALE);
  const [faceEnhance, setFaceEnhance] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // { blobUrl, outputUrl, fileName }

  const cost = Number(gate.tool?.cost) || 1;

  const reset = useCallback(() => {
    if (result?.blobUrl) URL.revokeObjectURL(result.blobUrl);
    setFile(null);
    setPreview('');
    setDims(null);
    setScale(UPSCALE_DEFAULT_SCALE);
    setFaceEnhance(false);
    setError('');
    setResult(null);
    setBusy(false);
  }, [result]);

  const handleFile = useCallback(async (picked) => {
    if (!picked) return;
    setError('');
    setResult(null);
    const fileErr = validateUpscaleFile(picked);
    if (fileErr) {
      setError(fileErr);
      return;
    }
    try {
      const dataUri = await fileToDataUri(picked);
      const d = await imageDimensions(dataUri);
      const dimErr = validateUpscaleDimensions(d.width, d.height);
      if (dimErr) {
        setError(dimErr);
        return;
      }
      setFile(picked);
      setPreview(dataUri);
      setDims(d);
    } catch {
      setError('Could not read the image — please try another file.');
    }
  }, []);

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragOver(false);
      handleFile(e.dataTransfer.files && e.dataTransfer.files[0]);
    },
    [handleFile],
  );

  const onUpscale = useCallback(async () => {
    if (!preview || busy) return;
    if (!gate.canRun()) return;
    setBusy(true);
    setError('');
    try {
      const idToken = currentUser ? await currentUser.getIdToken() : '';
      const data = await upscaleImage({ imageDataUri: preview, scale, faceEnhance, idToken });
      // The server returns a URL, not pixels — fetch it as a blob so the
      // page can preview it and offer a download. Direct-link fallback
      // stays available when the fetch fails (CORS / hotlink guards).
      let blobUrl = '';
      let fileName = `${baseName(file?.name)}-upscaled-${scale}x.png`;
      try {
        const blob = await fetchUpscaledImage(data.outputUrl);
        blobUrl = URL.createObjectURL(blob);
        fileName = `${baseName(file?.name)}-upscaled-${scale}x.${extForBlob(blob)}`;
      } catch {
        blobUrl = '';
      }
      setResult({ blobUrl, outputUrl: data.outputUrl, fileName });
      // Charge AFTER success only — a failed upscale never charges.
      if (gate.charge) gate.charge({ scale }).catch(() => {});
    } catch (e) {
      setError(e.message || 'Upscale failed — please try again.');
    } finally {
      setBusy(false);
    }
  }, [preview, busy, gate, currentUser, scale, faceEnhance, file]);

  const download = useCallback(() => {
    if (!result) return;
    const href = result.blobUrl || result.outputUrl;
    const a = document.createElement('a');
    a.href = href;
    a.download = result.fileName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, [result]);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...meta} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-400 to-cyan-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <ZoomIn size={22} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Image Upscaler</h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Upscale photos 2×–8× with AI — sharper details, print-ready results.
                {cost > 0 ? ` ${cost} credit per successful upscale.` : ' Free.'}
              </p>
            </div>
          </header>

          {!gate.canUse ? (
            <ToolGateBanner gate={gate} />
          ) : (
            <div className="space-y-5">
              {!preview ? (
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  onClick={() => fileRef.current?.click()}
                  className={`rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-colors ${
                    dragOver
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
                      : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900/50 hover:border-blue-400'
                  }`}
                >
                  <Upload size={28} className="mx-auto mb-3 text-blue-500" />
                  <p className="text-sm font-bold">Drop an image here, or click to browse</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                    JPG, PNG or WebP · under 4 MB · longest side up to 4096 px
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files && e.target.files[0])}
                  />
                </div>
              ) : (
                <div className="grid md:grid-cols-[1fr_300px] gap-4 items-start">
                  <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        {result ? 'Upscaled result' : 'Original'}
                      </p>
                      <button
                        onClick={reset}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-500 hover:text-red-500"
                      >
                        <X size={12} /> Start over
                      </button>
                    </div>
                    <div className="rounded-xl overflow-hidden bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] dark:bg-[repeating-conic-gradient(#1f2937_0%_25%,#111827_0%_50%)] flex items-center justify-center min-h-[240px]">
                      {result && result.blobUrl ? (
                        <img src={result.blobUrl} alt="Upscaled" className="max-h-[480px] w-auto max-w-full object-contain" />
                      ) : result ? (
                        <div className="p-8 text-center">
                          <ImageIcon size={24} className="mx-auto mb-2 text-gray-400" />
                          <p className="text-xs text-gray-500">Preview could not be loaded in-page.</p>
                          <a href={result.outputUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-blue-600 dark:text-blue-400 underline">
                            Open the upscaled image
                          </a>
                        </div>
                      ) : (
                        <img src={preview} alt="Original" className="max-h-[480px] w-auto max-w-full object-contain" />
                      )}
                    </div>
                    {dims && (
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-3">
                        {dims.width} × {dims.height} px
                        {result ? ` → ${dims.width * scale} × ${dims.height * scale} px (${scale}×)` : ` → ${dims.width * scale} × ${dims.height * scale} px at ${scale}×`}
                      </p>
                    )}
                    {result && (
                      <div className="flex flex-wrap gap-2 mt-4">
                        <button
                          onClick={download}
                          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold uppercase tracking-wider"
                        >
                          <Download size={13} /> Download
                        </button>
                        <a
                          href={result.outputUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 text-xs font-bold"
                        >
                          <ExternalLink size={12} /> Direct link
                        </a>
                        <button
                          onClick={reset}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 text-xs font-bold"
                        >
                          <RefreshCw size={12} /> Upscale another
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-4 space-y-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Scale</p>
                      <div className="grid grid-cols-4 gap-1.5">
                        {UPSCALE_SCALES.map((s) => (
                          <button
                            key={s}
                            onClick={() => setScale(s)}
                            disabled={busy || !!result}
                            className={`py-2 rounded-lg text-xs font-extrabold border transition-colors ${
                              scale === s
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'border-gray-300 dark:border-gray-700 hover:border-blue-400'
                            } disabled:opacity-50`}
                          >
                            {s}×
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="flex items-start gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={faceEnhance}
                        onChange={(e) => setFaceEnhance(e.target.checked)}
                        disabled={busy || !!result}
                        className="accent-blue-600 mt-0.5"
                      />
                      <span>
                        <span className="font-bold block">Face enhance</span>
                        <span className="text-gray-500 dark:text-gray-400">Extra detail recovery for portraits.</span>
                      </span>
                    </label>
                    {!result && (
                      <button
                        onClick={onUpscale}
                        disabled={busy || !preview}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider"
                      >
                        {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                        {busy ? 'Upscaling…' : `Upscale ${scale}×${cost > 0 ? ` · ${cost} credit` : ''}`}
                      </button>
                    )}
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                      Powered by Real-ESRGAN. A failed upscale never charges a credit.
                    </p>
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs px-4 py-3">
                  {error}
                </div>
              )}

              {busy && (
                <p className="text-[11px] text-gray-500 dark:text-gray-400 text-center">
                  This can take up to ~45 seconds for large images — please keep this tab open.
                </p>
              )}
            </div>
          )}
        </div>
        <Footer onNavigate={(path) => navigate(path)} />
      </main>
    </div>
  );
}
