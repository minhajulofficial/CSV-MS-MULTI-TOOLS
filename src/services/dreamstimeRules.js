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
//
// Thresholds are deliberately two-tier: `error` is reserved for the numbers
// we're confident are hard submit limits, `warn` covers the stricter
// "recommended" figures. That way a borderline asset is flagged but never
// blocked on a number we can't verify. Every threshold lives in
// DREAMSTIME_LIMITS below, so if Dreamstime changes a rule this file is the
// only thing that needs editing.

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

/**
 * Dreamstime requires an AI-generated asset to declare itself. We standardise
 * on one sentence and force it to be the *last* thing in the description so a
 * reviewer sees it without having to read the whole entry.
 */
export const AI_DISCLOSURE = 'This is AI-generated.';

/** True when `text` already finishes with the AI disclosure sentence. */
export function endsWithAIDisclosure(text) {
  return /this\s+is\s+ai[\s-]?generated\s*\.?\s*$/i.test(String(text || '').trim());
}

export const DREAMSTIME_LIMITS = {
  titleMin: 5,
  titleMax: 250,
  descMin: 50,
  descMax: 756,
  kwMin: 7,
  // Owner-requested floor. Between kwMin and kwRecommendedMin we warn
  // instead of erroring — 7-9 keywords still uploads fine, it's just weak
  // for search ranking.
  kwRecommendedMin: 10,
  kwMax: 80,
  kwHardCap: 50,
  maxCategories: 3,
  // Above this ratio of shared content words, the description is treated as
  // a restatement of the title rather than an expansion of it.
  titleDescOverlapWarn: 0.8,
};

// Words too common to count as evidence that a description is specific.
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'by',
  'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'this', 'that',
  'these', 'those', 'it', 'its', 'or', 'but', 'not', 'no', 'up', 'out',
  'over', 'under', 'into', 'onto', 'about', 'above', 'below', 'near',
  'image', 'photo', 'picture', 'background', 'view', 'shot', 'close',
]);

function contentWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

/**
 * Map a mixed array of category ids, numeric strings or category names to
 * canonical numeric ids. Unknown entries are dropped. Used so validation and
 * CSV export both work whether the categories came from the sidebar picker
 * (ids) or straight out of the AI response (names).
 */
export function toCategoryIds(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  value.forEach((entry) => {
    if (entry == null) return;
    const asNum = Number(entry);
    if (Number.isFinite(asNum) && DREAMSTIME_CATEGORIES.some((c) => c.id === asNum)) {
      if (!out.includes(asNum)) out.push(asNum);
      return;
    }
    const name = String(entry).trim().toLowerCase();
    if (!name) return;
    const match = DREAMSTIME_CATEGORIES.find((c) => c.name.toLowerCase() === name)
      // Tolerate the AI returning a partial name, e.g. "AI generated".
      || DREAMSTIME_CATEGORIES.find((c) => c.name.toLowerCase().includes(name));
    if (match && !out.includes(match.id)) out.push(match.id);
  });
  return out;
}

/** Same input as toCategoryIds, but returns display names for the CSV. */
export function toCategoryNames(value) {
  return toCategoryIds(value)
    .map((id) => DREAMSTIME_CATEGORIES.find((c) => c.id === id)?.name)
    .filter(Boolean);
}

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
  const cats = toCategoryIds(opts.categories);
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

  // ---- Identical / near-identical title & description ----
  // Dreamstime rejects "similar/identical title and description", so an exact
  // match isn't the only failure mode — a description that just restates the
  // title in different word order counts too. We compare the sets of content
  // words and flag a high overlap.
  if (title && desc) {
    if (title.toLowerCase() === desc.toLowerCase()) {
      out.push({ level: 'warn', msg: 'Title and description are identical — the description should expand on the title.' });
    } else {
      const titleWordSet = new Set(contentWords(title));
      const descWordSet = new Set(contentWords(desc));
      const smaller = Math.min(titleWordSet.size, descWordSet.size);
      if (smaller >= 3) {
        let shared = 0;
        titleWordSet.forEach((w) => { if (descWordSet.has(w)) shared++; });
        const overlap = shared / smaller;
        if (overlap >= DREAMSTIME_LIMITS.titleDescOverlapWarn) {
          out.push({
            level: 'warn',
            msg: `Description repeats ${Math.round(overlap * 100)}% of the title's words — Dreamstime rejects a description that is too similar to the title. Add new detail instead of rephrasing.`,
          });
        }
      }
    }
  }

  // ---- "Info is too general" ----
  // Dreamstime's rejection notice asks for specifics: locations, landmark
  // names, flora/fauna species, and what makes the shot stand out. A short
  // description carrying no proper noun and no number is the usual culprit.
  if (desc && desc.length >= DREAMSTIME_LIMITS.descMin) {
    const words = desc.split(/\s+/).filter(Boolean);
    // Skip the opening word — a capital there is just sentence case.
    const hasProperNoun = words.slice(1).some((w) => /^[A-Z][a-z]{2,}/.test(w));
    const hasNumber = /\d/.test(desc);
    if (words.length < 18 && !hasProperNoun && !hasNumber) {
      out.push({
        level: 'warn',
        msg: 'Description looks generic — name the location, landmark, or flora/fauna species, and say what makes this image stand out.',
      });
    }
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
  } else if (kws.length < DREAMSTIME_LIMITS.kwRecommendedMin) {
    out.push({ level: 'warn', msg: `${kws.length} keywords will upload, but ${DREAMSTIME_LIMITS.kwRecommendedMin}+ is recommended for search ranking.` });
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

  // ---- Categories ----
  if (cats.length > DREAMSTIME_LIMITS.maxCategories) {
    out.push({ level: 'error', msg: `${cats.length} categories selected — Dreamstime accepts at most ${DREAMSTIME_LIMITS.maxCategories}.` });
  }

  // ---- AI-generated rules ----
  // The disclosure has to be the closing sentence, not just mentioned
  // somewhere — that's what the generator now enforces, so anything else
  // means the text was hand-edited afterwards.
  if (isAI) {
    if (!endsWithAIDisclosure(desc)) {
      out.push({ level: 'error', msg: `AI-generated image: the description must end with "${AI_DISCLOSURE}".` });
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
  const nonAscii = Array.from(`${title} ${desc}`).filter((ch) => ch.charCodeAt(0) > 127).length;
  if (nonAscii > 8) {
    out.push({ level: 'warn', msg: 'Title/description has significant non-English text — Dreamstime requires English.' });
  }

  return out;
}
