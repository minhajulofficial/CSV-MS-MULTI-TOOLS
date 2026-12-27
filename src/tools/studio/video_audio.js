// Video Maker — audio helpers: generated background music, voice-script
// timing and SRT export/import.
//
// AI voice itself is NOT implemented here: Video Maker reuses the Cartoon
// Story voice chain (cartoon_ai.js `tts` / `ttsWithProvider`, which rotate
// own Gemini/Azure keys → vault (Pro/included only) → admin keys via
// cartoon_tts.js). This module only turns the returned per-line clips into
// one voice track and keeps the timings honest for SRT export.
//
// Background music is procedural: a small WebAudio synth (chord pads, bass,
// pluck melody, soft kick/hat) composed in the browser from chord
// progressions. No audio files, no external library, nothing copyrighted —
// every note is generated on the user's device, so the result is the
// user's own generated track. (Cartoon's synth SFX live inside cartoon.js's
// mount closure and are not exported, so the oscillator-envelope pattern is
// re-implemented here in exportable form.)
//
// Pure/injected where possible (music plan, SRT maths, fake OfflineAudioContext
// in tests) so the timing logic is unit-testable without a browser.

export const VOICE_OFFSET_S = 0.25; // voice starts a beat after the video
export const VOICE_GAP_S = 0.18; // silence between spoken lines

// ── generated background music ────────────────────────────────────────────
// root = MIDI note of the key. prog = one chord per bar {r: semitone offset
// from root, m: minor}. scale = pentatonic-ish degrees the melody walks.
// melody = 8 eighth-note steps per bar, scale index or null (rest); the
// pattern shifts by bar so a 4-bar loop does not feel like one bar repeated.
export const MUSIC_MOODS = {
  happy: {
    bn: 'Happy (হাসিখুশি)', bpm: 112, root: 60, drums: true, bassSteps: [0, 4],
    prog: [{ r: 0 }, { r: 7 }, { r: 9, m: true }, { r: 5 }],
    scale: [0, 2, 4, 7, 9, 12, 14],
    melody: [4, null, 3, 4, 5, null, 4, 3],
    wave: 'triangle', padVel: 0.045, melVel: 0.11,
  },
  corporate: {
    bn: 'Corporate (কর্পোরেট)', bpm: 100, root: 53, drums: true, bassSteps: [0, 4],
    prog: [{ r: 0 }, { r: 9, m: true }, { r: 5 }, { r: 7 }],
    scale: [0, 2, 4, 7, 9, 12],
    melody: [2, null, null, 3, 4, null, 3, null],
    wave: 'sine', padVel: 0.05, melVel: 0.09,
  },
  emotional: {
    bn: 'Emotional (আবেগী)', bpm: 72, root: 57, drums: false, bassSteps: [0],
    prog: [{ r: 0, m: true }, { r: 8 }, { r: 3 }, { r: 10 }],
    scale: [0, 3, 5, 7, 10, 12, 15],
    melody: [4, null, null, 3, null, 2, null, null],
    wave: 'sine', padVel: 0.06, melVel: 0.1,
  },
  energetic: {
    bn: 'Energetic (এনার্জেটিক)', bpm: 132, root: 55, drums: true, bassSteps: [0, 2, 4, 6],
    prog: [{ r: 0 }, { r: 7 }, { r: 9, m: true }, { r: 5 }],
    scale: [0, 2, 4, 7, 9, 12, 14, 16],
    melody: [4, 4, null, 5, 4, null, 3, 4],
    wave: 'square', padVel: 0.035, melVel: 0.07,
  },
  calm: {
    bn: 'Calm (শান্ত)', bpm: 64, root: 60, drums: false, bassSteps: [0],
    prog: [{ r: 0 }, { r: 4, m: true }, { r: 5 }, { r: 7 }],
    scale: [0, 2, 4, 7, 9, 12],
    melody: [3, null, null, null, 4, null, 2, null],
    wave: 'sine', padVel: 0.055, melVel: 0.08,
  },
  cinematic: {
    bn: 'Cinematic (সিনেমাটিক)', bpm: 84, root: 50, drums: true, bassSteps: [0, 6],
    prog: [{ r: 0, m: true }, { r: 8 }, { r: 3 }, { r: 10 }],
    scale: [0, 3, 5, 7, 10, 12, 15],
    melody: [null, null, 4, null, 5, null, 4, 3],
    wave: 'triangle', padVel: 0.065, melVel: 0.1,
  },
};
export const MUSIC_MOOD_IDS = Object.keys(MUSIC_MOODS);

