// generatorIntake.js — pure intake helpers for the generator (no DOM):
// which files the generator accepts, how intake is chunked so heavy
// files (EPS/AI/PSD/video) don't freeze the UI, and the default upload
// cap. Used by GeneratorWorkbench; exported for tests.

export const GENERATOR_HEAVY_EXTS = new Set(['eps', 'ai', 'psd']);
const GENERATOR_EXTS = new Set(['eps', 'ai', 'psd', 'svg']);

function fileExt(file) {
  const name = String(file?.name || '').toLowerCase();
  return name.includes('.') ? name.split('.').pop() : '';
}

// Mirrors the workbench's accept filter: raster images, videos, and the
// vector/document formats the rasterizers understand.
export function isSupportedGeneratorFile(file) {
  if (!file) return false;
  const type = file.type || '';
  if (type.startsWith('image/') || type.startsWith('video/')) return true;
  return GENERATOR_EXTS.has(fileExt(file));
}

// Heavy files are decoded one at a time (rasterizer / frame extraction);
// light files are cheap object URLs.
export function isHeavyGeneratorFile(file) {
  if (!file) return false;
  const type = file.type || '';
  if (type.startsWith('video/')) return true;
  return GENERATOR_HEAVY_EXTS.has(fileExt(file));
}

// Split an intake list into chunks: 3 at a time for heavy files, 8 for
// light ones, preserving order. The workbench awaits a macrotask between
// chunks so progress renders and Cancel can interrupt.
export function chunkFilesForIntake(files) {
  const chunks = [];
  let current = [];
  let currentHeavy = null;
  const limit = (heavy) => (heavy ? 3 : 8);
  for (const file of files || []) {
    const heavy = isHeavyGeneratorFile(file);
    if (current.length && (heavy !== currentHeavy || current.length >= limit(currentHeavy))) {
      chunks.push(current);
      current = [];
    }
    currentHeavy = heavy;
    current.push(file);
  }
  if (current.length) chunks.push(current);
  return chunks;
}

// The generator's default upload cap: 1000 files per batch. An admin
// override (settings.tools.generator.uploadLimit) wins when it is a
// finite number; 0 / blank / missing used to mean Infinity.
export function resolveGeneratorUploadCap(cap) {
  return Number.isFinite(cap) ? cap : 1000;
}
