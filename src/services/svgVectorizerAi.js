// Magic Layer Pro — AI REBUILD mode (pure logic, no AI client import).
//
// The AI does NOT emit raw SVG. Instead it returns structured layout JSON
// (analysis call, then one call per section), and this module assembles
// the SVG deterministically — so the output always matches the format
// contract reverse-engineered from ollete_executive_overview_editable.svg
// (research/reference-port-spec.md §4): named <g> layers, semantic
// <…Grad> gradients, live <text>, photo regions as cropped base64
// <image>s sliced from the SOURCE image (the model never invents photo
// content).
//
// The actual vision calls are injected (visionCall / parseJson) so this
// module is unit-testable without keys: production wires runVisionAi
// (see svgVectorizerService.js) and the robust parseAiJson in this
// module. runVisionAi takes no AbortSignal, so Stop is a guard flag
// checked between section calls; an in-flight call's late result is ignored.

import { xmlEscape } from './svgVectorizerFree.js';

export const AI_MAX_SECTIONS = 8;
// Raised 2048 -> 4096 (AI-quality round 2026-12-05): the fix round's own
// REPORT §6.3 flagged that a truncated analysis JSON could still occur,
// and the live 2026-12-05 run's first analysis was unusable — a larger
// budget leaves room for all 8 sections. Per-section calls already use
// 4096.
export const AI_ANALYSIS_MAX_TOKENS = 4096;
export const AI_SECTION_MAX_TOKENS = 4096;

const TEXT_WEIGHTS = new Set(['normal', 'bold', '900', '400', '700']);

/** Minimal-number formatting like the example (56, 15.5, 11.5 — no trailing .0). */
export function fmtNum(v) {
  const r = Math.round(Number(v) * 10) / 10;
  return Number.isFinite(r) ? String(r) : '0';
}

function sanitizeId(s, fallback) {
  const clean = String(s == null ? '' : s).replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  return clean || fallback;
}

export function slugifyTitle(title) {
  const clean = String(title || 'Magic Layer Pro Design')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return clean || 'Magic_Layer_Pro_Design';
}

// ---------------------------------------------------------------------------
// Prompts (the JSON contract the model must answer with)
// ---------------------------------------------------------------------------

export function buildAnalysisPrompt(strict) {
  const lines = [
    'You are a senior graphic designer rebuilding a slide/poster as structured SVG.',
    'Analyse the image and return ONLY a JSON object, no other text, no markdown fences.',
    'Exact shape:',
    '{"title": "design title", "width": 1536, "height": 1024,',
    ' "gradients": [{"id": "bgFrameGrad", "type": "linear", "x1": "0%", "y1": "0%", "x2": "100%", "y2": "100%", "stops": [{"offset": "0%", "color": "#05132E"}]}],',
    ' "sections": [{"id": "Hero_Banner", "name": "Hero Banner", "bbox": {"x": 0, "y": 0, "w": 1536, "h": 312}}]}',
    'Rules:',
    '- width/height are the design canvas in source pixels.',
    '- gradients: invent semantic ids ending in Grad, with hex stops. Omit the array if the design has no gradients.',
    '- sections are the top-level layers in paint order, background first. At most 8 sections.',
    '- each section bbox is in source pixels and must stay inside the canvas.',
    '- bbox numbers are plain numbers in source pixels (never strings, never 0–1 fractions).',
    '- section ids are short PascalCase names (letters, digits, underscore only).',
    // Layout round 2 (2026-12-05): the live run returned a Header
    // section with ONE text ("Executive Overview") and no photos — the
    // whole top hero (logo, tagline, title, subtitle, hero photos)
    // never reached the layout, so no repair could restore it (the
    // repair can only fix what the model returns). The analysis must
    // cover the header and the hero band as their own sections.
    '- cover the whole design: include a section for the top header/banner (logo name, tagline, title, subtitle) and a section for the hero image band when the design has one. Do not merge the header\'s texts into other sections, and do not leave the header as a single text when the design visibly has more.',
    // Layout round 2026-12-05: the live runs returned a full-canvas photo
    // as the background section, so every live text sat on a photo that
    // already contained that text (ghosting/duplication everywhere).
    // Backgrounds are shapes, never a photo of the whole design.
    '- a section background is a solid colour or a gradient, NEVER a photo. Do not put a photo that covers the whole canvas (or a whole section) in any section.',
  ];
  if (strict) {
    // Retry prompt (live failure 2026-12-05): the first analysis call
    // returned output the parser could not use, so the retry repeats
    // the contract in the strongest possible terms.
    lines.push(
      'STRICT: Reply with ONLY the raw JSON object. No markdown fences, no code block, no explanation, no text before or after the JSON. Keep the JSON compact.',
      // Offset-fix round 2026-12-06: live check #4 lost 7 of 8
      // sections to invalid bboxes — restate the bbox object shape
      // exactly, and forbid the alternate shapes the model drifts to.
      'STRICT bbox: every section bbox MUST be exactly {"x": <number>, "y": <number>, "w": <number>, "h": <number>} in source pixels — do not use width/height, left/top, right/bottom, arrays, or 0–1 fractions.',
    );
  }
  return lines.join('\n');
}

export function buildSectionPrompt(section, title, gradientIds, strict) {
  const grads = (gradientIds || []).length
    ? `Only these gradients exist (use fill "url(#id)" or a hex colour): ${gradientIds.join(', ')}.`
    : 'There are no gradients in this design — use hex fills only.';
  const lines = [
    `You are a senior graphic designer rebuilding one section of "${title}".`,
    `Rebuild ONLY the section "${section.name}". The image is the cropped section: local coordinates, origin at the section's top-left, size ${section.bbox.w}x${section.bbox.h} px.`,
    // Layout round 2026-12-05: the crop image sent to the model is
    // UPSCALED (short side >= 512px), so the pixels you see are larger
    // than the stated size. Report every coordinate in the STATED size
    // above — scale your readings DOWN by the same factor (a point
    // two-thirds down the image you see is two-thirds down the stated
    // size, not two-thirds of the enlarged pixel count). Coordinates
    // reported in the enlarged pixels land outside their panels and
    // past the bottom of the canvas (live 2026-12-05: bullets 175px
    // below their panel, 32 texts past the 1024px canvas edge).
    'IMPORTANT: the image you see may be shown ENLARGED. Always report coordinates in the stated section size above, never in the enlarged image pixels.',
    'Return ONLY a JSON object, no other text, no markdown fences. Exact shape:',
    '{"shapes": [{"type": "rect", "x": 0, "y": 0, "w": 100, "h": 50, "rx": 4, "fill": "#FFFFFF", "stroke": "#E5B94C", "strokeWidth": 2}],',
    ' "texts": [{"x": 100, "y": 50, "size": 24, "weight": "bold", "fill": "#0B1F44", "anchor": "middle", "text": "Executive Overview"}],',
    ' "photos": [{"x": 10, "y": 10, "w": 200, "h": 120, "format": "jpeg"}]}',
    'Rules:',
    '- shapes: type is rect, circle, ellipse, polygon or path. Keep the count small — only the shapes that define the section.',
    `- ${grads}`,
    '- texts: one object per visible text line. Copy the text EXACTLY, numbers included. x/y are the text position in local pixels, size in px, weight is normal, bold or 900, fill is a hex colour, anchor is start (default) or middle for centred text.',
    // Layout round 2 (2026-12-05): the live run\'s Header section came
    // back with ONE text and NO photos although the crop visibly holds
    // the logo, the tagline, the title, the subtitle and a photo strip
    // — the model skipped what it was not told to return. Say it
    // plainly: every visible line and every photo region counts.
    '- return EVERY visible text line in this section — including the logo name, taglines, titles, subtitles and small labels — and EVERY photo region (hero images, portraits, product photos). Do not omit a visible line because it is small or stylised; if a text is hard to read, copy your best reading rather than skipping it.',
    '- if a text is small, read it carefully letter by letter — never shorten or truncate a word.',
    '- photos: rectangular photo regions only — give the local bbox and format jpeg (or png when the photo needs transparency). Do NOT describe photo content; the photo is cropped from the source image.',
    '- omit any array that is empty.',
  ];
  if (strict) {
    lines.push(
      'STRICT: Reply with ONLY the raw JSON object. No markdown fences, no code block, no explanation, no text before or after the JSON. Keep the JSON compact.',
    );
  }
  return lines.join('\n');
}

/**
 * Prompt for a BACKGROUND section (reliability round 2026-12-06).
 *
 * A background section is the flat base colour/gradient behind
 * everything else — it has no text, no photos and no shapes of its
 * own, so the full section schema is unanswerable for it. Live check
 * #3 (2026-12-06) died twice on Section "Background" returning
 * unparsable output: the crop is the whole design, the model answers
 * with a huge/truncated JSON (or prose) and the run dies. This prompt
 * asks for ONE fill only — a response too small to truncate.
 */
export function buildBackgroundPrompt(section, title, gradientIds, strict) {
  const grads = (gradientIds || []).length
    ? `Only these gradients exist (use "gradient": "id"): ${gradientIds.join(', ')}.`
    : 'There are no gradients in this design — use a hex fill only.';
  const lines = [
    `You are a senior graphic designer rebuilding one section of "${title}".`,
    `This section is the page BACKGROUND — the flat base colour (or gradient) behind everything else. It has no text, no photos and no shapes of its own.`,
    'Return ONLY a JSON object, no other text, no markdown fences. Exact shape:',
    '{"fill": "#05132E"}',
    'Rules:',
    `- fill is the single hex colour of the background. If the background is a gradient, return {"gradient": "<id>"} instead. ${grads}`,
    '- Do NOT return shapes, texts or photos — the background is one flat fill only.',
  ];
  if (strict) {
    lines.push(
      'STRICT: Reply with ONLY the raw JSON object. No markdown fences, no code block, no explanation, no text before or after the JSON. Keep the JSON compact.',
    );
  }
  return lines.join('\n');
}

/**
 * True when a section is the page background: named like a background
 * AND covering (nearly) the whole canvas. Both conditions — a small
 * panel merely named "Background" is a normal section, and a
 * full-canvas section with a content name is not a background.
 */
export function isBackgroundSection(section, sourceWidth, sourceHeight) {
  if (!section || !section.bbox) return false;
  const name = String(section.id || section.name || '').toLowerCase();
  if (!name.includes('background')) return false;
  const b = section.bbox;
  const canvasArea = (sourceWidth || 0) * (sourceHeight || 0);
  if (!canvasArea) return false;
  const area = (b.w || 0) * (b.h || 0);
  if (area < 0.85 * canvasArea) return false;
  if ((b.x || 0) > 0.05 * sourceWidth || (b.y || 0) > 0.05 * sourceHeight) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Robust AI JSON parsing (fix round 2026-12-05 — live failures)
// ---------------------------------------------------------------------------

/**
 * All balanced {...} spans in `text`, in order. Brace counting is
 * string-aware (braces inside "..." do not count, backslash escapes
 * respected). A truncated object (braces never balance) yields no span
 * for that start position. Same scan as aiApi.js extractBalancedJsonObject,
 * but returning every span instead of only the first.
 */
function balancedObjectSpans(text) {
  const spans = [];
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf('{', i);
    if (start === -1) break;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let j = start;
    for (; j < text.length; j++) {
      const ch = text[j];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          spans.push(text.slice(start, j + 1));
          break;
        }
      }
    }
    i = j + 1;
  }
  return spans;
}

/**
 * Parse an AI JSON response robustly. The pre-fix parser (service
 * parseVisionJson at 75b00526) only stripped ``` fences and fell back to
 * the FIRST balanced object; the 2026-12-05 live check failed on it
 * twice ("Failed to parse the AI response as JSON." then, on the retry
 * button, "Design analysis failed: No usable sections in the analysis
 * result." — the second response parsed but had no usable sections).
 *
 * Candidates are tried in order, each at most once:
 *   1. the first fenced code block (```json ... ``` or ``` ... ```);
 *   2. the whole trimmed response;
 *   3. every balanced {...} span in the response, in order (so prose
 *      that itself contains braces, e.g. "{see note}", does not shadow
 *      the real JSON that follows it).
 * Each candidate is tried as-is, then once more with trailing commas
 * repaired (",}" -> "}", ",]" -> "]") — a common model slip.
 * Only a plain object is accepted (the contract is always an object).
 * Throws 'Provider returned an empty response.' for blank input and
 * 'Failed to parse the AI response as JSON.' when nothing parses —
 * the same messages the page already surfaces.
 */
export function parseAiJson(text) {
  const raw = String(text || '');
  if (!raw.trim()) throw new Error('Provider returned an empty response.');
  const candidates = [];
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fence) candidates.push(fence[1]);
  candidates.push(raw.trim());
  for (const span of balancedObjectSpans(raw)) candidates.push(span);
  const tried = new Set();
  for (const candidate of candidates) {
    const c = candidate.trim();
    if (!c || tried.has(c)) continue;
    tried.add(c);
    try {
      const parsed = JSON.parse(c);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      const repaired = c.replace(/,\s*([}\]])/g, '$1');
      if (repaired !== c) {
        try {
          const parsed = JSON.parse(repaired);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
        } catch {
          // fall through to the next candidate
        }
      }
    }
  }
  throw new Error('Failed to parse the AI response as JSON.');
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Coerce a model number: plain numbers pass through; numeric strings
 * ("120", "0.5") become numbers; anything else is NaN. Gemini
 * sometimes returns bbox/coordinate numbers as strings.
 */
function toFiniteNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

function validHex(color) {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color);
}

/**
 * Normalize one section bbox into source-pixel {x, y, w, h}.
 * Accepts the forms Gemini actually returns:
 *   - {x, y, w, h} with plain numbers (the contract);
 *   - the same with numeric strings ("120") — coerced;
 *   - normalized 0–1 coordinates (all four fields in [0, 1]) — scaled
 *     by the canvas size;
 *   - {x1, y1, x2, y2} (or string variants) — converted to x/y/w/h;
 *   - key aliases: width/height for w/h, left/top for x/y,
 *     right/bottom (or x_max/y_max) for x2/y2, x_min/y_min for x/y;
 *   - the array form [x, y, w, h].
 * Out-of-bounds boxes are CLAMPED to the canvas instead of dropped.
 * Returns { bbox, notes } (notes name what was normalized, for the
 * review warnings) or null when truly unrecoverable: no numeric info
 * at all, w/h <= 0 after coercion, or the box lies entirely outside
 * the canvas.
 */
export function normalizeSectionBbox(b, width, height) {
  // Array form: [x, y, w, h] (the common box-array convention).
  if (Array.isArray(b)) {
    if (b.length !== 4) return null;
    const viaObject = normalizeSectionBbox({ x: b[0], y: b[1], w: b[2], h: b[3] }, width, height);
    if (!viaObject) return null;
    viaObject.notes.unshift('bbox was an array [x, y, w, h] and was converted to an object');
    return viaObject;
  }
  if (!b || typeof b !== 'object') return null;
  // First non-null value wins, canonical keys first (offset-fix round
  // 2026-12-06: live check #4 dropped 7 sections as "invalid bbox" —
  // the validator only knew the contract keys, while Gemini also
  // returns width/height, left/top, right/bottom and arrays).
  const pick = (...keys) => {
    for (const k of keys) if (b[k] != null) return b[k];
    return undefined;
  };
  let x;
  let y;
  let w;
  let h;
  let form = 'pixels';
  let rawFields;
  let usedAlias = false;
  if (pick('x2', 'right', 'x_max', 'xmax') != null || pick('y2', 'bottom', 'y_max', 'ymax') != null) {
    // x1/y1/x2/y2 form (x1/y1 default to 0 / to x/y when absent).
    const x1raw = pick('x1', 'x', 'left', 'x_min', 'xmin');
    const y1raw = pick('y1', 'y', 'top', 'y_min', 'ymin');
    const x2raw = pick('x2', 'right', 'x_max', 'xmax');
    const y2raw = pick('y2', 'bottom', 'y_max', 'ymax');
    x = toFiniteNumber(x1raw != null ? x1raw : 0);
    y = toFiniteNumber(y1raw != null ? y1raw : 0);
    const x2 = toFiniteNumber(x2raw);
    const y2 = toFiniteNumber(y2raw);
    if (![x, y, x2, y2].every((v) => Number.isFinite(v))) return null;
    w = x2 - x;
    h = y2 - y;
    form = 'x1/y1/x2/y2';
    rawFields = [x1raw, y1raw, x2raw, y2raw];
    usedAlias = b.x1 == null || b.y1 == null || b.x2 == null || b.y2 == null;
  } else {
    const xraw = pick('x', 'left', 'x_min', 'xmin');
    const yraw = pick('y', 'top', 'y_min', 'ymin');
    const wraw = pick('w', 'width');
    const hraw = pick('h', 'height');
    x = toFiniteNumber(xraw);
    y = toFiniteNumber(yraw);
    w = toFiniteNumber(wraw);
    h = toFiniteNumber(hraw);
    if (![x, y, w, h].every((v) => Number.isFinite(v))) return null;
    rawFields = [xraw, yraw, wraw, hraw];
    usedAlias = b.x == null || b.y == null || b.w == null || b.h == null;
  }
  const notes = [];
  if (rawFields.some((v) => typeof v === 'string')) {
    notes.push('bbox numbers were strings and were coerced to numbers');
  }
  if (form === 'x1/y1/x2/y2') notes.push('bbox was in x1/y1/x2/y2 form and was converted to x/y/w/h');
  if (usedAlias) notes.push('bbox keys were aliases (width/height, left/top, right/bottom, x_min/…) and were converted to x/y/w/h');
  // Normalized 0–1 coordinates: coherent only when ALL four fields are
  // in [0, 1] AND at least one is strictly fractional (0 < v < 1). An
  // exact {0, 0, 1, 1} is ambiguous — normalized full-canvas or a 1px
  // box — and is read as pixels (and dropped, w/h < 4), matching the
  // pre-existing "1x1 section is invalid" pin. A mixed form (pixel
  // x/y with fractional w/h) is incoherent and drops below.
  const inUnit = (v) => v >= 0 && v <= 1;
  const hasFraction = [x, y, w, h].some((v) => v > 0 && v < 1);
  if (inUnit(x) && inUnit(y) && inUnit(w) && inUnit(h) && w > 0 && h > 0 && hasFraction) {
    x *= width;
    y *= height;
    w *= width;
    h *= height;
    notes.push('bbox was in normalized 0–1 coordinates and was scaled to source pixels');
  }
  if (w <= 0 || h <= 0) return null;
  // Clamp to the canvas instead of dropping.
  const cx = Math.max(0, Math.min(Math.round(x), width - 1));
  const cy = Math.max(0, Math.min(Math.round(y), height - 1));
  const cw = Math.min(Math.round(w), width - cx);
  const ch = Math.min(Math.round(h), height - cy);
  if (cx !== Math.round(x) || cy !== Math.round(y) || cw !== Math.round(w) || ch !== Math.round(h)) {
    notes.push('bbox was clamped to the canvas');
  }
  if (cw < 4 || ch < 4) return null;
  return { bbox: { x: cx, y: cy, w: cw, h: ch }, notes };
}

/**
 * Validate the analysis JSON. Source dims win: if the model reports a
 * width/height that disagrees with the source image, the source dims
 * are used and a warning is recorded.
 * Returns { layout, errors, warnings } — layout is null on hard errors.
 */
