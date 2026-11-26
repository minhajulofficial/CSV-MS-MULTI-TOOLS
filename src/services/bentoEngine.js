// Bento grid engine — pure layout + export logic for the Bento Builder.
//
// Ported from the source Bento Grid Builder supplied by the user
// (rebranded for CSV Tree). No React, no DOM at import time, so the
// generators and the SVG builder can be unit-tested under Node. The
// component in src/pages/ToolBento.jsx owns all DOM / canvas / FileReader
// work.

export const STORAGE_KEY = 'csvtree_bento_settings_v1';
export const EXPORT_BASENAME = 'csvtree-bento-grid';

export const GRID_STYLES = [
  { value: 'bento', label: 'Bento' },
  { value: 'uniform', label: 'Uniform' },
  { value: 'abstract', label: 'Abstract' },
  { value: 'mondrian', label: 'Mondrian' },
  { value: 'fibonacci', label: 'Fibonacci' },
  { value: 'recursive', label: 'Recursive' },
  { value: 'masonry', label: 'Masonry' },
  { value: 'mosaic', label: 'Mosaic' },
  { value: 'partition', label: 'Partition' },
  { value: 'rectangles', label: 'Rectangles' },
];

export const DEFAULT_SETTINGS = {
  style: 'bento',
  width: 400,
  height: 300,
  columns: 4,
  rows: 3,
  gap: 8,
  margins: 20,
  radius: 8,
  complexity: 40,
  horizontalBias: 60,
  maxColSpan: 4,
  maxRowSpan: 4,
};

// Settings that change the tile layout (as opposed to just the board
// geometry). Only these trigger a regeneration — see
// preserveCustomizations below.
export const LAYOUT_SETTINGS_KEYS = [
  'style', 'columns', 'rows', 'complexity', 'horizontalBias',
  'maxColSpan', 'maxRowSpan',
];

export function isLayoutChange(prev, next) {
  return LAYOUT_SETTINGS_KEYS.some((key) => prev[key] !== next[key]);
}

// Clamp settings to their slider ranges and — the part the sliders alone
// cannot guarantee — shrink margins, then gap, until every cell is at
// least 8px wide and tall. Without this, extreme combos (e.g. width 100,
// margins 60, gap 32, 12 columns) produce negative cell sizes and
// inverted tiles in the board and the export SVG.
export function sanitizeSettings(settings) {
  const next = { ...DEFAULT_SETTINGS, ...settings };
  const clampNum = (value, lo, hi) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return lo;
    return Math.min(hi, Math.max(lo, num));
  };
  next.columns = clampNum(next.columns, 1, 12);
  next.rows = clampNum(next.rows, 1, 12);
  next.width = clampNum(next.width, 100, 1200);
  next.height = clampNum(next.height, 100, 1200);
  next.gap = clampNum(next.gap, 0, 32);
  next.margins = clampNum(next.margins, 0, 60);
  next.radius = clampNum(next.radius, 0, 32);
  next.complexity = clampNum(next.complexity, 0, 100);
  next.horizontalBias = clampNum(next.horizontalBias, 0, 100);
  next.maxColSpan = clampNum(next.maxColSpan, 1, 6);
  next.maxRowSpan = clampNum(next.maxRowSpan, 1, 6);
  const minCell = 8;
  const maxMarginsX = Math.max(
    0, Math.floor((next.width - next.columns * minCell) / 2),
  );
  const maxMarginsY = Math.max(
    0, Math.floor((next.height - next.rows * minCell) / 2),
  );
  next.margins = Math.min(next.margins, maxMarginsX, maxMarginsY);
  if (next.columns > 1) {
    const maxGapX = Math.max(0, Math.floor(
      (next.width - next.margins * 2 - next.columns * minCell)
      / (next.columns - 1),
    ));
    next.gap = Math.min(next.gap, maxGapX);
  }
  if (next.rows > 1) {
    const maxGapY = Math.max(0, Math.floor(
      (next.height - next.margins * 2 - next.rows * minCell)
      / (next.rows - 1),
    ));
    next.gap = Math.min(next.gap, maxGapY);
  }
  return next;
}

