// Microstock Prompt Generator — service layer (redesigned).
//
// Purpose-built prompts for microstock sites: best, unique, 100 % acceptable
// image-generation text. Everything here exists to turn a user's keywords
// + optional reference image + filters into clean, stock-legal prompts.
//
//  * filter banks      image type (raster / vector), raster subtype, vector
//                       color format + type + icon grid + color count +
//                       trace-friendly flag, size presets + custom size
//  * compileMicrostockPrompt()  deterministic local compiler (live preview,
//                               works without AI keys)
//  * researchKeywordsWithAi()   keyword → researched keyword expansion
//  * describeReferenceImage()   reference image → subject/description (vision)
//  * ipAuditWithAi()            IP / copyright / trademark risk audit
//  * polishNWithAi()            generate `count` polished prompt variants
//  * export helpers             TXT + CSV
//
// The compiler is Computed (client-side); the AI passes are AI Insight and
// cost credits (charged by the tool's gating via useToolGate).

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { runVisionAi } from './aiApi';
import { parseCSV } from './csvService';

// 1x1 transparent PNG for text-only AI calls (same trick intelAi uses).
const PLACEHOLDER_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

// ---------------------------------------------------------------------------
// Constant banks
// ---------------------------------------------------------------------------

export const TARGET_MODELS = [
  { id: 'midjourney',  name: 'Midjourney',        note: 'Append --ar {ratio}', arSuffix: true },
  { id: 'dalle3',      name: 'DALL·E 3',          note: 'Ratio set separately', arSuffix: false },
  { id: 'sdxl',        name: 'Stable Diffusion XL', note: 'Ratio set separately', arSuffix: false },
  { id: 'flux',        name: 'FLUX.1',            note: 'Ratio set separately', arSuffix: false },
  { id: 'leonardo',    name: 'Leonardo AI',       note: 'Ratio set separately', arSuffix: false },
  { id: 'firefly',     name: 'Adobe Firefly',     note: 'Ratio set separately', arSuffix: false },
  { id: 'imagen3',     name: 'Google Imagen 3',   note: 'Ratio set separately', arSuffix: false },
  { id: 'ideogram',    name: 'Ideogram',          note: 'Append --ar {ratio}', arSuffix: true },
  { id: 'recraft',     name: 'Recraft',           note: 'Good for vector styles', arSuffix: false },
];

export const STOCK_PLATFORMS = [
  { id: 'adobe',        name: 'Adobe Stock',     license: 'Commercial', ratioHint: '4:5 & 1:1 popular' },
  { id: 'shutterstock', name: 'Shutterstock',    license: 'Extended',   ratioHint: '16:9 & 1:1 popular' },
  { id: 'getty',        name: 'Getty Images',    license: 'Editorial+', ratioHint: '3:2 & 16:9 dominant' },
  { id: 'istock',       name: 'iStock',          license: 'Commercial', ratioHint: '4:5 vertical strong' },
  { id: 'dreamstime',   name: 'Dreamstime',      license: 'Commercial', ratioHint: 'Square versatile' },
  { id: 'alamy',        name: 'Alamy',           license: 'Editorial+', ratioHint: '3:2 landscape' },
  { id: '123rf',        name: '123RF',           license: 'Commercial', ratioHint: 'All ratios accepted' },
  { id: 'depositphotos',name: 'Depositphotos',   license: 'Commercial', ratioHint: '1:1 fast sale' },
  { id: 'freepik',      name: 'Freepik',         license: 'Commercial', ratioHint: 'Vertical UI-friendly' },
];

export const ASPECT_RATIOS = [
  { value: '1:1',  label: 'Square',      hint: 'Square' },
  { value: '16:9', label: 'Widescreen',  hint: '16:9' },
  { value: '4:5',  label: 'Vertical',    hint: '4:5' },
  { value: '9:16', label: 'Story',       hint: '9:16' },
  { value: '3:2',  label: 'Landscape',   hint: '3:2' },
  { value: '2:3',  label: 'Portrait',    hint: '2:3' },
  { value: '21:9', label: 'Ultra-wide',  hint: '21:9' },
  { value: '9:21', label: 'Ultra-tall',  hint: '9:21' },
];

