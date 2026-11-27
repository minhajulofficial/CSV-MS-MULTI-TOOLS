// Image Upscaler API — original PixelBoost free design (2026-11-24).
//
// No paid provider, no API key, no credits. The previous paid adapter
// was deleted in this round.
//
// Modes (the original PixelBoost modes):
//   fast    — runs ENTIRELY in the browser (canvas, the original's
//             local engine). The server rejects mode=fast with a 400 —
//             it never reaches this route.
//   ai-fast — Real-ESRGAN realesr-general-x4v3 on the user's own free
//             HuggingFace Space (minhajulofficial/pixelboost-upscaler).
//   ai-plus — RealESRGAN_x4plus on the same Space (best quality).
//   anime   — RealESRGAN_x4plus_anime_6B on the same Space.
// Scales: 2 | 3 | 4 | 6 | 8 (the original offers all five — the old
// comment claiming it never had 8x was wrong; ALLOWED_SCALES in
// /tmp/pb-main.py is {2, 3, 4, 6, 8} and the Space accepts the same).
//
// The hard problem: one Space job takes minutes (an x4v3 job on a
// 3.7 MP image is ~80 s of inference with an empty queue; x4plus /
// anime take several times longer — see AI_STREAM_TIMEOUTS_MS in
// src/services/upscalerService.js) plus a 30-60 s cold start on free
// CPU, but a Vercel Hobby function dies at 60 s.
// The original backend solved this with async jobs, and this route
// does the same — with job state in Firestore, because no worker
// survives a serverless invocation:
//
//   POST /api/upscale { action:'start', imageDataUri, scale, mode,
//                       face, format, quality, inputWidth, inputHeight }
//     -> validates, uploads the image to the Space, joins its Gradio
//        queue, stores the queue coordinates in Firestore
//        (upscaleJobs/{jobId}) and answers 202 { jobId, status,
//        sessionHash, eventId, space }.
//        The upload + join are the only synchronous Space calls and
//        are bounded (40 s + 10 s) inside the 60 s budget.
//        The 202 ALSO returns the queue coordinates because the
//        BROWSER holds the Space's SSE stream for the whole job (see
//        streamAiUpscale in src/services/upscalerService.js) — the
//        server must NOT poll the queue itself: Gradio 5.25.0 deletes
//        the session the moment ANY /queue/data stream closes, so a
//        40 s server poll window always kills a ~62 s x4plus job with
//        "404: Session not found." on the next poll (2026-11-26 live
//        failure + wire repro; see handlePoll).
//   POST /api/upscale { action:'finish', jobId, outputUrl?, error? }
//     -> the browser reports the stream's terminal outcome so the
//        Firestore job becomes done/error (resume + job hygiene).
//        Transitions running -> done/error only; replays of a job
//        that is already terminal answer its stored status.
//   GET /api/upscale?jobId=...&idToken=...
//     -> answers the job's STORED status. It still does one bounded
//        40 s SSE read for a job that is still 'running' — but only a
//        RESUME can reach that state, and a resumed job's Space
//        session is already gone (its stream died with the tab), so
//        the read can only fail the job honestly as 'lost' (or deliver
//        a job the server already marked done). It must never be used
//        to follow a live job: see the start comment above.
//   GET /api/upscale?action=warm (no auth)
//     -> probes the Space /config so a keep-alive can tell whether
//        the Space is awake (free CPU sleeps after inactivity).
//
// Auth: Firebase ID token (Bearer header, body.idToken or ?idToken=),
// same shape as api/ai-pool.js / api/adobe-tracker.js. Signed-in users
// only — the tool requires login (DEFAULT_TOOLS.upscaler.requireLogin).
// The job's uid is checked on every poll, so one user cannot read
// another user's job.
//
// Credits: none. DEFAULT_TOOLS.upscaler.cost is 0 and the page never
// charges — the user chose the original FREE design.
//
// Request limits (same caps as the original backend):
//   - input data URI capped at 4 MiB (Vercel request body limit is
//     4.5 MB) -> 413 when larger.
//   - AI input <= 4 MP -> 400 ai-input-too-large ("Use Fast mode for
//     large sources", as the original says).
//   - output <= 40 MP -> 400 output-too-large, suggesting the highest
//     scale that would fit (the original's message, verbatim in shape).
//   - GIF input is accepted (first frame only, as Pillow/Sharp do);
//     GIF as an OUTPUT format is rejected (the original's allowlist
//     is jpg/png only) -> 400 bad-format.
//   - the Space enforces the AI cap again on its side; this route is
//     the early, clear 400.
//
// The Space file URL is returned as outputUrl (the Space hosts the
// result; the client downloads it as a blob for preview/download, with
// a direct-link fallback when the fetch fails). A Space restart can
// drop old result files, so the client downloads on completion; the job
// document lives 27.5 min (JOB_TTL_MS, the original's job deadline).

