import React, { useCallback, useState } from 'react';
import { ExternalLink, Globe, RefreshCw, CheckCircle2 } from 'lucide-react';

/**
 * Side-panel hero shown when there's no synced provider key yet.
 *
 * The extension is intentionally **site-only** for credentials — the
 * user manages providers + keys on https://csvtree.pro.bd and the
 * site-bridge content scripts (`site-bridge-main.js` /
 * `site-bridge-isolated.js`) mirror the active key into the
 * extension's `chrome.storage.local`. There is no manual paste path
 * here on purpose — it kept getting out of sync with the site's
 * rotating multi-key store.
 */
export default function KeyOnboarding({ provider }) {
  const [syncState, setSyncState] = useState('idle'); // idle | opening | reloading

  // Best-effort "kick the bridge" button: open the site (or focus the
  // existing tab) so site-bridge-main.js fires its first read of
  // localStorage. Once that happens, the SW writes into
  // chrome.storage.local, and the side panel auto-rerenders.
  const handleOpenSite = useCallback(() => {
    setSyncState('opening');
    const siteUrl = 'https://csvtree.pro.bd/?mode=img2prompt&utm_source=extension';
    try {
      if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
        chrome.tabs.query({ url: ['https://csvtree.pro.bd/*', 'https://www.csvtree.pro.bd/*'] }, (tabs) => {
          if (tabs && tabs.length > 0) {
            // Focus the existing tab so the bridge re-fires on visibility change.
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
    // Ping any open csvtree tabs so they re-emit the storage payload.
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
          <Globe size={26} />
        </div>
        <h2 className="text-base font-semibold text-zinc-100">Sign in on csvtree.pro.bd</h2>
        <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-zinc-400">
          The extension uses the API keys you've already saved on the site.
          {provider?.name ? <> No key found for <span className="text-zinc-200">{provider.name}</span> yet.</> : null}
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
          Go to <span className="text-zinc-200">Settings → API Keys</span> and add a
          Groq / Gemini / OpenAI key (Groq's free tier is the easiest).
        </li>
        <li>
          Come back to this side panel — your active key syncs automatically.
        </li>
      </ol>

      <div className="rounded-md border border-emerald-500/20 bg-emerald-500/5 p-2.5 text-[11px] text-emerald-200">
        <div className="flex items-center gap-1.5 font-medium">
          <CheckCircle2 size={12} />
          Why it works this way
        </div>
        <p className="mt-1 text-emerald-200/80 leading-relaxed">
          One source of truth: same key on the site, the workbench, and the
          extension. If you rotate the key on the site, the extension picks
          up the new one within seconds.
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
