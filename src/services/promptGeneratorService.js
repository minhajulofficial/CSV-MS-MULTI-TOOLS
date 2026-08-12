// Microstock Prompt Generator — service layer.
//
// Everything the standalone prompt-builder tool needs:
//   * constant banks (AI models, microstock platforms, aspect ratios,
//     style-fusion chips, moods, lighting, camera presets, negative
//     caption bank)
//   * buildTemplatePrompt()   deterministic compiler used for the live
//                             preview (free, computed client-side)
//   * polishPromptWithAi()    optional AI rewrite pass that rides the
//                             existing BYOK provider/key/fallback
//                             machinery from aiApi.runVisionAi
//   * Firestore persistence   save/load/delete prompt drafts per user
//   * CSV helpers             parse a concept CSV, build + download an
//                             export CSV
//
// The template part is Computed (client-side, deterministic); the AI
// polish pass is AI Insight and costs credits (charged by the tool's
// gating config via useToolGate).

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
  { id: 'recraft',     name: 'Recraft',           note: 'Ratio set separately', arSuffix: false },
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

// Style-fusion chips. Selecting several blends their phrases into the
// positive prompt (deterministic — the user sees the raw effect live).
export const STYLE_CHIPS = [
  { id: 'photorealistic', label: 'Photo-real',     phrase: 'ultra-photorealistic, true-to-life texture and material detail' },
  { id: 'cinematic',      label: 'Cinematic',      phrase: 'cinematic color grading, dramatic lighting, shallow depth of field' },
  { id: 'minimal',        label: 'Minimal',        phrase: 'minimalist composition, generous negative space, clean lines' },
  { id: 'flatVector',     label: 'Flat vector',    phrase: 'flat vector illustration, clean geometric shapes, consistent balanced palette' },
  { id: '3dRender',       label: '3D render',      phrase: 'high-quality 3D render, soft studio lighting, subtle subsurface detail' },
  { id: 'watercolor',     label: 'Watercolor',     phrase: 'soft watercolor illustration, organic paper texture, gentle edges' },
  { id: 'darkMoody',      label: 'Dark & moody',   phrase: 'dark moody atmosphere, deep shadows, high contrast' },
  { id: 'brightAiry',     label: 'Bright & airy',  phrase: 'bright and airy, soft diffused daylight, pastel palette' },
  { id: 'editorial',      label: 'Editorial',      phrase: 'editorial photography, documentary style, natural light, candid feel' },
  { id: 'macro',          label: 'Macro',          phrase: 'extreme macro detail, razor-sharp focus' },
  { id: 'isometric',      label: 'Isometric',      phrase: 'isometric 3D composition, consistent 45-degree angle' },
  { id: 'lineArt',        label: 'Line art',       phrase: 'delicate line art, minimal shading, single-color strokes' },
];

export const SHORT_STYLES = ['flatVector', 'lineArt', '3dRender'];

export const MOOD_OPTIONS = [
  'serene', 'energetic', 'moody', 'playful', 'professional', 'cozy',
  'dramatic', 'minimal', 'nostalgic', 'futuristic',
];

export const LIGHTING_OPTIONS = [
  'natural daylight', 'golden hour', 'studio softbox', 'neon glow',
  'overcast diffused', 'rim light', 'candlelight', 'dramatic spot',
];

export const CAMERA_BANK = [
  { id: '',            phrase: '' },
  { id: 'portrait85',  phrase: '85mm f/1.8 portrait',          hint: 'Portrait / bokeh' },
  { id: 'product50',   phrase: '50mm f/8 product shot',        hint: 'Product / flat lay' },
  { id: 'wide24',      phrase: '24mm f/11 wide landscape',     hint: 'Landscape / space' },
  { id: 'macro100',    phrase: '100mm f/5.6 macro',            hint: 'Macro detail' },
  { id: 'tele200',     phrase: '200mm f/2.8 compressed',       hint: 'Isolation / crowds' },
];