export function validateAnalysisLayout(obj, sourceWidth, sourceHeight) {
  const errors = [];
  const warnings = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { layout: null, errors: ['Analysis result is not a JSON object.'], warnings, totalSections: 0, droppedSections: 0 };
  }
  const width = isFiniteNumber(obj.width) && obj.width > 0 ? Math.round(obj.width) : sourceWidth;
  const height = isFiniteNumber(obj.height) && obj.height > 0 ? Math.round(obj.height) : sourceHeight;
  if (width !== sourceWidth || height !== sourceHeight) {
    warnings.push(`Canvas size ${width}x${height} replaced with the source image size ${sourceWidth}x${sourceHeight}.`);
  }
  const gradients = [];
  if (obj.gradients != null) {
    if (!Array.isArray(obj.gradients)) {
      errors.push('gradients must be an array.');
    } else {
      for (const g of obj.gradients) {
        if (!g || typeof g.id !== 'string' || !g.id) continue;
        const stops = Array.isArray(g.stops)
          ? g.stops.filter((s) => s && typeof s.offset === 'string' && validHex(s.color))
          : [];
        if (!stops.length) {
          warnings.push(`Gradient ${g.id} has no valid stops and was dropped.`);
          continue;
        }
        gradients.push({
          id: sanitizeId(g.id, 'grad'),
          type: g.type === 'radial' ? 'radial' : 'linear',
          x1: String(g.x1 || '0%'),
          y1: String(g.y1 || '0%'),
          x2: String(g.x2 || '100%'),
          y2: String(g.y2 || '0%'),
          cx: String(g.cx || '50%'),
          cy: String(g.cy || '50%'),
          r: String(g.r || '50%'),
          stops: stops.map((s) => ({ offset: s.offset, color: s.color.toUpperCase() })),
        });
      }
    }
  }
  if (!Array.isArray(obj.sections) || obj.sections.length === 0) {
    errors.push('No sections found in the analysis result.');
    return { layout: null, errors, warnings, totalSections: 0, droppedSections: 0 };
  }
  if (obj.sections.length > AI_MAX_SECTIONS) {
    warnings.push(`Analysis returned ${obj.sections.length} sections; only the first ${AI_MAX_SECTIONS} are rebuilt.`);
  }
  // How many sections were considered vs dropped (offset-fix round
  // 2026-12-06): the flow retries the analysis when it loses at
  // least half its sections, so the counts are part of the result.
  const totalSections = Math.min(obj.sections.length, AI_MAX_SECTIONS);
  const sections = [];
  const seenIds = new Set();
  for (const s of obj.sections.slice(0, AI_MAX_SECTIONS)) {
    if (!s) continue;
    if (!s.bbox) {
      warnings.push(`Section "${s.name || s.id || '?'}" has no bbox and was skipped.`);
      continue;
    }
    // Normalize instead of dropping (AI-quality round 2026-12-05): the
    // live run dropped two sections ("Strategic Highlights and Expected
    // Outcomes", "Project Metrics and Footer Info") with only an
    // 'invalid bbox' warning — the old check required all four fields
    // to be finite numbers, so string numbers, normalized 0–1 coords
    // and x1/y1/x2/y2 boxes were all silently dropped.
    const normalized = normalizeSectionBbox(s.bbox, sourceWidth, sourceHeight);
    if (!normalized) {
      warnings.push(`Section "${s.name || s.id || '?'}" has an invalid bbox and was skipped.`);
      continue;
    }
    for (const note of normalized.notes) {
      warnings.push(`Section "${s.name || s.id || '?'}": ${note}.`);
    }
    let id = sanitizeId(s.id || s.name, `Section_${sections.length + 1}`);
    if (seenIds.has(id)) id = `${id}_${sections.length + 1}`;
    seenIds.add(id);
    sections.push({
      id,
      name: String(s.name || id),
      bbox: normalized.bbox,
      shapes: [],
      texts: [],
      photos: [],
    });
  }
  if (!sections.length) {
    errors.push('No usable sections in the analysis result.');
    return { layout: null, errors, warnings, totalSections, droppedSections: totalSections };
  }
  return {
    layout: {
      title: String(obj.title || 'Magic Layer Pro Design'),
      width: sourceWidth,
      height: sourceHeight,
      gradients,
      sections,
    },
    errors,
    warnings,
    totalSections,
    droppedSections: totalSections - sections.length,
  };
}

/**
 * Validate one section JSON against the known gradient ids.
 * Returns { section, errors, warnings } — section is null on hard errors.
 * Unknown gradient references are replaced with a neutral fill + warning
 * (the model must never break the build with a bad url(#…) reference).
 */
export function validateSectionLayout(obj, gradientIds) {
  const errors = [];
  const warnings = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { section: null, errors: ['Section result is not a JSON object.'], warnings };
  }
  const knownGradients = new Set(gradientIds || []);
  const resolveFill = (fill, where) => {
    if (typeof fill !== 'string' || !fill) return null;
    const m = fill.match(/^url\(#([\w-]+)\)$/);
    if (m) {
      if (knownGradients.has(m[1])) return fill;
      warnings.push(`${where}: unknown gradient ${m[1]} replaced with a neutral fill.`);
      return '#CCCCCC';
    }
    if (validHex(fill)) return fill.toUpperCase();
    warnings.push(`${where}: invalid fill "${fill}" replaced with a neutral fill.`);
    return '#CCCCCC';
  };
  const shapes = [];
  if (Array.isArray(obj.shapes)) {
    for (const s of obj.shapes) {
      if (!s || typeof s.type !== 'string') continue;
      const shape = { type: s.type };
      const nums = ['x', 'y', 'w', 'h', 'rx', 'cx', 'cy', 'r', 'strokeWidth', 'opacity'];
      // Numeric strings coerced (same model quirk as analysis bboxes).
      for (const k of nums) {
        const v = toFiniteNumber(s[k]);
        if (Number.isFinite(v)) shape[k] = v;
      }
      if (typeof s.points === 'string') shape.points = s.points;
      if (typeof s.d === 'string') shape.d = s.d;
      shape.fill = resolveFill(s.fill, `shape ${s.type}`);
      if (s.stroke) shape.stroke = resolveFill(s.stroke, `shape ${s.type} stroke`);
      shapes.push(shape);
    }
  }
  const texts = [];
  if (Array.isArray(obj.texts)) {
    for (const t of obj.texts) {
      if (!t || typeof t.text !== 'string' || t.text.trim() === '') continue;
      // Layout round 2026-12-05: the model returns page-number artifacts
      // ('0003' bottom-right, live) and garbage strings (mixed junk
      // characters from a misread). They are dropped at intake, with a
      // warning, instead of being emitted as live text.
      if (isPageNumberArtifact(t.text) || isGarbageText(t.text)) {
        warnings.push(`Text "${String(t.text).slice(0, 40)}" looks like a page-number/garbage artifact and was dropped.`);
        continue;
      }
      const tx = toFiniteNumber(t.x);
      const ty = toFiniteNumber(t.y);
      const tsize = toFiniteNumber(t.size);
      if (![tx, ty, tsize].every(Number.isFinite)) {
        warnings.push(`Text "${String(t.text).slice(0, 30)}" is missing position/size and was skipped.`);
        continue;
      }
      let weight = TEXT_WEIGHTS.has(String(t.weight)) ? String(t.weight) : 'normal';
      if (weight === '700') weight = 'bold';
      if (weight === '400') weight = 'normal';
      const ls = toFiniteNumber(t.letterSpacing);
      texts.push({
        x: tx,
        y: ty,
        size: Math.max(6, Math.min(200, tsize)),
        weight,
        fill: validHex(t.fill) ? t.fill.toUpperCase() : '#111111',
        anchor: t.anchor === 'middle' || t.anchor === 'end' ? t.anchor : 'start',
        text: t.text,
        letterSpacing: Number.isFinite(ls) ? ls : null,
      });
    }
  }
  const photos = [];
  if (Array.isArray(obj.photos)) {
    for (const p of obj.photos) {
      if (!p) continue;
      const px = toFiniteNumber(p.x);
      const py = toFiniteNumber(p.y);
      const pw = toFiniteNumber(p.w);
      const ph = toFiniteNumber(p.h);
      if (![px, py, pw, ph].every(Number.isFinite) || pw < 4 || ph < 4) continue;
      photos.push({
        x: px,
        y: py,
        w: pw,
        h: ph,
        format: p.format === 'png' ? 'png' : 'jpeg',
      });
    }
  }
  return { section: { shapes, texts, photos }, errors, warnings };
}

/**
 * Validate a BACKGROUND section answer (reliability round 2026-12-06).
 * The answer is one fill only: {"fill": "#hex"} or {"gradient": "id"}.
 * Returns { section, errors } — section is null when the answer is
 * unusable. A valid section is a single full-bbox rect with the fill;
 * it has no texts and no photos by construction.
 */
export function validateBackgroundSection(obj, gradientIds, bbox) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { section: null, errors: ['Background result is not a JSON object.'] };
  }
  const knownGradients = new Set(gradientIds || []);
  let fill = null;
  if (typeof obj.gradient === 'string' && knownGradients.has(obj.gradient)) {
    fill = `url(#${obj.gradient})`;
  } else if (typeof obj.fill === 'string' && validHex(obj.fill)) {
    fill = obj.fill.toUpperCase();
  } else if (typeof obj.gradient === 'string') {
    errors.push(`Background gradient "${obj.gradient}" is unknown.`);
  } else {
    errors.push('Background result has no valid fill or gradient.');
  }
  if (!fill) return { section: null, errors };
  const b = bbox || { x: 0, y: 0, w: 0, h: 0 };
  return {
    section: {
      shapes: [{ type: 'rect', x: 0, y: 0, w: b.w, h: b.h, fill }],
      texts: [],
      photos: [],
    },
    errors,
  };
}

// ---------------------------------------------------------------------------
// Section-crop sizing + OCR cross-check (AI-quality round 2026-12-05)
// ---------------------------------------------------------------------------

/** Section crops are upscaled so small text stays legible to the model. */
export const SECTION_CROP_MIN_SHORT_SIDE = 512;
export const SECTION_CROP_MAX_LONG_SIDE = 4096;
export const SECTION_CROP_MAX_PIXELS = 4_000_000;

/**
 * Size for a section crop sent to the vision call. The live 2026-12-05
 * run sent the 82x1024 sidebar strip at native resolution, so its 7px
 * text was illegible and the model returned 5–6 char fragments
 * ('PROJE', 'OVERVI', 'Annual Expenc'). The crop is upscaled until its
 * short side is 512px, bounded by a 4096px long side and a 4 MP total;
 * crops already above the caps are downscaled to fit. A crop that needs
 * upscaling is never downscaled below its native size.
 * Returns { scale, width, height } (integers for width/height).
 */
