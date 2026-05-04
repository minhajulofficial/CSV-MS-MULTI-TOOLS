import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, getAppSettings, subscribeToAppSettings } from '../services/userService';
import { setEnabledProviders, setProviderAccess } from '../services/aiApi';

const SettingsContext = createContext({ settings: DEFAULT_SETTINGS, loading: true });

export function useSiteSettings() {
  return useContext(SettingsContext);
}

function pushProviderConfig(s) {
  setEnabledProviders(s?.aiProviders || null);
  setProviderAccess(s?.providerAccess || null);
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
      {children}
    </SettingsContext.Provider>
  );
}
