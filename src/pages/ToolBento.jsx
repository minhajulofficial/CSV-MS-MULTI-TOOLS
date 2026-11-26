// Bento Grid Builder — generative bento grids for portfolio collages.
//
// Pick one of 10 generative grid styles, tweak layout / spacing /
// corners, right-click a tile to recolor it, add an image, subdivide it
// or hide it, drag a tile onto a neighbour to merge them, and export the
// grid as PNG, JPG or SVG at 2x. No upload, no AI, no credits — the grid
// is generated and rendered locally in your browser. The route is
// wrapped in ToolGateGuard (App.js); the tool itself is free
// (DEFAULT_TOOLS.bento cost 0) so this page does no credit gating.

import React, {
  useCallback, useEffect, useRef, useState,
} from 'react';
import {
  LayoutGrid, Sparkles, Download, ChevronDown, ImagePlus, Scissors,
  EyeOff, RefreshCw,
} from 'lucide-react';
import Topbar from '../components/Topbar';
import AdSlot from '../components/AdSlot';
import ToolNav from '../components/ToolNav';
import Footer from '../components/Footer';
import SiteMeta from '../components/SiteMeta';
import { getToolSeo } from '../data/toolSeo';
import { useToast } from '../contexts/ToastContext';
import {
  GRID_STYLES,
  CONTEXT_SWATCHES,
  generateGrid,
  subdivideTile,
  isAdjacent,
  mergeTiles,
  loadSettings,
  saveSettings,
  sanitizeSettings,
  preserveCustomizations,
  isLayoutChange,
  fitZoomFor,
  downloadSvg,
  downloadPng,
  downloadJpg,
  readImageAsDataURL,
} from '../services/bentoEngine';

// One slider row: label + range input + number input.
function SliderRow({
  label, value, min, max, step = 1, onChange,
}) {
  function handleChange(next) {
    const num = Number(next);
    if (Number.isNaN(num)) return;
    onChange(Math.min(max, Math.max(min, num)));
  }
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-gray-500 dark:text-gray-400 w-20 shrink-0">
        {label}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        className="flex-1"
        aria-label={label}
      />
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(e) => handleChange(e.target.value)}
        className="w-16 h-8 text-xs text-center rounded-md border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 focus:border-green-500 focus:ring-2 focus:ring-green-500/30 outline-none"
        aria-label={`${label} value`}
      />
    </div>
  );
}

// Collapsible settings section.
function Section({ title, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-gray-200 dark:border-gray-800">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors"
      >
        <span>{title}</span>
        <ChevronDown
          size={16}
          className={`text-gray-400 transition-transform ${open ? '' : '-rotate-90'}`}
        />
      </button>
      {open && <div className="px-4 pb-4 space-y-4">{children}</div>}
    </div>
  );
}

function ExportMenu({ tiles, settings }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, close]);

  async function run(kind) {
    setOpen(false);
    try {
      if (kind === 'png') {
        await downloadPng(tiles, settings);
        toast.success('Bento grid exported as PNG.');
      } else if (kind === 'jpg') {
        await downloadJpg(tiles, settings);
        toast.success('Bento grid exported as JPG.');
      } else {
        downloadSvg(tiles, settings);
        toast.success('Bento grid exported as SVG.');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not export the grid.');
    }
  }

  const itemClass = 'block w-full text-left px-3 py-2 text-xs rounded-lg text-gray-900 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors';
  return (
    <div ref={ref} className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-gray-900 text-white dark:bg-white dark:text-gray-900 hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Download size={14} />
        Export
        <ChevronDown size={12} />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 min-w-[168px] rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-lg p-1 z-[200]">
          <button type="button" onClick={() => run('png')} className={itemClass}>
            Export PNG
          </button>
          <button type="button" onClick={() => run('jpg')} className={itemClass}>
            Export JPG
          </button>
          <button type="button" onClick={() => run('svg')} className={itemClass}>
            Export SVG
          </button>
        </div>
      )}
    </div>
  );
}

