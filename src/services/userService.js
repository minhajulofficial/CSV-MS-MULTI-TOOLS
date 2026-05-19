import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  deleteDoc,
  serverTimestamp,
  increment,
  onSnapshot,
  deleteField,
} from 'firebase/firestore';
import { db } from '../firebase/config';

export const ADMIN_EMAIL = 'minhajulofficial.bd@gmail.com';
export const DEFAULT_NEW_USER_CREDITS = 50;
export const DEFAULT_GENERATION_COST = 1;

// Canonical list of tool keys used everywhere (admin panel, gating hook,
// Topbar dropdown). Keep in sync with src/pages/Tool*.jsx routes.
export const TOOL_KEYS = ['generator', 'upscaler', 'bgRemover', 'converter', 'bento', 'palette', 'ascii', 'vectorizer', 'analyzer', 'imageGen', 'videoGen'];

export const TOOL_META = {
  generator:  { label: 'Metadata Generator',         route: '/' },
  upscaler:   { label: 'Image Upscaler',             route: '/tools/upscaler' },
  bgRemover:  { label: 'Background Remover',         route: '/tools/bg-remover' },
  converter:  { label: 'File Converter',             route: '/tools/converter' },
  bento:      { label: 'Bento Builder',              route: '/tools/bento' },
  palette:    { label: 'Color Palette',              route: '/tools/palette' },
  ascii:      { label: 'ASCII Vision',               route: '/tools/ascii' },
  vectorizer: { label: 'B&W Silhouette Vectorizer',  route: '/tools/vectorizer' },
  analyzer:   { label: 'Microstock Analyzer',        route: '/tools/analyzer' },
  imageGen:   { label: 'AI Image Generator',         route: '/tools/image-gen' },
  videoGen:   { label: 'AI Video Generator',         route: '/tools/video-gen' },
};

// Default per-tool gating. accessLevel = 'free' | 'premium' | 'disabled'.
// cost is credits charged per successful run (0 = unlimited / free of charge).
// requireLogin gates the tool behind authentication regardless of cost; admin
// can flip individual tools to public if they ever want to expose one.
// uploadLimit is the maximum number of files allowed in the tool's batch
// queue per session (0 = unlimited). Only the tools listed in
// TOOLS_WITH_UPLOAD_LIMIT actually surface this in the admin UI — single-file
// tools (palette, ascii, bento, analyzer…) ignore it.
// Admin can override every value live from the admin panel.
export const DEFAULT_TOOLS = {
  generator: { enabled: true, accessLevel: 'free',    cost: 1, requireLogin: true,  uploadLimit: 100 },
  upscaler:  { enabled: true, accessLevel: 'free',    cost: 1, requireLogin: true,  uploadLimit: 20  },
  bgRemover: { enabled: true, accessLevel: 'free',    cost: 1, requireLogin: true,  uploadLimit: 20  },
  converter: { enabled: true, accessLevel: 'free',    cost: 0, requireLogin: true,  uploadLimit: 30  },
  bento:      { enabled: false, accessLevel: 'free',    cost: 0, requireLogin: true },
  palette:    { enabled: true, accessLevel: 'free',    cost: 0, requireLogin: true },
  ascii:      { enabled: true, accessLevel: 'free',    cost: 0, requireLogin: true },
  vectorizer: { enabled: true, accessLevel: 'free',    cost: 0, requireLogin: true,  uploadLimit: 20  },
  analyzer:   { enabled: true, accessLevel: 'free',    cost: 0, requireLogin: false },
  imageGen:   { enabled: true, accessLevel: 'free',    cost: 1, requireLogin: true },
  videoGen:   { enabled: true, accessLevel: 'free',    cost: 25, requireLogin: true },
};

// Tools that have a batch / multi-file upload queue. Admin can edit
// `uploadLimit` for these from the Tools & Credits tab. Other tools
// either accept a single file or don't take an upload at all.
export const TOOLS_WITH_UPLOAD_LIMIT = ['generator', 'upscaler', 'bgRemover', 'converter', 'vectorizer'];

/**
 * Effective upload limit for a tool. Returns `Infinity` when admin has
 * configured 0 / blank / negative ("unlimited"). Falls back to the
 * DEFAULT_TOOLS value when the saved settings doc doesn't have one.
 */
export function getToolUploadLimit(settings, toolKey) {
  const def = DEFAULT_TOOLS[toolKey];
  const fallback = def && Number.isFinite(def.uploadLimit) ? def.uploadLimit : Infinity;
  const raw = settings?.tools?.[toolKey]?.uploadLimit;
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return Infinity;
  return Math.floor(n);
}

// Daily/monthly credit top-ups. mode='off' disables auto-reset entirely.
// Free vs premium amounts let the admin give paid users a bigger refill.
export const DEFAULT_CREDIT_RESET = {
  mode: 'monthly',     // 'off' | 'daily' | 'monthly'
  freeAmount: 50,      // credits topped up to per cycle for plan='free'
  premiumAmount: 1000, // credits topped up to per cycle for paid plans
  // When true, top-up *adds* the amount; when false, it sets the balance to
  // the amount (capped). 'set' is the typical "monthly allowance" model.
  strategy: 'set',     // 'set' | 'add'
};

export function isAdmin(user) {
  return !!user && user.email === ADMIN_EMAIL;
}

