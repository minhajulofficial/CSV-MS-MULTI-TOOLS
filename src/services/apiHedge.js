// Hedged request racing.
//
// Start the first attempt immediately; if it has not settled within
// `hedgeMs`, start the next attempt in parallel. The first success
// wins and the losers are aborted via AbortController. A job that
// fails fast (auth / quota / any rejection) starts the next job
// immediately instead of waiting out the hedge timer — a known-bad
// key should never make the user wait the full hedge delay.
//
// Each job is a function `(signal) => Promise<value>`; the signal is
// aborted when another job wins (or when the race is over). Jobs must
// honour the signal (aiApi.js plumbs it through withRetry /
// timedFetch into the underlying fetch) so a losing in-flight request
// is actually cancelled instead of burning provider quota.
//
// The default delay is 4s: vision calls typically take 5-30s, so an 8s
// hedge left a stalled first attempt unchallenged for too long, while
// racing from t=0 would burn a second provider call on EVERY
// generation (2x quota/RPM burn). 4s only spends the second call when
// the first is actually slow, and still lets sub-4s first attempts win
// alone. The RPM gate sleeps inside the job, so a first attempt stuck
// in its provider's RPM window is also rescued by the hedge — the
// timer keeps running while the job waits.
//
// Returns `{ value, index }` for the winning job. If every job fails,
// rejects with an Error whose `.errors` array holds each job's error
// in job order. Aborted losers never surface as errors.

export const HEDGE_DELAY_MS = 4000;

export function isAbortError(err) {
  return !!err && (err.name === 'AbortError' || err.code === 20 || /aborted/i.test(String(err.message || '')));
}

export async function raceWithHedge(jobs, options = {}) {
  const hedgeMs = Number(options.hedgeMs ?? HEDGE_DELAY_MS);
  const list = Array.isArray(jobs) ? jobs : [];
  if (!list.length) throw new Error('raceWithHedge: no jobs to run.');

  const controllers = list.map(() => new AbortController());
  const errors = new Array(list.length).fill(null);
  let nextToStart = 0;
  let startedCount = 0;
  let finishedCount = 0;
  let settled = false;
  let timer = null;

  return new Promise((resolve, reject) => {
    const cleanupTimer = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const abortLosers = (winnerIndex) => {
      controllers.forEach((ctrl, idx) => {
        if (idx !== winnerIndex) {
          try { ctrl.abort(); } catch {}
        }
      });
    };

    const failRace = () => {
      const errs = errors.filter((e) => e != null);
      const err = new Error('All hedged attempts failed.');
      err.errors = errs;
      reject(err);
    };

    // Arm the timer that starts the next job after the hedge delay,
    // or start it right away when there is no delay to wait out.
    const armNext = () => {
      if (settled || nextToStart >= list.length) return;
      if (hedgeMs <= 0) {
        startJob(nextToStart);
        return;
      }
      timer = setTimeout(() => {
        timer = null;
        startJob(nextToStart);
      }, hedgeMs);
    };

    const startJob = (index) => {
      if (settled || index >= list.length) return;
      nextToStart = index + 1;
      startedCount++;
      const signal = controllers[index].signal;
      let p;
      try {
        p = list[index](signal);
      } catch (err) {
        p = Promise.reject(err);
      }
      Promise.resolve(p).then(
        (value) => {
          if (settled) return;
          settled = true;
          cleanupTimer();
          abortLosers(index);
          resolve({ value, index });
        },
        (err) => {
          // A loser aborted because another job won: never an error.
          if (settled) return;
          // Record the failure (an abort with no winner is terminal too).
          errors[index] = err;
          finishedCount++;
          if (settled) return;
          if (nextToStart < list.length) {
            // Fast failure — do not wait for the hedge timer.
            cleanupTimer();
            startJob(nextToStart);
            return;
          }
          if (finishedCount >= startedCount && startedCount >= list.length) {
            settled = true;
            cleanupTimer();
            failRace();
          }
          // Otherwise another job is still in flight: wait for it.
        },
      );
      // While this job runs, arm the hedge timer for the next one.
      if (nextToStart < list.length) armNext();
    };

    startJob(0);
  });
}
