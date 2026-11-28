import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { useSiteSettings } from './SettingsContext';
import {
  DEFAULT_SITE_THEME,
  resolveSiteTheme,
  applySiteTheme,
} from '../services/siteTheme.js';

const ThemeContext = createContext();

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }) {
  // Dark / light mode (unchanged behaviour): persisted in localStorage,
  // applied as the `dark` class on documentElement.
  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem('csvtree_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Site theme (redesign round 1): the admin-chosen preset + custom
  // colours from settings.theme. ThemeProvider must be nested INSIDE
  // SettingsProvider in App.js so useSiteSettings() sees the live doc;
  // outside a provider it falls back to DEFAULT_SETTINGS (which carries
  // the Emerald default), so standalone / test use never breaks.
  const { settings } = useSiteSettings();
  const themeSetting = settings?.theme;
  const siteTheme = useMemo(
    () => resolveSiteTheme(themeSetting || DEFAULT_SITE_THEME),
    [themeSetting],
  );

  useEffect(() => {
    try {
      localStorage.setItem('csvtree_theme', isDark ? 'dark' : 'light');
    } catch {
      // Private mode / blocked storage: theme still applies in-memory.
    }
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Apply the resolved tokens as CSS variables on documentElement so
  // every `th-*` Tailwind class and var(--th-*) rule follows the theme.
  // Runs on mount and whenever the admin saves a different preset /
  // custom colour — no reload needed.
  useEffect(() => {
    applySiteTheme(siteTheme.tokens);
  }, [siteTheme]);

  function toggleTheme() {
    setIsDark((prev) => !prev);
  }

  const value = useMemo(
    () => ({ isDark, toggleTheme, siteTheme, presetId: siteTheme.presetId }),
    [isDark, siteTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}
