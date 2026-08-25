// Dreamstime-specific contributor rules for the metadata generator.
//
// Source of truth: Dreamstime contributor guidelines + the rules supplied by
// the product owner. The web generator exports a 4-column CSV (Title,
// Description, Keywords, Filename) so the category is surfaced as a flow aid
// (and added to the export) rather than a hard submit field.
//
// NOTE: the product owner specified a keyword max of 80; Dreamstime's
// documented hard cap is 50, so we enforce the owner's 80 but WARN when the
// list exceeds 50 (those extras may be dropped on upload).

export const DREAMSTIME_CATEGORIES = [
  { id: 1, name: 'Abstract' },
  { id: 2, name: 'Animals/Wildlife' },
  { id: 3, name: 'Architecture/Buildings' },
  { id: 4, name: 'Backgrounds/Textures' },
  { id: 5, name: 'Business/Finance' },
  { id: 6, name: 'Cartoons/Characters/Illustrations' },
  { id: 7, name: 'Educational/Instructional' },
  { id: 8, name: 'Festivals/Holidays' },
  { id: 9, name: 'Food/Drink' },
  { id: 10, name: 'Health/Beauty' },
  { id: 11, name: 'Hospital/Medical' },
  { id: 12, name: 'Industrial' },
  { id: 13, name: 'Interiors' },
  { id: 14, name: 'Landscapes' },
  { id: 15, name: 'Logistics/Transportation' },
  { id: 16, name: 'People' },
  { id: 17, name: 'Plants/Flora' },
  { id: 18, name: 'Objects' },
  { id: 19, name: 'Religion' },
  { id: 20, name: 'Science/Technology' },
  { id: 21, name: 'Signs/Symbols' },
  { id: 22, name: 'Sports/Recreation' },
  { id: 23, name: 'Still Life' },
  { id: 24, name: 'Fashion' },
  { id: 25, name: 'Illustrations & Clipart / AI generated' },
  { id: 26, name: 'Travel/Leisure' },
];

export const AI_CATEGORY_ID = 25;

export const DREAMSTIME_LIMITS = {
  titleMin: 5,
  titleMax: 250,
  descMin: 50,
  descMax: 756,
  kwMin: 7,
  kwMax: 80,
  kwHardCap: 50,
  maxCategories: 3,
};

/**
 * Validate generated metadata against Dreamstime's contributor rules.
 * @param {{title?:string, description?:string, keywords?:string[]}} meta
 * @param {{categories?:number[], isAIGenerated?:boolean}} opts
 * @returns {Array<{level:'error'|'warn', msg:string}>}
 */
export function validateDreamstime(meta, opts = {}) {
  const out = [];
  const title = String(meta?.title || '').trim();
  const desc = String(meta?.description || '').trim();
  const kws = Array.isArray(meta?.keywords)
    ? meta.keywords.map((k) => String(k).trim()).filter(Boolean)
    : [];
  const cats = Array.isArray(opts.categories) ? opts.categories : [];
  const isAI = !!opts.isAIGenerated;

  // ---- Title ----
  if (title.length < DREAMSTIME_LIMITS.titleMin) {
    out.push({ level: 'error', msg: `Title is ${title.length} chars — Dreamstime requires at least ${DREAMSTIME_LIMITS.titleMin}.` });
  }
  if (title.length > DREAMSTIME_LIMITS.titleMax) {
    out.push({ level: 'error', msg: `Title is ${title.length} chars — Dreamstime max is ${DREAMSTIME_LIMITS.titleMax}.` });
  }

  // ---- Description ----
  if (!desc) {
    out.push({ level: 'error', msg: 'Description is empty — Dreamstime requires a description.' });
  } else {
    if (desc.length > DREAMSTIME_LIMITS.descMax) {
      out.push({ level: 'warn', msg: `Description is ${desc.length} chars — Dreamstime recommends ≤ ${DREAMSTIME_LIMITS.descMax}.` });
    }
    if (desc.length < DREAMSTIME_LIMITS.descMin) {
      out.push({ level: 'warn', msg: `Description is short (${desc.length} chars). Add detail — Dreamstime rejects generic info.` });
    }
  }

  // ---- Identical title & description ----
  if (title && desc && title.toLowerCase() === desc.toLowerCase()) {
    out.push({ level: 'warn', msg: 'Title and description are identical — the description should expand on the title.' });
  }

  // ---- ALL CAPS ----
  const titleWords = title.split(/\s+/).filter(Boolean);
  const descWords = desc.split(/\s+/).filter(Boolean);
  const allCaps = (words) => words.length > 0 && words.every((w) => w === w.toUpperCase() && /[A-Z]/.test(w));
  if (allCaps(titleWords)) out.push({ level: 'warn', msg: 'Title is ALL CAPS — avoid capital letters (CAPS LOCK).' });
  if (allCaps(descWords)) out.push({ level: 'warn', msg: 'Description is ALL CAPS — avoid capital letters (CAPS LOCK).' });

  // ---- Keywords ----
  if (kws.length < DREAMSTIME_LIMITS.kwMin) {
    out.push({ level: 'error', msg: `Only ${kws.length} keywords — Dreamstime requires at least ${DREAMSTIME_LIMITS.kwMin}.` });
  }
  if (kws.length > DREAMSTIME_LIMITS.kwHardCap) {
    out.push({ level: 'warn', msg: `Dreamstime's hard keyword cap is ${DREAMSTIME_LIMITS.kwHardCap}; ${kws.length} may be truncated on upload.` });
  }
  if (kws.length > DREAMSTIME_LIMITS.kwMax) {
    out.push({ level: 'warn', msg: `Keywords exceed the ${DREAMSTIME_LIMITS.kwMax} you configured.` });
  }
  // Spammy repeats (same stem in many forms).
  const stems = new Set();
  kws.forEach((k) => {
    const s = k.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
    if (s) stems.add(s);
  });
  if (kws.length > 4 && stems.size < kws.length * 0.6) {
    out.push({ level: 'warn', msg: 'Many keywords look like repeats of the same word (spam) — keep them distinct.' });
  }

  // ---- AI-generated rules ----
  if (isAI) {
    const aiMentioned = /ai|artificial intelligence|generated|generative|midjourney|stable diffusion|dall|flux|text-?to-?image|machine learning/i.test(
      `${title} ${desc}`,
    );
    if (!aiMentioned) {
      out.push({ level: 'error', msg: 'AI-generated image: the description/title must clearly state it is generated using AI.' });
    }
    if (!cats.includes(AI_CATEGORY_ID)) {
      out.push({ level: 'error', msg: 'AI-generated image: must include the "Illustrations & Clipart / AI generated" category.' });
    }
  }

  // ---- Model release without a person (soft) ----
  const mrMention = /\bmodel release\b|\bmr\b|released for publication/i.test(`${title} ${desc}`);
  const personMention = /\bperson\b|\bpeople\b|\bman\b|\bwoman\b|\bchild\b|\bface\b|portrait|model\b/i.test(`${title} ${desc}`);
  if (mrMention && !personMention) {
    out.push({ level: 'warn', msg: 'Mentions a model release but no person detected — only mark MR when the image has recognizable people.' });
  }

  // ---- English-only (soft heuristic) ----
  const nonAscii = (`${title} ${desc}`).replace(/[\x00-\x7F]/g, '').length;
  if (nonAscii > 8) {
    out.push({ level: 'warn', msg: 'Title/description has significant non-English text — Dreamstime requires English.' });
  }

  return out;
}