// Image type — the single most important filter for stock submissions.
export const IMAGE_TYPES = [
  { id: 'raster', label: 'Raster', hint: 'Photo / pixel — print & web', note: 'Photorealistic or rendered raster output.' },
  { id: 'vector', label: 'Vector', hint: 'Scalable flat artwork — no gradient', note: 'Clean vectors built for AI tracing / Live Trace.' },
];

// Raster subtypes — "type" of the raster deliverable.
export const RASTER_TYPES = [
  { id: 'background',      label: 'Background',      phrase: 'versatile seamless background image' },
  { id: 'showcase',        label: 'Showcase',        phrase: 'hero showcase image for a product or brand' },
  { id: 'mockup',          label: 'Mockup',          phrase: 'presentation mockup on a realistic surface' },
  { id: 'banner',          label: 'Banner',          phrase: 'wide-format banner' },
  { id: 'poster',          label: 'Poster',          phrase: 'print-ready poster' },
  { id: 'wallpaper',       label: 'Wallpaper',       phrase: 'desktop wallpaper composition' },
  { id: 'texture',         label: 'Texture',         phrase: 'macro texture' },
  { id: 'pattern',         label: 'Pattern',         phrase: 'seamless repeating pattern' },
  { id: 'product',         label: 'Product shot',    phrase: 'professional product photograph' },
  { id: 'lifestyle',       label: 'Lifestyle scene', phrase: 'lifestyle scene with people using the subject' },
  { id: 'scene',           label: 'Scene',           phrase: 'cinematic scene' },
  { id: 'flatlay',         label: 'Flat lay',        phrase: 'top-down flat lay' },
  { id: 'editorial',       label: 'Editorial',       phrase: 'editorial photograph with space for copy' },
  { id: 'food',            label: 'Food',            phrase: 'appetizing food photography' },
  { id: 'travel',          label: 'Travel',          phrase: 'destination travel photograph' },
  { id: 'corporate',       label: 'Corporate',       phrase: 'clean corporate / business scene' },
  { id: 'portrait',        label: 'Portrait',        phrase: 'studio portrait' },
  { id: 'landscape',       label: 'Landscape',       phrase: 'landscape photograph' },
];

// Vector color formats.
export const VECTOR_COLOR_FORMATS = [
  { id: 'color',     label: 'Color',           phrase: 'solid flat color fills' },
  { id: 'bw',        label: 'Black & white',   phrase: 'black and white, monochrome' },
  { id: 'silhouette',label: 'Silhouette',      phrase: 'solid silhouette with negative space' },
];

// Vector deliverable types.
export const VECTOR_TYPES = [
  { id: 'icon',        label: 'Icon',          phrase: 'icon' },
  { id: 'symbol',      label: 'Symbol',        phrase: 'symbol' },
  { id: 'graphics',    label: 'Graphic element', phrase: 'graphic element' },
  { id: 'badge',       label: 'Badge / emblem', phrase: 'badge, emblem, monogram' },
  { id: 'ornament',    label: 'Ornament',      phrase: 'ornamental flourish / divider' },
  { id: 'label',       label: 'Label / tag',   phrase: 'label, tag, price-tag' },
  { id: 'sticker',     label: 'Sticker',       phrase: 'sticker-style graphic' },
  { id: 'pattern',     label: 'Pattern',       phrase: 'seamless pattern' },
  { id: 'infographic', label: 'Infographic element', phrase: 'infographic element' },
  { id: 'illustration',label: 'Illustration',  phrase: 'scene illustration' },
];

// Icon modes + grid layouts.
export const ICON_MODES = [
  { id: 'single', label: 'Single icon' },
  { id: 'multi',  label: 'Icon set' },
];

export const ICON_LAYOUTS = [
  { id: 'row',    label: 'Row' },
  { id: 'column', label: 'Column' },
  { id: 'grid',   label: 'Grid' },
];

export const VECTOR_COLOR_COUNTS = [1, 2, 3, 4, 5, 6];

