import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, TrendingUp, Search, Eye, Zap, Shield, ArrowRight, Star, Check } from 'lucide-react';

const FEATURES = [
  { icon: Search, title: 'Real Download Counts', desc: 'See actual download numbers for any Adobe Stock image. No guessing — know what sells before you create.' },
  { icon: Eye, title: 'Competitor Portfolios', desc: 'Spy on top contributors. See their best-performing assets, keywords, and strategies.' },
  { icon: TrendingUp, title: 'Trending Niches', desc: 'Discover hot categories and oversaturated markets. Category heatmaps show where to focus.' },
  { icon: BarChart3, title: 'Performance Tracking', desc: 'Monitor how keyword and title changes affect your sales over time.' },
  { icon: Zap, title: 'Reverse Image Search', desc: 'Upload any image to find similar best-sellers and their download numbers.' },
  { icon: Shield, title: 'Data-Driven Ideas', desc: 'Stop guessing. Let real market data guide every upload decision you make.' },
];

const PLANS = [
  { name: 'Free', price: '$0', period: 'forever', features: ['2 searches/day', 'Basic features', 'Community support', 'Single device access'], cta: 'Start Free', popular: false },
  { name: 'Starter', price: '$3', period: '/month', features: ['50 searches/day', 'Full analytics suite', 'Competitor tracking', 'Email support'], cta: 'Get Starter', popular: false },
  { name: 'Pro', price: '$8', period: '/month', features: ['Unlimited searches', 'Advanced heatmaps', 'Reverse image search', 'Priority support', 'API access'], cta: 'Get Pro', popular: true },
  { name: 'Annual', price: '$67', period: '/year', features: ['Everything in Pro', '30% savings ($5.58/mo)', 'Priority support', 'Early access features'], cta: 'Save 30%', popular: false },
];

const FAQ = [
  { q: 'What is TAS Tracker?', a: 'TAS Tracker is the #1 third-party analytics tool for Adobe Stock contributors. See real download counts, analyze competitor portfolios, and discover best-selling niches.' },
  { q: 'How does the free plan work?', a: 'You get 2 searches per day with basic features. No credit card required. Upgrade anytime for more searches and advanced features.' },
  { q: 'Can I upgrade or downgrade?', a: 'Yes! Changes take effect immediately. We\'ll prorate your next billing cycle.' },
  { q: 'What payment methods do you accept?', a: 'We accept all major credit cards, Bkash, Nagad, and cryptocurrency.' },
  { q: 'Is my data safe?', a: 'We never store your Adobe Stock credentials. All analytics are based on publicly available data.' },
];

