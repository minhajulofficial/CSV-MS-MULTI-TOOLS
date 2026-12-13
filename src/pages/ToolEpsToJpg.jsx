import React, { useCallback, useRef, useState } from 'react';
import { Upload, Download, FileImage, Trash2, Loader2, CheckCircle2, XCircle, Image, ZoomIn, X } from 'lucide-react';
import JSZip from 'jszip';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import { useToolGate } from '../hooks/useToolGate';
import ToolGateBanner, { CreditCostBadge } from '../components/ToolGateBanner';
import { epsToJpgPreview } from '../services/epsConverter';

const MAX_FILES = 100;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export default function ToolEpsToJpg() {
  const toast = useToast();
  const gate = useToolGate('epsToJpg');
  const fileInputRef = useRef(null);
  const [files, setFiles] = useState([]);
  // Output resolution is the user's pick (150 web preview · 300 stock ·
  // 600 large); quality 95. Changing it re-runs nothing until Convert.
  const [dpi, setDpi] = useState(() => {
    try { return Number(localStorage.getItem('csvtree_eps_dpi')) || 300; } catch { return 300; }
  });
  const [quality] = useState(95);
  const pickDpi = (v) => {
    setDpi(v);
    try { localStorage.setItem('csvtree_eps_dpi', String(v)); } catch { /* ignore */ }
    // Already-converted files are queued again at the new resolution.
    setFiles((prev) => prev.map((f) => (f.status === 'done' ? { ...f, status: 'pending' } : f)));
  };
  const [processing, setProcessing] = useState(false);
  const [preview, setPreview] = useState(null);

  const onPickFiles = useCallback((e) => {
    const arr = Array.from(e.target.files || []);
    const eps = arr.filter(f => /\.(eps|ai|ps|pdf)$/i.test(f.name));
    // EJ-9: say what was dropped instead of silently filtering it out.
    if (eps.length < arr.length) {
      toast.info(`Skipped ${arr.length - eps.length} unsupported file${arr.length - eps.length !== 1 ? 's' : ''} — only .eps, .ai, .ps and .pdf are accepted.`);
    }
    if (!eps.length) { toast.error('Upload .eps, .ai, .ps or .pdf files'); return; }
    // EJ-5: per-file size cap (25 MB, same as the Background Remover).
    const sized = eps.filter(f => {
      if (f.size > MAX_FILE_BYTES) {
        toast.error(`${f.name}: file too large (max 25 MB each).`);
        return false;
      }
      return true;
    });
    if (!sized.length) { e.target.value = ''; return; }
    // EJ-4: enforce the advertised 100-file session cap.
    const room = MAX_FILES - files.length;
    if (room <= 0) {
      toast.error(`Session limit reached — up to ${MAX_FILES} files per session.`);
      e.target.value = '';
      return;
    }
    let accepted = sized;
    if (sized.length > room) {
      accepted = sized.slice(0, room);
      toast.error(`Only ${room} more file${room !== 1 ? 's' : ''} fit — the ${MAX_FILES}-file session limit was reached (${sized.length - room} skipped).`);
    }
    setFiles(prev => [...prev, ...accepted.map(f => ({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      file: f, name: f.name, size: f.size, status: 'pending', blob: null, url: null, error: null,
    }))]);
    e.target.value = '';
  }, [toast, files]);

  // EJ-7: remove/clear are disabled while converting — removing a file
  // mid-run used to race convertAll's pending snapshot.
  const removeFile = useCallback((id) => {
    if (processing) return;
    setFiles(prev => { const f = prev.find(x => x.id === id); if (f?.url) URL.revokeObjectURL(f.url); return prev.filter(x => x.id !== id); });
  }, [processing]);

  const clearAll = useCallback(() => {
    if (processing) return;
    files.forEach(f => { if (f.url) URL.revokeObjectURL(f.url); }); setFiles([]);
  }, [files, processing]);

  const convertAll = useCallback(async () => {
    // EJ-2: in-page gate check (the route-level ToolGateGuard stays as well).
    if (!gate.allowed) { toast.error('Access denied.'); return; }
    const pending = files.filter(f => f.status === 'pending' || f.status === 'error');
    if (!pending.length) { toast.info('Nothing to convert'); return; }
    setProcessing(true);
    let done = 0;
    for (const entry of pending) {
      setFiles(prev => prev.map(x => x.id === entry.id ? { ...x, status: 'processing' } : x));
      try {
        // EJ-1: use the service layer (Ghostscript WASM → vectorRasterizer
        // → placeholder) instead of the old GS-only inline converter, so a
        // GS failure falls back to pdfjs / TIFF / embedded-JPEG instead of
        // erroring the file outright.
        const result = await epsToJpgPreview(entry.file, dpi, quality);
        if (!result || !result.blob) throw new Error('Conversion produced no output');
        // A placeholder canvas is not a conversion: mark the file as failed
        // rather than letting the user download a "Preview" stand-in image.
        if (result.placeholder) throw new Error('Could not render this file — no usable preview found');
        const blob = result.blob;
        const url = URL.createObjectURL(blob);
        setFiles(prev => prev.map(x => x.id === entry.id ? { ...x, status: 'done', blob, url, error: null } : x));
        done++;
      } catch (e) {
        setFiles(prev => prev.map(x => x.id === entry.id ? { ...x, status: 'error', error: e.message } : x));
      }
    }
    setProcessing(false);
    toast.success(`Converted ${done}/${pending.length} files`);
  }, [files, dpi, quality, toast, gate]);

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

  // EJ-3: the sub-MB branch used to say "MB" for kilobytes.
  const fmtSize = (b) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
  const doneCount = files.filter(f => f.status === 'done').length;
  const pendingCount = files.filter(f => f.status === 'pending' || f.status === 'error').length;
  const totalSize = files.reduce((s, f) => s + f.size, 0);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('epsToJpg') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[1200px] mx-auto px-4 py-6">
          {/* Header (EJ-2: the page had no <h1> and no in-page gate wiring) */}
          <header className="flex items-start gap-4 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 flex items-center justify-center shadow-lg shrink-0">
              <FileImage size={22} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-bold">EPS to JPG Converter</h1>
                <CreditCostBadge cost={gate.cost} />
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-2xl leading-relaxed">
                Convert Adobe Illustrator (.ai), Encapsulated PostScript (.eps), PostScript (.ps) and PDF files to full-color JPG images. Runs entirely in your browser — your files never leave your device.
              </p>
            </div>
          </header>

          <ToolGateBanner gate={gate} toolLabel="EPS to JPG Converter" onSignIn={() => window.location.href = '/login'} />

          {/* Upload Section */}
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-5 mb-4">
            <div className="flex items-center gap-2 mb-4">
              <Upload size={16} className="text-gray-400" />
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">Upload Files</h2>
            </div>
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('border-emerald-400', 'bg-emerald-50', 'dark:bg-emerald-950/20'); }}
              onDragLeave={e => { e.currentTarget.classList.remove('border-emerald-400', 'bg-emerald-50', 'dark:bg-emerald-950/20'); }}
              onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove('border-emerald-400', 'bg-emerald-50', 'dark:bg-emerald-950/20'); onPickFiles({ target: { files: e.dataTransfer.files } }); }}
              className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl p-10 text-center cursor-pointer hover:border-emerald-400 transition-colors"
            >
              <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 flex items-center justify-center mx-auto mb-4">
                <FileImage size={24} className="text-gray-400" />
              </div>
              <div className="flex items-center justify-center gap-2 mb-3">
                {['AI', 'EPS', 'PS', 'PDF'].map(ext => (
                  <span key={ext} className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">{ext}</span>
                ))}
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Drag & drop files, or <span className="text-emerald-600 dark:text-emerald-400 underline">browse</span>
              </p>
              <p className="text-[11px] text-gray-400 mt-1.5">Up to 100 files per session · 25 MB max each · {dpi} PPI JPG output</p>
            </div>
            <div className="mt-4 flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mr-1">Output size</span>
              {[{ v: 150, l: '150 PPI', d: 'Web preview' }, { v: 300, l: '300 PPI', d: 'Stock / print' }, { v: 600, l: '600 PPI', d: 'Extra large' }].map((o) => (
                <button key={o.v} type="button" disabled={processing} onClick={() => pickDpi(o.v)}
                  className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold transition-colors disabled:opacity-50 ${dpi === o.v
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-emerald-400'}`}>
                  {o.l} <span className={`font-medium ${dpi === o.v ? 'text-emerald-100' : 'text-gray-400'}`}>· {o.d}</span>
                </button>
              ))}
            </div>
            <input ref={fileInputRef} type="file" multiple accept=".eps,.ai,.ps,.pdf" className="hidden" onChange={onPickFiles} />
          </div>

          {/* Status Bar */}
          {files.length > 0 && (
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 px-5 py-3 mb-5 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  {files.length} file{files.length !== 1 ? 's' : ''} · {fmtSize(totalSize)}
                </span>
                {doneCount > 0 && (
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 size={12} /> {doneCount} processed
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={clearAll} disabled={processing} className="text-gray-400 hover:text-red-500 text-xs font-medium transition-colors px-2 py-1 disabled:opacity-40 disabled:cursor-not-allowed">
                  Clear
                </button>
                <button
                  onClick={convertAll}
                  disabled={processing || !pendingCount || !gate.allowed}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {processing ? <Loader2 size={12} className="animate-spin" /> : <Image size={12} />}
                  Convert ({pendingCount})
                </button>
                {doneCount > 0 && (
                  <button
                    onClick={downloadAll}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-xs font-semibold hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 transition-colors"
                  >
                    <Download size={12} /> Download All (ZIP)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Card Grid */}
          {files.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {files.map(entry => (
                <div key={entry.id} className="group bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden hover:border-gray-300 dark:hover:border-gray-700 transition-colors">
                  {/* Preview */}
                  <div className="relative bg-gray-100 dark:bg-gray-800/50 overflow-hidden">
                    {entry.url ? (
                      <img src={entry.url} alt={entry.name} className="w-full block" />
                    ) : (
                      <div className="aspect-[4/5] flex items-center justify-center">
                        <FileImage size={28} className="text-gray-300 dark:text-gray-600" />
                      </div>
                    )}
                    {/* Zoom icon — visible on touch/small screens and on keyboard focus, hover-only on larger screens (EJ-6) */}
                    {entry.url && (
                      <button
                        onClick={() => setPreview(entry)}
                        aria-label="Preview"
                        className="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/30 transition-colors opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                        title="Preview"
                      >
                        <span className="w-10 h-10 rounded-full bg-white/90 dark:bg-gray-900/90 flex items-center justify-center shadow-lg">
                          <ZoomIn size={18} className="text-gray-700 dark:text-gray-200" />
                        </span>
                      </button>
                    )}
                    {entry.status === 'done' && (
                      <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg">
                        <CheckCircle2 size={14} className="text-white" />
                      </div>
                    )}
                    {entry.status === 'processing' && (
                      <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-500 flex items-center justify-center shadow-lg">
                        <Loader2 size={14} className="text-white animate-spin" />
                      </div>
                    )}
                    {entry.status === 'error' && (
                      <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-red-500 flex items-center justify-center shadow-lg">
                        <XCircle size={14} className="text-white" />
                      </div>
                    )}
                    <button
                      onClick={() => removeFile(entry.id)}
                      disabled={processing}
                      aria-label="Remove file"
                      className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/50 dark:bg-black/60 flex items-center justify-center text-white hover:text-red-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                      title="Remove"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  {/* Info */}
                  <div className="p-3">
                    <p className="text-[11px] font-medium text-gray-700 dark:text-gray-300 truncate mb-0.5">{entry.name}</p>
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[10px] text-gray-400">{fmtSize(entry.size)}</span>
                      {entry.status === 'done' && <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Done</span>}
                      {entry.status === 'processing' && <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">Converting...</span>}
                      {entry.status === 'error' && <span className="text-[10px] text-red-500 dark:text-red-400 font-medium truncate max-w-[80px]">{entry.error}</span>}
                    </div>
                    {entry.status === 'done' ? (
                      <button
                        onClick={() => downloadOne(entry)}
                        className="w-full py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-[11px] font-semibold text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Download size={11} /> Download JPG
                      </button>
                    ) : entry.status === 'processing' ? (
                      <div className="w-full py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800/50 text-[11px] font-semibold text-gray-400 dark:text-gray-500 text-center">Processing...</div>
                    ) : entry.status === 'error' ? (
                      <button
                        onClick={convertAll}
                        disabled={processing}
                        className="w-full py-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 text-[11px] font-semibold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/30 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Retry
                      </button>
                    ) : (
                      <div className="w-full py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800/30 text-[11px] font-semibold text-gray-400 dark:text-gray-600 text-center">Pending</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Preview Modal */}
          {preview && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setPreview(null)}>
              <div className="relative max-w-4xl max-h-[90vh]" onClick={e => e.stopPropagation()}>
                <button
                  onClick={() => setPreview(null)}
                  className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white dark:bg-gray-800 flex items-center justify-center shadow-lg text-gray-600 dark:text-gray-300 hover:text-red-500 transition-colors z-10"
                >
                  <X size={16} />
                </button>
                <img src={preview.url} alt={preview.name} className="max-w-full max-h-[85vh] rounded-xl shadow-2xl object-contain" />
                <div className="text-center mt-3 text-xs text-gray-300">{preview.name}</div>
              </div>
            </div>
          )}
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>
      <Footer />
    </div>
  );
}
