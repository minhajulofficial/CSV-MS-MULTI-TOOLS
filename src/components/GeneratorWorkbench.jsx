import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Upload, X, Sparkles, RefreshCw, Copy, Check, Download, FileText,
  AlertCircle, Loader2, StopCircle, ChevronDown, ChevronUp, Trash2,
} from 'lucide-react';
import {
  generateMetadata, generateBulk,
  formatBytes,
  getSelectedProvider, getProvider, listKeysMasked,
} from '../services/aiApi';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { consumeCredits, recordHistory, isAdmin, DEFAULT_GENERATION_COST } from '../services/userService';
import { buildCSV, buildPromptCsv, downloadFile } from '../services/csvFormats';
import GeneratorControls from './GeneratorControls';
import ApiKeysModal from './ApiKeysModal';
import SuccessModal from './SuccessModal';
import AuthModal from './AuthModal';

const DEFAULT_SETTINGS = {
  // Metadata mode
  titleLength: 60,
  keywordsCount: 25,
  usePrefix: false,
  useSuffix: false,
  useNegativeTitle: false,
  useNegativeKeywords: false,
  // Prompt mode
  promptLength: 500,
  whiteBackground: false,
  cameraParameters: false,
  useNegativePrompt: false,
  // Hidden / advanced
  prefix: '',
  suffix: '',
  negativeTitleWords: '',
  negativeKeywords: '',
  negativePromptWords: '',
};

