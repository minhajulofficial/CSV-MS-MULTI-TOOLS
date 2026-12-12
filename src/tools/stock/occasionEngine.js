// Occasion Studio engine (Stock Builder Phase 2). Every event from the
// site's microstock calendar maps to a visual theme (palette, motifs,
// greeting), rendered as card, social post, story, banner, poster, frame,
// seamless-style pattern, copy-space background or sticker sheet.
// All vector; text is live <text>.

import { makeRng, mix, luminance, fx } from './stockPalettes.js';
import { EVENTS_2026 } from '../../data/occasionEvents';

export const OCCASION_LAYOUTS = ['card', 'post', 'story', 'banner', 'poster', 'frame', 'pattern', 'copy space', 'stickers'];
// Fixed artboards for layouts with a standard shape (all ≥ 15MP).
export const OCCASION_SIZES = { card: [3500, 4900], post: [4000, 4000], story: [2900, 5156], banner: [6000, 2000], poster: [3200, 4800] };

// ---------------------------------------------------------------- themes
const T = (cols, bg, motifs, font = 'serif') => ({ cols, bg, motifs, font });
const THEMES = {
  christmas: T(['#C8102E', '#F4D35E', '#FFFFFF', '#2E7D32'], ['#0F3B2E', '#1B5E40'], ['snowflake', 'tree', 'ornament', 'star', 'gift', 'sparkle']),
  newyear: T(['#F4D35E', '#FFFFFF', '#E9C46A', '#B8C0FF'], ['#0B0F2A', '#24104A'], ['firework', 'star', 'confetti', 'sparkle', 'balloon']),
  love: T(['#E63946', '#FF8FAB', '#C9184A', '#FFFFFF'], ['#FFE3EA', '#FFC2D1'], ['heart', 'heart', 'sparkle', 'dot', 'flower']),
  eid: T(['#F4D35E', '#E9C46A', '#FFFFFF', '#2A9D8F'], ['#0E2A47', '#123B5E'], ['crescent', 'lantern', 'star', 'sparkle']),
  diwali: T(['#FFB703', '#FB8500', '#E63946', '#F4D35E'], ['#3A0D2B', '#5A1238'], ['diya', 'mandala', 'sparkle', 'dot']),
  halloween: T(['#FF7518', '#F4D35E', '#A855F7', '#FFFFFF'], ['#1A1027', '#2B1840'], ['pumpkin', 'bat', 'moon', 'star']),
  easter: T(['#F9A8C9', '#86D3B9', '#FFD978', '#B79CE5'], ['#F3F7E8', '#E6F4EA'], ['egg', 'flower', 'dot', 'egg']),
  family: T(['#F28482', '#F6BD60', '#84A59D', '#FFFFFF'], ['#FFF4EC', '#FDE2D8'], ['heart', 'flower', 'leaf', 'sparkle']),
  women: T(['#9B5DE5', '#F15BB5', '#FEE440', '#FFFFFF'], ['#F6EEFF', '#FDE6F4'], ['flower', 'heart', 'sparkle', 'leaf']),
  eco: T(['#2D6A4F', '#52B788', '#95D5B2', '#1B4332'], ['#EAF6EE', '#D8F3DC'], ['leaf', 'globe', 'drop', 'leaf', 'sun']),
  water: T(['#0077B6', '#00B4D8', '#90E0EF', '#FFFFFF'], ['#E0F4FB', '#CAF0F8'], ['drop', 'wave', 'drop', 'dot']),
  health: T(['#E63946', '#1D3557', '#A8DADC', '#FFFFFF'], ['#F1FAEE', '#E3F2F4'], ['ribbon', 'heart', 'plus', 'dot']),
  pink: T(['#E5487D', '#F9A8C9', '#FFFFFF', '#B91C5C'], ['#FFF0F5', '#FCE4EC'], ['ribbon', 'heart', 'flower', 'dot']),
  education: T(['#1D4ED8', '#F59E0B', '#EF4444', '#10B981'], ['#FFFBEB', '#FEF3C7'], ['book', 'pencil', 'cap', 'apple', 'star']),
  sale: T(['#FACC15', '#FFFFFF', '#EF4444', '#111111'], ['#111111', '#1F1F1F'], ['tag', 'percent', 'star', 'confetti'], 'bold'),
  cyber: T(['#22D3EE', '#A855F7', '#F472B6', '#FFFFFF'], ['#070B1F', '#141A3D'], ['tag', 'percent', 'sparkle', 'dot'], 'bold'),
  autumn: T(['#D9480F', '#F59F00', '#8C5A3C', '#FFF4E0'], ['#FFF4E0', '#FBE3C0'], ['maple', 'pumpkin', 'leaf', 'dot']),
  lunar: T(['#F4D35E', '#C8102E', '#FFFFFF', '#E9C46A'], ['#8B0000', '#B3001B'], ['lantern', 'sparkle', 'flower', 'dot']),
  holi: T(['#F72585', '#7209B7', '#4CC9F0', '#FFD60A'], ['#FFFFFF', '#FFF5FA'], ['splash', 'splash', 'dot', 'sparkle']),
  yoga: T(['#7B2CBF', '#E0AAFF', '#F4A261', '#FFFFFF'], ['#F8F1FF', '#EFE2FF'], ['lotus', 'sun', 'leaf', 'dot']),
  friends: T(['#FF6B6B', '#4ECDC4', '#FFD93D', '#1A535C'], ['#FFFBF0', '#E8F8F5'], ['heart', 'star', 'balloon', 'confetti']),
  pets: T(['#E76F51', '#F4A261', '#2A9D8F', '#264653'], ['#FFF7ED', '#FDEBD3'], ['paw', 'heart', 'paw', 'dot']),
  peace: T(['#1D4ED8', '#60A5FA', '#FFFFFF', '#FACC15'], ['#EFF6FF', '#DBEAFE'], ['dove', 'globe', 'heart', 'leaf']),
  space: T(['#FFFFFF', '#A5B4FC', '#F472B6', '#FDE68A'], ['#050816', '#1E1B4B'], ['planet', 'star', 'sparkle', 'dot']),
  travel: T(['#0EA5E9', '#F97316', '#FACC15', '#FFFFFF'], ['#E0F2FE', '#BAE6FD'], ['plane', 'globe', 'sun', 'cloud']),
  photo: T(['#111827', '#F59E0B', '#6B7280', '#FFFFFF'], ['#F9FAFB', '#E5E7EB'], ['camera', 'sparkle', 'dot', 'star']),
  labor: T(['#B91C1C', '#F59E0B', '#1F2937', '#FFFFFF'], ['#FEF3C7', '#FDE68A'], ['gear', 'star', 'gear', 'dot']),
  irish: T(['#15803D', '#22C55E', '#FACC15', '#FFFFFF'], ['#F0FDF4', '#DCFCE7'], ['shamrock', 'shamrock', 'star', 'dot']),
  kites: T(['#F97316', '#FACC15', '#EF4444', '#0EA5E9'], ['#E0F2FE', '#FFFFFF'], ['kite', 'sun', 'cloud', 'dot']),
  spring: T(['#F472B6', '#86EFAC', '#FDE047', '#A78BFA'], ['#F0FDF4', '#FFFFFF'], ['flower', 'leaf', 'flower', 'dot']),
  winter: T(['#FFFFFF', '#BAE6FD', '#93C5FD', '#E0F2FE'], ['#0C4A6E', '#1E3A8A'], ['snowflake', 'snowflake', 'sparkle', 'dot']),
  festive: T(['#F4D35E', '#E76F51', '#2A9D8F', '#FFFFFF'], ['#1D3557', '#264653'], ['gift', 'candle', 'star', 'confetti']),
  food: T(['#16A34A', '#F97316', '#EF4444', '#FACC15'], ['#FFFBEB', '#F7FEE7'], ['leaf', 'apple', 'dot', 'leaf']),
  fun: T(['#F97316', '#FACC15', '#22C55E', '#3B82F6'], ['#FFFFFF', '#FEF9C3'], ['confetti', 'star', 'balloon', 'sparkle']),
  tech: T(['#38BDF8', '#818CF8', '#FFFFFF', '#22D3EE'], ['#0B1120', '#172554'], ['globe', 'dot', 'sparkle', 'plane']),
  patriotic: T(['#B22234', '#FFFFFF', '#3C3B6E', '#FFFFFF'], ['#0A1F44', '#142B5C'], ['star', 'firework', 'flag', 'star'], 'bold'),
};

