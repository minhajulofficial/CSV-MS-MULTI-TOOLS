// Cartoon Story Maker — AI layer.
// Story + character writing goes through the site's own multi-provider AI router (runVisionAi:
// Gemini / Groq / Mistral / OpenRouter / Cloudflare with key rotation and fallback).
// Voices use Gemini TTS with the user's (or admin-provided) Gemini key.
import { runVisionAi, getApiKeys, getAdminKeys } from '../../services/aiApi';

const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export const GENRES = {
  family: { model: 'family', bn: 'পারিবারিক গল্প', hint: 'emotional Bangladeshi family drama: parents, siblings, sacrifice, regret, love; village or small-town home life' },
  village: { model: 'family', bn: 'গ্রামের গল্প / নস্টালজিয়া', hint: 'nostalgic 90s Bangladeshi village childhood: winter holidays, grandparents, ponds, festivals, school' },
  love: { model: 'family', bn: 'প্রেম / বিয়ের গল্প', hint: 'gentle romantic or arranged-marriage story with humour and warmth, no explicit content' },
  comedy: { model: 'family', bn: 'কমেডি স্কিট', hint: 'light everyday comedy with funny misunderstandings and a punchline' },
  moral: { model: 'family', bn: 'শিশুদের নীতিকথা', hint: 'short moral story for children with a clear lesson at the end, simple words' },
  islamic: { model: 'family', bn: 'নৈতিক / ইসলামিক শিক্ষামূলক গল্প', hint: 'respectful moral story about honesty, kindness, patience and family values; no rulings or fatwas' },
  motivation: { model: 'family', bn: 'মোটিভেশনাল জীবনগল্প', hint: 'struggle-to-success life story of an ordinary person, ending with a hopeful lesson' },
  horror: { model: 'horror', bn: 'ভূতের গল্প', hint: 'Bengali village ghost story: nishi, jinn, petni, old house, graveyard, midnight; suspense build-up, a twist, never gore' },
  mystery: { model: 'horror', bn: 'রহস্য / থ্রিলার', hint: 'suspense mystery with clues and a reveal; no graphic violence' },
  business: { model: 'explainer', bn: 'ব্যবসার আইডিয়া (খরচ-লাভ)', hint: 'small business idea for Bangladesh told as a story: one person starts it, with real-feeling cost, income and risks, ending with practical advice' },
  finance: { model: 'explainer', bn: 'টাকা / সঞ্চয় / বিনিয়োগ শিক্ষা', hint: 'personal finance lesson (saving, debt, investing basics) via a relatable character story with numbers; general education, not personal advice' },
  explainer: { model: 'explainer', bn: 'শিক্ষামূলক এক্সপ্লেইনার', hint: 'explain a topic step by step through two characters talking, with info screens for key points' },
  history: { model: 'explainer', bn: 'ইতিহাস / জীবনী (গল্পে)', hint: 'a historical event or famous life told as a simple narrated story with timeline info screens; neutral and factual' },
};

export const MODELS = {
  family: { bn: 'পারিবারিক ড্রামা', desc: 'উষ্ণ ঘর-উঠান, আবেগের ডায়লগ, স্পিচ বাবল', rig: 'round' },
  horror: { bn: 'হরর / ভূতের গল্প', desc: 'অন্ধকার আলো, কুয়াশা, ভৌতিক মুখ, জাম্প-স্কেয়ার', rig: 'round' },
  explainer: { bn: 'এক্সপ্লেইনার / ফাইন্যান্স', desc: 'মাসকট চরিত্র, হিসাবের স্ক্রিন, বড় ক্যাপশন', rig: 'stick' },
};

export const VOICES = {
  male: ['Charon', 'Puck', 'Orus', 'Fenrir', 'Enceladus', 'Iapetus', 'Algieba', 'Algenib', 'Rasalgethi', 'Alnilam', 'Schedar', 'Achird', 'Zubenelgenubi', 'Sadaltager', 'Umbriel'],
  female: ['Kore', 'Leda', 'Aoede', 'Callirrhoe', 'Autonoe', 'Despina', 'Erinome', 'Laomedeia', 'Achernar', 'Gacrux', 'Pulcherrima', 'Vindemiatrix', 'Sulafat', 'Zephyr'],
};

