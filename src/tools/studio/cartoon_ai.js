// Cartoon Story Maker — AI layer.
// Story + character writing goes through the site's own multi-provider AI router (runVisionAi:
// Gemini / Groq / Mistral / OpenRouter / Cloudflare with key rotation and fallback).
// Voices use Gemini TTS + Azure Speech Bangla neural voices, rotating
// across ALL available voice keys/sources — see cartoon_tts.js.
import { runVisionAi, getApiKeys, getAdminKeys, buildVoiceEntries, isProviderEnabled, callPoolTts, callDirectAzureTts, getPoolKeyCount, getCurrentUserPlan, isIncludedApiUser } from '../../services/aiApi';
import { createTtsEngine, vaultVoiceAllowedForPlan, voiceEntriesForPlan } from './cartoon_tts';
import { BGS, POSES } from './cartoon_art';

const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export const GENRES = {
  family: { model: 'family', bn: 'পারিবারিক গল্প', hint: 'emotional Bangladeshi family drama: parents, siblings, sacrifice, regret, love; village or small-town home life' },
  village: { model: 'village', bn: 'গ্রামের গল্প (আবেগী পর্ব)', hint: 'emotional episodic Bangladeshi village family story told by one narrator: an elderly parent, grown children in the city, a small mistake, guilt, and a tear-jerking payoff; village home, school, river ghat, old-age home' },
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
  village: { bn: 'গ্রামের গল্প', desc: '৯:১৬ রিল, ব্লার ব্যাকগ্রাউন্ড, ক্যারাওকে ক্যাপশন, একক আবেগী ন্যারেটর, পর্ব ব্যাজ', rig: 'round' },
  horror: { bn: 'হরর / ভূতের গল্প', desc: 'অন্ধকার আলো, কুয়াশা, ভৌতিক মুখ, জাম্প-স্কেয়ার', rig: 'round' },
  explainer: { bn: 'এক্সপ্লেইনার / ফাইন্যান্স', desc: 'মাসকট চরিত্র, হিসাবের স্ক্রিন, বড় ক্যাপশন', rig: 'stick' },
};

// গ্রামের গল্প story formula (reference style): one emotional first-person
// narrator, no character dialogue voices, hook → backstory → small
// mistake → guilt escalation → tear-jerking payoff, episode-aware hook.
export const VILLAGE_FORMULA = 'STORY FORMULA (follow exactly): (1) HOOK — first line is a painful, curiosity-opening moment from near the end (e.g. a father waiting by the phone, an unopened letter), told in first person; (2) BACKSTORY — warm village past: parents sacrifice, school days, river ghat, small joys; (3) SMALL MISTAKE — the narrator (or a sibling) makes one small, believable mistake or neglect (a missed call, a harsh word, money sent instead of visiting); (4) GUILT ESCALATION — silence grows, a phone group chat where everyone is present except the parent, a visit to the old-age home (bg "oldage"); (5) PAYOFF — a tear-jerking reveal or reconciliation in the last lines, ending on one short emotional sentence.';
export const VILLAGE_NARRATION = 'NARRATION-ONLY: every single line is spoken by ONE emotional narrator in first person ("আমি…"). Set "speaker":"narrator" on EVERY line — never a character name. Other people’s words are reported inside the narration as short quotes (e.g. আব্বা শুধু বললেন, "তুই খাইছস তো?"), never as separate dialogue lines. Colloquial spoken Bangla, short sentences, pauses for emotion (emotion field like "sad and slow, voice breaking").';
export const VILLAGE_CAST = 'Cast archetypes (pick 2-4): elderly father (age old, glasses true, beard white, panjabi, prop envelope or none), mother in a sari (female, bun, sari), village school teacher (panjabi, glasses true, prop redpen), schoolboy (teen, school outfit, prop book), grown son/daughter in the city (shirt/kameez, prop none).';
export const VILLAGE_CHAT = 'CHAT MOMENTS: include 1-2 phone chat scenes (type "chat") where the story turns on a message — a family group chat (kind "group", title like "আব্বার খরচ", members like "৪ জন সদস্য") or a single chat with one person (kind "single", members "অনলাইন"). Each chat scene has 3-5 short messages with speaker names; the narrator’s own messages have "mine":true and name "আমি". The chat scene still carries ONE narration line (speaker narrator) that says what the messages mean emotionally.';
export const isVillage = (genre, model) => model === 'village' || (GENRES[genre] && GENRES[genre].model === 'village');

