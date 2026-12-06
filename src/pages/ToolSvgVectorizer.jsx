// Magic Layer Pro — JPG to Editable SVG.
//
// Two modes, one queue:
//   FREE — offline, in-browser. Tesseract.js reads the text, OpenCV.js
//          (Telea inpaint) removes it from the background, the SVG keeps
//          the cleaned background as an embedded image and the text as
//          live <text> elements. No API key; 1 credit per successful file.
//   AI REBUILD — Gemini vision rebuilds the design section by section
//          into structured SVG (named layers, gradients, live text,
//          photo regions cropped from the source image). 1 credit per
//          successful file.
//
// Honest limits (shown on the page, not hidden): FREE mode vectorizes
// TEXT only — icons, logos and photos stay raster in the background
// layer. OCR is English only. Fonts are close metric matches (Arimo /
// Arial), not the original font. Numbers must be checked in the review
// list. EPS / AI export keeps shapes + live text only — embedded photos
// are omitted and gradients collapse to their first stop.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Upload, Download, FileImage, Trash2, Loader2, CheckCircle2, XCircle,
  ZoomIn, X, PenTool, ScanText, Wand2, ListChecks, AlertTriangle,
  Play, Square, FileText, Layers, Image as ImageIcon, Info, Bold,
} from 'lucide-react';
import JSZip from 'jszip';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import { useSiteSettings } from '../contexts/SettingsContext';
import { getToolUploadLimit } from '../services/userService';
import {
  vectorizeFree,
  rebuildWithAi,
  runFreeSelfTest,
  downloadSvg,
  downloadReviewCsv,
  downloadErrorsCsv,
  exportVectorFormats,
  baseNameNoExt,
  isAcceptedImageFile,
  cancelInpaintWork,
  terminateEngines,
} from '../services/svgVectorizerService';
import { buildFreeSvg, reviewFlags, SVG_VECTORIZER_CFG } from '../services/svgVectorizerFree';
import { assembleRebuildSvg, applyTextCorrections } from '../services/svgVectorizerAi';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const SETTINGS_KEY = 'csvtree-magic-layer-pro-settings';
const TOOL_KEY = 'svgVectorizer';

const DEFAULT_SETTINGS = {
  mode: 'free',
  bgFormat: 'jpg',
  saveBg: true,
  epsExport: true,
};

function loadSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
    return {
      mode: parsed.mode === 'ai' ? 'ai' : 'free',
      bgFormat: parsed.bgFormat === 'png' ? 'png' : 'jpg',
      saveBg: parsed.saveBg !== false,
      epsExport: parsed.epsExport !== false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function fmtSize(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
}

function fmtPct(score) {
  return `${Math.round(score * 100)}%`;
}

export default function ToolSvgVectorizer() {
  const toast = useToast();
  const gate = useToolGate(TOOL_KEY);
  const { settings } = useSiteSettings();
  const maxFiles = getToolUploadLimit(settings, TOOL_KEY);
  const fileInputRef = useRef(null);
  const stopRef = useRef(false);
  const [toolSettings, setToolSettings] = useState(loadSettings);
  const [files, setFiles] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [preview, setPreview] = useState(null);
  const [selfTest, setSelfTest] = useState(null);
  const [selfTesting, setSelfTesting] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(toolSettings));
    } catch {}
  }, [toolSettings]);

  useEffect(() => {
    return () => {
      terminateEngines();
      files.forEach((f) => {
        if (f.svgUrl) URL.revokeObjectURL(f.svgUrl);
        if (f.cleanedUrl) URL.revokeObjectURL(f.cleanedUrl);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateEntry = useCallback((id, patch) => {
    setFiles((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }, []);

  const onPickFiles = useCallback((e) => {
    const arr = Array.from(e.target.files || []);
    const accepted = arr.filter((f) => isAcceptedImageFile(f));
    if (accepted.length < arr.length) {
      toast.info(`Skipped ${arr.length - accepted.length} unsupported file${arr.length - accepted.length !== 1 ? 's' : ''} — only .jpg, .jpeg, .png, .webp and .bmp are accepted.`);
    }
    if (!accepted.length) { toast.error('Upload JPG, PNG, WebP or BMP images'); return; }
    const sized = accepted.filter((f) => {
      if (f.size > MAX_FILE_BYTES) {
        toast.error(`${f.name}: file too large (max 25 MB each).`);
        return false;
      }
      return true;
    });
    if (!sized.length) { e.target.value = ''; return; }
    const room = maxFiles - files.length;
    if (room <= 0) {
      toast.error(`Session limit reached — up to ${maxFiles} files per session.`);
      e.target.value = '';
      return;
    }
    let acceptedFiles = sized;
    if (sized.length > room) {
      acceptedFiles = sized.slice(0, room);
      toast.error(`Only ${room} more file${room !== 1 ? 's' : ''} fit — the ${maxFiles}-file session limit was reached (${sized.length - room} skipped).`);
    }
    setFiles((prev) => [...prev, ...acceptedFiles.map((f) => ({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      file: f, name: f.name, size: f.size, status: 'pending', error: null, progress: null,
      svgText: null, svgUrl: null, cleanedUrl: null, bgDataUrl: null,
      items: null, reviewRows: null, layout: null, photoDataUrls: null,
      warnings: [], photoCount: 0, fontUsed: null, mode: toolSettings.mode,
    }))]);
    e.target.value = '';
  }, [toast, files, maxFiles, toolSettings.mode]);

  const removeFile = useCallback((id) => {
    if (processing) return;
    setFiles((prev) => {
      const f = prev.find((x) => x.id === id);
      if (f?.svgUrl) URL.revokeObjectURL(f.svgUrl);
      if (f?.cleanedUrl) URL.revokeObjectURL(f.cleanedUrl);
      return prev.filter((x) => x.id !== id);
    });
    setSelectedId((cur) => (cur === id ? null : cur));
  }, [processing]);

  const clearAll = useCallback(() => {
    if (processing) return;
    files.forEach((f) => {
      if (f.svgUrl) URL.revokeObjectURL(f.svgUrl);
      if (f.cleanedUrl) URL.revokeObjectURL(f.cleanedUrl);
    });
    setFiles([]);
    setSelectedId(null);
  }, [files, processing]);

  const onStop = useCallback(() => {
    stopRef.current = true;
    cancelInpaintWork();
    toast.info('Stopping after the current step…');
  }, [toast]);

  const processAll = useCallback(async () => {
    if (!gate.allowed) { toast.error('Access denied.'); return; }
    const pending = files.filter((f) => f.status === 'pending' || f.status === 'error');
    if (!pending.length) { toast.info('Nothing to process'); return; }
    setProcessing(true);
    stopRef.current = false;
    const mode = toolSettings.mode;
    let done = 0;
    for (const entry of pending) {
      if (stopRef.current) break;
      updateEntry(entry.id, { status: 'processing', progress: 'Checking credits…', error: null, mode });
      const onProgress = (stage, d, t, label) => updateEntry(entry.id, { progress: label || stage });
      try {
        // One preflight per file: the gate's cost is charged only after a
        // successful run, once per file (never on failure, never twice).
        // NOTE (offset-fix round 2026-12-06): the preflight MUST stay
        // inside this try — it used to sit above it, so a throw here
        // bypassed the catch below and left the entry stuck at
        // "processing" with no error and no completion (a silent
        // failure that swallows the error — the shape of live check
        // #4 attempts 1-2, which showed no stage, no progress and no
        // error at all).
        const pre = gate.preflight();
        if (!pre.allowed) {
          updateEntry(entry.id, { status: 'error', error: pre.reason === 'out-of-credits' ? 'Out of credits.' : 'Access denied.', progress: null });
          continue;
        }
        let result;
        if (mode === 'ai') {
          result = await rebuildWithAi(entry.file, {}, onProgress, () => stopRef.current);
        } else {
          result = await vectorizeFree(entry.file, {
            fontFamily: SVG_VECTORIZER_CFG.fontFamily,
            bgFormat: toolSettings.bgFormat,
            isStopped: () => stopRef.current,
          }, onProgress);
        }
        if (stopRef.current) throw new Error('Stopped by you.');
        const svgBlob = new Blob([result.svg], { type: 'image/svg+xml;charset=utf-8' });
        const svgUrl = URL.createObjectURL(svgBlob);
        let cleanedUrl = null;
        if (mode === 'free' && toolSettings.saveBg && result.cleanedDataUrl) {
          const resp = await fetch(result.cleanedDataUrl);
          cleanedUrl = URL.createObjectURL(await resp.blob());
        }
        updateEntry(entry.id, {
          status: 'done', progress: null, error: null,
          width: result.width, height: result.height,
          svgText: result.svg, svgUrl, cleanedUrl,
          bgDataUrl: result.bgDataUrl || null,
          items: result.items || null,
          reviewRows: result.reviewRows || null,
          layout: result.layout || null,
          photoDataUrls: result.photoDataUrls || null,
          warnings: result.warnings || [],
          photoCount: result.photoCount || 0,
          fontUsed: result.fontUsed || null,
          mode,
        });
        try {
          await gate.charge({ mode });
        } catch (chargeErr) {
          // The file is done; a charge failure must not lose the result.
          toast.warn(`Result ready, but the credit charge failed: ${chargeErr.message}`);
        }
        done++;
      } catch (e) {
        const msg = e && e.message ? e.message : 'Processing failed.';
        updateEntry(entry.id, { status: 'error', error: msg, progress: null });
      }
    }
    setProcessing(false);
    stopRef.current = false;
    toast.success(`Processed ${done}/${pending.length} file${pending.length !== 1 ? 's' : ''}`);
  }, [files, gate, toast, toolSettings, updateEntry]);

  const downloadOneSvg = useCallback((entry) => {
    if (!entry.svgText) return;
    downloadSvg(`${baseNameNoExt(entry.name)}.svg`, entry.svgText);
  }, []);

  const downloadOneVector = useCallback((entry, format) => {
    if (!entry.svgText) return;
    try {
      const out = exportVectorFormats(entry.svgText, entry.width || 0, entry.height || 0);
      const text = format === 'ai' ? out.ai : out.eps;
      const blob = new Blob([text], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseNameNoExt(entry.name)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (entry.photoCount > 0) {
        toast.warn('EPS / AI export keeps shapes + live text only — embedded photos are omitted.');
      }
    } catch (e) {
      toast.error(`Could not build the ${format.toUpperCase()} file: ${e.message}`);
    }
  }, [toast]);

  const downloadAll = useCallback(async () => {
    const doneFiles = files.filter((f) => f.status === 'done' && f.svgText);
    if (!doneFiles.length) { toast.info('Nothing to download'); return; }
    const zip = new JSZip();
    for (const f of doneFiles) {
      const base = baseNameNoExt(f.name);
      zip.file(`${base}.svg`, f.svgText);
      if (toolSettings.epsExport) {
        try {
          const out = exportVectorFormats(f.svgText, f.width || 0, f.height || 0);
          zip.file(`${base}.eps`, out.eps);
          zip.file(`${base}.ai`, out.ai);
        } catch {}
      }
      if (f.cleanedUrl) {
        const resp = await fetch(f.cleanedUrl);
        zip.file(`${base}-cleaned-bg.png`, await resp.blob());
      }
    }
    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `magic-layer-pro-${Date.now()}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast.success(`ZIP downloaded (${doneFiles.length} file${doneFiles.length !== 1 ? 's' : ''})`);
  }, [files, toast, toolSettings.epsExport]);

  const downloadSessionCsvs = useCallback(() => {
    const rows = files
      .filter((f) => f.status === 'done' && f.reviewRows)
      .flatMap((f) => f.reviewRows);
    if (rows.length) downloadReviewCsv(`magic-layer-pro-review-${Date.now()}.csv`, rows);
    const errors = files
      .filter((f) => f.status === 'error')
      .map((f) => ({ image: f.name, error: f.error || 'Failed' }));
    if (errors.length) downloadErrorsCsv(`magic-layer-pro-errors-${Date.now()}.csv`, errors);
    if (!rows.length && !errors.length) toast.info('No review rows or errors yet.');
  }, [files, toast]);

  const runSelfTest = useCallback(async () => {
    if (selfTesting) return;
    setSelfTesting(true);
    setSelfTest(null);
    try {
      const result = await runFreeSelfTest((stage, d, t, label) => {
        setSelfTest((cur) => ({ ...(cur || {}), progress: label || stage }));
      });
      setSelfTest({ ...result, progress: null });
      if (result.ok) toast.success(`Self-test passed — ${result.found}/${result.total} phrases found.`);
      else toast.error(`Self-test failed — only ${result.found}/${result.total} phrases found.`);
    } catch (e) {
      setSelfTest({ ok: false, error: e.message, progress: null });
      toast.error(`Self-test failed: ${e.message}`);
    } finally {
      setSelfTesting(false);
    }
  }, [selfTesting, toast]);

  // --- Review list: edit text / bold, rebuild the SVG in place ---
  const selected = files.find((f) => f.id === selectedId) || null;

  const editFreeText = useCallback((itemIndex, field, value) => {
    if (!selected || !selected.items) return;
    const items = selected.items.map((it, i) => (i === itemIndex ? { ...it, [field]: value } : it));
    const svg = buildFreeSvg(selected.width, selected.height, selected.bgDataUrl, items, SVG_VECTORIZER_CFG.fontFamily);
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    if (selected.svgUrl) URL.revokeObjectURL(selected.svgUrl);
    const svgUrl = URL.createObjectURL(svgBlob);
    const reviewRows = items.map((it) => ({
      image: selected.name,
      textId: `t${String(it.n).padStart(3, '0')}`,
      text: it.text,
      score: it.score,
      flags: reviewFlags(it.text, it.score),
    }));
    updateEntry(selected.id, { items, svgText: svg, svgUrl, reviewRows });
  }, [selected, updateEntry]);

  const editAiText = useCallback((reviewIndex, value) => {
    if (!selected || !selected.layout) return;
    const reviewItems = selected.reviewItems || [];
    const target = reviewItems[reviewIndex];
    if (!target) return;
    const corrections = [{ sectionId: target.sectionId, index: target.index, text: value }];
    const layout = applyTextCorrections(selected.layout, corrections);
    const svg = assembleRebuildSvg(layout, selected.photoDataUrls);
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    if (selected.svgUrl) URL.revokeObjectURL(selected.svgUrl);
    const svgUrl = URL.createObjectURL(svgBlob);
    const nextReview = reviewItems.map((ri, i) => (i === reviewIndex ? { ...ri, text: value, hasDigit: /\d/.test(value) } : ri));
    updateEntry(selected.id, { layout, svgText: svg, svgUrl, reviewItems: nextReview });
  }, [selected, updateEntry]);

  const doneCount = files.filter((f) => f.status === 'done').length;
  const pendingCount = files.filter((f) => f.status === 'pending' || f.status === 'error').length;
  const totalSize = files.reduce((s, f) => s + f.size, 0);
  const isAiMode = toolSettings.mode === 'ai';

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo(TOOL_KEY) || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1200px] mx-auto px-4 py-6">
          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 flex items-center justify-center shadow-lg shrink-0">
              <PenTool size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold">Magic Layer Pro</h1>
                <CreditCostBadge cost={gate.cost} />
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Turn JPGs into editable vector SVGs — OCR text stays real text, export SVG, EPS or AI.
                FREE mode runs fully offline in your browser; AI REBUILD rebuilds the whole design as named layers.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="Magic Layer Pro" onSignIn={() => { window.location.href = '/login'; }} />

          {/* Mode toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <button
              type="button"
              disabled={processing}
              onClick={() => setToolSettings((s) => ({ ...s, mode: 'free' }))}
              className={`text-left rounded-2xl border p-4 transition-colors ${!isAiMode ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'} disabled:opacity-60`}
            >
              <span className="flex items-center gap-2 text-sm font-bold"><ScanText size={16} className="text-emerald-600" /> FREE — offline OCR</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                Text becomes editable live text; the background is cleaned in-browser. No API key needed. English text only.
              </span>
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => setToolSettings((s) => ({ ...s, mode: 'ai' }))}
              className={`text-left rounded-2xl border p-4 transition-colors ${isAiMode ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'} disabled:opacity-60`}
            >
              <span className="flex items-center gap-2 text-sm font-bold"><Wand2 size={16} className="text-emerald-600" /> AI REBUILD — full design</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                Gemini rebuilds the design section by section: named layers, gradients, live text, photos embedded. Needs your API keys.
              </span>
            </button>
          </div>

          {/* Settings */}
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 mb-4">
            <div className="flex items-center gap-2 mb-4">
              <PenTool size={16} className="text-gray-400" />
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">Settings</h2>
              <span className="text-[11px] text-gray-400 ml-auto">{gate.cost ? `${gate.cost} credit per successful file — both modes` : ''}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
              <label className="flex items-center gap-2 text-gray-600 dark:text-gray-300">
                Background image
                <select
                  value={toolSettings.bgFormat}
                  disabled={processing}
                  onChange={(e) => setToolSettings((s) => ({ ...s, bgFormat: e.target.value }))}
                  className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1.5 text-xs"
                >
                  <option value="jpg">JPG (smaller)</option>
                  <option value="png">PNG (lossless)</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-gray-600 dark:text-gray-300 cursor-pointer">
                <input type="checkbox" checked={toolSettings.saveBg} disabled={processing} onChange={(e) => setToolSettings((s) => ({ ...s, saveBg: e.target.checked }))} className="accent-emerald-600" />
                Also save the cleaned background as PNG
              </label>
              <label className="flex items-center gap-2 text-gray-600 dark:text-gray-300 cursor-pointer">
                <input type="checkbox" checked={toolSettings.epsExport} disabled={processing} onChange={(e) => setToolSettings((s) => ({ ...s, epsExport: e.target.checked }))} className="accent-emerald-600" />
                Include EPS + AI in the ZIP bundle
              </label>
              <button
                type="button"
                onClick={runSelfTest}
                disabled={selfTesting || processing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-xs font-semibold hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 transition-colors disabled:opacity-50"
              >
                {selfTesting ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                Run self-test
              </button>
            </div>
            {selfTest && (
              <div className={`mt-4 rounded-xl border p-3 text-xs leading-relaxed ${selfTest.ok ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-100' : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800/60 text-red-900 dark:text-red-100'}`}>
                {selfTest.progress && !selfTest.ok && selfTest.found == null ? (
                  <span className="flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> {selfTest.progress}</span>
                ) : selfTest.error ? (
                  <span>Self-test failed: {selfTest.error}</span>
                ) : (
                  <span>
                    Self-test {selfTest.ok ? 'passed' : 'failed'} — found {selfTest.found}/{selfTest.total} phrases
                    ({selfTest.textCount} live &lt;text&gt; elements, background {selfTest.hasBg ? 'embedded' : 'missing'}).
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Upload */}
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 mb-4">
            <div className="flex items-center gap-2 mb-4">
              <Upload size={16} className="text-gray-400" />
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">Upload Files</h2>
            </div>
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('border-emerald-400', 'bg-emerald-50', 'dark:bg-emerald-950/20'); }}
              onDragLeave={(e) => { e.currentTarget.classList.remove('border-emerald-400', 'bg-emerald-50', 'dark:bg-emerald-950/20'); }}
              onDrop={(e) => { e.preventDefault(); e.currentTarget.classList.remove('border-emerald-400', 'bg-emerald-50', 'dark:bg-emerald-950/20'); onPickFiles({ target: { files: e.dataTransfer.files } }); }}
              className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl p-10 text-center cursor-pointer hover:border-emerald-400 transition-colors"
            >
              <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center mx-auto mb-4">
                <FileImage size={24} className="text-gray-400" />
              </div>
              <div className="flex items-center justify-center gap-2 mb-3">
                {['JPG', 'PNG', 'WEBP', 'BMP'].map((ext) => (
                  <span key={ext} className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">{ext}</span>
                ))}
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Drag &amp; drop files, or <span className="text-emerald-600 dark:text-emerald-400 underline">browse</span>
              </p>
              <p className="text-[11px] text-gray-400 mt-1.5">
                Up to {maxFiles} files per session · 25 MB max each · {isAiMode ? 'AI REBUILD mode' : 'FREE offline mode'} · 1 credit per successful file
              </p>
            </div>
            <input ref={fileInputRef} type="file" multiple accept=".jpg,.jpeg,.png,.webp,.bmp" className="hidden" onChange={onPickFiles} />
          </div>

          {/* Status bar */}
          {files.length > 0 && (
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 px-5 py-3 mb-5 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  {files.length} file{files.length !== 1 ? 's' : ''} · {fmtSize(totalSize)}
                </span>
                {doneCount > 0 && (
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 size={12} /> {doneCount} processed
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={clearAll} disabled={processing} className="text-gray-400 hover:text-red-500 text-xs font-medium transition-colors px-2 py-1 disabled:opacity-40 disabled:cursor-not-allowed">
                  Clear
                </button>
                {processing ? (
                  <button onClick={onStop} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors">
                    <Square size={12} /> Stop
                  </button>
                ) : (
                  <button
                    onClick={processAll}
                    disabled={!pendingCount || !gate.allowed}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <Play size={12} />
                    {isAiMode ? 'Rebuild' : 'Vectorize'} ({pendingCount})
                  </button>
                )}
                {doneCount > 0 && (
                  <>
                    <button
                      onClick={downloadAll}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-xs font-semibold hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 transition-colors"
                    >
                      <Download size={12} /> Download All (ZIP)
                    </button>
                    <button
                      onClick={downloadSessionCsvs}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-xs font-semibold hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 transition-colors"
                    >
                      <FileText size={12} /> Review CSVs
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Card grid */}
          {files.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {files.map((entry) => (
                <div key={entry.id} className="group bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden hover:border-gray-300 dark:hover:border-gray-700 transition-colors">
                  <div className="relative bg-gray-100 dark:bg-gray-800/50 overflow-hidden">
                    {entry.cleanedUrl ? (
                      <img src={entry.cleanedUrl} alt={entry.name} className="w-full block" />
                    ) : (
                      <div className="aspect-[4/5] flex items-center justify-center">
                        <FileImage size={28} className="text-gray-300 dark:text-gray-600" />
                      </div>
                    )}
                    {entry.svgUrl && (
                      <button
                        onClick={() => setPreview(entry)}
                        aria-label="Preview SVG"
                        className="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/30 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                        title="Preview SVG"
                      >
                        <span className="w-10 h-10 rounded-full bg-white/90 dark:bg-gray-900/90 flex items-center justify-center shadow-lg">
                          <ZoomIn size={18} className="text-gray-700 dark:text-gray-200" />
                        </span>
                      </button>
                    )}
                    {entry.status === 'done' && (
                      <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg">
                        <CheckCircle2 size={14} className="text-white" />
                      </div>
                    )}
                    {entry.status === 'processing' && (
                      <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-500 flex items-center justify-center shadow-lg">
                        <Loader2 size={14} className="text-white animate-spin" />
                      </div>
                    )}
                    {entry.status === 'error' && (
                      <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-red-500 flex items-center justify-center shadow-lg">
                        <XCircle size={14} className="text-white" />
                      </div>
                    )}
                    <button
                      onClick={() => removeFile(entry.id)}
                      disabled={processing}
                      aria-label="Remove file"
                      className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/50 dark:bg-black/60 flex items-center justify-center text-white hover:text-red-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Remove"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] font-medium text-gray-700 dark:text-gray-300 truncate mb-0.5">{entry.name}</p>
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[10px] text-gray-400">{fmtSize(entry.size)}</span>
                      {entry.status === 'done' && <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Done{entry.mode === 'ai' ? ' · AI' : ' · FREE'}</span>}
                      {entry.status === 'processing' && <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium truncate max-w-[110px]">{entry.progress || 'Processing…'}</span>}
                      {entry.status === 'error' && <span className="text-[10px] text-red-500 dark:text-red-400 font-medium truncate max-w-[110px]" title={entry.error}>{entry.error}</span>}
                    </div>
                    {entry.status === 'done' ? (
                      <div className="space-y-1.5">
                        <button
                          onClick={() => downloadOneSvg(entry)}
                          className="w-full py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-[11px] font-semibold text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Download size={11} /> Download SVG
                        </button>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => downloadOneVector(entry, 'eps')}
                            className="flex-1 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 text-[11px] font-semibold text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 transition-colors"
                          >
                            EPS
                          </button>
                          <button
                            onClick={() => downloadOneVector(entry, 'ai')}
                            className="flex-1 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 text-[11px] font-semibold text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 transition-colors"
                          >
                            AI
                          </button>
                          <button
                            onClick={() => setSelectedId(selectedId === entry.id ? null : entry.id)}
                            className="flex-1 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 text-[11px] font-semibold text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 transition-colors flex items-center justify-center gap-1"
                          >
                            <ListChecks size={11} /> Review
                          </button>
                        </div>
                      </div>
                    ) : entry.status === 'processing' ? (
                      <div className="w-full py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800/50 text-[11px] font-semibold text-gray-400 dark:text-gray-500 text-center">Processing…</div>
                    ) : entry.status === 'error' ? (
                      <button
                        onClick={processAll}
                        disabled={processing}
                        className="w-full py-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 text-[11px] font-semibold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Retry
                      </button>
                    ) : (
                      <div className="w-full py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800/30 text-[11px] font-semibold text-gray-400 dark:text-gray-600 text-center">Pending</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Review panel */}
          {selected && selected.status === 'done' && (
            <div className="mt-5 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5">
              <div className="flex items-center gap-2 mb-1">
                <ListChecks size={16} className="text-gray-400" />
                <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">Review text — {selected.name}</h2>
                <button onClick={() => setSelectedId(null)} className="ml-auto text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" aria-label="Close review">
                  <X size={16} />
                </button>
              </div>
              <p className="text-[11px] text-gray-400 mb-4 leading-relaxed">
                {selected.mode === 'ai'
                  ? 'The AI may misread text — correct it here before downloading. The SVG rebuilds instantly when you edit.'
                  : 'OCR may misread text — correct it here before downloading. Check every number. The SVG rebuilds instantly when you edit.'}
              </p>
              {selected.warnings && selected.warnings.length > 0 && (
                <div className="mb-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-900/20 p-3 text-[11px] text-amber-900 dark:text-amber-100 leading-relaxed">
                  {selected.warnings.map((w, i) => <p key={i}>• {w}</p>)}
                </div>
              )}
              {selected.mode === 'free' && selected.items && (
                <div className="space-y-2">
                  {selected.items.map((item, i) => (
                    <div key={item.n} className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono text-gray-400 w-12 shrink-0">t{String(item.n).padStart(3, '0')}</span>
                      <input
                        value={item.text}
                        onChange={(e) => editFreeText(i, 'text', e.target.value)}
                        className="flex-1 min-w-[160px] rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-xs"
                      />
                      <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${item.score < 0.88 ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'}`}>
                        {fmtPct(item.score)}
                      </span>
                      {(item.score < 0.88 || /\d/.test(item.text)) && (
                        <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300">
                          {item.score < 0.88 ? 'LOW_CONFIDENCE' : ''}{item.score < 0.88 && /\d/.test(item.text) ? ' · ' : ''}{/\d/.test(item.text) ? 'CHECK_NUMBERS' : ''}
                        </span>
                      )}
                      <button
                        onClick={() => editFreeText(i, 'bold', !item.bold)}
                        title="Toggle bold"
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${item.bold ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 border-gray-900 dark:border-white' : 'border-gray-300 dark:border-gray-700 text-gray-500'}`}
                      >
                        <Bold size={13} />
                      </button>
                    </div>
                  ))}
                  {selected.fontUsed && (
                    <p className="text-[11px] text-gray-400 pt-1">Font measured with {selected.fontUsed}; the SVG uses Arial (same metrics).</p>
                  )}
                </div>
              )}
              {selected.mode === 'ai' && selected.reviewItems && (
                <div className="space-y-2">
                  {selected.reviewItems.map((ri, i) => (
                    <div key={`${ri.sectionId}:${ri.index}`} className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono text-gray-400 w-28 shrink-0 truncate" title={ri.sectionName}>{ri.sectionName}</span>
                      <input
                        value={ri.text}
                        onChange={(e) => editAiText(i, e.target.value)}
                        className="flex-1 min-w-[160px] rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-xs"
                      />
                      {ri.hasDigit && (
                        <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300">CHECK_NUMBERS</span>
                      )}
                    </div>
                  ))}
                  {selected.photoCount > 0 && (
                    <p className="text-[11px] text-gray-400 pt-1 flex items-center gap-1.5">
                      <ImageIcon size={12} /> {selected.photoCount} photo region{selected.photoCount !== 1 ? 's' : ''} embedded from the source image.
                    </p>
                  )}
                </div>
              )}
              {selected.mode === 'ai' && selected.layout && (
                <p className="text-[11px] text-gray-400 pt-3 flex items-center gap-1.5">
                  <Layers size={12} /> {selected.layout.sections.length} named layer{selected.layout.sections.length !== 1 ? 's' : ''} · {selected.layout.gradients.length} gradient{selected.layout.gradients.length !== 1 ? 's' : ''}
                </p>
              )}
            </div>
          )}

          {/* Honest limits */}
          <div className="mt-5 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5">
            <div className="flex items-center gap-2 mb-3">
              <Info size={16} className="text-gray-400" />
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">What this tool can — and cannot — do</h2>
            </div>
            <ul className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed space-y-1.5 list-none">
              <li className="flex gap-2"><AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" /> FREE mode vectorizes TEXT only. Icons, logos and photos are NOT vectorized — they stay raster inside the background layer.</li>
              <li className="flex gap-2"><AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" /> OCR is English only — no Bengali text detection.</li>
              <li className="flex gap-2"><AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" /> Fonts, glow and shadows are close matches, not identical to the original.</li>
              <li className="flex gap-2"><AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" /> Always check numbers in the review list before downloading — OCR and AI both misread digits.</li>
              <li className="flex gap-2"><AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" /> EPS / AI export keeps shapes + live text only. Embedded photos are omitted and gradients collapse to their first stop colour.</li>
              <li className="flex gap-2"><AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" /> FREE mode runs fully offline in your browser after the engines load — your image never leaves your device. AI REBUILD sends the image to your own AI provider keys.</li>
            </ul>
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>
      <Footer />

      {/* Preview modal */}
      {preview && preview.svgUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setPreview(null)}>
          <div className="relative max-w-4xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setPreview(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white dark:bg-gray-800 flex items-center justify-center shadow-lg text-gray-600 dark:text-gray-300 hover:text-red-500 transition-colors z-10"
            >
              <X size={16} />
            </button>
            <img src={preview.svgUrl} alt={preview.name} className="max-w-full max-h-[85vh] rounded-xl shadow-2xl object-contain bg-white" />
            <div className="text-center mt-3 text-xs text-gray-300">{preview.name} — editable SVG preview</div>
          </div>
        </div>
      )}
    </div>
  );
}