// Country colour sets for national days (main, light, second).
const FLAGS = {
  US: ['#B22234', '#FFFFFF', '#3C3B6E', '#0A1F44'], IN: ['#FF9933', '#FFFFFF', '#138808', '#000080'], CA: ['#D80621', '#FFFFFF', '#D80621', '#7A0010'],
  FR: ['#0055A4', '#FFFFFF', '#EF4135', '#0B2545'], GB: ['#012169', '#FFFFFF', '#C8102E', '#00133D'], CN: ['#DE2910', '#FFDE00', '#DE2910', '#7A0E06'], JP: ['#BC002D', '#FFFFFF', '#BC002D', '#2B0A12'],
};

const RULES = [
  [/christmas|boxing|kwanzaa/i, 'christmas'], [/new year/i, 'newyear'], [/valentine/i, 'love'], [/eid|ramadan/i, 'eid'],
  [/diwali/i, 'diwali'], [/halloween/i, 'halloween'], [/easter|pancake|mardi/i, 'easter'], [/mother|father|family|children|older persons|grandparent/i, 'family'],
  [/women|girl/i, 'women'], [/earth|environment|greenery|biological|wetlands|vegan/i, 'eco'], [/water|ocean/i, 'water'],
  [/breast cancer/i, 'pink'], [/health|nurse|aids|tobacco|braille|mental|cancer/i, 'health'], [/teacher|education|book|language|literacy/i, 'education'],
  [/black friday/i, 'sale'], [/cyber monday/i, 'cyber'], [/thanksgiving|harvest/i, 'autumn'], [/chinese new year|mid-autumn|lunar/i, 'lunar'],
  [/holi/i, 'holi'], [/yoga/i, 'yoga'], [/friendship|social media|telecommunication/i, 'friends'], [/cat day|dog day|animal|pet/i, 'pets'],
  [/peace|human rights|social justice|charity|luther king/i, 'peace'], [/space/i, 'space'], [/tourism/i, 'travel'], [/photograph/i, 'photo'],
  [/labor|labour|may day/i, 'labor'], [/patrick/i, 'irish'], [/sankranti|pongal/i, 'kites'], [/nowruz|equinox|spring/i, 'spring'],
  [/winter/i, 'winter'], [/food/i, 'food'], [/fool/i, 'fun'],
  [/independence|republic|flag|national day|canada day|bastille|memorial|veterans|remembrance|presidents|freedom|david/i, 'patriotic'],
];

const GREET = {
  christmas: 'Merry Christmas', newyear: 'Happy New Year', love: "Happy Valentine's Day", eid: 'Eid Mubarak', diwali: 'Happy Diwali',
  halloween: 'Happy Halloween', easter: 'Happy Easter', sale: 'Black Friday Sale', cyber: 'Cyber Monday Sale', lunar: 'Happy Lunar New Year',
  holi: 'Happy Holi', autumn: 'Happy Thanksgiving',
};

const countryOf = (e) => (Array.isArray(e.country) ? e.country[0] : e.country) || 'WW';

export function occasionTheme(ev) {
  const hit = RULES.find(([re]) => re.test(ev.name));
  const key = hit ? hit[1] : 'festive';
  let th = THEMES[key];
  if (key === 'patriotic') {
    const f = FLAGS[countryOf(ev)] || FLAGS.US;
    th = { ...th, cols: [f[0], f[1], f[2], '#FFFFFF'], bg: [f[3], mix(f[3], f[0], 0.25)] };
  }
  const clean = ev.name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  let greeting = GREET[key];
  if (!greeting) greeting = /^(international|world|national)/i.test(clean) || /day$/i.test(clean) ? clean : `Happy ${clean}`;
  return { key, ...th, greeting };
}

