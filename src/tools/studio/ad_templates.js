// Business Ad pack for Video Maker — 16 Bangla business-ad templates.
//
// Every template is original copy/design (canvas vector + the user's own
// product/logo images). The kinetic headline reuses Video Maker's existing
// word-animation engine: makeAdTemplates(H) receives videomaker.js helpers
// (layout/words/text/pill/card/star/…) so preview and export stay
// frame-identical with the rest of the tool. Words are split on whitespace
// only — Bangla conjuncts (ক্ষ, স্ত্র, ঙ্গ…) and vowel signs stay inside one
// word token, so shaping is never broken by the animation.
//
// AI ad copy: aiAdCopy() takes an injected runner (videomaker.js lazy-loads
// the site AI router, runVisionAi, on click). No credit charging is added
// here — pricing for this pack is still a pending product decision.

export const AD_CATEGORY = 'Business Ad';
export const AD_ANIMATIONS = ['zoom-pop', 'slide', 'bounce', 'spotlight'];

// ── pure helpers (unit-tested) ────────────────────────────────────────────
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export function parsePrice(v) {
  const s = String(v ?? '').replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d))).replace(/[^0-9.]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
// Old → new price badge logic. Returns null when there is no real discount.
export function priceBadge(oldPrice, newPrice) {
  const o = parsePrice(oldPrice); const n = parsePrice(newPrice);
  if (!o || !n || n >= o) return null;
  const pct = Math.round((1 - n / o) * 100);
  if (pct < 1) return null;
  const pctBn = String(pct).replace(/[0-9]/g, (d) => BN_DIGITS[+d]);
  return { pct, label: `${pctBn}% ছাড়`, saved: o - n };
}
// Whitespace-only split: a Bangla word (with conjuncts / matras / ZWJ) is
// always one token, so per-word animation cannot split a grapheme cluster.
export function splitWords(s) {
  return String(s || '').split(/\s+/).map((w) => w.trim()).filter(Boolean);
}

export function fallbackAdCopy(product, price) {
  const p = String(product || 'আমাদের পণ্য').trim() || 'আমাদের পণ্য';
  const pr = String(price || '').trim();
  const priceBit = pr ? ` মাত্র ${pr} টাকায়` : '';
  return [
    { headline: `${p} এখন অফারে!`, hook: `সীমিত সময়ের জন্য${priceBit} — স্টক শেষ হওয়ার আগেই নিন`, cta: 'অর্ডার করুন' },
    { headline: `খুঁজছেন ${p}?`, hook: 'ভালো মান, সাশ্রয়ী দাম — ঘরে বসেই অর্ডার করুন', cta: 'ইনবক্স করুন' },
    { headline: 'আজই অর্ডার করুন!', hook: `${p}${priceBit} — সারাদেশে ক্যাশ অন ডেলিভারি`, cta: 'অর্ডার করুন' },
  ];
}

function cleanOption(o) {
  if (!o || typeof o !== 'object') return null;
  const headline = String(o.headline || o.title || '').trim().slice(0, 80);
  const hook = String(o.hook || o.sub || o.tagline || '').trim().slice(0, 140);
  const cta = String(o.cta || '').trim().slice(0, 40);
  if (!headline || !hook) return null;
  return { headline, hook, cta: cta || 'অর্ডার করুন' };
}
// Parse the AI reply into exactly 3 options. Malformed / empty / short
// replies are padded (or fully replaced) with deterministic fallback copy,
// so the UI always has something usable to show.
export function parseAdCopy(text, product, price) {
  const fallback = fallbackAdCopy(product, price);
  let parsed = null;
  try {
    const s = String(text || '').replace(/```json|```/g, '');
    const a = Math.min(...['{', '['].map((ch) => { const i = s.indexOf(ch); return i < 0 ? Infinity : i; }));
    const b = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
    if (Number.isFinite(a) && b > a) parsed = JSON.parse(s.slice(a, b + 1));
  } catch { parsed = null; }
  const raw = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.options) ? parsed.options : []);
  const options = raw.map(cleanOption).filter(Boolean).slice(0, 3);
  const source = options.length === 3 ? 'ai' : options.length ? 'mixed' : 'fallback';
  while (options.length < 3) options.push(fallback[options.length]);
  return { options, source };
}

