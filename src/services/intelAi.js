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