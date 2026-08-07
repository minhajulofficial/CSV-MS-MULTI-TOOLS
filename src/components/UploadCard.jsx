import React, { useState, useRef, useCallback } from 'react';
import { Upload, X, Copy, Download, Loader2, Check, FileText, Image as ImageIcon, AlertCircle, Coins, LogIn, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { generateMetadata } from '../services/aiApi';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { consumeCredits, recordHistory, isAdmin, DEFAULT_GENERATION_COST } from '../services/userService';
import { logUsage } from '../services/usageService';
import { PLATFORMS, buildCSV, buildPromptTxt, buildPromptCsv, downloadFile } from '../services/csvFormats';
import AuthModal from './AuthModal';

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

export default function UploadCard({ mode, settings, platform }) {
  const { currentUser, userDoc, refreshUserDoc } = useAuth();
  const toast = useToast();
  const [files, setFiles] = useState([]);
  const [results, setResults] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [copied, setCopied] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [exportPlatform, setExportPlatform] = useState('general');
  const [exportExt, setExportExt] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const fileInputRef = useRef();

  const admin = isAdmin(currentUser);
  const credits = admin ? Infinity : (userDoc?.credits ?? 0);
  const blocked = userDoc?.blocked === true;

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = Array.from(e.dataTransfer.files).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/') || /\.(svg|ai|eps)$/i.test(f.name)
    );
    setFiles((prev) => [...prev, ...dropped]);
  }, []);

  function handleFileChange(e) {
    const selected = Array.from(e.target.files);
    setFiles((prev) => [...prev, ...selected]);
    e.target.value = '';
  }

  function removeFile(index) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function clearAll() {
    setFiles([]);
    setResults([]);
  }

  async function handleProcess() {
    if (!files.length) return;
    if (!currentUser) {
      setShowAuth(true);
      return;
    }
    if (blocked) {
      toast.error('Your account is blocked. Contact the admin from the Contact page.');
      return;
    }
    if (!admin && credits < files.length) {
      toast.error(`You need ${files.length} credits but have ${credits}. Top up to continue.`);
      return;
    }
    setProcessing(true);
    setResults([]);
    setProgress({ current: 0, total: files.length });

    const newResults = [];
    let consumed = 0;
    let creditWriteFailed = false;
    for (let i = 0; i < files.length; i++) {
      setProgress({ current: i + 1, total: files.length });
      try {
        const options = {
          mode,
          platform,
          titleMin: settings.titleMin,
          titleMax: settings.titleMax,
          kwMin: settings.kwMin,
          kwMax: settings.kwMax,
          descMin: settings.descMin,
          descMax: settings.descMax,
          singleWordKw: settings.singleWordKw,
          silhouette: settings.silhouette,
          transparent: settings.transparent,
          customPrompt: settings.useCustomPrompt ? settings.customPrompt : '',
          prohibitedWords: settings.useProhibitedWords ? settings.prohibitedWords : '',
        };
        const result = await generateMetadata(files[i], options);
        const entry = { filename: files[i].name, ...result, error: null, mode };
        newResults.push(entry);

        if (!admin) {
          try {
            await consumeCredits(currentUser.uid, DEFAULT_GENERATION_COST);
            consumed += DEFAULT_GENERATION_COST;
          } catch (err) {
            // Surface the failure rather than swallow it — earlier silent
            // catches were why "credit katse na" was never visible.
            creditWriteFailed = true;
            // eslint-disable-next-line no-console
            console.error('consumeCredits failed:', err);
          }
        }
        logUsage({
          uid: currentUser.uid,
          email: currentUser.email,
          tool: 'generator',
          provider: result?.provider || 'unknown',
          model: result?.model || '',
          credits: admin ? 0 : DEFAULT_GENERATION_COST,
          count: 1,
          status: 'success',
        });
        try {
          await recordHistory(currentUser.uid, {
            filename: entry.filename,
            mode,
            platform,
            title: entry.title || null,
            description: entry.description || null,
            keywords: entry.keywords || null,
            prompt: entry.prompt || null,
          });
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn('recordHistory failed:', err);
        }
      } catch (err) {
        newResults.push({ filename: files[i].name, error: err.message });
        logUsage({
          uid: currentUser.uid,
          email: currentUser.email,
          tool: 'generator',
          provider: 'unknown',
          credits: 0,
          count: 1,
          status: 'fail',
          errorReason: err?.message,
        });
      }
    }
    setResults(newResults);
    setProcessing(false);
    if (consumed > 0) {
      try { await refreshUserDoc(); } catch {}
    }
    const successCount = newResults.filter((r) => !r.error).length;
    if (successCount > 0) {
      toast.success(`Generated ${successCount}/${newResults.length} ${mode === 'img2prompt' ? 'prompts' : 'metadata sets'}.`);
    } else {
      toast.error('All generations failed. Check API keys in Settings.');
    }
    if (creditWriteFailed) {
      toast.error('Credit deduction failed (Firestore rules / network). Check console.');
    }
  }

  function copyText(text, id) {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  }

  function downloadCSV(platformOverride) {
    const valid = results.filter((r) => !r.error);
    if (!valid.length) return;
    const platformId = platformOverride || exportPlatform;
    const csv = buildCSV(platformId, valid, { exportExt });
    const suffix = exportExt ? `-${exportExt}` : '';
    downloadFile(csv, `${platformId}-metadata${suffix}.csv`, 'text/csv;charset=utf-8');
    setShowExportMenu(false);
  }

  function downloadPromptsTxt() {
    const valid = results.filter((r) => !r.error);
    if (!valid.length) return;
    downloadFile(buildPromptTxt(valid), 'all-prompts.txt', 'text/plain;charset=utf-8');
  }

  function downloadPromptsCsv() {
    const valid = results.filter((r) => !r.error);
    if (!valid.length) return;
    downloadFile(buildPromptCsv(valid), 'all-prompts.csv', 'text/csv;charset=utf-8');
  }

  const insufficientCredits = !admin && currentUser && credits < files.length && files.length > 0;

  return (
    <div className="space-y-4">
      {/* Credit warning */}
      {currentUser && !admin && credits === 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-3 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertCircle size={14} className="flex-shrink-0" />
          <span>You are out of credits.</span>
          <Link to="/credits" className="ml-auto px-2.5 py-1 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold uppercase tracking-wider">Top up</Link>
        </div>
      )}

      {/* Upload area */}
      <div
        className={`relative rounded-2xl border-2 border-dashed transition-all cursor-pointer ${
          dragOver
            ? 'border-green-400 bg-green-50 dark:bg-green-900/10'
            : 'border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/30'
        }`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input ref={fileInputRef} type="file" multiple accept="image/*,video/*,.svg,.ai,.eps" onChange={handleFileChange} className="hidden" />
        <div className="flex flex-col items-center justify-center py-16 px-4">
          <div className="w-14 h-14 rounded-full bg-green-50 dark:bg-green-900/20 flex items-center justify-center mb-4">
            <Upload size={24} className="text-green-500" />
          </div>
          <p className="text-lg font-extrabold text-gray-900 dark:text-white uppercase tracking-wider">Upload Assets</p>
          <p className="text-xs text-green-500 uppercase tracking-wider mt-1 font-semibold">Drag & Drop Images, Videos, SVG, AI or EPS</p>
          {currentUser && !admin && (
            <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-3 flex items-center gap-1">
              <Coins size={10} className="text-yellow-500" />
              {credits} credits available · 1 credit per generation
            </p>
          )}
        </div>
      </div>

      {/* File previews */}
      {files.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{files.length} file{files.length === 1 ? '' : 's'} ready</p>
            <button onClick={clearAll} className="text-[10px] text-gray-400 hover:text-red-500 uppercase tracking-wider transition-colors">Clear all</button>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2 mb-3">
            {files.map((file, i) => (
              <div key={i} className="relative group aspect-square rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                {file.type.startsWith('image/') || /\.svg$/i.test(file.name) ? (
                  <img src={URL.createObjectURL(file)} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <FileText size={16} className="text-gray-400" />
                  </div>
                )}
                <button onClick={(e) => { e.stopPropagation(); removeFile(i); }}
                  className="absolute top-0.5 right-0.5 p-0.5 rounded bg-red-500 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>

          <button onClick={handleProcess} disabled={processing}
            className="w-full py-3 rounded-xl text-sm font-bold uppercase tracking-wider bg-green-500 hover:bg-green-600 text-white disabled:opacity-40 flex items-center justify-center gap-2 transition-all">
            {processing ? (
              <><Loader2 size={14} className="animate-spin" /> Processing {progress.current}/{progress.total}</>
            ) : !currentUser ? (
              <><LogIn size={14} /> Sign in to generate</>
            ) : insufficientCredits ? (
              <>Need {files.length - credits} more credit{files.length - credits === 1 ? '' : 's'}</>
            ) : (
              <><ImageIcon size={14} /> Generate {mode === 'img2prompt' ? 'Prompt' : 'Metadata'} ({files.length} × 1 cr)</>
            )}
          </button>
        </div>
      )}

      {/* Results */}
      {results.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Results ({results.filter((r) => !r.error).length}/{results.length})</p>
            {results.some((r) => !r.error) && (
              <div className="flex items-center gap-2 flex-wrap">
                {mode === 'metadata' && (
                  <>
                    <label className="flex items-center gap-1 text-[11px] font-semibold text-gray-600 dark:text-gray-300 select-none">
                      <FileText size={11} />
                      File ext
                      <select
                        value={exportExt}
                        onChange={(e) => setExportExt(e.target.value)}
                        className="bg-transparent focus:outline-none cursor-pointer uppercase tracking-wider text-gray-700 dark:text-gray-200"
                        title="Rewrites every exported filename to this extension"
                      >
                        {EXPORT_FORMATS.map((ext) => (
                          <option key={ext || 'original'} value={ext}>{EXPORT_FORMAT_LABELS[ext]}</option>
                        ))}
                      </select>
                    </label>
                    <div className="relative">
                      <button
                        onClick={() => setShowExportMenu((s) => !s)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-[11px] font-semibold text-gray-700 dark:text-gray-200 hover:border-green-400 transition-colors"
                      >
                        {PLATFORMS.find((p) => p.id === exportPlatform)?.name || 'General'}
                        <ChevronDown size={12} />
                      </button>
                      {showExportMenu && (
                        <div className="absolute right-0 top-full mt-1 z-20 w-56 max-h-72 overflow-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg">
                          {PLATFORMS.map((p) => (
                            <button
                              key={p.id}
                              onClick={() => { setExportPlatform(p.id); setShowExportMenu(false); }}
                              className={`w-full text-left px-3 py-2 text-[11px] hover:bg-green-50 dark:hover:bg-green-900/20 ${exportPlatform === p.id ? 'bg-green-50 dark:bg-green-900/20 font-bold text-green-600' : 'text-gray-700 dark:text-gray-300'}`}
                            >
                              <div className="font-semibold">{p.name}</div>
                              <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate">{p.description}</div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => downloadCSV()}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-semibold transition-colors"
                    >
                      <Download size={12} /> CSV
                    </button>
                  </>
                )}
                {mode === 'img2prompt' && (
                  <>
                    <button
                      onClick={downloadPromptsTxt}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-semibold transition-colors"
                    >
                      <Download size={12} /> TXT
                    </button>
                    <button
                      onClick={downloadPromptsCsv}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-green-500 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 text-[11px] font-semibold transition-colors"
                    >
                      <Download size={12} /> CSV
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            {results.map((result, i) => (
              <div key={i} className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
                <p className="text-xs font-semibold text-gray-900 dark:text-white mb-2">{result.filename}</p>
                {result.error ? (
                  <p className="text-xs text-red-500">{result.error}</p>
                ) : mode === 'img2prompt' ? (
                  <div>
                    <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed whitespace-pre-wrap">{result.prompt || result.title}</p>
                    <button onClick={() => copyText(result.prompt || result.title, `prompt-${i}`)}
                      className="mt-2 flex items-center gap-1 text-xs text-green-500 hover:text-green-600 font-semibold transition-colors">
                      {copied === `prompt-${i}` ? <Check size={11} /> : <Copy size={11} />} {copied === `prompt-${i}` ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {result.title && (
                      <div>
                        <div className="flex items-center justify-between">
                          <p className="text-[9px] font-bold text-gray-400 uppercase">Title</p>
                          <button onClick={() => copyText(result.title, `title-${i}`)} className="text-green-500 hover:text-green-600">
                            {copied === `title-${i}` ? <Check size={10} /> : <Copy size={10} />}
                          </button>
                        </div>
                        <p className="text-xs text-gray-700 dark:text-gray-300">{result.title}</p>
                      </div>
                    )}
                    {result.description && (
                      <div>
                        <div className="flex items-center justify-between">
                          <p className="text-[9px] font-bold text-gray-400 uppercase">Description</p>
                          <button onClick={() => copyText(result.description, `desc-${i}`)} className="text-green-500 hover:text-green-600">
                            {copied === `desc-${i}` ? <Check size={10} /> : <Copy size={10} />}
                          </button>
                        </div>
                        <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">{result.description}</p>
                      </div>
                    )}
                    {result.keywords && result.keywords.length > 0 && (
                      <div>
                        <div className="flex items-center justify-between">
                          <p className="text-[9px] font-bold text-gray-400 uppercase">Keywords ({result.keywords.length})</p>
                          <button onClick={() => copyText(result.keywords.join(', '), `kw-${i}`)} className="text-green-500 hover:text-green-600">
                            {copied === `kw-${i}` ? <Check size={10} /> : <Copy size={10} />}
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {result.keywords.map((kw, j) => (
                            <span key={j} className="px-2 py-0.5 text-[10px] rounded bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 border border-green-200 dark:border-green-800">{kw}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}