// Event list with an id and the next date on/after today.
export function occasionList(now = new Date()) {
  return EVENTS_2026.map((e, i) => {
    let d = new Date(now.getFullYear(), e.month, e.day);
    if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d = new Date(now.getFullYear() + 1, e.month, e.day);
    const days = Math.round((d - now) / 86400000);
    return { ...e, id: `ev${i}`, date: d, days };
  });
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ---------------------------------------------------------------- motifs
function pts(list) { return list.map(([x, y]) => `${fx(x)},${fx(y)}`).join(' '); }
function starP(x, y, R, r, n, rot = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r : R; const a = rot + (i * Math.PI) / n; p.push([x + rr * Math.cos(a), y + rr * Math.sin(a)]); }
  return pts(p);
}
const heartD = (x, y, s) => `M${fx(x)} ${fx(y + s * 0.8)} C${fx(x - s * 1.2)} ${fx(y)} ${fx(x - s * 0.8)} ${fx(y - s * 1.1)} ${fx(x)} ${fx(y - s * 0.4)} C${fx(x + s * 0.8)} ${fx(y - s * 1.1)} ${fx(x + s * 1.2)} ${fx(y)} ${fx(x)} ${fx(y + s * 0.8)} Z`;

export function drawMotif(kind, x, y, s, c, c2, rng) {
  const rot = rng.range(-25, 25);
  const R = (inner) => `<g transform="rotate(${fx(rot)} ${fx(x)} ${fx(y)})">${inner}</g>`;
  const line = (d, col = c, w = s * 0.12) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${fx(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  switch (kind) {
    case 'star': return `<polygon points="${starP(x, y, s, s * 0.45, 5)}" fill="${c}"/>`;
    case 'sparkle': return `<polygon points="${starP(x, y, s, s * 0.2, 4)}" fill="${c}"/>`;
    case 'dot': return `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.28)}" fill="${c}"/>`;
    case 'confetti': return R(`<rect x="${fx(x - s * 0.55)}" y="${fx(y - s * 0.16)}" width="${fx(s * 1.1)}" height="${fx(s * 0.32)}" rx="${fx(s * 0.12)}" fill="${c}"/>`);
    case 'heart': return R(`<path d="${heartD(x, y, s)}" fill="${c}"/>`);
    case 'snowflake': {
      let d = '';
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3, mx = x + s * 0.6 * Math.cos(a), my = y + s * 0.6 * Math.sin(a);
        d += `M${fx(x)} ${fx(y)} L${fx(x + s * Math.cos(a))} ${fx(y + s * Math.sin(a))} M${fx(mx)} ${fx(my)} L${fx(mx + s * 0.3 * Math.cos(a - 0.6))} ${fx(my + s * 0.3 * Math.sin(a - 0.6))} M${fx(mx)} ${fx(my)} L${fx(mx + s * 0.3 * Math.cos(a + 0.6))} ${fx(my + s * 0.3 * Math.sin(a + 0.6))} `;
      }
      return line(d, c, s * 0.1);
    }
    case 'tree': return `<polygon points="${pts([[x, y - s * 1.2], [x + s * 0.55, y - s * 0.2], [x + s * 0.3, y - s * 0.2], [x + s * 0.8, y + s * 0.7], [x - s * 0.8, y + s * 0.7], [x - s * 0.3, y - s * 0.2], [x - s * 0.55, y - s * 0.2]])}" fill="${c}"/><rect x="${fx(x - s * 0.12)}" y="${fx(y + s * 0.7)}" width="${fx(s * 0.24)}" height="${fx(s * 0.3)}" fill="${c2}"/><polygon points="${starP(x, y - s * 1.25, s * 0.2, s * 0.09, 5)}" fill="${c2}"/>`;
    case 'ornament': return `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.85)}" fill="${c}"/><rect x="${fx(x - s * 0.18)}" y="${fx(y - s * 1.05)}" width="${fx(s * 0.36)}" height="${fx(s * 0.22)}" fill="${c2}"/>${line(`M${fx(x - s * 0.8)} ${fx(y)} Q${fx(x)} ${fx(y + s * 0.3)} ${fx(x + s * 0.8)} ${fx(y)}`, c2, s * 0.1)}`;
    case 'gift': return R(`<rect x="${fx(x - s * 0.8)}" y="${fx(y - s * 0.5)}" width="${fx(s * 1.6)}" height="${fx(s * 1.3)}" rx="${fx(s * 0.1)}" fill="${c}"/><rect x="${fx(x - s * 0.15)}" y="${fx(y - s * 0.5)}" width="${fx(s * 0.3)}" height="${fx(s * 1.3)}" fill="${c2}"/>${line(`M${fx(x)} ${fx(y - s * 0.5)} C${fx(x - s * 0.7)} ${fx(y - s * 1.2)} ${fx(x - s * 0.7)} ${fx(y - s * 0.4)} ${fx(x)} ${fx(y - s * 0.5)} C${fx(x + s * 0.7)} ${fx(y - s * 1.2)} ${fx(x + s * 0.7)} ${fx(y - s * 0.4)} ${fx(x)} ${fx(y - s * 0.5)}`, c2, s * 0.12)}`);
    case 'firework': {
      let d = '';
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; d += `M${fx(x + s * 0.3 * Math.cos(a))} ${fx(y + s * 0.3 * Math.sin(a))} L${fx(x + s * Math.cos(a))} ${fx(y + s * Math.sin(a))} `; }
      return line(d, c, s * 0.08) + `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.12)}" fill="${c2}"/>`;
    }
    case 'balloon': return `<ellipse cx="${fx(x)}" cy="${fx(y - s * 0.2)}" rx="${fx(s * 0.6)}" ry="${fx(s * 0.75)}" fill="${c}"/>${line(`M${fx(x)} ${fx(y + s * 0.55)} C${fx(x - s * 0.2)} ${fx(y + s * 0.9)} ${fx(x + s * 0.2)} ${fx(y + s * 1.1)} ${fx(x)} ${fx(y + s * 1.5)}`, c2, s * 0.05)}`;
    case 'crescent': return `<path fill-rule="evenodd" d="M${fx(x - s)} ${fx(y)} A${fx(s)} ${fx(s)} 0 1 0 ${fx(x + s)} ${fx(y)} A${fx(s)} ${fx(s)} 0 1 0 ${fx(x - s)} ${fx(y)} Z M${fx(x - s * 0.45)} ${fx(y - s * 0.25)} A${fx(s * 0.85)} ${fx(s * 0.85)} 0 1 0 ${fx(x + s * 1.25)} ${fx(y - s * 0.25)} A${fx(s * 0.85)} ${fx(s * 0.85)} 0 1 0 ${fx(x - s * 0.45)} ${fx(y - s * 0.25)} Z" fill="${c}"/>`;
    case 'lantern': return `${line(`M${fx(x)} ${fx(y - s * 1.6)} V${fx(y - s * 1.05)}`, c, s * 0.06)}<path d="M${fx(x - s * 0.3)} ${fx(y - s * 1.05)} H${fx(x + s * 0.3)} L${fx(x + s * 0.55)} ${fx(y - s * 0.6)} V${fx(y + s * 0.5)} L${fx(x + s * 0.3)} ${fx(y + s * 0.8)} H${fx(x - s * 0.3)} L${fx(x - s * 0.55)} ${fx(y + s * 0.5)} V${fx(y - s * 0.6)} Z" fill="${c}"/><ellipse cx="${fx(x)}" cy="${fx(y)}" rx="${fx(s * 0.25)}" ry="${fx(s * 0.4)}" fill="${c2}"/>`;
    case 'diya': return `<path d="M${fx(x - s)} ${fx(y)} Q${fx(x)} ${fx(y + s * 1.1)} ${fx(x + s)} ${fx(y)} Z" fill="${c}"/><path d="M${fx(x)} ${fx(y - s * 0.9)} Q${fx(x + s * 0.3)} ${fx(y - s * 0.3)} ${fx(x)} ${fx(y - s * 0.05)} Q${fx(x - s * 0.3)} ${fx(y - s * 0.3)} ${fx(x)} ${fx(y - s * 0.9)} Z" fill="${c2}"/>`;
    case 'mandala': {
      let m = '';
      for (let i = 0; i < 8; i++) m += `<ellipse cx="${fx(x)}" cy="${fx(y - s * 0.55)}" rx="${fx(s * 0.2)}" ry="${fx(s * 0.45)}" fill="${i % 2 ? c : c2}" transform="rotate(${i * 45} ${fx(x)} ${fx(y)})"/>`;
      return `${m}<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.25)}" fill="${c2}"/>`;
    }
    case 'pumpkin': return `<ellipse cx="${fx(x - s * 0.35)}" cy="${fx(y)}" rx="${fx(s * 0.5)}" ry="${fx(s * 0.7)}" fill="${c}"/><ellipse cx="${fx(x + s * 0.35)}" cy="${fx(y)}" rx="${fx(s * 0.5)}" ry="${fx(s * 0.7)}" fill="${c}"/><ellipse cx="${fx(x)}" cy="${fx(y)}" rx="${fx(s * 0.5)}" ry="${fx(s * 0.72)}" fill="${mix(c, '#FFFFFF', 0.12)}"/><rect x="${fx(x - s * 0.08)}" y="${fx(y - s * 0.95)}" width="${fx(s * 0.16)}" height="${fx(s * 0.3)}" fill="#3B7D3B"/>`;
    case 'bat': return `<path d="M${fx(x)} ${fx(y - s * 0.2)} Q${fx(x - s * 0.4)} ${fx(y - s * 0.6)} ${fx(x - s * 1.2)} ${fx(y - s * 0.3)} Q${fx(x - s * 0.9)} ${fx(y)} ${fx(x - s * 0.95)} ${fx(y + s * 0.3)} Q${fx(x - s * 0.5)} ${fx(y + s * 0.05)} ${fx(x)} ${fx(y + s * 0.35)} Q${fx(x + s * 0.5)} ${fx(y + s * 0.05)} ${fx(x + s * 0.95)} ${fx(y + s * 0.3)} Q${fx(x + s * 0.9)} ${fx(y)} ${fx(x + s * 1.2)} ${fx(y - s * 0.3)} Q${fx(x + s * 0.4)} ${fx(y - s * 0.6)} ${fx(x)} ${fx(y - s * 0.2)} Z" fill="${c}"/>`;
    case 'moon': return `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s)}" fill="${c}"/><circle cx="${fx(x + s * 0.3)}" cy="${fx(y - s * 0.2)}" r="${fx(s * 0.15)}" fill="${mix(c, '#000000', 0.12)}"/>`;
    case 'egg': return R(`<path d="M${fx(x)} ${fx(y - s)} C${fx(x + s * 0.75)} ${fx(y - s)} ${fx(x + s * 0.8)} ${fx(y + s * 0.8)} ${fx(x)} ${fx(y + s * 0.8)} C${fx(x - s * 0.8)} ${fx(y + s * 0.8)} ${fx(x - s * 0.75)} ${fx(y - s)} ${fx(x)} ${fx(y - s)} Z" fill="${c}"/>${line(`M${fx(x - s * 0.68)} ${fx(y)} Q${fx(x - s * 0.35)} ${fx(y - s * 0.2)} ${fx(x)} ${fx(y)} T${fx(x + s * 0.68)} ${fx(y)}`, c2, s * 0.12)}`);
    case 'flower': {
      let f = '';
      for (let i = 0; i < 5; i++) f += `<ellipse cx="${fx(x)}" cy="${fx(y - s * 0.45)}" rx="${fx(s * 0.28)}" ry="${fx(s * 0.45)}" fill="${c}" transform="rotate(${i * 72 + rot} ${fx(x)} ${fx(y)})"/>`;
      return `${f}<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.22)}" fill="${c2}"/>`;
    }
    case 'leaf': return R(`<path d="M${fx(x)} ${fx(y - s)} C${fx(x + s * 0.7)} ${fx(y - s * 0.4)} ${fx(x + s * 0.7)} ${fx(y + s * 0.4)} ${fx(x)} ${fx(y + s)} C${fx(x - s * 0.7)} ${fx(y + s * 0.4)} ${fx(x - s * 0.7)} ${fx(y - s * 0.4)} ${fx(x)} ${fx(y - s)} Z" fill="${c}"/>${line(`M${fx(x)} ${fx(y - s * 0.8)} V${fx(y + s * 0.95)}`, mix(c, '#000000', 0.25), s * 0.06)}`);
    case 'maple': return R(`<polygon points="${starP(x, y, s, s * 0.5, 5)}" fill="${c}"/>${line(`M${fx(x)} ${fx(y)} V${fx(y + s * 1.2)}`, c, s * 0.08)}`);
    case 'globe': return `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s)}" fill="${c}"/>${line(`M${fx(x - s)} ${fx(y)} H${fx(x + s)} M${fx(x)} ${fx(y - s)} C${fx(x - s * 0.6)} ${fx(y - s * 0.5)} ${fx(x - s * 0.6)} ${fx(y + s * 0.5)} ${fx(x)} ${fx(y + s)} C${fx(x + s * 0.6)} ${fx(y + s * 0.5)} ${fx(x + s * 0.6)} ${fx(y - s * 0.5)} ${fx(x)} ${fx(y - s)}`, c2, s * 0.08)}`;
    case 'drop': return `<path d="M${fx(x)} ${fx(y - s)} C${fx(x)} ${fx(y - s)} ${fx(x - s * 0.7)} ${fx(y)} ${fx(x - s * 0.7)} ${fx(y + s * 0.3)} A${fx(s * 0.7)} ${fx(s * 0.7)} 0 0 0 ${fx(x + s * 0.7)} ${fx(y + s * 0.3)} C${fx(x + s * 0.7)} ${fx(y)} ${fx(x)} ${fx(y - s)} ${fx(x)} ${fx(y - s)} Z" fill="${c}"/>`;
    case 'wave': return line(`M${fx(x - s)} ${fx(y)} q${fx(s / 4)} ${fx(-s / 2)} ${fx(s / 2)} 0 t${fx(s / 2)} 0 t${fx(s / 2)} 0 t${fx(s / 2)} 0`, c, s * 0.16);
    case 'ribbon': return `${line(`M${fx(x - s * 0.5)} ${fx(y + s)} L${fx(x + s * 0.35)} ${fx(y - s * 0.2)} A${fx(s * 0.42)} ${fx(s * 0.42)} 0 1 0 ${fx(x - s * 0.35)} ${fx(y - s * 0.2)} L${fx(x + s * 0.5)} ${fx(y + s)}`, c, s * 0.28)}`;
    case 'plus': return `<path d="M${fx(x - s * 0.3)} ${fx(y - s)} H${fx(x + s * 0.3)} V${fx(y - s * 0.3)} H${fx(x + s)} V${fx(y + s * 0.3)} H${fx(x + s * 0.3)} V${fx(y + s)} H${fx(x - s * 0.3)} V${fx(y + s * 0.3)} H${fx(x - s)} V${fx(y - s * 0.3)} H${fx(x - s * 0.3)} Z" fill="${c}"/>`;
    case 'book': return R(`<path d="M${fx(x - s)} ${fx(y - s * 0.6)} Q${fx(x - s * 0.5)} ${fx(y - s * 0.8)} ${fx(x)} ${fx(y - s * 0.5)} Q${fx(x + s * 0.5)} ${fx(y - s * 0.8)} ${fx(x + s)} ${fx(y - s * 0.6)} V${fx(y + s * 0.7)} Q${fx(x + s * 0.5)} ${fx(y + s * 0.5)} ${fx(x)} ${fx(y + s * 0.8)} Q${fx(x - s * 0.5)} ${fx(y + s * 0.5)} ${fx(x - s)} ${fx(y + s * 0.7)} Z" fill="${c}"/>${line(`M${fx(x)} ${fx(y - s * 0.5)} V${fx(y + s * 0.8)}`, c2, s * 0.08)}`);
    case 'pencil': return R(`<rect x="${fx(x - s * 0.22)}" y="${fx(y - s)}" width="${fx(s * 0.44)}" height="${fx(s * 1.4)}" fill="${c}"/><polygon points="${pts([[x - s * 0.22, y + s * 0.4], [x + s * 0.22, y + s * 0.4], [x, y + s]])}" fill="${c2}"/>`);
    case 'cap': return `<polygon points="${pts([[x - s, y - s * 0.2], [x, y - s * 0.7], [x + s, y - s * 0.2], [x, y + s * 0.3]])}" fill="${c}"/><path d="M${fx(x - s * 0.55)} ${fx(y + s * 0.05)} V${fx(y + s * 0.55)} Q${fx(x)} ${fx(y + s * 0.9)} ${fx(x + s * 0.55)} ${fx(y + s * 0.55)} V${fx(y + s * 0.05)} L${fx(x)} ${fx(y + s * 0.3)} Z" fill="${c}"/>${line(`M${fx(x + s * 0.85)} ${fx(y - s * 0.15)} V${fx(y + s * 0.55)}`, c2, s * 0.08)}`;
    case 'apple': return `<path d="M${fx(x)} ${fx(y - s * 0.5)} C${fx(x - s * 0.5)} ${fx(y - s * 0.8)} ${fx(x - s)} ${fx(y - s * 0.5)} ${fx(x - s)} ${fx(y + s * 0.1)} C${fx(x - s)} ${fx(y + s * 0.7)} ${fx(x - s * 0.4)} ${fx(y + s)} ${fx(x)} ${fx(y + s * 0.8)} C${fx(x + s * 0.4)} ${fx(y + s)} ${fx(x + s)} ${fx(y + s * 0.7)} ${fx(x + s)} ${fx(y + s * 0.1)} C${fx(x + s)} ${fx(y - s * 0.5)} ${fx(x + s * 0.5)} ${fx(y - s * 0.8)} ${fx(x)} ${fx(y - s * 0.5)} Z" fill="${c}"/><ellipse cx="${fx(x + s * 0.3)}" cy="${fx(y - s * 0.8)}" rx="${fx(s * 0.3)}" ry="${fx(s * 0.15)}" fill="#3B7D3B" transform="rotate(-30 ${fx(x + s * 0.3)} ${fx(y - s * 0.8)})"/>`;
    case 'tag': return R(`<path d="M${fx(x - s)} ${fx(y - s * 0.5)} H${fx(x + s * 0.5)} L${fx(x + s)} ${fx(y)} L${fx(x + s * 0.5)} ${fx(y + s * 0.5)} H${fx(x - s)} Z" fill="${c}"/><circle cx="${fx(x + s * 0.45)}" cy="${fx(y)}" r="${fx(s * 0.12)}" fill="${c2}"/>`);
    case 'percent': return R(`${line(`M${fx(x - s * 0.6)} ${fx(y + s * 0.7)} L${fx(x + s * 0.6)} ${fx(y - s * 0.7)}`, c, s * 0.18)}<circle cx="${fx(x - s * 0.5)}" cy="${fx(y - s * 0.5)}" r="${fx(s * 0.25)}" fill="none" stroke="${c}" stroke-width="${fx(s * 0.14)}"/><circle cx="${fx(x + s * 0.5)}" cy="${fx(y + s * 0.5)}" r="${fx(s * 0.25)}" fill="none" stroke="${c}" stroke-width="${fx(s * 0.14)}"/>`);
    case 'lotus': {
      let l = '';
      [-50, -25, 0, 25, 50].forEach((a, i) => { l += `<ellipse cx="${fx(x)}" cy="${fx(y - s * 0.4)}" rx="${fx(s * 0.25)}" ry="${fx(s * 0.6)}" fill="${i % 2 ? c2 : c}" transform="rotate(${a} ${fx(x)} ${fx(y + s * 0.2)})"/>`; });
      return l;
    }
    case 'kite': return R(`<polygon points="${pts([[x, y - s], [x + s * 0.7, y - s * 0.1], [x, y + s * 0.8], [x - s * 0.7, y - s * 0.1]])}" fill="${c}"/>${line(`M${fx(x)} ${fx(y - s)} V${fx(y + s * 0.8)} M${fx(x - s * 0.7)} ${fx(y - s * 0.1)} H${fx(x + s * 0.7)}`, c2, s * 0.05)}${line(`M${fx(x)} ${fx(y + s * 0.8)} q${fx(s * 0.3)} ${fx(s * 0.3)} 0 ${fx(s * 0.6)} t0 ${fx(s * 0.6)}`, c2, s * 0.05)}`);
    case 'shamrock': return `<circle cx="${fx(x)}" cy="${fx(y - s * 0.4)}" r="${fx(s * 0.38)}" fill="${c}"/><circle cx="${fx(x - s * 0.4)}" cy="${fx(y + s * 0.05)}" r="${fx(s * 0.38)}" fill="${c}"/><circle cx="${fx(x + s * 0.4)}" cy="${fx(y + s * 0.05)}" r="${fx(s * 0.38)}" fill="${c}"/>${line(`M${fx(x)} ${fx(y)} Q${fx(x + s * 0.1)} ${fx(y + s * 0.6)} ${fx(x + s * 0.4)} ${fx(y + s)}`, c, s * 0.1)}`;
    case 'paw': return R(`<ellipse cx="${fx(x)}" cy="${fx(y + s * 0.3)}" rx="${fx(s * 0.45)}" ry="${fx(s * 0.38)}" fill="${c}"/>${[[-0.55, -0.2], [-0.2, -0.55], [0.2, -0.55], [0.55, -0.2]].map(([a, b]) => `<ellipse cx="${fx(x + s * a)}" cy="${fx(y + s * b)}" rx="${fx(s * 0.16)}" ry="${fx(s * 0.22)}" fill="${c}"/>`).join('')}`);
    case 'dove': return R(`<path d="M${fx(x - s)} ${fx(y)} Q${fx(x - s * 0.3)} ${fx(y - s * 0.2)} ${fx(x)} ${fx(y - s * 0.1)} L${fx(x + s * 0.5)} ${fx(y - s * 0.9)} L${fx(x + s * 0.4)} ${fx(y - s * 0.05)} Q${fx(x + s)} ${fx(y)} ${fx(x + s)} ${fx(y + s * 0.2)} Q${fx(x)} ${fx(y + s * 0.6)} ${fx(x - s)} ${fx(y)} Z" fill="${c}"/>`);
    case 'camera': return `<rect x="${fx(x - s)}" y="${fx(y - s * 0.5)}" width="${fx(s * 2)}" height="${fx(s * 1.3)}" rx="${fx(s * 0.2)}" fill="${c}"/><rect x="${fx(x - s * 0.4)}" y="${fx(y - s * 0.75)}" width="${fx(s * 0.8)}" height="${fx(s * 0.3)}" fill="${c}"/><circle cx="${fx(x)}" cy="${fx(y + s * 0.15)}" r="${fx(s * 0.45)}" fill="${c2}"/>`;
    case 'planet': return `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.6)}" fill="${c}"/><ellipse cx="${fx(x)}" cy="${fx(y)}" rx="${fx(s)}" ry="${fx(s * 0.25)}" fill="none" stroke="${c2}" stroke-width="${fx(s * 0.1)}" transform="rotate(-20 ${fx(x)} ${fx(y)})"/>`;
    case 'plane': return R(`<path d="M${fx(x - s)} ${fx(y)} L${fx(x + s)} ${fx(y - s * 0.15)} L${fx(x + s * 0.8)} ${fx(y + s * 0.1)} Z M${fx(x)} ${fx(y - s * 0.05)} L${fx(x - s * 0.3)} ${fx(y - s * 0.8)} L${fx(x + s * 0.15)} ${fx(y - s * 0.08)} Z M${fx(x)} ${fx(y)} L${fx(x - s * 0.25)} ${fx(y + s * 0.6)} L${fx(x + s * 0.2)} ${fx(y + s * 0.02)} Z" fill="${c}"/>`);
    case 'cloud': return `<path d="M${fx(x - s)} ${fx(y + s * 0.4)} A${fx(s * 0.4)} ${fx(s * 0.4)} 0 0 1 ${fx(x - s * 0.5)} ${fx(y - s * 0.1)} A${fx(s * 0.55)} ${fx(s * 0.55)} 0 0 1 ${fx(x + s * 0.5)} ${fx(y - s * 0.1)} A${fx(s * 0.4)} ${fx(s * 0.4)} 0 0 1 ${fx(x + s)} ${fx(y + s * 0.4)} Z" fill="${c}"/>`;
    case 'sun': return `<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(s * 0.5)}" fill="${c}"/>${line(Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `M${fx(x + s * 0.7 * Math.cos(a))} ${fx(y + s * 0.7 * Math.sin(a))} L${fx(x + s * Math.cos(a))} ${fx(y + s * Math.sin(a))}`; }).join(' '), c, s * 0.12)}`;
    case 'gear': {
      let d = '';
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const r = i % 2 ? s * 0.75 : s; d += `${i ? 'L' : 'M'}${fx(x + r * Math.cos(a))} ${fx(y + r * Math.sin(a))} `; }
      return `<path fill-rule="evenodd" d="${d}Z M${fx(x - s * 0.3)} ${fx(y)} A${fx(s * 0.3)} ${fx(s * 0.3)} 0 1 0 ${fx(x + s * 0.3)} ${fx(y)} A${fx(s * 0.3)} ${fx(s * 0.3)} 0 1 0 ${fx(x - s * 0.3)} ${fx(y)} Z" fill="${c}"/>`;
    }
    case 'candle': return `<rect x="${fx(x - s * 0.25)}" y="${fx(y - s * 0.3)}" width="${fx(s * 0.5)}" height="${fx(s * 1.3)}" rx="${fx(s * 0.08)}" fill="${c}"/><path d="M${fx(x)} ${fx(y - s)} Q${fx(x + s * 0.25)} ${fx(y - s * 0.6)} ${fx(x)} ${fx(y - s * 0.4)} Q${fx(x - s * 0.25)} ${fx(y - s * 0.6)} ${fx(x)} ${fx(y - s)} Z" fill="${c2}"/>`;
    case 'splash': {
      const p = [];
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const r = s * (i % 2 ? rng.range(0.55, 0.75) : rng.range(0.9, 1.25)); p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
      return `<polygon points="${pts(p)}" fill="${c}" stroke="${c}" stroke-width="${fx(s * 0.15)}" stroke-linejoin="round"/>`;
    }
    case 'flag': return R(`${line(`M${fx(x - s)} ${fx(y - s)} V${fx(y + s)}`, c2, s * 0.1)}<path d="M${fx(x - s)} ${fx(y - s)} Q${fx(x - s * 0.3)} ${fx(y - s * 1.2)} ${fx(x + s * 0.3)} ${fx(y - s)} T${fx(x + s)} ${fx(y - s)} V${fx(y - s * 0.4)} Q${fx(x + s * 0.3)} ${fx(y - s * 0.6)} ${fx(x - s * 0.3)} ${fx(y - s * 0.4)} T${fx(x - s)} ${fx(y - s * 0.4)} Z" fill="${c}"/><path d="M${fx(x - s)} ${fx(y - s * 0.4)} Q${fx(x - s * 0.3)} ${fx(y - s * 0.6)} ${fx(x + s * 0.3)} ${fx(y - s * 0.4)} T${fx(x + s)} ${fx(y - s * 0.4)} V${fx(y + s * 0.2)} Q${fx(x + s * 0.3)} ${fx(y)} ${fx(x - s * 0.3)} ${fx(y + s * 0.2)} T${fx(x - s)} ${fx(y + s * 0.2)} Z" fill="${c2}"/>`);
    default: return '';
  }
}

