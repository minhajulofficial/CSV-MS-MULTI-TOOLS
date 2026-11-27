// Orbit Poster Studio — seeded abstract poster generator (5000 x 5000).
//
// 17th Stock Builder tool. One design model drives the live preview, the
// 5000 px JPG and the EPS export. Everything runs locally in the browser.
//
// No useToolGate here — like LightFlare and every other stock tool, this
// tool is free and ungated (the hub test pins "no gate/credit code").
// No new npm packages, no API routes, no settings/plans touched.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass, Undo2, Redo2, RefreshCw, Download, Type, Palette,
  Settings2, Layers, Clock, Upload, Eye, EyeOff, Lock,
  Unlock, Trash2, Copy, ChevronUp, ChevronDown, Check, Loader2,
  Image as ImageIcon, Wand2,
} from 'lucide-react';
import { Section, Toggle, ColorField, NumberField, RangeField } from './ToolPanel';
import { downloadBlob, downloadText } from './utils';
import {
  S, PALETTES, PALETTE_IDS, REFERENCES, SYSTEMS, SYSTEM_IDS, ROLES,
  ROLE_LABEL, FAMILIES, WEIGHT_NAMES, DEFAULT_TEXT, DEFAULT_PRM,
  ARRANGEMENTS, TYPE_LABEL, fontWeights, nearestWeight, fontFile,
  FONT_TTF_URL, generate, buildEPS, validateEPS, tagJPEGBytes, jpegInfo,
  JPG_EXPORT, renderField, drawScene, worldBox, worldQuad,
  isText, visibleText, designSignature,
  fingerprintFromRGB, simOf, analyzePixels, checkDesign, parseTTF,
  fitOne, applyPalette, recolorEl,
} from './orbitPosterEngine';

const PREVIEW = 800;
const LS = { work: 'ops.work.v1', set: 'ops.set.v1', hist: 'ops.hist.v1', refs: 'ops.refs.v1', pals: 'ops.pals.v1' };

const COLOR_NAMES = {
  halo: ['Rim', 'Highlight'],
  orb: ['Shadow', 'Body', 'Light'],
  orbit: ['Line', 'Moons'],
  tube: ['Tube', 'Glow tint'],
  glass: ['Rim'],
  ring: ['Rim'],
  loop: ['Start', 'Middle', 'Middle 2', 'End'],
  cells: ['Colour 1', 'Colour 2', 'Colour 3', 'Colour 4'],
};

const clone = (o) => JSON.parse(JSON.stringify(o));

// Canvas-2D text metrics over the Google Fonts webfonts. `file` is the
// artifact-style file id (e.g. 'Montserrat-Bold'); the family/weight are
// resolved back from it.
function fileToFont(file) {
  for (const [fam, F] of Object.entries(FAMILIES)) {
    for (const [wt, id] of Object.entries(F.w)) {
      if (id === file) return { fam, weight: Number(wt), label: F.label };
    }
  }
  return { fam: 'montserrat', weight: 400, label: 'Montserrat' };
}

function makeCanvasMeasure() {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const g = c ? c.getContext('2d') : null;
  const fontStr = (file, size) => {
    const { weight, label } = fileToFont(file);
    return `${weight} ${size}px "${label}", sans-serif`;
  };
  return {
    advance(file, ch, size) {
      if (!g) return size * 0.6;
      g.font = fontStr(file, size);
      return g.measureText(ch).width;
    },
    capHeight(file, size) {
      if (!g) return size * 0.7;
      g.font = fontStr(file, size);
      const m = g.measureText('H');
      return m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : size * 0.7;
    },
    hasGlyph(file, ch) {
      if (typeof document === 'undefined' || !document.fonts || !document.fonts.check) return true;
      const { weight, label } = fileToFont(file);
      try {
        return document.fonts.check(`${weight} 16px "${label}"`, ch);
      } catch {
        return true;
      }
    },
  };
}

// Draw one text block to a canvas context (fillText, per-character so the
// letter-spacing matches the advance-width layout exactly).
function drawTextOnCanvas(g, el, L, d, measure) {
  const T = d.type[el.p.role];
  const fam = FAMILIES[T.font] || FAMILIES.montserrat;
  g.font = `${T.weight} ${L.size}px "${fam.label}", sans-serif`;
  g.fillStyle = T.color;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  for (const ln of L.live) {
    let x = ln.x;
    for (const ch of ln.str) {
      g.fillText(ch, x, ln.y);
      x += measure.advance(L.file, ch, L.size) + L.trackPx;
    }
  }
}

function newSeed(used) {
  for (;;) {
    const v = new Uint32Array(1);
    crypto.getRandomValues(v);
    const s = v[0] >>> 0;
    if (s !== 0 && !used.has(s)) return s;
  }
}

function lsGet(key) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

function lsSet(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Best effort — quota failures must never break the tool.
  }
}