// Zoom (<= 1) that fits the whole board inside a container of the given
// size with a small padding, so the board is never clipped on load.
export function fitZoomFor(containerWidth, containerHeight, settings) {
  if (!containerWidth || !containerHeight) return 1;
  const pad = 32;
  const zoomX = (containerWidth - pad) / settings.width;
  const zoomY = (containerHeight - pad) / settings.height;
  return Math.min(1, Math.max(0.1, Math.min(zoomX, zoomY)));
}

// Muted blue/grey default palette (HSL triples, as in the source builder).
export const DEFAULT_PALETTE = [
  '220 14% 72%',
  '210 16% 78%',
  '220 12% 62%',
  '210 14% 85%',
  '215 12% 55%',
  '220 10% 68%',
  '210 18% 74%',
  '225 11% 58%',
];

export const ABSTRACT_PALETTE = [
  '220 20% 58%',
  '210 18% 72%',
  '225 15% 48%',
  '215 12% 65%',
  '220 10% 42%',
  '210 22% 68%',
  '225 14% 52%',
  '218 16% 60%',
];

export const MONDRIAN_PALETTE = [
  '220 14% 28%',
  '210 16% 88%',
  '225 12% 92%',
  '0 0% 95%',
  '0 0% 95%',
  '0 0% 18%',
];

export const MOSAIC_PALETTE = [
  '220 16% 62%',
  '210 18% 70%',
  '215 14% 52%',
  '225 12% 58%',
  '218 15% 66%',
  '212 17% 54%',
  '220 11% 48%',
  '210 20% 74%',
];

// Tile context-menu swatches.
export const CONTEXT_SWATCHES = [
  '220 14% 72%',
  '210 16% 78%',
  '215 12% 55%',
  '220 10% 42%',
  '225 11% 58%',
  '210 20% 85%',
  '0 0% 92%',
  '0 0% 28%',
];

let tileCounter = 0;

export function nextTileId() {
  tileCounter += 1;
  return `tile-${tileCounter}`;
}

function randomColor(palette) {
  return palette[Math.floor(Math.random() * palette.length)];
}

// Core occupancy-grid generator: walk the grid top-left to bottom-right;
// with probability complexity/100 a tile merges with its neighbours,
// preferring the horizontal axis with probability horizontalBias/100.
// A merged tile has a 30% chance of also growing to 2 in the other axis.
// A span that collides falls back to 1x1, so every cell is covered
// exactly once.
function generateBentoGrid(settings) {
  const occupied = Array.from(
    { length: settings.rows },
    () => Array(settings.columns).fill(false),
  );
  const tiles = [];
  const mergeChance = settings.complexity / 100;
  for (let row = 0; row < settings.rows; row += 1) {
    for (let col = 0; col < settings.columns; col += 1) {
      if (occupied[row][col]) continue;
      const willMerge = Math.random() < mergeChance;
      let colSpan = 1;
      let rowSpan = 1;
      if (willMerge) {
        const horizontalBias = settings.horizontalBias / 100;
        if (Math.random() < horizontalBias) {
          colSpan = Math.min(
            1 + Math.floor(Math.random() * (settings.maxColSpan - 1)) + 1,
            settings.maxColSpan,
            settings.columns - col,
          );
        } else {
          rowSpan = Math.min(
            1 + Math.floor(Math.random() * (settings.maxRowSpan - 1)) + 1,
            settings.maxRowSpan,
            settings.rows - row,
          );
        }
        if (Math.random() < 0.3 && willMerge) {
          if (colSpan === 1) {
            colSpan = Math.min(2, settings.maxColSpan, settings.columns - col);
          }
          if (rowSpan === 1) {
            rowSpan = Math.min(2, settings.maxRowSpan, settings.rows - row);
          }
        }
      }
      let fits = true;
      for (let r = 0; r < rowSpan && fits; r += 1) {
        for (let c = 0; c < colSpan && fits; c += 1) {
          if (
            row + r >= settings.rows
            || col + c >= settings.columns
            || occupied[row + r][col + c]
          ) {
            fits = false;
          }
        }
      }
      if (!fits) {
        colSpan = 1;
        rowSpan = 1;
      }
      for (let r = 0; r < rowSpan; r += 1) {
        for (let c = 0; c < colSpan; c += 1) {
          occupied[row + r][col + c] = true;
        }
      }
      tiles.push({
        id: nextTileId(),
        col,
        row,
        colSpan,
        rowSpan,
        color: randomColor(DEFAULT_PALETTE),
        hidden: false,
      });
    }
  }
  return tiles;
}

