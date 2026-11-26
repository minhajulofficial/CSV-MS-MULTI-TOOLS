/* eslint-disable */

// vectorRecorder.js
//
// A 2D-canvas-compatible recorder that captures drawing calls and serialises
// them into TRUE vector documents:
//   · SVG (image/svg+xml)     — full fidelity (paths, gradients, text, shadow)
//   · EPS (Encapsulated PostScript)
//   · AI  (Illustrator-compatible PDF)
//
// A tool's existing draw() pipeline is replayed against a recorder instead of
// a real <canvas>, so the identical geometry that renders the preview is
// emitted as resolution-independent vector paths. No embedded raster for
// vector output.
//
// Raster-only primitives (drawImage / putImageData / createImageData) have no
// vector equivalent, so they are no-ops here; the vector branches of the tools
// do not rely on them (grain / noise is cosmetic and skipped for vector).

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const SVG_NS = "http://www.w3.org/2000/svg";

// Minimal Path2D with a subset of the DOM API. Path strings (the "d" syntax)
// are parsed into the same internal segment list the recorder uses, so tools
// can pass a Path2D to fill()/stroke()/clip() exactly like on a real canvas.
export class VectorPath2D {
  constructor(pathOrData) {
    this.segs = [];
    if (typeof pathOrData === "string") this.segs = pathStringToSegs(pathOrData);
    else if (pathOrData instanceof VectorPath2D) this.segs = pathOrData.segs.slice();
    this._pt = this.segs.length ? this.segs[this.segs.length - 1].slice(1) : null;
  }
  moveTo(x, y) { this.segs.push(["M", x, y]); this._pt = [x, y]; }
  lineTo(x, y) { this.segs.push(["L", x, y]); this._pt = [x, y]; }
  quadraticCurveTo(cx, cy, x, y) { this.segs.push(["Q", cx, cy, x, y]); this._pt = [x, y]; }
  bezierCurveTo(c1x, c1y, c2x, c2y, x, y) { this.segs.push(["C", c1x, c1y, c2x, c2y, x, y]); this._pt = [x, y]; }
  closePath() { this.closed = true; }
  rect(x, y, w, h) {
    this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath();
  }
  arc(x, y, r, a0, a1) {
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      if (i === 0) this.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else this.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  }
}

function pathStringToSegs(d) {
  const segs = [];
  const cmds = d.replace(/([MmLlHhVvCcSsQqTtAaZz])/g, "|$1").split("|").filter(Boolean);
  let cur = [0, 0];
  let subStart = [0, 0];
  const push = (op, xs) => {
    // Keep every coordinate: the old code pushed only xs[0]/xs[1], so
    // bezier/quadratic segments lost their control points and end points
    // (serialised as 0s downstream). cur tracks the segment END point so a
    // following relative command is resolved against the right point.
    segs.push([op, ...xs]);
    cur = [xs[xs.length - 2], xs[xs.length - 1]];
    if (op === "M") subStart = [xs[xs.length - 2], xs[xs.length - 1]];
  };
  for (const chunk of cmds) {
    const cmd = chunk[0];
    const args = (chunk.slice(1).match(/-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) || []).map(Number);
    const rel = cmd === cmd.toLowerCase() && cmd !== "z";
    let i = 0;
    while (i < args.length) {
      const C = rel ? cmd.toUpperCase() : cmd;
      const R = (j) => (rel ? args[i + j] + (j % 2 === 0 ? cur[0] : cur[1]) : args[i + j]);
      if (C === "M") { push("M", [R(0), R(1)]); i += 2; }
      else if (C === "L") { push("L", [R(0), R(1)]); i += 2; }
      else if (C === "H") { push("L", [rel ? cur[0] + args[i] : args[i], cur[1]]); i += 1; }
      else if (C === "V") { push("L", [cur[0], rel ? cur[1] + args[i] : args[i]]); i += 1; }
      else if (C === "C") { push("C", [R(0), R(1), R(2), R(3), R(4), R(5)]); i += 6; }
      else if (C === "S") {
        const prev = segs[segs.length - 1];
        const cp = prev && prev[0] === "C" ? [prev[4], prev[5]] : cur;
        const p1 = [2 * cur[0] - cp[0], 2 * cur[1] - cp[1]];
        push("C", [p1[0], p1[1], R(0), R(1), R(2), R(3)]); i += 4;
      }
      else if (C === "Q") { push("Q", [R(0), R(1), R(2), R(3)]); i += 4; }
      else if (C === "T") {
        const prev = segs[segs.length - 1];
        const cp = prev && prev[0] === "Q" ? [prev[2], prev[3]] : cur;
        const p1 = [2 * cur[0] - cp[0], 2 * cur[1] - cp[1]];
        push("Q", [p1[0], p1[1], R(0), R(1)]); i += 2;
      }
      else if (C === "A") {
        const rx = args[i], ry = args[i + 1];
        const rot = (args[i + 2] * Math.PI) / 180;
        const ex = R(5), ey = R(6);
        const steps = 24;
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          push("L", [cur[0] + (ex - cur[0]) * t, cur[1] + (ey - cur[1]) * t]);
        }
        i += 7;
      }
      else if (C === "Z") { segs.push(["Z"]); cur = subStart; i = args.length; }
    }
  }
  return segs;
}
const FMT = (n) => {
  if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 1000) / 1000;
  return String(r);
};
const fmt2 = (x, y) => `${FMT(x)} ${FMT(y)}`;

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