export const VOICES = {
  male: ['Charon', 'Puck', 'Orus', 'Fenrir', 'Enceladus', 'Iapetus', 'Algieba', 'Algenib', 'Rasalgethi', 'Alnilam', 'Schedar', 'Achird', 'Zubenelgenubi', 'Sadaltager', 'Umbriel'],
  female: ['Kore', 'Leda', 'Aoede', 'Callirrhoe', 'Autonoe', 'Despina', 'Erinome', 'Laomedeia', 'Achernar', 'Gacrux', 'Pulcherrima', 'Vindemiatrix', 'Sulafat', 'Zephyr'],
};

// Azure Speech Bangla voices. Character voice choice stays in Gemini
// names (existing projects/UI); when an Azure entry serves a line, the
// name is mapped by gender, alternating bn-BD/bn-IN by voice-list
// index so different characters keep some variety on Azure too.
export const AZURE_VOICES = {
  female: ['bn-BD-NabanitaNeural', 'bn-IN-TanishaaNeural'],
  male: ['bn-BD-PradeepNeural', 'bn-IN-BashkarNeural'],
};

export function azureVoiceForGeminiVoice(voice) {
  const name = String(voice || '');
  if (AZURE_VOICES.female.includes(name) || AZURE_VOICES.male.includes(name)) return name;
  const fi = VOICES.female.indexOf(name);
  if (fi >= 0) return AZURE_VOICES.female[fi % AZURE_VOICES.female.length];
  const mi = VOICES.male.indexOf(name);
  if (mi >= 0) return AZURE_VOICES.male[mi % AZURE_VOICES.male.length];
  return AZURE_VOICES.male[0];
}

export function resolveVoiceForProvider(providerId, voice) {
  return providerId === 'azure' ? azureVoiceForGeminiVoice(voice) : voice;
}

// Scene/pose choices offered to the AI are derived from the editor's own
// registries (cartoon_art.js BGS/POSES) so the prompt can never drift
// behind the editor again — Phase 2 added 10 scenes + 5 poses that the
// old hand-written list never offered the AI. ingestPart (cartoon.js)
// already validates against the same registries and falls back safely
// (bg: previous scene or 'yard', pose: 'idle') on unknown values.
export const BG_IDS = Object.keys(BGS).join(', ');
export const POSE_IDS = POSES.join('|');
const BG_GUIDE = 'Pick the bg that matches the place: home = living/bedroom/kitchen/dining/yard/hut/rooftop; village = road/field/pond/ghat (river boat landing)/haat (weekly village market)/graveyard; town = shop/market/teastall (tea stall adda)/city/station (railway)/playground; public = school/madrasa/mosque/hospital/office/palace (royal house)/wedding (wedding house)/oldage (old-age home, বৃদ্ধাশ্রম); blank = plain colour, only for a title-like or explainer moment. Vary the bg when the place changes — do not keep one bg for the whole story.';
const POSE_GUIDE = 'Pose matches the action: idle/talk (speaking), point/wave/handsUp/shrug/hips/arms (folded arms), think/pray/phone/cry (wiping tears), run (running/chasing), sit/lie (sitting/lying down), bag (shoulder bag, going out), umbrella (rain/sun).';
const LOOK_SCHEMA = '{"age":"child|teen|adult|old","female":true|false,"skin":"#hex (South Asian tones)","hair":"short|side|curly|spiky|bald|long|bun|braid|hijab|ghost","hairColor":"#hex","outfit":"shirt|tshirt|panjabi|vest|suit|sari|kameez|burka|frock|school","top":"#hex","bottom":"lungi|pants|shorts|pajama","bottomColor":"#hex","beard":"none|mustache|beard|white","gamcha":"none|head|shoulder","glasses":true|false,"bindi":true|false,"ghost":true|false,"prop":"none|redpen|book|envelope"}';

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

