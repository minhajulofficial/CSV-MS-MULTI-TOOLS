// site-bridge-isolated.js — runs in the ISOLATED world on
// csvtree.pro.bd only. Receives the CustomEvent that
// site-bridge-main.js emits with the raw site localStorage payload
// and forwards it to the background service worker. The background
// SW handles deobfuscation and storage.

(() => {
  const EVENT_NAME = 'csvtree:keys-sync';
  let lastSent = '';

  window.addEventListener(EVENT_NAME, (e) => {
    const raw = e.detail?.raw || '';
    const meta = e.detail?.meta || null;
    // Suppress duplicate emissions so we don't hammer chrome.runtime
    // every 4s when nothing actually changed.
    const key = `${raw}|${meta?.uid || ''}`;
    if (key === lastSent) return;
    lastSent = key;
    try {
      chrome.runtime.sendMessage(
        { type: 'csvtree-site-keys-sync', raw, meta },
        () => void chrome.runtime.lastError,
      );
    } catch {
      // Extension context may be invalidated during an update — let
      // the next poll retry.
    }
  });
})();
