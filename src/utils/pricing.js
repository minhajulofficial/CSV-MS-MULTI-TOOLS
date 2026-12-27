import { Sparkles, Zap, Crown, Building2, Rocket, Gem, Star, Coins } from 'lucide-react';

// Icon options the admin can pick for each plan tile rendered on the
// Pricing page, the Landing teaser and the Credits page. Keeping the
// catalog small means the rendering code can statically resolve each
// option without dynamic lucide imports.
export const PLAN_ICON_OPTIONS = [
  { id: 'sparkles', label: 'Sparkles', Icon: Sparkles },
  { id: 'zap', label: 'Zap', Icon: Zap },
  { id: 'crown', label: 'Crown', Icon: Crown },
  { id: 'building2', label: 'Building', Icon: Building2 },
  { id: 'rocket', label: 'Rocket', Icon: Rocket },
  { id: 'gem', label: 'Gem', Icon: Gem },
  { id: 'star', label: 'Star', Icon: Star },
  { id: 'coins', label: 'Coins', Icon: Coins },
];

export function planIconFor(iconId) {
  const found = PLAN_ICON_OPTIONS.find((o) => o.id === iconId);
  return (found ? found.Icon : Sparkles);
}

// Per-plan Included API (raw-settings read — the gate path must not
// depend on the normalisers, which rebuild fixed-shape objects).
// planId 'free' reads settings.freePlan; anything else reads
// settings.prices[planId]. Unknown ids → false. This is the single
// source of truth for every gate call.
export function planHasIncludedApi(settings, planId) {
  const id = String(planId || 'free').toLowerCase();
  if (id === 'free') return settings?.freePlan?.includedApi === true;
  return settings?.prices?.[id]?.includedApi === true;
}

// Pull-through normaliser used by every consumer so a missing optional
// field (description, features, icon …) doesn't fall through to "undefined"
// rendering. The defaults parameter holds the matching entry from
// `DEFAULT_SETTINGS` so existing live Firestore docs that pre-date the
// extended schema still light up with sensible copy.
export function normalizePricePlan(planId, plan, defaults) {
  const def = defaults || {};
  return {
    name: plan?.name ?? def.name ?? planId,
    price: Number(plan?.price ?? def.price ?? 0),
    credits: Number(plan?.credits ?? def.credits ?? 0),
    perMonth: plan?.perMonth ?? def.perMonth ?? true,
    billingType: plan?.billingType ?? def.billingType ?? (plan?.perMonth === false ? 'lifetime' : 'monthly'),
    billingDurationDays: Number.isFinite(plan?.billingDurationDays) ? plan.billingDurationDays : (Number.isFinite(def.billingDurationDays) ? def.billingDurationDays : (plan?.perMonth === false ? 0 : 30)),
    description: plan?.description ?? def.description ?? '',
    highlight: Boolean(plan?.highlight ?? def.highlight ?? false),
    active: plan?.active !== undefined ? Boolean(plan.active) : (def.active !== undefined ? Boolean(def.active) : true),
    icon: plan?.icon ?? def.icon ?? 'sparkles',
    order: Number.isFinite(plan?.order) ? plan.order : (Number.isFinite(def.order) ? def.order : 99),
    features: Array.isArray(plan?.features) && plan.features.length > 0
      ? plan.features.filter((f) => typeof f === 'string' && f.trim().length > 0)
      : (Array.isArray(def.features) ? def.features : []),
    cta: plan?.cta ?? def.cta ?? '',
    currency: plan?.currency ?? def.currency ?? 'USD',
    // Students-only plan (e.g. the Student package): hidden from the
    // public pricing page, top-up packs and payment modal unless the
    // viewer is a student (userDoc.category === 'student') or an admin.
    studentOnly: Boolean(plan?.studentOnly ?? def.studentOnly ?? false),
    // Included API: users on this plan use AI without adding their own
    // keys (served from the shared pool). Admin-controlled per plan,
    // default OFF.
    includedApi: Boolean(plan?.includedApi ?? def.includedApi ?? false),
    // Per-plan credit reset
    creditResetEnabled: plan?.creditResetEnabled ?? def.creditResetEnabled ?? false,
    creditResetAmount: Number(plan?.creditResetAmount ?? def.creditResetAmount ?? 0),
    creditResetStrategy: plan?.creditResetStrategy ?? def.creditResetStrategy ?? 'set',
    // Per-plan expiry
    expiryDays: Number(plan?.expiryDays ?? def.expiryDays ?? 0),
    renewalRequired: plan?.renewalRequired ?? def.renewalRequired ?? false,
  };
}

