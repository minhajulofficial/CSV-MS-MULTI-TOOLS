// Thin async wrappers around chrome.storage.local. Used everywhere
// the extension needs to persist state across side panel reopens and
// browser restarts.
//
// Schema (top-level keys in chrome.storage.local):
//
//   settings = {
//     // v0.5.1: `activeProvider` is no longer consulted — every synced
//     // provider is tried in PROVIDERS order via auto-fallback. The field
//     // is kept in storage for now so old installs upgrading from
//     // v0.5.0 don't lose the key, but the SW + UI both ignore it.
//     activeProvider: string,
//     promptMin: number,
//     promptMax: number,
//     whiteBackground: boolean,
//     cameraParameters: boolean,
//     negativePromptWords: string,
//     captureMode: boolean,            // one-click capture: click any <img> on
//                                      // any tab → auto-collect → auto-gen.
//                                      // Pushed to every tab's content script.
//     hoverOverlayEnabled: boolean,    // legacy wand overlay. Off by default.
//   }
//
//   keys = {
//     <providerId>: string,   // plaintext API key the user pasted
//   }
//
//   prompts = [
//     {
//       id: string,            // crypto.randomUUID()
//       prompt: string,        // generated prompt text
//       thumbnail: string,     // small data: URL (base64 jpeg, ≤200px on long edge)
//       sourceUrl: string,     // page the user was on
//       imageUrl: string,      // original image URL (for re-runs / debugging)
//       provider: string,      // provider id used
//       createdAt: number,     // Date.now()
//     },
//     …
//   ]
//
//   userDoc = {
//     // Mirror of the user's Firestore `users/{uid}` doc, forwarded by
//     // the site bridge whenever AuthContext refreshes the local copy.
//     // null when nobody is signed in on csvtree.pro.bd.
//     uid: string,
//     email: string,
//     displayName: string,
//     photoURL: string,
//     plan: 'free' | string,    // any non-'free' is treated as premium
//     credits: number,
//     creditsLifetime: number,
//     creditsUsed: number,
//     generations: number,
//     blocked: boolean,
//     syncedAt: number,
//   } | null

const DEFAULT_SETTINGS = {
  // Legacy; v0.5.1+ auto-falls back through every synced provider.
  activeProvider: 'groq',
  // Mirrors the site's GeneratorWorkbench defaults (promptLengthMin /
  // promptLengthMax) so an extension capture produces the same length
  // distribution as the same image submitted to the site's tool.
  promptMin: 300,
  promptMax: 700,
  whiteBackground: false,
  cameraParameters: false,
  negativePromptWords: '',
  captureMode: false,
  hoverOverlayEnabled: false,
};

function hasChromeStorage() {
  return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
}

export function getSettings() {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve({ ...DEFAULT_SETTINGS });
    chrome.storage.local.get(['settings'], (data) => {
      resolve({ ...DEFAULT_SETTINGS, ...(data.settings || {}) });
    });
  });
}

export function setSettings(patch) {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve({ ...DEFAULT_SETTINGS, ...patch });
    chrome.storage.local.get(['settings'], (data) => {
      const next = { ...DEFAULT_SETTINGS, ...(data.settings || {}), ...patch };
      chrome.storage.local.set({ settings: next }, () => resolve(next));
    });
  });
}

export function getKeys() {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve({});
    chrome.storage.local.get(['keys'], (data) => resolve(data.keys || {}));
  });
}

/**
 * Per-provider metadata: { providerId: { source: 'site' | 'manual',
 * uid, syncedAt } }. Populated by the background SW when the
 * site-bridge content scripts push fresh keys, or when the user
 * pastes a key manually in Settings.
 */
export function getKeysMeta() {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve({});
    chrome.storage.local.get(['keysMeta'], (data) => resolve(data.keysMeta || {}));
  });
}

export function setKey(providerId, value) {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve({});
    chrome.storage.local.get(['keys', 'keysMeta'], (data) => {
      const nextKeys = { ...(data.keys || {}) };
      const nextMeta = { ...(data.keysMeta || {}) };
      if (value) {
        nextKeys[providerId] = value;
        nextMeta[providerId] = { source: 'manual', uid: null, syncedAt: Date.now() };
      } else {
        delete nextKeys[providerId];
        delete nextMeta[providerId];
      }
      chrome.storage.local.set({ keys: nextKeys, keysMeta: nextMeta }, () => resolve(nextKeys));
    });
  });
}

export function getPrompts() {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve([]);
    chrome.storage.local.get(['prompts'], (data) => {
      resolve(Array.isArray(data.prompts) ? data.prompts : []);
    });
  });
}

export function addPrompt(entry) {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve([entry]);
    chrome.storage.local.get(['prompts'], (data) => {
      const list = Array.isArray(data.prompts) ? data.prompts : [];
      const next = [entry, ...list].slice(0, 500); // cap to avoid blowing past the 10 MB quota
      chrome.storage.local.set({ prompts: next }, () => resolve(next));
    });
  });
}

export function removePrompt(id) {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve([]);
    chrome.storage.local.get(['prompts'], (data) => {
      const list = Array.isArray(data.prompts) ? data.prompts : [];
      const next = list.filter((p) => p.id !== id);
      chrome.storage.local.set({ prompts: next }, () => resolve(next));
    });
  });
}

export function clearPrompts() {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve([]);
    chrome.storage.local.set({ prompts: [] }, () => resolve([]));
  });
}

export function getUserDoc() {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve(null);
    chrome.storage.local.get(['userDoc'], (data) => resolve(data.userDoc || null));
  });
}

export function setUserDoc(next) {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve(next);
    chrome.storage.local.set({ userDoc: next || null }, () => resolve(next));
  });
}

export function clearUserDoc() {
  return setUserDoc(null);
}

/**
 * Wipe every extension key from chrome.storage.local. Used by the
 * Settings "Clear all data" button — equivalent to uninstalling and
 * reinstalling the extension as far as local state is concerned. Does
 * NOT sign the user out of csvtree.pro.bd; the next time they open the
 * side panel the site bridge / native onSnapshot will repopulate the
 * synced fields.
 */
export function clearAllStorage() {
  return new Promise((resolve) => {
    if (!hasChromeStorage()) return resolve();
    chrome.storage.local.clear(() => resolve());
  });
}

/**
 * Subscribe to changes in chrome.storage.local. Returns an unsubscribe
 * function. The listener receives the *current* value of the key
 * (already merged with defaults for `settings`).
 */
export function subscribe(key, listener) {
  if (!hasChromeStorage()) return () => {};
  const handler = (changes, area) => {
    if (area !== 'local') return;
    if (!Object.prototype.hasOwnProperty.call(changes, key)) return;
    const newValue = changes[key].newValue;
    if (key === 'settings') {
      listener({ ...DEFAULT_SETTINGS, ...(newValue || {}) });
    } else {
      listener(newValue);
    }
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}
