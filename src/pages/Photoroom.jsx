// Public marketing page for the "CSV Tree - Photoroom" browser extension.
//
// Shows what the extension does, how to install it, and a live credit
// pricing / top-up section driven by `photoroom_products` (admin-managed).
// Buying submits a bKash / Nagad payment request tagged `pr-<id>` that the
// admin approves from the Admin panel → Payments → then issues / tops up a
// Photoroom license key.

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  Check,
  Puzzle,
  Download,
  Loader2,
  Globe,
  Shield,
  Coins,
  Crown,
  CreditCard,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import AuthModal from '../components/AuthModal';
import PhotoroomPurchaseModal from '../components/PhotoroomPurchaseModal';
import { useAuth } from '../contexts/AuthContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { listPhotoroomProducts, getPhotoroomConfig } from '../services/photoroomAdminService';
import { SEED_EXTENSIONS, formatExtSize } from '../services/extensionsService';

const SEED = SEED_EXTENSIONS.find((e) => e.id === 'photoroom');

export default function Photoroom() {
  const { currentUser } = useAuth();
  const { settings } = useSiteSettings();
  const brand = settings?.brand || {};

  const [products, setProducts] = useState(null);
  const [config, setConfig] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('signup');
  const [buying, setBuying] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [p, c] = await Promise.all([
        listPhotoroomProducts().catch(() => []),
        getPhotoroomConfig().catch(() => null),
      ]);
      if (!alive) return;
      setProducts(p.filter((x) => x.active));
      setConfig(c);
    })();
    return () => {
      alive = false;
    };
  }, []);

  function handleBuy(product) {
    if (!currentUser) {
      setAuthMode('login');
      setShowAuth(true);
      return;
    }
    setBuying(product);
  }

  const extVersion = config?.update?.version || SEED?.version || '1.0.6';
  const packs = products || [];

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta
        title="CSV Tree - Photoroom | Photoroom editing in your browser"
        description="Photoroom-style background removal and product photo editing inside your browser — powered by a CSV Tree Photoroom license and credit system. Buy credits and install the extension."
      />
      <Topbar sidebarCollapsed onToggleSidebar={() => {}} hideSidebarToggle />

      <main className="flex-1 pt-[56px]">
        <div className="max-w-5xl mx-auto px-4 py-10 w-full">
          {/* Hero */}
          <section className="text-center pb-10 animate-fade-in">
            <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-4 px-3 py-1 rounded-full bg-green-50 dark:bg-green-900/20">
              <Puzzle size={12} /> {brand.tagline || 'Browser extension'}
            </div>
            <div className="mx-auto w-20 h-20 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden flex items-center justify-center mb-5 shadow-lg">
              {SEED?.iconUrl ? (
                <img src={SEED.iconUrl} alt="CSV Tree Photoroom icon" className="w-full h-full object-contain" />
              ) : (
                <Sparkles size={32} className="text-green-500" />
              )}
            </div>
            <h1 className="text-3xl md:text-5xl font-extrabold leading-[1.1] tracking-tight max-w-3xl mx-auto">
              Photoroom editing, <span className="shimmer-text">right in your browser</span>.
            </h1>
            <p className="text-sm md:text-base text-gray-500 dark:text-gray-400 max-w-2xl mx-auto leading-relaxed mt-5">
              Remove backgrounds, clean up product photos and apply AI touches without bouncing between tabs.
              Powered by the CSV Tree Photoroom license and credit system — synced to your account automatically.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
              {SEED?.downloadUrl && (
                <a
                  href={SEED.downloadUrl}
                  download={SEED.fileName}
                  className="px-5 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-green-500/20 inline-flex items-center gap-1.5"
                >
                  <Download size={12} /> Download extension · v{extVersion}
                  {SEED.fileSize ? <span className="opacity-75 font-normal">({formatExtSize(SEED.fileSize)})</span> : null}
                </a>
              )}
              <a
                href="#credits"
                className="px-5 py-3 rounded-full border border-gray-200 dark:border-gray-700 hover:border-green-400 text-gray-700 dark:text-gray-200 text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5"
              >
                <Coins size={12} /> Buy credits
              </a>
            </div>
          </section>

          {/* Feature grid */}
          <section className="grid md:grid-cols-3 gap-4 my-12 stagger-children">
            {[
              { icon: Sparkles, title: 'AI editing tools', body: 'Background removal, cleanup and AI touches on app.photoroom.com — without leaving the tab.' },
              { icon: Shield, title: 'License-gated access', body: 'Every install validates against CSV Tree\u2019s license server. Your key syncs your plan, credits and access.' },
              { icon: Coins, title: 'Simple credit pricing', body: 'Each edit draws from your Photoroom credit balance. Top up below or in the extension panel.' },
            ].map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-5 hover-lift transition-all">
                <div className="w-9 h-9 rounded-lg bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 flex items-center justify-center mb-3">
                  <Icon size={16} />
                </div>
                <p className="text-sm font-extrabold tracking-tight">{title}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-1">{body}</p>
              </div>
            ))}
          </section>

          {/* How it works */}
          <section className="my-12">
            <div className="text-center mb-8">
              <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
                <Globe size={12} /> Get started
              </div>
              <h2 className="text-2xl md:text-3xl font-extrabold">Install, sign in, and edit.</h2>
            </div>
            <div className="grid md:grid-cols-3 gap-4 stagger-children">
              {[
                { title: 'Install the extension', body: 'Download the .zip, side-load it into Chrome (Developer mode). ~30 seconds, no store approval needed.' },
                { title: 'Get a license', body: 'Sign in on csvtree.pro.bd, buy credits below or contact us — the admin issues your license key and it syncs to the extension.' },
                { title: 'Edit & download', body: 'Open app.photoroom.com, click the CSV Tree toolbar icon, load an image and pick a tool. Download the result when done.' },
              ].map((s, i) => (
                <div key={s.title} className="relative rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-6 hover-lift">
                  <span className="absolute -top-3 left-6 px-2.5 py-0.5 rounded-full bg-green-500 text-white text-[10px] font-bold uppercase tracking-wider">
                    Step {i + 1}
                  </span>
                  <p className="text-base font-extrabold mt-2">{s.title}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mt-1">{s.body}</p>
                </div>
              ))}
            </div>
            <div className="text-center mt-6">
              <Link to="/extensions/photoroom" className="text-xs font-bold uppercase tracking-wider text-green-500 hover:text-green-600 inline-flex items-center gap-1">
                Full install guide <ArrowRight size={11} />
              </Link>
            </div>
          </section>

          {/* Credits / pricing */}
          <section id="credits" className="my-12">
            <div className="text-center mb-8">
              <div className="inline-flex items-center gap-1.5 text-green-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-2">
                <CreditCard size={12} /> Photoroom credits
              </div>
              <h2 className="text-2xl md:text-3xl font-extrabold">Pick a pack, top up instantly.</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 max-w-xl mx-auto mt-3 leading-relaxed">
                Credits are tied to your license key and used per edit inside the extension. Pay with bKash or Nagad
                from Bangladesh — the admin verifies and tops up your key.
              </p>
            </div>

            {packs.length === 0 && !products && (
              <div className="py-12 flex items-center justify-center text-gray-400 dark:text-gray-500 text-sm">
                <Loader2 size={18} className="animate-spin mr-2" /> Loading credit packs…
              </div>
            )}

            {packs.length === 0 && products && (
              <div className="text-center py-10">
                <Coins size={32} className="mx-auto mb-3 opacity-50 text-gray-400" />
                <p className="text-sm text-gray-500 dark:text-gray-400">No credit packs right now — check back soon.</p>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                  Or{' '}
                  <Link to="/contact" className="text-green-500 hover:text-green-600 font-semibold">
                    contact us
                  </Link>{' '}
                  for a custom license / top-up.
                </p>
              </div>
            )}

            {packs.length > 0 && (
              <div className="flex flex-wrap justify-center gap-4">
                {packs.map((p) => {
                  const isLicense = /licen|plan|pro\b/i.test(p.id + ' ' + (p.name || ''));
                  return (
                    <div
                      key={p.id}
                      className="relative rounded-2xl p-6 border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 flex flex-col w-full sm:w-64 lg:flex-1 lg:max-w-xs hover:border-green-400 hover-lift transition-all"
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <Crown size={14} className="text-green-500" />
                        <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{p.name || p.id}</span>
                      </div>
                      <div className="mb-1">
                        <span className="text-3xl font-extrabold">${Number(p.price || 0).toLocaleString()}</span>
                        <span className="text-xs text-gray-400"> {p.currency || 'USD'}</span>
                      </div>
                      <p className="text-[11px] font-semibold text-green-500 mb-3">
                        {p.credits ? `${Number(p.credits).toLocaleString()} credits` : (isLicense ? 'License' : 'One-time')}
                      </p>
                      {p.description && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mb-4 flex-1">{p.description}</p>
                      )}
                      <button
                        onClick={() => handleBuy(p)}
                        className="w-full py-2.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5"
                      >
                        Buy now <ArrowRight size={11} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-6 text-center text-[11px] text-gray-400 dark:text-gray-500">
              Need a custom amount or a reseller license?{' '}
              <Link to="/contact" className="text-green-500 hover:text-green-600 font-semibold">Talk to us</Link>
            </div>
          </section>

          {/* FAQ */}
          <section className="my-12 max-w-3xl mx-auto">
            <div className="text-center mb-6">
              <h2 className="text-2xl md:text-3xl font-extrabold">Frequently asked</h2>
            </div>
            <div className="grid md:grid-cols-2 gap-5">
              {[
                { q: 'How do Photoroom credits work?', a: 'Each edit in the extension draws from your license key\u2019s credit balance. The balance is displayed in the side panel and topped up after admin verification of your payment.' },
                { q: 'Where does the extension run?', a: 'Inside Chrome on app.photoroom.com and www.photoroom.com. It uses the official Photoroom API to process images.' },
                { q: 'How do I pay?', a: 'bKash or Nagad \u201CSend Money\u201D to the number shown at checkout, then submit your TRX ID. The admin approves and credits your key within a few hours.' },
                { q: 'Is there a free trial?', a: 'Trials depend on the admin\u2019s promo settings. Check the extension panel or contact us.' },
              ].map((f) => (
                <div key={f.q}>
                  <p className="text-sm font-bold mb-1">{f.q}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{f.a}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Final CTA */}
          <section className="my-12">
            <div className="rounded-3xl border border-green-200 dark:border-green-900 bg-gradient-to-br from-green-50 to-white dark:from-green-900/20 dark:to-gray-900/30 p-8 md:p-12 text-center animate-scale-in">
              <Check size={28} className="mx-auto text-green-500 mb-3" />
              <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Cleaner product photos, one tab away.</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 max-w-xl mx-auto">
                {currentUser
                  ? 'You\u2019re signed in — grab a credit pack above or open the extension.'
                  : 'Create an account, buy a credit pack, and we\u2019ll issue your Photoroom license key.'}
              </p>
              <button
                onClick={() => { setAuthMode('signup'); setShowAuth(true); }}
                className="mt-5 inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white text-xs font-bold uppercase tracking-wider transition-all"
              >
                {currentUser ? 'Top up credits' : 'Create your account'} <ArrowRight size={12} />
              </button>
            </div>
          </section>
        </div>
        <Footer />
      </main>

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} initialMode={authMode} />}
      {buying && <PhotoroomPurchaseModal product={buying} onClose={() => setBuying(null)} />}
    </div>
  );
}
