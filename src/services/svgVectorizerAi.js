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
export const AI_ANALYSIS_MAX_TOKENS = 2048;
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
    '- section ids are short PascalCase names (letters, digits, underscore only).',
  ];
  if (strict) {
    // Retry prompt (live failure 2026-12-05): the first analysis call
    // returned output the parser could not use, so the retry repeats
    // the contract in the strongest possible terms.
    lines.push(
      'STRICT: Reply with ONLY the raw JSON object. No markdown fences, no code block, no explanation, no text before or after the JSON. Keep the JSON compact.',
    );
  }
  return lines.join('\n');
}

export function buildSectionPrompt(section, title, gradientIds) {
  const grads = (gradientIds || []).length
    ? `Only these gradients exist (use fill "url(#id)" or a hex colour): ${gradientIds.join(', ')}.`
    : 'There are no gradients in this design — use hex fills only.';
  return [
    `You are a senior graphic designer rebuilding one section of "${title}".`,
    `Rebuild ONLY the section "${section.name}". The image is the cropped section: local coordinates, origin at the section's top-left, size ${section.bbox.w}x${section.bbox.h} px.`,
    'Return ONLY a JSON object, no other text, no markdown fences. Exact shape:',
    '{"shapes": [{"type": "rect", "x": 0, "y": 0, "w": 100, "h": 50, "rx": 4, "fill": "#FFFFFF", "stroke": "#E5B94C", "strokeWidth": 2}],',
    ' "texts": [{"x": 100, "y": 50, "size": 24, "weight": "bold", "fill": "#0B1F44", "anchor": "middle", "text": "Executive Overview"}],',
    ' "photos": [{"x": 10, "y": 10, "w": 200, "h": 120, "format": "jpeg"}]}',
    'Rules:',
    '- shapes: type is rect, circle, ellipse, polygon or path. Keep the count small — only the shapes that define the section.',
    `- ${grads}`,
    '- texts: one object per visible text line. Copy the text EXACTLY, numbers included. x/y are the text position in local pixels, size in px, weight is normal, bold or 900, fill is a hex colour, anchor is start (default) or middle for centred text.',
    '- photos: rectangular photo regions only — give the local bbox and format jpeg (or png when the photo needs transparency). Do NOT describe photo content; the photo is cropped from the source image.',
    '- omit any array that is empty.',
  ].join('\n');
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

function validHex(color) {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color);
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
    return { layout: null, errors: ['Analysis result is not a JSON object.'], warnings };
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
    return { layout: null, errors, warnings };
  }
  if (obj.sections.length > AI_MAX_SECTIONS) {
    warnings.push(`Analysis returned ${obj.sections.length} sections; only the first ${AI_MAX_SECTIONS} are rebuilt.`);
  }
  const sections = [];
  const seenIds = new Set();
  for (const s of obj.sections.slice(0, AI_MAX_SECTIONS)) {
    if (!s || !s.bbox) continue;
    const b = s.bbox;
    if (![b.x, b.y, b.w, b.h].every(isFiniteNumber) || b.w < 4 || b.h < 4) {
      warnings.push(`Section "${s.name || s.id || '?'}" has an invalid bbox and was skipped.`);
      continue;
    }
    let id = sanitizeId(s.id || s.name, `Section_${sections.length + 1}`);
    if (seenIds.has(id)) id = `${id}_${sections.length + 1}`;
    seenIds.add(id);
    sections.push({
      id,
      name: String(s.name || id),
      bbox: {
        x: Math.max(0, Math.round(b.x)),
        y: Math.max(0, Math.round(b.y)),
        w: Math.min(Math.round(b.w), width - Math.max(0, Math.round(b.x))),
        h: Math.min(Math.round(b.h), height - Math.max(0, Math.round(b.y))),
      },
      shapes: [],
      texts: [],
      photos: [],
    });
  }
  if (!sections.length) {
    errors.push('No usable sections in the analysis result.');
    return { layout: null, errors, warnings };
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
      for (const k of nums) if (isFiniteNumber(s[k])) shape[k] = s[k];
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
      if (!isFiniteNumber(t.x) || !isFiniteNumber(t.y) || !isFiniteNumber(t.size)) {
        warnings.push(`Text "${String(t.text).slice(0, 30)}" is missing position/size and was skipped.`);
        continue;
      }
      let weight = TEXT_WEIGHTS.has(String(t.weight)) ? String(t.weight) : 'normal';
      if (weight === '700') weight = 'bold';
      if (weight === '400') weight = 'normal';
      texts.push({
        x: t.x,
        y: t.y,
        size: Math.max(6, Math.min(200, t.size)),
        weight,
        fill: validHex(t.fill) ? t.fill.toUpperCase() : '#111111',
        anchor: t.anchor === 'middle' || t.anchor === 'end' ? t.anchor : 'start',
        text: t.text,
        letterSpacing: isFiniteNumber(t.letterSpacing) ? t.letterSpacing : null,
      });
    }
  }
  const photos = [];
  if (Array.isArray(obj.photos)) {
    for (const p of obj.photos) {
      if (!p || ![p.x, p.y, p.w, p.h].every(isFiniteNumber) || p.w < 4 || p.h < 4) continue;
      photos.push({
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        format: p.format === 'png' ? 'png' : 'jpeg',
      });
    }
  }
  return { section: { shapes, texts, photos }, errors, warnings };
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
  let layout = null;
  let lastAnalysisError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const analysisRaw = await visionCall(
      buildAnalysisPrompt(attempt === 1),
      full.base64,
      full.mimeType,
      { maxTokens: AI_ANALYSIS_MAX_TOKENS },
    );
    try {
      const analysisParsed = parseJson(analysisRaw.text);
      const checked = validateAnalysisLayout(analysisParsed, sourceWidth, sourceHeight);
      if (checked.layout) {
        layout = checked.layout;
        warnings.push(...checked.warnings);
        lastAnalysisError = null;
        break;
      }
      lastAnalysisError = new Error(`Design analysis failed: ${checked.errors.join(' ')}`);
    } catch (e) {
      lastAnalysisError = e;
    }
    if (attempt === 0) {
      warnings.push('The first analysis response was unusable — retrying once with a stricter prompt.');
    }
  }
  if (!layout) {
    throw lastAnalysisError || new Error('Design analysis failed.');
  }
  const gradientIds = layout.gradients.map((g) => g.id);

  for (let i = 0; i < layout.sections.length; i++) {
    if (isStopped()) throw new RebuildStoppedError();
    const section = layout.sections[i];
    onProgress('section', i, layout.sections.length, `Rebuilding “${section.name}” (${i + 1}/${layout.sections.length})…`);
    let sectionImage;
    try {
      sectionImage = await getSectionImage(section);
    } catch (e) {
      throw new Error(`Could not crop section "${section.name}": ${e.message}`);
    }
    let sectionRaw;
    try {
      sectionRaw = await visionCall(
        buildSectionPrompt(section, layout.title, gradientIds),
        sectionImage.base64,
        sectionImage.mimeType,
        { maxTokens: AI_SECTION_MAX_TOKENS },
      );
    } catch (e) {
      throw new Error(`Section "${section.name}" failed: ${e.message}`);
    }
    let sectionParsed;
    try {
      sectionParsed = parseJson(sectionRaw.text);
    } catch (e) {
      throw new Error(`Section "${section.name}" returned unparsable output.`);
    }
    const validated = validateSectionLayout(sectionParsed, gradientIds);
    if (!validated.section) {
      throw new Error(`Section "${section.name}" failed: ${validated.errors.join(' ')}`);
    }
    warnings.push(...validated.warnings.map((w) => `${section.name}: ${w}`));
    section.shapes = validated.section.shapes;
    section.texts = validated.section.texts;
    section.photos = validated.section.photos;
  }

  onProgress('done', layout.sections.length, layout.sections.length, 'Rebuild complete.');
  return { layout, warnings };
}
