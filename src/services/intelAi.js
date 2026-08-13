// Microstock Intelligence - AI service layer (Phase 4/5).
// Thin wrapper over aiApi's provider/key/fallback machinery:
//   - analyzeImage():  vision analysis of an uploaded image (label: AI Insight)
//   - askMarketAnalyst(): text analysis with structured JSON (label: AI Insight)
// Structured research data is fed IN and structured JSON comes OUT; the
// labels stay separated (data vs inference) in the views.

import { compressImage, runVisionAi } from './aiApi';

// 1x1 transparent PNG used for text-only calls on providers whose image
// content block cannot be omitted. The prompt tells the model to ignore it.
const PLACEHOLDER_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Failed to read image.'));
    reader.readAsDataURL(blob);
  });
}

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

const IMAGE_ANALYSIS_INSTRUCTION = `You are an image analyst for a microstock contributor toolkit.
Analyze the attached image and return STRICT JSON only (no markdown, no prose):
{
  "subject": "main subject in one sentence",
  "composition": "composition note",
  "style": "style label",
  "colors": ["3-6 dominant colors"],
  "objects": ["detected objects"],
  "concept": "the underlying concept the image communicates",
  "visualCategory": "one of: photo, vector, illustration, 3d, video-frame, icon, pattern, background",
  "possibleStockCategories": ["2-4 likely stock library categories"],
  "similarConcepts": ["2-4 similar concept ideas a buyer might also search"],
  "commercialUses": ["2-4 realistic commercial use cases"],
  "keywords": ["8-12 stock-style keywords (singular nouns, no brand names)"]
}
Be concrete and honest. If the image is not commercially usable as stock, add "notCommerciallyUsable": true with a short "reason".`;

/**
 * Vision-analyze an uploaded image. Returns the parsed analysis plus
 * provider metadata. Every conclusion is labelled AI Insight in the UI.
 * @param {File} file
 * @param {object} [callbacks] onFallback
 */
export async function analyzeImage(file, callbacks = {}) {
  const compressed = await compressImage(file);
  const imageBase64 = await blobToBase64(compressed.blob);
  const { text, provider, fallback } = await runVisionAi(
    IMAGE_ANALYSIS_INSTRUCTION,
    imageBase64,
    compressed.mimeType,
    callbacks,
  );
  const parsed = parseJsonStrict(text);
  const analysis = {
    subject: parsed.subject || '',
    composition: parsed.composition || '',
    style: parsed.style || '',
    colors: Array.isArray(parsed.colors) ? parsed.colors : [],
    objects: Array.isArray(parsed.objects) ? parsed.objects : [],
    concept: parsed.concept || '',
    visualCategory: parsed.visualCategory || 'photo',
    possibleStockCategories: Array.isArray(parsed.possibleStockCategories) ? parsed.possibleStockCategories : [],
    similarConcepts: Array.isArray(parsed.similarConcepts) ? parsed.similarConcepts : [],
    commercialUses: Array.isArray(parsed.commercialUses) ? parsed.commercialUses : [],
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
    notCommerciallyUsable: !!parsed.notCommerciallyUsable,
    reason: parsed.reason || '',
  };
  return {
    analysis,
    provider,
    fallback,
    compressed: { originalSize: compressed.originalSize, compressedSize: compressed.compressedSize, mimeType: compressed.mimeType },
    dataType: 'ai_insight',
  };
}

function analystInstruction(researchContext, question) {
  return `You are an AI Market Analyst inside a microstock research toolkit.
RESEARCH CONTEXT (labelled data - trust this over your own guessing):
${researchContext || 'No prior research attached.'}

The APP separates DATA (labelled) from AI INFERENCE (your reasoning). Answer the contributor's question:
"${question}"

Return STRICT JSON only:
{
  "answer": "direct answer, 3-6 sentences",
  "dataDriven": ["2-4 key points that come STRAIGHT from the research context"],
  "inferences": ["2-4 clearly-reasoned AI judgments (start with 'Inference:')"],
  "recommendations": ["2-4 concrete next actions for a stock contributor"],
  "avoid": ["1-3 things to skip or common mistakes"]
}
Do not invent download numbers. Do not claim affiliation with Adobe or any marketplace. If the question is outside research data, say so in answer and keep inferences clearly reasoned.`;
}

/**
 * Text-only structured analysis chat. Uses a 1x1 transparent PNG so the
 * call rides the same provider plumbing; the prompt says to ignore it.
 * @param {string} question
 * @param {string} [researchContext]
 * @param {object} [callbacks] onFallback
 */
