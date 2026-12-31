// Cartoon Story Maker — Bangla TTS engine with key/provider rotation.
//
// Why this exists (2026-12-26): Gemini TTS free tier is ~3 requests/min
// and ~10 requests/day per key/project, so one key doing one request
// per dialogue line dies after a handful of lines. Azure Speech (added
// the same day) brings bn-BD/bn-IN neural voices with a much larger
// free allowance (F0: 0.5M chars/month, 20 req/min). This engine
// therefore:
//   * rotates across every available voice entry (earliest-ready
//     first — own, vault/pool and admin keys together, for speed;
//     NOT a strict own→vault→admin last-resort order). The vault is ONE entry per provider here
//     ({ source: 'pool', key: null, providerId }): the pooled keys
//     themselves never reach the browser — the server picks, paces
//     (per-key ttsCooldownUntil), cools down and switches them, and
//     returns only audio. This engine paces vault *requests* lightly
//     (the server spreads them across keys) and parks the vault entry
//     only briefly when more healthy vault keys remain,
//   * sends own/admin Azure keys through the authenticated server relay
//     (callDirectAzure) instead of browser-direct Azure REST, whose
//     CORS behaviour is not relied on,
//   * parks a key on 429/auth failure and switches to the next key
//     immediately instead of aborting,
//   * paces requests per key (~3/min free-tier ceiling) so a single key
//     keeps working slowly instead of erroring,
//   * times out a hung request and tries the next key,
//   * fails with a clear typed error when every key is exhausted —
//     it never hangs and never silently stops a batch.
//
// Pure/injected (keys, fetch, sleep, clock) so it is unit-testable.

export const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview'];

// Free-tier Gemini TTS is ~3 RPM; pace starts per key just under that.
export const TTS_MIN_INTERVAL_MS = 21000;
// Azure F0 allows 20 transactions/60s per resource; pace own/admin
// Azure starts per key just under that.
export const AZURE_TTS_MIN_INTERVAL_MS = 3100;
// Vault requests are spread across pooled keys server-side (each key
// still gets its own 21s server-side TTS cooldown), so the client
// only needs to stay under the pool endpoint's per-IP rate limit.
export const POOL_TTS_MIN_INTERVAL_MS = 2100;
const PARK_RATE_MS = 65000; // 429 without a hint: park just over a minute
const PARK_DAILY_MS = 6 * 60 * 60 * 1000; // daily quota: park for hours
const PARK_AUTH_MS = 12 * 60 * 60 * 1000; // rejected key: park for session-ish
const MAX_WAIT_MS = 90000; // never sleep longer than this for one line
const REQUEST_TIMEOUT_MS = 90000;

// Vault-voice policy (user decision 2026-12-26): pooled TTS quota is
// scarce (Gemini ~10 lines/day/key; Azure F0 monthly allowance), so vault voice is for
// Pro/included plans only — free users rotate across their own keys
// (+ admin safety net) and never spend pooled quota. "Pro" follows
// the site convention (providerAccess 'pro' tier in aiApi.js): any
// paid plan (plan !== 'free'). Included-API plans qualify even on
// 'free'. Admins bypass server-side. The server (api/ai-pool.js
// op=tts, code 'pool-plan-required') is authoritative; this client
// check only keeps the rotation/banner honest.
export function vaultVoiceAllowedForPlan(plan, includedApi) {
  if (includedApi === true) return true;
  return String(plan || 'free').toLowerCase() !== 'free';
}

// Drop the vault entry for plans that may not use it, so a free
// user's rotation is own keys → admin and the banner never promises
// vault keys they cannot spend.
export function voiceEntriesForPlan(entries, plan, includedApi) {
  if (vaultVoiceAllowedForPlan(plan, includedApi)) return entries;
  return (entries || []).filter((e) => e && e.source !== 'pool');
}

