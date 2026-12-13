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
    // T-1: the server sends NO code for a provider timeout
    // (api/adobe-tracker.js apifyRun: 50 s abort → 504
    // 'Tracker provider timed out (try a smaller limit).'), so derive
    // it from the message — the page maps timeouts to the
    // vault-unreadable note instead of showing that bare text.
    if (!err.code && /timed out/i.test(err.message)) err.code = 'timeout';
    err.status = res.status;
    err.byoRequired = !!data.byoRequired;
    err.quota = data.quota || null;
    throw err;
  }
  return data; // { ok, assets[], total, cached, provider, approximate, stats, quota, byo, updatedAt }
}

// Vault-unreadable note (T-1) — same wording as the server's
// pool-unavailable message (api/adobe-tracker.js), shown when a search
// times out. A timeout cannot prove the vault is the cause, but the
// note is the actionable guidance: the pool read is the step that
// stalls when Firestore is throttled, and retrying shortly is the fix
// either way.
export const TRACKER_POOL_UNREADABLE_NOTE = 'The site pool could not be read right now. Try again shortly.';

// True for a search timeout: server code 'timeout' (if a future server
// change sends one) or the provider-timeout message text.
export function isTrackerTimeoutError(err) {
  if (!err) return false;
  if (err.code === 'timeout') return true;
  return /timed out/i.test(String(err.message || ''));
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

// 1.2k / 3M style counts. Values that round up to the next unit move to
// it (999,999 used to show as "1000.0k"), and a trailing ".0" is dropped.
export function formatCount(n) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  const fmt = (x) => (x >= 100 ? String(Math.round(x)) : x.toFixed(1).replace(/\.0$/, ''));
  if (v >= 999500) return `${fmt(v / 1000000)}M`;
  if (v >= 1000) return `${fmt(v / 1000)}k`;
  return String(v);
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

// ── Multi-search tabs (tracker upgrade U1) ─────────────────────────────
// Pure tab-list helpers — the page keeps one `tabs[]` array whose items
// are shaped exactly like the old single-search state, so switching
// tabs restores each search instantly instead of wiping it. Tab state
// is memory-only for V1 (a reload starts fresh, as before).
export const MAX_CONTRIBUTOR_TABS = 8;

export function emptyTabSearchState() {
  return {
    input: '',
    query: '',
    sort: 'downloads',
    type: 'all',
    ai: 'all',
    assets: [],
    total: 0,
    resp: { cached: false, provider: '', approximate: false, updatedAt: 0, stats: null, quota: null, byo: false, hasMore: false, totalExact: false },
    loading: false,
    loadingMore: false,
    error: '',
  };
}

// The keyword tab is always first and can never be closed.
export function createKeywordTab() {
  return { id: 'keyword', mode: 'search', title: 'Keyword search', ...emptyTabSearchState() };
}

export function createContributorTab(creatorId) {
  const id = String(creatorId || '').trim();
  return { id: `c-${id}`, mode: 'contributor', title: id || 'Contributor', ...emptyTabSearchState(), input: id };
}

// Blank contributor tab from the "+ Contributor" button — the user
// types the creator ID and hits Analyze; the tab is renamed to its
// canonical c-<id> on the first search (see the page).
export function createEmptyContributorTab() {
  return { id: `c-new-${Date.now()}`, mode: 'contributor', title: 'New contributor', ...emptyTabSearchState() };
}

// Open (or switch to) the contributor tab for a creator ID. Dedups:
// an existing tab is activated, never duplicated. Refuses when 8
// contributor tabs are already open — the caller toasts and keeps the
// current tab (activeTabId is null on 'refused').
export function openContributorTab(tabs, creatorId) {
  const list = Array.isArray(tabs) ? tabs : [];
  const id = `c-${String(creatorId || '').trim()}`;
  const existing = list.find((t) => t.id === id);
  if (existing) return { tabs: list.slice(), activeTabId: id, tab: existing, status: 'existing' };
  const contributorCount = list.filter((t) => t.mode === 'contributor').length;
  if (contributorCount >= MAX_CONTRIBUTOR_TABS) {
    return { tabs: list.slice(), activeTabId: null, tab: null, status: 'refused' };
  }
  const tab = createContributorTab(creatorId);
  return { tabs: [...list, tab], activeTabId: id, tab, status: 'created' };
}

// Close a contributor tab. The keyword tab is unclosable; closing the
// active tab falls back to it.
export function closeTrackerTab(tabs, activeTabId, tabId) {
  if (tabId === 'keyword') return { tabs: (tabs || []).slice(), activeTabId };
  const next = (tabs || []).filter((t) => t.id !== tabId);
  return { tabs: next, activeTabId: activeTabId === tabId ? 'keyword' : activeTabId };
}

// Keep only the keyword tab and the active tab (from the tab dropdown's
// "Close other contributor tabs" action).
export function closeOtherContributorTabs(tabs, activeTabId) {
  const kept = (tabs || []).filter((t) => t.id === 'keyword' || t.id === activeTabId);
  return { tabs: kept, activeTabId };
}

// ── Excel-safe CSV export (tracker upgrade U2) ─────────────────────────
// Columns are CSV Tree's own (unchanged). The file starts with a UTF-8
// BOM and the two ID columns are written as ="<id>" cells, so Excel
// keeps big numeric Creator/Asset IDs as text instead of mangling them
// into scientific notation or dropping digits.
const TRACKER_CSV_COLUMNS = ['id', 'title', 'creator', 'creator_id', 'downloads', 'views', 'category', 'type', 'width', 'height', 'upload_date', 'ai', 'keywords', 'url'];

export function buildTrackerCsv(assets) {
  const head = TRACKER_CSV_COLUMNS.join(',');
  // Text cells starting with = + - @ are prefixed with ' so Excel never
  // runs a title or keyword as a formula (CSV injection).
  const esc = (v) => {
    let t = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const idCell = (v) => `"=""${String(v ?? '').replace(/"/g, '""')}"""`;
  const rows = (assets || []).map((a) => [
    idCell(a.id), esc(a.title), esc(a.creator), idCell(a.creatorId),
    esc(a.downloads ?? ''), esc(a.views ?? ''), esc(a.category),
    esc(a.mediaType || ''), esc(a.width ?? ''), esc(a.height ?? ''),
    esc(a.creationDate || ''), esc(a.isAI ? 'yes' : 'no'),
    esc((a.keywords || []).join(' | ')), esc(a.detailsUrl),
  ].join(','));
  return '\uFEFF' + [head, ...rows].join('\n');
}

// ── Real per-asset prompt generation (tracker upgrade S2) ─────────────
// POST /api/adobe-tracker { action: 'prompt' } — the server charges 1
// credit on success and refunds on failure; the client never charges
// directly (gate.charge cannot — this tool's configured cost is 0).
export async function generateTrackerPrompt({ title, keywords = [], category = '', idToken }) {
  const res = await fetch('/api/adobe-tracker', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
    body: JSON.stringify({ action: 'prompt', title, keywords, category }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const err = new Error(data.message || 'Prompt generation failed.');
    err.code = data.code || '';
    err.refunded = !!data.refunded;
    throw err;
  }
  return { prompt: data.prompt || '', provider: data.provider || '', charged: !!data.charged };
}

// ── ZIP export of thumbnails (tracker upgrade S1) ─────────────────────
// JSZip loads on demand (same pattern as GeneratorWorkbench) so the
// main bundle stays light. Exports the currently loaded assets only;
// a thumbnail that cannot be fetched is skipped silently.
export function sanitizeZipName(value, fallback = 'asset') {
  const clean = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return clean || fallback;
}

export function trackerZipEntryName(asset) {
  const rawExt = String(asset?.thumbnail || '').split('?')[0].split('.').pop();
  const ext = /^[a-z0-9]{2,5}$/i.test(rawExt || '') ? rawExt.toLowerCase() : 'jpg';
  return `${sanitizeZipName(asset?.title || 'asset')}_${sanitizeZipName(asset?.id, 'asset')}.${ext}`;
}

export async function buildTrackerZip(assets, query, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const createZip = deps.createZip || (async () => (await import('jszip')).default);
  const ZipClass = await createZip();
  const zip = new ZipClass();
  const folder = sanitizeZipName(query || 'results', 'results');
  let count = 0;
  let skipped = 0;
  // Six thumbnails in flight at a time (they were fetched one by one).
  const list = (assets || []).slice();
  const used = new Set();
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const asset = list[next];
      next += 1;
      try {
        if (!asset?.thumbnail) { skipped += 1; continue; }
        const res = await fetchImpl(asset.thumbnail);
        if (!res.ok) { skipped += 1; continue; }
        const blob = await res.blob();
        let name = trackerZipEntryName(asset);
        for (let i = 2; used.has(name); i += 1) name = trackerZipEntryName(asset).replace(/(\.[a-z0-9]+)$/, `_${i}$1`);
        used.add(name);
        zip.file(`${folder}/${name}`, blob);
        count += 1;
        if (deps.onProgress) deps.onProgress(count + skipped, list.length);
      } catch {
        skipped += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, list.length) }, worker));
  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, count, skipped };
}

export function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