export function buildAdCopyPrompt({ product, price, templateName } = {}) {
  return `তুমি বাংলাদেশের ছোট ব্যবসার জন্য ফেসবুক/রিলস বিজ্ঞাপনের কপি লেখক।
পণ্য/সেবা: "${String(product || '').trim()}"
দাম: "${String(price || '').trim() || 'উল্লেখ নেই'}"
বিজ্ঞাপনের ধরন: ${String(templateName || 'সাধারণ ব্যবসায়িক বিজ্ঞাপন')}
ঠিক ৩টি বিকল্প লেখো। প্রতিটিতে headline (সর্বোচ্চ ৬ শব্দ, চোখে পড়ার মতো), hook (সর্বোচ্চ ১২ শব্দ, উপকারিতা/অফার), cta (২-৩ শব্দ, যেমন "অর্ডার করুন" / "ইনবক্স করুন")।
সব লেখা বাংলা হরফে, সহজ ও বিশ্বাসযোগ্য ভাষায়। মিথ্যা দাবি, অতিরঞ্জিত প্রতিশ্রুতি বা অন্য ব্র্যান্ডের নাম ব্যবহার করবে না। দাম দেওয়া থাকলে অন্তত একটিতে দাম উল্লেখ করো।
শুধু JSON ফেরত দাও, অন্য কিছু নয়:
{"options":[{"headline":"...","hook":"...","cta":"..."},{"headline":"...","hook":"...","cta":"..."},{"headline":"...","hook":"...","cta":"..."}]}`;
}

