import React, { useCallback, useEffect, useState } from 'react';
import { Sparkles, Gift, Loader2, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToast } from '../contexts/ToastContext';
import useEscapeKey from '../hooks/useEscapeKey';
import {
  claimTrial,
  redeemCode,
  fetchTrialEligibility,
  normalizeRedeemCodeInput,
  shouldFetchTrialEligibility,
  shouldShowTrialNavEntry,
  shouldShowRedeemEntry,
  trialConfigFromSettings,
  TRIAL_CLAIMED_EVENT,
  TRIAL_ELIGIBILITY_STALE_EVENT,
} from '../services/redeemTrial';

// Trial nav entry + redeem sidebar entry (trial-nav round).
//
// - TrialNavButton: header nav pill (and a profile-menu row on small
//   screens, where the nav links are hidden). Rendered ONLY when the
//   server says this signed-in user is trial-eligible
//   (op=trial-eligibility) — claimed / ever-Pro / ineligible / admin /
//   signed-out users never see it, and loading or a failed check
//   fails closed (hidden). Click opens the claim modal.
// - RedeemSidebarRow: ToolNav (sidebar) row for every signed-in
//   non-admin; click opens the redeem modal. Admins see neither
//   entry, exactly as before this round.
// Copy is English primary with Bangla secondary. Grants stay
// server-side (claimTrial / redeemCode); the live userDoc
// subscription refreshes plan/credits after success.

function useTrialEligibility() {
  const { currentUser, userDoc, loading: authLoading, isAdminUser, adminRoleLoading } = useAuth();
  const uid = currentUser?.uid || null;
  const gate = {
    signedIn: !!currentUser,
    isAdminUser: !!isAdminUser,
    adminRoleLoading: !!adminRoleLoading,
    authLoading: !!authLoading,
    userDoc,
  };
  const canFetch = shouldFetchTrialEligibility(gate);
  const [eligibility, setEligibility] = useState({ status: 'idle', data: null, uid: null });
  const [recheckNonce, setRecheckNonce] = useState(0);

  useEffect(() => {
    if (!canFetch || !uid) return undefined;
    let cancelled = false;
    setEligibility((prev) => (prev.uid === uid && prev.status === 'ready' && recheckNonce === 0
      ? prev
      : { status: 'loading', data: null, uid }));
    fetchTrialEligibility({ force: recheckNonce > 0 })
      .then((data) => { if (!cancelled) setEligibility({ status: 'ready', data, uid }); })
      .catch(() => { if (!cancelled) setEligibility({ status: 'error', data: null, uid }); });
    return () => { cancelled = true; };
  }, [canFetch, uid, recheckNonce]);

  // A claim made anywhere (this modal, the pricing/credits card)
  // hides every mounted trial entry immediately.
  useEffect(() => {
    const onClaimed = () => setEligibility({
      status: 'ready',
      data: { eligible: false, reason: 'claimed', claimed: true, everPro: false, trialEnabled: true },
      uid,
    });
    window.addEventListener(TRIAL_CLAIMED_EVENT, onClaimed);
    return () => window.removeEventListener(TRIAL_CLAIMED_EVENT, onClaimed);
  }, [uid]);

  const recheck = useCallback(() => setRecheckNonce((n) => n + 1), []);

  useEffect(() => {
    window.addEventListener(TRIAL_ELIGIBILITY_STALE_EVENT, recheck);
    return () => window.removeEventListener(TRIAL_ELIGIBILITY_STALE_EVENT, recheck);
  }, [recheck]);
  // A verdict fetched for a different account never counts.
  const current = eligibility.uid === uid ? eligibility : { status: 'idle', data: null };
  const show = shouldShowTrialNavEntry({ ...gate, eligibility: current });
  return { show, recheck };
}

function ModalShell({ title, subtitle, onClose, children }) {
  const close = useCallback(() => onClose(), [onClose]);
  useEscapeKey(close);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button
        type="button"
        aria-label="Close"
        onClick={close}
        className="absolute inset-0 bg-black/50 backdrop-blur-[1px] cursor-default"
      />
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl p-6">
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute top-3 right-3 p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          <X size={16} />
        </button>
        <h2 className="text-lg font-extrabold text-gray-900 dark:text-white pr-8">{title}</h2>
        {subtitle && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{subtitle}</p>}
        {children}
      </div>
    </div>
  );
}