// Size presets — preset list per image type plus free custom.
export const SIZE_PRESETS = [
  { id: 'raster-small',  kind: 'raster', label: '1024 × 1024', w: 1024, h: 1024, note: 'Fast preview' },
  { id: 'raster-2k',     kind: 'raster', label: '2048 × 2048', w: 2048, h: 2048, note: 'Web / social' },
  { id: 'raster-4k',     kind: 'raster', label: '4096 × 4096', w: 4096, h: 4096, note: 'Agency-print safe' },
  { id: 'raster-3:2',    kind: 'raster', label: '4096 × 2730', w: 4096, h: 2730, note: 'Landscape 3:2' },
  { id: 'raster-2:3',    kind: 'raster', label: '2730 × 4096', w: 2730, h: 4096, note: 'Portrait 2:3' },
  { id: 'raster-16:9',   kind: 'raster', label: '4096 × 2304', w: 4096, h: 2304, note: 'Widescreen 16:9' },
  { id: 'vector-512',    kind: 'vector', label: '512 × 512',   w: 512,  h: 512,  note: 'Compact icon' },
  { id: 'vector-1k',     kind: 'vector', label: '1024 × 1024', w: 1024, h: 1024, note: 'Standard icon' },
  { id: 'vector-2k',     kind: 'vector', label: '2048 × 2048', w: 2048, h: 2048, note: 'Retina / print' },
];

// Negative-caption banks (seeded default quality fixes).
export const CAPTION_BANK = [
  {
    id: 'default',
    label: 'General quality',
    negative: 'blurry, low quality, low resolution, watermark, text, logo, signature, cropped, out of frame, deformed hands, extra fingers, bad anatomy, ugly, duplicate, jpeg artifacts, noise, oversharpened',
  },
  {
    id: 'photoreal',
    label: 'Photo-real fixes',
    negative: 'plastic skin, oversharpened, HDR halos, contrast boosted, fake bokeh, uncanny valley, wax skin, cartoon character, illustration style in a photo',
  },
  {
    id: 'vector',
    label: 'Vector / flat fixes',
    negative: 'gradient, gradient mesh, shading, soft shadows, drop shadows, raster effects, halftone, blur, noise, texture, photorealism, depth of field, perspective distortion',
  },
  {
    id: 'render3d',
    label: '3D render fixes',
    negative: 'blender default render, flat shading, topology lines, viewport grid, untextured grey, clay material, wrong scale, low poly artifacts',
  },
];

// Local IP / copyright risk heuristics. The AI audit is the real check; this
// list catches the most common stock-site rejections (brands, celebrities,
// characters, logos) before a prompt is generated.
export const IP_RISK_TERMS = [
  'nike', 'adidas', 'gucci', 'louis vuitton', 'dior', 'chanel', 'versace',
  'lacoste', 'puma', 'reebok', 'apple logo', 'google logo', 'microsoft',
  'samsung logo', 'xiaomi', 'huawei', 'disney', 'mickey mouse', 'minnie mouse',
  'star wars', 'pokemon', 'pikachu', 'mario', 'super mario', 'sonic',
  'harry potter', 'lord of the rings', 'marvel', 'avengers', 'spider-man',
  'spiderman', 'batman', 'superman', 'wonder woman', 'iron man', 'captain america',
  'mcdonald', 'kfc', 'burger king', 'coca-cola', 'pepsi', 'starbucks',
  'red bull', 'monster energy', 'tesla logo', 'bmw logo', 'mercedes-benz logo',
  'audi logo', 'ferrari logo', 'lamborghini', 'porsche logo', 'rolls-royce',
  'harley-davidson', 'lego', 'barbie', 'hello kitty', 'sanrio', 'garfield',
  'peanuts', 'snoopy', 'garfield', 'trump', 'biden', 'obama', 'queen elizabeth',
  'taylor swift', 'beyonce', 'elon musk', 'cristiano ronaldo', 'lionel messi',
  'virat kohli', 'shah rukh khan', 'tom cruise', 'bruce lee',
];
export const IP_RISK_PATTERNS = [
  /\b(logo\sof|branded|brand name|trademark)\b/i,
  /\b(celebrit|famous|well-known|real person)\b/i,
  /\bcopyright(ed)?\b/i,
];

export const AUTO_SAFETY_NEGATIVES =
  'trademarked logos, brand names, copyrighted characters, celebrity likenesses, real people faces, watermarks, signatures, recognizable buildings';

// Detail tiers used to expand the prompt toward the requested character count.
const DETAIL_TIERS = {
  short: ['clean composition', 'sharp detail'],
  medium: ['clean composition', 'sharp detail', 'professional lighting', 'balanced color', 'commercially usable'],
  long: [
    'clean composition', 'sharp detail', 'professional lighting', 'balanced color',
    'commercially usable', 'wide tonal range', 'tasteful negative space',
    'consistent rendering', 'accurate scale and proportion', 'high-resolution output',
  ],
};