const BG_IDS = 'living, bedroom, kitchen, dining, yard, hut, road, field, pond, shop, market, school, hospital, office, city, graveyard';
const LOOK_SCHEMA = '{"age":"child|teen|adult|old","female":true|false,"skin":"#hex (South Asian tones)","hair":"short|side|curly|spiky|bald|long|bun|braid|hijab|ghost","hairColor":"#hex","outfit":"shirt|tshirt|panjabi|vest|suit|sari|kameez|burka|frock|school","top":"#hex","bottom":"lungi|pants|shorts|pajama","bottomColor":"#hex","beard":"none|mustache|beard|white","gamcha":"none|head|shoulder","glasses":true|false,"bindi":true|false,"ghost":true|false}';

export function parseJson(text) {
  const s = String(text || '').replace(/```json|```/g, '');
  const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('AI did not return JSON. Try again.');
  const body = s.slice(a, b + 1);
  try { return JSON.parse(body); } catch { return JSON.parse(body.replace(/,\s*([}\]])/g, '$1').replace(/[\u201c\u201d]/g, '"')); }
}
async function ask(prompt, maxTokens = 6000, onNote) {
  const { text, provider } = await runVisionAi(prompt, PNG1, 'image/png', { maxTokens, onFallback: (f) => onNote && onNote(`${f.from} → ${f.to}`) });
  if (onNote) onNote(`AI: ${provider}`);
  return parseJson(text);
}

const langRule = (lang) => (lang === 'dhaka' ? 'Write ALL dialogue and narration in colloquial Bangladeshi Bangla (Dhaka/village spoken style: "করতাছি", "যামু", "আছিলো"), in Bangla script.' : lang === 'en' ? 'Write all dialogue and narration in simple English.' : 'Write ALL dialogue and narration in natural standard Bangla (Bangla script).');

// Stage 1: outline (title, cast, parts)
export async function aiOutline({ idea, genre, minutes, lang, nChars }, onNote) {
  const g = GENRES[genre] || GENRES.family; const lines = Math.round(minutes * 11); const parts = Math.max(1, Math.ceil(lines / 22));
  const prompt = `You are an expert YouTube story scriptwriter for animated Bangla cartoon channels (2D flat characters, voice-over + dialogue).
Genre: ${g.hint}.
User's idea: """${idea || 'Surprise me with a strong original idea for this genre.'}"""
Target length: about ${minutes} minutes (~${lines} spoken lines), split into exactly ${parts} part(s).
${langRule(lang)}
Rules: original story; no real celebrities or brands; no gore or sexual content; strong hook in the first line; emotional payoff or twist at the end; keep 2-${Math.max(2, nChars)} recurring characters plus a narrator ("narrator" is the storyteller, usually first person "আমি").
Return ONLY JSON:
{"title":"catchy Bangla title","hook":"one-line hook","characters":[{"name":"short Bangla name or relation like আব্বা","role":"who they are","gender":"male|female","look":${LOOK_SCHEMA},"voiceStyle":"e.g. deep warm old man, soft caring mother"}],
"parts":[{"summary":"what happens in this part (3-4 sentences)","bg":"one of: ${BG_IDS}","light":"day|evening|night|lantern|horror|flashback"}],
"thumbnail":{"title":"2-4 word punchy Bangla thumbnail text","sub":"short label"},"seo":{"description":"2 sentence YouTube description","tags":["8 tags"]}}`;
  return ask(prompt, 3500, onNote);
}

// Stage 2: one part's scenes
export async function aiPart({ outline, index, genre, lang, linesPerPart, prevTail }, onNote) {
  const g = GENRES[genre] || GENRES.family; const part = outline.parts[index]; const names = outline.characters.map((c) => c.name).join(', ');
  const infoRule = GENRES[genre] && GENRES[genre].model === 'explainer' ? 'Include 1-3 info scenes in this part for numbers, costs, steps or key points (type "info").' : 'Use an info scene only if numbers really matter (usually none).';
  const prompt = `Continue writing an animated Bangla story video script. Title: "${outline.title}". Genre: ${g.hint}.
Characters (use these exact names as speaker): ${names}, and "narrator".
Full plan: ${outline.parts.map((p, i) => `Part ${i + 1}: ${p.summary}`).join(' | ')}
Now write PART ${index + 1} of ${outline.parts.length} only: ${part.summary}
${prevTail ? `The previous part ended with: "${prevTail}"` : 'This is the opening — start with a powerful hook line.'}
About ${linesPerPart} lines. Each line is ONE short spoken sentence or two (max ~22 words) — mix narration with character dialogue so it feels like a cartoon, not an audiobook.
${langRule(lang)} ${infoRule}
Return ONLY JSON:
{"scenes":[{"type":"story","bg":"one of: ${BG_IDS}","light":"day|evening|night|lantern|horror|flashback","cast":[{"name":"character name","expr":"neutral|happy|laugh|sad|cry|angry|surprised|scared|worried|thinking|sleepy|creepy","pose":"idle|point|wave|think|hips|handsUp|pray|phone|arms"}],"sfx":"none|knock|thunder|heartbeat|whoosh|pop|ding|rain|wind","lines":[{"speaker":"narrator or character name","text":"the line","emotion":"how to say it, e.g. sad and slow"}]},
{"type":"info","info":{"title":"short title","layout":"icons|bullets|counter|compare|table","lines":["for icons: icon|label  (icons: warning, money, coin, up, down, house, phone, clock, check, cross, bulb, shop, person, tree, factory, heart, star)","for table/compare: label|value","for counter: number|label|৳"]},"lines":[{"speaker":"narrator","text":"narration while the screen shows","emotion":"clear"}]}]}
A story scene keeps the same background/cast for 1-6 lines; change scene when place, time or mood changes. Max 3 characters on screen.`;
  return ask(prompt, 7000, onNote);
}

