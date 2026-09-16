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

export function getProviderEndpoint(provider, customUrl) {
  if (customUrl) return customUrl;
  return PROVIDER_ENDPOINTS[provider] || PROVIDER_ENDPOINTS.openai;
}

export async function sendChatMessage({ messages, config }) {
  const { apiKey, provider, model, systemInstruction, maxMessages = 20 } = config;
  if (!apiKey) throw new Error('API key not configured. Ask admin to add one in Settings → Chatbot.');

  const endpoint = getProviderEndpoint(provider, config.apiEndpoint);
  const trimmed = messages.slice(-(maxMessages + 1));

  const body = {
    model: model || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemInstruction || 'You are a helpful assistant.' },
      ...trimmed,
    ],
    temperature: 0.7,
    max_tokens: 1024,
  };

  const headers = { 'Content-Type': 'application/json' };
  if (provider === 'gemini') {
    headers['Authorization'] = `Bearer ${apiKey}`;
  } else {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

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
