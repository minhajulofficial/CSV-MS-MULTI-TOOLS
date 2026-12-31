// Cartoon Story Maker — AI layer.
// Story + character writing goes through the site's own multi-provider AI router (runVisionAi:
// Gemini / Groq / Mistral / OpenRouter / Cloudflare with key rotation and fallback).
// Voices use Gemini TTS + Azure Speech Bangla neural voices, rotating
// across ALL available voice keys/sources — see cartoon_tts.js.
import { runVisionAi, getApiKeys, getAdminKeys, buildVoiceEntries, isProviderEnabled, callPoolTts, callDirectAzureTts, getPoolKeyCount, getCurrentUserPlan, isIncludedApiUser } from '../../services/aiApi';
import { createTtsEngine, vaultVoiceAllowedForPlan, voiceEntriesForPlan } from './cartoon_tts';
import { BGS, POSES, HAIR, OUTFITS, BOTTOMS, AGES, PROPS, BODIES, HEIGHTS, FACE_SHAPES, EYE_STYLES, BROW_STYLES, NOSE_STYLES, HATS, GLASSES_STYLES, EARRINGS, NECKLACES, SHOES, SPECIES, BEARDS } from './cartoon_art';

const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export const GENRES = {
  family: { model: 'family', bn: 'Family story (পারিবারিক গল্প)', hint: 'emotional Bangladeshi family drama: parents, siblings, sacrifice, regret, love; village or small-town home life' },
  village: { model: 'village', bn: 'Village Story — emotional episodes (গ্রামের গল্প)', hint: 'emotional episodic Bangladeshi village family story told by one narrator: an elderly parent, grown children in the city, a small mistake, guilt, and a tear-jerking payoff; village home, school, river ghat, old-age home' },
  love: { model: 'family', bn: 'Love / marriage story (প্রেম / বিয়ে)', hint: 'gentle romantic or arranged-marriage story with humour and warmth, no explicit content' },
  comedy: { model: 'family', bn: 'Comedy skit (কমেডি)', hint: 'light everyday comedy with funny misunderstandings and a punchline' },
  moral: { model: 'family', bn: 'Moral story for children (নীতিকথা)', hint: 'short moral story for children with a clear lesson at the end, simple words' },
  islamic: { model: 'family', bn: 'Moral / Islamic lesson story (ইসলামিক শিক্ষা)', hint: 'respectful moral story about honesty, kindness, patience and family values; no rulings or fatwas' },
  motivation: { model: 'family', bn: 'Motivational life story (মোটিভেশনাল)', hint: 'struggle-to-success life story of an ordinary person, ending with a hopeful lesson' },
  horror: { model: 'horror', bn: 'Ghost story (ভূতের গল্প)', hint: 'Bengali village ghost story: nishi, jinn, petni, old house, graveyard, midnight; suspense build-up, a twist, never gore' },
  mystery: { model: 'horror', bn: 'Mystery / thriller (রহস্য)', hint: 'suspense mystery with clues and a reveal; no graphic violence' },
  business: { model: 'explainer', bn: 'Business idea — cost & profit (ব্যবসার আইডিয়া)', hint: 'small business idea for Bangladesh told as a story: one person starts it, with real-feeling cost, income and risks, ending with practical advice' },
  finance: { model: 'explainer', bn: 'Money / saving / investing lesson (টাকা শিক্ষা)', hint: 'personal finance lesson (saving, debt, investing basics) via a relatable character story with numbers; general education, not personal advice' },
  explainer: { model: 'explainer', bn: 'Educational explainer (শিক্ষামূলক)', hint: 'explain a topic step by step through two characters talking, with info screens for key points' },
  history: { model: 'explainer', bn: 'History / biography as a story (ইতিহাস)', hint: 'a historical event or famous life told as a simple narrated story with timeline info screens; neutral and factual' },
};

export const MODELS = {
  family: { bn: 'Family Drama (পারিবারিক ড্রামা)', desc: 'Warm home & yard, emotional dialogue, speech bubbles (আবেগের ডায়লগ)', rig: 'round' },
  village: { bn: 'Village Story (গ্রামের গল্প)', desc: '9:16 reel, blurred background, karaoke captions, one emotional narrator, episode badge (পর্ব ব্যাজ)', rig: 'round' },
  horror: { bn: 'Horror / Ghost Story (ভূতের গল্প)', desc: 'Dark light, fog, creepy faces, jump scares (অন্ধকার, কুয়াশা)', rig: 'round' },
  explainer: { bn: 'Explainer / Finance (এক্সপ্লেইনার)', desc: 'Mascot character, numbers screens, big captions (হিসাবের স্ক্রিন)', rig: 'stick' },
};

// Unified "Model type" selection (2026-12-28): the old two sections
// (4 model cards + 13 genre chips) confused users, so the UI now has
// ONE picker with 13 model types. Each type is a genre (AI writing
// hint) bound to one of the 4 render models above (look/camera/
// captions). Persisted projects keep P.genre + P.model, so old saves
// stay valid; the type key IS the genre key.
const TYPE_DESC = {
  family: 'Warm home & yard, emotional dialogue (আবেগের ডায়লগ)',
  village: '9:16 reel, blurred background, karaoke captions, one emotional narrator, episode badge (পর্ব ব্যাজ)',
  love: 'Gentle romance / marriage, warm humour (মিষ্টি প্রেম)',
  comedy: 'Everyday comedy skit, punchline ending (হাসির স্কিট)',
  moral: 'Short lesson story for children (শিশুদের নীতিকথা)',
  islamic: 'Honesty, kindness and patience lesson (সততা ও ধৈর্য)',
  motivation: 'Struggle-to-success life story (সংগ্রামের গল্প)',
  horror: 'Dark light, fog, ghost suspense (অন্ধকার, কুয়াশা)',
  mystery: 'Clues and a reveal, no gore (রহস্য উদ্ঘাটন)',
  business: 'Small business cost, income and risk (খরচ-লাভের হিসাব)',
  finance: 'Saving and money basics with numbers (জমা ও হিসাব)',
  explainer: 'Mascot explains step by step (ধাপে ধাপে বোঝানো)',
  history: 'History / biography as a narrated story (সময়রেখা)',
};
export const MODEL_TYPES = Object.fromEntries(Object.entries(GENRES).map(([k, g]) => [k, {
  key: k, genre: k, model: g.model, bn: g.bn, hint: g.hint,
  desc: TYPE_DESC[k] || '', aspect: g.model === 'village' ? '9:16' : '16:9',
  subs: g.model === 'village' || g.model === 'explainer' ? 'karaoke' : 'bubble',
  style: MODELS[g.model] ? MODELS[g.model].bn : g.model,
}]));
export const MODEL_TYPE_GROUPS = [
  ['family', 'Family style (পারিবারিক ধাঁচ)'],
  ['village', 'Village Story style (গ্রামের গল্প ধাঁচ)'],
  ['horror', 'Horror style (ভৌতিক ধাঁচ)'],
  ['explainer', 'Explainer style (বোঝানোর ধাঁচ)'],
];
// Repair a loaded/autosaved model+genre pair: genre (the model type)
// is authoritative, render model follows it. Unknown genre falls back
// to the model's default genre. Never returns a desynced pair.
export function coherentModelGenre(model, genre) {
  if (GENRES[genre]) return { genre, model: GENRES[genre].model };
  const g = DEFAULT_GENRE_FOR_MODEL[model] || 'family';
  return { genre: g, model: GENRES[g].model };
}

// গ্রামের গল্প story formula (reference style): one emotional first-person
// narrator, no character dialogue voices, hook → backstory → small
// mistake → guilt escalation → tear-jerking payoff, episode-aware hook.
export const VILLAGE_FORMULA = 'STORY FORMULA (follow exactly): (1) HOOK — first line is a painful, curiosity-opening moment from near the end (e.g. a father waiting by the phone, an unopened letter), told in first person; (2) BACKSTORY — warm village past: parents sacrifice, school days, river ghat, small joys; (3) SMALL MISTAKE — the narrator (or a sibling) makes one small, believable mistake or neglect (a missed call, a harsh word, money sent instead of visiting); (4) GUILT ESCALATION — silence grows, a phone group chat where everyone is present except the parent, a visit to the old-age home (bg "oldage"); (5) PAYOFF — a tear-jerking reveal or reconciliation in the last lines, ending on one short emotional sentence.';
export const VILLAGE_NARRATION = 'NARRATION-ONLY: every single line is spoken by ONE emotional narrator in first person ("আমি…"). Set "speaker":"narrator" on EVERY line — never a character name. Other people’s words are reported inside the narration as short quotes (e.g. আব্বা শুধু বললেন, "তুই খাইছস তো?"), never as separate dialogue lines. Colloquial spoken Bangla, short sentences, pauses for emotion (emotion field like "sad and slow, voice breaking").';
export const VILLAGE_CAST = 'Cast archetypes (pick 2-4): elderly father (age old, glasses true, beard white, panjabi, prop envelope or none), mother in a sari (female, bun, sari), village school teacher (panjabi, glasses true, prop redpen), schoolboy (teen, school outfit, prop book), grown son/daughter in the city (shirt/kameez, prop none).';
export const VILLAGE_CHAT = 'CHAT MOMENTS: include 1-2 phone chat scenes (type "chat") where the story turns on a message — a family group chat (kind "group", title like "আব্বার খরচ", members like "৪ জন সদস্য") or a single chat with one person (kind "single", members "অনলাইন"). Each chat scene has 3-5 short messages with speaker names; the narrator’s own messages have "mine":true and name "আমি". The chat scene still carries ONE narration line (speaker narrator) that says what the messages mean emotionally.';
export const isVillage = (genre, model) => model === 'village' || (GENRES[genre] && GENRES[genre].model === 'village');

// Model and genre must never desync (BUG-A1): picking a model card keeps
// the current genre only when that genre belongs to the model, otherwise
// it falls back to the model's own default genre. Picking a genre sets
// the model from the genre, so both directions stay consistent and the
// AI prompt, ingest and drawing all see the same story type.
export const DEFAULT_GENRE_FOR_MODEL = { family: 'family', village: 'village', horror: 'horror', explainer: 'explainer' };
export function genreForModel(model, currentGenre) {
  if (GENRES[currentGenre] && GENRES[currentGenre].model === model) return currentGenre;
  return DEFAULT_GENRE_FOR_MODEL[model] || 'family';
}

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

// B-01: Azure has only 2 Bangla neural voices per gender, so the plain
// modulo mapping made the 3rd same-gender character share the 1st
// character's exact voice. Every Gemini voice name now also gets a
// deterministic prosody variant, so characters who share an Azure
// base voice still sound like different people, and the SAME
// character always gets the SAME variant on every line. The variant
// rides in the style string sent to the Azure relay, using the
// keywords the relay already maps to SSML prosody (deep → pitch
// -6%, young → pitch +10%, slow/fast → rate ∓12%): pitch × pace
// gives 9 distinct variants per base voice. The explicit
// "(pitch … semitones, rate …)" tail is there so a future relay can
// honour finer steps; today's relay ignores it.
const AZURE_VARIANTS = [
  {}, { pitch: 'deep', pace: 'slow' }, { pitch: 'young', pace: 'fast' },
  { pitch: 'deep', pace: 'fast' }, { pitch: 'young', pace: 'slow' },
  { pitch: 'deep' }, { pitch: 'young' }, { pace: 'slow' }, { pace: 'fast' },
];
export function azureVoiceVariantFor(voice) {
  const name = String(voice || '');
  if (AZURE_VOICES.female.includes(name) || AZURE_VOICES.male.includes(name)) {
    return { voice: name, pitch: null, pace: null, pitchSemitones: 0, rate: 1, explicit: true };
  }
  const fi = VOICES.female.indexOf(name);
  const mi = VOICES.male.indexOf(name);
  const gender = fi >= 0 ? 'female' : 'male';
  const idx = fi >= 0 ? fi : mi >= 0 ? mi : 0;
  const variant = AZURE_VARIANTS[Math.floor(idx / 2) % AZURE_VARIANTS.length];
  return {
    voice: AZURE_VOICES[gender][idx % AZURE_VOICES[gender].length],
    pitch: variant.pitch || null,
    pace: variant.pace || null,
    pitchSemitones: variant.pitch === 'deep' ? -1 : variant.pitch === 'young' ? 2 : 0,
    rate: variant.pace === 'slow' ? 0.88 : variant.pace === 'fast' ? 1.12 : 1,
    explicit: false,
  };
}

export function azureStyleForVoice(voice, style) {
  const v = azureVoiceVariantFor(voice);
  if (v.explicit || (!v.pitch && !v.pace)) return style || '';
  const parts = [];
  if (v.pitch === 'deep') parts.push('deep voice');
  if (v.pitch === 'young') parts.push('young bright voice');
  if (v.pace === 'slow') parts.push('slow pace');
  if (v.pace === 'fast') parts.push('fast pace');
  const variant = `${parts.join(', ')} (pitch ${v.pitchSemitones > 0 ? '+' : ''}${v.pitchSemitones} semitones, rate ${v.rate})`;
  return style ? `${style}; ${variant}` : variant;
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
const POSE_GUIDE = 'Pose matches the action in the line: idle/talk (speaking), point/wave/handsUp/shrug/hips/arms, think/pray/phone/cry, walk/run (moving), dance, hug, eat (eating/drinking), read (reading/writing), sit/lie, bag, umbrella. Never a random pose.';
const STAGE_RULE = 'SCENE MATCH (mandatory): every scene MUST carry "place" (the exact place in words, e.g. "স্কুলের ক্লাসরুম" / "বাজারের দোকান" / "পুকুরপাড়"), "bg" matching that place, "present" (names of EVERY character physically there — speaker, listener and anyone mentioned as being there; nobody present may be missing), "elements" (animals/props in the scene from: cat,dog,cow,goat,bird,fish,chicken,duck,book,phone,envelope,basket,cup,money,flower,ball,bicycle,boat,tree,umbrella,bag,plate,lamp,key — if the line mentions a cat/boat/book/ball it MUST be listed), and "action" (what the speaker body does: walking/eating/reading/running/sitting/pointing/crying/laughing/talking). Background, cast, elements and pose must all match the dialogue — never a place, person, animal or movement that is not in the line.';
const LOOK_SCHEMA = '{"age":"baby|child|teen|adult|old","female":true|false,"skin":"#hex (South Asian tones)","hair":"short|side|curly|spiky|bald|long|bun|braid|hijab|ghost|mohawk|ponytail|twintails|bob|afro|wavy|undercut|topknot","hairColor":"#hex","outfit":"shirt|tshirt|panjabi|vest|suit|sari|kameez|burka|frock|school|hoodie|jacket|coat|sweater|jersey|apron|doctorcoat|police|army|raincoat|lehenga|gown|kurti|blazer|sareeBlouse","top":"#hex","bottom":"lungi|pants|shorts|pajama|jeans|cargo|skirt|salwar|dhoti|leggings","bottomColor":"#hex","beard":"none|mustache|beard|white|goatee|longbeard|stubble","gamcha":"none|head|shoulder","glasses":true|false,"glassesStyle":"round|square|sunglasses|star","bindi":true|false,"ghost":true|false,"prop":"none|redpen|book|envelope|phone|basket|lathi|torch|mic|bat|cup|money|flower|sword|wand|stethoscope|camera|guitar","body":"slim|normal|strong|round","height":"short|normal|tall","faceShape":"round|oval|square|long","eyes":"round|almond|big|small|dot","brows":"normal|thick|thin|arched|straight","nose":"small|pointed|broad|button","hat":"none|cap|tupi|straw|crown|helmet|headband|flower|turban|chef|witch","hatColor":"#hex","earrings":"none|stud|hoop|jhumka","necklace":"none|chain|pendant|pearl","shoes":"shoe|bare|sandal|sneaker|boot|heel","shoeColor":"#hex","species":"human|cat|dog|cow|goat|bird|robot|alien"}';

// ── QA hardening (2026-12-27): pure helpers, all exported for tests ──
// Live QA showed: malformed JSON with unquoted Bangla values, required
// scenes/genre/character-count ignored, all-narrator dialogue, মা aged
// "old", 3-4 min targets landing at 2:15-2:59, and Arabic-script
// intrusions inside Bengali words. The prompt now states every
// constraint explicitly AND the code post-validates/repairs the reply,
// so a model that ignores the prompt still yields a usable story.

export const AI_JSON_ERROR_BN = 'The AI could not return proper story data — please try again. (আবার চেষ্টা করুন।)';

// Foreign-script ranges that must never appear INSIDE a Bengali word
// (Arabic first — the QA corruption — plus Hebrew/Devanagari/Cyrillic/
// Greek/Thai/CJK/Hangul/Armenian/Georgian). A standalone foreign word
// separated by spaces is left alone (e.g. a quoted Arabic phrase in an
// Islamic story); only intrusions glued to Bengali letters are stripped.
// Devanagari range excludes U+0964/U+0965 (।/॥ danda — Bengali punctuation).
const FOREIGN_SCRIPT = '\\u0590-\\u05FF\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF\\u0900-\\u0963\\u0966-\\u097F\\u0400-\\u04FF\\u0370-\\u03FF\\u0E00-\\u0E7F\\u4E00-\\u9FFF\\uAC00-\\uD7AF\\u0530-\\u058F\\u10A0-\\u10FF';
const BENGALI = '\\u0980-\\u09FF';
const ARABIC_DIGITS = { '٠': '০', '١': '১', '٢': '২', '٣': '৩', '٤': '৪', '٥': '৫', '٦': '৬', '٧': '৭', '٨': '৮', '٩': '৯' };

export function sanitizeBanglaText(text) {
  let s = String(text == null ? '' : text);
  // Arabic-Indic digits / punctuation have honest Bengali equivalents.
  s = s.replace(/[٠-٩]/g, (d) => ARABIC_DIGITS[d] || d).replace(/؟/g, '?').replace(/،/g, ',');
  // Control chars + bidi overrides (keep ZWJ/ZWNJ: Bengali conjuncts need them).
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ' ');
  // Foreign-script run glued to a Bengali letter on either side = intrusion.
  s = s.replace(new RegExp(`([${BENGALI}])[${FOREIGN_SCRIPT}]+`, 'g'), '$1');
  s = s.replace(new RegExp(`[${FOREIGN_SCRIPT}]+([${BENGALI}])`, 'g'), '$1');
  // A foreign run sandwiched between Bengali words with no space left.
  s = s.replace(new RegExp(`[${FOREIGN_SCRIPT}]+`, 'g'), (m, off, whole) => {
    const before = whole.slice(0, off).trimEnd(); const after = whole.slice(off + m.length).trimStart();
    const bnBefore = new RegExp(`[${BENGALI}]$`).test(before);
    const bnAfter = new RegExp(`^[${BENGALI}]`).test(after);
    // Short standalone foreign token inside an otherwise Bengali sentence
    // is corruption, not a quotation (a real quote is a longer phrase).
    return bnBefore && bnAfter && m.length <= 3 ? '' : m;
  });
  return s.replace(/[ \t]+/g, ' ').replace(/ +([,।?!;:])/g, '$1').trim();
}

