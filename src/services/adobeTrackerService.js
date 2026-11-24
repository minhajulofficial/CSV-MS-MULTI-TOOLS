// Client for GET /api/adobe-tracker — keyword search + contributor
// portfolio lookup with per-asset download stats.
//
// UI-facing asset shape (every provider normalized server-side):
//   { id, title, creator, creatorId, thumbnail, downloads, views,
//     category, width, height, creationDate, isAI, keywords[], detailsUrl }
// downloads/views may be null when the provider has no counts
// (e.g. the official Adobe API) — render '—' in that case.

export async function searchAdobeTracker({ mode, query, limit = 20, offset = 0, refresh = false, sort = 'downloads', type = 'all', ai = 'all', idToken }) {
  const params = new URLSearchParams({ mode, limit: String(limit), offset: String(offset), sort, type, ai });
  if (refresh) params.set('refresh', 'true');
  if (mode === 'contributor') params.set('creatorId', query);
  else params.set('q', query);

  const res = await fetch(`/api/adobe-tracker?${params}`, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const err = new Error(data.message || `Tracker request failed (${res.status}).`);
    err.code = data.code || '';
    err.byoRequired = !!data.byoRequired;
    err.quota = data.quota || null;
    throw err;
  }
  return data; // { ok, assets[], total, cached, provider, approximate, stats, quota, byo, updatedAt }
}

// API status for the in-tool manager: connection, identity, usage
// vs limits and this cycle's spend for the caller's own key.
export async function getTrackerApiStatus(idToken) {
  const res = await fetch('/api/adobe-tracker?action=status', {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Status check failed.');
  }
  return data.status || { connected: false };
}

// Lightweight quota read (S4): renders the quota chip before the first
// search — no provider call, no quota spent.
export async function getTrackerQuota(idToken) {
  const res = await fetch('/api/adobe-tracker?action=quota', {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Quota check failed.');
  }
  return { quota: data.quota || null, hasKey: !!data.hasKey, contribution: data.contribution || null };
}

// Save the caller's own Apify key (S3). The server verifies it live
// against Apify first and rejects invalid keys; the stored value is
// AES-encrypted server-side — the client never writes the key itself.
export async function saveTrackerKey(key, idToken) {
  const res = await fetch('/api/adobe-tracker', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
    body: JSON.stringify({ action: 'saveKey', key }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const err = new Error(data.message || 'Could not save the key.');
    err.code = data.code || '';
    throw err;
  }
  return data; // { ok, username, planId }
}

export async function removeTrackerKey(idToken) {
  const res = await fetch('/api/adobe-tracker', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
    body: JSON.stringify({ action: 'removeKey' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Could not remove the key.');
  }
  return data;
}

// Contribute the caller's own key to the site pool (V7). The key value
// never travels in the request — the server loads the caller's saved
// BYO key, re-probes it live and upserts it into the vault. Returns
// { ok, added, already, bonusGranted }.
export async function contributeTrackerKey(idToken) {
  const res = await fetch('/api/adobe-tracker', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
    body: JSON.stringify({ action: 'contribute' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const err = new Error(data.message || 'Could not share the key.');
    err.code = data.code || '';
    throw err;
  }
  return data;
}

// Client-side contribution backfill (V7 §17): keys saved before the
// auto-contribute wiring never reached the vault. One contribute call
// per page load, best-effort — the server dedups, so repeats are
// no-ops, and a failure never surfaces to the user.
let trackerBackfillDone = false;
export async function contributeTrackerBackfill(idToken) {
  if (trackerBackfillDone) return { contributed: 0 };
  trackerBackfillDone = true;
  if (!idToken) return { contributed: 0 };
  try {
    const data = await contributeTrackerKey(idToken);
    return { contributed: data.added ? 1 : 0, already: !!data.already, bonusGranted: Number(data.bonusGranted) || 0 };
  } catch {
    return { contributed: 0 };
  }
}

// Test-only reset for the once-per-load guard.
export function resetTrackerBackfill() {
  trackerBackfillDone = false;
}

// Stop sharing the caller's key with the site pool (V7 §6 rule B).
// The BYO copy is untouched — the key keeps working for own searches.
export async function uncontributeTrackerKey(idToken) {
  const res = await fetch('/api/adobe-tracker', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
    body: JSON.stringify({ action: 'uncontribute' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.message || 'Could not stop sharing.');
  }
  return data; // { ok, removed }
}

export function formatCount(n) {
  if (n == null) return '—';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function timeAgo(ts) {
  if (!ts) return '';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

// "27 days ago" / "3 years ago" style relative age from a date string.
export function ageFromDate(dateStr) {
  if (!dateStr) return '';
  const t = new Date(String(dateStr).replace(' ', 'T')).getTime();
  if (!Number.isFinite(t)) return '';
  const days = Math.max(0, Math.floor((Date.now() - t) / 86400000));
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  if (days < 365) {
    const m = Math.floor(days / 30);
    return m === 1 ? '1 month ago' : `${m} months ago`;
  }
  const y = Math.floor(days / 365);
  return y === 1 ? '1 year ago' : `${y} years ago`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "20 Jun 2023" style display date.
export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(String(dateStr).replace(' ', 'T'));
  if (!Number.isFinite(d.getTime())) return String(dateStr).slice(0, 10) || '—';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
