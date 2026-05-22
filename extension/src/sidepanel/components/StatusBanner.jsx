import React from 'react';
import { AlertTriangle, X, Loader2 } from 'lucide-react';

export default function StatusBanner({ kind, message, onDismiss }) {
  const isError = kind === 'error';
  const Icon = isError ? AlertTriangle : Loader2;
  return (
    <div
      role="status"
      className={`flex items-start gap-2 border-b px-3 py-2 text-xs ${
        isError
          ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
      }`}
    >
      <Icon size={14} className={isError ? '' : 'animate-spin'} />
      <div className="flex-1 leading-snug break-words">{message}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="opacity-70 hover:opacity-100"
          aria-label="Dismiss"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}