export function parseColor(input) {
  if (input == null) return { r: 0, g: 0, b: 0, a: 0 };
  if (typeof input !== "string") input = String(input);
  const s = input.trim();
  if (s === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  if (s[0] === "#") {
    let hex = s.slice(1);
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    if (hex.length === 8) hex = hex.slice(0, 6);
    if (hex.length !== 6) return { r: 0, g: 0, b: 0, a: 0 };
    const n = parseInt(hex, 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 };
  }
  let m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,\/]\s*([\d.]+))?\s*\)$/i);
  if (m) {
    return {
      r: clamp01(+m[1] / 255),
      g: clamp01(+m[2] / 255),
      b: clamp01(+m[3] / 255),
      a: clamp01(m[4] === undefined ? 1 : +m[4]),
    };
  }
  m = s.match(/^hsla?\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%(?:\s*[,\/]\s*([\d.]+))?\s*\)$/i);
  if (m) {
    const h = ((+m[1]) % 360 + 360) % 360;
    const sp = clamp01(+m[2] / 100);
    const lp = clamp01(+m[3] / 100);
    const a = clamp01(m[4] === undefined ? 1 : +m[4]);
    const c = (1 - Math.abs(2 * lp - 1)) * sp;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const mm = lp - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: clamp01(r + mm), g: clamp01(g + mm), b: clamp01(b + mm), a };
  }
  return null;
}

export function rgbaStr(c, aMul = 1) {
  if (!c) return "rgba(0,0,0,0)";
  const a = clamp01(c.a * aMul);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a.toFixed(3)})`;
}

export function rgbStr(c) {
  if (!c) return "#000000";
  return `#${[c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;
}

// ---------------------------------------------------------------------------
// Matrices (column-major, matches canvas 2D spec)
// ---------------------------------------------------------------------------

const matI = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
function matMul(m1, m2) {
  return {
    a: m1.a * m2.a + m1.c * m2.b,
    b: m1.b * m2.a + m1.d * m2.b,
    c: m1.a * m2.c + m1.c * m2.d,
    d: m1.b * m2.c + m1.d * m2.d,
    e: m1.a * m2.e + m1.c * m2.f + m1.e,
    f: m1.b * m2.e + m1.d * m2.f + m1.f,
  };
}
function matT(x, y) { return { a: 1, b: 0, c: 0, d: 1, e: x, f: y }; }
function matS(sx, sy) { return { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 }; }
function matR(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return { a: c, b: s, c: -s, d: c, e: 0, f: 0 };
}

// ---------------------------------------------------------------------------
// VectorRecorder
// ---------------------------------------------------------------------------

