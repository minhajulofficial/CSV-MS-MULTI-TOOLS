// Microstock Intelligence - History view (Phase 8).
// Real-time feed of your own research/credit actions (recorded when you
// use the module). Rows show action, cost and metadata; delete allowed.
import React, { useEffect, useState } from 'react';
import { Trash2, History } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import { subscribeResearchHistory, deleteResearch } from '../../../services/marketIntelService';
import { IntelCard, EmptyState, LoadingBlock } from '../IntelUi';

const ACTION_LABEL = {
  keywordResearch: 'Keyword Research',
  nicheAnalysis: 'Niche Analysis',
  imageAnalysis: 'Image Analysis',
  aiAnalyst: 'AI Market Analyst',
  contentIdeas: 'Content Ideas',
  promptGeneration: 'Prompt Generator',
  metadataGeneration: 'Metadata Generator',
  pdfReport: 'PDF Report',
};

function fmtDate(v) {
  if (!v) return '-';
  const ms = typeof v.seconds === 'number' ? v.seconds * 1000 : v;
  const d = new Date(ms);
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function HistoryView() {
  const { currentUser } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    if (!currentUser?.uid) {
      setRows([]);
      return undefined;
    }
    return subscribeResearchHistory(currentUser.uid, (snap) => {
      setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }, [currentUser?.uid]);

  async function remove(id) {
    if (!currentUser) return;
    try {
      await deleteResearch(currentUser.uid, id);
      toast.success('History entry removed.');
    } catch {
      toast.error('Remove failed.');
    }
  }

  if (rows === null) return <LoadingBlock label="Loading history…" />;

  if (!currentUser) {
    return <EmptyState title="Sign in to see history" note="History is recorded into your own sub-collection." />;
  }

  return (
    <div className="space-y-4">
      <IntelCard title="Research history" subtitle={rows.length + ' recorded action(s)'}>
        {rows.length ? (
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-xl border border-gray-100 dark:border-gray-800 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold">{ACTION_LABEL[r.action] || r.action}</span>
                    {r.cost > 0 && <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-300 text-[9px] font-bold">{r.cost} credit(s)</span>}
                  </div>
                  {(r.question || r.keyword || r.niche || r.fileName) && (
                    <p className="text-[10px] text-gray-500 mt-0.5 truncate">
                      {r.question || r.keyword || r.niche || r.fileName}
                    </p>
                  )}
                </div>
                <span className="text-[9px] text-gray-400 shrink-0">{fmtDate(r.createdAt)}</span>
                <button onClick={() => remove(r.id)} title="Remove" className="p-1 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors">
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={<History size={20} />} title="No history yet" note="Recording happens automatically when you use Market Intelligence actions (each action also costs credits if configured)." />
        )}
      </IntelCard>
    </div>
  );
}