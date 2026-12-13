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

// 1x1 transparent PNG placeholder for text-only AI calls.
export const PLACEHOLDER_PNG_B64 =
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

const PHOTO_RASTER_TYPES = new Set(['product', 'lifestyle', 'scene', 'flatlay', 'editorial', 'food', 'travel', 'corporate', 'portrait', 'landscape', 'showcase', 'mockup']);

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
  'star wars', 'pokemon', 'pikachu', 'mario', 'super mario', 'sonic the hedgehog',
  'harry potter', 'lord of the rings', 'marvel', 'avengers', 'spider-man',
  'spiderman', 'batman', 'superman', 'wonder woman', 'iron man', 'captain america',
  'mcdonalds', "mcdonald's", 'kfc', 'burger king', 'coca-cola', 'coca cola', 'pepsi', 'starbucks',
  'red bull', 'monster energy', 'tesla logo', 'bmw logo', 'mercedes-benz logo',
  'audi logo', 'ferrari logo', 'lamborghini', 'porsche logo', 'rolls-royce',
  'harley-davidson', 'lego', 'barbie', 'hello kitty', 'sanrio', 'garfield',
  'snoopy', 'trump', 'biden', 'obama', 'queen elizabeth',
  'taylor swift', 'beyonce', 'elon musk', 'cristiano ronaldo', 'lionel messi',
  'virat kohli', 'shah rukh khan', 'tom cruise', 'bruce lee',
];
export const IP_RISK_PATTERNS = [
  { re: /\b(logo\sof|branded|brand name|trademark)/i, label: 'brand / trademark wording' },
  { re: /\b(celebrit|famous person|well-known person|real person)/i, label: 'real or famous person' },
  { re: /\bcopyright(ed)?\b/i, label: 'copyrighted material' },
];

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Whole words only: plain substring matching flagged "trumpet" (Trump),
// "marvelous" (Marvel), "diorama" (Dior), "allegory" (Lego) and so on.
const IP_TERM_RES = IP_RISK_TERMS.map((t) => ({ t, re: new RegExp(`(^|[^a-z0-9])${escapeRe(t)}(?![a-z0-9])`, 'i') }));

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

// Per-variant creative angles for AI polish. The old polish call sent
// the EXACT same instruction 35 times, so the model converged on one
// completion (live: 35 identical ~560-char prompts). Rotating the angle
// — plus the variant number and the do-not-repeat list — makes each
// call a different writing task.
export const PROMPT_VARIANT_ANGLES = [
  { id: 'light', label: 'Light & atmosphere', brief: 'lead with light and atmosphere: describe the quality, direction and color of the light first, and let the mood follow from it' },
  { id: 'composition', label: 'Composition & framing', brief: 'lead with composition and framing: foreground, depth layers, negative space and where the eye should travel first' },
  { id: 'color', label: 'Color & palette', brief: 'lead with color and palette: name the dominant hues, their temperature and contrast, and how they carry the mood' },
  { id: 'texture', label: 'Texture & material', brief: 'lead with texture and material: surfaces, finishes, fine detail and the tactile quality of every element' },
  { id: 'story', label: 'Story & context', brief: 'lead with story and context: the scene around the subject, what just happened or is about to happen, and the human touch' },
  { id: 'angle', label: 'Viewpoint & scale', brief: 'lead with viewpoint and scale: camera height, lens feel, distance and the sense of size in the frame' },
];

