// Asset Tracker - service layer.
//
// Responsibilities:
//   - merge the internal curated SAMPLE dataset with the user's own assets
//     (imported portfolio CSV, uploaded images, manual entries)
//   - honest data labels: every asset carries dataType/source/confidence and
//     sample rows are clearly not real marketplace numbers
//   - Firestore persistence for user-owned data (at_assets, at_snapshots,
//     at_tracked, at_saved) - owner-scoped subcollections like the rest of
//     the Market Intelligence module
//   - credit charging for AI asset-performance analysis (admin-configurable)

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { SAMPLE_ASSETS } from '../data/assetTracker/assetsSeed';
import { consumeCredits, isAdmin, recordHistory } from './userService';

export const ASSET_TRACKER_CONFIG_DEFAULTS = {
  enabled: true,
  credits: {
    perfAnalysis: 1,
  },
  features: {
    gallery: true,
    detail: true,
    leaderboards: true,
    contributor: true,
    collections: true,
    aiAnalysis: true,
  },
};

export function assetTrackerConfig(settings) {
  const raw = settings?.assetTracker || {};
  const cfg = { ...ASSET_TRACKER_CONFIG_DEFAULTS };
  if (raw.enabled != null) cfg.enabled = raw.enabled;
  if (raw.credits) cfg.credits = { ...cfg.credits, ...raw.credits };
  if (raw.features) cfg.features = { ...cfg.features, ...raw.features };
  return cfg;
}

export function trackerCreditCost(settings, action) {
  return Number(assetTrackerConfig(settings).credits[action]) || 0;
}

// ------------------------------------------------------------ image helper
// Deterministic SVG placeholder thumbnail (per asset category + id). Honest:
// it is clearly a placeholder tile, never a real asset photo. Users upload
// or import real images for their own assets; these are labelled Sample.
const CATEGORY_COLORS = {
  Healthcare: ['#0ea5e9', '#2563eb'],
  Technology: ['#10b981', '#0f766e'],
  'Food & Drink': ['#f59e0b', '#dc2626'],
  Finance: ['#6366f1', '#8b5cf6'],
  Education: ['#facc15', '#f97316'],
  Business: ['#059669', '#065f46'],
  Fashion: ['#ec4899', '#9333ea'],
  Wellness: ['#14b8a6', '#0f766e'],
};

