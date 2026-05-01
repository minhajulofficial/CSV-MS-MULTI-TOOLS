import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Settings, LogOut, Shield, History } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ADMIN_EMAIL } from '../services/aiApi';

export default function Topbar() {
  const { currentUser, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const navigate = useNavigate();

  const isAdmin = currentUser?.email === ADMIN_EMAIL;

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <header className="fixed top-0 left-0 lg:left-[280px] right-0 h-[70px] z-30 flex items-center justify-between px-6 lg:px-8 bg-dark-900/80 backdrop-blur-xl border-b border-slate-800/40">
      {/* Logo */}
      <div className="flex items-center pl-10 lg:pl-0">
        <Link to="/" className="text-xl font-bold">
          <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            CSV Tree
          </span>
        </Link>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-3">
        <Link
          to="/settings"
          className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all duration-200"
        >
          <Settings size={16} />
          API Settings
        </Link>

        {isAdmin && (
          <Link
            to="/admin"
            className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-purple-500/15 text-purple-400 border border-purple-500/30 hover:bg-purple-500/25 transition-all duration-200"
          >
            <Shield size={16} />
            Admin
          </Link>
        )}

        {/* User Avatar */}
        <div className="relative ml-1">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center cursor-pointer hover:shadow-lg hover:shadow-blue-500/20 transition-all duration-200"
          >
            {currentUser?.photoURL ? (
              <img src={currentUser.photoURL} alt="" className="w-9 h-9 rounded-full object-cover" />
            ) : (
              <span className="text-xs font-bold text-white">
                {currentUser?.displayName?.charAt(0)?.toUpperCase() || currentUser?.email?.charAt(0)?.toUpperCase() || 'U'}
              </span>
            )}
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-full mt-2 w-56 rounded-xl shadow-2xl border bg-dark-800 border-slate-700/50 py-1 z-50">
              <div className="px-4 py-3 border-b border-slate-700/50">
                <p className="text-sm font-medium text-white truncate">{currentUser?.displayName || 'User'}</p>
                <p className="text-xs text-slate-500 truncate">{currentUser?.email}</p>
                {isAdmin && (
                  <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 font-medium uppercase">
                    Admin
                  </span>
                )}
              </div>

              <Link
                to="/settings"
                onClick={() => setProfileOpen(false)}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800/50 transition-colors"
              >
                <Settings size={14} />
                API Settings
              </Link>

              <Link
                to="/history"
                onClick={() => setProfileOpen(false)}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800/50 transition-colors"
              >
                <History size={14} />
                History
              </Link>

              {isAdmin && (
                <Link
                  to="/admin"
                  onClick={() => setProfileOpen(false)}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-purple-400 hover:bg-slate-800/50 transition-colors"
                >
                  <Shield size={14} />
                  Admin Panel
                </Link>
              )}

              <div className="border-t border-slate-700/50 mt-1">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-400 hover:bg-slate-800/50 transition-colors"
                >
                  <LogOut size={14} />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