export const LENGTH_OPTIONS = [
  { id: 'short',  label: 'Short',  hint: '~200–400 chars' },
  { id: 'medium', label: 'Medium', hint: '~400–800 chars' },
  { id: 'long',   label: 'Long',   hint: '~800+ chars' },
];

// Variation seeds for deterministic multi-prompt output (local path).
const VARIATION_OPENERS = [
  'A professional stock image of',
  'High-quality commercial photo of',
  'Clean, saleable stock photo of',
  'Versatile stock-ready image of',
];
const VARIATION_STRENGTHS = [
  'sharp focus, good lighting, natural color',
  'balanced composition, soft depth of field',
  'studio-consistent light, generous negative space',
];

// ---------------------------------------------------------------------------
// Convenience helpers
// ---------------------------------------------------------------------------

export function tokenize(input) {
  return String(input || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 60);
}

export function findIpRisks(text) {
  const low = String(text || '').toLowerCase();
  const hits = [];
  IP_RISK_TERMS.forEach((t) => {
    if (low.includes(t)) hits.push(t);
  });
  IP_RISK_PATTERNS.forEach((re) => {
    if (re.exec(low)) hits.push(re.source);
  });
  return [...new Set(hits)];
}

// ---------------------------------------------------------------------------
// Local compiler (deterministic — Computed data, free to use)
// ---------------------------------------------------------------------------

/**
 * Build the positive + negative prompt from the full form state. Returns
 * null until there is a keyword / description to hang the prompt on.
 *
 * @param {object} s  flat form state (see DEFAULT_STATE in the page):
 *   keywords, description, negativeWords, referenceNote,
 *   imageType, rasterType, vectorColorFormat, vectorType,
 *   iconMode, iconLayout, iconColCount, vectorColorCount, iconCount,
 *   traceFriendly, sizeId, customW, customH,
 *   model, platform, ratio, length, captionBankId, autoAugment, ipCheck
 */