export default function OrbitPoster() {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const measureRef = useRef(null);
  if (!measureRef.current) measureRef.current = makeCanvasMeasure();
  const measure = measureRef.current;

  const [design, setDesign] = useState(null);
  const designRef = useRef(null);
  const [, setVersion] = useState(0);
  const [sel, setSel] = useState(null);
  const selRef = useRef(null);
  const [role, setRole] = useState('title');
  const [fontsReady, setFontsReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [checks, setChecks] = useState([]);
  const [hist, setHist] = useState([]);
  const [refs, setRefs] = useState([]);
  const [customPals, setCustomPals] = useState([]);
  const [fname, setFname] = useState('');
  const [outline, setOutline] = useState(true);
  const [seedIn, setSeedIn] = useState('');
  const [applySystem, setApplySystem] = useState('orbitRings');
  const [settings, setSettings] = useState({
    primary: 'ref1', filter: 'mix',
    keep: { palette: false, fonts: false, textLayout: false },
  });

  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const lastKeyRef = useRef({ key: null, at: 0 });
  const usedSeedsRef = useRef(new Set());
  const fpHistRef = useRef([]);
  const sigHistRef = useRef([]);
  const fieldCanvasRef = useRef({ key: null, canvas: null });
  const outlineCacheRef = useRef(new Map());
  const dragRef = useRef(null);
  const hoverRef = useRef(null);
  const regenRafRef = useRef(0);
  const autosaveTRef = useRef(0);
  const checksTRef = useRef(0);

  const flash = useCallback((t) => {
    setMsg(t);
    window.clearTimeout(flash._t);
    flash._t = window.setTimeout(() => setMsg(''), 6000);
  }, []);

  const bump = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);

  const commit = useCallback((mutate, key) => {
    const D = designRef.current;
    if (!D) return;
    if (key) {
      const now = Date.now();
      if (lastKeyRef.current.key !== key || now - lastKeyRef.current.at > 800) {
        undoRef.current.push(JSON.stringify({ D: clone(D), sel: selRef.current }));
        if (undoRef.current.length > 100) undoRef.current.shift();
        redoRef.current = [];
        lastKeyRef.current = { key, at: now };
      }
    } else {
      undoRef.current.push(JSON.stringify({ D: clone(D), sel: selRef.current }));
      if (undoRef.current.length > 100) undoRef.current.shift();
      redoRef.current = [];
      lastKeyRef.current = { key: null, at: 0 };
    }
    mutate(D);
    bump();
  }, [bump]);

  // -- generation ------------------------------------------------------------
  const genOpts = useCallback((extra = {}) => ({
    seed: extra.seed,
    system: extra.system,
    avoidSystem: designRef.current ? designRef.current.system : null,
    primarySystem: (REFERENCES.find((r) => r.id === settings.primary) || REFERENCES[0]).system,
    filter: settings.filter,
    keep: settings.keep,
    custom: [
      ...customPals.map((p) => p),
      ...refs.filter((r) => r.pal).map((r) => r.pal),
    ],
    prm: designRef.current ? designRef.current.prm : { ...DEFAULT_PRM },
    text: designRef.current ? designRef.current.text : { ...DEFAULT_TEXT },
    prev: designRef.current,
    measure,
    ...extra,
  }), [settings, customPals, refs, measure]);

  const fingerprintOf = useCallback((d) => {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const g = c.getContext('2d', { willReadFrequently: true });
    drawScene(g, d, 24 / d.W, {
      fieldRes: 24,
      measure,
      drawText: (gg, el, L, dd) => drawTextOnCanvas(gg, el, L, dd, measure),
    });
    const px = g.getImageData(0, 0, 24, 24).data;
    const rgb = new Float32Array(24 * 24 * 3);
    for (let i = 0, j = 0; i < px.length; i += 4) {
      rgb[j++] = px[i];
      rgb[j++] = px[i + 1];
      rgb[j++] = px[i + 2];
    }
    return fingerprintFromRGB(rgb);
  }, [measure]);

  const remember = useCallback((d, fp) => {
    fpHistRef.current.push(fp || fingerprintOf(d));
    sigHistRef.current.push(designSignature(d));
    usedSeedsRef.current.add(d.seed);
    if (fpHistRef.current.length > 80) {
      fpHistRef.current.shift();
      sigHistRef.current.shift();
    }
  }, [fingerprintOf]);

  const thumbOf = useCallback((d) => {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const g = c.getContext('2d');
    drawScene(g, d, 96 / d.W, {
      fieldRes: 96,
      measure,
      drawText: (gg, el, L, dd) => drawTextOnCanvas(gg, el, L, dd, measure),
    });
    return c.toDataURL('image/jpeg', 0.75);
  }, [measure]);

  const addHistory = useCallback((d) => {
    setHist((h) => {
      const next = [{ seed: d.seed, system: d.system, thumb: thumbOf(d), json: clone(d) }, ...h].slice(0, 24);
      lsSet(LS.hist, next.slice(0, 12));
      return next;
    });
  }, [thumbOf]);

  const setDesignAll = useCallback((d, { record = true } = {}) => {
    designRef.current = d;
    setDesign(d);
    setSel(null);
    selRef.current = null;
    if (record) addHistory(d);
    bump();
  }, [addHistory, bump]);

  const randomDesign = useCallback((sameSystem) => {
    if (!designRef.current && !sameSystem) return;
    const cur = designRef.current;
    let best = null;
    let bestSim = 9;
    for (let i = 0; i < 16; i++) {
      const seed = newSeed(usedSeedsRef.current);
      const nd = generate(genOpts({
        seed,
        system: sameSystem ? cur.system : undefined,
        avoidSystem: sameSystem ? null : cur && cur.system,
      }));
      const sig = designSignature(nd);
      const fp = fingerprintOf(nd);
      let sim = -1;
      for (const f of fpHistRef.current.slice(-40)) sim = Math.max(sim, simOf(fp, f));
      const sigRepeat = !sameSystem && sigHistRef.current.slice(-24).includes(sig);
      if (!sigRepeat && sim < 0.9) {
        best = { nd, fp };
        break;
      }
      if (sim < bestSim) {
        bestSim = sim;
        best = { nd, fp };
      }
    }
    if (!best) return;
    commit(() => {}, null);
    remember(best.nd, best.fp);
    setDesignAll(best.nd);
    flash(sameSystem ? 'New layout, same style.' : `Random design: ${SYSTEMS[best.nd.system].name} · seed ${best.nd.seed}`);
  }, [genOpts, fingerprintOf, remember, setDesignAll, commit, flash]);

  const regenArt = useCallback(() => {
    const cur = designRef.current;
    if (!cur) return;
    const nd = generate(genOpts({
      seed: cur.seed,
      system: cur.system,
      keep: { palette: true, fonts: true, textLayout: true },
    }));
    designRef.current = nd;
    setDesign(nd);
    bump();
  }, [genOpts, bump]);

  const scheduleRegenArt = useCallback(() => {
    cancelAnimationFrame(regenRafRef.current);
    regenRafRef.current = requestAnimationFrame(() => regenArt());
  }, [regenArt]);

  // -- undo / redo ------------------------------------------------------------
  const undo = useCallback(() => {
    if (!undoRef.current.length) return;
    redoRef.current.push(JSON.stringify({ D: clone(designRef.current), sel: selRef.current }));
    const s = JSON.parse(undoRef.current.pop());
    designRef.current = s.D;
    setDesign(s.D);
    setSel(s.sel);
    selRef.current = s.sel;
    bump();
  }, [bump]);

  const redo = useCallback(() => {
    if (!redoRef.current.length) return;
    undoRef.current.push(JSON.stringify({ D: clone(designRef.current), sel: selRef.current }));
    const s = JSON.parse(redoRef.current.pop());
    designRef.current = s.D;
    setDesign(s.D);
    setSel(s.sel);
    selRef.current = s.sel;
    bump();
  }, [bump]);

  const select = useCallback((id) => {
    setSel(id);
    selRef.current = id;
    if (id) {
      const el = designRef.current && designRef.current.elements.find((e) => e.id === id);
      if (el && el.type === 'text') setRole(el.p.role);
    }
    bump();
  }, [bump]);

  // -- effects: fonts, init, draw, checks, autosave --------------------------
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const jobs = [];
      for (const F of Object.values(FAMILIES)) {
        for (const wt of Object.keys(F.w)) {
          try {
            jobs.push(document.fonts.load(`${wt} 32px "${F.label}"`));
          } catch {
            // ignore — a single family failing must not block the tool
          }
        }
      }
      const timeout = new Promise((res) => window.setTimeout(res, 5000));
      await Promise.race([Promise.allSettled(jobs), timeout]);
      if (alive) setFontsReady(true);
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  // Restore settings + work-in-progress, else a fresh design.
  useEffect(() => {
    const savedSet = lsGet(LS.set);
    if (savedSet) setSettings((s) => ({ ...s, ...savedSet, keep: { ...s.keep, ...(savedSet.keep || {}) } }));
    setCustomPals(lsGet(LS.pals) || []);
    setRefs(lsGet(LS.refs) || []);
    setHist(lsGet(LS.hist) || []);
    const saved = lsGet(LS.work);
    let d = null;
    if (saved && saved.v === 1 && saved.elements && SYSTEMS[saved.system]) d = saved;
    if (!d) {
      d = generate({
        seed: newSeed(usedSeedsRef.current),
        primarySystem: 'orbitRings',
        filter: 'mix',
        measure,
      });
    }
    designRef.current = d;
    setDesign(d);
    setApplySystem(d.system);
    usedSeedsRef.current.add(d.seed);
    setVersion((v) => v + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preview draw (runs on every design change).
  useEffect(() => {
    const D = designRef.current;
    const canvas = canvasRef.current;
    if (!D || !canvas || !fontsReady) return;
    canvas.width = PREVIEW;
    canvas.height = PREVIEW;
    const g = canvas.getContext('2d');
    const fld = renderField(D);
    let fieldCanvas = null;
    if (fld) {
      const key = fld.key;
      if (fieldCanvasRef.current.key === key && fieldCanvasRef.current.canvas) {
        fieldCanvas = fieldCanvasRef.current.canvas;
      } else {
        const fc = document.createElement('canvas');
        fc.width = fld.G;
        fc.height = fld.G;
        const fg = fc.getContext('2d');
        fg.putImageData(new ImageData(fld.cells, fld.G, fld.G), 0, 0);
        fieldCanvasRef.current = { key, canvas: fc };
        fieldCanvas = fc;
      }
    }
    drawScene(g, D, PREVIEW / D.W, {
      fieldCanvas,
      measure,
      drawText: (gg, el, L, dd) => drawTextOnCanvas(gg, el, L, dd, measure),
    });
    drawSelectionOverlay(g, D);
  });

  // Live validation checks (debounced).
  useEffect(() => {
    window.clearTimeout(checksTRef.current);
    checksTRef.current = window.setTimeout(() => {
      const D = designRef.current;
      if (!D || !fontsReady) return;
      setChecks(checkDesign(D, {
        measure,
        uniqueCount: usedSeedsRef.current.size,
        backdrop: (box) => backdropPixels(D, box),
      }));
    }, 120);
    return () => window.clearTimeout(checksTRef.current);
  });

  // Autosave (debounced).
  useEffect(() => {
    window.clearTimeout(autosaveTRef.current);
    autosaveTRef.current = window.setTimeout(() => {
      const D = designRef.current;
      if (!D) return;
      lsSet(LS.work, D);
      lsSet(LS.set, settings);
      lsSet(LS.pals, customPals);
    }, 600);
    return () => window.clearTimeout(autosaveTRef.current);
  });

  function backdropPixels(D, box) {
    const N = 250;
    const c = document.createElement('canvas');
    c.width = N;
    c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true });
    drawScene(g, { ...D, elements: D.elements.filter((e) => !isText(e)) }, N / D.W, { fieldRes: 125 });
    const px = g.getImageData(0, 0, N, N).data;
    const k = N / D.W;
    const x0 = Math.max(0, Math.floor(box[0] * k));
    const x1 = Math.min(N - 1, Math.ceil(box[2] * k));
    const y0 = Math.max(0, Math.floor(box[1] * k));
    const y1 = Math.min(N - 1, Math.ceil(box[3] * k));
    const out = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const o = (y * N + x) * 4;
        out.push(`#${[px[o], px[o + 1], px[o + 2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
      }
    }
    return out;
  }

  // -- selection overlay + picking -------------------------------------------
  function designPoint(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / rect.width) * S,
      ((e.clientY - rect.top) / rect.height) * S,
    ];
  }

  function selectionGeom(D, el) {
    const q = worldQuad(el, D, measure);
    const k = PREVIEW / S;
    const pts = q.map((p) => [p[0] * k, p[1] * k]);
    const cx = (pts[0][0] + pts[2][0]) / 2;
    const cy = (pts[0][1] + pts[2][1]) / 2;
    const top = (pts[0][1] + pts[1][1]) / 2;
    return { pts, cx, cy, handle: [cx, top - 28] };
  }

  function drawSelectionOverlay(g, D) {
    const el = D.elements.find((e) => e.id === selRef.current);
    if (el) {
      const { pts, handle } = selectionGeom(D, el);
      g.save();
      g.strokeStyle = el.locked ? '#ffb46b' : '#9b87ff';
      g.lineWidth = 2;
      g.setLineDash([8, 5]);
      g.beginPath();
      pts.forEach((p, i) => (i === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1])));
      g.closePath();
      g.stroke();
      g.setLineDash([]);
      if (!el.locked) {
        for (const p of pts) {
          g.fillStyle = '#ffffff';
          g.strokeStyle = '#333333';
          g.lineWidth = 1.5;
          g.fillRect(p[0] - 6, p[1] - 6, 12, 12);
          g.strokeRect(p[0] - 6, p[1] - 6, 12, 12);
        }
        g.beginPath();
        g.moveTo((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
        g.lineTo(handle[0], handle[1]);
        g.stroke();
        g.beginPath();
        g.arc(handle[0], handle[1], 8, 0, Math.PI * 2);
        g.fillStyle = '#ffffff';
        g.fill();
        g.stroke();
      } else {
        g.fillStyle = '#ffb46b';
        g.font = 'bold 13px sans-serif';
        g.fillText('LOCKED', pts[0][0] + 4, pts[0][1] - 8);
      }
      g.restore();
    }
    const hov = D.elements.find((e) => e.id === hoverRef.current && e.id !== selRef.current);
    if (hov) {
      const { pts } = selectionGeom(D, hov);
      g.save();
      g.strokeStyle = 'rgba(155,135,255,0.7)';
      g.setLineDash([4, 4]);
      g.beginPath();
      pts.forEach((p, i) => (i === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1])));
      g.closePath();
      g.stroke();
      g.restore();
    }
  }

  function pickAt(pt) {
    const D = designRef.current;
    if (!D) return null;
    const [x, y] = pt;
    const els = [...D.elements].reverse();
    for (const el of els) {
      if (el.hidden) continue;
      if (isText(el) && !(D.text[el.p.role] || '').length) continue;
      const b = worldBox(el, D, measure);
      const tol = 40;
      if (x >= b[0] - tol && x <= b[2] + tol && y >= b[1] - tol && y <= b[3] + tol) return el;
    }
    return null;
  }

  function onPointerDown(e) {
    const D = designRef.current;
    if (!D) return;
    const pt = designPoint(e);
    const [x, y] = pt;
    const el = D.elements.find((x2) => x2.id === selRef.current);
    if (el && !el.locked) {
      const { pts, handle } = selectionGeom(D, el);
      const k = PREVIEW / S;
      const hx = handle[0] / k;
      const hy = handle[1] / k;
      if (Math.hypot(x - hx, y - hy) < 90) {
        dragRef.current = { mode: 'rotate', el, moved: false, cx: el.x, cy: el.y, r0: el.r };
        canvasRef.current.setPointerCapture(e.pointerId);
        return;
      }
      for (const p of pts) {
        if (Math.hypot(x - p[0] / k, y - p[1] / k) < 70) {
          dragRef.current = {
            mode: 'resize', el, moved: false,
            s0: el.s, d0: Math.max(1, Math.hypot(x - el.x, y - el.y)),
          };
          canvasRef.current.setPointerCapture(e.pointerId);
          return;
        }
      }
    }
    const hit = pickAt(pt);
    if (hit) {
      select(hit.id);
      if (hit.locked) {
        flash('That element is locked — unlock it to move it.');
        return;
      }
      dragRef.current = { mode: 'move', el: hit, moved: false, sx: x, sy: y, x0: hit.x, y0: hit.y };
      canvasRef.current.setPointerCapture(e.pointerId);
    } else {
      select(null);
    }
  }

  function onPointerMove(e) {
    const D = designRef.current;
    if (!D) return;
    const pt = designPoint(e);
    const [x, y] = pt;
    const drag = dragRef.current;
    if (!drag) {
      const hit = pickAt(pt);
      hoverRef.current = hit ? hit.id : null;
      canvasRef.current.style.cursor = hit ? (hit.locked ? 'not-allowed' : 'move') : 'default';
      bump();
      return;
    }
    if (!drag.moved) {
      commit(() => {}, null);
      drag.moved = true;
    }
    if (drag.mode === 'move') {
      drag.el.x = Math.round(drag.x0 + (x - drag.sx));
      drag.el.y = Math.round(drag.y0 + (y - drag.sy));
    } else if (drag.mode === 'resize') {
      const dist = Math.max(1, Math.hypot(x - drag.el.x, y - drag.el.y));
      drag.el.s = Math.max(0.05, Math.min(6, drag.s0 * (dist / drag.d0)));
    } else if (drag.mode === 'rotate') {
      let ang = (Math.atan2(y - drag.cy, x - drag.cx) * 180) / Math.PI + 90;
      if (e.shiftKey) ang = Math.round(ang / 15) * 15;
      drag.el.r = Math.round(((ang + 540) % 360) - 180);
    }
    bump();
  }

  function onPointerUp() {
    dragRef.current = null;
  }

  function onKeyDown(e) {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      if (!(e.ctrlKey || e.metaKey)) return;
    }
    const D = designRef.current;
    if (!D) return;
    const el = D.elements.find((x) => x.id === selRef.current);
    if (e.key === 'Escape') {
      select(null);
    } else if (e.key === 'r' || e.key === 'R') {
      if (!e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        randomDesign(false);
      }
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && el) {
      e.preventDefault();
      deleteSelected();
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
      e.preventDefault();
      duplicateSelected();
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
      e.preventDefault();
      redo();
    } else if (e.key.startsWith('Arrow') && el && !el.locked) {
      e.preventDefault();
      const step = e.shiftKey ? 100 : 10;
      commit(() => {
        if (e.key === 'ArrowLeft') el.x -= step;
        if (e.key === 'ArrowRight') el.x += step;
        if (e.key === 'ArrowUp') el.y -= step;
        if (e.key === 'ArrowDown') el.y += step;
      }, 'nudge');
    }
  }

  // -- element operations ------------------------------------------------------
  function findSel() {
    const D = designRef.current;
    return D ? D.elements.find((e) => e.id === selRef.current) : null;
  }

  function deleteSelected() {
    const D = designRef.current;
    const el = findSel();
    if (!D || !el) return;
    if (el.locked) {
      flash('Unlock it first — locked elements cannot be deleted.');
      return;
    }
    commit(() => {
      if (isText(el)) {
        el.hidden = true;
        flash('Text block hidden. Show it again with the eye in Layers.');
      } else {
        D.elements = D.elements.filter((e) => e.id !== el.id);
      }
    });
    select(null);
  }

  function duplicateSelected() {
    const D = designRef.current;
    const el = findSel();
    if (!D || !el) return;
    if (isText(el) || el.type === 'marks') {
      flash('Text blocks are unique — edit the text instead.');
      return;
    }
    commit(() => {
      const copy = clone(el);
      copy.id = `e${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
      copy.x += 160;
      copy.y += 160;
      copy.locked = false;
      copy.name = `${el.name || TYPE_LABEL[el.type] || el.type} copy`;
      const i = D.elements.findIndex((e) => e.id === el.id);
      D.elements.splice(i + 1, 0, copy);
    });
    flash('Duplicated.');
  }

  function restack(dir) {
    const D = designRef.current;
    const el = findSel();
    if (!D || !el || isText(el)) return;
    commit(() => {
      const i = D.elements.findIndex((e) => e.id === el.id);
      const j = i + dir;
      if (j < 0 || j >= D.elements.length) return;
      if (isText(D.elements[j])) return;
      [D.elements[i], D.elements[j]] = [D.elements[j], D.elements[i]];
    });
  }

  // -- exports ------------------------------------------------------------------
  const outlineProvider = useCallback(async () => {
    const cache = outlineCacheRef.current;
    return {
      unitsPerEm(file) {
        const f = cache.get(file);
        return f ? f.unitsPerEm : 1000;
      },
      glyph(file, ch) {
        const f = cache.get(file);
        return f ? f.glyph(ch) : null;
      },
      async ensure(d) {
        const files = new Set();
        for (const el of visibleText(d)) {
          const T = d.type[el.p.role];
          files.add(fontFile(T.font, T.weight));
        }
        const missing = [...files].filter((f) => !cache.has(f));
        if (!missing.length) return true;
        let ok = true;
        await Promise.all(missing.map(async (file) => {
          try {
            const url = FONT_TTF_URL[file];
            if (!url) throw new Error(`no TTF source for ${file}`);
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buf = await res.arrayBuffer();
            cache.set(file, parseTTF(buf));
          } catch {
            ok = false;
          }
        }));
        return ok;
      },
    };
  }, []);

  async function doJPG() {
    const D = designRef.current;
    if (!D) return;
    setBusy('Rendering 5000 × 5000 JPG…');
    try {
      const c = document.createElement('canvas');
      c.width = JPG_EXPORT.w;
      c.height = JPG_EXPORT.h;
      const g = c.getContext('2d', { alpha: false, colorSpace: 'srgb' });
      if (!g) throw new Error('This browser could not create a 5000 × 5000 canvas. Try desktop Chrome, Edge or Firefox.');
      drawScene(g, D, 1, {
        measure,
        drawText: (gg, el, L, dd) => drawTextOnCanvas(gg, el, L, dd, measure),
      });
      const raw = await new Promise((res) => c.toBlob(res, 'image/jpeg', JPG_EXPORT.quality));
      c.width = 1;
      c.height = 1;
      if (!raw) throw new Error('The browser could not encode a 5000 × 5000 JPG (out of memory?). Close other tabs and try again.');
      const tagged = tagJPEGBytes(new Uint8Array(await raw.arrayBuffer()));
      const info = jpegInfo(tagged.slice(0, 65536));
      if (!info || info.w !== JPG_EXPORT.w || info.h !== JPG_EXPORT.h) {
        throw new Error(`JPG size check failed (${info ? `${info.w} × ${info.h}` : 'unreadable'}).`);
      }
      if (!info.icc) throw new Error('JPG colour profile was not embedded.');
      const base = (fname.trim() || 'orbit-poster').replace(/[^\w-]+/g, '-');
      downloadBlob(new Blob([tagged], { type: 'image/jpeg' }), `${base}.jpg`);
      flash(`JPG ready: 5000 × 5000 px, quality 100, sRGB profile, 300 ppi, ${(tagged.length / 1048576).toFixed(1)} MB.`);
    } catch (err) {
      flash(`JPG failed: ${err.message || err}`);
    } finally {
      setBusy('');
    }
  }

  async function doEPS() {
    const D = designRef.current;
    if (!D) return;
    setBusy('Building EPS…');
    try {
      const provider = await outlineProvider();
      let useOutlines = outline;
      if (outline) {
        const ok = await provider.ensure(D);
        if (!ok) {
          useOutlines = false;
          flash('Some poster fonts could not be fetched for outlining — exporting live text instead.');
        }
      }
      const { text, notes, fonts } = buildEPS(D, {
        outline: useOutlines,
        title: (fname.trim() || 'orbit-poster'),
        measure,
        outlineProvider: useOutlines ? provider : null,
      });
      const v = validateEPS(text, D.W, D.H);
      if (!v.ok) throw new Error(`EPS check failed: ${v.errs.join('; ')}`);
      const base = (fname.trim() || 'orbit-poster').replace(/[^\w-]+/g, '-');
      downloadText(text, `${base}.eps`, 'application/postscript');
      const textNote = useOutlines ? 'text as outlines' : (fonts.length ? 'live text' : 'no text');
      flash(`EPS ready: 5000 × 5000 pt artboard, ${v.paths} vector paths, ${textNote}, ${(text.length / 1048576).toFixed(1)} MB.${notes.length ? ` Note: ${notes[0]}` : ''}`);
    } catch (err) {
      flash(`EPS failed: ${err.message || err}`);
    } finally {
      setBusy('');
    }
  }

  // -- references ----------------------------------------------------------------
  async function addRefFiles(files) {
    let added = 0;
    for (const file of files) {
      try {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.src = url;
        await img.decode();
        const N = 96;
        const c = document.createElement('canvas');
        c.width = N;
        c.height = N;
        const g = c.getContext('2d', { willReadFrequently: true });
        const s = Math.min(img.width, img.height);
        g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, N, N);
        const px = g.getImageData(0, 0, N, N).data;
        const a = analyzePixels(px, N);
        const t = document.createElement('canvas');
        t.width = 72;
        t.height = 72;
        t.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 72, 72);
        URL.revokeObjectURL(url);
        const id = `cref-${Date.now().toString(36)}${added}`;
        const name = (file.name || 'Reference').replace(/\.[^.]+$/, '').slice(0, 28);
        const ref = {
          id, name,
          thumb: t.toDataURL('image/jpeg', 0.7),
          system: a.system,
          pal: { id: `pal-${id}`, name: `${name} palette`, tone: a.tone, bg: a.bg, c: a.colors },
        };
        setRefs((rs) => {
          const next = [...rs, ref];
          lsSet(LS.refs, next);
          return next;
        });
        setSettings((st) => ({ ...st, primary: id }));
        added++;
      } catch {
        flash(`Could not read ${file.name || 'that image'}.`);
      }
    }
    if (added) flash(`${added} reference${added > 1 ? 's' : ''} added — Random Design now follows it. Try it!`);
  }

  // -- palette actions -------------------------------------------------------------
  function toneOfBg(bg) {
    const [r, g, b] = [bg.slice(1, 3), bg.slice(3, 5), bg.slice(5, 7)].map((x) => parseInt(x, 16) / 255);
    const lin = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    const l = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return l < 0.4 ? 'dark' : 'light';
  }

  function shufflePalette() {
    const D = designRef.current;
    if (!D) return;
    const tone = (PALETTES[D.palId] && PALETTES[D.palId].tone) || toneOfBg(D.bg);
    const pool = PALETTE_IDS.filter((id) => PALETTES[id].tone === tone && id !== D.palId);
    if (!pool.length) return;
    const id = pool[Math.floor(Math.random() * pool.length)];
    commit(() => {
      applyPalette(D, palByIdLocal(id), false);
    });
    flash(`Palette: ${PALETTES[id].name}.`);
  }

  function palByIdLocal(id) {
    if (PALETTES[id]) return { id, ...PALETTES[id], c: PALETTES[id].c.slice() };
    const c = [...customPals, ...refs.filter((r) => r.pal).map((r) => r.pal)].find((p) => p.id === id);
    return c ? { ...c, c: c.c.slice() } : { id: 'ultraviolet', ...PALETTES.ultraviolet, c: PALETTES.ultraviolet.c.slice() };
  }

  function saveCustomPalette() {
    const D = designRef.current;
    if (!D) return;
    const id = `cpal-${Date.now().toString(36)}`;
    const pal = {
      id,
      name: `Custom ${customPals.length + 1}`,
      tone: toneOfBg(D.bg),
      bg: D.bg,
      c: D.pal.c.slice(),
    };
    setCustomPals((ps) => {
      const next = [...ps, pal];
      lsSet(LS.pals, next);
      return next;
    });
    commit(() => {
      D.palId = id;
      D.pal = { ...pal, c: pal.c.slice() };
    });
    flash(`Saved as ${pal.name}.`);
  }

  function applySeedRecall() {
    const v = parseInt(seedIn.replace(/\D/g, ''), 10);
    if (!v || v < 1 || v > 4294967295) {
      flash('Enter a seed between 1 and 4294967295.');
      return;
    }
    commit(() => {}, null);
    const nd = generate(genOpts({ seed: v >>> 0 }));
    remember(nd);
    setDesignAll(nd);
    flash(`Design from seed ${v}: ${SYSTEMS[nd.system].name}.`);
  }

  function applyChosenSystem() {
    const D = designRef.current;
    if (!D) return;
    commit(() => {}, null);
    const nd = generate(genOpts({ seed: newSeed(usedSeedsRef.current), system: applySystem }));
    remember(nd);
    setDesignAll(nd);
    flash(`System: ${SYSTEMS[applySystem].name}.`);
  }

  // -- render ----------------------------------------------------------------------
  const D = design;
  const selEl = D ? D.elements.find((e) => e.id === sel) : null;
  const selType = selEl ? selEl.type : null;
  const activeRole = role;
  const type = D ? D.type[activeRole] : null;
  const textEl = D ? D.elements.find((e) => isText(e) && e.p.role === activeRole) : null;
  const allPals = [
    ...PALETTE_IDS.map((id) => ({ id, ...PALETTES[id] })),
    ...customPals,
    ...refs.filter((r) => r.pal).map((r) => r.pal),
  ];
  const filterOptions = [
    { v: 'mix', label: 'All styles, weighted to the primary reference' },
    { v: 'refs', label: 'Reference styles only' },
    ...SYSTEM_IDS.map((id) => ({ v: id, label: `Only: ${SYSTEMS[id].name}` })),
  ];
  const primaryOptions = [
    ...REFERENCES.map((r) => ({ v: r.id, label: r.label })),
    ...refs.map((r) => ({ v: r.id, label: `${r.name} · ${SYSTEMS[r.system].name}` })),
  ];

  if (!D) {
    return (
      <div className="max-w-[1400px] mx-auto">
        <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 text-center text-sm text-gray-500 dark:text-gray-400">
          {fontsReady ? 'Preparing your first poster…' : 'Loading fonts…'}
        </div>
      </div>
    );
  }

  const btn = 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed';
  const secBtn = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed';

  const updateText = (r, value) => {
    commit((d) => {
      d.text[r] = value;
      const el = d.elements.find((e) => isText(e) && e.p.role === r);
      if (el) fitOne(el, d, measure);
    }, 'text');
  };

  const updateType = (patch) => {
    commit((d) => {
      Object.assign(d.type[activeRole], patch);
      const el = d.elements.find((e) => isText(e) && e.p.role === activeRole);
      if (el && (patch.size !== undefined || patch.track !== undefined)) fitOne(el, d, measure);
    }, 'typo');
  };

  const updateTextEl = (patch) => {
    if (!textEl) return;
    commit((d) => {
      const el = d.elements.find((e) => e.id === textEl.id);
      if (el) Object.assign(el.p, patch);
      if (patch.x !== undefined || patch.y !== undefined || patch.r !== undefined) {
        const t = d.elements.find((e) => e.id === textEl.id);
        if (t) fitOne(t, d, measure);
      }
    }, 'typo');
  };

  const updatePrm = (key, value) => {
    commit((d) => {
      d.prm[key] = value;
    }, 'prm');
    scheduleRegenArt();
  };

  const elName = (el) => {
    if (isText(el)) return ROLE_LABEL[el.p.role];
    return el.name || TYPE_LABEL[el.type] || el.type;
  };

  return (
    <div className="max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-700 text-white shadow-md">
          <Compass size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-gray-800 dark:text-white leading-tight">Orbit Poster Studio</h2>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">Abstract vector generator · 5000 × 5000 · seeded designs, JPG + EPS export</p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button type="button" onClick={undo} disabled={!undoRef.current.length} className={secBtn} title="Undo (Ctrl+Z)">
          <Undo2 size={14} /> Undo
        </button>
        <button type="button" onClick={redo} disabled={!redoRef.current.length} className={secBtn} title="Redo (Ctrl+Y)">
          <Redo2 size={14} /> Redo
        </button>
        <button type="button" onClick={() => randomDesign(true)} disabled={!fontsReady || !!busy} className={secBtn}>
          <RefreshCw size={14} /> New layout, same style
        </button>
        <button
          type="button"
          onClick={() => randomDesign(false)}
          disabled={!fontsReady || !!busy}
          className={`${btn} bg-gradient-to-r from-violet-500 to-purple-700 text-white`}
          title="Random Design (R)"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />} Random Design
        </button>
        <button type="button" onClick={doJPG} disabled={!!busy} className={`${btn} bg-gradient-to-r from-sky-500 to-blue-600 text-white`}>
          <Download size={14} /> Download JPG
        </button>
        <button type="button" onClick={doEPS} disabled={!!busy} className={`${btn} bg-gradient-to-r from-emerald-500 to-green-600 text-white`}>
          <Download size={14} /> Download EPS
        </button>
        {busy && <span className="text-[11px] text-gray-500 dark:text-gray-400">{busy}</span>}
        {msg && !busy && <span className="text-[11px] text-gray-500 dark:text-gray-400">{msg}</span>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        {/* Preview pane */}
        <div className="min-w-0 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 md:p-5 lg:sticky lg:top-[72px]">
          <div className="flex flex-wrap items-center gap-2 mb-3 text-[11px]">
            <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-semibold">5000 × 5000 px</span>
            <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">System <b>{SYSTEMS[D.system].name}</b></span>
            <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">Palette <b>{D.pal.name || D.palId}</b></span>
            <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">Seed <b>{D.seed}</b></span>
          </div>
          <div
            ref={wrapRef}
            tabIndex={0}
            onKeyDown={onKeyDown}
            className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 outline-none focus:ring-2 focus:ring-green-500/30"
          >
            <canvas
              ref={canvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={onPointerUp}
              style={{ width: '100%', height: 'auto', display: 'block', borderRadius: '0.75rem', touchAction: 'none' }}
            />
          </div>
          <p className="mt-2 text-[10px] text-gray-400 dark:text-gray-500">
            Click to select · drag to move · corner squares resize · round handle rotates (Shift snaps 15°) · arrows nudge · Del deletes · Ctrl+D duplicates · R = Random Design
          </p>
          <ul aria-live="polite" className="mt-3 space-y-1">
            {checks.map((c, i) => (
              <li key={i} className={`text-[11px] ${c.ok ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {c.ok ? '✓ ' : '⚠ '}{c.t}
              </li>
            ))}
          </ul>
        </div>

        {/* Settings pane */}
        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-120px)] lg:overflow-y-auto space-y-5">
          <Section icon={Compass} title="Style & references">
            <LabeledSelect
              label="Primary reference"
              value={settings.primary}
              onChange={(v) => setSettings((s) => ({ ...s, primary: v }))}
              options={primaryOptions}
            />
            <LabeledSelect
              label="Random Design draws from"
              value={settings.filter}
              onChange={(v) => setSettings((s) => ({ ...s, filter: v }))}
              options={filterOptions}
            />
            <LabeledSelect
              label="Composition system for this design"
              value={applySystem}
              onChange={setApplySystem}
              options={SYSTEM_IDS.map((id) => ({ v: id, label: SYSTEMS[id].name }))}
            />
            <button type="button" onClick={applyChosenSystem} className={`${secBtn} w-full justify-center`}>
              <Check size={14} /> Apply system
            </button>
            <ol className="space-y-1 text-[11px] text-gray-600 dark:text-gray-300">
              {REFERENCES.map((r, i) => (
                <li key={r.id} className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 flex items-center justify-center text-[10px] font-bold shrink-0">{i + 1}</span>
                  {r.label}
                </li>
              ))}
              {refs.map((r) => (
                <li key={r.id} className="flex items-center gap-2">
                  {r.thumb && <img src={r.thumb} alt={r.name} className="w-6 h-6 rounded object-cover shrink-0" />}
                  <span className="truncate">{r.name} · {SYSTEMS[r.system].name}</span>
                </li>
              ))}
            </ol>
            <label className={`${secBtn} w-full justify-center cursor-pointer`}>
              <Upload size={14} /> Add reference images…
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length) addRefFiles([...e.target.files]);
                  e.target.value = '';
                }}
              />
            </label>
            <p className="text-[10px] text-gray-400 dark:text-gray-500">Reference images are analysed for palette and tone — they are never placed in the artwork.</p>
          </Section>

          <Section icon={Type} title="Text">
            {ROLES.map((r) => (
              <label key={r} className="flex flex-col gap-1">
                <span className="text-xs text-gray-600 dark:text-gray-300">{ROLE_LABEL[r]}</span>
                {r === 'title' || r === 'body' ? (
                  <textarea
                    rows={r === 'title' ? 2 : 2}
                    value={D.text[r]}
                    onChange={(e) => updateText(r, e.target.value)}
                    className="w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500"
                  />
                ) : (
                  <input
                    type="text"
                    value={D.text[r]}
                    onChange={(e) => updateText(r, e.target.value)}
                    className="w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500"
                  />
                )}
              </label>
            ))}
          </Section>

          <Section icon={Type} title="Typography">
            <div className="flex flex-wrap gap-1">
              {ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRole(r);
                    const el = D.elements.find((e) => isText(e) && e.p.role === r);
                    if (el) select(el.id);
                  }}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${role === r ? 'bg-violet-500 text-white border-violet-500' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'}`}
                >
                  {ROLE_LABEL[r]}
                </button>
              ))}
            </div>
            {type && (
              <>
                <LabeledSelect
                  label="Font"
                  value={type.font}
                  onChange={(v) => updateType({ font: v, weight: nearestWeight(v, type.weight) })}
                  options={Object.entries(FAMILIES).map(([id, F]) => ({ v: id, label: F.label }))}
                />
                <LabeledSelect
                  label="Weight"
                  value={String(type.weight)}
                  onChange={(v) => updateType({ weight: Number(v) })}
                  options={fontWeights(type.font).map((w) => ({ v: String(w), label: `${WEIGHT_NAMES[w]} ${w}` }))}
                />
                <RangeField label="Font size" value={textEl ? textEl.p.size : 200} onChange={(v) => updateTextEl({ size: Number(v) })} min={30} max={1600} step={2} />
                <ColorField label="Text colour" value={type.color} onChange={(v) => updateType({ color: v })} />
                <div className="flex gap-1">
                  {['left', 'center', 'right'].map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => updateTextEl({ align: a })}
                      className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border capitalize ${textEl && textEl.p.align === a ? 'bg-violet-500 text-white border-violet-500' : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'}`}
                    >
                      {a === 'center' ? 'Centre' : a}
                    </button>
                  ))}
                </div>
                <RangeField label="Letter spacing" value={type.track} onChange={(v) => updateType({ track: Number(v) })} min={-100} max={800} step={5} />
                <RangeField label="Line spacing %" value={Math.round(type.lead * 100)} onChange={(v) => updateType({ lead: Number(v) / 100 })} min={70} max={200} step={1} />
                <NumberField label="Position X" value={textEl ? textEl.p.x : 0} onChange={(v) => updateTextEl({ x: Number(v) })} min={0} max={5000} step={10} />
                <NumberField label="Position Y" value={textEl ? textEl.p.y : 0} onChange={(v) => updateTextEl({ y: Number(v) })} min={0} max={5000} step={10} />
                <NumberField label="Rotation °" value={textEl ? textEl.r : 0} onChange={(v) => { if (textEl) commit((d) => { const el = d.elements.find((e) => e.id === textEl.id); if (el) el.r = Number(v); }, 'typo'); }} min={-180} max={180} step={1} />
                <RangeField label="Letters per line" value={textEl ? textEl.p.split : 0} onChange={(v) => updateTextEl({ split: Number(v) })} min={0} max={10} step={1} />
                <RangeField label="Wrap width" value={textEl ? textEl.p.maxW : 0} onChange={(v) => updateTextEl({ maxW: Number(v) })} min={0} max={5000} step={50} />
              </>
            )}
          </Section>

          <Section icon={Palette} title="Colour">
            <LabeledSelect
              label="Palette"
              value={D.palId}
              onChange={(v) => commit((d) => { applyPalette(d, palByIdLocal(v), false); })}
              options={allPals.map((p) => ({ v: p.id, label: `${p.name} · ${p.tone}` }))}
            />
            <ColorField label="Background" value={D.bg} onChange={(v) => commit((d) => { d.bg = v; })} />
            {D.pal.c.map((c, i) => (
              <ColorField
                key={i}
                label={`Colour ${i + 1}`}
                value={c}
                onChange={(v) => commit((d) => {
                  d.pal.c[i] = v;
                  for (const el of d.elements) if (!el.locked && !isText(el)) recolorEl(d, el);
                }, 'color')}
              />
            ))}
            <div className="flex gap-2">
              <button type="button" onClick={shufflePalette} className={`${secBtn} flex-1 justify-center`}>Shuffle palette</button>
              <button type="button" onClick={saveCustomPalette} className={`${secBtn} flex-1 justify-center`}>Save as custom</button>
            </div>
            <LabeledSelect
              label="Glow blending"
              value={D.blend}
              onChange={(v) => commit((d) => { d.blend = v; })}
              options={[
                { v: 'normal', label: 'Normal (soft colour mixing)' },
                { v: 'screen', label: 'Screen (luminous, for dark backgrounds)' },
              ]}
            />
            <p className="text-[10px] text-gray-400 dark:text-gray-500">Palette colours recolour every unlocked element. Some systems force Normal or Screen on Random Design.</p>
          </Section>

          <Section icon={Settings2} title="Graphics">
            <RangeField label="Element count" value={D.prm.count} onChange={(v) => updatePrm('count', Number(v))} min={1} max={10} step={1} />
            <RangeField label="Pattern density" value={D.prm.density} onChange={(v) => updatePrm('density', Number(v))} min={1} max={10} step={1} />
            <RangeField label="Line thickness" value={D.prm.lw} onChange={(v) => updatePrm('lw', Number(v))} min={1} max={10} step={1} />
            <RangeField label="Element spacing" value={D.prm.spacing} onChange={(v) => updatePrm('spacing', Number(v))} min={1} max={10} step={1} />
            <RangeField label="Shape size" value={D.prm.shape} onChange={(v) => updatePrm('shape', Number(v))} min={1} max={10} step={1} />
            <RangeField label="Circle size" value={D.prm.circle} onChange={(v) => updatePrm('circle', Number(v))} min={1} max={10} step={1} />
            <RangeField label="Orbit rings" value={D.prm.orbits} onChange={(v) => updatePrm('orbits', Number(v))} min={0} max={6} step={1} />
            <LabeledSelect
              label="Arrangement"
              value={D.prm.arrange}
              onChange={(v) => { commit((d) => { d.prm.arrange = v; }, 'prm'); scheduleRegenArt(); }}
              options={Object.entries(ARRANGEMENTS).map(([v, label]) => ({ v, label }))}
            />
            <LabeledSelect
              label="Gradient detail"
              value={String(D.fieldRes)}
              onChange={(v) => commit((d) => { d.fieldRes = Number(v); })}
              options={[
                { v: '250', label: 'High — 20 px tiles (smoothest)' },
                { v: '125', label: 'Standard — 40 px tiles (lighter EPS)' },
              ]}
            />
            <p className="text-[10px] text-gray-400 dark:text-gray-500">Graphic settings rebuild the artwork from the same seed. Locked elements and your text stay as they are.</p>
          </Section>

          <Section icon={Check} title="Keep when regenerating">
            <Toggle checked={settings.keep.palette} onChange={(v) => setSettings((s) => ({ ...s, keep: { ...s.keep, palette: v } }))} label="Palette and colours" />
            <Toggle checked={settings.keep.fonts} onChange={(v) => setSettings((s) => ({ ...s, keep: { ...s.keep, fonts: v } }))} label="Fonts and text styling" />
            <Toggle checked={settings.keep.textLayout} onChange={(v) => setSettings((s) => ({ ...s, keep: { ...s.keep, textLayout: v } }))} label="Text arrangement (positions and sizes)" />
            <p className="text-[10px] text-gray-400 dark:text-gray-500">Locked elements always stay exactly as they are.</p>
          </Section>

          <Section icon={Layers} title="Selection & layers">
            {!selEl && <p className="text-[11px] text-gray-400 dark:text-gray-500">Click an element on the canvas to edit it here.</p>}
            {selEl && (
              <>
                <p className="text-xs font-bold text-gray-700 dark:text-gray-200">{elName(selEl)}{selEl.locked ? ' · locked' : ''}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => commit((d) => { const el = d.elements.find((e) => e.id === selEl.id); if (el) el.locked = !el.locked; })}
                    className={`${secBtn} flex-1 justify-center`}
                  >
                    {selEl.locked ? <Unlock size={13} /> : <Lock size={13} />} {selEl.locked ? 'Unlock' : 'Lock'}
                  </button>
                  <button
                    type="button"
                    onClick={() => commit((d) => { const el = d.elements.find((e) => e.id === selEl.id); if (el) el.hidden = !el.hidden; })}
                    className={`${secBtn} flex-1 justify-center`}
                  >
                    {selEl.hidden ? <Eye size={13} /> : <EyeOff size={13} />} {selEl.hidden ? 'Show' : 'Hide'}
                  </button>
                </div>
                <NumberField label="X" value={Math.round(selEl.x)} onChange={(v) => commit((d) => { const el = d.elements.find((e) => e.id === selEl.id); if (el) el.x = Number(v); }, 'insp')} min={-1000} max={6000} step={10} />
                <NumberField label="Y" value={Math.round(selEl.y)} onChange={(v) => commit((d) => { const el = d.elements.find((e) => e.id === selEl.id); if (el) el.y = Number(v); }, 'insp')} min={-1000} max={6000} step={10} />
                <RangeField label="Size %" value={Math.round(selEl.s * 100)} onChange={(v) => commit((d) => { const el = d.elements.find((e) => e.id === selEl.id); if (el) el.s = Number(v) / 100; }, 'insp')} min={10} max={400} step={5} />
                <RangeField label="Rotation °" value={Math.round(selEl.r)} onChange={(v) => commit((d) => { const el = d.elements.find((e) => e.id === selEl.id); if (el) el.r = Number(v); }, 'insp')} min={-180} max={180} step={1} />
                {isText(selEl) ? (
                  <ColorField label="Text colour" value={D.type[selEl.p.role].color} onChange={(v) => commit((d) => { d.type[selEl.p.role].color = v; }, 'insp')} />
                ) : (selEl.p.cols || []).map((c, i) => (
                  <ColorField
                    key={i}
                    label={(COLOR_NAMES[selType] && COLOR_NAMES[selType][i]) || `Colour ${i + 1}`}
                    value={c}
                    onChange={(v) => commit((d) => {
                      const el = d.elements.find((e) => e.id === selEl.id);
                      if (el) {
                        el.p.cols[i] = v;
                        if (el.p.slots) el.p.slots[i] = null;
                      }
                    }, 'insp')}
                  />
                ))}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={duplicateSelected} className={secBtn} title="Duplicate (Ctrl+D)"><Copy size={13} /> Duplicate</button>
                  <button type="button" onClick={() => restack(1)} disabled={isText(selEl)} className={secBtn} title="Bring forward"><ChevronUp size={13} /> Forward</button>
                  <button type="button" onClick={() => restack(-1)} disabled={isText(selEl)} className={secBtn} title="Send backward"><ChevronDown size={13} /> Back</button>
                  <button type="button" onClick={deleteSelected} className={`${secBtn} text-red-500`} title="Delete (Del)"><Trash2 size={13} /> Delete</button>
                </div>
              </>
            )}
            <ul className="space-y-1">
              {[...D.elements].reverse().map((el) => (
                <li key={el.id} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11px] ${sel === el.id ? 'border-violet-400 bg-violet-50 dark:bg-violet-900/20' : 'border-gray-100 dark:border-gray-800'}`}>
                  <button type="button" onClick={() => select(el.id)} className="flex-1 text-left truncate text-gray-700 dark:text-gray-200">
                    <span className="font-bold">{elName(el)}</span>
                    {isText(el) && <span className="text-gray-400 dark:text-gray-500"> · {(D.text[el.p.role] || '').slice(0, 14)}</span>}
                    {!isText(el) && <span className="text-gray-400 dark:text-gray-500"> · {TYPE_LABEL[el.type] || el.type}</span>}
                  </button>
                  <button type="button" aria-label={el.hidden ? 'Show' : 'Hide'} onClick={() => commit((d) => { const t = d.elements.find((e) => e.id === el.id); if (t) t.hidden = !t.hidden; })}>
                    {el.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                  <button type="button" aria-label={el.locked ? 'Unlock' : 'Lock'} onClick={() => commit((d) => { const t = d.elements.find((e) => e.id === el.id); if (t) t.locked = !t.locked; })}>
                    {el.locked ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-[10px] text-gray-400 dark:text-gray-500">Text always sits above the artwork. Soft glows form the background gradient, so they sit at the bottom.</p>
          </Section>

          <Section icon={Clock} title="Recent designs">
            {hist.length === 0 && <p className="text-[11px] text-gray-400 dark:text-gray-500">Designs you generate appear here. Click one to bring it back.</p>}
            <div className="flex flex-wrap gap-2">
              {hist.map((h) => (
                <button
                  key={`${h.seed}-${h.system}`}
                  type="button"
                  title={`${SYSTEMS[h.system].name} · seed ${h.seed}`}
                  onClick={() => {
                    commit(() => {}, null);
                    designRef.current = clone(h.json);
                    setDesign(clone(h.json));
                    setSel(null);
                    selRef.current = null;
                    bump();
                    flash(`Design restored (seed ${h.seed}).`);
                  }}
                  className="w-16 h-16 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 hover:border-violet-400"
                >
                  <img src={h.thumb} alt={`${SYSTEMS[h.system].name} seed ${h.seed}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                placeholder="Recall a seed…"
                value={seedIn}
                onChange={(e) => setSeedIn(e.target.value)}
                className="flex-1 min-w-0 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500"
              />
              <button type="button" onClick={applySeedRecall} className={secBtn}>Apply</button>
            </div>
          </Section>

          <Section icon={ImageIcon} title="Export">
            <Toggle checked={outline} onChange={setOutline} label="Convert text to outlines in the EPS" />
            <p className="text-[10px] text-gray-400 dark:text-gray-500">Outlined text stays editable as vector shapes but not as typed text. Off = live, retypeable text (Illustrator needs the same fonts installed). Outlined EPS uses each font&rsquo;s true weight for Montserrat, Poppins and Archivo Black; other families outline at their default weight.</p>
            <label className="flex items-center justify-between gap-2">
              <span className="text-xs text-gray-600 dark:text-gray-300">File name</span>
              <input
                type="text"
                placeholder="orbit-poster"
                value={fname}
                onChange={(e) => setFname(e.target.value)}
                className="w-28 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500"
              />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={doJPG} disabled={!!busy} className={`${btn} flex-1 justify-center bg-gradient-to-r from-sky-500 to-blue-600 text-white`}>
                <Download size={14} /> JPG
              </button>
              <button type="button" onClick={doEPS} disabled={!!busy} className={`${btn} flex-1 justify-center bg-gradient-to-r from-emerald-500 to-green-600 text-white`}>
                <Download size={14} /> EPS
              </button>
            </div>
            <p className="text-[10px] text-gray-400 dark:text-gray-500">JPG: exactly 5000 × 5000 px, quality 100, sRGB profile, 300 ppi. EPS: PostScript Level 2, 5000 × 5000 pt artboard, validated before download.</p>
          </Section>
        </aside>
      </div>
    </div>
  );
}

function LabeledSelect({ label, value, onChange, options }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-xs text-gray-600 dark:text-gray-300">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-44 shrink-0 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-green-500"
      >
        {options.map((o) => (
          <option key={o.v} value={o.v}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
