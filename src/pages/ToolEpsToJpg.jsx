import React, { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Upload, Download, FileImage, Trash2, Settings2, Loader2, CheckCircle2, XCircle, Package } from 'lucide-react';
import JSZip from 'jszip';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';

const DPI_PRESETS = [
  { label: '72 DPI (Screen)', value: 72 },
  { label: '150 DPI (Draft)', value: 150 },
  { label: '200 DPI (Good)', value: 200 },
  { label: '300 DPI (Print)', value: 300 },
];

const QUALITY_PRESETS = [
  { label: '80% (Small)', value: 80 },
  { label: '90% (Good)', value: 90 },
  { label: '95% (High)', value: 95 },
  { label: '100% (Max)', value: 100 },
];

let _gsInstance = null;

async function getGsInstance() {
  if (_gsInstance) return _gsInstance;
  try {
    if (typeof window.Module !== 'function' && !(window.exports && typeof window.exports.Module === 'function')) {
      await new Promise((resolve, reject) => {
        const s1 = document.createElement('script');
        s1.src = '/gs/browser.js';
        s1.onload = () => {
          const s2 = document.createElement('script');
          s2.src = '/gs/gs.js';
          s2.onload = resolve;
          s2.onerror = () => reject(new Error('gs.js load failed'));
          document.head.appendChild(s2);
        };
        s1.onerror = () => reject(new Error('browser.js load failed'));
        document.head.appendChild(s1);
      });
    }
    const factory = (window.exports && typeof window.exports.Module === 'function')
      ? window.exports.Module
      : typeof window.Module === 'function' ? window.Module : null;
    if (!factory) {
      console.warn('[epsToJpg] GS factory not found');
      return null;
    }
    _gsInstance = await factory({
      noInitialRun: true,
      locateFile: (path) => `/gs/${path}`,
    });
    if (!_gsInstance || !_gsInstance.FS || !_gsInstance.callMain) {
      console.warn('[epsToJpg] GS instance missing FS/callMain');
      return null;
    }
    await _gsInstance.ready;
    return _gsInstance;
  } catch (e) {
    console.warn('[epsToJpg] GS init failed:', e);
    return null;
  }
}

async function convertEpsToJpg(file, dpi, quality) {
  const mod = await getGsInstance();
  if (!mod) throw new Error('Ghostscript WASM not loaded');
  const epsData = new Uint8Array(await file.arrayBuffer());
  const inName = '/input.eps';
  const outName = '/output.jpg';
  try { mod.FS.unlink(inName); } catch {}
  try { mod.FS.unlink(outName); } catch {}
  mod.FS.writeFile(inName, epsData);
  mod.callMain([
    'gs', '-dSAFER', '-dBATCH', '-dNOPAUSE',
    '-dEPSCrop', '-dFIXEDMEDIA', '-sPAPERSIZE=a4',
    '-r' + dpi,
    '-sDEVICE=jpeg', '-dJPEGQ=' + quality,
    '-dColorDevice=true', '-dColorConversionStrategy=/RGB',
    '-dProcessColorModel=/DeviceRGB',
    '-sOutputFile=' + outName, inName,
  ]);
  const output = mod.FS.readFile(outName);
  try { mod.FS.unlink(inName); } catch {}
  try { mod.FS.unlink(outName); } catch {}
  if (!output || output.length < 100) throw new Error('GS produced empty output');
  return new Blob([output], { type: 'image/jpeg' });
}

