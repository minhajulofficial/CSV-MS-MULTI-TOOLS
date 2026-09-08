import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Search, BarChart3, TrendingUp, Download, Eye, Target, Layers,
  Sparkles, ChevronDown, ChevronRight, Star, Zap, Shield, Globe,
  ArrowRight, Check, Menu, X, Sun, Moon, Image, LineChart, Map,
  PieChart, Activity, Crown, Users, Clock, Award,
} from 'lucide-react';

const FEATURES = [
  {
    icon: Eye, color: 'from-blue-500 to-blue-600', bg: 'bg-blue-500/10',
    title: 'Spy on Adobe Stock Sales',
    desc: 'See 100% accurate download data for any Adobe Stock image. Search by keyword or image ID.',
    items: ['100% Accurate Download Data', 'Search by Keyword or Image ID', 'Sort by "Real" Popularity'],
  },
  {
    icon: Target, color: 'from-purple-500 to-purple-600', bg: 'bg-purple-500/10',
    title: 'Find Untapped Niches',
    desc: 'Compare downloads across niches, spot low-competition keywords, get data-driven content ideas.',
    items: ['Compare Downloads Across Niches', 'Spot Low-Competition Keywords', 'Data-Driven Content Ideas'],
  },
  {
    icon: LineChart, color: 'from-pink-500 to-pink-600', bg: 'bg-pink-500/10',
    title: 'Track Performance',
    desc: 'Historical data tracking, performance graphs, export data to CSV for deep analysis.',
    items: ['Historical Data Tracking', 'Performance Graphs', 'Export Data to CSV'],
  },
  {
    icon: Map, color: 'from-indigo-500 to-indigo-600', bg: 'bg-indigo-500/10',
    title: 'Market Heatmaps',
    desc: 'Visual saturation map, demand vs supply charts, seasonal trend alerts.',
    items: ['Visual Saturation Map', 'Demand vs. Supply Charts', 'Seasonal Trend Alerts'],
  },
  {
    icon: PieChart, color: 'from-orange-500 to-orange-600', bg: 'bg-orange-500/10',
    title: 'Analyze Top Portfolios',
    desc: 'Portfolio success metrics, top selling assets analysis, keyword extraction.',
    items: ['Portfolio Success Metrics', 'Top Selling Assets Analysis', 'Keyword Extraction'],
  },
  {
    icon: Sparkles, color: 'from-emerald-500 to-emerald-600', bg: 'bg-emerald-500/10',
    title: 'Reverse Image Intelligence',
    desc: 'Visual similarity search, analyze visual trends, find look-alike best sellers.',
    items: ['Visual Similarity Search', 'Analyze Visual Trends', 'Find "Look-alike" Best Sellers'],
  },
];

const TESTIMONIALS = [
  { name: 'Sarah M.', role: 'Stock Contributor', text: 'TAS Tracker completely changed my Adobe Stock strategy. I went from guessing to knowing exactly what sells. My downloads increased 340% in just 2 months!', rating: 5 },
  { name: 'Michael K.', role: 'Professional Photographer', text: 'The portfolio analysis is incredible. I can see exactly what my competitors are selling and how many downloads they get. Worth every penny.', rating: 5 },
  { name: 'Lisa C.', role: 'Digital Artist', text: 'The niche finder helped me discover untapped markets I never would have found on my own. Best investment for my stock photography business.', rating: 5 },
];

