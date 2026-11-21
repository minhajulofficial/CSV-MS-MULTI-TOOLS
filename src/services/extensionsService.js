// Extensions catalog service.
//
// The catalog is a hybrid: a small built-in seed list (shipped as static
// assets in /public/extensions/) is merged with admin-uploaded entries
// stored in Firestore (collection `extensions`) + Firebase Storage
// (paths `extensions/{id}/...`). The seed entries are visible on day 1
// without any admin action; admins can override them by creating a
// Firestore doc with the same id, or hide them via the `unpublished`
// flag.
//
// Public reads (`listPublishedExtensions`, `getExtension`) only return
// `published !== false` rows so admins can stage drafts. The admin
// list (`listAllExtensions`) returns everything regardless of flag.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  serverTimestamp,
  increment,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { getSupabase, SUPABASE_BUCKET, isSupabaseConfigured } from '../lib/supabase';

const EXT_COLLECTION = 'extensions';

// Storage layout inside the Supabase bucket. Every extension's files
// live under a folder keyed by id so deleting an extension is a
// simple recursive remove on `extensions/{id}/`.
function bundleObjectPath(id) {
  return `${id}/bundle.zip`;
}
function iconObjectPath(id) {
  return `${id}/icon.png`;
}
function screenshotObjectPath(id, index, ext) {
  return `${id}/screenshot-${index}.${ext}`;
}

// Throw a friendly error if Supabase isn't configured. Used by the
// upload helpers so admins on a fresh install see a clear "configure
// Supabase first" message instead of a cryptic null-pointer crash.
function requireSupabase() {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Supabase is not configured. Set REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY env vars, or paste an external URL in the form instead.'
    );
  }
  const client = getSupabase();
  if (!client) {
    throw new Error('Supabase client failed to initialise.');
  }
  return client;
}

// Slugify a name into a Firestore-safe id. Lowercase, dashes, no spaces
// or punctuation. Used by the admin form when the admin starts typing
// a name and we auto-fill the id field.
export function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