// Detail sentences used to expand a short prompt toward the requested
// minimum length. Each is a full sentence (not a boilerplate phrase)
// with {subject} / {keyword} slots, so the expansion reads as real
// description instead of the old ", clean composition, sharp detail, …"
// tail repeated. Sentences are rotated by a per-variant seed and each
// is used at most once per prompt, so variants expand differently.
// The bank holds ~2,200 chars — enough to lift a ~500-char draft past
// a 1500-char minimum without repeating itself.
const PROMPT_EXPANSION_SENTENCES = [
  'The {subject} sits in soft, even light that reveals every edge without harsh shadows or blown highlights.',
  'Behind the {subject}, the background stays calm and uncluttered so the main element keeps full attention.',
  'Subtle color grading ties the whole frame together, with warm accents balanced against cooler shadow tones.',
  'Fine surface detail is visible up close — gentle grain, smooth gradients and crisp outlines that survive printing.',
  'The framing leaves generous breathing room around the {subject}, making the image easy to crop for banners and covers.',
  'A shallow sense of depth separates the {subject} from its surroundings while keeping the full scene readable.',
  'Every element is placed with intent: nothing overlaps awkwardly, nothing crowds the edges, nothing distracts.',
  'The palette is deliberate and restrained, built from a small family of harmonious colors with one confident accent.',
  'Light falls from a clear, consistent direction, giving the {subject} natural volume and a believable sense of place.',
  'The mood is calm and polished, suited to commercial use across websites, presentations and print layouts.',
  'Small secondary details reward a second look without competing with the {subject} for attention.',
  'Edges stay clean and well defined, with smooth transitions that keep the image looking sharp at any size.',
  'The composition follows a clear visual hierarchy: one hero element, a supporting middle ground, and a quiet backdrop.',
  'Color saturation is rich but honest — vivid enough to catch the eye, never so strong that it looks artificial.',
  'The scene feels photographed rather than rendered, with natural imperfections kept to a believable minimum.',
  'Negative space is used as a design element, giving text and logos a natural home when the image is used in layouts.',
  'The {subject} is shown at its most recognizable angle, so buyers understand the image at a glance.',
  'Tonal range runs from deep, detailed shadows to bright, clean highlights with no crushed blacks or clipped whites.',
  'The overall style is timeless and versatile, avoiding trendy effects that would date the image quickly.',
  'Proportions feel true to life, with accurate scale between the {subject} and everything around it.',
  'A gentle sense of movement or life keeps the frame from feeling static, even in a still composition.',
  'The image works equally well large or small, holding its clarity and impact from billboard to thumbnail.',
  'Careful post-processing keeps colors true and detail crisp, with no halos, banding or over-sharpening.',
  'The {keyword} motif is woven through the scene in a subtle, consistent way that reinforces the theme.',
];

// Expansion sentences for VECTOR prompts: the photo bank above talks about
// light, depth and "photographed" scenes, which contradicts a flat,
// no-shading vector brief and confuses the image model.
const VECTOR_EXPANSION_SENTENCES = [
  'Every shape of the {subject} is built from clean, closed paths with smooth curves and as few anchor points as possible.',
  'Fills are solid and flat, with no gradients, shading, textures or soft shadows anywhere in the artwork.',
  'Line weights stay consistent across the whole design, so the {subject} reads clearly at small and large sizes.',
  'The silhouette of the {subject} is instantly recognizable, even as a single-colour shape.',
  'Spacing between elements is even and deliberate, with no overlapping strokes or tiny gaps that break tracing.',
  'The palette is limited and harmonious, using a few confident flat colours with strong contrast between them.',
  'Corners are crisp where they should be and rounded only where the design calls for it, never wobbly or uneven.',
  'The artwork sits on a plain white or transparent background, with nothing behind the {subject} to clean up.',
  'Details are simplified into bold, readable shapes instead of fine texture, so the design scales without losing clarity.',
  'The style is modern and timeless, suited to icons, web graphics, print and merchandise alike.',
  'Negative space is used on purpose, giving the {subject} a clean outline and a balanced visual weight.',
  'Proportions are balanced and symmetrical where it suits the {subject}, with a clear focal point.',
  'The {keyword} theme carries through every element in one consistent, cohesive visual language.',
  'Everything is centered with comfortable padding, ready to drop into layouts without extra editing.',
];

// Generic guided master prompt for the auto engine's built-in
// "Custom topic" entry: the auto page previously offered only the
// Firestore "Science & Space" master prompt, so users could not
// generate on their own topic. This system prompt asks the same
// step-by-step questions for ANY subject.
export const GENERIC_MASTER_PROMPT = {
  id: '__custom__',
  title: 'Custom topic — any subject',
  description: 'Guided questions for any topic you type in — style, colors, mood and use-case, then full-length prompts.',
  systemPrompt: `You are a guided microstock prompt builder. The user will give you a topic (any subject) and you will help them shape it into production-ready image prompts through short questions.

RULES:
- Ask ONE question at a time, always as short button choices (BUTTONS: choice 1 | choice 2 | choice 3) plus a one-line summary when done (BUTTONS: READY).
- Cover, in order: (1) the exact subject / what should appear, (2) image style (photorealistic, flat vector, illustration, 3D render), (3) mood and lighting, (4) color palette, (5) use-case (background, hero image, icon set, pattern).
- Never invent a fixed subject of your own — every question must be about the USER'S topic. If the user has not given a topic yet, your first question asks for it.
- When all questions are answered, reply with a one-line summary of the choices and BUTTONS: READY.
- Generation phase: write full-length prompts (at least 1200 characters each) with rich detail — subject, setting, lighting, composition, color palette, mood, texture, background — plus one NegativePrompt line. Never shorten or summarize.`,
};

