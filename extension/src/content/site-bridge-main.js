// site-bridge-main.js — runs in the **MAIN** world on csvtree.pro.bd
// only. Reads the site's localStorage (which the ISOLATED world can't
// see) and forwards the raw payload via a CustomEvent that
// site-bridge-isolated.js listens for.
//
// We deliberately keep this file dependency-free (no imports) so Vite
// emits a small, self-contained bundle that's safe to inject into the
// page's own JS context.

(() => {
  // Mirror the key the site uses in src/services/aiApi.js's
  // STORAGE_KEY. If the site rotates this name, this constant has to
  // change too.
  const STORAGE_KEY = 'csvtree_api_keys_v2';
  const EVENT_NAME = 'csvtree:keys-sync';

  function emit() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || '';
      const meta = {
        uid: (window.firebase?.auth?.()?.currentUser?.uid) || null,
        ts: Date.now(),
      };
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { raw, meta } }));
    } catch {
      // Site may not have the store yet, ignore.
    }
  }

  // First sync as soon as the page is interactive.
  emit();

  // Re-sync when the storage event fires (changes in another tab).
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === STORAGE_KEY) emit();
  });

  // Light poll in case the user adds a key in the same tab — the
  // `storage` event doesn't fire in the originating tab. 4s is below
  // the user's perception of "instant" without being chatty.
  setInterval(emit, 4000);

  // Re-sync when the page becomes visible again (covers users
  // switching tabs).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') emit();
  });
})();