// Built-in seed entries. These ship as static assets in /public so the
// /extensions page has content even on a brand-new Firestore. Admins
// can override any of these by creating a Firestore doc with the same
// id (Firestore wins). Mark `seed: true` so the admin UI can show a
// "Built-in" badge and disable destructive actions where appropriate.
export const SEED_EXTENSIONS = [
  {
    id: 'flow-image-automation',
    name: 'Flow Image Automation - Auto Text to Image',
    shortDescription: 'Auto generate and download images at scale on Google Flow.',
    description:
      'Batch process text-to-image prompts on Google Flow (labs.google) with auto-download. Side panel control lets you queue prompts, run them sequentially, and save every generated image to disk without clicking through one by one. Built for stock contributors generating large catalogs.',
    howToUse: `## Quick start

1. Install the extension (see Install guide below).
2. Visit https://labs.google/fx/tools/flow on Chrome.
3. Click the Flow Image Automation icon in the toolbar — a side panel opens on the right.
4. Paste your prompts (one per line) into the side panel textarea.
5. Click **Start** — the extension will:
   - Submit each prompt to Google Flow in turn
   - Wait for the image to render
   - Auto-download the resulting image to your default Downloads folder
   - Move to the next prompt
6. Watch the progress bar in the side panel. You can pause / stop any time.

## Tips

- Use one prompt per line. Blank lines are skipped.
- Output filenames include the prompt prefix and a timestamp.
- Free Google Flow tier rate-limits — keep batches under ~20 at a time to avoid throttling.
- If the side panel doesn't open, right-click the toolbar icon → "Open side panel".

## Permissions explained

- \`labs.google\` host permission — required to read/submit prompts on the Flow page.
- \`downloads\` — saves images to your computer.
- \`sidePanel\` — renders the control UI.
- \`debugger\` — required by Chrome's automation API to programmatically click the generate button (Flow's button uses React event handlers that plain DOM clicks don't reach).`,
    version: '1.0.0',
    author: 'CSV Tree',
    category: 'automation',
    targetSites: ['labs.google'],
    iconUrl: '/extensions/flow-image-automation-icon.png',
    screenshots: [],
    downloadUrl: '/extensions/flow-image-automation-v1.0.0.zip',
    fileName: 'flow-image-automation-v1.0.0.zip',
    fileSize: 64844,
    featured: true,
    published: true,
    downloads: 0,
    seed: true,
  },
  {
    id: 'ai-metadata-generator',
    name: 'CSV Tree - AI Metadata Generator',
    shortDescription: 'Auto-generate AI titles, descriptions and keywords for your stock submissions.',
    description:
      'Generate complete metadata (title, description, keywords and category) for stock contributors — right inside Adobe Stock, Shutterstock, Freepik, Dreamstime, Vecteezy, 123RF, Pixabay, DepositPhotos and StockSaver. Uses the API keys you save in your CSV Tree account (Groq, Gemini, OpenAI, Mistral, OpenRouter, Cloudflare and more) with automatic cross-provider fallback. Sign in once on csvtree.pro.bd and credits, plan and keys sync to the extension automatically.',
    howToUse: `## Quick start

1. Install the extension (see Install guide below).
2. Open csvtree.pro.bd and sign in — add at least one AI provider API key in Settings → API Keys (Groq's free tier is the easiest to start with).
3. Visit any supported stock contributor site (Adobe Stock, Shutterstock, Freepik, Dreamstime, etc.).
4. Click the CSV Tree toolbar icon to open the side panel, or use the in-page panel.
5. Click **Detect Asset** to pick the asset, then **Generate** — the extension calls your saved AI providers in order and falls back automatically if one fails.
6. Review the title, description and keywords, then **Apply to Form** or **Copy All**.

## Credits

- Generations may deduct credits from your CSV Tree account (the per-run credit cost is set by the admin).
- Premium accounts can customize the metadata formula (title style, keyword counts, custom instructions).`,
    version: '2.3.16',
    author: 'CSV Tree',
    category: 'metadata',
    targetSites: [
      'contributor.stock.adobe.com',
      'submit.shutterstock.com',
      'contributor.freepik.com',
      'dreamstime.com',
      'vecteezy.com',
      '123rf.com',
      'pixabay.com',
      'depositphotos.com',
      'stocksaver.app',
    ],
    iconUrl: '/extensions/csvtree-ai-metadata-generator-icon.png',
    screenshots: [],
    downloadUrl: '/extensions/csvtree-ai-metadata-generator-v2.3.14.zip',
    fileName: 'csvtree-ai-metadata-generator-v2.3.14.zip',
    fileSize: 118332,
    featured: true,
    published: true,
    downloads: 0,
    seed: true,
  },
  {
    id: 'photoroom',
    name: 'CSV Tree - Photoroom',
    shortDescription: 'Photoroom image editing tools right inside your browser, with licensed access.',
    description:
      'Bring Photoroom-style editing to your browser workflow. Remove backgrounds, clean up product photos and apply AI touches without bouncing between tabs — powered by the CSV Tree Photoroom license and credit system. Licenses, credit balance, featured product catalog and remote update control are managed from your CSV Tree account (csvtree.pro.bd) and synced to the extension automatically.',
    howToUse: `## Quick start

1. Install the extension (see Install guide below).
2. Open csvtree.pro.bd and sign in — issue or buy a license key if you do not have one yet.
3. Open app.photoroom.com and remove the background of an image (batch or single editor).
4. Click the extension's Download Images button to save the finished images as a PNG ZIP (1 credit per image).

## Licenses & credits

- Every install validates against CSV Tree's license server (\`/api/activate\`, \`/api/validate\`).
- Tool usage can deduct credits from your account — the current credit balance shows next to the Download button.
- Trials may be hidden based on the admin's global promo settings.

## Permissions explained

- \`downloads\` — saves edited images to your computer.
- \`storage\` — keeps your license and settings on this device.
- \`https://app.photoroom.com/*\` — runs the extension inside Photoroom's batch and single-image editors. The extension automates Photoroom's own page; it calls no Photoroom API.`,
    version: '1.0.7',
    author: 'Robitech',
    category: 'photography',
    targetSites: ['app.photoroom.com', 'www.photoroom.com'],
    iconUrl: '/extensions/csvtree-photoroom-icon.png',
    screenshots: [],
    downloadUrl: '/extensions/csvtree-photoroom-v1.0.7.zip',
    fileName: 'csvtree-photoroom-v1.0.7.zip',
    fileSize: 167029,
    featured: true,
    published: true,
    downloads: 0,
    seed: true,
  },
];