// True when the user is on a paid plan (or is the admin). Used by the
// upscaler tool to gate premium-only models — admin counts as premium
// so they can preview the locked options.
export function isPremium(userOrDoc) {
  if (!userOrDoc) return false;
  if (userOrDoc.email === ADMIN_EMAIL) return true;
  const plan = userOrDoc.plan;
  if (typeof plan === 'string' && plan.toLowerCase() !== 'free') return true;
  return false;
}

export async function ensureUserDoc(user) {
  if (!user) return null;
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  const settings = await getAppSettings();
  if (!snap.exists()) {
    const initialCredits = settings.defaultCredits ?? DEFAULT_NEW_USER_CREDITS;
    const data = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'User'),
      photoURL: user.photoURL || '',
      plan: 'free',
      credits: initialCredits,
      creditsLifetime: initialCredits,
      creditsUsed: 0,
      generations: 0,
      blocked: false,
      lastCreditResetAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, data);
    return data;
  }
  const data = snap.data();
  const patch = {};
  if (data.credits === undefined) patch.credits = DEFAULT_NEW_USER_CREDITS;
  if (data.creditsLifetime === undefined) patch.creditsLifetime = patch.credits ?? DEFAULT_NEW_USER_CREDITS;
  if (data.creditsUsed === undefined) patch.creditsUsed = 0;
  if (data.generations === undefined) patch.generations = 0;
  if (data.plan === undefined) patch.plan = 'free';
  if (data.blocked === undefined) patch.blocked = false;

  // Apply the configured daily/monthly credit reset if it's due. This is
  // *client-driven* because the project doesn't run Cloud Functions —
  // every signed-in user's browser will check on session start. It's
  // idempotent (records lastCreditResetAt) so two tabs racing won't
  // double-credit.
  const resetPatch = computeCreditResetPatch(data, settings?.creditReset);
  Object.assign(patch, resetPatch);

  if (Object.keys(patch).length) {
    patch.updatedAt = serverTimestamp();
    await updateDoc(ref, patch);
    // Strip serverTimestamp() sentinels from the in-memory copy we
    // return to callers — they aren't real values until Firestore writes.
    const echo = { ...data, ...patch };
    if (resetPatch.lastCreditResetAt) echo.lastCreditResetAt = new Date();
    return echo;
  }
  return data;
}

/**
 * Decide whether the user's credit balance should be topped up based on the
 * configured reset policy and the time of their last reset. Returns a
 * patch object suitable for `updateDoc` (possibly empty).
 */
export function computeCreditResetPatch(user, policy) {
  if (!user || !policy || policy.mode === 'off') return {};
  const now = new Date();
  const last = toDateOrNull(user.lastCreditResetAt) || toDateOrNull(user.createdAt) || now;
  const isDue = (() => {
    if (policy.mode === 'daily') {
      // Different UTC date or simply >= 24 h since last reset, whichever
      // is more generous.
      const oneDayMs = 24 * 60 * 60 * 1000;
      return now - last >= oneDayMs || now.toISOString().slice(0, 10) !== last.toISOString().slice(0, 10);
    }
    if (policy.mode === 'monthly') {
      // First of a new calendar month or >=30 days since last reset.
      return now.getUTCFullYear() !== last.getUTCFullYear()
          || now.getUTCMonth() !== last.getUTCMonth();
    }
    return false;
  })();
  if (!isDue) return {};
  const isPremium = user.plan && user.plan !== 'free';
  const amount = Number(isPremium ? policy.premiumAmount : policy.freeAmount) || 0;
  if (amount <= 0) return { lastCreditResetAt: serverTimestamp() };
  const currentBalance = Number(user.credits) || 0;
  if (policy.strategy === 'add') {
    return {
      credits: currentBalance + amount,
      lastCreditResetAt: serverTimestamp(),
    };
  }
  // 'set' strategy — top up to amount (don't drain users who already have more).
  return {
    credits: Math.max(currentBalance, amount),
    lastCreditResetAt: serverTimestamp(),
  };
}

