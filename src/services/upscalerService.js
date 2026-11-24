// Client for POST /api/upscale — internal Image Upscaler (server API).
//
// Follows the adobeTrackerService.js pattern: the caller passes a Firebase
// ID token, the service POSTs JSON with a Bearer header and maps server
// error codes to user-facing messages.
//
// The server returns an output URL (not base64) — fetchUpscaledImage()
// downloads it as a blob so the page can preview it and offer a download
// (and fall back to opening the direct link when the fetch fails).

export const UPSCALE_SCALES = [2, 4, 6, 8];
export const UPSCALE_DEFAULT_SCALE = 4;
// Client-side guards, mirroring the server limits in api/upscale.js.
export const UPSCALE_MAX_BYTES = 4 * 1024 * 1024;
export const UPSCALE_MAX_DIMENSION = 4096;
export const UPSCALE_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const CODE_MESSAGES = {
  'not-configured':
    'Upscaler is not configured yet — the site admin needs to add a Replicate API key.',
  'image-too-large': 'Image is too large — please use an image under 4 MB.',
  'bad-image': 'Unsupported image — please upload a JPG, PNG or WebP image.',
  'bad-scale': 'Scale must be 2, 4, 6 or 8.',
  'provider-timeout': 'Upscaler timed out — please try again.',
  'provider-error': 'Upscaler failed — please try again with a different image.',
  unauthenticated: 'Sign in required.',
};

export function validateUpscaleFile(file) {
  if (!file) return 'Please choose an image first.';
  if (!UPSCALE_ACCEPTED_TYPES.includes(file.type)) {
    return 'Unsupported image — please upload a JPG, PNG or WebP image.';
  }
  if (file.size > UPSCALE_MAX_BYTES) {
    return 'Image is too large — please use an image under 4 MB.';
  }
  return null;
}

export function validateUpscaleDimensions(width, height) {
  if (Math.max(width, height) > UPSCALE_MAX_DIMENSION) {
    return `Image is too large — the longest side must be ${UPSCALE_MAX_DIMENSION} px or less.`;
  }
  return null;
}

export function fileToDataUri(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.readAsDataURL(file);
  });
}

export function imageDimensions(dataUri) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Could not read the image.'));
    img.src = dataUri;
  });
}

export async function upscaleImage({ imageDataUri, scale = UPSCALE_DEFAULT_SCALE, faceEnhance = false, idToken }) {
  const res = await fetch('/api/upscale', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({ imageDataUri, scale, faceEnhance }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    const err = new Error(
      data.error || CODE_MESSAGES[data.code] || `Upscale failed (${res.status}).`,
    );
    err.code = data.code || '';
    err.status = res.status;
    throw err;
  }
  return data; // { ok, outputUrl, predictionId, scale }
}

export async function fetchUpscaledImage(outputUrl) {
  const res = await fetch(outputUrl);
  if (!res.ok) {
    throw new Error('Could not download the upscaled image — try the direct link instead.');
  }
  return res.blob();
}
