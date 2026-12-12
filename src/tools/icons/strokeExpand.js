// Expand strokes → filled outlines (like Illustrator Object › Expand).
// Every stroked path/circle/rect/ellipse/line/polyline/polygon in an SVG
// string is replaced by its fill (if any) plus one filled <path> that
// covers exactly the stroke area. Outline pieces (segment quads, joins,
// caps) are all wound the same way and drawn with fill-rule nonzero, so
// they render as one merged shape with no seams or double-opacity.
// Works in the browser (DOMParser / XMLSerializer).

const K = 0.5522847498; // cubic circle constant
const r2 = (v) => Math.round(v * 1000) / 1000;

// ---------------------------------------------------------------- parse
const NUM = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;

function tokenize(d) {
  const out = [];
  const re = /([MmLlHhVvCcSsQqTtAaZz])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g;
  let m;
  while ((m = re.exec(d))) out.push(m[1] || parseFloat(m[2]));
  return out;
}

// Arc flags can be written without separators ("a1 1 0 011 1").
function arcArgs(tokens, i) {
  const a = [];
  while (a.length < 7 && i < tokens.length && typeof tokens[i] === 'number') {
    a.push(tokens[i]); i++;
  }
  return [a, i];
}

function fixArcFlags(d) {
  // Split packed flags: after rx ry rot, the two flags are single 0/1 digits.
  return d.replace(/([Aa])([^A-Za-z]*)/g, (all, cmd, body) => {
    const nums = body.match(NUM) || [];
    const fixed = [];
    let k = 0;
    const flat = [];
    nums.forEach((s) => flat.push(s));
    const res = [];
    let idx = 0;
    while (idx < flat.length) {
      const pos = k % 7;
      let s = flat[idx];
      if ((pos === 3 || pos === 4) && /^[01]{2,}/.test(s.replace('-', ''))) {
        res.push(s[0]); flat[idx] = s.slice(1); k++; continue;
      }
      res.push(s); idx++; k++;
    }
    fixed.push(...res);
    return `${cmd}${fixed.join(' ')} `;
  });
}

