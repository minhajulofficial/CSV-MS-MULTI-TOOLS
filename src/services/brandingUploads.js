// Branding uploads (header logo, favicon, OG image) to Supabase Storage.
//
// The admin panel's Branding + SEO fields upload through here, so the logo
// can be swapped any time without a redeploy — the public URL is saved on
// the Firestore settings doc and picked up live by SiteBrand / SiteMeta.
//
// Uses the same bucket + env config as the extension uploads
// (REACT_APP_SUPABASE_URL, REACT_APP_SUPABASE_ANON_KEY,
// REACT_APP_SUPABASE_BUCKET). Files are timestamped per upload so a new
// logo never serves a stale cached copy.

import { getSupabase, SUPABASE_BUCKET, isSupabaseConfigured } from '../lib/supabase';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB — plenty for logo/favicon/OG

function friendlyError(err) {
  const msg = String(err?.message || err || '');
  const lower = msg.toLowerCase();
  if (lower.includes('bucket') && lower.includes('not found')) {
    return `Storage bucket "${SUPABASE_BUCKET}" not found. Create it (public) in the Supabase dashboard → Storage, then retry.`;
  }
  if (lower.includes('row-level security') || lower.includes('rls') || lower.includes('new row violates')) {
    return 'Supabase rejected the upload (RLS policy). Add a storage INSERT policy allowing the anon role on this bucket, then retry.';
  }
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('failed to fetch')) {
    return 'Network error reaching Supabase. Check REACT_APP_SUPABASE_URL + key, or paste an external image URL instead.';
  }
  return msg || 'Upload failed. Paste an external image URL instead.';
}

function extFor(file) {
  const fromName = String(file?.name || '').split('.').pop() || '';
  const clean = fromName.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (clean && clean.length <= 5) return clean;
  if (file?.type === 'image/jpeg') return 'jpg';
  if (file?.type === 'image/svg+xml') return 'svg';
  if (file?.type === 'image/webp') return 'webp';
  return 'png';
}

/**
 * Upload a branding image. `slot` is one of 'logo' | 'logo-dark' |
 * 'footer-logo' | 'favicon' | 'og-image' (used for the storage path
 * only). Resolves with the public URL.
 */
export async function uploadBrandImage(file, slot = 'logo') {
  if (!file) throw new Error('No file selected.');
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPG, SVG or WebP).');
  }
  if (file.size > MAX_BYTES) {
    throw new Error('Image is too large — please keep it under 5 MB.');
  }
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Supabase is not configured. Set REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY env vars and redeploy, or paste an external image URL instead.'
    );
  }
  const client = getSupabase();
  if (!client) throw new Error('Supabase client failed to initialise.');

  const safeSlot = /^(logo|logo-dark|footer-logo|favicon|og-image)$/.test(slot) ? slot : 'logo';
  const path = `branding/${safeSlot}-${Date.now()}.${extFor(file)}`;

  try {
    const { error } = await client.storage
      .from(SUPABASE_BUCKET)
      .upload(path, file, {
        contentType: file.type || 'image/png',
        upsert: true,
        cacheControl: '3600',
      });
    if (error) throw error;
  } catch (err) {
    throw new Error(friendlyError(err));
  }

  const { data } = client.storage.from(SUPABASE_BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Upload succeeded but no public URL was returned.');
  return data.publicUrl;
}
