import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/config';
import {
  BarChart3, TrendingUp, Search, Copy, Check, ExternalLink,
  RefreshCw, ArrowLeft, LogOut, Shield, Sun, Moon, Menu, X,
} from 'lucide-react';
import { listMicrostockPlatforms } from '../services/microstockService';
import { MICROSTOCK_CONTENT_TYPES } from '../data/microstockSeedData';

const TONE = {
  red: 'border-red-500/40 text-red-600 bg-red-50 dark:bg-red-900/20 dark:text-red-300',
  pink: 'border-pink-500/45 text-pink-600 bg-pink-50 dark:bg-pink-900/20 dark:text-pink-300',
  blue: 'border-blue-500/45 text-blue-600 bg-blue-50 dark:bg-blue-900/20 dark:text-blue-300',
  indigo: 'border-indigo-500/45 text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20 dark:text-indigo-300',
};

const MOMENTUM = {
  hot: { label: 'Hot', cls: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300' },
  new: { label: 'On the rise', cls: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' },
  steady: { label: 'Steady', cls: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300' },
};

function timeAgo(d) {
  if (!d) return null;
  const sec = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}d ago`;
  return `${Math.floor(day / 30)}mo ago`;
}

function freshnessFor(reviewed) {
  if (!reviewed) return null;
  const t = new Date(reviewed).getTime();
  if (Number.isNaN(t)) return null;
  const days = Math.floor((Date.now() - t) / 86400000);
  if (days < 45) return { label: 'Fresh', cls: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' };
  if (days < 120) return { label: 'Getting stale', cls: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' };
  return { label: 'Needs refresh', cls: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300' };
}

export default function Dashboard({ user, userDoc, settings }) {
  const [platforms, setPlatforms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [platformId, setPlatformId] = useState('adobestock');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(null);
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark' || (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches));
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  const load = useCallback(async (isBg) => {
    if (isBg) setSyncing(true);
    try {
      const list = await listMicrostockPlatforms();
      setPlatforms(list);
    } catch {} finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
    const id = setInterval(() => load(true), 60000);
    return () => clearInterval(id);
  }, [load]);

  const platform = platforms.find((p) => p.id === platformId) || platforms[0];
  const q = query.trim().toLowerCase();

  const filteredTopics = useMemo(() => {
    if (!platform?.trends?.topics) return [];
    if (!q) return platform.trends.topics;
    return platform.trends.topics.filter(
      (t) => (t.name || '').toLowerCase().includes(q) || (t.hint || '').toLowerCase().includes(q)
    );
  }, [platform, q]);

  const filteredKeywords = useMemo(() => {
    if (!platform?.trends?.keywords) return [];
    if (!q) return platform.trends.keywords;
    return platform.trends.keywords.filter((k) => k.toLowerCase().includes(q));
  }, [platform, q]);

  const leaders = useMemo(
    () => platforms.map((p) => ({ id: p.id, name: p.name, hot: (p.trends?.topics || []).filter((t) => t.momentum === 'hot').length, tone: p.tone })).filter((l) => l.hot > 0).sort((a, b) => b.hot - a.hot).slice(0, 3),
    [platforms]
  );

  function copy(text, key) {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1200);
  }

  async function handleLogout() {
    await signOut(auth);
  }

  const isAdmin = user?.email === 'minhajulofficial.bd@gmail.com';

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors">
      {/* Topbar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-center gap-3">
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="lg:hidden p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <Link to="/" className="flex items-center gap-2">
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg w-8 h-8 flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm hidden sm:block">TAS Tracker</span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDark(!dark)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {isAdmin && <Link to="/admin" className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><Shield className="w-4 h-4" /></Link>}
          <span className="text-xs text-gray-500 hidden sm:block">{user?.email}</span>
          <button onClick={handleLogout} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><LogOut className="w-4 h-4" /></button>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Sidebar */}
        <aside className={`${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 fixed lg:sticky top-14 left-0 z-30 w-64 h-[calc(100vh-56px)] bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 overflow-y-auto transition-transform`}>
          <div className="p-4">
            <p className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-3">Platforms</p>
            <div className="space-y-1">
              {platforms.map((p) => (
                <button key={p.id} onClick={() => { setPlatformId(p.id); setSidebarOpen(false); }} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${platformId === p.id ? 'bg-brand-50 dark:bg-brand-900/20 text-brand-700 dark:text-brand-300 font-medium' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
                  <div className={`w-2 h-2 rounded-full ${p.tone === 'red' ? 'bg-red-500' : p.tone === 'pink' ? 'bg-pink-500' : p.tone === 'blue' ? 'bg-blue-500' : 'bg-indigo-500'}`} />
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Main */}
        <main className="flex-1 min-w-0 p-4 sm:p-6">
          {/* Search bar */}
          <div className="max-w-2xl mb-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search topics, keywords..." className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
            </div>
          </div>

          {platform && (
            <div className="space-y-6 animate-fade-in">
              {/* Platform header */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <h1 className="text-2xl font-extrabold">{platform.name}</h1>
                    {leaders.find((l) => l.id === platform.id) && (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-xs font-bold">🔥 Hot Leader</span>
                    )}
                  </div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{platform.tagline}</p>
                </div>
                <div className="flex items-center gap-2">
                  {platform.siteUrl && (
                    <a href={platform.siteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 text-xs font-medium hover:bg-gray-100 dark:hover:bg-gray-800">
                      Visit <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button onClick={() => load(true)} disabled={syncing} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 text-xs font-medium hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50">
                    <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} /> Sync
                  </button>
                </div>
              </div>

              {/* Facts grid */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { label: 'Royalty', value: platform.facts?.royalty },
                  { label: 'Payout', value: platform.facts?.payout },
                  { label: 'Methods', value: platform.facts?.methods },
                  { label: 'Best For', value: platform.facts?.bestFor },
                  { label: 'Apply', value: platform.facts?.apply },
                  { label: 'License', value: platform.facts?.license },
                ].filter((f) => f.value).map((f) => (
                  <div key={f.label} className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                    <p className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">{f.label}</p>
                    <p className="text-sm">{f.value}</p>
                  </div>
                ))}
              </div>

              {/* Media types */}
              {platform.facts?.media && (
                <div className="flex flex-wrap gap-2">
                  {platform.facts.media.map((m) => (
                    <span key={m} className={`px-2.5 py-1 rounded-full border text-xs font-medium ${TONE[platform.tone] || TONE.blue}`}>{m}</span>
                  ))}
                </div>
              )}

              {/* Trending topics */}
              {filteredTopics.length > 0 && (
                <div>
                  <h2 className="text-lg font-bold mb-3 flex items-center gap-2"><TrendingUp className="w-5 h-5" /> Trending Topics</h2>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {filteredTopics.map((t) => (
                      <div key={t.name} className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="font-bold text-sm">{t.name}</span>
                          {MOMENTUM[t.momentum] && (
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${MOMENTUM[t.momentum].cls}`}>{MOMENTUM[t.momentum].label}</span>
                          )}
                        </div>
                        {t.hint && <p className="text-xs text-gray-500 dark:text-gray-400">{t.hint}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Keywords */}
              {filteredKeywords.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-lg font-bold">Keywords</h2>
                    <button onClick={() => copy(filteredKeywords.join(', '), 'kw')} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                      {copied === 'kw' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} Copy all
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {filteredKeywords.map((k) => (
                      <span key={k} className="px-3 py-1.5 rounded-full bg-gray-100 dark:bg-gray-800 text-sm">{k}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Insights */}
              {platform.trends?.insights && platform.trends.insights.length > 0 && (
                <div>
                  <h2 className="text-lg font-bold mb-3">Insights</h2>
                  <ul className="space-y-2">
                    {platform.trends.insights.map((ins, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
                        <span className="text-brand-500 mt-1">•</span> {ins}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Sources */}
              {platform.sources && platform.sources.length > 0 && (
                <div className="p-4 rounded-xl bg-gray-100 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Sources</p>
                  <div className="flex flex-wrap gap-2">
                    {platform.sources.map((s, i) => (
                      <a key={i} href={s} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-600 dark:text-brand-400 hover:underline truncate max-w-[200px]">{new URL(s).hostname}</a>
                    ))}
                  </div>
                </div>
              )}

              {/* Freshness */}
              {platform.trends?.reviewed && (
                <p className="text-xs text-gray-400">Last reviewed: {platform.trends.reviewed} · {timeAgo(platform.trends.reviewed)}</p>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