export function normalizeFreePlan(plan, defaults) {
  const def = defaults || {};
  return {
    name: plan?.name ?? def.name ?? 'Free',
    credits: Number(plan?.credits ?? def.credits ?? 0),
    description: plan?.description ?? def.description ?? '',
    icon: plan?.icon ?? def.icon ?? 'sparkles',
    order: Number.isFinite(plan?.order) ? plan.order : (Number.isFinite(def.order) ? def.order : 0),
    features: Array.isArray(plan?.features) && plan.features.length > 0
      ? plan.features.filter((f) => typeof f === 'string' && f.trim().length > 0)
      : (Array.isArray(def.features) ? def.features : []),
    // Included API: users on the Free plan use AI without adding their
    // own keys when the admin turns this on (default OFF).
    includedApi: Boolean(plan?.includedApi ?? def.includedApi ?? false),
    // Per-plan credit reset
    creditResetEnabled: plan?.creditResetEnabled ?? def.creditResetEnabled ?? true,
    creditResetAmount: Number(plan?.creditResetAmount ?? def.creditResetAmount ?? 50),
    creditResetStrategy: plan?.creditResetStrategy ?? def.creditResetStrategy ?? 'set',
    // Per-plan expiry (free never expires)
    expiryDays: 0,
    renewalRequired: false,
  };
}

// Returns [id, normalizedPlan] tuples sorted by `order` ascending, then by
// the original insertion order from Object.entries.
export function sortedPriceEntries(prices, defaults) {
  const entries = Object.entries(prices || {}).map(([id, plan], idx) => {
    const def = defaults?.[id];
    return [id, normalizePricePlan(id, plan, def), idx];
  });
  entries.sort((a, b) => {
    if (a[1].order !== b[1].order) return a[1].order - b[1].order;
    return a[2] - b[2];
  });
  return entries.map(([id, plan]) => [id, plan]);
}

export function filterActiveTiers(prices, defaults) {
  return sortedPriceEntries(prices, defaults).filter(([, plan]) => plan.active !== false);
}

// Currency symbol for a plan's currency code. BDT plans are priced in
// taka — the UI must never render them with a hardcoded "$".
export function currencySymbolFor(code) {
  const c = String(code || 'USD').toUpperCase();
  if (c === 'BDT') return '৳';
  if (c === 'EUR') return '€';
  return '$';
}

// Human duration for a plan, from its billing/expiry days:
// 30 → "1 month", 90 → "3 months", 180 → "6 months", 365 → "12 months",
// 540 → "18 months", 730 → "2 years", 0 → "Lifetime" (lifetime billing)
// or "No expiry". Generic fallbacks keep admin-defined custom durations
// readable instead of showing a raw day count.
export function planDurationLabel(plan) {
  const days = Number(plan?.billingDurationDays ?? plan?.expiryDays ?? 0) || 0;
  if (days <= 0) {
    return (plan?.billingType === 'lifetime' || plan?.perMonth === false) ? 'Lifetime' : 'No expiry';
  }
  if (days === 30) return '1 month';
  if (days === 365) return '12 months';
  if (days % 365 === 0) {
    const years = days / 365;
    return `${years} year${years === 1 ? '' : 's'}`;
  }
  if (days % 30 === 0) {
    const months = days / 30;
    return `${months} month${months === 1 ? '' : 's'}`;
  }
  return `${days} day${days === 1 ? '' : 's'}`;
}

