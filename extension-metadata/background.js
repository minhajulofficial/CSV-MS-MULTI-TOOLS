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
    if (ready) {
      // The offscreen doc may still be booting right after createDocument;
      // "Offscreen document closed before fully loading" is a benign race, so
      // retry a couple of times instead of surfacing a scary warning.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await new Promise((resolve) => {
            chrome.runtime.sendMessage({ cmd: 'mdg_offscreen_start' }, (resp) => {
              void chrome.runtime.lastError;
              if (resp && resp.ok) { resolve(true); return; }
              resolve(false);
            });
          });
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    }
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

const SUPPORTED_URLS = [
  'https://contributor.stock.adobe.com/*',
  'https://submit.shutterstock.com/*',
  'https://contributor.freepik.com/*',
  'https://www.vecteezy.com/*',
  'https://www.123rf.com/*',
  'https://pixabay.com/*',
  'https://depositphotos.com/*',
  'https://www.depositphotos.com/*',
  'https://stocksaver.app/*',
  'https://*.dreamstime.com/*',
  'https://dreamstime.com/*',
];

async function reinjectContentScripts() {
  try {
    const tabs = await chrome.tabs.query({ url: SUPPORTED_URLS });
    for (const tab of tabs) {
      if (tab.id == null) continue;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: false },
          files: ['content.js'],
        });
      } catch {}
    }
  } catch {}
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  } catch (e) {
    console.warn('[MDG] sidePanel.setPanelBehavior failed', e);
  }
  await reinjectContentScripts();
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
    B.handleSiteSync({
      raw: msg.raw,
      workbenchRaw: msg.workbenchRaw || '',
      meta: msg.meta || null,
      userDoc: msg.userDoc || null,
      extConfig: msg.extConfig || null,
    })
      .then(async () => {
        // Flush any pending debits that accumulated while no site tab was open
        // (same pattern as image-to-prompt's native queue — site bridge is fallback)
        try {
          const { pendingDebits } = await B.getLocal(['pendingDebits']);
          if (Array.isArray(pendingDebits) && pendingDebits.length) {
            const remain = [];
            for (const p of pendingDebits) {
              try { B.debitCreditOnSite({ amount: p.amount, reason: p.reason, jobId: p.jobId }); } catch { remain.push(p); }
            }
            await B.setLocal({ pendingDebits: remain });
          }
        } catch {}
        sendResponse({ ok: true });
      })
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

    // Side panel "Reload sync": ask any open csvtree.pro.bd tab to
    // re-emit keys + userDoc + extConfig through the bridge so stale
    // credit balances/costs refresh immediately.
    case 'mdg_reload_sync': {
      chrome.tabs.query(
        { url: ['https://csvtree.pro.bd/*', 'https://www.csvtree.pro.bd/*'] },
        (tabs) => {
          void chrome.runtime.lastError;
          (tabs || []).forEach((tab) => {
            if (tab.id == null) return;
            chrome.tabs.sendMessage(tab.id, { type: 'csvtree-force-sync' }, () => void chrome.runtime.lastError);
          });
          sendResponse({ ok: true });
        },
      );
      return true;
    }

    // ---- metadata generation (content script / side panel) ----
    case 'mdg_generate_metadata':
      handleGenerateMetadata(msg.payload || {})
        .then((result) => sendResponse({ ok: true, result }))
        .catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
      return true;

    // ---- relay: side panel → content script ----
    case 'mdg_relay_to_content': {
      const targetTabId = msg.tabId;
      const payload = msg.payload || {};
      if (typeof targetTabId !== 'number') {
        sendResponse({ ok: false, error: 'No tab ID provided' });
        return false;
      }
      (async () => {
        for (let i = 0; i < 10; i++) {
          try {
            const resp = await chrome.tabs.sendMessage(targetTabId, payload);
            sendResponse(resp);
            return;
          } catch (e) {
            if (i < 9) await new Promise((r) => setTimeout(r, 300 + i * 100));
          }
        }
        sendResponse({ ok: false, error: 'Content script not reachable. Please reload the contributor tab.' });
      })();
      return true;
    }

    default:
      return false;
  }
});

// Strip a `data:...;base64,` prefix so imageBase64 is always RAW base64,
// matching the reference extension (extension/src/lib/image-fetch.js).
// Provider transports re-add the data URL wrapper themselves.
function stripDataUrlPrefix(value) {
  if (typeof value !== 'string' || !value.startsWith('data:')) return value;
  const match = value.match(/^data:[^,]*,(.*)$/s);
  if (!match) return value;
  let payload = match[1];
  // Guard against a double-wrapped payload (data URL inside a data URL).
  while (typeof payload === 'string' && payload.startsWith('data:')) {
    const inner = payload.match(/^data:[^,]*,(.*)$/s);
    if (!inner) break;
    payload = inner[1];
  }
  return payload;
}

