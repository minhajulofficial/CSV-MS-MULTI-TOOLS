import React, { useState, useEffect } from 'react';
import { Sparkles, Bell, Code, BookOpen, CircleDot, Code2, Moon, Sun, LogOut, Shield, Coins, ChevronDown, ExternalLink, Wrench, Search } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase/config';
import { doc, onSnapshot } from 'firebase/firestore';

export default function Topbar({ user, userDoc }) {
  const [open, setOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [tutOpen, setTutOpen] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sb-theme') === 'dark' || (!localStorage.getItem('sb-theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return false;
  });
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('sb-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'app'), (snap) => {
      if (snap.exists()) setSettings(snap.data());
    });
    return () => unsub();
  }, []);

  const isAdmin = user?.email === 'minhajulofficial.bd@gmail.com';
  const credits = userDoc?.credits ?? 0;
  const header = settings?.header || {};
  const dev = settings?.developer || {};
  const topbar = settings?.topbar || {};

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900 sm:px-6">
        <a href="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-green-500 to-emerald-600">
            <Sparkles size={16} className="text-white" />
          </div>
          <span className="text-lg font-bold text-gray-900 dark:text-white">Stock Builder</span>
          <span className="hidden rounded-full bg-green-50 dark:bg-green-900/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-green-600 dark:text-green-400 sm:inline">CSV Tree</span>
        </a>

        <nav className="hidden items-center gap-5 md:flex">
          <a href="https://csvtree.pro.bd/tools/generator" className="text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-green-500 dark:text-gray-400 transition-colors">Generator</a>
          <a href="https://csvtree.pro.bd/pricing" className="text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-green-500 dark:text-gray-400 transition-colors">Pricing</a>
          <a href="https://csvtree.pro.bd" className="text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-green-500 dark:text-gray-400 transition-colors">Main Site</a>
          {header.showPricingLink !== false && <a href="https://csvtree.pro.bd/pricing" className="text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-green-500 dark:text-gray-400 transition-colors hidden lg:inline">Pricing</a>}
        </nav>

        <div className="flex items-center gap-1.5">
          {user && (
            <>
              <span className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400">
                <Coins size={13} />
                <span className="text-xs font-bold">{credits}</span>
              </span>

              {(topbar.showNotification !== false) && (
                <div className="relative">
                  <button onClick={() => { setNotifOpen(!notifOpen); setDevOpen(false); setHealthOpen(false); }} className={`p-2 rounded-lg ${notifOpen ? 'bg-green-50 dark:bg-green-900/20 text-green-500' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'}`} title="Notifications">
                    <Bell size={16} />
                  </button>
                  {notifOpen && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
                      <div className="absolute right-0 z-20 mt-2 w-80 rounded-xl border border-gray-200 bg-white p-4 shadow-2xl dark:border-gray-700 dark:bg-gray-900">
                        <h4 className="text-sm font-bold text-gray-900 dark:text-white">Notifications</h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Connected to CSV Tree — updates from main site appear here.</p>
                        <p className="text-xs text-gray-400 mt-2">No new notifications</p>
                      </div>
                    </>
                  )}
                </div>
              )}

              {(topbar.showDeveloper !== false && dev?.enabled !== false) && (
                <div className="relative hidden sm:inline-flex">
                  <button onClick={() => { setDevOpen(!devOpen); setNotifOpen(false); setHealthOpen(false); }} className={`p-2 rounded-lg ${devOpen ? 'bg-green-50 dark:bg-green-900/20 text-green-500' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'}`} title="Developer">
                    <Code size={16} />
                  </button>
                  {devOpen && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setDevOpen(false)} />
                      <div className="absolute right-0 z-20 mt-2 w-80 rounded-xl border border-gray-200 bg-white p-4 shadow-2xl dark:border-gray-700 dark:bg-gray-900">
                        <div className="flex items-center gap-3 mb-2">
                          {dev.photoUrl ? <img src={dev.photoUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="h-10 w-10 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center text-white font-bold">{(dev.name || 'M').charAt(0)}</div>}
                          <div>
                            <div className="text-sm font-bold text-gray-900 dark:text-white">{dev.name || 'Minhajul Islam'}</div>
                            <div className="text-xs text-gray-500">{dev.role || 'Developer'}</div>
                          </div>
                        </div>
                        <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">{dev.bio || 'Building tools for microstock contributors.'}</p>
                      </div>
                    </>
                  )}
                </div>
              )}

              <button onClick={() => setTutOpen(true)} className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hidden sm:inline-flex" title="Tutorial">
                <BookOpen size={16} />
              </button>

              {header.sourceUrl && (
                <a href={header.sourceUrl} target="_blank" rel="noopener noreferrer" className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hidden sm:inline-flex" title={header.sourceLabel || 'Source code'}>
                  <Code2 size={16} />
                </a>
              )}

              <span className="p-2 rounded-lg text-green-500 hidden md:inline-flex" title={topbar.healthText || 'All systems healthy'}>
                <CircleDot size={16} />
              </span>
            </>
          )}

          <button onClick={() => setIsDark(!isDark)} className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" title="Toggle theme">
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {user ? (
            <div className="relative ml-1">
              <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 dark:border-gray-700 dark:bg-gray-800">
                <img src={`https://ui-avatars.com/api/?name=${encodeURIComponent(user.email)}&background=22c55e&color=fff`} alt="" className="h-7 w-7 rounded-full" />
                <span className="hidden sm:block text-xs font-medium text-gray-900 dark:text-white max-w-[120px] truncate">{user.email}</span>
                <ChevronDown size={14} className={`text-gray-400 transition ${open ? 'rotate-180' : ''}`} />
              </button>
              {open && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
                  <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-gray-200 bg-white p-2 shadow-2xl dark:border-gray-700 dark:bg-gray-900">
                    <div className="px-3 py-2">
                      <div className="truncate text-sm font-medium text-gray-900 dark:text-white">{user.email}</div>
                      <div className="text-xs text-gray-500">{userDoc?.plan || 'free'} · {credits} credits</div>
                    </div>
                    <div className="my-1 h-px bg-gray-100 dark:bg-gray-800" />
                    {isAdmin && <a href="https://csvtree.pro.bd/admin" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20"><Shield size={14} /> Admin Panel</a>}
                    <button onClick={() => { setOpen(false); signOut(auth); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20">
                      <LogOut size={14} /> Sign Out
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <a href="https://csvtree.pro.bd" className="rounded-full bg-green-600 px-4 py-2 text-xs font-bold text-white hover:bg-green-700">Sign In</a>
          )}
        </div>
      </header>

      {tutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setTutOpen(false)}>
          <div className="relative w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl dark:border-gray-700 dark:bg-gray-900" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">How to use Stock Builder</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">Stock Builder — 16 procedural generators. Pick a tool, tweak settings, export PNG. All local, no upload. Connected to CSV Tree auth and credits.</p>
            <button onClick={() => setTutOpen(false)} className="mt-6 w-full rounded-xl bg-green-600 py-2.5 text-sm font-bold text-white hover:bg-green-700">Got it</button>
          </div>
        </div>
      )}
    </>
  );
}
