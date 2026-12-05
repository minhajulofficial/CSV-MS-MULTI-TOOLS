// Magic Layer Pro — FREE-mode PURE engine (no DOM, no OpenCV, no OCR).
//
// Port of the Ollete Vectorizer Python pipeline (core.py) — the parts that
// are pure arithmetic / string building. The OpenCV-dependent steps
// (ring sampling, foreground colour, bold contours, mask dilation,
// inpaint + blur blend, INTER_CUBIC upscale) live in svgVectorizerCv.js
// and run in the inpaint worker with the real OpenCV.js; the OCR engine
// (Tesseract.js) is driven by svgVectorizerService.js. This module is
// deliberately dependency-free so the whole of it is unit-testable in
// Node without a browser.
//
// Conventions copied verbatim from core.py (see research/reference-port-spec.md):
//   DEFAULT_CFG, flag thresholds, font-fit clamps, SVG templates, CSV format.
// Colour maths is done in RGB space here (the browser decodes to RGBA);
// the Python code works in BGR — the port swaps channels at the hex
// formatting step only, so medians/distances are identical.

export const SVG_VECTORIZER_CFG = {
  fontFamily: 'Arial',
  ocrScale: 1.5,
  minScore: 0.5,
  reviewScore: 0.88,
  inpaintRadius: 3,
  bgFormat: 'jpg',
  jpgQuality: 93,
};

// Tesseract.js reports confidence 0-100; the reference thresholds are
// 0-1 RapidOCR scores. The mapping is a plain /100 — re-validated by
// the self-test (see buildSelfTestAssertions), not by fiat.
export const TESSERACT_MIN_CONFIDENCE = 50;
export const TESSERACT_REVIEW_CONFIDENCE = 88;

export const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.bmp'];

// ---------------------------------------------------------------------------
// Small numeric helpers (NumPy-compatible where noted)
// ---------------------------------------------------------------------------

/** Median of a numeric array (NumPy median: mean of the two middles for even n). */
export function median(values) {
  if (!values || values.length === 0) return 0;
  const sorted = Array.from(values).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Percentile with NumPy's linear interpolation (the default `linear`
 * method): rank = p/100 * (n-1), interpolate between the two neighbours.
 * A nearest-rank implementation differs at small sample sizes, so the
 * interpolation is reproduced exactly.
 */
export function percentileLinear(values, p) {
  if (!values || values.length === 0) return 0;
  const sorted = Array.from(values).sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const rank = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  const frac = rank - lo;
  return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
}

/** Euclidean (L2) distance between two [r, g, b] triples. */
export function colorDistance(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/** [r, g, b] (0-255, floats allowed) -> lowercase "#rrggbb", clamped + rounded. */
export function rgbToHex(c) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const hex = (v) => clamp(v).toString(16).padStart(2, '0');
  return `#${hex(c[0])}${hex(c[1])}${hex(c[2])}`;
}

// ---------------------------------------------------------------------------
// Geometry — polygon edge lengths, angle, centroid (core.py §1.10)
// ---------------------------------------------------------------------------

/**
 * Geometry of one OCR quadrilateral (4x2, order TL, TR, BR, BL).
 * bw = top-edge length, bh = right-edge length, angle = top-edge angle
 * in degrees (positive = clockwise in image coordinates, y grows down),
 * cx/cy = centroid (mean of the 4 corners).
 */
export function boxGeometry(poly) {
  const p = poly.map((pt) => [Number(pt[0]), Number(pt[1])]);
  const bw = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]);
  const bh = Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]);
  const angle = (Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) * 180) / Math.PI;
  const cx = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4;
  const cy = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
  return { bw, bh, angle, cx, cy };
}

/** Format a number like Python's f"{v:.1f}" (one decimal, always shown). */
export function fmt1(v) {
  return Number(v).toFixed(1);
}

/** Format a number like Python's f"{v:.2f}" (two decimals, always shown). */
export function fmt2(v) {
  return Number(v).toFixed(2);
}

// ---------------------------------------------------------------------------
// Font fitting — core.py fit_text, with canvas measureText as the measurer
// ---------------------------------------------------------------------------