// Negative-prompt caption bank. Selecting one seeds the negative prompt;
// "Auto-safety" appends brand/trademark exclusions.
export const CAPTION_BANK = [
  {
    id: 'default',
    label: 'General quality',
    negative: 'blurry, low quality, low resolution, watermark, text, logo, signature, cropped, out of frame, deformed hands, extra fingers, bad anatomy, ugly, duplicate, jpeg artifacts',
  },
  {
    id: 'photoreal',
    label: 'Photo-real fixes',
    negative: 'plastic skin, oversharpened, HDR halos, contrast boosted, fake bokeh, uncanny valley, wax skin',
  },
  {
    id: 'vector',
    label: 'Vector / flat fixes',
    negative: 'rasterized edges, inconsistent stroke width, gradient banding, messy bezier, duplicate shapes, drop shadows on flat shapes',
  },
  {
    id: 'render3d',
    label: '3D render fixes',
    negative: 'blender default render, flat shading, topology lines, viewport grid, untextured grey, clay material, wrong scale',
  },
  {
    id: 'text-art',
    label: 'Text & typography',
    negative: 'garbled text, misspelled words, random letters, lorem ipsum, QR codes, barcodes',
  },
];

const AUTO_SAFETY_NEGATIVES = 'trademarked characters, brand logos, celebrity likenesses, copyrighted anime, copyrighted movie characters';

// Length presets append progressively richer detail phrases.
const LENGTH_EXTRA = {
  short: [],
  medium: ['sharp focus', 'professional composition', 'high level of detail'],
  long: [
    'sharp focus', 'professional composition', 'high level of detail',
    'intricate texture detail', 'wide tonal range', 'balanced negative space',
    'visually rich but uncluttered scene',
  ],
};
export const LENGTH_OPTIONS = [
  { id: 'short',  label: 'Short',  hint: 'Fast / low-cost image models' },
  { id: 'medium', label: 'Medium', hint: 'Balanced — recommended for stock' },
  { id: 'long',   label: 'Long',   hint: 'Max detail for high-end models' },
];

// "Surprise me" sample concepts.
export const SAMPLE_CONCEPTS = [
  { subject: 'a minimalist flat-lay of a laptop, coffee cup and plant on a warm oak desk', action: 'arranged diagonally for depth', environment: 'home office', props: 'open notebook, glasses, small cactus', colors: 'warm neutrals with sage green accent', mood: 'calm, productive', lighting: 'soft window daylight from the left', camera: '50mm f/8 product shot', composition: 'top-down view, generous negative space' },
  { subject: 'a young delivery rider on a scooter crossing a rainy city junction at dusk', action: 'moving left to right with motion blur on the background', environment: 'downtown street with neon shop signs', props: 'yellow waterproof jacket, delivery bag', colors: 'cool blue-tinted scene with warm neon highlights', mood: 'energetic, metropolitan', lighting: 'mixed neon and wet-street reflections', camera: '85mm f/1.8 portrait', composition: 'rule of thirds, rider on the right third' },
  { subject: 'a single ripe avocado split open on a light stone plate', action: 'showing the creamy green interior', environment: 'bright kitchen counter', props: 'sprig of coriander, slice of grainy bread', colors: 'green and cream with soft shadows', mood: 'fresh, healthy', lighting: 'studio softbox from above', camera: '100mm f/5.6 macro', composition: 'centered, clean background' },
  { subject: 'a grandfather and child planting a small sapling in a garden', action: 'sharing a watering can, smiling', environment: 'suburban backyard in spring', props: 'gardening gloves, trowel', colors: 'fresh greens and earthy browns', mood: 'warm, hopeful, family', lighting: 'golden hour backlight', camera: '200mm f/2.8 compressed', composition: 'candid, shallow depth of field' },
  { subject: 'an isometric illustration of a tiny startup office interior', action: 'staff working at desks, coffee machine in the corner', environment: 'open-plan office with a ping-pong table', props: 'monitors, plants, whiteboard', colors: 'flat dusty-teal and coral accents', mood: 'playful, productive', lighting: 'soft diffused ambient', camera: '', composition: 'isometric 45-degree view, clean flat style' },
  { subject: 'close-up of a macro dewdrop balancing on the tip of a green grass blade', action: 'reflecting the blurred garden bokeh inside the drop', environment: 'soft-focus garden background', props: 'strands of morning grass', colors: 'emerald green with jewel-like highlights', mood: 'serene, delicate', lighting: 'early morning backlight', camera: '100mm f/5.6 macro', composition: 'extreme close-up, shallow depth of field' },
];