// Merge a built-in seed entry with any Firestore overrides. Firestore
// fields win — admins can rename, change icons, hide, etc. without
// editing the source code.
function mergeWithSeed(seed, fsDoc) {
  if (!fsDoc) return seed;
  // A `seedRef` doc is only an auto-mirror created when someone first
  // clicks Download (see incrementDownloadCount) — it snapshots the seed
  // at that moment, so its copy of version/url/fileSize is stale once the
  // seed bumps. Keep the seed's catalog fields authoritative for those and
  // only keep the counters/updatedAt from Firestore.
  if (fsDoc.seedRef === true) {
    return {
      ...seed,
      ...fsDoc,
      version: seed.version,
      downloadUrl: seed.downloadUrl,
      fileName: seed.fileName,
      fileSize: seed.fileSize,
      name: seed.name,
      shortDescription: seed.shortDescription,
      description: seed.description,
      howToUse: seed.howToUse,
      targetSites: Array.isArray(fsDoc.targetSites) ? fsDoc.targetSites : seed.targetSites,
      screenshots: Array.isArray(fsDoc.screenshots) ? fsDoc.screenshots : seed.screenshots,
      seed: true,
    };
  }
  return {
    ...seed,
    ...fsDoc,
    targetSites: Array.isArray(fsDoc.targetSites) ? fsDoc.targetSites : seed.targetSites,
    screenshots: Array.isArray(fsDoc.screenshots) ? fsDoc.screenshots : seed.screenshots,
    seed: true,
  };
}

// Read all extensions (seed-merged + Firestore-only), sorted with
// `featured` first, then by `updatedAt` desc with a fallback to
// `createdAt`. Includes draft / unpublished entries — for admin use.
export async function listAllExtensions() {
  const seedById = new Map(SEED_EXTENSIONS.map((s) => [s.id, s]));
  const fsList = [];
  try {
    const q = query(collection(db, EXT_COLLECTION));
    const snap = await getDocs(q);
    snap.forEach((d) => fsList.push({ id: d.id, ...d.data() }));
  } catch {
    // Firestore rules / network failure — fall back to seeds only.
  }

  const out = [];
  const seenIds = new Set();
  for (const fs of fsList) {
    if (seedById.has(fs.id)) {
      out.push(mergeWithSeed(seedById.get(fs.id), fs));
    } else {
      out.push({ ...fs, seed: false });
    }
    seenIds.add(fs.id);
  }
  // Append seeds that have no Firestore override.
  for (const seed of SEED_EXTENSIONS) {
    if (!seenIds.has(seed.id)) out.push(seed);
  }

  out.sort((a, b) => {
    const fa = a.featured ? 1 : 0;
    const fb = b.featured ? 1 : 0;
    if (fa !== fb) return fb - fa;
    const ta = toMillis(a.updatedAt) || toMillis(a.createdAt) || 0;
    const tb = toMillis(b.updatedAt) || toMillis(b.createdAt) || 0;
    return tb - ta;
  });
  return out;
}

// Public read — same as listAllExtensions but filters out unpublished
// rows. Use this on the /extensions page.
export async function listPublishedExtensions() {
  const all = await listAllExtensions();
  return all.filter((e) => e.published !== false);
}

// Fetch a single extension by id. Returns null when not found. Honours
// the seed fallback so /extensions/flow-image-automation works even
// without a Firestore doc.
export async function getExtension(id) {
  if (!id) return null;
  const seed = SEED_EXTENSIONS.find((s) => s.id === id);
  try {
    const snap = await getDoc(doc(db, EXT_COLLECTION, id));
    if (snap.exists()) {
      const fsDoc = { id: snap.id, ...snap.data() };
      return seed ? mergeWithSeed(seed, fsDoc) : fsDoc;
    }
  } catch {
    // Fall through to seed-only.
  }
  return seed || null;
}

// Save / update an extension's metadata in Firestore. Pass `merge: true`
// so partial updates from the admin form don't wipe other fields.
export async function saveExtension(id, data) {
  if (!id) throw new Error('Extension id is required.');
  const payload = {
    ...data,
    updatedAt: serverTimestamp(),
  };
  if (!('createdAt' in data)) payload.createdAt = serverTimestamp();
  await setDoc(doc(db, EXT_COLLECTION, id), payload, { merge: true });
}

// Delete the Firestore doc + any Storage objects under
// {bucket}/{id}/*. Best-effort on Storage — Firestore deletion is
// the source of truth.
export async function deleteExtension(id) {
  if (!id) return;
  if (isSupabaseConfigured()) {
    // Try to delete known Storage paths. If the doc never had uploads
    // (e.g. URLs were external), Supabase returns success for missing
    // keys, so this is safe to call unconditionally. Screenshots can't
    // be enumerated without a list call — caller should manage those
    // separately or we'd add a `list({ prefix })` here.
    try {
      const client = getSupabase();
      await client.storage
        .from(SUPABASE_BUCKET)
        .remove([bundleObjectPath(id), iconObjectPath(id)]);
    } catch {
      // Network / permission failure — Firestore delete is the source
      // of truth, so swallow.
    }
  }
  await deleteDoc(doc(db, EXT_COLLECTION, id));
}

