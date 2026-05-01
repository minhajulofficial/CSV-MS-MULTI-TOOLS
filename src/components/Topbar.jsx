import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Code2, Settings, Moon, Sun, LogOut, Shield, History, PanelLeftClose, PanelLeft, RefreshCw, CircleDot, Coins, CreditCard, DollarSign } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { isAdmin } from '../services/userService';
import AuthModal from './AuthModal';

export default function Topbar({ sidebarCollapsed, onToggleSidebar, hideSidebarToggle = false }) {
  const { currentUser, userDoc, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [showAuth, setShowAuth] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const admin = isAdmin(currentUser);
  const credits = userDoc?.credits ?? 0;

  async function handleLogout() {
    setProfileOpen(false);
    await logout();
  }

  return (
    <>
      <header className={`fixed top-0 right-0 ${hideSidebarToggle || sidebarCollapsed ? 'left-0' : 'left-0 lg:left-[200px]'} h-[56px] z-30 flex items-center justify-between px-4 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 transition-all duration-300`}>
        <div className="flex items-center gap-2 pl-8 lg:pl-0">
          <Link to="/" className="text-lg font-extrabold tracking-tight">
            <span className="text-green-500">CSV</span>
            <span className="text-gray-900 dark:text-white"> TREE</span>
          </Link>
          {!hideSidebarToggle && (
            <button onClick={onToggleSidebar} className="hidden lg:flex p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="Toggle sidebar">
              {sidebarCollapsed ? <PanelLeft size={16} /> : <PanelLeftClose size={16} />}
            </button>
          )}
          <button className="hidden lg:flex p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="Refresh" onClick={() => window.location.reload()}>
            <RefreshCw size={14} />
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-4 ml-6">
          <Link to="/pricing" className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-green-500 uppercase tracking-wider transition-colors">Pricing</Link>
          <Link to="/about" className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-green-500 uppercase tracking-wider transition-colors">About</Link>
          <Link to="/contact" className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-green-500 uppercase tracking-wider transition-colors">Contact</Link>
        </nav>

        <div className="flex items-center gap-1.5">
          {currentUser && (
            <Link to="/credits" title={`${credits} credits`}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/50 transition-colors">
              <Coins size={13} />
              <span className="text-xs font-bold">{credits}</span>
            </Link>
          )}
          <button className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="Notifications">
            <Bell size={16} />
          </button>
          <a href="https://github.com/minhajulofficial/microstock-metadata-generator-ui" target="_blank" rel="noopener noreferrer"
            className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="Source code">
            <Code2 size={16} />
          </a>
          <button className="p-2 rounded-lg text-green-500 hover:text-green-600 transition-colors" title="Status: Healthy">
            <CircleDot size={16} />
          </button>
          <Link to="/settings" className="p-2 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors" title="API Settings">
            <Settings size={16} />
          </Link>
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
                  <div className="fixed inset-0 z-40" onClick={() => setProfileOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-xl shadow-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 py-1 z-50">
                    <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{currentUser.displayName || 'User'}</p>
                      <p className="text-xs text-gray-500 truncate">{currentUser.email}</p>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        {admin && <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 font-bold uppercase">Admin</span>}
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-bold uppercase">{userDoc?.plan || 'free'}</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400 font-bold uppercase flex items-center gap-1"><Coins size={9}/> {credits}</span>
                      </div>
                    </div>
                    <Link to="/credits" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <CreditCard size={13} /> Credits & Plan
                    </Link>
                    <Link to="/pricing" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <DollarSign size={13} /> Pricing
                    </Link>
                    <Link to="/settings" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <Settings size={13} /> API Settings
                    </Link>
                    <Link to="/history" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                      <History size={13} /> History
                    </Link>
                    {admin && (
                      <Link to="/admin" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-green-600 dark:text-green-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                        <Shield size={13} /> Admin Panel
                      </Link>
                    )}
                    <div className="border-t border-gray-100 dark:border-gray-800 mt-1">
                      <button onClick={handleLogout} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-500 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                        <LogOut size={13} /> Sign Out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button onClick={() => setShowAuth(true)}
              className="ml-2 px-4 py-2 rounded-full text-sm font-bold text-white bg-green-500 hover:bg-green-600 uppercase tracking-wider transition-all">
              Sign In
            </button>
          )}
        </div>
      </header>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </>
  );
}