export function validateBanglaText(text) {
  const s = String(text || ''); const issues = [];
  if (new RegExp(`[${BENGALI}][${FOREIGN_SCRIPT}]|[${FOREIGN_SCRIPT}][${BENGALI}]`).test(s)) issues.push('mixed-script');
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F]/.test(s)) issues.push('control-chars');
  return issues;
}

const bnDigitsToAscii = (s) => String(s || '').replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));

// ── Canonical duration model (single source of truth) ──────────────
// Every panel (AI-story banner, voice panel, scene editor, timeline)
// and the pre-voice scene retiming MUST derive from these constants
// and functions, so they can never show different totals again
// (QA 2026-12-27: banner 2:30.7 vs timeline 2:37.9 vs scene-edit
// 2:38.4 vs final voice 2:58.3 for the same story).
// Calibration from that QA run: the old model (chars/11 + 0.6s/line,
// title/outro excluded in the banner) estimated 150.7s of speech;
// the finished video was 178.3s = title 3.2 + outro 4.5 + clips +
// 0.3s hold per line. Solving chars/CPS + 0.3*lines + 7.7 = 178.3
// gives CPS ≈ 9.1 for any plausible line count (24–30), i.e. real
// Bangla TTS pacing is ~9.1 non-space chars/sec, not 11.
// Live A-Z 2026-12-28: 27 scenes / 25 voiced lines estimated 1:59
// but voiced to 2:17.5 (~13% low; short ~38-char lines, so fixed
// per-clip TTS overhead — lead/trail silence + sentence pauses —
// dominates). Refit as chars/8.6 + 0.3s overhead per line: that
// story estimates ~2:13 (within ~4%); the older long-line QA story
// would now read ~9% high, accepted over a 13% underestimate.
export const BANGLA_CHARS_PER_SEC = 8.6;
export const TTS_LINE_OVERHEAD_SEC = 0.3; // per generated clip, estimate only
// English TTS pacing is faster per character (~150 wpm): non-space
// chars/sec for Latin text, used when lang='en' or a line is mostly
// Latin letters, so English stories are not timed with the Bangla model.
export const ENGLISH_CHARS_PER_SEC = 12.5;
export const ENGLISH_TARGET_CHARS_PER_LINE = 75;
export const SCENE_HOLD_SEC = 0.3; // retimeAll: clip duration + hold
export const LINE_PAUSE_SEC = SCENE_HOLD_SEC; // legacy alias
export const MIN_LINE_SEC = 1.8;
export const TITLE_CARD_SEC = 3.2;
export const OUTRO_CARD_SEC = 4.5;
export const TARGET_CHARS_PER_LINE = 60;

// Spoken characters = non-whitespace characters (the calibration
// above was derived with exactly this definition — do not change
// one without the other).
export const spokenChars = (text) => String(text || '').replace(/\s/g, '').length;

// Predicted on-timeline seconds for ONE spoken line: TTS clip
// estimate + scene hold, floored like the editor retiming.
export function charsPerSecForText(text) {
  const t = String(text || '');
  const latin = (t.match(/[A-Za-z]/g) || []).length;
  const bengali = (t.match(/[\u0980-\u09FF]/g) || []).length;
  return latin > bengali ? ENGLISH_CHARS_PER_SEC : BANGLA_CHARS_PER_SEC;
}

export function estimateLineSeconds(text) {
  return Math.max(MIN_LINE_SEC, spokenChars(text) / charsPerSecForText(text) + TTS_LINE_OVERHEAD_SEC + SCENE_HOLD_SEC);
}

export function estimateDurationSeconds(lines) {
  const texts = (Array.isArray(lines) ? lines : [lines])
    .map((l) => (typeof l === 'string' ? l : (l && l.text) || ''))
    .filter((t) => String(t).trim());
  return Math.round(texts.reduce((n, t) => n + estimateLineSeconds(t), 0) * 10) / 10;
}
export const estimateSpeechSeconds = estimateDurationSeconds;

// Info scenes hold at least this long so the screen can be read.
export function infoFloorSeconds(scene) {
  const raw = scene && scene.info ? scene.info.lines : '';
  const count = Array.isArray(raw) ? raw.length : String(raw || '').split('\n').length;
  return 1.6 + count * 0.6;
}

// Chat scenes hold at least this long so the messages can be read
// (audit C2: a 4-message/97-char chat got only its 3.9s narration =
// 25 chars/s reading demand). ~14 chars/s is a comfortable reading
// pace for short chat bubbles; the 1.2s base covers the phone frame
// appearing before the first bubble is read.
export function chatFloorSeconds(scene) {
  const msgs = scene && scene.chat && Array.isArray(scene.chat.messages) ? scene.chat.messages : [];
  if (!msgs.length) return 0;
  const chars = msgs.reduce((n, m) => n + spokenChars(m && m.text), 0);
  return Math.round((1.2 + chars / 14) * 10) / 10;
}

// Predicted on-timeline seconds for ONE editor/AI scene. With
// clipSeconds (a real generated clip) this is exactly what
// retimeAll assigns; without it, the pre-voice estimate. textOf
// lets the editor strip a "নাম:" speaker prefix before measuring,
// matching the text actually sent to TTS.
export function estimateSceneSeconds(scene, textOf, clipSeconds) {
  const sc = scene || {};
  if (sc.type === 'title') return TITLE_CARD_SEC;
  if (sc.type === 'outro') return OUTRO_CARD_SEC;
  const text = textOf ? textOf(sc.text) : sc.text;
  let d = clipSeconds != null && Number.isFinite(Number(clipSeconds))
    ? Number(clipSeconds) + SCENE_HOLD_SEC
    : estimateLineSeconds(text);
  if (sc.type === 'info') d = Math.max(d, infoFloorSeconds(sc));
  if (sc.type === 'chat') d = Math.max(d, chatFloorSeconds(sc));
  return d;
}

// Estimated finished seconds for a list of AI part scenes, INCLUDING
// info/chat reading floors (audit C1/C17: the part QA estimate used
// to exclude floors, so it disagreed with the preview estimate and
// the duration budget never saw info/chat time at all).
export function estimatePartSeconds(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  let seconds = 0;
  for (const sc of list) {
    if (!sc || sc.type === 'title' || sc.type === 'outro') continue;
    const lines = (sc.lines || []).filter((l) => l && String(l.text || '').trim());
    if (!lines.length && sc.type !== 'info' && sc.type !== 'chat') continue;
    // A scene's lines play back to back; an info/chat floor holds the
    // whole scene, so it replaces (never adds to) a shorter narration.
    const spoken = lines.reduce((n, l) => n + estimateLineSeconds(l.text), 0);
    const floor = sc.type === 'info' ? infoFloorSeconds(sc) : sc.type === 'chat' ? chatFloorSeconds(sc) : 0;
    seconds += Math.max(spoken, floor);
  }
  return Math.round(seconds * 10) / 10;
}

// Whole-story estimate shown in every panel: title + outro + every
// spoken scene, identical to the pre-voice timeline total.
export function estimateScenesDuration(scenes, textOf) {
  const list = Array.isArray(scenes) ? scenes : [];
  let seconds = 0; let lines = 0; let chars = 0;
  list.forEach((sc) => {
    seconds += estimateSceneSeconds(sc, textOf);
    if (sc.type === 'title' || sc.type === 'outro') return;
    const text = String((textOf ? textOf(sc.text) : sc.text) || '').trim();
    if (text) { lines += 1; chars += spokenChars(text); }
  });
  return { seconds: Math.round(seconds * 10) / 10, lines, chars };
}

export function extractExplicitLineRange(idea) {
  const s = bnDigitsToAscii(idea);
  const range = s.match(/(\d{1,3})\s*[-–—]\s*(\d{1,3})\s*(?:টা\s*)?(?:ডায়লগ|ডায়লগ|লাইন|dialogues?|lines?)/i)
    || s.match(/(?:ডায়লগ|ডায়লগ|লাইন|dialogues?|lines?)[^\d]{0,12}(\d{1,3})\s*[-–—]\s*(\d{1,3})/i);
  if (range) {
    const a = +range[1]; const b = +range[2];
    if (a > 0 && b >= a && b <= 300) return { min: a, max: b };
  }
  const single = s.match(/(\d{1,3})\s*(?:টা\s*)?(?:ডায়লগ|ডায়লগ|লাইন|dialogues?|lines?)/i);
  if (single && +single[1] > 0 && +single[1] <= 300) return { min: +single[1], max: +single[1] };
  return null;
}

// Dialogue count derived from the duration target (not a flat
// minutes*11 guess): one ~60-char line ≈ 7.6s of finished video.
// An explicit count in the user's prompt wins, and the per-line length
// instruction then stretches/shrinks so both targets can hold.
// Expected info/chat reading-floor time that sits ON TOP of the
// narration lines already counted in the budget (audit C1: floors
// were outside the budget, so explainer parts told to add 1-3 info
// scenes each silently stretched the video). Only the floor excess
// is reserved — a floor shorter than its narration adds nothing.
export function floorReserveSeconds(minutes, opts = {}) {
  if (Number.isFinite(Number(opts.reserveSeconds))) return Math.max(0, Number(opts.reserveSeconds));
  const mins = Math.max(0.5, Number(minutes) || 3);
  const genre = opts.genre || '';
  const model = opts.model || (GENRES[genre] && GENRES[genre].model) || '';
  if (model === 'village') return 6; // 1-2 chat scenes, ~3s floor excess each
  if (model === 'explainer') return Math.round(mins * 3); // 1-3 info scenes/part
  return 0;
}

export function targetLineCount(minutes, idea, lang, opts = {}) {
  const english = lang === 'en';
  const cps = english ? ENGLISH_CHARS_PER_SEC : BANGLA_CHARS_PER_SEC;
  const lineChars = english ? ENGLISH_TARGET_CHARS_PER_LINE : TARGET_CHARS_PER_LINE;
  const mins = Math.max(0.5, Number(minutes) || 3);
  const targetSeconds = mins * 60;
  // Title/outro cards and info/chat reading floors are part of the
  // finished duration, so the spoken-line budget is what remains.
  const reserveSeconds = floorReserveSeconds(mins, opts);
  const speechSeconds = Math.max(30, targetSeconds - TITLE_CARD_SEC - OUTRO_CARD_SEC - reserveSeconds);
  const perLineSeconds = lineChars / cps + TTS_LINE_OVERHEAD_SEC + LINE_PAUSE_SEC;
  const linesPerMinute = Math.round((60 / perLineSeconds) * 10) / 10;
  const explicit = extractExplicitLineRange(idea);
  if (explicit) {
    const target = Math.round((explicit.min + explicit.max) / 2);
    const charsPerLine = Math.round((speechSeconds / target - LINE_PAUSE_SEC - TTS_LINE_OVERHEAD_SEC) * cps);
    return {
      target, min: explicit.min, max: explicit.max, explicit: true, targetSeconds,
      speechSeconds, reserveSeconds, perLineSeconds, linesPerMinute,
      charsPerLine: Math.max(35, Math.min(95, charsPerLine)),
      warning: charsPerLine > 95 ? 'explicit-count-too-few-for-duration' : charsPerLine < 35 ? 'explicit-count-too-many-for-duration' : null,
    };
  }
  const target = Math.max(6, Math.round(speechSeconds / perLineSeconds));
  return {
    target, min: Math.max(4, Math.ceil(target * 0.85)), max: Math.floor(target * 1.15),
    explicit: false, targetSeconds, speechSeconds, reserveSeconds,
    perLineSeconds, linesPerMinute, charsPerLine: lineChars, warning: null,
  };
}

// Places the user names in their prompt are REQUIRED scenes, mapped to
// editor bg ids. Longest/most-specific phrases first (খেলার মাঠ before
// মাঠ, রেলস্টেশন before স্টেশন, চায়ের দোকান before দোকান).
export const REQUIRED_SCENE_KEYWORDS = [
  ['station', ['রেলস্টেশন', 'রেল স্টেশন', 'railway station', 'train station', 'স্টেশন']],
  ['teastall', ['চায়ের দোকান', 'চা-এর দোকান', 'চায়ের স্টল', 'tea stall', 'teastall']],
  ['ghat', ['নদীর ঘাট', 'নদীঘাট', 'river ghat', 'boat ghat', 'ঘাট']],
  ['mosque', ['মসজিদ', 'mosque']],
  ['madrasa', ['মাদ্রাসা', 'madrasa']],
  ['oldage', ['বৃদ্ধাশ্রম', 'old-age home', 'old age home']],
  ['graveyard', ['কবরস্থান', 'graveyard', 'cemetery']],
  ['playground', ['খেলার মাঠ', 'playground']],
  ['hospital', ['হাসপাতাল', 'hospital']],
  ['school', ['স্কুল', 'বিদ্যালয়', 'school']],
  ['wedding', ['বিয়েবাড়ি', 'বিয়ের বাড়ি', 'wedding house']],
  ['palace', ['রাজবাড়ি', 'প্রাসাদ', 'palace']],
  ['kitchen', ['রান্নাঘর', 'kitchen']],
  ['bedroom', ['শোবার ঘর', 'bedroom']],
  ['living', ['বসার ঘর', 'living room']],
  ['rooftop', ['ছাদ', 'rooftop']],
  ['market', ['বাজার', 'market']],
  ['haat', ['হাট', 'haat']],
  ['pond', ['পুকুরঘাট', 'পুকুর', 'pond']],
  ['field', ['ধানক্ষেত', 'ক্ষেত', 'field']],
  ['office', ['অফিস', 'office']],
  ['shop', ['মুদি দোকান', 'দোকান', 'shop']],
  ['hut', ['খড়ের ঘর', 'কুঁড়েঘর', 'hut']],
  ['yard', ['উঠান', 'উঠোন', 'yard']],
  ['city', ['শহরের রাস্তা', 'city street']],
  ['road', ['গ্রামের রাস্তা', 'village road']],
];

export function detectRequiredScenes(idea) {
  // Mask each matched phrase so a shorter keyword inside it cannot
  // double-match (চায়ের দোকান must not also yield shop, রেলস্টেশন
  // must not also yield a second station, খেলার মাঠ not field).
  let s = String(idea || '').toLowerCase(); const found = [];
  for (const [bg, words] of REQUIRED_SCENE_KEYWORDS) {
    if (!BGS[bg]) continue;
    for (const w of words) {
      const word = w.toLowerCase(); let at = s.indexOf(word);
      while (at >= 0) {
        if (!found.includes(bg)) found.push(bg);
        s = s.slice(0, at) + ' '.repeat(word.length) + s.slice(at + word.length);
        at = s.indexOf(word);
      }
    }
  }
  return found;
}

// Genre words inside the user's own prompt are mandatory tone, even
// when the selected genre key says something else (QA: শিক্ষামূলক/
// নৈতিক asked, plain family drama delivered).
export function detectGenreHints(idea) {
  const s = String(idea || ''); const hints = [];
  if (/শিক্ষামূলক|শিক্ষা|educational|explainer/i.test(s)) hints.push('EDUCATIONAL: the story must clearly teach something step by step through the events/dialogue, not just entertain');
  if (/নৈতিক|নীতিকথা|moral/i.test(s)) hints.push('MORAL: end with one clear moral lesson spoken/shown in the final lines');
  if (/ইসলামিক|islamic/i.test(s)) hints.push('ISLAMIC/MORAL: respectful story about honesty, kindness, patience and family values; no rulings or fatwas');
  if (/কমেডি|হাসির|comedy|funny/i.test(s)) hints.push('COMEDY: light everyday humour with a punchline');
  if (/ভূত|হরর|horror|ghost/i.test(s)) hints.push('HORROR: suspense build-up and a twist, never gore');
  if (/মোটিভেশন|motivational/i.test(s)) hints.push('MOTIVATIONAL: struggle-to-success arc ending with a hopeful lesson');
  return hints;
}

// Strong genre words in the idea map to an actual genre key so the UI can
// offer a one-click switch (genre + model + info-scene rule together),
// instead of only adding a prompt hint (BUG-A5). Null = no strong signal.
export function detectGenreKey(idea) {
  const s = String(idea || '');
  if (/শিক্ষামূলক|educational|explainer/i.test(s)) return 'explainer';
  if (/ইসলামিক|islamic/i.test(s)) return 'islamic';
  if (/নৈতিক|নীতিকথা|moral story/i.test(s)) return 'moral';
  if (/কমেডি|comedy skit/i.test(s)) return 'comedy';
  if (/ভূতের গল্প|হরর গল্প|ghost story|horror story/i.test(s)) return 'horror';
  if (/মোটিভেশনাল|motivational/i.test(s)) return 'motivation';
  if (/গ্রামের গল্প|village story/i.test(s)) return 'village';
  return null;
}

// Tolerant JSON parser for model output. Strict JSON.parse runs first;
// this repairs what QA actually saw — unquoted Bangla values
// ("text":দেহি জুতোট" / "text": রফিক সারা"), single quotes, unquoted
// keys, trailing/missing commas, smart quotes, control chars inside
// strings, unescaped quotes inside dialogue, missing closing quotes,
// code fences/prose around the payload, and truncated output (complete
// objects are salvaged, the incomplete tail pair/element is dropped).
const INCOMPLETE = { incompleteJson: true };
// Objects cut off by truncation: kept at the top level / as a value
// (their complete pairs are salvage), but dropped as array elements
// so an incomplete dialogue object never reaches the story.
const incompleteObjects = new WeakSet();