export function sectionCropSize(w, h) {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  const minSide = Math.min(width, height);
  const maxSide = Math.max(width, height);
  const needsUpscale = minSide < SECTION_CROP_MIN_SHORT_SIDE;
  let scale = needsUpscale ? SECTION_CROP_MIN_SHORT_SIDE / minSide : 1;
  scale = Math.min(
    scale,
    SECTION_CROP_MAX_LONG_SIDE / maxSide,
    Math.sqrt(SECTION_CROP_MAX_PIXELS / (width * height)),
  );
  if (needsUpscale) scale = Math.max(scale, 1);
  return {
    scale,
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** AI texts smaller than this (source px) are cross-checked with OCR. */
export const OCR_CROSSCHECK_MAX_SIZE = 16;
/** OCR lines below this confidence are ignored. */
export const OCR_CROSSCHECK_MIN_CONFIDENCE = 50;

function normalizeOcrText(s) {
  return String(s || '').trim().replace(/\s+/g, ' ');
}

/** Strip trailing characters that are not letters/digits (model junk like '!' in 'USD 44!'). */
function stripTrailingJunk(s) {
  return String(s || '').replace(/[^A-Za-z0-9]+$/g, '');
}

/**
 * One OCR word, normalized for comparison: lowercase, leading/trailing
 * punctuation stripped ('conTExT' -> 'context', 'loT' -> 'lot').
 * A token that normalizes to nothing ('£—', '—', '...') is junk.
 */
function normalizeOcrWord(w) {
  return String(w || '')
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

/**
 * True when a single OCR word is plausible English/number text.
 * A repair continuation may only contain plausible words — this is what
 * stops a merged OCR line from corrupting a clean AI word (live
 * 2026-12-05: 'TECHNOLOGY' was "corrected" to 'TECHNOLOGY 2 W/ A
 * large-scale, integrated Al, loT and advanced 2 lg i mh den io) di
 * bsg' — the continuation has single digits ('2'), single letters
 * ('W', 'i') and punctuation tokens ('W/', 'io)'), none of which a
 * real continuation contains).
 * Plausible: >= 2 letters (optionally with ' or - inside), the words
 * 'a' / 'i', or a multi-digit number ('440', '30,000', '1.5').
 * NOT plausible: single digits ('2', '3'), single letters other than
 * a/i ('w', 'y'), tokens with digits mixed into letters, or tokens
 * that normalize to nothing.
 */
export function isPlausibleOcrWord(word) {
  const raw = String(word || '').trim();
  // Standalone separators are real tokens ('WORKFORCE & SKILLS',
  // 'Up to 150 Countries / 30,000 Cities').
  if (raw === '&' || raw === '/' || raw === '–' || raw === '—' || raw === '-') return true;
  const w = normalizeOcrWord(raw);
  if (!w) return false;
  if (w === 'a' || w === 'i') return true;
  if (/^[a-z][a-z'’&-]{1,}$/.test(w)) return true;
  // A number: 2-3 digits (with optional thousands separators and an
  // optional decimal, '150', '30,000', 'USD 1.055 Trillion') or a
  // decimal with one digit before the point ('1.055', '0.5'). A bare
  // single digit ('2') stays implausible — it is OCR junk, not a
  // figure (the TECHNOLOGY corruption's '2' tokens).
  if (/^(\d{2,3}(,\d{3})*(\.\d+)?|\d\.\d+)$/.test(w)) return true;
  return false;
}

/**
 * True when an OCR read may replace an AI text under the prefix gate.
 * The OCR text must start with the AI text at the WORD level (every AI
 * word matches the corresponding OCR word exactly, except the last AI
 * word, which may be a truncated prefix of its OCR word — 'PROJE' ->
 * 'PROJECT', '44' -> '440'), and every word AFTER the matched prefix
 * must be plausible (isPlausibleOcrWord). The OCR line must also not
 * be implausibly wide for the AI text (a merged line spanning the
 * sidebar and the summary is ~15x wider than the label it matched).
 * opts: { aiSize, ocrLineWidth } — when given, the width cap applies:
 * ocrLineWidth <= 4 * aiText.length * aiSize * 0.55. Also rejects when
 * the OCR text is more than 4x longer than the AI text.
 * The old check (string startsWith only) accepted any longer OCR read,
 * however much junk it appended — that is exactly how 'TECHNOLOGY'
 * became garbage.
 */
export function isPlausibleOcrRepair(aiText, ocrText, opts = {}) {
  const ai = normalizeOcrText(aiText);
  const ocr = normalizeOcrText(ocrText);
  if (!ai || !ocr || ocr.length <= ai.length) return false;
  if (ocr.length > 4 * ai.length) return false;
  const aiWords = ai.split(' ').filter(Boolean);
  const ocrWords = ocr.split(' ').filter(Boolean);
  if (ocrWords.length < aiWords.length) return false;
  for (let i = 0; i < aiWords.length; i++) {
    const aw = normalizeOcrWord(aiWords[i]);
    const ow = normalizeOcrWord(ocrWords[i]);
    if (!aw || !ow) return false;
    if (i < aiWords.length - 1) {
      if (ow !== aw) return false;
    } else if (!ow.startsWith(aw)) {
      return false;
    }
  }
  for (let i = aiWords.length; i < ocrWords.length; i++) {
    if (!isPlausibleOcrWord(ocrWords[i])) return false;
  }
  if (opts.aiSize != null && opts.ocrLineWidth != null) {
    const aiSize = toFiniteNumber(opts.aiSize);
    const lineWidth = toFiniteNumber(opts.ocrLineWidth);
    if (Number.isFinite(aiSize) && Number.isFinite(lineWidth) && aiSize > 0) {
      const expected = Math.max(1, ai.length) * aiSize * 0.55;
      if (lineWidth > 4 * expected) return false;
    }
  }
  return true;
}

/**
 * Repair truncated small AI texts using OCR lines.
 *
 * The model misreads small text in tight crops and returns fragments
 * ('PROJE' for 'PROJECT', 'USD 44!' for 'USD 440 Billion'). Tesseract
 * reads the same text from the full image. A replacement happens only
 * when ALL of these hold, so a wrong OCR read cannot corrupt a good
 * AI text:
 *   - the AI text is small (size < OCR_CROSSCHECK_MAX_SIZE);
 *   - an OCR line of sufficient confidence has a bbox whose
 *     tolerance-expanded box contains the AI text's anchor point
 *     (section-local coords converted with sectionBbox);
 *   - the OCR text is a plausible repair of the AI text
 *     (isPlausibleOcrRepair: word-level prefix + every appended word
 *     plausible + the OCR line not implausibly wide). The old
 *     string-prefix check alone let a merged OCR line append junk to
 *     a clean word ('TECHNOLOGY' -> garbage, live 2026-12-05).
 * Returns { texts, replaced: [{ index, from, to }] } — the input array
 * is not mutated.
 */
export function reconcileAiTextsWithOcr(aiTexts, ocrLines, sectionBbox, opts = {}) {
  const maxSize = opts.maxSize != null ? opts.maxSize : OCR_CROSSCHECK_MAX_SIZE;
  const minConfidence = opts.minConfidence != null ? opts.minConfidence : OCR_CROSSCHECK_MIN_CONFIDENCE;
  const tolerance = opts.tolerancePx != null ? opts.tolerancePx : 12;
  const lines = Array.isArray(ocrLines) ? ocrLines : [];
  const baseX = sectionBbox && Number.isFinite(toFiniteNumber(sectionBbox.x)) ? toFiniteNumber(sectionBbox.x) : 0;
  const baseY = sectionBbox && Number.isFinite(toFiniteNumber(sectionBbox.y)) ? toFiniteNumber(sectionBbox.y) : 0;
  const texts = (aiTexts || []).map((t) => ({ ...t }));
  const replaced = [];
  texts.forEach((t, index) => {
    if (!t || typeof t.text !== 'string') return;
    const size = toFiniteNumber(t.size);
    if (!Number.isFinite(size) || size >= maxSize) return;
    const stripped = stripTrailingJunk(normalizeOcrText(t.text));
    if (stripped.length < 2) return;
    const tx = toFiniteNumber(t.x);
    const ty = toFiniteNumber(t.y);
    const gx = baseX + (Number.isFinite(tx) ? tx : 0);
    const gy = baseY + (Number.isFinite(ty) ? ty : 0);
    let best = null;
    for (const line of lines) {
      if (!line || typeof line.text !== 'string') continue;
      if (Number(line.confidence) < minConfidence) continue;
      const b = line.bbox || {};
      const x0 = toFiniteNumber(b.x0);
      const y0 = toFiniteNumber(b.y0);
      const x1 = toFiniteNumber(b.x1);
      const y1 = toFiniteNumber(b.y1);
      if (![x0, y0, x1, y1].every(Number.isFinite)) continue;
      if (gx < x0 - tolerance || gx > x1 + tolerance) continue;
      if (gy < y0 - tolerance || gy > y1 + tolerance) continue;
      const ocrText = normalizeOcrText(line.text);
      if (ocrText.length <= stripped.length) continue;
      // Word-level plausibility gate (layout round 2026-12-05): the old
      // string-prefix check accepted any longer OCR read, so a merged
      // OCR line could append junk to a clean word ('TECHNOLOGY' ->
      // 'TECHNOLOGY 2 W/ A large-scale, ... di bsg').
      if (!isPlausibleOcrRepair(stripped, ocrText, { aiSize: size, ocrLineWidth: x1 - x0 })) continue;
      if (
        !best ||
        Number(line.confidence) > Number(best.line.confidence) ||
        (Number(line.confidence) === Number(best.line.confidence) && ocrText.length > best.ocrText.length)
      ) {
        best = { line, ocrText };
      }
    }
    if (best) {
      replaced.push({ index, from: t.text, to: best.ocrText });
      texts[index] = { ...t, text: best.ocrText };
    }
  });
  return { texts, replaced };
}

/** True when the layout has any text small enough to OCR cross-check. */
export function layoutNeedsOcrCheck(layout, maxSize = OCR_CROSSCHECK_MAX_SIZE) {
  return (layout.sections || []).some((s) =>
    (s.texts || []).some((t) => Number.isFinite(toFiniteNumber(t.size)) && toFiniteNumber(t.size) < maxSize),
  );
}

/**
 * Apply the OCR cross-check to every section of a layout.
 * Returns { layout, warnings, replacedCount } — the input layout is not
 * mutated (deep copy, like applyTextCorrections).
 */
export function applyOcrReconciliation(layout, ocrLines, opts = {}) {
  const next = JSON.parse(JSON.stringify(layout));
  const warnings = [];
  let replacedCount = 0;
  for (const section of next.sections || []) {
    const { texts, replaced } = reconcileAiTextsWithOcr(section.texts || [], ocrLines, section.bbox, opts);
    if (!replaced.length) continue;
    section.texts = texts;
    replacedCount += replaced.length;
    for (const r of replaced) {
      warnings.push(`Section "${section.name}": text "${r.from}" corrected to "${r.to}" from OCR.`);
    }
  }
  return { layout: next, warnings, replacedCount };
}

// ---------------------------------------------------------------------------
// Layout repair (layout round 2026-12-05)
// ---------------------------------------------------------------------------
//
// The 2026-12-05 live runs proved the AI layout is wrong in ways no
// prompt tweak fixes on its own:
//   - the section-crop upscale: the model sees an enlarged crop but is
//     told the stated size, so it reports coordinates in the enlarged
//     pixels (summary lines at 1.71x the true position; Highlights
//     bullets 175px below their panel; 32/88 texts past the 1024px
//     canvas edge). The emitter applied them verbatim — no scale
//     division, no validation.
//   - background photos contain baked-in raster text (full-canvas photo
//     in run #1, sidebar strip + footer banners in run #2), so every
//     live text doubles with its own raster copy (98 text-image
//     overlaps in run #1).
//   - the OCR cross-check repaired CONTENT only, and its prefix gate
//     corrupted a clean word ('TECHNOLOGY' -> garbage, live).
// The repair below runs on the finished layout (after the flow, before
// assembly): rescale section coords back to the stated size when the
// crop scale clearly explains the overflow, snap texts to OCR word
// boxes (positional ground truth), reconcile content with the hardened
// gate, drop text-bearing photos, drop garbage/page-number texts, and
// resolve any remaining overlaps. Every step is pure and tested; the
// live check after push is still the proof.

/**
 * Approximate rendered box of a text, in the section's local coords.
 * x/y is the SVG anchor point (y = baseline). Calibrated against
 * real getBBox measurements (headless Chrome, 2026-12-05): a glyph box
 * is top = baseline - 0.91*size, height = 1.13*size; width is
 * ~0.50em/char normal, ~0.56em bold (digits are wider, lowercase
 * narrower — 0.50 is the middle). The returned box carries `size` so
 * the overlap rule can tell tight leading from a real collision.
 */
export function estimateTextBox(t) {
  const size = toFiniteNumber(t && t.size) || 12;
  const text = String((t && t.text) || '');
  const bold = (t && (t.weight === 'bold' || t.weight === '900')) || false;
  const w = Math.max(1, text.length * size * (bold ? 0.56 : 0.5));
  const h = size * 1.13;
  const x = toFiniteNumber(t && t.x) || 0;
  const y = toFiniteNumber(t && t.y) || 0;
  let left = x;
  if (t && t.anchor === 'middle') left = x - w / 2;
  else if (t && t.anchor === 'end') left = x - w;
  return { x: left, y: y - size * 0.91, w, h, size };
}

/**
 * Text-box overlap, calibrated against the gold-standard reference
 * (ollete_executive_overview_editable.svg): the reference's 15 naive
 * bbox overlaps are all <= 5px edge touches or one box containing
 * >= 90% of the other, so only a real overlap counts — intersection
 * width >= 8 AND height >= 8 AND neither box contains >= 90% of the
 * other. Tight leading is NOT a collision: the original design stacks
 * 22px lines 17px apart, so their glyph boxes overlap by ~8px in the
 * leading zone — an overlap only counts when its height is >= 60%
 * of the smaller font size (a descender brushing the next line's
 * ascenders is the original's leading, not a layout defect).
 */
export function textBoxesOverlap(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w < 8 || h < 8) return { overlap: false, area: 0, w, h };
  // Leading: the original stacks 22px lines 17px apart (overlap
  // ~8px in the glyph boxes) and the OCR snap places them 13px apart
  // (overlap ~12px) — both are the design's own tight leading, not a
  // collision. An overlap only counts when its height is >= 60% of
  // the smaller font size (a true same-line collision, baselines
  // <= ~11px apart at fs 22, overlaps by >= 14px).
  const minSize = Math.min(a.size || a.h / 1.13 || 12, b.size || b.h / 1.13 || 12);
  if (h < 0.6 * minSize) return { overlap: false, area: 0, w, h };
  const area = w * h;
  const aContains = area >= 0.9 * a.w * a.h;
  const bContains = area >= 0.9 * b.w * b.h;
  // Same line: when the baselines are within half the smaller font
  // size, the two texts render on one visual line — a small card
  // label whose box falls inside a long bullet's box is a real
  // collision, not a nested element, so the containment clause does
  // not excuse it. (The box top is baseline - 0.91*size.)
  const aBase = a.y + 0.91 * (a.size || a.h / 1.13 || 12);
  const bBase = b.y + 0.91 * (b.size || b.h / 1.13 || 12);
  const sameLine = Math.abs(aBase - bBase) < 0.5 * minSize;
  return { overlap: (!aContains && !bContains) || sameLine, area, w, h };
}

/** Page-number artifact: a leading-zero number ('0003', '0002'). No real stat is written with leading zeros. */
export function isPageNumberArtifact(text) {
  return /^0\d{2,3}$/.test(String(text || '').trim());
}

/**
 * True when a text looks like OCR/model garbage rather than copy.
 * Catches the live cases: 'Manufacturing the Future. £— ra a 3 y
 * Rot.’ FOR A SMARTER' (currency/symbol soup) and the TECHNOLOGY
 * corruption (bare single digits + single letters). A text is garbage
 * when it contains a symbol that never appears in this design's copy
 * (£ € ¥ § ¶ •), or >= 2 bare single-digit tokens, or (for texts of
 * >= 3 words) more than 20% of its tokens are implausible words.
 * Short legit labels ('AI, IoT & Technology', 'Up to 150 Countries /
 * 30,000 Cities', 'USD 1.055 Trillion') all pass: '&', '/', '–', '—'
 * and multi-digit numbers are plausible tokens.
 */
export function isGarbageText(text) {
  const raw = String(text || '');
  if (/[£€¥§¶•]/.test(raw)) return true;
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return false;
  let bad = 0;
  let singleDigits = 0;
  for (const tok of tokens) {
    if (!isPlausibleOcrWord(tok)) bad++;
    if (/^\d$/.test(tok)) singleDigits++;
  }
  if (singleDigits >= 2) return true;
  if (tokens.length < 3) return false;
  return bad / tokens.length > 0.2;
}

/**
 * Snap AI texts to OCR word boxes (positional ground truth).
 *
 * The model reports section-local positions that are systematically
 * wrong (crop-space y, per-text noise); Tesseract reads the same words
 * from the source image at their true positions (live probe: 502
 * words, 243 with conf >= 50 — sidebar labels, bullets, summary lines
 * and the '150'/'30,000' figures all found). For each AI text, find
 * the OCR word sequence that matches its words (in order, on one line,
 * first word exact, >= 70% of words matched) and, among the matches,
 * take the one NEAREST the AI text's global position (so duplicates
 * like 'Executive Overview' x3 pair with the right instance). The text
 * keeps its size and anchor; its x/y move to the OCR box (x0 for
 * start, centre for middle, x1 for end; y = the MEDIAN y1 of the
 * matched words, the baseline approximation — one outlier box, the
 * summary's 'A' read 5px too tall, otherwise drags its line down
 * onto the next), clamped inside the canvas. Texts with no confident
 * OCR match (stylised logo text the OCR cannot read, e.g. 'OLLETE')
 * stay exactly where the model put them — the snap is fail-soft.
 * The word matcher skips AI words the OCR misread ('Al' for 'AI',
 * 'loT' for 'IoT') instead of stalling on them — the old
 * single-pointer scan rejected the summary's first line outright.
 *
 * Narrow sections (bbox width < 150px — the 96px sidebar strip) lay
 * their texts out as centred label stacks, one word per line. There
 * the model's x is right and the OCR x is frame noise (strip word
 * boxes run 30px past the section edge), so middle-anchored texts
 * keep their AI x; and a label's words move by ONE shared dy (the
 * median dy of the label's snapped members), so a label can never
 * invert ('PARTNERSHIPS' snapping above 'PPP &') or collapse when
 * only some of its words have an OCR match.
 *
 * ocrWords: [{ text, confidence, bbox: { x0, y0, x1, y1 } }] in GLOBAL
 * (source) coordinates, as ocrFullImageWords returns.
 * Three guards stop the snap from grabbing a different occurrence of
 * the same words (live 2026-12-05: the stat '50 Million' snapped to
 * the summary's '50 million', both 'Target' labels snapped to one
 * OCR 'Target', both sidebar 'OVERVIEW' lines snapped to the one OCR
 * 'OVERVIEW'):
 *   - section bound: the candidate's centre must lie inside this
 *     section's bbox (a text's true position is in its own band);
 *   - distance cap: <= 400px for 1–2 word texts, <= 700px for >= 3
 *     words (a match absurdly far away is a different occurrence);
 *     a COMPLETE multi-word match (every AI word found) gets a wider
 *     cap (500/800px) — the live '30,000 Cities' is exact at 401px —
 *     but a single word never gets the wide cap (the card's
 *     'Creation' grabbed the bullet's 'creation.' 494px away);
 *   - same-target guard: when two AI texts claim the same OCR words,
 *     only the nearest keeps the match.
 * Returns { texts, snapped: [{ index, from, to, dx, dy }], numberFixes:
 * [{ index, from, to }] } — the input array is not mutated. A number
 * fix is the numeric cross-check: an AI text that is only a number
 * ('59') is replaced by a confident (>= 85) OCR number of >= 2 digits
 * ('150') that overlaps the AI text's box — a misread at the same
 * place, not a number from elsewhere (the live '59'/'15,000'
 * hallucinations sit in the wrong cards with no OCR number under
 * them, so they are NOT fixed here and stay a documented
 * model-accuracy limit; page-number artifacts are never "corrected").
 */
export function snapAiTextsToOcr(aiTexts, ocrWords, sectionBbox, opts = {}) {
  const minConfidence = opts.minConfidence != null ? opts.minConfidence : OCR_CROSSCHECK_MIN_CONFIDENCE;
  const canvasWidth = opts.canvasWidth || 1536;
  const canvasHeight = opts.canvasHeight || 1024;
  const baseX = sectionBbox && Number.isFinite(toFiniteNumber(sectionBbox.x)) ? toFiniteNumber(sectionBbox.x) : 0;
  const baseY = sectionBbox && Number.isFinite(toFiniteNumber(sectionBbox.y)) ? toFiniteNumber(sectionBbox.y) : 0;
  const words = (Array.isArray(ocrWords) ? ocrWords : []).filter(
    (w) => w && typeof w.text === 'string' && w.text.trim() !== '' && Number(w.confidence) >= minConfidence && w.bbox,
  );
  const texts = (aiTexts || []).map((t) => ({ ...t }));
  const snapped = [];
  const numberFixes = [];
  const pending = [];
  // Narrow sections (the 96px sidebar strip) lay their texts out as
  // centred label stacks — one word per line, x = the strip centre.
  // The model's x there is right; the OCR x is frame noise (the
  // strip's word boxes run 30px past the section edge), and the
  // model's y drifts downward while only some words have an OCR
  // match — snapping words one by one inverts label pairs ('PPP &'
  // stays while 'PARTNERSHIPS' snaps 32px up, above it). So in a
  // narrow section, middle-anchored texts keep their AI x, and the
  // whole label moves by one shared dy (see the group step below).
  const narrowW = toFiniteNumber(sectionBbox && sectionBbox.w);
  const narrow = Number.isFinite(narrowW) && narrowW < 150;
  const wordOf = (w) => normalizeOcrWord(w.text);
  texts.forEach((t, index) => {
    if (!t || typeof t.text !== 'string' || !t.text.trim()) return;
    const aiWords = normalizeOcrText(t.text)
      .split(' ')
      .filter(Boolean)
      .map(normalizeOcrWord)
      .filter(Boolean);
    if (!aiWords.length) return;
    const gx = baseX + (toFiniteNumber(t.x) || 0);
    const gy = baseY + (toFiniteNumber(t.y) || 0);
    let best = null;
    for (let i = 0; i < words.length; i++) {
      if (wordOf(words[i]) !== aiWords[0]) continue;
      const first = words[i].bbox;
      const fcy = (toFiniteNumber(first.y0) + toFiniteNumber(first.y1)) / 2;
      const fh = Math.max(1, toFiniteNumber(first.y1) - toFiniteNumber(first.y0));
      // Words on the same line, sorted by x, starting at this word.
      const line = words
        .filter((w) => {
          const b = w.bbox;
          const cy = (toFiniteNumber(b.y0) + toFiniteNumber(b.y1)) / 2;
          return Math.abs(cy - fcy) <= fh / 2 + 4 && toFiniteNumber(b.x0) >= toFiniteNumber(first.x0) - 1;
        })
        .sort((a, b) => toFiniteNumber(a.bbox.x0) - toFiniteNumber(b.bbox.x0));
      // Match the AI words as a subsequence of the line words: an AI
      // word the OCR misread ('Al' for 'AI', 'loT' for 'IoT') is
      // skipped, not a blocker for the words after it — the old
      // single-pointer scan stalled on the first misread and rejected
      // the whole line (live 2026-12-05: the summary's first line
      // never snapped and stayed stranded at the page bottom).
      let matched = [];
      let pos = 0;
      for (const aw of aiWords) {
        let found = -1;
        for (let k = pos; k < line.length; k++) {
          if (wordOf(line[k]) === aw) {
            found = k;
            break;
          }
        }
        if (found >= 0) {
          matched.push(line[found]);
          pos = found + 1;
        }
      }
      if (matched.length < Math.ceil(aiWords.length * 0.7)) continue;
      // Partial match: only accept when the first AND last AI words
      // matched (a match that starts or ends mid-phrase is a
      // different occurrence).
      if (matched.length < aiWords.length) {
        if (wordOf(matched[0]) !== aiWords[0] || wordOf(matched[matched.length - 1]) !== aiWords[aiWords.length - 1]) continue;
      }
      const x0 = Math.min(...matched.map((w) => toFiniteNumber(w.bbox.x0)));
      const x1 = Math.max(...matched.map((w) => toFiniteNumber(w.bbox.x1)));
      // Baseline = the MEDIAN y1 of the matched words, not the max:
      // one outlier box (Tesseract read the summary's 'A' with a
      // 26px-tall box, 5px below its line-mates) otherwise drags the
      // whole line down and squeezes the next line to 13px leading.
      const y1s = matched.map((w) => toFiniteNumber(w.bbox.y1)).sort((a, b) => a - b);
      const y1 = y1s[Math.floor(y1s.length / 2)];
      const cx = (x0 + x1) / 2;
      const cy = (toFiniteNumber(matched[0].bbox.y0) + y1) / 2;
      const dist = Math.hypot(cx - gx, cy - gy);
      // Section bound: a text's true position is in its own section's
      // band — a match in another section is a different occurrence
      // of the same words (the summary's '50 million' is not the stat
      // card's '50 Million'; the summary's 'manufacturing' is not the
      // key-figure label). The candidate's centre must lie inside
      // this section's bbox.
      const bbW = toFiniteNumber(sectionBbox && sectionBbox.w) || 0;
      const bbH = toFiniteNumber(sectionBbox && sectionBbox.h) || 0;
      if (bbW > 0 && bbH > 0 && (cx < baseX || cx > baseX + bbW || cy < baseY || cy > baseY + bbH)) continue;
      // Distance cap (safety net): a match absurdly far from the AI
      // position is a different occurrence, not a correction. The cap
      // depends on match quality: a COMPLETE multi-word match (every
      // AI word found, in order) is a strong signal and gets a wider
      // cap — the live '30,000 Cities' is an exact 2-word match 401px
      // from the model's (wrong-column) position, and the 400px cap
      // rejected it by a single pixel. A single word is weak evidence
      // no matter what ("complete" is meaningless for one word): the
      // stat card's 'Creation' grabbed the bullet's 'creation.' 494px
      // away, so 1-word matches keep the tight 400px cap. A partial
      // match keeps the tight cap too.
      const complete = matched.length === aiWords.length;
      const maxDist = aiWords.length >= 3 ? (complete ? 800 : 700) : aiWords.length === 2 ? (complete ? 500 : 400) : 400;
      if (dist > maxDist) continue;
      const key = matched
        .map((w) => words.indexOf(w))
        .sort((a, b) => a - b)
        .join(',');
      const score = matched.length * 1000 - dist;
      if (!best || score > best.score) best = { score, dist, key, x0, x1, y1, matched: matched.length };
    }
    if (best) {
      const newGx = t.anchor === 'middle' ? (best.x0 + best.x1) / 2 : t.anchor === 'end' ? best.x1 : best.x0;
      const newGy = best.y1;
      // Clamp the estimated box inside the canvas (the section bbox is
      // advisory — the true layout spans sections — so the canvas is
      // the bound, not the section).
      const est = estimateTextBox({ ...t, x: newGx - baseX, y: newGy - baseY });
      let cx = newGx;
      let cy = newGy;
      if (est.x < 0) cx -= est.x;
      if (est.x + est.w > canvasWidth) cx -= est.x + est.w - canvasWidth;
      if (est.y < 0) cy -= est.y;
      if (est.y + est.h > canvasHeight) cy -= est.y + est.h - canvasHeight;
      const nx = narrow && t.anchor === 'middle'
        ? toFiniteNumber(t.x) || 0
        : Math.round((cx - baseX) * 10) / 10;
      const ny = Math.round((cy - baseY) * 10) / 10;
      if (Math.abs(nx - (toFiniteNumber(t.x) || 0)) >= 2 || Math.abs(ny - (toFiniteNumber(t.y) || 0)) >= 2) {
        pending.push({ index, dist: best.dist, key: best.key, nx, ny, from: { x: t.x, y: t.y, text: t.text } });
      }
      return;
    }
    // Numeric cross-check: a numbers-only AI text with no word match.
    const numeric = String(t.text).trim();
    if (!/^[\d][\d,.$%]*$/.test(numeric)) return;
    // Page-number artifacts ('0003') are dropped later, never
    // "corrected" (live: '0003' became a stray '0').
    if (isPageNumberArtifact(numeric)) return;
    const box = estimateTextBox(t);
    const gbox = { x: box.x + baseX, y: box.y + baseY, w: box.w, h: box.h };
    for (const w of words) {
      if (Number(w.confidence) < 85) continue;
      const num = normalizeOcrText(w.text);
      // A lone OCR '0' (or any single digit) never "corrects" a figure.
      if (!/^\d{2,3}(,\d{3})*(\.\d+)?$/.test(num) || num === numeric.replace(/[$%]/g, '')) continue;
      const b = w.bbox;
      // The OCR number must sit at (or within 20px of) the AI number's box.
      const bcx = (toFiniteNumber(b.x0) + toFiniteNumber(b.x1)) / 2;
      const bcy = (toFiniteNumber(b.y0) + toFiniteNumber(b.y1)) / 2;
      if (bcx < gbox.x - 20 || bcx > gbox.x + gbox.w + 20) continue;
      if (bcy < gbox.y - 20 || bcy > gbox.y + gbox.h + 20) continue;
      const nx = Math.round((toFiniteNumber(b.x0) - baseX) * 10) / 10;
      const ny = Math.round((toFiniteNumber(b.y1) - baseY) * 10) / 10;
      numberFixes.push({ index, from: t.text, to: num });
      texts[index] = { ...t, text: num, x: nx, y: ny };
      break;
    }
  });
  // Same-target guard: when two AI texts claim the same OCR words
  // (both 'OVERVIEW' lines snapping to the one OCR 'OVERVIEW' the
  // probe found), only the NEAREST keeps the match — the other stays
  // where the model put it instead of piling onto the same spot.
  const byKey = new Map();
  for (const p of pending) {
    const prev = byKey.get(p.key);
    if (!prev || p.dist < prev.dist) byKey.set(p.key, p);
  }
  for (const p of byKey.values()) {
    snapped.push({
      index: p.index,
      from: p.from,
      to: { x: p.nx, y: p.ny, text: p.from.text },
      dx: p.nx - (toFiniteNumber(p.from.x) || 0),
      dy: p.ny - (toFiniteNumber(p.from.y) || 0),
    });
    texts[p.index] = { ...texts[p.index], x: p.nx, y: p.ny };
  }
  // Narrow-section label groups: texts that form one label (consecutive
  // in ORIGINAL y, gap <= 30px, same size and anchor) move by ONE
  // shared dy — the median dy of the group's snapped members. A member
  // with no OCR match rides along on its label-mate's dy, so a label
  // can never invert ('PARTNERSHIPS' snapping above 'PPP &') or
  // collapse to a 3px gap ('STRATEGIC' +10 while 'CONTEXT' +2).
  // Grouping uses the original y (the model's label stacking), not
  // the snapped y — the snap is what scrambles the order.
  if (narrow) {
    const order = texts
      .map((t, i) => ({ i, y: toFiniteNumber((aiTexts[i] && aiTexts[i].y) || 0), size: toFiniteNumber(t.size) || 0, anchor: t.anchor || 'start' }))
      .sort((a, b) => a.y - b.y);
    const groups = [];
    for (const o of order) {
      const g = groups[groups.length - 1];
      if (g && o.y - g.lastY <= 30 && o.size === g.size && o.anchor === g.anchor) {
        g.members.push(o.i);
        g.lastY = o.y;
      } else {
        groups.push({ members: [o.i], lastY: o.y, size: o.size, anchor: o.anchor });
      }
    }
    const snapByIndex = new Map(snapped.map((s) => [s.index, s]));
    for (const g of groups) {
      const dys = g.members
        .map((i) => snapByIndex.get(i))
        .filter(Boolean)
        .map((s) => s.dy)
        .sort((a, b) => a - b);
      if (!dys.length) continue;
      const medianDy = dys[Math.floor(dys.length / 2)];
      for (const i of g.members) {
        const origY = toFiniteNumber((aiTexts[i] && aiTexts[i].y) || 0);
        const targetY = Math.round((origY + medianDy) * 10) / 10;
        const rec = snapByIndex.get(i);
        if (rec) {
          if (Math.abs(targetY - (toFiniteNumber(texts[i].y) || 0)) >= 0.5) {
            rec.to = { x: rec.to.x, y: targetY, text: rec.from.text };
            rec.dy = medianDy;
            texts[i] = { ...texts[i], y: targetY };
          }
        } else if (Math.abs(targetY - origY) >= 2) {
          snapped.push({
            index: i,
            from: { x: texts[i].x, y: origY, text: texts[i].text },
            to: { x: texts[i].x, y: targetY, text: texts[i].text },
            dx: 0,
            dy: medianDy,
          });
          texts[i] = { ...texts[i], y: targetY };
        }
      }
    }
  }
  return { texts, snapped, numberFixes };
}

/**
 * Rescale a section's TEXT y-coords from crop pixels back to the stated
 * section size. The section prompt tells the model the stated size, but
 * the crop it sees is upscaled (sectionCropSize), and the live runs
 * show the model reporting y in the enlarged pixels. Font sizes and
 * shapes are NOT rescaled: the panels render at the right place in
 * stated space (only the texts are displaced), and the x error is
 * model noise, not a scale error (the OCR snap corrects x per text).
 * Fires only when the bulk of the section's texts sit outside the
 * bbox AND dividing their y by the crop scale brings the bulk inside
 * — a correctly-placed section never triggers, so a model that does
 * obey the prompt is left alone. Mutates the section's texts in place;
 * returns { rescaled, reason }.
 */
export function maybeRescaleSectionCoords(section, sectionBbox, cropScale) {
  const scale = toFiniteNumber(cropScale);
  if (!section || !Number.isFinite(scale) || scale <= 1.01) return { rescaled: false, reason: 'no upscale' };
  const h = sectionBbox && Number.isFinite(toFiniteNumber(sectionBbox.h)) ? toFiniteNumber(sectionBbox.h) : 0;
  if (h <= 0) return { rescaled: false, reason: 'no bbox' };
  const texts = section.texts || [];
  if (!texts.length) return { rescaled: false, reason: 'no texts' };
  const need = Math.ceil(texts.length * 0.6);
  const outside = texts.filter((t) => {
    const y = toFiniteNumber(t.y);
    const size = toFiniteNumber(t.size);
    return Number.isFinite(y) && Number.isFinite(size) && y + size > h;
  }).length;
  if (outside < need) return { rescaled: false, reason: 'bulk inside bbox' };
  const insideAfter = texts.filter((t) => {
    const y = toFiniteNumber(t.y);
    const size = toFiniteNumber(t.size);
    return Number.isFinite(y) && Number.isFinite(size) && y / scale + size <= h * 1.05;
  }).length;
  if (insideAfter < need) return { rescaled: false, reason: 'rescale does not fit bulk' };
  for (const t of texts) {
    const y = toFiniteNumber(t.y);
    if (Number.isFinite(y)) t.y = Math.round((y / scale) * 10) / 10;
  }
  return { rescaled: true, reason: `text y divided by crop scale ${scale.toFixed(2)}` };
}

/**
 * Detect every layout defect in a finished layout, in GLOBAL coords.
 * Returns { outsideCanvas, outsideSection, overlaps, photoTextOverlaps,
 * duplicates, garbage, total, needsRepair }. outsideCanvas counts texts
 * extending past a canvas edge by > 4px; outsideSection counts texts
 * whose centre lies outside their section bbox (informational — the
 * true layout spans sections, so it does not trigger a repair on its
 * own); overlaps are text-text pairs under the reference-calibrated
 * rule; photoTextOverlaps are TEXT-BEARING, UNCLEANED photos
 * intersecting any text box (a cleaned photo with live text on it is
 * fine — text over photos is normal; the defect was the RASTER text
 * doubling, which inpainting removes); duplicates are identical
 * texts whose boxes overlap >= 90% of the smaller; garbage are
 * page-number / garbage texts. needsRepair is true when the OCR-free
 * repairs (photo resolve, garbage-drop, overlap resolve) or the OCR
 * snap have something to fix.
 */
export function detectLayoutDefects(layout) {
  const defects = {
    outsideCanvas: [],
    outsideSection: [],
    overlaps: [],
    photoTextOverlaps: [],
    duplicates: [],
    garbage: [],
    total: 0,
    needsRepair: false,
  };
  const W = layout.width || 1536;
  const H = layout.height || 1024;
  const all = [];
  for (const section of layout.sections || []) {
    const bx = toFiniteNumber(section.bbox && section.bbox.x) || 0;
    const by = toFiniteNumber(section.bbox && section.bbox.y) || 0;
    const bw = toFiniteNumber(section.bbox && section.bbox.w) || 0;
    const bh = toFiniteNumber(section.bbox && section.bbox.h) || 0;
    (section.texts || []).forEach((t, index) => {
      const b = estimateTextBox(t);
      const g = { x: b.x + bx, y: b.y + by, w: b.w, h: b.h };
      const entry = { sectionId: section.id, sectionName: section.name, index, text: t.text, box: g };
      all.push(entry);
      if (g.x < -4 || g.y < -4 || g.x + g.w > W + 4 || g.y + g.h > H + 4) {
        defects.outsideCanvas.push(entry);
      }
      const cx = g.x + g.w / 2;
      const cy = g.y + g.h / 2;
      if (bw > 0 && bh > 0 && (cx < bx - 4 || cy < by - 4 || cx > bx + bw + 4 || cy > by + bh + 4)) {
        defects.outsideSection.push(entry);
      }
      if (isPageNumberArtifact(t.text) || isGarbageText(t.text)) defects.garbage.push(entry);
    });
    (section.photos || []).forEach((p, photoIndex) => {
      // Only a text-bearing, uncleaned photo counts: the defect is
      // the RASTER text doubling under a live text, and a cleaned
      // photo has no raster text left. A photo that was never marked
      // text-bearing is not a doubling source either.
      if (!p.textBearing || p.cleaned) return;
      const pr = { x: bx + (toFiniteNumber(p.x) || 0), y: by + (toFiniteNumber(p.y) || 0), w: toFiniteNumber(p.w) || 0, h: toFiniteNumber(p.h) || 0 };
      for (const e of all) {
        const w = Math.min(pr.x + pr.w, e.box.x + e.box.w) - Math.max(pr.x, e.box.x);
        const h = Math.min(pr.y + pr.h, e.box.y + e.box.h) - Math.max(pr.y, e.box.y);
        if (w >= 8 && h >= 8) {
          defects.photoTextOverlaps.push({ sectionId: section.id, sectionName: section.name, photoIndex, text: e.text });
          break;
        }
      }
    });
  }
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      const ov = textBoxesOverlap(a.box, b.box);
      if (!ov.overlap) continue;
      defects.overlaps.push({ a: a.text, b: b.text, area: Math.round(ov.area), aSection: a.sectionId, bSection: b.sectionId });
      const normA = normalizeOcrText(a.text).toLowerCase();
      const normB = normalizeOcrText(b.text).toLowerCase();
      if (normA && normA === normB) {
        const smaller = Math.min(a.box.w * a.box.h, b.box.w * b.box.h);
        if (ov.area >= 0.9 * smaller) defects.duplicates.push({ text: a.text, aSection: a.sectionId, bSection: b.sectionId });
      }
    }
  }
  defects.total =
    defects.outsideCanvas.length +
    defects.outsideSection.length +
    defects.overlaps.length +
    defects.photoTextOverlaps.length +
    defects.duplicates.length +
    defects.garbage.length;
  defects.needsRepair =
    defects.outsideCanvas.length > 0 ||
    defects.overlaps.length > 0 ||
    defects.photoTextOverlaps.length > 0 ||
    defects.duplicates.length > 0 ||
    defects.garbage.length > 0;
  return defects;
}

/**
 * WCAG contrast ratio between two hex colours (1–21). Used when a
 * text-bearing photo is replaced with a flat rect: the replacement
 * must keep every overlapping text legible (>= 3:1 for the large
 * display text this tool emits).
 */
export function contrastRatio(fg, bg) {
  const lum = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return 0;
    const ch = (v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const r = parseInt(m[1].slice(0, 2), 16);
    const g = parseInt(m[1].slice(2, 4), 16);
    const b = parseInt(m[1].slice(4, 6), 16);
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };
  const l1 = lum(fg);
  const l2 = lum(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/** Scale a #RRGGBB colour's channels by factor (0-1); returns an uppercase #RRGGBB. Used to darken a photo's average fill until the text on it passes 3:1 contrast. */
export function darkenHex(hex, factor) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return '#000000';
  const f = Math.max(0, Math.min(1, Number(factor) || 0));
  const parts = [0, 2, 4].map((i) => Math.round(parseInt(m[1].slice(i, i + 2), 16) * f));
  return `#${parts.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/**
/**
 * Resolve photos that contain baked-in text under a live text (layout
 * fix round 2 — replaces round 1's dropTextBearingPhotos, which
 * flattened ALL five photos in the recorded live layout and left the
 * design without a single image). The AI path now inpaints: a photo
 * that holds a live text's raster copy is a doubling source (the
 * sidebar strip still shows all ten raster labels under the live
 * labels, the footer banners double theirs — live 2026-12-05, 98
 * text-image overlaps in run #1), so the photo is CLEANED, not
 * dropped. This function is the pure classification + marking step;
 * the service does the inpaint attempt (see cleanPhotoWithInpaint).
 * It never removes a photo. Mutates the layout, marking each
 * text-bearing photo with:
 *   photo.textBearing = true
 *   photo.cleaning = 'inpaint'
 *   photo.cleanBoxes = [{ x, y, w, h }] — mask polys in PHOTO-LOCAL
 *     coords (the inpaint worker takes poly coords against the
 *     photo's own pixel dims), from overlapping live texts (>= 8x8)
 *     and OCR duplicate words, dilated ~6px.
 *   photo.flatFill = a legible solid fill (the photo's average
 *     colour, darkened in steps 1, 0.85, 0.7, 0.55, 0.4 until every
 *     overlapping text keeps >= 3:1 contrast) — the fallback if
 *     inpainting fails; null when no darkening passes.
 *   photo.isBanner = true when the photo is a full-width or
 *     full-height strip of its section (the sidebar strip, the footer
 *     banners) — a banner is a uniform background, so its flat rect
 *     IS the inpainted result; a true photo is never flattened
 *     except as a last resort for AT MOST one photo.
 * Detection (same three rules as round 1, on the CLAMPED rect):
 *   (a) a live text sits mostly ON it (>= 50% of the text's box —
 *       a small corner touch, like the robot photo under 'Dhaka,
 *       Bangladesh', does not count) or
 *   (b) an OCR word duplicating a live word lies >= 50% inside it
 *       (opts.ocrWords) or
 *   (c) a live text covers >= 25% of the PHOTO's area (the right
 *       footer banner: 'Building a Smart...' covers 42% of it but
 *       only 21% of the text's own box, so (a) misses it — while the
 *       robot photo's worst touch is 4.4% of the photo and stays kept).
 * Before detection the photo rect is CLAMPED into its section (shift
 * to fit, preserving size; shrink only if larger than the section) —
 * the Highlights globe's rect (y 140..265 vs the section's 0..280,
 * i.e. global 790..915) stuck out past the section and the footer OCR
 * word 'Executive' fell inside the unclamped rect, a false positive.
 * Returns { marked, banners, photos, warnings }.
 */
export function resolveTextBearingPhotos(layout, opts = {}) {
  const warnings = [];
  let marked = 0;
  let banners = 0;
  let photos = 0;
  const ocrWords = (Array.isArray(opts.ocrWords) ? opts.ocrWords : []).filter(
    (w) => w && typeof w.text === 'string' && w.text.trim() !== '' && Number(w.confidence) >= OCR_CROSSCHECK_MIN_CONFIDENCE && w.bbox,
  );
  const liveWords = new Set();
  for (const section of layout.sections || []) {
    for (const t of section.texts || []) {
      for (const w of normalizeOcrText(t.text).split(' ')) {
        const nw = normalizeOcrWord(w);
        if (nw) liveWords.add(nw);
      }
    }
  }
  const allBoxes = [];
  for (const section of layout.sections || []) {
    const bx = toFiniteNumber(section.bbox && section.bbox.x) || 0;
    const by = toFiniteNumber(section.bbox && section.bbox.y) || 0;
    for (const t of section.texts || []) {
      const b = estimateTextBox(t);
      allBoxes.push({ x: b.x + bx, y: b.y + by, w: b.w, h: b.h, fill: t.fill, text: t.text });
    }
  }
  for (const section of layout.sections || []) {
    const bx = toFiniteNumber(section.bbox && section.bbox.x) || 0;
    const by = toFiniteNumber(section.bbox && section.bbox.y) || 0;
    const sw = toFiniteNumber(section.bbox && section.bbox.w) || 0;
    const sh = toFiniteNumber(section.bbox && section.bbox.h) || 0;
    for (let pi = 0; pi < (section.photos || []).length; pi++) {
      const photo = section.photos[pi];
      // Clamp the photo rect into its section first (shift to fit,
      // preserving size; shrink only if larger than the section).
      let px = toFiniteNumber(photo.x) || 0;
      let py = toFiniteNumber(photo.y) || 0;
      let pw = toFiniteNumber(photo.w) || 0;
      let ph = toFiniteNumber(photo.h) || 0;
      if (pw > sw) pw = sw;
      if (ph > sh) ph = sh;
      if (px < 0) px = 0;
      if (py < 0) py = 0;
      if (px + pw > sw) px = Math.max(0, sw - pw);
      if (py + ph > sh) py = Math.max(0, sh - ph);
      if (px !== (toFiniteNumber(photo.x) || 0) || py !== (toFiniteNumber(photo.y) || 0) || pw !== (toFiniteNumber(photo.w) || 0) || ph !== (toFiniteNumber(photo.h) || 0)) {
        photo.x = px;
        photo.y = py;
        photo.w = pw;
        photo.h = ph;
      }
      const pr = { x: bx + px, y: by + py, w: pw, h: ph };
      const overlapping = allBoxes.filter((tb) => {
        const w = Math.min(pr.x + pr.w, tb.x + tb.w) - Math.max(pr.x, tb.x);
        const h = Math.min(pr.y + pr.h, tb.y + tb.h) - Math.max(pr.y, tb.y);
        return w >= 8 && h >= 8;
      });
      const substantial = overlapping.some((tb) => {
        const w = Math.min(pr.x + pr.w, tb.x + tb.w) - Math.max(pr.x, tb.x);
        const h = Math.min(pr.y + pr.h, tb.y + tb.h) - Math.max(pr.y, tb.y);
        return w * h >= 0.5 * tb.w * tb.h;
      });
      const ocrHit = ocrWords.some((ow) => {
        if (!liveWords.has(normalizeOcrWord(ow.text))) return false;
        const b = ow.bbox;
        const ix = Math.max(0, Math.min(toFiniteNumber(b.x1), pr.x + pr.w) - Math.max(toFiniteNumber(b.x0), pr.x));
        const iy = Math.max(0, Math.min(toFiniteNumber(b.y1), pr.y + pr.h) - Math.max(toFiniteNumber(b.y0), pr.y));
        const area = (toFiniteNumber(b.x1) - toFiniteNumber(b.x0)) * (toFiniteNumber(b.y1) - toFiniteNumber(b.y0));
        return area > 0 && ix * iy >= 0.5 * area;
      });
      const photoCovered = overlapping.some((tb) => {
        const w = Math.min(pr.x + pr.w, tb.x + tb.w) - Math.max(pr.x, tb.x);
        const h = Math.min(pr.y + pr.h, tb.y + tb.h) - Math.max(pr.y, tb.y);
        return pr.w * pr.h > 0 && w * h >= 0.25 * pr.w * pr.h;
      });
      if (!substantial && !ocrHit && !photoCovered) continue;
      // Mask boxes in photo-local coords: overlapping live texts
      // (>= 8x8) + OCR words duplicating live words, dilated 6px.
      const cleanBoxes = [];
      for (const tb of overlapping) {
        const x0 = Math.max(pr.x, tb.x) - 6;
        const y0 = Math.max(pr.y, tb.y) - 6;
        const x1 = Math.min(pr.x + pr.w, tb.x + tb.w) + 6;
        const y1 = Math.min(pr.y + pr.h, tb.y + tb.h) + 6;
        cleanBoxes.push({
          x: Math.max(0, x0 - pr.x),
          y: Math.max(0, y0 - pr.y),
          w: Math.max(0, Math.min(pr.x + pr.w, x1) - Math.max(pr.x, x0)),
          h: Math.max(0, Math.min(pr.y + pr.h, y1) - Math.max(pr.y, y0)),
        });
      }
      for (const ow of ocrWords) {
        if (!liveWords.has(normalizeOcrWord(ow.text))) continue;
        const b = ow.bbox;
        const x0 = toFiniteNumber(b.x0);
        const y0 = toFiniteNumber(b.y0);
        const x1 = toFiniteNumber(b.x1);
        const y1 = toFiniteNumber(b.y1);
        if ([x0, y0, x1, y1].some((v) => v === undefined)) continue;
        const ix0 = Math.max(pr.x, x0) - 6;
        const iy0 = Math.max(pr.y, y0) - 6;
        const ix1 = Math.min(pr.x + pr.w, x1) + 6;
        const iy1 = Math.min(pr.y + pr.h, y1) + 6;
        if (ix1 <= ix0 || iy1 <= iy0) continue;
        cleanBoxes.push({
          x: Math.max(0, ix0 - pr.x),
          y: Math.max(0, iy0 - pr.y),
          w: Math.max(0, Math.min(pr.x + pr.w, ix1) - Math.max(pr.x, ix0)),
          h: Math.max(0, Math.min(pr.y + pr.h, iy1) - Math.max(pr.y, iy0)),
        });
      }
      // Banner = a full-width or full-height strip of its section
      // (>= 85% — the footer banners are 85/94 = 0.90 of the section
      // height, the sidebar strip is 1.0; the globe photo is 0.45).
      const isBanner = (sw > 0 && pw >= sw * 0.85) || (sh > 0 && ph >= sh * 0.85);
      // Legible flat fill, for the inpaint-failure fallback: the
      // photo's average colour, darkened until every overlapping
      // text keeps >= 3:1 contrast (the right banner's #A19B77 gives
      // white only 2.79:1 — darkening to 0.85 keeps the gold hue and
      // passes at 3.7:1). Null when no darkening passes.
      const fill = photo && typeof photo.fallbackFill === 'string' && validHex(photo.fallbackFill) ? photo.fallbackFill.toUpperCase() : null;
      let legibleFill = null;
      if (fill) {
        for (const f of [1, 0.85, 0.7, 0.55, 0.4]) {
          const candidate = darkenHex(fill, f);
          if (overlapping.every((tb) => contrastRatio(tb.fill || '#111111', candidate) >= 3)) {
            legibleFill = candidate;
            break;
          }
        }
      }
      photo.textBearing = true;
      photo.cleaning = 'inpaint';
      photo.cleanBoxes = cleanBoxes;
      photo.flatFill = legibleFill;
      photo.isBanner = isBanner;
      marked++;
      if (isBanner) banners++;
      else photos++;
      warnings.push(
        `Section "${section.name}": photo ${pi} overlaps live text and is marked for inpaint cleaning (${isBanner ? 'banner' : 'photo'}, ${cleanBoxes.length} mask box${cleanBoxes.length === 1 ? '' : 'es'}).`,
      );
    }
  }
  return { marked, banners, photos, warnings };
}

/**
 * Fix texts whose fill has too little contrast against the background
 * behind them (layout fix round 2). Two model failure modes:
 * (a) a near-white text with no dark background (the stat labels
 *     whose dark card rects sit in the wrong coordinate space — the
 *     rescale only fixes TEXT y, never shapes, so the #0A1931 card
 *     rects are at local y 662–1032 in a 360px section) renders
 *     white-on-white and vanishes; it is darkened to #0B1F44.
 * (b) a near-black text on a dark background (the Highlights bottom
 *     row: black #000000 texts on the dark #0A1931 card rects)
 *     renders black-on-dark-navy and is unreadable; it is lightened
 *     to #FFFFFF.
 * The background behind a text is the shape (rect) or photo (via
 * fallbackFill) covering the text's box centre; if nothing covers
 * it, the background is the white page. Only near-white (luminance
 * > 0.85) and near-black (luminance < 0.05) fills are fixed — gold
 * and mid-tone fills (the gold stat values on white, ~1.6:1) are a
 * deliberate design choice and are left alone. A url() gradient
 * counts as a dark background; a photo with no fallbackFill counts
 * as backing (its pixels are unknown — do not darken text the model
 * placed on it deliberately). Mutates the layout. Returns
 * { fixed, warnings }.
 */
export function fixTextContrast(layout) {
  const warnings = [];
  let fixed = 0;
  const lum = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    const ch = (v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return (
      0.2126 * ch(parseInt(m[1].slice(0, 2), 16)) +
      0.7152 * ch(parseInt(m[1].slice(2, 4), 16)) +
      0.0722 * ch(parseInt(m[1].slice(4, 6), 16))
    );
  };
  for (const section of layout.sections || []) {
    const shapes = (section.shapes || []).filter((s) => s && s.type === 'rect');
    const photos = section.photos || [];
    for (const t of section.texts || []) {
      const l = lum(t.fill || '#111111');
      if (l === null) continue;
      const isLight = l > 0.85;
      const isDark = l < 0.05;
      if (!isLight && !isDark) continue;
      const b = estimateTextBox(t);
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      // Background luminance behind the text's centre (null = unknown
      // photo pixels, which count as backing and skip the fix).
      // A small helper (no labeled block — the react-app config bans
      // labels) that returns the first covering shape/photo's
      // luminance, or null when a covering photo's pixels are unknown.
      const backgroundLum = () => {
        for (const s of shapes) {
          const sx = toFiniteNumber(s.x) || 0;
          const sy = toFiniteNumber(s.y) || 0;
          const sw = toFiniteNumber(s.w) || 0;
          const sh = toFiniteNumber(s.h) || 0;
          if (cx < sx || cx > sx + sw || cy < sy || cy > sy + sh) continue;
          if (typeof s.fill === 'string' && s.fill.trim().startsWith('url(')) return 0.05;
          const sl = lum(s.fill);
          if (sl !== null) return sl;
        }
        for (const p of photos) {
          const px = toFiniteNumber(p.x) || 0;
          const py = toFiniteNumber(p.y) || 0;
          const pw = toFiniteNumber(p.w) || 0;
          const ph = toFiniteNumber(p.h) || 0;
          if (cx < px || cx > px + pw || cy < py || cy > py + ph) continue;
          if (typeof p.fallbackFill !== 'string') return null;
          const pl = lum(p.fallbackFill);
          if (pl === null) return null;
          return pl;
        }
        return 1.0; // white page
      };
      const bg = backgroundLum();
      if (bg === null) continue;
      if (isLight && bg > 0.5) {
        t.fill = '#0B1F44';
        fixed++;
        warnings.push(`Section "${section.name}": text "${String(t.text).slice(0, 30)}" is near-white with no dark background behind it and was darkened to #0B1F44 so it reads.`);
      } else if (isDark && bg < 0.3) {
        t.fill = '#FFFFFF';
        fixed++;
        warnings.push(`Section "${section.name}": text "${String(t.text).slice(0, 30)}" is near-black on a dark background and was lightened to #FFFFFF so it reads.`);
      }
    }
  }
  return { fixed, warnings };
}

