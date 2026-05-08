import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Key } from 'lucide-react';
import SiteMeta from '../components/SiteMeta';
import Topbar from '../components/Topbar';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import ApiKeysModal from '../components/ApiKeysModal';
import ReplicateBYOKCard from '../components/ReplicateBYOKCard';

export default function ApiSettings() {
  const [open, setOpen] = useState(true);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta title="API Settings" noindex />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />
      <main className="flex-1 pt-[56px] lg:pl-[220px]">
        <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm transition-colors">
            <ArrowLeft size={16} /> Back to Dashboard
          </Link>

          <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 text-center">
            <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-green-100 dark:bg-green-900/30 mb-3">
              <Key size={22} className="text-green-600 dark:text-green-400" />
            </div>
            <h1 className="text-2xl font-bold mb-1">Metadata Generator Keys</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-5 max-w-md mx-auto">
              Configure your AI provider API keys for the Metadata Generator. Multiple keys per provider are rotated automatically when one hits a rate limit.
            </p>
            <button
              onClick={() => setOpen(true)}
              className="px-5 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
            >
              Manage Keys
            </button>
          </div>

          <ReplicateBYOKCard />
        </div>
        <Footer />
      </main>

      <ApiKeysModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
