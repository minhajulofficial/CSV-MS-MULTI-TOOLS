// Message types exchanged between the side panel, the background
// service worker, and the content script.

export const MSG = {
  // sidepanel ↔ background
  GENERATE_FROM_URL: 'generate-from-url',          // { imageUrl, sourceUrl, fromContentScript? }
  GENERATE_FROM_BASE64: 'generate-from-base64',    // { base64, mimeType, sourceUrl, imageUrl? }
  PROMPT_GENERATED: 'prompt-generated',            // { entry } broadcast on success
  PROMPT_FAILED: 'prompt-failed',                  // { error, imageUrl, sourceUrl } broadcast on failure
  // background ↔ content script
  OVERLAY_TOGGLE: 'overlay-toggle',                // { enabled } pushed when setting changes
};

export function sendToBackground(type, payload = {}) {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      reject(new Error('chrome.runtime is unavailable.'));
      return;
    }
    chrome.runtime.sendMessage({ type, ...payload }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}
