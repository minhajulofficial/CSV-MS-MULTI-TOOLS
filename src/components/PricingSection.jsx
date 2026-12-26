import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Sparkles, ArrowRight } from 'lucide-react';
import { planIconFor, currencySymbolFor, planDurationLabel, creditsLineFor, eyebrowFor, filterTiersByGroup, visibleFilterGroups } from '../utils/pricing';
import RedeemTrialCard from './RedeemTrialCard';

// The ONLY pricing-cards implementation (PLAN13 §3): /pricing and the
// landing page render this same section — same tiers, same grid, same FAQ.
// Tiers come from `buildPricingTiers` (settings-driven, no hardcoded plan
// names or prices); `onSelect(planId)` is page behaviour supplied by the
// caller. `headingTag` is 'h1' on /pricing and 'h2' on landing;
// `showCta` is true on /pricing only (landing already has its FinalCTA).
// Duration filter bar (PLAN17): one continuous theme-surface segmented bar
// ("table type") between the header and the cards filters them by duration
// group; Free is always shown and the default tab is Monthly. The tabs
// come from `visibleFilterGroups` (tiers actually passed in), so the
// Student tab exists only when the Student tier is in the list (students
// + admins). The bar background is the section's own credit-block surface
// (green-50 / green-900/20) — NOT black — so it belongs to the theme on a
// white page in light mode and stays green-tinted in dark mode. The active
// segment is solid theme green (`bg-brand`), never a gradient.
export default function PricingSection({ tiers = [], currentPlanId = null, onSelect, headingTag = 'h2', showCta = true, loggedIn = false, freeCredits = 50, showRedeemTrial = false }) {
  const Heading = headingTag === 'h1' ? 'h1' : 'h2';
  const [filterGroup, setFilterGroup] = useState('monthly');
  const groups = visibleFilterGroups(tiers);
  const visibleTiers = filterTiersByGroup(tiers, filterGroup);
  return (
    <div>
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-1.5 text-green-500 text-xs font-bold uppercase tracking-[0.2em] mb-3">
          <Sparkles size={14} /> Pricing
        </div>
        <Heading className="text-3xl md:text-4xl font-extrabold mb-3 text-gray-900 dark:text-white">Simple, transparent credits.</Heading>
        <p className="text-gray-500 dark:text-gray-400 max-w-xl mx-auto">
          Each generation draws credits from your balance. Upgrade any time, downgrade any time, cancel any time.
        </p>
      </div>

      {groups.length > 0 && (
        <div className="flex justify-center mb-8">
          <div className="inline-flex rounded-full bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-900/40 p-1 shadow-sm max-w-full overflow-x-auto scrollbar-hide" role="tablist" aria-label="Filter plans by duration">
            {groups.map((g) => {
              const active = filterGroup === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilterGroup(g.id)}
                  className={`flex flex-col items-center whitespace-nowrap px-4 sm:px-5 py-2 rounded-full transition-colors text-xs font-bold ${
                    active
                      ? 'bg-brand text-white shadow'
                      : 'text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>{g.label}</span>
                    {g.badge && (
                      <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-extrabold uppercase tracking-wider ${
                        g.badgeTone === 'best'
                          ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                          : 'bg-white text-green-700'
                      }`}>{g.badge}</span>
                    )}
                  </span>
                  <span className={`hidden sm:block text-[10px] font-semibold ${active ? 'text-white/80' : 'text-gray-500 dark:text-gray-400'}`}>{g.sub}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-4 mb-6">
        {visibleTiers.map((tier) => {
          const Icon = planIconFor(tier.icon);
          const isHighlighted = tier.highlight;
          const isCurrent = currentPlanId === tier.id;
          const isReset = tier.creditResetEnabled && Number(tier.creditResetAmount) > 0;
          const creditNumber = tier.id === 'free'
            ? Number(tier.credits || 0)
            : (isReset ? Number(tier.creditResetAmount) : Number(tier.credits || 0));
          return (
            <div
              key={tier.id}
              className={`relative w-full sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.6667rem)] xl:w-[calc(25%-0.75rem)] rounded-2xl p-6 border flex flex-col ${
                isHighlighted
                  ? 'border-green-500 bg-white dark:bg-gray-900 shadow-2xl shadow-green-500/10'
                  : 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50'
              }`}
            >
              {isHighlighted && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-green-500 text-white text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">
                  Most popular
                </div>
              )}
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-green-600 dark:text-green-400">{eyebrowFor(tier)}</p>
                {tier.includedApi && (
                  <span className="px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-[9px] font-bold uppercase tracking-wider">API included</span>
                )}
              </div>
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
              <div className="rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-900/40 px-4 py-3 mb-5">
                <p className="text-2xl font-extrabold text-green-700 dark:text-green-300">{creditNumber.toLocaleString()} <span className="text-sm font-bold">credits</span></p>
                <p className="text-xs font-semibold text-green-700 dark:text-green-300 mt-0.5">{creditsLineFor(tier)}</p>
                {tier.id !== 'free' && (
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">Valid for {planDurationLabel(tier)}</p>
                )}
                {isReset && (
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">No rollover — unused credits don&apos;t carry over</p>
                )}
              </div>

              <ul className="space-y-2 mb-6 flex-1">
                {(tier.features || []).map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-300">
                    <Check size={13} className="text-green-500 flex-shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => onSelect && onSelect(tier.id)}
                className={`w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                  isHighlighted
                    ? 'bg-green-500 text-white hover:bg-green-600'
                    : 'border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-green-500 hover:text-green-500'
                } ${isCurrent ? 'opacity-60' : ''}`}
              >
                {tier.cta}
                <ArrowRight size={12} />
              </button>
            </div>
          );
        })}
      </div>

      <p className="text-center text-xs text-gray-500 dark:text-gray-400 mb-12">Prices in taka — pay with bKash or Nagad.</p>

      {/* Trial claim + redeem code (self-gating: signed-in non-admins
          only). Only on /pricing, not the landing-page instance. */}
      {showRedeemTrial && <RedeemTrialCard className="mb-12 max-w-2xl mx-auto" />}

      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-6 md:p-8 mb-12">
        <h2 className="text-lg font-bold mb-4 text-gray-900 dark:text-white">Frequently asked</h2>
        <div className="grid md:grid-cols-2 gap-6">
          <Faq q="What is a credit?" a="One credit lets you process one image in an AI-powered tool — Metadata or Image-to-Prompt. The Image Upscaler is free and never costs credits." />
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

      {showCta && (
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-emerald-900 via-emerald-800 to-green-600 p-8 md:p-10 text-white mb-12">
          <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-white/10" aria-hidden="true" />
          <div className="absolute right-24 -bottom-16 w-64 h-64 rounded-full bg-black/10" aria-hidden="true" />
          <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div>
              <h2 className="text-2xl md:text-[26px] font-extrabold tracking-tight leading-tight">Start generating metadata today</h2>
              <p className="text-[13px] text-green-100/80 mt-1.5">Pick a plan and start generating metadata at scale.</p>
            </div>
            <div className="shrink-0 text-center md:text-right">
              {loggedIn ? (
                <Link to="/tools/generator" className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-white text-emerald-900 text-xs font-bold uppercase tracking-wider hover:bg-green-50 transition-all">
                  Open Your Workspace <ArrowRight size={13} />
                </Link>
              ) : (
                <Link to="/signup" className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-white text-emerald-900 text-xs font-bold uppercase tracking-wider hover:bg-green-50 transition-all">
                  Get started <ArrowRight size={13} />
                </Link>
              )}
              {!loggedIn && <p className="text-[10px] text-green-100/70 mt-2">Get {freeCredits} free credits · No credit card required!</p>}
            </div>
          </div>
        </div>
      )}
    </div>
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
