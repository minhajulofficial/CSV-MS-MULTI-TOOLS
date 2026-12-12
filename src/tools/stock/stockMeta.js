// Rule-based stock metadata (title + keywords) for Stock Builder output,
// keyed by each tool's fileStem. Runs offline, costs no credits. CSV
// follows Adobe Stock's upload template: Filename, Title, Keywords,
// Category, Releases (category 8 = Graphic Resources).

const BASE = ['background', 'vector', 'illustration', 'design', 'abstract', 'graphic', 'template', 'backdrop', 'wallpaper', 'modern', 'creative', 'decoration', 'element', 'banner', 'poster', 'cover', 'print', 'web', 'social media', 'presentation'];

const TEXTURE_KW = {
  bokeh: ['bokeh', 'lights', 'blur', 'defocused', 'glitter', 'glow', 'sparkle', 'festive', 'night', 'party', 'celebration', 'shiny'],
  marble: ['marble', 'stone', 'luxury', 'elegant', 'veins', 'natural', 'interior', 'tile', 'granite', 'gold', 'wedding', 'surface'],
  watercolor: ['watercolor', 'watercolour', 'paint', 'hand painted', 'artistic', 'brush', 'stain', 'splash', 'pastel', 'soft', 'wash', 'art'],
  terrazzo: ['terrazzo', 'chips', 'stone', 'floor', 'tile', 'speckled', 'confetti', 'interior', 'pattern', 'mosaic', 'trendy'],
  liquid: ['liquid', 'fluid', 'marbling', 'acrylic', 'pour', 'swirl', 'wavy', 'flow', 'psychedelic', 'retro', 'groovy', 'ink'],
  glitter: ['glitter', 'sparkle', 'shiny', 'shimmer', 'confetti', 'glamour', 'starry', 'night', 'festive', 'party', 'luxury'],
  grunge: ['grunge', 'distressed', 'dirty', 'old', 'vintage', 'rough', 'scratched', 'worn', 'aged', 'overlay', 'retro'],
  paper: ['paper', 'paper texture', 'craft', 'parchment', 'recycled', 'fiber', 'blank', 'natural', 'rough', 'sheet', 'stationery'],
  concrete: ['concrete', 'cement', 'wall', 'stone', 'gray', 'industrial', 'rough', 'urban', 'floor', 'plaster', 'loft'],
  memphis: ['memphis', '80s', '90s', 'geometric', 'shapes', 'confetti', 'playful', 'retro', 'pop art', 'fun', 'kids'],
  gradient: ['gradient', 'color gradient', 'smooth', 'soft', 'blurred', 'grainy', 'noise', 'pastel', 'vibrant', 'minimal'],
  geometric: ['geometric', 'triangle', 'polygon', 'mosaic', 'low poly', 'grid', 'tech', 'corporate', 'business', 'pattern'],
};

