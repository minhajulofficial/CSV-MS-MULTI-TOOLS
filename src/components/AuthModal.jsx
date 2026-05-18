// Google-only sign-in modal.
//
// Email/password sign-up + sign-in were removed in favour of a single
// Google OAuth flow. Existing accounts that were created via email/password
// keep working via Firebase Auth's "One account per email" option — signing
// in with Google using the same address links the providers automatically,
// so the user's Firestore profile (credits, plan, history) is preserved.

import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { X, Loader2, KeyRound } from 'lucide-react';
import useEscapeKey from '../hooks/useEscapeKey';

export default function AuthModal({ onClose }) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { loginWithGoogle } = useAuth();
  const toast = useToast();

  useEscapeKey(onClose);

  function mapAuthError(err) {
    const map = {
      'auth/network-request-failed': 'Network error. Check your connection and try again.',
      'auth/unauthorized-domain':
        'This domain is not authorised. Add it in Firebase Console → Authentication → Settings → Authorised domains.',
      'auth/popup-blocked': 'Popup was blocked. Please allow popups in your browser and try again.',
      'auth/popup-closed-by-user': 'Sign-in window was closed before completing.',
      'auth/cancelled-popup-request': 'Another sign-in request is in progress.',
      'auth/operation-not-allowed':
        'Google sign-in is not enabled for this project. Enable it in Firebase Console → Authentication → Sign-in method.',
      'auth/account-exists-with-different-credential':
        'An account with this email already exists with a different sign-in method.',
    };
    return map[err?.code] || err?.message || 'Authentication failed. Please try again.';
  }

  async function handleGoogle() {
    setError('');
    setLoading(true);
    try {
      const res = await loginWithGoogle();
      // `res` is null when the flow falls through to signInWithRedirect
      // (mobile / popup-blocked); in that case the page reloads and
      // AuthContext's getRedirectResult effect finishes the sign-in.
      if (res) {
        toast.success('Signed in with Google.');
        onClose();
      }
    } catch (err) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setError(mapAuthError(err));
      }
    }
    setLoading(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center modal-overlay" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 dark:bg-black/60" />
      <div
        className="relative w-full max-w-md mx-4 rounded-2xl bg-white dark:bg-gray-900 shadow-2xl p-8 modal-content"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
        >
          <X size={18} />
        </button>

        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-1.5 text-green-500 text-xs font-bold uppercase tracking-[0.2em] mb-2">
            <KeyRound size={14} />
            Secure Gateway
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Sign in to CSV Tree</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Continue with your Google account to access your metadata workspace.
          </p>
        </div>

        {error && (
          <div className="mb-4 px-3 py-2.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-xs">
            {error}
          </div>
        )}

        <button
          onClick={handleGoogle}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 py-3 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-700 dark:text-gray-300 font-semibold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 transition-all"
        >
          {loading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
          )}
          {loading ? 'Opening Google…' : 'Continue with Google'}
        </button>

        <p className="mt-5 text-center text-[11px] text-gray-400 dark:text-gray-500 leading-relaxed">
          By continuing, you agree to our Terms and Privacy Policy. We only
          read your name, email, and profile picture from Google.
        </p>
      </div>
    </div>
  );
}
