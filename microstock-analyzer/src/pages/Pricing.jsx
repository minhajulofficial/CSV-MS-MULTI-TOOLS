import React from 'react';
import { Link } from 'react-router-dom';
import { Check, ArrowRight, BarChart3 } from 'lucide-react';

const PLANS = [
  { name: 'Free', price: '$0', period: 'forever', color: 'gray', features: ['2 searches/day', 'Basic features', 'Community support', 'Single device access'], cta: 'Start Free' },
  { name: 'Starter', price: '$3', period: '/month', color: 'blue', features: ['50 searches/day', 'Full analytics suite', 'Competitor tracking', 'Email support'], cta: 'Get Starter' },
  { name: 'Pro', price: '$8', period: '/month', color: 'brand', features: ['Unlimited searches', 'Advanced heatmaps', 'Reverse image search', 'Priority support', 'API access'], cta: 'Get Pro', popular: true },
  { name: 'Annual', price: '$67', period: '/year', color: 'purple', features: ['Everything in Pro', '30% savings ($5.58/mo)', 'Priority support', 'Early access features'], cta: 'Save 30%' },
];

export default function Pricing() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/80 backdrop-blur dark:border-gray-800 dark:bg-gray-950/80">
        <div className="max-w-7xl mx-auto flex items-center justify-between h-16 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg w-9 h-9 flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-lg hidden sm:block">TAS Tracker</span>
          </Link>
          <nav className="flex items-center gap-3">
            <Link to="/" className="text-sm text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white">Home</Link>
            <Link to="/login" className="px-4 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800">Log in</Link>
            <Link to="/signup" className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium">Sign up free</Link>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="text-center mb-12">
          <h1 className="text-4xl font-extrabold mb-4">Simple, Transparent Pricing</h1>
          <p className="text-lg text-gray-600 dark:text-gray-400 max-w-xl mx-auto">Choose the plan that fits your Adobe Stock analytics needs. Always know what you'll pay.</p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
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

        <div className="text-center">
          <p className="text-sm text-gray-500 mb-4">Pay with Bkash / Nagad available on all paid plans</p>
          <p className="text-xs text-gray-400">All plans include SSL encryption, 99.9% uptime, and instant activation.</p>
        </div>

        {/* FAQ */}
        <div className="max-w-3xl mx-auto mt-20">
          <h2 className="text-2xl font-bold text-center mb-8">Pricing FAQ</h2>
          <div className="space-y-4">
            {[
              { q: 'Can I upgrade or downgrade my plan?', a: 'Yes! Changes take effect immediately. We\'ll prorate your next billing cycle.' },
              { q: 'What payment methods do you accept?', a: 'We accept all major credit cards, Bkash, Nagad, and cryptocurrency.' },
              { q: 'What happens if I exceed my search limit?', a: 'You\'ll be prompted to upgrade. Your existing data and history are always preserved.' },
              { q: 'Is there a refund policy?', a: 'Yes — 7-day money-back guarantee on all paid plans. No questions asked.' },
            ].map((f) => (
              <details key={f.q} className="group p-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
                <summary className="font-bold cursor-pointer list-none flex items-center justify-between">
                  {f.q}
                  <ArrowRight className="w-4 h-4 text-gray-400 group-open:rotate-90 transition-transform" />
                </summary>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-3">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
