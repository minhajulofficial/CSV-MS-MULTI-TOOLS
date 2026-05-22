// Background service worker (MV3). Responsibilities:
//
//   1. Wire the action click → opens the Chrome side panel.
//   2. Register a context menu entry on images: "Generate prompt
//      with CSV Tree". When clicked, fetches the image, calls the
//      active provider, and broadcasts the result so the side panel
//      can append it.
//   3. Accept the same job via runtime messages from the side panel
//      (paste-URL flow) and from the content-script hover overlay.
//   4. Mirror the `hoverOverlayEnabled` setting to every tab's
//      content script so the overlay can turn on/off without a
//      reload.
//
// All async work is fire-and-forget — Chrome won't keep the SW alive
// past a few seconds, but the user only triggers one generation at a
// time so we don't need a queue.

import { fetchImageAsBase64 } from '../lib/image-fetch.js';
import { generatePromptWithFallback, buildAttemptPlan } from '../lib/img2prompt.js';
import { getSettings, getKeys, addPrompt } from '../lib/storage.js';
import { MSG } from '../lib/messages.js';
import { parseSiteKeys } from '../lib/site-keys.js';
import { auth } from '../lib/firebase.js';
import { consumeCredits as consumeCreditsNative } from '../lib/native-auth.js';
import {
  fetchExtensionConfig,
  subscribeExtensionConfig,
  getCachedExtensionConfig,
} from '../lib/extension-config.js';

const CONTEXT_MENU_ID = 'csvtree-img2prompt';

// ---------------------------------------------------------------------------
// Lifecycle: install / startup → make sure the context menu exists.
// ---------------------------------------------------------------------------

function registerContextMenu() {
  try {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create(
        {
          id: CONTEXT_MENU_ID,
          title: 'Generate prompt with CSV Tree',
          contexts: ['image'],
        },
        () => void chrome.runtime.lastError, // swallow "duplicate id" if a previous SW already registered
      );
    });
  } catch {
    // Manifest may not include contextMenus in some test contexts.
  }
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenu();
  // Make the toolbar icon open the side panel by default.
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
  // Best-effort: warm the extension config cache so the first
  // generation after install sees the admin's policy rather than the
  // safe-default "free".
  fetchExtensionConfig().catch(() => {});
});

chrome.runtime.onStartup?.addListener(() => {
  registerContextMenu();
  fetchExtensionConfig().catch(() => {});
});

// Live mirror of settings/extension into chrome.storage.local. The
// SW outlives any single side-panel open, so the subscription is
// attached at module load — every cold start of the SW re-arms it.
let detachConfigSubscription = subscribeExtensionConfig(() => {});
// Defensive: if Chrome ever recycles the SW without unloading the
// module, drop the previous subscription before re-arming.
self.addEventListener?.('beforeunload', () => {
  try { detachConfigSubscription?.(); } catch {}
});

// ---------------------------------------------------------------------------
// Context menu click → fetch image → generate → store → broadcast.
// ---------------------------------------------------------------------------

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  if (!info.srcUrl) return;

  // Make sure the side panel is visible *before* we start the long
  // running fetch — the user wants to see the spinner immediately.
  try {
    if (tab?.id != null) {
      await chrome.sidePanel.open({ tabId: tab.id });
    }
  } catch {}

  await runJobFromUrl({
    imageUrl: info.srcUrl,
    sourceUrl: info.pageUrl || tab?.url || '',
  });
});

// ---------------------------------------------------------------------------
// runtime messaging: sidepanel and content script both speak the same
// protocol (see lib/messages.js).
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'csvtree-site-keys-sync') {
    // Pushed by the csvtree.pro.bd content-script bridge. Decode the
    // obfuscated payload, merge into chrome.storage.local.keys, and
    // mark each provider so the UI can label them "Synced from site".
    // Also stores the live user doc (credits, displayName, plan) so
    // the side panel can render the account pill.
    Promise.all([
      handleSiteKeysSync({ raw: msg.raw, meta: msg.meta || null }),
      handleSiteUserSync(msg.userDoc || null),
    ])
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg.type === MSG.GENERATE_FROM_URL) {
    runJobFromUrl({
      imageUrl: msg.imageUrl,
      sourceUrl: msg.sourceUrl || sender.tab?.url || '',
    }).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
    return true; // async response
  }

  if (msg.type === MSG.GENERATE_FROM_BASE64) {
    runJobFromBase64({
      base64: msg.base64,
      mimeType: msg.mimeType,
      sourceUrl: msg.sourceUrl || sender.tab?.url || '',
      imageUrl: msg.imageUrl || '',
    }).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
    return true;
  }

  return false;
});

