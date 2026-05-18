// AI Image Generator — text-to-image tool with single + bulk modes,
// multi-provider support and automatic provider failover.
//
// Routes through the `/api/image-gen-proxy` Vercel serverless function
// (see api/image-gen-proxy.js) which forwards to Replicate using an
// admin-provisioned token. The browser never sees the token.
//
// UI structure:
//   - Header with credit cost badge + sign-in / upgrade banner
//   - Mode tab (Single / Bulk)
//   - Prompt composer (textarea OR TXT file dropzone)
//   - Settings panel (model, aspect ratio, format, variations,
//     transparent PNG toggle, auto-failover toggle)
//   - Card grid: each card shows live progress → preview → download /
//     regenerate / failed retry
//   - Bulk download button: zips all completed cards into a single file
//
// Cards are kept entirely in component state — no Firestore round
// trip for in-flight jobs. Once a card succeeds, a one-shot
// `recordHistory(...)` entry is fired-and-forgotten via `useToolGate`.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Wand2, Upload, Download, RefreshCw, Loader2, X, FileText,
  Sparkles, AlertTriangle, CheckCircle2, Trash2, Crown,
  ZoomIn, ChevronDown, ChevronUp, ExternalLink,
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
  IMAGE_GEN_MODELS,
  ASPECT_RATIOS,
  OUTPUT_FORMATS,
  findModel,
  runImageGen,
  downloadAsBlob,
  isModelInCooldown,
  clearCooldowns,
} from '../services/imageGen';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isPremium } from '../services/userService';
import { logUsage } from '../services/usageService';

const TOOL_KEY = 'imageGen';
const TOOL_LABEL = 'AI Image Generator';

