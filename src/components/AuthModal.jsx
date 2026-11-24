import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { X, Mail, Lock, User, LogIn, Loader2, ArrowLeft } from 'lucide-react';
import useEscapeKey from '../hooks/useEscapeKey';

export default function AuthModal({ onClose, initialMode = 'login' }) {
  const { settings } = useSiteSettings();
  // Admin can flip email/password sign-in off in `Admin → Settings → Sign-in
  // methods`. When disabled the modal shows only the Google CTA — the form,
  // signup toggle and forgot-password link all disappear. Defaults to true
  // so older deployments that haven't saved the new setting keep working.
  const passwordEnabled = settings?.auth?.passwordEnabled !== false;
  const safeInitialMode = passwordEnabled ? initialMode : 'login';
  const [mode, setMode] = useState(safeInitialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, signup, loginWithGoogle, resetPassword } = useAuth();
  const toast = useToast();

  const effectiveMode = passwordEnabled ? mode : 'login';

  useEscapeKey(onClose);

  function mapAuthError(err) {
    const map = {
      'auth/invalid-credential': 'Invalid email or password.',
      'auth/wrong-password': 'Invalid email or password.',
      'auth/user-not-found': 'No account found with that email.',
      'auth/email-already-in-use': 'Email already in use. Try signing in.',
      'auth/weak-password': 'Password is too weak. Use at least 6 characters.',
      'auth/invalid-email': 'Please enter a valid email address.',
      'auth/too-many-requests': 'Too many attempts. Try again later.',
      'auth/network-request-failed': 'Network error. Check your connection.',
      'auth/unauthorized-domain':
        'This domain is not authorized. Add it in Firebase Console → Authentication → Settings → Authorized domains.',
      'auth/popup-blocked': 'Popup was blocked. Please allow popups or try again.',
      'auth/popup-closed-by-user': 'Sign in window was closed.',
    };
    return map[err?.code] || err?.message || 'Authentication failed. Please try again.';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        toast.success('Welcome back!');
      } else if (mode === 'signup') {
        if (password.length < 6) { setError('Password must be at least 6 characters'); setLoading(false); return; }
        await signup(email, password, name);
        toast.success('Account created. Welcome!');
      } else if (mode === 'forgot') {
        if (!email) { setError('Enter your email above first.'); setLoading(false); return; }
        await resetPassword(email);
        toast.success('Password reset email sent. Check your inbox.');
        setMode('login');
        setLoading(false);
        return;
      }
      onClose();
    } catch (err) {
      setError(mapAuthError(err));
    }
    setLoading(false);
  }

  async function handleGoogle() {
    setError('');
    setLoading(true);
    try {
      const res = await loginWithGoogle();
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

  const titleByMode = {
    login: 'Sign In',
    signup: 'Create Account',
    forgot: 'Reset Password',
  };
  const subtitleByMode = {
    login: 'Access your metadata workspace',
    signup: 'Get 50 free credits to start',
    forgot: 'Send a password reset link to your email',
  };

  const title = passwordEnabled ? titleByMode[effectiveMode] : 'Sign In';
  const subtitle = passwordEnabled
    ? subtitleByMode[effectiveMode]
    : 'Continue with your Google account';

  if (typeof document === 'undefined') return null;

  // F4: portal to document.body exactly like SuccessModal — the generator
  // renders inside a `.page-enter` ancestor whose final keyframe leaves a
  // transform on the parent, which would turn this `fixed` overlay into an
  // `absolute`-positioned one far below the viewport on tall pages.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center modal-overlay" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 dark:bg-black/60" />
      <div
        className="relative w-full max-w-md mx-4 rounded-2xl bg-white dark:bg-gray-900 shadow-2xl p-8 modal-content max-h-[calc(100vh-2rem)] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
          <X size={18} />
        </button>

        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{title}</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{subtitle}</p>
        </div>

        {error && (
          <div className="mb-4 px-3 py-2.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-xs">{error}</div>
        )}

        {effectiveMode !== 'forgot' && (
          <>
            <button
              onClick={handleGoogle}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-3 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-700 dark:text-gray-300 font-semibold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40 transition-all"
            >
              {loading ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
              )}
              Continue with Google
            </button>

            {passwordEnabled && (
              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200 dark:border-gray-700" /></div>
                <div className="relative flex justify-center"><span className="px-3 bg-white dark:bg-gray-900 text-gray-400 text-xs uppercase tracking-wider">or</span></div>
              </div>
            )}
          </>
        )}

        {passwordEnabled && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {effectiveMode === 'signup' && (
              <div>
                <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-1.5">Full Name</label>
                <div className="relative">
                  <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" required
                    className="w-full pl-9 pr-4 py-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-green-500 transition-all" />
                </div>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-1.5">Email Address</label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@email.com" required
                  className="w-full pl-9 pr-4 py-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-green-500 transition-all" />
              </div>
            </div>
            {effectiveMode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider">Password</label>
                  {effectiveMode === 'login' && (
                    <button type="button" onClick={() => { setMode('forgot'); setError(''); }} className="text-xs font-bold text-green-500 uppercase tracking-wider hover:text-green-600">Forgot?</button>
                  )}
                </div>
                <div className="relative">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required minLength={6}
                    className="w-full pl-9 pr-4 py-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-green-500 transition-all" />
                </div>
              </div>
            )}

            <button type="submit" disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl font-bold text-sm uppercase tracking-wider disabled:opacity-40 transition-all">
              {loading ? <Loader2 size={14} className="animate-spin" /> : <LogIn size={14} />}
              {effectiveMode === 'login' ? 'Sign In' : effectiveMode === 'signup' ? 'Create Account' : 'Send Reset Email'}
            </button>
          </form>
        )}

        {passwordEnabled ? (
          <p className="mt-5 text-center text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider font-semibold">
            {effectiveMode === 'login' && (
              <>New here? <button onClick={() => { setMode('signup'); setError(''); }} className="text-green-500 hover:text-green-600">Create Account</button></>
            )}
            {effectiveMode === 'signup' && (
              <>Have an account? <button onClick={() => { setMode('login'); setError(''); }} className="text-green-500 hover:text-green-600">Sign In</button></>
            )}
            {effectiveMode === 'forgot' && (
              <button onClick={() => { setMode('login'); setError(''); }} className="text-green-500 hover:text-green-600 inline-flex items-center gap-1"><ArrowLeft size={11} /> Back to sign in</button>
            )}
          </p>
        ) : (
          <p className="mt-5 text-center text-[11px] text-gray-400 dark:text-gray-500 leading-relaxed">
            By continuing, you agree to our Terms and Privacy Policy. We only
            read your name, email and profile picture from Google.
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}
