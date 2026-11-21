// Batch concurrency for metadata generation (generateBulk worker pool).
//
// Plan-gated so one user's batch does not hammer a single provider's
// free-tier RPM window (Gemini 10/min, OpenRouter 6/min): free and entry
// paid plans run 3 files at a time; long / student plans run 5. The RPM
// protection for free batches comes from the hedged attempt race (a provider
// stuck in its RPM window is bypassed by the hedge starting an attempt on
// another provider after 4s), not from serialising free users one file at
// a time.
//
// Pure module: no Firebase, React or DOM imports, so it is unit-testable
// in Node without the aiApi loader.

/**
 * Worker count for a bulk metadata run.
 * @param {object} opts
 * @param {boolean} [opts.isAdmin=false]
 * @param {string} [opts.plan='free'] - 'free' | 'starter' | 'pro' | 'growth'
 *   | 'scale-6' | 'scale-12' | 'scale-18' | 'scale-24' | 'student'
 *   (case-insensitive)
 */
export function getBatchConcurrency({ isAdmin = false, plan = 'free' } = {}) {
  if (isAdmin) return 5;
  const p = String(plan || 'free').toLowerCase();
  // Long plans + Student: 5 workers (pricing rebuild, PLAN12 §3.9).
  if (p === 'student' || p === 'scale-6' || p === 'scale-12' || p === 'scale-18' || p === 'scale-24') return 5;
  return 3; // free, starter, pro, growth and anything unknown
}
