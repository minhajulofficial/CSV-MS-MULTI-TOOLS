import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload, X, Sparkles, RefreshCw, Copy, Check, Download, FileText,
  AlertCircle, Loader2, StopCircle, Trash2,
} from 'lucide-react';
import {
  generateMetadata, generateBulk,
  formatBytes, getApiMode,
  getSelectedProvider, getProvider, listKeysMasked,
} from '../services/aiApi';
import { shouldGateTool } from '../services/apiOnboarding';
import { planHasIncludedApi } from '../utils/pricing';
import { getBatchConcurrency } from '../services/generationConcurrency';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { consumeCredits, recordHistory, isAdmin, DEFAULT_GENERATION_COST, getToolUploadLimit, isFileExtDropdownEnabled } from '../services/userService';
import { logUsage } from '../services/usageService';
import { buildCSV, buildPromptTxt, downloadFile, getCardFields, CARD_FIELD_LABELS, getPlatform, PLATFORMS } from '../services/csvFormats';
import { platformKeywordsMax } from '../services/platformRules';
import { embedMetadataWithReport, isEmbedAllowed, isEmbedFileAllowed } from '../services/embedService';
import {
  GENERATOR_FORMATS, GENERATOR_FORMATS_LABEL, GENERATOR_ACCEPT,
  zipFileName, zipStartToast, zipDoneToast,
  clearFileResults, isSuccessModalHidden, resetSuccessModalHidden,
} from '../services/generatorUiHelpers';
import { isSupportedGeneratorFile, chunkFilesForIntake, resolveGeneratorUploadCap } from '../services/generatorIntake';
import { validateDreamstime, DREAMSTIME_LIMITS } from '../services/dreamstimeRules';
import GeneratorControls from './GeneratorControls';
import ImagePreviewCard from './ImagePreviewCard';
import SuccessModal from './SuccessModal';
import AuthModal from './AuthModal';
import { createPortal } from 'react-dom';
import useEscapeKey from '../hooks/useEscapeKey';

// File ext selector (restored 2026-11-24, user-approved): the old toolbar
// dropdown that rewrites every exported filename to the chosen extension.
// Rename-only — the files themselves are never converted.
const EXPORT_FORMATS = ['', 'eps', 'ai', 'svg', 'jpg', 'jpeg', 'png', 'psd'];
const EXPORT_FORMAT_LABELS = {
  '': 'Original extension',
  eps: 'EPS',
  ai: 'AI',
  svg: 'SVG',
  jpg: 'JPG',
  jpeg: 'JPEG',
  png: 'PNG',
  psd: 'PSD',
};

const DEFAULT_SETTINGS = {
  // Metadata mode — strict bounds on title (chars) and keyword count.
  // The old single-value sliders were advisory hints to the LLM which it
  // routinely ignored. Bounds are now enforced client-side after parse:
  // titles get truncated at a word boundary, keyword arrays are clipped
  // to max, and a count-undershoot triggers one extension retry.
  titleLengthMin: 40,
  titleLengthMax: 100,
  keywordsCountMin: 20,
  keywordsCountMax: 30,
  descriptionLengthMin: 12,
  descriptionLengthMax: 30,
  isAIGenerated: false,
  usePrefix: false,
  useSuffix: false,
  useDescPrefix: false,
  useDescSuffix: false,
  useNegativeTitle: false,
  useNegativeKeywords: false,
  // Prompt mode — strict character bounds (LLM is asked for a length in
  // this range and the result is truncated to max client-side; if the
  // LLM undershoots we re-prompt once asking it to be more verbose).
  promptLengthMin: 300,
  promptLengthMax: 700,
  whiteBackground: false,
  cameraParameters: false,
  useNegativePrompt: false,
  // Hidden / advanced
  prefix: '',
  suffix: '',
  descPrefix: '',
  descSuffix: '',
  negativeTitleWords: '',
  negativeKeywords: '',
  negativePromptWords: '',
  // Optional SEO/context toggles (shared by metadata + prompt modes)
  singleWordKw: false,
  silhouette: false,
  useCustomPrompt: false,
  customPrompt: '',
  transparent: false,
  useProhibitedWords: false,
  prohibitedWords: '',
  // Additional keywords (prepended to every file's keyword list).
  useAdditionalKeywords: false,
  additionalKeywords: '',
  // EPS/AI raster preview quality (DPI). Default 200, as before.
  epsPpi: 200,
};

