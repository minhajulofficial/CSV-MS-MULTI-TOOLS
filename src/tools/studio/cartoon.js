// Cartoon Story Maker — AI-assisted flat 2D Bangla story videos.
// Steps: ① style model ② AI story (or own script/SRT) ③ characters ④ AI voice (or own voice) ⑤ scene editor ⑥ export.
import { U } from './core';
import {
  WW, WH, GROUND, SKINS, HAIR, OUTFITS, BOTTOMS, EXPR, POSES, AGES, BGS, ICONS, PARTICLES, PROPS,
  newChar, DEMO_CHARS, drawChar, drawBg, drawLight, drawIcon, drawParticles, isOutdoor, ANIMATED_BGS, mouthShapeFor,
} from './cartoon_art';
import { GENRES, MODELS, VOICES, aiOutline, aiPart, aiCharacter, aiImproveLine, tts, hasVoiceSource, voiceKeyInfo, seoForCompletedStory, targetLineCount, partTargetLines, estimateLineSeconds, estimateSceneSeconds, estimateScenesDuration, dedupeNearDuplicates } from './cartoon_ai';
import { runVoiceBatch } from './cartoon_tts';

const FONT = 'Hind Siliguri';
const LIGHTS = { day: 'Day (দিন)', evening: 'Afternoon / evening (বিকেল)', night: 'Night (রাত)', lantern: 'Night + hurricane lamp (হারিকেন)', horror: 'Horror (dark · অন্ধকার)', flashback: 'Flashback (sepia · ফ্ল্যাশব্যাক)' };
const CAMS = { auto: 'Auto (অটো)', calm: 'Calm slow zoom (শান্ত জুম)', static: 'Static (light drift · স্থির)', zoomIn: 'Slow zoom in (জুম ইন)', zoomOut: 'Zoom out (জুম আউট)', speaker: 'Speaker close-up (ক্লোজআপ)', panLR: 'Pan →', panRL: 'Pan ←', shake: 'Shake (horror · ঝাঁকুনি)' };
const TRANS = { cut: 'Cut (কাট)', fade: 'Fade to black (কালো ফেড)', flash: 'White flash (সাদা ফ্ল্যাশ)', slide: 'Slide (স্লাইড)', zoom: 'Zoom (জুম)' };
const SFX = { none: '—', knock: 'Door knock (টোকা)', thunder: 'Thunder (বজ্রপাত)', heartbeat: 'Heartbeat (হার্টবিট)', whoosh: 'Whoosh (হুশ)', pop: 'Pop (পপ)', ding: 'Ding (টুং)', rain: 'Rain (whole scene · বৃষ্টি)', wind: 'Wind (whole scene · বাতাস)' };
const LAYOUTS = { icons: 'Icon row (আইকন সারি)', bullets: 'Bullet list (পয়েন্ট লিস্ট)', counter: 'Counting number (সংখ্যা গোনা)', compare: 'Comparison bars (তুলনা বার)', table: 'Accounts table (হিসাব টেবিল)' };
const TYPES = { story: 'Story scene (গল্পের দৃশ্য)', chat: 'Phone chat (ফোন চ্যাট)', info: 'Info / accounts (ইনফো)', title: 'Title card (টাইটেল কার্ড)', outro: 'Outro (subscribe · শেষ)' };
const SUBS = { auto: 'By model (auto · অটো)', bubble: 'Speech bubble (স্পিচ বাবল)', bottom: 'Bottom subtitles (সাবটাইটেল)', karaoke: 'Big captions (word highlight · ক্যাপশন)', none: 'None (কিছু না)' };
const EXPR_BN = { neutral: 'Neutral (স্বাভাবিক)', happy: 'Happy (হাসি)', laugh: 'Big laugh (অট্টহাসি)', sad: 'Sad (দুঃখ)', cry: 'Crying (কান্না)', angry: 'Angry (রাগ)', surprised: 'Surprised (অবাক)', scared: 'Scared (ভয়)', worried: 'Worried (চিন্তিত)', thinking: 'Thinking (ভাবনা)', sleepy: 'Sleepy (ঘুম ঘুম)', creepy: 'Creepy smile (ভৌতিক হাসি)' };
const POSE_BN = { idle: 'Standing (দাঁড়িয়ে)', talk: 'Talking pose (কথা বলা)', point: 'Pointing (আঙুল দেখানো)', wave: 'Waving (হাত নাড়া)', think: 'Thinking (চিন্তা)', hips: 'Hands on hips (কোমরে হাত)', handsUp: 'Both hands up (হাত উপরে)', shrug: 'Shrug (কাঁধ ঝাঁকানো)', pray: 'Praying (দোয়া)', phone: 'On phone (ফোনে)', cry: 'Wiping eyes (চোখ মোছা)', arms: 'Arms folded (হাত ভাঁজ)', run: 'Running (দৌড়)', sit: 'Sitting (বসা)', lie: 'Lying (শোয়া)', bag: 'Bag on shoulder (কাঁধে ব্যাগ)', umbrella: 'Holding umbrella (ছাতা)' };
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
};
const KEY_BG = [[/বৃদ্ধাশ্রম/, 'oldage'], [/মসজিদ/, 'mosque'], [/মাদ্রাসা/, 'madrasa'], [/চায়ের দোকান|চা স্টল|চায়ের স্টল/, 'teastall'], [/নদীর ঘাট|নৌকা|ঘাট/, 'ghat'], [/প্রাসাদ|রাজবাড়ি/, 'palace'], [/রেলস্টেশন|স্টেশন|ট্রেন/, 'station'], [/বিয়েবাড়ি|বিয়ে বাড়ি/, 'wedding'], [/ছাদ/, 'rooftop'], [/খেলার মাঠ/, 'playground'], [/হাট/, 'haat'], [/রান্না|চুলা/, 'kitchen'], [/খাবার টেবিল|খাইতে বস|খেতে বস/, 'dining'], [/শোবার|বিছানা/, 'bedroom'], [/উঠান|উঠোন/, 'yard'], [/দোকান/, 'shop'], [/বাজার/, 'market'], [/স্কুল|ক্লাস/, 'school'], [/হাসপাতাল|ডাক্তার/, 'hospital'], [/অফিস/, 'office'], [/শহর|ঢাকা/, 'city'], [/রাস্তা|রিকশা/, 'road'], [/কবর|গোরস্থান|শ্মশান/, 'graveyard'], [/পুকুর/, 'pond'], [/ক্ষেত|মাঠ|নদী/, 'field'], [/ঘরে|টিভি/, 'living']];
const KEY_LIGHT = [[/ভূত|জ্বিন|অশরীরী|নিশি|পেত্নী/, 'horror'], [/হারিকেন|কুপি|লন্ঠন/, 'lantern'], [/রাত|রাইত|মাঝরাত/, 'night'], [/সন্ধ্যা|বিকাল|বিকেল/, 'evening'], [/ছোটবেলা|মনে পড়|নব্বই/, 'flashback']];
const KEY_EXPR = [[/কান্দ|কাঁদ|চোখে পানি/, 'cry'], [/হাহা|হাসতে হাসতে/, 'laugh'], [/হাস|খুশি|আনন্দ/, 'happy'], [/রাগ|চিল্লা|ধমক/, 'angry'], [/ভয়|আতঙ্ক/, 'scared'], [/অবাক/, 'surprised'], [/চিন্তা/, 'worried'], [/দুঃখ|কষ্ট|মন খারাপ/, 'sad']];
const KEY_SFX = [[/দরজায়|টোকা|ঠক ঠক/, 'knock'], [/বজ্র|ঠাডা/, 'thunder'], [/বৃষ্টি/, 'rain'], [/বাতাস|ঝড়/, 'wind'], [/বুক ধড়ফড়/, 'heartbeat']];

const sid = () => `s${Math.random().toString(36).slice(2, 8)}`;
const fmt = (t) => { const m = Math.floor(t / 60); const s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const back = (x) => { const c1 = 1.7; return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const layoutX = (n) => ([[0.5], [0.36, 0.64], [0.26, 0.5, 0.74], [0.2, 0.4, 0.6, 0.8]][Math.min(n, 4) - 1] || [0.5]);
// Canonical duration model lives in cartoon_ai.js — every panel and
// the timeline derive from it, so estimates can never disagree.
const estDur = (txt) => estimateLineSeconds(txt);
const baseScene = (o) => ({ id: sid(), start: 0, end: 3, text: '', speaker: '', emotion: '', cast: [], bg: 'yard', light: 'day', cam: 'auto', trans: 'cut', sfx: 'none', particles: 'auto', type: 'story', frame: 'auto', info: { title: '', layout: 'icons', lines: '' }, chat: { kind: 'group', title: '', members: '', messages: [] }, ...o });
const bnNum = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

// __PURE_HELPERS_START__
// Pure UI helpers (no DOM / no imports) — unit-tested by extracting this
// block in tests/ui.test.mjs. Keep everything between the markers
// self-contained: only reference names defined inside the block.
export const bnDigits = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

// Preview sizing: fit the aspect box inside (availW × maxH) in CSS px,
// then size the canvas backing store at devicePixelRatio (capped at 2×
// and a 1920px long edge) so the preview is never upscaled/blurry and
// never distorted by a max-height clamp. Backing ≥ CSS size whenever
// the CSS box itself fits under the cap.
export function previewBox(aspect, availW, maxH, dpr) {
  const ratio = aspect === '9:16' ? 9 / 16 : aspect === '1:1' ? 1 : 16 / 9;
  const aw = Math.max(200, Number(availW) || 640);
  const mh = Math.max(200, Number(maxH) || 560);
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
    .slice(0, 60)
    .replace(/-+$/g, '');
  return clean || fallback;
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
    const spk = s.speaker && byId.get(s.speaker) ? byId.get(s.speaker).name : 'ন্যারেটর';
    const poses = (Array.isArray(s.cast) ? s.cast : [])
      .map((k) => { const ch = byId.get(k.cid); return ch ? `${ch.name} (${poseBn[k.pose] || k.pose || 'idle'})` : null; })
      .filter(Boolean)
      .join(', ');
    return {
      index: i,
      speaker: spk,
      poses,
      label: `${i + 1}. ${typeBn[s.type] || s.type || 'Story scene'} · speaker: ${spk} · pose: ${poses || '—'}`,
      text: String(s.text || '').trim(),
    };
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

// Voice "থামান" (stop) button: visible ONLY while a voice batch is
// actually running. Idle/complete/error/cancelled all hide it — it
// used to stay on screen after a successful run (QA 2026-12-27).
export function voiceStopVisible(state) {
  return state === 'running';
}

export function isErrorStatus(msg) {
  return /সমস্যা|✗|⚠|ব্যর্থ|পাওয়া যায়নি|লাগবে|যায়নি|error|failed/i.test(String(msg || ''));
}
// __PURE_HELPERS_END__

// Whole-story duration estimate (title + outro + spoken scenes) from
// the canonical model in cartoon_ai.js. The AI-story banner, voice
// panel, scene editor and pre-voice timeline all show this number.
export function estimateSpokenDuration(scenes, textOf) {
  return estimateScenesDuration(scenes, textOf);
}

function demoProject(model = 'family') {
  if (model === 'village') return villageDemoProject();
  const chars = DEMO_CHARS().map((c, i) => ({ ...c, voice: c.female ? VOICES.female[i % 5] : VOICES.male[i % 5], voiceStyle: '' }));
  const cast = (ids, ex = {}) => ids.map((cid, i) => ({ cid, x: layoutX(ids.length)[i], expr: ex[cid] || 'neutral', pose: 'idle', dir: layoutX(ids.length)[i] < 0.5 ? 1 : -1, enter: 'none' }));
  const list = [
    baseScene({ type: 'title', text: 'জানালার ওপাশের টিভি', emotion: 'নব্বইয়ের দশকের এক টিভির গল্প', bg: 'yard', end: 3 }),
    baseScene({ text: 'নব্বইয়ের দশকের কথা। আমাগো গ্রামে তখন একটাই টিভি আছিলো।', bg: 'yard', cast: cast(['rafi']), trans: 'fade' }),
    baseScene({ text: 'পড়ালেখা শেষ কর, তারপর টিভি!', speaker: 'abba', bg: 'living', cast: cast(['abba', 'rafi'], { abba: 'angry', rafi: 'sad' }) }),
    baseScene({ text: 'থাক, পোলাপান মানুষ, একটু দেখুক।', speaker: 'amma', bg: 'living', cast: cast(['abba', 'amma', 'rafi'], { amma: 'happy', rafi: 'happy' }) }),
    baseScene({ text: 'সেই রাইতে হারিকেনের আলোয় পড়তে বসলাম, কিন্তু মন পইড়া আছিলো টিভির দিকে।', bg: 'hut', light: 'lantern', cast: cast(['rafi'], { rafi: 'worried' }), cam: 'zoomIn' }),
    baseScene({ type: 'info', text: 'তখনকার একটা সাদাকালো টিভির দাম আছিলো অনেক।', info: { title: 'তখনকার হিসাব', layout: 'icons', lines: 'house|গ্রামে ১টা টিভি\nmoney|দাম ৬,০০০ টাকা\nperson|৪০ জন দর্শক\nclock|সপ্তাহে ১টা সিনেমা' } }),
    baseScene({ text: 'ভাইয়া, আইজ রাইতে সিনেমা আছে!', speaker: 'mitu', bg: 'yard', light: 'evening', cast: cast(['mitu', 'rafi'], { mitu: 'happy', rafi: 'surprised' }), trans: 'fade' }),
    baseScene({ type: 'outro', text: '', end: 4 }),
  ];
  let acc = 0; list.forEach((s) => { const d = estimateSceneSeconds(s); s.start = acc; s.end = acc + d; acc += d; });
  return { name: 'জানালার ওপাশের টিভি', aspect: '16:9', model, genre: 'family', chars, scenes: list, story: { idea: '', minutes: 3, lang: 'dhaka', nChars: 3, title: 'জানালার ওপাশের টিভি', seo: null, thumb: { title: 'জানালার ওপাশের টিভি', sub: 'পুরা গল্প' } }, settings: { subs: 'auto', subSize: 1, watermark: '@yourpage', channel: 'আপনার চ্যানেল', musicVol: 0.15, narratorVoice: 'Charon', narratorStyle: 'warm storyteller, calm', autoLook: true, gestures: true, episode: 1, episodeBadge: true } };
}

// গ্রামের গল্প demo: narration-only, waist-up, chat moment, পর্ব badge —
// the exact shape AI ingest produces for this model, so the model preview
// card and a fresh project both show the real look.
function villageDemoProject() {
  const base = DEMO_CHARS();
  const chars = [
    { ...base[0], name: 'আব্বা', outfit: 'panjabi', top: '#f1ece0', beard: 'white', gamcha: 'none', prop: 'envelope', voice: VOICES.male[0], voiceStyle: '' },
    { ...base[1], voice: VOICES.female[0], voiceStyle: '' },
    { ...base[2], name: 'আমি', voice: VOICES.male[1], voiceStyle: '' },
    { id: 'sir', name: 'স্যার', rig: 'round', age: 'adult', female: false, skin: '#eec39a', hair: 'side', hairColor: '#1b1410', outfit: 'panjabi', top: '#e8dfc8', bottom: 'pajama', bottomColor: '#ffffff', glasses: true, beard: 'mustache', gamcha: 'none', bindi: false, ghost: false, prop: 'redpen', voice: VOICES.male[2], voiceStyle: '' },
    { id: 'chatro', name: 'ছাত্র', rig: 'round', age: 'teen', female: false, skin: '#e0ac7e', hair: 'short', hairColor: '#1b1410', outfit: 'school', top: '#ffffff', bottom: 'pants', bottomColor: '#25344f', glasses: false, beard: 'none', gamcha: 'none', bindi: false, ghost: false, prop: 'book', voice: VOICES.male[3], voiceStyle: '' },
  ];
  const cast = (ids, ex = {}, poses = {}) => ids.map((cid, i) => ({ cid, x: layoutX(ids.length)[i], expr: ex[cid] || 'neutral', pose: poses[cid] || 'idle', dir: layoutX(ids.length)[i] < 0.5 ? 1 : -1, enter: 'none' }));
  const list = [
    baseScene({ type: 'title', text: 'বাবার শেষ চিঠি', emotion: 'যে চিঠিটা আমি কোনোদিন খুলি নাই…', bg: 'yard', end: 3 }),
    baseScene({ text: 'বাবা চুপচাপ উঠোনে বসে ছেলের ফোনের অপেক্ষায়…', bg: 'yard', cast: cast(['abba'], { abba: 'sad' }) }),
    baseScene({ text: 'স্যার লাল কলমে খাতা দেখতেন, আর বলতেন — মানুষ হ আগে।', bg: 'school', cast: cast(['sir', 'chatro'], { sir: 'neutral', chatro: 'happy' }, { sir: 'point' }) }),
    baseScene({ text: 'নদীর ঘাটে মা দাঁড়িয়ে থাকত, নৌকা আসলেই হাসত।', bg: 'ghat', light: 'evening', cast: cast(['amma', 'abba'], { amma: 'happy', abba: 'neutral' }) }),
    baseScene({
      type: 'chat', text: 'গ্রুপে সবাই আছে, শুধু আব্বাই নেই…', bg: 'yard', cast: cast(['rafi'], { rafi: 'sad' }, { rafi: 'phone' }),
      chat: {
        kind: 'group', title: 'আব্বার খরচ', members: '৪ জন সদস্য',
        messages: [
          { name: 'বড় ছেলে', text: 'আব্বার ওষুধের টাকা পাঠালাম।', mine: false },
          { name: 'আমি', text: 'আলহামদুলিল্লাহ। আমি বাজার করব।', mine: true },
          { name: 'মেয়ে', text: 'আব্বা খেয়েছেন তো ঠিকমতো?', mine: false },
          { name: 'মা', text: 'তোরা চিন্তা করিস না, আমি আছি।', mine: false },
        ],
      },
    }),
    baseScene({ text: 'বৃদ্ধাশ্রমের বারান্দায় বাবা একা বসে ছিলেন, হাতে সেই চিঠি।', bg: 'oldage', light: 'evening', cast: cast(['abba'], { abba: 'cry' }, { abba: 'sit' }) }),
    baseScene({ type: 'outro', text: '', end: 4 }),
  ];
  let acc = 0; list.forEach((sc) => { const d = estimateSceneSeconds(sc); sc.start = acc; sc.end = acc + d; acc += d; });
  return {
    name: 'বাবার শেষ চিঠি', aspect: '9:16', model: 'village', genre: 'village', chars, scenes: list,
    story: { idea: '', minutes: 3, lang: 'dhaka', nChars: 3, title: 'বাবার শেষ চিঠি', hook: 'যে চিঠিটা আমি কোনোদিন খুলি নাই…', seo: null, thumb: { title: 'বাবার শেষ চিঠি!', sub: 'পর্ব ১' } },
    settings: { subs: 'auto', subSize: 1, watermark: '', channel: 'আপনার চ্যানেল', musicVol: 0.15, narratorVoice: 'Charon', narratorStyle: 'emotional first-person storyteller, slow, voice breaking', autoLook: true, gestures: false, episode: 1, episodeBadge: true },
  };
}

// ── audio helpers ──
function envelope(buf) { const sr = buf.sampleRate; const ch = buf.getChannelData(0); const hop = Math.round(sr / 60); const n = Math.ceil(ch.length / hop); const env = new Float32Array(n); let max = 1e-6; for (let i = 0; i < n; i += 1) { let s = 0; const a = i * hop; const b = Math.min(ch.length, a + hop); for (let j = a; j < b; j += 4) s += ch[j] * ch[j]; env[i] = Math.sqrt(s / Math.max(1, (b - a) / 4)); if (env[i] > max) max = env[i]; } for (let i = 0; i < n; i += 1) env[i] = Math.min(1, (env[i] / max) * 1.8); return env; }
function noiseBuf(ac, sec) { const b = ac.createBuffer(1, Math.max(1, Math.round(ac.sampleRate * sec)), ac.sampleRate); const d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i += 1) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } return b; }
function whiteBuf(ac, sec) { const b = ac.createBuffer(1, Math.max(1, Math.round(ac.sampleRate * sec)), ac.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1; return b; }
function playSfx(ac, dest, name, when, dur) {
  const env = (node, t0, peak, decay) => { const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t0 + decay); node.connect(g); g.connect(dest); return g; };
  const tone = (f1, f2, t0, decay, peak, type = 'sine') => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(f2, t0 + decay); env(o, t0, peak, decay); o.start(t0); o.stop(t0 + decay + 0.05); };
  const noise = (t0, len, filterType, freq, peak, decay, white) => { const s = ac.createBufferSource(); s.buffer = white ? whiteBuf(ac, len) : noiseBuf(ac, len); const f = ac.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; s.connect(f); env(f, t0, peak, decay); s.start(t0); s.stop(t0 + len); return f; };
  if (name === 'knock') [0, 0.2, 0.4].forEach((d) => { tone(140, 60, when + d, 0.16, 0.9); noise(when + d, 0.08, 'bandpass', 900, 0.5, 0.07, true); });
  if (name === 'thunder') { noise(when, 3, 'lowpass', 320, 1.2, 2.8); noise(when, 0.3, 'lowpass', 2000, 0.6, 0.3, true); }
  if (name === 'heartbeat') for (let i = 0; i < 4; i += 1) { tone(70, 45, when + i * 0.85, 0.18, 1); tone(65, 42, when + i * 0.85 + 0.22, 0.16, 0.8); }
  if (name === 'whoosh') { const f = noise(when, 0.8, 'bandpass', 400, 0.7, 0.75, true); f.frequency.setValueAtTime(300, when); f.frequency.exponentialRampToValueAtTime(3000, when + 0.6); }
  if (name === 'pop') tone(700, 180, when, 0.14, 0.7);
  if (name === 'ding') { tone(1320, 1300, when, 1.2, 0.35); tone(1980, 1960, when, 0.8, 0.15); }
  if (name === 'rain' || name === 'wind') { const len = Math.max(0.5, dur); const s = ac.createBufferSource(); s.buffer = name === 'rain' ? whiteBuf(ac, len) : noiseBuf(ac, len); const f = ac.createBiquadFilter(); f.type = name === 'rain' ? 'highpass' : 'lowpass'; f.frequency.value = name === 'rain' ? 1800 : 500; const g = ac.createGain(); const lv = name === 'rain' ? 0.12 : 0.35; g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(lv, when + 0.6); g.gain.setValueAtTime(lv, when + Math.max(0.6, len - 0.6)); g.gain.linearRampToValueAtTime(0, when + len); s.connect(f); f.connect(g); g.connect(dest); s.start(when); s.stop(when + len); }
}

