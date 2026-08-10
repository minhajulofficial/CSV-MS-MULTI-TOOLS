// Asset Tracker - import your own portfolio CSV (your real download stats).
// Rows are labelled as user-provided/observed — never presented as
// marketplace facts. Preview validates rows before anything is written.
import React, { useMemo, useRef, useState } from 'react';
import { X, Upload, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { parsePortfolioCsv } from '../../services/assetTracker';

const EXPECTED_COLUMNS = [
  'id, title, contributor, content_type, category, keywords, downloads, week_downloads, month_downloads, url',
];

export default function ImportCsvModal({ onClose, onImport }) {
  const fileRef = useRef(null);
  const [fileName, setFileName] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [parse, setParse] = useState(null);
  const [saving, setSaving] = useState(false);

  const preview = useMemo(() => parse?.assets?.slice(0, 4) || [], [parse]);

  function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = parsePortfolioCsv(String(reader.result || ''));
      setFileName(f.name);
      setParse(result);
    };
    reader.readAsText(f);
  }

  function onPasteChange(e) {
    const t = e.target.value;
    setPasteText(t);
    setFileName('');
    setParse(t ? parsePortfolioCsv(t) : null);
  }

  async function submit() {
    if (!parse?.assets?.length || saving) return;
    setSaving(true);
    try {
      await onImport(parse.assets);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 bg-black/50 backdrop-blur-sm">
      <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 w-full max-w-xl my-8 shadow-xl">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-gray-100 dark:border-gray-800">
          <div>
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <Upload size={14} className="text-green-500" /> Import your portfolio CSV
            </h3>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
              Your own download figures become <b>Observed / Imported</b> data — your real numbers, never fabricated.
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
            <X size={16} />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 p-4 text-center">
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
            <button
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold transition-colors"
            >
              <Upload size={12} /> Choose a .csv file
            </button>
            <p className="text-[10px] text-gray-400 mt-2">…or paste CSV text below.</p>
            <textarea
              value={pasteText}
              onChange={onPasteChange}
              placeholder={'Asset ID,Title,Contributor,Content Type,Category,Keywords,Downloads,7 Day,30 Day,URL'}
              rows={3}
              className="mt-2 w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-[11px] font-mono focus:outline-none focus:ring-2 focus:ring-green-500/40"
            />
          </div>

          {fileName && (
            <p className="text-[10px] text-emerald-600 font-bold">Read {fileName} ✓</p>
          )}

          <p className="text-[9px] text-gray-400 leading-relaxed">
            Expected columns (order flexible, keyed by header): <code>{EXPECTED_COLUMNS.join(' ')}</code>. If the file
            has no header row, use order: title, contributor, downloads.
          </p>

          {parse && (
            <div className="rounded-xl border border-gray-100 dark:border-gray-800 p-3">
              {parse.assets.length ? (
                <>
                  <p className="text-[11px] font-bold flex items-center gap-1.5 text-emerald-600">
                    <CheckCircle2 size={13} /> {parse.assets.length} rows ready to import
                  </p>
                  <ul className="mt-2 space-y-1">
                    {preview.map((a, i) => (
                      <li key={i} className="text-[10px] text-gray-600 dark:text-gray-300 flex items-center justify-between gap-2">
                        <span className="truncate">{a.title}</span>
                        <span className="shrink-0 text-gray-400 tabular-nums">
                          {a.perf.downloads.toLocaleString()} × {a.contributor}
                        </span>
                      </li>
                    ))}
                    {parse.assets.length > 4 && (
                      <li className="text-[10px] text-gray-400">…and {parse.assets.length - 4} more.</li>
                    )}
                  </ul>
                </>
              ) : (
                <p className="text-[11px] font-bold flex items-center gap-1.5 text-amber-600">
                  <AlertTriangle size={13} /> No valid rows found.
                </p>
              )}
              {parse.errors.length > 0 && (
                <div className="mt-2 max-h-24 overflow-y-auto space-y-0.5">
                  {parse.errors.map((er, i) => (
                    <p key={i} className="text-[9px] text-amber-600">{er}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 p-4 border-t border-gray-100 dark:border-gray-800">
          <button onClick={onClose} className="px-3 py-2 rounded-lg text-[11px] font-bold text-gray-500 hover:text-gray-700 dark:hover:text-gray-200">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!parse?.assets?.length || saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
            Import {parse?.assets?.length ? `${parse.assets.length} asset${parse.assets.length === 1 ? '' : 's'}` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}