export async function askMarketAnalyst(question, researchContext = '', callbacks = {}) {
  const instruction = analystInstruction(researchContext, question);
  const { text, provider, fallback } = await runVisionAi(
    instruction,
    PLACEHOLDER_PNG_B64,
    'image/png',
    callbacks,
  );
  return {
    ...parseJsonStrict(text),
    provider,
    fallback,
    dataType: 'ai_insight',
  };
}

function ideasInstruction(nicheName, gapContext, count) {
  return `You are a content strategist for microstock contributors focused on the niche "${nicheName}".
CURATED GAP CONTEXT (labelled data - build on it):
${gapContext || 'No curated gaps attached.'}

Generate ${count} concrete, sellable content ideas for this niche. Prioritise the gaps; avoid generic cliches.

Return STRICT JSON only:
{
  "ideas": [
    {
      "title": "short sellable title",
      "angle": "what makes it different from existing supply",
      "style": "production style (photo-real / flat vector / editorial...)",
      "orientation": "landscape | portrait | square | multi",
      "keywords": ["6-8 stock-style keywords"]
    }
  ]
}
Do not mention real client or marketplace names. Be concrete about the scene.`;
}

/**
 * AI content-idea expansion for a niche (Phase 6). Based on curated gap
 * context; ideas are AI Insight, the gaps are curated DATA.
 */
export async function generateContentIdeas(nicheName, gapContext, count = 6, callbacks = {}) {
  const { text, provider, fallback } = await runVisionAi(
    ideasInstruction(nicheName, gapContext, count),
    PLACEHOLDER_PNG_B64,
    'image/png',
    callbacks,
  );
  const parsed = parseJsonStrict(text);
  const raw = Array.isArray(parsed.ideas) ? parsed.ideas : [];
  return {
    ideas: raw.slice(0, count).map((i) => ({
      title: i.title || 'Untitled idea',
      angle: i.angle || '',
      style: i.style || '',
      orientation: i.orientation || 'landscape',
      keywords: Array.isArray(i.keywords) ? i.keywords : [],
    })),
    provider,
    fallback,
    dataType: 'ai_insight',
  };
}

function promptInstruction(spec) {
  return `You are a prompt engineer for an AI image generator (stock-legal output only, no trademarked characters).
Input spec:
${spec}

Write a professional generation prompt and supporting fields. Return STRICT JSON only:
{
  "prompt": "full detailed prompt, 60-120 words, scene + subject + lighting + style + camera",
  "negativePrompt": "common failure words to exclude",
  "ratio": "one of: 1:1 | 16:9 | 4:5 | 9:16"
}
Keep the prompt non-branded and commercially safe.`;
}

/**
 * AI polish of an image-generation prompt (Phase 6). The template part is
 * the UI's job (Computed); this only improves wording (AI Insight).
 */
export async function generateAiPrompt(spec, callbacks = {}) {
  const { text, provider, fallback } = await runVisionAi(
    promptInstruction(spec),
    PLACEHOLDER_PNG_B64,
    'image/png',
    callbacks,
  );
  const parsed = parseJsonStrict(text);
  return {
    prompt: parsed.prompt || '',
    negativePrompt: parsed.negativePrompt || '',
    ratio: parsed.ratio || '1:1',
    provider,
    fallback,
    dataType: 'ai_insight',
  };
}

function metadataInstruction(context) {
  return `You are a metadata specialist for microstock contributors.
ASSET CONTEXT:
${context}

Write one production-ready metadata set. Return STRICT JSON only:
{
  "title": "searchable title, max 60 chars, no jargony filler",
  "description": "1-3 sentences describing exactly what is in the image, honest",
  "keywords": ["12-20 singular stock-style keywords, no brand names, no competitor names"]
}
Titles and keywords should target how buyers search. Do not add marketplace claims.`;
}

/**
 * AI metadata generation for a single asset (Phase 7). The template
 * route in the view is Computed; this pass is AI Insight.
 */
export async function generateAssetMetadata(context, callbacks = {}) {
  const { text, provider, fallback } = await runVisionAi(
    metadataInstruction(context),
    PLACEHOLDER_PNG_B64,
    'image/png',
    callbacks,
  );
  const parsed = parseJsonStrict(text);
  return {
    title: parsed.title || '',
    description: parsed.description || '',
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
    provider,
    fallback,
    dataType: 'ai_insight',
  };
}