// Exported for Topbar: the profile-menu entry cannot own this modal
// (closing the menu unmounts the button), so Topbar hosts it.
export function TrialClaimModal({ onClose, onClaimError }) {
  const { settings } = useSiteSettings();
  const toast = useToast();
  const [claiming, setClaiming] = useState(false);
  const trial = trialConfigFromSettings(settings);
  const planName = settings?.prices?.[trial.planId]?.name || trial.planId;

  async function handleClaim() {
    if (claiming) return;
    setClaiming(true);
    try {
      const result = await claimTrial();
      toast.success(`${result.planName || result.plan || planName} trial started — ${result.days || trial.days} day${(result.days || trial.days) !== 1 ? 's' : ''}, ${Number(result.credits ?? trial.credits).toLocaleString()} credits. Enjoy!`);
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Could not start your trial.');
      // Eligibility may have changed under us (claimed elsewhere,
      // trial switched off) — re-ask the server; the entry hides
      // itself if the verdict is no longer eligible.
      if (onClaimError) onClaimError();
      setClaiming(false);
    }
  }

  return (
    <ModalShell title="Start your free trial" subtitle="ফ্রি ট্রায়াল শুরু করুন" onClose={onClose}>
      <div className="mt-4 rounded-xl border border-green-200 dark:border-green-900 bg-gradient-to-br from-green-50 to-white dark:from-green-900/20 dark:to-gray-900/50 p-4">
        <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-green-600 dark:text-green-400">
          <Sparkles size={12} /> Free trial · ফ্রি ট্রায়াল
        </p>
        <p className="text-base font-extrabold text-gray-900 dark:text-white mt-1">
          Try {planName} free for {trial.days} day{trial.days !== 1 ? 's' : ''}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {trial.days} দিনের {planName} প্ল্যান, {trial.credits.toLocaleString()} ক্রেডিটসহ — সম্পূর্ণ ফ্রি।
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
          {trial.credits.toLocaleString()} credits included, full {planName} features, no card needed. One trial per account.
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          কোনো কার্ড লাগবে না। প্রতি অ্যাকাউন্টে একবারই ট্রায়াল পাওয়া যাবে।
        </p>
      </div>
      <div className="flex gap-2 mt-5">
        <button
          type="button"
          onClick={handleClaim}
          disabled={claiming}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-green-500 hover:bg-green-600 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider transition-all"
        >
          {claiming ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
          {claiming ? 'Starting…' : 'Start free trial'}
        </button>
        <button
          type="button"
          onClick={onClose}
          disabled={claiming}
          className="px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-60 transition-colors"
        >
          Later · পরে
        </button>
      </div>
    </ModalShell>
  );
}

function RedeemModal({ onClose }) {
  const { settings } = useSiteSettings();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);

  async function handleRedeem() {
    if (redeeming) return;
    const normalized = normalizeRedeemCodeInput(code);
    if (!normalized) {
      toast.error('That code does not look right — it should look like CSV-XXXX-XXXX-XXXX.');
      return;
    }
    setRedeeming(true);
    try {
      const result = await redeemCode(normalized);
      setCode('');
      const planName = settings?.prices?.[result.plan]?.name || result.plan;
      toast.success(
        result.action === 'extend'
          ? `Code redeemed — your ${planName} plan was extended by ${result.days} day${result.days !== 1 ? 's' : ''} and ${Number(result.creditsAdded || 0).toLocaleString()} credits were added.`
          : `Code redeemed — ${planName} plan active for ${result.days} day${result.days !== 1 ? 's' : ''} with ${Number(result.creditsAdded || 0).toLocaleString()} credits added.`,
      );
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Could not redeem that code.');
      setRedeeming(false);
    }
  }

  return (
    <ModalShell title="Redeem code" subtitle="কোড রিডিম করুন" onClose={onClose}>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
        Enter your code to activate its plan and credits on this account.
      </p>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
        আপনার কোডটি লিখুন — প্ল্যান ও ক্রেডিট এই অ্যাকাউন্টে যোগ হবে।
      </p>
      <div className="flex flex-col sm:flex-row gap-2 mt-4">
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => { if (e.key === 'Enter') handleRedeem(); }}
          placeholder="CSV-XXXX-XXXX-XXXX"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          aria-label="Redeem code"
          className="flex-1 px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-mono tracking-wider text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:border-green-500 focus:ring-4 focus:ring-green-500/20"
        />
        <button
          type="button"
          onClick={handleRedeem}
          disabled={redeeming || !code.trim()}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-green-500 hover:bg-green-600 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider transition-all"
        >
          {redeeming ? <Loader2 size={13} className="animate-spin" /> : <Gift size={13} />}
          {redeeming ? 'Redeeming…' : 'Redeem'}
        </button>
      </div>
    </ModalShell>
  );
}