export default function GeneratorWorkbench() {
  const { currentUser, userDoc, refreshUserDoc } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState('metadata');
  const [platform, setPlatform] = useState('freepik');
  const [settings, setSettings] = useState(() => loadSettings());
  const [files, setFiles] = useState([]); // [{ id, file, originalSize, compressedSize, result, error, processing, thumbnailUrl }]
  const [processing, setProcessing] = useState(false);
  const [stats, setStats] = useState({ done: 0, total: 0, success: 0, failed: 0, etaSec: 0 });
  const [dragOver, setDragOver] = useState(false);
  const [showApiKeys, setShowApiKeys] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [exportPlatform] = useState('freepik');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const fileInputRef = useRef();
  const abortRef = useRef({ aborted: false });
  const processingStartRef = useRef(0);

  const admin = isAdmin(currentUser);
  const credits = admin ? Infinity : (userDoc?.credits ?? 0);
  const blocked = userDoc?.blocked === true;
  const totalSize = useMemo(() => files.reduce((s, f) => s + (f.file?.size || 0), 0), [files]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Cleanup thumbnail URLs on unmount.
  useEffect(() => {
    return () => {
      files.forEach((f) => { try { URL.revokeObjectURL(f.thumbnailUrl); } catch {} });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateSetting(key, value) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function makeFileEntries(arr) {
    return arr.map((file) => ({
      id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      file,
      originalSize: file.size,
      compressedSize: null,
      result: null,
      error: null,
      processing: false,
      thumbnailUrl: file.type?.startsWith('image/') ? URL.createObjectURL(file) : null,
    }));
  }

  function addFiles(arr) {
    const accepted = arr.filter((f) =>
      f.type?.startsWith('image/') || f.type?.startsWith('video/') || /\.(svg|eps)$/i.test(f.name)
    );
    if (!accepted.length) {
      toast.error('No supported files. Use JPG, PNG, MP4, SVG or EPS.');
      return;
    }
    setFiles((prev) => [...prev, ...makeFileEntries(accepted)].slice(0, 100));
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

  function clearAll() {
    files.forEach((f) => { try { URL.revokeObjectURL(f.thumbnailUrl); } catch {} });
    setFiles([]);
    setStats({ done: 0, total: 0, success: 0, failed: 0, etaSec: 0 });
  }

  function buildOptions() {
    const titleWords = Math.max(3, Math.min(15, Math.round(settings.titleLength / 6)));
    return {
      mode,
      platform,
      titleMin: Math.max(3, titleWords - 2),
      titleMax: Math.max(titleWords + 2, 8),
      kwMin: Math.max(5, settings.keywordsCount - 3),
      kwMax: settings.keywordsCount,
      descMin: 12, descMax: 30,
      singleWordKw: false,
      silhouette: false,
      transparent: false,
      customPrompt: '',
      promptLength: settings.promptLength,
      whiteBackground: settings.whiteBackground,
      cameraParameters: settings.cameraParameters,
      negativePromptWords: settings.useNegativePrompt ? settings.negativePromptWords : '',
      prefix: settings.usePrefix ? settings.prefix : '',
      suffix: settings.useSuffix ? settings.suffix : '',
      negativeTitleWords: settings.useNegativeTitle ? settings.negativeTitleWords : '',
      negativeKeywords: settings.useNegativeKeywords ? settings.negativeKeywords : '',
    };
  }

  function ensureKeyConfigured() {
    const provider = getSelectedProvider();
    const keys = listKeysMasked(provider);
    if (!keys.length) {
      toast.error(`No ${getProvider(provider).name} key. Add one first.`);
      setShowApiKeys(true);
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
    abortRef.current.aborted = false;
    processingStartRef.current = Date.now();

    // Mark all queued.
    setFiles((prev) => prev.map((f) => ({ ...f, processing: true, error: null })));
    setStats({ done: 0, total: files.length, success: 0, failed: 0, etaSec: estimateEta(files.length) });

    const options = buildOptions();
    const fileObjects = files.map((f) => f.file);

    const { results } = await generateBulk(fileObjects, options, {
      concurrency: 5,
      shouldAbort: () => abortRef.current.aborted,
      onCompressed: (idx, info) => {
        setFiles((prev) => prev.map((f, i) => (i === idx ? { ...f, compressedSize: info.compressedSize } : f)));
      },
      onProgress: ({ done, total, success, failed, index, result }) => {
        const elapsed = (Date.now() - processingStartRef.current) / 1000;
        const remaining = total - done;
        const etaSec = done === 0 ? estimateEta(total) : Math.round((elapsed / done) * remaining);
        setStats({ done, total, success, failed, etaSec });
        setFiles((prev) => prev.map((f, i) =>
          i === index
            ? { ...f, processing: false, result: result?.error ? null : result, error: result?.error || null }
            : f,
        ));
      },
    });

    // Final settle: clear processing flag for any rows missed.
    setFiles((prev) => prev.map((f) => ({ ...f, processing: false })));

    // Bookkeeping (credits + history).
    const successCount = results.filter((r) => r && !r.error).length;
    if (!admin && successCount > 0) {
      for (let i = 0; i < successCount; i++) {
        try { await consumeCredits(currentUser.uid, DEFAULT_GENERATION_COST); } catch {}
      }
    }
    for (const r of results) {
      if (!r || r.error) continue;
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
    }
    if (successCount > 0) {
      try { await refreshUserDoc(); } catch {}
    }

    setProcessing(false);
    if (abortRef.current.aborted) {
      toast.info('Stopped. Partial results kept.');
    } else if (successCount > 0) {
      toast.success(`Generated ${successCount}/${results.length}.`);
      const skipModal = (() => {
        try { return localStorage.getItem('csvtree_hide_success_modal') === '1'; } catch { return false; }
      })();
      if (!skipModal) setShowSuccess(true);
    } else {
      toast.error('All generations failed. Check API keys.');
    }
  }

  async function handleRegenerate(id) {
    if (!currentUser) { setShowAuth(true); return; }
    if (!ensureKeyConfigured()) return;
    const target = files.find((f) => f.id === id);
    if (!target) return;
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, processing: true, error: null } : f)));
    try {
      const result = await generateMetadata(target.file, buildOptions(), {
        onCompressed: (info) => {
          setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, compressedSize: info.compressedSize } : f)));
        },
      });
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, processing: false, result, error: null } : f)));
      if (!admin) {
        try { await consumeCredits(currentUser.uid, DEFAULT_GENERATION_COST); await refreshUserDoc(); } catch {}
      }
    } catch (err) {
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, processing: false, error: err.message } : f)));
      toast.error(err.message);
    }
  }

  function handleStop() {
    abortRef.current.aborted = true;
    toast.info('Stopping after current jobs...');
  }

  function exportCSV(platformOverride) {
    const valid = files.filter((f) => f.result).map((f) => ({ filename: f.file.name, ...f.result }));
    if (!valid.length) { toast.error('Nothing to export.'); return; }
    const platformId = platformOverride || exportPlatform;
    if (mode === 'img2prompt') {
      downloadFile(buildPromptCsv(valid), 'all-prompts.csv', 'text/csv;charset=utf-8');
    } else {
      const csv = buildCSV(platformId, valid);
      downloadFile(csv, `${platformId}-metadata.csv`, 'text/csv;charset=utf-8');
    }
    setExportMenuOpen(false);
  }

  const successCount = files.filter((f) => f.result).length;
  const canGenerate = files.length > 0 && !processing;

  return (
    <div className="flex flex-col lg:flex-row gap-4">
      <GeneratorControls
        mode={mode}
        setMode={setMode}
        platform={platform}
        setPlatform={setPlatform}
        settings={settings}
        updateSetting={updateSetting}
        onOpenApiKeys={() => setShowApiKeys(true)}
      />

      <main className="flex-1 min-w-0 space-y-3">
        {/* Upload zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative rounded-2xl bg-white dark:bg-gray-900 border-2 border-dashed cursor-pointer transition-all ${
            dragOver ? 'border-green-400 bg-green-50/50 dark:bg-green-900/10' : 'border-gray-200 dark:border-gray-800'
          }`}
        >
          <input ref={fileInputRef} type="file" multiple accept="image/*,video/*,.svg,.eps" className="hidden" onChange={onPickFiles} />
          <div className="px-6 py-10 flex flex-col items-center text-center">
            <div className="flex items-center gap-2 mb-3">
              <Upload size={16} />
              <p className="text-sm font-bold uppercase tracking-wider">Upload Files</p>
            </div>
            <div className="flex items-center gap-1.5 mb-4">
              {['Images', 'Videos', 'SVG', 'EPS'].map((tag) => (
                <span key={tag} className="px-2.5 py-0.5 rounded-full bg-gray-900 dark:bg-gray-800 text-white text-[10px] font-bold uppercase">
                  <FormatIcon tag={tag} /> {tag}
                </span>
              ))}
            </div>
            <p className="text-sm text-gray-700 dark:text-gray-200">Drag &amp; drop files here, or <span className="underline">browse</span></p>
            <p className="text-[11px] text-gray-500 mt-1">Supports image, video, SVG &amp; EPS · Max 100 files</p>
          </div>
        </div>

        {/* Stats + actions strip */}
        {files.length > 0 && (
          <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 px-4 py-3 flex flex-wrap items-center gap-3">
            <div className="text-[11px] text-gray-600 dark:text-gray-300 leading-tight">
              {processing ? (
                <>
                  <span className="text-gray-700 dark:text-gray-200 font-semibold">Processing: {stats.done}/{stats.total}</span>
                  <span className="mx-1 text-gray-300">|</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Success: {stats.success}</span>
                  <span className="mx-1 text-gray-300">|</span>
                  <span className={stats.failed ? 'text-red-500 font-semibold' : 'text-gray-500'}>Failed: {stats.failed}</span>
                  <span className="mx-1 text-gray-300">|</span>
                  <span>Concurrency: 5 files</span>
                  <span className="mx-1 text-gray-300">|</span>
                  <span>ETA: ~{stats.etaSec}s</span>
                </>
              ) : (
                <>
                  <span className="text-gray-700 dark:text-gray-200 font-semibold">{files.length} file{files.length === 1 ? '' : 's'} ready</span>
                  <span className="mx-1 text-gray-300">|</span>
                  <span>{mode === 'img2prompt' ? 'Single: 1 file per request' : 'Single: 1 file per request'}</span>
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
                onClick={clearAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-red-500 text-white hover:bg-red-600 transition-colors"
              >
                <Trash2 size={13} /> Clear All
              </button>
            )}

            <button
              onClick={handleGenerateAll}
              disabled={!canGenerate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
            >
              {processing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {processing ? 'Processing...' : `Generate All (${files.length})`}
            </button>

            <div className="relative">
              <button
                onClick={() => setExportMenuOpen((v) => !v)}
                disabled={!successCount}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Download size={13} /> Export CSV
                {exportMenuOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>
              {exportMenuOpen && successCount > 0 && (
                <div className="absolute right-0 mt-1 w-44 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-lg z-10 overflow-hidden">
                  {(mode === 'img2prompt'
                    ? [{ id: 'prompts', name: 'Prompts CSV' }]
                    : [
                        { id: 'general',      name: 'General' },
                        { id: 'adobestock',   name: 'Adobe Stock' },
                        { id: 'shutterstock', name: 'Shutterstock' },
                        { id: 'freepik',      name: 'FreePik' },
                        { id: 'vecteezy',     name: 'Vecteezy' },
                      ]
                  ).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => exportCSV(p.id)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* File result list */}
        <div className="space-y-3">
          {files.map((entry) => (
            <FileResultRow
              key={entry.id}
              entry={entry}
              mode={mode}
              onRemove={() => removeFile(entry.id)}
              onRegenerate={() => handleRegenerate(entry.id)}
              busy={processing}
            />
          ))}
        </div>
      </main>

      <ApiKeysModal open={showApiKeys} onClose={() => setShowApiKeys(false)} />
      <SuccessModal
        open={showSuccess}
        mode={mode}
        count={successCount}
        onClose={() => setShowSuccess(false)}
        onDownload={() => exportCSV()}
      />
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}

function FileResultRow({ entry, mode, onRemove, onRegenerate, busy }) {
  const [copiedField, setCopiedField] = useState(null);
  const isPrompt = mode === 'img2prompt';
  const result = entry.result;
  const error = entry.error;
  const processing = entry.processing;

  const titleValue = result?.title || '';
  const keywordsValue = Array.isArray(result?.keywords) ? result.keywords.join(', ') : (result?.keywords || '');
  const promptValue = result?.prompt || '';
  const description = result?.description || '';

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
          <div className="relative aspect-square rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
            {entry.thumbnailUrl ? (
              <img src={entry.thumbnailUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-400">
                <FileText size={20} />
              </div>
            )}
            <button
              onClick={onRemove}
              disabled={busy}
              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 disabled:opacity-50 transition-colors"
              title="Remove"
            >
              <X size={11} />
            </button>
          </div>
          <p className="text-[11px] text-gray-700 dark:text-gray-300 font-semibold mt-1.5 truncate" title={entry.file.name}>
            {entry.file.name}
          </p>
          <p className="text-[10px] text-gray-500 dark:text-gray-400">
            Size: {formatBytes(entry.originalSize)}
            {entry.compressedSize != null && entry.compressedSize !== entry.originalSize && (
              <> → <span className="text-green-600 dark:text-green-400 font-semibold">{formatBytes(entry.compressedSize)}</span></>
            )}
          </p>
        </div>

        <div className="flex-1 min-w-0">
          {processing ? (
            <div className="h-full flex items-center justify-center text-gray-500 py-10">
              <Loader2 size={16} className="animate-spin mr-2" /> Generating...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/10 px-4 py-3">
              <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400 font-semibold mb-1">
                <AlertCircle size={14} /> Generation failed
              </div>
              <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed">{error}</p>
            </div>
          ) : (
            <>
              {isPrompt ? (
                <>
                  <Field
                    label="Creative Prompt"
                    value={promptValue}
                    placeholder="Prompt will appear here..."
                    rows={6}
                    onCopy={() => copy(promptValue, 'prompt')}
                    copied={copiedField === 'prompt'}
                  />
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1.5">
                    Source: Based on image "{entry.file.name}"
                  </p>
                </>
              ) : (
                <>
                  <Field
                    label="Title"
                    value={titleValue}
                    placeholder="Title will appear here..."
                    rows={2}
                    onCopy={() => copy(titleValue, 'title')}
                    copied={copiedField === 'title'}
                  />
                  <Field
                    label={`Keywords (${result?.keywords?.length || 0})`}
                    value={keywordsValue}
                    placeholder="Keywords will appear here..."
                    rows={3}
                    onCopy={() => copy(keywordsValue, 'keywords')}
                    copied={copiedField === 'keywords'}
                  />
                  {description && (
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1.5 italic line-clamp-2">{description}</p>
                  )}
                </>
              )}
            </>
          )}

          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
            <button
              onClick={() => copy(isPrompt ? promptValue : titleValue, 'a')}
              disabled={!result || processing}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 transition-colors"
            >
              {copiedField === 'a' ? <Check size={11} /> : <Copy size={11} />} Copy
            </button>
            {!isPrompt && (
              <button
                onClick={() => copy(keywordsValue, 'b')}
                disabled={!result || processing}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 transition-colors"
              >
                {copiedField === 'b' ? <Check size={11} /> : <Copy size={11} />} Copy
              </button>
            )}
            <div className="flex-1" />
            <button
              onClick={onRegenerate}
              disabled={processing || busy}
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

function Field({ label, value, placeholder, rows = 2, onCopy, copied }) {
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

function FormatIcon({ tag }) {
  // Mini visual prefix; returns nothing — we keep it lightweight.
  return null;
}

function loadSettings() {
  try {
    const saved = localStorage.getItem('csvtree_workbench_settings');
    return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(s) {
  try { localStorage.setItem('csvtree_workbench_settings', JSON.stringify(s)); } catch {}
}

function estimateEta(total) {
  // Roughly 3 sec per call at concurrency 5.
  return Math.max(3, Math.round((total / 5) * 3));
}
