import React, { useState, useRef, useCallback } from 'react';
import { Upload, X, Copy, Download, Loader2, Check, FileText, Image as ImageIcon, AlertCircle, Coins, LogIn } from 'lucide-react';
import { Link } from 'react-router-dom';
import { generateMetadata } from '../services/aiApi';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { consumeCredits, recordHistory, isAdmin, DEFAULT_GENERATION_COST } from '../services/userService';
import AuthModal from './AuthModal';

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
  const fileInputRef = useRef();

  const admin = isAdmin(currentUser);
  const credits = admin ? Infinity : (userDoc?.credits ?? 0);
  const blocked = userDoc?.blocked === true;

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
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
      toast.error('Your account is blocked. Contact support@csvtree.app.');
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
        };
        const result = await generateMetadata(files[i], options);
        const entry = { filename: files[i].name, ...result, error: null, mode };
        newResults.push(entry);

        if (!admin) {
          try {
            await consumeCredits(currentUser.uid, DEFAULT_GENERATION_COST);
            consumed += DEFAULT_GENERATION_COST;
          } catch {
            /* ignore */
          }
        }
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
        } catch {
          /* ignore */
        }
      } catch (err) {
        newResults.push({ filename: files[i].name, error: err.message });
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
  }

  function copyText(text, id) {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  }

  function downloadCSV() {
    const valid = results.filter((r) => !r.error);
    if (!valid.length) return;
    const headers = ['Filename', 'Title', 'Description', 'Keywords'];
    const rows = valid.map((r) => [r.filename, r.title || '', r.description || '', (r.keywords || []).join('; ')]);
    const csv = [headers, ...rows].map((row) => row.map((c) => `"${(c || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'metadata.csv';
    a.click();
    URL.revokeObjectURL(url);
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
        <input ref={fileInputRef} type="file" multiple accept="image/*,video/*" onChange={handleFileChange} className="hidden" />
        <div className="flex flex-col items-center justify-center py-16 px-4">
          <div className="w-14 h-14 rounded-full bg-green-50 dark:bg-green-900/20 flex items-center justify-center mb-4">
            <Upload size={24} className="text-green-500" />
          </div>
          <p className="text-lg font-extrabold text-gray-900 dark:text-white uppercase tracking-wider">Upload Assets</p>
          <p className="text-xs text-green-500 uppercase tracking-wider mt-1 font-semibold">Drag & Drop Images or Videos</p>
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
                {file.type.startsWith('image/') ? (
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
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Results ({results.filter((r) => !r.error).length}/{results.length})</p>
            {mode === 'metadata' && results.some((r) => !r.error) && (
              <button onClick={downloadCSV}
                className="flex items-center gap-1 text-xs font-semibold text-green-500 hover:text-green-600 transition-colors">
                <Download size={12} /> Download CSV
              </button>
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