// Tiers a viewer may actually buy: active plans only, with students-only
// plans hidden unless the viewer is a student or an admin. Guests
// (isStudent false, isAdmin false) never see the Student package.
export function visiblePriceEntries(prices, defaults, { isStudent = false, isAdmin = false } = {}) {
  return filterActiveTiers(prices, defaults).filter(([, plan]) => {
    if (plan.studentOnly && !isStudent && !isAdmin) return false;
    return true;
  });
}

// Credits line for a tier card, driven by the plan's own reset config:
// monthly-reset plans show the monthly allowance, one-shot plans show the
// one-time grant, Free shows the signup grant.
export function creditsLineFor(tier) {
  if (tier.id === 'free') return `${Number(tier.credits || 0).toLocaleString()} credits to start`;
  if (tier.creditResetEnabled && Number(tier.creditResetAmount) > 0) {
    return `${Number(tier.creditResetAmount).toLocaleString()} credits / month · auto-resets monthly`;
  }
  return `${Number(tier.credits || 0).toLocaleString()} credits · one-time for ${planDurationLabel(tier)}`;
}

// Data-driven card tag, precedence order (no hardcoded plan names — the
// tag must survive admin renames): free → highlight → student-only →
// monthly-reset → long duration → one-time.
export function eyebrowFor(tier) {
  if (tier.id === 'free') return 'Free forever';
  if (tier.highlight) return 'Most Popular';
  if (tier.studentOnly) return 'Students only';
  if (tier.creditResetEnabled) return 'Monthly credits';
  if (Number(tier.billingDurationDays || 0) >= 180) return 'Long-term value';
  return 'One-time credits';
}

// Align credit-count mentions in admin-authored plan copy (description /
// features) with the credits the plan actually grants. The headline
// number and the payment grant both read settings `prices[plan].credits`
// (PaymentModal planCredits), but description/features are free text
// seeded once — when the admin later edits credits (live 2026-12-26:
// Starter 2,000 → 2,500, price ৳60 → ৳90) the text goes stale and the
// card contradicts itself. Rewriting at display time fixes live copy
// without touching settings and can never drift again.
//
// Conservative on purpose: only a "<number> credits" / "<number> free
// credits" mention that opens the string or follows an em-dash / hyphen /
// colon is rewritten — that is the grant claim in every seeded plan
// ("2,000 credits for 1 month", "— 2,000 credits to get going",
// "50 free credits to start"). Mid-sentence mentions (a bonus, a per-run
// cost) are left exactly as the admin wrote them.
export function alignCreditCopy(text, credits) {
  const n = Number(credits);
  if (typeof text !== 'string' || !text || !Number.isFinite(n) || n <= 0) return text;
  const formatted = n.toLocaleString('en-US');
  return text.replace(
    /(^|[—–\-:]\s*)\d[\d,]*(\s+(?:free\s+)?credits\b)/gi,
    (m, prefix, suffix) => `${prefix}${formatted}${suffix}`,
  );
}

// The credit number a tier card headlines (mirrors PricingSection):
// monthly-reset plans headline the monthly allowance, everything else
// headlines the one-time grant. Copy aligns to this same number.
export function headlineCreditsFor(plan, isFree = false) {
  if (!isFree && plan?.creditResetEnabled && Number(plan?.creditResetAmount) > 0) {
    return Number(plan.creditResetAmount);
  }
  return Number(plan?.credits || 0);
}