export function compileMicrostockPrompt(s = {}) {
  const keywords = tokenize(s.keywords);
  const concept = String(s.description || '').trim();
  const subject = concept || keywords.join(', ') || (s.referenceNote || '').trim();
  if (!subject) return null;

  const model = TARGET_MODELS.find((m) => m.id === s.model) || TARGET_MODELS[0];
  const platform = STOCK_PLATFORMS.find((p) => p.id === s.platform) || STOCK_PLATFORMS[0];
  const lengthKey = (s.length && LENGTH_OPTIONS.some((l) => l.id === s.length)) ? s.length : 'medium';
  const detailPhrase = (DETAIL_TIERS[lengthKey] || DETAIL_TIERS.medium).join(', ');
  const isVector = s.imageType === 'vector';

  let positive;
  let negative;
  const meta = { kind: isVector ? 'vector' : 'raster' };

  if (isVector) {
    const vType = VECTOR_TYPES.find((t) => t.id === s.vectorType) || VECTOR_TYPES[0];
    const vColor = VECTOR_COLOR_FORMATS.find((c) => c.id === s.vectorColorFormat) || VECTOR_COLOR_FORMATS[0];
    const colorCount = Number(s.vectorColorCount) || 2;

    let subjectPhrase = subject;
    if (vType.id === 'icon' && s.iconMode === 'multi') {
      const cols = Number(s.iconColCount) || 4;
      const count = Number(s.iconCount) || 4;
      const rows = Math.ceil(count / cols);
      subjectPhrase = `a responsive icon set of ${count} related icons of ${subject} arranged in ${rows === 1 ? 'a single row' : `a clean ${rows} × ${cols} grid`}, sharing one consistent style`;
    } else if (vType.id === 'icon') {
      subjectPhrase = `a single flat ${vColor.id === 'silhouette' ? 'silhouette' : 'icon'} of ${subject}`;
    } else {
      subjectPhrase = `a flat vector ${vType.id === 'pattern' ? 'pattern' : vType.phrase + ' of'} ${subject}`;
    }

    const colorPhrase =
      vColor.id === 'color'
        ? `${colorCount === 1 ? 'one flat color' : `${colorCount} flat colors`}, deliberately chosen palette, ${vColor.phrase}`
        : vColor.phrase;

    const trace = s.traceFriendly !== false
      ? 'trace-friendly: simple geometric shapes, smooth closed paths, few anchor points, uniform stroke weight, crisp clean edges, no gradient, no gradient mesh, no shading, no texture, no raster effects, fully scalable'
      : 'vector, no gradient, crisp edges';

    positive =
      `Vector stock graphic: ${subjectPhrase}. ${colorPhrase}. ${trace}. Flat ${vType.id === 'icon' ? (s.iconMode === 'multi' ? 'icon set' : 'icon') : vType.phrase}. ` +
      `Uniform style across all elements, simple silhouette, minimal detail, consistent spacing, white or transparent background, microstock-compatible. ${detailPhrase}.`;

    negative = (CAPTION_BANK.find((b) => b.id === 'vector') || CAPTION_BANK[0]).negative;
  } else {
    const rType = RASTER_TYPES.find((r) => r.id === s.rasterType) || RASTER_TYPES[0];
    const opener = VARIATION_OPENERS[Math.floor(Math.random() * VARIATION_OPENERS.length)];
    positive =
      `${opener} ${rType.phrase}: ${subject}. High-resolution photograph, crisp focus, true colors, ` +
      `honest materials, no retouching artifacts. Optimized for ${platform.name} licensing. ${detailPhrase}.`;
    negative = (CAPTION_BANK.find((b) => b.id === s.captionBankId) || CAPTION_BANK[0]).negative;
  }

  const negParts = [negative];
  if (s.autoAugment) negParts.push(AUTO_SAFETY_NEGATIVES);
  if (s.ipCheck) negParts.push('trademarks, brand logos, copyrighted characters, celebrity likenesses, real faces');
  if (s.negativeWords) negParts.push(String(s.negativeWords).trim());
  negative = [...new Set(negParts.filter(Boolean).join(', ').split(','))]
    .map((x) => x.trim())
    .filter(Boolean)
    .join(', ');

  // Constrain to the requested character length when possible.
  positive = fitLength(positive, s.minChars, s.maxChars);

  if (model.arSuffix && s.ratio) positive += ` --ar ${s.ratio}`;

  return {
    prompt: positive,
    negativePrompt: negative,
    ratio: s.ratio || '1:1',
    model: model.id,
    modelName: model.name,
    platform: platform.id,
    platformName: platform.name,
    length: lengthKey,
    imageType: isVector ? 'vector' : 'raster',
    vectorType: isVector ? (s.vectorType || 'icon') : '',
    rasterType: !isVector ? (s.rasterType || 'background') : '',
    size: sizeLabel(s),
    meta,
  };
}

/** Build `count` deterministic variants off one compilation (local path). */
export function buildVariants(s, count = 3) {
  const base = compileMicrostockPrompt({ ...s, minChars: 0, maxChars: 0 });
  if (!base) return [];
  const out = [];
  for (let i = 0; i < count; i++) {
    const opener = VARIATION_OPENERS[i % VARIATION_OPENERS.length];
    const strength = VARIATION_STRENGTHS[i % VARIATION_STRENGTHS.length];
    const isVector = s.imageType === 'vector';
    let prompt = base.prompt;
    if (!isVector && !base.ratio) {
      // swap the generic opener so each variant reads differently
      const reIntro = /^A professional stock image of|^High-quality commercial photo of|^Clean, saleable stock photo of|^Versatile stock-ready image of/;
      prompt = base.prompt.replace(reIntro, opener) + `, ${strength}`;
    }
    out.push({
      ...base,
      prompt: fitLength(prompt, s.minChars, s.maxChars),
      variant: i + 1,
      pro: false,
      ts: Date.now() + i,
    });
  }
  return out;
}

function fitLength(text, minChars, maxChars) {
  let t = String(text || '').trim();
  const min = Number(minChars) || 0;
  const max = Number(maxChars) || 0;
  if (max > 0 && t.length > max) {
    // Trim from the back, keep the ratio/tail if any.
    const tailIdx = t.lastIndexOf(' --ar ');
    const tail = tailIdx > 0 ? t.slice(tailIdx) : '';
    let core = tailIdx > 0 ? t.slice(0, tailIdx) : t;
    const need = max - tail.length;
    core = core.slice(0, need).replace(/[,.]?$/, '');
    t = core + tail;
  }
  if (min > 0 && t.length < min && !t.endsWith('--ar')) {
    t = t + ', ' + DETAIL_TIERS.long.slice(0, 4).join(', ');
  }
  return t.replace(/\s{2,}/g, ' ').trim();
}

