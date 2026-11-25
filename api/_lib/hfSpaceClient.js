// HuggingFace Space client for the PixelBoost AI upscaler — raw HTTP
// implementation of the Gradio 5 queue protocol (no gradio_client in
// Node; the original Python backend uses gradio_client, this is the
// same wire protocol it speaks).
//
// Space: minhajulofficial/pixelboost-upscaler, Gradio 5.25.0
// (verified live 2026-11-24 via GET /config: version 5.25.0,
// api_prefix /gradio_api, fn_index 2, api_name "upscale", queue on).
// The upload endpoint was verified live the same day (POST
// /gradio_api/upload returned 200 with ["/tmp/gradio/<hash>/probe.png"]
// for a 1x1 probe PNG — a file store only, no job was submitted and no
// inference ran).
//
// Protocol:
//   1. POST {origin}/gradio_api/upload — multipart `files` field.
//      Returns a JSON array of server-side paths, e.g.
//      ["/tmp/gradio/<hash>/image.png"].
//   2. POST {origin}/gradio_api/queue/join — JSON
//      { data: [imagePath, scale, model, face], event_data: null,
//        fn_index: 2, session_hash }. Returns { event_id }.
//   3. GET {origin}/gradio_api/queue/data?session_hash=..&event_id=..
//      — an SSE stream of `data: {...}` messages:
//        estimation { rank, queue_size } | process_starts |
//        process_generating | process_completed { output: { data: [
//        { path, url, orig_name, mime_type } ] }, success: true } |
//        process_failed { error } | heartbeat (ignored).
//      The result file is fetched from the Space as
//      {origin}<url> (or {origin}/gradio_api/file=<path>).
//
// The queue keeps the event alive server-side: if one poll's SSE read
// window expires, the client re-opens /queue/data with the same
// session_hash + event_id on the next poll (gradio_client does the same
// reconnect). The Space has concurrency_limit=1 and queue max_size=20,
// so a job may sit in `estimation` for a while — that is normal.
//
// All network calls take an injected fetchFn (default: global fetch)
// and are bounded by AbortController timeouts, so a sleeping Space
// (free CPU cold start is 30-60 s) surfaces as a typed error instead
// of hanging the serverless function.

const DEFAULT_SPACE = 'minhajulofficial/pixelboost-upscaler';
const FN_INDEX = 2;
// Serverless budget (vercel.json maxDuration: 60): the start request
// does upload + join + auth + Firestore, so the upload gets 40 s and
// the join 10 s — a cold Space wakes in ~30-40 s, a warm one answers
// in ~1 s. Longer would risk the 60 s function kill.
const UPLOAD_TIMEOUT_MS = 40000;
const JOIN_TIMEOUT_MS = 10000;

// Space env values mirror the original backend (PIXELBOOST_HF_SPACE):
// either a full origin (https://....hf.space) or an `owner/name` slug,
// which maps to https://<owner>-<name>.hf.space (the runtime host form
// from the HuggingFace API).
function spaceOrigin(space) {
  const raw = String(space || DEFAULT_SPACE).trim() || DEFAULT_SPACE;
  if (/^https?:\/\//i.test(raw)) return raw.replace(/\/+$/, '');
  const slug = raw.replace(/^\/+|\/+$/g, '');
  const parts = slug.split('/');
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `https://${parts[0]}-${parts[1]}.hf.space`;
  }
  return `https://${slug}.hf.space`;
}

function randomSessionHash() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = require('crypto').randomBytes(10);
  let out = '';
  for (const b of bytes) out += chars[b % chars.length];
  return out;
}

class HfError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'HfError';
    this.code = code;
  }
}

function defaultFetch() {
  if (typeof fetch === 'function') return fetch;
  throw new HfError('HF_SPACE_UNAVAILABLE', 'fetch is not available in this runtime.');
}