function toDateOrNull(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value.toDate === 'function') {
    try { return value.toDate(); } catch { return null; }
  }
  if (typeof value === 'number') return new Date(value);
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export async function getUserDoc(uid) {
  if (!uid) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

/**
 * Subscribe to a user document and receive live updates when fields change
 * (e.g. credits granted by an admin or consumed by a generation).
 * Returns the Firestore unsubscribe function.
 */
export function subscribeToUserDoc(uid, callback) {
  if (!uid) {
    callback(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => callback(snap.exists() ? snap.data() : null),
    () => callback(null)
  );
}

export async function updateUserProfile(uid, patch) {
  await updateDoc(doc(db, 'users', uid), { ...patch, updatedAt: serverTimestamp() });
}

export async function consumeCredits(uid, amount = DEFAULT_GENERATION_COST) {
  const ref = doc(db, 'users', uid);
  await updateDoc(ref, {
    credits: increment(-amount),
    creditsUsed: increment(amount),
    generations: increment(1),
    updatedAt: serverTimestamp(),
  });
}

export async function grantCredits(uid, amount) {
  const ref = doc(db, 'users', uid);
  await updateDoc(ref, {
    credits: increment(amount),
    creditsLifetime: increment(Math.max(0, amount)),
    updatedAt: serverTimestamp(),
  });
}

export async function setUserCredits(uid, credits) {
  await updateDoc(doc(db, 'users', uid), {
    credits: Number(credits) || 0,
    updatedAt: serverTimestamp(),
  });
}

export async function setUserPlan(uid, plan) {
  await updateDoc(doc(db, 'users', uid), { plan, updatedAt: serverTimestamp() });
}

export async function setUserBlocked(uid, blocked) {
  await updateDoc(doc(db, 'users', uid), { blocked: !!blocked, updatedAt: serverTimestamp() });
}

// Admin-only: free-form note attached to a user (e.g. "lifetime", "my
// student", "refunded"). Stored on the user doc — visible to the user
// reading their own doc, but only writeable by admin per Firestore
// rules (admin's bypass).
export async function setUserNote(uid, note) {
  await updateDoc(doc(db, 'users', uid), {
    adminNote: String(note || ''),
    updatedAt: serverTimestamp(),
  });
}

// Admin-only: category tag for grouping users (e.g. "vip", "agency",
// "student"). Free-form short string.
export async function setUserCategory(uid, category) {
  await updateDoc(doc(db, 'users', uid), {
    category: String(category || ''),
    updatedAt: serverTimestamp(),
  });
}

// Admin-only: provision an API key for a specific user. The key lives
// on the user's doc as `adminApiKeys[provider]`. The user's browser
// will read it (since users can read their own doc) and use it for
// generation, but the API Keys modal won't expose the value — just a
// "Provided by admin" badge.
export async function setUserAdminApiKey(uid, provider, keyValue) {
  if (!provider) throw new Error('provider is required');
  const ref = doc(db, 'users', uid);
  if (!keyValue) {
    // Empty value → remove the entry.
    const snap = await getDoc(ref);
    const existing = snap.exists() ? (snap.data().adminApiKeys || {}) : {};
    const { [provider]: _removed, ...rest } = existing;
    await updateDoc(ref, {
      adminApiKeys: rest,
      updatedAt: serverTimestamp(),
    });
    return;
  }
  // Use a path-style update so we don't clobber other providers.
  await updateDoc(ref, {
    [`adminApiKeys.${provider}`]: String(keyValue).trim(),
    updatedAt: serverTimestamp(),
  });
}

export async function removeUserAdminApiKey(uid, provider) {
  return setUserAdminApiKey(uid, provider, '');
}

// Admin-only: a short message attached to an admin-provisioned key. The
// user sees this in their API Keys modal next to the "Admin-provided"
// badge. Useful for things like "Validity: 30 days", "Premium account —
// don't share", etc. Stored as adminApiKeyNotes[provider] on the user doc.
export async function setUserAdminApiKeyNote(uid, provider, note) {
  if (!provider) throw new Error('provider is required');
  const ref = doc(db, 'users', uid);
  const trimmed = String(note || '').slice(0, 280);
  if (!trimmed) {
    const snap = await getDoc(ref);
    const existing = snap.exists() ? (snap.data().adminApiKeyNotes || {}) : {};
    const { [provider]: _removed, ...rest } = existing;
    await updateDoc(ref, {
      adminApiKeyNotes: rest,
      updatedAt: serverTimestamp(),
    });
    return;
  }
  await updateDoc(ref, {
    [`adminApiKeyNotes.${provider}`]: trimmed,
    updatedAt: serverTimestamp(),
  });
}

// User-side Replicate BYOK. Stored on the user's own doc as
// `replicateToken` so the value travels with their account across
// devices. When set, the AI Image Generator and AI Video Generator
// proxies forward it as `Authorization: Token <user-token>` instead
// of the admin token, and the UI charges 0 credits for those runs
// (because the cost lands on the user's own Replicate account).
export async function setUserReplicateToken(uid, token) {
  if (!uid) throw new Error('uid is required');
  const trimmed = String(token || '').trim();
  await updateDoc(doc(db, 'users', uid), {
    replicateToken: trimmed,
    updatedAt: serverTimestamp(),
  });
}

export async function clearUserReplicateToken(uid) {
  return setUserReplicateToken(uid, '');
}

// Light shape check — Replicate's tokens currently start with `r8_`
// followed by ~40 base62 characters. We accept anything ≥ 16 chars
// here so the validator won't break if Replicate changes their
// format; the actual auth check happens at Replicate's side.
export function isPlausibleReplicateToken(token) {
  const t = String(token || '').trim();
  return t.length >= 16 && /^[A-Za-z0-9_-]+$/.test(t);
}

// User-side OpenAI BYOK. Same envelope as Replicate above, but stored
// under `openaiToken` so the AI Image Generator can route OpenAI
// (gpt-image-1) requests through the user's own account when present.
export async function setUserOpenAIToken(uid, token) {
  if (!uid) throw new Error('uid is required');
  const trimmed = String(token || '').trim();
  await updateDoc(doc(db, 'users', uid), {
    openaiToken: trimmed,
    updatedAt: serverTimestamp(),
  });
}

export async function clearUserOpenAIToken(uid) {
  return setUserOpenAIToken(uid, '');
}

// OpenAI keys today start with `sk-` (or `sk-proj-`) followed by ≥40
// chars; we accept anything ≥ 20 chars to avoid being too tight if
// OpenAI changes their format.
export function isPlausibleOpenAIToken(token) {
  const t = String(token || '').trim();
  return t.length >= 20 && /^[A-Za-z0-9_-]+$/.test(t);
}

// User-side Gemini (Google AI Studio) BYOK. Stored on `geminiToken`.
// The free tier covers ~250 image generations / day — more than
// enough for most users to never see a paid charge.
export async function setUserGeminiToken(uid, token) {
  if (!uid) throw new Error('uid is required');
  const trimmed = String(token || '').trim();
  await updateDoc(doc(db, 'users', uid), {
    geminiToken: trimmed,
    updatedAt: serverTimestamp(),
  });
}

export async function clearUserGeminiToken(uid) {
  return setUserGeminiToken(uid, '');
}

// Gemini AI Studio keys are typically 39 chars and start with `AIza`,
// but again we just check shape loosely — Google validates upstream.
export function isPlausibleGeminiToken(token) {
  const t = String(token || '').trim();
  return t.length >= 20 && /^[A-Za-z0-9_-]+$/.test(t);
}

export async function deleteUserDoc(uid) {
  await deleteDoc(doc(db, 'users', uid));
}

export async function listAllUsers() {
  const snap = await getDocs(collection(db, 'users'));
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  return out;
}

export async function recordHistory(uid, entry) {
  if (!uid) return;
  await addDoc(collection(db, 'users', uid, 'history'), {
    ...entry,
    createdAt: serverTimestamp(),
  });
}

export async function listHistory(uid, max = 100) {
  if (!uid) return [];
  const q = query(collection(db, 'users', uid, 'history'), orderBy('createdAt', 'desc'), limit(max));
  const snap = await getDocs(q);
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  return out;
}

export async function deleteHistoryEntry(uid, id) {
  await deleteDoc(doc(db, 'users', uid, 'history', id));
}

const SETTINGS_DOC = doc(db, 'settings', 'app');

export const DEFAULT_SETTINGS = {
  // Generation economics
  defaultCredits: DEFAULT_NEW_USER_CREDITS,
  generationCost: DEFAULT_GENERATION_COST,
  signupEnabled: true,
  maintenanceMode: false,
  announcement: '',

  // Sign-in method gating. When `passwordEnabled` is false the auth
  // modal hides the email + password form entirely and only the Google
  // sign-in button is shown. Google is always available; the admin can
  // flip email/password on or off without a deploy. Defaults to true so
  // upgrading from a version without this flag is a no-op.
  auth: {
    passwordEnabled: true,
  },

  // Per-tool gating (admin can flip free/premium/disabled and edit cost).
  tools: DEFAULT_TOOLS,

  // AI Image Generator. This site is Gemini-only by request — the
  // failover chain is a single entry pointing at the Google AI Studio
  // `gemini-2.5-flash-image` (Nano Banana) model. The proxy
  // still merges `settings/image_gen_models.list` into its allowlist,
  // so an admin can re-introduce other models later without a deploy.
  imageGen: {
    defaultModel: 'gemini:gemini-2.5-flash-image',
    autoFailover: true,
    maxBulkPrompts: 50,
    maxConcurrent: 3,
    failoverChain: [
      'gemini:gemini-2.5-flash-image',
    ],
  },

  // Per-provider on/off toggles for image generation. Admin toggles
  // these in `Admin → Upscaler & Premium APIs`. Replicate + OpenAI
  // are off by default since the picker no longer surfaces models
  // from those providers; flipping them on is a no-op until an admin
  // adds Replicate / OpenAI models back through
  // `settings/image_gen_models.list`. Gemini stays on as the default
  // image-gen provider.
  imageGenProviders: {
    replicate: false,
    openai: false,
    gemini: true,
  },

  // AI Video Generator (Replicate-backed). Same shape as `imageGen`
  // — `settings/video_gen_models.list` extends the proxy allowlist.
  // Video is much slower and pricier than image gen so the bulk cap
  // and concurrency are intentionally lower.
  videoGen: {
    defaultModel: 'minimax/hailuo-02',
    autoFailover: true,
    maxBulkPrompts: 10,
    maxConcurrent: 1,
    failoverChain: [
      'minimax/hailuo-02',
      'bytedance/seedance-1-lite',
    ],
  },

  // Per-provider on/off toggles for video generation. Video gen is
  // Replicate-only today, so this is a single switch — but kept as
  // an object so the schema scales when other providers (Veo direct,
  // Runway, etc.) get plugged in later.
  videoGenProviders: {
    replicate: true,
  },

  // Daily / monthly credit top-up policy.
  creditReset: DEFAULT_CREDIT_RESET,
  // Which AI providers are exposed to non-admin users in the API Keys
  // modal. Admin can flip them on/off here. Defaults to every provider
  // enabled — admin must explicitly disable any they don't trust /
  // don't want users adding keys for.
  aiProviders: {
    cloudflare: true,
    groq: true,
    gemini: true,
    mistral: true,
    openai: true,
    openrouter: true,
  },
  // Per-provider access tier. 'free' = visible to every signed-in user;
  // 'pro' = hidden from free-plan users (only starter / pro / business
  // plans see and can fall back to the provider). Defaults to 'free' so
  // upgrading from a single-tier deployment doesn't lock anyone out.
  providerAccess: {
    cloudflare: 'free',
    groq: 'free',
    gemini: 'free',
    mistral: 'free',
    openai: 'free',
    openrouter: 'free',
  },
  // Site-wide notice rendered at the top of the API Keys modal for every
  // user. Admin-editable plain text (multi-line). Empty string hides the
  // banner. Use it to communicate quota status, provider outages, terms
  // of admin-provided keys, etc.
  apiKeysNotice: '',
  // Free tier shown on /pricing, /credits and the Landing page teaser.
  // Not stored under `prices` because it isn't a payable plan — PaymentModal
  // and per-plan grants only iterate `prices`. Admin can still edit its
  // copy, features and icon from the Pricing editor.
  freePlan: {
    name: 'Free',
    credits: 50,
    description: 'Try every feature, no card required.',
    icon: 'sparkles',
    order: 0,
    features: [
      '50 free credits to start',
      'All 5 AI providers (Groq, Gemini, OpenAI, Mistral, OpenRouter)',
      'CSV export',
      'Image-to-prompt mode',
      'All microstock platforms',
    ],
  },
  // Payable plans. Keyed by free-form slug ID — used as `userDoc.plan` and
  // referenced by PaymentModal, grantCredits flows and the Pricing/Credits
  // pages. The plan ID is immutable once created (rename-safe: only the
  // display `name` is editable, otherwise existing users would lose their
  // plan). Admin manages the full list (add / remove / reorder / edit every
  // field) from the Pricing editor in the Settings tab.
  prices: {
    starter: {
      name: 'Starter',
      price: 9,
      credits: 500,
      perMonth: true,
      description: 'For active contributors uploading weekly.',
      highlight: false,
      icon: 'zap',
      order: 1,
      features: [
        '500 credits per month',
        'Priority generation queue',
        'All 5 AI providers',
        'CSV export & history',
        'Custom prompt templates',
        'Email support',
      ],
    },
    pro: {
      name: 'Pro',
      price: 29,
      credits: 2500,
      perMonth: true,
      description: 'Best for full-time microstock contributors.',
      highlight: true,
      icon: 'crown',
      order: 2,
      features: [
        '2,500 credits per month',
        'Highest priority queue',
        'All 5 AI providers',
        'Bulk processing (100+ files)',
        'Advanced platform optimization',
        'Custom keyword strategies',
        'Priority email support',
      ],
    },
    business: {
      name: 'Business',
      price: 99,
      credits: 12000,
      perMonth: true,
      description: 'High volume agencies and teams.',
      highlight: false,
      icon: 'building2',
      order: 3,
      features: [
        '12,000 credits per month',
        'Unlimited bulk processing',
        'Dedicated infrastructure',
        'API access (coming soon)',
        'Team seats (coming soon)',
        'SLA + priority support',
        'Onboarding assistance',
      ],
    },
  },

  // Branding
  brand: {
    name: 'CSV Tree',
    nameAccent: 'CSV',
    nameRest: 'TREE',
    tagline: 'AI Metadata Generator',
    description: 'AI-powered metadata generator for microstock contributors. Optimized titles, descriptions and keywords in seconds.',
    logoUrl: '',
    favicon: '',
  },

  // Header / Topbar
  header: {
    showPricingLink: true,
    showAboutLink: true,
    showContactLink: true,
    showStatusIcon: true,
    statusLabel: 'All systems healthy',
    showSourceIcon: true,
    sourceUrl: 'https://github.com/minhajulofficial/microstock-metadata-generator-ui',
    sourceLabel: 'View source',
  },

  // Footer
  footer: {
    blurb: 'The most advanced AI-powered metadata tool for microstock contributors.',
    copyright: 'CSV Tree',
    creditLine: 'Made by Minhajul Islam',
    showVersion: true,
    version: 'v3.1.0',
    socials: {
      twitter: 'https://twitter.com',
      instagram: 'https://instagram.com',
      youtube: 'https://youtube.com',
      facebook: '',
      linkedin: '',
    },
  },

  // Top banner slides — replaces the static gradient. Each slide can be a
  // promo, ad, or seasonal announcement.
  banners: [
    {
      id: 'default-1',
      title: 'Generate metadata in seconds',
      subtitle: 'Drop your asset, pick a platform, export CSV.',
      cta: 'Try it now',
      href: '/',
      imageUrl: '',
      gradient: 'from-green-500 via-emerald-500 to-cyan-500',
    },
  ],
  bannerAutoplayMs: 5000,

  // Generic in-page ad slots. Each slot can render: image+href, raw HTML
  // (for ad networks like AdSense), or a custom CTA card.
  adSlots: {
    'dashboard-mid': { enabled: false, type: 'image', imageUrl: '', href: '', html: '', label: 'Sponsored' },
    'dashboard-bottom': { enabled: false, type: 'image', imageUrl: '', href: '', html: '', label: 'Sponsored' },
    'sidebar-bottom': { enabled: false, type: 'image', imageUrl: '', href: '', html: '', label: 'Sponsored' },
    'pricing-top': { enabled: false, type: 'image', imageUrl: '', href: '', html: '', label: 'Sponsored' },
  },

  // Site-wide notifications shown in the bell popover (newest first).
  notifications: [],

  // Developer / about-the-creator popover.
  developer: {
    enabled: true,
    name: 'MD Minhajul Islam',
    role: 'Graphics Designer | Marketer',
    bio: "I'm a passionate Graphic Designer and Digital Marketer with a deep focus on creating impactful visual content for brands.",
    photoUrl: '',
    links: {
      website: '',
      github: 'https://github.com/minhajulofficial',
      twitter: '',
      instagram: '',
      linkedin: '',
      youtube: '',
      facebook: '',
      email: 'minhajulofficial.bd@gmail.com',
    },
  },

  // Post-generation success popup (Metadata / Prompt download share modal).
  // Admin can toggle it off entirely or edit every visible field. The
  // fields with `…Template` are interpolated with `{count}` at render time.
  successModal: {
    enabled: true,
    title: 'Metadata Generated!',
    promptTitle: 'Prompts Generated!',
    subtitleTemplate: 'Successfully generated {count} metadata sets.',
    promptSubtitleTemplate: 'Successfully generated {count} prompts.',
    shareUrl: '', // empty → falls back to window.location.origin
    shareText: 'I just generated metadata in seconds with CSV Tree — try it free:',
    showSocialShare: true,
    shareSectionTitle: 'Share with your network',
    showShareLink: true,
    shareLinkSectionTitle: 'Share CSV Tree',
    engageSectionTitle: 'More ways to engage',
    showWhatsApp: true,
    whatsappUrl: 'https://chat.whatsapp.com/',
    whatsappTitle: 'Join our WhatsApp Group',
    whatsappDescription: 'Get support, share tips, and connect with other users.',
    showDownload: true,
    downloadDescription: 'Export your generated content.',
    showDontShowAgain: true,
  },

  // In-app tutorial / guide center steps.
  tutorial: {
    enabled: true,
    title: 'Extraction Protocol',
    eyebrow: 'Guide Center',
    tip: 'Mastered by MINHAJUL ISLAM. Process multiple files simultaneously to maximize throughput and save energy.',
    steps: [
      { id: 1, icon: 'upload', title: 'Asset Intake', body: 'Upload source cluster files.' },
      { id: 2, icon: 'shield', title: 'Configure', body: 'Pick the target microstock platform and tune the metadata sliders to your taste.' },
      { id: 3, icon: 'sparkles', title: 'Generate', body: 'Hit Generate. Export the CSV. Upload to your stock platform. Done.' },
    ],
  },

  // Payment configuration. The receiver number defaults to the admin's
  // personal mobile money number; everything is admin-editable.
  payments: {
    enabled: true,
    currency: 'BDT',
    fxRate: 110, // 1 USD = 110 BDT (admin-editable)
    instructions: "Send money to the number below using bKash 'Send Money' or Nagad 'Send Money'. Then submit the TRX ID below — the admin will activate your plan within a few hours.",
    methods: {
      bkash: {
        enabled: true,
        type: 'send-money',
        number: '01537373511',
        label: 'bKash',
      },
      nagad: {
        enabled: true,
        type: 'send-money',
        number: '01537373511',
        label: 'Nagad',
      },
      rocket: {
        enabled: false,
        type: 'send-money',
        number: '',
        label: 'Rocket',
      },
    },
  },

  // SEO defaults.
  seo: {
    keywords: 'AI metadata, microstock, AdobeStock keywords, Shutterstock metadata, image SEO, AI keywords, CSV export, bulk metadata generator',
    ogImage: '',
    twitterHandle: '',
  },

  // Legal / contact info shown on Privacy, Terms, Contact pages.
  legal: {
    contactEmail: 'minhajulofficial.bd@gmail.com',
    lastUpdated: 'May 2026',
  },

  // Site-wide raw <script> / <meta> snippets injected into the document
  // exactly once, no matter how many AdSlots are on the page. This is
  // where Adsterra Social Bar / Popunder, GTM, search-console
  // verification meta tags, etc. should go — they don't belong inside a
  // visible AdSlot. Anything pasted here is executed via DOM injection,
  // so <script src="..."></script> + inline scripts both work.
  globalScripts: {
    enabled: false,
    // Loaded into <head>. Use for verification meta tags and analytics
    // bootstrap (gtag, etc.).
    head: '',
    // Loaded at the end of <body>. Use for Adsterra Social Bar /
    // Popunder, AdSense pagead, and similar "load once, attaches
    // itself" scripts.
    body: '',
  },

  // Custom admin-managed pages (tutorials, events, offers, etc.).
  // 20 reusable slots — each is disabled by default. Admin enables,
  // sets a slug, fills in markdown, and the page is reachable at
  // `/p/<slug>`. URLs are NOT auto-injected anywhere on the site;
  // admins drop the `/p/<slug>` link wherever they want
  // (banner slider, notifications, footer, etc.).
  pages: {
    items: Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      enabled: false,
      slug: '',
      title: '',
      subtitle: '',
      bannerImage: '',
      body: '',
      noindex: false,
    })),
  },
};

