/* eslint-disable */

// svgConverter.js
//
// Derives EPS (Encapsulated PostScript) and AI (Illustrator-compatible PDF)
// from an SVG string. Every generator produces a true-vector SVG (either by
// replaying draw() through the VectorRecorder, or by building an SVG string
// directly); this module turns that one SVG into all three printable vector
// formats so svg / eps / ai downloads are all native vector.
//
// Gradients are rendered with their first stop as a solid fill in EPS/AI
// (PostScript/PDF gradients would add huge bulk); SVG keeps full fidelity.

import { parseColor } from './vectorRecorder.js';

const FMT = (n) => {
  if (!Number.isFinite(n)) return "0";
  return String(Math.round(n * 1000) / 1000);
};
const fmt2 = (x, y) => `${FMT(x)} ${FMT(y)}`;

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
function matR(deg) {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return { a: c, b: s, c: -s, d: c, e: 0, f: 0 };
}
function matApply(m, x, y) { return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]; }

// ---------------------------------------------------------------------------
// Tiny XML parser (DOM-lite)
// ---------------------------------------------------------------------------

function parseXml(xml) {
  const tokens = [];
  const re = /<(\/)?([\w:-]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/)?\s*>/g;
  let m;
  let last = 0;
  while ((m = re.exec(xml))) {
    const text = xml.slice(last, m.index);
    if (text && text.trim()) {
      tokens.push({ close: false, name: "#text", attrs: {}, selfClose: false, text: text });
    }
    last = m.index + m[0].length;
    tokens.push({
      close: !!m[1],
      name: m[2],
      attrs: parseAttrs(m[3]),
      selfClose: !!m[4],
      text: "",
    });
  }
  const tail = xml.slice(last);
  if (tail && tail.trim()) tokens.push({ close: false, name: "#text", attrs: {}, selfClose: false, text: tail.trim() });
  const root = { name: "#root", attrs: {}, children: [], parent: null };
  const stack = [root];
  for (const tok of tokens) {
    const top = stack[stack.length - 1];
    if (tok.close) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    if (tok.name === "#text") {
      // Text belongs to the currently OPEN element (top of the stack).
      // The old code appended it to top's last CHILD, which meant the
      // text inside <text>…</text> was always dropped (top.children is
      // empty while the <text> element is open) — svgToVector exported
      // empty "() show" / "() Tj" for every text element. Found by the
      // Magic Layer Pro EPS/AI matrix test (2026-12-05).
      top.text = (top.text || "") + tok.text;
      continue;
    }
    const node = { name: tok.name, attrs: tok.attrs, children: [], parent: top, text: "" };
    top.children.push(node);
    if (!tok.selfClose) stack.push(node);
  }
  return root;
}

function parseAttrs(raw) {
  const attrs = {};
  const am = raw.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g);
  for (const a of am) attrs[a[1]] = a[2] !== undefined ? a[2] : a[3];
  return attrs;
}

function attr(node, keys, fb = "") {
  for (const k of keys) if (node.attrs[k] !== undefined) return node.attrs[k];
  return fb;
}
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

function collectDefs(root) {
  const defs = {};
  const walk = (n) => {
    if (n.name === "defs") {
      for (const c of n.children) if (c.attrs.id) defs[c.attrs.id] = c;
    }
    (n.children || []).forEach(walk);
  };
  walk(root);
  return defs;
}

function collectClips(root) {
  const clips = {};
  const walk = (n) => {
    if (n.name === "clipPath" && n.attrs.id) clips[n.attrs.id] = n;
    (n.children || []).forEach(walk);
  };
  walk(root);
  return clips;
}

// ---------------------------------------------------------------------------
// Transforms
// ---------------------------------------------------------------------------

function parseTransform(str) {
  if (!str) return matI();
  const parts = str.trim().split(/\)\s*/).filter(Boolean);
  let m = matI();
  for (const p of parts) {
    const mm = p.match(/(\w+)\(([^)]*)/);
    if (!mm) continue;
    const fn = mm[1];
    const args = (mm[2].match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
    if (fn === "translate") m = matMul(m, matT(args[0] || 0, args[1] || 0));
    else if (fn === "scale") m = matMul(m, matS(args[0] || 1, args[1] === undefined ? args[0] : args[1] || 1));
    else if (fn === "rotate") m = matMul(m, matR(args[0] || 0));
    else if (fn === "matrix" && args.length >= 6) {
      m = matMul(m, { a: args[0], b: args[1], c: args[2], d: args[3], e: args[4], f: args[5] });
    }
  }
  return m;
}