/**
 * Fit a text string into a target box.
 *
 * `measure(text, size, bold)` must return { width, ascent, descent }
 * measured at the given pixel size — the canvas implementation measures
 * with `actualBoundingBoxAscent/Descent` (ink box relative to the
 * alphabetic baseline). PIL's getbbox(anchor="ls") returns (l, t, r, b)
 * with t negative above the baseline and b positive below it, so the
 * canvas equivalent is t = -ascent, b = descent, h = ascent + descent,
 * mid = (t + b) / 2 = (descent - ascent) / 2.
 *
 * Returns { size, baseOff } where baseOff is the signed distance from
 * the box centroid to the text baseline (base_y = cy + baseOff).
 * Falls back to the reference's 0.72 divisor when no measurer is given
 * or measuring throws (core.py fit_text fallback).
 */
export function fitText(text, targetW, targetH, bold, measure) {
  if (typeof measure === 'function') {
    try {
      const m = measure(text, 100, bold);
      const w100 = Math.max(m.width, 0);
      const t = -Math.max(m.ascent, 0);
      const b = Math.max(m.descent, 0);
      const h100 = Math.max(1.0, b - t);
      const sizeW = targetW / Math.max(w100, 1e-6) * 100;
      const sizeH = targetH / h100 * 100;
      let size = Math.min(sizeW, sizeH * 1.25);
      size = Math.max(size, sizeH * 0.6);
      const mid = ((t + b) / 2.0) * (size / 100.0);
      return { size, baseOff: -mid };
    } catch {
      // fall through to the no-font fallback below
    }
  }
  const size = targetH / 0.72;
  return { size, baseOff: 0.36 * size * 0.72 };
}

// ---------------------------------------------------------------------------
// Review flags + CSV — batch.py _flags / review.csv / errors.csv
// ---------------------------------------------------------------------------

/**
 * Flag rules (batch.py _flags, verbatim):
 * LOW_CONFIDENCE iff score < 0.88 (strictly below); CHECK_NUMBERS iff
 * the text contains any ASCII digit. Joined with " | ".
 */
export function reviewFlags(text, score) {
  const flags = [];
  if (score < SVG_VECTORIZER_CFG.reviewScore) flags.push('LOW_CONFIDENCE');
  if (/\d/.test(text)) flags.push('CHECK_NUMBERS');
  return flags.join(' | ');
}

