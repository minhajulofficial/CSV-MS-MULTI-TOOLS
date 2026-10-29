import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, getAppSettings, subscribeToAppSettings } from '../services/userService';
import { setEnabledProviders, setProviderAccess, setApiMode } from '../services/aiApi';
import PageLoader from '../components/PageLoader';

const SettingsContext = createContext({ settings: DEFAULT_SETTINGS, loading: true });

export function useSiteSettings() {
  return useContext(SettingsContext);
}

function pushProviderConfig(s) {
  setEnabledProviders(s?.aiProviders || null);
  setProviderAccess(s?.providerAccess || null);
  setApiMode(s?.apiMode);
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