// Upload an extension's zip bundle to Supabase Storage. Returns the
// public download URL + size so the admin form can persist them on the
// Firestore doc. We store every version at the same path (overwrite,
// `upsert: true`) so the latest version is always served — versioned
// history would blow up the bucket and isn't needed for v1.
export async function uploadExtensionBundle(id, file, onProgress) {
  if (!id) throw new Error('Extension id is required.');
  if (!file) throw new Error('Bundle file is required.');
  const client = requireSupabase();
  const path = bundleObjectPath(id);
  // Note: Supabase JS SDK doesn't expose upload progress in the
  // browser. Fake a 0% → 100% step so the admin form's UI matches the
  // previous Firebase Storage behaviour.
  if (onProgress) onProgress(0);
  const { error } = await client.storage
    .from(SUPABASE_BUCKET)
    .upload(path, file, {
      contentType: 'application/zip',
      upsert: true,
      cacheControl: '3600',
    });
  if (error) throw error;
  if (onProgress) onProgress(100);
  const { data: pub } = client.storage.from(SUPABASE_BUCKET).getPublicUrl(path);
  return { url: pub.publicUrl, size: file.size };
}

// Upload an icon image to Storage. Same overwrite-by-path strategy.
export async function uploadExtensionIcon(id, file) {
  if (!id) throw new Error('Extension id is required.');
  if (!file) throw new Error('Icon file is required.');
  const client = requireSupabase();
  const path = iconObjectPath(id);
  const { error } = await client.storage
    .from(SUPABASE_BUCKET)
    .upload(path, file, {
      contentType: file.type || 'image/png',
      upsert: true,
      cacheControl: '3600',
    });
  if (error) throw error;
  const { data: pub } = client.storage.from(SUPABASE_BUCKET).getPublicUrl(path);
  return pub.publicUrl;
}

// Upload a single screenshot. Caller is responsible for managing the
// screenshots[] array on the Firestore doc — we just hand back the URL.
export async function uploadExtensionScreenshot(id, file, index) {
  if (!id) throw new Error('Extension id is required.');
  if (!file) throw new Error('Screenshot file is required.');
  const client = requireSupabase();
  const safeIdx = Number.isFinite(index) ? index : Date.now();
  const ext = (file.name.split('.').pop() || 'png').toLowerCase();
  const path = screenshotObjectPath(id, safeIdx, ext);
  const { error } = await client.storage
    .from(SUPABASE_BUCKET)
    .upload(path, file, {
      contentType: file.type || 'image/png',
      upsert: true,
      cacheControl: '3600',
    });
  if (error) throw error;
  const { data: pub } = client.storage.from(SUPABASE_BUCKET).getPublicUrl(path);
  return pub.publicUrl;
}

// Atomically increment the `downloads` counter on an extension. Used
// when a user clicks Download on the detail page. Best-effort — a
// permission or network failure must NOT block the download itself,
// so callers should swallow errors.
export async function incrementDownloadCount(id) {
  if (!id) return;
  const seed = SEED_EXTENSIONS.find((s) => s.id === id);
  if (seed) {
    // Seed entries don't have a Firestore doc by default. Create one
    // on first download with the seed defaults + counter set to 1, so
    // subsequent increments work normally. setDoc with merge handles
    // both first-time and repeat increments.
    try {
      await setDoc(
        doc(db, EXT_COLLECTION, id),
        {
          downloads: increment(1),
          updatedAt: serverTimestamp(),
          // Persist the seed metadata so the admin tab can see the
          // doc exists even before they've explicitly overridden it.
          name: seed.name,
          version: seed.version,
          seedRef: true,
        },
        { merge: true },
      );
      return;
    } catch {
      // Anonymous Firestore writes may be blocked by rules — silent fail.
      return;
    }
  }
  try {
    await updateDoc(doc(db, EXT_COLLECTION, id), {
      downloads: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Silent — counter is best-effort.
  }
}

// Format the byte size for display ("64.8 KB", "1.2 MB"). Mirrors the
// `formatBytes` helper in aiApi.js but kept local to avoid the import
// dependency in a tiny pure helper.
export function formatExtSize(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '';
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1024 / 1024).toFixed(2)} MB`;
}

// Convert a Firestore Timestamp / Date / number into a millisecond
// value. Used for sorting; returns 0 on any unrecognisable input.
function toMillis(t) {
  if (!t) return 0;
  if (typeof t === 'number') return t;
  if (typeof t.toMillis === 'function') return t.toMillis();
  if (t instanceof Date) return t.getTime();
  return 0;
}
