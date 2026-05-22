// Port of the site's img2prompt provider pipeline (src/services/aiApi.js).
// Auto-fallback: every provider the user has a synced key for is tried
// in PROVIDERS order until one returns a usable prompt. A single failure
// never aborts the call — we always rotate to the next attempt, mirroring
// the site's generateMetadata behaviour.
//
// Proxied providers (Cloudflare, NVIDIA) route through the site's
// /api/ai-proxy serverless function because their upstream APIs don't
// send CORS headers that allow browser-direct calls. The extension's
// stable ID is on the proxy's allowlist.

import { PROVIDERS, getProvider, getVisionProviders, PROXY_URL } from './providers.js';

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

  s = s.replace(/^\s*(prompt|description|title|output|text)\s*[:\-]\s*/i, '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

// ---------------------------------------------------------------------------
// Provider transport
// ---------------------------------------------------------------------------

// Some vision providers (Cloudflare via /ai/run) return the assistant
// message content as an array of parts ({ type: 'text', text: '…' }) or
// as a parsed object when JSON output was requested. Stringify whatever
// shape we get back into something extractPromptText can parse.
function normaliseContent(content) {
  if (content == null) return '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (!part) return '';
        if (typeof part === 'string') return part;
        if (typeof part.text === 'string') return part.text;
        if (typeof part.content === 'string') return part.content;
        return '';
      })
      .join('');
  }
  if (content && typeof content === 'object') {
    if (typeof content.text === 'string') return content.text;
    if (typeof content.content === 'string') return content.content;
    try { return JSON.stringify(content); } catch { return ''; }
  }
  return '';
}

function withProxy(endpoint, headers, opts) {
  if (!opts?.proxy) return { url: endpoint, headers };
  return {
    url: PROXY_URL,
    headers: { ...headers, 'X-Proxy-Url': endpoint },
  };
}

async function callOpenAICompatible({ endpoint, headers, modelId, instruction, imageBase64, mimeType, proxy }) {
  const { url, headers: finalHeaders } = withProxy(endpoint, headers, { proxy });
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
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...finalHeaders },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`[${res.status}] ${text.slice(0, 240) || res.statusText}`);
  }
  const data = await res.json();
  return normaliseContent(data?.choices?.[0]?.message?.content);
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
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || '').join('').trim();
}

async function callCloudflare({ apiKey, modelId, instruction, imageBase64, mimeType }) {
  // The user provides the key as "ACCOUNT_ID:API_TOKEN" because the URL
  // requires the account id. Either order of identifier vs token would
  // require parsing — colon-separated is the simplest format that
  // doesn't collide with normal Cloudflare token character sets.
  const sep = apiKey.indexOf(':');
  if (sep <= 0) throw new Error('Cloudflare key must be formatted as "ACCOUNT_ID:API_TOKEN".');
  const accountId = apiKey.slice(0, sep).trim();
  const token = apiKey.slice(sep + 1).trim();
  if (!accountId || !token) throw new Error('Cloudflare key must include both account id and token.');

  // Use the native /ai/run/{model} endpoint — the OpenAI-compatible
  // /ai/v1/chat/completions endpoint silently drops image_url parts for
  // Llama 4 Scout vision.
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelId}`;
  const { url, headers: finalHeaders } = withProxy(
    endpoint,
    { Authorization: `Bearer ${token}` },
    { proxy: true },
  );
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...finalHeaders },
    body: JSON.stringify({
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
    }),
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const cfErr = Array.isArray(errBody.errors) && errBody.errors.length
      ? errBody.errors.map((e) => e.message || String(e)).join('; ')
      : null;
    throw new Error(cfErr || errBody.error?.message || errBody.message || `HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data && data.success === false) {
    const cfErr = Array.isArray(data.errors) && data.errors.length
      ? data.errors.map((e) => e.message || String(e)).join('; ')
      : 'Cloudflare returned success: false.';
    throw new Error(cfErr);
  }
  const r = data.result || data;
  let text = '';
  if (typeof r.response === 'string') text = r.response;
  else if (r.response && typeof r.response === 'object') text = normaliseContent(r.response);
  if (!text) text = normaliseContent(r.choices?.[0]?.message?.content);
  if (!text) text = normaliseContent(data.choices?.[0]?.message?.content);
  if (!text) throw new Error('Empty response from Cloudflare Workers AI.');
  return text;
}

async function callCohere({ apiKey, modelId, instruction, imageBase64, mimeType, endpoint }) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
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
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`[${res.status}] ${text.slice(0, 240) || res.statusText}`);
  }
  const data = await res.json();
  // Cohere v2 chat returns `message.content` as an array of parts.
  const content = data?.message?.content;
  if (Array.isArray(content)) {
    return content.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
  }
  return normaliseContent(content);
}

