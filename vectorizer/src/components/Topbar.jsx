import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Moon, Sun, Coins } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

const MAIN = 'https://csvtree.pro.bd';

const NAV_LINKS = [
  { label: 'Generator', href: `${MAIN}/tools/generator` },
  { label: 'Prompt Generator', href: `${MAIN}/tools/prompt-generator` },
  { label: 'Events', href: `${MAIN}/events` },
  { label: 'Pricing', href: `${MAIN}/pricing` },
  { label: 'Support', href: `${MAIN}/contact` },
];

export default function Topbar({ hideSidebarToggle = false, withToolNav = false }) {
  const { currentUser, userDoc } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const credits = userDoc?.credits ?? null;

  return (
    <header className={`fixed top-0 right-0 h-[56px] bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 z-40 flex items-center gap-2 px-3 md:px-4 left-0 ${withToolNav ? 'lg:left-[var(--toolnav-w,220px)]' : ''}`}>
      <Link to="/" className="flex items-center gap-2 mr-2">
        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center shadow">
          <Sparkles size={16} />
        </span>
        <span className="text-sm font-extrabold tracking-tight hidden sm:inline">CSV Tree <span className="text-green-600">Vectorizer</span></span>
      </Link>

      <nav className="hidden lg:flex items-center gap-4 ml-4">
        {NAV_LINKS.map((l) => (
          <a key={l.label} href={l.href} className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-green-600 uppercase tracking-wider transition-colors">
            {l.label}
          </a>
        ))}
      </nav>

      <div className="flex-1" />

      {credits !== null && (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 text-[11px] font-bold">
          <Coins size={11} /> {Number(credits).toLocaleString()}
        </span>
      )}

      <button type="button" onClick={toggleTheme} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" aria-label="Toggle theme">
        {isDark ? <Sun size={16} /> : <Moon size={16} />}
      </button>

      {currentUser ? (
        <span className="w-8 h-8 rounded-full bg-green-600 text-white flex items-center justify-center text-xs font-bold" title={currentUser.email || ''}>
          {(currentUser.displayName || currentUser.email || 'U')[0].toUpperCase()}
        </span>
      ) : (
        <a href={`${MAIN}/login`} className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition-colors">
          Sign In
        </a>
      )}
    </header>
  );
}
