// "AI Label Remover" — strips C2PA / XMP / EXIF / PNG metadata so AI-generated
// images no longer carry the provenance label (Instagram/FB "AI info", Adobe
// Content Credentials, etc.).
//
// Fully in-browser and lossless: the file is parsed segment-by-segment and
// metadata chunks are dropped without re-encoding, so pixels stay byte-identical.
// Supports JPG, PNG and WebP. Nothing is uploaded.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Upload, Download, Loader2, ShieldCheck, CheckCircle2,
  Trash2, Sparkles, ScanSearch, BadgeCheck, Lock,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToolGate } from '../hooks/useToolGate';
import { useToast } from '../contexts/ToastContext';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import { processImage, foundToLabels } from '../services/metadataStrip';

const MAX_FILE_BYTES = 15 * 1024 * 1024;

// Only JPG/PNG/WebP are supported (matches the picker's accept list).
// The MIME type is authoritative when present; fall back to the file
// extension when the browser reports no type.
const SUPPORTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const SUPPORTED_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];

function isSupportedImage(rawFile) {
  if (rawFile.type) return SUPPORTED_TYPES.includes(rawFile.type);
  const name = (rawFile.name || '').toLowerCase();
  return SUPPORTED_EXTS.some((ext) => name.endsWith(ext));
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ToolAiLabelRemover() {
  const gate = useToolGate('aiLabelRemover');
  const toast = useToast();
  const fileInputRef = useRef(null);
  // Refs mirror the object URLs in state so addFile/reset (and the
  // unmount cleanup) can revoke the previous URL without a stale closure.
  const previewUrlRef = useRef('');
  const resultUrlRef = useRef(null);
    const [processing, setProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [found, setFound] = useState([]);
  const [result, setResult] = useState(null); // { blob, url, format, ext, before, after, found }

  const accept = 'image/jpeg,image/png,image/webp';

  // Revoke any live object URLs when the page unmounts.
  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
  }, []);

  const addFile = useCallback((rawFile) => {
    if (!rawFile) return;
    if (!isSupportedImage(rawFile)) {
      toast.error('Only JPG, PNG or WebP images are supported.');
      return;
    }
    if (rawFile.size > MAX_FILE_BYTES) {
      toast.error(`File too large (max ${formatBytes(MAX_FILE_BYTES)}).`);
      return;
    }
    // Revoke the previous preview + result URLs before replacing them,
    // otherwise every file change leaks two object URLs.
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    resultUrlRef.current = null;
    const url = URL.createObjectURL(rawFile);
    previewUrlRef.current = url;
    setResult(null);
    setFound([]);
    setFile(rawFile);
    setPreviewUrl(url);
  }, [toast]);

  function onFileChange(e) {
    const f = e.target.files?.[0];
    if (f) addFile(f);
    e.target.value = '';
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) addFile(f);
  }

  async function runStrip() {
    if (!file || processing) return;
    const pre = gate.preflight();
    if (!pre.allowed) {
      if (pre.reason === 'sign-in-required') window.location.href = '/login';
      else toast.error("You can't run this tool right now. See the banner above for details.");
      return;
    }
    setProcessing(true);
    try {
      const out = await processImage(file);
      setFound(out.found);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      const url = URL.createObjectURL(out.blob);
      resultUrlRef.current = url;
      setResult({ ...out, url });
    } catch (err) {
      toast.error(err?.message || 'Could not strip metadata.');
    } finally {
      setProcessing(false);
    }
  }

  function download() {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.url;
    const base = (file?.name || 'image').replace(/\.[^.]+$/, '');
    a.download = `${base}-clean.${result.ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function reset() {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    previewUrlRef.current = '';
    resultUrlRef.current = null;
    setFile(null);
    setPreviewUrl('');
    setFound([]);
    setResult(null);
  }

  // ICC and Orientation are reported but kept (colour + rotation).
  const KEPT = ['icc', 'orientation'];
  const labels = foundToLabels(found.filter((k) => !KEPT.includes(k)));
  const keptLabels = foundToLabels([...new Set(found.filter((k) => KEPT.includes(k)))]);
  const hadMetadata = labels.length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('aiLabelRemover') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <header className="flex items-start gap-4 mb-6 animate-slide-up">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <BadgeCheck size={22} />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold">AI Label Remover</h1>
                <CreditCostBadge cost={gate.cost} />
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Strip C2PA, XMP, EXIF and PNG metadata so AI-generated images no longer carry the "AI info" label. 100% in-browser and lossless — your files never leave this device.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="AI Label Remover" onSignIn={() => window.location.href = '/login'} />

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-4">
            {/* Left: drop zone + preview */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-5 sm:p-6">
              {!file ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  className={`w-full min-h-[300px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center px-4 transition-colors ${
                    dragOver
                      ? 'border-teal-500 bg-teal-50 dark:bg-teal-900/20'
                      : 'border-gray-200 dark:border-gray-700 hover:border-teal-400 dark:hover:border-teal-500 hover:bg-gray-50 dark:hover:bg-gray-800/40'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center mb-3 shadow-md">
                    <Upload size={20} />
                  </div>
                  <p className="text-sm font-bold mb-1">Drop an image here or click to browse</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-md">
                    JPG, PNG, or WebP · up to {formatBytes(MAX_FILE_BYTES)} · processed entirely in your browser
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={accept}
                    onChange={onFileChange}
                    className="hidden"
                  />
                </button>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold truncate">{file.name}</p>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={processing}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 transition-colors"
                      >
                        <Upload size={11} /> Change
                      </button>
                      <button
                        onClick={reset}
                        disabled={processing}
                        className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-40 transition-colors"
                      >
                        <Trash2 size={11} /> Clear
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept={accept}
                        onChange={onFileChange}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-100 dark:border-gray-800 mb-3 flex items-center justify-center max-h-[340px]">
                    {previewUrl && (
                      <img
                        src={previewUrl}
                        alt={file.name}
                        className="max-h-[340px] w-auto object-contain"
                      />
                    )}
                  </div>

                  <p className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                    <ScanSearch size={12} className="text-teal-500 shrink-0" />
                    {processing ? 'Scanning metadata…' : 'Source: ' + formatBytes(file.size) + (found.length ? ` · ${formatBytes(result?.before || 0)} before` : '')}
                  </p>

                  {result && (
                    <div className="mt-3 rounded-xl border border-teal-200 dark:border-teal-800/60 bg-teal-50 dark:bg-teal-900/20 p-3">
                      <div className="flex items-center gap-2 mb-1.5">
                        <CheckCircle2 size={15} className="text-teal-600 dark:text-teal-400 shrink-0" />
                        <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                          Cleaned · {formatBytes(result.before)} → {formatBytes(result.after)}
                        </p>
                      </div>
                      <p className="text-[11px] text-teal-700 dark:text-teal-300/80 leading-relaxed">
                        {hadMetadata
                          ? `Removed ${labels.length} metadata entr${labels.length === 1 ? 'y' : 'ies'}: ${labels.join(', ')}.`
                          : 'No known metadata found — the file was already clean (kept as-is).'}
                        {keptLabels.length > 0 && ` Kept: ${keptLabels.join(', ')}.`}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: actions + notes */}
            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-5 sm:p-6 h-fit lg:sticky lg:top-[72px]">
              <button
                onClick={runStrip}
                disabled={!file || processing}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                {processing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {processing ? 'Removing…' : 'Remove AI Label'}
              </button>

              {result && (
                <button
                  onClick={download}
                  className="w-full mt-2 px-4 py-2.5 rounded-xl border border-teal-200 dark:border-teal-800/60 text-teal-600 dark:text-teal-400 text-xs font-bold uppercase tracking-wider hover:bg-teal-50 dark:hover:bg-teal-900/20 transition-colors flex items-center justify-center gap-2"
                >
                  <Download size={14} /> Download Cleaned Image
                </button>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2 text-[10px] text-gray-500 dark:text-gray-400 leading-relaxed">
                <p className="flex items-center gap-1.5">
                  <BadgeCheck size={11} className="shrink-0 text-emerald-500" />
                  <span><strong className="text-gray-700 dark:text-gray-300">Strips C2PA</strong> — Content Credentials / "AI info" provenance.</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <BadgeCheck size={11} className="shrink-0 text-emerald-500" />
                  <span><strong className="text-gray-700 dark:text-gray-300">Strips XMP</strong> — tool & editing metadata.</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <BadgeCheck size={11} className="shrink-0 text-emerald-500" />
                  <span><strong className="text-gray-700 dark:text-gray-300">Strips EXIF</strong> — camera, GPS & settings.</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <ShieldCheck size={11} className="shrink-0 text-emerald-500" />
                  <span><strong className="text-gray-700 dark:text-gray-300">Lossless</strong> — pixels are never re-encoded.</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Lock size={11} className="shrink-0 text-emerald-500" />
                  <span><strong className="text-gray-700 dark:text-gray-300">100% offline</strong> — files never leave your device.</span>
                </p>
              </div>
            </aside>
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>

          </div>
  );
}