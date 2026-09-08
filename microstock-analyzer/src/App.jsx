import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth, db } from './firebase/config';
import Landing from './pages/Landing.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import Pricing from './pages/Pricing.jsx';
import AdminPanel from './pages/AdminPanel.jsx';

function GateView({ user, userDoc, settings }) {
  const toolCfg = settings?.tools?.microstockAnalyzer || { enabled: true, accessLevel: 'free', requireLogin: false };
  const isAdmin = user?.email === 'minhajulofficial.bd@gmail.com';
  const plan = userDoc?.plan || 'free';
  const isPremium = plan !== 'free';
  let gateReason = null;
  if (!isAdmin) {
    if (toolCfg.enabled === false) gateReason = 'disabled';
    else if (toolCfg.accessLevel === 'disabled') gateReason = 'disabled';
    else if (toolCfg.requireLogin !== false && !user) gateReason = 'sign-in-required';
    else if (toolCfg.accessLevel === 'premium' && !isPremium) gateReason = 'premium-required';
  }
  if (!gateReason) return null;
  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
        <a href="https://csvtree.pro.bd" className="flex items-center gap-2 font-bold text-brand-600 dark:text-brand-400">← CSV Tree</a>
        <span className="text-sm text-gray-500 hidden sm:inline">TAS Tracker</span>
      </header>
      <main className="flex-1 flex items-center justify-center p-8">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-8 text-center">
          <h2 className="text-xl font-bold mb-2">
            {gateReason === 'disabled' ? 'Tool Disabled' : gateReason === 'sign-in-required' ? 'Sign In Required' : 'Premium Required'}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
            {gateReason === 'disabled' ? 'This tool is currently disabled by admin.' : gateReason === 'sign-in-required' ? 'Please sign in to use this tool. Same account as CSV Tree.' : 'This tool requires a Pro plan. Upgrade on the main site (csvtree.pro.bd/pricing).'}
          </p>
          {gateReason === 'sign-in-required' ? (
            <Link to="/login" className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold">Sign In / Sign Up</Link>
          ) : (
            <a href="https://csvtree.pro.bd" className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold">Go to CSV Tree</a>
          )}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [userDoc, setUserDoc] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, setUser);
    const unsubSettings = onSnapshot(doc(db, 'settings', 'app'), (snap) => {
      if (snap.exists()) setSettings(snap.data());
      setLoading(false);
    }, () => setLoading(false));
    return () => { unsubAuth(); unsubSettings(); };
  }, []);

  useEffect(() => {
    if (!user?.uid) { setUserDoc(null); return; }
    const unsubDoc = onSnapshot(doc(db, 'users', user.uid), (snap) => {
      if (snap.exists()) setUserDoc(snap.data());
    });
    return () => unsubDoc;
  }, [user?.uid]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/signup" element={user ? <Navigate to="/" replace /> : <Signup />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/admin" element={<AdminPanel user={user} />} />
        <Route path="/*" element={
          (() => {
            const toolCfg = settings?.tools?.microstockAnalyzer || { enabled: true, accessLevel: 'free', requireLogin: false };
            const isAdmin = user?.email === 'minhajulofficial.bd@gmail.com';
            const plan = userDoc?.plan || 'free';
            const isPremium = plan !== 'free';
            let gated = false;
            let gateReason = null;
            if (!isAdmin) {
              if (toolCfg.enabled === false) { gated = true; gateReason = 'disabled'; }
              else if (toolCfg.accessLevel === 'disabled') { gated = true; gateReason = 'disabled'; }
              else if (toolCfg.requireLogin !== false && !user) { gated = true; gateReason = 'sign-in-required'; }
              else if (toolCfg.accessLevel === 'premium' && !isPremium) { gated = true; gateReason = 'premium-required'; }
            }
            if (gated) {
              if (gateReason === 'sign-in-required') return <Landing user={user} />;
              return <GateView user={user} userDoc={userDoc} settings={settings} />;
            }
            return <Dashboard user={user} userDoc={userDoc} settings={settings} />;
          })()
        } />
      </Routes>
    </BrowserRouter>
  );
}