// ---------------------------------------------------------------- layout
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildOccasion({ width: W, height: H, style = 'card', occasion = '', text = '', showText = 'on', background = 'palette', seed }) {
  const rng = makeRng(seed);
  const list = occasionList();
  const ev = list.find((e) => e.id === occasion) || list.slice().sort((a, b) => a.days - b.days).find((e) => e.days >= 30) || list[0];
  const th = occasionTheme(ev);
  const layout = OCCASION_LAYOUTS.includes(style) ? style : 'card';
  const M = Math.min(W, H);
  const [c1, c2, c3] = th.cols;
  const darkBg = luminance(th.bg[0]) < 0.4;
  const textCol = darkBg ? '#FFFFFF' : mix(c1, '#000000', 0.35);
  const accent = luminance(c1) > 0.8 && !darkBg ? c3 : c1;
  const defs = [`<linearGradient id="obg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${th.bg[0]}"/><stop offset="1" stop-color="${th.bg[1]}"/></linearGradient>`];
  const out = [];
  const motif = (x, y, s) => {
    const k = rng.pick(th.motifs);
    const a = rng.pick(th.cols);
    let b = rng.pick(th.cols);
    if (b === a) b = th.cols[(th.cols.indexOf(a) + 1) % th.cols.length];
    out.push(drawMotif(k, x, y, s, a, b, rng));
  };
  const scatterBand = (band, n, smin, smax, sides = [0, 1, 2, 3]) => {
    for (let i = 0; i < n; i++) {
      const side = rng.pick(sides);
      let x, y;
      if (side === 0) { x = rng.range(0, W); y = rng.range(0, band); }
      else if (side === 1) { x = rng.range(0, W); y = rng.range(H - band, H); }
      else if (side === 2) { x = rng.range(0, band); y = rng.range(0, H); }
      else { x = rng.range(W - band, W); y = rng.range(0, H); }
      motif(x, y, M * rng.range(smin, smax));
    }
  };
  const textOn = showText !== 'off';
  const greeting = String(text).trim() || th.greeting;
  const dateLine = `${ev.date.getDate()} ${MONTHS[ev.date.getMonth()]}`;
  const titleBlock = (cx, cy, maxW, big) => {
    if (!textOn) return;
    const words = greeting.split(' ');
    const lines = [];
    words.forEach((w) => { const l = lines[lines.length - 1]; if (l && (`${l} ${w}`).length <= (big ? 12 : 16)) lines[lines.length - 1] = `${l} ${w}`; else lines.push(w); });
    const longest = Math.max(...lines.map((l) => l.length));
    const fs = Math.min(M * (big ? 0.15 : 0.11), maxW / (longest * (th.font === 'bold' ? 0.62 : 0.55)));
    const fam = th.font === 'bold' ? 'Arial Black, Arial, sans-serif' : 'Georgia, Times New Roman, serif';
    const weight = th.font === 'bold' ? '900' : '700';
    let y = cy - ((lines.length - 1) * fs * 1.08) / 2 + fs * 0.35;
    lines.forEach((l) => { out.push(`<text x="${fx(cx)}" y="${fx(y)}" font-family="${fam}" font-weight="${weight}" font-size="${fx(fs)}" fill="${textCol}" text-anchor="middle">${esc(l)}</text>`); y += fs * 1.08; });
    const dy = y - fs * 0.3;
    out.push(`<path d="M${fx(cx - fs * 1.6)} ${fx(dy)} H${fx(cx - fs * 0.35)} M${fx(cx + fs * 0.35)} ${fx(dy)} H${fx(cx + fs * 1.6)}" stroke="${accent}" stroke-width="${fx(fs * 0.05)}"/>`);
    out.push(drawMotif('sparkle', cx, dy, fs * 0.22, accent, accent, rng));
    out.push(`<text x="${fx(cx)}" y="${fx(dy + fs * 0.75)}" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${fx(fs * 0.32)}" fill="${textCol}" fill-opacity=".85" text-anchor="middle" letter-spacing="${fx(fs * 0.06)}">${esc(dateLine.toUpperCase())}</text>`);
  };

  if (layout === 'pattern') {
    const step = M / 6;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) motif(x + rng.range(-0.22, 0.22) * step, y + rng.range(-0.22, 0.22) * step, step * rng.range(0.18, 0.28));
  } else if (layout === 'stickers') {
    const cols = 4, rows = 3, cw = W / cols, ch = H / rows, r = Math.min(cw, ch) * 0.36;
    defs.push(`<filter id="osh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="${fx(r * 0.05)}" stdDeviation="${fx(r * 0.06)}" flood-opacity=".25"/></filter>`);
    for (let i = 0; i < cols * rows; i++) {
      const x = (i % cols + 0.5) * cw, y = (Math.floor(i / cols) + 0.5) * ch;
      out.push(`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r)}" fill="#FFFFFF" filter="url(#osh)"/><circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(r * 0.88)}" fill="${mix(th.bg[0], '#FFFFFF', darkBg ? 0 : 0.3)}"/>`);
      const k = th.motifs[i % th.motifs.length];
      out.push(drawMotif(k, x, y, r * 0.5, th.cols[i % th.cols.length], th.cols[(i + 1) % th.cols.length], rng));
    }
  } else if (layout === 'copy space') {
    const left = rng.chance(0.5);
    for (let i = 0; i < 46; i++) {
      const x = left ? rng.range(-0.05, 0.38) * W : rng.range(0.62, 1.05) * W;
      motif(x, rng.range(0, H), M * rng.range(0.03, 0.08) * (1 - Math.abs((left ? x / W : 1 - x / W) - 0.05)));
    }
  } else if (layout === 'frame') {
    scatterBand(M * 0.17, 110, 0.02, 0.05);
    const m = M * 0.15;
    out.push(`<rect x="${fx(m)}" y="${fx(m)}" width="${fx(W - 2 * m)}" height="${fx(H - 2 * m)}" rx="${fx(M * 0.02)}" fill="${darkBg ? mix(th.bg[0], '#000000', 0.25) : '#FFFFFF'}" fill-opacity=".92"/>`);
    titleBlock(W / 2, H / 2, W - 2 * m - M * 0.1, false);
  } else if (layout === 'banner') {
    scatterBand(W * 0.24, 70, 0.04, 0.1, [2, 3]);
    titleBlock(W / 2, H / 2, W * 0.46, true);
  } else {
    // card, post, story, poster
    scatterBand(M * 0.17, layout === 'poster' ? 70 : 90, 0.022, 0.055);
    if (layout === 'poster') {
      // Hero cluster above the title.
      const hk = th.motifs[0];
      out.push(drawMotif(hk, W / 2, H * 0.33, M * 0.2, c1, c2, rng));
      [[-0.2, 0.3], [0.2, 0.3], [-0.12, 0.2], [0.14, 0.2]].forEach(([dx, dy]) => out.push(drawMotif(rng.pick(th.motifs), W / 2 + dx * W, H * dy, M * 0.05, rng.pick(th.cols), c2, rng)));
      titleBlock(W / 2, H * 0.62, W * 0.78, true);
    } else {
      out.push(`<circle cx="${fx(W / 2)}" cy="${fx(H / 2)}" r="${fx(M * 0.34)}" fill="${darkBg ? '#FFFFFF' : c1}" fill-opacity="${darkBg ? 0.06 : 0.07}"/>`);
      titleBlock(W / 2, H / 2, M * 0.58, true);
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join('')}</defs>` +
    (background === 'transparent' ? '' : `<g id="Background"><rect width="${W}" height="${H}" fill="url(#obg)"/></g>`) +
    `<g id="Design">${out.join('')}</g></svg>`;
  const halal = ev.halal === 'avoid' ? ' · halal: avoid' : ev.halal === 'caution' ? ' · halal: caution' : '';
  return { svg, style: layout, info: `${ev.name} · ${dateLine} (${ev.days} days)${halal}`, occasion: ev.name, occasionTheme: th.key };
}
