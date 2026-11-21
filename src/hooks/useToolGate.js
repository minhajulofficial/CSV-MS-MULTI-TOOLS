import { useMemo, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import {
  consumeCredits,
  recordHistory,
  isAdmin,
  DEFAULT_TOOLS,
} from '../services/userService';
import { getApiMode } from '../services/aiApi';
import { shouldGateTool } from '../services/apiOnboarding';
import { getCurrentSubscription, getSubscriptionStatus } from '../services/subscriptionService';

/**
 * Returns the gating state for a single tool, taking the live admin
 * settings + the current user doc into account. Tools.jsx pages call
 * `gate.canRun()` before doing work; if it returns false, they should
 * render a `<ToolGateBanner />` and bail out. On success they call
 * `gate.charge()` to deduct the configured cost.
 *
 * Admin always has access regardless of plan/balance/disabled flag — the
 * point is to be able to test gating in production.
 */
export function useToolGate(toolKey) {
  const { currentUser, userDoc } = useAuth();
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
    const admin = isAdmin(currentUser);
    const credits = userDoc?.credits ?? 0;
    const plan = userDoc?.plan || 'free';
    const isPremium = plan && plan !== 'free';
    const blocked = !!userDoc?.blocked;
    const subStatus = getSubscriptionStatus(subscription);
    const hasActiveSub = subStatus === 'active' || subStatus === 'lifetime' || subStatus === 'expiring_soon';

    // Reasons the user cannot run, in priority order. The first non-null
    // reason wins. `null` means "go ahead".
    // requireLogin defaults to true — every tool is gated behind sign-in
    // unless the admin explicitly flips it to public from the Tools tab.
    const requireLogin = toolConfig.requireLogin !== false;

    let reason = null;
    if (!admin) {
      if (!enabled) reason = 'disabled';
      else if (blocked) reason = 'blocked';
      else if (accessLevel === 'disabled') reason = 'disabled';
      else if (requireLogin && !currentUser) reason = 'sign-in-required';
      else if (accessLevel === 'premium' && !isPremium && !hasActiveSub) reason = 'premium-required';
      else if (accessLevel === 'premium' && subStatus === 'expired') reason = 'subscription-expired';
      else if (cost > 0 && !currentUser) reason = 'sign-in-required';
      // API onboarding lock (PLAN §4.6): API-keyed tools only, admins
      // bypass, apiMode 3 (admin-only) voids it, and it lifts entirely
      // when the admin turns onboarding off. Placed after sign-in /
      // premium checks so the user sees the setup task, not a credit error.
      else if (shouldGateTool({ toolKey, settings, userDoc, isAdmin: admin, apiMode: getApiMode() })) reason = 'api-onboarding-required';
      else if (cost > 0 && credits < cost) reason = 'out-of-credits';
    }
    const allowed = reason === null;

    return {
      enabled,
      accessLevel,
      cost,
      allowed,
      reason,
      credits,
      plan,
      isPremium,
      isSignedIn: !!currentUser,
      isAdmin: admin,
      meta: toolConfig,
      /**
       * Pre-flight check. Tools should call this before kicking off work.
       * Returns the same shape as `useToolGate` so callers can read
       * `.allowed` / `.reason` after the check.
       */
      preflight() {
        return { allowed, reason, cost };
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
      },
      subscription,
      subStatus,
      hasActiveSub,
    };
  }, [toolKey, settings, currentUser, userDoc, subscription]);
}

