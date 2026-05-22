import React, { useState, useCallback } from 'react';
import { LogIn, Loader2, AlertTriangle } from 'lucide-react';
import { signInWithChromeGoogle } from '../../lib/native-auth.js';

/**
 * Primary call-to-action: sign in with Google directly inside the
 * extension via chrome.identity.getAuthToken. No site visit required.
 *
 * The "G" icon mark is an inline SVG so we don't pull in the Google
 * brand from a CDN (CSP would block it anyway).
 */
function GoogleMark({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
      <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
      <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
      <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
    </svg>
  );
}

export default function SignInButton({ size = 'lg', autoFocus = false }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleSignIn = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithChromeGoogle({ interactive: true });
      // No need to do anything else — the native sync controller is
      // listening to onAuthStateChanged and will populate
      // chrome.storage.local within a tick.
    } catch (e) {
      setError(e?.message || 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }, []);

  const classes = size === 'sm'
    ? 'btn-primary w-full justify-center gap-2 text-xs py-2'
    : 'btn-primary w-full justify-center gap-2';

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleSignIn}
        disabled={busy}
        autoFocus={autoFocus}
        className={classes}
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : <GoogleMark size={14} />}
        {busy ? 'Signing in\u2026' : 'Sign in with Google'}
      </button>
      {error && (
        <div className="rounded-md border border-rose-500/30 bg-rose-500/5 p-2 flex items-start gap-1.5 text-[11px] text-rose-200">
          <AlertTriangle size={11} className="mt-0.5 flex-shrink-0" />
          <span className="leading-snug">{error}</span>
        </div>
      )}
    </div>
  );
}