// Returns subpaths: [{ pts: [[x,y],...], closed }]
export function flattenPath(d, tol = 0.25) {
  const t = tokenize(fixArcFlags(d));
  const subs = [];
  let cur = null;
  let x = 0, y = 0, sx = 0, sy = 0, lcx = null, lcy = null, lqx = null, lqy = null, cmd = null;
  const start = (px, py) => { cur = { pts: [[px, py]], closed: false }; subs.push(cur); };
  const add = (px, py) => { if (!cur) start(x, y); cur.pts.push([px, py]); };
  const cubic = (x1, y1, x2, y2, x3, y3) => {
    const len = Math.hypot(x1 - x, y1 - y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
    const n = Math.max(2, Math.min(48, Math.ceil(len / tol)));
    for (let i = 1; i <= n; i++) {
      const u = i / n, v = 1 - u;
      add(v * v * v * x + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * x3, v * v * v * y + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * y3);
    }
  };
  const quad = (x1, y1, x2, y2) => cubic(x + (2 / 3) * (x1 - x), y + (2 / 3) * (y1 - y), x2 + (2 / 3) * (x1 - x2), y2 + (2 / 3) * (y1 - y2), x2, y2);
  const arc = (rx, ry, phi, fa, fs, x2, y2) => {
    if (rx === 0 || ry === 0) { add(x2, y2); return; }
    rx = Math.abs(rx); ry = Math.abs(ry);
    const p = (phi * Math.PI) / 180, cp = Math.cos(p), sp = Math.sin(p);
    const dx = (x - x2) / 2, dy = (y - y2) / 2;
    const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
    let lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
    if (lam > 1) { lam = Math.sqrt(lam); rx *= lam; ry *= lam; }
    const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
    const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
    let co = Math.sqrt(Math.max(0, num / den));
    if (fa === fs) co = -co;
    const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
    const cx = cp * cxp - sp * cyp + (x + x2) / 2, cy = sp * cxp + cp * cyp + (y + y2) / 2;
    const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!fs && dth > 0) dth -= 2 * Math.PI;
    if (fs && dth < 0) dth += 2 * Math.PI;
    const n = Math.max(2, Math.min(64, Math.ceil((Math.abs(dth) * Math.max(rx, ry)) / tol)));
    for (let i = 1; i <= n; i++) {
      const a = th1 + (dth * i) / n;
      const ex = rx * Math.cos(a), ey = ry * Math.sin(a);
      add(cp * ex - sp * ey + cx, sp * ex + cp * ey + cy);
    }
  };
  let i = 0;
  const n = () => t[i++];
  while (i < t.length) {
    if (typeof t[i] === 'string') { cmd = t[i]; i++; }
    if (!cmd) break;
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'Z') {
      if (cur) { cur.closed = true; x = sx; y = sy; cur = null; }
      lcx = lqx = null;
      cmd = null;
      continue;
    }
    if (typeof t[i] !== 'number') { cmd = null; continue; }
    if (C === 'M') {
      x = ox + n(); y = oy + n(); sx = x; sy = y; start(x, y);
      cmd = rel ? 'l' : 'L'; lcx = lqx = null; continue;
    }
    if (C === 'L') { x = ox + n(); y = oy + n(); add(x, y); lcx = lqx = null; continue; }
    if (C === 'H') { x = ox + n(); add(x, y); lcx = lqx = null; continue; }
    if (C === 'V') { y = oy + n(); add(x, y); lcx = lqx = null; continue; }
    if (C === 'C') {
      const x1 = ox + n(), y1 = oy + n(), x2 = ox + n(), y2 = oy + n(), x3 = ox + n(), y3 = oy + n();
      cubic(x1, y1, x2, y2, x3, y3); lcx = x2; lcy = y2; lqx = null; x = x3; y = y3; continue;
    }
    if (C === 'S') {
      const x1 = lcx === null ? x : 2 * x - lcx, y1 = lcy === null ? y : 2 * y - lcy;
      const x2 = ox + n(), y2 = oy + n(), x3 = ox + n(), y3 = oy + n();
      cubic(x1, y1, x2, y2, x3, y3); lcx = x2; lcy = y2; lqx = null; x = x3; y = y3; continue;
    }
    if (C === 'Q') {
      const x1 = ox + n(), y1 = oy + n(), x2 = ox + n(), y2 = oy + n();
      quad(x1, y1, x2, y2); lqx = x1; lqy = y1; lcx = null; x = x2; y = y2; continue;
    }
    if (C === 'T') {
      const x1 = lqx === null ? x : 2 * x - lqx, y1 = lqy === null ? y : 2 * y - lqy;
      const x2 = ox + n(), y2 = oy + n();
      quad(x1, y1, x2, y2); lqx = x1; lqy = y1; lcx = null; x = x2; y = y2; continue;
    }
    if (C === 'A') {
      const [a, ni] = arcArgs(t, i); i = ni;
      if (a.length < 7) break;
      const x2 = ox + a[5], y2 = oy + a[6];
      arc(a[0], a[1], a[2], a[3] ? 1 : 0, a[4] ? 1 : 0, x2, y2); x = x2; y = y2; lcx = lqx = null; continue;
    }
    i++;
  }
  // Drop duplicate consecutive points.
  return subs.map((s) => {
    const p = [];
    s.pts.forEach((q) => { const l = p[p.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 1e-6) p.push(q); });
    if (s.closed && p.length > 2) { const a = p[0], b = p[p.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) p.pop(); }
    return { pts: p, closed: s.closed };
  });
}

