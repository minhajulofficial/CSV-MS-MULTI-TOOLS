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
      if (!currentUser) { setLoading(false); return; }
      try {
        const q = query(collection(db, 'users', currentUser.uid, 'history'), orderBy('createdAt', 'desc'), limit(50));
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
    <div className="min-h-screen bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm mb-8 transition-colors">
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>

        <div className="flex items-center gap-3 mb-8">
          <div className="p-2.5 rounded-lg bg-green-100 dark:bg-green-900/30">
            <Clock size={20} className="text-green-600 dark:text-green-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Generation History</h1>
            <p className="text-gray-500 dark:text-gray-400 text-sm">Your recent metadata generations</p>
          </div>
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
            {records.map((record) => (
              <div key={record.id} className="rounded-xl bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">{record.filename || 'Unknown file'}</span>
                  <span className="text-xs text-gray-500">{record.createdAt?.toDate?.()?.toLocaleDateString() || ''}</span>
                </div>
                {record.title && <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">{record.title}</p>}
                {record.keywords && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {record.keywords.slice(0, 10).map((kw, i) => (
                      <span key={i} className="px-2 py-0.5 text-[10px] rounded bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 border border-green-200 dark:border-green-800">{kw}</span>
                    ))}
                    {record.keywords.length > 10 && <span className="text-xs text-gray-400">+{record.keywords.length - 10} more</span>}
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
