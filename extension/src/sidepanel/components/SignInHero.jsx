import React, { useCallback, useState } from 'react';
import { ExternalLink, Sparkles, RefreshCw, ShieldCheck, Coins, KeyRound } from 'lucide-react';
import SignInButton from './SignInButton.jsx';

const SITE_URL = 'https://csvtree.pro.bd/?mode=img2prompt&signin=1&utm_source=extension';

/**
 * Empty state shown before sign-in. v0.5.0 puts native Google sign-in
 * (chrome.identity) front and centre — the site round-trip is kept as
 * a fallback for users whose Chrome profile doesn't have a Google
 * account (rare) or who'd rather sign in on the website.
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
            One click with your Google account. Your credits, plan,
            and saved API keys stay in sync with csvtree.pro.bd.
          </p>
        </div>
      </div>

      <SignInButton autoFocus />

      <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-zinc-600">
        <span className="h-px flex-1 bg-zinc-800" />
        <span>or</span>
        <span className="h-px flex-1 bg-zinc-800" />
      </div>

      <button
        type="button"
        onClick={handleOpenSite}
        className="btn-ghost w-full justify-center gap-1.5 text-xs"
        title="Open csvtree.pro.bd and sign in there instead"
      >
        Open csvtree.pro.bd to sign in
        <ExternalLink size={11} className="opacity-80" />
      </button>

      <button
        type="button"
        onClick={handleRefresh}
        className="btn-ghost w-full justify-center gap-1.5 text-[11px] opacity-80 hover:opacity-100"
        disabled={refreshing}
        title="Reload csvtree.pro.bd tabs so the bridge re-pushes auth state"
      >
        <RefreshCw size={11} className={refreshing ? 'animate-spin' : ''} />
        {refreshing ? 'Refreshing\u2026' : 'Already signed in on site? Refresh sync'}
      </button>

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

      <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 px-3 py-2.5 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
          <KeyRound size={11} /> Provider keys
        </div>
        <p className="text-[10px] text-zinc-500 leading-snug">
          Save your Groq / Gemini / OpenAI key under{' '}
          <a
            href="https://csvtree.pro.bd/?signin=1&utm_source=extension"
            target="_blank"
            rel="noreferrer"
            className="text-amber-300 hover:underline"
          >
            Settings &rarr; API Keys
          </a>{' '}
          on the site. The extension reads them from your CSV Tree
          account automatically after sign-in.
        </p>
      </div>
    </div>
  );
}
