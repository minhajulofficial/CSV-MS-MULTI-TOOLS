import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, getAppSettings, subscribeToAppSettings } from '../services/userService';
import { setEnabledProviders, setProviderAccess, setApiMode } from '../services/aiApi';
// Namespace import (not a named import): setAdminFallbackEnabled is added
// by the core-routing builder (Builder A) and may not exist yet. A named
// import of a missing export would break the bundle at load time; the
// namespace form lets us call it only when it is there.
import * as aiApi from '../services/aiApi';
import PageLoader from '../components/PageLoader';

const SettingsContext = createContext({ settings: DEFAULT_SETTINGS, loading: true });

export function useSiteSettings() {
  return useContext(SettingsContext);
}

function pushProviderConfig(s) {
  setEnabledProviders(s?.aiProviders || null);
  setProviderAccess(s?.providerAccess || null);
  setApiMode(s?.apiMode);
  // Admin-only auto-fallback switch (settings/app.api.fallbackEnabled,
  // default ON). Users have no fallback toggle any more — fallback is
  // permanent for them. Guarded: Builder A creates the setter; until it
  // lands this is a no-op and the aiApi default (fallback on) applies.
  // The raw value is passed through — the setter normalises undefined
  // to true, mirroring setApiMode.
  if (typeof aiApi.setAdminFallbackEnabled === 'function') {
    aiApi.setAdminFallbackEnabled(s?.api?.fallbackEnabled);
  }
  // Shared-pool master switch (settings/app.api.poolEnabled, default
  // ON). Same guarded pattern: the setter normalises undefined to true.
  if (typeof aiApi.setPoolEnabled === 'function') {
    aiApi.setPoolEnabled(s?.api?.poolEnabled);
  }
  // Per-plan Included API (settings/app freePlan/prices[].includedApi).
  // Pushed as a flat map so aiApi's noKeyMessage can tell an included
  // user "AI is not available right now" instead of "add a key".
  if (typeof aiApi.setIncludedApiPlans === 'function') {
    const map = { free: s?.freePlan?.includedApi === true };
    for (const [id, plan] of Object.entries(s?.prices || {})) {
      map[id] = plan?.includedApi === true;
    }
    aiApi.setIncludedApiPlans(map);
  }
}

// Minimal full-screen splash shown while the first settings fetch is in
// flight. Renders the shared PageLoader so boot looks identical to
// every other loading state on the site.
function SettingsSplash() {
  return <PageLoader />;
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getAppSettings()
      .then((s) => {
        if (active) {
          setSettings(s);
          pushProviderConfig(s);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    // Firestore removes an errored onSnapshot listener; a transient
    // error used to leave the app on stale settings (or, before the
    // userService fix, reset them to defaults). Resubscribe with
    // backoff and keep the last-good settings meanwhile.
    const RETRY_DELAYS = [2000, 5000, 10000, 30000, 60000];
    let retryAttempt = 0;
    let retryTimer = null;
    let unsub = null;
    const subscribe = () => {
      if (unsub) { try { unsub(); } catch {} unsub = null; }
      unsub = subscribeToAppSettings((s) => {
        if (active) {
          retryAttempt = 0;
          setSettings(s);
          pushProviderConfig(s);
        }
      }, () => {
        if (!active || retryAttempt >= RETRY_DELAYS.length) return;
        const delay = RETRY_DELAYS[retryAttempt];
        retryAttempt += 1;
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = setTimeout(subscribe, delay);
      });
    };
    subscribe();

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      try { unsub && unsub(); } catch {}
    };
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, loading }}>
      {loading ? <SettingsSplash /> : children}
    </SettingsContext.Provider>
  );
}

