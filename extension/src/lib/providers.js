// Provider catalogue for the extension. Mirrors src/services/aiApi.js
// PROVIDERS on the site exactly so the same key the user adds on
// csvtree.pro.bd works in the extension without translation.
//
// `proxied` providers (Cloudflare, NVIDIA) don't send CORS headers, so
// browser-direct calls fail. The extension routes those through the
// site's /api/ai-proxy serverless function. The proxy's allowlist
// includes the extension's stable ID so third-party extensions can't
// reuse it.
//
// `textOnly` providers (Cerebras) can't accept images and are excluded
// from the img2prompt rotation. They're kept here only so a future
// metadata-generator mode can pick them up.
// NOTE: Anthropic Claude is site-only for now — img2prompt.js dispatches
// on `callStyle` and has no Messages-API ('anthropic') handler yet, so
// it is deliberately NOT in this catalogue until that branch is added.

// Public site URL — used as the base for the AI proxy and to point
// users at csvtree.pro.bd from the side panel.
export const SITE_ORIGIN = 'https://csvtree.pro.bd';
export const PROXY_URL = `${SITE_ORIGIN}/api/ai-proxy`;

export const PROVIDERS = [
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    model: 'Llama 4 Scout 17B (vision)',
    modelId: '@cf/meta/llama-4-scout-17b-16e-instruct',
    docsUrl: 'https://dash.cloudflare.com/profile/api-tokens',
    keyPrefix: '',
    keyHint: 'ACCOUNT_ID:API_TOKEN',
    free: true,
    featured: true,
    callStyle: 'cloudflare',
    proxied: true,
    description: 'Llama 4 Vision on Cloudflare\'s edge. Routes through the site proxy. Paste as ACCOUNT_ID:API_TOKEN.',
    freeLimit: '10K neurons/day (~2K vision gens/day) · 60 RPM',
  },
  {
    id: 'groq',
    name: 'Groq',
    model: 'Qwen 3.8 27B (vision)',
    modelId: 'qwen/qwen3.8-27b',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    docsUrl: 'https://console.groq.com/keys',
    keyPrefix: 'gsk_',
    free: true,
    callStyle: 'openai',
    description: 'Fast Qwen 3.8 vision on Groq LPU hardware. Sub-second responses. (llama-4-scout was shut down on Groq 2026-07-17; qwen3.6-27b shut 2026-09-14.)',
    freeLimit: '30 RPM · 1000 req/day · 131K context',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    model: 'Gemini 3.5 Flash Lite',
    modelId: 'gemini-3.5-flash-lite',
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
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    model: 'Llama 4 Scout 17B (vision)',
    modelId: 'meta/llama-4-scout-17b-16e-instruct',
    endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    docsUrl: 'https://build.nvidia.com/explore/discover',
    keyPrefix: 'nvapi-',
    free: true,
    callStyle: 'openai',
    proxied: true,
    description: 'Llama 3.2 90B Vision on NVIDIA hosted infra. Routes through the site proxy.',
    freeLimit: '40 RPM · generous daily quota',
  },
  {
    id: 'cohere',
    name: 'Cohere',
    model: 'Command-A Vision',
    modelId: 'command-a-vision-07-2025',
    endpoint: 'https://api.cohere.com/v2/chat',
    docsUrl: 'https://dashboard.cohere.com/api-keys',
    keyPrefix: '',
    free: true,
    callStyle: 'cohere',
    description: 'Cohere\'s multilingual VLM. Permanent free tier — best for occasional use.',
    freeLimit: '20 RPM · 1000 req/month · permanent free',
  },
  {
    id: 'together',
    name: 'Together AI',
    model: 'Llama 4 Scout 17B (vision)',
    modelId: 'meta-llama/Llama-4-Scout-17B-16E-Instruct',
    endpoint: 'https://api.together.xyz/v1/chat/completions',
    docsUrl: 'https://api.together.xyz/settings/api-keys',
    keyPrefix: '',
    free: true,
    callStyle: 'openai',
    description: 'Open vision models on Together\'s infra. Limited free endpoint.',
    freeLimit: '6 RPM · low free quota',
  },
  {
    id: 'sambanova',
    name: 'SambaNova Cloud',
    model: 'Llama 3.3 70B (text only)',
    modelId: 'Meta-Llama-3.3-70B-Instruct',
    endpoint: 'https://api.sambanova.ai/v1/chat/completions',
    docsUrl: 'https://cloud.sambanova.ai/apis',
    keyPrefix: '',
    free: false,
    callStyle: 'openai',
    textOnly: true,
    proxied: true,
    description: 'Llama 3.3 70B text-only on SambaNova\'s RDU hardware. Vision retired; paid (payment method + credits required).',
    freeLimit: 'Paid · payment method + credits required · 10 RPM · text only',
  },
  {
    id: 'deepinfra',
    name: 'DeepInfra',
    model: 'Llama 4 Scout 17B (vision)',
    modelId: 'meta-llama/Llama-4-Scout-17B-16E-Instruct',
    endpoint: 'https://api.deepinfra.com/v1/openai/chat/completions',
    docsUrl: 'https://deepinfra.com/dash/api_keys',
    keyPrefix: '',
    free: false,
    callStyle: 'openai',
    description: 'OpenAI-compatible vision endpoint. Starter credits, then pay-per-token.',
    freeLimit: '30 RPM · ~$1 starter credit · paid scaling',
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    model: 'Grok 4.1 Fast (vision)',
    modelId: 'grok-4.1-fast',
    endpoint: 'https://api.x.ai/v1/chat/completions',
    docsUrl: 'https://console.x.ai/',
    keyPrefix: 'xai-',
    free: false,
    callStyle: 'openai',
    proxied: true,
    description: 'Frontier-class vision from xAI. Paid only, routed through the site proxy.',
    freeLimit: 'Paid only · $0.20/$0.50 per 1M · 2M context',
  },
  {
    id: 'huggingface',
    name: 'Hugging Face',
    model: 'Llama 4 Scout 17B (via Inference Providers)',
    modelId: 'meta-llama/Llama-4-Scout-17B-16E-Instruct',
    endpoint: 'https://router.huggingface.co/v1/chat/completions',
    docsUrl: 'https://huggingface.co/settings/tokens',
    keyPrefix: 'hf_',
    free: true,
    callStyle: 'openai',
    description: 'One key, 100+ open models via the Inference Providers router. Bonus provider.',
    freeLimit: 'Free tier available · limits change often',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    model: 'DeepSeek Chat (text only)',
    modelId: 'deepseek-chat',
    endpoint: 'https://api.deepseek.ai/v1/chat/completions',
    docsUrl: 'https://platform.deepseek.com/api_keys',
    keyPrefix: 'sk-',
    free: false,
    callStyle: 'openai',
    textOnly: true,
    description: 'Extremely cheap text-only backup. Paid only.',
    freeLimit: 'Paid only · very cheap · text only',
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    model: 'GPT OSS 120B (text only)',
    modelId: 'gpt-oss-120b',
    endpoint: 'https://api.cerebras.ai/v1/chat/completions',
    docsUrl: 'https://cloud.cerebras.ai',
    keyPrefix: 'csk-',
    free: true,
    callStyle: 'openai',
    textOnly: true,
    description: 'Fastest open inference. Text-only — excluded from img2prompt rotation.',
    freeLimit: 'Trial $5 credit, 30 days, card required · 5 RPM · 1M tokens/day · text only',
  },
];

export function getProvider(id) {
  // No silent Groq fallback (see site aiApi.js): an unknown id must
  // surface as a loud error, not a wrong-model call.
  return PROVIDERS.find((p) => p.id === id);
}

/**
 * Providers that can be used for img2prompt right now. Excludes
 * text-only providers (Cerebras) since the input is always an image.
 */
export function getVisionProviders() {
  return PROVIDERS.filter((p) => !p.textOnly);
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