// ---------------------------------------------------------------- build
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const poly = (pts) => {
  const p = area(pts) < 0 ? pts.slice().reverse() : pts;
  return `M${p.map(([x, y]) => `${r2(x)} ${r2(y)}`).join(' L')} Z`;
};
// Positive (y-down clockwise) circle as 4 cubics.
const circ = (cx, cy, r) => {
  const k = r * K;
  return `M${r2(cx + r)} ${r2(cy)} C${r2(cx + r)} ${r2(cy + k)} ${r2(cx + k)} ${r2(cy + r)} ${r2(cx)} ${r2(cy + r)} C${r2(cx - k)} ${r2(cy + r)} ${r2(cx - r)} ${r2(cy + k)} ${r2(cx - r)} ${r2(cy)} C${r2(cx - r)} ${r2(cy - k)} ${r2(cx - k)} ${r2(cy - r)} ${r2(cx)} ${r2(cy - r)} C${r2(cx + k)} ${r2(cy - r)} ${r2(cx + r)} ${r2(cy - k)} ${r2(cx + r)} ${r2(cy)} Z`;
};
const circRev = (cx, cy, r) => {
  const k = r * K;
  return `M${r2(cx + r)} ${r2(cy)} C${r2(cx + r)} ${r2(cy - k)} ${r2(cx + k)} ${r2(cy - r)} ${r2(cx)} ${r2(cy - r)} C${r2(cx - k)} ${r2(cy - r)} ${r2(cx - r)} ${r2(cy - k)} ${r2(cx - r)} ${r2(cy)} C${r2(cx - r)} ${r2(cy + k)} ${r2(cx - k)} ${r2(cy + r)} ${r2(cx)} ${r2(cy + r)} C${r2(cx + k)} ${r2(cy + r)} ${r2(cx + r)} ${r2(cy + k)} ${r2(cx + r)} ${r2(cy)} Z`;
};

