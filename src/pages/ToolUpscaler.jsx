// Image Upscaler — original PixelBoost free design (2026-11-24).
//
// Upload one or many images -> choose a mode + scale -> upscale ->
// download (single files, or all results as one ZIP).
//
// Two engines, exactly like the original:
//   fast — runs ENTIRELY in the browser (canvas, the original's local
//     engine). Instant, no server call.
//   ai-fast / ai-plus / anime — Real-ESRGAN on the user's own FREE
//     HuggingFace Space via /api/upscale (async start -> poll, 20–90 s
//     per image). AI jobs run strictly one at a time, in order.
//
// FREE — no credits, no API key, no charge anywhere on this page.
// (DEFAULT_TOOLS.upscaler cost is 0; the page never charges.)
// Sign-in is still required (requireLogin), like the other tools.

import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import ImagePreviewCard from '../components/ImagePreviewCard';
import {
  ZoomIn,
  Upload,
  RefreshCw,
  Loader2,
  Sparkles,
  Archive,
  Square,
} from 'lucide-react';
import {
  UPSCALE_ENGINES,
  UPSCALE_DEFAULT_ENGINE,
  UPSCALE_ENGINE_STORAGE_KEY,
  UPSCALE_SCALES,
  UPSCALE_DEFAULT_SCALE,
  UPSCALE_DEFAULT_MODE,
  UPSCALE_FORMATS,
  UPSCALE_DEFAULT_FORMAT,
  UPSCALE_DEFAULT_QUALITY,
  UPSCALE_MAX_BATCH,
  UPSCALE_MAX_UPLOAD_BYTES,
  modesForEngine,
  isLocalAiMode,
  isServerAiMode,
  validateUpscaleFile,
  validateUpscaleCaps,
  fileToDataUri,
  imageDimensions,
  runLocalUpscale,
  startAiUpscale,
  waitAiUpscale,
  fetchUpscaledImage,
  convertBlobFormat,
  buildUpscaleZip,
  downloadBlob,
  outputFileName,
} from '../services/upscalerService';
import { runLocalAiUpscale, isModelCached } from '../services/localAiUpscale';

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function baseName(name) {
  return String(name || 'image').replace(/\.[^.]+$/, '') || 'image';
}

// Preview-pane caption. A finished item shows the STORED result dims
// — the size the run actually produced at the scale it actually used.
// Projected dims at the CURRENT scale are only for items without a
// result yet: the old caption always projected (`dims.width * scale`),
// so changing the scale after a run rewrote the caption to dims that
// were never produced (live 2026-11-25: an 800×600 result showed
// "400 × 300 px → 2400 × 1800 px at 6×" after the scale moved to 6×).
function resultCaption(item, scale) {
  if (!item?.dims) return '';
  const r = item.result;
  if (r?.outputWidth && r?.outputHeight && r?.scale) {
    return `${item.dims.width} × ${item.dims.height} px → ${r.outputWidth} × ${r.outputHeight} px at ${r.scale}×`;
  }
  return `${item.dims.width} × ${item.dims.height} px → ${item.dims.width * scale} × ${item.dims.height * scale} px at ${scale}×`;
}

// preflight() reasons are codes ('sign-in-required', 'disabled', …) —
// a gate denial must be shown in words, not swallowed silently.
const GATE_REASON_TEXT = {
  'sign-in-required': 'Please sign in to use the Image Upscaler.',
  disabled: 'This tool is disabled by the admin.',
  blocked: 'Your account is blocked — contact support.',
  'premium-required': 'This tool needs a premium plan.',
  'subscription-expired': 'Your subscription has expired.',
  'out-of-credits': 'Not enough credits for this tool.',
  'api-onboarding-required': 'Complete the API onboarding quest to unlock this tool.',
  loading: 'Still loading — please try again in a moment.',
};

function gateDenialText(reason) {
  return GATE_REASON_TEXT[reason] || (reason ? `This tool is locked (${reason}).` : 'You cannot run this tool yet.');
}