const FAQS = [
  { q: 'Can I see download data for any Adobe Stock image?', a: 'Yes! Simply search by keyword or paste an Adobe Stock image ID to see accurate download counts, upload dates, and performance metrics for any public asset on the platform.' },
  { q: 'How does the Contributor Portfolio Tracker work?', a: 'Enter any Adobe Stock contributor ID or name to analyze their entire portfolio. See top-performing assets, keyword strategies, upload frequency, and download trends over time.' },
  { q: 'If I upgrade from Starter, do I pay full price?', a: 'No. When upgrading, you only pay the prorated difference for the remaining billing period. No double charges.' },
  { q: 'Is TAS Tracker affiliated with Adobe?', a: 'No. TAS Tracker is an independent third-party analytics tool. We are not affiliated with, endorsed by, or connected to Adobe in any way.' },
  { q: 'Is there a free trial?', a: 'The Free plan gives you 2 searches per day forever — no credit card required. Starter gives 20/day; Pro removes the limit entirely.' },
  { q: 'What do the plans include?', a: 'Free: 2 searches/day. Starter ($3/mo): 20 searches/day, portfolio tracker, CSV export, favorites. Pro ($8/mo): Unlimited searches, trending page, 3 devices. Annual ($67/yr): Everything in Pro plus 5 devices and early access.' },
  { q: 'What is the Category Heatmap feature?', a: 'The heatmap visualizes market saturation across Adobe Stock categories. See demand vs supply at a glance, spot seasonal trends, and identify underserved niches.' },
  { q: 'What makes TAS Tracker different?', a: 'We provide 100% accurate download data (not estimates), visual similarity search, heatmaps, and AI content filtering — features no other tool offers.' },
];

const PLANS = [
  { id: 'free', name: 'Free', price: 0, interval: 'month', dailySearchLimit: 2, deviceLimit: 1, features: ['2 searches per day', 'Keyword & asset ID search', 'Community support', 'Single device access'], popular: false },
  { id: 'starter', name: 'Starter', price: 3, interval: 'month', dailySearchLimit: 20, deviceLimit: 1, features: ['20 searches per day', 'Portfolio Tracker & Heat Map', 'Similar & upload image search', 'Export to CSV', 'Save & track favorites', 'Single device access'], popular: false },
  { id: 'pro', name: 'Pro', price: 8, interval: 'month', dailySearchLimit: null, deviceLimit: 3, features: ['Unlimited searches', 'Trending best-sellers page', 'Portfolio Tracker & Heat Map', 'Similar & upload image search', 'Export to CSV', 'Save & track favorites', 'Up to 3 devices', 'Priority support'], popular: true },
  { id: 'annual', name: 'Annual', price: 67, interval: 'year', dailySearchLimit: null, deviceLimit: 5, features: ['Unlimited searches', 'Trending best-sellers page', 'Portfolio Tracker & Heat Map', 'Similar & upload image search', 'Export to CSV', 'Save & track favorites', 'Up to 5 devices', 'Early access to new features', 'Priority support'], popular: false, badge: '30% OFF' },
];

