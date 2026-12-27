// Cartoon Story Maker — গ্রামের গল্প (Village Story) model tests.
// Run: node --test tests/cartoon_village_model.test.mjs
// Pins: 4th model registry, title/outro/info palette coverage for EVERY
// model key (the pal[P.model] crash risk), village genre mapping,
// narration-only + formula + chat + episode prompt rules, teacher/red-pen
// + props, বৃদ্ধাশ্রম background, cel thick-outline look, karaoke pink
// dashed style, পর্ব badge, 9:16 hook thumbnail, waist-up framing, soft
// background, and old-model regression strings.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
// Works in the repo (tests/ next to src/), in a staging tree, and in the
// round dir (tests/ next to changed/src/).
const root = fs.existsSync(path.join(dir, '..', 'src', 'tools', 'studio', 'cartoon.js'))
  ? path.resolve(dir, '..')
  : path.resolve(dir, '..', 'changed');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const cartoon = read('src/tools/studio/cartoon.js');
const ai = read('src/tools/studio/cartoon_ai.js');
const artSrc = read('src/tools/studio/cartoon_art.js');
const art = await import(pathToFileURL(path.join(root, 'src/tools/studio/cartoon_art.js')).href);

// Recording canvas stub: enough Canvas2D surface for drawChar/drawBg.
function stubCtx() {
  const calls = [];
  const grad = { addColorStop: () => {} };
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k === '__calls') return calls;
      if (k in t) return t[k];
      return (...args) => {
        calls.push([k, ...args]);
        if (k === 'measureText') return { width: String(args[0]).length * 12 };
        if (k.startsWith('create')) return grad;
        return undefined;
      };
    },
    set(t, k, v) { t[k] = v; calls.push(['set', k, v]); return true; },
  });
  return ctx;
}
const maxLineWidth = (ctx) => Math.max(...ctx.__calls.filter((c) => c[0] === 'set' && c[1] === 'lineWidth').map((c) => c[2]));

test('MODELS registry: village is the additive 4th model, old three untouched', () => {
  const block = ai.match(/export const MODELS = \{([\s\S]*?)\n\};/)[1];
  const keys = [...block.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]);
  assert.deepEqual(keys, ['family', 'village', 'horror', 'explainer']);
  assert.match(block, /village: \{ bn: 'গ্রামের গল্প', desc: '[^']*৯:১৬[^']*ক্যারাওকে[^']*পর্ব ব্যাজ', rig: 'round' \}/);
  assert.match(block, /family: \{ bn: 'পারিবারিক ড্রামা', desc: 'উষ্ণ ঘর-উঠান, আবেগের ডায়লগ, স্পিচ বাবল', rig: 'round' \}/);
  assert.match(block, /horror: \{ bn: 'হরর \/ ভূতের গল্প'/);
  assert.match(block, /explainer: \{ bn: 'এক্সপ্লেইনার \/ ফাইন্যান্স', desc: 'মাসকট চরিত্র, হিসাবের স্ক্রিন, বড় ক্যাপশন', rig: 'stick' \}/);
});

test('CRASH PIN: every model key has outro palette + subsMode entry', () => {
  const models = [...ai.match(/export const MODELS = \{([\s\S]*?)\n\};/)[1].matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]);
  const pal = cartoon.match(/const pal = \{([^}]*)\}\[P\.model\]/)[1];
  const subs = cartoon.match(/\{ family: 'bubble'[^}]*\}\[P\.model\]/)[0];
  for (const m of models) {
    assert.match(pal, new RegExp(`${m}: \\['#[0-9a-f]{6}', '#[0-9a-f]{6}'\\]`), `outro palette missing ${m} — pal[P.model] would crash`);
    assert.match(subs, new RegExp(`${m}: '(bubble|karaoke)'`), `subsMode missing ${m}`);
  }
  assert.match(subs, /village: 'karaoke'/);
});