// ---------------------------------------------------------------------------
// Setting changes: forward capture-mode + hover-overlay toggles to every
// open tab so the content script can attach / detach immediately. The
// content script also reads `chrome.storage.onChanged` directly as a
// belt-and-braces sync, but the explicit broadcast keeps the toggle
// latency closer to 0 than to 100ms.
// ---------------------------------------------------------------------------

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (!changes.settings) return;
  const before = changes.settings.oldValue || {};
  const after = changes.settings.newValue || {};
  const events = [];
  if (before.hoverOverlayEnabled !== after.hoverOverlayEnabled) {
    events.push({ type: MSG.OVERLAY_TOGGLE, enabled: !!after.hoverOverlayEnabled });
  }
  if (before.captureMode !== after.captureMode) {
    events.push({ type: MSG.CAPTURE_TOGGLE, enabled: !!after.captureMode });
  }
  if (!events.length) return;
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      if (tab.id == null) return;
      events.forEach((evt) => {
        chrome.tabs.sendMessage(tab.id, evt, () => {
          void chrome.runtime.lastError;
        });
      });
    });
  });
});

// ---------------------------------------------------------------------------
// Generation pipeline.
// ---------------------------------------------------------------------------

/**
 * Take the raw `csvtree_api_keys_v2` JSON the bridge forwarded from
 * csvtree.pro.bd, parse + deobfuscate, then merge into
 * chrome.storage.local.keys. The merge favours the site-synced value
 * (it's what the site itself would use right now) but keeps any
 * provider-specific keys the user pasted manually for providers the
 * site doesn't have a key for.
 */
/**
 * Mirror the site's live `userDoc` into chrome.storage.local so the
 * side panel can render the signed-in user's avatar / name / credits
 * without ever reading Firestore directly. Receives `null` when the
 * user is signed out on the site.
 */
async function handleSiteUserSync(userDoc) {
  // When native Firebase Auth is active inside the extension, the
  // attachNativeSync controller (running in the side panel) is the
  // authoritative writer for `userDoc`. Skip the bridge update so we
  // don't briefly flap the credit balance every time the bridge
  // re-broadcasts.
  const { authMode } = await new Promise((resolve) => {
    chrome.storage.local.get(['authMode'], (d) => resolve(d || {}));
  });
  if (authMode === 'native') return;

  await new Promise((resolve) => {
    if (!userDoc || !userDoc.uid) {
      // Don't blow away a previously-synced user doc just because the
      // bridge fired before AuthContext had populated userDoc. We only
      // clear when the bridge tells us explicitly the doc is null AND
      // there's no meta.uid either (handled in handleSiteKeysSync).
      return resolve();
    }
    chrome.storage.local.set({
      userDoc: {
        uid: userDoc.uid,
        email: userDoc.email || '',
        displayName: userDoc.displayName || '',
        photoURL: userDoc.photoURL || '',
        plan: userDoc.plan || 'free',
        credits: Number(userDoc.credits) || 0,
        creditsLifetime: Number(userDoc.creditsLifetime) || 0,
        creditsUsed: Number(userDoc.creditsUsed) || 0,
        generations: Number(userDoc.generations) || 0,
        blocked: !!userDoc.blocked,
        syncedAt: Date.now(),
      },
    }, resolve);
  });
}

