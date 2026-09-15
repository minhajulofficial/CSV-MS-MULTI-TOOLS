import React, { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Upload, Download, FileImage, Trash2, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import JSZip from 'jszip';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';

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
    if (!factory) { console.warn('[epsToJpg] GS factory not found'); return null; }
    _gsInstance = await factory({ noInitialRun: true, locateFile: (p) => `/gs/${p}` });
    if (!_gsInstance || !_gsInstance.FS || !_gsInstance.callMain) { console.warn('[epsToJpg] GS missing FS/callMain'); return null; }
    await _gsInstance.ready;
    return _gsInstance;
  } catch (e) { console.warn('[epsToJpg] GS init failed:', e); return null; }
}

async function convertEpsToJpg(file, dpi, quality) {
  const mod = await getGsInstance();
  if (!mod) throw new Error('Ghostscript WASM not loaded');
  const data = new Uint8Array(await file.arrayBuffer());
  const inN = '/input.eps', outN = '/output.jpg';
  try { mod.FS.unlink(inN); } catch {}
  try { mod.FS.unlink(outN); } catch {}
  mod.FS.writeFile(inN, data);
  mod.callMain([
    '-dSAFER', '-dBATCH', '-dNOPAUSE',
    '-dEPSCrop', '-dFIXEDMEDIA', '-sPAPERSIZE=a4',
    '-r' + dpi, '-sDEVICE=jpeg', '-dJPEGQ=' + quality,
    '-dColorDevice=true', '-dColorConversionStrategy=/RGB',
    '-dProcessColorModel=/DeviceRGB',
    '-sOutputFile=' + outN, inN,
  ]);
  const out = mod.FS.readFile(outN);
  try { mod.FS.unlink(inN); } catch {}
  try { mod.FS.unlink(outN); } catch {}
  if (!out || out.length < 100) throw new Error('GS produced empty output');
  return new Blob([out], { type: 'image/jpeg' });
}

