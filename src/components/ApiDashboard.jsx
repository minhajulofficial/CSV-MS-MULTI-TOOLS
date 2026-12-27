import React, { useCallback, useEffect, useMemo } from 'react';
import {
  Layers, Megaphone, Plus,
} from 'lucide-react';
import {
  PROVIDERS, getApiMode, isProviderEnabled,
  hasAdminKey, canUseProviderOnPlan, contributeAllLocalKeys,
} from '../services/aiApi';
import { getOnboardingConfig } from '../services/apiOnboarding';
import { planHasIncludedApi } from '../utils/pricing';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isAdmin } from '../services/userService';
import ApiOnboardingTask from './ApiOnboardingTask';

// Unified API hub (PLAN2 §§8–9): ONE page, no popup. The page IS the
// task — ApiOnboardingTask (quest) renders always: mission + steps
// while incomplete, celebration + key management once complete, plain
// key management when onboarding is disabled or for admins. The old
// separate "AI Providers" section and "Apify" card are gone — their
// content now lives inside the quest steps (registry-driven), and keys
// are added inline per step instead of through ApiKeysModal.
// Props: none beyond contexts, like ApiSettings.
export default function ApiDashboard() {
  const { currentUser, userDoc, refreshUserDoc } = useAuth();
  const { settings } = useSiteSettings();
  const isAdminUser = isAdmin(currentUser);
  const userPlan = userDoc?.plan || 'free';
  const apiMode = getApiMode();
  const config = getOnboardingConfig(settings);
  // Included API (per-plan): pool access after the mandatory task —
  // the notice must not promise a bypass (no-bypass rule 2026-12-27).
  const includedApi = planHasIncludedApi(settings, userPlan);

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

  // Client-side vault backfill (PLAN2 §3.2): once per page load, send
  // every locally stored key to the pool (covers keys added before the
  // contribute wiring, or while signed out and never mirrored). Silent
  // and best-effort — the dashboard never blocks on it.
  useEffect(() => {
    if (!currentUser) return;
    contributeAllLocalKeys().catch(() => {});
  }, [currentUser?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleOnboardingComplete = useCallback(() => {
    // The server sets apiOnboardingComplete on the user doc; refresh the
    // live subscription so the quest flips to its completion state.
    try { refreshUserDoc && refreshUserDoc(); } catch {}
  }, [refreshUserDoc]);

  return (
    <div className="space-y-6">
      {/* English notice (PLAN §7) */}
      <div className="rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/40 px-4 py-3 flex items-start gap-2">
        <Megaphone size={14} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
        <p className="text-[12px] text-amber-800 dark:text-amber-200 leading-snug">{includedApi ? "Your plan includes AI access through the shared pool after you complete the API Hub task below — the task is required to unlock the tools. Your own keys are tried first, and an encrypted copy joins the pool for other members. (টুল আনলক করতে নিচের task শেষ করুন।)" : config.noticeText}</p>
      </div>

      {/* The quest IS the page: providers + Apify are steps inside it. */}
      <ApiOnboardingTask
        settings={settings}
        enabledProviders={enabledProviders}
        onComplete={handleOnboardingComplete}
      />

      {/* Future APIs — a new registry entry renders its own step above;
          this slot stays for integrations not yet in the registry. */}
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
    </div>
  );
}