export function sizeLabel(s = {}) {
  if (s.sizeId === 'custom' && (Number(s.customW) > 0 || Number(s.customH) > 0)) {
    return `${Number(s.customW) || '?'} × ${Number(s.customH) || '?'} px`;
  }
  const p = SIZE_PRESETS.find((x) => x.id === s.sizeId);
  return p ? p.label : '—';
}

// ---------------------------------------------------------------------------
// AI passes (AI Insight — credits charged by the caller)
// ---------------------------------------------------------------------------

function cleanQuotes(s) {
  const out = [];
  let m = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (m) {
      if (ch === '\\') {
        out.push(ch);
        const nx = s[i + 1];
        if (nx === '\n') { out.push('\\n'); i++; }
        else if (nx !== undefined) { out.push(nx); i++; }
        continue;
      }
      if (ch === '\n') { out.push('\\n'); continue; }
      if (ch === '\r' || ch === '\t') { out.push(' '); continue; }
      if (ch === m.cl) { out.push('"'); m = null; continue; }
      if (ch === '"' || ch === '\u201C' || ch === '\u201D') { out.push('\\"'); continue; }
      if (ch === "'" || ch === '\u2018' || ch === '\u2019') {
        if (m.op === "'" || m.op === '\u2018') { out.push('\\\''); continue; }
        out.push(ch);
        continue;
      }
      out.push(ch);
      continue;
    }
    if (ch === '"' || ch === '\u201C') { m = { op: ch, cl: ch === '\u201C' ? '\u201D' : '"' }; out.push('"'); continue; }
    if (ch === "'" || ch === '\u2018') { m = { op: ch, cl: ch === '\u2018' ? '\u2019' : "'" }; out.push('"'); continue; }
    if (ch === '\u201D' || ch === '\u2019') { m = { op: ch, cl: ch }; out.push('"'); continue; }
    out.push(ch);
  }
  return out.join('');
}

function extractBlock(s) {
  const isQ = (c) => c === '"' || c === "'" || c === '\u201C' || c === '\u201D' || c === '\u2018' || c === '\u2019';
  const attempt = (open, close) => {
    const start = s.indexOf(open);
    if (start === -1) return null;
    let depth = 0;
    let quote = null;
    let esc = false;
    for (let i = start; i < s.length; i++) {
      const ch = s[i];
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (quote) { if (ch === quote) quote = null; continue; }
      if (isQ(ch)) { quote = ch; continue; }
      if (ch === open) { depth++; continue; }
      if (ch === close) { depth--; if (depth === 0) return { block: s.slice(start, i + 1), start }; }
    }
    return null;
  };
  const a = attempt('{', '}');
  const b = attempt('[', ']');
  if (a && (!b || a.start <= b.start)) return a.block;
  return b ? b.block : null;
}

function repairJson(raw) {
  let cleaned = cleanQuotes(raw);
  cleaned = cleaned
    .replace(/([,{\[]\s*)([A-Za-z_$][A-Za-z0-9_$]*)\s*:/g, '$1"$2":')
    .replace(/,\s*([}\]])/g, '$1');
  return cleaned;
}

function buildJsonCandidates(raw) {
  const stripFences = (s) =>
    s
      .replace(/```(?:json|javascript|js|text|plain)?\s*/gi, '')
      .replace(/```\s*/g, '')
      .trim();
  const normalizeSmart = (s) =>
    s.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
  const r = String(raw ?? '');
  const cleaned = stripFences(r);
  const blockRaw = extractBlock(r);
  const blockCleaned = extractBlock(cleaned);
  const list = [];
  const push = (v) => {
    const t = String(v || '').trim();
    if (t && !list.some((x) => x === t)) list.push(t);
  };
  push(cleaned);
  if (blockRaw) push(blockRaw);
  if (blockCleaned && blockCleaned !== blockRaw) push(blockCleaned);
  push(repairJson(cleaned));
  if (blockRaw) push(repairJson(blockRaw));
  push(normalizeSmart(cleaned));
  if (blockRaw) push(normalizeSmart(blockRaw));
  return list;
}

export function parseJsonStrict(text) {
  if (typeof text === 'object' && text !== null) return text;
  const errors = [];
  for (const c of buildJsonCandidates(String(text ?? ''))) {
    try {
      return JSON.parse(c);
    } catch (e) {
      errors.push(e.message);
    }
  }
  throw new Error('AI returned invalid JSON.');
}