export function parseRetryHintMs(text) {
  const msg = String(text || '');
  const m1 = msg.match(/retry(?:Delay)?["']?\s*[:in]+\s*"?(\d+(?:\.\d+)?)\s*s/i);
  if (m1) return Math.round(parseFloat(m1[1]) * 1000);
  const m2 = msg.match(/retry in\s+(?:(\d+)\s*m)?\s*([\d.]+)\s*s/i);
  if (m2) return Math.round(((parseInt(m2[1] || '0', 10) * 60) + parseFloat(m2[2] || '0')) * 1000);
  return null;
}

export function isDailyQuotaText(text) {
  return /per\s*day|daily|requestsPerDay|RPD|quota.*day/i.test(String(text || ''));
}


/* ── Long lines, parked keys, clip quality (audit B-08/B-16) ──────── */

// One TTS request per line is fine for dialogue, but a pasted/SRT line
// can be thousands of characters: providers truncate or reject those,
// and the result looks like a silent clip. Lines longer than this are
// voiced in sentence-boundary chunks and concatenated (see tts()).
export const TTS_MAX_CHUNK_CHARS = 400;
// Above this a single "line" is a script, not a line: refuse with
// guidance instead of silently burning dozens of quota requests.
export const TTS_MAX_TEXT_CHARS = 12000;

export function formatRetryWait(ms) {
  const s = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}h ${rem} min` : `${h}h`;
}

/* Split text into <=maxChars chunks at sentence boundaries (Bangla
   danda included), then clause/space boundaries, hard-cutting only a
   single over-long word/run. No non-space character is dropped. */
export function chunkTtsText(text, maxChars = TTS_MAX_CHUNK_CHARS) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (!maxChars || !Number.isFinite(maxChars) || clean.length <= maxChars) return [clean];
  const sentences = clean.match(/[^।.!?…]+[।.!?…]+["'”’)]*\s*|[^।.!?…]+$/g) || [clean];
  const chunks = [];
  let cur = '';
  const push = () => { if (cur.trim()) chunks.push(cur.trim()); cur = ''; };
  const addPiece = (piece) => {
    let rest = piece.trim();
    while (rest.length > maxChars) {
      const win = rest.slice(0, maxChars + 1);
      let cut = Math.max(win.lastIndexOf(' '), win.lastIndexOf(','), win.lastIndexOf(';'), win.lastIndexOf('—'));
      if (cut < maxChars * 0.4) cut = maxChars; // no usable boundary: hard cut
      const head = rest.slice(0, cut).trim();
      if (cur && cur.length + 1 + head.length > maxChars) push();
      cur = cur ? `${cur} ${head}` : head;
      push();
      rest = rest.slice(cut).trim();
    }
    if (!rest) return;
    if (cur && cur.length + 1 + rest.length > maxChars) push();
    cur = cur ? `${cur} ${rest}` : rest;
  };
  sentences.forEach(addPiece);
  push();
  return chunks;
}

/* Concatenate WAV buffers (the format this engine returns) into one.
   Only same-format PCM16 WAVs can be joined sample-exactly; anything
   else throws a typed error instead of producing a corrupt file. */
export function concatWavBuffers(buffers) {
  const list = (buffers || []).map((b) => (b instanceof Uint8Array ? b : new Uint8Array(b)));
  if (!list.length) { const e = new Error('No audio parts to join'); e.code = 'TTS_CHUNK_FORMAT'; throw e; }
  if (list.length === 1) return list[0].buffer.slice(list[0].byteOffset, list[0].byteOffset + list[0].byteLength);
  let format = null;
  const datas = [];
  for (const bytes of list) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
    if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') {
      const e = new Error('Voice parts came back in a format that cannot be joined — split the line into shorter scenes and voice again.');
      e.code = 'TTS_CHUNK_FORMAT'; throw e;
    }
    let fmt = null; let data = null;
    for (let o = 12; o + 8 <= bytes.length;) {
      const id = tag(o); const size = v.getUint32(o + 4, true);
      if (id === 'fmt ') {
        fmt = { audioFormat: v.getUint16(o + 8, true), channels: v.getUint16(o + 10, true), sampleRate: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true) };
      } else if (id === 'data') data = bytes.subarray(o + 8, Math.min(bytes.length, o + 8 + size));
      o += 8 + size + (size % 2);
    }
    if (!fmt || !data || fmt.audioFormat !== 1 || fmt.bits !== 16) {
      const e = new Error('Voice parts came back in a format that cannot be joined — split the line into shorter scenes and voice again.');
      e.code = 'TTS_CHUNK_FORMAT'; throw e;
    }
    if (!format) format = fmt;
    else if (fmt.channels !== format.channels || fmt.sampleRate !== format.sampleRate) {
      const e = new Error('Voice parts have mismatched audio formats and cannot be joined — split the line into shorter scenes and voice again.');
      e.code = 'TTS_CHUNK_FORMAT'; throw e;
    }
    datas.push(data);
  }
  const total = datas.reduce((n, d) => n + d.length, 0);
  const out = new Uint8Array(44 + total);
  const v = new DataView(out.buffer);
  const w = (o, s) => { for (let i = 0; i < s.length; i += 1) v.setUint8(o + i, s.charCodeAt(i)); };
  const blockAlign = format.channels * 2;
  w(0, 'RIFF'); v.setUint32(4, 36 + total, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, format.channels, true);
  v.setUint32(24, format.sampleRate, true); v.setUint32(28, format.sampleRate * blockAlign, true);
  v.setUint16(32, blockAlign, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, total, true);
  let o = 44;
  datas.forEach((d) => { out.set(d, o); o += d.length; });
  return out.buffer;
}

/* Rough spoken duration for validation only (not timeline timing):
   ~12 spoken chars/sec plus a fixed overhead. Thresholds in
   analyzeClip are wide, so this only flags gross truncation. */
export function estimateSpeechSeconds(text) {
  const chars = String(text || '').replace(/\s+/g, '').length;
  return chars ? chars / 12 + 0.4 : 0;
}

/* Validate a decoded voice clip (audit B-16): a silent, truncated or
   wrong-length clip must not count as "voiced". Works on any
   AudioBuffer-like object. `ok` is false only for severe issues;
   head/tail silence and clipping are reported in `issues` too. */
export function analyzeClip(buffer, { text = '', expectedSec = null, silenceThreshold = 0.01 } = {}) {
  const empty = { ok: false, issues: ['no-buffer'], durationSec: 0, peak: 0, rms: 0, headSilenceSec: 0, tailSilenceSec: 0, expectedSec: null };
  if (!buffer || typeof buffer.getChannelData !== 'function' || !buffer.length) return empty;
  const sr = buffer.sampleRate || 44100;
  const channels = Math.max(1, buffer.numberOfChannels || 1);
  const length = buffer.length;
  const step = Math.max(1, Math.floor(length / 2000000));
  let peak = 0; let sumSq = 0; let count = 0; let firstAbove = -1; let lastAbove = -1;
  const datas = [];
  for (let ch = 0; ch < channels; ch += 1) datas.push(buffer.getChannelData(ch));
  for (let i = 0; i < length; i += step) {
    let framePeak = 0;
    for (let ch = 0; ch < channels; ch += 1) {
      const s = datas[ch][i] || 0;
      const a = Math.abs(s);
      if (a > framePeak) framePeak = a;
      sumSq += s * s; count += 1;
    }
    if (framePeak > peak) peak = framePeak;
    if (framePeak >= silenceThreshold) { if (firstAbove < 0) firstAbove = i; lastAbove = i; }
  }
  const durationSec = Number.isFinite(buffer.duration) ? buffer.duration : length / sr;
  const rms = count ? Math.sqrt(sumSq / count) : 0;
  const headSilenceSec = firstAbove < 0 ? durationSec : firstAbove / sr;
  const tailSilenceSec = lastAbove < 0 ? durationSec : Math.max(0, durationSec - (lastAbove + step) / sr);
  const expected = expectedSec != null ? expectedSec : (text ? estimateSpeechSeconds(text) : null);
  const issues = [];
  if (durationSec < 0.15) issues.push('too-short');
  if (peak < 0.01 || rms < 0.002) issues.push('silent');
  if (expected && durationSec < expected * 0.35) issues.push('much-shorter-than-text');
  if (expected && durationSec > expected * 2.5 + 2) issues.push('much-longer-than-text');
  if (headSilenceSec > 0.6) issues.push('long-head-silence');
  if (tailSilenceSec > 0.8) issues.push('long-tail-silence');
  if (peak > 0.999) issues.push('clipping');
  const severe = ['too-short', 'silent', 'much-shorter-than-text'];
  return {
    ok: !issues.some((i) => severe.includes(i)),
    issues, durationSec, peak, rms, headSilenceSec, tailSilenceSec,
    expectedSec: expected,
  };
}

/* Gain that brings a clip toward a common loudness without clipping
   (audit B-16: Gemini/Azure/demo clips sit at different levels). */
export function normalizeClipGain(buffer, { targetRms = 0.12, maxPeak = 0.95, maxGain = 4, minGain = 0.25 } = {}) {
  const a = analyzeClip(buffer);
  if (!a.rms || a.issues.includes('silent')) return { gain: 1, peak: a.peak, rms: a.rms, peakAfter: a.peak, rmsAfter: a.rms, clamped: false };
  let gain = targetRms / a.rms;
  if (a.peak * gain > maxPeak) gain = maxPeak / a.peak;
  const clampedGain = Math.max(minGain, Math.min(maxGain, gain));
  return {
    gain: clampedGain, peak: a.peak, rms: a.rms,
    peakAfter: a.peak * clampedGain, rmsAfter: a.rms * clampedGain,
    clamped: clampedGain !== gain,
  };
}

/* Apply normalizeClipGain in place (AudioBuffer channel data is
   mutable). Call before computing envelope/storing the clip. */
export function normalizeClip(buffer, opts = {}) {
  const plan = normalizeClipGain(buffer, opts);
  if (plan.gain !== 1 && buffer && typeof buffer.getChannelData === 'function') {
    for (let ch = 0; ch < Math.max(1, buffer.numberOfChannels || 1); ch += 1) {
      const d = buffer.getChannelData(ch);
      for (let i = 0; i < d.length; i += 1) d[i] *= plan.gain;
    }
  }
  return plan;
}

export function clipTrimPlan(buffer, { silenceThreshold = 0.01, padSec = 0.05 } = {}) {
  const a = analyzeClip(buffer, { silenceThreshold });
  const startSec = Math.max(0, a.headSilenceSec - padSec);
  const endSec = Math.min(a.durationSec, a.durationSec - a.tailSilenceSec + padSec);
  return {
    startSec, endSec,
    headSilenceSec: a.headSilenceSec, tailSilenceSec: a.tailSilenceSec,
    trimmedSec: Math.max(0, a.durationSec - Math.max(0, endSec - startSec)),
    worthTrimming: endSec > startSec && (a.headSilenceSec > padSec + 0.05 || a.tailSilenceSec > padSec + 0.05),
  };
}

/* Return a head/tail-silence-trimmed copy, or the original buffer
   when there is nothing worth trimming / no buffer factory exists.
   createBuffer(channels, length, sampleRate) is injectable; the
   AudioBuffer constructor is used when available. */
export function trimClip(buffer, { createBuffer = null, silenceThreshold = 0.01, padSec = 0.05 } = {}) {
  const plan = clipTrimPlan(buffer, { silenceThreshold, padSec });
  if (!buffer || !plan.worthTrimming) return { buffer, trimmed: false, ...plan };
  const sr = buffer.sampleRate || 44100;
  const start = Math.floor(plan.startSec * sr);
  const end = Math.min(buffer.length, Math.ceil(plan.endSec * sr));
  if (end - start < Math.round(sr * 0.05)) return { buffer, trimmed: false, ...plan };
  let out = null;
  try {
    out = createBuffer
      ? createBuffer(buffer.numberOfChannels, end - start, sr)
      : new AudioBuffer({ length: end - start, numberOfChannels: buffer.numberOfChannels, sampleRate: sr });
  } catch { return { buffer, trimmed: false, ...plan }; }
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    const slice = buffer.getChannelData(ch).subarray(start, end);
    if (typeof out.copyToChannel === 'function') out.copyToChannel(slice, ch);
    else out.getChannelData(ch).set(slice);
  }
  return { buffer: out, trimmed: true, ...plan };
}

/* Pacing lower bound for a voice batch (audit B-08): with per-entry
   start intervals, starts proceed at sum(1/interval). One Gemini key
   (21s) voicing 27 lines is ~9 minutes before request time — the UI
   should say so instead of looking hung. */
export function estimateBatchPacingMs(count, intervalsMs) {
  const intervals = (intervalsMs || []).filter((n) => Number.isFinite(n) && n > 0);
  if (!intervals.length || !count || count <= 1) return 0;
  const ratePerMs = intervals.reduce((sum, n) => sum + 1 / n, 0);
  return Math.round((count - 1) / ratePerMs);
}

function b64ToBytes(b64) {
  const bin = atob(b64); const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i);
  return u;
}
function pcmToWav(pcm, rate = 24000) {
  const h = new ArrayBuffer(44); const v = new DataView(h);
  const w = (o, s) => { for (let i = 0; i < s.length; i += 1) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true);
  v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length); out.set(new Uint8Array(h), 0); out.set(pcm, 44);
  return out;
}

function audioBufferFromBase64(b64, mimeType) {
  let bytes = b64ToBytes(b64);
  const isWav = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  if (!isWav) {
    const m = String(mimeType || '').match(/rate=(\d+)/);
    bytes = pcmToWav(bytes, m ? +m[1] : 24000);
  }
  return bytes.buffer;
}

const abortError = () => { const e = new Error('Aborted'); e.name = 'AbortError'; e.code = 'ABORTED'; return e; };

export function createTtsEngine({
  getKeys,
  callPool = null,
  callDirectAzure = null,
  resolveVoice = null,
  fetchImpl = (...a) => fetch(...a),
  sleepImpl = (ms) => new Promise((r) => { setTimeout(r, ms); }),
  nowImpl = () => Date.now(),
  models = TTS_MODELS,
  minIntervalMs = TTS_MIN_INTERVAL_MS,
  azureMinIntervalMs = AZURE_TTS_MIN_INTERVAL_MS,
  poolMinIntervalMs = POOL_TTS_MIN_INTERVAL_MS,
  maxWaitMs = MAX_WAIT_MS,
  timeoutMs = REQUEST_TIMEOUT_MS,
  maxChunkChars = TTS_MAX_CHUNK_CHARS,
  maxTextChars = TTS_MAX_TEXT_CHARS,
  sharedState = null,
} = {}) {
  // Main + per-provider engines over the same physical keys share
  // parked/pacing state (audit-2 #10) instead of pacing independently.
  const parkedUntil = (sharedState && sharedState.parkedUntil) || new Map(); // key -> epoch ms
  const nextStartAt = (sharedState && sharedState.nextStartAt) || new Map(); // key -> epoch ms (pacing)
  const parkReasons = (sharedState && sharedState.parkReasons) || new Map(); // key -> {reason, until}
  // Park with a reason so a later line that never gets to try a key can
  // still report WHY and WHEN to retry (audit B-08), instead of a
  // generic TTS_FAILED.
  const park = (entry, ms, reason) => {
    const until = nowImpl() + ms;
    parkedUntil.set(entryId(entry), until);
    parkReasons.set(entryId(entry), { reason, until });
  };
  let workingModel = null;
  let workingFormat = 'new';
  let rrCursor = 0;
  const providerOf = (entry) => entry.providerId || 'gemini';
  const entryId = (entry) => entry.id || `${providerOf(entry)}:${entry.key || 'pool'}`;
  const isPool = (entry) => entry.source === 'pool';
  const providerLabel = (entry) => (providerOf(entry) === 'azure' ? 'Azure' : 'Gemini');
  const voiceForEntry = (entry, voice) => (resolveVoice ? resolveVoice(providerOf(entry), voice) : voice);

  async function sleepAbortable(ms, signal) {
    if (ms <= 0) return;
    if (signal && signal.aborted) throw abortError();
    let onAbort;
    try {
      await Promise.race([
        sleepImpl(ms),
        new Promise((_, reject) => {
          if (!signal) return;
          onAbort = () => reject(abortError());
          signal.addEventListener('abort', onAbort, { once: true });
        }),
      ]);
    } finally {
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
    }
    if (signal && signal.aborted) throw abortError();
  }

  // Pick the next usable key, waiting for pacing/parking only when the
  // wait is short. Returns { entry, index, total } or throws typed error.
  async function pickKey(entries, signal, onNote, tried) {
    for (;;) {
      const now = nowImpl();
      let best = null;
      for (let i = 0; i < entries.length; i += 1) {
        const idx = (rrCursor + i) % entries.length;
        const entry = entries[idx];
        if (tried.has(entryId(entry))) continue;
        const readyAt = Math.max(parkedUntil.get(entryId(entry)) || 0, nextStartAt.get(entryId(entry)) || 0);
        if (!best || readyAt < best.readyAt) best = { entry, idx, readyAt };
      }
      if (!best) return null;
      const wait = best.readyAt - now;
      if (wait <= 0) {
        rrCursor = (best.idx + 1) % entries.length;
        // Reserve the pacing slot synchronously at pick time: two
        // workers in the same tick must not both take the same single
        // entry before callOnce sets nextStartAt (audit-2 #10).
        const interval = isPool(best.entry) ? poolMinIntervalMs
          : providerOf(best.entry) === 'azure' ? azureMinIntervalMs : minIntervalMs;
        nextStartAt.set(entryId(best.entry), now + interval);
        return best;
      }
      if (wait > maxWaitMs) {
        // All remaining keys parked long: report when/why so the
        // caller error is specific (audit B-08), not generic.
        const parkedAt = parkedUntil.get(entryId(best.entry)) || 0;
        const reason = parkedAt >= (nextStartAt.get(entryId(best.entry)) || 0)
          ? ((parkReasons.get(entryId(best.entry)) || {}).reason || 'parked')
          : 'pacing';
        return { parked: true, entry: best.entry, idx: best.idx, readyAt: best.readyAt, waitMs: wait, reason };
      }
      if (onNote) onNote(`Voice rate limit — retrying in ${Math.ceil(wait / 1000)}s…`);
      // eslint-disable-next-line no-await-in-loop
      await sleepAbortable(wait, signal);
    }
  }

  async function callOnce(entry, model, fmt, text, voice, style, signal) {
    const part = fmt === 'new'
      ? { text, ...(style ? { speech_metadata: { style } } : {}) }
      : { text: style ? `Say ${style}: ${text}` : text };
    const voiceConfig = fmt === 'new' ? { voice } : { prebuiltVoiceConfig: { voiceName: voice } };
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    const onAbort = () => ctl.abort();
    if (signal) {
      if (signal.aborted) { clearTimeout(timer); throw abortError(); }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      nextStartAt.set(entryId(entry), nowImpl() + minIntervalMs);
      const res = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          signal: ctl.signal,
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': entry.key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [part] }],
            generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig } },
          }),
        },
      );
      return res;
    } catch (err) {
      if (signal && signal.aborted) throw abortError();
      const e = new Error(err && err.name === 'AbortError' ? 'Voice request timed out' : `Voice request failed: ${(err && err.message) || err}`);
      e.code = err && err.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK';
      throw e;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  // One vault attempt: the server picks a healthy pooled key for the
  // entry's provider, switches across pooled keys on quota/auth
  // failure, and returns only audio. Throws typed errors
  // (status/code/retryAfterMs/poolHealthy) from the injected caller.
  async function callPoolOnce(entry, text, voice, style, signal) {
    if (!callPool) {
      const e = new Error('Vault voice is unavailable.');
      e.code = 'pool-unavailable';
      throw e;
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    const onAbort = () => ctl.abort();
    if (signal) {
      if (signal.aborted) { clearTimeout(timer); throw abortError(); }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      nextStartAt.set(entryId(entry), nowImpl() + poolMinIntervalMs);
      return await callPool(text, voiceForEntry(entry, voice), style, ctl.signal, providerOf(entry));
    } catch (err) {
      if (signal && signal.aborted) throw abortError();
      if (err && err.name === 'AbortError' && !err.code) {
        const e = new Error('Voice request timed out');
        e.code = 'TIMEOUT';
        throw e;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  // One own/admin Azure attempt via the authenticated server relay.
  // The composite key travels once per line; the server stores/logs
  // nothing and returns only audio.
  async function callDirectAzureOnce(entry, text, voice, style, signal) {
    if (!callDirectAzure) {
      const e = new Error('Azure voice relay is unavailable.');
      e.code = 'pool-unavailable';
      throw e;
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    const onAbort = () => ctl.abort();
    if (signal) {
      if (signal.aborted) { clearTimeout(timer); throw abortError(); }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      nextStartAt.set(entryId(entry), nowImpl() + azureMinIntervalMs);
      return await callDirectAzure(entry.key, text, voiceForEntry(entry, voice), style, ctl.signal);
    } catch (err) {
      if (signal && signal.aborted) throw abortError();
      if (err && err.name === 'AbortError' && !err.code) {
        const e = new Error('Voice request timed out');
        e.code = 'TIMEOUT';
        throw e;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  // One provider request for one (already chunk-sized) text.
  async function ttsOnce(text, voice, style, signal, onNote) {
    const seenEntry = new Set();
    const entries = (getKeys() || []).filter((e) => e && (e.key || isPool(e)))
      .filter((e) => { const id = entryId(e); if (seenEntry.has(id)) return false; seenEntry.add(id); return true; });
    if (!entries.length) { const e = new Error('NO_KEY'); e.code = 'NO_KEY'; throw e; }
    const tried = new Set();
    let lastErr = null;
    let sawQuota = false;
    let sawAuth = false;
    let quotaRetries = 0;
    let parkedInfo = null;

    for (;;) {
      // eslint-disable-next-line no-await-in-loop
      const picked = await pickKey(entries, signal, onNote, tried);
      if (picked && picked.parked) { parkedInfo = picked; break; }
      if (!picked) {
        // Every key tried and at least one was rate-limited: if the
        // shortest park ends soon, wait it out and retry this same line
        // instead of failing it (single-key users keep moving, slowly).
        const now = nowImpl();
        const waits = entries
          .map((e) => (parkedUntil.get(entryId(e)) || 0) - now)
          .filter((w) => w > 0 && w <= maxWaitMs);
        if (sawQuota && waits.length && quotaRetries < 2) {
          quotaRetries += 1;
          const wait = Math.min(...waits);
          if (onNote) onNote(`All keys rate-limited — retrying this line in ${Math.ceil(wait / 1000)}s…`);
          // eslint-disable-next-line no-await-in-loop
          await sleepAbortable(wait, signal);
          tried.clear();
          continue;
        }
        break;
      }
      const { entry, idx } = picked;
      tried.add(entryId(entry));
      if (isPool(entry)) {
        try {
          // eslint-disable-next-line no-await-in-loop
          const r = await callPoolOnce(entry, text, voice, style, signal);
          if (onNote && r && r.poolTried > 1) {
            onNote(`One vault ${providerLabel(entry)} key is out of quota — voiced with the next vault key…`);
          }
          return audioBufferFromBase64(r.audioBase64, r.mimeType);
        } catch (err) {
          if (err.code === 'ABORTED') throw err;
          lastErr = err;
          const code = err.code || '';
          const moreVault = Number(err.poolHealthy) > 0;
          if (code === 'pool-quota' || code === 'no-pool-key' || err.status === 429) {
            sawQuota = true;
            // More healthy vault keys remain (server tried only its
            // per-request cap): park briefly so the next line reaches
            // the next vault keys. None remain: park until the
            // server's next-key time (capped) instead of hammering.
            const parkMs = moreVault
              ? 2000
              : Math.min(Math.max(Number(err.retryAfterMs) || PARK_RATE_MS, 2000), PARK_DAILY_MS);
            park(entry, parkMs, 'quota');
            if (onNote && entries.length > 1) {
              onNote(`Vault ${providerLabel(entry)} keys are out of quota — switching to the next source…`);
            }
          } else if (code === 'pool-disabled' || code === 'provider-disabled' || code === 'pool-unavailable' || code === 'unauthenticated' || code === 'pool-plan-required') {
            // NOTE: this branch must stay ABOVE the 401/403 auth branch
            // below — pool-plan-required and provider-disabled are
            // HTTP 403 but are not key-auth failures.
            // Vault cannot serve this session at all (disabled, signed
            // out, or free plan — vault voice is Pro/included only):
            // park it for the session and let direct keys carry the
            // batch. Never hang, never silently stop.
            park(entry, PARK_AUTH_MS, 'disabled');
            if (code === 'pool-plan-required' && onNote && entries.length > 1) {
              onNote('Vault voice is Pro/included only — continuing with your own/admin key…');
            }
          } else if (code === 'pool-auth' || err.status === 401 || err.status === 403) {
            sawAuth = true;
            park(entry, (moreVault ? 2000 : PARK_AUTH_MS), 'auth');
            if (onNote && entries.length > 1) onNote(`Vault ${providerLabel(entry)} key rejected — switching to the next source…`);
          } else {
            park(entry, 15000, 'error');
          }
          if (signal && signal.aborted) throw abortError();
          continue;
        }
      }
      if (providerOf(entry) === 'azure') {
        try {
          // eslint-disable-next-line no-await-in-loop
          const r = await callDirectAzureOnce(entry, text, voice, style, signal);
          return audioBufferFromBase64(r.audioBase64, r.mimeType);
        } catch (err) {
          if (err.code === 'ABORTED') throw err;
          lastErr = err;
          const code = err.code || '';
          if (code === 'direct-quota' || err.status === 429) {
            sawQuota = true;
            const monthly = /quota|monthly|allowance|exceeded/i.test(String(err.message || ''));
            const parkMs = monthly
              ? PARK_DAILY_MS
              : Math.min(Math.max(Number(err.retryAfterMs) || PARK_RATE_MS, 2000), PARK_DAILY_MS);
            park(entry, parkMs, 'quota');
            if (onNote && entries.length > 1) {
              onNote(`An Azure key hit its quota/rate limit — switching to the next key/source (${idx + 1}/${entries.length})…`);
            }
          } else if (code === 'provider-disabled' || code === 'pool-unavailable' || code === 'unauthenticated') {
            park(entry, PARK_AUTH_MS, 'disabled');
          } else if (code === 'direct-auth' || err.status === 401 || err.status === 403) {
            sawAuth = true;
            park(entry, PARK_AUTH_MS, 'auth');
            if (onNote && entries.length > 1) onNote('An Azure key was rejected (key/region mismatch?) — switching to the next key/source…');
          } else {
            park(entry, 15000, 'error');
          }
          if (signal && signal.aborted) throw abortError();
          continue;
        }
      }
      const wm = workingModel;
      const modelList = wm ? [wm, ...models.filter((m) => m !== wm)] : models;
      let keyDone = false;
      // Retry cap (audit C-6): a 400/no-audio reply used to burn up to
      // 6 requests per key (2 formats × 3 models, pacing ignored).
      // Now: at most 2 bad-request attempts per key (both formats on
      // the first model), then switch key. 404 (model unavailable)
      // may still walk the model list, capped at 4 requests total.
      let badAttempts = 0;
      let totalAttempts = 0;
      for (const model of modelList) {
        if (keyDone) break;
        for (const fmt of workingFormat === 'new' ? ['new', 'old'] : ['old', 'new']) {
          if (totalAttempts >= 4) { keyDone = true; break; }
          if (totalAttempts > 0) {
            // Format/model retries on the same key obey pacing too —
            // they used to fire immediately (audit-2 #10).
            const paceWait = (nextStartAt.get(entryId(entry)) || 0) - nowImpl();
            if (paceWait > 0 && paceWait <= maxWaitMs) {
              if (onNote) onNote(`Voice rate limit — retrying in ${Math.ceil(paceWait / 1000)}s…`);
              // eslint-disable-next-line no-await-in-loop
              await sleepAbortable(paceWait, signal);
            }
          }
          totalAttempts += 1;
          let res;
          try {
            // eslint-disable-next-line no-await-in-loop
            res = await callOnce(entry, model, fmt, text, voice, style, signal);
          } catch (err) {
            if (err.code === 'ABORTED') throw err;
            lastErr = err;
            keyDone = true; // timeout/network: switch key, don't hammer
            break;
          }
          if (res.ok) {
            // eslint-disable-next-line no-await-in-loop
            const j = await res.json().catch(() => ({}));
            const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
            const d = parts.find((x) => x.inlineData || x.inline_data);
            if (!d) { lastErr = new Error('No audio in reply'); badAttempts += 1; if (badAttempts >= 2) { keyDone = true; break; } continue; }
            const inl = d.inlineData || d.inline_data;
            let bytes = b64ToBytes(inl.data);
            const mime = String(inl.mimeType || inl.mime_type || '');
            const isWav = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
            if (!isWav) { const m = mime.match(/rate=(\d+)/); bytes = pcmToWav(bytes, m ? +m[1] : 24000); }
            workingModel = model; workingFormat = fmt;
            return bytes.buffer;
          }
          // eslint-disable-next-line no-await-in-loop
          const body = await res.text().catch(() => '');
          lastErr = new Error(`${res.status} ${body.slice(0, 160)}`);
          if (res.status === 429 || res.status === 503) {
            sawQuota = true;
            const hint = parseRetryHintMs(body)
              || parseRetryHintMs(res.headers && res.headers.get && res.headers.get('retry-after'));
            const parkMs = isDailyQuotaText(body) ? PARK_DAILY_MS : Math.max(PARK_RATE_MS, (hint || 0) + 2000);
            park(entry, parkMs, 'quota');
            if (onNote && entries.length > 1) {
              onNote(`A Gemini key is out of quota (${res.status}) — switching to the next key (${idx + 1}/${entries.length})…`);
            }
            keyDone = true;
            break;
          }
          if (res.status === 401 || res.status === 403) {
            sawAuth = true;
            park(entry, PARK_AUTH_MS, 'auth');
            if (onNote && entries.length > 1) onNote('A Gemini key was rejected — switching to the next key…');
            keyDone = true;
            break;
          }
          if (res.status === 404) break; // model unavailable → next model, same key
          // 400 etc: try the other format once, then switch key —
          // never walk every model with a malformed request.
          badAttempts += 1;
          if (badAttempts >= 2) { keyDone = true; break; }
        }
      }
      // loop: pick next key (tried set prevents reusing this one now;
      // pacing/parking in pickKey handles later lines)
      if (signal && signal.aborted) throw abortError();
    }

    // Retry ETA from the earliest-ready entry, whether this line
    // tried a key or found every key already parked (audit B-08:
    // later lines used to fail with a generic TTS_FAILED and no
    // retry time even though the park expiry was known).
    const now = nowImpl();
    const earliestReady = Math.min(...entries.map((e) => Math.max(parkedUntil.get(entryId(e)) || 0, nextStartAt.get(entryId(e)) || 0)));
    const retryAfterMs = Math.max(0, earliestReady - now);
    const parkedReason = parkedInfo ? parkedInfo.reason : null;
    const isQuota = sawQuota || parkedReason === 'quota';
    const isAuth = sawAuth || parkedReason === 'auth';
    const retryNote = retryAfterMs > 1000 ? ` Retry in about ${formatRetryWait(retryAfterMs)}.` : '';
    const err = new Error(
      isQuota
        ? `All voice keys are out of quota (429).${retryNote} Or add more Gemini/Azure keys in API Settings — more keys means it keeps switching. (সব key-র quota শেষ।)`
        : isAuth
          ? `Voice key rejected (401/403). Check the Gemini/Azure key (and Azure region) in API settings.${retryNote}`
          : parkedInfo
            ? `All voice keys are parked (${parkedReason === 'disabled' ? 'voice source unavailable/disabled — check API settings' : 'rate limit'}).${retryNote}`
            : (lastErr ? lastErr.message : 'Voice generation failed'),
    );
    err.code = isQuota ? 'QUOTA_ALL' : isAuth ? 'AUTH_ALL' : parkedInfo ? 'PARKED_ALL' : 'TTS_FAILED';
    err.retryAfterMs = retryAfterMs;
    err.retryAt = retryAfterMs ? now + retryAfterMs : null;
    err.parked = !!parkedInfo || retryAfterMs > maxWaitMs;
    if (parkedInfo && onNote) onNote(`All voice keys are parked — retry in about ${formatRetryWait(retryAfterMs)}…`);
    throw err;
  }

  // tts(text, voice, style, signal, onNote) -> ArrayBuffer (WAV).
  // Long lines are chunked at sentence boundaries and joined
  // (audit B-16); empty/absurd lines fail before spending quota.
  async function tts(text, voice, style, signal, onNote) {
    const clean = String(text || '').trim();
    if (!clean) { const e = new Error('Nothing to voice — the line is empty.'); e.code = 'EMPTY_TEXT'; throw e; }
    if (maxTextChars && clean.length > maxTextChars) {
      const e = new Error(`This line is too long to voice (${clean.length.toLocaleString('en-US')} characters, limit ${maxTextChars.toLocaleString('en-US')}) — split it into shorter scenes.`);
      e.code = 'TEXT_TOO_LONG'; throw e;
    }
    const chunks = chunkTtsText(clean, maxChunkChars);
    if (chunks.length <= 1) return ttsOnce(clean, voice, style, signal, onNote);
    if (onNote) onNote(`Long line — voicing in ${chunks.length} parts…`);
    const parts = [];
    for (let i = 0; i < chunks.length; i += 1) {
      if (signal && signal.aborted) throw abortError();
      if (onNote) onNote(`Voicing long line, part ${i + 1}/${chunks.length}…`);
      // Sequential on purpose: order is the dialogue order, and
      // pacing/rotation inside ttsOnce spreads the parts over keys.
      // eslint-disable-next-line no-await-in-loop
      parts.push(await ttsOnce(chunks[i], voice, style, signal, onNote));
    }
    return concatWavBuffers(parts);
  }

  const currentEntries = () => {
    const seen = new Set();
    return (getKeys() || []).filter((e) => e && (e.key || isPool(e)))
      .filter((e) => { const id = entryId(e); if (seen.has(id)) return false; seen.add(id); return true; });
  };
  const intervalOf = (entry) => (isPool(entry) ? poolMinIntervalMs
    : providerOf(entry) === 'azure' ? azureMinIntervalMs : minIntervalMs);

  return {
    tts,
    _parkedUntil: parkedUntil,
    // Pacing lower bound for voicing `count` lines with the current
    // keys (audit B-08 ETA). ms is null when no key is available.
    estimateBatchMs(count) {
      const entries = currentEntries();
      if (!entries.length) return { ms: null, entries: 0 };
      return { ms: estimateBatchPacingMs(count, entries.map(intervalOf)), entries: entries.length };
    },
    // Milliseconds until the earliest key can start (0 = now,
    // null = no keys). Lets the UI show a retry ETA up front.
    nextRetryMs() {
      const entries = currentEntries();
      if (!entries.length) return null;
      const now = nowImpl();
      return Math.max(0, Math.min(...entries.map((e) => Math.max(parkedUntil.get(entryId(e)) || 0, nextStartAt.get(entryId(e)) || 0))) - now);
    },
    // Parked state without any key material.
    parkedSnapshot() {
      const now = nowImpl();
      return currentEntries().map((e) => ({
        provider: providerOf(e),
        source: e.source || 'user',
        reason: (parkReasons.get(entryId(e)) || {}).reason || null,
        retryAfterMs: Math.max(0, Math.max(parkedUntil.get(entryId(e)) || 0, nextStartAt.get(entryId(e)) || 0) - now),
      }));
    },
  };
}

// Batch runner: a failed item NEVER stops the batch (except NO_KEY,
// where every item would fail identically, explicit user stop, or all
// keys parked long — audit B-08: remaining items then stay *pending*
// with a retry ETA instead of each "failing" instantly against parked
// keys with a misleading message).
// onProgress({done, failed, pending, total, item, error, elapsedMs,
// etaMs}) after each item; etaMs is a rate-based estimate (null until
// the first item finishes). onSuccess(item) fires only for real
// successes — the only place a future credit charge may hook in.
// Additive options: parkedShortCircuitMs (default 90s; Infinity
// disables), nowImpl (injectable clock for tests/ETA).
export async function runVoiceBatch(items, makeOne, { concurrency = 2, shouldStop = () => false, onProgress, onSuccess, parkedShortCircuitMs = 90000, nowImpl = () => Date.now() } = {}) {
  const queue = [...items];
  const total = items.length;
  const startedAt = nowImpl();
  let done = 0;
  let failed = 0;
  const failures = [];
  let noKey = false;
  let parked = null; // {code, retryAfterMs, retryAt}

  const etaMs = () => {
    const processed = done + failed;
    if (!processed || !queue.length) return queue.length ? null : 0;
    return Math.round(((nowImpl() - startedAt) / processed) * queue.length);
  };

  async function worker() {
    while (queue.length && !shouldStop() && !noKey && !parked) {
      const item = queue.shift();
      try {
        // eslint-disable-next-line no-await-in-loop
        await makeOne(item);
        done += 1;
        if (onSuccess) onSuccess(item);
      } catch (err) {
        if (err && (err.code === 'NO_KEY' || err.message === 'NO_KEY')) {
          noKey = true;
          failures.push({ item, error: err });
          failed += 1;
        } else if (err && err.code === 'ABORTED') {
          queue.unshift(item); // user stopped: item stays pending, not failed
          return;
        } else {
          failed += 1;
          failures.push({ item, error: err });
          if (err && ['QUOTA_ALL', 'AUTH_ALL', 'PARKED_ALL'].includes(err.code)
            && Number(err.retryAfterMs) > parkedShortCircuitMs) {
            parked = { code: err.code, retryAfterMs: Number(err.retryAfterMs), retryAt: err.retryAt || null };
          }
        }
      }
      if (onProgress) {
        onProgress({
          done, failed, pending: queue.length, total, item,
          error: failures.length && failures[failures.length - 1].item === item
            ? failures[failures.length - 1].error : null,
          elapsedMs: nowImpl() - startedAt,
          etaMs: parked ? parked.retryAfterMs : etaMs(),
          parked: !!parked,
        });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, () => worker()));
  return {
    done,
    failed,
    pending: queue.length,
    total,
    failures,
    noKey,
    parked: !!parked,
    retryAfterMs: parked ? parked.retryAfterMs : null,
    retryAt: parked ? parked.retryAt : null,
    elapsedMs: nowImpl() - startedAt,
    etaMs: parked ? parked.retryAfterMs : etaMs(),
    stopped: shouldStop(),
    complete: done === total,
  };
}
