// ───────────────────────────────────────────────────────────────────────────
// Video Maker FX engine — shared by ALL templates (19 Business Ad + the 22
// classic templates). One place decides:
//  • scene/element transitions (slide / zoom / wipe / pop / fade variants)
//  • kinetic-text emphasis (key-word scale-punch, highlight sweep, CTA pulse)
//  • synthesized SFX (whoosh / pop / ding / cash / sweep / tick) timed to
//    headline / badge / price / CTA entrances — WebAudio synth only, no
//    external audio files, nothing copied from any reference video.
//  • voice + music + SFX mix gains with ducking (voice stays clear, SFX
//    sits on top of ducked music instead of being buried under it).
// Everything here is a pure function of (template, time, duration, fields)
// so preview and export are frame- and sample-identical.
// ───────────────────────────────────────────────────────────────────────────

const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const pr = (t, a, b) => cl((t - a) / Math.max(1e-6, b - a));
const eo = (x) => 1 - (1 - x) ** 3;
const eb = (x) => { const c = 1.70158; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };

// ── transitions ────────────────────────────────────────────────────────────
export const TRANSITIONS = [
  { id: 'auto', label: 'Auto (template default)' },
  { id: 'none', label: 'None' },
  { id: 'slide-left', label: 'Slide ← from right' },
  { id: 'slide-right', label: 'Slide → from left' },
  { id: 'slide-up', label: 'Slide ↑ from bottom' },
  { id: 'slide-down', label: 'Slide ↓ from top' },
  { id: 'zoom', label: 'Zoom in' },
  { id: 'pop', label: 'Pop (overshoot)' },
  { id: 'wipe', label: 'Wipe reveal' },
  { id: 'fade', label: 'Fade' },
  { id: 'spin-pop', label: 'Spin + pop' },
];
export const TRANSITION_IDS = TRANSITIONS.map((x) => x.id);

// Per-template default when the picker is on Auto. Business Ad templates map
// from their headline animation; classic templates map by id/category so
// every one of the 41 templates gets a punchy-but-fitting entrance.
const AD_ANIM_TRANSITION = {
  'zoom-pop': 'pop', slide: 'slide-up', bounce: 'pop', spotlight: 'wipe',
};
const TEMPLATE_TRANSITION = {
  quote: 'fade', textStory: 'slide-up', facts: 'slide-left',
  countdown: 'pop', mythTruth: 'slide-right', quiz: 'zoom',
  thisOrThat: 'wipe', lyrics: 'fade', captions: 'none', podcast: 'zoom',
  product: 'pop', slideshow: 'fade', beforeAfter: 'wipe',
  testimonial: 'slide-up', announcement: 'zoom', stats: 'slide-up',
  logoReveal: 'zoom', youtube: 'pop', greeting: 'fade', news: 'slide-left',
  steps: 'slide-up', codeTyping: 'fade',
};
const CATEGORY_TRANSITION = {
  'Business Ad': 'pop', Social: 'slide-up', Music: 'fade',
  Marketing: 'pop', Branding: 'zoom', Education: 'slide-up',
};

export function defaultTransitionFor(tp = {}) {
  if (tp.transition && TRANSITION_IDS.includes(tp.transition)) return tp.transition;
  if (tp.anim && AD_ANIM_TRANSITION[tp.anim]) return AD_ANIM_TRANSITION[tp.anim];
  if (tp.id && TEMPLATE_TRANSITION[tp.id]) return TEMPLATE_TRANSITION[tp.id];
  if (tp.cat && CATEGORY_TRANSITION[tp.cat]) return CATEGORY_TRANSITION[tp.cat];
  return 'fade';
}

export function resolveTransition(pick, tp = {}) {
  if (!pick || pick === 'auto') return defaultTransitionFor(tp);
  return TRANSITION_IDS.includes(pick) ? pick : 'fade';
}

