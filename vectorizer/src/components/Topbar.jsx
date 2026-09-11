import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell, Code, BookOpen, Moon, Sun, LogOut, RefreshCw, CircleDot,
  Coins, CreditCard, DollarSign, Settings, History, Shield,
  Sparkles, Calendar,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isAdmin, MAIN_SITE } from '../services/appCore';
import SiteBrand from './SiteBrand';
import AuthModal from './AuthModal';
import NotificationPopup, { useUnreadNotifications } from './popups/NotificationPopup';
import DeveloperBioPopup from './popups/DeveloperBioPopup';
import TutorialModal from './popups/TutorialModal';
import PopoverBackdrop from './popups/PopoverBackdrop';

export default function Topbar({ withToolNav = false }) {
  const { currentUser, userDoc, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { settings } = useSiteSettings();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [tutOpen, setTutOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const { unread } = useUnreadNotifications();

  const admin = isAdmin(currentUser);
  const credits = userDoc?.credits ?? 0;
  const header = settings?.header || {};
  const dev = settings?.developer || {};
  const tut = settings?.tutorial || {};

  useEffect(() => {
    function opener() { setAuthOpen(true); }
    window.addEventListener('vectorizer:open-auth', opener);
    return () => window.removeEventListener('vectorizer:open-auth', opener);
  }, []);

  async function handleLogout() {
    setProfileOpen(false);
    await logout();
  }

  const linkCls = 'text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-green-500 uppercase tracking-wider transition-colors flex items-center gap-1';

  return (
    <>
      <header className={`fixed top-0 right-0 ${withToolNav ? 'left-0 lg:left-[var(--toolnav-w,220px)]' : 'left-0'} h-[56px] z-30 flex items-center justify-between px-4 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800`}>
        <div className="flex items-center gap-2">
          <SiteBrand />
        </div>

        <nav className="hidden md:flex items-center gap-4 ml-6">
          <a href={`${MAIN_SITE}/tools/generator`} className={linkCls}><Sparkles size={11} /> Generator</a>
          <a href={`${MAIN_SITE}/events`} className={linkCls}><Calendar size={11} /> Events</a>
          <a href={`${MAIN_SITE}/pricing`} className={linkCls}>Pricing</a>
        </nav>

        <div className="flex items-center gap-1.5">
          {currentUser && (
            <>
              <a href={`${MAIN_SITE}/credits`} title={`${credits} credits`}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/50 transition-colors">
                <Coins size={13} />
                <span className="text-xs font-bold">{credits}</span>
              </a>

              <div className="relative">
                <button
                  onClick={() => { setNotifOpen((v) => !v); setDevOpen(false); }}
                  className={`relative p-2 rounded-lg transition-colors ${notifOpen ? 'bg-green-50 dark:bg-green-900/20 text-green-500' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'}`}
                  title="Notifications"
                >
                  <Bell size={16} />
                  {unread > 0 && (
                    <span className="absolute top-1 right-1 min-w-[14px] h-[14px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </button>
                {notifOpen && <NotificationPopup onClose={() => setNotifOpen(false)} />}
              </div>

              {dev?.enabled !== false && (
                <div className="relative">
                  <button
                    onClick={() => { setDevOpen((v) => !v); setNotifOpen(false); }}
                    className={`p-2 rounded-lg transition-colors ${devOpen ? 'bg-green-50 dark:bg-green-900/20 text-green-500' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'}`}
                    title="Meet the developer"
                  >
                    <Code size={16} />
                  </button>
                  {devOpen && <DeveloperBioPopup onClose={() => setDevOpen(false)} />}
                </div>
              )}

              {tut?.enabled !== false && (
                <button
                  onClick={() => setTutOpen(true)}
                  className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                  title="Tutorial"
                >
                  <BookOpen size={16} />
                </button>
              )}

              <span className="p-2 rounded-lg text-green-500 hidden md:inline-flex" title="All systems healthy">
                <CircleDot size={16} />
              </span>
            </>
          )}

          <button onClick={toggleTheme} className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="Toggle theme">
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {currentUser ? (
            <div className="relative ml-1">
              <button onClick={() => setProfileOpen(!profileOpen)}
                className="w-8 h-8 rounded-full bg-green-500 flex items-center justify-center cursor-pointer hover:bg-green-600 transition-all">
                {currentUser.photoURL ? (
                  <img src={currentUser.photoURL} alt="" className="w-8 h-8 rounded-full object-cover" />
                ) : (
                  <span className="text-[10px] font-bold text-white">
                    {(currentUser.displayName || currentUser.email || 'U').charAt(0).toUpperCase()}
                  </span>
                )}
              </button>
              {profileOpen && (
                <>
                  <PopoverBackdrop onClose={() => setProfileOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-xl shadow-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 py-1 z-50">
                    <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{currentUser.displayName || 'User'}</p>
                      <p className="text-xs text-gray-500 truncate">{currentUser.email}</p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        {admin && <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 font-bold uppercase">Admin</span>}
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-bold uppercase">{userDoc?.plan || 'free'}</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400 font-bold uppercase flex items-center gap-1"><Coins size={9} /> {credits}</span>
                      </div>
                    </div>
                    <a href={`${MAIN_SITE}/credits`} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <CreditCard size={13} /> Credits
                    </a>
                    <a href={`${MAIN_SITE}/pricing`} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <DollarSign size={13} /> Pricing
                    </a>
                    <a href={`${MAIN_SITE}/dashboard/subscription`} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <DollarSign size={13} /> Subscription
                    </a>
                    <a href={`${MAIN_SITE}/settings`} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <Settings size={13} /> API Settings
                    </a>
                    <a href={`${MAIN_SITE}/history`} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <History size={13} /> History
                    </a>
                    {admin && (
                      <a href={`${MAIN_SITE}/admin`} className="flex items-center gap-2 px-4 py-2 text-sm text-green-600 dark:text-green-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                        <Settings size={13} /> Admin Panel
                      </a>
                    )}
                    <div className="border-t border-gray-100 dark:border-gray-800 mt-1">
                      <button onClick={handleLogout} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-500 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                        <LogOut size={13} /> Sign out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button type="button" onClick={() => setAuthOpen(true)} className="ml-1 px-3.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition-colors">
              Sign In
            </button>
          )}

          {currentUser && (
            <button className="hidden lg:flex p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="Refresh" onClick={() => window.location.reload()}>
              <RefreshCw size={14} />
            </button>
          )}
        </div>
      </header>

      {tutOpen && <TutorialModal onClose={() => setTutOpen(false)} />}
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}
