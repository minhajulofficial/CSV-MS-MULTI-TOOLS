// site-bridge-main.js — runs in the **MAIN** world on csvtree.pro.bd
// only. Reads the site's localStorage + the live user doc that
// AuthContext exposes via `window.dispatchEvent('csvtree:user-sync')`
// and forwards both via CustomEvents that site-bridge-isolated.js
// listens for.
//
// We deliberately keep this file dependency-free (no imports) so Vite
// emits a small, self-contained bundle that's safe to inject into the
// page's own JS context.

(() => {
  // Mirror the key the site uses in src/services/aiApi.js's
  // STORAGE_KEY. If the site rotates this name, this constant has to
  // change too.
  const STORAGE_KEY = 'csvtree_api_keys_v2';
  const WORKBENCH_KEY = 'csvtree_workbench_settings';
  const KEYS_EVENT = 'csvtree:keys-sync';
  const USER_EVENT = 'csvtree:user-sync';
  const DEBIT_PUSH = 'csvtree:extension-credit-debit-push';   // isolated → main
  const DEBIT_SITE = 'csvtree:extension-credit-debit';        // main → site (AuthContext listens)

  let lastUserDoc = null;
  let lastExtConfig = null;

  // The AuthContext fires this whenever `userDoc` changes (sign-in,
  // sign-out, credit deduction, monthly reset, plan upgrade) and
  // whenever the admin updates the credit policy. We hold on to the
  // latest values so a fresh page load can ask for them.
  window.addEventListener(USER_EVENT, (e) => {
    lastUserDoc = (e && e.detail && e.detail.userDoc) || null;
    lastExtConfig = (e && e.detail && e.detail.extConfig) || null;
    emitKeysAndUser();
  });

  function emitKeysAndUser() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || '';
      const workbenchRaw = localStorage.getItem(WORKBENCH_KEY) || '';
      const meta = {
        uid: (window.firebase && window.firebase.auth && window.firebase.auth().currentUser?.uid)
          || lastUserDoc?.uid
          || null,
        ts: Date.now(),
      };
      window.dispatchEvent(new CustomEvent(KEYS_EVENT, {
        detail: { raw, workbenchRaw, meta, userDoc: lastUserDoc, extConfig: lastExtConfig },
      }));
    } catch {
      // Site may not have the store yet, ignore.
    }
  }

  // First sync as soon as the page is interactive.
  emitKeysAndUser();

  // Re-sync when the storage event fires (changes in another tab).
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === STORAGE_KEY || e.key === WORKBENCH_KEY) emitKeysAndUser();
  });

  // Light poll in case the user adds a key in the same tab — the
  // `storage` event doesn't fire in the originating tab. 4s is below
  // the user's perception of "instant" without being chatty.
  setInterval(emitKeysAndUser, 4000);

  // Re-sync when the page becomes visible again (covers users
  // switching tabs).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') emitKeysAndUser();
  });

  // ------------------------------------------------------------------
  // Extension → site debit forwarding. The isolated world dispatches
  // DEBIT_PUSH on document; we re-dispatch on window as DEBIT_SITE so
  // AuthContext (running in MAIN world) can hear it and call
  // consumeCredits().
  // ------------------------------------------------------------------
  document.addEventListener(DEBIT_PUSH, (e) => {
    const detail = (e && e.detail) || {};
    window.dispatchEvent(new CustomEvent(DEBIT_SITE, { detail }));
  });

  // The side panel's "Reload sync" asks the SW to tell this page to
  // re-emit keys + userDoc so a stale credit balance/cost is refreshed
  // immediately instead of waiting up to 4s for the poll.
  document.addEventListener('csvtree:force-sync', () => emitKeysAndUser());
})();