export function looseParseJson(text) {
  const s = String(text || '').replace(/```(?:json)?/gi, '');
  const start = s.search(/[{[]/);
  if (start < 0) throw new Error(AI_JSON_ERROR_BN);
  let i = start; const n = s.length;
  const skip = () => {
    for (;;) {
      while (i < n && /\s/.test(s[i])) i += 1;
      if (s.startsWith('//', i)) { while (i < n && s[i] !== '\n') i += 1; continue; }
      if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
      return;
    }
  };
  const nextNonWs = (from) => { let j = from; while (j < n && /\s/.test(s[j])) j += 1; return j; };
  function parseString() {
    const quote = s[i]; const close = quote === '“' ? '”' : quote === '‘' ? '’' : quote;
    i += 1; let out = '';
    while (i < n) {
      const c = s[i];
      if (c === '\\') {
        const e = s[i + 1];
        if (e == null) break;
        if (e === 'u' && /^[0-9a-fA-F]{4}$/.test(s.slice(i + 2, i + 6))) { out += String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16)); i += 6; continue; }
        out += { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' }[e] || e; i += 2; continue;
      }
      if (c === close) {
        const j = nextNonWs(i + 1);
        // A quote followed by , } ] : or EOF ends the string; any other
        // quote is an unescaped quote inside the dialogue — keep it.
        if (j >= n || ',}]:'.includes(s[j])) { i += 1; return out; }
        out += '"'; i += 1; continue;
      }
      // Missing closing quote: ,"nextKey": inside a string ends it.
      if (c === ',' && /^\s*,\s*["'][A-Za-z_][\w]*["']\s*:/.test(s.slice(i, i + 60))) return out;
      if (c === '\n') {
        const rest = s.slice(i + 1, i + 80);
        if (/^\s*["'][A-Za-z_][\w]*["']\s*:/.test(rest) || /^\s*[}\]]/.test(rest)) return out;
        out += ' '; i += 1; continue;
      }
      // eslint-disable-next-line no-control-regex
      out += /[\u0000-\u001F\u007F]/.test(c) ? ' ' : c; i += 1;
    }
    throw INCOMPLETE;
  }
  function parseUnquoted(context) {
    const from = i;
    while (i < n) {
      const c = s[i];
      if (c === '}' || c === ']') break;
      if (c === '"' || c === '”') {
        const j = nextNonWs(i + 1);
        if (j >= n || ',}]'.includes(s[j])) { const v = s.slice(from, i); i += 1; return finishUnquoted(v); }
      }
      if (c === ',') {
        if (context === 'array') break;
        if (/^\s*,\s*(?:["'][A-Za-z_][\w]*["']\s*:|[}\]{[])/.test(s.slice(i, i + 60))) break;
      }
      if (c === '\n' && /^\s*["'][A-Za-z_][\w]*["']\s*:/.test(s.slice(i + 1, i + 80))) break;
      i += 1;
    }
    if (i >= n && context !== 'root') {
      // Truncated unquoted tail: keep it only if it looks complete
      // (ends with sentence punctuation); otherwise salvage drops it.
      const v = s.slice(from, i).trim();
      if (!/[।?!.…]$/.test(v)) throw INCOMPLETE;
      return finishUnquoted(v);
    }
    return finishUnquoted(s.slice(from, i));
  }
  function finishUnquoted(raw) {
    const v = String(raw).trim().replace(/^["'“‘]|["'”’]$/g, '').trim();
    if (v === '') return undefined;
    if (/^(true|false)$/i.test(v)) return v.toLowerCase() === 'true';
    if (/^(null|none|undefined)$/i.test(v)) return null;
    if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v);
    return v;
  }
  function parseValue(context) {
    skip();
    if (i >= n) throw INCOMPLETE;
    const c = s[i];
    if (c === '{') return parseObject();
    if (c === '[') return parseArray();
    if (c === '"' || c === "'" || c === '“' || c === '‘') return parseString();
    return parseUnquoted(context);
  }
  function parseObject() {
    i += 1; const obj = {};
    for (;;) {
      skip();
      if (i >= n) return obj;
      if (s[i] === '}') { i += 1; return obj; }
      if (s[i] === ',') { i += 1; continue; }
      let key;
      try {
        if (s[i] === '"' || s[i] === "'" || s[i] === '“' || s[i] === '‘') key = parseString();
        else { const m = s.slice(i).match(/^[^:,}]+/); if (!m) { i += 1; continue; } key = m[0].trim().replace(/^["']|["']$/g, ''); i += m[0].length; }
      } catch (e) { if (e === INCOMPLETE) { incompleteObjects.add(obj); return obj; } throw e; }
      skip();
      if (s[i] === ':') i += 1;
      let value;
      try { value = parseValue('object'); } catch (e) { if (e === INCOMPLETE) { incompleteObjects.add(obj); return obj; } throw e; }
      if (key && value !== undefined) obj[key] = value;
    }
  }
  function parseArray() {
    i += 1; const arr = [];
    for (;;) {
      skip();
      if (i >= n) return arr;
      if (s[i] === ']') { i += 1; return arr; }
      if (s[i] === ',') { i += 1; continue; }
      let value;
      try { value = parseValue('array'); } catch (e) { if (e === INCOMPLETE) return arr; throw e; }
      if (value && typeof value === 'object' && incompleteObjects.has(value)) return arr;
      if (value !== undefined) arr.push(value);
    }
  }
  const result = parseValue('root');
  if (!result || typeof result !== 'object' || (Array.isArray(result) ? !result.length : !Object.keys(result).length)) {
    throw new Error(AI_JSON_ERROR_BN);
  }
  return result;
}

export function parseJson(text) {
  if (text && typeof text === 'object') return text;
  const s = String(text || '').replace(/```(?:json)?/gi, '');
  const a = s.search(/[{[]/);
  if (a >= 0) {
    const b = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'));
    if (b > a) {
      const body = s.slice(a, b + 1);
      try { return JSON.parse(body); } catch { /* fall through to repair */ }
      try {
        return JSON.parse(body
          .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
          // eslint-disable-next-line no-control-regex
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
          .replace(/,\s*([}\]])/g, '$1'));
      } catch { /* fall through to loose parser */ }
    }
  }
  return looseParseJson(s);
}

// One repair retry: a parse/shape failure is sent back to the provider
// (the router may land on the next provider/key) with the broken text
// and, for shape failures, the original task. Only after that fails
// does the user see an honest Bangla error — never a raw SyntaxError.
export async function parseWithRepairRetry(text, repairFn, validate) {
  let firstError = null;
  try {
    const parsed = parseJson(text);
    const problem = validate ? validate(parsed) : null;
    if (!problem) return parsed;
    firstError = new Error(problem);
  } catch (e) { firstError = e; }
  if (!repairFn) throw new Error(AI_JSON_ERROR_BN);
  const fixedText = await repairFn(firstError);
  try {
    const parsed = parseJson(fixedText);
    const problem = validate ? validate(parsed) : null;
    if (problem) throw new Error(problem);
    return parsed;
  } catch { throw new Error(AI_JSON_ERROR_BN); }
}

