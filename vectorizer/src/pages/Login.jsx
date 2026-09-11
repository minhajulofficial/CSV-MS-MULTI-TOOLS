import React, { useState } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { Sparkles, Zap, Shield, Check, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
  );
}

export default function Login() {
  const { currentUser, loading, loginWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const navigate = useNavigate();

  if (!loading && currentUser) return <Navigate to="/" replace />;

  async function google() {
    setBusy(true);
    setErr('');
    try {
      await loginWithGoogle();
      navigate('/', { replace: true });
    } catch (ex) {
      setErr(ex.message || 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-gray-50 dark:bg-[#0a1a0f] overflow-hidden">
      <div className="hidden lg:flex lg:w-[45%] xl:w-1/2 bg-gradient-to-br from-green-600 via-emerald-600 to-teal-700 p-10 xl:p-12 flex-col justify-between text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 -left-20 w-64 h-64 rounded-full bg-white/20 blur-3xl" />
          <div className="absolute bottom-20 right-10 w-48 h-48 rounded-full bg-emerald-300/20 blur-3xl" />
        </div>
        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-2 text-white/80 hover:text-white transition-colors">
            <div className="w-8 h-8 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center"><Sparkles size={16} /></div>
            <span className="font-bold text-sm tracking-wide">Vectorizer</span>
          </Link>
        </div>
        <div className="relative z-10 max-w-md">
          <h1 className="text-3xl xl:text-4xl font-extrabold leading-tight tracking-tight">Welcome back</h1>
          <p className="text-green-100/80 mt-3 text-sm xl:text-base leading-relaxed">Sign in to vectorize PNG, JPG, GIF and WebP into clean SVG vectors.</p>
          <div className="mt-8 space-y-3">
            <div className="flex items-center gap-3 text-green-50/90">
              <div className="w-8 h-8 rounded-lg bg-white/15 backdrop-blur flex items-center justify-center shrink-0"><Zap size={14} /></div>
              <span className="text-sm">Fast AI tracing, zero setup</span>
            </div>
            <div className="flex items-center gap-3 text-green-50/90">
              <div className="w-8 h-8 rounded-lg bg-white/15 backdrop-blur flex items-center justify-center shrink-0"><Shield size={14} /></div>
              <span className="text-sm">Secure & private — your files stay yours</span>
            </div>
            <div className="flex items-center gap-3 text-green-50/90">
              <div className="w-8 h-8 rounded-lg bg-white/15 backdrop-blur flex items-center justify-center shrink-0"><Check size={14} /></div>
              <span className="text-sm">Credits synced with main site</span>
            </div>
          </div>
        </div>
        <div className="relative z-10 text-xs text-green-200/60">© {new Date().getFullYear()} CSV Tree Vectorizer</div>
      </div>

      <div className="flex-1 flex items-center justify-center p-5 sm:p-6 lg:p-10">
        <div className="w-full max-w-[420px]">
          <div className="lg:hidden flex items-center gap-2.5 mb-6">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center text-white shadow-lg shadow-green-500/25">
              <Sparkles size={16} />
            </div>
            <span className="font-extrabold text-base tracking-tight">Vectorizer</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white">Sign in</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">One-click Google sign in to continue</p>

          <button
            onClick={google}
            disabled={busy}
            className="mt-5 w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-bold text-gray-700 dark:text-gray-200 disabled:opacity-50 transition-all hover:shadow-md active:scale-[0.99]"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <GoogleIcon />}
            {busy ? 'Signing in...' : 'Continue with Google'}
          </button>

          {err && <p className="mt-3 text-xs text-red-500 font-semibold text-center">{err}</p>}

          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-5">
            <Link to="/" className="text-green-600 dark:text-green-400 font-bold hover:underline">← Back to home</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