// ---------------------------------------------------------------------------
// Template compiler (deterministic — Computed data, free to use)
// ---------------------------------------------------------------------------

/**
 * Build the positive + negative prompt template from the form fields and
 * output options. Fully deterministic — no AI involved — so it can be
 * rendered live as the user types. Returns null when there's no subject.
 *
 * @param {object} fields { subject, action, environment, props, colors,
 *                          mood, lighting, camera, composition, negativeWords }
 * @param {object} opts   { ratio, model, platform, length, styles,
 *                          captionBankId, autoAugment }
 */
export function buildTemplatePrompt(fields = {}, opts = {}) {
  const subject = String(fields.subject || '').trim();
  if (!subject) return null;

  const model = TARGET_MODELS.find((m) => m.id === opts.model) || TARGET_MODELS[0];
  const platform = STOCK_PLATFORMS.find((p) => p.id === opts.platform) || STOCK_PLATFORMS[0];
  const styles = (opts.styles || []).filter((s) => STYLE_CHIPS.some((c) => c.id === s));
  const stylePhrase = styles.map((s) => (STYLE_CHIPS.find((c) => c.id === s) || {}).phrase).filter(Boolean).join(', ');
  const isVector = styles.some((s) => s === 'flatVector' || s === 'lineArt');
  const is3d = styles.some((s) => s === '3dRender');
  const kind = isVector
    ? 'Professional microstock vector illustration'
    : is3d
      ? 'Professional microstock 3D render'
      : 'Professional microstock photograph';

  const camera = CAMERA_BANK.find((c) => c.id === (fields.camera || '')) || CAMERA_BANK[0];
  const cameraPhrase = camera && camera.phrase ? `captured with ${camera.phrase}` : '';

  const length = (opts.length && LENGTH_EXTRA[opts.length]) || LENGTH_EXTRA.medium;
  const platformLabel =
    opts.platform === 'general' ? 'stock content marketplaces' : platform.name || 'microstock platforms';

  const parts = [];
  if (stylePhrase) parts.push(stylePhrase);
  parts.push(`${kind} of ${subject}${fields.action ? `, ${String(fields.action).trim()}` : ''}`);
  if (fields.environment) parts.push(`environment: ${String(fields.environment).trim()}`);
  if (fields.props) parts.push(`props: ${String(fields.props).trim()}`);
  if (fields.colors) parts.push(`color palette: ${String(fields.colors).trim()}`);
  if (fields.mood) parts.push(`mood: ${String(fields.mood).trim()}`);
  if (fields.lighting) parts.push(`lighting: ${String(fields.lighting).trim()}`);
  if (cameraPhrase) parts.push(cameraPhrase);
  if (fields.composition) parts.push(`composition: ${String(fields.composition).trim()}`);
  parts.push(`clean commercial-quality result, optimized for ${platformLabel}`);
  parts.push(...length);

  let prompt = parts.filter(Boolean).join(', ').replace(/\s{2,}/g, ' ').trim();
  // Midjourney / Ideogram accept an inline --ar flag; others set the
  // ratio in their own tools, so we only annotate in the preview.
  if (model.arSuffix && opts.ratio) {
    prompt += ` --ar ${opts.ratio}`;
  }

  // Negative prompt: seeded caption bank + optional auto-safety + user words.
  const bank = CAPTION_BANK.find((b) => b.id === opts.captionBankId) || CAPTION_BANK[0];
  const negParts = [bank.negative];
  if (opts.autoAugment) negParts.push(AUTO_SAFETY_NEGATIVES);
  if (fields.negativeWords) negParts.push(String(fields.negativeWords).trim());
  const negativePrompt = [...new Set(negParts.filter(Boolean).join(', ').split(','))]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');

  return {
    prompt,
    negativePrompt,
    ratio: opts.ratio || '1:1',
    model: model.id,
    modelName: model.name,
    platform: platform.id,
    platformName: platform.name,
    length: opts.length || 'medium',
    styles,
  };
}

