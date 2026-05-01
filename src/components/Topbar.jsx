import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlayCircle, Mail, CreditCard, LogOut, Clock, Coins, Shield } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function Topbar({ onTutorialOpen }) {
  const { currentUser, logout, credits, isAdmin } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const navigate = useNavigate();
  const dropdownRef = useRef(null);

  async function handleLogout() {
    setProfileOpen(false);
    await logout();
    navigate('/login');
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="fixed top-0 left-0 lg:left-[280px] right-0 h-[70px] z-30 flex items-center justify-between px-6 lg:px-8 bg-dark-900/80 backdrop-blur-xl border-b border-slate-800/40">
      {/* Logo */}
      <div className="flex items-center pl-10 lg:pl-0">
        <h1 className="text-xl font-bold">
          <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            csvtree
          </span>
        </h1>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-3">
        {/* Credits display */}
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <Coins size={14} className="text-amber-400" />
          <span className="text-sm font-semibold text-amber-400">
            {isAdmin ? '\u221E' : credits}
          </span>
          <span className="text-xs text-amber-400/60 hidden sm:inline">credits</span>
        </div>

        <button
          onClick={() => onTutorialOpen && onTutorialOpen()}
          className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all duration-200"
        >
          <PlayCircle size={16} />
          Tutorial
        </button>
        <button
          onClick={() => navigate('/contact')}
          className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25 transition-all duration-200"
        >
          <Mail size={16} />
          Contact
        </button>
        <button
          onClick={() => navigate('/pricing')}
          className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all duration-200"
        >
          <CreditCard size={16} />
          Pricing
        </button>

        {/* User Avatar */}
        <div className="relative ml-1" ref={dropdownRef}>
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
            <div className="absolute right-0 top-full mt-2 w-52 rounded-xl shadow-2xl border bg-dark-800 border-slate-700/50 py-1 z-50">
              <div className="px-4 py-3 border-b border-slate-700/50">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-white truncate">{currentUser?.displayName || 'User'}</p>
                  {isAdmin && (
                    <span className="px-1.5 py-0.5 bg-amber-500/15 text-amber-400 text-[9px] font-semibold rounded border border-amber-500/30">
                      ADMIN
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 truncate">{currentUser?.email}</p>
                <div className="flex items-center gap-1 mt-1.5">
                  <Coins size={10} className="text-amber-400" />
                  <span className="text-[10px] text-amber-400 font-medium">
                    {isAdmin ? 'Unlimited credits' : `${credits} credits remaining`}
                  </span>
                </div>
              </div>

              <button
                onClick={() => { setProfileOpen(false); navigate('/history'); }}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800/50 transition-colors"
              >
                <Clock size={14} />
                History
              </button>

              {isAdmin && (
                <button
                  onClick={() => { setProfileOpen(false); navigate('/admin'); }}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-amber-400 hover:bg-slate-800/50 transition-colors"
                >
                  <Shield size={14} />
                  Admin Panel
                </button>
              )}

              <div className="mx-3 border-t border-slate-700/50" />

              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-400 hover:bg-slate-800/50 transition-colors"
              >
                <LogOut size={14} />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