const META = {
  pattern_studio: ['Seamless pattern design', ['seamless', 'pattern', 'seamless pattern', 'repeat', 'tile', 'textile', 'fabric', 'wrapping paper', 'surface design', 'print', 'wallpaper', 'scrapbook']],
  elements: ['Decorative design elements set', ['element', 'elements', 'set', 'collection', 'decorative', 'ornament', 'frame', 'border', 'divider', 'ribbon', 'label', 'clipart', 'isolated', 'hand drawn']],
  template: ['Editable design template', ['template', 'layout', 'editable', 'printable', 'print', 'stationery', 'document', 'mockup', 'flyer', 'design template', 'a4', 'office']],
  scene: ['Flat landscape illustration', ['landscape', 'scenery', 'nature', 'flat', 'illustration', 'outdoor', 'travel', 'panorama', 'sky', 'scene', 'horizon', 'adventure', 'layered', 'parallax']],
  mesh_gradient: ['Grainy mesh gradient background', ['gradient', 'mesh gradient', 'grainy', 'grain texture', 'noise', 'aurora', 'blur', 'soft', 'fluid', 'holographic', 'color', 'vibrant', 'smooth', 'trendy']],
  fluid_waves: ['Abstract fluid wave background', ['wave', 'waves', 'fluid', 'flowing', 'curve', 'line', 'layered', 'ribbon', 'motion', 'dynamic', 'smooth', 'liquid']],
  seamless_pattern: ['Seamless pattern design', ['seamless', 'pattern', 'seamless pattern', 'repeat', 'tile', 'textile', 'fabric', 'wrapping paper', 'surface pattern', 'ornament', 'geometric', 'texture']],
  star_pattern: ['Seamless star pattern', ['star', 'stars', 'seamless', 'pattern', 'sparkle', 'night', 'sky', 'festive', 'celebration', 'kids']],
  heart_pattern: ['Seamless heart pattern', ['heart', 'hearts', 'love', 'valentine', 'romantic', 'seamless', 'pattern', 'wedding', 'cute']],
  neon_background: ['Neon glowing background', ['neon', 'glow', 'glowing', 'light', 'retro', 'synthwave', 'cyberpunk', 'futuristic', 'night', 'electric', 'laser', '80s']],
  abstract_poster: ['Abstract poster background', ['retro', 'curves', 'corporate', 'business', 'gradient', 'bauhaus', 'geometric', 'shape', 'colorful', 'layout']],
  light_flare: ['Lens flare light effect', ['lens flare', 'flare', 'light', 'light effect', 'glow', 'sparkle', 'shine', 'sun', 'star', 'beam', 'transparent', 'overlay']],
  spotlight: ['Spotlight beam light effect', ['spotlight', 'beam', 'light', 'stage', 'show', 'scene', 'glow', 'cone', 'illumination', 'dark', 'presentation']],
  stage_fx: ['Concert stage lights background', ['stage', 'concert', 'lights', 'spotlight', 'show', 'music', 'party', 'event', 'laser', 'scene', 'night', 'entertainment']],
  circuit_board: ['Circuit board technology background', ['circuit', 'circuit board', 'technology', 'tech', 'digital', 'electronic', 'chip', 'data', 'network', 'computer', 'futuristic', 'cyber']],
  halftone: ['Y2K halftone shapes set', ['y2k', 'halftone', 'dots', 'shapes', 'set', 'collection', 'retro', 'sparkle', 'star', 'grunge', 'streetwear', 'sticker']],
  y2k_halftone: ['Y2K halftone shapes set', ['y2k', 'halftone', 'dots', 'shapes', 'set', 'collection', 'retro', 'sparkle', 'star', 'grunge', 'streetwear', 'sticker']],
  abstract_frame: ['Abstract frame with copy space', ['frame', 'border', 'copy space', 'blank', 'empty', 'card', 'invitation', 'cutout', 'memphis', 'wavy']],
  cutout_letters: ['Ransom note cut out letters', ['letters', 'alphabet', 'ransom note', 'cut out', 'collage', 'typography', 'font', 'paper', 'scrapbook', 'magazine', 'type']],
  speech_bubbles: ['Paper speech bubbles set', ['speech bubble', 'bubble', 'talk', 'chat', 'dialog', 'message', 'comic', 'paper', 'crumpled', 'set', 'communication']],
  torn_paper: ['Torn paper edge design', ['torn paper', 'ripped', 'paper', 'tear', 'edge', 'note', 'tape', 'texture', 'crumpled', 'collage', 'scrapbook']],
  sticky_note: ['Sticky notes set', ['sticky note', 'note', 'paper', 'memo', 'reminder', 'post', 'pin', 'tape', 'office', 'board', 'message']],
  badges: ['Sale badges and labels set', ['badge', 'label', 'sale', 'sticker', 'tag', 'ribbon', 'seal', 'offer', 'discount', 'promotion', 'shopping', 'set']],
  low_poly: ['Low poly geometric background', ['low poly', 'polygon', 'triangle', 'geometric', 'mosaic', 'hexagon', 'isometric', 'cubes', 'crystal', 'faceted']],
  line_art: ['Abstract line art background', ['line art', 'lines', 'topographic', 'contour', 'map', 'guilloche', 'wave lines', 'minimal', 'pattern', 'outline']],
  paper_cut: ['Paper cut layered landscape', ['paper cut', 'paper art', 'layered', 'landscape', 'hills', 'mountains', 'craft', 'origami', '3d', 'depth', 'shadow']],
  sunburst: ['Retro sunburst rays background', ['sunburst', 'rays', 'sun', 'retro', 'vintage', 'radial', 'beams', 'burst', 'starburst', 'shine']],
  shapes_set: ['Abstract shapes set', ['shapes', 'set', 'collection', 'elements', 'organic', 'blob', 'boho', 'memphis', 'doodle', 'minimal', 'geometric']],
  seasonal: ['Holiday greeting background', ['holiday', 'greeting', 'celebration', 'festive', 'season', 'card', 'invitation', 'event', 'decoration']],
  brush_grunge: ['Brush strokes and grunge elements', ['brush', 'brush stroke', 'paint', 'ink', 'splatter', 'grunge', 'texture', 'artistic', 'hand drawn', 'set']],
};

const SEASON_KW = {
  christmas: ['christmas', 'xmas', 'merry christmas', 'winter', 'snowflake', 'santa', 'december', 'ornament'],
  newyear: ['new year', 'happy new year', '2027', 'countdown', 'party', 'confetti', 'fireworks'],
  valentine: ['valentine', 'valentines day', 'love', 'heart', 'romantic', 'february'],
  eid: ['eid', 'eid mubarak', 'ramadan', 'islamic', 'crescent', 'lantern', 'muslim'],
  diwali: ['diwali', 'deepavali', 'festival of lights', 'diya', 'hindu', 'india', 'rangoli'],
  halloween: ['halloween', 'pumpkin', 'bat', 'spooky', 'october', 'trick or treat', 'scary'],
  easter: ['easter', 'egg', 'spring', 'bunny', 'flowers', 'pastel'],
};

