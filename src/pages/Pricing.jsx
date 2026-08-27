import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Sparkles, ArrowRight, Coins, Puzzle, Loader2 } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import AdSlot from '../components/AdSlot';
import SiteMeta from '../components/SiteMeta';
import PaymentModal from '../components/PaymentModal';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isAdmin } from '../services/userService';
import { planIconFor, normalizeFreePlan, sortedPriceEntries, filterActiveTiers } from '../utils/pricing';

export default function Pricing() {
  const { currentUser, userDoc } = useAuth();
  const toast = useToast();
  // SettingsProvider blocks render until the first settings load resolves,
  // so by the time this component renders `settings` reflects Firestore.
  const { settings } = useSiteSettings();
  const [paymentPlan, setPaymentPlan] = useState(null);
  const [extPacks, setExtPacks] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const base = process.env.REACT_APP_API_BASE || '';
        const res = await fetch(`${base}/api/products`);
        const json = await res.json();
        if (alive && json?.products) setExtPacks(json.products);
      } catch {
        if (alive) setExtPacks([]);
      }
    })();
    return () => { alive = false; };
  }, []);

  const prices = settings?.prices;
  const freePlan = normalizeFreePlan(settings?.freePlan);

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

  const paidTiers = filterActiveTiers(prices).map(([id, plan]) => ({
    id,
    name: plan.name,
    price: plan.price,
    credits: plan.credits,
    perMonth: plan.perMonth,
    billingType: plan.billingType,
    billingDurationDays: plan.billingDurationDays,
    active: plan.active,
    highlight: plan.highlight,
    icon: plan.icon,
    blurb: plan.description,
    features: plan.features,
    cta: labelFor(id, plan.cta || `Choose ${plan.name}`),
  }));

  const tiers = [
    {
      id: 'free',
      name: freePlan.name,
      price: 0,
      credits: freePlan.credits,
      perMonth: false,
      icon: freePlan.icon,
      blurb: freePlan.description,
      cta: labelFor('free', currentUser ? 'Switch to Free' : 'Get started'),
      features: freePlan.features,
    },
    ...paidTiers,
  ];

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
          Each generation draws credits from your balance. Upgrade any time, downgrade any time, cancel any time.
        </p>
      </div>

      <div className="flex flex-wrap justify-center gap-4 mb-12">
        {tiers.map((tier) => {
          const Icon = planIconFor(tier.icon);
          const isHighlighted = tier.highlight;
          return (
            <div
              key={tier.id}
              className={`relative rounded-2xl p-6 border flex flex-col w-full sm:w-72 lg:flex-1 lg:max-w-xs ${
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
                {tier.price > 0 && tier.billingType === 'yearly' && <span className="text-sm text-gray-400">/yr</span>}
                {tier.price > 0 && (tier.billingType === 'monthly' || (!tier.billingType && tier.perMonth !== false)) && <span className="text-sm text-gray-400">/mo</span>}
                {tier.price > 0 && tier.billingType === 'lifetime' && <span className="text-sm text-gray-400"> one-time</span>}
              </div>
              {tier.blurb && <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{tier.blurb}</p>}
              <p className="text-xs font-semibold text-green-500 mb-5">{Number(tier.credits || 0).toLocaleString()} credits{tier.billingType === 'lifetime' ? ' lifetime' : tier.billingType === 'yearly' ? ' / year' : ' / month'}</p>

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

      {/* Extension pricing */}
      <div className="mt-16">
        <div className="flex items-center gap-2 mb-1">
          <h2 className="text-xl font-extrabold tracking-tight">Browser extensions</h2>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 text-[9px] font-bold uppercase tracking-wider">
            <Puzzle size={9} /> Extensions
          </span>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
          Extend your workflow with tools that run right inside the microstock sites you already use.
        </p>
        <div className="grid md:grid-cols-3 gap-5 stagger-children">
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-6 flex flex-col">
            <p className="text-xs font-extrabold mb-1">AI Metadata Generator</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-4 flex-1">Auto-fill titles, keywords and descriptions while you upload.</p>
            <span className="text-[10px] font-bold uppercase tracking-wider text-green-600 dark:text-green-400 mb-3">Free</span>
            <Link to="/extensions/ai-metadata-generator" className="mt-auto inline-block text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline">
              Learn more <ArrowRight size={10} className="inline" />
            </Link>
          </div>
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-6 flex flex-col">
            <p className="text-xs font-extrabold mb-1">Flow Image Automation</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-4 flex-1">Auto-generate and download images at scale on Google Flow.</p>
            <span className="text-[10px] font-bold uppercase tracking-wider text-green-600 dark:text-green-400 mb-3">Free</span>
            <Link to="/extensions/flow-image-automation" className="mt-auto inline-block text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline">
              Learn more <ArrowRight size={10} className="inline" />
            </Link>
          </div>
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-6 flex flex-col">
            <p className="text-xs font-extrabold mb-1">CSV Tree - Photoroom</p>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-4 flex-1">Background removal + batch upscaling inside Photoroom, credit-based.</p>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-3">Credit packs</span>
            <Link to="/photoroom" className="mt-auto inline-block text-[11px] font-bold text-green-600 dark:text-green-400 hover:underline">
              See packs <ArrowRight size={10} className="inline" />
            </Link>
          </div>
        </div>

        {/* Photoroom credit packs */}
        {extPacks && extPacks.length > 0 && (
          <div className="mt-8">
            <h3 className="text-sm font-extrabold tracking-tight mb-1 flex items-center gap-2">
              <Coins size={13} className="text-amber-500" /> Photoroom credit packs
            </h3>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3">
              One credit = one background removal or upscale. Packs never expire.
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {extPacks.map((p) => (
                <Link
                  key={p.id}
                  to="/photoroom"
                  className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-4 hover:border-green-400 transition-colors"
                >
                  <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">{p.name}</p>
                  <p className="text-lg font-extrabold tracking-tight mt-1">
                    {p.currency === 'BDT' ? '' : '$'}{Number(p.price || 0).toLocaleString()}
                    {p.currency === 'BDT' ? ' BDT' : ''}
                  </p>
                  <p className="text-[10px] text-gray-500 dark:text-gray-400">{Number(p.credits || 0).toLocaleString()} credits</p>
                </Link>
              ))}
            </div>
          </div>
        )}
        {extPacks === null && (
          <p className="mt-6 inline-flex items-center gap-2 text-[11px] text-gray-400 dark:text-gray-500">
            <Loader2 size={11} className="animate-spin text-green-500" /> Loading Photoroom packs…
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-6 md:p-8">
        <h2 className="text-lg font-bold mb-4">Frequently asked</h2>
        <div className="grid md:grid-cols-2 gap-6">
          <Faq q="What is a credit?" a="One credit lets you process one image in an AI-powered tool — Metadata, Image-to-Prompt or Upscaler." />
          <Faq q="Do unused credits roll over?" a="Yes, unused monthly credits roll over for up to 60 days on Starter, 90 days on Pro." />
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