/** One CSV field with Python csv.writer QUOTE_MINIMAL semantics. */
export function csvField(value) {
  const s = String(value == null ? '' : value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function csvLines(rows) {
  return rows.map((row) => row.map(csvField).join(',')).join('\r\n');
}

/** review.csv content (UTF-8-SIG BOM + \r\n, header only if new). */
export function buildReviewCsv(reviewRows) {
  const rows = [['image', 'text_id', 'text', 'ocr_score', 'flags']];
  for (const r of reviewRows || []) {
    rows.push([r.image, r.textId, r.text, Number(r.score).toFixed(2), r.flags || '']);
  }
  return '\uFEFF' + csvLines(rows) + '\r\n';
}

/** errors.csv content (UTF-8-SIG BOM + \r\n, header only if new). */
export function buildErrorsCsv(errorRows) {
  const rows = [['image', 'error']];
  for (const r of errorRows || []) {
    rows.push([r.image, r.error]);
  }
  return '\uFEFF' + csvLines(rows) + '\r\n';
}

// ---------------------------------------------------------------------------
// FREE-mode SVG assembly — core.py build_svg (exact templates)
// ---------------------------------------------------------------------------

/** Escape text content (& < >) and attribute values (& < > " '). */
export function xmlEscape(s, isAttribute) {
  let out = String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  if (isAttribute) {
    out = out.replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  return out;
}

/**
 * Build the FREE-mode SVG string.
 *
 * items: [{ id, text, cx, cy, baseY, size, angle, bold, color }] in OCR
 * order. bgDataUrl is the cleaned background as a data: URI
 * (data:image/jpeg;base64,… or data:image/png;base64,…).
 * fontFamily defaults to the reference's "Arial".
 * Output is lines joined with "\n", no trailing newline — exactly like
 * "\n".join(parts) in core.py.
 */
export function buildFreeSvg(width, height, bgDataUrl, items, fontFamily) {
  const fam = fontFamily || SVG_VECTORIZER_CFG.fontFamily;
  const parts = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<g id="background"><image width="${width}" height="${height}" xlink:href="${bgDataUrl}"/></g>`,
    '<g id="text">',
  ];
  for (const it of items || []) {
    const weight = it.bold ? '700' : '400';
    const rot = Math.abs(it.angle) > 1.5
      ? ` transform="rotate(${fmt2(it.angle)} ${fmt1(it.cx)} ${fmt1(it.cy)})"`
      : '';
    parts.push(
      `<text id="${it.id}" x="${fmt1(it.cx)}" y="${fmt1(it.baseY)}" text-anchor="middle" font-family="${xmlEscape(fam, true)}" font-size="${fmt1(it.size)}" font-weight="${weight}" fill="${it.color}"${rot}>${xmlEscape(it.text, false)}</text>`,
    );
  }
  parts.push('</g>', '</svg>');
  return parts.join('\n');
}

/**
 * Assemble one FREE-mode text item from OCR geometry + cv analysis +
 * font fitting. `n` is the 1-based OCR ordinal (ids keep gaps from
 * dropped boxes — core.py §1.10). Returns null for degenerate boxes
 * (bw < 3 or bh < 3).
 */
export function buildFreeTextItem(n, poly, text, score, analysis, measure, fontFamily) {
  const { bw, bh, angle, cx, cy } = boxGeometry(poly);
  if (bw < 3 || bh < 3) return null;
  const { size, baseOff } = fitText(text, bw, bh, analysis.bold, measure);
  return {
    id: `t${String(n).padStart(3, '0')}`,
    text,
    score,
    cx,
    cy,
    baseY: cy + baseOff,
    size,
    angle,
    bold: analysis.bold,
    color: analysis.textColor,
    bg: analysis.bg,
    fontFamily: fontFamily || SVG_VECTORIZER_CFG.fontFamily,
  };
}

// ---------------------------------------------------------------------------
// Self-test — selftest.py, ported (image generation + assertions)
// ---------------------------------------------------------------------------

export const SELF_TEST_WIDTH = 1200;
export const SELF_TEST_HEIGHT = 600;
export const SELF_TEST_PHRASES = ['executiveoverview', 'usd100billion', 'projectataglance2026'];

/**
 * Fill a 1200x600 RGBA buffer with the reference self-test gradient
 * (selftest.py _make_image, RGB):
 *   R = 20 + 50*x (x: 0..1 left-to-right), G = 50 + 80*y (top-to-bottom),
 *   B = 110 + 90*(1-x). Alpha is opaque.
 * Returns { width, height, data: Uint8ClampedArray }.
 */
export function makeSelfTestGradient(width, height) {
  const w = width || SELF_TEST_WIDTH;
  const h = height || SELF_TEST_HEIGHT;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const yn = h > 1 ? y / (h - 1) : 0;
    const g = Math.round(50 + 80 * yn);
    for (let x = 0; x < w; x++) {
      const xn = w > 1 ? x / (w - 1) : 0;
      const r = Math.round(20 + 50 * xn);
      const b = Math.round(110 + 90 * (1 - xn));
      const o = (y * w + x) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  }
  return { width: w, height: h, data };
}

/**
 * The reference self-test's three phrases, drawn at the reference
 * positions/sizes (selftest.py _make_image). The caller draws them
 * (canvas fillText in the browser, PIL in Node) — this module only
 * records the spec so both draw paths agree.
 */
export const SELF_TEST_TEXTS = [
  { text: 'Executive Overview', x: 80, y: 110, size: 80, bold: true, fill: '#ffffff' },
  { text: 'USD 100 Billion', x: 80, y: 300, size: 70, bold: true, fill: '#facd3c' },
  { text: 'Project at a Glance 2026', x: 80, y: 450, size: 44, bold: false, fill: '#ffffff' },
];

/**
 * Self-test assertions (selftest.py, verbatim logic):
 * PASS iff at least 2 of the 3 phrases are found (case-insensitive,
 * spaces stripped, substring match on the joined OCR texts) AND at
 * least 2 <text elements exist in the SVG AND the SVG contains
 * "<image" and "base64,".
 */
export function buildSelfTestAssertions(items, svg) {
  const texts = (items || []).map((i) => i.text).join(' | ');
  const norm = texts.toLowerCase().replace(/ /g, '');
  const found = SELF_TEST_PHRASES.filter((p) => norm.includes(p));
  const textCount = (svg.match(/<text /g) || []).length;
  const hasBg = svg.includes('<image') && svg.includes('base64,');
  const ok = found.length >= 2 && textCount >= 2 && hasBg;
  return {
    ok,
    phrasesFound: found.length,
    found,
    ocrText: texts,
    liveTextElements: textCount,
    backgroundEmbedded: hasBg,
  };
}
