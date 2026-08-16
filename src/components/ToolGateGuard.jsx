// ToolGateGuard — wraps a tool page and replaces the entire body
// with a sign-in / blocked banner when the tool gate disallows access.
//
// Tools that integrate the gate inline (Upscaler, BG Remover, Converter)
// can still render <ToolGateBanner> in their body for richer pre-flight
// hints; this guard is the *page-level* hard stop for cases like
// "global login required" where the tool body shouldn't render at all.

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Topbar from './Topbar';
import ToolNav from './ToolNav';
import Footer from './Footer';
import SiteMeta from './SiteMeta';
import ToolGateBanner from './ToolGateBanner';
import AuthModal from './AuthModal';
import { useToolGate } from '../hooks/useToolGate';
import { TOOL_META } from '../services/userService';

export default function ToolGateGuard({ toolKey, children }) {
  const gate = useToolGate(toolKey);
  const [showAuth, setShowAuth] = useState(false);
  const meta = TOOL_META[toolKey] || { label: 'this tool' };

  if (gate.allowed) return children;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta title={`${meta.label} · Sign in required`} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <div className="max-w-[720px] mx-auto px-3 md:px-5 py-10">
          <Link to="/tools/generator" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-xs mb-4 transition-colors">
            <ArrowLeft size={14} /> Back to Generator
          </Link>
          <ToolGateBanner gate={gate} toolLabel={meta.label} onSignIn={() => setShowAuth(true)} />
        </div>
      </main>

      <Footer />
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}
