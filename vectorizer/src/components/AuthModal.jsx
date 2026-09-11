import React, { useState } from 'react';
import { X, Loader2, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function AuthModal({ open, onClose }) {
  const { login, signup, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (!open) return null;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      if (mode === 'login') await login(email.trim(), password);
      else await signup(email.trim(), password, name.trim());
      onClose();
    } catch (ex) {
      setErr(ex.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    setErr('');
    try {
      await loginWithGoogle();
      onClose();
    } catch (ex) {
      setErr(ex.message || 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl p-6">
        <button type="button" onClick={onClose} className="absolute top-3 right-3 p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800" aria-label="Close">
          <X size={16} />
        </button>
        <div className="flex items-center gap-2 mb-1">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-green-400 to-emerald-600 text-white flex items-center justify-center">
            <Sparkles size={16} />
          </span>
          <h2 className="text-lg font-extrabold">{mode === 'login' ? 'Welcome back' : 'Create account'}</h2>
        </div>
        <p className="text-xs text-gray-500 mb-4">Same account works on the main site — credits stay in sync.</p>
        <form onSubmit={submit} className="space-y-2.5">
          {mode === 'signup' && (
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Display name" className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm outline-none focus:border-green-500" />
          )}
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm outline-none focus:border-green-500" />
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm outline-none focus:border-green-500" />
          {err && <p className="text-xs text-red-500 font-semibold">{err}</p>}
          <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white text-sm font-bold transition-colors flex items-center justify-center gap-1.5">
            {busy && <Loader2 size={14} className="animate-spin" />} {mode === 'login' ? 'Sign In' : 'Sign Up'}
          </button>
        </form>
        <button type="button" onClick={google} disabled={busy} className="mt-2.5 w-full py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-sm font-bold hover:border-green-500 transition-colors disabled:opacity-50">
          Continue with Google
        </button>
        <p className="mt-3 text-center text-xs text-gray-500">
          {mode === 'login' ? "No account? " : 'Have an account? '}
          <button type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setErr(''); }} className="font-bold text-green-600 hover:underline">
            {mode === 'login' ? 'Sign up' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}
