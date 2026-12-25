// Cartoon Story Maker — flat 2D talking-character story videos from a voice-over + SRT/script.
import { U } from './core';
import {
  WW, WH, GROUND, SKINS, HAIR, OUTFITS, BOTTOMS, EXPR, POSES, AGES, BGS, ICONS,
  newChar, DEMO_CHARS, drawChar, drawBg, drawLight, drawIcon, isOutdoor,
} from './cartoon_art';

const FONT = 'Hind Siliguri';
const LIGHTS = { day: 'দিন', evening: 'বিকেল / সন্ধ্যা', night: 'রাত', lantern: 'রাত + হারিকেনের আলো', horror: 'হরর (অন্ধকার + কুয়াশা)', flashback: 'ফ্ল্যাশব্যাক (সেপিয়া)' };
const CAMS = { auto: 'অটো', static: 'স্থির', zoomIn: 'ধীরে জুম ইন', zoomOut: 'জুম আউট', speaker: 'বক্তার ক্লোজআপ', panLR: 'প্যান →', panRL: 'প্যান ←', shake: 'ঝাঁকুনি (হরর)' };
const TRANS = { cut: 'কাট', fade: 'কালো ফেড', flash: 'সাদা ফ্ল্যাশ' };
const SFX = { none: '—', knock: 'দরজায় টোকা', thunder: 'বজ্রপাত', heartbeat: 'হার্টবিট', whoosh: 'হুশ', pop: 'পপ', ding: 'টুং', rain: 'বৃষ্টি (পুরো দৃশ্য)', wind: 'বাতাস (পুরো দৃশ্য)' };
const LAYOUTS = { icons: 'আইকন সারি', bullets: 'পয়েন্ট লিস্ট', counter: 'সংখ্যা গোনা', compare: 'তুলনা বার', table: 'হিসাব টেবিল' };
const EXPR_BN = { neutral: 'স্বাভাবিক', happy: 'হাসি', laugh: 'অট্টহাসি', sad: 'দুঃখ', cry: 'কান্না', angry: 'রাগ', surprised: 'অবাক', scared: 'ভয়', worried: 'চিন্তিত', thinking: 'ভাবনা', sleepy: 'ঘুম ঘুম', creepy: 'ভৌতিক হাসি' };
const POSE_BN = { idle: 'দাঁড়িয়ে', point: 'আঙুল দেখানো', wave: 'হাত নাড়া', think: 'চিন্তার ভঙ্গি', hips: 'কোমরে হাত', handsUp: 'দুই হাত উপরে', pray: 'দোয়া/মিনতি', phone: 'ফোনে কথা', arms: 'হাত ভাঁজ' };
const PRESETS = {
  'বাবা': { age: 'adult', hair: 'short', outfit: 'panjabi', top: '#f1ece0', bottom: 'lungi', bottomColor: '#3f6a8f', beard: 'mustache' },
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
};
const KEY_BG = [[/রান্না|চুলা|ভাত রান্ধ/, 'kitchen'], [/খাবার টেবিল|খাইতে বস|খেতে বস/, 'dining'], [/শোবার|বিছানা|ঘুম/, 'bedroom'], [/উঠান|উঠোন/, 'yard'], [/দোকান/, 'shop'], [/বাজার|হাট/, 'market'], [/স্কুল|ক্লাস|মাস্টার/, 'school'], [/হাসপাতাল|ডাক্তার|আইসিইউ/, 'hospital'], [/অফিস|বস /, 'office'], [/শহর|ঢাকা/, 'city'], [/রাস্তা|রিকশা/, 'road'], [/কবর|গোরস্থান|শ্মশান/, 'graveyard'], [/পুকুর|ঘাট/, 'pond'], [/ক্ষেত|মাঠ|নদী/, 'field'], [/ঘরে|ঘর|টিভি/, 'living']];
const KEY_LIGHT = [[/ভূত|জ্বিন|অশরীরী|নিশি|পেত্নী|ভয়ংকর/, 'horror'], [/হারিকেন|কুপি|লন্ঠন/, 'lantern'], [/রাত|রাইত|মাঝরাত/, 'night'], [/সন্ধ্যা|বিকাল|বিকেল/, 'evening'], [/ছোটবেলা|সেই দিন|মনে পড়|নব্বই/, 'flashback']];
const KEY_EXPR = [[/কান্দ|কাঁদ|চোখে পানি/, 'cry'], [/হাহা|হাসতে হাসতে/, 'laugh'], [/হাস|খুশি|আনন্দ/, 'happy'], [/রাগ|চিল্লা|ধমক/, 'angry'], [/ভয়|আতঙ্ক/, 'scared'], [/অবাক|কী!|কি!/, 'surprised'], [/চিন্তা|দুশ্চিন্তা/, 'worried'], [/দুঃখ|কষ্ট|মন খারাপ/, 'sad']];
const KEY_SFX = [[/দরজায়|টোকা|ঠক ঠক/, 'knock'], [/বজ্র|ঠাডা/, 'thunder'], [/বৃষ্টি/, 'rain'], [/বাতাস|ঝড়/, 'wind'], [/বুক ধড়ফড়|হৃদ/, 'heartbeat']];

const sid = () => `s${Math.random().toString(36).slice(2, 8)}`;
const fmt = (t) => { const m = Math.floor(t / 60); const s = t - m * 60; return `${m}:${s.toFixed(1).padStart(4, '0')}`; };
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const layoutX = (n) => ([[0.5], [0.36, 0.64], [0.26, 0.5, 0.74], [0.2, 0.4, 0.6, 0.8]][Math.min(n, 4) - 1] || [0.5]);

