import React from 'react';
import {
  Settings as SettingsIcon, Download, Wand2, Sparkles, Coins,
  Trash2, RefreshCw,
} from 'lucide-react';
import CaptureToggle from './CaptureToggle.jsx';
import UserPill from './UserPill.jsx';

export default function HeaderBar({
  providerCount = 0,
  onOpenSettings,
  onExport,
  exportDisabled,
  onClearPrompts,
  onReloadExtension,
  promptCount,
  captureMode,
  onToggleCapture,
  userDoc,
  extensionConfig,
}) {
  // Admin-controlled credit policy badge. When charging is off (the
  // default), show a green "Free" pip so users immediately understand
  // generations won't deduct credits. When on, show the per-call cost.
  const charge = !!extensionConfig?.chargeCredits;
  const cost = Math.max(0, Number(extensionConfig?.creditsPerGeneration) || 0);
  const policyBadge = !charge || cost === 0
    ? { label: 'Free', tone: 'free', Icon: Sparkles }
    : { label: `${cost} cr/gen`, tone: 'paid', Icon: Coins };
  const PolicyIcon = policyBadge.Icon;
  // Provider strip mirrors the site's auto-fallback UX: we don't show a
  // single "active" provider, we show how many providers will be tried.
  const subtitle = providerCount === 0
    ? 'No providers synced'
    : providerCount === 1
      ? '1 provider · auto-fallback ready'
      : `${providerCount} providers · auto-fallback`;

  return (
    <header className="border-b border-zinc-800/80 bg-zinc-950/95">
      {/* Row 1: brand + provider count + utility icons */}
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-amber-400 to-orange-600 text-zinc-900">
            <Wand2 size={16} strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 leading-tight">
              <span className="text-sm font-semibold text-zinc-100">CSV Tree</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-[1px] text-[9px] font-semibold uppercase tracking-wider ${
                  policyBadge.tone === 'free'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                }`}
                title={policyBadge.tone === 'free'
                  ? 'Generations are free — set by the CSV Tree admin'
                  : `Each generation costs ${cost} credit${cost === 1 ? '' : 's'} — set by the CSV Tree admin`}
              >
                <PolicyIcon size={9} />
                {policyBadge.label}
              </span>
            </div>
            <div className="text-[10px] uppercase tracking-wide text-zinc-500 leading-tight truncate">
              {subtitle}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {userDoc ? <UserPill userDoc={userDoc} onClick={onOpenSettings} /> : null}
          <button
            type="button"
            onClick={onExport}
            disabled={exportDisabled}
            className="btn-ghost disabled:opacity-30 disabled:hover:bg-transparent"
            title={exportDisabled ? 'No prompts collected yet' : `Export ${promptCount} prompt(s) as .txt`}
          >
            <Download size={15} />
            <span className="hidden sm:inline">.txt</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="btn-ghost"
            title="Settings"
          >
            <SettingsIcon size={15} />
          </button>
        </div>
      </div>

      {/* Row 2: the primary CTA — Start Capture pill — quick actions
         (Clear / Reload) and the live count. Clear + Reload are kept
         on the main row so the user can wipe a finished batch or
         restart the SW without ever opening Settings. */}
      <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
        <CaptureToggle enabled={captureMode} onToggle={onToggleCapture} />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onClearPrompts}
            disabled={!promptCount}
            className="btn-ghost text-[10px] uppercase tracking-wide gap-1 disabled:opacity-30 disabled:hover:bg-transparent"
            title={promptCount
              ? `Clear all ${promptCount} generated prompt${promptCount === 1 ? '' : 's'}`
              : 'Nothing to clear yet'}
          >
            <Trash2 size={11} />
            <span className="hidden sm:inline">Clear</span>
          </button>
          <button
            type="button"
            onClick={onReloadExtension}
            className="btn-ghost text-[10px] uppercase tracking-wide gap-1"
            title="Reload the extension (restart background service worker)"
          >
            <RefreshCw size={11} />
            <span className="hidden sm:inline">Reload</span>
          </button>
          <span className="text-[10px] uppercase tracking-wide text-zinc-500 ml-1">
            {promptCount} prompt{promptCount === 1 ? '' : 's'}
          </span>
        </div>
      </div>
    </header>
  );
}
