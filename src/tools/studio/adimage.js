// Business Ads Image Maker — Bangla business poster images for Facebook /
// Instagram / WhatsApp (food, organic, clothing, gadget, general offers).
//
// Plain-DOM studio tool (mount(root) contract, see StudioToolPage.jsx).
// Everything renders on canvas in the browser: 16 original poster templates
// (12 studio layouts + 4 "nature scene" posters: procedural field/river/
// winter/foliage backgrounds, logo top-left, heavy two-tone Bangla headline,
// large hero packshot, optional gold trust seal, white website+phone footer
// strip, price/discount badge and CTA pill OFF by default), 6 colour themes,
// product/logo upload, optional one-click background
// removal (lazy @imgly/background-removal, same engine as BG Remover),
// AI ad-copy options reused from ad_templates.js (aiAdCopy + the site AI
// router, lazy-loaded on click exactly like Video Maker), and PNG/JPG
// export at 1080×1080, 1080×1350, 1080×1920 and 1920×1080.
// No credit charging is added here — pricing is a pending product decision
// (registry entry is free / requireLogin, like Video Maker & Cartoon Story).
//
// Bangla text is always drawn as whole words/lines (never per-character),
// so conjuncts and vowel signs shape correctly.

import { U } from './core';
import { aiAdCopy, priceBadge } from './ad_templates';

export const SIZES = [
  { id: 'square', label: '1080 × 1080 — Facebook post (ফেসবুক পোস্ট)', w: 1080, h: 1080 },
  { id: 'portrait', label: '1080 × 1350 — Portrait post (পোর্ট্রেট)', w: 1080, h: 1350 },
  { id: 'story', label: '1080 × 1920 — Story / Reels cover (স্টোরি)', w: 1080, h: 1920 },
  { id: 'landscape', label: '1920 × 1080 — Landscape / YouTube (ল্যান্ডস্কেপ)', w: 1920, h: 1080 },
];

export const THEMES = [
  { id: 'organic', name: 'Green Organic (সবুজ অর্গানিক)', bg: '#f4f9ec', bg2: '#dcecc4', ink: '#17351c', sub: '#44603f', accent: '#2e7d32', accent2: '#f2a81d', card: '#ffffff', bar: '#1e5c26', barInk: '#ffffff', dark: false },
  { id: 'warm', name: 'Warm Food (উষ্ণ খাবার)', bg: '#fff6ea', bg2: '#ffe3bd', ink: '#4a2103', sub: '#7c4a1e', accent: '#e65100', accent2: '#c62828', card: '#ffffff', bar: '#b33c00', barInk: '#ffffff', dark: false },
  { id: 'dark', name: 'Dark Premium (ডার্ক প্রিমিয়াম)', bg: '#101820', bg2: '#1d2b3a', ink: '#f5efe2', sub: '#c9bfa8', accent: '#e8b64c', accent2: '#37c978', card: '#1a2634', bar: '#e8b64c', barInk: '#201503', dark: true },
  { id: 'bright', name: 'Bright Offer (ব্রাইট অফার)', bg: '#fff3d6', bg2: '#ffd54f', ink: '#5d2b00', sub: '#8a5a12', accent: '#d81b60', accent2: '#1565c0', card: '#ffffff', bar: '#d81b60', barInk: '#ffffff', dark: false },
  { id: 'cream', name: 'Cream Natural (ক্রিম ন্যাচারাল)', bg: '#faf5ec', bg2: '#efe3cd', ink: '#3d2c17', sub: '#77644a', accent: '#8a5a2b', accent2: '#5c7a3a', card: '#fffdf8', bar: '#5c4020', barInk: '#fff8ec', dark: false },
  { id: 'maroon', name: 'Royal Maroon (রয়্যাল মেরুন)', bg: '#2a0e14', bg2: '#4a1622', ink: '#fdf3e3', sub: '#e6c9a8', accent: '#f0b429', accent2: '#ef6c4d', card: '#3a1420', bar: '#f0b429', barInk: '#331a02', dark: true },
];

export const TEMPLATES = [
  { id: 'heroFood', name: 'Food Hero (খাবার হিরো)', desc: 'Big product photo + offer headline', theme: 'warm', motif: 'plate', frame: 'arch',
    sample: { headline: 'ঘরোয়া স্বাদ, এখন অফারে!', sub: 'প্রতিদিন তাজা উপকরণে তৈরি', bullets: '১০০% ঘরোয়া রেসিপি\nকোনো প্রিজারভেটিভ নেই\nসারাদেশে ডেলিভারি' } },
  { id: 'honeyOrganic', name: 'Honey / Organic (মধু)', desc: 'Jar hero shot + benefits list', theme: 'organic', motif: 'jar', frame: 'circle',
    sample: { headline: 'খাঁটি মধু, সরাসরি খামার থেকে', sub: 'চিনি বা ভেজাল ছাড়া, ল্যাব টেস্টেড', bullets: '১০০% খাঁটি ও প্রাকৃতিক\nরোগ প্রতিরোধে সহায়ক\nক্যাশ অন ডেলিভারি' } },
  { id: 'combo', name: 'Combo Deal (কম্বো ডিল)', desc: 'Two products together, one price', theme: 'bright', motif: 'jar', frame: 'circle',
    sample: { headline: 'কম্বো প্যাকে বিশাল সাশ্রয়!', sub: 'দুটি পছন্দের পণ্য একসাথে নিন', bullets: 'আলাদা কিনলে বেশি খরচ\nসীমিত স্টক\nআজই অর্ডার করুন' } },
  { id: 'menuItem', name: 'Menu Item (মেনু আইটেম)', desc: 'Restaurant / cafe menu poster', theme: 'warm', motif: 'plate', frame: 'circle',
    sample: { headline: 'আজকের স্পেশাল প্ল্যাটার', sub: 'শেফের সিগনেচার রেসিপি', bullets: 'তাজা ও গরম পরিবেশন\nপরিবারের জন্য পারফেক্ট\nহোম ডেলিভারি available' } },
  { id: 'eidFestival', name: 'Eid / Festival Offer (ঈদ অফার)', desc: 'Festival offer, premium look', theme: 'maroon', motif: 'box', frame: 'arch',
    sample: { headline: 'ঈদ মোবারক! উৎসব অফার', sub: 'প্রিয়জনের জন্য উপহার প্যাক', bullets: 'গিফট র‍্যাপিং ফ্রি\nঈদের আগেই ডেলিভারি\nসীমিত সময়ের অফার' } },
  { id: 'delivery', name: 'Delivery Offer (ডেলিভারি)', desc: 'Free / fast delivery', theme: 'organic', motif: 'bag', frame: 'round',
    sample: { headline: 'সারাদেশে হোম ডেলিভারি!', sub: 'ঘরে বসে অর্ডার, দরজায় পৌঁছে যাবে', bullets: 'ক্যাশ অন ডেলিভারি\n২৪–৪৮ ঘণ্টায় পৌঁছায়\nসহজ রিটার্ন সুবিধা' } },
  { id: 'launch', name: 'New Item Launch (নতুন আইটেম)', desc: 'New product announcement', theme: 'bright', motif: 'box', frame: 'round',
    sample: { headline: 'নতুন এসেছে!', sub: 'সবার আগে ট্রাই করুন আমাদের নতুন আইটেম', bullets: 'লঞ্চ অফার চলছে\nপ্রথম ১০০ জনের জন্য বিশেষ ছাড়\nস্টক সীমিত' } },
  { id: 'priceDrop', name: 'Price Drop (দাম কমেছে)', desc: 'Big price + discount badge', theme: 'bright', motif: 'jar', frame: 'round',
    sample: { headline: 'দাম কমেছে, সুযোগ হাতছাড়া নয়!', sub: 'আগের চেয়ে অনেক কম দামে এখনই নিন', bullets: 'সরাসরি মূল্যছাড়\nকোনো লুকানো খরচ নেই\nঅফার শেষ হওয়ার আগেই নিন' } },
  { id: 'benefits', name: 'Benefits Poster (উপকারিতা)', desc: 'Benefit list + product', theme: 'cream', motif: 'bottle', frame: 'arch',
    sample: { headline: 'কেন বেছে নেবেন আমাদের পণ্য?', sub: 'প্রতিদিনের যত্নে প্রাকৃতিক সমাধান', bullets: 'প্রাকৃতিক উপকরণ\nপার্শ্বপ্রতিক্রিয়া নেই\nসব বয়সের জন্য উপযোগী\nবিশ্বস্ত ব্র্যান্ড' } },
  { id: 'generalOffer', name: 'General Business Offer (সাধারণ অফার)', desc: 'Offer poster for any business', theme: 'organic', motif: 'bag', frame: 'round',
    sample: { headline: 'বিশেষ অফার চলছে!', sub: 'আপনার পছন্দের সব পণ্যে ছাড়', bullets: 'মানসম্মত পণ্য\nসাশ্রয়ী দাম\nদ্রুত ডেলিভারি' } },
  { id: 'clothing', name: 'Clothing (পোশাক)', desc: 'Fashion / clothing poster', theme: 'cream', motif: 'shirt', frame: 'arch',
    sample: { headline: 'নতুন কালেকশন এসেছে', sub: 'আরামদায়ক কাপড়, ট্রেন্ডি ডিজাইন', bullets: 'সব সাইজ available\nক্যাশ অন ডেলিভারি\nসহজ এক্সচেঞ্জ' } },
  { id: 'gadget', name: 'Gadget (গ্যাজেট)', desc: 'Dark tech look, gadget offer', theme: 'dark', motif: 'phone', frame: 'round',
    sample: { headline: 'স্মার্ট গ্যাজেট, স্মার্ট দামে', sub: 'অফিসিয়াল ওয়ারেন্টিসহ', bullets: '১ বছরের ওয়ারেন্টি\nসারাদেশে ডেলিভারি\nEMI সুবিধা available' } },
  // ── Nature-scene family (original procedural backgrounds; square-first
  // layout: logo top-left, two-tone headline top, hero packshot centre,
  // gold trust seal, white website+phone footer; badge/CTA off by default).
  { id: 'natureHoney', name: 'Nature Honey / Organic (প্রকৃতি হানি)', desc: 'Green field scene, big jar hero shot', theme: 'organic', motif: 'jar', frame: 'round',
    nature: true, scene: 'field', headInk: '#173d1e', headAccent: '#e65100',
    defaults: { showPrice: false, showBadge: false, showCta: false, showSeal: true, showBullets: false },
    sample: { headline: 'খাঁটি *মধু* সরাসরি প্রকৃতি থেকে', sub: 'ভেজাল ছাড়া, যত্নে সংগ্রহ করা', bullets: '১০০% খাঁটি ও প্রাকৃতিক\nক্যাশ অন ডেলিভারি' } },
  { id: 'natureCombo', name: 'Nature Combo (প্রকৃতি কম্বো)', desc: 'River and boat scene, two products together', theme: 'organic', motif: 'jar', frame: 'round',
    nature: true, scene: 'river', headInk: '#123c2a', headAccent: '#d84315', combo: true,
    defaults: { showPrice: false, showBadge: false, showCta: false, showSeal: true, showBullets: false },
    sample: { headline: 'দুই পণ্যের *কম্বো* এখন একসাথে', sub: 'পরিবারের জন্য সাশ্রয়ী প্যাক', bullets: 'একসাথে নিলে সাশ্রয়\nসারাদেশে ডেলিভারি' } },
  { id: 'natureWinter', name: 'Winter Morning / Date Jaggery (খেজুর গুড়)', desc: 'Foggy dawn, date palms, clay pot', theme: 'cream', motif: 'pot', frame: 'round',
    nature: true, scene: 'winter', headInk: '#4a2405', headAccent: '#c62828',
    defaults: { showPrice: false, showBadge: false, showCta: false, showSeal: true, showBullets: false },
    sample: { headline: 'শীতের সকালে *খেজুর গুড়*', sub: 'গ্রামের ঐতিহ্য, মাটির হাঁড়ির স্বাদ', bullets: 'তাজা রস থেকে তৈরি\nসীমিত মৌসুমি স্টক' } },
  { id: 'natureTrust', name: 'Trust / Source Seal (আস্থার সিল)', desc: 'Leaf frame, big golden trust seal', theme: 'organic', motif: 'bottle', frame: 'round',
    nature: true, scene: 'foliage', headInk: '#173d1e', headAccent: '#e65100', sealBig: true,
    defaults: { showPrice: false, showBadge: false, showCta: false, showSeal: true, showBullets: false },
    sample: { headline: 'বিশ্বাসের *খাঁটি* পণ্য প্রতিদিন', sub: 'উৎস থেকে সরাসরি আপনার ঘরে', bullets: 'যাচাই করা মান\nসহজ রিটার্ন সুবিধা' } },
];

