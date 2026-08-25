/**
 * Per-platform CSV export formats for major microstock sites.
 * Headers, column order and separators are taken from each
 * platform's official upload-metadata template.
 */

import { toCategoryNames } from './dreamstimeRules';

export const PLATFORMS = [
  {
    id: 'general',
    name: 'General',
    description: 'Standard 4-column metadata (Filename, Title, Description, Keywords).',
    headers: ['Filename', 'Title', 'Description', 'Keywords'],
    separator: ',',
    fields: ['filename', 'title', 'description', 'keywords'],
  },
  {
    id: 'adobestock',
    name: 'Adobe Stock',
    description: 'Filename, Title, Keywords (no description column).',
    headers: ['Filename', 'Title', 'Keywords'],
    separator: ',',
    fields: ['filename', 'title', 'keywords'],
  },
  {
    id: 'shutterstock',
    name: 'Shutterstock',
    description: 'Filename, Description, Keywords (description doubles as title).',
    headers: ['Filename', 'Description', 'Keywords'],
    separator: ',',
    fields: ['filename', 'description', 'keywords'],
  },
  {
    id: 'freepik',
    name: 'Magnific (freepik)',
    description: 'Semicolon-delimited; includes Prompt + Base-Model columns.',
    headers: ['File name', 'Title', 'Keywords', 'Prompt', 'Base-Model'],
    separator: ';',
    fields: ['filename', 'title', 'keywords', 'prompt', 'baseModel'],
  },
  {
    id: 'vecteezy',
    name: 'Vecteezy',
    description: 'Standard 4-column metadata.',
    headers: ['Filename', 'Title', 'Description', 'Keywords'],
    separator: ',',
    fields: ['filename', 'title', 'description', 'keywords'],
  },
  {
    id: '123rf',
    name: '123RF',
    description: 'Standard 4-column metadata.',
    headers: ['Filename', 'Title', 'Description', 'Keywords'],
    separator: ',',
    fields: ['filename', 'title', 'description', 'keywords'],
  },
  {
    id: 'dreamstime',
    name: 'Dreamstime',
    description: 'Standard 4-column metadata plus the up-to-3 Dreamstime categories.',
    headers: ['Filename', 'Title', 'Description', 'Keywords', 'Categories'],
    separator: ',',
    fields: ['filename', 'title', 'description', 'keywords', 'categories'],
  },
  {
    id: 'depositphotos',
    name: 'Depositphotos',
    description: 'Standard 4-column metadata.',
    headers: ['Filename', 'Title', 'Description', 'Keywords'],
    separator: ',',
    fields: ['filename', 'title', 'description', 'keywords'],
  },
  {
    id: 'pond5',
    name: 'Pond5',
    description: 'Standard 4-column metadata for Pond5 footage.',
    headers: ['Filename', 'Title', 'Description', 'Keywords'],
    separator: ',',
    fields: ['filename', 'title', 'description', 'keywords'],
  },
];

export function getPlatform(id) {
  return PLATFORMS.find((p) => p.id === id) || PLATFORMS[0];
}

/**
 * Returns the field names the generation result card should render for
 * the given platform + mode. The card mirrors the CSV export columns
 * (minus `filename`, which is shown separately as the file label).
 *
 * Adobe Stock     → ['title', 'keywords']
 * Shutterstock    → ['description', 'keywords']
 * Magnific (freepik) → ['title', 'keywords', 'prompt', 'baseModel']
 * Dreamstime      → ['title', 'description', 'keywords', 'categories']
 * General / etc.  → ['title', 'description', 'keywords']
 */
export function getCardFields(platformId, mode = 'metadata') {
  if (mode === 'img2prompt') return ['prompt'];
  const platform = getPlatform(platformId);
  return (platform.fields || []).filter((f) => f !== 'filename');
}

export const CARD_FIELD_LABELS = {
  title: 'Title',
  description: 'Description',
  keywords: 'Keywords',
  categories: 'Categories',
  prompt: 'Prompt',
  baseModel: 'Base-Model',
};

/**
 * Replace the file extension (or add one if missing) with the supplied target.
 * `target` is given without a dot, e.g. 'eps'.
 */
export function changeExtension(filename, target) {
  if (!filename) return filename;
  const dot = filename.lastIndexOf('.');
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  return `${stem}.${target}`;
}

function quote(value, separator) {
  const v = value == null ? '' : String(value);
  // Always quote — every reference template wraps every cell in double quotes.
  return `"${v.replace(/"/g, '""')}"`;
}

function valueFor(field, result, options) {
  switch (field) {
    case 'filename': {
      // `options.exportExt` overrides every filename's extension (eps/ai/svg/
      // jpg/jpeg/png/psd/...). `options.useEps` is kept as a legacy alias.
      const ext = (options?.exportExt || (options?.useEps ? 'eps' : null)) || '';
      return ext ? changeExtension(result.filename, ext) : result.filename || '';
    }
    case 'title':
      return result.title || '';
    case 'description':
      return result.description || '';
    case 'keywords':
      return Array.isArray(result.keywords) ? result.keywords.join(',') : (result.keywords || '');
    case 'categories': {
      // Categories can arrive three ways: as names from the AI response, as
      // a comma-separated string once the user has edited the field by hand,
      // or not at all — in which case we fall back to the ids picked in the
      // sidebar and passed down through `options`. Everything is normalised
      // to canonical Dreamstime names, capped at the platform maximum.
      let raw = result.categories;
      if (typeof raw === 'string') raw = raw.split(',');
      if (!Array.isArray(raw) || !raw.length) raw = options?.dreamstimeCategories || [];
      return toCategoryNames(raw).slice(0, 3).join(', ');
    }
    case 'prompt':
      return result.prompt || '';
    case 'baseModel':
      return result.baseModel || 'leonardo';
    default:
      return '';
  }
}

export function buildCSV(platformId, results, options = {}) {
  const platform = getPlatform(platformId);
  const sep = platform.separator;
  const headerLine = platform.headers.map((h) => quote(h, sep)).join(sep);
  const rows = (results || [])
    .filter((r) => r && !r.error)
    .map((r) => platform.fields.map((field) => quote(valueFor(field, r, options), sep)).join(sep));
  return [headerLine, ...rows].join('\n');
}

/**
 * Build a plain-text file containing only the prompts, separated by a blank line.
 * Strips any "prompt:" / "name:" prefixes so output is clean.
 */
export function buildPromptTxt(results) {
  return (results || [])
    .map((r) => (r && !r.error ? (r.prompt || r.title || '') : ''))
    .map((s) => String(s).replace(/^\s*(prompt|description|title)\s*:\s*/i, '').trim())
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Same content as the TXT format but written with a .csv extension and
 * matching the user-supplied `all-prompts.csv` template (one prompt per row,
 * blank rows between).
 */
export function buildPromptCsv(results) {
  const lines = (results || [])
    .map((r) => (r && !r.error ? (r.prompt || r.title || '') : ''))
    .map((s) => String(s).replace(/^\s*(prompt|description|title)\s*:\s*/i, '').trim())
    .filter(Boolean);
  return lines.flatMap((line, i) => (i === lines.length - 1 ? [line] : [line, ''])).join('\n');
}

export function downloadFile(content, filename, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