/**
 * Inpaint-unavailable fallback for photos marked by
 * resolveTextBearingPhotos. Banners become flat rects (a banner is a
 * uniform background — its flat rect IS the inpainted result); a true
 * photo is KEPT with a warning rather than flattened. Mutates the
 * layout. Returns { flattened, kept, warnings }.
 */
export function applyPhotoCleaningFallback(layout) {
  const warnings = [];
  let flattened = 0;
  let kept = 0;
  for (const section of layout.sections || []) {
    const keptPhotos = [];
    for (let pi = 0; pi < (section.photos || []).length; pi++) {
      const photo = section.photos[pi];
      if (!photo.textBearing || photo.cleaned) {
        keptPhotos.push(photo);
        continue;
      }
      if (photo.isBanner && photo.flatFill) {
        section.shapes = section.shapes || [];
        section.shapes.push({ type: 'rect', x: photo.x, y: photo.y, w: photo.w, h: photo.h, fill: photo.flatFill });
        warnings.push(`Section "${section.name}": photo ${pi} (banner) could not be inpainted and was replaced with a solid ${photo.flatFill} rect.`);
        flattened++;
        continue;
      }
      warnings.push(`Section "${section.name}": photo ${pi} could not be inpainted and was KEPT (a true photo is never flattened by the fallback).`);
      keptPhotos.push(photo);
      kept++;
    }
    section.photos = keptPhotos;
  }
  return { flattened, kept, warnings };
}