function nodeCtm(node, parentCtm) {
  return matMul(parentCtm, parseTransform(node.attrs.transform));
}

// ---------------------------------------------------------------------------
// Path parsing (d -> segments in world coords)
// ---------------------------------------------------------------------------

function segPath(d, ctm) {
  const segs = [];
  const cmds = d.replace(/([MmLlHhVvCcSsQqTtAaZz])/g, "|$1").split("|").filter(Boolean);
  let cur = [0, 0];
  let subStart = [0, 0];
  let lastCp = null;
  const push = (op, xs) => {
    if (op === "Z") { segs.push(["Z"]); cur = subStart; return; }
    const p = matApply(ctm, xs[0], xs[1]);
    segs.push([op, p[0], p[1]]);
    cur = xs;
  };
  for (const chunk of cmds) {
    const cmd = chunk[0];
    const args = (chunk.slice(1).match(/-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) || []).map(Number);
    const rel = cmd === cmd.toLowerCase() && cmd !== "z";
    let i = 0;
    while (i < args.length) {
      const C = rel ? cmd.toUpperCase() : cmd;
      const R = (j, n) => (rel ? args[i + j] + (j % 2 === 0 ? cur[0] : cur[1]) : args[i + j]);
      if (C === "M") { push("M", [args[i], args[i + 1]]); subStart = [args[i], args[i + 1]]; i += 2; }
      else if (C === "L") { push("L", [args[i], args[i + 1]]); i += 2; }
      else if (C === "H") { const x = rel ? cur[0] + args[i] : args[i]; push("L", [x, cur[1]]); i += 1; }
      else if (C === "V") { const y = rel ? cur[1] + args[i] : args[i]; push("L", [cur[0], y]); i += 1; }
      else if (C === "C") {
        const a = [args[i], args[i + 1], args[i + 2], args[i + 3], args[i + 4], args[i + 5]];
        if (rel) { a[0] += cur[0]; a[1] += cur[1]; a[2] += cur[0]; a[3] += cur[1]; a[4] += cur[0]; a[5] += cur[1]; }
        push("C", [a[0], a[1], a[2], a[3], a[4], a[5]]);
        lastCp = [a[2], a[3]];
        i += 6;
      }
      else if (C === "S") {
        const p1 = lastCp ? [2 * cur[0] - lastCp[0], 2 * cur[1] - lastCp[1]] : cur.slice();
        let a = [p1[0], p1[1], args[i], args[i + 1], args[i + 2], args[i + 3]];
        if (rel) { a[2] += cur[0]; a[3] += cur[1]; a[4] += cur[0]; a[5] += cur[1]; }
        push("C", a);
        lastCp = [a[2], a[3]];
        i += 4;
      }
      else if (C === "Q") {
        let a = [args[i], args[i + 1], args[i + 2], args[i + 3]];
        if (rel) { a[0] += cur[0]; a[1] += cur[1]; a[2] += cur[0]; a[3] += cur[1]; }
        push("Q", a);
        lastCp = [a[0], a[1]];
        i += 4;
      }
      else if (C === "T") {
        const p1 = lastCp ? [2 * cur[0] - lastCp[0], 2 * cur[1] - lastCp[1]] : cur.slice();
        let a = [p1[0], p1[1], args[i], args[i + 1]];
        if (rel) { a[2] += cur[0]; a[3] += cur[1]; }
        push("Q", a);
        lastCp = [a[0], a[1]];
        i += 2;
      }
      else if (C === "A") {
        const rx = args[i], ry = args[i + 1];
        const rot = args[i + 2], large = args[i + 3], sweep = args[i + 4];
        const ex = rel ? cur[0] + args[i + 5] : args[i + 5];
        const ey = rel ? cur[1] + args[i + 6] : args[i + 6];
        arcSegs(rx, ry, rot, large, sweep, cur[0], cur[1], ex, ey).forEach(([x, y]) => push("L", [x, y]));
        i += 7;
      }
      else if (C === "Z") { push("Z", []); i = args.length; }
    }
  }
  return segs;
}

function arcSegs(rx, ry, rotDeg, large, sweep, x0, y0, x1, y1) {
  const pts = [];
  const rot = (rotDeg * Math.PI) / 180;
  const cosr = Math.cos(rot), sinr = Math.sin(rot);
  const dx = (x0 - x1) / 2, dy = (y0 - y1) / 2;
  const x1p = cosr * dx + sinr * dy;
  const y1p = -sinr * dx + cosr * dy;
  const rx2 = Math.abs(rx), ry2 = Math.abs(ry);
  let l = (x1p * x1p) / (rx2 * rx2) + (y1p * y1p) / (ry2 * ry2);
  if (l > 1) { const s = Math.sqrt(l); /* scale radii */ l = 1; void s; }
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
  }
  return pts;
}

