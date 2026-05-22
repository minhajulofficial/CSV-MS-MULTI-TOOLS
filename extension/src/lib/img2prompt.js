// Port of the site's img2prompt provider pipeline (src/services/aiApi.js).
// Kept deliberately small — only the img2prompt mode, only the five
// providers that work without a Vercel proxy.
//
// Inputs:
//   imageBase64  — image bytes as base64 (no data: prefix), produced by
//                  image-fetch.js
//   mimeType     — image/jpeg | image/png | image/webp …
//   provider     — provider object from providers.js
//   apiKey       — plaintext key as the user typed it (no obfuscation
//                  on the extension side; chrome.storage.local is
//                  already partitioned per extension)
//   opts         — { min, max, whiteBackground, cameraParameters,
//                    negativePromptWords }
//
// Returns: { prompt: string, raw: <provider response> }
// Throws: Error with a human-readable message on any non-2xx response.

import { getProvider } from './providers';

export function buildImg2PromptInstruction(opts = {}) {
  const min = Math.max(40, Number(opts.min) || 600);
  const max = Math.max(min + 20, Number(opts.max) || 1200);
  const target = Math.round((min + max) / 2);

  let p = `Analyze this image and write a single creative text-to-image prompt that could recreate it. Be specific about subjects, composition, lighting, style and mood.

LENGTH REQUIREMENT (STRICT):
- The prompt MUST be at least ${min} characters long.
- The prompt MUST be at most ${max} characters long.
- Aim for around ${target} characters. Count characters carefully.
- If the natural description is short, add concrete sensory details (texture, palette, lens, light direction, mood) until you reach at least ${min} characters — do NOT pad with filler or repeat sentences.

IMPORTANT OUTPUT RULES:
- Return ONLY the prompt as plain text.
- Do NOT wrap it in JSON, an object, or quotes.
- Do NOT include keys like "prompt", "negative_prompt", "style", "aspect_ratio".
- Do NOT use markdown code fences.
- Do NOT prepend a label, preface or explanation.`;

  if (opts.whiteBackground) p += '\nNote: scene is on a clean white background.';
  if (opts.cameraParameters) p += '\nInclude camera parameters (lens, aperture, shutter speed) if appropriate.';
  if (opts.negativePromptWords) p += `\nAvoid these words: ${opts.negativePromptWords}.`;
  return p;
}

/**
 * Strip the JSON / markdown wrappers that vision LLMs love to add even
 * when explicitly told not to. Mirrors the site's extractImg2PromptText.
 */
export function extractPromptText(raw) {
  if (!raw) return '';
  let s = String(raw).trim();

  // Strip ```…``` fences (with or without language hint).
  s = s.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/i, '').trim();

  // Try JSON parse first — if the model returned { "prompt": "…" } we
  // extract the field. Otherwise fall through.
  if (s.startsWith('{') && s.endsWith('}')) {
    try {
      const parsed = JSON.parse(s);
      if (typeof parsed === 'string') return parsed.trim();
      if (parsed && typeof parsed === 'object') {
        const candidate = parsed.prompt || parsed.text || parsed.description || parsed.output;
        if (typeof candidate === 'string') return candidate.trim();
      }
    } catch {
      // Not JSON, fall through.
    }
  }

  // Strip leading "prompt:" / "Prompt:" / "description:" labels.
  s = s.replace(/^\s*(prompt|description|title|output|text)\s*[:\-]\s*/i, '').trim();
  // Strip leading & trailing quotes if the whole thing is wrapped.
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

// ---------------------------------------------------------------------------
// Provider call functions — all return the raw assistant text content,
// which is then passed through extractPromptText.
// ---------------------------------------------------------------------------

async function callOpenAICompatible({ endpoint, headers, modelId, instruction, imageBase64, mimeType }) {
  const body = {
    model: modelId,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: instruction },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
        ],
      },
    ],
    max_tokens: 1024,
    temperature: 0.6,
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`[${res.status}] ${text.slice(0, 240) || res.statusText}`);
  }
  const data = await res.json();
  return data?.choices?.[0]?.message?.content || '';
}

async function callGemini({ apiKey, modelId, instruction, imageBase64, mimeType }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: instruction },
          { inline_data: { mime_type: mimeType, data: imageBase64 } },
        ],
      },
    ],
    generationConfig: { temperature: 0.6, maxOutputTokens: 1024 },
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`[${res.status}] ${text.slice(0, 240) || res.statusText}`);
  }
  const data = await res.json();
  // Gemini returns parts; concatenate any text parts.
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || '').join('').trim();
}

export async function generatePrompt({ provider, apiKey, imageBase64, mimeType, opts = {} }) {
  if (!provider) throw new Error('No provider selected.');
  if (!apiKey) throw new Error(`No API key for ${provider.name}.`);
  if (!imageBase64) throw new Error('Image data is empty.');
  const instruction = buildImg2PromptInstruction(opts);
  const p = provider || getProvider('groq');
  let raw = '';

  if (p.callStyle === 'gemini') {
    raw = await callGemini({ apiKey, modelId: p.modelId, instruction, imageBase64, mimeType });
  } else if (p.callStyle === 'openrouter') {
    raw = await callOpenAICompatible({
      endpoint: p.endpoint,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://csvtree.pro.bd',
        'X-Title': 'CSV Tree (Chrome extension)',
      },
      modelId: p.modelId,
      instruction,
      imageBase64,
      mimeType,
    });
  } else {
    // OpenAI-compatible: Groq, Mistral, OpenAI.
    raw = await callOpenAICompatible({
      endpoint: p.endpoint,
      headers: { Authorization: `Bearer ${apiKey}` },
      modelId: p.modelId,
      instruction,
      imageBase64,
      mimeType,
    });
  }

  const prompt = extractPromptText(raw);
  if (!prompt) throw new Error('Empty response from provider.');
  return { prompt, raw };
}
