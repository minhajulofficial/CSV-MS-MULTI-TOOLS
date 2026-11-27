// Background Variation Studio — 18th Stock Builder tool.
//
// A reference-based background editor: pick a reference background (one of
// 9 built-in Christmas presets, or upload your own), analyse it into a
// clean background plate plus separate motif sprites, generate controlled
// variations (default change 10%), edit every motif and the text on a
// canvas, and export stock-ready JPG/PNG/EPS at the exact artboard size.
//
// Adapted from the user's own "Background Variation Studio" artifact (see
// ARTIFACT-SPEC.md in the workspace). Like LightFlare and every other stock
// tool, this tool runs fully in the browser with no sign-in.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Wallpaper, Undo2, Redo2, Wand2, Download, RefreshCw, Loader2,
  Plus, Trash2, Eye, EyeOff, Lock, Unlock, ChevronDown, ChevronUp,
  Upload, Save, RotateCcw, Copy, ArrowLeft, ArrowRight, Sparkles,
  Type, Layers, Palette, Crop, FileDown, Check, X,
} from 'lucide-react';
import {
  analyze, detectPanels, originalDesign, mapping, renderDesign,
  renderFull, sharpen, upscaleFactor, similarity, makeVariation,
  ACTIONS, checkDesign, textLayoutOf, textQuad, instQuad,
  motifOf, PRESETS, paintPreset, analyzePreset,
  RATIOS, RATIO_SIZE, ratioKey, stockInfo, defaultArtboard,
  exportEPS, validateEPS, pngWithSRGB,
} from './bgVarEngine';
import {
  FAMILIES, fontWeights, nearestWeight, fontFile, FONT_TTF_URL,
  parseTTF, tagJPEGBytes, jpegInfo, lum, rgbToHsl, hslToHex, hexToRgb,
} from './orbitPosterEngine';

const clone = (o) => JSON.parse(JSON.stringify(o));
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const LS_SAVED = 'bgvar-saved-designs-v1';

// Canvas measure (same approach as OrbitPoster.jsx's makeCanvasMeasure:
// measure text with the loaded Google Fonts webfonts).
function makeCanvasMeasure() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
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