function describeImageAs() {
  return `Return STRICT JSON only, no markdown, no prose:
{
  "description":"one vivid sentence describing what should appear in this microstock image",
  "subject":"the core subject phrase",
  "keywords":["5-8 microstock-safe keywords"]
}`;
}

/**
 * Expand a short keyword list into researched, microstock-ready keywords.
 */
export async function researchKeywordsWithAi(keywords, callbacks = {}) {
  const instruction = `You are a microstock keyword researcher. Turn these user keywords into a deeper, sales-optimized set:
USER: "${keywords}"

Rules: no brands, no celebrities, no trademarked characters. Add buyer-intent synonyms, style/format qualifiers and commercial-use phrasings.

${describeImageAs()}`;
  const { text, provider, fallback } = await runVisionAi(instruction, PLACEHOLDER_PNG_B64, 'image/png', callbacks);
  const parsed = parseJsonStrict(text);
  return {
    description: parsed.description || keywords,
    subject: parsed.subject || keywords,
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : tokenize(keywords),
    provider,
    fallback,
  };
}

/**
 * Analyze an uploaded reference image (vision) into subject + description +
 * keywords so the prompt can clone or riff off it.
 */
export async function describeReferenceImage(imageBase64, mimeType = 'image/png', callbacks = {}) {
  const instruction = `Describe this image professionally for a microstock prompt generator. Capture content, style, color, arrangement. Avoid any brand/celebrity/character names — keep it generic.

${describeImageAs()}`;
  const { text, provider, fallback } = await runVisionAi(instruction, imageBase64, mimeType, callbacks);
  const parsed = parseJsonStrict(text);
  return {
    description: parsed.description || '',
    subject: parsed.subject || '',
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
    provider,
    fallback,
  };
}

/**
 * AI IP / copyright audit: flag brand, celebrity, character or other
 * rejectable content before the prompt is generated.
 */
export async function ipAuditWithAi(text, callbacks = {}) {
  const instruction = `You are a microstock submission reviewer. Audit this concept text for content that must NOT appear in a stock image prompt (brands, logos, celebrities, real people likeness, copyrighted characters, famous buildings, recognizable products).

CONCEPT:
"${text}"

Return STRICT JSON only:
{
  "safe": true or false,
  "risks": ["list each risky term found, or []"],
  "note": "one short sentence: either okay-to-proceed or why it is risky"
}`;
  const { text: raw, provider, fallback } = await runVisionAi(instruction, PLACEHOLDER_PNG_B64, 'image/png', callbacks);
  const parsed = parseJsonStrict(raw);
  return {
    safe: parsed.safe !== false,
    risks: Array.isArray(parsed.risks) ? parsed.risks : [],
    note: parsed.note || '',
    provider,
    fallback,
  };
}

/**
 * Generate a set of `count` polished prompt variants honoring min/max length.
 * Returns { prompts: [{prompt, negativePrompt}], provider, fallback }.
 */
export async function polishNWithAi(s, compiled, count = 3, callbacks = {}) {
  const minChars = Number(s.minChars) || 0;
  const maxChars = Number(s.maxChars) || 0;
  const lenReq = `${minChars > 0 ? `at least ${minChars}` : ''}${minChars > 0 && maxChars > 0 ? ' and ' : ''}${maxChars > 0 ? `at most ${maxChars}` : ''} characters`.trim() || 'well-balanced';
  const fieldsSpec = {
    keywords: tokenize(s.keywords),
    description: s.description,
    negativeWords: s.negativeWords,
    imageType: s.imageType,
    rasterType: s.rasterType,
    vector: s.imageType === 'vector' ? {
      colorFormat: s.vectorColorFormat,
      type: s.vectorType,
      iconMode: s.iconMode,
      iconLayout: s.iconLayout,
      iconCount: s.iconCount,
      iconColCount: s.iconColCount,
      colorCount: s.vectorColorCount,
      traceFriendly: s.traceFriendly !== false,
    } : undefined,
    size: sizeLabel(s),
    model: compiled.modelName,
    platform: compiled.platformName,
    ratio: compiled.ratio,
  };
  const instruction = `You are a senior AI prompt engineer writing image-generation prompts for a microstock contributor toolkit.

Produce exactly ${count} DIFFERENT, unique, non-redundant production-grade prompts from this brief. Each must be stock-legal (no brands, no celebrities, no copyrighted characters), microstock-acceptable, and each between ${lenReq} characters.

BRIEF:
${JSON.stringify(fieldsSpec, null, 2)}

BASE TEMPLATE:
${compiled.prompt}

Return STRICT JSON only:
{
  "prompts": [
    { "prompt": "variant 1", "negativePrompt": "comma-separated negatives" },
    { "prompt": "variant 2", "negativePrompt": "..." }
  ]
}`;
  const { text, provider, fallback } = await runVisionAi(instruction, PLACEHOLDER_PNG_B64, 'image/png', callbacks);
  const parsed = parseJsonStrict(text);
  const list = Array.isArray(parsed.prompts)
    ? parsed.prompts.map((p) => ({
        prompt: fitLength(String(p.prompt || '').trim(), minChars, maxChars),
        negativePrompt: String(p.negativePrompt || compiled.negativePrompt),
      }))
    : [];
  return { prompts: list, provider, fallback };
}