// Entrance runs over the first ~0.55 s (shorter on very short videos);
// exit is a gentle fade over the last 0.35 s so the CTA/end-card holds
// readable instead of flying away. Returns canvas-ready values:
// a (alpha), dx/dy (fraction of W/H), scale, rot (radians),
// wipe (0..1 reveal fraction, 1 = fully shown).
export function transitionState(kind, t, dur = 8) {
  const D = Math.max(0.5, dur || 8);
  const inDur = Math.min(0.55, D * 0.18);
  const p = pr(t, 0, inDur);
  const exit = D > 2 ? pr(t, D - 0.35, D) : 0;
  const base = { a: 1, dx: 0, dy: 0, scale: 1, rot: 0, wipe: 1, p };
  if (!kind || kind === 'none' || p >= 1) {
    return { ...base, a: 1 - 0.25 * exit };
  }
  const e = eo(p);
  const out = { ...base, a: (1 - 0.25 * exit) * cl(p * 2.2) };
  if (kind === 'fade') out.a = e * (1 - 0.25 * exit);
  else if (kind === 'slide-left') { out.dx = (1 - e) * 0.55; out.a = cl(p * 2.2); }
  else if (kind === 'slide-right') { out.dx = -(1 - e) * 0.55; out.a = cl(p * 2.2); }
  else if (kind === 'slide-up') { out.dy = (1 - e) * 0.4; out.a = cl(p * 2.2); }
  else if (kind === 'slide-down') { out.dy = -(1 - e) * 0.4; out.a = cl(p * 2.2); }
  else if (kind === 'zoom') { out.scale = 0.72 + 0.28 * e; }
  else if (kind === 'pop') { out.scale = Math.max(0.05, 0.55 + 0.45 * eb(p)); }
  else if (kind === 'spin-pop') {
    out.scale = Math.max(0.05, 0.6 + 0.4 * eb(p));
    out.rot = (1 - e) * -0.14;
  } else if (kind === 'wipe') { out.wipe = e; out.a = 1; out.dx = (1 - e) * 0.06; }
  return out;
}

// ── kinetic text emphasis ──────────────────────────────────────────────────
// Key words = prices / numbers / offer words. They get a scale-punch and a
// highlight sweep in the shared word engine; CTA labels get a pulse in the
// shared pill helper. Bangla + English, digit shapes incl. ০-৯.
const KEY_RE = /[0-9০-৯]|৳|\$|%|ছাড়|অফার|ফ্রি|free|sale|off|discount|মাত্র|শুধু|আজই|limited|new|নতুন/i;
const CTA_RE = /অর্ডার|ইনবক্স|কিনুন|যোগাযোগ|কল করুন|order|buy|shop|subscribe|follow|join|start|get|আজই|এখনই|→/i;

export const isKeyWord = (w) => KEY_RE.test(String(w || ''));
export const isCtaLabel = (s) => CTA_RE.test(String(s || ''));

// Extra per-word boost layered on top of each template's own fx().
// mode: 'kinetic' (full) | 'subtle' (gentle) | 'off' (identity).
// wordIndex staggers the sweep; t is video time (deterministic).
export function wordBoost(word, wordIndex, t, mode = 'kinetic') {
  if (mode === 'off') return { s: 1, sweep: 0, key: false };
  const key = isKeyWord(word);
  const amp = mode === 'subtle' ? 0.4 : 1;
  // Punch: a repeating soft heartbeat on key words, phase-staggered.
  const punch = key ? 1 + amp * 0.055 * Math.max(0, Math.sin(t * 5.2 - wordIndex * 0.7)) ** 2 : 1;
  // Highlight sweep: a bright band travels across words left→right.
  const cyc = ((t * 0.45 + wordIndex * 0.09) % 1 + 1) % 1;
  const sweep = cyc < 0.22 ? Math.sin((cyc / 0.22) * Math.PI) * amp : 0;
  return { s: punch, sweep: key ? Math.max(sweep, 0.35 * amp) : sweep * 0.6, key };
}

export function ctaPulse(label, t, mode = 'kinetic') {
  if (mode === 'off' || !isCtaLabel(label)) return 1;
  const amp = mode === 'subtle' ? 0.02 : 0.045;
  return 1 + amp * Math.sin(t * 7);
}

// ── chapter / step-slide ad templates ─────────────────────────────────────
// The three step-slide Business Ad templates (SaaS chapter, order flow,
// presenter card) share one timing authority: ad_templates.js draws from
// chapterTiming() and beatSchedule() below puts tick/ding/cash SFX on the
// exact same seconds, so picture and sound cannot drift apart. Authored
// for landscape 16:9 first (the reference reels are mostly landscape
// motion-graphic slides), stacked layouts reuse the same times in
// 9:16 / 1:1. The last ~2.8 s is the held Order Now end frame:
// price/bundle lands with the cash hit, CTA with the ding.
export const CHAPTER_AD_KINDS = {
  adToolAccess: 'chapter', adOrderFlow: 'flow', adPresenterCard: 'card',
};
const CHAPTER_MAX_ITEMS = { chapter: 6, flow: 4, card: 6 };

