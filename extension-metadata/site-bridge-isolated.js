// site-bridge-isolated.js — runs in the ISOLATED world on
// csvtree.pro.bd only. Receives the CustomEvent that
// site-bridge-main.js emits with the raw site localStorage payload +
// the live user doc, and forwards them to the background service
// worker. The background SW handles deobfuscation and storage.
//
// Also listens for `extension-credit-debit` messages from the SW and
// re-dispatches them as a document event so the MAIN-world bridge
// can hop the isolation boundary and trigger consumeCredits() on the
// site.

(() => {
  const KEYS_EVENT = 'csvtree:keys-sync';
  const DEBIT_PUSH = 'csvtree:extension-credit-debit-push';
  let lastSent = '';

  window.addEventListener(KEYS_EVENT, (e) => {
    const raw = e.detail?.raw || '';
    const workbenchRaw = e.detail?.workbenchRaw || '';
    const meta = e.detail?.meta || null;
    const userDoc = e.detail?.userDoc || null;
    const extConfig = e.detail?.extConfig || null;
    // Suppress duplicate emissions so we don't hammer chrome.runtime
    // every 4s when nothing actually changed. Include a short hash of
    // the user doc + config so credit / displayName / policy changes
    // are not coalesced with the previous emission.
    const userKey = userDoc
      ? `${userDoc.uid || ''}|${userDoc.credits ?? ''}|${userDoc.plan || ''}|${userDoc.displayName || ''}|${userDoc.photoURL || ''}`
      : '';
    const cfgKey = extConfig
      ? `${!!extConfig.chargeCredits}|${Number(extConfig.creditsPerGeneration) || 0}`
      : '';
    const key = `${raw}|${workbenchRaw}|${meta?.uid || ''}|${userKey}|${cfgKey}`;
    if (key === lastSent) return;
    lastSent = key;
    try {
      chrome.runtime.sendMessage(
        { type: 'csvtree-site-keys-sync', raw, workbenchRaw, meta, userDoc, extConfig },
        () => void chrome.runtime.lastError,
      );
    } catch {
      // Extension context may be invalidated during an update — let
      // the next poll retry.
    }
  });

  // ------------------------------------------------------------------
  // SW → site: when the user generates a prompt via the extension,
  // the SW asks any open csvtree tab to debit a credit. Re-dispatch
  // on document as a CustomEvent the MAIN-world bridge listens to.
  // ------------------------------------------------------------------
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'csvtree-force-sync') {
        // Ask the MAIN-world bridge to re-emit keys + userDoc now.
        try { document.dispatchEvent(new CustomEvent('csvtree:force-sync')); } catch {}
        return;
      }
      if (msg.type !== 'csvtree-extension-credit-debit') return;
      try {
        document.dispatchEvent(new CustomEvent(DEBIT_PUSH, {
          detail: {
            amount: Number(msg.amount) || 1,
            reason: String(msg.reason || 'extension-img2prompt'),
            jobId: msg.jobId || null,
          },
        }));
      } catch {
        // Ignore — the SW will retry the next time the user generates.
      }
    });
  }
})();