// Stage 1: outline (title, cast, parts). Prompt building is a pure
// exported function so tests can pin the village formula without AI.
export function outlinePrompt({ idea, genre, minutes, lang, nChars, model, episode }) {
  const g = GENRES[genre] || GENRES.family; const lines = Math.round(minutes * 11); const parts = Math.max(1, Math.ceil(lines / 22));
  const vil = isVillage(genre, model); const ep = Math.max(1, Math.round(episode) || 1);
  const villageRules = vil ? `
${VILLAGE_FORMULA}
${VILLAGE_NARRATION}
${VILLAGE_CAST}
${VILLAGE_CHAT}
This is EPISODE ${ep} (পর্ব ${ep}) of an episodic series: the hook line must work as an episode opening${ep > 1 ? ' and briefly remind viewers of the previous episode’s pain in the first two lines (no long recap)' : ''}; thumbnail.sub must be exactly "পর্ব ${ep}"; thumbnail.title is a 2-4 word emotional hook (e.g. "বাবার শেষ চিঠি!"). Prefer bg yard/hut/school/ghat/field/pond/teastall/mosque/oldage. Vertical 9:16 reel, about 3 minutes: keep scenes simple, 1-2 characters on screen.` : '';
  return `You are an expert YouTube story scriptwriter for animated Bangla cartoon channels (2D flat characters, voice-over + dialogue).
Genre: ${g.hint}.
User's idea: """${idea || 'Surprise me with a strong original idea for this genre.'}"""
Target length: about ${minutes} minutes (~${lines} spoken lines), split into exactly ${parts} part(s).
${langRule(lang)}${villageRules}
Rules: original story; no real celebrities or brands; no gore or sexual content; strong hook in the first line; emotional payoff or twist at the end; keep 2-${Math.max(2, nChars)} recurring characters plus a narrator ("narrator" is the storyteller, usually first person "আমি").
Return ONLY JSON:
{"title":"catchy Bangla title","hook":"one-line hook","characters":[{"name":"short Bangla name or relation like আব্বা","role":"who they are","gender":"male|female","look":${LOOK_SCHEMA},"voiceStyle":"e.g. deep warm old man, soft caring mother"}],
"parts":[{"summary":"what happens in this part (3-4 sentences)","bg":"one of: ${BG_IDS}","light":"day|evening|night|lantern|horror|flashback"}],
"thumbnail":{"title":"2-4 word punchy Bangla thumbnail text","sub":"short label"},"seo":{"description":"2 sentence YouTube description","tags":["8 tags"]}}`;
}
export async function aiOutline(args, onNote) {
  return ask(outlinePrompt(args), 3500, onNote);
}

