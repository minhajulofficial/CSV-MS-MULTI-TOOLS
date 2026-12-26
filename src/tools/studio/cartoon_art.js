// Cartoon Story Maker — drawing engine: flat 2D characters, backgrounds, lighting, info graphics.
// World space is 1600×900; characters stand with their feet on y = GROUND.
export const WW = 1600;
export const WH = 900;
export const GROUND = 790;
const INK = '#2a1d14';
const LW = 4;

// ─────────────────────────── characters ───────────────────────────
export const SKINS = ['#f6d3b3', '#eec39a', '#e0ac7e', '#c98e5f', '#a8713f', '#7d4e2a'];
export const HAIR = ['short', 'side', 'curly', 'spiky', 'bald', 'long', 'bun', 'braid', 'hijab', 'ghost'];
export const OUTFITS = ['shirt', 'tshirt', 'panjabi', 'vest', 'suit', 'sari', 'kameez', 'burka', 'frock', 'school'];
export const BOTTOMS = ['lungi', 'pants', 'shorts', 'pajama'];
export const EXPR = ['neutral', 'happy', 'laugh', 'sad', 'cry', 'angry', 'surprised', 'scared', 'worried', 'thinking', 'sleepy', 'creepy'];
export const POSES = ['idle', 'talk', 'point', 'wave', 'think', 'hips', 'handsUp', 'shrug', 'pray', 'phone', 'cry', 'arms', 'run', 'sit', 'lie', 'bag', 'umbrella'];
// Viseme mouth shapes (Phase 2 step-ক): বন্ধ/অর্ধেক/খোলা/গোল/দাঁত-দেখা/চওড়া।
export const MOUTHS = ['closed', 'half', 'open', 'round', 'teeth', 'wide'];
// Deterministic shape picker: same (level, t, seed) always gives the same
// shape, so preview and export lip-sync match frame for frame. Silent or
// near-silent audio closes the mouth; louder bands open wider and cycle
// through round/wide/teeth shapes on ~110ms slots for speech variety.
export function mouthShapeFor(level, t, seed = 0) {
  const lv = Math.max(0, Math.min(1, level || 0));
  if (lv <= 0.08) return 'closed';
  const slot = Math.floor((t || 0) / 0.11);
  const h = Math.abs(Math.sin(slot * 127.1 + seed * 311.7) * 43758.5453) % 1;
  if (lv < 0.32) return h < 0.55 ? 'half' : h < 0.85 ? 'teeth' : 'closed';
  if (lv < 0.65) return h < 0.4 ? 'open' : h < 0.65 ? 'half' : h < 0.85 ? 'teeth' : 'wide';
  return h < 0.45 ? 'open' : h < 0.72 ? 'round' : 'wide';
}
export const AGES = ['child', 'teen', 'adult', 'old'];

export const newChar = (o = {}) => ({
  rig: 'round', id: `c${Math.random().toString(36).slice(2, 8)}`, name: 'Character', age: 'adult', female: false, skin: SKINS[1], hair: 'short', hairColor: '#1b1410',
  outfit: 'shirt', top: '#e9e4d8', bottom: 'lungi', bottomColor: '#3e5c8a', glasses: false, beard: 'none', gamcha: 'none', bindi: false, ghost: false, ...o,
});

export const DEMO_CHARS = () => [
  newChar({ id: 'abba', name: 'আব্বা', age: 'old', skin: SKINS[1], hair: 'bald', hairColor: '#e9e9e9', outfit: 'vest', top: '#eee4cc', bottom: 'lungi', bottomColor: '#4f7a4a', beard: 'mustache', gamcha: 'head', glasses: true }),
  newChar({ id: 'amma', name: 'আম্মা', age: 'old', female: true, skin: SKINS[1], hair: 'bun', hairColor: '#cfcfcf', outfit: 'sari', top: '#6b7a3c' }),
  newChar({ id: 'rafi', name: 'রাফি', age: 'adult', skin: SKINS[2], hair: 'side', outfit: 'shirt', top: '#eef3f7', bottom: 'lungi', bottomColor: '#38548a' }),
  newChar({ id: 'mitu', name: 'মিতু', age: 'child', female: true, skin: SKINS[1], hair: 'braid', outfit: 'frock', top: '#d9607e' }),
];

const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const fillStroke = (c, fill, lw = LW) => { c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); let r = (n >> 16) & 255; let g = (n >> 8) & 255; let b = n & 255; r = Math.max(0, Math.min(255, Math.round(r * k))); g = Math.max(0, Math.min(255, Math.round(g * k))); b = Math.max(0, Math.min(255, Math.round(b * k))); return `rgb(${r},${g},${b})`; };
const seedOf = (s) => { let h = 7; for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 9973; return h / 9973; };

let STICK = false;
function limb(c, x1, y1, x2, y2, color, w) { if (STICK) { c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = 7; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); return; } c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = w + LW * 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.strokeStyle = color; c.lineWidth = w; c.stroke(); }
function arm(c, S0, E, H, sleeve, skin, len) {
  if (STICK) len = 0;
  if (E) { limb(c, S0[0], S0[1], E[0], E[1], skin, 9); limb(c, E[0], E[1], H[0], H[1], skin, 9); if (len > 0) { limb(c, S0[0], S0[1], E[0], E[1], sleeve, 13); if (len > 0.55) { const k = Math.min(1, (len - 0.5) * 2); limb(c, E[0], E[1], E[0] + (H[0] - E[0]) * k, E[1] + (H[1] - E[1]) * k, sleeve, 13); } } }
  else { limb(c, S0[0], S0[1], H[0], H[1], skin, 9); if (len > 0) limb(c, S0[0], S0[1], S0[0] + (H[0] - S0[0]) * len, S0[1] + (H[1] - S0[1]) * len, sleeve, 13); }
  c.beginPath(); c.arc(H[0], H[1], 6.5, 0, Math.PI * 2); fillStroke(c, skin, 3);
}