function generateUniform(settings) {
  const tiles = [];
  for (let row = 0; row < settings.rows; row += 1) {
    for (let col = 0; col < settings.columns; col += 1) {
      tiles.push({
        id: nextTileId(),
        col,
        row,
        colSpan: 1,
        rowSpan: 1,
        color: randomColor(DEFAULT_PALETTE),
        hidden: false,
      });
    }
  }
  return tiles;
}

// Square tiles only, sizes drawn from [1, 1, 2, 3] (Fibonacci capped at 3
// in the source builder — the 5 is never used).
function generateFibonacci(settings) {
  const occupied = Array.from(
    { length: settings.rows },
    () => Array(settings.columns).fill(false),
  );
  const tiles = [];
  const sizes = [1, 1, 2, 3, 5];
  for (let row = 0; row < settings.rows; row += 1) {
    for (let col = 0; col < settings.columns; col += 1) {
      if (occupied[row][col]) continue;
      const size = sizes[Math.floor(Math.random() * Math.min(sizes.length, 4))];
      const span = Math.min(
        size,
        settings.columns - col,
        settings.rows - row,
        settings.maxColSpan,
        settings.maxRowSpan,
      );
      let fits = true;
      for (let r = 0; r < span && fits; r += 1) {
        for (let c = 0; c < span && fits; c += 1) {
          if (
            row + r >= settings.rows
            || col + c >= settings.columns
            || occupied[row + r][col + c]
          ) {
            fits = false;
          }
        }
      }
      const use = fits ? span : 1;
      for (let r = 0; r < use; r += 1) {
        for (let c = 0; c < use; c += 1) {
          occupied[row + r][col + c] = true;
        }
      }
      tiles.push({
        id: nextTileId(),
        col,
        row,
        colSpan: use,
        rowSpan: use,
        color: randomColor(DEFAULT_PALETTE),
        hidden: false,
      });
    }
  }
  return tiles;
}

// Column-wise: each column is filled top to bottom with variable-height
// 1-wide tiles.
function generateMasonry(settings) {
  const occupied = Array.from(
    { length: settings.rows },
    () => Array(settings.columns).fill(false),
  );
  const tiles = [];
  for (let col = 0; col < settings.columns; col += 1) {
    let row = 0;
    while (row < settings.rows) {
      if (occupied[row][col]) {
        row += 1;
        continue;
      }
      const rowSpan = Math.min(
        1 + Math.floor(Math.random() * settings.maxRowSpan),
        settings.rows - row,
      );
      for (let i = 0; i < rowSpan; i += 1) {
        occupied[row + i][col] = true;
      }
      tiles.push({
        id: nextTileId(),
        col,
        row,
        colSpan: 1,
        rowSpan,
        color: randomColor(DEFAULT_PALETTE),
        hidden: false,
      });
      row += rowSpan;
    }
  }
  return tiles;
}

function recolor(tiles, palette) {
  return tiles.map((tile) => ({
    ...tile,
    color: randomColor(palette),
  }));
}