export default function ToolUpscaler() {
  const meta = getToolSeo('upscaler') || {};
  const { currentUser } = useAuth();
  const gate = useToolGate('upscaler');
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const cancelledRef = useRef(false);

  const [items, setItems] = useState([]); // { id, file, preview, dims, status, progress, progressPct, result, error }
  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState(UPSCALE_DEFAULT_MODE);
  const [scale, setScale] = useState(UPSCALE_DEFAULT_SCALE);
  const [format, setFormat] = useState(UPSCALE_DEFAULT_FORMAT);
  const [quality, setQuality] = useState(UPSCALE_DEFAULT_QUALITY);
  const [face, setFace] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [busyAll, setBusyAll] = useState(false);
  // Stop was requested but a job is still in flight (the loop is
  // awaiting the current item). Buttons stay disabled until the loop
  // actually exits — busyAll alone cannot carry this, because the old
  // stopAll cleared it the moment Stop was clicked.
  const [stopping, setStopping] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [notice, setNotice] = useState('');

  // Engine toggle — the original's ENGINE_SERVER / ENGINE_LOCAL, stored
  // under the same localStorage key ('pixelboost_engine'), Server default.
  // 'ai-plus' exists in both engines, so the run path branches on engine
  // + mode, never on mode alone (see isLocalAiMode / isServerAiMode).
  const [engine, setEngine] = useState(() => {
    try {
      const v = typeof localStorage !== 'undefined' ? localStorage.getItem(UPSCALE_ENGINE_STORAGE_KEY) : null;
      return v === 'local' ? 'local' : UPSCALE_DEFAULT_ENGINE;
    } catch {
      return UPSCALE_DEFAULT_ENGINE;
    }
  });
  // null = not checked yet; true/false once the model cache is probed.
  const [modelCached, setModelCached] = useState(null);

  useEffect(() => {
    try { localStorage.setItem(UPSCALE_ENGINE_STORAGE_KEY, engine); } catch { /* private mode */ }
  }, [engine]);

  useEffect(() => {
    if (engine !== 'local') return;
    let alive = true;
    isModelCached()
      .then((v) => { if (alive) setModelCached(v); })
      .catch(() => { if (alive) setModelCached(false); });
    return () => { alive = false; };
  }, [engine]);


  const selected = items.find((it) => it.id === selectedId) || items[0] || null;
  const doneItems = items.filter((it) => it.status === 'done' && it.result);
  // Only blob-bearing results can go in the ZIP (a done item whose
  // result fetch failed has a direct link but no blob — the ZIP used
  // to count it anyway and silently drop it).
  const zippableItems = doneItems.filter((it) => it.result?.blob);
  const workingCount = items.filter((it) => it.status === 'working').length;
  const anyWorking = workingCount > 0;

  // 'ai-plus' exists in both engines, so the run path branches on engine
  // + mode, never on mode alone (see isLocalAiMode / isServerAiMode).
  const visibleModes = modesForEngine(engine);
  const localAi = engine === 'local' && isLocalAiMode(mode);
  const serverAi = engine === 'server' && isServerAiMode(mode);
  const aiMode = localAi || serverAi;

  const switchEngine = useCallback((next) => {
    if (next === engine || busyAll || workingCount > 0) return;
    setEngine(next);
    // The original resets the mode when it is not in the new engine's
    // list (e.g. Anime has no on-device model) — its first mode is Fast.
    const nextMode = modesForEngine(next).some((m) => m.id === mode) ? mode : UPSCALE_DEFAULT_MODE;
    if (nextMode !== mode) setMode(nextMode);
    // Face enhance is a server-AI option only: clear it whenever the
    // new engine + mode cannot use it (not only on the local switch).
    if (!(next === 'server' && isServerAiMode(nextMode))) setFace(false);
  }, [engine, mode, busyAll, workingCount]);

  // Mode buttons go through here (not bare setMode) so the face
  // checkbox never stays checked-but-disabled on a non-AI-server mode:
  // switching to Fast / local AI clears it at the same moment.
  const chooseMode = useCallback((next) => {
    setMode(next);
    if (!(engine === 'server' && isServerAiMode(next))) setFace(false);
  }, [engine]);

  const updateItem = useCallback((id, patch) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  // An error must never leave a stale result behind: the old output
  // (and its blob URL) is revoked and cleared, so the card shows the
  // error instead of yesterday's image next to it.
  const failItem = useCallback((id, error) => {
    setItems((prev) => prev.map((it) => {
      if (it.id !== id) return it;
      if (it.result?.blobUrl) URL.revokeObjectURL(it.result.blobUrl);
      return { ...it, status: 'error', error, progress: '', progressPct: null, result: null };
    }));
  }, []);

  const addFiles = useCallback(async (fileList) => {
    const picked = Array.from(fileList || []);
    if (!picked.length) return;
    // One batch is capped at 50 files (UPSCALE_MAX_BATCH) — total work
    // stays unlimited across batches.
    const batch = picked.slice(0, UPSCALE_MAX_BATCH);
    const overBatch = picked.length - batch.length;
    setNotice('');
    let skipped = 0;
    let firstReason = '';
    for (const file of batch) {
      const fileErr = validateUpscaleFile(file, { upload: serverAi });
      if (fileErr) {
        skipped += 1;
        if (!firstReason) firstReason = fileErr;
        continue;
      }
      try {
        const dataUri = await fileToDataUri(file);
        const dims = await imageDimensions(dataUri);
        const item = { id: uid(), file, preview: dataUri, dims, status: 'ready', progress: '', progressPct: null, result: null, error: '' };
        setItems((prev) => [...prev, item]);
        setSelectedId((prev) => prev || item.id);
      } catch {
        skipped += 1;
        if (!firstReason) firstReason = 'Could not read an image — please try another file.';
      }
    }
    // A mixed batch used to show only the LAST invalid file's error.
    // Show one summary instead, and clear the stale notice when a
    // later add succeeds with nothing skipped.
    const parts = [];
    if (overBatch > 0) parts.push(`${UPSCALE_MAX_BATCH} files max per batch — add the rest after this batch finishes`);
    if (skipped > 0) parts.push(`${skipped} file${skipped === 1 ? '' : 's'} skipped: ${firstReason}`);
    setNotice(parts.join('. '));
  }, [serverAi]);

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      setDragOver(false);
      addFiles(e.dataTransfer.files);
    },
    [addFiles],
  );

  const removeItem = useCallback((id) => {
    setItems((prev) => {
      const gone = prev.find((it) => it.id === id);
      if (gone?.result?.blobUrl) URL.revokeObjectURL(gone.result.blobUrl);
      return prev.filter((it) => it.id !== id);
    });
    setSelectedId((prev) => (prev === id ? null : prev));
  }, []);

  const clearAll = useCallback(() => {
    cancelledRef.current = true;
    setItems((prev) => {
      prev.forEach((it) => { if (it.result?.blobUrl) URL.revokeObjectURL(it.result.blobUrl); });
      return [];
    });
    setSelectedId(null);
    setNotice('');
    setBusyAll(false);
    setStopping(false);
  }, []);

  // Upscale one item with the CURRENT settings. Returns true on success.
  // Throws 'cancelled' (a plain Error with code 'cancelled') when the
  // user hits Stop mid-poll; the caller treats that as a quiet stop.
  const upscaleOne = useCallback(async (item) => {
    // Pre-flight check (established pattern — ToolPromptGenerator /
    // ToolBgRemover): the gate returns `preflight()`, NOT `canRun()`
    // (that method never existed on useToolGate — its docstring is stale).
    // A failed gate must bail out BEFORE the cap check, so the cap error
    // below is only ever reached when the user may actually run — and
    // the denial is SHOWN (a notice with the reason in words), never
    // silently swallowed.
    const pre = gate.preflight();
    if (!pre.allowed) {
      setNotice(gateDenialText(pre.reason));
      return false;
    }
    const capErr = validateUpscaleCaps({ width: item.dims?.width, height: item.dims?.height, scale, mode, engine });
    if (capErr) {
      failItem(item.id, capErr);
      return false;
    }
    // The output dims of THIS run, at the scale in force now: stored
    // on the result so the caption can show what was actually
    // produced even after the scale changes (see resultCaption).
    const outW = Math.round((item.dims?.width || 0) * scale);
    const outH = Math.round((item.dims?.height || 0) * scale);
    updateItem(item.id, { status: 'working', error: '', progress: localAi ? 'Starting on-device AI…' : serverAi ? 'Starting AI job…' : 'Upscaling in your browser…', progressPct: null });
    try {
      if (!aiMode) {
        const blob = await runLocalUpscale({ file: item.file, scale, format, quality });
        const fileName = outputFileName(item.file.name, 'fast', scale, format);
        const blobUrl = URL.createObjectURL(blob);
        updateItem(item.id, { status: 'done', progress: '', progressPct: null, result: { blobUrl, outputUrl: '', fileName, blob, outputWidth: outW, outputHeight: outH, scale } });
        return true;
      }
      if (localAi) {
        // PC engine: Real-ESRGAN runs on this device (ONNX in the
        // browser). The model downloads once (~5 MB) and is cached;
        // progress reports the download / inference stages.
        const blob = await runLocalAiUpscale({
          file: item.file, mode, scale, format, quality,
          onProgress: (pct, stage) => {
            // Stop aborts between tiles: the throw unwinds the run
            // (model download / tiled inference) and the catch below
            // turns it into a quiet return to 'ready'.
            if (cancelledRef.current) {
              const err = new Error('Cancelled.');
              err.code = 'cancelled';
              throw err;
            }
            updateItem(item.id, { progress: `${stage} ${Math.round(pct)}%`, progressPct: Math.round(pct) });
          },
        });
        const fileName = outputFileName(item.file.name, mode, scale, format);
        const blobUrl = URL.createObjectURL(blob);
        updateItem(item.id, { status: 'done', progress: '', progressPct: null, result: { blobUrl, outputUrl: '', fileName, blob, outputWidth: outW, outputHeight: outH, scale } });
        setModelCached(true); // a finished local AI run means the model is on disk
        return true;
      }
      // Server AI: the file was accepted at add time for the mode in
      // force THEN; the mode may have changed since, so re-check the
      // upload cap here — a file that passes this check never 413s.
      if (item.file && item.file.size > UPSCALE_MAX_UPLOAD_BYTES) {
        failItem(item.id, 'Image is too large for AI upload — please use an image under 3 MB.');
        return false;
      }
      const idToken = currentUser ? await currentUser.getIdToken() : '';
      const started = await startAiUpscale({
        imageDataUri: item.preview, scale, mode, face, format, quality,
        filename: item.file.name, idToken,
        onStartProgress: (msg) => updateItem(item.id, { progress: msg }),
      });
      const done = await waitAiUpscale({
        jobId: started.jobId,
        idToken,
        onProgress: ({ poll, queueRank, queueSize }) => {
          if (cancelledRef.current) {
            const err = new Error('Cancelled.');
            err.code = 'cancelled';
            throw err;
          }
          updateItem(item.id, {
            progress: queueRank !== null && queueRank !== undefined
              ? `AI working… (queue #${queueRank}${queueSize ? ` of ${queueSize}` : ''})`
              : `AI working… (check ${poll})`,
          });
        },
      });
      // The Space returns a URL, not pixels — fetch it as a blob so the
      // page can preview it and offer a download. Direct-link fallback
      // stays available when the fetch fails (CORS / hotlink guards).
      let blob = null;
      let blobUrl = '';
      try {
        blob = await fetchUpscaledImage(done.outputUrl);
        if (format !== 'png') blob = await convertBlobFormat(blob, format, quality);
        blobUrl = URL.createObjectURL(blob);
      } catch {
        blob = null;
        blobUrl = '';
      }
      const fileName = done.resultFilename || outputFileName(item.file.name, mode, scale, format);
      // Server AI returns the image at the requested scale, so the
      // stored dims are the requested target dims (not re-measured
      // from the fetched blob — the Space has no other size to give).
      updateItem(item.id, { status: 'done', progress: '', progressPct: null, result: { blobUrl, outputUrl: done.outputUrl, fileName, blob, outputWidth: outW, outputHeight: outH, scale } });
      return true;
    } catch (e) {
      if (e && e.code === 'cancelled') {
        updateItem(item.id, { status: 'ready', progress: '', progressPct: null, error: '' });
        return false;
      }
      failItem(item.id, e.message || 'Upscale failed — please try again.');
      return false;
    }
  }, [gate, currentUser, scale, mode, face, format, quality, aiMode, localAi, serverAi, engine, updateItem, failItem]);

  const upscaleItem = useCallback(async (item) => {
    // Guard on ANY item working, not just this one: two concurrent
    // single-item runs would fight over the Space queue and the
    // local model session. (The per-item buttons are disabled the
    // same way; this guard is the second line of defence.)
    if (!item || item.status === 'working' || busyAll || stopping || anyWorking) return;
    cancelledRef.current = false;
    try {
      await upscaleOne(item);
    } finally {
      setStopping(false);
    }
  }, [upscaleOne, busyAll, stopping, anyWorking]);

  const upscaleAll = useCallback(async () => {
    const pending = items.filter((it) => it.status !== 'done' && it.status !== 'working');
    if (!pending.length || busyAll) return;
    const pre = gate.preflight();
    if (!pre.allowed) {
      setNotice(gateDenialText(pre.reason));
      return;
    }
    cancelledRef.current = false;
    setBusyAll(true);
    setNotice('');
    try {
      // Strictly sequential — AI jobs run one at a time, in order
      // (the free Space handles one job at a time; parallel starts
      // would just queue and time out).
      for (const item of pending) {
        if (cancelledRef.current) break;
        // eslint-disable-next-line no-await-in-loop
        await upscaleOne(item);
      }
    } finally {
      // Only here — when the loop has ACTUALLY exited — do the
      // buttons come back. stopAll must not re-enable them early.
      setBusyAll(false);
      setStopping(false);
    }
  }, [items, busyAll, gate, upscaleOne]);

  const stopAll = useCallback(() => {
    cancelledRef.current = true;
    // Do NOT clear busyAll here: the loop is still awaiting the
    // current item, and clearing it would re-enable Upscale buttons
    // while a job is in flight. `stopping` carries the "Stop was
    // clicked, waiting for the run to exit" state instead.
    setStopping(true);
  }, []);

  const downloadItem = useCallback((item) => {
    if (!item?.result) return;
    if (item.result.blob) {
      downloadBlob(item.result.blob, item.result.fileName);
    } else if (item.result.outputUrl) {
      window.open(item.result.outputUrl, '_blank', 'noopener,noreferrer');
    }
  }, []);

  const downloadZip = useCallback(async () => {
    const ready = zippableItems;
    if (!ready.length || zipBusy) return;
    setZipBusy(true);
    try {
      // The ZIP also carries an _errors.txt report for the items that
      // failed or were skipped, so a failure is visible in the
      // download instead of silently missing from it.
      const errors = items
        .filter((it) => it.status === 'error')
        .map((it) => ({ name: it.file?.name || 'image', error: it.error || 'failed' }));
      const zipBlob = await buildUpscaleZip(
        ready.map((it) => ({ name: it.result.fileName, blob: it.result.blob })),
        { errors, mode },
      );
      downloadBlob(zipBlob, 'upscaled_images.zip');
    } catch {
      setNotice('Could not build the ZIP — download the images one by one instead.');
    } finally {
      setZipBusy(false);
    }
  }, [zippableItems, items, mode, zipBusy]);

  // Gate first, like ToolAdobeTracker: when the gate disallows access the
  // banner (loading spinner / sign-in / lock) renders INSTEAD of the tool
  // body. The body below renders unconditionally for allowed users.
  // (2026-11-24 blank-page fix: the old inline branch read a property the
  // hook never returns, so the banner branch always won — and the banner
  // returns null for allowed users, leaving a blank body under the header
  // for everyone who could use the tool.)
  if (!gate.allowed) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
        <SiteMeta {...meta} />
        <ToolNav />
        <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
        <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
          <div className="max-w-[720px] mx-auto px-3 md:px-5 py-10">
            <ToolGateBanner gate={gate} toolLabel="Image Upscaler" />
          </div>
          <Footer onNavigate={(path) => navigate(path)} />
        </main>
      </div>
    );
  }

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
                Upscale photos 2×–8× — Fast runs instantly in your browser, Server AI uses the free Real-ESRGAN service,
                and Your PC runs the same AI model on your own device. Free, no credits.
              </p>
            </div>
          </header>

          <div className="space-y-5">
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                onClick={() => fileRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${
                  dragOver
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
                    : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900/50 hover:border-blue-400'
                }`}
              >
                <Upload size={28} className="mx-auto mb-3 text-blue-500" />
                <p className="text-sm font-bold">Drop images here, or click to browse — one or many</p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                  JPG, PNG, WebP or GIF (GIF uses its first frame) · under 4 MB each (AI upload under 3 MB) · AI input up to 4 MP
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="hidden"
                  onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
                />
              </div>

              {notice && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 text-xs px-4 py-3">
                  {notice}
                </div>
              )}

              {/*
                Settings + preview render ALWAYS (2026-11-25): the old
                `{items.length > 0 &&` gate hid the whole settings
                sidebar until the first upload. The preview card shows
                an empty state until then; actions stay visible but
                disabled with a reason instead of disappearing.
              */}
              <div className="grid md:grid-cols-[1fr_300px] gap-4 items-start">
                <div className="space-y-4">
                  <ImagePreviewCard
                    src={selected?.result && !selected.result.blobUrl ? null : (selected?.preview || null)}
                    resultSrc={selected?.result?.blobUrl || null}
                    title={selected ? `${selected.result ? 'Upscaled result' : 'Original'} — ${baseName(selected.file?.name)}` : 'Preview'}
                    name={selected?.file?.name}
                    caption={resultCaption(selected, scale)}
                    status={selected?.status === 'error' ? 'failed' : selected?.status}
                    progress={selected?.progress}
                    progressPct={selected?.progressPct ?? undefined}
                    error={selected?.error}
                    transparent
                    fit="contain"
                    emptyTitle={selected?.result && !selected.result.blobUrl ? 'Preview could not be loaded in-page.' : 'Upload an image to preview'}
                    emptyHint={selected?.result && !selected.result.blobUrl ? '' : 'Drop images above, or click to browse — the preview appears here.'}
                    directUrl={selected?.result?.outputUrl || undefined}
                    fallbackLinkLabel="Open the upscaled image"
                    onDownload={selected?.result ? () => downloadItem(selected) : undefined}
                    // Remove is withheld while the selected item is
                    // working, like the mini-card below: removing
                    // mid-run would leak the run's blob URL and leave
                    // the job running with nowhere to report to.
                    onRemove={selected && selected.status !== 'working' ? () => removeItem(selected.id) : undefined}
                  />

                    <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                        Images ({items.length})
                      </p>
                      {items.length === 0 ? (
                        <p className="text-[11px] text-gray-500 dark:text-gray-400">
                          No images yet — drop images above to start.
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {items.map((it) => (
                            <ImagePreviewCard
                              key={it.id}
                              src={it.preview}
                              resultSrc={it.result?.blobUrl || null}
                              name={it.file?.name}
                              caption={[
                                it.dims ? `${it.dims.width}×${it.dims.height}` : '',
                                it.status === 'working' && it.progress ? it.progress : '',
                                it.status === 'done' ? 'Done' : '',
                                it.status === 'error' ? 'Failed' : '',
                              ].filter(Boolean).join(' · ')}
                              status={it.status === 'error' ? 'failed' : it.status}
                              progressPct={it.status === 'working' ? (it.progressPct ?? undefined) : undefined}
                              error={it.status === 'error' ? it.error : ''}
                              fit="cover"
                              aspect="square"
                              showStatusLine={false}
                              selected={selectedId === it.id || (!selectedId && selected === it)}
                              onSelect={() => setSelectedId(it.id)}
                              // Remove is withheld while the item is working (the old row
                              // disabled its X button then): removing mid-run would leak
                              // the run's blob URL and leave the job running with nowhere
                              // to report to (removeItem never sets cancelledRef).
                              onRemove={it.status === 'working' ? undefined : () => removeItem(it.id)}
                              actions={it.status !== 'working' ? (
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); upscaleItem(it); }}
                                  disabled={busyAll || stopping || workingCount > 0}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[11px] font-bold"
                                >
                                  {it.status === 'done' ? 'Again' : it.status === 'error' ? 'Retry' : 'Upscale'}
                                </button>
                              ) : null}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/50 p-4 space-y-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Engine</p>
                      <div className="flex rounded-lg bg-gray-100 dark:bg-gray-800 p-1">
                        {UPSCALE_ENGINES.map((e) => (
                          <button
                            key={e.id}
                            onClick={() => switchEngine(e.id)}
                            disabled={busyAll || workingCount > 0}
                            className={`flex-1 px-3 py-1.5 rounded-md text-xs font-bold transition-colors disabled:opacity-50 ${
                              engine === e.id
                                ? e.id === 'local' ? 'bg-green-600 text-white' : 'bg-purple-600 text-white'
                                : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
                            }`}
                          >
                            {e.label}
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">
                        {engine === 'local'
                          ? modelCached === true
                            ? 'AI model is already on this device — runs offline after the first download.'
                            : 'AI runs on your PC — the ~5 MB model downloads once on the first AI run and is then cached. WebGPU when available, otherwise WASM (slower).'
                          : 'Fast runs in your browser; AI runs Real-ESRGAN on the free hosted service.'}
                      </p>
                    </div>

                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Mode</p>
                      <div className="space-y-1.5">
                        {visibleModes.map((m) => (
                          <button
                            key={m.id}
                            onClick={() => chooseMode(m.id)}
                            disabled={busyAll || workingCount > 0}
                            className={`w-full text-left px-3 py-2 rounded-lg text-xs border transition-colors disabled:opacity-50 ${
                              mode === m.id
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'border-gray-300 dark:border-gray-700 hover:border-blue-400'
                            }`}
                          >
                            <span className="font-extrabold block">{m.label}</span>
                            <span className={`text-[11px] ${mode === m.id ? 'text-blue-100' : 'text-gray-500 dark:text-gray-400'}`}>{m.hint}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Scale</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {UPSCALE_SCALES.map((s) => (
                          <button
                            key={s}
                            onClick={() => setScale(s)}
                            disabled={busyAll || workingCount > 0}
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

                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Format</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {UPSCALE_FORMATS.map((f) => (
                          <button
                            key={f}
                            onClick={() => setFormat(f)}
                            disabled={busyAll || workingCount > 0}
                            className={`py-2 rounded-lg text-xs font-extrabold border uppercase transition-colors ${
                              format === f
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'border-gray-300 dark:border-gray-700 hover:border-blue-400'
                            } disabled:opacity-50`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    {format !== 'png' && (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                          Quality — {quality}%
                        </p>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          value={quality}
                          onChange={(e) => setQuality(Number(e.target.value))}
                          disabled={busyAll || workingCount > 0}
                          className="w-full accent-blue-600"
                        />
                      </div>
                    )}

                    <label className={`flex items-start gap-2 text-xs ${serverAi ? 'cursor-pointer' : 'opacity-50'}`}>
                      <input
                        type="checkbox"
                        checked={face}
                        onChange={(e) => setFace(e.target.checked)}
                        disabled={!serverAi || busyAll || workingCount > 0}
                        className="accent-blue-600 mt-0.5"
                      />
                      <span>
                        <span className="font-bold block">Face enhance</span>
                        <span className="text-gray-500 dark:text-gray-400">Extra detail recovery for portraits. Server AI modes only.</span>
                      </span>
                    </label>

                    {/* Stop renders whenever ANY item is working — the
                      old code only showed it during Upscale All, so a
                      single-item run had no Stop at all. While stopping
                      it reads "Stopping…" and stays disabled until the
                      loop actually exits. */}
                    {(busyAll || workingCount > 0) ? (
                      <button
                        onClick={stopAll}
                        disabled={stopping}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider"
                      >
                        <Square size={13} /> {stopping ? 'Stopping…' : 'Stop'}
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={upscaleAll}
                          disabled={items.length === 0 || workingCount > 0 || items.every((it) => it.status === 'done')}
                          title={items.length === 0 ? 'Add images to upscale' : items.every((it) => it.status === 'done') ? 'All images are already upscaled' : undefined}
                          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider"
                        >
                          <Sparkles size={14} />
                          {`Upscale all ${scale}× · Free`}
                        </button>
                        {items.length === 0 && (
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 -mt-2">
                            Add images above to upscale.
                          </p>
                        )}
                      </>
                    )}

                    <button
                      onClick={downloadZip}
                      disabled={zippableItems.length === 0 || zipBusy || busyAll || stopping}
                      title={zippableItems.length === 0 ? 'Upscale images first to download them all' : undefined}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-gray-300 dark:border-gray-700 hover:border-blue-400 disabled:opacity-50 text-xs font-bold uppercase tracking-wider"
                    >
                      {zipBusy ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />}
                      {zipBusy ? 'Building ZIP…' : `Download all (.zip) · ${zippableItems.length}`}
                    </button>

                    <button
                      onClick={clearAll}
                      disabled={busyAll || stopping || workingCount > 0 || items.length === 0}
                      title={items.length === 0 ? 'Nothing to clear yet' : undefined}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 hover:border-red-400 disabled:opacity-50 text-xs font-bold"
                    >
                      <RefreshCw size={12} /> Clear all
                    </button>

                    <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                      Fast runs in your browser — instant, and free. Server AI runs Real-ESRGAN on our free service and
                      takes 20–90 seconds per image; PC AI runs the same model on your device (the ~5 MB model downloads
                      once, then it is cached). Keep this tab open for AI runs. A failed upscale is free too — nothing
                      is ever charged.
                    </p>
                  </div>
                </div>

              {(busyAll || workingCount > 0) && aiMode && (
                <p className="text-[11px] text-gray-500 dark:text-gray-400 text-center">
                  AI upscaling runs one image at a time — this can take a few minutes for a batch. Please keep this tab open.
                </p>
              )}
            </div>
        </div>
        <Footer onNavigate={(path) => navigate(path)} />
      </main>
    </div>
  );
}