export async function getAppSettings() {
  try {
    const snap = await getDoc(SETTINGS_DOC);
    if (!snap.exists()) return DEFAULT_SETTINGS;
    return mergeSettings(DEFAULT_SETTINGS, snap.data());
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Subscribe to live settings updates. Returns the unsubscribe fn. */
export function subscribeToAppSettings(callback) {
  return onSnapshot(
    SETTINGS_DOC,
    (snap) => callback(snap.exists() ? mergeSettings(DEFAULT_SETTINGS, snap.data()) : DEFAULT_SETTINGS),
    () => callback(DEFAULT_SETTINGS)
  );
}

export async function updateAppSettings(patch) {
  await setDoc(SETTINGS_DOC, { ...patch, updatedAt: serverTimestamp() }, { merge: true });
}

/**
 * Persist the full pricing draft, ensuring removed plan IDs are deleted
 * from Firestore (not just dropped from the patch).
 *
 * `setDoc({ merge: true })` recursively merges nested maps — so passing a
 * shorter `prices` object would silently keep the previously-saved plans.
 * Admin "Remove plan" actions therefore need this dedicated path: we
 * compute the set of previously-saved plan IDs that no longer appear in
 * the draft and rewrite them with `deleteField()` sentinels so Firestore
 * drops the keys server-side.
 *
 * `prevPlanIds` is the set of plan IDs as seen on the last-loaded snapshot
 * — typically `Object.keys(originalSettings.prices || {})`.
 */
export async function saveAppSettingsWithPricingDiff(patch, prevPlanIds = []) {
  const nextPlanIds = new Set(Object.keys(patch?.prices || {}));
  const removedPlanIds = (prevPlanIds || []).filter((id) => !nextPlanIds.has(id));
  const pricesPatch = { ...(patch?.prices || {}) };
  for (const id of removedPlanIds) {
    pricesPatch[id] = deleteField();
  }
  const finalPatch = { ...patch, prices: pricesPatch, updatedAt: serverTimestamp() };
  await setDoc(SETTINGS_DOC, finalPatch, { merge: true });
}

// ───── Tier-scoped admin API keys ─────
// Stored in a separate Firestore collection (`tier_api_keys/{tierId}`)
// rather than the public settings doc. Firestore rules gate read access
// per-tier so a user can only read keys for the tier their plan maps to,
// and only admin can write. Keys are silently injected into a user's
// generation pipeline via aiApi.setTierAdminKeys.
//
// We expose only two admin-managed tiers — 'free' and 'pro' — even
// though users have richer plan IDs (free / starter / pro / business).
// Any non-free plan maps to the 'pro' tier, so paid users share a single
// pool of admin-provisioned keys regardless of which paid plan they're on.
export const TIER_PLAN_IDS = ['free', 'pro'];

// Map a user `plan` value to the tier_api_keys doc ID that should be
// consulted for that user.  free → free; everything else → pro.
export function planToTier(plan) {
  return String(plan || 'free').toLowerCase() === 'free' ? 'free' : 'pro';
}

export async function getTierApiKeys(tier) {
  if (!TIER_PLAN_IDS.includes(tier)) return {};
  try {
    const snap = await getDoc(doc(db, 'tier_api_keys', tier));
    if (!snap.exists()) return {};
    const data = snap.data() || {};
    delete data.updatedAt;
    return data;
  } catch {
    return {};
  }
}

export async function getAllTierApiKeys() {
  // Admin-only — relies on Firestore rules to deny non-admin reads of
  // tiers the caller is not on. The admin panel uses this to render
  // the management UI.
  const out = {};
  await Promise.all(TIER_PLAN_IDS.map(async (tier) => {
    out[tier] = await getTierApiKeys(tier);
  }));
  return out;
}

export async function setTierApiKey(tier, provider, value) {
  if (!TIER_PLAN_IDS.includes(tier)) throw new Error('Invalid tier.');
  if (!provider) throw new Error('Provider is required.');
  const ref = doc(db, 'tier_api_keys', tier);
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    // Remove the field (Firestore wipes it from the document).
    await setDoc(ref, { [provider]: deleteField(), updatedAt: serverTimestamp() }, { merge: true });
  } else {
    await setDoc(ref, { [provider]: trimmed, updatedAt: serverTimestamp() }, { merge: true });
  }
}

export function subscribeToTierApiKeys(tier, callback) {
  const normalized = planToTier(tier);
  return onSnapshot(
    doc(db, 'tier_api_keys', normalized),
    (snap) => {
      const data = snap.exists() ? { ...(snap.data() || {}) } : {};
      delete data.updatedAt;
      callback(data);
    },
    () => callback({}),
  );
}

// Keys whose object value is treated as authoritative on the persisted
// snapshot: the saved data decides which sub-keys exist, defaults only
// fill in missing fields *inside* each sub-key. This is what keeps an
// admin-deleted plan from resurrecting on next page-load. Without the
// allow-list `mergeSettings` would re-add every default plan ID because
// it walks both objects' keys.
const SETTINGS_SAVED_AUTHORITATIVE_KEYS = new Set(['prices']);

/** Recursively merge defaults with the persisted snapshot. Plain objects only. */
function mergeSettings(defaults, override) {
  if (override == null) return defaults;
  if (typeof defaults !== 'object' || Array.isArray(defaults)) return override ?? defaults;
  if (typeof override !== 'object' || Array.isArray(override)) return override;
  const out = { ...defaults };
  for (const key of Object.keys(override)) {
    const a = defaults?.[key];
    const b = override[key];
    if (
      SETTINGS_SAVED_AUTHORITATIVE_KEYS.has(key) &&
      a && typeof a === 'object' && !Array.isArray(a) &&
      b && typeof b === 'object' && !Array.isArray(b)
    ) {
      // Saved data drives the set of keys (so deletions stick). For each
      // surviving sub-key, recursive-merge with the matching default so
      // old short-shape entries pick up the new optional fields.
      const merged = {};
      for (const subKey of Object.keys(b)) {
        const subDefault = a?.[subKey];
        const subValue = b[subKey];
        if (
          subDefault && typeof subDefault === 'object' && !Array.isArray(subDefault) &&
          subValue && typeof subValue === 'object' && !Array.isArray(subValue)
        ) {
          merged[subKey] = mergeSettings(subDefault, subValue);
        } else {
          merged[subKey] = subValue;
        }
      }
      out[key] = merged;
    } else if (a && typeof a === 'object' && !Array.isArray(a) && b && typeof b === 'object' && !Array.isArray(b)) {
      out[key] = mergeSettings(a, b);
    } else {
      out[key] = b;
    }
  }
  return out;
}

// ───── Admin Replicate token (privileged) ─────
//
// The image-gen proxy (`api/image-gen-proxy.js`) and video-gen proxy
// (`api/video-gen-proxy.js`) read their Replicate API token from
// `app_config/replicate.token`. Firestore rules deny non-admin
// read/write — only the admin email can touch this doc from the
// client. The proxies bypass rules via the Firebase Admin SDK on the
// server.

const REPLICATE_CONFIG_REF = doc(db, 'app_config', 'replicate');

export async function getAdminReplicateConfig() {
  try {
    const snap = await getDoc(REPLICATE_CONFIG_REF);
    if (!snap.exists()) return { token: '', updatedAt: null, updatedBy: '' };
    const data = snap.data() || {};
    return {
      token: typeof data.token === 'string' ? data.token : '',
      updatedAt: data.updatedAt || null,
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
    };
  } catch {
    return { token: '', updatedAt: null, updatedBy: '' };
  }
}

export async function setAdminReplicateToken(token, adminEmail = '') {
  const trimmed = String(token || '').trim();
  if (!trimmed) {
    // Empty value clears the token — service will return 503 next call.
    await setDoc(
      REPLICATE_CONFIG_REF,
      { token: deleteField(), updatedAt: serverTimestamp(), updatedBy: adminEmail || '' },
      { merge: true },
    );
    return;
  }
  if (!trimmed.startsWith('r8_')) {
    throw new Error('Replicate tokens start with `r8_…`. Double-check that you copied the right key.');
  }
  await setDoc(
    REPLICATE_CONFIG_REF,
    { token: trimmed, updatedAt: serverTimestamp(), updatedBy: adminEmail || '' },
    { merge: true },
  );
}

// Convenience wrapper used by the admin panel "remove token" button.
// Re-uses setAdminReplicateToken with an empty value so we go through
// the same write path (and the same audit fields get bumped).
export async function clearAdminReplicateToken(adminEmail = '') {
  return setAdminReplicateToken('', adminEmail);
}

// ───── Admin OpenAI + Gemini config (single token each, app-wide) ─────
//
// These mirror the Replicate admin token above. They live in
// `app_config/openai` and `app_config/gemini` and are read by the
// image-gen proxy when no user-supplied token is present.

const OPENAI_CONFIG_REF = doc(db, 'app_config', 'openai');
const GEMINI_CONFIG_REF = doc(db, 'app_config', 'gemini');

async function getProviderConfig(ref) {
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return { token: '', updatedAt: null, updatedBy: '' };
    const data = snap.data() || {};
    return {
      token: typeof data.token === 'string' ? data.token : '',
      updatedAt: data.updatedAt || null,
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
    };
  } catch {
    return { token: '', updatedAt: null, updatedBy: '' };
  }
}

