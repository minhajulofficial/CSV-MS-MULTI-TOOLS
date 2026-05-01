import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, getDocs, deleteDoc, doc, limit } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import { Clock, Trash2, Copy, Download, ChevronLeft, ChevronRight, Search, Loader2, ImageIcon, FileText, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AdBanner from '../components/AdBanner';

function HistoryCard({ item, onDelete, onCopy }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="relative rounded-xl overflow-hidden group">
      <div className="absolute inset-0 rounded-xl p-[1px] bg-gradient-to-br from-blue-500/20 via-purple-500/10 to-pink-500/20 opacity-60 group-hover:opacity-100 transition-opacity">
        <div className="w-full h-full rounded-xl bg-dark-800/95" />
      </div>

      <div className="relative z-10 p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            {item.thumbnailUrl ? (
              <img src={item.thumbnailUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-slate-700/50" />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-slate-800 flex items-center justify-center border border-slate-700/50">
                <ImageIcon size={20} className="text-slate-600" />
              </div>
            )}
            <div>
              <p className="text-sm font-medium text-white truncate max-w-[200px] sm:max-w-[300px]">
                {item.fileName || 'Untitled'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {item.platform || 'General'} &middot; {item.createdAt ? new Date(item.createdAt.seconds * 1000).toLocaleDateString() : 'Unknown date'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onCopy(item)}
              className="p-2 rounded-lg text-slate-500 hover:text-blue-400 hover:bg-blue-500/10 transition-all"
              title="Copy metadata"
            >
              <Copy size={14} />
            </button>
            <button
              onClick={() => onDelete(item.id)}
              className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
              title="Delete"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        {item.title && (
          <div className="mb-2">
            <span className="text-xs font-medium text-slate-500 uppercase">Title</span>
            <p className="text-sm text-slate-300 mt-0.5">{item.title}</p>
          </div>
        )}

        <button
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>

        {expanded && (
          <div className="mt-3 space-y-2 pt-3 border-t border-slate-700/50">
            {item.description && (
              <div>
                <span className="text-xs font-medium text-slate-500 uppercase">Description</span>
                <p className="text-sm text-slate-300 mt-0.5">{item.description}</p>
              </div>
            )}
            {item.keywords && (
              <div>
                <span className="text-xs font-medium text-slate-500 uppercase">Keywords</span>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {(typeof item.keywords === 'string' ? item.keywords.split(',') : item.keywords).map((kw, i) => (
                    <span key={i} className="px-2 py-0.5 bg-slate-800 rounded-md text-xs text-slate-400 border border-slate-700/50">
                      {kw.trim()}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function History() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const ITEMS_PER_PAGE = 12;

  useEffect(() => {
    async function loadHistory() {
      if (!currentUser) return;
      setLoading(true);
      try {
        const q = query(
          collection(db, 'users', currentUser.uid, 'history'),
          orderBy('createdAt', 'desc'),
          limit(100)
        );
        const snap = await getDocs(q);
        setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error('Failed to load history:', err);
      }
      setLoading(false);
    }
    loadHistory();
  }, [currentUser]);

  async function handleDelete(itemId) {
    if (!currentUser) return;
    try {
      await deleteDoc(doc(db, 'users', currentUser.uid, 'history', itemId));
      setItems((prev) => prev.filter((i) => i.id !== itemId));
    } catch (err) {
      console.error('Failed to delete:', err);
    }
  }

  function handleCopy(item) {
    const text = [
      item.title && `Title: ${item.title}`,
      item.description && `Description: ${item.description}`,
      item.keywords && `Keywords: ${typeof item.keywords === 'string' ? item.keywords : item.keywords.join(', ')}`,
    ]
      .filter(Boolean)
      .join('\n\n');
    navigator.clipboard.writeText(text);
  }

  function handleExportCSV() {
    const filtered = getFilteredItems();
    if (filtered.length === 0) return;

    const headers = ['File Name', 'Title', 'Description', 'Keywords', 'Platform', 'Date'];
    const rows = filtered.map((item) => [
      item.fileName || '',
      item.title || '',
      item.description || '',
      typeof item.keywords === 'string' ? item.keywords : (item.keywords || []).join('; '),
      item.platform || '',
      item.createdAt ? new Date(item.createdAt.seconds * 1000).toISOString() : '',
    ]);

    const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metadata-history-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function getFilteredItems() {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter(
      (item) =>
        (item.fileName || '').toLowerCase().includes(q) ||
        (item.title || '').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        (typeof item.keywords === 'string' ? item.keywords : (item.keywords || []).join(' ')).toLowerCase().includes(q)
    );
  }

  const filtered = getFilteredItems();
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paged = filtered.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);

  return (
    <div className="min-h-screen bg-dark-900">
      <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/')}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/50 transition-all"
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-3">
                <Clock size={24} className="text-blue-400" />
                Generation History
              </h1>
              <p className="text-sm text-slate-500 mt-1">{items.length} total generations</p>
            </div>
          </div>

          <button
            onClick={handleExportCSV}
            disabled={filtered.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-40 transition-all"
          >
            <Download size={16} />
            Export CSV
          </button>
        </div>

        {/* Top Ad */}
        <div className="mb-6">
          <AdBanner variant="leaderboard" adSlot="history-top" />
        </div>

        {/* Search */}
        <div className="relative mb-6">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(0); }}
            placeholder="Search by file name, title, or keywords..."
            className="w-full pl-11 pr-4 py-3 bg-dark-800/80 border border-slate-700/50 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
          />
        </div>

        {/* Content */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={32} className="text-blue-400 animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-20">
            <FileText size={48} className="mx-auto text-slate-700 mb-4" />
            <h3 className="text-lg font-medium text-slate-400 mb-2">No history yet</h3>
            <p className="text-sm text-slate-600 mb-6">Your generated metadata will appear here</p>
            <button
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all"
            >
              Start Generating
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20">
            <Search size={48} className="mx-auto text-slate-700 mb-4" />
            <h3 className="text-lg font-medium text-slate-400">No results found</h3>
            <p className="text-sm text-slate-600 mt-2">Try a different search term</p>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {paged.map((item) => (
                <HistoryCard key={item.id} item={item} onDelete={handleDelete} onCopy={handleCopy} />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-4 mt-8">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/50 disabled:opacity-30 transition-all"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="text-sm text-slate-500">
                  Page {page + 1} of {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/50 disabled:opacity-30 transition-all"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            )}
          </>
        )}

        {/* Bottom Ad */}
        <div className="mt-8">
          <AdBanner variant="banner" adSlot="history-bottom" />
        </div>
      </div>
    </div>
  );
}