/**
 * Reflow "stranded" texts instead of dropping them (layout fix round 2).
 *
 * Round 1 dropped any text whose global baseline sat > 50px below its
 * section's bottom edge when the OCR snap had not moved it — 25 texts
 * in the recorded live layout (20 MainContent stat texts + 5
 * Highlights bottom-row texts). The parent viewed the AFTER render and
 * judged it "valo hoyni, parfect hoyni": the defect counter hit 0 by
 * DELETING content, not by fixing the layout (empty hero, jumbled
 * stats, no photos). Dropping is now the LAST resort, only for proven
 * garbage/duplicates (those still drop, in dropGarbageTexts and the
 * overlap resolver). A stranded text gets a fallback position instead:
 *
 *   1. Columns: stranded texts group into x-columns (same local x
 *      within 40px), each column split into cards on y-gaps > 55px.
 *   2. x: the model under-reports x by ~30% (live: summary 176 -> 249,
 *      bullets 220 -> 307, bottom-row 105 -> 138, 555 -> 766, 780 ->
 *      1098). The per-section median ratio from the section's own
 *      snapped texts scales the column x back (fallback 1.0 when the
 *      section has no snapped x to learn from), clamped to the section.
 *   3. y: three placements, in order —
 *      (a) x-column anchor: kept texts in the same x-column (within
 *          120px after scaling) whose MODEL y-range is disjoint from
 *          the column's model y-range anchor the column: a line
 *          between two anchors interpolates between their CURRENT y
 *          by its model fraction; a line above/below all anchors sits
 *          one model gap outside the nearest anchor. (Highlights
 *          bottom-row: 'Headquarters' 17px above the snapped 'Dhaka,
 *          Bangladesh'; 'International Experts' interpolated between
 *          'Proposed' and '5,000'.)
 *      (b) row alignment: when no x-column anchor exists, the column's
 *          lines align to the section's lowest kept-text row-run when
 *          the line sizes match the row sizes within 4px (the bottom
 *          strip's label/value/sub rows).
 *      (c) band-top + fit-shift: otherwise the column starts at the
 *          section's kept-band top, preserving its internal offsets,
 *          then shifts up so its bottom sits at the section bottom
 *          (the MainContent stat cards: 294px tall in a 360px section,
 *          starting at the summary's first baseline and shifting up
 *          to fit).
 *   4. Fit: if the column still does not fit, inter-card gaps compress
 *      (never below 1.05x the larger font); as a last resort the first
 *      line clamps to the section top + its size.
 * A text is NEVER dropped here. Mutates the layout.
 * opts.snappedBySection: { [sectionId]: [{ index, from, to }] } — the
 * snap's per-section results (from/to are LOCAL coords), used for the
 * x-ratio and the anchor texts' model y. Returns { reflowed, clamped,
 * warnings }.
 */
