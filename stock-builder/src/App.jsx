import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from './firebase/config';
import StockBuilder from './pages/StockBuilder.jsx';

export default function App() {
  const [user, setUser] = useState(null);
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const toolCfg = settings?.tools?.stockBuilder || { enabled: true, accessLevel: 'free', requireLogin: false };
  const isAdmin = user?.email === 'minhajulofficial.bd@gmail.com';
  const isPremium = user && settings && user.plan && user.plan !== 'free';

  // Gate check — same logic as main site
  let gated = false;
  let gateReason = null;
  if (!isAdmin) {
    if (toolCfg.enabled === false) { gated = true; gateReason = 'disabled'; }
    else if (toolCfg.accessLevel === 'disabled') { gated = true; gateReason = 'disabled'; }
    else if (toolCfg.requireLogin !== false && !user) { gated = true; gateReason = 'sign-in-required'; }
    else if (toolCfg.accessLevel === 'premium' && !isPremium) { gated = true; gateReason = 'premium-required'; }
  }

  if (gated) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f]">
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
          <a href="https://csvtree.pro.bd" className="flex items-center gap-2 font-bold text-green-600 dark:text-green-400">← CSV Tree</a>
          <span className="text-sm text-gray-500">Stock Image Builder</span>
        </header>
        <main className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-8 text-center">
            <h2 className="text-xl font-bold mb-2">
              {gateReason === 'disabled' ? 'Tool Disabled' : gateReason === 'sign-in-required' ? 'Sign In Required' : gateReason === 'premium-required' ? 'Premium Required' : 'Access Restricted'}
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              {gateReason === 'disabled' ? 'This tool is currently disabled by admin.' : gateReason === 'sign-in-required' ? 'Please sign in on the main site to use this tool.' : gateReason === 'premium-required' ? 'This tool requires a Pro plan. Upgrade on the main site.' : 'You do not have access to this tool.'}
            </p>
            <a href="https://csvtree.pro.bd" className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold">
              Go to CSV Tree
            </a>
          </div>
        </main>
      </div>
    );
  }

  return <StockBuilder user={user} settings={settings} />;
}
