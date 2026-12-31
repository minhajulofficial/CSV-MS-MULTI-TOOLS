// Cartoon Story Maker — AI-assisted flat 2D Bangla story videos.
// Steps: ① style model ② AI story (or own script/SRT) ③ characters ④ AI voice (or own voice) ⑤ scene editor ⑥ export.
import { U } from './core';
import {
  WW, WH, GROUND, SKINS, HAIR, OUTFITS, BOTTOMS, EXPR, POSES, AGES, BGS, ICONS, PARTICLES, PROPS,
  BODIES, HEIGHTS, FACE_SHAPES, EYE_STYLES, BROW_STYLES, NOSE_STYLES, HATS, GLASSES_STYLES, EARRINGS, NECKLACES, SHOES, SPECIES, BEARDS,
  newChar, drawChar, drawBg, drawLight, drawIcon, drawParticles, drawSceneElements, SCENE_ELEMENT_IDS, isOutdoor, ANIMATED_BGS, mouthShapeFor,
} from './cartoon_art';
import { VOICES, aiOutline, aiPart, aiCharacter, aiImproveLine, tts, ttsPinnedNarrator, resetNarratorPins, hasVoiceSource, voiceKeyInfo, seoForCompletedStory, targetLineCount, partTargetLines, estimateLineSeconds, estimateSceneSeconds, estimateScenesDuration, dedupeNearDuplicates, MODEL_TYPES, MODEL_TYPE_GROUPS, detectGenreKey, inferSceneBg, extractSceneElements, lineActionPose, emotionToExpr, castVoiceForCharacter, castVoiceStyleFor, repairVoiceStyle, parseSrtCues, buildSrtScenePlan, sanitizeLook, uniqueCharName, pickUnusedVoice, isStoppedError, mentionsName, parseInfoNumber } from './cartoon_ai';
import { runVoiceBatch } from './cartoon_tts';
import { DEMO_STORIES } from './cartoon_demos';
import { DEMO_VOICE_ASSETS, demoVoiceAsset, demoVoiceHash } from './cartoon_demo_voice';

const FONT = 'Hind Siliguri';
const LIGHTS = { day: 'Day (দিন)', evening: 'Afternoon / evening (বিকেল)', night: 'Night (রাত)', lantern: 'Night + hurricane lamp (হারিকেন)', horror: 'Horror (dark · অন্ধকার)', flashback: 'Flashback (sepia · ফ্ল্যাশব্যাক)' };
const CAMS = { auto: 'Auto (অটো)', calm: 'Calm slow zoom (শান্ত জুম)', static: 'Static (light drift · স্থির)', zoomIn: 'Slow zoom in (জুম ইন)', zoomOut: 'Zoom out (জুম আউট)', speaker: 'Speaker close-up (ক্লোজআপ)', panLR: 'Pan →', panRL: 'Pan ←', shake: 'Shake (horror · ঝাঁকুনি)' };
const TRANS = { cut: 'Cut (কাট)', fade: 'Fade to black (কালো ফেড)', flash: 'White flash (সাদা ফ্ল্যাশ)', slide: 'Slide (স্লাইড)', zoom: 'Zoom (জুম)' };
const SFX = { none: '—', knock: 'Door knock (টোকা)', thunder: 'Thunder (বজ্রপাত)', heartbeat: 'Heartbeat (হার্টবিট)', whoosh: 'Whoosh (হুশ)', pop: 'Pop (পপ)', ding: 'Ding (টুং)', rain: 'Rain (whole scene · বৃষ্টি)', wind: 'Wind (whole scene · বাতাস)' };
const LAYOUTS = { icons: 'Icon row (আইকন সারি)', bullets: 'Bullet list (পয়েন্ট লিস্ট)', counter: 'Counting number (সংখ্যা গোনা)', compare: 'Comparison bars (তুলনা বার)', table: 'Accounts table (হিসাব টেবিল)' };
const TYPES = { story: 'Story scene (গল্পের দৃশ্য)', chat: 'Phone chat (ফোন চ্যাট)', info: 'Info / accounts (ইনফো)', title: 'Title card (টাইটেল কার্ড)', outro: 'Outro (subscribe · শেষ)' };
const SUBS = { auto: 'By model (auto · অটো)', bubble: 'Speech bubble (স্পিচ বাবল)', bottom: 'Bottom subtitles (সাবটাইটেল)', karaoke: 'Big captions (word highlight · ক্যাপশন)', none: 'None (কিছু না)' };
const EXPR_BN = { neutral: 'Neutral (স্বাভাবিক)', happy: 'Happy (হাসি)', laugh: 'Big laugh (অট্টহাসি)', sad: 'Sad (দুঃখ)', cry: 'Crying (কান্না)', angry: 'Angry (রাগ)', surprised: 'Surprised (অবাক)', scared: 'Scared (ভয়)', worried: 'Worried (চিন্তিত)', thinking: 'Thinking (ভাবনা)', sleepy: 'Sleepy (ঘুম ঘুম)', creepy: 'Creepy smile (ভৌতিক হাসি)' };
const POSE_BN = { idle: 'Standing (দাঁড়িয়ে)', talk: 'Talking pose (কথা বলা)', point: 'Pointing (আঙুল দেখানো)', wave: 'Waving (হাত নাড়া)', think: 'Thinking (চিন্তা)', hips: 'Hands on hips (কোমরে হাত)', handsUp: 'Both hands up (হাত উপরে)', shrug: 'Shrug (কাঁধ ঝাঁকানো)', pray: 'Praying (দোয়া)', phone: 'On phone (ফোনে)', cry: 'Wiping eyes (চোখ মোছা)', arms: 'Arms folded (হাত ভাঁজ)', walk: 'Walking (হাঁটা)', run: 'Running (দৌড়)', dance: 'Dancing (নাচ)', hug: 'Hugging (জড়িয়ে ধরা)', eat: 'Eating / drinking (খাওয়া)', read: 'Reading / writing (পড়া/লেখা)', sit: 'Sitting (বসা)', lie: 'Lying (শোয়া)', bag: 'Bag on shoulder (কাঁধে ব্যাগ)', umbrella: 'Holding umbrella (ছাতা)' };
const PRESETS = {
  'বাবা': { age: 'old', hair: 'bald', hairColor: '#e6e6e6', outfit: 'panjabi', top: '#f1ece0', bottom: 'lungi', bottomColor: '#3f6a8f', beard: 'white', glasses: true },
  'শিক্ষক': { age: 'adult', hair: 'side', outfit: 'panjabi', top: '#e8dfc8', bottom: 'pajama', bottomColor: '#ffffff', beard: 'mustache', glasses: true, prop: 'redpen' },
  'মা': { age: 'adult', female: true, hair: 'bun', outfit: 'sari', top: '#3f8a7a' },
  'দাদা': { age: 'old', hair: 'bald', hairColor: '#e6e6e6', outfit: 'vest', top: '#eee4cc', bottom: 'lungi', bottomColor: '#5a7a4a', beard: 'white', gamcha: 'shoulder', glasses: true },
  'দাদি': { age: 'old', female: true, hair: 'bun', hairColor: '#d6d6d6', outfit: 'sari', top: '#f1f1ea' },
  'ছেলে': { age: 'adult', hair: 'side', outfit: 'shirt', top: '#e8f0f6', bottom: 'pants', bottomColor: '#2f3e57' },
  'মেয়ে': { age: 'adult', female: true, hair: 'long', outfit: 'kameez', top: '#c2557a' },
  'শিশু': { age: 'child', hair: 'curly', outfit: 'tshirt', top: '#f0b43c', bottom: 'shorts', bottomColor: '#3a5f9a' },
  'স্কুলছাত্র': { age: 'teen', hair: 'short', outfit: 'school', top: '#ffffff', bottom: 'pants', bottomColor: '#25344f' },
  'হুজুর': { age: 'adult', hair: 'short', outfit: 'panjabi', top: '#ffffff', bottom: 'pajama', bottomColor: '#ffffff', beard: 'beard' },
  'অফিসার': { age: 'adult', hair: 'side', outfit: 'suit', top: '#2f3e57', bottom: 'pants', bottomColor: '#2f3e57', glasses: true },
  'বোরকা': { age: 'adult', female: true, hair: 'hijab', outfit: 'burka', top: '#2c2c34' },
  'ভূত': { age: 'adult', female: true, hair: 'ghost', outfit: 'sari', top: '#e9ecef', ghost: true },
  'মাসকট': { rig: 'stick', age: 'adult', hair: 'bald', outfit: 'shirt', top: '#ffffff', bottom: 'pants', bottomColor: '#2b2b2b', glasses: true, gamcha: 'head' },
  'রিকশাওয়ালা': { age: 'adult', skin: '#c98e5f', hair: 'short', outfit: 'vest', top: '#e8e0cc', bottom: 'lungi', bottomColor: '#7a4a8f', gamcha: 'head' },
  'দোকানদার': { age: 'adult', hair: 'side', outfit: 'panjabi', top: '#d9e6d0', bottom: 'lungi', bottomColor: '#4f7a4a', beard: 'mustache', glasses: true },
  'ডাক্তার': { age: 'adult', hair: 'side', outfit: 'shirt', top: '#ffffff', bottom: 'pants', bottomColor: '#2f3e57', glasses: true },
  'পুলিশ': { age: 'adult', hair: 'short', outfit: 'shirt', top: '#2f4a7a', bottom: 'pants', bottomColor: '#24344f' },
  'কৃষক': { age: 'adult', skin: '#a8713f', hair: 'short', outfit: 'vest', top: '#eee4cc', bottom: 'lungi', bottomColor: '#3e7a3a', beard: 'mustache', gamcha: 'shoulder' },
  'জেলে': { age: 'adult', skin: '#c98e5f', hair: 'curly', outfit: 'tshirt', top: '#d9603b', bottom: 'lungi', bottomColor: '#38548a', gamcha: 'head' },
  'বউ': { age: 'adult', female: true, hair: 'bun', outfit: 'sari', top: '#c0172a', bindi: true },
  'বর': { age: 'adult', hair: 'side', outfit: 'panjabi', top: '#f3e5c0', bottom: 'pajama', bottomColor: '#ffffff' },
  'নার্স': { age: 'adult', female: true, hair: 'bun', outfit: 'doctorcoat', top: '#ffffff', bottom: 'salwar', bottomColor: '#dfe9f2', prop: 'stethoscope' },
  'ইঞ্জিনিয়ার': { age: 'adult', hair: 'side', outfit: 'shirt', top: '#f0b43c', bottom: 'jeans', bottomColor: '#2f4a7a', hat: 'helmet', hatColor: '#f0b43c' },
  'উকিল': { age: 'adult', hair: 'side', outfit: 'blazer', top: '#1c2430', bottom: 'pants', bottomColor: '#1c2430', glasses: true, glassesStyle: 'square', prop: 'book' },
  'বিচারক': { age: 'old', hair: 'bald', hairColor: '#e6e6e6', outfit: 'coat', top: '#2c2438', glasses: true, beard: 'white' },
  'সাংবাদিক': { age: 'adult', female: true, hair: 'bob', outfit: 'jacket', top: '#7a4a8f', bottom: 'jeans', bottomColor: '#2f3e57', prop: 'mic' },
  'ক্রিকেটার': { age: 'teen', hair: 'spiky', outfit: 'jersey', top: '#17694e', bottom: 'pants', bottomColor: '#ffffff', prop: 'bat', shoes: 'sneaker', shoeColor: '#ffffff' },
  'ফুটবলার': { age: 'teen', hair: 'mohawk', outfit: 'jersey', top: '#c8323a', bottom: 'shorts', bottomColor: '#ffffff', shoes: 'sneaker', shoeColor: '#e83b3b' },
  'গায়ক': { age: 'adult', hair: 'wavy', outfit: 'hoodie', top: '#2a7a8c', bottom: 'jeans', bottomColor: '#24344f', glasses: true, glassesStyle: 'sunglasses', prop: 'guitar' },
  'রাঁধুনি': { age: 'adult', hair: 'short', outfit: 'apron', top: '#f4f1ea', bottom: 'cargo', bottomColor: '#5a5a5a', hat: 'chef', beard: 'mustache' },
  'তাঁতি': { age: 'old', hair: 'bald', hairColor: '#e6e6e6', outfit: 'vest', top: '#e8e0cc', bottom: 'dhoti', bottomColor: '#f1ece0', glasses: true, beard: 'stubble' },
  'কুমার': { age: 'adult', skin: '#a8713f', hair: 'curly', outfit: 'tshirt', top: '#c98a4b', bottom: 'lungi', bottomColor: '#7a4a26', gamcha: 'head' },
  'নাপিত': { age: 'adult', hair: 'undercut', outfit: 'shirt', top: '#9fd8ef', bottom: 'pants', bottomColor: '#2f3e57', beard: 'goatee' },
  'ড্রাইভার': { age: 'adult', hair: 'short', outfit: 'shirt', top: '#3f8a7a', bottom: 'cargo', bottomColor: '#4a4a4a', hat: 'cap', hatColor: '#17694e' },
  'ব্যাংকার': { age: 'adult', female: true, hair: 'ponytail', outfit: 'blazer', top: '#2f3e57', bottom: 'leggings', bottomColor: '#1c2430', earrings: 'stud', necklace: 'pendant', shoes: 'heel', shoeColor: '#1c2430' },
  'প্রবাসী': { age: 'adult', hair: 'side', outfit: 'jacket', top: '#37414f', bottom: 'jeans', bottomColor: '#2f4a7a', glasses: true, glassesStyle: 'sunglasses', prop: 'phone', shoes: 'sneaker', shoeColor: '#ffffff' },
  'মুক্তিযোদ্ধা': { age: 'old', hair: 'bald', hairColor: '#e6e6e6', outfit: 'panjabi', top: '#e8dfc8', bottom: 'pajama', bottomColor: '#ffffff', beard: 'white', prop: 'lathi' },
  'সৈনিক': { age: 'adult', body: 'strong', hair: 'short', outfit: 'army', top: '#4a6a3a', bottom: 'cargo', bottomColor: '#3e5c32', hat: 'helmet', hatColor: '#3e5c32', shoes: 'boot', shoeColor: '#2c2c2c' },
  'দমকলকর্মী': { age: 'adult', body: 'strong', hair: 'short', outfit: 'coat', top: '#c8323a', bottom: 'cargo', bottomColor: '#37414f', hat: 'helmet', hatColor: '#f0b43c', shoes: 'boot', shoeColor: '#1c2430' },
  'চা-ওয়ালা': { age: 'adult', skin: '#c98e5f', hair: 'short', outfit: 'vest', top: '#e8e0cc', bottom: 'lungi', bottomColor: '#38548a', gamcha: 'shoulder', prop: 'cup' },
  'ফেরিওয়ালা': { age: 'adult', hair: 'curly', outfit: 'shirt', top: '#d9603b', bottom: 'lungi', bottomColor: '#3e7a3a', hat: 'straw', prop: 'basket' },
  'নাবিক': { age: 'adult', hair: 'short', outfit: 'sweater', top: '#2f4a7a', bottom: 'pants', bottomColor: '#f4f1ea', hat: 'cap', hatColor: '#ffffff', beard: 'beard' },
  'পাইলট': { age: 'adult', hair: 'side', outfit: 'blazer', top: '#1c2f4a', bottom: 'pants', bottomColor: '#1c2f4a', hat: 'cap', hatColor: '#1c2f4a', glasses: true, glassesStyle: 'sunglasses' },
  'ছাত্রী': { age: 'teen', female: true, hair: 'twintails', outfit: 'school', top: '#ffffff', bottom: 'skirt', bottomColor: '#25344f', prop: 'book', shoes: 'sneaker', shoeColor: '#ffffff' },
  'কিশোরী': { age: 'teen', female: true, hair: 'ponytail', outfit: 'kurti', top: '#e86aa8', bottom: 'salwar', bottomColor: '#f4f1ea', earrings: 'hoop' },
  'গৃহিণী': { age: 'adult', female: true, hair: 'bun', outfit: 'sari', top: '#7a4a8f', earrings: 'jhumka', necklace: 'chain', bindi: true },
  'বেবি': { age: 'baby', hair: 'curly', outfit: 'frock', top: '#9fd8ef', shoes: 'bare' },
  'রাজা': { age: 'adult', body: 'round', hair: 'side', outfit: 'coat', top: '#7a1f2b', hat: 'crown', beard: 'beard', prop: 'sword', necklace: 'chain' },
  'রানি': { age: 'adult', female: true, hair: 'long', outfit: 'gown', top: '#7a4a8f', hat: 'crown', earrings: 'jhumka', necklace: 'pearl', shoes: 'heel', shoeColor: '#d8b44a' },
  'জাদুকর': { age: 'old', hair: 'long', hairColor: '#e6e6e6', outfit: 'coat', top: '#2c4a7a', hat: 'witch', beard: 'longbeard', prop: 'wand' },
  'পরী': { age: 'teen', female: true, hair: 'long', hairColor: '#e86aa8', outfit: 'gown', top: '#f2c4dd', hat: 'flower', prop: 'wand' },
  'ডাইনি': { age: 'old', female: true, skin: '#a8c69a', hair: 'ghost', outfit: 'gown', top: '#2c2438', hat: 'witch', eyes: 'big' },
  'সুপারহিরো': { age: 'adult', body: 'strong', hair: 'spiky', outfit: 'jersey', top: '#2456a8', bottom: 'leggings', bottomColor: '#c8323a', shoes: 'boot', shoeColor: '#c8323a' },
  'বিড়াল': { age: 'child', species: 'cat', skin: '#e8a13c', hair: 'bald', outfit: 'tshirt', top: '#f4f1ea', bottom: 'shorts', bottomColor: '#c2557a', shoes: 'bare' },
  'কুকুর': { age: 'child', species: 'dog', skin: '#c98a4b', hair: 'bald', outfit: 'tshirt', top: '#3f8a7a', bottom: 'shorts', bottomColor: '#2f3e57', shoes: 'bare' },
  'গরু': { age: 'adult', species: 'cow', skin: '#f1ece0', hair: 'bald', outfit: 'vest', top: '#e8e0cc', bottom: 'lungi', bottomColor: '#3e7a3a', shoes: 'bare' },
  'ছাগল': { age: 'teen', species: 'goat', skin: '#d8cfc0', hair: 'bald', outfit: 'tshirt', top: '#f0b43c', bottom: 'shorts', bottomColor: '#7a4a26', beard: 'goatee', shoes: 'bare' },
  'পাখি': { age: 'child', species: 'bird', skin: '#7ac7e8', hair: 'bald', outfit: 'tshirt', top: '#e86a2a', bottom: 'shorts', bottomColor: '#2a7a8c', shoes: 'bare' },
  'রোবট': { age: 'adult', species: 'robot', skin: '#c7d2dc', hair: 'bald', outfit: 'jacket', top: '#7a8794', bottom: 'cargo', bottomColor: '#4a5566', eyes: 'dot', shoes: 'boot', shoeColor: '#37414f' },
  'এলিয়েন': { age: 'teen', species: 'alien', skin: '#a8dd8a', hair: 'bald', outfit: 'hoodie', top: '#2c4a3a', bottom: 'leggings', bottomColor: '#1c2f24', eyes: 'big', shoes: 'sneaker', shoeColor: '#7ac74f' },
};
const KEY_BG = [[/বৃদ্ধাশ্রম/, 'oldage'], [/মসজিদ/, 'mosque'], [/মাদ্রাসা/, 'madrasa'], [/চায়ের দোকান|চা স্টল|চায়ের স্টল/, 'teastall'], [/নদীর ঘাট|ঘাটে|নৌকা/, 'ghat'], [/প্রাসাদ|রাজবাড়ি/, 'palace'], [/রেলস্টেশন|স্টেশন|ট্রেন/, 'station'], [/বিয়েবাড়ি|বিয়ে বাড়ি/, 'wedding'], [/ছাদ/, 'rooftop'], [/খেলার মাঠ/, 'playground'], [/হাটে|হাটবার|সাপ্তাহিক হাট/, 'haat'], [/রান্না|চুলা/, 'kitchen'], [/খাবার টেবিল|খাইতে বস|খেতে বস/, 'dining'], [/শোবার|বিছানা/, 'bedroom'], [/উঠান|উঠোন/, 'yard'], [/দোকান/, 'shop'], [/বাজার/, 'market'], [/স্কুল|ক্লাস/, 'school'], [/হাসপাতাল|ডাক্তার/, 'hospital'], [/অফিস/, 'office'], [/শহর|ঢাকা/, 'city'], [/রাস্তা|রিকশা/, 'road'], [/কবর|গোরস্থান|শ্মশান/, 'graveyard'], [/পুকুর/, 'pond'], [/ক্ষেত|ধানক্ষেত|মাঠে|নদী/, 'field'], [/ঘরে|টিভি দেখ|টিভির সামনে/, 'living']];
const KEY_LIGHT = [[/ভূত|জ্বিন|অশরীরী|নিশি|পেত্নী/, 'horror'], [/হারিকেন|কুপি|লন্ঠন/, 'lantern'], [/রাত|রাইত|মাঝরাত/, 'night'], [/সন্ধ্যা|বিকাল|বিকেল/, 'evening'], [/ছোটবেলা|মনে পড়|নব্বই/, 'flashback']];
const KEY_EXPR = [[/কান্দ|কাঁদ|চোখে পানি/, 'cry'], [/হাহা|হাসতে হাসতে|অট্টহাসি/, 'laugh'], [/হাস|খুশি|আনন্দ/, 'happy'], [/রাগ|চিল্লা|ধমক/, 'angry'], [/ভয়|আতঙ্ক/, 'scared'], [/অবাক/, 'surprised'], [/ভাবছ|ভাবতে|মনে মনে ভাব/, 'thinking'], [/ঘুম|হাই তুল/, 'sleepy'], [/ভৌতিক হাসি|অদ্ভুত হাসি/, 'creepy'], [/চিন্তা/, 'worried'], [/দুঃখ|কষ্ট|মন খারাপ/, 'sad']];
const KEY_SFX = [[/দরজায়|টোকা|ঠক ঠক/, 'knock'], [/বজ্র|ঠাডা/, 'thunder'], [/বৃষ্টি/, 'rain'], [/বাতাস|ঝড়/, 'wind'], [/বুক ধড়ফড়/, 'heartbeat'], [/হুশ করে|শাঁ করে/, 'whoosh'], [/টুং|ঘণ্টা বাজ/, 'ding'], [/পট করে|ফট করে/, 'pop']];

const sid = () => `s${Math.random().toString(36).slice(2, 8)}`;
const fmt = (t) => { const m = Math.floor(t / 60); const s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const back = (x) => { const c1 = 1.7; return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const layoutX = (n) => {
  const count = Math.max(1, Math.round(Number(n) || 1));
  const fixed = [[0.5], [0.36, 0.64], [0.26, 0.5, 0.74], [0.2, 0.4, 0.6, 0.8]][count - 1];
  if (fixed) return fixed.slice();
  // 5+ cast: even slots across the stage — never undefined/NaN (B-1).
  return Array.from({ length: count }, (_, i) => 0.15 + (0.7 * i) / (count - 1));
};
// Cast-aware camera fit: cap zoom and clamp centre so the whole cast
// stays inside the frame for calm/static/zoom moves. If the cast is
// wider than the visible world width (portrait), centre on the cast
// at zoom 1 instead of cropping further. Pure — unit-tested.
const castFitCamera = (cx, z, bw, bounds) => {
  if (!bounds) return { cx, z };
  const lo = Math.min(bounds[0], bounds[1]); const hi = Math.max(bounds[0], bounds[1]);
  const need = hi - lo; if (!(need > 0) || !(bw > 0)) return { cx, z };
  const zz = Math.min(z, Math.max(1, bw / need)); const w = bw / zz;
  const cc = need <= w ? clamp(cx, hi - w / 2, lo + w / 2) : (lo + hi) / 2;
  return { cx: cc, z: zz };
};
// Selection after deleting index i from a list that will have
// `remaining` scenes: same index, clamped to the new last scene;
// 0 when none remain (editor shows 0/0 + "+ New", never "8/7").
const selAfterDelete = (i, remaining) => (remaining <= 0 ? 0 : clamp(i, 0, remaining - 1));
// Canonical duration model lives in cartoon_ai.js — every panel and
// the timeline derive from it, so estimates can never disagree.
const estDur = (txt) => estimateLineSeconds(txt);
const baseScene = (o) => ({ id: sid(), start: 0, end: 3, text: '', speaker: '', emotion: '', cast: [], bg: 'yard', bgColor: '#e9e1cf', light: 'day', cam: 'auto', trans: 'cut', sfx: 'none', sfxVol: 1, particles: 'auto', type: 'story', frame: 'auto', durManual: false, subtitlesOn: 'auto', speechOn: 'auto', karaokeOn: 'auto', elements: [], place: '', info: { title: '', layout: 'icons', lines: '' }, chat: { kind: 'group', title: '', members: '', messages: [] }, ...o });
const bnNum = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

// __PURE_HELPERS_START__
// Pure UI helpers (no DOM / no imports) — unit-tested by extracting this
// block in tests/ui.test.mjs. Keep everything between the markers
// self-contained: only reference names defined inside the block.
export const bnDigits = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
// ── QA 2026-12-31 pure helpers ──
// Grapheme-safe text cuts (C14): Bangla conjuncts / combining marks
// must never be split by a slice. Intl.Segmenter where available;
// fallback joins combining marks, virama-linked consonants and ZWJ
// sequences onto their base code point.
export function graphemes(text) {
  const t = String(text || '');
  if (!t) return [];
  try {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t)].map((x) => x.segment);
    }
  } catch { /* fall through */ }
  const out = [];
  for (const ch of t) {
    const prev = out[out.length - 1];
    if (prev && (/[\u0300-\u036f\u0981-\u0983\u09bc\u09be-\u09c4\u09c7\u09c8\u09cb-\u09cd\u09d7\u09e2\u09e3\ufe00-\ufe0f]/.test(ch)
      || prev.endsWith('\u09cd') || prev.endsWith('\u200d') || ch === '\u200d')) out[out.length - 1] = prev + ch;
    else out.push(ch);
  }
  return out;
}
export function graphemeSlice(text, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  return graphemes(text).slice(0, n).join('');
}
// Ellipsise to a pixel width cutting only on grapheme boundaries.
export function fitTextToWidth(text, maxWidth, measure) {
  const t = String(text || '');
  const maxW = Math.max(1, Number(maxWidth) || 1);
  if (!t || measure(t) <= maxW) return t;
  const parts = graphemes(t);
  let lo = 0; let hi = parts.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(`${parts.slice(0, mid).join('')}…`) <= maxW) lo = mid; else hi = mid - 1;
  }
  return lo ? `${parts.slice(0, lo).join('')}…` : '…';
}
// Audible part of a clip from its 60fps envelope (A1 dead air): TTS /
// pre-made clips carry ~1s trailing + ~0.25s leading silence, so the
// scene is retimed to the audible end and playback starts at the
// audible start. Small pads keep quiet consonants; a near-silent or
// barely-trimmed clip is returned whole.
export function audibleClipRange(env, duration) {
  const dur = Math.max(0, Number(duration) || 0);
  const full = { start: 0, end: dur, length: dur, trimmed: 0 };
  if (!env || !env.length || !(dur > 0)) return full;
  const fps = env.length / dur;
  let first = -1; let last = -1;
  for (let i = 0; i < env.length; i += 1) {
    if ((Number(env[i]) || 0) > 0.07) { if (first < 0) first = i; last = i; }
  }
  if (first < 0) return full;
  const start = Math.max(0, first / fps - 0.06);
  const end = Math.min(dur, (last + 1) / fps + 0.1);
  if (end - start < 0.25 || dur - (end - start) < 0.15) return full;
  return { start, end, length: end - start, trimmed: dur - (end - start) };
}
// Chat reading floor + info silence cap (C2). Chat duration was its
// narration line only (25 chars/s reading demand); info held the
// full reading floor as silence after a short narration.
export function chatReadingSeconds(scene) {
  const msgs = scene && scene.chat && Array.isArray(scene.chat.messages) ? scene.chat.messages : [];
  const chars = msgs.reduce((a, m) => a + String((m && m.text) || '').replace(/\s/g, '').length, 0);
  if (!chars) return 0;
  return Math.min(14, 1.2 + chars / 14);
}
export function adjustedSceneSeconds(scene, baseSeconds, narrationSeconds) {
  const base = Math.max(0.1, Number(baseSeconds) || 0.1);
  const sc = scene || {};
  if (sc.type === 'chat') return Math.max(base, chatReadingSeconds(sc));
  if (sc.type === 'info') {
    const narr = Number(narrationSeconds);
    if (Number.isFinite(narr) && narr > 0) return Math.min(base, narr + 1.2);
  }
  return base;
}
// Clips longer than their scene (B-04): counted for the export
// warning; scheduleVoice also clamps playback at the scene end.
export function countClipOverlaps(scenes, voicedFlags, clipDurations, tolerance = 0.35) {
  const list = Array.isArray(scenes) ? scenes : [];
  const tol = Math.max(0, Number(tolerance) || 0);
  return list.filter((sc, i) => {
    if (!sc || !['story', 'info', 'chat'].includes(sc.type)) return false;
    if (!(voicedFlags && voicedFlags[i])) return false;
    const cd = Number(clipDurations && clipDurations[i]);
    const sceneDur = (Number(sc.end) || 0) - (Number(sc.start) || 0);
    return Number.isFinite(cd) && cd > sceneDur + tol;
  }).length;
}
// One busy set for export / AI Confirm / project replace (B-02/B-03):
// every job that can mutate scenes, clips or timings is listed once.
export function busyJobReason(state) {
  const st = state || {};
  if (st.abort) return 'export';
  if (st.aiRunning) return 'story generation';
  if (st.voiceRunning) return 'voice generation';
  if (st.regen) return 'single-line voice';
  if (Number(st.demoAttaching) > 0) return 'demo voice attach';
  if (st.aiCharRunning) return 'AI character generation';
  if (Number(st.improveRunning) > 0) return 'line improvement';
  if (Number(st.pendingDecodes) > 0) return 'audio file loading';
  return null;
}
// Outro composition (V1/C10): text block and character occupy
// disjoint bands in every aspect — portrait/square text on top,
// character below it; landscape character left, text right. The
// character is scaled to the band that is actually free (char top
// is ~360 units above its ground line at scale 1, tall rigs incl.).
export function outroLayout(W, H) {
  const w = Math.max(160, Number(W) || 1280); const h = Math.max(160, Number(H) || 720);
  const u = w >= h ? h / 900 : w / 720;
  if (h >= w * 0.92) {
    const mainY = h * 0.085; const buttonY = h * 0.175; const channelY = h * 0.26; const emotionY = h * 0.325;
    const textBottom = emotionY + 30 * u;
    const charGround = h * 0.985;
    const charScale = Math.max(0.3, Math.min(w / 330, (charGround - textBottom - 24 * u) / 360));
    const buttonHalfW = Math.min(190 * u, w * 0.4);
    return {
      portrait: true, u, charX: w / 2, charGround, charScale, charTop: charGround - 360 * charScale,
      textCx: w / 2, mainY, buttonY, channelY, emotionY, textBottom, textMaxW: w * 0.88,
      buttonHalfW, bellX: Math.min(w / 2 + buttonHalfW + 52 * u, w - 42 * u),
    };
  }
  const charGround = h * 0.97;
  const charScale = Math.max(0.3, Math.min(h / 460, w / 900));
  const textCx = w * 0.64; const textMaxW = w * 0.58;
  const buttonHalfW = Math.min(190 * u, textMaxW * 0.42);
  return {
    portrait: false, u, charX: w * 0.2, charGround, charScale, charTop: charGround - 360 * charScale,
    charRight: w * 0.2 + 90 * charScale,
    textCx, mainY: h * 0.22, buttonY: h * 0.43, channelY: h * 0.62, emotionY: h * 0.73,
    textBottom: h * 0.73 + 30 * u, textMaxW, buttonHalfW,
    bellX: Math.min(textCx + buttonHalfW + 52 * u, w - 42 * u),
  };
}
// Watermark plate position (V6): never on the info icon labels or
// over a face/body band. Info sits between the icon labels and the
// bottom caption; story/title/outro use the top-right corner; chat
// uses the bottom-right below the phone; an episode badge or scene
// overlay (both top) pushes it to the bottom above the caption.
export function watermarkPlacement(W, H, sceneType, opts = {}) {
  const w = Math.max(160, Number(W) || 1280); const h = Math.max(160, Number(H) || 720);
  const u = w >= h ? h / 900 : w / 720;
  const portrait = w < h;
  if (sceneType === 'info') return { corner: 'bottom-right', y: h - (portrait ? h * 0.235 : 128 * u), u };
  if (sceneType === 'chat') return { corner: 'bottom-right', y: h - 44 * u, u };
  if (opts.badge || opts.overlay) {
    return { corner: 'bottom-right', y: h - (opts.hasCaption ? (portrait ? h * 0.3 : 128 * u) : 44 * u), u };
  }
  return { corner: 'top-right', y: 16 * u, u };
}
// Speech-bubble placement (C16): prefer above the speaker's head,
// but when that would clamp onto a face (waist-up / close-up) or
// cover the listener, take the side/below spot with the least head
// overlap. heads: screen-space [{x, top, r}].
export function bubblePlacement(opts) {
  const o = opts || {};
  const W = Math.max(160, Number(o.W) || 1280); const H = Math.max(160, Number(o.H) || 720);
  const u = Number(o.u) > 0 ? Number(o.u) : 1;
  const bw = Math.max(40, Number(o.bw) || 200); const bh = Math.max(30, Number(o.bh) || 80);
  const hx = Number(o.hx) || W / 2; const headTop = Number(o.headTop) || H * 0.3;
  const r = Math.max(20 * u, Number(o.headR) || 60 * u);
  const safe = Math.max(6 * u, (Number(o.safe) || 40 * u) / 2);
  const heads = Array.isArray(o.heads) && o.heads.length ? o.heads : [{ x: hx, top: headTop, r }];
  const clampX = (x) => Math.max(safe, Math.min(Math.max(safe, W - bw - safe), x));
  const clampY = (y) => Math.max(12 * u, Math.min(Math.max(12 * u, H - bh - 12 * u), y));
  const candidates = [
    { side: 'above', bx: clampX(hx - bw / 2), by: clampY(headTop - bh - 34 * u), pref: 0 },
    { side: 'left', bx: clampX(hx - r - bw - 24 * u), by: clampY(headTop + r - bh / 2), pref: 500 },
    { side: 'right', bx: clampX(hx + r + 24 * u), by: clampY(headTop + r - bh / 2), pref: 500 },
    { side: 'below', bx: clampX(hx - bw / 2), by: clampY(headTop + 2 * r + 18 * u), pref: 1200 },
  ];
  const overlap = (cand) => heads.reduce((sum, hd) => {
    const hr = Math.max(16 * u, Number(hd.r) || r);
    const ox = Math.max(0, Math.min(cand.bx + bw, hd.x + hr) - Math.max(cand.bx, hd.x - hr));
    const oy = Math.max(0, Math.min(cand.by + bh, hd.top + 2 * hr) - Math.max(cand.by, hd.top));
    return sum + ox * oy;
  }, 0);
  let best = candidates[0]; let bestScore = Infinity;
  candidates.forEach((cand) => {
    const score = overlap(cand) + cand.pref * u * u;
    if (score < bestScore) { bestScore = score; best = cand; }
  });
  return { bx: best.bx, by: best.by, side: best.side, overlap: overlap(best) };
}
// Fade-to-black only on a real place/time jump (C7): a background
// rotation with the same light is a cut, and the first story scene
// never fades in from the title card.
export function transitionForChange(opts) {
  const o = opts || {};
  if (o.village || !o.prevBg) return 'cut';
  return o.bg && o.bg !== o.prevBg && o.light && o.prevLight && o.light !== o.prevLight ? 'fade' : 'cut';
}
// Thumbnail frame (C11): a title/outro playhead would bake the title
// text or subscribe button under the thumbnail text — use the first
// story frame instead. Other scene types keep the user's frame.
export function thumbFrameTime(scenes, t) {
  const list = Array.isArray(scenes) ? scenes : [];
  const tt = Number(t) || 0;
  if (!list.length) return { time: tt, index: -1, redirected: false };
  let idx = list.findIndex((sc) => sc && tt < (Number(sc.end) || 0));
  if (idx < 0) idx = list.length - 1;
  const sc = list[idx];
  if (sc && (sc.type === 'title' || sc.type === 'outro')) {
    let si = list.findIndex((x) => x && x.type === 'story' && Array.isArray(x.cast) && x.cast.length);
    if (si < 0) si = list.findIndex((x) => x && x.type === 'story');
    if (si >= 0) {
      const s2 = list[si]; const dur = Math.max(0.1, (Number(s2.end) || 0) - (Number(s2.start) || 0));
      return { time: (Number(s2.start) || 0) + Math.min(dur * 0.55, 1.4), index: si, redirected: true };
    }
  }
  return { time: tt, index: idx, redirected: false };
}


// Preview sizing: fit the aspect box inside (availW × maxH) in CSS px,
// then size the canvas backing store at devicePixelRatio (capped at 2×
// and a 1920px long edge) so the preview is never upscaled/blurry and
// never distorted by a max-height clamp. Backing ≥ CSS size whenever
// the CSS box itself fits under the cap.
export function previewBox(aspect, availW, maxH, dpr) {
  const ratio = aspectRatioValue(aspect);
  const aw = Math.max(80, Number(availW) || 640);
  const mh = Math.max(120, Number(maxH) || 560);
  let cssW = Math.min(aw, mh * ratio);
  let cssH = cssW / ratio;
  if (cssH > mh) { cssH = mh; cssW = cssH * ratio; }
  const want = Math.min(2, Math.max(1, Number(dpr) || 1));
  const cap = 1920 / Math.max(cssW, cssH);
  const scale = Math.max(Math.min(want, cap), Math.min(1, cap));
  const even = (v) => Math.max(2, Math.round(v) & ~1);
  return { cssW: Math.round(cssW), cssH: Math.round(cssH), w: even(cssW * scale), h: even(cssH * scale), scale };
}

// Timeline layout: every scene gets at least minW px so labels stay
// readable at 31+ scenes; the track grows past the container and the
// container scrolls horizontally instead of truncating labels.
export function timelineLayout(scenes, containerW, minW = 76, gap = 2) {
  const list = Array.isArray(scenes) ? scenes : [];
  const durs = list.map((s) => Math.max(0.1, (Number(s.end) || 0) - (Number(s.start) || 0)));
  const totalDur = durs.reduce((a, b) => a + b, 0) || 1;
  const base = Math.max(Number(containerW) || 0, list.length * (minW + gap));
  const inner = Math.max(0, base - gap * Math.max(0, list.length - 1));
  const items = [];
  let x = 0;
  list.forEach((s, i) => {
    const width = Math.max(minW, (durs[i] / totalDur) * inner);
    items.push({ left: x, width });
    x += width + gap;
  });
  return { trackW: Math.max(base, list.length ? x - gap : 0), items };
}

export function timelinePlayheadX(scenes, layout, t) {
  const list = Array.isArray(scenes) ? scenes : [];
  if (!list.length || !layout || !layout.items.length) return 0;
  const tt = Number(t) || 0;
  for (let i = 0; i < list.length; i += 1) {
    const s = list[i];
    if (tt < s.end || i === list.length - 1) {
      const dur = Math.max(0.1, s.end - s.start);
      const f = Math.max(0, Math.min(1, (tt - s.start) / dur));
      return layout.items[i].left + f * layout.items[i].width;
    }
  }
  return layout.trackW;
}

export function formatBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${Math.round(v)} B`;
  if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
  if (v < 1073741824) return `${(v / 1048576).toFixed(1)} MB`;
  return `${(v / 1073741824).toFixed(2)} GB`;
}

export function sanitizeFileBase(name, fallback = 'cartoon-story') {
  const clean = String(name || '')
    .split('').filter((ch) => ch.charCodeAt(0) >= 32).join('')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+$/g, '');
  const clipped = graphemeSlice(clean, 60).replace(/-+$/g, '');
  return clipped || fallback;
}

export function exportFileName({ projectName, title, from, to, w, h, ext } = {}) {
  const base = sanitizeFileBase(projectName || title || 'cartoon-story');
  const range = from && to ? `_${from}-${to}` : '';
  const size = w && h ? `_${w}x${h}` : '';
  return `${base}${range}${size}.${String(ext || 'mp4').replace(/^\./, '')}`;
}

// One readable line per scene: scene no. + type + speaker + cast poses.
export function sceneSummary(scenes, chars, poseBn = {}, typeBn = {}) {
  const list = Array.isArray(scenes) ? scenes : [];
  const byId = new Map((Array.isArray(chars) ? chars : []).map((c) => [c.id, c]));
  return list.map((s, i) => {
    const type = s.type || 'story';
    const spk = s.speaker && byId.get(s.speaker) ? byId.get(s.speaker).name : 'ন্যারেটর';
    const poses = type === 'story' ? (Array.isArray(s.cast) ? s.cast : [])
      .map((k) => { const ch = byId.get(k.cid); return ch ? `${ch.name} (${poseBn[k.pose] || k.pose || 'idle'})` : null; })
      .filter(Boolean)
      .join(', ') : '';
    const hand = type === 'chat' && Array.isArray(s.cast) && s.cast[0] && byId.get(s.cast[0].cid)
      ? byId.get(s.cast[0].cid).name : '';
    const label = type === 'story'
      ? `${i + 1}. ${typeBn[type] || type} · speaker: ${spk} · pose: ${poses || '—'}`
      : type === 'chat'
        ? `${i + 1}. ${typeBn[type] || type} · speaker: ${spk}${hand ? ` · hand: ${hand}` : ''}`
        : `${i + 1}. ${typeBn[type] || type}`;
    return { index: i, speaker: spk, poses, label, text: String(s.text || '').trim() };
  });
}

// Thumbnail text: a field the user typed in (dirty) is never overwritten
// by an AI suggestion or a panel re-render; untouched fields follow AI.
export function mergeThumb(current, suggestion, dirty) {
  const cur = current || {};
  const sug = suggestion || {};
  const d = dirty || {};
  return {
    title: d.title ? (cur.title || '') : (sug.title != null ? sug.title : (cur.title || '')),
    sub: d.sub ? (cur.sub || '') : (sug.sub != null ? sug.sub : (cur.sub || '')),
  };
}

// Vault banner numbers, made internally consistent: own/admin are
// recomputed from the per-provider split when present, the displayed
// total is always exactly own + admin + vaultHealthy, and no total is
// produced at all until every component is actually known (first load
// must not show "নিজের 0 … মোট 25" from a half-loaded picture).
// parked = vault keys that exist but are not currently healthy
// (quota/auth cooldown) — they return on their own, so the healthy
// count legitimately moves between checks (e.g. 24 → 21).
export function vaultBannerModel(info, prevHealthy) {
  const num = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
  if (!info) {
    return { ready: false, own: null, admin: null, direct: null, vaultHealthy: null, vaultTotal: null, parked: null, total: null, dropped: 0, vaultInPlan: false };
  }
  const by = info.byProvider || null;
  const sumBy = (field) => {
    if (!by) return null;
    const vals = ['gemini', 'azure'].map((id) => (by[id] ? num(by[id][field]) : null));
    return vals.every((v) => v !== null) ? vals[0] + vals[1] : null;
  };
  const own = sumBy('own') !== null ? sumBy('own') : num(info.own);
  const admin = sumBy('admin') !== null ? sumBy('admin') : num(info.admin);
  const direct = own !== null && admin !== null ? own + admin : num(info.direct);
  const vaultInPlan = info.vaultInPlan !== undefined ? !!info.vaultInPlan
    : !!(by && ['gemini', 'azure'].some((id) => by[id] && by[id].vaultInPlan));
  let vaultHealthy = num(info.vaultHealthy);
  if (vaultHealthy === null && by && vaultInPlan) {
    const vals = ['gemini', 'azure'].filter((id) => by[id] && by[id].vaultInPlan).map((id) => num(by[id].vaultHealthy));
    if (vals.length && vals.every((v) => v !== null)) vaultHealthy = vals.reduce((a, b) => a + b, 0);
  }
  let vaultTotal = num(info.vaultTotal);
  if (vaultTotal === null && by && vaultInPlan) {
    const vals = ['gemini', 'azure'].filter((id) => by[id] && by[id].vaultInPlan).map((id) => num(by[id].vaultTotal));
    if (vals.length && vals.every((v) => v !== null)) vaultTotal = vals.reduce((a, b) => a + b, 0);
  }
  const parked = vaultHealthy !== null && vaultTotal !== null ? Math.max(0, vaultTotal - vaultHealthy) : null;
  const total = direct === null ? null : (!vaultInPlan ? direct : (vaultHealthy === null ? null : direct + vaultHealthy));
  const prev = num(prevHealthy);
  const dropped = prev !== null && vaultHealthy !== null && vaultHealthy < prev ? prev - vaultHealthy : 0;
  return { ready: true, own, admin, direct, vaultHealthy, vaultTotal, parked, total, dropped, vaultInPlan };
}

// Genre/model changes only ever *suggest* a format; applying it is an
// explicit user click, never a silent side effect.
export function suggestedAspectForModel(model) {
  return model === 'village' ? '9:16' : '16:9';
}

// ── Aspect ratio: ONE source of truth (requirement #6) ──
// P.aspect (+ P.aspectLocked) drives preview, scene layout, subtitles,
// title/chat/info, thumbnail and export. The selectors in step 1, step 2
// and Export are views of that state, never separate state. A manual
// choice locks: changing model type then keeps it (with a notice);
// without a lock, selecting a model applies its default (Village 9:16,
// others 16:9). "Use model default" unlocks.
export const ASPECT_OPTIONS = [
  { value: '16:9', label: '16:9 — YouTube / wide (চওড়া)' },
  { value: '9:16', label: '9:16 — Shorts / Reels (খাড়া)' },
  { value: '1:1', label: '1:1 — Square (বর্গ)' },
  { value: '4:5', label: '4:5 — Feed portrait (ফিড)' },
];
export function aspectRatioValue(aspect) {
  const m = String(aspect || '').match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/);
  if (!m) return 16 / 9;
  const r = Number(m[1]) / Number(m[2]);
  return Number.isFinite(r) && r > 0 ? r : 16 / 9;
}
export function normalizeAspect(aspect, fallback = '16:9') {
  return ASPECT_OPTIONS.some((o) => o.value === aspect) ? aspect : fallback;
}
export function resolveModelAspect({ current, locked, modelDefault } = {}) {
  const def = normalizeAspect(modelDefault);
  if (locked) return { aspect: normalizeAspect(current, def), locked: true, kept: normalizeAspect(current, def) !== def };
  return { aspect: def, locked: false, kept: false };
}
// Exact export pixels for a resolution tier (720 / 1080 = short side for
// portrait/square, height for 16:9) — labels always show real W×H.
export function exportDims(aspect, tier) {
  const a = normalizeAspect(aspect);
  const t = [720, 1080].includes(Number(tier)) ? Number(tier) : 720;
  const even = (v) => Math.max(2, Math.round(v) & ~1);
  if (a === '16:9') return [even((t * 16) / 9), t];
  if (a === '9:16') return [t, even((t * 16) / 9)];
  if (a === '4:5') return [t, even((t * 5) / 4)];
  return [t, t];
}
export function resolutionOptions(aspect) {
  return [720, 1080].map((t) => { const [w, h] = exportDims(aspect, t); return { value: String(t), label: `${t}p · ${w}×${h}`, w, h }; });
}
export function thumbDims(aspect) {
  const a = normalizeAspect(aspect);
  return exportDims(a, a === '16:9' || a === '9:16' ? 720 : 1080);
}
// Visible slice of the 1600×900 world for a frame aspect (bg cover-crop,
// never stretch): portrait/square see the full height, narrower width.
export function visibleWorld(aspect) {
  const r = aspectRatioValue(normalizeAspect(aspect));
  if (r >= 16 / 9) return { bw: 1600, bh: 1600 / r };
  return { bw: 900 * r, bh: 900 };
}
export function coverRect(srcW, srcH, dstW, dstH) {
  const scale = Math.max(dstW / Math.max(1, srcW), dstH / Math.max(1, srcH));
  const w = srcW * scale; const h = srcH * scale;
  return { x: (dstW - w) / 2, y: (dstH - h) / 2, w, h, scale };
}
// Title/intro background: cover the WHOLE frame from the soft bg
// canvas's own pixel size. bgImgSoft() is half resolution (800x450),
// so a source rect in 1600x900 world coordinates sampled outside the
// canvas and left only the top-left quadrant painted, rest black
// (live QA 2026-12-28, 16:9 and 9:16, Village blurred bg missing).
export function titleBgRect(imgW, imgH, W, H) {
  return coverRect(Math.max(1, Number(imgW) || 1), Math.max(1, Number(imgH) || 1), Math.max(1, Number(W) || 1), Math.max(1, Number(H) || 1));
}
// Replace protection: ANY non-empty current project needs the confirm
// modal before a demo/blank load replaces it — including a just-loaded
// demo and an autosave-restored project. The old dirty check compared
// against a "clean" snapshot taken at demo/autosave load, so the next
// demo click replaced the project immediately with only a toast (live
// QA 2026-12-28: Village/Ghost/Family). Only a truly empty blank
// (one empty story scene, no speaker/cast beyond the default) may be
// replaced without asking, because there is nothing to lose.
export function projectNeedsReplaceConfirm(project) {
  const scenes = project && Array.isArray(project.scenes) ? project.scenes : [];
  if (scenes.length > 1) return true;
  const sc = scenes[0];
  if (!sc) return false;
  if (String(sc.text || '').trim()) return true;
  if (sc.type && sc.type !== 'story') return true;
  if (sc.speaker) return true;
  if (Array.isArray(sc.cast) && sc.cast.length > 1) return true;
  const chars = project && Array.isArray(project.chars) ? project.chars : [];
  if (chars.length > 1) return true;
  return false;
}
// Demo voice casting: every demo character gets a distinct voice that
// fits age/gender/role instead of pool[index] (which gave a child an
// adult male voice and could collide with the narrator). Village is
// narrator-only, but its cast is still cast sensibly for edits.
// Pure — voices pools are passed in so tests need no imports.
export function demoVoiceAssignments(chars, voices, model, narratorVoice) {
  const male = voices && Array.isArray(voices.male) && voices.male.length ? voices.male : ['Charon'];
  const female = voices && Array.isArray(voices.female) && voices.female.length ? voices.female : ['Kore'];
  const used = new Set(narratorVoice ? [narratorVoice] : []);
  const pick = (pool, offset) => {
    for (let k = 0; k < pool.length; k += 1) {
      const v = pool[(offset + k) % pool.length];
      if (!used.has(v)) { used.add(v); return v; }
    }
    const v = pool[offset % pool.length]; used.add(v); return v;
  };
  return (Array.isArray(chars) ? chars : []).map((ch, i) => {
    const age = ch && ch.age ? ch.age : 'adult';
    const ghost = !!(ch && ch.ghost);
    const mascot = !!(ch && (ch.rig === 'stick' || ch.species === 'robot'));
    let pool; let offset; let voiceStyle;
    if (ghost) { pool = female; offset = 3; voiceStyle = 'eerie whispering ghost, slow, unsettling'; }
    else if (ch && ['cat', 'bird'].includes(ch.species)) { pool = female; offset = 5; voiceStyle = castVoiceStyleFor(ch); }
    else if (ch && ['cow', 'robot'].includes(ch.species)) { pool = male; offset = 5; voiceStyle = castVoiceStyleFor(ch); }
    else if (ch && ch.species && ch.species !== 'human') { pool = ch.female ? female : male; offset = 5; voiceStyle = castVoiceStyleFor(ch); }
    else if (age === 'baby' || age === 'child') { pool = female; offset = 1; voiceStyle = 'young child, bright, playful, higher pitch'; }
    else if (age === 'teen') { pool = ch && ch.female ? female : male; offset = 2; voiceStyle = 'young teen, energetic, natural'; }
    else if (age === 'old') { pool = ch && ch.female ? female : male; offset = 4; voiceStyle = ch && ch.female ? 'elderly woman, warm, slow, gentle' : 'elderly man, deep, slow, gentle'; }
    else if (mascot) { pool = male; offset = 1; voiceStyle = 'friendly explainer, clear, energetic'; }
    else { pool = ch && ch.female ? female : male; offset = 0; voiceStyle = ch && ch.female ? 'warm adult woman, natural' : 'warm adult man, natural'; }
    if (model === 'horror' && !ghost && age === 'adult') voiceStyle = 'tense, hushed, fearful';
    return { id: ch && ch.id, voice: pick(pool, offset + i), voiceStyle };
  });
}
// Lines a demo load would voice (title/outro cards are silent).
export function demoStoryLineCount(demo) {
  const scenes = demo && Array.isArray(demo.scenes) ? demo.scenes : [];
  return scenes.filter((sc) => {
    if (Array.isArray(sc)) { const opts = sc[4] || {}; return ['story', 'info', 'chat'].includes(opts.type || 'story') && String(sc[0] || '').trim(); }
    return sc && ['story', 'info', 'chat'].includes(sc.type || 'story') && String(sc.text || '').trim();
  }).length;
}
// Title-card layout: centred in every aspect. Portrait (Village 9:16)
// gets a larger base size relative to frame width and the entrance
// scale never starts tiny, so the title is large and centred from the
// first frame instead of small/right-offset (live QA 2026-12-28).
export function titleLayout(W, H, local) {
  const w = Math.max(1, Number(W) || 1); const h = Math.max(1, Number(H) || 1);
  const u = w >= h ? h / 900 : w / 720;
  const portrait = h > w;
  const baseFs = portrait ? Math.max(120 * u, w * 0.19) : 120 * u;
  const p = Math.max(0.85, Math.min(1.08, 0.85 + 0.15 * Math.max(0, Math.min(1, (Number(local) || 0) / 0.6))));
  return { cx: w / 2, cy: h * (portrait ? 0.42 : 0.44), baseFs, minFs: (portrait ? 56 : 40) * u, scale: p, subFs: (portrait ? 42 : 34) * u, subY: h * (portrait ? 0.62 : 0.66), u };
}
export function isNarratorLabel(name) {
  return /^(narrator|voice ?over|vo|ন্যারেটর|বর্ণনা|কথক)$/i.test(String(name || '').trim());
}
// Cleanup guard: an empty narrator story scene after the outro is
// never intentional content (it appeared as a blank scene after the
// end card). Drop only those; non-empty scenes and scenes before the
// outro are untouched, and a project is never emptied.
export function pruneEmptyAfterOutro(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  let seenOutro = false;
  const kept = list.filter((sc) => {
    if (!sc) return false;
    if (sc.type === 'outro') { seenOutro = true; return true; }
    if (seenOutro && (sc.type || 'story') === 'story' && !String(sc.text || '').trim() && !sc.speaker) return false;
    return true;
  });
  return kept.length ? kept : list;
}
// Reflow a cast into the aspect's safe area: relative order and manual
// spacing are preserved (compressed toward centre), scale shrinks only
// as much as containment needs, and every character's body box
// (halfWidth at the returned scale) stays inside the visible world.
export function castLayoutForAspect(xs, aspect, opts = {}) {
  const list = (Array.isArray(xs) && xs.length ? xs : [0.5]).map((x) => (Number.isFinite(Number(x)) ? Math.max(0.02, Math.min(0.98, Number(x))) : 0.5));
  const n = list.length;
  const { bw, bh } = visibleWorld(aspect);
  const margin = 36;
  const halfAt1 = Number(opts.halfAt1) > 0 ? Number(opts.halfAt1) : 88;
  const maxSize = Math.max(0.6, Math.min(1.5, Number(opts.maxSize) || 1));
  let scale = Number(opts.baseScale) > 0 ? Number(opts.baseScale) : (n <= 2 ? 1.45 : n === 3 ? 1.35 : n === 4 ? 1.2 : Math.max(0.55, 5.6 / n));
  const avail = Math.max(80, bw - margin * 2);
  // shrink until the row (with slight arm overlap allowed) fits
  for (let i = 0; i < 60; i += 1) {
    const half = halfAt1 * scale * maxSize;
    const need = n === 1 ? half * 2 : (n - 1) * half * 2 * 0.68 + half * 2;
    if (need <= avail || scale <= 0.32) break;
    scale *= 0.96;
  }
  const half = halfAt1 * scale * maxSize;
  const lo = 800 - bw / 2 + margin + half;
  const hi = 800 + bw / 2 - margin - half;
  const order = list.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
  let pos;
  if (n === 1) {
    pos = [Math.max(lo, Math.min(hi, 800 + (list[0] - 0.5) * Math.min(avail, 700)))];
  } else {
    const span = Math.max(0, hi - lo);
    const raw = order.map(([x]) => x);
    const rawSpan = raw[n - 1] - raw[0];
    // manual spread mapped onto the safe span; identical x → even slots
    pos = rawSpan > 0.01
      ? raw.map((x) => lo + ((x - raw[0]) / rawSpan) * Math.min(span, Math.max(span * 0.55, rawSpan * 1600 * (bw / 1600))))
      : raw.map((_, i) => lo + (span * i) / (n - 1));
    const minGap = half * 2 * 0.68;
    for (let i = 1; i < n; i += 1) pos[i] = Math.max(pos[i], pos[i - 1] + minGap);
    if (pos[n - 1] > hi) { pos[n - 1] = hi; for (let i = n - 2; i >= 0; i -= 1) pos[i] = Math.min(pos[i], pos[i + 1] - minGap); }
    pos = pos.map((x) => Math.max(lo, Math.min(hi, x)));
    // centre the row when it does not fill the safe span
    const shift = (lo + hi) / 2 - (pos[0] + pos[n - 1]) / 2;
    if (pos[0] + shift >= lo - 0.5 && pos[n - 1] + shift <= hi + 0.5) pos = pos.map((x) => x + shift);
  }
  const positions = new Array(n);
  order.forEach(([, orig], rank) => { positions[orig] = n === 1 ? pos[0] : pos[rank]; });
  return { positions, scale, halfWidth: half, visible: { bw, bh }, safe: { left: 800 - bw / 2 + margin, right: 800 + bw / 2 - margin } };
}
// Subtitle/karaoke metrics for any frame size: safe side margins and a
// font that cannot overflow the width; bottom lift keeps captions above
// the lower safe edge (portrait gets extra room for platform UI).
export function subtitleLayout(W, H, mode, subSize = 1) {
  const w = Math.max(160, Number(W) || 1280); const h = Math.max(160, Number(H) || 720);
  const u = w >= h ? h / 900 : w / 720;
  const safe = Math.max(20 * u, w * 0.07);
  const ss = Math.max(0.7, Math.min(1.5, Number(subSize) || 1));
  const fontSize = Math.min(34 * u * ss, w * 0.062);
  return {
    u, safe, fontSize,
    karaokeFontSize: fontSize * 1.25,
    maxWidth: Math.max(80, w - safe * 2),
    bubbleMaxWidth: Math.min(w - safe * 2, 560 * u),
    bottomLift: w < h ? h * (mode === 'karaoke' ? 0.19 : 0.17) : (mode === 'karaoke' ? 92 * u : 60 * u),
    maxLines: mode === 'bubble' ? 3 : 2,
  };
}
// ── Caption ON/OFF switches (subtitle / floating speech / karaoke) ──
// Three independent switches, global in settings + optional per-scene
// override ('auto' = follow global, 'on'/'off' = this scene only).
// Defaults are ON, which is exactly the old behaviour. The caption
// *style* (bubble/bottom/karaoke/none) picks the preferred layer; a
// switch hides its own layer and the next enabled layer takes over, so
// turning one off never breaks the other and dialogue text is only
// gone when every relevant switch is off (or style is None):
//   bubble style:  floating bubble → bottom subtitle
//   bottom style:  bottom subtitle → floating bubble
//   karaoke style: karaoke → plain bottom subtitle → floating bubble
// Karaoke is a subtitle effect, so Subtitles OFF hides karaoke too;
// Karaoke OFF alone falls back to plain bottom subtitles. Phone chat
// bubbles are scene content (not floating speech): chat narration uses
// karaoke/bottom, info scenes bottom subtitles only.
export function captionToggleValue(v, fallback = true) {
  if (v === false || v === 'off' || v === 0) return false;
  if (v === true || v === 'on' || v === 1) return true;
  return fallback !== false;
}
export function captionToggles(settings, scene) {
  const set = settings && typeof settings === 'object' ? settings : {};
  const sc = scene && typeof scene === 'object' ? scene : {};
  const pick = (sceneVal, globalVal) => (sceneVal === 'on' || sceneVal === 'off' || typeof sceneVal === 'boolean'
    ? captionToggleValue(sceneVal) : captionToggleValue(globalVal));
  return {
    subtitles: pick(sc.subtitlesOn, set.subtitlesOn),
    speech: pick(sc.speechOn, set.speechOn),
    karaoke: pick(sc.karaokeOn, set.karaokeOn),
  };
}
export function captionLayers({ mode, subtitlesOn, speechOn, karaokeOn, hasSpeaker, sceneType } = {}) {
  const none = { bubble: false, bottom: false, karaoke: false, any: false };
  if (mode === 'none') return none;
  const sub = captionToggleValue(subtitlesOn);
  const speech = captionToggleValue(speechOn);
  const kar = captionToggleValue(karaokeOn);
  if (sceneType === 'chat') {
    if (!sub) return none;
    return kar ? { bubble: false, bottom: false, karaoke: true, any: true } : { bubble: false, bottom: true, karaoke: false, any: true };
  }
  if (sceneType === 'info') return sub ? { bubble: false, bottom: true, karaoke: false, any: true } : none;
  if (sceneType && sceneType !== 'story') return none;
  const avail = {
    bubble: speech && !!hasSpeaker,
    bottom: sub,
    karaoke: sub && kar,
  };
  const order = mode === 'karaoke' ? ['karaoke', 'bottom', 'bubble']
    : mode === 'bottom' ? ['bottom', 'bubble']
      : ['bubble', 'bottom'];
  const hit = order.find((k) => avail[k]);
  return hit ? { bubble: hit === 'bubble', bottom: hit === 'bottom', karaoke: hit === 'karaoke', any: true } : none;
}
// Word wrap with long-word breaking (a single very long word used to
// overflow the frame). measure(text) → px width at the current font.
export function wrapTextLines(text, maxWidth, measure) {
  const maxW = Math.max(20, Number(maxWidth) || 200);
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = []; let line = '';
  const pushLong = (word) => {
    let rest = graphemes(word);
    while (rest.length && measure(rest.join('')) > maxW) {
      let cut = rest.length;
      while (cut > 1 && measure(rest.slice(0, cut).join('')) > maxW) cut -= 1;
      lines.push(rest.slice(0, cut).join('')); rest = rest.slice(cut);
    }
    return rest.join('');
  };
  words.forEach((word) => {
    const tst = line ? `${line} ${word}` : word;
    if (measure(tst) <= maxW) { line = tst; return; }
    if (line) lines.push(line);
    line = measure(word) > maxW ? pushLong(word) : word;
  });
  if (line) lines.push(line);
  return lines;
}
// One validation path for every export choice (persisted, restored or
// typed): unknown values fall back, range decimals floor/clamp.
export function validateExportSettings(input, sceneCount) {
  const v = input && typeof input === 'object' ? input : {};
  const aspect = normalizeAspect(v.aspect);
  const res = [720, 1080].includes(Number(v.res)) ? String(Number(v.res)) : '720';
  const fps = [24, 30, 60].includes(Number(v.fps)) ? Number(v.fps) : 24;
  const format = ['mp4', 'webm'].includes(v.format) ? v.format : 'mp4';
  const quality = ['medium', 'high'].includes(v.quality) ? v.quality : 'medium';
  const range = sanitizeExportRange(v.from, v.to, sceneCount);
  const [w, h] = exportDims(aspect, res);
  return { aspect, res, fps, format, quality, from: range.i0 + 1, to: range.i1 + 1, i0: range.i0, i1: range.i1, adjusted: range.adjusted, error: range.error || null, w, h };
}
export function countSilentLines(scenes, voicedFlags, voiceMode, opts = {}) {
  const list = Array.isArray(scenes) ? scenes : [];
  const spoken = list.map((sc, i) => ({ sc, i })).filter(({ sc }) => sc && ['story', 'info', 'chat'].includes(sc.type)
    && String(sc.text || '').replace(/^\s*[^:：\n]{1,24}[:：]\s*/, '').trim());
  if (voiceMode === 'upload') {
    // Uploaded voice covers [0, uploadDuration] on the timeline; a
    // spoken scene ending after it (or no uploaded buffer at all) is
    // silent there (audit E-3 — this used to always return 0).
    if (!opts || !('uploadDuration' in opts)) return 0; // legacy callers without timing info
    const dur = Number(opts.uploadDuration);
    if (!Number.isFinite(dur) || dur <= 0) return spoken.length;
    return spoken.filter(({ sc }) => (Number(sc.end) || 0) > dur + 0.25).length;
  }
  if (voiceMode !== 'ai') return spoken.length; // clips exist but are not the active track
  const clipDurs = (opts && opts.clipDurations) || [];
  return spoken.filter(({ sc, i }) => {
    if (!(voicedFlags && voicedFlags[i])) return true;
    // Partial silence: a clip far shorter than a manually lengthened
    // scene leaves a long silent tail (audit E-3).
    const cd = Number(clipDurs[i]);
    const sceneDur = (Number(sc.end) || 0) - (Number(sc.start) || 0);
    return Number.isFinite(cd) && cd > 0 && sceneDur - cd > 1.5;
  }).length;
}

// Voice "থামান" (stop) button: visible ONLY while a voice batch is
// actually running. Idle/complete/error/cancelled all hide it — it
// used to stay on screen after a successful run (QA 2026-12-27).
export function voiceStopVisible(state) {
  return state === 'running';
}

// Own-script speaker prefixes: "সময়: …" is a stage direction, not a
// character. Only plausible person names may invent a character, and
// only up to the character cap; anything else stays narration text.
export const SCRIPT_NON_NAMES = ['সময়', 'স্থান', 'তারিখ', 'নোট', 'দৃশ্য', 'অধ্যায়', 'চ্যাপ্টার', 'পর্ব', 'scene', 'time', 'place', 'note', 'chapter', 'episode', 'location', 'date'];
export function scriptSpeakerName(text) {
  const m = String(text || '').match(/^\s*([^:：\n]{1,24})[:：]\s*(\S[\s\S]*)$/);
  if (!m) return null;
  const name = m[1].trim();
  if (!name || name.length > 14 || /\d/.test(name)) return null;
  if (SCRIPT_NON_NAMES.includes(name.toLowerCase())) return null;
  if (/[।.!?,;]$/.test(name)) return null;
  if (name.split(/\s+/).length > 3) return null;
  return name;
}

// Cast drawing scale / portrait compression for any cast size (B-1):
// 5+ characters shrink and spread so heads do not overlap; portrait
// compresses toward centre but less aggressively as the cast grows.
export function castDrawScale(n, portrait) {
  const count = Math.max(1, Math.round(Number(n) || 1));
  if (portrait) {
    if (count <= 3) return 1.45;
    const spacing = (count >= 5 ? 0.7 / (count - 1) : 0.2) * 1600 * portraitCompress(count);
    return Math.max(0.3, Math.min(1.45, spacing / 130));
  }
  return count <= 4 ? 1.45 : Math.max(0.6, 6.67 / count);
}
export function portraitCompress(n) {
  const count = Math.max(1, Math.round(Number(n) || 1));
  if (count <= 3) return 0.5;
  return Math.max(0.32, 2.66 / count);
}
// SFX scheduling when playback/export starts mid-scene (B-8): given the
// scene SFX duration and how far into it we start, which hits remain.
// Loop/span sounds (rain/wind/heartbeat) always have a remainder;
// one-shots only if their hit time is still ahead.
export function sfxOffsetPlan(name, dur, offset) {
  const total = Math.max(0, Number(dur) || 0);
  const off = Math.max(0, Number(offset) || 0);
  const remaining = Math.max(0, total - off);
  const hits = { knock: [0, 0.2, 0.4], thunder: [0], whoosh: [0], pop: [0], ding: [0] }[name];
  if (name === 'rain' || name === 'wind') return { remaining, hits: remaining > 0 ? [0] : [] };
  if (name === 'heartbeat') {
    const beats = [];
    for (let at = 0; at < Math.max(total, 0.85); at += 0.85) if (at >= off - 0.001 && at < total) beats.push(at - off);
    return { remaining, hits: beats };
  }
  if (!hits) return { remaining, hits: [] };
  return { remaining, hits: hits.filter((at) => at >= off - 0.001).map((at) => at - off) };
}
// Chat message clock: starts ৯:০৫ and advances ২ minutes per message
// instead of every bubble showing the same fixed time (B-14).
export function chatClock(index) {
  const mins = 9 * 60 + 5 + Math.max(0, Math.round(Number(index) || 0)) * 2;
  const h = Math.floor(mins / 60) % 12 || 12;
  const m = String(mins % 60).padStart(2, '0');
  return bnDigits(`${h}:${m}`);
}
export function isErrorStatus(msg) {
  // Dominant error format in this tool is "Problem: …" (plus a few
  // "Could not …" / "No … found" lines) — the old regex missed those,
  // so most errors never reached the fixed error bar (audit C-10).
  return /^(problem:|could not|no lines found|no voice key|this is not a project|✗|⚠)|সমস্যা|ব্যর্থ|পাওয়া যায়নি|লাগবে|যায়নি|error|failed|not a project|too large|newer version/i.test(String(msg || '').trim());
}

// A voice clip is only usable while its key still matches the line's
// current text/speaker/voice/style/emotion. Editing any of those
// changes the key, so the stale clip is ignored by preview, retime,
// talk-envelope, timeline and export until the line is re-voiced
// (audit C-1). Editing back to the original text revives the clip.
export function clipIsCurrent(clip, key) {
  return !!(clip && clip.buf && clip.key === key);
}
export function clampMusicVol(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(0.6, n)) : 0.15;
}
// Export scene range: decimals/empty/inverted input must never crash
// (from=1.5 used to index sc[0.5]) — floor, clamp, and report whether
// the range had to be adjusted so the UI can say so (audit C-21).
export function sanitizeExportRange(from, to, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (!n) return { i0: 0, i1: -1, adjusted: true, error: 'empty' };
  const rawFrom = Number(from); const rawTo = Number(to);
  // From beyond the last scene is an error, not a silent last-scene
  // export (audit E-5).
  if (Number.isFinite(rawFrom) && Math.floor(rawFrom) > n) return { i0: n - 1, i1: n - 1, adjusted: true, error: 'from-beyond' };
  let i0 = Number.isFinite(rawFrom) && rawFrom > 0 ? Math.floor(rawFrom) - 1 : 0;
  let i1 = Number.isFinite(rawTo) && rawTo > 0 ? Math.floor(rawTo) - 1 : n - 1;
  i0 = Math.max(0, Math.min(n - 1, i0));
  i1 = Math.max(i0, Math.min(n - 1, i1));
  // "To" at/past the end (incl. the old 999 default) means "to the
  // end" — not an adjustment worth warning about (audit E-5).
  const toOk = !Number.isFinite(rawTo) || rawTo <= 0 ? i1 === n - 1 : (rawTo >= n ? i1 === n - 1 : i1 + 1 === rawTo);
  const adjusted = i0 + 1 !== rawFrom || !toOk;
  return { i0, i1, adjusted, error: null };
}
// Export range default is ALWAYS the full project unless the user
// explicitly typed a range for THIS project (rangeExplicit). A
// concrete from/to persisted by an earlier, shorter project (or a
// legacy save with no flag) must never shrink a new 27-scene story
// to a stale 1-7 (live A-Z 2026-12-28).
export function resolveExportRange(ex, sceneCount) {
  const n = Math.max(1, Math.floor(Number(sceneCount) || 0) || 1);
  if (!ex || ex.rangeExplicit !== true) return { from: 1, to: n, explicit: false };
  const r = sanitizeExportRange(ex.from, ex.to, n);
  return { from: r.i0 + 1, to: r.i1 + 1, explicit: true };
}
// Ducking: music level multiplier while voice is present. Pure so the
// preview/export automation curves share one tested rule (audit C-4).
export function duckFactor(hasVoice) { return hasVoice ? 0.4 : 1; }

// ── .json load + autosave validation (audit C-5/C-17/C-18) ──
// Old saves (no version / version 2) stay loadable; a newer version is
// refused with a clear message instead of being silently misread.
// Everything render/draw/export touches is coerced to a safe shape:
// duplicate ids are re-keyed, dangling speakers cleared, SEO tags are
// always a string array, numeric settings are clamped. Unknown extra
// fields are preserved (forward-compatible within a version).
// Pure-block extraction (tests) has no imports: guard every imported
// name this block touches so extraction never ReferenceErrors, while
// the real bundle uses the imported implementations.
const pureUniqueCharName = (name, seen) => {
  if (typeof uniqueCharName === 'function') return uniqueCharName(name, seen);
  const base = String(name || 'চরিত্র').replace(/[:：]/g, ' ').trim() || 'চরিত্র';
  return seen.includes(base) ? `${base} ২` : base;
};
const pureDemoStories = () => (typeof DEMO_STORIES !== 'undefined' ? DEMO_STORIES : {});
const pureDemoAssets = () => (typeof DEMO_VOICE_ASSETS !== 'undefined' ? DEMO_VOICE_ASSETS : {});
const pureDemoVoiceAsset = (key, i, speaker, text) => (typeof demoVoiceAsset === 'function' ? demoVoiceAsset(key, i, speaker, text) : null);
const pureDemoVoiceHash = (speaker, text) => (typeof demoVoiceHash === 'function' ? demoVoiceHash(speaker, text) : null);
// Genre -> render model, duplicated here so the pure block stays
// self-contained (it used to call the imported coherentModelGenre,
// breaking the block contract). Keep in sync with GENRES in
// cartoon_ai.js.
export const GENRE_MODEL = { family: 'family', village: 'village', love: 'family', comedy: 'family', moral: 'family', islamic: 'family', motivation: 'family', horror: 'horror', mystery: 'horror', business: 'explainer', finance: 'explainer', explainer: 'explainer', history: 'explainer' };
export function coherentGenreModel(model, genre) {
  if (GENRE_MODEL[genre]) return { genre, model: GENRE_MODEL[genre] };
  const g = { family: 'family', village: 'village', horror: 'horror', explainer: 'explainer' }[model] || 'family';
  return { genre: g, model: GENRE_MODEL[g] };
}
// Character look validation for loaded files (audit S-3): known fields
// are coerced to values drawChar/editor support — a non-string skin
// used to throw inside shade() for tailed species. Enum lists mirror
// cartoon_art.js / sanitizeLook in cartoon_ai.js.
export function sanitizeLoadedLook(c) {
  const src = c && typeof c === 'object' ? c : {};
  const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);
  const color = (v, fallback) => (/^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : fallback);
  return {
    rig: pick(src.rig, ['round', 'stick'], 'round'),
    rigAuto: typeof src.rigAuto === 'boolean' ? src.rigAuto : undefined,
    age: pick(src.age, ['baby', 'child', 'teen', 'adult', 'old'], 'adult'),
    female: !!src.female,
    skin: color(src.skin, '#eec39a'),
    hair: pick(src.hair, ['short', 'side', 'curly', 'spiky', 'bald', 'long', 'bun', 'braid', 'hijab', 'ghost', 'mohawk', 'ponytail', 'twintails', 'bob', 'afro', 'wavy', 'undercut', 'topknot'], 'short'),
    hairColor: color(src.hairColor, '#1b1410'),
    outfit: pick(src.outfit, ['shirt', 'tshirt', 'panjabi', 'vest', 'suit', 'sari', 'kameez', 'burka', 'frock', 'school', 'hoodie', 'jacket', 'coat', 'sweater', 'jersey', 'apron', 'doctorcoat', 'police', 'army', 'raincoat', 'lehenga', 'gown', 'kurti', 'blazer', 'sareeBlouse'], 'shirt'),
    top: color(src.top, '#e9e4d8'),
    bottom: pick(src.bottom, ['lungi', 'pants', 'shorts', 'pajama', 'jeans', 'cargo', 'skirt', 'salwar', 'dhoti', 'leggings'], 'lungi'),
    bottomColor: color(src.bottomColor, '#3e5c8a'),
    beard: pick(src.beard, ['none', 'mustache', 'beard', 'white', 'goatee', 'longbeard', 'stubble'], 'none'),
    gamcha: pick(src.gamcha, ['none', 'head', 'shoulder'], 'none'),
    glasses: !!src.glasses, bindi: !!src.bindi, ghost: !!src.ghost,
    prop: pick(src.prop, ['none', 'redpen', 'book', 'envelope', 'phone', 'basket', 'lathi', 'torch', 'mic', 'bat', 'cup', 'money', 'flower', 'sword', 'wand', 'stethoscope', 'camera', 'guitar'], 'none'),
    body: pick(src.body, ['slim', 'normal', 'strong', 'round'], 'normal'),
    height: pick(src.height, ['short', 'normal', 'tall'], 'normal'),
    faceShape: pick(src.faceShape, ['round', 'oval', 'square', 'long'], 'round'),
    eyes: pick(src.eyes, ['round', 'almond', 'big', 'small', 'dot'], 'round'),
    brows: pick(src.brows, ['normal', 'thick', 'thin', 'arched', 'straight'], 'normal'),
    nose: pick(src.nose, ['small', 'pointed', 'broad', 'button'], 'small'),
    hat: pick(src.hat, ['none', 'cap', 'tupi', 'straw', 'crown', 'helmet', 'headband', 'flower', 'turban', 'chef', 'witch'], 'none'),
    hatColor: color(src.hatColor, '#2a7a8c'),
    glassesStyle: pick(src.glassesStyle, ['round', 'square', 'sunglasses', 'star'], 'round'),
    earrings: pick(src.earrings, ['none', 'stud', 'hoop', 'jhumka'], 'none'),
    necklace: pick(src.necklace, ['none', 'chain', 'pendant', 'pearl'], 'none'),
    shoes: pick(src.shoes, ['shoe', 'bare', 'sandal', 'sneaker', 'boot', 'heel'], 'shoe'),
    shoeColor: color(src.shoeColor, '#3b2a20'),
    species: pick(src.species, ['human', 'cat', 'dog', 'cow', 'goat', 'bird', 'robot', 'alien'], 'human'),
  };
}
export function sanitizeLoadedProject(j, validVoices) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('This is not a project from this tool (এই টুলের প্রজেক্ট নয়)');
  if (j.version != null) {
    const v = Number(j.version);
    if (!Number.isFinite(v) || v <= 0) throw new Error('This is not a project from this tool (এই টুলের প্রজেক্ট নয়)');
    if (v > 2) throw new Error(`This project was saved by a newer version (v${j.version}) — update the site, then open it. (নতুন সংস্করণের ফাইল)`);
  }
  if (!Array.isArray(j.chars) || !Array.isArray(j.scenes)) throw new Error('This is not a project from this tool (এই টুলের প্রজেক্ট নয়)');
  const voices = Array.isArray(validVoices) && validVoices.length ? validVoices : null;
  const str = (v, d = '', cap = 4000) => graphemeSlice(typeof v === 'string' ? v : v == null ? d : String(v), cap);
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const seenChar = new Set(); const seenNames = [];
  const chars = j.chars.filter((c) => c && typeof c === 'object').slice(0, 32).map((c, i) => {
    let id = str(c.id, '', 80) || `c${i + 1}`;
    while (seenChar.has(id)) id = `${id}x`;
    seenChar.add(id);
    const voice = voices && !voices.includes(c.voice) ? voices[0] : str(c.voice, '', 80);
    // B13: ':' names cleaned + uniquified on load, like AI/library chars.
    const name = pureUniqueCharName(str(c.name, 'চরিত্র', 120).trim() || 'চরিত্র', seenNames); seenNames.push(name);
    return { ...c, ...sanitizeLoadedLook(c), id, name, voice, voiceStyle: str(c.voiceStyle, '', 300), role: str(c.role, '', 300) };
  });
  if (!chars.length) throw new Error('This project has no characters (চরিত্র নেই)');
  const charIds = new Set(chars.map((c) => c.id));
  const seenScene = new Set();
  const rawScenes = j.scenes.filter((sc) => sc && typeof sc === 'object').slice(0, 600).map((sc, i) => {
    let id = str(sc.id, '', 80) || `s${i + 1}`;
    while (seenScene.has(id)) id = `${id}x`;
    seenScene.add(id);
    // Durations are kept; starts are re-sequenced below so gaps,
    // overlaps and non-monotonic timings cannot reach export (S-3).
    const dur = Math.max(0.5, Math.min(300, num(sc.end, 3) - num(sc.start, 0) > 0 ? num(sc.end, 3) - num(sc.start, 0) : 3));
    const seenCast = new Set();
    const cast = (Array.isArray(sc.cast) ? sc.cast : [])
      .filter((k) => k && typeof k === 'object' && charIds.has(k.cid) && !seenCast.has(k.cid) && seenCast.add(k.cid))
      .slice(0, 8)
      .map((k) => ({ ...k, x: Math.max(0.05, Math.min(0.95, num(k.x, 0.5))) }));
    const infoIn = sc.info && typeof sc.info === 'object' ? sc.info : {};
    const chatIn = sc.chat && typeof sc.chat === 'object' ? sc.chat : {};
    return {
      ...sc, id, start: 0, end: dur, cast,
      text: str(sc.text), emotion: str(sc.emotion, '', 300),
      subText: str(sc.subText), overlay: str(sc.overlay, '', 300),
      subs: ['auto', 'bubble', 'bottom', 'karaoke', 'none'].includes(sc.subs) ? sc.subs : 'auto',
      musicVol: clampSceneMusicVol(sc.musicVol == null ? 1 : sc.musicVol),
      sfxVol: Math.max(0, Math.min(1, num(sc.sfxVol, 1))),
      speaker: charIds.has(sc.speaker) ? sc.speaker : '',
      type: ['story', 'chat', 'info', 'title', 'outro'].includes(sc.type) ? sc.type : 'story',
      durManual: !!sc.durManual,
      subtitlesOn: ['auto', 'on', 'off'].includes(sc.subtitlesOn) ? sc.subtitlesOn : (typeof sc.subtitlesOn === 'boolean' ? (sc.subtitlesOn ? 'on' : 'off') : 'auto'),
      speechOn: ['auto', 'on', 'off'].includes(sc.speechOn) ? sc.speechOn : (typeof sc.speechOn === 'boolean' ? (sc.speechOn ? 'on' : 'off') : 'auto'),
      karaokeOn: ['auto', 'on', 'off'].includes(sc.karaokeOn) ? sc.karaokeOn : (typeof sc.karaokeOn === 'boolean' ? (sc.karaokeOn ? 'on' : 'off') : 'auto'),
      info: { title: str(infoIn.title, '', 300), layout: str(infoIn.layout, 'icons', 40), lines: str(infoIn.lines) },
      chat: {
        kind: chatIn.kind === 'single' ? 'single' : 'group', title: str(chatIn.title, '', 200), members: str(chatIn.members, '', 200),
        messages: (Array.isArray(chatIn.messages) ? chatIn.messages : []).filter((m) => m && typeof m === 'object').slice(0, 100)
          .map((m) => ({ name: str(m.name, 'আমি', 80), text: str(m.text, '', 1000), mine: !!m.mine })),
      },
    };
  });
  let acc = 0;
  rawScenes.forEach((sc) => { const d = sc.end; sc.start = acc; sc.end = acc + d; acc += d; });
  const prunedScenes = pruneEmptyAfterOutro(rawScenes);
  if (!prunedScenes.length) throw new Error('This project has no scenes (দৃশ্য নেই)');
  const storyIn = j.story && typeof j.story === 'object' ? j.story : {};
  let seo = null;
  if (storyIn.seo && typeof storyIn.seo === 'object') {
    const tags = Array.isArray(storyIn.seo.tags)
      ? storyIn.seo.tags.map((x) => str(x, '', 120)).filter(Boolean).slice(0, 12)
      : str(storyIn.seo.tags).split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12);
    const description = str(storyIn.seo.description);
    if (description || tags.length) seo = { description, tags };
  }
  const thumbIn = storyIn.thumb && typeof storyIn.thumb === 'object' ? storyIn.thumb : {};
  const setIn = j.settings && typeof j.settings === 'object' ? j.settings : {};
  const cleanExport = (x) => {
    if (!x || typeof x !== 'object') return undefined;
    const v = validateExportSettings({ aspect: x.aspect, res: x.res, fps: x.fps, format: x.format, quality: x.quality, from: x.from, to: x.to }, Math.max(1, prunedScenes.length));
    const explicit = x.rangeExplicit === true;
    return { res: v.res, fps: String(v.fps), format: v.format, quality: v.quality, from: explicit ? String(v.from) : '1', to: explicit ? String(v.to) : '999', rangeExplicit: explicit };
  };
  const settings = {
    ...setIn,
    subs: ['auto', 'bubble', 'bottom', 'karaoke', 'none'].includes(setIn.subs) ? setIn.subs : 'auto',
    subtitlesOn: captionToggleValue(setIn.subtitlesOn),
    speechOn: captionToggleValue(setIn.speechOn),
    karaokeOn: captionToggleValue(setIn.karaokeOn),
    subSize: Math.max(0.7, Math.min(1.5, num(setIn.subSize, 1))),
    musicVol: clampMusicVol(setIn.musicVol),
    watermark: str(setIn.watermark, '', 120), channel: str(setIn.channel, '', 120),
    narratorVoice: voices && !voices.includes(setIn.narratorVoice) ? voices[0] : str(setIn.narratorVoice, 'Charon', 80),
    narratorStyle: str(setIn.narratorStyle, '', 300),
    episode: Math.max(1, Math.min(9999, Math.round(num(setIn.episode, 1)))),
    autoLook: typeof setIn.autoLook === 'boolean' ? setIn.autoLook : true,
    gestures: typeof setIn.gestures === 'boolean' ? setIn.gestures : true,
    episodeBadge: typeof setIn.episodeBadge === 'boolean' ? setIn.episodeBadge : true,
    thumbColor: /^#[0-9a-f]{6}$/i.test(setIn.thumbColor || '') ? setIn.thumbColor : '#ffd400',
    export: cleanExport(setIn.export),
  };
  const topExport = j.exportSettings && typeof j.exportSettings === 'object' ? {
    ...cleanExport(j.exportSettings),
    aspect: ASPECT_OPTIONS.some((o) => o.value === j.exportSettings.aspect) ? j.exportSettings.aspect : undefined,
    aspectLocked: typeof j.exportSettings.aspectLocked === 'boolean' ? j.exportSettings.aspectLocked : undefined,
    thumbColor: /^#[0-9a-f]{6}$/i.test(j.exportSettings.thumbColor || '') ? j.exportSettings.thumbColor : undefined,
  } : undefined;
  const pvIn = j.preVillage && typeof j.preVillage === 'object' ? j.preVillage : null;
  const preVillage = pvIn ? {
    subs: ['auto', 'bubble', 'bottom', 'karaoke', 'none'].includes(pvIn.subs) ? pvIn.subs : 'auto',
    gestures: typeof pvIn.gestures === 'boolean' ? pvIn.gestures : true,
    watermark: str(pvIn.watermark, '', 120), narratorStyle: str(pvIn.narratorStyle, '', 300),
    trans: Object.fromEntries(Object.entries(pvIn.trans && typeof pvIn.trans === 'object' ? pvIn.trans : {}).slice(0, 600)
      .filter(([, v]) => ['cut', 'fade', 'slide', 'zoom'].includes(v))),
  } : null;
  return {
    ...j,
    version: 2,
    // B2: persisted demo identity survives autosave/.json; unknown keys drop.
    demoKey: pureDemoStories()[j.demoKey] ? j.demoKey : null,
    name: str(j.name, str(storyIn.title, '', 200), 200),
    aspect: ASPECT_OPTIONS.some((o) => o.value === j.aspect) ? j.aspect : (topExport && topExport.aspect ? topExport.aspect : undefined),
    aspectLocked: typeof j.aspectLocked === 'boolean' ? j.aspectLocked : undefined,
    ...coherentGenreModel(j.model, j.genre),
    chars, scenes: prunedScenes, settings, preVillage,
    exportSettings: topExport,
    story: {
      ...storyIn, idea: str(storyIn.idea), title: str(storyIn.title, '', 300), hook: str(storyIn.hook, '', 500),
      minutes: storyIn.minutes === 'auto' || [1, 2, 3, 5, 8, 10, 15].includes(Number(storyIn.minutes)) ? (storyIn.minutes === 'auto' ? 'auto' : Number(storyIn.minutes)) : 'auto',
      lang: ['dhaka', 'bn', 'en'].includes(storyIn.lang) ? storyIn.lang : 'dhaka',
      nChars: storyIn.nChars === 'auto' || [2, 3, 4, 5].includes(Number(storyIn.nChars)) ? (storyIn.nChars === 'auto' ? 'auto' : Number(storyIn.nChars)) : 'auto',
      withVoice: typeof storyIn.withVoice === 'boolean' ? storyIn.withVoice : true,
      genreMode: storyIn.genreMode === 'auto' ? 'auto' : 'manual', seo,
      thumb: { title: str(thumbIn.title, '', 300), sub: str(thumbIn.sub, '', 300) },
    },
  };
}
// Is this project an unedited built-in demo? (audit AS-1: after a
// refresh / opening a saved demo .json the pre-made voice must be
// re-attachable.) Exact title + scene text/type match against the
// demo table passed in; any edit breaks the match.
export function matchDemoKey(project, demos) {
  if (!project || !demos || !Array.isArray(project.scenes)) return null;
  const key = project.genre;
  const demo = demos[key];
  if (!demo || !Array.isArray(demo.scenes)) return null;
  if (!project.story || project.story.title !== demo.title) return null;
  if (project.scenes.length !== demo.scenes.length) return null;
  const same = project.scenes.every((sc, i) => {
    const d = demo.scenes[i];
    const dType = (d[4] && d[4].type) || 'story';
    return sc && String(sc.text || '') === String(d[0] || '') && (sc.type || 'story') === dType;
  });
  return same ? key : null;
}
// Autosave payload: project + export-panel choices only. Audio buffers
// (AI clips / uploaded voice / music) cannot live in localStorage
// (megabytes of WAV vs ~5MB quota), so restore shows a clear
// "re-voice / re-add music" notice instead of pretending (audit C-2).
export function serializeAutosave(project, exportSettings, savedAt) {
  return JSON.stringify({ autosave: 1, savedAt: savedAt || 0, project, exportSettings: exportSettings || {} });
}
export function parseAutosaveResult(text, validVoices) {
  if (!text || !String(text).trim()) return { status: 'empty' };
  try {
    const j = JSON.parse(String(text));
    if (!j || j.autosave !== 1 || !j.project) return { status: 'corrupt', error: 'not an autosave' };
    return { status: 'ok', project: sanitizeLoadedProject(j.project, validVoices), exportSettings: j.exportSettings || {}, savedAt: Number(j.savedAt) || 0 };
  } catch (err) { return { status: 'corrupt', error: err && err.message ? err.message : 'unreadable' }; }
}
export function parseAutosave(text, validVoices) {
  const r = parseAutosaveResult(text, validVoices);
  return r.status === 'ok' ? r : null;
}
// B2: which demo (if any) this project still is. The persisted demoKey
// wins; older saves without one are detected by unedited demo lines
// (hash match at the same scene index) — at least 2 lines and at least
// half the demo's clips, so a stray copied line never claims a demo.
export function uneditedDemoMatches(project, key) {
  const scenes = project && Array.isArray(project.scenes) ? project.scenes : [];
  const names = ((project && project.chars) || []).map((c) => c && c.name).filter(Boolean);
  const strip = (txt) => { const m = String(txt || '').match(/^\s*([^:：\n]{1,24})[:：]\s*(.*)$/s); return m && names.includes(m[1].trim()) ? m[2] : String(txt || ''); };
  return (pureDemoAssets()[key] || []).filter((a) => scenes[a.i] && pureDemoVoiceAsset(key, a.i, scenes[a.i].speaker, strip(scenes[a.i].text))).length;
}
export function detectDemoKey(project) {
  if (!project || typeof project !== 'object') return null;
  if (pureDemoStories()[project.demoKey]) return project.demoKey;
  let best = null; let bestN = 0;
  for (const key of Object.keys(pureDemoStories())) {
    const total = (pureDemoAssets()[key] || []).length;
    const n = uneditedDemoMatches(project, key);
    if (n >= 2 && n * 2 >= total && n > bestN) { best = key; bestN = n; }
  }
  // AS-1 exact fallback: unedited demo (title+lines) even if no voice
  // assets are available to hash against.
  return best || matchDemoKey(project, pureDemoStories());
}
// B7: controls with zero draw effect in the current context.
export const hatColorDead = (hat) => !hat || ['none', 'crown', 'flower', 'chef', 'witch', 'tupi'].includes(hat);
export const shoeColorDead = (shoes) => ['bare', 'sandal'].includes(shoes);
export const noseDead = (species) => ['cat', 'dog', 'cow', 'goat', 'bird', 'robot'].includes(species);
// B9: preset voice character, mirroring demo casting by age/ghost.
export function presetVoiceStyle(name, preset = {}) {
  if (preset.ghost) return 'eerie whispering ghost, slow, unsettling';
  if (preset.age === 'baby') return 'baby voice, very young, soft babbling, higher pitch';
  if (preset.age === 'child') return 'young child, bright, playful, higher pitch';
  if (preset.age === 'teen') return 'young teen, energetic, natural';
  if (preset.age === 'old') return preset.female ? 'elderly woman, warm, slow, gentle' : 'elderly man, deep, slow, gentle';
  if (preset.species === 'robot') return 'robotic, flat, mechanical';
  return castVoiceStyleFor({ ...preset, name });
}
// B15: card preview = first story scene that actually shows characters.
export function demoPreviewSceneIndex(scenes) {
  const list = Array.isArray(scenes) ? scenes : [];
  const withCast = list.findIndex((sc) => sc && sc.type === 'story' && Array.isArray(sc.cast) && sc.cast.length);
  if (withCast >= 0) return withCast;
  const story = list.findIndex((sc) => sc && sc.type === 'story');
  return story >= 0 ? story : Math.min(2, Math.max(0, list.length - 1));
}
// B11: demo load keeps the user's own channel/settings; only the demo
// story/cast/scenes (and its model defaults) replace the project.
export function preserveUserSettingsOnDemo(prev, demo) {
  if (!prev || !demo) return demo;
  const ps = prev.settings || {}; const ds = demo.settings || {};
  for (const k of ['watermark', 'channel', 'musicVol', 'subSize', 'narratorVoice']) {
    if (ps[k] != null && ps[k] !== '') ds[k] = ps[k];
  }
  // Narrator style: keep a customised style, but a default style must
  // not flatten the village demo's emotional narrator (and vice versa).
  if (ps.narratorStyle && !['warm storyteller, calm', 'emotional first-person storyteller, slow, voice breaking'].includes(ps.narratorStyle)) ds.narratorStyle = ps.narratorStyle;
  if (prev.aspectLocked && prev.aspect) { demo.aspect = prev.aspect; demo.aspectLocked = true; }
  return demo;
}

// ── Audit-2 pure helpers ──
export function clampSceneMusicVol(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1.5, n)) : 1;
}
export function sceneMusicGain(globalVol, scene) {
  return clampMusicVol(globalVol) * clampSceneMusicVol(scene && scene.musicVol != null ? scene.musicVol : 1);
}
// Per-scene music automation shared by preview + export: initial value
// at `from`, then a step at every scene boundary inside the window.
// `at` is seconds relative to `from`.
export function musicGainEvents(scenes, globalVol, from, until) {
  const list = Array.isArray(scenes) ? scenes : [];
  const a = Number(from) || 0; const b = Number(until) > a ? Number(until) : a;
  const atTime = (t) => list.find((sc) => sc && t >= sc.start && t < sc.end)
    || [...list].reverse().find((sc) => sc && sc.start <= t) || list[0] || null;
  const events = [{ at: 0, value: sceneMusicGain(globalVol, atTime(a)) }];
  list.forEach((sc) => {
    if (sc && sc.start > a && sc.start < b) events.push({ at: sc.start - a, value: sceneMusicGain(globalVol, sc) });
  });
  events.sort((x, y) => x.at - y.at);
  return events.filter((e, i) => i === 0 || e.value !== events[i - 1].value);
}
// Ducking automation with hold points: music stays up until the voiced
// range starts (0.15s ramp down), holds, then ramps back after it ends
// — no slow fade across the whole preceding gap (audit-2 #14).
export function duckingEvents(ranges, from, until) {
  const a = Number(from) || 0; const b = Number(until) > a ? Number(until) : a;
  const merged = [];
  (Array.isArray(ranges) ? ranges : []).map(([x, y]) => [Number(x) || 0, Number(y) || 0])
    .filter(([x, y]) => y > a && x < b).sort((x, y) => x[0] - y[0])
    .forEach((r) => {
      const last = merged[merged.length - 1];
      if (last && r[0] <= last[1] + 0.55) last[1] = Math.max(last[1], r[1]); else merged.push([...r]);
    });
  const inside = merged.some(([x, y]) => a >= x && a < y);
  const events = [{ at: 0, value: duckFactor(inside), ramp: false }];
  let prev = duckFactor(inside);
  merged.forEach(([x, y]) => {
    const on = Math.max(x, a); const off = Math.min(y, b);
    if (on > a) {
      events.push({ at: on - a, value: prev, ramp: false }); // hold until voice starts
      events.push({ at: Math.min(off, on + 0.15) - a, value: duckFactor(true), ramp: true });
    }
    if (off > on + 0.15) events.push({ at: Math.max(on + 0.15, off - 0.2) - a, value: duckFactor(true), ramp: false });
    if (off < b) events.push({ at: off + 0.35 - a, value: duckFactor(false), ramp: true });
    prev = duckFactor(false);
  });
  return events;
}
// SRT timestamp with ms rounding carry (1.9996 -> 00:00:02,000).
export function srtTimestamp(sec) {
  const totalMs = Math.max(0, Math.round((Number(sec) || 0) * 1000));
  const ms = totalMs % 1000; const s2 = Math.floor(totalMs / 1000) % 60;
  const m = Math.floor(totalMs / 60000) % 60; const h = Math.floor(totalMs / 3600000);
  const pad = (v, n = 2) => String(v).padStart(n, '0');
  return `${pad(h)}:${pad(m)}:${pad(s2)},${pad(ms, 3)}`;
}
// SRT download text: spoken scenes only (no title/outro), caption text
// (subText) wins over dialogue, speaker label kept, whitespace/newlines
// collapsed so cue blocks never break (audit-2 #18).
export function buildSrtText(scenes) {
  const cues = (Array.isArray(scenes) ? scenes : [])
    .filter((sc) => sc && ['story', 'info', 'chat'].includes(sc.type || 'story'))
    .map((sc) => {
      const raw = String(sc.subText || '').trim() ? sc.subText : sc.text;
      let text = String(raw || '').replace(/\s+/g, ' ').trim();
      const who = String(sc.speakerName || '').trim();
      if (text && who && !text.startsWith(`${who}:`)) text = `${who}: ${text}`;
      const start = Math.max(0, Number(sc.start) || 0);
      const end = Number(sc.end) > start ? Number(sc.end) : start + 0.5;
      return { start, end, text };
    })
    .filter((c) => c.text);
  return cues.map((c, i) => `${i + 1}\n${srtTimestamp(c.start)} --> ${srtTimestamp(c.end)}\n${c.text}\n`).join('\n');
}
// +New scene: keep staging (bg/light/cast/speaker) but never inherit
// the previous scene's words, caption, overlay, chat/info content,
// SFX/transition/toggles or music level (audit-2 #6).
export function newSceneOverrides(prev) {
  if (!prev) return {};
  return {
    text: '', subText: '', overlay: '', emotion: '',
    subs: 'auto', subtitlesOn: 'auto', speechOn: 'auto', karaokeOn: 'auto',
    musicVol: 1, sfx: 'none', sfxVol: 1, trans: 'cut', durManual: false,
    info: { title: '', layout: 'icons', lines: '' },
    chat: { kind: 'group', title: '', members: '', messages: [] },
    type: prev.type === 'title' || prev.type === 'outro' ? 'story' : prev.type,
    speaker: prev.type === 'outro' ? '' : prev.speaker,
    cast: prev.type === 'outro' ? [] : JSON.parse(JSON.stringify(prev.cast || [])),
  };
}
// Which caption controls cannot affect this scene (audit-2 #11), so the
// editor can disable them instead of showing dead switches.
export function captionDeadControls(sceneType, mode) {
  const dead = { style: false, subtitles: false, speech: false, karaoke: false, subText: false, note: '' };
  if (sceneType === 'title' || sceneType === 'outro') {
    return { style: true, subtitles: true, speech: true, karaoke: true, subText: true, note: 'Captions do not show on title/outro cards — the card text above is what viewers see. (টাইটেল/শেষ কার্ডে ক্যাপশন দেখায় না)' };
  }
  if (mode === 'none') {
    return { ...dead, subtitles: true, speech: true, karaoke: true, subText: true, note: 'Caption style is None for this scene, so the switches below have no effect until you pick a style. (ক্যাপশন স্টাইল None — সুইচগুলো কাজ করবে না)' };
  }
  if (sceneType === 'info') return { ...dead, speech: true, karaoke: true, note: 'Info scenes show bottom subtitles only — floating speech and karaoke do not apply. (ইনফো দৃশ্যে শুধু নিচের সাবটাইটেল)' };
  if (sceneType === 'chat') return { ...dead, speech: true, note: 'Phone-chat narration uses subtitles/karaoke — floating speech does not apply (chat bubbles are scene content). (চ্যাটে স্পিচ বাবল প্রযোজ্য নয়)' };
  if (mode === 'bubble' || mode === 'bottom') return { ...dead, karaoke: true, note: 'Karaoke only applies with the Karaoke caption style. (কারাওকে শুধু কারাওকে স্টাইলে)' };
  return dead;
}
// SFX must not ring past its scene (audit-2 #12): fade the SFX bus out
// at the scene end instead of letting one-shots bleed onwards.
export function sfxClipPlan(dur, offset) {
  const remaining = Math.max(0, (Number(dur) || 0) - Math.max(0, Number(offset) || 0));
  return { remaining, fadeAt: Math.max(0, remaining - 0.05), endAt: remaining, audible: remaining > 0.02 };
}
// Step 4 "Voice all lines" split (demo-voice leak fix): an unedited
// demo line — speaker+text hash matches a pre-made clip of the loaded
// demo, wherever the scene now sits — must NEVER go to paid TTS in a
// bulk run; it attaches its pre-made clip at zero spend, exactly like
// the demo banner path. Only edited / new / non-demo lines generate.
// If the pre-made clip cannot attach (chunk failed, or the line's
// voice/emotion no longer matches the demo defaults it was recorded
// with), the line stays unvoiced in bulk — the user can still voice
// that one line explicitly in step 5. `scenes` is the unvoiced todo
// list; order is preserved in both buckets.
export function planVoiceAllLines(scenes, demoKey, textOf) {
  const premade = []; const generate = []; const premadeDuplicates = [];
  const assets = demoKey ? (pureDemoAssets()[demoKey] || []) : [];
  // Asset multiplicity matters (B-09): attach allocates each pre-made
  // file once, so a copied demo line beyond the asset count for its
  // hash can never attach. It stays in premade (bulk Voice-all must
  // never spend TTS on an unedited demo line) but is reported as a
  // duplicate so the UI can say so instead of "press again to retry".
  const assetCount = new Map();
  assets.forEach((a) => assetCount.set(a.h, (assetCount.get(a.h) || 0) + 1));
  const seenCount = new Map();
  for (const sc of Array.isArray(scenes) ? scenes : []) {
    const h = assetCount.size ? pureDemoVoiceHash(sc && sc.speaker, textOf ? textOf(sc && sc.text) : (sc && sc.text)) : null;
    if (h && assetCount.has(h)) {
      premade.push(sc);
      const seen = (seenCount.get(h) || 0) + 1; seenCount.set(h, seen);
      if (seen > assetCount.get(h)) premadeDuplicates.push(sc);
    } else generate.push(sc);
  }
  return { premade, generate, premadeDuplicates };
}
// Honest split wording for Voice-all progress/toasts: pre-made attaches
// spend no voice limit, generated lines do, blocked unedited demo
// lines were deliberately not generated.
export function voiceAllSplitText(premadeAttached, generated, premadeBlocked, premadeDuplicates = 0) {
  const parts = [];
  if (premadeAttached) parts.push(`${premadeAttached} pre-made attached (no voice limit used)`);
  if (generated) parts.push(`${generated} generated`);
  const dup = Math.min(premadeBlocked || 0, premadeDuplicates || 0);
  const retryable = (premadeBlocked || 0) - dup;
  if (retryable) parts.push(`${retryable} unedited demo line(s) not generated — pre-made clip could not attach, so no limit was spent on them`);
  if (dup) parts.push(`${dup} copied demo line(s) have no second pre-made clip — voice that one line explicitly in step 5, edit it, or delete the copy (retrying Voice-all cannot attach it)`);
  return parts.join(', ');
}
// __PURE_HELPERS_END__

// Whole-story duration estimate (title + outro + spoken scenes) from
// the canonical model in cartoon_ai.js. The AI-story banner, voice
// panel, scene editor and pre-voice timeline all show this number.
export function estimateSpokenDuration(scenes, textOf) {
  const est = estimateScenesDuration(scenes, textOf);
  const list = Array.isArray(scenes) ? scenes : [];
  const seconds = list.reduce((sum, sc) => sum + adjustedSceneSeconds(
    sc, estimateSceneSeconds(sc, textOf), estimateLineSeconds(textOf ? textOf(sc && sc.text) : sc && sc.text),
  ), 0);
  return { ...est, seconds: Math.round(seconds * 10) / 10 };
}

// Demo project for ONE unified model type (genre key). Legacy calls
// with a render-model name map to that model's default type. Every
// type has its own original demo story (cartoon_demos.js) with
// coherent genre/model/aspect/settings — horror/explainer no longer
// load the family story in a different skin.
function demoProject(typeKey = 'family') {
  const key = DEMO_STORIES[typeKey] ? typeKey : (MODEL_TYPES[typeKey] ? typeKey : ({ village: 'village', horror: 'horror', explainer: 'explainer' }[typeKey] || 'family'));
  const demo = DEMO_STORIES[key] || DEMO_STORIES.family;
  const type = MODEL_TYPES[key] || MODEL_TYPES.family;
  const chars = demo.chars.map(([id, name, preset]) => {
    const base = { ...(PRESETS[preset] || {}), id, name };
    const ch = newChar(base);
    if (type.model === 'explainer' && !ch.ghost) ch.rig = 'stick';
    if (key === 'village' && id === 'abba') ch.prop = 'envelope';
    if (key === 'village' && id === 'sir') ch.prop = 'redpen';
    if (key === 'village' && id === 'chatro') ch.prop = 'book';
    return ch;
  });
  // Sensible distinct casting per age/gender/role; narrator reserved.
  demoVoiceAssignments(chars, VOICES, type.model, 'Charon').forEach((a, i) => { chars[i].voice = a.voice; chars[i].voiceStyle = a.voiceStyle; });
  const castOf = (ids, opts = {}) => (ids || []).map((cid, i) => ({ cid, x: layoutX(ids.length)[i], expr: (opts.expr || {})[cid] || 'neutral', pose: (opts.pose || {})[cid] || 'idle', dir: layoutX(ids.length)[i] < 0.5 ? 1 : -1, enter: 'none' }));
  const list = demo.scenes.map(([text, speaker, bg, castIds, opts = {}]) => baseScene({
    type: opts.type || 'story', text, speaker: type.model === 'village' ? '' : (speaker || ''),
    emotion: opts.type === 'title' ? demo.hook : '', bg, light: opts.light || (type.model === 'horror' && opts.type === 'story' ? 'horror' : 'day'),
    cast: castOf(castIds, opts), cam: opts.cam || 'auto', trans: opts.trans || (type.model === 'village' ? 'cut' : 'cut'),
    sfx: opts.sfx || 'none', particles: opts.particles || 'auto',
    info: opts.info || { title: '', layout: 'icons', lines: '' },
    chat: opts.chat || { kind: 'group', title: '', members: '', messages: [] },
    end: opts.type === 'title' ? 3 : opts.type === 'outro' ? 4 : 3,
  }));
  let acc = 0; list.forEach((sc) => { const d = adjustedSceneSeconds(sc, estimateSceneSeconds(sc), estimateLineSeconds(sc.text)); sc.start = acc; sc.end = acc + d; acc += d; });
  const village = type.model === 'village';
  return {
    name: demo.title, demoKey: key, aspect: type.aspect, aspectLocked: false, model: type.model, genre: key, chars, scenes: list,
    story: { idea: '', minutes: 'auto', lang: 'dhaka', nChars: 'auto', genreMode: 'manual', withVoice: true, title: demo.title, hook: demo.hook, seo: null, thumb: { title: demo.title, sub: demo.sub } },
    settings: {
      subs: 'auto', subtitlesOn: true, speechOn: true, karaokeOn: true, subSize: 1, watermark: village ? '' : '@yourpage', channel: 'আপনার চ্যানেল', musicVol: 0.15,
      narratorVoice: 'Charon', narratorStyle: village ? 'emotional first-person storyteller, slow, voice breaking' : 'warm storyteller, calm',
      autoLook: true, gestures: !village, episode: 1, episodeBadge: true,
    },
  };
}

// ── audio helpers ──
function envelope(buf) { const sr = buf.sampleRate; const ch = buf.getChannelData(0); const hop = Math.round(sr / 60); const n = Math.ceil(ch.length / hop); const env = new Float32Array(n); let max = 1e-6; for (let i = 0; i < n; i += 1) { let s = 0; const a = i * hop; const b = Math.min(ch.length, a + hop); for (let j = a; j < b; j += 4) s += ch[j] * ch[j]; env[i] = Math.sqrt(s / Math.max(1, (b - a) / 4)); if (env[i] > max) max = env[i]; } for (let i = 0; i < n; i += 1) env[i] = Math.min(1, (env[i] / max) * 1.8); return env; }
function noiseBuf(ac, sec) { const b = ac.createBuffer(1, Math.max(1, Math.round(ac.sampleRate * sec)), ac.sampleRate); const d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i += 1) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } return b; }
function whiteBuf(ac, sec) { const b = ac.createBuffer(1, Math.max(1, Math.round(ac.sampleRate * sec)), ac.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1; return b; }
function playSfx(ac, dest, name, when, dur, vol = 1, offset = 0) {
  const clip = sfxClipPlan(dur, offset);
  if (!clip.audible) return;
  const out = ac.createGain(); const volV = Math.max(0, Math.min(1, Number(vol) == null || Number.isNaN(Number(vol)) ? 1 : Number(vol)));
  out.gain.setValueAtTime(volV, when);
  // One-shots (thunder 3s, ding 1.2s…) fade out at the scene end
  // instead of ringing into following scenes (audit-2 #12). Rain/wind
  // already end at the scene boundary; the bus fade is a no-op there.
  if (name !== 'rain' && name !== 'wind') {
    out.gain.setValueAtTime(volV, when + clip.fadeAt);
    out.gain.linearRampToValueAtTime(0, when + clip.endAt);
  }
  out.connect(dest);
  const env = (node, t0, peak, decay) => { const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t0 + decay); node.connect(g); g.connect(out); return g; };
  const tone = (f1, f2, t0, decay, peak, type = 'sine') => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(f2, t0 + decay); env(o, t0, peak, decay); o.start(t0); o.stop(t0 + decay + 0.05); };
  const noise = (t0, len, filterType, freq, peak, decay, white) => { const src = ac.createBufferSource(); src.buffer = white ? whiteBuf(ac, len) : noiseBuf(ac, len); const f = ac.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; src.connect(f); env(f, t0, peak, decay); src.start(t0); src.stop(t0 + len); return f; };
  const plan = sfxOffsetPlan(name, dur, offset);
  if (name === 'knock') plan.hits.forEach((d) => { tone(140, 60, when + d, 0.16, 0.9); noise(when + d, 0.08, 'bandpass', 900, 0.5, 0.07, true); });
  if (name === 'thunder' && plan.hits.length) { noise(when, Math.min(3, clip.remaining), 'lowpass', 320, 1.2, Math.min(2.8, clip.remaining)); noise(when, Math.min(0.3, clip.remaining), 'lowpass', 2000, 0.6, Math.min(0.3, clip.remaining), true); }
  if (name === 'heartbeat') plan.hits.forEach((d) => { tone(70, 45, when + d, 0.18, 1); if (d + 0.22 < clip.remaining) tone(65, 42, when + d + 0.22, 0.16, 0.8); });
  if (name === 'whoosh' && plan.hits.length) { const f = noise(when, Math.min(0.8, clip.remaining), 'bandpass', 400, 0.7, Math.min(0.75, clip.remaining), true); f.frequency.setValueAtTime(300, when); f.frequency.exponentialRampToValueAtTime(3000, when + 0.6); }
  if (name === 'pop' && plan.hits.length) tone(700, 180, when, 0.14, 0.7);
  if (name === 'ding' && plan.hits.length) { tone(1320, 1300, when, Math.min(1.2, clip.remaining), 0.35); tone(1980, 1960, when, Math.min(0.8, clip.remaining), 0.15); }
  if ((name === 'rain' || name === 'wind') && plan.remaining > 0.05) { const len = Math.max(0.5, plan.remaining); const src = ac.createBufferSource(); src.buffer = name === 'rain' ? whiteBuf(ac, len) : noiseBuf(ac, len); const f = ac.createBiquadFilter(); f.type = name === 'rain' ? 'highpass' : 'lowpass'; f.frequency.value = name === 'rain' ? 1800 : 500; const g = ac.createGain(); const lv = name === 'rain' ? 0.12 : 0.35; const fadeIn = offset > 0.6 ? 0.05 : 0.6; g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(lv, when + fadeIn); g.gain.setValueAtTime(lv, when + Math.max(fadeIn, len - 0.6)); g.gain.linearRampToValueAtTime(0, when + len); src.connect(f); f.connect(g); g.connect(out); src.start(when); src.stop(when + len); }
}
export function mount(root) {
  let P = demoProject(); let selChar = P.chars[0].id; let selScene = 1; let voice = null; let music = null; let env = null; let voiceMode = 'none';
  const clips = new Map(); // scene id → { buf, env, key }
  let vaultKeyInfo = null; let vaultKeyInfoAt = 0; let vaultKeyInfoLoading = false; let prevVaultHealthy = null; let lastVaultHealthySeen = null;
  let playing = false; let t = 1.6; let raf = 0; let liveAc = null; let t0 = 0; let abort = null; let aiAbort = null; let voiceAbort = null; let regenCtl = null; let previewAc = null;
  let aiRunning = false; // one AI story build at a time (double-click race)
  let preVillage = null; // settings snapshot restored when leaving village
  const busyReason = () => busyJobReason({ abort, aiRunning, voiceRunning: voiceState === 'running', regen: regenCtl, demoAttaching: demoVoiceAttaching, aiCharRunning, improveRunning, pendingDecodes });
  const busyGuard = (what) => { const b = busyReason(); if (!b) return false; st.textContent = `⚠ ${b} is running — stop/finish it before ${what}. (আগে চলমান কাজ থামান)`; return true; };
  const persistPreVillage = () => { P.preVillage = preVillage ? { subs: preVillage.subs, gestures: preVillage.gestures, watermark: preVillage.watermark, narratorStyle: preVillage.narratorStyle, trans: Object.fromEntries(preVillage.trans || []) } : null; };
  const restorePreVillage = () => { const pv = P.preVillage; preVillage = pv && typeof pv === 'object' ? { subs: pv.subs, gestures: pv.gestures, watermark: pv.watermark, narratorStyle: pv.narratorStyle, trans: new Map(Object.entries(pv.trans || {})) } : null; };
  let aiCharDesc = ''; let previewExpr = 'neutral'; // survive panel re-renders
  let liveMusicGain = null; let scrubActive = false; let scrubbing = false; let seekTimer = 0; let thumbColor = '#ffd400'; let vaultKeyInfoFailed = false; let restoredAutosave = false;
  let voiceState = 'idle'; // idle | running | complete | error | cancelled — drives the থামান button
  // User-edited thumbnail fields are dirty-flagged and never overwritten
  // by AI suggestions or panel re-renders (voice gen used to revert them).
  const thumbDirty = { title: false, sub: false };
  let lastExport = null; // { url, name, size, meta } — kept for re-download
  let lastTlSel = -1;
  const undoStack = []; // scene-structure undo (delete / auto-arrange)
  let pendingDeleteId = null; // scene awaiting in-page delete confirmation
  let pendingReplace = null; // {kind:'demo'|'blank'|'open', key, withVoice, fileName} awaiting replace confirmation
  let pendingOpen = null; // parsed .json project awaiting the replace confirm (S-1)
  let demoVoiceAttaching = 0; let aiCharRunning = false; let improveRunning = 0; let pendingDecodes = 0; // attach/decode refcounts (B-02)
  let lastDemoKey = 'family'; // demo currently loaded (voice banner); null after non-demo loads
  // Demo whose pre-made clips may attach to this project. The loaded
  // demo wins even if the model type was switched afterwards (scenes
  // unchanged); detectDemoKey covers restored/opened demo projects.
  const currentDemoVoiceKey = () => lastDemoKey || detectDemoKey(P);
  let sceneSearch = ''; // scene list filter text
  let pendingStories = []; let pendingStoryIdx = -1; // AI story previews awaiting Confirm (project untouched until then)
  // Autosave restore (audit C-2): scenes/chars/story/settings/export
  // choices come back after a refresh. Audio buffers do not (see
  // serializeAutosave) — the restore notice below says so plainly.
  let autosaveExport = null;
  let autosaveCorruptNote = ''; let autosaveBlocked = false; let autosaveConflict = false;
  try {
    const rawAutosave = localStorage.getItem('cartoonAutosave');
    const restored = parseAutosaveResult(rawAutosave, [...VOICES.male, ...VOICES.female]);
    if (restored.status === 'ok') {
      const d0 = demoProject(restored.project.model);
      P = { ...d0, ...restored.project, story: { ...d0.story, ...restored.project.story }, settings: { ...d0.settings, ...restored.project.settings }, scenes: sanitizeScenes(restored.project.scenes, restored.project.chars) };
      selChar = P.chars[0] ? P.chars[0].id : selChar; selScene = 0; t = 0;
      autosaveExport = restored.exportSettings; restoredAutosave = true;
      // AS-1: an unedited demo restored from autosave keeps its demo
      // voice banner + pre-made voice re-attach.
      lastDemoKey = detectDemoKey(P); P.demoKey = lastDemoKey; // B2/AS-1: demo voice reattaches after refresh
    } else if (restored.status === 'corrupt') {
      // AS-2: never silently overwrite the only copy — preserve it
      // under a backup key first; if even that fails, block autosave
      // writes so the original survives.
      try {
        if (!localStorage.getItem('cartoonAutosaveCorrupt')) localStorage.setItem('cartoonAutosaveCorrupt', rawAutosave);
        autosaveCorruptNote = '⚠ Your previous autosave could not be read (corrupt or from a newer version). A backup copy was kept in this browser (cartoonAutosaveCorrupt) and a fresh demo was loaded — your saved .json files are unaffected.';
      } catch {
        autosaveBlocked = true;
        autosaveCorruptNote = '⚠ Your previous autosave could not be read and could not be backed up (browser storage full), so autosave is paused to protect it. Save (.json) your work, then reload.';
      }
    }
  } catch { /* storage unavailable → demo */ }
  try { const savedName = localStorage.getItem('cartoonProjectName'); if (savedName && !restoredAutosave) P.name = savedName; } catch { /* storage unavailable */ }
  const saveProjectName = () => { try { localStorage.setItem('cartoonProjectName', P.name || ''); } catch { /* storage unavailable */ } };
  let lastAutosaveJson = ''; let autosaveWarned = false;
  const currentExportSettings = () => { const el = (k) => { const x = root.querySelector(`[data-x="${k}"]`); return x ? x.value : undefined; }; const explicit = !!(P.settings.export && P.settings.export.rangeExplicit === true); return { aspect: normalizeAspect(P.aspect), aspectLocked: !!P.aspectLocked, res: el('res'), fps: el('fps'), format: el('format'), quality: el('quality'), from: explicit ? el('from') : '1', to: explicit ? el('to') : '999', rangeExplicit: explicit, thumbColor: P.settings.thumbColor || thumbColor }; };
  const saveAutosave = (force) => {
    if (autosaveBlocked || autosaveConflict) return;
    try {
      const payload = serializeAutosave({ version: 2, ...P, aspect: normalizeAspect(P.aspect), aspectLocked: !!P.aspectLocked }, currentExportSettings(), Date.now());
      if (!force && payload.replace(/"savedAt":\d+/, '') === lastAutosaveJson) return;
      localStorage.setItem('cartoonAutosave', payload);
      lastAutosaveJson = payload.replace(/"savedAt":\d+/, '');
      autosaveWarned = false; // a later quota failure warns again (AS-3)
    } catch {
      if (!autosaveWarned) { autosaveWarned = true; const el = root.querySelector('.st'); if (el) el.textContent = '⚠ Autosave could not be stored (browser storage full) — use Save (.json). (অটোসেভ রাখা যায়নি)'; }
    }
  };
  const applyExportSettings = (x) => {
    if (!x || typeof x !== 'object') return;
    const explicit = x.rangeExplicit === true;
    const v = validateExportSettings({ aspect: x.aspect || P.aspect, res: x.res, fps: x.fps, format: x.format, quality: x.quality, from: explicit ? x.from : 1, to: explicit ? x.to : 999 }, Math.max(1, P.scenes.length));
    if (x.aspect) { P.aspect = v.aspect; if (typeof x.aspectLocked === 'boolean') P.aspectLocked = x.aspectLocked; }
    P.settings.export = { ...(P.settings.export || {}), res: v.res, fps: String(v.fps), format: v.format, quality: v.quality, from: explicit ? String(v.from) : '1', to: explicit ? String(v.to) : '999', rangeExplicit: explicit };
    if (typeof x.thumbColor === 'string' && /^#[0-9a-f]{6}$/i.test(x.thumbColor)) { thumbColor = x.thumbColor; P.settings.thumbColor = x.thumbColor; }
    else if (x.thumbColor !== undefined) { thumbColor = '#ffd400'; P.settings.thumbColor = '#ffd400'; }
    const thC = root.querySelector('.thC'); if (thC) thC.value = thumbColor;
  };
  const bgCache = new Map(); const bgCacheSet = (k, v) => { bgCache.set(k, v); while (bgCache.size > 48) bgCache.delete(bgCache.keys().next().value); };
  const vis = () => P.scenes;
  // New project content = full export range again, whatever range the
  // previous project had explicitly set.
  const resetExportRange = () => { P.settings.export = { ...(P.settings.export || {}), from: '1', to: '999', rangeExplicit: false }; };
  const STEPS = [['model', '1 Model type (মডেল টাইপ)'], ['story', '2 Story AI (গল্প)'], ['chars', '3 Characters (চরিত্র)'], ['voice', '4 Voice (ভয়েস)'], ['scenes', '5 Edit scenes (দৃশ্য)'], ['export', '6 Export (এক্সপোর্ট)']];
  root.innerHTML = `<div class="split" style="grid-template-columns:400px minmax(0,1fr)"><div>
    <div class="card" style="padding:8px;display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${STEPS.map(([k, n], i) => `<button class="${i ? 'sec' : ''} small" data-tab="${k}">${n}</button>`).join('')}</div>
    ${STEPS.map(([k], i) => `<div class="tabp" data-p="${k}" ${i ? 'hidden' : ''}></div>`).join('')}
  </div><div style="position:sticky;top:70px">
    <div class="card" style="padding:10px"><canvas class="pv" style="border-radius:12px;display:block;background:#111;margin:0 auto"></canvas>
      <div class="fmtNotice small" hidden style="margin-top:8px;padding:8px;border-radius:8px;background:#fff7e0;color:#5a4300"></div>
      <div class="row" style="align-items:center;margin-top:8px"><button data-a="play">▶ Play (চালান)</button><input type="range" class="scrub" min="0" max="1000" value="0" style="flex:1"><span class="small tm" style="min-width:110px;text-align:right">0:00</span></div>
      <div class="tl" style="height:58px;margin-top:8px;background:var(--sf-soft,#f1f5f9);border-radius:10px;overflow-x:auto;overflow-y:hidden;cursor:pointer" title="Timeline — scroll sideways to see all scenes (টাইমলাইন)"></div>
      <div class="small muted st" style="margin-top:6px;word-break:break-word">Step 1: pick a model type → Step 2: write a story idea and let AI build the full story. (ধাপ ১: মডেল টাইপ বাছুন।)</div></div>
  </div></div>`;
  const $ = (s) => U.$(s, root); const st = $('.st'); const pv = $('.pv'); const pc = pv.getContext('2d');
  // Fixed error bar: status errors used to render only inside the sticky
  // preview card and got clipped at the viewport bottom. Mirror any
  // error-like status text into a fixed, scrollable bar that is always
  // fully visible; success/progress statuses dismiss it.
  const errBar = document.createElement('div');
  errBar.setAttribute('role', 'alert');
  errBar.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;max-height:40vh;overflow-y:auto;background:#7f1d1d;color:#fff;padding:12px 44px 12px 14px;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.35);font-size:14px;line-height:1.5;word-break:break-word;white-space:pre-wrap;display:none';
  const errText = document.createElement('span');
  const errClose = document.createElement('button');
  errClose.textContent = '✕'; errClose.title = 'Close (বন্ধ করুন)';
  errClose.style.cssText = 'position:absolute;top:6px;right:8px;background:transparent;border:0;color:#fff;font-size:16px;cursor:pointer;padding:4px 8px';
  errClose.onclick = () => { errBar.style.display = 'none'; };
  errBar.append(errText, errClose);
  document.body.append(errBar);
  const mirrorStatus = () => {
    const msg = st.textContent || '';
    if (isErrorStatus(msg)) { errText.textContent = msg; errBar.style.display = 'block'; errBar.scrollTop = 0; }
    else errBar.style.display = 'none';
  };
  const stObserver = new MutationObserver(mirrorStatus);
  stObserver.observe(st, { childList: true, characterData: true, subtree: true });
  // Format suggestion notice (genre/model change never switches the
  // user's aspect silently — it offers the switch as an explicit click).
  function showFormatNotice(suggested) {
    const box = $('.fmtNotice'); if (!box) return;
    if (!suggested || suggested === aspect()) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = `The <b>${suggested}</b> format usually suits this model — your ${P.aspectLocked ? 'chosen' : 'current'} format <b>${aspect()}</b> was left unchanged. <button class="sec small" data-a="applyFmt" style="margin-left:6px">Use ${suggested}</button> <button class="sec small" data-a="keepFmt">Keep as is (এভাবেই থাক)</button>`;
    U.$('[data-a="applyFmt"]', box).onclick = () => { setAspect(suggested, { locked: true, notice: true }); box.hidden = true; };
    U.$('[data-a="keepFmt"]', box).onclick = () => { box.hidden = true; };
  }
  // Export isolation (audit E-2): while an encode runs, frame() reads
  // live P, so any edit/replace/voice/play/seek would corrupt the
  // video or desync its snapshot audio. Capture-phase guard blocks
  // every mutating interaction except Cancel, the download link,
  // tab switching (view only) and thumbnail text/colour.
  const exportGuardBlock = (e) => {
    if (!abort) return;
    const el = e.target;
    if (el.closest && (el.closest('[data-a="cancel"]') || el.closest('[data-tab]') || el.closest('.exportDone a') || el.closest('[data-a="cancelReplace"]'))) return;
    if (el.classList && (el.classList.contains('thT') || el.classList.contains('thS') || el.classList.contains('thC'))) return;
    e.preventDefault(); e.stopPropagation();
    st.textContent = '⚠ Export is running — cancel/finish it before editing, playing or loading another project. (এক্সপোর্ট চলছে, আগে শেষ/বাতিল করুন)';
  };
  root.addEventListener('click', exportGuardBlock, true);
  root.addEventListener('input', exportGuardBlock, true);
  root.addEventListener('change', exportGuardBlock, true);
  const showTab = (k) => { U.$$('[data-tab]', root).forEach((x) => x.classList.toggle('sec', x.dataset.tab !== k)); U.$$('.tabp', root).forEach((p) => { p.hidden = p.dataset.p !== k; }); if (k === 'voice') renderVoice(); };
  U.$$('[data-tab]', root).forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
  (async () => { if (!document.getElementById('sfcs-font')) { const l = document.createElement('link'); l.id = 'sfcs-font'; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(FONT)}:wght@500;700&family=Baloo+Da+2:wght@700;800&display=swap`; document.head.append(l); } try { await Promise.race([document.fonts.load(`700 40px "${FONT}"`, 'অআ'), U.sleep(3000)]); } catch { /* offline */ } bgCache.clear(); draw(); renderModel(); })();

  root.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('[data-aspect-select]')) setAspect(e.target.value, { locked: true, notice: true, rerender: true }); });
  root.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-a="aspectDefault"]'); if (b) setAspect(suggestedAspectForModel(P.model), { locked: false, notice: true, rerender: true }); });
  const charById = (id) => P.chars.find((c) => c.id === id);
  const total = () => (vis().length ? Math.max(...vis().map((s) => s.end)) : 1);
  const sceneAt = (tt) => { const sc = vis(); for (let i = 0; i < sc.length; i += 1) if (tt < sc[i].end) return i; return sc.length - 1; };
  const aspect = () => normalizeAspect(P.aspect);
  const dims = (tier) => exportDims(aspect(), tier);
  const aspectSelectorHtml = (where) => `<div class="card col" style="padding:8px"><label>📐 Aspect ratio — choose first, before the story (আগে অনুপাত বাছুন)<select data-aspect-select="${where}" ${where === 'export' ? 'data-x="aspect"' : ''}>${ASPECT_OPTIONS.map((o) => `<option value="${o.value}" ${aspect() === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}</select></label><div class="small muted">${P.aspectLocked ? '🔒 Your choice is locked — changing the model type will not change it.' : `Model default: ${suggestedAspectForModel(P.model)} — picking a ratio here locks your choice.`} Preview, characters, subtitles, thumbnail and export all use this ratio. (সব জায়গায় একই অনুপাত)</div>${P.aspectLocked && aspect() !== suggestedAspectForModel(P.model) ? `<button class="sec small" data-a="aspectDefault">Use model default ${suggestedAspectForModel(P.model)} (মডেলের ডিফল্ট)</button>` : ''}</div>`;
  function syncAspectUi() {
    U.$$('[data-aspect-select]', root).forEach((el) => { el.value = aspect(); });
    const resEl = root.querySelector('[data-x="res"]');
    if (resEl) { const keep = resEl.value || '720'; resEl.innerHTML = resolutionOptions(aspect()).map((o) => `<option value="${o.value}">${o.label}</option>`).join(''); resEl.value = ['720', '1080'].includes(keep) ? keep : '720'; }
    const th = root.querySelector('[data-a="thumb"]'); if (th) { const [tw, thh] = thumbDims(aspect()); th.textContent = `Thumbnail PNG ${aspect()} (${tw}×${thh})`; }
  }
  function setAspect(v, opts = {}) {
    if (abort && !opts.force) { st.textContent = '⚠ Export is running — cancel/finish it before changing aspect ratio. (এক্সপোর্ট চলছে)'; syncAspectUi(); return; }
    const next = normalizeAspect(v, aspect());
    const changed = next !== aspect();
    resetSilentOk();
    P.aspect = next;
    if (typeof opts.locked === 'boolean') P.aspectLocked = opts.locked;
    syncAspectUi();
    if (changed) {
      invalidateExport();
      if (opts.notice) st.textContent = `⚠ Aspect ratio changed to ${next} — characters, subtitles and background reflowed inside the safe area. Check the preview before exporting. (অনুপাত বদলেছে, প্রিভিউ দেখে নিন)`;
      const nb = $('.fmtNotice'); if (nb) nb.hidden = true;
    }
    draw();
    if (opts.rerender) { renderModel(); renderStory(); syncExport(); }
  }
  const bgImg = (id, night, warm = false, color = '') => { const k = `${id}|${night}|${warm}|${color}|${P.model}`; if (!bgCache.has(k)) { const c = U.canvas(WW, WH); drawBg(c.getContext('2d'), id, night, { style: P.model, warm, color: color || undefined }); bgCacheSet(k, c); } return bgCache.get(k); };
  // গ্রামের গল্প fake depth of field: the background is painted once at
  // third resolution and upscaled with smoothing when drawn, so it sits
  // soft behind the sharp characters. Deterministic (no ctx.filter), so
  // preview, export and thumbnails match frame for frame; ambient bg
  // motion is intentionally frozen — the calm preset.
  const bgImgSoft = (id, night, warm = false, color = '') => { const k = `soft|${id}|${night}|${warm}|${color}|${P.model}`; if (!bgCache.has(k)) { const c = U.canvas(Math.round(WW / 2), Math.round(WH / 2)); const x = c.getContext('2d'); x.scale(1 / 2, 1 / 2); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; drawBg(x, id, night, { style: P.model, warm, color: color || undefined }); bgCacheSet(k, c); } return bgCache.get(k); };
  const subsMode = (sc) => (sc && sc.subs && sc.subs !== 'auto' ? sc.subs : P.settings.subs === 'auto' ? { family: 'bubble', village: 'karaoke', horror: 'bubble', explainer: 'karaoke' }[P.model] : P.settings.subs);
  // Effective caption layer for a scene after global + per-scene ON/OFF
  // switches. frame() is shared by preview and export, so both respect
  // the switches identically.
  const capLayers = (sc, hasSpeaker) => { const tg = captionToggles(P.settings, sc); return captionLayers({ mode: subsMode(sc), subtitlesOn: tg.subtitles, speechOn: tg.speech, karaokeOn: tg.karaoke, hasSpeaker: hasSpeaker != null ? hasSpeaker : !!(sc && sc.speaker && (sc.cast || []).some((k) => k.cid === sc.speaker)), sceneType: sc ? sc.type : 'story' }); };
  const sceneSubText = (sc) => (sc && typeof sc.subText === 'string' && sc.subText.trim() ? sc.subText.trim() : stripName(sc ? sc.text : '').trim());
  const autoParticles = (sc) => { if (sc.particles && sc.particles !== 'auto') return sc.particles; if (P.model === 'explainer') return 'none'; if (sc.sfx === 'rain') return 'rain'; if (sc.light === 'horror') return 'fog'; if ((sc.light === 'night' || sc.light === 'lantern') && isOutdoor(sc.bg)) return 'fireflies'; if (P.model === 'village' && (sc.light === 'day' || sc.light === 'evening')) return 'none'; if (sc.light === 'flashback' || (!isOutdoor(sc.bg) && sc.light === 'day')) return 'dust'; return 'none'; };

  // ── text helpers ──
  const stripName = (txt) => { const m = String(txt || '').match(/^\s*([^:：\n]{1,24})[:：]\s*(.*)$/s); if (m && P.chars.some((c) => c.name === m[1].trim())) return m[2]; return txt || ''; };
  // Single stale-clip rule (audit C-1): every consumer goes through
  // currentClip(), so editing dialogue/speaker/emotion/voice/style
  // immediately stops the old clip previewing/retiming/exporting.
  const voiceFor = (sc) => { if (P.model === 'village') return { voice: P.settings.narratorVoice, style: [P.settings.narratorStyle, sc.emotion].filter(Boolean).join(', ') }; const ch = charById(sc.speaker); if (ch) return { voice: ch.voice || 'Puck', style: [ch.voiceStyle, sc.emotion].filter(Boolean).join(', ') }; return { voice: P.settings.narratorVoice, style: [P.settings.narratorStyle, sc.emotion].filter(Boolean).join(', ') }; };
  const clipKey = (sc) => { const v = voiceFor(sc); return `${sc.speaker || ''}|${stripName(sc.text)}|${v.voice}|${v.style}`; };
  const currentClip = (sc) => { const cl = clips.get(sc.id); return clipIsCurrent(cl, clipKey(sc)) ? cl : null; };
  const clipAudible = (cl) => (cl ? (cl.audible || audibleClipRange(cl.env, cl.buf.duration)) : null);
  const clipEffDur = (cl) => (cl ? clipAudible(cl).length : null);
  const wrap = (c, txt, maxW) => wrapTextLines(txt, maxW, (x) => c.measureText(x).width);
  const pageAt = (txt, local, dur, c, maxW, maxLines) => { const lines = wrap(c, txt, maxW); if (lines.length <= maxLines) return { lines, a: 0, b: 1 }; const pages = []; for (let i = 0; i < lines.length; i += maxLines) pages.push(lines.slice(i, i + maxLines)); const lens = pages.map((p) => p.join(' ').length); const sum = lens.reduce((x, y) => x + y, 0); let acc = 0; const f = clamp(local / dur, 0, 0.999) * sum; for (let i = 0; i < pages.length; i += 1) { const a = acc / sum; acc += lens[i]; if (f < acc) return { lines: pages[i], a, b: acc / sum }; } return { lines: pages[pages.length - 1], a: 1 - lens[lens.length - 1] / sum, b: 1 }; };

  // ── camera ──
  function camRect(sc, idx, local, dur, W, H, focus, castBounds) {
    const A = W / H; let bw; let bh; if (A >= WW / WH) { bw = WW; bh = WW / A; } else { bh = WH; bw = WH * A; }
    let mode = sc.cam; if (mode === 'auto') mode = P.model === 'village' ? 'calm' : sc.cast.length <= 1 ? ['zoomIn', 'static', 'speaker'][idx % 3] : ['static', 'speaker', 'zoomIn', 'static', 'panLR', 'speaker'][idx % 6];
    const p = ease(clamp(local / Math.max(0.1, dur), 0, 1)); let z = 1; let cx = WW / 2; let cy = WH / 2;
    const fx = focus ? focus[0] : WW / 2; const fy = focus ? focus[1] : WH / 2;
    if (A < 1) cx = fx;
    if (mode === 'calm') { const pp = idx % 2 ? 1 - p : p; z = 1 + 0.07 * pp; cx += (fx - cx) * pp * 0.25; } // alternate in/out: no size pulse on cuts
    if (mode === 'static') { z = 1.02 + 0.04 * p; cx += (idx % 2 ? 1 : -1) * 30 * p; }
    if (mode === 'zoomIn') { z = 1 + 0.18 * p; cx += (fx - cx) * p * 0.6; }
    if (mode === 'zoomOut') { z = 1.18 - 0.16 * p; cx = fx + (cx - fx) * p; }
    if (mode === 'speaker') { z = 1.3 + 0.05 * p; cx = fx; cy = fy + 70; }
    if (mode === 'panLR' || mode === 'panRL') { z = 1.14; const span = WW - bw / z; const k = mode === 'panLR' ? p : 1 - p; cx = bw / z / 2 + span * k; }
    if (mode === 'shake') { z = 1.12 + (local < 0.6 ? 0.08 : 0); const amp = local < 0.8 ? 16 * (1 - local / 0.8) : 0; cx += Math.sin(local * 70) * amp; cy += Math.cos(local * 63) * amp; }
    // No camera move may crop cast out of frame (V2 pan lost a cast
    // member entirely in 9:16; V3 speaker close-up cut the listener
    // at the edge; V4 pan cropped portrait/square cast). Pan and
    // close-up keep their motion/zoom only within the slack that
    // keeps the whole cast visible.
    if (castBounds) { const fit = castFitCamera(cx, z, bw, castBounds); cx = fit.cx; z = fit.z; }
    const w = bw / z; const h = bh / z; cx = clamp(cx, w / 2, WW - w / 2); cy = clamp(A >= WW / WH ? Math.max(cy, GROUND + 30 - h * 0.55) : cy, h / 2, WH - h / 2);
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  // talk amount for the speaker of a scene at time tt
  function talkAt(sc, tt) {
    const local = tt - sc.start; const cl = currentClip(sc);
    if (voiceMode === 'ai' && cl) { const i = Math.floor((local + clipAudible(cl).start) * 60); return clamp(((cl.env[i] || 0) + (cl.env[i + 1] || 0)) / 2, 0, 1); }
    if (voiceMode === 'upload' && env) { const i = Math.floor(tt * 60); return clamp(((env[i] || 0) + (env[i + 1] || 0)) / 2, 0, 1); }
    const txt = stripName(sc.text); if (!txt || local > estDur(txt) - 0.3) return 0; return Math.max(0, Math.sin(tt * 17) * 0.5 + Math.sin(tt * 7.3) * 0.35 + 0.15);
  }

  // ── frame ──
  function frame(c, W, H, tt, opts = {}) {
    const sc0 = vis(); c.setTransform(1, 0, 0, 1, 0, 0); if (!sc0.length) { c.fillStyle = '#222'; c.fillRect(0, 0, W, H); return; }
    const idx = sceneAt(tt); const sc = sc0[idx]; const dur = Math.max(0.1, sc.end - sc.start); const local = clamp(tt - sc.start, 0, dur);
    const u = W >= H ? H / 900 : W / 720; const S = P.settings;
    c.clearRect(0, 0, W, H);
    // transition offset (slide / zoom) for the first 0.45 s
    const tr = sc.trans; const tp = local < 0.45 ? ease(local / 0.45) : 1;
    const drawOne = (s2, i2, l2, d2) => {
      if (s2.type === 'info') drawInfo(c, W, H, s2, l2, u);
      else if (s2.type === 'title') drawTitle(c, W, H, s2, l2, u, i2);
      else if (s2.type === 'outro') drawOutro(c, W, H, s2, l2, u, tt);
      else if (s2.type === 'chat') drawChat(c, W, H, s2, i2, l2, d2, u, tt);
      else drawStory(c, W, H, s2, i2, l2, d2, u, tt);
    };
    if (tr === 'slide' && tp < 1 && idx > 0 && sc.type !== 'title') { const pv2 = sc0[idx - 1]; drawOne(pv2, idx - 1, Math.max(0.1, pv2.end - pv2.start), Math.max(0.1, pv2.end - pv2.start)); }
    else if ((tr === 'slide' || tr === 'zoom') && tp < 1) { c.fillStyle = '#14181d'; c.fillRect(0, 0, W, H); } // title slide = fade from dark plate, no previous scene underneath
    c.save();
    if (tr === 'slide' && tp < 1 && sc.type !== 'title') c.translate((1 - tp) * W, 0); // title stays centred, never slides in from the right
    if (tr === 'zoom' && tp < 1) { const k = 1.25 - 0.25 * tp; c.translate(W / 2, H / 2); c.scale(k, k); c.translate(-W / 2, -H / 2); }
    drawOne(sc, idx, local, dur);
    c.restore();
    // Weather/particles for EVERY scene type (title/info/chat used to
    // silently drop them — "weather on but invisible"), drawn in the
    // shared frame() so preview and export match. Slightly larger +
    // a second offset pass for rain/snow/leaves so the effect is
    // actually visible at preview size, not just in the export.
    const pk = autoParticles(sc);
    if (pk !== 'none') {
      drawParticles(c, W, H, pk, tt, u * 1.5);
      if (pk === 'rain' || pk === 'snow' || pk === 'leaves') drawParticles(c, W, H, pk, tt + 0.37, u * 1.5);
    }
    const showBadge = !opts.clean && P.model === 'village' && S.episodeBadge && sc.type !== 'outro' && sc.type !== 'chat';
    if (showBadge) drawEpisodeBadge(c, W, H, u);
    if (S.watermark && !opts.clean) { const wp = watermarkPlacement(W, H, sc.type, { badge: showBadge, overlay: typeof sc.overlay === 'string' && !!sc.overlay.trim(), hasCaption: capLayers(sc).bottom || capLayers(sc).karaoke }); let wfs = 18 * u; c.font = `700 ${wfs}px "${FONT}", sans-serif`; while (c.measureText(S.watermark).width > W * 0.6 && wfs > 10 * u) { wfs -= 1 * u; c.font = `700 ${wfs}px "${FONT}", sans-serif`; } c.textAlign = 'right'; c.textBaseline = 'alphabetic'; const tw = c.measureText(S.watermark).width; c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.roundRect(W - tw - 34 * u, wp.y, tw + 22 * u, 30 * u, 15 * u); c.fill(); c.fillStyle = '#fff'; c.fillText(S.watermark, W - 23 * u, wp.y + 21 * u); }
    if (!opts.clean && typeof sc.overlay === 'string' && sc.overlay.trim()) { let ofs = 30 * u; c.font = `800 ${ofs}px "${FONT}", sans-serif`; while (c.measureText(sc.overlay.trim()).width > W * 0.82 && ofs > 16 * u) { ofs -= 2 * u; c.font = `800 ${ofs}px "${FONT}", sans-serif`; } c.textAlign = 'center'; const ow = c.measureText(sc.overlay.trim()).width; c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.roundRect(W / 2 - ow / 2 - 22 * u, 26 * u, ow + 44 * u, 52 * u, 26 * u); c.fill(); c.fillStyle = '#ffe066'; c.fillText(sc.overlay.trim(), W / 2, 62 * u); }
    if ((tr === 'fade' || tr === 'flash') && local < 0.35) { c.fillStyle = tr === 'flash' ? `rgba(255,255,255,${1 - local / 0.35})` : `rgba(0,0,0,${1 - local / 0.35})`; c.fillRect(0, 0, W, H); }
    const nx = sc0[idx + 1]; if (nx && (nx.trans === 'fade' || nx.trans === 'flash') && dur - local < 0.3) { c.fillStyle = nx.trans === 'flash' ? `rgba(255,255,255,${1 - (dur - local) / 0.3})` : `rgba(0,0,0,${1 - (dur - local) / 0.3})`; c.fillRect(0, 0, W, H); }
  }

  function drawStory(c, W, H, sc, idx, local, dur, u, tt) {
    const S = P.settings; const night = ['night', 'lantern', 'horror'].includes(sc.light);
    const slots = layoutX(sc.cast.length); const walkDur = Math.min(1.6, Math.max(0.3, dur * 0.45)); const pos = sc.cast.map((k, i) => { const kx = Number.isFinite(Number(k.x)) ? clamp(Number(k.x), 0.02, 0.98) : slots[i]; let x = kx * WW; let walk = null; const ent = k.enter || 'none'; if ((ent === 'left' || ent === 'right') && local < walkDur) { const p = ease(local / walkDur); const from = ent === 'left' ? -160 : WW + 160; x = from + (x - from) * p; walk = local * 1.6; } if (ent === 'exitL' || ent === 'exitR') { const ts = dur - walkDur; if (local > ts) { const p = ease((local - ts) / walkDur); const to = ent === 'exitL' ? -200 : WW + 200; x += (to - x) * p; walk = local * 1.6; } } return { k, x, walk, dir: walk != null ? (ent === 'left' || ent === 'exitR' ? 1 : -1) : k.dir || 1 }; });
    const spk = pos.find((q) => q.k.cid === sc.speaker);
    if (S.autoLook && spk) pos.forEach((q) => { if (q !== spk && q.walk == null) q.dir = spk.x >= q.x ? 1 : -1; });
    // গ্রামের গল্প framing: centred waist-up (one character) / two-shot
    // (two), full-body only for wide scenes (3+ cast, run/lie/sit, or the
    // editor's frame:'full'). Positions are overridden visually; the
    // stored cast x is untouched, so switching model restores the layout.
    const village = P.model === 'village';
    const waist = (sc.frame === 'waist' || (village && sc.frame !== 'full')) && pos.length >= 1 && pos.length <= 2
      && pos.every((q) => q.walk == null && !['run', 'walk', 'dance', 'lie', 'sit', 'eat', 'read'].includes(q.k.pose));
    const frameAspect = W >= H && Math.abs(W / H - 16 / 9) < 0.01 ? '16:9' : W < H && Math.abs(W / H - 9 / 16) < 0.01 ? '9:16' : Math.abs(W / H - 1) < 0.01 ? '1:1' : Math.abs(W / H - 4 / 5) < 0.01 ? '4:5' : aspect();
    const maxCastSize = Math.max(1, ...pos.map((q) => clamp(Number(q.k.size) || 1, 0.6, 1.5)));
    const layout = castLayoutForAspect(pos.map((q) => q.x / WW), frameAspect, waist ? { baseScale: pos.length === 2 ? 1.62 : 2.05, halfAt1: 82, maxSize: maxCastSize } : { maxSize: maxCastSize });
    if (waist) pos.forEach((q, i) => { if (q.walk == null) q.x = layout.positions[i]; });
    // Portrait crop: the camera window is ~1/3 of the world width, so
    // wide cast layouts lost the edge characters entirely in 9:16.
    // Compress positions toward the centre (visual only, stored x is
    // untouched) so everyone stays in frame in preview and export.
    if (!waist) pos.forEach((q, i) => { if (q.walk == null) q.x = layout.positions[i]; });
    const focus = spk ? [spk.x, GROUND - (waist ? 260 : 330)] : pos.length ? [pos.reduce((a, q) => a + q.x, 0) / pos.length, GROUND - (waist ? 260 : 300)] : null;
    const still = pos.filter((q) => q.walk == null); const castBounds = still.length ? [Math.min(...still.map((q) => q.x)) - layout.halfWidth, Math.max(...still.map((q) => q.x)) + layout.halfWidth] : null;
    const storyIdx = vis().slice(0, idx + 1).filter((x) => x.type === 'story').length - 1; const cr = camRect(sc, Math.max(0, storyIdx), local, dur, W, H, focus, castBounds); const sx = W / cr.w; const sy = H / cr.h;
    // background with light parallax (moves ~12% less than the characters)
    const par = (cr.x + cr.w / 2 - WW / 2) * 0.12;
    c.save(); c.transform(sx, 0, 0, sy, -cr.x * sx, -cr.y * sy);
    const warm = sc.light === 'evening';
    if (village) { c.imageSmoothingEnabled = true; c.drawImage(bgImgSoft(sc.bg, night && isOutdoor(sc.bg), warm, sc.bgColor), par - 24, -12, WW + 48, WH + 24); }
    else if (ANIMATED_BGS.includes(sc.bg)) drawBg(c, sc.bg, night && isOutdoor(sc.bg), { style: P.model, t: tt, par, warm, color: sc.bgColor });
    else c.drawImage(bgImg(sc.bg, night && isOutdoor(sc.bg), warm, sc.bgColor), par - 24, -12, WW + 48, WH + 24);
    const heads = {}; const talking = talkAt(sc, tt);
    // waist-up crop: legs/feet are clipped where the karaoke backing sits
    if (waist) { c.save(); c.beginPath(); c.rect(-200, -200, WW + 400, 916); c.clip(); }
    drawSceneElements(c, sc.elements, tt, { ground: GROUND });
    pos.forEach((q) => {
      const ch = charById(q.k.cid); if (!ch) return;
      // walk/run actually travel a little across the scene (looping
      // ±70 world units, direction-aware) instead of running on the spot
      if (q.walk == null && (q.k.pose === 'walk' || q.k.pose === 'run')) {
        const speed = q.k.pose === 'run' ? 0.55 : 0.32;
        const ph = ((local * speed) % 2 + 2) % 2;
        q.x += (ph < 1 ? -70 + ph * 140 : 70 - (ph - 1) * 140) * (q.dir || 1);
      } const seed = (ch.id.charCodeAt(1) || 3) * 0.37; const blink = ((tt + seed) % 3.6) < 0.13; const isSp = sc.speaker === ch.id;
      let pose = q.walk != null ? 'idle' : q.k.pose; if (S.gestures && isSp && pose === 'idle' && talking > 0.05) pose = Math.floor((local + seed) / 1.7) % 3 === 1 ? 'talk' : 'idle';
      const mouth = isSp && talking > 0.08 ? mouthShapeFor(talking, tt, seed) : undefined;
      const r = drawChar(c, ch, q.x, (waist ? GROUND + 48 : GROUND) + (Number(q.k.y) || 0), layout.scale * clamp(Number(q.k.size) || 1, 0.6, 1.5), { expr: q.k.expr, pose, talk: isSp ? talking : 0, mouth, blink, dir: q.dir, t: tt, walk: q.walk, nod: isSp, cel: village }); heads[ch.id] = r;
    });
    if (waist) { c.restore(); const wg = c.createLinearGradient(0, 800, 0, 916); wg.addColorStop(0, 'rgba(0,0,0,0)'); wg.addColorStop(1, 'rgba(0,0,0,0.38)'); c.fillStyle = wg; c.fillRect(-200, 800, WW + 400, 116); }
    c.restore();
    const toScreen = (x, y) => [(x - cr.x) * sx, (y - cr.y) * sy];
    const glow = spk && heads[spk.k.cid] ? toScreen(heads[spk.k.cid].headX, heads[spk.k.cid].headY) : null;
    drawLight(c, W, H, sc.light, tt, glow);
    // particles are drawn centrally in frame() for all scene types
    const txt = sceneSubText(sc);
    const h = spk && heads[spk.k.cid];
    const layers = capLayers(sc, !!h);
    if (!txt || !layers.any) return;
    const effMode = layers.bubble ? 'bubble' : layers.karaoke ? 'karaoke' : 'bottom';
    const subL = subtitleLayout(W, H, effMode, S.subSize || 1); const fs = subL.fontSize; c.font = `700 ${fs}px "${FONT}", sans-serif`; c.textBaseline = 'middle';
    if (layers.bubble && h) {
      const dark = P.model === 'horror'; const maxW = subL.bubbleMaxWidth; const pg = pageAt(txt, local, dur, c, maxW, 3); const lines = pg.lines; const lw = Math.max(...lines.map((l) => c.measureText(l).width)); const pad = 18 * u; const bw = lw + pad * 2; const bh = lines.length * fs * 1.35 + pad * 1.4;
      const [hx, hy] = toScreen(h.headX, h.top);
      const headBoxes = Object.values(heads).map((r) => { const [px, py] = toScreen(r.headX, r.top); return { x: px, top: py, r: Math.max(16 * u, (r.R || 62) * sx) }; });
      const placed = bubblePlacement({ W, H, u, bw, bh, hx, headTop: hy, headR: Math.max(16 * u, (h.R || 62) * sx), safe: subL.safe, heads: headBoxes });
      const bx = placed.bx; const by = placed.by;
      const pop = Math.max(0.4, back(clamp(local / 0.25, 0, 1))); c.save(); c.translate(hx, by + bh); c.scale(pop, pop); c.translate(-hx, -(by + bh));
      c.fillStyle = dark ? 'rgba(20,18,22,.92)' : '#fff'; c.strokeStyle = dark ? '#b11d2a' : '#1b1410'; c.lineWidth = 3.5 * u; c.beginPath(); c.roundRect(bx, by, bw, bh, 18 * u); c.fill(); c.stroke();
      if (placed.side === 'left' || placed.side === 'right') {
        const edgeX = placed.side === 'left' ? bx + bw : bx; const dirS = placed.side === 'left' ? 1 : -1;
        const ty = clamp(hy + 30 * u, by + 24 * u, by + bh - 24 * u);
        c.beginPath(); c.moveTo(edgeX, ty - 12 * u); c.lineTo(edgeX + dirS * 24 * u, ty); c.lineTo(edgeX, ty + 12 * u); c.fill(); c.stroke();
        c.fillRect(placed.side === 'left' ? edgeX - 6 * u : edgeX - 2 * u, ty - 10 * u, 8 * u, 20 * u);
      } else {
        const tx = clamp(hx, bx + 24 * u, bx + bw - 24 * u); const tailDir = placed.side === 'below' ? -1 : 1; const edgeY = placed.side === 'below' ? by : by + bh;
        c.beginPath(); c.moveTo(tx - 12 * u, edgeY - tailDir * 2); c.lineTo(clamp(hx, tx - 30 * u, tx + 30 * u), edgeY + tailDir * 24 * u); c.lineTo(tx + 12 * u, edgeY - tailDir * 2); c.fill(); c.stroke(); c.fillRect(tx - 10 * u, edgeY - tailDir * 6 * u - (tailDir < 0 ? 2 * u : 0), 20 * u, 8 * u);
      }
      c.fillStyle = dark ? '#f3f3f3' : '#1b1410'; c.textAlign = 'center'; lines.forEach((l, i) => c.fillText(l, bx + bw / 2, by + pad * 0.7 + fs * 0.68 + i * fs * 1.35)); c.restore();
    } else if (layers.karaoke) {
      drawKaraoke(c, W, H, txt, local, dur, u);
    } else {
      const pg = pageAt(txt, local, dur, c, subL.maxWidth, 2); c.textAlign = 'center'; const base = H - subL.bottomLift - (pg.lines.length - 1) * fs * 1.3;
      pg.lines.forEach((l, i) => { const y = base + i * fs * 1.3; c.lineWidth = 7 * u; c.strokeStyle = 'rgba(0,0,0,.9)'; c.lineJoin = 'round'; c.strokeText(l, W / 2, y); c.fillStyle = spk ? '#ffe066' : P.model === 'horror' ? '#f1e6e6' : '#ffffff'; c.fillText(l, W / 2, y); });
    }
  }

  // Karaoke word-highlight captions. Timing is linear across the scene
  // (equal slice per word — no TTS word-boundary data in this round).
  // গ্রামের গল্প style: bold white, black outline, current word in a
  // pink box with a white dashed border, done words stay white, on a
  // dark backing pill in the lower third. Other models keep the solid
  // red box + yellow done-words.
  function drawKaraoke(c, W, H, txt, local, dur, u) {
    const S = P.settings; const village = P.model === 'village';
    const subL = subtitleLayout(W, H, 'karaoke', S.subSize || 1); const kfs = subL.karaokeFontSize;
    c.font = `800 ${kfs}px "${FONT}", sans-serif`; c.textBaseline = 'middle';
    const pg = pageAt(txt, local, dur, c, subL.maxWidth, 2);
    const prog = clamp((local / dur - pg.a) / Math.max(0.01, pg.b - pg.a), 0, 1);
    const words = pg.lines.join(' ').split(/\s+/); const weights = words.map((w) => Math.max(2, [...w].length + 1)); const wTotal = weights.reduce((a, b) => a + b, 0) || 1; let wAcc = 0; let cur = words.length - 1; for (let wi2 = 0; wi2 < words.length; wi2 += 1) { wAcc += weights[wi2] / wTotal; if (prog < wAcc) { cur = wi2; break; } }
    let wi = 0; const baseY = H - subL.bottomLift - (pg.lines.length - 1) * kfs * 1.25;
    if (village) {
      const lw = Math.max(...pg.lines.map((ln) => c.measureText(ln).width));
      const bw = Math.min(W - subL.safe, lw + 56 * u); const bh = pg.lines.length * kfs * 1.25 + 30 * u;
      c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.roundRect(W / 2 - bw / 2, baseY - kfs * 0.72, bw, bh, 22 * u); c.fill();
    }
    pg.lines.forEach((ln, li) => { const ws = ln.split(/\s+/); const widths = ws.map((w) => c.measureText(`${w} `).width); const tw = widths.reduce((a, b) => a + b, 0); let x = W / 2 - tw / 2; const y = baseY + li * kfs * 1.25; c.textAlign = 'left';
      ws.forEach((w, k) => { const on = wi === cur; const done = wi < cur; c.lineWidth = 9 * u; c.strokeStyle = '#000'; c.lineJoin = 'round';
        if (on) { const bx = x - 6 * u; const by = y - kfs * 0.68; const bw2 = widths[k] - c.measureText(' ').width + 12 * u; const bh2 = kfs * 1.32;
          c.fillStyle = village ? '#e91e63' : '#e02a2a'; c.beginPath(); c.roundRect(bx, by, bw2, bh2, 8 * u); c.fill();
          if (village) { c.strokeStyle = '#ffffff'; c.lineWidth = 3 * u; c.setLineDash([7 * u, 5 * u]); c.beginPath(); c.roundRect(bx, by, bw2, bh2, 8 * u); c.stroke(); c.setLineDash([]); c.lineWidth = 9 * u; c.strokeStyle = '#000'; } }
        c.strokeText(w, x, y); c.fillStyle = on ? '#ffffff' : done && !village ? '#ffe14d' : '#ffffff'; c.fillText(w, x, y); x += widths[k]; wi += 1; }); });
  }

  // Red পর্ব badge (top-right) + series pill (top-left), গ্রামের গল্প only.
  function drawEpisodeBadge(c, W, H, u) {
    const ep = Math.max(1, Math.round(P.settings.episode) || 1);
    const fs = 32 * u; c.font = `800 ${fs}px "${FONT}", sans-serif`; c.textBaseline = 'middle';
    const label = P.story.lang === 'en' ? `Episode ${ep}` : `পর্ব ${bnNum(ep)}`;
    const sLabel0 = P.story.lang === 'en' ? 'Village Story' : 'গ্রামের গল্প';
    if (c.measureText(label).width + c.measureText(sLabel0).width + 124 * u > W) { const nfs = Math.max(18 * u, fs * (W - 60 * u) / (c.measureText(label).width + c.measureText(sLabel0).width + 124 * u)); c.font = `800 ${nfs}px "${FONT}", sans-serif`; }
    const tw = c.measureText(label).width;
    const bw = tw + 44 * u; const bh = fs * 1.55; const bx = W - bw - 20 * u; const by = 20 * u;
    c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8 * u; c.shadowOffsetY = 3 * u;
    c.fillStyle = '#d6202a'; c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.fill(); c.restore();
    c.strokeStyle = '#ffffff'; c.lineWidth = 3.5 * u; c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.stroke();
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.fillText(label, bx + bw / 2, by + bh / 2 + 2 * u);
    const sLabel = P.story.lang === 'en' ? 'Village Story' : 'গ্রামের গল্প'; const sw = c.measureText(sLabel).width + 40 * u;
    c.fillStyle = 'rgba(10,61,44,.92)'; c.beginPath(); c.roundRect(20 * u, by, sw, bh, bh / 2); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(20 * u, by, sw, bh, bh / 2); c.stroke();
    c.fillStyle = '#ffd400'; c.fillText(sLabel, 20 * u + sw / 2, by + bh / 2 + 2 * u);
  }

  // Phone chat overlay scene (গ্রামের গল্প): big phone in hand over a
  // blurred background, group or single chat, speaker-labelled bubbles
  // appearing one by one in sync with the narration line.
  function drawChat(c, W, H, sc, idx, local, dur, u, tt) {
    const night = ['night', 'lantern', 'horror'].includes(sc.light);
    const img = bgImgSoft(sc.bg, night && isOutdoor(sc.bg), sc.light === 'evening', sc.bgColor);
    const cr2 = titleBgRect(img.width, img.height, W * 1.04, H * 1.04);
    c.imageSmoothingEnabled = true;
    c.drawImage(img, cr2.x - W * 0.02, cr2.y - H * 0.02, cr2.w, cr2.h);
    c.fillStyle = 'rgba(0,0,0,.30)'; c.fillRect(0, 0, W, H);
    drawLight(c, W, H, sc.light, tt, null);
    const chat = sc.chat || { kind: 'group', title: '', members: '', messages: [] };
    const msgs = (chat.messages || []).filter((m) => m && m.text);
    const portrait = W < H;
    const ph = portrait ? H * 0.68 : H * 0.86; const pw = portrait ? W * 0.84 : ph * 0.52;
    const px = (W - pw) / 2; const py = portrait ? H * 0.045 : H * 0.03;
    const skin = (sc.cast[0] && charById(sc.cast[0].cid) && charById(sc.cast[0].cid).skin) || '#c98e5f';
    // fingers gripping the left edge + thumb on the right (phone in hand)
    c.save();
    for (let i = 0; i < 4; i += 1) {
      const fy = py + ph * (0.30 + i * 0.155);
      c.fillStyle = skin; c.strokeStyle = '#2a1d14'; c.lineWidth = 4 * u;
      c.beginPath(); c.roundRect(px - 52 * u, fy, 92 * u, 52 * u, 26 * u); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,235,220,.75)'; c.beginPath(); c.ellipse(px - 28 * u, fy + 26 * u, 15 * u, 11 * u, 0, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = skin; c.strokeStyle = '#2a1d14'; c.lineWidth = 4 * u;
    c.beginPath(); c.roundRect(px + pw - 34 * u, py + ph * 0.42, 66 * u, ph * 0.30, 32 * u); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,235,220,.75)'; c.beginPath(); c.ellipse(px + pw - 4 * u, py + ph * 0.50, 14 * u, 20 * u, 0, 0, Math.PI * 2); c.fill();
    c.restore();
    // phone body + screen
    c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 24 * u; c.shadowOffsetY = 8 * u;
    c.fillStyle = '#14181d'; c.beginPath(); c.roundRect(px, py, pw, ph, 44 * u); c.fill(); c.restore();
    const sx = px + 12 * u; const sy = py + 12 * u; const sw = pw - 24 * u; const sh = ph - 24 * u;
    c.save(); c.beginPath(); c.roundRect(sx, sy, sw, sh, 34 * u); c.clip();
    c.fillStyle = '#ece5dd'; c.fillRect(sx, sy, sw, sh);
    c.fillStyle = 'rgba(120,100,80,.10)';
    for (let gx = 0; gx < 8; gx += 1) for (let gy = 0; gy < 14; gy += 1) { c.beginPath(); c.arc(sx + 30 * u + gx * (sw / 7.4), sy + 130 * u + gy * (sh / 13.5), 3 * u, 0, Math.PI * 2); c.fill(); }
    // header
    const hh = 104 * u;
    c.fillStyle = '#075e54'; c.fillRect(sx, sy, sw, hh);
    const title = chat.title || (chat.kind === 'single' ? 'আব্বা' : 'পরিবার');
    c.fillStyle = '#f0b43c'; c.beginPath(); c.arc(sx + 56 * u, sy + hh / 2, 36 * u, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 3 * u; c.stroke();
    c.fillStyle = '#5a3a10'; c.font = `800 ${38 * u}px "${FONT}", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(graphemeSlice(title, 1), sx + 56 * u, sy + hh / 2 + 2 * u);
    c.textAlign = 'left'; c.fillStyle = '#ffffff'; c.font = `800 ${36 * u}px "${FONT}", sans-serif`;
    c.fillText(fitTextToWidth(title, sw - 190 * u, (x) => c.measureText(x).width), sx + 108 * u, sy + hh / 2 - 20 * u);
    c.fillStyle = 'rgba(255,255,255,.82)'; c.font = `600 ${26 * u}px "${FONT}", sans-serif`;
    c.fillText(fitTextToWidth(chat.members || (chat.kind === 'single' ? 'অনলাইন' : ''), sw - 190 * u, (x) => c.measureText(x).width), sx + 108 * u, sy + hh / 2 + 24 * u);
    c.fillStyle = '#ffffff';
    [-1, 0, 1].forEach((i) => { c.beginPath(); c.arc(sx + sw - 34 * u, sy + hh / 2 + i * 22 * u, 5.5 * u, 0, Math.PI * 2); c.fill(); });
    // messages, one by one with the narration; when they no longer fit,
    // the window scrolls so the newest bubble is always above the input
    // bar instead of overflowing under it (B-14).
    const labelCols = ['#d32f2f', '#7b1fa2', '#1565c0', '#ef6c00', '#00838f'];
    const colOf = (name) => labelCols[[...String(name || '')].reduce((a, ch) => a + ch.charCodeAt(0), 0) % labelCols.length];
    const n = msgs.length;
    const visible = n ? clamp(Math.floor((local / Math.max(0.1, dur * 0.7)) * n) + 1, 1, n) : 0; // all messages shown by 70%, last one readable
    const mfs = 31 * u;
    const showName = chat.kind !== 'single';
    const measured = msgs.slice(0, visible).map((m, i) => {
      c.font = `600 ${mfs}px "${FONT}", sans-serif`;
      let lines = wrap(c, m.text, sw * 0.62);
      if (lines.length > 6) lines = [...lines.slice(0, 6), '…'];
      const lw = Math.max(...lines.map((l) => c.measureText(l).width));
      const bw = Math.min(sw * 0.80, Math.max(lw, showName ? c.measureText(m.name || '').width : 0) + 36 * u);
      const bh = (showName ? 34 * u : 12 * u) + lines.length * mfs * 1.28 + 14 * u;
      return { m, i, lines, bw, bh };
    });
    const availH = (sy + sh - 76 * u) - (sy + hh + 20 * u) - 12 * u;
    let winStart = measured.length;
    let usedH = 0;
    while (winStart > 0 && usedH + measured[winStart - 1].bh + 16 * u <= availH) { winStart -= 1; usedH += measured[winStart].bh + 16 * u; }
    if (winStart === measured.length && measured.length) winStart = measured.length - 1;
    let my = sy + hh + 20 * u;
    measured.slice(winStart).forEach(({ m, i, lines, bw, bh }) => {
      const bx = m.mine ? sx + sw - bw - 18 * u : sx + 18 * u;
      const isNew = i === visible - 1;
      const pop = isNew ? Math.max(0.4, back(clamp((local - (i * dur * 0.7) / Math.max(1, n)) / 0.28, 0, 1))) : 1; // pop starts when the bubble becomes visible (C2)
      c.save(); c.translate(bx + bw / 2, my + bh / 2); c.scale(Math.max(0.01, pop), Math.max(0.01, pop)); c.translate(-(bx + bw / 2), -(my + bh / 2));
      c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = 6 * u; c.shadowOffsetY = 2 * u;
      c.fillStyle = m.mine ? '#dcf8c6' : '#ffffff';
      c.beginPath(); c.roundRect(bx, my, bw, bh, 16 * u); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
      if (showName) {
        c.fillStyle = m.mine ? '#128c7e' : colOf(m.name); c.font = `800 ${25 * u}px "${FONT}", sans-serif`; c.textAlign = 'left';
        c.fillText(m.mine ? 'আমি' : (m.name || ''), bx + 18 * u, my + 24 * u);
        c.fillStyle = 'rgba(0,0,0,.42)'; c.font = `600 ${21 * u}px "${FONT}", sans-serif`; c.textAlign = 'right';
        c.fillText(chatClock(i), bx + bw - 16 * u, my + 24 * u);
      }
      c.fillStyle = '#1b1410'; c.font = `600 ${mfs}px "${FONT}", sans-serif`; c.textAlign = 'left';
      lines.forEach((l, li) => c.fillText(l, bx + 18 * u, my + (showName ? 34 * u : 12 * u) + mfs * 0.62 + li * mfs * 1.28));
      if (m.mine) { c.fillStyle = '#34b7f1'; c.font = `800 ${24 * u}px "${FONT}", sans-serif`; c.textAlign = 'right'; c.fillText('✓✓', bx + bw - 16 * u, my + bh - 18 * u); }
      c.restore();
      my += bh + 16 * u;
    });
    // input bar
    const iy = sy + sh - 76 * u;
    c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(sx + 16 * u, iy, sw - 104 * u, 58 * u, 29 * u); c.fill();
    c.fillStyle = 'rgba(0,0,0,.42)'; c.font = `600 ${27 * u}px "${FONT}", sans-serif`; c.textAlign = 'left';
    c.fillText('বার্তা লিখুন…', sx + 40 * u, iy + 31 * u);
    c.fillStyle = '#25d366'; c.beginPath(); c.arc(sx + sw - 52 * u, iy + 29 * u, 29 * u, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath();
    c.moveTo(sx + sw - 62 * u, iy + 14 * u); c.lineTo(sx + sw - 38 * u, iy + 29 * u); c.lineTo(sx + sw - 62 * u, iy + 44 * u); c.closePath(); c.fill();
    c.restore();
    const txt = sceneSubText(sc);
    const layers = capLayers(sc);
    if (txt && layers.karaoke) drawKaraoke(c, W, H, txt, local, dur, u);
    else if (txt && layers.bottom) drawBottomCaption(c, W, H, txt, local, dur, u);
  }

  // Plain bottom subtitles (shared: story fallback, chat with karaoke
  // off, info scenes). Respects the Subtitles switch via capLayers().
  function drawBottomCaption(c, W, H, txt, local, dur, u, fill) {
    const S = P.settings;
    const subL = subtitleLayout(W, H, 'bottom', S.subSize || 1);
    const fs = subL.fontSize; c.font = `700 ${fs}px "${FONT}", sans-serif`; c.textBaseline = 'middle'; c.textAlign = 'center';
    const pg = pageAt(txt, local, Math.max(0.1, dur), c, subL.maxWidth, 2);
    const base = H - subL.bottomLift - (pg.lines.length - 1) * fs * 1.3;
    pg.lines.forEach((l, i) => { const y = base + i * fs * 1.3; c.lineWidth = 7 * u; c.strokeStyle = 'rgba(0,0,0,.9)'; c.lineJoin = 'round'; c.strokeText(l, W / 2, y); c.fillStyle = fill || '#ffffff'; c.fillText(l, W / 2, y); });
  }

  function bigText(c, txt, x, y, fs, fill, stroke, u, font = `"Baloo Da 2", "${FONT}"`) { c.font = `800 ${fs}px ${font}, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = fs * 0.16; c.strokeStyle = stroke; c.strokeText(txt, x, y); c.fillStyle = fill; c.fillText(txt, x, y); }
  // Wrap + shrink + grapheme-ellipsise big display text to a width
  // and line budget (C10: outro/title text used to run off-frame or
  // lose its ending silently).
  function fittedBigLines(c, txt, maxW, baseFs, minFs, font, maxLines = 2) {
    let fs = baseFs; c.font = `800 ${fs}px ${font}, sans-serif`;
    let lines = wrap(c, String(txt || ''), maxW);
    while (lines.length && (lines.length > maxLines || Math.max(...lines.map((l) => c.measureText(l).width)) > maxW) && fs > minFs) {
      fs = Math.max(minFs, fs - 2); c.font = `800 ${fs}px ${font}, sans-serif`; lines = wrap(c, String(txt || ''), maxW);
    }
    if (lines.length > maxLines) {
      const last = fitTextToWidth(lines.slice(maxLines - 1).join(' '), maxW, (x) => c.measureText(x).width);
      lines = [...lines.slice(0, maxLines - 1), last];
    }
    return { lines, fs };
  }
  function drawFittedBigText(c, txt, cx, y, baseFs, maxW, fill, stroke, u, font = `"${FONT}"`, maxLines = 2) {
    const { lines, fs } = fittedBigLines(c, txt, maxW, baseFs, Math.max(16 * u, baseFs * 0.45), font, maxLines);
    lines.forEach((l, i) => bigText(c, l, cx, y + (i - (lines.length - 1) / 2) * fs * 1.18, fs, fill, stroke, u, font));
    return lines.length * fs * 1.18;
  }
  function drawTitle(c, W, H, sc, local, u, idx) {
    const nxt = vis().slice(idx + 1).find((s) => s.type === 'story');
    const bgId = sc.bg || (nxt ? nxt.bg : 'yard');
    const night = P.model === 'horror' || ['night', 'lantern', 'horror'].includes(sc.light);
    c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; const tImg = bgImgSoft(bgId, night && isOutdoor(bgId), sc.light === 'evening', sc.bgColor); const tr2 = titleBgRect(tImg.width, tImg.height, W, H); c.drawImage(tImg, tr2.x, tr2.y, tr2.w, tr2.h); c.restore();
    drawLight(c, W, H, sc.light, local, null);
    c.fillStyle = P.model === 'horror' ? 'rgba(10,0,0,.72)' : 'rgba(0,0,0,.45)'; c.fillRect(0, 0, W, H);
    const tl = titleLayout(W, H, local); const p = tl.scale; const title = sc.text || P.story.title || 'গল্প';
    let fs = tl.baseFs; c.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`;
    let tLines = wrap(c, title, W * 0.88);
    while ((tLines.length > 3 || Math.max(...tLines.map((l) => c.measureText(l).width)) > W * 0.9) && fs > 24 * u) { fs = Math.max(24 * u, fs - 4 * u); c.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`; tLines = wrap(c, title, W * 0.88); }
    if (tLines.length > 3) tLines = [...tLines.slice(0, 2), fitTextToWidth(tLines.slice(2).join(' '), W * 0.88, (x) => c.measureText(x).width)];
    const lineY = (i) => (i - (tLines.length - 1) / 2) * fs * 1.12;
    c.save(); c.translate(tl.cx, tl.cy); c.scale(p, p);
    if (P.model === 'explainer') { c.save(); c.rotate(local * 0.2); c.fillStyle = 'rgba(255,214,0,.18)'; for (let i = 0; i < 16; i += 1) { c.rotate(Math.PI / 8); c.beginPath(); c.moveTo(0, 0); c.lineTo(W, -60 * u); c.lineTo(W, 60 * u); c.fill(); } c.restore(); const tw = Math.max(...tLines.map((l) => c.measureText(l).width)) + 80 * u; const th = fs * 1.12 * tLines.length + fs * 0.5; c.fillStyle = '#d6202a'; c.beginPath(); c.roundRect(-tw / 2, -th / 2, tw, th, 18 * u); c.fill(); tLines.forEach((l, i) => bigText(c, l, 0, lineY(i) + 4 * u, fs, '#ffffff', '#000', u)); }
    else if (P.model === 'horror') { const j = local < 1.5 ? Math.sin(local * 40) * 3 * u : 0; c.shadowColor = '#ff0000'; c.shadowBlur = 30 * u; tLines.forEach((l, i) => bigText(c, l, j, lineY(i), fs, '#e8e2dc', '#5a0008', u)); c.shadowBlur = 0; c.fillStyle = '#9e0b12'; for (let i = 0; i < 6; i += 1) { const dx = (i - 2.5) * fs * 0.6; const len = clamp(local - 0.5 - i * 0.1, 0, 1) * 60 * u; const dy = lineY(tLines.length - 1) + fs * 0.4; c.fillRect(dx, dy, 6 * u, len); c.beginPath(); c.arc(dx + 3 * u, dy + len, 5 * u, 0, Math.PI * 2); c.fill(); } }
    else if (P.model === 'village') { tLines.forEach((l, i) => { bigText(c, l, 3 * u, lineY(i) + 4 * u, fs, '#d6202a', '#000', u); bigText(c, l, 0, lineY(i), fs, '#ffd400', '#000', u); }); }
    else tLines.forEach((l, i) => bigText(c, l, 0, lineY(i), fs, '#ffd400', '#000', u));
    c.restore();
    const sub = sc.emotion || P.story.hook || ''; if (sub) { const a = clamp((local - 0.6) / 0.5, 0, 1); c.globalAlpha = a; c.font = `700 ${tl.subFs}px "${FONT}", sans-serif`; drawFittedBigText(c, sub, tl.cx, tl.subY, tl.subFs, W * 0.84, '#ffffff', 'rgba(0,0,0,.8)', u, `"${FONT}"`, 2); c.globalAlpha = 1; }
  }
  function drawOutro(c, W, H, sc, local, u, tt) {
    const g = c.createLinearGradient(0, 0, 0, H); const pal = { family: ['#2d4b3a', '#13251c'], village: ['#14532d', '#052e16'], horror: ['#2a0a0d', '#0a0204'], explainer: ['#1f4a55', '#0f2a31'] }[P.model] || ['#2d4b3a', '#13251c']; g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    drawParticles(c, W, H, P.model === 'horror' ? 'fog' : 'sparkle', tt, u);
    // V1: text and character in disjoint bands (outroLayout) — the
    // subscribe plate / channel name can no longer sit on the face.
    const ol = outroLayout(W, H);
    const main = P.chars.find((ch) => !ch.ghost) || P.chars[0];
    if (main) { c.save(); drawChar(c, main, ol.charX, ol.charGround, ol.charScale, { expr: 'happy', pose: 'wave', t: tt, dir: 1, cel: P.model === 'village' }); c.restore(); }
    const cx = ol.textCx; const p = Math.max(0.35, back(clamp(local / 0.5, 0, 1)));
    c.save(); c.translate(cx, ol.mainY); c.scale(p, p);
    drawFittedBigText(c, sc.text && sc.text.trim() ? sc.text.trim() : 'গল্পটা ভালো লাগলে', 0, 0, 52 * u, ol.textMaxW / p, '#ffffff', '#000', u, `"${FONT}"`, 1);
    c.restore();
    const bp = Math.max(0.35, back(clamp((local - 0.4) / 0.5, 0, 1))); const pulse = 1 + Math.sin(tt * 6) * 0.04;
    c.save(); c.translate(cx, ol.buttonY); c.scale(bp * pulse, bp * pulse); c.fillStyle = '#e0141b'; c.beginPath(); c.roundRect(-ol.buttonHalfW, -48 * u, ol.buttonHalfW * 2, 96 * u, 18 * u); c.fill();
    drawFittedBigText(c, 'সাবস্ক্রাইব করুন', 0, 2 * u, 44 * u, ol.buttonHalfW * 2 - 28 * u, '#ffffff', 'rgba(0,0,0,.3)', u, `"${FONT}"`, 1);
    c.restore();
    const bell = clamp((local - 0.9) / 0.4, 0, 1); if (bell > 0) { c.save(); c.translate(ol.bellX, ol.buttonY); c.rotate(Math.sin(tt * 12) * 0.25 * bell); c.scale(bell, bell); c.fillStyle = '#ffd34d'; c.strokeStyle = '#000'; c.lineWidth = 4 * u; c.beginPath(); c.moveTo(-24 * u, 18 * u); c.quadraticCurveTo(-24 * u, -30 * u, 0, -30 * u); c.quadraticCurveTo(24 * u, -30 * u, 24 * u, 18 * u); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(0, 24 * u, 7 * u, 0, Math.PI * 2); c.fill(); c.stroke(); c.restore(); }
    const ch = P.settings.channel; if (ch) { c.globalAlpha = clamp((local - 0.8) / 0.5, 0, 1); drawFittedBigText(c, ch, cx, ol.channelY, 36 * u, ol.textMaxW, '#ffd400', '#000', u, `"${FONT}"`, 1); c.globalAlpha = 1; }
    if (sc.emotion && sc.emotion.trim()) { c.globalAlpha = clamp((local - 1) / 0.5, 0, 1); drawFittedBigText(c, sc.emotion.trim(), cx, ol.emotionY, 30 * u, ol.textMaxW, '#ffffff', 'rgba(0,0,0,.8)', u, `"${FONT}"`, 1); c.globalAlpha = 1; }
  }
  function drawInfo(c, W, H, sc, local, u) {
    const pal = P.model === 'horror' ? ['#4a2a2e', '#1a0c0e'] : P.model === 'explainer' ? ['#2f8f7f', '#123f48'] : P.model === 'village' ? ['#2f7a5c', '#123f2e'] : ['#5f8f86', '#1f4a55'];
    const g = c.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.7); g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = '#5a4630'; c.fillRect(0, H * 0.8, W, H * 0.2); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, H * 0.8, W, 6 * u);
    const inf = sc.info || {}; const lines = String(inf.lines || '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((l) => l[0]);
    const tp = Math.max(0.35, back(clamp(local / 0.45, 0, 1))); c.textAlign = 'center'; c.textBaseline = 'middle';
    if (inf.title) { let ifs = 44 * u; c.font = `800 ${ifs}px "${FONT}", sans-serif`; while (c.measureText(inf.title).width > W * 0.84 && ifs > 20 * u) { ifs -= 2 * u; c.font = `800 ${ifs}px "${FONT}", sans-serif`; } const tw = Math.min(W * 0.92, c.measureText(inf.title).width + 60 * u); c.save(); c.translate(W / 2, H * 0.14); c.scale(tp, tp); c.fillStyle = '#f08a6a'; c.strokeStyle = '#1b1410'; c.lineWidth = 4 * u; c.beginPath(); c.roundRect(-tw / 2, -36 * u, tw, 72 * u, 36 * u); c.fill(); c.stroke(); c.fillStyle = '#1b1410'; c.fillText(inf.title, 0, 3 * u); c.restore(); }
    const L = inf.layout || 'icons'; const gap = Math.min(0.6, Math.max(0.2, (Math.max(1, sc.end - sc.start) - 1.2) / Math.max(1, lines.length)));
    const appear = (i) => Math.max(0.3, back(clamp((local - 0.35 - i * gap) / 0.4, 0, 1)));
    const bn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
    const fit = (txt, maxW) => fitTextToWidth(txt, maxW, (x) => c.measureText(x).width);
    if (L === 'icons') { const n = lines.length; const perRow = W < H ? 2 : Math.min(n, 4); const rows = Math.ceil(n / perRow); const cellW = Math.min(W / (perRow + 0.4), 330 * u); lines.forEach((l, i) => { const r = Math.floor(i / perRow); const cIn = i % perRow; const rowN = Math.min(perRow, n - r * perRow); const x = W / 2 + (cIn - (rowN - 1) / 2) * cellW; const y = rows > 1 ? H * 0.3 + r * Math.min(H * 0.26, (H * 0.52) / Math.max(1, rows - 1)) : H * 0.46; const a = appear(i); if (a <= 0) return; c.save(); c.globalAlpha = clamp(a, 0, 1); c.translate(x, y + Math.sin(local * 2 + i) * 4 * u); c.scale(a, a); drawIcon(c, ICONS.includes(l[0]) ? l[0] : 'question', 0, 0, 120 * u); c.fillStyle = '#d23b3f'; c.beginPath(); c.arc(0, 92 * u, 20 * u, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.font = `800 ${22 * u}px "${FONT}", sans-serif`; c.fillText(bn(i + 1), 0, 93 * u); if (l[1]) { c.font = `700 ${28 * u}px "${FONT}", sans-serif`; c.lineWidth = 6 * u; c.strokeStyle = 'rgba(0,0,0,.55)'; const lab = fit(l[1], cellW * 0.94); c.strokeText(lab, 0, 140 * u); c.fillStyle = '#fff'; c.fillText(lab, 0, 140 * u); } c.restore(); }); }
    if (L === 'bullets' || L === 'table') { const top = H * 0.27; const rowH = Math.min(78 * u, (H * 0.48) / Math.max(1, lines.length)); const boxW = Math.min(W * 0.84, 980 * u); lines.forEach((l, i) => { const a = clamp(appear(i), 0, 1); if (a <= 0) return; const y = top + i * rowH; const isTotal = L === 'table' && i === lines.length - 1 && /মোট|total/i.test(l[0]); c.save(); c.globalAlpha = a; c.translate((1 - a) * -40 * u, 0); c.fillStyle = isTotal ? '#ffe066' : 'rgba(255,255,255,.92)'; c.strokeStyle = '#1b1410'; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(W / 2 - boxW / 2, y, boxW, rowH * 0.82, 14 * u); c.fill(); c.stroke(); c.fillStyle = '#1b1410'; c.font = `700 ${Math.min(32 * u, rowH * 0.42)}px "${FONT}", sans-serif`; c.textAlign = 'left'; if (L === 'bullets') { drawIcon(c, 'check', W / 2 - boxW / 2 + 36 * u, y + rowH * 0.41, rowH * 0.55); c.fillText(fit(l[0], boxW - 110 * u), W / 2 - boxW / 2 + 72 * u, y + rowH * 0.43); } else { c.fillText(fit(l[0], boxW * 0.62), W / 2 - boxW / 2 + 24 * u, y + rowH * 0.43); c.textAlign = 'right'; c.fillText(fit(l[1] || '', boxW * 0.3), W / 2 + boxW / 2 - 24 * u, y + rowH * 0.43); } c.restore(); }); }
    if (L === 'counter') { const l = lines[0] || ['100000', '']; const target = parseInfoNumber(l[0]) || 0; const p = ease(clamp((local - 0.4) / 1.6, 0, 1)); const v = Math.round(target * p).toLocaleString('bn-BD'); let cfs = 120 * u; c.font = `800 ${cfs}px "${FONT}", sans-serif`; const txt = `${l[2] || ''}${v}`; while (c.measureText(txt).width > W * 0.72 && cfs > 36 * u) { cfs -= 6 * u; c.font = `800 ${cfs}px "${FONT}", sans-serif`; } c.lineWidth = 10 * u; c.strokeStyle = '#1b1410'; c.strokeText(txt, W / 2, H * 0.45); c.fillStyle = '#ffe066'; c.fillText(txt, W / 2, H * 0.45); if (l[1]) { c.font = `700 ${40 * u}px "${FONT}", sans-serif`; c.fillStyle = '#fff'; c.fillText(fit(l[1], W * 0.84), W / 2, H * 0.62); } drawIcon(c, 'coin', W / 2 - Math.min(W * 0.36, 520 * u), H * 0.45 + Math.sin(local * 3) * 6 * u, 110 * u); }
    if (L === 'compare') { const num = (s) => parseInfoNumber(s) || 0; const vals = lines.map((l) => num(l[1])); const max = Math.max(1, ...vals.map((v) => Math.abs(v))); const n = lines.length; const bwid = Math.min(180 * u, (W * 0.7) / Math.max(1, n)); const baseY = H * 0.76; const maxH = H * 0.42; lines.forEach((l, i) => { const a = clamp(appear(i), 0, 1); const x = W / 2 + (i - (n - 1) / 2) * Math.min(bwid * 1.5, (W * 0.84) / Math.max(1, n)); const hh = maxH * (Math.abs(vals[i]) / max) * a; c.fillStyle = ['#ffd34d', '#7cc576', '#f08a6a', '#6fa8dc', '#c27bd8'][i % 5]; c.strokeStyle = '#1b1410'; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(x - bwid / 2, baseY - hh, bwid, hh, 10 * u); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.font = `800 ${30 * u}px "${FONT}", sans-serif`; if (a > 0.5) c.fillText(l[1] || '', x, baseY - hh - 26 * u); c.font = `700 ${26 * u}px "${FONT}", sans-serif`; c.fillText(fit(l[0], Math.min(bwid * 1.5, (W * 0.84) / Math.max(1, n))), x, baseY + 34 * u); }); }
    const txt = sceneSubText(sc); if (txt && capLayers(sc).bottom) drawBottomCaption(c, W, H, txt, local, sc.end - sc.start, u);
  }

  // ── preview ──
  // Crisp preview: CSS box fits the card (explicit width AND height, so
  // no max-height distortion/clipping) and the backing store is sized
  // at devicePixelRatio via previewBox() — the old fixed 960×540 /
  // 360×640 canvas was upscaled (blurry) on wide/high-DPI screens.
  // frame() is shared with export, so character/title/weather render
  // identically in both.
  function sizePreview() {
    const card = pv.parentElement;
    const availW = Math.max(80, (card ? card.clientWidth : 640) - 20);
    const maxH = Math.max(160, Math.round((window.innerHeight || 800) * 0.7));
    const box = previewBox(aspect(), availW, maxH, window.devicePixelRatio || 1);
    if (pv.width !== box.w || pv.height !== box.h) { pv.width = box.w; pv.height = box.h; }
    pv.style.width = `${box.cssW}px`;
    pv.style.height = `${box.cssH}px`;
    pv.style.maxWidth = 'none';
    pv.style.maxHeight = 'none';
    pv.style.margin = '0 auto';
  }
  function draw() { sizePreview(); pc.imageSmoothingEnabled = true; pc.imageSmoothingQuality = 'high'; frame(pc, pv.width, pv.height, t); $('.tm').textContent = `${fmt(t)} / ${fmt(total())}`; if (!scrubActive && !scrubbing) $('.scrub').value = String(Math.round((t / total()) * 1000)); drawTimeline(); }
  const typeColor = (s) => (s.type === 'info' ? '#8fb9b0' : s.type === 'chat' ? '#128c7e' : s.type === 'title' ? '#d6a21e' : s.type === 'outro' ? '#d6202a' : { horror: '#5b6470', night: '#5468a0', lantern: '#c08a3e', evening: '#e7a06a', flashback: '#b59a6a' }[s.light] || '#7cb7e0');
  // Scrollable timeline: each scene keeps a readable minimum width
  // (timelineLayout) and the track scrolls horizontally instead of
  // overlapping/truncating labels at 31 scenes. Two-line label:
  // "১২ · বক্তা" + dialogue snippet; full text in the tooltip.
  let tlCacheKey = '';
  function drawTimeline() {
    const tl = $('.tl'); const sc = vis();
    const cacheKey = `${tl.clientWidth}|${selScene}|${sc.map((x) => `${x.id}:${x.start.toFixed(2)}-${x.end.toFixed(2)}:${x.type}:${x.speaker}:${currentClip(x) ? 1 : clips.has(x.id) ? 2 : 0}:${graphemeSlice(stripName(x.text), 42)}`).join('|')}`;
    if (cacheKey === tlCacheKey && tl.querySelector('.tlPlay')) {
      const layout0 = timelineLayout(sc, tl.clientWidth || 600);
      tl.querySelector('.tlPlay').style.left = `${timelinePlayheadX(sc, layout0, t)}px`;
      return;
    }
    tlCacheKey = cacheKey;
    const layout = timelineLayout(sc, tl.clientWidth || 600);
    const keepScroll = tl.scrollLeft;
    const blocks = sc.map((s, i) => {
      const it = layout.items[i];
      const spk = charById(s.speaker);
      const head = `${bnNum(i + 1)} · ${s.type === 'story' || s.type === 'chat' ? (spk ? spk.name : 'ন্যারেটর') : (TYPES[s.type] || s.type)}`;
      const snippet = graphemeSlice(stripName(s.text).trim(), 42);
      const tip = `${i + 1}. ${TYPES[s.type] || s.type}${s.type === 'story' || s.type === 'chat' ? ` · ${spk ? spk.name : 'ন্যারেটর'}` : ''} — ${graphemeSlice(stripName(s.text), 160)}`;
      return `<div data-si="${i}" title="${U.esc(tip)}" style="position:absolute;top:4px;bottom:4px;left:${it.left}px;width:${Math.max(10, it.width - 2)}px;background:${typeColor(s)};border-radius:6px;${i === selScene ? 'outline:3px solid #111;outline-offset:-1px;' : ''}font-size:11px;line-height:1.35;color:#fff;overflow:hidden;padding:3px 6px;box-sizing:border-box"><div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${currentClip(s) ? '🔊 ' : clips.has(s.id) ? '↻ ' : ''}${U.esc(head)}</div><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.92">${U.esc(snippet)}</div></div>`;
    }).join('');
    const px = timelinePlayheadX(sc, layout, t);
    tl.innerHTML = `<div class="tlTrack" style="position:relative;height:100%;width:${layout.trackW}px;min-width:100%">${blocks}<div class="tlPlay" style="position:absolute;top:0;bottom:0;width:2px;background:#e11d48;left:${px}px;pointer-events:none"></div></div>`;
    tl.scrollLeft = keepScroll;
    if (selScene !== lastTlSel) {
      lastTlSel = selScene;
      const it = layout.items[selScene];
      if (it && (it.left < tl.scrollLeft || it.left + it.width > tl.scrollLeft + tl.clientWidth)) {
        tl.scrollLeft = Math.max(0, it.left - 24);
      }
    }
  }
  // Seek (audit C-3): while playing, seeking restarts the audio graph
  // at the new position — the old code only set `t`, and the rAF loop
  // immediately overwrote it from the running AudioContext (snap-back).
  function seekTo(newT, selectScene) {
    t = clamp(Number(newT) || 0, 0, total());
    if (selectScene) { const i = sceneAt(t); if (i !== selScene) { selScene = i; renderScenes(); } }
    if (playing) startAudio();
    draw();
  }
  $('.tl').addEventListener('click', (e) => { pendingDeleteId = null;
    const el = e.target.closest('[data-si]');
    const track = $('.tlTrack');
    if (el) {
      const i = +el.dataset.si; const sc = vis()[i];
      if (sc) {
        const r = el.getBoundingClientRect();
        const f = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
        selScene = i; renderScenes();
        seekTo(sc.start + f * Math.max(0.1, sc.end - sc.start), false);
        return;
      }
    } else if (track) {
      const r = track.getBoundingClientRect();
      seekTo(((e.clientX - r.left) / Math.max(1, r.width)) * total(), true);
      return;
    }
    if (playing) startAudio();
    draw();
  });
  $('.scrub').addEventListener('pointerdown', () => { scrubActive = true; });
  const scrubUp = () => { scrubActive = false; }; window.addEventListener('pointerup', scrubUp);
  $('.scrub').addEventListener('input', (e) => {
    // Scrubbing while playing (audit P-1): `scrubbing` stays true
    // until the settle timer fires — releasing the pointer (or using
    // keyboard arrows, which never set scrubActive) must not let the
    // rAF loop snap `t` back to the old AudioContext position.
    scrubbing = true;
    t = (+e.target.value / 1000) * total();
    const i = sceneAt(t); if (i !== selScene) { pendingDeleteId = null; selScene = i; renderScenes(); }
    draw();
    clearTimeout(seekTimer);
    seekTimer = setTimeout(() => { scrubbing = false; if (playing) startAudio(); draw(); }, 120);
  });
  function stopAudio() { if (liveAc) { liveAc.close(); liveAc = null; } liveMusicGain = null; }
  // Limiter + ducking (audit C-4): voice/music/SFX used to sum at unity
  // into one gain (thunder peaks at 1.2 → clipping). Everything now
  // feeds a DynamicsCompressor limiter; music ducks to duckFactor()
  // under voiced ranges; SFX sit slightly under voice.
  function makeMix(ac) {
    const mix = ac.createGain(); mix.gain.value = 0.9;
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 6; limiter.ratio.value = 12;
    limiter.attack.value = 0.003; limiter.release.value = 0.25;
    mix.connect(limiter); limiter.connect(ac.destination);
    const sfxGain = ac.createGain(); sfxGain.gain.value = 0.7; sfxGain.connect(mix);
    return { mix, sfxGain };
  }
  function voicedRanges() {
    if (voiceMode === 'upload' && voice) return [[0, voice.duration]];
    if (voiceMode === 'ai') {
      const ranges = vis().filter((sc) => currentClip(sc)).map((sc) => [sc.start, Math.min(sc.end, sc.start + clipEffDur(currentClip(sc)))]).sort((x, y) => x[0] - y[0]);
      return ranges.reduce((acc, r) => { const last = acc[acc.length - 1]; if (last && r[0] <= last[1] + 0.4) last[1] = Math.max(last[1], r[1]); else acc.push([...r]); return acc; }, []);
    }
    return [];
  }
  function scheduleDucking(ac, duckGain, from, offsetAt, until) {
    duckingEvents(voicedRanges(), from, until).forEach((e) => {
      if (e.ramp) duckGain.gain.linearRampToValueAtTime(e.value, offsetAt + e.at);
      else duckGain.gain.setValueAtTime(e.value, offsetAt + e.at);
    });
  }
  // Per-scene music level automation (audit-2 #2): preview schedules
  // the same steps export does, from the playhead to the end.
  function scheduleMusicGain(gainNode, from, offsetAt, until) {
    musicGainEvents(vis(), P.settings.musicVol, from, until).forEach((e) => {
      gainNode.gain.setValueAtTime(e.value, offsetAt + e.at);
    });
  }
  // Live slider edits: cancel future steps and reschedule from the
  // current playhead without restarting voice/SFX.
  function rescheduleLiveMusic() {
    if (!liveAc || !liveMusicGain || !playing) return;
    const now = liveAc.currentTime;
    const cur = clamp(now - t0, 0, total());
    liveMusicGain.gain.cancelScheduledValues(now);
    scheduleMusicGain(liveMusicGain, cur, now, total());
  }
  function scheduleVoice(ac, dest, from, offsetAt) {
    if (voiceMode === 'upload' && voice) { const src = ac.createBufferSource(); src.buffer = voice; src.connect(dest); src.start(offsetAt, Math.min(from, voice.duration)); }
    if (voiceMode === 'ai') vis().forEach((sc) => {
      const cl = currentClip(sc); if (!cl || sc.end <= from) return;
      const aud = clipAudible(cl);
      const into = Math.max(0, from - sc.start); // seconds into the audible part
      if (into >= aud.length) return;
      // B-04/A1: start at the audible start, stop at the earlier of
      // the audible end and the scene end — a clip longer than its
      // (manual/SRT) scene can never talk over the next line.
      const playDur = Math.min(aud.length - into, sc.end - Math.max(from, sc.start));
      if (playDur <= 0.01) return;
      const src = ac.createBufferSource(); src.buffer = cl.buf; src.connect(dest);
      src.start(offsetAt + Math.max(0, sc.start - from), aud.start + into, playDur);
    });
  }
  function scheduleSfx(ac, dest, from, until, offsetAt) {
    vis().forEach((sc) => {
      if (!sc.sfx || sc.sfx === 'none' || sc.end <= from || sc.start >= until) return;
      if (sc.sfx === 'rain' || sc.sfx === 'wind') {
        // Ambience overlapping the window (seek/range starting mid-scene
        // used to drop it entirely — audit C-13).
        const a = Math.max(sc.start, from); const b = Math.min(sc.end, until);
        if (b > a) playSfx(ac, dest, sc.sfx, offsetAt + (a - from), b - a, sc.sfxVol, a - sc.start);
      } else if (sc.end > from) { // mid-scene start keeps remaining knock beats (B-8)
        playSfx(ac, dest, sc.sfx, offsetAt + Math.max(0, sc.start - from), sc.end - sc.start, sc.sfxVol, Math.max(0, from - sc.start));
      }
    });
  }
  function startAudio() {
    stopAudio(); liveAc = new (window.AudioContext || window.webkitAudioContext)(); const ac = liveAc;
    // Autoplay policy: a context created after an await/gesture gap can
    // start suspended and freeze the playhead (audit C-26).
    if (ac.state === 'suspended' && ac.resume) ac.resume().catch(() => {});
    const { mix, sfxGain } = makeMix(ac);
    const now = ac.currentTime + 0.05;
    scheduleVoice(ac, mix, t, now);
    if (music) {
      const src = ac.createBufferSource(); src.buffer = music; src.loop = true;
      liveMusicGain = ac.createGain(); scheduleMusicGain(liveMusicGain, t, now, total());
      const duck = ac.createGain(); scheduleDucking(ac, duck, t, now, total());
      src.connect(liveMusicGain); liveMusicGain.connect(duck); duck.connect(mix);
      src.start(now, t % music.duration);
    }
    scheduleSfx(ac, sfxGain, t, total(), now);
    t0 = now - t;
  }
  const B = (a) => U.$(`[data-a="${a}"]`, root);
  function setPlaying(on) {
    playing = on;
    const btn = B('play'); if (btn) btn.textContent = on ? '❚❚ Pause (থামান)' : '▶ Play (চালান)';
    if (!on) { stopAudio(); cancelAnimationFrame(raf); }
  }
  // Project-change invalidation (audit §5/§8): previous project's
  // music/uploaded voice and the old "✓ Video ready" download box must
  // never leak into the next project.
  // Silent-export two-press confirmation (audit E-3): ANY project
  // change resets it — invalidateExport() is the central hook every
  // edit path already calls, so the reset lives here.
  function resetSilentOk() {
    const eb = root.querySelector('[data-a="export"]');
    if (eb && eb.dataset.silentOk) { delete eb.dataset.silentOk; if (!abort) eb.textContent = '● Export video (এক্সপোর্ট)'; }
  }
  function invalidateExport() {
    resetSilentOk();
    if (lastExport && lastExport.url) URL.revokeObjectURL(lastExport.url);
    lastExport = null;
    const box = root.querySelector('.exportDone'); if (box) { box.hidden = true; box.innerHTML = ''; }
  }
  const stopPlayback = () => { if (playing) setPlaying(false); };
  function clearProjectAudio(keepMusic) {
    // Project replacement (demo/blank/open/AI confirm all route here):
    // undo snapshots belong to the old project and must never
    // resurrect its scenes into the new one (audit D-1).
    undoStack.length = 0; pendingDeleteId = null;
    clips.clear(); voice = null; env = null; voiceMode = 'none'; resetNarratorPins();
    if (!keepMusic) music = null;
    if (playing) setPlaying(false);
    invalidateExport();
  }
  B('play').onclick = () => {
    stopDemoSample(); // B14: sample never overlaps preview
    if (playing) { setPlaying(false); draw(); return; }
    if (t >= total() - 0.05) t = 0;
    setPlaying(true); startAudio();
    const step = () => {
      if (!playing) return;
      if (!scrubActive && !scrubbing) t = liveAc ? Math.max(0, liveAc.currentTime - t0) : t + 1 / 60;
      if (t >= total()) { t = total(); setPlaying(false); draw(); return; }
      const i = sceneAt(t); if (i !== selScene) { selScene = i; const ae = document.activeElement; if (!(ae && root.contains(ae) && ae.closest('[data-p="scenes"]') && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) renderScenes(); } // B-18: never steal editor focus
      draw(); raf = requestAnimationFrame(step);
    };
    step();
  };
  const opt = (arr, v, labels) => arr.map((k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${labels ? labels[k] || k : k}</option>`).join('');
  const retimeAll = () => { let acc = 0; vis().forEach((s) => { const cl = currentClip(s); const manual = s.durManual && Number.isFinite(s.end - s.start) && s.end - s.start >= 0.05 ? s.end - s.start : null; const eff = cl ? clipEffDur(cl) : null; const base = estimateSceneSeconds(s, stripName, eff); const narr = cl ? eff + 0.3 : estimateLineSeconds(stripName(s.text)); const d = manual != null ? manual : adjustedSceneSeconds(s, base, narr); s.start = acc; s.end = acc + d; acc += d; }); };
  // Snapshot for delete / auto-arrange undo (scenes + chars + clips).
  const pushUndo = (label) => { undoStack.push({ label, scenes: JSON.parse(JSON.stringify(vis())), chars: JSON.parse(JSON.stringify(P.chars)), clips: [...clips.entries()], selScene, selChar, t, voiceMode, hadUpload: !!voice }); if (undoStack.length > 10) undoStack.shift(); };
  const doUndo = () => { const u2 = undoStack.pop(); if (!u2) return; pendingDeleteId = null; P.scenes = u2.scenes; P.chars = u2.chars; clips.clear(); u2.clips.forEach(([k, v]) => clips.set(k, v)); selScene = clamp(u2.selScene, 0, Math.max(0, vis().length - 1)); selChar = P.chars.some((c) => c.id === u2.selChar) ? u2.selChar : (P.chars[0] ? P.chars[0].id : selChar); t = clamp(Number(u2.t) || 0, 0, total()); voiceMode = u2.voiceMode === 'upload' && voice ? 'upload' : u2.voiceMode === 'ai' && clips.size ? 'ai' : u2.voiceMode === 'none' ? 'none' : clips.size ? 'ai' : 'none'; retimeAll(); invalidateExport(); renderChars(); renderScenes(); syncExport(); draw(); saveAutosave(true); st.textContent = `↩ Undone: ${u2.label} (ফিরিয়ে আনা হলো)`; };

  // ═══════════ ① MODEL ═══════════
  const mp = U.$('[data-p="model"]', root);
  const projectWorkSnapshot = () => { try { return JSON.stringify({ name: P.name, chars: P.chars, scenes: P.scenes, story: P.story }); } catch { return ''; } };
  const markClean = () => { projectWorkSnapshot(); }; // kept for call sites; replace-confirm no longer uses a clean snapshot
  // Confirm whenever the current project is non-empty (demo,
  // autosave-restored, edited, or with voice/music) — never rely on
  // the clean snapshot, which made demo->demo replace silently.
  const hasUserWork = () => projectNeedsReplaceConfirm(P) || clips.size > 0 || !!music || !!voice;
  // Two-step replace confirm for script/SRT (audit-2 #3; project-open
  // uses the modal below, audit S-1): first
  // attempt arms and warns, repeating the same action confirms.
  // Changing the content/file re-arms. Demo/blank keep their modal.
  let armedReplaceKey = null;
  const confirmReplaceArmed = (key, label) => {
    if (!hasUserWork()) { armedReplaceKey = null; return true; }
    if (armedReplaceKey === key) { armedReplaceKey = null; return true; }
    armedReplaceKey = key;
    st.textContent = `⚠ ${label} will replace your current scenes. Press the same button again to confirm, or save (.json) first. (বর্তমান দৃশ্য বদলে যাবে — আবার চাপুন নিশ্চিত করতে)`;
    return false;
  };
  // Pre-generated demo voice: clips were made ONCE and ship injected as
  // per-demo base64 data chunks (demo_voice_data/<key>.js, lazy-loaded,
  // manifest cartoon_demo_voice.js) — binary mp3 cannot ride the text
  // push path, and a chunk loads only for the demo being voiced. Demo
  // load attaches them instantly with NO per-user TTS/API spend, so
  // user limits never drain on demos. A line whose text/speaker was
  // edited no longer hash-matches its asset and detaches (stale clip
  // key), leaving only that line for the fallback generate button.
  let demoVoiceToken = 0;
  let demoSampleAudio = null; let demoSampleToken = 0; // single sample player (B14/#20)
  const stopDemoSample = () => { demoSampleToken += 1; if (demoSampleAudio) { try { demoSampleAudio.pause(); demoSampleAudio.currentTime = 0; } catch { /* already stopped */ } demoSampleAudio = null; } };
  async function attachInjectedDemoVoice(key, opts = {}) {
    demoVoiceAttaching += 1; // refcount: concurrent attaches cannot clear each other's busy flag (B-02)
    try { return await attachInjectedDemoVoiceInner(key, opts); } finally { demoVoiceAttaching = Math.max(0, demoVoiceAttaching - 1); }
  }
  async function attachInjectedDemoVoiceInner(key, opts = {}) {
    const stopped = () => !!(opts.shouldStop && opts.shouldStop());
    const token = ++demoVoiceToken;
    const assets = DEMO_VOICE_ASSETS[key] || [];
    const scenes = vis();
    // B5/#1 snapshot + identity, not index (audit-2 #4): match each clip to its line by
    // speaker+text hash wherever the scene now sits, and only while
    // emotion + character/narrator voice still equal the demo defaults
    // the clip was recorded with. Capture the clip key up front (#1).
    const demo = demoProject(key);
    const expectedVoice = (a) => {
      const dsc = demo.scenes[a.i]; if (!dsc) return null;
      if (demo.model === 'village' || !dsc.speaker) return { voice: demo.settings.narratorVoice, style: [demo.settings.narratorStyle, dsc.emotion].filter(Boolean).join(', '), emotion: dsc.emotion || '' };
      const ch = demo.chars.find((c) => c.id === dsc.speaker);
      return ch ? { voice: ch.voice || 'Puck', style: [ch.voiceStyle, dsc.emotion].filter(Boolean).join(', '), emotion: dsc.emotion || '' } : null;
    };
    const usedFiles = new Set(); const jobs = [];
    scenes.forEach((sc, idx) => {
      const h = demoVoiceHash(sc.speaker, stripName(sc.text));
      const cands = assets.filter((a) => a.h === h && !usedFiles.has(a.f)).filter((a) => {
        const exp = expectedVoice(a); if (!exp) return false;
        const cur = voiceFor(sc);
        return (sc.emotion || '') === exp.emotion && cur.voice === exp.voice && cur.style === exp.style;
      });
      const a = cands.find((x) => x.i === idx) || cands[0];
      if (a) { usedFiles.add(a.f); jobs.push({ a, sc, text: stripName(sc.text), speaker: sc.speaker || '', key: clipKey(sc) }); }
    });
    if (!jobs.length) return { attached: 0, total: assets.length, failed: 0 };
    if (stopped()) return { attached: 0, total: assets.length, failed: 0, stopped: true };
    let data = null;
    try { data = (await import(`./demo_voice_data/${key}.js`)).default; } catch { data = null; }
    if (stopped()) return { attached: 0, total: assets.length, failed: 0, stopped: true }; // Stop during chunk load attaches nothing (B-09)
    if (!data) {
      // B6: honest failure — never silently fall through to paid TTS
      // for unedited demo lines.
      if (token === demoVoiceToken) { st.textContent = '⚠ Pre-made demo voice could not load (network/file problem) — unedited demo lines were NOT sent to paid voice generation. Press the demo voice button to retry the pre-made clips. (ডেমো ভয়েস লোড হয়নি, লিমিট খরচ হয়নি)'; renderModel(); }
      return { attached: 0, total: assets.length, failed: jobs.length, chunkFailed: true };
    }
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    let attached = 0;
    try {
      await Promise.all(jobs.map(async (job) => {
        const { a, sc, key: capturedKey } = job;
        try {
          const b64 = data[a.f];
          if (!b64) return;
          const bin = atob(b64); const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
          const buf = await ac.decodeAudioData(bytes.buffer);
          if (stopped() || token !== demoVoiceToken || lastDemoKey !== key) return; // stopped / project changed mid-load
          // Edited during attach (or scene removed) -> skip; the edited
          // line stays unvoiced for normal generation (B5/#1).
          if (!vis().includes(sc) || (sc.speaker || '') !== job.speaker || stripName(sc.text) !== job.text || clipKey(sc) !== capturedKey) return;
          const env2 = envelope(buf); clips.set(sc.id, { buf, env: env2, audible: audibleClipRange(env2, buf.duration), key: job.key, injected: true });
          attached += 1;
        } catch { /* counted below as failed; no paid fallback for unedited lines */ }
      }));
    } finally { ac.close(); }
    const failed = stopped() ? 0 : jobs.length - attached;
    if (stopped()) {
      if (attached && token === demoVoiceToken) { voiceMode = 'ai'; retimeAll(); invalidateExport(); refreshAll(); }
      return { attached, total: assets.length, failed: 0, stopped: true };
    }
    if (token === demoVoiceToken && attached) {
      voiceMode = 'ai'; retimeAll(); invalidateExport(); refreshAll();
      st.textContent = `✓ Demo voice ready — ${attached}/${assets.length} pre-made lines attached, no voice limit used. Press play or export. (ভয়েস তৈরি, লিমিট খরচ হয়নি)`;
    } else if (token === demoVoiceToken && failed) {
      st.textContent = `⚠ Pre-made demo voice failed for ${failed} line(s) — those unedited lines were NOT sent to paid voice generation. Press the demo voice button to retry. (ডেমো ভয়েস হয়নি, লিমিট খরচ হয়নি)`;
      renderModel();
    }
    return { attached, total: assets.length, failed };
  }
  function loadDemoProject(key, withVoice = false) {
    demoVoiceToken += 1;
    const prevProject = P;
    P = preserveUserSettingsOnDemo(prevProject, demoProject(key)); preVillage = null; persistPreVillage(); pendingReplace = null;
    P.story.withVoice = !!withVoice; lastDemoKey = P.genre;
    restorePreVillage(); clearProjectAudio(false); selChar = P.chars[0] ? P.chars[0].id : selChar; selScene = Math.min(1, Math.max(0, P.scenes.length - 1)); t = 0;
    thumbDirty.title = false; thumbDirty.sub = false;
    saveProjectName(); refreshAll(); syncExport(); draw(); markClean(); saveAutosave(true);
    const lines = demoStoryLineCount(P);
    st.textContent = `✓ Demo loaded: ${MODEL_TYPES[P.genre].bn} — “${P.story.title}” (${lines} dialogue lines${withVoice ? ', pre-made voice attaching' : ', voice not attached yet'}). Your previous project was replaced.${withVoice ? ' Attaching pre-made voice…' : ' Press “Attach pre-made demo voice” when ready.'} (ডেমো লোড হয়েছে)`;
    if (withVoice) attachInjectedDemoVoice(P.genre);
  }
  // Fallback only: lines with no pre-made asset (edited demo lines or a
  // missing file) can still be voiced with the shared engine. Unedited
  // demo lines never reach TTS.
  async function generateDemoVoice() {
    if (voiceState === 'running') return;
    if (demoVoiceAttaching > 0) { st.textContent = '⚠ Pre-made demo voice is already attaching — wait for it to finish. (ডেমো ভয়েস লাগানো হচ্ছে)'; return; }
    const key = lastDemoKey || P.genre;
    const r = await attachInjectedDemoVoice(key);
    const need = vis().filter((sc) => (sc.type === 'story' || sc.type === 'info' || sc.type === 'chat') && stripName(sc.text).trim());
    if (need.every((sc) => currentClip(sc))) return;
    // B6: unedited demo lines whose pre-made clip failed must never be
    // pushed into paid TTS by this button — retry pre-made instead.
    // Only edited / non-demo lines may fall through to generation.
    const uneditedMissing = vis().filter((sc) => (DEMO_VOICE_ASSETS[key] || []).some((a) => a.h === demoVoiceHash(sc.speaker, stripName(sc.text))) && !currentClip(sc)); // identity, not index (#4)
    if (uneditedMissing.length) {
      const dupMissing = planVoiceAllLines(uneditedMissing, key, stripName).premadeDuplicates.length;
      st.textContent = dupMissing >= uneditedMissing.length
        ? `⚠ ${dupMissing} copied demo line(s) have no second pre-made clip, so nothing was generated and no voice limit was spent. Voice that one line explicitly in step 5, edit it, or delete the copy — pressing this button again cannot attach it. (কপি করা লাইনের দ্বিতীয় ভয়েস নেই)`
        : `⚠ Pre-made demo voice is unavailable for ${uneditedMissing.length} unedited line(s), so nothing was generated and no voice limit was spent. Check your connection and press the demo voice button again to retry the pre-made clips; edited lines can be voiced in step 4. (আগে বানানো ভয়েস পাওয়া যায়নি, লিমিট খরচ হয়নি)`;
      renderModel();
      return r;
    }
    showTab('voice');
    try {
      const v = await voiceAllLines();
      if (v && v.done < v.total) st.textContent += ' Demo story is loaded and safe — press the demo voice button again to retry only the remaining/failed lines. (ডেমো গল্প ঠিক আছে, আবার চেষ্টা করুন)';
      renderModel();
    } catch (err) {
      st.textContent = `Demo story is loaded and safe, but voice failed: ${err.message} — press the demo voice button to retry. (গল্প ঠিক আছে, ভয়েস আবার করুন)`;
      renderModel();
    }
    return r;
  }
  function requestReplace(kind, key) {
    if (busyGuard('loading another project')) return;
    if (!hasUserWork()) { if (kind === 'demo') loadDemoProject(key || P.genre, true); else loadBlankProject(); return; }
    pendingOpen = null;
    pendingReplace = { kind, key: key || P.genre, withVoice: kind === 'demo' };
    renderModel(); renderStory();
    st.textContent = '⚠ This will replace your current project and clear voice/music. Confirm in the dialog, or cancel. (বর্তমান প্রজেক্ট বদলে যাবে)';
    // Modal is fixed/centred; focus Cancel (safe default) so it is
    // visible and keyboard-reachable wherever the user clicked.
    const dlg = [...root.querySelectorAll('[data-replace-dialog]')].find((el) => el.offsetParent !== null) || root.querySelector('[data-replace-dialog]');
    const cancelBtn = dlg && dlg.querySelector('[data-a="cancelReplace"]');
    if (cancelBtn) cancelBtn.focus({ preventScroll: true });
  }
  function loadBlankProject() {
    const d = demoProject(P.genre);
    P = { ...d, name: 'নতুন প্রজেক্ট', chars: [newChar({ name: 'ন্যারেটর', hair: 'side', voice: 'Charon' })], scenes: [baseScene({ start: 0, end: 4 })] };
    preVillage = null; pendingReplace = null; lastDemoKey = null; P.demoKey = null;
    clearProjectAudio(false); selChar = P.chars[0].id; selScene = 0; t = 0;
    thumbDirty.title = false; thumbDirty.sub = false;
    saveProjectName(); refreshAll(); syncExport(); draw(); markClean(); saveAutosave(true);
  }
  // Fixed centred modal — the old inline bar rendered below the long
  // model list, off-screen, so users never saw the confirmation.
  const replaceConfirmHtml = () => pendingReplace ? `<div data-replace-dialog role="alertdialog" aria-modal="true" aria-label="Replace current project" style="position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.55)"><div class="card col" style="max-width:460px;width:100%;border:2px solid #d97706"><b>Replace current project? (বর্তমান প্রজেক্ট বদলাবেন?)</b><div class="small">Loading the ${pendingReplace.kind === 'demo' ? `“${DEMO_STORIES[pendingReplace.key].title}” demo` : pendingReplace.kind === 'open' ? `project file “${U.esc(pendingReplace.fileName || '')}”` : 'blank project'} clears your scenes, voice clips and music. Save (.json) first if you need them. (সেভ না করলে কাজ হারাবে)</div>${pendingReplace.kind === 'demo' ? `<label class="chk"><input type="checkbox" data-a="demoWithVoice" ${pendingReplace.withVoice !== false ? 'checked' : ''}> 🎙 With voice — attach pre-made voice for all ${demoStoryLineCount(DEMO_STORIES[pendingReplace.key])} demo lines (ভয়েসসহ ডেমো)</label><div class="small muted">Demo voice is pre-made and built in — it uses no voice limit or API key. Editing a line detaches only that line. (লিমিট খরচ হবে না)</div>` : ''}<div class="row"><button data-a="confirmReplace">Yes, replace (হ্যাঁ, বদলান)</button><button class="sec" data-a="cancelReplace">Cancel (বাতিল)</button></div></div></div>` : '';
  const wireReplaceConfirm = (rootEl) => {
    const yes = U.$('[data-a="confirmReplace"]', rootEl); const no = U.$('[data-a="cancelReplace"]', rootEl);
    const withVoiceBox = U.$('[data-a="demoWithVoice"]', rootEl);
    if (withVoiceBox) withVoiceBox.onchange = () => { if (pendingReplace) pendingReplace.withVoice = withVoiceBox.checked; };
    if (yes) yes.onclick = () => { const r = pendingReplace; pendingReplace = null; if (!r) return; if (r.kind === 'demo') loadDemoProject(r.key, withVoiceBox ? withVoiceBox.checked : r.withVoice !== false); else if (r.kind === 'open') { const j = pendingOpen; pendingOpen = null; if (j) applyOpenedProject(j); } else loadBlankProject(); };
    if (no) no.onclick = () => { pendingReplace = null; pendingOpen = null; renderModel(); renderStory(); st.textContent = 'Cancelled — your project is unchanged. (বাতিল হয়েছে)'; };
  };
  function renderModel() {
    const groups = MODEL_TYPE_GROUPS.map(([model, label]) => {
      const cards = Object.values(MODEL_TYPES).filter((tp) => tp.model === model).map((tp) => `
        <div class="card col" style="padding:8px;${P.genre === tp.key ? 'outline:2px solid var(--ac,#10b981)' : ''}">
          <button data-mtype="${tp.key}" class="${P.genre === tp.key ? '' : 'sec'}" style="display:flex;gap:10px;align-items:center;text-align:left;padding:6px;width:100%">
            <canvas data-mprev="${tp.key}" width="${tp.aspect === '9:16' ? 144 : 256}" height="${tp.aspect === '9:16' ? 256 : 144}" style="width:${tp.aspect === '9:16' ? 54 : 112}px;height:${tp.aspect === '9:16' ? 96 : 63}px;border-radius:8px;flex:none"></canvas>
            <span><b>${tp.bn}</b><br><span class="small">${tp.desc}</span><br><span class="small muted">${tp.aspect} · demo: ${DEMO_STORIES[tp.key].title}</span></span>
          </button>
          <div class="row" style="gap:6px"><button class="sec small" data-demo="${tp.key}" style="flex:1">▶ Load demo with voice (ভয়েসসহ ডেমো)</button><button class="sec small" data-demo-sample="${tp.key}" title="Play one sample line in this demo's voice (এক লাইন শুনুন)">🎙 Sample</button></div>
        </div>`).join('');
      return `<div class="small muted" style="margin-top:6px"><b>${label}</b></div>${cards}`;
    }).join('');
    const demoNeed = vis().filter((sc) => (sc.type === 'story' || sc.type === 'info' || sc.type === 'chat') && stripName(sc.text).trim());
    const demoDone = demoNeed.filter((sc) => currentClip(sc)).length;
    const demoAssets = lastDemoKey ? (DEMO_VOICE_ASSETS[lastDemoKey] || []) : [];
    const demoBanner = lastDemoKey && P.genre === lastDemoKey ? `<div class="card col" style="border:2px solid #10B981"><b>🎙 Demo voice — “${U.esc(P.story.title || DEMO_STORIES[lastDemoKey].title)}” (${demoDone}/${demoNeed.length} lines voiced)</b><div class="small muted">${demoDone >= demoNeed.length && demoNeed.length ? 'All demo lines are voiced with pre-made clips — press play, or export with voice. No voice limit was used. (সব লাইনের ভয়েস হয়েছে, লিমিট খরচ হয়নি)' : `Pre-made demo voice is built in (${demoAssets.length} clips) — attach it instantly, no voice limit or API key used. Only lines you edit need generating. (ভয়েস বানানোই আছে, লিমিট খরচ হবে না)`}</div><button data-a="demoVoice" ${voiceState === 'running' || demoVoiceAttaching > 0 || (demoDone >= demoNeed.length && demoNeed.length) ? 'disabled' : ''}>${voiceState === 'running' || demoVoiceAttaching > 0 ? 'Voicing… (ভয়েস হচ্ছে)' : demoDone ? '🎙 Attach remaining pre-made voice (বাকি ভয়েস)' : '🎙 Attach pre-made demo voice (ডেমো ভয়েস লাগান)'}</button></div>` : '';
    mp.innerHTML = `${aspectSelectorHtml('model')}${demoBanner}<div class="card col"><h3>🎨 Choose a model type (মডেল টাইপ বাছুন)</h3>
      <div class="small muted">One choice sets the story type, look, captions and format together. Selecting a type never replaces your scenes — load its demo story only with the demo button. Demo load asks first and can voice all lines (With voice, on by default). (টাইপ বাছলে গল্প বদলায় না)</div>
      ${groups}
      ${replaceConfirmHtml()}
      <button data-a="goStory">Next step: write the story (গল্প লিখুন) →</button></div>`;
    U.$$('[data-mprev]', mp).forEach((cv) => { const keepP = P; try { const sample = demoProject(cv.dataset.mprev); P = { ...sample, settings: { ...sample.settings, watermark: '' } }; const si = demoPreviewSceneIndex(P.scenes); frame(cv.getContext('2d'), cv.width, cv.height, P.scenes[si].start + 1.2); } catch { /* preview card only */ } finally { P = keepP; bgCache.clear(); } });
    U.$$('[data-mtype]', mp).forEach((b) => { b.onclick = () => applyModelType(b.dataset.mtype); });
    U.$$('[data-demo]', mp).forEach((b) => { b.onclick = () => requestReplace('demo', b.dataset.demo); });
    // Click-only voice sample per demo card (never on hover, so no
    // surprise key spend): one hook line in the demo's narrator or
    // first speaking character voice.
    U.$$('[data-demo-sample]', mp).forEach((b) => { b.onclick = () => {
      const key = b.dataset.demoSample;
      if (playing || abort) { st.textContent = '⚠ Stop preview/export first, then play the sample. (আগে প্রিভিউ থামান)'; return; }
      stopDemoSample(); // B14: one sample at a time, never overlapping
      const asset = (DEMO_VOICE_ASSETS[key] || [])[0];
      if (!asset) { st.textContent = '⚠ No pre-made sample for this demo yet. (স্যাম্পল নেই)'; return; }
      // One sample at a time (audit-2 #20): stop the previous, and
      // only say "Playing" once playback actually starts.
      const token = demoSampleToken;
      st.textContent = `🎙 Loading pre-made sample — “${DEMO_STORIES[key].title}”… (স্যাম্পল লোড হচ্ছে)`;
      import(`./demo_voice_data/${key}.js`).then(async (m) => {
        const b64 = m.default && m.default[asset.f];
        if (!b64) throw new Error('missing');
        if (token !== demoSampleToken) return;
        const audio = new Audio(`data:audio/mpeg;base64,${b64}`);
        demoSampleAudio = audio;
        audio.onended = () => { if (demoSampleAudio === audio) demoSampleAudio = null; };
        await audio.play();
        if (token === demoSampleToken) st.textContent = `🎙 Playing pre-made sample — “${DEMO_STORIES[key].title}” (no voice limit used). (স্যাম্পল চলছে)`;
      }).catch(() => { if (token === demoSampleToken) st.textContent = '⚠ Sample could not play — load the demo instead. (স্যাম্পল চলল না)'; });
    }; });
    const dvBtn = B('demoVoice'); if (dvBtn) dvBtn.onclick = () => generateDemoVoice();
    wireReplaceConfirm(mp);
    B('goStory').onclick = () => showTab('story');
  }
  function setModel(m) {
    const prevModel = P.model;
    P.model = m; bgCache.clear();
    if (m === 'explainer') P.chars.forEach((ch) => { if (!ch.ghost && ch.rigAuto !== false) ch.rig = 'stick'; });
    else P.chars.forEach((ch) => { if (ch.rig === 'stick' && ch.rigAuto !== false) ch.rig = 'round'; });
    if (m === 'village' && prevModel !== 'village') {
      // গ্রামের গল্প preset, applied ONCE on entry (re-clicking the card
      // must not reset the project again): karaoke captions, hard cuts,
      // calm camera (auto), narration-only, no watermark. The user's
      // length target is never touched, and everything changed here is
      // snapshotted and restored when leaving village (unless the user
      // changed it again while in village). The 9:16 reel format is
      // only *suggested* via showFormatNotice() — never applied
      // silently over the user's chosen aspect.
      preVillage = {
        subs: P.settings.subs, gestures: P.settings.gestures,
        watermark: P.settings.watermark, narratorStyle: P.settings.narratorStyle,
        trans: new Map(P.scenes.map((sc) => [sc.id, sc.trans])),
      };
      persistPreVillage();
      P.settings.subs = 'auto'; P.settings.gestures = false;
      if (P.settings.watermark === '@yourpage') P.settings.watermark = '';
      if (P.settings.narratorStyle === 'warm storyteller, calm') P.settings.narratorStyle = 'emotional first-person storyteller, slow, voice breaking';
      P.scenes.forEach((sc) => { if (sc.trans === 'fade') sc.trans = 'cut'; });
      renderStory(); syncExport();
    } else if (m !== 'village' && prevModel === 'village' && preVillage) {
      // Leaving village: restore what the preset changed, but keep any
      // value the user deliberately set while in village.
      if (P.settings.subs === 'auto') P.settings.subs = preVillage.subs;
      if (P.settings.gestures === false) P.settings.gestures = preVillage.gestures;
      if (P.settings.watermark === '' && preVillage.watermark === '@yourpage') P.settings.watermark = preVillage.watermark;
      if (P.settings.narratorStyle === 'emotional first-person storyteller, slow, voice breaking') P.settings.narratorStyle = preVillage.narratorStyle;
      P.scenes.forEach((sc) => { if (sc.trans === 'cut' && preVillage.trans.get(sc.id) === 'fade') sc.trans = 'fade'; });
      preVillage = null; persistPreVillage();
      renderStory(); syncExport();
    }
    renderChars(); draw();
  }

  // One sync path for model/genre changes so highlights, the story
  // genre select and the export panel can never go stale, and the
  // format is only suggested (notice + explicit click), never switched
  // silently — whether or not the user already picked a format.
  function applyModelType(key) {
    if (busyGuard('changing model type')) { renderModel(); renderStory(); return; }
    const tp = MODEL_TYPES[key] || MODEL_TYPES.family;
    P.genre = tp.key;
    // Step 1 choice carries visibly to Step 2: Auto only when the
    // user explicitly picks Auto there (live QA: Family/demo in
    // Step 1 but Step 2 still showed Auto).
    if (P.story) P.story.genreMode = 'manual';
    setModel(tp.model);
    // Format follows the type coherently (Village 9:16, others 16:9)
    // instead of leaving a stale 9:16 behind after switching back.
    // This changes only the frame, never scenes/chars/story; the user
    // can still change format afterwards in Export.
    const resolved = resolveModelAspect({ current: P.aspect, locked: !!P.aspectLocked, modelDefault: tp.aspect });
    P.aspect = resolved.aspect; P.aspectLocked = resolved.locked;
    invalidateExport();
    renderModel(); renderStory(); syncExport(); draw();
    if (resolved.kept) showFormatNotice(tp.aspect); else { const nb = $('.fmtNotice'); if (nb) nb.hidden = true; }
    st.textContent = `Model type: ${tp.bn} · ${resolved.aspect} format${resolved.kept ? ` (your locked choice kept; model default is ${tp.aspect})` : ''}. Your scenes are unchanged — load the demo from its card if you want it. (মডেল টাইপ বাছা হয়েছে)`;
  }
  function applyGenre(g) { applyModelType(MODEL_TYPES[g] ? g : P.genre); }

  // Repair loaded scenes: valid cast x (never null/NaN in saved JSON),
  // cast/info/chat objects, unique ids, known enum values (B-1/B-17).
  function sanitizeScenes(list, chars) {
    const seen = new Set();
    const cleaned = (Array.isArray(list) ? list : []).map((raw) => {
      const sc = baseScene(raw && typeof raw === 'object' ? raw : {});
      if (!sc.id || seen.has(sc.id)) sc.id = sid();
      seen.add(sc.id);
      if (!TYPES[sc.type]) sc.type = 'story';
      if (!BGS[sc.bg]) sc.bg = 'yard';
      if (!LIGHTS[sc.light]) sc.light = 'day';
      if (!CAMS[sc.cam]) sc.cam = 'auto';
      if (!TRANS[sc.trans]) sc.trans = 'cut';
      if (!SFX[sc.sfx]) sc.sfx = 'none';
      if (sc.particles !== 'auto' && !PARTICLES[sc.particles]) sc.particles = 'auto';
      if (!['auto', 'waist', 'full'].includes(sc.frame)) sc.frame = 'auto';
      ['subtitlesOn', 'speechOn', 'karaokeOn'].forEach((k) => { sc[k] = ['auto', 'on', 'off'].includes(sc[k]) ? sc[k] : (typeof sc[k] === 'boolean' ? (sc[k] ? 'on' : 'off') : 'auto'); });
      sc.sfxVol = Number.isFinite(Number(sc.sfxVol)) ? clamp(Number(sc.sfxVol), 0, 1) : 1;
      sc.musicVol = clampSceneMusicVol(sc.musicVol == null ? 1 : sc.musicVol);
      if (!['auto', 'bubble', 'bottom', 'karaoke', 'none'].includes(sc.subs)) sc.subs = 'auto';
      if (!/^#[0-9a-f]{6}$/i.test(sc.bgColor || '')) sc.bgColor = '#e9e1cf';
      sc.text = String(sc.text || ''); sc.emotion = String(sc.emotion || '');
      sc.elements = (Array.isArray(sc.elements) ? sc.elements : []).filter((id) => SCENE_ELEMENT_IDS.includes(id)).slice(0, 4);
      sc.place = String(sc.place || '');
      sc.subText = typeof sc.subText === 'string' ? sc.subText : sc.subText == null ? '' : String(sc.subText);
      sc.overlay = typeof sc.overlay === 'string' ? sc.overlay : sc.overlay == null ? '' : String(sc.overlay);
      if (sc.speaker && !(chars || []).some((c) => c.id === sc.speaker)) sc.speaker = '';
      sc.cast = (Array.isArray(sc.cast) ? sc.cast : []).filter((k) => k && (chars || []).some((c) => c.id === k.cid)).map((k) => ({
        cid: k.cid,
        x: Number.isFinite(Number(k.x)) ? clamp(Number(k.x), 0.02, 0.98) : null,
        expr: EXPR.includes(k.expr) ? k.expr : 'neutral',
        pose: POSES.includes(k.pose) ? k.pose : 'idle',
        dir: Number(k.dir) < 0 ? -1 : 1,
        enter: ['none', 'left', 'right', 'exitL', 'exitR'].includes(k.enter) ? k.enter : 'none',
        size: Number.isFinite(Number(k.size)) ? clamp(Number(k.size), 0.6, 1.5) : 1,
        y: Number.isFinite(Number(k.y)) ? clamp(Number(k.y), -80, 80) : 0,
      }));
      // speaker + mentioned characters can never be missing (repair)
      if (sc.type === 'story') {
        const need = [];
        if (sc.speaker) need.push(sc.speaker);
        (chars || []).forEach((ch) => { if (ch.id !== sc.speaker && mentionsName(sc.text, ch.name)) need.push(ch.id); });
        need.forEach((cid) => { if (!sc.cast.some((k) => k.cid === cid)) sc.cast.push({ cid, x: null, expr: 'neutral', pose: cid === sc.speaker ? 'talk' : 'idle', dir: 1, enter: 'none', size: 1, y: 0 }); });
        if (!sc.elements.length) sc.elements = extractSceneElements(sc.text);
      }
      const slots = layoutX(Math.max(1, sc.cast.length));
      sc.cast.forEach((k, i) => { if (k.x == null) k.x = slots[i]; });
      const infoIn = sc.info && typeof sc.info === 'object' ? sc.info : {};
      sc.info = { title: String(infoIn.title || ''), layout: infoIn.layout || 'icons', lines: String(infoIn.lines || '') };
      if (!LAYOUTS[sc.info.layout]) sc.info.layout = 'icons';
      const chatIn = sc.chat && typeof sc.chat === 'object' ? sc.chat : {};
      sc.chat = { kind: chatIn.kind === 'single' ? 'single' : 'group', title: String(chatIn.title || ''), members: String(chatIn.members || ''), messages: Array.isArray(chatIn.messages) ? chatIn.messages : [] };
      // Editor/draw allow more than 5 (scroll window) — load must not
      // silently truncate to 5 (audit-2 #13); cap only for safety.
      sc.chat.messages = sc.chat.messages.filter((m) => m && typeof m === 'object' && String(m.text || '').trim())
        .map((m) => ({ name: String(m.name || 'আমি'), text: String(m.text), mine: !!m.mine })).slice(0, 100);
      if (!Number.isFinite(sc.start)) sc.start = 0;
      if (!Number.isFinite(sc.end) || sc.end - sc.start < 0.05) sc.end = sc.start + Math.max(0.5, estimateSceneSeconds(sc, stripName));
      return sc;
    });
    return pruneEmptyAfterOutro(cleaned);
  }

  // ═══════════ ② STORY (AI) ═══════════
  const sp2 = U.$('[data-p="story"]', root);
  function applyOpenedProject(j) {
    const d = demoProject(j.genre);
    pendingReplace = null; pendingOpen = null;
    P = { ...d, ...j, name: j.name || (j.story && j.story.title) || '', story: { ...d.story, ...j.story }, settings: { ...d.settings, ...j.settings }, scenes: sanitizeScenes(j.scenes, j.chars) };
    if (!j.settings || !j.settings.export) delete P.settings.export;
    // AS-1: a saved unedited demo re-attaches its pre-made voice.
    lastDemoKey = detectDemoKey(P); P.demoKey = lastDemoKey; // B2/AS-1
    clearProjectAudio(false); selChar = P.chars[0] && P.chars[0].id; selScene = 0; t = 0;
    thumbDirty.title = false; thumbDirty.sub = false;
    saveProjectName(); refreshAll();
    // S-2: restored export settings must reach the panel UI, then
    // aspect (top-level wins over exportSettings) is re-synced.
    applyExportSettings(j.exportSettings);
    if (j.aspect) { P.aspect = normalizeAspect(j.aspect); if (typeof j.aspectLocked === 'boolean') P.aspectLocked = j.aspectLocked; }
    syncExport(); draw();
    if (!j.aspect && !(j.exportSettings && j.exportSettings.aspect)) showFormatNotice(suggestedAspectForModel(P.model));
    st.textContent = lastDemoKey
      ? '✓ Demo project opened — attaching its pre-made voice again, no voice limit used. (ডেমো খুলেছে, ভয়েস লাগানো হচ্ছে)'
      : '✓ Project opened — voice clips/music are not stored in the file, so voice the lines again in step 4. (প্রজেক্ট খুলেছে; ভয়েস আবার বানান।)';
    markClean(); saveAutosave(true);
    if (lastDemoKey && P.story.withVoice !== false) attachInjectedDemoVoice(lastDemoKey);
  }
  function renderStory() {
    const S = P.story;
    sp2.innerHTML = `${aspectSelectorHtml('story')}<div class="card col"><h3>✨ Full story with AI (AI দিয়ে গল্প)</h3>
      <label>Story idea / prompt (গল্পের আইডিয়া)<textarea class="idea" rows="4" placeholder="Example: বাবা মুদি দোকান চালায়, এমএ পাস ছেলে চাকরি না পেয়ে দোকানে বসে, বাজারের সবাই হাসে, শেষে ছেলেই দোকানকে বড় ব্যবসা বানায়।">${U.esc(S.idea)}</textarea></label>
      <div class="row"><label style="flex:1">Model type (মডেল টাইপ)<select class="genre"><option value="auto" ${S.genreMode === 'auto' ? 'selected' : ''}>✨ Auto — AI decides (AI ঠিক করবে)</option>${Object.values(MODEL_TYPES).map((tp) => `<option value="${tp.key}" ${S.genreMode !== 'auto' && P.genre === tp.key ? 'selected' : ''}>${tp.bn}</option>`).join('')}</select></label><label>Length (দৈর্ঘ্য)<select class="mins"><option value="auto" ${S.minutes === 'auto' ? 'selected' : ''}>✨ Auto (AI ঠিক করবে)</option>${[1, 2, 3, 5, 8, 10, 15].map((m) => `<option value="${m}" ${S.minutes === m ? 'selected' : ''}>~${m} min (মিনিট)</option>`).join('')}</select></label></div>
      <div class="row"><label style="flex:1">Language (ভাষা)<select class="lang"><option value="dhaka" ${S.lang === 'dhaka' ? 'selected' : ''}>Colloquial Bangla — কথ্য বাংলা (আছিলো, যামু)</option><option value="bn" ${S.lang === 'bn' ? 'selected' : ''}>Standard Bangla (শুদ্ধ বাংলা)</option><option value="en" ${S.lang === 'en' ? 'selected' : ''}>English</option></select></label><label>Characters (চরিত্র)<select class="nch"><option value="auto" ${S.nChars === 'auto' ? 'selected' : ''}>✨ Auto (AI ঠিক করবে)</option>${[2, 3, 4, 5].map((n) => `<option ${S.nChars === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="small muted targetInfo"></div>
      <label class="chk"><input type="checkbox" class="withVoice" ${S.withVoice ? 'checked' : ''}> With voice — confirming also voices every line (ভয়েসসহ)</label>
      <div class="row"><button data-a="aiStory" ${aiRunning ? 'disabled' : ''}>✨ Generate story preview (গল্প বানান)</button><button class="sec" data-a="aiStop" ${aiRunning ? '' : 'disabled'}>Stop (থামান)</button></div>
      ${storyPreviewHtml()}
      <div class="progress"><div class="aibar"></div></div><div class="small muted ailog">Story writing uses the site AI connection (Gemini / Groq / OpenRouter …).</div></div>
      ${S.seo ? `<div class="card col"><h3>📈 YouTube SEO (AI)</h3><label>Title (টাইটেল)<input class="seoTitle" value="${U.esc(S.title)}"></label><label>Description (ডেসক্রিপশন)<textarea class="seoDesc" rows="3">${U.esc(S.seo.description || '')}</textarea></label><label>Tags (ট্যাগ)<input class="seoTags" value="${U.esc((S.seo.tags || []).join(', '))}"></label><button class="sec small" data-a="copySeo">Copy (কপি করুন)</button></div>` : ''}
      <div class="card col"><h3>📝 Use your own script — no AI (নিজের স্ক্রিপ্ট)</h3><textarea class="scTxt" rows="5" placeholder="One line = one scene (প্রতি লাইন = একটা দৃশ্য)\nনব্বইয়ের দশকের কথা...\nআব্বা: পড়ালেখা শেষ কর!\nআম্মা: থাক, একটু দেখুক।\n[info] তখনকার হিসাব | money|দাম ৬০০০ টাকা ; person|৪০ জন দর্শক"></textarea><button class="sec" data-a="loadScript">Build scenes from script (দৃশ্য বানান)</button></div>
      <div class="card col"><h3>💾 Project (প্রজেক্ট)</h3><label>Project name (নাম)<input class="pName" value="${U.esc(P.name || '')}" placeholder="Example: বাবার শেষ চিঠি — পর্ব ১"></label><div class="small muted">The name is kept in the .json save, the video file name and this browser (localStorage). Scenes/settings also autosave in this browser and restore after a refresh — voice clips, uploaded voice and music files do not, so re-voice/re-add those. (অটোসেভ হয়; ভয়েস/মিউজিক ফাইল হয় না।)</div><div class="row" style="flex-wrap:wrap"><button class="sec small" data-a="saveP">Save (.json · সেভ)</button><label class="sec small" style="cursor:pointer;padding:6px 10px;border-radius:8px">Open (খুলুন)<input type="file" accept=".json" class="pIn" hidden></label><button class="sec small" data-a="demoP">Load demo story (ডেমো গল্প)</button><button class="sec small" data-a="newP">Blank (খালি)</button></div>${replaceConfirmHtml()}</div>`;
    const Q = (s) => U.$(s, sp2);
    const showTarget = () => {
      const el = Q('.targetInfo'); if (!el) return;
      const tg = targetLineCount(S.minutes === 'auto' ? 3 : S.minutes, S.idea, S.lang);
      let msg = S.minutes === 'auto' ? 'Length: Auto — AI picks 1–5 min to fit your idea. (দৈর্ঘ্য AI ঠিক করবে)' : `Target: ~${tg.target} lines (${tg.min}–${tg.max}), estimated length ~${fmt(tg.targetSeconds)}${tg.explicit ? ' — from your written line count' : ''}. (লক্ষ্য লাইন)`;
      if (S.genreMode === 'auto') msg += ' Model type: Auto — AI decides from your idea.';
      if (S.nChars === 'auto') msg += ' Characters: Auto — AI decides (2–5).';
      if (tg.warning === 'explicit-count-too-few-for-duration') msg += ' ⚠ That line count is low for this length — lines will be very long, or pick a shorter length.';
      if (tg.warning === 'explicit-count-too-many-for-duration') msg += ' ⚠ That line count is high for this length — lines will be very short, or pick a longer length.';
      if (S.nChars !== 'auto' && P.chars.length !== S.nChars) msg += ` AI build creates exactly ${S.nChars} characters (replacing the current ${P.chars.length}).`;
      const detected = detectGenreKey(S.idea);
      el.textContent = msg;
      if (detected && S.genreMode !== 'auto' && detected !== P.genre) {
        const btn = document.createElement('button');
        btn.className = 'sec small'; btn.style.marginLeft = '6px';
        btn.textContent = `Idea sounds like ${MODEL_TYPES[detected].bn} — switch model type (মডেল টাইপ বদলান)`;
        btn.onclick = () => applyGenre(detected);
        el.appendChild(btn);
      }
    };
    showTarget();
    Q('.idea').oninput = (e) => { S.idea = e.target.value; showTarget(); };
    Q('.genre').onchange = (e) => { if (e.target.value === 'auto') { S.genreMode = 'auto'; renderStory(); } else { S.genreMode = 'manual'; applyGenre(e.target.value); } };
    Q('.pName').oninput = (e) => { P.name = e.target.value; saveProjectName(); invalidateExport(); };
    Q('.mins').onchange = (e) => { S.minutes = e.target.value === 'auto' ? 'auto' : +e.target.value; showTarget(); }; Q('.lang').onchange = (e) => { S.lang = e.target.value; showTarget(); }; Q('.nch').onchange = (e) => { S.nChars = e.target.value === 'auto' ? 'auto' : +e.target.value; showTarget(); };
    const wv = Q('.withVoice'); if (wv) wv.onchange = (e) => { S.withVoice = e.target.checked; };
    pendingStories.forEach((_, i) => { const b = B(`storyVer${i}`); if (b) b.onclick = () => { if (aiRunning) return; pendingStoryIdx = i; renderStory(); }; });
    const cf = B('storyConfirm'); if (cf) cf.onclick = confirmPendingStory;
    const rg = B('storyRegen'); if (rg) rg.onclick = runAiStory;
    const dc = B('storyDiscard'); if (dc) dc.onclick = () => { if (aiRunning) { st.textContent = '⚠ A new version is being written — wait or Stop it before discarding. (আগে লেখা শেষ হোক)'; return; } pendingStories = []; pendingStoryIdx = -1; renderStory(); st.textContent = 'Story preview discarded — your current project is unchanged. (প্রিভিউ বাতিল, প্রজেক্ট আগের মতোই)'; };
    B('aiStory').onclick = runAiStory; B('aiStop').onclick = () => { if (aiAbort) aiAbort.abort(); };
    const cs = B('copySeo'); if (cs) cs.onclick = async () => { try { await U.copy(`${S.title}\n\n${S.seo.description}\n\n${(S.seo.tags || []).join(', ')}`); U.toast('Copied ✓ (কপি হয়েছে)'); } catch { st.textContent = 'Problem: copy failed — select the SEO text and copy manually. (কপি হয়নি)'; } };
    const seoT = Q('.seoTitle'); if (seoT) seoT.oninput = (e) => { S.title = e.target.value; invalidateExport(); };
    const seoD = Q('.seoDesc'); if (seoD) seoD.oninput = (e) => { S.seo.description = e.target.value; };
    const seoG = Q('.seoTags'); if (seoG) seoG.oninput = (e) => { S.seo.tags = e.target.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12); };
    B('loadScript').onclick = () => loadScript(Q('.scTxt').value);
    B('saveP').onclick = () => { try { const scenesCopy = sanitizeScenes(JSON.parse(JSON.stringify(P.scenes)), P.chars); saveProjectName(); saveAutosave(true); U.text(JSON.stringify({ version: 2, ...P, aspect: aspect(), scenes: scenesCopy, exportSettings: currentExportSettings() }, null, 1), `${sanitizeFileBase(P.name || P.story.title)}.json`, 'application/json'); st.textContent = '✓ Project saved (.json) — note: voice clips/music are not inside the file; re-voice after opening. (সেভ হয়েছে)'; } catch (err) { st.textContent = `Problem: could not save — ${err.message}`; } };
    Q('.pIn').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      // S-1: busy guard + replace confirm, same as demo/blank. The
      // file is parsed/validated first so a corrupt file never prompts
      // and never touches the current project.
      if (busyGuard('opening another project')) return;
      try {
        if (f.size > 10 * 1024 * 1024) throw new Error('Project file is too large (10MB+) — this is not a project from this tool');
        const j = sanitizeLoadedProject(JSON.parse(await f.text()), [...VOICES.male, ...VOICES.female]);
        if (hasUserWork()) {
          pendingOpen = j;
          pendingReplace = { kind: 'open', key: P.genre, fileName: f.name };
          renderModel(); renderStory();
          st.textContent = '⚠ Opening this file will replace your current project and clear voice/music. Confirm in the dialog, or cancel. (বর্তমান প্রজেক্ট বদলে যাবে)';
          const dlg = [...root.querySelectorAll('[data-replace-dialog]')].find((el) => el.offsetParent !== null) || root.querySelector('[data-replace-dialog]');
          const cancelBtn = dlg && dlg.querySelector('[data-a="cancelReplace"]');
          if (cancelBtn) cancelBtn.focus({ preventScroll: true });
          return;
        }
        applyOpenedProject(j);
      } catch (err) { st.textContent = `Problem: ${err.message}`; }
    };
    B('demoP').onclick = () => requestReplace('demo', P.genre);
    B('newP').onclick = () => requestReplace('blank', P.genre);
    wireReplaceConfirm(sp2);
  }
  const log = (m) => { const el = U.$('.ailog', sp2); if (el) el.textContent = m; st.textContent = m; };
  // Build a character from AI output against an explicit existing list
  // (staging during story generation, P.chars for single AI character):
  // look is sanitised to known fields/values, name is uniquified, voice
  // is an unused one from the right gender pool.
  function charFromAi(c, i, existing = P.chars, targetModel = P.model) {
    const look = sanitizeLook(c.look || {});
    const female = (c.look && c.look.female != null) ? !!c.look.female : c.gender === 'female';
    look.female = female;
    if (female) look.beard = 'none';
    const name = uniqueCharName(c.name || 'Character', existing.map((x) => x.name));
    const cast = castVoiceForCharacter({ name, role: c.role || '', gender: female ? 'female' : 'male', look },
      existing.map((x) => x.voice), P.settings && P.settings.narratorVoice);
    return newChar({
      ...look,
      name,
      rig: targetModel === 'explainer' && !look.ghost ? 'stick' : 'round', // B1/B10: ghost never stick
      voice: cast.voice,
      voiceStyle: repairVoiceStyle({ name, role: c.role || '', gender: female ? 'female' : 'male', look }, c.voiceStyle || '') || cast.voiceStyle,
      role: c.role || '',
    });
  }
  function storyPreviewHtml() {
    const pv = pendingStories[pendingStoryIdx]; if (!pv) return '';
    const est = estimateSpokenDuration(pv.scenes, stripName);
    const lines = pv.scenes.filter((sc) => stripName(sc.text).trim()).map((sc) => {
      const ch = pv.chars.find((c) => c.id === sc.speaker);
      return `<div class="small" style="padding:3px 0;border-bottom:1px solid var(--sf-soft,#e2e8f0)"><b>${U.esc(ch ? ch.name : 'Narrator (বর্ণনা)')}</b>: ${U.esc(stripName(sc.text))}</div>`;
    }).join('');
    return `<div class="card col" style="border:2px solid #10B981"><h3>📖 Story preview (গল্পের প্রিভিউ) — version ${pendingStoryIdx + 1}/${pendingStories.length}</h3>
      <div><b>${U.esc(pv.outline.title || '')}</b>${pv.outline.hook ? ` — ${U.esc(pv.outline.hook)}` : ''}</div>
      <div class="small muted">${U.esc(MODEL_TYPES[pv.outline.genre] ? MODEL_TYPES[pv.outline.genre].bn : pv.outline.genre)} · ~${pv.outline.minutes} min · ${pv.chars.length} characters (${pv.chars.map((c) => U.esc(c.name)).join(', ')}) · ${pv.scenes.length} scenes · estimated length ~${fmt(est.seconds)}</div>
      <div style="max-height:260px;overflow-y:auto">${lines}</div>
      <div class="small muted">Your current project is unchanged until you confirm. Regenerate keeps your idea and adds a new version — earlier versions stay selectable above. (Confirm না করা পর্যন্ত প্রজেক্ট বদলাবে না।)</div>
      <div class="row" style="flex-wrap:wrap;gap:6px">${pendingStories.map((_, i) => `<button class="${i === pendingStoryIdx ? '' : 'sec'} small" data-a="storyVer${i}">Version ${i + 1}</button>`).join('')}</div>
      <div class="row" style="flex-wrap:wrap;gap:6px"><button data-a="storyConfirm" ${busyReason() ? 'disabled' : ''}>✓ Confirm — use this story (এই গল্পটা নিন)</button><button class="sec" data-a="storyRegen" ${busyReason() ? 'disabled' : ''}>↻ Regenerate (আবার বানান)</button><button class="sec" data-a="storyDiscard" ${aiRunning ? 'disabled' : ''}>Discard (বাতিল)</button></div>${aiRunning ? '<div class="small muted">Writing a new version… Confirm/Discard unlock when it finishes. (নতুন সংস্করণ লেখা হচ্ছে)</div>' : ''}</div>`;
  }
  async function confirmPendingStory() {
    // B-03: Confirm uses the same busy set as export — confirming
    // over a single-line regen / attach / improve / AI character /
    // file decode used to corrupt the new project.
    const busy = busyReason();
    if (busy) { st.textContent = `⚠ Wait for the running ${busy} to finish before confirming. (চলমান কাজ শেষ হোক)`; return; }
    const pv = pendingStories[pendingStoryIdx]; if (!pv) return;
    const S = P.story; const { outline } = pv;
    S.title = outline.title || ''; S.hook = outline.hook || '';
    S.seo = seoForCompletedStory(outline, true);
    S.thumb = mergeThumb(S.thumb, outline.thumbnail || null, thumbDirty);
    if (!P.name) { P.name = S.title; saveProjectName(); }
    P.chars = pv.chars; P.scenes = pv.scenes; lastDemoKey = null; P.demoKey = null; resetExportRange(); clearProjectAudio(true);
    // B1: apply the model preset through the same path as Step 1 —
    // rig conversion (stick/round, ghost exempt), village preset +
    // preVillage snapshot/restore, aspect resolve — instead of
    // setting genre/model directly and leaving the old model's rules.
    S.genreMode = 'manual';
    if (MODEL_TYPES[outline.genre]) applyModelType(outline.genre);
    retimeAll(); selScene = 1; selChar = P.chars[0] ? P.chars[0].id : null; t = 0;
    pendingStories = []; pendingStoryIdx = -1;
    refreshAll(); saveAutosave(true); markClean();
    const est = estimateSpokenDuration(P.scenes, stripName);
    log(`✓ "${S.title}" applied — ${P.scenes.length} scenes, ${P.chars.length} characters, estimated length ~${fmt(est.seconds)}${pv.duplicatesRemoved ? ` · ${pv.duplicatesRemoved} repeated line(s) removed` : ''}${pv.qaWarnings.length ? ` · ⚠ ${pv.qaWarnings.join('; ')}` : ''}. (গল্প বসানো হয়েছে)`);
    if (S.withVoice) {
      log('Story applied ✓ — now voicing every line… (এখন ভয়েস হচ্ছে)');
      try {
        const v = await voiceAllLines();
        if (v && v.running) log('Story applied ✓ but voice did not start (another voice job is running) — voice again in step 4. (গল্প ঠিক আছে, ভয়েস আবার করুন)');
        else if (v && v.done < v.total) log(`Story applied ✓ but voice is ${v.done}/${v.total} — the story is safe; voice the rest in step 4. (গল্প ঠিক আছে, বাকি ভয়েস ধাপ ৪-এ করুন)`);
      } catch (err) { log(`Story applied ✓ but voice failed: ${err.message} — the story is safe; voice again in step 4. (গল্প ঠিক আছে, ভয়েস আবার করুন)`); }
    } else {
      log(`✓ "${S.title}" applied — now build the AI voice in step 4. (এখন ধাপ ৪-এ ভয়েস বানান।)`);
    }
  }
  async function runAiStory() {
    if (aiRunning) return; // double-click: one build at a time
    if (voiceState === 'running') { st.textContent = '⚠ Voice generation is running — stop/finish it before generating a story. (ভয়েস চলছে)'; return; }
    const S = P.story;
    aiRunning = true; aiAbort = new AbortController(); const me = aiAbort;
    renderStory(); // B4: Confirm/Discard/Regen disable during the run
    const bar = U.$('.aibar', sp2); // re-query after the re-render
    const syncButtons = () => { const b1 = B('aiStory'); const b2 = B('aiStop'); if (b1) b1.disabled = aiRunning; if (b2) b2.disabled = !aiRunning; };
    syncButtons();
    // Atomic build (BUG-A11): characters, scenes, title/hook/thumbnail/
    // SEO/name are staged locally and committed only after EVERY part
    // succeeds. A failure or Stop at any point leaves the current
    // project exactly as it was — no dangling speaker/cast ids.
    try {
      log('AI is writing the story plan… (গল্পের প্ল্যান)'); bar.style.width = '8%';
      const genreArg = S.genreMode === 'auto' ? (detectGenreKey(S.idea) || 'auto') : P.genre;
      const outline = await aiOutline({ idea: S.idea, genre: genreArg, minutes: S.minutes, lang: S.lang, nChars: S.nChars, model: genreArg === 'auto' ? undefined : P.model, episode: P.settings.episode, signal: me.signal }, (n) => log(`Story plan… (${n})`));
      if (me.signal.aborted) throw new Error('Stopped (থামানো হয়েছে)');
      if (!outline.characters || !outline.parts) throw new Error('The AI reply was incomplete — please try again.');
      const chars = [];
      outline.characters.slice(0, 5).forEach((c, i) => { chars.push(charFromAi(c, i, chars, outline.model)); });
      // Speaker lookup is exact-name only and never invents a character
      // past the requested count (BUG-A10); unknown names are narrator.
      const byName = (nm) => {
        const n = String(nm || '').trim();
        if (!n || /narrator|ন্যারেটর|বর্ণনা/i.test(n)) return null;
        return chars.find((c) => c.name === n) || null;
      };
      const out = [baseScene({ type: 'title', text: outline.title || 'গল্প', emotion: outline.hook || '' })];
      const stt = { prevTail: '', lastBg: '', lastLight: '', prevCastIds: [] };
      const qaParts = [];
      for (let pi = 0; pi < outline.parts.length; pi += 1) {
        if (me.signal.aborted) throw new Error('Stopped (থামানো হয়েছে)');
        const target = partTargetLines({ outline, index: pi, minutes: outline.minutes, idea: S.idea });
        log(`AI writing part ${pi + 1}/${outline.parts.length}… (target ~${target.target} lines)`); bar.style.width = `${10 + (pi / outline.parts.length) * 85}%`;
        // eslint-disable-next-line no-await-in-loop
        const part = await aiPart({ outline, index: pi, genre: outline.genre, lang: S.lang, linesPerPart: target.target, minutes: outline.minutes, idea: S.idea, prevTail: stt.prevTail, model: outline.model, episode: P.settings.episode, signal: me.signal }, (n) => log(`Part ${pi + 1}… (${n})`));
        if (me.signal.aborted) throw new Error('Stopped (থামানো হয়েছে)');
        if (part && part._qa) qaParts.push(part._qa);
        ingestPart(part, out, stt, byName, chars, outline.model);
      }
      out.push(baseScene({ type: 'outro' }));
      // Cross-part near-duplicate repair: each part was deduped in
      // cartoon_ai, but a line repeated across parts (or rephrased
      // from an earlier part) only becomes visible here. Story
      // scenes only; title/outro/chat/info and the hook/payoff
      // lines are preserved.
      const crossDedupe = dedupeNearDuplicates(out, {
        textOf: (sc) => stripName(sc.text),
        speakerOf: (sc) => { const ch = chars.find((c) => c.id === sc.speaker); return ch ? ch.name : 'narrator'; },
        eligible: (sc) => sc.type === 'story',
        distinctTokens: chars.map((c) => c.name),
      });
      const finalScenes = crossDedupe.kept;
      const duplicatesRemoved = qaParts.reduce((n, q) => n + (q.duplicatesRemoved || 0), 0) + crossDedupe.removed.length;
      // ── preview point: story staged, project NOT touched yet ──
      // Confirm applies it; Regenerate adds another version; Discard
      // drops previews. Failure/Stop above also leaves project intact.
      const qaNarrator = qaParts.reduce((n, q) => n + (q.narratorLines || 0), 0);
      const warnBn = { 'too-few-lines': 'a part has fewer lines than the target', 'too-many-lines': 'a part has more lines than the target', 'continuation-failed': 'extra lines could not be fetched for a part', 'explicit-count-too-few-for-duration': 'line count is low for the duration', 'explicit-count-too-many-for-duration': 'line count is high for the duration' };
      const qaWarnings = [...new Set(qaParts.flatMap((q) => q.warnings || []))].map((w) => warnBn[w] || w);
      pendingStories.push({ outline, chars, scenes: finalScenes, duplicatesRemoved, qaWarnings, qaNarrator });
      pendingStoryIdx = pendingStories.length - 1;
      bar.style.width = '100%';
      const storyEst = estimateSpokenDuration(finalScenes, stripName);
      renderStory();
      log(`📖 Preview ready: "${outline.title || ''}" — ${MODEL_TYPES[outline.genre] ? MODEL_TYPES[outline.genre].bn : outline.genre}, ~${outline.minutes} min, ${chars.length} characters, ${finalScenes.length} scenes, estimated length ~${fmt(storyEst.seconds)}. Confirm to use it, or Regenerate for another version. Your current project is unchanged. (প্রিভিউ তৈরি — Confirm করলে বসবে)`);
    } catch (err) {
      // Nothing was committed: the previous project is untouched,
      // including its SEO (a failed re-run keeps the good SEO).
      log(isStoppedError(err) || me.signal.aborted
        ? 'Stopped — your current project was not changed. (থামানো হয়েছে, প্রজেক্ট আগের মতোই আছে)'
        : `Problem: ${err.message} — your current project was not changed.`);
    } finally {
      aiRunning = false;
      if (aiAbort === me) aiAbort = null;
      renderStory(); // B4: preview buttons unlock again
      syncButtons();
      setTimeout(() => { const b = U.$('.aibar', sp2); if (b) b.style.width = '0'; }, 1500);
    }
  }
  function ingestPart(part, out, stt, byName, chars, model) {
  const village = (model || P.model) === 'village';
  (part.scenes || []).forEach((scn) => {
          const lines = (scn.lines || []).filter((l) => l && l.text);
          if (scn.type === 'chat' && scn.chat) {
            const bg = BGS[scn.bg] ? scn.bg : stt.lastBg || 'yard'; const light = LIGHTS[scn.light] ? scn.light : 'day';
            const castSeen = new Set();
            const castIn = (scn.cast || []).map((k) => byName(k.name)).filter((ch) => ch && !castSeen.has(ch.id) && castSeen.add(ch.id));
            const cast = (castIn.length ? castIn : chars.slice(0, 1)).map((ch) => ({ cid: ch.id, x: 0.5, expr: 'sad', pose: 'phone', dir: 1, enter: 'none' }));
            stt.lastLight = light; stt.prevCastIds = cast.map((k) => k.cid);
            const messages = (Array.isArray(scn.chat.messages) ? scn.chat.messages : []).filter((m) => m && m.text).slice(0, 5)
              .map((m) => ({ name: String(m.name || 'আমি'), text: String(m.text), mine: !!m.mine || m.name === 'আমি' }));
            const text = lines.map((l) => l.text).join(' ');
            out.push(baseScene({
              type: 'chat', text, speaker: '', emotion: (lines[0] && lines[0].emotion) || '', bg, light, cast, trans: 'cut',
              chat: { kind: scn.chat.kind === 'single' ? 'single' : 'group', title: String(scn.chat.title || ''), members: String(scn.chat.members || ''), messages },
            }));
            stt.lastBg = bg; const ll = lines[lines.length - 1]; if (ll) stt.prevTail = ll.text;
            return;
          }
          if (scn.type === 'info' && scn.info) { const il = Array.isArray(scn.info.lines) ? scn.info.lines.join('\n') : String(scn.info.lines || ''); const text = lines.map((l) => l.text).join(' '); out.push(baseScene({ type: 'info', text, emotion: (lines[0] && lines[0].emotion) || '', info: { title: scn.info.title || '', layout: LAYOUTS[scn.info.layout] ? scn.info.layout : 'icons', lines: il } })); stt.prevCastIds = []; return; }
          const bg = BGS[scn.bg] ? scn.bg : stt.lastBg || 'yard'; const light = LIGHTS[scn.light] ? scn.light : 'day';
          const castIn = (scn.cast || []).map((k) => ({ ch: byName(k.name), expr: EXPR.includes(k.expr) ? k.expr : 'neutral', pose: POSES.includes(k.pose) ? k.pose : 'idle', enter: ['left', 'right', 'exitL', 'exitR'].includes(k.enter) ? k.enter : 'none' })).filter((k) => k.ch); // C4: staged enter preserved
          lines.forEach((l, li) => {
            const spk = byName(l.speaker);
            // Speaker first, then the rest of the cast, capped at 3: the
            // speaker of THIS line can never be sliced out of their own
            // scene (BUG-A9).
            let cast = [];
            const seenCid = new Set();
            const pushCast = (cid, expr, pose, enter) => {
              if (seenCid.has(cid)) return; seenCid.add(cid);
              // C4: keep the staged entrance; a character who was not
              // in the previous scene walks in from their side.
              const staged = enter && enter !== 'none' ? enter
                : stt.prevCastIds.length && !stt.prevCastIds.includes(cid) && cast.length > 0 ? (cast.length % 2 ? 'right' : 'left') : 'none';
              cast.push({ cid, x: 0.5, expr, pose, dir: 1, enter: staged });
            };
            const linePose = lineActionPose(l.emotion, l.text) || (spk && scn.action ? lineActionPose('', scn.action) : null);
            const lineExpr = emotionToExpr(l.emotion, l.text);
            if (spk) { const own = castIn.find((k) => k.ch.id === spk.id); pushCast(spk.id, lineExpr || (own ? own.expr : 'neutral'), linePose || (own && own.pose !== 'idle' ? own.pose : 'talk'), own ? own.enter : 'none'); }
            // EVERYONE present in this line stays in frame: mentioned
            // characters (even if AI cast forgot them), AI present
            // list, and the other speaker as listener. No cap slice.
            chars.forEach((ch) => { if ((!spk || ch.id !== spk.id) && mentionsName(l.text, ch.name)) { const own = castIn.find((k) => k.ch.id === ch.id); pushCast(ch.id, own ? own.expr : 'neutral', own ? own.pose : 'idle', own ? own.enter : 'none'); } });
            if (li === 0) castIn.forEach((k) => pushCast(k.ch.id, k.expr, k.pose, k.enter));
            if (spk) { const other = lines.map((x) => byName(x.speaker)).find((ch) => ch && ch.id !== spk.id); if (other) { const own = castIn.find((k) => k.ch.id === other.id); pushCast(other.id, own ? own.expr : 'neutral', own ? own.pose : 'idle', own ? own.enter : 'none'); } }
            if (!cast.length && castIn[0]) pushCast(castIn[0].ch.id, castIn[0].expr, castIn[0].pose, castIn[0].enter);
            if (!cast.length && chars[0]) pushCast(chars[0].id, 'neutral', 'idle');
            const s = baseScene({ text: l.text, speaker: village ? '' : spk ? spk.id : '', emotion: l.emotion || '', bg, light, cast, elements: extractSceneElements(l.text, li === 0 ? scn.elements : []), place: scn.place || '', cam: CAMS[scn.cam] ? scn.cam : 'auto', particles: scn.particles || 'auto', sfx: li === 0 && SFX[scn.sfx] ? scn.sfx : 'none', trans: li === 0 ? transitionForChange({ village, prevBg: stt.lastBg, bg, prevLight: stt.lastLight, light }) : 'cut' }); // C7
            relayout(s); out.push(s); stt.prevCastIds = cast.map((k) => k.cid);
          });
          stt.lastBg = bg; stt.lastLight = light; const ll = lines[lines.length - 1]; if (ll) stt.prevTail = ll.text;
        });
  }
  function loadScript(text) { if (busyGuard('building scenes from a script')) return; const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean); if (!lines.length) return; if (!confirmReplaceArmed(`script:${text}`, 'Building scenes from this script')) return; stopPlayback(); resetNarratorPins(); const list = [baseScene({ type: 'title', text: P.story.title || 'গল্প' })]; lines.forEach((l) => { const s = baseScene({ text: l }); applyInfoTag(s); list.push(s); }); list.push(baseScene({ type: 'outro' })); P.scenes = list; lastDemoKey = null; P.demoKey = null; undoStack.length = 0; pendingDeleteId = null; resetExportRange(); list.forEach((s, i) => { if (s.type === 'story') autoDirect(i, true); }); stageAllScenes({ narratorCast: 'auto' }); clips.clear(); if (voiceMode === 'ai') voiceMode = 'none'; invalidateExport(); retimeAll(); selScene = 1; refreshAll(); st.textContent = `✓ ${list.length} scenes built — adjust each one in step 5.`; }
  const applyInfoTag = (s) => {
    const cm = s.text.match(/^\s*\[chat\]\s*(.*)$/i);
    if (cm) {
      const parts = cm[1].split('|'); const title = (parts.shift() || '').trim();
      const messages = parts.join('|').split(';').map((x) => x.trim()).filter(Boolean).map((x) => {
        const mm = x.match(/^([^:：]{1,24})[:：]\s*(.*)$/);
        return mm ? { name: mm[1].trim(), text: mm[2].trim(), mine: mm[1].trim() === 'আমি' } : { name: 'আমি', text: x, mine: true };
      });
      s.type = 'chat'; s.chat = { kind: messages.some((m) => !m.mine) && new Set(messages.filter((m) => !m.mine).map((m) => m.name)).size > 1 ? 'group' : 'single', title, members: '', messages };
      s.text = ''; return;
    }
    const m = s.text.match(/^\s*\[info\]\s*(.*)$/i); if (!m) return; const parts = m[1].split('|'); const title = parts.shift().trim(); const lines = parts.join('|').split(';').map((x) => x.trim()).filter(Boolean).join('\n'); s.type = 'info'; s.info = { title, layout: 'icons', lines }; s.text = '';
  };

  // ═══════════ ③ CHARACTERS ═══════════
  const cp = U.$('[data-p="chars"]', root);
  function avatar(ch, w = 64, h = 84, expr = 'neutral') { const c = U.canvas(w * 2, h * 2); const x = c.getContext('2d'); x.scale(2, 2); drawChar(x, ch, w / 2, h - 2, h / 360, { expr, pose: 'idle', t: 0, cel: P.model === 'village' }); return c.toDataURL(); }
  function renderChars() {
    const ch = charById(selChar) || P.chars[0]; if (ch) selChar = ch.id;
    const longDress = ch && ['sari', 'kameez', 'burka', 'frock', 'lehenga', 'gown', 'kurti', 'coat', 'raincoat'].includes(ch.outfit);
    const hints = [];
    if (ch && ch.ghost) hints.push('Ghost: skin, hair colour and outfit colour are overridden by the ghost look. (ভূতের লুকে এই রংগুলো বদলাবে না।)');
    if (ch && ch.rig === 'stick') hints.push('Mascot: the head stays white, so skin colour has no effect. (মাসকটের মাথা সাদাই থাকবে।)');
    if (ch && ch.hair === 'hijab') hints.push('Hijab colour follows the outfit colour; hair colour has no effect. (হিজাবের রং পোশাকের রং থেকে আসে।)');
    if (longDress) hints.push('Long outfit covers the bottom, so bottom choice/colour is hidden until the outfit changes. (লম্বা পোশাকে নিচের অংশ ঢাকা থাকে।)');
    hints.push('Female adds blush and a softer hairline; pick hair/outfit for the full look. (নারী অপশনে গালে রং ও চুলের লাইন বদলায়।)');
    cp.innerHTML = `<div class="card col"><h3>🎭 Characters (চরিত্র) (${P.chars.length})</h3>
      <div class="row" style="flex-wrap:wrap;gap:6px">${P.chars.map((c) => `<button class="${c.id === selChar ? '' : 'sec'}" data-ch="${c.id}" style="padding:4px;display:flex;flex-direction:column;align-items:center;width:78px"><img src="${avatar(c)}" style="width:64px;height:84px" alt=""><span class="small" style="max-width:70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${U.esc(c.name)}</span></button>`).join('')}</div>
      <label>✨ Build a character with AI (AI দিয়ে চরিত্র)<textarea class="aiDesc" rows="2" placeholder="Example: ৬০ বছরের গ্রামের মাতবর, পাকা দাড়ি, সাদা পাঞ্জাবি, রাগী">${U.esc(aiCharDesc)}</textarea></label><button class="sec small" data-a="aiChar">✨ Build character (চরিত্র বানাও)</button>
      <div class="small muted">Or from a preset (প্রিসেট):</div><div class="row" style="flex-wrap:wrap;gap:4px">${Object.keys(PRESETS).map((k) => `<button class="sec small" data-pre="${k}">+ ${k}</button>`).join('')}</div></div>
    ${ch ? `<div class="card col ced"><h3>✏ ${U.esc(ch.name)}</h3>
      <div class="row" style="align-items:flex-start;gap:10px"><canvas class="bigav" width="300" height="420" style="width:150px;height:210px;background:#f3efe6;border-radius:12px"></canvas>
      <div class="col" style="flex:1;gap:6px"><label>Name (নাম)<input data-f="name" value="${U.esc(ch.name)}"></label><label>Type (ধরন)<select data-f="rig"><option value="round" ${ch.rig !== 'stick' ? 'selected' : ''}>Round-head cartoon (গোল-মাথা)</option><option value="stick" ${ch.rig === 'stick' ? 'selected' : ''}>Mascot (white head, stick body · মাসকট)</option></select></label><label>Age (বয়স)<select data-f="age">${opt(AGES, ch.age, { baby: 'Baby (বেবি)', child: 'Child (শিশু)', teen: 'Teen (কিশোর)', adult: 'Adult (প্রাপ্তবয়স্ক)', old: 'Old (বৃদ্ধ)' })}</select></label>${ch.rigAuto === false ? `<div class="small muted">Type is fixed by you — model switches will not change this character. <button class="sec small" data-a="rigAuto">Follow model again (মডেল অনুযায়ী)</button></div>` : ''}<label class="chk"><input type="checkbox" data-f="female" ${ch.female ? 'checked' : ''}> Female (নারী — blush + female voice)</label><label>Preview expression (এক্সপ্রেশন)<select class="tryE">${opt(EXPR, previewExpr, EXPR_BN)}</select></label></div></div>
      <div class="small muted">Skin colour (গায়ের রং)${ch.ghost ? ' — hidden while Ghost is on (ভূত থাকলে দেখা যাবে না)' : ch.rig === 'stick' ? ' — mascot head is always white (মাসকটের মাথা সাদা)' : ''}</div><div class="row" style="gap:4px">${SKINS.map((s) => `<button data-skin="${s}" ${ch.ghost || ch.rig === 'stick' ? 'disabled' : ''} style="width:30px;height:30px;padding:0;border-radius:50%;background:${s};border:${s === ch.skin ? '3px solid #111' : '1px solid #999'}"></button>`).join('')}<input type="color" data-f="skin" value="${ch.skin}" ${ch.ghost || ch.rig === 'stick' ? 'disabled' : ''}></div>
      <div class="row"><label style="flex:1">Hair (চুল)<select data-f="hair">${opt(HAIR, ch.hair, { short: 'Short (ছোট)', side: 'Side part (সিঁথি)', curly: 'Curly (কোঁকড়া)', spiky: 'Spiky (খাড়া)', bald: 'Bald (টাক)', long: 'Long (লম্বা)', bun: 'Bun (খোঁপা)', braid: 'Braid (বেণী)', hijab: 'Hijab (হিজাব)', ghost: 'Ghost loose hair (ভূতের চুল)', mohawk: 'Mohawk (মোহক)', ponytail: 'Ponytail (ঝুঁটি)', twintails: 'Twin tails (দুই ঝুঁটি)', bob: 'Bob cut (বব কাট)', afro: 'Afro (আফ্রো)', wavy: 'Wavy (ঢেউ খেলানো)', undercut: 'Undercut (আন্ডারকাট)', topknot: 'Top knot (উপরে খোঁপা)' })}</select></label><label>Colour (রং)<input type="color" data-f="hairColor" value="${ch.hairColor}" ${ch.ghost || ch.hair === 'hijab' ? 'disabled' : ''}></label></div>
      <div class="row"><label style="flex:1">Outfit (পোশাক)<select data-f="outfit">${opt(OUTFITS, ch.outfit, { shirt: 'Shirt (শার্ট)', tshirt: 'T-shirt (টি-শার্ট)', panjabi: 'Panjabi (পাঞ্জাবি)', vest: 'Vest (স্যান্ডো গেঞ্জি)', suit: 'Suit (স্যুট)', sari: 'Sari (শাড়ি)', kameez: 'Salwar-kameez (কামিজ)', burka: 'Burka (বোরকা)', frock: 'Frock (ফ্রক)', school: 'School dress (স্কুল ড্রেস)', hoodie: 'Hoodie (হুডি)', jacket: 'Jacket (জ্যাকেট)', coat: 'Long coat (লম্বা কোট)', sweater: 'Sweater (সোয়েটার)', jersey: 'Jersey (জার্সি)', apron: 'Apron (অ্যাপ্রন)', doctorcoat: 'Doctor coat (ডাক্তারের কোট)', police: 'Police uniform (পুলিশের পোশাক)', army: 'Army uniform (সৈনিকের পোশাক)', raincoat: 'Raincoat (রেইনকোট)', lehenga: 'Lehenga (লেহেঙ্গা)', gown: 'Gown (গাউন)', kurti: 'Kurti (কুর্তি)', blazer: 'Blazer (ব্লেজার)', sareeBlouse: 'Sari drape (শাড়ির আঁচল)' })}</select></label><label>Colour (রং)<input type="color" data-f="top" value="${ch.top}" ${ch.ghost ? 'disabled' : ''}></label></div>
      <div class="row"><label style="flex:1">Bottom (নিচে)<select data-f="bottom" ${longDress ? 'disabled' : ''}>${opt(BOTTOMS, ch.bottom, { lungi: 'Lungi (লুঙ্গি)', pants: 'Pants (প্যান্ট)', shorts: 'Shorts (হাফপ্যান্ট)', pajama: 'Pajama (পায়জামা)', jeans: 'Jeans (জিন্স)', cargo: 'Cargo pants (কার্গো)', skirt: 'Skirt (স্কার্ট)', salwar: 'Salwar (সালোয়ার)', dhoti: 'Dhoti (ধুতি)', leggings: 'Leggings (লেগিংস)' })}</select></label><label>Colour (রং)<input type="color" data-f="bottomColor" value="${ch.bottomColor}" ${longDress ? 'disabled' : ''}></label></div>
      <div class="small muted">${hints.join('<br>')}</div>
      <div class="row"><label style="flex:1">Beard/moustache (দাড়ি-গোঁফ)<select data-f="beard">${opt(BEARDS, ch.beard, { none: 'None (নেই)', mustache: 'Moustache (গোঁফ)', beard: 'Beard (দাড়ি)', white: 'White beard (সাদা দাড়ি)', goatee: 'Goatee (ছাগল দাড়ি)', longbeard: 'Long beard (লম্বা দাড়ি)', stubble: 'Stubble (খোঁচা দাড়ি)' })}</select></label><label style="flex:1">Gamcha (গামছা)<select data-f="gamcha">${opt(['none', 'head', 'shoulder'], ch.gamcha, { none: 'None (নেই)', head: 'On head (মাথায়)', shoulder: 'On shoulder (কাঁধে)' })}</select></label></div>
      <div class="row"><label class="chk"><input type="checkbox" data-f="glasses" ${ch.glasses ? 'checked' : ''}> Glasses (চশমা)</label><label class="chk"><input type="checkbox" data-f="bindi" ${ch.bindi ? 'checked' : ''}> Bindi (টিপ)</label><label class="chk"><input type="checkbox" data-f="ghost" ${ch.ghost ? 'checked' : ''}> Ghost (ভূত)</label><label style="flex:1">In hand (হাতে)<select data-f="prop">${opt(PROPS, ch.prop || 'none', { none: 'Nothing (কিছু না)', redpen: 'Red pen (লাল কলম)', book: 'Book (বই)', envelope: 'Letter envelope (চিঠির খাম)', phone: 'Phone (ফোন)', basket: 'Basket (ঝুড়ি)', lathi: 'Walking stick (লাঠি)', torch: 'Torch (টর্চ)', mic: 'Microphone (মাইক)', bat: 'Cricket bat (ব্যাট)', cup: 'Tea cup (চায়ের কাপ)', money: 'Money (টাকা)', flower: 'Flower (ফুল)', sword: 'Sword (তরবারি)', wand: 'Magic wand (জাদুর কাঠি)', stethoscope: 'Stethoscope (স্টেথোস্কোপ)', camera: 'Camera (ক্যামেরা)', guitar: 'Guitar (গিটার)' })}</select></label></div>
      <div class="row"><label style="flex:1">Body (শরীর)<select data-f="body">${opt(BODIES, ch.body || 'normal', { slim: 'Slim (চিকন)', normal: 'Normal (সাধারণ)', strong: 'Strong (শক্তপোক্ত)', round: 'Round (মোটা)' })}</select></label><label style="flex:1">Height (উচ্চতা)<select data-f="height">${opt(HEIGHTS, ch.height || 'normal', { short: 'Short (খাটো)', normal: 'Normal (সাধারণ)', tall: 'Tall (লম্বা)' })}</select></label><label style="flex:1">Species (প্রজাতি)<select data-f="species">${opt(SPECIES, ch.species || 'human', { human: 'Human (মানুষ)', cat: 'Cat (বিড়াল)', dog: 'Dog (কুকুর)', cow: 'Cow (গরু)', goat: 'Goat (ছাগল)', bird: 'Bird (পাখি)', robot: 'Robot (রোবট)', alien: 'Alien (এলিয়েন)' })}</select></label></div>
      <div class="row"><label style="flex:1">Face shape (মুখের গড়ন)<select data-f="faceShape">${opt(FACE_SHAPES, ch.faceShape || 'round', { round: 'Round (গোল)', oval: 'Oval (ডিম্বাকার)', square: 'Square (চারকোণা)', long: 'Long (লম্বা)' })}</select></label><label style="flex:1">Eyes (চোখ)<select data-f="eyes">${opt(EYE_STYLES, ch.eyes || 'round', { round: 'Round (গোল)', almond: 'Almond (টানা)', big: 'Big (বড়)', small: 'Small (ছোট)', dot: 'Dot (বিন্দু)' })}</select></label><label style="flex:1">Brows (ভ্রু)<select data-f="brows">${opt(BROW_STYLES, ch.brows || 'normal', { normal: 'Normal (সাধারণ)', thick: 'Thick (মোটা)', thin: 'Thin (চিকন)', arched: 'Arched (বাঁকা)', straight: 'Straight (সোজা)' })}</select></label><label style="flex:1">Nose (নাক)${noseDead(ch.species) ? ' — species nose is fixed (প্রজাতির নাক নির্দিষ্ট)' : ''}<select data-f="nose" ${noseDead(ch.species) ? 'disabled' : ''}>${opt(NOSE_STYLES, ch.nose || 'small', { small: 'Small (ছোট)', pointed: 'Pointed (খাড়া)', broad: 'Broad (চওড়া)', button: 'Button (গোল)' })}</select></label></div>
      <div class="row"><label style="flex:1">Hat (টুপি/মাথার সাজ)<select data-f="hat">${opt(HATS, ch.hat || 'none', { none: 'None (নেই)', cap: 'Cap (ক্যাপ)', tupi: 'Tupi (টুপি)', straw: 'Straw hat (খড়ের টুপি)', crown: 'Crown (মুকুট)', helmet: 'Helmet (হেলমেট)', headband: 'Headband (হেডব্যান্ড)', flower: 'Flower (ফুল)', turban: 'Turban (পাগড়ি)', chef: 'Chef hat (রাঁধুনির টুপি)', witch: 'Witch hat (ডাইনির টুপি)' })}</label><label>Hat colour (রং)${hatColorDead(ch.hat) && ch.hat && ch.hat !== 'none' ? ' — this hat has a fixed colour' : ''}<input type="color" data-f="hatColor" value="${ch.hatColor || '#2a7a8c'}" ${hatColorDead(ch.hat) ? 'disabled' : ''}></label><label style="flex:1">Glasses style (চশমার ধরন)<select data-f="glassesStyle" ${ch.glasses ? '' : 'disabled'}>${opt(GLASSES_STYLES, ch.glassesStyle || 'round', { round: 'Round (গোল)', square: 'Square (চারকোণা)', sunglasses: 'Sunglasses (রোদ চশমা)', star: 'Star (তারা)' })}</select></label></div>
      <div class="row"><label style="flex:1">Earrings (কানের দুল)<select data-f="earrings">${opt(EARRINGS, ch.earrings || 'none', { none: 'None (নেই)', stud: 'Stud (ছোট)', hoop: 'Hoop (রিং)', jhumka: 'Jhumka (ঝুমকা)' })}</select></label><label style="flex:1">Necklace (গলার হার)<select data-f="necklace">${opt(NECKLACES, ch.necklace || 'none', { none: 'None (নেই)', chain: 'Gold chain (সোনার চেইন)', pendant: 'Pendant (লকেট)', pearl: 'Pearl (মুক্তা)' })}</select></label><label style="flex:1">Shoes (জুতা)<select data-f="shoes">${opt(SHOES, ch.shoes || 'shoe', { shoe: 'Shoe (জুতা)', bare: 'Barefoot (খালি পা)', sandal: 'Sandal (স্যান্ডেল)', sneaker: 'Sneaker (স্নিকার)', boot: 'Boot (বুট)', heel: 'Heel (হিল)' })}</select></label><label>Shoe colour (রং)${shoeColorDead(ch.shoes) ? ' — no shoe to colour' : ''}<input type="color" data-f="shoeColor" value="${ch.shoeColor || '#3b2a20'}" ${shoeColorDead(ch.shoes) ? 'disabled' : ''}></label></div>
      <div class="row"><label style="flex:1">🎙 AI voice (ভয়েস)<select data-f="voice"><optgroup label="Male (পুরুষ)">${opt(VOICES.male, ch.voice)}</optgroup><optgroup label="Female (নারী)">${opt(VOICES.female, ch.voice)}</optgroup></select></label><button class="sec small" data-a="hear" style="align-self:flex-end">▶ Listen (শুনুন)</button></div>
      <label>Voice style (কণ্ঠের ধরন)<input data-f="voiceStyle" value="${U.esc(ch.voiceStyle || '')}" placeholder="Example: বয়স্ক, ভারী, রাগী"></label>
      <div class="row" style="flex-wrap:wrap"><button class="sec small" data-a="dupChar">⧉ Copy (কপি)</button><button class="sec small" data-a="libSave">💾 Save to library (লাইব্রেরি)</button><button class="sec small" data-a="libLoad">📂 From library (লাইব্রেরি থেকে)</button><button class="sec small" data-a="delChar" ${P.chars.length <= 1 ? 'disabled title="The last character cannot be deleted (শেষ চরিত্র মোছা যাবে না)"' : ''}>✕ Delete (মুছুন)</button>${P.chars.length <= 1 ? '<span class="small muted">Last character — add another before deleting this one. (শেষ চরিত্র)</span>' : ''}</div></div>` : ''}`;
    const big = U.$('.bigav', cp); const paintBig = () => { if (!big || !ch) return; const x = big.getContext('2d'); x.clearRect(0, 0, 300, 420); drawChar(x, ch, 150, 405, 1.12, { expr: U.$('.tryE', cp).value, pose: 'idle', t: 0.4, cel: P.model === 'village' }); }; paintBig();
    U.$$('[data-ch]', cp).forEach((b) => { b.onclick = () => { selChar = b.dataset.ch; renderChars(); }; });
    const descEl = U.$('.aiDesc', cp); if (descEl) descEl.oninput = (e) => { aiCharDesc = e.target.value; };
    U.$$('[data-pre]', cp).forEach((b) => { b.onclick = () => { const pr = PRESETS[b.dataset.pre]; const c2 = newChar({ ...pr, rig: pr.rig || (P.model === 'explainer' && !pr.ghost ? 'stick' : 'round'), name: uniqueCharName(b.dataset.pre, P.chars.map((x) => x.name)), voice: castVoiceForCharacter({ ...pr, name: b.dataset.pre }, P.chars.map((x) => x.voice), P.settings.narratorVoice).voice, voiceStyle: presetVoiceStyle(b.dataset.pre, pr) }); P.chars.push(c2); selChar = c2.id; invalidateExport(); const sc0 = vis()[selScene] && vis()[selScene].type === 'story' ? vis()[selScene] : vis().find((s) => s.type === 'story'); let castNote = 'Add them to a scene cast in step 5 to see them. (ধাপ ৫-এ দৃশ্যে যোগ করুন)'; if (sc0 && !(sc0.cast || []).some((k) => k.cid === c2.id) && (sc0.cast || []).length < 3) { sc0.cast = [...(sc0.cast || []), { cid: c2.id, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }]; relayout(sc0); castNote = 'Added to the current scene cast so you can see them — adjust in step 5. (বর্তমান দৃশ্যে যোগ হয়েছে)'; } renderChars(); renderScenes(); draw(); st.textContent = `✓ ${c2.name} added with voice style “${c2.voiceStyle}”. ${castNote}`; }; });
    U.$$('[data-skin]', cp).forEach((b) => { b.onclick = () => { ch.skin = b.dataset.skin; invalidateExport(); renderChars(); draw(); }; });
    B('aiChar').onclick = async (e) => { const d = U.$('.aiDesc', cp).value.trim(); if (!d || aiCharRunning) return; aiCharRunning = true; e.target.disabled = true; st.textContent = 'AI is designing the character…'; try { const j = await aiCharacter(d, (n) => { st.textContent = `AI character… (${n})`; }); const c2 = charFromAi(j, P.chars.length); P.chars.push(c2); selChar = c2.id; aiCharDesc = ''; invalidateExport(); renderChars(); renderScenes(); st.textContent = `✓ ${c2.name} created`; } catch (err) { st.textContent = `Problem: ${err.message}`; } finally { aiCharRunning = false; e.target.disabled = false; } };
    const ced = U.$('.ced', cp);
    if (ced) {
      ced.addEventListener('input', (e) => { const f = e.target.dataset.f; if (!f) { if (e.target.classList.contains('tryE')) { previewExpr = e.target.value; paintBig(); } return; } ch[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; invalidateExport(); if (f === 'rig') ch.rigAuto = false; if (f === 'voice' || f === 'voiceStyle') { retimeAll(); draw(); return; } /* stale clip gated by currentClip, revives if edited back (C-1) */ paintBig(); draw(); });
      ced.addEventListener('change', (e) => {
        const f = e.target.dataset.f; if (!f || f === 'voiceStyle') return; invalidateExport();
        if (f === 'female') {
          // Female toggle is real: beard off + voice from the female
          // pool (and back), not blush only (BUG-A12).
          if (ch.female) { ch.beard = 'none'; if (!VOICES.female.includes(ch.voice)) ch.voice = pickUnusedVoice(VOICES.female, P.chars.filter((x) => x.id !== ch.id).map((x) => x.voice)); }
          else if (!VOICES.male.includes(ch.voice)) ch.voice = pickUnusedVoice(VOICES.male, P.chars.filter((x) => x.id !== ch.id).map((x) => x.voice));
        }
        if (f === 'name') {
          const others = P.chars.filter((x) => x.id !== ch.id).map((x) => x.name);
          const unique = uniqueCharName(ch.name, others);
          if (unique !== ch.name) { ch.name = unique; U.toast(`Name already used — renamed to ${unique} (নাম বদলে দেওয়া হলো)`); }
        }
        renderChars(); renderScenes();
      });
      const rigAutoBtn = B('rigAuto');
      if (rigAutoBtn) rigAutoBtn.onclick = () => { invalidateExport(); ch.rigAuto = true; if (!ch.ghost) ch.rig = P.model === 'explainer' ? 'stick' : 'round'; renderChars(); renderScenes(); draw(); };
      B('hear').onclick = () => previewVoice(ch.voice, ch.voiceStyle, `আমি ${ch.name}। এইটা আমার গলা।`);
      B('dupChar').onclick = () => { invalidateExport(); const c2 = { ...ch, id: newChar().id, name: uniqueCharName(ch.name, P.chars.map((x) => x.name)), voice: pickUnusedVoice(ch.female ? VOICES.female : VOICES.male, P.chars.map((x) => x.voice), P.chars.length) }; P.chars.push(c2); selChar = c2.id; renderChars(); renderScenes(); };
      B('delChar').onclick = () => { if (P.chars.length <= 1) { U.toast('The last character cannot be deleted (শেষ চরিত্র মোছা যাবে না)'); return; } if (!window.confirm(`Delete ${ch.name}? Their lines become narrator lines. (মুছে ফেলবেন?)`)) return; pushUndo(`delete character ${ch.name}`); invalidateExport(); P.chars = P.chars.filter((c) => c.id !== ch.id); P.scenes.forEach((s) => { s.cast = s.cast.filter((k) => k.cid !== ch.id); if (s.speaker === ch.id) s.speaker = ''; }); selChar = P.chars[0].id; renderChars(); renderScenes(); draw(); };
      B('libSave').onclick = () => { let lib = []; try { lib = JSON.parse(localStorage.getItem('cartoonChars') || '[]'); } catch { lib = []; } lib = lib.filter((c) => c.name !== ch.name); lib.push(ch); const droppedLib = Math.max(0, lib.length - 60); try { localStorage.setItem('cartoonChars', JSON.stringify(lib.slice(-60))); U.toast(droppedLib ? `Saved to library ✓ (oldest ${droppedLib} removed — library keeps 60)` : 'Saved to library ✓ (লাইব্রেরিতে রাখা হলো)'); } catch { U.toast('Could not save'); } };
      B('libLoad').onclick = () => { let lib = []; try { lib = JSON.parse(localStorage.getItem('cartoonChars') || '[]'); } catch { lib = []; } if (!lib.length) { U.toast('Library is empty (লাইব্রেরি খালি)'); return; } const name = prompt(`Which character? Type a name or its number:\n${lib.map((c, i) => `${i + 1}. ${c.name}`).join('\n')}`, lib[lib.length - 1].name); if (name == null) return; const f = lib[Number(name) - 1] || lib.find((c) => c.name.toLowerCase() === String(name).trim().toLowerCase()); if (!f) { U.toast('No library character with that name/number (পাওয়া যায়নি)'); return; } const look = sanitizeLook(f); const pool = look.female ? VOICES.female : VOICES.male; const c2 = newChar({ ...look, rig: f.rig === 'stick' ? 'stick' : 'round', rigAuto: f.rigAuto, name: uniqueCharName(f.name, P.chars.map((x) => x.name)), voice: pool.includes(f.voice) && !P.chars.some((x) => x.voice === f.voice) ? f.voice : pickUnusedVoice(pool, P.chars.map((x) => x.voice)), voiceStyle: f.voiceStyle || '', role: f.role || '' }); P.chars.push(c2); selChar = c2.id; renderChars(); renderScenes(); };
    }
  }

  // ═══════════ ④ VOICE ═══════════
  const vp = U.$('[data-p="voice"]', root);
  async function makeClip(sc, signal, onNote) {
    // Capture text/voice/key BEFORE the await (audit-2 #1): editing
    // the line while it voices must leave the clip stale, never store
    // old audio under the new key.
    const v = voiceFor(sc); const text = stripName(sc.text); const capturedKey = clipKey(sc);
    const ab = P.model === 'village' ? await ttsPinnedNarrator(text, v.voice, v.style, signal, onNote) : await tts(text, v.voice, v.style, signal, onNote);
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    try {
      const buf = await ac.decodeAudioData(ab);
      if (vis().includes(sc)) { const env2 = envelope(buf); clips.set(sc.id, { buf, env: env2, audible: audibleClipRange(env2, buf.duration), key: capturedKey }); }
    } finally { ac.close(); }
  }
  const previewCache = new Map(); const previewInFlight = new Map();
  async function previewVoice(vname, style, text, opts = {}) {
    if (!hasVoiceSource()) { st.textContent = '✗ No voice key — add a Gemini or Azure Speech key on the API Settings (/api) page (vault voice also works on Pro/included plans).'; return; }
    // Cache + dedupe (audit-2 #9): repeated Listen clicks and
    // double-clicks must not spend quota again for the same line.
    const cacheKey = `${opts.pinned ? 'pinned|' : ''}${vname}|${style}|${text}`;
    if (previewInFlight.has(cacheKey)) return previewInFlight.get(cacheKey);
    const run = (async () => { try { st.textContent = 'Generating voice… (ভয়েস হচ্ছে)'; const ab = previewCache.has(cacheKey) ? previewCache.get(cacheKey).slice(0) : await (opts.pinned ? ttsPinnedNarrator(text, vname, style) : tts(text, vname, style)); if (!previewCache.has(cacheKey)) previewCache.set(cacheKey, ab.slice(0)); if (previewAc) { previewAc.close(); previewAc = null; } const ac = new (window.AudioContext || window.webkitAudioContext)(); previewAc = ac; try { if (ac.state === 'suspended' && ac.resume) await ac.resume(); const buf = await ac.decodeAudioData(ab); const src = ac.createBufferSource(); src.buffer = buf; const { mix } = makeMix(ac); src.connect(mix); src.onended = () => { if (previewAc === ac) previewAc = null; ac.close(); }; src.start(); st.textContent = `▶ ${vname}`; } catch (err) { if (previewAc === ac) previewAc = null; ac.close(); throw err; } } catch (err) { st.textContent = err.message === 'NO_KEY' ? 'AI voice needs a Gemini or Azure Speech key — add one on the API Settings (/api) page (vault voice also works on Pro/included plans).' : `Problem: ${err.message}`; } })();
    previewInFlight.set(cacheKey, run);
    try { return await run; } finally { previewInFlight.delete(cacheKey); }
  }
  function renderVoice() {
    const hasKey = hasVoiceSource(); const need = vis().filter((s) => (s.type === 'story' || s.type === 'info' || s.type === 'chat') && stripName(s.text).trim()); const done = need.filter((s) => currentClip(s)).length; const stale = need.filter((s) => clips.has(s.id) && !currentClip(s)).length;
    // Unedited demo lines attach pre-made voice at zero spend, so
    // Voice-all stays usable for them even with no voice key at all.
    const premadeTodo = planVoiceAllLines(need.filter((s) => !currentClip(s)), currentDemoVoiceKey(), stripName).premade.length;
    // Honest key picture: own + admin from the browser, vault healthy
    // count from the server (counts only). Refreshed at most every 30s;
    // until it lands the banner says "যাচাই হচ্ছে", never a made-up number.
    if (hasKey && !vaultKeyInfoLoading && Date.now() - vaultKeyInfoAt > 30000) {
      vaultKeyInfoLoading = true;
      voiceKeyInfo().then((info) => { vaultKeyInfo = info; vaultKeyInfoAt = Date.now(); vaultKeyInfoLoading = false; vaultKeyInfoFailed = false; const m = vaultBannerModel(info, null); if (m.vaultHealthy !== null) { if (lastVaultHealthySeen !== null && m.vaultHealthy !== lastVaultHealthySeen) prevVaultHealthy = lastVaultHealthySeen; lastVaultHealthySeen = m.vaultHealthy; } const ae = document.activeElement; if (!vp.hidden && !(ae && vp.contains(ae) && /INPUT|SELECT|TEXTAREA/.test(ae.tagName))) renderVoice(); }).catch(() => { vaultKeyInfoLoading = false; vaultKeyInfoFailed = true; vaultKeyInfoAt = Date.now(); });
    }
    const info = vaultKeyInfo;
    const bp = info && info.byProvider ? info.byProvider : null;
    // Consistent counts via vaultBannerModel(): the displayed total is
    // always exactly own + admin + vaultHealthy, and no total is shown
    // until every part is known (first load used to show নিজের 0 yet
    // মোট 25 from a half-loaded picture). Parked vault keys (quota /
    // auth cooldown) are explained, so a healthy-count drop such as
    // 24 → 21 reads as temporary parking, not lost keys.
    const vm = vaultBannerModel(info, prevVaultHealthy);
    const splitText = bp && bp.gemini && bp.azure && [bp.gemini.own, bp.gemini.admin, bp.azure.own, bp.azure.admin].every((v) => Number.isFinite(Number(v)))
      ? ` (Gemini: yours ${bp.gemini.own} + admin ${bp.gemini.admin}; Azure: yours ${bp.azure.own} + admin ${bp.azure.admin})`
      : '';
    const vaultNote = !vm.ready ? ''
      : info.vaultAllowed === false ? ' Vault voice is Pro/included only — so the vault is not counted in the total.'
      : !vm.vaultInPlan ? ' There is no vault in this mode.'
      : vm.vaultHealthy === null ? ' A vault exists, but its healthy count could not be verified — so no total is shown.'
      : `${vm.parked ? ` ${vm.parked} more vault key(s) are parked/unhealthy right now (quota or auth cooldown) — they return on their own when healthy, so the healthy count can move between checks; no key is lost.` : ''}${vm.dropped ? ` Healthy count is ${vm.dropped} lower than the last check — those keys are temporarily parked and the count rises again when they return.` : ''}`;
    const keyText = !vm.ready || vm.own === null || vm.admin === null
      ? (vaultKeyInfoFailed ? 'key counts could not be verified right now — voicing still tries every available key/source. (যাচাই হয়নি)' : 'verifying key counts… (no total until every part is verified · যাচাই হচ্ছে)')
      : `yours ${vm.own} + admin ${vm.admin}${vm.vaultInPlan && vm.vaultHealthy !== null ? ` + vault healthy ${vm.vaultHealthy}` : ''}${vm.total !== null ? ` = total ${vm.total}` : ''}${splitText}.${vaultNote}`;
    // Honest order (audit C-8): the engine ROTATES across all entries
    // (earliest-ready first) for speed — vault/admin keys are not a
    // last-resort safety net, and the banner must not claim they are.
    const orderText = info && info.vaultInPlan ? 'Keys/sources rotate (yours, vault and admin together) so more keys means faster voicing; a key that hits quota/auth limits is parked and skipped until it recovers.' : 'Keys/sources rotate (yours and admin together) so more keys means faster voicing; a key that hits quota/auth limits is parked and skipped until it recovers.';
    const est = estimateSpokenDuration(vis(), stripName);
    vp.innerHTML = `<div class="card col"><h3>🎙 AI voice — Gemini + Azure Bangla (ভয়েস)</h3>
      <div class="small" style="padding:8px;border-radius:8px;background:${hasKey ? '#e7f7ec' : '#fdecec'}">${hasKey ? `✓ Voice source: ${keyText} Each character speaks in its own voice (Nabanita/Pradeep/Tanishaa/Bashkar on Azure). ${orderText} (প্রতিটা চরিত্র নিজের কণ্ঠে বলবে।)` : '✗ No voice key found. Add a Gemini key (free from Google AI Studio) or an Azure Speech key + region on the <a href="/api">API Settings</a> page. Vault voice also works on Pro/included plans. Or add your own recorded voice below. (কোনো voice key নেই।)'}</div>
      <div class="row"><label style="flex:1">Narrator voice (ন্যারেটরের কণ্ঠ)<select class="nv"><optgroup label="Male (পুরুষ)">${opt(VOICES.male, P.settings.narratorVoice)}</optgroup><optgroup label="Female (নারী)">${opt(VOICES.female, P.settings.narratorVoice)}</optgroup></select></label><button class="sec small" data-a="hearN" style="align-self:flex-end">▶ Listen (শুনুন)</button></div>
      <label>Narration style (ন্যারেশনের ধরন)<input class="ns" value="${U.esc(P.settings.narratorStyle)}" placeholder="Example: শান্ত গল্পকথক, আবেগী"></label>
      <div class="small muted">Character voices are picked per character in step 3. Delivery follows each line's emotion (আবেগ).</div>
      ${restoredAutosave && !lastDemoKey && need.length && done < need.length ? `<div class="small" style="padding:8px;border-radius:8px;background:#fff7e0;color:#5a4300">↻ After a refresh, generated voice cannot be restored — audio clips are too large for browser storage (localStorage), so only scenes/settings autosave. Nothing is lost from the story: press “Voice all lines” below to re-voice in one click. Demo projects re-attach their pre-made voice automatically. (রিফ্রেশের পর ভয়েস আবার বানাতে হবে)</div>` : ''}
      <div class="small" style="padding:8px;border-radius:8px;background:var(--sf-soft,#f1f5f9)">⏱ Estimated length before voicing: <b>~${fmt(est.seconds)}</b> (${est.lines} lines, ${est.chars} characters) — once the real voice exists, the timeline fits that length.</div>
      <div class="row"><button data-a="genVoice" ${(hasKey || premadeTodo) && voiceState !== 'running' ? '' : 'disabled'}>🎙 Voice all lines (সব লাইনের ভয়েস) (${done}/${need.length})</button><button class="sec" data-a="stopVoice" ${voiceStopVisible(voiceState) ? '' : 'hidden disabled'}>Stop (থামান)</button></div>
      ${premadeTodo ? `<div class="small muted">🎙 ${premadeTodo} unedited demo line(s) will attach pre-made voice — no voice key or limit needed. Only edited or new lines are generated. (ডেমো লাইনে লিমিট খরচ হবে না)</div>` : ''}
      <div class="progress"><div class="vbar"></div></div><div class="small muted vlog">${stale ? `↻ ${stale} line(s) changed after voicing — old voice is NOT used in preview/export; voice again to update. (লাইন বদলেছে, আবার ভয়েস করুন।)` : "Once voiced, each scene's timing fits the voice length automatically."}</div></div>
    <div class="card col"><h3>🎤 Add your own voice (নিজের ভয়েস)</h3><input type="file" accept="audio/*" class="vIn"><div class="small muted">A recorded voice for the whole story (MP3/WAV). Add an SRT and scenes land at the right times.</div>
      <input type="file" accept=".srt,.vtt,.txt" class="sIn"><textarea class="srtTxt" rows="3" placeholder="Paste SRT… (SRT পেস্ট করুন)"></textarea><label class="chk"><input type="checkbox" class="autoD" checked> Auto-direct (character/background/light from the text · অটো-ডিরেক্ট)</label><button class="sec" data-a="loadSrt">Build scenes from SRT (দৃশ্য বানান)</button></div>
    <div class="card col"><h3>🎵 Background music (মিউজিক)</h3><input type="file" accept="audio/*" class="mIn"><label>Volume (ভলিউম) <input type="range" class="mVol" min="0" max="0.6" step="0.01" value="${clampMusicVol(P.settings.musicVol)}"></label><div class="row" style="flex-wrap:wrap"><button class="sec small" data-a="clrMusic">Remove music only (শুধু মিউজিক)</button><button class="sec small" data-a="clrUpload">Remove uploaded voice only (শুধু আপলোড ভয়েস)</button><button class="sec small" data-a="clrAudio">Remove all audio (অডিও সরান)</button></div></div>`;
    const Q = (s) => U.$(s, vp);
    Q('.nv').onchange = (e) => { P.settings.narratorVoice = e.target.value; invalidateExport(); retimeAll(); draw(); }; Q('.ns').oninput = (e) => { P.settings.narratorStyle = e.target.value; invalidateExport(); retimeAll(); draw(); }; // B-06
    B('hearN').onclick = () => previewVoice(P.settings.narratorVoice, P.settings.narratorStyle, 'সেই দিনের কথা আমি আজও ভুলতে পারি নাই।', { pinned: P.model === 'village' });
    B('genVoice').onclick = () => voiceAllLines();
    wireVoiceTail(Q);
  }
  async function voiceAllLines() {
    const needOf = () => vis().filter((sc) => (sc.type === 'story' || sc.type === 'info' || sc.type === 'chat') && stripName(sc.text).trim());
    const Q = (sel) => U.$(sel, vp);
    const need = needOf();
    if (voiceState === 'running') return { done: need.filter((s) => currentClip(s)).length, total: need.length, failed: 0, running: true }; // re-render must not double-start
    if (regenCtl) { st.textContent = '⚠ A single line is voicing — wait for it or stop it first. (একটা লাইন চলছে)'; return { done: need.filter((s) => currentClip(s)).length, total: need.length, failed: 0, running: true }; }
    const todo = need.filter((s) => !currentClip(s));
    if (!todo.length) { voiceState = 'complete'; retimeAll(); if (voiceMode === 'none' && need.length) voiceMode = 'ai'; renderVoice(); draw(); st.textContent = voiceMode === 'upload' ? '✓ All AI lines are already voiced — your uploaded voice is still the active track.' : '✓ All lines are already voiced.'; return { done: need.length, total: need.length, failed: 0, premadeAttached: 0, generated: 0, premadeBlocked: 0 }; }
    voiceAbort = { stop: false }; const me = voiceAbort; const ctl = new AbortController(); me.ctl = ctl;
    voiceState = 'running';
    const stopBtn = B('stopVoice'); if (stopBtn) { stopBtn.hidden = !voiceStopVisible(voiceState); stopBtn.disabled = false; stopBtn.textContent = 'Stop (থামান)'; }
    const genBtn = B('genVoice'); if (genBtn) genBtn.disabled = true;
    // Re-query on every note: the pre-made attach below re-renders the
    // panel, so captured bar/log nodes would go stale.
    const note = (msg) => { const log = Q('.vlog'); if (log) log.textContent = msg; };
    // Phase 1 — pre-made demo voice, zero spend: unedited demo lines
    // (speaker+text hash match) attach their built-in clip here, the
    // same path as the demo banner. They NEVER fall through to paid
    // TTS in this bulk run, even if the attach fails — a failed line
    // stays unvoiced until a retry attaches it or the user voices that
    // one line explicitly in step 5. No voice key is needed for this
    // phase, so it runs before the key check below.
    let premadeAttached = 0;
    const demoKey = currentDemoVoiceKey();
    const plan = planVoiceAllLines(todo, demoKey, stripName);
    if (plan.premade.length && demoKey) {
      note(`Attaching ${plan.premade.length} pre-made demo line(s) — no voice limit used… (ডেমো ভয়েস লাগানো হচ্ছে)`);
      try { await attachInjectedDemoVoice(demoKey, { shouldStop: () => me.stop }); } catch { /* attach reports honestly; unattached lines are counted blocked below, never generated */ }
      // Count only lines this press newly voiced (attach also
      // re-attaches lines that were already voiced).
      premadeAttached = plan.premade.filter((sc) => vis().includes(sc) && currentClip(sc)).length;
    }
    // Recompute against the CURRENT project: lines edited/added/deleted
    // during the attach re-plan here, so an edited demo line joins the
    // generate list and a still-unedited one never does.
    const needBeforeBatch = needOf();
    const todoNow = needBeforeBatch.filter((s) => !currentClip(s));
    const planNow = planVoiceAllLines(todoNow, currentDemoVoiceKey(), stripName);
    const generate = planNow.generate;
    const premadeBlocked = todoNow.length - generate.length;
    const premadeDuplicates = Math.min(premadeBlocked, planNow.premadeDuplicates.length);
    const already = needBeforeBatch.length - todoNow.length;
    // Phase 2 — generate only edited / new / non-demo lines.
    let result = null; let batchError = null; let noKey = false;
    if (generate.length && !me.stop) {
      if (!hasVoiceSource()) noKey = true;
      else {
        try {
          // A failed line never stops the batch: key switching + pacing
          // happen inside tts(); here we only count honestly.
          result = await runVoiceBatch(generate, (sc) => makeClip(sc, ctl.signal, note), {
            concurrency: 2,
            shouldStop: () => me.stop,
            onProgress: ({ done, failed, pending }) => {
              const bar = Q('.vbar');
              const processed = already + done + failed;
              if (bar) bar.style.width = `${Math.round((processed / Math.max(1, needBeforeBatch.length)) * 100)}%`;
              note(`Voice done ${already + done}/${needBeforeBatch.length} · failed ${failed} · left ${pending}${premadeAttached ? ` · ${premadeAttached} pre-made attached (no limit used)` : ''}${premadeBlocked ? ` · ${premadeBlocked} unedited demo line(s) held for pre-made retry` : ''}`);
            },
          });
        } catch (err) { batchError = err; }
      }
    }
    // Terminal state first, then re-render: the Stop button is
    // hidden on complete/error/cancelled alike (voiceStopVisible).
    // Recompute against the CURRENT project (audit-2 #19): lines
    // added during the batch count as remaining, deleted lines and
    // their orphan clips are pruned, counts never go stale.
    const liveIds = new Set(vis().map((x) => x.id));
    [...clips.keys()].forEach((id) => { if (!liveIds.has(id)) clips.delete(id); });
    const needNow = needOf();
    const addedDuring = needNow.filter((sc) => !need.includes(sc)).length;
    const doneTotal = needNow.filter((s) => currentClip(s)).length;
    const generated = result ? result.done : 0;
    voiceState = me.stop ? 'cancelled' : (batchError || noKey || premadeBlocked || (result && (result.noKey || result.failed)) || doneTotal < needNow.length ? 'error' : 'complete');
    voiceMode = clips.size ? 'ai' : voiceMode; retimeAll(); vaultKeyInfoAt = 0; refreshAll(); renderVoice();
    const split = voiceAllSplitText(premadeAttached, generated, premadeBlocked, premadeDuplicates);
    const splitSeg = split ? ` ${split}.` : '';
    const failDetail = result && result.failures && result.failures.length
      ? ` Failed: ${result.failures.slice(0, 3).map((f) => `${vis().indexOf(f.item) >= 0 ? `scene ${vis().indexOf(f.item) + 1}` : 'a deleted scene'} (${graphemeSlice(String((f.error && f.error.message) || f.error || 'unknown'), 90)})`).join('; ')}${result.failures.length > 3 ? `; +${result.failures.length - 3} more` : ''}.`
      : '';
    if (batchError) st.textContent = `Problem: ${batchError.message}${splitSeg}${failDetail}`;
    else if (noKey || (result && result.noKey)) st.textContent = premadeAttached || premadeBlocked
      ? `⚠ Voice ${doneTotal}/${needNow.length} done.${splitSeg} ${Math.max(0, needNow.length - doneTotal - premadeBlocked)} edited/new line(s) still need a voice key — add a Gemini or Azure Speech key on the API Settings (/api) page (vault voice also works on Pro/included plans). The story itself is safe. (ভয়েস কী লাগবে)`
      : '✗ No voice key — add a Gemini or Azure Speech key on the API Settings (/api) page (vault voice also works on Pro/included plans). The story itself is safe.';
    else if (doneTotal >= needNow.length) st.textContent = `✓ All voices done (${doneTotal}/${needNow.length}).${splitSeg} Timeline fitted to the voice (${fmt(total())}).`;
    else if (me.stop) st.textContent = `⏸ Stopped — voice ${doneTotal}/${needNow.length} done.${splitSeg} Press the button again and only the rest will run.`;
    else st.textContent = `⚠ Voice ${doneTotal}/${needNow.length} done, ${result ? result.failed : 0} failed${addedDuring ? `, ${addedDuring} line(s) added during voicing still need voice` : ''}.${splitSeg}${premadeBlocked > premadeDuplicates ? ' Press again to retry the pre-made clips, or voice one such line explicitly in step 5.' : premadeDuplicates ? ' Copied demo lines cannot attach by retrying — voice that one line in step 5, edit it, or delete the copy.' : ''} The rest did not stop; everything else was tried.${failDetail} Press again and only failed/remaining lines retry (they succeed when quota returns or a new key is added).`;
    voiceAbort = null; saveAutosave(true);
    return { done: doneTotal, total: needNow.length, failed: Math.max(0, needNow.length - doneTotal), failures: result ? result.failures : [], premadeAttached, generated, premadeBlocked, premadeDuplicates, ...(noKey || (result && result.noKey) ? { noKey: true } : {}) };
  }
  function wireVoiceTail(Q) {
    B('stopVoice').onclick = () => {
      if (voiceState !== 'running' || !voiceAbort) return;
      voiceAbort.stop = true; if (voiceAbort.ctl) voiceAbort.ctl.abort();
      const stopBtn = B('stopVoice'); if (stopBtn) { stopBtn.disabled = true; stopBtn.textContent = 'Stopping… (থামানো হচ্ছে)'; }
    };
    Q('.vIn').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; st.textContent = 'Reading voice…'; pendingDecodes += 1; try { voice = await U.decodeAudio(f); env = envelope(voice); voiceMode = 'upload'; invalidateExport(); st.textContent = `✓ ${f.name} — ${fmt(voice.duration)}. Now add the SRT.`; draw(); } catch (err) { st.textContent = `Could not read the voice: ${err.message}`; } finally { pendingDecodes = Math.max(0, pendingDecodes - 1); } };
    Q('.sIn').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { Q('.srtTxt').value = await f.text(); st.textContent = `✓ ${f.name} loaded — building scenes…`; B('loadSrt').click(); } catch (err) { st.textContent = `Problem: could not read the SRT file — ${err.message}`; } };
    Q('.mIn').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; pendingDecodes += 1; try { music = await U.decodeAudio(f); invalidateExport(); st.textContent = `Music: ${f.name}`; if (playing) startAudio(); } catch (err) { st.textContent = `Problem: could not read the music — ${err.message}`; } finally { pendingDecodes = Math.max(0, pendingDecodes - 1); } };
    Q('.mVol').oninput = (e) => { P.settings.musicVol = clampMusicVol(e.target.value); invalidateExport(); rescheduleLiveMusic(); };
    B('clrMusic').onclick = () => { music = null; invalidateExport(); if (playing) startAudio(); st.textContent = 'Music removed. (মিউজিক সরানো হয়েছে)'; };
    B('clrUpload').onclick = () => { voice = null; env = null; if (voiceMode === 'upload') voiceMode = clips.size ? 'ai' : 'none'; invalidateExport(); draw(); st.textContent = 'Uploaded voice removed. (আপলোড ভয়েস সরানো হয়েছে)'; };
    B('clrAudio').onclick = () => { voice = null; music = null; env = null; clips.clear(); voiceMode = 'none'; invalidateExport(); retimeAll(); refreshAll(); renderVoice(); };
    B('loadSrt').onclick = () => {
      if (busyGuard('building scenes from SRT')) return;
      const srtText = Q('.srtTxt').value;
      const { cues, skipped } = parseSrtCues(srtText);
      if (!cues.length) { st.textContent = 'No valid SRT cues found — check the timestamps (example: 00:00:01,000 --> 00:00:04,000). (সঠিক SRT পাওয়া যায়নি)'; return; }
      if (!confirmReplaceArmed(`srt:${srtText}`, 'Building scenes from this SRT')) return;
      // Stop playback first (audit-2 #3): the old audio graph must not
      // keep playing over the new scenes. Uploaded voice/music stay —
      // SRT + uploaded voice is the intended workflow.
      stopPlayback(); resetNarratorPins();
      const plan = buildSrtScenePlan(cues);
      const list = plan.map((item) => {
        const narrator = !item.speakerName || isNarratorLabel(item.speakerName);
        // Speaker prefix never stays in the text (audit-2 #8): with
        // auto-direct off it used to show in captions and be spoken.
        const sc = baseScene({ start: item.start, end: item.end, durManual: true, text: item.intro ? '' : item.text });
        sc._srtNarrator = narrator;
        sc._srtSpeakerName = narrator ? '' : item.speakerName;
        if (!item.intro) applyInfoTag(sc);
        return sc;
      });
      P.scenes = list; lastDemoKey = null; P.demoKey = null; undoStack.length = 0; pendingDeleteId = null; resetExportRange(); clips.clear(); if (voiceMode === 'ai') voiceMode = 'none'; invalidateExport();
      if (Q('.autoD').checked) {
        list.forEach((sc, i) => {
          if (sc.type === 'story' && sc.text) {
            if (sc._srtSpeakerName) sc.text = `${sc._srtSpeakerName}: ${sc.text}`; // autoDirect invents/strips
            autoDirect(i, true);
          }
        });
        stageAllScenes({ narratorCast: 'none' });
      } else {
        // No auto-direct: match an existing character by name only;
        // unknown names stay narration with the label stripped.
        list.forEach((sc) => {
          const ch = sc._srtSpeakerName && P.chars.find((c) => c.name === sc._srtSpeakerName);
          if (ch && sc.type === 'story') { sc.speaker = ch.id; sc.cast = [{ cid: ch.id, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }]; }
        });
      }
      // Narrator SRT lines show no character unless the user adds one
      // in step 5 — auto-direct used to inherit the previous cast /
      // first character (the old man) onto narration (live QA).
      list.forEach((sc) => { if (sc._srtNarrator) { sc.speaker = ''; if (sc.type === 'story') sc.cast = []; } delete sc._srtNarrator; delete sc._srtSpeakerName; });
      // durManual keeps SRT durations through retimeAll; starts are
      // re-sequenced contiguously, matching preview + export timing.
      retimeAll(); selScene = 0; t = 0; refreshAll(); saveAutosave(true);
      const totalSec = list.length ? list[list.length - 1].end : 0;
      const voiceWarn = voice && Math.abs(voice.duration - totalSec) > 1
        ? ` ⚠ Uploaded voice is ${fmt(voice.duration)} but the SRT ends at ${fmt(totalSec)} — they may drift apart; check the SRT matches this voice file. (ভয়েস আর SRT-এর দৈর্ঘ্য মিলছে না)` : '';
      st.textContent = `✓ ${cues.length} SRT cues → ${list.length} scenes on the SRT timing (${fmt(totalSec)} total)${skipped ? ` · ${skipped} malformed block(s) skipped` : ''}. Press play — scenes advance cue by cue.${voiceWarn} (SRT থেকে দৃশ্য তৈরি)`;
    };
  }

  // ═══════════ ⑤ SCENES ═══════════
  const sp = U.$('[data-p="scenes"]', root);
  function renderScenes() {
    // Editor state can never point past the last scene (B-2).
    selScene = clamp(selScene, 0, Math.max(0, vis().length - 1));
    const sc = vis()[selScene]; const n = vis().length;
    if (sc) { if (!sc.chat) sc.chat = { kind: 'group', title: '', members: '', messages: [] }; if (!sc.info) sc.info = { title: '', layout: 'icons', lines: '' }; if (!Array.isArray(sc.cast)) sc.cast = []; }
    const summary = sceneSummary(vis(), P.chars, POSE_BN, TYPES);
    const capDead = sc ? captionDeadControls(sc.type, subsMode(sc)) : captionDeadControls('story', 'bubble');
    const dis = (dead) => (dead ? 'disabled title="Does not apply to this scene (এই দৃশ্যে প্রযোজ্য নয়)"' : '');
    const est = estimateSpokenDuration(vis(), stripName);
    sp.innerHTML = `<div class="card col"><div class="row" style="align-items:center"><h3 style="flex:1">🎬 Scene (দৃশ্য) ${n ? selScene + 1 : 0} / ${n}</h3><button class="sec small" data-a="prevS">◀</button><button class="sec small" data-a="nextS">▶</button></div>
      <div class="row" style="flex-wrap:wrap;gap:4px"><button class="sec small" data-a="addS">+ New (নতুন)</button><button class="sec small" data-a="dupS">⧉ Copy (কপি)</button><button class="sec small" data-a="upS">↑</button><button class="sec small" data-a="downS">↓</button><button class="sec small" data-a="delS">✕ Delete (মুছুন)</button><button class="sec small" data-a="autoAll" title="Vary background/cast/camera scene by scene; dialogue unchanged (সব দৃশ্য সাজান)">🎬 Auto-direct scenes (সব দৃশ্য সাজান)</button><button class="sec small" data-a="auto1" ${!sc || sc.type !== 'story' ? 'disabled title="Story scenes only (শুধু গল্পের দৃশ্যে)"' : ''}>🪄 Auto-arrange (অটো সাজাও)</button><button class="sec small" data-a="undoS" ${undoStack.length ? '' : 'disabled'}>↩ Undo${undoStack.length ? ` (${U.esc(undoStack[undoStack.length - 1].label)})` : ''}</button></div>
      ${pendingDeleteId && sc && pendingDeleteId === sc.id ? `<div role="alertdialog" aria-label="Confirm scene delete" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px;border:1px solid #d97706;border-radius:10px;background:#fff7e6;color:#7c2d12"><span style="flex:1;min-width:180px">Delete scene ${selScene + 1} of ${n}? You can undo after. (দৃশ্যটা মুছবেন?)</span><button class="small" data-a="delYes" style="background:#dc2626;color:#fff">Yes, delete (হ্যাঁ, মুছুন)</button><button class="sec small" data-a="delNo">Cancel (বাতিল)</button></div>` : ''}
      <div class="small muted">⏱ Timeline ${fmt(total())} · spoken estimate ~${fmt(est.seconds)} (${est.lines} lines) · click a row to open that scene. (টাইমলাইন)</div>
      <input class="sceneSearch" placeholder="Search scenes… (দৃশ্য খুঁজুন)" value="${U.esc(sceneSearch)}">
      <div class="sceneSummary" style="max-height:210px;overflow-y:auto;display:flex;flex-direction:column;gap:3px">${summary.filter((r) => !sceneSearch || `${r.label} ${r.text}`.toLowerCase().includes(sceneSearch.toLowerCase())).map((r) => `<button class="${r.index === selScene ? '' : 'sec'} small" data-sum="${r.index}" title="${U.esc(graphemeSlice(r.text, 160))}" style="text-align:left;white-space:normal;line-height:1.4;padding:5px 8px;flex:none">${U.esc(r.label)}${r.text ? `<br><span style="opacity:.85">${U.esc(graphemeSlice(r.text, 90))}</span>` : ''}</button>`).join('') || '<div class="small muted">No scenes. (কোনো দৃশ্য নেই।)</div>'}</div></div>
    ${sc ? `<div class="card col sed">
      <div class="row"><label style="flex:1">Type (ধরন)<select data-s="type">${opt(Object.keys(TYPES), sc.type, TYPES)}</select></label><label>Time ${sc.durManual ? '(manual · নিজে ঠিক করা)' : '(auto · অটো)'} (সময়)<input type="number" step="0.1" min="0.5" data-s="dur" value="${(sc.end - sc.start).toFixed(1)}" style="width:70px" title="seconds — editing locks this duration (সেকেন্ড)"></label>${sc.durManual ? '<button class="sec small" data-a="durAuto" style="align-self:flex-end">Auto time (অটো সময়)</button>' : ''}</div>
      <label>${sc.type === 'title' ? 'Title (টাইটেল)' : sc.type === 'outro' ? 'Text (optional · লেখা)' : 'Dialogue / narration (ডায়লগ)'}<textarea data-s="text" rows="3">${U.esc(sc.text)}</textarea></label>
      <div class="row"><label style="flex:1">${sc.type === 'title' ? 'Subtitle / hook (সাবটাইটেল)' : sc.type === 'outro' ? 'Sub-line (optional · ছোট লেখা)' : 'Speaking emotion — for AI voice (আবেগ)'}<input data-s="emotion" value="${U.esc(sc.emotion || '')}" placeholder="Example: দুঃখী, ধীরে"></label></div>
      ${sc.type === 'info' || sc.type === 'outro' ? '<div class="small muted">Background / light / camera / cast from a story scene are kept for when you switch back, but are not used on this card. Ambience below still applies. (আগের সেটিং রাখা আছে, এই কার্ডে ব্যবহার হয় না।)</div>' : ''}${sc.type === 'title' ? '<div class="small muted">Speaker / cast / camera are kept for when you switch back, but are not used on the title card. (আগের সেটিং রাখা আছে।)</div>' : ''}
      ${sc.type === 'story' || sc.type === 'info' || sc.type === 'chat' ? `<div class="row" style="flex-wrap:wrap;gap:4px"><button class="sec small" data-a="regen">🎙 Voice this line (এই লাইনের ভয়েস)</button><button class="sec small" data-imp="আরও আবেগী ও নাটকীয় করো">✨ More emotional (আরও আবেগী)</button><button class="sec small" data-imp="ছোট ও শক্তিশালী করো">✨ Shorter (ছোট করো)</button><button class="sec small" data-imp="মজার করো">✨ Funnier (মজার)</button></div>` : ''}
      ${sc.type === 'story' || sc.type === 'chat' || sc.type === 'title' ? `<div class="row">${sc.type !== 'title' ? (P.model === 'village' ? '<div class="small muted" style="flex:1">Village Story: one emotional narrator speaks every line. (একজন ন্যারেটরই বলবেন)</div>' : `<label style="flex:1">Who speaks (কে বলছে)<select data-s="speaker"><option value="">— Narrator (ন্যারেটর) —</option>${P.chars.map((c) => `<option value="${c.id}" ${c.id === sc.speaker ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select></label>`) : ''}<label style="flex:1">Background (ব্যাকগ্রাউন্ড)<select data-s="bg">${opt(Object.keys(BGS), sc.bg, BGS)}</select></label>${sc.bg === 'blank' ? `<label>Blank colour (রং)<input type="color" data-s="bgColor" value="${sc.bgColor || '#e9e1cf'}"></label>` : ''}</div>
      <div class="row"><label style="flex:1">Light (আলো)<select data-s="light">${opt(Object.keys(LIGHTS), sc.light, LIGHTS)}</select></label>${sc.type === 'story' ? `<label style="flex:1">Camera (ক্যামেরা)<select data-s="cam">${opt(Object.keys(CAMS), sc.cam, CAMS)}</select></label>` : ''}</div>` : ''}
      <div class="row"><label style="flex:1">Ambience / weather (পরিবেশ)<select data-s="particles"><option value="auto" ${sc.particles === 'auto' ? 'selected' : ''}>Auto (অটো)</option>${opt(Object.keys(PARTICLES), sc.particles, PARTICLES)}</select></label>${sc.type === 'story' ? `<label style="flex:1">Framing (ফ্রেমিং)<select data-s="frame">${opt(['auto', 'waist', 'full'], sc.frame || 'auto', { auto: 'Auto (Village: waist-up, others full · অটো)', waist: 'Waist-up (কোমর থেকে)', full: 'Full body, wide (পুরো শরীর)' })}</select></label>` : ''}</div>
      ${sc.type === 'story' && sc.frame === 'waist' && (sc.cast.length > 2 || sc.cast.some((k) => ['run', 'lie', 'sit'].includes(k.pose) || (k.enter && k.enter !== 'none'))) ? '<div class="small muted">Waist-up needs 1–2 standing characters without enter/exit — this scene stays full-body. (কোমর-ফ্রেমের শর্ত পূরণ হয়নি।)</div>' : ''}
      ${sc.type === 'story' && subsMode(sc) === 'bubble' && sc.speaker && !sc.cast.some((k) => k.cid === sc.speaker) ? '<div class="small muted">⚠ Speaker is not in this scene, so the floating speech bubble cannot show — bottom subtitles show instead if Subtitles is ON. Tick the speaker below. (বক্তাকে দৃশ্যে যোগ করুন।)</div>' : ''}
      ${sc.type === 'chat' ? `<div class="row"><label style="flex:1">Chat type (চ্যাটের ধরন)<select data-c="kind">${opt(['group', 'single'], sc.chat.kind, { group: 'Group chat (গ্রুপ চ্যাট)', single: 'Single chat (একক চ্যাট)' })}</select></label><label style="flex:1">Name / group name (নাম)<input data-c="title" value="${U.esc(sc.chat.title || '')}" placeholder="Example: আব্বার খরচ"></label><label style="flex:1">Members / status (সদস্য)<input data-c="members" value="${U.esc(sc.chat.members || '')}" placeholder="৪ জন সদস্য / অনলাইন (members / online)"></label></div>
      <label>Messages (বার্তা) <span class="small muted">(3–5 messages, one per line: name: message — your own as "আমি:" · ৩–৫টি বার্তা)</span><textarea data-c="messages" rows="5">${U.esc((sc.chat.messages || []).map((m) => `${m.name}: ${m.text}`).join('\n'))}</textarea></label>` : ''}
      ${sc.type === 'info' ? `<div class="row"><label style="flex:1">Heading (শিরোনাম)<input data-i="title" value="${U.esc(sc.info.title)}"></label><label>Layout (লেআউট)<select data-i="layout">${opt(Object.keys(LAYOUTS), sc.info.layout, LAYOUTS)}</select></label></div><label>Lines (লাইন) <span class="small muted">(icon|text or text|value — icons: ${ICONS.join(', ')})</span><textarea data-i="lines" rows="5">${U.esc(sc.info.lines)}</textarea></label>` : ''}
      <div class="small muted" style="font-weight:700">💬 Captions & overlay (ক্যাপশন ও লেখা)</div>
      <div class="row"><label style="flex:1">Caption style — this scene (এই দৃশ্যের ক্যাপশন)<select data-s="subs" ${dis(capDead.style)}>${opt(['auto', 'bubble', 'bottom', 'karaoke', 'none'], sc.subs || 'auto', { auto: 'By model / global (অটো)', bubble: 'Speech bubble (বাবল)', bottom: 'Bottom subtitles (সাবটাইটেল)', karaoke: 'Karaoke captions (ক্যাপশন)', none: 'None (নেই)' })}</select></label><label style="flex:1">Music in this scene (এই দৃশ্যে মিউজিক)<input type="range" data-s="musicVol" min="0" max="1.5" step="0.05" value="${sc.musicVol == null ? 1 : sc.musicVol}"></label></div>
      ${capDead.note ? `<div class="small muted">${capDead.note}</div>` : ''}
      <div class="row" style="flex-wrap:wrap"><label style="flex:1">Subtitles — this scene (সাবটাইটেল)<select data-s="subtitlesOn" ${dis(capDead.subtitles)}>${opt(['auto', 'on', 'off'], sc.subtitlesOn || 'auto', { auto: 'Follow global (গ্লোবাল)', on: 'ON (চালু)', off: 'OFF (বন্ধ)' })}</select></label><label style="flex:1">Floating speech — this scene (স্পিচ বাবল)<select data-s="speechOn" ${dis(capDead.speech)}>${opt(['auto', 'on', 'off'], sc.speechOn || 'auto', { auto: 'Follow global (গ্লোবাল)', on: 'ON (চালু)', off: 'OFF (বন্ধ)' })}</select></label><label style="flex:1">Karaoke — this scene (ক্যাপশন)<select data-s="karaokeOn" ${dis(capDead.karaoke)}>${opt(['auto', 'on', 'off'], sc.karaokeOn || 'auto', { auto: 'Follow global (গ্লোবাল)', on: 'ON (চালু)', off: 'OFF (বন্ধ)' })}</select></label></div>
      <label>Caption text if different from dialogue (আলাদা ক্যাপশন লেখা)<input data-s="subText" ${dis(capDead.subText)} value="${U.esc(sc.subText || '')}" placeholder="Empty = same as dialogue (খালি = ডায়লগই)"></label>
      <label>Top overlay text (উপরে বড় লেখা)<input data-s="overlay" value="${U.esc(sc.overlay || '')}" placeholder="Example: ৩ বছর পর… (3 years later…)"></label>
      ${sc.type === 'story' ? `<label>Animals / props in this scene (প্রাণী/জিনিস — comma list)<input data-s="elementsText" value="${U.esc((sc.elements || []).join(', '))}" placeholder="cat, boat, book, ball…"></label><div class="small muted">Available: ${SCENE_ELEMENT_IDS.join(', ')}. Auto-direct fills these from the dialogue. (ডায়লগ থেকে অটো আসে।)</div>` : ''}
      <div class="small muted">Scene time: ${fmt(sc.start)} → ${fmt(sc.end)} (${(sc.end - sc.start).toFixed(1)}s) — edit duration above; start follows the previous scene. (দৃশ্যের সময়)</div>
      <div class="small muted" style="font-weight:700">🎬 Transition & sound (ট্রানজিশন ও সাউন্ড)</div>
      <div class="row"><label style="flex:1">Transition (ট্রানজিশন)<select data-s="trans">${opt(Object.keys(TRANS), sc.trans, TRANS)}</select></label><label style="flex:1">Sound (সাউন্ড)<select data-s="sfx">${opt(Object.keys(SFX), sc.sfx, SFX)}</select></label><label>Volume (ভলিউম)<input type="range" data-s="sfxVol" min="0" max="1" step="0.05" value="${sc.sfxVol == null ? 1 : sc.sfxVol}" style="width:80px"></label><button class="sec small" data-a="sfxPrev" style="align-self:flex-end">▶ Hear (শুনুন)</button></div></div>
    ${sc.type === 'story' || sc.type === 'chat' ? `<div class="card col"><h3>${sc.type === 'chat' ? '✋ Hand holding the phone (ফোন ধরা হাত)' : '👥 Who is in this scene (এই দৃশ্যে কারা)'}</h3>${sc.type === 'chat' ? '<div class="small muted">Only the first ticked character\'s skin colour is used for the hand. Pose/position do not apply to phone chat. (প্রথম জনের গায়ের রং হাতে ব্যবহার হবে।)</div>' : ''}${P.settings.autoLook && sc.speaker ? '<div class="small muted">Auto-look is on: others face the speaker, overriding face direction. Turn it off in Export → Captions. (অটো-লুক চালু আছে।)</div>' : ''}${P.settings.gestures ? '<div class="small muted">Gestures on: the speaker\'s hands move while talking. (হাত নড়বে।)</div>' : ''}${P.chars.map((c) => { const k = sc.cast.find((q) => q.cid === c.id); const isHand = sc.type === 'chat' && sc.cast[0] && sc.cast[0].cid === c.id; return `<div class="card" style="margin:0;padding:8px" data-cc="${c.id}"><div class="row" style="align-items:center;gap:8px"><img src="${avatar(c, 32, 42)}" style="width:32px;height:42px" alt=""><label class="chk" style="flex:1"><input type="checkbox" data-k="in" ${k ? 'checked' : ''}> <b>${U.esc(c.name)}</b>${isHand ? ' <span class="small">✋ hand (হাত)</span>' : ''}</label>${k && sc.type === 'story' ? `<select data-k="dir" title="Which way the face points (মুখ কোন দিকে)"><option value="1" ${k.dir === 1 ? 'selected' : ''}>→</option><option value="-1" ${k.dir === -1 ? 'selected' : ''}>←</option></select>` : ''}</div>
        ${k && sc.type === 'story' ? `<div class="row" style="margin-top:4px"><label style="flex:1">Position (অবস্থান)<input type="range" data-k="x" min="0.05" max="0.95" step="0.01" value="${Number.isFinite(Number(k.x)) ? k.x : 0.5}"></label><label style="flex:1">Size (আকার)<input type="range" data-k="size" min="0.6" max="1.5" step="0.05" value="${k.size || 1}"></label><label style="flex:1">Height (উচ্চতা)<input type="range" data-k="y" min="-80" max="80" step="4" value="${k.y || 0}"></label></div><div class="row"><label style="flex:1">Face (মুখ)<select data-k="expr">${opt(EXPR, k.expr, EXPR_BN)}</select></label><label style="flex:1">Pose (ভঙ্গি)<select data-k="pose">${opt(POSES, k.pose, POSE_BN)}</select></label><label style="flex:1">Enter/exit (ঢোকা/বের)<select data-k="enter">${opt(['none', 'left', 'right', 'exitL', 'exitR'], k.enter, { none: '—', left: 'Enter from left (বাম থেকে)', right: 'Enter from right (ডান থেকে)', exitL: 'Exit left (বামে বের)', exitR: 'Exit right (ডানে বের)' })}</select></label></div>` : ''}</div>`; }).join('')}
      ${sc.type === 'story' ? '<div class="small muted">Position/Size are relative: the cast row is re-centred and fitted to the frame, so moving one slider can shift everyone. (অবস্থান আপেক্ষিক — সবাই মিলে ফ্রেমে সাজে)</div><button class="sec small" data-a="relayout">↔ Space evenly (সমান দূরত্বে সাজান)</button>' : ''}</div>` : ''}` : '<div class="card small muted">No scenes. Press + New. (কোনো দৃশ্য নেই।)</div>'}`;
    const go = (i) => { pendingDeleteId = null; syncExport(); selScene = clamp(i, 0, Math.max(0, vis().length - 1)); const s2 = vis()[selScene]; const nt = s2 ? s2.start + Math.min(0.9, Math.max(0.1, s2.end - s2.start) * 0.4) : 0; renderScenes(); seekTo(nt, false); };
    U.$$('[data-sum]', sp).forEach((b) => { b.onclick = () => go(+b.dataset.sum); });
    const searchEl = U.$('.sceneSearch', sp); if (searchEl) searchEl.oninput = (e) => { sceneSearch = e.target.value; const pos = e.target.selectionStart; renderScenes(); const el2 = U.$('.sceneSearch', sp); if (el2) { el2.focus({ preventScroll: true }); el2.setSelectionRange(pos, pos); } };
    U.$('[data-a="prevS"]', sp).onclick = () => go(selScene - 1); U.$('[data-a="nextS"]', sp).onclick = () => go(selScene + 1);
    U.$('[data-a="addS"]', sp).onclick = () => { pushUndo('add scene'); invalidateExport(); const prev = vis()[selScene]; const ns = prev ? { ...JSON.parse(JSON.stringify(prev)), ...newSceneOverrides(prev), id: sid() } : baseScene({}); const at = prev && prev.type === 'outro' ? selScene : vis().length ? selScene + 1 : 0; vis().splice(at, 0, baseScene(ns)); retimeAll(); saveAutosave(true); go(at); };
    U.$('[data-a="dupS"]', sp).onclick = () => { if (!sc) return; pushUndo('copy scene'); invalidateExport(); const d = JSON.parse(JSON.stringify(sc)); d.id = sid(); vis().splice(selScene + 1, 0, d); const cl = currentClip(sc); if (cl) clips.set(d.id, { ...cl }); retimeAll(); saveAutosave(true); go(selScene + 1); };
    // In-page persistent confirmation — native window.confirm proved
    // unreliable live (bar vanished / later clicks did nothing,
    // 2026-12-28). The bar stays in the scene panel until the user
    // confirms or cancels; re-clicking Delete just re-shows it.
    U.$('[data-a="delS"]', sp).onclick = () => { if (!sc) return; pendingDeleteId = sc.id; renderScenes(); const yes = U.$('[data-a="delYes"]', sp); if (yes) yes.focus({ preventScroll: true }); };
    const delNo = U.$('[data-a="delNo"]', sp); if (delNo) delNo.onclick = () => { pendingDeleteId = null; renderScenes(); };
    const delYes = U.$('[data-a="delYes"]', sp); if (delYes) delYes.onclick = () => { const idx = vis().findIndex((x) => x.id === pendingDeleteId); pendingDeleteId = null; if (idx < 0) { renderScenes(); return; } const gone = vis()[idx]; pushUndo(`delete scene ${idx + 1}`); invalidateExport(); vis().splice(idx, 1); clips.delete(gone.id); retimeAll(); saveAutosave(true); go(selAfterDelete(idx, vis().length)); st.textContent = 'Scene deleted — Undo is in the scene panel. (মুছে ফেলা হলো, Undo আছে।)'; };
    const undoBtn = U.$('[data-a="undoS"]', sp); if (undoBtn) undoBtn.onclick = doUndo;
    const move = (d) => { const j = selScene + d; if (!sc || j < 0 || j >= vis().length) return; pushUndo('move scene'); invalidateExport(); const arr = vis(); [arr[selScene], arr[j]] = [arr[j], arr[selScene]]; retimeAll(); saveAutosave(true); go(j); };
    U.$('[data-a="upS"]', sp).onclick = () => move(-1); U.$('[data-a="downS"]', sp).onclick = () => move(1);
    U.$('[data-a="auto1"]', sp).onclick = () => { if (!sc || sc.type !== 'story') return; pushUndo('auto-arrange'); invalidateExport(); autoDirect(selScene); renderChars(); renderScenes(); draw(); saveAutosave(true); st.textContent = '🪄 Auto-arranged — Undo is in the scene panel. (অটো সাজানো হলো।)'; };
    U.$('[data-a="autoAll"]', sp).onclick = () => { pushUndo('auto-direct scenes'); const r = stageAllScenes({ narratorCast: 'auto' }); invalidateExport(); renderChars(); renderScenes(); draw(); saveAutosave(true); st.textContent = `🎬 Auto-directed ${r.scenes} scenes — ${r.backgrounds} different backgrounds, cast changes scene by scene. Dialogue unchanged; Undo is in the scene panel. (সব দৃশ্য সাজানো হলো, Undo আছে।)`; };
    if (!sc) return;
    // Explicit single-line press: generating THIS line is the user's
    // own choice, so it stays allowed even for an unedited demo line
    // (e.g. after changing its voice/emotion). Only the bulk Voice-all
    // run must never spend on unedited demo lines (planVoiceAllLines).
    const rg = U.$('[data-a="regen"]', sp); if (rg) rg.onclick = async () => { if (regenCtl) { regenCtl.abort(); return; } if (voiceState === 'running') { st.textContent = '⚠ Voice-all is running — stop it first, then voice this line. (সব লাইনের ভয়েস চলছে)'; return; } if (!stripName(sc.text).trim()) { st.textContent = '⚠ This line is empty — write the dialogue first. (লাইন খালি)'; return; } if (!hasVoiceSource()) { st.textContent = '✗ No voice key — add a Gemini or Azure Speech key on the API Settings (/api) page (vault voice also works on Pro/included plans).'; return; } regenCtl = new AbortController(); const ctl = regenCtl; const rgLabel = rg.textContent; rg.textContent = '⏹ Stop this line (থামান)'; st.textContent = 'Generating voice… (ভয়েস হচ্ছে)'; try { await makeClip(sc, ctl.signal); if (!vis().includes(sc)) return; const wasUpload = voiceMode === 'upload'; voiceMode = 'ai'; invalidateExport(); retimeAll(); refreshAll(); st.textContent = wasUpload ? '✓ This line is voiced — AI voice is now the active track (uploaded voice no longer plays).' : '✓ This line is voiced'; } catch (err) { st.textContent = ctl.signal.aborted ? '⏸ This line was stopped — press again to retry.' : err.message === 'NO_KEY' ? 'A Gemini/Azure voice key is needed (API Settings; vault voice also works on Pro/included plans).' : `Problem: ${err.message}`; } finally { if (regenCtl === ctl) regenCtl = null; if (rg.isConnected) rg.textContent = rgLabel; } };
    U.$$('[data-imp]', sp).forEach((b) => { b.onclick = async () => { if (!stripName(sc.text).trim()) { st.textContent = '⚠ This line is empty — write the dialogue first. (লাইন খালি)'; return; } if (busyGuard('improving a line')) return; b.disabled = true; improveRunning += 1; st.textContent = 'AI is improving the line…'; try { const improved = await aiImproveLine(stripName(sc.text), b.dataset.imp, P.story.lang); if (!vis().includes(sc)) return; sc.text = improved; clips.delete(sc.id); invalidateExport(); retimeAll(); renderScenes(); draw(); st.textContent = '✓ Line changed (voice it again)'; } catch (err) { st.textContent = `Problem: ${err.message}`; } finally { improveRunning = Math.max(0, improveRunning - 1); b.disabled = false; } }; });
    const sed = U.$('.sed', sp);
    const durAutoBtn = U.$('[data-a="durAuto"]', sp); if (durAutoBtn) durAutoBtn.onclick = () => { sc.durManual = false; invalidateExport(); retimeAll(); renderScenes(); draw(); };
    const sfxPrevBtn = U.$('[data-a="sfxPrev"]', sp); if (sfxPrevBtn) sfxPrevBtn.onclick = () => { if (!sc.sfx || sc.sfx === 'none') { st.textContent = 'Pick a sound first. (আগে সাউন্ড বাছুন।)'; return; } const ac = new AudioContext(); ac.resume(); const { sfxGain } = makeMix(ac); const dur = Math.max(0.1, sc.end - sc.start); playSfx(ac, sfxGain, sc.sfx, ac.currentTime + 0.03, dur, sc.sfxVol); setTimeout(() => ac.close(), Math.min(4500, dur * 1000 + 300)); };
    sed.addEventListener('input', (e) => { invalidateExport(); const k = e.target.dataset.s; const ik = e.target.dataset.i; const ck = e.target.dataset.c; if (k === 'dur') { const d = +e.target.value; if (!Number.isFinite(d) || d < 0.5) return; sc.durManual = true; sc.end = sc.start + d; retimeFrom(selScene); draw(); return; } if (k === 'elementsText') { sc.elements = e.target.value.split(',').map((x) => x.trim().toLowerCase()).filter((id) => SCENE_ELEMENT_IDS.includes(id)).slice(0, 4); draw(); return; }
      if (k) { sc[k] = k === 'sfxVol' || k === 'musicVol' ? +e.target.value : e.target.value; if (k === 'text' || k === 'emotion' || k === 'speaker' || k === 'type') retimeAll(); if (k === 'musicVol') rescheduleLiveMusic(); draw(); /* text/emotion/speaker edits make the clip stale via currentClip, editing back revives it (C-1); retime refits duration to the new estimate (audit-2 #5) */ } if (ik) { sc.info[ik] = e.target.value; draw(); } if (ck) { if (!sc.chat) sc.chat = { kind: 'group', title: '', members: '', messages: [] }; if (ck === 'messages') sc.chat.messages = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const mm = x.match(/^([^:：]{1,24})[:：]\s*(.*)$/); return mm ? { name: mm[1].trim(), text: mm[2].trim(), mine: mm[1].trim() === 'আমি' } : { name: 'আমি', text: x, mine: true }; }); else sc.chat[ck] = e.target.value; draw(); } });
    sed.addEventListener('change', (e) => { invalidateExport(); const k = e.target.dataset.s; if (k === 'dur') { renderScenes(); draw(); return; } if (k === 'subs' || k === 'subtitlesOn' || k === 'speechOn' || k === 'karaokeOn') { renderScenes(); draw(); return; } if (k === 'type' || k === 'speaker' || k === 'bg' || k === 'frame' || k === 'sfx') { retimeAll(); if (k === 'speaker' && sc.speaker && sc.type === 'story' && !sc.cast.some((q) => q.cid === sc.speaker)) { if (P.model === 'village' && sc.cast.length >= 4) sc.cast = sc.cast.slice(0, 3); sc.cast.push({ cid: sc.speaker, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }); relayout(sc); } if (k === 'sfx' && sfxPrevBtn && sc.sfx !== 'none') sfxPrevBtn.onclick(); renderScenes(); draw(); } if (k === 'text' || k === 'emotion') { retimeAll(); renderScenes(); if (playing) startAudio(); draw(); } });
    U.$$('[data-cc]', sp).forEach((row) => { const cid = row.dataset.cc; row.addEventListener('input', (e) => { const kk = e.target.dataset.k; if (!kk) return; invalidateExport(); if (kk === 'in') { if (e.target.checked && P.model === 'village' && sc.type === 'story' && sc.cast.length >= 4 && !sc.cast.some((q) => q.cid === cid)) { e.target.checked = false; st.textContent = '⚠ Village Story scenes show at most 4 characters — untick one first. (গ্রামের গল্পে সর্বোচ্চ ৪ জন)'; return; } if (e.target.checked) sc.cast.push({ cid, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }); else sc.cast = sc.cast.filter((q) => q.cid !== cid); if (sc.type === 'story') relayout(sc); renderScenes(); draw(); return; } const k = sc.cast.find((q) => q.cid === cid); if (!k) return; k[kk] = ['x', 'dir', 'size', 'y'].includes(kk) ? +e.target.value : e.target.value; draw(); }); });
    const rl = U.$('[data-a="relayout"]', sp); if (rl) rl.onclick = () => { invalidateExport(); relayout(sc); renderScenes(); draw(); st.textContent = `↔ Cast spaced evenly (${sc.cast.length} in scene). (সমান দূরত্বে সাজানো হলো।)`; };
  }
  function retimeFrom(i) { const sc = vis(); for (let k = i + 1; k < sc.length; k += 1) { const len = sc[k].end - sc[k].start; sc[k].start = sc[k - 1].end; sc[k].end = sc[k].start + len; } }
  function relayout(sc) { const xs = layoutX(sc.cast.length); sc.cast.sort((a, b) => (Number.isFinite(Number(a.x)) ? Number(a.x) : 0.5) - (Number.isFinite(Number(b.x)) ? Number(b.x) : 0.5)).forEach((k, i) => { k.x = xs[i]; k.dir = xs[i] < 0.5 ? 1 : xs[i] > 0.5 ? -1 : 1; }); }

  // Scene staging for flat project scenes (script / SRT / repair of
  // existing projects): background from the line's place keywords,
  // rotating through the genre pool when the same bg would run 3+
  // scenes; cast = speaker + mentioned + previous speaker as
  // listener (narrator: mentioned or one rotating character, or none
  // for SRT). Dialogue/speaker/timing are never touched.
  function stageAllScenes(opts = {}) {
    const list = vis(); const cap = Math.max(3, P.chars.length);
    const cams = ['auto', 'calm', 'speaker', 'zoomIn', 'panLR', 'static', 'zoomOut', 'panRL'];
    let beat = 0; let prevBg = ''; let prevLight = ''; let run = 0; let prevSpeaker = ''; let prevPresent = []; const bgs = new Set();
    list.forEach((sc) => {
      if (!sc || sc.type !== 'story') return;
      const txt = String(sc.text || '');
      // place from the line, else continuity — never rotation guess
      const explicit = inferSceneBg(txt) || inferSceneBg(sc.place || '');
      let bg = explicit || prevBg || (BGS[sc.bg] ? sc.bg : 'yard');
      const prevBgBefore = prevBg; run = bg === prevBg ? run + 1 : 1; prevBg = bg; sc.bg = bg; bgs.add(bg);
      const mentioned = P.chars.filter((c) => c.id !== sc.speaker && mentionsName(txt, c.name)).map((c) => c.id);
      let present = sc.speaker ? [sc.speaker, ...mentioned] : [...mentioned];
      if (sc.speaker && prevSpeaker && prevSpeaker !== sc.speaker && present.length < 2) present.push(prevSpeaker);
      // keep whoever was already in this scene (manual cast) too
      (sc.cast || []).forEach((k) => { if (!present.includes(k.cid)) present.push(k.cid); });
      if (!present.length && opts.narratorCast !== 'none' && P.chars.length) {
        present = prevPresent.length ? prevPresent.slice(0, 2) : [P.chars[0].id];
      }
      present = [...new Set(present)].filter((cid) => P.chars.some((c) => c.id === cid)).slice(0, cap);
      const before = new Map((sc.cast || []).map((k) => [k.cid, k]));
      sc.cast = present.map((cid, ci) => {
        const o = before.get(cid) || {};
        const isSpk = cid === sc.speaker; const actPose = isSpk ? lineActionPose(sc.emotion, txt) : null; const actExpr = emotionToExpr(sc.emotion, txt);
        return { cid, x: 0.5, expr: actExpr && isSpk ? actExpr : o.expr || 'neutral', pose: actPose || (isSpk ? (o.pose && o.pose !== 'idle' ? o.pose : 'talk') : (o.pose || 'idle')), dir: 1, enter: (o.enter && o.enter !== 'none' ? o.enter : ci > 0 && beat > 0 && prevPresent.length && !prevPresent.includes(cid) ? (ci % 2 ? 'right' : 'left') : 'none'), size: o.size, y: o.y };
      });
      relayout(sc);
      sc.elements = extractSceneElements(txt, sc.elements);
      sc.cam = present.length > 3 ? 'static' : sc.speaker && beat % 3 === 1 ? 'speaker' : cams[beat % cams.length];
      if (/বৃষ্টি|rain/i.test(txt)) sc.particles = 'rain'; else if (/কুয়াশা|fog/i.test(txt)) sc.particles = 'fog';
      sc.trans = transitionForChange({ village: P.model === 'village', prevBg: beat > 0 ? prevBgBefore : '', bg, prevLight, light: sc.light }); prevLight = sc.light; prevPresent = present.slice();
      if (sc.speaker) prevSpeaker = sc.speaker;
      beat += 1;
    });
    return { scenes: beat, backgrounds: bgs.size };
  }
  function autoDirect(i, fresh = false) {
    const sc = vis()[i]; const prev = vis().slice(0, i).reverse().find((s) => s.type === 'story'); const txt = String(sc.text || '');
    // Speaker prefix: exact existing character, or a plausible person
    // name (never "সময়:"-style stage directions) invented only up to
    // the character cap, with a gender-matched unused voice (BUG-A10).
    const nm = scriptSpeakerName(txt); let spk = '';
    if (nm) {
      let ch = P.chars.find((c) => c.name === nm);
      if (!ch && P.chars.length < Math.max(6, P.story.nChars || 3)) {
        const preKey = Object.keys(PRESETS).find((k) => nm === k || nm.startsWith(`${k} `));
        const pre = preKey ? PRESETS[preKey] : {};
        const female = !!pre.female || /^(মা|আম্মা|আম্মু|দাদি|নানি|খালা|ফুপু|চাচি|মামি|বোন|মেয়ে|বউ|স্ত্রী|mother|sister|wife)$/i.test(nm);
        ch = newChar({ ...pre, rig: pre.rig || (P.model === 'explainer' && !pre.ghost ? 'stick' : 'round'), name: nm, female, voice: castVoiceForCharacter({ ...pre, name: nm, female }, P.chars.map((x) => x.voice), P.settings.narratorVoice).voice, voiceStyle: presetVoiceStyle(nm, { ...pre, female }) });
        P.chars.push(ch);
      }
      if (ch) { spk = ch.id; sc.text = txt.replace(/^\s*[^:：\n]{1,24}[:：]\s*/, ''); }
    }
    // Preserve manual direction: only keyword hits (or a Name: prefix)
    // overwrite; no prefix keeps the existing speaker, no keyword keeps
    // the existing background/light/sound/camera/transition (B-12).
    if (fresh || spk || nm) sc.speaker = P.model === 'village' ? '' : spk;
    const found = (list) => { const hit = list.find(([re]) => re.test(txt)); return hit ? hit[1] : null; };
    const bgHit = inferSceneBg(txt) || found(KEY_BG); if (bgHit) sc.bg = bgHit; else if (fresh || !sc.bg) sc.bg = prev ? prev.bg : sc.bg || 'yard';
    const lightHit = found(KEY_LIGHT); if (lightHit) sc.light = lightHit; else if (fresh) sc.light = prev && prev.bg === sc.bg ? prev.light : P.model === 'horror' ? 'night' : 'day';
    const sfxHit = found(KEY_SFX); if (sfxHit) sc.sfx = sfxHit; else if (fresh) sc.sfx = 'none';
    let cast = !fresh && sc.cast && sc.cast.length ? sc.cast.map((k) => ({ ...k })) : prev && prev.bg === sc.bg ? prev.cast.map((k) => ({ ...k, expr: 'neutral', pose: 'idle', enter: 'none' })) : [];
    if (spk && !cast.some((k) => k.cid === spk)) cast.push({ cid: spk, x: 0.5, expr: 'neutral', pose: 'talk', dir: 1, enter: prev && prev.cast.length && cast.length ? 'right' : 'none' });
    // mentioned characters are physically there — never missing
    P.chars.forEach((ch) => { if (ch.id !== spk && mentionsName(txt, ch.name) && !cast.some((k) => k.cid === ch.id)) cast.push({ cid: ch.id, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: cast.length ? 'right' : 'none' }); });
    if (!cast.length && P.chars[0]) cast = [{ cid: P.chars[0].id, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }];
    sc.elements = extractSceneElements(txt, sc.elements);
    sc.cast = cast; if (!sc.cast.length || spk) relayout(sc); const ex = found(KEY_EXPR);
    cast.forEach((k) => { if (k.cid === spk || cast.length === 1) { if (ex) k.expr = ex; if (/!/.test(txt) && !ex) k.expr = 'surprised'; if (/সালাম/.test(txt)) k.pose = 'wave'; if (/দেখ|ওই যে|ঐ যে/.test(txt)) k.pose = 'point'; if (/ফোন/.test(txt)) k.pose = 'phone'; if (/আল্লাহ|দোয়া|মাফ/.test(txt)) k.pose = 'pray'; if (ex === 'cry') k.pose = 'cry'; const act = lineActionPose(sc.emotion, txt); if (act) k.pose = act; } else if (ex === 'cry' || ex === 'sad') k.expr = 'sad'; });
    if (sc.light === 'horror' && /হঠাৎ|চিৎকার/.test(txt)) sc.cam = 'shake'; else if (fresh) sc.cam = 'auto';
    if (P.model === 'village') sc.trans = 'cut'; else if (fresh) sc.trans = transitionForChange({ prevBg: prev ? prev.bg : '', bg: sc.bg, prevLight: prev ? prev.light : '', light: sc.light }); else if (bgHit && lightHit && prev && sc.trans === 'cut') sc.trans = transitionForChange({ prevBg: prev.bg, bg: sc.bg, prevLight: prev.light, light: sc.light });
  }

  // ═══════════ ⑥ EXPORT ═══════════
  const ep = U.$('[data-p="export"]', root);
  ep.innerHTML = `${aspectSelectorHtml('export')}<div class="card col"><h3>📐 Export format (এক্সপোর্ট ফরম্যাট)</h3><div class="row"><label>Resolution (রেজোলিউশন)<select data-x="res">${resolutionOptions(aspect()).map((o) => `<option value="${o.value}">${o.label}</option>`).join('')}</select></label><label>FPS<select data-x="fps"><option>24</option><option>30</option><option>60</option></select></label></div>
      <div class="small muted">⚠ 60fps renders much slower (about twice the frames of 30fps) — fine for short videos; keep 24/30fps for long stories.</div>
      <div class="row"><label>File (ফাইল)<select data-x="format"><option value="mp4">MP4</option><option value="webm">WebM</option></select></label><label>Quality (কোয়ালিটি)<select data-x="quality"><option value="medium">Medium (small file · মাঝারি)</option><option value="high">Good (ভালো)</option></select></label></div></div>
    <div class="card col"><h3>💬 Captions & brand (ক্যাপশন ও ব্র্যান্ড)</h3><label>Show dialogue (ডায়লগ দেখানো)<select data-x="subs">${opt(Object.keys(SUBS), P.settings.subs, SUBS)}</select></label><div class="row" style="flex-wrap:wrap;gap:10px"><label class="chk"><input type="checkbox" data-x="subtitlesOn" ${P.settings.subtitlesOn !== false ? 'checked' : ''}> Subtitles ON/OFF (সাবটাইটেল)</label><label class="chk"><input type="checkbox" data-x="speechOn" ${P.settings.speechOn !== false ? 'checked' : ''}> Floating speech bubble ON/OFF (ভাসমান স্পিচ বাবল)</label><label class="chk"><input type="checkbox" data-x="karaokeOn" ${P.settings.karaokeOn !== false ? 'checked' : ''}> Karaoke captions ON/OFF (ক্যাপশন)</label></div><div class="small muted">Each switch hides only its own layer, in preview and export. If the floating bubble is off, bottom subtitles show instead (and the other way round); karaoke off shows plain subtitles; subtitles off also hides karaoke. Turn all off for no dialogue text. One scene can override these in step 5. Speech bubble needs the speaker in the scene. Phone chat bubbles are scene content — the switches control its narration caption. (একটা বন্ধ করলে অন্যটা চলবে; সব বন্ধ করলে লেখা থাকবে না।)</div><label>Size (সাইজ)<input type="range" data-x="subSize" min="0.7" max="1.5" step="0.05" value="1"></label>
      <div class="row"><label style="flex:1">Watermark (ওয়াটারমার্ক)<input data-x="watermark" value="${U.esc(P.settings.watermark)}"></label><label style="flex:1">Channel name — end screen (চ্যানেলের নাম)<input data-x="channel" value="${U.esc(P.settings.channel)}"></label></div>
      <div class="row"><label class="chk"><input type="checkbox" data-x="autoLook" ${P.settings.autoLook ? 'checked' : ''}> Others look at the speaker (বক্তার দিকে তাকাবে)</label><label class="chk"><input type="checkbox" data-x="gestures" ${P.settings.gestures ? 'checked' : ''}> Hands move while talking (হাত নড়বে)</label></div>
      <div class="row"><label>Episode number — Village Story only (পর্ব নম্বর)<input type="number" data-x="episode" min="1" step="1" value="${P.settings.episode || 1}" style="width:80px"></label><label class="chk"><input type="checkbox" data-x="episodeBadge" ${P.settings.episodeBadge ? 'checked' : ''}> Show the red episode badge — Village Story only (পর্ব ব্যাজ, শুধু গ্রামের গল্পে)</label></div></div>
    <div class="card col"><h3>🎬 Export video (ভিডিও এক্সপোর্ট)</h3><div class="row"><label>From scene (দৃশ্য থেকে)<input type="number" data-x="from" min="1" step="1" value="1" style="width:70px"></label><label>To (পর্যন্ত)<input type="number" data-x="to" min="1" step="1" value="999" style="width:70px"></label></div>
      <div class="small muted">Exporting a long story in parts is faster. 720p / 24fps / Medium is fastest. Quality changes encoder bitrate (Good = larger file). (ভালো কোয়ালিটি = বড় ফাইল)</div>
      <div class="row"><button data-a="export">● Export video (এক্সপোর্ট)</button><button class="sec" data-a="cancel" disabled>Cancel export (বাতিল)</button></div><div class="progress"><div class="ebar"></div></div><div class="small muted est"></div>
      <div class="exportDone" hidden style="padding:10px;border-radius:10px;background:#e7f7ec;color:#14532d"></div></div>
    <div class="card col"><h3>🖼 Thumbnail (থাম্বনেইল)</h3><label>Big text (বড় লেখা)<input class="thT" value=""></label><label>Small text (ছোট লেখা)<input class="thS" value=""></label><div class="small muted">Text you type stays — AI story/voice generation never overwrites it.</div><div class="row"><label>Colour (রং)<input type="color" class="thC" value="#ffd400"></label><button class="sec" data-a="thumb">Thumbnail PNG</button><button class="sec" data-a="thumb9">Hook thumbnail PNG 9:16 (720×1280)</button><button class="sec" data-a="frame">This frame PNG (ফ্রেম)</button></div></div>
    <div class="card col"><h3>📄 Other (অন্যান্য)</h3><div class="row"><button class="sec small" data-a="srtOut">Download SRT (ডাউনলোড)</button><button class="sec small" data-a="scriptOut">Script (.txt · স্ক্রিপ্ট)</button></div></div>`;
  function syncExport() {
    P.aspect = normalizeAspect(P.aspect); syncAspectUi();
    const set = (k, v) => { const el = U.$(`[data-x="${k}"]`, ep); if (el) { if (el.type === 'checkbox') el.checked = !!v; else if (el.value !== String(v)) el.value = v; } };
    const ex = P.settings.export || {};
    set('aspect', aspect()); set('res', ['720', '1080'].includes(String(ex.res)) ? String(ex.res) : '720'); set('fps', ex.fps || '24');
    set('format', ex.format || 'mp4'); set('quality', ex.quality || 'medium');
    const range = resolveExportRange(ex, vis().length);
    P.settings.export = { ...ex, from: range.explicit ? String(range.from) : '1', to: range.explicit ? String(range.to) : '999', rangeExplicit: range.explicit };
    set('from', range.from); set('to', range.to);
    set('watermark', P.settings.watermark || ''); set('channel', P.settings.channel || '');
    set('subs', P.settings.subs || 'auto'); set('subSize', P.settings.subSize == null ? 1 : P.settings.subSize);
    set('autoLook', P.settings.autoLook); set('gestures', P.settings.gestures);
    set('subtitlesOn', P.settings.subtitlesOn !== false); set('speechOn', P.settings.speechOn !== false); set('karaokeOn', P.settings.karaokeOn !== false);
    set('episode', P.settings.episode || 1); set('episodeBadge', P.settings.episodeBadge);
    const villageOnly = P.model === 'village';
    ['episode', 'episodeBadge'].forEach((k) => { const el = U.$(`[data-x="${k}"]`, ep); if (el) { el.disabled = !villageOnly; el.title = villageOnly ? '' : 'Village Story model only (শুধু গ্রামের গল্প মডেলে)'; } });
    thumbColor = /^#[0-9a-f]{6}$/i.test(P.settings.thumbColor || '') ? P.settings.thumbColor : '#ffd400'; const thC = U.$('.thC', ep); if (thC) thC.value = thumbColor;
    if (!thumbDirty.title) U.$('.thT', ep).value = (P.story.thumb && P.story.thumb.title) || P.story.title || '';
    if (!thumbDirty.sub) U.$('.thS', ep).value = (P.story.thumb && P.story.thumb.sub) || '';
  }
  ep.addEventListener('input', (e) => { if (!e.target.classList.contains('thT') && !e.target.classList.contains('thS') && !e.target.classList.contains('thC')) invalidateExport(); const k = e.target.dataset.x; if (e.target.classList.contains('thC')) { P.settings.thumbColor = e.target.value; thumbColor = e.target.value; return; } if (['res', 'fps', 'format', 'quality', 'from', 'to'].includes(k)) { P.settings.export = { ...(P.settings.export || {}), [k]: e.target.value, ...(k === 'from' || k === 'to' ? { rangeExplicit: true } : {}) }; const eb = B('export'); if (eb) { delete eb.dataset.silentOk; eb.textContent = '● Export video (এক্সপোর্ট)'; } saveAutosave(true); } if (e.target.classList.contains('thT')) { thumbDirty.title = true; if (!P.story.thumb) P.story.thumb = { title: '', sub: '' }; P.story.thumb.title = e.target.value; return; } if (e.target.classList.contains('thS')) { thumbDirty.sub = true; if (!P.story.thumb) P.story.thumb = { title: '', sub: '' }; P.story.thumb.sub = e.target.value; return; } if (['subs', 'watermark', 'channel'].includes(k)) P.settings[k] = e.target.value; if (k === 'subSize') P.settings.subSize = +e.target.value; if (k === 'autoLook' || k === 'gestures' || k === 'episodeBadge' || k === 'subtitlesOn' || k === 'speechOn' || k === 'karaokeOn') { P.settings[k] = e.target.checked; saveAutosave(true); } if (k === 'episode') P.settings.episode = Math.max(1, Math.round(+e.target.value) || 1); draw(); });
  const XV = () => Object.fromEntries(U.$$('[data-x]', ep).map((el) => [el.dataset.x, el.value]));
  const bar = U.$('.ebar', ep);
  async function mixAudio(a, b, signal) { const sr = 44100; const len = Math.max(1, Math.round((b - a) * sr)); const oc = new OfflineAudioContext(2, len, sr); const { mix, sfxGain } = makeMix(oc); let any = (voiceMode === 'upload' && !!voice) || (voiceMode === 'ai' && vis().some((sc) => currentClip(sc) && sc.end > a && sc.start < b)); scheduleVoice(oc, mix, a, 0); if (music) {
      const src = oc.createBufferSource(); src.buffer = music; src.loop = true;
      const g = oc.createGain(); scheduleMusicGain(g, a, 0, b);
      // Fade in/out on a SEPARATE gain so it multiplies the per-scene
      // level instead of overwriting it with the global volume (#2).
      const fade = oc.createGain(); const span = b - a;
      fade.gain.setValueAtTime(0, 0);
      fade.gain.linearRampToValueAtTime(1, Math.min(1.2, span));
      fade.gain.setValueAtTime(1, Math.max(Math.min(1.2, span), span - 1.5));
      fade.gain.linearRampToValueAtTime(0, span);
      const duck = oc.createGain(); scheduleDucking(oc, duck, a, 0, b);
      src.connect(g); g.connect(fade); fade.connect(duck); duck.connect(mix);
      src.start(0, a % music.duration); any = true;
    } const beforeSfx = any; scheduleSfx(oc, sfxGain, a, b, 0); if (!beforeSfx && vis().some((sc) => sc.sfx && sc.sfx !== 'none' && sc.end > a && sc.start < b)) any = true; if (!any) return null; if (signal && signal.aborted) { const e = new Error('Cancelled'); e.name = 'AbortError'; throw e; } const rendered = oc.startRendering(); if (!signal) return rendered; return Promise.race([rendered, new Promise((_, reject) => { signal.addEventListener('abort', () => { const e = new Error('Cancelled'); e.name = 'AbortError'; reject(e); }, { once: true }); })]); }
  // Export result: NO silent auto-download. The blob URL is kept so
  // the explicit download button can be used (and re-used) until the
  // next export replaces it or the tool unmounts.
  function showExportDone(blob, name, meta) {
    if (lastExport && lastExport.url) URL.revokeObjectURL(lastExport.url);
    const url = URL.createObjectURL(blob);
    lastExport = { url, name, size: blob.size, meta };
    const box = U.$('.exportDone', ep);
    box.hidden = false;
    box.innerHTML = `<div><b>✓ Video ready (ভিডিও তৈরি)</b></div><div class="small" style="word-break:break-all;margin:4px 0">${U.esc(name)} · ${formatBytes(blob.size)}${meta ? ` · ${U.esc(meta)}` : ''}</div><a href="${url}" download="${U.esc(name)}" style="display:inline-block;padding:9px 16px;border-radius:9px;background:#16a34a;color:#fff;font-weight:700;text-decoration:none">⬇ Download video (ডাউনলোড করুন)</a><div class="small" style="margin-top:5px">If it did not download, press this button again — the file is kept here, no re-export needed.</div>`;
    U.$('.est', ep).textContent = '';
    st.textContent = `✓ Video ready: ${name} (${formatBytes(blob.size)}) — press the download button in the export panel.`;
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  B('export').onclick = async (e) => {
    if (abort) { st.textContent = '⚠ Export is already running — cancel it first. (এক্সপোর্ট চলছে)'; return; }
    const busy = busyReason();
    if (busy) {
      st.textContent = `⚠ Another job is running (${busy}) — finish or stop it before exporting, so the video cannot change mid-encode. (চলমান কাজ শেষ করুন)`;
      return;
    }
    const sc = vis();
    if (!sc.length) { st.textContent = '⚠ No scenes to export. (দৃশ্য নেই)'; return; }
    const v = validateExportSettings({ ...XV(), aspect: aspect() }, sc.length);
    if (v.error === 'from-beyond') { st.textContent = `⚠ From scene is beyond the last scene (${sc.length}) — pick a scene between 1 and ${sc.length}. (দৃশ্য নম্বর ঠিক করুন)`; return; }
    const { i0, i1, adjusted } = v;
    const fromEl = U.$('[data-x="from"]', ep); const toEl = U.$('[data-x="to"]', ep);
    if (fromEl) fromEl.value = String(i0 + 1); if (toEl) toEl.value = String(i1 + 1);
    const rangeExplicit = !!(P.settings.export && P.settings.export.rangeExplicit === true);
    P.settings.export = { res: v.res, fps: String(v.fps), format: v.format, quality: v.quality, from: rangeExplicit ? String(v.from) : '1', to: rangeExplicit ? String(v.to) : '999', rangeExplicit };
    const a = sc[i0].start; const b2 = sc[i1].end; const W = v.w; const H = v.h; const fps = v.fps;
    const rangeScenes = sc.slice(i0, i1 + 1);
    const clipDurs = rangeScenes.map((x) => { const cl = currentClip(x); return cl ? clipEffDur(cl) : null; });
    const staleN = countSilentLines(rangeScenes, rangeScenes.map((x) => !!currentClip(x)), voiceMode, {
      uploadDuration: voiceMode === 'upload' && voice ? voice.duration : null,
      clipDurations: clipDurs,
    });
    // B-04: a clip longer than its manual/SRT scene would overlap the
    // next line — warn on the same two-press gate; playback is also
    // clamped at the scene end, so exporting anyway trims the tail.
    const overlapN = voiceMode === 'ai' ? countClipOverlaps(rangeScenes, rangeScenes.map((x) => !!currentClip(x)), clipDurs) : 0;
    if ((staleN || overlapN) && e.target.dataset.silentOk !== '1') {
      e.target.dataset.silentOk = '1'; e.target.textContent = `⚠ Export anyway${staleN ? ` — ${staleN} silent line(s)` : ''}${overlapN ? ` — ${overlapN} overlapping line(s)` : ''} (তবু এক্সপোর্ট)`;
      st.textContent = `⚠ ${staleN ? `${staleN} line(s) have no current voice and will be SILENT in the video. ` : ''}${overlapN ? `${overlapN} voice clip(s) are longer than their scene and will be trimmed at the scene end so they cannot talk over the next line — lengthen those scenes (or turn off manual duration) to hear the full line. ` : ''}Fix in step 4/5, or press Export again to export anyway. (সতর্কতা দেখে আবার চাপুন)`;
      return;
    }
    delete e.target.dataset.silentOk; e.target.textContent = '● Export video (এক্সপোর্ট)';
    const cv = U.canvas(W, H); const cx = cv.getContext('2d'); e.target.disabled = true; const cancelBtn = B('cancel'); if (cancelBtn) cancelBtn.disabled = false; abort = new AbortController(); setPlaying(false);
    try {
      bar.style.width = '2%'; U.$('.est', ep).textContent = `Mixing audio… ${W}×${H}`;
      st.textContent = `${adjusted ? `Export range adjusted to scenes ${i0 + 1}–${i1 + 1}. ` : ''}Exporting ${W}×${H} (${aspect()}) · ${fps}fps — mixing audio… (অডিও মিক্স হচ্ছে)`;
      const audio = await mixAudio(a, b2, abort.signal);
      if (abort.signal.aborted) { const er = new Error('Cancelled'); er.name = 'AbortError'; throw er; }
      const tEncode = performance.now();
      const r = await U.encodeVideo(cv, { fps, duration: b2 - a, format: v.format, quality: v.quality, audio, signal: abort.signal, draw: (tt) => frame(cx, W, H, a + tt), onProgress: (pr) => { const pct = Math.max(0, Math.min(100, Math.round((Number(pr) || 0) * 100))); bar.style.width = `${pct}%`; const el = (performance.now() - tEncode) / 1000; U.$('.est', ep).textContent = pr > 0.02 ? `${pct}% · ${W}×${H} · elapsed ${fmt(el)} · about ${fmt((el / pr) * (1 - pr))} left — Cancel stops it` : `Starting… ${W}×${H}`; } });
      if (abort.signal.aborted) { const er = new Error('Cancelled'); er.name = 'AbortError'; throw er; }
      showExportDone(r.blob, exportFileName({ projectName: P.story.title || P.name, title: P.story.title, from: i0 + 1, to: i1 + 1, w: W, h: H, ext: r.ext }), `${W}×${H} · ${fps}fps · length ${fmt(b2 - a)} · scenes ${i0 + 1}–${i1 + 1}${staleN ? ` · ⚠ ${staleN} line(s) had stale/missing voice and are silent — re-voice in step 4` : ''}${overlapN ? ` · ⚠ ${overlapN} clip(s) trimmed at scene end (longer than scene)` : ''}${r.warning ? ` · ⚠ ${r.warning}` : ''}`);
      if (staleN || overlapN || r.warning) st.textContent = `⚠ Video ready${staleN ? `, but ${staleN} line(s) had stale/missing voice and are silent in it — re-voice in step 4, then export again` : ''}${overlapN ? `, ${overlapN} clip(s) were trimmed at their scene end` : ''}${r.warning ? `. ${r.warning}` : ''} (সতর্কতা দেখুন)`;
    } catch (err) { st.textContent = (err.message === 'Cancelled' || err.name === 'AbortError') ? 'Cancelled (বাতিল করা হয়েছে)' : `Problem: ${err.message}`; }
    e.target.disabled = false; const cb2 = B('cancel'); if (cb2) cb2.disabled = true; bar.style.width = '0'; abort = null; saveAutosave(true);
  };
  B('cancel').onclick = () => { if (abort) { abort.abort(); st.textContent = 'Cancelling export… (বাতিল হচ্ছে)'; } else st.textContent = 'No export is running. (এক্সপোর্ট চলছে না)'; };
  B('frame').onclick = async () => { try { if (!vis().length) { st.textContent = '⚠ No scenes yet — add a scene before downloading a frame. (দৃশ্য নেই)'; return; } const [W, H] = dims(+XV().res); const c = U.canvas(W, H); frame(c.getContext('2d'), W, H, t); const blob = await U.canvasBlob(c); if (!blob) throw new Error('could not render the frame'); U.download(blob, `frame_${W}x${H}.png`); st.textContent = '✓ Frame PNG downloaded.'; } catch (err) { st.textContent = `Problem: frame PNG failed — ${err.message}`; } };
  async function makeThumb(hook) {
    if (!vis().length) { st.textContent = '⚠ No scenes yet — add a scene before downloading a thumbnail. (দৃশ্য নেই)'; return; }
    const thumbAspect = hook ? '9:16' : aspect();
    const [W, H] = thumbDims(thumbAspect);
    const portrait = H > W;
    const c = U.canvas(W, H); const x = c.getContext('2d');
    const keep = { subs: P.settings.subs, wm: P.settings.watermark };
    const thumbAt = thumbFrameTime(vis(), t);
    try {
      P.settings.subs = 'none'; P.settings.watermark = '';
      // C11 clean frame: no watermark, scene overlay or episode
      // badge under the thumbnail text; a title/outro playhead uses
      // the first story frame instead of baking in title/subscribe.
      frame(x, W, H, thumbAt.time, { clean: true });
    } finally {
      P.settings.subs = keep.subs; P.settings.watermark = keep.wm;
    }
    const g = x.createLinearGradient(0, 0, 0, H * (portrait ? 0.34 : 0.45)); g.addColorStop(0, 'rgba(0,0,0,.78)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H * (portrait ? 0.34 : 0.45));
    const T = U.$('.thT', ep).value; const Sx = U.$('.thS', ep).value; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    // The picked colour is honoured in every model, horror included.
    const fill = U.$('.thC', ep).value || '#ffd400';
    let fs = Math.round(W * 0.088); x.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`;
    let lines = wrap(x, T, W * 0.9);
    while (lines.length && (lines.length > 3 || Math.max(...lines.map((l) => x.measureText(l).width)) > W * 0.92) && fs > 28) { fs -= 4; x.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`; lines = wrap(x, T, W * 0.9); }
    if (lines.length > 3) { // ellipsise the overflow instead of running off-frame (T-1)
      lines = [lines[0], lines[1], fitTextToWidth(lines.slice(2).join(' '), W * 0.9, (v) => x.measureText(v).width)];
    }
    const topY = Math.round(H * (portrait ? 0.14 : 0.15));
    lines.forEach((l, i) => { const y = topY + i * fs * 1.12; x.lineWidth = fs * 0.16; x.strokeStyle = '#000'; x.strokeText(l, W / 2, y); x.fillStyle = fill; x.fillText(l, W / 2, y); });
    // frame() already drew the village badge (except on outro) — draw it
    // here only when frame() did not, never twice.
    // Outro thumbnail matches outro video: no episode badge on either.
    if (Sx) {
      // Wrap + shrink the sub-line inside its pill; clip as a final
      // guard so long text can never spill outside (audit T-1).
      let sfs = 44; x.font = `800 ${sfs}px "${FONT}", sans-serif`;
      let subLines = wrap(x, Sx, W - 160);
      while (subLines.length > 2 && sfs > 18) { sfs -= 2; x.font = `800 ${sfs}px "${FONT}", sans-serif`; subLines = wrap(x, Sx, W - 160); }
      if (subLines.length > 2) subLines = [subLines[0], fitTextToWidth(subLines.slice(1).join(' '), W - 160, (v) => x.measureText(v).width)];
      const tw = Math.min(W - 80, Math.max(...subLines.map((l) => x.measureText(l).width)) + 40);
      const pillH = Math.round(subLines.length * sfs * 1.25 + 24);
      const pillX = W - tw - 40; const pillY = H - 40 - pillH;
      x.fillStyle = '#d6202a'; x.beginPath(); x.roundRect(pillX, pillY, tw, pillH, 10); x.fill();
      x.save(); x.beginPath(); x.roundRect(pillX, pillY, tw, pillH, 10); x.clip();
      x.fillStyle = '#fff';
      subLines.forEach((l, i) => x.fillText(l, pillX + tw / 2, pillY + pillH / 2 + (i - (subLines.length - 1) / 2) * sfs * 1.25));
      x.restore();
    }
    const thumbBlob = await U.canvasBlob(c);
    if (!thumbBlob) throw new Error('could not render the thumbnail');
    U.download(thumbBlob, `${hook ? 'hook_thumbnail' : 'thumbnail'}_${W}x${H}.png`); st.textContent = `✓ Thumbnail PNG downloaded (${thumbAspect} · ${W}×${H})${thumbAt.redirected ? ' — used a story frame (playhead was on the title/outro card)' : ''}${T.trim() ? '' : ' — ⚠ big text was empty, so the thumbnail has no headline'}.`;
  }
  B('thumb').onclick = () => { makeThumb(false).catch((err) => { st.textContent = `Problem: thumbnail failed — ${err.message}`; }); };
  B('thumb9').onclick = () => { makeThumb(true).catch((err) => { st.textContent = `Problem: thumbnail failed — ${err.message}`; }); };
  const who = (s) => { const ch = charById(s.speaker); return ch ? `${ch.name}: ` : ''; };
  B('srtOut').onclick = () => { try { const body = buildSrtText(vis().map((sc) => ({ ...sc, text: stripName(sc.text), speakerName: (charById(sc.speaker) || {}).name || '' }))); if (!body) { st.textContent = '⚠ No spoken lines to export as SRT yet. (SRT-তে দেওয়ার মতো লাইন নেই)'; return; } U.text(body, 'story.srt'); st.textContent = '✓ SRT downloaded.'; } catch (err) { st.textContent = `Problem: SRT download failed — ${err.message}`; } };
  B('scriptOut').onclick = () => { try { U.text(`${P.story.title || ''}\n\n${vis().filter((s) => s.type === 'story' || s.type === 'info' || s.type === 'chat').map((s) => `${who(s)}${stripName(s.text)}`).join('\n')}`, 'story-script.txt'); st.textContent = '✓ Script downloaded.'; } catch (err) { st.textContent = `Problem: script download failed — ${err.message}`; } };

  function refreshAll() { renderModel(); renderStory(); renderChars(); renderScenes(); syncExport(); draw(); }
  restorePreVillage();
  refreshAll();
  if (autosaveExport) applyExportSettings(autosaveExport);
  P.aspect = normalizeAspect(P.aspect); syncExport(); draw();
  if (!restoredAutosave) { markClean(); if (lastDemoKey && P.story.withVoice !== false) attachInjectedDemoVoice(lastDemoKey); // B2: fresh demo
  } else if (lastDemoKey && P.story.withVoice !== false) attachInjectedDemoVoice(lastDemoKey); // AS-1/B2: autosave-restored demo re-attaches
  if (autosaveCorruptNote) st.textContent = autosaveCorruptNote;
  else if (restoredAutosave) st.textContent = lastDemoKey
    ? '✓ Autosaved demo project restored — its pre-made voice is reattaching (no voice limit used); uploaded voice/music are not stored. (অটোসেভ থেকে ফিরেছে; ডেমো ভয়েস লাগছে।)'
    : '✓ Autosaved project restored (scenes/settings) — voice clips, uploaded voice and music are not stored in the browser, so re-voice in step 4 and re-add music if needed. (অটোসেভ থেকে ফিরেছে; ভয়েস আবার বানান।)';
  // Autosave: cheap change-check every 3s catches every edit path
  // (typing, sliders, scene edits) without hooking each handler.
  const autosaveTimer = setInterval(() => saveAutosave(false), 3000);
  const autosaveOnHide = () => saveAutosave(true);
  const autosaveOnVisibility = () => { if (document.visibilityState === 'hidden') saveAutosave(true); };
  // Cross-tab guard (AS-3): another tab writing the autosave pauses
  // this tab's autosave instead of last-writer-wins clobbering.
  const autosaveOnStorage = (e) => {
    if (e.key !== 'cartoonAutosave' || !e.newValue) return;
    if (e.newValue.replace(/"savedAt":\d+/, '') === lastAutosaveJson) return;
    if (!autosaveConflict) { autosaveConflict = true; st.textContent = '⚠ This project was changed in another tab — autosave is paused in this tab so it cannot overwrite that work. Save (.json) here if needed, then reload to continue from the other tab. (অন্য ট্যাবে বদলেছে)'; }
  };
  window.addEventListener('beforeunload', autosaveOnHide);
  document.addEventListener('visibilitychange', autosaveOnVisibility);
  window.addEventListener('storage', autosaveOnStorage);
  const ro = new ResizeObserver(() => draw()); ro.observe(pv.parentElement);
  return () => { stopDemoSample(); saveAutosave(true); clearInterval(autosaveTimer); window.removeEventListener('beforeunload', autosaveOnHide); document.removeEventListener('visibilitychange', autosaveOnVisibility); window.removeEventListener('storage', autosaveOnStorage); window.removeEventListener('pointerup', scrubUp); clearTimeout(seekTimer); setPlaying(false); ro.disconnect(); stObserver.disconnect(); errBar.remove(); invalidateExport(); if (abort) abort.abort(); if (aiAbort) aiAbort.abort(); if (voiceAbort) { voiceAbort.stop = true; if (voiceAbort.ctl) voiceAbort.ctl.abort(); } if (regenCtl) regenCtl.abort(); if (previewAc) previewAc.close(); };
}
