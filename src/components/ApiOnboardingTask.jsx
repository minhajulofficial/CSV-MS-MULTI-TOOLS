import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check, CheckCircle2, ExternalLink, Gift, Heart, Key, Loader2,
  PlayCircle, Plus, ShieldCheck, Video,
} from 'lucide-react';
import {
  listKeysMasked, setSelectedProvider,
} from '../services/aiApi';
import {
  getOnboardingConfig, isOnboardingComplete, onboardingProgress,
  toYouTubeEmbedUrl,
} from '../services/apiOnboarding';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import ApiKeysModal from './ApiKeysModal';

// API onboarding task (PLAN.md §4.6): one step card per admin-enabled
// provider, a video tutorial on top, a progress bar, and a claim button
// that unlocks once every provider has the required number of keys.
//
// Keys are added through the existing ApiKeysModal / aiApi addKey path,
// so they land in localStorage + the Firestore mirror exactly as today.
// This component only ever reads MASKED key status — never a key value.
// The credit bonus is granted server-side only, via /api/onboarding-complete
// (the endpoint verifies stored-key counts and grants once); the client
// only calls it and reports the result.
export default function ApiOnboardingTask({ settings, enabledProviders, onComplete }) {
  const { currentUser, userDoc } = useAuth();
  const toast = useToast();
  const config = getOnboardingConfig(settings);
  // Memoised so the reference is stable across renders: a fresh `[]`
  // literal here would make the useCallback/useMemo deps below change
  // on every render (react-hooks/exhaustive-deps, fatal under CI).
  const providers = useMemo(
    () => (Array.isArray(enabledProviders) ? enabledProviders : []),
    [enabledProviders],
  );
  const required = config.requiredKeysPerProvider;
  const bonus = config.completionBonusCredits;

  // Per-provider masked key entries only: { id, masked, status, health,
  // lastFailedAt }. The raw value is stripped here on purpose — this
  // component must never hold a key value in state.
  const [entriesByProvider, setEntriesByProvider] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [claimed, setClaimed] = useState(null);

  const refresh = useCallback(() => {
    const next = {};
    for (const p of providers) {
      try {
        next[p.id] = listKeysMasked(p.id).map((k) => ({
          id: k.id,
          masked: k.masked,
          status: k.status,
          health: k.health,
          lastFailedAt: k.lastFailedAt || null,
        }));
      } catch {
        next[p.id] = [];
      }
    }
    setEntriesByProvider(next);
  }, [providers]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { refresh(); }, [refresh]);

  const counts = useMemo(() => {
    const out = {};
    for (const p of providers) out[p.id] = (entriesByProvider[p.id] || []).length;
    return out;
  }, [entriesByProvider, providers]);

  const progress = onboardingProgress(counts, required, providers);
  const complete = isOnboardingComplete(counts, required, providers);
  const alreadyDone = userDoc?.apiOnboardingComplete === true || claimed !== null;
  const embedUrl = toYouTubeEmbedUrl(config.tutorialVideoUrl);

  function handleAddKey(providerId) {
    setClaimError('');
    setSelectedProvider(providerId);
    setModalOpen(true);
  }

  function handleModalClose() {
    setModalOpen(false);
    // The modal writes through the same aiApi store, so re-read counts
    // the moment it closes.
    refresh();
  }

  async function handleClaim() {
    if (!complete || claiming) return;
    if (!currentUser) { toast.error('Sign in to complete setup.'); return; }
    setClaiming(true);
    setClaimError('');
    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/onboarding-complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.message || data.error || `Setup could not be completed (${res.status}).`);
      }
      const granted = Number(data.bonusCredits) || bonus;
      setClaimed({ bonusCredits: granted });
      toast.success(`Setup complete — ${granted} credits added.`);
      if (onComplete) onComplete(data);
    } catch (err) {
      setClaimError(err.message || 'Could not complete setup. Try again.');
    } finally {
      setClaiming(false);
    }
  }

  if (alreadyDone) {
    return (
      <section className="rounded-2xl bg-white dark:bg-gray-900 border border-green-200 dark:border-green-800 p-6 text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-green-100 dark:bg-green-900/30 mb-3">
          <CheckCircle2 size={24} className="text-green-600 dark:text-green-400" />
        </div>
        <h2 className="text-lg font-bold">API setup complete</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-md mx-auto leading-relaxed">
          {claimed
            ? `You claimed ${claimed.bonusCredits} bonus credits. All API tools are unlocked — add more keys any time from the providers below.`
            : 'All API tools are unlocked. Add more keys any time from the providers below.'}
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden">
      {/* Header + progress */}
      <div className="p-5 sm:p-6 bg-gradient-to-br from-green-50 via-white to-emerald-50 dark:from-green-900/20 dark:via-gray-900 dark:to-emerald-900/10 border-b border-gray-100 dark:border-gray-800">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-green-600 dark:text-green-400">
              <ShieldCheck size={12} /> API setup task
            </p>
            <h2 className="text-xl font-bold mt-1">Connect your AI providers</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-lg leading-relaxed">
              Add {required} {required === 1 ? 'key' : 'keys'} for each provider below to unlock the
              Metadata Generator and Prompt Generator. Keys you already saved count toward this.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ProgressRing percent={progress.percent} />
            <div className="text-right">
              <p className="text-lg font-bold leading-none">{progress.added}<span className="text-gray-400 text-sm"> / {progress.total}</span></p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mt-1">keys added</p>
            </div>
          </div>
        </div>
        <div className="mt-4 h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-gradient-to-r from-green-500 to-emerald-500 transition-all duration-500" style={{ width: `${progress.percent}%` }} />
        </div>
      </div>

      {/* Video tutorial */}
      <div className="px-5 sm:px-6 pt-5">
        {embedUrl ? (
          <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-black">
            <div className="relative w-full" style={{ paddingTop: '56.25%' }}>
              <iframe
                src={embedUrl}
                title="API setup tutorial"
                className="absolute inset-0 w-full h-full"
                frameBorder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        ) : config.tutorialVideoUrl ? (
          <a
            href={config.tutorialVideoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 px-4 py-3 hover:border-green-400 transition-colors"
          >
            <span className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400">
              <PlayCircle size={18} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold truncate">Watch the API setup tutorial</span>
              <span className="block text-[11px] text-gray-500 dark:text-gray-400 truncate">{config.tutorialVideoUrl}</span>
            </span>
            <ExternalLink size={14} className="text-gray-400 shrink-0" />
          </a>
        ) : (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-gray-200 dark:border-gray-700 px-4 py-3">
            <span className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-400">
              <Video size={18} />
            </span>
            <span>
              <span className="block text-sm font-bold">Video tutorial coming soon</span>
              <span className="block text-[11px] text-gray-500 dark:text-gray-400">Follow the steps below — each provider links to its own key dashboard.</span>
            </span>
          </div>
        )}
      </div>

      {/* Per-provider steps */}
      <div className="p-5 sm:p-6 space-y-3">
        {providers.length === 0 && (
          <p className="text-xs text-gray-400 italic py-4 text-center">No providers enabled. Contact admin.</p>
        )}
        {providers.map((p, idx) => {
          const entries = entriesByProvider[p.id] || [];
          const have = entries.length;
          const done = have >= required;
          return (
            <div
              key={p.id}
              className={`rounded-xl border p-4 transition-colors ${
                done
                  ? 'border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-900/10'
                  : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/30'
              }`}
            >
              <div className="flex items-start gap-3">
                <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                  done ? 'bg-green-500 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                }`}>
                  {done ? <Check size={14} /> : idx + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold">{p.name}</h3>
                    {p.free ? (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 font-bold uppercase tracking-wider">Free</span>
                    ) : (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-bold uppercase tracking-wider">Paid</span>
                    )}
                    <a href={p.docsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-600 dark:text-green-400 hover:underline">
                      Get a key <ExternalLink size={10} />
                    </a>
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">{p.model}</p>

                  <div className="flex items-center gap-2 mt-2.5">
                    <div className="flex-1 h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${done ? 'bg-green-500' : 'bg-emerald-400'}`}
                        style={{ width: `${Math.min(100, (have / required) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300 whitespace-nowrap">
                      {have} / {required} {have === 1 ? 'key' : 'keys'}
                    </span>
                  </div>

                  {entries.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {entries.map((k) => (
                        <span key={k.id} className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-[11px] font-mono text-gray-600 dark:text-gray-300">
                          <Key size={10} className="text-gray-400 shrink-0" />
                          {k.masked}
                          <KeyHealthBadge entry={k} />
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleAddKey(p.id)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shrink-0 ${
                    done
                      ? 'border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-green-400'
                      : 'bg-green-500 hover:bg-green-600 text-white'
                  }`}
                >
                  <Plus size={13} /> {done ? 'Add more' : 'Add key'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Claim */}
      <div className="px-5 sm:px-6 pb-5 sm:pb-6">
        {claimError && (
          <p className="mb-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-600 dark:text-red-300">
            {claimError}
          </p>
        )}
        <button
          type="button"
          onClick={handleClaim}
          disabled={!complete || claiming}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold transition-colors shadow-lg shadow-green-500/20"
        >
          {claiming ? <Loader2 size={16} className="animate-spin" /> : <Gift size={16} />}
          {complete
            ? `Complete setup & claim ${bonus} credits`
            : `Add ${progress.total - progress.added} more ${(progress.total - progress.added) === 1 ? 'key' : 'keys'} to claim ${bonus} credits`}
        </button>
        <p className="text-[10px] text-gray-400 text-center mt-2">
          The bonus is granted once, after the server verifies your saved keys.
        </p>
      </div>

      {/* English notice (PLAN §7) */}
      <div className="px-5 sm:px-6 py-3 bg-gray-50 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800">
        <p className="text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">{config.noticeText}</p>
      </div>

      <ApiKeysModal open={modalOpen} onClose={handleModalClose} />
    </section>
  );
}

function ProgressRing({ percent }) {
  const r = 15.9155;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 36 36" className="w-10 h-10 -rotate-90" aria-hidden="true">
      <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3" className="stroke-gray-200 dark:stroke-gray-700" />
      <circle
        cx="18" cy="18" r={r} fill="none" strokeWidth="3" strokeLinecap="round"
        className="stroke-green-500" strokeDasharray={`${(percent / 100) * c} ${c}`}
      />
    </svg>
  );
}

// Masked-only health badge, same visual language as ApiKeysModal's
// KeyStatusBadges. Receives only { masked, status, health, lastFailedAt }
// — never a key value.
function KeyHealthBadge({ entry }) {
  const isUnhealthy = entry.health === 'unhealthy' || entry.status === 'unhealthy';
  const cooldownLeft = isUnhealthy && entry.lastFailedAt
    ? Math.max(0, 5 * 60 * 1000 - (Date.now() - entry.lastFailedAt))
    : 0;
  if (cooldownLeft > 0) {
    return (
      <span title={`Cooling down, will retry in ~${Math.ceil(cooldownLeft / 60000)} min`} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Cooling down
      </span>
    );
  }
  if (isUnhealthy) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400">
        <span className="w-1.5 h-1.5 rounded-full bg-red-500" /> Unhealthy
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
      <Heart size={11} /> Healthy
    </span>
  );
}
