// Firestore job store for async AI upscales.
//
// One document per AI job in the `upscaleJobs` collection. The job
// document is the state that survives serverless invocations: the
// start request stores the HuggingFace queue coordinates
// (sessionHash + eventId) and every poll re-opens the Space's SSE
// stream from them, so no long-lived worker is needed — the client
// poll drives the job forward, one bounded read per poll.
//
// Fields: id, uid, status ('queued'|'running'|'done'|'error'),
// mode ('ai-fast'|'ai-plus'|'anime'), model ('x4v3'|'x4plus'|'anime'),
// scale, format, quality, face, filename, inputWidth, inputHeight,
// hfSessionHash, hfEventId, queueRank, queueSize, error, outputUrl,
// resultFilename, createdAt (ms epoch), updatedAt (ms epoch),
// expiresAt (ms epoch; JOB_TTL_MS after creation). The original
// backend keeps a finished job for JOB_TTL_SECONDS = 1500 s (25 min)
// but force-fails a RUNNING job only after JOB_DEADLINE_SECONDS =
// 1650 s (27.5 min). This store uses one TTL for both, set to the
// 27.5-min deadline, so a finished result is still deliverable when
// the client's poll budget (40 polls of ~40 s) ends and a running job
// does not 410 while the client is still polling it.
//
// The client never reads this collection directly (server-side only
// via the Admin SDK, like the tracker vault); the poll endpoint is the
// only reader and it enforces uid ownership.

const COLLECTION = 'upscaleJobs';
const JOB_TTL_MS = 27.5 * 60 * 1000;

function jobExpired(job, nowMs) {
  if (!job || typeof job.expiresAt !== 'number') return false;
  return nowMs >= job.expiresAt;
}

async function createJob(db, job) {
  const ref = db.collection(COLLECTION).doc(job.id);
  await ref.set(job);
  return job.id;
}

async function getJob(db, id) {
  const snap = await db.collection(COLLECTION).doc(String(id)).get();
  if (!snap.exists) return null;
  return snap.data();
}

async function updateJob(db, id, patch) {
  await db.collection(COLLECTION).doc(String(id)).update(patch);
}

module.exports = { COLLECTION, JOB_TTL_MS, jobExpired, createJob, getJob, updateJob };