export const DEFAULT_STATE = {
  templateId: 'honeyOrganic', themeId: 'organic', sizeId: 'square',
  headline: 'খাঁটি মধু, সরাসরি খামার থেকে', sub: 'চিনি বা ভেজাল ছাড়া, ল্যাব টেস্টেড',
  bullets: '১০০% খাঁটি ও প্রাকৃতিক\nরোগ প্রতিরোধে সহায়ক\nক্যাশ অন ডেলিভারি',
  oldPrice: '১২০০', newPrice: '৮৫০', cta: 'অর্ডার করুন',
  shop: 'আপনার শপের নাম', phone: '01XXX-XXXXXX', badge: '',
  website: 'www.yourshop.com', sealText: 'খাঁটি ও\nপ্রাকৃতিক',
  zoom: 1, showPrice: true, showBullets: true,
  showBadge: true, showCta: true, showSeal: true,
};

const FONT = "'Hind Siliguri','Noto Sans Bengali','Inter',sans-serif";
const bn = (v) => String(v ?? '').replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]);

export function templateById(id) { return TEMPLATES.find((t) => t.id === id) || TEMPLATES[0]; }
export function themeById(id) { return THEMES.find((t) => t.id === id) || THEMES[0]; }
export function sizeById(id) { return SIZES.find((s) => s.id === id) || SIZES[0]; }

// Per-template toggle defaults, applied when the user switches template
// (and for gallery previews of non-selected templates). Nature posters
// ship with price/discount badge + CTA pill OFF, trust seal ON; the
// original 12 keep their badge/CTA/price/bullets-on behaviour.
export function stateForTemplate(base, id) {
  const tpl = templateById(id);
  const defaults = tpl.defaults
    || { showPrice: true, showBadge: true, showCta: true, showSeal: true, showBullets: true };
  return { ...base, templateId: tpl.id, ...defaults };
}

// Two-tone headline rule (nature family): a word wrapped in *stars* is the
// orange/red emphasis word; with no marked word, the LAST word is emphasised.
// Whole words only, so Bangla conjuncts/matra shaping stays intact.
export function parseEmphasis(headline) {
  const raw = String(headline || '').split(/\s+/).filter(Boolean);
  const marked = raw.some((w) => w.includes('*'));
  let inside = false;
  return raw.map((w, i) => {
    // *word* or *two words* — emphasis runs from a leading * to a trailing *.
    const starts = w.startsWith('*');
    const ends = w.length > 1 && w.endsWith('*');
    const emphasis = marked ? (inside || starts) : i === raw.length - 1;
    if (starts && !ends) inside = true;
    if (ends) inside = false;
    return { text: w.replace(/\*/g, ''), emphasis };
  });
}

// ── canvas primitives ────────────────────────────────────────────────────
function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function shapePath(ctx, shape, x, y, w, h) {
  if (shape === 'circle') {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (shape === 'arch') {
    const r = w / 2;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arc(x + r, y + r, r, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else {
    rr(ctx, x, y, w, h, Math.min(w, h) * 0.09);
  }
}
// Word-wrap (whitespace split only — Bangla clusters stay whole) + shrink
// the font until the text fits maxLines. Returns lines + used size.
function fitLines(ctx, text, maxW, startSize, weight, maxLines) {
  let size = startSize;
  for (let attempt = 0; attempt < 14; attempt += 1) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    words.forEach((word) => {
      const trial = line ? `${line} ${word}` : word;
      if (ctx.measureText(trial).width <= maxW || !line) line = trial;
      else { lines.push(line); line = word; }
    });
    if (line) lines.push(line);
    const widest = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
    if ((lines.length <= maxLines && widest <= maxW) || size <= 18) return { lines: lines.slice(0, maxLines), size };
    size *= 0.92;
  }
  return { lines: [String(text || '')], size };
}
function drawLines(ctx, lines, x, y, size, lh, color, align = 'left') {
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * lh));
  return y + lines.length * size * lh;
}

