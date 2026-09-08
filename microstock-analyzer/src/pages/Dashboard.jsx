import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/config';
import {
  BarChart3, TrendingUp, Search, Download, Eye, DollarSign, Users,
  LogOut, Shield, Sun, Moon, Menu, X, Home, Target, Hash, Image, Briefcase,
} from 'lucide-react';
import { OverviewPage, CompetitorsPage, NichesPage, KeywordsPage, DownloadsPage, PortfolioPage } from './dashboard/DashboardPages';
import SearchPageFull from './dashboard/SearchPageFull';

const NAV = [
  { key: 'overview', label: 'Overview', icon: Home },
  { key: 'search', label: 'Search', icon: Search },
  { key: 'competitors', label: 'Competitors', icon: Users },
  { key: 'niches', label: 'Niches', icon: Target },
  { key: 'keywords', label: 'Keywords', icon: Hash },
  { key: 'downloads', label: 'Downloads', icon: Download },
  { key: 'portfolio', label: 'Portfolio', icon: Briefcase },
];

const PAGES = {
  overview: OverviewPage,
  search: SearchPageFull,
  competitors: CompetitorsPage,
  niches: NichesPage,
  keywords: KeywordsPage,
  downloads: DownloadsPage,
  portfolio: PortfolioPage,
};

export default function Dashboard({ user, userDoc, settings }) {
  const [active, setActive] = useState('overview');
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark' || (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  async function handleLogout() {
    await signOut(auth);
  }

  const Page = PAGES[active] || OverviewPage;
  const isAdmin = user?.email === 'minhajulofficial.bd@gmail.com';

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors">
      {/* Topbar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-center gap-3">
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="lg:hidden p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <button onClick={() => setCollapsed(!collapsed)} className="hidden lg:flex p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
            <Menu className="w-4 h-4" />
          </button>
          <Link to="/" className="flex items-center gap-2">
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg w-8 h-8 flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm hidden sm:block">TAS Tracker</span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDark(!dark)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {isAdmin && <Link to="/admin" className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><Shield className="w-4 h-4" /></Link>}
          <span className="text-xs text-gray-500 hidden sm:block">{user?.email}</span>
          <button onClick={handleLogout} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800" title="Logout">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Mobile overlay */}
        {sidebarOpen && <div className="fixed inset-0 z-20 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        {/* Sidebar */}
        <aside className={`${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 fixed lg:sticky top-14 left-0 z-30 ${collapsed ? 'w-16' : 'w-56'} h-[calc(100vh-56px)] bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 overflow-y-auto transition-all`}>
          <nav className="p-2">
            {!collapsed && <p className="px-2 mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">Dashboard</p>}
            <div className="space-y-0.5">
              {NAV.map((n) => (
                <button key={n.key} onClick={() => { setActive(n.key); setSidebarOpen(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${active === n.key ? 'bg-brand-50 dark:bg-brand-900/20 text-brand-700 dark:text-brand-300 font-medium' : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-400'} ${collapsed ? 'lg:justify-center lg:px-2' : ''}`} title={collapsed ? n.label : undefined}>
                <n.icon className="w-4 h-4 flex-shrink-0" />
                {!collapsed && <span>{n.label}</span>}
              </button>
              ))}
            </div>
          </nav>
        </aside>

        {/* Main */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 overflow-y-auto">
          <Page />
        </main>
      </div>
    </div>
  );
}
