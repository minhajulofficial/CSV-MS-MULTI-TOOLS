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
import { generatePrompt } from '../lib/img2prompt.js';
import { getProvider } from '../lib/providers.js';
import { getSettings, getKeys, addPrompt } from '../lib/storage.js';
import { MSG } from '../lib/messages.js';
import { parseSiteKeys } from '../lib/site-keys.js';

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
});

chrome.runtime.onStartup?.addListener(registerContextMenu);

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
    handleSiteKeysSync({ raw: msg.raw, meta: msg.meta || null })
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
// Setting changes: forward overlay toggle to every open tab so the
// content script can attach / detach immediately.
// ---------------------------------------------------------------------------

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (!changes.settings) return;
  const before = changes.settings.oldValue?.hoverOverlayEnabled;
  const after = changes.settings.newValue?.hoverOverlayEnabled;
  if (before === after) return;
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      if (tab.id == null) return;
      chrome.tabs.sendMessage(tab.id, { type: MSG.OVERLAY_TOGGLE, enabled: !!after }, () => {
        // ignore tabs without the content script attached
        void chrome.runtime.lastError;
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
async function handleSiteKeysSync({ raw, meta }) {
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
  try {
    const { base64, mimeType } = await fetchImageAsBase64(imageUrl);
    await runJobFromBase64({ base64, mimeType, sourceUrl, imageUrl });
  } catch (err) {
    broadcastFailure({ error: friendly(err), imageUrl, sourceUrl });
  }
}

async function runJobFromBase64({ base64, mimeType, sourceUrl, imageUrl }) {
  try {
    const settings = await getSettings();
    const keys = await getKeys();
    const provider = getProvider(settings.activeProvider);
    const apiKey = keys[provider.id];
    if (!apiKey) {
      broadcastFailure({
        error: `No API key saved for ${provider.name}. Open Settings in the side panel and paste one.`,
        imageUrl,
        sourceUrl,
      });
      return;
    }

    const { prompt } = await generatePrompt({
      provider,
      apiKey,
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
      provider: provider.id,
      createdAt: Date.now(),
    };
    await addPrompt(entry);
    broadcastSuccess(entry);
  } catch (err) {
    broadcastFailure({ error: friendly(err), imageUrl, sourceUrl });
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

function broadcastSuccess(entry) {
  chrome.runtime.sendMessage({ type: MSG.PROMPT_GENERATED, entry }, () => {
    void chrome.runtime.lastError;
  });
}

function broadcastFailure({ error, imageUrl, sourceUrl }) {
  chrome.runtime.sendMessage(
    { type: MSG.PROMPT_FAILED, error: String(error), imageUrl, sourceUrl },
    () => void chrome.runtime.lastError,
  );
}

function friendly(err) {
  if (!err) return 'Unknown error.';
  if (err.message) return err.message;
  return String(err);
}
