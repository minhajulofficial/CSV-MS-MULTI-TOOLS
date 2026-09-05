import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Zap, Layers, Wand2, Crown, Check, ArrowRight, Star } from 'lucide-react';

export default function Marketing() {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
        <Link to="/" className="flex items-center gap-2 font-bold text-green-600 dark:text-green-400">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center text-white"><Sparkles size={16} /></div>
          Stock Builder
        </Link>
        <div className="flex items-center gap-3">
          <Link to="/login" className="text-xs font-bold text-gray-600 dark:text-gray-300 hover:text-green-600">Sign In</Link>
          <Link to="/signup" className="px-4 py-2 rounded-full bg-green-600 hover:bg-green-700 text-white text-xs font-bold">Sign Up Free</Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 py-12 md:py-20 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-[10px] font-bold uppercase tracking-[0.3em] mb-4">
            <Zap size={10} /> Stock Image Builder
          </div>
          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight">
            Build stock images <span className="bg-gradient-to-r from-green-500 to-emerald-600 bg-clip-text text-transparent">faster</span>
          </h1>
          <p className="text-sm md:text-base text-gray-500 dark:text-gray-400 max-w-2xl mx-auto mt-4 leading-relaxed">
            Sixteen procedural generators — neon, posters, dark art, stickers, patterns — everything runs in your browser. Same account as CSV Tree, no extra signup.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-8">
            <Link to="/signup" className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-green-600 hover:bg-green-700 text-white text-sm font-bold shadow-lg">
              <Sparkles size={14} /> Start Free
            </Link>
            <Link to="/login" className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-gray-300 dark:border-gray-700 text-sm font-bold hover:border-green-500">
              Sign In <ArrowRight size={14} />
            </Link>
          </div>
          <p className="text-[11px] text-gray-400 mt-3">Free · No card required · Same CSV Tree account</p>
        </section>

        <section className="max-w-6xl mx-auto px-4 py-8 grid md:grid-cols-3 gap-4">
          {[
            { Icon: Layers, title: '16 Generators', desc: 'Neon, posters, dark art, stickers, patterns and more — one hub.' },
            { Icon: Wand2, title: 'Browser-only', desc: 'All canvas, no upload, no API keys. Your images never leave the device.' },
            { Icon: Crown, title: 'Same DB', desc: 'CSV Tree admin controls free/pro, same credits and plan.' },
          ].map(({ Icon, title, desc }) => (
            <div key={title} className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6">
              <div className="w-9 h-9 rounded-xl bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 flex items-center justify-center mb-3">
                <Icon size={16} />
              </div>
              <h3 className="text-sm font-bold">{title}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{desc}</p>
            </div>
          ))}
        </section>

        <section className="max-w-6xl mx-auto px-4 py-8">
          <div className="rounded-2xl bg-gradient-to-br from-green-600 to-emerald-700 text-white p-8 md:p-12 text-center">
            <h2 className="text-2xl md:text-3xl font-extrabold">Ready to build?</h2>
            <p className="text-green-100 mt-2">Sign in with your CSV Tree account and start creating.</p>
            <Link to="/signup" className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-green-700 text-sm font-bold">
              Create Free Account <ArrowRight size={14} />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-200 dark:border-gray-800 py-6 text-center text-xs text-gray-500">
        Stock Image Builder · Powered by <a href="https://csvtree.pro.bd" className="text-green-600 hover:underline">CSV Tree</a>
      </footer>
    </div>
  );
}
