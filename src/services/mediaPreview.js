// mediaPreview.js — browser-side previews that need real decoding:
//  * extractVideoFrame(file) — the first usable frame of a video via an
//    HTML5 <video> seek (the portable fallback from the comparison pass).
//  * detectImageAlpha(file) — sampled PNG/WebP transparency scan.
//  * probeFileMeta(file, thumbnailBlob) — { width, height, format, hasAlpha }
//    for the file-row badges in the workbench.
//
// All functions are browser-only; they reject (or return false) when
// `document` is unavailable so Node tests can import this module safely.

export function extractVideoFrame(file, { timeoutMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Video preview needs a browser.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Video frame extraction timed out.'));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      try { video.load(); } catch {}
    };
    video.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Could not decode this video file.'));
    };
    video.onseeked = () => {
      if (settled) return;
      try {
        if (!video.videoWidth || !video.videoHeight) {
          settled = true;
          cleanup();
          reject(new Error('Video has no frames.'));
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0);
        canvas.toBlob((blob) => {
          if (settled) return;
          settled = true;
          cleanup();
          if (!blob) {
            reject(new Error('Could not capture a video frame.'));
            return;
          }
          resolve({ blob, mimeType: 'image/jpeg', width: video.videoWidth, height: video.videoHeight });
        }, 'image/jpeg', 0.85);
      } catch (err) {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }
    };
    video.onloadedmetadata = () => {
      // Seek slightly past 0 — the frame at t=0 is often black.
      const t = Math.min(0.1, (video.duration || 0) / 3 || 0);
      video.currentTime = t;
    };
    video.src = url;
  });
}

// Sampled alpha scan (every 4th pixel). Returns false on any decode error.
export async function detectImageAlpha(file) {
  if (typeof document === 'undefined') return false;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] < 250) return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Dimensions + format + alpha for a file row. Dimensions come from the
// thumbnail blob when one exists (already decoded), otherwise from the
// file itself. Alpha is only scanned for PNG / WebP (the only formats
// that can carry transparency here).
export async function probeFileMeta(file, thumbnailBlob = null) {
  const format = (String(file?.name || '').split('.').pop() || '').toUpperCase();
  let width = 0;
  let height = 0;
  const source = thumbnailBlob || file;
  if (typeof document !== 'undefined' && source) {
    try {
      const url = URL.createObjectURL(source);
      try {
        const img = await new Promise((resolve, reject) => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.onerror = reject;
          i.src = url;
        });
        width = img.naturalWidth;
        height = img.naturalHeight;
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {}
  }
  const hasAlpha = file?.type === 'image/png' || file?.type === 'image/webp'
    ? await detectImageAlpha(file)
    : false;
  return { width, height, format, hasAlpha };
}
