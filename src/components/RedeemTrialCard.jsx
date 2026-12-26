import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Gift, Loader2, Clock, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { useToast } from '../contexts/ToastContext';
import {
  claimTrial,
  redeemCode,
  normalizeRedeemCodeInput,
  trialUiState,
  formatCountdown,
} from '../services/redeemTrial';

// Trial claim + redeem-code card (trial/redeem round). Rendered on
// /pricing, /credits and /dashboard/subscription. Self-gating:
// signed-out visitors and admins see nothing (admins cannot claim or
// redeem — a grant would overwrite their own plan; the server enforces
// the same rule). Grants are written server-side; the live userDoc
// subscription refreshes plan/credits in the UI after success.
export default function RedeemTrialCard({ className = '' }) {
  const { currentUser, userDoc, isAdminUser } = useAuth();
  const { settings } = useSiteSettings();
  const toast = useToast();
  const [claiming, setClaiming] = useState(false);
  const [code, setCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);

  if (!currentUser || isAdminUser) return null;

  const trial = trialUiState({ settings, userDoc, isAdminUser });

  async function handleClaim() {
    if (claiming) return;
    setClaiming(true);
    try {
      const result = await claimTrial();
      toast.success(`${result.planName || result.plan} trial started — ${result.days} day${result.days !== 1 ? 's' : ''}, ${Number(result.credits || 0).toLocaleString()} credits. Enjoy!`);
    } catch (err) {
      toast.error(err?.message || 'Could not start your trial.');
    }
    setClaiming(false);
  }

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
    } catch (err) {
      toast.error(err?.message || 'Could not redeem that code.');
    }
    setRedeeming(false);
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {trial.mode === 'claim' && (
        <div className="rounded-2xl border border-green-200 dark:border-green-900 bg-gradient-to-br from-green-50 to-white dark:from-green-900/20 dark:to-gray-900/50 p-5 md:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-green-600 dark:text-green-400">
                <Sparkles size={12} /> Free trial
              </p>
              <h3 className="text-lg font-extrabold text-gray-900 dark:text-white mt-1">
                Try {trial.planName} free for {trial.days} day{trial.days !== 1 ? 's' : ''}
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                {trial.credits.toLocaleString()} credits included, full {trial.planName} features, no card needed. One trial per account.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClaim}
              disabled={claiming}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-green-500 hover:bg-green-600 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider transition-all"
            >
              {claiming ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {claiming ? 'Starting…' : 'Start free trial'}
            </button>
          </div>
        </div>
      )}

      {trial.mode === 'active' && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 px-5 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
              <Clock size={14} />
              Your {trial.planName} trial ends in {formatCountdown(trial.endsAtMs)}
              {trial.endsAtMs ? ` (${new Date(trial.endsAtMs).toLocaleDateString()})` : ''}.
              After that you return to the Free plan and the balance becomes 0.
            </p>
            <Link
              to="/pricing"
              className="shrink-0 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200 hover:underline"
            >
              Keep {trial.planName} <ArrowRight size={12} />
            </Link>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-5 md:p-6">
        <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-green-600 dark:text-green-400">
          <Gift size={12} /> Redeem code
        </p>
        <h3 className="text-lg font-extrabold text-gray-900 dark:text-white mt-1">Have a redeem code?</h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Enter your code to activate its plan and credits on this account.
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
      </div>
    </div>
  );
}