// "Title | detail" rows (detail optional); leading bullets/numbers the
// user may have typed are stripped so the drawn number/tick is the only one.
export function stepItems(data = {}, kind = 'chapter') {
  const raw = data.steps ?? data.checklist ?? '';
  const max = CHAPTER_MAX_ITEMS[kind] || 6;
  return String(raw || '').split('\n').map((l) => l.trim()).filter(Boolean)
    .slice(0, max)
    .map((l) => {
      const [title, ...rest] = l.split('|').map((x) => x.trim());
      return {
        title: title.replace(/^(?:[-•✓✔]|\d+[.)])\s*/, ''),
        detail: rest.join(' | '),
      };
    })
    .filter((x) => x.title);
}

export function chapterTiming(tp = {}, dur = 0, data = {}) {
  const kind = (tp && (tp.kind || CHAPTER_AD_KINDS[tp.id])) || 'chapter';
  const items = stepItems(data, kind);
  const n = items.length;
  const nEff = Math.max(1, n);
  const itemStart = kind === 'flow' ? 1.3 : 1.5;
  const itemGap = kind === 'flow' ? 1.0 : 0.85;
  const end = itemStart + (nEff - 1) * itemGap + (kind === 'flow' ? 1.7 : 1.55);
  const autoDur = end + 2.8;
  const D = dur && dur > 0 ? dur : autoDur;
  const k = D / autoDur; // custom duration scales every beat together
  const at = (x) => +(x * k).toFixed(3);
  return {
    kind, items, n, autoDur: +autoDur.toFixed(3), dur: D, k,
    headline: at(0.3), card: at(0.7), hook: at(1.05),
    itemTimes: items.map((_, i) => at(itemStart + i * itemGap)),
    end: at(end), price: at(end), bundle: at(end + 0.15),
    cta: at(end + 0.45), pulse: at(Math.max(end + 1.2, autoDur - 0.9)),
  };
}

// ── karaoke word-highlight subtitles ──────────────────────────────────────
// Word timing is interpolated evenly inside each voice clip / SRT cue
// (clip timings are exact; per-word timing is an estimate, the same
// approach the captions/lyrics templates already use). Pure function of
// (cues, t) → preview and export show the identical highlighted word.
export function shiftCues(cues, by = 0) {
  return (cues || []).map((q) => ({ ...q, start: q.start + by, end: q.end + by }));
}

export function karaokeAt(cues, t, maxWords = 7) {
  const list = (cues || []).filter((q) => q && q.end > q.start && String(q.text || '').trim());
  const cueIndex = list.findIndex((q) => t >= q.start && t < q.end);
  if (cueIndex < 0) return null;
  const cue = list[cueIndex];
  const all = String(cue.text).split(/\s+/).map((w) => w.trim()).filter(Boolean);
  if (!all.length) return null;
  const per = (cue.end - cue.start) / all.length;
  const active = Math.min(all.length - 1, Math.max(0, Math.floor((t - cue.start) / per)));
  // Long lines show a sliding window around the spoken word so the
  // burned-in line always fits the frame width.
  const size = Math.max(1, Math.min(maxWords, all.length));
  const winStart = Math.min(Math.max(0, active - 2), all.length - size);
  return {
    cueIndex, start: cue.start, end: cue.end,
    words: all.slice(winStart, winStart + size),
    active: active - winStart, activeWord: all[active],
    wordStart: cue.start + active * per, wordEnd: cue.start + (active + 1) * per,
  };
}

