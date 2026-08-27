// metadata-backend.js — classic script, loaded by background.js via
// importScripts(). No ES modules, no bundler. Implements the same
// plumbing the site + the Image-to-Prompt extension use:
//
//   1. Deobfuscate the XOR-encoded provider keys the site stores in
//      localStorage `csvtree_api_keys_v2` (same salt as aiApi.js).
//   2. Provider catalogue mirroring src/services/aiApi.js PROVIDERS.
//   3. Transport for each callStyle (openai-compatible / gemini /
//      cloudflare / cohere / openrouter), routing proxied providers
//      (Cloudflare, NVIDIA) through the site's /api/ai-proxy.
//   4. A metadata prompt builder (title + description + keywords +
//      category JSON) and an auto-fallback generator that tries every
//      provider the user has a key for, in PROVIDERS order.
//
// All functions are exposed on `self.MDGBackend` so the service worker
// can call them without a bundler.

(() => {
  'use strict';

  const SITE_ORIGIN = 'https://csvtree.pro.bd';
  const PROXY_URL = `${SITE_ORIGIN}/api/ai-proxy`;
  const OBFUSCATION_SALT = 'csvtree-2026-key-store';

  // ------------------------------------------------------------------
  // Key deobfuscation (mirror of extension/src/lib/site-keys.js)
  // ------------------------------------------------------------------
  function deobfuscate(text) {
    if (!text) return '';
    try {
      const decoded = decodeURIComponent(escape(atob(text)));
      const out = [];
      for (let i = 0; i < decoded.length; i++) {
        out.push(
          String.fromCharCode(
            decoded.charCodeAt(i) ^ OBFUSCATION_SALT.charCodeAt(i % OBFUSCATION_SALT.length),
          ),
        );
      }
      return out.join('');
    } catch {
      return '';
    }
  }

  // `{ providerId: plaintextKey }` from either a JSON string or object.
  function parseApiKeysObject(store) {
    if (typeof store === 'string') {
      try { store = JSON.parse(store); } catch { return {}; }
    }
    if (!store || typeof store !== 'object') return {};
    const out = {};
    Object.entries(store).forEach(([providerId, list]) => {
      if (!Array.isArray(list) || list.length === 0) return;
      const active = list.find((k) => k && k.status === 'active') || list[0];
      if (!active || !active.value) return;
      const plaintext = deobfuscate(active.value);
      if (plaintext) out[providerId] = plaintext;
    });
    return out;
  }

  // ------------------------------------------------------------------
  // Provider catalogue (mirror of extension/src/lib/providers.js)
  // ------------------------------------------------------------------
  const PROVIDERS = [
    {
      id: 'cloudflare', name: 'Cloudflare Workers AI',
      model: 'Llama 4 Scout 17B (vision)', modelId: '@cf/meta/llama-4-scout-17b-16e-instruct',
      keyPrefix: '', keyHint: 'ACCOUNT_ID:API_TOKEN', free: true, featured: true,
      callStyle: 'cloudflare', proxied: true,
    },
    {
      id: 'groq', name: 'Groq', model: 'Llama 4 Scout (vision)',
      modelId: 'meta-llama/llama-4-scout-17b-16e-instruct',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions', keyPrefix: 'gsk_', free: true,
      callStyle: 'openai',
    },
    {
      id: 'gemini', name: 'Google Gemini', model: 'Gemini 2.5 Flash Lite',
      modelId: 'gemini-2.5-flash-lite', keyPrefix: 'AIza', free: true, callStyle: 'gemini',
    },
    {
      id: 'mistral', name: 'Mistral AI', model: 'Pixtral 12B', modelId: 'pixtral-12b-2409',
      endpoint: 'https://api.mistral.ai/v1/chat/completions', keyPrefix: '', free: true,
      callStyle: 'openai',
    },
    {
      id: 'openai', name: 'OpenAI', model: 'GPT-4o Mini', modelId: 'gpt-4o-mini',
      endpoint: 'https://api.openai.com/v1/chat/completions', keyPrefix: 'sk-', free: false,
      callStyle: 'openai',
    },
    {
      id: 'openrouter', name: 'OpenRouter', model: 'Llama 3.2 Vision (free)',
      modelId: 'meta-llama/llama-3.2-11b-vision-instruct:free',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions', keyPrefix: 'sk-or-', free: true,
      callStyle: 'openrouter',
    },
    {
      id: 'nvidia', name: 'NVIDIA NIM', model: 'Llama 3.2 90B Vision',
      modelId: 'meta/llama-3.2-90b-vision-instruct',
      endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', keyPrefix: 'nvapi-', free: true,
      callStyle: 'openai', proxied: true,
    },
    {
      id: 'github', name: 'GitHub Models', model: 'GPT-4o (vision)',
      modelId: 'openai/gpt-4o', endpoint: 'https://models.github.ai/inference/chat/completions',
      keyPrefix: 'ghp_', free: true, callStyle: 'openai',
    },
    {
      id: 'cohere', name: 'Cohere', model: 'Command-A Vision',
      modelId: 'command-a-vision-07-2025', endpoint: 'https://api.cohere.com/v2/chat',
      keyPrefix: '', free: true, callStyle: 'cohere',
    },
    {
      id: 'together', name: 'Together AI', model: 'Llama 3.2 11B Vision (free)',
      modelId: 'meta-llama/Llama-Vision-Free',
      endpoint: 'https://api.together.xyz/v1/chat/completions', keyPrefix: '', free: true,
      callStyle: 'openai',
    },
    {
      id: 'sambanova', name: 'SambaNova Cloud', model: 'Llama 3.2 90B Vision',
      modelId: 'Llama-3.2-90B-Vision-Instruct',
      endpoint: 'https://api.sambanova.ai/v1/chat/completions', keyPrefix: '', free: true,
      callStyle: 'openai',
    },
    {
      id: 'deepinfra', name: 'DeepInfra', model: 'Llama 3.2 90B Vision',
      modelId: 'meta-llama/Llama-3.2-90B-Vision-Instruct',
      endpoint: 'https://api.deepinfra.com/v1/openai/chat/completions', keyPrefix: '', free: false,
      callStyle: 'openai',
    },
    {
      id: 'cerebras', name: 'Cerebras', model: 'Llama 3.3 70B (text only)',
      modelId: 'llama-3.3-70b', endpoint: 'https://api.cerebras.ai/v1/chat/completions',
      keyPrefix: 'csk-', free: true, callStyle: 'openai', textOnly: true,
    },
  ];

  function getProvider(id) {
    return PROVIDERS.find((p) => p.id === id) || PROVIDERS.find((p) => p.id === 'groq') || PROVIDERS[0];
  }

  function getVisionProviders() {
    return PROVIDERS.filter((p) => !p.textOnly);
  }

  // ------------------------------------------------------------------
  // Transport (mirror of extension/src/lib/img2prompt.js)
  // ------------------------------------------------------------------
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
    if (!opts || !opts.proxy) return { url: endpoint, headers };
    return {
      url: PROXY_URL,
      headers: Object.assign({}, headers, { 'X-Proxy-Url': endpoint }),
    };
  }

  async function callOpenAICompatible(opts) {
    const { endpoint, headers, modelId, instruction, imageBase64, mimeType, proxy } = opts;
    const routed = withProxy(endpoint, headers || {}, { proxy: !!proxy });
    const body = {
      model: modelId,
      messages: [
        {
          role: 'user',
          content: imageBase64
            ? [
                { type: 'text', text: instruction },
                { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
              ]
            : instruction,
        },
      ],
      max_tokens: 1500,
      temperature: 0.7,
    };
    const res = await fetch(routed.url, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, routed.headers),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`[${res.status}] ${text.slice(0, 240) || res.statusText}`);
    }
    const data = await res.json();
    return normaliseContent(data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content);
  }

  async function callGemini(opts) {
    const { apiKey, modelId, instruction, imageBase64, mimeType } = opts;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      contents: [
        {
          role: 'user',
          parts: imageBase64
            ? [
                { text: instruction },
                { inline_data: { mime_type: mimeType || 'image/jpeg', data: imageBase64 } },
              ]
            : [{ text: instruction }],
        },
      ],
      generationConfig: { temperature: 0.7, maxOutputTokens: 1500 },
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
    const parts = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    return parts.map((p) => p.text || '').join('').trim();
  }

  async function callCloudflare(opts) {
    const { apiKey, modelId, instruction, imageBase64, mimeType } = opts;
    const sep = String(apiKey || '').indexOf(':');
    if (sep <= 0) throw new Error('Cloudflare key must be formatted as "ACCOUNT_ID:API_TOKEN".');
    const accountId = apiKey.slice(0, sep).trim();
    const token = apiKey.slice(sep + 1).trim();
    if (!accountId || !token) throw new Error('Cloudflare key must include both account id and token.');
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelId}`;
    const routed = withProxy(endpoint, { Authorization: `Bearer ${token}` }, { proxy: true });
    const res = await fetch(routed.url, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, routed.headers),
      body: JSON.stringify({
        messages: [
          {
            role: 'user',
            content: imageBase64
              ? [
                  { type: 'text', text: instruction },
                  { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
                ]
              : instruction,
          },
        ],
        max_tokens: 1500,
        temperature: 0.7,
      }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const cfErr = Array.isArray(errBody.errors) && errBody.errors.length
        ? errBody.errors.map((e) => e.message || String(e)).join('; ')
        : null;
      throw new Error(cfErr || errBody.error || errBody.message || `HTTP ${res.status}`);
    }
    const data = await res.json();
    if (data && data.success === false) {
      const cfErr = Array.isArray(data.errors) && data.errors.length
        ? data.errors.map((e) => e.message || String(e)).join('; ')
        : 'Cloudflare returned success: false.';
      throw new Error(cfErr);
    }
    const r = data && (data.result || data);
    let text = '';
    if (typeof r.response === 'string') text = r.response;
    else if (r.response && typeof r.response === 'object') text = normaliseContent(r.response);
    if (!text) text = normaliseContent(r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content);
    if (!text) text = normaliseContent(data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content);
    if (!text) throw new Error('Empty response from Cloudflare Workers AI.');
    return text;
  }

  async function callCohere(opts) {
    const { apiKey, modelId, instruction, imageBase64, mimeType, endpoint } = opts;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: modelId,
        messages: [
          {
            role: 'user',
            content: imageBase64
              ? [
                  { type: 'text', text: instruction },
                  { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
                ]
              : instruction,
          },
        ],
        max_tokens: 1500,
        temperature: 0.7,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`[${res.status}] ${text.slice(0, 240) || res.statusText}`);
    }
    const data = await res.json();
    const content = data && data.message && data.message.content;
    if (Array.isArray(content)) {
      return content.map((p) => (typeof p === 'string' ? p : (p && p.text) || '')).join('').trim();
    }
    return normaliseContent(content);
  }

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
            'HTTP-Referer': SITE_ORIGIN,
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

  // ------------------------------------------------------------------
  // Metadata prompt builder (mirror of the extension's platform-aware
  // metadata prompt so the output shape stays identical)
  // ------------------------------------------------------------------
  function buildMetadataPrompt({ platform, filename, formula }) {
    const isShutterstock = platform === 'shutterstock';
    const isDreamstime = platform === 'dreamstime';
    const dreamDefaultMaxKw = 80, dreamDefaultTitleMax = 130, dreamDefaultDescMax = 250;
    const maxKw = isDreamstime ? dreamDefaultMaxKw : isShutterstock ? 50 : 49;
    const defaultKwMax = isDreamstime ? dreamDefaultMaxKw : maxKw;
    const defaultTitleMax = isDreamstime ? dreamDefaultTitleMax : 150;
    const defaultDescMax = isDreamstime ? dreamDefaultDescMax : 250;
    const minKw = formula && formula.keyword_min_count ? Number(formula.keyword_min_count) : (isDreamstime ? 20 : 35);
    const maxKwUser = formula && formula.keyword_max_count ? Number(formula.keyword_max_count) : defaultKwMax;
    const kwMax = Math.max(minKw, Math.min(maxKwUser, maxKw));

    // Honor the user's formula bounds — Dreamstime defaults: title 130, desc 250, kw 80 (hard enforce, never exceed)
    const tMin = formula && formula.title_min_length ? Math.max(5, Number(formula.title_min_length)) : (isDreamstime ? 5 : 40);
    const tMax = formula && formula.title_max_length ? Math.min(260, Math.max(tMin, Number(formula.title_max_length))) : defaultTitleMax;
    const dMin = formula && formula.description_min_length ? Math.max(40, Number(formula.description_min_length)) : (isDreamstime ? 50 : 12);
    const dMax = formula && formula.description_max_length ? Math.min(1000, Math.max(dMin, Number(formula.description_max_length))) : defaultDescMax;
    const titleTarget = Math.round((tMin + tMax) / 2);
    const kwType = (formula && formula.keyword_type) || 'mixed';
    const separatorLabel = !formula || formula.keyword_separator === 'comma'
      ? 'comma-separated'
      : formula.keyword_separator === 'space'
      ? 'space-separated'
      : 'semicolon-separated';
    const kwShapeRule = kwType === 'single'
      ? 'Use ONLY single keywords (one word each), no multi-word phrases.'
      : kwType === 'longtail'
      ? 'Prefer long-tail keyword phrases (2-4 words each).'
      : 'Mix single keywords and short phrases.';

    const isAI = isDreamstime && !!(formula && formula.dreamstime_ai_generated);

    const categoryLine = isShutterstock
      ? '"category": <pick ONE Shutterstock Category 1 value from this exact list: 26=Abstract, 1=Animals/Wildlife, 11=Arts, 3=Backgrounds/Textures, 27=Beauty/Fashion, 2=Buildings/Landmarks, 4=Business/Finance, 31=Celebrities, 5=Editorial, 6=Education, 7=Food and Drink, 8=Healthcare/Medical, 10=Holidays, 21=Industrial, 22=Interiors, 12=Miscellaneous, 9=Nature, 25=Objects, 13=Parks/Outdoor, 14=People, 15=Religion, 17=Science, 18=Signs/Symbols, 16=Sports/Recreation, 0=Technology, 24=Transportation>'
      : isDreamstime
      ? '"categories": ["<up to 3 Dreamstime category names from: Abstract, Animals, Arts & Architecture, Business, Editorial, Holidays, IT & C, Illustrations & Clipart, Industries, Nature, Objects, People, Technology, Travel, Web Design Graphics>"]'
      : '"category": <number 1-21: 1=Animals, 2=Buildings, 3=Business, 4=Drinks, 5=Environment, 6=States of Mind, 7=Food, 8=Graphic Resources, 9=Hobbies, 10=Industry, 11=Landscape, 12=Lifestyle, 13=People, 14=Plants, 15=Culture, 16=Science, 17=Social Issues, 18=Sports, 19=Technology, 20=Transport, 21=Travel>';

    const requiresDesc = formula && formula.always_description
      ? true
      : ['stocksaver', 'dreamstime', 'shutterstock'].includes(platform);
    const descLine = requiresDesc
      ? `\n  "description": "<${dMin}-${dMax} chars. MUST start with a DIFFERENT word than the title. 2-3 sentences about artistic style, commercial use case, visual details (colors, lighting, texture, mood, composition). NEVER repeat any word from the title.>",`
      : '';

    const jsonFormat = `{
  "title": "<${tMin}-${tMax} chars, starting with main subject name>",${descLine}
  "keywords": "<EXACTLY ${minKw} to ${kwMax} keywords, ${separatorLabel}. You MUST generate at least ${minKw} keywords. Count them.>",
  ${categoryLine}
}`;

    const shutterstockKeywordRule = isShutterstock
      ? `\nSHUTTERSTOCK KEYWORD RULES:\n- Follow Shutterstock docs: 7-50 precise keywords, no keyword spam.\n- Prefer UNIQUE single words or compound terms. Avoid repeating the same root word in different phrases.\n- Do NOT output singular/plural duplicates or close variants like texture/textured, stroke/strokes, splatter/splatters.\n- Avoid unrelated concepts, links, trademarks, brand names, punctuation, hashtags, and quotes.`
      : '';

    const dreamstimeRule = isDreamstime
      ? `\nDREAMSTIME CONTRIBUTOR RULES (STRICT — violations cause rejection):\n- Title: ${tMin}-${tMax} chars (enforced). Start with the main subject noun, then add descriptors. NO ALL CAPS. MUST be ${tMin}-${tMax} characters.\n- Description: ${dMin}-${dMax} chars. CRITICAL: The description MUST contain ZERO words from the title and be ${dMin}-${dMax} characters. Start with a completely different word. If the title says "golden retriever in a park", the description must NOT contain "golden", "retriever", or "park". Instead describe: artistic technique, lighting quality, color palette, commercial use case, emotional mood, background texture, composition style.\n  * Example: title="Golden retriever in a park" → description="A high-resolution photograph featuring warm natural lighting with soft bokeh background. Ideal for pet care marketing, veterinary clinics, and lifestyle branding. The composition uses a shallow depth of field with vibrant green tones and golden hour warmth."\n  * The description must add NEW information only — style, use case, colors, mood, technique.\n  * NEVER begin the description with the same word as the title. Length MUST be ${dMin}-${dMax} chars.\n  * Write 2-3 complete sentences, not fragments.\n- Write everything in English. Never use ALL CAPS anywhere.\n- Do not mention model releases unless recognizable people are actually shown.\n- Do not add watermarks, copyright text, or logo references.\n- Keywords: EXACTLY ${minKw}-${kwMax} distinct relevant terms, no near-duplicate spam. Mix specific and broad terms. Count them — you MUST output between ${minKw} and ${kwMax}.${isAI ? '\n- This image IS AI-generated: finish the description with exactly "This is AI-generated." as its last sentence, and include "Illustrations & Clipart" in the categories array.' : ''}`
      : '';

const titleRule = `TITLE (${tMin}-${tMax} characters, aim for ~${titleTarget}):
- MUST START with the EXACT SUBJECT NOUN (the object itself), NOT colors or descriptors
- WRONG starters to ALWAYS AVOID: "Black...", "Red...", "Blue...", "Collection of...", "Set of...", "Hand-drawn...", "Vector illustration of...", "Silhouette of...", "Beautiful...", "Simple..."
- Start with the real visible subject noun first, then add color/style/features
- Do NOT copy sample subjects from these instructions; describe only this image`;

    let p = `You write stock photo metadata like a professional contributor.

