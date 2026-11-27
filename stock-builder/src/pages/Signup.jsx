import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Zap, Shield, Check, Mail, Lock, User, Eye, EyeOff } from 'lucide-react';
import { createUserWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, updateProfile } from 'firebase/auth';
import { auth, db } from '../firebase/config';
import { doc, getDoc } from 'firebase/firestore';

export default function Signup() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [passwordEnabled, setPasswordEnabled] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    getDoc(doc(db, 'settings', 'app')).then((snap) => {
      if (snap.exists() && snap.data().auth && typeof snap.data().auth.passwordEnabled === 'boolean') {
        setPasswordEnabled(snap.data().auth.passwordEnabled);
      }
    }).catch(() => {});
  }, []);

  const handleGoogle = async () => {
    setLoading(true);
    setError('');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Google sign-in failed');
    }
    setLoading(false);
  };

  const handleEmail = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name.trim() && cred.user) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
      navigate('/');
    } catch (err) {
      setError(err.message || 'Sign up failed');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex bg-gray-50 dark:bg-[#0a1a0f]">
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-green-600 via-emerald-600 to-teal-600 p-12 flex-col justify-between text-white">
        <div>
          <Link to="/" className="flex items-center gap-2 text-white/90 hover:text-white">
            <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center"><Sparkles size={16} /></div>
            <span className="font-bold">Stock Builder</span>
          </Link>
        </div>
        <div className="max-w-md">
          <h1 className="text-4xl font-extrabold leading-tight">Create your account</h1>
          <p className="text-green-100 mt-3">Join and start building stock images — same account as CSV Tree.</p>
          <div className="mt-8 space-y-3">
            <div className="flex items-center gap-3 text-green-50"><div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center"><Zap size={14} /></div><span className="text-sm">15 generators, browser-only</span></div>
            <div className="flex items-center gap-3 text-green-50"><div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center"><Shield size={14} /></div><span className="text-sm">Same database & auth as CSV Tree</span></div>
            <div className="flex items-center gap-3 text-green-50"><div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center"><Check size={14} /></div><span className="text-sm">No card required</span></div>
          </div>
        </div>
        <div className="text-xs text-green-200">© {new Date().getFullYear()} Stock Builder — powered by CSV Tree</div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2 mb-6">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center text-white"><Sparkles size={16} /></div>
            <span className="font-bold">Stock Builder</span>
          </div>
          <h2 className="text-2xl font-extrabold">Create account</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Start free — no credit card needed</p>

          <button onClick={handleGoogle} disabled={loading} className="mt-6 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-bold disabled:opacity-50">
            <svg width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
            Continue with Google
          </button>

          {passwordEnabled ? (
            <>
              <div className="flex items-center gap-3 my-6">
                <div className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
                <span className="text-xs text-gray-400">or</span>
                <div className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
              </div>

              <form onSubmit={handleEmail} className="space-y-3">
                <div className="relative">
                  <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name (optional)" className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-green-500" />
                </div>
                <div className="relative">
                  <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" required className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-green-500" />
                </div>
                <div className="relative">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input type={showPass ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 chars)" required className="w-full pl-9 pr-9 py-2.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-green-500" />
                  <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                    {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {error && <p className="text-xs text-red-500 bg-red-50 dark:bg-red-900/20 p-2 rounded-lg">{error}</p>}
                <button type="submit" disabled={loading} className="w-full py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold disabled:opacity-50">
                  {loading ? 'Creating...' : 'Create Account'}
                </button>
              </form>
            </>
          ) : (
            error && <p className="mt-6 text-xs text-red-500 bg-red-50 dark:bg-red-900/20 p-2 rounded-lg">{error}</p>
          )}
          {!passwordEnabled && !error && <p className="mt-6 text-center text-xs text-gray-500 dark:text-gray-400">Email sign-up is disabled — please use Google.</p>}

          <p className="text-xs text-center text-gray-500 mt-4">
            Already have an account? <Link to="/login" className="text-green-600 dark:text-green-400 font-bold hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
