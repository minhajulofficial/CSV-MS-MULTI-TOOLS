// Microstock Intelligence - Exports view (Phase 8).
// Real-time list of export records stored in your own sub-collection.
// CSV/JSON content is stored with the record so it can be re-downloaded;
// PDF records (browser print) show a note, not the printed file.
import React, { useEffect, useState } from 'react';
import { Download, Trash2, FileText } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { subscribeExports, deleteResearch } from '../../../services/marketIntelService';
import { IntelCard, EmptyState, LoadingBlock } from '../IntelUi';

function fmtDate(v) {
  if (!v) return '-';
  const ms = typeof v.seconds === 'number' ? v.seconds * 1000 : v;
  return new Date(ms).toLocaleDateString() + ' ' + new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function ExportsView() {
  const { currentUser } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    if (!currentUser?.uid) {
      setRows([]);
      return undefined;
    }
    return subscribeExports(currentUser.uid, (snap) => {
      setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, [currentUser?.uid]);

  async function remove(id) {
    if (!currentUser) return;
    try {
      await deleteResearch(currentUser.uid, id);
      toast.success('Export record removed.');
    } catch {
      toast.error('Remove failed.');
    }
  }

  function redownload(r) {
    if (!r.content) {
      toast.info('Only metadata is stored here - PDF prints are not kept as files.');
      return;
    }
    const type = r.format === 'json' ? 'application/json' : 'text/csv;charset=utf-8';
    download(r.fileName || 'microstock-export', r.content, type);
    toast.success('Re-downloaded ' + (r.fileName || 'export'));
  }

  if (rows === null) return <LoadingBlock label="Loading exports…" />;

  if (!currentUser) {
    return <EmptyState title="Sign in to see exports" note="Export records are stored in your own sub-collection." />;
  }

  return (
    <div className="space-y-4">
      <IntelCard title="Exports" subtitle={rows.length + ' record(s)'}>
        {rows.length ? (
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-xl border border-gray-100 dark:border-gray-800 px-3 py-2">
                <span className="w-8 h-8 shrink-0 rounded-lg bg-gray-50 dark:bg-gray-800 flex items-center justify-center text-gray-400">
                  {r.format === 'pdf' ? <FileText size={14} /> : <Download size={14} />}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold">{r.fileName || 'export'}</span>
                    <span className="px-1.5 py-0.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[9px] font-bold text-gray-500 uppercase">
                      {r.format}
                    </span>
                  </div>
                  {r.summary && <p className="text-[10px] text-gray-500 mt-0.5 truncate">{r.summary}</p>}
                  <p className="text-[9px] text-gray-400 mt-0.5">{fmtDate(r.createdAt)}</p>
                </div>
                {r.content && (
                  <button onClick={() => redownload(r)} title="Re-download" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-[10px] font-bold hover:opacity-90 transition-opacity">
                    <Download size={11} /> Get
                  </button>
                )}
                {r.format === 'pdf' && <span className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-300 text-[9px] font-bold hidden sm:block">Print only</span>}
                <button onClick={() => remove(r.id)} title="Remove" className="p-1.5 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors">
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No exports yet" note="Generating metadata and exporting CSV/JSON records the export here so you can download it again later." />
        )}
      </IntelCard>
    </div>
  );
}