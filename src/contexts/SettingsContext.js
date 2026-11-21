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

    const unsub = subscribeToAppSettings((s) => {
      if (active) {
        setSettings(s);
        pushProviderConfig(s);
      }
    });

    return () => {
      active = false;
      try { unsub && unsub(); } catch {}
    };
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, loading }}>
      {loading ? <SettingsSplash /> : children}
    </SettingsContext.Provider>
  );
}

