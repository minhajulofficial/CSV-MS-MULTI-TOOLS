// Message types exchanged between the side panel, the background
// service worker, and the content script.

export const MSG = {
  // sidepanel ↔ background
  GENERATE_FROM_URL: 'generate-from-url',          // { imageUrl, sourceUrl, fromContentScript? }
  GENERATE_FROM_BASE64: 'generate-from-base64',    // { base64, mimeType, sourceUrl, imageUrl? }
  GENERATION_STARTED: 'generation-started',        // { jobId, imageUrl, sourceUrl, thumbnail? } broadcast when a job starts
  PROMPT_GENERATED: 'prompt-generated',            // { entry, jobId? } broadcast on success
  PROMPT_FAILED: 'prompt-failed',                  // { error, imageUrl, sourceUrl, jobId? } broadcast on failure
  // background ↔ content script
  OVERLAY_TOGGLE: 'overlay-toggle',                // { enabled } pushed when hover-overlay setting changes
  CAPTURE_TOGGLE: 'capture-toggle',                // { enabled } pushed when captureMode setting changes
  CAPTURE_FEEDBACK: 'capture-feedback',            // { state: 'started' | 'success' | 'error', imageUrl, message? } from SW → content script
  // background ↔ csvtree.pro.bd site bridge (extension-driven credit debit)
  EXTENSION_CREDIT_DEBIT: 'csvtree-extension-credit-debit',  // { amount, reason, jobId } pushed from SW → csvtree tab on every successful generation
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
