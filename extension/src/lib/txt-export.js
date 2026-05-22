// Build a .txt file from the collected prompts and trigger a
// download via chrome.downloads. Mirrors the site's buildPromptTxt
// format (one prompt per block, separated by a blank line).

export function buildPromptTxt(prompts) {
  return (prompts || [])
    .map((p) => String(p?.prompt || '').replace(/^\s*(prompt|description|title)\s*:\s*/i, '').trim())
    .filter(Boolean)
    .reverse() // oldest-first in the file, newest in the UI
    .join('\n\n');
}

/**
 * Trigger a download of the prompts as a .txt file. Filename:
 *   csvtree-prompts-YYYY-MM-DD-HHmm.txt
 */
export function downloadPromptsTxt(prompts) {
  return new Promise((resolve, reject) => {
    const body = buildPromptTxt(prompts);
    if (!body) {
      reject(new Error('No prompts to export.'));
      return;
    }
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const filename = `csvtree-prompts-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.txt`;

    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    if (typeof chrome !== 'undefined' && chrome.downloads) {
      chrome.downloads.download({ url, filename, saveAs: false }, (downloadId) => {
        // Revoke after a short delay so Chrome has time to read it.
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(downloadId);
        }
      });
    } else {
      // Fallback for the dev preview (no chrome.downloads): trigger an
      // anchor click.
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      resolve(0);
    }
  });
}
