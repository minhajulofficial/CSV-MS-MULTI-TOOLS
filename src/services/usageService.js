// Usage reporting / analytics.
//
// Every generation attempt — metadata generator and image-to-prompt
// mode — appends a single row to the `usage_logs` collection. The
// admin Reports tab reads + aggregates these rows.
//
// Design:
//   - Append-only. There is no update / delete in the rules — even the
//     admin cannot mutate or reset a log. The user explicitly asked
//     "reset korar option thakbe na" — this is enforced by Firestore.
//   - Best-effort. logUsage() never throws to the caller; if Firestore
//     rejects (offline, rule mismatch, etc.) we swallow so the user's
//     generation flow isn't impacted.
//   - Cheap aggregation. Each row carries `day` ('YYYY-MM-DD' UTC) and
//     `month` ('YYYY-MM') so the admin window picker can filter by
//     equality / range without scanning unbounded history client-side.

import {
  collection,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
  writeBatch,
  doc,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const COLLECTION = 'usage_logs';

// Hard cap so a long-lived admin tab doesn't pull half the database
// when "All-time" is selected. Tunable. Reports tab will tell the
// admin if the cap is hit so they know to narrow the window.
export const MAX_LOGS_PER_QUERY = 5000;

// Per-tool / per-model neuron weight. Neurons are a soft estimate of
// AI compute cost separate from the user-facing credit charge — a
// BYOK run charges 0 credits to the user but still consumes neurons
// upstream. Admin sees both columns in the Reports tab.
//
// Defaults: 1 neuron per generation. The admin can refine these later
// if they want.
const NEURON_WEIGHTS = {
  // tool keys / model id prefixes go here. Empty by default — every
  // generation counts as 1 neuron until an admin overrides.
};

// Compute neuron weight for a given tool/model. Falls back to 1.
export function neuronsFor(tool, model, count = 1) {
  const safeCount = Math.max(1, Number(count) || 1);
  if (model && NEURON_WEIGHTS[model] != null) {
    return NEURON_WEIGHTS[model] * safeCount;
  }
  if (tool && NEURON_WEIGHTS[tool] != null) {
    return NEURON_WEIGHTS[tool] * safeCount;
  }
  return 1 * safeCount;
}

// Today's UTC date stamp as YYYY-MM-DD. Used to bucket reports.
function utcDayStamp(d = new Date()) {
  return d.toISOString().slice(0, 10);
}
function utcMonthStamp(d = new Date()) {
  return d.toISOString().slice(0, 7);
}

/**
 * Append one usage row. Never throws — Firestore failures are
 * swallowed so callers don't have to wrap with try/catch.
 *
 * @param {object} opts
 * @param {string} opts.uid           Firebase auth uid; required.
 * @param {string} [opts.email]       Email for human-readable reports.
 * @param {string} opts.tool          Tool key, e.g. 'generator'.
 * @param {string} [opts.provider]    'gemini' | 'openai' | 'groq'
 *                                    | 'mistral' | 'openrouter'
 *                                    | 'cloudflare' | 'browser' | 'admin'.
 * @param {string} [opts.model]       Specific model id.
 * @param {number} [opts.credits=0]   Credits charged from user balance.
 * @param {number} [opts.neurons]     AI neuron estimate; auto-derived
 *                                    from (tool, model, count) if
 *                                    omitted.
 * @param {number} [opts.count=1]     Number of outputs in this call
 *                                    (e.g. 4 images in one bulk-run).
 * @param {'success'|'fail'} [opts.status='success']
 * @param {string} [opts.errorReason] Short reason on failure.
 */
export async function logUsage(opts) {
  if (!opts || !opts.uid || !opts.tool) return;
  const credits = Number(opts.credits) || 0;
  const count = Math.max(1, Number(opts.count) || 1);
  const neurons = Number.isFinite(opts.neurons)
    ? Number(opts.neurons)
    : neuronsFor(opts.tool, opts.model, count);
  const status = opts.status === 'fail' ? 'fail' : 'success';
  const now = new Date();
  const row = {
    uid: String(opts.uid),
    email: String(opts.email || ''),
    tool: String(opts.tool),
    provider: String(opts.provider || 'unknown'),
    model: String(opts.model || ''),
    credits,
    neurons,
    count,
    status,
    errorReason: status === 'fail' ? String(opts.errorReason || '').slice(0, 200) : '',
    day: utcDayStamp(now),
    month: utcMonthStamp(now),
    createdAt: serverTimestamp(),
  };
  try {
    await addDoc(collection(db, COLLECTION), row);
  } catch {
    // Best-effort — never let analytics break the user's run.
  }
}

// Pull the "create the index" URL out of a Firestore missing-index
// error. The SDK embeds a one-click console link inside the message;
// surfacing it turns an opaque failure into a fixable one.
export function indexUrlFromError(error) {
  const msg = typeof error?.message === 'string' ? error.message : '';
  const m = msg.match(/https:\/\/console\.firebase\.google\.com[^\s"']+/);
  return m ? m[0].replace(/[),;]+$/, '') : null;
}

/**
 * Fetch usage logs. Firestore rules scope reads to the caller: admin
 * gets every row, a signed-in user only gets their own rows (the
 * caller must pass `uid` — see firestore.rules).
 *
 * Query errors are NOT swallowed — a missing composite index or a
 * rules mismatch is returned as `error` so the UI can explain what
 * happened instead of showing a misleading "no data" state.
 *
 * @param {object} [opts]
 * @param {Date}   [opts.since]    Lower bound (createdAt >= since).
 * @param {Date}   [opts.until]    Upper bound (createdAt <  until).
 * @param {string} [opts.uid]      Restrict to a single user.
 * @param {number} [opts.max=MAX_LOGS_PER_QUERY]
 * @returns {Promise<{rows: object[], hitLimit: boolean, error: object|null}>}
 *   `error` is `{ code, message, indexUrl }` or `null` on success.
 */
export async function listUsageLogs(opts = {}) {
  const max = Math.min(MAX_LOGS_PER_QUERY, Number(opts.max) || MAX_LOGS_PER_QUERY);
  const filters = [];
  if (opts.since instanceof Date && !Number.isNaN(opts.since.getTime())) {
    filters.push(where('createdAt', '>=', opts.since));
  }
  if (opts.until instanceof Date && !Number.isNaN(opts.until.getTime())) {
    filters.push(where('createdAt', '<', opts.until));
  }
  if (opts.uid) filters.push(where('uid', '==', String(opts.uid)));

  try {
    const q = query(
      collection(db, COLLECTION),
      ...filters,
      orderBy('createdAt', 'desc'),
      limit(max + 1)
    );
    const snap = await getDocs(q);
    const rows = [];
    snap.forEach((doc) => rows.push({ id: doc.id, ...doc.data() }));
    const hitLimit = rows.length > max;
    if (hitLimit) rows.length = max;
    return { rows, hitLimit, error: null };
  } catch (e) {
    return {
      rows: [],
      hitLimit: false,
      error: {
        code: e?.code || 'unknown',
        message: e?.message || String(e),
        indexUrl: indexUrlFromError(e),
      },
    };
  }
}

// ---- Aggregation helpers (pure functions over fetched rows) -----------

function bumpBucket(map, key, row) {
  const k = key || '—';
  const b = map.get(k) || { credits: 0, neurons: 0, count: 0, success: 0, fail: 0 };
  b.credits += Number(row.credits) || 0;
  b.neurons += Number(row.neurons) || 0;
  const n = Math.max(1, Number(row.count) || 1);
  b.count += n;
  if (row.status === 'fail') b.fail += 1;
  else b.success += 1;
  map.set(k, b);
}

/**
 * Roll up an array of usage rows into multiple breakdowns. All buckets
 * are returned sorted by `neurons` desc (heaviest first), which is the
 * most useful default in the admin UI.
 */
export function aggregateUsage(rows) {
  const totals = { credits: 0, neurons: 0, count: 0, success: 0, fail: 0 };
  const byTool = new Map();
  const byProvider = new Map();
  const byModel = new Map();
  const byUser = new Map(); // key=uid, value={...bucket, email}
  const byDay = new Map();   // key=YYYY-MM-DD
  const byMonth = new Map(); // key=YYYY-MM

  for (const row of rows || []) {
    totals.credits += Number(row.credits) || 0;
    totals.neurons += Number(row.neurons) || 0;
    const n = Math.max(1, Number(row.count) || 1);
    totals.count += n;
    if (row.status === 'fail') totals.fail += 1;
    else totals.success += 1;

    bumpBucket(byTool, row.tool, row);
    bumpBucket(byProvider, row.provider, row);
    bumpBucket(byModel, row.model || row.tool, row);
    bumpBucket(byDay, row.day, row);
    bumpBucket(byMonth, row.month, row);

    if (row.uid) {
      const existing = byUser.get(row.uid);
      const b = existing || {
        credits: 0,
        neurons: 0,
        count: 0,
        success: 0,
        fail: 0,
        email: row.email || '',
      };
      b.credits += Number(row.credits) || 0;
      b.neurons += Number(row.neurons) || 0;
      b.count += n;
      if (row.status === 'fail') b.fail += 1;
      else b.success += 1;
      if (!b.email && row.email) b.email = row.email;
      byUser.set(row.uid, b);
    }
  }

  const sortByNeuronsDesc = (entries) =>
    entries.sort((a, b) => (b[1].neurons - a[1].neurons) || (b[1].count - a[1].count));

  const sortByDayAsc = (entries) =>
    entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  return {
    totals,
    byTool: sortByNeuronsDesc([...byTool.entries()]),
    byProvider: sortByNeuronsDesc([...byProvider.entries()]),
    byModel: sortByNeuronsDesc([...byModel.entries()]),
    byUser: sortByNeuronsDesc([...byUser.entries()]),
    byDay: sortByDayAsc([...byDay.entries()]),
    byMonth: sortByDayAsc([...byMonth.entries()]),
  };
}

// Client-side search + status filter over fetched rows. `q` matches
// tool / provider / model / email / uid (case-insensitive substring);
// `status` is 'all' | 'success' | 'fail'. Both pages re-run
// aggregateUsage() over the filtered result so KPIs and breakdowns stay
// in sync with what the user is searching for.
export function filterUsageRows(rows = [], q = '', status = 'all') {
  const needle = q.trim().toLowerCase();
  return rows.filter((row) => {
    if (status !== 'all' && row.status !== status) return false;
    if (!needle) return true;
    const hay = [
      row.tool,
      row.provider,
      row.model,
      row.email,
      row.uid,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(needle);
  });
}

// Serialize usage rows into CSV for the export buttons in the reports
// UIs. Firestore timestamps are rendered as local date strings.
export function usageRowsToCsv(rows = []) {
  const escape = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const cols = [
    'createdAt', 'email', 'tool', 'provider', 'model',
    'status', 'count', 'credits', 'neurons', 'errorReason', 'uid',
  ];
  const header = cols.map(escape).join(',');
  const body = rows.map((row) => {
    let ts = row?.createdAt;
    if (ts && typeof ts?.toDate === 'function') ts = ts.toDate();
    else if (ts instanceof Date) { /* keep */ }
    else ts = null;
    const when = ts && !Number.isNaN(ts.getTime()) ? ts.toISOString() : '';
    const vals = {
      createdAt: when,
      email: row?.email,
      tool: row?.tool,
      provider: row?.provider,
      model: row?.model,
      status: row?.status,
      count: row?.count,
      credits: row?.credits,
      neurons: row?.neurons,
      errorReason: row?.errorReason,
      uid: row?.uid,
    };
    return cols.map((c) => escape(vals[c])).join(',');
  });
  return [header, ...body].join('\r\n');
}

// Trigger a client-side CSV download from a string.
export function downloadCsv(filename, csv) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Helper for the Reports UI — compute a Date n days back at UTC
// midnight. Used to anchor 'Last 7 days' / 'Last 30 days' buttons.
export function utcMidnightDaysAgo(days) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - Math.max(0, Math.floor(days)));
  return d;
}

// Firestore writeBatch hard limit. Keep a margin so we never trip it
// even if a future change adds an extra op per row.
const BATCH_DELETE_CHUNK = 400;

/**
 * Admin reset flow. Wipes the `usage_logs` collection by paging
 * through it and issuing batched `delete()`s. Firestore rules only
 * allow delete for the admin email so this RPC is implicitly
 * admin-gated — a non-admin caller will hit `permission-denied` on
 * the very first batch commit and the promise rejects.
 *
 * Returns the total number of rows deleted across all batches.
 *
 * @param {object} [opts]
 * @param {(deleted: number) => void} [opts.onProgress]
 *   Optional callback fired after each batch commits, useful for
 *   driving a progress label in the Reset modal.
 */
export async function clearAllUsageLogs(opts = {}) {
  let total = 0;
  // Loop until the collection is empty. Each pass fetches one chunk
  // (no orderBy — order doesn't matter for a wipe and skipping the
  // sort makes the query faster + cheaper on read).
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const snap = await getDocs(
      query(collection(db, COLLECTION), limit(BATCH_DELETE_CHUNK))
    );
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.forEach((d) => batch.delete(doc(db, COLLECTION, d.id)));
    await batch.commit();
    total += snap.size;
    if (typeof opts.onProgress === 'function') {
      try { opts.onProgress(total); } catch { /* ignore */ }
    }
    // If we got fewer rows than the chunk, the collection is now
    // empty — short-circuit one round-trip.
    if (snap.size < BATCH_DELETE_CHUNK) break;
  }
  return total;
}
