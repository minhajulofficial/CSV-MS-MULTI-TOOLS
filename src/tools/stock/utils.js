// Shared helpers for the Stock Image Builder sub-tools.
// Mirrors the small canvas/random/download utilities that every original
// extension used, so the React ports can share one implementation.

export const rand = (min, max) => Math.random() * (max - min) + min;
export const randInt = (min, max) => Math.floor(rand(min, max + 1));
export const pick = (arr) => arr[randInt(0, arr.length - 1)];

export function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}

export const randHex = () =>
  '#' + [...Array(6)].map(() => randInt(0, 15).toString(16)).join('');

export function downloadCanvas(canvas, filename, format = 'png', quality = 0.97) {
  let dataUrl;
  if (format === 'svg') {
    const pngData = canvas.toDataURL('image/png', 1.0);
    const W = canvas.width;
    const H = canvas.height;
    dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><image href="${pngData}" width="${W}" height="${H}"/></svg>`)}`;
  } else if (format === 'png') {
    dataUrl = canvas.toDataURL('image/png', 1.0);
  } else if (format === 'jpg' || format === 'jpeg') {
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  } else {
    dataUrl = canvas.toDataURL('image/png', 1.0);
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Download a Blob (text / json / etc.) with a given filename.
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}