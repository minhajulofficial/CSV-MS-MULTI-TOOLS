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
  sharedState = null,
} = {}) {
  // Main + per-provider engines over the same physical keys share
  // parked/pacing state (audit-2 #10) instead of pacing independently.
  const parkedUntil = (sharedState && sharedState.parkedUntil) || new Map(); // key -> epoch ms
  const nextStartAt = (sharedState && sharedState.nextStartAt) || new Map(); // key -> epoch ms (pacing)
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
      if (wait > maxWaitMs) return null; // all remaining keys parked long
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

  // tts(text, voice, style, signal, onNote) -> ArrayBuffer (WAV)
  async function tts(text, voice, style, signal, onNote) {
    const seenEntry = new Set();
    const entries = (getKeys() || []).filter((e) => e && (e.key || isPool(e)))
      .filter((e) => { const id = entryId(e); if (seenEntry.has(id)) return false; seenEntry.add(id); return true; });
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
            const park = moreVault
              ? 2000
              : Math.min(Math.max(Number(err.retryAfterMs) || PARK_RATE_MS, 2000), PARK_DAILY_MS);
            parkedUntil.set(entryId(entry), nowImpl() + park);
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
            parkedUntil.set(entryId(entry), nowImpl() + PARK_AUTH_MS);
            if (code === 'pool-plan-required' && onNote && entries.length > 1) {
              onNote('Vault voice is Pro/included only — continuing with your own/admin key…');
            }
          } else if (code === 'pool-auth' || err.status === 401 || err.status === 403) {
            sawAuth = true;
            parkedUntil.set(entryId(entry), nowImpl() + (moreVault ? 2000 : PARK_AUTH_MS));
            if (onNote && entries.length > 1) onNote(`Vault ${providerLabel(entry)} key rejected — switching to the next source…`);
          } else {
            parkedUntil.set(entryId(entry), nowImpl() + 15000);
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
            const park = monthly
              ? PARK_DAILY_MS
              : Math.min(Math.max(Number(err.retryAfterMs) || PARK_RATE_MS, 2000), PARK_DAILY_MS);
            parkedUntil.set(entryId(entry), nowImpl() + park);
            if (onNote && entries.length > 1) {
              onNote(`An Azure key hit its quota/rate limit — switching to the next key/source (${idx + 1}/${entries.length})…`);
            }
          } else if (code === 'provider-disabled' || code === 'pool-unavailable' || code === 'unauthenticated') {
            parkedUntil.set(entryId(entry), nowImpl() + PARK_AUTH_MS);
          } else if (code === 'direct-auth' || err.status === 401 || err.status === 403) {
            sawAuth = true;
            parkedUntil.set(entryId(entry), nowImpl() + PARK_AUTH_MS);
            if (onNote && entries.length > 1) onNote('An Azure key was rejected (key/region mismatch?) — switching to the next key/source…');
          } else {
            parkedUntil.set(entryId(entry), nowImpl() + 15000);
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
            const park = isDailyQuotaText(body) ? PARK_DAILY_MS : Math.max(PARK_RATE_MS, (hint || 0) + 2000);
            parkedUntil.set(entryId(entry), nowImpl() + park);
            if (onNote && entries.length > 1) {
              onNote(`A Gemini key is out of quota (${res.status}) — switching to the next key (${idx + 1}/${entries.length})…`);
            }
            keyDone = true;
            break;
          }
          if (res.status === 401 || res.status === 403) {
            sawAuth = true;
            parkedUntil.set(entryId(entry), nowImpl() + PARK_AUTH_MS);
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

    const err = new Error(
      sawQuota
        ? 'All voice keys are out of quota (429). Try again later, or add more Gemini/Azure keys in API Settings — more keys means it keeps switching. (সব key-র quota শেষ।)'
        : sawAuth
          ? 'Voice key rejected (401/403). Check the Gemini/Azure key (and Azure region) in API settings.'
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