export function stoppedError() {
  const err = new Error('Stopped (থামানো হয়েছে)');
  err.name = 'AbortError';
  return err;
}
export const isStoppedError = (err) => !!err && (err.name === 'AbortError' || /Stopped \(থামানো/.test(String(err.message || '')));

async function ask(prompt, maxTokens = 6000, onNote, validate, signal) {
  const throwIfStopped = () => { if (signal && signal.aborted) throw stoppedError(); };
  const call = async (p, tokens) => {
    throwIfStopped();
    const request = runVisionAi(p, PNG1, 'image/png', { maxTokens: tokens, onFallback: (f) => onNote && onNote(`${f.from} → ${f.to}`) });
    let result;
    if (signal && typeof signal.addEventListener === 'function') {
      result = await Promise.race([
        request,
        new Promise((_, reject) => signal.addEventListener('abort', () => reject(stoppedError()), { once: true })),
      ]);
    } else {
      result = await request;
    }
    throwIfStopped();
    const { text, provider } = result;
    if (onNote) onNote(`AI: ${provider}`);
    return text;
  };
  const text = await call(prompt, maxTokens);
  throwIfStopped();
  return parseWithRepairRetry(text, async (err) => {
    throwIfStopped();
    if (onNote) onNote('AI-র উত্তর ঠিক করা হচ্ছে…');
    const shapeProblem = err && err.message && err.message !== AI_JSON_ERROR_BN;
    const repairPrompt = shapeProblem
      ? `Your previous answer was incomplete or wrong: ${err.message}. Redo the task below and return ONLY one valid JSON object. Every string value MUST be wrapped in double quotes (including Bangla text), no trailing commas, no code fences, no explanation.\n\nTASK:\n${prompt}\n\nPREVIOUS ANSWER:\n${String(text).slice(0, 6000)}`
      : `Fix the following broken JSON and return ONLY the corrected valid JSON, preserving all content exactly. Every string value MUST be wrapped in double quotes (including Bangla text, e.g. "text":"দেহি জুতোট"), escape inner quotes, no trailing commas, no code fences, no explanation.\n\n${String(text).slice(0, 12000)}`;
    return call(repairPrompt, maxTokens);
  }, validate);
}

// ── Post-validation / repair of model output ──
const AGE_VALUES = ['child', 'teen', 'adult', 'old'];

// Age from role/name wins over the model's look.age (QA: মা came back
// "old"/বৃদ্ধ). Only grandparents / explicitly elderly roles are old;
// parents and other adult relations are adult.
export function inferCharacterAge(name, role, lookAge) {
  const who = `${name || ''} ${role || ''}`;
  if (/দাদি|দাদা|নানা|নানি|বৃদ্ধ|বুড়ো|বুড়ি|বয়স্ক|বয়সী|grandmother|grandfather|grandma|grandpa|elderly|aged|old man|old woman/i.test(who)) return 'old';
  if (/শিশু|বাচ্চা|ছোট্ট|toddler|baby|child/i.test(who)) return 'child';
  if (/কিশোর|কিশোরী|স্কুলছাত্র|স্কুলছাত্রী|teen|schoolboy|schoolgirl/i.test(who)) return 'teen';
  if (/মা|আম্মা|আম্মু|বাবা|আব্বা|আব্বু|মামা|মামি|খালা|খালু|চাচা|চাচি|ফুপু|ফুপা|শিক্ষক|শিক্ষিকা|স্যার|ম্যাডাম|mother|father|uncle|aunt|teacher/i.test(who)) return 'adult';
  return AGE_VALUES.includes(lookAge) ? lookAge : 'adult';
}

// AI look objects are untrusted: keep only known fields with values the
// editor/drawing code actually supports. An AI-returned id/voice/name in
// look must never survive into a character (duplicate-id risk), invalid
// enums would make the editor select lie about the stored value, and
// invalid colours break the colour inputs.
const LOOK_COLOR_DEFAULTS = { skin: '#eec39a', hairColor: '#1b1410', top: '#e9e4d8', bottomColor: '#3e5c8a' };
export function sanitizeLook(rawLook) {
  const look = rawLook && typeof rawLook === 'object' ? rawLook : {};
  const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);
  const color = (v, fallback) => (/^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : fallback);
  return {
    age: pick(look.age, AGES, 'adult'),
    female: !!look.female,
    skin: color(look.skin, LOOK_COLOR_DEFAULTS.skin),
    hair: pick(look.hair, HAIR, 'short'),
    hairColor: color(look.hairColor, LOOK_COLOR_DEFAULTS.hairColor),
    outfit: pick(look.outfit, OUTFITS, 'shirt'),
    top: color(look.top, LOOK_COLOR_DEFAULTS.top),
    bottom: pick(look.bottom, BOTTOMS, 'lungi'),
    bottomColor: color(look.bottomColor, LOOK_COLOR_DEFAULTS.bottomColor),
    beard: pick(look.beard, BEARDS, 'none'),
    gamcha: pick(look.gamcha, ['none', 'head', 'shoulder'], 'none'),
    glasses: !!look.glasses,
    bindi: !!look.bindi,
    ghost: !!look.ghost,
    prop: pick(look.prop, PROPS, 'none'),
    body: pick(look.body, BODIES, 'normal'),
    height: pick(look.height, HEIGHTS, 'normal'),
    faceShape: pick(look.faceShape, FACE_SHAPES, 'round'),
    eyes: pick(look.eyes, EYE_STYLES, 'round'),
    brows: pick(look.brows, BROW_STYLES, 'normal'),
    nose: pick(look.nose, NOSE_STYLES, 'small'),
    hat: pick(look.hat, HATS, 'none'),
    hatColor: color(look.hatColor, '#2a7a8c'),
    glassesStyle: pick(look.glassesStyle, GLASSES_STYLES, 'round'),
    earrings: pick(look.earrings, EARRINGS, 'none'),
    necklace: pick(look.necklace, NECKLACES, 'none'),
    shoes: pick(look.shoes, SHOES, 'shoe'),
    shoeColor: color(look.shoeColor, '#3b2a20'),
    species: pick(look.species, SPECIES, 'human'),
  };
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export const toBnDigits = (n) => String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

// "বাবা" -> "বাবা ২" -> "বাবা ৩": copying a copy never yields "X ২ ২",
// and the result is always free among existingNames (BUG-A16).
export function uniqueCharName(name, existingNames) {
  const used = new Set((existingNames || []).map((n) => String(n || '').trim()));
  // B13: ':' in a name breaks stripName/script speaker parsing, and an
  // empty name must become plain 'Character', not 'Character ২'.
  const cleaned = String(name || '').replace(/[:：]/g, ' ').replace(/\s+/g, ' ').trim();
  const base = cleaned.replace(/\s+[০-৯0-9]+$/, '') || 'Character';
  if (!used.has(base) && (cleaned === base || !cleaned)) return base;
  for (let i = 2; i < 100; i += 1) {
    const candidate = `${base} ${toBnDigits(i)}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${base} ${toBnDigits(100)}`;
}

// First voice in the pool nobody else uses; only cycles when the whole
// pool is taken, so duplicates are the last resort (BUG-A16).
export function pickUnusedVoice(pool, usedVoices, seed = 0) {
  const used = new Set(usedVoices || []);
  const free = (pool || []).find((v) => !used.has(v));
  if (free) return free;
  return pool && pool.length ? pool[Math.abs(seed) % pool.length] : 'Charon';
}


// ── Voice casting by character (2026-12-31 user report) ─────────────
// "Voice er sathe character mile na": casting used to be the first
// unused voice in the gender pool + whatever voiceStyle the AI wrote
// (often empty, sometimes an old-man style on a child). Casting is now
// deterministic from age/gender/species/role: the pool, the offset
// inside it and the style all follow the character, the narrator's
// voice is reserved, and every character gets a distinct voice.
export function castVoiceStyleFor(c = {}) {
  const look = c.look || c;
  const age = look.age || c.age || 'adult';
  const female = look.female != null ? !!look.female : c.female != null ? !!c.female : c.gender === 'female';
  const species = look.species || c.species || 'human';
  const who = `${c.name || ''} ${c.role || ''}`;
  if (look.ghost || c.ghost) return 'eerie whispering ghost, slow, unsettling, higher pitch';
  if (species === 'cat') return 'playful cute cat-like voice, bright, higher pitch, cheerful';
  if (species === 'dog') return 'loyal friendly dog-like voice, warm, energetic';
  if (species === 'cow') return 'deep slow gentle cow-like voice, low pitch, calm';
  if (species === 'goat') return 'young playful goat-like voice, bright, slightly nasal';
  if (species === 'bird') return 'bright chirpy bird-like voice, higher pitch, fast and cheerful';
  if (species === 'robot') return 'robotic, flat, mechanical, monotone';
  if (species === 'alien') return 'strange alien voice, thin, curious, slightly echoing';
  if (age === 'baby') return 'baby voice, very young, soft babbling, higher pitch';
  if (age === 'child') return female ? 'young girl, bright, playful, higher pitch' : 'young boy, bright, playful, higher pitch';
  if (age === 'teen') return female ? 'young teen girl, energetic, natural, bright' : 'young teen boy, energetic, natural';
  if (age === 'old') return female ? 'elderly woman, warm, slow, gentle, soft' : 'elderly man, deep, slow, gentle, warm';
  if (/শিক্ষক|শিক্ষিকা|স্যার|ম্যাডাম|teacher/i.test(who)) return female ? 'calm clear woman teacher, patient' : 'calm clear man teacher, patient, deep';
  if (/ডাক্তার|নার্স|doctor|nurse/i.test(who)) return female ? 'kind professional woman doctor, calm, clear' : 'kind professional man doctor, calm, clear, deep';
  if (/দোকানদার|ফেরিওয়ালা|shopkeeper|seller/i.test(who)) return female ? 'cheerful woman shopkeeper, lively' : 'cheerful man shopkeeper, lively, warm';
  if (/পুলিশ|সৈনিক|police|soldier/i.test(who)) return 'firm authoritative voice, deep, clear';
  if (/রাজা|বাদশা|king/i.test(who)) return 'royal deep commanding man, slow, proud';
  if (/রানী|রাজকন্যা|queen|princess/i.test(who)) return 'graceful royal woman, soft, proud';
  if (/মা|আম্মা|mother/i.test(who)) return 'soft caring mother, warm, gentle';
  if (/বাবা|আব্বা|father/i.test(who)) return 'warm caring father, deep, gentle';
  return female ? 'warm adult woman, natural, clear' : 'warm adult man, natural, clear';
}
const voiceHash = (str) => { let h = 7; const t = String(str || ''); for (let i = 0; i < t.length; i += 1) h = (h * 31 + t.charCodeAt(i)) % 9973; return h; };
// Pick this character's voice: right pool for age/gender/species,
// deterministic offset (same character → same voice family), never
// the narrator's voice, never another character's while a free one
// exists in the pool.
export function castVoiceForCharacter(c = {}, usedVoices = [], narratorVoice = '') {
  const look = c.look || c;
  const age = look.age || c.age || 'adult';
  const female = look.female != null ? !!look.female : c.female != null ? !!c.female : c.gender === 'female';
  const species = look.species || c.species || 'human';
  let pool;
  if (look.ghost || c.ghost || age === 'baby' || age === 'child' || species === 'cat' || species === 'bird') pool = VOICES.female;
  else if (species === 'cow' || species === 'robot') pool = VOICES.male;
  else pool = female ? VOICES.female : VOICES.male;
  const used = new Set([...(usedVoices || []), ...(narratorVoice ? [narratorVoice] : [])]);
  const offset = voiceHash(`${c.name || ''}|${age}|${species}|${female ? 'f' : 'm'}`) % pool.length;
  for (let k = 0; k < pool.length; k += 1) {
    const v = pool[(offset + k) % pool.length];
    if (!used.has(v)) return { voice: v, voiceStyle: castVoiceStyleFor(c) };
  }
  return { voice: pool[offset], voiceStyle: castVoiceStyleFor(c) };
}
// An AI voiceStyle that contradicts the character (old man on a
// child, woman on a man, human on an animal) is replaced; a fitting
// custom style is kept.
export function repairVoiceStyle(c = {}, style = '') {
  const st = String(style || '').trim();
  const want = castVoiceStyleFor(c);
  if (!st) return want;
  const look = c.look || c; const age = look.age || c.age || 'adult';
  const female = look.female != null ? !!look.female : c.gender === 'female';
  const species = look.species || c.species || 'human';
  if (species !== 'human' && !new RegExp(species, 'i').test(st)) return want;
  if ((age === 'baby' || age === 'child') && /old|elderly|deep|adult|man|woman/i.test(st)) return want;
  if (age === 'old' && /young|child|teen|bright/i.test(st)) return want;
  if (female && /\b(man|father|boy|male)\b/i.test(st) && !/woman|mother|girl|female/i.test(st)) return want;
  if (!female && age !== 'baby' && age !== 'child' && /\b(woman|mother|girl|female)\b/i.test(st)) return want;
  return st;
}

const PAD_CHARACTERS = [
  { name: 'বন্ধু', role: 'প্রধান চরিত্রের কাছের বন্ধু', gender: 'male', voiceStyle: 'warm friendly young man', look: { age: 'adult', female: false, hair: 'side', outfit: 'shirt', beard: 'none' } },
  { name: 'প্রতিবেশী', role: 'পাশের বাড়ির প্রতিবেশী', gender: 'female', voiceStyle: 'kind middle-aged woman', look: { age: 'adult', female: true, hair: 'bun', outfit: 'sari', beard: 'none' } },
  { name: 'শিক্ষক', role: 'স্কুলের শিক্ষক', gender: 'male', voiceStyle: 'calm clear teacher', look: { age: 'adult', female: false, hair: 'short', outfit: 'panjabi', beard: 'mustache', glasses: true } },
  { name: 'ছোট বোন', role: 'পরিবারের ছোট মেয়ে', gender: 'female', voiceStyle: 'bright young girl', look: { age: 'teen', female: true, hair: 'braid', outfit: 'kameez', beard: 'none' } },
  { name: 'দোকানদার', role: 'মুদি দোকানের মালিক', gender: 'male', voiceStyle: 'cheerful shopkeeper', look: { age: 'adult', female: false, hair: 'short', outfit: 'shirt', beard: 'beard' } },
  { name: 'দাদি', role: 'পরিবারের বয়স্ক দাদি', gender: 'female', voiceStyle: 'soft elderly grandmother', look: { age: 'old', female: true, hair: 'bun', outfit: 'sari', beard: 'none', glasses: true } },
];

// Exactly the requested character count: pad with sensible defaults or
// trim the excess, fix ages/gender-look mismatches, sanitise text.
export function normalizeCharacters(rawChars, nChars) {
  const list = (Array.isArray(rawChars) ? rawChars : [])
    .filter((c) => c && String(c.name || '').trim())
    .map((c) => {
      const rawLook = c.look || {};
      const look = sanitizeLook(rawLook);
      const name = sanitizeBanglaText(c.name);
      const role = sanitizeBanglaText(c.role || '');
      // Female inference must not substring-match: মামুন/মাহমুদ contain মা
      // but are male names. Relation words count only as whole words.
      const female = rawLook.female != null ? !!rawLook.female
        : c.gender === 'female' || /(^|[\s/,-])(মা|আম্মা|আম্মু|দাদি|নানি|খালা|ফুপু|চাচি|মামি|বোন|মেয়ে|বউ|স্ত্রী)([\s/,-]|$)|\b(mother|grandmother|sister|wife|daughter)\b/i.test(`${name} ${role}`);
      look.female = female;
      look.age = inferCharacterAge(name, role, look.age);
      if (female) { look.beard = 'none'; if (look.age === 'old' && (!look.hair || look.hair === 'bald')) look.hair = 'bun'; }
      if (look.age === 'old' && !female && look.beard && look.beard !== 'none' && look.beard !== 'white') look.beard = 'white';
      return { ...c, name, role, gender: female ? 'female' : 'male', look, voiceStyle: repairVoiceStyle({ name, role, gender: female ? 'female' : 'male', look }, sanitizeBanglaText(c.voiceStyle || '')) };
    });
  // B3: Auto ('auto'/missing) is clamped to the promised 2-5 in code,
  // not just in the prompt; an explicit count keeps the 1-6 contract
  // (single AI character passes 1).
  const reqChars = Number(nChars);
  const wanted = Number.isFinite(reqChars) && reqChars > 0
    ? Math.max(1, Math.min(6, Math.round(reqChars)))
    : Math.max(2, Math.min(5, list.length || 2));
  const trimmed = list.slice(0, wanted);
  // Duplicate names make speaker matching first-match-only: uniquify.
  const seenNames = [];
  trimmed.forEach((c) => { c.name = uniqueCharName(c.name, seenNames); seenNames.push(c.name); });
  const used = new Set(trimmed.map((c) => c.name));
  for (const pad of PAD_CHARACTERS) {
    if (trimmed.length >= wanted) break;
    if (used.has(pad.name)) continue;
    used.add(pad.name);
    trimmed.push({ ...pad, look: { ...pad.look } });
  }
  let extra = 2;
  while (trimmed.length < wanted) {
    const name = `চরিত্র ${extra}`; extra += 1;
    if (used.has(name)) continue;
    used.add(name);
    trimmed.push({ name, role: 'গল্পের চরিত্র', gender: 'male', voiceStyle: 'natural voice', look: { age: 'adult', female: false, hair: 'short', outfit: 'shirt', beard: 'none' } });
  }
  return trimmed;
}

// SEO is generated with the outline but is PROVISIONAL until every
// story part has succeeded — QA showed SEO on screen for a failed
// story. UI contract: apply seo only via seoForCompletedStory() after
// all parts ingest OK (or check outline.storyComplete), never straight
// from the outline. Extra fields are ignored by older UI code.
export function seoForCompletedStory(outline, storyOk) {
  if (!storyOk || !outline || !outline.seo) return null;
  const { description, tags } = outline.seo;
  if (!description && !(tags && tags.length)) return null;
  return { description: description || '', tags: Array.isArray(tags) ? tags : [] };
}
export const finalizeOutlineSeo = seoForCompletedStory;

// The prompt asks for exactly ceil(target/22) parts, but the reply's part
// count was never enforced: 1 part for a 15-minute target meant one part
// had to produce ~129 lines in a single reply. Split long parts (summary
// halves, or a marked continuation) and merge excess parts so the count
// always matches the duration plan; summaries are preserved, not dropped.
export function enforcePartCount(parts, desired) {
  const want = Math.max(1, Math.round(desired) || 1);
  let list = (Array.isArray(parts) ? parts : []).filter((x) => x && typeof x === 'object');
  if (!list.length) list = [{ summary: '', bg: 'yard', light: 'day' }];
  while (list.length > want) {
    const a = list[list.length - 2]; const b = list[list.length - 1];
    list = [...list.slice(0, -2), { ...a, summary: [a.summary, b.summary].filter(Boolean).join(' ') }];
  }
  while (list.length < want) {
    let idx = 0; let longest = -1;
    list.forEach((part, i) => { const len = String(part.summary || '').length; if (len > longest) { longest = len; idx = i; } });
    const part = list[idx];
    const sentences = String(part.summary || '').split(/(?<=[।.!?])\s+/).filter(Boolean);
    let first; let second;
    if (sentences.length >= 2) {
      const mid = Math.ceil(sentences.length / 2);
      first = sentences.slice(0, mid).join(' ');
      second = sentences.slice(mid).join(' ');
    } else {
      first = part.summary || '';
      second = `Continue directly from the previous part: ${part.summary || 'the story continues'}`;
    }
    list = [...list.slice(0, idx), { ...part, summary: first }, { ...part, summary: second }, ...list.slice(idx + 1)];
  }
  return list;
}

export function normalizeOutline(raw, args = {}) {
  const o = raw && typeof raw === 'object' ? raw : {};
  let genre = GENRES[args.genre] ? args.genre : (GENRES[o.genre] ? o.genre : 'family');
  if (args.genre === 'auto' && genre === 'village') genre = 'family'; // AUTO never silently switches to the Village reel model
  const minutes = Number(args.minutes) || Math.max(1, Math.min(5, Number(o.minutes) || 3));
  const idea = args.idea != null ? String(args.idea) : String(o.idea || '');
  const requiredScenes = detectRequiredScenes(idea);
  const genreHints = detectGenreHints(idea);
  const lines = targetLineCount(minutes, idea, args.lang, { genre, model: args.model });
  const warnings = [];
  if (lines.warning) warnings.push(lines.warning);
  const characters = normalizeCharacters(o.characters, args.nChars);
  let parts = (Array.isArray(o.parts) ? o.parts : []).filter((p) => p && (p.summary || p.bg));
  if (!parts.length) parts = [{ summary: sanitizeBanglaText(idea) || 'গল্পের শুরু থেকে শেষ পর্যন্ত।', bg: requiredScenes[0] || 'yard', light: 'day' }];
  parts = enforcePartCount(parts, Math.max(1, Math.ceil(lines.target / 22)));
  parts = parts.map((p, idx) => {
    const mine = requiredScenes.filter((_, k) => k % parts.length === idx);
    let summary = sanitizeBanglaText(p.summary || '');
    for (const bg of mine) {
      if (!summary.includes(bg)) summary += ` [অবশ্যই এই পর্বে "${BGS[bg]}" দৃশ্য থাকবে, bg: "${bg}"]`;
    }
    return {
      ...p, summary, requiredBgs: mine,
      bg: mine[0] || (BGS[p.bg] ? p.bg : 'yard'),
      light: ['day', 'evening', 'night', 'lantern', 'horror', 'flashback'].includes(p.light) ? p.light : 'day',
    };
  });
  const title = sanitizeBanglaText(o.title || '');
  const seoRaw = o.seo && typeof o.seo === 'object' ? o.seo : null;
  const seo = title && seoRaw ? {
    description: sanitizeBanglaText(seoRaw.description || ''),
    tags: (Array.isArray(seoRaw.tags) ? seoRaw.tags : []).map((t) => sanitizeBanglaText(t)).filter(Boolean).slice(0, 12),
  } : null;
  return {
    ...o,
    title,
    hook: sanitizeBanglaText(o.hook || ''),
    characters,
    parts,
    thumbnail: o.thumbnail ? { title: sanitizeBanglaText(o.thumbnail.title || ''), sub: sanitizeBanglaText(o.thumbnail.sub || '') } : o.thumbnail,
    seo,
    seoProvisional: true,
    storyComplete: false,
    genre,
    lang: args.lang || o.lang || 'dhaka',
    genreBn: GENRES[genre].bn,
    genreHints,
    model: (args.genre === 'auto' ? null : args.model) || GENRES[genre].model,
    minutes,
    nChars: characters.length,
    idea,
    requiredScenes,
    targetLines: lines,
    requirements: { genre, genreBn: GENRES[genre].bn, genreHints, minutes, nChars: characters.length, requiredScenes, targetLines: lines },
    warnings,
  };
}

const isNarratorName = (speaker) => !speaker || /^(narrator|ন্যারেটর|বর্ণনাকারী|বর্ণনা)$/i.test(String(speaker).trim());

// Word-boundary name mention (audit C6): raw substring matching put
// মা on screen for আমার/মাছ/মামা/সময় and রাফি for রাফিক. A name counts
// only at a word start (previous char is not a Bengali/Latin letter),
// optionally carrying a Bangla case/particle suffix (মা → মাকে/মায়ের/
// মার/মারা/মাদের, বাবা → বাবার), and must end at a word boundary.
const BN_NAME_SUFFIX = '(?:দেরকে|দের|গুলো|গুলা|খানা|য়ের|কে|রা|র|টা|টি|ও|ই|তো|য়|তে)?';
const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function mentionsName(text, name) {
  const t = String(text || ''); const nm = String(name || '').trim();
  if (!t || !nm) return false;
  const re = new RegExp(`(?<![\\u0980-\\u09FFA-Za-z0-9])${escapeRegExp(nm)}${BN_NAME_SUFFIX}(?![\\u0980-\\u09FFA-Za-z0-9])`);
  return re.test(t);
}
export function mentionedNames(text, names) {
  return (names || []).filter((nm) => mentionsName(text, nm));
}

// Reported speech inside narration: আব্বা শুধু বললেন, "তুই খাইছস তো?"
// তারপর চুপ করে গেলেন। — the quote is reported BY the narrator, so the
// line must stay narrator (audit C13), not become a character speaking
// the whole narration sentence in first person.
const REPORTED_SPEECH = /(বললেন|বললো|বলল|বলেন|বলছিলেন|বলছিল|কইলেন|কইলো|কইল|জিজ্ঞেস করলেন|জিজ্ঞেস করল|জিজ্ঞাসা করলেন|শুধালেন|চিৎকার করে|ডেকে বলল|বলে উঠলেন|বলে উঠল|তারপর|এরপর|চুপ করে|said|asked|replied|whispered|shouted)/i;
export function hasReportedSpeech(text) {
  const t = String(text || '');
  if (!/["“”]/.test(t)) return false;
  const outside = t.replace(/"[^"]*"|“[^”]*”/g, ' ');
  return REPORTED_SPEECH.test(outside);
}
export function quoteCoverage(text) {
  const t = String(text || '').trim();
  if (!t) return 0;
  const quoted = [...t.matchAll(/"([^"]*)"|“([^”]*)”/g)]
    .reduce((n, m) => n + spokenChars(m[1] || m[2] || ''), 0);
  return quoted / Math.max(1, spokenChars(t));
}

// Dialogue-like = spoken TO someone, not told ABOUT events:
// second-person address, questions/imperatives, vocatives, or a line
// that IS a quote (quote covers most of the line with no narration
// around it). Narration merely REPORTING a quote stays narrator.
export function isDialogueLike(text, charNames = []) {
  const t = String(text || '').trim();
  if (!t) return false;
  // Narration reporting a quote is narration, even though the quoted
  // words contain তুই/? — those belong to the reported speaker.
  if (hasReportedSpeech(t)) return false;
  if (/["“”]/.test(t) && quoteCoverage(t) >= 0.6) return true;
  if (charNames.some((nm) => nm && (t.startsWith(`${nm},`) || t.startsWith(`${nm}，`) || t.includes(`ও ${nm}`) || t.includes(`${nm} শোনো`) || t.includes(`${nm} দেখো`)))) return true;
  if (/(তুমি|তুই|আপনি|তোমার|তোর|আপনার|তোমাকে|তোকে|আপনাকে)/.test(t) && /[?!।]$/.test(t)) return true;
  if (/^(শোনো|দেখো|এসো|আসো|যাও|দাও|বলো|বল|থামো|দাঁড়াও|চলো|খাও|নাও|করো|হও|আয়|দে|নে)\b/.test(t)) return true;
  if (/(কোথায়|কেন|কীভাবে|কেমন আছো|কী করছো|কি করছো|যাবা|যাবে|আসবা|খাইছো|খেয়েছো)\s*\?/.test(t)) return true;
  if (/আমি\s+(তোমাকে|তোকে|আপনাকে|তোমার|তোর)/.test(t)) return true;
  return false;
}

const isNarrationLike = (text) => /^(একদিন|একদা|তারপর|এরপর|সেদিন|সেইদিন|হঠাৎ|শেষে|অবশেষে|কয়েকদিন|পরদিন|সকালে|রাতে|সন্ধ্যায়|তখন|এদিকে|ওদিকে|বছর|মাস)/.test(String(text || '').trim());

// Non-village stories must not come back all-narrator single-voice
// (QA). Dialogue-like narrator lines go to a character; if the model
// still left >70% narrator, alternating middle lines are reassigned
// to the scene cast (hook + narration transitions stay narrator).
// Village model is narration-only by design and is exempt.
export function reassignNarratorLines(scenes, characters, opts = {}) {
  if (opts.village) return scenes;
  const names = (characters || []).map((c) => c.name).filter(Boolean);
  if (!names.length) return scenes;
  let total = 0; let narrator = 0; let turn = 0;
  const pickSpeaker = (scene, line) => {
    const castNames = (scene.cast || []).map((k) => k.name).filter((nm) => names.includes(nm));
    const pool = castNames.length ? castNames : names;
    // Vocative: "রফিক, তুমি কোথায়?" is spoken BY someone else.
    const addressed = names.find((nm) => line.text.startsWith(`${nm},`) || line.text.includes(`ও ${nm}`));
    if (addressed) {
      const choices = pool.filter((nm) => nm !== addressed);
      const use = choices.length ? choices : pool;
      const chosen = use[turn % use.length]; turn += 1;
      return chosen;
    }
    // Reassign by mention (audit C13): a line ABOUT মা goes to মা, not
    // to whoever is next in rotation. First mentioned cast member
    // wins; rotation is only the fallback when nobody is mentioned.
    const mentioned = mentionedNames(line.text, names);
    if (mentioned.length) return mentioned[0];
    const chosen = pool[turn % pool.length]; turn += 1;
    return chosen;
  };
  for (const scene of scenes) {
    if (scene.type === 'chat' || scene.type === 'info') continue;
    for (const line of scene.lines || []) {
      total += 1;
      if (isNarratorName(line.speaker)) {
        narrator += 1;
        if (isDialogueLike(line.text, names)) { line.speaker = pickSpeaker(scene, line); narrator -= 1; }
      }
    }
  }
  if (total >= 4 && narrator / total > 0.7) {
    let seen = 0;
    for (const scene of scenes) {
      if (scene.type === 'chat' || scene.type === 'info') continue;
      for (const line of scene.lines || []) {
        seen += 1;
        if (narrator / total <= 0.5) break;
        // Reported speech (narration quoting someone) is narration,
        // never force-reassigned into a character's mouth (C13).
        if (!isNarratorName(line.speaker) || seen === 1 || isNarrationLike(line.text) || hasReportedSpeech(line.text)) continue;
        line.speaker = pickSpeaker(scene, line); narrator -= 1;
      }
    }
  }
  return scenes;
}

// Remap scene backgrounds so every required bg appears at least once.
// Missing bgs take over spread-out story scenes (never a chat/info
// scene); a lone multi-line scene is split so places can differ.
export function ensureRequiredScenes(scenes, requiredBgs) {
  const required = [...new Set((requiredBgs || []).filter((bg) => BGS[bg]))];
  if (!required.length || !scenes.length) return scenes;
  const present = new Set(scenes.map((s) => s.bg).filter(Boolean));
  const missing = required.filter((bg) => !present.has(bg));
  if (!missing.length) return scenes;
  const storyIndexes = () => scenes.map((s, idx) => (s.type === 'chat' || s.type === 'info' ? -1 : idx)).filter((idx) => idx >= 0);
  if (!storyIndexes().length) return scenes;
  // Split the longest scene while there are fewer story scenes than
  // required places, so each required place gets its own scene.
  // Indexes are recomputed after every splice (they shift).
  while (storyIndexes().length < required.length) {
    const idxs = storyIndexes();
    const longest = idxs.reduce((best, idx) => ((scenes[idx].lines || []).length > (scenes[best].lines || []).length ? idx : best), idxs[0]);
    const scene = scenes[longest];
    if (!scene.lines || scene.lines.length < 2) break;
    const half = Math.ceil(scene.lines.length / 2);
    const tail = { ...scene, cast: [...(scene.cast || [])], lines: scene.lines.slice(half) };
    scene.lines = scene.lines.slice(0, half);
    scenes.splice(longest + 1, 0, tail);
  }
  const storyIdx = storyIndexes();
  const usedIdx = new Set(scenes.map((s, idx) => (required.includes(s.bg) ? idx : -1)).filter((idx) => idx >= 0));
  missing.forEach((bg, k) => {
    const spread = storyIdx[Math.min(storyIdx.length - 1, Math.floor(((k + 1) * storyIdx.length) / (missing.length + 1)))];
    let idx = spread;
    if (usedIdx.has(idx)) idx = storyIdx.find((x) => !usedIdx.has(x));
    if (idx == null) idx = storyIdx[storyIdx.length - 1];
    scenes[idx] = { ...scenes[idx], bg };
    usedIdx.add(idx);
  });
  return scenes;
}


// ── Scene staging (2026-12-28 user report) ─────────────────────────
// "Background doesn't change scene by scene, everything in the same
// place, all characters in one frame." Root causes: the AI returns
// one scene holding up to 6 lines with one bg + full cast, ingest
// copied that cast/bg onto every line, and auto-direct inherited the
// previous bg/cast when no keyword hit. Staging is now deterministic
// code, not a prompt hope: multi-line scenes split into 1-2 line
// beats, each beat gets a place (dialogue keyword > AI bg > genre
// pool rotation, never 3+ identical bgs in a row), and only the
// characters who speak / are mentioned / listen in THAT beat are on
// screen. Camera, pose, light and transition vary with the beat.
// B12: rotation pools hold only generic places a narration beat could
// plausibly be passing through. Specific places (school, ghat, mosque,
// wedding, graveyard, station, palace...) are used ONLY when the text
// itself names them (inferSceneBg), never invented by rotation.
export const GENRE_BG_POOLS = {
  family: ['yard', 'living', 'road', 'rooftop', 'field', 'pond'],
  village: ['yard', 'hut', 'field', 'road', 'pond'],
  love: ['yard', 'living', 'rooftop', 'pond', 'road'],
  comedy: ['haat', 'market', 'road', 'yard', 'shop'],
  moral: ['yard', 'field', 'pond', 'road', 'rooftop'],
  islamic: ['living', 'road', 'shop', 'yard', 'market', 'hut'],
  motivation: ['road', 'hut', 'market', 'shop', 'yard'],
  horror: ['road', 'hut', 'yard', 'pond', 'field'],
  mystery: ['shop', 'market', 'road', 'yard'],
  business: ['market', 'shop', 'road', 'yard'],
  finance: ['living', 'market', 'rooftop', 'shop'],
  explainer: ['living', 'rooftop', 'yard', 'road', 'field', 'pond'],
  history: ['yard', 'road', 'field'],
};
// Place inference (2026-12-31): specific places beat generic ones,
// a movement destination beats the origin ("বাড়ি থেকে স্কুলে গেল" is
// school, not home), and an explicit locative (স্কুলে/বাজারে/ঘাটে)
// beats a passing mention. inferScenePlaces returns every hit ranked;
// staging uses the top hit and NEVER invents a place by rotation.
const LOCATION_KEYWORDS = [
  ['oldage', /বৃদ্ধাশ্রম|old-age|old age home/i, 9], ['mosque', /মসজিদ|ঈদগাহ|নামাজ পড়|আজান|mosque/i, 9],
  ['madrasa', /মাদ্রাসা|madrasa/i, 9], ['teastall', /চায়ের দোকান|চা স্টল|চায়ের স্টল|tea stall/i, 9],
  ['ghat', /নদীর ঘাট|ঘাটে|ঘাট|নৌকা|boat|riverbank/i, 8], ['station', /রেলস্টেশন|স্টেশন|ট্রেন|train|station/i, 8],
  ['wedding', /বিয়েবাড়ি|বিয়ে বাড়ি|গায়ে হলুদ|বিয়ের অনুষ্ঠান|wedding/i, 9], ['hospital', /হাসপাতাল|ক্লিনিক|hospital|clinic/i, 9],
  ['school', /স্কুল|ক্লাসরুম|ক্লাসে|পরীক্ষার হল|school|classroom/i, 9], ['playground', /খেলার মাঠ|ক্রিকেট মাঠ|ফুটবল মাঠ|playground/i, 9],
  ['haat', /হাটে|হাটবার|সাপ্তাহিক হাট|মেলায়|মেলা|village market|fair/i, 8], ['kitchen', /রান্নাঘর|রান্নাঘরে|চুলার পাশে|kitchen/i, 9],
  ['dining', /খাবার টেবিল|খাইতে বস|খেতে বস|ডাইনিং|রেস্টুরেন্ট|হোটেলে খা|dining|restaurant/i, 8],
  ['bedroom', /শোবার ঘর|বিছানায়|বিছানা|bedroom/i, 8], ['rooftop', /ছাদে|ছাদের|rooftop/i, 8],
  ['graveyard', /কবরস্থান|কবরের পাশে|গোরস্থান|শ্মশান|graveyard|cemetery/i, 9],
  ['pond', /পুকুরপাড়|পুকুরঘাট|পুকুরে|পুকুর|pond/i, 8],
  ['field', /ধানক্ষেত|ক্ষেতে|ক্ষেত|ফসলের মাঠ|জঙ্গলে|জঙ্গল|বনে|বন|পাহাড়ে|পাহাড়|field|paddy|forest/i, 7],
  ['market', /বাজারে|বাজার|market/i, 7], ['shop', /দোকানে|দোকান|মুদি দোকান|কেনাকাটা|shop/i, 6],
  ['office', /অফিসে|অফিস|কারখানা|আদালত|থানা|লাইব্রেরি|office|factory|court/i, 8],
  ['city', /শহরে|শহর|ঢাকায়|ঢাকা|এয়ারপোর্ট|city|airport/i, 6], ['palace', /প্রাসাদ|রাজবাড়ি|palace/i, 9],
  ['hut', /খড়ের ঘর|কুঁড়েঘর|কুঁড়ে ঘর|hut/i, 8], ['yard', /উঠানে|উঠান|উঠোন|বারান্দায়|বারান্দা|বাগানে|বাগান|yard|courtyard|garden/i, 7],
  ['road', /রাস্তায়|রাস্তা|রিকশায়|রিকশা|সেতু|ব্রিজ|বাসস্ট্যান্ড|road|rickshaw|bridge/i, 6],
  ['living', /ঘরের ভিতরে|ঘরে|বসার ঘর|সোফায়|টিভি দেখ|বাসায়|বাড়িতে|বাড়ি|living room/i, 5],
  // weak activity hints only when nothing explicit is said
  ['kitchen', /রান্না কর|রাঁধ/, 3], ['dining', /ভাত খা|খাবার খা/, 3],
  ['bedroom', /ঘুমাইতে|ঘুমাতে|ঘুমিয়ে পড়/, 3], ['school', /পরীক্ষা|খাতা|হোমওয়ার্ক/, 3],
  ['hospital', /ডাক্তার|ওষুধ|অসুস্থ/, 3], ['field', /নদীতে|নদীর পাড়|নদী/, 4],
  ['playground', /ক্রিকেট খেল|ফুটবল খেল|খেলতে গেল/, 4], ['road', /হাঁটতে হাঁটতে|হাঁটছ/, 3],
];
export function inferScenePlaces(text) {
  const t = String(text || '');
  const hits = [];
  for (const [bg, re, weight] of LOCATION_KEYWORDS) {
    const m = re.exec(t);
    if (!m || !BGS[bg]) continue;
    let score = weight;
    // locative suffix right after the place word = really there
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 3);
    if (/^(তে|য়|এ|র দিকে|র সামনে|র ভিতরে|র পাশে)/.test(after)) score += 3;
    // destination of a movement verb beats the origin place
    const before = t.slice(Math.max(0, m.index - 24), m.index);
    if (/^\s*(থেকে|হতে)/.test(t.slice(m.index + m[0].length, m.index + m[0].length + 8))) score -= 6; // origin: "স্কুল থেকে…"
    if (/থেকে\s+[^।]*$/.test(before)) score += 4; // destination after origin
    if (/(গেল|গিয়ে|পৌঁছ|ফিরল|ফিরে|এলো|আসল|ঢুকল|নামল)\s*$/.test(t.slice(m.index + m[0].length, m.index + m[0].length + 14))) score += 2;
    const prev = hits.find((h) => h.bg === bg);
    if (prev) prev.score = Math.max(prev.score, score);
    else hits.push({ bg, score, at: m.index });
  }
  return hits.sort((a, b) => b.score - a.score || a.at - b.at);
}
export function inferSceneBg(text) {
  const hits = inferScenePlaces(text);
  return hits.length && hits[0].score >= 3 ? hits[0].bg : null;
}

// ── Scene elements: animals + props named in the line ──────────────
// "onek element, prani thake na": if the dialogue says বিড়াল/নৌকা/
// বই/বল, that thing must be IN the frame. Extraction is word-boundary
// Bangla+English; drawSceneElements (cartoon_art.js) draws every id.
export const SCENE_ELEMENTS = ['cat', 'dog', 'cow', 'goat', 'bird', 'fish', 'chicken', 'duck', 'book', 'phone', 'envelope', 'basket', 'cup', 'money', 'flower', 'ball', 'bicycle', 'boat', 'tree', 'umbrella', 'bag', 'plate', 'lamp', 'key'];
const ELEMENT_KEYWORDS = [
  ['cat', /বিড়াল|বিলাই|\bcat\b/i], ['dog', /কুকুর|\bdog\b/i], ['cow', /গরু|\bcow\b/i],
  ['goat', /ছাগল|\bgoat\b/i], ['bird', /পাখি|\bbird\b/i], ['fish', /মাছ|\bfish\b/i],
  ['chicken', /মুরগি|মোরগ|\bchicken\b|\bhen\b/i], ['duck', /হাঁস|\bduck\b/i],
  ['book', /বই|খাতা|\bbook\b/i], ['phone', /ফোন|মোবাইল|\bphone\b/i],
  ['envelope', /চিঠি|খাম|\bletter\b|\benvelope\b/i], ['basket', /ঝুড়ি|ঝাঁকা|\bbasket\b/i],
  ['cup', /চায়ের কাপ|কাপে|কাপ|\bcup\b/i], ['money', /টাকা|টাকার|পয়সা|\bmoney\b/i],
  ['flower', /ফুল|\bflower\b/i], ['ball', /বলটা|বল নিয়ে|বল খেল|\bball\b/i],
  ['bicycle', /সাইকেল|\bbicycle\b|\bcycle\b/i], ['boat', /নৌকা|\bboat\b/i],
  ['tree', /গাছের নিচে|গাছতলা|বড় গাছ|আমগাছ|কাঁঠাল গাছ|\btree\b/i],
  ['umbrella', /ছাতা|\bumbrella\b/i], ['bag', /ব্যাগ|\bbag\b/i],
  ['plate', /থালা|প্লেট|ভাতের থালা|\bplate\b/i], ['lamp', /হারিকেন|কুপি|লন্ঠন|বাতি|\blamp\b|\blantern\b/i],
  ['key', /চাবি|\bkey\b/i],
];
export function extractSceneElements(text, aiElements = []) {
  const t = String(text || '');
  const out = [];
  for (const el of aiElements || []) {
    const id = String(el || '').trim().toLowerCase();
    if (SCENE_ELEMENTS.includes(id) && !out.includes(id)) out.push(id);
  }
  for (const [id, re] of ELEMENT_KEYWORDS) {
    if (out.includes(id)) continue;
    const m = re.exec(t);
    if (!m) continue;
    // "বিড়ালটা নেই / নাই" = explicitly absent, do not draw it
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 12);
    if (/^\s*(টা|টি)?\s*(নেই|নাই|ছিল না|পাওয়া যায়নি)/.test(after)) continue;
    out.push(id);
  }
  return out.slice(0, 4);
}
export function genreBgPool(genre, model) {
  return (GENRE_BG_POOLS[genre] || GENRE_BG_POOLS[model] || GENRE_BG_POOLS.family).filter((bg) => BGS[bg]);
}
// Next pool place after `prevBg`, offset by beat index so rotation
// walks the pool instead of ping-ponging between two backgrounds.
export function rotatedBg(genre, model, prevBg, beat) {
  const pool = genreBgPool(genre, model);
  if (!pool.length) return 'yard';
  const start = Math.max(0, pool.indexOf(prevBg));
  for (let k = 1; k <= pool.length; k += 1) {
    const cand = pool[(start + k + (beat % 2)) % pool.length];
    if (cand !== prevBg) return cand;
  }
  return pool[0];
}
const STAGE_CAMS = ['auto', 'calm', 'speaker', 'zoomIn', 'panLR', 'static', 'zoomOut', 'panRL'];

// Emotion → face (audit C3: per-line emotion used to reach only the
// TTS style, so a crying line could wear a happy face). English
// emotion field first (that is what the AI writes), then Bangla text
// keywords (the KEY_EXPR map the script path already used, expanded).
const EMOTION_EXPR = [
  [/cry|crying|tear|sob|weep/i, 'cry'],
  [/laugh|giggl|hilarious/i, 'laugh'],
  [/angry|anger|furious|shout|yell|scold/i, 'angry'],
  [/scared|afraid|fear|terrified|horror|panic/i, 'scared'],
  [/surpris|shock|amazed|astonish/i, 'surprised'],
  [/worried|anxious|nervous|tense|concern/i, 'worried'],
  [/sad|sorrow|grief|heartbroken|emotional|voice breaking/i, 'sad'],
  [/happy|joy|cheerful|delighted|proud|relieved/i, 'happy'],
  [/thinking|thoughtful|ponder|confused/i, 'thinking'],
  [/sleepy|tired|yawn|drowsy/i, 'sleepy'],
  [/creepy|sinister|eerie/i, 'creepy'],
];
const TEXT_EXPR = [
  [/কান্দ|কাঁদ|চোখে পানি|কান্না/, 'cry'],
  [/হাহা|হাসতে হাসতে|অট্টহাসি/, 'laugh'],
  [/ভৌতিক হাসি|অদ্ভুত হাসি/, 'creepy'],
  [/রাগ|চিল্লা|ধমক|ঝগড়া/, 'angry'],
  [/ভয়|আতঙ্ক|কাঁপছ|কাঁপতে/, 'scared'],
  [/অবাক|চমকে|হতবাক/, 'surprised'],
  [/দুঃখ|কষ্ট|মন খারাপ|ভেঙে পড়/, 'sad'],
  [/হাস|খুশি|আনন্দ|মজা/, 'happy'],
  [/ভাবছ|ভাবতে|মনে মনে ভাব/, 'thinking'],
  [/ঘুম|হাই তুল|ক্লান্ত/, 'sleepy'],
  [/চিন্তা|দুশ্চিন্তা/, 'worried'],
];
export function emotionToExpr(emotion, text) {
  const e = String(emotion || '');
  for (const [re, expr] of EMOTION_EXPR) if (re.test(e)) return expr;
  const t = String(text || '');
  for (const [re, expr] of TEXT_EXPR) if (re.test(t)) return expr;
  return null;
}

// Action/emotion → pose for the speaker of a beat (audit C3: pose was
// pure beat rotation — every 3rd line pointed at nothing, listeners
// shrugged through death scenes). Explicit action in the text wins,
// then the emotion, then the caller's rotation fallback.
const TEXT_POSE = [
  [/নামাজ|দোয়া|মোনাজাত|প্রার্থনা|pray/i, 'pray'],
  [/ফোনে|ফোন কর|কল দি|মোবাইলে কথা|phone call/i, 'phone'],
  [/দৌড়|ছুট|পালা|run|running|chase/i, 'run'],
  [/নাচ|নাচতে|dance|dancing/i, 'dance'],
  [/হাঁটতে|হাঁটছ|হেঁটে|চলতে চলতে|walk|walking/i, 'walk'],
  [/কান্দ|কাঁদ|চোখ মুছ|cry|crying/i, 'cry'],
  [/শুয়ে|শুইয়া|ঘুমাইতে|ঘুমাতে গেল|ঘুমিয়ে|lie down|sleep/i, 'lie'],
  [/বই পড়|পড়তে|পড়ছ|লিখতে|লিখছ|হোমওয়ার্ক|read|reading|write|writing/i, 'read'],
  [/ভাত খা|খাইতে|খেতে|খাচ্ছ|খাইছ|চা খা|পানি খা|eat|eating|drink|drinking/i, 'eat'],
  [/বসে|বইসা|বসিয়া|বসে পড়|sit|sitting/i, 'sit'],
  [/ছাতা|umbrella/i, 'umbrella'],
  [/ব্যাগ কাঁধে|ব্যাগ নিয়ে|ব্যাগ লইয়া/, 'bag'],
  [/হাত নাড়|হাত নেড়ে|বিদায় জানা|সালাম দি|wave/i, 'wave'],
  [/ইশারা|দেখিয়ে|দেখাইয়া|আঙুল তুল|ওই যে|ঐ যে|point/i, 'point'],
  [/কোমরে হাত|কোমর বাঁধ/, 'hips'],
  [/হাত তুল|দুই হাত|হাত উঠা/, 'handsUp'],
  [/জড়িয়ে ধর|জড়াইয়া|বুকে টেনে|hug/i, 'hug'],
  [/জানি না|কী জানি|কে জানে|shrug/i, 'shrug'],
  [/ভাবছ|ভাবতে|চিন্তা কর|think/i, 'think'],
  [/হাসতে হাসতে|হাহা|laugh/i, 'handsUp'],
];
const EMOTION_POSE = [
  [/cry|crying|sob/i, 'cry'],
  [/angry|shout|scold/i, 'hips'],
  [/scared|terrified|panic/i, 'handsUp'],
  [/thinking|ponder/i, 'think'],
  [/laugh|joy/i, 'handsUp'],
];
export function lineActionPose(emotion, text) {
  const t = String(text || '');
  for (const [re, pose] of TEXT_POSE) if (re.test(t) && POSES.includes(pose)) return pose;
  const e = String(emotion || '');
  for (const [re, pose] of EMOTION_POSE) if (re.test(e) && POSES.includes(pose)) return pose;
  return null;
}

// Light for one beat (audit C5): lantern/flashback are tested BEFORE
// night/evening, so "রাতে হারিকেন জ্বালিয়ে…" is lantern and
// "ছোটবেলার সেই সন্ধ্যা…" is flashback. With no keyword the beat
// inherits the scene's light (previous beat of the same AI scene),
// never flipping evening→day mid-dialogue.
export function inferSceneLight(text, inheritedLight, model) {
  const t = String(text || '');
  if (/ছোটবেলা|ছোটবেলার|নব্বই|পুরনো দিন|সেই দিনগুলো|flashback/i.test(t)) return 'flashback';
  if (/হারিকেন|কুপি|লন্ঠন|লণ্ঠন|lantern|hurricane lamp/i.test(t)) return 'lantern';
  if (/মাঝরাত|রাত|রাইত|midnight|night/i.test(t)) return model === 'horror' ? 'horror' : 'night';
  if (/সন্ধ্যা|বিকাল|বিকেল|evening|sunset/i.test(t)) return 'evening';
  if (inheritedLight) return inheritedLight;
  return model === 'horror' ? 'horror' : 'day';
}
export function stagePartScenes(scenes, characters, opts = {}) {
  const names = (characters || []).map((c) => c.name).filter(Boolean);
  const genre = opts.genre || 'family'; const model = opts.model || (GENRES[genre] && GENRES[genre].model) || 'family';
  const village = model === 'village';
  // Cast completeness (2026-12-31): the old cap (village 2 / others 3)
  // silently sliced mentioned/speaking characters out of their own
  // scene. Everyone who speaks, is mentioned, or is listed present
  // stays on stage; layout shrinks to fit (castLayoutForAspect).
  const cap = Math.max(3, names.length);
  const out = []; let beat = 0; let prevBg = ''; let prevSpeakers = []; let prevPresent = [];
  for (const scene of scenes || []) {
    if (!scene || scene.type === 'chat' || scene.type === 'info') {
      out.push(scene);
      prevSpeakers = []; prevPresent = [];
      continue;
    }
    const lines = (scene.lines || []).filter((l) => l && String(l.text || '').trim());
    if (!lines.length) { out.push(scene); continue; }
    // Split into beats: new beat when the explicit place changes,
    // when the speaker set changes completely, or after 2 lines.
    const beats = []; let cur = [];
    lines.forEach((l) => {
      const bg = inferSceneBg(l.text);
      const curBg = cur.length ? inferSceneBg(cur.map((x) => x.text).join(' ')) : null;
      if (cur.length && (cur.length >= 2 || (bg && curBg && bg !== curBg))) { beats.push(cur); cur = []; }
      cur.push(l);
    });
    if (cur.length) beats.push(cur);
    let sceneLight = scene.light || null;
    let sceneParticles = scene.particles;
    for (let bi = 0; bi < beats.length; bi += 1) { const beatLines = beats[bi];
      const text = beatLines.map((l) => l.text).join(' ');
      // Background = where the line actually happens: explicit place
      // in the dialogue > AI "place" words > AI bg (first beat) >
      // previous place (continuity). No rotation invention: a home
      // conversation stays home, a market line is in the market.
      const explicit = inferSceneBg(text) || inferSceneBg(scene.place || '');
      let bg = explicit || (bi === 0 && BGS[scene.bg] ? scene.bg : prevBg || (BGS[scene.bg] ? scene.bg : genreBgPool(genre, model)[0] || 'yard'));
      if (!BGS[bg]) bg = 'yard';
      const speakers = [...new Set(beatLines.map((l) => l.speaker).filter((sp) => names.includes(sp)))];
      const mentioned = names.filter((nm) => !speakers.includes(nm) && mentionsName(text, nm));
      const aiPresent = [...(Array.isArray(scene.present) ? scene.present : [])]
        .filter((nm) => names.includes(nm));
      // Present = speakers + mentioned + AI-present (first beat) +
      // previous speaker as listener. Nobody required is dropped.
      let present = [...speakers, ...mentioned];
      if (bi === 0) aiPresent.forEach((nm) => { if (!present.includes(nm)) present.push(nm); });
      if (speakers.length === 1 && prevSpeakers.length && !present.includes(prevSpeakers[0])) present.push(prevSpeakers[0]);
      if (!present.length && names.length) {
        // Narration about nobody named: show the AI cast / previous
        // present characters (continuity), else the first character.
        present = aiPresent.length ? aiPresent.slice(0, village ? 2 : 3)
          : prevPresent.length ? prevPresent.slice(0, village ? 2 : 3) : [names[0]];
      }
      present = [...new Set(present)].slice(0, cap);
      const orig = new Map((scene.cast || []).map((k) => [k.name, k]));
      const cast = [];
      for (let ci = 0; ci < present.length; ci += 1) {
        const nm = present[ci]; const o = orig.get(nm) || {}; const speaking = speakers.includes(nm);
        const ownLines = beatLines.filter((l) => l.speaker === nm);
        const signalLines = ownLines.length ? ownLines : beatLines;
        let expr = null; let pose = null;
        for (const l of signalLines) {
          expr = expr || emotionToExpr(l.emotion, l.text);
          pose = pose || lineActionPose(l.emotion, l.text);
        }
        // AI "action" words describe the speaker's body movement.
        if (speaking && !pose && scene.action) pose = lineActionPose('', scene.action);
        if (!speaking && (expr === 'angry' || expr === 'cry' || expr === 'scared')) {
          expr = 'worried'; if (pose === 'cry' || pose === 'hips' || pose === 'handsUp') pose = null;
        }
        if (!expr) expr = ['neutral', 'happy', 'laugh', 'sad', 'cry', 'angry', 'surprised', 'scared', 'worried', 'thinking', 'sleepy', 'creepy'].includes(o.expr) ? o.expr : 'neutral';
        if (!pose) {
          // No random pointing/shrugging: speaker talks, listener
          // stands/reacts. Movement only when the line says so.
          pose = speaking
            ? (bi === 0 && POSES.includes(o.pose) && o.pose !== 'idle' ? o.pose : 'talk')
            : (bi === 0 && POSES.includes(o.pose) ? o.pose : (expr === 'sad' || expr === 'cry' || expr === 'worried' ? 'arms' : 'idle'));
        }
        cast.push({
          name: nm, expr, pose,
          enter: ci > 0 && !prevPresent.includes(nm) && beat > 0 ? (ci % 2 ? 'right' : 'left') : 'none',
        });
      }
      const light = inferSceneLight(text, sceneLight, model);
      sceneLight = light;
      const particles = /বৃষ্টি|rain/i.test(text) ? 'rain' : /কুয়াশা|fog/i.test(text) ? 'fog' : sceneParticles;
      sceneParticles = particles;
      const elements = extractSceneElements(text, bi === 0 ? scene.elements : []);
      out.push({
        ...scene, bg, light, cast, lines: beatLines, elements,
        place: scene.place || '', present: present.slice(),
        cam: present.length > 3 ? 'static' : speakers.length === 1 && beat % 3 === 1 ? 'speaker' : STAGE_CAMS[beat % STAGE_CAMS.length],
        trans: village ? 'cut' : (beat > 0 && bg !== prevBg ? 'fade' : 'cut'),
        particles,
        sfx: bi === 0 ? scene.sfx : 'none',
      });
      prevBg = bg; prevPresent = present.slice();
      prevSpeakers = speakers.length ? speakers : prevSpeakers;
      beat += 1;
    }
  }
  return out;
}

// ── Near-duplicate line repair ─────────────────────────────────────
// AI parts sometimes repeat a line with tiny wording changes (QA
// 2026-12-27: "পরের দিন আব্বা পল্টুকে বাজারে নিয়ে গেলেন" and variants
// of it in the same story). Detection is normalized token similarity;
// repair keeps the richer (longer) line — with its scene, pose and
// speaker untouched — and removes the other. The first spoken line
// (hook) and the last (payoff) are never removed, so an intentional
// hook callback at the end survives.
const DEDUPE_STOP = new Set(['পরের', 'পরদিন', 'পরেরদিন', 'তারপর', 'এরপর', 'তখন', 'সেদিন', 'সেইদিন', 'একদিন', 'সকালে', 'রাতে', 'সন্ধ্যায়', 'আবার', 'তো', 'ই', 'ও', 'আর', 'কিন্তু', 'যে', 'টা', 'টি']);
export function normalizeLineForDedupe(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[।.,!?…"'“”‘’()[\]{}:;—–\-_/\\|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function dedupeTokens(text) {
  return normalizeLineForDedupe(text).split(' ').filter((w) => w && !DEDUPE_STOP.has(w));
}
// 0..1 similarity: max of token Jaccard and (length-guarded)
// containment, so "…বাজারে নিয়ে গেলেন" vs "…সকালে বাজারে নিয়ে
// গেলেন" still matches while a short line contained in a much
// longer, different line does not.
export function lineSimilarity(a, b) {
  const ta = dedupeTokens(a); const tb = dedupeTokens(b);
  if (!ta.length || !tb.length) return 0;
  const sa = new Set(ta); const sb = new Set(tb);
  let inter = 0; sa.forEach((w) => { if (sb.has(w)) inter += 1; });
  const jaccard = inter / (sa.size + sb.size - inter);
  const containment = inter / Math.min(sa.size, sb.size);
  const lenRatio = Math.min(sa.size, sb.size) / Math.max(sa.size, sb.size);
  return Math.max(jaccard, lenRatio >= 0.65 ? containment * 0.92 : 0);
}
export function isNearDuplicateLine(a, b, opts = {}) {
  const na = normalizeLineForDedupe(a); const nb = normalizeLineForDedupe(b);
  if (!na || !nb) return false;
  const minTokens = Math.min(dedupeTokens(a).length, dedupeTokens(b).length);
  if (na === nb) {
    // Short exact repeats ("হ্যাঁ।", "আমি জানি না।") are often real
    // dialogue/refrain — only repair them when they sit close.
    return minTokens >= 5 || (opts.distance != null && opts.distance <= 2);
  }
  if (minTokens < 4) return false;
  // Two different characters echoing similar words can be real
  // dialogue; only narrator-involved or same-speaker pairs get the
  // fuzzy threshold (exact matches above still count).
  if (opts.speakerA && opts.speakerB && opts.speakerA !== opts.speakerB
    && !isNarratorName(opts.speakerA) && !isNarratorName(opts.speakerB)) return false;
  // Lines differing ONLY by a number or a character name are
  // different events ("লাইন নম্বর ৫…" vs "…৬…", আব্বা vs মা doing the
  // same thing in parallel beats) — never repair those away.
  const sa = new Set(dedupeTokens(a)); const sb = new Set(dedupeTokens(b));
  const diff = [...sa].filter((w) => !sb.has(w)).concat([...sb].filter((w) => !sa.has(w)));
  const distinct = opts.distinctTokens || [];
  if (diff.length && diff.every((w) => /^[0-9০-৯]+$/.test(w) || distinct.includes(w))) return false;
  return lineSimilarity(a, b) >= 0.72;
}

// Generic repair over any item list (AI lines or editor scenes).
// textOf/speakerOf extract the spoken text/speaker; eligible(item)
// limits which items may be removed (default: all). Returns the kept
// items plus a removal report; kept items are never mutated, so
// scene/pose/speaker of the surviving line are preserved exactly.
export function dedupeNearDuplicates(items, opts = {}) {
  const list = Array.isArray(items) ? items : [];
  const textOf = opts.textOf || ((it) => it && it.text);
  const speakerOf = opts.speakerOf || ((it) => it && it.speaker);
  const eligible = opts.eligible || (() => true);
  const spokenIdx = list.map((it, i) => (eligible(it) && String(textOf(it) || '').trim() ? i : -1)).filter((i) => i >= 0);
  const protectedIdx = new Set(spokenIdx.length > 2 ? [spokenIdx[0], spokenIdx[spokenIdx.length - 1]] : spokenIdx);
  const removed = new Set(); const report = [];
  for (let a = 0; a < spokenIdx.length; a += 1) {
    const i = spokenIdx[a];
    if (removed.has(i)) continue;
    for (let b = a + 1; b < spokenIdx.length; b += 1) {
      const j = spokenIdx[b];
      if (removed.has(j)) continue;
      const dup = isNearDuplicateLine(textOf(list[i]), textOf(list[j]), {
        distance: b - a, speakerA: speakerOf(list[i]), speakerB: speakerOf(list[j]), distinctTokens: opts.distinctTokens,
      });
      if (!dup) continue;
      // Keep the richer line; ties keep the earlier one. A protected
      // hook/payoff line always wins over an unprotected duplicate.
      const richness = (idx) => normalizeLineForDedupe(textOf(list[idx])).split(' ').filter(Boolean).length * 1000
        + String(textOf(list[idx]) || '').length;
      const richer = richness(j) > richness(i) ? j : i;
      let drop = richer === i ? j : i;
      if (protectedIdx.has(drop) && !protectedIdx.has(richer)) drop = richer;
      if (protectedIdx.has(drop)) continue; // both protected: intentional callback
      removed.add(drop);
      report.push({ index: drop, text: String(textOf(list[drop]) || ''), keptIndex: drop === i ? j : i, keptText: String(textOf(list[drop === i ? j : i]) || '') });
      if (drop === i) break;
    }
  }
  return { kept: list.filter((_, i) => !removed.has(i)), removed: report };
}

// Repair one AI part: dedupe its story lines in place (chat/info
// scenes keep their own text), dropping scenes left empty.
export function dedupePartLines(scenes, distinctTokens) {
  const flat = [];
  (scenes || []).forEach((scene) => {
    if (scene.type === 'chat' || scene.type === 'info') return;
    (scene.lines || []).forEach((line) => flat.push({ scene, line, text: line.text, speaker: line.speaker }));
  });
  const { removed } = dedupeNearDuplicates(flat, { distinctTokens });
  if (!removed.length) return { scenes, removed };
  const dropLines = new Set(removed.map((r) => flat[r.index].line));
  const out = (scenes || [])
    .map((scene) => ({ ...scene, lines: (scene.lines || []).filter((l) => !dropLines.has(l)) }))
    .filter((scene) => scene.lines.length || scene.type === 'chat' || scene.type === 'info');
  return { scenes: out, removed };
}

export function countDialogueLines(scenes) {
  return (scenes || []).reduce((n, s) => n + ((s.lines || []).filter((l) => l && String(l.text || '').trim()).length), 0);
}

export function partLineTexts(scenes) {
  return (scenes || []).flatMap((s) => (s.lines || []).map((l) => l.text).filter(Boolean));
}

// Trim an over-long part from the middle (narrator lines first, then
// the longest lines), always keeping the hook and the ending.
export function trimPartLines(scenes, maxLines) {
  let count = countDialogueLines(scenes);
  if (count <= maxLines) return scenes;
  const flat = [];
  scenes.forEach((scene, si) => (scene.lines || []).forEach((line, li) => flat.push({ scene, si, li, line })));
  const removable = flat.slice(1, -1).sort((a, b) => {
    const an = isNarratorName(a.line.speaker) ? 0 : 1; const bn = isNarratorName(b.line.speaker) ? 0 : 1;
    return an - bn || String(b.line.text).length - String(a.line.text).length;
  });
  const drop = new Set();
  for (const item of removable) {
    if (count <= maxLines) break;
    drop.add(item.line); count -= 1;
  }
  for (const scene of scenes) scene.lines = (scene.lines || []).filter((l) => !drop.has(l));
  return scenes.filter((s) => (s.lines || []).length || s.type === 'chat' || s.type === 'info');
}

// Trim an over-long part to a SECONDS budget (audit C1: repair used
// to count lines only, so 23 long lines could land at 235s for a
// 180s target with no repair). Middle narrator lines go first, then
// the longest lines; hook and ending are never removed. Info/chat
// scenes keep their floor time in the estimate, so they are only
// dropped when nothing else can go.
export function trimPartToSeconds(scenes, maxSeconds) {
  const list = Array.isArray(scenes) ? scenes : [];
  if (!(maxSeconds > 0) || estimatePartSeconds(list) <= maxSeconds) return list;
  const flat = [];
  list.forEach((scene) => (scene.lines || []).forEach((line) => flat.push({ scene, line })));
  const removable = flat.slice(1, -1).sort((a, b) => {
    const an = isNarratorName(a.line.speaker) ? 0 : 1; const bn = isNarratorName(b.line.speaker) ? 0 : 1;
    const aInfo = a.scene.type === 'info' || a.scene.type === 'chat' ? 1 : 0;
    const bInfo = b.scene.type === 'info' || b.scene.type === 'chat' ? 1 : 0;
    return aInfo - bInfo || an - bn || estimateLineSeconds(b.line.text) - estimateLineSeconds(a.line.text);
  });
  const drop = new Set();
  const kept = () => list
    .map((scene) => ({ ...scene, lines: (scene.lines || []).filter((l) => !drop.has(l)) }))
    .filter((s) => (s.lines || []).length || s.type === 'chat' || s.type === 'info');
  for (const item of removable) {
    if (estimatePartSeconds(kept()) <= maxSeconds) break;
    drop.add(item.line);
  }
  return kept();
}

// Signed info-number parse (audit C9): "-৪০০" is minus 400, never
// 400. Handles Bangla digits, unicode minus, thousands separators
// and a malformed second decimal point ("১.৫.২" → 1.52, not NaN→0).
// Exported for the renderer, which must use this instead of
// replace(/[^\d.]/g,'') (that strip is what ate the minus sign).
export function parseInfoNumber(raw) {
  let s = bnDigitsToAscii(String(raw == null ? '' : raw))
    .replace(/[−–—]/g, '-')
    .replace(/,/g, '');
  const m = s.match(/-?\d+(?:\.\d+)?(?:\.\d+)*/);
  if (!m) return null;
  s = m[0];
  const parts = s.split('.');
  const value = parts.length > 1 ? Number(`${parts[0]}.${parts.slice(1).join('')}`) : Number(s);
  return Number.isFinite(value) ? value : null;
}

// Grapheme-safe truncation: never slices inside a Bangla conjunct
// (ক্ষ/ত্র) or after a virama, and always marks the cut with …
// instead of silently dropping the tail (audit C9/C14).
export function truncateGraphemes(text, max) {
  const s = String(text || '');
  const limit = Math.max(1, Math.round(max) || 1);
  let parts;
  try {
    parts = [...new Intl.Segmenter('bn', { granularity: 'grapheme' }).segment(s)].map((x) => x.segment);
  } catch { parts = [...s]; }
  if (parts.length <= limit) return s;
  return `${parts.slice(0, limit).join('').trimEnd()}…`;
}

// Info-screen shape repair (audit C9/C21): layout whitelist, line
// cap per layout (10 icon lines crushed a 9:16 screen), unicode
// minus normalised so a negative value survives to the renderer,
// over-long labels ellipsised grapheme-safely instead of cut
// mid-word at render time.
export const INFO_LAYOUTS = ['icons', 'bullets', 'counter', 'compare', 'table'];
export const INFO_LINE_CAPS = { icons: 6, bullets: 6, table: 6, compare: 4, counter: 3 };
export function normalizeInfo(info) {
  const raw = info && typeof info === 'object' ? info : {};
  const layout = INFO_LAYOUTS.includes(raw.layout) ? raw.layout : 'icons';
  const cap = INFO_LINE_CAPS[layout] || 6;
  const lines = (Array.isArray(raw.lines) ? raw.lines : [raw.lines])
    .map((x) => sanitizeBanglaText(x).replace(/−/g, '-'))
    .filter(Boolean)
    .slice(0, cap)
    .map((line) => line.split('|').map((seg) => truncateGraphemes(seg.trim(), 60)).join('|'));
  return { ...raw, layout, title: truncateGraphemes(sanitizeBanglaText(raw.title || ''), 60), lines };
}

export function normalizePart(raw, ctx = {}) {
  const outline = ctx.outline || {};
  const characters = outline.characters || ctx.characters || [];
  const names = characters.map((c) => c.name).filter(Boolean);
  const village = isVillage(ctx.genre || outline.genre, ctx.model || outline.model);
  let scenes = [];
  if (Array.isArray(raw)) scenes = raw;
  else if (raw && Array.isArray(raw.scenes)) scenes = raw.scenes;
  else if (raw && Array.isArray(raw.lines)) scenes = [{ type: 'story', bg: 'yard', lines: raw.lines }];
  scenes = scenes.filter((s) => s && typeof s === 'object').map((scene) => {
    const type = ['story', 'info', 'chat'].includes(scene.type) ? scene.type : 'story';
    const lines = (Array.isArray(scene.lines) ? scene.lines : [])
      .filter((l) => l && String(l.text || '').trim())
      .map((l) => {
        let speaker = sanitizeBanglaText(l.speaker || 'narrator');
        if (village) speaker = 'narrator';
        else if (!isNarratorName(speaker) && names.length && !names.includes(speaker)) {
          // Unknown speaker would make the UI invent a new character
          // past the requested count. Map only on a whole-word prefix
          // (মা must not match মামা); otherwise narrator, never a
          // guessed character.
          speaker = names.find((nm) => speaker.startsWith(`${nm} `) || nm.startsWith(`${speaker} `)) || 'narrator';
        }
        return { ...l, speaker, text: sanitizeBanglaText(l.text), emotion: sanitizeBanglaText(l.emotion || '') };
      })
      .filter((l) => l.text);
    const castSeen = new Set();
    const cast = (Array.isArray(scene.cast) ? scene.cast : [])
      .filter((k) => k && names.includes(sanitizeBanglaText(k.name)))
      .map((k) => ({ ...k, name: sanitizeBanglaText(k.name) }))
      .filter((k) => { if (castSeen.has(k.name)) return false; castSeen.add(k.name); return true; })
      .slice(0, 6);
    const out = { ...scene, type, bg: BGS[scene.bg] ? scene.bg : undefined, lines, cast,
      place: sanitizeBanglaText(scene.place || ''),
      action: sanitizeBanglaText(scene.action || ''),
      present: (Array.isArray(scene.present) ? scene.present : []).map((nm) => sanitizeBanglaText(nm)).filter((nm) => names.includes(nm)),
      elements: extractSceneElements(lines.map((l) => l.text).join(' '), scene.elements) };
    if (type === 'chat' && scene.chat) {
      out.chat = {
        ...scene.chat,
        title: sanitizeBanglaText(scene.chat.title || ''),
        members: sanitizeBanglaText(scene.chat.members || ''),
        // Cap here (not silently at ingest) so the reading floor and
        // the rendered chat always agree on the message count.
        messages: (Array.isArray(scene.chat.messages) ? scene.chat.messages : [])
          .filter((m) => m && String(m.text || '').trim())
          .slice(0, 5)
          .map((m) => ({ ...m, name: sanitizeBanglaText(m.name || 'আমি'), text: truncateGraphemes(sanitizeBanglaText(m.text), 120) })),
      };
    }
    if (type === 'info' && scene.info) out.info = normalizeInfo(scene.info);
    return out;
  }).filter((s) => s.lines.length || s.type === 'chat' || s.type === 'info');

  reassignNarratorLines(scenes, characters, { village });

  // Remove near-duplicate lines before anything counts them, so the
  // duration/line-count QA below (and the continuation refill in
  // aiPart) sees the repaired story.
  const deduped = dedupePartLines(scenes, names);
  scenes = deduped.scenes;

  // Scene staging: split multi-line AI scenes into beats with varied
  // backgrounds and only the present characters on screen (speaker
  // always included, capped village 2 / others 3).
  scenes = stagePartScenes(scenes, characters, { genre: ctx.genre || outline.genre, model: ctx.model || outline.model });

  const index = ctx.index || 0;
  const partReq = outline.parts && outline.parts[index] && outline.parts[index].requiredBgs;
  let requiredBgs = ctx.requiredBgs || partReq;
  if (!requiredBgs) {
    const all = outline.requiredScenes || detectRequiredScenes(ctx.idea || outline.idea || '');
    const partCount = (outline.parts && outline.parts.length) || 1;
    requiredBgs = all.filter((_, k) => k % partCount === index);
  }
  ensureRequiredScenes(scenes, requiredBgs);

  const lineCount = countDialogueLines(scenes);
  // C1/C17: estimatedSeconds is the finished-video estimate for this
  // part INCLUDING info/chat floors; spokenSeconds is narration only.
  const estimatedSeconds = estimatePartSeconds(scenes);
  const spokenSeconds = estimateDurationSeconds(partLineTexts(scenes));
  const target = ctx.targetLines || null;
  const warnings = [];
  if (target && lineCount < target.min) warnings.push('too-few-lines');
  if (target && lineCount > target.max) warnings.push('too-many-lines');
  if (target && target.minSeconds && estimatedSeconds < target.minSeconds) warnings.push('too-short-seconds');
  if (target && target.maxSeconds && estimatedSeconds > target.maxSeconds) warnings.push('too-long-seconds');
  const narratorLines = scenes.reduce((n, s) => n + s.lines.filter((l) => isNarratorName(l.speaker)).length, 0);
  return {
    ...(raw && !Array.isArray(raw) ? raw : {}),
    scenes,
    genre: ctx.genre || outline.genre || 'family',
    genreBn: GENRES[ctx.genre || outline.genre] ? GENRES[ctx.genre || outline.genre].bn : undefined,
    requiredBgs,
    _qa: { lineCount, narratorLines, estimatedSeconds, spokenSeconds, targetLines: target, warnings, duplicatesRemoved: deduped.removed.length, duplicateLines: deduped.removed.map((r) => r.text) },
  };
}

const langRule = (lang) => (lang === 'dhaka' ? 'Write ALL dialogue and narration in colloquial Bangladeshi Bangla (Dhaka/village spoken style: "করতাছি", "যামু", "আছিলো"), in Bangla script.' : lang === 'en' ? 'Write EVERYTHING in simple English: dialogue, narration, title, hook, thumbnail text, SEO, chat messages and info screens. Character names are short English names. No Bangla text anywhere.' : 'Write ALL dialogue and narration in natural standard Bangla (Bangla script).');
const jsonScriptRule = (lang) => (lang === 'en'
  ? 'JSON RULES: return ONLY one valid JSON object, no code fences, no explanation. Every string value MUST be wrapped in double quotes, no trailing commas, no single quotes. All text in English.'
  : 'JSON RULES: return ONLY one valid JSON object, no code fences, no explanation. Every string value MUST be wrapped in double quotes, including Bangla text ("text":"দেহি জুতোট"), no trailing commas, no single quotes. Write Bangla in Bangla script only — never mix Arabic or other-script letters inside Bengali words.');

// Stage 1: outline (title, cast, parts). Prompt building is a pure
// exported function so tests can pin the village formula without AI.
export function outlinePrompt({ idea, genre, minutes, lang, nChars, model, episode }) {
  const autoGenre = genre === 'auto'; const autoMinutes = minutes === 'auto'; const autoChars = nChars === 'auto';
  const g = GENRES[genre] || GENRES.family;
  const target = targetLineCount(autoMinutes ? 3 : minutes, idea, lang, { genre, model });
  const parts = Math.max(1, Math.ceil(target.target / 22));
  const en = lang === 'en';
  const charUnit = en ? 'English characters' : 'Bangla characters';
  const vil = isVillage(genre, model); const ep = Math.max(1, Math.round(episode) || 1);
  const required = detectRequiredScenes(idea);
  const hints = detectGenreHints(idea);
  const exactChars = Math.max(1, Math.min(6, Math.round(nChars) || 3));
  const genreLine = autoGenre ? `GENRE: AUTO — choose the single best genre for the idea from: ${Object.keys(GENRES).filter((k) => k !== 'village').join(', ')}. Return it as "genre" in the JSON. The whole story, tone and ending must match the genre you choose.` : `GENRE (mandatory): "${genre || 'family'}" — ${g.bn}: ${g.hint}. The whole story, tone and ending must match this genre.`;
  const lengthLine = autoMinutes ? `Target length: AUTO — choose 1, 2, 3 or 5 minutes to fit the idea (short simple idea = 1-2, rich emotional story = 3-5) and return it as "minutes" in the JSON. Plan about ${Math.round(target.linesPerMinute)} spoken lines per chosen minute (aim ${target.target} lines for 3 minutes), each line about ${target.charsPerLine} ${charUnit}. Split into parts by length: 1 minute = 1 part, 2-3 minutes = ${parts} part(s), 5 minutes = 3 parts.` : `Target length: ${minutes} minutes of finished video = EXACTLY ${target.min}-${target.max} spoken lines in total (aim ${target.target}), each line about ${target.charsPerLine} ${charUnit}, split into exactly ${parts} part(s). Fewer lines makes the video too short — count them.`;
  const charsLine = autoChars ? 'CHARACTERS: AUTO — choose 2-5 recurring characters to fit the idea (only people the story truly needs), plus a narrator.' : `CHARACTERS: exactly ${exactChars} recurring characters (not fewer, not more), plus a narrator.`;
  const villageRules = vil ? `
${VILLAGE_FORMULA}
${VILLAGE_NARRATION}
${VILLAGE_CAST}
${VILLAGE_CHAT}
This is EPISODE ${ep} (পর্ব ${ep}) of an episodic series: the hook line must work as an episode opening${ep > 1 ? ' and briefly remind viewers of the previous episode’s pain in the first two lines (no long recap)' : ''}; thumbnail.sub must be exactly "${en ? `Episode ${ep}` : `পর্ব ${ep}`}"; thumbnail.title is a 2-4 word emotional hook (e.g. "${en ? 'The Last Letter!' : 'বাবার শেষ চিঠি!'}"). Prefer bg yard/hut/school/ghat/field/pond/teastall/mosque/oldage. Vertical 9:16 reel, about ${autoMinutes ? 3 : minutes} minutes: keep scenes simple, 1-2 characters on screen.${en ? ' LANGUAGE OVERRIDE: narration is in simple English first person ("I…"), not Bangla; reported speech stays in English quotes.' : ''}` : '';
  const requiredRule = required.length
    ? `\nREQUIRED SCENES (mandatory, from the user's prompt): the story MUST actually take place in each of these places at least once — ${required.map((bg) => `${BGS[bg]} (bg "${bg}")`).join(', ')}. Plan them into the part summaries and set each part's "bg" accordingly; do not merely mention a place in passing.`
    : '';
  const hintRule = hints.length ? `\nUSER'S GENRE REQUIREMENTS (mandatory): ${hints.join('; ')}.` : '';
  const speakerRule = vil ? '' : `\nSPEAKERS: this is a dialogue cartoon, NOT single-voice narration. In the parts, at most 30% of lines may be "narrator"; every character must speak their own dialogue lines.`;
  return `You are an expert YouTube story scriptwriter for animated Bangla cartoon channels (2D flat characters, voice-over + dialogue).
${genreLine}${hintRule}
User's idea: """${idea || 'Surprise me with a strong original idea for this genre.'}"""
${lengthLine}
${langRule(lang)}${villageRules}${requiredRule}${speakerRule}
Rules: original story; no real celebrities or brands; no gore or sexual content; strong hook in the first line; emotional payoff or twist at the end.
${charsLine} Ages must be realistic: a mother/father (মা/বাবা) is "adult", never "old" — only দাদি/দাদা/নানা/নানি or an explicitly elderly person (বয়স্ক) is "old"${vil ? '; in this Village Story the elderly father IS "old"' : ''}.
${jsonScriptRule(lang)}
Return ONLY JSON:
{"genre":"chosen genre key","minutes":3,"title":"catchy ${en ? 'English' : 'Bangla'} title","hook":"one-line hook","characters":[{"name":"${en ? 'short English name' : 'short Bangla name or relation like আব্বা'}","role":"who they are","gender":"male|female","look":${LOOK_SCHEMA},"voiceStyle":"voice matching age/gender/species, e.g. deep warm old man, soft caring mother, young boy higher pitch, playful cat-like"}],
"parts":[{"summary":"what happens in this part (3-4 sentences)","bg":"one of: ${BG_IDS}","light":"day|evening|night|lantern|horror|flashback"}],
"thumbnail":{"title":"2-4 word punchy ${en ? 'English' : 'Bangla'} thumbnail text","sub":"short label"},"seo":{"description":"2 sentence YouTube description","tags":["8 tags"]}}`;
}
export async function aiOutline(args, onNote) {
  const raw = await ask(outlinePrompt(args), 3500, onNote, (j) => {
    if (!j || typeof j !== 'object') return 'answer is not a JSON object';
    if (!Array.isArray(j.characters) || !j.characters.length) return 'missing "characters" array';
    if (!Array.isArray(j.parts) || !j.parts.length) return 'missing "parts" array';
    if (!j.title) return 'missing "title"';
    return null;
  }, args && args.signal);
  return normalizeOutline(raw, args);
}

// Stage 2: one part's scenes (pure prompt builder, like outlinePrompt)
export function partTargetLines({ outline, index, linesPerPart, minutes, idea }) {
  const total = outline && outline.targetLines;
  const partCount = (outline && outline.parts && outline.parts.length) || 1;
  // Seconds share for this part (audit C1): the part's slice of the
  // whole speech budget, so aiPart can repair on estimated seconds
  // (line length), not line count alone. ±15% matches the count band.
  const withSeconds = (obj, speechSeconds, perLineHint) => {
    const perLineSeconds = perLineHint
      || (obj.charsPerLine / BANGLA_CHARS_PER_SEC + TTS_LINE_OVERHEAD_SEC + SCENE_HOLD_SEC);
    const targetSeconds = speechSeconds
      ? Math.round((speechSeconds / partCount) * 10) / 10
      : Math.round(obj.target * perLineSeconds * 10) / 10;
    return {
      ...obj, perLineSeconds,
      targetSeconds,
      minSeconds: Math.round(targetSeconds * 0.85 * 10) / 10,
      maxSeconds: Math.round(targetSeconds * 1.15 * 10) / 10,
    };
  };
  if (total && total.target) {
    const base = Math.floor(total.target / partCount);
    const target = base + (index < total.target % partCount ? 1 : 0);
    const ratioMin = total.min / total.target; const ratioMax = total.max / total.target;
    return withSeconds({
      target, min: Math.max(3, Math.ceil(target * ratioMin)), max: Math.max(target, Math.floor(target * ratioMax)),
      charsPerLine: total.charsPerLine || TARGET_CHARS_PER_LINE, explicit: !!total.explicit,
    }, total.speechSeconds, total.perLineSeconds);
  }
  if (minutes) {
    const t = targetLineCount(minutes, idea || (outline && outline.idea), outline && outline.lang,
      { genre: outline && outline.genre, model: outline && outline.model });
    const target = Math.max(3, Math.round(t.target / partCount));
    return withSeconds({ target, min: Math.ceil(target * 0.85), max: Math.max(target, Math.floor(target * 1.15)), charsPerLine: t.charsPerLine, explicit: t.explicit }, t.speechSeconds, t.perLineSeconds);
  }
  const target = Math.max(3, Math.round(linesPerPart) || 22);
  return withSeconds({ target, min: Math.ceil(target * 0.85), max: Math.max(target, Math.floor(target * 1.15)), charsPerLine: TARGET_CHARS_PER_LINE, explicit: false }, null);
}

export function partPrompt({ outline, index, genre, lang, linesPerPart, prevTail, model, episode, minutes, idea }) {
  const genreKey = genre || outline.genre || 'family';
  const g = GENRES[genreKey] || GENRES.family; const part = outline.parts[index]; const names = outline.characters.map((c) => c.name).join(', ');
  const vil = isVillage(genreKey, model || outline.model); const ep = Math.max(1, Math.round(episode) || 1);
  const target = partTargetLines({ outline, index, linesPerPart, minutes, idea });
  const requiredBgs = (part && part.requiredBgs) || [];
  const hints = outline.genreHints || detectGenreHints(idea || outline.idea || '');
  const en = lang === 'en';
  const charUnit = en ? 'English characters' : 'Bangla characters';
  const educational = (GENRES[genreKey] && GENRES[genreKey].model === 'explainer') || hints.some((h) => h.startsWith('EDUCATIONAL'));
  const infoRule = educational ? 'Include 1-3 info scenes in this part for numbers, costs, steps or key points (type "info").' : 'Use an info scene only if numbers really matter (usually none).';
  const villageRules = vil ? `
${VILLAGE_FORMULA}
${VILLAGE_NARRATION}
${VILLAGE_CHAT}
Episode ${ep}: ${index === 0 ? 'open with the hook moment, then step back into the backstory.' : 'keep the guilt/payoff arc moving; do not restart the story.'} Calm held poses only (idle/talk/think/cry/pray/phone/sit/arms), 1-2 characters on screen, one scene per sentence. No info scenes in this model.` : '';
  const chatSchema = vil ? `,
{"type":"chat","bg":"one of: ${BG_IDS}","light":"day|evening|night|lantern|horror|flashback","chat":{"kind":"group|single","title":"group or person name","members":"৪ জন সদস্য or অনলাইন","messages":[{"name":"sender name or আমি","text":"short message","mine":true|false}]},"cast":[{"name":"character name","expr":"sad","pose":"phone"}],"lines":[{"speaker":"narrator","text":"one emotional narration line about these messages","emotion":"sad and slow"}]}` : '';
  const lineRule = vil
    ? `EXACTLY ${target.min}-${target.max} lines in this part (aim ${target.target}) — count every line before answering; this part must play about ${Math.round(target.targetSeconds)} seconds, so short lines need MORE lines and long lines need fewer. Each line is ONE short spoken sentence of about ${target.charsPerLine} ${charUnit}, all narration by the single narrator${en ? ' in English first person' : ''}.`
    : `EXACTLY ${target.min}-${target.max} lines in this part (aim ${target.target}) — count every line before answering; this part must play about ${Math.round(target.targetSeconds)} seconds, so short lines need MORE lines and long lines need fewer. Each line is about ${target.charsPerLine} ${charUnit} (one sentence, or two short ones).
SPEAKERS (mandatory): at most 30% of lines may have speaker "narrator" (only scene-setting narration). Every character (${names}) must speak their own dialogue; anything spoken TO another person, a question, an order or a quote MUST use that character's exact name as speaker, never "narrator". Do not invent new characters.`;
  const requiredRule = requiredBgs.length
    ? `\nREQUIRED SCENES in this part (mandatory): at least one scene with each of these bg values — ${requiredBgs.map((bg) => `"${bg}" (${BGS[bg]})`).join(', ')}. The action must really happen there.`
    : '';
  const hintRule = hints.length ? `\nUSER'S GENRE REQUIREMENTS (mandatory): ${hints.join('; ')}.` : '';
  return `Continue writing an animated Bangla story video script. Title: "${outline.title}".
GENRE (mandatory): "${genreKey}" — ${g.bn}: ${g.hint}.${hintRule}
Characters (use these exact names as speaker): ${names}, and "narrator".
Full plan: ${outline.parts.map((p, i) => `Part ${i + 1}: ${p.summary}`).join(' | ')}
Now write PART ${index + 1} of ${outline.parts.length} only: ${part.summary}
${prevTail ? `The previous part ended with: "${prevTail}"` : 'This is the opening — start with a powerful hook line.'}
${lineRule}
NO REPEATS (mandatory): never repeat a line, and never write two lines that say the same thing in slightly different words (e.g. the same "next day father took him to the market" event twice). Every line must move the story forward with a new event, reaction or piece of dialogue.${requiredRule}
${langRule(lang)} ${vil ? '' : infoRule}${villageRules}
${jsonScriptRule(lang)}
Return ONLY JSON:
{"scenes":[{"type":"story","place":"exact place in words","bg":"one of: ${BG_IDS}","light":"day|evening|night|lantern|horror|flashback","present":["every character physically present"],"elements":["cat|dog|cow|goat|bird|fish|chicken|duck|book|phone|envelope|basket|cup|money|flower|ball|bicycle|boat|tree|umbrella|bag|plate|lamp|key"],"action":"speaker body action","cast":[{"name":"character name","expr":"neutral|happy|laugh|sad|cry|angry|surprised|scared|worried|thinking|sleepy|creepy","pose":"${POSE_IDS}"}],"sfx":"none|knock|thunder|heartbeat|whoosh|pop|ding|rain|wind","lines":[{"speaker":"narrator or character name","text":"the line","emotion":"how to say it, e.g. sad and slow"}]},
{"type":"info","info":{"title":"short title","layout":"icons|bullets|counter|compare|table","lines":["for icons: icon|label  (icons: warning, money, coin, up, down, house, phone, clock, check, cross, bulb, shop, person, tree, factory, heart, star)","for table/compare: label|value","for counter: number|label|৳"]},"lines":[{"speaker":"narrator","text":"narration while the screen shows","emotion":"clear"}]}${chatSchema}]}
A story scene holds 1-3 lines ONLY; start a NEW scene (new bg + cast) whenever place, time or who-is-present changes, and vary bg across the story — never one bg/cast for the whole part. Cast/present list EVERY character physically present in that scene (speaker + listener + anyone mentioned as there) — a mentioned character must never be missing from the frame. ${BG_GUIDE} ${POSE_GUIDE} ${STAGE_RULE}`;
}

const partShapeProblem = (j) => {
  const scenes = Array.isArray(j) ? j : j && j.scenes;
  if (!Array.isArray(scenes) || !scenes.length) return 'missing "scenes" array';
  const lines = scenes.reduce((n, sc) => n + ((sc && sc.lines) || []).filter((l) => l && String(l.text || '').trim()).length, 0);
  return lines ? null : 'scenes contain no dialogue lines with "text"';
};

export async function aiPart(args, onNote) {
  const target = partTargetLines(args);
  const ctx = { ...args, targetLines: target };
  const raw = await ask(partPrompt(args), 7000, onNote, partShapeProblem, args.signal);
  let part = normalizePart(raw, ctx);
  // Duration post-check on ESTIMATED SECONDS (audit C1), not line
  // count alone: 23 short lines can finish at 71% of target and 23
  // long lines at 131% with the count perfectly in range. Too short
  // -> ONE continuation request sized by the seconds deficit; too
  // long -> trim middle lines until the seconds fit.
  const tooShort = part._qa.estimatedSeconds < target.minSeconds * 0.92
    || part._qa.lineCount < Math.ceil(target.min * 0.8)
    || (part._qa.duplicatesRemoved > 0 && part._qa.lineCount < target.min);
  if (tooShort) {
    const secondsDeficit = Math.max(0, target.targetSeconds - part._qa.estimatedSeconds);
    let need = Math.max(
      target.target - part._qa.lineCount,
      Math.ceil(secondsDeficit / Math.max(1, target.perLineSeconds)),
      2,
    );
    if (target.explicit) need = Math.min(need, Math.max(1, target.max - part._qa.lineCount));
    const tail = partLineTexts(part.scenes).slice(-1)[0] || args.prevTail || '';
    const names = (args.outline.characters || []).map((c) => c.name).join(', ');
    const vil = isVillage(args.genre || args.outline.genre, args.model || args.outline.model);
    try {
      const extraRaw = await ask(`Continue this animated Bangla story part. Title: "${args.outline.title}". Genre: "${args.genre || args.outline.genre || 'family'}".
Characters (exact speaker names): ${names}, and "narrator". ${vil ? 'Every line is single-narrator narration.' : 'At most 30% narrator lines; characters speak their own dialogue.'}
The part so far ends with: "${tail}"
Write EXACTLY ${need} MORE lines (aim ${need}, ${Math.max(2, need - 2)}-${need + 2} acceptable) as new scenes that continue and complete this part: ${args.outline.parts[args.index].summary}
Each line about ${target.charsPerLine} ${args.lang === 'en' ? 'English' : 'Bangla'} characters. NEVER repeat or rephrase a line already written — every new line must advance the story with new action or dialogue. ${langRule(args.lang)}
${jsonScriptRule(args.lang)}
Return ONLY JSON: {"scenes":[{"type":"story","place":"exact place in words","bg":"one of: ${BG_IDS}","light":"day|evening|night|lantern|horror|flashback","present":["every character physically present"],"elements":[],"action":"speaker body action","cast":[{"name":"character name","expr":"neutral","pose":"talk"}],"lines":[{"speaker":"narrator or character name","text":"the line","emotion":"how to say it"}]}]}`, 5000, onNote, partShapeProblem, args.signal);
      const extra = normalizePart(extraRaw, { ...ctx, requiredBgs: [] });
      part = normalizePart({ scenes: [...part.scenes, ...extra.scenes] }, ctx);
      part._qa.continuationAdded = extra._qa.lineCount;
    } catch (err) {
      if (isStoppedError(err) || (args.signal && args.signal.aborted)) throw stoppedError();
      part._qa.warnings.push('continuation-failed');
    }
  }
  const tooLong = part._qa.lineCount > Math.max(target.max + 4, Math.round(target.max * 1.3))
    || (!target.explicit && part._qa.estimatedSeconds > target.maxSeconds * 1.08);
  if (tooLong) {
    part.scenes = trimPartLines(part.scenes, target.max);
    if (!target.explicit) part.scenes = trimPartToSeconds(part.scenes, target.maxSeconds);
    part._qa.lineCount = countDialogueLines(part.scenes);
    part._qa.narratorLines = part.scenes.reduce((n, s) => n + s.lines.filter((l) => isNarratorName(l.speaker)).length, 0);
    part._qa.estimatedSeconds = estimatePartSeconds(part.scenes);
    part._qa.spokenSeconds = estimateDurationSeconds(partLineTexts(part.scenes));
    part._qa.trimmed = true;
  }
  return part;
}

export async function aiCharacter(desc, onNote, signal) {
  const prompt = `Design a flat 2D cartoon character for a Bangla story video from this description: """${desc}""".
Choose colours that look good together and suit the role. Return ONLY JSON: {"name":"short Bangla name","gender":"male|female","look":${LOOK_SCHEMA},"voiceStyle":"how the voice should sound"}`;
  const raw = await ask(prompt, 800, onNote, (j) => (j && j.name ? null : 'missing character "name"'), signal);
  const [character] = normalizeCharacters([raw], 1);
  return character;
}

export async function aiImproveLine(text, instruction, lang, onNote, signal) {
  const prompt = `Rewrite this line from a Bangla cartoon story video. Instruction: ${instruction}. ${langRule(lang)} Keep it short (max 25 words).
Line: """${text}"""
Return ONLY JSON: {"text":"..."}`;
  const j = await ask(prompt, 400, onNote, (v) => (v && v.text ? null : "missing text"), signal); return sanitizeBanglaText(j.text) || sanitizeBanglaText(text);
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

const ttsSharedState = { parkedUntil: new Map(), nextStartAt: new Map() };
const ttsEngine = createTtsEngine({
  sharedState: ttsSharedState,
  getKeys: voiceKeys,
  callPool: callPoolTts,
  callDirectAzure: callDirectAzureTts,
  resolveVoice: resolveVoiceForProvider,
});
// B-01: EVERY character voice is provider-pinned, not just the
// village narrator. tts() used to rotate earliest-ready across
// Gemini+Azure, so one family/horror character alternated between
// two different people line by line. Now the first provider that
// successfully voices a given voice name is pinned for that voice;
// later lines try the pinned provider first and only switch
// (re-pinning + noting it) when that provider is fully exhausted.
// A new voice also prefers the episode's established provider, so
// the whole cast normally stays on one provider. Pinning is keyed
// by voice name: two characters deliberately given the same voice
// are the same person and share the pin.
const voicePins = new Map(); // voice name -> providerId
const voicePinLocks = new Map(); // voice name -> promise establishing the pin
let preferredProvider = null; // episode-level provider preference
export function voicePinFor(voice) { return voicePins.get(voice) || null; }
export function resetVoicePins() { voicePins.clear(); preferredProvider = null; }
// Backwards-compatible narrator names (cartoon.js imports these).
export function narratorPinFor(voice) { return voicePinFor(voice); }
export function resetNarratorPins() { resetVoicePins(); }

export function tts(text, voice, style, signal, onNote) {
  return ttsPinnedVoice(text, voice, style, signal, onNote);
}
export function ttsPinnedNarrator(text, voice, style, signal, onNote) {
  return ttsPinnedVoice(text, voice, style, signal, onNote);
}

export async function ttsPinnedVoice(text, voice, style, signal, onNote) {
  const available = [...new Set(voiceKeys().map((e) => e.providerId || 'gemini'))];
  if (available.length <= 1 || !voice) {
    // Single provider: no alternation possible. Azure still gets the
    // per-character prosody variant (B-01 distinctness).
    const only = available[0];
    const styled = only === 'azure' ? azureStyleForVoice(voice, style) : style;
    return ttsEngine.tts(text, voice, styled, signal, onNote);
  }
  // Batch concurrency 2: the first two lines of a voice must not both
  // start unpinned and land on different providers (audit-2 #9).
  // While one line establishes the pin, others wait for it, then use
  // the pinned order. If establishment fails, a waiter retries.
  if (!voicePins.has(voice) && voicePinLocks.has(voice)) {
    try { await voicePinLocks.get(voice); } catch { /* establisher failed; fall through */ }
    if (signal && signal.aborted) { const e = new Error('Aborted'); e.name = 'AbortError'; e.code = 'ABORTED'; throw e; }
    return ttsPinnedVoice(text, voice, style, signal, onNote);
  }
  const establishing = !voicePins.has(voice);
  let releaseLock = null;
  if (establishing) {
    voicePinLocks.set(voice, new Promise((resolve) => { releaseLock = resolve; }));
  }
  try {
    return await ttsPinnedVoiceInner(text, voice, style, signal, onNote, available);
  } finally {
    if (establishing) { voicePinLocks.delete(voice); if (releaseLock) releaseLock(); }
  }
}

async function ttsPinnedVoiceInner(text, voice, style, signal, onNote, available) {
  const pinned = voicePins.get(voice);
  const first = pinned && available.includes(pinned) ? pinned
    : preferredProvider && available.includes(preferredProvider) ? preferredProvider
      : null;
  const order = first ? [first, ...available.filter((x) => x !== first)] : available;
  let lastErr = null;
  for (const providerId of order) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const ab = await ttsWithProvider(providerId, text, voice, style, signal, onNote);
      if (pinned && pinned !== providerId && onNote) {
        onNote(`Voice provider for ${voice} switched to ${providerId === 'azure' ? 'Azure' : 'Gemini'} (previous provider exhausted) — it stays pinned there now. (ভয়েসের উৎস বদলেছে)`);
      }
      voicePins.set(voice, providerId);
      preferredProvider = providerId;
      return ab;
    } catch (err) {
      if (err && (err.name === 'AbortError' || err.code === 'ABORTED')) throw err;
      lastErr = err;
    }
  }
  throw lastErr || new Error('NO_KEY');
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
      sharedState: ttsSharedState,
      getKeys: () => voiceKeys().filter((e) => e.providerId === providerId),
      callPool: callPoolTts,
      callDirectAzure: callDirectAzureTts,
      resolveVoice: resolveVoiceForProvider,
    });
  }
  const styled = providerId === 'azure' ? azureStyleForVoice(voice, style) : style;
  return providerEngines[providerId].tts(text, voice, styled, signal, onNote);
}

// ── SRT / WebVTT parsing (pure, unit-tested) ──
// Handles BOM/CRLF, VTT headers + NOTE/STYLE blocks, cue ids, settings
// after the end time, multi-line cue text, HTML tags, speaker labels
// ("নাম: …", "- নাম: …", "[নাম] …") and malformed blocks (skipped and
// counted, never fatal). Timestamps may be h:mm:ss,mmm, mm:ss.mmm or
// ss.mmm — the old parser required two colons, so mm:ss cues all
// collapsed to 0–2s and playback stuck on the first scene.
export function parseSrtTime(raw) {
  const m = String(raw || '').trim().match(/^(?:(\d+):)?(?:(\d+):)?(\d+)(?:[,.](\d{1,3}))?$/);
  if (!m) return null;
  const [, a, b, sec, ms] = m;
  const hours = a != null && b != null ? Number(a) : 0;
  const mins = a != null && b != null ? Number(b) : a != null ? Number(a) : 0;
  return hours * 3600 + mins * 60 + Number(sec) + Number((ms || '0').padEnd(3, '0')) / 1000;
}
// A colon prefix is only a speaker when it looks like a person name
// (audit-2 #8): "আমি বললাম: যাও" and "hello: world" are sentences, not
// characters. Bracketed labels go through the same check.
export const SRT_NON_NAMES = ['সময়', 'স্থান', 'তারিখ', 'নোট', 'দৃশ্য', 'অধ্যায়', 'চ্যাপ্টার', 'পর্ব', 'scene', 'time', 'place', 'note', 'chapter', 'episode', 'location', 'date'];
export function isSrtSpeakerName(raw) {
  const name = String(raw || '').trim();
  if (!name || name.length > 14 || /\d/.test(name)) return false;
  if (SRT_NON_NAMES.includes(name.toLowerCase())) return false;
  if (/[।.!?,;]$/.test(name)) return false;
  const words = name.split(/\s+/);
  if (words.length > 3) return false;
  // Pronoun-led phrases and verb endings are narration, not names.
  if (words.length > 1 && /^(আমি|তুমি|আপনি|সে|তিনি|এটা|ওটা|এই|সেই)$/.test(words[0])) return false;
  if (/(বললাম|বলল|বললেন|বলেন|বলি|কইলাম|কইল|করলাম|করল|গেলাম|গেল|আসলাম|আসল|দেখলাম|শুনলাম)$/.test(words[words.length - 1])) return false;
  // Latin names are capitalised; a lowercase latin word is a sentence.
  if (/^[a-z]/.test(name)) return false;
  return true;
}
export function parseSrtCues(text) {
  const clean = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const blocks = clean.split(/\n\s*\n/);
  const cues = []; let skipped = 0;
  blocks.forEach((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    if (/^WEBVTT/i.test(lines[0]) || /^(NOTE|STYLE|REGION)\b/i.test(lines[0])) return;
    const ti = lines.findIndex((l) => l.includes('-->'));
    if (ti < 0) { skipped += 1; return; }
    const [rawStart, rawEnd] = lines[ti].split('-->');
    const start = parseSrtTime(rawStart);
    const end = parseSrtTime(String(rawEnd || '').trim().split(/\s+/)[0]);
    const body = lines.slice(ti + 1).join(' ')
      .replace(/<[^>]+>/g, '').replace(/\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
    if (start == null || end == null || !body) { skipped += 1; return; }
    let speakerName = ''; let cueText = body;
    const sp = body.match(/^\[([^\]]{1,24})\]\s*(.+)$/) || body.match(/^-?\s*([^:：]{1,24})[:：]\s*(.+)$/);
    if (sp && isSrtSpeakerName(sp[1])) {
      speakerName = sp[1].trim(); cueText = sp[2].trim();
    }
    cues.push({ start, end: Math.max(end, start + 0.4), text: cueText, speakerName });
  });
  cues.sort((x, y) => x.start - y.start);
  return { cues, skipped };
}
// Contiguous scene plan on the SRT timeline: absolute timing is kept
// (uploaded-voice sync), a leading gap becomes a silent intro scene,
// gaps between cues extend the previous scene, overlaps are clamped
// to the next cue's start, and every scene is at least 0.6s so
// playback/export always advance scene by scene.
export function buildSrtScenePlan(cues) {
  const list = (Array.isArray(cues) ? cues : []).filter((c) => c && c.text);
  if (!list.length) return [];
  const plan = [];
  // Any leading offset becomes an intro scene (was: <=0.3s dropped, so
  // every scene ran early against the uploaded voice — audit-2 #7).
  if (list[0].start > 0.001) plan.push({ start: 0, end: list[0].start, text: '', speakerName: '', intro: true });
  list.forEach((cue, i) => {
    const next = list[i + 1];
    let end;
    if (!next) end = Math.max(cue.end, cue.start + 1.2);
    else if (next.start > cue.end + 1.5) {
      // Long silence: caption ends with the cue, a silent gap scene
      // holds the timing instead of stretching the caption.
      end = Math.max(cue.end, cue.start + 0.4);
      plan.push({ start: cue.start, end, text: cue.text, speakerName: cue.speakerName || '', intro: false });
      plan.push({ start: end, end: next.start, text: '', speakerName: '', intro: true });
      return;
    } else {
      // Short gap holds this scene; overlap clamps to the next cue's
      // start. Starts stay absolute — no cumulative drift from a
      // minimum-duration push (dense cues get short scenes).
      end = next.start > cue.start ? next.start : cue.start + 0.1;
    }
    plan.push({ start: cue.start, end, text: cue.text, speakerName: cue.speakerName || '', intro: false });
  });
  // Only duplicate/degenerate timestamps may shift a start, by the
  // smallest amount that keeps scenes ordered and positive.
  for (let i = 1; i < plan.length; i += 1) {
    if (plan[i].start < plan[i - 1].end) plan[i].start = plan[i - 1].end;
    if (plan[i].end <= plan[i].start) plan[i].end = plan[i].start + 0.1;
  }
  return plan;
}
