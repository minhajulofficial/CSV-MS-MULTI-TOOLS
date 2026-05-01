import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import { ArrowLeft, Clock, FileText, Loader2 } from 'lucide-react';

export default function HistoryPage() {
  const { currentUser } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadHistory() {
      if (!currentUser) return;
      try {
        const q = query(
          collection(db, 'users', currentUser.uid, 'history'),
          orderBy('createdAt', 'desc'),
          limit(50)
        );
        const snap = await getDocs(q);
        const list = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        setRecords(list);
      } catch (err) {
        console.error('Failed to load history:', err);
      }
      setLoading(false);
    }
    loadHistory();
  }, [currentUser]);

  return (
    <div className="min-h-screen bg-dark-900 relative">
      <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />

      <div className="relative z-10 max-w-3xl mx-auto px-4 py-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-slate-400 hover:text-slate-200 text-sm mb-8 transition-colors"
        >
          <ArrowLeft size={16} />
          Back to Dashboard
        </Link>

        <div className="flex items-center gap-3 mb-8">
          <div className="p-2.5 rounded-lg bg-blue-500/15">
            <Clock size={20} className="text-blue-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Generation History</h1>
            <p className="text-slate-500 text-sm">Your recent metadata generations</p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="text-blue-400 animate-spin" />
          </div>
        ) : records.length === 0 ? (
          <div className="text-center py-16">
            <FileText size={48} className="text-slate-700 mx-auto mb-4" />
            <h2 className="text-lg font-medium text-slate-400 mb-2">No history yet</h2>
            <p className="text-sm text-slate-500 mb-6">
              Your metadata generations will appear here after you process images.
            </p>
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all"
            >
              Start Generating
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {records.map((record) => (
              <div
                key={record.id}
                className="rounded-xl bg-dark-800/50 border border-slate-700/30 p-4"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-white">{record.filename || 'Unknown file'}</span>
                  <span className="text-xs text-slate-500">
                    {record.createdAt?.toDate?.()?.toLocaleDateString() || ''}
                  </span>
                </div>
                {record.title && (
                  <p className="text-sm text-slate-300 mb-1">{record.title}</p>
                )}
                {record.keywords && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {record.keywords.slice(0, 10).map((kw, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 text-xs rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20"
                      >
                        {kw}
                      </span>
                    ))}
                    {record.keywords.length > 10 && (
                      <span className="text-xs text-slate-500">+{record.keywords.length - 10} more</span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