// Draws one character. st = { expr, pose, talk(0..1), blink(bool), dir(1|-1), t, walk(0..1 phase or null), bob }
export function drawChar(c, ch, x, y, scale, st) {
  const age = ch.age; const kAge = age === 'child' ? 0.7 : age === 'teen' ? 0.88 : age === 'old' ? 0.96 : 1;
  const s = scale * kAge; const t = st.t || 0; const dir = st.dir || 1; STICK = ch.rig === 'stick';
  c.save(); c.translate(x, y); c.scale(s, s);
  const skin = ch.ghost ? '#d9dde0' : STICK ? '#fbfaf3' : ch.skin; const R = age === 'child' ? 66 : 62; const female = ch.female;
  const breathe = Math.sin(t * 2.1 + seedOf(ch.id) * 6) * 1.4;
  const ps0 = st.pose || 'idle'; const sit = ps0 === 'sit'; const lie = ps0 === 'lie'; const run = ps0 === 'run';
  const longDress = ['sari', 'kameez', 'burka', 'frock'].includes(ch.outfit); const legH = 92; const hipY = sit ? -54 : -legH; const torsoH = age === 'child' ? 78 : 98; const topY = hipY - torsoH + breathe;
  const runPh = run ? (t * 2.3) % 1 : 0; const sway = run ? Math.sin(runPh * Math.PI * 2) : st.walk != null ? Math.sin(st.walk * Math.PI * 2) : 0;
  // shadow
  c.fillStyle = 'rgba(0,0,0,.16)'; c.beginPath(); c.ellipse(lie ? dir * 130 : 0, 4, lie ? 190 : 46, 9, 0, 0, Math.PI * 2); c.fill();
  if (lie) { c.beginPath(); c.ellipse(dir * 232, -30, 88, 28, 0, 0, Math.PI * 2); fillStroke(c, '#bcd9ea', 3); c.strokeStyle = '#7fb3d9'; c.lineWidth = 4; c.beginPath(); c.moveTo(dir * 232 - 78, -30); c.lineTo(dir * 232 + 78, -30); c.stroke(); c.rotate(dir * 1.38); }
  if (run) { c.translate(0, -Math.abs(Math.cos(runPh * Math.PI * 2)) * 13); c.rotate(dir * 0.1); }
  if (sit && !longDress) { c.fillStyle = '#8a5a36'; rr(c, -54, -60, 108, 13, 4); fillStroke(c, '#8a5a36', 3); c.fillRect(-46, -47, 11, 47); c.fillRect(35, -47, 11, 47); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(-46, -47, 11, 47); c.strokeRect(35, -47, 11, 47); }
  // legs
  const legC = longDress ? skin : ch.bottom === 'lungi' || ch.bottom === 'shorts' ? skin : ch.bottomColor;
  const lx = 13; const step = sway * 16; let feet = [[-lx - step, -1], [lx + step, -1]];
  if (run) {
    const co = Math.cos(runPh * Math.PI * 2);
    const f1 = [-lx + sway * 40, -6 - Math.max(0, co) * 30]; const f2 = [lx - sway * 40, -6 - Math.max(0, -co) * 30];
    [[-lx, f1], [lx, f2]].forEach(([hx, f]) => { const kx = (hx + f[0]) / 2 + dir * 20; const ky = (hipY + 10 + f[1]) / 2 - 6; limb(c, hx, hipY + 10, kx, ky, legC, 13); limb(c, kx, ky, f[0], f[1], legC, 12); });
    feet = [[f1[0], f1[1] + 5], [f2[0], f2[1] + 5]];
  } else if (sit) {
    [[-lx, -35], [lx, 35]].forEach(([hx, kx]) => { limb(c, hx, hipY + 8, kx, -46, legC, 13); limb(c, kx, -46, kx, -6, legC, 12); });
    feet = [[-35, -1], [35, -1]];
  } else { limb(c, -lx, hipY + 10, -lx - step, -6, legC, 13); limb(c, lx, hipY + 10, lx + step, -6, legC, 13); }
  c.fillStyle = '#3b2a20'; feet.forEach(([fx, fy]) => { c.beginPath(); c.ellipse(fx + 6 * dir, fy, 13, 6.5, 0, 0, Math.PI * 2); c.fill(); });
  // bottoms
  if (!longDress && sit) { rr(c, -31, hipY - 8, 62, 34, 8); fillStroke(c, ch.bottomColor); }
  else if (!longDress) {
    if (ch.bottom === 'lungi') { c.beginPath(); c.moveTo(-30, hipY - 4); c.lineTo(30, hipY - 4); c.lineTo(run ? 30 : 34, run ? -48 : -26); c.lineTo(run ? -30 : -34, run ? -48 : -26); c.closePath(); fillStroke(c, ch.bottomColor); c.save(); c.clip(); c.strokeStyle = shade(ch.bottomColor, 1.35); c.lineWidth = 3; for (let i = -40; i < 40; i += 14) { c.beginPath(); c.moveTo(i, hipY); c.lineTo(i, -20); c.stroke(); } for (let j = hipY + 8; j < -20; j += 14) { c.beginPath(); c.moveTo(-40, j); c.lineTo(40, j); c.stroke(); } c.restore(); }
    else if (ch.bottom === 'shorts') { c.beginPath(); c.moveTo(-28, hipY - 4); c.lineTo(28, hipY - 4); c.lineTo(31, hipY + 38); c.lineTo(-31, hipY + 38); c.closePath(); fillStroke(c, ch.bottomColor); }
    else { rr(c, -27, hipY - 6, 54, 22, 6); fillStroke(c, ch.bottomColor); }
  }
  // torso / dress
  const top = ch.ghost ? '#e8ebee' : ch.top; const sh = STICK ? 24 : 30; const sleeveLen = ['vest'].includes(ch.outfit) ? 0 : ch.outfit === 'tshirt' || ch.outfit === 'frock' || ch.outfit === 'school' ? 0.38 : 0.62;
  if (longDress) {
    const hem = ch.outfit === 'frock' ? -34 : -10; const wid = ch.outfit === 'frock' ? 40 : 34;
    c.beginPath(); c.moveTo(-sh + 2, topY + 8); c.quadraticCurveTo(0, topY - 4, sh - 2, topY + 8); c.lineTo(wid, hem); c.quadraticCurveTo(0, hem + 6, -wid, hem); c.closePath(); fillStroke(c, top);
    if (ch.outfit === 'sari') { c.save(); c.clip(); c.fillStyle = shade(top, 1.25); c.beginPath(); c.moveTo(-sh, topY); c.lineTo(-sh + 22, topY); c.lineTo(sh + 6, hipY + 30); c.lineTo(sh + 6, hipY + 52); c.closePath(); c.fill(); c.strokeStyle = '#d8b44a'; c.lineWidth = 4; c.beginPath(); c.moveTo(-wid, hem - 6); c.lineTo(wid, hem - 6); c.stroke(); c.restore(); }
    if (ch.outfit === 'kameez') { c.strokeStyle = shade(top, 0.8); c.lineWidth = 3; c.beginPath(); c.moveTo(-14, topY + 4); c.lineTo(14, topY + 4); c.stroke(); }
    if (ch.outfit === 'burka') { c.save(); c.clip(); c.fillStyle = shade(top, 0.85); c.fillRect(-4, topY, 8, -topY); c.restore(); }
  } else {
    const bodyBottom = ch.outfit === 'panjabi' ? hipY + 44 : hipY + 6;
    c.beginPath(); c.moveTo(-sh, topY + 10); c.quadraticCurveTo(-sh, topY, -sh + 10, topY); c.lineTo(sh - 10, topY); c.quadraticCurveTo(sh, topY, sh, topY + 10); c.lineTo(sh - 2, bodyBottom); c.lineTo(-sh + 2, bodyBottom); c.closePath(); fillStroke(c, top);
    c.save(); c.clip(); c.fillStyle = 'rgba(0,0,0,.10)'; c.fillRect(sh * 0.35 * dir - (dir < 0 ? sh : 0), topY, sh, bodyBottom - topY);
    if (ch.outfit === 'shirt' || ch.outfit === 'school') { c.strokeStyle = shade(top, 0.75); c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, topY + 8); c.lineTo(0, bodyBottom); c.stroke(); c.fillStyle = shade(top, 0.75); for (let i = 0; i < 4; i += 1) { c.beginPath(); c.arc(4, topY + 22 + i * 18, 2.2, 0, Math.PI * 2); c.fill(); } c.fillStyle = shade(top, 0.9); c.beginPath(); c.moveTo(-12, topY); c.lineTo(0, topY + 14); c.lineTo(12, topY); c.closePath(); c.fill(); }
    if (ch.outfit === 'panjabi') { c.strokeStyle = shade(top, 0.75); c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, topY + 4); c.lineTo(0, topY + 40); c.stroke(); }
    if (ch.outfit === 'vest') { c.fillStyle = skin; c.beginPath(); c.moveTo(-14, topY - 2); c.quadraticCurveTo(0, topY + 22, 14, topY - 2); c.fill(); }
    if (ch.outfit === 'suit') { c.fillStyle = '#f4f4f4'; c.beginPath(); c.moveTo(-10, topY); c.lineTo(0, topY + 40); c.lineTo(10, topY); c.fill(); c.fillStyle = '#b3262e'; c.beginPath(); c.moveTo(-4, topY + 6); c.lineTo(4, topY + 6); c.lineTo(3, topY + 40); c.lineTo(0, topY + 46); c.lineTo(-3, topY + 40); c.closePath(); c.fill(); }
    c.restore();
  }
  if (ch.gamcha === 'shoulder') { c.save(); c.fillStyle = '#c7323a'; c.beginPath(); c.moveTo(-sh + 2, topY + 4); c.lineTo(-sh + 18, topY - 2); c.lineTo(-6, hipY + 10); c.lineTo(-18, hipY + 14); c.closePath(); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; for (let i = 0; i < 4; i += 1) { c.beginPath(); c.moveTo(-sh + 4 + i * 4, topY + 6 + i * 22); c.lineTo(-sh + 18 + i * 4, topY + i * 22); c.stroke(); } c.restore(); }
  if (ps0 === 'bag') { const bx = dir * (sh + 6); c.strokeStyle = '#5a3a24'; c.lineWidth = 7; c.beginPath(); c.moveTo(dir * (-sh + 6), topY + 8); c.lineTo(bx + dir * 16, hipY + 16); c.stroke(); rr(c, Math.min(bx, bx + dir * 46), hipY + 10, 46, 54, 9); fillStroke(c, '#2a7a8c'); rr(c, Math.min(bx, bx + dir * 46), hipY + 10, 46, 20, 9); fillStroke(c, '#1f5c6a', 3); c.fillStyle = '#d8b44a'; c.beginPath(); c.arc(bx + dir * 23, hipY + 34, 5, 0, Math.PI * 2); c.fill(); }
  // arms by pose (unmirrored: the "r" arm is the active one on the side the character faces)
  const sy = topY + 14; const ps = st.pose || 'idle'; const wv = Math.sin(t * 7) * 12;
  const chinY = topY - 4; const swingA = st.walk != null ? sway * 14 : 0;
  const A = {
    idle: { l: [-sh - 8 - swingA, hipY + 6], r: [sh + 8 + swingA, hipY + 6] },
    point: { l: [-sh - 8, hipY + 6], r: [sh + 70, sy - 4] },
    wave: { l: [-sh - 8, hipY + 6], re: [sh + 34, sy + 18], r: [sh + 46 + wv * 0.3, sy - 52 + wv * 0.4] },
    think: { l: [-sh - 8, hipY + 6], re: [sh + 16, sy + 46], r: [14, chinY], front: 'r' },
    hips: { le: [-sh - 30, sy + 38], l: [-sh + 2, hipY - 4], re: [sh + 30, sy + 38], r: [sh - 2, hipY - 4] },
    handsUp: { le: [-sh - 34, sy - 6], l: [-sh - 54, sy - 66], re: [sh + 34, sy - 6], r: [sh + 54, sy - 66] },
    pray: { le: [-sh - 4, sy + 52], l: [-5, sy + 22], re: [sh + 4, sy + 52], r: [5, sy + 22], front: 'both' },
    phone: { l: [-sh - 8, hipY + 6], re: [sh + 22, sy + 40], r: [R * 0.82, topY - R * 0.72], front: 'r' },
    arms: { le: [-sh - 8, sy + 46], l: [sh - 4, sy + 34], re: [sh + 8, sy + 50], r: [-sh + 4, sy + 40], front: 'both' },
    talk: { l: [-sh - 8, hipY + 6], re: [sh + 18, sy + 44], r: [sh + 40, sy + 8 + Math.sin(t * 5) * 6] },
    shrug: { le: [-sh - 22, sy + 34], l: [-sh - 44, sy + 6], re: [sh + 22, sy + 34], r: [sh + 44, sy + 6] },
    cry: { l: [-sh - 8, hipY + 6], re: [sh + 10, sy + 40], r: [R * 0.3, topY - R * 0.62], front: 'r' },
    run: { le: [-sh - 28, sy + 34], l: [-sh + 4 + sway * 26, sy + 30 - sway * 8], re: [sh + 28, sy + 34], r: [sh - 4 - sway * 26, sy + 30 + sway * 8] },
    sit: { le: [-sh - 26, sy + 40], l: [-34, -50], re: [sh + 26, sy + 40], r: [34, -50] },
    lie: { l: [-sh - 8, hipY + 6], r: [sh + 8, hipY + 6] },
    bag: { l: [-sh - 8, hipY + 6], re: [sh + 22, sy + 42], r: [6, sy + 30], front: 'r' },
    umbrella: { l: [-sh - 8, hipY + 6], re: [sh + 30, sy + 30], r: [sh + 36, sy - 34], front: 'r' },
  }[ps] || { l: [-sh - 8, hipY + 6], r: [sh + 8, hipY + 6] };
  const sleeve = longDress ? (ch.outfit === 'sari' ? skin : top) : top; const sl = ch.outfit === 'sari' ? 0.25 : sleeveLen;
  const m = (q) => (q ? [q[0] * dir, q[1]] : null);
  const drawArm = (side) => { const sh0 = side === 'l' ? [-sh + 3, sy] : [sh - 3, sy]; const S0 = m(sh0); const E = m(A[`${side}e`]); const Hh = m(A[side]); arm(c, S0, E, Hh, sleeve, skin, sl); if (side === 'r' && ps === 'phone') { c.save(); c.translate(Hh[0], Hh[1]); rr(c, -8, -18, 16, 30, 3); fillStroke(c, '#222', 2.5); c.restore(); } };
  const front = A.front;
  if (front !== 'both') { drawArm('l'); if (front !== 'r') drawArm('r'); }
  // neck + head
  const hy = topY - R + 10 + (st.talk ? Math.sin(t * 9) * 0.8 : 0); const nod = st.nod ? Math.sin(t * 5) * 2.5 : 0;
  c.save(); c.translate(0, hy + nod);
  const hairC = ch.ghost ? '#0b0b0d' : ch.hairColor;
  // hair behind
  if (ch.hair === 'long' || ch.hair === 'ghost') { c.beginPath(); c.moveTo(-R - 4, -10); c.quadraticCurveTo(-R - 10, R * (ch.hair === 'ghost' ? 2.1 : 1.3), -R * 0.4, R * (ch.hair === 'ghost' ? 2.2 : 1.35)); c.lineTo(R * 0.4, R * (ch.hair === 'ghost' ? 2.2 : 1.35)); c.quadraticCurveTo(R + 10, R * (ch.hair === 'ghost' ? 2.1 : 1.3), R + 4, -10); c.closePath(); fillStroke(c, hairC); }
  if (ch.hair === 'braid') { for (let i = 0; i < 5; i += 1) { c.beginPath(); c.ellipse(R * 0.82, R * 0.2 + i * 17, 9, 11, 0, 0, Math.PI * 2); fillStroke(c, hairC, 3); } }
  if (ch.hair === 'hijab') { c.beginPath(); c.moveTo(-R - 12, 0); c.quadraticCurveTo(-R - 18, R * 1.45, -R * 0.2, R * 1.55); c.lineTo(R * 0.2, R * 1.55); c.quadraticCurveTo(R + 18, R * 1.45, R + 12, 0); c.closePath(); fillStroke(c, ch.top === '#e9e4d8' ? '#6d3f5c' : shade(ch.top, 0.85)); }
  // ears + head
  [-1, 1].forEach((e) => { c.beginPath(); c.ellipse(e * (R - 2), 8, 10, 14, 0, 0, Math.PI * 2); fillStroke(c, skin, 3); });
  c.beginPath(); c.ellipse(0, 0, R, R * 0.98, 0, 0, Math.PI * 2); fillStroke(c, skin);
  c.save(); c.beginPath(); c.ellipse(0, 0, R - 2, R * 0.98 - 2, 0, 0, Math.PI * 2); c.clip(); c.fillStyle = 'rgba(120,60,20,.10)'; c.beginPath(); c.ellipse(-dir * R * 0.55, R * 0.25, R * 0.9, R * 1.1, 0, 0, Math.PI * 2); c.rect(-R * 2, -R * 2, R * 4, R * 4); c.fill('evenodd'); c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.ellipse(-dir * R * 0.35, -R * 0.45, R * 0.35, R * 0.2, -0.4 * dir, 0, Math.PI * 2); c.fill(); c.restore();
  if (age === 'old' && !ch.ghost) { c.strokeStyle = shade(skin, 0.72); c.lineWidth = 2.2; [[-14, -30], [-10, -22]].forEach(([dx, dy]) => { c.beginPath(); c.moveTo(dx, dy); c.quadraticCurveTo(0, dy - 4, -dx, dy); c.stroke(); }); [-1, 1].forEach((e) => { c.beginPath(); c.moveTo(e * R * 0.5, R * 0.28); c.quadraticCurveTo(e * R * 0.58, R * 0.42, e * R * 0.5, R * 0.55); c.stroke(); }); }
  // hair front
  c.save(); c.beginPath(); c.ellipse(0, 0, R + 1, R * 0.98 + 1, 0, 0, Math.PI * 2); c.clip();
  c.fillStyle = hairC;
  if (ch.hair === 'short' || ch.hair === 'side' || ch.hair === 'long' || ch.hair === 'bun' || ch.hair === 'braid' || ch.hair === 'spiky') { c.beginPath(); c.moveTo(-R - 2, -2); c.quadraticCurveTo(-R, -R * 1.15, 0, -R * 1.02); c.quadraticCurveTo(R, -R * 1.15, R + 2, -2); if (ch.hair === 'side') { c.quadraticCurveTo(R * 0.6, -R * 0.62, -R * 0.2, -R * 0.48); c.quadraticCurveTo(-R * 0.7, -R * 0.4, -R - 2, -2); } else if (female) { c.quadraticCurveTo(R * 0.55, -R * 0.5, 0, -R * 0.62); c.quadraticCurveTo(-R * 0.55, -R * 0.5, -R - 2, -2); } else { c.quadraticCurveTo(R * 0.3, -R * 0.62, -R * 0.1, -R * 0.55); c.quadraticCurveTo(-R * 0.7, -R * 0.5, -R - 2, -2); } c.fill(); }
  if (ch.hair === 'curly') { for (let i = 0; i < 11; i += 1) { const a = Math.PI + (i / 10) * Math.PI; c.beginPath(); c.arc(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86 + 4, 17, 0, Math.PI * 2); c.fill(); } }
  if (ch.hair === 'bald') { c.beginPath(); c.ellipse(-R + 6, 2, 12, 22, 0.2, 0, Math.PI * 2); c.ellipse(R - 6, 2, 12, 22, -0.2, 0, Math.PI * 2); c.fill(); }
  if (ch.hair === 'ghost') { c.beginPath(); c.moveTo(-R - 2, R); c.lineTo(-R - 2, -R); c.lineTo(R + 2, -R); c.lineTo(R + 2, R); c.lineTo(R * 0.58, R); c.quadraticCurveTo(R * 0.5, -R * 0.4, 0, -R * 0.62); c.quadraticCurveTo(-R * 0.5, -R * 0.4, -R * 0.58, R); c.closePath(); c.fill(); }
  if (ch.hair === 'hijab') { c.fillStyle = ch.top === '#e9e4d8' ? '#6d3f5c' : shade(ch.top, 0.85); c.beginPath(); c.rect(-R - 4, -R - 4, R * 2 + 8, R * 2 + 8); c.ellipse(0, 6, R * 0.74, R * 0.8, 0, 0, Math.PI * 2, true); c.fill('evenodd'); }
  c.restore();
  if (ch.hair === 'spiky') { c.fillStyle = hairC; c.beginPath(); for (let i = 0; i < 7; i += 1) { const a = Math.PI * 1.1 + (i / 6) * Math.PI * 0.8; c.moveTo(Math.cos(a - 0.12) * R * 0.92, Math.sin(a - 0.12) * R * 0.92); c.lineTo(Math.cos(a) * R * 1.28, Math.sin(a) * R * 1.28); c.lineTo(Math.cos(a + 0.12) * R * 0.92, Math.sin(a + 0.12) * R * 0.92); } c.fill(); }
  if (ch.hair === 'bun') { c.beginPath(); c.arc(0, -R * 1.02, 20, 0, Math.PI * 2); fillStroke(c, hairC, 3); }
  if (['short', 'side', 'curly', 'long', 'bun', 'braid', 'spiky', 'ghost'].includes(ch.hair)) { c.beginPath(); c.ellipse(0, 0, R, R * 0.98, 0, Math.PI * 1.05, Math.PI * 1.95); c.lineWidth = LW; c.strokeStyle = INK; c.stroke(); }
  if (ch.gamcha === 'head') { c.save(); c.beginPath(); c.ellipse(0, -R * 0.55, R * 1.02, 15, 0, 0, Math.PI * 2); c.fillStyle = '#d23b3f'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); c.clip(); c.strokeStyle = '#ffffff'; c.lineWidth = 3; for (let i = -R; i < R; i += 12) { c.beginPath(); c.moveTo(i, -R * 0.55 - 15); c.lineTo(i + 6, -R * 0.55 + 15); c.stroke(); } c.restore(); c.beginPath(); c.moveTo(R * 0.9, -R * 0.5); c.lineTo(R * 1.25, -R * 0.62); c.lineTo(R * 1.18, -R * 0.36); c.closePath(); fillStroke(c, '#d23b3f', 3); }
  drawFace(c, ch, R, st, skin);
  c.restore();
  if (front === 'both') { drawArm('l'); drawArm('r'); } else if (front === 'r') drawArm('r');
  if (ps0 === 'umbrella') { const hx = dir * (sh + 36); const hyy = sy - 34; const tx = dir * (sh + 44); const ty = topY - R - 52; c.strokeStyle = INK; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(hx, hyy + 16); c.lineTo(tx, ty); c.stroke(); c.beginPath(); c.arc(hx - dir * 8, hyy + 16, 8, 0, Math.PI); c.stroke(); for (let i = 0; i < 6; i += 1) { const a0 = Math.PI + (i / 6) * Math.PI; const a1 = Math.PI + ((i + 1) / 6) * Math.PI; c.beginPath(); c.moveTo(tx, ty); c.arc(tx, ty, 108, a0, a1); c.closePath(); fillStroke(c, i % 2 ? '#f4f1ea' : '#d23b3f', 3); } c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx, ty - 112); c.stroke(); }
  c.restore();
  if (lie) { const th = 1.38; const hd = -(hy + nod); return { headX: x + dir * Math.sin(th) * hd * s, headY: y - Math.cos(th) * hd * s, top: y - Math.cos(th) * (hd + R) * s, R: R * s }; }
  return { headX: x, headY: y + (hy + nod) * s, top: y + (hy - R) * s, R: R * s };
}