const { getDb, verifyIdToken } = require('./_lib/firebaseAdmin');
const { getImageDimensions } = require('./_lib/imageDimensions');
const hf = require('./_lib/hfSpaceClient');
const jobs = require('./_lib/upscaleJobs');

const ALLOWED_SCALES = [2, 3, 4, 6, 8];
const DEFAULT_SCALE = 2;
const AI_MODES = ['ai-fast', 'ai-plus', 'anime'];
const MODE_MODEL = { 'ai-fast': 'x4v3', 'ai-plus': 'x4plus', anime: 'anime' };
const ALLOWED_FORMATS = ['png', 'jpg', 'webp'];
const DEFAULT_FORMAT = 'png';
const DEFAULT_QUALITY = 95;
const AI_MAX_INPUT_PIXELS = 4_000_000;
const MAX_OUTPUT_PIXELS = 40_000_000;
const MAX_DATA_URI_CHARS = 4 * 1024 * 1024;
// Serverless budget: upload 40 s + join 10 s + auth/Firestore ~2 s
// stays inside the 60 s function cap (vercel.json maxDuration: 60).
const HF_UPLOAD_TIMEOUT_MS = 40000;
const HF_JOIN_TIMEOUT_MS = 10000;
// One bounded SSE read per poll; auth + Firestore read + 40 s window
// + response stays well inside the 60 s cap.
const SSE_READ_WINDOW_MS = 40000;
// Consecutive failed queue reads before the job fails with the real
// error instead of answering "running" to the TTL (see handlePoll).
// 3 strikes ≈ 2 min of dead Space, far short of the 27.5-min TTL.
const MAX_POLL_FAILURES = 3;
const POLL_JOB_TTL_MS = jobs.JOB_TTL_MS;

const DATA_URI_RE = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function sendJson(res, code, obj) {
  res.setHeader('Content-Type', 'application/json');
  res.status(code).end(JSON.stringify(obj));
}

function parseScale(raw) {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_SCALE;
  const n = Number(raw);
  return ALLOWED_SCALES.includes(n) ? n : null;
}

function parseMode(raw) {
  if (typeof raw !== 'string') return null;
  const m = raw.toLowerCase().trim();
  if (m === 'fast') return 'fast';
  // 'ai' is the original's backward-compatible alias for 'ai-plus'
  // (its local mode id); a stale client sending mode=ai still gets
  // the best-quality server model instead of a 400.
  if (m === 'ai') return 'ai-plus';
  if (AI_MODES.includes(m)) return m;
  return null;
}

function parseFormat(raw) {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_FORMAT;
  const f = String(raw).toLowerCase().trim();
  return ALLOWED_FORMATS.includes(f) ? f : null;
}

function parseQuality(raw) {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_QUALITY;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 && n <= 100 ? Math.round(n) : null;
}

function outputFilename(original, scale, fmt, mode) {
  const stem = String(original || 'image').replace(/\.[^.]+$/, '') || 'image';
  if (mode && mode !== 'fast') return `${stem}_upscaled_${mode}_${scale}x.${fmt}`;
  return `${stem}_upscaled_${scale}x.${fmt}`;
}

