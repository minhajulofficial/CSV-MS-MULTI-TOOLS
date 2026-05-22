// Subset of the site's PROVIDERS list, restricted to the ones that can
// be called directly from a Chrome extension (no Vercel proxy needed).
//
// Cloudflare / NVIDIA / GitHub Models / SambaNova are intentionally
// excluded for now — the site routes those through /api/proxy because
// they don't send permissive CORS headers. We'll add proxy support in
// a follow-up if anyone needs them in the extension.

export const PROVIDERS = [
  {
    id: 'groq',
    name: 'Groq',
    model: 'Llama 4 Scout (vision)',
    modelId: 'meta-llama/llama-4-scout-17b-16e-instruct',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    docsUrl: 'https://console.groq.com/keys',
    keyPrefix: 'gsk_',
    free: true,
    callStyle: 'openai',
    description: 'Fast Llama 4 vision on Groq LPU hardware. Sub-second responses.',
    freeLimit: '30 RPM · 14.4K req/day · 500K tokens/day',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    model: 'Gemini 2.0 Flash',
    modelId: 'gemini-2.0-flash-exp',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    keyPrefix: 'AIza',
    free: true,
    callStyle: 'gemini',
    description: 'Google\'s multimodal model. Strong image understanding.',
    freeLimit: '10 RPM · ~1000 req/day · per-project quota',
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    model: 'Pixtral 12B',
    modelId: 'pixtral-12b-2409',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    docsUrl: 'https://console.mistral.ai/api-keys/',
    keyPrefix: '',
    free: true,
    callStyle: 'openai',
    description: 'Mistral\'s open vision model. Lower free tier — best as a backup.',
    freeLimit: '10 RPM · low daily quota',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    model: 'GPT-4o Mini',
    modelId: 'gpt-4o-mini',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    docsUrl: 'https://platform.openai.com/api-keys',
    keyPrefix: 'sk-',
    free: false,
    callStyle: 'openai',
    description: 'GPT-4o Mini vision. Highest accuracy. Requires paid OpenAI billing.',
    freeLimit: 'Paid only · ~60 RPM',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    model: 'Llama 3.2 Vision (free)',
    modelId: 'meta-llama/llama-3.2-11b-vision-instruct:free',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    docsUrl: 'https://openrouter.ai/keys',
    keyPrefix: 'sk-or-',
    free: true,
    callStyle: 'openrouter',
    description: 'Single API key, access to 200+ models. Free tier limited but flexible.',
    freeLimit: '20 RPM · 50 req/day free',
  },
];

export function getProvider(id) {
  return PROVIDERS.find((p) => p.id === id) || PROVIDERS[0];
}

/**
 * Format the last 4 chars of a key behind asterisks. Used in the
 * settings UI so the user can confirm which key is saved without
 * pulling the raw value back into the DOM.
 */
export function maskKey(key) {
  if (!key) return '';
  if (key.length < 12) return `${key.slice(0, 2)}…`;
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}