function fileToFont(file) {
  for (const [fam, spec] of Object.entries(FAMILIES)) {
    for (const [w, f] of Object.entries(spec.w || {})) {
      if (f === file) return { weight: Number(w), label: spec.label, fam };
    }
  }
  return { weight: 400, label: 'Montserrat', fam: 'montserrat' };
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function downloadText(text, name, type) {
  downloadBlob(new Blob([text], { type: type || 'text/plain' }), name);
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

// IndexedDB 'bvs' (same database as the artifact) keeps uploaded originals
// byte-for-byte. Failures degrade to session-only with a notice.
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    try {
      const r = indexedDB.open('bvs', 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('refs', { keyPath: 'id' });
        r.result.createObjectStore('designs', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch {
      res(null);
    }
  });
  return dbp;
}

async function dbPut(store, value) {
  const d = await db();
  if (!d) return false;
  return new Promise((res) => {
    try {
      const tx = d.transaction(store, 'readwrite');
      tx.objectStore(store).put(value);
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
    } catch {
      res(false);
    }
  });
}

async function dbAll(store) {
  const d = await db();
  if (!d) return [];
  return new Promise((res) => {
    try {
      const tx = d.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => res([]);
    } catch {
      res([]);
    }
  });
}

const DEFAULT_TEXT = 'Merry Christmas';

export default function BackgroundVariation() {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const fileRef = useRef(null);
  const measureRef = useRef(null);
  if (!measureRef.current) measureRef.current = makeCanvasMeasure();
  const measure = measureRef.current;

  const [design, setDesign] = useState(null);
  const designRef = useRef(null);
  const [, setVersion] = useState(0);
  const [sel, setSel] = useState(null);
  const selRef = useRef(null);
  const [refs, setRefs] = useState(() => PRESETS.map((p) => ({ id: p.id, name: p.name, builtin: true, preset: true })));
  const analysesRef = useRef({});
  const [hist, setHist] = useState([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [saved, setSaved] = useState(() => lsGet(LS_SAVED) || []);
  const [fontsReady, setFontsReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [strength, setStrength] = useState(10);
  const [fname, setFname] = useState('christmas-background');
  const [sharpenOpt, setSharpenOpt] = useState(true);
  const [transparentOpt, setTransparentOpt] = useState(false);
  const [outlineOpt, setOutlineOpt] = useState(true);
  const [epsHalfOpt, setEpsHalfOpt] = useState(false);
  const [compare, setCompare] = useState(false);
  const [sim, setSim] = useState(null);
  const [checks, setChecks] = useState([]);
  const [openGroups, setOpenGroups] = useState(new Set());
  const [showSaved, setShowSaved] = useState(false);

  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const lastKeyRef = useRef({ key: null, at: 0 });
  const dragRef = useRef(null);
  const simTRef = useRef(0);
  const alphaCacheRef = useRef(new Map());
  const outlineCacheRef = useRef(new Map());
  const seedRef = useRef(1);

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

  const undo = useCallback(() => {
    const s = undoRef.current.pop();
    if (!s) return;
    redoRef.current.push(JSON.stringify({ D: clone(designRef.current), sel: selRef.current }));
    const { D, sel: s2 } = JSON.parse(s);
    designRef.current = D;
    setDesign(D);
    selRef.current = s2;
    setSel(s2);
    bump();
  }, [bump]);

  const redo = useCallback(() => {
    const s = redoRef.current.pop();
    if (!s) return;
    undoRef.current.push(JSON.stringify({ D: clone(designRef.current), sel: selRef.current }));
    const { D, sel: s2 } = JSON.parse(s);
    designRef.current = D;
    setDesign(D);
    selRef.current = s2;
    setSel(s2);
    bump();
  }, [bump]);

  const select = useCallback((s) => {
    selRef.current = s;
    setSel(s);
  }, []);

  // -- analyses ---------------------------------------------------------------
  const ensureAnalysis = useCallback(async (ref) => {
    if (analysesRef.current[ref.id]) return analysesRef.current[ref.id];
    setBusy(`Analysing ${ref.name}…`);
    try {
      let A;
      if (ref.preset) {
        const preset = PRESETS.find((p) => p.id === ref.id);
        ({ analysis: A } = analyzePreset(preset));
      } else {
        let canvas = ref.canvas || null;
        if (!canvas && ref.blob) {
          const bmp = await createImageBitmap(ref.blob);
          canvas = document.createElement('canvas');
          canvas.width = bmp.width;
          canvas.height = bmp.height;
          canvas.getContext('2d').drawImage(bmp, 0, 0);
          ref.canvas = canvas;
        }
        if (!canvas) throw new Error('No pixels for this reference.');
        const id = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
        A = analyze(id, undefined, canvas);
        A.refId = ref.id;
      }
      analysesRef.current[ref.id] = A;
      return A;
    } finally {
      setBusy('');
    }
  }, []);

  const openDesign = useCallback((D, label) => {
    designRef.current = D;
    setDesign(D);
    selRef.current = null;
    setSel(null);
    setHist([{ D: clone(D), label: label || D.label || 'Original', sim: D.sim ?? 1, saved: false }]);
    setHistIdx(0);
    undoRef.current = [];
    redoRef.current = [];
    bump();
  }, [bump]);

  const selectRef = useCallback(async (ref) => {
    const A = await ensureAnalysis(ref);
    if (!A) return;
    openDesign(originalDesign(ref.id, A), 'Original');
    flash(`Reference: ${ref.name} — ${A.motifs.length} motifs in ${A.groups.length} groups.`);
  }, [ensureAnalysis, openDesign, flash]);

  // First paint: analyse the first preset.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        await document.fonts.ready;
        if (live) setFontsReady(true);
      } catch {
        if (live) setFontsReady(true);
      }
    })();
    if (!designRef.current) {
      const ref = PRESETS[0];
      ensureAnalysis({ id: ref.id, name: ref.name, builtin: true, preset: true }).then((A) => {
        if (live && A && !designRef.current) openDesign(originalDesign(ref.id, A), 'Original');
      });
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restore uploaded references from IndexedDB (entries only — pixels are
  // analysed lazily on selection, so a slow restore never blocks first paint).
  useEffect(() => {
    let live = true;
    (async () => {
      const rows = await dbAll('refs');
      if (!live || !rows.length) return;
      const ups = rows
        .filter((r) => r && r.id && r.blob && r.name)
        .map((r) => ({ id: r.id, name: r.name, builtin: false, blob: r.blob }));
      if (ups.length) {
        setRefs((prev) => {
          const ids = new Set(prev.map((p) => p.id));
          return [...prev, ...ups.filter((u) => !ids.has(u.id))];
        });
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  // -- preview painting -------------------------------------------------------
  const paintPreview = useCallback(() => {
    const D = designRef.current;
    const canvas = canvasRef.current;
    if (!D || !canvas) return;
    const A = analysesRef.current[D.ref];
    if (!A) return;
    const wrap = wrapRef.current;
    const maxW = wrap ? Math.min(920, wrap.clientWidth - 2) : 920;
    const scale = Math.min(maxW / D.art.W, 1);
    const w = Math.max(2, Math.round(D.art.W * scale));
    const h = Math.max(2, Math.round(D.art.H * scale));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Checkerboard behind the artboard (shows through transparent PNG art).
    g.fillStyle = '#e5e7eb';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f9fafb';
    const sq = 16;
    for (let y = 0; y < h; y += sq) {
      for (let x = ((y / sq) % 2) * sq; x < w; x += sq * 2) g.fillRect(x, y, sq, sq);
    }
    if (compare) {
      // Show the untouched reference at its own aspect ratio, centred
      // (letterboxed) — the artifact's compare overlay. Stretching it to
      // the artboard (0, 0, w, h) squashed a 3:2 reference into a square
      // preview, so the original never lined up with the design: Compare
      // showed a dense squashed pattern while the design showed a few
      // large motifs with empty space.
      const src = A.srcCanvas || A.plate;
      const s = Math.min(w / src.width, h / src.height);
      const dw = src.width * s, dh = src.height * s;
      g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } else {
      // renderDesign replaces the transform (setTransform), so the DPR
      // factor must be part of the scale: without it, on DPR>1 screens
      // (most phones, HiDPI desktops) the design is painted at 1/DPR size
      // in the top-left of the preview, leaving the rest checkerboard.
      renderDesign(g, D, A, analysesRef.current, (w / D.art.W) * dpr, { measure });
    }
    // Selection overlay.
    const s = selRef.current;
    if (s) {
      const q = selQuad(D, A, s);
      if (q) {
        const pts = q.map((p) => [p[0] * scale, p[1] * scale]);
        g.save();
        g.strokeStyle = '#f2c14e';
        g.lineWidth = 2;
        g.setLineDash([8, 5]);
        g.beginPath();
        pts.forEach((p, i) => (i === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1])));
        g.closePath();
        g.stroke();
        g.setLineDash([]);
        const locked = selLocked(D, s);
        if (!locked) {
          for (const p of pts) {
            g.fillStyle = '#ffffff';
            g.strokeStyle = '#333333';
            g.lineWidth = 1.5;
            g.fillRect(p[0] - 6, p[1] - 6, 12, 12);
            g.strokeRect(p[0] - 6, p[1] - 6, 12, 12);
          }
          const cx = (pts[0][0] + pts[2][0]) / 2;
          const tx = (pts[0][0] + pts[1][0]) / 2;
          const ty = (pts[0][1] + pts[1][1]) / 2;
          g.beginPath();
          g.moveTo(tx, ty);
          g.lineTo(cx, ty - 28);
          g.stroke();
          g.beginPath();
          g.arc(cx, ty - 28, 8, 0, Math.PI * 2);
          g.fillStyle = '#ffffff';
          g.fill();
          g.stroke();
        } else {
          g.fillStyle = '#f2c14e';
          g.font = 'bold 13px sans-serif';
          g.fillText('LOCKED', pts[0][0] + 4, pts[0][1] - 8);
        }
        g.restore();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compare, measure]);

  function selQuad(D, A, s) {
    if (s.kind === 'text') {
      const t = D.texts.find((x) => x.id === s.id);
      return t ? textQuad(t, D, measure) : null;
    }
    const it = D.inst.find((x) => x.id === s.id);
    if (!it) return null;
    const m = motifOf(analysesRef.current, it.src);
    return instQuad(it, D, A, m);
  }

  function selLocked(D, s) {
    if (s.kind === 'text') {
      const t = D.texts.find((x) => x.id === s.id);
      return !!(t && t.locked);
    }
    const it = D.inst.find((x) => x.id === s.id);
    return !!(it && it.locked);
  }

  useEffect(() => {
    paintPreview();
  });

  // Similarity + checks (debounced, like the artifact's updateSim).
  useEffect(() => {
    window.clearTimeout(simTRef.current);
    simTRef.current = window.setTimeout(() => {
      const D = designRef.current;
      if (!D) return;
      const A = analysesRef.current[D.ref];
      if (!A) return;
      try {
        const v = similarity(D, A, analysesRef.current);
        setSim(v);
        D.__sim = v;
        const ref = refs.find((r) => r.id === D.ref);
        setChecks(checkDesign(D, A, ref ? ref.name : D.ref, measure, v));
      } catch {
        // Similarity renders are best-effort; a failure must not break editing.
      }
    }, 150);
    return () => window.clearTimeout(simTRef.current);
  });

  // -- picking + pointer handling ----------------------------------------------
  function designPoint(e) {
    const D = designRef.current;
    const rect = canvasRef.current.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / rect.width) * D.art.W,
      ((e.clientY - rect.top) / rect.height) * D.art.H,
    ];
  }

  function spriteAlpha(m, src) {
    let a = alphaCacheRef.current.get(src);
    if (!a) {
      a = m.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, m.w, m.h).data;
      if (alphaCacheRef.current.size > 300) alphaCacheRef.current.clear();
      alphaCacheRef.current.set(src, a);
    }
    return a;
  }

  function pickAt(pt) {
    const D = designRef.current;
    if (!D) return null;
    const A = analysesRef.current[D.ref];
    if (!A) return null;
    const [x, y] = pt;
    const M = mapping(D, A);
    // Texts first (topmost), then motifs topmost-first.
    for (let i = D.texts.length - 1; i >= 0; i--) {
      const t = D.texts[i];
      if (t.hidden || !t.text) continue;
      const q = textQuad(t, D, measure);
      if (pointInQuad([x, y], q)) return { kind: 'text', id: t.id };
    }
    for (let i = D.inst.length - 1; i >= 0; i--) {
      const it = D.inst[i];
      if (it.hidden) continue;
      const m = motifOf(analysesRef.current, it.src);
      if (!m) continue;
      const q = instQuad(it, D, A, m);
      if (!pointInQuad([x, y], q)) continue;
      // Alpha-aware hit test in the motif's local frame.
      const dx = x - (M.tiles[0][0] + it.x * M.k);
      const dy = y - (M.tiles[0][1] + it.y * M.k);
      const c = Math.cos(-it.r * (Math.PI / 180)), s = Math.sin(-it.r * (Math.PI / 180));
      const lx = (dx * c - dy * s) / (M.k * it.s) + m.w / 2;
      const ly = (dx * s + dy * c) / (M.k * it.s) + m.h / 2;
      const ix = Math.floor(lx), iy = Math.floor(ly);
      if (ix < 0 || iy < 0 || ix >= m.w || iy >= m.h) continue;
      const a = spriteAlpha(m, it.src);
      if (a[(iy * m.w + ix) * 4 + 3] > 60) return { kind: 'inst', id: it.id };
    }
    return null;
  }

  function pointInQuad([x, y], q) {
    let inside = false;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      const [xi, yi] = q[i], [xj, yj] = q[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function onPointerDown(e) {
    const D = designRef.current;
    if (!D || !canvasRef.current) return;
    const pt = designPoint(e);
    const [x, y] = pt;
    const A = analysesRef.current[D.ref];
    const s = selRef.current;
    if (s && A) {
      const q = selQuad(D, A, s);
      const locked = selLocked(D, s);
      if (q && !locked) {
        const scale = canvasRef.current.getBoundingClientRect().width / D.art.W;
        const pts = q.map((p) => [p[0] * scale, p[1] * scale]);
        const cx = (pts[0][0] + pts[2][0]) / 2;
        const ty = (pts[0][1] + pts[1][1]) / 2;
        const hx = cx, hy = ty - 28;
        const rect = canvasRef.current.getBoundingClientRect();
        const mx = e.clientX - rect.left, my = e.clientY - rect.top;
        if (Math.hypot(mx - hx, my - hy) < 14) {
          const ent = selEntity();
          // Rotation centre = quad centre in artboard coords (works for
          // both motifs — reference frame — and text — artboard fractions).
          const ccx = ((pts[0][0] + pts[2][0]) / 2) / scale;
          const ccy = ((pts[0][1] + pts[2][1]) / 2) / scale;
          dragRef.current = { mode: 'rotate', ent, moved: false, cx: ccx, cy: ccy, r0: ent.r || 0 };
          canvasRef.current.setPointerCapture(e.pointerId);
          return;
        }
        for (const p of pts) {
          if (Math.hypot(mx - p[0], my - p[1]) < 12) {
            const ent = selEntity();
            const M = mapping(D, A);
            const ccx = M.tiles[0][0] + ent.x * M.k;
            const ccy = M.tiles[0][1] + ent.y * M.k;
            dragRef.current = {
              mode: 'resize', ent, moved: false,
              s0: ent.s || 1, d0: Math.max(1, Math.hypot(x - ccx, y - ccy)),
            };
            canvasRef.current.setPointerCapture(e.pointerId);
            return;
          }
        }
      }
    }
    const hit = pickAt(pt);
    if (hit) {
      select(hit);
      const ent = hit.kind === 'inst'
        ? D.inst.find((i) => i.id === hit.id)
        : D.texts.find((t) => t.id === hit.id);
      if (ent && ent.locked) {
        flash('That element is locked — unlock it to move it.');
        return;
      }
      if (ent) {
        dragRef.current = { mode: 'move', ent, moved: false, startX: x, startY: y, ox: ent.x, oy: ent.y };
        canvasRef.current.setPointerCapture(e.pointerId);
      }
      return;
    }
    select(null);
  }

  function onPointerMove(e) {
    const D = designRef.current;
    if (!D || !dragRef.current) return;
    const pt = designPoint(e);
    const [x, y] = pt;
    const drag = dragRef.current;
    const A = analysesRef.current[D.ref];
    if (drag.mode === 'move') {
      const k = mapping(D, A).k;
      if (drag.ent && drag.ent.src) {
        const dx = (x - drag.startX) / k, dy = (y - drag.startY) / k;
        if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
        commit((d) => {
          const it = d.inst.find((i) => i.id === drag.ent.id);
          if (it) {
            it.x = drag.ox + dx;
            it.y = drag.oy + dy;
          }
        }, 'move');
      } else if (drag.ent) {
        const dx = (x - drag.startX) / D.art.W, dy = (y - drag.startY) / D.art.H;
        if (Math.abs(dx) + Math.abs(dy) > 0.002) drag.moved = true;
        commit((d) => {
          const t = d.texts.find((t2) => t2.id === drag.ent.id);
          if (t) {
            t.x = drag.ox + dx;
            t.y = drag.oy + dy;
          }
        }, 'move');
      }
    } else if (drag.mode === 'rotate') {
      const ang = (Math.atan2(y - drag.cy, x - drag.cx) * 180) / Math.PI + 90;
      let r = ang;
      if (e.shiftKey) r = Math.round(r / 15) * 15;
      if (Math.abs(r - drag.r0) > 1) drag.moved = true;
      commit((d) => {
        const ent = d.inst.find((i) => i.id === drag.ent.id) || d.texts.find((t) => t.id === drag.ent.id);
        if (ent) ent.r = r;
      }, 'rotate');
    } else if (drag.mode === 'resize') {
      const ent = drag.ent;
      if (!ent || !ent.src) return;
      const M = mapping(D, A);
      const ccx = M.tiles[0][0] + ent.x * M.k;
      const ccy = M.tiles[0][1] + ent.y * M.k;
      const dist = Math.max(1, Math.hypot(x - ccx, y - ccy));
      const ns = Math.max(0.05, drag.s0 * (dist / drag.d0));
      if (Math.abs(ns - drag.s0) > 0.01) drag.moved = true;
      commit((d) => {
        const it = d.inst.find((i) => i.id === ent.id);
        if (it) it.s = ns;
      }, 'resize');
    }
  }

  function onPointerUp() {
    if (dragRef.current && dragRef.current.moved) bump();
    dragRef.current = null;
  }

  function selEntity() {
    const D = designRef.current;
    const s = selRef.current;
    if (!D || !s) return null;
    return s.kind === 'inst' ? D.inst.find((i) => i.id === s.id) : D.texts.find((t) => t.id === s.id);
  }

  function selObj(s = selRef.current) {
    const D = designRef.current;
    if (!D || !s) return null;
    if (s.kind === 'inst') {
      const it = D.inst.find((i) => i.id === s.id);
      return it && !it.hidden ? { kind: 'inst', it } : null;
    }
    const t = D.texts.find((x) => x.id === s.id);
    return t && !t.hidden ? { kind: 'text', t } : null;
  }

  // -- generation ---------------------------------------------------------------
  const newSeed = useCallback(() => {
    const v = new Uint32Array(1);
    crypto.getRandomValues(v);
    seedRef.current = v[0] >>> 0 || 1;
    return seedRef.current;
  }, []);

  const generate = useCallback((action) => {
    const D = designRef.current;
    if (!D) return;
    const A = analysesRef.current[D.ref];
    if (!A) return;
    setBusy('Generating variation…');
    window.setTimeout(() => {
      try {
        const seed = newSeed();
        const others = hist.map((h) => h.D);
        const V = makeVariation(D, action, strength / 100, seed, others, A, analysesRef.current);
        V.label = ACTIONS[action].label;
        const entry = { D: V, label: V.label, sim: V.sim ?? null, saved: false };
        setHist((prev) => [...prev, entry]);
        setHistIdx((i) => i + 1);
        designRef.current = V;
        setDesign(V);
        selRef.current = null;
        setSel(null);
        bump();
        flash(`${V.label} ready — ${V.sim != null ? `${Math.round(V.sim * 100)}% similar to the original` : ''}.`);
      } catch (err) {
        flash(`Variation failed: ${err.message || err}`);
      } finally {
        setBusy('');
      }
    }, 20);
  }, [strength, hist, newSeed, bump, flash]);

  const generate6 = useCallback(() => {
    const D = designRef.current;
    if (!D) return;
    const A = analysesRef.current[D.ref];
    if (!A) return;
    setBusy('Generating 6 variations…');
    window.setTimeout(() => {
      try {
        const entries = [];
        const others = hist.map((h) => h.D);
        for (let i = 0; i < 6; i++) {
          const seed = newSeed();
          const V = makeVariation(D, 'random', strength / 100, seed, [...others, ...entries.map((e) => e.D)], A, analysesRef.current);
          entries.push({ D: V, label: V.label, sim: V.sim ?? null, saved: false });
        }
        setHist((prev) => [...prev, ...entries]);
        setHistIdx((prev) => prev + entries.length);
        const last = entries[entries.length - 1];
        designRef.current = last.D;
        setDesign(last.D);
        selRef.current = null;
        setSel(null);
        bump();
        flash('6 variations ready — pick one from the history strip.');
      } catch (err) {
        flash(`Generate 6 failed: ${err.message || err}`);
      } finally {
        setBusy('');
      }
    }, 20);
  }, [strength, hist, newSeed, bump, flash]);

  const resetOriginal = useCallback(() => {
    const D = designRef.current;
    if (!D) return;
    const A = analysesRef.current[D.ref];
    if (!A) return;
    commit(() => {
      const art = D.art, texts = D.texts;
      const fresh = originalDesign(D.ref, A);
      fresh.art = art;
      fresh.texts = texts;
      designRef.current = fresh;
      setDesign(fresh);
      selRef.current = null;
      setSel(null);
    });
    flash('Back to the original design. Your earlier variations are still in the history.');
  }, [commit, flash]);

  const openHist = useCallback((i) => {
    const entry = hist[i];
    if (!entry) return;
    designRef.current = clone(entry.D);
    setDesign(designRef.current);
    setHistIdx(i);
    selRef.current = null;
    setSel(null);
    bump();
  }, [hist, bump]);

  const stepHist = useCallback((dir) => {
    const i = histIdx + dir;
    if (i >= 0 && i < hist.length) openHist(i);
  }, [histIdx, hist.length, openHist]);

  // -- upload -------------------------------------------------------------------
  const addFiles = useCallback(async (files) => {
    const list = [...files].filter((f) => /^image\/(png|jpe?g|webp)$/i.test(f.type));
    if (!list.length) {
      flash('Choose PNG, JPEG or WebP images.');
      return;
    }
    setBusy('Reading uploads…');
    try {
      const added = [];
      for (const file of list) {
        const bmp = await createImageBitmap(file);
        const c = document.createElement('canvas');
        c.width = bmp.width;
        c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0);
        const id = c.getContext('2d').getImageData(0, 0, c.width, c.height);
        const panels = detectPanels(id);
        const baseName = file.name.replace(/\.[^.]+$/, '');
        if (panels) {
          for (let i = 0; i < panels.length; i++) {
            const p = panels[i];
            const pc = document.createElement('canvas');
            pc.width = p.w;
            pc.height = p.h;
            pc.getContext('2d').drawImage(c, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h);
            const rid = uid('up');
            const blob = await new Promise((res) => pc.toBlob(res, 'image/png'));
            await dbPut('refs', { id: rid, name: `${baseName} · panel ${i + 1}`, blob });
            added.push({ id: rid, name: `${baseName} · panel ${i + 1}`, builtin: false, canvas: pc, blob });
          }
          flash(`Split “${file.name}” into ${panels.length} backgrounds.`);
        } else {
          const rid = uid('up');
          await dbPut('refs', { id: rid, name: baseName, blob: file });
          added.push({ id: rid, name: baseName, builtin: false, canvas: c, blob: file });
        }
      }
      if (added.length) {
        setRefs((prev) => [...prev, ...added]);
        flash(`Added ${added.length} reference${added.length > 1 ? 's' : ''} — pick one to start editing.`);
      }
    } catch (err) {
      flash(`Upload failed: ${err.message || err}`);
    } finally {
      setBusy('');
    }
  }, [flash]);

  // -- selection ops --------------------------------------------------------------
  const opDup = useCallback(() => {
    const o = selObj();
    if (!o) return;
    commit((d) => {
      if (o.kind === 'inst') {
        const c2 = clone(o.it);
        c2.id = uid('m');
        c2.x += 40;
        c2.y += 40;
        c2.locked = false;
        d.inst.splice(d.inst.indexOf(o.it) + 1, 0, c2);
        selRef.current = { kind: 'inst', id: c2.id };
        setSel(selRef.current);
      } else {
        const c2 = clone(o.t);
        c2.id = uid('t');
        c2.x += 0.03;
        c2.y += 0.03;
        c2.locked = false;
        d.texts.push(c2);
        selRef.current = { kind: 'text', id: c2.id };
        setSel(selRef.current);
      }
    });
  }, [commit]);

  const opDel = useCallback(() => {
    const o = selObj();
    if (!o) return;
    const e = o.it || o.t;
    if (e.locked) {
      flash('Unlock it first to delete it.');
      return;
    }
    commit((d) => {
      if (o.kind === 'inst') {
        d.deleted.push(o.it);
        d.inst = d.inst.filter((i) => i !== o.it);
      } else {
        d.deleted.push({ ...o.t, __text: true });
        d.texts = d.texts.filter((t) => t !== o.t);
      }
      selRef.current = null;
      setSel(null);
    });
  }, [commit, flash]);

  const opRestore = useCallback(() => {
    const D = designRef.current;
    if (!D || !D.deleted.length) return;
    commit((d) => {
      const e = d.deleted.pop();
      if (e.__text) {
        delete e.__text;
        d.texts.push(e);
        selRef.current = { kind: 'text', id: e.id };
      } else {
        d.inst.push(e);
        selRef.current = { kind: 'inst', id: e.id };
      }
      setSel(selRef.current);
    });
    flash('Restored.');
  }, [commit, flash]);

  const opLock = useCallback(() => {
    const e = selEntity();
    if (!e) return;
    commit((d) => {
      const ent = d.inst.find((i) => i.id === e.id) || d.texts.find((t) => t.id === e.id);
      if (ent) ent.locked = !ent.locked;
    });
  }, [commit]);

  const opHide = useCallback(() => {
    const e = selEntity();
    if (!e) return;
    commit((d) => {
      const ent = d.inst.find((i) => i.id === e.id) || d.texts.find((t) => t.id === e.id);
      if (ent) ent.hidden = true;
    });
    selRef.current = null;
    setSel(null);
    flash('Hidden. Show it again from Layers.');
  }, [commit, flash]);

  const opOrder = useCallback((dir) => {
    const o = selObj();
    if (!o) return;
    commit((d) => {
      const arr = o.kind === 'inst' ? d.inst : d.texts;
      const e = o.it || o.t;
      const i = arr.indexOf(e), j = i + dir;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
    });
  }, [commit]);

  const nudge = useCallback((dx, dy) => {
    const o = selObj();
    if (!o) return;
    const e = o.it || o.t;
    if (e.locked) return;
    const D = designRef.current;
    const A = analysesRef.current[D.ref];
    commit((d) => {
      if (o.kind === 'inst') {
        const k = mapping(d, A).k;
        const it = d.inst.find((i) => i.id === e.id);
        if (it) {
          it.x += dx / k;
          it.y += dy / k;
        }
      } else {
        const t = d.texts.find((t2) => t2.id === e.id);
        if (t) {
          t.x += dx / d.art.W;
          t.y += dy / d.art.H;
        }
      }
    }, 'nudge');
  }, [commit]);

  const onKeyDown = useCallback((e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
      e.preventDefault();
      redo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      opDup();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      opDel();
    } else if (e.key === 'Escape') {
      select(null);
    } else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const step = e.shiftKey ? 100 : 10;
      nudge(
        e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
        e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0,
      );
    }
  }, [undo, redo, opDup, opDel, select, nudge]);

  // -- text -----------------------------------------------------------------------
  const addText = useCallback(() => {
    const D = designRef.current;
    if (!D) return;
    const A = analysesRef.current[D.ref];
    if (!A) return;
    const color = lum(A.bg) > 0.5 ? '#2b2b2b' : '#ffffff';
    commit((d) => {
      const t = {
        id: uid('t'), text: DEFAULT_TEXT, x: 0.5, y: 0.08,
        size: 0.08, font: 'montserrat', weight: 700, color,
        align: 'center', track: 0, lead: 1.1, op: 1, r: 0,
        hidden: false, locked: false, maxW: 0.9,
      };
      // Centre the box on the artboard (layout is measured from the top-left).
      const L = textLayoutOf(t, d, measure);
      t.x = 0.5 - (L.box[2] - L.box[0]) / 2 / d.art.W;
      d.texts.push(t);
      selRef.current = { kind: 'text', id: t.id };
      setSel(selRef.current);
    });
    flash('Text added — drag it into place, or edit it in the Text panel.');
  }, [commit, measure, flash]);

  const updateText = useCallback((patch) => {
    const o = selObj();
    if (!o || o.kind !== 'text') return;
    commit((d) => {
      const t = d.texts.find((x) => x.id === o.t.id);
      if (t) Object.assign(t, patch);
    }, 'text');
  }, [commit]);

  // -- outline provider (TTF fetch at export, same pattern as OrbitPoster) -------
  const outlineProvider = useCallback(() => {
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
        for (const t of d.texts) {
          if (!t.hidden && t.text) files.add(fontFile(t.font, t.weight));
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

  // -- exports ----------------------------------------------------------------------
  const baseName = useCallback(() => (fname.trim() || 'christmas-background').replace(/[^\w-]+/g, '-'), [fname]);

  const doJPG = useCallback(async () => {
    const D = designRef.current;
    if (!D) { flash('Nothing to export yet — pick a reference first.'); return; }
    const A = analysesRef.current[D.ref];
    if (!A) { flash('The reference is still being analysed — try again in a moment.'); return; }
    const mp = (D.art.W * D.art.H) / 1e6;
    if (mp < 4) {
      flash('This artboard is below 4 MP. Both stock sites need at least 4 MP; enlarge it in Artboard first.');
      return;
    }
    setBusy(`Rendering ${D.art.W} × ${D.art.H} JPG…`);
    try {
      const c = renderFull(D, A, analysesRef.current, null, false, undefined, { measure });
      if (sharpenOpt && upscaleFactor(D, A) > 1.2) sharpen(c, 0.55, Math.min(3, upscaleFactor(D, A) * 0.6));
      const raw = await new Promise((res) => c.toBlob(res, 'image/jpeg', 1.0));
      c.width = c.height = 1;
      if (!raw) throw new Error('The browser could not encode the JPG (out of memory?). Close other tabs or use a smaller artboard.');
      const tagged = tagJPEGBytes(new Uint8Array(await raw.arrayBuffer()));
      const info = jpegInfo(tagged.slice(0, 65536));
      if (!info || info.w !== D.art.W || info.h !== D.art.H) {
        throw new Error(`JPG size check failed (${info ? `${info.w} × ${info.h}` : 'unreadable'}).`);
      }
      if (!info.icc) throw new Error('JPG colour profile was not embedded.');
      downloadBlob(new Blob([tagged], { type: 'image/jpeg' }), `${baseName()}.jpg`);
      flash(`JPG ready: ${D.art.W} × ${D.art.H} px, quality 100, sRGB profile, 300 ppi, ${(tagged.length / 1048576).toFixed(1)} MB.`);
    } catch (err) {
      flash(`JPG failed: ${err.message || err}`);
    } finally {
      setBusy('');
    }
  }, [measure, sharpenOpt, baseName, flash]);

  const doPNG = useCallback(async () => {
    const D = designRef.current;
    if (!D) { flash('Nothing to export yet — pick a reference first.'); return; }
    const A = analysesRef.current[D.ref];
    if (!A) { flash('The reference is still being analysed — try again in a moment.'); return; }
    const mp = (D.art.W * D.art.H) / 1e6;
    if (mp < 4 && !transparentOpt) {
      flash('This artboard is below 4 MP. Both stock sites need at least 4 MP; enlarge it in Artboard first.');
      return;
    }
    setBusy(`Rendering ${D.art.W} × ${D.art.H} PNG…`);
    try {
      const layers = transparentOpt ? { bg: false, motifs: true, text: true, fx: true } : null;
      const c = renderFull(D, A, analysesRef.current, layers, transparentOpt, undefined, { measure });
      if (sharpenOpt && upscaleFactor(D, A) > 1.2) sharpen(c, 0.55, Math.min(3, upscaleFactor(D, A) * 0.6));
      const raw = await new Promise((res) => c.toBlob(res, 'image/png'));
      c.width = c.height = 1;
      if (!raw) throw new Error('The browser could not encode the PNG (out of memory?). Close other tabs or use a smaller artboard.');
      const u = new Uint8Array(await raw.arrayBuffer());
      const w = ((((u[16] << 24) | (u[17] << 16) | (u[18] << 8) | u[19]) >>> 0));
      const h = ((((u[20] << 24) | (u[21] << 16) | (u[22] << 8) | u[23]) >>> 0));
      if (w !== D.art.W || h !== D.art.H) throw new Error('PNG size check failed.');
      downloadBlob(new Blob([pngWithSRGB(u)], { type: 'image/png' }), `${baseName()}.png`);
      flash(`PNG ready: ${D.art.W} × ${D.art.H} px, lossless, sRGB${transparentOpt ? ', transparent background' : ''}.`);
    } catch (err) {
      flash(`PNG failed: ${err.message || err}`);
    } finally {
      setBusy('');
    }
  }, [measure, sharpenOpt, transparentOpt, baseName, flash]);

  const doEPS = useCallback(async () => {
    const D = designRef.current;
    if (!D) { flash('Nothing to export yet — pick a reference first.'); return; }
    const A = analysesRef.current[D.ref];
    if (!A) { flash('The reference is still being analysed — try again in a moment.'); return; }
    setBusy('Building EPS…');
    try {
      const provider = outlineProvider();
      let useOutlines = outlineOpt;
      if (outlineOpt) {
        const ok = await provider.ensure(D);
        if (!ok) {
          useOutlines = false;
          flash('Some fonts could not be fetched for outlining — exporting live text instead.');
        }
      }
      const { text, notes, vecBg, rasterBg } = await exportEPS(D, A, analysesRef.current, {
        outline: useOutlines, half: epsHalfOpt, title: baseName(),
        measure, outlineProvider: useOutlines ? provider : null,
      });
      const v = validateEPS(text, D.art.W, D.art.H);
      if (!v.ok) throw new Error(`EPS check failed: ${v.errs.join('; ')}`);
      downloadText(text, `${baseName()}.eps`, 'application/postscript');
      const textNote = useOutlines ? 'text as outlines' : (D.texts.some((t) => !t.hidden && t.text) ? 'live text' : 'no text');
      flash(`EPS ready: ${D.art.W} × ${D.art.H} pt artboard, vector background ${vecBg ? 'yes' : 'no'}, embedded raster ${rasterBg ? '(with background)' : '(motifs only)'}, ${textNote}, ${(text.length / 1048576).toFixed(1)} MB.${notes.length ? ` Note: ${notes[0]}` : ''}`);
    } catch (err) {
      flash(`EPS failed: ${err.message || err}`);
    } finally {
      setBusy('');
    }
  }, [outlineOpt, epsHalfOpt, baseName, measure, outlineProvider, flash]);

  // -- save ---------------------------------------------------------------------------
  const saveDesign = useCallback(() => {
    const D = designRef.current;
    if (!D) return;
    const c = document.createElement('canvas');
    const w = 240;
    c.width = w;
    c.height = Math.round(w * D.art.H / D.art.W);
    const g = c.getContext('2d');
    const A = analysesRef.current[D.ref];
    if (A) renderDesign(g, D, A, analysesRef.current, w / D.art.W, { measure });
    const entry = { id: uid('sv'), name: `${D.label || 'Design'} · ${new Date().toLocaleDateString()}`, thumb: c.toDataURL('image/jpeg', 0.8), D: clone(D) };
    const next = [entry, ...saved].slice(0, 24);
    setSaved(next);
    lsSet(LS_SAVED, next);
    setHist((prev) => prev.map((h, i) => (i === histIdx ? { ...h, saved: true } : h)));
    flash('Design saved — find it under Saved designs.');
  }, [saved, histIdx, measure, flash]);

  const loadSaved = useCallback(async (entry) => {
    const D = clone(entry.D);
    const ref = refs.find((r) => r.id === D.ref);
    if (!ref) {
      flash('That saved design’s reference is no longer available.');
      return;
    }
    const A = await ensureAnalysis(ref);
    if (!A) return;
    openDesign(D, D.label || 'Saved design');
    flash(`Loaded saved design “${entry.name}”.`);
  }, [refs, ensureAnalysis, openDesign, flash]);

  const deleteSaved = useCallback((id) => {
    const next = saved.filter((s) => s.id !== id);
    setSaved(next);
    lsSet(LS_SAVED, next);
  }, [saved]);

  // -- derived ------------------------------------------------------------
  const D = design;
  const A = D ? analysesRef.current[D.ref] : null;
  const selObjNow = selObj(sel);
  const selText = selObjNow && selObjNow.kind === 'text' ? selObjNow.t : null;
  const selInst = selObjNow && selObjNow.kind === 'inst' ? selObjNow.it : null;
  const artInfo = D && A ? stockInfo(D.art.W, D.art.H) : null;

  const btn = 'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed';
  const secBtn = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed';
  const panelCls = 'rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4';
  const labelCls = 'block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5';
  const inputCls = 'w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-sm text-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-green-500/30';
  const rangeCls = 'w-full accent-green-500';

  const updateBg = (patch) => commit((d) => Object.assign(d.bg, patch), 'bg');
  const updateGrad = (patch) => commit((d) => Object.assign(d.grad, patch), 'grad');
  const updateFx = (key, patch) => commit((d) => Object.assign(d.fx[key], patch), 'fx');
  const updateArt = (patch) => commit((d) => Object.assign(d.art, patch), 'art');

  if (!D) {
    return (
      <div className="max-w-[1400px] mx-auto">
        <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 text-center text-sm text-gray-500 dark:text-gray-400">
          {fontsReady ? 'Preparing your first background…' : 'Loading fonts…'}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-yellow-600 text-white shadow-md">
          <Wallpaper size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-gray-800 dark:text-white leading-tight">Background Variation Studio</h2>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">Reference-based background editor · variations, motifs, text · JPG + PNG + EPS export</p>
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
        <button type="button" onClick={resetOriginal} disabled={!!busy} className={secBtn} title="Back to the original design">
          <RotateCcw size={14} /> Reset to Original
        </button>
        <button type="button" onClick={() => stepHist(-1)} disabled={histIdx <= 0} className={secBtn} title="Previous design">
          <ArrowLeft size={14} /> Previous
        </button>
        <button type="button" onClick={() => stepHist(1)} disabled={histIdx >= hist.length - 1} className={secBtn} title="Next design">
          Next <ArrowRight size={14} />
        </button>
        <button type="button" onClick={saveDesign} disabled={!!busy} className={secBtn} title="Save this design">
          <Save size={14} /> Save Design
        </button>
        <button
          type="button"
          onClick={() => generate('variation')}
          disabled={!fontsReady || !!busy}
          className={`${btn} bg-gradient-to-r from-amber-400 to-yellow-600 text-white`}
          title="Generate a variation"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />} Generate Variation
        </button>
        <button type="button" onClick={doJPG} disabled={!!busy} className={`${btn} bg-gradient-to-r from-sky-500 to-blue-600 text-white`}>
          <Download size={14} /> JPG
        </button>
        <button type="button" onClick={doPNG} disabled={!!busy} className={`${btn} bg-gradient-to-r from-violet-500 to-purple-600 text-white`}>
          <Download size={14} /> PNG
        </button>
        <button type="button" onClick={doEPS} disabled={!!busy} className={`${btn} bg-gradient-to-r from-emerald-500 to-green-600 text-white`}>
          <Download size={14} /> EPS
        </button>
        {busy && <span className="text-[11px] text-gray-500 dark:text-gray-400">{busy}</span>}
        {msg && !busy && <span className="text-[11px] text-gray-500 dark:text-gray-400">{msg}</span>}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[240px_minmax(0,1fr)_360px] gap-5 items-start">
        {/* Reference library */}
        <div className={`${panelCls} xl:sticky xl:top-[72px]`}>
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">References</h3>
          <div className="grid grid-cols-3 xl:grid-cols-1 gap-2">
            {refs.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => selectRef(r)}
                disabled={!!busy}
                aria-pressed={D.ref === r.id}
                className={`rounded-xl overflow-hidden border text-left transition-colors ${
                  D.ref === r.id
                    ? 'border-amber-400 ring-2 ring-amber-400/40'
                    : 'border-gray-200 dark:border-gray-700 hover:border-amber-300'
                }`}
                title={r.name}
              >
                <PresetThumb preset={r.preset ? PRESETS.find((p) => p.id === r.id) : null} canvas={r.canvas || null} name={r.name} />
                <span className="block px-2 py-1.5 text-[11px] font-semibold text-gray-700 dark:text-gray-300 leading-tight">{r.name}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => fileRef.current && fileRef.current.click()}
            disabled={!!busy}
            className={`${secBtn} w-full justify-center mt-3`}
          >
            <Upload size={14} /> Upload references
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length) addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-2 leading-relaxed">
            Uploads stay on your device (IndexedDB). Multi-background sheets are split into one preset each.
          </p>
        </div>

        {/* Canvas + history + checks */}
        <div className="min-w-0">
          <div className={`${panelCls} xl:sticky xl:top-[72px]`}>
            <div className="flex flex-wrap items-center gap-2 mb-3 text-[11px]">
              <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-semibold">
                {D.art.W} × {D.art.H} px
              </span>
              <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                Reference <b>{(refs.find((r) => r.id === D.ref) || {}).name || D.ref}</b>
              </span>
              <span className="px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                Similarity <b>{sim == null ? '…' : `${Math.round(sim * 100)}%`}</b>
              </span>
              <button
                type="button"
                onClick={() => setCompare((v) => !v)}
                className={`px-2 py-1 rounded-full font-semibold ${compare ? 'bg-amber-400 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'}`}
                title="Compare with the untouched original"
              >
                Compare
              </button>
            </div>
            <div
              ref={wrapRef}
              tabIndex={0}
              onKeyDown={onKeyDown}
              className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 outline-none focus:ring-2 focus:ring-green-500/30 flex justify-center"
            >
              <canvas
                ref={canvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerLeave={onPointerUp}
                className="block max-w-full touch-none select-none"
              />
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-2">
              Click a motif or text to select it — drag to move, corner squares resize, round handle rotates (Shift snaps 15°), arrows nudge, Del deletes, Ctrl+D duplicates.
            </p>

            {/* Selected element inspector */}
            {selObjNow && (
              <div className="mt-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-bold text-gray-800 dark:text-gray-100">
                    {selInst ? `Motif · ${A && A.groups.find((g) => g.id === selInst.g) ? A.groups.find((g) => g.id === selInst.g).name : 'motif'}` : `Text · “${selText.text}”`}
                  </span>
                  <span className="flex-1" />
                  <button type="button" onClick={opDup} className={secBtn} title="Duplicate (Ctrl+D)"><Copy size={13} /></button>
                  <button type="button" onClick={opLock} className={secBtn} title="Lock / unlock">
                    {selObjNow && (selInst ? selInst.locked : selText.locked) ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                  <button type="button" onClick={opHide} className={secBtn} title="Hide"><EyeOff size={13} /></button>
                  <button type="button" onClick={() => { opOrder(-1); }} className={secBtn} title="Send backward"><ChevronDown size={13} /></button>
                  <button type="button" onClick={() => { opOrder(1); }} className={secBtn} title="Bring forward"><ChevronUp size={13} /></button>
                  <button type="button" onClick={opDel} className={secBtn} title="Delete (Del)"><Trash2 size={13} /></button>
                </div>
                {selInst && (
                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <label className={labelCls}>Opacity {Math.round(selInst.op * 100)}%
                      <input type="range" min={5} max={100} value={Math.round(selInst.op * 100)} className={rangeCls}
                        onChange={(e) => commit((d) => { const it = d.inst.find((i) => i.id === selInst.id); if (it) it.op = +e.target.value / 100; }, 'insp')} />
                    </label>
                    <label className={labelCls}>Scale {Math.round(selInst.s * 100)}%
                      <input type="range" min={10} max={300} value={Math.round(selInst.s * 100)} className={rangeCls}
                        onChange={(e) => commit((d) => { const it = d.inst.find((i) => i.id === selInst.id); if (it) it.s = +e.target.value / 100; }, 'insp')} />
                    </label>
                    <label className={labelCls}>Rotation {Math.round(selInst.r)}°
                      <input type="range" min={-180} max={180} value={Math.round(selInst.r)} className={rangeCls}
                        onChange={(e) => commit((d) => { const it = d.inst.find((i) => i.id === selInst.id); if (it) it.r = +e.target.value; }, 'insp')} />
                    </label>
                    <label className={labelCls}>Hue shift {selInst.tint ? selInst.tint.h || 0 : 0}°
                      <input type="range" min={-180} max={180} value={selInst.tint ? selInst.tint.h || 0 : 0} className={rangeCls}
                        onChange={(e) => commit((d) => { const it = d.inst.find((i) => i.id === selInst.id); if (it) it.tint = { ...(it.tint || {}), h: +e.target.value }; }, 'insp')} />
                    </label>
                    <label className="flex items-center gap-2 text-gray-700 dark:text-gray-300 font-semibold">
                      <input type="checkbox" checked={selInst.flip < 0} className="accent-green-500"
                        onChange={(e) => commit((d) => { const it = d.inst.find((i) => i.id === selInst.id); if (it) it.flip = e.target.checked ? -1 : 1; })} />
                      Flip horizontally
                    </label>
                    <button type="button" onClick={opRestore} disabled={!D.deleted.length} className={secBtn}>Restore deleted</button>
                  </div>
                )}
                {selText && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className={labelCls}>Text
                      <input type="text" value={selText.text} className={inputCls}
                        onChange={(e) => updateText({ text: e.target.value })} />
                    </label>
                    <label className={labelCls}>Size {Math.round(selText.size * 100)}%
                      <input type="range" min={1} max={40} value={Math.round(selText.size * 100)} className={rangeCls}
                        onChange={(e) => updateText({ size: +e.target.value / 100 })} />
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* History strip */}
            <div className="mt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">History</h3>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {hist.map((h, i) => (
                  <button
                    key={`${h.label}-${i}`}
                    type="button"
                    onClick={() => openHist(i)}
                    className={`shrink-0 w-[120px] rounded-xl overflow-hidden border text-left ${
                      i === histIdx ? 'border-amber-400 ring-2 ring-amber-400/40' : 'border-gray-200 dark:border-gray-700 hover:border-amber-300'
                    }`}
                    title={`${h.label}${h.sim != null ? ` — ${Math.round(h.sim * 100)}% similar` : ''}`}
                  >
                    <DesignThumb design={h.D} analyses={analysesRef.current} measure={measure} />
                    <span className="block px-2 py-1 text-[10px] font-semibold text-gray-700 dark:text-gray-300 leading-tight">
                      {h.saved ? '★ ' : ''}{h.label}{h.sim != null ? ` · ${Math.round(h.sim * 100)}%` : ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Validation checks */}
            <div className="mt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Checks</h3>
              <ul className="text-[11px] text-gray-600 dark:text-gray-300 space-y-1">
                {checks.map((c, i) => (
                  <li key={i} className={c.ok ? '' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                    {c.ok ? <Check size={12} className="inline mr-1 text-green-500" /> : <X size={12} className="inline mr-1" />}
                    {c.t}
                  </li>
                ))}
              </ul>
            </div>

            {/* Saved designs */}
            <div className="mt-4">
              <button type="button" onClick={() => setShowSaved((v) => !v)} className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Saved designs ({saved.length}) {showSaved ? '▾' : '▸'}
              </button>
              {showSaved && (
                <div className="flex gap-2 overflow-x-auto pb-1 mt-2">
                  {saved.length === 0 && <span className="text-[11px] text-gray-500 dark:text-gray-400">No saved designs yet.</span>}
                  {saved.map((s) => (
                    <div key={s.id} className="shrink-0 w-[120px] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700">
                      <button type="button" onClick={() => loadSaved(s)} title={`Load “${s.name}”`}>
                        <img src={s.thumb} alt={s.name} className="w-full block" />
                      </button>
                      <span className="flex items-center px-2 py-1">
                        <span className="flex-1 text-[10px] font-semibold text-gray-700 dark:text-gray-300 leading-tight truncate">{s.name}</span>
                        <button type="button" onClick={() => deleteSaved(s.id)} title="Delete saved design" className="text-gray-400 hover:text-red-500">
                          <Trash2 size={12} />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Panels */}
        <div className="space-y-4 xl:sticky xl:top-[72px]">
          {/* Variation */}
          <section className={panelCls}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1.5">
              <Sparkles size={13} /> Variation
            </h3>
            <label className={labelCls}>Change amount — {strength}% <span className="normal-case font-normal">({strength}% keeps about {100 - strength}% of the reference)</span>
              <input type="range" min={2} max={30} value={strength} className={rangeCls} onChange={(e) => setStrength(+e.target.value)} />
            </label>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {Object.entries(ACTIONS).map(([key, a]) => (
                <button key={key} type="button" onClick={() => generate(key)} disabled={!!busy} className={secBtn}>
                  {a.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={generate6} disabled={!!busy} className={`${secBtn} w-full justify-center mt-2`}>
              <RefreshCw size={14} /> Generate 6 variations
            </button>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-2 leading-relaxed">
              Every variation starts from the original, so the reference never drifts.
            </p>
          </section>

          {/* Colour & gradient */}
          <section className={panelCls}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1.5">
              <Palette size={13} /> Colour &amp; gradient
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <label className={labelCls}>Background colour
                <span className="flex items-center gap-2">
                  <input type="color" value={D.bg.color} className="h-9 w-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 cursor-pointer"
                    onChange={(e) => updateBg({ color: e.target.value })} />
                  <span className="text-xs font-mono text-gray-600 dark:text-gray-300">{D.bg.color}</span>
                </span>
              </label>
              <label className={labelCls}>Background style
                <select value={D.bg.mode} className={inputCls} onChange={(e) => updateBg({ mode: e.target.value })}>
                  <option value="plate">Original texture</option>
                  <option value="flat">Clean colour (vector in EPS)</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <label className={labelCls}>Gradient
                <select value={D.grad.type} className={inputCls} onChange={(e) => updateGrad({ type: e.target.value })}>
                  <option value="none">None</option>
                  <option value="linear">Linear</option>
                  <option value="radial">Radial</option>
                </select>
              </label>
              <label className={labelCls}>Gradient amount {Math.round(D.grad.amount * 100)}%
                <input type="range" min={5} max={100} value={Math.round(D.grad.amount * 100)} className={rangeCls}
                  onChange={(e) => updateGrad({ amount: +e.target.value / 100 })} />
              </label>
              <label className={labelCls}>Gradient start
                <input type="color" value={D.grad.c1} className="h-9 w-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 cursor-pointer"
                  onChange={(e) => updateGrad({ c1: e.target.value })} />
              </label>
              <label className={labelCls}>Gradient end
                <input type="color" value={D.grad.c2} className="h-9 w-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 cursor-pointer"
                  onChange={(e) => updateGrad({ c2: e.target.value })} />
              </label>
            </div>
            {A && A.groups.length > 0 && (
              <div className="mt-3">
                <span className={labelCls}>Motif colours</span>
                <div className="space-y-1.5">
                  {A.groups.slice(0, 8).map((g) => (
                    <div key={g.id} className="flex items-center gap-2">
                      <span className="flex-1 text-[11px] text-gray-700 dark:text-gray-300 truncate" title={g.name}>
                        {g.name} <span className="text-gray-400">({g.members.length})</span>
                      </span>
                      <input type="color" value={tintHex(g.rgb, D.tints[g.id])} className="h-7 w-9 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 cursor-pointer"
                        onChange={(e) => commit((d) => { d.tints[g.id] = tintFor(g.rgb, e.target.value); }, 'tint')} />
                      <button type="button" className="text-[11px] text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                        onClick={() => commit((d) => { delete d.tints[g.id]; }, 'tint')}>Reset</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-3 space-y-2 text-[11px] text-gray-700 dark:text-gray-300">
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={D.fx.glow.on} className="accent-green-500"
                  onChange={(e) => updateFx('glow', { on: e.target.checked, groups: e.target.checked && !D.fx.glow.groups.length && A ? A.groups.filter((g) => rgbToHsl(...g.rgb)[2] > 0.6).map((g) => g.id).slice(0, 3) : D.fx.glow.groups })} />
                Glow on light motifs
              </label>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={D.fx.light.on} className="accent-green-500"
                  onChange={(e) => updateFx('light', { on: e.target.checked })} />
                Soft light
              </label>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={D.fx.vignette.on} className="accent-green-500"
                  onChange={(e) => updateFx('vignette', { on: e.target.checked })} />
                Vignette
              </label>
            </div>
          </section>

          {/* Artboard */}
          <section className={panelCls}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1.5">
              <Crop size={13} /> Artboard
            </h3>
            <label className={labelCls}>Size preset
              <select value={ratioKey(D, A)} className={inputCls}
                onChange={(e) => {
                  const k = e.target.value;
                  if (k === 'ref') {
                    const d = defaultArtboard(A.W, A.H);
                    updateArt({ W: d.W, H: d.H });
                  } else if (RATIO_SIZE[k]) {
                    updateArt({ W: RATIO_SIZE[k][0], H: RATIO_SIZE[k][1] });
                  }
                }}>
                {Object.entries(RATIOS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <label className={labelCls}>Width (px)
                <input type="number" min={500} max={30000} value={D.art.W} className={inputCls}
                  onChange={(e) => { const v = Math.max(500, Math.min(30000, +e.target.value || 500)); updateArt({ W: v }); }} />
              </label>
              <label className={labelCls}>Height (px)
                <input type="number" min={500} max={30000} value={D.art.H} className={inputCls}
                  onChange={(e) => { const v = Math.max(500, Math.min(30000, +e.target.value || 500)); updateArt({ H: v }); }} />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <label className={labelCls}>Fill by
                <select value={D.art.fit} className={inputCls} onChange={(e) => updateArt({ fit: e.target.value })}>
                  <option value="cover">Scaling the design (crop edges)</option>
                  <option value="repeat">Repeating the pattern</option>
                </select>
              </label>
              {D.art.fit === 'repeat' && (
                <label className={labelCls}>Pattern scale {Math.round(D.art.tile * 100)}%
                  <input type="range" min={25} max={200} value={Math.round(D.art.tile * 100)} className={rangeCls}
                    onChange={(e) => updateArt({ tile: +e.target.value / 100 })} />
                </label>
              )}
            </div>
            {artInfo && (
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-2 leading-relaxed">
                {artInfo.text} Reference detail is enlarged {(A ? Math.max(D.art.W / A.W, D.art.H / A.H) : 1).toFixed(1)}× to fill this size.
              </p>
            )}
          </section>

          {/* Text */}
          <section className={panelCls}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1.5">
              <Type size={13} /> Typography
            </h3>
            <button type="button" onClick={addText} className={`${secBtn} w-full justify-center`}>
              <Plus size={14} /> Add text
            </button>
            {D.texts.length > 0 && (
              <div className="mt-3 space-y-2">
                {D.texts.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => select({ kind: 'text', id: t.id })}
                    className={`w-full text-left px-2.5 py-2 rounded-lg border text-[12px] font-semibold ${
                      selText && selText.id === t.id
                        ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/20 text-gray-800 dark:text-gray-100'
                        : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-amber-300'
                    }`}
                  >
                    “{t.text || '(empty)'}” {t.hidden ? '(hidden)' : ''}
                  </button>
                ))}
              </div>
            )}
            {selText && (
              <div className="mt-3 space-y-3">
                <label className={labelCls}>Font
                  <select value={selText.font} className={inputCls}
                    onChange={(e) => updateText({ font: e.target.value, weight: nearestWeight(e.target.value, selText.weight) })}>
                    {Object.entries(FAMILIES).map(([id, f]) => <option key={id} value={id}>{f.label}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className={labelCls}>Weight
                    <select value={selText.weight} className={inputCls} onChange={(e) => updateText({ weight: +e.target.value })}>
                      {fontWeights(selText.font).map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </label>
                  <label className={labelCls}>Colour
                    <input type="color" value={selText.color} className="h-9 w-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 cursor-pointer"
                      onChange={(e) => updateText({ color: e.target.value })} />
                  </label>
                  <label className={labelCls}>Letter spacing {selText.track}
                    <input type="range" min={-80} max={600} value={selText.track} className={rangeCls}
                      onChange={(e) => updateText({ track: +e.target.value })} />
                  </label>
                  <label className={labelCls}>Line spacing {Math.round(selText.lead * 100)}%
                    <input type="range" min={70} max={200} value={Math.round(selText.lead * 100)} className={rangeCls}
                      onChange={(e) => updateText({ lead: +e.target.value / 100 })} />
                  </label>
                  <label className={labelCls}>Opacity {Math.round(selText.op * 100)}%
                    <input type="range" min={5} max={100} value={Math.round(selText.op * 100)} className={rangeCls}
                      onChange={(e) => updateText({ op: +e.target.value / 100 })} />
                  </label>
                  <label className={labelCls}>Alignment
                    <select value={selText.align} className={inputCls} onChange={(e) => updateText({ align: e.target.value })}>
                      <option value="left">Left</option>
                      <option value="center">Centre</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  Text is set exactly as typed and exports as vector outlines or live text.
                </p>
              </div>
            )}
          </section>

          {/* Layers */}
          <section className={panelCls}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1.5">
              <Layers size={13} /> Layers
            </h3>
            <div className="space-y-1 text-[12px]">
              {D.texts.map((t) => (
                <LayerRow key={t.id} label={`Text · “${t.text.slice(0, 18) || '(empty)'}”`} hidden={t.hidden} locked={t.locked}
                  active={selText && selText.id === t.id}
                  onSelect={() => select({ kind: 'text', id: t.id })}
                  onToggleHide={() => commit((d) => { const x = d.texts.find((y) => y.id === t.id); if (x) x.hidden = !x.hidden; })}
                  onToggleLock={() => commit((d) => { const x = d.texts.find((y) => y.id === t.id); if (x) x.locked = !x.locked; })} />
              ))}
              {['vignette', 'light', 'glow'].map((k) => (
                <LayerRow key={k} label={`FX · ${k === 'vignette' ? 'Vignette' : k === 'light' ? 'Soft light' : 'Glow'}`}
                  hidden={!D.fx[k].on} locked={false}
                  onToggleHide={() => commit((d) => { d.fx[k].on = !d.fx[k].on; }, 'fx')} />
              ))}
              {A && A.groups.map((g) => (
                <div key={g.id}>
                  <LayerRow label={`${g.name} (${g.members.length})`} swatch={g.hex}
                    hidden={D.inst.filter((i) => i.g === g.id).every((i) => i.hidden)}
                    locked={D.inst.filter((i) => i.g === g.id).every((i) => i.locked)}
                    open={openGroups.has(g.id)}
                    onToggleOpen={() => setOpenGroups((prev) => { const n = new Set(prev); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; })}
                    onToggleHide={() => commit((d) => {
                      const vis = d.inst.some((i) => i.g === g.id && !i.hidden);
                      d.inst.forEach((i) => { if (i.g === g.id) i.hidden = vis; });
                    })}
                    onToggleLock={() => commit((d) => {
                      const locked = d.inst.some((i) => i.g === g.id && !i.locked);
                      d.inst.forEach((i) => { if (i.g === g.id) i.locked = locked; });
                    })} />
                  {openGroups.has(g.id) && D.inst.filter((i) => i.g === g.id).map((it) => (
                    <div key={it.id} className="pl-5">
                      <LayerRow label={`Motif ${it.id}`} hidden={it.hidden} locked={it.locked}
                        active={selInst && selInst.id === it.id}
                        onSelect={() => select({ kind: 'inst', id: it.id })}
                        onToggleHide={() => commit((d) => { const x = d.inst.find((y) => y.id === it.id); if (x) x.hidden = !x.hidden; })}
                        onToggleLock={() => commit((d) => { const x = d.inst.find((y) => y.id === it.id); if (x) x.locked = !x.locked; })} />
                    </div>
                  ))}
                </div>
              ))}
              <LayerRow label="Gradient overlay" hidden={!D.grad.show || D.grad.type === 'none'} locked={false}
                onToggleHide={() => commit((d) => { d.grad.show = !d.grad.show; }, 'grad')} />
              <LayerRow label="Background" hidden={!D.bg.show} locked={false}
                onToggleHide={() => commit((d) => { d.bg.show = !d.bg.show; }, 'bg')} />
            </div>
          </section>

          {/* Export */}
          <section className={panelCls}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-1.5">
              <FileDown size={13} /> Export
            </h3>
            <label className={labelCls}>File name
              <input type="text" value={fname} className={inputCls} onChange={(e) => setFname(e.target.value)} />
            </label>
            <div className="mt-3 space-y-2 text-[11px] text-gray-700 dark:text-gray-300">
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={sharpenOpt} className="accent-green-500" onChange={(e) => setSharpenOpt(e.target.checked)} />
                Sharpen upscaled detail
              </label>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={transparentOpt} className="accent-green-500" onChange={(e) => setTransparentOpt(e.target.checked)} />
                PNG transparent background (motifs only)
              </label>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={outlineOpt} className="accent-green-500" onChange={(e) => setOutlineOpt(e.target.checked)} />
                EPS: convert text to outlines
              </label>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={epsHalfOpt} className="accent-green-500" onChange={(e) => setEpsHalfOpt(e.target.checked)} />
                EPS: half-size embedded image
              </label>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-3 leading-relaxed">
              JPG: exact artboard size, quality 100, sRGB, 300 ppi. PNG: lossless, sRGB. EPS: vector background, gradient and text — the illustrated motifs are an embedded raster image, because the references are raster artwork. Adobe Stock and Shutterstock reject vector files that contain raster images, so upload these designs as JPG illustrations. Use the EPS for your own Illustrator work.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

// -- small components ---------------------------------------------------------
function PresetThumb({ preset, canvas, name }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext('2d');
    if (preset) {
      const src = paintPreset(preset, undefined, 1, 240, 160);
      g.drawImage(src, 0, 0, 240, 160);
    } else if (canvas) {
      g.drawImage(canvas, 0, 0, 240, 160);
    }
  }, [preset, canvas]);
  return <canvas ref={ref} width={240} height={160} className="w-full block aspect-[3/2] object-cover" aria-label={name} />;
}

function DesignThumb({ design, analyses, measure }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !design) return;
    const g = c.getContext('2d');
    const A = analyses ? analyses[design.ref] : null;
    if (A) {
      try {
        renderDesign(g, design, A, analyses, c.width / design.art.W, { measure });
        return;
      } catch {
        // Fall through to the flat swatch.
      }
    }
    g.fillStyle = design.bg.color;
    g.fillRect(0, 0, c.width, c.height);
  }, [design, analyses, measure]);
  return <canvas ref={ref} width={120} height={80} className="w-full block aspect-[3/2]" aria-label={design.label || 'Design'} />;
}

function LayerRow({ label, hidden, locked, active, swatch, open, onSelect, onToggleHide, onToggleLock, onToggleOpen }) {
  return (
    <div className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg ${active ? 'bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700' : 'border border-transparent hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
      {swatch && <span className="w-3 h-3 rounded-full shrink-0 border border-gray-300 dark:border-gray-600" style={{ background: swatch }} />}
      <button type="button" onClick={onSelect || onToggleOpen} className="flex-1 text-left truncate font-semibold text-gray-700 dark:text-gray-300" title={label}>
        {label}
      </button>
      {onToggleOpen && (
        <button type="button" onClick={onToggleOpen} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200" title={open ? 'Collapse' : 'Expand'}>
          {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      )}
      {onToggleHide && (
        <button type="button" onClick={onToggleHide} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200" title={hidden ? 'Show' : 'Hide'}>
          {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
      )}
      {onToggleLock && (
        <button type="button" onClick={onToggleLock} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200" title={locked ? 'Unlock' : 'Lock'}>
          {locked ? <Lock size={13} /> : <Unlock size={13} />}
        </button>
      )}
    </div>
  );
}

// Tint helpers (artifact ports): group colour after a tint, and the HSL
// shift that turns a group's colour into a chosen target colour.
function tintHex(rgb, t) {
  const [h, s, l] = rgbToHsl(...rgb);
  return hslToHex(h + (t ? t.h || 0 : 0) / 360, Math.max(0, Math.min(1, s * (t && t.s != null ? t.s : 1))), Math.max(0, Math.min(1, l + (t ? t.l || 0 : 0))));
}

function tintFor(rgb, target) {
  const a = rgbToHsl(...rgb);
  const b = rgbToHsl(...hexToRgb(target));
  let dh = (b[0] - a[0]) * 360;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  return {
    h: Math.round(dh),
    s: a[1] > 0.02 ? +(b[1] / a[1]).toFixed(2) : 1,
    l: +(b[2] - a[2]).toFixed(2),
  };
}
