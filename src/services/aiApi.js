import { ADMIN_EMAIL } from './userService';

function getApiKeys() {
  try {
    const stored = localStorage.getItem('csvtree_api_keys');
    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

function saveApiKeys(keys) {
  localStorage.setItem('csvtree_api_keys', JSON.stringify(keys));
}

function getSelectedProvider() {
  return localStorage.getItem('csvtree_ai_provider') || 'groq';
}

function setSelectedProvider(provider) {
  localStorage.setItem('csvtree_ai_provider', provider);
}

function buildPrompt(file, options) {
  const { mode, platform, titleMin, titleMax, kwMin, kwMax, descMin, descMax, singleWordKw, silhouette, transparent, customPrompt } = options;

  if (mode === 'img2prompt') {
    return `Analyze this image and generate a detailed text prompt that could recreate it. Be specific about style, colors, composition, subjects, lighting, and mood. Return only the prompt text.`;
  }

  let prompt = `You are a microstock metadata expert. Analyze this image and generate metadata optimized for ${platform === 'general' ? 'all microstock platforms' : platform}.

Generate the following in valid JSON format:
{
  "title": "descriptive title with ${titleMin}-${titleMax} words",
  "description": "detailed description with ${descMin}-${descMax} words",
  "keywords": ["keyword1", "keyword2", ...]
}

Requirements:
- Title: ${titleMin} to ${titleMax} words, descriptive and SEO-friendly
- Keywords: ${kwMin} to ${kwMax} keywords${singleWordKw ? ', prefer single-word keywords where possible' : ''}
- Description: ${descMin} to ${descMax} words, natural and detailed`;

  if (silhouette) {
    prompt += '\n- If the image contains silhouettes, include silhouette-related keywords';
  }
  if (transparent) {
    prompt += '\n- If the image has a transparent/white background, mention it in metadata';
  }
  if (customPrompt) {
    prompt += `\n\nAdditional instructions: ${customPrompt}`;
  }

  prompt += '\n\nReturn ONLY valid JSON, no markdown formatting or code blocks.';
  return prompt;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function callGroq(apiKey, prompt, imageBase64, mimeType) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'meta-llama/llama-4-scout-17b-16e-instruct',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${imageBase64}`,
              },
            },
          ],
        },
      ],
      temperature: 0.3,
      max_tokens: 1024,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Groq API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

async function callGemini(apiKey, prompt, imageBase64, mimeType) {
  // Try the current best model first, then fall back to older variants if
  // Google flips a model id off without notice.
  const models = ['gemini-2.0-flash', 'gemini-1.5-flash-latest', 'gemini-1.5-flash'];
  let lastErr = null;

  for (const model of models) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 1024,
          },
        }),
      }
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const msg = err.error?.message || `Gemini API error: ${response.status}`;
      // 404 / NOT_FOUND means model is gone — try the next one.
      if (response.status === 404 || /not found|deprecated|unsupported/i.test(msg)) {
        lastErr = new Error(msg);
        continue;
      }
      throw new Error(msg);
    }

    const data = await response.json();
    if (data.promptFeedback?.blockReason) {
      throw new Error(`Gemini blocked the request: ${data.promptFeedback.blockReason}`);
    }
    const candidate = data.candidates?.[0];
    if (!candidate) {
      throw new Error('Gemini returned no candidates. Check API key and free-tier limits.');
    }
    if (candidate.finishReason && candidate.finishReason !== 'STOP' && !candidate.content?.parts?.length) {
      throw new Error(`Gemini stopped early: ${candidate.finishReason}`);
    }
    const text = candidate.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini response was empty.');
    return text;
  }

  throw lastErr || new Error('Gemini: all known models returned errors.');
}

async function callChatGPT(apiKey, prompt, imageBase64, mimeType) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType};base64,${imageBase64}`,
              },
            },
          ],
        },
      ],
      temperature: 0.3,
      max_tokens: 1024,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const msg = err.error?.message || '';
    // Surface the specific OpenAI failure modes that confuse users the most:
    // missing billing / wrong key / per-org disabled vision.
    if (response.status === 401) throw new Error('OpenAI: invalid API key.');
    if (response.status === 429) throw new Error('OpenAI: rate-limited or out of quota. Check billing on platform.openai.com.');
    if (response.status === 403) throw new Error('OpenAI: this key cannot access gpt-4o-mini. Add billing on platform.openai.com.');
    throw new Error(msg || `ChatGPT API error: ${response.status}`);
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('ChatGPT response was empty.');
  return text;
}

function parseMetadataResponse(text) {
  const cleaned = text.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    throw new Error('Failed to parse AI response as JSON');
  }
}

async function generateMetadata(file, options) {
  const provider = getSelectedProvider();
  const keys = getApiKeys();
  const apiKey = keys[provider];

  if (!apiKey) {
    throw new Error(`No API key configured for ${provider}. Go to Settings to add your API key.`);
  }

  const imageBase64 = await fileToBase64(file);
  const mimeType = file.type || 'image/jpeg';
  const prompt = buildPrompt(file, options);

  let responseText;
  switch (provider) {
    case 'groq':
      responseText = await callGroq(apiKey, prompt, imageBase64, mimeType);
      break;
    case 'gemini':
      responseText = await callGemini(apiKey, prompt, imageBase64, mimeType);
      break;
    case 'chatgpt':
      responseText = await callChatGPT(apiKey, prompt, imageBase64, mimeType);
      break;
    default:
      throw new Error(`Unknown provider: ${provider}`);
  }

  if (options.mode === 'img2prompt') {
    return { prompt: responseText.trim() };
  }

  return parseMetadataResponse(responseText);
}

function generateCSV(results) {
  const headers = ['Filename', 'Title', 'Description', 'Keywords'];
  const rows = results.map((r) => [
    r.filename,
    `"${(r.title || '').replace(/"/g, '""')}"`,
    `"${(r.description || '').replace(/"/g, '""')}"`,
    `"${(r.keywords || []).join(', ').replace(/"/g, '""')}"`,
  ]);

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
}

function downloadCSV(csvContent, filename = 'metadata.csv') {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export {
  ADMIN_EMAIL,
  getApiKeys,
  saveApiKeys,
  getSelectedProvider,
  setSelectedProvider,
  generateMetadata,
  generateCSV,
  downloadCSV,
};