async function handleSiteKeysSync({ raw, meta }) {
  // Native sync owns the keys store while a user is signed in via
  // chrome.identity — the bridge update would just thrash. Bail.
  const { authMode } = await new Promise((resolve) => {
    chrome.storage.local.get(['authMode'], (d) => resolve(d || {}));
  });
  if (authMode === 'native') return;

  const parsed = parseSiteKeys(raw); // { providerId: plaintextKey }
  const providerIds = Object.keys(parsed);
  if (providerIds.length === 0) return; // nothing to sync

  const data = await new Promise((resolve) => {
    chrome.storage.local.get(['keys', 'keysMeta'], (d) => resolve(d || {}));
  });
  const existingKeys = data.keys || {};
  const existingMeta = data.keysMeta || {};

  const nextKeys = { ...existingKeys };
  const nextMeta = { ...existingMeta };
  let changed = false;
  providerIds.forEach((pid) => {
    const value = parsed[pid];
    if (!value) return;
    if (nextKeys[pid] !== value) {
      nextKeys[pid] = value;
      changed = true;
    }
    nextMeta[pid] = {
      source: 'site',
      uid: meta?.uid || null,
      syncedAt: Date.now(),
    };
  });

  if (changed || Object.keys(nextMeta).length !== Object.keys(existingMeta).length) {
    await new Promise((resolve) => {
      chrome.storage.local.set({ keys: nextKeys, keysMeta: nextMeta }, resolve);
    });
  }
}

async function runJobFromUrl({ imageUrl, sourceUrl }) {
  const jobId = crypto.randomUUID();
  broadcastStarted({ jobId, imageUrl, sourceUrl });
  try {
    const { base64, mimeType } = await fetchImageAsBase64(imageUrl);
    await runJobFromBase64({ jobId, base64, mimeType, sourceUrl, imageUrl });
  } catch (err) {
    broadcastFailure({ jobId, error: friendly(err), imageUrl, sourceUrl });
  }
}

async function runJobFromBase64({ jobId, base64, mimeType, sourceUrl, imageUrl }) {
  const id = jobId || crypto.randomUUID();
  if (!jobId) broadcastStarted({ jobId: id, imageUrl, sourceUrl });
  try {
    const settings = await getSettings();
    const keys = await getKeys();
    const plan = buildAttemptPlan(keys);
    if (!plan.length) {
      broadcastFailure({
        jobId: id,
        error: 'No API keys synced. Open csvtree.pro.bd → Settings → API Keys and add at least one provider (Groq\'s free tier is the easiest). The extension auto-falls back through every key you save.',
        imageUrl,
        sourceUrl,
      });
      return;
    }

    const { prompt, provider: usedProvider } = await generatePromptWithFallback({
      keys,
      imageBase64: base64,
      mimeType,
      opts: {
        min: settings.promptMin,
        max: settings.promptMax,
        whiteBackground: settings.whiteBackground,
        cameraParameters: settings.cameraParameters,
        negativePromptWords: settings.negativePromptWords,
      },
    });

    const entry = {
      id: crypto.randomUUID(),
      prompt,
      thumbnail: `data:${mimeType};base64,${shrinkBase64(base64, 8)}`,
      sourceUrl: sourceUrl || '',
      imageUrl: imageUrl || '',
      provider: usedProvider,
      createdAt: Date.now(),
    };
    await addPrompt(entry);
    broadcastSuccess({ entry, jobId: id, imageUrl, sourceUrl });
  } catch (err) {
    broadcastFailure({ jobId: id, error: friendly(err), imageUrl, sourceUrl });
  }
}

// Reduce the base64 we keep in storage as a thumbnail. We can't
// actually re-encode here without a canvas, so we just keep the first
// chunk of the base64 string — Chrome storage has a 10 MB quota and
// a 100-image session would otherwise exhaust it quickly. The
// downside is the thumbnail will look broken at long lengths; we
// accept that for v0.1.
function shrinkBase64(b64, kFactor) {
  if (!b64) return '';
  if (b64.length <= 4_000) return b64;
  return b64.slice(0, Math.max(4_000, Math.floor(b64.length / kFactor)));
}

function broadcastStarted({ jobId, imageUrl, sourceUrl }) {
  chrome.runtime.sendMessage(
    { type: MSG.GENERATION_STARTED, jobId, imageUrl, sourceUrl },
    () => void chrome.runtime.lastError,
  );
}

function broadcastSuccess({ entry, jobId, imageUrl, sourceUrl }) {
  chrome.runtime.sendMessage(
    { type: MSG.PROMPT_GENERATED, entry, jobId },
    () => void chrome.runtime.lastError,
  );
  // Tell the originating content script (if any) so the page-level
  // toast can flip from "Generating…" to "Added to side panel ✓".
  notifyTabsCaptureFeedback({ state: 'success', imageUrl, sourceUrl });
  // Charge one credit — native Firestore write when we're signed in
  // inside the extension, site bridge fallback otherwise. Either path
  // ends up incrementing creditsUsed + generations on `users/{uid}`.
  // Credit policy is admin-controlled via settings/extension in
  // Firestore (see src/services/extensionConfigService.js + the
  // "Credit policy" card in /admin → Extensions). When charging is
  // off, this is a no-op.
  maybeDebitCredit({ jobId, reason: 'extension-img2prompt' });
}

