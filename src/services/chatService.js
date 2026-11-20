// Client-side AI chat service. Calls OpenAI-compatible chat completions
// API directly from the browser using the admin-configured API key.
// Provider-agnostic: works with OpenAI, Groq, Mistral, etc.

const PROVIDER_ENDPOINTS = {
  openai: 'https://api.openai.com/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  mistral: 'https://api.mistral.ai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
};

export const PROVIDER_MODELS = {
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o3-mini'],
  // All four previous Groq models are retired (llama-3.1-8b-instant and
  // llama-3.3-70b-versatile shut 2026-08-16; mixtral decommissioned
  // 2025-03-20; gemma2-9b-it retired). Groq's official replacements.
  groq: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
  mistral: ['mistral-small-latest', 'mistral-medium-latest', 'open-mistral-nemo', 'codestral-latest'],
  openrouter: ['google/gemma-4-26b-a4b-it:free', 'meta-llama/llama-4-scout:free', 'mistralai/mistral-small-3.1-24b-instruct:free'],
  // gemini-2.0-flash retired 2026-06-01; 2.5 models route to 3.x from
  // 2026-12-01. Ids verified 2026-11-20 against Google's model pages.
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-pro'],
};

export function getDefaultModel(provider) {
  return PROVIDER_MODELS[provider]?.[0] || 'gpt-4o-mini';
}

export function getProviderEndpoint(provider, customUrl) {
  if (customUrl) return customUrl;
  return PROVIDER_ENDPOINTS[provider] || PROVIDER_ENDPOINTS.openai;
}

export async function sendChatMessage({ messages, config }) {
  const { apiKey, provider, model, systemInstruction, maxMessages = 20 } = config;
  if (!apiKey) throw new Error('API key not configured. Ask admin to add one in Settings → Chatbot.');

  const endpoint = getProviderEndpoint(provider, config.apiEndpoint);
  const trimmed = messages.slice(-(maxMessages + 1));
  const resolvedModel = model || getDefaultModel(provider);

  const body = {
    model: resolvedModel,
    messages: [
      { role: 'system', content: systemInstruction || 'You are a helpful assistant.' },
      ...trimmed,
    ],
    temperature: 0.7,
    max_tokens: 1024,
  };

  const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(`AI request failed (${res.status}): ${err.slice(0, 200)}`);
  }

  const data = await res.json();
  const reply = data.choices?.[0]?.message?.content;
  if (!reply) throw new Error('Empty response from AI.');
  return reply;
}