const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export function metaFor(stem, out, opts = {}) {
  if (stem === 'occasion' && out && out.occasion) {
    const name = out.occasion.replace(/\s*\(.*?\)\s*/g, ' ').trim();
    const kind = { card: 'greeting card', post: 'social media post', story: 'story template', banner: 'banner', poster: 'poster', frame: 'frame with copy space', pattern: 'seamless pattern', 'copy space': 'background with copy space', stickers: 'sticker set' }[out.style] || 'design';
    const title = `${name} ${kind} vector illustration`;
    const words = [...name.toLowerCase().split(/[\s/'’-]+/).filter((w) => w.length > 2), name.toLowerCase(), kind, 'holiday', 'celebration', 'greeting', 'festive', 'event', 'background', 'vector', 'illustration', 'design', 'template', 'card', 'banner', 'poster', 'decoration', 'season', 'social media', 'invitation', 'flyer', 'print'];
    const seen = new Set();
    return { title: title.slice(0, 190), keywords: words.filter((w) => w && !seen.has(w) && seen.add(w)).slice(0, 49) };
  }
  if (stem === 'texture' && out && out.textureLabel) {
    const kw = TEXTURE_KW[out.style] || [];
    const lab = out.textureLabel;
    const title = `${titleCase(lab)} ${/texture/.test(lab) ? 'background' : 'texture background'}${out.palette && out.palette.label ? ` in ${out.palette.label.toLowerCase()} colors` : ''}`;
    const seen = new Set();
    const words = [...lab.split(' '), ...kw, 'texture', 'textured', 'surface', 'backdrop', ...BASE];
    return { title: title.slice(0, 190), keywords: words.map((w) => w.toLowerCase()).filter((w) => w && !seen.has(w) && seen.add(w)).slice(0, 49) };
  }
  if (stem === 'icon_set' && out) {
    const n = (out.names || []).length;
    const look = out.look || 'line';
    const theme = out.theme || 'Essential';
    const kind = out.style === 'single' ? `${(out.names && out.names[0]) || 'symbol'} icon` : `${theme.toLowerCase()} icon set`;
    const title = out.style === 'single'
      ? `${titleCase(kind)} in ${look} style, vector symbol for web and app`
      : `${theme} icons set — ${n} ${look} vector icons${look.includes('line') ? ' with editable stroke' : ''}`;
    const nameWords = [...new Set((out.names || []).flatMap((nm) => nm.split(' ')).filter((w) => w.length > 2))];
    const words = ['icon', 'icons', 'icon set', 'set', 'collection', 'symbol', 'sign', 'pictogram', 'vector', 'flat', look, `${look} icon`, theme.toLowerCase(), 'outline', 'line', 'web', 'app', 'ui', 'button', 'isolated', 'editable stroke', 'simple', 'minimal', 'illustration', 'graphic', ...nameWords];
    const seen = new Set();
    return { title: title.slice(0, 190), keywords: words.map((w) => w.toLowerCase().trim()).filter((w) => w && !seen.has(w) && seen.add(w)).slice(0, 49) };
  }
  const [baseTitle, kws] = META[stem] || ['Abstract background design', []];
  const style = String(out && out.style ? out.style : '').trim();
  const pal = out && out.palette ? out.palette.label : '';
  let title = baseTitle;
  const words = [...kws];
  if (stem === 'seasonal' && SEASON_KW[style]) {
    words.unshift(...SEASON_KW[style]);
    title = `${titleCase(SEASON_KW[style][1] || style)} ${opts.layout === 'pattern' ? 'seamless pattern' : 'greeting background'} design`;
  } else if (style) {
    title = `${titleCase(style)} ${baseTitle.charAt(0).toLowerCase()}${baseTitle.slice(1)}`;
    words.unshift(...style.split(/[\s&-]+/).filter((w) => w.length > 2));
  }
  if (pal) { title += ` in ${pal.toLowerCase()} colors`; words.push(...pal.toLowerCase().split(' ')); }
  if (opts.background === 'transparent') words.push('transparent', 'isolated', 'png');
  if (/set|sheet|bundle/i.test(`${opts.layout || ''}`)) words.push('set', 'collection', 'bundle');
  const seen = new Set();
  const keywords = [...words, ...BASE].map((w) => w.toLowerCase().trim()).filter((w) => w && !seen.has(w) && seen.add(w)).slice(0, 49);
  return { title: title.slice(0, 190), keywords };
}

const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
export function metaCsv(rows) {
  return ['Filename,Title,Keywords,Category,Releases']
    .concat(rows.map(({ filename, title, keywords }) => [q(filename), q(title), q(keywords.join(', ')), 8, ''].join(',')))
    .join('\n');
}