// ---------------------------------------------------------------------------
// AI polish pass (AI Insight — costs credits, charged by the caller)
// ---------------------------------------------------------------------------

export function parseJsonStrict(text) {
  const safe = typeof text === 'string' ? text : JSON.stringify(text);
  const cleaned = safe.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch {
        throw new Error('AI returned invalid JSON.');
      }
    }
    throw new Error('AI returned invalid JSON.');
  }
}

function polishInstruction(template, fields) {
  const spec = {
    subject: fields.subject,
    action: fields.action,
    environment: fields.environment,
    props: fields.props,
    colors: fields.colors,
    mood: fields.mood,
    lighting: fields.lighting,
    camera: fields.camera,
    composition: fields.composition,
    templatePrompt: template.prompt,
    baseNegative: template.negativePrompt,
    ratio: template.ratio,
    targetModel: template.modelName,
    targetPlatform: template.platformName,
  };
  return `You are a senior AI prompt engineer writing image-generation prompts for a microstock contributor toolkit.

Rewrite the prompt below into a single production-grade prompt and keep the negative prompt clean. Honor the user's fields but improve word choice, ordering and specificity. Keep the output stock-legal (no trademarked characters or brand claims).

FORM FIELDS:
${JSON.stringify(spec, null, 2)}

Return STRICT JSON only (no markdown, no prose):
{
  "prompt": "rewritten detailed prompt",
  "negativePrompt": "cleaned comma-separated negative prompt",
  "ratio": "one of the provided ratio values"
}`;
}

/**
 * Ask the AI model to polish the computed template. Rides the same
 * BYOK provider/key/fallback stack as every other tool. The caller is
 * responsible for the credit charge via the tool's gating config.
 */
export async function polishPromptWithAi(template, fields, callbacks = {}) {
  const { text, provider, fallback } = await runVisionAi(
    polishInstruction(template, fields),
    PLACEHOLDER_PNG_B64,
    'image/png',
    callbacks,
  );
  const parsed = parseJsonStrict(text);
  return {
    prompt: parsed.prompt || template.prompt,
    negativePrompt: parsed.negativePrompt || template.negativePrompt,
    ratio: parsed.ratio || template.ratio,
    provider,
    fallback,
  };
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

export async function listDrafts(uid) {
  if (!uid) return [];
  const snap = await getDocs(query(draftsColl(uid), orderBy('updatedAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Create or update a draft. Pass `id` to update an existing doc. The
 * `draft` payload holds the form snapshot (fields + opts) plus a name.
 */
export async function saveDraft(uid, draft) {
  if (!uid) throw new Error('Sign in to save drafts.');
  const payload = {
    uid,
    name: String(draft.name || 'Untitled draft'),
    fields: draft.fields || {},
    opts: draft.opts || {},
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

// ---------------------------------------------------------------------------
// CSV helpers
// ---------------------------------------------------------------------------

/**
 * Parse an uploaded CSV of concepts. Reads the `subject` column
 * (case-insensitive) or falls back to the first column. Also carries any
 * other columns through so a contributor can pre-fill action/environment.
 * Returns [{ subject, ...row }].
 */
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

/** Build a CSV export from generated prompt rows. */
export function buildPromptCsv(items) {
  const headers = ['Subject', 'Prompt', 'Negative Prompt', 'Ratio', 'Model', 'Platform'];
  const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const rows = (items || []).map((it) => [
    esc(it.subject),
    esc(it.prompt),
    esc(it.negativePrompt),
    esc(it.ratio),
    esc(it.modelName),
    esc(it.platformName),
  ]);
  return [headers.map((h) => `"${h}"`).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function downloadText(content, filename) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}