// ---------------------------------------------------------------------------
// Auto-fallback orchestration
// ---------------------------------------------------------------------------

async function callOneProvider(provider, apiKey, instruction, imageBase64, mimeType) {
  switch (provider.callStyle) {
    case 'gemini':
      return callGemini({ apiKey, modelId: provider.modelId, instruction, imageBase64, mimeType });
    case 'cloudflare':
      return callCloudflare({ apiKey, modelId: provider.modelId, instruction, imageBase64, mimeType });
    case 'cohere':
      return callCohere({ apiKey, modelId: provider.modelId, instruction, imageBase64, mimeType, endpoint: provider.endpoint });
    case 'openrouter':
      return callOpenAICompatible({
        endpoint: provider.endpoint,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://csvtree.pro.bd',
          'X-Title': 'CSV Tree (Chrome extension)',
        },
        modelId: provider.modelId,
        instruction,
        imageBase64,
        mimeType,
      });
    case 'openai':
    default:
      return callOpenAICompatible({
        endpoint: provider.endpoint,
        headers: { Authorization: `Bearer ${apiKey}` },
        modelId: provider.modelId,
        instruction,
        imageBase64,
        mimeType,
        proxy: !!provider.proxied,
      });
  }
}

/**
 * Build the attempt plan from the available keys map. Order matches
 * PROVIDERS order on the site, vision-only, excluding providers the
 * user has no key for. The first plan entry is the primary attempt;
 * everything after it is a fallback.
 *
 * @param {Record<string, string>} keys - { providerId: plaintext key }
 * @returns {{ providerId: string, providerName: string, apiKey: string }[]}
 */
export function buildAttemptPlan(keys) {
  if (!keys || typeof keys !== 'object') return [];
  return getVisionProviders()
    .filter((p) => typeof keys[p.id] === 'string' && keys[p.id].length > 0)
    .map((p) => ({ providerId: p.id, providerName: p.name, apiKey: keys[p.id] }));
}

/**
 * Generate an image-to-prompt with cross-provider auto-fallback. Tries
 * every provider the user has a synced key for, in PROVIDERS order.
 * A failure on any single provider rotates to the next; only when every
 * provider in the plan has failed do we throw.
 *
 * @returns {Promise<{ prompt: string, provider: string, attempts: number, errors: { providerId: string, message: string }[] }>}
 */
export async function generatePromptWithFallback({ keys, imageBase64, mimeType, opts = {}, onAttempt }) {
  const plan = buildAttemptPlan(keys);
  if (!plan.length) {
    throw new Error('No API keys synced. Add at least one provider on csvtree.pro.bd — Groq\'s free tier is the easiest to set up.');
  }
  if (!imageBase64) throw new Error('Image data is empty.');

  const instruction = buildImg2PromptInstruction(opts);
  const errors = [];
  for (let i = 0; i < plan.length; i++) {
    const { providerId, providerName, apiKey } = plan[i];
    const provider = getProvider(providerId);
    if (typeof onAttempt === 'function') {
      try { onAttempt({ providerId, providerName, attempt: i + 1, total: plan.length }); } catch {}
    }
    try {
      const raw = await callOneProvider(provider, apiKey, instruction, imageBase64, mimeType);
      const prompt = extractPromptText(raw);
      if (!prompt) throw new Error(`Empty response from ${providerName}.`);
      return { prompt, provider: providerId, attempts: i + 1, errors };
    } catch (err) {
      errors.push({ providerId, message: err?.message || String(err) });
      // Continue rotating — try the next provider.
    }
  }
  // Surface the most recent error so the user has something actionable
  // (rate limit, auth failure, etc.) instead of a generic message.
  const tried = errors.map((e) => `${e.providerId}: ${e.message}`).join(' | ');
  throw new Error(`All ${plan.length} synced provider(s) failed. ${tried}`);
}

/**
 * Legacy single-provider entrypoint, kept for any caller that still
 * passes an explicit provider + apiKey. New code should use
 * generatePromptWithFallback instead.
 */
export async function generatePrompt({ provider, apiKey, imageBase64, mimeType, opts = {} }) {
  if (!provider) throw new Error('No provider selected.');
  if (!apiKey) throw new Error(`No API key for ${provider.name}.`);
  if (!imageBase64) throw new Error('Image data is empty.');
  const instruction = buildImg2PromptInstruction(opts);
  const raw = await callOneProvider(provider, apiKey, instruction, imageBase64, mimeType);
  const prompt = extractPromptText(raw);
  if (!prompt) throw new Error(`Empty response from ${provider.name}.`);
  return { prompt, raw };
}
