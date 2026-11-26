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
//      { data: [imageFileData, scale, model, face], event_data: null,
//        fn_index: 2, session_hash }. Returns { event_id }.
//      The image MUST be a FileData object
//      { path, meta: { _type: "gradio.FileData" }, ... }, NOT a bare
//      string path: the Space's Image input declares an ImageData
//      object in /config, and preprocess_image dereferences
//      payload.url / payload.path — a bare string raises AttributeError
//      in input preprocessing, before upscale() ever runs. That is a
//      plain (non-gr.Error) exception, so with the Space's
//      show_error=false (live /config) the queue reports it as
//      process_completed { success: false, output: { error: null } }
//      — no reason anywhere in the event. The official gradio_client
//      likewise wraps every filepath in handle_file; a bare string is
//      not a supported input shape. (Batch 2 live failure 2026-11-26:
//      every job failed exactly this way — see handleQueueEvent.)
//   3. GET {origin}/gradio_api/queue/data?session_hash=..&event_id=..
//      — an SSE stream of `data: {...}` messages:
//        estimation { rank, queue_size } | process_starts |
//        process_generating | process_completed { output: { data: [
//        { path, url, orig_name, mime_type } ] }, success: true } |
//        process_completed { success: false, output: { error } } |
//        process_failed { error } | unexpected_error { message } |
//        heartbeat (ignored).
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

// The image input as the Space expects it: a FileData object, the
// shape the official gradio_client sends (handle_file) and the shape
// the Space's own /config declares for its Image input (ImageData:
// path/url/size/orig_name/mime_type/is_stream/meta, "For input,
// either path or url must be provided"). `path` is the server-side
// path returned by /gradio_api/upload; `orig_name` / `mime_type` are
// included when the caller knows them. A bare string path is NOT sent:
// Gradio's preprocess_image reads payload.url / payload.path off the
// payload object, so a string crashes input preprocessing with an
// AttributeError on every job (see the join comment above).
function imageFileData(imagePath, filename, mimeType) {
  const fileData = { path: imagePath, meta: { _type: 'gradio.FileData' } };
  if (typeof filename === 'string' && filename) fileData.orig_name = filename;
  if (typeof mimeType === 'string' && mimeType) fileData.mime_type = mimeType;
  return fileData;
}

