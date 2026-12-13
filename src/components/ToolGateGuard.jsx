// ToolGateGuard — wraps a tool page and enforces the tool gate.
//
// Hard stop (banner only): signed out on a login tool, blocked, disabled,
// API setup pending, still loading.
// Locked preview: premium tool for a free plan, expired subscription, or
// out of credits. The visitor sees the tool's full interface, blurred and
// inert (nothing clickable or focusable), with an upgrade card on top —
// so they can see what they would get. The sidebar and header stay live.

import React, { useEffect, useRef, useState } from 'react';
import { Crown, Check } from 'lucide-react';

import Topbar from './Topbar';
import AdSlot from './AdSlot';
import ToolNav from './ToolNav';
import Footer from './Footer';
import SiteMeta from './SiteMeta';
import ToolGateBanner from './ToolGateBanner';
import AuthModal from './AuthModal';
import { useToolGate } from '../hooks/useToolGate';
import { TOOL_META } from '../services/userService';

const PREVIEW_REASONS = new Set(['premium-required', 'subscription-expired', 'out-of-credits']);

export default function ToolGateGuard({ toolKey, children }) {
  const gate = useToolGate(toolKey);
  const [showAuth, setShowAuth] = useState(false);
  const meta = TOOL_META[toolKey] || { label: 'this tool' };

  if (gate.allowed) return children;
  if (PREVIEW_REASONS.has(gate.reason)) return <LockedPreview gate={gate} meta={meta}>{children}</LockedPreview>;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta title={`${meta.label} · Sign in required`} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)]">
        <AdSlot slotId="tools-top" />
        <div className="max-w-[720px] mx-auto px-3 md:px-5 py-10">
          <ToolGateBanner gate={gate} toolLabel={meta.label} onSignIn={() => setShowAuth(true)} />
        </div>
        <AdSlot slotId="tools-bottom" />
      </main>

      <Footer />
      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </div>
  );
}

// Blur + inert every <main> of the wrapped page (tool pages render their
// own Topbar/ToolNav outside <main>, so navigation keeps working).
function LockedPreview({ gate, meta, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const lock = () => {
      root.querySelectorAll('main').forEach((m) => {
        if (m.dataset.gateLocked) return;
        m.dataset.gateLocked = '1';
        m.setAttribute('inert', '');
        m.setAttribute('aria-hidden', 'true');
        m.classList.add('tool-locked-preview');
      });
    };
    lock();
    const obs = new MutationObserver(lock);
    obs.observe(root, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);

  const premium = gate.reason !== 'out-of-credits';
  const perks = premium
    ? ['Full access to this tool', 'All premium tools unlocked', 'More monthly credits']
    : ['Top up credits in seconds', 'Plans include monthly credits', 'Your work and settings stay here'];
  return (
    <div ref={ref} className="tool-locked-root">
      {children}
      <div className="fixed z-30 inset-x-0 bottom-0 top-[56px] lg:left-[var(--toolnav-w,220px)] flex items-center justify-center p-4 pointer-events-none">
        <div role="dialog" aria-labelledby="gate-preview-title" className="pointer-events-auto w-full max-w-[400px] rounded-2xl bg-white/95 dark:bg-gray-900/95 backdrop-blur border border-amber-200/80 dark:border-amber-800/40 shadow-2xl p-6 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-lg shadow-amber-500/30">
            <Crown size={22} />
          </div>
          <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">{premium ? 'Premium tool' : 'Out of credits'}</p>
          <h2 id="gate-preview-title" className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{meta.label}</h2>
          {meta.tagline && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{meta.tagline}</p>}
          <ul className="mt-4 space-y-1.5 text-left">
            {perks.map((p) => (
              <li key={p} className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300"><Check size={13} className="text-emerald-500 shrink-0" />{p}</li>
            ))}
          </ul>
          <div className="mt-5 [&>div]:!m-0 [&>div]:text-left">
            <ToolGateBanner gate={gate} toolLabel={meta.label} />
          </div>
          <p className="mt-3 text-[10px] text-gray-400">You&apos;re looking at a preview — the tool unlocks right after upgrading.</p>
        </div>
      </div>
    </div>
  );
}