// Generate a fresh tile set for the given settings. The id counter resets
// on every call so ids stay stable within one grid.
export function generateGrid(settings) {
  tileCounter = 0;
  switch (settings.style) {
    case 'uniform':
      return generateUniform(settings);
    case 'abstract':
      return recolor(
        generateBentoGrid({
          ...settings,
          complexity: Math.min(settings.complexity + 20, 100),
        }),
        ABSTRACT_PALETTE,
      );
    case 'mondrian':
      return recolor(generateBentoGrid(settings), MONDRIAN_PALETTE);
    case 'fibonacci':
      return generateFibonacci(settings);
    case 'recursive':
      return generateBentoGrid({
        ...settings,
        complexity: Math.min(settings.complexity + 30, 100),
        maxColSpan: Math.min(settings.maxColSpan, 3),
        maxRowSpan: Math.min(settings.maxRowSpan, 3),
      });
    case 'masonry':
      return generateMasonry(settings);
    case 'mosaic':
      return recolor(
        generateBentoGrid({ ...settings, complexity: 70 }),
        MOSAIC_PALETTE,
      );
    case 'partition':
      return generateBentoGrid({
        ...settings,
        complexity: 50,
        horizontalBias: 50,
      });
    case 'rectangles':
      return generateBentoGrid({
        ...settings,
        complexity: 60,
        maxColSpan: Math.min(settings.maxColSpan, 2),
        maxRowSpan: Math.min(settings.maxRowSpan, 2),
      });
    case 'bento':
    default:
      return generateBentoGrid(settings);
  }
}

// Carry per-tile customizations (color, image, hidden) from an old tile
// set onto a freshly generated one: each new tile inherits from the old
// tile covering its top-left cell. Lets a settings change that alters the
// layout keep the user's recolors / images instead of wiping them.
export function preserveCustomizations(oldTiles, newTiles) {
  if (!oldTiles || oldTiles.length === 0) return newTiles;
  const covering = (col, row) => oldTiles.find(
    (t) => col >= t.col && col < t.col + t.colSpan
      && row >= t.row && row < t.row + t.rowSpan,
  );
  return newTiles.map((tile) => {
    const old = covering(tile.col, tile.row);
    if (!old) return tile;
    const next = { ...tile, color: old.color, hidden: !!old.hidden };
    if (old.imageUrl) next.imageUrl = old.imageUrl;
    return next;
  });
}

// Split a tile into 1x1 tiles (a 1x1 tile subdivides into itself).
// The first piece keeps the original tile's color and image, so
// subdividing an image tile does not destroy the image.
export function subdivideTile(tile) {
  if (tile.colSpan === 1 && tile.rowSpan === 1) return [tile];
  const out = [];
  for (let r = 0; r < tile.rowSpan; r += 1) {
    for (let c = 0; c < tile.colSpan; c += 1) {
      const first = r === 0 && c === 0;
      const part = {
        id: nextTileId(),
        col: tile.col + c,
        row: tile.row + r,
        colSpan: 1,
        rowSpan: 1,
        color: first ? tile.color : randomColor(DEFAULT_PALETTE),
        hidden: false,
      };
      if (first && tile.imageUrl) part.imageUrl = tile.imageUrl;
      out.push(part);
    }
  }
  return out;
}

// Two tiles are adjacent when they share a vertical edge with overlapping
// rows, or a horizontal edge with overlapping columns.
export function isAdjacent(a, b) {
  if (a.id === b.id) return false;
  const aRight = a.col + a.colSpan;
  const aBottom = a.row + a.rowSpan;
  const bRight = b.col + b.colSpan;
  const bBottom = b.row + b.rowSpan;
  const sharesVerticalEdge = (aRight === b.col || bRight === a.col)
    && !(aBottom <= b.row || bBottom <= a.row);
  const sharesHorizontalEdge = (aBottom === b.row || bBottom === a.row)
    && !(aRight <= b.col || bRight <= a.col);
  return sharesVerticalEdge || sharesHorizontalEdge;
}