// ---------------------------------------------------------------------------
// Firestore — saved prompt drafts (users/{uid}/prompt_drafts)
// ---------------------------------------------------------------------------

function draftsColl(uid) {
  return collection(db, 'users', uid, 'prompt_drafts');
}

export function subscribeDrafts(uid, cb) {
  if (!uid) {
    cb([]);
    return () => {};
  }
  return onSnapshot(query(draftsColl(uid), orderBy('updatedAt', 'desc')), (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }, () => cb([]));
}

export async function saveDraft(uid, draft) {
  if (!uid) throw new Error('Sign in to save drafts.');
  const payload = {
    uid,
    name: String(draft.name || 'Untitled draft'),
    state: draft.state || {},
    updatedAt: serverTimestamp(),
  };
  if (draft.id) {
    await updateDoc(doc(draftsColl(uid), draft.id), payload);
    return draft.id;
  }
  const ref = await addDoc(draftsColl(uid), payload);
  return ref.id;
}

export async function deleteDraft(uid, id) {
  if (!uid || !id) return;
  await deleteDoc(doc(draftsColl(uid), id));
}

export async function listDrafts(uid) {
  if (!uid) return [];
  const snap = await getDocs(query(draftsColl(uid), orderBy('updatedAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ---------------------------------------------------------------------------
// CSV / TXT helpers
// ---------------------------------------------------------------------------

export function conceptsFromCsv(text) {
  const { headers, rows } = parseCSV(text);
  const subjectKey =
    headers.find((h) => h.toLowerCase() === 'subject') ||
    headers.find((h) => h.toLowerCase().includes('concept')) ||
    headers[0];
  return rows
    .map((r) => ({ ...r, subject: String(r[subjectKey] || '').trim() }))
    .filter((r) => r.subject);
}

export function buildPromptCsv(items) {
  const headers = [
    'Subject', 'Image Type', 'Type', 'Size', 'Ratio', 'Model',
    'Platform', 'Prompt', 'Negative Prompt', 'Variant',
  ];
  const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const rows = (items || []).map((it) => [
    esc(it.subject),
    esc(it.imageType),
    esc(it.vectorType || it.rasterType || ''),
    esc(it.size),
    esc(it.ratio),
    esc(it.modelName),
    esc(it.platformName),
    esc(it.prompt),
    esc(it.negativePrompt),
    esc(it.variant || ''),
  ]);
  return [headers.map((h) => `"${h}"`).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function buildPromptTxt(items) {
  return (items || [])
    .map((it, i) => {
      const head = [];
      if (it.subject) head.push(`Subject: ${it.subject}`);
      if (it.imageType) head.push(`Image Type: ${it.imageType}${it.vectorType || it.rasterType ? ` (${it.vectorType || it.rasterType})` : ''}`);
      if (it.size) head.push(`Size: ${it.size}`);
      if (it.ratio) head.push(`Ratio: ${it.ratio}`);
      if (it.modelName) head.push(`Model: ${it.modelName}`);
      return `Prompt ${i + 1}${it.variant ? ` (variant ${it.variant})` : ''}
${head.join('  |  ')}

${it.prompt}

Negative: ${it.negativePrompt}
`;
    })
    .join('\n' + '-'.repeat(60) + '\n\n');
}

export function downloadText(content, filename, type = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}