// ── beat schedule (visual accents + SFX share these times) ────────────────
// Business Ad entrances are fixed in ad_templates.js (headline 0.3s,
// hook 1.25s, badge 1.7s, stars 2.5s, price 3.1s, discount 3.8s,
// CTA 4.1s of an 8s ad) — SFX land exactly on them. Classic templates
// scale beats across their duration: hook → reveal → price/CTA-ish end.
export function beatSchedule(tp = {}, dur = 8, data = {}) {
  const D = Math.max(1, dur || 8);
  const at = (t, kind, label, gain = 1) => ({ t: +t.toFixed(3), kind, label, gain });
  let ev;
  if (CHAPTER_AD_KINDS[tp.id] || tp.kind) {
    // Chapter/step-slide ads: tick per checklist/step item, cash on the
    // end-frame price/bundle, ding on the Order Now CTA.
    const tm = chapterTiming(tp, D, data);
    ev = [
      at(0.02, 'sweep', 'transition'),
      at(tm.headline, 'whoosh', 'headline'),
      at(tm.card, 'pop', 'product'),
      ...tm.itemTimes.map((x, i) => at(x, 'tick', `step-${i + 1}`, 0.85)),
      at(tm.price, 'cash', 'price'),
      at(tm.cta, 'ding', 'cta'),
      at(tm.pulse, 'pop', 'cta-pulse', 0.55),
    ];
    if (!data.price && !data.old && !data.bundle) ev = ev.filter((e) => e.label !== 'price');
    if (!data.cta) ev = ev.filter((e) => !e.label.startsWith('cta'));
  } else if (tp.cat === 'Business Ad') {
    const k = D / 8; // ad templates are authored at 8 s; scale if custom
    ev = [
      at(0.02, 'sweep', 'transition'),
      at(0.3 * k, 'whoosh', 'headline'),
      at(0.7 * k, 'pop', 'product'),
      at(1.25 * k, 'pop', 'hook', 0.8),
      at(1.7 * k, 'ding', 'badge'),
      at(2.5 * k, 'tick', 'stars', 0.7),
      at(3.1 * k, 'cash', 'price'),
      at(3.8 * k, 'pop', 'discount', 0.9),
      at(4.1 * k, 'ding', 'cta'),
      at(Math.max(4.6 * k, D - 0.9), 'pop', 'cta-pulse', 0.55),
    ];
    if (!data.badge) ev = ev.filter((e) => e.label !== 'badge');
    if (!data.price && !data.old) ev = ev.filter((e) => e.label !== 'price' && e.label !== 'discount');
    if (!data.cta) ev = ev.filter((e) => !e.label.startsWith('cta'));
  } else if (tp.id === 'product') {
    ev = [
      at(0.02, 'sweep', 'transition'), at(0.35, 'whoosh', 'headline'),
      at(D * 0.32, 'ding', 'badge'), at(D * 0.55, 'cash', 'price'),
      at(D * 0.78, 'ding', 'cta'),
    ];
  } else if (tp.id === 'countdown' || tp.id === 'quiz' || tp.id === 'stats') {
    ev = [
      at(0.02, 'sweep', 'transition'), at(0.3, 'whoosh', 'headline'),
      at(D * 0.35, 'tick', 'reveal', 0.85), at(D * 0.62, 'tick', 'reveal-2', 0.85),
      at(Math.max(D * 0.82, D - 1.1), 'ding', 'finale'),
    ];
  } else if (tp.id === 'captions' || tp.id === 'podcast' || tp.id === 'lyrics') {
    // Speech/music-led templates: only the opening sweep, nothing that
    // would fight the voice or the song.
    ev = [at(0.02, 'sweep', 'transition', 0.7)];
  } else {
    ev = [
      at(0.02, 'sweep', 'transition'),
      at(Math.min(0.35, D * 0.08), 'whoosh', 'headline'),
      at(D * 0.45, 'pop', 'reveal', 0.85),
      at(Math.max(D * 0.78, D - 1.2), 'ding', 'cta'),
    ];
  }
  // Keep inside the video, sorted, no two hits closer than 90 ms
  // (stacked SFX turn to mush and clip).
  const out = [];
  ev.filter((e) => e.t >= 0 && e.t < D - 0.05)
    .sort((a, b) => a.t - b.t)
    .forEach((e) => {
      if (!out.length || e.t - out[out.length - 1].t >= 0.09) out.push(e);
    });
  return out;
}

export const SFX_KINDS = ['whoosh', 'pop', 'ding', 'cash', 'sweep', 'tick'];

// Pure description of each synthesized sound (testable without audio):
// tones = oscillator notes, noise = filtered-noise burst.
export function sfxPlan(kind) {
  switch (kind) {
    case 'whoosh':
      return { dur: 0.42, tones: [], noise: { type: 'bandpass', f0: 380, f1: 2400, q: 1.1, peak: 0.5 } };
    case 'sweep':
      return {
        dur: 0.5,
        tones: [{ type: 'sawtooth', f0: 220, f1: 880, at: 0, len: 0.42, peak: 0.1 }],
        noise: { type: 'highpass', f0: 900, f1: 5200, q: 0.7, peak: 0.32 },
      };
    case 'pop':
      return { dur: 0.16, tones: [{ type: 'sine', f0: 620, f1: 180, at: 0, len: 0.14, peak: 0.65 }], noise: null };
    case 'tick':
      return { dur: 0.07, tones: [{ type: 'square', f0: 1560, f1: 1560, at: 0, len: 0.05, peak: 0.16 }], noise: null };
    case 'ding':
      return {
        dur: 0.55,
        tones: [
          { type: 'triangle', f0: 1318, f1: 1318, at: 0, len: 0.5, peak: 0.4 },
          { type: 'sine', f0: 2637, f1: 2637, at: 0, len: 0.32, peak: 0.16 },
        ],
        noise: null,
      };
    case 'cash':
      // Original "cha-ching" idea: coin click + two bright bells.
      return {
        dur: 0.7,
        tones: [
          { type: 'square', f0: 2093, f1: 2093, at: 0, len: 0.09, peak: 0.14 },
          { type: 'triangle', f0: 1568, f1: 1568, at: 0.07, len: 0.45, peak: 0.38 },
          { type: 'triangle', f0: 2093, f1: 2093, at: 0.16, len: 0.5, peak: 0.34 },
          { type: 'sine', f0: 3136, f1: 3136, at: 0.16, len: 0.3, peak: 0.12 },
        ],
        noise: { type: 'highpass', f0: 4000, f1: 7000, q: 0.7, peak: 0.12 },
      };
    default:
      return { dur: 0.1, tones: [], noise: null };
  }
}