export async function aiCharacter(desc, onNote) {
  const prompt = `Design a flat 2D cartoon character for a Bangla story video from this description: """${desc}""".
Choose colours that look good together and suit the role. Return ONLY JSON: {"name":"short Bangla name","gender":"male|female","look":${LOOK_SCHEMA},"voiceStyle":"how the voice should sound"}`;
  return ask(prompt, 800, onNote);
}

export async function aiImproveLine(text, instruction, lang, onNote) {
  const prompt = `Rewrite this line from a Bangla cartoon story video. Instruction: ${instruction}. ${langRule(lang)} Keep it short (max 25 words).
Line: """${text}"""
Return ONLY JSON: {"text":"..."}`;
  const j = await ask(prompt, 400, onNote); return j.text || text;
}

// ── Gemini TTS ──
export function geminiKey() { const k = getApiKeys(); const a = getAdminKeys(); return k.gemini || a.gemini || ''; }
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview'];
function b64ToBytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i); return u; }
function pcmToWav(pcm, rate = 24000) { const h = new ArrayBuffer(44); const v = new DataView(h); const w = (o, s) => { for (let i = 0; i < s.length; i += 1) v.setUint8(o + i, s.charCodeAt(i)); }; w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.length, true); const out = new Uint8Array(44 + pcm.length); out.set(new Uint8Array(h), 0); out.set(pcm, 44); return out; }
let workingModel = null; let workingFormat = 'new';
export async function tts(text, voice, style, signal) {
  const key = geminiKey(); if (!key) throw new Error('NO_KEY');
  const models = workingModel ? [workingModel, ...TTS_MODELS.filter((m) => m !== workingModel)] : TTS_MODELS;
  let lastErr = null;
  for (const model of models) {
    for (const fmt of workingFormat === 'new' ? ['new', 'old'] : ['old', 'new']) {
      const part = fmt === 'new' ? { text, ...(style ? { speech_metadata: { style } } : {}) } : { text: style ? `Say ${style}: ${text}` : text };
      const voiceConfig = fmt === 'new' ? { voice } : { prebuiltVoiceConfig: { voiceName: voice } };
      let res;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        // eslint-disable-next-line no-await-in-loop
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [part] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig } } }) });
        if (res.status !== 429 && res.status !== 503) break;
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => { setTimeout(r, 4000 * (attempt + 1)); });
      }
      if (res.ok) {
        const j = await res.json(); const p = (((j.candidates || [])[0] || {}).content || {}).parts || []; const d = p.find((x) => x.inlineData || x.inline_data);
        if (!d) { lastErr = new Error('No audio in reply'); continue; }
        const inl = d.inlineData || d.inline_data; let bytes = b64ToBytes(inl.data); const mime = String(inl.mimeType || inl.mime_type || '');
        const isWav = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
        if (!isWav) { const m = mime.match(/rate=(\d+)/); bytes = pcmToWav(bytes, m ? +m[1] : 24000); }
        workingModel = model; workingFormat = fmt;
        return bytes.buffer;
      }
      const body = await res.text(); lastErr = new Error(`${res.status} ${body.slice(0, 160)}`);
      if (res.status === 401 || res.status === 403) throw new Error('Gemini key rejected (401/403). Check the key in API settings.');
      if (res.status === 429) throw new Error('Gemini voice quota reached (429). Wait a minute or use another key.');
      if (res.status === 404) break; // model not available → next model
    }
  }
  throw lastErr || new Error('Voice generation failed');
}