async function maybeDebitCredit({ jobId, reason }) {
  const cfg = await getCachedExtensionConfig();
  if (!cfg.chargeCredits) return;
  const amount = Math.max(0, Number(cfg.creditsPerGeneration) || 0);
  if (amount === 0) return; // charging on but zero-cost — honour as free
  debitCredit({ jobId, reason, amount });
}

function broadcastFailure({ error, imageUrl, sourceUrl, jobId }) {
  chrome.runtime.sendMessage(
    { type: MSG.PROMPT_FAILED, error: String(error), imageUrl, sourceUrl, jobId },
    () => void chrome.runtime.lastError,
  );
  notifyTabsCaptureFeedback({ state: 'error', imageUrl, sourceUrl, message: String(error) });
}

function notifyTabsCaptureFeedback({ state, imageUrl, sourceUrl, message }) {
  // Best-effort — we don't know exactly which tab the job came from
  // when the side panel kicked it off (paste-URL flow), so we
  // broadcast to all tabs. Content scripts gate on the URL match
  // before showing the toast.
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      if (tab.id == null) return;
      chrome.tabs.sendMessage(
        tab.id,
        { type: MSG.CAPTURE_FEEDBACK, state, imageUrl, sourceUrl, message },
        () => void chrome.runtime.lastError,
      );
    });
  });
}

function friendly(err) {
  if (!err) return 'Unknown error.';
  if (err.message) return err.message;
  return String(err);
}

/**
 * Debit one credit for a successful generation. Routing:
 *
 *   - `authMode === 'native'` → write to Firestore directly via the
 *     extension's own Firebase Auth session. No site tab required.
 *   - Otherwise → fall back to the site bridge, which asks any open
 *     csvtree.pro.bd tab to call `consumeCredits` on the user's
 *     Firestore doc. The site-bridge-isolated content script picks
 *     the message up and re-dispatches it across the MAIN-world
 *     isolation boundary so AuthContext can pick it up. Firing to
 *     all matching tabs is fine — AuthContext dedupes by `jobId`.
 */
async function debitCredit({ jobId, reason, amount }) {
  if (!amount || amount <= 0) return;
  const local = await new Promise((resolve) => {
    chrome.storage.local.get(['authMode', 'userDoc'], (d) => resolve(d || {}));
  });

  if (local.authMode === 'native' && local.userDoc?.uid) {
    try {
      // The SW may be cold-started in the middle of a generation —
      // wait until Firebase has rehydrated the persisted session
      // before issuing the write.
      if (typeof auth.authStateReady === 'function') {
        await auth.authStateReady();
      }
      if (auth.currentUser?.uid === local.userDoc.uid) {
        await consumeCreditsNative(local.userDoc.uid, amount);
        return;
      }
      // Auth state mismatch (e.g. token expired in the background).
      // Fall through to the bridge so we don't silently drop the debit.
    } catch (err) {
      // Firestore rejected the write (rules / offline). Don't surface
      // — the credit ledger is best-effort.
      console.warn('[csvtree] native credit debit failed:', err?.message || err);
    }
  }

  debitCreditOnSite({ jobId, reason, amount });
}

function debitCreditOnSite({ jobId, reason, amount }) {
  try {
    chrome.tabs.query(
      { url: ['https://csvtree.pro.bd/*', 'https://www.csvtree.pro.bd/*'] },
      (tabs) => {
        void chrome.runtime.lastError;
        (tabs || []).forEach((tab) => {
          if (tab.id == null) return;
          chrome.tabs.sendMessage(
            tab.id,
            { type: MSG.EXTENSION_CREDIT_DEBIT, amount, jobId, reason },
            () => void chrome.runtime.lastError,
          );
        });
      },
    );
  } catch {
    // If chrome.tabs is unavailable (test env), there's nothing to do.
  }
}