// Header nav entry. variant="nav" is the pill in the top nav and
// owns its claim modal. variant="menu" is the profile-dropdown row
// (the only nav surface on small screens): it is button-only and
// calls onOpen, because closing the dropdown unmounts the button —
// Topbar hosts the modal for that path.
export function TrialNavButton({ variant = 'nav', onOpen }) {
  const { show } = useTrialEligibility();
  const [open, setOpen] = useState(false);
  if (!show && !open) return null;

  const openModal = () => {
    if (variant === 'menu') { if (onOpen) onOpen(); return; }
    setOpen(true);
  };

  return (
    <>
      {show && (variant === 'menu' ? (
        <button
          type="button"
          onClick={openModal}
          className="w-full flex items-center gap-2 px-4 py-2 text-sm text-left text-green-600 dark:text-green-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          <Sparkles size={13} /> Free Trial
          <span className="text-[10px] text-gray-400 dark:text-gray-500">ফ্রি ট্রায়াল</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={openModal}
          title="Start your free trial · ফ্রি ট্রায়াল শুরু করুন"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider transition-colors"
        >
          <Sparkles size={11} /> Free Trial
          <span className="hidden xl:inline normal-case tracking-normal font-semibold text-white/85">ফ্রি ট্রায়াল</span>
        </button>
      ))}
      {open && (
        <TrialClaimModal
          onClose={() => setOpen(false)}
          onClaimError={() => setOpen(false)}
        />
      )}
    </>
  );
}

// Sidebar (ToolNav) row, styled to match NavRow including the
// collapsed icons-only rail. onNavigate closes the mobile drawer.
export function RedeemSidebarRow({ collapsed = false, onNavigate }) {
  const { currentUser, loading: authLoading, isAdminUser, adminRoleLoading } = useAuth();
  const [open, setOpen] = useState(false);
  const show = shouldShowRedeemEntry({
    signedIn: !!currentUser,
    isAdminUser: !!isAdminUser,
    adminRoleLoading: !!adminRoleLoading,
    authLoading: !!authLoading,
  });
  if (!show && !open) return null;

  return (
    <li>
      {show && (
        <button
          type="button"
          onClick={() => { if (onNavigate) onNavigate(); setOpen(true); }}
          title={collapsed ? 'Redeem Code · কোড রিডিম করুন' : undefined}
          aria-label="Redeem Code"
          className={`group relative w-full flex items-center gap-2.5 py-1.5 rounded-lg text-[12px] font-semibold text-left transition-all duration-150 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-900 hover:text-gray-900 dark:hover:text-white ${collapsed ? 'lg:justify-center lg:px-1.5 px-2.5' : 'px-2.5'}`}
        >
          <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-gray-100 dark:bg-gray-800/80 text-gray-500 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white transition-colors">
            <Gift size={13} />
          </span>
          <span className={`flex-1 min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
            <span className="block truncate">Redeem Code</span>
            <span className="block truncate text-[9px] font-medium text-gray-400 dark:text-gray-500">কোড রিডিম করুন</span>
          </span>
        </button>
      )}
      {open && <RedeemModal onClose={() => setOpen(false)} />}
    </li>
  );
}