export function reflowStrandedTexts(layout, snappedKeys, opts = {}) {
  const warnings = [];
  let reflowed = 0;
  let clamped = 0;
  const keys = snappedKeys instanceof Set ? snappedKeys : new Set();
  const snappedBySection = opts.snappedBySection || {};
  for (const section of layout.sections || []) {
    const bb = section.bbox || {};
    const h = toFiniteNumber(bb.h);
    const w = toFiniteNumber(bb.w);
    if (!Number.isFinite(h) || h <= 0 || !Number.isFinite(w) || w <= 0) continue;
    const top = toFiniteNumber(bb.y) || 0;
    const bottom = top + h;
    const texts = section.texts || [];
    const isStranded = (t, index) => {
      const baseline = top + (toFiniteNumber(t.y) || 0);
      return baseline - bottom > 50 && !keys.has(`${section.id}:${index}`);
    };
    const strandedIdx = [];
    texts.forEach((t, index) => {
      if (isStranded(t, index)) strandedIdx.push(index);
    });
    if (!strandedIdx.length) continue;
    const keptIdx = texts.map((_, i) => i).filter((i) => !strandedIdx.includes(i));
    // Model y per text: the snap's `from` for snapped texts, the
    // current y for the rest (unsnapped texts never moved).
    const snapByIndex = new Map(
      (snappedBySection[section.id] || []).map((s) => [s.index, s]),
    );
    const modelY = (i) => {
      const s = snapByIndex.get(i);
      const fy = s && s.from ? toFiniteNumber(s.from.y) : NaN;
      return Number.isFinite(fy) ? fy : toFiniteNumber(texts[i].y) || 0;
    };
    // x-ratio from this section's own snapped texts (median
    // to.x / from.x, model x > 20 so a near-zero anchor cannot
    // explode the ratio). The model under-reports x by ~30%.
    const ratios = (snappedBySection[section.id] || [])
      .map((s) => {
        const fx = s && s.from ? toFiniteNumber(s.from.x) : NaN;
        const tx = s && s.to ? toFiniteNumber(s.to.x) : NaN;
        return fx > 20 && tx > 0 ? tx / fx : null;
      })
      .filter((r) => r != null && r > 0.5 && r < 2.5)
      .sort((a, b) => a - b);
    const xRatio = ratios.length ? ratios[Math.floor(ratios.length / 2)] : 1;
    // Group stranded texts into x-columns (model x, tolerance 40px),
    // then into cards on y-gaps > 55px.
    const cols = [];
    const sorted = [...strandedIdx].sort((a, b) => (toFiniteNumber(texts[a].x) || 0) - (toFiniteNumber(texts[b].x) || 0));
    for (const i of sorted) {
      const x = toFiniteNumber(texts[i].x) || 0;
      let col = cols.find((c) => Math.abs(x - c.x) <= 40);
      if (!col) {
        col = { x, members: [] };
        cols.push(col);
      }
      col.members.push(i);
    }
    // Kept-text anchors: non-garbage kept texts, with model + current y.
    const anchors = keptIdx
      .map((i) => texts[i])
      .filter((t) => t && typeof t.text === 'string' && !isPageNumberArtifact(t.text) && !isGarbageText(t.text))
      .map((t) => {
        const idx = texts.indexOf(t);
        return { t, modelY: modelY(idx), curY: toFiniteNumber(t.y) || 0 };
      });
    // Kept-text rows (current baselines clustered within 10px) for the
    // row-alignment placement, with the median size per row.
    const rowYs = [...new Set(anchors.map((a) => Math.round(a.curY)))].sort((a, b) => a - b);
    const rows = [];
    for (const y of rowYs) {
      const last = rows[rows.length - 1];
      if (last && y - last.y <= 10) {
        last.members.push(y);
        last.y = Math.round((last.y * (last.members.length - 1) + y) / last.members.length);
      } else {
        rows.push({ y, members: [y] });
      }
    }
    const rowSize = (rowY) => {
      const sizes = anchors
        .filter((a) => Math.abs(a.curY - rowY) <= 10)
        .map((a) => toFiniteNumber(a.t.size) || 12);
      if (!sizes.length) return 12;
      sizes.sort((a, b) => a - b);
      return sizes[Math.floor(sizes.length / 2)];
    };
    const bottomRows = rows.filter((r) => r.y > h * 0.66);
    const clampX = (t) => {
      const b = estimateTextBox(t);
      if (b.x < 0) t.x = (toFiniteNumber(t.x) || 0) - b.x;
      else if (b.x + b.w > w) t.x = (toFiniteNumber(t.x) || 0) - (b.x + b.w - w);
    };
    const bandTopColumns = []; // band-top columns, for top alignment
    for (const col of cols) {
      const members = [...col.members].sort((a, b) => (toFiniteNumber(texts[a].y) || 0) - (toFiniteNumber(texts[b].y) || 0));
      // Split into cards on model-y gaps > 55px.
      const cards = [];
      for (const i of members) {
        const last = cards[cards.length - 1];
        const y = toFiniteNumber(texts[i].y) || 0;
        if (last && y - last.lastY <= 55) {
          last.members.push(i);
          last.lastY = y;
        } else {
          cards.push({ members: [i], lastY: y });
        }
      }
      // Target x per line (model x scaled, clamped to the section).
      for (const i of members) {
        texts[i] = { ...texts[i], x: Math.round(((toFiniteNumber(texts[i].x) || 0) * xRatio) * 10) / 10 };
        clampX(texts[i]);
      }
      // Column box centre (current x, after scaling) for anchor search.
      // Column box centre (current x, after scaling) for anchor search.
      const colCentre = (() => {
        const boxes = members.map((i) => estimateTextBox(texts[i]));
        const left = Math.min(...boxes.map((b) => b.x));
        const right = Math.max(...boxes.map((b) => b.x + b.w));
        return (left + right) / 2;
      })();
      const colModelMin = Math.min(...members.map((i) => toFiniteNumber(texts[i].y) || 0));
      const colModelMax = Math.max(...members.map((i) => toFiniteNumber(texts[i].y) || 0));
      // Anchor candidates: kept texts in the same x-column (box centre
      // within 120px) AND in the same model-y neighbourhood (within
      // 100px of the column's model y-range) — a bullet two bands away
      // is a different content group, not an anchor (live: the
      // Highlights bullets at model y 144–199 must not anchor the
      // bottom-row column at 362–380, or it lands below the section).
      const colAnchors = anchors.filter((a) => {
        const b = estimateTextBox(a.t);
        const cx = b.x + b.w / 2;
        if (Math.abs(cx - colCentre) > 120) return false;
        const near = a.modelY >= colModelMin - 100 && a.modelY <= colModelMax + 100;
        return near;
      });
      const disjoint = colAnchors.every((a) => a.modelY < colModelMin || a.modelY > colModelMax);
      let placedLines = null;
      let placement = 'band-top fit';
      if (colAnchors.length && disjoint) {
        // (a) x-column anchor: interpolate between the nearest anchors
        // above/below in MODEL y, or sit one model gap outside.
        placement = 'column anchor';
        const sortedAnchors = [...colAnchors].sort((a, b) => a.modelY - b.modelY);
        placedLines = members.map((i) => {
          const my = toFiniteNumber(texts[i].y) || 0;
          const below = sortedAnchors.filter((a) => a.modelY <= my).pop();
          const above = sortedAnchors.find((a) => a.modelY >= my);
          let y;
          if (below && above && above !== below) {
            const frac = (my - below.modelY) / Math.max(1, above.modelY - below.modelY);
            y = below.curY + frac * (above.curY - below.curY);
          } else if (below) {
            const gap = my - below.modelY;
            y = below.curY + gap;
          } else if (above) {
            const gap = above.modelY - my;
            y = above.curY - gap;
          } else {
            y = my;
          }
          return { index: i, y: Math.round(y * 10) / 10 };
        });
        // The model's gaps are tighter than the SVG font allows (live:
        // 'Headquarters' 17px above 'Dhaka, Bangladesh' overlaps its
        // box by 8px — the true label/value gap is ~37px). Shift a
        // placed line up until its box clears every anchor's box.
        for (const p of placedLines) {
          for (let tries = 0; tries < 3; tries++) {
            const box = estimateTextBox({ ...texts[p.index], y: p.y });
            let worst = 0;
            for (const a of colAnchors) {
              const ab = estimateTextBox(a.t);
              const ov = textBoxesOverlap(box, ab);
              if (ov.overlap) worst = Math.max(worst, ov.h + 2);
            }
            if (worst <= 0) break;
            p.y = Math.round((p.y - worst) * 10) / 10;
            if (p.y < (toFiniteNumber(texts[p.index].size) || 12)) break;
          }
        }
      } else if (bottomRows.length >= 1) {
        // (b) row alignment: the column's lines map onto the section's
        // lowest kept-text rows when the sizes match within 4px.
        const sizesOk = members.every((i, k) => {
          const rowIdx = members.length === 1 ? Math.floor(bottomRows.length / 2) : Math.round((k / (members.length - 1)) * (bottomRows.length - 1));
          return Math.abs((toFiniteNumber(texts[i].size) || 12) - rowSize(bottomRows[rowIdx].y)) <= 4;
        });
        if (sizesOk) {
          placement = 'row alignment';
          placedLines = members.map((i, k) => {
            const rowIdx = members.length === 1 ? Math.floor(bottomRows.length / 2) : Math.round((k / (members.length - 1)) * (bottomRows.length - 1));
            return { index: i, y: bottomRows[rowIdx].y };
          });
        }
      }
      if (!placedLines) {
        // (c) band-top + fit-shift: start at the section's kept-band
        // top (or the section top + 16), keep internal offsets.
        const keptTop = anchors.length ? Math.min(...anchors.map((a) => a.curY)) : 16;
        const firstModelY = toFiniteNumber(texts[members[0]].y) || 0;
        const base = Math.max(keptTop, 16);
        placedLines = members.map((i) => ({
          index: i,
          y: Math.round((base + ((toFiniteNumber(texts[i].y) || 0) - firstModelY)) * 10) / 10,
        }));
      }
      // Fit to the section (all placements): shift up so the column's
      // bottom sits at the section bottom (plus a 12px descender
      // tolerance — the section's own kept texts overhang it by that
      // much, e.g. the snapped '(Subject to Validation)' at 276+12px
      // in a 280px section, so a reflowed column must not be pushed
      // up further than the kept rows); if the column is taller than
      // the section, compress the inter-card gaps (never below 1.05x
      // the larger font) to save height, then shift the whole column
      // down by what was saved; as a last resort clamp the first line
      // to the section top.
      {
        const lastLine = placedLines[placedLines.length - 1];
        const lastSize = toFiniteNumber(texts[lastLine.index].size) || 12;
        const colBottom = lastLine.y + lastSize * 1.13;
        const fitLimit = h + 12;
        if (colBottom > fitLimit) {
          const shift = colBottom - fitLimit + 4;
          for (const p of placedLines) p.y = Math.round((p.y - shift) * 10) / 10;
        }
        const firstLine = placedLines[0];
        if (firstLine.y < 0) {
          let saved = 0;
          let offset = 0;
          for (let c = 1; c < cards.length; c++) {
            const prevEnd = offset + cards[c - 1].members.length - 1;
            const curStart = prevEnd + 1;
            offset += cards[c - 1].members.length;
            const prevLast = placedLines[prevEnd];
            const curFirst = placedLines[curStart];
            if (!prevLast || !curFirst) break;
            const minGap =
              1.05 *
              Math.max(toFiniteNumber(texts[prevLast.index].size) || 12, toFiniteNumber(texts[curFirst.index].size) || 12);
            const gap = curFirst.y - prevLast.y;
            const cut = Math.max(0, gap - minGap);
            if (cut <= 0) continue;
            for (let k = curStart; k < placedLines.length; k++) {
              placedLines[k].y = Math.round((placedLines[k].y - cut) * 10) / 10;
            }
            saved += cut;
          }
          const down = Math.min(saved, -placedLines[0].y);
          if (down > 0) {
            for (const p of placedLines) p.y = Math.round((p.y + down) * 10) / 10;
          }
          if (placedLines[0].y < 0) {
            const shift = -placedLines[0].y + (toFiniteNumber(texts[placedLines[0].index].size) || 12);
            for (const p of placedLines) p.y = Math.round((p.y + shift) * 10) / 10;
            clamped++;
            warnings.push(`Section "${section.name}": a reflowed column did not fit and was clamped to the section top.`);
          }
        }
      }
      for (const p of placedLines) {
        texts[p.index] = { ...texts[p.index], y: p.y };
      }
      reflowed += members.length;
      warnings.push(
        `Section "${section.name}": ${members.length} stranded text${members.length === 1 ? '' : 's'} reflowed into the section (x scaled ${xRatio.toFixed(2)}x, y by ${placement}).`,
      );
      if (placement === 'band-top fit') bandTopColumns.push({ members, firstY: placedLines[0].y });
    }
    // Band-top columns share one grid: align their first lines to the
    // same baseline (the highest), so the cards read as rows instead
    // of a staircase (live: the three stat columns fit-shifted by
    // different amounts, 47/52/71px).
    if (bandTopColumns.length > 1) {
      const minFirst = Math.min(...bandTopColumns.map((c) => c.firstY));
      for (const c of bandTopColumns) {
        const dy = c.firstY - minFirst;
        if (dy < 0.5) continue;
        for (const i of c.members) {
          texts[i] = { ...texts[i], y: Math.round(((toFiniteNumber(texts[i].y) || 0) - dy) * 10) / 10 };
        }
      }
    }
    // Group right-shift: if a reflowed column's box overlaps a kept
    // text's box, shift ALL reflowed columns right together (the grid
    // stays aligned) until clear, clamped to the section.
    const colBoxes = cols.map((col) => {
      const boxes = col.members.map((i) => {
        const b = estimateTextBox(texts[i]);
        return { x: b.x, y: b.y, w: b.w, h: b.h };
      });
      return {
        members: col.members,
        left: Math.min(...boxes.map((b) => b.x)),
        right: Math.max(...boxes.map((b) => b.x + b.w)),
        top: Math.min(...boxes.map((b) => b.y)),
        bottom: Math.max(...boxes.map((b) => b.y + b.h)),
      };
    });
    let shift = 0;
    for (const cb of colBoxes) {
      for (const a of anchors) {
        const b = estimateTextBox(a.t);
        const w = Math.min(cb.right, b.x + b.w) - Math.max(cb.left, b.x);
        const hh = Math.min(cb.bottom, b.y + b.h) - Math.max(cb.top, b.y);
        if (w >= 8 && hh >= 8) shift = Math.max(shift, b.x + b.w - cb.left + 8);
      }
    }
    if (shift > 0) {
      const maxRight = Math.max(...colBoxes.map((cb) => cb.right));
      shift = Math.min(shift, Math.max(0, w - maxRight));
      if (shift > 0) {
        for (const col of cols) {
          for (const i of col.members) {
            texts[i] = { ...texts[i], x: Math.round(((toFiniteNumber(texts[i].x) || 0) + shift) * 10) / 10 };
          }
        }
        warnings.push(`Section "${section.name}": reflowed columns shifted right ${Math.round(shift)}px to clear kept text.`);
      }
    }
    section.texts = texts;
  }
  return { reflowed, clamped, warnings };
}

/**
 * Restore a paragraph's final line that the model dropped. When a
 * paragraph's last line ends mid-sentence (no terminal punctuation,
 * >= 3 words) and the OCR words form a line directly below it — same
 * left edge (+/-25px), a y-gap of 0.8–1.6x the leading, all conf >= 50,
 * plausible, not duplicating an existing text, starting lowercase —
 * append the OCR line as a new text at (T.x, T.y + leading), same
 * size/fill/anchor. Cap 1 restored line per paragraph, 2 per section.
 * Live case: the summary's 6th line ends "...as a competitive" and
 * OCR reads 'global manufacturing hub.' on the line below.
 */