export const midiFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Deterministic composition plan for `duration` seconds: the 4-bar chord
// progression loops until the video ends. Notes: {t, dur, midi, vel, kind}
// kind ∈ pad | bass | melody | kick | hat (kick/hat ignore midi).
export function planMusic(moodId, duration) {
  const mood = MUSIC_MOODS[moodId] || MUSIC_MOODS.happy;
  const D = Math.max(1, +duration || 8);
  const beat = 60 / mood.bpm;
  const bar = beat * 4;
  const step = beat / 2;
  const notes = [];
  const bars = Math.ceil(D / bar);
  for (let b = 0; b < bars; b += 1) {
    const chord = mood.prog[b % mood.prog.length];
    const t0 = b * bar;
    if (t0 >= D) break;
    const chordRoot = mood.root + chord.r;
    const third = chord.m ? 3 : 4;
    // Pad: root + third + fifth + ninth, held for the bar.
    [0, third, 7, 14].forEach((iv) => {
      notes.push({ t: t0, dur: Math.min(bar, D - t0), midi: chordRoot + iv, vel: mood.padVel, kind: 'pad' });
    });
    // Bass on the mood's steps, an octave+ below the pad root.
    mood.bassSteps.forEach((s) => {
      const t = t0 + s * step;
      if (t < D) notes.push({ t, dur: step * 1.8, midi: chordRoot - 12, vel: 0.16, kind: 'bass' });
    });
    // Melody: eighth-note pattern, rotated each bar for variety.
    mood.melody.forEach((deg, s) => {
      if (deg === null || deg === undefined) return;
      const t = t0 + s * step;
      if (t >= D) return;
      const idx = Math.min(mood.scale.length - 1, Math.max(0, deg + ((b % 4) === 3 ? -1 : 0)));
      notes.push({ t, dur: step * 1.6, midi: mood.root + 12 + mood.scale[idx], vel: mood.melVel, kind: 'melody' });
    });
    if (mood.drums) {
      [0, 4].forEach((s) => {
        const t = t0 + s * step;
        if (t < D) notes.push({ t, dur: 0.16, midi: 0, vel: 0.22, kind: 'kick' });
      });
      [2, 6].forEach((s) => {
        const t = t0 + s * step;
        if (t < D) notes.push({ t, dur: 0.05, midi: 0, vel: 0.035, kind: 'hat' });
      });
    }
  }
  notes.sort((a, b) => a.t - b.t);
  return { mood: moodId in MUSIC_MOODS ? moodId : 'happy', bpm: mood.bpm, barDur: bar, loopDur: bar * mood.prog.length, duration: D, notes };
}