// Deterministic noise buffer (seeded) — same SFX every render/export.
function noiseBuffer(ctx, seconds) {
  const sr = ctx.sampleRate || 48000;
  const buf = ctx.createBuffer(1, Math.max(1, Math.ceil(seconds * sr)), sr);
  const ch = buf.getChannelData(0);
  let seed = 22222;
  for (let i = 0; i < ch.length; i += 1) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    ch[i] = (seed / 0x40000000) - 1;
  }
  return buf;
}

// Schedule every event into an (Offline)AudioContext at absolute times.
// volume = user SFX volume (0..1.5); per-event gain scales on top.
export function scheduleSfx(ctx, events, { volume = 0.8, destination = null } = {}) {
  const dest = destination || ctx.destination;
  const master = ctx.createGain();
  master.gain.value = Math.max(0, Math.min(1.5, volume));
  master.connect(dest);
  let noise = null;
  (events || []).forEach((ev) => {
    const plan = sfxPlan(ev.kind);
    const t0 = Math.max(0, ev.t);
    const g = ev.gain == null ? 1 : ev.gain;
    plan.tones.forEach((tone) => {
      const osc = ctx.createOscillator();
      osc.type = tone.type;
      const a = t0 + tone.at;
      osc.frequency.setValueAtTime(Math.max(30, tone.f0), a);
      if (tone.f1 !== tone.f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, tone.f1), a + tone.len);
      }
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0, a);
      gn.gain.linearRampToValueAtTime(tone.peak * g, a + 0.012);
      gn.gain.exponentialRampToValueAtTime(0.0001, a + tone.len);
      osc.connect(gn).connect(master);
      osc.start(a); osc.stop(a + tone.len + 0.05);
    });
    if (plan.noise) {
      if (!noise) noise = noiseBuffer(ctx, 0.8);
      const src = ctx.createBufferSource(); src.buffer = noise;
      const flt = ctx.createBiquadFilter();
      flt.type = plan.noise.type; flt.Q.value = plan.noise.q;
      flt.frequency.setValueAtTime(plan.noise.f0, t0);
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, plan.noise.f1), t0 + plan.dur);
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0, t0);
      gn.gain.linearRampToValueAtTime(plan.noise.peak * g, t0 + plan.dur * 0.35);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + plan.dur);
      src.connect(flt).connect(gn).connect(master);
      src.start(t0); src.stop(t0 + plan.dur + 0.05);
    }
  });
  return master;
}

// ── mix gains ──────────────────────────────────────────────────────────────
// Voice is king (never ducked). Music ducks to 25% under voice (existing
// behaviour) and dips a little under loud SFX hits so pops/dings read
// clearly; SFX itself is never ducked. Master headroom keeps the sum
// from clipping when all three play together.
export function mixGains({ musicVol = 0.6, voiceVol = 1, sfxVol = 0.8, hasVoice = false, hasMusic = false, hasSfx = false } = {}) {
  const layers = (hasVoice ? 1 : 0) + (hasMusic ? 1 : 0) + (hasSfx ? 1 : 0);
  return {
    voice: voiceVol,
    music: musicVol,
    musicDucked: musicVol * 0.25,
    musicUnderSfx: musicVol * 0.7,
    sfx: sfxVol,
    master: layers >= 3 ? 0.85 : (layers === 2 && hasSfx ? 0.92 : 1),
  };
}

// Music gain at time t given voice range + SFX hit times (for tests and
// for the gain-automation builder in videomaker.js).
export function musicGainAt(t, { musicVol = 0.6, voiceRange = null, sfxTimes = [], duck = true } = {}) {
  let g = musicVol;
  if (duck && voiceRange && t >= voiceRange[0] && t <= voiceRange[1]) g = Math.min(g, musicVol * 0.25);
  if (sfxTimes.some((s) => t >= s - 0.03 && t <= s + 0.35)) g = Math.min(g, musicVol * 0.7);
  return g;
}
