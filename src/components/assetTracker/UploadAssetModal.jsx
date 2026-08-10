// Asset Tracker - add an asset manually: upload a real image preview
// (client-side base64, stored on the asset doc) plus metadata. The image is
// YOUR upload - a real asset you own, never a fake marketplace thumbnail.
import React, { useRef, useState } from 'react';
import { X, ImagePlus, Loader2 } from 'lucide-react';

function toDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export default function UploadAssetModal({ onClose, onSave }) {
  const fileRef = useRef(null);
  const [thumb, setThumb] = useState('');
  const [title, setTitle] = useState('');
  const [contributor, setContributor] = useState('');
  const [category, setCategory] = useState('Uncategorized');
  const [contentType, setContentType] = useState('photo');
  const [downloads, setDownloads] = useState('');
  const [keywords, setKeywords] = useState('');
  const [saving, setSaving] = useState(false);

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = await toDataUrl(f);
    setThumb(url);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
  }

  async function submit() {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const kw = keywords
        .split(/[,;]/)
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 8);
      const dl = Math.max(0, Number(downloads) || 0);
      await onSave({
        title: title.trim(),
        contributor: contributor.trim() || 'My portfolio',
        contentType,
        category,
        ai: 'unknown',
        keywords: kw,
        url: '',
        thumbUrl: thumb,
        perf: { downloads: dl, d7: 0, d30: 0, series: [dl] },
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-[11px] font-semibold text-gray-700 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-green-500/40';

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 bg-black/50 backdrop-blur-sm">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 w-full max-w-lg my-8 shadow-xl">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-gray-100 dark:border-gray-800">
          <div>
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <ImagePlus size={14} className="text-green-500" /> Add your asset
            </h3>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
              Upload a real image of your own work. Stored in your private data.
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
            <X size={16} />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
            <div
              onClick={() => fileRef.current?.click()}
              className="cursor-pointer rounded-xl border border-dashed border-gray-300 dark:border-gray-700 p-4 flex items-center justify-center gap-3 hover:border-green-400 transition-colors"
            >
              {thumb ? (
                <img src={thumb} alt="preview" className="max-h-40 rounded-lg" />
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-gray-400">
                  <ImagePlus size={14} /> Click to upload an image
                </span>
              )}
            </div>
          </div>

          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Asset title" className={inputCls} />
          <div className="grid grid-cols-2 gap-3">
            <input value={contributor} onChange={(e) => setContributor(e.target.value)} placeholder="Contributor (you)" className={inputCls} />
            <input
              value={downloads}
              onChange={(e) => setDownloads(e.target.value)}
              type="number"
              min="0"
              placeholder="Current downloads"
              className={inputCls}
            />
            <select value={contentType} onChange={(e) => setContentType(e.target.value)} className={inputCls}>
              {['photo', 'vector', 'video', '3d', 'template'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {['Uncategorized', 'Healthcare', 'Technology', 'Food & Drink', 'Finance', 'Education', 'Business', 'Fashion', 'Wellness'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <input
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            placeholder="Keywords (comma separated)"
            className={inputCls}
          />
        </div>

        <div className="flex items-center justify-end gap-2 p-4 border-t border-gray-100 dark:border-gray-800">
          <button onClick={onClose} className="px-3 py-2 rounded-lg text-[11px] font-bold text-gray-500 hover:text-gray-700 dark:hover:text-gray-200">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!title.trim() || saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <ImagePlus size={12} />}
            Save asset
          </button>
        </div>
      </div>
    </div>
  );
}