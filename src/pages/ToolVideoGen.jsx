// AI Video Generator — text-to-video and image-to-video tool with
// single + bulk modes, multi-provider support and automatic provider
// failover. Mirrors the structure of ToolImageGen.jsx (same mental
// model: card grid, queue, cooldowns, ZIP bulk download), but routes
// to `/api/video-gen-proxy` and renders <video> previews instead of
// images.
//
// Two orthogonal mode toggles:
//   - Source: Text → Video  |  Image → Video
//   - Batch:  Single        |  Bulk (TXT)
// In bulk i2v, all prompts share the same starting image (the
// common "apply a motion idea to this keyframe" workflow).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Film, Upload, Download, RefreshCw, Loader2, X, FileText,
  Sparkles, AlertTriangle, CheckCircle2, Trash2, Crown,
  ChevronDown, ChevronUp, ExternalLink, Image as ImageIcon, Type,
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
  VIDEO_GEN_MODELS,
  VIDEO_ASPECT_RATIOS,
  VIDEO_DURATIONS,
  VIDEO_RESOLUTIONS,
  findVideoModel,
  runVideoGen,
  downloadVideoBlob,
  isVideoModelInCooldown,
  clearVideoCooldowns,
  fileToDataUri,
} from '../services/videoGen';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isPremium } from '../services/userService';
import { logUsage } from '../services/usageService';

// Mirror of the (private) `providerForVideoModel` in services/videoGen.js
// so usage rows in the Reports tab are tagged with the right provider.
// Currently every video model routes through Replicate; defaults to
// 'replicate' so the table is still useful if more providers land.
function providerFromVideoModelId(modelId) {
  if (typeof modelId !== 'string' || !modelId) return 'unknown';
  if (modelId.startsWith('openai:')) return 'openai';
  if (modelId.startsWith('gemini:')) return 'gemini';
  return 'replicate';
}

const TOOL_KEY = 'videoGen';
const TOOL_LABEL = 'AI Video Generator';

const STORAGE = {
  model:       'csvtree_video_gen_model',
  aspectRatio: 'csvtree_video_gen_aspect',
  duration:    'csvtree_video_gen_duration',
  resolution:  'csvtree_video_gen_resolution',
  failover:    'csvtree_video_gen_failover',
  source:      'csvtree_video_gen_source',
};

function readStored(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : v;
  } catch { return fallback; }
}
function writeStored(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* ignore */ }
}

function genCardId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function safeFilenameFromPrompt(prompt, idx) {
  const base = String(prompt || 'video')
    .replace(/[^a-zA-Z0-9 _-]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48)
    .toLowerCase();
  return `${base || 'video'}-${idx}`;
}

const CARD_STATUS = {
  QUEUED:  'queued',
  RUNNING: 'running',
  DONE:    'done',
  FAILED:  'failed',
};

