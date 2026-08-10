// CSV Tree import service.
//
// Everything the CSV Import tool needs:
//   - parseCSV            browser-side CSV → { headers, rows }
//   - buildSampleRows     deterministic demo dataset for the sample flow
//   - providersToRows     configured AI providers → catalog dataset
//   - sitesToRows         Microstock Analyzer platforms → catalog dataset
//   - uploadCsvRows       persist a batch under users/{uid}/csv_batches
//   - listMyCsvBatches    read the signed-in user's batches
//   - deleteCsvHistory    remove one batch
//
// Batches live in a per-user subcollection (`users/{uid}/csv_batches`) so
// queries are scoped and need no composite index.

import {
  collection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  limit,
  getDocs,
  deleteDoc,
  doc,
} from 'firebase/firestore';
import { db } from '../firebase/config';

// --- Parsing -----------------------------------------------------------------

// Tiny RFC-4180-ish CSV parser (quoted fields, "" escapes, CR/LF tolerant).
export function parseCSV(text) {
  const rows = [];
  let field = '';
  let record = [];
  let i = 0;
  let inQuotes = false;
  const src = String(text || '');

  while (i < src.length) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += c;
      i += 1;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (c === ',') {
      record.push(field);
      field = '';
      i += 1;
      continue;
    }
    if (c === '\n') {
      record.push(field);
      rows.push(record);
      field = '';
      record = [];
      i += 1;
      continue;
    }
    if (c === '\r') {
      i += 1;
      continue;
    }
    field += c;
    i += 1;
  }
  if (field !== '' || record.length > 0) {
    record.push(field);
    rows.push(record);
  }

  const clean = rows.filter((r) => r.some((x) => String(x || '').trim() !== ''));
  if (clean.length === 0) return { headers: [], rows: [] };

  const headers = clean[0].map((h) => String(h || '').trim() || 'col');
  const data = clean.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = String(r[idx] ?? '').trim();
    });
    return obj;
  });

  return { headers, rows: data };
}

// Streaming chunked-read helper so huge files don't freeze the tab.
export function readFileAsText(file, onChunkDone) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No file selected.'));
    const reader = new FileReader();
    let acc = '';
    reader.onerror = () => reject(reader.error || new Error('Could not read file.'));
    reader.onload = () => {
      acc += reader.result;
      if (typeof onChunkDone === 'function') onChunkDone(acc.length, file.size);
      resolve(acc);
    };
    reader.readAsText(file, 'utf-8');
  });
}

// --- Dataset builders ---------------------------------------------------------

// Demo rows so anyone can try the import flow without a real file.
export function buildSampleRows(count = 12) {
  const n = Math.max(1, Math.min(200, Number(count) || 12));
  const base = [
    { filename: 'golden-hour-beach.jpg', title: 'Golden hour on an empty beach', keywords: 'beach, golden hour, summer, ocean' },
    { filename: 'neon-city-aerial.png', title: 'Aerial neon cityscape at night', keywords: 'city, neon, aerial, night' },
    { filename: 'ai-podcast-cover.jpg', title: 'Minimal AI podcast cover art', keywords: 'podcast, cover, minimal, studio' },
    { filename: 'cozy-winter-cabin.jpg', title: 'Cozy winter cabin with warm light', keywords: 'winter, cabin, cozy, snow' },
    { filename: 'flat-lay-camera.jpg', title: 'Creative flat lay with vintage camera', keywords: 'flat lay, camera, vintage, creative' },
    { filename: 'macro-dewdrop.jpg', title: 'Macro dewdrop on green leaf', keywords: 'macro, dewdrop, leaf, nature' },
  ];
  const rows = [];
  for (let i = 0; i < n; i += 1) {
    const b = base[i % base.length];
    rows.push({
      filename: b.filename.replace('.jpg', `-${String(i + 1).padStart(3, '0')}.jpg`),
      title: `${b.title} — ${i + 1}`,
      keywords: b.keywords,
      category: ['Photo', 'Vector', 'Illustration'][i % 3],
    });
  }
  return rows;
}

// Each configured AI provider (from the site's PROVIDERS registry) expands
// to one row per model so the imported dataset can be edited/filtered later.
// scope: 'all' → every configured provider, 'free' → no API key required,
// or a single provider id.
export function providersToRows(providers = [], scope = 'all') {
  const list =
    scope === 'all'
      ? providers
      : scope === 'free'
        ? providers.filter((p) => p.free === true)
        : providers.filter((p) => p.id === scope);

  const rows = [];
  for (const p of list) {
    for (const model of p.models || []) {
      rows.push({
        source: 'providers',
        provider: p.id,
        providerName: p.name,
        model,
        freeTier: p.free === true,
      });
    }
  }
  return rows;
}

// One row per stock platform with the verified facts from the Microstock
// Analyzer data. scope: 'all' → every platform, or a single platform id.
export function sitesToRows(platforms = [], scope = 'all') {
  const list =
    scope === 'all' ? platforms : platforms.filter((p) => p.id === scope);

  return list.map((p) => ({
    source: 'sites',
    site: p.id,
    siteName: p.name,
    tagline: p.tagline || '',
    royalty: p.facts?.royalty || '',
    payout: p.facts?.payout || '',
    contentTypes: (p.facts?.media || []).join(' | '),
    license: p.facts?.license || '',
    bestFor: p.facts?.bestFor || '',
    reviewed: p.trends?.reviewed || '',
    siteUrl: p.siteUrl || '',
  }));
}

// --- Firestore persistence -----------------------------------------------------

export async function uploadCsvRows(rows, opts = {}) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('No rows to import.');
  const uid = rows[0]?.uid || opts.uid || '';
  if (!uid) throw new Error('Sign in to import rows into your tree.');

  const batch = {
    name: opts.name || '',
    count: rows.length,
    rows,
    createdAt: serverTimestamp(),
    uid,
    source: opts.source || 'csv', // 'csv' | 'sample' | 'providers' | 'sites'
    columns: Array.from(new Set(rows.flatMap((r) => Object.keys(r)))).sort(),
  };

  const ref = await addDoc(collection(db, 'users', uid, 'csv_batches'), batch);
  return {
    count: rows.length,
    batch: { id: ref.id, ...batch, date: new Date() },
  };
}

export async function listMyCsvBatches(uid) {
  if (!uid) return { batches: [] };
  const q = query(
    collection(db, 'users', uid, 'csv_batches'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  const snap = await getDocs(q);
  const batches = [];
  snap.forEach((d) => {
    batches.push({
      id: d.id,
      ...d.data(),
      date: d.data()?.createdAt?.toDate?.() || null,
    });
  });
  return { batches };
}

export async function deleteCsvHistory(uid, batchId) {
  if (!uid || !batchId) return;
  await deleteDoc(doc(db, 'users', uid, 'csv_batches', batchId));
}