async function joinSpaceQueue({ imagePath, scale, model, face, sessionHash, space, fetchFn, timeoutMs, filename, mime }) {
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
          data: [imageFileData(imagePath, filename, mime), scale, model, face],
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
    // Gradio answers a full queue (max_size=20) with 429, or with a
    // body naming the queue as full — either way it is NOT a broken
    // Space, it is "try later", and the client must say so instead
    // of the generic 502 space-error.
    let bodyText = '';
    try {
      bodyText = typeof res.text === 'function' ? await res.text() : '';
    } catch {
      bodyText = '';
    }
    if (res.status === 429 || /queue[^.]{0,40}full|full[^.]{0,40}queue/i.test(String(bodyText))) {
      throw new HfError(
        'HF_QUEUE_FULL',
        'The AI queue is full — please try again in a few minutes.',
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
  // String-form file reference (seen in the wild in sse_v3 clients):
  // either a full URL or a server-side path ("/tmp/gradio/.../x.png").
  if (typeof fileData === 'string' && fileData) {
    if (/^https?:\/\//i.test(fileData)) return fileData;
    return `${origin}/gradio_api/file=${fileData}`;
  }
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

// The raw event, truncated, for diagnosis: when a completion cannot be
// resolved to a file URL the caller stores this in the job doc and the
// server log, so the next failure names the shape that arrived instead
// of the generic "finished but returned no image". 2,000 chars keeps
// the job doc small while holding the whole output payload.
function rawEventSummary(ev) {
  try {
    return JSON.stringify(ev).slice(0, 2000);
  } catch {
    return String(ev).slice(0, 2000);
  }
}

// Pull the real failure reason out of a Gradio queue event, wherever
// this Gradio version puts it. Gradio's queue sends a failed job as
// process_completed { success: false, output: error_payload(err,
// show_error), title } (queueing.py) — and error_payload returns
// {"error": null} for a plain (non-gr.Error) exception when the Space
// runs show_error=false, which the live Space does (/config). So the
// reason, when one exists at all, can sit in any of:
//   ev.error / ev.output.error        (gr.Error text, or show_error=true)
//   ev.message / ev.output.message    (unexpected_error carries `message`)
//   ev.detail / ev.output.detail      (defensive; other queue shapes)
//   ev.title / ev.output.title        (AppError title; the queue's
//                                       default title is just "Error",
//                                       which names nothing — skipped)
// An error carried as an object ({ message } / { error }) is unwrapped
// instead of stringifying to "[object Object]". Anything null, empty,
// whitespace-only or the bare word "Error" is treated as no reason:
// the caller then says so honestly instead of inventing one.
function extractQueueFailureDetail(ev) {
  if (!ev || typeof ev !== 'object') return null;
  const candidates = [
    ev.error,
    ev.output && ev.output.error,
    ev.message,
    ev.output && ev.output.message,
    ev.detail,
    ev.output && ev.output.detail,
  ];
  for (const c of candidates) {
    const s = failureDetailString(c);
    if (s) return s;
  }
  for (const t of [ev.title, ev.output && ev.output.title]) {
    const s = failureDetailString(t);
    if (s && s !== 'Error') return s;
  }
  return null;
}

function failureDetailString(value) {
  if (typeof value === 'string') {
    const s = value.trim();
    return s ? s : null;
  }
  if (value && typeof value === 'object') {
    return failureDetailString(value.message || value.error || value.detail || null);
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
    // gradio_client's Message carries `success: bool` on every
    // message — the old code ignored it entirely, so a completion
    // whose output post-processing failed on the Space (e.g. the
    // result PNG could not be written) reported the generic
    // "finished but returned no image" instead of the real cause.
    // ROOT CAUSE of the Batch 2 live failure (2026-11-26): every job
    // arrived here with success:false and output { error: null } —
    // Gradio's error_payload returns error:null for a plain exception
    // when the Space runs show_error=false (live /config), and the
    // exception itself was the bare-string image path in the join
    // payload crashing input preprocessing (see joinSpaceQueue).
    // The detail is now read from every field Gradio can put it in
    // (extractQueueFailureDetail); when the Space genuinely sent no
    // reason, the message says so instead of claiming one.
    if (ev.success === false) {
      const detail = extractQueueFailureDetail(ev);
      const error = detail
        ? `AI upscaling failed on the service: ${detail}`
        : 'AI upscaling failed on the service: The service reported failure but gave no reason. Please try again.';
      return { outcome: 'failed', error, rawEvent: rawEventSummary(ev) };
    }
    // `output.data` is an array in the common shape, but the protocol
    // also produces `output: {}` (stream closed without outputs — the
    // per-poll reconnect can replay exactly this) and non-array data.
    // All of those used to collapse into the same generic failure
    // with the event discarded; now each is diagnosed and the raw
    // event is captured so the next failure names its shape.
    const output = ev.output && typeof ev.output === 'object' ? ev.output : null;
    const data = output && Array.isArray(output.data) ? output.data[0] : null;
    if (data === null || data === undefined) {
      const why = !output ? 'no output object'
        : output.data === undefined ? 'output.data is missing'
        : !Array.isArray(output.data) ? 'output.data is not an array'
        : 'output.data is empty';
      return {
        outcome: 'failed',
        error: `AI upscaling finished but returned no image (${why}).`,
        rawEvent: rawEventSummary(ev),
      };
    }
    const outputUrl = resolveSpaceFileUrl(data, origin);
    if (!outputUrl) {
      return {
        outcome: 'failed',
        error: 'AI upscaling finished but returned no image.',
        rawEvent: rawEventSummary(ev),
      };
    }
    const fileName = typeof data === 'string'
      ? (data.split('/').pop() || 'upscaled.png')
      : (data && data.orig_name) || 'upscaled.png';
    return { outcome: 'completed', outputUrl, fileName };
  }
  if (ev.msg === 'process_failed') {
    const detail = extractQueueFailureDetail(ev);
    return {
      outcome: 'failed',
      error: detail || 'AI upscaling failed on the HuggingFace Space.',
      rawEvent: rawEventSummary(ev),
    };
  }
  if (ev.msg === 'unexpected_error') {
    // Gradio's UnexpectedErrorMessage { message, session_not_found,
    // success: false } — previously unhandled, so the poll loop read
    // past it until the window expired and the job died as 'lost'
    // with no cause. It is terminal: fail with its message.
    const detail = extractQueueFailureDetail(ev);
    return {
      outcome: 'failed',
      error: detail || 'The AI service returned an unexpected error. Please try again.',
      rawEvent: rawEventSummary(ev),
    };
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
  imageFileData,
  extractQueueFailureDetail,
  uploadImageToSpace,
  joinSpaceQueue,
  parseSseEvents,
  resolveSpaceFileUrl,
  handleQueueEvent,
  readSpaceQueue,
};
