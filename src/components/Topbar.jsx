import React from 'react';
import { PlayCircle, Mail, CreditCard, User } from 'lucide-react';

export default function Topbar() {
  return (
    <header className="fixed top-0 left-0 lg:left-[280px] right-0 h-[70px] z-30 flex items-center justify-between px-6 lg:px-8 bg-dark-900/80 backdrop-blur-xl border-b border-slate-800/40">
      {/* Logo */}
      <div className="flex items-center pl-10 lg:pl-0">
        <h1 className="text-xl font-bold">
          <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            SKILL ITBD
          </span>
        </h1>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-3">
        <button className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25 transition-all duration-200">
          <PlayCircle size={16} />
          Tutorial
        </button>
        <button className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25 transition-all duration-200">
          <Mail size={16} />
          Contact
        </button>
        <button className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all duration-200">
          <CreditCard size={16} />
          Pricing
        </button>

        {/* User Avatar */}
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center cursor-pointer hover:shadow-lg hover:shadow-blue-500/20 transition-all duration-200 ml-1">
          <User size={16} className="text-white" />
        </div>
      </div>
    </header>
  );
}
