import React from 'react';
import { Settings as SettingsIcon, Download, Wand2 } from 'lucide-react';
import CaptureToggle from './CaptureToggle.jsx';
import UserPill from './UserPill.jsx';

export default function HeaderBar({
  providerCount = 0,
  onOpenSettings,
  onExport,
  exportDisabled,
  promptCount,
  captureMode,
  onToggleCapture,
  userDoc,
}) {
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
            <div className="text-sm font-semibold text-zinc-100 leading-tight">CSV Tree</div>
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

      {/* Row 2: the primary CTA — Start Capture pill — and the live count */}
      <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
        <CaptureToggle enabled={captureMode} onToggle={onToggleCapture} />
        <span className="text-[10px] uppercase tracking-wide text-zinc-500">
          {promptCount} prompt{promptCount === 1 ? '' : 's'}
        </span>
      </div>
    </header>
  );
}