function demoProject() {
  const chars = DEMO_CHARS();
  const S = (o) => ({ id: sid(), text: '', speaker: '', cast: [], bg: 'yard', light: 'day', cam: 'auto', trans: 'cut', sfx: 'none', type: 'story', info: { title: '', layout: 'icons', lines: '' }, ...o });
  const cast = (ids, ex = {}) => ids.map((cid, i) => ({ cid, x: layoutX(ids.length)[i], expr: ex[cid] || 'neutral', pose: 'idle', dir: layoutX(ids.length)[i] < 0.5 ? 1 : -1, enter: 'none' }));
  return {
    chars,
    scenes: [
      S({ start: 0, end: 4, text: 'নব্বইয়ের দশকের কথা। আমাগো গ্রামে তখন একটাই টিভি আছিলো।', bg: 'yard', cast: cast(['rafi']), trans: 'fade' }),
      S({ start: 4, end: 8, text: 'আব্বা: পড়ালেখা শেষ কর, তারপর টিভি!', speaker: 'abba', bg: 'living', cast: cast(['abba', 'rafi'], { abba: 'angry', rafi: 'sad' }) }),
      S({ start: 8, end: 12, text: 'আম্মা: থাক, পোলাপান মানুষ, একটু দেখুক।', speaker: 'amma', bg: 'living', cast: cast(['abba', 'amma', 'rafi'], { amma: 'happy', rafi: 'happy' }) }),
      S({ start: 12, end: 16, text: 'সেই রাইতে হারিকেনের আলোয় পড়তে বসলাম, কিন্তু মন পইড়া আছিলো টিভির দিকে।', bg: 'hut', light: 'lantern', cast: cast(['rafi'], { rafi: 'worried' }), cam: 'zoomIn' }),
      S({ start: 16, end: 21, type: 'info', text: 'তখনকার একটা সাদাকালো টিভির দাম আছিলো অনেক।', info: { title: 'তখনকার হিসাব', layout: 'icons', lines: 'house|গ্রামে ১টা টিভি\nmoney|দাম ৬,০০০ টাকা\nperson|৪০ জন দর্শক\nclock|সপ্তাহে ১টা সিনেমা' } }),
      S({ start: 21, end: 25, text: 'মিতু: ভাইয়া, আইজ রাইতে সিনেমা আছে!', speaker: 'mitu', bg: 'yard', light: 'evening', cast: cast(['mitu', 'rafi'], { mitu: 'happy', rafi: 'surprised' }), trans: 'fade' }),
    ],
    settings: { subs: 'bubble', subSize: 1, watermark: '@yourpage', musicVol: 0.15 },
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
  if (name === 'rain' || name === 'wind') { const len = Math.max(0.5, dur); const s = ac.createBufferSource(); s.buffer = name === 'rain' ? whiteBuf(ac, len) : noiseBuf(ac, len); const f = ac.createBiquadFilter(); f.type = name === 'rain' ? 'highpass' : 'lowpass'; f.frequency.value = name === 'rain' ? 1800 : 500; const g = ac.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(name === 'rain' ? 0.12 : 0.35, when + 0.6); g.gain.setValueAtTime(name === 'rain' ? 0.12 : 0.35, when + Math.max(0.6, len - 0.6)); g.gain.linearRampToValueAtTime(0, when + len); s.connect(f); f.connect(g); g.connect(dest); s.start(when); s.stop(when + len); }
}

export function mount(root) {
  let P = demoProject(); let selChar = P.chars[0].id; let selScene = 0; let voice = null; let music = null; let env = null; let playing = false; let t = 0; let raf = 0; let liveAc = null; let t0 = 0; let abort = null;
  const bgCache = new Map();
  const vis = () => P.scenes;
  root.innerHTML = `<div class="split" style="grid-template-columns:380px minmax(0,1fr)"><div>
    <div class="card row" style="gap:6px;padding:8px">${[['chars', '🎭 চরিত্র'], ['scenes', '🎬 দৃশ্য'], ['import', '📥 ভয়েস / SRT'], ['export', '⬇ এক্সপোর্ট']].map(([k, n], i) => `<button class="${i ? 'sec' : ''} small" data-tab="${k}">${n}</button>`).join('')}</div>
    <div class="tabp" data-p="chars"></div><div class="tabp" data-p="scenes" hidden></div><div class="tabp" data-p="import" hidden></div><div class="tabp" data-p="export" hidden></div>
  </div><div style="position:sticky;top:70px">
    <div class="card" style="padding:10px"><canvas class="pv" style="width:100%;border-radius:12px;display:block;background:#111"></canvas>
      <div class="row" style="align-items:center;margin-top:8px"><button data-a="play">▶ চালান</button><input type="range" class="scrub" min="0" max="1000" value="0" style="flex:1"><span class="small tm" style="min-width:110px;text-align:right">0:00</span></div>
      <div class="tl" style="position:relative;height:46px;margin-top:8px;background:var(--sf-soft,#f1f5f9);border-radius:10px;overflow:hidden;cursor:pointer"></div>
      <div class="small muted st" style="margin-top:6px">ভয়েস-ওভার আর SRT দিন, অথবা নিচের উদাহরণ গল্পটা বদলে নিন।</div></div>
  </div></div>`;
  const $ = (s) => U.$(s, root); const st = $('.st'); const pv = $('.pv'); const pc = pv.getContext('2d');
  U.$$('[data-tab]', root).forEach((b) => { b.onclick = () => { U.$$('[data-tab]', root).forEach((x) => x.classList.toggle('sec', x !== b)); U.$$('.tabp', root).forEach((p) => { p.hidden = p.dataset.p !== b.dataset.tab; }); }; });
  // fonts
  (async () => { if (!document.getElementById('sfcs-font')) { const l = document.createElement('link'); l.id = 'sfcs-font'; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(FONT)}:wght@500;700&family=Baloo+Da+2:wght@700;800&display=swap`; document.head.append(l); } try { await Promise.race([document.fonts.load(`700 40px "${FONT}"`, 'অআ'), U.sleep(3000)]); } catch { /* offline */ } bgCache.clear(); draw(); })();

  const charById = (id) => P.chars.find((c) => c.id === id);
  const total = () => (vis().length ? Math.max(...vis().map((s) => s.end)) : 1);
  const sceneAt = (tt) => { const sc = vis(); for (let i = 0; i < sc.length; i += 1) if (tt < sc[i].end) return i; return sc.length - 1; };
  const aspect = () => ($('[data-x="aspect"]') ? $('[data-x="aspect"]').value : '16:9');
  const dims = (h) => { const a = aspect(); if (a === '9:16') return [h, Math.round((h * 16) / 9) & ~1]; if (a === '1:1') return [h, h]; return [Math.round((h * 16) / 9) & ~1, h]; };
  const bgImg = (id, night) => { const k = `${id}|${night}`; if (!bgCache.has(k)) { const c = U.canvas(WW, WH); drawBg(c.getContext('2d'), id, night); bgCache.set(k, c); } return bgCache.get(k); };

  // ── text helpers ──
  const stripName = (txt) => { const m = String(txt || '').match(/^\s*([^:：\n]{1,24})[:：]\s*(.*)$/s); if (m && P.chars.some((c) => c.name === m[1].trim())) return m[2]; return txt || ''; };
  const wrap = (c, txt, maxW) => { const words = String(txt).split(/\s+/).filter(Boolean); const lines = []; let line = ''; words.forEach((w) => { const tst = line ? `${line} ${w}` : w; if (c.measureText(tst).width > maxW && line) { lines.push(line); line = w; } else line = tst; }); if (line) lines.push(line); return lines; };
  const chunkAt = (txt, local, dur, c, maxW, maxLines) => { const lines = wrap(c, txt, maxW); if (lines.length <= maxLines) return lines; const pages = []; for (let i = 0; i < lines.length; i += maxLines) pages.push(lines.slice(i, i + maxLines)); const lens = pages.map((p) => p.join(' ').length); const sum = lens.reduce((a, b) => a + b, 0); let acc = 0; const f = clamp(local / dur, 0, 0.999) * sum; for (let i = 0; i < pages.length; i += 1) { acc += lens[i]; if (f < acc) return pages[i]; } return pages[pages.length - 1]; };

  // ── camera ──
  function camRect(sc, idx, local, dur, W, H, focus) {
    const A = W / H; let bw; let bh; if (A >= WW / WH) { bw = WW; bh = WW / A; } else { bh = WH; bw = WH * A; }
    let mode = sc.cam; if (mode === 'auto') mode = sc.cast.length <= 1 ? ['zoomIn', 'static', 'speaker'][idx % 3] : ['static', 'speaker', 'zoomIn', 'static', 'panLR'][idx % 5];
    const p = ease(clamp(local / Math.max(0.1, dur), 0, 1)); let z = 1; let cx = WW / 2; let cy = WH / 2;
    const fx = focus ? focus[0] : WW / 2; const fy = focus ? focus[1] : WH / 2;
    if (A < 1) cx = fx; // vertical: always follow
    if (mode === 'zoomIn') { z = 1 + 0.16 * p; cx = cx + (fx - cx) * p * 0.6; }
    if (mode === 'zoomOut') { z = 1.16 - 0.16 * p; cx = fx + (cx - fx) * p; }
    if (mode === 'speaker') { z = 1.32; cx = fx; cy = fy + 70; }
    if (mode === 'panLR' || mode === 'panRL') { z = 1.14; const span = WW - bw / z; const k = mode === 'panLR' ? p : 1 - p; cx = bw / z / 2 + span * k; }
    if (mode === 'shake') { z = 1.12 + (local < 0.6 ? 0.06 : 0); const amp = local < 0.8 ? 14 * (1 - local / 0.8) : 0; cx += Math.sin(local * 70) * amp; cy += Math.cos(local * 63) * amp; }
    const w = bw / z; const h = bh / z; cx = clamp(cx, w / 2, WW - w / 2); cy = clamp(A >= WW / WH ? Math.max(cy, GROUND + 30 - h * 0.55) : cy, h / 2, WH - h / 2);
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  // ── frame ──
  function frame(c, W, H, tt) {
    const sc0 = vis(); if (!sc0.length) { c.fillStyle = '#222'; c.fillRect(0, 0, W, H); return; }
    const idx = sceneAt(tt); const sc = sc0[idx]; const dur = Math.max(0.1, sc.end - sc.start); const local = clamp(tt - sc.start, 0, dur);
    const u = W >= H ? H / 900 : W / 720; const S = P.settings;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    if (sc.type === 'info') drawInfo(c, W, H, sc, local, u);
    else {
      const night = ['night', 'lantern', 'horror'].includes(sc.light);
      const talkAmt = (cid) => { if (sc.speaker !== cid) return 0; if (env) { const i = Math.floor(tt * 60); const a = env[i] || 0; const b = env[i + 1] || 0; return clamp((a + b) / 2, 0, 1); } const txt = stripName(sc.text); if (!txt) return 0; return Math.max(0, Math.sin(tt * 17) * 0.5 + Math.sin(tt * 7.3) * 0.35 + 0.15); };
      // positions first (for camera focus)
      const pos = sc.cast.map((k) => { let x = k.x * WW; let walk = null; const ent = k.enter || 'none'; if (ent !== 'none' && local < 1.6) { const p = ease(local / 1.6); const from = ent === 'left' ? -160 : WW + 160; x = from + (x - from) * p; walk = local * 1.6; } if (ent === 'exitL' || ent === 'exitR') { const ts = dur - 1.6; if (local > ts) { const p = ease((local - ts) / 1.6); const to = ent === 'exitL' ? -200 : WW + 200; x += (to - x) * p; walk = local * 1.6; } } return { k, x, walk, dir: walk != null ? (ent === 'left' || ent === 'exitR' ? 1 : -1) : k.dir || 1 }; });
      const spk = pos.find((q) => q.k.cid === sc.speaker); const focus = spk ? [spk.x, GROUND - 330] : pos.length ? [pos.reduce((a, q) => a + q.x, 0) / pos.length, GROUND - 300] : null;
      const cr = camRect(sc, idx, local, dur, W, H, focus); const sx = W / cr.w; const sy = H / cr.h;
      c.setTransform(sx, 0, 0, sy, -cr.x * sx, -cr.y * sy);
      c.drawImage(bgImg(sc.bg, night && isOutdoor(sc.bg)), 0, 0);
      const heads = {};
      pos.forEach((q) => { const ch = charById(q.k.cid); if (!ch) return; const seed = (ch.id.charCodeAt(1) || 3) * 0.37; const blink = ((tt + seed) % 3.6) < 0.13; const r = drawChar(c, ch, q.x, GROUND, 1.45, { expr: q.k.expr, pose: q.walk != null ? 'idle' : q.k.pose, talk: talkAmt(ch.id), blink, dir: q.dir, t: tt, walk: q.walk, nod: sc.speaker === ch.id }); heads[ch.id] = r; });
      c.setTransform(1, 0, 0, 1, 0, 0);
      const toScreen = (x, y) => [(x - cr.x) * sx, (y - cr.y) * sy];
      const glow = spk && heads[spk.k.cid] ? toScreen(heads[spk.k.cid].headX, heads[spk.k.cid].headY) : null;
      drawLight(c, W, H, sc.light, tt, glow);
      // subtitles / bubble
      const txt = stripName(sc.text).trim();
      if (txt && S.subs !== 'none') {
        const fs = 34 * u * (S.subSize || 1); c.font = `700 ${fs}px "${FONT}", sans-serif`; c.textBaseline = 'middle';
        const h = spk && heads[spk.k.cid];
        if (S.subs === 'bubble' && h) {
          const maxW = Math.min(W * 0.62, 560 * u); const lines = chunkAt(txt, local, dur, c, maxW, 3); const lw = Math.max(...lines.map((l) => c.measureText(l).width)); const pad = 18 * u; const bw = lw + pad * 2; const bh = lines.length * fs * 1.35 + pad * 1.4;
          const [hx, hy] = toScreen(h.headX, h.top); const bx = clamp(hx - bw / 2, 12 * u, W - bw - 12 * u); const by = clamp(hy - bh - 34 * u, 12 * u, H - bh - 12 * u);
          const pop = clamp(local / 0.18, 0, 1); c.save(); c.translate(bx + bw / 2, by + bh); c.scale(0.85 + pop * 0.15, 0.85 + pop * 0.15); c.translate(-(bx + bw / 2), -(by + bh)); c.globalAlpha = pop;
          c.fillStyle = '#fff'; c.strokeStyle = '#1b1410'; c.lineWidth = 3.5 * u; c.beginPath(); c.roundRect(bx, by, bw, bh, 18 * u); c.fill(); c.stroke();
          const tx = clamp(hx, bx + 24 * u, bx + bw - 24 * u); c.beginPath(); c.moveTo(tx - 12 * u, by + bh - 2); c.lineTo(clamp(hx, tx - 30 * u, tx + 30 * u), by + bh + 24 * u); c.lineTo(tx + 12 * u, by + bh - 2); c.fill(); c.stroke(); c.fillRect(tx - 10 * u, by + bh - 6 * u, 20 * u, 8 * u);
          c.fillStyle = '#1b1410'; c.textAlign = 'center'; lines.forEach((l, i) => c.fillText(l, bx + bw / 2, by + pad * 0.7 + fs * 0.68 + i * fs * 1.35)); c.restore();
        } else {
          const maxW = W * 0.86; const lines = chunkAt(txt, local, dur, c, maxW, 2); c.textAlign = 'center'; const base = H - (W < H ? H * 0.24 : 60 * u) - (lines.length - 1) * fs * 1.3;
          lines.forEach((l, i) => { const y = base + i * fs * 1.3; c.lineWidth = 7 * u; c.strokeStyle = 'rgba(0,0,0,.9)'; c.lineJoin = 'round'; c.strokeText(l, W / 2, y); c.fillStyle = spk ? '#ffe066' : '#ffffff'; c.fillText(l, W / 2, y); });
        }
      }
    }
    if (S.watermark) { c.font = `700 ${18 * u}px "${FONT}", sans-serif`; c.textAlign = 'right'; c.textBaseline = 'alphabetic'; const tw = c.measureText(S.watermark).width; c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.roundRect(W - tw - 34 * u, H - 44 * u, tw + 22 * u, 30 * u, 15 * u); c.fill(); c.fillStyle = '#fff'; c.fillText(S.watermark, W - 23 * u, H - 23 * u); }
    // transitions
    if (sc.trans !== 'cut' && local < 0.35) { c.fillStyle = sc.trans === 'flash' ? `rgba(255,255,255,${1 - local / 0.35})` : `rgba(0,0,0,${1 - local / 0.35})`; c.fillRect(0, 0, W, H); }
    const nx = sc0[idx + 1]; if (nx && nx.trans === 'fade' && dur - local < 0.3) { c.fillStyle = `rgba(0,0,0,${1 - (dur - local) / 0.3})`; c.fillRect(0, 0, W, H); }
  }

  function drawInfo(c, W, H, sc, local, u) {
    const g = c.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.7); g.addColorStop(0, '#5f8f86'); g.addColorStop(1, '#1f4a55'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = '#5a4630'; c.fillRect(0, H * 0.78, W, H * 0.22); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, H * 0.78, W, 6 * u);
    const inf = sc.info || {}; const lines = String(inf.lines || '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((l) => l[0]);
    const tp = ease(clamp(local / 0.4, 0, 1)); c.textAlign = 'center'; c.textBaseline = 'middle';
    if (inf.title) { c.font = `800 ${44 * u}px "${FONT}", sans-serif`; const tw = c.measureText(inf.title).width + 60 * u; c.save(); c.translate(W / 2, H * 0.14); c.scale(tp, tp); c.fillStyle = '#f08a6a'; c.strokeStyle = '#1b1410'; c.lineWidth = 4 * u; c.beginPath(); c.roundRect(-tw / 2, -36 * u, tw, 72 * u, 36 * u); c.fill(); c.stroke(); c.fillStyle = '#1b1410'; c.fillText(inf.title, 0, 3 * u); c.restore(); }
    const L = inf.layout || 'icons'; const st0 = 0.35; const gap = Math.min(0.55, Math.max(0.2, (Math.max(1, sc.end - sc.start) - 1.2) / Math.max(1, lines.length)));
    const appear = (i) => ease(clamp((local - st0 - i * gap) / 0.35, 0, 1));
    if (L === 'icons') { const n = lines.length; const perRow = W < H ? 2 : Math.min(n, 4); const rows = Math.ceil(n / perRow); const cellW = Math.min(W / (perRow + 0.4), 330 * u); lines.forEach((l, i) => { const r = Math.floor(i / perRow); const cIn = i % perRow; const rowN = Math.min(perRow, n - r * perRow); const x = W / 2 + (cIn - (rowN - 1) / 2) * cellW; const y = H * (rows > 1 ? 0.36 + r * 0.26 : 0.46); const a = appear(i); if (a <= 0) return; c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(0.6 + a * 0.4, 0.6 + a * 0.4); drawIcon(c, ICONS.includes(l[0]) ? l[0] : 'question', 0, 0, 120 * u); c.fillStyle = '#d23b3f'; c.beginPath(); c.arc(0, 92 * u, 20 * u, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.font = `800 ${22 * u}px "${FONT}", sans-serif`; c.fillText('০১২৩৪৫৬৭৮৯'[i + 1] || String(i + 1), 0, 93 * u); if (l[1]) { c.font = `700 ${28 * u}px "${FONT}", sans-serif`; c.lineWidth = 6 * u; c.strokeStyle = 'rgba(0,0,0,.55)'; c.strokeText(l[1], 0, 140 * u); c.fillStyle = '#fff'; c.fillText(l[1], 0, 140 * u); } c.restore(); }); }
    if (L === 'bullets' || L === 'table') { const top = H * 0.27; const rowH = Math.min(78 * u, (H * 0.48) / Math.max(1, lines.length)); const boxW = Math.min(W * 0.84, 980 * u); lines.forEach((l, i) => { const a = appear(i); if (a <= 0) return; const y = top + i * rowH; const isTotal = L === 'table' && i === lines.length - 1 && /মোট|total/i.test(l[0]); c.save(); c.globalAlpha = a; c.translate((1 - a) * -40 * u, 0); c.fillStyle = isTotal ? '#ffe066' : 'rgba(255,255,255,.92)'; c.strokeStyle = '#1b1410'; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(W / 2 - boxW / 2, y, boxW, rowH * 0.82, 14 * u); c.fill(); c.stroke(); c.fillStyle = '#1b1410'; c.font = `700 ${Math.min(32 * u, rowH * 0.42)}px "${FONT}", sans-serif`; c.textAlign = 'left'; if (L === 'bullets') { drawIcon(c, 'check', W / 2 - boxW / 2 + 36 * u, y + rowH * 0.41, rowH * 0.55); c.fillText(l[0], W / 2 - boxW / 2 + 72 * u, y + rowH * 0.43); } else { c.fillText(l[0], W / 2 - boxW / 2 + 24 * u, y + rowH * 0.43); c.textAlign = 'right'; c.fillText(l[1] || '', W / 2 + boxW / 2 - 24 * u, y + rowH * 0.43); } c.restore(); }); }
    if (L === 'counter') { const l = lines[0] || ['100000', '']; const target = parseFloat(String(l[0]).replace(/[^\d.]/g, '')) || 0; const p = ease(clamp((local - 0.4) / 1.6, 0, 1)); const v = Math.round(target * p).toLocaleString('bn-BD'); c.font = `800 ${120 * u}px "${FONT}", sans-serif`; c.lineWidth = 10 * u; c.strokeStyle = '#1b1410'; const txt = `${l[2] || ''}${v}`; c.strokeText(txt, W / 2, H * 0.45); c.fillStyle = '#ffe066'; c.fillText(txt, W / 2, H * 0.45); if (l[1]) { c.font = `700 ${40 * u}px "${FONT}", sans-serif`; c.fillStyle = '#fff'; c.fillText(l[1], W / 2, H * 0.62); } drawIcon(c, 'coin', W / 2 - Math.min(W * 0.36, 520 * u), H * 0.45, 110 * u); }
    if (L === 'compare') { const vals = lines.map((l) => parseFloat(String(l[1] || '0').replace(/[^\d.]/g, '')) || 0); const max = Math.max(1, ...vals); const n = lines.length; const bwid = Math.min(180 * u, (W * 0.7) / Math.max(1, n)); const baseY = H * 0.74; const maxH = H * 0.42; lines.forEach((l, i) => { const a = appear(i); const x = W / 2 + (i - (n - 1) / 2) * bwid * 1.5; const h = maxH * (vals[i] / max) * a; c.fillStyle = ['#ffd34d', '#7cc576', '#f08a6a', '#6fa8dc', '#c27bd8'][i % 5]; c.strokeStyle = '#1b1410'; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(x - bwid / 2, baseY - h, bwid, h, 10 * u); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.font = `800 ${30 * u}px "${FONT}", sans-serif`; if (a > 0.5) c.fillText(l[1] || '', x, baseY - h - 26 * u); c.font = `700 ${26 * u}px "${FONT}", sans-serif`; c.fillText(l[0], x, baseY + 34 * u); }); }
    // narration subtitle for info scenes
    const txt = String(sc.text || '').trim(); if (txt && P.settings.subs !== 'none') { const fs = 30 * u * (P.settings.subSize || 1); c.font = `700 ${fs}px "${FONT}", sans-serif`; const ls = chunkAt(txt, local, sc.end - sc.start, c, W * 0.86, 2); ls.forEach((l, i) => { const y = H * 0.89 + (i - (ls.length - 1) / 2) * fs * 1.25; c.lineWidth = 6 * u; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(l, W / 2, y); c.fillStyle = '#fff'; c.fillText(l, W / 2, y); }); }
  }

  // ── preview ──
  function sizePreview() { const [w, h] = dims(aspect() === '9:16' ? 360 : 540); if (pv.width !== w || pv.height !== h) { pv.width = w; pv.height = h; } pv.style.maxHeight = '70vh'; pv.style.width = aspect() === '16:9' ? '100%' : 'auto'; pv.style.margin = '0 auto'; }
  function draw() { sizePreview(); frame(pc, pv.width, pv.height, t); $('.tm').textContent = `${fmt(t)} / ${fmt(total())}`; $('.scrub').value = String(Math.round((t / total()) * 1000)); drawTimeline(); }
  function drawTimeline() { const tl = $('.tl'); const T = total(); tl.innerHTML = vis().map((s, i) => `<div data-si="${i}" title="${U.esc(stripName(s.text).slice(0, 80))}" style="position:absolute;top:4px;bottom:4px;left:${(s.start / T) * 100}%;width:calc(${((s.end - s.start) / T) * 100}% - 2px);background:${s.type === 'info' ? '#8fb9b0' : { horror: '#5b6470', night: '#5468a0', lantern: '#c08a3e', evening: '#e7a06a', flashback: '#b59a6a' }[s.light] || '#7cb7e0'};border-radius:6px;${i === selScene ? 'outline:3px solid #111;' : ''}font-size:10px;color:#fff;overflow:hidden;padding:2px 4px;white-space:nowrap">${i + 1}. ${U.esc(stripName(s.text).slice(0, 30))}</div>`).join('') + `<div style="position:absolute;top:0;bottom:0;width:2px;background:#e11d48;left:${(t / T) * 100}%"></div>`; }
  $('.tl').addEventListener('click', (e) => { const el = e.target.closest('[data-si]'); const T = total(); const r = $('.tl').getBoundingClientRect(); t = clamp(((e.clientX - r.left) / r.width) * T, 0, T); if (el) { selScene = +el.dataset.si; renderScenes(); } draw(); });
  $('.scrub').addEventListener('input', (e) => { t = (+e.target.value / 1000) * total(); const i = sceneAt(t); if (i !== selScene) { selScene = i; renderScenes(); } draw(); });
  function stopAudio() { if (liveAc) { liveAc.close(); liveAc = null; } }
  function startAudio() { stopAudio(); liveAc = new AudioContext(); const ac = liveAc; const mix = ac.createGain(); mix.connect(ac.destination); if (voice) { const s = ac.createBufferSource(); s.buffer = voice; s.connect(mix); s.start(0, Math.min(t, voice.duration)); } if (music) { const s = ac.createBufferSource(); s.buffer = music; s.loop = true; const g = ac.createGain(); g.gain.value = P.settings.musicVol; s.connect(g); g.connect(mix); s.start(0, t % music.duration); } vis().forEach((s) => { if (s.sfx && s.sfx !== 'none' && s.start >= t - 0.01) playSfx(ac, mix, s.sfx, ac.currentTime + (s.start - t), s.end - s.start); }); t0 = ac.currentTime - t; }
  const B = (a) => U.$(`[data-a="${a}"]`, root);
  B('play').onclick = () => { playing = !playing; B('play').textContent = playing ? '❚❚ থামান' : '▶ চালান'; if (playing) { if (t >= total() - 0.05) t = 0; startAudio(); const step = () => { if (!playing) return; t = liveAc ? liveAc.currentTime - t0 : t + 1 / 60; if (t >= total()) { t = total(); playing = false; B('play').textContent = '▶ চালান'; stopAudio(); } const i = sceneAt(t); if (i !== selScene) { selScene = i; renderScenes(); } draw(); raf = requestAnimationFrame(step); }; step(); } else { stopAudio(); cancelAnimationFrame(raf); } };

  // ── characters tab ──
  const cp = U.$('[data-p="chars"]', root);
  function avatar(ch, w = 64, h = 84, expr = 'neutral') { const c = U.canvas(w * 2, h * 2); const x = c.getContext('2d'); x.scale(2, 2); drawChar(x, ch, w / 2, h - 2, h / 360, { expr, pose: 'idle', t: 0 }); return c.toDataURL(); }
  const opt = (arr, v, labels) => arr.map((k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${labels ? labels[k] || k : k}</option>`).join('');
  function renderChars() {
    const ch = charById(selChar) || P.chars[0]; if (ch) selChar = ch.id;
    cp.innerHTML = `<div class="card col"><h3>🎭 চরিত্র (${P.chars.length})</h3>
      <div class="row" style="flex-wrap:wrap;gap:6px">${P.chars.map((c) => `<button class="${c.id === selChar ? '' : 'sec'}" data-ch="${c.id}" style="padding:4px;display:flex;flex-direction:column;align-items:center;width:78px"><img src="${avatar(c)}" style="width:64px;height:84px"><span class="small" style="max-width:70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${U.esc(c.name)}</span></button>`).join('')}</div>
      <div class="small muted">প্রিসেট থেকে নতুন চরিত্র:</div><div class="row" style="flex-wrap:wrap;gap:4px">${Object.keys(PRESETS).map((k) => `<button class="sec small" data-pre="${k}">+ ${k}</button>`).join('')}</div></div>
    ${ch ? `<div class="card col ced"><h3>✏ ${U.esc(ch.name)}</h3>
      <div class="row" style="align-items:flex-start;gap:10px"><canvas class="bigav" width="300" height="420" style="width:150px;height:210px;background:#f3efe6;border-radius:12px"></canvas>
      <div class="col" style="flex:1;gap:6px"><label>নাম<input data-f="name" value="${U.esc(ch.name)}"></label><label>বয়স<select data-f="age">${opt(AGES, ch.age, { child: 'শিশু', teen: 'কিশোর', adult: 'প্রাপ্তবয়স্ক', old: 'বৃদ্ধ' })}</select></label><label class="chk"><input type="checkbox" data-f="female" ${ch.female ? 'checked' : ''}> নারী</label><label>এক্সপ্রেশন দেখুন<select class="tryE">${opt(EXPR, 'neutral', EXPR_BN)}</select></label></div></div>
      <div class="small muted">গায়ের রং</div><div class="row" style="gap:4px">${SKINS.map((s) => `<button data-skin="${s}" style="width:30px;height:30px;padding:0;border-radius:50%;background:${s};border:${s === ch.skin ? '3px solid #111' : '1px solid #999'}"></button>`).join('')}<input type="color" data-f="skin" value="${ch.skin}"></div>
      <div class="row"><label style="flex:1">চুল<select data-f="hair">${opt(HAIR, ch.hair, { short: 'ছোট', side: 'সিঁথি', curly: 'কোঁকড়া', spiky: 'খাড়া', bald: 'টাক', long: 'লম্বা', bun: 'খোঁপা', braid: 'বেণী', hijab: 'হিজাব', ghost: 'ভূতের খোলা চুল' })}</select></label><label>রং<input type="color" data-f="hairColor" value="${ch.hairColor}"></label></div>
      <div class="row"><label style="flex:1">পোশাক<select data-f="outfit">${opt(OUTFITS, ch.outfit, { shirt: 'শার্ট', tshirt: 'টি-শার্ট', panjabi: 'পাঞ্জাবি', vest: 'স্যান্ডো গেঞ্জি', suit: 'স্যুট', sari: 'শাড়ি', kameez: 'সালোয়ার-কামিজ', burka: 'বোরকা', frock: 'ফ্রক', school: 'স্কুল ড্রেস' })}</select></label><label>রং<input type="color" data-f="top" value="${ch.top}"></label></div>
      <div class="row"><label style="flex:1">নিচে<select data-f="bottom">${opt(BOTTOMS, ch.bottom, { lungi: 'লুঙ্গি', pants: 'প্যান্ট', shorts: 'হাফপ্যান্ট', pajama: 'পায়জামা' })}</select></label><label>রং<input type="color" data-f="bottomColor" value="${ch.bottomColor}"></label></div>
      <div class="row"><label style="flex:1">দাড়ি-গোঁফ<select data-f="beard">${opt(['none', 'mustache', 'beard', 'white'], ch.beard, { none: 'নেই', mustache: 'গোঁফ', beard: 'দাড়ি', white: 'সাদা দাড়ি' })}</select></label><label style="flex:1">গামছা<select data-f="gamcha">${opt(['none', 'head', 'shoulder'], ch.gamcha, { none: 'নেই', head: 'মাথায়', shoulder: 'কাঁধে' })}</select></label></div>
      <div class="row"><label class="chk"><input type="checkbox" data-f="glasses" ${ch.glasses ? 'checked' : ''}> চশমা</label><label class="chk"><input type="checkbox" data-f="bindi" ${ch.bindi ? 'checked' : ''}> টিপ</label><label class="chk"><input type="checkbox" data-f="ghost" ${ch.ghost ? 'checked' : ''}> ভূত (ফ্যাকাশে)</label></div>
      <div class="row"><button class="sec small" data-a="dupChar">⧉ কপি</button><button class="sec small" data-a="libSave">💾 লাইব্রেরিতে রাখুন</button><button class="sec small" data-a="libLoad">📂 লাইব্রেরি থেকে</button><button class="sec small" data-a="delChar">✕ মুছুন</button></div></div>` : ''}`;
    const big = U.$('.bigav', cp); const paintBig = () => { if (!big || !ch) return; const x = big.getContext('2d'); x.clearRect(0, 0, 300, 420); drawChar(x, ch, 150, 405, 1.12, { expr: U.$('.tryE', cp).value, pose: 'idle', t: performance.now() / 1000 }); }; paintBig();
    U.$$('[data-ch]', cp).forEach((b) => { b.onclick = () => { selChar = b.dataset.ch; renderChars(); }; });
    U.$$('[data-pre]', cp).forEach((b) => { b.onclick = () => { const c2 = newChar({ ...PRESETS[b.dataset.pre], name: b.dataset.pre }); P.chars.push(c2); selChar = c2.id; renderChars(); renderScenes(); }; });
    U.$$('[data-skin]', cp).forEach((b) => { b.onclick = () => { ch.skin = b.dataset.skin; renderChars(); draw(); }; });
    const ced = U.$('.ced', cp);
    if (ced) {
      ced.addEventListener('input', (e) => { const f = e.target.dataset.f; if (!f) { if (e.target.classList.contains('tryE')) paintBig(); return; } ch[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; paintBig(); draw(); });
      ced.addEventListener('change', (e) => { if (e.target.dataset.f) { renderChars(); renderScenes(); } });
      B('dupChar').onclick = () => { const c2 = { ...ch, id: newChar().id, name: `${ch.name} ২` }; P.chars.push(c2); selChar = c2.id; renderChars(); renderScenes(); };
      B('delChar').onclick = () => { if (P.chars.length <= 1) return; P.chars = P.chars.filter((c) => c.id !== ch.id); P.scenes.forEach((s) => { s.cast = s.cast.filter((k) => k.cid !== ch.id); if (s.speaker === ch.id) s.speaker = ''; }); selChar = P.chars[0].id; renderChars(); renderScenes(); draw(); };
      B('libSave').onclick = () => { let lib = []; try { lib = JSON.parse(localStorage.getItem('cartoonChars') || '[]'); } catch { lib = []; } lib = lib.filter((c) => c.name !== ch.name); lib.push(ch); try { localStorage.setItem('cartoonChars', JSON.stringify(lib.slice(-60))); U.toast('লাইব্রেরিতে রাখা হলো'); } catch { U.toast('Could not save'); } };
      B('libLoad').onclick = () => { let lib = []; try { lib = JSON.parse(localStorage.getItem('cartoonChars') || '[]'); } catch { lib = []; } if (!lib.length) { U.toast('লাইব্রেরি খালি'); return; } const name = prompt(`কোন চরিত্র? (${lib.map((c) => c.name).join(', ')})`, lib[lib.length - 1].name); const f = lib.find((c) => c.name === name); if (!f) return; const c2 = { ...f, id: newChar().id }; P.chars.push(c2); selChar = c2.id; renderChars(); renderScenes(); };
    }
  }

  // ── scenes tab ──
  const sp = U.$('[data-p="scenes"]', root);
  function renderScenes() {
    const sc = vis()[selScene]; const n = vis().length;
    sp.innerHTML = `<div class="card col"><div class="row" style="align-items:center"><h3 style="flex:1">🎬 দৃশ্য ${n ? selScene + 1 : 0} / ${n}</h3><button class="sec small" data-a="prevS">◀</button><button class="sec small" data-a="nextS">▶</button></div>
      <div class="row" style="flex-wrap:wrap;gap:4px"><button class="sec small" data-a="addS">+ নতুন দৃশ্য</button><button class="sec small" data-a="dupS">⧉ কপি</button><button class="sec small" data-a="upS">↑</button><button class="sec small" data-a="downS">↓</button><button class="sec small" data-a="delS">✕ মুছুন</button><button class="sec small" data-a="auto1">🪄 এই দৃশ্য অটো</button></div></div>
    ${sc ? `<div class="card col sed">
      <div class="row"><label>শুরু (s)<input type="number" step="0.1" data-s="start" value="${sc.start.toFixed(2)}" style="width:80px"></label><label>শেষ (s)<input type="number" step="0.1" data-s="end" value="${sc.end.toFixed(2)}" style="width:80px"></label><label style="flex:1">ধরন<select data-s="type"><option value="story" ${sc.type === 'story' ? 'selected' : ''}>গল্পের দৃশ্য</option><option value="info" ${sc.type === 'info' ? 'selected' : ''}>ইনফো / হিসাব স্ক্রিন</option></select></label></div>
      <label>লেখা / ডায়লগ <span class="small muted">("নাম: কথা" লিখলে ঐ চরিত্র কথা বলবে)</span><textarea data-s="text" rows="3">${U.esc(sc.text)}</textarea></label>
      ${sc.type === 'story' ? `<div class="row"><label style="flex:1">কে কথা বলছে<select data-s="speaker"><option value="">— ন্যারেটর —</option>${P.chars.map((c) => `<option value="${c.id}" ${c.id === sc.speaker ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select></label><label style="flex:1">ব্যাকগ্রাউন্ড<select data-s="bg">${opt(Object.keys(BGS), sc.bg, BGS)}</select></label></div>
      <div class="row"><label style="flex:1">আলো<select data-s="light">${opt(Object.keys(LIGHTS), sc.light, LIGHTS)}</select></label><label style="flex:1">ক্যামেরা<select data-s="cam">${opt(Object.keys(CAMS), sc.cam, CAMS)}</select></label></div>` : `<div class="row"><label style="flex:1">শিরোনাম<input data-i="title" value="${U.esc(sc.info.title)}"></label><label>লেআউট<select data-i="layout">${opt(Object.keys(LAYOUTS), sc.info.layout, LAYOUTS)}</select></label></div>
      <label>লাইন <span class="small muted">(প্রতি লাইনে: আইকন|লেখা — অথবা লেখা|মান। আইকন: ${ICONS.join(', ')})</span><textarea data-i="lines" rows="5">${U.esc(sc.info.lines)}</textarea></label>`}
      <div class="row"><label style="flex:1">ট্রানজিশন<select data-s="trans">${opt(Object.keys(TRANS), sc.trans, TRANS)}</select></label><label style="flex:1">সাউন্ড ইফেক্ট<select data-s="sfx">${opt(Object.keys(SFX), sc.sfx, SFX)}</select></label></div></div>
    ${sc.type === 'story' ? `<div class="card col"><h3>👥 এই দৃশ্যে কারা</h3>${P.chars.map((c) => { const k = sc.cast.find((q) => q.cid === c.id); return `<div class="card" style="margin:0;padding:8px" data-cc="${c.id}"><div class="row" style="align-items:center;gap:8px"><img src="${avatar(c, 32, 42)}" style="width:32px;height:42px"><label class="chk" style="flex:1"><input type="checkbox" data-k="in" ${k ? 'checked' : ''}> <b>${U.esc(c.name)}</b></label>${k ? `<select data-k="dir" title="মুখ কোন দিকে"><option value="1" ${k.dir === 1 ? 'selected' : ''}>→</option><option value="-1" ${k.dir === -1 ? 'selected' : ''}>←</option></select>` : ''}</div>
        ${k ? `<div class="row" style="margin-top:4px"><label style="flex:1">অবস্থান<input type="range" data-k="x" min="0.05" max="0.95" step="0.01" value="${k.x}"></label></div><div class="row"><label style="flex:1">মুখের ভাব<select data-k="expr">${opt(EXPR, k.expr, EXPR_BN)}</select></label><label style="flex:1">ভঙ্গি<select data-k="pose">${opt(POSES, k.pose, POSE_BN)}</select></label><label style="flex:1">ঢোকা/বের হওয়া<select data-k="enter">${opt(['none', 'left', 'right', 'exitL', 'exitR'], k.enter, { none: '—', left: 'বাম থেকে ঢুকবে', right: 'ডান থেকে ঢুকবে', exitL: 'বামে বের হবে', exitR: 'ডানে বের হবে' })}</select></label></div>` : ''}</div>`; }).join('')}
      <button class="sec small" data-a="relayout">↔ সমান দূরত্বে সাজান</button></div>` : ''}` : '<div class="card small muted">কোনো দৃশ্য নেই — "+ নতুন দৃশ্য" চাপুন অথবা SRT ইমপোর্ট করুন।</div>'}`;
    const mutate = (fn) => { fn(); draw(); };
    U.$('[data-a="prevS"]', sp).onclick = () => { selScene = Math.max(0, selScene - 1); t = vis()[selScene] ? vis()[selScene].start + 0.5 : 0; renderScenes(); draw(); };
    U.$('[data-a="nextS"]', sp).onclick = () => { selScene = Math.min(n - 1, selScene + 1); t = vis()[selScene] ? vis()[selScene].start + 0.5 : 0; renderScenes(); draw(); };
    U.$('[data-a="addS"]', sp).onclick = () => { const prev = vis()[selScene]; const start = prev ? prev.end : 0; const ns = { ...(prev ? JSON.parse(JSON.stringify(prev)) : { cast: [], bg: 'yard', light: 'day', cam: 'auto', trans: 'cut', sfx: 'none', type: 'story', info: { title: '', layout: 'icons', lines: '' }, speaker: '' }), id: sid(), start, end: start + 4, text: '' }; vis().splice(selScene + 1, 0, ns); retime(selScene + 1); selScene += prev ? 1 : 0; renderScenes(); draw(); };
    U.$('[data-a="dupS"]', sp).onclick = () => { if (!sc) return; const d = JSON.parse(JSON.stringify(sc)); d.id = sid(); const len = sc.end - sc.start; d.start = sc.end; d.end = sc.end + len; vis().splice(selScene + 1, 0, d); retime(selScene + 1); selScene += 1; renderScenes(); draw(); };
    U.$('[data-a="delS"]', sp).onclick = () => { if (!sc) return; vis().splice(selScene, 1); selScene = clamp(selScene, 0, vis().length - 1); renderScenes(); draw(); };
    const swap = (d) => { const j = selScene + d; if (!sc || j < 0 || j >= n) return; const a = vis()[selScene]; const b = vis()[j]; const keepA = [a.start, a.end]; const keepB = [b.start, b.end]; const tmpText = a.text; a.text = b.text; b.text = tmpText; [a.start, a.end] = keepA; [b.start, b.end] = keepB; const fields = ['speaker', 'cast', 'bg', 'light', 'cam', 'trans', 'sfx', 'type', 'info']; fields.forEach((f) => { const tmp = a[f]; a[f] = b[f]; b[f] = tmp; }); selScene = j; renderScenes(); draw(); };
    U.$('[data-a="upS"]', sp).onclick = () => swap(-1); U.$('[data-a="downS"]', sp).onclick = () => swap(1);
    U.$('[data-a="auto1"]', sp).onclick = () => { if (!sc) return; autoDirect(selScene); renderScenes(); draw(); };
    if (!sc) return;
    const sed = U.$('.sed', sp);
    sed.addEventListener('input', (e) => { const k = e.target.dataset.s; const ik = e.target.dataset.i; if (k) mutate(() => { sc[k] = k === 'start' || k === 'end' ? Math.max(0, +e.target.value) : e.target.value; if (k === 'end' && sc.end <= sc.start) sc.end = sc.start + 0.5; }); if (ik) mutate(() => { sc.info[ik] = e.target.value; }); });
    sed.addEventListener('change', (e) => { const k = e.target.dataset.s; if (k === 'type' || k === 'speaker') { if (k === 'speaker' && sc.speaker && !sc.cast.some((q) => q.cid === sc.speaker)) { sc.cast.push({ cid: sc.speaker, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }); relayout(sc); } renderScenes(); draw(); } if (k === 'start' || k === 'end') { vis().sort((a, b) => a.start - b.start); selScene = vis().indexOf(sc); renderScenes(); draw(); } });
    U.$$('[data-cc]', sp).forEach((row) => { const cid = row.dataset.cc; row.addEventListener('input', (e) => { const kk = e.target.dataset.k; if (!kk) return; if (kk === 'in') { if (e.target.checked) sc.cast.push({ cid, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }); else sc.cast = sc.cast.filter((q) => q.cid !== cid); relayout(sc); renderScenes(); draw(); return; } const k = sc.cast.find((q) => q.cid === cid); if (!k) return; k[kk] = kk === 'x' ? +e.target.value : kk === 'dir' ? +e.target.value : e.target.value; draw(); }); });
    const rl = U.$('[data-a="relayout"]', sp); if (rl) rl.onclick = () => { relayout(sc); renderScenes(); draw(); };
  }
  function relayout(sc) { const xs = layoutX(sc.cast.length); sc.cast.sort((a, b) => a.x - b.x).forEach((k, i) => { k.x = xs[i]; k.dir = xs[i] <= 0.5 ? 1 : -1; if (sc.cast.length === 1) k.dir = 1; }); }
  function retime(from) { const sc = vis(); for (let i = Math.max(1, from); i < sc.length; i += 1) { if (sc[i].start < sc[i - 1].end) { const len = sc[i].end - sc[i].start; sc[i].start = sc[i - 1].end; sc[i].end = sc[i].start + len; } } }

  // auto-direct one scene from its text
  function autoDirect(i) {
    const sc = vis()[i]; const prev = vis()[i - 1]; const txt = String(sc.text || '');
    const m = txt.match(/^\s*([^:：\n]{1,24})[:：]/); let spk = ''; if (m) { const nm = m[1].trim(); let ch = P.chars.find((c) => c.name === nm); if (!ch && nm.length <= 14) { const pre = Object.keys(PRESETS).find((k) => nm.includes(k)); ch = newChar({ ...(pre ? PRESETS[pre] : {}), name: nm }); P.chars.push(ch); } if (ch) spk = ch.id; }
    sc.type = 'story'; sc.speaker = spk;
    const found = (list) => { const hit = list.find(([re]) => re.test(txt)); return hit ? hit[1] : null; };
    sc.bg = found(KEY_BG) || (prev && prev.type === 'story' ? prev.bg : sc.bg || 'yard');
    sc.light = found(KEY_LIGHT) || (prev && prev.type === 'story' && prev.bg === sc.bg ? prev.light : 'day');
    sc.sfx = found(KEY_SFX) || 'none';
    let cast = prev && prev.type === 'story' && prev.bg === sc.bg ? prev.cast.map((k) => ({ ...k, expr: 'neutral', pose: 'idle', enter: 'none' })) : [];
    if (spk && !cast.some((k) => k.cid === spk)) cast.push({ cid: spk, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' });
    if (!cast.length) cast = [{ cid: P.chars[0].id, x: 0.5, expr: 'neutral', pose: 'idle', dir: 1, enter: 'none' }];
    if (cast.length > 3) cast = cast.filter((k) => k.cid === spk).concat(cast.filter((k) => k.cid !== spk)).slice(0, 3);
    sc.cast = cast; relayout(sc);
    const ex = found(KEY_EXPR); cast.forEach((k) => { if (k.cid === spk || cast.length === 1) { if (ex) k.expr = ex; if (/!/.test(txt) && !ex) k.expr = 'surprised'; if (/সালাম|আসসালামু/.test(txt)) k.pose = 'wave'; if (/দেখ|ওই যে|ঐ যে/.test(txt)) k.pose = 'point'; if (/ফোন/.test(txt)) k.pose = 'phone'; if (/আল্লাহ|দোয়া|মাফ/.test(txt)) k.pose = 'pray'; } else if (ex === 'cry' || ex === 'sad') k.expr = 'sad'; });
    if (sc.light === 'horror' && /হঠাৎ|চিৎকার|দেখি/.test(txt)) sc.cam = 'shake'; else sc.cam = 'auto';
    if (prev && prev.bg !== sc.bg) sc.trans = 'fade'; else sc.trans = 'cut';
  }

  // ── import tab ──
  const ip = U.$('[data-p="import"]', root);
  ip.innerHTML = `<div class="card col"><h3>🎙 ভয়েস-ওভার</h3><input type="file" accept="audio/*" class="vIn"><div class="small muted vInfo">MP3 / WAV / M4A — মুখ নাড়া (lip-sync) এই ভয়েস থেকে হবে।</div>
      <h3>🎵 ব্যাকগ্রাউন্ড মিউজিক</h3><input type="file" accept="audio/*" class="mIn"><label>মিউজিক ভলিউম <input type="range" class="mVol" min="0" max="0.6" step="0.01" value="${P.settings.musicVol}"></label><button class="sec small" data-a="clrAudio">অডিও সরান</button></div>
    <div class="card col"><h3>📄 SRT / সাবটাইটেল</h3><input type="file" accept=".srt,.vtt,.txt" class="sIn"><textarea class="srtTxt" rows="5" placeholder="1\n00:00:00,000 --> 00:00:03,500\nআব্বা: পড়ালেখা শেষ কর!\n\n2\n..."></textarea>
      <label class="chk"><input type="checkbox" class="autoD" checked> অটো-ডিরেক্ট (চরিত্র, ব্যাকগ্রাউন্ড, আলো, এক্সপ্রেশন লেখা দেখে বাছাই)</label><button data-a="loadSrt">SRT থেকে দৃশ্য বানান</button></div>
    <div class="card col"><h3>📝 শুধু স্ক্রিপ্ট (SRT না থাকলে)</h3><textarea class="scTxt" rows="6" placeholder="প্রতি লাইন = একটা দৃশ্য\nনব্বইয়ের দশকের কথা...\nআব্বা: পড়ালেখা শেষ কর!\nআম্মা: থাক, একটু দেখুক।\n[info] তখনকার হিসাব | money|দাম ৬০০০ টাকা ; person|৪০ জন দর্শক"></textarea>
      <div class="small muted">ভয়েস দেওয়া থাকলে পুরো ভয়েসের দৈর্ঘ্য লেখার পরিমাণ অনুযায়ী ভাগ হবে; না থাকলে পড়ার গতি ধরে সময় বসবে।</div><button class="sec" data-a="loadScript">স্ক্রিপ্ট থেকে দৃশ্য বানান</button><button class="sec small" data-a="autoAll">🪄 সব দৃশ্য আবার অটো-ডিরেক্ট</button></div>
    <div class="card col"><h3>💾 প্রজেক্ট</h3><div class="row"><button class="sec small" data-a="saveP">প্রজেক্ট সেভ (.json)</button><label class="sec small" style="cursor:pointer">প্রজেক্ট খুলুন<input type="file" accept=".json" class="pIn" hidden></label><button class="sec small" data-a="newP">খালি প্রজেক্ট</button><button class="sec small" data-a="demoP">উদাহরণ</button></div></div>`;
  const IQ = (s) => U.$(s, ip);
  IQ('.vIn').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; st.textContent = 'ভয়েস পড়া হচ্ছে…'; try { voice = await U.decodeAudio(f); env = envelope(voice); IQ('.vInfo').textContent = `✓ ${f.name} — ${fmt(voice.duration)}`; st.textContent = 'ভয়েস যোগ হয়েছে। এখন SRT বা স্ক্রিপ্ট দিন।'; draw(); } catch (err) { st.textContent = `ভয়েস পড়া যায়নি: ${err.message}`; } };
  IQ('.mIn').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { music = await U.decodeAudio(f); st.textContent = `মিউজিক: ${f.name}`; } catch (err) { st.textContent = err.message; } };
  IQ('.mVol').oninput = (e) => { P.settings.musicVol = +e.target.value; };
  U.$('[data-a="clrAudio"]', ip).onclick = () => { voice = null; music = null; env = null; IQ('.vInfo').textContent = 'অডিও সরানো হয়েছে'; };
  IQ('.sIn').onchange = async (e) => { const f = e.target.files[0]; if (f) IQ('.srtTxt').value = await f.text(); };
  const parseTime = (s) => { const m = s.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); if (!m) return 0; return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 10 ** m[4].length; };
  const baseScene = (o) => ({ id: sid(), speaker: '', cast: [], bg: 'yard', light: 'day', cam: 'auto', trans: 'cut', sfx: 'none', type: 'story', info: { title: '', layout: 'icons', lines: '' }, ...o });
  const applyInfoTag = (s) => { const m = s.text.match(/^\s*\[info\]\s*(.*)$/i); if (!m) return; const parts = m[1].split('|'); const title = parts.shift().trim(); const lines = parts.join('|').split(';').map((x) => x.trim()).filter(Boolean).join('\n'); s.type = 'info'; s.info = { title, layout: 'icons', lines }; s.text = ''; };
  function loadScenes(list) { P.scenes = list; selScene = 0; t = 0; if (IQ('.autoD').checked) list.forEach((s, i) => { if (s.type !== 'info') autoDirect(i); }); renderChars(); renderScenes(); draw(); st.textContent = `✓ ${list.length}টা দৃশ্য তৈরি হয়েছে — "দৃশ্য" ট্যাবে প্রতিটা ঠিক করে নিন।`; }
  U.$('[data-a="loadSrt"]', ip).onclick = () => { const txt = IQ('.srtTxt').value.replace(/\r/g, ''); const blocks = txt.split(/\n\s*\n/); const list = []; blocks.forEach((b) => { const lines = b.split('\n').filter((l) => l.trim() && !/^WEBVTT/.test(l)); const ti = lines.findIndex((l) => l.includes('-->')); if (ti < 0) return; const [a, z] = lines[ti].split('-->'); const text = lines.slice(ti + 1).join(' ').replace(/<[^>]+>/g, '').trim(); const s = baseScene({ start: parseTime(a), end: parseTime(z), text }); applyInfoTag(s); list.push(s); }); if (!list.length) { st.textContent = 'SRT-তে কোনো লাইন পাওয়া যায়নি।'; return; } list.sort((x, y) => x.start - y.start); for (let i = 0; i < list.length - 1; i += 1) if (list[i + 1].start - list[i].end < 0.6) list[i].end = list[i + 1].start; loadScenes(list); };
  U.$('[data-a="loadScript"]', ip).onclick = () => { const lines = IQ('.scTxt').value.split('\n').map((l) => l.trim()).filter(Boolean); if (!lines.length) return; const weights = lines.map((l) => Math.max(18, l.length)); const sum = weights.reduce((a, b) => a + b, 0); const totalDur = voice ? voice.duration : sum * 0.085; let acc = 0; const list = lines.map((l, i) => { const d = (weights[i] / sum) * totalDur; const s = baseScene({ start: acc, end: acc + Math.max(1.2, d), text: l }); acc += Math.max(1.2, d); applyInfoTag(s); return s; }); loadScenes(list); };
  U.$('[data-a="autoAll"]', ip).onclick = () => { vis().forEach((s, i) => { if (s.type !== 'info') autoDirect(i); }); renderChars(); renderScenes(); draw(); st.textContent = 'সব দৃশ্য অটো-ডিরেক্ট হয়েছে।'; };
  U.$('[data-a="saveP"]', ip).onclick = () => U.text(JSON.stringify({ version: 1, ...P }, null, 1), 'cartoon-story.json', 'application/json');
  IQ('.pIn').onchange = async (e) => { try { const j = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(j.chars) || !Array.isArray(j.scenes)) throw new Error('এটা এই টুলের প্রজেক্ট না'); P = { chars: j.chars, scenes: j.scenes, settings: { ...P.settings, ...(j.settings || {}) } }; selChar = P.chars[0] && P.chars[0].id; selScene = 0; t = 0; renderChars(); renderScenes(); syncExport(); draw(); } catch (err) { st.textContent = err.message; } };
  U.$('[data-a="newP"]', ip).onclick = () => { P = { chars: [newChar({ name: 'ন্যারেটর', hair: 'side' })], scenes: [baseScene({ start: 0, end: 4, text: '' })], settings: P.settings }; selChar = P.chars[0].id; selScene = 0; t = 0; renderChars(); renderScenes(); draw(); };
  U.$('[data-a="demoP"]', ip).onclick = () => { P = demoProject(); selChar = P.chars[0].id; selScene = 0; t = 0; renderChars(); renderScenes(); syncExport(); draw(); };

  // ── export tab ──
  const ep = U.$('[data-p="export"]', root);
  ep.innerHTML = `<div class="card col"><h3>📐 ফরম্যাট</h3><div class="row"><label>অনুপাত<select data-x="aspect"><option value="16:9">16:9 (YouTube)</option><option value="9:16">9:16 (Shorts/Reels)</option><option value="1:1">1:1</option></select></label><label>রেজোলিউশন<select data-x="res"><option value="720">720p</option><option value="1080">1080p</option></select></label><label>FPS<select data-x="fps"><option>24</option><option>30</option></select></label></div>
      <div class="row"><label>ফাইল<select data-x="format"><option value="mp4">MP4</option><option value="webm">WebM</option></select></label><label>কোয়ালিটি<select data-x="quality"><option value="medium">মাঝারি (ছোট ফাইল)</option><option value="high">ভালো</option></select></label></div></div>
    <div class="card col"><h3>💬 সাবটাইটেল ও ব্র্যান্ড</h3><div class="row"><label style="flex:1">ডায়লগ দেখানো<select data-x="subs"><option value="bubble">স্পিচ বাবল (ন্যারেশন নিচে)</option><option value="bottom">সব নিচে সাবটাইটেল</option><option value="none">কিছু না</option></select></label><label>সাইজ<input type="range" data-x="subSize" min="0.7" max="1.5" step="0.05" value="1"></label></div><label>ওয়াটারমার্ক<input data-x="watermark" value="${U.esc(P.settings.watermark)}"></label></div>
    <div class="card col"><h3>🎬 ভিডিও এক্সপোর্ট</h3><div class="row"><label>দৃশ্য থেকে<input type="number" data-x="from" min="1" value="1" style="width:70px"></label><label>পর্যন্ত<input type="number" data-x="to" min="1" value="999" style="width:70px"></label></div>
      <div class="small muted">লম্বা গল্প (২০–৩০ মিনিট) কয়েক ভাগে এক্সপোর্ট করলে দ্রুত হয় ও মেমরি কম লাগে। 720p / 24fps / মাঝারি সবচেয়ে দ্রুত।</div>
      <div class="row"><button data-a="export">● ভিডিও এক্সপোর্ট</button><button class="sec" data-a="cancel">বাতিল</button></div><div class="progress"><div></div></div><div class="small muted est"></div></div>
    <div class="card col"><h3>🖼 থাম্বনেইল</h3><label>বড় লেখা<input class="thT" value="জানালার ওপাশের টিভি"></label><label>ছোট লেখা<input class="thS" value="পুরা গল্প"></label><div class="row"><label>রং<input type="color" class="thC" value="#ffd400"></label><button class="sec" data-a="thumb">থাম্বনেইল PNG (1280×720)</button><button class="sec" data-a="frame">এই ফ্রেম PNG</button></div></div>
    <div class="card col"><h3>📄 অন্যান্য</h3><button class="sec small" data-a="srtOut">দৃশ্যগুলো SRT হিসেবে ডাউনলোড</button></div>`;
  function syncExport() { const w = U.$('[data-x="watermark"]', ep); if (w) w.value = P.settings.watermark || ''; const s = U.$('[data-x="subs"]', ep); if (s) s.value = P.settings.subs || 'bubble'; }
  syncExport();
  ep.addEventListener('input', (e) => { const k = e.target.dataset.x; if (k === 'subs' || k === 'watermark') P.settings[k] = e.target.value; if (k === 'subSize') P.settings.subSize = +e.target.value; draw(); });
  const XV = () => Object.fromEntries(U.$$('[data-x]', ep).map((el) => [el.dataset.x, el.value]));
  const bar = U.$('.progress div', ep);
  async function mixAudio(a, b) { const sr = 44100; const len = Math.max(1, Math.round((b - a) * sr)); const oc = new OfflineAudioContext(2, len, sr); const mix = oc.createGain(); mix.connect(oc.destination); let any = false; if (voice) { const s = oc.createBufferSource(); s.buffer = voice; s.connect(mix); s.start(0, Math.min(a, voice.duration)); any = true; } if (music) { const s = oc.createBufferSource(); s.buffer = music; s.loop = true; const g = oc.createGain(); const mv = P.settings.musicVol; g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(mv, 1.2); g.gain.setValueAtTime(mv, Math.max(1.2, b - a - 1.5)); g.gain.linearRampToValueAtTime(0, b - a); s.connect(g); g.connect(mix); s.start(0, a % music.duration); any = true; } vis().forEach((s) => { if (s.sfx && s.sfx !== 'none' && s.start >= a && s.start < b) { playSfx(oc, mix, s.sfx, s.start - a, Math.min(s.end, b) - s.start); any = true; } }); return any ? oc.startRendering() : null; }
  U.$('[data-a="export"]', ep).onclick = async (e) => {
    const v = XV(); const sc = vis(); if (!sc.length) return; const i0 = clamp((+v.from || 1) - 1, 0, sc.length - 1); const i1 = clamp((+v.to || sc.length) - 1, i0, sc.length - 1); const a = sc[i0].start; const b = sc[i1].end; const [W, H] = dims(+v.res); const fps = +v.fps;
    const cv = U.canvas(W, H); const cx = cv.getContext('2d'); e.target.disabled = true; abort = new AbortController(); playing = false; stopAudio(); const t1 = performance.now();
    try { st.textContent = 'অডিও মিক্স হচ্ছে…'; const audio = await mixAudio(a, b); const r = await U.encodeVideo(cv, { fps, duration: b - a, format: v.format, quality: v.quality, audio, signal: abort.signal, draw: (tt) => frame(cx, W, H, a + tt), onProgress: (p) => { bar.style.width = `${p * 100}%`; const el = (performance.now() - t1) / 1000; U.$('.est', ep).textContent = p > 0.02 ? `${Math.round(p * 100)}% — বাকি আনুমানিক ${fmt((el / p) * (1 - p))}` : 'শুরু হচ্ছে…'; } }); U.download(r.blob, `cartoon_story_${i0 + 1}-${i1 + 1}_${W}x${H}.${r.ext}`); st.textContent = `✓ ভিডিও তৈরি (${(r.blob.size / 1048576).toFixed(1)} MB)`; } catch (err) { st.textContent = err.message === 'Cancelled' ? 'বাতিল করা হয়েছে' : `সমস্যা: ${err.message}`; }
    e.target.disabled = false; bar.style.width = '0'; abort = null;
  };
  U.$('[data-a="cancel"]', ep).onclick = () => { if (abort) abort.abort(); };
  U.$('[data-a="frame"]', ep).onclick = async () => { const [W, H] = dims(+XV().res); const c = U.canvas(W, H); frame(c.getContext('2d'), W, H, t); U.download(await U.canvasBlob(c), `frame_${W}x${H}.png`); };
  U.$('[data-a="thumb"]', ep).onclick = async () => {
    const W = 1280; const H = 720; const c = U.canvas(W, H); const x = c.getContext('2d'); const keepSubs = P.settings.subs; const keepWm = P.settings.watermark; P.settings.subs = 'none'; P.settings.watermark = ''; const keepAsp = U.$('[data-x="aspect"]', ep).value; U.$('[data-x="aspect"]', ep).value = '16:9'; frame(x, W, H, t); P.settings.subs = keepSubs; P.settings.watermark = keepWm; U.$('[data-x="aspect"]', ep).value = keepAsp;
    const g = x.createLinearGradient(0, 0, 0, H * 0.45); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H * 0.45);
    const T = U.$('.thT', ep).value; const Sx = U.$('.thS', ep).value; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = 112; x.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`; while (x.measureText(T).width > W * 0.92 && fs > 50) { fs -= 4; x.font = `800 ${fs}px "Baloo Da 2", "${FONT}", sans-serif`; }
    x.lineJoin = 'round'; x.lineWidth = fs * 0.16; x.strokeStyle = '#000'; x.strokeText(T, W / 2, 105); x.fillStyle = U.$('.thC', ep).value; x.fillText(T, W / 2, 105);
    if (Sx) { x.font = `800 44px "${FONT}", sans-serif`; const tw = x.measureText(Sx).width + 40; x.fillStyle = '#d6202a'; x.beginPath(); x.roundRect(W - tw - 40, H - 100, tw, 62, 10); x.fill(); x.fillStyle = '#fff'; x.fillText(Sx, W - tw / 2 - 40, H - 68); }
    U.download(await U.canvasBlob(c), 'thumbnail_1280x720.png');
  };
  U.$('[data-a="srtOut"]', ep).onclick = () => { const ts = (s) => { const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const sec = Math.floor(s % 60); const ms = Math.round((s % 1) * 1000); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms).padStart(3, '0')}`; }; U.text(vis().map((s, i) => `${i + 1}\n${ts(s.start)} --> ${ts(s.end)}\n${s.text}\n`).join('\n'), 'story.srt'); };

  renderChars(); renderScenes(); draw();
  const ro = new ResizeObserver(() => draw()); ro.observe(pv.parentElement);
  return () => { playing = false; cancelAnimationFrame(raf); stopAudio(); ro.disconnect(); if (abort) abort.abort(); };
}