function mimeFromDataUrl(value) {
  if (typeof value === 'string' && value.startsWith('data:')) {
    const match = value.match(/^data:([^;,]+)/);
    if (match && match[1]) return match[1];
  }
  return null;
}

// Shrink an image so we don't send a 12 MP screenshot to a vision
// provider (mirrors extension/src/lib/image-fetch.js). Providers
// reject oversized images with 400/422/413. Returns the original input
// if OffscreenCanvas isn't available or anything fails.
async function compressRawBase64(rawBase64, mimeType = 'image/jpeg', maxEdge = 2048) {
  if (!rawBase64 || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
    return rawBase64;
  }
  try {
    const byteStr = atob(rawBase64);
    const bytes = new Uint8Array(byteStr.length);
    for (let i = 0; i < byteStr.length; i++) bytes[i] = byteStr.charCodeAt(i);
    const blob = new Blob([bytes], { type: mimeType || 'image/jpeg' });
    const bitmap = await createImageBitmap(blob);
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= maxEdge) {
      bitmap.close?.();
      return rawBase64;
    }
    const scale = maxEdge / longest;
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const comma = result.indexOf(',');
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = reject;
      reader.readAsDataURL(out);
    });
  } catch {
    try { return rawBase64; } catch { return rawBase64; }
  }
}