async function setProviderToken(ref, token, adminEmail) {
  const trimmed = String(token || '').trim();
  if (!trimmed) {
    await setDoc(
      ref,
      { token: deleteField(), updatedAt: serverTimestamp(), updatedBy: adminEmail || '' },
      { merge: true },
    );
    return;
  }
  await setDoc(
    ref,
    { token: trimmed, updatedAt: serverTimestamp(), updatedBy: adminEmail || '' },
    { merge: true },
  );
}

export async function getAdminOpenAIConfig() {
  return getProviderConfig(OPENAI_CONFIG_REF);
}

export async function setAdminOpenAIToken(token, adminEmail = '') {
  const trimmed = String(token || '').trim();
  if (trimmed && !trimmed.startsWith('sk-')) {
    throw new Error('OpenAI tokens start with `sk-…`. Double-check that you copied the right key.');
  }
  return setProviderToken(OPENAI_CONFIG_REF, trimmed, adminEmail);
}

export async function clearAdminOpenAIToken(adminEmail = '') {
  return setAdminOpenAIToken('', adminEmail);
}

export async function getAdminGeminiConfig() {
  return getProviderConfig(GEMINI_CONFIG_REF);
}

export async function setAdminGeminiToken(token, adminEmail = '') {
  const trimmed = String(token || '').trim();
  if (trimmed && !trimmed.startsWith('AIza')) {
    throw new Error('Gemini AI Studio keys start with `AIza…`. Double-check that you copied the right key.');
  }
  return setProviderToken(GEMINI_CONFIG_REF, trimmed, adminEmail);
}

export async function clearAdminGeminiToken(adminEmail = '') {
  return setAdminGeminiToken('', adminEmail);
}

// ───── Payment requests ─────
export async function submitPaymentRequest(payload) {
  const ref = await addDoc(collection(db, 'payment_requests'), {
    ...payload,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function listPaymentRequests(max = 200) {
  const q = query(collection(db, 'payment_requests'), orderBy('createdAt', 'desc'), limit(max));
  const snap = await getDocs(q);
  const out = [];
  snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
  return out;
}

export async function listMyPaymentRequests(uid, max = 50) {
  if (!uid) return [];
  const q = query(collection(db, 'payment_requests'), orderBy('createdAt', 'desc'), limit(max));
  const snap = await getDocs(q);
  const out = [];
  snap.forEach((d) => {
    const data = d.data();
    if (data.uid === uid) out.push({ id: d.id, ...data });
  });
  return out;
}

export async function updatePaymentRequest(id, patch) {
  await updateDoc(doc(db, 'payment_requests', id), { ...patch, updatedAt: serverTimestamp() });
}

export async function deletePaymentRequest(id) {
  await deleteDoc(doc(db, 'payment_requests', id));
}