function drawFace(c, ch, R, st, skin) {
  const e = st.expr || 'neutral'; const dir = st.dir || 1; const ex = R * 0.34; const ey = 2; const look = dir * 2.5 + (e === 'thinking' ? 3 : 0);
  const creepy = e === 'creepy';
  // eyes
  [-1, 1].forEach((side) => {
    const cx = side * ex; c.save();
    if (st.blink || e === 'sleepy' || e === 'laugh') { c.strokeStyle = INK; c.lineWidth = 3.5; c.beginPath(); if (e === 'laugh') { c.moveTo(cx - 11, ey + 4); c.quadraticCurveTo(cx, ey - 8, cx + 11, ey + 4); } else { c.moveTo(cx - 11, ey); c.quadraticCurveTo(cx, ey + 6, cx + 11, ey); } c.stroke(); c.restore(); return; }
    const big = e === 'surprised' || e === 'scared' ? 1.22 : creepy ? 1.3 : 1;
    if (creepy) { c.fillStyle = 'rgba(40,20,30,.45)'; c.beginPath(); c.ellipse(cx, ey, 19, 21, 0, 0, Math.PI * 2); c.fill(); }
    c.beginPath(); c.ellipse(cx, ey, 12 * big, 14 * big, 0, 0, Math.PI * 2); fillStroke(c, '#ffffff', 3);
    c.fillStyle = creepy ? '#7a0d12' : '#1d1410'; c.beginPath(); c.arc(cx + look, ey + 2, (e === 'scared' ? 4 : 6) * (creepy ? 0.8 : 1), 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(cx + look + 2, ey - 1, 1.8, 0, Math.PI * 2); c.fill();
    // lids
    c.fillStyle = skin; c.strokeStyle = INK; c.lineWidth = 3;
    if (e === 'sad' || e === 'cry' || e === 'worried') { c.beginPath(); c.moveTo(cx - 14, ey - 16); c.lineTo(cx + 14, ey - 16); c.lineTo(cx + 14, ey - 6 + side * 5); c.lineTo(cx - 14, ey - 6 - side * 5); c.closePath(); c.fill(); c.beginPath(); c.moveTo(cx - 13, ey - 6 - side * 5); c.lineTo(cx + 13, ey - 6 + side * 5); c.stroke(); }
    if (e === 'angry') { c.beginPath(); c.moveTo(cx - 14, ey - 16); c.lineTo(cx + 14, ey - 16); c.lineTo(cx + 14, ey - 4 - side * 6); c.lineTo(cx - 14, ey - 4 + side * 6); c.closePath(); c.fill(); c.beginPath(); c.moveTo(cx - 13, ey - 4 + side * 6); c.lineTo(cx + 13, ey - 4 - side * 6); c.stroke(); }
    if (e === 'neutral' || e === 'thinking') { c.beginPath(); c.moveTo(cx - 13, ey - 3); c.quadraticCurveTo(cx, ey - 9, cx + 13, ey - 3); c.lineTo(cx + 13, ey - 16); c.lineTo(cx - 13, ey - 16); c.closePath(); c.fill(); c.beginPath(); c.moveTo(cx - 12, ey - 4); c.quadraticCurveTo(cx, ey - 9, cx + 12, ey - 4); c.stroke(); }
    c.restore();
  });
  // brows
  c.strokeStyle = ch.age === 'old' ? '#9a9a9a' : INK; c.lineWidth = 4; c.lineCap = 'round';
  const bY = ey - 24; const bA = { angry: 7, sad: -6, cry: -6, worried: -7, surprised: 0, scared: -4, thinking: 3, creepy: 6 }[e] || 0; const lift = e === 'surprised' || e === 'scared' ? -7 : 0;
  // outer end of each brow at bY - bA/2, inner end at bY + bA/2 (positive bA = angry V shape)
  [-1, 1].forEach((side) => { c.beginPath(); c.moveTo(side * (ex + 11), bY + lift - bA * 0.5); c.lineTo(side * (ex - 11), bY + lift + bA * 0.5); c.stroke(); });
  if (ch.glasses) { c.strokeStyle = INK; c.lineWidth = 3; [-1, 1].forEach((side) => { c.beginPath(); c.arc(side * ex, ey, 17, 0, Math.PI * 2); c.stroke(); }); c.beginPath(); c.moveTo(-ex + 17, ey - 2); c.quadraticCurveTo(0, ey - 8, ex - 17, ey - 2); c.stroke(); }
  // nose
  c.strokeStyle = shade(skin, 0.62); c.lineWidth = 3; c.beginPath(); c.moveTo(dir * 3, ey + 16); c.quadraticCurveTo(dir * 9, ey + 26, dir * 1, ey + 28); c.stroke();
  if (ch.female || ch.age === 'child') { c.fillStyle = 'rgba(235,110,110,.25)'; [-1, 1].forEach((side) => { c.beginPath(); c.ellipse(side * R * 0.55, ey + 26, 9, 5, 0, 0, Math.PI * 2); c.fill(); }); }
  if (ch.bindi) { c.fillStyle = '#c0172a'; c.beginPath(); c.arc(0, ey - 30, 3.5, 0, Math.PI * 2); c.fill(); }
  // mouth
  const my = R * 0.52; const talk = Math.max(0, Math.min(1, st.talk || 0)); c.lineWidth = 3.5; c.strokeStyle = INK; c.lineCap = 'round';
  if (ch.beard === 'beard' || ch.beard === 'white') { c.fillStyle = ch.beard === 'white' ? '#ececec' : ch.hairColor; c.beginPath(); c.moveTo(-R * 0.82, R * 0.1); c.quadraticCurveTo(-R * 0.7, R * 1.05, 0, R * 1.12); c.quadraticCurveTo(R * 0.7, R * 1.05, R * 0.82, R * 0.1); c.quadraticCurveTo(R * 0.4, R * 0.62, 0, R * 0.62); c.quadraticCurveTo(-R * 0.4, R * 0.62, -R * 0.82, R * 0.1); c.fill(); c.stroke(); }
  if (creepy) { c.beginPath(); c.moveTo(-R * 0.62, my - 8); c.quadraticCurveTo(0, my + 34 + talk * 8, R * 0.62, my - 8); c.quadraticCurveTo(0, my + 6, -R * 0.62, my - 8); fillStroke(c, '#fbf7ec', 3); c.save(); c.clip(); c.strokeStyle = '#6b5b4b'; c.lineWidth = 1.6; for (let i = -R * 0.6; i < R * 0.6; i += 7) { c.beginPath(); c.moveTo(i, my - 10); c.lineTo(i, my + 40); c.stroke(); } c.beginPath(); c.moveTo(-R * 0.6, my + 6); c.quadraticCurveTo(0, my + 16, R * 0.6, my + 6); c.stroke(); c.restore(); }
  else if (st.mouth && MOUTHS.includes(st.mouth)) {
    const mth = st.mouth; const k = 0.55 + talk * 0.65;
    if (mth === 'closed') { c.beginPath(); c.moveTo(-11, my); c.quadraticCurveTo(0, my + 3, 11, my); c.stroke(); }
    else if (mth === 'half') { c.beginPath(); c.ellipse(0, my + 2, 15, 4 + 5 * k, 0, 0, Math.PI * 2); fillStroke(c, '#7a2a2a', 3); c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(-15, my - 6, 30, 5); c.restore(); }
    else if (mth === 'open') { const h = 9 + 11 * k; c.beginPath(); c.ellipse(0, my + 3, 14, h, 0, 0, Math.PI * 2); fillStroke(c, '#7a2a2a', 3); c.save(); c.clip(); c.fillStyle = '#e46e6e'; c.beginPath(); c.ellipse(0, my + 3 + h * 0.62, 9, h * 0.42, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.fillRect(-14, my + 3 - h, 28, h * 0.34); c.restore(); }
    else if (mth === 'round') { const r = 7 + 6 * k; c.beginPath(); c.arc(0, my + 3, r + 3, 0, Math.PI * 2); fillStroke(c, '#c25a5a', 3); c.beginPath(); c.arc(0, my + 3, r, 0, Math.PI * 2); fillStroke(c, '#5e1f1f', 2.5); }
    else if (mth === 'teeth') { rr(c, -20, my - 5, 40, 13 + 4 * k, 6); fillStroke(c, '#ffffff', 3); c.strokeStyle = '#b9a89a'; c.lineWidth = 2; [-10, 0, 10].forEach((dx) => { c.beginPath(); c.moveTo(dx, my - 4); c.lineTo(dx, my + 7 + 4 * k); c.stroke(); }); c.beginPath(); c.moveTo(-20, my + 2 + 2 * k); c.lineTo(20, my + 2 + 2 * k); c.stroke(); }
    else { const h = 6 + 7 * k; c.beginPath(); c.ellipse(0, my + 3, 23, h, 0, 0, Math.PI * 2); fillStroke(c, '#7a2a2a', 3); c.save(); c.clip(); c.fillStyle = '#e46e6e'; c.beginPath(); c.ellipse(0, my + 3 + h * 0.6, 14, h * 0.45, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.fillRect(-23, my + 3 - h, 46, h * 0.36); c.restore(); }
  }
  else if (talk > 0.08) { const h = 5 + talk * 16; const w = 13 + talk * 4; c.beginPath(); c.ellipse(0, my + h * 0.3, w, h, 0, 0, Math.PI * 2); fillStroke(c, '#7a2a2a', 3); c.save(); c.clip(); c.fillStyle = '#e46e6e'; c.beginPath(); c.ellipse(0, my + h * 0.9, w * 0.7, h * 0.5, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.fillRect(-w, my + h * 0.3 - h, w * 2, h * 0.35); c.restore(); }
  else if (e === 'happy') { c.beginPath(); c.moveTo(-15, my - 2); c.quadraticCurveTo(0, my + 13, 15, my - 2); c.stroke(); }
  else if (e === 'laugh') { c.beginPath(); c.moveTo(-17, my - 4); c.quadraticCurveTo(0, my + 24, 17, my - 4); c.closePath(); fillStroke(c, '#7a2a2a', 3); }
  else if (e === 'sad' || e === 'worried') { c.beginPath(); c.moveTo(-12, my + 6); c.quadraticCurveTo(0, my - 4, 12, my + 6); c.stroke(); }
  else if (e === 'cry') { c.beginPath(); c.moveTo(-14, my + 8); c.quadraticCurveTo(0, my - 8, 14, my + 8); c.quadraticCurveTo(0, my + 2, -14, my + 8); fillStroke(c, '#7a2a2a', 3); }
  else if (e === 'angry') { c.beginPath(); c.moveTo(-14, my + 4); c.quadraticCurveTo(0, my - 3, 14, my + 4); c.stroke(); }
  else if (e === 'surprised' || e === 'scared') { c.beginPath(); c.ellipse(0, my + 3, e === 'scared' ? 10 : 8, e === 'scared' ? 8 : 11, 0, 0, Math.PI * 2); fillStroke(c, '#7a2a2a', 3); }
  else if (e === 'thinking') { c.beginPath(); c.moveTo(-8, my + 2); c.lineTo(10, my - 2); c.stroke(); }
  else { c.beginPath(); c.moveTo(-10, my); c.quadraticCurveTo(0, my + 4, 10, my); c.stroke(); }
  if (ch.beard === 'mustache' || ch.beard === 'beard' || ch.beard === 'white') { c.fillStyle = ch.beard === 'white' || ch.age === 'old' ? '#e6e6e6' : ch.hairColor; c.beginPath(); c.moveTo(-18, my - 6); c.quadraticCurveTo(-8, my - 16, 0, my - 9); c.quadraticCurveTo(8, my - 16, 18, my - 6); c.quadraticCurveTo(8, my - 9, 0, my - 5); c.quadraticCurveTo(-8, my - 9, -18, my - 6); c.fill(); c.lineWidth = 2; c.stroke(); }
  if (e === 'cry') { c.fillStyle = 'rgba(120,190,255,.9)'; const ty = ((st.t || 0) * 60) % 30; [-1, 1].forEach((side) => { c.beginPath(); c.ellipse(side * ex + side * 6, ey + 16 + ty, 4, 7, 0, 0, Math.PI * 2); c.fill(); }); }
  if (e === 'worried' || e === 'scared') { c.fillStyle = 'rgba(130,200,255,.85)'; c.beginPath(); c.moveTo(R * 0.72, -R * 0.42); c.quadraticCurveTo(R * 0.84, -R * 0.2, R * 0.72, -R * 0.14); c.quadraticCurveTo(R * 0.6, -R * 0.2, R * 0.72, -R * 0.42); c.fill(); }
  if (e === 'angry') { c.strokeStyle = '#d0302f'; c.lineWidth = 3; const ax = -R * 0.7; const ay = -R * 0.7; [[0, -8, 0, -2], [8, 0, 2, 0], [0, 8, 0, 2], [-8, 0, -2, 0]].forEach(([a, b, cc, d]) => { c.beginPath(); c.moveTo(ax + a, ay + b); c.lineTo(ax + cc * 4, ay + d * 4); c.stroke(); }); }
}

// ─────────────────────────── backgrounds ───────────────────────────
export const BGS = {
  living: 'ঘর (বসার ঘর)', bedroom: 'শোবার ঘর', kitchen: 'রান্নাঘর', dining: 'খাবার টেবিল', yard: 'গ্রামের উঠান', hut: 'খড়ের ঘর', road: 'গ্রামের রাস্তা + রিকশা', field: 'ধানক্ষেত / নদী',
  pond: 'পুকুরঘাট', shop: 'মুদি দোকান', market: 'বাজার', school: 'স্কুলের ক্লাস', hospital: 'হাসপাতাল', office: 'অফিস', city: 'শহরের রাস্তা', graveyard: 'কবরস্থান',
  mosque: 'মসজিদ', madrasa: 'মাদ্রাসা', teastall: 'চায়ের দোকান', ghat: 'নদীর ঘাট + নৌকা', palace: 'প্রাসাদ / রাজবাড়ি', haat: 'হাট', station: 'রেলস্টেশন', wedding: 'বিয়েবাড়ি', rooftop: 'ছাদ', playground: 'খেলার মাঠ', blank: 'ফাঁকা (রঙ)',
};
const OUTDOOR = ['yard', 'hut', 'road', 'field', 'pond', 'market', 'city', 'graveyard', 'mosque', 'madrasa', 'teastall', 'ghat', 'palace', 'haat', 'station', 'wedding', 'rooftop', 'playground'];
// Scenes with ambient motion (boat bob, steam, flags, lights…): drawn live
// with opts.t instead of the cached still background.
export const ANIMATED_BGS = ['mosque', 'madrasa', 'teastall', 'ghat', 'palace', 'haat', 'station', 'wedding', 'rooftop', 'playground'];
export const isOutdoor = (b) => OUTDOOR.includes(b);

function sky(c, night, warm) { const g = c.createLinearGradient(0, 0, 0, 600); if (night) { g.addColorStop(0, '#0f1a36'); g.addColorStop(1, '#2c3b62'); } else if (warm) { g.addColorStop(0, '#f3b57a'); g.addColorStop(1, '#fde2b8'); } else { g.addColorStop(0, '#9fd0ef'); g.addColorStop(1, '#dff0f7'); } c.fillStyle = g; c.fillRect(0, 0, WW, 680);
  if (night) { c.fillStyle = '#fff'; for (let i = 0; i < 70; i += 1) { const x = (i * 337) % WW; const y = (i * 151) % 420; c.globalAlpha = 0.4 + ((i * 7) % 6) / 10; c.fillRect(x, y, 2.5, 2.5); } c.globalAlpha = 1; c.fillStyle = '#f7f1d4'; c.beginPath(); c.arc(1330, 130, 52, 0, Math.PI * 2); c.fill(); c.fillStyle = 'rgba(247,241,212,.12)'; c.beginPath(); c.arc(1330, 130, 100, 0, Math.PI * 2); c.fill(); }
  else { c.fillStyle = 'rgba(255,255,255,.85)'; [[260, 120], [820, 80], [1250, 150]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 34, 0, Math.PI * 2); c.arc(x + 40, y - 14, 42, 0, Math.PI * 2); c.arc(x + 86, y, 32, 0, Math.PI * 2); c.fill(); }); } }
function ground(c, col, y = 640) { c.fillStyle = col; c.fillRect(0, y, WW, WH - y); c.fillStyle = shade(col, 0.92); for (let i = 0; i < 40; i += 1) { c.beginPath(); c.ellipse((i * 263) % WW, y + 30 + ((i * 97) % 220), 40, 6, 0, 0, Math.PI * 2); c.fill(); } }
function palm(c, x, y, h, night) { c.strokeStyle = night ? '#2a2a24' : '#6b4a2a'; c.lineWidth = 16; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 20, y - h / 2, x + 8, y - h); c.stroke(); c.fillStyle = night ? '#1f3a2a' : '#3e8a46'; for (let i = 0; i < 7; i += 1) { const a = (i / 7) * Math.PI * 2; c.beginPath(); c.ellipse(x + 8 + Math.cos(a) * 50, y - h + Math.sin(a) * 18, 62, 13, a, 0, Math.PI * 2); c.fill(); } }
function bushTree(c, x, y, r, night) { c.fillStyle = night ? '#2d2a22' : '#6b4a2a'; c.fillRect(x - 10, y - r, 20, r); c.fillStyle = night ? '#1c3326' : '#4f9a4c'; [[0, -r - 20, r * 0.9], [-r * 0.6, -r, r * 0.7], [r * 0.6, -r, r * 0.7]].forEach(([dx, dy, rad]) => { c.beginPath(); c.arc(x + dx, y + dy, rad, 0, Math.PI * 2); c.fill(); }); }
function wallRoom(c, wall, floor) { c.fillStyle = wall; c.fillRect(0, 0, WW, 640); c.fillStyle = shade(wall, 0.9); c.fillRect(0, 600, WW, 40); c.fillStyle = floor; c.fillRect(0, 640, WW, WH - 640); c.fillStyle = shade(floor, 1.08); for (let i = 0; i < 9; i += 1) { c.beginPath(); c.ellipse(90 + i * 190, 690, 70, 10, 0, 0, Math.PI * 2); c.fill(); } }
function windowBars(c, x, y, w, h, night) { rr(c, x, y, w, h, 4); fillStroke(c, night ? '#1d2b4a' : '#bfe3f5'); c.fillStyle = '#5a3a24'; for (let i = 1; i < 5; i += 1) c.fillRect(x + (w / 5) * i - 4, y, 8, h); c.lineWidth = 8; c.strokeStyle = '#5a3a24'; c.strokeRect(x, y, w, h); }
function door(c, x, y, w, h, col = '#8a4b2c') { rr(c, x, y, w, h, 4); fillStroke(c, col); c.strokeStyle = shade(col, 0.8); c.lineWidth = 3; c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.stroke(); c.fillStyle = '#d8b44a'; c.beginPath(); c.arc(x + w / 2 - 12, y + h / 2, 5, 0, Math.PI * 2); c.arc(x + w / 2 + 12, y + h / 2, 5, 0, Math.PI * 2); c.fill(); }
function frame(c, x, y, w, h) { rr(c, x, y, w, h, 4); fillStroke(c, '#5a3a24'); rr(c, x + 8, y + 8, w - 16, h - 16, 2); c.fillStyle = '#e9dcc0'; c.fill(); c.fillStyle = '#c99b6a'; c.beginPath(); c.arc(x + w * 0.35, y + h * 0.5, w * 0.12, 0, Math.PI * 2); c.arc(x + w * 0.65, y + h * 0.5, w * 0.12, 0, Math.PI * 2); c.fill(); }
function mudHouse(c, x, y, w, h, night) { c.fillStyle = night ? '#6b5642' : '#c9a27a'; c.fillRect(x, y, w, h); c.strokeStyle = INK; c.lineWidth = LW; c.strokeRect(x, y, w, h); c.fillStyle = night ? '#3d4b5e' : '#8fa3b5'; c.beginPath(); c.moveTo(x - 30, y + 4); c.lineTo(x + w + 30, y + 4); c.lineTo(x + w + 10, y - 60); c.lineTo(x - 10, y - 60); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = 'rgba(0,0,0,.15)'; for (let i = x; i < x + w + 20; i += 22) { c.beginPath(); c.moveTo(i, y - 58); c.lineTo(i - 8, y + 2); c.stroke(); } door(c, x + w * 0.42, y + h - 170, 90, 170); windowBars(c, x + 40, y + 50, 110, 80, night); }
function thatch(c, x, y, w, h, night) { c.fillStyle = night ? '#5a4836' : '#b68a5c'; c.fillRect(x, y, w, h); c.strokeStyle = INK; c.lineWidth = LW; c.strokeRect(x, y, w, h); c.fillStyle = night ? '#6e5a34' : '#d2a85a'; c.beginPath(); c.moveTo(x - 40, y + 10); c.lineTo(x + w / 2, y - 110); c.lineTo(x + w + 40, y + 10); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = 'rgba(80,50,20,.35)'; c.lineWidth = 2; for (let i = 0; i < 18; i += 1) { c.beginPath(); c.moveTo(x + w / 2, y - 108); c.lineTo(x - 40 + i * ((w + 80) / 17), y + 10); c.stroke(); } c.fillStyle = '#2a1d14'; rr(c, x + w / 2 - 35, y + h - 120, 70, 120, 4); c.fill(); }
function rickshaw(c, x, y) { c.save(); c.translate(x, y); c.lineWidth = 3; c.strokeStyle = INK; [[-70, 0], [40, 0], [130, -6]].forEach(([wx, wy]) => { c.beginPath(); c.arc(wx, wy - 40, 38, 0, Math.PI * 2); c.stroke(); for (let a = 0; a < 8; a += 1) { c.beginPath(); c.moveTo(wx, wy - 40); c.lineTo(wx + Math.cos(a) * 38, wy - 40 + Math.sin(a) * 38); c.stroke(); } }); c.beginPath(); c.moveTo(-110, -150); c.quadraticCurveTo(-90, -250, 10, -240); c.lineTo(30, -110); c.lineTo(-110, -100); c.closePath(); fillStroke(c, '#efc23c'); [[-80, -200, '#d23b3f'], [-40, -210, '#2a7bd0'], [0, -200, '#37a043']].forEach(([cx, cy, col]) => { c.beginPath(); c.arc(cx, cy, 10, 0, Math.PI * 2); fillStroke(c, col, 2); }); rr(c, -110, -110, 150, 30, 6); fillStroke(c, '#c8323a'); c.beginPath(); c.moveTo(30, -95); c.lineTo(140, -60); c.stroke(); c.restore(); }
function shelf(c, x, y, w) { c.fillStyle = '#7a4f30'; c.fillRect(x, y, w, 12); const cols = ['#e05a4f', '#f0b43c', '#4f9ad0', '#6bbf59', '#c27bd8']; for (let i = 0; i < w / 34 - 1; i += 1) { rr(c, x + 8 + i * 34, y - 46, 26, 46, 5); fillStroke(c, cols[i % cols.length], 2.5); } }

// ── Phase 2 scene helpers (original canvas art, same flat style) ──
function sign(c, x, y, w, h, text, bg, fg = '#ffffff', fs = 44) { rr(c, x, y, w, h, 10); fillStroke(c, bg); c.fillStyle = fg; c.font = `800 ${fs}px "Hind Siliguri", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x + w / 2, y + h / 2 + 2); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; }
function archWin(c, x, y, w, h, night) { c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.quadraticCurveTo(x + w / 2, y - w / 2, x + w, y + w / 2); c.lineTo(x + w, y + h); c.closePath(); fillStroke(c, night ? '#f3d27a' : '#a8d4e6', 3); c.strokeStyle = 'rgba(42,29,20,.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.stroke(); }
function dome(c, cx, baseY, r, col) { c.beginPath(); c.moveTo(cx - r, baseY); c.quadraticCurveTo(cx - r, baseY - r * 1.15, cx, baseY - r * 1.35); c.quadraticCurveTo(cx + r, baseY - r * 1.15, cx + r, baseY); c.closePath(); fillStroke(c, col); c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(cx, baseY - r * 1.35); c.lineTo(cx, baseY - r * 1.35 - 26); c.stroke(); c.fillStyle = '#d8b44a'; c.beginPath(); c.arc(cx, baseY - r * 1.35 - 32, 7, 0, Math.PI * 2); c.fill(); }
function crescent(c, cx, cy, r) { c.strokeStyle = '#d8b44a'; c.lineWidth = r * 0.42; c.lineCap = 'round'; c.beginPath(); c.arc(cx, cy, r, Math.PI * 0.32, Math.PI * 1.68); c.stroke(); }
function flagWave(c, x, y, t, col = '#1f8a4c', w = 74) { c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 120); c.stroke(); const wv = Math.sin(t * 3.2) * 7; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y - 8 + wv, x + w, y + 6 + wv * 1.4); c.lineTo(x + w, y + 40 + wv * 1.4); c.quadraticCurveTo(x + w / 2, y + 34 + wv, x, y + 42); c.closePath(); fillStroke(c, col, 3); c.fillStyle = '#d23b3f'; c.beginPath(); c.arc(x + w * 0.42, y + 21 + wv * 0.7, 11, 0, Math.PI * 2); c.fill(); }
function bunting(c, x1, y1, x2, y2, t) { const cols = ['#d23b3f', '#f0b43c', '#2a7bd0', '#37a043', '#c27bd8']; c.strokeStyle = 'rgba(42,29,20,.65)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 70, x2, y2); c.stroke(); for (let i = 1; i < 12; i += 1) { const p = i / 12; const bx = (1 - p) * (1 - p) * x1 + 2 * (1 - p) * p * ((x1 + x2) / 2) + p * p * x2; const by = (1 - p) * (1 - p) * y1 + 2 * (1 - p) * p * (Math.max(y1, y2) + 70) + p * p * y2; const sw = Math.sin(t * 2.4 + i * 1.3) * 4; c.beginPath(); c.moveTo(bx - 13, by); c.lineTo(bx + 13, by); c.lineTo(bx + sw, by + 30); c.closePath(); fillStroke(c, cols[i % cols.length], 2); } }
function stringLights(c, x1, y1, x2, y2, t, night) { c.strokeStyle = 'rgba(42,29,20,.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 64, x2, y2); c.stroke(); const cols = ['#ffd34d', '#ff8a5c', '#7cc576', '#6fa8dc', '#ff6b9d']; for (let i = 1; i < 11; i += 1) { const p = i / 11; const bx = (1 - p) * (1 - p) * x1 + 2 * (1 - p) * p * ((x1 + x2) / 2) + p * p * x2; const by = (1 - p) * (1 - p) * y1 + 2 * (1 - p) * p * (Math.max(y1, y2) + 64) + p * p * y2; const tw = 0.55 + 0.45 * Math.sin(t * 4 + i * 2.1); c.fillStyle = cols[i % cols.length]; c.globalAlpha = night ? 0.45 + tw * 0.55 : 0.85; c.beginPath(); c.arc(bx, by + 10, night ? 8 : 7, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; } }
function lampPost(c, x, y, night) { c.strokeStyle = '#33383f'; c.lineWidth = 8; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 190); c.stroke(); c.beginPath(); c.arc(x, y - 205, 17, 0, Math.PI * 2); fillStroke(c, night ? '#ffe9a8' : '#e8eef2', 3); if (night) { const g = c.createRadialGradient(x, y - 205, 0, x, y - 205, 90); g.addColorStop(0, 'rgba(255,220,140,.5)'); g.addColorStop(1, 'rgba(255,220,140,0)'); c.fillStyle = g; c.fillRect(x - 90, y - 295, 180, 180); } }
function steam(c, x, y, t, big = 1) { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineCap = 'round'; for (let i = 0; i < 3; i += 1) { const ph = ((t * 0.55 + i / 3) % 1); c.globalAlpha = (1 - ph) * 0.8; c.lineWidth = (4 + ph * 5) * big; c.beginPath(); const sx = x + (i - 1) * 16 * big + Math.sin(t * 2 + i * 2) * 5; c.moveTo(sx, y - ph * 70 * big); c.quadraticCurveTo(sx + 12 * big, y - ph * 70 * big - 22 * big, sx, y - ph * 70 * big - 44 * big); c.stroke(); } c.globalAlpha = 1; }

export function drawBg(c, id, night, opts = {}) {
  drawBgRaw(c, id, night, opts);
  if (opts.style === 'horror') { c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,.55)'; c.fillRect(0, 0, WW, WH); c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgb(200,212,214)'; c.fillRect(0, 0, WW, WH); c.restore(); }
  if (opts.style === 'explainer') { c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(255,0,0,.12)'; c.fillRect(0, 0, WW, WH); c.restore(); }
  // soft floor contact shadow band + top light falloff for depth
  const g = c.createLinearGradient(0, 0, 0, WH); g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.16)'); c.fillStyle = g; c.fillRect(0, 0, WW, WH);
}
function drawBgRaw(c, id, night, opts = {}) {
  const N = night; const T = opts.t || 0;
  if (id === 'blank') { c.fillStyle = opts.color || '#e9e1cf'; c.fillRect(0, 0, WW, WH); return; }
  if (['living', 'bedroom', 'kitchen', 'dining', 'school', 'hospital', 'office', 'shop'].includes(id)) {
    const walls = { living: '#cfe0cf', bedroom: '#d9cde3', kitchen: '#e6d3a8', dining: '#e9d6b9', school: '#d7e4c7', hospital: '#dbe8ee', office: '#e3e6ea', shop: '#ead8b5' };
    const floors = { living: '#a8483c', bedroom: '#8d5a3c', kitchen: '#9a6b43', dining: '#7d553b', school: '#a7a39a', hospital: '#c9cfd3', office: '#8a8f96', shop: '#8a6845' };
    wallRoom(c, walls[id], floors[id]);
    if (id === 'living') { windowBars(c, 1060, 220, 240, 180, N); door(c, 1380, 300, 150, 300); frame(c, 640, 160, 170, 120); rr(c, 140, 420, 260, 30, 4); fillStroke(c, '#7a4f30'); c.fillStyle = '#fff'; for (let i = 0; i < 13; i += 1) { c.beginPath(); c.arc(150 + i * 20, 452, 10, 0, Math.PI); c.fill(); } rr(c, 170, 270, 200, 150, 10); fillStroke(c, '#6b4a2a'); rr(c, 190, 288, 130, 112, 8); fillStroke(c, N ? '#223' : '#9aa0a6', 3); [0, 1, 2].forEach((i) => { c.beginPath(); c.arc(345, 300 + i * 34, 8, 0, Math.PI * 2); fillStroke(c, '#c9a25a', 2); }); c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(250, 270); c.lineTo(210, 210); c.moveTo(270, 270); c.lineTo(320, 215); c.stroke(); }
    if (id === 'bedroom') { windowBars(c, 1150, 200, 220, 170, N); frame(c, 300, 170, 150, 110); rr(c, 420, 470, 760, 120, 10); fillStroke(c, '#7a4f30'); rr(c, 430, 440, 740, 60, 16); fillStroke(c, '#c8433f'); c.fillStyle = '#f2d27a'; for (let i = 0; i < 14; i += 1) { c.beginPath(); c.ellipse(470 + i * 50, 470, 8, 5, 0, 0, Math.PI * 2); c.fill(); } rr(c, 450, 410, 140, 50, 20); fillStroke(c, '#f4f1ea'); rr(c, 380, 380, 40, 210, 6); fillStroke(c, '#6b4a2a'); rr(c, 1180, 380, 40, 210, 6); fillStroke(c, '#6b4a2a'); rr(c, 80, 260, 170, 340, 8); fillStroke(c, '#8a5a36'); c.strokeStyle = INK; c.beginPath(); c.moveTo(165, 260); c.lineTo(165, 600); c.stroke(); }
    if (id === 'kitchen') { shelf(c, 180, 300, 420); c.fillStyle = '#b5764a'; rr(c, 900, 500, 340, 110, 20); fillStroke(c, '#b5764a'); [980, 1150].forEach((x) => { c.fillStyle = '#2a1d14'; c.beginPath(); c.arc(x, 500, 46, Math.PI, 0); c.fill(); c.beginPath(); c.ellipse(x, 470, 62, 24, 0, 0, Math.PI * 2); fillStroke(c, '#5e5e66'); c.fillStyle = '#f08a2e'; c.beginPath(); c.moveTo(x - 24, 520); c.quadraticCurveTo(x, 470, x + 24, 520); c.fill(); }); windowBars(c, 1300, 200, 180, 150, N); [[300, 600], [380, 600]].forEach(([x, y]) => { c.beginPath(); c.ellipse(x, y - 30, 34, 30, 0, 0, Math.PI * 2); fillStroke(c, '#a65a35'); }); }
    if (id === 'dining') { frame(c, 300, 140, 190, 140); c.beginPath(); c.arc(760, 170, 52, 0, Math.PI * 2); fillStroke(c, '#fbf6ea'); c.strokeStyle = INK; c.beginPath(); c.moveTo(760, 170); c.lineTo(760, 135); c.moveTo(760, 170); c.lineTo(785, 180); c.stroke(); door(c, 1180, 290, 150, 310, '#6b4a2a'); rr(c, 430, 520, 620, 34, 6); fillStroke(c, '#b9403c'); c.fillStyle = '#7a4f30'; c.fillRect(460, 554, 18, 110); c.fillRect(1002, 554, 18, 110); [560, 740, 920].forEach((x) => { c.beginPath(); c.ellipse(x, 516, 54, 12, 0, 0, Math.PI * 2); fillStroke(c, '#f3f3f3', 3); }); }
    if (id === 'school') { rr(c, 360, 150, 880, 330, 8); fillStroke(c, '#2f4a3a'); c.fillStyle = 'rgba(255,255,255,.75)'; c.font = '700 46px "Hind Siliguri", sans-serif'; c.fillText('অ আ ক খ  ১ + ১ = ২', 430, 260); rr(c, 340, 470, 920, 16, 4); fillStroke(c, '#8a5a36'); windowBars(c, 80, 200, 200, 170, N); }
    if (id === 'hospital') { rr(c, 860, 470, 560, 70, 10); fillStroke(c, '#e8eef2'); rr(c, 870, 440, 160, 44, 18); fillStroke(c, '#fff'); c.fillStyle = '#9aa7b1'; c.fillRect(890, 540, 14, 110); c.fillRect(1390, 540, 14, 110); c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(780, 650); c.lineTo(780, 260); c.lineTo(830, 260); c.stroke(); rr(c, 806, 262, 44, 66, 10); fillStroke(c, 'rgba(200,230,255,.9)', 3); c.fillStyle = '#d23b3f'; c.fillRect(250, 220, 90, 26); c.fillRect(282, 188, 26, 90); c.fillStyle = 'rgba(120,170,200,.35)'; c.fillRect(1480, 0, 120, 640); }
    if (id === 'office') { windowBars(c, 160, 160, 380, 240, N); rr(c, 820, 470, 520, 30, 4); fillStroke(c, '#5a4636'); rr(c, 960, 340, 220, 140, 8); fillStroke(c, '#2b2f36'); rr(c, 975, 354, 190, 112, 4); c.fillStyle = N ? '#3c6fb0' : '#6fa8dc'; c.fill(); c.fillStyle = '#5a4636'; c.fillRect(850, 500, 18, 150); c.fillRect(1300, 500, 18, 150); }
    if (id === 'shop') { [180, 300, 420].forEach((y) => shelf(c, 140, y, 560)); rr(c, 820, 450, 640, 190, 8); fillStroke(c, '#9a6a3e'); rr(c, 860, 140, 520, 90, 10); fillStroke(c, '#d23b3f'); c.fillStyle = '#fff'; c.font = '800 54px "Hind Siliguri", sans-serif'; c.textAlign = 'center'; c.fillText('মুদি দোকান', 1120, 205); c.textAlign = 'left'; [900, 1000, 1100].forEach((x) => { c.beginPath(); c.ellipse(x, 450, 40, 16, 0, 0, Math.PI * 2); fillStroke(c, '#e9c46a', 3); }); }
    return;
  }
  sky(c, N, opts.warm);
  if (id === 'yard') { bushTree(c, 120, 600, 120, N); palm(c, 1480, 640, 380, N); ground(c, N ? '#5e5040' : '#cdb48a'); mudHouse(c, 250, 330, 620, 310, N); thatch(c, 1040, 420, 300, 220, N); c.strokeStyle = N ? '#3b3226' : '#8a6a44'; c.lineWidth = 6; for (let i = 0; i < 8; i += 1) { c.beginPath(); c.moveTo(900 + i * 20, 640); c.lineTo(900 + i * 20, 560); c.stroke(); } }
  if (id === 'hut') { palm(c, 160, 640, 360, N); bushTree(c, 1450, 620, 130, N); ground(c, N ? '#584a3a' : '#c8ad84'); thatch(c, 480, 330, 640, 310, N); }
  if (id === 'road') { [80, 420, 1200, 1520].forEach((x, i) => bushTree(c, x, 560, 90 + i * 10, N)); ground(c, N ? '#3e4a34' : '#7fb060', 560); c.fillStyle = N ? '#3a3a3e' : '#6e6e72'; c.fillRect(0, 640, WW, 120); c.fillStyle = '#e9e2c0'; for (let i = 0; i < 12; i += 1) c.fillRect(i * 150, 696, 80, 8); c.fillStyle = N ? '#43392c' : '#bf9f72'; c.fillRect(0, 760, WW, 140); rickshaw(c, 1160, 800); c.strokeStyle = '#4a4a4a'; c.lineWidth = 10; c.beginPath(); c.moveTo(700, 640); c.lineTo(700, 170); c.stroke(); c.lineWidth = 3; c.beginPath(); c.moveTo(0, 200); c.quadraticCurveTo(350, 260, 700, 190); c.quadraticCurveTo(1150, 260, 1600, 200); c.stroke(); }
  if (id === 'field') { c.fillStyle = N ? '#24405e' : '#6fb7d9'; c.fillRect(0, 470, WW, 60); ground(c, N ? '#2f4a2a' : '#8cc45a', 530); c.strokeStyle = N ? '#3e6136' : '#5f9e3a'; c.lineWidth = 3; for (let i = 0; i < 160; i += 1) { const x = (i * 97) % WW; const y = 560 + ((i * 53) % 330); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 6, y - 26); c.moveTo(x, y); c.lineTo(x + 6, y - 26); c.stroke(); } bushTree(c, 1420, 500, 110, N); palm(c, 200, 530, 300, N); }
  if (id === 'pond') { ground(c, N ? '#3b4a34' : '#86b35e', 520); c.fillStyle = N ? '#1c3450' : '#5aa7c9'; c.beginPath(); c.ellipse(900, 760, 700, 170, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; for (let i = 0; i < 9; i += 1) { c.beginPath(); c.moveTo(500 + i * 90, 720 + (i % 3) * 30); c.lineTo(560 + i * 90, 720 + (i % 3) * 30); c.stroke(); } c.fillStyle = N ? '#5e5a52' : '#bdb3a3'; for (let i = 0; i < 4; i += 1) { c.fillRect(120 + i * 20, 560 + i * 40, 300 - i * 40, 40); } bushTree(c, 1440, 520, 140, N); palm(c, 1200, 540, 330, N); }
  if (id === 'market') { ground(c, N ? '#4a4034' : '#c2a57c'); [[120, '#d23b3f'], [520, '#2a7bd0'], [920, '#37a043'], [1320, '#efc23c']].forEach(([x, col]) => { c.fillStyle = '#6b4a2a'; c.fillRect(x, 380, 12, 260); c.fillRect(x + 250, 380, 12, 260); c.beginPath(); c.moveTo(x - 20, 380); c.lineTo(x + 282, 380); c.lineTo(x + 262, 320); c.lineTo(x, 320); c.closePath(); fillStroke(c, col); rr(c, x, 520, 262, 60, 6); fillStroke(c, '#9a6a3e'); [0, 1, 2].forEach((k) => { c.beginPath(); c.ellipse(x + 50 + k * 80, 518, 34, 16, 0, Math.PI, 0); fillStroke(c, ['#f08a2e', '#6bbf59', '#e05a4f'][k], 3); }); }); }
  if (id === 'city') { const cols = N ? ['#2b3446', '#323d52', '#26304a'] : ['#b7c4d3', '#c9d3de', '#a9b8c9']; for (let i = 0; i < 9; i += 1) { const h = 220 + ((i * 137) % 260); c.fillStyle = cols[i % 3]; c.fillRect(i * 180, 620 - h, 170, h); c.fillStyle = N ? '#f3d27a' : '#e8eef4'; for (let wy = 640 - h; wy < 600; wy += 40) for (let wx = i * 180 + 18; wx < i * 180 + 150; wx += 38) if ((wx + wy) % 3) c.fillRect(wx, wy, 20, 22); } c.fillStyle = N ? '#3a3a3e' : '#74747a'; c.fillRect(0, 640, WW, 140); c.fillStyle = N ? '#55504a' : '#b9b2a6'; c.fillRect(0, 760, WW, 140); }
  if (id === 'mosque') {
    ground(c, N ? '#4c4a44' : '#cfc4ae');
    bushTree(c, 130, 640, 105, N); bushTree(c, 1480, 640, 105, N);
    const wall = N ? '#8d97a3' : '#f2efe4'; const trim = N ? '#1e5c46' : '#1f8a5c';
    [330, 1210].forEach((x) => { c.fillStyle = wall; c.fillRect(x, 300, 64, 340); c.strokeStyle = INK; c.lineWidth = LW; c.strokeRect(x, 300, 64, 340); rr(c, x - 14, 400, 92, 20, 6); fillStroke(c, trim, 3); archWin(c, x + 16, 330, 32, 56, N); dome(c, x + 32, 300, 44, trim); });
    c.fillStyle = wall; c.fillRect(450, 400, 700, 240); c.strokeStyle = INK; c.lineWidth = LW; c.strokeRect(450, 400, 700, 240);
    c.fillStyle = trim; c.fillRect(430, 378, 740, 26); c.strokeRect(430, 378, 740, 26);
    dome(c, 800, 382, 150, trim); crescent(c, 800, 140, 20);
    [500, 610, 920, 1030].forEach((x) => archWin(c, x, 470, 64, 110, N));
    c.beginPath(); c.moveTo(730, 640); c.lineTo(730, 520); c.quadraticCurveTo(800, 440, 870, 520); c.lineTo(870, 640); c.closePath(); fillStroke(c, N ? '#14503c' : '#17694e');
    sign(c, 680, 408, 240, 52, 'মসজিদ', trim, '#ffffff', 42);
    c.fillStyle = N ? '#5c584e' : '#b8ab90'; c.fillRect(700, 640, 200, 18); c.fillRect(672, 658, 256, 18);
    lampPost(c, 250, 700, N); lampPost(c, 1350, 700, N);
  }
  if (id === 'madrasa') {
    ground(c, N ? '#4a463c' : '#c9b992');
    bushTree(c, 140, 640, 110, N); palm(c, 1480, 640, 340, N);
    const wall = N ? '#7d7466' : '#f0e3c2';
    c.fillStyle = wall; c.fillRect(330, 300, 940, 340); c.strokeStyle = INK; c.lineWidth = LW; c.strokeRect(330, 300, 940, 340);
    c.fillStyle = N ? '#1e5c46' : '#237a54'; c.fillRect(310, 272, 980, 34); c.strokeRect(310, 272, 980, 34);
    dome(c, 800, 276, 78, N ? '#1e5c46' : '#237a54');
    flagWave(c, 1040, 168, T);
    [390, 540, 690, 850, 1000, 1130].forEach((x) => archWin(c, x, 340, 72, 92, N));
    [390, 540, 1000, 1130].forEach((x) => archWin(c, x, 500, 72, 92, N));
    door(c, 735, 480, 130, 160, '#5a3a24');
    sign(c, 630, 438, 340, 58, 'মাদ্রাসা', N ? '#14503c' : '#17694e', '#ffffff', 48);
    rr(c, 1140, 560, 150, 84, 6); fillStroke(c, '#2f4a3a', 3); c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '700 30px "Hind Siliguri", sans-serif'; c.fillText('অ আ ক খ', 1162, 612);
  }
  if (id === 'teastall') {
    ground(c, N ? '#45403a' : '#c2a57c');
    bushTree(c, 1400, 620, 150, N); palm(c, 130, 640, 330, N);
    c.fillStyle = '#6b4a2a'; c.fillRect(330, 320, 14, 340); c.fillRect(1080, 320, 14, 340);
    for (let i = 0; i < 8; i += 1) { c.beginPath(); c.moveTo(300 + i * 105, 328); c.lineTo(405 + i * 105, 328); c.lineTo(385 + i * 105, 258); c.lineTo(320 + i * 105, 258); c.closePath(); fillStroke(c, i % 2 ? '#f4f1ea' : '#d23b3f', 3); }
    sign(c, 560, 264, 340, 56, 'চায়ের দোকান', '#8a4b2c', '#ffe9a8', 48);
    rr(c, 350, 540, 730, 110, 8); fillStroke(c, '#9a6a3e'); rr(c, 350, 522, 730, 26, 6); fillStroke(c, '#7a4f30', 3);
    // kettle on stove + steam
    c.fillStyle = '#33383f'; c.fillRect(798, 486, 90, 38); c.beginPath(); c.ellipse(843, 462, 42, 30, 0, 0, Math.PI * 2); fillStroke(c, '#c8ccd2', 3); c.beginPath(); c.moveTo(880, 452); c.lineTo(918, 428); c.lineTo(886, 470); c.closePath(); fillStroke(c, '#c8ccd2', 3); c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.arc(843, 438, 24, Math.PI, 0); c.stroke();
    steam(c, 910, 420, T, 1.1);
    [400, 660, 950, 1020].forEach((x, i) => { rr(c, x, 468, 44, 56, 7); fillStroke(c, ['#e05a4f', '#f0b43c', '#4f9ad0', '#6bbf59'][i], 3); });
    [680, 740].forEach((x) => { c.beginPath(); c.ellipse(x, 516, 22, 8, 0, 0, Math.PI * 2); fillStroke(c, '#ffffff', 2.5); c.fillStyle = '#b5651d'; c.beginPath(); c.ellipse(x, 514, 15, 5, 0, 0, Math.PI * 2); c.fill(); });
    stringLights(c, 350, 330, 1080, 330, T, N);
    rr(c, 1140, 580, 300, 22, 6); fillStroke(c, '#7a4f30', 3); c.fillStyle = '#5a3a24'; c.fillRect(1160, 602, 16, 58); c.fillRect(1404, 602, 16, 58);
  }
  if (id === 'ghat') {
    c.fillStyle = N ? '#2c4436' : '#6fa055'; c.fillRect(0, 470, WW, 60);
    [120, 420, 760, 1120, 1450].forEach((x, i) => bushTree(c, x, 500, 70 + (i % 3) * 14, N));
    c.fillStyle = N ? '#16304a' : '#4f9ec4'; c.fillRect(0, 530, WW, 220);
    c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 3;
    for (let i = 0; i < 12; i += 1) { const wx = ((i * 173 + T * 26) % 1700) - 60; const wy = 570 + (i % 4) * 42; c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + 64, wy); c.stroke(); }
    // boat bobbing
    const bob = Math.sin(T * 1.6) * 7; const tilt = Math.sin(T * 1.6 + 0.6) * 0.02;
    c.save(); c.translate(1180, 648 + bob); c.rotate(tilt);
    c.beginPath(); c.moveTo(-240, 0); c.quadraticCurveTo(-190, 58, -60, 62); c.lineTo(150, 62); c.quadraticCurveTo(230, 52, 258, -14); c.quadraticCurveTo(120, 16, -240, 0); c.closePath(); fillStroke(c, '#8a4b2c');
    c.strokeStyle = '#5a3a24'; c.lineWidth = 5; c.beginPath(); c.moveTo(-60, 0); c.lineTo(-60, -128); c.stroke();
    c.beginPath(); c.moveTo(-150, -6); c.quadraticCurveTo(-40, -118, 110, -6); c.closePath(); fillStroke(c, '#d9b878');
    c.strokeStyle = 'rgba(90,58,36,.55)'; c.lineWidth = 3; for (let i = 0; i < 5; i += 1) { c.beginPath(); c.moveTo(-140 + i * 58, -14); c.quadraticCurveTo(-40, -104, 100 - i * 4, -14); c.stroke(); }
    c.beginPath(); c.moveTo(190, 30); c.lineTo(268, 84); c.strokeStyle = '#5a3a24'; c.lineWidth = 7; c.stroke();
    c.restore();
    ground(c, N ? '#4c4234' : '#c8ad84', 742);
    c.fillStyle = N ? '#5e5a52' : '#bdb3a3'; c.strokeStyle = 'rgba(42,29,20,.55)'; c.lineWidth = 3; for (let i = 0; i < 4; i += 1) { c.fillRect(90 + i * 26, 612 + i * 34, 330 - i * 44, 34); c.strokeRect(90 + i * 26, 612 + i * 34, 330 - i * 44, 34); }
    c.fillStyle = '#5a3a24'; c.fillRect(262, 560, 14, 190); sign(c, 180, 492, 180, 56, 'নদীর ঘাট', '#17694e', '#ffffff', 40);
    palm(c, 1500, 760, 360, N);
  }
  if (id === 'palace') {
    ground(c, N ? '#33402e' : '#7fb060');
    const wall = N ? '#8a6f72' : '#f3d9c8'; const trim = N ? '#7a4a52' : '#c2557a';
    c.fillStyle = wall; c.fillRect(380, 340, 840, 300); c.strokeStyle = INK; c.lineWidth = LW; c.strokeRect(380, 340, 840, 300);
    c.fillStyle = wall; c.fillRect(300, 430, 110, 210); c.strokeRect(300, 430, 110, 210); c.fillRect(1190, 430, 110, 210); c.strokeRect(1190, 430, 110, 210);
    dome(c, 355, 432, 62, trim); dome(c, 1245, 432, 62, trim); dome(c, 800, 344, 128, trim);
    flagWave(c, 800, 118, T, '#c2557a', 66);
    c.fillStyle = trim; c.fillRect(360, 330, 880, 20); c.strokeRect(360, 330, 880, 20);
    [450, 570, 960, 1080].forEach((x) => archWin(c, x, 400, 66, 104, N));
    [450, 570, 960, 1080].forEach((x) => archWin(c, x, 540, 66, 80, N));
    [322, 1212].forEach((x) => archWin(c, x, 480, 66, 96, N));
    rr(c, 690, 430, 220, 26, 6); fillStroke(c, trim, 3);
    c.beginPath(); c.moveTo(735, 640); c.lineTo(735, 530); c.quadraticCurveTo(800, 462, 865, 530); c.lineTo(865, 640); c.closePath(); fillStroke(c, '#5a3a24');
    sign(c, 660, 368, 280, 54, 'রাজবাড়ি', trim, '#ffffff', 44);
    c.fillStyle = N ? '#6b6257' : '#d9c9a8'; c.beginPath(); c.moveTo(720, 640); c.lineTo(880, 640); c.lineTo(960, 900); c.lineTo(640, 900); c.closePath(); c.fill();
    [180, 1420].forEach((x) => { bushTree(c, x, 640, 96, N); });
    lampPost(c, 560, 720, N); lampPost(c, 1040, 720, N);
  }
  if (id === 'haat') {
    ground(c, N ? '#4a4034' : '#cdb48a');
    bushTree(c, 800, 560, 190, N);
    c.fillStyle = '#5a3a24'; c.fillRect(300, 330, 14, 320); c.fillRect(1286, 330, 14, 320);
    sign(c, 650, 300, 300, 66, 'হাট', '#d23b3f', '#ffffff', 56);
    bunting(c, 307, 345, 650, 320, T); bunting(c, 950, 320, 1293, 345, T);
    [[90, '#2a7bd0'], [1080, '#37a043']].forEach(([x, col]) => {
      c.fillStyle = '#6b4a2a'; c.fillRect(x + 10, 470, 12, 190); c.fillRect(x + 360, 470, 12, 190);
      c.beginPath(); c.moveTo(x - 16, 476); c.lineTo(x + 398, 476); c.lineTo(x + 356, 404); c.lineTo(x + 26, 404); c.closePath(); fillStroke(c, col);
      rr(c, x + 16, 590, 350, 26, 6); fillStroke(c, '#9a6a3e', 3);
      [0, 1, 2, 3].forEach((k) => { c.beginPath(); c.ellipse(x + 62 + k * 86, 588, 38, 20, 0, Math.PI, 0); fillStroke(c, ['#f08a2e', '#6bbf59', '#e05a4f', '#f0b43c'][k], 3); });
    });
    [[430, '#e05a4f'], [980, '#f0b43c'], [700, '#6bbf59']].forEach(([x, col]) => {
      c.beginPath(); c.ellipse(x, 700, 86, 16, 0, 0, Math.PI * 2); fillStroke(c, '#d9b878', 3);
      c.beginPath(); c.ellipse(x, 692, 62, 30, 0, Math.PI, 0); fillStroke(c, col, 3);
    });
    [[250, 760], [1350, 760]].forEach(([x, y]) => { c.beginPath(); c.moveTo(x - 40, y); c.lineTo(x + 40, y); c.lineTo(x + 28, y - 52); c.lineTo(x - 28, y - 52); c.closePath(); fillStroke(c, '#b5764a', 3); c.beginPath(); c.ellipse(x, y - 54, 30, 14, 0, Math.PI, 0); fillStroke(c, '#6bbf59', 3); });
  }
  if (id === 'station') {
    c.fillStyle = N ? '#3d4654' : '#9fb2c4'; c.fillRect(0, 210, WW, 40);
    c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(0, 210, WW, 40);
    [180, 760, 1340].forEach((x) => { c.fillStyle = '#5a4636'; c.fillRect(x, 250, 18, 430); });
    sign(c, 590, 262, 420, 72, 'রেলস্টেশন', '#14503c', '#ffffff', 56);
    c.beginPath(); c.arc(1240, 300, 44, 0, Math.PI * 2); fillStroke(c, '#fbf6ea', 4);
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(1240, 300); c.lineTo(1240, 268); c.moveTo(1240, 300); c.lineTo(1266, 312); c.stroke();
    // train
    const ty = 470;
    rr(c, 60, ty, 1080, 168, 22); fillStroke(c, N ? '#1e5c46' : '#237a54');
    c.fillStyle = '#d23b3f'; c.fillRect(60, ty + 112, 1080, 26);
    for (let i = 0; i < 8; i += 1) { rr(c, 110 + i * 126, ty + 34, 84, 62, 10); fillStroke(c, N ? '#f3d27a' : '#cfe8f5', 3); }
    rr(c, 1140, ty - 26, 330, 194, 24); fillStroke(c, N ? '#7a2a30' : '#b3262e');
    rr(c, 1180, ty + 6, 120, 76, 10); fillStroke(c, N ? '#f3d27a' : '#cfe8f5', 3);
    c.fillStyle = '#f0b43c'; c.beginPath(); c.arc(1446, ty + 118, 16, 0, Math.PI * 2); c.fill();
    steam(c, 1330, ty - 40, T, 1.5);
    c.fillStyle = '#2b2f36'; [180, 420, 700, 980, 1220, 1400].forEach((x) => { c.beginPath(); c.arc(x, ty + 182, 30, 0, Math.PI * 2); c.fill(); });
    c.fillStyle = N ? '#33302c' : '#6e6257'; c.fillRect(0, ty + 196, WW, 26);
    c.strokeStyle = '#c8ccd2'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, ty + 210); c.lineTo(WW, ty + 210); c.stroke();
    ground(c, N ? '#4c4a46' : '#b9b2a6', 692);
    c.fillStyle = '#f0b43c'; c.fillRect(0, 700, WW, 10);
    // signal
    c.strokeStyle = '#33383f'; c.lineWidth = 8; c.beginPath(); c.moveTo(1520, 692); c.lineTo(1520, 470); c.stroke();
    rr(c, 1492, 398, 56, 84, 10); fillStroke(c, '#22262c', 3);
    const sigOn = Math.sin(T * 2.2) > 0;
    c.fillStyle = sigOn ? '#ff4040' : '#5e1f1f'; c.beginPath(); c.arc(1520, 422, 13, 0, Math.PI * 2); c.fill();
    c.fillStyle = sigOn ? '#1e5c46' : '#37e08a'; c.beginPath(); c.arc(1520, 458, 13, 0, Math.PI * 2); c.fill();
    rr(c, 120, 620, 280, 20, 6); fillStroke(c, '#7a4f30', 3); c.fillStyle = '#5a3a24'; c.fillRect(140, 640, 14, 52); c.fillRect(366, 640, 14, 52);
  }
  if (id === 'wedding') {
    ground(c, N ? '#4c4438' : '#d9c9a8');
    [[40, '#c2557a'], [1160, '#2a7bd0']].forEach(([x, col]) => {
      c.beginPath(); c.moveTo(x, 640); c.lineTo(x + 60, 420); c.lineTo(x + 340, 420); c.lineTo(x + 400, 640); c.closePath(); fillStroke(c, col);
      c.save(); c.clip(); c.fillStyle = 'rgba(255,255,255,.45)'; for (let i = 0; i < 5; i += 1) c.fillRect(x + 30 + i * 76, 420, 34, 220); c.restore();
      c.beginPath(); c.moveTo(x + 20, 424); c.lineTo(x + 200, 338); c.lineTo(x + 380, 424); c.closePath(); fillStroke(c, col);
      c.beginPath(); c.moveTo(x + 130, 640); c.lineTo(x + 200, 500); c.lineTo(x + 270, 640); c.closePath(); fillStroke(c, '#f7ead2', 3);
      flagWave(c, x + 200, 262, T, '#f0b43c', 56);
    });
    c.fillStyle = '#8a4b2c'; c.fillRect(560, 380, 26, 260); c.fillRect(1014, 380, 26, 260);
    c.beginPath(); c.moveTo(530, 400); c.quadraticCurveTo(800, 250, 1070, 400); c.lineTo(1070, 452); c.quadraticCurveTo(800, 312, 530, 452); c.closePath(); fillStroke(c, '#c0172a');
    for (let i = 0; i <= 14; i += 1) { const p = i / 14; const gx = 545 + p * 510; const gy = 446 - Math.sin(p * Math.PI) * 104; c.fillStyle = i % 2 ? '#f08a2e' : '#ffd34d'; c.beginPath(); c.arc(gx, gy, 15, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(42,29,20,.4)'; c.lineWidth = 2; c.stroke(); }
    sign(c, 640, 300, 320, 64, 'বিয়েবাড়ি', '#8f0f22', '#ffe9a8', 52);
    stringLights(c, 240, 360, 560, 400, T, N); stringLights(c, 1040, 400, 1360, 360, T, N);
    c.fillStyle = '#c0172a'; c.beginPath(); c.moveTo(700, 640); c.lineTo(900, 640); c.lineTo(980, 900); c.lineTo(620, 900); c.closePath(); c.fill();
    c.strokeStyle = '#d8b44a'; c.lineWidth = 5; c.beginPath(); c.moveTo(700, 640); c.lineTo(620, 900); c.moveTo(900, 640); c.lineTo(980, 900); c.stroke();
    [430, 1120].forEach((x) => { palm(c, x, 660, 250, N); });
  }
  if (id === 'rooftop') {
    const cols = N ? ['#26304a', '#2b3446', '#323d52'] : ['#b7c4d3', '#c9d3de', '#a9b8c9'];
    for (let i = 0; i < 9; i += 1) { const h = 150 + ((i * 137) % 210); c.fillStyle = cols[i % 3]; c.fillRect(i * 182, 610 - h, 172, h); c.fillStyle = N ? '#f3d27a' : '#e8eef4'; for (let wy = 628 - h; wy < 580; wy += 38) for (let wx = i * 182 + 16; wx < i * 182 + 146; wx += 36) if ((wx + wy) % 3) c.fillRect(wx, wy, 18, 20); }
    ground(c, N ? '#5c554c' : '#cbb9a0', 640);
    c.fillStyle = N ? '#6e6257' : '#e0d2ba'; c.fillRect(0, 596, WW, 52); c.strokeStyle = INK; c.lineWidth = LW; c.strokeRect(0, 596, WW, 52);
    c.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 10; i += 1) c.fillRect(i * 170, 648, 4, 252);
    // water tank + antenna
    rr(c, 140, 430, 200, 150, 16); fillStroke(c, '#2b2f36'); c.fillStyle = '#454b54'; c.fillRect(140, 500, 200, 10); c.fillStyle = '#ffe9a8'; c.font = '800 44px "Hind Siliguri", sans-serif'; c.textAlign = 'center'; c.fillText('ছাদ', 240, 478); c.textAlign = 'left';
    c.strokeStyle = '#33383f'; c.lineWidth = 6; c.beginPath(); c.moveTo(1400, 640); c.lineTo(1400, 360); c.stroke(); c.lineWidth = 4;
    [400, 450, 500].forEach((y, i) => { c.beginPath(); c.moveTo(1400 - 70 + i * 16, y); c.lineTo(1400 + 70 - i * 16, y); c.stroke(); });
    // clothesline with swaying clothes
    c.strokeStyle = 'rgba(42,29,20,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(420, 420); c.quadraticCurveTo(800, 486, 1180, 420); c.stroke();
    const cloth = [['#d23b3f', 670], ['#f0b43c', 800], ['#2a7bd0', 930]];
    cloth.forEach(([col, x], i) => { const p = (x - 420) / 760; const ly = 420 + Math.sin(p * Math.PI) * 33; const sw = Math.sin(T * 1.8 + i * 1.7) * 6; c.save(); c.translate(x, ly); c.rotate(sw * 0.012); rr(c, -52, 0, 104, 118, 6); fillStroke(c, col, 3); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-52, 84, 104, 12); c.restore(); });
    // kite
    const kx = 1080 + Math.sin(T * 0.7) * 40; const ky = 170 + Math.cos(T * 0.9) * 22;
    c.save(); c.translate(kx, ky); c.rotate(Math.sin(T * 1.3) * 0.16);
    c.beginPath(); c.moveTo(0, -52); c.lineTo(38, 0); c.lineTo(0, 62); c.lineTo(-38, 0); c.closePath(); fillStroke(c, '#f0b43c', 3);
    c.beginPath(); c.moveTo(0, -52); c.lineTo(0, 62); c.moveTo(-38, 0); c.lineTo(38, 0); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke(); c.restore();
    c.strokeStyle = 'rgba(42,29,20,.45)'; c.lineWidth = 2; c.beginPath(); c.moveTo(kx, ky + 60); c.quadraticCurveTo(kx - 120, ky + 200, 900, 640); c.stroke();
    [480, 620, 1080].forEach((x) => { c.beginPath(); c.moveTo(x - 34, 700); c.lineTo(x + 34, 700); c.lineTo(x + 24, 648); c.lineTo(x - 24, 648); c.closePath(); fillStroke(c, '#b5764a', 3); c.fillStyle = N ? '#1c3326' : '#4f9a4c'; [[0, -34, 30], [-24, -16, 22], [24, -16, 22]].forEach(([dx, dy, r]) => { c.beginPath(); c.arc(x + dx, 648 + dy, r, 0, Math.PI * 2); c.fill(); }); });
  }
  if (id === 'playground') {
    ground(c, N ? '#2f4a2a' : '#7fbc52', 560);
    [110, 1490].forEach((x) => bushTree(c, x, 580, 120, N));
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 7;
    c.beginPath(); c.ellipse(800, 760, 300, 74, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(800, 620); c.lineTo(800, 900); c.stroke();
    c.fillRect(0, 612, WW, 7);
    // goal post
    c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = 19;
    c.beginPath(); c.moveTo(560, 640); c.lineTo(560, 420); c.lineTo(1040, 420); c.lineTo(1040, 640); c.stroke();
    c.strokeStyle = '#f4f4f4'; c.lineWidth = 13;
    c.beginPath(); c.moveTo(560, 640); c.lineTo(560, 420); c.lineTo(1040, 420); c.lineTo(1040, 640); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2.5;
    for (let i = 1; i < 10; i += 1) { c.beginPath(); c.moveTo(560 + i * 48, 420); c.lineTo(560 + i * 48, 640); c.stroke(); }
    for (let i = 1; i < 5; i += 1) { c.beginPath(); c.moveTo(560, 420 + i * 44); c.lineTo(1040, 420 + i * 44); c.stroke(); }
    sign(c, 180, 430, 250, 60, 'খেলার মাঠ', '#17694e', '#ffffff', 44);
    c.fillStyle = '#5a3a24'; c.fillRect(292, 490, 14, 130);
    flagWave(c, 1330, 430, T, '#f0b43c', 64);
    // bouncing ball
    const bb = Math.abs(Math.sin(T * 2.6));
    c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(1180, 806, 34 - bb * 12, 8, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(1180, 772 - bb * 92, 34, 0, Math.PI * 2); fillStroke(c, '#ffffff', 3);
    c.fillStyle = '#22262c'; [[0, 0], [-20, -14], [20, -14], [-16, 18], [16, 18]].forEach(([dx, dy]) => { c.beginPath(); c.arc(1180 + dx, 772 - bb * 92 + dy, 8, 0, Math.PI * 2); c.fill(); });
    rr(c, 180, 660, 300, 20, 6); fillStroke(c, '#7a4f30', 3); c.fillStyle = '#5a3a24'; c.fillRect(200, 680, 14, 46); c.fillRect(446, 680, 14, 46);
  }
  if (id === 'graveyard') { ground(c, N ? '#2a3326' : '#6f8a58', 600); c.strokeStyle = '#2a241e'; c.lineWidth = 18; c.beginPath(); c.moveTo(1300, 640); c.quadraticCurveTo(1280, 420, 1320, 260); c.stroke(); c.lineWidth = 8; [[1310, 340, 1200, 260], [1316, 300, 1420, 220], [1300, 420, 1180, 380]].forEach(([a, b, cc, d]) => { c.beginPath(); c.moveTo(a, b); c.lineTo(cc, d); c.stroke(); }); [[200, 640], [420, 660], [640, 630], [880, 670]].forEach(([x, y]) => { rr(c, x, y - 140, 110, 160, 40); fillStroke(c, N ? '#6c6f75' : '#9da2a8'); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + 50, y - 110, 10, 50); c.fillRect(x + 35, y - 92, 40, 10); }); }
}

// lighting overlay in screen space
export function drawLight(c, W, H, mode, t, glow) {
  if (!mode || mode === 'day') return;
  c.save();
  if (mode === 'evening') { c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgba(255,170,110,.35)'; c.fillRect(0, 0, W, H); }
  if (mode === 'night' || mode === 'lantern' || mode === 'horror') {
    c.globalCompositeOperation = 'multiply'; c.fillStyle = mode === 'horror' ? 'rgb(105,120,122)' : 'rgb(125,140,190)'; c.fillRect(0, 0, W, H);
    if (mode === 'lantern' || mode === 'horror') { const gx = glow ? glow[0] : W / 2; const gy = glow ? glow[1] : H * 0.45; const rad = Math.max(W, H) * (mode === 'horror' ? 0.45 : 0.55); c.globalCompositeOperation = 'lighter'; const flick = mode === 'horror' ? 0.18 + Math.max(0, Math.sin(t * 23) * Math.sin(t * 7.3)) * 0.12 : 0.28 + Math.sin(t * 9) * 0.02; const g = c.createRadialGradient(gx, gy, 0, gx, gy, rad); g.addColorStop(0, `rgba(255,190,110,${flick})`); g.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  }
  c.globalCompositeOperation = 'source-over';
  if (mode === 'horror') { const fog = c.createLinearGradient(0, H * 0.6, 0, H); fog.addColorStop(0, 'rgba(200,210,215,0)'); fog.addColorStop(1, 'rgba(200,210,215,.28)'); c.fillStyle = fog; c.fillRect(0, 0, W, H); if (Math.sin(t * 1.7) > 0.985) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, 0, W, H); } }
  if (mode === 'flashback') { c.globalCompositeOperation = 'color'; c.fillStyle = 'rgba(150,110,60,.75)'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(255,240,210,.12)'; c.fillRect(0, 0, W, H); }
  const vig = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, mode === 'horror' ? 'rgba(0,0,0,.75)' : 'rgba(0,0,0,.35)'); c.fillStyle = vig; c.fillRect(0, 0, W, H);
  c.restore();
}

// ─────────────────────────── icons for info scenes ───────────────────────────
export const ICONS = ['warning', 'money', 'coin', 'up', 'down', 'house', 'phone', 'clock', 'check', 'cross', 'bulb', 'shop', 'person', 'tree', 'factory', 'heart', 'star', 'question'];
export function drawIcon(c, name, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.lineJoin = 'round';
  const F = (col) => fillStroke(c, col, 5);
  switch (name) {
    case 'warning': c.beginPath(); c.moveTo(0, -48); c.lineTo(52, 42); c.lineTo(-52, 42); c.closePath(); F('#ffd34d'); c.fillStyle = INK; rr(c, -6, -18, 12, 38, 5); c.fill(); c.beginPath(); c.arc(0, 30, 6, 0, Math.PI * 2); c.fill(); break;
    case 'money': rr(c, -55, -30, 110, 60, 8); F('#7cc576'); c.beginPath(); c.arc(0, 0, 16, 0, Math.PI * 2); F('#a8e0a3'); c.fillStyle = INK; c.font = '800 24px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('৳', 0, 1); break;
    case 'coin': c.beginPath(); c.arc(0, 0, 45, 0, Math.PI * 2); F('#f4c542'); c.beginPath(); c.arc(0, 0, 32, 0, Math.PI * 2); c.strokeStyle = '#c79a1c'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#8a6510'; c.font = '800 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('৳', 0, 2); break;
    case 'up': case 'down': { const up = name === 'up'; rr(c, -50, -45, 100, 90, 10); F('#ffffff'); c.strokeStyle = up ? '#2e9e4f' : '#d23b3f'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); if (up) { c.moveTo(-34, 25); c.lineTo(-8, 0); c.lineTo(8, 12); c.lineTo(34, -22); } else { c.moveTo(-34, -22); c.lineTo(-8, 4); c.lineTo(8, -8); c.lineTo(34, 25); } c.stroke(); break; }
    case 'house': c.beginPath(); c.moveTo(-50, -5); c.lineTo(0, -50); c.lineTo(50, -5); c.closePath(); F('#e05a4f'); rr(c, -38, -5, 76, 50, 2); F('#f3e3c3'); rr(c, -10, 15, 20, 30, 2); F('#8a4b2c'); break;
    case 'phone': rr(c, -28, -50, 56, 100, 10); F('#2b2f36'); rr(c, -21, -40, 42, 72, 4); c.fillStyle = '#6fa8dc'; c.fill(); break;
    case 'clock': c.beginPath(); c.arc(0, 0, 46, 0, Math.PI * 2); F('#ffffff'); c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -28); c.moveTo(0, 0); c.lineTo(20, 10); c.stroke(); break;
    case 'check': c.beginPath(); c.arc(0, 0, 46, 0, Math.PI * 2); F('#37a043'); c.strokeStyle = '#fff'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(-20, 0); c.lineTo(-5, 16); c.lineTo(22, -14); c.stroke(); break;
    case 'cross': c.beginPath(); c.arc(0, 0, 46, 0, Math.PI * 2); F('#d23b3f'); c.strokeStyle = '#fff'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.moveTo(-17, -17); c.lineTo(17, 17); c.moveTo(17, -17); c.lineTo(-17, 17); c.stroke(); break;
    case 'bulb': c.beginPath(); c.arc(0, -10, 34, 0, Math.PI * 2); F('#ffe066'); rr(c, -16, 22, 32, 24, 4); F('#9aa0a6'); break;
    case 'shop': rr(c, -48, -10, 96, 56, 4); F('#f3e3c3'); c.beginPath(); c.moveTo(-56, -10); c.lineTo(56, -10); c.lineTo(46, -44); c.lineTo(-46, -44); c.closePath(); F('#d23b3f'); rr(c, -14, 10, 28, 36, 2); F('#8a4b2c'); break;
    case 'person': c.beginPath(); c.arc(0, -22, 22, 0, Math.PI * 2); F('#eec39a'); c.beginPath(); c.moveTo(-36, 48); c.quadraticCurveTo(-36, 4, 0, 4); c.quadraticCurveTo(36, 4, 36, 48); c.closePath(); F('#4f9ad0'); break;
    case 'tree': c.fillStyle = '#6b4a2a'; c.fillRect(-8, 0, 16, 48); c.beginPath(); c.arc(0, -16, 40, 0, Math.PI * 2); F('#4f9a4c'); break;
    case 'factory': c.beginPath(); c.moveTo(-50, 46); c.lineTo(-50, -6); c.lineTo(-20, 12); c.lineTo(-20, -6); c.lineTo(10, 12); c.lineTo(10, -40); c.lineTo(30, -40); c.lineTo(30, 46); c.closePath(); F('#b0b7bf'); break;
    case 'heart': c.beginPath(); c.moveTo(0, 40); c.bezierCurveTo(-60, 0, -40, -50, 0, -18); c.bezierCurveTo(40, -50, 60, 0, 0, 40); F('#e2445c'); break;
    case 'star': c.beginPath(); for (let i = 0; i < 10; i += 1) { const r = i % 2 ? 22 : 48; const a = -Math.PI / 2 + (i * Math.PI) / 5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); F('#ffd34d'); break;
    default: c.beginPath(); c.arc(0, 0, 46, 0, Math.PI * 2); F('#6fa8dc'); c.fillStyle = '#fff'; c.font = '900 56px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, 4);
  }
  c.restore();
}

// ─────────────────────────── ambient particles (screen space) ───────────────────────────
export const PARTICLES = { none: '—', dust: 'ধুলোকণা (ঘরের আলো)', fireflies: 'জোনাকি', rain: 'বৃষ্টি', fog: 'ভাসমান কুয়াশা', snow: 'শীতের কুয়াশা-বিন্দু', leaves: 'ঝরা পাতা', sparkle: 'ঝিকিমিকি (খুশি)' };
const hash = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
export function drawParticles(c, W, H, kind, t, u = 1) {
  if (!kind || kind === 'none') return;
  c.save();
  const N = kind === 'rain' ? 140 : kind === 'fog' ? 9 : 46;
  for (let i = 0; i < N; i += 1) {
    const a = hash(i); const b = hash(i + 91); const sp = 0.4 + hash(i + 7) * 0.8;
    if (kind === 'dust') { const x = ((a * W + t * 12 * sp) % W); const y = ((b * H - t * 8 * sp) % H + H) % H; c.fillStyle = `rgba(255,244,210,${0.18 + 0.25 * Math.sin(t * 2 + i) ** 2})`; c.beginPath(); c.arc(x, y, (1.2 + hash(i + 3) * 2.4) * u, 0, Math.PI * 2); c.fill(); }
    if (kind === 'fireflies') { const x = a * W + Math.sin(t * sp + i) * 30 * u; const y = H * 0.35 + b * H * 0.55 + Math.cos(t * sp * 1.3 + i) * 20 * u; const al = Math.max(0, Math.sin(t * 2.5 * sp + i * 3)); const g = c.createRadialGradient(x, y, 0, x, y, 10 * u); g.addColorStop(0, `rgba(255,240,120,${al})`); g.addColorStop(1, 'rgba(255,240,120,0)'); c.fillStyle = g; c.fillRect(x - 10 * u, y - 10 * u, 20 * u, 20 * u); }
    if (kind === 'rain') { const x = ((a * W * 1.2 - t * 160 * sp) % (W * 1.2) + W * 1.2) % (W * 1.2); const y = ((b * H + t * 900 * sp) % H); c.strokeStyle = 'rgba(200,220,255,.35)'; c.lineWidth = 1.5 * u; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 6 * u, y + 22 * u); c.stroke(); }
    if (kind === 'fog') { const x = ((a * W * 1.6 + t * 14 * sp) % (W * 1.6)) - W * 0.3; const y = H * 0.55 + b * H * 0.4; const r = (160 + hash(i + 5) * 200) * u; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(210,220,225,.16)'); g.addColorStop(1, 'rgba(210,220,225,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
    if (kind === 'snow') { const x = (a * W + Math.sin(t + i) * 20 * u) % W; const y = ((b * H + t * 30 * sp) % H); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(x, y, (1.5 + hash(i + 2) * 2) * u, 0, Math.PI * 2); c.fill(); }
    if (kind === 'leaves') { const x = ((a * W + t * 40 * sp) % W); const y = ((b * H + t * 60 * sp) % H); c.save(); c.translate(x, y); c.rotate(t * 2 * sp + i); c.fillStyle = ['#d98b2b', '#b5651d', '#7fa23a'][i % 3]; c.beginPath(); c.ellipse(0, 0, 7 * u, 3.5 * u, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
    if (kind === 'sparkle') { const x = a * W; const y = b * H * 0.8; const al = Math.max(0, Math.sin(t * 3 * sp + i * 2)); c.fillStyle = `rgba(255,236,150,${al})`; c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillRect(-1.5 * u, -7 * u, 3 * u, 14 * u); c.fillRect(-7 * u, -1.5 * u, 14 * u, 3 * u); c.restore(); }
  }
  c.restore();
}