function BuilderHeader({ tiles, settings }) {
  return (
    <header className="sticky top-[56px] z-30 h-14 shrink-0 bg-white/95 dark:bg-gray-900/95 backdrop-blur border-b border-gray-200 dark:border-gray-800 flex items-center justify-between px-4 sm:px-6 shadow-sm">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shadow-sm shrink-0">
          <LayoutGrid size={16} aria-hidden />
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-sm font-display font-bold text-gray-900 dark:text-gray-100 truncate leading-tight">
            Bento Grid Builder
          </h1>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
            <Sparkles size={12} className="text-amber-400" />
            Grid Engine
          </span>
        </div>
      </div>
      <ExportMenu tiles={tiles} settings={settings} />
    </header>
  );
}

function SettingsPanel({ settings, onSettingsChange, onRandomize }) {
  function update(patch) {
    onSettingsChange({ ...settings, ...patch });
  }
  return (
    <div className="w-full lg:w-80 bg-white dark:bg-gray-900 border-t lg:border-t-0 lg:border-l border-gray-200 dark:border-gray-800 lg:h-full lg:overflow-y-auto flex flex-col shrink-0">
      <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-800">
        <h2 className="text-base font-bold text-gray-900 dark:text-white font-display">
          Settings
        </h2>
        <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">
          Layout, spacing &amp; export from the header
        </p>
      </div>

      <Section title="Grid style">
        <div className="grid grid-cols-2 gap-1.5">
          {GRID_STYLES.map((style) => (
            <button
              key={style.value}
              type="button"
              onClick={() => update({ style: style.value })}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                settings.style === style.value
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              {style.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Dimensions">
        <SliderRow label="Width" value={settings.width} min={100} max={1200} step={10} onChange={(width) => update({ width })} />
        <SliderRow label="Height" value={settings.height} min={100} max={1200} step={10} onChange={(height) => update({ height })} />
      </Section>

      <Section title="Grid layout">
        <SliderRow label="Columns" value={settings.columns} min={1} max={12} onChange={(columns) => update({ columns })} />
        <SliderRow label="Rows" value={settings.rows} min={1} max={12} onChange={(rows) => update({ rows })} />
        <button
          type="button"
          onClick={onRandomize}
          className="w-full mt-2 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
        >
          <RefreshCw size={14} />
          Randomize grid
        </button>
      </Section>

      <Section title="Spacing & corners">
        <SliderRow label="Gap" value={settings.gap} min={0} max={32} onChange={(gap) => update({ gap })} />
        <SliderRow label="Margins" value={settings.margins} min={0} max={60} onChange={(margins) => update({ margins })} />
        <SliderRow label="Radius" value={settings.radius} min={0} max={32} onChange={(radius) => update({ radius })} />
      </Section>

      <Section title="Advanced">
        <SliderRow label="Complexity" value={settings.complexity} min={0} max={100} onChange={(complexity) => update({ complexity })} />
        <SliderRow label="Horizontal bias" value={settings.horizontalBias} min={0} max={100} onChange={(horizontalBias) => update({ horizontalBias })} />
        <SliderRow label="Max col span" value={settings.maxColSpan} min={1} max={6} onChange={(maxColSpan) => update({ maxColSpan })} />
        <SliderRow label="Max row span" value={settings.maxRowSpan} min={1} max={6} onChange={(maxRowSpan) => update({ maxRowSpan })} />
      </Section>
    </div>
  );
}

function TileContextMenu({
  x, y, tileId, canSubdivide,
  onChangeColor, onAddImage, onSubdivide, onHide, onClose,
}) {
  const ref = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [onClose]);

  const actionClass = 'flex items-center gap-2 w-full px-3 py-2 text-xs text-gray-900 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors';
  return (
    <div
      ref={ref}
      className="absolute z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-lg py-1 min-w-[180px]"
      style={{ left: x, top: y }}
    >
      <div className="px-3 py-2">
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-2">
          Change color
        </p>
        <div className="flex flex-wrap gap-1.5">
          {CONTEXT_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => onChangeColor(tileId, swatch)}
              className="w-5 h-5 rounded-full border border-gray-200 dark:border-gray-700 hover:scale-110 transition-transform"
              style={{ backgroundColor: `hsl(${swatch})` }}
              aria-label={`Color ${swatch}`}
            />
          ))}
        </div>
      </div>
      <div className="h-px bg-gray-200 dark:bg-gray-800 mx-2" />
      <button type="button" onClick={() => onAddImage(tileId)} className={actionClass}>
        <ImagePlus size={14} />
        Add image
      </button>
      {canSubdivide && (
        <button type="button" onClick={() => onSubdivide(tileId)} className={actionClass}>
          <Scissors size={14} />
          Subdivide tile
        </button>
      )}
      <button type="button" onClick={() => onHide(tileId)} className={actionClass}>
        <EyeOff size={14} />
        Hide tile
      </button>
    </div>
  );
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 5;
const MENU_WIDTH = 190;
const MENU_HEIGHT = 250;

function clampZoom(next) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
}