// Shared tier-list builder (PLAN13 §4.1): Free first (from
// `normalizeFreePlan`), then the paid tiers the viewer may buy, in admin
// order. `cta` reproduces the old Pricing.jsx `labelFor` semantics:
// "Current plan" for the viewer's own plan, Free is "Get started" for
// guests and "Switch to Free" when logged in, otherwise the plan's own
// `cta` or `Choose <name>`. Everything comes from settings — no
// hardcoded plan names or prices.
export function buildPricingTiers({ prices, freePlan, isStudent = false, isAdmin = false, currentPlanId = null, loggedIn = false } = {}) {
  const free = normalizeFreePlan(freePlan);
  const labelFor = (planId, defaultLabel) => (currentPlanId === planId ? 'Current plan' : defaultLabel);
  const tiers = [
    {
      id: 'free',
      name: free.name,
      price: 0,
      currency: 'BDT',
      credits: free.credits,
      perMonth: false,
      billingType: 'lifetime',
      billingDurationDays: 0,
      expiryDays: 0,
      creditResetEnabled: free.creditResetEnabled,
      creditResetAmount: free.creditResetAmount,
      creditResetStrategy: free.creditResetStrategy,
      studentOnly: false,
      active: true,
      highlight: false,
      includedApi: free.includedApi,
      icon: free.icon,
      blurb: alignCreditCopy(free.description, headlineCreditsFor(free, true)),
      features: free.features.map((f) => alignCreditCopy(f, headlineCreditsFor(free, true))),
      cta: labelFor('free', loggedIn ? 'Switch to Free' : 'Get started'),
    },
  ];
  for (const [id, plan] of visiblePriceEntries(prices, undefined, { isStudent, isAdmin })) {
    tiers.push({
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
      includedApi: plan.includedApi,
      icon: plan.icon,
      blurb: alignCreditCopy(plan.description, headlineCreditsFor(plan)),
      features: plan.features.map((f) => alignCreditCopy(f, headlineCreditsFor(plan))),
      cta: labelFor(id, plan.cta || `Choose ${plan.name}`),
    });
  }
  return tiers;
}

// Duration filter bar (PLAN14 fix 6): groups for the pill tabs above the
// pricing cards. Every paid tier lands in exactly one group; Free has no
// duration and is always shown, so it is never a tab. The Student tier is
// 730 days but belongs to Special, not long-term — studentOnly takes
// precedence over the day count. "3–6 Months" is deliberate: Growth is
// 3 months and Scale 6 is 6 months, so a "3–5" label would leave Scale 6
// homeless. Badges: POPULAR on Monthly (entry group), BEST VALUE on
// 12–24 Months (lowest cost per credit); `badgeTone` drives the badge
// pill colour (amber for BEST VALUE, green-tinted for POPULAR).
export const PRICING_FILTER_GROUPS = [
  { id: 'monthly', label: 'Monthly', sub: '1 month', badge: 'POPULAR', badgeTone: 'popular' },
  { id: 'mid', label: '3–6 Months', sub: '3 – 6 months', badge: null, badgeTone: null },
  { id: 'long', label: '12–24 Months', sub: '12 – 24 months', badge: 'BEST VALUE', badgeTone: 'best' },
  { id: 'student', label: 'Special for Student', sub: '2 years + course', badge: null, badgeTone: null },
];

export function tierFilterGroup(tier) {
  if (!tier || tier.id === 'free') return 'free';
  if (tier.studentOnly) return 'student';
  const days = Number(tier.billingDurationDays ?? tier.expiryDays ?? 0) || 0;
  if (days <= 31) return 'monthly';
  if (days <= 180) return 'mid';
  return 'long';
}

// Free always + paid tiers whose group matches. Never an empty grid:
// Free is shown for every tab.
export function filterTiersByGroup(tiers, groupId) {
  return (tiers || []).filter((t) => t.id === 'free' || tierFilterGroup(t) === groupId);
}

// Tabs derived from the tiers actually passed in, in group order — since
// buildPricingTiers already hides the Student tier from non-students and
// guests, the Student tab only exists for students + admins.
export function visibleFilterGroups(tiers) {
  const present = new Set((tiers || []).map((t) => tierFilterGroup(t)));
  return PRICING_FILTER_GROUPS.filter((g) => present.has(g.id));
}

export function getActivePlanIds(prices, defaults) {
  return filterActiveTiers(prices, defaults).map(([id]) => id);
}

// Slug validation for plan IDs typed in the admin "add plan" flow.
// Plan IDs are persisted as Firestore keys and referenced by
// `userDoc.plan`, so we restrict them to a tight character set.
export function isValidPlanId(id) {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(id);
}