function HeroSection({ user }) {
  return (
    <section className="relative overflow-hidden py-20 lg:py-32">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950" />
      <div className="absolute top-20 left-10 w-72 h-72 bg-blue-400/20 dark:bg-blue-600/10 rounded-full blur-3xl animate-blob" />
      <div className="absolute top-40 right-10 w-72 h-72 bg-purple-400/20 dark:bg-purple-600/10 rounded-full blur-3xl animate-blob animation-delay-2000" />
      <div className="absolute bottom-20 left-1/3 w-72 h-72 bg-pink-400/20 dark:bg-pink-600/10 rounded-full blur-3xl animate-blob animation-delay-4000" />

      <div className="relative max-w-6xl mx-auto px-4 text-center">
        {user ? (
          <>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-green-500/10 border border-green-500/20 text-green-600 dark:text-green-400 text-sm font-bold mb-6">
              <Sparkles className="w-4 h-4" /> Welcome back!
            </div>
            <h1 className="text-4xl md:text-6xl font-extrabold mb-6 bg-gradient-to-r from-gray-900 via-blue-800 to-purple-800 dark:from-white dark:via-blue-200 dark:to-purple-200 bg-clip-text text-transparent animate-gradient-text">
              Resume Searching
            </h1>
            <p className="text-lg text-gray-600 dark:text-gray-400 mb-8 max-w-2xl mx-auto">
              Continue analyzing Adobe Stock assets and tracking your portfolio performance.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link to="/search" className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold text-sm hover:shadow-lg hover:shadow-blue-500/25 transition-all flex items-center gap-2">
                <Search className="w-4 h-4" /> Start Searching <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/dashboard" className="px-8 py-3.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-bold text-sm hover:border-blue-400 transition-all">
                Go to Dashboard
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-sm font-bold mb-6 animate-fade-in-up">
              <Zap className="w-4 h-4" /> The #1 Adobe Stock Analytics Tool
            </div>
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-extrabold mb-6 bg-gradient-to-r from-gray-900 via-blue-800 to-purple-800 dark:from-white dark:via-blue-200 dark:to-purple-200 bg-clip-text text-transparent animate-gradient-text leading-tight">
              Stop Guessing.<br />Start Selling.
            </h1>
            <p className="text-lg md:text-xl text-gray-600 dark:text-gray-400 mb-8 max-w-2xl mx-auto animate-fade-in-up animation-delay-200">
              See real download counts for any Adobe Stock image. Analyze competitor portfolios, discover best-selling niches, and create content that actually sells.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in-up animation-delay-400">
              <Link to="/auth/register" className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold text-sm hover:shadow-lg hover:shadow-blue-500/25 transition-all flex items-center gap-2">
                Start for Free <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/pricing" className="px-8 py-3.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-bold text-sm hover:border-blue-400 transition-all flex items-center gap-2">
                See Plans <ChevronDown className="w-4 h-4" />
              </Link>
            </div>
          </>
        )}

        {/* Social Proof */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mt-16 max-w-3xl mx-auto">
          {[
            { value: '1M+', label: 'Assets Tracked' },
            { value: '50k+', label: 'Users Worldwide' },
            { value: '24/7', label: 'Live Updates' },
            { value: '100%', label: 'Real Data' },
          ].map((stat) => (
            <div key={stat.label} className="text-center">
              <p className="text-2xl md:text-3xl font-extrabold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">{stat.value}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FeaturesSection() {
  return (
    <section className="py-20 bg-white dark:bg-gray-950">
      <div className="max-w-6xl mx-auto px-4">
        <div className="text-center mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 text-xs font-bold mb-4">
            <Layers className="w-3 h-3" /> Features
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-gray-900 dark:text-white">Everything You Need to Dominate the Market</h2>
          <p className="text-gray-600 dark:text-gray-400 mt-3 max-w-2xl mx-auto">Powerful analytics tools built specifically for Adobe Stock contributors.</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map((f) => (
            <div key={f.title} className="group p-6 rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-lg transition-all">
              <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${f.bg} mb-4`}>
                <f.icon className={`w-5 h-5 bg-gradient-to-r ${f.color} bg-clip-text`} style={{ color: 'inherit' }} />
              </div>
              <h3 className="font-bold text-gray-900 dark:text-white mb-2">{f.title}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">{f.desc}</p>
              <ul className="space-y-1.5">
                {f.items.map((item) => (
                  <li key={item} className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                    <Check className="w-3 h-3 text-green-500 flex-shrink-0" /> {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorksSection() {
  const steps = [
    { num: '1', title: 'Sign Up Free', desc: 'Create your account in 30 seconds. No credit card required.' },
    { num: '2', title: 'See Real Downloads', desc: 'Search any keyword or asset ID to see accurate download data.' },
    { num: '3', title: 'Create Based on Data', desc: 'Use insights to create content that actually sells on Adobe Stock.' },
  ];
  return (
    <section className="py-20 bg-gray-50 dark:bg-gray-900">
      <div className="max-w-5xl mx-auto px-4">
        <div className="text-center mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-bold mb-4">
            <Clock className="w-3 h-3" /> How It Works
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-gray-900 dark:text-white">Start in 3 Simple Steps</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-8">
          {steps.map((s) => (
            <div key={s.num} className="text-center">
              <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-r from-blue-600 to-purple-600 text-white text-xl font-extrabold mb-4">{s.num}</div>
              <h3 className="font-bold text-gray-900 dark:text-white mb-2">{s.title}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function TestimonialsSection() {
  const [current, setCurrent] = useState(0);
  return (
    <section className="py-20 bg-white dark:bg-gray-950">
      <div className="max-w-4xl mx-auto px-4">
        <div className="text-center mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold mb-4">
            <Star className="w-3 h-3" /> Testimonials
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-gray-900 dark:text-white">Loved by Contributors Worldwide</h2>
        </div>
        <div className="relative">
          <div className="rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-8 text-center">
            <div className="flex justify-center gap-1 mb-4">
              {[...Array(TESTIMONIALS[current].rating)].map((_, i) => (
                <Star key={i} className="w-5 h-5 fill-amber-400 text-amber-400" />
              ))}
            </div>
            <p className="text-gray-700 dark:text-gray-300 italic mb-6 max-w-xl mx-auto">"{TESTIMONIALS[current].text}"</p>
            <div>
              <p className="font-bold text-gray-900 dark:text-white">{TESTIMONIALS[current].name}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">{TESTIMONIALS[current].role}</p>
            </div>
          </div>
          <div className="flex justify-center gap-2 mt-6">
            {TESTIMONIALS.map((_, i) => (
              <button key={i} onClick={() => setCurrent(i)} className={`w-2.5 h-2.5 rounded-full transition-colors ${i === current ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-700'}`} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function FAQSection() {
  return (
    <section className="py-20 bg-gray-50 dark:bg-gray-900">
      <div className="max-w-3xl mx-auto px-4">
        <div className="text-center mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-500/10 text-green-600 dark:text-green-400 text-xs font-bold mb-4">
            <Globe className="w-3 h-3" /> FAQ
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-gray-900 dark:text-white">Frequently Asked Questions</h2>
        </div>
        <div className="space-y-3">
          {FAQS.map((faq, i) => (
            <details key={i} className="group rounded-xl bg-white dark:bg-gray-950 border border-gray-200 dark:border-gray-800 overflow-hidden">
              <summary className="flex items-center justify-between p-4 cursor-pointer font-bold text-sm text-gray-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                {faq.q}
                <ChevronDown className="w-4 h-4 text-gray-400 group-open:rotate-180 transition-transform" />
              </summary>
              <div className="px-4 pb-4 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{faq.a}</div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function PricingSection() {
  return (
    <section className="py-20 bg-white dark:bg-gray-950" id="pricing">
      <div className="max-w-6xl mx-auto px-4">
        <div className="text-center mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold mb-4">
            <Crown className="w-3 h-3" /> Pricing
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-gray-900 dark:text-white">Simple, Transparent Pricing</h2>
          <p className="text-gray-600 dark:text-gray-400 mt-3">Free plan with 2 searches/day forever. No credit card required.</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PLANS.map((plan) => (
            <div key={plan.id} className={`relative p-6 rounded-2xl border-2 transition-all ${plan.popular ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20 shadow-lg shadow-blue-500/10' : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-700'}`}>
              {plan.badge && <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-green-500 text-white text-[10px] font-bold">{plan.badge}</span>}
              {plan.popular && <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-blue-500 text-white text-[10px] font-bold">Most Popular</span>}
              <h3 className="font-bold text-gray-900 dark:text-white mb-1">{plan.name}</h3>
              <div className="mb-4">
                <span className="text-3xl font-extrabold text-gray-900 dark:text-white">${plan.price}</span>
                <span className="text-sm text-gray-500 dark:text-gray-400">/{plan.interval}</span>
              </div>
              <ul className="space-y-2 mb-6">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-400">
                    <Check className="w-3 h-3 text-green-500 mt-0.5 flex-shrink-0" /> {f}
                  </li>
                ))}
              </ul>
              <Link to="/auth/register" className={`block w-full py-2.5 rounded-xl text-center text-sm font-bold transition-all ${plan.popular ? 'bg-blue-600 hover:bg-blue-700 text-white' : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200'}`}>
                Get Started
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function CTASection() {
  return (
    <section className="py-20 bg-gradient-to-r from-blue-600 to-purple-600">
      <div className="max-w-4xl mx-auto px-4 text-center">
        <h2 className="text-3xl md:text-4xl font-extrabold text-white mb-4">Ready to Start Selling Smarter?</h2>
        <p className="text-blue-100 mb-8 max-w-xl mx-auto">Join 50,000+ contributors using TAS Tracker to analyze Adobe Stock markets and boost their sales.</p>
        <Link to="/auth/register" className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-white text-blue-600 font-bold text-sm hover:shadow-lg transition-all">
          Create Free Account <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </section>
  );
}

function Header({ user, dark, setDark }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 bg-white/80 dark:bg-gray-950/80 backdrop-blur-xl border-b border-gray-200 dark:border-gray-800">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center space-x-3">
          <div className="relative bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg shadow-md w-10 h-10 flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-white" />
          </div>
          <span className="font-extrabold text-gray-900 dark:text-white hidden sm:block">TAS Tracker</span>
        </Link>
        <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-gray-600 dark:text-gray-300">
          <Link to="/search" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">Search</Link>
          <Link to="/dashboard" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">Dashboard</Link>
          <Link to="/trending" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">Trending</Link>
          <Link to="/pricing" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">Pricing</Link>
        </nav>
        <div className="flex items-center gap-3">
          <button onClick={() => setDark(!dark)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {user ? (
            <Link to="/dashboard" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors">Dashboard</Link>
          ) : (
            <>
              <Link to="/auth/login" className="hidden sm:block px-4 py-2 rounded-xl text-gray-700 dark:text-gray-200 text-xs font-bold hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">Log In</Link>
              <Link to="/auth/register" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors">Sign Up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="bg-gray-900 dark:bg-black text-gray-400 py-12">
      <div className="max-w-6xl mx-auto px-4">
        <div className="grid md:grid-cols-4 gap-8 mb-8">
          <div>
            <div className="flex items-center space-x-2 mb-4">
              <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg w-8 h-8 flex items-center justify-center">
                <BarChart3 className="w-4 h-4 text-white" />
              </div>
              <span className="font-extrabold text-white">TAS Tracker</span>
            </div>
            <p className="text-sm">The independent analytics platform trusted by Adobe Stock contributors worldwide.</p>
          </div>
          <div>
            <h4 className="font-bold text-white text-sm mb-3">Product</h4>
            <ul className="space-y-2 text-sm">
              <li><Link to="/search" className="hover:text-white transition-colors">Search</Link></li>
              <li><Link to="/dashboard" className="hover:text-white transition-colors">Dashboard</Link></li>
              <li><Link to="/trending" className="hover:text-white transition-colors">Trending</Link></li>
              <li><Link to="/pricing" className="hover:text-white transition-colors">Pricing</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold text-white text-sm mb-3">Company</h4>
            <ul className="space-y-2 text-sm">
              <li><a href="#" className="hover:text-white transition-colors">About</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Blog</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Contact</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Support</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold text-white text-sm mb-3">Legal</h4>
            <ul className="space-y-2 text-sm">
              <li><a href="#" className="hover:text-white transition-colors">Privacy Policy</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Terms of Service</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Refund Policy</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-gray-800 pt-8 text-center text-sm">
          <p>&copy; {new Date().getFullYear()} TAS Tracker. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}

export default function Landing({ user }) {
  const [dark, setDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') === 'dark' || (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950 text-gray-900 dark:text-white">
      <Header user={user} dark={dark} setDark={setDark} />
      <main>
        <HeroSection user={user} />
        <FeaturesSection />
        <HowItWorksSection />
        <TestimonialsSection />
        <FAQSection />
        <PricingSection />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