export function restoreTruncatedLines(layout, ocrWords, { isPlausibleOcrWord } = {}) {
  const warnings = [];
  let restored = 0;
  const plausible =
    isPlausibleOcrWord ||
    ((w) => /^[A-Za-z][A-Za-z'’.,;:!?()-]*$/.test(w) && !/^[^A-Za-z]*$/.test(w));
  const isGarbage = (text) => {
    if (/[£€¥§¶•]/.test(text)) return true;
    const words = text.split(/\s+/).filter(Boolean);
    const bad = words.filter((w) => !plausible(w));
    return words.length >= 3 && bad.length / words.length > 0.2;
  };
  for (const section of layout.sections || []) {
    const texts = section.texts || [];
    const bx = toFiniteNumber(section.bbox?.x) || 0;
    const by = toFiniteNumber(section.bbox?.y) || 0;
    if (!texts.length) continue;
    // Group into paragraphs: lines that are close in x (left edge
    // within 25px) and whose y-gaps are ~one leading apart.
    const paras = [];
    const sorted = texts
      .map((t, i) => ({ t, i }))
      .sort((a, b) => (toFiniteNumber(a.t.y) || 0) - (toFiniteNumber(b.t.y) || 0));
    for (const item of sorted) {
      const y = toFiniteNumber(item.t.y) || 0;
      const x = toFiniteNumber(item.t.x) || 0;
      const size = toFiniteNumber(item.t.size) || 12;
      let para = paras.find(
        (p) => Math.abs(p.x - x) <= 25 && y - p.lastY > 0 && y - p.lastY <= size * 1.6,
      );
      if (!para) {
        para = { x, lastY: y, items: [], restored: 0 };
        paras.push(para);
      }
      para.items.push(item);
      para.lastY = y;
      para.x = x;
    }
    let sectionRestored = 0;
    for (const para of paras) {
      if (para.restored >= 1 || sectionRestored >= 2) break;
      const last = para.items[para.items.length - 1];
      if (!last) continue;
      const text = String(last.t.text || '');
      const words = text.split(/\s+/).filter(Boolean);
      // Last line ends mid-sentence, no terminal punctuation.
      if (words.length < 3) continue;
      if (/[.!?。；：]$/.test(text.trim())) continue;
      if (isGarbage(text)) continue;
      const size = toFiniteNumber(last.t.size) || 12;
      const leading = size * 1.13;
      const localY = toFiniteNumber(last.t.y) || 0;
      const localX = toFiniteNumber(last.t.x) || 0;
      const globalX = bx + localX;
      const globalY = by + localY;
      // OCR words on the line directly below the last line. The OCR
      // word's y0 is the line's TOP; compare top-to-top (the last
      // line's top is its baseline minus 0.91x its size), not
      // baseline-to-top — the next line's top sits ~one leading
      // below the last line's top, but only ~0px below its baseline.
      // Only the FIRST word must start near the paragraph's left
      // edge; the rest follow it on the line.
      const lastTop = globalY - 0.91 * size;
      const lineWords = (ocrWords || [])
        .filter((w) => {
          const conf = toFiniteNumber(w.confidence) ?? toFiniteNumber(w.conf);
          if (conf === undefined || conf < 50) return false;
          const b = w.bbox || {};
          const y0 = toFiniteNumber(b.y0) ?? toFiniteNumber(b.y);
          const y1 = toFiniteNumber(b.y1) ?? y0;
          if (y0 === undefined) return false;
          const gap = y0 - lastTop;
          return gap >= leading * 0.7 && gap <= leading * 1.6 + (y1 - y0);
        })
        .sort((a, b) => (toFiniteNumber(a.bbox?.x0) ?? 0) - (toFiniteNumber(b.bbox?.x0) ?? 0));
      if (!lineWords.length) continue;
      // The continuation line is a CONTIGUOUS run: start from the
      // first word near the paragraph's left edge, then keep words
      // while the gap to the previous word is small (< 40px). The
      // y-band also catches other regions' OCR noise ('|', '4' at
      // x 1256/1493) — a 300px gap from the line's last word ends
      // the run, so the noise never joins the line (and its
      // implausible words cannot veto the restore).
      const startIdx = lineWords.findIndex(
        (w) => Math.abs((toFiniteNumber(w.bbox?.x0) ?? 0) - globalX) <= 25,
      );
      if (startIdx === -1) continue;
      const firstY0 = toFiniteNumber(lineWords[startIdx].bbox?.y0) ?? 0;
      const run = [lineWords[startIdx]];
      for (let k = startIdx + 1; k < lineWords.length; k++) {
        const prev = run[run.length - 1];
        const prevX1 = toFiniteNumber(prev.bbox?.x1) ?? toFiniteNumber(prev.bbox?.x0) ?? 0;
        const x0 = toFiniteNumber(lineWords[k].bbox?.x0) ?? 0;
        const y0 = toFiniteNumber(lineWords[k].bbox?.y0) ?? 0;
        if (x0 - prevX1 > 40) break;
        // Same line only: a word 40px lower ('Highlights', the next
        // section's title, y0 689 vs the line's 647) is not part of
        // this line even when its x falls inside the run.
        if (Math.abs(y0 - firstY0) > 8) continue;
        run.push(lineWords[k]);
      }
      const lineText = run.map((w) => String(w.text || '')).join(' ');
      const lineWordsList = lineText.split(/\s+/).filter(Boolean);
      if (lineWordsList.length < 2) continue;
      if (!/^[a-z]/.test(lineWordsList[0])) continue;
      if (!lineWordsList.every((w) => plausible(w))) continue;
      if (isGarbage(lineText)) continue;
      // Not a duplicate of an existing text (or a part of one).
      const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const lineNorm = norm(lineText);
      const dup = texts.some((t) => norm(String(t.text || '')).includes(lineNorm));
      if (dup) continue;
      const newText = {
        ...last.t,
        text: lineText,
        x: localX,
        y: Math.round((localY + leading) * 10) / 10,
      };
      texts.push(newText);
      para.items.push({ t: newText, i: texts.length - 1 });
      para.restored++;
      sectionRestored++;
      restored++;
      warnings.push(
        `Section "${section.name}": restored a dropped final line from OCR — "${lineText}".`,
      );
    }
  }
  return { restored, warnings };
}

/**
 * Separate labels that the repair glued into one block in a narrow
 * section (bbox w < 150px). Live case: the sidebar's last two labels
 * merged into "GLOBAL MARKETS / IMPLEMENTATION & ROADMAP" — the
 * narrow-section label-group snap moved IMPLEMENTATION/& ROADMAP up
 * by the median dy of MARKETS' snapped members. A label colliding
 * with a neighbour (gap < 20px) that has no snapped member gets its
 * position interpolated from the nearest snapped labels above/below;
 * then a minimum inter-label gap of 20px is enforced. Snapped labels
 * never move. No-op when nothing needs separating.
 */
export function separateNarrowLabels(layout, snappedKeys) {
  const warnings = [];
  let separated = 0;
  for (const section of layout.sections || []) {
    const w = toFiniteNumber(section.bbox?.w) || 0;
    if (w >= 150) continue;
    const texts = section.texts || [];
    if (texts.length < 2) continue;
    const isSnapped = (i) => snappedKeys.has(`${section.id}:${i}`);
    // Labels = runs of lines whose gaps are < 20px.
    const order = texts.map((t, i) => ({ t, i })).sort((a, b) => (toFiniteNumber(a.t.y) || 0) - (toFiniteNumber(b.t.y) || 0));
    const labels = [];
    for (const item of order) {
      const y = toFiniteNumber(item.t.y) || 0;
      const last = labels[labels.length - 1];
      if (last && y - last.lastY < 20) {
        last.items.push(item);
        last.lastY = y;
      } else {
        labels.push({ items: [item], firstY: y, lastY: y });
      }
    }
    if (labels.length < 2) continue;
    // Split a label that mixes snapped and unsnapped lines into
    // sub-labels (maximal runs of the same snapped status). The
    // narrow-section label-group snap glues an unsnapped label onto
    // a snapped one at the same y — live: GLOBAL/MARKETS (unsnapped,
    // no OCR words) glued onto the snapped IMPLEMENTATION/& ROADMAP
    // at y 916, so the sidebar's last two labels render as one
    // 4-line block. An unsnapped sub-label that is glued to a snapped
    // neighbour (gap < 20px) is interpolated to the midpoint between
    // the nearest snapped sub-labels above and below; snapped
    // sub-labels never move.
    const subLabels = [];
    for (const label of labels) {
      let run = null;
      for (const item of label.items) {
        const s = isSnapped(item.i);
        const y = toFiniteNumber(item.t.y) || 0;
        if (!run || run.snapped !== s) {
          run = { items: [item], snapped: s, firstY: y, lastY: y };
          subLabels.push(run);
        } else {
          run.items.push(item);
          run.lastY = y;
        }
      }
    }
    let changed = false;
    for (let li = 0; li < subLabels.length; li++) {
      const sub = subLabels[li];
      if (sub.snapped) continue;
      let above = null;
      for (let k = li - 1; k >= 0; k--) {
        if (subLabels[k].snapped) { above = subLabels[k]; break; }
      }
      let below = null;
      for (let k = li + 1; k < subLabels.length; k++) {
        if (subLabels[k].snapped) { below = subLabels[k]; break; }
      }
      if (!above || !below) continue;
      const gapBelow = below.firstY - sub.lastY;
      const gapAbove = sub.firstY - above.lastY;
      if (gapBelow >= 20 && gapAbove >= 20) continue;
      const pos = above.lastY + (below.firstY - above.lastY) / 2;
      const shift = pos - sub.firstY;
      if (Math.abs(shift) < 1) continue;
      for (const it of sub.items) {
        texts[it.i] = { ...it.t, y: Math.round(((toFiniteNumber(it.t.y) || 0) + shift) * 10) / 10 };
      }
      sub.firstY = pos;
      sub.lastY = sub.lastY + shift;
      separated++;
      changed = true;
      warnings.push(
        `Section "${section.name}": separated two merged labels ("${sub.items.map((it) => it.t.text).join(' ')}" moved between the snapped neighbours).`,
      );
    }
    if (!changed) continue;
    // Enforce a minimum 20px gap between sub-labels, pushing down —
    // but never move a snapped sub-label (its position is OCR ground
    // truth); a tight gap against a snapped label is left for the
    // overlap resolver.
    const sorted = [...subLabels].sort((a, b) => a.firstY - b.firstY);
    for (let li = 1; li < sorted.length; li++) {
      const prev = sorted[li - 1];
      const label = sorted[li];
      const gap = label.firstY - prev.lastY;
      if (gap >= 20 || label.snapped) continue;
      const shift = 20 - gap;
      for (const it of label.items) {
        texts[it.i] = { ...it.t, y: Math.round(((toFiniteNumber(it.t.y) || 0) + shift) * 10) / 10 };
      }
      label.firstY += shift;
      label.lastY += shift;
    }
  }
  return { separated, warnings };
}

/** Drop garbage / page-number texts from a whole layout (same predicate as the intake check in validateSectionLayout). Mutates the layout. */
export function dropGarbageTexts(layout) {
  const warnings = [];
  let dropped = 0;
  for (const section of layout.sections || []) {
    const kept = [];
    for (const t of section.texts || []) {
      if (isPageNumberArtifact(t.text) || isGarbageText(t.text)) {
        warnings.push(`Section "${section.name}": text "${String(t.text).slice(0, 40)}" looks like a page-number/garbage artifact and was dropped.`);
        dropped++;
      } else {
        kept.push(t);
      }
    }
    section.texts = kept;
  }
  return { dropped, warnings };
}

/**
 * Re-space tight vertical stacks of texts. The OCR snap places each
 * line at its true baseline, but Tesseract's boxes for small stacked
 * lines overlap vertically, and the SVG font's glyphs are taller than
 * the original's compact display font — so a stack's lines land
 * closer than the rendered glyphs allow (live: the stat card's 'Up
 * to / 50 Million / Workforce / Opportunities' pile onto each other,
 * and the summary's first two lines interleave). A stack is a run of
 * texts in one section with the same anchor, the same x (within 60px
 * for centred lines, 10px for left-aligned ones), and baselines
 * < 25px apart — a card's lines, a sidebar label's lines, or a
 * paragraph's lines (a stack's lines may differ in size — a card's
 * value line is bigger than its label lines). A stack whose
 * smallest gap is below 1.05x its largest size is re-spaced evenly
 * at 1.05x that size from its first baseline — but only when the
 * re-spaced stack still fits inside the section bbox and the canvas,
 * shifting the whole stack up if needed so its bottom sits at the
 * section bottom (the summary's 6 lines move up ~50px to fit; a
 * stack taller than its section is left alone). The sidebar's labels
 * already exceed their target gap, so they are untouched. Mutates the
 * layout. Returns { respaced, moved, warnings }.
 */
export function respaceTightStacks(layout, opts = {}) {
  const canvasHeight = opts.canvasHeight || 1024;
  const warnings = [];
  let respaced = 0;
  let moved = 0;
  for (const section of layout.sections || []) {
    const bb = section.bbox || {};
    const sectionTop = toFiniteNumber(bb.y) || 0;
    const hasSection = Number.isFinite(toFiniteNumber(bb.h)) && (toFiniteNumber(bb.h) || 0) > 0;
    const items = (section.texts || [])
      .map((t, index) => ({ t, index }))
      .map(({ t, index }) => ({
        index,
        anchor: t.anchor || 'start',
        x: toFiniteNumber(t.x) || 0,
        y: toFiniteNumber(t.y) || 0,
        size: toFiniteNumber(t.size) || 12,
      }))
      .sort((a, b) => a.y - b.y);
    const groups = [];
    for (const m of items) {
      // Cluster by column first: a section's stacks are interleaved
      // in y (every card's lines sit at similar heights), so the
      // previous line in y-order usually belongs to a different
      // stack. A text joins the group with the same anchor, the same
      // column (x within 60px centred, 10px left-aligned), the same
      // size, and a baseline < 25px below the group's last line.
      const g = groups.find((gg) => {
        const last = gg.members[gg.members.length - 1];
        const xTol = m.anchor === 'middle' ? 60 : 10;
        // Same anchor and same column, baseline < 25px below the
        // group's last line. Sizes inside a stack differ (a card's
        // value line is bigger than its label lines), so size is
        // not a grouping key.
        return (
          gg.anchor === m.anchor &&
          Math.abs(m.x - gg.x) <= xTol &&
          m.y - last.y < 25
        );
      });
      if (g) {
        g.members.push(m);
      } else {
        groups.push({ anchor: m.anchor, x: m.x, members: [m] });
      }
    }
    for (const g of groups) {
      if (g.members.length < 2) continue;
      const maxSize = Math.max(...g.members.map((m) => m.size));
      const target = 1.05 * maxSize;
      let minGap = Infinity;
      for (let i = 1; i < g.members.length; i++) minGap = Math.min(minGap, g.members[i].y - g.members[i - 1].y);
      if (minGap >= target) continue;
      const totalHeight = target * (g.members.length - 1) + g.members[g.members.length - 1].size * 1.13;
      // Section texts are LOCAL coords, so the limits are local too:
      // the stack must end before bbox.h (the section's bottom edge),
      // never past the canvas bottom.
      const bottomLimit = hasSection
        ? Math.min(toFiniteNumber(bb.h) || 0, canvasHeight - sectionTop)
        : canvasHeight;
      const topLimit = 0;
      // Anchor at the first baseline; shift the whole stack up if
      // its bottom would cross the section bottom (the summary's
      // lines move up as a block so the paragraph fits).
      let first = g.members[0].y;
      if (first + totalHeight > bottomLimit) first = bottomLimit - totalHeight;
      if (first < topLimit) continue;
      for (let i = 0; i < g.members.length; i++) {
        const m = g.members[i];
        const ny = Math.round((first + target * i) * 10) / 10;
        if (Math.abs(ny - m.y) >= 0.5) {
          section.texts[m.index] = { ...section.texts[m.index], y: ny };
          moved++;
        }
      }
      respaced++;
      warnings.push(`Section "${section.name}": re-spaced a ${g.members.length}-line stack (min gap ${minGap.toFixed(1)}px -> ${target.toFixed(1)}px).`);
    }
  }
  return { respaced, moved, warnings };
}

/**
 * Resolve remaining text-text overlaps after the snap, plus texts
 * extending past the canvas. One repair per step, re-measured each
 * time (bounded at 200 steps): exact duplicates at the same place are
 * dropped (keep the first); otherwise the LATER text is shrunk (down
 * to 60% of its original size), then nudged down past the overlap
 * when it stays on canvas and creates no new overlap, then dropped
 * as a last resort. Texts entirely outside the canvas are dropped
 * first. Texts extending past an edge are shrunk to fit, then shifted
 * inside. Never emits overlapping text silently — every drop/shrink
 * is recorded in warnings. Mutates the layout.
 * Returns { shrunk, nudged, dropped, warnings }.
 */
export function resolveLayoutOverlaps(layout) {
  const warnings = [];
  let shrunk = 0;
  let nudged = 0;
  let dropped = 0;
  const W = layout.width || 1536;
  const H = layout.height || 1024;
  const origSize = new Map();
  const collect = () => {
    const list = [];
    for (const section of layout.sections || []) {
      const bx = toFiniteNumber(section.bbox && section.bbox.x) || 0;
      const by = toFiniteNumber(section.bbox && section.bbox.y) || 0;
      (section.texts || []).forEach((t, index) => {
        if (!origSize.has(t)) origSize.set(t, toFiniteNumber(t.size) || 12);
        const b = estimateTextBox(t);
        list.push({ section, index, t, box: { x: b.x + bx, y: b.y + by, w: b.w, h: b.h } });
      });
    }
    return list;
  };
  const dropText = (entry, reason) => {
    const idx = entry.section.texts.indexOf(entry.t);
    if (idx === -1) return false;
    entry.section.texts.splice(idx, 1);
    warnings.push(`Section "${entry.section.name}": text "${String(entry.t.text).slice(0, 30)}" ${reason} and was dropped.`);
    dropped++;
    return true;
  };
  // Texts entirely outside the canvas can never render — drop first.
  for (const section of layout.sections || []) {
    const bx = toFiniteNumber(section.bbox && section.bbox.x) || 0;
    const by = toFiniteNumber(section.bbox && section.bbox.y) || 0;
    const kept = [];
    for (const t of section.texts || []) {
      const b = estimateTextBox(t);
      const g = { x: b.x + bx, y: b.y + by, w: b.w, h: b.h };
      if (g.x + g.w < 0 || g.y + g.h < 0 || g.x > W || g.y > H) {
        warnings.push(`Section "${section.name}": text "${String(t.text).slice(0, 30)}" is entirely outside the canvas and was dropped.`);
        dropped++;
      } else {
        kept.push(t);
      }
    }
    section.texts = kept;
  }
  // Exact duplicates at the same place render identically — drop the
  // later one. The overlap rule's containment clause excuses a box
  // that is >= 90% covered, so identical texts never reach the
  // overlap loop's dedupe branch; this pre-pass catches them
  // directly. Different places are safe (the reference legitimately
  // repeats 'Executive Overview' three times, at different spots).
  for (let d = 0; d < 200; d++) {
    const list = collect();
    let dup = null;
    for (let i = 0; i < list.length && !dup; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const na = normalizeOcrText(a.t.text).toLowerCase();
        const nb = normalizeOcrText(b.t.text).toLowerCase();
        if (!na || na !== nb) continue;
        const w = Math.min(a.box.x + a.box.w, b.box.x + b.box.w) - Math.max(a.box.x, b.box.x);
        const h = Math.min(a.box.y + a.box.h, b.box.y + b.box.h) - Math.max(a.box.y, b.box.y);
        if (w <= 0 || h <= 0) continue;
        const smaller = Math.min(a.box.w * a.box.h, b.box.w * b.box.h);
        if (w * h >= 0.9 * smaller) {
          dup = b;
          break;
        }
      }
    }
    if (!dup) break;
    dropText(dup, 'duplicates an identical text at the same place');
  }
  // Overlap resolution and canvas fitting run in rounds: fitting a
  // text inside the canvas can push it onto another text, so the
  // overlap pass runs again after each fit pass (at most 3 rounds).
  for (let round = 0; round < 3; round++) {
    const roundStart = { shrunk, nudged, dropped };
    for (let step = 0; step < 200; step++) {
      const list = collect();
      let pair = null;
      for (let i = 0; i < list.length && !pair; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const ov = textBoxesOverlap(list[i].box, list[j].box);
          if (ov.overlap) {
            pair = { a: list[i], b: list[j], ov };
            break;
          }
        }
      }
      if (!pair) break;
      const { a, b, ov } = pair;
      const normA = normalizeOcrText(a.t.text).toLowerCase();
      const normB = normalizeOcrText(b.t.text).toLowerCase();
      if (normA && normA === normB) {
        const smaller = Math.min(a.box.w * a.box.h, b.box.w * b.box.h);
        if (ov.area >= 0.9 * smaller) {
          dropText(b, 'duplicates an identical text at the same place');
          continue;
        }
      }
      // Narrow x-sliver (layout fix round 2): a is a wide text whose
      // right edge extends past b's left edge (a long summary line
      // reaching into the stat cards' x-band, a bullet reaching into
      // the outcome cards — the SVG font renders ~10–40% wider than
      // the JPG's compact font, so the model's lines overrun their
      // panel). Shrinking b cannot clear it — b is start-anchored, so
      // its left edge never moves — and shrinking b to the floor then
      // dropping it loses content (round 1 dropped 3 stat texts this
      // way). Narrow a instead, by exactly the factor that puts a's
      // right edge 2px left of b's left edge (only for a genuine
      // overrun: x-overlap < 80px, a wider than b, factor 0.7–0.98,
      // a above its 60% floor). A 2–30% shrink is imperceptible
      // beside dropping the text.
      const origA = origSize.get(a.t) || 12;
      const curA = toFiniteNumber(a.t.size) || 12;
      if (
        ov.w < 80 &&
        a.box.w > b.box.w &&
        a.box.x < b.box.x &&
        b.box.x < a.box.x + a.box.w &&
        curA > origA * 0.6 + 0.01
      ) {
        const factor = (b.box.x - a.box.x - 2) / a.box.w;
        if (factor >= 0.7 && factor <= 0.98) {
          a.t.size = Math.max(6, Math.round(curA * factor * 10) / 10);
          shrunk++;
          warnings.push(`Section "${a.section.name}": text "${String(a.t.text).slice(0, 30)}" narrowed to fit beside "${String(b.t.text).slice(0, 30)}".`);
          continue;
        }
      }
      const orig = origSize.get(b.t) || 12;
      const cur = toFiniteNumber(b.t.size) || 12;
      if (cur > orig * 0.6 + 0.01) {
        b.t.size = Math.max(6, Math.round(cur * 0.85 * 10) / 10);
        shrunk++;
        continue;
      }
      const overlapH = Math.min(a.box.y + a.box.h, b.box.y + b.box.h) - Math.max(a.box.y, b.box.y);
      const dy = overlapH + 4;
      const newBox = { ...b.box, y: b.box.y + dy };
      const collides = list.some((o) => o !== b && textBoxesOverlap(newBox, o.box).overlap);
      if (newBox.y + newBox.h <= H && !collides) {
        b.t.y = (toFiniteNumber(b.t.y) || 0) + dy;
        nudged++;
        continue;
      }
      dropText(b, 'overlaps another text and could not be fitted');
    }
    // Fit texts that extend past a canvas edge: shrink to fit, then shift inside.
    for (const section of layout.sections || []) {
      const bx = toFiniteNumber(section.bbox && section.bbox.x) || 0;
      const by = toFiniteNumber(section.bbox && section.bbox.y) || 0;
      for (const t of section.texts || []) {
        const orig = origSize.get(t) || toFiniteNumber(t.size) || 12;
        for (let attempt = 0; attempt < 4; attempt++) {
          const b = estimateTextBox(t);
          const g = { x: b.x + bx, y: b.y + by, w: b.w, h: b.h };
          const overR = g.x + g.w - W;
          const overB = g.y + g.h - H;
          const overL = -g.x;
          const overT = -g.y;
          if (overR <= 4 && overB <= 4 && overL <= 4 && overT <= 4) break;
          const cur = toFiniteNumber(t.size) || 12;
          const need = Math.max(overR > 4 ? (W - g.x) / Math.max(1, g.w) : 1, overB > 4 ? (H - g.y) / Math.max(1, g.h) : 1);
          if (cur * need >= orig * 0.6 && need < 1) {
            t.size = Math.max(6, Math.round(cur * need * 10) / 10);
            shrunk++;
            continue;
          }
          // Shift inside instead (keeps the size).
          if (overL > 4) t.x = (toFiniteNumber(t.x) || 0) + overL;
          if (overT > 4) t.y = (toFiniteNumber(t.y) || 0) + overT;
          if (overR > 4) t.x = (toFiniteNumber(t.x) || 0) - overR;
          if (overB > 4) t.y = (toFiniteNumber(t.y) || 0) - overB;
          nudged++;
          break;
        }
      }
    }
    if (shrunk === roundStart.shrunk && nudged === roundStart.nudged && dropped === roundStart.dropped) break;
  }
  return { shrunk, nudged, dropped, warnings };
}

/**
 * Repair a finished AI layout end to end (pure — no DOM, no network).
 * Steps, in order (layout fix round 2):
 *   0. rescale section text y-coords when opts.cropScales says the
 *      section was upscaled and the bulk trigger fires (the flow
 *      normally does this already; the proof path passes the scales).
 *   1. OCR positional snap (ocr.words) — moves texts to their true
 *      positions, including the numeric cross-check. Texts the snap
 *      moved are recorded (snappedKeys).
 *   1b. REFLOW stranded texts (replaces round 1's drop): a text below
 *      its section by > 50px with no OCR position gets a fallback
 *      position inside its section (column anchor / row alignment /
 *      band-top fit) instead of being deleted. Dropping is now the
 *      LAST resort, only for proven garbage/duplicates.
 *   1c. Restore a paragraph's dropped final line from OCR (the
 *      summary's 'global manufacturing hub.').
 *   1d. Separate merged labels in narrow sections (the sidebar's
 *      GLOBAL MARKETS / IMPLEMENTATION & ROADMAP). Runs HERE, before
 *      any step that removes texts: it reads the snap indices, and
 *      the garbage drop below shifts them (the dropped TECHNOLOGY
 *      line sits at index 9, so every sidebar label after it would
 *      read the wrong snapped status).
 *   2. OCR content reconciliation (ocr.lines) with the hardened gate.
 *   3. Drop garbage / page-number texts — BEFORE the photo resolve,
 *      so a page-number artifact ('0003') sitting on a photo cannot
 *      mark the photo as text-bearing.
 *   4. Resolve text-bearing photos: clamp into the section, mark for
 *      inpaint cleaning with mask boxes + a legible flat fill; the
 *      service inpaints them (banners fall back to flat rects).
 *   4b. Re-space tight centred stacks (stat cards) to the font's
 *      natural leading, when the re-spaced stack still fits.
 *   4c. Fix near-white / near-black texts with too little contrast
 *      against the background behind them (stat labels on misplaced
 *      card rects; black bottom-row texts on dark rects).
 *   5. Resolve remaining overlaps + fit texts to the canvas. A
 *      narrow x-sliver is fixed by narrowing the wide text, not by
 *      shrinking the overlapped text to its floor and dropping it.
 * ocr may be null (no OCR available): steps 1–1d are skipped, the
 * OCR-free repairs still run. The input layout is not mutated.
 * Returns { layout, warnings, stats, defects } where defects is the
 * post-repair detectLayoutDefects report.
 */