export default function ToolEpsToJpg() {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [dpi, setDpi] = useState(200);
  const [quality, setQuality] = useState(95);
  const [processing, setProcessing] = useState(false);
  const [gsReady, setGsReady] = useState(false);
  const [gsLoading, setGsLoading] = useState(false);

  const ensureGs = useCallback(async () => {
    if (_gsInstance) { setGsReady(true); return true; }
    setGsLoading(true);
    try {
      const mod = await getGsInstance();
      setGsReady(!!mod);
      if (!mod) toast.error('Ghostscript WASM failed to load. Check your connection.');
      return !!mod;
    } catch {
      setGsReady(false);
      toast.error('Ghostscript load error');
      return false;
    } finally {
      setGsLoading(false);
    }
  }, [toast]);

  const onPickFiles = useCallback((e) => {
    const arr = Array.from(e.target.files || []);
    const eps = arr.filter(f => /\.(eps|ai|ps|pdf)$/i.test(f.name));
    if (!eps.length) { toast.error('Upload .eps, .ai, .ps or .pdf files'); return; }
    setFiles(prev => [...prev, ...eps.map(f => ({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      file: f,
      name: f.name,
      size: f.size,
      status: 'pending',
      blob: null,
      url: null,
      error: null,
    }))]);
    e.target.value = '';
  }, [toast]);

  const removeFile = useCallback((id) => {
    setFiles(prev => {
      const f = prev.find(x => x.id === id);
      if (f?.url) URL.revokeObjectURL(f.url);
      return prev.filter(x => x.id !== id);
    });
  }, []);

  const clearAll = useCallback(() => {
    files.forEach(f => { if (f.url) URL.revokeObjectURL(f.url); });
    setFiles([]);
  }, [files]);

  const convertOne = useCallback(async (entry) => {
    const blob = await convertEpsToJpg(entry.file, dpi, quality);
    const url = URL.createObjectURL(blob);
    return { blob, url };
  }, [dpi, quality]);

  const convertAll = useCallback(async () => {
    const pending = files.filter(f => f.status === 'pending' || f.status === 'error');
    if (!pending.length) { toast.info('Nothing to convert'); return; }
    const ok = await ensureGs();
    if (!ok) return;
    setProcessing(true);
    let done = 0;
    for (const entry of pending) {
      setFiles(prev => prev.map(x => x.id === entry.id ? { ...x, status: 'processing' } : x));
      try {
        const { blob, url } = await convertOne(entry);
        setFiles(prev => prev.map(x => x.id === entry.id ? { ...x, status: 'done', blob, url, error: null } : x));
        done++;
      } catch (e) {
        setFiles(prev => prev.map(x => x.id === entry.id ? { ...x, status: 'error', error: e.message } : x));
      }
    }
    setProcessing(false);
    toast.success(`Converted ${done}/${pending.length} files`);
  }, [files, ensureGs, convertOne, toast]);

  const downloadOne = useCallback((entry) => {
    if (!entry.url) return;
    const a = document.createElement('a');
    a.href = entry.url;
    a.download = entry.name.replace(/\.[^.]+$/, '.jpg');
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, []);

  const downloadAll = useCallback(async () => {
    const done = files.filter(f => f.status === 'done' && f.blob);
    if (!done.length) { toast.info('Nothing to download'); return; }
    const zip = new JSZip();
    done.forEach(f => {
      zip.file(f.name.replace(/\.[^.]+$/, '.jpg'), f.blob);
    });
    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eps-to-jpg-${Date.now()}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast.success(`ZIP downloaded (${done.length} files)`);
  }, [files, toast]);

  const formatSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const doneCount = files.filter(f => f.status === 'done').length;
  const pendingCount = files.filter(f => f.status === 'pending' || f.status === 'error').length;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('epsToJpg') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[1100px] mx-auto px-3 md:px-5 py-6">
          <Link to="/tools" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Tools
          </Link>

          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <FileImage size={22} />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold">AI / EPS to JPG</h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">FREE</span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Batch convert AI, EPS, PS and PDF files to full-color JPG using Ghostscript WASM. Runs 100% in your browser — no upload to any server.
              </p>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_260px] gap-5">
            {/* Main area */}
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5">
              {/* Dropzone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('border-violet-400', 'bg-violet-50', 'dark:bg-violet-950/20'); }}
                onDragLeave={e => { e.currentTarget.classList.remove('border-violet-400', 'bg-violet-50', 'dark:bg-violet-950/20'); }}
                onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove('border-violet-400', 'bg-violet-50', 'dark:bg-violet-950/20'); onPickFiles({ target: { files: e.dataTransfer.files } }); }}
                className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl p-8 text-center cursor-pointer hover:border-violet-400 transition-colors"
              >
                <Upload size={32} className="mx-auto mb-3 text-gray-400" />
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Drag & drop AI, EPS, PS or PDF files
                </p>
                <p className="text-xs text-gray-400 mt-1">or click to browse</p>
                <div className="flex items-center justify-center gap-2 mt-3">
                  {['AI', 'EPS', 'PS', 'PDF'].map(ext => (
                    <span key={ext} className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-500">{ext}</span>
                  ))}
                </div>
              </div>
              <input ref={fileInputRef} type="file" multiple accept=".eps,.ai,.ps,.pdf" className="hidden" onChange={onPickFiles} />

              {/* File list */}
              {files.length > 0 && (
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                    <span>{files.length} file{files.length !== 1 ? 's' : ''} · {doneCount} done · {pendingCount} pending</span>
                    <div className="flex gap-2">
                      {doneCount > 0 && (
                        <button onClick={downloadAll} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-medium hover:bg-violet-700 transition-colors">
                          <Package size={12} /> Download ZIP
                        </button>
                      )}
                      <button onClick={clearAll} className="text-red-500 hover:text-red-600 text-xs">Clear All</button>
                    </div>
                  </div>

                  {files.map(entry => (
                    <div key={entry.id} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                      {/* Thumbnail */}
                      <div className="w-16 h-16 rounded-lg bg-gray-200 dark:bg-gray-700 overflow-hidden shrink-0">
                        {entry.url ? (
                          <img src={entry.url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <FileImage size={20} className="text-gray-400" />
                          </div>
                        )}
                      </div>
                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{entry.name}</p>
                        <p className="text-[10px] text-gray-400">{formatSize(entry.size)}</p>
                        <div className="mt-1">
                          {entry.status === 'pending' && <span className="text-[10px] text-gray-400">Waiting...</span>}
                          {entry.status === 'processing' && <span className="text-[10px] text-violet-500 flex items-center gap-1"><Loader2 size={10} className="animate-spin" /> Converting...</span>}
                          {entry.status === 'done' && <span className="text-[10px] text-green-500 flex items-center gap-1"><CheckCircle2 size={10} /> Done</span>}
                          {entry.status === 'error' && <span className="text-[10px] text-red-500 flex items-center gap-1"><XCircle size={10} /> {entry.error}</span>}
                        </div>
                      </div>
                      {/* Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        {entry.status === 'done' && (
                          <button onClick={() => downloadOne(entry)} className="p-1.5 rounded-lg hover:bg-violet-100 dark:hover:bg-violet-900/30 text-violet-600 transition-colors" title="Download JPG">
                            <Download size={14} />
                          </button>
                        )}
                        <button onClick={() => removeFile(entry.id)} className="p-1.5 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 text-gray-400 hover:text-red-500 transition-colors" title="Remove">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Convert button */}
              {files.length > 0 && (
                <button
                  onClick={convertAll}
                  disabled={processing || !pendingCount}
                  className="mt-4 w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 text-white font-semibold text-sm hover:from-violet-700 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                >
                  {processing ? (
                    <><Loader2 size={16} className="animate-spin" /> Converting {pendingCount} files...</>
                  ) : (
                    <><FileImage size={16} /> Convert {pendingCount} file{pendingCount !== 1 ? 's' : ''} to JPG</>
                  )}
                </button>
              )}
            </div>

            {/* Settings sidebar */}
            <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 self-start">
              <div className="flex items-center gap-2 mb-4">
                <Settings2 size={16} className="text-gray-500" />
                <h3 className="text-sm font-semibold">Settings</h3>
              </div>

              {/* GS Status */}
              <div className="mb-4 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50">
                <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-1">Engine</p>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${gsReady ? 'bg-green-500' : gsLoading ? 'bg-yellow-500 animate-pulse' : 'bg-gray-400'}`} />
                  <span className="text-xs">{gsReady ? 'Ghostscript WASM Ready' : gsLoading ? 'Loading WASM (16MB)...' : 'Not loaded (converts on first use)'}</span>
                </div>
              </div>

              {/* DPI */}
              <div className="mb-4">
                <label className="text-[10px] text-gray-400 uppercase tracking-wide block mb-2">Resolution (DPI)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {DPI_PRESETS.map(p => (
                    <button
                      key={p.value}
                      onClick={() => setDpi(p.value)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${dpi === p.value ? 'bg-violet-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quality */}
              <div className="mb-4">
                <label className="text-[10px] text-gray-400 uppercase tracking-wide block mb-2">JPEG Quality</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {QUALITY_PRESETS.map(p => (
                    <button
                      key={p.value}
                      onClick={() => setQuality(p.value)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${quality === p.value ? 'bg-violet-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Info */}
              <div className="p-3 rounded-xl bg-violet-50 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-800/30">
                <p className="text-[11px] text-violet-700 dark:text-violet-300 leading-relaxed">
                  <strong>100% Client-Side:</strong> Your files never leave your browser. Ghostscript WASM renders PostScript/EPS with full color directly in your device.
                </p>
              </div>
            </aside>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