// runAi(prompt) → string | { text }. Never throws and never hangs: on
// timeout / provider failure / malformed reply the caller still gets 3
// usable options (fallback copy) plus a Bangla note to show the user.
export async function aiAdCopy({ product, price, templateName, runAi, timeoutMs = 45000 } = {}) {
  const p = String(product || '').trim();
  if (!p) return { options: fallbackAdCopy(product, price), source: 'fallback', error: 'আগে পণ্য/সেবার নাম লিখুন।' };
  if (typeof runAi !== 'function') return { options: fallbackAdCopy(p, price), source: 'fallback', error: 'AI এখন পাওয়া যাচ্ছে না — তৈরি লেখা দেওয়া হলো।' };
  let timer = null;
  try {
    const out = await Promise.race([
      Promise.resolve().then(() => runAi(buildAdCopyPrompt({ product: p, price, templateName }))),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs); }),
    ]);
    const text = typeof out === 'string' ? out : (out && out.text) || '';
    const { options, source } = parseAdCopy(text, p, price);
    return { options, source, error: source === 'fallback' ? 'AI-এর উত্তর বোঝা যায়নি — তৈরি লেখা দেওয়া হলো।' : null };
  } catch (e) {
    const timedOut = e && e.message === 'timeout';
    return {
      options: fallbackAdCopy(p, price),
      source: 'fallback',
      error: timedOut
        ? 'AI উত্তর দিতে দেরি করছে — তৈরি লেখা দেওয়া হলো, চাইলে আবার চেষ্টা করুন।'
        : 'AI এখন উত্তর দিতে পারছে না (কী/কোটা দেখুন) — তৈরি লেখা দেওয়া হলো।',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ── template definitions ──────────────────────────────────────────────────
// anim: kinetic headline variant · theme/font/particles: preset applied on
// select · motif: subtle original vector decoration · defaults: Bangla
// example copy so every template opens ready to export.
export const AD_DEFS = [
  { id: 'adEid', name: 'ঈদ অফার', icon: '🌙', anim: 'zoom-pop', theme: 'Emerald', font: 'Baloo Da 2', particles: 'stars', motif: 'crescent',
    desc: 'ঈদের কেনাকাটায় ছাড় — চাঁদ-তারা সাজ, দামের ব্যাজ আর অর্ডার বাটন।',
    d: { headline: 'ঈদ অফার চলছে!', hook: 'সব পোশাকে বিশেষ ছাড়', badge: 'ঈদ স্পেশাল', old: '৳২,৪৯৯', price: '৳১,৪৯৯', cta: 'অর্ডার করুন', shop: 'আপনার দোকান', stars: 5 } },
  { id: 'adPuja', name: 'পূজা অফার', icon: '🪔', anim: 'bounce', theme: 'Sunset', font: 'Baloo Da 2', particles: 'bokeh', motif: 'lights',
    desc: 'শারদীয় উৎসবের অফার — প্রদীপের আলোর সাজে নতুন কালেকশন।',
    d: { headline: 'পূজার নতুন কালেকশন!', hook: 'উৎসবের সাজে সেরা ছাড়', badge: 'পূজা অফার', old: '৳৩,৯৯৯', price: '৳২,৪৯৯', cta: 'ইনবক্স করুন', shop: 'আপনার দোকান', stars: 5 } },
  { id: 'adFlash', name: 'ফ্ল্যাশ সেল', icon: '⚡', anim: 'spotlight', theme: 'Neon', font: 'Hind Siliguri', particles: 'confetti', motif: 'bolt',
    desc: 'অল্প সময়ের ঝড়ো অফার — শব্দে শব্দে আলো জ্বলে ওঠে।',
    d: { headline: 'ফ্ল্যাশ সেল! আজই শেষ', hook: 'মাত্র কয়েক ঘণ্টার জন্য', badge: 'ঝড়ো অফার', old: '৳১,৯৯৯', price: '৳৯৯৯', cta: 'অর্ডার করুন', shop: 'আপনার দোকান', stars: 4.5 } },
  { id: 'adRestaurant', name: 'রেস্টুরেন্ট ডিল', icon: '🍽️', anim: 'slide', theme: 'Gold', font: 'Hind Siliguri', particles: 'bokeh', motif: 'rings',
    desc: 'খাবারের কম্বো ডিল — ছবি, দাম আর হোম ডেলিভারির ডাক।',
    d: { headline: 'আজকের স্পেশাল কম্বো!', hook: 'দুজনের খাবার এক দামে', badge: 'কম্বো ডিল', old: '৳৮৯৯', price: '৳৫৯৯', cta: 'অর্ডার করুন', shop: 'আপনার রেস্টুরেন্ট', stars: 5 } },
  { id: 'adCoaching', name: 'কোচিং ভর্তি', icon: '🎓', anim: 'zoom-pop', theme: 'Ocean', font: 'Hind Siliguri', particles: 'none', motif: 'dots',
    desc: 'ভর্তি চলছে — ব্যাচ, ছাড় আর আসন সীমিত বার্তা।',
    d: { headline: 'নতুন ব্যাচে ভর্তি চলছে!', hook: 'আসন সীমিত, আজই বুক করুন', badge: 'ভর্তি অফার', old: '৳৫,০০০', price: '৳৩,৫০০', cta: 'ইনবক্স করুন', shop: 'আপনার কোচিং', stars: 5 } },
  { id: 'adClothing', name: 'পোশাক নতুন কালেকশন', icon: '👗', anim: 'slide', theme: 'Candy', font: 'Baloo Da 2', particles: 'bokeh', motif: 'sparkle',
    desc: 'নতুন পোশাকের কালেকশন — ছবি বড়, দাম পরিষ্কার।',
    d: { headline: 'নতুন কালেকশন এসেছে!', hook: 'এই সিজনের সেরা ডিজাইন', badge: 'নতুন এসেছে', old: '৳২,৯৯৯', price: '৳১,৯৯৯', cta: 'অর্ডার করুন', shop: 'আপনার বুটিক', stars: 4.5 } },
  { id: 'adGadget', name: 'গ্যাজেট লঞ্চ', icon: '🎧', anim: 'spotlight', theme: 'Midnight', font: 'Hind Siliguri', particles: 'dust', motif: 'grid',
    desc: 'নতুন গ্যাজেটের লঞ্চ অফার — প্রি-অর্ডার আর ওয়ারেন্টি।',
    d: { headline: 'নতুন গ্যাজেট এসে গেছে!', hook: 'লঞ্চ অফারে বিশেষ দাম', badge: 'লঞ্চ অফার', old: '৳৪,৯৯৯', price: '৳৩,৪৯৯', cta: 'অর্ডার করুন', shop: 'আপনার গ্যাজেট শপ', stars: 5 } },
  { id: 'adGrocery', name: 'মুদি / হোম ডেলিভারি', icon: '🛒', anim: 'bounce', theme: 'Mint', font: 'Hind Siliguri', particles: 'none', motif: 'waves',
    desc: 'বাজারের জিনিস ঘরে পৌঁছে যাবে — ডেলিভারি ফ্রি বার্তাসহ।',
    d: { headline: 'বাজার এখন ঘরে বসেই!', hook: '৫০০ টাকার উপরে ডেলিভারি ফ্রি', badge: 'ডেলিভারি ফ্রি', old: '৳১,২০০', price: '৳৯৯৯', cta: 'অর্ডার করুন', shop: 'আপনার মুদি দোকান', stars: 4.5 } },
  { id: 'adBeauty', name: 'বিউটি পার্লার', icon: '💄', anim: 'slide', theme: 'Coral', font: 'Baloo Da 2', particles: 'hearts', motif: 'sparkle',
    desc: 'পার্লারের প্যাকেজ অফার — সাজের আগে বুকিংয়ের ডাক।',
    d: { headline: 'ব্রাইডাল প্যাকেজে ছাড়!', hook: 'আগে বুক করলেই বিশেষ দাম', badge: 'প্যাকেজ অফার', old: '৳১৫,০০০', price: '৳৯,৯৯৯', cta: 'ইনবক্স করুন', shop: 'আপনার পার্লার', stars: 5 } },
  { id: 'adFlat', name: 'ফ্ল্যাট / আবাসন', icon: '🏠', anim: 'zoom-pop', theme: 'Royal', font: 'Hind Siliguri', particles: 'none', motif: 'building',
    desc: 'ফ্ল্যাট বুকিংয়ের বিজ্ঞাপন — লোকেশন আর কিস্তির সুবিধা।',
    d: { headline: 'স্বপ্নের ফ্ল্যাট এখন হাতের কাছে!', hook: 'সহজ কিস্তিতে বুকিং চলছে', badge: 'বুকিং চলছে', old: '৳৬৫ লাখ', price: '৳৫৮ লাখ', cta: 'ইনবক্স করুন', shop: 'আপনার আবাসন', stars: 4.5 } },
  { id: 'adCourse', name: 'কোর্স / ইবুক', icon: '📚', anim: 'bounce', theme: 'Paper', font: 'Hind Siliguri', particles: 'none', motif: 'book',
    desc: 'অনলাইন কোর্স বা ইবুকের অফার — শেখার ডাক এক লাইনে।',
    d: { headline: 'ঘরে বসেই শিখুন নতুন স্কিল!', hook: 'লাইফটাইম অ্যাক্সেসসহ সম্পূর্ণ কোর্স', badge: 'কোর্স অফার', old: '৳২,০০০', price: '৳৯৯৯', cta: 'অর্ডার করুন', shop: 'আপনার একাডেমি', stars: 5 } },
  { id: 'adOpening', name: 'দোকান উদ্বোধন', icon: '🎉', anim: 'spotlight', theme: 'Sunset', font: 'Baloo Da 2', particles: 'confetti', motif: 'confetti',
    desc: 'নতুন দোকানের উদ্বোধন — প্রথম সপ্তাহে সবার জন্য ছাড়।',
    d: { headline: 'আমাদের নতুন দোকান খুলেছে!', hook: 'উদ্বোধন উপলক্ষে সবার জন্য ছাড়', badge: 'শুভ উদ্বোধন', old: '৳১,০০০', price: '৳৭০০', cta: 'ইনবক্স করুন', shop: 'আপনার নতুন দোকান', stars: 5 } },
  { id: 'adPharmacy', name: 'ফার্মেসি / ওষুধ ডেলিভারি', icon: '💊', anim: 'slide', theme: 'Mint', font: 'Hind Siliguri', particles: 'none', motif: 'cross',
    desc: 'ওষুধ ঘরে পৌঁছে দেওয়ার সেবা — প্রেসক্রিপশন পাঠালেই হলো।',
    d: { headline: 'ওষুধ এখন ঘরে বসেই!', hook: 'প্রেসক্রিপশনের ছবি পাঠান, পৌঁছে যাবে', badge: 'হোম ডেলিভারি', old: '৳৮০০', price: '৳৬৫০', cta: 'অর্ডার করুন', shop: 'আপনার ফার্মেসি', stars: 5 } },
  { id: 'adTravel', name: 'ভ্রমণ / ট্যুর প্যাকেজ', icon: '✈️', anim: 'zoom-pop', theme: 'Ocean', font: 'Baloo Da 2', particles: 'bokeh', motif: 'plane',
    desc: 'ট্যুর প্যাকেজের অফার — জনপ্রতি দাম আর বুকিংয়ের ডাক।',
    d: { headline: 'কক্সবাজার ট্যুর প্যাকেজ!', hook: 'হোটেলসহ ৩ দিন ২ রাত', badge: 'ট্যুর অফার', old: '৳১২,০০০', price: '৳৮,৯৯৯', cta: 'ইনবক্স করুন', shop: 'আপনার ট্রাভেলস', stars: 4.5 } },
  { id: 'adMobileShop', name: 'মোবাইল / ফ্লেক্সিলোড শপ', icon: '📱', anim: 'bounce', theme: 'Neon', font: 'Hind Siliguri', particles: 'dust', motif: 'phone',
    desc: 'মোবাইল, অ্যাক্সেসরিজ আর ফ্লেক্সিলোড — সব এক দোকানে।',
    d: { headline: 'সব মোবাইল সেবা একখানে!', hook: 'ফ্লেক্সিলোড, বিকাশ, অ্যাক্সেসরিজ', badge: 'স্পেশাল অফার', old: '৳১,৫০০', price: '৳৯৯৯', cta: 'ইনবক্স করুন', shop: 'আপনার মোবাইল শপ', stars: 4.5 } },
  { id: 'adWeddingPhoto', name: 'ওয়েডিং ফটোগ্রাফি', icon: '📸', anim: 'spotlight', theme: 'Gold', font: 'Baloo Da 2', particles: 'bokeh', motif: 'heart',
    desc: 'বিয়ে-হলুদের ছবি-ভিডিও প্যাকেজ — তারিখ বুকিংয়ের ডাক।',
    d: { headline: 'আপনার বিশেষ দিনের স্মৃতি!', hook: 'ছবি ও সিনেমাটিক ভিডিও প্যাকেজ', badge: 'বুকিং অফার', old: '৳৩৫,০০০', price: '৳২৪,৯৯৯', cta: 'ইনবক্স করুন', shop: 'আপনার স্টুডিও', stars: 5 } },
];

const adFields = (d) => [
  { k: 'headline', l: 'হেডলাইন (বড় লেখা)', type: 'text', v: d.headline },
  { k: 'hook', l: 'হুক (ছোট লেখা)', type: 'text', v: d.hook },
  { k: 'image', l: 'পণ্যের ছবি', type: 'image' },
  { k: 'logoImg', l: 'লোগো (ঐচ্ছিক)', type: 'image' },
  { k: 'badge', l: 'ব্যাজের লেখা', type: 'text', v: d.badge },
  { k: 'old', l: 'আগের দাম', type: 'text', v: d.old },
  { k: 'price', l: 'এখনকার দাম', type: 'text', v: d.price },
  { k: 'stars', l: 'স্টার রেটিং', type: 'num', v: d.stars, min: 0, max: 5, step: 0.5 },
  { k: 'cta', l: 'বাটনের লেখা', type: 'text', v: d.cta },
  { k: 'shop', l: 'দোকান / ব্র্যান্ডের নাম', type: 'text', v: d.shop },
];

// ── drawing (shared by all 16; variant = headline animation + motif) ─────
function lum(hex) {
  const m = String(hex || '').match(/^#([0-9a-f]{6})$/i);
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}
const onColor = (hex) => (lum(hex) > 0.62 ? '#111827' : '#ffffff');

export function makeAdTemplates(H) {
  const { layout, words, text, pill, card, star, rrect, rgba, font, cl, pr, eo, eb, lerp, cover } = H;

  function motif(c, S, kind, t) {
    const { W, H: Hh, th } = S; const u = S.u;
    c.save(); c.globalAlpha = 0.16; c.fillStyle = th.accent2; c.strokeStyle = th.accent2;
    const cx = W * 0.88; const cy = Hh * 0.1;
    if (kind === 'crescent') {
      c.beginPath(); c.arc(cx, cy, 90 * u, 0, 7); c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath(); c.arc(cx + 38 * u, cy - 16 * u, 78 * u, 0, 7); c.fill();
      c.globalCompositeOperation = 'source-over';
      [[0.08, 0.08], [0.16, 0.16], [0.7, 0.05]].forEach(([x, y], i) => star(c, W * x, Hh * y, (16 + i * 5) * u, th.accent2));
    } else if (kind === 'lights') {
      for (let i = 0; i < 9; i += 1) { const x = W * (0.06 + i * 0.11); const y = 40 * u + Math.sin(i * 1.1) * 22 * u + 30 * u; c.globalAlpha = 0.25 + 0.2 * Math.abs(Math.sin(t * 2 + i)); c.beginPath(); c.arc(x, y, 13 * u, 0, 7); c.fill(); }
    } else if (kind === 'bolt') {
      c.beginPath(); const x = cx; const y = cy;
      c.moveTo(x + 30 * u, y - 110 * u); c.lineTo(x - 45 * u, y + 25 * u); c.lineTo(x - 2 * u, y + 25 * u); c.lineTo(x - 30 * u, y + 115 * u); c.lineTo(x + 50 * u, y - 30 * u); c.lineTo(x + 5 * u, y - 30 * u); c.closePath(); c.fill();
    } else if (kind === 'rings' || kind === 'waves') {
      c.lineWidth = 10 * u;
      for (let i = 0; i < 3; i += 1) { c.beginPath(); c.arc(W * 0.06, Hh * 0.92, (70 + i * 55) * u, 0, 7); c.stroke(); c.beginPath(); c.arc(W * 0.96, Hh * 0.55, (50 + i * 45) * u, 0, 7); c.stroke(); }
    } else if (kind === 'dots' || kind === 'grid') {
      for (let i = 0; i < 5; i += 1) for (let j = 0; j < 4; j += 1) { c.beginPath(); c.arc(W * 0.06 + i * 42 * u, Hh * 0.08 + j * 42 * u, 8 * u, 0, 7); c.fill(); }
    } else if (kind === 'building') {
      [[0.78, 0.34], [0.88, 0.46], [0.05, 0.3]].forEach(([x, h]) => { c.fillRect(W * x, Hh - Hh * h, W * 0.09, Hh * h); });
      c.globalAlpha = 0.5; c.fillStyle = th.accent;
      for (let i = 0; i < 12; i += 1) c.fillRect(W * (0.795 + (i % 2) * 0.035), Hh * (0.72 + Math.floor(i / 2) * 0.045), 12 * u, 16 * u);
    } else if (kind === 'cross') {
      const x = cx; const y = cy; const s = 62 * u;
      c.fillRect(x - s * 0.32, y - s, s * 0.64, s * 2); c.fillRect(x - s, y - s * 0.32, s * 2, s * 0.64);
    } else if (kind === 'heart') {
      const x = cx; const y = cy; const s = 80 * u;
      c.beginPath(); c.moveTo(x, y + s * 0.55); c.bezierCurveTo(x - s * 1.3, y - s * 0.35, x - s * 0.55, y - s * 1.15, x, y - s * 0.45);
      c.bezierCurveTo(x + s * 0.55, y - s * 1.15, x + s * 1.3, y - s * 0.35, x, y + s * 0.55); c.fill();
    } else if (kind === 'plane') {
      c.save(); c.translate(cx, cy); c.rotate(-0.5 + Math.sin(t * 0.8) * 0.05);
      c.beginPath(); c.moveTo(95 * u, 0); c.lineTo(-70 * u, -38 * u); c.lineTo(-38 * u, 0); c.lineTo(-70 * u, 38 * u); c.closePath(); c.fill(); c.restore();
    } else if (kind === 'phone' || kind === 'book') {
      c.save(); c.translate(cx, cy); c.rotate(0.16);
      rrect(c, -52 * u, -92 * u, 104 * u, 184 * u, 20 * u); c.fill();
      c.globalAlpha = 0.55; c.fillStyle = th.bg1; rrect(c, -40 * u, -72 * u, 80 * u, 128 * u, 10 * u); c.fill(); c.restore();
    } else { // sparkle / confetti
      [[0.08, 0.1, 26], [0.9, 0.22, 20], [0.14, 0.3, 16], [0.84, 0.06, 30]].forEach(([x, y, r], i) => {
        c.save(); c.translate(W * x, Hh * y); c.rotate(t * 0.6 + i); star(c, 0, 0, r * u, th.accent2, 4); c.restore();
      });
    }
    c.restore();
  }

  function headlineFx(anim, t, count) {
    return (i) => {
      const start = 0.3 + i * 0.16;
      const p = pr(t, start, start + 0.45);
      if (anim === 'slide') return { a: eo(p), dy: (1 - eo(p)) * 46 };
      if (anim === 'bounce') {
        const bp = pr(t, start, start + 0.7);
        const bounce = bp < 1 ? Math.abs(Math.sin(bp * Math.PI * 2.2)) * (1 - bp) * 54 : 0;
        return { a: cl(bp * 3), dy: -bounce, s: lerp(0.7, 1, eb(cl(bp * 1.6))) };
      }
      if (anim === 'spotlight') {
        const sweep = 0.4 + ((t * 0.55) % (count + 1.5));
        const active = Math.floor(sweep);
        if (p <= 0) return { a: 0 };
        return i === active
          ? { a: 1, s: 1.07, hl: null, col: undefined }
          : { a: 0.92, s: 1 };
      }
      return { a: p > 0 ? 1 : 0, s: p > 0 ? lerp(0.35, 1, eb(p)) : 0 }; // zoom-pop
    };
  }

  function drawAd(def) {
    return function draw(c, S, t, d) {
      const { W, H: Hh, th } = S; const u = S.u; const portrait = Hh >= W;
      motif(c, S, def.motif, t);

      // Column geometry: portrait stacks, landscape puts product left.
      const colX = portrait ? W / 2 : W * 0.7;
      const colW = portrait ? W * 0.88 : W * 0.52;
      const imgCx = portrait ? W / 2 : W * 0.265;
      const imgCy = portrait ? Hh * 0.545 : Hh * 0.5;
      const imgW = portrait ? W * 0.7 : W * 0.42;
      const imgH = portrait ? Hh * 0.27 : Hh * 0.68;

      // Logo slot (top-left) + shop name. Placeholder = shop initial.
      const lp = eo(pr(t, 0, 0.5));
      if (lp > 0) {
        c.save(); c.globalAlpha = lp;
        const lx = 86 * u; const ly = 86 * u; const lr = 46 * u;
        c.fillStyle = rgba(th.text, 0.14); c.beginPath(); c.arc(lx, ly, lr + 6 * u, 0, 7); c.fill();
        if (S.assets.logoImg) {
          c.save(); c.beginPath(); c.arc(lx, ly, lr, 0, 7); c.clip();
          cover(c, S.assets.logoImg, lx - lr, ly - lr, lr * 2, lr * 2); c.restore();
        } else {
          c.fillStyle = th.accent; c.beginPath(); c.arc(lx, ly, lr, 0, 7); c.fill();
          c.fillStyle = onColor(th.accent); c.font = font(S, 44, 800);
          c.textAlign = 'center'; c.textBaseline = 'middle';
          const first = splitWords(d.shop)[0] || 'আ';
          const initial = typeof Intl !== 'undefined' && Intl.Segmenter
            ? ([...new Intl.Segmenter('bn', { granularity: 'grapheme' }).segment(first)][0]?.segment || 'আ')
            : first.slice(0, 1);
          c.fillText(initial, lx, ly + 3 * u);
        }
        if (d.shop) {
          c.fillStyle = th.text; c.font = font(S, 34, 700);
          c.textAlign = 'left'; c.textBaseline = 'middle';
          c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8 * u;
          c.fillText(d.shop, lx + lr + 22 * u, ly + 2 * u);
        }
        c.restore();
      }

      // Kinetic Bangla headline (existing word engine).
      const wordsN = splitWords(d.headline).length;
      const hSize = portrait ? (wordsN <= 4 ? 92 : 78) : (wordsN <= 4 ? 76 : 64);
      const HL = layout(c, S, d.headline, hSize, 800, colW);
      const hY = portrait ? Hh * 0.185 : Hh * 0.21;
      const fx = headlineFx(def.anim, t, HL.count);
      words(c, S, HL, colX, hY, 'center', (i, w) => {
        const f = fx(i, w);
        if (def.anim === 'spotlight' && f.s > 1) return { ...f, col: th.accent2 };
        return f;
      });

      // Hook pill under the headline (wraps to boxed text if long).
      const hookP = eo(pr(t, 1.25, 1.8));
      if (d.hook && hookP > 0) {
        const hookY = hY + HL.h / 2 + (portrait ? 78 : 70) * u;
        c.font = font(S, 40, 700);
        if (c.measureText(d.hook).width + 90 * u <= colW) {
          pill(c, S, d.hook, colX, hookY, 40, rgba(th.text, 0.16), th.text, hookP, lerp(0.85, 1, hookP));
        } else {
          text(c, S, d.hook, colX, hookY, 40, { a: hookP, weight: 700, maxW: colW, color: rgba(th.text, 0.92) });
        }
      }

      // Product image slot (slides/zooms in; icon placeholder when empty).
      const ip = eo(pr(t, 0.7, 1.4));
      if (ip > 0) {
        c.save();
        c.translate(imgCx, imgCy + (1 - ip) * 70 * u);
        c.scale(lerp(0.92, 1, ip) * (1 + 0.012 * Math.sin(t * 1.6)), lerp(0.92, 1, ip) * (1 + 0.012 * Math.sin(t * 1.6)));
        card(c, S, S.assets.image, -imgW / 2, -imgH / 2, imgW, imgH, 42 * u, 1.04 + 0.03 * pr(t, 0, 8), ip);
        if (!S.assets.image) {
          c.globalAlpha = ip;
          c.strokeStyle = rgba(th.text, 0.35); c.lineWidth = 3 * u; c.setLineDash([16 * u, 12 * u]);
          rrect(c, -imgW / 2 + 22 * u, -imgH / 2 + 22 * u, imgW - 44 * u, imgH - 44 * u, 30 * u); c.stroke();
          c.setLineDash([]);
          c.font = `${Math.round(Math.min(imgW, imgH) * 0.42)}px system-ui, "Noto Color Emoji", sans-serif`;
          c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(def.icon, 0, 6 * u);
        }
        c.restore();
      }

      // Badge starburst (top-right), pops in and gently rocks.
      const bp = eb(pr(t, 1.7, 2.3));
      if (d.badge && bp > 0) {
        c.save();
        // Portrait: above the product card's top-right corner. Landscape:
        // the card's bottom-left corner — the top-right corner sits inside
        // the headline text column there and covered its first word.
        if (portrait) c.translate(W - 150 * u, Hh * 0.395);
        else c.translate(imgCx - imgW / 2 + 56 * u, imgCy + imgH / 2 - 56 * u);
        c.rotate(-0.16 + Math.sin(t * 2.6) * 0.035);
        c.scale(Math.max(0.001, bp), Math.max(0.001, bp));
        star(c, 0, 0, (portrait ? 118 : 102) * u, th.accent2, 14);
        const bl = layout(c, S, d.badge, 36, 900, 168 * u);
        words(c, S, bl, 0, 0, 'center', null, { color: onColor(th.accent2), style: 'plain' });
        c.restore();
      }

      // Star rating (supports halves).
      const starsY = portrait ? Hh * 0.725 : Hh * 0.565;
      const rating = cl(Number(d.stars) || 0, 0, 5);
      if (rating > 0) {
        for (let i = 0; i < 5; i += 1) {
          const sp = eb(pr(t, 2.5 + i * 0.13, 2.95 + i * 0.13));
          if (sp <= 0) continue;
          const sx = colX + (i - 2) * 72 * u;
          c.save(); c.translate(sx, starsY); c.scale(Math.max(0.001, sp), Math.max(0.001, sp));
          star(c, 0, 0, 30 * u, rgba(th.text, 0.28));
          const fill = cl(rating - i, 0, 1);
          if (fill > 0) {
            c.save(); c.beginPath(); c.rect(-32 * u, -32 * u, 64 * u * fill, 64 * u); c.clip();
            star(c, 0, 0, 30 * u, '#facc15'); c.restore();
          }
          c.restore();
        }
      }

      // Price row: old price struck through + new price + discount pill.
      const pp = eb(pr(t, 3.1, 3.7));
      const priceY = portrait ? Hh * 0.795 : Hh * 0.67;
      if (pp > 0 && (d.price || d.old)) {
        c.save(); c.globalAlpha = cl(pp * 2);
        c.font = font(S, 46, 700); const oldW = d.old ? c.measureText(d.old).width : 0;
        c.font = font(S, 82, 900); const newW = d.price ? c.measureText(d.price).width : 0;
        const gap = d.old && d.price ? 44 * u : 0;
        let x = colX - (oldW + gap + newW) / 2;
        if (d.old) {
          c.font = font(S, 46, 700); c.fillStyle = rgba(th.text, 0.75);
          c.textAlign = 'left'; c.textBaseline = 'middle';
          c.fillText(d.old, x, priceY + 8 * u);
          const sp2 = eo(pr(t, 3.5, 4.1));
          c.strokeStyle = '#ef4444'; c.lineWidth = 7 * u; c.lineCap = 'round';
          c.beginPath(); c.moveTo(x - 6 * u, priceY + 16 * u);
          c.lineTo(x - 6 * u + (oldW + 12 * u) * sp2, priceY); c.stroke();
          x += oldW + gap;
        }
        if (d.price) {
          c.save(); c.translate(x + newW / 2, priceY); c.scale(lerp(0.6, 1, pp), lerp(0.6, 1, pp));
          c.font = font(S, 82, 900); c.fillStyle = th.accent;
          c.textAlign = 'center'; c.textBaseline = 'middle';
          c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 16 * u;
          c.fillText(d.price, 0, 0); c.restore();
        }
        c.restore();
        const disc = priceBadge(d.old, d.price);
        if (disc) {
          const dp = eb(pr(t, 3.8, 4.3));
          if (dp > 0) pill(c, S, disc.label, colX, priceY + (portrait ? 88 : 82) * u, 36, '#dc2626', '#ffffff', cl(dp * 2), lerp(0.6, 1, dp));
        }
      }

      // CTA button, pulsing once it lands.
      const cp = eb(pr(t, 4.1, 4.7));
      if (d.cta && cp > 0) {
        const ctaY = portrait ? Hh * 0.905 : Hh * 0.845;
        pill(c, S, `${d.cta} →`, colX, ctaY, 52, th.accent, onColor(th.accent),
          cl(cp * 2), lerp(0.6, 1, cp) * (1 + 0.035 * Math.sin(t * 7)));
      }
    };
  }

  return AD_DEFS.map((def) => ({
    id: def.id,
    name: def.name,
    cat: AD_CATEGORY,
    desc: def.desc,
    icon: def.icon,
    anim: def.anim,
    preset: { theme: def.theme, font: def.font, particles: def.particles },
    fields: adFields(def.d),
    dur: () => 8,
    draw: drawAd(def),
  }));
}