test('genre: গ্রামের গল্প genre maps to village model, still 13 genres', () => {
  const block = ai.match(/export const GENRES = \{([\s\S]*?)\n\};/)[1];
  assert.equal([...block.matchAll(/^ {2}\w+: \{ model:/gm)].length, 13);
  assert.match(block, /village: \{ model: 'village', bn: 'গ্রামের গল্প \(আবেগী পর্ব\)'/);
  assert.match(block, /family: \{ model: 'family'/);
  assert.match(block, /horror: \{ model: 'horror'/);
});

test('AI prompt: formula, narration-only, chat moments, episode hook', () => {
  for (const beat of ['HOOK', 'BACKSTORY', 'SMALL MISTAKE', 'GUILT ESCALATION', 'PAYOFF']) {
    assert.ok(ai.includes(beat), `formula beat ${beat}`);
  }
  assert.match(ai, /NARRATION-ONLY: every single line is spoken by ONE emotional narrator/);
  assert.match(ai, /"speaker":"narrator" on EVERY line/);
  assert.match(ai, /CHAT MOMENTS: include 1-2 phone chat scenes \(type "chat"\)/);
  assert.match(ai, /kind "group"/);
  assert.match(ai, /kind "single"/);
  assert.match(ai, /EPISODE \$\{ep\} \(পর্ব \$\{ep\}\)/);
  assert.match(ai, /thumbnail\.sub must be exactly "পর্ব \$\{ep\}"/);
  assert.match(ai, /export function outlinePrompt\(/);
  assert.match(ai, /export function partPrompt\(/);
  assert.match(ai, /"type":"chat"/);
  assert.match(ai, /oldage \(old-age home, বৃদ্ধাশ্রম\)/);
  // non-village dialogue writing is preserved
  assert.match(ai, /mix narration with character dialogue/);
  // teacher archetype + prop schema
  assert.match(ai, /village school teacher \(panjabi, glasses true, prop redpen\)/);
  assert.match(ai, /"prop":"none\|redpen\|book\|envelope"/);
});

test('art registries: oldage bg added, poses unchanged, props exported', () => {
  assert.equal(Object.keys(art.BGS).length, 28);
  assert.equal(art.BGS.oldage, 'বৃদ্ধাশ্রম');
  assert.equal(art.POSES.length, 17);
  assert.deepEqual(art.PROPS, ['none', 'redpen', 'book', 'envelope']);
  assert.equal(art.newChar().prop, 'none');
  assert.equal(art.isOutdoor('oldage'), true);
  assert.ok(art.ANIMATED_BGS.includes('oldage'));
});

test('বৃদ্ধাশ্রম painter renders (sign board, layered scene, night too)', () => {
  for (const night of [false, true]) {
    const ctx = stubCtx();
    art.drawBg(ctx, 'oldage', night, { style: 'village', t: 1.2, par: 10 });
    assert.ok(ctx.__calls.length > 300, `oldage night=${night} drew ${ctx.__calls.length} calls`);
    const texts = ctx.__calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);
    assert.ok(texts.includes('বৃদ্ধাশ্রম'), 'sign board text');
  }
});

test('cel look: thicker outlines than the soft illustrated look', () => {
  const ch = art.newChar({ name: 'আব্বা', age: 'old', beard: 'white', glasses: true, outfit: 'panjabi' });
  const soft = stubCtx(); art.drawChar(soft, ch, 800, 790, 1.45, { expr: 'sad', pose: 'idle', t: 0.4 });
  const cel = stubCtx(); art.drawChar(cel, ch, 800, 790, 1.45, { expr: 'sad', pose: 'idle', t: 0.4, cel: true });
  assert.ok(maxLineWidth(cel) > maxLineWidth(soft), `cel ${maxLineWidth(cel)} > soft ${maxLineWidth(soft)}`);
});

test('props render: red pen is red, book and envelope draw without error', () => {
  const pen = stubCtx();
  art.drawChar(pen, art.newChar({ prop: 'redpen', glasses: true, outfit: 'panjabi' }), 800, 790, 1.45, { pose: 'point', t: 0.4, cel: true });
  assert.ok(pen.__calls.some((c) => c[0] === 'set' && c[1] === 'fillStyle' && c[2] === '#d6202a'), 'red pen fill');
  for (const prop of ['book', 'envelope', 'none']) {
    const ctx = stubCtx();
    const r = art.drawChar(ctx, art.newChar({ prop }), 800, 790, 1.45, { pose: 'idle', t: 0.4, cel: true });
    assert.ok(r.headX === 800 && ctx.__calls.length > 50, `${prop} renders`);
  }
});

test('village defaults on model select: 9:16, 3 min, karaoke, cut, calm', () => {
  assert.match(cartoon, /setAspect\('9:16'\); P\.story\.minutes = 3; P\.settings\.subs = 'auto'/);
  assert.match(cartoon, /if \(sc\.trans === 'fade'\) sc\.trans = 'cut'/);
  assert.match(cartoon, /P\.model === 'village' \? 'calm'/);
  assert.match(cartoon, /calm: 'শান্ত ধীর জুম \(গ্রামের গল্প\)'/);
  assert.match(cartoon, /watermark === '@yourpage'\) P\.settings\.watermark = ''/);
});

test('ingest: village forces narrator speaker, hard cut, chat scenes', () => {
  assert.match(cartoon, /speaker: village \? '' : spk \? spk\.id : ''/);
  assert.match(cartoon, /trans: village \? 'cut'/);
  assert.match(cartoon, /scn\.type === 'chat' && scn\.chat/);
  assert.match(cartoon, /kind: scn\.chat\.kind === 'single' \? 'single' : 'group'/);
  assert.match(cartoon, /model: P\.model, episode: P\.settings\.episode/);
  // own-script [chat] tag + village autoDirect narration
  assert.match(cartoon, /\\\[chat\\\]/);
  assert.match(cartoon, /sc\.speaker = P\.model === 'village' \? '' : spk/);
});

test('render: waist-up framing, soft bg, chat overlay, badge, karaoke style', () => {
  assert.match(cartoon, /const waist = village && sc\.frame !== 'full'/);
  assert.match(cartoon, /bgImgSoft\(sc\.bg/);
  assert.match(cartoon, /function drawChat\(/);
  assert.match(cartoon, /chat: 'ফোন চ্যাট'/);
  assert.match(cartoon, /#075e54/); // chat header teal
  assert.match(cartoon, /#dcf8c6/); // own-message bubble
  assert.match(cartoon, /function drawEpisodeBadge\(/);
  assert.match(cartoon, /`পর্ব \$\{bnNum\(ep\)\}`/);
  assert.match(cartoon, /'#e91e63'/); // karaoke pink box
  assert.match(cartoon, /setLineDash\(\[7 \* u, 5 \* u\]\)/); // dashed border
  assert.match(cartoon, /done && !village \? '#ffe14d' : '#ffffff'/); // done words stay white
});

test('teacher preset + বাবা archetype + oldage keyword', () => {
  assert.match(cartoon, /'শিক্ষক': \{[^}]*glasses: true, prop: 'redpen' \}/);
  assert.match(cartoon, /'বাবা': \{ age: 'old'[^}]*beard: 'white', glasses: true \}/);
  assert.match(cartoon, /\[\/বৃদ্ধাশ্রম\/, 'oldage'\]/);
});

test('export: 9:16 hook thumbnail beside 16:9, episode settings, chat voice', () => {
  assert.match(cartoon, /data-a="thumb9"/);
  assert.match(cartoon, /const W = portrait \? 720 : 1280; const H = portrait \? 1280 : 720;/);
  assert.match(cartoon, /hook_thumbnail_720x1280\.png/);
  assert.match(cartoon, /thumbnail_1280x720\.png/);
  assert.match(cartoon, /data-x="episode"/);
  assert.match(cartoon, /data-x="episodeBadge"/);
  assert.match(cartoon, /s\.type === 'chat'\) && stripName\(s\.text\)\.trim\(\)/);
});

test('old projects/models regression strings', () => {
  // family demo keeps watermark + bubble-era defaults; village demo is separate
  assert.match(cartoon, /function villageDemoProject\(\)/);
  assert.match(cartoon, /model: 'village', genre: 'village'/);
  assert.match(cartoon, /thumb: \{ title: 'বাবার শেষ চিঠি!', sub: 'পর্ব ১' \}/);
  assert.equal((cartoon.match(/watermark: '@yourpage'/g) || []).length, 1);
  // no credit/gate reads introduced by this model
  assert.doesNotMatch(cartoon, /gate\./);
  assert.doesNotMatch(artSrc, /gate\./);
});
