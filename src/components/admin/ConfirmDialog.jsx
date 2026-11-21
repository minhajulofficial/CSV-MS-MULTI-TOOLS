import React, { useEffect } from 'react';

// Shared in-app confirm dialog for the admin (round 10 demo styling).
// Replaces window.confirm / window.alert / window.prompt, which the
// cloud browser auto-dismisses — so destructive admin actions silently
// did nothing there (live check 2026-11-21: Tier Keys Remove,
// Notifications publish/delete, Master Prompts delete all no-ops).
//
// Controlled component: the caller owns `open` state and runs the
// action from onConfirm. Destructive actions stay gated (danger +
// explicit confirm), with the same wording as the old native dialogs.
// Optional `children` renders between the message and the buttons —
// used for the prompt replacements (Set credits number input,
// rejection-reason / test-email text inputs).
// Optional `confirmClassName` overrides the confirm button styling
// (e.g. the active group's primaryBtn); default is the demo brand
// gradient, danger is always red. Behavior unchanged from round 9
// (Escape + overlay cancel, z-[100]).
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  confirmClassName,
  onConfirm,
  onCancel,
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && onCancel) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const confirmCls = danger
    ? 'px-4 py-2 rounded-[12px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold uppercase tracking-wider transition-colors'
    : confirmClassName ||
      'px-4 py-2 rounded-[12px] bg-[linear-gradient(135deg,#052E22_0%,#0B5C3A_48%,#22C55E_125%)] hover:opacity-90 text-white text-xs font-bold uppercase tracking-wider transition-opacity';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-sm rounded-[20px] bg-white dark:bg-[#101F17] border border-[#E6EBE8] dark:border-[#1E3327] shadow-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-display font-bold text-[#0B1F14] dark:text-white">{title}</h3>
        {message && (
          <p className="text-sm text-[#64748B] dark:text-gray-300 mt-2 whitespace-pre-line">{message}</p>
        )}
        {children}
        <div className="flex justify-end gap-2 mt-5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-[12px] border border-[#E6EBE8] dark:border-[#1E3327] bg-white dark:bg-[#101F17] text-xs font-bold uppercase tracking-wider text-[#0B1F14] dark:text-gray-100 hover:bg-[#F8FAF8] dark:hover:bg-[#0F1F16] transition-colors"
          >
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} className={confirmCls}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
