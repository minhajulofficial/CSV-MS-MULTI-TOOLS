// Image Upscaler — original PixelBoost free design (2026-11-24).
//
// Upload one or many images -> choose a mode + scale -> upscale ->
// download (single files, or all results as one ZIP).
//
// Two engines, exactly like the original:
//   fast — runs ENTIRELY in the browser (canvas, the original's local
//     engine). Instant, no server call.
//   ai-fast / ai-plus / anime — Real-ESRGAN on the user's own FREE
//     HuggingFace Space via /api/upscale (async start -> the browser
//     streams the Space queue itself, minutes per large image — the
//     per-mode budgets live in AI_STREAM_TIMEOUTS_MS
//     (upscalerService.js). AI jobs run
//     strictly one at a time, in order.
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
  streamAiUpscale,
  finishAiUpscale,
  formatAiWorkingProgress,
  startAiElapsedTicker,
  waitAiUpscale,
  warmSpace,
  fetchUpscaledImage,
  convertBlobFormat,
  buildUpscaleZip,
  downloadBlob,
  outputFileName,
  savePendingAiJob,
  loadPendingAiJobs,
  removePendingAiJob,
  cancelLocalAiUpscale,
} from '../services/upscalerService';
import { canUseWebGpu } from '../services/localAiCore';
import { runLocalAiUpscale, isModelCached } from '../services/localAiUpscale';

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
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
  // The in-flight Space stream / result download's AbortController,
  // so Stop aborts a stalled stream or fetch instead of leaving the
  // item stuck on "working" (E3).
  const fetchAbortRef = useRef(null);
  // Elapsed ticker for a running Server AI job (timer fix 2026-11-27):
  // the Space sends only estimation + process_starts in the first
  // ~2 s and then nothing but heartbeats for the whole inference, so
  // a display fed only by onProgress freezes at "0:00 elapsed". A
  // local 1 s ticker (startAiElapsedTicker) re-renders the running
  // item's progress from the stream start instead. The stop function
  // lives in a ref so re-renders and the stream's finally can both
  // clear it; aiQueueRef keeps the last known queue rank (estimation
  // is the only event that carries one) so the ticker keeps showing it.
  const aiElapsedStopRef = useRef(null);
  const aiQueueRef = useRef({ rank: null, queueSize: null });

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
  // Server AI jobs interrupted by a refresh / tab close (E4): their
  // coordinates were persisted in sessionStorage at start time, so
  // they can be resumed from the strip below instead of being lost.
  // The image itself is not stored — a resumed job fetches the
  // finished result straight from the Space.
  const [pendingJobs, setPendingJobs] = useState(() => loadPendingAiJobs());
  const [resumingId, setResumingId] = useState(null);

  // Engine toggle — the original's ENGINE_SERVER / ENGINE_LOCAL, stored
  // under the same localStorage key ('pixelboost_engine'), Server default.
  // 'ai-plus' exists in both engines, so the run path branches on engine
  // + mode, never on mode alone (see isLocalAiMode / isServerAiMode).
  // Default: devices with WebGPU start on "Your PC" (no upload limits,
  // no server queue, fastest); others on the free server. A choice the
  // visitor makes is remembered (v2 key — the old key was written on
  // every visit, so it never meant a real choice).
  const [engine, setEngine] = useState(() => {
    try {
      const v = typeof localStorage !== 'undefined' ? localStorage.getItem(`${UPSCALE_ENGINE_STORAGE_KEY}_v2`) : null;
      if (v === 'local' || v === 'server') return v;
      return canUseWebGpu() ? 'local' : UPSCALE_DEFAULT_ENGINE;
    } catch {
      return UPSCALE_DEFAULT_ENGINE;
    }
  });
  // null = not checked yet; true/false once the model cache is probed.
  const [modelCached, setModelCached] = useState(null);

  useEffect(() => {
    try { localStorage.setItem(UPSCALE_ENGINE_STORAGE_KEY, engine); localStorage.setItem(`${UPSCALE_ENGINE_STORAGE_KEY}_v2`, engine); } catch { /* private mode */ }
  }, [engine]);

  useEffect(() => {
    if (engine !== 'local') return;
    let alive = true;
    isModelCached()
      .then((v) => { if (alive) setModelCached(v); })
      .catch(() => { if (alive) setModelCached(false); });
    return () => { alive = false; };
  }, [engine]);

  // A ticker left running after unmount would keep calling setItems
  // forever (the stream's finally never runs if the component is gone).
  useEffect(() => () => {
    try { aiElapsedStopRef.current?.(); } catch { /* already stopped */ }
    aiElapsedStopRef.current = null;
  }, []);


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
    // Warm the Space when the Server engine is SELECTED (S3) — never
    // on page load (standing decision). Fire-and-forget: a failed warm
    // just means the start retry does the waking instead.
    if (next === 'server') warmSpace().catch(() => {});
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
    updateItem(item.id, { status: 'working', error: '', progress: localAi ? 'Starting on-device AI…' : serverAi ? 'Starting AI job…' : 'Upscaling in your browser…', progressPct: null });
    // Declared here (not inside the try) so the catch below can see
    // which job a terminal failure belongs to — and report it.
    let started = null;
    let idToken = '';
    try {
      if (!aiMode) {
        // Stop cancels the finishing pass between chunks (S1); the
        // resize draw itself is milliseconds.
        const blob = await runLocalUpscale({
          file: item.file, scale, format, quality,
          shouldCancel: () => cancelledRef.current,
          onProgress: (pct, stage) => {
            if (cancelledRef.current) {
              const err = new Error('Cancelled.');
              err.code = 'cancelled';
              throw err;
            }
            updateItem(item.id, { progress: `${stage} ${Math.round(pct)}%`, progressPct: Math.round(pct) });
          },
        });
        const fileName = outputFileName(item.file.name, 'fast', scale, format);
        const blobUrl = URL.createObjectURL(blob);
        updateItem(item.id, { status: 'done', progress: '', progressPct: null, result: { blobUrl, outputUrl: '', fileName, blob } });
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
        updateItem(item.id, { status: 'done', progress: '', progressPct: null, result: { blobUrl, outputUrl: '', fileName, blob } });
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
      const idTokenForStart = currentUser ? await currentUser.getIdToken() : '';
      idToken = idTokenForStart;
      started = await startAiUpscale({
        imageDataUri: item.preview, scale, mode, face, format, quality,
        filename: item.file.name, idToken,
        onStartProgress: (msg) => updateItem(item.id, { progress: msg }),
      });
      // Persist the job (E4): a refresh / tab close no longer orphans
      // it — the resume strip offers it back. Cleared on done/error.
      savePendingAiJob({ jobId: started.jobId, fileName: item.file.name, mode, scale, format, quality, face });
      setPendingJobs(loadPendingAiJobs());
      updateItem(item.id, { jobId: started.jobId });
      // ONE unbroken browser stream to the Space (streamAiUpscale):
      // the server must not poll the queue — each server poll window
      // closes the stream and Gradio 5.25.0 deletes the session on
      // close, which is exactly the x4plus "404: Session not found."
      // live failure (a ~62 s job can never survive a 40 s window).
      // Stop aborts the stream via fetchAbortRef (stopAll already
      // aborts it); the stream then rejects with 'cancelled'.
      const streamController = new AbortController();
      fetchAbortRef.current = streamController;
      // Start the elapsed ticker: onProgress alone cannot move the
      // display during a long inference — the Space sends only
      // estimation + process_starts in the first ~2 s, then nothing
      // but heartbeats (see the ref comment above). The ticker stops
      // in the stream's finally below, on Stop / clearAll (the
      // cancelled check inside the tick), and on unmount.
      aiQueueRef.current = { rank: null, queueSize: null };
      if (aiElapsedStopRef.current) aiElapsedStopRef.current();
      aiElapsedStopRef.current = startAiElapsedTicker({
        onTick: (tickElapsedMs) => {
          if (cancelledRef.current) {
            // Stop / clearAll: unwind the ticker at once instead of
            // ticking a removed item until the stream settles.
            try { aiElapsedStopRef.current?.(); } catch { /* already stopped */ }
            aiElapsedStopRef.current = null;
            return;
          }
          updateItem(item.id, {
            progress: formatAiWorkingProgress({
              rank: aiQueueRef.current.rank,
              queueSize: aiQueueRef.current.queueSize,
              elapsedMs: tickElapsedMs,
            }),
          });
        },
      });
      let streamed;
      try {
        streamed = await streamAiUpscale({
          sessionHash: started.sessionHash,
          eventId: started.eventId,
          space: started.space,
          mode,
          signal: streamController.signal,
          onProgress: ({ rank, queueSize, elapsedMs }) => {
            if (cancelledRef.current) {
              const err = new Error('Cancelled.');
              err.code = 'cancelled';
              throw err;
            }
            // Elapsed wall time, not a fake %: the user waits minutes
            // on large images and needs to see the job is alive.
            // The service sends `rank` — the old destructure read a
            // field that never arrives, so the queue position never
            // showed. Only estimation carries a rank; process_starts
            // and heartbeats send null, which must NOT clobber the
            // known rank.
            if (typeof rank === 'number') aiQueueRef.current = { rank, queueSize };
            updateItem(item.id, {
              progress: formatAiWorkingProgress({
                rank: aiQueueRef.current.rank,
                queueSize: aiQueueRef.current.queueSize,
                elapsedMs,
              }),
            });
          },
        });
      } finally {
        fetchAbortRef.current = null;
        try { aiElapsedStopRef.current?.(); } catch { /* already stopped */ }
        aiElapsedStopRef.current = null;
      }
      // Report the outcome so the Firestore job becomes done (resume
      // + job hygiene). Best-effort: a failed report never fails the
      // run — the result was already streamed, the job doc just stays
      // 'running' until its TTL.
      let done = { outputUrl: streamed.outputUrl, resultFilename: outputFileName(item.file.name, mode, scale, format) };
      try {
        const finished = await finishAiUpscale({ jobId: started.jobId, idToken, outputUrl: streamed.outputUrl });
        if (finished.resultFilename) done = { outputUrl: streamed.outputUrl, resultFilename: finished.resultFilename };
      } catch {
        // The job doc just stays 'running' until its TTL.
      }
      // The Space returns a URL, not pixels — fetch it as a blob so the
      // page can preview it and offer a download. Bounded (30 s) and
      // cancellable via Stop (E3): a failed fetch used to STILL mark
      // the item 'done' with the original shown, no ZIP entry and no
      // _errors.txt line — a "Done" that delivered nothing. Now the
      // item fails with the real reason (and keeps the direct link so
      // the Space file is still reachable), and the ZIP report lists it.
      let blob = null;
      let blobUrl = '';
      const fetchController = new AbortController();
      fetchAbortRef.current = fetchController;
      try {
        blob = await fetchUpscaledImage(done.outputUrl, fetch, { signal: fetchController.signal });
        if (cancelledRef.current) {
          const err = new Error('Cancelled.');
          err.code = 'cancelled';
          throw err;
        }
        if (format !== 'png') blob = await convertBlobFormat(blob, format, quality);
        blobUrl = URL.createObjectURL(blob);
      } catch (fetchErr) {
        fetchAbortRef.current = null;
        if (fetchErr && fetchErr.code === 'cancelled') throw fetchErr;
        removePendingAiJob(started.jobId);
        setPendingJobs(loadPendingAiJobs());
        failItem(item.id, fetchErr.message || 'Could not download the upscaled image.');
        updateItem(item.id, { outputUrl: done.outputUrl });
        return false;
      }
      fetchAbortRef.current = null;
      removePendingAiJob(started.jobId);
      setPendingJobs(loadPendingAiJobs());
      const fileName = done.resultFilename || outputFileName(item.file.name, mode, scale, format);
      updateItem(item.id, { status: 'done', progress: '', progressPct: null, result: { blobUrl, outputUrl: done.outputUrl, fileName, blob } });
      return true;
    } catch (e) {
      if (e && e.code === 'cancelled') {
        // Stop aborted the browser's stream — and closing the stream
        // deletes the Space session (Gradio 5.25.0), so the job is
        // dead and CANNOT be resumed. Drop it from the resume strip
        // instead of offering a resume that 404s, and report it
        // stopped so the Firestore job does not linger 'running'.
        if (started?.jobId) {
          removePendingAiJob(started.jobId);
          setPendingJobs(loadPendingAiJobs());
          finishAiUpscale({ jobId: started.jobId, idToken, error: 'AI upscale stopped.' }).catch(() => {});
        }
        updateItem(item.id, { status: 'ready', progress: '', progressPct: null, error: '' });
        return false;
      }
      // A terminal failure (ai-failed) means the job is dead — drop
      // it from the resume strip and report it so the job doc is
      // 'error' with the real message. A client-side give-up
      // (ai-timeout) is the same: aborting the browser stream deletes
      // the Gradio session (clean_events marks the event dead and
      // removes it from the queue), so the Space job cannot finish or
      // resume — keeping it in the strip only offers a resume that
      // 404s as 'lost'. (poll-failed on the resume path is different:
      // the server poll never held a stream, so that entry stays.)
      if (e && (e.code === 'ai-failed' || e.code === 'ai-timeout') && started?.jobId) {
        removePendingAiJob(started.jobId);
        setPendingJobs(loadPendingAiJobs());
        finishAiUpscale({ jobId: started.jobId, idToken, error: e.message || 'AI upscaling failed.' }).catch(() => {});
      }
      failItem(item.id, e.message || 'Upscale failed — please try again.');
      return false;
    }
  }, [gate, currentUser, scale, mode, face, format, quality, aiMode, localAi, serverAi, engine, updateItem, failItem]);

  const upscaleItem = useCallback(async (item) => {
    // Guard on ANY item working, not just this one: two concurrent
    // single-item runs would fight over the Space queue and the
    // local model session. (The per-item buttons are disabled the
    // same way; this guard is the second line of defence.) A resumed
    // item has no file (E4) and cannot be re-run.
    if (!item || !item.file || item.status === 'working' || busyAll || stopping || anyWorking || resumingId) return;
    cancelledRef.current = false;
    try {
      await upscaleOne(item);
    } finally {
      setStopping(false);
    }
  }, [upscaleOne, busyAll, stopping, anyWorking, resumingId]);

  const upscaleAll = useCallback(async () => {
    const pending = items.filter((it) => it.status !== 'done' && it.status !== 'working');
    if (!pending.length || busyAll || resumingId) return;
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
  }, [items, busyAll, gate, upscaleOne, resumingId]);

  const stopAll = useCallback(() => {
    cancelledRef.current = true;
    // Stop must also reach the places the cancelled flag cannot: a
    // stalled Space stream or result download (aborts its fetch at
    // once, E3) and a stalled on-device model download (terminates
    // the worker and aborts the model fetch, E7). Both are safe
    // no-ops when nothing of that kind is running.
    try { fetchAbortRef.current?.abort(); } catch { /* already settled */ }
    try { cancelLocalAiUpscale(); } catch { /* nothing running */ }
    // Do NOT clear busyAll here: the loop is still awaiting the
    // current item, and clearing it would re-enable Upscale buttons
    // while a job is in flight. `stopping` carries the "Stop was
    // clicked, waiting for the run to exit" state instead.
    setStopping(true);
  }, []);

  // Resume an interrupted Server AI job (E4): poll it until it is
  // done, then fetch the finished result straight from the Space.
  // The original file is gone (a refresh emptied the queue), so the
  // resumed item has no file and cannot be re-run — it carries the
  // result blob for preview and ZIP. Stop works during a resume: the
  // poll checks cancelledRef and the fetch uses fetchAbortRef.
  const resumeJob = useCallback(async (pending) => {
    if (!pending || busyAll || workingCount > 0 || resumingId) return;
    const resumePre = gate.preflight();
    if (!resumePre.allowed) {
      setNotice(gateDenialText(resumePre.reason));
      return;
    }
    cancelledRef.current = false;
    setResumingId(pending.jobId);
    setNotice(`Resuming ${pending.fileName || 'upscale'}…`);
    try {
      const idToken = currentUser ? await currentUser.getIdToken() : '';
      const done = await waitAiUpscale({
        jobId: pending.jobId,
        idToken,
        onProgress: ({ spaceDown, queueRank }) => {
          if (cancelledRef.current) {
            const err = new Error('Cancelled.');
            err.code = 'cancelled';
            throw err;
          }
          setNotice(spaceDown
            ? 'AI service is waking — still waiting…'
            : `Resuming ${pending.fileName || 'upscale'}…${queueRank !== null && queueRank !== undefined ? ` (queue #${queueRank})` : ''}`);
        },
      });
      const fetchController = new AbortController();
      fetchAbortRef.current = fetchController;
      let blob;
      try {
        blob = await fetchUpscaledImage(done.outputUrl, fetch, { signal: fetchController.signal });
        if (cancelledRef.current) {
          const err = new Error('Cancelled.');
          err.code = 'cancelled';
          throw err;
        }
        if (pending.format && pending.format !== 'png') blob = await convertBlobFormat(blob, pending.format, pending.quality || 95);
      } finally {
        fetchAbortRef.current = null;
      }
      const blobUrl = URL.createObjectURL(blob);
      const fileName = done.resultFilename || outputFileName(pending.fileName, pending.mode, pending.scale, pending.format);
      const item = { id: uid(), file: null, preview: blobUrl, dims: null, status: 'done', progress: '', progressPct: null, result: { blobUrl, outputUrl: done.outputUrl, fileName, blob }, error: '' };
      setItems((prev) => [...prev, item]);
      setSelectedId((prev) => prev || item.id);
      removePendingAiJob(pending.jobId);
      setPendingJobs(loadPendingAiJobs());
      setNotice('');
    } catch (e) {
      if (e && e.code === 'cancelled') {
        setNotice('');
      } else if (e && e.code === 'ai-failed') {
        removePendingAiJob(pending.jobId);
        setPendingJobs(loadPendingAiJobs());
        setNotice(`Could not resume ${pending.fileName || 'upscale'}: ${e.message || 'the AI job failed.'}`);
      } else {
        setNotice(`Could not resume ${pending.fileName || 'upscale'}: ${e.message || 'please try again.'}`);
      }
    } finally {
      setResumingId(null);
    }
  }, [busyAll, workingCount, resumingId, gate, currentUser]);

  const dismissPendingJob = useCallback((jobId) => {
    removePendingAiJob(jobId);
    setPendingJobs(loadPendingAiJobs());
  }, []);

  // Dismiss every entry at once: after a batch of timeouts the strip
  // accumulates dead entries, and dismissing them one by one reads as
  // "Dismiss doesn't work" (the banner stays until the last one goes).
  const dismissAllPendingJobs = useCallback(() => {
    pendingJobs.forEach((job) => removePendingAiJob(job.jobId));
    setPendingJobs([]);
  }, [pendingJobs]);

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

  // The resume strip shows jobs from an EARLIER tab, not the one
  // running now: a job saved at start appears in the strip the moment
  // it starts, so a running job was labelled "interrupted" with a
  // disabled Resume button (the 2026-11-26 live-check nit). Hide the
  // jobs this tab is currently running; they are not interrupted.
  const visiblePendingJobs = pendingJobs.filter(
    (job) => !items.some((it) => it.jobId === job.jobId && it.status === 'working'),
  );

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

              {visiblePendingJobs.length > 0 && (
                <div className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                      Interrupted AI upscale{visiblePendingJobs.length === 1 ? '' : 's'} — resume?
                    </p>
                    <button
                      type="button"
                      onClick={dismissAllPendingJobs}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-blue-300 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[11px] font-bold"
                    >
                      Dismiss all
                    </button>
                  </div>
                  <p className="text-[11px] text-blue-600 dark:text-blue-300/80 mb-3 leading-relaxed">
                    These AI jobs were started earlier but the tab was closed or refreshed. Resume fetches a finished result — a job that was still running when the tab closed is gone with it, and resuming it will fail.
                  </p>
                  <div className="space-y-2">
                    {visiblePendingJobs.map((job) => (
                      <div key={job.jobId} className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold truncate min-w-0 flex-1" title={job.fileName || job.jobId}>
                          {job.fileName || 'upscale'} · {job.mode || 'ai-plus'} {job.scale ? `${job.scale}×` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => resumeJob(job)}
                          disabled={busyAll || workingCount > 0 || resumingId === job.jobId}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[11px] font-bold"
                        >
                          {resumingId === job.jobId ? 'Resuming…' : 'Resume'}
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissPendingJob(job.jobId)}
                          disabled={resumingId === job.jobId}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 text-[11px] font-bold"
                        >
                          Dismiss
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/*
                Settings + grid render ALWAYS (2026-11-25): the old
                `{items.length > 0 &&` gate hid the whole settings
                sidebar until the first upload. Actions stay visible but
                disabled with a reason instead of disappearing. The top
                big preview pane was removed 2026-11-25 (user: not
                needed) — the card grid below is the only preview now,
                and single downloads go through Download All (.zip).
              */}
              <div className="grid md:grid-cols-[1fr_300px] gap-4 items-start">
                <div className="space-y-4">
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
                                it.status === 'done' ? 'Done' : '',
                                it.status === 'error' ? 'Failed' : '',
                              ].filter(Boolean).join(' · ')}
                              status={it.status === 'error' ? 'failed' : it.status}
                              // Stage text for the card's labelled progress
                              // zone (working only). The caption no longer
                              // embeds it.progress — the zone shows the
                              // stage + numeric % instead, so the caption
                              // never changes mid-run.
                              progress={it.status === 'working' ? it.progress : ''}
                              progressPct={it.status === 'working' ? (it.progressPct ?? undefined) : undefined}
                              error={it.status === 'error' ? it.error : ''}
                              // A failed result fetch keeps the Space
                              // file's direct link (E3) so the user can
                              // still open the upscaled image.
                              directUrl={it.status === 'error' ? (it.outputUrl || undefined) : undefined}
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
                                  disabled={busyAll || stopping || workingCount > 0 || resumingId || !it.file}
                                  title={!it.file ? 'Resumed result — the original file is not available to re-run' : undefined}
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
                      loop actually exits. It also shows during a job
                      resume (E4), which runs outside Upscale All. */}
                    {(busyAll || workingCount > 0 || resumingId) ? (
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
                          disabled={items.length === 0 || workingCount > 0 || resumingId || items.every((it) => it.status === 'done')}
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
                      disabled={busyAll || stopping || workingCount > 0 || resumingId || items.length === 0}
                      title={items.length === 0 ? 'Nothing to clear yet' : undefined}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 hover:border-red-400 disabled:opacity-50 text-xs font-bold"
                    >
                      <RefreshCw size={12} /> Clear all
                    </button>

                    <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                      Fast runs in your browser — instant, and free. Server AI runs Real-ESRGAN on our free service and
                      takes minutes per image — AI Fast about 1–4 minutes on large images, AI Plus the longest (about
                      25 minutes for a large image), Anime in between; the free service runs one job at a time, so a
                      batch takes a while. PC AI runs the same model on your device (the ~5 MB model downloads
                      once, then it is cached). Keep this tab open for AI runs. A failed upscale is free too — nothing
                      is ever charged.
                    </p>
                  </div>
                </div>

              {(busyAll || workingCount > 0) && aiMode && (
                <p className="text-[11px] text-gray-500 dark:text-gray-400 text-center">
                  AI upscaling runs one image at a time — this can take a few minutes for a batch, much longer for AI Plus. Please keep this tab open.
                </p>
              )}
            </div>
        </div>
        <Footer onNavigate={(path) => navigate(path)} />
      </main>
    </div>
  );
}