export default function ToolEpsToJpg() {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [dpi, setDpi] = useState(200);
  const [quality, setQuality] = useState(95);
  const [processing, setProcessing] = useState(false);

  const onPickFiles = useCallback((e) => {
    const arr = Array.from(e.target.files || []);
    const eps = arr.filter(f => /\.(eps|ai|ps|pdf)$/i.test(f.name));
    if (!eps.length) { toast.error('Upload .eps, .ai, .ps or .pdf files'); return; }
    setFiles(prev => [...prev, ...eps.map(f => ({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      file: f, name: f.name, size: f.size, status: 'pending', blob: null, url: null, error: null,
    }))]);
    e.target.value = '';
  }, [toast]);

  const removeFile = useCallback((id) => {
    setFiles(prev => { const f = prev.find(x => x.id === id); if (f?.url) URL.revokeObjectURL(f.url); return prev.filter(x => x.id !== id); });
  }, []);

  const clearAll = useCallback(() => { files.forEach(f => { if (f.url) URL.revokeObjectURL(f.url); }); setFiles([]); }, [files]);

  const convertAll = useCallback(async () => {
    const pending = files.filter(f => f.status === 'pending' || f.status === 'error');
    if (!pending.length) { toast.info('Nothing to convert'); return; }
    setProcessing(true);
    let done = 0;
    for (const entry of pending) {
      setFiles(prev => prev.map(x => x.id === entry.id ? { ...x, status: 'processing' } : x));
      try {
        const blob = await convertEpsToJpg(entry.file, dpi, quality);
        const url = URL.createObjectURL(blob);
        setFiles(prev => prev.map(x => x.id === entry.id ? { ...x, status: 'done', blob, url, error: null } : x));
        done++;
      } catch (e) {
        setFiles(prev => prev.map(x => x.id === entry.id ? { ...x, status: 'error', error: e.message } : x));
      }
    }
    setProcessing(false);
    toast.success(`Converted ${done}/${pending.length} files`);
  }, [files, dpi, quality, toast]);

  const downloadOne = useCallback((entry) => {
    if (!entry.url) return;
    const a = document.createElement('a'); a.href = entry.url; a.download = entry.name.replace(/\.[^.]+$/, '.jpg');
    document.body.appendChild(a); a.click(); a.remove();
  }, []);

  const downloadAll = useCallback(async () => {
    const done = files.filter(f => f.status === 'done' && f.blob);
    if (!done.length) { toast.info('Nothing to download'); return; }
    const zip = new JSZip();
    done.forEach(f => zip.file(f.name.replace(/\.[^.]+$/, '.jpg'), f.blob));
    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a'); a.href = url; a.download = `eps-to-jpg-${Date.now()}.zip`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast.success(`ZIP downloaded (${done.length} files)`);
  }, [files, toast]);

  const fmtSize = (b) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
  const doneCount = files.filter(f => f.status === 'done').length;
  const pendingCount = files.filter(f => f.status === 'pending' || f.status === 'error').length;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('epsToJpg') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-3xl mx-auto px-4 py-8">
          <Link to="/tools" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-6 transition-colors">
            <ArrowLeft size={14} /> Back to Tools
          </Link>

          <div className="text-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-white flex items-center justify-center shadow-lg mx-auto mb-4">
              <FileImage size={26} />
            </div>
            <h1 className="text-2xl md:text-3xl font-bold mb-2">AI / EPS to JPG</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-lg mx-auto">
              Batch convert AI, EPS, PS and PDF files to full-color JPG. Runs 100% in your browser — no upload to any server.
            </p>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 md:p-6">
            {/* Settings row */}
            <div className="flex items-center gap-4 mb-4 flex-wrap">
              <div className="flex items-center gap-2">
                <label className="text-xs text-gray-500">DPI:</label>
                <select value={dpi} onChange={e => setDpi(Number(e.target.value))} className="text-xs bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-2 py-1.5">
                  <option value={72}>72</option>
                  <option value={150}>150</option>
                  <option value={200}>200</option>
                  <option value={300}>300</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-gray-500">Quality:</label>
                <select value={quality} onChange={e => setQuality(Number(e.target.value))} className="text-xs bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-2 py-1.5">
                  <option value={80}>80%</option>
                  <option value={90}>90%</option>
                  <option value={95}>95%</option>
                  <option value={100}>100%</option>
                </select>
              </div>
            </div>

            {/* Dropzone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('border-violet-400', 'bg-violet-50', 'dark:bg-violet-950/20'); }}
              onDragLeave={e => { e.currentTarget.classList.remove('border-violet-400', 'bg-violet-50', 'dark:bg-violet-950/20'); }}
              onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove('border-violet-400', 'bg-violet-50', 'dark:bg-violet-950/20'); onPickFiles({ target: { files: e.dataTransfer.files } }); }}
              className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl p-8 text-center cursor-pointer hover:border-violet-400 transition-colors"
            >
              <Upload size={28} className="mx-auto mb-2 text-gray-400" />
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Drag & drop files here</p>
              <p className="text-xs text-gray-400 mt-1">or click to browse</p>
            </div>
            <input ref={fileInputRef} type="file" multiple accept=".eps,.ai,.ps,.pdf" className="hidden" onChange={onPickFiles} />

            {/* File list */}
            {files.length > 0 && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                  <span>{files.length} file{files.length !== 1 ? 's' : ''} · {doneCount} done · {pendingCount} pending</span>
                  <div className="flex gap-2">
                    {doneCount > 0 && (
                      <button onClick={downloadAll} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-medium hover:bg-violet-700 transition-colors">
                        <Download size={12} /> Download ZIP
                      </button>
                    )}
                    <button onClick={clearAll} className="text-red-500 hover:text-red-600 text-xs">Clear All</button>
                  </div>
                </div>

                {files.map(entry => (
                  <div key={entry.id} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-800">
                    <div className="w-12 h-12 rounded-lg bg-gray-200 dark:bg-gray-700 overflow-hidden shrink-0 flex items-center justify-center">
                      {entry.url ? <img src={entry.url} alt="" className="w-full h-full object-cover" /> : <FileImage size={18} className="text-gray-400" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{entry.name}</p>
                      <p className="text-[10px] text-gray-400">{fmtSize(entry.size)}</p>
                      {entry.status === 'pending' && <span className="text-[10px] text-gray-400">Waiting...</span>}
                      {entry.status === 'processing' && <span className="text-[10px] text-violet-500 flex items-center gap-1"><Loader2 size={10} className="animate-spin" /> Converting...</span>}
                      {entry.status === 'done' && <span className="text-[10px] text-green-500 flex items-center gap-1"><CheckCircle2 size={10} /> Done</span>}
                      {entry.status === 'error' && <span className="text-[10px] text-red-500 flex items-center gap-1"><XCircle size={10} /> {entry.error}</span>}
                    </div>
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
                  <><Loader2 size={16} className="animate-spin" /> Converting...</>
                ) : (
                  <><FileImage size={16} /> Convert to JPG</>
                )}
              </button>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