function Board({ tiles, settings, onTilesChange }) {
  const toast = useToast();
  const containerRef = useRef(null);
  const boardRef = useRef(null);
  const spaceRef = useRef(false);
  const panStartRef = useRef({
    x: 0, y: 0, panX: 0, panY: 0,
  });
  // Set once the user zooms manually; while false the board auto-fits
  // the container on load, on resize and on board-size changes.
  const userZoomedRef = useRef(false);
  const pinchRef = useRef(null);
  const touchPanRef = useRef(null);
  const longPressRef = useRef(null);
  const longPressFiredRef = useRef(false);

  const [selectedId, setSelectedId] = useState(null);
  const [menu, setMenu] = useState(null);
  const [drag, setDrag] = useState({
    dragging: false, startTileId: null, hoverTileId: null,
  });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });

  const {
    width, height, columns, rows, gap, margins, radius,
  } = settings;
  // Settings are sanitized on load/change, so cells are >= 8px; the
  // Math.max guards keep a stale/unsanitized object from inverting tiles.
  const cellW = Math.max(0, (width - margins * 2 - gap * (columns - 1)) / columns);
  const cellH = Math.max(0, (height - margins * 2 - gap * (rows - 1)) / rows);
  const hiddenCount = tiles.filter((t) => t.hidden).length;
  const fitZoom = fitZoomFor(containerSize.w, containerSize.h, settings);

  const closeMenu = useCallback(() => setMenu(null), []);

  // Track the board container size so the board can fit inside it.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const update = () => setContainerSize({
      w: el.clientWidth, h: el.clientHeight,
    });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Fit-to-view on load, on resize and when the board size changes —
  // until the user zooms manually (wheel, pinch or the zoom buttons).
  // This is what keeps the board fully visible instead of clipped at
  // the bottom of an overflow-hidden container.
  useEffect(() => {
    if (userZoomedRef.current) return;
    setZoom(fitZoom);
    setPan({ x: 0, y: 0 });
  }, [fitZoom]);

  // Clear a pending long-press timer on unmount.
  useEffect(() => () => {
    if (longPressRef.current) clearTimeout(longPressRef.current);
  }, []);

  function applyZoom(next) {
    userZoomedRef.current = true;
    setZoom(clampZoom(next));
  }

  function resetView() {
    userZoomedRef.current = false;
    setZoom(fitZoom);
    setPan({ x: 0, y: 0 });
  }

  function showHiddenTiles() {
    onTilesChange(tiles.map((t) => ({ ...t, hidden: false })));
  }

  // Wheel zoom, anchored at the cursor (0.2x - 5x). The anchor is
  // computed from the board's own bounding rect — the board is
  // flex-centred inside the container, so anchoring against the
  // container rect (as before) drifted the board down-right on every
  // zoom-out step and pushed it low / off the bottom.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const board = boardRef.current;
      if (!board) return;
      const rect = board.getBoundingClientRect();
      const worldX = (e.clientX - rect.left) / zoom;
      const worldY = (e.clientY - rect.top) / zoom;
      const nextZoom = clampZoom(zoom * (e.deltaY > 0 ? 0.9 : 1.1));
      userZoomedRef.current = true;
      setZoom(nextZoom);
      setPan((curr) => ({
        x: curr.x + (e.clientX - rect.left) - worldX * nextZoom,
        y: curr.y + (e.clientY - rect.top) - worldY * nextZoom,
      }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoom]);

  // Space + drag pans; middle mouse pans too. Ignored inside inputs.
  useEffect(() => {
    const isEditable = (target) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT'
        || tag === 'TEXTAREA'
        || tag === 'SELECT'
        || target.isContentEditable
        || !!target.closest('input, textarea, select, [contenteditable=true]');
    };
    const onKeyDown = (e) => {
      if ((e.code !== 'Space' && e.key !== ' ') || isEditable(e.target)) return;
      e.preventDefault();
      if (!e.repeat) {
        spaceRef.current = true;
        setSpaceHeld(true);
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space' || e.key === ' ') {
        spaceRef.current = false;
        setSpaceHeld(false);
        setPanning(false);
      }
    };
    const onBlur = () => {
      spaceRef.current = false;
      setSpaceHeld(false);
      setPanning(false);
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('keyup', onKeyUp, { capture: true });
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('keyup', onKeyUp, { capture: true });
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    if (!panning) return undefined;
    const end = () => setPanning(false);
    window.addEventListener('mouseup', end);
    return () => window.removeEventListener('mouseup', end);
  }, [panning]);

  function startPan(clientX, clientY) {
    setPanning(true);
    panStartRef.current = {
      x: clientX, y: clientY, panX: pan.x, panY: pan.y,
    };
  }

  function onContainerMouseDown(e) {
    if (e.button === 1 || (e.button === 0 && spaceRef.current)) {
      e.preventDefault();
      startPan(e.clientX, e.clientY);
    }
  }

  function onContainerMouseMove(e) {
    if (!panning) return;
    setPan({
      x: panStartRef.current.panX + (e.clientX - panStartRef.current.x),
      y: panStartRef.current.panY + (e.clientY - panStartRef.current.y),
    });
  }

  function onContainerMouseUp() {
    setPanning(false);
  }

  // Touch: one finger pans from empty board space (touch-action:none on
  // the container stops the page scrolling instead), two fingers pinch
  // to zoom anchored at the pinch midpoint.
  function onTouchStart(e) {
    if (e.touches.length === 2) {
      const [a, b] = [e.touches[0], e.touches[1]];
      pinchRef.current = {
        dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        zoom,
      };
      touchPanRef.current = null;
    } else if (e.touches.length === 1) {
      touchPanRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        panX: pan.x,
        panY: pan.y,
      };
    }
  }

  function onTouchMove(e) {
    if (pinchRef.current && e.touches.length === 2) {
      const [a, b] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (dist <= 0) return;
      const board = boardRef.current;
      if (!board) return;
      const midX = (a.clientX + b.clientX) / 2;
      const midY = (a.clientY + b.clientY) / 2;
      const rect = board.getBoundingClientRect();
      const worldX = (midX - rect.left) / zoom;
      const worldY = (midY - rect.top) / zoom;
      const nextZoom = clampZoom(pinchRef.current.zoom * dist / pinchRef.current.dist);
      userZoomedRef.current = true;
      setZoom(nextZoom);
      setPan((curr) => ({
        x: curr.x + (midX - rect.left) - worldX * nextZoom,
        y: curr.y + (midY - rect.top) - worldY * nextZoom,
      }));
    } else if (touchPanRef.current && e.touches.length === 1) {
      const touch = e.touches[0];
      setPan({
        x: touchPanRef.current.panX + (touch.clientX - touchPanRef.current.x),
        y: touchPanRef.current.panY + (touch.clientY - touchPanRef.current.y),
      });
    }
  }

  function onTouchEnd(e) {
    if (e.touches.length < 2) pinchRef.current = null;
    if (e.touches.length === 0) touchPanRef.current = null;
  }

  function openMenuAt(clientX, clientY, tileId) {
    const board = boardRef.current;
    if (!board) return;
    const rect = board.getBoundingClientRect();
    // Board-local coords, clamped so the ~190x250px menu never runs
    // off the board edge (and out of the overflow-hidden container).
    setMenu({
      x: Math.min(Math.max(0, (clientX - rect.left) / zoom), Math.max(0, width - MENU_WIDTH)),
      y: Math.min(Math.max(0, (clientY - rect.top) / zoom), Math.max(0, height - MENU_HEIGHT)),
      tileId,
    });
  }

  function onTileMouseDown(e, tileId) {
    if (e.button === 0 && spaceRef.current) {
      e.preventDefault();
      e.stopPropagation();
      startPan(e.clientX, e.clientY);
      return;
    }
    if (e.button === 0) {
      setSelectedId(tileId);
      setDrag({ dragging: true, startTileId: tileId, hoverTileId: null });
    }
  }

  // Touch on a tile: tap selects (via click), long-press opens the
  // context menu — the touch equivalent of right-click. The tile stops
  // propagation so a touch that starts on a tile never starts a pan.
  function onTileTouchStart(e, tileId) {
    e.stopPropagation();
    touchPanRef.current = null;
    longPressFiredRef.current = false;
    if (longPressRef.current) clearTimeout(longPressRef.current);
    const touch = e.touches[0];
    longPressRef.current = setTimeout(() => {
      longPressFiredRef.current = true;
      setSelectedId(tileId);
      openMenuAt(touch.clientX, touch.clientY, tileId);
    }, 600);
  }

  function onTileTouchEnd() {
    if (longPressRef.current) clearTimeout(longPressRef.current);
    longPressRef.current = null;
  }

  function onTileMouseEnter(tileId) {
    if (drag.dragging && drag.startTileId && drag.startTileId !== tileId) {
      setDrag((curr) => ({ ...curr, hoverTileId: tileId }));
    }
  }

  function endDrag() {
    if (drag.dragging && drag.startTileId && drag.hoverTileId) {
      const start = tiles.find((t) => t.id === drag.startTileId);
      const hover = tiles.find((t) => t.id === drag.hoverTileId);
      if (start && hover && isAdjacent(start, hover)) {
        onTilesChange(mergeTiles(tiles, start, hover));
        setSelectedId(start.id);
      }
    }
    setDrag({ dragging: false, startTileId: null, hoverTileId: null });
  }

  function onTileContextMenu(e, tileId) {
    e.preventDefault();
    openMenuAt(e.clientX, e.clientY, tileId);
  }

  function onChangeColor(tileId, color) {
    onTilesChange(tiles.map((t) => (t.id === tileId ? { ...t, color } : t)));
    setMenu(null);
  }

  function onHide(tileId) {
    onTilesChange(tiles.map((t) => (t.id === tileId ? { ...t, hidden: true } : t)));
    setMenu(null);
  }

  function onSubdivide(tileId) {
    const tile = tiles.find((t) => t.id === tileId);
    if (!tile) return;
    const parts = subdivideTile(tile);
    onTilesChange([...tiles.filter((t) => t.id !== tileId), ...parts]);
    setMenu(null);
  }

  async function onAddImage(tileId) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await readImageAsDataURL(file);
        onTilesChange(tiles.map((t) => (t.id === tileId
          ? { ...t, imageUrl: dataUrl }
          : t)));
      } catch (err) {
        toast.error(err?.message || 'Could not read the image file.');
      }
    };
    input.click();
    setMenu(null);
  }

  // Dashed preview of the merge box while dragging onto an adjacent tile.
  let mergePreview = null;
  if (drag.dragging && drag.startTileId && drag.hoverTileId) {
    const start = tiles.find((t) => t.id === drag.startTileId);
    const hover = tiles.find((t) => t.id === drag.hoverTileId);
    if (start && hover && isAdjacent(start, hover)) {
      const left = Math.min(start.col, hover.col);
      const top = Math.min(start.row, hover.row);
      const right = Math.max(start.col + start.colSpan, hover.col + hover.colSpan);
      const bottom = Math.max(start.row + start.rowSpan, hover.row + hover.rowSpan);
      mergePreview = {
        x: margins + left * (cellW + gap),
        y: margins + top * (cellH + gap),
        w: (right - left) * cellW + (right - left - 1) * gap,
        h: (bottom - top) * cellH + (bottom - top - 1) * gap,
      };
    }
  }

  const menuTile = menu ? tiles.find((t) => t.id === menu.tileId) : null;
  const cursor = panning ? 'grabbing' : spaceHeld ? 'grab' : undefined;
  const zoomBtnClass = 'px-2 py-0.5 rounded-lg text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-h-[420px] lg:min-h-0 flex items-center justify-center bg-gray-100/60 dark:bg-gray-800/20 overflow-hidden p-4 sm:p-8"
      onMouseDown={onContainerMouseDown}
      onMouseMove={onContainerMouseMove}
      onMouseUp={onContainerMouseUp}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      style={{ cursor, touchAction: 'none' }}
    >
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={showHiddenTiles}
          className="absolute top-4 left-4 z-30 rounded-xl border border-gray-200 dark:border-gray-700 bg-white/90 dark:bg-gray-900/90 backdrop-blur px-3 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 shadow-sm hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          {`Show hidden tiles (${hiddenCount})`}
        </button>
      )}

      <div className="absolute bottom-4 left-4 z-30 flex items-center gap-1 bg-white/90 dark:bg-gray-900/90 backdrop-blur border border-gray-200 dark:border-gray-800 rounded-2xl px-2 py-1.5 text-xs font-medium text-gray-500 dark:text-gray-400 select-none shadow-sm">
        <button type="button" onClick={() => applyZoom(zoom / 1.25)} className={zoomBtnClass} aria-label="Zoom out">
          −
        </button>
        <span className="min-w-[38px] text-center">{`${Math.round(zoom * 100)}%`}</span>
        <button type="button" onClick={() => applyZoom(zoom * 1.25)} className={zoomBtnClass} aria-label="Zoom in">
          +
        </button>
        <span className="w-px h-4 bg-gray-200 dark:bg-gray-700" />
        <button type="button" onClick={resetView} className={zoomBtnClass}>
          Fit
        </button>
        <button type="button" onClick={() => applyZoom(1)} className={zoomBtnClass}>
          100%
        </button>
      </div>
      <div className="absolute bottom-4 right-4 z-30 hidden sm:block bg-white/90 dark:bg-gray-900/90 backdrop-blur border border-gray-200 dark:border-gray-800 rounded-2xl px-3 py-1.5 text-[10px] text-gray-400 dark:text-gray-500 select-none shadow-sm">
        Space + drag to pan · MMB pan · Pinch to zoom · Long-press a tile for options
      </div>

      {/*
        * The wrapper is sized to the SCALED board, so flexbox centres the
        * board as it actually appears at any zoom. (Before, the board
        * itself was the flex item with transformOrigin '0 0': its layout
        * box stayed full-size while the visible board shrank toward its
        * top-left corner, and pan/zoom math anchored against the
        * container instead of the board.) Pan translates the wrapper in
        * screen pixels; the inner board only scales.
        */}
      <div
        className="relative shrink-0"
        style={{
          width: `${width * zoom}px`,
          height: `${height * zoom}px`,
          transform: `translate(${pan.x}px, ${pan.y}px)`,
        }}
      >
        <div
          ref={boardRef}
          className="relative bg-white dark:bg-gray-900 shadow-xl border border-gray-200 dark:border-gray-800 select-none"
          style={{
            width: `${width}px`,
            height: `${height}px`,
            borderRadius: `${radius + 4}px`,
            transform: `scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          onClick={() => { setMenu(null); setSelectedId(null); }}
          onMouseUp={endDrag}
          onMouseLeave={endDrag}
        >
          {tiles.filter((tile) => !tile.hidden).map((tile) => {
            const left = margins + tile.col * (cellW + gap);
            const top = margins + tile.row * (cellH + gap);
            const w = tile.colSpan * cellW + (tile.colSpan - 1) * gap;
            const h = tile.rowSpan * cellH + (tile.rowSpan - 1) * gap;
            const isSelected = selectedId === tile.id;
            const isHoverTarget = drag.hoverTileId === tile.id && drag.dragging;
            return (
              <div
                key={tile.id}
                className={`absolute transition-colors duration-150 cursor-grab active:cursor-grabbing ${isHoverTarget ? 'brightness-110' : 'hover:brightness-95'}`}
                style={{
                  left: `${left}px`,
                  top: `${top}px`,
                  width: `${w}px`,
                  height: `${h}px`,
                  borderRadius: `${radius}px`,
                  backgroundColor: tile.imageUrl ? undefined : `hsl(${tile.color})`,
                  backgroundImage: tile.imageUrl ? `url(${tile.imageUrl})` : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  zIndex: isSelected ? 10 : 1,
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onTileMouseDown(e, tile.id);
                }}
                onMouseEnter={() => onTileMouseEnter(tile.id)}
                onContextMenu={(e) => onTileContextMenu(e, tile.id)}
                onTouchStart={(e) => onTileTouchStart(e, tile.id)}
                onTouchEnd={onTileTouchEnd}
                onClick={(e) => {
                  e.stopPropagation();
                  // A long-press already opened the menu; don't also
                  // treat the tap that ends it as a plain selection.
                  if (longPressFiredRef.current) {
                    longPressFiredRef.current = false;
                    return;
                  }
                  setSelectedId(tile.id);
                }}
              >
                {isSelected && !drag.dragging && (
                  <>
                    <div
                      className="absolute inset-0 border-2 border-amber-500 pointer-events-none"
                      style={{ borderRadius: `${radius}px` }}
                    />
                    {[
                      { top: -4, left: -4 },
                      { top: -4, right: -4 },
                      { bottom: -4, left: -4 },
                      { bottom: -4, right: -4 },
                    ].map((pos, i) => (
                      <div
                        key={i}
                        className="absolute w-2.5 h-2.5 bg-amber-500 border-2 border-white rounded-sm pointer-events-none"
                        style={pos}
                      />
                    ))}
                    {[
                      { top: -4, left: '50%', transform: 'translateX(-50%)' },
                      { bottom: -4, left: '50%', transform: 'translateX(-50%)' },
                      { top: '50%', left: -4, transform: 'translateY(-50%)' },
                      { top: '50%', right: -4, transform: 'translateY(-50%)' },
                    ].map((pos, i) => (
                      <div
                        key={`mid-${i}`}
                        className="absolute w-2.5 h-2.5 bg-amber-500 border-2 border-white rounded-sm pointer-events-none"
                        style={pos}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}

          {mergePreview && (
            <div
              className="absolute border-2 border-dashed border-amber-500 bg-amber-500/10 pointer-events-none z-20 animate-pulse"
              style={{
                left: `${mergePreview.x}px`,
                top: `${mergePreview.y}px`,
                width: `${mergePreview.w}px`,
                height: `${mergePreview.h}px`,
                borderRadius: `${radius}px`,
              }}
            />
          )}

          {menu && menuTile && (
            <TileContextMenu
              x={menu.x}
              y={menu.y}
              tileId={menu.tileId}
              canSubdivide={menuTile.colSpan > 1 || menuTile.rowSpan > 1}
              onChangeColor={onChangeColor}
              onAddImage={onAddImage}
              onSubdivide={onSubdivide}
              onHide={onHide}
              onClose={closeMenu}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function ToolBento() {
  const [settings, setSettings] = useState(() => sanitizeSettings(loadSettings()));
  const [tiles, setTiles] = useState(() => generateGrid(sanitizeSettings(loadSettings())));

  function handleSettingsChange(nextRaw) {
    const next = sanitizeSettings(nextRaw);
    // Geometry-only changes (width, height, gap, margins, radius) keep
    // the current tiles exactly — only a layout change regenerates,
    // and then each new tile inherits the color / image / hidden state
    // of the old tile covering its top-left cell.
    if (isLayoutChange(settings, next)) {
      setTiles((curr) => preserveCustomizations(curr, generateGrid(next)));
    }
    setSettings(next);
    saveSettings(next);
  }

  function handleRandomize() {
    setTiles(generateGrid(settings));
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#0a1a0f] text-gray-900 dark:text-gray-100 transition-colors">
      <SiteMeta {...(getToolSeo('bento') || {})} />
      <ToolNav />
      <Topbar hideSidebarToggle withToolNav onToggleSidebar={() => {}} />

      <main className="flex-1 pt-[56px] lg:pl-[var(--toolnav-w,220px)] flex flex-col">
        <AdSlot slotId="tools-top" />
        <div className="flex-1 flex flex-col min-h-[560px]">
          <BuilderHeader tiles={tiles} settings={settings} />
          <div className="flex flex-1 min-h-0 flex-col lg:flex-row lg:overflow-hidden">
            <Board tiles={tiles} settings={settings} onTilesChange={setTiles} />
            <SettingsPanel
              settings={settings}
              onSettingsChange={handleSettingsChange}
              onRandomize={handleRandomize}
            />
          </div>
        </div>
        <AdSlot slotId="tools-bottom" />
        <Footer />
      </main>
    </div>
  );
}
