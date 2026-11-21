import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3, CheckCircle2, ExternalLink, Key, Layers, Loader2,
  Megaphone, Plus, Sparkles,
} from 'lucide-react';
import {
  PROVIDERS, getProviderStatus, getApiMode, isProviderEnabled,
  hasAdminKey, canUseProviderOnPlan, getProviderTier, listKeysMasked,
} from '../services/aiApi';
import { getOnboardingConfig } from '../services/apiOnboarding';
import { getTrackerApiStatus } from '../services/adobeTrackerService';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isAdmin } from '../services/userService';
import ApiKeysModal from './ApiKeysModal';
import ApiOnboardingTask from './ApiOnboardingTask';

// Unified API section (PLAN.md §4.6): every API the site uses, in one place.
//   1. ApiOnboardingTask — while onboarding is incomplete (non-admin only)
//   2. AI Providers — per-provider status chips + the existing ApiKeysModal
//      (key CRUD stays in the modal; this page does NOT duplicate it)
//   3. Apify — Adobe Tracker status (server-side, safe fields only) with a
//      link to the tracker's own BYO key UI; the tracker key logic is not moved
//   4. More APIs — placeholder slot for future APIs
// Props: none beyond contexts, like ApiSettings.
export default function ApiDashboard() {
  const { currentUser, userDoc, refreshUserDoc } = useAuth();
  const { settings } = useSiteSettings();
  const isAdminUser = isAdmin(currentUser);
  const userPlan = userDoc?.plan || 'free';
  const apiMode = getApiMode();
  const config = getOnboardingConfig(settings);

  const [keysOpen, setKeysOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [tracker, setTracker] = useState({ loading: true, status: null, error: '' });

  // Same provider filter as ApiKeysModal: admin-enabled AND plan-allowed;
  // a provider with a stored or admin key stays visible even when disabled.
  const enabledProviders = useMemo(() => {
    return PROVIDERS.filter((p) => {
      if (isAdminUser) return isProviderEnabled(p.id) || hasAdminKey(p.id);
      if (apiMode === 1) {
        if (!isProviderEnabled(p.id)) return false;
        return canUseProviderOnPlan(p.id, userPlan);
      }
      if (hasAdminKey(p.id)) return true;
      if (!isProviderEnabled(p.id)) return false;
      return canUseProviderOnPlan(p.id, userPlan);
    });
  }, [settings?.aiProviders, settings?.providerAccess, isAdminUser, userPlan, apiMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-read per-provider counts/status whenever the keys modal closes.
  const providerSummaries = useMemo(() => {
    void refreshTick;
    return enabledProviders.map((p) => ({
      provider: p,
      status: getProviderStatus(p.id),
      keyCount: listKeysMasked(p.id).length,
      tier: getProviderTier(p.id),
    }));
  }, [enabledProviders, refreshTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const showOnboarding = config.enabled && !isAdminUser && apiMode !== 3 && userDoc?.apiOnboardingComplete !== true;

  // Adobe Tracker status is server-side only (safe fields: connected,
  // plan, usage, spend). Best-effort: on any failure the card degrades
  // to a link to the tracker tool, where the BYO key UI lives.
  useEffect(() => {
    let cancelled = false;
    if (!currentUser) { setTracker({ loading: false, status: null, error: '' }); return; }
    setTracker((prev) => ({ ...prev, loading: true }));
    currentUser.getIdToken()
      .then((idToken) => getTrackerApiStatus(idToken))
      .then((status) => { if (!cancelled) setTracker({ loading: false, status, error: '' }); })
      .catch((err) => { if (!cancelled) setTracker({ loading: false, status: null, error: err?.message || 'Status unavailable' }); });
    return () => { cancelled = true; };
  }, [currentUser?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleKeysClose = useCallback(() => {
    setKeysOpen(false);
    setRefreshTick((t) => t + 1);
  }, []);

  const handleOnboardingComplete = useCallback(() => {
    // The server sets apiOnboardingComplete on the user doc; refresh the
    // live subscription so the task hides and tools unlock immediately.
    try { refreshUserDoc && refreshUserDoc(); } catch {}
    setRefreshTick((t) => t + 1);
  }, [refreshUserDoc]);

  return (
    <div className="space-y-6">
      {/* English notice (PLAN §7) */}
      <div className="rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/40 px-4 py-3 flex items-start gap-2">
        <Megaphone size={14} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
        <p className="text-[12px] text-amber-800 dark:text-amber-200 leading-snug">{config.noticeText}</p>
      </div>

      {showOnboarding && (
        <ApiOnboardingTask
          settings={settings}
          enabledProviders={enabledProviders}
          onComplete={handleOnboardingComplete}
        />
      )}

      {/* AI Providers */}
      <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">
              <Sparkles size={11} /> AI Providers
            </p>
            <h2 className="text-lg font-bold mt-1">Metadata &amp; Prompt Generator keys</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Your own keys are used first. {apiMode === 2 ? 'If one runs out or fails, our included AI takes over automatically.' : 'This site uses only your own API keys.'}
            </p>
          </div>
          <button
            onClick={() => setKeysOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity shrink-0"
          >
            <Key size={13} /> Manage keys
          </button>
        </div>

        {providerSummaries.length === 0 ? (
          <p className="text-xs text-gray-400 italic py-3 text-center">No providers enabled. Contact admin.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {providerSummaries.map(({ provider, status, keyCount, tier }) => (
              <button
                key={provider.id}
                type="button"
                onClick={() => setKeysOpen(true)}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-green-400 dark:hover:border-green-600 text-left transition-colors"
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${status === 'ready' ? 'bg-green-500' : status === 'cooldown' ? 'bg-amber-500' : 'bg-gray-300 dark:bg-gray-600'}`} title={status === 'ready' ? 'Working key available' : status === 'cooldown' ? 'Keys in cooldown after failures' : 'No key saved'} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold truncate">{provider.name}</span>
                  <span className="block text-[10px] text-gray-400 truncate">{provider.model}</span>
                </span>
                {tier === 'pro' && (
                  <span className="text-[8px] px-1 py-0.5 rounded bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-bold uppercase tracking-wider shrink-0">Pro</span>
                )}
                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 whitespace-nowrap shrink-0">
                  {keyCount} {keyCount === 1 ? 'key' : 'keys'}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Apify / Adobe Tracker */}
      <section className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">
              <BarChart3 size={11} /> Apify
            </p>
            <h2 className="text-lg font-bold mt-1">Adobe Tracker</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 max-w-lg leading-relaxed">
              Track Adobe Stock downloads, keywords and competitor portfolios. The Apify key is
              handled server-side — your own key, if you add one, is managed inside the tracker tool.
            </p>
          </div>
          <Link
            to="/tools/adobe-tracker"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold hover:border-green-400 transition-colors shrink-0"
          >
            Open tracker <ExternalLink size={12} />
          </Link>
        </div>
        <div className="mt-4 flex items-center gap-2 flex-wrap">
          {tracker.loading ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-gray-400"><Loader2 size={13} className="animate-spin" /> Checking tracker status…</span>
          ) : tracker.status ? (
            <>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${tracker.status.connected ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                <CheckCircle2 size={12} /> {tracker.status.connected ? 'Connected' : 'Not connected'}
              </span>
              {tracker.status.planTier && (
                <span className="px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300">
                  Plan: {tracker.status.planTier}
                </span>
              )}
              {tracker.status.usage && (
                <span className="px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-[11px] font-bold text-gray-600 dark:text-gray-300">
                  Usage: {tracker.status.usage.usedUsd != null ? `$${tracker.status.usage.usedUsd}` : '—'}
                  {tracker.status.usage.maxUsd != null ? ` / $${tracker.status.usage.maxUsd}` : ''}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-gray-400">
              Tracker status unavailable{tracker.error ? ` (${tracker.error})` : ''} — open the tracker to manage its key.
            </span>
          )}
        </div>
      </section>

      {/* Future APIs */}
      <section className="rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-400 shrink-0">
            <Layers size={16} />
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-bold flex items-center gap-2">
              More APIs
              <span className="text-[9px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 font-bold uppercase tracking-wider">Coming soon</span>
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
              Future integrations will appear here — one place for every API this site uses.
            </p>
          </div>
          <span className="p-1.5 rounded-md text-gray-300 dark:text-gray-600 shrink-0"><Plus size={16} /></span>
        </div>
      </section>

      <ApiKeysModal open={keysOpen} onClose={handleKeysClose} />
    </div>
  );
}
