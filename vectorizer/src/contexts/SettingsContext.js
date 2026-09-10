import React, { createContext, useContext, useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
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

// Minimal full-screen splash shown while the first settings fetch is in
// flight. Without it, every consumer momentarily renders against
// `DEFAULT_SETTINGS` — so the user sees placeholder branding, pricing
// tiers and tool cards flash in before Firestore replies. That flash
// reads as a demo / broken state to first-time visitors. Rendering this
// minimal splash for the few hundred ms it takes to resolve settings
// keeps the first paint clean.
function SettingsSplash() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-[#0a1a0f] text-gray-500 dark:text-gray-400">
      <div className="flex items-center gap-2 text-xs uppercase tracking-[0.25em]">
        <Sparkles size={14} className="text-green-500 animate-pulse" />
        Loading…
      </div>
    </div>
  );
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
