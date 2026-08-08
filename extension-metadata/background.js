// CSV Tree - AI Metadata Generator — Background service worker
// Loads metadata-backend.js (provider pipeline) and:
//   1. Opens the side panel / keep-awake on demand.
//   2. Accepts `csvtree-site-keys-sync` pushes from the site-bridge
//      content scripts and mirrors keys + userDoc into
//      chrome.storage.local.
//   3. Accepts `mdg_generate_metadata` from the content script / side
//      panel and runs the auto-fallback provider pipeline, then asks an
//      open csvtree.pro.bd tab to debit one credit.
importScripts('metadata-backend.js');
const B = self.MDGBackend;

const MDG_OFFSCREEN_URL = 'offscreen.html';
const keepAwakeTabs = new Set();
let keepAwakePulseTimer = null;
let creatingOffscreenDocument = null;

async function hasOffscreenDocument() {
  try {
    if (chrome.offscreen?.hasDocument) return await chrome.offscreen.hasDocument();
    const offscreenUrl = chrome.runtime.getURL(MDG_OFFSCREEN_URL);
    const matchedClients = await clients.matchAll();
    return matchedClients.some((client) => client.url === offscreenUrl);
  } catch {
    return false;
  }
}

async function ensureOffscreenDocument() {
  if (!chrome.offscreen?.createDocument) return false;
  if (await hasOffscreenDocument()) return true;
  if (!creatingOffscreenDocument) {
    creatingOffscreenDocument = chrome.offscreen.createDocument({
      url: MDG_OFFSCREEN_URL,
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'Keep CSV Tree metadata bulk processing responsive while contributor tabs are in the background.',
    }).finally(() => {
      creatingOffscreenDocument = null;
    });
  }
  await creatingOffscreenDocument;
  return true;
}

async function startOffscreenAudio() {
  try {
    const ready = await ensureOffscreenDocument();
    if (ready) chrome.runtime.sendMessage({ cmd: 'mdg_offscreen_start' }).catch(() => {});
  } catch (e) {
    console.warn('[MDG] offscreen keep-awake failed', e?.message || e);
  }
}

async function stopOffscreenAudioIfIdle() {
  if (keepAwakeTabs.size > 0) return;
  try { chrome.runtime.sendMessage({ cmd: 'mdg_offscreen_stop' }).catch(() => {}); } catch {}
  try {
    if (await hasOffscreenDocument()) await chrome.offscreen.closeDocument();
  } catch {}
}

function startKeepAwakePulse() {
  if (keepAwakePulseTimer) return;
  keepAwakePulseTimer = setInterval(() => {
    for (const tabId of Array.from(keepAwakeTabs)) {
      chrome.tabs.sendMessage(tabId, { cmd: 'background_keepalive_pulse' }).catch(() => {
        keepAwakeTabs.delete(tabId);
      });
    }
    if (keepAwakeTabs.size === 0) stopKeepAwakePulse();
  }, 10000);
}

function stopKeepAwakePulse() {
  if (keepAwakePulseTimer) clearInterval(keepAwakePulseTimer);
  keepAwakePulseTimer = null;
  stopOffscreenAudioIfIdle();
}

function startKeepAwakeForTab(tabId) {
  if (typeof tabId !== 'number') return;
  keepAwakeTabs.add(tabId);
  startKeepAwakePulse();
  startOffscreenAudio();
}

function stopKeepAwakeForTab(tabId) {
  if (typeof tabId === 'number') keepAwakeTabs.delete(tabId);
  if (keepAwakeTabs.size === 0) stopKeepAwakePulse();
}

chrome.runtime.onInstalled.addListener(() => {
  try {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  } catch (e) {
    console.warn('[MDG] sidePanel.setPanelBehavior failed', e);
  }
});

chrome.runtime.onStartup?.addListener?.(() => {
  try {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  } catch {}
});

// Fallback: if the behavior wasn't set yet, explicitly open on click.
chrome.action.onClicked.addListener(async (tab) => {
  try {
    if (tab?.windowId != null) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
    }
  } catch (e) {
    console.warn('[MDG] sidePanel.open failed', e);
  }
});

chrome.tabs.onRemoved?.addListener?.((tabId) => stopKeepAwakeForTab(tabId));

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  // site-bridge pushes use `type` (see messages.js / site-bridge-isolated.js)
  if (msg.type === 'csvtree-site-keys-sync') {
    B.handleSiteSync({ raw: msg.raw, meta: msg.meta || null, userDoc: msg.userDoc || null })
      .then(() => sendResponse({ ok: true }))
      .catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
    return true;
  }

  if (!msg.cmd) return false;

  switch (msg.cmd) {
    case 'mdg_start_keep_awake':
      startKeepAwakeForTab(sender.tab?.id);
      sendResponse({ ok: true });
      return true;

    case 'mdg_stop_keep_awake':
      stopKeepAwakeForTab(sender.tab?.id);
      sendResponse({ ok: true });
      return true;

    case 'mdg_delay': {
      const ms = Math.max(0, Math.min(Number(msg.ms) || 0, 120000));
      setTimeout(() => sendResponse({ ok: true }), ms);
      return true;
    }

    case 'mdg_offscreen_ping':
      sendResponse({ ok: true });
      return true;

    // ---- metadata generation (content script / side panel) ----
    case 'mdg_generate_metadata':
      handleGenerateMetadata(msg.payload || {})
        .then((result) => sendResponse({ ok: true, result }))
        .catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
      return true;

    default:
      return false;
  }
});

async function fetchImageAsBase64(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    throw new Error(`Could not fetch image from URL: ${e.message || String(e)}`);
  }
}

async function handleGenerateMetadata(payload) {
  const { imageBase64, imageUrl, mimeType, platform, filename, formula, jobId } = payload;
  let resolvedBase64 = imageBase64 || null;
  if (!resolvedBase64 && imageUrl) {
    resolvedBase64 = await fetchImageAsBase64(imageUrl);
  }
  if (!resolvedBase64) {
    throw new Error('Could not read the selected asset image. Please open the asset preview and try again.');
  }
  const { keys } = await B.getLocal(['keys']);
  if (!keys || Object.keys(keys).length === 0) {
    throw new Error('No API keys synced. Open csvtree.pro.bd → Settings → API Keys and add at least one provider.');
  }
  const result = await B.generateMetadataWithFallback({
    keys,
    imageBase64: resolvedBase64,
    mimeType,
    platform: platform || 'adobe_stock',
    filename: filename || '',
    formula,
  });
  B.debitCreditOnSite({ amount: 1, reason: 'extension-metadata', jobId: jobId || null });
  return result;
}