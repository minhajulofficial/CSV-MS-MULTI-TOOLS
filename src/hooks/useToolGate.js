import { useMemo, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import {
  consumeCredits,
  recordHistory,
  DEFAULT_TOOLS,
} from '../services/userService';
import { getApiMode, listEnabledProviders, listKeys } from '../services/aiApi';
import { shouldGateTool, getOnboardingConfig, verifiedKeyCounts, onboardingProgress } from '../services/apiOnboarding';
import { getCurrentSubscription, getSubscriptionStatus } from '../services/subscriptionService';

/**
 * Returns the gating state for a single tool, taking the live admin
 * settings + the current user doc into account. Tools.jsx pages call
 * `gate.preflight()` before doing work; if `pre.allowed` is false, they
 * should render a `<ToolGateBanner />` and bail out. On success they call
 * `gate.charge()` to deduct the configured cost.
 *
 * Admin always has access regardless of plan/balance/disabled flag — the
 * point is to be able to test gating in production.
 */

// Last post-charge user-doc refresh (module-level so it is shared by
// every tool gate on the page — see charge() below).
let lastGateRefreshAt = 0;

export function useToolGate(toolKey) {
  const { currentUser, userDoc, loading: authLoading, refreshUserDoc, isAdminUser, adminRoleLoading } = useAuth();
  const { settings } = useSiteSettings();
  const [subscription, setSubscription] = useState(null);
  useEffect(() => {
    if (!currentUser?.uid) { setSubscription(null); return; }
    getCurrentSubscription(currentUser.uid).then(setSubscription).catch(() => setSubscription(null));
  }, [currentUser?.uid]);

  return useMemo(() => {
    const allTools = settings?.tools || DEFAULT_TOOLS;
    const toolConfig = { ...DEFAULT_TOOLS[toolKey], ...(allTools[toolKey] || {}) };
    const cost = Number(toolConfig.cost) || 0;
    const accessLevel = toolConfig.accessLevel || 'free';
    const enabled = toolConfig.enabled !== false;
    const admin = !!isAdminUser;
    const credits = userDoc?.credits ?? 0;
    const plan = userDoc?.plan || 'free';
    const isPremium = plan && plan !== 'free';
    const blocked = !!userDoc?.blocked;
    const subStatus = getSubscriptionStatus(subscription);
    const hasActiveSub = subStatus === 'active' || subStatus === 'lifetime' || subStatus === 'expiring_soon';
    // Entitlement is still resolving: the auth listener has a user but
    // the user doc hasn't arrived yet (or the app is still booting).
    // While this is true, plan/credits above are just defaults
    // ('free'/0) — treating them as real used to flash a "Premium
    // tool" lock at paid users right after sign-in. Callers must
    // render a loading state while `loading` is true, never a lock.
    const entitlementLoading = !!authLoading || (!!currentUser && !userDoc) || (!!currentUser && !!adminRoleLoading);

    // Reasons the user cannot run, in priority order. The first non-null
    // reason wins. `null` means "go ahead".
    // requireLogin defaults to true — every tool is gated behind sign-in
    // unless the admin explicitly flips it to public from the Tools tab.
    const requireLogin = toolConfig.requireLogin !== false;

    let reason = null;
    if (!admin) {
      if (entitlementLoading) reason = 'loading';
      else if (!enabled) reason = 'disabled';
      else if (blocked) reason = 'blocked';
      else if (accessLevel === 'disabled') reason = 'disabled';
      else if (requireLogin && !currentUser) reason = 'sign-in-required';
      else if (cost > 0 && !currentUser) reason = 'sign-in-required';
      // API onboarding lock: backend-AI tools only, admins bypass,
      // apiMode 3 (admin-only) voids it, and it lifts entirely when
      // the admin turns onboarding off. NO Included-API/Pro bypass
      // (user decision 2026-12-27: every non-admin must complete the
      // API Hub task). Order: login -> API Hub task -> plan/credits,
      // so the setup task is shown before any premium/credit lock.
      else if (shouldGateTool({ toolKey, settings, userDoc, isAdmin: admin, apiMode: getApiMode() })) reason = 'api-onboarding-required';
      else if (accessLevel === 'premium' && !isPremium && !hasActiveSub) reason = 'premium-required';
      else if (accessLevel === 'premium' && subStatus === 'expired') reason = 'subscription-expired';
      else if (cost > 0 && credits < cost) reason = 'out-of-credits';
    }
    const allowed = reason === null;

    // API Hub quest progress for the lock screen (x/y verified keys).
    // Counts are verified-only, same contract as the quest page.
    let onboarding = null;
    if (reason === 'api-onboarding-required') {
      try {
        const cfg = getOnboardingConfig(settings);
        const providers = listEnabledProviders();
        const entries = {};
        for (const p of providers) {
          try { entries[p.id] = listKeys(p.id); } catch { entries[p.id] = []; }
        }
        const { counts } = verifiedKeyCounts(entries);
        onboarding = {
          ...onboardingProgress(counts, cfg.requiredKeysPerProvider, providers),
          requiredKeysPerProvider: cfg.requiredKeysPerProvider,
          completionBonusCredits: cfg.completionBonusCredits,
        };
      } catch { onboarding = null; }
    }

    return {
      enabled,
      accessLevel,
      cost,
      allowed,
      reason,
      loading: entitlementLoading,
      credits,
      plan,
      isPremium,
      isSignedIn: !!currentUser,
      isAdmin: admin,
      meta: toolConfig,
      onboarding,
      /**
       * Pre-flight check. Tools should call this before kicking off work.
       * Returns the same shape as `useToolGate` so callers can read
       * `.allowed` / `.reason` after the check.
       */
      preflight() {
        return { allowed, reason, cost, loading: entitlementLoading };
      },
      /**
       * Deduct the configured cost. Idempotent against the same Firestore
       * document, but callers should only invoke this once per successful
       * run. Admins are not charged.
       */
      async charge(meta) {
        if (admin) return;
        if (!currentUser?.uid) return;
        if (cost <= 0) return;
        await consumeCredits(currentUser.uid, cost);
        // Best-effort history entry; never block the user on it.
        recordHistory(currentUser.uid, {
          kind: 'tool-run',
          tool: toolKey,
          cost,
          ...(meta || {}),
        }).catch(() => {});
        // Refresh the user doc so the header balance updates even if
        // the live listener is momentarily down (see AuthContext
        // resubscribe). Throttled: at most once per 5s across charges
        // — an auto run charges per step + per prompt.
        const now = Date.now();
        if (now - lastGateRefreshAt > 5000) {
          lastGateRefreshAt = now;
          try { refreshUserDoc().catch(() => {}); } catch {}
        }
      },
      subscription,
      subStatus,
      hasActiveSub,
    };
  }, [toolKey, settings, currentUser, userDoc, subscription, authLoading, refreshUserDoc, isAdminUser, adminRoleLoading]);
}