// Highest scale below `scale` whose output fits the 40 MP cap, for the
// "try Xx instead" suggestion (the original backend's message).
function suggestScale(width, height, scale) {
  const src = width * height;
  for (const s of [...ALLOWED_SCALES].sort((a, b) => b - a)) {
    if (s < scale && src * s * s <= MAX_OUTPUT_PIXELS) return s;
  }
  return null;
}

async function verifyToken(req, body, deps) {
  const header = String(req.headers.authorization || '');
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const idToken = bearer || String(body.idToken || '') || String((req.query || {}).idToken || '');
  if (!idToken) return { uid: '' };
  const verify = (deps && deps.verifyIdTokenFn) || verifyIdToken;
  try {
    const decoded = await verify(idToken);
    return { uid: decoded.uid || '' };
  } catch {
    return { uid: '' };
  }
}

function decodeDataUri(imageDataUri) {
  const m = DATA_URI_RE.exec(imageDataUri);
  if (!m) return null;
  const mime = m[1] === 'jpeg' ? 'image/jpeg' : `image/${m[1]}`;
  const base64 = imageDataUri.slice(imageDataUri.indexOf(',') + 1);
  return { buffer: Buffer.from(base64, 'base64'), mime };
}

async function handleStart(req, res, body, uid, deps) {
  const imageDataUri = typeof body.imageDataUri === 'string' ? body.imageDataUri : '';
  if (!imageDataUri) {
    sendJson(res, 400, { ok: false, error: 'No image provided.', code: 'bad-image' });
    return;
  }
  if (imageDataUri.length > MAX_DATA_URI_CHARS) {
    sendJson(res, 413, {
      ok: false,
      error: 'Image is too large — please use an image under 4 MB.',
      code: 'image-too-large',
    });
    return;
  }
  const decoded = decodeDataUri(imageDataUri);
  if (!decoded) {
    sendJson(res, 400, {
      ok: false,
      error: 'Unsupported image — please upload a JPG, PNG, WebP or GIF image.',
      code: 'bad-image',
    });
    return;
  }

  // Legacy shape (pre-switch client): { imageDataUri, scale,
  // faceEnhance } with no mode — the old page only did AI, so it maps
  // to ai-plus. Kept so a stale cached bundle still upscales.
  const isLegacy = body.mode === undefined && body.faceEnhance !== undefined;
  const mode = isLegacy ? 'ai-plus' : parseMode(body.mode);
  if (mode === null) {
    sendJson(res, 400, {
      ok: false,
      error: 'Mode must be fast, ai-fast, ai-plus or anime.',
      code: 'bad-mode',
    });
    return;
  }
  if (mode === 'fast') {
    // Fast runs in the browser (the original's local engine) — it
    // never needs this route.
    sendJson(res, 400, {
      ok: false,
      error: 'Fast mode runs in your browser — no server call is needed.',
      code: 'fast-is-local',
    });
    return;
  }
  const scale = parseScale(body.scale);
  if (scale === null) {
    sendJson(res, 400, { ok: false, error: 'Scale must be 2, 3, 4, 6 or 8.', code: 'bad-scale' });
    return;
  }
  const format = parseFormat(body.format);
  if (format === null) {
    sendJson(res, 400, {
      ok: false,
      error: 'Format must be png, jpg or webp.',
      code: 'bad-format',
    });
    return;
  }
  const quality = parseQuality(body.quality);
  if (quality === null) {
    sendJson(res, 400, { ok: false, error: 'Quality must be between 1 and 100.', code: 'bad-quality' });
    return;
  }
  const face = isLegacy ? body.faceEnhance === true : body.face === true;

  // Dimensions: header parser first, client-reported dims as fallback
  // (the Space enforces the AI cap again on its side).
  const parsed = getImageDimensions(decoded.buffer);
  const clientW = Number(body.inputWidth);
  const clientH = Number(body.inputHeight);
  const dims = parsed || (
    Number.isFinite(clientW) && Number.isFinite(clientH) && clientW > 0 && clientH > 0
      ? { width: Math.floor(clientW), height: Math.floor(clientH), format: 'unknown' }
      : null
  );
  if (!dims) {
    sendJson(res, 400, {
      ok: false,
      error: 'Could not read the image — please try another file.',
      code: 'bad-image',
    });
    return;
  }

  // Caps (the original backend's messages, same shape).
  if (dims.width * dims.height > AI_MAX_INPUT_PIXELS) {
    sendJson(res, 400, {
      ok: false,
      error: `Input too large for AI mode (${dims.width}×${dims.height} ≈ ${(dims.width * dims.height / 1_000_000).toFixed(1)} MP; cap 4 MP). Use Fast mode for large sources.`,
      code: 'ai-input-too-large',
    });
    return;
  }
  if (dims.width * scale * (dims.height * scale) > MAX_OUTPUT_PIXELS) {
    const suggested = suggestScale(dims.width, dims.height, scale);
    sendJson(res, 400, {
      ok: false,
      error:
        `Output too large at ${scale}× (${dims.width * scale}×${dims.height * scale} ≈ ${Math.floor(dims.width * scale * dims.height * scale / 1_000_000)} MP, cap ~40 MP).` +
        (suggested ? ` Try ${suggested}× instead, or shrink the source.` : ' Try a smaller source image.'),
      code: 'output-too-large',
    });
    return;
  }

  const space = (deps && deps.space) || process.env.PIXELBOOST_HF_SPACE || hf.DEFAULT_SPACE;
  const hfClient = (deps && deps.hf) || hf;
  const nowMs = (deps && deps.nowMs) || Date.now;
  const uuidFn = (deps && deps.uuidFn) || require('crypto').randomUUID;

  // Upload + join are the only synchronous Space calls, both bounded.
  let imagePath;
  let eventId;
  const sessionHash = hfClient.randomSessionHash
    ? hfClient.randomSessionHash()
    : hf.randomSessionHash();
  try {
    imagePath = await hfClient.uploadImageToSpace({
      buffer: decoded.buffer,
      filename: typeof body.filename === 'string' && body.filename ? body.filename : 'image.png',
      mime: decoded.mime,
      space,
      timeoutMs: HF_UPLOAD_TIMEOUT_MS,
    });
    eventId = await hfClient.joinSpaceQueue({
      imagePath,
      scale,
      model: MODE_MODEL[mode],
      face,
      sessionHash,
      space,
      timeoutMs: HF_JOIN_TIMEOUT_MS,
      // The image goes to the Space as a FileData object (see
      // hfSpaceClient.imageFileData): a bare string path crashes the
      // Space's input preprocessing on every job (Batch 2 live
      // failure 2026-11-26). orig_name / mime_type ride along so the
      // FileData is complete.
      filename: typeof body.filename === 'string' && body.filename ? body.filename : 'image.png',
      mime: decoded.mime,
    });
  } catch (err) {
    if (err && (err.code === 'HF_TIMEOUT' || err.code === 'HF_SPACE_UNAVAILABLE')) {
      sendJson(res, 503, {
        ok: false,
        error: 'The AI upscaler is waking up or unreachable — please try again in a moment.',
        code: 'space-unavailable',
      });
      return;
    }
    if (err && err.code === 'HF_QUEUE_FULL') {
      sendJson(res, 429, {
        ok: false,
        error: 'The AI queue is full — please try again in a few minutes.',
        code: 'queue-full',
      });
      return;
    }
    sendJson(res, 502, {
      ok: false,
      error: 'AI upscaling failed — please try again.',
      code: 'space-error',
    });
    return;
  }

  // Persist the job (Firestore is only needed for AI jobs).
  let db;
  try {
    db = (deps && deps.db) || getDb();
  } catch {
    sendJson(res, 503, {
      ok: false,
      error: 'Upscaler is not configured yet — the site admin needs to finish the server setup.',
      code: 'service-unavailable',
    });
    return;
  }
  const now = nowMs();
  const jobId = uuidFn();
  const job = {
    id: jobId,
    uid,
    status: 'running',
    mode,
    model: MODE_MODEL[mode],
    scale,
    format,
    quality,
    face,
    filename: typeof body.filename === 'string' && body.filename ? body.filename : 'image',
    inputWidth: dims.width,
    inputHeight: dims.height,
    hfSessionHash: sessionHash,
    hfEventId: eventId,
    queueRank: null,
    queueSize: null,
    // Consecutive failed queue reads (reset on any successful read).
    // After MAX_POLL_FAILURES the job fails with the REAL last error
    // instead of answering "running" until the 27.5-min TTL expires.
    pollFailures: 0,
    // Raw Gradio event of the last unresolvable completion, for
    // diagnosis (see handlePoll 'failed' branch).
    lastRawEvent: null,
    error: null,
    outputUrl: null,
    resultFilename: outputFilename(body.filename, scale, format, mode),
    createdAt: now,
    updatedAt: now,
    expiresAt: now + POLL_JOB_TTL_MS,
  };
  try {
    await jobs.createJob(db, job);
  } catch {
    sendJson(res, 503, {
      ok: false,
      error: 'Could not start the upscale — please try again.',
      code: 'service-unavailable',
    });
    return;
  }
  sendJson(res, 202, {
    ok: true, jobId, status: 'running', scale, mode,
    // The browser streams the Space queue itself (one unbroken SSE
    // connection — see the start comment above), so it needs the
    // queue coordinates the server just created.
    sessionHash, eventId, space: hf.spaceOrigin(space),
  });
}