export function mount(root) {
  let P = demoProject(); let selChar = P.chars[0].id; let selScene = 1; let voice = null; let music = null; let env = null; let voiceMode = 'none';
  const clips = new Map(); // scene id → { buf, env, key }
  let vaultKeyInfo = null; let vaultKeyInfoAt = 0; let vaultKeyInfoLoading = false; let prevVaultHealthy = null; let lastVaultHealthySeen = null;
  let playing = false; let t = 1.6; let raf = 0; let liveAc = null; let t0 = 0; let abort = null; let aiAbort = null;
  let voiceState = 'idle'; // idle | running | complete | error | cancelled — drives the থামান button
  // User-edited thumbnail fields are dirty-flagged and never overwritten
  // by AI suggestions or panel re-renders (voice gen used to revert them).
  const thumbDirty = { title: false, sub: false };
  let userSetFormat = false; // aspect select touched by the user
  let lastExport = null; // { url, name, size, meta } — kept for re-download
  let lastTlSel = -1;
  try { const savedName = localStorage.getItem('cartoonProjectName'); if (savedName) P.name = savedName; } catch { /* storage unavailable */ }
  const saveProjectName = () => { try { localStorage.setItem('cartoonProjectName', P.name || ''); } catch { /* storage unavailable */ } };
  const bgCache = new Map();
  const vis = () => P.scenes;
  const STEPS = [['model', '1 Model (মডেল)'], ['story', '2 Story AI (গল্প)'], ['chars', '3 Characters (চরিত্র)'], ['voice', '4 Voice (ভয়েস)'], ['scenes', '5 Edit scenes (দৃশ্য)'], ['export', '6 Export (এক্সপোর্ট)']];
  root.innerHTML = `<div class="split" style="grid-template-columns:400px minmax(0,1fr)"><div>
    <div class="card" style="padding:8px;display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${STEPS.map(([k, n], i) => `<button class="${i ? 'sec' : ''} small" data-tab="${k}">${n}</button>`).join('')}</div>
    ${STEPS.map(([k], i) => `<div class="tabp" data-p="${k}" ${i ? 'hidden' : ''}></div>`).join('')}
  </div><div style="position:sticky;top:70px">
    <div class="card" style="padding:10px"><canvas class="pv" style="border-radius:12px;display:block;background:#111;margin:0 auto"></canvas>
      <div class="fmtNotice small" hidden style="margin-top:8px;padding:8px;border-radius:8px;background:#fff7e0;color:#5a4300"></div>
      <div class="row" style="align-items:center;margin-top:8px"><button data-a="play">▶ Play (চালান)</button><input type="range" class="scrub" min="0" max="1000" value="0" style="flex:1"><span class="small tm" style="min-width:110px;text-align:right">0:00</span></div>
      <div class="tl" style="height:58px;margin-top:8px;background:var(--sf-soft,#f1f5f9);border-radius:10px;overflow-x:auto;overflow-y:hidden;cursor:pointer" title="Timeline — scroll sideways to see all scenes (টাইমলাইন)"></div>
      <div class="small muted st" style="margin-top:6px;word-break:break-word">Step 1: pick a model → Step 2: write a story idea and let AI build the full story. (ধাপ ১: মডেল বাছুন।)</div></div>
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
    box.innerHTML = `The <b>${suggested}</b> format usually suits this model — your ${userSetFormat ? 'chosen' : 'current'} format <b>${aspect()}</b> was left unchanged. <button class="sec small" data-a="applyFmt" style="margin-left:6px">Use ${suggested}</button> <button class="sec small" data-a="keepFmt">Keep as is (এভাবেই থাক)</button>`;
    U.$('[data-a="applyFmt"]', box).onclick = () => { setAspect(suggested); userSetFormat = true; P.aspect = suggested; box.hidden = true; st.textContent = `Format set to ${suggested}.`; draw(); };
    U.$('[data-a="keepFmt"]', box).onclick = () => { box.hidden = true; };
  }
  const showTab = (k) => { U.$$('[data-tab]', root).forEach((x) => x.classList.toggle('sec', x.dataset.tab !== k)); U.$$('.tabp', root).forEach((p) => { p.hidden = p.dataset.p !== k; }); if (k === 'voice') renderVoice(); };
  U.$$('[data-tab]', root).forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
  (async () => { if (!document.getElementById('sfcs-font')) { const l = document.createElement('link'); l.id = 'sfcs-font'; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(FONT)}:wght@500;700&family=Baloo+Da+2:wght@700;800&display=swap`; document.head.append(l); } try { await Promise.race([document.fonts.load(`700 40px "${FONT}"`, 'অআ'), U.sleep(3000)]); } catch { /* offline */ } bgCache.clear(); draw(); renderModel(); })();

  const charById = (id) => P.chars.find((c) => c.id === id);
  const total = () => (vis().length ? Math.max(...vis().map((s) => s.end)) : 1);
  const sceneAt = (tt) => { const sc = vis(); for (let i = 0; i < sc.length; i += 1) if (tt < sc[i].end) return i; return sc.length - 1; };
  const aspect = () => { const el = $('[data-x="aspect"]'); return el ? el.value : '16:9'; };
  const dims = (h) => { const a = aspect(); if (a === '9:16') return [h, Math.round((h * 16) / 9) & ~1]; if (a === '1:1') return [h, h]; return [Math.round((h * 16) / 9) & ~1, h]; };
  const bgImg = (id, night) => { const k = `${id}|${night}|${P.model}`; if (!bgCache.has(k)) { const c = U.canvas(WW, WH); drawBg(c.getContext('2d'), id, night, { style: P.model }); bgCache.set(k, c); } return bgCache.get(k); };
  // গ্রামের গল্প fake depth of field: the background is painted once at
  // third resolution and upscaled with smoothing when drawn, so it sits
  // soft behind the sharp characters. Deterministic (no ctx.filter), so
  // preview, export and thumbnails match frame for frame; ambient bg
  // motion is intentionally frozen — the calm preset.
  const bgImgSoft = (id, night) => { const k = `soft|${id}|${night}|${P.model}`; if (!bgCache.has(k)) { const c = U.canvas(Math.round(WW / 3), Math.round(WH / 3)); const x = c.getContext('2d'); x.scale(1 / 3, 1 / 3); drawBg(x, id, night, { style: P.model }); bgCache.set(k, c); } return bgCache.get(k); };
  const subsMode = () => (P.settings.subs === 'auto' ? { family: 'bubble', village: 'karaoke', horror: 'bubble', explainer: 'karaoke' }[P.model] : P.settings.subs);
  const autoParticles = (sc) => { if (sc.particles && sc.particles !== 'auto') return sc.particles; if (sc.sfx === 'rain') return 'rain'; if (sc.light === 'horror') return 'fog'; if ((sc.light === 'night' || sc.light === 'lantern') && isOutdoor(sc.bg)) return 'fireflies'; if (P.model === 'explainer') return 'none'; if (P.model === 'village' && (sc.light === 'day' || sc.light === 'evening')) return 'none'; if (sc.light === 'flashback' || (!isOutdoor(sc.bg) && sc.light === 'day')) return 'dust'; return 'none'; };

  // ── text helpers ──
  const stripName = (txt) => { const m = String(txt || '').match(/^\s*([^:：\n]{1,24})[:：]\s*(.*)$/s); if (m && P.chars.some((c) => c.name === m[1].trim())) return m[2]; return txt || ''; };
  const wrap = (c, txt, maxW) => { const words = String(txt).split(/\s+/).filter(Boolean); const lines = []; let line = ''; words.forEach((w) => { const tst = line ? `${line} ${w}` : w; if (c.measureText(tst).width > maxW && line) { lines.push(line); line = w; } else line = tst; }); if (line) lines.push(line); return lines; };
  const pageAt = (txt, local, dur, c, maxW, maxLines) => { const lines = wrap(c, txt, maxW); if (lines.length <= maxLines) return { lines, a: 0, b: 1 }; const pages = []; for (let i = 0; i < lines.length; i += maxLines) pages.push(lines.slice(i, i + maxLines)); const lens = pages.map((p) => p.join(' ').length); const sum = lens.reduce((x, y) => x + y, 0); let acc = 0; const f = clamp(local / dur, 0, 0.999) * sum; for (let i = 0; i < pages.length; i += 1) { const a = acc / sum; acc += lens[i]; if (f < acc) return { lines: pages[i], a, b: acc / sum }; } return { lines: pages[pages.length - 1], a: 1 - lens[lens.length - 1] / sum, b: 1 }; };

  // ── camera ──
  function camRect(sc, idx, local, dur, W, H, focus) {
    const A = W / H; let bw; let bh; if (A >= WW / WH) { bw = WW; bh = WW / A; } else { bh = WH; bw = WH * A; }
    let mode = sc.cam; if (mode === 'auto') mode = P.model === 'village' ? 'calm' : sc.cast.length <= 1 ? ['zoomIn', 'static', 'speaker'][idx % 3] : ['static', 'speaker', 'zoomIn', 'static', 'panLR', 'speaker'][idx % 6];
    const p = ease(clamp(local / Math.max(0.1, dur), 0, 1)); let z = 1; let cx = WW / 2; let cy = WH / 2;
    const fx = focus ? focus[0] : WW / 2; const fy = focus ? focus[1] : WH / 2;
    if (A < 1) cx = fx;
    if (mode === 'calm') { z = 1 + 0.07 * p; cx += (fx - cx) * p * 0.25; }
    if (mode === 'static') { z = 1.02 + 0.04 * p; cx += (idx % 2 ? 1 : -1) * 30 * p; }
    if (mode === 'zoomIn') { z = 1 + 0.18 * p; cx += (fx - cx) * p * 0.6; }
    if (mode === 'zoomOut') { z = 1.18 - 0.16 * p; cx = fx + (cx - fx) * p; }
    if (mode === 'speaker') { z = 1.3 + 0.05 * p; cx = fx; cy = fy + 70; }
    if (mode === 'panLR' || mode === 'panRL') { z = 1.14; const span = WW - bw / z; const k = mode === 'panLR' ? p : 1 - p; cx = bw / z / 2 + span * k; }
    if (mode === 'shake') { z = 1.12 + (local < 0.6 ? 0.08 : 0); const amp = local < 0.8 ? 16 * (1 - local / 0.8) : 0; cx += Math.sin(local * 70) * amp; cy += Math.cos(local * 63) * amp; }
    const w = bw / z; const h = bh / z; cx = clamp(cx, w / 2, WW - w / 2); cy = clamp(A >= WW / WH ? Math.max(cy, GROUND + 30 - h * 0.55) : cy, h / 2, WH - h / 2);
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  // talk amount for the speaker of a scene at time tt
  function talkAt(sc, tt) {
    const local = tt - sc.start; const cl = clips.get(sc.id);
    if (voiceMode === 'ai' && cl) { const i = Math.floor(local * 60); return clamp(((cl.env[i] || 0) + (cl.env[i + 1] || 0)) / 2, 0, 1); }
    if (voiceMode === 'upload' && env) { const i = Math.floor(tt * 60); return clamp(((env[i] || 0) + (env[i + 1] || 0)) / 2, 0, 1); }
    const txt = stripName(sc.text); if (!txt || local > estDur(txt) - 0.3) return 0; return Math.max(0, Math.sin(tt * 17) * 0.5 + Math.sin(tt * 7.3) * 0.35 + 0.15);
  }

  // ── frame ──
  function frame(c, W, H, tt) {
    const sc0 = vis(); c.setTransform(1, 0, 0, 1, 0, 0); if (!sc0.length) { c.fillStyle = '#222'; c.fillRect(0, 0, W, H); return; }
    const idx = sceneAt(tt); const sc = sc0[idx]; const dur = Math.max(0.1, sc.end - sc.start); const local = clamp(tt - sc.start, 0, dur);
    const u = W >= H ? H / 900 : W / 720; const S = P.settings;
    c.clearRect(0, 0, W, H);
    // transition offset (slide / zoom) for the first 0.45 s
    const tr = sc.trans; const tp = local < 0.45 ? ease(local / 0.45) : 1;
    c.save();
    if (tr === 'slide' && tp < 1) c.translate((1 - tp) * W, 0);
    if (tr === 'zoom' && tp < 1) { const k = 1.25 - 0.25 * tp; c.translate(W / 2, H / 2); c.scale(k, k); c.translate(-W / 2, -H / 2); }
    if (sc.type === 'info') drawInfo(c, W, H, sc, local, u);
    else if (sc.type === 'title') drawTitle(c, W, H, sc, local, u, idx);
    else if (sc.type === 'outro') drawOutro(c, W, H, sc, local, u, tt);
    else if (sc.type === 'chat') drawChat(c, W, H, sc, idx, local, dur, u, tt);
    else drawStory(c, W, H, sc, idx, local, dur, u, tt);
    c.restore();
    // Weather/particles for EVERY scene type (title/info/chat used to
    // silently drop them — "weather on but invisible"), drawn in the
    // shared frame() so preview and export match. Slightly larger +
    // a second offset pass for rain/snow/leaves so the effect is
    // actually visible at preview size, not just in the export.
    const pk = autoParticles(sc);
    if (pk !== 'none' && sc.type !== 'outro') {
      drawParticles(c, W, H, pk, tt, u * 1.5);
      if (pk === 'rain' || pk === 'snow' || pk === 'leaves') drawParticles(c, W, H, pk, tt + 0.37, u * 1.5);
    }
    if (P.model === 'village' && S.episodeBadge && sc.type !== 'outro') drawEpisodeBadge(c, W, H, u);
    if (S.watermark) { c.font = `700 ${18 * u}px "${FONT}", sans-serif`; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; const tw = c.measureText(S.watermark).width; c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.roundRect(W - tw - 34 * u, H - 44 * u, tw + 22 * u, 30 * u, 15 * u); c.fill(); c.fillStyle = '#fff'; c.fillText(S.watermark, W - 23 * u, H - 23 * u); }
    if ((tr === 'fade' || tr === 'flash') && local < 0.35) { c.fillStyle = tr === 'flash' ? `rgba(255,255,255,${1 - local / 0.35})` : `rgba(0,0,0,${1 - local / 0.35})`; c.fillRect(0, 0, W, H); }
    const nx = sc0[idx + 1]; if (nx && nx.trans === 'fade' && dur - local < 0.3) { c.fillStyle = `rgba(0,0,0,${1 - (dur - local) / 0.3})`; c.fillRect(0, 0, W, H); }
  }

  function drawStory(c, W, H, sc, idx, local, dur, u, tt) {
    const S = P.settings; const night = ['night', 'lantern', 'horror'].includes(sc.light);
    const pos = sc.cast.map((k) => { let x = k.x * WW; let walk = null; const ent = k.enter || 'none'; if ((ent === 'left' || ent === 'right') && local < 1.6) { const p = ease(local / 1.6); const from = ent === 'left' ? -160 : WW + 160; x = from + (x - from) * p; walk = local * 1.6; } if (ent === 'exitL' || ent === 'exitR') { const ts = dur - 1.6; if (local > ts) { const p = ease((local - ts) / 1.6); const to = ent === 'exitL' ? -200 : WW + 200; x += (to - x) * p; walk = local * 1.6; } } return { k, x, walk, dir: walk != null ? (ent === 'left' || ent === 'exitR' ? 1 : -1) : k.dir || 1 }; });
    const spk = pos.find((q) => q.k.cid === sc.speaker);
    if (S.autoLook && spk) pos.forEach((q) => { if (q !== spk && q.walk == null) q.dir = spk.x >= q.x ? 1 : -1; });
    // গ্রামের গল্প framing: centred waist-up (one character) / two-shot
    // (two), full-body only for wide scenes (3+ cast, run/lie/sit, or the
    // editor's frame:'full'). Positions are overridden visually; the
    // stored cast x is untouched, so switching model restores the layout.
    const village = P.model === 'village';
    const waist = village && sc.frame !== 'full' && pos.length >= 1 && pos.length <= 2
      && pos.every((q) => q.walk == null && !['run', 'lie', 'sit'].includes(q.k.pose));
    if (waist) pos.forEach((q, i) => { q.x = WW / 2 + (pos.length === 2 ? (i === 0 ? -1 : 1) * (W < H ? 140 : 285) : 0); });
    // Portrait crop: the camera window is ~1/3 of the world width, so
    // wide cast layouts lost the edge characters entirely in 9:16.
    // Compress positions toward the centre (visual only, stored x is
    // untouched) so everyone stays in frame in preview and export.
    if (!waist && W < H && pos.length > 1) pos.forEach((q) => { if (q.walk == null) q.x = WW / 2 + (q.x - WW / 2) * 0.5; });
    const focus = spk ? [spk.x, GROUND - (waist ? 260 : 330)] : pos.length ? [pos.reduce((a, q) => a + q.x, 0) / pos.length, GROUND - (waist ? 260 : 300)] : null;
    const cr = camRect(sc, idx, local, dur, W, H, focus); const sx = W / cr.w; const sy = H / cr.h;
    // background with light parallax (moves ~12% less than the characters)
    const par = (cr.x + cr.w / 2 - WW / 2) * 0.12;
    c.save(); c.transform(sx, 0, 0, sy, -cr.x * sx, -cr.y * sy);
    if (village) { c.imageSmoothingEnabled = true; c.drawImage(bgImgSoft(sc.bg, night && isOutdoor(sc.bg)), par - 24, -12, WW + 48, WH + 24); }
    else if (ANIMATED_BGS.includes(sc.bg)) drawBg(c, sc.bg, night && isOutdoor(sc.bg), { style: P.model, t: tt, par });
    else c.drawImage(bgImg(sc.bg, night && isOutdoor(sc.bg)), par - 24, -12, WW + 48, WH + 24);
    const heads = {}; const talking = talkAt(sc, tt);
    // waist-up crop: legs/feet are clipped where the karaoke backing sits
    if (waist) { c.save(); c.beginPath(); c.rect(-200, -200, WW + 400, 916); c.clip(); }
    pos.forEach((q) => {
      const ch = charById(q.k.cid); if (!ch) return; const seed = (ch.id.charCodeAt(1) || 3) * 0.37; const blink = ((tt + seed) % 3.6) < 0.13; const isSp = sc.speaker === ch.id;
      let pose = q.walk != null ? 'idle' : q.k.pose; if (S.gestures && isSp && pose === 'idle' && talking > 0.05) pose = Math.floor((local + seed) / 1.7) % 3 === 1 ? 'talk' : 'idle';
      const mouth = isSp && talking > 0.08 ? mouthShapeFor(talking, tt, seed) : undefined;
      const r = drawChar(c, ch, q.x, waist ? GROUND + 48 : GROUND, waist ? (pos.length === 2 ? 1.62 : 2.05) : 1.45, { expr: q.k.expr, pose, talk: isSp ? talking : 0, mouth, blink, dir: q.dir, t: tt, walk: q.walk, nod: isSp, cel: village }); heads[ch.id] = r;
    });
    if (waist) c.restore();
    c.restore();
    const toScreen = (x, y) => [(x - cr.x) * sx, (y - cr.y) * sy];
    const glow = spk && heads[spk.k.cid] ? toScreen(heads[spk.k.cid].headX, heads[spk.k.cid].headY) : null;
    drawLight(c, W, H, sc.light, tt, glow);
    // particles are drawn centrally in frame() for all scene types
    const txt = stripName(sc.text).trim(); const mode = subsMode();
    if (!txt || mode === 'none') return;
    const fs = 34 * u * (S.subSize || 1); c.font = `700 ${fs}px "${FONT}", sans-serif`; c.textBaseline = 'middle';
    const h = spk && heads[spk.k.cid];
    if (mode === 'bubble' && h) {
      const dark = P.model === 'horror'; const maxW = Math.min(W * 0.62, 560 * u); const pg = pageAt(txt, local, dur, c, maxW, 3); const lines = pg.lines; const lw = Math.max(...lines.map((l) => c.measureText(l).width)); const pad = 18 * u; const bw = lw + pad * 2; const bh = lines.length * fs * 1.35 + pad * 1.4;
      const [hx, hy] = toScreen(h.headX, h.top); const bx = clamp(hx - bw / 2, 12 * u, W - bw - 12 * u); const by = clamp(hy - bh - 34 * u, 12 * u, H - bh - 12 * u);
      const pop = Math.max(0.4, back(clamp(local / 0.25, 0, 1))); c.save(); c.translate(hx, by + bh); c.scale(pop, pop); c.translate(-hx, -(by + bh));
      c.fillStyle = dark ? 'rgba(20,18,22,.92)' : '#fff'; c.strokeStyle = dark ? '#b11d2a' : '#1b1410'; c.lineWidth = 3.5 * u; c.beginPath(); c.roundRect(bx, by, bw, bh, 18 * u); c.fill(); c.stroke();
      const tx = clamp(hx, bx + 24 * u, bx + bw - 24 * u); c.beginPath(); c.moveTo(tx - 12 * u, by + bh - 2); c.lineTo(clamp(hx, tx - 30 * u, tx + 30 * u), by + bh + 24 * u); c.lineTo(tx + 12 * u, by + bh - 2); c.fill(); c.stroke(); c.fillRect(tx - 10 * u, by + bh - 6 * u, 20 * u, 8 * u);
      c.fillStyle = dark ? '#f3f3f3' : '#1b1410'; c.textAlign = 'center'; lines.forEach((l, i) => c.fillText(l, bx + bw / 2, by + pad * 0.7 + fs * 0.68 + i * fs * 1.35)); c.restore();
    } else if (mode === 'karaoke') {
      drawKaraoke(c, W, H, txt, local, dur, u);
    } else {
      const maxW = W * 0.86; const pg = pageAt(txt, local, dur, c, maxW, 2); c.textAlign = 'center'; const base = H - (W < H ? H * 0.24 : 60 * u) - (pg.lines.length - 1) * fs * 1.3;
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
    const fs = 34 * u * (S.subSize || 1); const kfs = fs * 1.25;
    c.font = `800 ${kfs}px "${FONT}", sans-serif`; c.textBaseline = 'middle';
    const maxW = W * 0.84; const pg = pageAt(txt, local, dur, c, maxW, 2);
    const prog = clamp((local / dur - pg.a) / Math.max(0.01, pg.b - pg.a), 0, 1);
    const words = pg.lines.join(' ').split(/\s+/); const cur = Math.min(words.length - 1, Math.floor(prog * words.length));
    let wi = 0; const baseY = H - (W < H ? H * 0.26 : 92 * u) - (pg.lines.length - 1) * kfs * 1.25;
    if (village) {
      const lw = Math.max(...pg.lines.map((ln) => c.measureText(ln).width));
      const bw = Math.min(W * 0.94, lw + 56 * u); const bh = pg.lines.length * kfs * 1.25 + 30 * u;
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
    const label = `পর্ব ${bnNum(ep)}`; const tw = c.measureText(label).width;
    const bw = tw + 44 * u; const bh = fs * 1.55; const bx = W - bw - 20 * u; const by = 20 * u;
    c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8 * u; c.shadowOffsetY = 3 * u;
    c.fillStyle = '#d6202a'; c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.fill(); c.restore();
    c.strokeStyle = '#ffffff'; c.lineWidth = 3.5 * u; c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.stroke();
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.fillText(label, bx + bw / 2, by + bh / 2 + 2 * u);
    const sLabel = 'গ্রামের গল্প'; const sw = c.measureText(sLabel).width + 40 * u;
    c.fillStyle = 'rgba(10,61,44,.92)'; c.beginPath(); c.roundRect(20 * u, by, sw, bh, bh / 2); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(20 * u, by, sw, bh, bh / 2); c.stroke();
    c.fillStyle = '#ffd400'; c.fillText(sLabel, 20 * u + sw / 2, by + bh / 2 + 2 * u);
  }

  // Phone chat overlay scene (গ্রামের গল্প): big phone in hand over a
  // blurred background, group or single chat, speaker-labelled bubbles
  // appearing one by one in sync with the narration line.
  function drawChat(c, W, H, sc, idx, local, dur, u, tt) {
    const night = ['night', 'lantern', 'horror'].includes(sc.light);
    const img = bgImgSoft(sc.bg, night && isOutdoor(sc.bg));
    const cover = Math.max(W / WW, H / WH) * 1.04;
    c.imageSmoothingEnabled = true;
    c.drawImage(img, (W - WW * cover) / 2, (H - WH * cover) / 2, WW * cover, WH * cover);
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
    c.fillText(title.slice(0, 1), sx + 56 * u, sy + hh / 2 + 2 * u);
    c.textAlign = 'left'; c.fillStyle = '#ffffff'; c.font = `800 ${36 * u}px "${FONT}", sans-serif`;
    c.fillText(title, sx + 108 * u, sy + hh / 2 - 20 * u);
    c.fillStyle = 'rgba(255,255,255,.82)'; c.font = `600 ${26 * u}px "${FONT}", sans-serif`;
    c.fillText(chat.members || (chat.kind === 'single' ? 'অনলাইন' : ''), sx + 108 * u, sy + hh / 2 + 24 * u);
    c.fillStyle = '#ffffff';
    [-1, 0, 1].forEach((i) => { c.beginPath(); c.arc(sx + sw - 34 * u, sy + hh / 2 + i * 22 * u, 5.5 * u, 0, Math.PI * 2); c.fill(); });
    // messages, one by one with the narration
    const labelCols = ['#d32f2f', '#7b1fa2', '#1565c0', '#ef6c00', '#00838f'];
    const colOf = (name) => labelCols[[...String(name || '')].reduce((a, ch) => a + ch.charCodeAt(0), 0) % labelCols.length];
    const n = msgs.length;
    const visible = n ? clamp(Math.floor((local / Math.max(0.1, dur)) * n) + 1, 1, n) : 0;
    const mfs = 31 * u; let my = sy + hh + 20 * u;
    msgs.slice(0, visible).forEach((m, i) => {
      c.font = `600 ${mfs}px "${FONT}", sans-serif`;
      const lines = wrap(c, m.text, sw * 0.62);
      const lw = Math.max(...lines.map((l) => c.measureText(l).width));
      const bw = Math.min(sw * 0.80, Math.max(lw, c.measureText(m.name || '').width) + 36 * u);
      const bh = 34 * u + lines.length * mfs * 1.28 + 14 * u;
      const bx = m.mine ? sx + sw - bw - 18 * u : sx + 18 * u;
      const isNew = i === visible - 1;
      const pop = isNew ? Math.max(0.4, back(clamp((local - (i * dur) / Math.max(1, n)) / 0.28, 0, 1))) : 1;
      c.save(); c.translate(bx + bw / 2, my + bh / 2); c.scale(Math.max(0.01, pop), Math.max(0.01, pop)); c.translate(-(bx + bw / 2), -(my + bh / 2));
      c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = 6 * u; c.shadowOffsetY = 2 * u;
      c.fillStyle = m.mine ? '#dcf8c6' : '#ffffff';
      c.beginPath(); c.roundRect(bx, my, bw, bh, 16 * u); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.fillStyle = m.mine ? '#128c7e' : colOf(m.name); c.font = `800 ${25 * u}px "${FONT}", sans-serif`; c.textAlign = 'left';
      c.fillText(m.mine ? 'আমি' : (m.name || ''), bx + 18 * u, my + 24 * u);
      c.fillStyle = 'rgba(0,0,0,.42)'; c.font = `600 ${21 * u}px "${FONT}", sans-serif`; c.textAlign = 'right';
      c.fillText('৯:০৫', bx + bw - 16 * u, my + 24 * u);
      c.fillStyle = '#1b1410'; c.font = `600 ${mfs}px "${FONT}", sans-serif`; c.textAlign = 'left';
      lines.forEach((l, li) => c.fillText(l, bx + 18 * u, my + 34 * u + mfs * 0.62 + li * mfs * 1.28));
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
    const txt = stripName(sc.text).trim();
    if (txt && subsMode() !== 'none') drawKaraoke(c, W, H, txt, local, dur, u);
  }

  function bigText(c, txt, x, y, fs, fill, stroke, u, font = `"Baloo Da 2", "${FONT}"`) { c.font = `800 ${fs}px ${font}, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = fs * 0.16; c.strokeStyle = stroke; c.strokeText(txt, x, y); c.fillStyle = fill; c.fillText(txt, x, y); }
  function drawTitle(c, W, H, sc, local, u, idx) {
    const nxt = vis().slice(idx + 1).find((s) => s.type === 'story'); const night = P.model === 'horror';
    c.save(); c.filter = 'blur(6px)'; const A = W / H; const bw = A >= 16 / 9 ? WW : WH * A; const bh = bw / A; c.drawImage(bgImg(nxt ? nxt.bg : 'yard', night && nxt && isOutdoor(nxt.bg)), (WW - bw) / 2, (WH - bh) / 2, bw, bh, 0, 0, W, H); c.restore();
    c.fillStyle = P.model === 'horror' ? 'rgba(10,0,0,.72)' : 'rgba(0,0,0,.45)'; c.fillRect(0, 0, W, H);
    const p = Math.max(0.35, back(clamp(local / 0.6, 0, 1))); const title = sc.text || P.story.title || 'গল্প';
    let fs = 120 * u; c.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`; while (c.measureText(title).width > W * 0.88 && fs > 40 * u) { fs -= 4 * u; c.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`; }
    c.save(); c.translate(W / 2, H * 0.44); c.scale(p, p);
    if (P.model === 'explainer') { c.save(); c.rotate(local * 0.2); c.fillStyle = 'rgba(255,214,0,.18)'; for (let i = 0; i < 16; i += 1) { c.rotate(Math.PI / 8); c.beginPath(); c.moveTo(0, 0); c.lineTo(W, -60 * u); c.lineTo(W, 60 * u); c.fill(); } c.restore(); const tw = c.measureText(title).width + 80 * u; c.fillStyle = '#d6202a'; c.beginPath(); c.roundRect(-tw / 2, -fs * 0.7, tw, fs * 1.4, 18 * u); c.fill(); bigText(c, title, 0, 4 * u, fs, '#ffffff', '#000', u); }
    else if (P.model === 'horror') { const j = local < 1.5 ? Math.sin(local * 40) * 3 * u : 0; c.shadowColor = '#ff0000'; c.shadowBlur = 30 * u; bigText(c, title, j, 0, fs, '#e8e2dc', '#5a0008', u); c.shadowBlur = 0; c.fillStyle = '#9e0b12'; for (let i = 0; i < 6; i += 1) { const dx = (i - 2.5) * fs * 0.6; const len = clamp(local - 0.5 - i * 0.1, 0, 1) * 60 * u; c.fillRect(dx, fs * 0.4, 6 * u, len); c.beginPath(); c.arc(dx + 3 * u, fs * 0.4 + len, 5 * u, 0, Math.PI * 2); c.fill(); } }
    else if (P.model === 'village') { bigText(c, title, 5 * u, 6 * u, fs, '#d6202a', '#000', u); bigText(c, title, 0, 0, fs, '#ffd400', '#000', u); }
    else bigText(c, title, 0, 0, fs, '#ffd400', '#000', u);
    c.restore();
    const sub = sc.emotion || P.story.hook || ''; if (sub) { const a = clamp((local - 0.6) / 0.5, 0, 1); c.globalAlpha = a; c.font = `700 ${34 * u}px "${FONT}", sans-serif`; const ls = wrap(c, sub, W * 0.8).slice(0, 2); ls.forEach((l, i) => bigText(c, l, W / 2, H * 0.66 + i * 46 * u, 34 * u, '#ffffff', 'rgba(0,0,0,.8)', u, `"${FONT}"`)); c.globalAlpha = 1; }
  }
  function drawOutro(c, W, H, sc, local, u, tt) {
    const g = c.createLinearGradient(0, 0, 0, H); const pal = { family: ['#2d4b3a', '#13251c'], village: ['#14532d', '#052e16'], horror: ['#2a0a0d', '#0a0204'], explainer: ['#1f4a55', '#0f2a31'] }[P.model] || ['#2d4b3a', '#13251c']; g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    drawParticles(c, W, H, P.model === 'horror' ? 'fog' : 'sparkle', tt, u);
    const main = P.chars.find((ch) => !ch.ghost) || P.chars[0]; if (main) { c.save(); const sx = W >= H ? W * 0.22 : W * 0.5; const gy = W >= H ? H * 0.94 : H * 0.62; drawChar(c, main, sx, gy, (W >= H ? H : W * 1.2) / 620, { expr: 'happy', pose: 'wave', t: tt, dir: 1, cel: P.model === 'village' }); c.restore(); }
    const cx = W >= H ? W * 0.62 : W / 2; const p = Math.max(0.35, back(clamp(local / 0.5, 0, 1)));
    c.save(); c.translate(cx, H * (W >= H ? 0.3 : 0.12)); c.scale(p, p); bigText(c, 'গল্পটা ভালো লাগলে', 0, 0, 52 * u, '#ffffff', '#000', u, `"${FONT}"`); c.restore();
    const bp = Math.max(0.35, back(clamp((local - 0.4) / 0.5, 0, 1))); const pulse = 1 + Math.sin(tt * 6) * 0.04; c.save(); c.translate(cx, H * (W >= H ? 0.5 : 0.22)); c.scale(bp * pulse, bp * pulse); c.fillStyle = '#e0141b'; c.beginPath(); c.roundRect(-190 * u, -48 * u, 380 * u, 96 * u, 18 * u); c.fill(); bigText(c, 'সাবস্ক্রাইব করুন', 0, 2 * u, 44 * u, '#ffffff', 'rgba(0,0,0,.3)', u, `"${FONT}"`); c.restore();
    const bell = clamp((local - 0.9) / 0.4, 0, 1); if (bell > 0) { c.save(); c.translate(cx + 240 * u, H * (W >= H ? 0.5 : 0.22)); c.rotate(Math.sin(tt * 12) * 0.25 * bell); c.scale(bell, bell); c.fillStyle = '#ffd34d'; c.strokeStyle = '#000'; c.lineWidth = 4 * u; c.beginPath(); c.moveTo(-24 * u, 18 * u); c.quadraticCurveTo(-24 * u, -30 * u, 0, -30 * u); c.quadraticCurveTo(24 * u, -30 * u, 24 * u, 18 * u); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(0, 24 * u, 7 * u, 0, Math.PI * 2); c.fill(); c.stroke(); c.restore(); }
    const ch = P.settings.channel; if (ch) { c.globalAlpha = clamp((local - 0.8) / 0.5, 0, 1); bigText(c, ch, cx, H * (W >= H ? 0.68 : 0.32), 36 * u, '#ffd400', '#000', u, `"${FONT}"`); c.globalAlpha = 1; }
  }

  function drawInfo(c, W, H, sc, local, u) {
    const pal = P.model === 'horror' ? ['#4a2a2e', '#1a0c0e'] : P.model === 'explainer' ? ['#2f8f7f', '#123f48'] : P.model === 'village' ? ['#2f7a5c', '#123f2e'] : ['#5f8f86', '#1f4a55'];
    const g = c.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.7); g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = '#5a4630'; c.fillRect(0, H * 0.8, W, H * 0.2); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, H * 0.8, W, 6 * u);
    const inf = sc.info || {}; const lines = String(inf.lines || '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((l) => l[0]);
    const tp = Math.max(0.35, back(clamp(local / 0.45, 0, 1))); c.textAlign = 'center'; c.textBaseline = 'middle';
    if (inf.title) { c.font = `800 ${44 * u}px "${FONT}", sans-serif`; const tw = c.measureText(inf.title).width + 60 * u; c.save(); c.translate(W / 2, H * 0.14); c.scale(tp, tp); c.fillStyle = '#f08a6a'; c.strokeStyle = '#1b1410'; c.lineWidth = 4 * u; c.beginPath(); c.roundRect(-tw / 2, -36 * u, tw, 72 * u, 36 * u); c.fill(); c.stroke(); c.fillStyle = '#1b1410'; c.fillText(inf.title, 0, 3 * u); c.restore(); }
    const L = inf.layout || 'icons'; const gap = Math.min(0.6, Math.max(0.2, (Math.max(1, sc.end - sc.start) - 1.2) / Math.max(1, lines.length)));
    const appear = (i) => Math.max(0.3, back(clamp((local - 0.35 - i * gap) / 0.4, 0, 1)));
    const bn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
    if (L === 'icons') { const n = lines.length; const perRow = W < H ? 2 : Math.min(n, 4); const rows = Math.ceil(n / perRow); const cellW = Math.min(W / (perRow + 0.4), 330 * u); lines.forEach((l, i) => { const r = Math.floor(i / perRow); const cIn = i % perRow; const rowN = Math.min(perRow, n - r * perRow); const x = W / 2 + (cIn - (rowN - 1) / 2) * cellW; const y = H * (rows > 1 ? 0.36 + r * 0.26 : 0.46); const a = appear(i); if (a <= 0) return; c.save(); c.globalAlpha = clamp(a, 0, 1); c.translate(x, y + Math.sin(local * 2 + i) * 4 * u); c.scale(a, a); drawIcon(c, ICONS.includes(l[0]) ? l[0] : 'question', 0, 0, 120 * u); c.fillStyle = '#d23b3f'; c.beginPath(); c.arc(0, 92 * u, 20 * u, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.font = `800 ${22 * u}px "${FONT}", sans-serif`; c.fillText(bn(i + 1), 0, 93 * u); if (l[1]) { c.font = `700 ${28 * u}px "${FONT}", sans-serif`; c.lineWidth = 6 * u; c.strokeStyle = 'rgba(0,0,0,.55)'; c.strokeText(l[1], 0, 140 * u); c.fillStyle = '#fff'; c.fillText(l[1], 0, 140 * u); } c.restore(); }); }
    if (L === 'bullets' || L === 'table') { const top = H * 0.27; const rowH = Math.min(78 * u, (H * 0.48) / Math.max(1, lines.length)); const boxW = Math.min(W * 0.84, 980 * u); lines.forEach((l, i) => { const a = clamp(appear(i), 0, 1); if (a <= 0) return; const y = top + i * rowH; const isTotal = L === 'table' && i === lines.length - 1 && /মোট|total/i.test(l[0]); c.save(); c.globalAlpha = a; c.translate((1 - a) * -40 * u, 0); c.fillStyle = isTotal ? '#ffe066' : 'rgba(255,255,255,.92)'; c.strokeStyle = '#1b1410'; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(W / 2 - boxW / 2, y, boxW, rowH * 0.82, 14 * u); c.fill(); c.stroke(); c.fillStyle = '#1b1410'; c.font = `700 ${Math.min(32 * u, rowH * 0.42)}px "${FONT}", sans-serif`; c.textAlign = 'left'; if (L === 'bullets') { drawIcon(c, 'check', W / 2 - boxW / 2 + 36 * u, y + rowH * 0.41, rowH * 0.55); c.fillText(l[0], W / 2 - boxW / 2 + 72 * u, y + rowH * 0.43); } else { c.fillText(l[0], W / 2 - boxW / 2 + 24 * u, y + rowH * 0.43); c.textAlign = 'right'; c.fillText(l[1] || '', W / 2 + boxW / 2 - 24 * u, y + rowH * 0.43); } c.restore(); }); }
    if (L === 'counter') { const l = lines[0] || ['100000', '']; const target = parseFloat(String(l[0]).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[^\d.]/g, '')) || 0; const p = ease(clamp((local - 0.4) / 1.6, 0, 1)); const v = Math.round(target * p).toLocaleString('bn-BD'); c.font = `800 ${120 * u}px "${FONT}", sans-serif`; c.lineWidth = 10 * u; c.strokeStyle = '#1b1410'; const txt = `${l[2] || ''}${v}`; c.strokeText(txt, W / 2, H * 0.45); c.fillStyle = '#ffe066'; c.fillText(txt, W / 2, H * 0.45); if (l[1]) { c.font = `700 ${40 * u}px "${FONT}", sans-serif`; c.fillStyle = '#fff'; c.fillText(l[1], W / 2, H * 0.62); } drawIcon(c, 'coin', W / 2 - Math.min(W * 0.36, 520 * u), H * 0.45 + Math.sin(local * 3) * 6 * u, 110 * u); }
    if (L === 'compare') { const num = (s) => parseFloat(String(s || '0').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[^\d.]/g, '')) || 0; const vals = lines.map((l) => num(l[1])); const max = Math.max(1, ...vals); const n = lines.length; const bwid = Math.min(180 * u, (W * 0.7) / Math.max(1, n)); const baseY = H * 0.76; const maxH = H * 0.42; lines.forEach((l, i) => { const a = clamp(appear(i), 0, 1); const x = W / 2 + (i - (n - 1) / 2) * bwid * 1.5; const hh = maxH * (vals[i] / max) * a; c.fillStyle = ['#ffd34d', '#7cc576', '#f08a6a', '#6fa8dc', '#c27bd8'][i % 5]; c.strokeStyle = '#1b1410'; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(x - bwid / 2, baseY - hh, bwid, hh, 10 * u); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.font = `800 ${30 * u}px "${FONT}", sans-serif`; if (a > 0.5) c.fillText(l[1] || '', x, baseY - hh - 26 * u); c.font = `700 ${26 * u}px "${FONT}", sans-serif`; c.fillText(l[0], x, baseY + 34 * u); }); }
    const txt = String(sc.text || '').trim(); if (txt && subsMode() !== 'none') { const fs = 30 * u * (P.settings.subSize || 1); c.font = `700 ${fs}px "${FONT}", sans-serif`; const pg = pageAt(txt, local, sc.end - sc.start, c, W * 0.86, 2); pg.lines.forEach((l, i) => { const y = H * 0.9 + (i - (pg.lines.length - 1) / 2) * fs * 1.25; c.lineWidth = 6 * u; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(l, W / 2, y); c.fillStyle = '#fff'; c.fillText(l, W / 2, y); }); }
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
    const availW = Math.max(240, (card ? card.clientWidth : 640) - 20);
    const maxH = Math.max(240, Math.round((window.innerHeight || 800) * 0.7));
    const box = previewBox(aspect(), availW, maxH, window.devicePixelRatio || 1);
    if (pv.width !== box.w || pv.height !== box.h) { pv.width = box.w; pv.height = box.h; }
    pv.style.width = `${box.cssW}px`;
    pv.style.height = `${box.cssH}px`;
    pv.style.maxWidth = '100%';
    pv.style.maxHeight = 'none';
    pv.style.margin = '0 auto';
  }
  function draw() { sizePreview(); pc.imageSmoothingEnabled = true; pc.imageSmoothingQuality = 'high'; frame(pc, pv.width, pv.height, t); $('.tm').textContent = `${fmt(t)} / ${fmt(total())}`; $('.scrub').value = String(Math.round((t / total()) * 1000)); drawTimeline(); }
  const typeColor = (s) => (s.type === 'info' ? '#8fb9b0' : s.type === 'chat' ? '#128c7e' : s.type === 'title' ? '#d6a21e' : s.type === 'outro' ? '#d6202a' : { horror: '#5b6470', night: '#5468a0', lantern: '#c08a3e', evening: '#e7a06a', flashback: '#b59a6a' }[s.light] || '#7cb7e0');
  // Scrollable timeline: each scene keeps a readable minimum width
  // (timelineLayout) and the track scrolls horizontally instead of
  // overlapping/truncating labels at 31 scenes. Two-line label:
  // "১২ · বক্তা" + dialogue snippet; full text in the tooltip.
  function drawTimeline() {
    const tl = $('.tl'); const sc = vis();
    const layout = timelineLayout(sc, tl.clientWidth || 600);
    const keepScroll = tl.scrollLeft;
    const blocks = sc.map((s, i) => {
      const it = layout.items[i];
      const spk = charById(s.speaker);
      const head = `${bnNum(i + 1)} · ${s.type === 'story' || s.type === 'chat' ? (spk ? spk.name : 'ন্যারেটর') : (TYPES[s.type] || s.type)}`;
      const snippet = stripName(s.text).trim().slice(0, 42);
      const tip = `${i + 1}. ${TYPES[s.type] || s.type} · ${spk ? spk.name : 'ন্যারেটর'} — ${stripName(s.text).slice(0, 120)}`;
      return `<div data-si="${i}" title="${U.esc(tip)}" style="position:absolute;top:4px;bottom:4px;left:${it.left}px;width:${Math.max(10, it.width - 2)}px;background:${typeColor(s)};border-radius:6px;${i === selScene ? 'outline:3px solid #111;outline-offset:-1px;' : ''}font-size:11px;line-height:1.35;color:#fff;overflow:hidden;padding:3px 6px;box-sizing:border-box"><div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${clips.has(s.id) ? '🔊 ' : ''}${U.esc(head)}</div><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.92">${U.esc(snippet)}</div></div>`;
    }).join('');
    const px = timelinePlayheadX(sc, layout, t);
    tl.innerHTML = `<div class="tlTrack" style="position:relative;height:100%;width:${layout.trackW}px;min-width:100%">${blocks}<div style="position:absolute;top:0;bottom:0;width:2px;background:#e11d48;left:${px}px;pointer-events:none"></div></div>`;
    tl.scrollLeft = keepScroll;
    if (selScene !== lastTlSel) {
      lastTlSel = selScene;
      const it = layout.items[selScene];
      if (it && (it.left < tl.scrollLeft || it.left + it.width > tl.scrollLeft + tl.clientWidth)) {
        tl.scrollLeft = Math.max(0, it.left - 24);
      }
    }
  }
  $('.tl').addEventListener('click', (e) => {
    const el = e.target.closest('[data-si]');
    const track = $('.tlTrack');
    if (el) {
      const i = +el.dataset.si; const s = vis()[i];
      if (s) {
        const r = el.getBoundingClientRect();
        const f = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
        t = s.start + f * Math.max(0.1, s.end - s.start);
        selScene = i; renderScenes();
      }
    } else if (track) {
      const r = track.getBoundingClientRect();
      t = clamp(((e.clientX - r.left) / Math.max(1, r.width)) * total(), 0, total());
    }
    draw();
  });
  $('.scrub').addEventListener('input', (e) => { t = (+e.target.value / 1000) * total(); const i = sceneAt(t); if (i !== selScene) { selScene = i; renderScenes(); } draw(); });
  function stopAudio() { if (liveAc) { liveAc.close(); liveAc = null; } }
  function scheduleVoice(ac, dest, from, offsetAt) { if (voiceMode === 'upload' && voice) { const s = ac.createBufferSource(); s.buffer = voice; s.connect(dest); s.start(offsetAt, Math.min(from, voice.duration)); } if (voiceMode === 'ai') vis().forEach((sc) => { const cl = clips.get(sc.id); if (!cl || sc.end <= from) return; const s = ac.createBufferSource(); s.buffer = cl.buf; s.connect(dest); const into = Math.max(0, from - sc.start); if (into >= cl.buf.duration) return; s.start(offsetAt + Math.max(0, sc.start - from), into); }); }
  function startAudio() { stopAudio(); liveAc = new AudioContext(); const ac = liveAc; const mix = ac.createGain(); mix.connect(ac.destination); const now = ac.currentTime + 0.05; scheduleVoice(ac, mix, t, now); if (music) { const s = ac.createBufferSource(); s.buffer = music; s.loop = true; const g = ac.createGain(); g.gain.value = P.settings.musicVol; s.connect(g); g.connect(mix); s.start(now, t % music.duration); } vis().forEach((s) => { if (s.sfx && s.sfx !== 'none' && s.start >= t - 0.01) playSfx(ac, mix, s.sfx, now + (s.start - t), s.end - s.start); }); t0 = now - t; }
  const B = (a) => U.$(`[data-a="${a}"]`, root);
  B('play').onclick = () => { playing = !playing; B('play').textContent = playing ? '❚❚ Pause (থামান)' : '▶ Play (চালান)'; if (playing) { if (t >= total() - 0.05) t = 0; startAudio(); const step = () => { if (!playing) return; t = liveAc ? Math.max(0, liveAc.currentTime - t0) : t + 1 / 60; if (t >= total()) { t = total(); playing = false; B('play').textContent = '▶ Play (চালান)'; stopAudio(); } const i = sceneAt(t); if (i !== selScene) { selScene = i; renderScenes(); } draw(); raf = requestAnimationFrame(step); }; step(); } else { stopAudio(); cancelAnimationFrame(raf); } };
  const opt = (arr, v, labels) => arr.map((k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${labels ? labels[k] || k : k}</option>`).join('');
  const retimeAll = () => { let acc = 0; vis().forEach((s) => { const cl = clips.get(s.id); const d = estimateSceneSeconds(s, stripName, cl ? cl.buf.duration : null); s.start = acc; s.end = acc + d; acc += d; }); };

  // ═══════════ ① MODEL ═══════════
  const mp = U.$('[data-p="model"]', root);
  function renderModel() {
    mp.innerHTML = `<div class="card col"><h3>🎨 Choose a video model (মডেল বাছুন)</h3><div class="small muted">Four popular video styles — character type, lighting, captions and title cards all change with the model.</div>
      ${Object.entries(MODELS).map(([k, m]) => `<button data-model="${k}" class="${P.model === k ? '' : 'sec'}" style="display:flex;gap:10px;align-items:center;text-align:left;padding:8px"><canvas data-mprev="${k}" width="${k === 'village' ? 180 : 320}" height="${k === 'village' ? 320 : 180}" style="width:${k === 'village' ? 72 : 160}px;height:${k === 'village' ? 128 : 90}px;border-radius:8px;flex:none"></canvas><span><b>${m.bn}</b><br><span class="small">${m.desc}</span></span></button>`).join('')}</div>
      <div class="card col"><h3>📚 More video types — genres (জনরা)</h3><div class="small muted">Picking a genre makes AI write that kind of story and match the model — but your chosen format (16:9 / 9:16) never changes on its own; change it from the notice if needed.</div><div class="row" style="flex-wrap:wrap;gap:4px">${Object.entries(GENRES).map(([k, g]) => `<button class="${P.genre === k ? '' : 'sec'} small" data-genre="${k}">${g.bn}</button>`).join('')}</div><button data-a="goStory">Next step: write the story (গল্প লিখুন) →</button></div>`;
    U.$$('[data-mprev]', mp).forEach((cv) => { const keepP = P; try { const sample = demoProject(cv.dataset.mprev); P = { ...sample, model: cv.dataset.mprev, settings: { ...sample.settings, watermark: '' } }; if (P.model === 'explainer') P.chars = P.chars.map((ch) => ({ ...ch, rig: 'stick' })); const si = P.model === 'horror' ? 4 : P.model === 'village' ? 1 : 3; if (P.model === 'horror') { P.scenes[si].light = 'horror'; P.scenes[si].cast[0].expr = 'scared'; } frame(cv.getContext('2d'), cv.width, cv.height, P.scenes[si].start + 1.2); } catch { /* preview card only */ } finally { P = keepP; bgCache.clear(); } });
    U.$$('[data-model]', mp).forEach((b) => { b.onclick = () => applyModel(b.dataset.model); });
    U.$$('[data-genre]', mp).forEach((b) => { b.onclick = () => applyGenre(b.dataset.genre); });
    B('goStory').onclick = () => showTab('story');
  }
  function setAspect(v) { const el = $('[data-x="aspect"]'); if (el) el.value = v; }
  function setModel(m) {
    P.model = m; bgCache.clear();
    if (m === 'explainer') P.chars.forEach((ch) => { if (!ch.ghost && ch.rigAuto !== false) ch.rig = 'stick'; });
    else P.chars.forEach((ch) => { if (ch.rig === 'stick' && ch.rigAuto !== false) ch.rig = 'round'; });
    if (m === 'village') {
      // গ্রামের গল্প preset: karaoke captions, hard cuts, calm camera
      // (auto), narration-only, no watermark. The 9:16 reel format is
      // only *suggested* via showFormatNotice() — never applied
      // silently over the user's chosen aspect.
      P.story.minutes = 3; P.settings.subs = 'auto'; P.settings.gestures = false;
      if (P.settings.watermark === '@yourpage') P.settings.watermark = '';
      if (P.settings.narratorStyle === 'warm storyteller, calm') P.settings.narratorStyle = 'emotional first-person storyteller, slow, voice breaking';
      P.scenes.forEach((sc) => { if (sc.trans === 'fade') sc.trans = 'cut'; });
      renderStory(); syncExport();
    }
    renderChars(); draw();
  }

  // One sync path for model/genre changes so highlights, the story
  // genre select and the export panel can never go stale, and the
  // format is only suggested (notice + explicit click), never switched
  // silently — whether or not the user already picked a format.
  function applyModel(m) {
    setModel(m);
    renderModel(); renderStory(); syncExport(); draw();
    showFormatNotice(suggestedAspectForModel(m));
  }
  function applyGenre(g) {
    P.genre = g;
    applyModel(GENRES[g] ? GENRES[g].model : P.model);
  }

  // ═══════════ ② STORY (AI) ═══════════
  const sp2 = U.$('[data-p="story"]', root);
  function renderStory() {
    const S = P.story;
    sp2.innerHTML = `<div class="card col"><h3>✨ Full story with AI (AI দিয়ে গল্প)</h3>
      <label>Story idea / prompt (গল্পের আইডিয়া)<textarea class="idea" rows="4" placeholder="Example: বাবা মুদি দোকান চালায়, এমএ পাস ছেলে চাকরি না পেয়ে দোকানে বসে, বাজারের সবাই হাসে, শেষে ছেলেই দোকানকে বড় ব্যবসা বানায়।">${U.esc(S.idea)}</textarea></label>
      <div class="row"><label style="flex:1">Genre (জনরা)<select class="genre">${Object.entries(GENRES).map(([k, g]) => `<option value="${k}" ${P.genre === k ? 'selected' : ''}>${g.bn}</option>`).join('')}</select></label><label>Length (দৈর্ঘ্য)<select class="mins">${[1, 2, 3, 5, 8, 10, 15].map((m) => `<option value="${m}" ${S.minutes === m ? 'selected' : ''}>~${m} min (মিনিট)</option>`).join('')}</select></label></div>
      <div class="row"><label style="flex:1">Language (ভাষা)<select class="lang"><option value="dhaka" ${S.lang === 'dhaka' ? 'selected' : ''}>Colloquial Bangla — কথ্য বাংলা (আছিলো, যামু)</option><option value="bn" ${S.lang === 'bn' ? 'selected' : ''}>Standard Bangla (শুদ্ধ বাংলা)</option><option value="en" ${S.lang === 'en' ? 'selected' : ''}>English</option></select></label><label>Characters (চরিত্র)<select class="nch">${[2, 3, 4, 5].map((n) => `<option ${S.nChars === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="small muted targetInfo"></div>
      <div class="row"><button data-a="aiStory">✨ Build story + scenes with AI (গল্প বানান)</button><button class="sec" data-a="aiStop">Stop (থামান)</button></div>
      <div class="progress"><div class="aibar"></div></div><div class="small muted ailog">Story writing uses the site AI connection (Gemini / Groq / OpenRouter …).</div></div>
      ${S.seo ? `<div class="card col"><h3>📈 YouTube SEO (AI)</h3><label>Title (টাইটেল)<input value="${U.esc(S.title)}" readonly></label><label>Description (ডেসক্রিপশন)<textarea rows="3" readonly>${U.esc(S.seo.description || '')}</textarea></label><label>Tags (ট্যাগ)<input value="${U.esc((S.seo.tags || []).join(', '))}" readonly></label><button class="sec small" data-a="copySeo">Copy (কপি করুন)</button></div>` : ''}
      <div class="card col"><h3>📝 Use your own script — no AI (নিজের স্ক্রিপ্ট)</h3><textarea class="scTxt" rows="5" placeholder="One line = one scene (প্রতি লাইন = একটা দৃশ্য)\nনব্বইয়ের দশকের কথা...\nআব্বা: পড়ালেখা শেষ কর!\nআম্মা: থাক, একটু দেখুক।\n[info] তখনকার হিসাব | money|দাম ৬০০০ টাকা ; person|৪০ জন দর্শক"></textarea><button class="sec" data-a="loadScript">Build scenes from script (দৃশ্য বানান)</button></div>
      <div class="card col"><h3>💾 Project (প্রজেক্ট)</h3><label>Project name (নাম)<input class="pName" value="${U.esc(P.name || '')}" placeholder="Example: বাবার শেষ চিঠি — পর্ব ১"></label><div class="small muted">The name is kept in the .json save, the video file name and this browser (localStorage).</div><div class="row" style="flex-wrap:wrap"><button class="sec small" data-a="saveP">Save (.json · সেভ)</button><label class="sec small" style="cursor:pointer;padding:6px 10px;border-radius:8px">Open (খুলুন)<input type="file" accept=".json" class="pIn" hidden></label><button class="sec small" data-a="demoP">Example (উদাহরণ)</button><button class="sec small" data-a="newP">Blank (খালি)</button></div></div>`;
    const Q = (s) => U.$(s, sp2);
    const showTarget = () => { const el = Q('.targetInfo'); if (!el) return; const tg = targetLineCount(S.minutes, S.idea); el.textContent = `Target: ~${tg.target} lines (${tg.min}–${tg.max}), estimated length ~${fmt(tg.targetSeconds)}${tg.explicit ? ' — from your written line count' : ''}. (লক্ষ্য লাইন)`; };
    showTarget();
    Q('.idea').oninput = (e) => { S.idea = e.target.value; showTarget(); };
    Q('.genre').onchange = (e) => applyGenre(e.target.value);
    Q('.pName').oninput = (e) => { P.name = e.target.value; saveProjectName(); };
    Q('.mins').onchange = (e) => { S.minutes = +e.target.value; showTarget(); }; Q('.lang').onchange = (e) => { S.lang = e.target.value; }; Q('.nch').onchange = (e) => { S.nChars = +e.target.value; };
    B('aiStory').onclick = runAiStory; B('aiStop').onclick = () => { if (aiAbort) aiAbort.stop = true; };
    const cs = B('copySeo'); if (cs) cs.onclick = () => { U.copy(`${S.title}\n\n${S.seo.description}\n\n${(S.seo.tags || []).join(', ')}`); U.toast('Copied ✓ (কপি হয়েছে)'); };
    B('loadScript').onclick = () => loadScript(Q('.scTxt').value);
    B('saveP').onclick = () => { P.aspect = aspect(); saveProjectName(); U.text(JSON.stringify({ version: 2, ...P }, null, 1), `${sanitizeFileBase(P.name || P.story.title)}.json`, 'application/json'); };
    Q('.pIn').onchange = async (e) => { try { const j = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(j.chars) || !Array.isArray(j.scenes)) throw new Error('This is not a project from this tool'); const d = demoProject(); P = { ...d, ...j, name: j.name || (j.story && j.story.title) || '', story: { ...d.story, ...(j.story || {}) }, settings: { ...d.settings, ...(j.settings || {}) }, scenes: j.scenes.map((s) => baseScene(s)) }; clips.clear(); voiceMode = 'none'; selChar = P.chars[0] && P.chars[0].id; selScene = 0; t = 0; thumbDirty.title = false; thumbDirty.sub = false; saveProjectName(); refreshAll(); if (j.aspect && ['16:9', '9:16', '1:1'].includes(j.aspect)) { setAspect(j.aspect); userSetFormat = true; st.textContent = `✓ Project opened — saved format ${j.aspect} applied.`; draw(); } else showFormatNotice(suggestedAspectForModel(P.model)); } catch (err) { st.textContent = err.message; } };
    B('demoP').onclick = () => { P = demoProject(P.model); clips.clear(); voiceMode = 'none'; selChar = P.chars[0].id; selScene = 1; t = 0; thumbDirty.title = false; thumbDirty.sub = false; saveProjectName(); refreshAll(); showFormatNotice(suggestedAspectForModel(P.model)); };
    B('newP').onclick = () => { const d = demoProject(P.model); P = { ...d, name: 'নতুন প্রজেক্ট', chars: [newChar({ name: 'ন্যারেটর', hair: 'side', voice: 'Charon' })], scenes: [baseScene({ start: 0, end: 4 })] }; clips.clear(); selChar = P.chars[0].id; selScene = 0; t = 0; thumbDirty.title = false; thumbDirty.sub = false; saveProjectName(); refreshAll(); };
  }
  const log = (m) => { const el = U.$('.ailog', sp2); if (el) el.textContent = m; st.textContent = m; };
  function charFromAi(c, i) { const look = c.look || {}; const female = look.female != null ? !!look.female : c.gender === 'female'; const used = new Set(P.chars.map((x) => x.voice)); const pool = female ? VOICES.female : VOICES.male; const v = pool.find((x) => !used.has(x)) || pool[i % pool.length]; return newChar({ ...look, female, name: c.name, rig: P.model === 'explainer' && !look.ghost ? 'stick' : 'round', voice: v, voiceStyle: c.voiceStyle || '', role: c.role || '' }); }
  async function runAiStory() {
    const S = P.story; const bar = U.$('.aibar', sp2); aiAbort = { stop: false }; const me = aiAbort;
    try {
      log('AI is writing the story plan… (গল্পের প্ল্যান)'); bar.style.width = '8%';
      const outline = await aiOutline({ idea: S.idea, genre: P.genre, minutes: S.minutes, lang: S.lang, nChars: S.nChars, model: P.model, episode: P.settings.episode }, (n) => log(`Story plan… (${n})`));
      if (!outline.characters || !outline.parts) throw new Error('The AI reply was incomplete — please try again.');
      const chars = []; P.chars = []; outline.characters.slice(0, 6).forEach((c, i) => { const ch = charFromAi(c, i); P.chars.push(ch); chars.push(ch); });
      const byName = (nm) => { const n = String(nm || '').trim(); if (!n || /narrator|ন্যারেটর|বর্ণনা/i.test(n)) return null; let ch = P.chars.find((c) => c.name === n) || P.chars.find((c) => n.includes(c.name) || c.name.includes(n)); if (!ch) { ch = newChar({ name: n, rig: P.model === 'explainer' ? 'stick' : 'round', voice: VOICES.male[P.chars.length % VOICES.male.length] }); P.chars.push(ch); } return ch; };
      const out = [baseScene({ type: 'title', text: outline.title || 'গল্প', emotion: outline.hook || '' })]; S.title = outline.title || ''; S.hook = outline.hook || '';
      // SEO gating (cartoon_ai contract): outline SEO is provisional —
      // never assign it here. It is applied only after ALL parts ingest
      // OK via seoForCompletedStory(); on any part failure it stays null.
      S.seo = null;
      S.thumb = mergeThumb(S.thumb, outline.thumbnail || null, thumbDirty); if (!P.name) { P.name = S.title; saveProjectName(); }
      const stt = { prevTail: '', lastBg: '' };
      const qaParts = [];
      for (let pi = 0; pi < outline.parts.length; pi += 1) {
        if (me.stop) throw new Error('Stopped (থামানো হয়েছে)');
        const target = partTargetLines({ outline, index: pi, minutes: S.minutes, idea: S.idea });
        log(`AI writing part ${pi + 1}/${outline.parts.length}… (target ~${target.target} lines)`); bar.style.width = `${10 + (pi / outline.parts.length) * 85}%`;
        // eslint-disable-next-line no-await-in-loop
        const part = await aiPart({ outline, index: pi, genre: P.genre, lang: S.lang, linesPerPart: target.target, minutes: S.minutes, idea: S.idea, prevTail: stt.prevTail, model: P.model, episode: P.settings.episode }, (n) => log(`Part ${pi + 1}… (${n})`));
        if (part && part._qa) qaParts.push(part._qa);
        ingestPart(part, out, stt, byName, chars);
      }
      out.push(baseScene({ type: 'outro' }));
      // Cross-part near-duplicate repair: each part was deduped in
      // cartoon_ai, but a line repeated across parts (or rephrased
      // from an earlier part) only becomes visible here. Story
      // scenes only; title/outro/chat/info and the hook/payoff
      // lines are preserved.
      const crossDedupe = dedupeNearDuplicates(out, {
        textOf: (sc) => stripName(sc.text),
        speakerOf: (sc) => { const ch = P.chars.find((c) => c.id === sc.speaker); return ch ? ch.name : 'narrator'; },
        eligible: (sc) => sc.type === 'story',
        distinctTokens: P.chars.map((c) => c.name),
      });
      const finalScenes = crossDedupe.kept;
      const duplicatesRemoved = qaParts.reduce((n, q) => n + (q.duplicatesRemoved || 0), 0) + crossDedupe.removed.length;
      // All parts ingested OK — only now may SEO appear.
      S.seo = seoForCompletedStory(outline, true);
      P.scenes = finalScenes; clips.clear(); voiceMode = 'none'; retimeAll(); selScene = 1; selChar = P.chars[0] ? P.chars[0].id : null; t = 0; bar.style.width = '100%';
      const qaNarrator = qaParts.reduce((n, q) => n + (q.narratorLines || 0), 0);
      // Same canonical estimate the voice/scene panels and timeline
      // show (title + outro included) — never a speech-only sum.
      const storyEst = estimateSpokenDuration(finalScenes, stripName);
      const warnBn = { 'too-few-lines': 'a part has fewer lines than the target', 'too-many-lines': 'a part has more lines than the target', 'continuation-failed': 'extra lines could not be fetched for a part', 'explicit-count-too-few-for-duration': 'line count is low for the duration', 'explicit-count-too-many-for-duration': 'line count is high for the duration' };
      const qaWarnings = [...new Set(qaParts.flatMap((q) => q.warnings || []))].map((w) => warnBn[w] || w);
      refreshAll(); log(`✓ "${S.title}" — ${finalScenes.length} scenes, ${P.chars.length} characters built · ${storyEst.lines} lines (narrator ${qaNarrator}), estimated length ~${fmt(storyEst.seconds)}${duplicatesRemoved ? ` · ${duplicatesRemoved} repeated line(s) removed` : ''}${qaWarnings.length ? ` · ⚠ ${qaWarnings.join('; ')}` : ''}. Now build the AI voice in step 4. (এখন ধাপ ৪-এ ভয়েস বানান।)`);
    } catch (err) { S.seo = null; log(`Problem: ${err.message}`); }
    setTimeout(() => { bar.style.width = '0'; }, 1500); aiAbort = null;
  }
  function ingestPart(part, out, stt, byName, chars) {
  const village = P.model === 'village';
  (part.scenes || []).forEach((scn) => {
          const lines = (scn.lines || []).filter((l) => l && l.text);
          if (scn.type === 'chat' && scn.chat) {
            const bg = BGS[scn.bg] ? scn.bg : stt.lastBg || 'yard'; const light = LIGHTS[scn.light] ? scn.light : 'day';
            const castIn = (scn.cast || []).map((k) => byName(k.name)).filter(Boolean);
            const cast = (castIn.length ? castIn : chars.slice(0, 1)).map((ch) => ({ cid: ch.id, x: 0.5, expr: 'sad', pose: 'phone', dir: 1, enter: 'none' }));
            const messages = (Array.isArray(scn.chat.messages) ? scn.chat.messages : []).filter((m) => m && m.text).slice(0, 6)
              .map((m) => ({ name: String(m.name || 'আমি'), text: String(m.text), mine: !!m.mine || m.name === 'আমি' }));
            const text = lines.map((l) => l.text).join(' ');
            out.push(baseScene({
              type: 'chat', text, speaker: '', emotion: (lines[0] && lines[0].emotion) || '', bg, light, cast, trans: 'cut',
              chat: { kind: scn.chat.kind === 'single' ? 'single' : 'group', title: String(scn.chat.title || ''), members: String(scn.chat.members || ''), messages },
            }));
            stt.lastBg = bg; const ll = lines[lines.length - 1]; if (ll) stt.prevTail = ll.text;
            return;
          }
          if (scn.type === 'info' && scn.info) { const il = Array.isArray(scn.info.lines) ? scn.info.lines.join('\n') : String(scn.info.lines || ''); const text = lines.map((l) => l.text).join(' '); out.push(baseScene({ type: 'info', text, emotion: (lines[0] && lines[0].emotion) || '', info: { title: scn.info.title || '', layout: LAYOUTS[scn.info.layout] ? scn.info.layout : 'icons', lines: il } })); return; }
          const bg = BGS[scn.bg] ? scn.bg : stt.lastBg || 'yard'; const light = LIGHTS[scn.light] ? scn.light : 'day';
          const castIn = (scn.cast || []).map((k) => ({ ch: byName(k.name), expr: EXPR.includes(k.expr) ? k.expr : 'neutral', pose: POSES.includes(k.pose) ? k.pose : 'idle' })).filter((k) => k.ch);
          lines.forEach((l, li) => {
            const spk = byName(l.speaker); let cast = castIn.map((k) => ({ cid: k.ch.id, x: 0.5, expr: k.expr, pose: k.pose, dir: 1, enter: 'none' }));
            if (spk && !cast.some((k) => k.cid === spk.id)) cast.push({ cid: spk.id, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' });
            if (!cast.length && chars[0]) cast = [{ cid: chars[0].id, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }];
            cast = cast.slice(0, 3);
            const s = baseScene({ text: l.text, speaker: village ? '' : spk ? spk.id : '', emotion: l.emotion || '', bg, light, cast, sfx: li === 0 && SFX[scn.sfx] ? scn.sfx : 'none', trans: village ? 'cut' : li === 0 && bg !== stt.lastBg ? 'fade' : 'cut' });
            relayout(s); out.push(s);
          });
          stt.lastBg = bg; const ll = lines[lines.length - 1]; if (ll) stt.prevTail = ll.text;
        });
  }
  function loadScript(text) { const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean); if (!lines.length) return; const list = [baseScene({ type: 'title', text: P.story.title || 'গল্প' })]; lines.forEach((l) => { const s = baseScene({ text: l }); applyInfoTag(s); list.push(s); }); list.push(baseScene({ type: 'outro' })); P.scenes = list; list.forEach((s, i) => { if (s.type === 'story') autoDirect(i); }); clips.clear(); retimeAll(); selScene = 1; refreshAll(); st.textContent = `✓ ${list.length} scenes built — adjust each one in step 5.`; }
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
    cp.innerHTML = `<div class="card col"><h3>🎭 Characters (চরিত্র) (${P.chars.length})</h3>
      <div class="row" style="flex-wrap:wrap;gap:6px">${P.chars.map((c) => `<button class="${c.id === selChar ? '' : 'sec'}" data-ch="${c.id}" style="padding:4px;display:flex;flex-direction:column;align-items:center;width:78px"><img src="${avatar(c)}" style="width:64px;height:84px" alt=""><span class="small" style="max-width:70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${U.esc(c.name)}</span></button>`).join('')}</div>
      <label>✨ Build a character with AI (AI দিয়ে চরিত্র)<textarea class="aiDesc" rows="2" placeholder="Example: ৬০ বছরের গ্রামের মাতবর, পাকা দাড়ি, সাদা পাঞ্জাবি, রাগী"></textarea></label><button class="sec small" data-a="aiChar">✨ Build character (চরিত্র বানাও)</button>
      <div class="small muted">Or from a preset (প্রিসেট):</div><div class="row" style="flex-wrap:wrap;gap:4px">${Object.keys(PRESETS).map((k) => `<button class="sec small" data-pre="${k}">+ ${k}</button>`).join('')}</div></div>
    ${ch ? `<div class="card col ced"><h3>✏ ${U.esc(ch.name)}</h3>
      <div class="row" style="align-items:flex-start;gap:10px"><canvas class="bigav" width="300" height="420" style="width:150px;height:210px;background:#f3efe6;border-radius:12px"></canvas>
      <div class="col" style="flex:1;gap:6px"><label>Name (নাম)<input data-f="name" value="${U.esc(ch.name)}"></label><label>Type (ধরন)<select data-f="rig"><option value="round" ${ch.rig !== 'stick' ? 'selected' : ''}>Round-head cartoon (গোল-মাথা)</option><option value="stick" ${ch.rig === 'stick' ? 'selected' : ''}>Mascot (white head, stick body · মাসকট)</option></select></label><label>Age (বয়স)<select data-f="age">${opt(AGES, ch.age, { child: 'Child (শিশু)', teen: 'Teen (কিশোর)', adult: 'Adult (প্রাপ্তবয়স্ক)', old: 'Old (বৃদ্ধ)' })}</select></label><label class="chk"><input type="checkbox" data-f="female" ${ch.female ? 'checked' : ''}> Female (নারী)</label><label>Preview expression (এক্সপ্রেশন)<select class="tryE">${opt(EXPR, 'neutral', EXPR_BN)}</select></label></div></div>
      <div class="small muted">Skin colour (গায়ের রং)</div><div class="row" style="gap:4px">${SKINS.map((s) => `<button data-skin="${s}" style="width:30px;height:30px;padding:0;border-radius:50%;background:${s};border:${s === ch.skin ? '3px solid #111' : '1px solid #999'}"></button>`).join('')}<input type="color" data-f="skin" value="${ch.skin}"></div>
      <div class="row"><label style="flex:1">Hair (চুল)<select data-f="hair">${opt(HAIR, ch.hair, { short: 'Short (ছোট)', side: 'Side part (সিঁথি)', curly: 'Curly (কোঁকড়া)', spiky: 'Spiky (খাড়া)', bald: 'Bald (টাক)', long: 'Long (লম্বা)', bun: 'Bun (খোঁপা)', braid: 'Braid (বেণী)', hijab: 'Hijab (হিজাব)', ghost: 'Ghost loose hair (ভূতের চুল)' })}</select></label><label>Colour (রং)<input type="color" data-f="hairColor" value="${ch.hairColor}"></label></div>
      <div class="row"><label style="flex:1">Outfit (পোশাক)<select data-f="outfit">${opt(OUTFITS, ch.outfit, { shirt: 'Shirt (শার্ট)', tshirt: 'T-shirt (টি-শার্ট)', panjabi: 'Panjabi (পাঞ্জাবি)', vest: 'Vest (স্যান্ডো গেঞ্জি)', suit: 'Suit (স্যুট)', sari: 'Sari (শাড়ি)', kameez: 'Salwar-kameez (কামিজ)', burka: 'Burka (বোরকা)', frock: 'Frock (ফ্রক)', school: 'School dress (স্কুল ড্রেস)' })}</select></label><label>Colour (রং)<input type="color" data-f="top" value="${ch.top}"></label></div>
      <div class="row"><label style="flex:1">Bottom (নিচে)<select data-f="bottom">${opt(BOTTOMS, ch.bottom, { lungi: 'Lungi (লুঙ্গি)', pants: 'Pants (প্যান্ট)', shorts: 'Shorts (হাফপ্যান্ট)', pajama: 'Pajama (পায়জামা)' })}</select></label><label>Colour (রং)<input type="color" data-f="bottomColor" value="${ch.bottomColor}"></label></div>
      <div class="row"><label style="flex:1">Beard/moustache (দাড়ি-গোঁফ)<select data-f="beard">${opt(['none', 'mustache', 'beard', 'white'], ch.beard, { none: 'None (নেই)', mustache: 'Moustache (গোঁফ)', beard: 'Beard (দাড়ি)', white: 'White beard (সাদা দাড়ি)' })}</select></label><label style="flex:1">Gamcha (গামছা)<select data-f="gamcha">${opt(['none', 'head', 'shoulder'], ch.gamcha, { none: 'None (নেই)', head: 'On head (মাথায়)', shoulder: 'On shoulder (কাঁধে)' })}</select></label></div>
      <div class="row"><label class="chk"><input type="checkbox" data-f="glasses" ${ch.glasses ? 'checked' : ''}> Glasses (চশমা)</label><label class="chk"><input type="checkbox" data-f="bindi" ${ch.bindi ? 'checked' : ''}> Bindi (টিপ)</label><label class="chk"><input type="checkbox" data-f="ghost" ${ch.ghost ? 'checked' : ''}> Ghost (ভূত)</label><label style="flex:1">In hand (হাতে)<select data-f="prop">${opt(PROPS, ch.prop || 'none', { none: 'Nothing (কিছু না)', redpen: 'Red pen (লাল কলম)', book: 'Book (বই)', envelope: 'Letter envelope (চিঠির খাম)' })}</select></label></div>
      <div class="row"><label style="flex:1">🎙 AI voice (ভয়েস)<select data-f="voice"><optgroup label="Male (পুরুষ)">${opt(VOICES.male, ch.voice)}</optgroup><optgroup label="Female (নারী)">${opt(VOICES.female, ch.voice)}</optgroup></select></label><button class="sec small" data-a="hear" style="align-self:flex-end">▶ Listen (শুনুন)</button></div>
      <label>Voice style (কণ্ঠের ধরন)<input data-f="voiceStyle" value="${U.esc(ch.voiceStyle || '')}" placeholder="Example: বয়স্ক, ভারী, রাগী"></label>
      <div class="row" style="flex-wrap:wrap"><button class="sec small" data-a="dupChar">⧉ Copy (কপি)</button><button class="sec small" data-a="libSave">💾 Save to library (লাইব্রেরি)</button><button class="sec small" data-a="libLoad">📂 From library (লাইব্রেরি থেকে)</button><button class="sec small" data-a="delChar">✕ Delete (মুছুন)</button></div></div>` : ''}`;
    const big = U.$('.bigav', cp); const paintBig = () => { if (!big || !ch) return; const x = big.getContext('2d'); x.clearRect(0, 0, 300, 420); drawChar(x, ch, 150, 405, 1.12, { expr: U.$('.tryE', cp).value, pose: 'idle', t: 0.4, cel: P.model === 'village' }); }; paintBig();
    U.$$('[data-ch]', cp).forEach((b) => { b.onclick = () => { selChar = b.dataset.ch; renderChars(); }; });
    U.$$('[data-pre]', cp).forEach((b) => { b.onclick = () => { const pr = PRESETS[b.dataset.pre]; const c2 = newChar({ rig: P.model === 'explainer' ? 'stick' : 'round', ...pr, name: b.dataset.pre, voice: pr.female ? VOICES.female[P.chars.length % 14] : VOICES.male[P.chars.length % 15] }); P.chars.push(c2); selChar = c2.id; renderChars(); renderScenes(); }; });
    U.$$('[data-skin]', cp).forEach((b) => { b.onclick = () => { ch.skin = b.dataset.skin; renderChars(); draw(); }; });
    B('aiChar').onclick = async (e) => { const d = U.$('.aiDesc', cp).value.trim(); if (!d) return; e.target.disabled = true; st.textContent = 'AI is designing the character…'; try { const j = await aiCharacter(d, (n) => { st.textContent = `AI character… (${n})`; }); const c2 = charFromAi(j, P.chars.length); P.chars.push(c2); selChar = c2.id; renderChars(); renderScenes(); st.textContent = `✓ ${c2.name} created`; } catch (err) { st.textContent = `Problem: ${err.message}`; } e.target.disabled = false; };
    const ced = U.$('.ced', cp);
    if (ced) {
      ced.addEventListener('input', (e) => { const f = e.target.dataset.f; if (!f) { if (e.target.classList.contains('tryE')) paintBig(); return; } ch[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; if (f === 'rig') ch.rigAuto = false; if (f === 'voice' || f === 'voiceStyle') return; paintBig(); draw(); });
      ced.addEventListener('change', (e) => { const f = e.target.dataset.f; if (f && f !== 'voiceStyle') { renderChars(); renderScenes(); } });
      B('hear').onclick = () => previewVoice(ch.voice, ch.voiceStyle, `আমি ${ch.name}। এইটা আমার গলা।`);
      B('dupChar').onclick = () => { const c2 = { ...ch, id: newChar().id, name: `${ch.name} ২` }; P.chars.push(c2); selChar = c2.id; renderChars(); renderScenes(); };
      B('delChar').onclick = () => { if (P.chars.length <= 1) return; P.chars = P.chars.filter((c) => c.id !== ch.id); P.scenes.forEach((s) => { s.cast = s.cast.filter((k) => k.cid !== ch.id); if (s.speaker === ch.id) s.speaker = ''; }); selChar = P.chars[0].id; renderChars(); renderScenes(); draw(); };
      B('libSave').onclick = () => { let lib = []; try { lib = JSON.parse(localStorage.getItem('cartoonChars') || '[]'); } catch { lib = []; } lib = lib.filter((c) => c.name !== ch.name); lib.push(ch); try { localStorage.setItem('cartoonChars', JSON.stringify(lib.slice(-60))); U.toast('Saved to library ✓ (লাইব্রেরিতে রাখা হলো)'); } catch { U.toast('Could not save'); } };
      B('libLoad').onclick = () => { let lib = []; try { lib = JSON.parse(localStorage.getItem('cartoonChars') || '[]'); } catch { lib = []; } if (!lib.length) { U.toast('Library is empty (লাইব্রেরি খালি)'); return; } const name = prompt(`Which character? (${lib.map((c) => c.name).join(', ')})`, lib[lib.length - 1].name); const f = lib.find((c) => c.name === name); if (!f) return; const c2 = { ...f, id: newChar().id }; P.chars.push(c2); selChar = c2.id; renderChars(); renderScenes(); };
    }
  }

  // ═══════════ ④ VOICE ═══════════
  const vp = U.$('[data-p="voice"]', root);
  const voiceFor = (sc) => { const ch = charById(sc.speaker); if (ch) return { voice: ch.voice || 'Puck', style: [ch.voiceStyle, sc.emotion].filter(Boolean).join(', ') }; return { voice: P.settings.narratorVoice, style: [P.settings.narratorStyle, sc.emotion].filter(Boolean).join(', ') }; };
  const clipKey = (sc) => { const v = voiceFor(sc); return `${stripName(sc.text)}|${v.voice}|${v.style}`; };
  async function makeClip(sc, signal, onNote) { const v = voiceFor(sc); const ab = await tts(stripName(sc.text), v.voice, v.style, signal, onNote); const ac = new (window.AudioContext || window.webkitAudioContext)(); try { const buf = await ac.decodeAudioData(ab); clips.set(sc.id, { buf, env: envelope(buf), key: clipKey(sc) }); } finally { ac.close(); } }
  async function previewVoice(vname, style, text) { try { st.textContent = 'Generating voice… (ভয়েস হচ্ছে)'; const ab = await tts(text, vname, style); const ac = new AudioContext(); const buf = await ac.decodeAudioData(ab); const s = ac.createBufferSource(); s.buffer = buf; s.connect(ac.destination); s.start(); s.onended = () => ac.close(); st.textContent = `▶ ${vname}`; } catch (err) { st.textContent = err.message === 'NO_KEY' ? 'AI voice needs a Gemini or Azure Speech key — add one on the API Settings (/api) page (vault voice also works on Pro/included plans).' : `Problem: ${err.message}`; } }
  function renderVoice() {
    const hasKey = hasVoiceSource(); const need = vis().filter((s) => (s.type === 'story' || s.type === 'info' || s.type === 'chat') && stripName(s.text).trim()); const done = need.filter((s) => clips.has(s.id) && clips.get(s.id).key === clipKey(s)).length;
    // Honest key picture: own + admin from the browser, vault healthy
    // count from the server (counts only). Refreshed at most every 30s;
    // until it lands the banner says "যাচাই হচ্ছে", never a made-up number.
    if (hasKey && !vaultKeyInfoLoading && Date.now() - vaultKeyInfoAt > 30000) {
      vaultKeyInfoLoading = true;
      voiceKeyInfo().then((info) => { vaultKeyInfo = info; vaultKeyInfoAt = Date.now(); vaultKeyInfoLoading = false; const m = vaultBannerModel(info, null); if (m.vaultHealthy !== null) { if (lastVaultHealthySeen !== null && m.vaultHealthy !== lastVaultHealthySeen) prevVaultHealthy = lastVaultHealthySeen; lastVaultHealthySeen = m.vaultHealthy; } if (!vp.hidden) renderVoice(); }).catch(() => { vaultKeyInfoLoading = false; });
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
    const splitText = bp && bp.gemini && bp.azure
      ? ` (Gemini: yours ${bp.gemini.own} + admin ${bp.gemini.admin}; Azure: yours ${bp.azure.own} + admin ${bp.azure.admin})`
      : '';
    const vaultNote = !vm.ready ? ''
      : info.vaultAllowed === false ? ' Vault voice is Pro/included only — so the vault is not counted in the total.'
      : !vm.vaultInPlan ? ' There is no vault in this mode.'
      : vm.vaultHealthy === null ? ' A vault exists, but its healthy count could not be verified — so no total is shown.'
      : `${vm.parked ? ` ${vm.parked} more vault key(s) are parked/unhealthy right now (quota or auth cooldown) — they return on their own when healthy, so the healthy count can move between checks; no key is lost.` : ''}${vm.dropped ? ` Healthy count is ${vm.dropped} lower than the last check — those keys are temporarily parked and the count rises again when they return.` : ''}`;
    const keyText = !vm.ready
      ? 'verifying key counts… (no total until every part is verified · যাচাই হচ্ছে)'
      : `yours ${vm.own} + admin ${vm.admin}${vm.vaultInPlan && vm.vaultHealthy !== null ? ` + vault healthy ${vm.vaultHealthy}` : ''}${vm.total !== null ? ` = total ${vm.total}` : ''}${splitText}.${vaultNote}`;
    const orderText = info && info.vaultInPlan ? '(your Gemini/Azure → vault Gemini/Azure → admin)' : '(your Gemini/Azure → admin)';
    const est = estimateSpokenDuration(vis(), stripName);
    vp.innerHTML = `<div class="card col"><h3>🎙 AI voice — Gemini + Azure Bangla (ভয়েস)</h3>
      <div class="small" style="padding:8px;border-radius:8px;background:${hasKey ? '#e7f7ec' : '#fdecec'}">${hasKey ? `✓ Voice source: ${keyText} Each character speaks in its own voice (Nabanita/Pradeep/Tanishaa/Bashkar on Azure). When a key/provider runs out of quota it switches to the next key/source ${orderText}; more keys means faster voicing. (প্রতিটা চরিত্র নিজের কণ্ঠে বলবে।)` : '✗ No voice key found. Add a Gemini key (free from Google AI Studio) or an Azure Speech key + region on the <a href="/api">API Settings</a> page. Vault voice also works on Pro/included plans. Or add your own recorded voice below. (কোনো voice key নেই।)'}</div>
      <div class="row"><label style="flex:1">Narrator voice (ন্যারেটরের কণ্ঠ)<select class="nv"><optgroup label="Male (পুরুষ)">${opt(VOICES.male, P.settings.narratorVoice)}</optgroup><optgroup label="Female (নারী)">${opt(VOICES.female, P.settings.narratorVoice)}</optgroup></select></label><button class="sec small" data-a="hearN" style="align-self:flex-end">▶ Listen (শুনুন)</button></div>
      <label>Narration style (ন্যারেশনের ধরন)<input class="ns" value="${U.esc(P.settings.narratorStyle)}" placeholder="Example: শান্ত গল্পকথক, আবেগী"></label>
      <div class="small muted">Character voices are picked per character in step 3. Delivery follows each line's emotion (আবেগ).</div>
      <div class="small" style="padding:8px;border-radius:8px;background:var(--sf-soft,#f1f5f9)">⏱ Estimated length before voicing: <b>~${fmt(est.seconds)}</b> (${est.lines} lines, ${est.chars} characters) — once the real voice exists, the timeline fits that length.</div>
      <div class="row"><button data-a="genVoice" ${hasKey && voiceState !== 'running' ? '' : 'disabled'}>🎙 Voice all lines (সব লাইনের ভয়েস) (${done}/${need.length})</button><button class="sec" data-a="stopVoice" ${voiceStopVisible(voiceState) ? '' : 'hidden disabled'}>Stop (থামান)</button></div>
      <div class="progress"><div class="vbar"></div></div><div class="small muted vlog">Once voiced, each scene's timing fits the voice length automatically.</div></div>
    <div class="card col"><h3>🎤 Add your own voice (নিজের ভয়েস)</h3><input type="file" accept="audio/*" class="vIn"><div class="small muted">A recorded voice for the whole story (MP3/WAV). Add an SRT and scenes land at the right times.</div>
      <input type="file" accept=".srt,.vtt,.txt" class="sIn"><textarea class="srtTxt" rows="3" placeholder="Paste SRT… (SRT পেস্ট করুন)"></textarea><label class="chk"><input type="checkbox" class="autoD" checked> Auto-direct (character/background/light from the text · অটো-ডিরেক্ট)</label><button class="sec" data-a="loadSrt">Build scenes from SRT (দৃশ্য বানান)</button></div>
    <div class="card col"><h3>🎵 Background music (মিউজিক)</h3><input type="file" accept="audio/*" class="mIn"><label>Volume (ভলিউম) <input type="range" class="mVol" min="0" max="0.6" step="0.01" value="${P.settings.musicVol}"></label><button class="sec small" data-a="clrAudio">Remove all audio (অডিও সরান)</button></div>`;
    const Q = (s) => U.$(s, vp);
    Q('.nv').onchange = (e) => { P.settings.narratorVoice = e.target.value; }; Q('.ns').oninput = (e) => { P.settings.narratorStyle = e.target.value; };
    B('hearN').onclick = () => previewVoice(P.settings.narratorVoice, P.settings.narratorStyle, 'সেই দিনের কথা আমি আজও ভুলতে পারি নাই।');
    B('genVoice').onclick = async () => {
      if (voiceState === 'running') return; // re-render must not double-start
      const todo = need.filter((s) => !(clips.has(s.id) && clips.get(s.id).key === clipKey(s)));
      if (!todo.length) { voiceState = 'complete'; retimeAll(); voiceMode = 'ai'; renderVoice(); draw(); return; }
      aiAbort = { stop: false }; const me = aiAbort; const ctl = new AbortController(); me.ctl = ctl;
      voiceState = 'running';
      const stopBtn = B('stopVoice'); if (stopBtn) { stopBtn.hidden = !voiceStopVisible(voiceState); stopBtn.disabled = false; stopBtn.textContent = 'থামান'; }
      const genBtn = B('genVoice'); if (genBtn) genBtn.disabled = true;
      const bar = Q('.vbar'); const log = Q('.vlog'); const already = need.length - todo.length;
      const note = (msg) => { if (log) log.textContent = msg; };
      let result = null; let batchError = null;
      try {
        // A failed line never stops the batch: key switching + pacing
        // happen inside tts(); here we only count honestly.
        result = await runVoiceBatch(todo, (sc) => makeClip(sc, ctl.signal, note), {
          concurrency: 2,
          shouldStop: () => me.stop,
          onProgress: ({ done, failed, pending }) => {
            const processed = already + done + failed;
            if (bar) bar.style.width = `${Math.round((processed / Math.max(1, need.length)) * 100)}%`;
            note(`Voice done ${already + done}/${need.length} · failed ${failed} · left ${pending}`);
          },
        });
      } catch (err) { batchError = err; }
      // Terminal state first, then re-render: the থামান button is
      // hidden on complete/error/cancelled alike (voiceStopVisible).
      const doneTotal = need.filter((s) => clips.has(s.id) && clips.get(s.id).key === clipKey(s)).length;
      voiceState = me.stop ? 'cancelled' : (batchError || (result && (result.noKey || result.failed)) ? 'error' : 'complete');
      voiceMode = clips.size ? 'ai' : voiceMode; retimeAll(); vaultKeyInfoAt = 0; refreshAll(); renderVoice();
      if (batchError) st.textContent = `Problem: ${batchError.message}`;
      if (result.noKey) st.textContent = '✗ No voice key — add a Gemini or Azure Speech key on the API Settings (/api) page (vault voice also works on Pro/included plans).';
      else if (doneTotal >= need.length) st.textContent = `✓ All voices done (${doneTotal}/${need.length}) — timeline fitted to the voice (${fmt(total())}).`;
      else if (me.stop) st.textContent = `⏸ Stopped — voice ${doneTotal}/${need.length} done. Press the button again and only the rest will run.`;
      else st.textContent = `⚠ Voice ${doneTotal}/${need.length} done, ${result.failed} failed — the rest did not stop; everything was tried. Press again and only failed/remaining lines retry (they succeed when quota returns or a new key is added).`;
      aiAbort = null;
    };
    B('stopVoice').onclick = () => {
      if (voiceState !== 'running' || !aiAbort) return;
      aiAbort.stop = true; if (aiAbort.ctl) aiAbort.ctl.abort();
      const stopBtn = B('stopVoice'); if (stopBtn) { stopBtn.disabled = true; stopBtn.textContent = 'Stopping… (থামানো হচ্ছে)'; }
    };
    Q('.vIn').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; st.textContent = 'Reading voice…'; try { voice = await U.decodeAudio(f); env = envelope(voice); voiceMode = 'upload'; st.textContent = `✓ ${f.name} — ${fmt(voice.duration)}. Now add the SRT.`; draw(); } catch (err) { st.textContent = `Could not read the voice: ${err.message}`; } };
    Q('.sIn').onchange = async (e) => { const f = e.target.files[0]; if (f) Q('.srtTxt').value = await f.text(); };
    Q('.mIn').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { music = await U.decodeAudio(f); st.textContent = `Music: ${f.name}`; } catch (err) { st.textContent = err.message; } };
    Q('.mVol').oninput = (e) => { P.settings.musicVol = +e.target.value; };
    B('clrAudio').onclick = () => { voice = null; music = null; env = null; clips.clear(); voiceMode = 'none'; retimeAll(); refreshAll(); renderVoice(); };
    B('loadSrt').onclick = () => { const txt = Q('.srtTxt').value.replace(/\r/g, ''); const list = []; txt.split(/\n\s*\n/).forEach((b) => { const lines = b.split('\n').filter((l) => l.trim() && !/^WEBVTT/.test(l)); const ti = lines.findIndex((l) => l.includes('-->')); if (ti < 0) return; const [a, z] = lines[ti].split('-->'); const s = baseScene({ start: parseTime(a), end: parseTime(z), text: lines.slice(ti + 1).join(' ').replace(/<[^>]+>/g, '').trim() }); applyInfoTag(s); list.push(s); }); if (!list.length) { st.textContent = 'No lines found in the SRT.'; return; } list.sort((x, y) => x.start - y.start); for (let i = 0; i < list.length - 1; i += 1) if (list[i + 1].start - list[i].end < 0.6) list[i].end = list[i + 1].start; P.scenes = list; clips.clear(); if (Q('.autoD').checked) list.forEach((s, i) => { if (s.type === 'story') autoDirect(i); }); selScene = 0; t = 0; refreshAll(); st.textContent = `✓ ${list.length} scenes — on the voice timing.`; };
  }
  const parseTime = (s) => { const m = s.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); if (!m) return 0; return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 10 ** m[4].length; };

  // ═══════════ ⑤ SCENES ═══════════
  const sp = U.$('[data-p="scenes"]', root);
  function renderScenes() {
    const sc = vis()[selScene]; const n = vis().length;
    if (sc && !sc.chat) sc.chat = { kind: 'group', title: '', members: '', messages: [] };
    const summary = sceneSummary(vis(), P.chars, POSE_BN, TYPES);
    const est = estimateSpokenDuration(vis(), stripName);
    sp.innerHTML = `<div class="card col"><div class="row" style="align-items:center"><h3 style="flex:1">🎬 Scene (দৃশ্য) ${n ? selScene + 1 : 0} / ${n}</h3><button class="sec small" data-a="prevS">◀</button><button class="sec small" data-a="nextS">▶</button></div>
      <div class="row" style="flex-wrap:wrap;gap:4px"><button class="sec small" data-a="addS">+ New (নতুন)</button><button class="sec small" data-a="dupS">⧉ Copy (কপি)</button><button class="sec small" data-a="upS">↑</button><button class="sec small" data-a="downS">↓</button><button class="sec small" data-a="delS">✕</button><button class="sec small" data-a="auto1">🪄 Auto-arrange (অটো সাজাও)</button></div>
      <div class="small muted">⏱ Estimated length ~${fmt(est.seconds)} (${est.lines} lines) · the list below shows scene + speaker + pose per line — click to open that scene.</div>
      <div class="sceneSummary" style="max-height:210px;overflow-y:auto;display:flex;flex-direction:column;gap:3px">${summary.map((r) => `<button class="${r.index === selScene ? '' : 'sec'} small" data-sum="${r.index}" title="${U.esc(r.text.slice(0, 160))}" style="text-align:left;white-space:normal;line-height:1.4;padding:5px 8px">${U.esc(r.label)}${r.text ? `<br><span style="opacity:.85">${U.esc(r.text.slice(0, 90))}</span>` : ''}</button>`).join('') || '<div class="small muted">No scenes. (কোনো দৃশ্য নেই।)</div>'}</div></div>
    ${sc ? `<div class="card col sed">
      <div class="row"><label style="flex:1">Type (ধরন)<select data-s="type">${opt(Object.keys(TYPES), sc.type, TYPES)}</select></label><label>Time (সময়)<input type="number" step="0.1" data-s="dur" value="${(sc.end - sc.start).toFixed(1)}" style="width:70px" title="seconds (সেকেন্ড)"></label></div>
      <label>${sc.type === 'title' ? 'Title (টাইটেল)' : sc.type === 'outro' ? 'Text (optional · লেখা)' : 'Dialogue / narration (ডায়লগ)'}<textarea data-s="text" rows="3">${U.esc(sc.text)}</textarea></label>
      ${sc.type !== 'outro' ? `<div class="row"><label style="flex:1">${sc.type === 'title' ? 'Subtitle / hook (সাবটাইটেল)' : 'Speaking emotion — for AI voice (আবেগ)'}<input data-s="emotion" value="${U.esc(sc.emotion || '')}" placeholder="Example: দুঃখী, ধীরে"></label></div>` : ''}
      ${sc.type === 'story' || sc.type === 'info' || sc.type === 'chat' ? `<div class="row" style="flex-wrap:wrap;gap:4px"><button class="sec small" data-a="regen">🎙 Voice this line (এই লাইনের ভয়েস)</button><button class="sec small" data-imp="আরও আবেগী ও নাটকীয় করো">✨ More emotional (আরও আবেগী)</button><button class="sec small" data-imp="ছোট ও শক্তিশালী করো">✨ Shorter (ছোট করো)</button><button class="sec small" data-imp="মজার করো">✨ Funnier (মজার)</button></div>` : ''}
      ${sc.type === 'story' || sc.type === 'chat' ? `<div class="row"><label style="flex:1">Who speaks (কে বলছে)<select data-s="speaker"><option value="">— Narrator (ন্যারেটর) —</option>${P.chars.map((c) => `<option value="${c.id}" ${c.id === sc.speaker ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select></label><label style="flex:1">Background (ব্যাকগ্রাউন্ড)<select data-s="bg">${opt(Object.keys(BGS), sc.bg, BGS)}</select></label></div>
      <div class="row"><label style="flex:1">Light (আলো)<select data-s="light">${opt(Object.keys(LIGHTS), sc.light, LIGHTS)}</select></label><label style="flex:1">Camera (ক্যামেরা)<select data-s="cam">${opt(Object.keys(CAMS), sc.cam, CAMS)}</select></label></div>
      <div class="row"><label style="flex:1">Ambience (পরিবেশ)<select data-s="particles"><option value="auto" ${sc.particles === 'auto' ? 'selected' : ''}>Auto (অটো)</option>${opt(Object.keys(PARTICLES), sc.particles, PARTICLES)}</select></label>${sc.type === 'story' ? `<label style="flex:1">Framing (ফ্রেমিং)<select data-s="frame">${opt(['auto', 'waist', 'full'], sc.frame || 'auto', { auto: 'Auto (by model · অটো)', waist: 'Waist-up (কোমর থেকে)', full: 'Full body, wide (পুরো শরীর)' })}</select></label>` : ''}</div>` : ''}
      ${sc.type === 'chat' ? `<div class="row"><label style="flex:1">Chat type (চ্যাটের ধরন)<select data-c="kind">${opt(['group', 'single'], sc.chat.kind, { group: 'Group chat (গ্রুপ চ্যাট)', single: 'Single chat (একক চ্যাট)' })}</select></label><label style="flex:1">Name / group name (নাম)<input data-c="title" value="${U.esc(sc.chat.title || '')}" placeholder="Example: আব্বার খরচ"></label><label style="flex:1">Members / status (সদস্য)<input data-c="members" value="${U.esc(sc.chat.members || '')}" placeholder="৪ জন সদস্য / অনলাইন (members / online)"></label></div>
      <label>Messages (বার্তা) <span class="small muted">(one per line: name: message — your own as "আমি:")</span><textarea data-c="messages" rows="5">${U.esc((sc.chat.messages || []).map((m) => `${m.name}: ${m.text}`).join('\n'))}</textarea></label>` : ''}
      ${sc.type === 'info' ? `<div class="row"><label style="flex:1">Heading (শিরোনাম)<input data-i="title" value="${U.esc(sc.info.title)}"></label><label>Layout (লেআউট)<select data-i="layout">${opt(Object.keys(LAYOUTS), sc.info.layout, LAYOUTS)}</select></label></div><label>Lines (লাইন) <span class="small muted">(icon|text or text|value — icons: ${ICONS.join(', ')})</span><textarea data-i="lines" rows="5">${U.esc(sc.info.lines)}</textarea></label>` : ''}
      <div class="row"><label style="flex:1">Transition (ট্রানজিশন)<select data-s="trans">${opt(Object.keys(TRANS), sc.trans, TRANS)}</select></label><label style="flex:1">Sound (সাউন্ড)<select data-s="sfx">${opt(Object.keys(SFX), sc.sfx, SFX)}</select></label></div></div>
    ${sc.type === 'story' || sc.type === 'chat' ? `<div class="card col"><h3>👥 Who is in this scene (এই দৃশ্যে কারা)</h3>${P.chars.map((c) => { const k = sc.cast.find((q) => q.cid === c.id); return `<div class="card" style="margin:0;padding:8px" data-cc="${c.id}"><div class="row" style="align-items:center;gap:8px"><img src="${avatar(c, 32, 42)}" style="width:32px;height:42px" alt=""><label class="chk" style="flex:1"><input type="checkbox" data-k="in" ${k ? 'checked' : ''}> <b>${U.esc(c.name)}</b></label>${k ? `<select data-k="dir" title="Which way the face points (মুখ কোন দিকে)"><option value="1" ${k.dir === 1 ? 'selected' : ''}>→</option><option value="-1" ${k.dir === -1 ? 'selected' : ''}>←</option></select>` : ''}</div>
        ${k ? `<div class="row" style="margin-top:4px"><label style="flex:1">Position (অবস্থান)<input type="range" data-k="x" min="0.05" max="0.95" step="0.01" value="${k.x}"></label></div><div class="row"><label style="flex:1">Face (মুখ)<select data-k="expr">${opt(EXPR, k.expr, EXPR_BN)}</select></label><label style="flex:1">Pose (ভঙ্গি)<select data-k="pose">${opt(POSES, k.pose, POSE_BN)}</select></label><label style="flex:1">Enter/exit (ঢোকা/বের)<select data-k="enter">${opt(['none', 'left', 'right', 'exitL', 'exitR'], k.enter, { none: '—', left: 'Enter from left (বাম থেকে)', right: 'Enter from right (ডান থেকে)', exitL: 'Exit left (বামে বের)', exitR: 'Exit right (ডানে বের)' })}</select></label></div>` : ''}</div>`; }).join('')}
      <button class="sec small" data-a="relayout">↔ Space evenly (সমান দূরত্বে সাজান)</button></div>` : ''}` : '<div class="card small muted">কোনো দৃশ্য নেই।</div>'}`;
    const go = (i) => { selScene = clamp(i, 0, n - 1); const s2 = vis()[selScene]; t = s2 ? s2.start + Math.min(0.9, Math.max(0.1, s2.end - s2.start) * 0.4) : 0; renderScenes(); draw(); };
    U.$$('[data-sum]', sp).forEach((b) => { b.onclick = () => go(+b.dataset.sum); });
    U.$('[data-a="prevS"]', sp).onclick = () => go(selScene - 1); U.$('[data-a="nextS"]', sp).onclick = () => go(selScene + 1);
    U.$('[data-a="addS"]', sp).onclick = () => { const prev = vis()[selScene]; const ns = prev ? { ...JSON.parse(JSON.stringify(prev)), id: sid(), text: '', type: prev.type === 'title' || prev.type === 'outro' ? 'story' : prev.type } : baseScene({}); vis().splice(selScene + 1, 0, baseScene(ns)); retimeAll(); go(selScene + 1); };
    U.$('[data-a="dupS"]', sp).onclick = () => { if (!sc) return; const d = JSON.parse(JSON.stringify(sc)); d.id = sid(); vis().splice(selScene + 1, 0, d); retimeAll(); go(selScene + 1); };
    U.$('[data-a="delS"]', sp).onclick = () => { if (!sc) return; vis().splice(selScene, 1); clips.delete(sc.id); retimeAll(); go(selScene); };
    const move = (d) => { const j = selScene + d; if (!sc || j < 0 || j >= n) return; const arr = vis(); [arr[selScene], arr[j]] = [arr[j], arr[selScene]]; retimeAll(); go(j); };
    U.$('[data-a="upS"]', sp).onclick = () => move(-1); U.$('[data-a="downS"]', sp).onclick = () => move(1);
    U.$('[data-a="auto1"]', sp).onclick = () => { if (!sc || sc.type !== 'story') return; autoDirect(selScene); renderScenes(); draw(); };
    if (!sc) return;
    const rg = U.$('[data-a="regen"]', sp); if (rg) rg.onclick = async () => { rg.disabled = true; st.textContent = 'Generating voice… (ভয়েস হচ্ছে)'; try { await makeClip(sc); voiceMode = 'ai'; retimeAll(); refreshAll(); st.textContent = '✓ This line is voiced'; } catch (err) { st.textContent = err.message === 'NO_KEY' ? 'A Gemini/Azure voice key is needed (API Settings; vault voice also works on Pro/included plans).' : `Problem: ${err.message}`; } rg.disabled = false; };
    U.$$('[data-imp]', sp).forEach((b) => { b.onclick = async () => { b.disabled = true; st.textContent = 'AI is improving the line…'; try { sc.text = await aiImproveLine(stripName(sc.text), b.dataset.imp, P.story.lang); clips.delete(sc.id); renderScenes(); draw(); st.textContent = '✓ Line changed (voice it again)'; } catch (err) { st.textContent = `Problem: ${err.message}`; } b.disabled = false; }; });
    const sed = U.$('.sed', sp);
    sed.addEventListener('input', (e) => { const k = e.target.dataset.s; const ik = e.target.dataset.i; const ck = e.target.dataset.c; if (k === 'dur') { const d = Math.max(0.5, +e.target.value || 1); sc.end = sc.start + d; retimeFrom(selScene); draw(); return; } if (k) { sc[k] = e.target.value; draw(); } if (ik) { sc.info[ik] = e.target.value; draw(); } if (ck) { if (!sc.chat) sc.chat = { kind: 'group', title: '', members: '', messages: [] }; if (ck === 'messages') sc.chat.messages = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const mm = x.match(/^([^:：]{1,24})[:：]\s*(.*)$/); return mm ? { name: mm[1].trim(), text: mm[2].trim(), mine: mm[1].trim() === 'আমি' } : { name: 'আমি', text: x, mine: true }; }); else sc.chat[ck] = e.target.value; draw(); } });
    sed.addEventListener('change', (e) => { const k = e.target.dataset.s; if (k === 'type' || k === 'speaker') { if (k === 'speaker' && sc.speaker && !sc.cast.some((q) => q.cid === sc.speaker)) { sc.cast.push({ cid: sc.speaker, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }); relayout(sc); } renderScenes(); draw(); } if (k === 'text') drawTimeline(); });
    U.$$('[data-cc]', sp).forEach((row) => { const cid = row.dataset.cc; row.addEventListener('input', (e) => { const kk = e.target.dataset.k; if (!kk) return; if (kk === 'in') { if (e.target.checked) sc.cast.push({ cid, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }); else sc.cast = sc.cast.filter((q) => q.cid !== cid); relayout(sc); renderScenes(); draw(); return; } const k = sc.cast.find((q) => q.cid === cid); if (!k) return; k[kk] = kk === 'x' || kk === 'dir' ? +e.target.value : e.target.value; draw(); }); });
    const rl = U.$('[data-a="relayout"]', sp); if (rl) rl.onclick = () => { relayout(sc); renderScenes(); draw(); };
  }
  function retimeFrom(i) { const sc = vis(); for (let k = i + 1; k < sc.length; k += 1) { const len = sc[k].end - sc[k].start; sc[k].start = sc[k - 1].end; sc[k].end = sc[k].start + len; } }
  function relayout(sc) { const xs = layoutX(sc.cast.length); sc.cast.sort((a, b) => a.x - b.x).forEach((k, i) => { k.x = xs[i]; k.dir = xs[i] <= 0.5 ? 1 : -1; if (sc.cast.length === 1) k.dir = 1; }); }
  function autoDirect(i) {
    const sc = vis()[i]; const prev = vis().slice(0, i).reverse().find((s) => s.type === 'story'); const txt = String(sc.text || '');
    const m = txt.match(/^\s*([^:：\n]{1,24})[:：]/); let spk = ''; if (m) { const nm = m[1].trim(); let ch = P.chars.find((c) => c.name === nm); if (!ch && nm.length <= 14) { const pre = Object.keys(PRESETS).find((k) => nm.includes(k)); ch = newChar({ ...(pre ? PRESETS[pre] : {}), name: nm, voice: VOICES.male[P.chars.length % 15] }); P.chars.push(ch); } if (ch) { spk = ch.id; sc.text = txt.replace(/^\s*[^:：\n]{1,24}[:：]\s*/, ''); } }
    sc.speaker = P.model === 'village' ? '' : spk; const found = (list) => { const hit = list.find(([re]) => re.test(txt)); return hit ? hit[1] : null; };
    sc.bg = found(KEY_BG) || (prev ? prev.bg : sc.bg || 'yard'); sc.light = found(KEY_LIGHT) || (prev && prev.bg === sc.bg ? prev.light : P.model === 'horror' ? 'night' : 'day'); sc.sfx = found(KEY_SFX) || 'none';
    let cast = prev && prev.bg === sc.bg ? prev.cast.map((k) => ({ ...k, expr: 'neutral', pose: 'idle', enter: 'none' })) : [];
    if (spk && !cast.some((k) => k.cid === spk)) cast.push({ cid: spk, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' });
    if (!cast.length && P.chars[0]) cast = [{ cid: P.chars[0].id, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }];
    if (cast.length > 3) cast = cast.filter((k) => k.cid === spk).concat(cast.filter((k) => k.cid !== spk)).slice(0, 3);
    sc.cast = cast; relayout(sc); const ex = found(KEY_EXPR);
    cast.forEach((k) => { if (k.cid === spk || cast.length === 1) { if (ex) k.expr = ex; if (/!/.test(txt) && !ex) k.expr = 'surprised'; if (/সালাম/.test(txt)) k.pose = 'wave'; if (/দেখ|ওই যে|ঐ যে/.test(txt)) k.pose = 'point'; if (/ফোন/.test(txt)) k.pose = 'phone'; if (/আল্লাহ|দোয়া|মাফ/.test(txt)) k.pose = 'pray'; if (ex === 'cry') k.pose = 'cry'; } else if (ex === 'cry' || ex === 'sad') k.expr = 'sad'; });
    sc.cam = sc.light === 'horror' && /হঠাৎ|চিৎকার/.test(txt) ? 'shake' : 'auto'; sc.trans = P.model === 'village' ? 'cut' : prev && prev.bg !== sc.bg ? 'fade' : 'cut';
  }

  // ═══════════ ⑥ EXPORT ═══════════
  const ep = U.$('[data-p="export"]', root);
  ep.innerHTML = `<div class="card col"><h3>📐 Format (ফরম্যাট)</h3><div class="row"><label>Aspect (অনুপাত)<select data-x="aspect"><option value="16:9">16:9 (YouTube)</option><option value="9:16">9:16 (Shorts/Reels)</option><option value="1:1">1:1</option></select></label><label>Resolution (রেজোলিউশন)<select data-x="res"><option value="720">720p</option><option value="1080">1080p</option></select></label><label>FPS<select data-x="fps"><option>24</option><option>30</option><option>60</option></select></label></div>
      <div class="small muted">⚠ 60fps renders much slower (about twice the frames of 30fps) — fine for short videos; keep 24/30fps for long stories.</div>
      <div class="row"><label>File (ফাইল)<select data-x="format"><option value="mp4">MP4</option><option value="webm">WebM</option></select></label><label>Quality (কোয়ালিটি)<select data-x="quality"><option value="medium">Medium (small file · মাঝারি)</option><option value="high">Good (ভালো)</option></select></label></div></div>
    <div class="card col"><h3>💬 Captions & brand (ক্যাপশন ও ব্র্যান্ড)</h3><label>Show dialogue (ডায়লগ দেখানো)<select data-x="subs">${opt(Object.keys(SUBS), P.settings.subs, SUBS)}</select></label><label>Size (সাইজ)<input type="range" data-x="subSize" min="0.7" max="1.5" step="0.05" value="1"></label>
      <div class="row"><label style="flex:1">Watermark (ওয়াটারমার্ক)<input data-x="watermark" value="${U.esc(P.settings.watermark)}"></label><label style="flex:1">Channel name — end screen (চ্যানেলের নাম)<input data-x="channel" value="${U.esc(P.settings.channel)}"></label></div>
      <div class="row"><label class="chk"><input type="checkbox" data-x="autoLook" ${P.settings.autoLook ? 'checked' : ''}> Others look at the speaker (বক্তার দিকে তাকাবে)</label><label class="chk"><input type="checkbox" data-x="gestures" ${P.settings.gestures ? 'checked' : ''}> Hands move while talking (হাত নড়বে)</label></div>
      <div class="row"><label>Episode number — Village Story (পর্ব নম্বর)<input type="number" data-x="episode" min="1" step="1" value="${P.settings.episode || 1}" style="width:80px"></label><label class="chk"><input type="checkbox" data-x="episodeBadge" ${P.settings.episodeBadge ? 'checked' : ''}> Show the red episode badge (পর্ব ব্যাজ)</label></div></div>
    <div class="card col"><h3>🎬 Export video (ভিডিও এক্সপোর্ট)</h3><div class="row"><label>From scene (দৃশ্য থেকে)<input type="number" data-x="from" min="1" value="1" style="width:70px"></label><label>To (পর্যন্ত)<input type="number" data-x="to" min="1" value="999" style="width:70px"></label></div>
      <div class="small muted">Exporting a long story in parts is faster. 720p / 24fps / Medium is fastest.</div>
      <div class="row"><button data-a="export">● Export video (এক্সপোর্ট)</button><button class="sec" data-a="cancel">Cancel (বাতিল)</button></div><div class="progress"><div class="ebar"></div></div><div class="small muted est"></div>
      <div class="exportDone" hidden style="padding:10px;border-radius:10px;background:#e7f7ec;color:#14532d"></div></div>
    <div class="card col"><h3>🖼 Thumbnail (থাম্বনেইল)</h3><label>Big text (বড় লেখা)<input class="thT" value=""></label><label>Small text (ছোট লেখা)<input class="thS" value=""></label><div class="small muted">Text you type stays — AI story/voice generation never overwrites it.</div><div class="row"><label>Colour (রং)<input type="color" class="thC" value="#ffd400"></label><button class="sec" data-a="thumb">Thumbnail PNG (1280×720)</button><button class="sec" data-a="thumb9">Hook thumbnail PNG (720×1280)</button><button class="sec" data-a="frame">This frame PNG (ফ্রেম)</button></div></div>
    <div class="card col"><h3>📄 Other (অন্যান্য)</h3><div class="row"><button class="sec small" data-a="srtOut">Download SRT (ডাউনলোড)</button><button class="sec small" data-a="scriptOut">Script (.txt · স্ক্রিপ্ট)</button></div></div>`;
  function syncExport() { const set = (k, v) => { const el = U.$(`[data-x="${k}"]`, ep); if (el) { if (el.type === 'checkbox') el.checked = !!v; else el.value = v; } }; set('watermark', P.settings.watermark || ''); set('channel', P.settings.channel || ''); set('subs', P.settings.subs || 'auto'); set('autoLook', P.settings.autoLook); set('gestures', P.settings.gestures); set('episode', P.settings.episode || 1); set('episodeBadge', P.settings.episodeBadge); if (!thumbDirty.title) U.$('.thT', ep).value = (P.story.thumb && P.story.thumb.title) || P.story.title || ''; if (!thumbDirty.sub) U.$('.thS', ep).value = (P.story.thumb && P.story.thumb.sub) || ''; }
  ep.addEventListener('input', (e) => { const k = e.target.dataset.x; if (e.target.classList.contains('thT')) { thumbDirty.title = true; if (!P.story.thumb) P.story.thumb = { title: '', sub: '' }; P.story.thumb.title = e.target.value; return; } if (e.target.classList.contains('thS')) { thumbDirty.sub = true; if (!P.story.thumb) P.story.thumb = { title: '', sub: '' }; P.story.thumb.sub = e.target.value; return; } if (k === 'aspect') { userSetFormat = true; P.aspect = e.target.value; const nb = $('.fmtNotice'); if (nb) nb.hidden = true; } if (['subs', 'watermark', 'channel'].includes(k)) P.settings[k] = e.target.value; if (k === 'subSize') P.settings.subSize = +e.target.value; if (k === 'autoLook' || k === 'gestures' || k === 'episodeBadge') P.settings[k] = e.target.checked; if (k === 'episode') P.settings.episode = Math.max(1, Math.round(+e.target.value) || 1); draw(); });
  const XV = () => Object.fromEntries(U.$$('[data-x]', ep).map((el) => [el.dataset.x, el.value]));
  const bar = U.$('.ebar', ep);
  async function mixAudio(a, b) { const sr = 44100; const len = Math.max(1, Math.round((b - a) * sr)); const oc = new OfflineAudioContext(2, len, sr); const mix = oc.createGain(); mix.connect(oc.destination); let any = voiceMode !== 'none'; scheduleVoice(oc, mix, a, 0); if (music) { const s = oc.createBufferSource(); s.buffer = music; s.loop = true; const g = oc.createGain(); const mv = P.settings.musicVol; g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(mv, 1.2); g.gain.setValueAtTime(mv, Math.max(1.2, b - a - 1.5)); g.gain.linearRampToValueAtTime(0, b - a); s.connect(g); g.connect(mix); s.start(0, a % music.duration); any = true; } vis().forEach((s) => { if (s.sfx && s.sfx !== 'none' && s.start >= a && s.start < b) { playSfx(oc, mix, s.sfx, s.start - a, Math.min(s.end, b) - s.start); any = true; } }); return any ? oc.startRendering() : null; }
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
    const v = XV(); const sc = vis(); if (!sc.length) return; const i0 = clamp((+v.from || 1) - 1, 0, sc.length - 1); const i1 = clamp((+v.to || sc.length) - 1, i0, sc.length - 1); const a = sc[i0].start; const b2 = sc[i1].end; const [W, H] = dims(+v.res); const fps = +v.fps;
    const cv = U.canvas(W, H); const cx = cv.getContext('2d'); e.target.disabled = true; abort = new AbortController(); playing = false; stopAudio(); const t1 = performance.now();
    try { st.textContent = 'Mixing audio… (অডিও মিক্স হচ্ছে)'; const audio = await mixAudio(a, b2); const r = await U.encodeVideo(cv, { fps, duration: b2 - a, format: v.format, quality: v.quality, audio, signal: abort.signal, draw: (tt) => frame(cx, W, H, a + tt), onProgress: (p) => { bar.style.width = `${p * 100}%`; const el = (performance.now() - t1) / 1000; U.$('.est', ep).textContent = p > 0.02 ? `${Math.round(p * 100)}% — about ${fmt((el / p) * (1 - p))} left` : 'Starting…'; } }); showExportDone(r.blob, exportFileName({ projectName: P.name, title: P.story.title, from: i0 + 1, to: i1 + 1, w: W, h: H, ext: r.ext }), `${W}×${H} · ${fps}fps · length ${fmt(b2 - a)} · scenes ${i0 + 1}–${i1 + 1}`); } catch (err) { st.textContent = err.message === 'Cancelled' ? 'Cancelled (বাতিল করা হয়েছে)' : `Problem: ${err.message}`; }
    e.target.disabled = false; bar.style.width = '0'; abort = null;
  };
  B('cancel').onclick = () => { if (abort) abort.abort(); };
  B('frame').onclick = async () => { const [W, H] = dims(+XV().res); const c = U.canvas(W, H); frame(c.getContext('2d'), W, H, t); U.download(await U.canvasBlob(c), `frame_${W}x${H}.png`); };
  async function makeThumb(portrait) {
    const W = portrait ? 720 : 1280; const H = portrait ? 1280 : 720;
    const c = U.canvas(W, H); const x = c.getContext('2d'); const keep = { subs: P.settings.subs, wm: P.settings.watermark }; P.settings.subs = 'none'; P.settings.watermark = ''; const asp = U.$('[data-x="aspect"]', ep); const keepA = asp.value; asp.value = portrait ? '9:16' : '16:9';
    const cur = vis()[sceneAt(t)]; const si = cur && (cur.type === 'story' || cur.type === 'chat') ? t : (vis().find((sc) => sc.type === 'story') || { start: 0 }).start + 1;
    frame(x, W, H, si); P.settings.subs = keep.subs; P.settings.watermark = keep.wm; asp.value = keepA;
    const g = x.createLinearGradient(0, 0, 0, H * (portrait ? 0.34 : 0.45)); g.addColorStop(0, 'rgba(0,0,0,.78)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H * (portrait ? 0.34 : 0.45));
    const T = U.$('.thT', ep).value; const Sx = U.$('.thS', ep).value; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const fill = P.model === 'horror' ? '#ff2b2b' : U.$('.thC', ep).value;
    if (portrait) {
      // 9:16 hook thumbnail: big wrapped hook text under the পর্ব badge
      let fs = 104; x.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`;
      let lines = wrap(x, T, W * 0.9);
      while ((lines.length > 3 || Math.max(...lines.map((l) => x.measureText(l).width)) > W * 0.92) && fs > 48) { fs -= 4; x.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`; lines = wrap(x, T, W * 0.9); }
      lines.forEach((l, i) => { const y = 176 + i * fs * 1.12; x.lineWidth = fs * 0.16; x.strokeStyle = '#000'; x.strokeText(l, W / 2, y); x.fillStyle = fill; x.fillText(l, W / 2, y); });
      if (P.model === 'village' && P.settings.episodeBadge) drawEpisodeBadge(x, W, H, 1);
    } else {
      let fs = 112; x.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`; while (x.measureText(T).width > W * 0.92 && fs > 50) { fs -= 4; x.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`; }
      x.lineWidth = fs * 0.16; x.strokeStyle = '#000'; x.strokeText(T, W / 2, 105); x.fillStyle = fill; x.fillText(T, W / 2, 105);
    }
    if (Sx && !(portrait && P.model === 'village' && P.settings.episodeBadge)) { x.font = `800 44px "${FONT}", sans-serif`; const tw = x.measureText(Sx).width + 40; x.fillStyle = '#d6202a'; x.beginPath(); x.roundRect(W - tw - 40, H - 100, tw, 62, 10); x.fill(); x.fillStyle = '#fff'; x.fillText(Sx, W - tw / 2 - 40, H - 68); }
    U.download(await U.canvasBlob(c), portrait ? 'hook_thumbnail_720x1280.png' : 'thumbnail_1280x720.png');
  }
  B('thumb').onclick = () => makeThumb(false);
  B('thumb9').onclick = () => makeThumb(true);
  const ts = (s) => { const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const sec = Math.floor(s % 60); const ms = Math.round((s % 1) * 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms).padStart(3, '0')}`; };
  const who = (s) => { const ch = charById(s.speaker); return ch ? `${ch.name}: ` : ''; };
  B('srtOut').onclick = () => U.text(vis().filter((s) => stripName(s.text)).map((s, i) => `${i + 1}\n${ts(s.start)} --> ${ts(s.end)}\n${stripName(s.text)}\n`).join('\n'), 'story.srt');
  B('scriptOut').onclick = () => U.text(`${P.story.title || ''}\n\n${vis().filter((s) => s.type === 'story' || s.type === 'info' || s.type === 'chat').map((s) => `${who(s)}${stripName(s.text)}`).join('\n')}`, 'story-script.txt');

  function refreshAll() { renderModel(); renderStory(); renderChars(); renderScenes(); syncExport(); draw(); }
  refreshAll();
  const ro = new ResizeObserver(() => draw()); ro.observe(pv.parentElement);
  return () => { playing = false; cancelAnimationFrame(raf); stopAudio(); ro.disconnect(); stObserver.disconnect(); errBar.remove(); if (lastExport && lastExport.url) URL.revokeObjectURL(lastExport.url); if (abort) abort.abort(); if (aiAbort) aiAbort.stop = true; };
}