// Render the plan to an AudioBuffer of exactly `duration` seconds.
// `createOffline(channels, length, sampleRate)` is injectable for tests.
export async function renderMusicBuffer(moodId, duration, { createOffline, sampleRate = 48000 } = {}) {
  const plan = planMusic(moodId, duration);
  const mood = MUSIC_MOODS[plan.mood];
  const make = createOffline || ((ch, len, sr) => new OfflineAudioContext(ch, len, sr));
  const oc = make(2, Math.max(1, Math.ceil(plan.duration * sampleRate)), sampleRate);
  const master = oc.createGain();
  master.gain.setValueAtTime(0, 0);
  master.gain.linearRampToValueAtTime(0.9, Math.min(0.4, plan.duration / 4));
  const fadeOutAt = Math.max(0.4, plan.duration - 1.2);
  master.gain.setValueAtTime(0.9, fadeOutAt);
  master.gain.linearRampToValueAtTime(0, plan.duration);
  master.connect(oc.destination);

  // Shared deterministic noise buffer for hats (no Math.random: the same
  // mood + duration renders the same track every time).
  let noiseBuf = null;
  const noise = () => {
    if (!noiseBuf) {
      noiseBuf = oc.createBuffer(1, Math.ceil(sampleRate * 0.1), sampleRate);
      const ch = noiseBuf.getChannelData(0);
      let seed = 1234567;
      for (let i = 0; i < ch.length; i += 1) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        ch[i] = (seed / 1073741824) - 1;
      }
    }
    return noiseBuf;
  };

  plan.notes.forEach((n) => {
    const g = oc.createGain();
    g.connect(master);
    const end = Math.min(plan.duration, n.t + n.dur);
    if (n.kind === 'hat') {
      const src = oc.createBufferSource();
      src.buffer = noise();
      let node = src;
      if (oc.createBiquadFilter) {
        const hp = oc.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 7000;
        src.connect(hp);
        node = hp;
      }
      node.connect(g);
      g.gain.setValueAtTime(n.vel, n.t);
      g.gain.exponentialRampToValueAtTime(0.0001, n.t + n.dur);
      src.start(n.t);
      src.stop(n.t + n.dur + 0.02);
      return;
    }
    const o = oc.createOscillator();
    o.connect(g);
    if (n.kind === 'kick') {
      o.type = 'sine';
      o.frequency.setValueAtTime(120, n.t);
      o.frequency.exponentialRampToValueAtTime(45, n.t + n.dur);
      g.gain.setValueAtTime(n.vel, n.t);
      g.gain.exponentialRampToValueAtTime(0.0001, n.t + n.dur);
    } else if (n.kind === 'pad') {
      o.type = 'triangle';
      o.frequency.value = midiFreq(n.midi);
      const atk = Math.min(0.6, n.dur / 3);
      g.gain.setValueAtTime(0, n.t);
      g.gain.linearRampToValueAtTime(n.vel, n.t + atk);
      g.gain.setValueAtTime(n.vel, Math.max(n.t + atk, end - Math.min(0.5, n.dur / 3)));
      g.gain.linearRampToValueAtTime(0, end);
    } else if (n.kind === 'bass') {
      o.type = 'sine';
      o.frequency.value = midiFreq(n.midi);
      g.gain.setValueAtTime(0, n.t);
      g.gain.linearRampToValueAtTime(n.vel, n.t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
    } else { // melody pluck
      o.type = mood.wave;
      o.frequency.value = midiFreq(n.midi);
      g.gain.setValueAtTime(0, n.t);
      g.gain.linearRampToValueAtTime(n.vel, n.t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
    }
    o.start(n.t);
    o.stop(end + 0.05);
  });
  const buffer = await oc.startRendering();
  return { buffer, plan };
}

// Music gain while voice is speaking (ducking). Pure, for tests + mix graph.
export function duckedMusicGain(t, baseVol, voiceRange, duckFactor = 0.25) {
  if (!voiceRange) return baseVol;
  const [a, b] = voiceRange;
  if (t < a || t > b) return baseVol;
  const ramp = 0.25;
  if (t < a + ramp) return baseVol * (1 - (1 - duckFactor) * ((t - a) / ramp));
  if (t > b - ramp) return baseVol * (duckFactor + (1 - duckFactor) * ((t - (b - ramp)) / ramp));
  return baseVol * duckFactor;
}

// ── voice script ──────────────────────────────────────────────────────────
export function scriptLines(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

// Split over-long lines at sentence ends (Bangla danda included) so one TTS
// request never carries a whole paragraph. Short lines pass through whole.
export function chunkScriptLines(lines, maxChars = 240) {
  const out = [];
  (lines || []).forEach((line) => {
    const s = String(line || '').trim();
    if (!s) return;
    if (s.length <= maxChars) { out.push(s); return; }
    const parts = s.match(/[^।.!?]+[।.!?]*\s*/g) || [s];
    let cur = '';
    parts.forEach((p) => {
      if (cur && (cur + p).length > maxChars) { out.push(cur.trim()); cur = p; } else cur += p;
    });
    if (cur.trim()) out.push(cur.trim());
  });
  return out.filter(Boolean);
}

// Fields whose text should not be spoken (prices/badges/handles read badly
// or are visual-only). Everything else text/area is spoken in field order.
const SKIP_SCRIPT_KEYS = new Set([
  'author', 'badge', 'old', 'price', 'stars', 'handle', 'file', 'code',
  'highlight', // chapter-slide orange words: visual only, already in headline
  'ticker', 'label', 'channel', 'target', 'prefix', 'suffix', 'source',
  'la', 'lb', 'from', 'role',
]);

// Derive a voice script from the current template's own texts (headline /
// hook / CTA for Business Ad, quote, facts, steps, …) so AI voice + SRT work
// without typing anything. Multi-line areas become one line per row;
// "Name | detail" rows are spoken as "Name. detail"; LRC timestamps and
// story paragraphs are split into sentences.
export function templateScriptLines(fields, data) {
  const out = [];
  (fields || []).forEach((f) => {
    if (!f || SKIP_SCRIPT_KEYS.has(f.k)) return;
    if (f.type !== 'text' && f.type !== 'area') return;
    const raw = String((data && data[f.k]) ?? '').trim();
    if (!raw) return;
    if (f.type === 'text') { out.push(raw); return; }
    raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((row) => {
      const clean = row.replace(/^\[\d+:\d+(?:\.\d+)?\]\s*/, '').replace(/\s*\|\s*/g, '. ').trim();
      if (!clean) return;
      if (clean.length > 160) chunkScriptLines([clean], 160).forEach((c) => out.push(c));
      else out.push(clean);
    });
  });
  const seen = new Set();
  return out.filter((l) => {
    const k = l.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 24);
}

// Rough spoken duration for one line (Bangla + English mixed). Only used
// for SRT timing before a real voice exists; once voice is generated the
// SRT uses the actual clip durations instead.
export function estimateLineDuration(line) {
  const chars = String(line || '').replace(/\s+/g, '').length;
  return Math.min(8, Math.max(1.4, 0.9 + chars / 13.5));
}

// Cues for SRT export. With `durations` (actual voice clips) timings are
// exact: offset + cumulative clip + gap. Without, estimates are scaled to
// fit the video duration so a separately-made voice syncs to the picture.
export function buildSrtCues(lines, { durations = null, fitDuration = null, offset = VOICE_OFFSET_S, gap = VOICE_GAP_S } = {}) {
  const ls = (lines || []).map((l) => String(l).trim()).filter(Boolean);
  if (!ls.length) return [];
  let durs;
  if (durations && durations.length === ls.length && durations.every((d) => d > 0)) {
    durs = durations.slice();
  } else {
    durs = ls.map(estimateLineDuration);
    if (fitDuration && fitDuration > offset + 0.5) {
      const avail = fitDuration - offset - 0.3 - gap * (ls.length - 1);
      const sum = durs.reduce((a, b) => a + b, 0);
      if (avail > 0.5 && sum > 0) durs = durs.map((d) => Math.max(0.6, (d / sum) * avail));
    }
  }
  const cues = [];
  let t = offset;
  ls.forEach((text, i) => {
    cues.push({ start: t, end: t + durs[i], text });
    t += durs[i] + gap;
  });
  return cues;
}

export function formatSrtTime(sec) {
  const ms = Math.max(0, Math.round((+sec || 0) * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  const p2 = (x) => String(x).padStart(2, '0');
  return `${p2(h)}:${p2(m)}:${p2(s)},${String(r).padStart(3, '0')}`;
}

// Standard SRT (CRLF, UTF-8 when downloaded via U.text) — Bangla text is
// carried through untouched so it can be voiced in any other tool.
export function formatSrt(cues) {
  return (cues || []).map((c, i) => (
    `${i + 1}\r\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\r\n${String(c.text).trim()}\r\n`
  )).join('\r\n');
}

// SRT/VTT import (trivial): cues back to script lines + their timings, so
// an imported file can be voiced here or re-exported unchanged.
export function parseSrtText(txt) {
  const tm = (s) => {
    const m = String(s).trim().replace(',', '.').match(/(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/);
    return m ? (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) : 0;
  };
  return String(txt || '').replace(/\r/g, '').split(/\n\s*\n/).map((block) => {
    const ls = block.split('\n').filter((l) => l.trim() && !/^WEBVTT/.test(l));
    const i = ls.findIndex((l) => l.includes('-->'));
    if (i < 0) return null;
    const [a, z] = ls[i].split('-->');
    const text = ls.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (!text) return null;
    return { start: tm(a), end: tm(String(z).trim().split(' ')[0]), text };
  }).filter(Boolean);
}

// Timeline of assembled voice clips: starts[i] is where clip i begins in
// the exported video (offset included), total is the voice-track length.
export function voiceTimeline(durations, { offset = VOICE_OFFSET_S, gap = VOICE_GAP_S } = {}) {
  const starts = [];
  let t = offset;
  (durations || []).forEach((d) => {
    starts.push(t);
    t += Math.max(0, +d || 0) + gap;
  });
  return { starts, total: durations && durations.length ? t - gap : 0 };
}

// Join per-line voice clips into one buffer at the timeline positions.
export async function assembleVoiceBuffer(clips, { createOffline, sampleRate = 48000 } = {}) {
  const durations = (clips || []).map((c) => c.duration);
  const { starts, total } = voiceTimeline(durations);
  const make = createOffline || ((ch, len, sr) => new OfflineAudioContext(ch, len, sr));
  const oc = make(2, Math.max(1, Math.ceil(Math.max(0.1, total) * sampleRate)), sampleRate);
  (clips || []).forEach((clip, i) => {
    const src = oc.createBufferSource();
    src.buffer = clip;
    src.connect(oc.destination);
    src.start(starts[i]);
  });
  const buffer = await oc.startRendering();
  return { buffer, starts, durations, total };
}

// Honest Bangla message for a voice failure from the cartoon TTS chain.
// The rotation itself (own → vault → admin, pacing, parking) already ran
// inside cartoon_tts.js before this error surfaced — nothing hangs silently.
export function voiceErrorMessage(err, providerPref = '') {
  const code = (err && err.code) || '';
  const msg = String((err && err.message) || err || '');
  if (code === 'NO_KEY' || msg === 'NO_KEY') {
    return providerPref === 'azure'
      ? 'No Azure voice key found. Add an Azure key in API Settings, or choose a Gemini/Auto voice. (Azure key পাওয়া যায়নি।)'
      : 'No Gemini/Azure voice key found. Add your own Gemini or Azure key in API Settings (vault voice is Pro/included only).';
  }
  if (code === 'pool-plan-required' || /pool-plan-required/.test(msg)) {
    return 'Vault voice is for Pro/included plans only (403 pool-plan-required). Add your own Gemini/Azure key and voice works on Free too.';
  }
  if (code === 'QUOTA_ALL' || /quota/i.test(msg)) {
    return 'All voice keys are out of quota. Try again later, or add more Gemini/Azure keys in API Settings — more keys means it keeps switching. (সব key-র quota শেষ।)';
  }
  if (code === 'AUTH_ALL' || /rejected|401|403/.test(msg)) {
    return 'Voice key rejected. Check the Gemini/Azure key in API Settings (with its region for Azure).';
  }
  if (code === 'ABORTED') return 'Voice generation stopped. (থামানো হয়েছে।)';
  return `Voice failed: ${msg.slice(0, 180)}`;
}