function escapeSvg(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function placeholderThumb(asset) {
  const [c1, c2] = CATEGORY_COLORS[asset?.category] || ['#475569', '#1e293b'];
  const initials = String(asset?.title || 'AT')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => (w[0] || '').toUpperCase())
    .join('');
  const words = String(asset?.title || 'Asset Tracker').slice(0, 34);
  const id = String(asset?.id || '');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="244" viewBox="0 0 320 244">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs>' +
    '<rect width="320" height="244" fill="url(#g)"/>' +
    '<circle cx="270" cy="36" r="60" fill="rgba(255,255,255,0.08)"/>' +
    '<circle cx="40" cy="210" r="46" fill="rgba(255,255,255,0.07)"/>' +
    '<rect x="20" y="20" width="120" height="84" rx="8" fill="rgba(255,255,255,0.16)"/>' +
    '<text x="80" y="72" font-family="Arial,sans-serif" font-size="40" font-weight="bold" text-anchor="middle" fill="rgba(255,255,255,0.9)">' +
    escapeSvg(initials || 'AT') + '</text>' +
    '<text x="20" y="150" font-family="Arial,sans-serif" font-size="14" font-weight="bold" fill="#ffffff">' +
    escapeSvg(words) + '</text>' +
    '<text x="20" y="172" font-family="Arial,sans-serif" font-size="11" fill="rgba(255,255,255,0.75)">' +
    escapeSvg(asset?.contributor || '') + '</text>' +
    '<text x="292" y="232" font-family="Arial,sans-serif" font-size="10" text-anchor="end" fill="rgba(255,255,255,0.6)">' +
    escapeSvg(id) + '</text>' +
    '<text x="20" y="232" font-family="Arial,sans-serif" font-size="9" fill="rgba(255,255,255,0.55)">sample / placeholder</text>' +
    '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// ------------------------------------------------------------ CSV parsing
// Small quote-aware CSV parser (handles commas/escaped quotes in fields).
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQ = false;
  const src = String(text || '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQ) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQ = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

function num(v) {
  const n = Number(String(v || '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function toSeries(first, last) {
  if (!last) return [first];
  const prev = Math.max(0, first);
  const end = Math.max(prev, last);
  const steps = [prev];
  for (let v = prev; v < end; v += Math.max(1, Math.round((end - prev) / 9))) {
    if (steps[steps.length - 1] !== Math.min(v, end)) steps.push(Math.min(v, end));
  }
  if (steps[steps.length - 1] !== end) steps.push(end);
  return steps;
}

const CSV_ALIASES = {
  id: ['id', 'asset_id', 'assetid', 'asset id', 'file id', 'file_id'],
  title: ['title', 'name', 'asset title', 'assetname'],
  contributor: ['contributor', 'author', 'artist', 'portfolio'],
  contentType: ['type', 'content_type', 'content type', 'file type', 'format'],
  category: ['category', 'niche'],
  keywords: ['keywords', 'tags', 'keyword', 'tag'],
  downloads: ['downloads', 'download count', 'dl', 'sales', 'sold'],
  weekDownloads: ['week_downloads', 'week downloads', '7 day', '7days', 'last 7'],
  monthDownloads: ['month_downloads', 'month downloads', '30 day', '30days', 'last 30'],
  growth: ['growth', '%', 'trend'],
  url: ['url', 'link', 'permalink', 'page'],
};

function headerIndex(header) {
  const map = {};
  header.forEach((h, i) => {
    const key = String(h || '')
      .trim()
      .toLowerCase();
    map[key] = i;
    Object.entries(CSV_ALIASES).forEach(([field, aliases]) => {
      if (aliases.includes(key)) map[field] = i;
    });
  });
  return map;
}

/**
 * Parse a user's own portfolio CSV into asset rows. No real-numbers fraud:
 * whatever the numbers are, they come straight from the user's file and are
 * labelled as user-provided / observed on their own portfolio.
 */
export function parsePortfolioCsv(text) {
  const rows = parseCsv(text);
  const header = (rows[0] || []).map((h) => String(h || '').trim());
  const idx = headerIndex(header);
  const guessIndex = idx.keywords;
  const hasHeader = Object.values(idx).some((v) => v !== undefined) || header.length > 2;
  const start = hasHeader ? 1 : 0;
  const assets = [];
  const errors = [];
  let n = 0;
  for (let r = start; r < rows.length; r += 1) {
    const raw = rows[r];
    if (!raw || !raw.length) continue;
    n += 1;
    const pick = (field) => {
      if (idx[field] != null && raw[idx[field]] != null) return String(raw[idx[field]]).trim();
      return '';
    };
    // No header: apply a fixed column order.
    const title =
      pick('title') ||
      (hasHeader ? '' : String(raw[0] || '').trim());
    const contributor = pick('contributor') || (hasHeader ? '' : String(raw[1] || '').trim());
    const downloads = num(pick('downloads') || (hasHeader ? '' : raw[2]));
    if (!title) {
      errors.push(`Row ${n + (hasHeader ? 1 : 0)}: missing title, skipped.`);
      continue;
    }
    const wk = num(pick('weekDownloads'));
    const mo = num(pick('monthDownloads'));
    const content = pick('contentType').toLowerCase();
    const kwText = pick('keywords');
    const keywords = guessIndex != null
      ? raw
          .slice(idx.keywords, idx.keywords + 6)
          .filter((k) => k && String(k).trim())
          .slice(0, 8)
          .map((k) => String(k).trim())
      : String(kwText || '')
          .split(/[;,]/)
          .map((k) => k.trim())
          .filter(Boolean)
          .slice(0, 8);
    assets.push({
      title,
      contributor: contributor || 'My portfolio',
      contentType: ['photo', 'vector', 'video', '3d', 'template'].includes(content) ? content : 'photo',
      category: pick('category') || 'Uncategorized',
      ai: 'unknown',
      keywords,
      url: pick('url') || '',
      perf: {
        downloads,
        d7: wk,
        d30: mo,
        series: toSeries(downloads - mo, downloads),
      },
      thumbUrl: pick('url') && /^https?:\/\//.test(pick('url')) ? pick('url') : '',
    });
  }
  return { assets, errors, rowCount: n };
}

// ------------------------------------------------------------ seed shaping
// The internal sample dataset is only meaningful when the user has nothing
// of their own yet; it is clearly labelled and never passed off as real.
export function sampleAssets() {
  return SAMPLE_ASSETS.map((a) => ({
    ...a,
    thumbUrl: '',
    sample: true,
    dataType: 'imported',
    source: 'sample',
    confidence: 0.5,
    id: a.id,
  }));
}

export const hasSampleAssets = (assets) => (assets || []).some((a) => a.sample);

// --------------------------------------------------------------- Firestore
const assetColl = (uid) => collection(db, 'users', uid, 'at_assets');
const snapColl = (uid) => collection(db, 'users', uid, 'at_snapshots');
const trackColl = (uid) => collection(db, 'users', uid, 'at_tracked');
const saveColl = (uid) => collection(db, 'users', uid, 'at_saved');

async function addOwned(collRef, data) {
  const ref = await addDoc(collRef, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  return ref.id;
}

export function subscribeUserAssets(uid, cb) {
  return onSnapshot(query(assetColl(uid), orderBy('createdAt', 'desc')), cb);
}

export async function listUserAssets(uid) {
  const snap = await getDocs(query(assetColl(uid), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    dataType: d.data().dataType || 'imported',
  }));
}

export async function addUserAsset(uid, asset) {
  return addOwned(assetColl(uid), {
    uid,
    ...asset,
    userOwned: true,
    dataType: asset.dataType || 'imported',
  });
}

export async function updateUserAsset(uid, id, patch) {
  if (!patch) return;
  await updateDoc(doc(assetColl(uid), id), { ...patch, updatedAt: serverTimestamp() });
}

export async function deleteUserAsset(uid, id) {
  await deleteDoc(doc(assetColl(uid), id));
}

// Download/snapshot history - the user's own periodic observed counts.
export function subscribeSnapshots(uid, cb) {
  return onSnapshot(query(snapColl(uid), orderBy('createdAt', 'desc')), cb);
}

export async function addSnapshot(uid, entry) {
  return addOwned(snapColl(uid), { uid, ...entry });
}

export async function deleteSnapshot(uid, id) {
  await deleteDoc(doc(snapColl(uid), id));
}

// Tracked assets - follow growth (127 -> 154, +27).
export function subscribeTracked(uid, cb) {
  return onSnapshot(query(trackColl(uid), orderBy('createdAt', 'desc')), cb);
}

export async function toggleTracked(uid, asset) {
  const snap = await listTracked(uid);
  const existing = snap.find((t) => t.assetId === asset.id);
  if (existing) {
    await deleteDoc(doc(trackColl(uid), existing.id));
    return { tracked: false };
  }
  await addOwned(trackColl(uid), {
    uid,
    assetId: asset.id,
    assetTitle: asset.title,
    contributor: asset.contributor,
    downloads: asset.perf?.downloads || 0,
    note: 'tracked',
  });
  return { tracked: true };
}

export async function listTracked(uid) {
  const snap = await getDocs(query(trackColl(uid), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Saved assets / collections.
export function subscribeSaved(uid, cb) {
  return onSnapshot(query(saveColl(uid), orderBy('createdAt', 'desc')), cb);
}

export async function toggleSaved(uid, asset) {
  const snap = await listSaved(uid);
  const existing = snap.find((s) => s.assetId === asset.id);
  if (existing) {
    await deleteDoc(doc(saveColl(uid), existing.id));
    return { saved: false };
  }
  await addOwned(saveColl(uid), {
    uid,
    assetId: asset.id,
    assetTitle: asset.title,
    contributor: asset.contributor,
    category: asset.category,
  });
  return { saved: true };
}

export async function listSaved(uid) {
  const snap = await getDocs(query(saveColl(uid), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ------------------------------------------------------------ credits
export async function chargeTrackerAction({ user, settings, action, meta = {} }) {
  const cost = trackerCreditCost(settings, action);
  if (cost <= 0) return { allowed: true, cost: 0 };
  if (!user?.uid) return { allowed: false, cost, reason: 'sign-in-required' };
  if (isAdmin(user)) return { allowed: true, cost: 0 };
  const credits = user?.credits ?? 0;
  if (credits < cost) return { allowed: false, cost, reason: 'out-of-credits' };
  await consumeCredits(user.uid, cost);
  recordHistory(user.uid, { kind: 'asset-tracker', action, cost, ...meta }).catch(() => {});
  return { allowed: true, cost };
}

// ------------------------------------------------------------ derived stats
export function statusFor(asset) {
  const p = asset?.perf || {};
  const prevSeries = Array.isArray(p.series) ? p.series : [];
  const latest = p.downloads != null ? Number(p.downloads) : (prevSeries[prevSeries.length - 1] || 0);
  const prev = prevSeries.length ? Number(prevSeries[prevSeries.length - 2]) || latest : latest;
  const d7 = Number(p.d7) || 0;
  const d30 = Number(p.d30) || 0;
  let trend = 'flat';
  if (d7 >= 15) trend = 'rising';
  else if (d7 >= 6) trend = 'climbing';
  else if (d30 > 0 && d7 === 0) trend = 'cooling';
  else if (d7 < 0) trend = 'declining';
  const growth = latest - prev;
  return {
    downloads: latest,
    d7,
    d30,
    growth,
    growthPct: prev > 0 ? Math.round((growth / prev) * 100) : 0,
    velocity: latest > 0 ? Math.round((d7 / Math.max(1, latest)) * 100) : 0,
    trend,
  };
}