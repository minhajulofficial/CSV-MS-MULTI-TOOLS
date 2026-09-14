// Browser-side metadata embed for JPG/PNG
// Writes Title, Description, Keywords into EXIF/XMP/IPTC where possible.
// For MVP: JPG via piexifjs (EXIF), PNG via tEXt/zTXt chunks.

import piexif from 'piexifjs';

function toExifBytes(str) {
  try {
    return piexif.helper.dump(str);
  } catch {
    return piexif.helper.dump(String(str || '').slice(0, 200));
  }
}

export async function embedMetadata(file, meta) {
  const { title = '', description = '', keywords = [] } = meta || {};
  const kwString = Array.isArray(keywords) ? keywords.join(', ') : String(keywords || '');
  const isJpeg = /jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name);
  const isPng = /png/i.test(file.type) || /\.png$/i.test(file.name);

  const buffer = await file.arrayBuffer();

  if (isJpeg) {
    try {
      const dataUrl = `data:${file.type || 'image/jpeg'};base64,${arrayBufferToBase64(buffer)}`;
      const exifObj = piexif.load(dataUrl);
      // 0th IFD: ImageDescription = title, XPKeywords = keywords
      exifObj['0th'][piexif.ImageIFD.ImageDescription] = title.slice(0, 200);
      exifObj['0th'][piexif.ImageIFD.XPKeywords] = toExifBytes(kwString.slice(0, 500));
      // Exif IFD: UserComment = description
      exifObj['Exif'][piexif.ExifIFD.UserComment] = toExifBytes(description.slice(0, 1000));
      const exifBytes = piexif.dump(exifObj);
      const newDataUrl = piexif.insert(exifBytes, dataUrl);
      const newBuffer = base64ToArrayBuffer(newDataUrl.split(',')[1]);
      return new Blob([newBuffer], { type: 'image/jpeg' });
    } catch (e) {
      console.warn('JPEG embed fallback:', e);
      return file; // fallback to original if embed fails
    }
  }

  if (isPng) {
    try {
      // Simple tEXt chunk injection for PNG: add iTXt for title/desc/keywords
      // For now, just return original with sidecar approach - PNG tEXt is complex without full parser.
      // We will add XMP in future; for MVP return original and let ZIP handle it.
      // TODO: implement png-chunks tEXt injection
      return file;
    } catch {
      return file;
    }
  }

  // For other types (WebP, etc), return original for now
  return file;
}

function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function isEmbedAllowed(plan, embedTier) {
  if (!embedTier || embedTier === 'none') return false;
  if (embedTier === 'all') return true;
  if (Array.isArray(embedTier)) return embedTier.includes(plan);
  return embedTier === plan || (embedTier === 'free' && plan === 'free') || (embedTier === 'pro' && ['pro', 'plus'].includes(plan));
}