// ---------------------------------------------------------------------------
// Paint resolution
// ---------------------------------------------------------------------------

function resolvePaint(str, defs) {
  if (!str || str === "none") return null;
  const m = str.match(/^url\(#([\w-]+)\)$/);
  if (m) {
    const g = defs[m[1]];
    if (g) {
      const stops = [];
      (g.children || []).forEach((c) => {
        if (c.name === "stop") {
          stops.push({
            offset: num(attr(c, ["offset"], "0")) / 100,
            c: parseColor(attr(c, ["stop-color"], "#000")) || { r: 0, g: 0, b: 0, a: 1 },
          });
        }
      });
      if (stops.length) return { kind: "gradient", stops, first: stops[0].c };
    }
  }
  return { kind: "solid", c: parseColor(str) || { r: 0, g: 0, b: 0, a: 1 } };
}

// ---------------------------------------------------------------------------
// EPS serialisation
// ---------------------------------------------------------------------------

function psColor(c, alpha) {
  return [
    `${FMT(c.r)} ${FMT(c.g)} ${FMT(c.b)} setrgbcolor`,
    `${FMT(c.a * (alpha === undefined ? 1 : alpha))} setalpha`,
  ];
}

function emitPsPath(out, segs) {
  out.push("newpath");
  for (const s of segs) {
    if (s[0] === "M") out.push(`${fmt2(s[1], s[2])} moveto`);
    else if (s[0] === "L") out.push(`${fmt2(s[1], s[2])} lineto`);
    else if (s[0] === "Z") out.push("closepath");
    else if (s[0] === "Q") out.push(`${fmt2(s[1], s[2])} ${fmt2(s[3], s[4])} curveto`);
    else if (s[0] === "C") out.push(`${fmt2(s[1], s[2])} ${fmt2(s[3], s[4])} ${fmt2(s[5], s[6])} curveto`);
  }
}

function renderNodeToPs(node, ctm, defs, clips, out) {
  const m = nodeCtm(node, ctm);
  const fill = resolvePaint(attr(node, ["fill"]), defs);
  const stroke = resolvePaint(attr(node, ["stroke"]), defs);
  const opacity = num(attr(node, ["opacity"], "1"));
  const hasFill = !!fill;
  const hasStroke = !!stroke && num(attr(node, ["stroke-width"], "0")) > 0;

  const clipRef = attr(node, ["clip-path"], "").match(/^url\(#([\w-]+)\)$/);
  if (clipRef) {
    const clipNode = clips[clipRef[1]];
    if (clipNode) {
      out.push("gsave");
      for (const c of clipNode.children) {
        const segs = shapeToSegs(c, m, defs);
        emitPsPath(out, segs);
      }
      out.push("clip newpath");
    }
  }

  const segs = shapeToSegs(node, m, defs);

  if (node.name === "text") {
    const fontPx = num(attr(node, ["font-size"], "12"));
    out.push(`/Helvetica findfont ${FMT(fontPx)} scalefont setfont`);
    if (fill && fill.kind === "solid") out.push(...psColor(fill.c, opacity));
    const anchor = attr(node, ["text-anchor"], "start");
    let x = num(attr(node, ["x"], "0")), y = num(attr(node, ["y"], "0"));
    if (anchor === "middle") x -= node.text ? node.text.length * fontPx * 0.3 : 0;
    const p = matApply(m, x, y);
    out.push(`${fmt2(p[0], p[1])} moveto`);
    out.push(`(${escPS((node.text || "").trim())}) show`);
  } else if (segs.length) {
    emitPsPath(out, segs);
    if (hasFill) {
      const c = fill.kind === "solid" ? fill.c : fill.first;
      out.push(...psColor(c, opacity));
      out.push("fill");
    }
    if (hasStroke) {
      out.push(`${FMT(num(attr(node, ["stroke-width"], "1")))} setlinewidth`);
      if (stroke.kind === "solid") out.push(...psColor(stroke.c, opacity));
      out.push("stroke");
    }
  }

  if (clipRef) out.push("grestore");
}

function shapeToSegs(node, m, defs) {
  if (node.name === "path") {
    const d = attr(node, ["d"], "");
    if (!d) return [];
    return segPath(d, m);
  }
  if (node.name === "rect") {
    const x = num(attr(node, ["x"], "0")), y = num(attr(node, ["y"], "0"));
    const w = num(attr(node, ["width"], "0")), h = num(attr(node, ["height"], "0"));
    const segs = [];
    const p0 = matApply(m, x, y), p1 = matApply(m, x + w, y), p2 = matApply(m, x + w, y + h), p3 = matApply(m, x, y + h);
    segs.push(["M", ...p0], ["L", ...p1], ["L", ...p2], ["L", ...p3], ["Z"]);
    return segs;
  }
  if (node.name === "circle") {
    const cx = num(attr(node, ["cx"], "0")), cy = num(attr(node, ["cy"], "0")), r = num(attr(node, ["r"], "0"));
    const segs = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const p = matApply(m, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      segs.push([i === 0 ? "M" : "L", ...p]);
    }
    segs.push(["Z"]);
    return segs;
  }
  if (node.name === "ellipse") {
    const cx = num(attr(node, ["cx"], "0")), cy = num(attr(node, ["cy"], "0"));
    const rx = num(attr(node, ["rx"], "0")), ry = num(attr(node, ["ry"], "0"));
    const segs = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const p = matApply(m, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
      segs.push([i === 0 ? "M" : "L", ...p]);
    }
    segs.push(["Z"]);
    return segs;
  }
  if (node.name === "line") {
    const x1 = num(attr(node, ["x1"], "0")), y1 = num(attr(node, ["y1"], "0"));
    const x2 = num(attr(node, ["x2"], "0")), y2 = num(attr(node, ["y2"], "0"));
    const p0 = matApply(m, x1, y1), p1 = matApply(m, x2, y2);
    return [["M", ...p0], ["L", ...p1]];
  }
  if (node.name === "polygon" || node.name === "polyline") {
    const pts = (attr(node, ["points"], "").match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number);
    const segs = [];
    for (let i = 0; i + 1 < pts.length; i += 2) {
      const p = matApply(m, pts[i], pts[i + 1]);
      segs.push([i === 0 ? "M" : "L", ...p]);
    }
    if (node.name === "polygon") segs.push(["Z"]);
    return segs;
  }
  return [];
}

export function svgToEps(svg, width, height) {
  const root = parseXml(svg);
  const defs = collectDefs(root);
  const clips = collectClips(root);
  const out = [
    "%!PS-Adobe-3.0 EPSF-3.0",
    `%%BoundingBox: 0 0 ${Math.ceil(width)} ${Math.ceil(height)}`,
    "%%EndComments",
    "gsave",
  ];

  const walk = (node, ctm) => {
    if (node.name === "g" || node.name === "svg" || node.name === "#root") {
      const m = nodeCtm(node, ctm);
      (node.children || []).forEach((c) => walk(c, m));
      return;
    }
    if (node.name === "defs" || node.name === "clipPath" || node.name === "linearGradient" || node.name === "radialGradient" || node.name === "stop") return;
    renderNodeToPs(node, ctm, defs, clips, out);
  };

  walk(root, matI());
  out.push("grestore", "showpage", "%%EOF");
  return out.join("\n");
}

// ---------------------------------------------------------------------------
// AI (PDF) serialisation
// ---------------------------------------------------------------------------

function emitPdfPath(out, segs) {
  for (const s of segs) {
    if (s[0] === "M") out.push(`${fmt2(s[1], s[2])} m`);
    else if (s[0] === "L") out.push(`${fmt2(s[1], s[2])} l`);
    else if (s[0] === "Z") out.push("h");
    else if (s[0] === "Q") out.push(`${fmt2(s[1], s[2])} ${fmt2(s[3], s[4])} y`);
    else if (s[0] === "C") out.push(`${fmt2(s[1], s[2])} ${fmt2(s[3], s[4])} ${fmt2(s[5], s[6])} c`);
  }
}

function renderNodeToPdf(node, ctm, defs, clips, content) {
  const m = nodeCtm(node, ctm);
  const fill = resolvePaint(attr(node, ["fill"]), defs);
  const stroke = resolvePaint(attr(node, ["stroke"]), defs);
  const opacity = num(attr(node, ["opacity"], "1"));
  const hasFill = !!fill;
  const hasStroke = !!stroke && num(attr(node, ["stroke-width"], "0")) > 0;

  const clipRef = attr(node, ["clip-path"], "").match(/^url\(#([\w-]+)\)$/);
  if (clipRef) {
    const clipNode = clips[clipRef[1]];
    if (clipNode) {
      content.push("q");
      for (const c of clipNode.children) {
        const segs = shapeToSegs(c, m, defs);
        emitPdfPath(content, segs);
      }
      content.push("W n");
    }
  }

  if (node.name === "text") {
    const fontPx = num(attr(node, ["font-size"], "12"));
    let x = num(attr(node, ["x"], "0")), y = num(attr(node, ["y"], "0"));
    const { text } = node;
    const p = matApply(m, x, y);
    content.push(`BT /F1 ${FMT(fontPx)} Tf ${FMT(p[0])} ${FMT(p[1])} Td (${escPS((node.text || "").trim())}) Tj ET`);
  } else {
    const segs = shapeToSegs(node, m, defs);
    if (!segs.length) return;
    emitPdfPath(content, segs);
    if (hasFill) {
      const c = fill.kind === "solid" ? fill.c : fill.first;
      content.push(`${FMT(c.r)} ${FMT(c.g)} ${FMT(c.b)} rg`);
      if (opacity < 1) content.push(`${FMT(opacity)} g`);
      content.push("f");
    }
    if (hasStroke) {
      content.push(`${FMT(num(attr(node, ["stroke-width"], "1")))} w`);
      if (stroke.kind === "solid") content.push(`${FMT(stroke.c.r)} ${FMT(stroke.c.g)} ${FMT(stroke.c.b)} RG`);
      content.push("S");
    }
  }

  if (clipRef) content.push("Q");
}

export function svgToAi(svg, width, height) {
  const root = parseXml(svg);
  const defs = collectDefs(root);
  const clips = collectClips(root);
  const content = ["q", `${FMT(width)} 0 0 ${FMT(height)} 0 0 cm`];

  const walk = (node, ctm) => {
    if (node.name === "g" || node.name === "svg" || node.name === "#root") {
      const m = nodeCtm(node, ctm);
      content.push("q");
      (node.children || []).forEach((c) => walk(c, m));
      content.push("Q");
      return;
    }
    if (["defs", "clipPath", "linearGradient", "radialGradient", "stop"].includes(node.name)) return;
    renderNodeToPdf(node, ctm, defs, clips, content);
  };

  walk(root, matI());
  content.push("Q");

  const cStr = content.join("\n");
  const contentObj = `4 0 obj\n<< /Length ${cStr.length} >>\nstream\n${cStr}\nendstream\nendobj`;
  const fontObj = "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj";
  const pageObj = `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${Math.ceil(width)} ${Math.ceil(height)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj`;
  const head = [
    "%PDF-1.4",
    "1 0 obj", "<< /Type /Catalog /Pages 2 0 R >>", "endobj",
    "2 0 obj", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "endobj",
  ];
  const all = head.concat([fontObj, pageObj, contentObj]);
  let offset = 0;
  const offsets = [];
  const len = (s) => {
    try {
      // browser-safe byte length for ASCII PostScript/PDF streams
      let n = 0;
      for (let i = 0; i < s.length; i++) n += s.charCodeAt(i) > 255 ? 2 : 1;
      return n;
    } catch { return s.length; }
  };
  for (const chunk of all) {
    offsets.push(offset);
    offset += len(chunk) + 1;
  }
  const xrefPos = offset;
  let xref = "xref\n0 " + (all.length + 1) + "\n0000000000 65535 f \n";
  for (const o of offsets) xref += String(o).padStart(10, "0") + " 00000 n \n";
  const trailer = `trailer\n<< /Size ${all.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return all.join("\n") + "\n" + xref + trailer;
}

function escPS(s) {
  return String(s).replace(/[\\()]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
}

export function svgToVector(svg, width, height) {
  const dims = svgDims(svg);
  const W = dims.width || width || 100;
  const H = dims.height || height || 100;
  return {
    svg,
    eps: svgToEps(svg, W, H),
    ai: svgToAi(svg, W, H),
  };
}

function svgDims(svg) {
  const res = { width: null, height: null };
  const wm = svg.match(/<svg[^>]*\swidth="([\d.]+)"/i);
  const hm = svg.match(/<svg[^>]*\sheight="([\d.]+)"/i);
  const vm = svg.match(/viewBox="\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)"/i);
  if (wm) res.width = parseFloat(wm[1]);
  if (hm) res.height = parseFloat(hm[1]);
  if (!res.width && vm) res.width = parseFloat(vm[1]);
  if (!res.height && vm) res.height = parseFloat(vm[2]);
  return res;
}
