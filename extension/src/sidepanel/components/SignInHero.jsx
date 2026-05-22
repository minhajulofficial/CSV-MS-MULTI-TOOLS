import React, { useCallback, useState } from 'react';
import { LogIn, ExternalLink, Sparkles, RefreshCw, ShieldCheck, Coins } from 'lucide-react';

const SITE_URL = 'https://csvtree.pro.bd/?mode=img2prompt&signin=1&utm_source=extension';

/**
 * Empty state shown when no csvtree.pro.bd account is signed in. The
 * extension itself doesn't run Firebase Auth — sign-in happens on the
 * site, and the bridge mirrors the user doc into the extension.
 */
export default function SignInHero() {
  const [refreshing, setRefreshing] = useState(false);

  const handleOpenSite = useCallback(() => {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
      window.open(SITE_URL, '_blank');
      return;
    }
    chrome.tabs.query(
      { url: ['https://csvtree.pro.bd/*', 'https://www.csvtree.pro.bd/*'] },
      (tabs) => {
        void chrome.runtime.lastError;
        if (tabs && tabs.length > 0) {
          chrome.tabs.update(tabs[0].id, { active: true });
          if (tabs[0].windowId != null) {
            chrome.windows?.update?.(tabs[0].windowId, { focused: true });
          }
        } else {
          chrome.tabs.create({ url: SITE_URL });
        }
      },
    );
  }, []);

  const handleRefresh = useCallback(() => {
    if (typeof chrome === 'undefined' || !chrome.tabs?.query) return;
    setRefreshing(true);
    chrome.tabs.query(
      { url: ['https://csvtree.pro.bd/*', 'https://www.csvtree.pro.bd/*'] },
      (tabs) => {
        void chrome.runtime.lastError;
        (tabs || []).forEach((tab) => {
          if (tab.id != null) chrome.tabs.reload(tab.id, {}, () => void chrome.runtime.lastError);
        });
        setTimeout(() => setRefreshing(false), 1200);
      },
    );
  }, []);

  return (
    <div className="px-5 py-7 space-y-5">
      <div className="flex flex-col items-center text-center space-y-3">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-zinc-950 shadow-lg shadow-orange-500/20">
          <Sparkles size={28} strokeWidth={2.4} />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-zinc-100">Sign in to CSV Tree</h2>
          <p className="text-xs text-zinc-400 leading-snug max-w-[260px] mx-auto">
            Use your CSV Tree account to unlock the extension. Your
            saved API keys, credits, and prompt history all stay in
            sync with the site.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleOpenSite}
        className="btn-primary w-full justify-center gap-1.5"
      >
        <LogIn size={14} /> Open csvtree.pro.bd to sign in
        <ExternalLink size={12} className="opacity-80" />
      </button>

      <button
        type="button"
        onClick={handleRefresh}
        className="btn-ghost w-full justify-center gap-1.5 text-xs"
        disabled={refreshing}
        title="Reload csvtree.pro.bd tabs so the bridge re-pushes auth state"
      >
        <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
        {refreshing ? 'Refreshing\u2026' : 'Already signed in? Refresh sync'}
      </button>

      <ul className="space-y-2 text-[11px] text-zinc-400">
        <li className="flex gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-zinc-300 text-[10px] font-semibold">1</span>
          <span>Open csvtree.pro.bd and sign in with Google.</span>
        </li>
        <li className="flex gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-zinc-300 text-[10px] font-semibold">2</span>
          <span>Save a vision-API key under <b className="text-zinc-200">Settings &rarr; API Keys</b> (Groq is free).</span>
        </li>
        <li className="flex gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-zinc-300 text-[10px] font-semibold">3</span>
          <span>Come back to this side panel &mdash; account + credits sync in ~4&nbsp;seconds.</span>
        </li>
      </ul>

      <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
          <ShieldCheck size={12} /> One account, two surfaces
        </div>
        <p className="text-[10px] text-zinc-400 leading-snug">
          Generations triggered from the extension debit credits from
          the same balance as the site&apos;s image-to-prompt tool.
        </p>
        <div className="flex items-center gap-1 text-[10px] text-zinc-500">
          <Coins size={10} /> 1 credit per prompt &middot; matches the site exactly
        </div>
      </div>
    </div>
  );
}