// The browser reports the terminal outcome of the SSE stream it held
// (streamAiUpscale in src/services/upscalerService.js). The server
// never sees the stream, so without this the job doc would stay
// 'running' until its 27.5-min TTL and the resume strip would offer a
// job whose result nobody recorded. Only a still-running job moves:
// a replay for an already-terminal job answers its stored status, and
// an expired running job answers 410 instead of being resurrected.
// outputUrl must live on the Space that ran the job — a client must
// not be able to store an arbitrary URL as a finished result.
async function handleFinish(req, res, body, uid, deps) {
  const jobId = String(body.jobId || '');
  if (!jobId) {
    sendJson(res, 400, { ok: false, error: 'Missing jobId.', code: 'bad-job' });
    return;
  }
  const outputUrl = typeof body.outputUrl === 'string' ? body.outputUrl : '';
  const error = typeof body.error === 'string' ? body.error.trim() : '';
  if (!outputUrl && !error) {
    sendJson(res, 400, { ok: false, error: 'Nothing to report — send outputUrl or error.', code: 'bad-finish' });
    return;
  }
  let db;
  try {
    db = (deps && deps.db) || getDb();
  } catch {
    sendJson(res, 503, {
      ok: false,
      error: 'Upscaler is not configured yet — the site admin needs to finish the server setup.',
      code: 'service-unavailable',
    });
    return;
  }
  const nowMs = (deps && deps.nowMs) || Date.now;
  let job;
  try {
    job = await jobs.getJob(db, jobId);
  } catch {
    try {
      job = await jobs.getJob(db, jobId);
    } catch {
      sendJson(res, 503, { ok: false, error: 'Could not read the job — please try again.', code: 'job-unavailable' });
      return;
    }
  }
  if (!job || job.uid !== uid) {
    sendJson(res, 404, { ok: false, error: 'Job not found or expired.', code: 'job-not-found' });
    return;
  }
  if (job.status === 'done') {
    sendJson(res, 200, {
      ok: true, status: 'done', jobId, scale: job.scale, mode: job.mode,
      outputUrl: job.outputUrl, resultFilename: job.resultFilename,
    });
    return;
  }
  if (job.status === 'error') {
    sendJson(res, 200, { ok: true, status: 'error', jobId, error: job.error || 'AI upscaling failed.' });
    return;
  }
  if (jobs.jobExpired(job, nowMs())) {
    sendJson(res, 410, { ok: false, error: 'Job expired — please start a new upscale.', code: 'job-expired' });
    return;
  }
  const now = nowMs();
  if (outputUrl) {
    const space = (deps && deps.space) || process.env.PIXELBOOST_HF_SPACE || hf.DEFAULT_SPACE;
    const origin = hf.spaceOrigin(space);
    if (!outputUrl.startsWith(`${origin}/`)) {
      sendJson(res, 400, { ok: false, error: 'The result URL does not belong to the AI service.', code: 'bad-finish' });
      return;
    }
    await jobs.updateJob(db, jobId, {
      status: 'done', outputUrl, pollFailures: 0, updatedAt: now,
    }).catch(() => {});
    sendJson(res, 200, {
      ok: true, status: 'done', jobId, scale: job.scale, mode: job.mode,
      outputUrl, resultFilename: job.resultFilename,
    });
    return;
  }
  await jobs.updateJob(db, jobId, {
    status: 'error', error: error.slice(0, 500), pollFailures: 0, updatedAt: now,
  }).catch(() => {});
  sendJson(res, 200, { ok: true, status: 'error', jobId, error: error.slice(0, 500) });
}

