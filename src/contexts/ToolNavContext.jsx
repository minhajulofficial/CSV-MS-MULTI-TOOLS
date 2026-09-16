// Tracks whether the left ToolNav rail is collapsed to icons-only on
// desktop (lg+). Mobile uses the existing hamburger overlay and ignores
// this state.
//
// State is persisted in localStorage so the user's preference survives
// reloads. We also sync to a CSS custom property `--toolnav-w` on
// :root, which lets every page's <main> use
// `lg:pl-[var(--toolnav-w,220px)]` without having to read context, so
// nothing flashes during route transitions / lazy chunk loads.

import React, {
  createContext, useCallback, useContext, useEffect, useState,
} from 'react';

const STORAGE_KEY = 'csvtree_toolnav_collapsed';
const EXPANDED_WIDTH = '220px';
const COLLAPSED_WIDTH = '60px';

const ToolNavContext = createContext({
  collapsed: false,
  toggle: () => {},
  navOpen: false,
  setNavOpen: () => {},
  closeNav: () => {},
});

function readInitial() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

// Mirror state into a CSS variable so Tailwind `lg:pl-[var(--toolnav-w,220px)]`
// classes pick it up everywhere. Run this once synchronously at import
// time (in addition to the effect below) so the very first paint has
// the right value when the user reloads while collapsed.
if (typeof document !== 'undefined') {
  document.documentElement.style.setProperty(
    '--toolnav-w',
    readInitial() ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
  );
}

export function ToolNavProvider({ children }) {
  const [collapsed, setCollapsed] = useState(readInitial);
  // Mobile drawer for the tool rail. Lives here (instead of inside
  // ToolNav) so the header hamburger on small screens can toggle it —
  // the header stays identical on every page.
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--toolnav-w',
      collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
    );
    try {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
    } catch { /* private mode */ }
  }, [collapsed]);

  const toggle = useCallback(() => setCollapsed((c) => !c), []);
  const closeNav = useCallback(() => setNavOpen(false), []);

  return (
    <ToolNavContext.Provider value={{ collapsed, toggle, navOpen, setNavOpen, closeNav }}>
      {children}
    </ToolNavContext.Provider>
  );
}

export function useToolNav() {
  return useContext(ToolNavContext);
}