// Outline of a stroked polyline. Smooth runs become one seamless polygon
// (left offset forward + right offset back); sharp corners get a join
// piece (round circle / miter / bevel); open ends get caps.
export function strokeOutline(sub, w, cap = 'butt', join = 'miter', miterLimit = 4) {
  const h = w / 2;
  const pts0 = sub.pts;
  if (pts0.length === 1) {
    const [x, y] = pts0[0];
    if (cap === 'round') return circ(x, y, h);
    if (cap === 'square') return poly([[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]);
    return '';
  }
  const closed = sub.closed && pts0.length > 2;
  const N0 = pts0.length;
  const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l, l]; };
  const turnAt = (prev, v, next) => {
    const [ax, ay, la] = unit(prev, v), [bx, by, lb] = unit(v, next);
    return [Math.atan2(ax * by - ay * bx, ax * bx + ay * by), Math.min(la, lb)];
  };
  const isBreak = (i, P) => {
    const n = P.length;
    const [t, l] = turnAt(P[(i - 1 + n) % n], P[i], P[(i + 1) % n]);
    return Math.abs(t) > 0.3 || (Math.abs(t) > 1e-3 && l / Math.abs(t) < h * 1.05);
  };
  const parts = [];
  const joinPiece = (prev, P, next) => {
    const [ax, ay] = unit(prev, P), [bx, by] = unit(P, next);
    const n1 = [-ay, ax], n2 = [-by, bx];
    const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    if (Math.abs(turn) < 1e-4) return;
    const sgn = turn > 0 ? -1 : 1;
    const o1 = [P[0] + sgn * n1[0] * h, P[1] + sgn * n1[1] * h], o2 = [P[0] + sgn * n2[0] * h, P[1] + sgn * n2[1] * h];
    if (join === 'round') { parts.push(circ(P[0], P[1], h)); return; }
    if (join === 'miter') {
      const ml = 1 / Math.max(1e-6, Math.cos(turn / 2));
      if (ml <= miterLimit) {
        const bxn = n1[0] + n2[0], byn = n1[1] + n2[1], bl = Math.hypot(bxn, byn) || 1;
        parts.push(poly([P, o1, [P[0] + sgn * (bxn / bl) * h * ml, P[1] + sgn * (byn / bl) * h * ml], o2]));
        return;
      }
    }
    parts.push(poly([P, o1, o2]));
  };
  // Offset a run of points (open polyline) on both sides → one polygon.
  const runPoly = (R) => {
    const L = [], Rt = [];
    for (let i = 0; i < R.length; i++) {
      let nx, ny, sc = 1;
      if (i === 0) { const [dx, dy] = unit(R[0], R[1]); nx = -dy; ny = dx; }
      else if (i === R.length - 1) { const [dx, dy] = unit(R[i - 1], R[i]); nx = -dy; ny = dx; }
      else {
        const [ax, ay] = unit(R[i - 1], R[i]), [bx, by] = unit(R[i], R[i + 1]);
        const mx = -ay - by, my = ax + bx, ml = Math.hypot(mx, my) || 1;
        nx = mx / ml; ny = my / ml;
        const c = nx * -ay + ny * ax; sc = 1 / Math.max(0.5, c);
      }
      L.push([R[i][0] + nx * h * sc, R[i][1] + ny * h * sc]);
      Rt.push([R[i][0] - nx * h * sc, R[i][1] - ny * h * sc]);
    }
    return L.concat(Rt.reverse());
  };
  if (closed) {
    const breaks = [];
    for (let i = 0; i < N0; i++) if (isBreak(i, pts0)) breaks.push(i);
    if (!breaks.length) {
      // Seamless ring: outer positive, inner negative.
      const R = [pts0[N0 - 1], ...pts0, pts0[0]];
      const full = runPoly(R);
      const n = R.length;
      let A = full.slice(1, 1 + N0), B = full.slice(n).reverse().slice(1, 1 + N0);
      if (Math.abs(area(A)) < Math.abs(area(B))) [A, B] = [B, A];
      if (area(A) < 0) A = A.reverse();
      if (area(B) > 0) B = B.reverse();
      const sp = (q) => `M${q.map(([x, y]) => `${r2(x)} ${r2(y)}`).join(' L')} Z`;
      return `${sp(A)} ${sp(B)}`;
    }
    const P = [];
    for (let k = 0; k <= N0; k++) P.push(pts0[(breaks[0] + k) % N0]);
    const bset = new Set(breaks.map((b) => (b - breaks[0] + N0) % N0));
    let st = 0;
    for (let i = 1; i < P.length; i++) {
      if (i === P.length - 1 || bset.has(i)) { parts.push(poly(runPoly(P.slice(st, i + 1)))); st = i; }
    }
    breaks.forEach((b) => joinPiece(pts0[(b - 1 + N0) % N0], pts0[b], pts0[(b + 1) % N0]));
    return parts.join(' ');
  }
  const P = pts0.slice();
  if (cap === 'square') {
    const [ax, ay] = unit(P[1], P[0]); P[0] = [P[0][0] + ax * h, P[0][1] + ay * h];
    const [bx, by] = unit(P[N0 - 2], P[N0 - 1]); P[N0 - 1] = [P[N0 - 1][0] + bx * h, P[N0 - 1][1] + by * h];
  }
  let st = 0;
  for (let i = 1; i < N0; i++) {
    const brk = i < N0 - 1 && isBreak(i, P);
    if (brk || i === N0 - 1) { parts.push(poly(runPoly(P.slice(st, i + 1)))); if (brk) joinPiece(P[i - 1], P[i], P[i + 1]); st = i; }
  }
  if (cap === 'round') { parts.push(circ(pts0[0][0], pts0[0][1], h)); parts.push(circ(pts0[N0 - 1][0], pts0[N0 - 1][1], h)); }
  return parts.join(' ');
}

const rectPath = (x, y, w, hgt, rx, ry) => {
  rx = Math.min(rx, w / 2); ry = Math.min(ry, hgt / 2);
  if (rx <= 0 || ry <= 0) return `M${x} ${y} H${x + w} V${y + hgt} H${x} Z`;
  return `M${x + rx} ${y} H${x + w - rx} A${rx} ${ry} 0 0 1 ${x + w} ${y + ry} V${y + hgt - ry} A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + hgt} H${x + rx} A${rx} ${ry} 0 0 1 ${x} ${y + hgt - ry} V${y + ry} A${rx} ${ry} 0 0 1 ${x + rx} ${y} Z`;
};

