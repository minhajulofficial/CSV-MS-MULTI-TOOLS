import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { LogIn, Mail, Lock, Eye, EyeOff, Loader2 } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(
        err.code === 'auth/invalid-credential'
          ? 'Invalid email or password'
          : err.code === 'auth/too-many-requests'
          ? 'Too many attempts. Please try again later.'
          : 'Failed to sign in. Please try again.'
      );
    }
    setLoading(false);
  }

  async function handleGoogle() {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle();
      navigate('/');
    } catch (err) {
      if (err.code !== 'auth/popup-closed-by-user') {
        setError('Failed to sign in with Google.');
      }
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-dark-900 flex">
      {/* Left: Visual */}
      <div className="hidden lg:flex flex-1 bg-gradient-to-br from-dark-800 via-blue-950/30 to-dark-900 items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 w-32 h-32 border border-cyan-500/30 rounded-full" />
          <div className="absolute bottom-32 right-16 w-24 h-24 border border-blue-500/20 rounded-full" />
          <div className="absolute top-40 right-32 w-16 h-16 border border-purple-500/20 rounded-full" />
        </div>

        <div className="relative text-center px-12">
          <h2 className="text-4xl font-bold text-blue-300 tracking-wider mb-12">METADATA</h2>

          <div className="relative w-64 h-64 mx-auto">
            {/* Center circle */}
            <div className="absolute inset-[30%] border-2 border-white/30 rounded-full flex items-center justify-center">
              <span className="text-xl font-bold text-white tracking-wider">FILES</span>
            </div>
            {/* Surrounding labels */}
            {[
              { text: 'Keywords', x: -60, y: -50 },
              { text: 'Title', x: 180, y: -50 },
              { text: 'Tag', x: 200, y: 60 },
              { text: 'CSV', x: -70, y: 90 },
              { text: 'Description', x: 160, y: 130 },
              { text: 'Category', x: 20, y: 180 },
              { text: 'Prompt', x: -80, y: 160 },
              { text: 'Data', x: 130, y: 200 },
              { text: 'Research', x: -50, y: 220 },
              { text: 'Microstock', x: 40, y: 260 },
            ].map((item, i) => (
              <span
                key={i}
                className="absolute text-xs text-cyan-400/70 border border-cyan-500/20 rounded-full px-3 py-1 bg-dark-800/50"
                style={{ left: `calc(50% + ${item.x}px)`, top: `calc(30% + ${item.y}px)` }}
              >
                {item.text}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Login Form */}
      <div className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-sm">
          {/* Logo */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold mb-1">
              <span className="text-cyan-400">CSV</span>
              <span className="text-white"> Tree</span>
            </h1>
          </div>

          {/* Card */}
          <div className="rounded-2xl bg-dark-800/80 border border-dark-600/30 p-6">
            <h2 className="text-lg font-bold text-white mb-0.5">Log in</h2>
            <p className="text-slate-500 text-sm mb-5">Welcome back!</p>

            {error && (
              <div className="mb-4 px-3 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
                {error}
              </div>
            )}

            {/* Google Sign In */}
            <button
              onClick={handleGoogle}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-2.5 bg-white rounded-lg text-sm text-gray-700 font-medium hover:bg-gray-100 disabled:opacity-40 transition-all mb-5"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
              Continue with Google
            </button>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-dark-600/30" />
              </div>
              <div className="relative flex justify-center">
                <span className="px-3 bg-dark-800 text-slate-600 text-xs">or sign in with email</span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <div className="relative">
                  <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    required
                    className="w-full pl-9 pr-4 py-2.5 bg-dark-700/50 border border-dark-600/30 rounded-lg text-sm text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/40 transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="relative">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    required
                    className="w-full pl-9 pr-9 py-2.5 bg-dark-700/50 border border-dark-600/30 rounded-lg text-sm text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/40 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-400 transition-colors"
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-lg font-medium text-sm hover:opacity-90 disabled:opacity-40 transition-all"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <LogIn size={14} />}
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            {/* Contact Us */}
            <div className="mt-5 text-center">
              <p className="text-xs text-cyan-400 uppercase tracking-wider font-semibold mb-3">Contact Us</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 transition-all text-center">Facebook</button>
                <button type="button" className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 transition-all text-center">Page</button>
                <button type="button" className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 transition-all text-center">WhatsApp</button>
                <button type="button" className="px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/25 transition-all text-center">YouTube</button>
              </div>
            </div>

            <p className="mt-5 text-center text-xs text-slate-500">
              Don't have an account?{' '}
              <Link to="/signup" className="text-cyan-400 hover:text-cyan-300 font-medium transition-colors">Sign up</Link>
            </p>

            <p className="mt-3 text-center text-[10px] text-slate-600">
              By signing in, you agree to our{' '}
              <span className="text-cyan-400/70">Terms of Service</span> and{' '}
              <span className="text-cyan-400/70">Privacy Policy</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