export const LENGTH_OPTIONS = [
  { id: 'short',  label: 'Short',  hint: '~200–400 chars' },
  { id: 'medium', label: 'Medium', hint: '~400–800 chars' },
  { id: 'long',   label: 'Long',   hint: '~800+ chars' },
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
  IP_TERM_RES.forEach(({ t, re }) => {
    if (re.test(low)) hits.push(t);
  });
  IP_RISK_PATTERNS.forEach(({ re, label }) => {
    if (re.test(low)) hits.push(label);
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

  const isVector = s.imageType === 'vector';
  const minChars = Number(s.minChars) || 1500;
  const maxChars = Number(s.maxChars) || 2200;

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
      `Uniform style across all elements, simple silhouette, minimal detail, consistent spacing, white or transparent background, microstock-compatible. ` +
      `Clean composition, crisp edges, balanced color, commercially usable, tasteful negative space, consistent rendering, accurate scale and proportion, fully scalable.`;

    negative = 'gradient, gradient mesh, shading, soft shadows, drop shadows, raster effects, halftone, blur, noise, texture, photorealism, depth of field, perspective distortion, blurry, low quality, low resolution, watermark, text, logo, signature, cropped, out of frame, deformed hands, extra fingers, bad anatomy, ugly, duplicate, jpeg artifacts';
  } else {
    const rType = RASTER_TYPES.find((r) => r.id === s.rasterType) || RASTER_TYPES[0];
    // Only photo deliverables are described as photographs; textures,
    // patterns, posters, wallpapers and backgrounds can be any medium.
    const isPhoto = PHOTO_RASTER_TYPES.has(rType.id);
    positive =
      `A professional stock image of ${rType.phrase}: ${subject}. ` +
      (isPhoto
        ? 'High-resolution photograph, crisp focus, true colors, honest materials, no retouching artifacts. '
        : 'High-resolution image, crisp detail, true colors, clean rendering, no artifacts. ') +
      `Clean composition, sharp detail, professional lighting, balanced color, commercially usable, ` +
      `wide tonal range, tasteful negative space, consistent rendering, accurate scale and proportion, high-resolution output. ` +
      `Versatile stock-ready image suitable for commercial licensing.`;

    negative = 'blurry, low quality, low resolution, watermark, text, logo, signature, cropped, out of frame, deformed hands, extra fingers, bad anatomy, ugly, duplicate, jpeg artifacts, noise, oversharpened, plastic skin, HDR halos, uncanny valley, cartoon character';
  }

  const negParts = [negative];
  if (s.ipCheck) negParts.push('trademarked logos, brand names, copyrighted characters, celebrity likenesses, real people faces, watermarks, signatures, recognizable buildings');
  if (s.negativeWords) negParts.push(String(s.negativeWords).trim());
  negative = [...new Set(negParts.filter(Boolean).join(', ').split(','))]
    .map((x) => x.trim())
    .filter(Boolean)
    .join(', ');

  positive = fitLength(positive, minChars, maxChars, expansionCtx(s, s._variantSeed || 0));

  if (s.ratio) positive += ` --ar ${s.ratio}`;

  return {
    prompt: positive,
    negativePrompt: negative,
    ratio: s.ratio || '1:1',
    imageType: isVector ? 'vector' : 'raster',
    vectorType: isVector ? (s.vectorType || 'icon') : '',
    rasterType: !isVector ? (s.rasterType || 'background') : '',
    size: sizeLabel(s),
    meta,
  };
}

/** Build `count` deterministic variants off one compilation (local path). */
export function buildVariants(s, count = 3) {
  const out = [];
  const seedBase = Number(s._variantSeed) || 0;
  for (let i = 0; i < count; i++) {
    // The expansion seed rotates the detail sentences per variant, so
    // a failed AI polish never yields N identical cards (the old code
    // compiled once and returned {...base} N times). An incoming
    // _variantSeed offsets the rotation (one-variant fallback per slot).
    const base = compileMicrostockPrompt({ ...s, _variantSeed: seedBase + i });
    if (!base) return out;
    out.push({
      ...base,
      variant: i + 1,
      pro: false,
      ts: Date.now() + i,
    });
  }
  return out;
}

// Context for length expansion: subject + keywords fill the sentence
// slots; seed rotates the bank order per variant.
function expansionCtx(s = {}, seed = 0) {
  const keywords = tokenize(s.keywords);
  const subject = String(s.description || '').trim()
    || keywords.join(', ')
    || String(s.referenceNote || '').trim()
    || 'subject';
  return { subject, keyword: keywords[0] || subject, seed: Number(seed) || 0, vector: s.imageType === 'vector' };
}

/**
 * Enforce the min/max character bounds on a prompt. Exported for tests.
 *
 * The old version appended 4 detail phrases ONCE (~90 chars) and gave
 * up — a ~450-char draft landed at ~540 against a 1500-char minimum.
 * This version expands progressively: detail sentences from the bank
 * (rotated by `expandCtx.seed`, each used at most once, skipped when
 * already present), then unused DETAIL_TIERS.long phrases, until the
 * minimum is reached or the bank is exhausted. Trimming to max cuts
 * at a sentence boundary where possible. Returns the adjusted text;
 * callers check `lengthOk` (see polishOneWithAi) instead of assuming.
 */
export function fitLength(text, minChars, maxChars, expandCtxArg = {}) {
  let t = String(text || '').trim();
  const min = Number(minChars) || 1500;
  const max = Number(maxChars) || 2200;
  if (max > 0 && t.length > max) {
    const tailIdx = t.lastIndexOf(' --ar ');
    const tail = tailIdx > 0 ? t.slice(tailIdx) : '';
    let core = tailIdx > 0 ? t.slice(0, tailIdx) : t;
    const need = max - tail.length;
    // Prefer a sentence boundary over a mid-word cut.
    const cut = core.slice(0, need);
    const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    core = (lastStop > need * 0.6 ? cut.slice(0, lastStop + 1) : cut).replace(/[,.]?$/, '');
    t = core + tail;
  }
  if (min > 0 && t.length < min && !t.endsWith('--ar')) {
    t = expandToMinLength(t, min, expandCtxArg);
  }
  return t.replace(/\s{2,}/g, ' ').trim();
}

function expandToMinLength(text, min, ctx = {}) {
  const subject = String(ctx.subject || 'subject').trim() || 'subject';
  const keyword = String(ctx.keyword || subject).trim() || subject;
  const seed = Number(ctx.seed) || 0;
  let t = String(text || '').trim();
  // Rotate the bank by seed so variants expand with different sentences.
  const bank = (ctx.vector ? VECTOR_EXPANSION_SENTENCES : PROMPT_EXPANSION_SENTENCES).slice();
  for (let i = 0; i < seed % bank.length; i++) bank.push(bank.shift());
  const fill = (s) => s.replaceAll('{subject}', subject).replaceAll('{keyword}', keyword);
  const alreadyHas = (sentence) => {
    const head = fill(sentence).slice(0, 40).toLowerCase();
    return t.toLowerCase().includes(head);
  };
  for (const sentence of bank) {
    if (t.length >= min) break;
    if (alreadyHas(sentence)) continue;
    t = `${t} ${fill(sentence)}`.trim();
  }
  // Bank exhausted and still short: fall back to unused tier phrases.
  if (t.length < min && !ctx.vector) {
    const unused = DETAIL_TIERS.long.filter((p) => !t.toLowerCase().includes(p.toLowerCase()));
    if (unused.length) t = `${t} — ${unused.join(', ')}.`.trim();
  }
  return t;
}

export function sizeLabel(s = {}) {
  if (s.sizeId === 'custom' && (Number(s.customW) > 0 || Number(s.customH) > 0)) {
    return `${Number(s.customW) || '?'} × ${Number(s.customH) || '?'} px`;
  }
  const p = SIZE_PRESETS.find((x) => x.id === s.sizeId);
  return p ? p.label : '—';
}

/**
 * Tags for one generated-prompt card, with fallbacks from the form
 * state. Every output shape carries imageType/size/ratio, but a
 * missing field used to render as an invisible empty pill (live:
 * prompt 1's card showed only "Raster" + "1024 × 1024", no "1:1").
 * This guarantees all three tags always have a value.
 */
export function outputCardTags(output = {}, formState = {}) {
  return {
    imageType: output.imageType || formState.imageType || 'raster',
    size: output.size || sizeLabel(formState),
    ratio: output.ratio || formState.ratio || '1:1',
  };
}

/**
 * Validate one auto-engine Q&A reply. Returns null when the reply can
 * drive the UI (options to pick, salvaged prompts, or READY), else the
 * error message to show. A reply with none of the three used to render
 * as a dead end ("Please choose." with no buttons, no error) — the
 * live "Start failed silently" symptom.
 */
export function validateQaReply(reply) {
  if (!reply || typeof reply !== 'object') return 'The AI returned an empty response. Press Retry to ask again.';
  if (Array.isArray(reply.prompts) && reply.prompts.length) return null;
  if (reply.ready) return null;
  if (Array.isArray(reply.options) && reply.options.length) return null;
  return 'The AI answered without any choices. Press Retry to ask again.';
}

/** "2m 05s" / "45s" — elapsed-time figure for the prompt pages. */
export function formatElapsedMs(ms) {
  const totalSeconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes <= 0) return `${seconds}s`;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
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
    .replace(/([,{[]\s*)([A-Za-z_$][A-Za-z0-9_$]*)\s*:/g, '$1"$2":')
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
 * Generate a single polished prompt variant.
 * Returns { prompt, negativePrompt, provider, fallback, lengthOk }.
 *
 * `variant` (4th arg, optional) is what stops 35 parallel calls from
 * converging on one completion: { index, total, angle, priorPrompts }.
 * The old call passed the identical instruction for every variant, so
 * the model returned the same text 35 times (live 2026-11-21).
 */
export async function polishOneWithAi(s, compiled, callbacks = {}, variant = {}) {
  const minChars = Number(s.minChars) || 1500;
  const maxChars = Number(s.maxChars) || 2200;
  const isVector = s.imageType === 'vector';
  const index = Number(variant.index) || 1;
  const total = Number(variant.total) || 1;
  const angle = variant.angle || PROMPT_VARIANT_ANGLES[(index - 1) % PROMPT_VARIANT_ANGLES.length];
  const priorPrompts = Array.isArray(variant.priorPrompts) ? variant.priorPrompts.filter(Boolean) : [];
  // ~5 chars per word; ask for enough sentences to actually fill the
  // requested minimum instead of the old bare "1500-2200 characters"
  // line that models routinely ignored.
  const minWords = Math.max(120, Math.round(minChars / 5));
  const minSentences = Math.max(8, Math.round(minChars / 130));
  const instruction = `Generate 1 unique microstock image prompt. This is variant ${index} of ${total} — it must read as a DIFFERENT prompt from the other variants, with a different opening sentence, a different emphasis and a different closing detail.

Image type: ${isVector ? 'VECTOR (flat, no gradient, trace-ready)' : 'RASTER (photorealistic photo)'}
Aspect ratio: ${s.ratio}
Size: ${sizeLabel(s)}
Keywords: ${tokenize(s.keywords).join(', ')}
${s.description ? `Description: ${s.description}` : ''}
${isVector ? `Vector type: ${s.vectorType}, color: ${s.vectorColorFormat}, trace-friendly: ${s.traceFriendly !== false}` : `Raster type: ${s.rasterType}`}
Creative angle for THIS variant: ${angle.brief}.

Rules:
- Prompt must be ${minChars}-${maxChars} characters — at least ${minWords} words in at least ${minSentences} rich sentences covering subject, setting, lighting, composition, color palette, mood, texture, background and commercial appeal. Never shorten or summarize — if the draft is short, keep adding specific visual detail until it reaches ${minChars} characters.
- No brands, celebrities, or copyrighted content
- No "Prompt:" prefix — just the description text
- Include rich detail: lighting, composition, mood, texture, style
- Do NOT end with generic stock boilerplate such as "clean composition, sharp detail, professional lighting, balanced color" — every descriptive phrase must be tied to this subject.
${priorPrompts.length ? `Do NOT repeat or closely paraphrase any of these already-generated prompts:\n${priorPrompts.map((p, i) => `${i + 1}. ${String(p).slice(0, 400)}`).join('\n')}\n` : ''}
Respond with ONLY this JSON (no other text):
{"prompt":"full prompt text","negativePrompt":"things to avoid"}`;
  const { text, provider, fallback } = await runVisionAi(instruction, PLACEHOLDER_PNG_B64, 'image/png', callbacks);
  const parsed = parseJsonStrict(text);
  const prompt = fitLength(
    String(parsed.prompt || '').trim(),
    minChars,
    maxChars,
    { ...expansionCtx(s, index - 1), seed: index - 1 },
  );
  return {
    prompt,
    negativePrompt: String(parsed.negativePrompt || compiled?.negativePrompt || ''),
    provider,
    fallback,
    // Length is enforced by fitLength, but the caller must still know
    // when even the expansion bank could not reach the minimum (e.g.
    // an extreme minChars) — never silently present it as in-bounds.
    lengthOk: prompt.length >= minChars && prompt.length <= maxChars,
  };
}

/**
 * Generate a set of `count` polished prompt variants honoring min/max length.
 * Returns { prompts: [{prompt, negativePrompt}], provider, fallback }.
 */
export async function polishNWithAi(s, compiled, count = 3, callbacks = {}) {
  const minChars = Number(s.minChars) || 1500;
  const maxChars = Number(s.maxChars) || 2200;
  const isVector = s.imageType === 'vector';
  const instruction = `Generate ${count} unique microstock image prompts.

Image type: ${isVector ? 'VECTOR (flat, no gradient, trace-ready)' : 'RASTER (photorealistic photo)'}
Aspect ratio: ${s.ratio}
Size: ${sizeLabel(s)}
Keywords: ${tokenize(s.keywords).join(', ')}
${s.description ? `Description: ${s.description}` : ''}
${isVector ? `Vector type: ${s.vectorType}, color: ${s.vectorColorFormat}, trace-friendly: ${s.traceFriendly !== false}` : `Raster type: ${s.rasterType}`}

Rules:
- Each prompt 1500-2200 characters
- No brands, celebrities, or copyrighted content
- No "Prompt:" prefix — just the description text
- Each prompt must be completely different from the others
- Include rich detail: lighting, composition, mood, texture, style

Respond with ONLY this JSON (no other text):
{"prompts":[{"prompt":"full prompt text","negativePrompt":"things to avoid"}]}`;
  const { text, provider, fallback } = await runVisionAi(instruction, PLACEHOLDER_PNG_B64, 'image/png', callbacks);
  const parsed = parseJsonStrict(text);
  const list = Array.isArray(parsed.prompts)
    ? parsed.prompts.map((p, i) => {
        const prompt = fitLength(String(p.prompt || '').trim(), minChars, maxChars, expansionCtx(s, i));
        return {
          prompt,
          negativePrompt: String(p.negativePrompt || compiled.negativePrompt),
          lengthOk: prompt.length >= minChars && prompt.length <= maxChars,
        };
      })
    : [];
  return { prompts: list, provider, fallback };
}

// ---------------------------------------------------------------------------
// Firestore — saved prompt drafts (users/{uid}/prompt_drafts)
// ---------------------------------------------------------------------------

function draftsColl(uid) {
  return collection(db, 'users', uid, 'prompt_drafts');
}

export function subscribeDrafts(uid, cb, onError) {
  if (!uid) {
    cb([]);
    return () => {};
  }
  return onSnapshot(query(draftsColl(uid), orderBy('updatedAt', 'desc')), (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }, (err) => {
    // Never wipe drafts on a transient listener error — keep the
    // last-good list; the caller re-subscribes via onError.
    if (typeof onError === 'function') onError(err);
    else cb([]);
  });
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
  const headers = ['Prompt', 'Negative Prompt'];
  const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const rows = (items || []).map((it) => [
    esc(cleanPromptText(it.prompt)),
    esc(onePara(it.negativePrompt)),
  ]);
  return [headers.map((h) => `"${h}"`).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function buildPromptTxt(items) {
  return (items || [])
    .map((it) => cleanPromptText(it.prompt))
    .filter(Boolean)
    .join('\n\n');
}

// One clean paragraph: strips leading labels like "Prompt:", "**Prompt 01:**"
// and collapses all internal line breaks into single spaces.
export function cleanPromptText(s) {
  let t = String(s || '').replace(/\*\*/g, '').trim();
  t = t.replace(/^\s*prompt\s*(#?\d+\s*[:\-–.)\]]?|\s*[:\-–]\s*)\s*/i, '');
  return onePara(t);
}

export function onePara(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

export function downloadText(content, filename, type = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}