// Original vector placeholder product (used until the user uploads a photo,
// and in gallery previews) — simple jar / bottle / plate / shirt / phone /
// box / bag illustrations, no copied assets.
function drawMotif(ctx, motif, cx, cy, s, th) {
  ctx.save();
  ctx.translate(cx, cy);
  const u = s / 100;
  ctx.lineWidth = 2.2 * u;
  if (motif === 'jar' || motif === 'bottle') {
    const bw = (motif === 'jar' ? 52 : 34) * u; const bh = (motif === 'jar' ? 62 : 78) * u;
    ctx.fillStyle = th.accent2;
    rr(ctx, -bw * 0.32, -bh / 2 - 10 * u, bw * 0.64, 12 * u, 4 * u); ctx.fill();
    const g = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    g.addColorStop(0, '#f7c948'); g.addColorStop(0.5, '#f59e0b'); g.addColorStop(1, '#d97706');
    ctx.fillStyle = g;
    rr(ctx, -bw / 2, -bh / 2, bw, bh, 10 * u); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    rr(ctx, -bw * 0.36, -bh * 0.16, bw * 0.72, bh * 0.38, 6 * u); ctx.fill();
    ctx.fillStyle = th.accent;
    ctx.beginPath(); ctx.ellipse(0, -bh * 0.02, bw * 0.15, bw * 0.15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(90,60,20,.45)';
    rr(ctx, -bw * 0.24, bh * 0.1, bw * 0.48, bh * 0.045, bh * 0.02); ctx.fill();
    rr(ctx, -bw * 0.17, bh * 0.165, bw * 0.34, bh * 0.04, bh * 0.02); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    rr(ctx, -bw * 0.42, -bh * 0.42, bw * 0.14, bh * 0.8, 6 * u); ctx.fill();
  } else if (motif === 'plate') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 6 * u, 46 * u, 34 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.stroke();
    ctx.fillStyle = '#f3e2c7';
    ctx.beginPath(); ctx.ellipse(0, 4 * u, 34 * u, 24 * u, 0, 0, Math.PI * 2); ctx.fill();
    const cols = ['#e65100', '#2e7d32', '#c62828', '#f2a81d', '#6d4c41'];
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2; const rad = (8 + (i % 3) * 8) * u;
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath(); ctx.ellipse(Math.cos(a) * rad, 4 * u + Math.sin(a) * rad * 0.66, 5.5 * u, 4.5 * u, a, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath(); ctx.ellipse(0, 2 * u, 7 * u, 4 * u, -0.5, 0, Math.PI * 2); ctx.fill();
  } else if (motif === 'shirt') {
    ctx.fillStyle = th.accent;
    ctx.beginPath();
    ctx.moveTo(-16 * u, -38 * u); ctx.lineTo(-40 * u, -22 * u); ctx.lineTo(-30 * u, -2 * u);
    ctx.lineTo(-20 * u, -8 * u); ctx.lineTo(-20 * u, 40 * u); ctx.lineTo(20 * u, 40 * u);
    ctx.lineTo(20 * u, -8 * u); ctx.lineTo(30 * u, -2 * u); ctx.lineTo(40 * u, -22 * u);
    ctx.lineTo(16 * u, -38 * u); ctx.quadraticCurveTo(0, -26 * u, -16 * u, -38 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    rr(ctx, -13 * u, 2 * u, 26 * u, 16 * u, 4 * u); ctx.fill();
    ctx.fillStyle = th.accent2;
    ctx.beginPath(); ctx.ellipse(0, 10 * u, 5 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
  } else if (motif === 'phone') {
    ctx.fillStyle = '#0b1220';
    rr(ctx, -22 * u, -44 * u, 44 * u, 88 * u, 9 * u); ctx.fill();
    const g = ctx.createLinearGradient(0, -40 * u, 0, 40 * u);
    g.addColorStop(0, th.accent); g.addColorStop(1, th.accent2);
    ctx.fillStyle = g;
    rr(ctx, -18 * u, -38 * u, 36 * u, 76 * u, 6 * u); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.beginPath(); ctx.ellipse(0, -8 * u, 10 * u, 10 * u, 0, 0, Math.PI * 2); ctx.fill();
    rr(ctx, -11 * u, 10 * u, 22 * u, 5 * u, 2.5 * u); ctx.fill();
    rr(ctx, -8 * u, 20 * u, 16 * u, 5 * u, 2.5 * u); ctx.fill();
  } else if (motif === 'pot') {
    // Clay pot (মাটির হাঁড়ি) with a golden jaggery disc on top.
    const g = ctx.createLinearGradient(-34 * u, 0, 34 * u, 0);
    g.addColorStop(0, '#8d4e2a'); g.addColorStop(0.45, '#c47a45'); g.addColorStop(1, '#7c3f20');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-20 * u, -30 * u);
    ctx.bezierCurveTo(-38 * u, -14 * u, -40 * u, 18 * u, -22 * u, 36 * u);
    ctx.quadraticCurveTo(0, 44 * u, 22 * u, 36 * u);
    ctx.bezierCurveTo(40 * u, 18 * u, 38 * u, -14 * u, 20 * u, -30 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6d3418';
    ctx.beginPath(); ctx.ellipse(0, -30 * u, 21 * u, 6.5 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8a33d';
    ctx.beginPath(); ctx.ellipse(0, -32 * u, 16 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,214,.92)';
    rr(ctx, -17 * u, -2 * u, 34 * u, 20 * u, 5 * u); ctx.fill();
    ctx.fillStyle = th.accent;
    ctx.beginPath(); ctx.ellipse(0, 8 * u, 6 * u, 6 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(-22 * u, 2 * u, 5 * u, 20 * u, 0.25, 0, Math.PI * 2); ctx.fill();
  } else if (motif === 'bag') {
    ctx.fillStyle = th.accent;
    ctx.beginPath();
    ctx.moveTo(-30 * u, -18 * u); ctx.lineTo(30 * u, -18 * u); ctx.lineTo(24 * u, 42 * u); ctx.lineTo(-24 * u, 42 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = th.accent2; ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.arc(0, -18 * u, 15 * u, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath(); ctx.ellipse(0, 12 * u, 13 * u, 13 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = th.accent;
    ctx.font = `800 ${17 * u}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✓', 0, 13 * u);
  } else { // box
    ctx.fillStyle = th.accent;
    rr(ctx, -36 * u, -26 * u, 72 * u, 62 * u, 6 * u); ctx.fill();
    ctx.fillStyle = th.accent2;
    rr(ctx, -40 * u, -38 * u, 80 * u, 16 * u, 6 * u); ctx.fill();
    ctx.fillRect(-5 * u, -38 * u, 10 * u, 74 * u);
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath(); ctx.ellipse(-16 * u, -46 * u, 12 * u, 7 * u, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16 * u, -46 * u, 12 * u, 7 * u, 0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawProduct(ctx, img, motif, shape, x, y, w, h, th, zoom = 1, ring = true) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.28)';
  ctx.shadowBlur = Math.min(w, h) * 0.06;
  ctx.shadowOffsetY = Math.min(w, h) * 0.03;
  shapePath(ctx, shape, x, y, w, h);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, th.card); g.addColorStop(1, th.bg2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.save();
  shapePath(ctx, shape, x, y, w, h);
  ctx.clip();
  if (img) {
    const iw = img.naturalWidth || img.width; const ih = img.naturalHeight || img.height;
    const scale = Math.max(w / iw, h / ih) * (zoom || 1);
    const dw = iw * scale; const dh = ih * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    // soft studio backdrop + original placeholder product
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.42, w * 0.36, h * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.10)';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.86, w * 0.3, h * 0.045, 0, 0, Math.PI * 2); ctx.fill();
    drawMotif(ctx, motif, x + w / 2, y + h * 0.54, Math.min(w, h) * 1.02, th);
  }
  ctx.restore();
  if (ring) {
    shapePath(ctx, shape, x, y, w, h);
    ctx.strokeStyle = th.accent;
    ctx.lineWidth = Math.max(3, Math.min(w, h) * 0.012);
    ctx.stroke();
  }
}

function starburst(ctx, cx, cy, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 24; i += 1) {
    const rad = i % 2 ? r * 0.82 : r;
    const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(a) * rad; const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function discountBadge(ctx, s, cx, cy, r, th) {
  if (s.showBadge === false) return;
  const badge = priceBadge(s.oldPrice, s.newPrice);
  const label = (s.badge || '').trim() || (badge ? badge.label : '');
  if (!label) return;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = r * 0.18; ctx.shadowOffsetY = r * 0.06;
  starburst(ctx, cx, cy, r, th.accent2);
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(-0.14);
  const parts = label.split(/\s+/);
  const big = parts[0]; const rest = parts.slice(1).join(' ');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${r * (rest ? 0.52 : 0.44)}px ${FONT}`;
  ctx.fillText(big, 0, rest ? -r * 0.2 : 0);
  if (rest) { ctx.font = `700 ${r * 0.34}px ${FONT}`; ctx.fillText(rest, 0, r * 0.34); }
  ctx.restore();
}
function priceBlock(ctx, s, x, y, u, th, align = 'left', big = 64) {
  if (!s.showPrice || !(s.newPrice || '').trim()) return y;
  const badge = priceBadge(s.oldPrice, s.newPrice);
  ctx.textAlign = align; ctx.textBaseline = 'top';
  let cy = y;
  if (badge && (s.oldPrice || '').trim()) {
    ctx.font = `600 ${34 * u}px ${FONT}`;
    ctx.fillStyle = th.sub;
    const old = `৳${bn(s.oldPrice)}`;
    ctx.fillText(old, x, cy);
    const wOld = ctx.measureText(old).width;
    const sx = align === 'center' ? x - wOld / 2 : align === 'right' ? x - wOld : x;
    ctx.strokeStyle = th.accent2; ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.moveTo(sx - 4 * u, cy + 23 * u); ctx.lineTo(sx + wOld + 4 * u, cy + 16 * u); ctx.stroke();
    cy += 48 * u;
  }
  ctx.font = `800 ${big * u}px ${FONT}`;
  ctx.fillStyle = th.accent;
  ctx.fillText(`৳${bn(s.newPrice)}`, x, cy);
  return cy + big * u * 1.18;
}
function bulletList(ctx, s, x, y, maxW, u, th, size = 34, max = 4) {
  if (!s.showBullets) return y;
  const items = String(s.bullets || '').split('\n').map((t) => t.trim()).filter(Boolean).slice(0, max);
  let cy = y;
  items.forEach((item) => {
    const { lines, size: fs } = fitLines(ctx, item, maxW - 52 * u, size * u, 600, 2);
    ctx.fillStyle = th.accent;
    ctx.beginPath(); ctx.ellipse(x + 17 * u, cy + fs * 0.62, 17 * u, 17 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${22 * u}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✓', x + 17 * u, cy + fs * 0.64);
    ctx.font = `600 ${fs}px ${FONT}`;
    cy = drawLines(ctx, lines, x + 50 * u, cy, fs, 1.22, th.ink) + 14 * u;
  });
  return cy;
}
function header(ctx, s, W, u, th, logo, align = 'left') {
  const pad = 56 * u;
  let x = pad;
  if (logo) {
    const ls = 84 * u;
    ctx.save();
    rr(ctx, x, 40 * u, ls, ls, 18 * u); ctx.clip();
    const iw = logo.naturalWidth || logo.width; const ih = logo.naturalHeight || logo.height;
    const sc = Math.max(ls / iw, ls / ih);
    ctx.drawImage(logo, x + (ls - iw * sc) / 2, 40 * u + (ls - ih * sc) / 2, iw * sc, ih * sc);
    ctx.restore();
    x += ls + 20 * u;
  }
  const shop = (s.shop || '').trim();
  if (shop) {
    const maxW = W - x - pad;
    const { lines, size } = fitLines(ctx, shop, maxW, 40 * u, 800, 1);
    ctx.font = `800 ${size}px ${FONT}`;
    drawLines(ctx, lines, align === 'center' ? W / 2 : x, logo ? 58 * u : 44 * u, size, 1.2, th.ink, align === 'center' ? 'center' : 'left');
  }
  return 150 * u;
}
function ctaBar(ctx, s, W, H, u, th) {
  const bh = Math.max(96 * u, H * 0.085);
  const y = H - bh;
  ctx.fillStyle = th.bar;
  ctx.fillRect(0, y, W, bh);
  const cta = (s.cta || 'অর্ডার করুন').trim();
  const phone = (s.phone || '').trim();
  ctx.textBaseline = 'middle';
  // CTA pill (left, optional) + phone (right)
  ctx.font = `800 ${38 * u}px ${FONT}`;
  const ctaW = s.showCta === false ? 0 : ctx.measureText(cta).width + 64 * u;
  if (ctaW) {
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    rr(ctx, 44 * u, y + bh / 2 - 36 * u, ctaW, 72 * u, 36 * u); ctx.fill();
    ctx.fillStyle = th.barInk; ctx.textAlign = 'center';
    ctx.fillText(cta, 44 * u + ctaW / 2, y + bh / 2 + 2 * u);
  }
  if (phone) {
    const label = `📞 ${phone}`;
    let fs = 44 * u;
    ctx.font = `800 ${fs}px ${FONT}`;
    const maxW = W - ctaW - 130 * u;
    while (ctx.measureText(label).width > maxW && fs > 20 * u) { fs *= 0.94; ctx.font = `800 ${fs}px ${FONT}`; }
    ctx.textAlign = 'right';
    ctx.fillText(label, W - 44 * u, y + bh / 2 + 2 * u);
  }
  return y;
}
function backdrop(ctx, W, H, th, tpl) {
  const g = ctx.createLinearGradient(0, 0, W * 0.3, H);
  g.addColorStop(0, th.bg); g.addColorStop(1, th.bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // soft decorative circles / dots (original, subtle)
  ctx.save();
  ctx.globalAlpha = th.dark ? 0.16 : 0.2;
  ctx.fillStyle = th.accent;
  ctx.beginPath(); ctx.ellipse(W * 0.94, H * 0.06, W * 0.2, W * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = th.accent2;
  ctx.beginPath(); ctx.ellipse(W * 0.03, H * 0.72, W * 0.16, W * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.fillStyle = th.accent;
  ctx.globalAlpha = 0.35;
  const u = Math.min(W, H) / 1080;
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 6; c += 1) {
      ctx.beginPath();
      ctx.ellipse(W - 56 * u - c * 30 * u, H * 0.3 + r * 30 * u, 5 * u, 5 * u, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  if (tpl.id === 'eidFestival') {
    // crescent + stars
    const u = Math.min(W, H) / 1080;
    ctx.save();
    ctx.fillStyle = th.accent;
    ctx.beginPath();
    ctx.ellipse(W * 0.86, 170 * u, 58 * u, 58 * u, 0, 0, Math.PI * 2);
    ctx.ellipse(W * 0.86 + 30 * u, 150 * u, 50 * u, 50 * u, 0, 0, Math.PI * 2);
    ctx.fill('evenodd');
    [[0.72, 110], [0.8, 250], [0.94, 300]].forEach(([fx, fy]) => {
      starburst(ctx, W * fx, fy * u, 16 * u, th.accent);
    });
    ctx.restore();
  }
}

// ── nature-scene family (original procedural canvas art) ─────────────────
// Saturated sky + sun + clouds, distant tree line, green field with
// perspective crop rows; variants add a river with a boat silhouette
// (river), mist + date-palm silhouettes (winter) or big corner foliage
// leaves (foliage). Deterministic (no Math.random) so gallery previews and
// exports match.
function drawLeaf(ctx, x, y, len, ang, color, alpha = 1) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang); ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.35, -len * 0.28, len * 0.8, -len * 0.2, len, 0);
  ctx.bezierCurveTo(len * 0.8, len * 0.2, len * 0.35, len * 0.28, 0, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = Math.max(1.5, len * 0.016);
  ctx.beginPath(); ctx.moveTo(len * 0.04, 0); ctx.lineTo(len * 0.94, 0); ctx.stroke();
  ctx.restore();
}
function drawCloud(ctx, cx, cy, s, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha; ctx.fillStyle = '#ffffff';
  [[0, 0, 1], [-0.62, 0.14, 0.66], [0.62, 0.14, 0.72], [0.1, -0.3, 0.6]].forEach(([dx, dy, r]) => {
    ctx.beginPath(); ctx.ellipse(cx + dx * s, cy + dy * s, s * r, s * r * 0.52, 0, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}
function drawPalm(ctx, x, baseY, h, u, flip) {
  ctx.save();
  ctx.translate(x, baseY); ctx.scale(flip, 1);
  ctx.strokeStyle = '#4a3421'; ctx.lineCap = 'round';
  ctx.lineWidth = 17 * u;
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(14 * u, -h * 0.55, 44 * u, -h); ctx.stroke();
  ctx.strokeStyle = '#1e5c26'; ctx.lineWidth = 10 * u;
  for (let i = 0; i < 9; i += 1) {
    const a = -Math.PI * (0.04 + i * 0.115);
    const len = h * (0.52 - Math.abs(i - 4) * 0.04);
    ctx.beginPath();
    ctx.moveTo(44 * u, -h);
    ctx.quadraticCurveTo(44 * u + Math.cos(a) * len * 0.6, -h + Math.sin(a) * len * 0.6 - 26 * u,
      44 * u + Math.cos(a) * len, -h + Math.sin(a) * len + 34 * u);
    ctx.stroke();
  }
  // hanging sap pot under the crown
  ctx.fillStyle = '#8d4e2a';
  ctx.beginPath(); ctx.ellipse(30 * u, -h + 44 * u, 17 * u, 21 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawBoat(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.34, s * 0.85, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  // curved hull
  ctx.fillStyle = '#4a2c14';
  ctx.beginPath();
  ctx.moveTo(-s, -s * 0.28);
  ctx.quadraticCurveTo(-s * 0.55, s * 0.3, 0, s * 0.32);
  ctx.quadraticCurveTo(s * 0.6, s * 0.3, s, -s * 0.42);
  ctx.quadraticCurveTo(s * 0.55, -s * 0.08, 0, -s * 0.06);
  ctx.quadraticCurveTo(-s * 0.6, -s * 0.08, -s, -s * 0.28);
  ctx.fill();
  // canopy + mast
  ctx.fillStyle = '#7a4a21';
  ctx.beginPath();
  ctx.moveTo(-s * 0.42, -s * 0.1);
  ctx.quadraticCurveTo(0, -s * 0.78, s * 0.42, -s * 0.1);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a2210'; ctx.lineWidth = s * 0.045; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s * 0.55, -s * 0.12); ctx.lineTo(s * 0.55, -s * 0.85); ctx.stroke();
  ctx.fillStyle = '#f2a81d';
  ctx.beginPath();
  ctx.moveTo(s * 0.55, -s * 0.85); ctx.lineTo(s * 0.92, -s * 0.72); ctx.lineTo(s * 0.55, -s * 0.6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawNatureScene(ctx, W, sceneH, scene) {
  const u = Math.min(W, sceneH) / 1080;
  const horizon = sceneH * 0.47;
  const skyCols = scene === 'winter'
    ? ['#5ea9cf', '#f6c177', '#fff0d0'] : ['#0f8fd0', '#6fcdf5', '#e8fbff'];
  const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.15);
  sky.addColorStop(0, skyCols[0]); sky.addColorStop(0.62, skyCols[1]); sky.addColorStop(1, skyCols[2]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, sceneH);
  // sun + glow (top-right corner, or low over the winter horizon)
  const sunX = scene === 'winter' ? W * 0.8 : W * 0.98;
  const sunY = scene === 'winter' ? horizon * 0.72 : sceneH * 0.04;
  const sunR = (scene === 'winter' ? 62 : 92) * u;
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.2);
  glow.addColorStop(0, 'rgba(255,236,160,.85)'); glow.addColorStop(1, 'rgba(255,236,160,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - sunR * 3.2, sunY - sunR * 3.2, sunR * 6.4, sunR * 6.4);
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.ellipse(sunX, sunY, sunR, sunR, 0, 0, Math.PI * 2); ctx.fill();
  drawCloud(ctx, W * 0.16, sceneH * 0.3, 92 * u, 0.75);
  drawCloud(ctx, W * 0.62, sceneH * 0.1, 70 * u, 0.55);
  drawCloud(ctx, W * 0.9, sceneH * 0.34, 80 * u, 0.65);
  // distant hills + tree line
  ctx.fillStyle = scene === 'winter' ? '#7fae56' : '#3f9e4d';
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.bezierCurveTo(W * 0.22, horizon - 66 * u, W * 0.38, horizon + 8 * u, W * 0.58, horizon - 40 * u);
  ctx.bezierCurveTo(W * 0.78, horizon - 84 * u, W * 0.9, horizon - 6 * u, W, horizon - 34 * u);
  ctx.lineTo(W, horizon + 4 * u); ctx.lineTo(0, horizon + 4 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1e6b2e';
  for (let i = 0; i < 26; i += 1) {
    const tx = (i / 25) * W + Math.sin(i * 7.3) * 14 * u;
    const tr = (26 + ((i * 37) % 30)) * u;
    ctx.beginPath(); ctx.ellipse(tx, horizon - tr * 0.32, tr, tr * 0.78, 0, 0, Math.PI * 2); ctx.fill();
  }
  // field ground
  const ground = ctx.createLinearGradient(0, horizon, 0, sceneH);
  if (scene === 'winter') { ground.addColorStop(0, '#9cc45e'); ground.addColorStop(1, '#4d8a35'); }
  else { ground.addColorStop(0, '#63c74a'); ground.addColorStop(1, '#1e7a2e'); }
  ctx.fillStyle = ground; ctx.fillRect(0, horizon, W, sceneH - horizon);
  // perspective crop rows
  ctx.save();
  ctx.beginPath(); ctx.rect(0, horizon, W, sceneH - horizon); ctx.clip();
  for (let i = -8; i <= 8; i += 1) {
    ctx.strokeStyle = i % 2 ? 'rgba(10,70,25,.35)' : 'rgba(190,255,170,.28)';
    ctx.lineWidth = (i % 2 ? 7 : 11) * u;
    ctx.beginPath();
    ctx.moveTo(W * 0.5 + i * W * 0.035, horizon);
    ctx.lineTo(W * 0.5 + i * W * 0.19, sceneH);
    ctx.stroke();
  }
  // crop tufts, denser/bigger towards the viewer
  ctx.strokeStyle = 'rgba(16,90,32,.55)'; ctx.lineCap = 'round';
  for (let row = 0; row < 7; row += 1) {
    const t = row / 6;
    const y = horizon + (sceneH - horizon) * (0.1 + t * 0.86);
    const s = (10 + t * 30) * u;
    ctx.lineWidth = 3.4 * u + t * 3 * u;
    for (let i = 0; i < 16; i += 1) {
      const x = ((i + ((row * 37) % 10) / 10) / 15) * W + Math.sin(i * 12.9 + row * 4.1) * 18 * u;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - s * 0.4, y - s);
      ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.15);
      ctx.moveTo(x, y); ctx.lineTo(x + s * 0.4, y - s);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (scene === 'river') {
    // curved river band across the lower scene + boat + reeds
    const ry = sceneH * 0.74;
    const river = ctx.createLinearGradient(0, ry - 90 * u, 0, ry + 150 * u);
    river.addColorStop(0, '#57c4ee'); river.addColorStop(1, '#1177b8');
    ctx.fillStyle = river;
    ctx.beginPath();
    ctx.moveTo(0, ry - 40 * u);
    ctx.bezierCurveTo(W * 0.3, ry - 120 * u, W * 0.62, ry + 30 * u, W, ry - 66 * u);
    ctx.lineTo(W, ry + 150 * u);
    ctx.bezierCurveTo(W * 0.62, ry + 220 * u, W * 0.3, ry + 90 * u, 0, ry + 170 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 4 * u; ctx.lineCap = 'round';
    for (let i = 0; i < 9; i += 1) {
      const x = W * (0.06 + i * 0.11); const y = ry + Math.sin(i * 2.4) * 46 * u + 30 * u;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 62 * u, y); ctx.stroke();
    }
    drawBoat(ctx, W * 0.1, ry + 42 * u, 104 * u);
    ctx.strokeStyle = '#14532d'; ctx.lineWidth = 5 * u;
    for (let i = 0; i < 12; i += 1) {
      const x = W * (0.02 + i * 0.085); const y = ry + 168 * u + Math.sin(i * 3.1) * 16 * u;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 8 * u, y - 52 * u, x + 20 * u, y - 78 * u); ctx.stroke();
    }
  }
  if (scene === 'winter') {
    drawPalm(ctx, W * 0.045, sceneH * 0.98, sceneH * 0.52, u, 1);
    drawPalm(ctx, W * 0.965, sceneH * 0.98, sceneH * 0.46, u, -1);
    // mist bands
    [0.44, 0.58, 0.8].forEach((f, i) => {
      const mg = ctx.createLinearGradient(0, sceneH * f - 44 * u, 0, sceneH * f + 44 * u);
      mg.addColorStop(0, 'rgba(255,255,255,0)');
      mg.addColorStop(0.5, `rgba(255,255,255,${0.5 - i * 0.1})`);
      mg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, sceneH * f - 44 * u, W, 88 * u);
    });
  }
  if (scene === 'foliage') {
    const greens = ['#14532d', '#1e7a2e', '#2e9e44', '#57b93c'];
    for (let i = 0; i < 7; i += 1) {
      drawLeaf(ctx, W + 10 * u, -20 * u + i * 64 * u, (210 - i * 14) * u, Math.PI * (0.78 + i * 0.07), greens[i % 4], 0.95);
      drawLeaf(ctx, -10 * u, sceneH - 30 * u - i * 58 * u, (190 - i * 12) * u, -Math.PI * (0.12 + i * 0.06), greens[(i + 2) % 4], 0.95);
    }
    drawLeaf(ctx, W * 0.3, -26 * u, 170 * u, Math.PI * 0.42, greens[1], 0.9);
    drawLeaf(ctx, W * 0.52, -30 * u, 150 * u, Math.PI * 0.55, greens[2], 0.9);
  }
}
// Gold circular trust/origin seal with editable centre text.
function drawSeal(ctx, cx, cy, r, text) {
  ctx.save();
  ctx.shadowColor = 'rgba(60,35,0,.4)'; ctx.shadowBlur = r * 0.16; ctx.shadowOffsetY = r * 0.06;
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.15, cx, cy, r);
  g.addColorStop(0, '#ffe9a8'); g.addColorStop(0.55, '#f2c14e'); g.addColorStop(1, '#c98f16');
  ctx.beginPath();
  for (let i = 0; i < 72; i += 1) {
    const rad = i % 2 ? r * 0.94 : r;
    const a = (i / 72) * Math.PI * 2;
    const px = cx + Math.cos(a) * rad; const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff8e1';
  ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.8, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = Math.max(2, r * 0.028);
  ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.8, r * 0.8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.68, r * 0.68, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#c98f16';
  ctx.font = `800 ${r * 0.3}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★', cx, cy - r * 0.46);
  const lines = String(text || '').split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 3);
  const shown = lines.length ? lines : ['খাঁটি ও', 'প্রাকৃতিক'];
  let fs = r * (shown.length > 2 ? 0.27 : 0.32);
  ctx.font = `800 ${fs}px ${FONT}`;
  while (Math.max(...shown.map((l) => ctx.measureText(l).width)) > r * 1.24 && fs > 10) {
    fs *= 0.92; ctx.font = `800 ${fs}px ${FONT}`;
  }
  ctx.fillStyle = '#7a4a00';
  const lh = fs * 1.18;
  shown.forEach((l, i) => ctx.fillText(l, cx, cy + r * 0.14 + (i - (shown.length - 1) / 2) * lh));
}
// White footer strip: website (left) + phone (right).
function natureFooter(ctx, s, W, H, u) {
  const fh = Math.max(84 * u, H * 0.082);
  const y = H - fh;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, y, W, fh);
  ctx.fillStyle = '#1e7a2e'; ctx.fillRect(0, y, W, Math.max(4, 6 * u));
  const items = [];
  if ((s.website || '').trim()) items.push({ label: `🌐 ${s.website.trim()}`, align: 'left' });
  if ((s.phone || '').trim()) items.push({ label: `📞 ${s.phone.trim()}`, align: 'right' });
  ctx.fillStyle = '#14532d'; ctx.textBaseline = 'middle';
  items.forEach((it) => {
    let fs = 42 * u;
    ctx.font = `800 ${fs}px ${FONT}`;
    const maxW = items.length > 1 ? W * 0.46 : W - 96 * u;
    while (ctx.measureText(it.label).width > maxW && fs > 16 * u) { fs *= 0.94; ctx.font = `800 ${fs}px ${FONT}`; }
    ctx.textAlign = items.length > 1 ? it.align : 'center';
    const x = items.length > 1 ? (it.align === 'left' ? 48 * u : W - 48 * u) : W / 2;
    ctx.fillText(it.label, x, y + fh / 2 + 3 * u);
  });
  return y;
}
// Logo slot top-left: uploaded logo in a white card, else shop-name pill.
function natureLogo(ctx, s, u, logo) {
  const x = 44 * u; const y = 40 * u;
  ctx.save();
  ctx.shadowColor = 'rgba(0,40,10,.3)'; ctx.shadowBlur = 18 * u; ctx.shadowOffsetY = 6 * u;
  ctx.fillStyle = 'rgba(255,255,255,.96)';
  if (logo) {
    const w = 196 * u; const h = 124 * u;
    rr(ctx, x, y, w, h, 22 * u); ctx.fill();
    ctx.restore();
    const iw = logo.naturalWidth || logo.width; const ih = logo.naturalHeight || logo.height;
    const sc = Math.min((w - 28 * u) / iw, (h - 28 * u) / ih);
    ctx.drawImage(logo, x + (w - iw * sc) / 2, y + (h - ih * sc) / 2, iw * sc, ih * sc);
    return { w, h };
  }
  const shop = (s.shop || '').trim() || 'আপনার শপ';
  let fs = 44 * u;
  ctx.font = `800 ${fs}px ${FONT}`;
  while (ctx.measureText(shop).width > 300 * u && fs > 18 * u) { fs *= 0.94; ctx.font = `800 ${fs}px ${FONT}`; }
  const tw = ctx.measureText(shop).width;
  const w = tw + 104 * u; const h = 96 * u;
  rr(ctx, x, y, w, h, 48 * u); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#1e7a2e';
  ctx.beginPath(); ctx.ellipse(x + 48 * u, y + h / 2, 30 * u, 30 * u, 0, 0, Math.PI * 2); ctx.fill();
  drawLeaf(ctx, x + 34 * u, y + h / 2 + 12 * u, 30 * u, -0.7, '#ffffff');
  ctx.fillStyle = '#14532d';
  ctx.font = `800 ${fs}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(shop, x + 88 * u, y + h / 2 + 3 * u);
  return { w, h };
}
// Heavy two-tone headline: dark base colour, emphasis word(s) orange/red,
// white halo so it stays readable over sky/foliage. Whole words only.
function emphasisHeadline(ctx, s, x, y, maxW, u, align, ink, accent, startSize, maxLines) {
  const tokens = parseEmphasis(s.headline);
  if (!tokens.length) return y;
  let size = startSize * u;
  let lines = [];
  for (let attempt = 0; attempt < 16; attempt += 1) {
    ctx.font = `800 ${size}px ${FONT}`;
    const spaceW = ctx.measureText(' ').width;
    lines = []; let line = []; let lineW = 0;
    for (let ti = 0; ti < tokens.length; ti += 1) {
      const tok = tokens[ti];
      const w = ctx.measureText(tok.text).width;
      if (line.length && lineW + spaceW + w > maxW) { lines.push(line); line = []; lineW = 0; }
      lineW += (line.length ? spaceW : 0) + w;
      line.push({ ...tok, w });
    }
    if (line.length) lines.push(line);
    const widest = Math.max(...lines.map((l) => l.reduce((a, t) => a + t.w, 0) + spaceW * (l.length - 1)));
    if ((lines.length <= maxLines && widest <= maxW) || size <= 20 * u) break;
    size *= 0.93;
  }
  lines = lines.slice(0, maxLines);
  ctx.font = `800 ${size}px ${FONT}`;
  const spaceW = ctx.measureText(' ').width;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  lines.forEach((line, li) => {
    const total = line.reduce((a, t) => a + t.w, 0) + spaceW * (line.length - 1);
    let cx = align === 'center' ? x + (maxW - total) / 2 : align === 'right' ? x + maxW - total : x;
    const ly = y + li * size * 1.16;
    line.forEach((tok) => {
      ctx.strokeStyle = 'rgba(255,255,255,.92)';
      ctx.lineWidth = size * 0.16;
      ctx.strokeText(tok.text, cx, ly);
      ctx.fillStyle = tok.emphasis ? accent : ink;
      ctx.fillText(tok.text, cx, ly);
      cx += tok.w + spaceW;
    });
  });
  return y + lines.length * size * 1.16;
}
function natureSubPill(ctx, s, x, y, maxW, u, align) {
  if (!(s.sub || '').trim()) return y;
  let fs = 36 * u;
  ctx.font = `700 ${fs}px ${FONT}`;
  while (ctx.measureText(s.sub.trim()).width > maxW - 56 * u && fs > 17 * u) { fs *= 0.94; ctx.font = `700 ${fs}px ${FONT}`; }
  const w = Math.min(maxW, ctx.measureText(s.sub.trim()).width + 56 * u);
  const h = fs * 1.7;
  const px = align === 'center' ? x + (maxW - w) / 2 : align === 'right' ? x + maxW - w : x;
  ctx.save();
  ctx.shadowColor = 'rgba(0,40,10,.25)'; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 5 * u;
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  rr(ctx, px, y, w, h, h / 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#14532d';
  ctx.font = `700 ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(s.sub.trim(), px + w / 2, y + h / 2 + 2 * u);
  return y + h;
}
// Hero packshot: uploaded photo contained large (cutout or framed by its own
// edges) or the original placeholder motif, both over a soft ground shadow.
function heroPackshot(ctx, img, motif, cx, cy, w, h, th, zoom, u) {
  // Ground shadow sits under the actual product bottom (not the zone box).
  const motifS = Math.min(w * 1.45, h * 1.02);
  const bottomFactor = { jar: 0.34, bottle: 0.42, pot: 0.46 }[motif] || 0.43;
  let shadowY = cy + motifS * bottomFactor;
  let shadowW = motifS * 0.3;
  let dw = 0; let dh = 0;
  if (img) {
    const iw = img.naturalWidth || img.width; const ih = img.naturalHeight || img.height;
    const sc = Math.min(w / iw, h / ih) * Math.min(zoom || 1, 1.6);
    dw = iw * sc; dh = ih * sc;
    shadowY = cy + dh / 2 + 8 * u;
    shadowW = dw * 0.36;
  }
  ctx.save();
  ctx.fillStyle = 'rgba(0,45,12,.32)';
  ctx.beginPath();
  ctx.ellipse(cx, shadowY, shadowW, Math.max(13 * u, h * 0.03), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (img) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,35,8,.45)'; ctx.shadowBlur = 34 * u; ctx.shadowOffsetY = 16 * u;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(2, 4 * u);
    rr(ctx, cx - dw / 2, cy - dh / 2, dw, dh, 18 * u); ctx.stroke();
  } else {
    ctx.save();
    ctx.shadowColor = 'rgba(0,35,8,.35)'; ctx.shadowBlur = 26 * u; ctx.shadowOffsetY = 14 * u;
    drawMotif(ctx, motif, cx, cy, motifS, th);
    ctx.restore();
  }
}
function natureBullets(ctx, s, x, anchorY, maxW, u, fromTop = false) {
  if (!s.showBullets) return;
  const items = String(s.bullets || '').split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 3);
  let y = anchorY;
  (fromTop ? items : [...items].reverse()).forEach((item) => {
    let fs = 32 * u;
    ctx.font = `700 ${fs}px ${FONT}`;
    while (ctx.measureText(item).width > maxW - 92 * u && fs > 16 * u) { fs *= 0.94; ctx.font = `700 ${fs}px ${FONT}`; }
    const w = ctx.measureText(item).width + 92 * u;
    const h = fs * 1.75;
    if (!fromTop) y -= h + 12 * u;
    ctx.fillStyle = 'rgba(255,255,255,.94)';
    rr(ctx, x, y, w, h, h / 2); ctx.fill();
    ctx.fillStyle = '#1e7a2e';
    ctx.beginPath(); ctx.ellipse(x + 34 * u, y + h / 2, 17 * u, 17 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = `800 ${22 * u}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✓', x + 34 * u, y + h / 2 + 1 * u);
    ctx.fillStyle = '#14532d'; ctx.font = `700 ${fs}px ${FONT}`; ctx.textAlign = 'left';
    ctx.fillText(item, x + 62 * u, y + h / 2 + 2 * u);
    if (fromTop) y += h + 12 * u;
  });
}
function naturePricePill(ctx, s, x, bottomY, u) {
  if (!s.showPrice || !(s.newPrice || '').trim()) return bottomY;
  const badge = priceBadge(s.oldPrice, s.newPrice);
  const old = badge && (s.oldPrice || '').trim() ? `৳${bn(s.oldPrice)}` : '';
  const now = `৳${bn(s.newPrice)}`;
  ctx.font = `800 ${54 * u}px ${FONT}`;
  const nowW = ctx.measureText(now).width;
  ctx.font = `600 ${34 * u}px ${FONT}`;
  const oldW = old ? ctx.measureText(old).width + 20 * u : 0;
  const w = nowW + oldW + 64 * u; const h = 92 * u;
  const y = bottomY - h;
  ctx.save();
  ctx.shadowColor = 'rgba(0,40,10,.3)'; ctx.shadowBlur = 16 * u; ctx.shadowOffsetY = 6 * u;
  ctx.fillStyle = '#ffffff'; rr(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.restore();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  let tx = x + 32 * u;
  if (old) {
    ctx.font = `600 ${34 * u}px ${FONT}`; ctx.fillStyle = '#7c8a7c';
    ctx.fillText(old, tx, y + h / 2);
    ctx.strokeStyle = '#d84315'; ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.moveTo(tx - 3 * u, y + h / 2 + 6 * u);
    ctx.lineTo(tx + oldW - 23 * u, y + h / 2 - 8 * u); ctx.stroke();
    tx += oldW;
  }
  ctx.font = `800 ${54 * u}px ${FONT}`; ctx.fillStyle = '#e65100';
  ctx.fillText(now, tx, y + h / 2 + 2 * u);
  return y;
}
function natureCtaPill(ctx, s, cx, cy, u) {
  if (s.showCta === false) return;
  const cta = (s.cta || 'অর্ডার করুন').trim();
  if (!cta) return;
  let fs = 42 * u;
  ctx.font = `800 ${fs}px ${FONT}`;
  while (ctx.measureText(cta).width > 520 * u && fs > 18 * u) { fs *= 0.94; ctx.font = `800 ${fs}px ${FONT}`; }
  const w = ctx.measureText(cta).width + 96 * u; const h = 88 * u;
  ctx.save();
  ctx.shadowColor = 'rgba(90,25,0,.45)'; ctx.shadowBlur = 20 * u; ctx.shadowOffsetY = 8 * u;
  const g = ctx.createLinearGradient(cx - w / 2, cy, cx + w / 2, cy);
  g.addColorStop(0, '#f26d1d'); g.addColorStop(1, '#d84315');
  ctx.fillStyle = g; rr(ctx, cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff'; ctx.font = `800 ${fs}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(cta, cx, cy + 3 * u);
}
function drawNaturePoster(ctx, W, H, s, assets, tpl, th) {
  const u = Math.min(W, H) / 1080;
  const land = W > H;
  const pad = 52 * u;
  const fh = Math.max(84 * u, H * 0.082);
  const footerTop = H - fh;
  drawNatureScene(ctx, W, footerTop, tpl.scene);
  const logo = natureLogo(ctx, s, u, assets.logo);
  const sealR = (tpl.sealBig ? 140 : 112) * u;

  if (land) {
    // Landscape: headline left under the logo, hero right, seal bottom-right.
    const tx = pad; const tw = W * 0.5;
    let y = 40 * u + logo.h + 34 * u;
    y = emphasisHeadline(ctx, s, tx, y, tw, u, 'left', tpl.headInk, tpl.headAccent, 88, 3) + 18 * u;
    natureSubPill(ctx, s, tx, y, tw, u, 'left');
    const heroCx = W * 0.76; const heroCy = footerTop * 0.57;
    if (tpl.combo) {
      heroPackshot(ctx, assets.product, tpl.motif, heroCx - W * 0.09, heroCy, W * 0.23, footerTop * 0.68, th, s.zoom, u);
      heroPackshot(ctx, assets.product2 || assets.product, 'bottle', heroCx + W * 0.09, heroCy, W * 0.23, footerTop * 0.68, th, s.zoom, u);
    } else {
      heroPackshot(ctx, assets.product, tpl.motif, heroCx, heroCy, W * 0.34, footerTop * 0.72, th, s.zoom, u);
    }
    if (s.showSeal !== false) drawSeal(ctx, W - sealR - 34 * u, footerTop - sealR - 26 * u, sealR, s.sealText);
    discountBadge(ctx, s, W - 118 * u, 150 * u, 92 * u, th);
    natureBullets(ctx, s, tx, footerTop - 150 * u, tw, u);
    naturePricePill(ctx, s, tx, footerTop - 28 * u, u);
    natureCtaPill(ctx, s, tx + (s.showPrice && (s.newPrice || '').trim() ? 580 * u : 220 * u), footerTop - 72 * u, u);
    natureFooter(ctx, s, W, H, u);
    return;
  }

  // Square / portrait / story: headline top-right/centre beside the logo,
  // hero packshot centre-foreground, seal bottom-right, white footer.
  // Headline column starts right of the logo slot (wide shop names push it).
  const hx = Math.min(W * 0.52, Math.max(W * 0.345, 44 * u + logo.w + 18 * u));
  const hw = W - hx - pad;
  let y = 42 * u;
  y = emphasisHeadline(ctx, s, hx, y, hw, u, 'center', tpl.headInk, tpl.headAccent, 88, 3) + 16 * u;
  y = natureSubPill(ctx, s, hx, y, hw, u, 'center') + 18 * u;
  const heroTop = Math.max(y, footerTop * 0.29);
  const heroBottom = footerTop - (s.showCta === false ? 26 * u : 132 * u);
  const heroH = Math.min(heroBottom - heroTop, W * 1.12);
  const heroCy = heroTop + (heroBottom - heroTop) / 2;
  if (tpl.combo) {
    const hwEach = W * 0.52;
    heroPackshot(ctx, assets.product, tpl.motif, W * 0.31, heroCy, hwEach, heroH, th, s.zoom, u);
    heroPackshot(ctx, assets.product2 || assets.product, 'bottle', W * 0.69, heroCy, hwEach, heroH, th, s.zoom, u);
  } else {
    heroPackshot(ctx, assets.product, tpl.motif, W / 2, heroCy, Math.min(W * 0.8, heroH * 1.08), heroH, th, s.zoom, u);
  }
  if (s.showSeal !== false) drawSeal(ctx, W - sealR - 36 * u, footerTop - sealR - 30 * u, sealR, s.sealText);
  discountBadge(ctx, s, 122 * u, 252 * u, 94 * u, th);
  // Opt-in bullets sit in the empty left column under the logo/badge.
  natureBullets(ctx, s, pad, (s.showBadge === false ? 196 : 392) * u, W * 0.44, u, true);
  naturePricePill(ctx, s, pad, footerTop - 28 * u, u);
  natureCtaPill(ctx, s, s.showPrice && (s.newPrice || '').trim() ? W * 0.6 : W / 2, footerTop - 66 * u, u);
  natureFooter(ctx, s, W, H, u);
}

// ── poster renderer (pure canvas; exported for tests / harness) ──────────
export function drawPoster(ctx, W, H, s, assets = {}) {
  const tpl = templateById(s.templateId);
  const th = themeById(s.themeId);
  const u = Math.min(W, H) / 1080;
  const land = W > H;
  const pad = 56 * u;
  if (tpl.nature) { drawNaturePoster(ctx, W, H, s, assets, tpl, th); return; }
  backdrop(ctx, W, H, th, tpl);
  const barTop = ctaBar(ctx, s, W, H, u, th);
  const top = header(ctx, s, W, u, th, assets.logo);
  const contentH = barTop - top;

  const headline = (x, y, maxW, align = 'left', size = 76, maxLines = 3) => {
    const { lines, size: fs } = fitLines(ctx, s.headline, maxW, size * u, 800, maxLines);
    ctx.font = `800 ${fs}px ${FONT}`;
    return drawLines(ctx, lines, x, y, fs, 1.18, th.ink, align);
  };
  const sub = (x, y, maxW, align = 'left') => {
    if (!(s.sub || '').trim()) return y;
    const { lines, size: fs } = fitLines(ctx, s.sub, maxW, 38 * u, 600, 2);
    ctx.font = `600 ${fs}px ${FONT}`;
    return drawLines(ctx, lines, x, y, fs, 1.25, th.sub, align);
  };
  const accentRule = (x, y, align = 'left') => {
    ctx.fillStyle = th.accent2;
    const w = 120 * u;
    rr(ctx, align === 'center' ? x - w / 2 : x, y, w, 10 * u, 5 * u); ctx.fill();
    return y + 30 * u;
  };

  if (land) {
    // Landscape: product right, text left (all templates share the split,
    // frame/motif/badge keep each template's identity).
    const imgW = Math.min(W * 0.4, contentH * 0.94);
    const imgH = tpl.frame === 'circle' ? imgW : Math.min(contentH * 0.94, imgW * 1.08);
    const ix = W - pad - imgW; const iy = top + (contentH - imgH) / 2;
    drawProduct(ctx, assets.product, tpl.motif, tpl.frame, ix, iy, imgW, imgH, th, s.zoom);
    discountBadge(ctx, s, ix + imgW * 0.06, iy + imgH * 0.08, 92 * u, th);
    const tx = pad; const tw = ix - pad - 48 * u;
    let y = top + 26 * u;
    y = headline(tx, y, tw, 'left', 96) + 16 * u;
    y = accentRule(tx, y);
    y = sub(tx, y, tw) + 26 * u;
    y = bulletList(ctx, s, tx, y, tw, u, th, 42, 3) + 10 * u;
    priceBlock(ctx, s, tx, Math.min(y, barTop - 185 * u), u, th, 'left', 82);
    return;
  }

  // Square / portrait / story layouts per template family.
  const tall = H / W > 1.35;
  const imgZoneH = contentH * (tall ? 0.46 : 0.44);

  if (tpl.id === 'combo') {
    let y = top + 10 * u;
    y = headline(W / 2, y, W - pad * 2, 'center', 72, 2) + 10 * u;
    y = sub(W / 2, y, W - pad * 2, 'center') + 24 * u;
    const d = Math.min(W * 0.38, imgZoneH * 0.98);
    const cy = y + d / 2;
    drawProduct(ctx, assets.product, tpl.motif, 'circle', W / 2 - d * 0.92, cy - d / 2, d, d, th, s.zoom);
    drawProduct(ctx, assets.product2 || assets.product, 'bottle', 'circle', W / 2 - d * 0.08, cy - d / 2, d, d, th, s.zoom);
    // plus badge between the two
    ctx.fillStyle = th.accent;
    ctx.beginPath(); ctx.ellipse(W / 2, cy, 44 * u, 44 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 ${52 * u}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('+', W / 2, cy + 3 * u);
    discountBadge(ctx, s, W - pad - 64 * u, y + 64 * u, 92 * u, th);
    y += d + 30 * u;
    bulletList(ctx, s, pad, y, W * 0.58, u, th, 34, 3);
    priceBlock(ctx, s, W - pad, y, u, th, 'right', 68);
    return;
  }

  if (tpl.id === 'benefits' || tpl.id === 'honeyOrganic') {
    // Product right, benefit list left (portrait/square split).
    const imgW = W * 0.44;
    const imgH = tpl.frame === 'circle' ? imgW : Math.min(contentH * 0.72, imgW * 1.35);
    const ix = W - pad - imgW; const iy = top + (contentH - imgH) / 2 - 30 * u;
    drawProduct(ctx, assets.product, tpl.motif, tpl.frame, ix, iy, imgW, imgH, th, s.zoom);
    discountBadge(ctx, s, ix + 34 * u, iy + 72 * u, 86 * u, th);
    const tw = ix - pad - 40 * u;
    let y = top + 16 * u;
    y = headline(pad, y, tw, 'left', 66) + 12 * u;
    y = accentRule(pad, y);
    y = sub(pad, y, tw) + 30 * u;
    y = bulletList(ctx, s, pad, y, tw, u, th, 35, 4) + 10 * u;
    priceBlock(ctx, s, pad, Math.min(y, barTop - 165 * u), u, th, 'left', 66);
    return;
  }

  if (tpl.id === 'priceDrop' || tpl.id === 'launch') {
    let y = top + 8 * u;
    y = headline(W / 2, y, W - pad * 2, 'center', 74, 2) + 8 * u;
    y = sub(W / 2, y, W - pad * 2, 'center') + 22 * u;
    const imgW = Math.min(W * 0.62, imgZoneH * 1.15);
    const imgH = imgZoneH;
    const ix = (W - imgW) / 2;
    drawProduct(ctx, assets.product, tpl.motif, tpl.frame, ix, y, imgW, imgH, th, s.zoom);
    discountBadge(ctx, s, ix + imgW - 16 * u, y + 92 * u, 112 * u, th);
    y += imgH + 26 * u;
    // big price card
    if (s.showPrice && (s.newPrice || '').trim()) {
      const cardH = Math.min(190 * u, barTop - y - 16 * u);
      if (cardH > 90 * u) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 24 * u; ctx.shadowOffsetY = 8 * u;
        ctx.fillStyle = th.card;
        rr(ctx, pad, y, W - pad * 2, cardH, 28 * u); ctx.fill();
        ctx.restore();
        priceBlock(ctx, s, W / 2, y + (cardH - 150 * u) / 2 + 6 * u, u, th, 'center', 84);
      }
    }
    return;
  }

  // Default stacked family: heroFood, menuItem, eidFestival, delivery,
  // generalOffer, clothing, gadget — headline top, product centre,
  // bullets + price row above the CTA bar.
  let y = top + 6 * u;
  y = headline(W / 2, y, W - pad * 2, 'center', tpl.id === 'clothing' ? 68 : 74, 2) + 8 * u;
  y = accentRule(W / 2, y, 'center');
  y = sub(W / 2, y, W - pad * 2, 'center') + 20 * u;
  const avail = barTop - y;
  const imgH = Math.min(avail * (tall ? 0.68 : 0.62), W * (tpl.frame === 'arch' ? (tall ? 1.05 : 0.78) : 0.66));
  const imgW = tpl.frame === 'circle' ? imgH : Math.min(W - pad * 2, imgH * (tpl.id === 'clothing' ? 0.78 : 1.12));
  const ix = (W - imgW) / 2;
  drawProduct(ctx, assets.product, tpl.motif, tpl.frame, ix, y, imgW, imgH, th, s.zoom);
  discountBadge(ctx, s, ix + imgW - 14 * u, y + 88 * u, 94 * u, th);
  y += imgH + 28 * u;
  // bullets left, price right
  const priceW = s.showPrice && (s.newPrice || '').trim() ? W * 0.34 : 0;
  bulletList(ctx, s, pad, y, W - pad * 2 - priceW, u, th, tall ? 40 : 34, tall ? 4 : 3);
  if (priceW) priceBlock(ctx, s, W - pad, y, u, th, 'right', tall ? 76 : 64);
}

export function ensureFonts() {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const sample = 'খাঁটি মধু অর্ডার করুন ১২৩';
  return Promise.all([
    document.fonts.load('800 40px "Noto Sans Bengali"', sample),
    document.fonts.load('600 40px "Noto Sans Bengali"', sample),
    document.fonts.load('800 40px "Hind Siliguri"', sample),
    document.fonts.load('600 40px "Hind Siliguri"', sample),
  ]).then(() => document.fonts.ready);
}

export function exportName(s, size, ext) {
  const base = (s.shop || 'business-ad').trim().replace(/\s+/g, '-').slice(0, 40) || 'business-ad';
  return `${base}-${s.templateId}-${size.w}x${size.h}.${ext}`;
}

// ── tool UI ──────────────────────────────────────────────────────────────
export function mount(root) {
  const stored = U.store.get('adimage', {}) || {};
  let s = { ...DEFAULT_STATE, ...stored };
  if (!TEMPLATES.some((t) => t.id === s.templateId)) s.templateId = DEFAULT_STATE.templateId;
  // Saved state from before the nature family has no badge/CTA/seal toggles:
  // apply the selected template's defaults once.
  if (stored.showBadge === undefined && templateById(s.templateId).nature) {
    s = { ...stateForTemplate(s, s.templateId), headline: s.headline, sub: s.sub, bullets: s.bullets };
  }
  if (!THEMES.some((t) => t.id === s.themeId)) s.themeId = DEFAULT_STATE.themeId;
  if (!SIZES.some((t) => t.id === s.sizeId)) s.sizeId = DEFAULT_STATE.sizeId;
  const assets = { product: null, product2: null, logo: null };
  const files = { product: null, product2: null, logo: null };
  let ai = { product: '', price: '', options: [], note: '', loading: false };
  let bgBusy = false;

  root.innerHTML = `
    <p class="sub">Make Bangla business posters in minutes — add a product photo, set the text, download PNG/JPG. Everything is made in your browser. (বাংলা বিজনেস পোস্টার মিনিটেই।)</p>
    <div class="card"><h3>1. Choose a template (টেমপ্লেট বেছে নিন)</h3><div class="gal" data-gal></div></div>
    <div class="split">
      <div class="col">
        <div class="card"><h3>2. Photo (ছবি)</h3><div class="col">
          <label>Product / food photo (প্রোডাক্টের ছবি)<input type="file" accept="image/*" data-file="product"></label>
          <div class="row">
            <button class="sec small" data-bgremove>✂️ Remove background (AI · ব্যাকগ্রাউন্ড সরান)</button>
            <button class="sec small" data-clear="product">Remove photo (মুছুন)</button>
          </div>
          <div class="small muted" data-bgnote>Without a photo a sample image shows. Removing the background seats the product cleanly in the frame (the model downloads the first time).</div>
          <label>Second product — for combo deals (দ্বিতীয় প্রোডাক্ট)<input type="file" accept="image/*" data-file="product2"></label>
          <label>Logo (optional · লোগো)<input type="file" accept="image/*" data-file="logo"></label>
          ${U.range('zoom', 'Photo zoom (ছবি জুম)', 1, 2.5, 0.05, s.zoom)}
        </div></div>
        <div class="card"><h3>3. Text (লেখা)</h3><div class="col">
          <label>Headline (হেডলাইন)<input data-k="headline" value="${U.esc(s.headline)}"></label>
          <div class="small muted">On nature templates, write *word* to colour that word orange/red; without it, the last word is coloured.</div>
          <label>Sub-headline (সাব-হেডলাইন)<input data-k="sub" value="${U.esc(s.sub)}"></label>
          <label>Benefits / bullets — one per line (উপকারিতা)<textarea data-k="bullets" rows="4">${U.esc(s.bullets)}</textarea></label>
          <div class="grid2" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
            <label>Old price ৳ (আগের দাম)<input data-k="oldPrice" value="${U.esc(s.oldPrice)}"></label>
            <label>New price ৳ (এখনকার দাম)<input data-k="newPrice" value="${U.esc(s.newPrice)}"></label>
          </div>
          <div class="grid2" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
            <label>Badge text — empty = auto discount (ব্যাজ)<input data-k="badge" value="${U.esc(s.badge)}" placeholder="Example: ৩০% ছাড়"></label>
            <label>CTA button (বোতাম)<input data-k="cta" value="${U.esc(s.cta)}"></label>
          </div>
          <div class="grid2" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
            <label>Shop name (শপের নাম)<input data-k="shop" value="${U.esc(s.shop)}"></label>
            <label>Phone / WhatsApp (ফোন)<input data-k="phone" value="${U.esc(s.phone)}"></label>
          </div>
          <div class="grid2" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
            <label>Website — nature poster footer (ওয়েবসাইট)<input data-k="website" value="${U.esc(s.website)}" placeholder="www.yourshop.com"></label>
            <label>Trust-seal text — one part per line (সিলের লেখা)<textarea data-k="sealText" rows="2">${U.esc(s.sealText)}</textarea></label>
          </div>
          <div class="row" style="flex-wrap:wrap">
            <label class="chk"><input type="checkbox" data-k="showPrice" ${s.showPrice ? 'checked' : ''}> Show price (দাম দেখান)</label>
            <label class="chk"><input type="checkbox" data-k="showBullets" ${s.showBullets ? 'checked' : ''}> Show bullets (বুলেট দেখান)</label>
            <label class="chk"><input type="checkbox" data-k="showBadge" ${s.showBadge ? 'checked' : ''}> Discount badge (ছাড়ের ব্যাজ)</label>
            <label class="chk"><input type="checkbox" data-k="showSeal" ${s.showSeal ? 'checked' : ''}> Trust seal (আস্থার সিল)</label>
            <label class="chk"><input type="checkbox" data-k="showCta" ${s.showCta ? 'checked' : ''}> CTA button (বোতাম)</label>
          </div>
          <div class="small muted">On nature templates the price/discount badge and CTA button are off by default and the trust seal is on — switch them here if needed.</div>
        </div></div>
        <div class="card"><h3>✨ AI copy writer (AI দিয়ে লেখা)</h3><div class="col" data-ai></div></div>
        <div class="card"><h3>4. Colour & size (রঙ ও সাইজ)</h3><div class="col">
          <div class="row" data-themes></div>
          <label>Size (সাইজ)<select data-k="sizeId">${SIZES.map((z) => `<option value="${z.id}" ${z.id === s.sizeId ? 'selected' : ''}>${z.label}</option>`).join('')}</select></label>
          <div class="row">
            <button data-dl="png">⬇ Download PNG (ডাউনলোড)</button>
            <button class="sec" data-dl="jpg">⬇ Download JPG (ডাউনলোড)</button>
          </div>
          <div class="small muted">Use 1080×1080 or 1080×1350 for Facebook posts, 1080×1920 for stories.</div>
        </div></div>
      </div>
      <div class="card"><h3>Preview (প্রিভিউ)</h3><div class="preview"><canvas data-preview></canvas></div>
      <div class="small muted" style="margin-top:8px" data-pvnote></div></div>
    </div>`;

  const $ = (sel) => root.querySelector(sel);
  const preview = $('[data-preview]');
  const gal = $('[data-gal]');

  const persist = () => U.store.set('adimage', {
    templateId: s.templateId, themeId: s.themeId, sizeId: s.sizeId, headline: s.headline,
    sub: s.sub, bullets: s.bullets, oldPrice: s.oldPrice, newPrice: s.newPrice, cta: s.cta,
    shop: s.shop, phone: s.phone, badge: s.badge, zoom: s.zoom,
    website: s.website, sealText: s.sealText,
    showPrice: s.showPrice, showBullets: s.showBullets,
    showBadge: s.showBadge, showCta: s.showCta, showSeal: s.showSeal,
  });

  function renderPreview() {
    const size = sizeById(s.sizeId);
    const scale = 720 / Math.max(size.w, size.h);
    preview.width = Math.round(size.w * scale);
    preview.height = Math.round(size.h * scale);
    drawPoster(preview.getContext('2d'), preview.width, preview.height, s, assets);
    $('[data-pvnote]').textContent = `${templateById(s.templateId).name} · ${themeById(s.themeId).name} · export ${size.w}×${size.h}`;
  }
  function renderGallery() {
    gal.innerHTML = '';
    TEMPLATES.forEach((t) => {
      const wrap = U.el(`<div style="cursor:pointer;text-align:center">
        <canvas width="540" height="540" style="width:100%;border-radius:12px;border:3px solid ${t.id === s.templateId ? 'var(--sf-acc)' : 'transparent'}"></canvas>
        <div class="small" style="font-weight:700;margin-top:4px">${U.esc(t.name)}</div>
        <div class="small muted">${U.esc(t.desc)}</div></div>`);
      const cv = wrap.querySelector('canvas');
      // Append BEFORE drawing: canvas text drawn while the node still lives
      // in <template> content does not render (shapes do, fillText doesn't).
      gal.append(wrap);
      // Selected template previews with the live toggles; others preview
      // with their own family defaults (nature: badge/CTA off, seal on).
      const previewState = t.id === s.templateId
        ? { ...s }
        : { ...stateForTemplate(s, t.id), themeId: t.theme };
      drawPoster(cv.getContext('2d'), 540, 540, previewState, assets);
      wrap.onclick = () => {
        // Switching applies the template family's toggle defaults (nature
        // posters start badge/CTA-off + seal-on; studio layouts badge-on).
        Object.assign(s, stateForTemplate(s, t.id));
        // First switch to a template loads its sample copy only if the user
        // has not typed their own headline yet (still on a sample).
        const onSample = TEMPLATES.some((x) => x.sample.headline === s.headline) || s.headline === DEFAULT_STATE.headline;
        if (onSample) { s.headline = t.sample.headline; s.sub = t.sample.sub; s.bullets = t.sample.bullets; s.themeId = t.theme; }
        syncInputs();
        persist(); renderGallery(); renderThemes(); renderPreview();
      };
    });
  }
  function renderThemes() {
    const box = $('[data-themes]');
    box.innerHTML = '';
    THEMES.forEach((t) => {
      const b = U.el(`<button class="sec small" title="${U.esc(t.name)}" style="display:flex;align-items:center;gap:6px;${t.id === s.themeId ? 'outline:2px solid var(--sf-acc)' : ''}">
        <span style="width:16px;height:16px;border-radius:50%;background:linear-gradient(135deg,${t.accent} 50%,${t.accent2} 50%);display:inline-block"></span>${U.esc(t.name)}</button>`);
      b.onclick = () => { s.themeId = t.id; persist(); renderThemes(); renderGallery(); renderPreview(); };
      box.append(b);
    });
  }
  function syncInputs() {
    root.querySelectorAll('[data-k]').forEach((e) => {
      const k = e.dataset.k;
      if (e.type === 'checkbox') e.checked = !!s[k]; else e.value = s[k];
    });
    const show = root.querySelector('[data-show="zoom"]');
    if (show) show.textContent = s.zoom;
  }
  function drawAi() {
    const box = $('[data-ai]');
    const opts = ai.options.map((o, i) => `<div style="border:1px solid var(--sf-line);border-radius:12px;padding:10px">
      <div style="font-weight:700">${U.esc(o.headline)}</div>
      <div class="small muted">${U.esc(o.hook)} · ${U.esc(o.cta)}</div>
      <button class="sec small" data-aiuse="${i}" style="margin-top:6px">Use this (এটা ব্যবহার করুন)</button></div>`).join('');
    box.innerHTML = `
      <label>Product / service name (পণ্য / সেবা)<input data-ai-in="product" value="${U.esc(ai.product)}" placeholder="Example: খাঁটি সরিষার তেল"></label>
      <label>Price (দাম)<input data-ai-in="price" value="${U.esc(ai.price)}" placeholder="Example: ৮৫০ টাকা"></label>
      <button data-aiwrite ${ai.loading ? 'disabled' : ''}>${ai.loading ? 'AI is writing…' : '✨ Write 3 headlines (৩টি হেডলাইন)'}</button>
      ${ai.note ? `<div class="small muted">${U.esc(ai.note)}</div>` : ''}${opts}`;
    box.querySelectorAll('[data-ai-in]').forEach((e) => { e.oninput = () => { ai[e.dataset.aiIn] = e.value; }; });
    const write = box.querySelector('[data-aiwrite]');
    if (write) write.onclick = writeAiCopy;
    box.querySelectorAll('[data-aiuse]').forEach((b) => {
      b.onclick = () => {
        const o = ai.options[+b.dataset.aiuse];
        if (!o) return;
        s.headline = o.headline; s.sub = o.hook; s.cta = o.cta || s.cta;
        syncInputs(); persist(); renderGallery(); renderPreview();
        U.toast('Copy applied ✓ (লেখা বসানো হয়েছে)');
      };
    });
  }
  async function writeAiCopy() {
    if (ai.loading) return;
    ai.loading = true; ai.note = ''; drawAi();
    const runAi = async (prompt) => {
      // Same lazy site-AI-router pattern as Video Maker's ad copy:
      // runVisionAi in text mode, enabled free providers only, user keys first.
      const { runVisionAi } = await import('../../services/aiApi');
      const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
      return runVisionAi(prompt, PNG1, 'image/png', { textMode: true, maxTokens: 900, providers: ['cloudflare', 'groq', 'gemini', 'openrouter'], providersMessage: 'No enabled free AI provider key found. (কোনো ফ্রি AI কী পাওয়া যায়নি।)' });
    };
    const r = await aiAdCopy({ product: ai.product, price: ai.price, templateName: templateById(s.templateId).name, runAi });
    ai.loading = false; ai.options = r.options;
    ai.note = r.error || 'Press "Use this" on the option you like.';
    drawAi();
  }

  root.addEventListener('input', (e) => {
    const k = e.target.dataset && e.target.dataset.k;
    if (!k) return;
    if (e.target.type === 'checkbox') s[k] = e.target.checked;
    else if (k === 'zoom') s[k] = parseFloat(e.target.value) || 1;
    else s[k] = e.target.value;
    persist(); renderPreview();
    if (['headline', 'sub', 'shop', 'phone', 'website', 'sealText'].includes(k)
      || e.target.type === 'checkbox') renderGallery();
  });
  U.bindShow(root);

  root.querySelectorAll('[data-file]').forEach((inp) => {
    inp.onchange = async () => {
      const f = inp.files && inp.files[0];
      inp.value = '';
      if (!f) return;
      try {
        assets[inp.dataset.file] = await U.fileToImage(f);
        files[inp.dataset.file] = f;
        renderGallery(); renderPreview();
        U.toast('Photo added ✓ (ছবি বসানো হয়েছে)');
      } catch { U.toast('Could not read that photo — try another one'); }
    };
  });
  root.querySelector('[data-clear="product"]').onclick = () => {
    assets.product = null; files.product = null;
    renderGallery(); renderPreview();
  };
  root.querySelector('[data-bgremove]').onclick = async (e) => {
    if (bgBusy) return;
    if (!files.product) { U.toast('Add a product photo first (আগে ছবি দিন)'); return; }
    bgBusy = true;
    const btn = e.currentTarget;
    const note = $('[data-bgnote]');
    btn.disabled = true;
    try {
      // Clean reuse of the BG Remover engine (@imgly/background-removal),
      // lazy-loaded only on click so the tool page stays light.
      const { removeBackground } = await import('@imgly/background-removal');
      const blob = await removeBackground(files.product, {
        output: { format: 'image/png', quality: 1 },
        progress: (key, current, total) => {
          const pct = total ? Math.min(99, Math.round((current / total) * 100)) : 0;
          note.textContent = key.startsWith('fetch')
            ? `Downloading the AI model… ${pct}% (first time only)`
            : `Removing background… ${pct}%`;
        },
      });
      assets.product = await U.loadImage(URL.createObjectURL(blob));
      note.textContent = 'Background removed ✓ The product now sits cleanly in the frame.';
      renderGallery(); renderPreview();
    } catch {
      note.textContent = 'Background removal failed — the photo will sit in the frame as it is. You can try again.';
    } finally {
      bgBusy = false; btn.disabled = false;
    }
  };

  root.querySelectorAll('[data-dl]').forEach((btn) => {
    btn.onclick = async () => {
      const size = sizeById(s.sizeId);
      const ext = btn.dataset.dl;
      btn.disabled = true;
      try {
        await ensureFonts();
        const cv = document.createElement('canvas');
        cv.width = size.w; cv.height = size.h;
        drawPoster(cv.getContext('2d'), size.w, size.h, s, assets);
        const blob = await U.canvasBlob(cv, ext === 'jpg' ? 'image/jpeg' : 'image/png', 0.92);
        if (!blob) throw new Error('encode');
        U.download(blob, exportName(s, size, ext));
        U.toast(`Downloaded ✓ ${size.w}×${size.h} ${ext.toUpperCase()}`);
      } catch {
        U.toast('Could not create the download — try again');
      } finally { btn.disabled = false; }
    };
  });

  syncInputs();
  renderThemes();
  drawAi();
  const start = () => { renderGallery(); renderPreview(); };
  start();
  ensureFonts().then(start).catch(() => {});
  return () => { root.innerHTML = ''; };
}
