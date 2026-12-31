// Cartoon Story Maker — drawing engine: flat 2D characters, backgrounds, lighting, info graphics.
// World space is 1600×900; characters stand with their feet on y = GROUND.
export const WW = 1600;
export const WH = 900;
export const GROUND = 790;
const INK = '#2a1d14';
const LW = 4;

// ─────────────────────────── characters ───────────────────────────
export const SKINS = ['#f6d3b3', '#eec39a', '#e0ac7e', '#c98e5f', '#a8713f', '#7d4e2a'];
export const HAIR = ['short', 'side', 'curly', 'spiky', 'bald', 'long', 'bun', 'braid', 'hijab', 'ghost', 'mohawk', 'ponytail', 'twintails', 'bob', 'afro', 'wavy', 'undercut', 'topknot'];
export const OUTFITS = ['shirt', 'tshirt', 'panjabi', 'vest', 'suit', 'sari', 'kameez', 'burka', 'frock', 'school', 'hoodie', 'jacket', 'coat', 'sweater', 'jersey', 'apron', 'doctorcoat', 'police', 'army', 'raincoat', 'lehenga', 'gown', 'kurti', 'blazer', 'sareeBlouse'];
export const BOTTOMS = ['lungi', 'pants', 'shorts', 'pajama', 'jeans', 'cargo', 'skirt', 'salwar', 'dhoti', 'leggings'];
export const EXPR = ['neutral', 'happy', 'laugh', 'sad', 'cry', 'angry', 'surprised', 'scared', 'worried', 'thinking', 'sleepy', 'creepy'];
export const POSES = ['idle', 'talk', 'point', 'wave', 'think', 'hips', 'handsUp', 'shrug', 'pray', 'phone', 'cry', 'arms', 'walk', 'run', 'dance', 'hug', 'eat', 'read', 'sit', 'lie', 'bag', 'umbrella'];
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
export const AGES = ['baby', 'child', 'teen', 'adult', 'old'];
export const BODIES = ['slim', 'normal', 'strong', 'round'];
export const HEIGHTS = ['short', 'normal', 'tall'];
export const FACE_SHAPES = ['round', 'oval', 'square', 'long'];
export const EYE_STYLES = ['round', 'almond', 'big', 'small', 'dot'];
export const BROW_STYLES = ['normal', 'thick', 'thin', 'arched', 'straight'];
export const NOSE_STYLES = ['small', 'pointed', 'broad', 'button'];
export const HATS = ['none', 'cap', 'tupi', 'straw', 'crown', 'helmet', 'headband', 'flower', 'turban', 'chef', 'witch'];
export const GLASSES_STYLES = ['round', 'square', 'sunglasses', 'star'];
export const EARRINGS = ['none', 'stud', 'hoop', 'jhumka'];
export const NECKLACES = ['none', 'chain', 'pendant', 'pearl'];
export const SHOES = ['shoe', 'bare', 'sandal', 'sneaker', 'boot', 'heel'];
export const SPECIES = ['human', 'cat', 'dog', 'cow', 'goat', 'bird', 'robot', 'alien'];
export const BEARDS = ['none', 'mustache', 'beard', 'white', 'goatee', 'longbeard', 'stubble'];
// Hand props (গ্রামের গল্প archetypes: শিক্ষকের লাল কলম, বই, চিঠির খাম).
export const PROPS = ['none', 'redpen', 'book', 'envelope', 'phone', 'basket', 'lathi', 'torch', 'mic', 'bat', 'cup', 'money', 'flower', 'sword', 'wand', 'stethoscope', 'camera', 'guitar'];

export const newChar = (o = {}) => ({
  rig: 'round', id: `c${Math.random().toString(36).slice(2, 8)}`, name: 'Character', age: 'adult', female: false, skin: SKINS[1], hair: 'short', hairColor: '#1b1410',
  outfit: 'shirt', top: '#e9e4d8', bottom: 'lungi', bottomColor: '#3e5c8a', glasses: false, beard: 'none', gamcha: 'none', bindi: false, ghost: false, prop: 'none',
  body: 'normal', height: 'normal', faceShape: 'round', eyes: 'round', brows: 'normal', nose: 'small', hat: 'none', hatColor: '#2a7a8c',
  glassesStyle: 'round', earrings: 'none', necklace: 'none', shoes: 'shoe', shoeColor: '#3b2a20', species: 'human', ...o,
});

export const DEMO_CHARS = () => [
  newChar({ id: 'abba', name: 'আব্বা', age: 'old', skin: SKINS[1], hair: 'bald', hairColor: '#e9e9e9', outfit: 'vest', top: '#eee4cc', bottom: 'lungi', bottomColor: '#4f7a4a', beard: 'mustache', gamcha: 'head', glasses: true }),
  newChar({ id: 'amma', name: 'আম্মা', age: 'old', female: true, skin: SKINS[1], hair: 'bun', hairColor: '#cfcfcf', outfit: 'sari', top: '#6b7a3c' }),
  newChar({ id: 'rafi', name: 'রাফি', age: 'adult', skin: SKINS[2], hair: 'side', outfit: 'shirt', top: '#eef3f7', bottom: 'lungi', bottomColor: '#38548a' }),
  newChar({ id: 'mitu', name: 'মিতু', age: 'child', female: true, skin: SKINS[1], hair: 'braid', outfit: 'frock', top: '#d9607e' }),
];

const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
// গ্রামের গল্প look: thick ink outlines + flat cel shading. CEL is set by
// drawChar from st.cel (same module-flag pattern as STICK below), so every
// fillStroke/limb inside that call picks up the heavier outline while the
// other models keep the softer LW=4 illustrated look byte-for-byte.
let CEL = false;
const inkW = () => (CEL ? 6.5 : LW);
const fillStroke = (c, fill, lw = null) => { c.fillStyle = fill; c.fill(); const w = lw == null ? inkW() : lw; c.lineWidth = CEL ? w * 1.55 : w; c.strokeStyle = INK; c.stroke(); };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); let r = (n >> 16) & 255; let g = (n >> 8) & 255; let b = n & 255; r = Math.max(0, Math.min(255, Math.round(r * k))); g = Math.max(0, Math.min(255, Math.round(g * k))); b = Math.max(0, Math.min(255, Math.round(b * k))); return `rgb(${r},${g},${b})`; };
const seedOf = (s) => { let h = 7; for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 9973; return h / 9973; };

let STICK = false;
function limb(c, x1, y1, x2, y2, color, w) { if (STICK) { c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = 7; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); return; } c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = w + inkW() * 2; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.strokeStyle = color; c.lineWidth = w; c.stroke(); }
function arm(c, S0, E, H, sleeve, skin, len) {
  if (STICK) len = 0;
  if (E) { limb(c, S0[0], S0[1], E[0], E[1], skin, 9); limb(c, E[0], E[1], H[0], H[1], skin, 9); if (len > 0) { limb(c, S0[0], S0[1], E[0], E[1], sleeve, 13); if (len > 0.55) { const k = Math.min(1, (len - 0.5) * 2); limb(c, E[0], E[1], E[0] + (H[0] - E[0]) * k, E[1] + (H[1] - E[1]) * k, sleeve, 13); } } }
  else { limb(c, S0[0], S0[1], H[0], H[1], skin, 9); if (len > 0) limb(c, S0[0], S0[1], S0[0] + (H[0] - S0[0]) * len, S0[1] + (H[1] - S0[1]) * len, sleeve, 13); }
  c.beginPath(); c.arc(H[0], H[1], 6.5, 0, Math.PI * 2); fillStroke(c, skin, 3);
}

// Draws one character. st = { expr, pose, talk(0..1), blink(bool), dir(1|-1), t, walk(0..1 phase or null), bob }
export function drawChar(c, ch, x, y, scale, st) {
  const age = ch.age; const kAge = (age === 'baby' ? 0.52 : age === 'child' ? 0.7 : age === 'teen' ? 0.88 : age === 'old' ? 0.96 : 1) * (ch.height === 'short' ? 0.9 : ch.height === 'tall' ? 1.1 : 1);
  const s = scale * kAge; const t = st.t || 0; const dir = st.dir || 1; STICK = ch.rig === 'stick'; CEL = !!st.cel && !STICK;
  c.save(); c.translate(x, y); c.scale(s, s);
  const skin = ch.ghost ? '#d9dde0' : STICK ? '#fbfaf3' : ch.skin; const R = (age === 'baby' ? 74 : age === 'child' ? 66 : 62) * (CEL ? 1.09 : 1); const female = ch.female;
  const breathe = Math.sin(t * 2.1 + seedOf(ch.id) * 6) * 1.4;
  const ps0 = st.pose || 'idle'; const sit = ps0 === 'sit'; const lie = ps0 === 'lie'; const run = ps0 === 'run'; const walkPose = ps0 === 'walk'; const dance = ps0 === 'dance';
  const longDress = ['sari', 'kameez', 'burka', 'frock', 'lehenga', 'gown', 'kurti', 'coat', 'raincoat'].includes(ch.outfit); const legH = 92; const hipY = sit ? -54 : -legH; const torsoH = age === 'child' ? 78 : 98; const topY = hipY - torsoH + breathe;
  const runPh = run ? (t * 2.3) % 1 : walkPose ? (t * 1.1) % 1 : 0; const sway = (run || walkPose) ? Math.sin(runPh * Math.PI * 2) : st.walk != null ? Math.sin(st.walk * Math.PI * 2) : dance ? Math.sin(t * 4.2) : 0;
  // shadow
  c.fillStyle = 'rgba(30,20,10,.13)'; c.beginPath(); c.ellipse(lie ? dir * 130 : 2, 5, lie ? 210 : 62, 12, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(30,20,10,.2)'; c.beginPath(); c.ellipse(lie ? dir * 130 : 0, 4, lie ? 185 : 46, 9, 0, 0, Math.PI * 2); c.fill();
  if (lie) { c.beginPath(); c.ellipse(dir * 232, -30, 88, 28, 0, 0, Math.PI * 2); fillStroke(c, '#bcd9ea', 3); c.strokeStyle = '#7fb3d9'; c.lineWidth = 4; c.beginPath(); c.moveTo(dir * 232 - 78, -30); c.lineTo(dir * 232 + 78, -30); c.stroke(); c.rotate(dir * 1.38); }
  if (run) { c.translate(0, -Math.abs(Math.cos(runPh * Math.PI * 2)) * 13); c.rotate(dir * 0.1); }
  if (walkPose) { c.translate(0, -Math.abs(Math.cos(runPh * Math.PI * 2)) * 5); c.rotate(dir * 0.04); }
  if (dance) { c.translate(Math.sin(t * 4.2) * 7, -Math.abs(Math.sin(t * 4.2)) * 12); c.rotate(Math.sin(t * 4.2) * 0.09); }
  if (sit) { c.fillStyle = '#8a5a36'; rr(c, -54, -60, 108, 13, 4); fillStroke(c, '#8a5a36', 3); c.fillRect(-46, -47, 11, 47); c.fillRect(35, -47, 11, 47); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(-46, -47, 11, 47); c.strokeRect(35, -47, 11, 47); }
  if (ch.species && ['cat', 'dog', 'cow', 'goat'].includes(ch.species) && !lie) { c.strokeStyle = shade(skin, 0.8); c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(-dir * 24, hipY + 18); c.quadraticCurveTo(-dir * 72, hipY + 6, -dir * 66, hipY - 44 + Math.sin(t * 4) * 7); c.stroke(); if (ch.species === 'cow') { c.fillStyle = '#4a3423'; c.beginPath(); c.ellipse(-dir * 66, hipY - 48 + Math.sin(t * 4) * 7, 8, 13, 0, 0, Math.PI * 2); c.fill(); } }
  // legs
  const legC = longDress ? skin : ch.bottom === 'lungi' || ch.bottom === 'shorts' ? skin : ch.bottomColor;
  const lx = 13; const step = sway * 16; let feet = [[-lx - step, -1], [lx + step, -1]];
  if (run || walkPose) {
    const co = Math.cos(runPh * Math.PI * 2);
    const f1 = [-lx + sway * 40, -6 - Math.max(0, co) * 30]; const f2 = [lx - sway * 40, -6 - Math.max(0, -co) * 30];
    [[-lx, f1], [lx, f2]].forEach(([hx, f]) => { const kx = (hx + f[0]) / 2 + dir * 20; const ky = (hipY + 10 + f[1]) / 2 - 6; limb(c, hx, hipY + 10, kx, ky, legC, 13); limb(c, kx, ky, f[0], f[1], legC, 12); });
    feet = [[f1[0], f1[1] + 5], [f2[0], f2[1] + 5]];
  } else if (sit) {
    [[-lx, -35], [lx, 35]].forEach(([hx, kx]) => { limb(c, hx, hipY + 8, kx, -46, legC, 13); limb(c, kx, -46, kx, -6, legC, 12); });
    feet = [[-35, -1], [35, -1]];
  } else { limb(c, -lx, hipY + 10, -lx - step, -6, legC, 13); limb(c, lx, hipY + 10, lx + step, -6, legC, 13); }
  feet.forEach(([fx, fy]) => { const shoe = ch.shoes || 'shoe'; const sc = ch.shoeColor || '#3b2a20';
    if (shoe === 'bare') { c.beginPath(); c.ellipse(fx + 6 * dir, fy, 12, 6, 0, 0, Math.PI * 2); fillStroke(c, skin, 2.5); c.fillStyle = shade(skin, 0.8); [-4, 0, 4].forEach((dx) => { c.beginPath(); c.arc(fx + 13 * dir + dx, fy - 2, 2, 0, Math.PI * 2); c.fill(); }); }
    else if (shoe === 'sandal') { c.fillStyle = '#8a5a36'; c.beginPath(); c.ellipse(fx + 6 * dir, fy + 2, 14, 4.5, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#5a3a24'; c.lineWidth = 3; c.beginPath(); c.moveTo(fx, fy + 1); c.lineTo(fx + 8 * dir, fy - 6); c.lineTo(fx + 13 * dir, fy + 1); c.stroke(); }
    else if (shoe === 'sneaker') { rr(c, fx - 8, fy - 9, 28, 11, 5); fillStroke(c, sc, 2.5); c.fillStyle = '#fff'; c.fillRect(fx - 8, fy - 1, 28, 4); c.strokeStyle = '#fff'; c.lineWidth = 2; [0, 6, 12].forEach((dx) => { c.beginPath(); c.moveTo(fx - 2 + dx, fy - 8); c.lineTo(fx + 2 + dx, fy - 3); c.stroke(); }); }
    else if (shoe === 'boot') { rr(c, fx - 8, fy - 26, 17, 24, 4); fillStroke(c, sc, 2.5); rr(c, fx - 8, fy - 8, 29, 10, 4); fillStroke(c, sc, 2.5); c.fillStyle = shade(sc, 1.4); c.fillRect(fx - 8, fy - 26, 17, 5); }
    else if (shoe === 'heel') { c.beginPath(); c.moveTo(fx - 8, fy - 8); c.quadraticCurveTo(fx + 14 * dir, fy - 10, fx + 16 * dir, fy); c.lineTo(fx - 2, fy); c.lineTo(fx - 4, fy + 7); c.lineTo(fx - 9, fy + 7); c.closePath(); fillStroke(c, sc, 2.5); }
    else { c.fillStyle = sc; c.beginPath(); c.ellipse(fx + 6 * dir, fy, 13, 6.5, 0, 0, Math.PI * 2); c.fill(); }
  });
  // bottoms
  if (!longDress && sit) { rr(c, -31, hipY - 8, 62, 34, 8); fillStroke(c, ch.bottomColor); }
  else if (!longDress) {
    if (ch.bottom === 'lungi') { c.beginPath(); c.moveTo(-30, hipY - 4); c.lineTo(30, hipY - 4); c.lineTo(run ? 30 : 34, run ? -48 : -26); c.lineTo(run ? -30 : -34, run ? -48 : -26); c.closePath(); fillStroke(c, ch.bottomColor); c.save(); c.clip(); c.strokeStyle = shade(ch.bottomColor, 1.35); c.lineWidth = 3; for (let i = -40; i < 40; i += 14) { c.beginPath(); c.moveTo(i, hipY); c.lineTo(i, -20); c.stroke(); } for (let j = hipY + 8; j < -20; j += 14) { c.beginPath(); c.moveTo(-40, j); c.lineTo(40, j); c.stroke(); } c.restore(); }
    else if (ch.bottom === 'shorts') { c.beginPath(); c.moveTo(-28, hipY - 4); c.lineTo(28, hipY - 4); c.lineTo(31, hipY + 38); c.lineTo(-31, hipY + 38); c.closePath(); fillStroke(c, ch.bottomColor); }
    else if (ch.bottom === 'pajama') {
      // Pajama is its own garment, not pants: loose striped legs,
      // drawstring bow, and white ankle cuffs (BUG-A12 + B).
      [-1, 1].forEach((side) => { c.beginPath(); c.moveTo(side * 4, hipY - 4); c.lineTo(side * 30, hipY - 4); c.lineTo(side * 34, -14); c.lineTo(side * 6, -14); c.closePath(); fillStroke(c, ch.bottomColor); c.save(); c.clip(); c.strokeStyle = shade(ch.bottomColor, 0.78); c.lineWidth = 3; c.beginPath(); c.moveTo(side * 20, hipY); c.lineTo(side * 22, -14); c.stroke(); c.restore(); rr(c, side > 0 ? 4 : -36, -20, 32, 9, 3); fillStroke(c, '#ffffff', 2.5); });
      rr(c, -28, hipY - 8, 56, 14, 6); fillStroke(c, shade(ch.bottomColor, 0.9));
      c.strokeStyle = shade(ch.bottomColor, 0.7); c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(-5, hipY - 2); c.lineTo(0, hipY + 8); c.lineTo(5, hipY - 2); c.stroke();
    } else if (ch.bottom === 'jeans') {
      rr(c, -27, hipY - 6, 54, 22, 6); fillStroke(c, ch.bottomColor);
      c.strokeStyle = '#e8a13c'; c.lineWidth = 2.2; c.setLineDash([4, 3]);
      [-lx, lx].forEach((fx) => { c.beginPath(); c.moveTo(fx - 8, hipY + 14); c.lineTo(fx - 8, -16); c.moveTo(fx + 8, hipY + 14); c.lineTo(fx + 8, -16); c.stroke(); });
      c.setLineDash([]); c.strokeStyle = shade(ch.bottomColor, 0.7);
      [-1, 1].forEach((sd) => { c.beginPath(); c.arc(sd * 16, hipY + 8, 9, 0.2, Math.PI * 0.8); c.stroke(); });
    } else if (ch.bottom === 'cargo') {
      rr(c, -27, hipY - 6, 54, 22, 6); fillStroke(c, ch.bottomColor);
      [-1, 1].forEach((sd) => { rr(c, sd > 0 ? 6 : -26, hipY + 34, 20, 24, 4); fillStroke(c, shade(ch.bottomColor, 0.88), 2.5); c.fillStyle = shade(ch.bottomColor, 0.7); c.fillRect(sd > 0 ? 6 : -26, hipY + 34, 20, 7); });
    } else if (ch.bottom === 'skirt') {
      c.beginPath(); c.moveTo(-26, hipY - 4); c.lineTo(26, hipY - 4); c.lineTo(42, hipY + 52); c.quadraticCurveTo(0, hipY + 62, -42, hipY + 52); c.closePath(); fillStroke(c, ch.bottomColor);
      c.strokeStyle = shade(ch.bottomColor, 0.75); c.lineWidth = 2.5;
      [-24, -12, 0, 12, 24].forEach((dx) => { c.beginPath(); c.moveTo(dx * 0.7, hipY); c.lineTo(dx * 1.5, hipY + 54); c.stroke(); });
    } else if (ch.bottom === 'salwar') {
      [-1, 1].forEach((side) => { c.beginPath(); c.moveTo(side * 3, hipY - 4); c.quadraticCurveTo(side * 36, hipY + 30, side * 30, -22); c.lineTo(side * 7, -22); c.quadraticCurveTo(side * 10, hipY + 30, side * 3, hipY - 4); fillStroke(c, ch.bottomColor); rr(c, side > 0 ? 5 : -32, -24, 27, 8, 3); fillStroke(c, shade(ch.bottomColor, 0.8), 2.5); });
    } else if (ch.bottom === 'dhoti') {
      c.beginPath(); c.moveTo(-28, hipY - 4); c.lineTo(28, hipY - 4); c.lineTo(24, -30); c.lineTo(4, -30); c.lineTo(0, hipY + 26); c.lineTo(-4, -30); c.lineTo(-24, -30); c.closePath(); fillStroke(c, ch.bottomColor);
      c.strokeStyle = '#c8323a'; c.lineWidth = 4; c.beginPath(); c.moveTo(-24, -34); c.lineTo(-4, -34); c.moveTo(4, -34); c.lineTo(24, -34); c.stroke();
      c.strokeStyle = shade(ch.bottomColor, 0.8); c.lineWidth = 2.5; c.beginPath(); c.moveTo(-20, hipY + 6); c.quadraticCurveTo(0, hipY + 20, 20, hipY + 6); c.stroke();
    } else if (ch.bottom === 'leggings') {
      c.strokeStyle = shade(ch.bottomColor, 0.85); c.lineWidth = 3;
      [-lx, lx].forEach((fx) => { c.beginPath(); c.moveTo(fx - 6, -18); c.lineTo(fx + 6, -18); c.stroke(); });
      rr(c, -25, hipY - 6, 50, 18, 8); fillStroke(c, ch.bottomColor);
    } else {
      // Pants: wider waistband + front crease lines.
      rr(c, -27, hipY - 6, 54, 22, 6); fillStroke(c, ch.bottomColor);
      c.strokeStyle = shade(ch.bottomColor, 0.72); c.lineWidth = 2.5;
      [-lx, lx].forEach((fx) => { c.beginPath(); c.moveTo(fx, hipY + 14); c.lineTo(fx, -16); c.stroke(); });
    }
  }
  // torso / dress
  const top = ch.ghost ? '#e8ebee' : ch.top; const sh = STICK ? 24 : ch.body === 'slim' ? 24 : ch.body === 'strong' ? 37 : ch.body === 'round' ? 39 : 30; const sleeveLen = ['vest', 'sareeBlouse'].includes(ch.outfit) ? 0.12 : ['tshirt', 'frock', 'school', 'jersey'].includes(ch.outfit) ? 0.38 : 0.62;
  if (longDress) {
    const hem = ch.outfit === 'frock' ? -34 : -10; const wid = ch.outfit === 'frock' ? 40 : 34;
    c.beginPath(); c.moveTo(-sh + 2, topY + 8); c.quadraticCurveTo(0, topY - 4, sh - 2, topY + 8); c.lineTo(wid, hem); c.quadraticCurveTo(0, hem + 6, -wid, hem); c.closePath(); fillStroke(c, top);
    if (ch.outfit === 'sari') { c.save(); c.clip(); c.fillStyle = shade(top, 1.25); c.beginPath(); c.moveTo(-sh, topY); c.lineTo(-sh + 22, topY); c.lineTo(sh + 6, hipY + 30); c.lineTo(sh + 6, hipY + 52); c.closePath(); c.fill(); c.strokeStyle = '#d8b44a'; c.lineWidth = 4; c.beginPath(); c.moveTo(-wid, hem - 6); c.lineTo(wid, hem - 6); c.stroke(); c.restore(); }
    if (ch.outfit === 'kameez') { c.strokeStyle = shade(top, 0.8); c.lineWidth = 3; c.beginPath(); c.moveTo(-14, topY + 4); c.lineTo(14, topY + 4); c.stroke(); }
    if (ch.outfit === 'burka') { c.save(); c.clip(); c.fillStyle = shade(top, 0.85); c.fillRect(-4, topY, 8, -topY); c.restore(); }
    if (ch.outfit === 'lehenga') { c.save(); c.clip(); c.fillStyle = '#d8b44a'; c.fillRect(-wid, hem - 14, wid * 2, 8); c.fillStyle = shade(top, 1.3); for (let i = -3; i <= 3; i += 1) { c.beginPath(); c.arc(i * 11, hipY + 34, 4, 0, Math.PI * 2); c.fill(); } c.restore(); rr(c, -sh + 4, topY + 34, (sh - 4) * 2, 9, 4); fillStroke(c, '#d8b44a', 2.5); }
    if (ch.outfit === 'gown') { c.save(); c.clip(); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(-8, topY); c.lineTo(10, hem); c.lineTo(24, hem); c.lineTo(4, topY); c.closePath(); c.fill(); c.restore(); c.fillStyle = '#fff'; [-16, 0, 16].forEach((dx) => { c.beginPath(); c.arc(dx, hem - 18, 3, 0, Math.PI * 2); c.fill(); }); }
    if (ch.outfit === 'kurti') { c.strokeStyle = shade(top, 0.75); c.lineWidth = 3; c.beginPath(); c.moveTo(0, topY + 6); c.lineTo(0, hem - 8); c.stroke(); c.fillStyle = '#d8b44a'; for (let i = 0; i < 5; i += 1) { c.beginPath(); c.arc(0, topY + 20 + i * 20, 3, 0, Math.PI * 2); c.fill(); } }
    if (ch.outfit === 'coat' || ch.outfit === 'raincoat') { c.strokeStyle = shade(top, 0.7); c.lineWidth = 3; c.beginPath(); c.moveTo(0, topY + 8); c.lineTo(0, hem - 6); c.stroke(); c.fillStyle = shade(top, 0.65); for (let i = 0; i < 4; i += 1) { c.beginPath(); c.arc(7, topY + 26 + i * 24, 3, 0, Math.PI * 2); c.fill(); } rr(c, -wid + 4, hipY + 16, (wid - 4) * 2, 10, 4); fillStroke(c, shade(top, 0.72), 2.5); if (ch.outfit === 'raincoat') { c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.moveTo(-14, topY + 10); c.lineTo(-4, hem - 12); c.lineTo(4, hem - 12); c.lineTo(-4, topY + 10); c.closePath(); c.fill(); } }
  } else {
    const bodyBottom = ch.outfit === 'panjabi' ? hipY + 44 : hipY + 6;
    c.beginPath(); c.moveTo(-sh, topY + 10); c.quadraticCurveTo(-sh, topY, -sh + 10, topY); c.lineTo(sh - 10, topY); c.quadraticCurveTo(sh, topY, sh, topY + 10); c.lineTo(sh - 2, bodyBottom); c.lineTo(-sh + 2, bodyBottom); c.closePath(); fillStroke(c, top);
    c.save(); c.clip(); c.fillStyle = CEL ? 'rgba(0,0,0,.20)' : 'rgba(0,0,0,.10)'; c.fillRect(sh * 0.35 * dir - (dir < 0 ? sh : 0), topY, sh, bodyBottom - topY);
    if (ch.outfit === 'shirt' || ch.outfit === 'school') { c.strokeStyle = shade(top, 0.75); c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, topY + 8); c.lineTo(0, bodyBottom); c.stroke(); c.fillStyle = shade(top, 0.75); for (let i = 0; i < 4; i += 1) { c.beginPath(); c.arc(4, topY + 22 + i * 18, 2.2, 0, Math.PI * 2); c.fill(); } c.fillStyle = shade(top, 0.9); c.beginPath(); c.moveTo(-12, topY); c.lineTo(0, topY + 14); c.lineTo(12, topY); c.closePath(); c.fill(); }
    if (ch.outfit === 'panjabi') { c.strokeStyle = shade(top, 0.75); c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, topY + 4); c.lineTo(0, topY + 40); c.stroke(); }
    if (ch.outfit === 'vest') { c.fillStyle = skin; c.beginPath(); c.moveTo(-14, topY - 2); c.quadraticCurveTo(0, topY + 22, 14, topY - 2); c.fill(); }
    if (ch.outfit === 'hoodie') { c.fillStyle = shade(top, 0.85); c.beginPath(); c.arc(0, topY + 2, 20, Math.PI, 0); c.fill(); rr(c, -18, hipY - 26, 36, 24, 6); c.fillStyle = shade(top, 0.88); c.fill(); c.strokeStyle = shade(top, 0.65); c.lineWidth = 2.5; c.stroke(); c.beginPath(); c.moveTo(-6, topY + 12); c.lineTo(-8, topY + 34); c.moveTo(6, topY + 12); c.lineTo(8, topY + 34); c.stroke(); }
    if (ch.outfit === 'jacket' || ch.outfit === 'blazer') { c.fillStyle = '#f4f1ea'; c.beginPath(); c.moveTo(-12, topY); c.lineTo(0, bodyBottom); c.lineTo(12, topY); c.closePath(); c.fill(); c.strokeStyle = shade(top, 0.6); c.lineWidth = 3; c.beginPath(); c.moveTo(-12, topY); c.lineTo(0, bodyBottom); c.lineTo(12, topY); c.stroke(); if (ch.outfit === 'jacket') { c.strokeStyle = '#c9c9c9'; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(-16, topY + 8); c.lineTo(-8, bodyBottom - 6); c.moveTo(16, topY + 8); c.lineTo(8, bodyBottom - 6); c.stroke(); c.setLineDash([]); } }
    if (ch.outfit === 'sweater') { c.fillStyle = shade(top, 1.35); [-30, 0, 30].forEach((dy) => c.fillRect(-sh, topY + 42 + dy, sh * 2, 9)); c.strokeStyle = shade(top, 0.7); c.lineWidth = 3; c.beginPath(); c.arc(0, topY + 2, 13, 0, Math.PI); c.stroke(); }
    if (ch.outfit === 'jersey') { c.fillStyle = '#fff'; c.font = 'bold 34px Arial'; c.textAlign = 'center'; c.fillText('10', 0, topY + 62); c.fillRect(-sh, topY + 76, sh * 2, 7); }
    if (ch.outfit === 'apron') { c.fillStyle = '#fbf7ec'; c.beginPath(); c.moveTo(-14, topY + 16); c.lineTo(14, topY + 16); c.lineTo(20, bodyBottom); c.lineTo(-20, bodyBottom); c.closePath(); c.fill(); c.strokeStyle = '#b9a89a'; c.lineWidth = 2.5; c.stroke(); rr(c, -11, hipY - 22, 22, 16, 3); c.stroke(); }
    if (ch.outfit === 'doctorcoat') { c.fillStyle = '#ffffff'; c.fillRect(-sh, topY, sh * 2, bodyBottom - topY + 18); c.strokeStyle = '#9aa5ad'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-10, topY); c.lineTo(0, topY + 44); c.lineTo(10, topY); c.stroke(); c.strokeStyle = '#2a2a2a'; c.lineWidth = 4; c.beginPath(); c.arc(0, topY + 30, 17, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); c.fillStyle = '#c8323a'; c.beginPath(); c.arc(15, topY + 44, 6, 0, Math.PI * 2); c.fill(); }
    if (ch.outfit === 'police' || ch.outfit === 'army') { c.fillStyle = '#d8b44a'; c.beginPath(); c.arc(-14, topY + 34, 7, 0, Math.PI * 2); c.fill(); c.fillRect(-sh, topY + 6, 16, 7); c.fillRect(sh - 16, topY + 6, 16, 7); c.fillStyle = shade(top, 0.7); c.fillRect(-sh, hipY - 4, sh * 2, 10); c.fillStyle = '#d8b44a'; c.fillRect(-6, hipY - 3, 12, 8); if (ch.outfit === 'army') { c.fillStyle = 'rgba(40,70,35,.55)'; [[-18, 30], [8, 48], [-6, 72], [16, 22]].forEach(([dx, dy]) => { c.beginPath(); c.ellipse(dx, topY + dy, 11, 6, 0.5, 0, Math.PI * 2); c.fill(); }); } }
    if (ch.outfit === 'sareeBlouse') { c.fillStyle = shade(top, 1.3); c.beginPath(); c.moveTo(-sh, topY + 6); c.lineTo(-sh + 20, topY); c.lineTo(sh, hipY + 2); c.lineTo(sh, hipY + 18); c.closePath(); c.fill(); c.strokeStyle = '#d8b44a'; c.lineWidth = 4; c.beginPath(); c.moveTo(-sh, topY + 14); c.lineTo(sh, hipY + 16); c.stroke(); }
    if (ch.outfit === 'suit') { c.fillStyle = '#f4f4f4'; c.beginPath(); c.moveTo(-10, topY); c.lineTo(0, topY + 40); c.lineTo(10, topY); c.fill(); c.fillStyle = '#b3262e'; c.beginPath(); c.moveTo(-4, topY + 6); c.lineTo(4, topY + 6); c.lineTo(3, topY + 40); c.lineTo(0, topY + 46); c.lineTo(-3, topY + 40); c.closePath(); c.fill(); }
    c.restore();
  }
  if (ch.gamcha === 'shoulder') { c.save(); c.fillStyle = '#c7323a'; c.beginPath(); c.moveTo(-sh + 2, topY + 4); c.lineTo(-sh + 18, topY - 2); c.lineTo(-6, hipY + 10); c.lineTo(-18, hipY + 14); c.closePath(); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; for (let i = 0; i < 4; i += 1) { c.beginPath(); c.moveTo(-sh + 4 + i * 4, topY + 6 + i * 22); c.lineTo(-sh + 18 + i * 4, topY + i * 22); c.stroke(); } c.restore(); }
  if (ch.necklace && ch.necklace !== 'none' && !longDress) { c.strokeStyle = ch.necklace === 'pearl' ? '#f4ead8' : '#d8b44a'; c.lineWidth = ch.necklace === 'pearl' ? 5 : 3; c.setLineDash(ch.necklace === 'pearl' ? [1, 7] : []); c.beginPath(); c.arc(0, topY + 6, 17, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); c.setLineDash([]); if (ch.necklace === 'pendant') { c.fillStyle = '#c8323a'; c.beginPath(); c.moveTo(0, topY + 24); c.lineTo(7, topY + 34); c.lineTo(0, topY + 44); c.lineTo(-7, topY + 34); c.closePath(); fillStroke(c, '#c8323a', 2); } }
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
    walk: { l: [-sh - 8 - sway * 20, hipY + 6], r: [sh + 8 + sway * 20, hipY + 6] },
    dance: { le: [-sh - 30, sy - 2], l: [-sh - 48, sy - 58 + Math.sin(t * 4.2) * 14], re: [sh + 30, sy - 2], r: [sh + 48, sy - 58 - Math.sin(t * 4.2) * 14] },
    hug: { le: [-sh - 6, sy + 40], l: [sh + 34, sy + 26], re: [sh + 6, sy + 46], r: [-sh - 30, sy + 34], front: 'both' },
    eat: { le: [-sh - 18, sy + 42], l: [-16, sy + 34], re: [sh + 18, sy + 40], r: [10, chinY + 16 + Math.sin(t * 3.4) * 7], front: 'both' },
    read: { le: [-sh - 16, sy + 44], l: [-24, sy + 30], re: [sh + 16, sy + 44], r: [24, sy + 30], front: 'both' },
  }[ps] || { l: [-sh - 8, hipY + 6], r: [sh + 8, hipY + 6] };
  const sleeve = longDress ? (ch.outfit === 'sari' ? skin : top) : top; const sl = ch.outfit === 'sari' ? 0.25 : sleeveLen;
  const m = (q) => (q ? [q[0] * dir, q[1]] : null);
  const drawArm = (side) => { const sh0 = side === 'l' ? [-sh + 3, sy] : [sh - 3, sy]; const S0 = m(sh0); const E = m(A[`${side}e`]); const Hh = m(A[side]); arm(c, S0, E, Hh, sleeve, skin, sl); if (side === 'r' && ps === 'phone') { c.save(); c.translate(Hh[0], Hh[1]); rr(c, -8, -18, 16, 30, 3); fillStroke(c, '#222', 2.5); c.restore(); } };
  const front = A.front;
  if (front !== 'both') { drawArm('l'); if (front !== 'r') drawArm('r'); }
  if (ps === 'eat') { c.beginPath(); c.ellipse(0, sy + 44, 34, 10, 0, 0, Math.PI * 2); fillStroke(c, '#f4f1ea', 3); c.fillStyle = '#fff8e6'; c.beginPath(); c.ellipse(0, sy + 40, 24, 8, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#e8a13c'; c.beginPath(); c.ellipse(8, sy + 39, 9, 5, 0, 0, Math.PI * 2); c.fill(); }
  if (ps === 'read') { c.save(); c.translate(0, sy + 34); c.rotate(-0.06); c.beginPath(); c.moveTo(0, -24); c.quadraticCurveTo(-26, -32, -46, -24); c.lineTo(-46, 22); c.quadraticCurveTo(-24, 14, 0, 22); c.quadraticCurveTo(24, 14, 46, 22); c.lineTo(46, -24); c.quadraticCurveTo(26, -32, 0, -24); c.closePath(); fillStroke(c, '#fffaf0', 3); c.strokeStyle = '#b9a89a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -24); c.lineTo(0, 22); c.stroke(); c.strokeStyle = '#8a97a5'; [-12, -2, 8].forEach((dy) => { c.beginPath(); c.moveTo(-38, dy); c.lineTo(-8, dy - 3); c.moveTo(8, dy - 3); c.lineTo(38, dy); c.stroke(); }); c.restore(); }
  // neck + head
  const hy = topY - R + 10 + (st.talk ? Math.sin(t * 9) * 0.8 : 0); const nod = st.nod ? Math.sin(t * 5) * 2.5 : 0;
  c.save(); c.translate(0, hy + nod);
  const hairC = ch.ghost ? '#0b0b0d' : ch.hairColor;
  // hair behind
  if (ch.hair === 'long' || ch.hair === 'ghost') { c.beginPath(); c.moveTo(-R - 4, -10); c.quadraticCurveTo(-R - 10, R * (ch.hair === 'ghost' ? 2.1 : 1.3), -R * 0.4, R * (ch.hair === 'ghost' ? 2.2 : 1.35)); c.lineTo(R * 0.4, R * (ch.hair === 'ghost' ? 2.2 : 1.35)); c.quadraticCurveTo(R + 10, R * (ch.hair === 'ghost' ? 2.1 : 1.3), R + 4, -10); c.closePath(); fillStroke(c, hairC); }
  if (ch.hair === 'ponytail') { c.beginPath(); c.moveTo(R * 0.55, -R * 0.75); c.quadraticCurveTo(R * 1.25, -R * 0.2, R * 1.05, R * 1.25); c.quadraticCurveTo(R * 0.72, R * 1.3, R * 0.62, R * 0.4); c.closePath(); fillStroke(c, hairC); c.fillStyle = '#c8323a'; c.beginPath(); c.arc(R * 0.6, -R * 0.72, 8, 0, Math.PI * 2); c.fill(); }
  if (ch.hair === 'twintails') { [-1, 1].forEach((sd) => { c.beginPath(); c.moveTo(sd * R * 0.72, -R * 0.55); c.quadraticCurveTo(sd * R * 1.3, R * 0.2, sd * R * 1.12, R * 1.15); c.quadraticCurveTo(sd * R * 0.78, R * 1.2, sd * R * 0.7, R * 0.3); c.closePath(); fillStroke(c, hairC); c.fillStyle = '#e86aa8'; c.beginPath(); c.arc(sd * R * 0.74, -R * 0.55, 8, 0, Math.PI * 2); c.fill(); }); }
  if (ch.hair === 'bob' || ch.hair === 'wavy') { c.beginPath(); c.moveTo(-R - 6, -R * 0.4); c.quadraticCurveTo(-R - 12, R * 0.85, -R * 0.55, R * 0.95); c.lineTo(R * 0.55, R * 0.95); c.quadraticCurveTo(R + 12, R * 0.85, R + 6, -R * 0.4); c.quadraticCurveTo(0, -R * 1.25, -R - 6, -R * 0.4); fillStroke(c, hairC); if (ch.hair === 'wavy') { c.strokeStyle = shade(hairC.startsWith('#') ? hairC : '#1b1410', 1.7); c.lineWidth = 3; [-0.8, 0.8].forEach((sd) => { c.beginPath(); for (let i = 0; i <= 5; i += 1) { const yy = -R * 0.2 + i * R * 0.2; const xx = sd * R * (0.92 + (i % 2 ? 0.08 : -0.04)); if (i === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy); } c.stroke(); }); } }
  if (ch.hair === 'braid') { for (let i = 0; i < 5; i += 1) { c.beginPath(); c.ellipse(R * 0.82, R * 0.2 + i * 17, 9, 11, 0, 0, Math.PI * 2); fillStroke(c, hairC, 3); } }
  if (ch.hair === 'hijab') { c.beginPath(); c.moveTo(-R - 12, 0); c.quadraticCurveTo(-R - 18, R * 1.45, -R * 0.2, R * 1.55); c.lineTo(R * 0.2, R * 1.55); c.quadraticCurveTo(R + 18, R * 1.45, R + 12, 0); c.closePath(); fillStroke(c, ch.top === '#e9e4d8' ? '#6d3f5c' : shade(ch.top, 0.85)); }
  // species ears/horns behind head
  if (ch.species === 'cat' || ch.species === 'alien') { [-1, 1].forEach((e) => { c.beginPath(); c.moveTo(e * R * 0.45, -R * 0.78); c.lineTo(e * R * 0.78, -R * 1.42); c.lineTo(e * R * 0.95, -R * 0.55); c.closePath(); fillStroke(c, ch.species === 'alien' ? '#7ac74f' : skin); c.fillStyle = '#f2a7bb'; c.beginPath(); c.moveTo(e * R * 0.62, -R * 0.8); c.lineTo(e * R * 0.76, -R * 1.18); c.lineTo(e * R * 0.84, -R * 0.66); c.closePath(); c.fill(); }); }
  if (ch.species === 'dog') { [-1, 1].forEach((e) => { c.beginPath(); c.ellipse(e * R * 0.92, -R * 0.18, 17, 38, e * 0.22, 0, Math.PI * 2); fillStroke(c, shade(skin, 0.72)); }); }
  if (ch.species === 'cow' || ch.species === 'goat') { [-1, 1].forEach((e) => { c.strokeStyle = '#e8dcc0'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(e * R * 0.55, -R * 0.82); c.quadraticCurveTo(e * R * 1.05, -R * 1.15, e * R * 1.12, -R * (ch.species === 'goat' ? 1.35 : 0.95)); c.stroke(); c.beginPath(); c.ellipse(e * R * 0.98, -R * 0.35, 20, 11, e * 0.5, 0, Math.PI * 2); fillStroke(c, skin, 3); }); }
  if (ch.species === 'bird') { c.fillStyle = '#e86a2a'; [-14, 0, 14].forEach((dx, i) => { c.beginPath(); c.ellipse(dx, -R * (1.08 + (i === 1 ? 0.14 : 0)), 8, 22, dx * 0.012, 0, Math.PI * 2); c.fill(); }); }
  if (ch.species === 'robot') { c.strokeStyle = '#7a8794'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -R); c.lineTo(0, -R * 1.42); c.stroke(); c.fillStyle = '#e83b3b'; c.beginPath(); c.arc(0, -R * 1.5, 10, 0, Math.PI * 2); c.fill(); [-1, 1].forEach((e) => { rr(c, e > 0 ? R - 4 : -R - 14, -16, 18, 34, 5); fillStroke(c, '#9aa7b4', 3); }); }
  // ears + head (face shape changes the silhouette)
  if (!ch.species || ch.species === 'human') [-1, 1].forEach((e) => { c.beginPath(); c.ellipse(e * (R - 2), 8, 10, 14, 0, 0, Math.PI * 2); fillStroke(c, skin, 3); });
  const fs = ch.faceShape || 'round';
  const headPath = () => { c.beginPath(); if (fs === 'square') { rr(c, -R * 0.92, -R * 0.95, R * 1.84, R * 1.9, 26); } else if (fs === 'oval') { c.ellipse(0, 0, R * 0.84, R * 1.05, 0, 0, Math.PI * 2); } else if (fs === 'long') { c.ellipse(0, R * 0.06, R * 0.8, R * 1.14, 0, 0, Math.PI * 2); } else { c.ellipse(0, 0, R, R * 0.98, 0, 0, Math.PI * 2); } };
  headPath(); fillStroke(c, ch.species === 'alien' ? '#a8dd8a' : ch.species === 'robot' ? '#c7d2dc' : skin);
  if (ch.species === 'cow') { c.fillStyle = 'rgba(90,60,40,.5)'; c.beginPath(); c.ellipse(-R * 0.45, -R * 0.35, 24, 16, 0.5, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(R * 0.55, R * 0.28, 18, 12, -0.4, 0, Math.PI * 2); c.fill(); }
  if (ch.earrings && ch.earrings !== 'none') { [-1, 1].forEach((e) => { if (ch.earrings === 'stud') { c.fillStyle = '#d8b44a'; c.beginPath(); c.arc(e * (R - 2), 18, 5, 0, Math.PI * 2); c.fill(); } else if (ch.earrings === 'hoop') { c.strokeStyle = '#d8b44a'; c.lineWidth = 3.5; c.beginPath(); c.arc(e * (R - 1), 30, 10, 0, Math.PI * 2); c.stroke(); } else { c.fillStyle = '#d8b44a'; c.beginPath(); c.arc(e * (R - 2), 16, 4.5, 0, Math.PI * 2); c.fill(); c.beginPath(); c.moveTo(e * (R - 12), 20); c.lineTo(e * (R + 8), 20); c.lineTo(e * (R - 2), 42); c.closePath(); fillStroke(c, '#d8b44a', 2); } }); }
  c.save(); c.beginPath(); c.ellipse(0, 0, R - 2, R * 0.98 - 2, 0, 0, Math.PI * 2); c.clip(); c.fillStyle = CEL ? 'rgba(120,60,20,.18)' : 'rgba(120,60,20,.10)'; c.beginPath(); c.ellipse(-dir * R * 0.55, R * 0.25, R * 0.9, R * 1.1, 0, 0, Math.PI * 2); c.rect(-R * 2, -R * 2, R * 4, R * 4); c.fill('evenodd'); c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.ellipse(-dir * R * 0.35, -R * 0.45, R * 0.35, R * 0.2, -0.4 * dir, 0, Math.PI * 2); c.fill(); c.restore();
  if (age === 'old' && !ch.ghost) { c.strokeStyle = shade(skin, 0.72); c.lineWidth = 2.2; [[-14, -30], [-10, -22]].forEach(([dx, dy]) => { c.beginPath(); c.moveTo(dx, dy); c.quadraticCurveTo(0, dy - 4, -dx, dy); c.stroke(); }); [-1, 1].forEach((e) => { c.beginPath(); c.moveTo(e * R * 0.5, R * 0.28); c.quadraticCurveTo(e * R * 0.58, R * 0.42, e * R * 0.5, R * 0.55); c.stroke(); }); }
  // hair front
  c.save(); c.beginPath(); c.ellipse(0, 0, R + 1, R * 0.98 + 1, 0, 0, Math.PI * 2); c.clip();
  c.fillStyle = hairC;
  if (['short', 'side', 'long', 'bun', 'braid', 'spiky', 'ponytail', 'twintails', 'bob', 'wavy', 'topknot'].includes(ch.hair)) { c.beginPath(); c.moveTo(-R - 2, -2); c.quadraticCurveTo(-R, -R * 1.15, 0, -R * 1.02); c.quadraticCurveTo(R, -R * 1.15, R + 2, -2); if (ch.hair === 'side') { c.quadraticCurveTo(R * 0.6, -R * 0.62, -R * 0.2, -R * 0.48); c.quadraticCurveTo(-R * 0.7, -R * 0.4, -R - 2, -2); } else if (female) { c.quadraticCurveTo(R * 0.55, -R * 0.5, 0, -R * 0.62); c.quadraticCurveTo(-R * 0.55, -R * 0.5, -R - 2, -2); } else { c.quadraticCurveTo(R * 0.3, -R * 0.62, -R * 0.1, -R * 0.55); c.quadraticCurveTo(-R * 0.7, -R * 0.5, -R - 2, -2); } c.fill(); }
  if (ch.hair === 'afro') { for (let i = 0; i < 17; i += 1) { const a = Math.PI + (i / 16) * Math.PI; c.beginPath(); c.arc(Math.cos(a) * R * 1.0, Math.sin(a) * R * 1.0 + 2, 30, 0, Math.PI * 2); c.fill(); } }
  if (ch.hair === 'mohawk') { c.beginPath(); c.moveTo(-13, -R * 0.55); c.quadraticCurveTo(-18, -R * 1.75, 0, -R * 1.85); c.quadraticCurveTo(18, -R * 1.75, 13, -R * 0.55); c.quadraticCurveTo(0, -R * 0.78, -13, -R * 0.55); c.fill(); }
  if (ch.hair === 'undercut') { c.beginPath(); c.moveTo(-R * 0.72, -R * 0.42); c.quadraticCurveTo(-R * 0.7, -R * 1.18, R * 0.25, -R * 1.08); c.quadraticCurveTo(R * 0.85, -R * 1.02, R * 0.8, -R * 0.5); c.quadraticCurveTo(R * 0.2, -R * 0.72, -R * 0.72, -R * 0.42); c.fill(); }
  if (ch.hair === 'curly') { for (let i = 0; i < 11; i += 1) { const a = Math.PI + (i / 10) * Math.PI; c.beginPath(); c.arc(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86 + 4, 17, 0, Math.PI * 2); c.fill(); } }
  if (ch.hair === 'bald') { c.beginPath(); c.ellipse(-R + 6, 2, 12, 22, 0.2, 0, Math.PI * 2); c.ellipse(R - 6, 2, 12, 22, -0.2, 0, Math.PI * 2); c.fill(); }
  if (ch.hair === 'ghost') { c.beginPath(); c.moveTo(-R - 2, R); c.lineTo(-R - 2, -R); c.lineTo(R + 2, -R); c.lineTo(R + 2, R); c.lineTo(R * 0.58, R); c.quadraticCurveTo(R * 0.5, -R * 0.4, 0, -R * 0.62); c.quadraticCurveTo(-R * 0.5, -R * 0.4, -R * 0.58, R); c.closePath(); c.fill(); }
  if (ch.hair === 'hijab') { c.fillStyle = ch.top === '#e9e4d8' ? '#6d3f5c' : shade(ch.top, 0.85); c.beginPath(); c.rect(-R - 4, -R - 4, R * 2 + 8, R * 2 + 8); c.ellipse(0, 6, R * 0.74, R * 0.8, 0, 0, Math.PI * 2, true); c.fill('evenodd'); }
  c.restore();
  if (ch.hair === 'spiky') { c.fillStyle = hairC; c.beginPath(); for (let i = 0; i < 7; i += 1) { const a = Math.PI * 1.1 + (i / 6) * Math.PI * 0.8; c.moveTo(Math.cos(a - 0.12) * R * 0.92, Math.sin(a - 0.12) * R * 0.92); c.lineTo(Math.cos(a) * R * 1.28, Math.sin(a) * R * 1.28); c.lineTo(Math.cos(a + 0.12) * R * 0.92, Math.sin(a + 0.12) * R * 0.92); } c.fill(); }
  if (ch.hair === 'bun') { c.beginPath(); c.arc(0, -R * 1.02, 20, 0, Math.PI * 2); fillStroke(c, hairC, 3); }
  if (ch.hair === 'topknot') { c.beginPath(); c.arc(0, -R * 1.22, 15, 0, Math.PI * 2); fillStroke(c, hairC, 3); c.strokeStyle = '#c8323a'; c.lineWidth = 5; c.beginPath(); c.moveTo(-13, -R * 1.12); c.lineTo(13, -R * 1.12); c.stroke(); }
  if (['short', 'side', 'curly', 'long', 'bun', 'braid', 'spiky', 'ghost'].includes(ch.hair)) { c.beginPath(); c.ellipse(0, 0, R, R * 0.98, 0, Math.PI * 1.05, Math.PI * 1.95); c.lineWidth = LW; c.strokeStyle = INK; c.stroke(); }
  if (ch.gamcha === 'head') { c.save(); c.beginPath(); c.ellipse(0, -R * 0.55, R * 1.02, 15, 0, 0, Math.PI * 2); c.fillStyle = '#d23b3f'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); c.clip(); c.strokeStyle = '#ffffff'; c.lineWidth = 3; for (let i = -R; i < R; i += 12) { c.beginPath(); c.moveTo(i, -R * 0.55 - 15); c.lineTo(i + 6, -R * 0.55 + 15); c.stroke(); } c.restore(); c.beginPath(); c.moveTo(R * 0.9, -R * 0.5); c.lineTo(R * 1.25, -R * 0.62); c.lineTo(R * 1.18, -R * 0.36); c.closePath(); fillStroke(c, '#d23b3f', 3); }
  if (ch.hat && ch.hat !== 'none') { const hc = ch.hatColor || '#2a7a8c';
    if (ch.hat === 'cap') { c.beginPath(); c.arc(0, -R * 0.52, R * 0.92, Math.PI, 0); c.closePath(); fillStroke(c, hc); c.beginPath(); c.ellipse(dir * R * 0.95, -R * 0.52, R * 0.52, 11, 0, 0, Math.PI * 2); fillStroke(c, shade(hc, 0.8), 3); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -R * 1.42, 7, 0, Math.PI * 2); c.fill(); }
    else if (ch.hat === 'tupi') { c.beginPath(); c.moveTo(-R * 0.78, -R * 0.62); c.quadraticCurveTo(0, -R * 1.32, R * 0.78, -R * 0.62); c.lineTo(R * 0.78, -R * 0.42); c.quadraticCurveTo(0, -R * 0.62, -R * 0.78, -R * 0.42); c.closePath(); fillStroke(c, '#fbf7ec'); c.strokeStyle = '#c9b98a'; c.lineWidth = 2.5; for (let i = -3; i <= 3; i += 1) { c.beginPath(); c.moveTo(i * 16, -R * 1.08 + Math.abs(i) * 5); c.lineTo(i * 18, -R * 0.5); c.stroke(); } }
    else if (ch.hat === 'straw') { c.beginPath(); c.ellipse(0, -R * 0.62, R * 1.45, 17, 0, 0, Math.PI * 2); fillStroke(c, '#e3c878'); c.beginPath(); c.arc(0, -R * 0.62, R * 0.72, Math.PI, 0); c.closePath(); fillStroke(c, '#ecd28c'); c.fillStyle = '#c8323a'; c.fillRect(-R * 0.72, -R * 0.72, R * 1.44, 10); }
    else if (ch.hat === 'crown') { c.beginPath(); c.moveTo(-R * 0.72, -R * 0.72); c.lineTo(-R * 0.72, -R * 1.3); c.lineTo(-R * 0.36, -R * 0.95); c.lineTo(0, -R * 1.42); c.lineTo(R * 0.36, -R * 0.95); c.lineTo(R * 0.72, -R * 1.3); c.lineTo(R * 0.72, -R * 0.72); c.closePath(); fillStroke(c, '#f0b43c'); ['#c8323a', '#2a7a8c', '#7a4a8f'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc((i - 1) * R * 0.38, -R * 0.86, 7, 0, Math.PI * 2); c.fill(); }); }
    else if (ch.hat === 'helmet') { c.beginPath(); c.arc(0, -R * 0.38, R * 1.04, Math.PI, 0); c.closePath(); fillStroke(c, hc); c.fillStyle = shade(hc, 0.75); c.fillRect(-R * 1.04, -R * 0.44, R * 2.08, 12); c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 6; c.beginPath(); c.arc(-R * 0.3, -R * 0.72, R * 0.55, Math.PI * 1.05, Math.PI * 1.45); c.stroke(); }
    else if (ch.hat === 'headband') { c.strokeStyle = hc; c.lineWidth = 15; c.beginPath(); c.arc(0, -R * 0.18, R * 0.94, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(R * 0.62, -R * 0.78, 7, 0, Math.PI * 2); c.fill(); }
    else if (ch.hat === 'flower') { const fx = R * 0.66; const fy = -R * 0.82; c.fillStyle = '#e86aa8'; for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2; c.beginPath(); c.ellipse(fx + Math.cos(a) * 13, fy + Math.sin(a) * 13, 11, 7, a, 0, Math.PI * 2); c.fill(); } c.fillStyle = '#f0b43c'; c.beginPath(); c.arc(fx, fy, 8, 0, Math.PI * 2); c.fill(); }
    else if (ch.hat === 'turban') { c.beginPath(); c.ellipse(0, -R * 0.88, R * 0.95, R * 0.52, 0, 0, Math.PI * 2); fillStroke(c, hc); c.strokeStyle = shade(hc, 0.72); c.lineWidth = 4; [-0.25, 0, 0.25].forEach((k) => { c.beginPath(); c.ellipse(0, -R * 0.88 + k * R, R * 0.9, R * 0.34, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); }); c.fillStyle = '#c8323a'; c.beginPath(); c.arc(0, -R * 1.02, 8, 0, Math.PI * 2); c.fill(); }
    else if (ch.hat === 'chef') { rr(c, -R * 0.72, -R * 0.78, R * 1.44, 26, 8); fillStroke(c, '#ffffff'); [-0.5, 0, 0.5].forEach((k) => { c.beginPath(); c.arc(k * R, -R * 1.05, R * 0.42, 0, Math.PI * 2); fillStroke(c, '#ffffff', 3); }); }
    else if (ch.hat === 'witch') { c.beginPath(); c.ellipse(0, -R * 0.66, R * 1.35, 15, 0, 0, Math.PI * 2); fillStroke(c, '#2c2438'); c.beginPath(); c.moveTo(-R * 0.62, -R * 0.66); c.quadraticCurveTo(-R * 0.2, -R * 1.7, R * 0.42, -R * 1.95); c.quadraticCurveTo(R * 0.3, -R * 1.25, R * 0.62, -R * 0.66); c.closePath(); fillStroke(c, '#352b47'); c.fillStyle = '#7a4a8f'; c.fillRect(-R * 0.62, -R * 0.82, R * 1.24, 13); }
  }
  drawFace(c, ch, R, st, skin);
  c.restore();
  if (front === 'both') { drawArm('l'); drawArm('r'); } else if (front === 'r') drawArm('r');
  // hand props: red pen / book / envelope held in the active (r) hand,
  // book cradled at the chest so it reads at waist-up framing too
  if (ch.prop && ch.prop !== 'none' && !lie) {
    const Hh = m(A.r) || [sh + 8, hipY + 6];
    c.save();
    if (ch.prop === 'redpen') {
      c.translate(Hh[0], Hh[1]); c.rotate(dir * -0.7);
      rr(c, -5, -34, 10, 46, 4); fillStroke(c, '#d6202a', 2.5);
      c.fillStyle = '#f4f1ea'; c.fillRect(-5, -34, 10, 9);
      c.beginPath(); c.moveTo(-5, 12); c.lineTo(5, 12); c.lineTo(0, 24); c.closePath(); fillStroke(c, '#f0b43c', 2.5);
      c.fillStyle = '#1b1410'; c.beginPath(); c.arc(0, 22, 2.4, 0, Math.PI * 2); c.fill();
    } else if (ch.prop === 'envelope') {
      c.translate(Hh[0] + dir * 16, Hh[1] - 6); c.rotate(dir * -0.12);
      rr(c, -34, -22, 68, 44, 4); fillStroke(c, '#fbf3dd', 3);
      c.strokeStyle = '#b39b6d'; c.lineWidth = 2.6; c.beginPath();
      c.moveTo(-34, -22); c.lineTo(0, 4); c.lineTo(34, -22); c.stroke();
      c.fillStyle = '#c8323a'; c.fillRect(18, -18, 12, 14);
      c.strokeStyle = '#8a6d3b'; c.lineWidth = 2; c.strokeRect(18, -18, 12, 14);
    } else if (ch.prop === 'book') {
      c.translate(dir * 6, sy + 52); c.rotate(dir * 0.06);
      rr(c, -40, -30, 80, 60, 5); fillStroke(c, '#17694e', 3);
      rr(c, -34, -24, 68, 48, 3); fillStroke(c, '#fbf7ec', 2.5);
      c.strokeStyle = '#9aa5ad'; c.lineWidth = 2.4;
      [-14, -4, 6, 16].forEach((dy) => { c.beginPath(); c.moveTo(-26, dy); c.lineTo(26, dy); c.stroke(); });
      c.fillStyle = '#c8323a'; c.fillRect(-40, -30, 9, 60);
    } else if (ch.prop === 'phone') {
      c.translate(Hh[0], Hh[1]); c.rotate(dir * -0.15); rr(c, -13, -26, 26, 50, 5); fillStroke(c, '#22262e', 3); rr(c, -9, -20, 18, 34, 3); fillStroke(c, '#9fd8ef', 2); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 19, 3, 0, Math.PI * 2); c.fill();
    } else if (ch.prop === 'basket') {
      c.translate(Hh[0] + dir * 14, Hh[1] + 16); c.strokeStyle = '#8a5a36'; c.lineWidth = 5; c.beginPath(); c.arc(0, -16, 26, Math.PI, 0); c.stroke();
      c.beginPath(); c.moveTo(-32, -16); c.lineTo(32, -16); c.lineTo(24, 24); c.lineTo(-24, 24); c.closePath(); fillStroke(c, '#c99a5b', 3);
      c.strokeStyle = '#9a713f'; c.lineWidth = 2.5; [-18, -6, 6, 18].forEach((dx) => { c.beginPath(); c.moveTo(dx, -16); c.lineTo(dx * 0.8, 24); c.stroke(); });
      c.fillStyle = '#e86a2a'; [-14, 2, 16].forEach((dx) => { c.beginPath(); c.arc(dx, -20, 9, 0, Math.PI * 2); c.fill(); });
    } else if (ch.prop === 'lathi') {
      c.strokeStyle = '#7a4a26'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(Hh[0], Hh[1] - 66); c.lineTo(Hh[0] + dir * 12, 2); c.stroke();
      c.strokeStyle = '#a8743f'; c.lineWidth = 3; c.beginPath(); c.moveTo(Hh[0] - 2, Hh[1] - 60); c.lineTo(Hh[0] + dir * 10, -4); c.stroke();
    } else if (ch.prop === 'torch') {
      c.translate(Hh[0], Hh[1]); c.rotate(dir * 0.5); rr(c, -8, -8, 16, 42, 5); fillStroke(c, '#37414f', 3); rr(c, -13, -30, 26, 24, 5); fillStroke(c, '#f0b43c', 3);
      c.fillStyle = 'rgba(255,220,120,.4)'; c.beginPath(); c.moveTo(-12, -30); c.lineTo(-34, -92); c.lineTo(34, -92); c.lineTo(12, -30); c.closePath(); c.fill();
    } else if (ch.prop === 'mic') {
      c.translate(Hh[0], Hh[1]); c.rotate(dir * -0.45); rr(c, -6, -6, 12, 44, 5); fillStroke(c, '#2c2c34', 3);
      c.beginPath(); c.arc(0, -22, 17, 0, Math.PI * 2); fillStroke(c, '#4a4a55', 3);
      c.strokeStyle = '#9aa5ad'; c.lineWidth = 2; [-10, 0, 10].forEach((dy) => { c.beginPath(); c.moveTo(-15, -22 + dy); c.lineTo(15, -22 + dy); c.stroke(); });
      rr(c, -13, 2, 26, 15, 3); fillStroke(c, '#c8323a', 2.5);
    } else if (ch.prop === 'bat') {
      c.translate(Hh[0], Hh[1]); c.rotate(dir * -0.85); rr(c, -7, -88, 26, 96, 10); fillStroke(c, '#e3c878', 3);
      c.fillStyle = '#c8323a'; c.fillRect(-7, -88, 26, 12); rr(c, 0, 4, 11, 34, 5); fillStroke(c, '#2c2c34', 2.5);
    } else if (ch.prop === 'cup') {
      c.translate(Hh[0] + dir * 10, Hh[1]); rr(c, -15, -14, 30, 26, 4); fillStroke(c, '#fbf7ec', 3);
      c.fillStyle = '#b96a32'; c.fillRect(-15, -14, 30, 7);
      c.strokeStyle = '#b9a89a'; c.lineWidth = 3.5; c.beginPath(); c.arc(19, -2, 9, -Math.PI / 2, Math.PI / 2); c.stroke();
      c.strokeStyle = 'rgba(140,140,140,.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-5, -22); c.quadraticCurveTo(-10, -32, -4, -40); c.moveTo(6, -22); c.quadraticCurveTo(1, -32, 7, -40); c.stroke();
    } else if (ch.prop === 'money') {
      c.translate(Hh[0] + dir * 12, Hh[1]); c.rotate(dir * -0.18);
      [-7, 0, 7].forEach((dy) => { rr(c, -30, dy - 15, 60, 30, 3); fillStroke(c, '#7ab648', 2.5); });
      c.fillStyle = '#eaf5dd'; c.beginPath(); c.arc(0, 0, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2f6a2a'; c.font = 'bold 15px Arial'; c.textAlign = 'center'; c.fillText('৳', 0, 5);
    } else if (ch.prop === 'flower') {
      c.translate(Hh[0], Hh[1]); c.strokeStyle = '#2f7a3a'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 26); c.quadraticCurveTo(dir * 6, -6, dir * 12, -34); c.stroke();
      c.fillStyle = '#3f9a4a'; c.beginPath(); c.ellipse(dir * 10, 2, 13, 6, dir * 0.6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e83b5a'; for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2; c.beginPath(); c.ellipse(dir * 14 + Math.cos(a) * 12, -42 + Math.sin(a) * 12, 10, 7, a, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#f0b43c'; c.beginPath(); c.arc(dir * 14, -42, 7, 0, Math.PI * 2); c.fill();
    } else if (ch.prop === 'sword' || ch.prop === 'wand') {
      c.translate(Hh[0], Hh[1]); c.rotate(dir * -0.75);
      if (ch.prop === 'sword') { c.beginPath(); c.moveTo(-6, -14); c.lineTo(0, -104); c.lineTo(6, -14); c.closePath(); fillStroke(c, '#cfd8e2', 2.5); c.fillStyle = '#d8b44a'; c.fillRect(-17, -16, 34, 8); rr(c, -5, -8, 10, 30, 4); fillStroke(c, '#5a3a24', 2.5); }
      else { c.strokeStyle = '#5a3a24'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 22); c.lineTo(0, -62); c.stroke(); c.fillStyle = '#f0b43c'; c.beginPath(); for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2; const rad = i % 2 ? 10 : 23; const px = Math.cos(a) * rad; const py = -78 + Math.sin(a) * rad; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); } c.closePath(); fillStroke(c, '#f0b43c', 2.5); }
    } else if (ch.prop === 'stethoscope') {
      c.strokeStyle = '#2a2a2a'; c.lineWidth = 5; c.beginPath(); c.arc(0, sy + 26, 24, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
      c.beginPath(); c.moveTo(22, sy + 38); c.quadraticCurveTo(36, sy + 62, 24, sy + 76); c.stroke();
      c.fillStyle = '#c8323a'; c.beginPath(); c.arc(24, sy + 80, 9, 0, Math.PI * 2); c.fill(); c.fillStyle = '#e8e8e8'; c.beginPath(); c.arc(24, sy + 80, 4.5, 0, Math.PI * 2); c.fill();
    } else if (ch.prop === 'camera') {
      c.translate(Hh[0] + dir * 8, Hh[1] - 8); rr(c, -30, -20, 60, 42, 7); fillStroke(c, '#2c313a', 3);
      c.fillStyle = '#4a5566'; c.fillRect(-12, -30, 24, 12);
      c.beginPath(); c.arc(0, 1, 16, 0, Math.PI * 2); fillStroke(c, '#14181f', 3);
      c.fillStyle = '#7ac7e8'; c.beginPath(); c.arc(-5, -4, 6, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e83b3b'; c.beginPath(); c.arc(22, -12, 4, 0, Math.PI * 2); c.fill();
    } else if (ch.prop === 'guitar') {
      c.translate(dir * 14, sy + 58); c.rotate(dir * -0.5);
      c.beginPath(); c.ellipse(0, 18, 34, 28, 0, 0, Math.PI * 2); fillStroke(c, '#c98a4b', 3);
      c.beginPath(); c.ellipse(0, -8, 25, 21, 0, 0, Math.PI * 2); fillStroke(c, '#d99a58', 3);
      c.fillStyle = '#3a2415'; c.beginPath(); c.arc(0, 4, 11, 0, Math.PI * 2); c.fill();
      rr(c, -6, -86, 12, 66, 4); fillStroke(c, '#7a4a26', 2.5);
      c.strokeStyle = '#f4ead8'; c.lineWidth = 1.6; [-3, 0, 3].forEach((dx) => { c.beginPath(); c.moveTo(dx, -82); c.lineTo(dx, 34); c.stroke(); });
    }
    c.restore();
  }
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
    const eyeK = ch.eyes === 'big' ? 1.35 : ch.eyes === 'small' ? 0.72 : 1;
    if (ch.eyes === 'dot') { c.fillStyle = INK; c.beginPath(); c.arc(cx + look, ey + 2, 5, 0, Math.PI * 2); c.fill(); c.restore(); return; }
    c.beginPath(); c.ellipse(cx, ey, 12 * big * eyeK * (ch.eyes === 'almond' ? 1.3 : 1) * (CEL ? 1.18 : 1), 14 * big * eyeK * (ch.eyes === 'almond' ? 0.62 : 1) * (CEL ? 1.18 : 1), 0, 0, Math.PI * 2); fillStroke(c, '#ffffff', 3);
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
  c.strokeStyle = ch.age === 'old' ? '#9a9a9a' : INK; c.lineWidth = ch.brows === 'thick' ? 7 : ch.brows === 'thin' ? 2.2 : ch.brows === 'straight' ? 3.2 : 4; c.lineCap = 'round';
  const bY = ey - 24; const bA = { angry: 7, sad: -6, cry: -6, worried: -7, surprised: 0, scared: -4, thinking: 3, creepy: 6 }[e] || 0; const lift = e === 'surprised' || e === 'scared' ? -7 : 0;
  // outer end of each brow at bY - bA/2, inner end at bY + bA/2 (positive bA = angry V shape)
  // B8: 'straight' is longer, flatter and sits 2px higher than 'normal'
  // even at neutral (bA=0), so the editor change is visible at once.
  [-1, 1].forEach((side) => { c.beginPath(); if (ch.brows === 'straight') { c.moveTo(side * (ex + 13), bY + lift - 2 - bA * 0.5); c.lineTo(side * (ex - 13), bY + lift - 2 - bA * 0.5); } else { c.moveTo(side * (ex + 11), bY + lift - bA * 0.5); if (ch.brows === 'arched') c.quadraticCurveTo(side * ex, bY + lift - 11, side * (ex - 11), bY + lift + bA * 0.5); else c.lineTo(side * (ex - 11), bY + lift + bA * 0.5); } c.stroke(); });
  if (ch.glasses) { const gr = CEL ? 19.5 : 17; const gs = ch.glassesStyle || 'round'; c.strokeStyle = INK; c.lineWidth = CEL ? 4 : 3;
    if (gs === 'sunglasses') { [-1, 1].forEach((side) => { rr(c, side * ex - 19, ey - 13, 38, 26, 8); fillStroke(c, '#1c2430', 3); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 4; c.beginPath(); c.moveTo(side * ex - 12, ey + 7); c.lineTo(side * ex + 2, ey - 9); c.stroke(); c.strokeStyle = INK; c.lineWidth = 3; }); c.beginPath(); c.moveTo(-ex + 19, ey - 6); c.lineTo(ex - 19, ey - 6); c.stroke(); }
    else if (gs === 'square') { [-1, 1].forEach((side) => { rr(c, side * ex - 18, ey - 15, 36, 30, 5); c.stroke(); }); c.beginPath(); c.moveTo(-ex + 18, ey - 4); c.lineTo(ex - 18, ey - 4); c.stroke(); }
    else if (gs === 'star') { [-1, 1].forEach((side) => { c.beginPath(); for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2; const rad = i % 2 ? 11 : 22; const px = side * ex + Math.cos(a) * rad; const py = ey + Math.sin(a) * rad; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); } c.closePath(); c.strokeStyle = '#e86aa8'; c.lineWidth = 4; c.stroke(); c.strokeStyle = INK; c.lineWidth = 3; }); c.beginPath(); c.moveTo(-ex + 20, ey - 4); c.lineTo(ex - 20, ey - 4); c.stroke(); }
    else { [-1, 1].forEach((side) => { c.beginPath(); c.arc(side * ex, ey, gr, 0, Math.PI * 2); c.stroke(); }); c.beginPath(); c.moveTo(-ex + gr, ey - 2); c.quadraticCurveTo(0, ey - 8, ex - gr, ey - 2); c.stroke(); } }
  // nose
  if (ch.species === 'bird') { c.beginPath(); c.moveTo(-15, ey + 18); c.lineTo(15, ey + 18); c.lineTo(0, ey + 44); c.closePath(); fillStroke(c, '#e86a2a', 3); }
  else if (['cat', 'dog', 'cow', 'goat'].includes(ch.species)) { c.beginPath(); c.ellipse(0, ey + 30, ch.species === 'cow' ? 27 : 21, 15, 0, 0, Math.PI * 2); fillStroke(c, shade(skin, 1.18), 3); c.fillStyle = ch.species === 'cat' ? '#e86a8a' : '#4a3423'; c.beginPath(); c.ellipse(0, ey + 24, ch.species === 'cow' ? 13 : 8, 6, 0, 0, Math.PI * 2); c.fill(); if (ch.species === 'cat') { c.strokeStyle = INK; c.lineWidth = 2; [-1, 1].forEach((sd) => { [-6, 0, 6].forEach((dy) => { c.beginPath(); c.moveTo(sd * 16, ey + 28 + dy * 0.4); c.lineTo(sd * 44, ey + 24 + dy); c.stroke(); }); }); } }
  else if (ch.species === 'robot') { c.fillStyle = '#7a8794'; c.beginPath(); c.arc(0, ey + 24, 5, 0, Math.PI * 2); c.fill(); }
  else { c.strokeStyle = shade(skin, 0.62); c.lineWidth = 3; c.beginPath(); const nz = ch.nose || 'small';
    if (nz === 'pointed') { c.moveTo(dir * 1, ey + 12); c.lineTo(dir * 13, ey + 27); c.lineTo(dir * 1, ey + 29); }
    else if (nz === 'broad') { c.moveTo(-10, ey + 27); c.quadraticCurveTo(0, ey + 18, 10, ey + 27); c.moveTo(-6, ey + 28); c.lineTo(-6, ey + 31); c.moveTo(6, ey + 28); c.lineTo(6, ey + 31); }
    else if (nz === 'button') { c.arc(0, ey + 24, 5, 0, Math.PI * 2); }
    else { c.moveTo(dir * 3, ey + 16); c.quadraticCurveTo(dir * 9, ey + 26, dir * 1, ey + 28); }
    c.stroke(); }
  if (ch.female) { c.strokeStyle = INK; c.lineWidth = 2.6; c.lineCap = 'round'; [-1, 1].forEach((side) => { for (let i = 0; i < 3; i += 1) { c.beginPath(); c.moveTo(side * (ex + 8 - i * 3), ey - 11 + i * 2); c.lineTo(side * (ex + 14 - i * 3), ey - 16 + i * 2); c.stroke(); } }); }
  if (ch.female || ch.age === 'child') { c.fillStyle = 'rgba(235,110,110,.25)'; [-1, 1].forEach((side) => { c.beginPath(); c.ellipse(side * R * 0.55, ey + 26, 9, 5, 0, 0, Math.PI * 2); c.fill(); }); }
  if (ch.bindi) { c.fillStyle = '#c0172a'; c.beginPath(); c.arc(0, ey - 30, 3.5, 0, Math.PI * 2); c.fill(); }
  // mouth
  const my = R * 0.52; const talk = Math.max(0, Math.min(1, st.talk || 0)); c.lineWidth = 3.5; c.strokeStyle = INK; c.lineCap = 'round';
  if (ch.beard === 'stubble') { c.fillStyle = 'rgba(30,22,18,.28)'; c.beginPath(); c.ellipse(0, R * 0.62, R * 0.66, R * 0.42, 0, 0, Math.PI); c.fill(); }
  if (ch.beard === 'goatee') { c.fillStyle = ch.hairColor; c.beginPath(); c.moveTo(-17, my + 8); c.quadraticCurveTo(0, my + 46, 17, my + 8); c.quadraticCurveTo(0, my + 20, -17, my + 8); c.fill(); c.stroke(); }
  if (ch.beard === 'longbeard') { c.fillStyle = ch.age === 'old' ? '#ececec' : ch.hairColor; c.beginPath(); c.moveTo(-R * 0.72, R * 0.12); c.quadraticCurveTo(-R * 0.55, R * 1.65, 0, R * 1.85); c.quadraticCurveTo(R * 0.55, R * 1.65, R * 0.72, R * 0.12); c.quadraticCurveTo(R * 0.35, R * 0.6, 0, R * 0.6); c.quadraticCurveTo(-R * 0.35, R * 0.6, -R * 0.72, R * 0.12); c.fill(); c.stroke(); c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2.5; [-0.3, 0, 0.3].forEach((k) => { c.beginPath(); c.moveTo(k * R, R * 0.75); c.quadraticCurveTo(k * R * 0.8, R * 1.3, k * R * 0.5, R * 1.7); c.stroke(); }); }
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
  if (['mustache', 'beard', 'white', 'goatee', 'longbeard'].includes(ch.beard)) { c.fillStyle = ch.beard === 'white' || ch.age === 'old' ? '#e6e6e6' : ch.hairColor; c.beginPath(); c.moveTo(-18, my - 6); c.quadraticCurveTo(-8, my - 16, 0, my - 9); c.quadraticCurveTo(8, my - 16, 18, my - 6); c.quadraticCurveTo(8, my - 9, 0, my - 5); c.quadraticCurveTo(-8, my - 9, -18, my - 6); c.fill(); c.lineWidth = 2; c.stroke(); }
  if (e === 'cry') { c.fillStyle = 'rgba(120,190,255,.9)'; const ty = ((st.t || 0) * 60) % 30; [-1, 1].forEach((side) => { c.beginPath(); c.ellipse(side * ex + side * 6, ey + 16 + ty, 4, 7, 0, 0, Math.PI * 2); c.fill(); }); }
  if (e === 'worried' || e === 'scared') { c.fillStyle = 'rgba(130,200,255,.85)'; c.beginPath(); c.moveTo(R * 0.72, -R * 0.42); c.quadraticCurveTo(R * 0.84, -R * 0.2, R * 0.72, -R * 0.14); c.quadraticCurveTo(R * 0.6, -R * 0.2, R * 0.72, -R * 0.42); c.fill(); }
  if (e === 'angry') { c.strokeStyle = '#d0302f'; c.lineWidth = 3; const ax = -R * 0.7; const ay = -R * 0.7; [[0, -8, 0, -2], [8, 0, 2, 0], [0, 8, 0, 2], [-8, 0, -2, 0]].forEach(([a, b, cc, d]) => { c.beginPath(); c.moveTo(ax + a, ay + b); c.lineTo(ax + cc * 4, ay + d * 4); c.stroke(); }); }
}


// ── scene elements (animals + props named in the dialogue) ─────────
// Original flat shapes, drawn on the ground plane beside the cast so
// a line about a cat / boat / book / ball actually shows that thing.
// ids mirror SCENE_ELEMENTS in cartoon_ai.js.
export const SCENE_ELEMENT_IDS = ['cat', 'dog', 'cow', 'goat', 'bird', 'fish', 'chicken', 'duck', 'book', 'phone', 'envelope', 'basket', 'cup', 'money', 'flower', 'ball', 'bicycle', 'boat', 'tree', 'umbrella', 'bag', 'plate', 'lamp', 'key'];
function drawAnimal(c, id, x, y, s, t, dir) {
  c.save(); c.translate(x, y); c.scale(s * dir, s);
  const bob = Math.sin(t * 3 + x * 0.01) * 3;
  c.fillStyle = 'rgba(30,20,10,.18)'; c.beginPath(); c.ellipse(0, 4, 52, 9, 0, 0, Math.PI * 2); c.fill();
  const leg = (lx, col) => { c.strokeStyle = col; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(lx, -34); c.lineTo(lx, -2); c.stroke(); };
  if (id === 'cat' || id === 'dog') {
    const col = id === 'cat' ? '#e8a13c' : '#c98a4b';
    leg(-30, col); leg(28, col);
    c.beginPath(); c.ellipse(0, -48 + bob * 0.4, 48, 30, 0, 0, Math.PI * 2); fillStroke(c, col);
    c.strokeStyle = shade(col, 0.8); c.lineWidth = 8; c.beginPath(); c.moveTo(-44, -58); c.quadraticCurveTo(-74, -70, -68, -98 + Math.sin(t * 5) * 8); c.stroke();
    c.beginPath(); c.arc(52, -78 + bob * 0.4, 27, 0, Math.PI * 2); fillStroke(c, col);
    if (id === 'cat') { [-1, 1].forEach((e) => { c.beginPath(); c.moveTo(52 + e * 12, -100); c.lineTo(52 + e * 22, -126); c.lineTo(52 + e * 27, -94); c.closePath(); fillStroke(c, col, 3); }); }
    else { [-1, 1].forEach((e) => { c.beginPath(); c.ellipse(52 + e * 24, -78, 9, 22, e * 0.3, 0, Math.PI * 2); fillStroke(c, shade(col, 0.72), 3); }); }
    c.fillStyle = INK; c.beginPath(); c.arc(62, -82, 3.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = id === 'cat' ? '#e86a8a' : '#4a3423'; c.beginPath(); c.ellipse(78, -72, 6, 4.5, 0, 0, Math.PI * 2); c.fill();
    if (id === 'cat') { c.strokeStyle = INK; c.lineWidth = 2; [-5, 0, 5].forEach((dy) => { c.beginPath(); c.moveTo(70, -70 + dy * 0.4); c.lineTo(94, -74 + dy); c.stroke(); }); }
  } else if (id === 'cow' || id === 'goat') {
    const col = id === 'cow' ? '#f1ece0' : '#d8cfc0';
    leg(-42, col); leg(-22, col); leg(30, col); leg(48, col);
    c.beginPath(); c.ellipse(0, -66, 66, 40, 0, 0, Math.PI * 2); fillStroke(c, col);
    if (id === 'cow') { c.fillStyle = 'rgba(90,60,40,.55)'; c.beginPath(); c.ellipse(-22, -78, 24, 15, 0.4, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(30, -52, 17, 11, -0.4, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = shade(col, 0.8); c.lineWidth = 7; c.beginPath(); c.moveTo(-62, -84); c.quadraticCurveTo(-84, -60, -78, -26 + Math.sin(t * 4) * 7); c.stroke();
    c.beginPath(); c.ellipse(78, -96 + bob * 0.4, 30, 24, 0.25, 0, Math.PI * 2); fillStroke(c, col);
    c.strokeStyle = '#e8dcc0'; c.lineWidth = 8; c.lineCap = 'round';
    [-1, 1].forEach((e) => { c.beginPath(); c.moveTo(66 + e * 10, -116); c.quadraticCurveTo(66 + e * 30, -132, 66 + e * 34, id === 'goat' ? -148 : -122); c.stroke(); });
    c.fillStyle = INK; c.beginPath(); c.arc(88, -100, 4, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(102, -84, 13, 9, 0, 0, Math.PI * 2); fillStroke(c, shade(col, 1.1), 3);
    if (id === 'goat') { c.fillStyle = '#8a7a66'; c.beginPath(); c.moveTo(94, -76); c.lineTo(104, -76); c.lineTo(99, -52); c.closePath(); c.fill(); }
  } else if (id === 'bird' || id === 'chicken' || id === 'duck') {
    const col = id === 'bird' ? '#7ac7e8' : id === 'duck' ? '#f4f1ea' : '#e8e0cc';
    const fly = id === 'bird' ? -120 + Math.sin(t * 2.4) * 14 : 0;
    c.translate(0, fly);
    if (id !== 'bird') { leg(-10, '#e8a13c'); leg(14, '#e8a13c'); }
    c.beginPath(); c.ellipse(0, -42, 42, 30, -0.15, 0, Math.PI * 2); fillStroke(c, col);
    const flap = Math.sin(t * (id === 'bird' ? 9 : 3)) * 12;
    c.beginPath(); c.ellipse(-6, -52 - flap * 0.4, 30, 15, -0.5 - flap * 0.01, 0, Math.PI * 2); fillStroke(c, shade(col, 0.82), 3);
    c.beginPath(); c.arc(42, -72, 20, 0, Math.PI * 2); fillStroke(c, col);
    c.fillStyle = '#e86a2a'; c.beginPath(); c.moveTo(58, -74); c.lineTo(id === 'duck' ? 86 : 78, -68); c.lineTo(58, -62); c.closePath(); fillStroke(c, '#e86a2a', 3);
    if (id === 'chicken') { c.fillStyle = '#d23b3f'; [-8, 0, 8].forEach((dx) => { c.beginPath(); c.arc(42 + dx, -92, 7, 0, Math.PI * 2); c.fill(); }); }
    c.fillStyle = INK; c.beginPath(); c.arc(48, -76, 3.5, 0, Math.PI * 2); c.fill();
  } else if (id === 'fish') {
    c.translate(0, -26 + Math.sin(t * 3) * 5);
    c.beginPath(); c.ellipse(0, 0, 52, 26, 0, 0, Math.PI * 2); fillStroke(c, '#7ac7e8');
    c.beginPath(); c.moveTo(-46, 0); c.lineTo(-78, -26 + Math.sin(t * 6) * 6); c.lineTo(-78, 26 - Math.sin(t * 6) * 6); c.closePath(); fillStroke(c, '#4a9ec7', 3);
    c.fillStyle = INK; c.beginPath(); c.arc(32, -6, 4.5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(42,29,20,.5)'; c.lineWidth = 3; c.beginPath(); c.arc(16, 0, 18, -1, 1); c.stroke();
  }
  c.restore();
}
function drawPropElement(c, id, x, y, s, t) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = 'rgba(30,20,10,.16)'; c.beginPath(); c.ellipse(0, 4, 44, 8, 0, 0, Math.PI * 2); c.fill();
  if (id === 'tree') {
    c.fillStyle = '#7a4a26'; c.beginPath(); c.moveTo(-13, 0); c.quadraticCurveTo(-8, -110, -16, -170); c.lineTo(16, -170); c.quadraticCurveTo(8, -110, 13, 0); c.closePath(); fillStroke(c, '#7a4a26', 3);
    [[0, -230, 92], [-70, -185, 62], [70, -185, 62], [0, -300, 66]].forEach(([cx, cy, r]) => { c.beginPath(); c.arc(cx + Math.sin(t * 1.4 + cy) * 3, cy, r, 0, Math.PI * 2); fillStroke(c, '#4d8a52', 3); });
    c.fillStyle = '#e86a2a'; [[-40, -240], [30, -270], [58, -200], [-66, -196]].forEach(([cx, cy]) => { c.beginPath(); c.arc(cx, cy, 9, 0, Math.PI * 2); c.fill(); });
  } else if (id === 'boat') {
    c.translate(0, Math.sin(t * 2) * 4);
    c.beginPath(); c.moveTo(-120, -34); c.quadraticCurveTo(0, 16, 120, -34); c.lineTo(92, -58); c.quadraticCurveTo(0, -30, -92, -58); c.closePath(); fillStroke(c, '#8a5a36');
    c.strokeStyle = '#5a3a24'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -52); c.lineTo(0, -168); c.stroke();
    c.beginPath(); c.moveTo(4, -164); c.quadraticCurveTo(74, -118, 6, -66); c.closePath(); fillStroke(c, '#f4f1ea', 3);
  } else if (id === 'bicycle') {
    c.strokeStyle = '#2a4a6a'; c.lineWidth = 7; c.lineCap = 'round';
    [-58, 58].forEach((cx) => { c.beginPath(); c.arc(cx, -36, 36, 0, Math.PI * 2); c.stroke(); });
    c.beginPath(); c.moveTo(-58, -36); c.lineTo(-8, -88); c.lineTo(44, -88); c.lineTo(58, -36); c.lineTo(2, -36); c.lineTo(-8, -88); c.moveTo(44, -88); c.lineTo(52, -108); c.moveTo(-20, -104); c.lineTo(-4, -104); c.stroke();
  } else if (id === 'ball') {
    const bounce = Math.abs(Math.sin(t * 3.2)) * 26;
    c.beginPath(); c.arc(0, -34 - bounce, 34, 0, Math.PI * 2); fillStroke(c, '#f4f1ea');
    c.fillStyle = '#d23b3f'; c.beginPath(); c.arc(0, -34 - bounce, 13, 0, Math.PI * 2); c.fill();
    c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(0, -34 - bounce, 34, 0.4, 2.2); c.stroke(); c.beginPath(); c.arc(0, -34 - bounce, 34, 3.4, 5.2); c.stroke();
  } else if (id === 'book') {
    c.translate(0, -34); c.rotate(-0.05);
    c.beginPath(); c.moveTo(0, -30); c.quadraticCurveTo(-34, -40, -58, -30); c.lineTo(-58, 28); c.quadraticCurveTo(-30, 18, 0, 28); c.quadraticCurveTo(30, 18, 58, 28); c.lineTo(58, -30); c.quadraticCurveTo(34, -40, 0, -30); c.closePath(); fillStroke(c, '#fffaf0', 3);
    c.strokeStyle = '#8a97a5'; c.lineWidth = 3; [-14, -2, 10].forEach((dy) => { c.beginPath(); c.moveTo(-48, dy); c.lineTo(-10, dy - 4); c.moveTo(10, dy - 4); c.lineTo(48, dy); c.stroke(); });
  } else if (id === 'basket') {
    c.beginPath(); c.moveTo(-48, -64); c.lineTo(48, -64); c.lineTo(36, -2); c.lineTo(-36, -2); c.closePath(); fillStroke(c, '#c98a4b');
    c.strokeStyle = '#8a5a36'; c.lineWidth = 4; [-44, -22, 0, 22, 44].forEach((dx) => { c.beginPath(); c.moveTo(dx, -64); c.lineTo(dx * 0.75, -2); c.stroke(); });
    c.beginPath(); c.arc(0, -64, 42, Math.PI, 0); c.stroke();
    c.fillStyle = '#7ac74f'; c.beginPath(); c.ellipse(-18, -70, 20, 12, 0.4, 0, Math.PI * 2); c.fill(); c.fillStyle = '#e86a2a'; c.beginPath(); c.arc(16, -72, 13, 0, Math.PI * 2); c.fill();
  } else if (id === 'flower') {
    c.strokeStyle = '#4d8a52'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(6, -50, 0, -92); c.stroke();
    c.fillStyle = '#4d8a52'; c.beginPath(); c.ellipse(-18, -44, 20, 9, -0.6, 0, Math.PI * 2); c.fill();
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2; c.beginPath(); c.ellipse(Math.cos(a) * 24, -108 + Math.sin(a) * 24, 17, 12, a, 0, Math.PI * 2); fillStroke(c, '#e86aa8', 3); }
    c.beginPath(); c.arc(0, -108, 14, 0, Math.PI * 2); fillStroke(c, '#ffd968', 3);
  } else if (id === 'lamp') {
    const glow = 0.75 + Math.sin(t * 7) * 0.12;
    c.fillStyle = `rgba(255,205,90,${0.35 * glow})`; c.beginPath(); c.arc(0, -62, 66, 0, Math.PI * 2); c.fill();
    rr(c, -24, -96, 48, 72, 10); fillStroke(c, '#37414f', 3);
    c.beginPath(); c.ellipse(0, -62, 15, 24, 0, 0, Math.PI * 2); fillStroke(c, '#ffd968', 3);
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.arc(0, -96, 20, Math.PI, 0); c.stroke();
  } else if (id === 'umbrella') {
    c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -10); c.lineTo(0, -118); c.stroke();
    for (let i = 0; i < 6; i += 1) { const a0 = Math.PI + (i / 6) * Math.PI; const a1 = Math.PI + ((i + 1) / 6) * Math.PI; c.beginPath(); c.moveTo(0, -118); c.arc(0, -118, 86, a0, a1); c.closePath(); fillStroke(c, i % 2 ? '#f4f1ea' : '#2a7a8c', 3); }
  } else if (id === 'bag') {
    rr(c, -38, -84, 76, 82, 14); fillStroke(c, '#2a7a8c');
    rr(c, -38, -84, 76, 30, 14); fillStroke(c, '#1f5c6a', 3);
    c.strokeStyle = '#5a3a24'; c.lineWidth = 7; c.beginPath(); c.moveTo(-30, -84); c.quadraticCurveTo(0, -126, 30, -84); c.stroke();
  } else if (id === 'plate') {
    c.beginPath(); c.ellipse(0, -16, 58, 17, 0, 0, Math.PI * 2); fillStroke(c, '#f4f1ea', 3);
    c.fillStyle = '#fff8e6'; c.beginPath(); c.ellipse(0, -22, 40, 13, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e8a13c'; c.beginPath(); c.ellipse(14, -24, 15, 8, 0, 0, Math.PI * 2); c.fill();
  } else if (id === 'cup') {
    c.beginPath(); c.moveTo(-30, -58); c.lineTo(30, -58); c.lineTo(24, -6); c.lineTo(-24, -6); c.closePath(); fillStroke(c, '#f4f1ea', 3);
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.arc(38, -34, 15, -1.2, 1.2); c.stroke();
    c.strokeStyle = 'rgba(120,120,120,.7)'; c.lineWidth = 4; [-12, 8].forEach((dx) => { c.beginPath(); c.moveTo(dx, -68); c.quadraticCurveTo(dx + 8, -86, dx, -104 + Math.sin(t * 3 + dx) * 4); c.stroke(); });
  } else if (id === 'phone') {
    rr(c, -24, -104, 48, 96, 9); fillStroke(c, '#22262e', 3);
    rr(c, -17, -94, 34, 72, 5); c.fillStyle = '#bfe3f2'; c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -16, 5, 0, Math.PI * 2); c.fill();
  } else if (id === 'envelope') {
    c.translate(0, -44); c.rotate(-0.06);
    rr(c, -58, -36, 116, 72, 6); fillStroke(c, '#fffaf0', 3);
    c.strokeStyle = '#b9a89a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-58, -36); c.lineTo(0, 8); c.lineTo(58, -36); c.stroke();
    c.fillStyle = '#d23b3f'; c.beginPath(); c.arc(0, 2, 11, 0, Math.PI * 2); c.fill();
  } else if (id === 'money') {
    c.translate(0, -40); c.rotate(-0.08);
    rr(c, -62, -32, 124, 64, 7); fillStroke(c, '#7ac74f', 3);
    c.beginPath(); c.arc(0, 0, 21, 0, Math.PI * 2); fillStroke(c, '#e8f5d8', 3);
    c.fillStyle = '#2f6a2a'; c.font = '800 30px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('৳', 0, 2);
  } else if (id === 'key') {
    c.translate(0, -52); c.rotate(0.5);
    c.strokeStyle = '#d8b44a'; c.lineWidth = 11; c.beginPath(); c.arc(-30, 0, 24, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(-8, 0); c.lineTo(62, 0); c.moveTo(42, 0); c.lineTo(42, 20); c.moveTo(60, 0); c.lineTo(60, 26); c.stroke();
  }
  c.restore();
}
// Draw up to 4 elements along the ground, clear of the cast row
// centre: animals/props alternate left/right edges inward.
export function drawSceneElements(c, elements, t = 0, opts = {}) {
  const list = (Array.isArray(elements) ? elements : []).filter((id) => SCENE_ELEMENT_IDS.includes(id)).slice(0, 4);
  if (!list.length) return;
  const ground = opts.ground != null ? opts.ground : GROUND;
  const slots = [[210, 1], [1390, -1], [430, 1], [1170, -1]];
  list.forEach((id, i) => {
    const [x, dir] = slots[i];
    const big = id === 'tree' || id === 'boat' || id === 'cow';
    const s = big ? 1.05 : 0.92;
    if (['cat', 'dog', 'cow', 'goat', 'bird', 'fish', 'chicken', 'duck'].includes(id)) drawAnimal(c, id, x, ground, s, t, dir);
    else drawPropElement(c, id, x, ground, s, t);
  });
}

// ─────────────────────────── backgrounds ───────────────────────────
// Rich illustrated scenes (original canvas art). Every scene is composed in
// depth layers — far (sky / skyline / treeline), mid (buildings & props),
// ground plane, foreground framing — and drawBg shifts the layers by
// different factors of opts.par (camera offset) for real parallax while the
// characters stay on the ground plane. All scatter is seeded/deterministic,
// so preview and export frames match. Light comes from the upper left.
export const BGS = {
  living: 'Living room (ঘর)', bedroom: 'Bedroom (শোবার ঘর)', kitchen: 'Kitchen (রান্নাঘর)', dining: 'Dining table (খাবার টেবিল)', yard: 'Village yard (উঠান)', hut: 'Straw hut (খড়ের ঘর)', road: 'Village road + rickshaw (রাস্তা)', field: 'Paddy field / river (ধানক্ষেত)',
  pond: 'Pond steps (পুকুরঘাট)', shop: 'Grocery shop (মুদি দোকান)', market: 'Market (বাজার)', school: 'School class (স্কুল)', hospital: 'Hospital (হাসপাতাল)', office: 'Office (অফিস)', city: 'City street (শহর)', graveyard: 'Graveyard (কবরস্থান)',
  mosque: 'Mosque (মসজিদ)', madrasa: 'Madrasa (মাদ্রাসা)', teastall: 'Tea stall (চায়ের দোকান)', ghat: 'River ghat + boat (নদীর ঘাট)', palace: 'Palace (প্রাসাদ)', haat: 'Village haat (হাট)', station: 'Rail station (রেলস্টেশন)', wedding: 'Wedding house (বিয়েবাড়ি)', rooftop: 'Rooftop (ছাদ)', playground: 'Playground (খেলার মাঠ)', oldage: 'Old-age home (বৃদ্ধাশ্রম)', blank: 'Blank (colour · ফাঁকা)',
};
const OUTDOOR = ['yard', 'hut', 'road', 'field', 'pond', 'market', 'city', 'graveyard', 'mosque', 'madrasa', 'teastall', 'ghat', 'palace', 'haat', 'station', 'wedding', 'rooftop', 'playground', 'oldage'];
// Every scene has ambient motion now (clouds, water, steam, flags, lights…),
// so all are drawn live with opts.t + opts.par instead of a cached still.
// Gradient creation is cached and scatter is batched to keep frames cheap.
export const ANIMATED_BGS = Object.keys(BGS).filter((b) => b !== 'blank');
export const isOutdoor = (b) => OUTDOOR.includes(b);

// ── colour / gradient / scatter utilities ──
const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (a, b, k) => { const A = rgbOf(a); const B = rgbOf(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`; };
const alpha = (hex, a) => { const [r, g, b] = rgbOf(hex); return `rgba(${r},${g},${b},${a})`; };
const pick = (N, day, night) => (N ? night : day);
const gradCache = new Map();
function LG(c, x0, y0, x1, y1, stops) {
  const key = `L${x0},${y0},${x1},${y1}|${stops.join('|')}`;
  let g = gradCache.get(key);
  if (!g) { if (gradCache.size > 400) gradCache.clear(); g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); gradCache.set(key, g); }
  return g;
}
function RG(c, x, y, r, stops) {
  const key = `R${x},${y},${r}|${stops.join('|')}`;
  let g = gradCache.get(key);
  if (!g) { if (gradCache.size > 400) gradCache.clear(); g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); gradCache.set(key, g); }
  return g;
}
const rng = (seed) => { let s = (seed * 2654435761) % 4294967296; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };
// batched deterministic speckles inside a rect (one path, one fill)
function speckles(c, seed, n, x, y, w, h, col, size = 3) {
  const r = rng(seed); c.fillStyle = col; c.beginPath();
  for (let i = 0; i < n; i += 1) { const px = x + r() * w; const py = y + r() * h; const s = size * (0.5 + r()); c.rect(px, py, s, s * 0.55); }
  c.fill();
}
function softShadow(c, x, y, w, a = 0.22) {
  c.fillStyle = `rgba(30,20,10,${a * 0.62})`; c.beginPath(); c.ellipse(x, y, w * 1.28, w * 0.21, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = `rgba(30,20,10,${a})`; c.beginPath(); c.ellipse(x, y, w * 0.82, w * 0.14, 0, 0, Math.PI * 2); c.fill();
}
const bgInk = 'rgba(42,29,20,.55)';
function outline(c, lw = 3) { c.lineWidth = lw; c.strokeStyle = bgInk; c.stroke(); }

// ── parallax layers ──
let PAR = 0;
function layer(c, factor, fn) { if (!PAR || !factor) { fn(); return; } c.save(); c.translate(PAR * factor, 0); fn(); c.restore(); }
const farL = (c, fn) => layer(c, 1, fn);
const midL = (c, fn) => layer(c, 0.35, fn);
const gndL = (c, fn) => layer(c, 0.08, fn);
const foreL = (c, fn) => layer(c, -0.55, fn);

// ── sky, sun/moon, clouds, birds ──
function cloud(c, x, y, s, N, seed) {
  const r = rng(seed); const puffs = [];
  for (let i = 0; i < 5; i += 1) puffs.push([(i - 2) * 38 * s + (r() - 0.5) * 16 * s, (r() - 0.5) * 14 * s - Math.abs(i - 2) * -4 * s, (32 + r() * 22) * s]);
  const under = N ? 'rgba(52,66,98,.85)' : 'rgba(168,196,220,.75)';
  const top = N ? 'rgba(84,102,140,.9)' : 'rgba(255,255,255,.96)';
  c.fillStyle = under; c.beginPath(); puffs.forEach(([px, py, pr]) => { c.moveTo(x + px + pr, y + py + 9 * s); c.arc(x + px, y + py + 9 * s, pr, 0, Math.PI * 2); }); c.fill();
  c.fillStyle = top; c.beginPath(); puffs.forEach(([px, py, pr]) => { c.moveTo(x + px + pr, y + py); c.arc(x + px, y + py, pr, 0, Math.PI * 2); }); c.fill();
  c.fillStyle = N ? 'rgba(120,140,180,.5)' : 'rgba(255,255,255,.9)';
  c.beginPath(); puffs.slice(1, 4).forEach(([px, py, pr]) => { c.moveTo(x + px + pr * 0.55, y + py - pr * 0.35); c.arc(x + px - pr * 0.15, y + py - pr * 0.35, pr * 0.55, 0, Math.PI * 2); }); c.fill();
}
function birds(c, t, N) {
  if (N) return;
  c.strokeStyle = 'rgba(40,50,66,.65)'; c.lineWidth = 3; c.lineCap = 'round';
  for (let i = 0; i < 5; i += 1) {
    const bx = ((i * 397 + t * 26) % 1850) - 120; const by = 96 + (i % 3) * 44 + Math.sin(t * 1.3 + i * 2) * 7;
    const flap = Math.sin(t * 7 + i * 1.9) * 6; const w = 13 + (i % 2) * 4;
    c.beginPath(); c.moveTo(bx - w, by + flap); c.quadraticCurveTo(bx - w * 0.4, by - 5, bx, by); c.quadraticCurveTo(bx + w * 0.4, by - 5, bx + w, by + flap); c.stroke();
  }
}
function sky(c, N, warm, t) {
  const stops = N ? ['#0a1430', '#16264e', '#2c4470', '#3d5a86'] : warm ? ['#dd8a63', '#f2b57e', '#fbd9a3', '#fdeecb'] : ['#5ea9e2', '#8ec9ef', '#c4e6f4', '#e8f5ec'];
  c.fillStyle = LG(c, 0, -40, 0, 700, stops); c.fillRect(-120, -60, WW + 240, 760);
  if (N) {
    for (let i = 0; i < 110; i += 1) {
      const x = (i * 337 + 61) % (WW + 160) - 80; const y = (i * 151 + 23) % 470;
      c.globalAlpha = 0.25 + 0.65 * Math.abs(Math.sin(t * 0.9 + i * 1.7)); c.fillStyle = i % 7 ? '#ffffff' : '#ffe9a8';
      const s = i % 9 === 0 ? 3.4 : 2; c.fillRect(x, y, s, s);
    }
    c.globalAlpha = 1;
    c.fillStyle = RG(c, 1345, 128, 150, ['rgba(247,241,212,.5)', 'rgba(247,241,212,.12)', 'rgba(247,241,212,0)']);
    c.fillRect(1195, -22, 300, 300);
    c.fillStyle = LG(c, 1295, 78, 1395, 178, ['#fdf8e2', '#efe3ba']); c.beginPath(); c.arc(1345, 128, 50, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(190,175,140,.45)';
    [[1328, 112, 9], [1362, 142, 7], [1338, 150, 5], [1366, 104, 5]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); });
  } else {
    const sx = warm ? 320 : 252; const sy = warm ? 308 : 136; const sr = warm ? 66 : 46;
    c.fillStyle = RG(c, sx, sy, warm ? 225 : 172, [warm ? 'rgba(255,176,92,.75)' : 'rgba(255,236,170,.8)', 'rgba(255,220,150,.22)', 'rgba(255,220,150,0)']);
    c.fillRect(sx - 230, sy - 230, 460, 460);
    c.fillStyle = LG(c, sx - sr, sy - sr, sx + sr, sy + sr, warm ? ['#ffe3ae', '#ffb35c'] : ['#fff7d6', '#ffd968']);
    c.beginPath(); c.arc(sx, sy, sr, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(sx - sr * 0.3, sy - sr * 0.32, sr * 0.42, 0, Math.PI * 2); c.fill();
  }
  const drift = (t * 7) % 1960;
  [[180, 118, 1.05, 11], [760, 74, 0.8, 23], [1240, 150, 1.2, 37], [1560, 82, 0.7, 41]].forEach(([x, y, s, seed]) => {
    const cx = ((x + drift + 1960) % 1960) - 180; cloud(c, cx, y, s, N, seed);
  });
  birds(c, t, N);
}
// atmospheric far layers (lighter / bluer than midground)
function farTreeline(c, y, N, seed = 7, hgt = 90) {
  const r = rng(seed);
  [[0.55, 1], [0.32, 0.72]].forEach(([fade, k], row) => {
    c.fillStyle = N ? mix('#1d2c44', '#3d5a86', fade * 0.6) : mix('#4d8a52', '#c4e6f4', fade);
    c.beginPath(); c.moveTo(-140, y + 60);
    for (let x = -140; x <= WW + 140; x += 124) {
      const bump = hgt * k * (0.55 + r() * 0.7);
      c.quadraticCurveTo(x + 62, y - bump, x + 124, y - bump * 0.35);
    }
    c.lineTo(WW + 140, y + 60); c.closePath(); c.fill();
    if (row === 0) { // distant palm silhouettes in the haze
      c.strokeStyle = c.fillStyle; c.lineWidth = 5; c.lineCap = 'round';
      [240, 690, 1180, 1500].forEach((x) => { c.beginPath(); c.moveTo(x, y + 6); c.quadraticCurveTo(x + 8, y - 56, x + 4, y - 96); c.stroke(); for (let i = 0; i < 5; i += 1) { const a = Math.PI * (0.08 + i * 0.21); c.beginPath(); c.moveTo(x + 4, y - 96); c.quadraticCurveTo(x + 4 + Math.cos(a) * 34, y - 96 - Math.sin(a) * 22, x + 4 + Math.cos(a) * 52, y - 84 - Math.sin(a) * 10); c.stroke(); } });
    }
  });
}
function farSkyline(c, y, N, seed = 9) {
  const r = rng(seed);
  [[0.62, 0.62], [0.38, 0.9]].forEach(([fade, k]) => {
    let x = -120;
    while (x < WW + 120) {
      const w = 90 + r() * 130; const h = (120 + r() * 230) * k;
      c.fillStyle = N ? mix('#1a2742', '#3d5a86', fade * 0.7) : mix('#7d94ac', '#c4e6f4', fade);
      c.fillRect(x, y - h, w, h);
      if (r() > 0.72) { c.beginPath(); c.arc(x + w / 2, y - h, w * 0.3, Math.PI, 0); c.fill(); } // distant dome
      if (r() > 0.6) c.fillRect(x + w * 0.2, y - h - 16, w * 0.34, 16); // water tank
      c.fillStyle = N ? 'rgba(255,214,120,.75)' : 'rgba(255,255,255,.5)';
      c.beginPath();
      for (let wy = y - h + 16; wy < y - 18; wy += 26) for (let wx = x + 12; wx < x + w - 14; wx += 24) if (r() > (N ? 0.55 : 0.35)) c.rect(wx, wy, 10, 13);
      c.fill();
      x += w + 6 + r() * 26;
    }
  });
}
function farVillage(c, y, N) {
  farTreeline(c, y, N, 17, 74);
  const r = rng(29);
  [90, 430, 1080, 1420].forEach((x) => {
    const w = 120 + r() * 60; const h = 58 + r() * 26;
    c.fillStyle = N ? '#26344e' : mix('#c9a27a', '#c4e6f4', 0.38); c.fillRect(x, y - h + 26, w, h);
    c.fillStyle = N ? '#1c2942' : mix('#a8543c', '#c4e6f4', 0.34);
    c.beginPath(); c.moveTo(x - 12, y - h + 28); c.lineTo(x + w / 2, y - h - 16); c.lineTo(x + w + 12, y - h + 28); c.closePath(); c.fill();
    c.fillStyle = N ? 'rgba(255,214,120,.9)' : 'rgba(90,70,50,.55)'; c.fillRect(x + w * 0.4, y - h + 46, 16, 20);
  });
}

// ── ground plane, path, road, water ──
function groundRich(c, N, y, day, night, opts = {}) {
  const col = pick(N, day, night);
  c.fillStyle = LG(c, 0, y, 0, WH + 40, [shade(col, 1.14), col, shade(col, 0.8)]);
  c.fillRect(-120, y, WW + 240, WH - y + 60);
  c.fillStyle = shade(col, 1.07); c.fillRect(-120, y, WW + 240, 4);
  const r = rng(opts.seed || 5);
  for (let i = 0; i < 10; i += 1) { // soft tonal patches
    c.fillStyle = i % 2 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.06)';
    c.beginPath(); c.ellipse(-60 + r() * (WW + 120), y + 26 + r() * (WH - y - 30), 70 + r() * 150, 9 + r() * 15, 0, 0, Math.PI * 2); c.fill();
  }
  speckles(c, (opts.seed || 5) + 100, 68, -80, y + 14, WW + 160, WH - y - 24, N ? 'rgba(255,255,255,.07)' : 'rgba(60,40,20,.13)', 3.4);
  if (opts.pathX != null) {
    const px = opts.pathX; const pw = opts.pathW || 90; const pc = pick(N, opts.pathDay || '#e2cda2', opts.pathNight || '#6b5f4c');
    c.fillStyle = LG(c, 0, y, 0, WH, [shade(pc, 1.08), shade(pc, 0.88)]);
    c.beginPath(); c.moveTo(px - pw * 0.42, y + 2); c.lineTo(px + pw * 0.42, y + 2); c.lineTo(px + pw * 1.55, WH + 40); c.lineTo(px - pw * 1.55, WH + 40); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(70,50,30,.35)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(px - pw * 0.42, y + 2); c.lineTo(px - pw * 1.55, WH + 40); c.moveTo(px + pw * 0.42, y + 2); c.lineTo(px + pw * 1.55, WH + 40); c.stroke();
    speckles(c, (opts.seed || 5) + 200, 44, px - pw * 1.2, y + 30, pw * 2.4, WH - y - 60, 'rgba(70,50,30,.18)', 4);
    // stepping stones down the path
    c.fillStyle = pick(N, '#b9ac94', '#5c554b');
    for (let i = 0; i < 4; i += 1) { const sy = y + 52 + i * 56; const sw = pw * (0.34 + i * 0.13); c.beginPath(); c.ellipse(px + (i % 2 ? 14 : -14), sy, sw, 9 + i * 2.4, 0, 0, Math.PI * 2); c.fill(); }
  }
  if (opts.grass) grassScatter(c, N, y, opts.seed || 5);
}
function grassTuft(c, x, y, s, col, sway = 0) {
  c.strokeStyle = col; c.lineWidth = 3 * s; c.lineCap = 'round'; c.beginPath();
  for (let i = -2; i <= 2; i += 1) { c.moveTo(x + i * 4 * s, y); c.quadraticCurveTo(x + i * 6 * s + sway, y - 15 * s, x + i * 9 * s + sway * 1.6, y - (24 - Math.abs(i) * 4) * s); }
  c.stroke();
}
function grassBlades(c, tufts, col, lw = 3, blades = 2) {
  // tufts: [x, y, scale, sway] — all blades in one stroked path
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.beginPath();
  tufts.forEach(([x, y, s, sway]) => {
    for (let i = -blades; i <= blades; i += 1) {
      c.moveTo(x + i * 4 * s, y);
      c.quadraticCurveTo(x + i * 6 * s + sway, y - 15 * s, x + i * 9 * s + sway * 1.6, y - (24 - Math.abs(i) * 4) * s);
    }
  });
  c.stroke();
}
function grassScatter(c, N, y, seed) {
  const r = rng(seed + 300); const a = []; const b = [];
  for (let i = 0; i < 44; i += 1) {
    const gx = -40 + r() * (WW + 80); const gy = y + 22 + r() * (WH - y - 40);
    (i % 2 ? a : b).push([gx, gy, 0.55 + ((gy - y) / Math.max(1, WH - y)) * 0.9, 0]);
  }
  grassBlades(c, a, N ? '#2c4a34' : '#4e8f3e');
  grassBlades(c, b, N ? '#385c40' : '#68ac4e');
}
function waterRich(c, N, y, h, t, reflX = 252) {
  const top = pick(N, '#79c2e0', '#2a4a72'); const bot = pick(N, '#3d8ab5', '#16283f');
  c.fillStyle = LG(c, 0, y, 0, y + h, [top, bot]); c.fillRect(-120, y, WW + 240, h);
  c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-120, y, WW + 240, 3);
  // sun/moon reflection column
  const rc = N ? 'rgba(247,241,212,' : 'rgba(255,236,170,';
  for (let i = 0; i < 18; i += 1) {
    const ry = y + 12 + i * (h - 24) / 18; const wob = Math.sin(t * 2.2 + i * 1.6) * (6 + i * 0.7);
    const len = 26 + i * 3.4 + Math.sin(t * 3 + i * 2.3) * 12;
    c.fillStyle = `${rc}${0.5 - i * 0.019})`; c.fillRect(reflX + wob - len / 2, ry, len, 3.4);
  }
  // drifting shimmer dashes
  c.fillStyle = N ? 'rgba(190,215,245,.34)' : 'rgba(255,255,255,.5)';
  c.beginPath();
  for (let i = 0; i < 44; i += 1) {
    const wx = ((i * 173 + t * 30 * (1 + (i % 3) * 0.4)) % 1820) - 110;
    const wy = y + 16 + ((i * 67) % Math.max(30, h - 30));
    c.rect(wx, wy, 34 + (i % 4) * 16, 3);
  }
  c.fill();
}
function reeds(c, x, y, N, t, seed = 3) {
  const r = rng(seed); const col = N ? '#274434' : '#4a7d46';
  for (let i = 0; i < 9; i += 1) {
    const rx = x + (r() - 0.5) * 90; const rh = 64 + r() * 56; const sway = Math.sin(t * 1.6 + i * 1.3 + seed) * 6;
    c.strokeStyle = col; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(rx, y); c.quadraticCurveTo(rx + sway * 0.4, y - rh * 0.6, rx + sway, y - rh); c.stroke();
    if (i % 3 === 0) { c.fillStyle = N ? '#4a3a28' : '#7a5230'; c.beginPath(); c.ellipse(rx + sway, y - rh - 8, 5, 15, sway * 0.02, 0, Math.PI * 2); c.fill(); }
  }
}

// ── vegetation ──
function treeRich(c, x, y, r, N, seed = 1, opts = {}) {
  softShadow(c, x + r * 0.22, y + 6, r * 0.95, N ? 0.3 : 0.2);
  const trunk = pick(N, '#6e4a2c', '#3a2f26');
  c.fillStyle = trunk;
  c.beginPath(); c.moveTo(x - r * 0.13, y); c.quadraticCurveTo(x - r * 0.07, y - r * 0.72, x - r * 0.045, y - r * 1.02);
  c.lineTo(x + r * 0.045, y - r * 1.02); c.quadraticCurveTo(x + r * 0.08, y - r * 0.6, x + r * 0.15, y);
  c.quadraticCurveTo(x, y - r * 0.05, x - r * 0.13, y); c.fill(); outline(c, 2.5);
  c.strokeStyle = shade(trunk, 0.72); c.lineWidth = 3; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - r * 0.03, y - 6); c.quadraticCurveTo(x, y - r * 0.5, x - r * 0.01, y - r * 0.95); c.stroke();
  c.strokeStyle = trunk; c.lineWidth = r * 0.07;
  [[-0.52, -1.28], [0.5, -1.34], [-0.16, -1.5], [0.24, -1.52]].forEach(([dx, dy]) => {
    c.beginPath(); c.moveTo(x, y - r * 0.92); c.quadraticCurveTo(x + dx * r * 0.6, y + dy * r * 0.82, x + dx * r, y + dy * r); c.stroke();
  });
  const rnd = rng(seed * 13 + 7);
  const blobs = [];
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.5; const d = r * (0.34 + rnd() * 0.42);
    blobs.push([x + Math.cos(a) * d, y - r * 1.42 + Math.sin(a) * d * 0.62, r * (0.4 + rnd() * 0.3)]);
  }
  blobs.push([x, y - r * 1.5, r * 0.66]);
  const dark = pick(N, '#2f6b38', '#1a3024'); const mid = pick(N, '#43924a', '#23402e'); const lite = pick(N, '#69b45e', '#2f5238');
  c.fillStyle = dark; c.beginPath(); blobs.forEach(([bx, by, br]) => { c.moveTo(bx + br, by + br * 0.14); c.arc(bx, by + br * 0.14, br, 0, Math.PI * 2); }); c.fill();
  c.fillStyle = mid; c.beginPath(); blobs.forEach(([bx, by, br]) => { c.moveTo(bx + br * 0.94, by); c.arc(bx - br * 0.05, by, br * 0.94, 0, Math.PI * 2); }); c.fill();
  c.fillStyle = lite; c.beginPath();
  blobs.forEach(([bx, by, br]) => { c.moveTo(bx - br * 0.28 + br * 0.5, by - br * 0.42); c.arc(bx - br * 0.28, by - br * 0.42, br * 0.5, 0, Math.PI * 2); }); c.fill();
  speckles(c, seed * 31 + 3, 30, x - r * 0.95, y - r * 2.05, r * 1.9, r * 1.25, N ? 'rgba(150,200,160,.16)' : 'rgba(220,255,200,.28)', 4);
  if (opts.fruit) { c.fillStyle = opts.fruit; const fr = rng(seed * 7 + 1); c.beginPath(); for (let i = 0; i < 14; i += 1) { const fx = x + (fr() - 0.5) * r * 1.7; const fy = y - r * 1.45 + (fr() - 0.5) * r * 1.05; c.moveTo(fx + 6, fy); c.arc(fx, fy, 6, 0, Math.PI * 2); } c.fill(); }
  if (opts.flowers) { c.fillStyle = opts.flowers; const fr = rng(seed * 11 + 5); c.beginPath(); for (let i = 0; i < 22; i += 1) { const fx = x + (fr() - 0.5) * r * 1.85; const fy = y - r * 1.42 + (fr() - 0.5) * r * 1.15; c.moveTo(fx + 5, fy); c.arc(fx, fy, 5, 0, Math.PI * 2); } c.fill(); }
}
function palmRich(c, x, y, h, N, seed = 2, lean = 1) {
  softShadow(c, x + h * 0.1, y + 5, h * 0.3, N ? 0.3 : 0.18);
  const tx = x + lean * h * 0.13; const ty = y - h;
  c.strokeStyle = pick(N, '#77543a', '#40342a'); c.lineCap = 'round';
  c.lineWidth = h * 0.045; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + lean * h * 0.03, y - h * 0.55, tx, ty); c.stroke();
  c.strokeStyle = 'rgba(50,32,18,.4)'; c.lineWidth = 2.5;
  for (let i = 1; i < 8; i += 1) { const p = i / 8; const px = x + lean * h * 0.13 * p * p; const py = y - h * p; c.beginPath(); c.moveTo(px - h * 0.02, py); c.lineTo(px + h * 0.02, py - 3); c.stroke(); }
  const frond = pick(N, '#3c8a48', '#1e3d2a'); const frondL = pick(N, '#5cae5c', '#2a5238');
  for (let i = 0; i < 10; i += 1) {
    const a = Math.PI * (0.05 + i * 0.1) + (seed % 3) * 0.04; const len = h * (0.32 + (i % 3) * 0.035);
    const ex = tx + Math.cos(a) * len;
    const ey = ty - Math.sin(a) * len * 0.55 + len * 0.34;
    c.strokeStyle = i % 2 ? frond : frondL; c.lineWidth = 6;
    c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + (ex - tx) * 0.55, ty - len * 0.34, ex, ey); c.stroke();
    c.lineWidth = 2.4;
    for (let k = 1; k < 6; k += 1) { const p = k / 6; const px = tx + (ex - tx) * p; const py = ty + (ey - ty) * p * p - len * 0.2 * Math.sin(p * Math.PI); c.beginPath(); c.moveTo(px, py); c.lineTo(px + (ex > tx ? 13 : -13), py + 13); c.stroke(); }
  }
  c.fillStyle = pick(N, '#7a9a3c', '#3d4a2a');
  [[-13, 12], [12, 14], [0, 24]].forEach(([dx, dy]) => { c.beginPath(); c.arc(tx + dx, ty + dy, 11, 0, Math.PI * 2); c.fill(); outline(c, 2); });
}
function bushRich(c, x, y, r, N, seed = 4, flowers = null) {
  softShadow(c, x + r * 0.15, y + 4, r * 0.95, N ? 0.28 : 0.17);
  const rnd = rng(seed * 17 + 2); const blobs = [];
  for (let i = 0; i < 7; i += 1) blobs.push([x + (i - 3) * r * 0.3 + (rnd() - 0.5) * 12, y - r * (0.34 + rnd() * 0.3), r * (0.34 + rnd() * 0.22)]);
  c.fillStyle = pick(N, '#2f6b38', '#1a3024'); c.beginPath(); blobs.forEach(([bx, by, br]) => { c.moveTo(bx + br, by + 6); c.arc(bx, by + 6, br, 0, Math.PI * 2); }); c.fill();
  c.fillStyle = pick(N, '#4a9a4e', '#25452f'); c.beginPath(); blobs.forEach(([bx, by, br]) => { c.moveTo(bx + br * 0.92, by); c.arc(bx, by, br * 0.92, 0, Math.PI * 2); }); c.fill();
  c.fillStyle = pick(N, '#71ba62', '#315c3c'); c.beginPath(); blobs.forEach(([bx, by, br]) => { c.moveTo(bx - br * 0.2 + br * 0.45, by - br * 0.4); c.arc(bx - br * 0.2, by - br * 0.4, br * 0.45, 0, Math.PI * 2); }); c.fill();
  if (flowers) { c.fillStyle = flowers; const fr = rng(seed * 19); c.beginPath(); for (let i = 0; i < 16; i += 1) { const fx = x + (fr() - 0.5) * r * 1.8; const fy = y - r * 0.2 - fr() * r * 0.62; c.moveTo(fx + 5.5, fy); c.arc(fx, fy, 5.5, 0, Math.PI * 2); } c.fill(); }
}
function flowerBed(c, x, y, w, N, seed = 6) {
  c.fillStyle = pick(N, '#4a3a2a', '#2c241c'); c.beginPath(); c.ellipse(x + w / 2, y, w / 2, 17, 0, 0, Math.PI * 2); c.fill();
  const cols = ['#e2543e', '#f2b13c', '#e87aa8', '#f6f0e0', '#c2557a'];
  const r = rng(seed);
  for (let i = 0; i < 30; i += 1) {
    const fx = x + 14 + r() * (w - 28); const fy = y - 6 - r() * 26;
    c.strokeStyle = pick(N, '#3c7a3e', '#24402c'); c.lineWidth = 3; c.beginPath(); c.moveTo(fx, y + 4); c.lineTo(fx, fy); c.stroke();
    c.fillStyle = N ? shade(cols[i % cols.length], 0.75) : cols[i % cols.length];
    c.beginPath(); c.arc(fx, fy, 6.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(fx, fy, 2.4, 0, Math.PI * 2); c.fill();
  }
}
function foreFrame(c, N, seed = 8, leaves = true) {
  // corner grass + soft top-corner leaves; keeps the subtitle zone clear
  const col = N ? '#16281e' : '#2f6b38'; const col2 = N ? '#1e3628' : '#43924a';
  const r = rng(seed); const fa = []; const fb = [];
  for (let i = 0; i < 26; i += 1) {
    const side = i % 2 ? 1 : 0; const gx = side ? WW - r() * 210 : r() * 210;
    (i % 3 ? fa : fb).push([gx, WH + 6, 1.5 + r() * 1.5, (r() - 0.5) * 8]);
  }
  grassBlades(c, fa, col, 4.4); grassBlades(c, fb, col2, 4.4);
  if (leaves) {
    c.fillStyle = N ? '#14241c' : '#3a7a4a';
    [[-30, -26, 1], [WW + 30, -30, -1]].forEach(([cx, cy, dir]) => {
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 0.62; const d = 60 + (i % 3) * 52;
        c.save(); c.translate(cx + dir * Math.cos(a) * d, cy + Math.sin(a) * d * 0.72); c.rotate(dir * (0.7 - a));
        c.beginPath(); c.ellipse(0, 0, 52, 17, 0, 0, Math.PI * 2); c.fill(); c.restore();
      }
    });
  }
}
function fallingLeaves(c, t, N, seed = 12) {
  const cols = N ? ['#5a4a2c', '#4a5a34'] : ['#d98b2b', '#a8b84a', '#c96a3a'];
  for (let i = 0; i < 12; i += 1) {
    const p = ((t * 0.045 * (1 + (i % 3) * 0.3) + i * 0.173) % 1);
    const x = ((i * 263 + seed * 40) % 1700) - 50 + Math.sin(t * 1.4 + i * 2.1) * 34 - p * 120;
    const y = 60 + p * 680;
    c.save(); c.translate(x, y); c.rotate(t * 1.8 + i * 1.7); c.fillStyle = cols[i % cols.length];
    c.beginPath(); c.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2); c.fill(); c.restore();
  }
}
function fireflies(c, t, seed = 15) {
  for (let i = 0; i < 22; i += 1) {
    const x = ((i * 337 + seed * 61) % 1600) + Math.sin(t * 0.7 + i * 2.4) * 36;
    const y = 470 + ((i * 131) % 300) + Math.cos(t * 0.9 + i * 1.8) * 22;
    const a = Math.max(0, Math.sin(t * 2.1 + i * 2.9));
    if (a < 0.08) continue;
    c.fillStyle = `rgba(255,240,140,${0.22 * a})`;
    c.beginPath(); c.arc(x, y, 13, 0, Math.PI * 2); c.fill();
    c.fillStyle = `rgba(255,250,190,${a})`; c.beginPath(); c.arc(x, y, 2.6, 0, Math.PI * 2); c.fill();
  }
}

// ── buildings & props ──
function wallBox(c, x, y, w, h, col, N) {
  softShadow(c, x + w / 2 + 14, y + h + 7, w * 0.56, N ? 0.34 : 0.2);
  c.fillStyle = LG(c, x, y, x + w, y, [shade(col, 1.09), col, shade(col, 0.86)]);
  c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(0,0,0,.13)'; c.fillRect(x + w * 0.86, y, w * 0.14, h); // side shade
  c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(x, y, w, 5);
  c.fillStyle = shade(col, 0.78); c.fillRect(x - 4, y + h - 20, w + 8, 20); // plinth
  c.strokeStyle = bgInk; c.lineWidth = 3; c.strokeRect(x, y, w, h);
  speckles(c, Math.round(x + y), 16, x + 8, y + 10, w - 16, h - 34, N ? 'rgba(255,255,255,.05)' : 'rgba(90,60,30,.07)', 3);
}
function roofTin(c, x, y, w, rise, col, N) {
  const over = 34;
  c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x - over + 6, y - 4, w + over * 2, 16); // eave shadow
  c.fillStyle = LG(c, x, y - rise, x + w / 2, y, [shade(col, 1.16), col]);
  c.beginPath(); c.moveTo(x - over, y); c.lineTo(x + w / 2, y - rise); c.lineTo(x + w / 2, y); c.closePath(); c.fill(); outline(c, 3);
  c.fillStyle = LG(c, x + w / 2, y - rise, x + w + over, y, [shade(col, 0.92), shade(col, 0.74)]);
  c.beginPath(); c.moveTo(x + w / 2, y - rise); c.lineTo(x + w + over, y); c.lineTo(x + w / 2, y); c.closePath(); c.fill(); outline(c, 3);
  c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2.4;
  for (let i = 1; i < 12; i += 1) {
    const p = i / 12;
    c.beginPath(); c.moveTo(x - over + (w / 2 + over) * p, y - rise * p); c.lineTo(x - over + (w / 2 + over) * p - 14, y); c.stroke();
    c.beginPath(); c.moveTo(x + w + over - (w / 2 + over) * p, y - rise * p); c.lineTo(x + w + over - (w / 2 + over) * p + 14, y); c.stroke();
  }
  c.fillStyle = shade(col, 0.8); rr(c, x + w / 2 - 40, y - rise - 7, 80, 13, 6); c.fill(); outline(c, 2.5);
  if (N) { c.fillStyle = 'rgba(180,205,240,.14)'; c.beginPath(); c.moveTo(x - over, y); c.lineTo(x + w / 2, y - rise); c.lineTo(x + w + over, y); c.closePath(); c.fill(); }
}
function roofThatch(c, x, y, w, rise, N) {
  const base = pick(N, '#c79a52', '#5e4c30');
  c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x - 30, y - 2, w + 60, 18);
  c.fillStyle = LG(c, x, y - rise, x + w, y, [shade(base, 1.14), base, shade(base, 0.78)]);
  c.beginPath(); c.moveTo(x - 44, y + 6); c.quadraticCurveTo(x + w * 0.24, y - rise * 0.82, x + w / 2, y - rise);
  c.quadraticCurveTo(x + w * 0.76, y - rise * 0.82, x + w + 44, y + 6);
  c.quadraticCurveTo(x + w / 2, y + 26, x - 44, y + 6); c.closePath(); c.fill(); outline(c, 3);
  c.strokeStyle = 'rgba(96,64,26,.45)'; c.lineWidth = 2.4;
  for (let i = 0; i <= 22; i += 1) {
    const p = i / 22; const ex = x - 40 + (w + 80) * p;
    c.beginPath(); c.moveTo(x + w / 2, y - rise + 6);
    c.quadraticCurveTo(x + w / 2 + (ex - x - w / 2) * 0.55, y - rise * 0.42, ex, y + 8); c.stroke();
  }
  c.strokeStyle = 'rgba(70,46,20,.5)'; c.lineWidth = 4;
  [0.34, 0.62].forEach((p) => { c.beginPath(); c.moveTo(x - 30 + (w + 60) * (1 - p) * 0.24, y - rise * p + 14); c.quadraticCurveTo(x + w / 2, y - rise * p - 8, x + w + 30 - (w + 60) * (1 - p) * 0.24, y - rise * p + 14); c.stroke(); });
}
function winRich(c, x, y, w, h, N, opts = {}) {
  const lit = N && opts.lit !== false;
  if (lit) { c.fillStyle = RG(c, x + w / 2, y + h / 2, w * 1.15, ['rgba(255,205,110,.38)', 'rgba(255,205,110,0)']); c.fillRect(x - w * 0.65, y - h * 0.35, w * 2.3, h * 1.7); }
  const arch = opts.arch;
  const path = () => { c.beginPath(); if (arch) { c.moveTo(x, y + h); c.lineTo(x, y + w * 0.5); c.quadraticCurveTo(x + w / 2, y - w * 0.42, x + w, y + w * 0.5); c.lineTo(x + w, y + h); } else rr(c, x, y, w, h, 5); c.closePath(); };
  path(); c.fillStyle = pick(N, '#5a3d28', '#2e2620'); c.fill(); outline(c, 3);
  const ix = x + 7; const iy = y + 7; const iw = w - 14; const ih = h - 14;
  c.save(); c.beginPath(); if (arch) { c.moveTo(ix, iy + ih); c.lineTo(ix, iy + iw * 0.5); c.quadraticCurveTo(ix + iw / 2, iy - iw * 0.4, ix + iw, iy + iw * 0.5); c.lineTo(ix + iw, iy + ih); } else rr(c, ix, iy, iw, ih, 3); c.closePath(); c.clip();
  c.fillStyle = lit ? LG(c, ix, iy, ix, iy + ih, ['#ffe6a8', '#f7bc62']) : LG(c, ix, iy, ix + iw, iy + ih, ['#cfeaf8', '#7fb8d9', '#a8d4ea']);
  c.fillRect(ix - 4, iy - iw * 0.5, iw + 8, ih + iw * 0.5);
  if (!lit) { c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(ix + iw * 0.12, iy + ih); c.lineTo(ix + iw * 0.52, iy - 6); c.lineTo(ix + iw * 0.74, iy - 6); c.lineTo(ix + iw * 0.34, iy + ih); c.closePath(); c.fill(); }
  if (opts.curtain) {
    c.fillStyle = opts.curtain;
    c.beginPath(); c.moveTo(ix, iy - 4); c.lineTo(ix + iw * 0.3, iy - 4); c.quadraticCurveTo(ix + iw * 0.16, iy + ih * 0.55, ix + iw * 0.26, iy + ih); c.lineTo(ix, iy + ih); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(ix + iw, iy - 4); c.lineTo(ix + iw * 0.7, iy - 4); c.quadraticCurveTo(ix + iw * 0.84, iy + ih * 0.55, ix + iw * 0.74, iy + ih); c.lineTo(ix + iw, iy + ih); c.closePath(); c.fill();
  }
  c.strokeStyle = 'rgba(42,29,20,.6)'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(ix + iw / 2, iy - iw * 0.4); c.lineTo(ix + iw / 2, iy + ih); c.moveTo(ix, iy + ih * 0.48); c.lineTo(ix + iw, iy + ih * 0.48); c.stroke();
  if (opts.bars) { c.lineWidth = 3.4; for (let i = 1; i < 4; i += 1) { c.beginPath(); c.moveTo(ix + (iw / 4) * i, iy); c.lineTo(ix + (iw / 4) * i, iy + ih); c.stroke(); } }
  c.restore();
  c.fillStyle = pick(N, '#7a5a3e', '#3d322a'); rr(c, x - 6, y + h, w + 12, 11, 4); c.fill(); outline(c, 2.5);
  if (opts.plant) { c.fillStyle = '#b5764a'; c.beginPath(); c.moveTo(x + w * 0.32, y + h + 10); c.lineTo(x + w * 0.68, y + h + 10); c.lineTo(x + w * 0.62, y + h - 16); c.lineTo(x + w * 0.38, y + h - 16); c.closePath(); c.fill(); bushRich(c, x + w / 2, y + h - 12, 30, N, Math.round(x) % 9 + 2, '#e87aa8'); }
}
function doorRich(c, x, y, w, h, col = '#8a4b2c', arch = false) {
  softShadow(c, x + w / 2, y + h + 4, w * 0.62, 0.2);
  c.beginPath();
  if (arch) { c.moveTo(x, y + h); c.lineTo(x, y + w * 0.55); c.quadraticCurveTo(x + w / 2, y - w * 0.4, x + w, y + w * 0.55); c.lineTo(x + w, y + h); }
  else rr(c, x, y, w, h, 5);
  c.closePath(); c.fillStyle = LG(c, x, y, x + w, y, [shade(col, 1.1), col, shade(col, 0.82)]); c.fill(); outline(c, 3.5);
  c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 3;
  [0.24, 0.52].forEach((p) => { rr(c, x + w * 0.13, y + h * p - h * 0.1, w * 0.3, h * 0.2, 4); c.stroke(); rr(c, x + w * 0.57, y + h * p - h * 0.1, w * 0.3, h * 0.2, 4); c.stroke(); });
  c.beginPath(); c.moveTo(x + w / 2, y + 6); c.lineTo(x + w / 2, y + h - 4); c.stroke();
  c.fillStyle = '#e3bc55'; [-13, 13].forEach((dx) => { c.beginPath(); c.arc(x + w / 2 + dx, y + h * 0.54, 6, 0, Math.PI * 2); c.fill(); outline(c, 2); });
  c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x + 4, y + 4, 7, h - 10);
}
function signRich(c, x, y, w, h, text, bg, fg = '#ffffff', fs = 44) {
  c.fillStyle = 'rgba(0,0,0,.22)'; rr(c, x + 5, y + 7, w, h, 11); c.fill();
  rr(c, x, y, w, h, 11); c.fillStyle = LG(c, x, y, x, y + h, [shade(bg, 1.18), bg, shade(bg, 0.85)]); c.fill(); outline(c, 3.5);
  c.strokeStyle = alpha(fg === '#ffffff' ? '#ffffff' : '#ffe9a8', 0.55); c.lineWidth = 2.4; rr(c, x + 7, y + 7, w - 14, h - 14, 8); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.75)';
  [[x + 14, y + 14], [x + w - 14, y + 14], [x + 14, y + h - 14], [x + w - 14, y + h - 14]].forEach(([sx, sy]) => { c.beginPath(); c.arc(sx, sy, 3.4, 0, Math.PI * 2); c.fill(); });
  c.fillStyle = fg; c.font = `800 ${fs}px "Hind Siliguri", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, x + w / 2, y + h / 2 + 2); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
}
function domeRich(c, cx, baseY, r, col, N) {
  c.fillStyle = shade(col, 0.82); c.fillRect(cx - r * 1.04, baseY - 14, r * 2.08, 16); outline(c, 3);
  c.beginPath(); c.moveTo(cx - r, baseY - 12);
  c.quadraticCurveTo(cx - r * 1.02, baseY - r * 1.05, cx - r * 0.3, baseY - r * 1.34);
  c.quadraticCurveTo(cx, baseY - r * 1.5, cx + r * 0.3, baseY - r * 1.34);
  c.quadraticCurveTo(cx + r * 1.02, baseY - r * 1.05, cx + r, baseY - 12); c.closePath();
  c.fillStyle = LG(c, cx - r, baseY - r * 1.4, cx + r, baseY, [shade(col, 1.22), col, shade(col, 0.72)]); c.fill(); outline(c, 3.5);
  c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 2.6;
  [-0.62, -0.32, 0, 0.32, 0.62].forEach((p) => { c.beginPath(); c.moveTo(cx + p * r * 0.42, baseY - r * 1.36); c.quadraticCurveTo(cx + p * r * 1.14, baseY - r * 0.8, cx + p * r * 1.5, baseY - 14); c.stroke(); });
  c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.ellipse(cx - r * 0.42, baseY - r * 0.95, r * 0.2, r * 0.42, 0.5, 0, Math.PI * 2); c.fill();
  c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(cx, baseY - r * 1.46); c.lineTo(cx, baseY - r * 1.46 - 30); c.stroke();
  c.fillStyle = '#e3bc55'; c.beginPath(); c.arc(cx, baseY - r * 1.46 - 38, 8, 0, Math.PI * 2); c.fill(); outline(c, 2);
  if (N) { c.fillStyle = 'rgba(190,215,250,.16)'; c.beginPath(); c.arc(cx - r * 0.3, baseY - r * 0.8, r * 0.72, 0, Math.PI * 2); c.fill(); }
}
function crescent(c, cx, cy, r) { c.strokeStyle = '#e3bc55'; c.lineWidth = r * 0.4; c.lineCap = 'round'; c.beginPath(); c.arc(cx, cy, r, Math.PI * 0.34, Math.PI * 1.66); c.stroke(); }
function flagWave(c, x, y, t, col = '#1f8a4c', w = 76) {
  c.strokeStyle = '#4a3a2c'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 128); c.stroke();
  c.fillStyle = '#e3bc55'; c.beginPath(); c.arc(x, y - 4, 5, 0, Math.PI * 2); c.fill();
  const wv = Math.sin(t * 3.4) * 7; const wv2 = Math.sin(t * 3.4 + 0.9) * 10;
  c.beginPath(); c.moveTo(x, y + 2); c.quadraticCurveTo(x + w * 0.55, y - 7 + wv, x + w, y + 5 + wv2);
  c.lineTo(x + w, y + 42 + wv2); c.quadraticCurveTo(x + w * 0.55, y + 34 + wv, x, y + 44); c.closePath();
  c.fillStyle = LG(c, x, y, x + w, y, [shade(col, 1.12), shade(col, 0.84)]); c.fill(); outline(c, 2.5);
  if (col === '#1f8a4c') { c.fillStyle = '#d23b3f'; c.beginPath(); c.arc(x + w * 0.44, y + 23 + wv * 0.7, 11.5, 0, Math.PI * 2); c.fill(); }
}
function bunting(c, x1, y1, x2, y2, t) {
  const cols = ['#d23b3f', '#f0b43c', '#2a7bd0', '#37a043', '#c27bd8', '#f08a2e'];
  c.strokeStyle = 'rgba(42,29,20,.6)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 76, x2, y2); c.stroke();
  for (let i = 1; i < 13; i += 1) {
    const p = i / 13; const mx = (x1 + x2) / 2; const my = Math.max(y1, y2) + 76;
    const bx = (1 - p) * (1 - p) * x1 + 2 * (1 - p) * p * mx + p * p * x2;
    const by = (1 - p) * (1 - p) * y1 + 2 * (1 - p) * p * my + p * p * y2;
    const sw = Math.sin(t * 2.6 + i * 1.3) * 4.5;
    c.beginPath(); c.moveTo(bx - 14, by); c.lineTo(bx + 14, by); c.lineTo(bx + sw, by + 33); c.closePath();
    c.fillStyle = cols[i % cols.length]; c.fill(); outline(c, 1.8);
  }
}
function stringLights(c, x1, y1, x2, y2, t, N) {
  c.strokeStyle = 'rgba(42,29,20,.6)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 68, x2, y2); c.stroke();
  const cols = ['#ffd34d', '#ff8a5c', '#7cc576', '#6fa8dc', '#ff6b9d'];
  for (let i = 1; i < 12; i += 1) {
    const p = i / 12; const mx = (x1 + x2) / 2; const my = Math.max(y1, y2) + 68;
    const bx = (1 - p) * (1 - p) * x1 + 2 * (1 - p) * p * mx + p * p * x2;
    const by = (1 - p) * (1 - p) * y1 + 2 * (1 - p) * p * my + p * p * y2;
    const tw = 0.55 + 0.45 * Math.sin(t * 4.2 + i * 2.1);
    c.strokeStyle = 'rgba(42,29,20,.7)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx, by + 9); c.stroke();
    if (N) { c.fillStyle = RG(c, Math.round(bx), Math.round(by + 17), 30, [`rgba(255,214,130,${0.5 * tw})`, 'rgba(255,214,130,0)']); c.fillRect(bx - 30, by - 13, 60, 60); }
    c.fillStyle = cols[i % cols.length]; c.globalAlpha = N ? 0.55 + tw * 0.45 : 0.92;
    c.beginPath(); c.arc(bx, by + 17, 8, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(bx - 2.6, by + 14, 2.4, 0, Math.PI * 2); c.fill();
  }
}
function lampRich(c, x, y, N, h = 210) {
  if (N) { c.fillStyle = RG(c, x, y - h, 118, ['rgba(255,220,140,.55)', 'rgba(255,220,140,0)']); c.fillRect(x - 118, y - h - 118, 236, 236); }
  softShadow(c, x + 8, y + 4, 42, 0.22);
  c.strokeStyle = '#2f353c'; c.lineWidth = 9; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - h + 26); c.stroke();
  c.fillStyle = '#2f353c'; rr(c, x - 17, y - 12, 34, 14, 5); c.fill();
  c.beginPath(); c.moveTo(x - 21, y - h + 30); c.lineTo(x + 21, y - h + 30); c.lineTo(x + 13, y - h - 16); c.lineTo(x - 13, y - h - 16); c.closePath();
  c.fillStyle = N ? LG(c, x, y - h - 16, x, y - h + 30, ['#fff0bc', '#ffca6a']) : LG(c, x, y - h - 16, x, y - h + 30, ['#f2f6f8', '#c3d2da']);
  c.fill(); outline(c, 3);
  c.fillStyle = '#2f353c'; c.beginPath(); c.moveTo(x - 26, y - h - 14); c.lineTo(x, y - h - 36); c.lineTo(x + 26, y - h - 14); c.closePath(); c.fill(); outline(c, 2.5);
  if (N) { c.fillStyle = 'rgba(255,220,140,.3)'; c.beginPath(); c.ellipse(x, y + 8, 92, 15, 0, 0, Math.PI * 2); c.fill(); }
}
function steam(c, x, y, t, big = 1) {
  c.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    const ph = ((t * 0.5 + i / 3) % 1);
    c.strokeStyle = `rgba(255,255,255,${(1 - ph) * 0.75})`; c.lineWidth = (4 + ph * 6) * big;
    const sx = x + (i - 1) * 17 * big + Math.sin(t * 2 + i * 2) * 5;
    c.beginPath(); c.moveTo(sx, y - ph * 74 * big);
    c.quadraticCurveTo(sx + 13 * big, y - ph * 74 * big - 24 * big, sx - 3, y - ph * 74 * big - 48 * big); c.stroke();
  }
}
function wires(c, poles, N, t) {
  // poles: [[x, baseY, topY], ...] with sagging wires between tops
  c.strokeStyle = N ? 'rgba(16,20,30,.85)' : 'rgba(52,48,46,.75)'; c.lineWidth = 2.6;
  for (let k = 0; k < 3; k += 1) {
    c.beginPath();
    poles.forEach(([px, , top], i) => {
      const wy = top + 14 + k * 17;
      if (i === 0) c.moveTo(px - 260, wy - 26);
      const prev = i === 0 ? [px - 260, 0, wy - 40] : poles[i - 1];
      const pwy = (i === 0 ? wy - 26 : prev[2] + 14 + k * 17);
      c.quadraticCurveTo((prev[0] + px) / 2, Math.max(pwy, wy) + 42, px, wy);
      if (i === poles.length - 1) c.quadraticCurveTo(px + 150, wy + 40, px + 300, wy - 18);
    });
    c.stroke();
  }
  poles.forEach(([px, base, top]) => {
    c.strokeStyle = pick(N, '#5a4636', '#2c2622'); c.lineWidth = 11; c.lineCap = 'round';
    c.beginPath(); c.moveTo(px, base); c.lineTo(px, top); c.stroke();
    c.lineWidth = 7; c.beginPath(); c.moveTo(px - 56, top + 16); c.lineTo(px + 56, top + 16); c.moveTo(px - 44, top + 44); c.lineTo(px + 44, top + 44); c.stroke();
    c.fillStyle = '#dfe6ea'; [-48, 0, 48].forEach((dx) => { c.beginPath(); c.arc(px + dx, top + 8, 5, 0, Math.PI * 2); c.fill(); });
  });
  if (!N && poles.length > 1) { // birds sitting on the wire
    c.fillStyle = '#33404e';
    const [ax, , atop] = poles[0]; const [bx, , btop] = poles[1];
    [0.34, 0.42, 0.68].forEach((p, i) => {
      const x = ax + (bx - ax) * p; const y = atop + 14 + (btop - atop) * p + Math.sin(p * Math.PI) * 40;
      const bob = Math.sin(t * 3 + i * 2.2) * 1.6;
      c.beginPath(); c.ellipse(x, y - 9 + bob, 9, 7.5, -0.3, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(x + 8, y - 16 + bob, 5, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(x - 7, y - 7 + bob); c.lineTo(x - 17, y + 3 + bob); c.lineTo(x - 4, y - 1 + bob); c.closePath(); c.fill();
    });
  }
}
function fence(c, x, y, w, N, kind = 'bamboo') {
  softShadow(c, x + w / 2, y + 5, w * 0.52, 0.16);
  if (kind === 'bamboo') {
    c.strokeStyle = pick(N, '#a8845a', '#4d4034'); c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y - 56); c.lineTo(x + w, y - 56); c.moveTo(x, y - 22); c.lineTo(x + w, y - 22); c.stroke();
    for (let px = x + 8; px < x + w; px += 34) {
      c.strokeStyle = pick(N, '#b89468', '#57493a'); c.lineWidth = 7;
      c.beginPath(); c.moveTo(px, y); c.lineTo(px + ((px * 7) % 5) - 2, y - 78 - ((px * 13) % 14)); c.stroke();
      c.strokeStyle = 'rgba(80,58,34,.55)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(px - 4, y - 40); c.lineTo(px + 4, y - 40); c.stroke();
    }
  } else {
    c.fillStyle = pick(N, '#8a6a4c', '#453a30');
    for (let px = x; px < x + w; px += 40) { rr(c, px, y - 84, 24, 84, 5); c.fill(); outline(c, 2); }
    c.fillStyle = pick(N, '#77583e', '#3a3028'); c.fillRect(x - 4, y - 66, w + 8, 13); c.fillRect(x - 4, y - 30, w + 8, 13);
    outline(c, 2);
  }
}
function crate(c, x, y, s, col = '#a8763e') {
  softShadow(c, x + s / 2, y + s + 4, s * 0.58, 0.2);
  c.fillStyle = LG(c, x, y, x + s, y + s, [shade(col, 1.12), col, shade(col, 0.82)]);
  rr(c, x, y, s, s * 0.82, 4); c.fill(); outline(c, 3);
  c.strokeStyle = 'rgba(70,44,20,.55)'; c.lineWidth = 3.4;
  c.beginPath(); c.moveTo(x, y + s * 0.28); c.lineTo(x + s, y + s * 0.28); c.moveTo(x, y + s * 0.56); c.lineTo(x + s, y + s * 0.56);
  c.moveTo(x + 3, y + 3); c.lineTo(x + s - 3, y + s * 0.82 - 3); c.moveTo(x + s - 3, y + 3); c.lineTo(x + 3, y + s * 0.82 - 3); c.stroke();
}
function basket(c, x, y, w, goods, seed = 3) {
  softShadow(c, x, y + 5, w * 0.56, 0.2);
  const h = w * 0.52;
  c.beginPath(); c.moveTo(x - w / 2, y - h); c.lineTo(x + w / 2, y - h); c.lineTo(x + w * 0.34, y); c.quadraticCurveTo(x, y + 8, x - w * 0.34, y); c.closePath();
  c.fillStyle = LG(c, x - w / 2, y - h, x + w / 2, y, ['#c99a5e', '#a87c44', '#8a6234']); c.fill(); outline(c, 3);
  c.strokeStyle = 'rgba(96,64,30,.55)'; c.lineWidth = 2.6;
  [0.3, 0.58, 0.84].forEach((p) => { c.beginPath(); c.moveTo(x - w / 2 + w * 0.16 * p, y - h + h * p); c.lineTo(x + w / 2 - w * 0.16 * p, y - h + h * p); c.stroke(); });
  for (let i = -2; i <= 2; i += 1) { c.beginPath(); c.moveTo(x + i * w * 0.19, y - h); c.lineTo(x + i * w * 0.13, y); c.stroke(); }
  c.fillStyle = '#8a6234'; c.beginPath(); c.ellipse(x, y - h, w / 2, w * 0.09, 0, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
  if (goods) goodsPile(c, x, y - h + 2, goods, w * 0.4, seed);
}
function goodsPile(c, x, y, col, r, seed = 3) {
  const rnd = rng(seed * 23 + 4);
  c.fillStyle = shade(col, 0.82); c.beginPath(); c.ellipse(x, y, r, r * 0.42, 0, Math.PI, 0); c.fill();
  const items = [];
  for (let i = 0; i < 12; i += 1) items.push([x + (rnd() - 0.5) * r * 1.7, y - rnd() * r * 0.5 - 4, r * (0.17 + rnd() * 0.1), 0.92 + rnd() * 0.3]);
  items.forEach(([gx, gy, gr, k]) => { c.fillStyle = shade(col, k); c.beginPath(); c.arc(gx, gy, gr, 0, Math.PI * 2); c.fill(); });
  c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath();
  items.forEach(([gx, gy, gr]) => { c.moveTo(gx - gr * 0.32 + gr * 0.3, gy - gr * 0.36); c.arc(gx - gr * 0.32, gy - gr * 0.36, gr * 0.3, 0, Math.PI * 2); });
  c.fill();
}
function sack(c, x, y, s, col = '#c9b18a') {
  softShadow(c, x, y + 4, s * 0.62, 0.2);
  c.beginPath(); c.moveTo(x - s * 0.52, y); c.quadraticCurveTo(x - s * 0.62, y - s * 0.72, x - s * 0.2, y - s * 0.94);
  c.lineTo(x + s * 0.2, y - s * 0.94); c.quadraticCurveTo(x + s * 0.62, y - s * 0.72, x + s * 0.52, y);
  c.quadraticCurveTo(x, y + s * 0.08, x - s * 0.52, y); c.closePath();
  c.fillStyle = LG(c, x - s / 2, y - s, x + s / 2, y, [shade(col, 1.12), col, shade(col, 0.8)]); c.fill(); outline(c, 3);
  c.strokeStyle = 'rgba(96,72,40,.6)'; c.lineWidth = 3.4;
  c.beginPath(); c.moveTo(x - s * 0.24, y - s * 0.9); c.quadraticCurveTo(x, y - s * 0.8, x + s * 0.24, y - s * 0.9); c.stroke();
  speckles(c, Math.round(x), 14, x - s * 0.4, y - s * 0.72, s * 0.8, s * 0.6, 'rgba(96,72,40,.22)', 3);
}
function clayPot(c, x, y, s, col = '#b05a35') {
  softShadow(c, x, y + 4, s * 0.55, 0.2);
  c.beginPath(); c.moveTo(x - s * 0.3, y - s); c.lineTo(x + s * 0.3, y - s);
  c.quadraticCurveTo(x + s * 0.58, y - s * 0.55, x + s * 0.44, y - s * 0.14);
  c.quadraticCurveTo(x, y + s * 0.04, x - s * 0.44, y - s * 0.14);
  c.quadraticCurveTo(x - s * 0.58, y - s * 0.55, x - s * 0.3, y - s); c.closePath();
  c.fillStyle = LG(c, x - s / 2, y - s, x + s / 2, y, [shade(col, 1.18), col, shade(col, 0.76)]); c.fill(); outline(c, 3);
  c.fillStyle = shade(col, 0.8); c.beginPath(); c.ellipse(x, y - s, s * 0.32, s * 0.09, 0, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
  c.strokeStyle = 'rgba(255,235,210,.55)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(x - s * 0.42, y - s * 0.62); c.quadraticCurveTo(x, y - s * 0.5, x + s * 0.42, y - s * 0.62); c.stroke();
}
function bench(c, x, y, w, col = '#7a4f30') {
  softShadow(c, x + w / 2, y + 58, w * 0.54, 0.2);
  c.fillStyle = shade(col, 0.8); c.fillRect(x + 16, y + 14, 15, 46); c.fillRect(x + w - 31, y + 14, 15, 46);
  rr(c, x, y, w, 17, 6); c.fillStyle = LG(c, x, y, x, y + 17, [shade(col, 1.18), col]); c.fill(); outline(c, 3);
  c.strokeStyle = 'rgba(60,36,18,.5)'; c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(x + 8, y + 8.5); c.lineTo(x + w - 8, y + 8.5); c.stroke();
}
function stall(c, x, y, w, col, N, t, goodsCols, signText) {
  // y = counter top; awning above, goods on counter, crates below
  softShadow(c, x + w / 2, y + 128, w * 0.58, N ? 0.34 : 0.22);
  const post = pick(N, '#6b4a2a', '#3a2f26');
  c.fillStyle = post; c.fillRect(x + 8, y - 196, 13, 320); c.fillRect(x + w - 21, y - 196, 13, 320);
  // interior shade + hanging goods strings
  c.fillStyle = N ? 'rgba(24,20,26,.55)' : 'rgba(90,60,36,.22)'; c.fillRect(x + 21, y - 190, w - 42, 190);
  for (let i = 0; i < 5; i += 1) {
    const hx = x + 52 + i * (w - 104) / 4;
    c.strokeStyle = 'rgba(60,40,24,.7)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(hx, y - 188); c.lineTo(hx, y - 128); c.stroke();
    c.fillStyle = ['#e2543e', '#f2b13c', '#7cc576', '#e87aa8', '#6fa8dc'][i % 5];
    for (let k = 0; k < 3; k += 1) { c.beginPath(); c.arc(hx, y - 138 + k * 17, 8.5, 0, Math.PI * 2); c.fill(); outline(c, 1.8); }
  }
  // striped scalloped awning
  const sway = Math.sin(t * 1.7 + x) * 2.5;
  const aw = w + 56; const ax = x - 28; const ay = y - 262;
  for (let i = 0; i < 8; i += 1) {
    const p0 = i / 8; const p1 = (i + 1) / 8;
    c.beginPath();
    c.moveTo(ax + aw * 0.14 + aw * 0.72 * p0, ay);
    c.lineTo(ax + aw * 0.14 + aw * 0.72 * p1, ay);
    c.lineTo(ax + aw * p1, ay + 74 + sway * p1);
    c.lineTo(ax + aw * p0, ay + 74 + sway * p0); c.closePath();
    c.fillStyle = i % 2 ? pick(N, '#e8e2d4', '#8a8fa0') : shade(col, N ? 0.8 : 1); c.fill(); outline(c, 2.2);
  }
  c.fillStyle = shade(col, 0.88);
  for (let i = 0; i < 9; i += 1) { c.beginPath(); c.arc(ax + aw * (i + 0.5) / 9, ay + 76 + sway * (i / 9), aw / 18, 0, Math.PI); c.fill(); outline(c, 2); }
  if (signText) signRich(c, x + w / 2 - 104, ay - 58, 208, 52, signText, col, '#ffffff', 38);
  // counter with plank front
  rr(c, x - 6, y, w + 12, 20, 6); c.fillStyle = LG(c, x, y, x, y + 20, ['#a8763e', '#7a4f30']); c.fill(); outline(c, 3);
  c.fillStyle = LG(c, x, y + 20, x, y + 124, [pick(N, '#8a6238', '#4a3a2c'), pick(N, '#6e4c2a', '#382c22')]);
  c.fillRect(x + 6, y + 20, w - 12, 104); outline(c, 3);
  c.strokeStyle = 'rgba(50,32,16,.45)'; c.lineWidth = 2.6;
  for (let px = x + 44; px < x + w - 20; px += 44) { c.beginPath(); c.moveTo(px, y + 24); c.lineTo(px, y + 120); c.stroke(); }
  goodsCols.forEach((g, i) => {
    const gx = x + 62 + i * (w - 124) / Math.max(1, goodsCols.length - 1);
    basket(c, gx, y + 2, 104, g, i + Math.round(x) % 7);
  });
  if (N) { // warm bulb under awning
    const bx = x + w / 2; const by = y - 168;
    c.fillStyle = RG(c, bx, by, 190, ['rgba(255,214,130,.5)', 'rgba(255,214,130,0)']); c.fillRect(bx - 190, by - 190, 380, 380);
    c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(bx, by, 11, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
  }
}
function rickshawRich(c, x, y, N, t) {
  // y = wheel ground line; detailed Dhaka rickshaw, side view facing right
  softShadow(c, x + 10, y + 6, 215, N ? 0.34 : 0.24);
  const wheel = (wx, wr) => {
    c.strokeStyle = '#2b2f36'; c.lineWidth = 7; c.beginPath(); c.arc(wx, y - wr, wr, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(120,130,140,.9)'; c.lineWidth = 2.4;
    for (let a = 0; a < 10; a += 1) { const an = a / 10 * Math.PI * 2 + t * 0; c.beginPath(); c.moveTo(wx, y - wr); c.lineTo(wx + Math.cos(an) * (wr - 4), y - wr + Math.sin(an) * (wr - 4)); c.stroke(); }
    c.fillStyle = '#c8ccd2'; c.beginPath(); c.arc(wx, y - wr, 8, 0, Math.PI * 2); c.fill(); outline(c, 2);
    c.strokeStyle = '#b3262e'; c.lineWidth = 6; c.beginPath(); c.arc(wx, y - wr, wr + 7, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
  };
  wheel(x - 128, 54); wheel(x + 118, 54); wheel(x + 196, 46);
  // frame + chain guard
  c.strokeStyle = '#1e6e5c'; c.lineWidth = 9; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - 128, y - 54); c.lineTo(x - 30, y - 128); c.lineTo(x + 96, y - 118); c.lineTo(x + 118, y - 54); c.stroke();
  c.beginPath(); c.moveTo(x - 30, y - 128); c.lineTo(x - 8, y - 52); c.lineTo(x + 118, y - 54); c.stroke();
  c.fillStyle = '#237a54'; c.beginPath(); c.ellipse(x + 42, y - 66, 62, 21, -0.06, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
  c.fillStyle = '#f0b43c'; c.beginPath(); c.arc(x - 8, y - 52, 13, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
  // passenger seat + backrest with painted panel
  rr(c, x - 196, y - 168, 176, 34, 10); c.fillStyle = LG(c, x - 196, y - 168, x - 196, y - 134, ['#d8404a', '#a82632']); c.fill(); outline(c, 3);
  rr(c, x - 208, y - 252, 40, 96, 12); c.fillStyle = LG(c, x - 208, y - 252, x - 168, y - 252, ['#d8404a', '#a82632']); c.fill(); outline(c, 3);
  c.fillStyle = '#f7ead2'; rr(c, x - 200, y - 240, 24, 70, 8); c.fill();
  c.fillStyle = '#e2543e'; c.beginPath(); c.arc(x - 188, y - 216, 8, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#37a043'; c.beginPath(); c.ellipse(x - 188, y - 196, 6, 10, 0.5, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#5a3a24'; c.fillRect(x - 178, y - 134, 13, 76); c.fillRect(x - 52, y - 134, 13, 70);
  rr(c, x - 196, y - 62, 150, 15, 6); c.fillStyle = '#8a6238'; c.fill(); outline(c, 2.5); // footrest
  // canopy hood with scalloped edge + painted flowers
  c.beginPath(); c.moveTo(x - 222, y - 168);
  c.quadraticCurveTo(x - 236, y - 316, x - 104, y - 330);
  c.quadraticCurveTo(x + 6, y - 336, x + 22, y - 238);
  c.lineTo(x - 30, y - 224); c.quadraticCurveTo(x - 44, y - 292, x - 116, y - 292);
  c.quadraticCurveTo(x - 188, y - 288, x - 186, y - 168); c.closePath();
  c.fillStyle = LG(c, x - 230, y - 336, x + 20, y - 170, [pick(N, '#f2c94c', '#8a7434'), pick(N, '#e0a83a', '#6e5a2c')]); c.fill(); outline(c, 3.5);
  c.strokeStyle = 'rgba(146,96,20,.6)'; c.lineWidth = 3;
  [-0.7, -0.35, 0, 0.35].forEach((p) => { c.beginPath(); c.moveTo(x - 104 + p * 60, y - 328); c.quadraticCurveTo(x - 150 + p * 130, y - 262, x - 196 + (p + 0.7) * 120, y - 176); c.stroke(); });
  [['#d23b3f', -168, -286], ['#2a7bd0', -104, -306], ['#37a043', -44, -282], ['#e87aa8', -140, -238]].forEach(([col, dx, dy]) => {
    c.fillStyle = col;
    for (let i = 0; i < 5; i += 1) { const a = i / 5 * Math.PI * 2; c.beginPath(); c.arc(x + dx + Math.cos(a) * 10, y + dy + Math.sin(a) * 10, 8, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(x + dx, y + dy, 6, 0, Math.PI * 2); c.fill();
  });
  c.fillStyle = '#d23b3f';
  for (let i = 0; i < 8; i += 1) { c.beginPath(); c.arc(x - 214 + i * 31, y - 166 + Math.sin(i * 1.2) * 4, 13, 0, Math.PI); c.fill(); }
  // driver saddle, handlebar, bell, lamp
  c.strokeStyle = '#2b2f36'; c.lineWidth = 8;
  c.beginPath(); c.moveTo(x + 52, y - 118); c.lineTo(x + 58, y - 176); c.stroke();
  c.fillStyle = '#5a3a24'; c.beginPath(); c.ellipse(x + 58, y - 182, 30, 11, 0, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
  c.strokeStyle = '#2b2f36'; c.lineWidth = 8;
  c.beginPath(); c.moveTo(x + 118, y - 54); c.quadraticCurveTo(x + 150, y - 140, x + 168, y - 196); c.stroke();
  c.lineWidth = 7; c.beginPath(); c.moveTo(x + 140, y - 202); c.quadraticCurveTo(x + 172, y - 216, x + 196, y - 198); c.stroke();
  c.fillStyle = '#e3bc55'; c.beginPath(); c.arc(x + 164, y - 210, 9, 0, Math.PI * 2); c.fill(); outline(c, 2);
  if (N) { c.fillStyle = RG(c, x + 196, y - 168, 120, ['rgba(255,230,160,.65)', 'rgba(255,230,160,0)']); c.fillRect(x + 76, y - 288, 240, 240); }
  rr(c, x + 182, y - 184, 30, 34, 8); c.fillStyle = N ? '#ffe9a8' : '#e8eef2'; c.fill(); outline(c, 3);
}
function hen(c, x, y, t, flip = 1, col = '#e8e2d4') {
  softShadow(c, x, y + 3, 34, 0.2);
  const peck = Math.max(0, Math.sin(t * 2.4 + x)) ** 3 * 0.5;
  c.save(); c.translate(x, y); c.scale(flip, 1);
  c.strokeStyle = '#d98b2b'; c.lineWidth = 3.4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-6, -16); c.lineTo(-7, 0); c.moveTo(8, -16); c.lineTo(10, 0); c.stroke();
  c.fillStyle = col; c.beginPath(); c.ellipse(0, -30, 30, 21, -0.16, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
  c.fillStyle = shade(col, 0.86); c.beginPath(); c.ellipse(-4, -30, 19, 12, -0.3, 0, Math.PI * 2); c.fill(); outline(c, 2);
  c.fillStyle = shade(col, 0.92);
  c.beginPath(); c.moveTo(-26, -40); c.quadraticCurveTo(-48, -62, -42, -38); c.quadraticCurveTo(-52, -44, -44, -26); c.quadraticCurveTo(-34, -30, -24, -28); c.closePath(); c.fill(); outline(c, 2.5);
  c.save(); c.translate(22, -42); c.rotate(peck);
  c.strokeStyle = col; c.lineWidth = 11; c.beginPath(); c.moveTo(0, 0); c.lineTo(10, -14); c.stroke();
  c.fillStyle = col; c.beginPath(); c.arc(13, -17, 10.5, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
  c.fillStyle = '#d23b3f'; [[7, -27], [13, -29], [19, -26]].forEach(([dx, dy]) => { c.beginPath(); c.arc(dx, dy, 4.6, 0, Math.PI * 2); c.fill(); });
  c.fillStyle = '#f0a83a'; c.beginPath(); c.moveTo(22, -19); c.lineTo(33, -15); c.lineTo(22, -12); c.closePath(); c.fill(); outline(c, 1.8);
  c.fillStyle = INK; c.beginPath(); c.arc(16, -19, 2.2, 0, Math.PI * 2); c.fill();
  c.restore(); c.restore();
}
function catSit(c, x, y, col = '#3a3436') {
  c.fillStyle = col;
  c.beginPath(); c.ellipse(x, y - 26, 21, 27, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x, y - 62, 16, 0, Math.PI * 2); c.fill();
  [[-13, -1], [13, 1]].forEach(([dx, dir]) => { c.beginPath(); c.moveTo(x + dx - 7 * dir, y - 70); c.lineTo(x + dx, y - 90); c.lineTo(x + dx + 8 * dir, y - 68); c.closePath(); c.fill(); });
  c.strokeStyle = col; c.lineWidth = 8; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x + 18, y - 8); c.quadraticCurveTo(x + 48, y - 4, x + 44, y - 30); c.stroke();
  c.fillStyle = '#ffd34d'; [-6, 6].forEach((dx) => { c.beginPath(); c.ellipse(x + dx, y - 64, 2.6, 3.6, 0, 0, Math.PI * 2); c.fill(); });
}

// ── interiors ──
function roomRich(c, wall, floor, opts = {}) {
  c.fillStyle = LG(c, 0, 0, 0, 660, [shade(wall, 1.1), wall, shade(wall, 0.92)]);
  c.fillRect(-120, -60, WW + 240, 720);
  // subtle wallpaper motif
  c.fillStyle = 'rgba(255,255,255,.13)'; c.beginPath();
  for (let x = 30; x < WW; x += 92) for (let y = 44; y < 600; y += 92) { c.moveTo(x + ((y / 92) % 2) * 46 + 4, y); c.arc(x + ((y / 92) % 2) * 46, y, 4, 0, Math.PI * 2); }
  c.fill();
  c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(-120, -60, WW + 240, 54); // ceiling shade
  c.fillStyle = shade(wall, 0.84); c.fillRect(-120, 584, WW + 240, 62); // wainscot
  c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-120, 584, WW + 240, 5);
  c.fillStyle = 'rgba(0,0,0,.12)';
  for (let x = 60; x < WW; x += 190) c.fillRect(x, 596, 130, 38);
  // floor with perspective
  c.fillStyle = LG(c, 0, 646, 0, WH + 40, [shade(floor, 1.16), floor, shade(floor, 0.78)]);
  c.fillRect(-120, 646, WW + 240, WH - 646 + 60);
  c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(-120, 646, WW + 240, 4);
  c.strokeStyle = 'rgba(40,24,12,.28)'; c.lineWidth = 3;
  if (opts.floor === 'tile') {
    for (let i = 0; i <= 10; i += 1) { const bx = -200 + i * 200; c.beginPath(); c.moveTo(800 + (bx - 800) * 0.42, 650); c.lineTo(bx, WH + 40); c.stroke(); }
    [682, 728, 790, 868].forEach((y) => { c.beginPath(); c.moveTo(-120, y); c.lineTo(WW + 120, y); c.stroke(); });
    c.fillStyle = 'rgba(255,255,255,.1)';
    for (let i = 0; i < 6; i += 1) c.fillRect(120 + i * 260, 690 + (i % 2) * 62, 120, 34);
  } else {
    for (let i = 0; i <= 12; i += 1) { const bx = -260 + i * 176; c.beginPath(); c.moveTo(800 + (bx - 800) * 0.45, 650); c.lineTo(bx, WH + 40); c.stroke(); }
    [700, 768, 852].forEach((y) => { c.beginPath(); c.moveTo(-120, y); c.lineTo(WW + 120, y); c.stroke(); });
    speckles(c, 77, 60, -60, 670, WW + 120, 210, 'rgba(50,30,14,.14)', 4);
  }
  if (opts.rug) {
    const [rx, rw, rc] = opts.rug;
    c.beginPath(); c.moveTo(rx, 712); c.lineTo(rx + rw, 712); c.lineTo(rx + rw + 90, 896); c.lineTo(rx - 90, 896); c.closePath();
    c.fillStyle = LG(c, 0, 712, 0, 896, [shade(rc, 1.1), shade(rc, 0.82)]); c.fill(); outline(c, 3);
    c.strokeStyle = 'rgba(255,240,200,.65)'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(rx + 22, 730); c.lineTo(rx + rw - 22, 730); c.lineTo(rx + rw + 52, 878); c.lineTo(rx - 52, 878); c.closePath(); c.stroke();
    c.fillStyle = 'rgba(255,240,200,.4)';
    for (let i = 0; i < 7; i += 1) { c.save(); c.translate(rx + rw * (0.14 + i * 0.12), 806); c.rotate(Math.PI / 4); c.fillRect(-11, -11, 22, 22); c.restore(); }
  }
  // warm hanging lamp glow (helps under night/lantern overlay)
  if (opts.lamp !== false) {
    const lx = opts.lampX || 800;
    c.strokeStyle = 'rgba(60,44,30,.8)'; c.lineWidth = 4; c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx, 74); c.stroke();
    c.fillStyle = RG(c, lx, 108, 208, ['rgba(255,222,150,.34)', 'rgba(255,222,150,0)']); c.fillRect(lx - 208, -60, 416, 360);
    c.beginPath(); c.moveTo(lx - 52, 116); c.lineTo(lx + 52, 116); c.lineTo(lx + 26, 70); c.lineTo(lx - 26, 70); c.closePath();
    c.fillStyle = LG(c, lx - 52, 70, lx + 52, 116, ['#f2c94c', '#d98b2b']); c.fill(); outline(c, 3);
    c.fillStyle = '#fff0bc'; c.beginPath(); c.ellipse(lx, 118, 34, 8, 0, 0, Math.PI * 2); c.fill();
  }
}
function frameRich(c, x, y, w, h, kind = 'land') {
  c.fillStyle = 'rgba(0,0,0,.18)'; rr(c, x + 5, y + 7, w, h, 5); c.fill();
  rr(c, x, y, w, h, 5); c.fillStyle = LG(c, x, y, x + w, y + h, ['#8a6238', '#5e4026']); c.fill(); outline(c, 3);
  const ix = x + 11; const iy = y + 11; const iw = w - 22; const ih = h - 22;
  c.save(); rr(c, ix, iy, iw, ih, 3); c.clip();
  if (kind === 'land') {
    c.fillStyle = LG(c, ix, iy, ix, iy + ih, ['#a8d8f0', '#e8f5ec']); c.fillRect(ix, iy, iw, ih);
    c.fillStyle = '#ffd968'; c.beginPath(); c.arc(ix + iw * 0.78, iy + ih * 0.26, ih * 0.15, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#69b45e'; c.beginPath(); c.ellipse(ix + iw * 0.2, iy + ih * 1.02, iw * 0.55, ih * 0.42, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#43924a'; c.beginPath(); c.ellipse(ix + iw * 0.82, iy + ih * 1.05, iw * 0.5, ih * 0.5, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#c9a27a'; c.fillRect(ix + iw * 0.4, iy + ih * 0.52, iw * 0.2, ih * 0.24);
    c.fillStyle = '#a8543c'; c.beginPath(); c.moveTo(ix + iw * 0.36, iy + ih * 0.54); c.lineTo(ix + iw * 0.5, iy + ih * 0.38); c.lineTo(ix + iw * 0.64, iy + ih * 0.54); c.closePath(); c.fill();
  } else if (kind === 'portrait') {
    c.fillStyle = LG(c, ix, iy, ix, iy + ih, ['#e9dcc0', '#c9b18a']); c.fillRect(ix, iy, iw, ih);
    c.fillStyle = '#7a8a9a'; c.beginPath(); c.ellipse(ix + iw / 2, iy + ih * 1.02, iw * 0.34, ih * 0.4, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#eec39a'; c.beginPath(); c.arc(ix + iw / 2, iy + ih * 0.42, ih * 0.24, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
    c.fillStyle = '#e9e9e9'; c.beginPath(); c.arc(ix + iw / 2, iy + ih * 0.34, ih * 0.24, Math.PI * 1.05, Math.PI * 1.95); c.lineTo(ix + iw / 2, iy + ih * 0.3); c.fill();
  } else { // calligraphy-ish panel (abstract strokes, no fake text)
    c.fillStyle = '#f4ecd8'; c.fillRect(ix, iy, iw, ih);
    c.strokeStyle = '#2a5a4a'; c.lineWidth = 5; c.lineCap = 'round';
    for (let i = 0; i < 3; i += 1) { const ly = iy + ih * (0.3 + i * 0.24); c.beginPath(); c.moveTo(ix + iw * 0.16, ly); c.bezierCurveTo(ix + iw * 0.38, ly - ih * 0.14, ix + iw * 0.55, ly + ih * 0.1, ix + iw * 0.84, ly - ih * 0.05); c.stroke(); }
    c.fillStyle = '#c9a25a'; c.beginPath(); c.arc(ix + iw * 0.5, iy + ih * 0.16, 6, 0, Math.PI * 2); c.fill();
  }
  c.restore();
  c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.moveTo(ix, iy + ih); c.lineTo(ix + iw * 0.4, iy); c.lineTo(ix + iw * 0.58, iy); c.lineTo(ix + iw * 0.18, iy + ih); c.closePath(); c.fill();
}
function plantPot(c, x, y, s, N = false) {
  clayPot(c, x, y, s * 0.72, '#b5764a');
  const col = pick(N, '#43924a', '#25452f'); const col2 = pick(N, '#69b45e', '#315c3c');
  for (let i = 0; i < 9; i += 1) {
    const a = -Math.PI / 2 + (i - 4) * 0.34; const len = s * (0.85 + (i % 3) * 0.22);
    c.strokeStyle = i % 2 ? col : col2; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y - s * 0.66); c.quadraticCurveTo(x + Math.cos(a) * len * 0.6, y - s * 0.66 + Math.sin(a) * len * 0.75, x + Math.cos(a) * len, y - s * 0.66 + Math.sin(a) * len + len * 0.24); c.stroke();
  }
}
function shelfRich(c, x, y, w, seed = 3, kind = 'jars') {
  softShadow(c, x + w / 2, y + 16, w * 0.5, 0.14);
  c.fillStyle = '#6e4c2a'; c.fillRect(x + 14, y + 12, 12, 22); c.fillRect(x + w - 26, y + 12, 12, 22);
  rr(c, x, y, w, 14, 4); c.fillStyle = LG(c, x, y, x, y + 14, ['#a8763e', '#7a4f30']); c.fill(); outline(c, 2.5);
  const cols = ['#e05a4f', '#f0b43c', '#4f9ad0', '#6bbf59', '#c27bd8', '#f08a2e', '#37a0a0'];
  const r = rng(seed * 29 + 6); let px = x + 12;
  while (px < x + w - 34) {
    const bw = 24 + r() * 16; const bh = 44 + r() * 26;
    if (kind === 'books') {
      rr(c, px, y - bh, bw * 0.72, bh, 3); c.fillStyle = cols[Math.floor(r() * cols.length)]; c.fill(); outline(c, 2);
      c.fillStyle = 'rgba(255,255,255,.65)'; c.fillRect(px + 4, y - bh + 9, bw * 0.72 - 8, 5);
      px += bw * 0.72 + 5;
    } else {
      rr(c, px, y - bh, bw, bh, 6); c.fillStyle = cols[Math.floor(r() * cols.length)]; c.fill(); outline(c, 2.2);
      c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(px + 3, y - bh + 4, 6, bh - 10);
      c.fillStyle = '#5a3a24'; rr(c, px + bw * 0.18, y - bh - 8, bw * 0.64, 10, 3); c.fill();
      c.fillStyle = 'rgba(255,255,255,.75)'; rr(c, px + 5, y - bh * 0.62, bw - 10, bh * 0.3, 3); c.fill();
      px += bw + 9;
    }
  }
}

// ── scene painters ──
function ceilingFan(c, x, y, t) {
  c.strokeStyle = 'rgba(60,44,30,.85)'; c.lineWidth = 6; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, y); c.stroke();
  for (let k = 0; k < 3; k += 1) {
    c.save(); c.translate(x, y + 8); c.scale(1, 0.34); c.rotate(t * 6.5 + k * Math.PI * 2 / 3);
    c.fillStyle = 'rgba(122,90,64,.34)'; c.beginPath(); c.ellipse(118, 0, 112, 30, 0, 0, Math.PI * 2); c.fill();
    c.rotate(0.5); c.fillStyle = 'rgba(122,90,64,.2)'; c.beginPath(); c.ellipse(118, 0, 112, 30, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  c.fillStyle = '#5e4632'; c.beginPath(); c.arc(x, y + 8, 21, 0, Math.PI * 2); c.fill(); outline(c, 3);
  c.fillStyle = '#e3bc55'; c.beginPath(); c.arc(x, y + 8, 7, 0, Math.PI * 2); c.fill();
}
function wallClock(c, x, y, r, t) {
  softShadow(c, x + 4, y + r + 8, r * 0.8, 0.16);
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = LG(c, x - r, y - r, x + r, y + r, ['#fdfaf2', '#e6dcc4']); c.fill(); outline(c, 4);
  c.fillStyle = '#4a3a2c';
  for (let i = 0; i < 12; i += 1) { const a = i / 12 * Math.PI * 2; c.beginPath(); c.arc(x + Math.sin(a) * r * 0.82, y - Math.cos(a) * r * 0.82, i % 3 ? 2.6 : 4.2, 0, Math.PI * 2); c.fill(); }
  c.strokeStyle = INK; c.lineCap = 'round';
  c.lineWidth = 6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + r * 0.42, y - r * 0.3); c.stroke();
  c.lineWidth = 4.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x - r * 0.2, y - r * 0.66); c.stroke();
  const sa = (t % 60) / 60 * Math.PI * 2;
  c.strokeStyle = '#d23b3f'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(sa) * r * 0.74, y - Math.cos(sa) * r * 0.74); c.stroke();
  c.fillStyle = INK; c.beginPath(); c.arc(x, y, 5, 0, Math.PI * 2); c.fill();
}
function sofa(c, x, y, w, col) {
  softShadow(c, x + w / 2, y + 196, w * 0.56, 0.24);
  rr(c, x, y, w, 128, 26); c.fillStyle = LG(c, x, y, x, y + 128, [shade(col, 1.14), col]); c.fill(); outline(c, 3.5);
  const n = 3;
  for (let i = 0; i < n; i += 1) {
    const cx = x + 34 + i * (w - 68) / n;
    rr(c, cx + 6, y + 18, (w - 68) / n - 12, 92, 18); c.fillStyle = shade(col, 1.07); c.fill(); outline(c, 2.5);
    rr(c, cx + 2, y + 112, (w - 68) / n - 4, 52, 14); c.fillStyle = shade(col, 0.94); c.fill(); outline(c, 2.5);
  }
  [x - 8, x + w - 52].forEach((ax) => { rr(c, ax, y + 52, 60, 118, 22); c.fillStyle = LG(c, ax, y + 52, ax + 60, y + 52, [shade(col, 1.1), shade(col, 0.84)]); c.fill(); outline(c, 3.5); });
  rr(c, x + 66, y + 74, 62, 62, 14); c.fillStyle = '#f0b43c'; c.fill(); outline(c, 2.5);
  rr(c, x + w - 140, y + 74, 62, 62, 14); c.fillStyle = '#e87aa8'; c.fill(); outline(c, 2.5);
  c.fillStyle = '#4a3424'; c.fillRect(x + 26, y + 168, 16, 26); c.fillRect(x + w - 42, y + 168, 16, 26);
}
function sceneLiving(c, N, t) {
  midL(c, () => {
    roomRich(c, '#cfe0cf', '#9a5a44', { rug: [430, 740, '#a8483c'], lampX: 1210 });
    winRich(c, 1046, 196, 250, 216, false, { curtain: 'rgba(63,122,92,.88)', plant: true });
    doorRich(c, 1406, 296, 148, 352, '#7a4a2e');
    frameRich(c, 618, 150, 196, 142, 'land'); frameRich(c, 848, 168, 128, 160, 'portrait');
    wallClock(c, 470, 196, 52, t);
    // TV on cabinet (animated screen)
    rr(c, 118, 452, 330, 196, 8); c.fillStyle = LG(c, 118, 452, 448, 452, ['#8a6238', '#6e4c2a']); c.fill(); outline(c, 3.5);
    c.strokeStyle = 'rgba(50,32,16,.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(283, 458); c.lineTo(283, 642); c.stroke();
    c.fillStyle = '#e3bc55'; [268, 298].forEach((dx) => { c.beginPath(); c.arc(dx, 550, 5.5, 0, Math.PI * 2); c.fill(); });
    rr(c, 138, 268, 292, 188, 12); c.fillStyle = '#23272e'; c.fill(); outline(c, 4);
    c.save(); rr(c, 152, 282, 264, 160, 7); c.clip();
    c.fillStyle = LG(c, 152, 282, 152, 442, ['#7cc0e8', '#cfeaf8']); c.fillRect(152, 282, 264, 160);
    c.fillStyle = '#69b45e'; c.beginPath(); c.ellipse(210, 452, 150, 52, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#43924a'; c.beginPath(); c.ellipse(370, 456, 140, 62, 0, Math.PI, 0); c.fill();
    const bx = 190 + ((t * 26) % 210);
    c.fillStyle = '#d23b3f'; rr(c, bx, 386, 62, 26, 7); c.fill(); c.fillStyle = '#2b2f36';
    [bx + 14, bx + 48].forEach((wx) => { c.beginPath(); c.arc(wx, 414, 8, 0, Math.PI * 2); c.fill(); });
    c.fillStyle = '#ffd968'; c.beginPath(); c.arc(378, 316, 19, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(20,24,34,.85)'; c.fillRect(152, 412, 264, 30);
    c.fillStyle = '#ffffff'; c.font = '700 19px "Hind Siliguri", sans-serif';
    c.fillText('আজকের খবর • গ্রামের মেলা শুরু', 162 - ((t * 34) % 90), 434);
    c.fillStyle = `rgba(255,255,255,${0.05 + 0.04 * Math.sin(t * 13)})`; c.fillRect(152, 282, 264, 160);
    c.restore();
    shelfRich(c, 520, 392, 300, 5, 'books');
    sofa(c, 560, 462, 560, '#3f7a6a');
    plantPot(c, 1010, 660, 92);
    ceilingFan(c, 800, 66, t);
  });
  foreL(c, () => { plantPot(c, 66, 916, 150); c.fillStyle = 'rgba(30,40,34,.16)'; c.fillRect(-90, 0, 46, WH); c.fillRect(WW + 44, 0, 46, WH); });
}
function sceneBedroom(c, N, t) {
  midL(c, () => {
    roomRich(c, '#ddd0e6', '#8d5a3c', { rug: [520, 620, '#6d4a7a'], lampX: 330 });
    winRich(c, 1160, 190, 246, 220, false, { curtain: 'rgba(109,74,122,.88)', plant: true });
    frameRich(c, 430, 156, 180, 132, 'land');
    // wardrobe
    rr(c, 92, 238, 216, 412, 8); c.fillStyle = LG(c, 92, 238, 308, 238, ['#9a6a42', '#77502e']); c.fill(); outline(c, 4);
    c.strokeStyle = 'rgba(50,32,16,.55)'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(200, 244); c.lineTo(200, 644); c.stroke();
    [128, 224].forEach((dx) => { rr(c, dx, 276, 52, 150, 6); c.stroke(); rr(c, dx, 452, 52, 150, 6); c.stroke(); });
    c.fillStyle = '#e3bc55'; [186, 214].forEach((dx) => { c.beginPath(); c.arc(dx, 452, 6, 0, Math.PI * 2); c.fill(); });
    // bed with quilt + mosquito net drape
    softShadow(c, 800, 662, 400, 0.24);
    rr(c, 420, 386, 56, 268, 12); c.fillStyle = LG(c, 420, 386, 476, 386, ['#8a5a36', '#6b4226']); c.fill(); outline(c, 3.5);
    rr(c, 1140, 470, 48, 184, 10); c.fillStyle = '#7a4f30'; c.fill(); outline(c, 3.5);
    rr(c, 460, 520, 700, 96, 14); c.fillStyle = LG(c, 460, 520, 460, 616, ['#c8433f', '#9e2f2c']); c.fill(); outline(c, 3.5);
    c.save(); rr(c, 460, 520, 700, 96, 14); c.clip();
    c.fillStyle = 'rgba(242,210,122,.8)';
    for (let i = 0; i < 12; i += 1) for (let k = 0; k < 2; k += 1) { c.save(); c.translate(506 + i * 58, 548 + k * 44); c.rotate(Math.PI / 4); c.fillRect(-9, -9, 18, 18); c.restore(); }
    c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(460, 520, 700, 22);
    c.restore();
    rr(c, 452, 596, 716, 58, 8); c.fillStyle = '#6b4226'; c.fill(); outline(c, 3);
    rr(c, 486, 462, 168, 66, 24); c.fillStyle = '#fbf7ec'; c.fill(); outline(c, 3);
    rr(c, 676, 462, 168, 66, 24); c.fillStyle = '#f3e9f5'; c.fill(); outline(c, 3);
    c.fillStyle = 'rgba(255,255,255,.34)';
    c.beginPath(); c.moveTo(448, 392); c.quadraticCurveTo(800, 300 + Math.sin(t * 0.9) * 5, 1168, 478);
    c.lineTo(1168, 560); c.quadraticCurveTo(800, 420, 448, 500); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2.4;
    for (let i = 0; i < 7; i += 1) { c.beginPath(); c.moveTo(500 + i * 104, 396 + Math.sin(i) * 8); c.quadraticCurveTo(520 + i * 104, 470, 510 + i * 104, 528); c.stroke(); }
    // side table + lamp + alarm clock
    rr(c, 1246, 540, 128, 112, 8); c.fillStyle = '#7a4f30'; c.fill(); outline(c, 3.5);
    c.fillStyle = RG(c, 1310, 452, 170, ['rgba(255,222,150,.5)', 'rgba(255,222,150,0)']); c.fillRect(1140, 282, 340, 340);
    c.strokeStyle = '#4a3424'; c.lineWidth = 6; c.beginPath(); c.moveTo(1310, 540); c.lineTo(1310, 478); c.stroke();
    c.beginPath(); c.moveTo(1266, 486); c.lineTo(1354, 486); c.lineTo(1332, 428); c.lineTo(1288, 428); c.closePath();
    c.fillStyle = LG(c, 1266, 428, 1354, 486, ['#f7c489', '#e08a4a']); c.fill(); outline(c, 3);
    wallClock(c, 1086, 238, 46, t);
    plantPot(c, 1468, 664, 84);
  });
  foreL(c, () => { c.fillStyle = 'rgba(46,32,58,.15)'; c.fillRect(-90, 0, 46, WH); c.fillRect(WW + 44, 0, 46, WH); });
}
function sceneKitchen(c, N, t) {
  midL(c, () => {
    roomRich(c, '#e6d3a8', '#9a6b43', { floor: 'tile', lampX: 800 });
    winRich(c, 1286, 186, 212, 196, false, { curtain: 'rgba(190,110,60,.85)' });
    shelfRich(c, 130, 300, 460, 8, 'jars'); shelfRich(c, 130, 452, 460, 13, 'jars');
    // hanging utensils
    c.strokeStyle = '#6e5638'; c.lineWidth = 6; c.beginPath(); c.moveTo(660, 252); c.lineTo(1010, 252); c.stroke();
    [[700, 'pan'], [790, 'ladle'], [880, 'pan'], [960, 'knife']].forEach(([ux, kind]) => {
      c.strokeStyle = '#4a4a4a'; c.lineWidth = 4; c.beginPath(); c.moveTo(ux, 252); c.lineTo(ux, 292); c.stroke();
      if (kind === 'pan') { c.fillStyle = '#3c4046'; c.beginPath(); c.arc(ux, 330, 38, 0, Math.PI * 2); c.fill(); outline(c, 3); c.fillStyle = '#565c64'; c.beginPath(); c.arc(ux - 8, 322, 24, 0, Math.PI * 2); c.fill(); }
      else if (kind === 'ladle') { c.strokeStyle = '#8a929a'; c.lineWidth = 6; c.beginPath(); c.moveTo(ux, 292); c.lineTo(ux, 356); c.stroke(); c.fillStyle = '#aeb6be'; c.beginPath(); c.ellipse(ux, 368, 19, 13, 0, 0, Math.PI * 2); c.fill(); outline(c, 2.5); }
      else { c.fillStyle = '#c8ccd2'; c.beginPath(); c.moveTo(ux - 8, 292); c.lineTo(ux + 10, 292); c.lineTo(ux + 4, 356); c.lineTo(ux - 8, 340); c.closePath(); c.fill(); outline(c, 2.5); c.fillStyle = '#5a3a24'; rr(c, ux - 7, 356, 15, 34, 5); c.fill(); }
    });
    // tiled backsplash + counter + stove
    c.fillStyle = '#cfe0d8'; c.fillRect(640, 420, 860, 132);
    c.strokeStyle = 'rgba(90,130,120,.4)'; c.lineWidth = 2.4;
    for (let x = 640; x <= 1500; x += 62) { c.beginPath(); c.moveTo(x, 420); c.lineTo(x, 552); c.stroke(); }
    for (let y = 420; y <= 552; y += 44) { c.beginPath(); c.moveTo(640, y); c.lineTo(1500, y); c.stroke(); }
    rr(c, 620, 546, 900, 26, 7); c.fillStyle = LG(c, 620, 546, 620, 572, ['#b8a894', '#8a7a64']); c.fill(); outline(c, 3.5);
    c.fillStyle = LG(c, 640, 572, 640, 660, ['#a8763e', '#7a4f30']); c.fillRect(640, 572, 860, 82); outline(c, 3);
    c.strokeStyle = 'rgba(50,32,16,.5)'; c.lineWidth = 3;
    [860, 1080, 1300].forEach((dx) => { c.beginPath(); c.moveTo(dx, 578); c.lineTo(dx, 648); c.stroke(); });
    // clay stove with flame + pots + steam
    [880, 1120].forEach((sx, i) => {
      c.fillStyle = '#a65a35'; c.beginPath(); c.moveTo(sx - 86, 546); c.quadraticCurveTo(sx - 78, 468, sx - 40, 462); c.lineTo(sx + 40, 462); c.quadraticCurveTo(sx + 78, 468, sx + 86, 546); c.closePath(); c.fill(); outline(c, 3.5);
      c.fillStyle = '#2a1d14'; c.beginPath(); c.ellipse(sx, 520, 34, 24, 0, 0, Math.PI * 2); c.fill();
      const fl = 1 + Math.sin(t * 11 + i * 2.4) * 0.16;
      c.fillStyle = '#f08a2e'; c.beginPath(); c.moveTo(sx - 20, 528); c.quadraticCurveTo(sx, 478 - 18 * fl, sx + 20, 528); c.quadraticCurveTo(sx, 512, sx - 20, 528); c.fill();
      c.fillStyle = '#ffd34d'; c.beginPath(); c.moveTo(sx - 10, 528); c.quadraticCurveTo(sx, 498 - 12 * fl, sx + 10, 528); c.fill();
      c.beginPath(); c.ellipse(sx, 452, 72, 27, 0, 0, Math.PI * 2);
      c.fillStyle = LG(c, sx - 72, 425, sx + 72, 479, ['#7a7f88', '#4c5058']); c.fill(); outline(c, 3.5);
      c.beginPath(); c.ellipse(sx, 440, 56, 17, 0, 0, Math.PI * 2); c.fillStyle = i ? '#d98b2b' : '#e8e2d4'; c.fill(); outline(c, 2.5);
      steam(c, sx, 428, t + i * 1.7, 1.15);
    });
    basket(c, 724, 548, 118, '#e2543e', 4);
    clayPot(c, 1370, 548, 84); clayPot(c, 1468, 548, 62, '#8a6234');
    clayPot(c, 240, 662, 118); basket(c, 420, 664, 140, '#6bbf59', 9); sack(c, 566, 664, 96);
  });
  foreL(c, () => { c.fillStyle = 'rgba(70,48,24,.14)'; c.fillRect(-90, 0, 46, WH); c.fillRect(WW + 44, 0, 46, WH); });
}
function sceneDining(c, N, t) {
  midL(c, () => {
    roomRich(c, '#e9d6b9', '#7d553b', { rug: [400, 800, '#7a4a3a'], lampX: 800 });
    winRich(c, 130, 196, 238, 214, false, { curtain: 'rgba(168,84,60,.88)', plant: true });
    frameRich(c, 500, 150, 210, 150, 'land'); wallClock(c, 1110, 220, 54, t);
    doorRich(c, 1330, 292, 156, 356, '#6b4a2a');
    // sideboard with jars + fruit bowl
    rr(c, 430, 452, 300, 196, 8); c.fillStyle = LG(c, 430, 452, 730, 452, ['#9a6a42', '#77502e']); c.fill(); outline(c, 3.5);
    c.strokeStyle = 'rgba(50,32,16,.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(580, 458); c.lineTo(580, 642); c.stroke();
    shelfRich(c, 452, 448, 256, 21, 'jars');
    // table with cloth, plates, food, steam
    softShadow(c, 820, 676, 430, 0.26);
    c.fillStyle = '#5e4026'; c.fillRect(478, 586, 22, 88); c.fillRect(1140, 586, 22, 88);
    c.beginPath(); c.moveTo(430, 528); c.lineTo(1210, 528); c.lineTo(1168, 640); c.quadraticCurveTo(820, 664, 472, 640); c.closePath();
    c.fillStyle = LG(c, 430, 528, 430, 650, ['#c8433f', '#9e2f2c']); c.fill(); outline(c, 3.5);
    c.fillStyle = 'rgba(255,240,200,.5)';
    for (let i = 0; i < 10; i += 1) c.fillRect(478 + i * 72, 560 + (i % 2) * 26, 30, 9);
    c.beginPath(); c.ellipse(820, 528, 392, 34, 0, 0, Math.PI * 2);
    c.fillStyle = LG(c, 428, 494, 1212, 562, ['#e8e2d4', '#cfc4ae']); c.fill(); outline(c, 3.5);
    [[590, '#f2e3c8'], [820, '#d98b2b'], [1050, '#f2e3c8']].forEach(([px, food], i) => {
      c.beginPath(); c.ellipse(px, 522, 76, 21, 0, 0, Math.PI * 2); c.fillStyle = '#fbf7ec'; c.fill(); outline(c, 3);
      c.beginPath(); c.ellipse(px, 518, 54, 15, 0, 0, Math.PI * 2); c.fillStyle = food; c.fill(); outline(c, 2);
      if (i === 1) { goodsPile(c, px, 514, '#e2543e', 42, 6); steam(c, px, 492, t, 0.9); }
      c.fillStyle = '#7cc0e8'; rr(c, px + 92, 492, 24, 36, 5); c.fill(); outline(c, 2.2);
    });
    // chairs at the sides
    [330, 1246].forEach((cx, i) => {
      const dir = i ? -1 : 1;
      rr(c, cx, 452, 26, 150, 9); c.fillStyle = '#7a4f30'; c.fill(); outline(c, 3);
      rr(c, cx - (dir < 0 ? 84 : -26), 566, 110, 20, 7); c.fillStyle = '#8a5a36'; c.fill(); outline(c, 3);
      c.fillStyle = '#5e4026'; c.fillRect(cx + (dir < 0 ? -76 : 76), 586, 16, 84); c.fillRect(cx + 4, 586, 16, 84);
      rr(c, cx - (dir < 0 ? 84 : -26), 548, 110, 24, 9); c.fillStyle = '#a8483c'; c.fill(); outline(c, 2.5);
    });
    plantPot(c, 1452, 664, 88);
  });
  foreL(c, () => { c.fillStyle = 'rgba(70,44,28,.14)'; c.fillRect(-90, 0, 46, WH); c.fillRect(WW + 44, 0, 46, WH); });
}
function sceneShop(c, N, t) {
  midL(c, () => {
    roomRich(c, '#ead8b5', '#8a6845', { floor: 'tile', lampX: 1150 });
    shelfRich(c, 110, 292, 620, 31, 'jars'); shelfRich(c, 110, 428, 620, 37, 'jars'); shelfRich(c, 110, 564, 620, 41, 'books');
    signRich(c, 856, 128, 520, 96, 'মুদি দোকান', '#c8323a', '#ffffff', 62);
    // hanging packet strips
    [800, 1470].forEach((hx) => {
      c.strokeStyle = 'rgba(80,56,32,.8)'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(hx, 250); c.lineTo(hx, 520); c.stroke();
      const cols = ['#e05a4f', '#f0b43c', '#4f9ad0', '#6bbf59', '#c27bd8'];
      for (let i = 0; i < 6; i += 1) {
        const sway = Math.sin(t * 1.9 + i * 0.8 + hx) * 3;
        rr(c, hx - 27 + sway, 262 + i * 44, 54, 40, 6); c.fillStyle = cols[i % cols.length]; c.fill(); outline(c, 2.2);
        c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(hx - 16 + sway, 276 + i * 44, 32, 9);
      }
    });
    // counter with candy jars, scale, sacks
    softShadow(c, 1130, 664, 340, 0.26);
    rr(c, 812, 478, 636, 26, 8); c.fillStyle = LG(c, 812, 478, 812, 504, ['#b8a894', '#8a7a64']); c.fill(); outline(c, 3.5);
    c.fillStyle = LG(c, 832, 504, 832, 652, ['#a8763e', '#7a4f30']); c.fillRect(832, 504, 596, 148); outline(c, 3.5);
    c.strokeStyle = 'rgba(50,32,16,.5)'; c.lineWidth = 3;
    [1030, 1230].forEach((dx) => { c.beginPath(); c.moveTo(dx, 510); c.lineTo(dx, 646); c.stroke(); });
    signRich(c, 1036, 548, 188, 56, 'চাল • ডাল • তেল', '#17694e', '#ffffff', 30);
    [892, 982, 1072].forEach((jx, i) => {
      rr(c, jx, 392, 72, 88, 12); c.fillStyle = 'rgba(210,235,245,.55)'; c.fill(); outline(c, 3);
      c.fillStyle = ['#e2543e', '#f0b43c', '#6bbf59'][i];
      const r = rng(i * 7 + 3); c.beginPath();
      for (let k = 0; k < 18; k += 1) { const gx = jx + 10 + r() * 52; const gy = 410 + r() * 58; c.moveTo(gx + 8, gy); c.arc(gx, gy, 8, 0, Math.PI * 2); }
      c.fill();
      c.fillStyle = '#c8323a'; rr(c, jx + 8, 378, 56, 17, 6); c.fill(); outline(c, 2.5);
    });
    // balance scale
    c.strokeStyle = '#4a4a4a'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(1300, 478); c.lineTo(1300, 372); c.stroke();
    const tilt = Math.sin(t * 1.4) * 0.045;
    c.save(); c.translate(1300, 372); c.rotate(tilt);
    c.beginPath(); c.moveTo(-96, 0); c.lineTo(96, 0); c.stroke();
    [-96, 96].forEach((dx) => {
      c.lineWidth = 2.6; c.beginPath(); c.moveTo(dx, 0); c.lineTo(dx - 30, 52); c.moveTo(dx, 0); c.lineTo(dx + 30, 52); c.stroke();
      c.fillStyle = '#c9a25a'; c.beginPath(); c.ellipse(dx, 56, 42, 12, 0, 0, Math.PI); c.fill(); outline(c, 2.5);
    });
    goodsPile(c, -96, 52, '#f0b43c', 30, 8);
    c.fillStyle = '#3c4046'; rr(c, 78, 22, 36, 30, 5); c.fill(); outline(c, 2.5);
    c.restore();
    sack(c, 884, 664, 104); sack(c, 1004, 664, 84, '#b8a67e'); crate(c, 1330, 580, 96);
    basket(c, 120, 668, 132, '#f08a2e', 12);
  });
  foreL(c, () => { crate(c, -26, 806, 120); sack(c, 1546, 918, 130, '#b8a67e'); });
}
function sceneSchool(c, N, t) {
  midL(c, () => {
    roomRich(c, '#d7e4c7', '#a7a39a', { floor: 'tile', lampX: 800 });
    winRich(c, 96, 210, 216, 204, false, { curtain: 'rgba(63,122,92,.85)' });
    // alphabet strip
    rr(c, 392, 92, 816, 58, 10); c.fillStyle = '#fbf7ec'; c.fill(); outline(c, 3.5);
    c.font = '800 38px "Hind Siliguri", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    'অ আ ই ঈ উ ঊ ঋ এ ঐ ও ঔ'.split(' ').forEach((ch, i) => {
      c.fillStyle = ['#c8323a', '#17694e', '#2a5a9a', '#c96a1e'][i % 4];
      c.fillText(ch, 448 + i * 72, 123);
    });
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    // blackboard
    softShadow(c, 800, 512, 470, 0.2);
    rr(c, 368, 176, 864, 322, 10); c.fillStyle = LG(c, 368, 176, 368, 498, ['#8a6238', '#6e4c2a']); c.fill(); outline(c, 4);
    rr(c, 386, 194, 828, 286, 6); c.fillStyle = LG(c, 386, 194, 386, 480, ['#35594a', '#27463a']); c.fill();
    speckles(c, 55, 90, 396, 204, 808, 266, 'rgba(255,255,255,.06)', 5);
    c.fillStyle = 'rgba(255,255,255,.92)'; c.font = '700 52px "Hind Siliguri", sans-serif';
    c.fillText('অ আ ক খ গ ঘ', 440, 272);
    c.font = '700 46px "Hind Siliguri", sans-serif';
    c.fillText('১ + ১ = ২', 440, 348); c.fillText('৫ − ২ = ৩', 440, 420);
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.arc(1010, 300, 52, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(1010, 300, 52, 20, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(958, 300); c.lineTo(1062, 300); c.stroke();
    c.beginPath(); c.moveTo(880, 430); c.lineTo(940, 352); c.lineTo(1000, 430); c.closePath(); c.stroke();
    c.font = '700 34px "Hind Siliguri", sans-serif'; c.fillText('ত্রিভুজ', 1064, 430);
    rr(c, 368, 498, 864, 16, 5); c.fillStyle = '#8a6238'; c.fill(); outline(c, 3);
    c.fillStyle = '#ffffff'; rr(c, 470, 488, 34, 9, 4); c.fill(); rr(c, 1030, 488, 34, 9, 4); c.fill();
    // wall chart + flag + clock
    rr(c, 1300, 196, 196, 252, 8); c.fillStyle = '#fbf7ec'; c.fill(); outline(c, 3.5);
    c.fillStyle = '#17694e'; c.fillRect(1300, 196, 196, 46);
    c.fillStyle = '#ffffff'; c.font = '800 30px "Hind Siliguri", sans-serif'; c.textAlign = 'center';
    c.fillText('সংখ্যা', 1398, 230); c.textAlign = 'left';
    c.font = '800 40px "Hind Siliguri", sans-serif';
    ['১ ২ ৩', '৪ ৫ ৬', '৭ ৮ ৯'].forEach((row, i) => { c.fillStyle = ['#c8323a', '#2a5a9a', '#17694e'][i]; c.fillText(row, 1332, 306 + i * 56); });
    flagWave(c, 1310, 486, t, '#1f8a4c', 62);
    wallClock(c, 220, 510, 44, t);
    // teacher desk + globe + books
    rr(c, 1170, 566, 300, 22, 7); c.fillStyle = '#8a5a36'; c.fill(); outline(c, 3.5);
    c.fillStyle = '#6e4c2a'; c.fillRect(1192, 588, 18, 72); c.fillRect(1430, 588, 18, 72);
    c.save(); c.translate(1266, 492); c.rotate(0.32);
    c.beginPath(); c.arc(0, 0, 52, 0, Math.PI * 2); c.fillStyle = LG(c, -52, -52, 52, 52, ['#8ec9ef', '#4f9ad0']); c.fill(); outline(c, 3.5);
    c.fillStyle = '#69b45e';
    c.beginPath(); c.ellipse(-18, -14, 24, 15, 0.5, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(20, 18, 19, 12, -0.4, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(24, -26, 13, 9, 0.2, 0, Math.PI * 2); c.fill();
    c.restore();
    c.strokeStyle = '#5a3a24'; c.lineWidth = 6; c.beginPath(); c.moveTo(1266, 544); c.lineTo(1266, 566); c.stroke();
    [0, 1, 2].forEach((i) => { rr(c, 1360 + i * 7, 540 - i * 17, 88, 16, 4); c.fillStyle = ['#c8323a', '#2a5a9a', '#f0b43c'][i]; c.fill(); outline(c, 2.5); });
    plantPot(c, 150, 664, 80);
  });
  foreL(c, () => {
    // low student benches at the corners (below character knees, out of subtitle centre)
    [[-30, 800], [1330, 800]].forEach(([bx, by]) => {
      rr(c, bx, by, 300, 22, 7); c.fillStyle = '#8a5a36'; c.fill(); outline(c, 3.5);
      c.fillStyle = '#6e4c2a'; c.fillRect(bx + 22, by + 22, 17, 74); c.fillRect(bx + 261, by + 22, 17, 74);
      rr(c, bx + 52, by - 20, 74, 19, 4); c.fillStyle = '#2a5a9a'; c.fill(); outline(c, 2.5);
      c.fillStyle = '#f0b43c'; rr(c, bx + 168, by - 13, 52, 12, 4); c.fill(); outline(c, 2.2);
    });
  });
}
function sceneHospital(c, N, t) {
  midL(c, () => {
    roomRich(c, '#dbe8ee', '#c9cfd3', { floor: 'tile', lampX: 800 });
    winRich(c, 1246, 190, 246, 216, false, { curtain: 'rgba(90,150,180,.85)' });
    // cross sign + chart
    rr(c, 150, 170, 150, 150, 16); c.fillStyle = '#fbf7ec'; c.fill(); outline(c, 4);
    c.fillStyle = '#d23b3f'; c.fillRect(202, 196, 46, 98); c.fillRect(176, 222, 98, 46);
    rr(c, 348, 190, 170, 220, 8); c.fillStyle = '#fbf7ec'; c.fill(); outline(c, 3.5);
    c.fillStyle = '#2a7a9a'; c.fillRect(348, 190, 170, 42);
    c.strokeStyle = 'rgba(90,130,150,.55)'; c.lineWidth = 3;
    for (let i = 0; i < 5; i += 1) { c.beginPath(); c.moveTo(368, 262 + i * 28); c.lineTo(498 - (i % 2) * 44, 262 + i * 28); c.stroke(); }
    // curtain partition
    c.strokeStyle = '#8a929a'; c.lineWidth = 6; c.beginPath(); c.moveTo(120, 392); c.lineTo(560, 392); c.stroke();
    c.fillStyle = 'rgba(127,184,201,.82)';
    c.beginPath(); c.moveTo(140, 396);
    for (let i = 0; i <= 8; i += 1) c.quadraticCurveTo(140 + i * 52 + 26, 396 + (i % 2 ? 16 : -2), 140 + (i + 1) * 52, 396);
    c.lineTo(556, 640); c.quadraticCurveTo(348, 664, 140, 640); c.closePath(); c.fill(); outline(c, 3);
    c.strokeStyle = 'rgba(70,120,140,.5)'; c.lineWidth = 3.4;
    for (let i = 1; i < 8; i += 1) { c.beginPath(); c.moveTo(140 + i * 52, 402); c.quadraticCurveTo(146 + i * 52, 520, 140 + i * 52, 642); c.stroke(); }
    // bed
    softShadow(c, 1050, 664, 380, 0.24);
    rr(c, 700, 452, 42, 204, 10); c.fillStyle = '#8a929a'; c.fill(); outline(c, 3.5);
    rr(c, 1360, 500, 38, 156, 10); c.fillStyle = '#8a929a'; c.fill(); outline(c, 3.5);
    rr(c, 730, 540, 640, 58, 12); c.fillStyle = LG(c, 730, 540, 730, 598, ['#f4f8fa', '#cfdde6']); c.fill(); outline(c, 3.5);
    rr(c, 730, 574, 640, 62, 10); c.fillStyle = LG(c, 730, 574, 730, 636, ['#7fb8c9', '#5a96ac']); c.fill(); outline(c, 3.5);
    rr(c, 752, 500, 156, 52, 20); c.fillStyle = '#ffffff'; c.fill(); outline(c, 3);
    c.fillStyle = '#6e7a84'; c.fillRect(772, 636, 16, 26); c.fillRect(1312, 636, 16, 26);
    [780, 1320].forEach((wx) => { c.fillStyle = '#3c4046'; c.beginPath(); c.arc(wx, 668, 13, 0, Math.PI * 2); c.fill(); });
    // IV stand with falling drop
    c.strokeStyle = '#6e7a84'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(660, 660); c.lineTo(660, 300); c.lineTo(716, 300); c.stroke();
    c.lineWidth = 5; c.beginPath(); c.moveTo(618, 660); c.lineTo(702, 660); c.stroke();
    rr(c, 694, 306, 46, 76, 12); c.fillStyle = 'rgba(200,230,245,.8)'; c.fill(); outline(c, 3);
    c.fillStyle = 'rgba(110,180,220,.75)'; rr(c, 698, 336, 38, 42, 8); c.fill();
    c.strokeStyle = 'rgba(110,160,190,.8)'; c.lineWidth = 3.4;
    c.beginPath(); c.moveTo(717, 382); c.quadraticCurveTo(717, 470, 800, 540); c.stroke();
    const dropY = 392 + ((t * 46) % 74);
    c.fillStyle = '#6eb4dc'; c.beginPath(); c.ellipse(717, dropY, 4.4, 7, 0, 0, Math.PI * 2); c.fill();
    // monitor with heartbeat trace
    rr(c, 940, 300, 196, 142, 12); c.fillStyle = '#23272e'; c.fill(); outline(c, 4);
    c.save(); rr(c, 954, 314, 168, 100, 7); c.clip();
    c.fillStyle = '#0e1c22'; c.fillRect(954, 314, 168, 100);
    c.strokeStyle = 'rgba(60,200,160,.25)'; c.lineWidth = 2;
    for (let x = 954; x < 1122; x += 21) { c.beginPath(); c.moveTo(x, 314); c.lineTo(x, 414); c.stroke(); }
    c.strokeStyle = '#3ce8a0'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath();
    for (let x = 0; x <= 168; x += 4) {
      const ph = ((x / 168) * 2 + t * 0.9) % 1;
      const y = 366 - (ph > 0.42 && ph < 0.5 ? Math.sin((ph - 0.42) / 0.08 * Math.PI) * 40 : ph > 0.52 && ph < 0.6 ? -Math.sin((ph - 0.52) / 0.08 * Math.PI) * 16 : Math.sin(ph * 22) * 3);
      if (x === 0) c.moveTo(954 + x, y); else c.lineTo(954 + x, y);
    }
    c.stroke(); c.restore();
    c.strokeStyle = '#6e7a84'; c.lineWidth = 8; c.beginPath(); c.moveTo(1038, 442); c.lineTo(1038, 540); c.stroke();
    plantPot(c, 1480, 664, 80);
  });
  foreL(c, () => { c.fillStyle = 'rgba(60,90,110,.13)'; c.fillRect(-90, 0, 46, WH); c.fillRect(WW + 44, 0, 46, WH); });
}
function sceneOffice(c, N, t) {
  midL(c, () => {
    roomRich(c, '#e3e6ea', '#8a8f96', { floor: 'tile', rug: [520, 640, '#4a5a72'], lampX: 1180 });
    // window with blinds + city view
    rr(c, 110, 168, 430, 300, 8); c.fillStyle = '#5a4636'; c.fill(); outline(c, 4);
    c.save(); rr(c, 124, 182, 402, 272, 5); c.clip();
    c.fillStyle = LG(c, 124, 182, 124, 454, ['#8ec9ef', '#dff0f7']); c.fillRect(124, 182, 402, 272);
    farSkyline(c, 454, false, 19);
    c.fillStyle = 'rgba(244,240,230,.92)';
    for (let i = 0; i < 7; i += 1) c.fillRect(124, 182 + i * 30, 402, 15);
    c.strokeStyle = 'rgba(120,110,96,.6)'; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(170, 182); c.lineTo(170, 454); c.moveTo(480, 182); c.lineTo(480, 454); c.stroke();
    c.restore();
    // whiteboard with chart
    rr(c, 660, 176, 430, 268, 10); c.fillStyle = '#fbfcfe'; c.fill(); outline(c, 4);
    c.fillStyle = '#2a5a9a'; c.font = '800 34px "Hind Siliguri", sans-serif';
    c.fillText('মাসিক হিসাব', 692, 228);
    c.strokeStyle = '#b8c4ce'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(700, 410); c.lineTo(1050, 410); c.moveTo(700, 410); c.lineTo(700, 258); c.stroke();
    [70, 110, 88, 142].forEach((bh, i) => {
      const grow = 0.86 + 0.14 * Math.sin(t * 1.2 + i);
      rr(c, 726 + i * 82, 410 - bh * grow, 52, bh * grow, 5);
      c.fillStyle = ['#4f9ad0', '#37a043', '#f0b43c', '#e05a4f'][i]; c.fill(); outline(c, 2.5);
    });
    wallClock(c, 1210, 228, 52, t);
    // file cabinet + shelf
    rr(c, 1320, 360, 190, 292, 8); c.fillStyle = LG(c, 1320, 360, 1510, 360, ['#aeb6be', '#848c96']); c.fill(); outline(c, 4);
    [0, 1, 2].forEach((i) => {
      rr(c, 1340, 382 + i * 90, 150, 72, 6); c.fillStyle = 'rgba(255,255,255,.22)'; c.fill(); outline(c, 2.5);
      c.fillStyle = '#4c5058'; rr(c, 1386, 410 + i * 90, 58, 11, 5); c.fill();
      c.fillStyle = '#fbf7ec'; rr(c, 1400, 390 + i * 90, 30, 15, 3); c.fill();
    });
    shelfRich(c, 660, 512, 360, 47, 'books');
    // desk + monitor (animated chart) + chair
    softShadow(c, 980, 668, 360, 0.26);
    rr(c, 700, 556, 560, 26, 8); c.fillStyle = LG(c, 700, 556, 700, 582, ['#7a5a42', '#5a4030']); c.fill(); outline(c, 3.5);
    c.fillStyle = '#4c3626'; c.fillRect(726, 582, 20, 74); c.fillRect(1214, 582, 20, 74);
    rr(c, 880, 384, 252, 158, 12); c.fillStyle = '#23272e'; c.fill(); outline(c, 4);
    c.save(); rr(c, 894, 398, 224, 130, 7); c.clip();
    c.fillStyle = LG(c, 894, 398, 894, 528, ['#2a4a72', '#1c3450']); c.fillRect(894, 398, 224, 130);
    c.strokeStyle = '#3ce8a0'; c.lineWidth = 4.4; c.lineJoin = 'round'; c.beginPath();
    for (let x = 0; x <= 200; x += 8) {
      const y = 492 - x * 0.32 - Math.sin(x * 0.09 + t * 2.2) * 13;
      if (x === 0) c.moveTo(906 + x, y); else c.lineTo(906 + x, y);
    }
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,.85)';
    [0, 1, 2].forEach((i) => c.fillRect(906, 412 + i * 17, 74 - i * 16, 8));
    c.restore();
    c.fillStyle = '#3c4046'; c.fillRect(992, 542, 28, 16); rr(c, 956, 556, 100, 10, 5); c.fill();
    rr(c, 912, 572, 190, 13, 6); c.fillStyle = '#e8e2d4'; c.fill(); outline(c, 2.5);
    clayPot(c, 768, 558, 52, '#4f7a8c'); plantPot(c, 1196, 560, 56);
    // office chair (side, left of desk)
    rr(c, 556, 430, 34, 132, 14); c.fillStyle = '#33404e'; c.fill(); outline(c, 3.5);
    rr(c, 556, 548, 128, 26, 12); c.fillStyle = '#3e4e5e'; c.fill(); outline(c, 3.5);
    c.strokeStyle = '#2b2f36'; c.lineWidth = 8; c.beginPath(); c.moveTo(620, 574); c.lineTo(620, 636); c.stroke();
    c.lineWidth = 6; c.beginPath(); c.moveTo(566, 650); c.lineTo(674, 650); c.stroke();
    [574, 666].forEach((wx) => { c.fillStyle = '#2b2f36'; c.beginPath(); c.arc(wx, 660, 11, 0, Math.PI * 2); c.fill(); });
    plantPot(c, 150, 664, 96);
  });
  foreL(c, () => { c.fillStyle = 'rgba(50,60,74,.14)'; c.fillRect(-90, 0, 46, WH); c.fillRect(WW + 44, 0, 46, WH); });
}
function mudHouseRich(c, x, y, w, h, N, roofCol = '#8fa3b5') {
  // y = wall top
  wallBox(c, x, y, w, h, pick(N, '#d8b58c', '#7d6a54'), N);
  // mud-wall banding
  c.strokeStyle = N ? 'rgba(0,0,0,.2)' : 'rgba(146,104,62,.4)'; c.lineWidth = 3;
  [0.3, 0.58].forEach((p) => { c.beginPath(); c.moveTo(x + 6, y + h * p); c.lineTo(x + w - 6, y + h * p); c.stroke(); });
  roofTin(c, x, y, w, 96, pick(N, roofCol, '#46586a'), N);
  doorRich(c, x + w * 0.42, y + h - 196, 104, 196, '#7a4a2e');
  winRich(c, x + 44, y + 56, 122, 104, N, { bars: true, plant: true });
  winRich(c, x + w - 166, y + 56, 122, 104, N, { bars: true });
  // veranda posts + step
  c.fillStyle = pick(N, '#6b4a2a', '#3a2f26');
  c.fillRect(x + w * 0.42 - 34, y + h - 210, 13, 210); c.fillRect(x + w * 0.42 + 126, y + h - 210, 13, 210);
  c.fillStyle = pick(N, '#b8ab90', '#5c554b');
  c.fillRect(x + w * 0.42 - 18, y + h, 140, 15); c.fillRect(x + w * 0.42 - 34, y + h + 15, 172, 15);
}
function clothesline(c, x1, y1, x2, y2, t, cols) {
  c.strokeStyle = 'rgba(60,48,38,.75)'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 44, x2, y2); c.stroke();
  cols.forEach((col, i) => {
    const p = (i + 1) / (cols.length + 1);
    const bx = (1 - p) * (1 - p) * x1 + 2 * (1 - p) * p * ((x1 + x2) / 2) + p * p * x2;
    const by = (1 - p) * (1 - p) * y1 + 2 * (1 - p) * p * (Math.max(y1, y2) + 44) + p * p * y2;
    const sw = Math.sin(t * 1.9 + i * 1.6) * 5;
    c.save(); c.translate(bx, by); c.rotate(sw * 0.014);
    rr(c, -46, 0, 92, 104, 6); c.fillStyle = LG(c, -46, 0, 46, 104, [shade(col, 1.12), shade(col, 0.86)]); c.fill(); outline(c, 2.5);
    c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(-46, 76, 92, 11);
    c.fillStyle = '#e3bc55'; c.fillRect(-38, -7, 9, 14); c.fillRect(29, -7, 9, 14);
    c.restore();
  });
}
function sceneYard(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farVillage(c, 560, N); });
  gndL(c, () => groundRich(c, N, 622, '#cdb48a', '#5e5040', { pathX: 560, pathW: 104, grass: true, seed: 21 }));
  midL(c, () => {
    treeRich(c, 118, 648, 118, N, 3, { fruit: '#f08a2e' });
    mudHouseRich(c, 250, 348, 620, 300, N);
    // thatch hut right
    wallBox(c, 1030, 448, 330, 200, pick(N, '#c9a27a', '#6e5a44'), N);
    roofThatch(c, 1030, 448, 330, 118, N);
    doorRich(c, 1150, 516, 88, 132, '#5a3a24');
    winRich(c, 1066, 486, 66, 62, N, {});
    palmRich(c, 1478, 656, 372, N, 5, -1);
    bushRich(c, 940, 660, 74, N, 6, '#e87aa8'); bushRich(c, 210, 668, 62, N, 8, '#f2b13c');
    fence(c, 880, 668, 300, N, 'bamboo');
    clothesline(c, 884, 392, 1180, 420, t, ['#d23b3f', '#f4f1ea', '#2a7bd0']);
    // firewood stack + pots + hen
    c.fillStyle = pick(N, '#8a6238', '#4d3a28');
    for (let i = 0; i < 6; i += 1) { rr(c, 918 + (i % 3) * 30, 620 - Math.floor(i / 3) * 24, 62, 21, 9); c.fill(); outline(c, 2.2); }
    clayPot(c, 806, 664, 72); clayPot(c, 876, 664, 54, '#8a6234');
    hen(c, 1180, 716, t, -1); hen(c, 1268, 736, t + 2, -1, '#c96a3a');
    if (N) { lampRich(c, 700, 700, true, 190); fireflies(c, t, 21); }
    fallingLeaves(c, t, N, 21);
  });
  foreL(c, () => foreFrame(c, N, 21));
}
function sceneHut(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farVillage(c, 566, N); });
  gndL(c, () => groundRich(c, N, 626, '#c8ad84', '#584a3a', { pathX: 800, pathW: 116, grass: true, seed: 27 }));
  midL(c, () => {
    palmRich(c, 168, 652, 386, N, 4, 1);
    treeRich(c, 1446, 646, 126, N, 9, { flowers: '#e87aa8' });
    wallBox(c, 480, 372, 640, 276, pick(N, '#c9a27a', '#6e5a44'), N);
    // whitewashed alpana band
    c.fillStyle = N ? 'rgba(240,230,210,.35)' : 'rgba(251,247,236,.85)'; c.fillRect(480, 560, 640, 44);
    c.fillStyle = '#c8323a';
    for (let i = 0; i < 12; i += 1) { c.save(); c.translate(522 + i * 52, 582); c.rotate(Math.PI / 4); c.fillRect(-9, -9, 18, 18); c.restore(); }
    roofThatch(c, 480, 372, 640, 168, N);
    // smoke wisp from roof
    steam(c, 1010, 252, t, 1.5);
    doorRich(c, 738, 452, 124, 196, '#5a3a24');
    winRich(c, 548, 448, 104, 96, N, { bars: true, plant: true });
    winRich(c, 948, 448, 104, 96, N, { bars: true });
    // hanging lantern by the door
    c.strokeStyle = '#4a3424'; c.lineWidth = 4; c.beginPath(); c.moveTo(716, 420); c.lineTo(700, 452); c.stroke();
    if (N) { c.fillStyle = RG(c, 700, 486, 190, ['rgba(255,214,130,.62)', 'rgba(255,214,130,0)']); c.fillRect(510, 296, 380, 380); }
    rr(c, 678, 452, 44, 62, 9); c.fillStyle = N ? '#ffe9a8' : '#d8e2e8'; c.fill(); outline(c, 3.5);
    c.fillStyle = '#3c4046'; c.fillRect(672, 444, 56, 11); c.fillRect(672, 514, 56, 10);
    // haystack
    softShadow(c, 1246, 662, 130, 0.22);
    c.beginPath(); c.moveTo(1136, 656); c.quadraticCurveTo(1160, 492, 1246, 472); c.quadraticCurveTo(1332, 492, 1356, 656);
    c.quadraticCurveTo(1246, 676, 1136, 656); c.closePath();
    c.fillStyle = LG(c, 1136, 472, 1356, 656, [pick(N, '#e0bc72', '#6e5a34'), pick(N, '#c79a52', '#54432a')]); c.fill(); outline(c, 3.5);
    c.strokeStyle = 'rgba(120,86,36,.55)'; c.lineWidth = 2.6;
    for (let i = 0; i < 9; i += 1) { c.beginPath(); c.moveTo(1246, 478); c.quadraticCurveTo(1180 + i * 17, 566, 1150 + i * 24, 652); c.stroke(); }
    fence(c, 150, 672, 280, N, 'bamboo');
    bushRich(c, 420, 664, 68, N, 11, '#f2b13c'); bushRich(c, 1408, 668, 62, N, 13, null);
    clayPot(c, 640, 666, 78); basket(c, 950, 668, 122, '#f0b43c', 5);
    hen(c, 430, 724, t, 1);
    if (N) fireflies(c, t, 27);
  });
  foreL(c, () => foreFrame(c, N, 27));
}
function sceneRoad(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farVillage(c, 548, N); });
  gndL(c, () => {
    groundRich(c, N, 560, '#86b35e', '#33482e', { grass: true, seed: 33 });
    // asphalt road band + kerbs + dashes + cracks + puddle
    c.fillStyle = LG(c, 0, 636, 0, 776, [pick(N, '#7a7a80', '#3a3d44'), pick(N, '#5c5c62', '#2c2f36')]);
    c.fillRect(-120, 636, WW + 240, 140);
    c.fillStyle = pick(N, '#d8d2c2', '#6a6e78'); c.fillRect(-120, 636, WW + 240, 9); c.fillRect(-120, 767, WW + 240, 9);
    c.fillStyle = N ? 'rgba(255,240,190,.75)' : '#f2e9c8';
    for (let i = 0; i < 11; i += 1) { rr(c, i * 156 - 30, 698, 88, 11, 5); c.fill(); }
    speckles(c, 91, 110, -80, 650, WW + 160, 112, 'rgba(0,0,0,.2)', 3.6);
    c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 2.6;
    [[300, 668], [980, 736], [1330, 676]].forEach(([cx, cy]) => { c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 44, cy + 12); c.lineTo(cx + 70, cy + 4); c.stroke(); });
    c.fillStyle = N ? 'rgba(150,190,235,.4)' : 'rgba(170,220,245,.65)';
    c.beginPath(); c.ellipse(430, 742, 118, 15, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = N ? 'rgba(247,241,212,.5)' : 'rgba(255,240,190,.75)';
    c.fillRect(392, 738, 76, 4);
    // near sidewalk / dirt shoulder
    c.fillStyle = LG(c, 0, 776, 0, WH, [pick(N, '#c9ad84', '#55483a'), pick(N, '#a8895e', '#40362c')]);
    c.fillRect(-120, 776, WW + 240, WH - 776 + 40);
    speckles(c, 97, 80, -80, 790, WW + 160, 96, 'rgba(70,50,30,.18)', 4);
  });
  midL(c, () => {
    treeRich(c, 120, 646, 112, N, 6); treeRich(c, 1486, 646, 118, N, 8, { fruit: '#f2b13c' });
    bushRich(c, 330, 652, 66, N, 14, '#e87aa8'); bushRich(c, 1290, 652, 60, N, 16, null);
    wires(c, [[560, 652, 196], [1180, 652, 196]], N, t);
    // milestone + signpost
    rr(c, 236, 660, 52, 84, 16); c.fillStyle = pick(N, '#e8e2d4', '#6a6e78'); c.fill(); outline(c, 3.5);
    c.fillStyle = '#c8323a'; c.beginPath(); c.arc(262, 686, 13, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3c4046'; c.font = '800 24px "Hind Siliguri", sans-serif'; c.textAlign = 'center'; c.fillText('৫', 262, 726); c.textAlign = 'left';
    c.fillStyle = '#5a4636'; c.fillRect(396, 470, 13, 182);
    signRich(c, 300, 420, 208, 54, 'ঢাকা →', '#17694e', '#ffffff', 38);
    rickshawRich(c, 1272, 792, N, t);
    lampRich(c, 860, 668, N, 236);
    if (N) fireflies(c, t, 33);
    fallingLeaves(c, t, N, 33);
  });
  foreL(c, () => foreFrame(c, N, 33));
}
function sceneField(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 500, N, 23, 96); });
  gndL(c, () => {
    // river band in the distance
    waterRich(c, N, 496, 62, t, warm ? 320 : 252);
    // paddy terraces: layered bands with bunds, nearer = richer
    const bands = [[552, 66], [612, 76], [682, 92], [764, 150]];
    bands.forEach(([by, bh], bi) => {
      const day = ['#a8d47a', '#8cc45a', '#74b84a', '#5fa843'][bi];
      const night = ['#2c4a34', '#27442e', '#223e2a', '#1d3626'][bi];
      const col = pick(N, day, night);
      c.fillStyle = LG(c, 0, by, 0, by + bh, [shade(col, 1.13), shade(col, 0.9)]);
      c.fillRect(-120, by, WW + 240, bh);
      if (bi === 1) { // flooded plot reflection
        c.fillStyle = N ? 'rgba(150,190,235,.3)' : 'rgba(190,230,250,.55)';
        c.fillRect(-120, by + 8, WW + 240, bh - 18);
        c.fillStyle = N ? 'rgba(247,241,212,.45)' : 'rgba(255,240,190,.7)';
        for (let i = 0; i < 8; i += 1) c.fillRect(196 + Math.sin(t * 2 + i * 2) * 16, by + 14 + i * 7, 92 - i * 6, 3.4);
      }
      // bund (raised earth line) with grass edge
      c.fillStyle = pick(N, '#8a9a5a', '#33402c'); c.fillRect(-120, by + bh - 9, WW + 240, 9);
      c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(-120, by, WW + 240, 3);
      // crop tuft rows, swaying
      const rows = 2 + bi; const tufts = [];
      for (let row = 0; row < rows; row += 1) {
        const ry = by + 16 + row * (bh - 22) / Math.max(1, rows - 1 || 1);
        const s = 0.5 + bi * 0.24 + row * 0.07;
        for (let x = -30 + (row % 2) * 38; x < WW + 40; x += 76 - bi * 5) {
          tufts.push([x, ry, s, Math.sin(t * 1.8 + x * 0.012 + row) * 3.4]);
        }
      }
      grassBlades(c, tufts, N ? '#35603e' : (bi % 2 ? '#4e9a3e' : '#5fae46'), 2.8, 1);
      // vertical bunds (plot divisions in perspective)
      c.strokeStyle = pick(N, 'rgba(120,140,80,.65)', 'rgba(40,56,36,.8)'); c.lineWidth = 5;
      [240, 700, 1160].forEach((bx) => { c.beginPath(); c.moveTo(bx + bi * 26, by); c.lineTo(bx - 30 + bi * 10, by + bh); c.stroke(); });
    });
    // dirt bund path where characters stand
    c.fillStyle = LG(c, 0, 776, 0, WH, [pick(N, '#c9ad84', '#55483a'), pick(N, '#a8895e', '#40362c')]);
    c.beginPath(); c.moveTo(-120, 800); c.quadraticCurveTo(800, 764, WW + 120, 800); c.lineTo(WW + 120, WH + 40); c.lineTo(-120, WH + 40); c.closePath(); c.fill();
    speckles(c, 103, 70, -60, 806, WW + 120, 84, 'rgba(70,50,30,.16)', 4);
  });
  midL(c, () => {
    palmRich(c, 196, 620, 330, N, 7, 1);
    treeRich(c, 1430, 612, 104, N, 12);
    // distant hut on the bund
    wallBox(c, 1150, 486, 190, 104, pick(N, '#c9a27a', '#6e5a44'), N);
    roofThatch(c, 1150, 486, 190, 74, N);
    doorRich(c, 1212, 514, 58, 76, '#5a3a24');
    // scarecrow
    const sx = 430; const sy = 716;
    softShadow(c, sx, sy + 6, 58, 0.2);
    c.strokeStyle = '#6b4a2a'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx, sy - 168); c.moveTo(sx - 76, sy - 132); c.lineTo(sx + 76, sy - 138); c.stroke();
    const flap = Math.sin(t * 2.6) * 5;
    c.fillStyle = pick(N, '#c2557a', '#5e3a4a');
    c.beginPath(); c.moveTo(sx - 38, sy - 158); c.lineTo(sx + 38, sy - 158); c.lineTo(sx + 48 + flap, sy - 62); c.lineTo(sx - 48 - flap, sy - 62); c.closePath(); c.fill(); outline(c, 3);
    c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(sx - 40, sy - 104, 80, 10);
    c.fillStyle = '#e8d9b0'; c.beginPath(); c.arc(sx, sy - 182, 27, 0, Math.PI * 2); c.fill(); outline(c, 3);
    c.fillStyle = pick(N, '#d2a85a', '#6e5a34');
    c.beginPath(); c.ellipse(sx, sy - 200, 52, 13, 0, 0, Math.PI * 2); c.fill(); outline(c, 3);
    c.beginPath(); c.arc(sx, sy - 202, 27, Math.PI, 0); c.fill(); outline(c, 3);
    c.fillStyle = INK; [-9, 9].forEach((dx) => { c.beginPath(); c.arc(sx + dx, sy - 184, 3, 0, Math.PI * 2); c.fill(); });
    c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath(); c.arc(sx, sy - 174, 10, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    // haystack + baskets
    basket(c, 1240, 800, 128, '#e0bc72', 7);
    if (N) fireflies(c, t, 39);
  });
  foreL(c, () => foreFrame(c, N, 39));
}
function scenePond(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 520, N, 31, 104); });
  gndL(c, () => {
    groundRich(c, N, 516, '#86b35e', '#33482e', { grass: true, seed: 43 });
    // pond water (behind the near bank where characters stand)
    c.save();
    c.beginPath(); c.ellipse(820, 652, 760, 148, 0, 0, Math.PI * 2); c.clip();
    waterRich(c, N, 504, 300, t, N ? 1345 : 252);
    // lily pads + lotus
    [[520, 640, 44], [660, 700, 56], [1060, 628, 48], [1200, 696, 60], [880, 726, 40]].forEach(([lx, ly, lr], i) => {
      const bob = Math.sin(t * 1.5 + i * 1.8) * 3;
      c.fillStyle = pick(N, '#3e8a4a', '#22402e');
      c.beginPath(); c.ellipse(lx, ly + bob, lr, lr * 0.34, 0, 0.24, Math.PI * 2 - 0.24); c.lineTo(lx, ly + bob); c.closePath(); c.fill(); outline(c, 2.2);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(lx, ly + bob); c.lineTo(lx - lr * 0.7, ly + bob - lr * 0.16); c.stroke();
      if (i % 2 === 0) {
        c.fillStyle = '#e87aa8';
        [-1, 0, 1].forEach((k) => { c.beginPath(); c.ellipse(lx + k * 13, ly + bob - 13 - (k === 0 ? 6 : 0), 10, 16, k * 0.5, 0, Math.PI * 2); c.fill(); outline(c, 2); });
        c.fillStyle = '#ffd34d'; c.beginPath(); c.arc(lx, ly + bob - 12, 6, 0, Math.PI * 2); c.fill();
      }
    });
    // expanding ripples
    [0, 1, 2].forEach((i) => {
      const p = ((t * 0.32 + i / 3) % 1);
      c.strokeStyle = `rgba(255,255,255,${0.5 * (1 - p)})`; c.lineWidth = 3;
      c.beginPath(); c.ellipse(430 + i * 420, 668 + (i % 2) * 36, 24 + p * 92, (24 + p * 92) * 0.3, 0, 0, Math.PI * 2); c.stroke();
    });
    // ducks drifting
    [0, 1].forEach((i) => {
      const dx = 560 + i * 430 + Math.sin(t * 0.24 + i * 2.6) * 66; const dy = 606 + i * 44 + Math.sin(t * 1.7 + i) * 2.6;
      const dir = Math.cos(t * 0.24 + i * 2.6) >= 0 ? 1 : -1;
      c.fillStyle = 'rgba(0,0,0,.16)'; c.beginPath(); c.ellipse(dx, dy + 15, 40, 7, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = i ? '#a8763e' : '#f4f1ea';
      c.beginPath(); c.ellipse(dx, dy, 37, 20, 0, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
      c.beginPath(); c.moveTo(dx - dir * 30, dy - 8); c.lineTo(dx - dir * 52, dy - 24); c.lineTo(dx - dir * 22, dy + 4); c.closePath(); c.fill(); outline(c, 2.2);
      c.beginPath(); c.arc(dx + dir * 34, dy - 20, 14, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
      if (!i) { c.fillStyle = '#2a7a5c'; c.beginPath(); c.arc(dx + dir * 34, dy - 22, 14, Math.PI * 1.05, Math.PI * 1.95); c.fill(); }
      c.fillStyle = '#f0a83a'; c.beginPath(); c.moveTo(dx + dir * 46, dy - 22); c.lineTo(dx + dir * 62, dy - 17); c.lineTo(dx + dir * 46, dy - 13); c.closePath(); c.fill();
      c.fillStyle = INK; c.beginPath(); c.arc(dx + dir * 38, dy - 23, 2.6, 0, Math.PI * 2); c.fill();
    });
    c.restore();
    c.strokeStyle = pick(N, 'rgba(90,70,44,.5)', 'rgba(20,30,24,.7)'); c.lineWidth = 5;
    c.beginPath(); c.ellipse(820, 652, 760, 148, 0, 0.06 * Math.PI, 0.94 * Math.PI); c.stroke();
    // near bank
    c.fillStyle = LG(c, 0, 736, 0, WH, [pick(N, '#7fae56', '#2e4630'), pick(N, '#5f9440', '#243a28')]);
    c.beginPath(); c.moveTo(-120, 772); c.quadraticCurveTo(800, 722, WW + 120, 772); c.lineTo(WW + 120, WH + 40); c.lineTo(-120, WH + 40); c.closePath(); c.fill();
    grassScatter(c, N, 748, 43);
    speckles(c, 111, 50, -60, 800, WW + 120, 84, 'rgba(50,36,18,.16)', 4);
  });
  midL(c, () => {
    // ghat steps into the water (left)
    for (let i = 0; i < 4; i += 1) {
      const sx = 96 + i * 30; const sy = 600 + i * 42; const sw = 330 - i * 52;
      c.fillStyle = pick(N, ['#c4b9a4', '#b8ac94', '#a89c84', '#98907a'][i], ['#5c5a52', '#54524c', '#4c4a44', '#44423e'][i]);
      c.fillRect(sx, sy, sw, 42); outline(c, 3);
      c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(sx, sy, sw, 6);
      speckles(c, 120 + i, 12, sx + 8, sy + 8, sw - 16, 28, 'rgba(60,50,36,.2)', 3.4);
    }
    c.fillStyle = pick(N, '#5a3a24', '#33291f'); c.fillRect(252, 492, 15, 196);
    signRich(c, 158, 420, 204, 60, 'পুকুরঘাট', '#17694e', '#ffffff', 40);
    treeRich(c, 1452, 668, 138, N, 15, { fruit: '#f08a2e' });
    // rope swing from the tree
    const sw = Math.sin(t * 1.15) * 0.14;
    c.save(); c.translate(1386, 492); c.rotate(sw);
    c.strokeStyle = '#8a6a44'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-34, 0); c.lineTo(-34, 196); c.moveTo(34, 0); c.lineTo(34, 196); c.stroke();
    rr(c, -52, 196, 104, 16, 6); c.fillStyle = '#a8763e'; c.fill(); outline(c, 3);
    c.restore();
    palmRich(c, 1206, 640, 340, N, 9, -1);
    reeds(c, 470, 742, N, t, 5); reeds(c, 1170, 756, N, t, 8);
    bushRich(c, 90, 700, 64, N, 17, '#e87aa8');
    clayPot(c, 560, 806, 66);
    if (N) { lampRich(c, 700, 792, true, 196); fireflies(c, t, 43); }
  });
  foreL(c, () => foreFrame(c, N, 43));
}
function sceneMarket(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farSkyline(c, 540, N, 13); farTreeline(c, 560, N, 37, 66); });
  gndL(c, () => groundRich(c, N, 626, '#c2a57c', '#4a4034', { pathX: 800, pathW: 150, seed: 47 }));
  midL(c, () => {
    stall(c, 66, 556, 400, '#d23b3f', N, t, ['#f08a2e', '#6bbf59', '#e05a4f'], 'সবজি');
    stall(c, 596, 540, 420, '#2a7bd0', N, t + 1, ['#f0b43c', '#e87aa8', '#7cc576'], 'ফলমূল');
    stall(c, 1146, 556, 400, '#37a043', N, t + 2, ['#e2543e', '#f2b13c', '#6bbf59'], 'মাছ');
    stringLights(c, 120, 268, 800, 238, t, N); stringLights(c, 800, 238, 1490, 268, t + 1.4, N);
    crate(c, 500, 668, 92); crate(c, 1100, 672, 88, '#8a6238');
    basket(c, 430, 776, 132, '#e2543e', 15); basket(c, 1180, 782, 138, '#6bbf59', 17);
    sack(c, 1540, 780, 104);
    if (N) fireflies(c, t, 47);
  });
  foreL(c, () => foreFrame(c, N, 47, false));
}
function sceneHaat(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 552, N, 41, 84); });
  gndL(c, () => groundRich(c, N, 626, '#cdb48a', '#4a4034', { pathX: 800, pathW: 140, grass: true, seed: 53 }));
  midL(c, () => {
    // great banyan behind the haat
    treeRich(c, 800, 640, 212, N, 21);
    c.strokeStyle = pick(N, '#6e4a2c', '#3a2f26'); c.lineWidth = 7; c.lineCap = 'round';
    [560, 660, 950, 1050].forEach((rx, i) => {
      c.beginPath(); c.moveTo(rx, 470 + (i % 2) * 30); c.quadraticCurveTo(rx + 12, 560, rx + 4, 640); c.stroke();
    });
    // entrance posts + sign + bunting
    c.fillStyle = pick(N, '#6b4a2a', '#3a2f26'); c.fillRect(452, 330, 17, 330); c.fillRect(1131, 330, 17, 330);
    signRich(c, 636, 272, 328, 78, 'গ্রামের হাট', '#c8323a', '#ffffff', 54);
    bunting(c, 460, 352, 636, 318, t); bunting(c, 964, 318, 1140, 352, t + 1);
    stall(c, 60, 572, 380, '#2a7bd0', N, t, ['#f08a2e', '#e05a4f', '#6bbf59'], null);
    stall(c, 1160, 572, 380, '#37a043', N, t + 2, ['#f0b43c', '#e87aa8', '#7cc576'], null);
    // ground piles on mats + baskets + scale
    [[560, '#e05a4f'], [800, '#f0b43c'], [1040, '#6bbf59']].forEach(([mx, col], i) => {
      c.fillStyle = pick(N, '#d9b878', '#6e5a3a'); c.beginPath(); c.ellipse(mx, 724, 104, 20, 0, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
      goodsPile(c, mx, 718, col, 72, 19 + i * 3);
    });
    basket(c, 330, 796, 136, '#f08a2e', 23); basket(c, 1280, 800, 140, '#e2543e', 29);
    sack(c, 150, 800, 108); crate(c, 1396, 712, 92);
    hen(c, 660, 812, t, 1, '#c96a3a');
    if (N) { lampRich(c, 800, 700, true, 210); fireflies(c, t, 53); }
    fallingLeaves(c, t, N, 53);
  });
  foreL(c, () => foreFrame(c, N, 53));
}
function sceneGraveyard(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 566, N, 43, 110); });
  gndL(c, () => groundRich(c, N, 606, '#6f8a58', '#26312a', { pathX: 800, pathW: 96, pathDay: '#b3a888', pathNight: '#454c42', grass: true, seed: 59 }));
  midL(c, () => {
    // dead tree with crow
    const tx = 1310; const ty = 656;
    softShadow(c, tx + 20, ty + 6, 130, 0.26);
    c.strokeStyle = pick(N, '#4a3a30', '#1e2226'); c.lineCap = 'round';
    c.lineWidth = 30; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx - 16, ty - 190, tx + 14, ty - 330); c.stroke();
    c.lineWidth = 15;
    [[14, -330, -120, -428], [8, -290, 128, -392], [-4, -220, -140, -292], [10, -356, 66, -452]].forEach(([x1, y1, x2, y2]) => {
      c.beginPath(); c.moveTo(tx + x1, ty + y1); c.quadraticCurveTo(tx + (x1 + x2) / 2, ty + (y1 + y2) / 2 - 22, tx + x2, ty + y2); c.stroke();
    });
    c.lineWidth = 7;
    [[-120, -428, -176, -478], [128, -392, 186, -430], [-140, -292, -196, -322]].forEach(([x1, y1, x2, y2]) => {
      c.beginPath(); c.moveTo(tx + x1, ty + y1); c.lineTo(tx + x2, ty + y2); c.stroke();
    });
    // crow (head turns)
    const cx = tx - 108; const cy = ty - 446; const turn = Math.sin(t * 0.7) > 0.4 ? 1 : -1;
    c.fillStyle = '#191d22';
    c.beginPath(); c.ellipse(cx, cy, 27, 19, -0.24, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(cx - 20, cy + 6); c.lineTo(cx - 52, cy + 30); c.lineTo(cx - 12, cy + 16); c.closePath(); c.fill();
    c.beginPath(); c.arc(cx + turn * 24, cy - 17, 13, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(cx + turn * 35, cy - 19); c.lineTo(cx + turn * 52, cy - 14); c.lineTo(cx + turn * 35, cy - 10); c.closePath(); c.fill();
    c.fillStyle = '#e8e2d4'; c.beginPath(); c.arc(cx + turn * 28, cy - 20, 2.8, 0, Math.PI * 2); c.fill();
    // graves of varied shapes with moss + small plants
    const grave = (x, y, s, kind, seed) => {
      softShadow(c, x, y + 6, 76 * s, 0.24);
      const stone = pick(N, '#a8adb4', '#565c64');
      c.fillStyle = LG(c, x - 54 * s, y - 150 * s, x + 54 * s, y, [shade(stone, 1.14), stone, shade(stone, 0.8)]);
      if (kind === 0) { rr(c, x - 54 * s, y - 150 * s, 108 * s, 156 * s, 42 * s); c.fill(); outline(c, 3.5); }
      else if (kind === 1) {
        c.beginPath(); c.moveTo(x - 54 * s, y); c.lineTo(x - 54 * s, y - 96 * s); c.quadraticCurveTo(x, y - 176 * s, x + 54 * s, y - 96 * s); c.lineTo(x + 54 * s, y); c.closePath(); c.fill(); outline(c, 3.5);
      } else { rr(c, x - 62 * s, y - 118 * s, 124 * s, 124 * s, 10 * s); c.fill(); outline(c, 3.5); }
      c.strokeStyle = 'rgba(40,44,50,.45)'; c.lineWidth = 3;
      [0.34, 0.5, 0.66].forEach((p) => { c.beginPath(); c.moveTo(x - 30 * s, y - 150 * s * (1 - p) - 8); c.lineTo(x + 30 * s - (p === 0.5 ? 18 * s : 0), y - 150 * s * (1 - p) - 8); c.stroke(); });
      // moss + crack
      speckles(c, seed, 22, x - 48 * s, y - 140 * s, 96 * s, 130 * s, N ? 'rgba(80,120,84,.35)' : 'rgba(90,140,80,.4)', 5);
      c.strokeStyle = 'rgba(40,44,50,.5)'; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(x + 26 * s, y - 138 * s); c.lineTo(x + 14 * s, y - 92 * s); c.lineTo(x + 30 * s, y - 52 * s); c.stroke();
      // earthen mound
      c.fillStyle = pick(N, '#7a6a52', '#3c3830');
      c.beginPath(); c.ellipse(x, y + 10, 88 * s, 17 * s, 0, 0, Math.PI * 2); c.fill();
      grassTuft(c, x - 62 * s, y + 12, 0.9 * s, N ? '#2c4a34' : '#4e8f3e');
      grassTuft(c, x + 66 * s, y + 12, 0.8 * s, N ? '#2c4a34' : '#4e8f3e');
    };
    grave(210, 676, 1.02, 0, 61); grave(448, 700, 0.86, 1, 67); grave(1080, 688, 0.94, 2, 71); grave(1470, 712, 0.8, 0, 73);
    grave(660, 640, 0.62, 1, 79); grave(950, 634, 0.58, 0, 83);
    bushRich(c, 90, 690, 66, N, 23, null); bushRich(c, 1540, 700, 60, N, 29, null);
    fence(c, 60, 640, 330, N, 'wood'); fence(c, 1210, 636, 330, N, 'wood');
    // lantern post (flickers at night)
    if (N) {
      const flick = 0.82 + Math.sin(t * 13) * Math.sin(t * 7.1) * 0.18;
      c.fillStyle = RG(c, 800, 470, 230, [`rgba(255,205,120,${0.5 * flick})`, 'rgba(255,205,120,0)']);
      c.fillRect(570, 240, 460, 460);
      fireflies(c, t, 59);
    }
    c.fillStyle = pick(N, '#5a4636', '#2c2622'); c.fillRect(792, 486, 15, 196);
    rr(c, 774, 424, 52, 66, 10); c.fillStyle = N ? '#ffe9a8' : '#d8e2e8'; c.fill(); outline(c, 3.5);
    c.fillStyle = '#3c4046'; c.beginPath(); c.moveTo(766, 428); c.lineTo(800, 398); c.lineTo(834, 428); c.closePath(); c.fill(); outline(c, 2.5);
    // drifting fog bands
    for (let i = 0; i < 4; i += 1) {
      const fx = ((i * 520 + t * 22 * (1 + i * 0.24)) % 2100) - 260; const fy = 612 + i * 56;
      c.fillStyle = RG(c, 0, 0, 300, [`rgba(214,226,232,${N ? 0.2 : 0.13})`, 'rgba(214,226,232,0)']);
      c.save(); c.translate(fx, fy); c.scale(1, 0.24); c.beginPath(); c.arc(0, 0, 300, 0, Math.PI * 2); c.fill(); c.restore();
    }
  });
  foreL(c, () => foreFrame(c, N, 59));
}
function sceneMosque(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 566, N, 47, 80); });
  gndL(c, () => {
    groundRich(c, N, 630, '#cfc4ae', '#4c4a44', { seed: 61 });
    // courtyard paving
    c.strokeStyle = N ? 'rgba(0,0,0,.28)' : 'rgba(120,104,78,.4)'; c.lineWidth = 3;
    for (let i = 0; i <= 10; i += 1) { const bx = -160 + i * 192; c.beginPath(); c.moveTo(800 + (bx - 800) * 0.5, 634); c.lineTo(bx, WH + 30); c.stroke(); }
    [682, 740, 818].forEach((y) => { c.beginPath(); c.moveTo(-120, y); c.lineTo(WW + 120, y); c.stroke(); });
    c.fillStyle = pick(N, '#b8ab90', '#5c584e');
    c.beginPath(); c.moveTo(712, 660); c.lineTo(888, 660); c.lineTo(972, WH + 30); c.lineTo(628, WH + 30); c.closePath(); c.fill();
    speckles(c, 131, 40, 660, 690, 280, 190, 'rgba(80,64,40,.18)', 4);
  });
  midL(c, () => {
    treeRich(c, 126, 656, 104, N, 27); treeRich(c, 1476, 656, 104, N, 31);
    const wall = pick(N, '#f2efe4', '#8d97a3'); const trim = pick(N, '#1f8a5c', '#1e5c46');
    // minarets
    [330, 1206].forEach((x) => {
      softShadow(c, x + 40, 660, 66, 0.24);
      c.fillStyle = LG(c, x, 300, x + 64, 300, [shade(wall, 1.08), wall, shade(wall, 0.8)]);
      c.fillRect(x, 306, 64, 348); outline(c, 3.5);
      c.fillStyle = trim; c.fillRect(x - 6, 520, 76, 14); outline(c, 2.5);
      rr(c, x - 16, 404, 96, 22, 7); c.fillStyle = trim; c.fill(); outline(c, 3);
      c.strokeStyle = bgInk; c.lineWidth = 2.6;
      for (let i = 0; i < 6; i += 1) { c.beginPath(); c.moveTo(x - 8 + i * 16, 404); c.lineTo(x - 8 + i * 16, 382); c.stroke(); }
      c.beginPath(); c.moveTo(x - 14, 382); c.lineTo(x + 78, 382); c.stroke();
      winRich(c, x + 15, 330, 34, 52, N, { arch: true });
      winRich(c, x + 15, 552, 34, 60, N, { arch: true });
      domeRich(c, x + 32, 310, 46, trim, N);
    });
    // main hall
    wallBox(c, 450, 404, 700, 250, wall, N);
    c.fillStyle = trim; c.fillRect(430, 380, 740, 28); outline(c, 3.5);
    c.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 18; i += 1) { c.save(); c.translate(462 + i * 40, 394); c.rotate(Math.PI / 4); c.fillRect(-6, -6, 12, 12); c.restore(); }
    domeRich(c, 800, 386, 152, trim, N);
    crescent(c, 800, 132, 21);
    [500, 612, 922, 1034].forEach((x) => winRich(c, x, 472, 66, 116, N, { arch: true }));
    doorRich(c, 726, 496, 148, 158, pick(N, '#17694e', '#14503c'), true);
    signRich(c, 676, 414, 248, 54, 'মসজিদ', trim, '#ffffff', 42);
    c.fillStyle = pick(N, '#b8ab90', '#5c584e');
    c.fillRect(696, 654, 208, 17); outline(c, 2.5); c.fillRect(668, 671, 264, 17); outline(c, 2.5);
    flowerBed(c, 470, 676, 210, N, 7); flowerBed(c, 920, 676, 210, N, 9);
    lampRich(c, 262, 706, N, 204); lampRich(c, 1340, 706, N, 204);
    bushRich(c, 420, 668, 58, N, 33, '#e87aa8'); bushRich(c, 1186, 668, 58, N, 35, '#e87aa8');
    if (N) fireflies(c, t, 61);
  });
  foreL(c, () => foreFrame(c, N, 61, false));
}
function sceneMadrasa(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 566, N, 51, 82); });
  gndL(c, () => groundRich(c, N, 630, '#c9b992', '#4a463c', { pathX: 800, pathW: 118, grass: true, seed: 67 }));
  midL(c, () => {
    treeRich(c, 136, 656, 108, N, 37, { fruit: '#f2b13c' });
    palmRich(c, 1472, 656, 352, N, 11, -1);
    const wall = pick(N, '#f0e3c2', '#7d7466'); const trim = pick(N, '#237a54', '#1e5c46');
    wallBox(c, 330, 306, 940, 348, wall, N);
    c.fillStyle = trim; c.fillRect(310, 278, 980, 34); outline(c, 3.5);
    c.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 24; i += 1) { c.save(); c.translate(338 + i * 40, 295); c.rotate(Math.PI / 4); c.fillRect(-6, -6, 12, 12); c.restore(); }
    c.fillStyle = shade(wall, 0.88); c.fillRect(330, 462, 940, 14); outline(c, 2.5);
    domeRich(c, 800, 282, 80, trim, N);
    flagWave(c, 1046, 172, t);
    [392, 542, 692, 848, 998, 1132].forEach((x) => winRich(c, x, 342, 72, 94, N, { arch: true }));
    [392, 542, 998, 1132].forEach((x) => winRich(c, x, 502, 72, 94, N, { arch: true }));
    doorRich(c, 732, 486, 136, 168, '#5a3a24', true);
    signRich(c, 624, 442, 352, 60, 'মাদ্রাসা', pick(N, '#17694e', '#14503c'), '#ffffff', 48);
    // notice board + bench + bicycle
    rr(c, 1136, 556, 168, 96, 7); c.fillStyle = '#2f4a3a'; c.fill(); outline(c, 3.5);
    c.fillStyle = 'rgba(255,255,255,.9)'; c.font = '700 31px "Hind Siliguri", sans-serif';
    c.fillText('অ আ ক খ', 1160, 600);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(1160, 622); c.lineTo(1280, 622); c.stroke();
    bench(c, 372, 612, 240);
    const bx = 1330; const by = 700;
    c.strokeStyle = '#2b2f36'; c.lineWidth = 5;
    [bx - 52, bx + 52].forEach((wx) => { c.beginPath(); c.arc(wx, by - 34, 34, 0, Math.PI * 2); c.stroke(); });
    c.strokeStyle = '#c8323a'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(bx - 52, by - 34); c.lineTo(bx - 12, by - 84); c.lineTo(bx + 40, by - 80); c.lineTo(bx + 52, by - 34);
    c.moveTo(bx - 12, by - 84); c.lineTo(bx + 2, by - 34); c.lineTo(bx + 52, by - 34); c.stroke();
    c.strokeStyle = '#2b2f36'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(bx - 12, by - 84); c.lineTo(bx - 16, by - 100); c.moveTo(bx + 40, by - 80); c.lineTo(bx + 48, by - 102); c.stroke();
    c.fillStyle = '#5a3a24'; c.beginPath(); c.ellipse(bx - 18, by - 104, 17, 7, 0, 0, Math.PI * 2); c.fill();
    flowerBed(c, 360, 680, 240, N, 11); flowerBed(c, 1000, 680, 220, N, 13);
    bushRich(c, 290, 668, 58, N, 39, '#e87aa8');
    lampRich(c, 1240, 706, N, 200);
    if (N) fireflies(c, t, 67);
  });
  foreL(c, () => foreFrame(c, N, 67, false));
}
function sceneTeastall(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farVillage(c, 562, N); });
  gndL(c, () => groundRich(c, N, 630, '#c2a57c', '#45403a', { seed: 71 }));
  midL(c, () => {
    palmRich(c, 138, 656, 346, N, 13, 1);
    treeRich(c, 1436, 648, 138, N, 41);
    // stall frame + back wall with posters/shelves
    const post = pick(N, '#6b4a2a', '#3a2f26');
    c.fillStyle = pick(N, '#e8d9b8', '#5e5546'); c.fillRect(356, 340, 720, 318); outline(c, 3.5);
    speckles(c, 139, 30, 366, 350, 700, 298, 'rgba(100,72,40,.1)', 4);
    shelfRich(c, 396, 452, 300, 53, 'jars');
    // posters
    [[760, '#2a7bd0', 'চা'], [880, '#c8323a', '৫৳']].forEach(([px, col, txt]) => {
      rr(c, px, 368, 96, 124, 6); c.fillStyle = '#fbf7ec'; c.fill(); outline(c, 3);
      c.fillStyle = col; c.fillRect(px, 368, 96, 34);
      c.fillStyle = col; c.font = '800 44px "Hind Siliguri", sans-serif'; c.textAlign = 'center';
      c.fillText(txt, px + 48, 462); c.textAlign = 'left';
    });
    c.fillStyle = post; c.fillRect(330, 322, 16, 340); c.fillRect(1080, 322, 16, 340);
    // striped tin awning
    for (let i = 0; i < 8; i += 1) {
      const p0 = i / 8; const p1 = (i + 1) / 8;
      c.beginPath();
      c.moveTo(372 + 688 * p0, 258); c.lineTo(372 + 688 * p1, 258);
      c.lineTo(292 + 848 * p1, 340); c.lineTo(292 + 848 * p0, 340); c.closePath();
      c.fillStyle = i % 2 ? pick(N, '#f4f1ea', '#8a8fa0') : pick(N, '#c8323a', '#7a2a30'); c.fill(); outline(c, 2.4);
    }
    c.fillStyle = pick(N, '#a82632', '#5e2026');
    for (let i = 0; i < 10; i += 1) { c.beginPath(); c.arc(334 + i * 85, 342, 42, 0, Math.PI); c.fill(); outline(c, 2); }
    signRich(c, 540, 182, 360, 64, 'চায়ের দোকান', '#8a4b2c', '#ffe9a8', 52);
    stringLights(c, 346, 352, 1088, 352, t, N);
    // counter
    softShadow(c, 716, 668, 400, 0.26);
    rr(c, 338, 544, 756, 26, 8); c.fillStyle = LG(c, 338, 544, 338, 570, ['#a8763e', '#7a4f30']); c.fill(); outline(c, 3.5);
    c.fillStyle = LG(c, 356, 570, 356, 658, [pick(N, '#9a6a3e', '#4d3a28'), pick(N, '#77502e', '#382c20')]);
    c.fillRect(356, 570, 720, 88); outline(c, 3.5);
    c.strokeStyle = 'rgba(50,32,16,.5)'; c.lineWidth = 3;
    for (let px = 430; px < 1050; px += 74) { c.beginPath(); c.moveTo(px, 576); c.lineTo(px, 652); c.stroke(); }
    // kettle on stove + steam + cups + biscuit jars
    c.fillStyle = '#33383f'; rr(c, 792, 500, 104, 46, 7); c.fill(); outline(c, 3);
    const fl = 1 + Math.sin(t * 12) * 0.18;
    c.fillStyle = '#f08a2e'; c.beginPath(); c.moveTo(826, 506); c.quadraticCurveTo(844, 472 - 10 * fl, 862, 506); c.fill();
    c.beginPath(); c.ellipse(844, 470, 50, 36, 0, 0, Math.PI * 2);
    c.fillStyle = LG(c, 794, 434, 894, 506, ['#d8dde2', '#9aa2aa']); c.fill(); outline(c, 3.5);
    c.beginPath(); c.moveTo(886, 458); c.lineTo(932, 428); c.lineTo(894, 482); c.closePath(); c.fillStyle = '#b8bfc7'; c.fill(); outline(c, 3);
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.arc(844, 442, 29, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    c.fillStyle = '#33383f'; c.beginPath(); c.arc(844, 436, 8, 0, Math.PI * 2); c.fill();
    steam(c, 926, 420, t, 1.2);
    [420, 502, 584].forEach((jx, i) => {
      rr(c, jx, 462, 66, 84, 11); c.fillStyle = 'rgba(210,235,245,.55)'; c.fill(); outline(c, 3);
      c.fillStyle = ['#d9a05a', '#b5764a', '#e8c48a'][i];
      const r = rng(i * 11 + 5); c.beginPath();
      for (let k = 0; k < 12; k += 1) { const gx = jx + 12 + r() * 42; const gy = 482 + r() * 52; c.moveTo(gx + 11, gy); c.arc(gx, gy, 11, 0, Math.PI * 2); }
      c.fill();
      c.fillStyle = '#c8323a'; rr(c, jx + 7, 448, 52, 16, 6); c.fill(); outline(c, 2.5);
    });
    [676, 742, 968].forEach((cx) => {
      c.beginPath(); c.ellipse(cx, 540, 27, 9, 0, 0, Math.PI * 2); c.fillStyle = '#fbf7ec'; c.fill(); outline(c, 2.5);
      c.beginPath(); c.moveTo(cx - 19, 514); c.lineTo(cx + 19, 514); c.lineTo(cx + 14, 538); c.lineTo(cx - 14, 538); c.closePath();
      c.fillStyle = '#ffffff'; c.fill(); outline(c, 2.5);
      c.beginPath(); c.ellipse(cx, 516, 17, 5.5, 0, 0, Math.PI * 2); c.fillStyle = '#b5651d'; c.fill();
      steam(c, cx, 508, t + cx, 0.5);
    });
    // bench + cat + crates
    bench(c, 1150, 596, 310);
    catSit(c, 1330, 596);
    crate(c, 1160, 676, 88); basket(c, 250, 700, 118, '#f0b43c', 31);
    if (N) { lampRich(c, 1230, 712, true, 216); fireflies(c, t, 71); }
  });
  foreL(c, () => foreFrame(c, N, 71, false));
}
function sceneGhat(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 514, N, 53, 104); });
  gndL(c, () => {
    c.fillStyle = pick(N, '#6fa055', '#2c4436'); c.fillRect(-120, 500, WW + 240, 44);
    waterRich(c, N, 540, 218, t, N ? 1345 : 252);
    // distant small boat
    const dx = 548 + Math.sin(t * 0.16) * 36;
    c.fillStyle = pick(N, '#7a4a2e', '#33291f');
    c.beginPath(); c.moveTo(dx - 74, 584); c.quadraticCurveTo(dx, 606, dx + 80, 580); c.quadraticCurveTo(dx, 592, dx - 74, 584); c.fill();
    c.beginPath(); c.moveTo(dx - 34, 582); c.quadraticCurveTo(dx, 548, dx + 38, 582); c.closePath();
    c.fillStyle = pick(N, '#d9b878', '#6e5a3a'); c.fill();
    // near bank
    c.fillStyle = LG(c, 0, 736, 0, WH, [pick(N, '#d8bc92', '#5c4e3a'), pick(N, '#b89a6e', '#453a2c')]);
    c.beginPath(); c.moveTo(-120, 764); c.quadraticCurveTo(800, 724, WW + 120, 764); c.lineTo(WW + 120, WH + 40); c.lineTo(-120, WH + 40); c.closePath(); c.fill();
    speckles(c, 149, 80, -60, 786, WW + 120, 100, 'rgba(80,58,32,.2)', 4.4);
    grassScatter(c, N, 752, 73);
  });
  midL(c, () => {
    // main boat, bobbing
    const bob = Math.sin(t * 1.55) * 7; const tilt = Math.sin(t * 1.55 + 0.6) * 0.02;
    c.fillStyle = 'rgba(20,40,60,.3)'; c.beginPath(); c.ellipse(1170, 728, 268, 17, 0, 0, Math.PI * 2); c.fill();
    c.save(); c.translate(1170, 656 + bob); c.rotate(tilt);
    c.beginPath(); c.moveTo(-262, -6); c.quadraticCurveTo(-206, 62, -70, 68); c.lineTo(160, 68);
    c.quadraticCurveTo(244, 58, 278, -22); c.quadraticCurveTo(130, 18, -262, -6); c.closePath();
    c.fillStyle = LG(c, -262, -22, 278, 68, [pick(N, '#a05a36', '#5e4030'), pick(N, '#7a4226', '#453026')]); c.fill(); outline(c, 4);
    c.strokeStyle = 'rgba(60,34,18,.55)'; c.lineWidth = 3.4;
    [22, 42].forEach((py) => { c.beginPath(); c.moveTo(-216, py - 8); c.quadraticCurveTo(0, py + 16, 226, py - 14); c.stroke(); });
    c.fillStyle = '#c8323a'; c.beginPath(); c.moveTo(-262, -6); c.quadraticCurveTo(0, 22, 278, -22); c.lineTo(266, -2); c.quadraticCurveTo(0, 38, -246, 10); c.closePath(); c.fill(); outline(c, 2.5);
    // canopy (chhoi) with woven bands
    c.beginPath(); c.moveTo(-168, -8); c.quadraticCurveTo(-52, -138, 128, -8); c.closePath();
    c.fillStyle = LG(c, -168, -138, 128, -8, [pick(N, '#e2c184', '#7a6440'), pick(N, '#c9a25e', '#5e4c30')]); c.fill(); outline(c, 4);
    c.strokeStyle = 'rgba(110,78,36,.55)'; c.lineWidth = 3;
    for (let i = 0; i < 6; i += 1) { c.beginPath(); c.moveTo(-152 + i * 52, -12); c.quadraticCurveTo(-52, -122, 112 - i * 8, -12); c.stroke(); }
    c.fillStyle = '#5a3a24'; c.beginPath(); c.ellipse(126, -16, 15, 24, 0.2, 0, Math.PI * 2); c.fill();
    // mast + flag + lantern + oar + baskets
    c.strokeStyle = '#5a3a24'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(196, 8); c.lineTo(196, -148); c.stroke();
    flagWave(c, 196, -148, t, '#f0b43c', 58);
    if (N) { c.fillStyle = RG(c, 238, -52, 130, ['rgba(255,214,130,.65)', 'rgba(255,214,130,0)']); c.fillRect(108, -182, 260, 260); }
    rr(c, 222, -78, 34, 46, 8); c.fillStyle = N ? '#ffe9a8' : '#d8e2e8'; c.fill(); outline(c, 3);
    c.strokeStyle = '#5a3a24'; c.lineWidth = 8;
    c.beginPath(); c.moveTo(206, 36); c.lineTo(292, 104); c.stroke();
    c.fillStyle = '#8a6238'; c.beginPath(); c.ellipse(300, 112, 22, 11, 0.7, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
    basket(c, -196, 6, 92, '#6bbf59', 37);
    c.restore();
    // ripples around hull
    [0, 1].forEach((i) => {
      const p = ((t * 0.4 + i / 2) % 1);
      c.strokeStyle = `rgba(255,255,255,${0.45 * (1 - p)})`; c.lineWidth = 3;
      c.beginPath(); c.ellipse(1170, 724, 240 + p * 90, 15 + p * 8, 0, 0, Math.PI * 2); c.stroke();
    });
    // ghat steps + sign + palm + reeds
    for (let i = 0; i < 4; i += 1) {
      const sx = 84 + i * 28; const sy = 606 + i * 40; const sw = 344 - i * 50;
      c.fillStyle = pick(N, ['#c4b9a4', '#b8ac94', '#a89c84', '#98907a'][i], ['#5c5a52', '#54524c', '#4c4a44', '#44423e'][i]);
      c.fillRect(sx, sy, sw, 40); outline(c, 3);
      c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(sx, sy, sw, 6);
      speckles(c, 157 + i, 12, sx + 8, sy + 8, sw - 16, 26, 'rgba(60,50,36,.2)', 3.4);
    }
    c.fillStyle = pick(N, '#5a3a24', '#33291f'); c.fillRect(258, 496, 15, 200);
    signRich(c, 162, 424, 208, 62, 'নদীর ঘাট', '#17694e', '#ffffff', 42);
    palmRich(c, 1506, 776, 380, N, 15, -1);
    reeds(c, 520, 758, N, t, 11); reeds(c, 1460, 752, N, t, 14);
    clayPot(c, 620, 812, 68); basket(c, 720, 820, 116, '#f08a2e', 41);
    if (N) fireflies(c, t, 73);
  });
  foreL(c, () => foreFrame(c, N, 73));
}
function scenePalace(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 570, N, 57, 78); });
  gndL(c, () => {
    groundRich(c, N, 630, '#7fb060', '#33402e', { grass: true, seed: 79 });
    // formal garden path + lawn stripes
    c.fillStyle = 'rgba(255,255,255,.06)';
    for (let i = 0; i < 6; i += 2) c.fillRect(i * 280 - 60, 634, 140, WH - 634);
    c.fillStyle = LG(c, 0, 654, 0, WH, [pick(N, '#e2d2ae', '#6a6050'), pick(N, '#c9b48a', '#4e463c')]);
    c.beginPath(); c.moveTo(706, 654); c.lineTo(894, 654); c.lineTo(986, WH + 30); c.lineTo(614, WH + 30); c.closePath(); c.fill();
    c.strokeStyle = pick(N, '#b3262e', '#6e2a30'); c.lineWidth = 6;
    c.beginPath(); c.moveTo(706, 654); c.lineTo(614, WH + 30); c.moveTo(894, 654); c.lineTo(986, WH + 30); c.stroke();
    speckles(c, 163, 44, 660, 690, 280, 190, 'rgba(100,76,44,.18)', 4);
  });
  midL(c, () => {
    treeRich(c, 164, 652, 110, N, 43); treeRich(c, 1438, 652, 110, N, 47);
    const wall = pick(N, '#f3d9c8', '#8a6f72'); const trim = pick(N, '#c2557a', '#7a4a52');
    wallBox(c, 300, 436, 118, 218, wall, N); wallBox(c, 1182, 436, 118, 218, wall, N);
    wallBox(c, 386, 348, 828, 306, wall, N);
    c.fillStyle = trim; c.fillRect(366, 326, 868, 26); outline(c, 3.5);
    c.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 21; i += 1) { c.save(); c.translate(392 + i * 40, 339); c.rotate(Math.PI / 4); c.fillRect(-6, -6, 12, 12); c.restore(); }
    domeRich(c, 359, 440, 64, trim, N); domeRich(c, 1241, 440, 64, trim, N);
    domeRich(c, 800, 352, 132, trim, N);
    flagWave(c, 800, 128, t, '#c2557a', 68);
    [452, 574, 960, 1082].forEach((x) => winRich(c, x, 402, 68, 106, N, { arch: true, curtain: 'rgba(194,85,122,.75)' }));
    [452, 574, 960, 1082].forEach((x) => winRich(c, x, 542, 68, 84, N, { arch: true }));
    winRich(c, 326, 486, 66, 98, N, { arch: true }); winRich(c, 1208, 486, 66, 98, N, { arch: true });
    // portico columns + balcony
    [676, 908].forEach((cx) => {
      c.fillStyle = LG(c, cx, 452, cx + 30, 452, [shade(wall, 1.1), shade(wall, 0.82)]);
      c.fillRect(cx, 452, 30, 202); outline(c, 3);
      c.fillStyle = trim; c.fillRect(cx - 7, 442, 44, 16); outline(c, 2.5); c.fillRect(cx - 7, 642, 44, 14); outline(c, 2.5);
    });
    rr(c, 660, 424, 280, 24, 7); c.fillStyle = trim; c.fill(); outline(c, 3);
    c.strokeStyle = bgInk; c.lineWidth = 2.8;
    for (let i = 0; i < 13; i += 1) { c.beginPath(); c.moveTo(676 + i * 21, 424); c.lineTo(676 + i * 21, 398); c.stroke(); }
    c.beginPath(); c.moveTo(668, 398); c.lineTo(932, 398); c.stroke();
    doorRich(c, 726, 500, 148, 154, '#5a3a24', true);
    signRich(c, 662, 366, 276, 56, 'রাজবাড়ি', trim, '#ffffff', 44);
    // fountain (left) with animated arcs
    const fx = 420; const fy = 716;
    softShadow(c, fx, fy + 26, 128, 0.24);
    c.beginPath(); c.ellipse(fx, fy + 8, 126, 27, 0, 0, Math.PI * 2);
    c.fillStyle = pick(N, '#d8cfc0', '#6a655c'); c.fill(); outline(c, 3.5);
    c.beginPath(); c.ellipse(fx, fy, 108, 21, 0, 0, Math.PI * 2);
    c.fillStyle = pick(N, '#79c2e0', '#2a4a72'); c.fill(); outline(c, 2.5);
    c.fillStyle = pick(N, '#c9bda6', '#5c574e'); c.fillRect(fx - 13, fy - 76, 26, 76); outline(c, 3);
    c.beginPath(); c.ellipse(fx, fy - 78, 52, 13, 0, 0, Math.PI * 2); c.fill(); outline(c, 3);
    c.strokeStyle = N ? 'rgba(190,220,250,.75)' : 'rgba(160,215,245,.9)'; c.lineWidth = 4; c.lineCap = 'round';
    [-1, -0.45, 0.45, 1].forEach((dir, i) => {
      const reach = 66 + Math.sin(t * 3 + i * 1.4) * 7;
      c.beginPath(); c.moveTo(fx, fy - 96);
      c.quadraticCurveTo(fx + dir * reach * 0.6, fy - 138, fx + dir * reach, fy - 4); c.stroke();
    });
    c.beginPath(); c.moveTo(fx, fy - 96); c.lineTo(fx, fy - 132 - Math.sin(t * 4) * 5); c.stroke();
    // hedges + flower beds + lamps
    bushRich(c, 1160, 712, 76, N, 49, '#e87aa8'); bushRich(c, 250, 716, 66, N, 51, null);
    flowerBed(c, 540, 724, 190, N, 15); flowerBed(c, 880, 724, 190, N, 17);
    lampRich(c, 580, 736, N, 196); lampRich(c, 1026, 736, N, 196);
    if (N) fireflies(c, t, 79);
  });
  foreL(c, () => foreFrame(c, N, 79, false));
}
function sceneStation(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farSkyline(c, 520, N, 23); });
  gndL(c, () => {
    // platform surface (characters stand here)
    groundRich(c, N, 684, '#b9b2a6', '#4c4a46', { seed: 83 });
    c.strokeStyle = N ? 'rgba(0,0,0,.3)' : 'rgba(100,92,80,.42)'; c.lineWidth = 3;
    for (let i = 0; i <= 10; i += 1) { const bx = -160 + i * 192; c.beginPath(); c.moveTo(800 + (bx - 800) * 0.52, 688); c.lineTo(bx, WH + 30); c.stroke(); }
    [742, 826].forEach((y) => { c.beginPath(); c.moveTo(-120, y); c.lineTo(WW + 120, y); c.stroke(); });
    c.fillStyle = '#f0b43c'; c.fillRect(-120, 692, WW + 240, 11);
    c.fillStyle = 'rgba(40,36,30,.55)';
    for (let i = 0; i < 40; i += 1) c.fillRect(i * 44 - 20, 692, 22, 11);
  });
  midL(c, () => {
    // canopy roof on pillars
    c.fillStyle = pick(N, '#9fb2c4', '#3d4654');
    c.beginPath(); c.moveTo(-90, 252); c.lineTo(WW + 90, 252); c.lineTo(WW + 40, 196); c.lineTo(-40, 196); c.closePath(); c.fill(); outline(c, 3.5);
    c.strokeStyle = 'rgba(50,60,74,.4)'; c.lineWidth = 3;
    for (let x = -40; x < WW + 60; x += 92) { c.beginPath(); c.moveTo(x, 200); c.lineTo(x - 22, 248); c.stroke(); }
    c.fillStyle = pick(N, '#237a54', '#1e5c46'); c.fillRect(-90, 248, WW + 180, 17); outline(c, 3);
    [170, 760, 1350].forEach((x) => {
      c.fillStyle = pick(N, '#5a4636', '#33291f'); c.fillRect(x, 265, 20, 430); outline(c, 2.5);
      c.strokeStyle = pick(N, '#5a4636', '#33291f'); c.lineWidth = 9;
      c.beginPath(); c.moveTo(x + 10, 330); c.lineTo(x - 54, 268); c.moveTo(x + 10, 330); c.lineTo(x + 74, 268); c.stroke();
    });
    signRich(c, 586, 282, 428, 74, 'রেলস্টেশন', '#14503c', '#ffffff', 58);
    wallClock(c, 1236, 322, 48, t);
    // train
    const ty = 462;
    softShadow(c, 800, ty + 222, 760, 0.3);
    rr(c, 52, ty, 1096, 172, 24); c.fillStyle = LG(c, 52, ty, 52, ty + 172, [pick(N, '#2e9a6a', '#1e5c46'), pick(N, '#1e6e4c', '#14402e')]); c.fill(); outline(c, 4);
    c.fillStyle = '#d23b3f'; c.fillRect(52, ty + 116, 1096, 27);
    c.fillStyle = 'rgba(255,255,255,.24)'; c.fillRect(52, ty + 8, 1096, 13);
    for (let i = 0; i < 8; i += 1) {
      const wx = 104 + i * 128;
      rr(c, wx, ty + 34, 88, 64, 11);
      c.fillStyle = N ? '#f7cd7e' : '#a8d4ea';
      c.fill(); outline(c, 3);
      c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(wx + 7, ty + 41, 20, 50);
      if (i % 3 === 1) { // passenger silhouette
        c.fillStyle = 'rgba(52,40,34,.75)';
        c.beginPath(); c.arc(wx + 44, ty + 66, 15, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(wx + 44, ty + 104, 23, 15, 0, Math.PI, 0); c.fill();
      }
      c.strokeStyle = 'rgba(42,29,20,.5)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(wx + 44, ty + 36); c.lineTo(wx + 44, ty + 96); c.stroke();
    }
    // locomotive
    rr(c, 1148, ty - 30, 336, 202, 26); c.fillStyle = LG(c, 1148, ty - 30, 1148, ty + 172, [pick(N, '#c8323a', '#7a2a30'), pick(N, '#9e242c', '#5e1f24')]); c.fill(); outline(c, 4);
    rr(c, 1190, ty + 4, 124, 80, 11);
    c.fillStyle = N ? '#ffe6a8' : '#cfeaf8'; c.fill(); outline(c, 3.5);
    c.fillStyle = '#f0b43c'; c.fillRect(1148, ty + 116, 336, 27);
    if (N) { c.fillStyle = RG(c, 1458, ty + 118, 150, ['rgba(255,230,160,.7)', 'rgba(255,230,160,0)']); c.fillRect(1308, ty - 32, 300, 300); }
    c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(1458, ty + 118, 17, 0, Math.PI * 2); c.fill(); outline(c, 3);
    c.fillStyle = '#33383f'; rr(c, 1306, ty - 74, 54, 48, 8); c.fill(); outline(c, 3);
    steam(c, 1333, ty - 84, t, 1.7);
    // wheels + track bed
    c.fillStyle = '#23272e';
    [180, 430, 700, 970, 1230, 1406].forEach((x) => { c.beginPath(); c.arc(x, ty + 188, 31, 0, Math.PI * 2); c.fill(); c.fillStyle = '#6e7a84'; c.beginPath(); c.arc(x, ty + 188, 11, 0, Math.PI * 2); c.fill(); c.fillStyle = '#23272e'; });
    c.fillStyle = pick(N, '#6e6257', '#33302c'); c.fillRect(-120, ty + 204, WW + 240, 30);
    speckles(c, 167, 90, -80, ty + 208, WW + 160, 22, 'rgba(0,0,0,.3)', 4.4);
    c.strokeStyle = '#c8ccd2'; c.lineWidth = 6; c.beginPath(); c.moveTo(-120, ty + 216); c.lineTo(WW + 120, ty + 216); c.stroke();
    c.fillStyle = '#5a4636';
    for (let x = -60; x < WW + 80; x += 84) c.fillRect(x, ty + 220, 46, 11);
    // signal, bench, luggage
    c.strokeStyle = '#33383f'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(1546, 692); c.lineTo(1546, 486); c.stroke();
    rr(c, 1518, 408, 56, 88, 11); c.fillStyle = '#22262c'; c.fill(); outline(c, 3.5);
    const sigOn = Math.sin(t * 2.2) > 0;
    if (N || sigOn) { c.fillStyle = RG(c, 1546, sigOn ? 434 : 470, 54, [`rgba(${sigOn ? '255,80,80' : '80,255,150'},.55)`, 'rgba(0,0,0,0)']); c.fillRect(1492, 380, 108, 144); }
    c.fillStyle = sigOn ? '#ff4040' : '#5e1f1f'; c.beginPath(); c.arc(1546, 434, 14, 0, Math.PI * 2); c.fill();
    c.fillStyle = sigOn ? '#1e5c46' : '#37e08a'; c.beginPath(); c.arc(1546, 470, 14, 0, Math.PI * 2); c.fill();
    bench(c, 120, 622, 290);
    crate(c, 1290, 612, 92); sack(c, 1436, 706, 96, '#a89a7e');
    rr(c, 470, 646, 104, 62, 12); c.fillStyle = '#7a4a6a'; c.fill(); outline(c, 3.5);
    c.strokeStyle = '#4a2e40'; c.lineWidth = 6; c.beginPath(); c.moveTo(496, 646); c.quadraticCurveTo(522, 618, 548, 646); c.stroke();
    lampRich(c, 700, 700, N, 200);
  });
  foreL(c, () => foreFrame(c, N, 83, false));
}
function sceneWedding(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 572, N, 59, 76); });
  gndL(c, () => {
    groundRich(c, N, 630, '#d9c9a8', '#4c4438', { seed: 89 });
    c.fillStyle = LG(c, 0, 646, 0, WH, [pick(N, '#d8404a', '#7a2a30'), pick(N, '#b3262e', '#5e1f24')]);
    c.beginPath(); c.moveTo(706, 646); c.lineTo(894, 646); c.lineTo(988, WH + 30); c.lineTo(612, WH + 30); c.closePath(); c.fill();
    c.strokeStyle = '#e3bc55'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(706, 646); c.lineTo(612, WH + 30); c.moveTo(894, 646); c.lineTo(988, WH + 30); c.stroke();
    c.fillStyle = 'rgba(255,220,150,.5)';
    for (let i = 0; i < 7; i += 1) { c.save(); c.translate(800, 690 + i * 32); c.rotate(Math.PI / 4); const s = 9 + i * 2.2; c.fillRect(-s / 2, -s / 2, s, s); c.restore(); }
  });
  midL(c, () => {
    // striped pandal tents
    [[36, '#c2557a'], [1152, '#2a7bd0']].forEach(([x, col]) => {
      softShadow(c, x + 206, 662, 220, 0.26);
      c.beginPath(); c.moveTo(x, 654); c.lineTo(x + 62, 428); c.lineTo(x + 350, 428); c.lineTo(x + 412, 654); c.closePath();
      c.fillStyle = LG(c, x, 428, x + 412, 654, [shade(col, 1.12), shade(col, 0.84)]); c.fill(); outline(c, 4);
      c.save(); c.clip(); c.fillStyle = 'rgba(255,255,255,.5)';
      for (let i = 0; i < 5; i += 1) c.fillRect(x + 34 + i * 78, 428, 36, 226);
      c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x + 330, 428, 82, 226);
      c.restore();
      c.beginPath(); c.moveTo(x + 16, 432); c.lineTo(x + 206, 338); c.lineTo(x + 396, 432); c.closePath();
      c.fillStyle = LG(c, x, 338, x + 412, 432, [shade(col, 1.2), shade(col, 0.9)]); c.fill(); outline(c, 4);
      c.fillStyle = 'rgba(255,255,255,.45)';
      c.beginPath(); c.moveTo(x + 140, 380); c.lineTo(x + 206, 338); c.lineTo(x + 272, 380); c.lineTo(x + 240, 432); c.lineTo(x + 172, 432); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x + 132, 654); c.lineTo(x + 206, 502); c.lineTo(x + 280, 654); c.closePath();
      c.fillStyle = N ? '#f7d9a8' : '#f7ead2'; c.fill(); outline(c, 3.5);
      if (N) { c.fillStyle = RG(c, x + 206, 580, 170, ['rgba(255,214,130,.5)', 'rgba(255,214,130,0)']); c.fillRect(x + 36, 410, 340, 340); }
      flagWave(c, x + 206, 262, t, '#f0b43c', 58);
      stringLights(c, x + 30, 452, x + 382, 452, t + x, N);
    });
    palmRich(c, 478, 668, 268, N, 17, 1); palmRich(c, 1126, 668, 268, N, 19, -1);
    // gate arch with marigold garlands
    c.fillStyle = pick(N, '#8a4b2c', '#4d3424'); c.fillRect(556, 386, 28, 268); c.fillRect(1016, 386, 28, 268); outline(c, 3);
    c.beginPath(); c.moveTo(524, 404); c.quadraticCurveTo(800, 244, 1076, 404); c.lineTo(1076, 460);
    c.quadraticCurveTo(800, 310, 524, 460); c.closePath();
    c.fillStyle = LG(c, 524, 244, 1076, 460, [pick(N, '#d8404a', '#7a2a30'), pick(N, '#a82632', '#5e1f24')]); c.fill(); outline(c, 4);
    for (let i = 0; i <= 16; i += 1) {
      const p = i / 16; const gx = 540 + p * 520; const gy = 452 - Math.sin(p * Math.PI) * 112 + Math.sin(t * 2.4 + i) * 2.4;
      c.fillStyle = i % 2 ? '#f08a2e' : '#ffd34d';
      c.beginPath(); c.arc(gx, gy, 16, 0, Math.PI * 2); c.fill(); outline(c, 2.2);
      c.fillStyle = '#c96a1e'; c.beginPath(); c.arc(gx, gy, 6.5, 0, Math.PI * 2); c.fill();
      if (i % 2 === 0) { c.strokeStyle = 'rgba(60,120,60,.8)'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(gx, gy + 14); c.lineTo(gx, gy + 44); c.stroke(); c.fillStyle = '#f08a2e'; c.beginPath(); c.arc(gx, gy + 52, 10, 0, Math.PI * 2); c.fill(); }
    }
    signRich(c, 636, 288, 328, 68, 'বিয়েবাড়ি', '#8f0f22', '#ffe9a8', 54);
    stringLights(c, 250, 368, 556, 404, t, N); stringLights(c, 1044, 404, 1350, 368, t + 1.2, N);
    bunting(c, 448, 330, 1152, 330, t);
    flowerBed(c, 470, 696, 200, N, 19); flowerBed(c, 936, 696, 200, N, 23);
    clayPot(c, 620, 716, 62); clayPot(c, 986, 716, 62);
    if (N) fireflies(c, t, 89);
  });
  foreL(c, () => foreFrame(c, N, 89, false));
}
function sceneRooftop(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farSkyline(c, 616, N, 29); });
  gndL(c, () => {
    groundRich(c, N, 640, '#cbb9a0', '#5c554c', { seed: 97 });
    c.strokeStyle = N ? 'rgba(0,0,0,.3)' : 'rgba(120,100,76,.42)'; c.lineWidth = 3;
    for (let i = 0; i <= 10; i += 1) { const bx = -160 + i * 192; c.beginPath(); c.moveTo(800 + (bx - 800) * 0.52, 644); c.lineTo(bx, WH + 30); c.stroke(); }
    [706, 796].forEach((y) => { c.beginPath(); c.moveTo(-120, y); c.lineTo(WW + 120, y); c.stroke(); });
    // puddle with sky reflection
    c.fillStyle = N ? 'rgba(150,190,235,.34)' : 'rgba(170,220,245,.6)';
    c.beginPath(); c.ellipse(1150, 812, 132, 17, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = N ? 'rgba(247,241,212,.5)' : 'rgba(255,240,190,.7)'; c.fillRect(1106, 808, 88, 4);
  });
  midL(c, () => {
    // parapet wall
    c.fillStyle = LG(c, 0, 592, 0, 652, [pick(N, '#e0d2ba', '#6e6257'), pick(N, '#c4b096', '#554c42')]);
    c.fillRect(-90, 592, WW + 180, 60); outline(c, 3.5);
    c.fillStyle = pick(N, '#efe4cc', '#7d7264'); c.fillRect(-90, 584, WW + 180, 14); outline(c, 3);
    c.strokeStyle = 'rgba(100,84,62,.4)'; c.lineWidth = 2.6;
    for (let x = 30; x < WW; x += 150) { c.beginPath(); c.moveTo(x, 600); c.lineTo(x, 648); c.stroke(); }
    // pigeons on parapet
    [300, 356, 1240].forEach((px, i) => {
      const bob = Math.sin(t * 3.4 + i * 2.1) * 2;
      c.fillStyle = i === 1 ? '#8a929e' : '#6e7a88';
      c.beginPath(); c.ellipse(px, 572 + bob, 21, 15, -0.2, 0, Math.PI * 2); c.fill(); outline(c, 2.2);
      c.beginPath(); c.moveTo(px - 16, 566 + bob); c.lineTo(px - 38, 584 + bob); c.lineTo(px - 10, 580 + bob); c.closePath(); c.fill();
      c.fillStyle = '#3e6e6a'; c.beginPath(); c.arc(px + 18, 556 + bob, 10, 0, Math.PI * 2); c.fill(); outline(c, 2.2);
      c.fillStyle = '#e8e2d4'; c.beginPath(); c.moveTo(px + 27, 554 + bob); c.lineTo(px + 38, 558 + bob); c.lineTo(px + 27, 562 + bob); c.closePath(); c.fill();
      c.fillStyle = '#d23b3f'; c.beginPath(); c.arc(px + 21, 553 + bob, 2.4, 0, Math.PI * 2); c.fill();
    });
    // water tank
    softShadow(c, 240, 662, 130, 0.26);
    rr(c, 138, 436, 204, 218, 20); c.fillStyle = LG(c, 138, 436, 342, 436, ['#3c424a', '#23272e']); c.fill(); outline(c, 4);
    c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 4;
    [492, 556, 612].forEach((y) => { c.beginPath(); c.moveTo(142, y); c.lineTo(338, y); c.stroke(); });
    c.fillStyle = '#ffe9a8'; c.font = '800 46px "Hind Siliguri", sans-serif'; c.textAlign = 'center';
    c.fillText('ছাদ', 240, 532); c.textAlign = 'left';
    c.fillStyle = '#454b54'; rr(c, 206, 408, 68, 32, 9); c.fill(); outline(c, 3);
    c.strokeStyle = '#6e7a84'; c.lineWidth = 9; c.beginPath(); c.moveTo(342, 560); c.lineTo(396, 560); c.lineTo(396, 652); c.stroke();
    // antenna with blinking light
    c.strokeStyle = '#33383f'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(1406, 652); c.lineTo(1406, 356); c.stroke();
    c.lineWidth = 4.4;
    [396, 448, 500].forEach((y, i) => { c.beginPath(); c.moveTo(1406 - 76 + i * 17, y); c.lineTo(1406 + 76 - i * 17, y); c.stroke(); });
    const blink = Math.sin(t * 2.6) > 0.55;
    if (blink) { c.fillStyle = RG(c, 1406, 346, 44, ['rgba(255,80,80,.65)', 'rgba(255,80,80,0)']); c.fillRect(1362, 302, 88, 88); }
    c.fillStyle = blink ? '#ff4040' : '#7a2a30'; c.beginPath(); c.arc(1406, 346, 8, 0, Math.PI * 2); c.fill(); outline(c, 2.5);
    // clothesline + kite
    clothesline(c, 430, 428, 1170, 428, t, ['#d23b3f', '#f0b43c', '#2a7bd0', '#f4f1ea']);
    const kx = 1086 + Math.sin(t * 0.7) * 46; const ky = 168 + Math.cos(t * 0.92) * 24;
    c.strokeStyle = 'rgba(42,29,20,.45)'; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(kx, ky + 58); c.quadraticCurveTo(kx - 130, ky + 210, 902, 648); c.stroke();
    c.save(); c.translate(kx, ky); c.rotate(Math.sin(t * 1.35) * 0.17);
    c.beginPath(); c.moveTo(0, -56); c.lineTo(41, 0); c.lineTo(0, 66); c.lineTo(-41, 0); c.closePath();
    c.fillStyle = LG(c, -41, -56, 41, 66, ['#f7c94c', '#e09a2b']); c.fill(); outline(c, 3.5);
    c.beginPath(); c.moveTo(0, -56); c.lineTo(41, 0); c.lineTo(0, 0); c.closePath(); c.fillStyle = '#d23b3f'; c.fill();
    c.beginPath(); c.moveTo(0, 66); c.lineTo(-41, 0); c.lineTo(0, 0); c.closePath(); c.fillStyle = '#2a7bd0'; c.fill();
    c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath(); c.moveTo(0, -56); c.lineTo(0, 66); c.moveTo(-41, 0); c.lineTo(41, 0); c.stroke();
    c.restore();
    // tail bows
    for (let i = 0; i < 4; i += 1) {
      const bx = kx - 14 - i * 26 + Math.sin(t * 2.2 + i) * 7; const by = ky + 76 + i * 30;
      c.fillStyle = ['#d23b3f', '#37a043', '#f0b43c', '#c27bd8'][i];
      c.beginPath(); c.moveTo(bx - 11, by - 7); c.lineTo(bx + 11, by + 7); c.lineTo(bx + 11, by - 7); c.lineTo(bx - 11, by + 7); c.closePath(); c.fill();
    }
    plantPot(c, 492, 714, 96); plantPot(c, 646, 722, 78); plantPot(c, 1086, 718, 88);
    stringLights(c, 356, 330, 760, 300, t, N);
    catSit(c, 1286, 592, '#4a4038');
    if (N) fireflies(c, t, 97);
  });
  foreL(c, () => foreFrame(c, N, 97, false));
}
function scenePlayground(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 560, N, 61, 92); });
  gndL(c, () => {
    groundRich(c, N, 566, '#7fbc52', '#2f4a2a', { grass: true, seed: 101 });
    // mowing stripes in perspective
    c.fillStyle = 'rgba(255,255,255,.07)';
    for (let i = 0; i < 6; i += 2) {
      c.beginPath();
      c.moveTo(800 + (i * 290 - 800) * 0.62, 570); c.lineTo(800 + ((i + 1) * 290 - 800) * 0.62, 570);
      c.lineTo((i + 1) * 290 - 60, WH + 30); c.lineTo(i * 290 - 60, WH + 30); c.closePath(); c.fill();
    }
    // pitch markings
    c.strokeStyle = 'rgba(255,255,255,.88)'; c.lineWidth = 7;
    c.beginPath(); c.ellipse(800, 772, 310, 78, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(800, 620); c.lineTo(800, WH + 20); c.stroke();
    c.fillRect(-90, 614, WW + 180, 7);
    c.fillStyle = 'rgba(255,255,255,.88)'; c.beginPath(); c.arc(800, 772, 9, 0, Math.PI * 2); c.fill();
    speckles(c, 173, 60, -60, 640, WW + 120, 240, N ? 'rgba(255,255,255,.05)' : 'rgba(40,80,30,.14)', 4);
  });
  midL(c, () => {
    treeRich(c, 116, 600, 122, N, 53); treeRich(c, 1492, 600, 122, N, 57);
    // distant school block
    wallBox(c, 1246, 428, 264, 140, pick(N, '#e8d9b8', '#6e6252'), N);
    roofTin(c, 1246, 428, 264, 52, pick(N, '#b3563c', '#5e3a30'), N);
    [1280, 1372].forEach((x) => winRich(c, x, 466, 56, 66, N, {}));
    // goal post with net
    softShadow(c, 800, 656, 280, 0.2);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2.6;
    for (let i = 1; i < 11; i += 1) { c.beginPath(); c.moveTo(556 + i * 49, 424); c.lineTo(556 + i * 49 + (i - 5.5) * 4, 646); c.stroke(); }
    for (let i = 1; i < 5; i += 1) { c.beginPath(); c.moveTo(556, 424 + i * 45); c.lineTo(1044, 424 + i * 45); c.stroke(); }
    c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = 20;
    c.beginPath(); c.moveTo(556, 648); c.lineTo(556, 420); c.lineTo(1044, 420); c.lineTo(1044, 648); c.stroke();
    c.strokeStyle = '#fbfbfb'; c.lineWidth = 14;
    c.beginPath(); c.moveTo(556, 648); c.lineTo(556, 420); c.lineTo(1044, 420); c.lineTo(1044, 648); c.stroke();
    c.fillStyle = '#5a4636'; c.fillRect(296, 492, 15, 140);
    signRich(c, 176, 428, 256, 62, 'খেলার মাঠ', '#17694e', '#ffffff', 44);
    flagWave(c, 1336, 438, t, '#f0b43c', 66);
    bunting(c, 150, 470, 556, 430, t); bunting(c, 1044, 430, 1336, 452, t + 1);
    bench(c, 176, 668, 300);
    // bouncing ball
    const bb = Math.abs(Math.sin(t * 2.7));
    c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(1186, 814, 36 - bb * 13, 8.5, 0, 0, Math.PI * 2); c.fill();
    const by = 780 - bb * 98;
    c.beginPath(); c.arc(1186, by, 35, 0, Math.PI * 2);
    c.fillStyle = LG(c, 1151, by - 35, 1221, by + 35, ['#ffffff', '#d8dde2']); c.fill(); outline(c, 3.5);
    c.fillStyle = '#22262c';
    [[0, 0], [-21, -15], [21, -15], [-17, 19], [17, 19]].forEach(([dx, dy]) => { c.beginPath(); c.arc(1186 + dx, by + dy, 8.5, 0, Math.PI * 2); c.fill(); });
    // kit bag + water bottle
    rr(c, 1330, 760, 118, 58, 16); c.fillStyle = '#2a5a9a'; c.fill(); outline(c, 3.5);
    c.fillStyle = '#f0b43c'; c.fillRect(1330, 782, 118, 13);
    rr(c, 1472, 752, 26, 62, 9); c.fillStyle = '#7cc0e8'; c.fill(); outline(c, 3);
    if (N) { lampRich(c, 420, 700, true, 230); lampRich(c, 1180, 700, true, 230); fireflies(c, t, 101); }
    fallingLeaves(c, t, N, 101);
  });
  foreL(c, () => foreFrame(c, N, 101));
}
function sceneCity(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farSkyline(c, 622, N, 31); });
  gndL(c, () => {
    // sidewalk + road foreground
    c.fillStyle = LG(c, 0, 622, 0, 712, [pick(N, '#c9c2b4', '#5c5a54'), pick(N, '#a89e8c', '#44423e')]);
    c.fillRect(-120, 622, WW + 240, 90);
    c.strokeStyle = N ? 'rgba(0,0,0,.3)' : 'rgba(110,100,84,.45)'; c.lineWidth = 3;
    for (let x = -40; x < WW + 80; x += 168) { c.beginPath(); c.moveTo(x, 626); c.lineTo(x - 18, 708); c.stroke(); }
    c.fillStyle = LG(c, 0, 712, 0, WH + 30, [pick(N, '#6e6e74', '#33363e'), pick(N, '#4e4e54', '#26282e')]);
    c.fillRect(-120, 712, WW + 240, WH - 712 + 60);
    c.fillStyle = pick(N, '#d8d2c2', '#6a6e78'); c.fillRect(-120, 712, WW + 240, 8);
    c.fillStyle = N ? 'rgba(255,240,190,.8)' : '#f2e9c8';
    for (let i = 0; i < 11; i += 1) { rr(c, i * 156 - 30, 800, 88, 11, 5); c.fill(); }
    speckles(c, 179, 90, -80, 728, WW + 160, 150, 'rgba(0,0,0,.22)', 3.8);
    // zebra crossing left
    c.fillStyle = 'rgba(248,248,248,.82)';
    for (let i = 0; i < 4; i += 1) { c.save(); c.translate(150 + i * 62, 806); c.transform(1, 0, -0.24, 1, 0, 0); c.fillRect(-19, -72, 38, 144); c.restore(); }
  });
  midL(c, () => {
    // mid buildings with shopfronts + Bangla signs
    const blocks = [
      [36, 300, 330, '#d9c4a8', 'হোটেল', '#c8323a'], [392, 238, 356, '#b8c9d9', 'ফার্মেসি', '#17694e'],
      [776, 272, 330, '#e3d3b8', 'বইঘর', '#2a5a9a'], [1132, 222, 368, '#c9b8cc', 'মোবাইল', '#6d3f5c'],
    ];
    blocks.forEach(([x, top, w, col, label, signCol], bi) => {
      const base = 648; const wall = N ? shade(col, 0.52) : col;
      wallBox(c, x, top, w, base - top, wall, N);
      c.fillStyle = shade(wall, 0.82); c.fillRect(x - 8, top - 16, w + 16, 18); outline(c, 3);
      // windows grid
      for (let wy = top + 34; wy < base - 150; wy += 74) {
        for (let wx = x + 26; wx < x + w - 60; wx += 82) {
          const lit = N && ((wx * 7 + wy * 13 + bi) % 5 !== 0);
          rr(c, wx, wy, 54, 58, 6);
          c.fillStyle = lit ? '#f7cd7e' : '#a8d4ea';
          c.fill(); outline(c, 2.6);
          c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(wx + 5, wy + 5, 15, 48);
          c.strokeStyle = 'rgba(42,29,20,.45)'; c.lineWidth = 2.6;
          c.beginPath(); c.moveTo(wx + 27, wy + 3); c.lineTo(wx + 27, wy + 55); c.stroke();
          if (bi % 2 === 0 && wy === top + 34) { c.fillStyle = '#5a4636'; c.fillRect(wx - 4, wy + 58, 62, 9); }
        }
      }
      // shopfront
      c.fillStyle = N ? 'rgba(255,214,130,.9)' : 'rgba(190,225,242,.92)';
      rr(c, x + 22, base - 118, w - 44, 96, 8); c.fill(); outline(c, 3.5);
      c.strokeStyle = 'rgba(42,29,20,.5)'; c.lineWidth = 3.4;
      for (let i = 1; i < 4; i += 1) { c.beginPath(); c.moveTo(x + 22 + (w - 44) * i / 4, base - 116); c.lineTo(x + 22 + (w - 44) * i / 4, base - 24); c.stroke(); }
      if (N) { c.fillStyle = RG(c, x + w / 2, base - 70, w * 0.62, ['rgba(255,214,130,.42)', 'rgba(255,214,130,0)']); c.fillRect(x - 40, base - 190, w + 80, 240); }
      // awning + sign
      for (let i = 0; i < 6; i += 1) {
        c.beginPath();
        c.moveTo(x + 12 + (w - 24) * i / 6, base - 132); c.lineTo(x + 12 + (w - 24) * (i + 1) / 6, base - 132);
        c.lineTo(x + 2 + (w - 4) * (i + 1) / 6, base - 104); c.lineTo(x + 2 + (w - 4) * i / 6, base - 104); c.closePath();
        c.fillStyle = i % 2 ? pick(N, '#f4f1ea', '#8a8fa0') : shade(signCol, N ? 0.8 : 1); c.fill(); outline(c, 2);
      }
      signRich(c, x + w / 2 - 88, base - 152, 176, 44, label, signCol, '#ffffff', 32);
    });
    // rooftop billboard (readable above heads)
    c.fillStyle = '#4a4238'; c.fillRect(884, 196, 13, 60); c.fillRect(1010, 196, 13, 60);
    signRich(c, 800, 118, 308, 82, 'ঢাকা শহর', '#c8323a', '#ffe9a8', 54);
    wires(c, [[330, 664, 150], [1260, 664, 150]], N, t);
    // street trees in planters + lamps + traffic light
    [330, 800].forEach((x, i) => {
      rr(c, x - 52, 640, 104, 52, 8); c.fillStyle = pick(N, '#a8763e', '#4d3a28'); c.fill(); outline(c, 3.5);
      treeRich(c, x, 646, 82, N, 59 + i * 4);
    });
    lampRich(c, 700, 692, N, 252); lampRich(c, 1500, 692, N, 252);
    // traffic light
    c.strokeStyle = '#33383f'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(96, 700); c.lineTo(96, 470); c.lineTo(196, 470); c.stroke();
    rr(c, 168, 470, 56, 118, 12); c.fillStyle = '#22262c'; c.fill(); outline(c, 3.5);
    const phase = Math.floor(t / 2.4) % 3;
    ['#ff4040', '#ffd34d', '#37e08a'].forEach((col, i) => {
      c.fillStyle = i === phase ? col : shade(col, 0.34);
      c.beginPath(); c.arc(196, 498 + i * 36, 14, 0, Math.PI * 2); c.fill();
      if (i === phase && N) { c.fillStyle = RG(c, 196, 498 + i * 36, 52, [`rgba(255,230,160,.5)`, 'rgba(255,230,160,0)']); c.fillRect(144, 446 + i * 36, 104, 104); }
    });
    rickshawRich(c, 1296, 858, N, t);
    // CNG auto-rickshaw left foreground-ish
    const ax = 372; const ay = 858;
    softShadow(c, ax, ay + 6, 150, 0.28);
    c.fillStyle = '#23272e';
    [ax - 92, ax + 88].forEach((wx) => { c.beginPath(); c.arc(wx, ay - 36, 36, 0, Math.PI * 2); c.fill(); c.fillStyle = '#8a929e'; c.beginPath(); c.arc(wx, ay - 36, 14, 0, Math.PI * 2); c.fill(); c.fillStyle = '#23272e'; });
    c.beginPath(); c.moveTo(ax - 138, ay - 44); c.quadraticCurveTo(ax - 146, ay - 168, ax - 62, ay - 188);
    c.lineTo(ax + 66, ay - 188); c.quadraticCurveTo(ax + 140, ay - 172, ax + 138, ay - 44);
    c.quadraticCurveTo(ax, ay - 24, ax - 138, ay - 44); c.closePath();
    c.fillStyle = LG(c, ax - 146, ay - 188, ax + 140, ay - 30, [pick(N, '#37a86a', '#1e5c46'), pick(N, '#237a4c', '#14402e')]); c.fill(); outline(c, 4);
    rr(c, ax - 104, ay - 176, 150, 92, 14);
    c.fillStyle = N ? '#ffe6a8' : '#cfeaf8'; c.fill(); outline(c, 3.5);
    rr(c, ax + 60, ay - 168, 58, 78, 12); c.fillStyle = N ? '#ffe6a8' : '#a8d4ea'; c.fill(); outline(c, 3.5);
    c.fillStyle = '#f0b43c'; c.fillRect(ax - 140, ay - 78, 280, 17);
    if (N) { c.fillStyle = RG(c, ax + 142, ay - 96, 120, ['rgba(255,230,160,.65)', 'rgba(255,230,160,0)']); c.fillRect(ax + 22, ay - 216, 240, 240); }
    c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(ax + 138, ay - 96, 14, 0, Math.PI * 2); c.fill(); outline(c, 3);
    if (N) fireflies(c, t, 103);
  });
  foreL(c, () => foreFrame(c, N, 103, false));
}
// বৃদ্ধাশ্রম — one-storey home with a pillared veranda, ramp, benches and a
// sign board; the গ্রামের গল্প model's signature payoff location.
function sceneOldAge(c, N, t, warm) {
  farL(c, () => { sky(c, N, warm, t); farTreeline(c, 566, N, 31, 96); });
  gndL(c, () => groundRich(c, N, 626, '#b9cf9a', '#4c5a44', { pathX: 800, pathW: 150, grass: true, seed: 31 }));
  midL(c, () => {
    treeRich(c, 150, 656, 124, N, 33, { flowers: '#e87aa8' });
    palmRich(c, 1466, 660, 380, N, 35, -1);
    // main building
    wallBox(c, 420, 330, 760, 318, pick(N, '#f0e2c4', '#7a6a52'), N);
    roofTin(c, 420, 330, 760, 104, pick(N, '#b5523c', '#6e3a2e'), N);
    signRich(c, 800 - 170, 238, 340, 66, 'বৃদ্ধাশ্রম', '#17694e', '#ffffff', 46);
    flagWave(c, 452, 330, t, '#1f8a4c', 66);
    // windows with warm light at night
    [492, 640, 880, 1028].forEach((wx, i) => winRich(c, wx, 396, 96, 104, N, { bars: i % 2 === 0 }));
    // veranda: slab roof on pillars across the front
    c.fillStyle = pick(N, '#8a5a36', '#4d3a28'); c.fillRect(448, 528, 704, 18); outline(c, 3);
    [478, 640, 940, 1102].forEach((px) => {
      rr(c, px, 546, 26, 118, 6); c.fillStyle = pick(N, '#fbf7ec', '#9a8a72'); c.fill(); outline(c, 3);
    });
    doorRich(c, 744, 452, 112, 196, '#5a3a24', true);
    // wheelchair ramp + steps to the veranda
    c.beginPath(); c.moveTo(716, 664); c.lineTo(884, 664); c.lineTo(940, 726); c.lineTo(660, 726); c.closePath();
    c.fillStyle = pick(N, '#c9b18c', '#6b5f4c'); c.fill(); outline(c, 3);
    c.strokeStyle = pick(N, '#7a6a52', '#453a2e'); c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(692, 640); c.lineTo(648, 716); c.moveTo(908, 640); c.lineTo(952, 716); c.stroke();
    // benches + flower beds + pots
    [[300, 692], [1180, 692]].forEach(([bx, by]) => {
      softShadow(c, bx + 90, by + 34, 110, 0.2);
      rr(c, bx, by - 34, 180, 16, 6); c.fillStyle = '#8a5a36'; c.fill(); outline(c, 3);
      rr(c, bx, by, 180, 15, 6); c.fillStyle = '#a8763e'; c.fill(); outline(c, 3);
      c.fillStyle = '#5a3a24'; c.fillRect(bx + 14, by + 15, 13, 30); c.fillRect(bx + 153, by + 15, 13, 30);
      c.fillRect(bx + 14, by - 34, 11, 34); c.fillRect(bx + 155, by - 34, 11, 34);
    });
    flowerBed(c, 430, 700, 240, N, 37); flowerBed(c, 950, 700, 240, N, 39);
    plantPot(c, 660, 664, 66, N); plantPot(c, 900, 664, 66, N);
    bushRich(c, 356, 668, 66, N, 41, '#f2b13c'); bushRich(c, 1268, 668, 70, N, 43, null);
    fence(c, 60, 700, 260, N, 'bamboo'); fence(c, 1280, 700, 260, N, 'bamboo');
    if (N) { lampRich(c, 800, 726, true, 210); fireflies(c, t, 31); }
    fallingLeaves(c, t, N, 31);
  });
  foreL(c, () => foreFrame(c, N, 31));
}
function sceneBlank(c, N, t, opts) {
  const col = opts.color || '#e9e1cf';
  c.fillStyle = LG(c, 0, 0, 0, WH, [shade(col, 1.1), col, shade(col, 0.88)]);
  c.fillRect(-90, -60, WW + 180, WH + 120);
  c.fillStyle = 'rgba(255,255,255,.16)';
  c.beginPath(); c.ellipse(800, 380, 620, 330, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(120,96,64,.09)'; c.beginPath();
  for (let x = 70; x < WW; x += 150) for (let y = 70; y < WH; y += 150) { c.moveTo(x + ((y / 150) % 2) * 75 + 5, y); c.arc(x + ((y / 150) % 2) * 75, y, 5, 0, Math.PI * 2); }
  c.fill();
  softShadow(c, 800, GROUND + 8, 420, 0.13);
}

const PAINTERS = {
  living: sceneLiving, bedroom: sceneBedroom, kitchen: sceneKitchen, dining: sceneDining,
  shop: sceneShop, school: sceneSchool, hospital: sceneHospital, office: sceneOffice,
  yard: sceneYard, hut: sceneHut, road: sceneRoad, field: sceneField, pond: scenePond,
  market: sceneMarket, haat: sceneHaat, graveyard: sceneGraveyard, mosque: sceneMosque,
  madrasa: sceneMadrasa, teastall: sceneTeastall, ghat: sceneGhat, palace: scenePalace,
  station: sceneStation, wedding: sceneWedding, rooftop: sceneRooftop,
  playground: scenePlayground, city: sceneCity, oldage: sceneOldAge,
};
export function drawBg(c, id, night, opts = {}) {
  PAR = Math.max(-34, Math.min(34, opts.par || 0));
  const N = !!night; const T = opts.t || 0; const warm = !!opts.warm;
  if (id === 'blank' || !PAINTERS[id]) sceneBlank(c, N, T, opts);
  else PAINTERS[id](c, N, T, warm);
  PAR = 0;
  if (opts.style === 'horror') { c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,.55)'; c.fillRect(0, 0, WW, WH); c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgb(200,212,214)'; c.fillRect(0, 0, WW, WH); c.restore(); }
  if (opts.style === 'explainer') { c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(255,0,0,.12)'; c.fillRect(0, 0, WW, WH); c.restore(); }
  // গ্রামের গল্প: background sits slightly desaturated + warm behind the
  // sharp characters (the soft-focus blur itself is done by the caller
  // drawing a downscaled copy — see bgImgSoft in cartoon.js).
  if (opts.style === 'village') { c.save(); c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,.20)'; c.fillRect(0, 0, WW, WH); c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgb(255,246,228)'; c.fillRect(0, 0, WW, WH); c.restore(); }
  // gentle top light + floor falloff for depth (kept subtle over rich art)
  const g = LG(c, 0, 730, 0, WH, ['rgba(0,0,0,0)', 'rgba(0,0,0,.14)']);
  c.fillStyle = g; c.fillRect(0, 730, WW, WH - 730);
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
export const PARTICLES = { none: '—', dust: 'Dust motes (ধুলোকণা)', fireflies: 'Fireflies (জোনাকি)', rain: 'Rain (বৃষ্টি)', fog: 'Drifting fog (কুয়াশা)', snow: 'Winter mist specks (কুয়াশা-বিন্দু)', leaves: 'Falling leaves (ঝরা পাতা)', sparkle: 'Sparkle (ঝিকিমিকি)' };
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
