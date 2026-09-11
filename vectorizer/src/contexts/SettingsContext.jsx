import React, { createContext, useContext, useEffect, useState } from 'react';
import { getAppSettings, subscribeToAppSettings } from '../services/appCore';

const SettingsContext = createContext({ settings: null });

export function useSiteSettings() {
  return useContext(SettingsContext);
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    let alive = true;
    getAppSettings().then((s) => { if (alive) setSettings(s); });
    const unsub = subscribeToAppSettings((s) => { if (alive) setSettings(s); });
    return () => { alive = false; unsub(); };
  }, []);

  return (
    <SettingsContext.Provider value={{ settings }}>
      {children}
    </SettingsContext.Provider>
  );
}
