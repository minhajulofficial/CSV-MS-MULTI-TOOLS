import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, Coins, Crown, Ban, LogIn, Sparkles, Loader2 } from 'lucide-react';

/**
 * Renders the appropriate banner for a gated tool. Pass the gate object
 * returned by `useToolGate(toolKey)` and an `onSignIn` callback (so the
 * tool page can open its existing AuthModal in-place rather than route
 * away). The banner is also responsible for the small "X credits / run"
 * badge that shows above the dropzone for free-charged tools.
 */
export default function ToolGateBanner({ gate, onSignIn, toolLabel }) {
  // Entitlement still resolving (plan/credits not loaded yet): never
  // show a lock for a state we have not measured — a paid user saw a
  // "Premium tool" flash here right after sign-in.
  if (gate.loading) {
    return (
      <div className="mb-4 rounded-2xl border p-4 bg-gray-50 dark:bg-gray-900/40 border-gray-200 dark:border-gray-800 text-gray-500 dark:text-gray-400">
        <div className="flex items-center gap-3">
          <Loader2 size={16} className="animate-spin shrink-0" />
          <p className="text-sm font-bold">Checking access…</p>
        </div>
      </div>
    );
  }
  if (gate.allowed) return null;

  const tone = (() => {
    switch (gate.reason) {
      case 'premium-required': return 'amber';
      case 'out-of-credits':   return 'amber';
      case 'sign-in-required': return 'green';
      case 'api-onboarding-required': return 'green';
    case 'blocked':          return 'red';
      case 'disabled':         return 'gray';
      default:                 return 'gray';
    }
  })();

  const palette = {
    amber: 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-100',
    green: 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800/60 text-green-900 dark:text-green-100',
    red:   'bg-red-50   dark:bg-red-900/20   border-red-200   dark:border-red-800/60   text-red-900   dark:text-red-100',
    gray:  'bg-gray-50  dark:bg-gray-900/40  border-gray-200  dark:border-gray-800     text-gray-700  dark:text-gray-200',
  }[tone];

  let icon = <Lock size={16} />;
  let title = 'Locked';
  let body = '';
  let actions = null;

  switch (gate.reason) {
    case 'sign-in-required':
      icon = <LogIn size={16} />;
      title = `Sign in to use ${toolLabel || 'this tool'}`;
      body = gate.cost > 0
        ? `Free accounts get 50 credits to start. ${toolLabel || 'This tool'} costs ${gate.cost} credits per run.`
        : `${toolLabel || 'This tool'} is free for signed-in users — create a free account to unlock it.`;
      actions = (
        <button
          onClick={onSignIn}
          className="px-3 py-1.5 rounded-full bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all">
          Sign in / Sign up
        </button>
      );
      break;
    case 'out-of-credits':
      icon = <Coins size={16} />;
      title = 'Out of credits';
      body = `${toolLabel || 'This tool'} costs ${gate.cost} credits per run and you have ${gate.credits} left. Upgrade your plan or wait for the next reset.`;
      actions = (
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/pricing" className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1">
            <Crown size={12} /> Upgrade
          </Link>
          <Link to="/credits" className="px-3 py-1.5 rounded-full border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-200 text-[11px] font-bold uppercase tracking-wider transition-all">
            Top up
          </Link>
        </div>
      );
      break;
    case 'premium-required':
      icon = <Crown size={16} />;
      title = 'Premium tool';
      body = `${toolLabel || 'This tool'} is available for paid plans only. Upgrade to unlock — your other tools keep working as usual.`;
      actions = (
        <Link to="/pricing" className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1">
          <Crown size={12} /> See plans
        </Link>
      );
      break;
    case 'api-onboarding-required': {
      icon = <Lock size={16} />;
      title = 'API Hub task complete korte hobe';
      const ob = gate.onboarding;
      body = `${toolLabel || 'This tool'} backend AI use kore, tai API Hub task complete na korle use kora jabe na. API Hub-e giye API key add kore task-ta shesh korun — bonus credits-o paben. (${toolLabel || 'This tool'} uses backend AI and stays locked until you finish the API Hub task.)`;
      actions = (
        <div>
          {ob && ob.total > 0 && (
            <div className="mb-3">
              <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                <span>API key progress</span>
                <span>{ob.added}/{ob.total} keys · {ob.percent}%</span>
              </div>
              <div className="h-2 rounded-full bg-green-200/70 dark:bg-green-900/50 overflow-hidden">
                <div className="h-full rounded-full bg-green-500 transition-all" style={{ width: `${ob.percent}%` }} />
              </div>
            </div>
          )}
          <Link to="/api" className="px-4 py-2 rounded-full bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1">
            <Sparkles size={12} /> API Hub-e jan — task complete korun
          </Link>
        </div>
      );
      break;
    }
    case 'blocked':
      icon = <Ban size={16} />;
      title = 'Account paused';
      body = 'Your account has been paused by the admin. Contact support to restore access.';
      break;
    case 'disabled':
    default:
      icon = <Sparkles size={16} />;
      title = 'Coming back soon';
      body = 'The admin has temporarily turned this tool off. Check back later.';
  }

  return (
    <div className={`mb-4 rounded-2xl border p-4 ${palette}`}>
      <div className="flex items-start gap-3">
        <div className="shrink-0 mt-0.5 opacity-80">{icon}</div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-extrabold tracking-tight">{title}</p>
          <p className="text-xs leading-relaxed opacity-90 mt-1">{body}</p>
          {actions && <div className="mt-3">{actions}</div>}
        </div>
      </div>
    </div>
  );
}

/** Compact "X credits / run" badge for the tool's settings header. */
export function CreditCostBadge({ cost }) {
  if (!cost) {
    return (
      <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 font-bold uppercase tracking-wider inline-flex items-center gap-1">
        <Sparkles size={9} /> Free of charge
      </span>
    );
  }
  return (
    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 font-bold uppercase tracking-wider inline-flex items-center gap-1">
      <Coins size={9} /> {cost} credit{cost === 1 ? '' : 's'} / run
    </span>
  );
}
