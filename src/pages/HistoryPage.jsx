import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Clock, FileText, Loader2, Trash2, Copy, Check, Download, ChevronDown, ChevronUp } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { listHistory, deleteHistoryEntry } from '../services/userService';

export default function HistoryPage() {
  const { currentUser, loading: authLoading } = useAuth();
  const toast = useToast();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState({});
  const [copied, setCopied] = useState(null);

  const load = useCallback(async () => {
    if (!currentUser) {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await listHistory(currentUser.uid, 200);
      setRecords(data);
    } catch (err) {
      toast.error('Failed to load history.');
    }
    setLoading(false);
  }, [currentUser, toast]);

  useEffect(() => {
    if (!authLoading) load();
  }, [authLoading, load]);

  async function handleDelete(id) {
    if (!window.confirm('Delete this history entry?')) return;
    try {
      await deleteHistoryEntry(currentUser.uid, id);
      setRecords((prev) => prev.filter((r) => r.id !== id));
      toast.success('Deleted.');
    } catch {
      toast.error('Could not delete entry.');
    }
  }

  function copy(text, id) {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  }

  function exportCSV() {
    const valid = records.filter((r) => r.title || r.keywords);
    if (!valid.length) {
      toast.info('Nothing to export yet.');
      return;
    }
    const headers = ['Filename', 'Title', 'Description', 'Keywords', 'Mode', 'Platform', 'CreatedAt'];
    const rows = valid.map((r) => [
      r.filename || '',
      r.title || '',
      r.description || '',
      (r.keywords || []).join('; '),
      r.mode || '',
      r.platform || '',
      r.createdAt?.toDate?.()?.toISOString?.() || '',
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((c) => `"${(String(c) || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `csvtree-history-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${valid.length} entries.`);
  }

  if (!currentUser && !authLoading) {
    return (
      <PageLayout>
        <div className="text-center py-20">
          <FileText size={40} className="mx-auto text-gray-300 dark:text-gray-700 mb-3" />
          <h1 className="text-xl font-bold mb-1">Sign in to view your history</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">All your generations show up here once you're signed in.</p>
          <Link to="/" className="inline-block px-5 py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all">
            Back to Dashboard
          </Link>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
            <Clock size={20} className="text-green-600 dark:text-green-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Generation History</h1>
            <p className="text-gray-500 dark:text-gray-400 text-sm">Your last {records.length} generations</p>
          </div>
        </div>
        <button onClick={exportCSV}
          className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-green-500 hover:text-green-500 text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5">
          <Download size={12} /> Export CSV
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={24} className="text-green-500 animate-spin" />
        </div>
      ) : records.length === 0 ? (
        <div className="text-center py-16">
          <FileText size={48} className="text-gray-300 dark:text-gray-700 mx-auto mb-4" />
          <h2 className="text-lg font-medium text-gray-500 mb-2">No history yet</h2>
          <p className="text-sm text-gray-400 mb-6">Your metadata generations will appear here.</p>
          <Link to="/" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm bg-green-500 text-white hover:bg-green-600 font-semibold transition-all">
            Start Generating
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((record) => {
            const isExpanded = expanded[record.id];
            return (
              <div key={record.id} className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{record.filename || 'Unknown file'}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      {record.mode && <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-bold uppercase">{record.mode}</span>}
                      {record.platform && <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 font-bold uppercase">{record.platform}</span>}
                      <span className="text-xs text-gray-500">{record.createdAt?.toDate?.()?.toLocaleString?.() || ''}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setExpanded((p) => ({ ...p, [record.id]: !p[record.id] }))}
                      className="p-1.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                    <button onClick={() => handleDelete(record.id)}
                      className="p-1.5 rounded text-gray-400 hover:text-red-500 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {record.title && (
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-1 line-clamp-2">{record.title}</p>
                )}
                {record.keywords && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {(isExpanded ? record.keywords : record.keywords.slice(0, 10)).map((kw, i) => (
                      <span key={i} className="px-2 py-0.5 text-[10px] rounded bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 border border-green-200 dark:border-green-800">{kw}</span>
                    ))}
                    {!isExpanded && record.keywords.length > 10 && (
                      <span className="text-xs text-gray-400">+{record.keywords.length - 10} more</span>
                    )}
                  </div>
                )}

                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700 space-y-2">
                    {record.description && (
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Description</p>
                        <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">{record.description}</p>
                      </div>
                    )}
                    {record.prompt && (
                      <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Prompt</p>
                        <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed whitespace-pre-wrap">{record.prompt}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {record.title && (
                        <button onClick={() => copy(record.title, `t-${record.id}`)}
                          className="text-[10px] flex items-center gap-1 text-green-500 hover:text-green-600 font-semibold uppercase tracking-wider">
                          {copied === `t-${record.id}` ? <Check size={10}/> : <Copy size={10}/>} Title
                        </button>
                      )}
                      {record.keywords && (
                        <button onClick={() => copy(record.keywords.join(', '), `k-${record.id}`)}
                          className="text-[10px] flex items-center gap-1 text-green-500 hover:text-green-600 font-semibold uppercase tracking-wider">
                          {copied === `k-${record.id}` ? <Check size={10}/> : <Copy size={10}/>} Keywords
                        </button>
                      )}
                      {record.prompt && (
                        <button onClick={() => copy(record.prompt, `p-${record.id}`)}
                          className="text-[10px] flex items-center gap-1 text-green-500 hover:text-green-600 font-semibold uppercase tracking-wider">
                          {copied === `p-${record.id}` ? <Check size={10}/> : <Copy size={10}/>} Prompt
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </PageLayout>
  );
}