// Persist user picks across reloads. Keep these short — the SettingsContext
// already round-trips admin defaults from Firestore on every mount.
const STORAGE = {
  model:       'csvtree_image_gen_model',
  aspectRatio: 'csvtree_image_gen_aspect',
  format:      'csvtree_image_gen_format',
  numOutputs:  'csvtree_image_gen_num_outputs',
  failover:    'csvtree_image_gen_failover',
  transparent: 'csvtree_image_gen_transparent',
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

// Compact unique id for cards / queue entries. Must be url-safe so we
// can use it as a download filename.
function genCardId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function safeFilenameFromPrompt(prompt, idx) {
  const base = String(prompt || 'image')
    .replace(/[^a-zA-Z0-9 _-]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48)
    .toLowerCase();
  return `${base || 'image'}-${idx}`;
}

// Mirror of the (private) `providerForModel` in services/imageGen.js so we
// can tag usage rows with the right provider name in the Reports tab.
function providerFromModelId(modelId) {
  if (typeof modelId !== 'string' || !modelId) return 'unknown';
  if (modelId.startsWith('openai:')) return 'openai';
  if (modelId.startsWith('gemini:')) return 'gemini';
  return 'replicate';
}

function extForFormat(format, transparent) {
  if (format === 'png-transparent' || transparent) return 'png';
  if (format === 'jpg') return 'jpg';
  if (format === 'webp') return 'webp';
  return 'png';
}

// ---------------------------------------------------------------------------
// Card model
//   Each card represents one prompt attempt. status transitions:
//     queued → running → done | failed
//   `urls` may contain multiple results when the model supports
//   `num_outputs > 1` (Flux). The card displays a small grid in that
//   case and the bulk download flattens them into separate files.
// ---------------------------------------------------------------------------

const CARD_STATUS = {
  QUEUED:  'queued',
  RUNNING: 'running',
  DONE:    'done',
  FAILED:  'failed',
};

export default function ToolImageGen() {
  const seo = getToolSeo(TOOL_KEY);
  const { settings } = useSiteSettings();
  const gate = useToolGate(TOOL_KEY);
  const { currentUser, userDoc } = useAuth();
  const toast = useToast();

  const adminCfg = useMemo(() => settings?.imageGen || {}, [settings]);
  // Per-provider on/off toggles from `settings/app.imageGenProviders`
  // (admin sets in /admin → Upscaler & Premium APIs). Anything not
  // explicitly set to `false` is treated as on so older deployments
  // and missing fields stay backwards-compatible.
  const providerToggles = useMemo(() => {
    const raw = settings?.imageGenProviders || {};
    return {
      replicate: raw.replicate !== false,
      openai:    raw.openai    !== false,
      gemini:    raw.gemini    !== false,
    };
  }, [settings]);
  const disabledProviders = useMemo(() => {
    const out = new Set();
    if (!providerToggles.replicate) out.add('replicate');
    if (!providerToggles.openai)    out.add('openai');
    if (!providerToggles.gemini)    out.add('gemini');
    return out;
  }, [providerToggles]);
  // The same provider-prefix routing the proxy uses, kept here so we
  // can grey out / hide models from switched-off providers in the
  // picker without crawling every catalog entry.
  const modelProvider = useCallback((id) => {
    if (typeof id !== 'string') return 'replicate';
    if (id.startsWith('openai:')) return 'openai';
    if (id.startsWith('gemini:')) return 'gemini';
    return 'replicate';
  }, []);
  const allowedModelIds = useMemo(() => new Set(IMAGE_GEN_MODELS.map((m) => m.id)), []);
  const failoverChain = useMemo(() => {
    const list = Array.isArray(adminCfg.failoverChain) && adminCfg.failoverChain.length
      ? adminCfg.failoverChain
      : IMAGE_GEN_MODELS.map((m) => m.id);
    return list
      .filter((id) => allowedModelIds.has(id))
      .filter((id) => !disabledProviders.has(modelProvider(id)));
  }, [adminCfg, allowedModelIds, disabledProviders, modelProvider]);
  // Models the picker shows. Disabled-provider models are stripped so
  // a Gemini-only deployment doesn't expose Replicate/OpenAI options.
  const visibleModels = useMemo(
    () => IMAGE_GEN_MODELS.filter((m) => !disabledProviders.has(modelProvider(m.id))),
    [disabledProviders, modelProvider],
  );
  const maxBulkPrompts = Number(adminCfg.maxBulkPrompts) || 50;
  const maxConcurrent = Math.max(1, Math.min(5, Number(adminCfg.maxConcurrent) || 3));

  const userIsPremium = isPremium(userDoc) || gate.isAdmin;

  // BYOK flags — one per provider. The proxy picks the right token
  // for each request based on the model id (`openai:*` → OpenAI,
  // `gemini:*` → Gemini, otherwise Replicate). When the user has
  // a token that matches the *currently selected* model, we treat
  // the run as free (the upstream provider bills their account).
  const userTokens = useMemo(
    () => ({
      replicate: userDoc?.replicateToken || '',
      openai: userDoc?.openaiToken || '',
      gemini: userDoc?.geminiToken || '',
    }),
    [userDoc?.replicateToken, userDoc?.openaiToken, userDoc?.geminiToken],
  );
  const hasUserReplicateToken = !!String(userTokens.replicate).trim();
  const hasUserOpenAIToken = !!String(userTokens.openai).trim();
  const hasUserGeminiToken = !!String(userTokens.gemini).trim();
  const modelHasMatchingByok = useCallback((modelId) => {
    if (typeof modelId !== 'string') return false;
    if (modelId.startsWith('openai:')) return hasUserOpenAIToken;
    if (modelId.startsWith('gemini:')) return hasUserGeminiToken;
    return hasUserReplicateToken;
  }, [hasUserReplicateToken, hasUserOpenAIToken, hasUserGeminiToken]);

  // ----------------------- UI state ----------------------------------------
  const [mode, setMode] = useState('single'); // 'single' | 'bulk'
  const [prompt, setPrompt] = useState('');
  const [bulkPrompts, setBulkPrompts] = useState([]);     // string[]
  const [bulkSourceName, setBulkSourceName] = useState('');

  const [model, setModel] = useState(() => {
    const stored = readStored(STORAGE.model, '');
    if (stored && allowedModelIds.has(stored)) return stored;
    return adminCfg.defaultModel || 'gemini:gemini-2.5-flash-image';
  });

  // If the admin has switched OFF the provider that owns the
  // currently selected model, snap to the first still-available
  // model. Without this the picker would show no active row at all.
  useEffect(() => {
    if (!disabledProviders.has(modelProvider(model))) return;
    const next = visibleModels[0]?.id;
    if (next && next !== model) setModel(next);
  }, [disabledProviders, modelProvider, visibleModels, model]);
  const [aspectRatio, setAspectRatio] = useState(() => readStored(STORAGE.aspectRatio, '1:1'));
  const [format, setFormat] = useState(() => readStored(STORAGE.format, 'jpg'));
  const [numOutputs, setNumOutputs] = useState(() => Math.max(1, Math.min(4, Number(readStored(STORAGE.numOutputs, '1')) || 1)));
  const [autoFailover, setAutoFailover] = useState(() => readStored(STORAGE.failover, 'true') === 'true');
  const [transparent, setTransparent] = useState(() => readStored(STORAGE.transparent, 'false') === 'true');
  const [showSettings, setShowSettings] = useState(true);

  const [cards, setCards] = useState([]); // newest first
  const [showAuth, setShowAuth] = useState(false);

  // Persist setting changes
  useEffect(() => { writeStored(STORAGE.model, model); }, [model]);
  useEffect(() => { writeStored(STORAGE.aspectRatio, aspectRatio); }, [aspectRatio]);
  useEffect(() => { writeStored(STORAGE.format, format); }, [format]);
  useEffect(() => { writeStored(STORAGE.numOutputs, numOutputs); }, [numOutputs]);
  useEffect(() => { writeStored(STORAGE.failover, autoFailover); }, [autoFailover]);
  useEffect(() => { writeStored(STORAGE.transparent, transparent); }, [transparent]);

  const selectedModel = useMemo(() => findModel(model) || IMAGE_GEN_MODELS[0], [model]);

  // When the user picks a model that doesn't support the current
  // aspect/format, coerce to the nearest supported value automatically
  // so we never submit an invalid combo.
  useEffect(() => {
    if (selectedModel && !selectedModel.aspects.includes(aspectRatio)) {
      setAspectRatio(selectedModel.aspects[0]);
    }
  }, [selectedModel, aspectRatio]);
  useEffect(() => {
    if (!selectedModel) return;
    const rawFmt = format === 'png-transparent' ? 'png' : format;
    if (!selectedModel.formats.includes(rawFmt)) {
      const fallback = selectedModel.formats[0] || 'jpg';
      setFormat(fallback);
    }
    if (!selectedModel.transparentPng && transparent) {
      setTransparent(false);
    }
  }, [selectedModel, format, transparent]);
  useEffect(() => {
    if (!selectedModel) return;
    if (numOutputs > selectedModel.maxOutputs) setNumOutputs(selectedModel.maxOutputs);
  }, [selectedModel, numOutputs]);

  // ----------------------- Bulk TXT upload --------------------------------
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

  // ----------------------- Generation runner ------------------------------
  const concurrencyRef = useRef({ running: 0, queue: [] });
  const cancelMapRef = useRef(new Map()); // cardId → AbortController

  // Keep `cards` mutations small — pure setState patches by id.
  const updateCard = useCallback((id, patch) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const runCard = useCallback(async (card) => {
    const controller = new AbortController();
    cancelMapRef.current.set(card.id, controller);

    updateCard(card.id, { status: CARD_STATUS.RUNNING, progress: 2, error: null });

    // Build the model chain: primary first, then the failover list with
    // primary stripped + cooldowns stripped.
    const chain = autoFailover
      ? [card.model, ...failoverChain.filter((m) => m !== card.model && !isModelInCooldown(m))]
      : [card.model];

    try {
      const result = await runImageGen({
        prompt:      card.prompt,
        aspectRatio: card.aspectRatio,
        format:      card.format,
        transparent: card.transparent,
        numOutputs:  card.numOutputs,
        seed:        card.seed,
        userToken:   userTokens,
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
          tool: 'imageGen',
          provider: providerFromModelId(result.model),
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
            tool: 'imageGen',
            provider: providerFromModelId(card.model),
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
      // Pop next queued card.
      concurrencyRef.current.running -= 1;
      pumpQueueRef.current?.();
    }
  }, [autoFailover, failoverChain, gate, updateCard, userTokens, disabledProviders, currentUser]);

  const pumpQueueRef = useRef(null);
  pumpQueueRef.current = () => {
    const ctx = concurrencyRef.current;
    while (ctx.running < maxConcurrent && ctx.queue.length) {
      const next = ctx.queue.shift();
      ctx.running += 1;
      // intentionally not awaited — runs concurrently
      runCard(next);
    }
  };

  const enqueueCards = useCallback((newCards) => {
    setCards((prev) => [...newCards, ...prev]);
    concurrencyRef.current.queue.push(...newCards);
    pumpQueueRef.current?.();
  }, []);

  // ----------------------- Public actions ---------------------------------

  function preflightCheck(promptCount = 1) {
    if (!gate.allowed) {
      if (gate.reason === 'sign-in-required') {
        setShowAuth(true);
        return false;
      }
      toast.error(`Cannot generate: ${gate.reason}.`);
      return false;
    }
    // BYOK runs are billed by the upstream provider on the user's own
    // account, so we skip the site-credit balance check entirely
    // when the user has a matching token for the selected model.
    const totalCost = gate.cost * promptCount;
    const byokForPrimary = modelHasMatchingByok(model);
    if (!byokForPrimary && gate.cost > 0 && !gate.isAdmin && (gate.credits < totalCost)) {
      toast.error(`Need ${totalCost} credits — you have ${gate.credits}.`);
      return false;
    }
    if (selectedModel?.accessLevel === 'premium' && !userIsPremium) {
      toast.error('That model is premium-only. Upgrade your plan or pick a free model.');
      return false;
    }
    return true;
  }

  const onGenerateSingle = useCallback(() => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      toast.error('Prompt is required.');
      return;
    }
    if (trimmed.length > 1500) {
      toast.error('Prompt is too long (1500 char max).');
      return;
    }
    if (!preflightCheck(1)) return;

    const card = makeCard(trimmed);
    enqueueCards([card]);
  }, [prompt, enqueueCards]); // eslint-disable-line react-hooks/exhaustive-deps

  const onGenerateBulk = useCallback(() => {
    if (!bulkPrompts.length) {
      toast.error('Upload a TXT file first.');
      return;
    }
    if (!preflightCheck(bulkPrompts.length)) return;

    const newCards = bulkPrompts.map((p) => makeCard(p));
    enqueueCards(newCards);
    toast.success(`Queued ${newCards.length} prompts.`);
  }, [bulkPrompts, enqueueCards]); // eslint-disable-line react-hooks/exhaustive-deps

  const makeCard = useCallback((p) => ({
    id: genCardId(),
    prompt: p,
    model,
    aspectRatio,
    format,
    transparent: transparent && !!selectedModel?.transparentPng,
    numOutputs: selectedModel?.maxOutputs ? Math.min(numOutputs, selectedModel.maxOutputs) : 1,
    seed: undefined,
    status: CARD_STATUS.QUEUED,
    progress: 0,
    stage: 'Queued',
    urls: [],
    error: null,
    usedModel: model,
    createdAt: Date.now(),
  }), [model, aspectRatio, format, transparent, selectedModel, numOutputs]);

  const onRegenerate = useCallback((card) => {
    if (!preflightCheck(1)) return;
    const newCard = {
      ...card,
      id: genCardId(),
      // fresh seed so the result is different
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
    // also remove from pending queue
    concurrencyRef.current.queue = concurrencyRef.current.queue.filter((c) => c.id !== card.id);
    if (card.status === CARD_STATUS.QUEUED) {
      updateCard(card.id, { status: CARD_STATUS.FAILED, error: 'Cancelled.' });
    }
  }, [updateCard]);

  const onRemoveCard = useCallback((id) => {
    setCards((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const onClearAll = useCallback(() => {
    // cancel anything still running
    for (const ctrl of cancelMapRef.current.values()) {
      try { ctrl.abort(); } catch { /* ignore */ }
    }
    cancelMapRef.current.clear();
    concurrencyRef.current.queue = [];
    concurrencyRef.current.running = 0;
    setCards([]);
  }, []);

  const onResetCooldowns = useCallback(() => {
    clearCooldowns();
    toast.info('Model cooldowns cleared.');
  }, [toast]);

  // ----------------------- Bulk download ---------------------------------
  const [zipping, setZipping] = useState(false);
  const onBulkDownload = useCallback(async () => {
    const completed = cards.filter((c) => c.status === CARD_STATUS.DONE && c.urls?.length);
    if (!completed.length) {
      toast.warn('Nothing to download yet.');
      return;
    }
    try {
      setZipping(true);
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      let i = 0;
      for (const card of completed) {
        for (let j = 0; j < card.urls.length; j += 1) {
          i += 1;
          // eslint-disable-next-line no-await-in-loop
          const blob = await downloadAsBlob(card.urls[j]);
          const ext = extForFormat(card.format, card.transparent);
          const suffix = card.urls.length > 1 ? `-${j + 1}` : '';
          zip.file(`${safeFilenameFromPrompt(card.prompt, i)}${suffix}.${ext}`, blob);
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `csvtree-images-${new Date().toISOString().slice(0, 10)}.zip`;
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

  // ----------------------- Tear-down: cancel jobs on unmount -------------
  useEffect(() => () => {
    for (const ctrl of cancelMapRef.current.values()) {
      try { ctrl.abort(); } catch { /* ignore */ }
    }
  }, []);

  // ----------------------- Per-card single download ----------------------
  const onDownloadCard = useCallback(async (card, urlIndex = 0) => {
    const url = card.urls?.[urlIndex];
    if (!url) return;
    try {
      const blob = await downloadAsBlob(url);
      const ext = extForFormat(card.format, card.transparent);
      const suffix = card.urls.length > 1 ? `-${urlIndex + 1}` : '';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${safeFilenameFromPrompt(card.prompt, 1)}${suffix}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);
    } catch (err) {
      toast.error(`Download failed: ${err?.message || err}`);
    }
  }, [toast]);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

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
            <div className="flex items-center gap-2">
              {modelHasMatchingByok(model) ? (
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 hover:opacity-90 transition-opacity"
                  title="This run will be billed to your own provider token — no site credits charged"
                >
                  <Sparkles size={12} /> BYOK · Free
                </Link>
              ) : (
                <CreditCostBadge cost={gate.cost} />
              )}
            </div>
          </div>

          <div className="mb-4">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight flex items-center gap-2">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white flex items-center justify-center shadow">
                <Wand2 size={18} />
              </span>
              {TOOL_LABEL}
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Multi-provider text-to-image. Single + bulk, automatic failover, transparent PNG, bulk ZIP download.
            </p>
          </div>

          {!gate.allowed && (
            <ToolGateBanner gate={gate} toolLabel={TOOL_LABEL} onSignIn={() => setShowAuth(true)} />
          )}

          {gate.allowed && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
                <div className="space-y-4 min-w-0">
                  <ModeAndPrompt
                    mode={mode}
                    setMode={setMode}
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
                    byok={modelHasMatchingByok(model)}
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
                  visibleModels={visibleModels}
                  userIsPremium={userIsPremium}
                  aspectRatio={aspectRatio}
                  setAspectRatio={setAspectRatio}
                  format={format}
                  setFormat={setFormat}
                  numOutputs={numOutputs}
                  setNumOutputs={setNumOutputs}
                  autoFailover={autoFailover}
                  setAutoFailover={setAutoFailover}
                  transparent={transparent}
                  setTransparent={setTransparent}
                  onResetCooldowns={onResetCooldowns}
                />
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components — kept in this file to keep PR diff small
// ---------------------------------------------------------------------------

function ModeAndPrompt({
  mode, setMode, prompt, setPrompt, bulkPrompts, bulkSourceName,
  onPickBulk, onClearBulk, onGenerateSingle, onGenerateBulk,
  fileInputRef, onBulkInputChange, cost, byok, runningCount, maxBulkPrompts,
}) {
  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <button
          type="button"
          onClick={() => setMode('single')}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${
            mode === 'single'
              ? 'bg-green-500 text-white shadow'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
          }`}
        >
          Single
        </button>
        <button
          type="button"
          onClick={() => setMode('bulk')}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${
            mode === 'bulk'
              ? 'bg-green-500 text-white shadow'
              : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
          }`}
        >
          Bulk (TXT)
        </button>
        <span className="ml-auto text-[10px] text-gray-400 dark:text-gray-500">
          {runningCount > 0 ? `${runningCount} running` : 'Idle'}
        </span>
      </div>

      {mode === 'single' && (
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
            placeholder="Describe the image — eg. 'a moss-covered mechanical keyboard, dewdrops on the keys, soft morning light, 4k macro'"
            maxLength={1500}
            className="w-full min-h-[120px] px-3 py-2 bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 rounded-xl text-xs leading-relaxed focus:outline-none focus:border-green-500 transition-all resize-y"
          />
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[10px] text-gray-500 dark:text-gray-400">
              {prompt.length}/1500 — Tip: ⌘/Ctrl + Enter to generate
            </span>
            <button
              type="button"
              onClick={onGenerateSingle}
              disabled={!prompt.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-br from-fuchsia-500 to-purple-600 hover:from-fuchsia-600 hover:to-purple-700 disabled:from-gray-300 disabled:to-gray-400 disabled:dark:from-gray-700 disabled:dark:to-gray-800 disabled:cursor-not-allowed text-white text-xs font-bold tracking-wide shadow transition-all"
            >
              <Sparkles size={14} /> Generate · {byok ? 'Free' : `${cost} cr`}
            </button>
          </div>
        </div>
      )}

      {mode === 'bulk' && (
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
              className="w-full flex flex-col items-center justify-center gap-2 px-4 py-8 rounded-xl border-2 border-dashed border-gray-300 dark:border-gray-700 hover:border-green-400 dark:hover:border-green-500 bg-gray-50 dark:bg-gray-950 text-gray-600 dark:text-gray-300 transition-colors"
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
                  <span className="px-1.5 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-[10px] font-bold">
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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-br from-fuchsia-500 to-purple-600 hover:from-fuchsia-600 hover:to-purple-700 disabled:from-gray-300 disabled:to-gray-400 disabled:dark:from-gray-700 disabled:dark:to-gray-800 disabled:cursor-not-allowed text-white text-xs font-bold tracking-wide shadow transition-all"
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
  visibleModels,
  userIsPremium,
  aspectRatio, setAspectRatio,
  format, setFormat,
  numOutputs, setNumOutputs,
  autoFailover, setAutoFailover,
  transparent, setTransparent,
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
          {/* Model picker */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
              Model
            </label>
            <div className="space-y-1">
              {visibleModels.length === 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 px-2 py-2 rounded border border-amber-200 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-900/20">
                  Every image-gen provider is switched OFF in the admin panel. Ask the admin to re-enable Replicate, OpenAI or Gemini.
                </p>
              )}
              {visibleModels.map((m) => {
                const cooldown = isModelInCooldown(m.id);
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
                        ? 'border-green-500 bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200'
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
                      {cooldown && (
                        <span className="text-[9px] uppercase font-bold text-amber-600 dark:text-amber-400">cooling</span>
                      )}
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
              {ASPECT_RATIOS.map((r) => {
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
                        ? 'bg-green-500 text-white'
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

          {/* Format */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
              Format
            </label>
            <div className="grid grid-cols-3 gap-1">
              {OUTPUT_FORMATS.map((f) => {
                const isTransparent = f.id === 'png-transparent';
                const supported = isTransparent
                  ? !!selectedModel?.transparentPng
                  : selectedModel?.formats.includes(f.id);
                const active = isTransparent
                  ? transparent
                  : (format === f.id && !transparent);
                return (
                  <button
                    key={f.id}
                    type="button"
                    disabled={!supported}
                    onClick={() => {
                      if (isTransparent) {
                        setTransparent(true);
                        setFormat('png');
                      } else {
                        setTransparent(false);
                        setFormat(f.id);
                      }
                    }}
                    title={supported ? f.blurb : `Not supported by ${selectedModel?.label || 'this model'}`}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold transition-all ${
                      active
                        ? 'bg-green-500 text-white'
                        : supported
                          ? 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                          : 'bg-gray-50 dark:bg-gray-900 text-gray-300 dark:text-gray-700 cursor-not-allowed'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            {transparent && (
              <p className="mt-1 text-[10px] text-amber-600 dark:text-amber-400">
                Transparent PNG works best with subjects on plain backgrounds.
              </p>
            )}
          </div>

          {/* Variations */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
              Variations per prompt
            </label>
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((n) => {
                const max = selectedModel?.maxOutputs || 1;
                const disabled = n > max;
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={disabled}
                    onClick={() => setNumOutputs(n)}
                    className={`py-1.5 rounded text-[11px] font-bold transition-all ${
                      numOutputs === n
                        ? 'bg-green-500 text-white'
                        : disabled
                          ? 'bg-gray-50 dark:bg-gray-900 text-gray-300 dark:text-gray-700 cursor-not-allowed'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                    }`}
                  >
                    {n}×
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[10px] text-gray-500 dark:text-gray-400">
              Each variation counts as one credit.
            </p>
          </div>

          {/* Auto-failover toggle */}
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[11px] font-semibold text-gray-700 dark:text-gray-200">
              Auto-failover<br />
              <span className="text-[10px] font-normal text-gray-500 dark:text-gray-400">Try a backup model if the primary errors.</span>
            </span>
            <input
              type="checkbox"
              checked={autoFailover}
              onChange={(e) => setAutoFailover(e.target.checked)}
              className="w-9 h-5 appearance-none rounded-full bg-gray-300 dark:bg-gray-700 checked:bg-green-500 transition-colors relative cursor-pointer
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
        <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-fuchsia-100 to-purple-100 dark:from-fuchsia-900/30 dark:to-purple-900/30 flex items-center justify-center">
          <Wand2 size={20} className="text-purple-600 dark:text-purple-400" />
        </div>
        <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">No images yet</p>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
          Type a prompt above (or upload a TXT file with one prompt per line) and hit Generate.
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-green-500 hover:bg-green-600 disabled:bg-gray-200 disabled:text-gray-500 disabled:dark:bg-gray-800 disabled:dark:text-gray-500 text-white text-[11px] font-bold uppercase tracking-wider transition-colors disabled:cursor-not-allowed"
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

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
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
      <div className="aspect-square relative bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-900 dark:to-gray-950">
        {isRunning && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 dark:text-gray-500">
            <Loader2 size={20} className="animate-spin mb-2" />
            <span className="text-[10px] font-bold">{card.progress}%</span>
            <span className="text-[10px] text-gray-400 mt-0.5">{card.stage}</span>
            {/* progress bar */}
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-gray-200 dark:bg-gray-800">
              <div
                className="h-full bg-gradient-to-r from-fuchsia-500 to-purple-600 transition-all duration-500"
                style={{ width: `${card.progress}%` }}
              />
            </div>
          </div>
        )}
        {isDone && card.urls?.length > 0 && (
          <div className={`absolute inset-0 grid ${card.urls.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} gap-px bg-black`}>
            {card.urls.map((u, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onDownload(i)}
                className="relative w-full h-full overflow-hidden bg-white dark:bg-gray-900"
                title={`Download variation ${i + 1}`}
              >
                <img
                  src={u}
                  alt={card.prompt}
                  className="w-full h-full object-cover transition-transform group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-black/0 hover:bg-black/40 transition-colors flex items-center justify-center text-white opacity-0 hover:opacity-100">
                  <Download size={16} />
                </div>
              </button>
            ))}
          </div>
        )}
        {isFailed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-red-500 px-3 text-center">
            <AlertTriangle size={20} className="mb-1" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Failed</span>
            <span className="text-[10px] text-red-400 mt-1 line-clamp-3">{card.error}</span>
          </div>
        )}

        {/* Top-right action chips */}
        <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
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
          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-green-500/90 text-white text-[9px] font-bold uppercase tracking-wider flex items-center gap-1">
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
            {card.aspectRatio} · {card.transparent ? 'PNG·α' : card.format.toUpperCase()}
          </span>
          {(isDone || isFailed) && (
            <div className="flex items-center gap-1">
              {isDone && (
                <button
                  type="button"
                  onClick={() => onDownload(0)}
                  className="p-1.5 rounded bg-gray-100 dark:bg-gray-800 hover:bg-green-100 dark:hover:bg-green-900/30 text-gray-600 dark:text-gray-300 hover:text-green-700 dark:hover:text-green-300 transition-colors"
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
                <Link
                  to={`/tools/upscaler?source=${encodeURIComponent(card.urls[0])}`}
                  className="p-1.5 rounded bg-gray-100 dark:bg-gray-800 hover:bg-blue-100 dark:hover:bg-blue-900/30 text-gray-600 dark:text-gray-300 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                  title="Send to Upscaler"
                >
                  <ZoomIn size={11} />
                </Link>
              )}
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
