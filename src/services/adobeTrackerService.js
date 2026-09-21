// Client for GET /api/adobe-tracker — keyword search + contributor
// portfolio lookup with per-asset download stats.
//
// UI-facing asset shape (every provider normalized server-side):
//   { id, title, creator, creatorId, thumbnail, downloads, views,
//     category, width, height, creationDate, isAI, keywords[], detailsUrl }
// downloads/views may be null when the provider has no counts
// (e.g. the official Adobe API) — render '—' in that case.

export async function searchAdobeTracker({ mode, query, limit = 20, offset = 0, refresh = false, sort = 'downloads', type = 'all', idToken }) {
  const params = new URLSearchParams({ mode, limit: String(limit), offset: String(offset), sort, type });
  if (refresh) params.set('refresh', 'true');
  if (mode === 'contributor') params.set('creatorId', query);
  else params.set('q', query);

  const res = await fetch(`/api/adobe-tracker?${params}`, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.message || `Tracker request failed (${res.status}).`);
  }
  return data; // { ok, assets[], total, cached, provider, approximate, stats, updatedAt }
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
