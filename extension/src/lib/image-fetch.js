// Fetch an image URL and return { base64, mimeType }.
// Used by the background service worker (right-click flow) and by
// the side panel (when the user pastes an image URL).
//
// We fetch from the extension's privileged origin so most CORS-locked
// images on the open web can still be downloaded. Sites that block by
// referrer or token may still fail — in that case the caller falls
// back to asking the content script to capture the image (which has
// the page's permissions).

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB cap, mirrors site compressImage budget.

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      // strip the `data:image/...;base64,` prefix
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Best-effort canvas resize so we don't send a 12 MP screenshot to a
 * provider. Returns the original blob if anything goes wrong (we'd
 * rather succeed slowly than fail.)
 */
async function compressIfLarge(blob, maxEdge = 2048) {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    return blob;
  }
  try {
    const bitmap = await createImageBitmap(blob);
    const longestEdge = Math.max(bitmap.width, bitmap.height);
    if (longestEdge <= maxEdge) {
      bitmap.close?.();
      return blob;
    }
    const scale = maxEdge / longestEdge;
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  } catch {
    return blob;
  }
}

export async function fetchImageAsBase64(url) {
  if (!url) throw new Error('Image URL is empty.');

  // data: URLs can be split directly without a network round-trip.
  if (url.startsWith('data:')) {
    const match = url.match(/^data:([^;,]+)?(;base64)?,(.*)$/);
    if (!match) throw new Error('Invalid data: URL.');
    const mimeType = match[1] || 'image/png';
    const isBase64 = !!match[2];
    const payload = match[3] || '';
    if (isBase64) return { base64: payload, mimeType };
    // Plain URL-encoded payload → re-encode as base64.
    const decoded = decodeURIComponent(payload);
    const base64 = btoa(unescape(encodeURIComponent(decoded)));
    return { base64, mimeType };
  }

  const res = await fetch(url, { credentials: 'omit', referrer: '' });
  if (!res.ok) throw new Error(`Could not fetch image (${res.status}).`);
  const blob0 = await res.blob();
  if (blob0.size > MAX_BYTES) {
    throw new Error(`Image is too large (${(blob0.size / 1024 / 1024).toFixed(1)} MB). Try a smaller one.`);
  }
  const blob = await compressIfLarge(blob0);
  // Many image servers serve a generic application/octet-stream — fall
  // back to image/jpeg, which providers accept for all common formats.
  let mimeType = blob.type || 'image/jpeg';
  if (!mimeType.startsWith('image/')) mimeType = 'image/jpeg';
  const base64 = await blobToBase64(blob);
  return { base64, mimeType };
}
