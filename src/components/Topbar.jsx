import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Settings, LogOut, Shield, History, PanelLeftClose, PanelLeft, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ADMIN_EMAIL } from '../services/aiApi';

export default function Topbar({ sidebarCollapsed, onToggleSidebar }) {
  const { currentUser, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const navigate = useNavigate();

  const isAdmin = currentUser?.email === ADMIN_EMAIL;

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <header className={`fixed top-0 ${sidebarCollapsed ? 'left-0' : 'left-0 lg:left-[210px]'} right-0 h-[60px] z-30 flex items-center justify-between px-4 lg:px-6 bg-dark-800/90 backdrop-blur-sm border-b border-dark-600/30`}>
      {/* Left: Logo + sidebar toggle */}
      <div className="flex items-center gap-2 pl-8 lg:pl-0">
        <Link to="/" className="text-lg font-bold">
          <span className="text-cyan-400">CSV</span>
          <span className="text-white"> Tree</span>
        </Link>
        <button
          onClick={onToggleSidebar}
          className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-dark-700/50 transition-colors"
          title="Toggle sidebar"
        >
          {sidebarCollapsed ? <PanelLeft size={16} /> : <PanelLeftClose size={16} />}
        </button>
        <button className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-dark-700/50 transition-colors" title="Refresh">
          <RefreshCw size={14} />
        </button>
      </div>

      {/* Right */}
      <div className="flex items-center gap-2">
        <Link
          to="/"
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 transition-all"
        >
          Tutorial
        </Link>
        <Link
          to="/"
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25 transition-all"
        >
          Contact
        </Link>
        <Link
          to="/"
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 transition-all"
        >
          Pricing
        </Link>

        {isAdmin && (
          <Link
            to="/admin"
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-purple-500/15 text-purple-400 border border-purple-500/30 hover:bg-purple-500/25 transition-all"
          >
            <Shield size={13} />
            Admin
          </Link>
        )}

        {/* User Avatar */}
        <div className="relative ml-1">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center cursor-pointer hover:shadow-lg hover:shadow-cyan-500/20 transition-all"
          >
            {currentUser?.photoURL ? (
              <img src={currentUser.photoURL} alt="" className="w-8 h-8 rounded-full object-cover" />
            ) : (
              <span className="text-[10px] font-bold text-white">
                {currentUser?.displayName?.charAt(0)?.toUpperCase() || currentUser?.email?.charAt(0)?.toUpperCase() || 'U'}
              </span>
            )}
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-full mt-2 w-52 rounded-xl shadow-2xl border bg-dark-800 border-dark-600/50 py-1 z-50">
              <div className="px-4 py-3 border-b border-dark-600/30">
                <p className="text-sm font-medium text-white truncate">{currentUser?.displayName || 'User'}</p>
                <p className="text-xs text-slate-500 truncate">{currentUser?.email}</p>
                {isAdmin && (
                  <span className="inline-block mt-1 text-[9px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 font-medium uppercase">Admin</span>
                )}
              </div>

              <Link to="/settings" onClick={() => setProfileOpen(false)} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-dark-700/50 transition-colors">
                <Settings size={13} /> API Settings
              </Link>
              <Link to="/history" onClick={() => setProfileOpen(false)} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-dark-700/50 transition-colors">
                <History size={13} /> History
              </Link>
              {isAdmin && (
                <Link to="/admin" onClick={() => setProfileOpen(false)} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-purple-400 hover:bg-dark-700/50 transition-colors">
                  <Shield size={13} /> Admin Panel
                </Link>
              )}
              <div className="border-t border-dark-600/30 mt-1">
                <button onClick={handleLogout} className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-400 hover:bg-dark-700/50 transition-colors">
                  <LogOut size={13} /> Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