async function handlePoll(req, res, uid, deps) {
  const jobId = String((req.query || {}).jobId || '');
  if (!jobId) {
    sendJson(res, 400, { ok: false, error: 'Missing jobId.', code: 'bad-job' });
    return;
  }
  let db;
  try {
    db = (deps && deps.db) || getDb();
  } catch {
    sendJson(res, 503, {
      ok: false,
      error: 'Upscaler is not configured yet — the site admin needs to finish the server setup.',
      code: 'service-unavailable',
    });
    return;
  }
  const nowMs = (deps && deps.nowMs) || Date.now;
  // A Firestore read can fail transiently (quota / network). Retry it
  // once; only a read that still fails answers 503 job-unavailable.
  // A read that SUCCEEDS with no document is a genuine 404 below —
  // the two must never be conflated (the old .catch(() => null) did).
  let job;
  try {
    job = await jobs.getJob(db, jobId);
  } catch {
    try {
      job = await jobs.getJob(db, jobId);
    } catch {
      sendJson(res, 503, { ok: false, error: 'Could not read the job — please try again.', code: 'job-unavailable' });
      return;
    }
  }
  // Unknown id and wrong-owner id answer the same way: no leaking.
  if (!job || job.uid !== uid) {
    sendJson(res, 404, { ok: false, error: 'Job not found or expired.', code: 'job-not-found' });
    return;
  }
  // A FINISHED job is delivered even past its TTL: the result is
  // already stored, and a 410 here would throw away work the client
  // waited minutes for. Only a still-running job expires.
  if (job.status === 'done') {
    sendJson(res, 200, {
      ok: true, status: 'done', jobId, scale: job.scale, mode: job.mode,
      outputUrl: job.outputUrl, resultFilename: job.resultFilename,
    });
    return;
  }
  if (job.status === 'error') {
    sendJson(res, 200, { ok: true, status: 'error', jobId, error: job.error || 'AI upscaling failed.' });
    return;
  }
  if (jobs.jobExpired(job, nowMs())) {
    sendJson(res, 410, { ok: false, error: 'Job expired — please start a new upscale.', code: 'job-expired' });
    return;
  }

  // Still running: one bounded SSE read advances the job. This path
  // is now RESUME-only (a live job is followed by the browser's own
  // stream — see the start comment): a resumed job's Space session
  // died with the tab that held it, so the read below can only fail
  // the job honestly as 'lost' (404 session-not-found) or deliver a
  // job already marked done. A live job must never be polled here:
  // closing this 40 s read mid-run deletes the Space session and the
  // next poll 404s — that is the 2026-11-26 x4plus live failure.
  const space = (deps && deps.space) || process.env.PIXELBOOST_HF_SPACE || hf.DEFAULT_SPACE;
  const hfClient = (deps && deps.hf) || hf;
  let outcome;
  try {
    outcome = await hfClient.readSpaceQueue({
      sessionHash: job.hfSessionHash,
      eventId: job.hfEventId,
      space,
      windowMs: SSE_READ_WINDOW_MS,
    });
  } catch (err) {
    // A failed read used to answer 200 { status: 'running' } for ANY
    // error, so the client polled a dead job for up to 27.5 min and
    // finally failed with the generic 'ai-timeout' — the real cause
    // (Space down, event expired, network blip) was never surfaced.
    // Distinguish them now:
    //  - HF_SPACE_UNAVAILABLE (503 / unreachable: the Space is
    //    sleeping or down) and other read errors: still 'running',
    //    but flagged spaceDown with the real message, and counted.
    //    After MAX_POLL_FAILURES consecutive failures the job fails
    //    with the real last error instead of hanging to the TTL.
    //  - HF_EVENT_LOST naming a 404: the event is gone (Space
    //    restarted / event expired) — the job cannot be recovered,
    //    fail it at once like the 'lost' outcome below.
    const code = (err && err.code) || '';
    const message = (err && err.message) || 'Could not read the AI job.';
    const isLost404 = code === 'HF_EVENT_LOST' && /404/.test(message);
    if (isLost404) {
      const lostMessage = 'The AI job was lost (the Space may have restarted). Please try again.';
      console.error('[upscale] poll lost job', jobId, message);
      await jobs.updateJob(db, jobId, { status: 'error', error: lostMessage, updatedAt: nowMs() }).catch(() => {});
      sendJson(res, 200, { ok: true, status: 'error', jobId, error: lostMessage });
      return;
    }
    const failures = (job.pollFailures || 0) + 1;
    console.error('[upscale] poll read failed', jobId, code, message, `failure ${failures}/${MAX_POLL_FAILURES}`);
    if (failures >= MAX_POLL_FAILURES) {
      const deadMessage = code === 'HF_SPACE_UNAVAILABLE'
        ? `The AI service is unreachable (${message}). Please try again in a bit.`
        : `Could not check the AI job (${message}). Please try again.`;
      await jobs.updateJob(db, jobId, {
        status: 'error', error: deadMessage, pollFailures: failures, updatedAt: nowMs(),
      }).catch(() => {});
      sendJson(res, 200, { ok: true, status: 'error', jobId, error: deadMessage });
      return;
    }
    await jobs.updateJob(db, jobId, { pollFailures: failures, updatedAt: nowMs() }).catch(() => {});
    sendJson(res, 200, {
      ok: true, status: 'running', jobId, scale: job.scale, mode: job.mode,
      queueRank: job.queueRank, queueSize: job.queueSize,
      spaceDown: true, spaceError: message,
    });
    return;
  }
  const now = nowMs();
  if (outcome.outcome === 'completed') {
    await jobs.updateJob(db, jobId, {
      status: 'done', outputUrl: outcome.outputUrl, pollFailures: 0, updatedAt: now,
    }).catch(() => {});
    sendJson(res, 200, {
      ok: true, status: 'done', jobId, scale: job.scale, mode: job.mode,
      outputUrl: outcome.outputUrl, resultFilename: job.resultFilename,
    });
    return;
  }
  if (outcome.outcome === 'failed') {
    // The raw Gradio event goes into the job doc AND the server log:
    // an unresolvable completion is undiagnosable from the generic
    // message alone (see hfSpaceClient.handleQueueEvent).
    if (outcome.rawEvent) {
      console.error('[upscale] job failed, raw event', jobId, outcome.rawEvent);
    }
    await jobs.updateJob(db, jobId, {
      status: 'error', error: outcome.error || 'AI upscaling failed.',
      lastRawEvent: outcome.rawEvent || null, pollFailures: 0, updatedAt: now,
    }).catch(() => {});
    sendJson(res, 200, { ok: true, status: 'error', jobId, error: outcome.error || 'AI upscaling failed.' });
    return;
  }
  if (outcome.outcome === 'lost') {
    const message = 'The AI job was lost (the Space may have restarted). Please try again.';
    await jobs.updateJob(db, jobId, { status: 'error', error: message, pollFailures: 0, updatedAt: now }).catch(() => {});
    sendJson(res, 200, { ok: true, status: 'error', jobId, error: message });
    return;
  }
  // Still open: report the latest queue position and let the client
  // poll again (the stream is re-opened with the same event ids).
  await jobs.updateJob(db, jobId, {
    queueRank: outcome.rank ?? job.queueRank,
    queueSize: outcome.queueSize ?? job.queueSize,
    pollFailures: 0,
    updatedAt: now,
  }).catch(() => {});
  sendJson(res, 200, {
    ok: true, status: 'running', jobId, scale: job.scale, mode: job.mode,
    queueRank: outcome.rank ?? job.queueRank,
    queueSize: outcome.queueSize ?? job.queueSize,
  });
}

