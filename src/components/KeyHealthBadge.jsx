// Shared key-health badge (one component for every surface that shows
// a key's status — ApiOnboardingTask key chips, and any future key list).
// Replaces the duplicated badge logic that used to live in
// ApiOnboardingTask.jsx (KeyHealthBadge) and the retired ApiKeysModal
// (KeyStatusBadges). Both computed the cooldown from a hardcoded
// 5 minutes and ignored entry.cooldownMs, so a 1-hour quota park read
// "Unhealthy" after 5 minutes and a stale "Unhealthy" never cleared.
//
// Receives only masked status — never a key value. `entry`:
// { id, masked, status, health, lastFailedAt, cooldownMs, verified,
//   lastVerifiedAt, lastVerifyNote, limited }.
// `onVerify` runs the per-key re-check; `verifying` shows the spinner.
import React from 'react';
import { CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { getKeyDisplayStatus } from '../services/aiApi';
import { timeAgo } from '../services/adobeTrackerService';

function cooldownText(ms) {
  if (ms >= 3600000) return `~${Math.ceil(ms / 3600000)}h left`;
  if (ms >= 60000) return `~${Math.ceil(ms / 60000)}m left`;
  return '~1m left';
}

const TONE_CLASS = {
  green: 'bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400',
  amber: 'bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400',
  red: 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400',
  grey: 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400',
};

export default function KeyHealthBadge({ entry, onVerify, verifying }) {
  const display = getKeyDisplayStatus(entry || {});
  const checked = display.lastVerifiedAt ? timeAgo(display.lastVerifiedAt) : '';
  const tooltip = [
    display.label,
    checked ? `Checked ${checked}` : 'Never checked',
    display.lastVerifyNote || '',
  ].filter(Boolean).join(' · ');
  // States that want a re-check button: never verified, proven wrong,
  // or a stale unhealthy flag whose cooldown expired.
  const needsVerify =
    display.status === 'unverified' || display.status === 'invalid' || display.status === 'recheck';
  const label = display.status === 'cooling'
    ? `Cooling down · ${cooldownText(display.cooldownLeftMs)}`
    : display.label;
  return (
    <span className="inline-flex items-center gap-1 shrink-0">
      <span
        title={tooltip}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${TONE_CLASS[display.tone] || TONE_CLASS.grey}`}
      >
        {display.status === 'verified' ? (
          <CheckCircle2 size={11} />
        ) : (
          <span className={`w-1.5 h-1.5 rounded-full ${display.tone === 'red' ? 'bg-red-500' : display.tone === 'amber' ? 'bg-amber-500' : 'bg-gray-400'}`} />
        )}
        {label}
      </span>
      {checked && (display.status === 'verified' || display.status === 'limited') && (
        <span className="text-[9px] text-gray-400 whitespace-nowrap">Checked {checked}</span>
      )}
      {needsVerify && onVerify && (
        <button
          type="button"
          onClick={onVerify}
          disabled={verifying}
          title="Verify this key against its provider"
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 disabled:opacity-40"
        >
          {verifying ? <Loader2 size={10} className="animate-spin" /> : <RefreshCw size={10} />}
          {verifying ? 'Checking…' : 'Verify'}
        </button>
      )}
    </span>
  );
}
