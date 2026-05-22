import React, { useCallback, useState } from 'react';
import { ExternalLink, Globe, RefreshCw, AlertTriangle } from 'lucide-react';

/**
 * Side-panel empty state when no provider key is synced. The extension
 * doesn't expose a manual key paste — keys are managed on
 * https://csvtree.pro.bd → Settings → API Keys and mirrored into
 * chrome.storage.local by the site-bridge content scripts (when the
 * user signs in on the site) or by the native Firestore subscription
 * (when the user signs in inside the extension).
 *
 * Auto-fallback: whichever providers the user has saved are tried in
 * PROVIDERS order until one succeeds — the extension never asks the
 * user to pick one.
 */
export default function KeyOnboarding() {
  const [syncState, setSyncState] = useState('idle'); // idle | opening | reloading

  // Best-effort "kick the bridge" button: open the site (or focus the
  // existing tab) so the site-bridge content script fires its first
  // read of localStorage. Once that happens the SW writes the keys
  // into chrome.storage.local and the side panel auto-rerenders.
  const handleOpenSite = useCallback(() => {
    setSyncState('opening');
    const siteUrl = 'https://csvtree.pro.bd/?mode=img2prompt&utm_source=extension';
    try {
      if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
        chrome.tabs.query({ url: ['https://csvtree.pro.bd/*', 'https://www.csvtree.pro.bd/*'] }, (tabs) => {
          if (tabs && tabs.length > 0) {
            chrome.tabs.update(tabs[0].id, { active: true });
            if (tabs[0].windowId != null) chrome.windows?.update?.(tabs[0].windowId, { focused: true });
          } else {
            chrome.tabs.create({ url: siteUrl });
          }
        });
      } else {
        window.open(siteUrl, '_blank', 'noopener,noreferrer');
      }
    } catch {
      window.open(siteUrl, '_blank', 'noopener,noreferrer');
    }
  }, []);

  const handleRefresh = useCallback(() => {
    setSyncState('reloading');
    try {
      if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
        chrome.tabs.query({ url: ['https://csvtree.pro.bd/*', 'https://www.csvtree.pro.bd/*'] }, (tabs) => {
          (tabs || []).forEach((t) => {
            if (t.id != null) chrome.tabs.reload(t.id, { bypassCache: false });
          });
          setTimeout(() => setSyncState('idle'), 1200);
        });
      }
    } catch {
      setSyncState('idle');
    }
  }, []);

  return (
    <div className="px-5 py-6 space-y-5">
      <div className="flex flex-col items-center text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-amber-400/20 to-orange-600/20 text-orange-400">
          <AlertTriangle size={26} />
        </div>
        <h2 className="text-base font-semibold text-zinc-100">No API keys synced</h2>
        <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-zinc-400">
          Add at least one provider on{' '}
          <span className="text-zinc-200">csvtree.pro.bd</span>. The extension
          auto-falls back through every key you save, in order, so you don't
          have to pick one.
        </p>
      </div>

      <button
        type="button"
        onClick={handleOpenSite}
        className="btn-primary w-full justify-center text-sm py-2.5"
      >
        Open csvtree.pro.bd
        <ExternalLink size={14} />
      </button>

      <ol className="space-y-1.5 text-[11px] text-zinc-400 leading-relaxed list-decimal list-inside">
        <li>Sign in with Google (top-right corner).</li>
        <li>
          Open <span className="text-zinc-200">Settings → API Keys</span> and add any
          provider key — Cloudflare, Groq, Gemini, Mistral, OpenAI, OpenRouter,
          NVIDIA, GitHub, Cohere, Together, SambaNova, or DeepInfra.
          Groq's free tier is the easiest.
        </li>
        <li>
          Come back to this side panel — your keys sync automatically and the
          extension picks them up within seconds.
        </li>
      </ol>

      <div className="rounded-md border border-zinc-800/80 bg-zinc-900/40 p-2.5 text-[11px] text-zinc-400">
        <div className="flex items-center gap-1.5 font-medium text-zinc-200">
          <Globe size={12} />
          One source of truth
        </div>
        <p className="mt-1 leading-relaxed">
          Whatever key you add on the site is the same key the extension uses.
          Rotate the key on the site and the extension picks up the new one
          automatically.
        </p>
      </div>

      <button
        type="button"
        onClick={handleRefresh}
        disabled={syncState === 'reloading'}
        className="w-full inline-flex items-center justify-center gap-1.5 text-[11px] text-zinc-500 hover:text-zinc-300 disabled:opacity-60"
      >
        <RefreshCw size={11} className={syncState === 'reloading' ? 'animate-spin' : ''} />
        {syncState === 'reloading' ? 'Refreshing site tabs…' : 'Already saved a key? Refresh sync'}
      </button>
    </div>
  );
}
