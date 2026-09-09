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

export function getActivePlanIds(prices, defaults) {
  return filterActiveTiers(prices, defaults).map(([id]) => id);
}

// Slug validation for plan IDs typed in the admin "add plan" flow.
// Plan IDs are persisted as Firestore keys and referenced by
// `userDoc.plan`, so we restrict them to a tight character set.
export function isValidPlanId(id) {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(id);
}