// Run fetchFn with an AbortController timeout. The timer is always
// cleared so a finished request never leaks a handle.
async function fetchWithTimeout(fetchFn, url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new HfError('HF_TIMEOUT', `HuggingFace Space request timed out (${timeoutMs} ms): ${url}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function uploadImageToSpace({ buffer, filename, mime, space, fetchFn, timeoutMs }) {
  const origin = spaceOrigin(space);
  const doFetch = fetchFn || defaultFetch();
  const form = new FormData();
  const type = mime || 'image/png';
  const blob = typeof Blob === 'function'
    ? new Blob([buffer], { type })
    : buffer;
  form.append('files', blob, filename || 'image.png');
  let res;
  try {
    res = await fetchWithTimeout(
      doFetch,
      `${origin}/gradio_api/upload`,
      { method: 'POST', body: form },
      timeoutMs || UPLOAD_TIMEOUT_MS,
    );
  } catch (err) {
    if (err instanceof HfError) throw err;
    throw new HfError('HF_SPACE_UNAVAILABLE', `Could not reach the HuggingFace Space: ${err.message}`);
  }
  if (!res.ok) {
    // A 503 from a sleeping Space is a wake-up, not a broken upload /
    // join: surface it as HF_SPACE_UNAVAILABLE so the route answers
    // 503 space-unavailable (and the client retries the start once)
    // instead of a generic 502.
    if (res.status === 503) {
      throw new HfError(
        'HF_SPACE_UNAVAILABLE',
        'HuggingFace Space is waking up (HTTP 503).',
      );
    }
    throw new HfError(
      'HF_UPLOAD_FAILED',
      `HuggingFace Space upload failed (HTTP ${res.status}).`,
    );
  }
  const paths = await res.json().catch(() => null);
  if (!Array.isArray(paths) || typeof paths[0] !== 'string' || !paths[0]) {
    throw new HfError('HF_UPLOAD_FAILED', 'HuggingFace Space returned an unexpected upload response.');
  }
  return paths[0];
}

async function joinSpaceQueue({ imagePath, scale, model, face, sessionHash, space, fetchFn, timeoutMs }) {
  const origin = spaceOrigin(space);
  const doFetch = fetchFn || defaultFetch();
  let res;
  try {
    res = await fetchWithTimeout(
      doFetch,
      `${origin}/gradio_api/queue/join`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: [imagePath, scale, model, face],
          event_data: null,
          fn_index: FN_INDEX,
          session_hash: sessionHash,
        }),
      },
      timeoutMs || JOIN_TIMEOUT_MS,
    );
  } catch (err) {
    if (err instanceof HfError) throw err;
    throw new HfError('HF_SPACE_UNAVAILABLE', `Could not reach the HuggingFace Space: ${err.message}`);
  }
  if (!res.ok) {
    if (res.status === 503) {
      throw new HfError(
        'HF_SPACE_UNAVAILABLE',
        'HuggingFace Space is waking up (HTTP 503).',
      );
    }
    throw new HfError(
      'HF_JOIN_FAILED',
      `HuggingFace Space queue join failed (HTTP ${res.status}).`,
    );
  }
  const body = await res.json().catch(() => null);
  if (!body || typeof body.event_id !== 'string' || !body.event_id) {
    throw new HfError('HF_JOIN_FAILED', 'HuggingFace Space returned no event id.');
  }
  return body.event_id;
}

// Pure SSE parser: feed it the accumulated stream text, it returns the
// parsed `data:` messages and the leftover partial tail (kept for the
// next chunk). Unknown/heartbeat messages are returned as-is; the
// caller filters by `msg`.
function parseSseEvents(text) {
  const events = [];
  let tail = text;
  let idx = tail.indexOf('\n\n');
  while (idx !== -1) {
    const block = tail.slice(0, idx);
    tail = tail.slice(idx + 2);
    for (const line of block.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload) continue;
      try {
        events.push(JSON.parse(payload));
      } catch {
        // A truncated JSON line at a chunk boundary is recovered by
        // the tail handling only when it spans blocks; ignore a
        // single unparseable line rather than failing the whole read.
      }
    }
    idx = tail.indexOf('\n\n');
  }
  return { events, tail };
}

function resolveSpaceFileUrl(fileData, origin) {
  if (!fileData || typeof fileData !== 'object') return null;
  if (typeof fileData.url === 'string' && fileData.url) {
    if (/^https?:\/\//i.test(fileData.url)) return fileData.url;
    return `${origin}${fileData.url.startsWith('/') ? '' : '/'}${fileData.url}`;
  }
  if (typeof fileData.path === 'string' && fileData.path) {
    return `${origin}/gradio_api/file=${fileData.path}`;
  }
  return null;
}

// Open the queue SSE stream for at most windowMs and report what
// happened. Returns one of:
//   { outcome: 'completed', outputUrl, fileName }
//   { outcome: 'failed', error }
//   { outcome: 'open', rank, queueSize } — still queued/running; the
//     caller polls again (re-opening the stream with the same ids).
//   { outcome: 'lost' } — the stream ended with no terminal event
//     (event expired, Space restarted); the job cannot be recovered.
// onEvent, when given, is called for every parsed message (progress).
async function readSpaceQueue({ sessionHash, eventId, space, fetchFn, windowMs, onEvent }) {
  const origin = spaceOrigin(space);
  const doFetch = fetchFn || defaultFetch();
  const url =
    `${origin}/gradio_api/queue/data?session_hash=${encodeURIComponent(sessionHash)}` +
    `&event_id=${encodeURIComponent(eventId)}`;
  const controller = new AbortController();
  // The window is enforced by racing every await against a promise that
  // resolves when the window expires — not only by aborting the fetch
  // signal. A fetch that ignores the signal (or a stalled stream) must
  // still return within windowMs: the window, not the Space, bounds the call.
  const WINDOW = Symbol('window-expired');
  let timer;
  const windowPromise = new Promise((resolve) => {
    timer = setTimeout(() => { try { controller.abort(); } catch (_) { /* ignore */ } resolve(WINDOW); }, windowMs);
  });
  let lastRank = null;
  let lastQueueSize = null;
  try {
    const res = await Promise.race([
      doFetch(url, {
        method: 'GET',
        headers: { Accept: 'text/event-stream' },
        signal: controller.signal,
      }),
      windowPromise,
    ]);
    if (res === WINDOW) return { outcome: 'open', rank: lastRank, queueSize: lastQueueSize };
    if (!res.ok) {
      if (res.status === 503) {
        throw new HfError('HF_SPACE_UNAVAILABLE', 'HuggingFace Space is waking up (HTTP 503).');
      }
      throw new HfError('HF_EVENT_LOST', `HuggingFace Space queue stream failed (HTTP ${res.status}).`);
    }
    const reader = res.body && typeof res.body.getReader === 'function'
      ? res.body.getReader()
      : null;
    if (!reader) {
      // No streaming body (mocked non-stream response): read it whole.
      const text = await res.text();
      const { events } = parseSseEvents(text);
      for (const ev of events) {
        if (typeof onEvent === 'function') onEvent(ev);
        const done = handleQueueEvent(ev, origin);
        if (done) return done;
        if (ev && ev.msg === 'estimation') {
          if (typeof ev.rank === 'number') lastRank = ev.rank;
          if (typeof ev.queue_size === 'number') lastQueueSize = ev.queue_size;
        }
      }
      return { outcome: 'lost' };
    }
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      let chunk;
      try {
        chunk = await Promise.race([reader.read(), windowPromise]);
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { outcome: 'open', rank: lastRank, queueSize: lastQueueSize };
        }
        throw new HfError('HF_EVENT_LOST', `HuggingFace Space queue stream broke: ${err.message}`);
      }
      if (chunk === WINDOW) {
        try { reader.cancel().catch(() => {}); } catch (_) { /* ignore */ }
        return { outcome: 'open', rank: lastRank, queueSize: lastQueueSize };
      }
      if (chunk.done) return { outcome: 'lost' };
      buf += decoder.decode(chunk.value, { stream: true });
      const { events, tail } = parseSseEvents(buf);
      buf = tail;
      for (const ev of events) {
        if (typeof onEvent === 'function') onEvent(ev);
        const done = handleQueueEvent(ev, origin);
        if (done) return done;
        if (ev && ev.msg === 'estimation') {
          if (typeof ev.rank === 'number') lastRank = ev.rank;
          if (typeof ev.queue_size === 'number') lastQueueSize = ev.queue_size;
        }
      }
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return { outcome: 'open', rank: lastRank, queueSize: lastQueueSize };
    }
    if (err instanceof HfError) throw err;
    throw new HfError('HF_SPACE_UNAVAILABLE', `Could not read the HuggingFace Space queue: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

function handleQueueEvent(ev, origin) {
  if (!ev || typeof ev !== 'object') return null;
  if (ev.msg === 'process_completed') {
    const data = ev.output && Array.isArray(ev.output.data) ? ev.output.data[0] : null;
    const outputUrl = resolveSpaceFileUrl(data, origin);
    if (!outputUrl) {
      return { outcome: 'failed', error: 'AI upscaling finished but returned no image.' };
    }
    return {
      outcome: 'completed',
      outputUrl,
      fileName: (data && data.orig_name) || 'upscaled.png',
    };
  }
  if (ev.msg === 'process_failed') {
    const detail = ev.error || (ev.output && ev.output.error) || 'AI upscaling failed on the HuggingFace Space.';
    return { outcome: 'failed', error: String(detail) };
  }
  return null;
}

module.exports = {
  DEFAULT_SPACE,
  FN_INDEX,
  UPLOAD_TIMEOUT_MS,
  JOIN_TIMEOUT_MS,
  HfError,
  spaceOrigin,
  randomSessionHash,
  uploadImageToSpace,
  joinSpaceQueue,
  parseSseEvents,
  resolveSpaceFileUrl,
  readSpaceQueue,
};