// 8 MB cap on data URIs the proxy will accept. We refuse uploads
// larger than this client-side so users get a friendly toast instead
// of a 413 from the proxy.
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export default function ToolVideoGen() {
  const seo = getToolSeo(TOOL_KEY);
  const { settings } = useSiteSettings();
  const gate = useToolGate(TOOL_KEY);
  const { currentUser, userDoc } = useAuth();
  const toast = useToast();

  const adminCfg = useMemo(() => settings?.videoGen || {}, [settings]);
  // Per-provider on/off toggles. Video gen is Replicate-only today,
  // so this is effectively a single switch — admin can take video
  // generation offline without touching the Replicate token.
  const providerToggles = useMemo(() => {
    const raw = settings?.videoGenProviders || {};
    return { replicate: raw.replicate !== false };
  }, [settings]);
  const disabledProviders = useMemo(() => {
    const out = new Set();
    if (!providerToggles.replicate) out.add('replicate');
    return out;
  }, [providerToggles]);
  const replicateDisabled = !providerToggles.replicate;
  const allowedModelIds = useMemo(() => new Set(VIDEO_GEN_MODELS.map((m) => m.id)), []);
  const failoverChain = useMemo(() => {
    const list = Array.isArray(adminCfg.failoverChain) && adminCfg.failoverChain.length
      ? adminCfg.failoverChain
      : VIDEO_GEN_MODELS.map((m) => m.id);
    // Every video model routes through Replicate today, so disabling
    // the Replicate provider empties the chain. The runner surfaces
    // a friendly admin-disabled error in that case.
    if (replicateDisabled) return [];
    return list.filter((id) => allowedModelIds.has(id));
  }, [adminCfg, allowedModelIds, replicateDisabled]);
  const maxBulkPrompts = Number(adminCfg.maxBulkPrompts) || 10;
  const maxConcurrent = Math.max(1, Math.min(3, Number(adminCfg.maxConcurrent) || 1));

  const userIsPremium = isPremium(userDoc) || gate.isAdmin;
  const hasUserReplicateToken = !!(userDoc?.replicateToken && String(userDoc.replicateToken).trim());

  // --- UI state -----------------------------------------------------------
  const [source, setSource] = useState(() => readStored(STORAGE.source, 't2v')); // 't2v' | 'i2v'
  const [batch, setBatch]   = useState('single'); // 'single' | 'bulk'
  const [prompt, setPrompt] = useState('');
  const [bulkPrompts, setBulkPrompts] = useState([]);
  const [bulkSourceName, setBulkSourceName] = useState('');

  // Image-to-video starting frame (shared across single + bulk so we
  // can drop one keyframe and apply many motion prompts to it).
  const [startImageFile, setStartImageFile] = useState(null);
  const [startImageUrl, setStartImageUrl] = useState(''); // data URI
  const [startImagePreview, setStartImagePreview] = useState(''); // object URL for <img>

  const [model, setModel] = useState(() => {
    const stored = readStored(STORAGE.model, '');
    if (stored && allowedModelIds.has(stored)) return stored;
    return adminCfg.defaultModel || 'minimax/hailuo-02';
  });
  const [aspectRatio, setAspectRatio] = useState(() => readStored(STORAGE.aspectRatio, '16:9'));
  const [duration, setDuration] = useState(() => Number(readStored(STORAGE.duration, '6')) || 6);
  const [resolution, setResolution] = useState(() => readStored(STORAGE.resolution, '720p'));
  const [autoFailover, setAutoFailover] = useState(() => readStored(STORAGE.failover, 'true') === 'true');
  const [showSettings, setShowSettings] = useState(true);

  const [cards, setCards] = useState([]);
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => { writeStored(STORAGE.model, model); }, [model]);
  useEffect(() => { writeStored(STORAGE.aspectRatio, aspectRatio); }, [aspectRatio]);
  useEffect(() => { writeStored(STORAGE.duration, duration); }, [duration]);
  useEffect(() => { writeStored(STORAGE.resolution, resolution); }, [resolution]);
  useEffect(() => { writeStored(STORAGE.failover, autoFailover); }, [autoFailover]);
  useEffect(() => { writeStored(STORAGE.source, source); }, [source]);

  const selectedModel = useMemo(() => findVideoModel(model) || VIDEO_GEN_MODELS[0], [model]);

  // Coerce settings to whatever the active model supports.
  useEffect(() => {
    if (!selectedModel) return;
    if (!selectedModel.aspects.includes(aspectRatio)) setAspectRatio(selectedModel.aspects[0]);
  }, [selectedModel, aspectRatio]);
  useEffect(() => {
    if (!selectedModel) return;
    if (!selectedModel.durations.includes(duration)) setDuration(selectedModel.durations[0]);
  }, [selectedModel, duration]);
  useEffect(() => {
    if (!selectedModel) return;
    if (!selectedModel.resolutions.includes(resolution)) setResolution(selectedModel.resolutions[0]);
  }, [selectedModel, resolution]);
  // If the picked model doesn't support the active source mode, flip
  // it to the supported one rather than silently failing on submit.
  useEffect(() => {
    if (!selectedModel) return;
    if (source === 't2v' && !selectedModel.supportsText) setSource('i2v');
    if (source === 'i2v' && !selectedModel.supportsImage) setSource('t2v');
  }, [selectedModel, source]);

  // --- Image upload -------------------------------------------------------
  const imageInputRef = useRef(null);
  const onPickImage = useCallback(() => imageInputRef.current?.click(), []);
  const onImageFile = useCallback(async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please pick a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error('Image is too large (8 MB max).');
      return;
    }
    try {
      const dataUri = await fileToDataUri(file);
      // free old object URL if any
      if (startImagePreview) URL.revokeObjectURL(startImagePreview);
      setStartImageFile(file);
      setStartImageUrl(dataUri);
      setStartImagePreview(URL.createObjectURL(file));
    } catch (err) {
      toast.error(err?.message || 'Could not read the image.');
    }
  }, [toast, startImagePreview]);
  const onImageInputChange = useCallback((e) => {
    const f = e.target.files?.[0];
    if (f) onImageFile(f);
    e.target.value = '';
  }, [onImageFile]);
  const onClearImage = useCallback(() => {
    if (startImagePreview) URL.revokeObjectURL(startImagePreview);
    setStartImageFile(null);
    setStartImageUrl('');
    setStartImagePreview('');
  }, [startImagePreview]);
  // Cleanup object URLs on unmount.
  useEffect(() => () => {
    if (startImagePreview) URL.revokeObjectURL(startImagePreview);
  }, [startImagePreview]);

  // --- Bulk TXT upload ---------------------------------------------------
  const fileInputRef = useRef(null);
  const onPickBulk = useCallback(() => fileInputRef.current?.click(), []);
  const onBulkFile = useCallback(async (file) => {
    if (!file) return;
    if (!/\.txt$/i.test(file.name) && file.type !== 'text/plain') {
      toast.error('Please pick a .txt file with one prompt per line.');
      return;
    }
    if (file.size > 200 * 1024) {
      toast.error('TXT file is too large (200 KB max).');
      return;
    }
    const text = await file.text();
    const lines = text.split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && l.length <= 1500);
    if (!lines.length) {
      toast.warn('TXT file had no valid prompt lines.');
      return;
    }
    if (lines.length > maxBulkPrompts) {
      toast.warn(`File has ${lines.length} prompts — only the first ${maxBulkPrompts} will be queued.`);
    }
    setBulkPrompts(lines.slice(0, maxBulkPrompts));
    setBulkSourceName(file.name);
  }, [maxBulkPrompts, toast]);
  const onBulkInputChange = useCallback((e) => {
    const f = e.target.files?.[0];
    if (f) onBulkFile(f);
    e.target.value = '';
  }, [onBulkFile]);

  // --- Generation runner -------------------------------------------------
  const concurrencyRef = useRef({ running: 0, queue: [] });
  const cancelMapRef = useRef(new Map());

  const updateCard = useCallback((id, patch) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const runCard = useCallback(async (card) => {
    const controller = new AbortController();
    cancelMapRef.current.set(card.id, controller);
    updateCard(card.id, { status: CARD_STATUS.RUNNING, progress: 2, error: null });

    const chain = autoFailover
      ? [card.model, ...failoverChain.filter((m) => m !== card.model && !isVideoModelInCooldown(m))]
      : [card.model];

    try {
      const result = await runVideoGen({
        prompt:      card.prompt,
        aspectRatio: card.aspectRatio,
        duration:    card.duration,
        resolution:  card.resolution,
        image:       card.image,
        seed:        card.seed,
        userToken:   userDoc?.replicateToken || '',
        modelChain:  chain,
        autoFailover,
        disabledProviders,
        onProgress:  (pct, msg, ctx) => {
          updateCard(card.id, {
            progress: pct,
            stage: msg,
            usedModel: ctx?.model || card.model,
          });
        },
        signal: controller.signal,
      });
      updateCard(card.id, {
        status: CARD_STATUS.DONE,
        progress: 100,
        urls: result.urls,
        usedModel: result.model,
        attempts: result.attempts,
        usedUserToken: !!result.usedUserToken,
      });
      // Skip the credit charge when the user supplied their own
      // Replicate token — Replicate billed their account, not ours.
      if (!result.usedUserToken) {
        gate.charge({ prompt: card.prompt, model: result.model }).catch(() => {});
      }
      if (currentUser?.uid) {
        logUsage({
          uid: currentUser.uid,
          email: currentUser.email,
          tool: 'videoGen',
          provider: providerFromVideoModelId(result.model),
          model: result.model,
          credits: result.usedUserToken || gate.isAdmin ? 0 : gate.cost,
          count: Array.isArray(result.urls) ? result.urls.length : 1,
          status: 'success',
        });
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        updateCard(card.id, { status: CARD_STATUS.FAILED, error: 'Cancelled.' });
      } else {
        updateCard(card.id, {
          status: CARD_STATUS.FAILED,
          error: err?.message || 'Generation failed.',
        });
        if (currentUser?.uid) {
          logUsage({
            uid: currentUser.uid,
            email: currentUser.email,
            tool: 'videoGen',
            provider: providerFromVideoModelId(card.model),
            model: card.model,
            credits: 0,
            count: 1,
            status: 'fail',
            errorReason: err?.message,
          });
        }
      }
    } finally {
      cancelMapRef.current.delete(card.id);
      concurrencyRef.current.running -= 1;
      pumpQueueRef.current?.();
    }
  }, [autoFailover, failoverChain, gate, updateCard, userDoc?.replicateToken, disabledProviders, currentUser]);

  const pumpQueueRef = useRef(null);
  pumpQueueRef.current = () => {
    const ctx = concurrencyRef.current;
    while (ctx.running < maxConcurrent && ctx.queue.length) {
      const next = ctx.queue.shift();
      ctx.running += 1;
      runCard(next);
    }
  };

  const enqueueCards = useCallback((newCards) => {
    setCards((prev) => [...newCards, ...prev]);
    concurrencyRef.current.queue.push(...newCards);
    pumpQueueRef.current?.();
  }, []);

  // --- Public actions -----------------------------------------------------
  function preflightCheck(promptCount = 1) {
    if (!gate.allowed) {
      if (gate.reason === 'sign-in-required') { setShowAuth(true); return false; }
      toast.error(`Cannot generate: ${gate.reason}.`);
      return false;
    }
    // BYOK runs are billed by Replicate on the user's own account,
    // so we skip the site-credit balance check entirely.
    const totalCost = gate.cost * promptCount;
    if (!hasUserReplicateToken && gate.cost > 0 && !gate.isAdmin && (gate.credits < totalCost)) {
      toast.error(`Need ${totalCost} credits — you have ${gate.credits}.`);
      return false;
    }
    if (selectedModel?.accessLevel === 'premium' && !userIsPremium) {
      toast.error('That model is premium-only. Upgrade your plan or pick a free model.');
      return false;
    }
    if (source === 'i2v' && !startImageUrl) {
      toast.error('Image-to-video needs a starting image — drop one above.');
      return false;
    }
    if (source === 't2v' && !selectedModel?.supportsText) {
      toast.error(`${selectedModel?.label || 'This model'} only supports image-to-video.`);
      return false;
    }
    if (source === 'i2v' && !selectedModel?.supportsImage) {
      toast.error(`${selectedModel?.label || 'This model'} only supports text-to-video.`);
      return false;
    }
    return true;
  }

  const makeCard = useCallback((p) => ({
    id: genCardId(),
    prompt: p,
    model,
    aspectRatio,
    duration,
    resolution,
    image: source === 'i2v' ? startImageUrl : undefined,
    seed: undefined,
    status: CARD_STATUS.QUEUED,
    progress: 0,
    stage: 'Queued',
    urls: [],
    error: null,
    usedModel: model,
    createdAt: Date.now(),
  }), [model, aspectRatio, duration, resolution, source, startImageUrl]);

  const onGenerateSingle = useCallback(() => {
    const trimmed = prompt.trim();
    if (!trimmed) { toast.error('Prompt is required.'); return; }
    if (trimmed.length > 1500) { toast.error('Prompt is too long (1500 char max).'); return; }
    if (!preflightCheck(1)) return;
    enqueueCards([makeCard(trimmed)]);
  }, [prompt, enqueueCards, makeCard]); // eslint-disable-line react-hooks/exhaustive-deps

  const onGenerateBulk = useCallback(() => {
    if (!bulkPrompts.length) { toast.error('Upload a TXT file first.'); return; }
    if (!preflightCheck(bulkPrompts.length)) return;
    const newCards = bulkPrompts.map((p) => makeCard(p));
    enqueueCards(newCards);
    toast.success(`Queued ${newCards.length} videos.`);
  }, [bulkPrompts, enqueueCards, makeCard]); // eslint-disable-line react-hooks/exhaustive-deps

  const onRegenerate = useCallback((card) => {
    if (!preflightCheck(1)) return;
    const newCard = {
      ...card,
      id: genCardId(),
      seed: Math.floor(Math.random() * 1e9),
      status: CARD_STATUS.QUEUED,
      progress: 0,
      stage: 'Queued',
      urls: [],
      error: null,
    };
    enqueueCards([newCard]);
  }, [enqueueCards]); // eslint-disable-line react-hooks/exhaustive-deps

  const onCancelCard = useCallback((card) => {
    const ctrl = cancelMapRef.current.get(card.id);
    if (ctrl) ctrl.abort();
    concurrencyRef.current.queue = concurrencyRef.current.queue.filter((c) => c.id !== card.id);
    if (card.status === CARD_STATUS.QUEUED) {
      updateCard(card.id, { status: CARD_STATUS.FAILED, error: 'Cancelled.' });
    }
  }, [updateCard]);

  const onRemoveCard = useCallback((id) => {
    setCards((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const onClearAll = useCallback(() => {
    for (const ctrl of cancelMapRef.current.values()) {
      try { ctrl.abort(); } catch { /* ignore */ }
    }
    cancelMapRef.current.clear();
    concurrencyRef.current.queue = [];
    concurrencyRef.current.running = 0;
    setCards([]);
  }, []);

  const onResetCooldowns = useCallback(() => {
    clearVideoCooldowns();
    toast.info('Model cooldowns cleared.');
  }, [toast]);

  // --- Bulk download -----------------------------------------------------
  const [zipping, setZipping] = useState(false);
  const onBulkDownload = useCallback(async () => {
    const completed = cards.filter((c) => c.status === CARD_STATUS.DONE && c.urls?.length);
    if (!completed.length) { toast.warn('Nothing to download yet.'); return; }
    try {
      setZipping(true);
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      let i = 0;
      for (const card of completed) {
        for (let j = 0; j < card.urls.length; j += 1) {
          i += 1;
          // eslint-disable-next-line no-await-in-loop
          const blob = await downloadVideoBlob(card.urls[j]);
          const suffix = card.urls.length > 1 ? `-${j + 1}` : '';
          zip.file(`${safeFilenameFromPrompt(card.prompt, i)}${suffix}.mp4`, blob);
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `csvtree-videos-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(`Bulk download failed: ${err?.message || err}`);
    } finally {
      setZipping(false);
    }
  }, [cards, toast]);

  useEffect(() => () => {
    for (const ctrl of cancelMapRef.current.values()) {
      try { ctrl.abort(); } catch { /* ignore */ }
    }
  }, []);

  const onDownloadCard = useCallback(async (card, urlIndex = 0) => {
    const url = card.urls?.[urlIndex];
    if (!url) return;
    try {
      const blob = await downloadVideoBlob(url);
      const suffix = card.urls.length > 1 ? `-${urlIndex + 1}` : '';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${safeFilenameFromPrompt(card.prompt, 1)}${suffix}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);
    } catch (err) {
      toast.error(`Download failed: ${err?.message || err}`);
    }
  }, [toast]);

  const completedCount = cards.filter((c) => c.status === CARD_STATUS.DONE).length;
  const runningCount = cards.filter((c) => c.status === CARD_STATUS.RUNNING || c.status === CARD_STATUS.QUEUED).length;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(seo || { title: TOOL_LABEL })} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[220px]">
        <div className="max-w-[1280px] mx-auto px-3 md:px-5 py-6">
          <div className="mb-4 flex items-center justify-between flex-wrap gap-2">
            <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs transition-colors">
              <ArrowLeft size={14} /> Back to Generator
            </Link>
            {hasUserReplicateToken ? (
              <Link
                to="/settings"
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 hover:opacity-90 transition-opacity"
                title="Replicate runs are billed to your own token — no site credits charged"
              >
                <Sparkles size={12} /> BYOK · Free
              </Link>
            ) : (
              <CreditCostBadge cost={gate.cost} />
            )}
          </div>

          <div className="mb-4">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight flex items-center gap-2">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-orange-600 text-white flex items-center justify-center shadow">
                <Film size={18} />
              </span>
              {TOOL_LABEL}
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Multi-provider text-to-video and image-to-video. Single + bulk, automatic failover, bulk ZIP download.
            </p>
          </div>

          {!gate.allowed && (
            <ToolGateBanner gate={gate} toolLabel={TOOL_LABEL} onSignIn={() => setShowAuth(true)} />
          )}

          {gate.allowed && (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
              <div className="space-y-4 min-w-0">
                <SourceModeRow source={source} setSource={setSource} selectedModel={selectedModel} />

                {source === 'i2v' && (
                  <ImageDropzone
                    imageInputRef={imageInputRef}
                    onPickImage={onPickImage}
                    onImageInputChange={onImageInputChange}
                    onClearImage={onClearImage}
                    startImagePreview={startImagePreview}
                    startImageFile={startImageFile}
                  />
                )}

                <ModeAndPrompt
                  batch={batch}
                  setBatch={setBatch}
                  prompt={prompt}
                  setPrompt={setPrompt}
                  bulkPrompts={bulkPrompts}
                  bulkSourceName={bulkSourceName}
                  onPickBulk={onPickBulk}
                  onClearBulk={() => { setBulkPrompts([]); setBulkSourceName(''); }}
                  onGenerateSingle={onGenerateSingle}
                  onGenerateBulk={onGenerateBulk}
                  fileInputRef={fileInputRef}
                  onBulkInputChange={onBulkInputChange}
                  cost={gate.cost}
                  byok={hasUserReplicateToken}
                  runningCount={runningCount}
                  maxBulkPrompts={maxBulkPrompts}
                />

                <CardsGrid
                  cards={cards}
                  onCancelCard={onCancelCard}
                  onRegenerate={onRegenerate}
                  onRemoveCard={onRemoveCard}
                  onDownloadCard={onDownloadCard}
                  onClearAll={onClearAll}
                  onBulkDownload={onBulkDownload}
                  zipping={zipping}
                  completedCount={completedCount}
                />
              </div>

              <SettingsPanel
                show={showSettings}
                onToggle={() => setShowSettings((v) => !v)}
                selectedModel={selectedModel}
                model={model}
                setModel={setModel}
                userIsPremium={userIsPremium}
                aspectRatio={aspectRatio}
                setAspectRatio={setAspectRatio}
                duration={duration}
                setDuration={setDuration}
                resolution={resolution}
                setResolution={setResolution}
                autoFailover={autoFailover}
                setAutoFailover={setAutoFailover}
                onResetCooldowns={onResetCooldowns}
              />
            </div>
          )}
        </div>
      </main>

      <Footer />
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function SourceModeRow({ source, setSource, selectedModel }) {
  const t2vDisabled = !selectedModel?.supportsText;
  const i2vDisabled = !selectedModel?.supportsImage;
  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-3 shadow-sm flex items-center gap-2">
      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mr-1">Source</span>
      <button
        type="button"
        onClick={() => !t2vDisabled && setSource('t2v')}
        disabled={t2vDisabled}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${
          source === 't2v'
            ? 'bg-rose-500 text-white shadow'
            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
        } ${t2vDisabled ? 'opacity-40 cursor-not-allowed' : ''}`}
      >
        <Type size={12} /> Text → Video
      </button>
      <button
        type="button"
        onClick={() => !i2vDisabled && setSource('i2v')}
        disabled={i2vDisabled}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${
          source === 'i2v'
            ? 'bg-rose-500 text-white shadow'
            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
        } ${i2vDisabled ? 'opacity-40 cursor-not-allowed' : ''}`}
      >
        <ImageIcon size={12} /> Image → Video
      </button>
    </div>
  );
}

function ImageDropzone({
  imageInputRef, onPickImage, onImageInputChange, onClearImage,
  startImagePreview, startImageFile,
}) {
  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4 shadow-sm">
      <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
        Starting frame
      </span>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={onImageInputChange}
        className="hidden"
      />
      {!startImagePreview ? (
        <button
          type="button"
          onClick={onPickImage}
          className="w-full flex flex-col items-center justify-center gap-2 px-4 py-8 rounded-xl border-2 border-dashed border-gray-300 dark:border-gray-700 hover:border-rose-400 dark:hover:border-rose-500 bg-gray-50 dark:bg-gray-950 text-gray-600 dark:text-gray-300 transition-colors"
        >
          <Upload size={20} />
          <span className="text-xs font-semibold">Drop an image or click to pick</span>
          <span className="text-[10px] text-gray-500 dark:text-gray-400">JPG / PNG / WebP · 8 MB max · used as the first frame</span>
        </button>
      ) : (
        <div className="flex items-center gap-3">
          <img
            src={startImagePreview}
            alt="Starting frame"
            className="w-24 h-24 rounded-xl object-cover border border-gray-200 dark:border-gray-800"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-gray-700 dark:text-gray-200 truncate">{startImageFile?.name || 'image'}</p>
            <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
              {startImageFile ? `${(startImageFile.size / 1024).toFixed(0)} KB` : ''}
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={onPickImage}
                className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-semibold transition-colors"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={onClearImage}
                className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-900/20 text-gray-700 dark:text-gray-200 hover:text-red-600 dark:hover:text-red-400 text-[11px] font-semibold transition-colors"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ModeAndPrompt({
  batch, setBatch, prompt, setPrompt, bulkPrompts, bulkSourceName,
  onPickBulk, onClearBulk, onGenerateSingle, onGenerateBulk,
  fileInputRef, onBulkInputChange, cost, byok, runningCount, maxBulkPrompts,
}) {
  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <button
          type="button"
          onClick={() => setBatch('single')}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${
            batch === 'single'
              ? 'bg-rose-500 text-white shadow'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
          }`}
        >
          Single
        </button>
        <button
          type="button"
          onClick={() => setBatch('bulk')}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${
            batch === 'bulk'
              ? 'bg-rose-500 text-white shadow'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
          }`}
        >
          Bulk (TXT)
        </button>
        <span className="ml-auto text-[10px] text-gray-400 dark:text-gray-500">
          {runningCount > 0 ? `${runningCount} running` : 'Idle'}
        </span>
      </div>

      {batch === 'single' && (
        <div className="space-y-3">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                onGenerateSingle();
              }
            }}
            placeholder="Describe the motion — eg. 'a steady drone shot circling a snowy mountain peak at golden hour, cinematic, 24fps'"
            maxLength={1500}
            className="w-full min-h-[120px] px-3 py-2 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 rounded-xl text-xs leading-relaxed focus:outline-none focus:border-rose-500 transition-all resize-y"
          />
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[10px] text-gray-500 dark:text-gray-400">
              {prompt.length}/1500 — Tip: ⌘/Ctrl + Enter to generate
            </span>
            <button
              type="button"
              onClick={onGenerateSingle}
              disabled={!prompt.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-br from-rose-500 to-orange-600 hover:from-rose-600 hover:to-orange-700 disabled:from-gray-300 disabled:to-gray-400 disabled:dark:from-gray-700 disabled:dark:to-gray-800 disabled:cursor-not-allowed text-white text-xs font-bold tracking-wide shadow transition-all"
            >
              <Sparkles size={14} /> Generate · {byok ? 'Free' : `${cost} cr`}
            </button>
          </div>
        </div>
      )}

      {batch === 'bulk' && (
        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,text/plain"
            onChange={onBulkInputChange}
            className="hidden"
          />
          {!bulkPrompts.length && (
            <button
              type="button"
              onClick={onPickBulk}
              className="w-full flex flex-col items-center justify-center gap-2 px-4 py-8 rounded-xl border-2 border-dashed border-gray-300 dark:border-gray-700 hover:border-rose-400 dark:hover:border-rose-500 bg-gray-50 dark:bg-gray-950 text-gray-600 dark:text-gray-300 transition-colors"
            >
              <Upload size={20} />
              <span className="text-xs font-semibold">Drop a .txt file or click to pick</span>
              <span className="text-[10px] text-gray-500 dark:text-gray-400">One prompt per line · max {maxBulkPrompts} prompts</span>
            </button>
          )}
          {bulkPrompts.length > 0 && (
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-200">
                  <FileText size={14} />
                  {bulkSourceName || 'Pasted'}
                  <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                    {bulkPrompts.length} prompt{bulkPrompts.length === 1 ? '' : 's'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClearBulk}
                  className="p-1 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  title="Clear"
                >
                  <X size={14} />
                </button>
              </div>
              <ul className="text-[11px] text-gray-600 dark:text-gray-400 space-y-1 max-h-40 overflow-y-auto">
                {bulkPrompts.slice(0, 12).map((p, i) => (
                  <li key={i} className="truncate">{i + 1}. {p}</li>
                ))}
                {bulkPrompts.length > 12 && (
                  <li className="text-gray-400 dark:text-gray-500">…and {bulkPrompts.length - 12} more</li>
                )}
              </ul>
            </div>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onPickBulk}
              className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-semibold transition-colors"
            >
              {bulkPrompts.length ? 'Replace file' : 'Pick file'}
            </button>
            <button
              type="button"
              onClick={onGenerateBulk}
              disabled={!bulkPrompts.length}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-br from-rose-500 to-orange-600 hover:from-rose-600 hover:to-orange-700 disabled:from-gray-300 disabled:to-gray-400 disabled:dark:from-gray-700 disabled:dark:to-gray-800 disabled:cursor-not-allowed text-white text-xs font-bold tracking-wide shadow transition-all"
            >
              <Sparkles size={14} /> Generate {bulkPrompts.length || ''} · {byok ? 'Free' : `${cost * (bulkPrompts.length || 0)} cr`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SettingsPanel({
  show, onToggle,
  selectedModel,
  model, setModel,
  userIsPremium,
  aspectRatio, setAspectRatio,
  duration, setDuration,
  resolution, setResolution,
  autoFailover, setAutoFailover,
  onResetCooldowns,
}) {
  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 shadow-sm">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-2 px-4 py-3 border-b border-gray-100 dark:border-gray-800 lg:border-b-0 lg:border-none"
      >
        <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Settings
        </span>
        <span className="text-gray-400">{show ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
      </button>

      {show && (
        <div className="p-4 space-y-4 border-t border-gray-100 dark:border-gray-800 lg:border-t-0">
          {/* Model */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
              Model
            </label>
            <div className="space-y-1">
              {VIDEO_GEN_MODELS.map((m) => {
                const cooldown = isVideoModelInCooldown(m.id);
                const locked = m.accessLevel === 'premium' && !userIsPremium;
                const active = model === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => !locked && setModel(m.id)}
                    disabled={locked}
                    className={`w-full text-left px-2.5 py-2 rounded-lg border text-[11px] transition-all ${
                      active
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-900/20 text-rose-800 dark:text-rose-200'
                        : 'border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/70'
                    } ${locked ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate flex items-center gap-1">
                        {m.label}
                        {m.accessLevel === 'premium' && (
                          <Crown size={10} className="text-amber-500 flex-shrink-0" />
                        )}
                      </span>
                      <span className="flex items-center gap-1 text-[9px]">
                        {m.supportsText && (
                          <span className="px-1 rounded bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-400 font-bold uppercase">T</span>
                        )}
                        {m.supportsImage && (
                          <span className="px-1 rounded bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-400 font-bold uppercase">I</span>
                        )}
                        {cooldown && (
                          <span className="text-amber-600 dark:text-amber-400 font-bold uppercase">cooling</span>
                        )}
                      </span>
                    </div>
                    <span className="block mt-0.5 text-gray-500 dark:text-gray-400 text-[10px] leading-snug">{m.blurb}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
              Aspect ratio
            </label>
            <div className="grid grid-cols-5 gap-1">
              {VIDEO_ASPECT_RATIOS.map((r) => {
                const supported = selectedModel?.aspects.includes(r.id);
                const active = aspectRatio === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={!supported}
                    onClick={() => setAspectRatio(r.id)}
                    title={supported ? r.blurb : `Not supported by ${selectedModel?.label || 'this model'}`}
                    className={`px-1 py-1.5 rounded text-[10px] font-bold transition-all ${
                      active
                        ? 'bg-rose-500 text-white'
                        : supported
                          ? 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                          : 'bg-gray-50 dark:bg-gray-900 text-gray-300 dark:text-gray-700 cursor-not-allowed'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Duration */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
              Duration
            </label>
            <div className="grid grid-cols-4 gap-1">
              {VIDEO_DURATIONS.map((d) => {
                const supported = selectedModel?.durations.includes(d.id);
                const active = duration === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    disabled={!supported}
                    onClick={() => setDuration(d.id)}
                    className={`py-1.5 rounded text-[11px] font-bold transition-all ${
                      active
                        ? 'bg-rose-500 text-white'
                        : supported
                          ? 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                          : 'bg-gray-50 dark:bg-gray-900 text-gray-300 dark:text-gray-700 cursor-not-allowed'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resolution */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
              Resolution
            </label>
            <div className="grid grid-cols-4 gap-1">
              {VIDEO_RESOLUTIONS.map((r) => {
                const supported = selectedModel?.resolutions.includes(r.id);
                const active = resolution === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={!supported}
                    onClick={() => setResolution(r.id)}
                    title={supported ? r.blurb : `Not supported by ${selectedModel?.label || 'this model'}`}
                    className={`py-1.5 rounded text-[10px] font-bold transition-all ${
                      active
                        ? 'bg-rose-500 text-white'
                        : supported
                          ? 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                          : 'bg-gray-50 dark:bg-gray-900 text-gray-300 dark:text-gray-700 cursor-not-allowed'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto-failover */}
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[11px] font-semibold text-gray-700 dark:text-gray-200">
              Auto-failover<br />
              <span className="text-[10px] font-normal text-gray-500 dark:text-gray-400">Try a backup model if the primary errors.</span>
            </span>
            <input
              type="checkbox"
              checked={autoFailover}
              onChange={(e) => setAutoFailover(e.target.checked)}
              className="w-9 h-5 appearance-none rounded-full bg-gray-300 dark:bg-gray-700 checked:bg-rose-500 transition-colors relative cursor-pointer
                         before:content-[''] before:absolute before:top-0.5 before:left-0.5 before:w-4 before:h-4 before:bg-white before:rounded-full before:transition-transform
                         checked:before:translate-x-4"
            />
          </label>

          <button
            type="button"
            onClick={onResetCooldowns}
            className="w-full text-[10px] text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 underline transition-colors"
          >
            Reset model cooldowns
          </button>
        </div>
      )}
    </div>
  );
}

function CardsGrid({
  cards, onCancelCard, onRegenerate, onRemoveCard, onDownloadCard,
  onClearAll, onBulkDownload, zipping, completedCount,
}) {
  if (!cards.length) {
    return (
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-800 p-12 text-center">
        <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-rose-100 to-orange-100 dark:from-rose-900/30 dark:to-orange-900/30 flex items-center justify-center">
          <Film size={20} className="text-rose-600 dark:text-rose-400" />
        </div>
        <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">No videos yet</p>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
          Type a motion prompt above (or upload a TXT file with one prompt per line) and hit Generate.
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Results <span className="text-gray-400 dark:text-gray-600 normal-case">({cards.length})</span>
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBulkDownload}
            disabled={!completedCount || zipping}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 disabled:bg-gray-200 disabled:text-gray-500 disabled:dark:bg-gray-800 disabled:dark:text-gray-500 text-white text-[11px] font-bold uppercase tracking-wider transition-colors disabled:cursor-not-allowed"
          >
            {zipping ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
            Bulk download {completedCount ? `(${completedCount})` : ''}
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-red-50 dark:hover:bg-red-900/20 text-gray-700 dark:text-gray-300 hover:text-red-600 dark:hover:text-red-400 text-[11px] font-bold uppercase tracking-wider transition-colors"
          >
            <Trash2 size={12} /> Clear
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {cards.map((card) => (
          <Card
            key={card.id}
            card={card}
            onCancel={() => onCancelCard(card)}
            onRegenerate={() => onRegenerate(card)}
            onRemove={() => onRemoveCard(card.id)}
            onDownload={(idx) => onDownloadCard(card, idx)}
          />
        ))}
      </div>
    </div>
  );
}

function Card({ card, onCancel, onRegenerate, onRemove, onDownload }) {
  const isRunning = card.status === CARD_STATUS.RUNNING || card.status === CARD_STATUS.QUEUED;
  const isDone = card.status === CARD_STATUS.DONE;
  const isFailed = card.status === CARD_STATUS.FAILED;
  // Only show the "Backup" badge when failover actually delivered a
  // result. On a failed card the orange badge next to the red "Failed"
  // message is misleading — the backup didn't help.
  const failoverUsed = card.usedModel && card.usedModel !== card.model && isDone;

  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 overflow-hidden flex flex-col group">
      <div className="aspect-video relative bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-900 dark:to-gray-950">
        {isRunning && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 dark:text-gray-500">
            <Loader2 size={20} className="animate-spin mb-2" />
            <span className="text-[10px] font-bold">{card.progress}%</span>
            <span className="text-[10px] text-gray-400 mt-0.5">{card.stage}</span>
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-200 dark:bg-gray-800">
              <div
                className="h-full bg-gradient-to-r from-rose-500 to-orange-600 transition-all duration-500"
                style={{ width: `${card.progress}%` }}
              />
            </div>
          </div>
        )}
        {isDone && card.urls?.length > 0 && (
          <video
            src={card.urls[0]}
            className="absolute inset-0 w-full h-full object-cover bg-black"
            controls
            preload="metadata"
            playsInline
            loop
          />
        )}
        {isFailed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-red-500 px-3 text-center">
            <AlertTriangle size={20} className="mb-1" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Failed</span>
            <span className="text-[10px] text-red-400 mt-1 line-clamp-3">{card.error}</span>
          </div>
        )}

        <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10">
          {failoverUsed && (
            <span title={`Backup model: ${card.usedModel}`} className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase tracking-wider">
              Backup
            </span>
          )}
          {isRunning && (
            <button
              type="button"
              onClick={onCancel}
              className="p-1 rounded bg-white/90 dark:bg-gray-900/90 text-gray-500 hover:text-red-600 transition-colors shadow-sm"
              title="Cancel"
            >
              <X size={11} />
            </button>
          )}
          {!isRunning && (
            <button
              type="button"
              onClick={onRemove}
              className="p-1 rounded bg-white/90 dark:bg-gray-900/90 text-gray-500 hover:text-red-600 transition-colors shadow-sm opacity-0 group-hover:opacity-100"
              title="Remove from grid"
            >
              <X size={11} />
            </button>
          )}
        </div>

        {isDone && (
          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-green-500/90 text-white text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 z-10">
            <CheckCircle2 size={9} /> Done
          </span>
        )}
      </div>

      <div className="p-2.5 flex flex-col gap-2 flex-1">
        <p className="text-[11px] text-gray-600 dark:text-gray-300 line-clamp-2 leading-snug" title={card.prompt}>
          {card.prompt}
        </p>
        <div className="flex items-center justify-between gap-1 mt-auto">
          <span className="text-[9px] text-gray-400 dark:text-gray-500 font-mono">
            {card.aspectRatio} · {card.duration}s · {card.resolution}
            {card.image ? ' · i2v' : ''}
          </span>
          {(isDone || isFailed) && (
            <div className="flex items-center gap-1">
              {isDone && (
                <button
                  type="button"
                  onClick={() => onDownload(0)}
                  className="p-1.5 rounded bg-gray-100 dark:bg-gray-800 hover:bg-rose-100 dark:hover:bg-rose-900/30 text-gray-600 dark:text-gray-300 hover:text-rose-700 dark:hover:text-rose-300 transition-colors"
                  title="Download"
                >
                  <Download size={11} />
                </button>
              )}
              <button
                type="button"
                onClick={onRegenerate}
                className="p-1.5 rounded bg-gray-100 dark:bg-gray-800 hover:bg-purple-100 dark:hover:bg-purple-900/30 text-gray-600 dark:text-gray-300 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
                title="Regenerate (charges again)"
              >
                <RefreshCw size={11} />
              </button>
              {isDone && card.urls?.[0] && (
                <a
                  href={card.urls[0]}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition-colors"
                  title="Open original"
                >
                  <ExternalLink size={11} />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