export class VectorRecorder {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    const self = this;
    this.canvas = {
      width,
      height,
      __vectorCanvas: true,
      getContext: () => self,
      get width() { return self.width; },
      set width(v) { self.width = v; },
      get height() { return self.height; },
      set height(v) { self.height = v; },
      toDataURL: () => "",
    };
    this.ops = [];
    this.stack = [];
    this.ctm = matI();
    this.path = null;
    this._pt = null;
    this.fillStyle = "#000000";
    this.strokeStyle = "#000000";
    this.lineWidth = 1;
    this.lineCap = "butt";
    this.lineJoin = "miter";
    this.miterLimit = 10;
    this.lineDash = [];
    this.globalAlpha = 1;
    this.font = "10px sans-serif";
    this.textAlign = "start";
    this.textBaseline = "alphabetic";
    this.shadowColor = "rgba(0,0,0,0)";
    this.shadowBlur = 0;
    this.shadowOffsetX = 0;
    this.shadowOffsetY = 0;
    this.globalCompositeOperation = "source-over";
  }

  // -- state ----------------------------------------------------------------

  save() {
    this.stack.push({
      ctm: this.ctm,
      fillStyle: this.fillStyle,
      strokeStyle: this.strokeStyle,
      lineWidth: this.lineWidth,
      lineCap: this.lineCap,
      lineJoin: this.lineJoin,
      miterLimit: this.miterLimit,
      lineDash: this.lineDash,
      globalAlpha: this.globalAlpha,
      font: this.font,
      textAlign: this.textAlign,
      textBaseline: this.textBaseline,
      shadowColor: this.shadowColor,
      shadowBlur: this.shadowBlur,
      shadowOffsetX: this.shadowOffsetX,
      shadowOffsetY: this.shadowOffsetY,
      globalCompositeOperation: this.globalCompositeOperation,
    });
  }

  restore() {
    const s = this.stack.pop();
    if (!s) return;
    this.ctm = s.ctm;
    this.fillStyle = s.fillStyle;
    this.strokeStyle = s.strokeStyle;
    this.lineWidth = s.lineWidth;
    this.lineCap = s.lineCap;
    this.lineJoin = s.lineJoin;
    this.miterLimit = s.miterLimit;
    this.lineDash = s.lineDash;
    this.globalAlpha = s.globalAlpha;
    this.font = s.font;
    this.textAlign = s.textAlign;
    this.textBaseline = s.textBaseline;
    this.shadowColor = s.shadowColor;
    this.shadowBlur = s.shadowBlur;
    this.shadowOffsetX = s.shadowOffsetX;
    this.shadowOffsetY = s.shadowOffsetY;
    this.globalCompositeOperation = s.globalCompositeOperation;
  }

  // -- transforms -----------------------------------------------------------

  transform(a, b, c, d, e, f) { this.ctm = matMul(this.ctm, { a, b, c, d, e, f }); }
  setTransform(a, b, c, d, e, f) { this.ctm = { a, b, c, d, e, f }; }
  resetTransform() { this.ctm = matS(); }
  translate(x, y) { this.ctm = matMul(this.ctm, matT(x, y)); }
  scale(sx, sy) { this.ctm = matMul(this.ctm, matS(sx, sy)); }
  rotate(rad) { this.ctm = matMul(this.ctm, matR(rad)); }

  // -- path -----------------------------------------------------------------

  beginPath() { this.path = { segs: [], closed: false }; this._pt = null; }
  closePath() { if (this.path) this.path.closed = true; }

  _seg(op, pts) {
    if (!this.path) this.beginPath();
    // Store segments FLAT ([op, x, y, ...]) like VectorPath2D does: every
    // serialiser (_pathD, _psPath, toAI pathCmd) reads seg[1], seg[2], ...
    // as numbers. The old nested form ([op, [x, y]]) made FMT() emit "0"
    // for every coordinate, so all immediate-mode paths serialised as
    // degenerate M 0 0 / L 0 0 geometry in SVG/EPS/AI output.
    this.path.segs.push([op, ...pts]);
    const last = pts.length === 2 ? pts : pts.slice(pts.length - 2);
    this._pt = last;
  }

  moveTo(x, y) {
    this._seg("M", this._mt(x, y)); // apply CTM so the path start matches the rest
  }

  _mt(x, y) {
    const m = this.ctm;
    return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  }

  lineTo(x, y) {
    if (this.path && this.path.segs.length === 0) { this.moveTo(x, y); return; }
    this._seg("L", this._mt(x, y));
  }

  quadraticCurveTo(cpx, cpy, x, y) {
    this._seg("Q", [...this._mt(cpx, cpy), ...this._mt(x, y)]);
  }

  bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) {
    this._seg("C", [...this._mt(cp1x, cp1y), ...this._mt(cp2x, cp2y), ...this._mt(x, y)]);
  }

  rect(x, y, w, h) {
    if (!this.path) this.beginPath();
    if (this.path.segs.length === 0) this._seg("M", this._mt(x, y));
    else this._seg("L", this._mt(x, y));
    this._seg("L", this._mt(x + w, y));
    this._seg("L", this._mt(x + w, y + h));
    this._seg("L", this._mt(x, y + h));
    this.path.closed = true;
  }

  roundRect(x, y, w, h, radii) {
    let r = typeof radii === "number" ? radii : Array.isArray(radii) ? (radii[0] || radii[1] || 0) : 0;
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    if (!this.path) this.beginPath();
    this._seg("M", this._mt(x + r, y));
    this._seg("L", this._mt(x + w - r, y));
    this._arcToCorner(x + w - r, y, x + w, y + r, x + w, y + h - r, r);
    this._seg("L", this._mt(x + w, y + h - r));
    this._arcToCorner(x + w, y + h - r, x + w - r, y + h, x + r, y + h, r);
    this._seg("L", this._mt(x + r, y + h));
    this._arcToCorner(x + r, y + h, x, y + h - r, x, y + r, r);
    this._seg("L", this._mt(x, y + r));
    this._arcToCorner(x, y + r, x + r, y, x + w - r, y, r);
    this.path.closed = true;
  }

  _arcToCorner(x0, y0, x1, y1, x2, y2, r) {
    // Quadratic control point at the corner, approximated as a small arc.
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const qx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * x1 + t * t * x2;
      const qy = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * y1 + t * t * y2;
      this._seg("L", this._mt(qx, qy));
    }
  }

  arc(x, y, radius, a0, a1, ccw) {
    const full = Math.abs(a1 - a0) >= Math.PI * 2;
    if (this.path && this.path.segs.length === 0) {
      const st = ccw ? a1 : a0;
      this._seg("M", this._mt(x + Math.cos(st) * radius, y + Math.sin(st) * radius));
    }
    const sweep = full ? Math.PI * 2 : (ccw ? Math.min(0, a1 - a0) : Math.max(0, a1 - a0));
    const steps = Math.max(8, Math.ceil(Math.abs(sweep) / (Math.PI / 12)));
    for (let i = 1; i <= steps; i++) {
      const a = a0 + (sweep * i) / steps;
      this._seg("L", this._mt(x + Math.cos(a) * radius, y + Math.sin(a) * radius));
    }
  }

  ellipse(x, y, rx, ry, rot, a0, a1, ccw) {
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    if (this.path && this.path.segs.length === 0) {
      const st = ccw ? a1 : a0;
      const ex = Math.cos(st) * rx, ey = Math.sin(st) * ry;
      this._seg("M", this._mt(x + ex * cosR - ey * sinR, y + ex * sinR + ey * cosR));
    }
    const sweep = ccw ? Math.min(0, a1 - a0) : Math.max(0, a1 - a0);
    const steps = Math.max(16, Math.ceil(Math.abs(sweep) / (Math.PI / 16)));
    for (let i = 1; i <= steps; i++) {
      const a = a0 + (sweep * i) / steps;
      const ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
      this._seg("L", this._mt(x + ex * cosR - ey * sinR, y + ex * sinR + ey * cosR));
    }
  }

  arcTo(x1, y1, x2, y2, radius) {
    if (!this.path || this._pt == null) return;
    const [x0, y0] = this._pt;
    const p1 = this._mt(x1, y1);
    const p2 = this._mt(x2, y2);
    const dx1 = p1[0] - x0, dy1 = p1[1] - y0;
    const dx2 = p2[0] - p1[0], dy2 = p2[1] - p1[1];
    const len1 = Math.hypot(dx1, dy1), len2 = Math.hypot(dx2, dy2);
    if (len1 < 1e-6 || len2 < 1e-6) { this._pt = p1; this._seg("L", p1); return; }
    const r = Math.abs(radius);
    const nx1 = dx1 / len1, ny1 = dy1 / len1;
    const nx2 = dx2 / len2, ny2 = dy2 / len2;
    const lin = nx1 * nx2 + ny1 * ny2;
    const ang = Math.acos(Math.max(-1, Math.min(1, lin)));
    const dir = (nx1 * ny2 - ny1 * nx2) >= 0 ? 1 : -1;
    const steps = Math.max(6, Math.ceil((ang / Math.PI) * 16));
    const cx = p1[0] - ny1 * r, cy = p1[1] + nx1 * r;
    const baseAng = Math.atan2(ny1, nx1) - dir * (Math.PI / 2);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const a = baseAng + dir * ang * t;
      this._seg("L", [cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    this._seg("L", p2);
  }

  // -- gradients -------------------------------------------------------------

  createLinearGradient(x0, y0, x1, y1) {
    const a = this._mt(x0, y0), b = this._mt(x1, y1);
    const g = { type: "linear", x0: a[0], y0: a[1], x1: b[0], y1: b[1], stops: [] };
    g.addColorStop = (o, c) => g.stops.push({ offset: clamp01(o), c: parseColor(c) || { r: 0, g: 0, b: 0, a: 1 } });
    return g;
  }

  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    const a = this._mt(x0, y0), b = this._mt(x1, y1);
    const g = { type: "radial", x0: a[0], y0: a[1], r0, x1: b[0], y1: b[1], r1, stops: [] };
    g.addColorStop = (o, c) => g.stops.push({ offset: clamp01(o), c: parseColor(c) || { r: 0, g: 0, b: 0, a: 1 } });
    return g;
  }

  // -- paint -----------------------------------------------------------------

  _resolve(style, alphaMul) {
    if (style && typeof style === "object" && style.type === "pattern") {
      return { kind: "none" };
    }
    if (style && typeof style === "object" && style.type) {
      return { kind: "gradient", grad: style, alpha: alphaMul };
    }
    const c = parseColor(style);
    if (!c) return { kind: "none" };
    return { kind: "color", c, alpha: alphaMul };
  }

  _resolvePaint(style, alphaMul) {
    return this._resolve(style, alphaMul);
  }

  _shadowOn() {
    const c = parseColor(this.shadowColor);
    return this.shadowBlur > 0 && c && c.a > 0;
  }

  // Transform a VectorPath2D-style segment list by the current CTM, the way
  // a real canvas applies its transform to a path passed to fill/stroke/
  // clip. (Immediate-mode paths are already transformed at record time by
  // _mt, so they must NOT pass through here.)
  _xformSegs(segs) {
    return segs.map((s) => {
      const op = s[0];
      if (op === "Z") return ["Z"];
      const out = [op];
      for (let i = 1; i + 1 < s.length; i += 2) {
        const [x, y] = this._mt(s[i], s[i + 1]);
        out.push(x, y);
      }
      return out;
    });
  }

  _pathRef(pathArg) {
    let p;
    if (pathArg instanceof VectorPath2D) {
      // The old code copied the segments verbatim, so a path passed to
      // fill/stroke/clip was recorded in its own local coordinates with the
      // current transform dropped — e.g. HeartPattern's heart clip/outline
      // (0..100 heart units) landed untransformed in a 2000x3000 SVG.
      p = { segs: this._xformSegs(pathArg.segs), closed: pathArg.closed };
    } else if (pathArg && pathArg.segs) {
      p = { segs: this._xformSegs(pathArg.segs), closed: pathArg.closed };
    } else {
      if (!this.path || this.path.segs.length === 0) return null;
      p = this.path;
      this.path = null;
    }
    return p;
  }

  fill(pathArg) {
    const p = this._pathRef(pathArg);
    if (!p) return;
    if (this.globalAlpha <= 0) return;
    this.ops.push({
      t: "fill",
      path: p,
      paint: this._resolvePaint(this.fillStyle, this.globalAlpha),
      shadow: this._shadowOn(),
      shadowBlur: this.shadowBlur,
      shadowColor: this.shadowColor,
      shadowOffX: this.shadowOffsetX,
      shadowOffY: this.shadowOffsetY,
    });
  }

  stroke(pathArg) {
    const p = this._pathRef(pathArg);
    if (!p) return;
    if (this.globalAlpha <= 0) return;
    this.ops.push({
      t: "stroke",
      path: p,
      paint: this._resolvePaint(this.strokeStyle, this.globalAlpha),
      lineWidth: this.lineWidth,
      lineCap: this.lineCap,
      lineJoin: this.lineJoin,
      miterLimit: this.miterLimit,
      dash: this.lineDash,
      shadow: this._shadowOn(),
      shadowBlur: this.shadowBlur,
      shadowColor: this.shadowColor,
      shadowOffX: this.shadowOffsetX,
      shadowOffY: this.shadowOffsetY,
    });
  }

  clip(pathArg) {
    const p = this._pathRef(pathArg);
    if (p) this.ops.push({ t: "clip", path: p });
  }

  fillRect(x, y, w, h) { this.rect(x, y, w, h); this.fill(); }
  strokeRect(x, y, w, h) { this.rect(x, y, w, h); this.stroke(); }
  clearRect() {}

  // -- text ---------------------------------------------------------------------------

  _parseFont() {
    const s = String(this.font || "");
    const m = s.match(/(\d+(?:\.\d+)?)\s*px/i);
    const size = m ? +m[1] : 12;
    const f = s.toLowerCase();
    let family = "sans-serif";
    if (f.includes("serif") && !f.includes("sans-serif")) family = "serif";
    else if (f.includes("monospace")) family = "monospace";
    let style = "";
    if (f.includes("italic")) style += "italic ";
    if (f.includes("bold") || f.includes("700") || f.includes("600")) style += "bold ";
    return { size, family, style };
  }

  fillText(text, x, y) { this._text(true, text, x, y); }
  strokeText(text, x, y) { this._text(false, text, x, y); }

  _text(fill, text, x, y) {
    const p = this._mt(x, y);
    const f = this._parseFont();
    const paint = this._resolvePaint(fill ? this.fillStyle : this.strokeStyle, this.globalAlpha);
    if (paint.kind === "none") return;
    this.ops.push({
      t: fill ? "text" : "strokeText",
      text: String(text),
      x: p[0], y: p[1],
      font: f,
      align: this.textAlign,
      baseline: this.textBaseline,
      paint,
      lineWidth: this.lineWidth,
      shadow: this._shadowOn(),
      shadowBlur: this.shadowBlur,
      shadowColor: this.shadowColor,
      shadowOffX: this.shadowOffsetX,
      shadowOffY: this.shadowOffsetY,
    });
  }

  measureText(text) {
    const f = this._parseFont();
    return { width: String(text).length * f.size * 0.55 };
  }

  // -- raster no-ops (kept for API compatibility) -------------------------------------

  getImageData() { return { width: 0, height: 0, data: new Uint8ClampedArray(0) }; }
  putImageData() {}
  createImageData() { return { width: 0, height: 0, data: new Uint8ClampedArray(0) }; }
  createPattern() { return { type: "pattern" }; }
  drawImage() {}
  setLineDash(d) { this.lineDash = d || []; }
  getLineDash() { return this.lineDash.slice(); }
  saveGradientObj() {}
  getContext() { return this; }

  // =====================================================================
  // Serialisation
  // =====================================================================

  _pathD(p) {
    let d = "";
    for (const seg of p.segs) {
      const op = seg[0];
      if (op === "M") d += `M ${fmt2(seg[1], seg[2])} `;
      else if (op === "L") d += `L ${fmt2(seg[1], seg[2])} `;
      else if (op === "Q") d += `Q ${fmt2(seg[1], seg[2])} ${fmt2(seg[3], seg[4])} `;
      else if (op === "C") d += `C ${fmt2(seg[1], seg[2])} ${fmt2(seg[3], seg[4])} ${fmt2(seg[5], seg[6])} `;
      else if (op === "Z") d += "Z ";
    }
    if (p.closed) d += "Z";
    return d.trim();
  }

  _paintAttrs(paint, prefix) {
    if (!paint) return {};
    if (paint.kind === "color") return { [`${prefix}-color`]: rgbaStr(paint.c, paint.alpha) };
    if (paint.kind === "gradient") {
      const id = "g" + ++this.gid;
      const g = paint.grad;
      const stops = g.stops.map((s) => `<stop offset="${FMT(s.offset)}" stop-color="${rgbStr(s.c)}" stop-opacity="${s.c.a.toFixed(3)}"/>`).join("");
      let tag;
      if (g.type === "linear") {
        tag = `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${FMT(g.x0)}" y1="${FMT(g.y0)}" x2="${FMT(g.x1)}" y2="${FMT(g.y1)}">${stops}</linearGradient>`;
      } else {
        tag = `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${FMT(g.x1)}" cy="${FMT(g.y1)}" r="${FMT(Math.max(0.001, g.r1))}">${stops}</radialGradient>`;
      }
      this.defs.push(tag);
      return { [`${prefix}`]: `url(#${id})` };
    }
    return {};
  }

  toSVG() {
    this.defs = [];
    this.gid = 0;
    this.clipId = 0;
    const body = [];
    const clipDefs = [];

    const shadowOf = (op) => {
      if (!op.shadow) return "";
      const id = "sh" + ++this.gid;
      const sc = parseColor(op.shadowColor) || { r: 0, g: 0, b: 0, a: 0 };
      const std = FMT(op.shadowBlur);
      this.defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="${FMT(op.shadowOffX)}" dy="${FMT(op.shadowOffY)}" stdDeviation="${std}" flood-color="${rgbaStr(sc)}" flood-opacity="${sc.a.toFixed(3)}"/></filter>`);
      return `url(#${id})`;
    };

    for (const op of this.ops) {
      if (op.t === "clip") {
        const cid = "c" + ++this.clipId;
        clipDefs.push(`<clipPath id="${cid}"><path d="${this._pathD(op.path)}"/></clipPath>`);
        body.push(`<g clip-path="url(#${cid})">`);
        continue;
      }
      if (op.t === "fill") {
        const attrs = this._paintAttrs(op.paint, "fill");
        const sh = shadowOf(op);
        if (sh) attrs["filter"] = sh;
        if (!attrs["fill-color"] && !attrs["fill"]) continue;
        body.push(`<path d="${this._pathD(op.path)}" ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`);
      } else if (op.t === "stroke") {
        const attrs = this._paintAttrs(op.paint, "stroke");
        attrs["fill"] = "none";
        attrs["stroke-width"] = FMT(Math.max(0.001, op.lineWidth));
        attrs["stroke-linecap"] = op.lineCap;
        attrs["stroke-linejoin"] = op.lineJoin;
        if (op.dash && op.dash.length) attrs["stroke-dasharray"] = op.dash.map(FMT).join(" ");
        const sh = shadowOf(op);
        if (sh) attrs["filter"] = sh;
        body.push(`<path d="${this._pathD(op.path)}" ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`);
      } else if (op.t === "text" || op.t === "strokeText") {
        const isF = op.t === "text";
        const attrs = this._paintAttrs(op.paint, isF ? "fill" : "stroke");
        if (!isF) attrs["fill"] = "none";
        const anchor = { start: "start", middle: "middle", end: "end" }[op.align] || "start";
        let y = op.y;
        if (op.baseline === "middle") y += op.font.size * 0.35;
        else if (op.baseline === "top" || op.baseline === "hanging") y += op.font.size;
        else if (op.baseline === "bottom") y -= op.font.size * 0.2;
        attrs["font-family"] = op.font.family;
        attrs["font-size"] = FMT(op.font.size);
        attrs["font-style"] = op.font.style.includes("italic") ? "italic" : "normal";
        attrs["font-weight"] = op.font.style.includes("bold") ? "bold" : "normal";
        attrs["text-anchor"] = anchor;
        const sh = shadowOf(op);
        if (sh) attrs["filter"] = sh;
        body.push(`<text x="${FMT(op.x)}" y="${FMT(y)}" ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}>${escXml(op.text)}</text>`);
      }
    }

    let svg = `<svg xmlns="${SVG_NS}" xmlns:xlink="http://www.w3.org/1999/xlink" width="${this.width}" height="${this.height}" viewBox="0 0 ${this.width} ${this.height}">`;
    if (this.defs.length) svg += `<defs>${this.defs.join("")}</defs>`;
    if (clipDefs.length) svg += `<defs>${clipDefs.join("")}</defs>`;
    svg += body.join("");
    svg += "</svg>";
    return svg;
  }

  // -- EPS (PostScript) ----------------------------------------------------------

  _psPath(p, out) {
    out.push("newpath");
    for (const seg of p.segs) {
      const op = seg[0];
      if (op === "M") out.push(`${fmt2(seg[1], seg[2])} moveto`);
      else if (op === "L") out.push(`${fmt2(seg[1], seg[2])} lineto`);
      else if (op === "Q") out.push(`${fmt2(seg[1], seg[2])} ${fmt2(seg[3], seg[4])} curveto`);
      else if (op === "C") out.push(`${fmt2(seg[1], seg[2])} ${fmt2(seg[3], seg[4])} ${fmt2(seg[5], seg[6])} curveto`);
      else if (op === "Z") out.push("closepath");
    }
    if (p.closed) out.push("closepath");
  }

  _psColor(c, alpha) {
    return [
      `${FMT(c.r)} ${FMT(c.g)} ${FMT(c.b)} setrgbcolor`,
      `${FMT(clamp01(c.a * alpha))} setalpha`,
    ];
  }

  toEPS() {
    const out = [
      "%!PS-Adobe-3.0 EPSF-3.0",
      `%%BoundingBox: 0 0 ${Math.ceil(this.width)} ${Math.ceil(this.height)}`,
      "%%EndComments",
      "gsave",
      "1 1 1 setrgbcolor",
    ];
    for (const op of this.ops) {
      if (op.t === "clip") {
        this._psPath(op.path, out);
        out.push("clip newpath");
      } else if (op.t === "fill") {
        this._psPath(op.path, out);
        if (op.paint && op.paint.kind === "color") out.push(...this._psColor(op.paint.c, op.paint.alpha));
        else if (op.paint && op.paint.kind === "gradient") {
          const s0 = op.paint.grad.stops[0] && op.paint.grad.stops[0].c || { r: 0, g: 0, b: 0, a: 1 };
          out.push(...this._psColor(s0, op.paint.alpha));
        }
        out.push("fill");
      } else if (op.t === "stroke") {
        this._psPath(op.path, out);
        out.push(`${FMT(Math.max(0.01, op.lineWidth))} setlinewidth`);
        out.push(`${op.lineCap} setlinecap`);
        out.push(`${op.lineJoin} setlinejoin`);
        if (op.paint && op.paint.kind === "color") out.push(...this._psColor(op.paint.c, op.paint.alpha));
        out.push("stroke");
      } else if (op.t === "text") {
        out.push(`/Helvetica findfont ${FMT(op.font.size)} scalefont setfont`);
        if (op.paint && op.paint.kind === "color") out.push(...this._psColor(op.paint.c, op.paint.alpha));
        out.push(`${fmt2(op.x, op.y)} moveto (${escPS(op.text)}) show`);
      }
    }
    out.push("grestore", "showpage", "%%EOF");
    return out.join("\n");
  }

  // -- AI (PDF) -----------------------------------------------------------------

  toAI() {
    const W = this.width, H = this.height;
    const content = [];
    content.push("q");
    content.push(`${FMT(W)} 0 0 ${FMT(H)} 0 0 cm`);

    const num = (n) => FMT(n);
    const pathCmd = (p, out) => {
      for (const seg of p.segs) {
        const op = seg[0];
        if (op === "M") out.push(`${fmt2(seg[1], seg[2])} m`);
        else if (op === "L") out.push(`${fmt2(seg[1], seg[2])} l`);
        else if (op === "Q") out.push(`${fmt2(seg[1], seg[2])} ${fmt2(seg[3], seg[4])} y`);
        else if (op === "C") out.push(`${fmt2(seg[1], seg[2])} ${fmt2(seg[3], seg[4])} ${fmt2(seg[5], seg[6])} c`);
        else if (op === "Z") out.push("h");
      }
      if (p.closed) out.push("h");
    };

    for (const op of this.ops) {
      if (op.t === "clip") {
        content.push("q");
        pathCmd(op.path, content);
        content.push("W n");
      } else if (op.t === "fill") {
        pathCmd(op.path, content);
        let c = { r: 0, g: 0, b: 0, a: 1 };
        if (op.paint && op.paint.kind === "color") c = op.paint.c;
        else if (op.paint && op.paint.kind === "gradient") c = op.paint.grad.stops[0] && op.paint.grad.stops[0].c || c;
        content.push(`${num(c.r)} ${num(c.g)} ${num(c.b)} rg`);
        content.push("f");
      } else if (op.t === "stroke") {
        pathCmd(op.path, content);
        content.push(`${num(Math.max(0.01, op.lineWidth))} w`);
        let c = { r: 0, g: 0, b: 0, a: 1 };
        if (op.paint && op.paint.kind === "color") c = op.paint.c;
        content.push(`${num(c.r)} ${num(c.g)} ${num(c.b)} RG`);
        content.push("S");
      } else if (op.t === "text") {
        content.push(`BT /F1 ${num(op.font.size)} Tf ${num(op.x)} ${num(op.y)} Td (${escPS(op.text)}) Tj ET`);
      }
    }
    content.push("Q");

    const cStr = content.join("\n");
    const contentObj = `4 0 obj\n<< /Length ${cStr.length} >>\nstream\n${cStr}\nendstream\nendobj`;
    const fontObj = "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj";
    const pageObj = `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${Math.ceil(W)} ${Math.ceil(H)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj`;

    const head = [
      "%PDF-1.4",
      "1 0 obj", "<< /Type /Catalog /Pages 2 0 R >>", "endobj",
      "2 0 obj", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "endobj",
    ];
    const all = head.concat([fontObj, pageObj, contentObj]);

    // Compute xref offsets. Byte length must mirror the actual bytes we join
    // below; use a browser-safe UTF-8 length (Buffer is Node-only and would
    // throw here and kill every download).
    const utf8Len = (s) => new TextEncoder().encode(s).byteLength;
    let offset = 0;
    const offsets = [];
    for (const chunk of all) {
      offsets.push(offset);
      offset += utf8Len(chunk) + 1;
    }
    const xrefPos = offset;
    let xref = "xref\n0 " + (all.length + 1) + "\n";
    xref += "0000000000 65535 f \n";
    for (const o of offsets) xref += String(o).padStart(10, "0") + " 00000 n \n";
    const trailer = `trailer\n<< /Size ${all.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
    return all.join("\n") + "\n" + xref + trailer;
  }
}

export function createVectorRecorder(w, h) {
  return new VectorRecorder(w, h);
}

export function recorderToFormats(rec) {
  return { svg: rec.toSVG(), eps: rec.toEPS(), ai: rec.toAI() };
}

// Replay an existing draw() callback into a fresh recorder. The draw() must
// accept a canvas-like (recorder.canvas) and set its own width/height. Returns
// {svg, eps, ai}. The size props are used only as fallbacks; draw() overrides.
export function drawToFormats(draw, w, h) {
  const rec = new VectorRecorder(w || 1, h || 1);
  if (typeof draw === 'function') draw(rec.canvas);
  return recorderToFormats(rec);
}

function escXml(s) {
  return String(s).replace(/[<>&'"]/g, (c) =>
    ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));
}
function escPS(s) {
  return String(s).replace(/[\\()]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
}