export default function Landing({ user }) {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/80 backdrop-blur dark:border-gray-800 dark:bg-gray-950/80">
        <div className="max-w-7xl mx-auto flex items-center justify-between h-16 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg w-9 h-9 flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-lg hidden sm:block">TAS Tracker</span>
          </Link>
          <nav className="flex items-center gap-3">
            <Link to="/pricing" className="text-sm text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hidden sm:block">Pricing</Link>
            {user ? (
              <Link to="/" className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium">Dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="px-4 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800">Log in</Link>
                <Link to="/signup" className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium">Sign up free</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-50 to-purple-50 dark:from-brand-950/20 dark:to-purple-950/20" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-20 pb-24 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 text-xs font-medium mb-6">
            <Star className="w-3 h-3" /> #1 Adobe Stock Analytics Tool
          </div>
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight mb-6">
            See What <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">Actually Sells</span> on Adobe Stock
          </h1>
          <p className="text-lg sm:text-xl text-gray-600 dark:text-gray-400 max-w-2xl mx-auto mb-8">
            Real download counts. Competitor insights. Trending niches. Stop guessing — let data guide your creative decisions.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link to="/signup" className="px-8 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-base transition-colors">
              Start Free →
            </Link>
            <a href="#features" className="px-8 py-3 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 font-medium text-base transition-colors">
              Learn More
            </a>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-500 mt-4">No credit card required · 2 free searches/day</p>
        </div>
      </section>

      {/* Social proof */}
      <section className="border-y border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-center gap-8 text-sm text-gray-500 dark:text-gray-400">
          <div className="flex items-center gap-2"><span className="font-bold text-gray-900 dark:text-white">150+</span> Contributors</div>
          <div className="flex items-center gap-2"><span className="font-bold text-gray-900 dark:text-white">4.8</span> <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" /> Rating</div>
          <div className="flex items-center gap-2"><span className="font-bold text-gray-900 dark:text-white">50K+</span> Searches</div>
          <div className="flex items-center gap-2"><span className="font-bold text-gray-900 dark:text-white">12</span> Platforms Tracked</div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold mb-4">Everything You Need to Sell Smarter</h2>
          <p className="text-gray-600 dark:text-gray-400 max-w-xl mx-auto">Powerful analytics tools built specifically for Adobe Stock contributors.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map((f) => (
            <div key={f.title} className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:shadow-lg transition-shadow">
              <div className="w-10 h-10 rounded-xl bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center mb-4">
                <f.icon className="w-5 h-5 text-brand-600 dark:text-brand-400" />
              </div>
              <h3 className="font-bold mb-2">{f.title}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="bg-white dark:bg-gray-900 border-y border-gray-200 dark:border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Simple, Transparent Pricing</h2>
            <p className="text-gray-600 dark:text-gray-400">Choose the plan that fits your analytics needs. Always know what you'll pay.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {PLANS.map((p) => (
              <div key={p.name} className={`relative p-6 rounded-2xl border-2 transition-all ${p.popular ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/20 shadow-lg scale-105' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900'}`}>
                {p.popular && <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-brand-600 text-white text-xs font-bold">Most Popular</div>}
                <h3 className="font-bold text-lg mb-1">{p.name}</h3>
                <div className="flex items-baseline gap-1 mb-4">
                  <span className="text-3xl font-extrabold">{p.price}</span>
                  <span className="text-sm text-gray-500">{p.period}</span>
                </div>
                <ul className="space-y-2 mb-6">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Link to="/signup" className={`block w-full py-2.5 rounded-xl text-center text-sm font-bold transition-colors ${p.popular ? 'bg-brand-600 hover:bg-brand-700 text-white' : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700'}`}>
                  {p.cta}
                </Link>
              </div>
            ))}
          </div>
          <p className="text-center text-sm text-gray-500 mt-6">Pay with Bkash / Nagad available on all paid plans</p>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-20">
        <h2 className="text-3xl font-bold text-center mb-12">Frequently Asked Questions</h2>
        <div className="space-y-4">
          {FAQ.map((f) => (
            <details key={f.q} className="group p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
              <summary className="font-bold cursor-pointer list-none flex items-center justify-between">
                {f.q}
                <ArrowRight className="w-4 h-4 text-gray-400 group-open:rotate-90 transition-transform" />
              </summary>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-3">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-gradient-to-r from-brand-600 to-purple-600 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 text-center">
          <h2 className="text-3xl font-bold mb-4">Ready to Sell Smarter?</h2>
          <p className="text-lg text-white/80 mb-8 max-w-xl mx-auto">Join thousands of contributors using data-driven insights to grow their Adobe Stock income.</p>
          <Link to="/signup" className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-white text-brand-700 font-bold hover:bg-gray-100 transition-colors">
            Start Free <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-sm text-gray-500 dark:text-gray-400">
          <div className="flex items-center gap-2">
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg w-7 h-7 flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-gray-900 dark:text-white">TAS Tracker</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/pricing" className="hover:text-gray-900 dark:hover:text-white">Pricing</Link>
            <a href="https://csvtree.pro.bd" className="hover:text-gray-900 dark:hover:text-white">CSV Tree</a>
          </div>
          <p>© {new Date().getFullYear()} TAS Tracker. Built for contributors.</p>
        </div>
      </footer>
    </div>
  );
}