function geometryD(el) {
  const g = (n) => parseFloat(el.getAttribute(n) || '0');
  switch (el.tagName.toLowerCase()) {
    case 'path': return el.getAttribute('d') || '';
    case 'rect': {
      let rx = el.getAttribute('rx'), ry = el.getAttribute('ry');
      rx = rx == null ? (ry == null ? 0 : parseFloat(ry)) : parseFloat(rx);
      ry = ry == null ? rx : parseFloat(ry);
      return rectPath(g('x'), g('y'), g('width'), g('height'), rx, ry);
    }
    case 'ellipse': { const cx = g('cx'), cy = g('cy'), rx = g('rx'), ry = g('ry'); return `M${cx + rx} ${cy} A${rx} ${ry} 0 1 1 ${cx - rx} ${cy} A${rx} ${ry} 0 1 1 ${cx + rx} ${cy} Z`; }
    case 'line': return `M${g('x1')} ${g('y1')} L${g('x2')} ${g('y2')}`;
    case 'polyline': case 'polygon': {
      const n = (el.getAttribute('points') || '').match(NUM) || [];
      let d = '';
      for (let i = 0; i + 1 < n.length; i += 2) d += `${i ? 'L' : 'M'}${n[i]} ${n[i + 1]} `;
      return el.tagName.toLowerCase() === 'polygon' ? `${d}Z` : d;
    }
    default: return '';
  }
}

// Effective presentation attribute (own attr, style, then ancestors).
function prop(el, name) {
  for (let e = el; e && e.getAttribute; e = e.parentNode) {
    const st = e.getAttribute('style');
    if (st) { const m = st.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`)); if (m) return m[1].trim(); }
    const v = e.getAttribute(name);
    if (v != null) return v;
  }
  return null;
}

const SHAPES = ['path', 'circle', 'rect', 'ellipse', 'line', 'polyline', 'polygon'];

export function expandStrokes(svg) {
  if (typeof DOMParser === 'undefined') return svg;
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length) return svg;
  const NS = 'http://www.w3.org/2000/svg';
  const els = [];
  SHAPES.forEach((t) => { const l = doc.getElementsByTagName(t); for (let i = 0; i < l.length; i++) els.push(l[i]); });
  els.forEach((el) => {
    if (el.closest && el.closest('defs, clipPath, mask, pattern, marker, symbol')) return;
    const stroke = prop(el, 'stroke');
    const w = parseFloat(prop(el, 'stroke-width') || '1');
    if (!stroke || stroke === 'none' || !(w > 0)) return;
    const cap = prop(el, 'stroke-linecap') || 'butt';
    const join = prop(el, 'stroke-linejoin') || 'miter';
    const ml = parseFloat(prop(el, 'stroke-miterlimit') || '4');
    const tag = el.tagName.toLowerCase();
    let d;
    if (tag === 'circle') {
      const cx = parseFloat(el.getAttribute('cx') || 0), cy = parseFloat(el.getAttribute('cy') || 0), r = parseFloat(el.getAttribute('r') || 0);
      d = r - w / 2 > 1e-6 ? `${circ(cx, cy, r + w / 2)} ${circRev(cx, cy, r - w / 2)}` : circ(cx, cy, r + w / 2);
    } else {
      const subs = flattenPath(geometryD(el), Math.max(0.05, w * 0.12));
      d = subs.map((s) => strokeOutline(s, w, cap, join, ml)).filter(Boolean).join(' ');
    }
    const out = doc.createElementNS(NS, 'path');
    out.setAttribute('d', d);
    out.setAttribute('fill', stroke);
    out.setAttribute('fill-rule', 'nonzero');
    const so = prop(el, 'stroke-opacity');
    if (so && so !== '1') out.setAttribute('fill-opacity', so);
    ['opacity', 'transform', 'filter', 'clip-path', 'mask'].forEach((a) => { const v = el.getAttribute(a); if (v) out.setAttribute(a, v); });
    // Keep the fill part (stroke removed), then the outline above it.
    const fill = prop(el, 'fill');
    const keepFill = fill !== 'none';
    ['stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-opacity', 'stroke-miterlimit'].forEach((a) => el.removeAttribute(a));
    el.setAttribute('stroke', 'none');
    if (el.nextSibling) el.parentNode.insertBefore(out, el.nextSibling); else el.parentNode.appendChild(out);
    if (!keepFill) el.parentNode.removeChild(el);
  });
  return new XMLSerializer().serializeToString(doc);
}