export default function GeneratorWorkbench() {
  const { currentUser, userDoc, refreshUserDoc } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { settings: siteSettings } = useSiteSettings();

  // Allow deep-linking into prompt-reverse mode via `?mode=img2prompt`.
  // Anything else falls back to the default metadata mode.
  const [mode, setMode] = useState(() => {
    if (typeof window === 'undefined') return 'metadata';
    const m = new URLSearchParams(window.location.search).get('mode');
    return m === 'img2prompt' ? 'img2prompt' : 'metadata';
  });
  // The export platform is remembered between visits (it used to reset
  // to Adobe Stock on every load).
  const [platform, setPlatform] = useState(() => {
    try {
      const saved = localStorage.getItem('csvtree_workbench_platform');
      return saved && PLATFORMS.some((p) => p.id === saved) ? saved : 'adobestock';
    } catch { return 'adobestock'; }
  });
  const [settings, setSettings] = useState(() => loadSettings());
  const [files, setFiles] = useState([]); // [{ id, file, originalSize, compressedSize, result, error, processing, thumbnailUrl }]
  const [processing, setProcessing] = useState(false);
  const [stats, setStats] = useState({ done: 0, total: 0, success: 0, failed: 0, elapsedMs: 0 });
  const [showResultBar, setShowResultBar] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  // B2-1: in-app confirm for Clear All (see requestClearAll). Escape
  // closes it — same hook SuccessModal uses.
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  useEscapeKey(showClearConfirm ? () => setShowClearConfirm(false) : undefined);
  const [exportExt, setExportExt] = useState(() => {
    try { return localStorage.getItem('csvtree_export_ext') || ''; } catch { return ''; }
  });
  const [embedEnabled, setEmbedEnabled] = useState(true);
  const [previewEnabled, setPreviewEnabled] = useState(false);
  // P6: whether the success popup is hidden ("Don't show again").
  const [successModalHidden, setSuccessModalHidden] = useState(() => isSuccessModalHidden());
  const embedConfig = siteSettings?.embedConfig || {};
  const embedTier = embedConfig.tier || siteSettings?.embedTier || 'all';
  // Admin toggle (Admin → Tools → Metadata Generator): hides the "File ext"
  // dropdown in the results header. Missing setting = ON (pre-removal
  // behaviour) — see isFileExtDropdownEnabled in userService.
  const fileExtDropdownEnabled = isFileExtDropdownEnabled(siteSettings);
  const embedTypes = embedConfig.types || {};
  const embedFeatureEnabled = embedTier !== 'none';
  const canEmbed = embedFeatureEnabled && (isEmbedAllowed(userDoc?.plan || 'free', embedTier) || isAdmin(currentUser));
  // F3/F7: embedding actually applies only when the toggle is on AND the
  // user may embed. The ZIP button stays visible without it (plain ZIP of
  // the originals), so the embed decision has to be checked in the ZIP
  // path itself — not just in the toolbar — or users who can't embed
  // would silently get embedded files.
  const willEmbed = embedEnabled && canEmbed;
  const fileInputRef = useRef();
  const abortRef = useRef({ aborted: false });
  const intakeCancelRef = useRef(false);
  const [intake, setIntake] = useState(null); // { done, total } while files are being added
  const [masterPrompt, setMasterPrompt] = useState('');
  const processingStartRef = useRef(0);

  const admin = isAdmin(currentUser);
  const credits = admin ? Infinity : (userDoc?.credits ?? 0);
  const blocked = userDoc?.blocked === true;
  const totalSize = useMemo(() => files.reduce((s, f) => s + (f.file?.size || 0), 0), [files]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    try { localStorage.setItem('csvtree_export_ext', exportExt || ''); } catch {}
  }, [exportExt]);

  // Admin master prompt: the live generator uses the active admin master
  // prompt (Firestore master_prompts, newest first); when none is active
  // the hardcoded buildPrompt is the whole instruction (fallback).
  useEffect(() => {
    let unsub = null;
    (async () => {
      try {
        const { subscribeActiveMasterPrompts } = await import('../services/masterPromptService');
        unsub = subscribeActiveMasterPrompts((list) => {
          setMasterPrompt(list?.[0]?.systemPrompt || '');
        });
      } catch { /* master prompts unavailable — hardcoded prompt stands */ }
    })();
    return () => { if (unsub) unsub(); };
  }, []);

  // Cleanup thumbnail URLs on unmount.
  useEffect(() => {
    return () => {
      files.forEach((f) => { try { URL.revokeObjectURL(f.thumbnailUrl); } catch {} });
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-hide result bar 3s after processing finishes.
  useEffect(() => {
    if (!processing && showResultBar) {
      const t = setTimeout(() => setShowResultBar(false), 3000);
      return () => clearTimeout(t);
    }
  }, [processing, showResultBar]);

  function updateSetting(key, value) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function makeFileEntries(arr) {
    return arr.map((file) => {
      const lower = file.name.toLowerCase();
      const isPsd = lower.endsWith('.psd') || file.type === 'image/vnd.adobe.photoshop';
      const isVector = /\.(ai|eps)$/i.test(file.name);
      const isVideo = file.type?.startsWith('video/');
      // PSD must NOT get an object-URL thumbnail: <img> cannot decode
      // PSD bytes, so the tile rendered as a broken image. It gets a
      // rasterized preview from the thumbnail effect instead (or the
      // file icon when no preview can be decoded).
      const thumbLoading = isVector || isPsd || isVideo;
      return {
        id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        originalSize: file.size,
        compressedSize: null,
        result: null,
        error: null,
        errorInfo: null,
        processing: false,
        thumbnailUrl: !thumbLoading && (file.type?.startsWith('image/') || /\.svg$/i.test(file.name)) ? URL.createObjectURL(file) : null,
        thumbLoading,
        previewBlob: null,
        meta: null, // { width, height, format, hasAlpha } — probed by the thumbnail effect
      };
    });
  }

  // Thumbnails + per-file meta. EPS/AI rasterize at the chosen PPI, PSD
  // decodes (embedded thumbnail first, else raw/RLE planar decode — a
  // failed decode keeps the file icon, never a hallucinated preview),
  // video extracts its first frame. Every entry also gets meta
  // (dimensions / format / alpha) for the row badges.
  useEffect(() => {
    const pending = files.filter((f) => (f.thumbLoading && !f.thumbnailUrl) || !f.meta);
    if (!pending.length) return;
    let cancelled = false;
    (async () => {
      const { probeFileMeta } = await import('../services/mediaPreview');
      for (const entry of pending) {
        try {
          let blob = entry.previewBlob;
          let url = entry.thumbnailUrl;
          if (entry.thumbLoading && !entry.thumbnailUrl) {
            const lower = entry.file.name.toLowerCase();
            if (/\.(eps|ai)$/i.test(entry.file.name)) {
              const { epsToJpgPreview } = await import('../services/epsConverter');
              const out = await epsToJpgPreview(entry.file, settings.epsPpi || 200);
              blob = out.blob;
            } else if (lower.endsWith('.psd') || entry.file.type === 'image/vnd.adobe.photoshop') {
              const { rasterizePsd } = await import('../services/psdPreview');
              const out = await rasterizePsd(entry.file);
              if (!out.placeholder) blob = out.blob;
            } else if (entry.file.type?.startsWith('video/')) {
              const { extractVideoFrame } = await import('../services/mediaPreview');
              const out = await extractVideoFrame(entry.file);
              blob = out.blob;
            }
            if (blob) url = URL.createObjectURL(blob);
          }
          if (cancelled) return;
          const meta = entry.meta || await probeFileMeta(entry.file, blob);
          if (cancelled) return;
          setFiles((prev) => prev.map((x) => (x.id === entry.id ? { ...x, thumbnailUrl: url, thumbLoading: false, previewBlob: blob, meta } : x)));
        } catch {
          if (!cancelled) setFiles((prev) => prev.map((x) => (x.id === entry.id ? { ...x, thumbLoading: false } : x)));
        }
      }
    })();
    return () => { cancelled = true; };
  }, [files, settings.epsPpi]);

  async function addFiles(arr) {
    const accepted = (arr || []).filter(isSupportedGeneratorFile);
    if (!accepted.length) {
      toast.error(`No supported files. Use ${GENERATOR_FORMATS_LABEL}.`);
      return;
    }
    // Admin-configurable cap (settings.tools.generator.uploadLimit);
    // the default is 1000 files/batch when no override is set.
    const cap = resolveGeneratorUploadCap(getToolUploadLimit(siteSettings, 'generator'));
    const remaining = Math.max(0, cap - files.length);
    if (remaining <= 0) {
      toast.error(`Queue full (max ${cap}). Remove a file first.`);
      return;
    }
    const queue = accepted.slice(0, remaining);
    if (queue.length < accepted.length) {
      toast.error(`Only ${queue.length} of ${accepted.length} files added (queue limit ${cap}).`);
    }
    intakeCancelRef.current = false;
    setIntake({ done: 0, total: queue.length });
    let done = 0;
    for (const chunk of chunkFilesForIntake(queue)) {
      if (intakeCancelRef.current) break;
      setFiles((prev) => [...prev, ...makeFileEntries(chunk)]);
      done += chunk.length;
      setIntake({ done, total: queue.length });
      // Yield so progress renders and Cancel can interrupt between chunks.
      await new Promise((r) => setTimeout(r, 0));
    }
    setIntake(null);
    if (intakeCancelRef.current) toast.info('Intake cancelled.');
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    addFiles(Array.from(e.dataTransfer.files));
  }

  function onPickFiles(e) {
    addFiles(Array.from(e.target.files));
    e.target.value = '';
  }

  function removeFile(id) {
    setFiles((prev) => {
      const f = prev.find((x) => x.id === id);
      if (f) try { URL.revokeObjectURL(f.thumbnailUrl); } catch {}
      return prev.filter((x) => x.id !== id);
    });
  }

  // B2-1 (2026-11-26 live check): Clear All showed NO confirm dialog in
  // a headed browser. Root cause, two layers: (1) the old code only asked
  // when some file already had a result — with files queued but nothing
  // generated yet, the click wiped the queue with no prompt at all, which
  // is exactly the path the live check hit; (2) it relied on the native
  // browser confirm dialog, which browsers, extensions and embedded
  // webviews can suppress or auto-dismiss. Fix: the confirm is
  // now an in-app modal (same portal/overlay pattern as SuccessModal).
  // Rule: the modal asks on EVERY Clear All click while the button is
  // enabled — i.e. whenever files.length > 0, queued files and/or
  // results are always something to lose (results don't persist after
  // leaving the page, P14). The button stays disabled at 0 files.
  function requestClearAll() {
    if (!files.length) return;
    setShowClearConfirm(true);
  }

  function confirmClearAll() {
    setShowClearConfirm(false);
    intakeCancelRef.current = true;
    setIntake(null);
    files.forEach((f) => { try { URL.revokeObjectURL(f.thumbnailUrl); } catch {} });
    setFiles([]);
    setStats({ done: 0, total: 0, success: 0, failed: 0, elapsedMs: 0 });
  }

  // P5: switching Metadata ↔ Prompt clears generated results (a metadata
  // result shown in Prompt mode renders an empty prompt field, and Export
  // TXT would silently export titles as prompts) but keeps the queued files.
  function handleModeChange(next) {
    if (next === mode) return;
    setMode(next);
    setFiles((prev) => clearFileResults(prev));
    setStats({ done: 0, total: 0, success: 0, failed: 0, elapsedMs: 0 });
    setShowResultBar(false);
  }

  // P6: reset for the success popup's "Don't show again" — offered in the
  // controls header while the popup is hidden (there is no other UI that
  // can reach it once it stops appearing).
  function showSuccessModalAgain() {
    resetSuccessModalHidden();
    setSuccessModalHidden(false);
  }

  // When the export platform is Dreamstime, apply its contributor limits
  // (title 5–250 chars, description ≤ 756 chars, keywords 7–80). Switching
  // away restores the standard defaults. This is the "different rules flow"
  // for Dreamstime.
  // First run (mount): keep the user's saved ranges — this effect used to
  // overwrite them with the defaults on every page load — and only pull
  // the keyword max down to the platform's cap if it is above it.
  const platformMountedRef = useRef(false);
  useEffect(() => {
    try { localStorage.setItem('csvtree_workbench_platform', platform); } catch {}
    if (!platformMountedRef.current) {
      platformMountedRef.current = true;
      const cap = platformKeywordsMax(platform);
      if (cap && settings.keywordsCountMax > cap) {
        updateSetting('keywordsCountMax', cap);
        if (settings.keywordsCountMin >= cap) updateSetting('keywordsCountMin', cap - 1);
      }
      return;
    }
    if (platform === 'dreamstime') {
      updateSetting('titleLengthMin', DREAMSTIME_LIMITS.titleMin);
      updateSetting('titleLengthMax', DREAMSTIME_LIMITS.titleMax);
      updateSetting('keywordsCountMin', DREAMSTIME_LIMITS.kwMin);
      updateSetting('keywordsCountMax', DREAMSTIME_LIMITS.kwMax);
      updateSetting('descriptionLengthMin', DREAMSTIME_LIMITS.descMin);
      updateSetting('descriptionLengthMax', DREAMSTIME_LIMITS.descMax);
    } else {
      updateSetting('titleLengthMin', 40);
      updateSetting('titleLengthMax', 100);
      updateSetting('keywordsCountMin', 20);
      updateSetting('keywordsCountMax', 30);
      updateSetting('descriptionLengthMin', 12);
      updateSetting('descriptionLengthMax', 30);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platform]);

  function buildOptions() {
    // The LLM is given both a strict character budget for the title and a
    // rough word range derived from it (~6 chars per word). The char
    // bound is what we actually enforce client-side; the word range just
    // helps the model land closer on the first try.
    const charsToWords = (chars) => Math.max(3, Math.min(20, Math.round(chars / 6)));
    return {
      mode,
      platform,
      titleLengthMin: settings.titleLengthMin,
      titleLengthMax: settings.titleLengthMax,
      titleMin: charsToWords(settings.titleLengthMin),
      titleMax: charsToWords(settings.titleLengthMax),
      keywordsCountMin: settings.keywordsCountMin,
      keywordsCountMax: settings.keywordsCountMax,
      kwMin: settings.keywordsCountMin,
      kwMax: settings.keywordsCountMax,
      descMin: settings.descriptionLengthMin,
      descMax: settings.descriptionLengthMax,
      singleWordKw: settings.singleWordKw,
      silhouette: settings.silhouette,
      transparent: settings.transparent,
      customPrompt: settings.useCustomPrompt ? settings.customPrompt : '',
      prohibitedWords: settings.useProhibitedWords ? settings.prohibitedWords : '',
      promptLengthMin: settings.promptLengthMin,
      promptLengthMax: settings.promptLengthMax,
      whiteBackground: settings.whiteBackground,
      cameraParameters: settings.cameraParameters,
      negativePromptWords: settings.useNegativePrompt ? settings.negativePromptWords : '',
      prefix: settings.usePrefix ? settings.prefix : '',
      suffix: settings.useSuffix ? settings.suffix : '',
      negativeTitleWords: settings.useNegativeTitle ? settings.negativeTitleWords : '',
      negativeKeywords: settings.useNegativeKeywords ? settings.negativeKeywords : '',
      descriptionUnit: platform === 'dreamstime' ? 'chars' : 'words',
      // In char mode the description slider *is* the budget, so it has to be
      // forwarded — previously these were pinned at 50/756 and the slider had
      // no effect. Clamped to the hard upload limit (756) — not the 250
      // recommendation, which only raises a warning — so the slider works
      // across its whole range.
      descriptionCharMin: Math.max(1, settings.descriptionLengthMin),
      descriptionCharMax: Math.min(DREAMSTIME_LIMITS.descHardMax, settings.descriptionLengthMax),
      descPrefix: settings.useDescPrefix ? settings.descPrefix : '',
      descSuffix: settings.useDescSuffix ? settings.descSuffix : '',
      isAIGenerated: settings.isAIGenerated || false,
      additionalKeywords: settings.useAdditionalKeywords ? settings.additionalKeywords : '',
      // Active admin master prompt (empty when none is active — the
      // hardcoded buildPrompt is then the whole instruction).
      masterPrompt,
    };
  }

  function ensureKeyConfigured() {
    // API onboarding gate: an incomplete onboarding opens the API Hub
    // (where the task lives) instead of any keys popup — a single key
    // for the selected provider is not enough. Admins bypass, apiMode 3
    // voids it, and it lifts when the admin turns onboarding off. A
    // per-plan Included API flag voids it for that plan's users. All
    // generation entry points funnel through here (Generate All,
    // Regenerate, Retry Failed).
    const includedApi = planHasIncludedApi(siteSettings, userDoc?.plan || 'free');
    if (shouldGateTool({ toolKey: 'generator', settings: siteSettings, userDoc, isAdmin: admin, apiMode: getApiMode(), includedApi })) {
      toast.error('Finish your API setup first — add keys for every enabled provider to unlock AI generation.');
      navigate('/api');
      return false;
    }
    // Included-API users need no own key: the pool serves them. Skip
    // the own-key check entirely — requiring a key for the (vestigial)
    // selected provider would block them despite the open gate. Their
    // own keys, if they add any later, are still tried first by the
    // attempt plan (sequence B).
    if (includedApi) return true;
    const provider = getSelectedProvider();
    const keys = listKeysMasked(provider);
    if (!keys.length) {
      toast.error(`No ${getProvider(provider).name} key. Add one first.`);
      navigate('/api');
      return false;
    }
    return true;
  }

  async function handleGenerateAll() {
    if (!files.length) return;
    if (!currentUser) { setShowAuth(true); return; }
    if (blocked) { toast.error('Your account is blocked.'); return; }
    if (!admin && credits < files.length) {
      toast.error(`Need ${files.length} credits, you have ${credits}.`);
      return;
    }
    if (!ensureKeyConfigured()) return;

    setProcessing(true);
    setShowResultBar(true);
    abortRef.current.aborted = false;
    processingStartRef.current = Date.now();

    // Mark all queued.
    setFiles((prev) => prev.map((f) => ({ ...f, processing: true, error: null })));
    setStats({ done: 0, total: files.length, success: 0, failed: 0, elapsedMs: 0 });

    const options = buildOptions();
    const totalCount = files.length;

    // After the initial pass, automatically retry the items that failed up
    // to (MAX_PASSES - 1) more times before surfacing any error to the user.
    // Successful results from earlier passes are kept in finalResults so we
    // never re-charge or re-record them.
    const finalResults = new Map(); // fileId -> result
    let pending = files.map((f) => ({ id: f.id, file: f.file }));
    const MAX_PASSES = 3;
    let pass = 0;

    while (pass < MAX_PASSES && pending.length > 0 && !abortRef.current.aborted) {
      pass += 1;
      const isRetry = pass > 1;

      if (isRetry) {
        const pendingIds = new Set(pending.map((p) => p.id));
        setFiles((prev) => prev.map((f) =>
          pendingIds.has(f.id) ? { ...f, processing: true, error: null } : f,
        ));
        toast.info(`Retrying ${pending.length} failed file${pending.length === 1 ? '' : 's'} (attempt ${pass}/${MAX_PASSES})...`);
      }

      const inputFiles = pending.map((p) => p.file);
      const passPending = pending; // captured for closures

      const plan = (userDoc?.plan || 'free').toLowerCase();
      const concurrency = getBatchConcurrency({ isAdmin: admin, plan });
      const { results } = await generateBulk(inputFiles, options, {
        burst: true,
        concurrency,
        shouldAbort: () => abortRef.current.aborted,
        onCompressed: (idx, info) => {
          const targetId = passPending[idx].id;
          setFiles((prev) => prev.map((f) => (f.id === targetId ? { ...f, compressedSize: info.compressedSize } : f)));
        },
        onProgress: ({ done, success, index, result }) => {
          const cumulativeSuccess = finalResults.size + success;
          const cumulativeDone = (totalCount - passPending.length) + done;
          const cumulativeFailed = cumulativeDone - cumulativeSuccess;
          const elapsedMs = Date.now() - processingStartRef.current;
          setStats({ done: cumulativeDone, total: totalCount, success: cumulativeSuccess, failed: cumulativeFailed, elapsedMs });
          const targetId = passPending[index].id;
          setFiles((prev) => prev.map((f) =>
            f.id === targetId
              ? { ...f, processing: false, result: result?.error ? null : result, error: result?.error || null, errorInfo: result?.errorInfo || null }
              : f,
          ));
        },
      });

      const nextPending = [];
      pending.forEach((p, i) => {
        const r = results[i];
        if (r && !r.error) {
          finalResults.set(p.id, r);
        } else {
          nextPending.push(p);
        }
      });
      pending = nextPending;
    }

    // Final settle: clear processing flag for any rows missed.
    setFiles((prev) => prev.map((f) => ({ ...f, processing: false })));

    // Bookkeeping (credits + history) — based on final successful set so
    // re-tries that succeeded are charged exactly once and earlier
    // throw-away attempts are not.
    const successCount = finalResults.size;
    if (!admin && successCount > 0) {
      // One batched write for the whole run (N credits, N generations):
      // N sequential updateDocs used to land one by one, so the header
      // balance crept down in steps instead of dropping once.
      // G-2: a failed charge must be VISIBLE — the old silent catch made
      // the whole run free with no signal. Amount and timing unchanged.
      try { await consumeCredits(currentUser.uid, successCount * DEFAULT_GENERATION_COST, { generations: successCount }); } catch (err) {
        console.error('Credit charge failed for Generate All:', err);
        toast.error('Credit charge failed — this run was not charged. Please check your balance and try again.');
      }
    }
    for (const r of finalResults.values()) {
      try {
        await recordHistory(currentUser.uid, {
          filename: r.filename,
          mode,
          platform,
          title: r.title || null,
          description: r.description || null,
          keywords: r.keywords || null,
          prompt: r.prompt || null,
        });
      } catch {}
      logUsage({
        uid: currentUser.uid,
        email: currentUser.email,
        tool: mode === 'img2prompt' ? 'promptGen' : 'generator',
        provider: r.provider || 'unknown',
        model: r.model || '',
        credits: admin ? 0 : DEFAULT_GENERATION_COST,
        count: 1,
        status: 'success',
      });
    }
    // Log every row that never produced a result as a fail event so the
    // Reports tab reflects the true success/fail rate.
    for (let i = 0; i < pending.length; i += 1) {
      logUsage({
        uid: currentUser.uid,
        email: currentUser.email,
        tool: mode === 'img2prompt' ? 'promptGen' : 'generator',
        provider: 'unknown',
        credits: 0,
        count: 1,
        status: 'fail',
        errorReason: 'No result after retries.',
      });
    }
    if (successCount > 0) {
      try { await refreshUserDoc(); } catch {}
    }

    setProcessing(false);
    if (abortRef.current.aborted) {
      toast.info('Stopped. Partial results kept.');
    } else if (successCount === totalCount) {
      // Only surface the success / download popup when the whole batch
      // is complete. Partial-success no longer triggers the modal.
      toast.success(`Generated ${successCount}/${totalCount}.`);
      const adminDisabled = siteSettings?.successModal?.enabled === false;
      const userHidden = (() => {
        try { return localStorage.getItem('csvtree_hide_success_modal') === '1'; } catch { return false; }
      })();
      if (!adminDisabled && !userHidden) setShowSuccess(true);
    } else if (successCount > 0) {
      toast.info(`Generated ${successCount}/${totalCount}. ${totalCount - successCount} still failed after auto-retries.`);
    } else {
      toast.error('All generations failed. See the error on each file.');
    }
  }

  async function handleRegenerate(id) {
    if (!currentUser) { setShowAuth(true); return; }
    const target = files.find((f) => f.id === id);
    if (!target) return;
    // B2-2 (2026-11-26 live check): Regenerate on a row with no result
    // STARTED a generation (and charged 1 credit) — the old code never
    // checked target.result, and the button was only disabled while the
    // row was busy. Guard: a row with no result has nothing to
    // regenerate. This runs before the G-1 gates on purpose — there is
    // nothing to regenerate regardless of account state, and a blocked /
    // 0-credit toast would mislead about the real problem. A previously
    // FAILED row is also blocked here (its result is null): Retry Failed
    // is the path for failed rows — it re-runs only the failures with
    // its own gates and auto-retry, so per-row Regenerate must not
    // become a second, divergent retry path.
    if (!target.result) {
      if (target.error) {
        toast.error('This file failed to generate — use Retry Failed to try it again.');
      } else {
        toast.error('Generate first to regenerate.');
      }
      return;
    }
    // G-1: same blocked + credit-balance gates as handleGenerateAll /
    // handleRetryFailed — regenerate used to skip both, so a blocked or
    // 0-credit user could regenerate for free (and the charge, which has
    // no balance floor, could drive the balance negative).
    if (blocked) { toast.error('Your account is blocked.'); return; }
    if (!admin && credits < DEFAULT_GENERATION_COST) {
      toast.error(`Need ${DEFAULT_GENERATION_COST} credit, you have ${credits}.`);
      return;
    }
    if (!ensureKeyConfigured()) return;
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, processing: true, error: null } : f)));
    try {
      const result = await generateMetadata(target.file, buildOptions(), {
        onCompressed: (info) => {
          setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, compressedSize: info.compressedSize } : f)));
        },
      });
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, processing: false, result, error: null } : f)));
      if (!admin) {
        // G-2: a failed charge must be VISIBLE — the old silent catch
        // made the regeneration free with no signal. The refresh stays
        // silent (a stale header balance is not a billing failure).
        try {
          await consumeCredits(currentUser.uid, DEFAULT_GENERATION_COST);
        } catch (err) {
          console.error('Credit charge failed for regenerate:', err);
          toast.error('Regeneration succeeded but the credit charge failed — this run was not charged.');
        }
        try { await refreshUserDoc(); } catch {}
      }
      // G-1: regenerations never appeared in History — mirror
      // handleGenerateAll / handleRetryFailed and record the new result.
      try {
        await recordHistory(currentUser.uid, {
          filename: result?.filename || target.file.name,
          mode,
          platform,
          title: result?.title || null,
          description: result?.description || null,
          keywords: result?.keywords || null,
          prompt: result?.prompt || null,
        });
      } catch {}
      logUsage({
        uid: currentUser.uid,
        email: currentUser.email,
        tool: mode === 'img2prompt' ? 'promptGen' : 'generator',
        provider: result?.provider || 'unknown',
        model: result?.model || '',
        credits: admin ? 0 : DEFAULT_GENERATION_COST,
        count: 1,
        status: 'success',
      });
    } catch (err) {
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, processing: false, error: err.message, errorInfo: err.info || null } : f)));
      toast.error(err.message);
      logUsage({
        uid: currentUser.uid,
        email: currentUser.email,
        tool: mode === 'img2prompt' ? 'promptGen' : 'generator',
        provider: 'unknown',
        credits: 0,
        count: 1,
        status: 'fail',
        errorReason: err?.message,
      });
    }
  }

  function handleStop() {
    abortRef.current.aborted = true;
    toast.info('Stopping after current jobs...');
  }

  function exportNow() {
    const valid = files.filter((f) => f.result).map((f) => ({ filename: f.file.name, ...f.result }));
    if (!valid.length) { toast.error('Nothing to export.'); return; }
    if (mode === 'img2prompt') {
      downloadFile(buildPromptTxt(valid), 'prompts.txt', 'text/plain;charset=utf-8');
      return;
    }
    // OFF-edge fix (2026-11-24): when the admin toggle hides the dropdown,
    // the stored choice must not keep renaming exports — OFF behaves
    // exactly like Original. The stored value is NOT cleared, so turning
    // the toggle back ON restores the user's previous selection.
    const effectiveExt = fileExtDropdownEnabled ? exportExt : '';
    const csv = buildCSV(platform, valid, { ...buildOptions(), exportExt: effectiveExt });
    const suffix = effectiveExt ? `-${effectiveExt}` : '';
    downloadFile(csv, `${platform}-metadata${suffix}.csv`, 'text/csv;charset=utf-8');
  }

  async function downloadEmbeddedZip() {
    const valid = files.filter((f) => f.result && f.file);
    if (!valid.length) { toast.error('Nothing to embed. Generate first.'); return; }
    const includePreviews = previewEnabled && valid.some((e) => /\.e?ps$|\.ai$/i.test(e.file.name));
    // F3: the toasts/filename must not claim embedding when it doesn't
    // apply (toggle off, or the user can't embed) — the ZIP then holds
    // untouched originals.
    const embedCount = willEmbed ? valid.filter((e) => isEmbedFileAllowed(e.file.name, embedTypes)).length : 0;
    toast.info(zipStartToast({ embedCount, total: valid.length, includePreviews, embedEnabled: willEmbed }));
    try {
      // jszip loads on demand so the main bundle stays light — it's
      // only needed when the user actually downloads a ZIP.
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const embedErrors = [];
      let embeddedCount = 0;
      for (const entry of valid) {
        const meta = { title: entry.result.title || '', description: entry.result.description || '', keywords: entry.result.keywords || [] };
        const fileAllowed = isEmbedFileAllowed(entry.file.name, embedTypes);
        if (willEmbed && fileAllowed) {
          const { blob, embedded, reason } = await embedMetadataWithReport(entry.file, meta);
          if (embedded) {
            embeddedCount += 1;
          } else if (reason !== 'unsupported') {
            console.warn('Embed failed for', entry.file.name, reason);
            embedErrors.push(entry.file.name);
          }
          zip.file(entry.file.name, blob);
        } else {
          zip.file(entry.file.name, entry.file);
        }
        if (includePreviews && /\.e?ps$|\.ai$/i.test(entry.file.name)) {
          try {
            const { epsToJpgPreview } = await import('../services/epsConverter');
            const preview = await epsToJpgPreview(entry.file, settings.epsPpi || 200);
            if (willEmbed) {
              const { blob } = await embedMetadataWithReport(new File([preview.blob], entry.file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }), meta);
              zip.file(entry.file.name.replace(/\.[^.]+$/, '.jpg'), blob);
            } else {
              zip.file(entry.file.name.replace(/\.[^.]+$/, '.jpg'), preview.blob);
            }
          } catch {
            /* preview optional */
          }
        }
      }
      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = zipFileName(platform, willEmbed);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (embedErrors.length) {
        toast.warn(`ZIP ready but embed failed for ${embedErrors.length} file(s): ${embedErrors.slice(0, 3).join(', ')}${embedErrors.length > 3 ? '...' : ''}`);
      } else {
        // F3: the success toast counts files actually embedded, not all
        // files in the ZIP (MP4/WebP have no embed path by design).
        toast.success(zipDoneToast({ embeddedCount, total: valid.length, embedEnabled: willEmbed }));
      }
    } catch (e) {
      toast.error(e.message || 'Embed failed.');
    }
  }

  async function handleRetryFailed() {
    const failedEntries = files.filter((f) => f.error);
    if (!failedEntries.length) return;
    if (!currentUser) { setShowAuth(true); return; }
    if (blocked) { toast.error('Your account is blocked.'); return; }
    if (!admin && credits < failedEntries.length) {
      toast.error(`Need ${failedEntries.length} credits, you have ${credits}.`);
      return;
    }
    if (!ensureKeyConfigured()) return;

    setProcessing(true);
    setShowResultBar(true);
    abortRef.current.aborted = false;
    processingStartRef.current = Date.now();

    const targetIds = failedEntries.map((e) => e.id);
    setFiles((prev) => prev.map((f) => (targetIds.includes(f.id) ? { ...f, processing: true, error: null } : f)));
    setStats({ done: 0, total: failedEntries.length, success: 0, failed: 0, elapsedMs: 0 });

    const options = buildOptions();
    const fileObjects = failedEntries.map((e) => e.file);

    const { results } = await generateBulk(fileObjects, options, {
      concurrency: getBatchConcurrency({ isAdmin: admin, plan: userDoc?.plan || 'free' }),
      shouldAbort: () => abortRef.current.aborted,
      onCompressed: (idx, info) => {
        const targetId = targetIds[idx];
        setFiles((prev) => prev.map((f) => (f.id === targetId ? { ...f, compressedSize: info.compressedSize } : f)));
      },
      onProgress: ({ done, total, success, failed, index, result }) => {
        const elapsedMs = Date.now() - processingStartRef.current;
        setStats({ done, total, success, failed, elapsedMs });
        const targetId = targetIds[index];
        setFiles((prev) => prev.map((f) =>
          f.id === targetId
            ? { ...f, processing: false, result: result?.error ? null : result, error: result?.error || null, errorInfo: result?.errorInfo || null }
            : f,
        ));
      },
    });

    setFiles((prev) => prev.map((f) => ({ ...f, processing: false })));

    const successCount = results.filter((r) => r && !r.error).length;
    if (!admin && successCount > 0) {
      // One batched write (see handleGenerateAll): sequential per-unit
      // charges landed one by one and the header balance crept down.
      // G-2: a failed charge must be VISIBLE (see handleGenerateAll).
      try { await consumeCredits(currentUser.uid, successCount * DEFAULT_GENERATION_COST, { generations: successCount }); } catch (err) {
        console.error('Credit charge failed for Retry Failed:', err);
        toast.error('Credit charge failed — this run was not charged. Please check your balance and try again.');
      }
    }
    for (const r of results) {
      if (!r || r.error) {
        logUsage({
          uid: currentUser.uid,
          email: currentUser.email,
          tool: mode === 'img2prompt' ? 'promptGen' : 'generator',
          provider: 'unknown',
          credits: 0,
          count: 1,
          status: 'fail',
          errorReason: r?.error || 'Retry still failed.',
        });
        continue;
      }
      try {
        await recordHistory(currentUser.uid, {
          filename: r.filename,
          mode,
          platform,
          title: r.title || null,
          description: r.description || null,
          keywords: r.keywords || null,
          prompt: r.prompt || null,
        });
      } catch {}
      logUsage({
        uid: currentUser.uid,
        email: currentUser.email,
        tool: mode === 'img2prompt' ? 'promptGen' : 'generator',
        provider: r.provider || 'unknown',
        model: r.model || '',
        credits: admin ? 0 : DEFAULT_GENERATION_COST,
        count: 1,
        status: 'success',
      });
    }
    if (successCount > 0) {
      try { await refreshUserDoc(); } catch {}
    }

    setProcessing(false);
    if (abortRef.current.aborted) {
      toast.info('Stopped. Partial results kept.');
    } else if (successCount > 0) {
      toast.success(`Recovered ${successCount}/${results.length} failed file${results.length === 1 ? '' : 's'}.`);
    } else {
      toast.error('Retry still failed. Check API keys or quota.');
    }
  }

  const successCount = files.filter((f) => f.result).length;
  const failedCount = files.filter((f) => f.error).length;
  const canGenerate = files.length > 0 && !processing;

  // F2: what the success popup's ZIP button may do. Metadata mode only;
  // disabled with a reason when nothing in this batch can be embedded.
  const modalEmbedCount = files.filter((f) => f.result && isEmbedFileAllowed(f.file.name, embedTypes)).length;
  const modalZipDisabledReason = mode !== 'metadata'
    ? null
    : !embedFeatureEnabled
      ? 'Embedding is turned off'
      : !canEmbed
        ? 'Embedding is not available on your plan'
        : !embedEnabled
          ? 'Turn on Embed to download embedded files'
          : modalEmbedCount === 0
            ? 'None of these files can be embedded'
            : null;

  return (
    <div className="flex flex-col lg:flex-row gap-4">
      <GeneratorControls
        mode={mode}
        setMode={handleModeChange}
        platform={platform}
        setPlatform={setPlatform}
        settings={settings}
        updateSetting={updateSetting}
        onOpenApiKeys={() => navigate('/api')}
        successModalHidden={successModalHidden}
        onShowSuccessModalAgain={showSuccessModalAgain}
      />

      {/* P10: upload zone first on phones; the controls sidebar leads on lg+. */}
      <main className="flex-1 min-w-0 space-y-5 order-1 lg:order-2">
        {/* Upload zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative rounded-2xl bg-white dark:bg-gray-900 border-2 border-dashed cursor-pointer transition-all ${
            dragOver ? 'border-green-400 bg-green-50/50 dark:bg-green-900/10' : 'border-gray-200 dark:border-gray-700'
          }`}
        >
          <input ref={fileInputRef} type="file" multiple accept={GENERATOR_ACCEPT} className="hidden" onChange={onPickFiles} />
          <div className="px-6 py-10 flex flex-col items-center text-center">
            <div className="flex items-center gap-2 mb-3">
              <Upload size={16} />
              <p className="text-sm font-bold uppercase tracking-wider">Upload Files</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5 mb-4">
              {GENERATOR_FORMATS.map((tag) => (
                <span key={tag} className="px-2.5 py-0.5 rounded-full bg-gray-900 dark:bg-gray-800 text-white text-[10px] font-bold uppercase">
                  {tag}
                </span>
              ))}
            </div>
            <p className="text-sm text-gray-700 dark:text-gray-200">Drag &amp; drop files here, or <span className="underline">browse</span></p>
            <p className="text-[11px] text-gray-500 mt-1">Supports {GENERATOR_FORMATS_LABEL}</p>
          </div>
        </div>

        {/* Stats + actions strip — renders ALWAYS (2026-11-25): it used
            to be gated on `{files.length > 0 &&`, so a fresh page showed
            no Generate / Clear / Export actions at all. With zero files
            the actions stay visible but disabled with a reason. */}
        <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 px-4 py-3 flex flex-wrap items-center gap-3">
            <div className="text-[11px] text-gray-600 dark:text-gray-300 leading-tight">
              {(processing || showResultBar) ? (
                <>
                  <span className="text-gray-700 dark:text-gray-200 font-semibold">Processing: {stats.done}/{stats.total}</span>
                  <span className="mx-1 text-gray-300">|</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Success: {stats.success}</span>
                  <span className="mx-1 text-gray-300">|</span>
                  <span className={stats.failed ? 'text-red-500 font-semibold' : 'text-gray-500'}>Failed: {stats.failed}</span>
                  <span className="mx-1 text-gray-300">|</span>
                  <span className="text-blue-600 dark:text-blue-400 font-semibold">
                    {Math.floor(stats.elapsedMs / 60000)}m {Math.floor((stats.elapsedMs % 60000) / 1000)}s
                  </span>
                  {stats.done > 0 && (
                    <>
                      <span className="mx-1 text-gray-300">|</span>
                      <span className="text-purple-600 dark:text-purple-400 font-semibold">
                        ~{(stats.elapsedMs / stats.done / 1000).toFixed(1)}s/file
                      </span>
                    </>
                  )}
                </>
              ) : (
                <>
                  <span className="text-gray-700 dark:text-gray-200 font-semibold">{files.length} file{files.length === 1 ? '' : 's'} ready</span>
                  <span className="mx-1 text-gray-300">|</span>
                  <span>Total: {formatBytes(totalSize)}</span>
                </>
              )}
            </div>

            <div className="flex-1 min-w-[100px]" />

            {processing ? (
              <button
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-red-500 text-white hover:bg-red-600 transition-colors"
              >
                <StopCircle size={13} /> Stop
              </button>
            ) : (
              <button
                onClick={requestClearAll}
                disabled={files.length === 0}
                title={files.length === 0 ? 'Add files to clear' : undefined}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-red-500 text-white hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Trash2 size={13} /> Clear All
              </button>
            )}

            <button
              onClick={handleGenerateAll}
              disabled={!canGenerate}
              title={files.length ? undefined : 'Add files to generate'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
            >
              {processing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {processing ? 'Processing...' : `Generate All (${files.length})`}
            </button>

            {failedCount > 0 && !processing && (
              <button
                onClick={handleRetryFailed}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-amber-500 text-white hover:bg-amber-600 transition-colors"
                title="Re-run only the files that failed last time"
              >
                <RefreshCw size={13} /> Retry Failed ({failedCount})
              </button>
            )}

            {mode === 'metadata' && fileExtDropdownEnabled && (
              <label className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                <FileText size={13} />
                <span>File ext</span>
                {/* Light-mode fix (same root cause as the DPI select in
                    GeneratorControls): the site theme is class-based
                    (tailwind darkMode: 'class') but index.html declares
                    <meta name="color-scheme" content="light dark" />, so
                    the browser renders this native <select>'s option popup
                    from the OS scheme while the option text follows the
                    SITE theme. color-scheme on the select ties the native
                    popup to the site theme, and the explicit option classes
                    cover browsers that style options from the element
                    itself. Scoped to this one control. */}
                <select
                  value={exportExt}
                  onChange={(e) => setExportExt(e.target.value)}
                  className="bg-transparent focus:outline-none cursor-pointer uppercase tracking-wider [color-scheme:light] dark:[color-scheme:dark]"
                  title="Rewrites every exported filename to this extension"
                >
                  {EXPORT_FORMATS.map((ext) => (
                    <option key={ext || 'original'} value={ext} className="bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100">{EXPORT_FORMAT_LABELS[ext]}</option>
                  ))}
                </select>
              </label>
            )}

            <button
              onClick={exportNow}
              disabled={!successCount}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title={successCount ? (mode === 'img2prompt' ? 'Download all prompts as a .txt file' : `Export CSV for ${platform}`) : 'Generate first to export'}
            >
              <Download size={13} />
              {mode === 'img2prompt' ? 'Export TXT' : 'Export CSV'}
            </button>
            {/* P4: one toolbar block — the old code had three near-identical
                Embed / Preview / ZIP branches; only styling, title and the
                upgrade hint vary now. F7: the ZIP button always renders in
                metadata mode, even when embedding is off or unavailable —
                it just downloads a plain ZIP of the originals then. */}
            {mode === 'metadata' && (
              <>
                {embedFeatureEnabled && canEmbed && (
                  <label
                    className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-bold uppercase tracking-wider cursor-pointer select-none ${
                      embedEnabled
                        ? 'border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300'
                        : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                    }`}
                    title="Embed metadata into original files"
                  >
                    <input type="checkbox" checked={embedEnabled} onChange={(e) => setEmbedEnabled(e.target.checked)} className="accent-green-500 w-3 h-3" />
                    Embed metadata
                  </label>
                )}
                {embedFeatureEnabled && canEmbed && files.some((f) => /\.e?ps$|\.ai$/i.test(f.file?.name)) && (
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 cursor-pointer select-none" title="Add JPG preview image to ZIP for AI/EPS files">
                    <input type="checkbox" checked={previewEnabled} onChange={(e) => setPreviewEnabled(e.target.checked)} className="accent-blue-500 w-3 h-3" />
                    JPG preview
                  </label>
                )}
                <button
                  onClick={downloadEmbeddedZip}
                  disabled={!successCount}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-green-600 text-white hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  title={successCount ? (willEmbed ? 'Download ZIP with embedded metadata' : 'Download ZIP (no embedding)') : 'Generate first to download the ZIP'}
                >
                  <Download size={13} />
                  ZIP
                </button>
                {embedFeatureEnabled && !canEmbed && (
                  <button
                    type="button"
                    onClick={() => navigate('/pricing')}
                    className="text-[11px] text-amber-600 dark:text-amber-400 font-bold px-2 py-1 rounded bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
                    title="See plans with embedded metadata"
                  >
                    Upgrade to embed
                  </button>
                )}
              </>
            )}
        </div>

        {intake && (
          <div className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3.5 py-2.5">
            <Loader2 size={13} className="animate-spin text-green-500 shrink-0" />
            <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300">
              Adding files {intake.done}/{intake.total}…
            </span>
            <button
              onClick={() => { intakeCancelRef.current = true; }}
              className="ml-auto text-[11px] font-bold text-red-500 hover:underline shrink-0"
            >
              Cancel
            </button>
          </div>
        )}

        {/* File result list */}
        <div className="space-y-3">
          {files.map((entry) => (
            <FileResultRow
              key={entry.id}
              entry={entry}
              mode={mode}
              platform={platform}
              settings={settings}
              onRemove={() => removeFile(entry.id)}
              onRegenerate={() => handleRegenerate(entry.id)}
              onNavigate={navigate}
              busy={processing}
            />
          ))}
        </div>
      </main>

      <SuccessModal
        open={showSuccess}
        mode={mode}
        count={successCount}
        onClose={() => { setShowSuccess(false); setSuccessModalHidden(isSuccessModalHidden()); }}
        onDownload={exportNow}
        onDownloadZip={mode === 'metadata' ? downloadEmbeddedZip : undefined}
        zipDisabledReason={modalZipDisabledReason}
      />
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
      {/* B2-1: Clear All confirm — in-app modal, same portal/overlay
          pattern as SuccessModal (createPortal to document.body so no
          ancestor transform/filter stacking context can push the fixed
          overlay off-viewport). Backdrop click, Escape and Cancel all
          just close it and keep the files; only the red button clears. */}
      {showClearConfirm && createPortal(
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4 modal-overlay" onClick={() => setShowClearConfirm(false)}>
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 pt-5 pb-3 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold">Clear all files?</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">This removes every queued file and all generated results. This cannot be undone.</p>
              </div>
              <button type="button" onClick={() => setShowClearConfirm(false)} className="p-1 -mr-1 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="px-5 py-3 flex items-center justify-end gap-2 border-t border-gray-100 dark:border-gray-800">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmClearAll}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-red-500 text-white hover:bg-red-600 transition-colors"
              >
                <Trash2 size={13} /> Clear All
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function FileResultRow({ entry, mode, platform, onRemove, onRegenerate, onNavigate, busy, settings }) {
  const [copiedField, setCopiedField] = useState(null);
  const isPrompt = mode === 'img2prompt';
  const result = entry.result;
  const error = entry.error;
  const processing = entry.processing;

  const cardFields = getCardFields(platform, mode);
  const platformInfo = getPlatform(platform);

  function fieldValue(field) {
    if (!result) return '';
    if (field === 'keywords') {
      return Array.isArray(result.keywords) ? result.keywords.join(', ') : (result.keywords || '');
    }
    if (field === 'baseModel') return result.baseModel || 'leonardo';
    return result[field] || '';
  }

  function copy(text, field) {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1300);
  }

  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4">
      <div className="flex flex-col md:flex-row gap-4">
        <div className="md:w-40 flex-shrink-0">
          <ImagePreviewCard
            variant="media"
            src={entry.thumbnailUrl}
            loading={entry.thumbLoading}
            loadingLabel="Rendering…"
            fit="cover"
            aspect="square"
            transparent={!!entry.meta?.hasAlpha}
            fallback={(
              <div className="w-full h-full flex items-center justify-center text-gray-400">
                <FileText size={20} />
              </div>
            )}
            overlayActions={(
              <button
                onClick={onRemove}
                disabled={busy}
                className="w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 disabled:opacity-50 transition-colors"
                title="Remove"
              >
                <X size={11} />
              </button>
            )}
          />
          <p className="text-[11px] text-gray-700 dark:text-gray-300 font-semibold mt-1.5 truncate" title={entry.file.name}>
            {entry.file.name}
          </p>
          <p className="text-[10px] text-gray-500 dark:text-gray-400">
            Size: {formatBytes(entry.originalSize)}
            {entry.compressedSize != null && entry.compressedSize !== entry.originalSize && (
              <> · sent to AI: <span className="text-green-600 dark:text-green-400 font-semibold" title="Downscaled image sent to the AI — the original file is unchanged">{formatBytes(entry.compressedSize)}</span></>
            )}
          </p>
          {entry.meta && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {entry.meta.width > 0 && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                  {entry.meta.width}×{entry.meta.height}
                </span>
              )}
              {entry.meta.format && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                  {entry.meta.format}
                </span>
              )}
              {entry.meta.hasAlpha && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                  Alpha
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          {processing ? (
            <div className="h-full flex items-center justify-center text-gray-500 py-10">
              <Loader2 size={16} className="animate-spin mr-2" /> Generating...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/10 px-4 py-3">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400 font-semibold">
                  <AlertCircle size={14} /> Generation failed
                </div>
                <button
                  type="button"
                  onClick={() => copy(error, 'error')}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 dark:text-red-400 hover:underline shrink-0"
                >
                  {copiedField === 'error' ? <Check size={11} /> : <Copy size={11} />}
                  {copiedField === 'error' ? 'Copied!' : 'Copy error'}
                </button>
              </div>
              {entry.errorInfo ? (
                <>
                  <p className="text-xs font-bold text-red-700 dark:text-red-300">{entry.errorInfo.title}</p>
                  <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed break-words whitespace-pre-wrap mt-0.5">{entry.errorInfo.description}</p>
                  {entry.errorInfo.hint && (
                    <p className="text-xs text-red-600/80 dark:text-red-300/70 leading-relaxed mt-1">{entry.errorInfo.hint}</p>
                  )}
                  {entry.errorInfo.actionText && entry.errorInfo.actionHref && (
                    <button
                      type="button"
                      onClick={() => onNavigate?.(entry.errorInfo.actionHref)}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-red-700 dark:text-red-300 underline underline-offset-2"
                    >
                      {entry.errorInfo.actionText} →
                    </button>
                  )}
                </>
              ) : (
                /* Full error, never truncated: the multi-provider summary
                   used to read as cut-off ("you have used up y…"). Long
                   messages wrap; the copy button keeps the exact text
                   reachable even for very long failures. */
                <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed break-words whitespace-pre-wrap">{error}</p>
              )}
            </div>
          ) : (
            <>
              {isPrompt ? (
                <>
                  {(() => {
                    const promptText = fieldValue('prompt');
                    const charCount = promptText.length;
                    const min = result?.promptBoundsMin;
                    const max = result?.promptBoundsMax;
                    // Colour the count green when the response landed in
                    // the requested band, amber when the LLM undershot
                    // the minimum (we surface it instead of hiding so
                    // the user knows the constraint wasn't honoured).
                    const inBounds = !Number.isFinite(min) || !Number.isFinite(max)
                      ? true
                      : charCount >= min && charCount <= max;
                    return (
                      <>
                        <Field
                          label={`Creative Prompt (${charCount} chars)`}
                          value={promptText}
                          placeholder="Prompt will appear here..."
                          rows={6}
                        />
                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[10px]">
                          <span className={`px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                            inBounds
                              ? 'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-300'
                              : 'bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300'
                          }`}>
                            {charCount} chars
                          </span>
                          {Number.isFinite(min) && Number.isFinite(max) && (
                            <span className="text-gray-500 dark:text-gray-400">
                              target {min}–{max}
                              {!inBounds && charCount < min && ' · LLM under-delivered'}
                            </span>
                          )}
                          <span className="text-gray-500 dark:text-gray-400">
                            · Source: "{entry.file.name}"
                          </span>
                        </div>
                      </>
                    );
                  })()}
                </>
              ) : (
                <>
                  <p className="text-[10px] text-gray-400 dark:text-gray-500 mb-2 flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 font-bold uppercase tracking-wider">{platformInfo.name}</span>
                    <span className="truncate">format · {cardFields.map((f) => CARD_FIELD_LABELS[f] || f).join(' · ')}</span>
                  </p>
                  {cardFields.map((field) => {
                    const value = fieldValue(field);
                    const labelBase = CARD_FIELD_LABELS[field] || field;
                    const placeholder = `${labelBase} will appear here...`;
                    const rows = field === 'description' ? 3 : field === 'keywords' ? 3 : field === 'prompt' ? 4 : 2;
                    // Title and keywords now carry strict user-configured
                    // bounds. We surface the current value (chars / count)
                    // in the field label and render a coloured badge below
                    // so it's obvious when the LLM under-delivered after
                    // truncation / retry.
                    if (field === 'title') {
                      const tMin = result?.titleBoundsMin;
                      const tMax = result?.titleBoundsMax;
                      const len = value.length;
                      const ok = !Number.isFinite(tMin) || !Number.isFinite(tMax)
                        ? true
                        : len >= tMin && len <= tMax;
                      return (
                        <div key={field}>
                          <Field
                            label={`${labelBase} (${len} chars)`}
                            value={value}
                            placeholder={placeholder}
                            rows={rows}
                          />
                          <BoundsBadge
                            current={len}
                            unit="chars"
                            min={tMin}
                            max={tMax}
                            ok={ok}
                          />
                        </div>
                      );
                    }
                    if (field === 'keywords') {
                      const kCount = Array.isArray(result?.keywords) ? result.keywords.length : 0;
                      const kMin = result?.keywordsBoundsMin;
                      const kMax = result?.keywordsBoundsMax;
                      const ok = !Number.isFinite(kMin) || !Number.isFinite(kMax)
                        ? true
                        : kCount >= kMin && kCount <= kMax;
                      return (
                        <div key={field}>
                          <Field
                            label={`${labelBase} (${kCount})`}
                            value={value}
                            placeholder={placeholder}
                            rows={rows}
                          />
                          <BoundsBadge
                            current={kCount}
                            unit="keywords"
                            min={kMin}
                            max={kMax}
                            ok={ok}
                          />
                        </div>
                      );
                    }
                    // Dreamstime measures the description in characters, so
                    // surface the same count/target badge the title gets.
                    // Word-mode platforms carry no bounds and stay plain.
                    if (field === 'description') {
                      const dMin = result?.descriptionBoundsMin;
                      const dMax = result?.descriptionBoundsMax;
                      const len = value.length;
                      const hasBounds = Number.isFinite(dMin) && Number.isFinite(dMax);
                      const ok = !hasBounds ? true : len >= dMin && len <= dMax;
                      return (
                        <div key={field}>
                          <Field
                            label={hasBounds ? `${labelBase} (${len} chars)` : labelBase}
                            value={value}
                            placeholder={placeholder}
                            rows={rows}
                          />
                          {hasBounds && (
                            <BoundsBadge
                              current={len}
                              unit="chars"
                              min={dMin}
                              max={dMax}
                              ok={ok}
                            />
                          )}
                        </div>
                      );
                    }
                    return (
                      <Field
                        key={field}
                        label={labelBase}
                        value={value}
                        placeholder={placeholder}
                        rows={rows}
                      />
                    );
                  })}
                  {platform === 'dreamstime' && result?.title && (() => {
                    const warns = validateDreamstime(result, {
                      categories: result.categories,
                      isAIGenerated: settings.isAIGenerated,
                    });
                    if (!warns.length) return null;
                    return (
                      <div className="mt-3 space-y-1.5">
                        {warns.map((w, i) => (
                          <div
                            key={i}
                            className={`flex items-start gap-1.5 text-[10px] leading-snug rounded-lg px-2 py-1.5 ${
                              w.level === 'error'
                                ? 'bg-red-50 dark:bg-red-900/10 text-red-600 dark:text-red-300'
                                : 'bg-amber-50 dark:bg-amber-900/10 text-amber-600 dark:text-amber-300'
                            }`}
                          >
                            <AlertCircle size={11} className="mt-0.5 flex-shrink-0" />
                            <span>{w.msg}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </>
              )}
            </>
          )}

          <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
            {isPrompt ? (
              <button
                onClick={() => copy(fieldValue('prompt'), 'prompt')}
                disabled={!result || processing}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 transition-colors"
              >
                {copiedField === 'prompt' ? <Check size={11} /> : <Copy size={11} />} Copy Prompt
              </button>
            ) : (
              <>
                {cardFields.map((field) => {
                  const value = fieldValue(field);
                  const labelBase = CARD_FIELD_LABELS[field] || field;
                  return (
                    <button
                      key={field}
                      onClick={() => copy(value, field)}
                      disabled={!result || processing || !value}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 transition-colors"
                    >
                      {copiedField === field ? <Check size={11} /> : <Copy size={11} />} Copy {labelBase}
                    </button>
                  );
                })}
              </>
            )}
            <div className="flex-1" />
            <button
              onClick={onRegenerate}
              disabled={processing || busy || !result}
              title={!result ? (error ? 'Use Retry Failed to try this file again' : 'Generate first to regenerate') : undefined}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              <RefreshCw size={11} /> Regenerate
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Coloured pill that surfaces the current length/count alongside the
// target the user configured. Rendered under title + keywords fields in
// metadata mode and (separately) under the prompt textarea in img2prompt
// mode. We deliberately show amber rather than hiding the result so the
// user knows a bound was missed.
function BoundsBadge({ current, unit, min, max, ok }) {
  const hasBounds = Number.isFinite(min) && Number.isFinite(max);
  return (
    <div className="flex flex-wrap items-center gap-2 -mt-2 mb-3 text-[10px]">
      <span className={`px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
        ok
          ? 'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-300'
          : 'bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300'
      }`}>
        {current} {unit}
      </span>
      {hasBounds && (
        <span className="text-gray-500 dark:text-gray-400">
          target {min}–{max}
          {!ok && current < min && ' · LLM under-delivered'}
        </span>
      )}
    </div>
  );
}

function Field({ label, value, placeholder, rows = 2 }) {
  return (
    <div className="mb-3 last:mb-0">
      <label className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1 mb-1">
        {label}
      </label>
      <textarea
        value={value}
        readOnly
        placeholder={placeholder}
        rows={rows}
        className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700 text-xs text-gray-800 dark:text-gray-200 placeholder-gray-400 font-medium focus:outline-none resize-none"
      />
    </div>
  );
}

function loadSettings() {
  try {
    const saved = localStorage.getItem('csvtree_workbench_settings');
    if (!saved) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(saved);
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    // Migrate users who saved the legacy single `promptLength` field
    // back when the prompt-length control was a single slider. We seed
    // both bounds off it so saved settings keep working without surprise.
    if (parsed && typeof parsed.promptLength === 'number'
        && (parsed.promptLengthMin == null && parsed.promptLengthMax == null)) {
      const span = Math.max(150, Math.round(parsed.promptLength * 0.4));
      merged.promptLengthMin = Math.max(50, parsed.promptLength - Math.round(span / 2));
      merged.promptLengthMax = Math.max(merged.promptLengthMin + 50, parsed.promptLength);
    }
    // Migrate legacy single `titleLength` (chars) — seed both bounds
    // around it with a small symmetric span so the saved preference
    // survives the upgrade.
    if (parsed && typeof parsed.titleLength === 'number'
        && (parsed.titleLengthMin == null && parsed.titleLengthMax == null)) {
      const half = Math.max(10, Math.round(parsed.titleLength * 0.3));
      merged.titleLengthMin = Math.max(20, parsed.titleLength - half);
      merged.titleLengthMax = Math.max(merged.titleLengthMin + 5, parsed.titleLength + Math.round(half / 2));
    }
    // Migrate legacy single `keywordsCount` (the old slider was max-only,
    // so we treat it as the new max and pick a min ~3 below).
    if (parsed && typeof parsed.keywordsCount === 'number'
        && (parsed.keywordsCountMin == null && parsed.keywordsCountMax == null)) {
      merged.keywordsCountMax = parsed.keywordsCount;
      merged.keywordsCountMin = Math.max(5, parsed.keywordsCount - 3);
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(s) {
  try { localStorage.setItem('csvtree_workbench_settings', JSON.stringify(s)); } catch {}
}
