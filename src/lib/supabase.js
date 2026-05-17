// Supabase client singleton.
//
// Used for binary file storage (extension zips, icons, screenshots).
// The site's primary auth + database is still Firebase — Supabase is
// only wired in for Storage because Firebase Storage requires the
// paid Blaze plan on new projects, while Supabase has a 1 GB free
// tier with no card on file.
//
// The anon key is safe to expose in client code by design (it's
// gated by Row Level Security on the Supabase side). Writes succeed
// only when the bucket's RLS policy allows it.

import { createClient } from '@supabase/supabase-js';

const url = process.env.REACT_APP_SUPABASE_URL || '';
const anonKey = process.env.REACT_APP_SUPABASE_ANON_KEY || '';

// Default bucket name. Override with REACT_APP_SUPABASE_BUCKET if you
// want extensions stored under a different bucket — handy if the
// project already uses Supabase Storage for other things.
export const SUPABASE_BUCKET =
  process.env.REACT_APP_SUPABASE_BUCKET || 'extensions';

// Lazily build the client so missing config at build-time doesn't
// crash the bundler. `supabase` is `null` until configured; callers
// must handle this — see `isSupabaseConfigured()`.
let _client = null;

export function getSupabase() {
  if (!url || !anonKey) return null;
  if (_client) return _client;
  _client = createClient(url, anonKey, {
    auth: {
      // We don't use Supabase for auth — the site uses Firebase Auth.
      // Disable Supabase's auto-refresh so it doesn't try to manage a
      // session we'll never have.
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return _client;
}

export function isSupabaseConfigured() {
  return !!url && !!anonKey;
}
