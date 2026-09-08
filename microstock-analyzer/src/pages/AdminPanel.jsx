import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase/config';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import {
  BarChart3, Save, RefreshCw, ArrowLeft, Sun, Moon, Loader2,
  Settings, Database, Users, CreditCard,
} from 'lucide-react';
import { listMicrostockPlatforms, saveMicrostockPlatform, touchMicrostockMeta, getMicrostockMeta } from '../services/microstockService';

export default function AdminPanel({ user }) {
  const navigate = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
  const [platforms, setPlatforms] = useState([]);
  const [selectedId, setSelectedId] = useState('adobestock');
  const [formData, setFormData] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState(null);
  const [settings, setSettings] = useState(null);
  const [activeTab, setActiveTab] = useState('platforms');

  const isAdmin = user?.email === 'minhajulofficial.bd@gmail.com';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    if (!isAdmin) { navigate('/'); return; }
    Promise.all([listMicrostockPlatforms(), getMicrostockMeta()]).then(([p, m]) => {
      setPlatforms(p);
      setMeta(m);
      setLoading(false);
    });
    const unsub = onSnapshot(doc(db, 'settings', 'app'), (snap) => {
      if (snap.exists()) setSettings(snap.data());
    });
    return () => unsub();
  }, [isAdmin]);

  useEffect(() => {
    const p = platforms.find((p) => p.id === selectedId);
    if (p) setFormData(JSON.parse(JSON.stringify(p)));
  }, [selectedId, platforms]);

  function updateField(path, value) {
    setFormData((prev) => {
      const next = { ...prev };
      const keys = path.split('.');
      let obj = next;
      for (let i = 0; i < keys.length - 1; i++) {
        obj[keys[i]] = { ...(obj[keys[i]] || {}) };
        obj = obj[keys[i]];
      }
      obj[keys[keys.length - 1]] = value;
      return next;
    });
  }

  async function handleSave() {
    setSaving(true);
    try {
      await saveMicrostockPlatform(selectedId, formData);
      const list = await listMicrostockPlatforms();
      setPlatforms(list);
    } catch (e) {
      alert('Save failed: ' + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleTouchMeta() {
    await touchMicrostockMeta();
    const m = await getMicrostockMeta();
    setMeta(m);
  }

  async function handleLogout() {
    await signOut(auth);
    navigate('/');
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
      </div>
    );
  }

  const TABS = [
    { id: 'platforms', label: 'Platforms', icon: Database },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-center gap-3">
          <Link to="/" className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><ArrowLeft className="w-4 h-4" /></Link>
          <h1 className="font-bold text-sm">Admin Panel — TAS Tracker</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDark(!dark)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button onClick={handleLogout} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-sm text-gray-500">Logout</button>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Sidebar */}
        <aside className="w-56 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 p-4">
          <nav className="space-y-1">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => setActiveTab(t.id)} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left ${activeTab === t.id ? 'bg-brand-50 dark:bg-brand-900/20 text-brand-700 dark:text-brand-300 font-medium' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
                <t.icon className="w-4 h-4" /> {t.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* Content */}
        <main className="flex-1 p-6 max-w-4xl">
          {activeTab === 'platforms' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Platform Data</h2>
                <div className="flex items-center gap-2">
                  <button onClick={handleTouchMeta} className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                    Mark refreshed
                  </button>
                  {meta?.autoChecked && <span className="text-xs text-gray-400">Last: {timeAgo(meta.autoChecked)}</span>}
                </div>
              </div>

              {/* Platform selector */}
              <div className="flex flex-wrap gap-2">
                {platforms.map((p) => (
                  <button key={p.id} onClick={() => setSelectedId(p.id)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${selectedId === p.id ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20 text-brand-700 dark:text-brand-300' : 'border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
                    {p.name}
                  </button>
                ))}
              </div>

              {/* Edit form */}
              {formData && (
                <div className="space-y-4 p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Name</label>
                      <input value={formData.name || ''} onChange={(e) => updateField('name', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Tone</label>
                      <select value={formData.tone || 'blue'} onChange={(e) => updateField('tone', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm">
                        <option value="red">Red</option>
                        <option value="pink">Pink</option>
                        <option value="blue">Blue</option>
                        <option value="indigo">Indigo</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Tagline</label>
                    <input value={formData.tagline || ''} onChange={(e) => updateField('tagline', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Site URL</label>
                      <input value={formData.siteUrl || ''} onChange={(e) => updateField('siteUrl', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Search URL</label>
                      <input value={formData.searchUrl || ''} onChange={(e) => updateField('searchUrl', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                    </div>
                  </div>

                  {/* Facts */}
                  <div className="border-t border-gray-200 dark:border-gray-800 pt-4">
                    <h3 className="font-bold text-sm mb-3">Facts</h3>
                    <div className="space-y-3">
                      {['royalty', 'model', 'payout', 'methods', 'bestFor', 'apply', 'license', 'niche'].map((key) => (
                        <div key={key}>
                          <label className="block text-xs font-bold text-gray-400 uppercase mb-1">{key}</label>
                          <input value={formData.facts?.[key] || ''} onChange={(e) => updateField(`facts.${key}`, e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                        </div>
                      ))}
                      <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Media (comma-separated)</label>
                        <input value={(formData.facts?.media || []).join(', ')} onChange={(e) => updateField('facts.media', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                      </div>
                    </div>
                  </div>

                  {/* Trends */}
                  <div className="border-t border-gray-200 dark:border-gray-800 pt-4">
                    <h3 className="font-bold text-sm mb-3">Trends</h3>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Basis</label>
                        <input value={formData.trends?.basis || ''} onChange={(e) => updateField('trends.basis', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Reviewed date</label>
                        <input type="date" value={formData.trends?.reviewed || ''} onChange={(e) => updateField('trends.reviewed', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Keywords (comma-separated)</label>
                        <input value={(formData.trends?.keywords || []).join(', ')} onChange={(e) => updateField('trends.keywords', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Insights (one per line)</label>
                        <textarea rows={4} value={(formData.trends?.insights || []).join('\n')} onChange={(e) => updateField('trends.insights', e.target.value.split('\n').filter(Boolean))} className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                      </div>
                    </div>
                  </div>

                  <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-bold">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save Platform
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold">Site Settings</h2>
              <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                <p className="text-sm text-gray-500">Site settings are managed from the main CSV Tree admin panel. This admin panel only manages platform data.</p>
                <a href="https://csvtree.pro.bd/admin" className="inline-flex items-center gap-1 mt-3 text-sm text-brand-600 hover:text-brand-700 font-medium">Go to CSV Tree Admin →</a>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function timeAgo(d) {
  if (!d) return null;
  const sec = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}
