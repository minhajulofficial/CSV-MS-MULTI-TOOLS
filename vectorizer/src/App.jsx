import React, { useState } from 'react';
import Topbar from './components/Topbar';
import ToolNav from './components/ToolNav';
import Footer from './components/Footer';
import { vectorizeImage } from './services/vectorEngine';

export default function App() {
  const [mode, setMode] = useState('single'); // single | bulk
  const [results, setResults] = useState([]);
  const [processing, setProcessing] = useState(false);

  async function handleFiles(list) {
    const arr = Array.from(list || []).filter((f) => /image\/(png|jpeg|gif|webp|bmp)/i.test(f.type));
    if (!arr.length) return;
    const batch = mode === 'single' ? arr.slice(0, 1) : arr.slice(0, 100);
    if (mode === 'single') setResults([]);
    for (const f of batch) await processOne(f);
  }

  async function processOne(file) {
    setProcessing(true);
    try {
      const { svg } = await vectorizeImage(file, { mode: 'color', colorCount: 16 });
      setResults((prev) => [...prev, { name: file.name, svg }]);
    } catch (e) {
      console.error(e);
    }
    setProcessing(false);
  }

  function download(svg, name, ext = 'svg') {
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name.replace(/\.[^.]+$/, '') + '.' + ext;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-5xl mx-auto px-4 py-6">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-green-600 text-white flex items-center justify-center text-sm">V</span>
              Vectorizer
            </h1>
            <div className="flex items-center gap-2 text-xs">
              <button type="button" onClick={() => setMode('single')} className={`px-3 py-1.5 rounded-lg font-bold ${mode === 'single' ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800'}`}>Single</button>
              <button type="button" onClick={() => setMode('bulk')} className={`px-3 py-1.5 rounded-lg font-bold ${mode === 'bulk' ? 'bg-green-600 text-white' : 'bg-gray-100 dark:bg-gray-800'}`}>Bulk (100)</button>
            </div>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); }}
            className="rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 p-8 text-center hover:border-green-500 transition-colors"
          >
            <p className="font-bold text-gray-700 dark:text-gray-200">Drag {mode === 'single' ? 'image' : 'images'} here or</p>
            <label className="mt-3 inline-block px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-bold cursor-pointer hover:bg-green-700">
              Browse
              <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/bmp" multiple={mode === 'bulk'} onChange={(e) => handleFiles(e.target.files)} className="hidden" />
            </label>
            <p className="text-xs text-gray-400 mt-2">PNG, JPG, GIF, WebP, BMP → SVG, PDF, EPS, DXF</p>
          </div>

          {processing && <p className="text-center text-sm text-green-600 mt-4">Processing...</p>}

          <div className="grid md:grid-cols-2 gap-4 mt-6">
            {results.map((r, i) => (
              <div key={i} className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-3">
                <p className="text-xs font-bold truncate mb-2">{r.name}</p>
                <div className="aspect-square bg-gray-50 dark:bg-gray-800 rounded-lg overflow-hidden border border-gray-100 dark:border-gray-700 flex items-center justify-center" dangerouslySetInnerHTML={{ __html: r.svg }} style={{ maxHeight: 300 }} />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {['svg', 'pdf', 'eps', 'dxf'].map((ext) => (
                    <button key={ext} type="button" onClick={() => download(r.svg, r.name, ext)} className="px-2.5 py-1 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-[11px] font-bold uppercase">{ext}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <Footer />
      </main>
    </div>
  );
}