async function fetchImageAsBase64(url) {
  // data: URLs split directly without a network round-trip (same as the
  // reference extension's image-fetch.js).
  if (typeof url === 'string' && url.startsWith('data:')) {
    const mime = mimeFromDataUrl(url) || 'image/jpeg';
    return { base64: stripDataUrlPrefix(url), mimeType: mime };
  }
  const res = await fetch(url, { credentials: 'omit', referrer: '' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  if (blob.size > 8 * 1024 * 1024) {
    throw new Error(`Image is too large (${(blob.size / 1024 / 1024).toFixed(1)} MB). Try a smaller one.`);
  }
  let mimeType = blob.type || 'image/jpeg';
  if (!mimeType.startsWith('image/')) mimeType = 'image/jpeg';
  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  return { base64, mimeType };
}

async function handleGenerateMetadata(payload) {
  const { imageBase64, imageUrl, mimeType, platform, filename, formula, jobId } = payload;
  let resolvedBase64 = imageBase64 ? stripDataUrlPrefix(imageBase64) : null;
  let resolvedMime = mimeType || mimeFromDataUrl(imageBase64) || null;
  if (!resolvedBase64 && imageUrl) {
    const fetched = await fetchImageAsBase64(imageUrl);
    resolvedBase64 = fetched.base64;
    resolvedMime = resolvedMime || fetched.mimeType;
  }
  if (!resolvedBase64) {
    throw new Error('Could not read the selected asset image. Please open the asset preview and try again.');
  }
  const beforeLength = resolvedBase64.length;
  resolvedBase64 = await compressRawBase64(resolvedBase64, resolvedMime || 'image/jpeg');
  // compressRawBase64 re-encodes as JPEG when it resizes; set mime
  // accordingly so providers decode the bytes with the right type. If
  // no resize happened the original mime is still accurate.
  if (resolvedBase64.length !== beforeLength) {
    resolvedMime = 'image/jpeg';
  }
  resolvedMime = resolvedMime && resolvedMime.startsWith('image/') ? resolvedMime : 'image/jpeg';
  const { keys, userDoc, extConfig, workbenchSettings } = await B.getLocal(['keys', 'userDoc', 'extConfig', 'workbenchSettings']);
  // Merge main-site workbench settings (same like image-to-prompt extension) into formula
  let mergedFormula = formula || {};
  if (workbenchSettings && typeof workbenchSettings === 'object') {
    const wb = workbenchSettings;
    const map = {};
    if (wb.titleLengthMin != null) map.title_min_length = wb.titleLengthMin;
    if (wb.titleLengthMax != null) map.title_max_length = wb.titleLengthMax;
    if (wb.descriptionLengthMin != null) map.description_min_length = isNaN(Number(wb.descriptionLengthMin)) ? undefined : Number(wb.descriptionLengthMin);
    if (wb.descriptionLengthMax != null) map.description_max_length = isNaN(Number(wb.descriptionLengthMax)) ? undefined : Number(wb.descriptionLengthMax);
    if (wb.keywordsCountMin != null) map.keyword_min_count = wb.keywordsCountMin;
    if (wb.keywordsCountMax != null) map.keyword_max_count = wb.keywordsCountMax;
    if (wb.prefix) map._wb_prefix = wb.prefix;
    if (wb.suffix) map._wb_suffix = wb.suffix;
    if (wb.descPrefix) map._wb_descPrefix = wb.descPrefix;
    if (wb.descSuffix) map._wb_descSuffix = wb.descSuffix;
    if (wb.negativeTitleWords) map._wb_negativeTitle = wb.negativeTitleWords;
    if (wb.negativeKeywords) map._wb_negativeKeywords = wb.negativeKeywords;
    if (wb.negativePromptWords) map._wb_negativePrompt = wb.negativePromptWords;
    if (wb.singleWordKw) map.keyword_type = 'single';
    else if (wb.singleWordKw === false) map.keyword_type = 'mixed';
    if (wb.useCustomPrompt && wb.customPrompt) map.custom_prompt_instructions = wb.customPrompt;
    if (wb.prohibitedWords) map._wb_prohibited = wb.prohibitedWords;
    if (wb.whiteBackground) map._wb_whiteBg = true;
    if (wb.cameraParameters) map._wb_camera = true;
    if (wb.transparent) map._wb_transparent = true;
    if (wb.isAIGenerated) map.dreamstime_ai_generated = true;
    // workbench is source of truth (same like image-to-prompt) — override formula
    Object.keys(map).forEach(k => { if (map[k] != null) mergedFormula[k] = map[k]; });
    // keep raw wb for prompt builder
    mergedFormula._workbench = wb;
  }
  if (!keys || Object.keys(keys).length === 0) {
    throw new Error('No API keys synced. Open csvtree.pro.bd → Settings → API Keys and add at least one provider.');
  }
  // Apply the admin-controlled credit policy: `chargeCredits` off means
  // generations are free (debit 0); otherwise charge exactly the
  // configured per-generation cost. Block the generation up-front when
  // the synced balance is insufficient so the user isn't told "done"
  // and then silently shortchanged.
  const cfg = extConfig || {};
  const charging = !!cfg.chargeCredits;
  const cost = charging ? Math.max(0, Number(cfg.creditsPerGeneration) || 0) : 0;
  if (charging && cost > 0) {
    const balance = Number(userDoc?.credits) || 0;
    if (balance < cost) {
      throw new Error(
        `Not enough credits (${balance}/${cost}). Buy more at https://csvtree.pro.bd/credits`,
      );
    }
  }
  const result = await B.generateMetadataWithFallback({
    keys,
    imageBase64: resolvedBase64,
    mimeType: resolvedMime,
    platform: platform || 'adobe_stock',
    filename: filename || '',
    formula: mergedFormula,
  });
  if (cost > 0 && userDoc?.uid) {
    // Optimistic local debit so UI updates immediately even if no site tab is open
    // (mirrors image-to-prompt's native Firestore debit — site bridge is fallback)
    try {
      const newCredits = Math.max(0, (Number(userDoc.credits) || 0) - cost);
      const newUsed = (Number(userDoc.creditsUsed) || 0) + cost;
      const newGen = (Number(userDoc.generations) || 0) + 1;
      await B.setLocal({ userDoc: { ...userDoc, credits: newCredits, creditsUsed: newUsed, generations: newGen, syncedAt: Date.now() } });
    } catch {}
    B.debitCreditOnSite({ amount: cost, reason: 'extension-metadata', jobId: jobId || null });
    // If no site tab open, site-bridge debit will be lost — keep a pending debit
    // that will be flushed the next time a site tab connects (like image-to-prompt's queue)
    try {
      const tabs = await chrome.tabs.query({ url: ['https://csvtree.pro.bd/*', 'https://www.csvtree.pro.bd/*'] });
      if (!tabs || tabs.length === 0) {
        const pending = (await B.getLocal(['pendingDebits'])).pendingDebits || [];
        pending.push({ amount: cost, reason: 'extension-metadata', jobId: jobId || null, at: Date.now(), uid: userDoc.uid });
        // keep last 20
        while (pending.length > 20) pending.shift();
        await B.setLocal({ pendingDebits: pending });
      }
    } catch {}
  } else if (cost > 0) {
    B.debitCreditOnSite({ amount: cost, reason: 'extension-metadata', jobId: jobId || null });
  }
  return result;
}

// --- Adobe Stock Analytics Sync ---
// Syncs collected Adobe Stock data to the backend for web app display.

const ANALYTICS_API = 'https://csvtree.pro.bd/api/adobe-analytics';

async function syncAdobeAnalytics(data) {
  try {
    const res = await fetch(ANALYTICS_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      console.warn('[MDG] Adobe analytics sync failed:', res.status);
      return false;
    }
    return true;
  } catch (e) {
    console.warn('[MDG] Adobe analytics sync error:', e.message);
    return false;
  }
}

// Listen for Adobe Stock data from content script
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'adobe-analytics-sync') {
    syncAdobeAnalytics(msg.data).then((ok) => {
      sendResponse({ success: ok });
    });
    return true; // async
  }
});