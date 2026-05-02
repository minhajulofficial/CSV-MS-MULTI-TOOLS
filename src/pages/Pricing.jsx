import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Crown, Sparkles, Zap, Building2, ArrowRight } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import AdSlot from '../components/AdSlot';
import SiteMeta from '../components/SiteMeta';
import PaymentModal from '../components/PaymentModal';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { getAppSettings, isAdmin } from '../services/userService';

const ICONS = { starter: Zap, pro: Crown, business: Building2 };

const STATIC_FEATURES = {
  free: [
    '50 free credits to start',
    'All 5 AI providers (Groq, Gemini, OpenAI, Mistral, OpenRouter)',
    'CSV export',
    'Image-to-prompt mode',
    'All microstock platforms',
  ],
  starter: [
    '500 credits per month',
    'Priority generation queue',
    'All 5 AI providers',
    'CSV export & history',
    'Custom prompt templates',
    'Email support',
  ],
  pro: [
    '2,500 credits per month',
    'Highest priority queue',
    'All 5 AI providers',
    'Bulk processing (100+ files)',
    'Advanced platform optimization',
    'Custom keyword strategies',
    'Priority email support',
  ],
  business: [
    '12,000 credits per month',
    'Unlimited bulk processing',
    'Dedicated infrastructure',
    'API access (coming soon)',
    'Team seats (coming soon)',
    'SLA + priority support',
    'Onboarding assistance',
  ],
};

export default function Pricing() {
  const { currentUser, userDoc } = useAuth();
  const toast = useToast();
  const [prices, setPrices] = useState(null);
  const [paymentPlan, setPaymentPlan] = useState(null);

  useEffect(() => {
    getAppSettings().then((s) => setPrices(s.prices)).catch(() => {});
  }, []);

  // Normalize the user's current plan. Anonymous users have no plan; logged-in
  // users default to "free" if their userDoc doesn't have a plan set.
  const userPlan = currentUser ? (userDoc?.plan || 'free').toLowerCase() : null;
  const labelFor = (planId, defaultLabel) => (userPlan === planId ? 'Current plan' : defaultLabel);

  function handleSelect(planId) {
    if (planId === 'free') {
      if (!currentUser) {
        toast.info('Sign in to claim your free credits.');
      } else if (userPlan === 'free') {
        toast.info('You are already on the free plan. Upgrade any time.');
      } else {
        toast.info('Contact support to downgrade to the free plan.');
      }
      return;
    }
    if (!currentUser) {
      toast.info('Sign in to choose a plan.');
      return;
    }
    if (isAdmin(currentUser)) {
      toast.info('You are the admin — unlimited access.');
      return;
    }
    if (userPlan === planId) {
      toast.info('This is your current plan.');
      return;
    }
    setPaymentPlan(planId);
  }

  const tiers = [
    {
      id: 'free',
      name: 'Free',
      price: 0,
      credits: 50,
      blurb: 'Try every feature, no card required.',
      cta: labelFor('free', currentUser ? 'Switch to Free' : 'Get started'),
      features: STATIC_FEATURES.free,
    },
    prices?.starter && {
      id: 'starter',
      ...prices.starter,
      blurb: 'For active contributors uploading weekly.',
      cta: labelFor('starter', 'Choose Starter'),
      features: STATIC_FEATURES.starter,
    },
    prices?.pro && {
      id: 'pro',
      ...prices.pro,
      highlight: true,
      blurb: 'Best for full-time microstock contributors.',
      cta: labelFor('pro', 'Choose Pro'),
      features: STATIC_FEATURES.pro,
    },
    prices?.business && {
      id: 'business',
      ...prices.business,
      blurb: 'High volume agencies and teams.',
      cta: labelFor('business', 'Choose Business'),
      features: STATIC_FEATURES.business,
    },
  ].filter(Boolean);

  return (
    <PageLayout maxWidth="max-w-6xl">
      <SiteMeta
        title="Pricing"
        description="Simple, transparent credits for AI metadata generation. Pick a plan that fits your microstock workflow — bKash and Nagad accepted from Bangladesh."
      />
      <AdSlot slotId="pricing-top" />
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-xs font-bold uppercase tracking-[0.2em] mb-3">
          <Sparkles size={14} /> Pricing
        </div>
        <h1 className="text-3xl md:text-4xl font-extrabold mb-3">Simple, transparent credits.</h1>
        <p className="text-gray-500 dark:text-gray-400 max-w-xl mx-auto">
          Each generation uses 1 credit. Upgrade any time, downgrade any time, cancel any time.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-12">
        {tiers.map((tier) => {
          const Icon = ICONS[tier.id] || Sparkles;
          const isHighlighted = tier.highlight;
          return (
            <div
              key={tier.id}
              className={`relative rounded-2xl p-6 border flex flex-col ${
                isHighlighted
                  ? 'border-green-500 bg-white dark:bg-gray-900 shadow-2xl shadow-green-500/10'
                  : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50'
              }`}
            >
              {isHighlighted && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-green-500 text-white text-[10px] font-bold uppercase tracking-wider">
                  Most popular
                </div>
              )}
              <div className="flex items-center gap-2 mb-2">
                <Icon size={16} className="text-green-500" />
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">{tier.name}</span>
              </div>
              <div className="mb-1">
                <span className="text-4xl font-extrabold text-gray-900 dark:text-white">${tier.price}</span>
                {tier.price > 0 && <span className="text-sm text-gray-400">/mo</span>}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{tier.blurb}</p>
              <p className="text-xs font-semibold text-green-500 mb-5">{tier.credits.toLocaleString()} credits / month</p>

              <ul className="space-y-2 mb-6 flex-1">
                {tier.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-300">
                    <Check size={13} className="text-green-500 flex-shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => handleSelect(tier.id)}
                className={`w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                  isHighlighted
                    ? 'bg-green-500 text-white hover:bg-green-600'
                    : 'border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-green-500 hover:text-green-500'
                }`}
              >
                {tier.cta}
                <ArrowRight size={12} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-6 md:p-8">
        <h2 className="text-lg font-bold mb-4">Frequently asked</h2>
        <div className="grid md:grid-cols-2 gap-6">
          <Faq q="What is a credit?" a="One credit equals one generation — that is one image processed in either Metadata or Image-to-Prompt mode." />
          <Faq q="Do unused credits roll over?" a="Yes, unused monthly credits roll over for up to 60 days on Starter, 90 days on Pro and Business." />
          <Faq q="Can I bring my own API key?" a="Yes. You can plug in your own Groq, Gemini, OpenAI, Mistral or OpenRouter key in Settings — that path does not consume credits." />
          <Faq q="Is there a refund policy?" a="If something is broken on our end and we cannot fix it, we will refund unused credits within 14 days." />
        </div>
        <div className="mt-6 text-xs text-gray-500 dark:text-gray-400">
          Need a custom plan?{' '}
          <Link to="/contact" className="text-green-500 hover:text-green-600 font-semibold">Talk to us</Link>.
        </div>
      </div>
      {paymentPlan && (
        <PaymentModal planId={paymentPlan} onClose={() => setPaymentPlan(null)} />
      )}
    </PageLayout>
  );
}

function Faq({ q, a }) {
  return (
    <div>
      <p className="text-sm font-semibold text-gray-900 dark:text-white mb-1">{q}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{a}</p>
    </div>
  );
}