ANALYZE THE IMAGE and describe what you see:
- Identify the MAIN SUBJECT NOUN (product, object, person, scene, or elements in a set/collection)
- Note style, colors, features, textures
- Consider the type: photo, illustration, vector, icon, set, collection, bundle, etc.

${titleRule}

KEYWORDS (MUST be ${minKw} to ${kwMax} keywords - this is critical, count them):
- Start with specific descriptors (subject, action, material, texture)
- Then broader terms (category, mood, style, use case)
- Then related concepts and synonyms
- ${kwShapeRule}
- You MUST output at least ${minKw} keywords. If you have fewer, add more related terms.
${shutterstockKeywordRule}
${dreamstimeRule}

Return ONLY this JSON:
${jsonFormat}

Filename hint: ${filename}`;

    if (formula) {
      const bits = [];
      if (formula.title_custom_instructions) bits.push(`Title instructions: ${formula.title_custom_instructions}`);
      if (formula.description_custom_instructions) bits.push(`Description instructions: ${formula.description_custom_instructions}`);
      if (formula.keywords_custom_instructions) bits.push(`Keyword instructions: ${formula.keywords_custom_instructions}`);
      if (formula.description_rules) bits.push(`Description rules: ${formula.description_rules}`);
      if (formula.custom_prompt_instructions) bits.push(`Final overrides: ${formula.custom_prompt_instructions}`);
      // workbench-synced fields (same like image-to-prompt extension)
      if (formula._wb_prefix) bits.push(`Title must start with prefix "${formula._wb_prefix}"`);
      if (formula._wb_suffix) bits.push(`Title must end with suffix "${formula._wb_suffix}"`);
      if (formula._wb_descPrefix) bits.push(`Description must start with "${formula._wb_descPrefix}"`);
      if (formula._wb_descSuffix) bits.push(`Description must end with "${formula._wb_descSuffix}"`);
      if (formula._wb_negativeTitle) bits.push(`Do NOT use these words in title: ${formula._wb_negativeTitle}`);
      if (formula._wb_negativeKeywords) bits.push(`Do NOT use these keywords: ${formula._wb_negativeKeywords}`);
      if (formula._wb_prohibited) bits.push(`Prohibited words (never use): ${formula._wb_prohibited}`);
      if (formula._wb_whiteBg) bits.push(`Prefer white background style`);
      if (formula._wb_camera) bits.push(`Include camera parameters style`);
      if (formula._wb_transparent) bits.push(`Transparent background style`);
      if (formula._wb_negativePrompt) bits.push(`Negative prompt words to avoid: ${formula._wb_negativePrompt}`);
      if (bits.length) p += `\n\nUSER FORMULA OVERRIDES (follow these exactly):\n- ${bits.join('\n- ')}`;
    }
    return p;
  }

  // Robust JSON extraction from a model's reply.
  function extractJsonFromText(text) {
    const t = String(text || '').trim();
    if (!t) return null;
    const codeBlockMatch = t.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
      const inner = codeBlockMatch[1].trim();
      const jsonMatch = inner.match(/\{[\s\S]*\}/);
      if (jsonMatch) return jsonMatch[0];
    }
    const directMatch = t.match(/\{[\s\S]*\}/);
    if (directMatch) return directMatch[0];
    return null;
  }

  // Extract a JSON array (e.g. the ADDITIONAL-keywords reply) from a
  // model's text even when it wraps it in prose/fences.
  function extractJsonArrayText(raw) {
    if (!raw) return null;
    const t = String(raw).trim();
    const m = t.match(/\[[\s\S]*?\]/);
    if (!m) return null;
    try {
      const parsed = JSON.parse(m[0]);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  // Strip whatever wrapping a vision LLM puts around a single-line title
  // reply (quotes, "Title:" prefix, code fences). Mirror of the site's
  // extractTitleText.
  function extractTitleText(raw) {
    if (!raw) return '';
    let text = String(raw).trim();
    const fence = text.match(/^```(?:json|text)?\s*\n?([\s\S]*?)\n?```$/i);
    if (fence) text = fence[1].trim();
    if (text.startsWith('{')) {
      try {
        const obj = JSON.parse(text);
        if (typeof obj.title === 'string' && obj.title.trim()) return obj.title.trim();
      } catch {
        const m = text.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
        if (m) return m[1].replace(/\\(["\\])/g, '$1').trim();
      }
    }
    const firstLine = text.split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '';
    return firstLine
      .replace(/^["'`*]+|["'`*]+$/g, '')
      .replace(/^(?:title|new title|rewritten title)\s*[:-]\s*/i, '')
      .trim();
  }

  // ------------------------------------------------------------------
  // Auto-fallback orchestration
  // ------------------------------------------------------------------
  function buildAttemptPlan(keys) {
    if (!keys || typeof keys !== 'object') return [];
    return getVisionProviders()
      .filter((p) => typeof keys[p.id] === 'string' && keys[p.id].length > 0)
      .map((p) => ({ providerId: p.id, providerName: p.name, apiKey: keys[p.id] }));
  }

  /**
   * Generate metadata with cross-provider auto-fallback.
   * @returns {Promise<{title: string, description?: string, keywords: string, category: number, provider: string}>}
   */
  async function generateMetadataWithFallback({ keys, imageBase64, mimeType, platform, filename, formula }) {
    const plan = buildAttemptPlan(keys);
    if (!plan.length) {
      throw new Error('No API keys synced. Open csvtree.pro.bd → Settings → API Keys and add at least one provider (Groq\'s free tier is the easiest). The extension auto-falls back through every key you save.');
    }

    const instruction = buildMetadataPrompt({ platform, filename, formula });
    const errors = [];

    for (let i = 0; i < plan.length; i++) {
      const { providerId, providerName, apiKey } = plan[i];
      const provider = getProvider(providerId);
      try {
        const raw = await callOneProvider(provider, apiKey, instruction, imageBase64, mimeType);
        const jsonStr = extractJsonFromText(raw);
        if (!jsonStr) {
          errors.push({ providerId, message: 'no JSON in response' });
          continue;
        }
        const parsed = JSON.parse(jsonStr);
        let title = String(parsed.title || '').trim();
        let keywords = String(parsed.keywords || '').trim();
        let description = String(parsed.description || '').trim();
        if (!title || !keywords) {
          errors.push({ providerId, message: 'incomplete metadata (missing title/keywords)' });
          continue;
        }

        // Title undershoot retry — respect user's Title min (from workbenchSettings/extension settings)
        const tMinEnforce = formula && formula.title_min_length ? Math.max(20, Number(formula.title_min_length)) : 110;
        const tMaxEnforce = formula && formula.title_max_length ? Math.min(260, Math.max(tMinEnforce, Number(formula.title_max_length))) : 150;
        const dMinEnforce = formula && formula.description_min_length ? Math.max(40, Number(formula.description_min_length)) : 150;
        const dMaxEnforce = formula && formula.description_max_length ? Math.min(1000, Math.max(dMinEnforce, Number(formula.description_max_length))) : 250;
        if (title.length < tMinEnforce) {
          const target = Math.round((tMinEnforce + tMaxEnforce)/2);
          const extendTitle = `The microstock title below is too short (${title.length} chars, need ${tMinEnforce}-${tMaxEnforce}). Rewrite it so the new title is ${tMinEnforce}-${tMaxEnforce} characters (aim for ~${target}). Keep the same subject and stay accurate to this image — add concrete descriptors (material, colour, mood, setting, style, composition) instead of padding with filler or repeating words.\n\nCurrent title (${title.length} chars):\n${title}\n\nOUTPUT RULES:\n- Return ONLY the new title as plain text, no quotes, no JSON, no markdown.\n- Do NOT prepend "Title:", a label, or code fences.`;
          try {
            const retryRaw = await callOneProvider(provider, apiKey, extendTitle, imageBase64, mimeType);
            const longer = extractTitleText(retryRaw);
            if (longer && longer.length > title.length) title = longer;
          } catch {
            // Keep the original short title rather than failing.
          }
        }
        if (title.length < Math.max(20, tMinEnforce - 10)) {
          errors.push({ providerId, message: 'title too short even after extending' });
          continue;
        }
        // Hard enforce max (truncate at word boundary)
        if (title.length > tMaxEnforce) {
          const cut = title.slice(0, tMaxEnforce);
          const sp = cut.lastIndexOf(' ');
          title = (sp > Math.floor(tMaxEnforce * 0.6) ? cut.slice(0, sp) : cut).trim();
        }
        if (description && (description.length < dMinEnforce || description.length > dMaxEnforce)) {
          if (description.length > dMaxEnforce) {
            const cut = description.slice(0, dMaxEnforce);
            const sp = cut.lastIndexOf(' ');
            description = (sp > Math.floor(dMaxEnforce * 0.6) ? cut.slice(0, sp) : cut).trim();
          }
          // if too short, keep as is — will be caught by Dreamstime validator but not hard-fail here
        }

        // Keyword-count undershoot: ask for ONLY the deficit and merge
        // deduped (mirror of the site's buildKeywordsExtendPrompt).
        const minKeywords = formula && formula.keyword_min_count ? Number(formula.keyword_min_count) : 35;
        let kwList = keywords.split(',').map(k => k.trim()).filter(Boolean);
        if (kwList.length < minKeywords) {
          const maxKw = Math.max(minKeywords, formula && formula.keyword_max_count ? Number(formula.keyword_max_count) : 49);
          const have = kwList.length;
          const ask = Math.min(maxKw - have, Math.max(minKeywords - have, Math.round((minKeywords + maxKw) / 2) - have));
          const extendKw = `The image already has these ${have} keywords:\n${kwList.map(k => `- ${k}`).join('\n')}\n\nReturn ${ask} ADDITIONAL keywords for the same image. Final total should land between ${minKeywords} and ${maxKw}.\n\nRULES:\n- Do NOT repeat any keyword already listed above (case-insensitive).\n- Keep keywords short (1-3 words each).\n- Return ONLY a JSON array of strings, no markdown, no prose.\nExample format: ["keyword one", "keyword two"]`;
          try {
            const retryRaw = await callOneProvider(provider, apiKey, extendKw, imageBase64, mimeType);
            const extraArr = extractJsonArrayText(retryRaw);
            if (extraArr && extraArr.length) {
              const seen = new Set(kwList.map(k => k.toLowerCase()));
              extraArr.forEach((k) => {
                const s = String(k).trim();
                if (!s) return;
                const low = s.toLowerCase();
                if (!seen.has(low) && kwList.length < maxKw) {
                  seen.add(low);
                  kwList.push(s);
                }
              });
              keywords = kwList.map(k => k.trim()).filter(Boolean).join(', ');
            }
          } catch {
            // Keep the original keyword list rather than failing.
          }
        }
        // Local fallback if still under minimum (provider second call failed or returned junk)
        if (kwList.length < minKeywords) {
          const poolRaw = `${title} ${description} ${filename}`.toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(w=>w.length>2);
          const uniqPool = poolRaw.filter((v,i,a)=>a.indexOf(v)===i);
          const generic = ['background','nature','design','art','concept','illustration','isolated','abstract','colorful','creative','modern','trendy','style','element','graphic','template','decorative','vibrant','pattern','texture','snow','winter','holiday','seasonal','celebration','card','greeting','festive','red','white','frost','crabapple','berries','branch'];
          const pool = [...uniqPool, ...generic];
          const seen2 = new Set(kwList.map(k=>k.toLowerCase()));
          for (const w of pool) {
            if (kwList.length >= minKeywords) break;
            const low = w.toLowerCase();
            if (!seen2.has(low) && w.length>2) { seen2.add(low); kwList.push(w); }
          }
          keywords = kwList.join(', ');
          console.log(`[MDG] Keyword fallback padded ${poolRaw.length} -> ${kwList.length}`);
        }
        // Enforce single-word mode (from workbench singleWordKw) — must be single words only
        const kwTypeEnforce = (formula && formula.keyword_type) || 'mixed';
        if (kwTypeEnforce === 'single') {
          const beforeFilter = kwList.length;
          kwList = kwList.filter(k => !String(k).trim().includes(' '));
          if (kwList.length < minKeywords) {
            // pad with single words only
            const singlePool = ['nature','snow','winter','holiday','festive','branch','berries','frost','red','white','pine','tree','cold','season','celebration','decor','botanical','flora','plant','bokeh','texture','background','isolated','art','design'];
            const seen3 = new Set(kwList.map(k=>k.toLowerCase()));
            for (const w of singlePool) {
              if (kwList.length >= minKeywords) break;
              if (!seen3.has(w.toLowerCase())) { seen3.add(w); kwList.push(w); }
            }
          }
          if (kwList.length !== beforeFilter) console.log(`[MDG] Single-word filter ${beforeFilter} -> ${kwList.length}`);
          keywords = kwList.join(', ');
        }

        const isDreamstime = platform === 'dreamstime';
        const isAI = isDreamstime && !!(formula && formula.dreamstime_ai_generated);

        // Description enforcement for Dreamstime: ensure it ends with "This is AI-generated."
        // when the AI toggle is on, respecting the 756 character ceiling.
        if (isDreamstime && description) {
          const aiNotice = 'This is AI-generated.';
          const needsNotice = isAI && !/this\s+is\s+ai[\s-]?generated\s*\.?\s*$/i.test(description);
          const tail = needsNotice ? ` ${aiNotice}` : '';
          const maxDesc = 756;
          if (description.length + tail.length > maxDesc) {
            const cut = description.slice(0, Math.max(0, maxDesc - tail.length));
            const sp = cut.lastIndexOf(' ');
            description = (sp > Math.floor(maxDesc * 0.6) ? cut.slice(0, sp) : cut).trim();
          }
          description = `${description}${tail}`.trim();
        }

        let categories = [];
        if (isDreamstime) {
          const rawCats = parsed.categories || [];
          if (Array.isArray(rawCats)) categories.push(...rawCats);
          if (isAI && !categories.includes('Illustrations & Clipart')) {
            categories.unshift('Illustrations & Clipart');
          }
          categories = categories.slice(0, 3);
        }

        const rawCategory = Number(parsed.category);
        const category = Number.isFinite(rawCategory) && rawCategory > 0 ? rawCategory : 3;
        const titleCase = formula && formula.title_case;
        let finalTitle = title.slice(0, 250);
        if (titleCase === 'lowercase') finalTitle = finalTitle.toLowerCase();
        else if (titleCase === 'sentence-case') finalTitle = finalTitle.charAt(0).toUpperCase() + finalTitle.slice(1).toLowerCase();
        else if (titleCase === 'title-case') finalTitle = finalTitle.replace(/\b[a-z]/g, (c) => c.toUpperCase());
        return {
          title: finalTitle,
          description,
          keywords,
          category,
          categories: isDreamstime ? categories : undefined,
          provider: providerName,
          attempts: i + 1,
          errors,
        };
      } catch (err) {
        errors.push({ providerId, message: err && err.message ? err.message : String(err) });
      }
    }

    const codes = errors.map((e) => (e.message || '').match(/^\[(\d{3})\]/)).filter(Boolean).map((m) => m[1]);
    const reason =
      codes.includes('401') || codes.includes('403')
        ? 'The saved API keys were rejected by the provider (401/403). Open csvtree.pro.bd → Settings → API Keys, remove any old/revoked keys, and save a valid key for the active provider.'
        : codes.includes('429')
        ? 'The provider is rate limited (429). Wait about a minute and try again.'
        : codes.length
        ? `The provider returned HTTP ${[...new Set(codes)].join('/')}.`
        : 'No provider returned usable output (possible network or account issue).';
    throw new Error(`All ${plan.length} provider attempt(s) failed. ${reason}`);
  }

  // ------------------------------------------------------------------
  // chrome.storage helpers (SW runs them; storage is per-extension)
  // ------------------------------------------------------------------
  function getLocal(keys) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(keys, (d) => resolve(d || {}));
      } catch { resolve({}); }
    });
  }

  function setLocal(patch) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set(patch, () => resolve());
      } catch { resolve(); }
    });
  }

  // Handle the `csvtree-site-keys-sync` message pushed by the site-bridge
  // content script: deobfuscate keys, store `keys`/`keysMeta`, and mirror
  // `userDoc` (credits, plan, email) + the admin's `extConfig` credit
  // policy into chrome.storage.local.
  async function handleSiteSync({ raw, workbenchRaw, meta, userDoc, extConfig }) {
    const parsed = parseApiKeysObject(raw);
    const providerIds = Object.keys(parsed);
    const data = await getLocal(['keys', 'keysMeta', 'userDoc']);
    // workbench settings sync (same like image-to-prompt extension)
    try {
      if (typeof workbenchRaw === 'string' && workbenchRaw) {
        const wb = JSON.parse(workbenchRaw);
        if (wb && typeof wb === 'object') await setLocal({ workbenchSettings: wb, workbenchSettingsRaw: workbenchRaw, workbenchSyncedAt: Date.now() });
      }
    } catch {}

    if (providerIds.length > 0) {
      const nextKeys = Object.assign({}, data.keys || {});
      const nextMeta = Object.assign({}, data.keysMeta || {});
      providerIds.forEach((pid) => {
        const value = parsed[pid];
        if (!value) return;
        nextKeys[pid] = value;
        nextMeta[pid] = { source: 'site', uid: (meta && meta.uid) || null, syncedAt: Date.now() };
      });
      await setLocal({ keys: nextKeys, keysMeta: nextMeta });
    }

    if (userDoc && userDoc.uid) {
      await setLocal({
        userDoc: {
          uid: userDoc.uid,
          email: userDoc.email || '',
          displayName: userDoc.displayName || '',
          photoURL: userDoc.photoURL || '',
          plan: userDoc.plan || 'free',
          credits: Number(userDoc.credits) || 0,
          creditsLifetime: Number(userDoc.creditsLifetime) || 0,
          creditsUsed: Number(userDoc.creditsUsed) || 0,
          generations: Number(userDoc.generations) || 0,
          blocked: !!userDoc.blocked,
          syncedAt: Date.now(),
        },
      });
    }

    if (extConfig && typeof extConfig === 'object') {
      await setLocal({
        extConfig: {
          chargeCredits: !!extConfig.chargeCredits,
          creditsPerGeneration: Math.max(0, Number(extConfig.creditsPerGeneration) || 0),
          syncedAt: Date.now(),
        },
      });
    }
  }

  // Ask any open csvtree.pro.bd tab to debit credits on the user's
  // Firestore doc (AuthContext dedupes by jobId).
  function debitCreditOnSite({ amount, reason, jobId }) {
    try {
      chrome.tabs.query(
        { url: ['https://csvtree.pro.bd/*', 'https://www.csvtree.pro.bd/*'] },
        (tabs) => {
          void chrome.runtime.lastError;
          (tabs || []).forEach((tab) => {
            if (tab.id == null) return;
            chrome.tabs.sendMessage(
              tab.id,
              { type: 'csvtree-extension-credit-debit', amount: Number(amount) || 1, reason: reason || 'extension-metadata', jobId: jobId || null },
              () => void chrome.runtime.lastError,
            );
          });
        },
      );
    } catch { /* nothing to do */ }
  }

  self.MDGBackend = {
    SITE_ORIGIN,
    PROXY_URL,
    PROVIDERS,
    deobfuscate,
    parseApiKeysObject,
    getProvider,
    buildAttemptPlan,
    buildMetadataPrompt,
    extractJsonFromText,
    generateMetadataWithFallback,
    handleSiteSync,
    debitCreditOnSite,
    getLocal,
    setLocal,
  };
})();