// Merge two adjacent tiles into one tile covering their bounding box,
// swallowing any (visible) tiles the box overlaps. The merged tile keeps
// the first tile's id and color, and the first image found on either.
export function mergeTiles(tiles, a, b) {
  const left = Math.min(a.col, b.col);
  const top = Math.min(a.row, b.row);
  const right = Math.max(a.col + a.colSpan, b.col + b.colSpan);
  const bottom = Math.max(a.row + a.rowSpan, b.row + b.rowSpan);
  const swallowed = tiles.filter(
    (tile) => !tile.hidden
      && tile.id !== a.id
      && tile.id !== b.id
      && tile.col < right
      && tile.col + tile.colSpan > left
      && tile.row < bottom
      && tile.row + tile.rowSpan > top,
  );
  const removedIds = new Set([a.id, b.id, ...swallowed.map((t) => t.id)]);
  const merged = {
    id: a.id,
    col: left,
    row: top,
    colSpan: right - left,
    rowSpan: bottom - top,
    color: a.color,
    hidden: false,
    imageUrl: a.imageUrl || b.imageUrl,
  };
  if (!merged.imageUrl) delete merged.imageUrl;
  return [...tiles.filter((tile) => !removedIds.has(tile.id)), merged];
}

// Pixel geometry of one tile on the board, mirroring the SVG builder.
// Width/height are floored at 0 so an unsanitized settings object can
// never produce negative (inverted) geometry in the export.
export function tileRect(tile, settings) {
  const cellW = Math.max(0, (settings.width - settings.margins * 2
    - settings.gap * (settings.columns - 1)) / settings.columns);
  const cellH = Math.max(0, (settings.height - settings.margins * 2
    - settings.gap * (settings.rows - 1)) / settings.rows);
  const x = settings.margins + tile.col * (cellW + settings.gap);
  const y = settings.margins + tile.row * (cellH + settings.gap);
  const w = tile.colSpan * cellW + (tile.colSpan - 1) * settings.gap;
  const h = tile.rowSpan * cellH + (tile.rowSpan - 1) * settings.gap;
  return { x, y, w, h };
}

function escapeAttr(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

// Build the export SVG: white rounded background, one element per visible
// tile — a clipped <image> for image tiles, a filled <rect> otherwise.
export function buildExportSvg(tiles, settings) {
  const { width, height, radius } = settings;
  const parts = tiles
    .filter((tile) => !tile.hidden)
    .map((tile) => {
      const { x, y, w, h } = tileRect(tile, settings);
      if (tile.imageUrl) {
        return `<clipPath id="clip-${tile.id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" /></clipPath><image href="${escapeAttr(tile.imageUrl)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip-${tile.id})" />`;
      }
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="hsl(${tile.color})" />`;
    })
    .join('\n  ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" rx="${radius + 4}" fill="white" />
  ${parts}
</svg>`;
}

export function loadSettings() {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return sanitizeSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
  } catch {
    // Corrupt storage or no storage: fall back to defaults.
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage full / unavailable: settings just don't persist.
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSvg(tiles, settings) {
  const svg = buildExportSvg(tiles, settings);
  downloadBlob(
    new Blob([svg], { type: 'image/svg+xml' }),
    `${EXPORT_BASENAME}.svg`,
  );
}

function renderGridToCanvas(tiles, settings, scale = 2) {
  return new Promise((resolve, reject) => {
    const svg = buildExportSvg(tiles, settings);
    const img = new Image();
    const url = URL.createObjectURL(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
    );
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = settings.width * scale;
      canvas.height = settings.height * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not rasterize the grid.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image encoding failed.'))),
      type,
      quality,
    );
  });
}

export async function downloadPng(tiles, settings) {
  const canvas = await renderGridToCanvas(tiles, settings, 2);
  const blob = await canvasToBlob(canvas, 'image/png');
  downloadBlob(blob, `${EXPORT_BASENAME}.png`);
}

export async function downloadJpg(tiles, settings) {
  const canvas = await renderGridToCanvas(tiles, settings, 2);
  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.95);
  downloadBlob(blob, `${EXPORT_BASENAME}.jpg`);
}

// Read a user file as a data URL (not a blob URL): data URLs survive the
// SVG-as-image rasterization step, blob URLs do not.
export function readImageAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.readAsDataURL(file);
  });
}