// Stage 2: one part's scenes (pure prompt builder, like outlinePrompt)
export function partPrompt({ outline, index, genre, lang, linesPerPart, prevTail, model, episode }) {
  const g = GENRES[genre] || GENRES.family; const part = outline.parts[index]; const names = outline.characters.map((c) => c.name).join(', ');
  const vil = isVillage(genre, model); const ep = Math.max(1, Math.round(episode) || 1);
  const infoRule = GENRES[genre] && GENRES[genre].model === 'explainer' ? 'Include 1-3 info scenes in this part for numbers, costs, steps or key points (type "info").' : 'Use an info scene only if numbers really matter (usually none).';
  const villageRules = vil ? `
${VILLAGE_FORMULA}
${VILLAGE_NARRATION}
${VILLAGE_CHAT}
Episode ${ep}: ${index === 0 ? 'open with the hook moment, then step back into the backstory.' : 'keep the guilt/payoff arc moving; do not restart the story.'} Calm held poses only (idle/talk/think/cry/pray/phone/sit/arms), 1-2 characters on screen, one scene per sentence. No info scenes in this model.` : '';
  const chatSchema = vil ? `,
{"type":"chat","bg":"one of: ${BG_IDS}","light":"day|evening|night|lantern|horror|flashback","chat":{"kind":"group|single","title":"group or person name","members":"৪ জন সদস্য or অনলাইন","messages":[{"name":"sender name or আমি","text":"short message","mine":true|false}]},"cast":[{"name":"character name","expr":"sad","pose":"phone"}],"lines":[{"speaker":"narrator","text":"one emotional narration line about these messages","emotion":"sad and slow"}]}` : '';
  const lineRule = vil
    ? `About ${linesPerPart} lines. Each line is ONE short spoken sentence (max ~18 words), all narration by the single narrator.`
    : `About ${linesPerPart} lines. Each line is ONE short spoken sentence or two (max ~22 words) — mix narration with character dialogue so it feels like a cartoon, not an audiobook.`;
  return `Continue writing an animated Bangla story video script. Title: "${outline.title}". Genre: ${g.hint}.
Characters (use these exact names as speaker): ${names}, and "narrator".
Full plan: ${outline.parts.map((p, i) => `Part ${i + 1}: ${p.summary}`).join(' | ')}
Now write PART ${index + 1} of ${outline.parts.length} only: ${part.summary}
${prevTail ? `The previous part ended with: "${prevTail}"` : 'This is the opening — start with a powerful hook line.'}
${lineRule}
${langRule(lang)} ${vil ? '' : infoRule}${villageRules}
Return ONLY JSON:
{"scenes":[{"type":"story","bg":"one of: ${BG_IDS}","light":"day|evening|night|lantern|horror|flashback","cast":[{"name":"character name","expr":"neutral|happy|laugh|sad|cry|angry|surprised|scared|worried|thinking|sleepy|creepy","pose":"${POSE_IDS}"}],"sfx":"none|knock|thunder|heartbeat|whoosh|pop|ding|rain|wind","lines":[{"speaker":"narrator or character name","text":"the line","emotion":"how to say it, e.g. sad and slow"}]},
{"type":"info","info":{"title":"short title","layout":"icons|bullets|counter|compare|table","lines":["for icons: icon|label  (icons: warning, money, coin, up, down, house, phone, clock, check, cross, bulb, shop, person, tree, factory, heart, star)","for table/compare: label|value","for counter: number|label|৳"]},"lines":[{"speaker":"narrator","text":"narration while the screen shows","emotion":"clear"}]}${chatSchema}]}
A story scene keeps the same background/cast for 1-6 lines; change scene when place, time or mood changes. Max 3 characters on screen. ${BG_GUIDE} ${POSE_GUIDE}`;
}
export async function aiPart(args, onNote) {
  return ask(partPrompt(args), 7000, onNote);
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

// ── Voice TTS: Gemini + Azure Speech (rotation + pacing, cartoon_tts.js) ──
// Entry order mirrors the site attempt plan by phase: own keys first
// (Gemini, then Azure), then the vault (one entry per provider; the
// server picks/switches pooled keys and returns only audio), then
// admin keys as the final safety net. API mode / plan / provider
// toggles apply exactly as they do to text. One voice-only rule on
// top (user decision 2026-12-26): vault voice is Pro/included-plan
// only — free users rotate own → admin and never spend pooled TTS
// quota (server enforces this too, code 'pool-plan-required').
export function vaultVoiceAllowed() {
  return vaultVoiceAllowedForPlan(getCurrentUserPlan(), isIncludedApiUser());
}
export function voiceKeys() {
  let out = [];
  try {
    out = buildVoiceEntries(['gemini', 'azure']);
  } catch { /* fall through to legacy single-key lookup */ }
  if (!out.length) {
    if (isProviderEnabled('gemini')) {
      const legacy = getApiKeys().gemini || getAdminKeys().gemini || '';
      if (legacy) out.push({ providerId: 'gemini', key: legacy, source: 'legacy' });
    }
    if (isProviderEnabled('azure')) {
      const legacyAzure = getApiKeys().azure || getAdminKeys().azure || '';
      if (legacyAzure) out.push({ providerId: 'azure', key: legacyAzure, source: 'legacy' });
    }
  }
  return voiceEntriesForPlan(out, getCurrentUserPlan(), isIncludedApiUser());
}
// Backwards-compatible names (banner/tests): now Gemini + Azure.
export function geminiKeys() { return voiceKeys(); }
export function geminiKey() { const ks = voiceKeys().filter((e) => e.key); return ks.length ? ks[0].key : ''; }
// Direct (browser-visible) voice keys only — own + admin, both
// providers. Vault counts are server-side; see voiceKeyInfo().
export function geminiKeyCount() { return voiceKeys().filter((e) => e.key).length; }
export function hasVoiceSource() { return voiceKeys().length > 0; }
export function hasGeminiVoiceSource() { return hasVoiceSource(); }

// Honest key picture for the voice banner: own + admin counts split
// by provider from the browser, vault healthy/total counts per
// provider from the server (counts only, never key values). A vault
// count is null when that vault is not in the plan or its count could
// not be read — the UI must say so instead of inventing a number.
// vaultAllowed=false on the free plan (vault voice is Pro/included
// only): the banner then shows own+admin only, with a short Pro note,
// and no vault count is even requested.
export async function voiceKeyInfo() {
  const entries = voiceKeys();
  const byProvider = {};
  for (const providerId of ['gemini', 'azure']) {
    const own = entries.filter((e) => e.providerId === providerId && e.source === 'user').length;
    const admin = entries.filter((e) => e.providerId === providerId && (e.source === 'admin' || e.source === 'legacy')).length;
    byProvider[providerId] = {
      own,
      admin,
      direct: own + admin,
      vaultInPlan: entries.some((e) => e.providerId === providerId && e.source === 'pool'),
      vaultHealthy: null,
      vaultTotal: null,
    };
  }
  const vaultAllowed = vaultVoiceAllowed();
  await Promise.all(['gemini', 'azure'].map(async (providerId) => {
    if (!byProvider[providerId].vaultInPlan) return;
    const counts = await getPoolKeyCount(providerId).catch(() => null);
    if (counts) {
      byProvider[providerId].vaultHealthy = counts.healthy;
      byProvider[providerId].vaultTotal = counts.total;
    }
  }));
  const own = byProvider.gemini.own + byProvider.azure.own;
  const admin = byProvider.gemini.admin + byProvider.azure.admin;
  const vaultInPlan = byProvider.gemini.vaultInPlan || byProvider.azure.vaultInPlan;
  const vaultCountsKnown = ['gemini', 'azure']
    .filter((id) => byProvider[id].vaultInPlan)
    .every((id) => byProvider[id].vaultHealthy !== null);
  const vaultHealthy = vaultInPlan && vaultCountsKnown
    ? (byProvider.gemini.vaultHealthy || 0) + (byProvider.azure.vaultHealthy || 0)
    : null;
  const vaultTotal = vaultInPlan && vaultCountsKnown
    ? (byProvider.gemini.vaultTotal || 0) + (byProvider.azure.vaultTotal || 0)
    : null;
  return {
    own,
    admin,
    direct: own + admin,
    vaultAllowed,
    vaultInPlan,
    vaultHealthy,
    vaultTotal,
    byProvider,
  };
}
export async function geminiVoiceKeyInfo() { return voiceKeyInfo(); }

const ttsEngine = createTtsEngine({
  getKeys: voiceKeys,
  callPool: callPoolTts,
  callDirectAzure: callDirectAzureTts,
  resolveVoice: resolveVoiceForProvider,
});
export function tts(text, voice, style, signal, onNote) {
  return ttsEngine.tts(text, voice, style, signal, onNote);
}

// Provider-pinned voice for callers that offer an explicit voice choice
// (Video Maker's Azure Bangla picker): same rotation/pacing/parking and
// the same own → vault (Pro/included only) → admin order, restricted to
// one provider's entries. An explicit Azure voice name must never reach a
// Gemini key (and vice versa), which is why this filters instead of
// relying on resolveVoiceForProvider's gender mapping. Engines are cached
// per provider so pacing/parking state survives across lines.
const providerEngines = {};
export function ttsWithProvider(providerId, text, voice, style, signal, onNote) {
  if (!providerId) return tts(text, voice, style, signal, onNote);
  if (!providerEngines[providerId]) {
    providerEngines[providerId] = createTtsEngine({
      getKeys: () => voiceKeys().filter((e) => e.providerId === providerId),
      callPool: callPoolTts,
      callDirectAzure: callDirectAzureTts,
      resolveVoice: resolveVoiceForProvider,
    });
  }
  return providerEngines[providerId].tts(text, voice, style, signal, onNote);
}
