import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Sparkles, ArrowRight } from 'lucide-react';
import PageLayout from '../components/PageLayout';
import AdSlot from '../components/AdSlot';
import SiteMeta from '../components/SiteMeta';
import PaymentModal from '../components/PaymentModal';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SettingsContext';
import { isAdmin } from '../services/userService';
import { planIconFor, normalizeFreePlan, visiblePriceEntries, currencySymbolFor, planDurationLabel } from '../utils/pricing';

export default function Pricing() {
  const { currentUser, userDoc } = useAuth();
  const toast = useToast();
  // SettingsProvider blocks render until the first settings load resolves,
  // so by the time this component renders `settings` reflects Firestore.
  const { settings } = useSiteSettings();
  const [paymentPlan, setPaymentPlan] = useState(null);

  const prices = settings?.prices;
  const freePlan = normalizeFreePlan(settings?.freePlan);

  // Normalize the user's current plan. Anonymous users have no plan; logged-in
  // users default to "free" if their userDoc doesn't have a plan set.
  const userPlan = currentUser ? (userDoc?.plan || 'free').toLowerCase() : null;
  // Students-only plans (Student package) are visible only to students
  // (userDoc.category === 'student') or the admin.
  const isStudent = (userDoc?.category || '').toLowerCase() === 'student';
  const isAdminUser = isAdmin(currentUser);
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

  // Pricing rebuild (PLAN12 §3.8): tiers come from the admin-configurable
  // settings — no hardcoded prices or names. Students-only plans are hidden
  // from everyone except students and the admin.
  const paidTiers = visiblePriceEntries(prices, undefined, { isStudent, isAdmin: isAdminUser }).map(([id, plan]) => ({
    id,
    name: plan.name,
    price: plan.price,
    currency: plan.currency,
    credits: plan.credits,
    perMonth: plan.perMonth,
    billingType: plan.billingType,
    billingDurationDays: plan.billingDurationDays,
    expiryDays: plan.expiryDays,
    creditResetEnabled: plan.creditResetEnabled,
    creditResetAmount: plan.creditResetAmount,
    creditResetStrategy: plan.creditResetStrategy,
    studentOnly: plan.studentOnly,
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
    <PageLayout hideToolNav maxWidth="max-w-6xl">
      <SiteMeta
        title="Pricing"
        description="Simple, transparent credits for AI metadata generation. Pick a plan that fits your microstock workflow — bKash and Nagad accepted from Bangladesh."
        keywords={['csv tree pricing', 'ai credits price', 'microstock tools subscription', 'bkash ai subscription', 'cheap ai credits bangladesh']}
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
                {tier.studentOnly && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[9px] font-bold uppercase tracking-wider">Students only</span>
                )}
              </div>
              <div className="mb-1">
                <span className="text-4xl font-extrabold text-gray-900 dark:text-white">{tier.price > 0 ? `${currencySymbolFor(tier.currency)}${Number(tier.price).toLocaleString()}` : `${currencySymbolFor(tier.currency)}0`}</span>
                {tier.price > 0 && (
                  <span className="text-sm text-gray-400">
                    {tier.billingType === 'lifetime' ? ' one-time' : ` for ${planDurationLabel(tier)}`}
                  </span>
                )}
              </div>
              {tier.blurb && <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{tier.blurb}</p>}
              <p className="text-xs font-semibold text-green-500 mb-5">{creditsLineFor(tier)}</p>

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
          <Faq q="What is a credit?" a="One credit lets you process one image in an AI-powered tool — Metadata, Image-to-Prompt or Upscaler." />
          <Faq q="Do unused credits roll over?" a="No. Monthly plans reset to the monthly amount at the start of every month, whatever your balance is — unused credits do not roll over. One-time plans (Starter, Pro, Growth) give you all credits at once and they stay until the plan expires." />
          <Faq q="What happens when my plan expires?" a="Your plan converts to the Free plan automatically and your credit balance becomes 0. You can buy a new plan any time." />
          <Faq q="Who can buy the Student package?" a="Only our own students — it includes enrollment in the Passive Income Course. If you are a student, contact us and we will tag your account so the package appears here." />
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

// Credits line for a tier card, driven by the plan's own reset config:
// monthly-reset plans show the monthly allowance, one-shot plans show the
// one-time grant, Free shows the signup grant.
function creditsLineFor(tier) {
  if (tier.id === 'free') return `${Number(tier.credits || 0).toLocaleString()} credits to start`;
  if (tier.creditResetEnabled && Number(tier.creditResetAmount) > 0) {
    return `${Number(tier.creditResetAmount).toLocaleString()} credits / month · auto-resets monthly`;
  }
  return `${Number(tier.credits || 0).toLocaleString()} credits · one-time for ${planDurationLabel(tier)}`;
}