export function repairRebuildLayout(layout, ocr, opts = {}) {
  let repaired = JSON.parse(JSON.stringify(layout));
  const warnings = [];
  const stats = {
    rescaled: 0, snapped: 0, numberFixes: 0, reconciled: 0,
    strandedReflowed: 0, strandedClamped: 0, restoredLines: 0,
    photosToClean: 0, photosFlattened: 0, photosKept: 0,
    garbageDropped: 0, respaced: 0, labelsSeparated: 0, contrastFixed: 0,
    shrunk: 0, nudged: 0, dropped: 0,
    retention: { texts: { kept: 0, total: 0 }, photos: { kept: 0, total: 0 }, sections: { kept: 0, total: 0 } },
  };
  const origTexts = (layout.sections || []).reduce((n, s) => n + (s.texts || []).length, 0);
  const origPhotos = (layout.sections || []).reduce((n, s) => n + (s.photos || []).length, 0);
  const origSections = (layout.sections || []).length;
  const words = ocr && Array.isArray(ocr.words) ? ocr.words : [];
  const lines = ocr && Array.isArray(ocr.lines) ? ocr.lines : [];
  const snappedKeys = new Set();
  const snappedBySection = {};
  if (opts.cropScales) {
    for (const section of repaired.sections || []) {
      const scale = opts.cropScales[section.id];
      if (scale == null) continue;
      const r = maybeRescaleSectionCoords(section, section.bbox, scale);
      if (r.rescaled) {
        stats.rescaled++;
        warnings.push(`Section "${section.name}": ${r.reason}.`);
      }
    }
  }
  if (words.length) {
    for (const section of repaired.sections || []) {
      const { texts, snapped, numberFixes } = snapAiTextsToOcr(section.texts || [], words, section.bbox, {
        canvasWidth: repaired.width,
        canvasHeight: repaired.height,
      });
      section.texts = texts;
      snappedBySection[section.id] = snapped;
      stats.snapped += snapped.length;
      stats.numberFixes += numberFixes.length;
      for (const s of snapped) {
        snappedKeys.add(`${section.id}:${s.index}`);
        warnings.push(`Section "${section.name}": text "${String(s.from.text).slice(0, 30)}" moved from (${s.from.x},${s.from.y}) to (${s.to.x},${s.to.y}) from OCR.`);
      }
      for (const n of numberFixes) {
        snappedKeys.add(`${section.id}:${n.index}`);
        warnings.push(`Section "${section.name}": number "${n.from}" corrected to "${n.to}" from OCR.`);
      }
    }
  }
  // Reflow stranded texts (round 2 — replaces round 1's drop). Runs
  // with or without OCR: without OCR the x-ratio falls back to 1.0
  // and the anchors come from the kept texts alone. The snap indices
  // are still valid here (no text has been removed yet).
  {
    const st = reflowStrandedTexts(repaired, snappedKeys, { snappedBySection });
    stats.strandedReflowed = st.reflowed;
    stats.strandedClamped = st.clamped;
    warnings.push(...st.warnings);
  }
  if (words.length) {
    const rl = restoreTruncatedLines(repaired, words, { isPlausibleOcrWord });
    stats.restoredLines = rl.restored;
    warnings.push(...rl.warnings);
  }
  // Separate merged narrow labels BEFORE any removal step (see 1d
  // above — the snap indices go stale once the garbage drop removes
  // a text).
  {
    const sl = separateNarrowLabels(repaired, snappedKeys);
    stats.labelsSeparated = sl.separated;
    warnings.push(...sl.warnings);
  }
  if (lines.length) {
    const rec = applyOcrReconciliation(repaired, lines);
    repaired = rec.layout;
    stats.reconciled = rec.replacedCount;
    warnings.push(...rec.warnings);
  }
  // Garbage first: a page-number artifact ('0003') sitting on a photo
  // must not mark the photo as text-bearing — it is not live content.
  const gd = dropGarbageTexts(repaired);
  stats.garbageDropped = gd.dropped;
  warnings.push(...gd.warnings);
  const pd = resolveTextBearingPhotos(repaired, { ocrWords: words });
  stats.photosToClean = pd.marked;
  warnings.push(...pd.warnings);
  const rs = respaceTightStacks(repaired, { canvasHeight: repaired.height });
  stats.respaced = rs.respaced;
  warnings.push(...rs.warnings);
  // Fix near-white / near-black texts with too little contrast against
  // the background behind them (stat labels on misplaced card rects,
  // black bottom-row texts on dark rects). Runs after the respace,
  // when positions are final.
  {
    const fx = fixTextContrast(repaired);
    stats.contrastFixed = fx.fixed;
    warnings.push(...fx.warnings);
  }
  const rr = resolveLayoutOverlaps(repaired);
  stats.shrunk = rr.shrunk;
  stats.nudged = rr.nudged;
  stats.dropped = rr.dropped;
  warnings.push(...rr.warnings);
  const defects = detectLayoutDefects(repaired);
  // Content retention (round 2): a render that is "clean" because
  // content is gone is a FAIL. Counted at the end, against the
  // original layout — texts (restored lines count as kept content),
  // photos (marked-for-inpaint counts as kept; only a flattened
  // banner or a dropped text is lost), sections.
  const finalTexts = (repaired.sections || []).reduce((n, s) => n + (s.texts || []).length, 0);
  const finalPhotos = (repaired.sections || []).reduce((n, s) => n + (s.photos || []).length, 0);
  const finalSections = (repaired.sections || []).length;
  stats.photosKept = finalPhotos;
  stats.retention = {
    texts: { kept: finalTexts, total: origTexts },
    photos: { kept: finalPhotos, total: origPhotos },
    sections: { kept: finalSections, total: origSections },
  };
  warnings.unshift(
    `Content retained: ${finalTexts}/${origTexts} texts, ${finalPhotos}/${origPhotos} photos, ${finalSections}/${origSections} sections.`,
  );
  return { layout: repaired, warnings, stats, defects };
}

// ---------------------------------------------------------------------------
// SVG assembly — the §4.7 format contract
// ---------------------------------------------------------------------------

function shapeToSvg(shape) {
  const attrs = [];
  const num = (v) => fmtNum(v);
  if (shape.type === 'rect') {
    attrs.push(`x="${num(shape.x || 0)}"`, `y="${num(shape.y || 0)}"`, `width="${num(shape.w || 0)}"`, `height="${num(shape.h || 0)}"`);
    if (isFiniteNumber(shape.rx)) attrs.push(`rx="${num(shape.rx)}"`);
  } else if (shape.type === 'circle') {
    attrs.push(`cx="${num(shape.cx || 0)}"`, `cy="${num(shape.cy || 0)}"`, `r="${num(shape.r || 0)}"`);
  } else if (shape.type === 'ellipse') {
    attrs.push(`cx="${num(shape.cx || 0)}"`, `cy="${num(shape.cy || 0)}"`, `rx="${num(shape.rx || 0)}"`, `ry="${num(shape.ry || shape.rx || 0)}"`);
  } else if (shape.type === 'polygon') {
    if (!shape.points) return '';
    attrs.push(`points="${xmlEscape(shape.points, true)}"`);
  } else if (shape.type === 'path') {
    if (!shape.d) return '';
    attrs.push(`d="${xmlEscape(shape.d, true)}"`);
  } else {
    return '';
  }
  if (shape.fill) attrs.push(`fill="${xmlEscape(shape.fill, true)}"`);
  if (shape.stroke) attrs.push(`stroke="${xmlEscape(shape.stroke, true)}"`);
  if (isFiniteNumber(shape.strokeWidth)) attrs.push(`stroke-width="${num(shape.strokeWidth)}"`);
  if (isFiniteNumber(shape.opacity)) attrs.push(`opacity="${num(shape.opacity)}"`);
  return `<${shape.type} ${attrs.join(' ')}/>`;
}

/**
 * Assemble the rebuild SVG from a validated layout.
 * photoDataUrls: Map keyed `${sectionId}:${photoIndex}` -> data: URI.
 * Layers are Layer_NN_<SectionId> in analysis order (paint order);
 * children use section-local coordinates inside a translate group.
 */
export function assembleRebuildSvg(layout, photoDataUrls) {
  const { width, height, title, gradients, sections } = layout;
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" id="${xmlEscape(slugifyTitle(title), true)}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    `  <title>${xmlEscape(title, false)}</title>`,
  ];
  if ((gradients || []).length) {
    lines.push('  <defs>');
    for (const g of gradients) {
      if (g.type === 'radial') {
        lines.push(`    <radialGradient id="${xmlEscape(g.id, true)}" cx="${xmlEscape(g.cx, true)}" cy="${xmlEscape(g.cy, true)}" r="${xmlEscape(g.r, true)}">`);
      } else {
        lines.push(`    <linearGradient id="${xmlEscape(g.id, true)}" x1="${xmlEscape(g.x1, true)}" y1="${xmlEscape(g.y1, true)}" x2="${xmlEscape(g.x2, true)}" y2="${xmlEscape(g.y2, true)}">`);
      }
      for (const s of g.stops) {
        lines.push(`      <stop offset="${xmlEscape(s.offset, true)}" stop-color="${xmlEscape(s.color, true)}"/>`);
      }
      lines.push(g.type === 'radial' ? '    </radialGradient>' : '    </linearGradient>');
    }
    lines.push('  </defs>');
  }
  sections.forEach((section, si) => {
    const layerId = `Layer_${String(si + 1).padStart(2, '0')}_${section.id}`;
    lines.push(`  <g id="${xmlEscape(layerId, true)}">`);
    lines.push(`    <g transform="translate(${fmtNum(section.bbox.x)},${fmtNum(section.bbox.y)})">`);
    for (const shape of section.shapes || []) {
      const s = shapeToSvg(shape);
      if (s) lines.push(`      ${s}`);
    }
    (section.photos || []).forEach((photo, pi) => {
      const dataUrl = photoDataUrls ? photoDataUrls.get(`${section.id}:${pi}`) : null;
      if (!dataUrl) return;
      const slice = photo.format === 'jpeg' ? ' preserveAspectRatio="xMidYMid slice"' : '';
      lines.push(
        `      <image x="${fmtNum(photo.x)}" y="${fmtNum(photo.y)}" width="${fmtNum(photo.w)}" height="${fmtNum(photo.h)}" xlink:href="${dataUrl}"${slice}/>`,
      );
    });
    for (const t of section.texts || []) {
      const anchor = t.anchor && t.anchor !== 'start' ? ` text-anchor="${t.anchor}"` : '';
      const ls = isFiniteNumber(t.letterSpacing) ? ` letter-spacing="${fmtNum(t.letterSpacing)}"` : '';
      lines.push(
        `      <text x="${fmtNum(t.x)}" y="${fmtNum(t.y)}" font-family="Arial, Helvetica, sans-serif" font-size="${fmtNum(t.size)}" font-weight="${t.weight}" fill="${t.fill}"${anchor}${ls}>${xmlEscape(t.text, false)}</text>`,
      );
    }
    lines.push('    </g>');
    lines.push('  </g>');
  });
  lines.push('</svg>');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Review list + text correction (AI mode)
// ---------------------------------------------------------------------------

/** Flat text list for the correction UI: [{ sectionId, sectionName, index, text, hasDigit }]. */
export function layoutToReviewItems(layout) {
  const items = [];
  (layout.sections || []).forEach((section) => {
    (section.texts || []).forEach((t, index) => {
      items.push({
        sectionId: section.id,
        sectionName: section.name,
        index,
        text: t.text,
        hasDigit: /\d/.test(t.text),
      });
    });
  });
  return items;
}

/** Apply user corrections [{ sectionId, index, text }] to a layout (mutates a copy). */
export function applyTextCorrections(layout, corrections) {
  const next = JSON.parse(JSON.stringify(layout));
  for (const c of corrections || []) {
    const section = (next.sections || []).find((s) => s.id === c.sectionId);
    if (!section || !section.texts || !section.texts[c.index]) continue;
    if (typeof c.text === 'string' && c.text.trim() !== '') section.texts[c.index].text = c.text;
  }
  return next;
}

// ---------------------------------------------------------------------------
// Sectioned rebuild flow (orchestration; vision + cropping injected)
// ---------------------------------------------------------------------------

export class RebuildStoppedError extends Error {
  constructor() {
    super('Rebuild stopped.');
    this.name = 'RebuildStoppedError';
  }
}

/**
 * Run the sectioned AI rebuild.
 *
 * deps:
 *  - visionCall(prompt, imageBase64, mimeType, { maxTokens }) -> { text }
 *  - parseJson(text) -> object (throws on unparseable output)
 *  - getFullImage() -> { base64, mimeType } (whole source, resized)
 *  - getSectionImage(section) -> { base64, mimeType } (cropped section)
 *  - sourceWidth, sourceHeight (real image dims)
 *  - onProgress(stage, done, total, label) — stage: 'analysis' | 'section' | 'done'
 *  - isStopped() -> boolean (checked between calls)
 *
 * Returns { layout, warnings }.
 */
export async function rebuildDesignFlow(deps) {
  const { visionCall, parseJson, getFullImage, getSectionImage, sourceWidth, sourceHeight } = deps;
  const onProgress = deps.onProgress || (() => {});
  const isStopped = deps.isStopped || (() => false);
  const warnings = [];

  onProgress('analysis', 0, 1, 'Analysing the design…');
  const full = await getFullImage();
  // Analysis with ONE retry (live failure 2026-12-05): the first call
  // can return output that does not parse, or parses but has no usable
  // sections — either way the flow used to fail outright. A visionCall
  // THROW (providers/keys/network) is NOT retried here — it propagates
  // unchanged, because the provider path already retries internally.
  // Only parse/validation failures retry, once, with the stricter
  // prompt (buildAnalysisPrompt(true)).
  // Keep the BEST analysis attempt (offset-fix round 2026-12-06):
  // the old loop retried only when NO section survived, so a run that
  // kept 1 of 8 sections never retried — 7 sections were silently
  // lost (live check #4). A heavy loss (at least half the sections
  // dropped) now retries once with the stricter bbox prompt, and the
  // attempt with more surviving sections wins. A worse retry never
  // replaces a better first result — its section warnings are dropped
  // with it, so the review panel only ever describes the layout used.
  let layout = null;
  let layoutWarnings = [];
  let lastAnalysisError = null;
  let bestSections = -1;
  for (let attempt = 0; attempt < 2; attempt++) {
    const analysisRaw = await visionCall(
      buildAnalysisPrompt(attempt === 1),
      full.base64,
      full.mimeType,
      { maxTokens: AI_ANALYSIS_MAX_TOKENS },
    );
    let checked = null;
    try {
      const analysisParsed = parseJson(analysisRaw.text);
      checked = validateAnalysisLayout(analysisParsed, sourceWidth, sourceHeight);
    } catch (e) {
      lastAnalysisError = e;
    }
    if (checked && checked.layout) {
      const kept = checked.layout.sections.length;
      const dropped = checked.droppedSections || 0;
      const total = checked.totalSections || kept;
      const prevBest = bestSections;
      if (kept > bestSections) {
        layout = checked.layout;
        layoutWarnings = checked.warnings;
        bestSections = kept;
        lastAnalysisError = null;
      }
      if (attempt === 0) {
        if (dropped > 0 && kept <= total / 2) {
          warnings.push(`The first analysis lost ${dropped} of ${total} sections to invalid bboxes — retrying once with a stricter bbox prompt.`);
          continue;
        }
        break;
      }
      if (kept < prevBest) {
        warnings.push(`The retry returned fewer usable sections (${kept}) than the first analysis (${prevBest}) — keeping the first result.`);
      }
      break;
    }
    // No usable layout this attempt.
    if (checked) {
      lastAnalysisError = new Error(`Design analysis failed: ${checked.errors.join(' ')}`);
    }
    if (attempt === 0) {
      warnings.push('The first analysis response was unusable — retrying once with a stricter prompt.');
    } else if (layout) {
      warnings.push(`The retry returned no usable sections — keeping the first analysis result (${bestSections} section${bestSections === 1 ? '' : 's'}).`);
    }
  }
  if (!layout) {
    throw lastAnalysisError || new Error('Design analysis failed.');
  }
  warnings.push(...layoutWarnings);
  const gradientIds = layout.gradients.map((g) => g.id);

  // Per-section failure tolerance (reliability round 2026-12-06): one
  // bad section used to kill the whole run — live check #3 died on
  // Section "Background" returning unparsable output twice, and live
  // check #2 died the same way on "Sidebar Navigation". A section that
  // still fails after its strict retry is now SKIPPED with a warning
  // and the run completes with the remaining sections. Skipped sections
  // are removed from the layout so retention counts stay honest.
  // Background sections get a fill-only prompt (see
  // buildBackgroundPrompt): the full section schema is unanswerable
  // for a flat base colour.
  const skippedSections = [];
  for (let i = 0; i < layout.sections.length; i++) {
    if (isStopped()) throw new RebuildStoppedError();
    const section = layout.sections[i];
    onProgress('section', i, layout.sections.length, `Rebuilding “${section.name}” (${i + 1}/${layout.sections.length})…`);
    const isBg = isBackgroundSection(section, sourceWidth, sourceHeight);
    let sectionImage;
    try {
      sectionImage = await getSectionImage(section);
    } catch (e) {
      throw new Error(`Could not crop section "${section.name}": ${e.message}`);
    }
    // One strict retry on parse failure, same as the analysis call:
    // the first call can return prose/truncated JSON, the retry repeats
    // the contract in the strongest terms. A visionCall THROW
    // (providers/keys/network) is NOT retried — it propagates, as in
    // the analysis loop.
    let sectionParsed = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      let sectionRaw;
      try {
        sectionRaw = await visionCall(
          isBg
            ? buildBackgroundPrompt(section, layout.title, gradientIds, attempt === 1)
            : buildSectionPrompt(section, layout.title, gradientIds, attempt === 1),
          sectionImage.base64,
          sectionImage.mimeType,
          { maxTokens: AI_SECTION_MAX_TOKENS },
        );
      } catch (e) {
        throw new Error(`Section "${section.name}" failed: ${e.message}`);
      }
      try {
        sectionParsed = parseJson(sectionRaw.text);
        break;
      } catch (e) {
        // Unparsable — fall through to the strict retry, then the skip.
      }
      if (attempt === 0) {
        warnings.push(`Section "${section.name}" returned unusable output — retrying once with a stricter prompt.`);
      }
    }
    if (!sectionParsed) {
      warnings.push(
        `Section "${section.name}" returned unparsable output twice and was skipped. The rebuild continues without it.`,
      );
      skippedSections.push(section);
      continue;
    }
    const validated = isBg
      ? validateBackgroundSection(sectionParsed, gradientIds, section.bbox)
      : validateSectionLayout(sectionParsed, gradientIds);
    if (!validated.section) {
      warnings.push(
        `Section "${section.name}" failed validation and was skipped: ${validated.errors.join(' ')} The rebuild continues without it.`,
      );
      skippedSections.push(section);
      continue;
    }
    warnings.push(...(validated.warnings || []).map((w) => `${section.name}: ${w}`));
    // Layout round 2026-12-05: the section image is upscaled (see
    // getSectionImage), and the model reports y in the enlarged
    // pixels. getSectionImage may return the crop scale; when the bulk
    // of the section's texts sit outside the bbox and dividing by the
    // scale brings them inside, the coords are rescaled to the stated
    // size here (older mocks return no scale, which is a no-op).
    // Background sections have no texts, so there is nothing to rescale.
    if (!isBg) {
      const rescaled = maybeRescaleSectionCoords(validated.section, section.bbox, (sectionImage && sectionImage.scale) || 1);
      if (rescaled.rescaled) warnings.push(`${section.name}: ${rescaled.reason}.`);
    }
    section.shapes = validated.section.shapes;
    section.texts = validated.section.texts;
    section.photos = validated.section.photos;
  }
  if (skippedSections.length) {
    const skipped = new Set(skippedSections);
    layout.sections = layout.sections.filter((s) => !skipped.has(s));
    warnings.push(
      `Skipped ${skippedSections.length} section${skippedSections.length === 1 ? '' : 's'}: ${skippedSections.map((s) => `"${s.name}"`).join(', ')}.`,
    );
  }
  if (!layout.sections.length) {
    throw new Error(
      `All sections failed to rebuild (${skippedSections.map((s) => `"${s.name}"`).join(', ')}). Try again — the model may answer on a retry.`,
    );
  }

  onProgress('done', layout.sections.length, layout.sections.length, 'Rebuild complete.');
  return { layout, warnings };
}


