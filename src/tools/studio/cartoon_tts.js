// Cartoon Story Maker — Gemini TTS engine with key rotation.
//
// Why this exists (2026-12-26): Bangla TTS among the site's enabled free
// providers is Gemini-only (Groq Orpheus = English/Arabic, Cloudflare
// Aura/MeloTTS = no Bangla, OpenRouter has no TTS endpoint), so provider
// switching cannot save a Bangla voice batch — KEY switching can. Gemini
// TTS free tier is ~3 requests/min and ~10 requests/day per key/project,
// so one key doing one request per dialogue line dies after a handful of
// lines. This engine therefore:
//   * rotates across every available Gemini key (user keys first, then
//     the admin key — order decided by the caller via buildAttemptPlan),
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
const PARK_RATE_MS = 65000; // 429 without a hint: park just over a minute
const PARK_DAILY_MS = 6 * 60 * 60 * 1000; // daily quota: park for hours
const PARK_AUTH_MS = 12 * 60 * 60 * 1000; // rejected key: park for session-ish
const MAX_WAIT_MS = 90000; // never sleep longer than this for one line
const REQUEST_TIMEOUT_MS = 90000;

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

const abortError = () => { const e = new Error('Aborted'); e.name = 'AbortError'; e.code = 'ABORTED'; return e; };

export function createTtsEngine({
  getKeys,
  fetchImpl = (...a) => fetch(...a),
  sleepImpl = (ms) => new Promise((r) => { setTimeout(r, ms); }),
  nowImpl = () => Date.now(),
  models = TTS_MODELS,
  minIntervalMs = TTS_MIN_INTERVAL_MS,
  maxWaitMs = MAX_WAIT_MS,
  timeoutMs = REQUEST_TIMEOUT_MS,
} = {}) {
  const parkedUntil = new Map(); // key -> epoch ms
  const nextStartAt = new Map(); // key -> epoch ms (pacing)
  let workingModel = null;
  let workingFormat = 'new';
  let rrCursor = 0;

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
        if (tried.has(entry.key)) continue;
        const readyAt = Math.max(parkedUntil.get(entry.key) || 0, nextStartAt.get(entry.key) || 0);
        if (!best || readyAt < best.readyAt) best = { entry, idx, readyAt };
      }
      if (!best) return null;
      const wait = best.readyAt - now;
      if (wait <= 0) { rrCursor = (best.idx + 1) % entries.length; return best; }
      if (wait > maxWaitMs) return null; // all remaining keys parked long
      if (onNote) onNote(`ভয়েসের rate limit — ${Math.ceil(wait / 1000)}s অপেক্ষা করে আবার চেষ্টা হচ্ছে…`);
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
      nextStartAt.set(entry.key, nowImpl() + minIntervalMs);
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

  // tts(text, voice, style, signal, onNote) -> ArrayBuffer (WAV)
  async function tts(text, voice, style, signal, onNote) {
    const entries = (getKeys() || []).filter((e) => e && e.key);
    if (!entries.length) { const e = new Error('NO_KEY'); e.code = 'NO_KEY'; throw e; }
    const tried = new Set();
    let lastErr = null;
    let sawQuota = false;
    let sawAuth = false;
    let quotaRetries = 0;

    for (;;) {
      // eslint-disable-next-line no-await-in-loop
      const picked = await pickKey(entries, signal, onNote, tried);
      if (!picked) {
        // Every key tried and at least one was rate-limited: if the
        // shortest park ends soon, wait it out and retry this same line
        // instead of failing it (single-key users keep moving, slowly).
        const now = nowImpl();
        const waits = entries
          .map((e) => (parkedUntil.get(e.key) || 0) - now)
          .filter((w) => w > 0 && w <= maxWaitMs);
        if (sawQuota && waits.length && quotaRetries < 2) {
          quotaRetries += 1;
          const wait = Math.min(...waits);
          if (onNote) onNote(`সব key rate-limited — ${Math.ceil(wait / 1000)}s অপেক্ষা করে এই লাইনটাই আবার চেষ্টা হচ্ছে…`);
          // eslint-disable-next-line no-await-in-loop
          await sleepAbortable(wait, signal);
          tried.clear();
          continue;
        }
        break;
      }
      const { entry, idx } = picked;
      tried.add(entry.key);
      const wm = workingModel;
      const modelList = wm ? [wm, ...models.filter((m) => m !== wm)] : models;
      let keyDone = false;
      for (const model of modelList) {
        if (keyDone) break;
        for (const fmt of workingFormat === 'new' ? ['new', 'old'] : ['old', 'new']) {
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
            if (!d) { lastErr = new Error('No audio in reply'); continue; }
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
            const park = isDailyQuotaText(body) ? PARK_DAILY_MS : Math.max(PARK_RATE_MS, (hint || 0) + 2000);
            parkedUntil.set(entry.key, nowImpl() + park);
            if (onNote && entries.length > 1) {
              onNote(`একটা Gemini key-তে quota শেষ (${res.status}) — পরের key-তে switch করা হচ্ছে (${idx + 1}/${entries.length})…`);
            }
            keyDone = true;
            break;
          }
          if (res.status === 401 || res.status === 403) {
            sawAuth = true;
            parkedUntil.set(entry.key, nowImpl() + PARK_AUTH_MS);
            if (onNote && entries.length > 1) onNote('একটা Gemini key rejected — পরের key-তে switch করা হচ্ছে…');
            keyDone = true;
            break;
          }
          if (res.status === 404) break; // model unavailable → next model, same key
          // 400 etc: try other format, then other model, then next key.
        }
      }
      // loop: pick next key (tried set prevents reusing this one now;
      // pacing/parking in pickKey handles later lines)
      if (signal && signal.aborted) throw abortError();
    }

    const err = new Error(
      sawQuota
        ? 'সব Gemini key-র voice quota শেষ (429)। কিছুক্ষণ পরে আবার চেষ্টা করুন, অথবা API Settings-এ আরও Gemini key যোগ করুন — key বেশি হলে switch করে চলতে থাকবে।'
        : sawAuth
          ? 'Gemini key rejected (401/403). Check the key in API settings.'
          : (lastErr ? lastErr.message : 'Voice generation failed'),
    );
    err.code = sawQuota ? 'QUOTA_ALL' : sawAuth ? 'AUTH_ALL' : 'TTS_FAILED';
    throw err;
  }

  return { tts, _parkedUntil: parkedUntil };
}

// Batch runner: a failed item NEVER stops the batch (except NO_KEY,
// where every item would fail identically, or explicit user stop).
// onProgress({done, failed, pending, total, item, error}) after each item.
// onSuccess(item) fires only for real successes — the only place a
// future credit charge may hook in.
export async function runVoiceBatch(items, makeOne, { concurrency = 2, shouldStop = () => false, onProgress, onSuccess } = {}) {
  const queue = [...items];
  const total = items.length;
  let done = 0;
  let failed = 0;
  const failures = [];
  let noKey = false;

  async function worker() {
    while (queue.length && !shouldStop() && !noKey) {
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
        }
      }
      if (onProgress) {
        onProgress({
          done, failed, pending: queue.length, total, item,
          error: failures.length && failures[failures.length - 1].item === item
            ? failures[failures.length - 1].error : null,
        });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, () => worker()));
  return {
    done,
    failed,
    pending: queue.length + (noKey ? 0 : 0),
    total,
    failures,
    noKey,
    stopped: shouldStop(),
    complete: done === total,
  };
}