async function handleWarm(req, res, deps) {
  const space = (deps && deps.space) || process.env.PIXELBOOST_HF_SPACE || hf.DEFAULT_SPACE;
  const fetchFn = (deps && deps.fetchFn) || (typeof fetch === 'function' ? fetch : null);
  if (!fetchFn) {
    sendJson(res, 200, { ok: true, awake: false });
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const origin = hf.spaceOrigin(space);
    const r = await fetchFn(`${origin}/config`, { signal: controller.signal });
    if (!r.ok) {
      sendJson(res, 200, { ok: true, awake: false });
      return;
    }
    const cfg = await r.json().catch(() => ({}));
    sendJson(res, 200, { ok: true, awake: true, gradio: cfg.version || null });
  } catch {
    sendJson(res, 200, { ok: true, awake: false });
  } finally {
    clearTimeout(timer);
  }
}

async function handler(req, res, deps) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method === 'GET') {
    if (String((req.query || {}).action || '') === 'warm') {
      await handleWarm(req, res, deps);
      return;
    }
    if ((req.query || {}).jobId) {
      const { uid } = await verifyToken(req, {}, deps);
      if (!uid) {
        sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
        return;
      }
      await handlePoll(req, res, uid, deps);
      return;
    }
    sendJson(res, 400, { ok: false, error: 'Use ?jobId=... to poll a job, or ?action=warm.', code: 'bad-request' });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed. Use POST to start, GET to poll.', code: 'bad-method' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { uid } = await verifyToken(req, body, deps);
  if (!uid) {
    sendJson(res, 401, { ok: false, error: 'Sign in required.', code: 'unauthenticated' });
    return;
  }
  // The browser reporting the outcome of the SSE stream it held
  // (action 'finish') — see handleFinish. It is not a new upscale.
  if (body.action === 'finish') {
    await handleFinish(req, res, body, uid, deps);
    return;
  }
  await handleStart(req, res, body, uid, deps);
}

module.exports = handler;
module.exports.ALLOWED_SCALES = ALLOWED_SCALES;
module.exports.AI_MODES = AI_MODES;
module.exports.MODE_MODEL = MODE_MODEL;
module.exports.ALLOWED_FORMATS = ALLOWED_FORMATS;
module.exports.DEFAULT_SCALE = DEFAULT_SCALE;
module.exports.AI_MAX_INPUT_PIXELS = AI_MAX_INPUT_PIXELS;
module.exports.MAX_OUTPUT_PIXELS = MAX_OUTPUT_PIXELS;
module.exports.MAX_DATA_URI_CHARS = MAX_DATA_URI_CHARS;
module.exports.SSE_READ_WINDOW_MS = SSE_READ_WINDOW_MS;
module.exports.MAX_POLL_FAILURES = MAX_POLL_FAILURES;
module.exports.HF_UPLOAD_TIMEOUT_MS = HF_UPLOAD_TIMEOUT_MS;
module.exports.HF_JOIN_TIMEOUT_MS = HF_JOIN_TIMEOUT_MS;
