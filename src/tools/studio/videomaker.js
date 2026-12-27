import { U } from './core';
import { makeAdTemplates, aiAdCopy, AD_CATEGORY } from './ad_templates';
import {
  MUSIC_MOODS, MUSIC_MOOD_IDS, renderMusicBuffer,
  scriptLines, chunkScriptLines, templateScriptLines,
  buildSrtCues, formatSrt, parseSrtText,
  assembleVoiceBuffer, voiceErrorMessage, VOICE_OFFSET_S,
} from './video_audio';
import {
  TRANSITIONS, resolveTransition, transitionState, wordBoost, ctaPulse,
  beatSchedule, scheduleSfx, mixGains, karaokeAt, shiftCues,
} from './video_fx';
/* eslint-disable no-mixed-operators, no-loop-func, no-sequences, no-unused-expressions, no-param-reassign */

// ───────────────────────────────────────────────────────────────────────────
// Video Maker — code-based short videos for Reels / Shorts / TikTok / Stories,
// square posts and YouTube. 41 templates (incl. 19 Bangla Business Ad
// templates from ad_templates.js — 16 product offers + 3 chapter/step-
// slide ads), all drawn on a canvas as a pure
// function of time, so preview and export are frame-identical.
//  • Export: MP4 (H.264) / WebM via WebCodecs (faster than real time) with
//    music + voice-over mixed in. Falls back to real-time recording.
//  • Audio: AI voice (Cartoon Story TTS chain — Gemini/Azure rotation,
//    own → vault (Pro/included) → admin), generated background music
//    (in-browser synth, video_audio.js), SRT export/import for voicing
//    separately. Uploaded music/voice still work as before.
//  • CSV batch: one video per CSV row (e.g. 30 quotes → 30 reels in a ZIP).
//  • Captions from SRT/VTT, LRC lyrics, audiograms from real audio levels.
//  • Ad FX (video_fx.js, ALL templates): scene transitions, kinetic-text
//    emphasis (key-word punch + highlight sweep + CTA pulse) and
//    synthesized whoosh/pop/ding/cash SFX timed to entrances, mixed with
//    voice + music (ducking) in preview and export identically.
//  • Karaoke subtitles (opt-in, Audio card): burned-in bottom-centre
//    white bold line, spoken word highlighted cyan; word timing is
//    interpolated inside the exact AI-voice clip / imported SRT timings.
// ───────────────────────────────────────────────────────────────────────────

const ASPECTS = { '9:16': [1080, 1920, 'Reels · Shorts · TikTok · Stories'], '1:1': [1080, 1080, 'Square post'], '4:5': [1080, 1350, 'Portrait post'], '16:9': [1920, 1080, 'YouTube · landscape'] };
const RES = { 720: 2 / 3, 1080: 1, 1440: 4 / 3, 2160: 2 };
const THEMES = {
  Midnight: { bg1: '#0f172a', bg2: '#312e81', text: '#ffffff', accent: '#22d3ee', accent2: '#f472b6' },
  Emerald: { bg1: '#022c22', bg2: '#065f46', text: '#ecfdf5', accent: '#34d399', accent2: '#fde047' },
  Sunset: { bg1: '#3b0764', bg2: '#be123c', text: '#fff7ed', accent: '#fb923c', accent2: '#fde047' },
  Ocean: { bg1: '#082f49', bg2: '#0e7490', text: '#f0f9ff', accent: '#38bdf8', accent2: '#a7f3d0' },
  Gold: { bg1: '#0c0a09', bg2: '#292524', text: '#fafaf9', accent: '#eab308', accent2: '#fde68a' },
  Neon: { bg1: '#05010f', bg2: '#1e0336', text: '#ffffff', accent: '#ff2e88', accent2: '#00e5ff' },
  Coral: { bg1: '#fff1f2', bg2: '#ffe4e6', text: '#111827', accent: '#e11d48', accent2: '#f59e0b' },
  Paper: { bg1: '#faf7f2', bg2: '#efe7db', text: '#1c1917', accent: '#0f766e', accent2: '#b45309' },
  Mint: { bg1: '#ecfeff', bg2: '#d1fae5', text: '#064e3b', accent: '#059669', accent2: '#0284c7' },
  Royal: { bg1: '#1e1b4b', bg2: '#4c1d95', text: '#faf5ff', accent: '#c084fc', accent2: '#facc15' },
  Mono: { bg1: '#0a0a0a', bg2: '#262626', text: '#fafafa', accent: '#fafafa', accent2: '#a3a3a3' },
  Candy: { bg1: '#fdf2f8', bg2: '#e0e7ff', text: '#1e1b4b', accent: '#db2777', accent2: '#7c3aed' },
};
const FONTS = ['Inter', 'Poppins', 'Montserrat', 'Anton', 'Bebas Neue', 'Oswald', 'Playfair Display', 'Lobster', 'Pacifico', 'Roboto Mono', 'Hind Siliguri', 'Noto Sans Bengali', 'Baloo Da 2', 'Galada', 'Arial'];
const BANGLA = new Set(['Hind Siliguri', 'Noto Sans Bengali', 'Baloo Da 2', 'Galada']);

// ── small math / easing helpers ──────────────────────────────────────────
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const pr = (t, a, b) => cl((t - a) / Math.max(1e-6, b - a));
const eo = (x) => 1 - (1 - x) ** 3;
const eb = (x) => { const c = 1.70158; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
const eio = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const lerp = (a, b, x) => a + (b - a) * x;
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const pipe = (s) => String(s).split('|').map((x) => x.trim());
const rgba = (hex, a) => { const [r, g, b] = U.rgb(hex); return `rgba(${r},${g},${b},${a})`; };

// ── text engine (wraps any script incl. Bangla; per-word animation) ─────
function font(S, size, weight = 800) { return `${weight} ${Math.round(size * S.u * S.size)}px "${S.font}", "Hind Siliguri", system-ui, sans-serif`; }
function layout(c, S, text, size, weight, maxW) {
  c.font = font(S, size, weight);
  const str = S.upper ? String(text).toUpperCase() : String(text);
  const out = []; const sp = c.measureText(' ').width;
  str.split('\n').forEach((para) => {
    let line = { words: [], width: 0 };
    para.split(/\s+/).filter(Boolean).forEach((w) => {
      const ww = c.measureText(w).width;
      if (line.words.length && line.width + sp + ww > maxW) { out.push(line); line = { words: [], width: 0 }; }
      line.words.push({ text: w, w: ww, x: line.words.length ? line.width + sp : 0 }); line.width += (line.words.length > 1 ? sp : 0) + ww;
    });
    if (line.words.length) out.push(line);
  });
  const lh = size * S.u * S.size * 1.22;
  let i = 0; out.forEach((l) => l.words.forEach((w) => { w.i = i; i += 1; }));
  return { lines: out, lh, h: out.length * lh, count: i, size, weight };
}
// fx(i, word) → { a, s, col, dy, hl } per word
function words(c, S, L, cx, cy, align = 'center', fx = null, opt = {}) {
  c.font = font(S, L.size, L.weight); c.textBaseline = 'middle';
  const style = opt.style || S.textStyle; const col0 = opt.color || S.th.text;
  L.lines.forEach((ln, li) => {
    const y = cy - L.h / 2 + L.lh * (li + 0.5);
    const x0 = align === 'center' ? cx - ln.width / 2 : align === 'right' ? cx - ln.width : cx;
    if (style === 'box' && !opt.noBox) {
      const vis = ln.words.filter((w) => (fx ? fx(w.i, w).a : 1) > 0.02); if (vis.length) {
        const pad = L.lh * 0.18; const a = Math.max(...vis.map((w) => (fx ? fx(w.i, w).a : 1)));
        c.globalAlpha = a; c.fillStyle = opt.boxColor || rgba(S.th.bg1 === '#ffffff' ? '#000000' : '#000000', 0.55);
        rrect(c, x0 + vis[0].x - pad, y - L.lh * 0.5, vis[vis.length - 1].x + vis[vis.length - 1].w - vis[0].x + pad * 2, L.lh * 0.98, L.lh * 0.2); c.fill(); c.globalAlpha = 1;
      }
    }
    ln.words.forEach((w) => {
      const f = fx ? fx(w.i, w) : {}; const a = f.a ?? 1; if (a <= 0.01) return;
      // Shared kinetic emphasis: key words (price/offer) punch, a highlight
      // sweep travels across the line. Pure function of S.t → export-safe.
      const boost = wordBoost(w.text, w.i, S.t || 0, S.textAnim || 'kinetic');
      c.save(); c.globalAlpha = a; const wx = x0 + w.x + w.w / 2; const wy = y + (f.dy || 0) * S.u;
      c.translate(wx, wy); const s = (f.s ?? 1) * boost.s; c.scale(s, s); c.textAlign = 'center';
      if (f.hl || boost.sweep > 0.03) {
        const p = L.lh * 0.12;
        if (f.hl) { c.fillStyle = f.hl; rrect(c, -w.w / 2 - p, -L.lh * 0.46, w.w + p * 2, L.lh * 0.92, L.lh * 0.16); c.fill(); }
        if (boost.sweep > 0.03) {
          c.save(); rrect(c, -w.w / 2 - p, -L.lh * 0.46, w.w + p * 2, L.lh * 0.92, L.lh * 0.16); c.clip();
          const sx = -w.w / 2 + boost.sweep * (w.w + L.lh * 0.5);
          const gr = c.createLinearGradient(sx - L.lh * 0.35, 0, sx + L.lh * 0.35, 0);
          gr.addColorStop(0, rgba(S.th.accent2, 0));
          gr.addColorStop(0.5, rgba(S.th.accent2, (boost.key ? 0.5 : 0.26) * boost.sweep));
          gr.addColorStop(1, rgba(S.th.accent2, 0));
          c.fillStyle = gr; c.fillRect(-w.w / 2 - p, -L.lh * 0.46, w.w + p * 2, L.lh * 0.92); c.restore();
        }
      }
      if (style === 'shadow') { c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 18 * S.u; c.shadowOffsetY = 4 * S.u; }
      if (style === 'outline') { c.lineJoin = 'round'; c.lineWidth = Math.max(3, L.size * S.u * S.size * 0.14); c.strokeStyle = '#000'; c.strokeText(w.text, 0, 0); }
      c.fillStyle = f.col || col0; c.fillText(w.text, 0, 0); c.restore();
    });
  });
}
function text(c, S, str, x, y, size, opt = {}) {
  const L = layout(c, S, str, size, opt.weight ?? 800, opt.maxW ?? S.W * 0.84);
  words(c, S, L, x, y, opt.align || 'center', opt.a != null || opt.s != null || opt.dy != null ? () => ({ a: opt.a ?? 1, s: opt.s ?? 1, dy: opt.dy || 0 }) : null, opt);
  return L;
}
function rrect(c, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function pill(c, S, label, x, y, size, bg, fg, a = 1, s = 1) {
  c.save(); c.globalAlpha = a; c.font = font(S, size, 800); const w = c.measureText(S.upper ? label.toUpperCase() : label).width; const h = size * S.u * S.size * 1.7;
  c.translate(x, y); const ps = s * ctaPulse(label, S.t || 0, S.textAnim || 'kinetic'); c.scale(ps, ps); c.fillStyle = bg; rrect(c, -w / 2 - h * 0.45, -h / 2, w + h * 0.9, h, h / 2); c.fill();
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(S.upper ? label.toUpperCase() : label, 0, h * 0.04); c.restore(); return w + h * 0.9;
}
function cover(c, img, x, y, w, h, zoom = 1, px = 0.5, py = 0.5) {
  if (!img) return; const iw = img.videoWidth || img.naturalWidth || img.width; const ih = img.videoHeight || img.naturalHeight || img.height; if (!iw || !ih) return;
  const s = Math.max(w / iw, h / ih) * zoom; const dw = iw * s; const dh = ih * s; c.drawImage(img, x + (w - dw) * px, y + (h - dh) * py, dw, dh);
}
function card(c, S, img, x, y, w, h, r, zoom = 1, a = 1) {
  c.save(); c.globalAlpha = a; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 40 * S.u; c.shadowOffsetY = 18 * S.u; c.fillStyle = S.th.bg2; rrect(c, x, y, w, h, r); c.fill(); c.shadowColor = 'transparent';
  c.clip(); if (img) cover(c, img, x, y, w, h, zoom); else { c.fillStyle = rgba(S.th.accent, 0.25); c.fillRect(x, y, w, h); } c.restore();
}

// ── backgrounds, overlays, chrome ────────────────────────────────────────
let GRAIN = null;
function grainTile() { if (GRAIN) return GRAIN; const g = U.canvas(256, 256); const x = g.getContext('2d'); const d = x.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); GRAIN = g; return g; }
async function background(c, S, t, frameFor) {
  const { W, H, th } = S; const b = S.bg;
  if (b === 'solid') { c.fillStyle = th.bg1; c.fillRect(0, 0, W, H); }
  else if ((b === 'image' && S.bgImg) || (b === 'video' && S.bgVideo)) {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    const src = b === 'image' ? S.bgImg : await frameFor(S.bgVideo, t);
    const z = b === 'image' ? 1.04 + 0.1 * (t / S.dur) : 1; cover(c, src, 0, 0, W, H, z, 0.5 + 0.06 * Math.sin(t * 0.2), 0.5);
    c.fillStyle = `rgba(0,0,0,${S.dim})`; c.fillRect(0, 0, W, H);
  } else {
    const a = t * 0.15; const g = c.createLinearGradient(W / 2 + Math.cos(a) * W, H / 2 + Math.sin(a) * H, W / 2 - Math.cos(a) * W, H / 2 - Math.sin(a) * H);
    g.addColorStop(0, th.bg1); g.addColorStop(1, th.bg2); c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (b !== 'flat') {
      [[th.accent, 0.18, 0.3, 0.25], [th.accent2, 0.14, 0.75, 0.7], [th.bg2, 0.3, 0.5, 0.5]].forEach(([col, al, bx, by], i) => {
        const x = W * (bx + 0.12 * Math.sin(t * 0.35 + i * 2)); const y = H * (by + 0.1 * Math.cos(t * 0.3 + i)); const r = Math.max(W, H) * 0.45;
        const rg = c.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, rgba(col, al)); rg.addColorStop(1, rgba(col, 0)); c.fillStyle = rg; c.fillRect(0, 0, W, H);
      });
    }
  }
}
function particles(c, S, t) {
  const { W, H } = S; const k = S.particles; if (k === 'none') return; const n = { snow: 90, bokeh: 26, stars: 120, confetti: 70, dust: 60, hearts: 24 }[k] || 0;
  for (let i = 0; i < n; i += 1) {
    const r1 = hash(i + 1); const r2 = hash(i + 77); const r3 = hash(i + 191); c.save();
    if (k === 'snow') { const y = ((r2 * H + t * (40 + r3 * 70) * S.u) % (H + 20)) - 10; const x = r1 * W + Math.sin(t + i) * 20 * S.u; c.globalAlpha = 0.5 + r3 * 0.5; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, (1.5 + r3 * 3.5) * S.u, 0, 7); c.fill(); }
    if (k === 'bokeh') { const x = r1 * W + Math.sin(t * 0.3 + i) * 40 * S.u; const y = r2 * H + Math.cos(t * 0.25 + i) * 40 * S.u; const r = (30 + r3 * 90) * S.u; const g = c.createRadialGradient(x, y, 0, x, y, r); const col = i % 2 ? S.th.accent : S.th.accent2; g.addColorStop(0, rgba(col, 0.22)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
    if (k === 'stars') { const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (1 + r3 * 2) + i)); c.globalAlpha = tw; c.fillStyle = '#fff'; c.beginPath(); c.arc(r1 * W, r2 * H, (0.8 + r3 * 2) * S.u, 0, 7); c.fill(); }
    if (k === 'confetti') { const y = ((r2 * H * 1.2 + t * (120 + r3 * 160) * S.u) % (H + 60)) - 30; const x = r1 * W + Math.sin(t * 2 + i) * 30 * S.u; c.translate(x, y); c.rotate(t * (2 + r3 * 4) + i); c.fillStyle = [S.th.accent, S.th.accent2, '#ffffff', '#facc15'][i % 4]; c.fillRect(-6 * S.u, -3 * S.u, 12 * S.u, 6 * S.u); }
    if (k === 'dust') { const x = (r1 * W + t * 12 * S.u * (r3 - 0.5)) % W; const y = (r2 * H - t * 10 * S.u * r3 + H) % H; c.globalAlpha = 0.25 + 0.35 * r3; c.fillStyle = S.th.accent2; c.beginPath(); c.arc(x, y, (1 + r3 * 2) * S.u, 0, 7); c.fill(); }
    if (k === 'hearts') { const y = H - ((r2 * H + t * (60 + r3 * 80) * S.u) % (H + 80)) + 40; const x = r1 * W + Math.sin(t + i) * 25 * S.u; const s = (10 + r3 * 18) * S.u; c.globalAlpha = 0.5 + r3 * 0.4; c.fillStyle = i % 2 ? S.th.accent : S.th.accent2; heart(c, x, y, s); }
    c.restore();
  }
}
function heart(c, x, y, s) { c.beginPath(); c.moveTo(x, y + s * 0.3); c.bezierCurveTo(x - s, y - s * 0.4, x - s * 0.5, y - s, x, y - s * 0.45); c.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.4, x, y + s * 0.3); c.fill(); }
function chrome(c, S, t) {
  const { W, H } = S;
  if (S.vignette > 0) { const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${S.vignette})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  if (S.grain > 0) { c.save(); c.globalAlpha = S.grain; c.globalCompositeOperation = 'overlay'; const p = c.createPattern(grainTile(), 'repeat'); c.translate((hash(Math.floor(t * 24)) * 256) | 0, (hash(Math.floor(t * 24) + 9) * 256) | 0); c.fillStyle = p; c.fillRect(-256, -256, W + 512, H + 512); c.restore(); }
  if (S.progress) { c.fillStyle = rgba('#ffffff', 0.18); c.fillRect(0, 0, W, 8 * S.u); c.fillStyle = S.th.accent; c.fillRect(0, 0, W * cl(t / S.dur), 8 * S.u); }
  if (S.handle || S.logo) {
    const y = S.handlePos === 'top' ? 70 * S.u : H - 70 * S.u; let x = W / 2; c.save(); c.globalAlpha = 0.85;
    if (S.logo) { const s = 64 * S.u; const lw = (S.logo.naturalWidth / S.logo.naturalHeight) * s; if (S.handle) { c.font = font(S, 30, 700); x = W / 2 - (lw + 14 * S.u + c.measureText(S.handle).width) / 2 + lw / 2; } c.drawImage(S.logo, x - lw / 2, y - s / 2, lw, s); x += lw / 2 + 14 * S.u; }
    if (S.handle) { c.font = font(S, 30, 700); c.fillStyle = S.th.text; c.textBaseline = 'middle'; c.textAlign = S.logo ? 'left' : 'center'; c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 8 * S.u; c.fillText(S.handle, x, y); }
    c.restore();
  }
}

// ── captions / lyrics parsing ────────────────────────────────────────────
function parseSRT(txt) {
  const tm = (s) => { const m = s.trim().replace(',', '.').match(/(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/); return m ? (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) : 0; };
  return String(txt).replace(/\r/g, '').split(/\n\s*\n/).map((b) => {
    const ls = b.split('\n').filter((l) => l.trim() && !/^WEBVTT/.test(l)); const i = ls.findIndex((l) => l.includes('-->')); if (i < 0) return null;
    const [a, z] = ls[i].split('-->'); return { start: tm(a), end: tm(z.split(' ')[1] ? z.trim().split(' ')[0] : z), text: ls.slice(i + 1).join(' ').replace(/<[^>]+>/g, '') };
  }).filter((x) => x && x.text);
}
function parseLRC(txt, per) {
  const out = []; let auto = 0;
  lines(txt).forEach((l) => { const m = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/); if (m) out.push({ start: +m[1] * 60 + +m[2], text: m[3] }); else { out.push({ start: auto, text: l }); } auto += per; });
  out.sort((a, b) => a.start - b.start); out.forEach((o, i) => { o.end = out[i + 1] ? out[i + 1].start : o.start + per; });
  return out.filter((o) => o.text);
}
function chunkCues(cues, maxWords) {
  const out = []; cues.forEach((q) => { const w = q.text.split(/\s+/).filter(Boolean); const n = Math.ceil(w.length / maxWords); for (let i = 0; i < n; i += 1) { const part = w.slice(i * maxWords, (i + 1) * maxWords); const a = q.start + ((q.end - q.start) * i) / n; const b = q.start + ((q.end - q.start) * (i + 1)) / n; out.push({ start: a, end: b, words: part }); } });
  return out;
}
function drawCaption(c, S, t, chunks, y, style) {
  const q = chunks.find((x) => t >= x.start && t < x.end); if (!q) return;
  const L = layout(c, S, q.words.join(' '), 64, 900, S.W * 0.86); const n = q.words.length; const per = (q.end - q.start) / n; const act = Math.min(n - 1, Math.floor((t - q.start) / per)); const pin = pr(t, q.start, q.start + 0.12);
  words(c, S, L, S.W / 2, y, 'center', (i) => {
    if (style === 'pop') return i > act ? { a: 0 } : { a: 1, s: i === act ? lerp(0.6, 1.08, eb(pr(t, q.start + i * per, q.start + i * per + 0.18))) : 1, col: i === act ? S.th.accent : S.th.text };
    if (style === 'box') return { a: pin, s: lerp(0.9, 1, eo(pin)) };
    if (style === 'karaoke') return { a: 1, col: i <= act ? S.th.accent : S.th.text };
    return { a: pin, s: i === act ? 1.08 : 1, hl: i === act ? S.th.accent : null, col: i === act ? (S.th.bg1 === '#0a0a0a' ? '#000' : '#111') : S.th.text };
  }, { style: style === 'box' ? 'box' : 'outline', noBox: style !== 'box' });
}

// ── decorations for greetings ────────────────────────────────────────────
function crescent(c, x, y, r, col) { c.save(); c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(x + r * 0.42, y - r * 0.18, r * 0.86, 0, 7); c.fill(); c.restore(); }
function star(c, x, y, r, col, pts = 5) { c.save(); c.fillStyle = col; c.beginPath(); for (let i = 0; i < pts * 2; i += 1) { const rr = i % 2 ? r * 0.45 : r; const a = (i * Math.PI) / pts - Math.PI / 2; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); c.restore(); }
function lantern(c, S, x, y, s, t, col) { const sw = Math.sin(t * 1.5 + x) * 0.08; c.save(); c.translate(x, 0); c.rotate(sw); c.strokeStyle = rgba(S.th.text, 0.5); c.lineWidth = 2 * S.u; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, y - s); c.stroke(); const g = c.createRadialGradient(0, y, 0, 0, y, s * 2.4); g.addColorStop(0, rgba(col, 0.45)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(-s * 2.4, y - s * 2.4, s * 4.8, s * 4.8); c.fillStyle = col; rrect(c, -s * 0.55, y - s * 0.9, s * 1.1, s * 1.8, s * 0.4); c.fill(); c.fillStyle = rgba('#000000', 0.25); c.fillRect(-s * 0.6, y - s, s * 1.2, s * 0.18); c.fillRect(-s * 0.6, y + s * 0.82, s * 1.2, s * 0.18); c.restore(); }
function firework(c, S, x, y, t0, t, col, seed) { const p = pr(t, t0, t0 + 1.6); if (p <= 0 || p >= 1) return; const n = 26; for (let i = 0; i < n; i += 1) { const a = (i / n) * Math.PI * 2 + seed; const d = eo(p) * 220 * S.u * (0.7 + hash(seed + i) * 0.5); c.globalAlpha = 1 - p; c.fillStyle = col; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d + p * p * 60 * S.u, 4 * S.u * (1 - p * 0.5), 0, 7); c.fill(); } c.globalAlpha = 1; }

// ── code highlighting for the typing template ────────────────────────────
const KW = /\b(const|let|var|function|return|if|else|for|while|import|from|export|default|class|new|async|await|def|print|try|catch|in|of|true|false|null|None|True|False|this|self|=>)\b/;
function tokens(line) { const re = /(\/\/.*$|#.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b|=>|\s+|.)/g; return (line.match(re) || []).map((tk) => ({ t: tk, k: /^(\/\/|#)/.test(tk) ? 'c' : /^["'`]/.test(tk) ? 's' : /^\d/.test(tk) ? 'n' : KW.test(tk) && tk.match(KW)[0] === tk ? 'k' : /^[A-Z]/.test(tk) ? 'y' : 'p' })); }

// ═════════════════════════════ TEMPLATES ═════════════════════════════════
const T = {};
const def = (id, o) => { T[id] = { id, ...o }; };

def('quote', { name: 'Quote Reel', cat: 'Social', desc: 'Words pop in one by one, then the author.', icon: '❝',
  fields: [{ k: 'quote', l: 'Quote', type: 'area', v: 'The best way to predict the future is to create it.' }, { k: 'author', l: 'Author', type: 'text', v: 'Peter Drucker' }, { k: 'anim', l: 'Animation', type: 'select', o: ['Word pop', 'Typewriter', 'Rise up', 'Blur fade'], v: 'Word pop' }, { k: 'speed', l: 'Seconds per word', type: 'num', v: 0.28, min: 0.08, max: 1, step: 0.02 }],
  dur: (d) => Math.max(6, 1 + String(d.quote).split(/\s+/).length * d.speed + 3),
  draw(c, S, t, d) {
    const { W, H, th } = S; const L = layout(c, S, d.quote, S.H > S.W ? 76 : 64, 800, W * 0.8); const y = H * 0.46;
    c.save(); c.globalAlpha = eo(pr(t, 0.1, 0.8)) * 0.9; c.fillStyle = th.accent; c.font = `900 ${Math.round(300 * S.u)}px Georgia, serif`; c.textAlign = 'center'; c.fillText('“', W / 2, y - L.h / 2 - 20 * S.u); c.restore();
    const st = 0.7; const chars = String(d.quote).length;
    words(c, S, L, W / 2, y, 'center', (i, w) => {
      const p = pr(t, st + i * d.speed, st + i * d.speed + 0.35);
      if (d.anim === 'Typewriter') { const shown = (t - st) / (d.speed * L.count) * chars; return { a: w.i <= L.count * (shown / chars) ? 1 : 0 }; }
      if (d.anim === 'Rise up') return { a: eo(p), dy: (1 - eo(p)) * 40 };
      if (d.anim === 'Blur fade') return { a: p, s: lerp(1.15, 1, eo(p)) };
      return { a: p > 0 ? 1 : 0, s: p > 0 ? lerp(0.4, 1, eb(p)) : 0 };
    });
    const ta = st + L.count * d.speed + 0.2; const p = eo(pr(t, ta, ta + 0.6));
    if (d.author) text(c, S, `— ${d.author}`, W / 2, y + L.h / 2 + 90 * S.u + (1 - p) * 30 * S.u, 40, { a: p, weight: 600, color: th.accent2 });
  } });

def('textStory', { name: 'Text Story', cat: 'Social', desc: 'Hook banner + story told sentence by sentence (Reddit / POV style).', icon: '📖',
  fields: [{ k: 'title', l: 'Hook / title', type: 'text', v: 'My boss asked me to work for free…' }, { k: 'story', l: 'Story (sentences split automatically)', type: 'area', v: 'Last Friday my boss called me into his office. He said the company needed volunteers for the weekend. I asked if it was paid. He laughed and said it was "for the team". So I brought the whole team. To the beach. Monday was very quiet.' }, { k: 'wpm', l: 'Reading speed (words / min)', type: 'num', v: 190, min: 80, max: 400, step: 10 }, { k: 'pos', l: 'Text position', type: 'select', o: ['Centre', 'Lower third', 'Upper'], v: 'Centre' }],
  prep(d) { const s = String(d.story).replace(/\n+/g, ' ').match(/[^.!?।]+[.!?।]+["”]?|[^.!?।]+$/g) || []; let at = 2.2; return s.map((x) => x.trim()).filter(Boolean).map((x) => { const len = Math.max(1.4, (x.split(/\s+/).length / d.wpm) * 60 + 0.5); const o = { text: x, start: at, end: at + len }; at += len; return o; }); },
  dur(d) { const p = this.prep(d); return (p.length ? p[p.length - 1].end : 3) + 1.5; },
  draw(c, S, t, d) {
    const { W, H, th } = S; const p = eo(pr(t, 0.1, 0.6)); const hy = H * (S.H > S.W ? 0.14 : 0.16);
    text(c, S, d.title, W / 2, hy, 52, { a: p, s: lerp(0.9, 1, p), style: 'box', boxColor: th.accent, color: th.bg1, maxW: W * 0.86 });
    const cues = this.prep(d); const q = cues.find((x) => t >= x.start && t < x.end) || (t >= (cues[cues.length - 1] || {}).end ? cues[cues.length - 1] : null); if (!q) return;
    const y = d.pos === 'Lower third' ? H * 0.72 : d.pos === 'Upper' ? H * 0.34 : H * 0.52; const L = layout(c, S, q.text, 62, 800, W * 0.84); const per = (q.end - q.start - 0.3) / L.count;
    words(c, S, L, W / 2, y, 'center', (i) => { const a = pr(t, q.start + i * per, q.start + i * per + 0.12); return { a: Math.max(0.0, a), dy: (1 - eo(a)) * 12 }; });
  } });

def('facts', { name: 'Rapid-Fire Facts', cat: 'Social', desc: 'Hook, then numbered facts every few seconds, then a call to action.', icon: '⚡',
  fields: [{ k: 'hook', l: 'Hook', type: 'text', v: '5 facts you did not know about space' }, { k: 'facts', l: 'Facts (one per line)', type: 'area', v: 'A day on Venus is longer than its year.\nNeutron stars can spin 600 times a second.\nThere is a planet made partly of diamond.\nFootprints on the Moon will last millions of years.\nSpace is completely silent.' }, { k: 'per', l: 'Seconds per fact', type: 'num', v: 4, min: 2, max: 10, step: 0.5 }, { k: 'cta', l: 'Ending call to action', type: 'text', v: 'Follow for more!' }],
  dur: (d) => 2.6 + lines(d.facts).length * d.per + 2.2,
  draw(c, S, t, d) {
    const { W, H, th } = S; const F = lines(d.facts); const ft = 2.6;
    if (t < ft + 0.3) { const p = eb(pr(t, 0.1, 0.7)); text(c, S, d.hook, W / 2, H * 0.48, 78, { a: cl(1 - pr(t, ft - 0.2, ft + 0.2)) * cl(p * 2), s: lerp(0.6, 1, p), maxW: W * 0.82 }); }
    const k = Math.floor((t - ft) / d.per);
    if (k >= 0 && k < F.length) {
      const lt = t - ft - k * d.per; const pin = eb(pr(lt, 0, 0.45)); const pout = pr(lt, d.per - 0.3, d.per); const a = 1 - pout;
      c.save(); c.globalAlpha = a; const r = 92 * S.u; const cx = W / 2; const cy = H * 0.3; c.translate(cx, cy); c.scale(pin, pin); c.fillStyle = th.accent; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      c.fillStyle = th.bg1; c.font = font(S, 84, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`#${k + 1}`, 0, 6 * S.u); c.restore();
      const L = layout(c, S, F[k], 64, 800, W * 0.82); const per = 0.9 / Math.max(1, L.count);
      words(c, S, L, W / 2, H * 0.56, 'center', (i) => { const p = pr(lt, 0.3 + i * per, 0.3 + i * per + 0.25); return { a: p * a, dy: (1 - eo(p)) * 24 }; });
      F.forEach((_, j) => { c.fillStyle = j <= k ? th.accent : rgba(th.text, 0.3); c.beginPath(); c.arc(W / 2 + (j - (F.length - 1) / 2) * 34 * S.u, H * 0.82, (j === k ? 10 : 7) * S.u, 0, 7); c.fill(); });
    }
    const ct = ft + F.length * d.per; if (t >= ct) { const p = eb(pr(t, ct, ct + 0.5)); pill(c, S, d.cta, W / 2, H * 0.5, 56, th.accent, th.bg1, cl(p * 2), lerp(0.6, 1, p)); }
  } });

def('countdown', { name: 'Top-N Countdown', cat: 'Social', desc: 'Ranked list with giant numbers and optional images per item.', icon: '🔢',
  fields: [{ k: 'title', l: 'Title', type: 'text', v: 'Top 5 places to visit in Bangladesh' }, { k: 'items', l: 'Items ("Name | subtitle" per line)', type: 'area', v: "Cox's Bazar | World's longest sea beach\nSundarbans | Home of the Royal Bengal tiger\nSajek Valley | Above the clouds\nSreemangal | Tea capital\nSaint Martin | Coral island" }, { k: 'images', l: 'Images (one per item, optional)', type: 'images' }, { k: 'order', l: 'Order', type: 'select', o: ['Count down (N → 1)', 'Count up (1 → N)'], v: 'Count down (N → 1)' }, { k: 'per', l: 'Seconds per item', type: 'num', v: 3.6, min: 2, max: 10, step: 0.2 }],
  dur: (d) => 2.4 + lines(d.items).length * d.per + 0.6,
  draw(c, S, t, d) {
    const { W, H, th } = S; const I = lines(d.items).map(pipe); const n = I.length; const ft = 2.4; const imgs = S.assets.images || [];
    if (t < ft) { const p = eb(pr(t, 0.1, 0.8)); text(c, S, d.title, W / 2, H * 0.47, 80, { a: cl(1 - pr(t, ft - 0.3, ft)) * cl(p * 2), s: lerp(0.7, 1, p), maxW: W * 0.82 }); return; }
    const k = Math.min(n - 1, Math.floor((t - ft) / d.per)); const lt = t - ft - k * d.per; const idx = d.order.startsWith('Count down') ? n - 1 - k : k; const num = idx + 1;
    const pin = eo(pr(lt, 0, 0.5)); const slide = (1 - pin) * W * 0.6; const img = imgs[idx % Math.max(1, imgs.length)];
    const portrait = H > W; const cw = portrait ? W * 0.8 : W * 0.42; const ch = portrait ? H * 0.38 : H * 0.62; const cx = portrait ? (W - cw) / 2 : W * 0.5; const cy = portrait ? H * 0.34 : (H - ch) / 2;
    if (imgs.length) card(c, S, img, cx + slide, cy, cw, ch, 36 * S.u, 1.02 + 0.08 * pr(lt, 0, d.per), pin);
    c.save(); c.globalAlpha = pin; c.font = `900 ${Math.round((portrait ? 300 : 360) * S.u * S.size)}px "${S.font}", system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = th.accent;
    c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 30 * S.u; const nx = portrait ? W / 2 : W * 0.24; const ny = portrait ? (imgs.length ? H * 0.2 : H * 0.36) : H * 0.42; c.fillText(String(num), nx - slide * 0.4, ny); c.restore();
    const ty = portrait ? (imgs.length ? H * 0.8 : H * 0.6) : H * 0.75; const tx = portrait ? W / 2 : W * 0.24;
    text(c, S, I[idx][0], tx, ty, portrait ? 70 : 56, { a: eo(pr(lt, 0.25, 0.7)), maxW: portrait ? W * 0.84 : W * 0.4 });
    if (I[idx][1]) text(c, S, I[idx][1], tx, ty + (portrait ? 90 : 70) * S.u, 38, { a: eo(pr(lt, 0.45, 0.9)), weight: 500, color: rgba(th.text, 0.8), maxW: portrait ? W * 0.84 : W * 0.4 });
  } });

def('mythTruth', { name: 'Myth vs Truth', cat: 'Social', desc: 'Myth card gets struck through, then the truth pops in.', icon: '❌',
  fields: [{ k: 'topic', l: 'Topic', type: 'text', v: 'Health myths' }, { k: 'pairs', l: 'Pairs ("Myth | Truth" per line)', type: 'area', v: 'You only use 10% of your brain | You use almost all of it every day\nCracking knuckles causes arthritis | Studies found no link\nSugar makes kids hyper | Controlled trials show no effect' }, { k: 'per', l: 'Seconds per pair', type: 'num', v: 6, min: 3, max: 12, step: 0.5 }],
  dur: (d) => 2 + lines(d.pairs).length * d.per,
  draw(c, S, t, d) {
    const { W, H } = S; const P = lines(d.pairs).map(pipe); if (t < 2) { const p = eb(pr(t, 0, 0.6)); text(c, S, d.topic, W / 2, H * 0.47, 84, { a: cl(1 - pr(t, 1.7, 2)) * cl(p * 2), s: lerp(0.7, 1, p) }); return; }
    const k = Math.min(P.length - 1, Math.floor((t - 2) / d.per)); const lt = t - 2 - k * d.per; const half = d.per * 0.45; const [m, tr] = P[k];
    const pm = eb(pr(lt, 0, 0.4)); pill(c, S, 'MYTH', W / 2, H * 0.26, 46, '#dc2626', '#fff', pm, lerp(0.5, 1, pm));
    const L = layout(c, S, m, 58, 800, W * 0.8); const my = H * 0.38; const fade = lt > half ? 0.35 : 1;
    words(c, S, L, W / 2, my, 'center', () => ({ a: eo(pr(lt, 0.2, 0.6)) * fade }));
    const sp = eio(pr(lt, half - 0.9, half - 0.3)); if (sp > 0) { c.strokeStyle = '#dc2626'; c.lineWidth = 10 * S.u; c.lineCap = 'round'; L.lines.forEach((ln, li) => { const y = my - L.h / 2 + L.lh * (li + 0.5); const x0 = W / 2 - ln.width / 2; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + ln.width * sp, y); c.stroke(); }); }
    if (lt > half) { const pt = eb(pr(lt, half, half + 0.45)); pill(c, S, 'TRUTH', W / 2, H * 0.58, 46, '#16a34a', '#fff', cl(pt * 2), lerp(0.5, 1, pt)); text(c, S, tr, W / 2, H * 0.7, 62, { a: eo(pr(lt, half + 0.2, half + 0.7)), maxW: W * 0.8, color: '#86efac' }); }
  } });

def('quiz', { name: 'Quiz / Guess', cat: 'Social', desc: 'Question, options, ticking timer ring, then the answer is revealed.', icon: '❓',
  fields: [{ k: 'question', l: 'Question', type: 'text', v: 'Which planet has the most moons?' }, { k: 'options', l: 'Options (one per line)', type: 'area', v: 'Jupiter\nSaturn\nUranus\nNeptune' }, { k: 'answer', l: 'Correct option number', type: 'num', v: 2, min: 1, max: 6, step: 1 }, { k: 'think', l: 'Thinking time (s)', type: 'num', v: 5, min: 2, max: 15, step: 1 }, { k: 'explain', l: 'Explanation (optional)', type: 'text', v: 'Saturn has 274 confirmed moons.' }],
  dur: (d) => 2.2 + d.think + 4,
  draw(c, S, t, d) {
    const { W, H, th } = S; const O = lines(d.options); const qa = eo(pr(t, 0.1, 0.6)); const portrait = H > W;
    text(c, S, d.question, W / 2, H * (portrait ? 0.2 : 0.17), 62, { a: qa, s: lerp(0.9, 1, qa), maxW: W * 0.84 });
    const rv = 2.2 + d.think; const bw = W * (portrait ? 0.8 : 0.6); const bh = 104 * S.u; const gap = 26 * S.u; const top = H * (portrait ? 0.34 : 0.3);
    O.forEach((o, i) => {
      const p = eo(pr(t, 0.6 + i * 0.15, 1.1 + i * 0.15)); const x = (W - bw) / 2 + (1 - p) * W * 0.4 * (i % 2 ? 1 : -1); const y = top + i * (bh + gap);
      const ok = i + 1 === +d.answer; const rp = pr(t, rv, rv + 0.4); let bg = rgba(th.text, 0.12); if (rp > 0) bg = ok ? '#16a34a' : rgba('#dc2626', 0.35 + 0.0);
      c.save(); c.globalAlpha = p * (rp > 0 && !ok ? 0.6 : 1); c.fillStyle = bg; rrect(c, x, y, bw, bh, bh / 2); c.fill(); c.strokeStyle = rgba(th.text, 0.25); c.lineWidth = 2 * S.u; c.stroke();
      c.fillStyle = th.accent; c.beginPath(); c.arc(x + bh / 2, y + bh / 2, bh * 0.36, 0, 7); c.fill(); c.fillStyle = th.bg1; c.font = font(S, 40, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String.fromCharCode(65 + i), x + bh / 2, y + bh / 2 + 2 * S.u);
      c.fillStyle = th.text; c.font = font(S, 42, 700); c.textAlign = 'left'; c.fillText(S.upper ? o.toUpperCase() : o, x + bh * 1.05, y + bh / 2 + 2 * S.u);
      if (rp > 0 && ok) { c.fillStyle = '#fff'; c.font = font(S, 48, 900); c.textAlign = 'right'; c.fillText('✓', x + bw - bh * 0.4, y + bh / 2); } c.restore();
    });
    const ty = top + O.length * (bh + gap) + 110 * S.u; const tp = pr(t, 2.2, rv);
    if (t < rv + 0.4) { const r = 70 * S.u; c.lineWidth = 12 * S.u; c.strokeStyle = rgba(th.text, 0.2); c.beginPath(); c.arc(W / 2, ty, r, 0, 7); c.stroke(); c.strokeStyle = th.accent; c.beginPath(); c.arc(W / 2, ty, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - tp)); c.stroke(); c.fillStyle = th.text; c.font = font(S, 60, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(Math.max(0, Math.ceil(d.think - (t - 2.2)))), W / 2, ty + 3 * S.u); }
    else if (d.explain) text(c, S, d.explain, W / 2, ty, 44, { a: eo(pr(t, rv + 0.5, rv + 1)), weight: 600, maxW: W * 0.84, color: th.accent2 });
  } });

def('thisOrThat', { name: 'This or That', cat: 'Social', desc: 'Would-you-rather split screen with an animated vote result.', icon: '🆚',
  fields: [{ k: 'title', l: 'Title', type: 'text', v: 'Would you rather…' }, { k: 'a', l: 'Option A', type: 'text', v: 'Live by the beach' }, { k: 'b', l: 'Option B', type: 'text', v: 'Live in the mountains' }, { k: 'imgA', l: 'Image A', type: 'image' }, { k: 'imgB', l: 'Image B', type: 'image' }, { k: 'pct', l: 'Votes for A (%)', type: 'num', v: 58, min: 0, max: 100, step: 1 }],
  dur: () => 9,
  draw(c, S, t, d) {
    const { W, H, th } = S; const portrait = H >= W; const p = eo(pr(t, 0.2, 0.9));
    const halves = portrait ? [[0, 0, W, H / 2], [0, H / 2, W, H / 2]] : [[0, 0, W / 2, H], [W / 2, 0, W / 2, H]]; const cols = [th.accent, th.accent2]; const imgs = [S.assets.imgA, S.assets.imgB]; const lab = [d.a, d.b];
    halves.forEach(([x, y, w, h], i) => { c.save(); const off = (1 - p) * (portrait ? (i ? H / 2 : -H / 2) : (i ? W / 2 : -W / 2)); c.translate(portrait ? 0 : off, portrait ? off : 0); c.beginPath(); c.rect(x, y, w, h); c.clip(); if (imgs[i]) { cover(c, imgs[i], x, y, w, h, 1.05 + 0.05 * t / 9); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x, y, w, h); } else { c.fillStyle = rgba(cols[i], 0.85); c.fillRect(x, y, w, h); }
      text(c, S, lab[i], x + w / 2, y + h / 2, 64, { maxW: w * 0.8 }); const rp = eo(pr(t, 4.2, 5.4)); if (rp > 0) { const pc = i ? 100 - d.pct : d.pct; text(c, S, `${Math.round(pc * rp)}%`, x + w / 2, y + h / 2 + 110 * S.u, 84, { color: '#fff' }); } c.restore(); });
    const op = eb(pr(t, 0.9, 1.4)); c.save(); c.translate(W / 2, H / 2); c.scale(op, op); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 78 * S.u, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = font(S, 54, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('OR', 0, 3 * S.u); c.restore();
    text(c, S, d.title, W / 2, portrait ? 110 * S.u : 80 * S.u, 50, { a: eo(pr(t, 0, 0.5)), style: 'box' });
  } });

def('lyrics', { name: 'Lyrics / Kinetic Text', cat: 'Music', desc: 'Timed lines (LRC "[00:12.5] line" or plain) with karaoke highlight or word pops.', icon: '🎵',
  fields: [{ k: 'lines', l: 'Lines — LRC timestamps optional', type: 'area', v: '[00:00.5] Every word you write\n[00:03.0] Becomes a moving light\n[00:05.8] Tell your story bright\n[00:08.6] And make the whole screen bright' }, { k: 'per', l: 'Seconds per line (plain lines)', type: 'num', v: 2.8, min: 1, max: 8, step: 0.1 }, { k: 'style', l: 'Style', type: 'select', o: ['Karaoke', 'Word pop', 'Slide lines', 'Big centre'], v: 'Karaoke' }],
  dur(d) { const L = parseLRC(d.lines, d.per); return L.length ? L[L.length - 1].end + 2 : 5; },
  draw(c, S, t, d) {
    const { W, H, th } = S; const L = parseLRC(d.lines, d.per); const k = L.findIndex((x) => t >= x.start && t < x.end); const i = k < 0 ? (t >= (L[L.length - 1] || {}).end ? L.length - 1 : -1) : k; if (i < 0) return;
    const q = L[i]; const lp = pr(t, q.start, q.end);
    if (d.style !== 'Big centre') { if (L[i - 1]) text(c, S, L[i - 1].text, W / 2, H * 0.38, 44, { a: 0.35, weight: 600 }); if (L[i + 1]) text(c, S, L[i + 1].text, W / 2, H * 0.62, 44, { a: 0.35, weight: 600 }); }
    const Lay = layout(c, S, q.text, d.style === 'Big centre' ? 96 : 72, 900, W * 0.84); const n = Lay.count; const pin = eo(pr(t, q.start, q.start + 0.3));
    words(c, S, Lay, W / 2, H * 0.5 + (d.style === 'Slide lines' ? (1 - pin) * 60 * S.u : 0), 'center', (w) => {
      const wp = pr(lp, w / n, (w + 1) / n);
      if (d.style === 'Karaoke') return { a: pin, col: wp > 0 ? th.accent : th.text, s: wp > 0 && wp < 1 ? 1.06 : 1 };
      if (d.style === 'Word pop') return wp > 0 ? { a: 1, s: lerp(0.5, 1, eb(cl(wp * 3))) } : { a: 0 };
      return { a: pin, s: d.style === 'Big centre' ? lerp(1.2, 1, pin) : 1 };
    });
  } });

def('captions', { name: 'Caption Video (SRT)', cat: 'Music', desc: 'Your video + SRT/VTT (or plain text) → TikTok-style burned-in captions.', icon: '💬', needs: 'video',
  fields: [{ k: 'video', l: 'Video', type: 'video' }, { k: 'srt', l: 'Subtitle file (.srt / .vtt) — optional', type: 'srt' }, { k: 'text', l: 'Or plain transcript (timed evenly)', type: 'area', v: 'Upload your video and subtitles and every word lights up as it is spoken' }, { k: 'style', l: 'Caption style', type: 'select', o: ['Word highlight', 'Pop word', 'Karaoke', 'Boxed line'], v: 'Word highlight' }, { k: 'pos', l: 'Position', type: 'select', o: ['Lower third', 'Centre', 'Top'], v: 'Lower third' }, { k: 'max', l: 'Max words on screen', type: 'num', v: 4, min: 1, max: 10, step: 1 }],
  dur: (d, S) => (S.assets.video && S.assets.video.duration) || 8,
  prep(d, S) { const dur = this.dur(d, S); let cues = S.assets.srt || []; if (!cues.length) { const w = String(d.text).split(/\s+/).filter(Boolean); cues = [{ start: 0.2, end: dur - 0.2, text: w.join(' ') }]; } return chunkCues(cues, Math.max(1, d.max | 0)); },
  async draw(c, S, t, d, frameFor) {
    const { W, H } = S; if (S.assets.video) { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); cover(c, await frameFor(S.assets.video, t), 0, 0, W, H); } else text(c, S, 'Add a video', W / 2, H / 2, 50, { a: 0.6 });
    const y = d.pos === 'Centre' ? H * 0.5 : d.pos === 'Top' ? H * 0.2 : H * 0.74; drawCaption(c, S, t, this.prep(d, S), y, { 'Word highlight': 'hl', 'Pop word': 'pop', Karaoke: 'karaoke', 'Boxed line': 'box' }[d.style]);
  } });

def('podcast', { name: 'Podcast Audiogram', cat: 'Music', desc: 'Cover art + waveform driven by your real audio, with optional captions.', icon: '🎙',
  fields: [{ k: 'audio', l: 'Audio (MP3 / WAV / M4A)', type: 'audio' }, { k: 'cover', l: 'Cover image', type: 'image' }, { k: 'title', l: 'Title', type: 'text', v: 'The Creator Show' }, { k: 'sub', l: 'Episode / subtitle', type: 'text', v: 'Ep. 12 · How to grow on Shorts' }, { k: 'wave', l: 'Waveform', type: 'select', o: ['Bars', 'Mirror', 'Circle', 'Line'], v: 'Bars' }, { k: 'srt', l: 'Captions (.srt, optional)', type: 'srt' }, { k: 'len', l: 'Length if no audio (s)', type: 'num', v: 12, min: 3, max: 180, step: 1 }],
  dur: (d, S) => (S.assets.audio ? Math.min(600, S.assets.audio.duration) : d.len),
  draw(c, S, t, d) {
    const { W, H, th } = S; const env = S.assets.audioEnv; const lvl = (tt) => (env ? env[Math.min(env.length - 1, Math.max(0, Math.floor(tt * 60)))] : 0.3 + 0.3 * Math.abs(Math.sin(tt * 9) * Math.sin(tt * 2.3)));
    if (S.assets.cover) { c.save(); c.filter = `blur(${40 * S.u}px) brightness(.45)`; cover(c, S.assets.cover, -40, -40, W + 80, H + 80); c.restore(); }
    const portrait = H > W; const cs = (portrait ? W * 0.62 : H * 0.5); const cx = W / 2; const cy = portrait ? H * 0.34 : H * 0.42; const pulse = 1 + lvl(t) * 0.04;
    if (d.wave === 'Circle') { const n = 96; for (let i = 0; i < n; i += 1) { const a = (i / n) * Math.PI * 2; const v = lvl(t - i * 0.004); const r0 = cs * 0.56; const r1 = r0 + 20 * S.u + v * 110 * S.u; c.strokeStyle = i % 2 ? th.accent : th.accent2; c.lineWidth = 6 * S.u; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke(); } }
    c.save(); c.translate(cx, cy); c.scale(pulse, pulse); card(c, S, S.assets.cover, -cs / 2, -cs / 2, cs, cs, d.wave === 'Circle' ? cs / 2 : 28 * S.u); c.restore();
    text(c, S, d.title, W / 2, cy + cs / 2 + 90 * S.u, 58, { maxW: W * 0.86 }); text(c, S, d.sub, W / 2, cy + cs / 2 + 160 * S.u, 36, { weight: 500, color: rgba(th.text, 0.8), maxW: W * 0.86 });
    const wy = portrait ? H * 0.78 : H * 0.86; const ww = W * 0.84; const n = 64;
    if (d.wave === 'Bars' || d.wave === 'Mirror') for (let i = 0; i < n; i += 1) { const v = lvl(t - (n - i) * 0.02); const bh = (12 + v * 160) * S.u; const x = (W - ww) / 2 + (i / n) * ww; c.fillStyle = i / n < cl(t / S.dur) ? th.accent : rgba(th.text, 0.55); rrect(c, x, d.wave === 'Mirror' ? wy - bh / 2 : wy - bh, ww / n * 0.6, bh, 4 * S.u); c.fill(); }
    if (d.wave === 'Line') { c.strokeStyle = th.accent; c.lineWidth = 5 * S.u; c.beginPath(); for (let i = 0; i <= 200; i += 1) { const x = (W - ww) / 2 + (i / 200) * ww; const v = lvl(t - (200 - i) * 0.006); c.lineTo(x, wy + Math.sin(i * 0.5 + t * 8) * v * 70 * S.u); } c.stroke(); }
    if (S.assets.srt) drawCaption(c, S, t, chunkCues(S.assets.srt, 5), portrait ? H * 0.9 : H * 0.7, 'karaoke');
  } });

def('product', { name: 'Product Promo / Sale', cat: 'Marketing', desc: 'Discount badge, product carousel, old → new price and a pulsing CTA.', icon: '🛍',
  fields: [{ k: 'name', l: 'Product name', type: 'text', v: 'Wireless Headphones' }, { k: 'tagline', l: 'Tagline', type: 'text', v: '40 hours battery · Deep bass' }, { k: 'images', l: 'Product images (1–5)', type: 'images' }, { k: 'badge', l: 'Badge', type: 'text', v: '50% OFF' }, { k: 'old', l: 'Old price', type: 'text', v: '৳4,999' }, { k: 'price', l: 'New price', type: 'text', v: '৳2,499' }, { k: 'cta', l: 'Call to action', type: 'text', v: 'Order now' }, { k: 'shop', l: 'Shop / website', type: 'text', v: 'www.yourshop.com' }],
  dur: (d, S) => 2 + Math.max(1, (S.assets.images || []).length) * 2.2 + 3.2,
  draw(c, S, t, d) {
    const { W, H, th } = S; const imgs = S.assets.images || []; const n = Math.max(1, imgs.length); const portrait = H >= W;
    const bp = eb(pr(t, 0.1, 0.7)); c.save(); c.translate(W * 0.78, H * (portrait ? 0.12 : 0.18)); c.rotate(-0.18 + Math.sin(t * 3) * 0.03); c.scale(bp, bp); star(c, 0, 0, 120 * S.u, th.accent2, 14); c.fillStyle = th.bg1; c.font = font(S, 40, 900); c.textAlign = 'center'; c.textBaseline = 'middle';
    const bl = layout(c, S, d.badge, 38, 900, 180 * S.u); words(c, S, bl, 0, 0, 'center', null, { color: '#111', style: 'plain' }); c.restore();
    const k = Math.min(n - 1, Math.floor(cl(t - 1, 0, 99) / 2.2)); const lt = cl(t - 1, 0, 99) - k * 2.2; const cw = portrait ? W * 0.7 : W * 0.38; const chh = cw;
    const cx = portrait ? W / 2 : W * 0.3; const cy = portrait ? H * 0.38 : H * 0.48; const sp = eo(pr(lt, 0, 0.5)); const out = pr(lt, 1.9, 2.2) * (k < n - 1 ? 1 : 0);
    c.save(); c.translate(cx + (1 - sp) * W * 0.6 - out * W * 0.6, cy); c.rotate((1 - sp) * 0.2); card(c, S, imgs[k], -cw / 2, -chh / 2, cw, chh, 40 * S.u, 1 + 0.05 * pr(lt, 0, 2.2), eo(pr(t, 0.6, 1.1))); c.restore();
    const tx = portrait ? W / 2 : W * 0.72; const al = portrait ? 'center' : 'center'; const mw = portrait ? W * 0.86 : W * 0.46;
    text(c, S, d.name, tx, portrait ? H * 0.64 : H * 0.3, 66, { a: eo(pr(t, 0.4, 0.9)), maxW: mw, align: al });
    text(c, S, d.tagline, tx, portrait ? H * 0.69 : H * 0.4, 36, { a: eo(pr(t, 0.6, 1.1)), weight: 500, color: rgba(th.text, 0.85), maxW: mw });
    const pt = 1 + n * 2.2 * 0.5; const pp = eb(pr(t, pt, pt + 0.5)); const py = portrait ? H * 0.77 : H * 0.58;
    if (d.old) { c.save(); c.globalAlpha = cl(pp * 2) * 0.75; c.font = font(S, 44, 700); c.fillStyle = th.text; c.textAlign = 'center'; c.textBaseline = 'middle'; const ow = c.measureText(d.old).width; const ox = tx - 160 * S.u; c.fillText(d.old, ox, py); c.strokeStyle = '#ef4444'; c.lineWidth = 6 * S.u; c.beginPath(); c.moveTo(ox - ow / 2 - 6, py + 4); c.lineTo(ox - ow / 2 - 6 + (ow + 12) * eo(pr(t, pt + 0.3, pt + 0.8)), py - 4); c.stroke(); c.restore(); }
    text(c, S, d.price, tx + (d.old ? 120 * S.u : 0), py, 84, { a: cl(pp * 2), s: lerp(0.5, 1, pp), color: th.accent });
    const ct = S.dur - 2.6; const cp = eb(pr(t, ct, ct + 0.5)); if (cp > 0) pill(c, S, `${d.cta} →`, tx, portrait ? H * 0.86 : H * 0.74, 50, th.accent, th.bg1, cl(cp * 2), lerp(0.6, 1, cp) * (1 + 0.04 * Math.sin(t * 8)));
    if (d.shop) text(c, S, d.shop, tx, portrait ? H * 0.92 : H * 0.84, 30, { a: eo(pr(t, ct + 0.3, ct + 0.8)), weight: 600 });
  } });

def('slideshow', { name: 'Photo Slideshow', cat: 'Marketing', desc: 'Images with Ken Burns motion, 6 transition types and captions.', icon: '🖼',
  fields: [{ k: 'images', l: 'Images', type: 'images' }, { k: 'caps', l: 'Captions (one per image, optional)', type: 'area', v: 'Day one\nThe journey\nBest view\nUntil next time' }, { k: 'title', l: 'Opening title (optional)', type: 'text', v: 'Summer 2026' }, { k: 'per', l: 'Seconds per image', type: 'num', v: 3, min: 1, max: 10, step: 0.25 }, { k: 'tr', l: 'Transition', type: 'select', o: ['Fade', 'Slide', 'Zoom', 'Wipe', 'Blur', 'Random'], v: 'Random' }, { k: 'kb', l: 'Ken Burns motion', type: 'check', v: true }],
  dur: (d, S) => (d.title ? 2 : 0) + Math.max(1, (S.assets.images || []).length) * d.per,
  draw(c, S, t, d) {
    const { W, H } = S; const imgs = S.assets.images || []; const off = d.title ? 2 : 0;
    if (d.title && t < off + 0.4) { const p = eo(pr(t, 0.1, 0.8)); text(c, S, d.title, W / 2, H / 2, 96, { a: cl(1 - pr(t, off - 0.2, off + 0.4)) * p, s: lerp(1.15, 1, p) }); }
    if (!imgs.length) { if (!d.title) text(c, S, 'Add images', W / 2, H / 2, 50, { a: 0.6 }); return; }
    const tt = t - off; if (tt < 0) return; const k = Math.min(imgs.length - 1, Math.floor(tt / d.per)); const lt = tt - k * d.per; const C = lines(d.caps);
    const kb = (i, lt2) => { if (!d.kb) return [1, 0.5, 0.5]; const z = i % 2 ? 1.14 - 0.12 * lt2 / d.per : 1.02 + 0.12 * lt2 / d.per; return [z, 0.5 + (i % 3 - 1) * 0.08 * lt2 / d.per, 0.5]; };
    const trs = ['Fade', 'Slide', 'Zoom', 'Wipe', 'Blur']; const ty = d.tr === 'Random' ? trs[k % trs.length] : d.tr; const tp = k > 0 ? eio(pr(lt, 0, 0.6)) : 1;
    const drawI = (i, l2, extra) => { c.save(); extra && extra(); const [z, px, py] = kb(i, l2); cover(c, imgs[i], 0, 0, W, H, z, px, py); c.restore(); };
    if (k > 0 && tp < 1) drawI(k - 1, lt + d.per);
    drawI(k, lt, () => {
      if (tp >= 1) return; if (ty === 'Fade') c.globalAlpha = tp; if (ty === 'Slide') c.translate((1 - tp) * W, 0); if (ty === 'Zoom') { c.globalAlpha = tp; c.translate(W / 2, H / 2); c.scale(lerp(1.4, 1, tp), lerp(1.4, 1, tp)); c.translate(-W / 2, -H / 2); }
      if (ty === 'Wipe') { c.beginPath(); c.rect(0, 0, W * tp, H); c.clip(); } if (ty === 'Blur') { c.globalAlpha = tp; c.filter = `blur(${(1 - tp) * 30 * S.u}px)`; }
    });
    if (C[k]) text(c, S, C[k], W / 2, H * 0.82, 52, { a: eo(pr(lt, 0.4, 0.9)) * (1 - pr(lt, d.per - 0.3, d.per)), style: 'box', maxW: W * 0.84 });
  } });

def('beforeAfter', { name: 'Before / After', cat: 'Marketing', desc: 'Two images with a sweeping reveal slider and labels.', icon: '↔',
  fields: [{ k: 'before', l: 'Before image', type: 'image' }, { k: 'after', l: 'After image', type: 'image' }, { k: 'la', l: 'Before label', type: 'text', v: 'BEFORE' }, { k: 'lb', l: 'After label', type: 'text', v: 'AFTER' }, { k: 'title', l: 'Title (optional)', type: 'text', v: 'Room makeover' }, { k: 'style', l: 'Style', type: 'select', o: ['Slider sweep', 'Flash cut', 'Split screen'], v: 'Slider sweep' }],
  dur: () => 9,
  draw(c, S, t, d) {
    const { W, H, th } = S; const A = S.assets.before; const B = S.assets.after; const z = 1.02 + 0.04 * t / 9;
    if (d.style === 'Split screen') { const portrait = H >= W; c.save(); c.beginPath(); portrait ? c.rect(0, 0, W, H / 2) : c.rect(0, 0, W / 2, H); c.clip(); cover(c, A, 0, 0, portrait ? W : W / 2, portrait ? H / 2 : H, z); c.restore(); c.save(); c.beginPath(); portrait ? c.rect(0, H / 2, W, H / 2) : c.rect(W / 2, 0, W / 2, H); c.clip(); portrait ? cover(c, B, 0, H / 2, W, H / 2, z) : cover(c, B, W / 2, 0, W / 2, H, z); c.restore();
      pill(c, S, d.la, portrait ? W / 2 : W / 4, portrait ? H * 0.44 : H * 0.88, 36, '#111', '#fff'); pill(c, S, d.lb, portrait ? W / 2 : W * 0.75, portrait ? H * 0.94 : H * 0.88, 36, th.accent, th.bg1); }
    else {
      cover(c, A, 0, 0, W, H, z); let x = W;
      if (d.style === 'Flash cut') x = t > 4 ? 0 : W; else { const ph = (t - 1.2) / 6.3; x = W * (1 - eio(cl(ph < 0.5 ? ph * 2 : 2 - ph * 2) * 0.999)); if (t > 7.5) x = 0; }
      c.save(); c.beginPath(); c.rect(x, 0, W - x, H); c.clip(); cover(c, B, 0, 0, W, H, z); c.restore();
      if (d.style === 'Flash cut' && t > 4 && t < 4.25) { c.fillStyle = `rgba(255,255,255,${1 - pr(t, 4, 4.25)})`; c.fillRect(0, 0, W, H); }
      if (d.style === 'Slider sweep' && x > 0 && x < W) { c.fillStyle = '#fff'; c.fillRect(x - 3 * S.u, 0, 6 * S.u, H); c.beginPath(); c.arc(x, H / 2, 40 * S.u, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = font(S, 36, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⇆', x, H / 2 + 2); }
      pill(c, S, d.la, 150 * S.u, H - 120 * S.u, 34, 'rgba(0,0,0,.7)', '#fff', x > W * 0.2 ? 1 : 0.2); pill(c, S, d.lb, W - 150 * S.u, H - 120 * S.u, 34, th.accent, th.bg1, x < W * 0.8 ? 1 : 0.2);
    }
    if (!A && !B) text(c, S, 'Add before & after images', W / 2, H / 2, 46, { a: 0.7 });
    if (d.title) text(c, S, d.title, W / 2, 120 * S.u, 54, { style: 'box', a: eo(pr(t, 0.2, 0.7)) });
  } });

def('testimonial', { name: 'Review / Testimonial', cat: 'Marketing', desc: 'Stars pop in, review appears word by word, customer details slide up.', icon: '⭐',
  fields: [{ k: 'review', l: 'Review', type: 'area', v: 'Fast delivery and the quality is amazing. I will definitely order again!' }, { k: 'name', l: 'Customer name', type: 'text', v: 'Nusrat J.' }, { k: 'role', l: 'Role / location', type: 'text', v: 'Verified buyer · Dhaka' }, { k: 'stars', l: 'Stars', type: 'num', v: 5, min: 1, max: 5, step: 1 }, { k: 'avatar', l: 'Avatar (optional)', type: 'image' }, { k: 'brand', l: 'Brand', type: 'text', v: 'Your Brand' }],
  dur: (d) => 2.5 + String(d.review).split(/\s+/).length * 0.2 + 3,
  draw(c, S, t, d) {
    const { W, H, th } = S; const cw = W * 0.86; const L = layout(c, S, `“${d.review}”`, 50, 700, cw * 0.84); const chh = L.h + 420 * S.u; const x = (W - cw) / 2; const y = (H - chh) / 2; const cp = eo(pr(t, 0, 0.6));
    c.save(); c.globalAlpha = cp; c.translate(0, (1 - cp) * 60 * S.u); c.fillStyle = rgba('#ffffff', th.text === '#ffffff' || th.text.startsWith('#f') ? 0.1 : 0.7); c.strokeStyle = rgba(th.text, 0.2); c.lineWidth = 2 * S.u; rrect(c, x, y, cw, chh, 40 * S.u); c.fill(); c.stroke();
    for (let i = 0; i < 5; i += 1) { const sp = eb(pr(t, 0.5 + i * 0.15, 0.9 + i * 0.15)); c.save(); c.translate(W / 2 + (i - 2) * 76 * S.u, y + 90 * S.u); c.scale(sp, sp); star(c, 0, 0, 32 * S.u, i < d.stars ? '#facc15' : rgba(th.text, 0.25)); c.restore(); }
    const per = Math.max(0.05, Math.min(0.2, 2.5 / L.count)); words(c, S, L, W / 2, y + 160 * S.u + L.h / 2, 'center', (i) => ({ a: pr(t, 1.3 + i * per, 1.3 + i * per + 0.25) }), { style: 'plain' });
    const ft = 1.5 + L.count * per; const fp = eo(pr(t, ft, ft + 0.6)); const ay = y + chh - 120 * S.u;
    c.globalAlpha = cp * fp; if (S.assets.avatar) { c.save(); c.beginPath(); c.arc(W / 2 - 170 * S.u, ay, 48 * S.u, 0, 7); c.clip(); cover(c, S.assets.avatar, W / 2 - 218 * S.u, ay - 48 * S.u, 96 * S.u, 96 * S.u); c.restore(); }
    c.fillStyle = th.text; c.font = font(S, 40, 800); c.textAlign = S.assets.avatar ? 'left' : 'center'; c.textBaseline = 'middle'; const nx = S.assets.avatar ? W / 2 - 100 * S.u : W / 2; c.fillText(d.name, nx, ay - 18 * S.u); c.globalAlpha *= 0.75; c.font = font(S, 28, 500); c.fillText(d.role, nx, ay + 26 * S.u); c.restore();
    if (d.brand) text(c, S, d.brand, W / 2, y + chh + 80 * S.u, 36, { a: fp, weight: 700, color: th.accent });
  } });

def('announcement', { name: 'Event / Sale Announcement', cat: 'Marketing', desc: 'Kicker, big title, date-time-venue rows, live ticking countdown, CTA.', icon: '📣',
  fields: [{ k: 'kicker', l: 'Kicker', type: 'text', v: 'GRAND OPENING' }, { k: 'title', l: 'Title', type: 'text', v: 'Our new store is opening!' }, { k: 'date', l: 'Date', type: 'text', v: 'Friday, 10 January' }, { k: 'time', l: 'Time', type: 'text', v: '4:00 PM' }, { k: 'venue', l: 'Venue', type: 'text', v: 'Gulshan 2, Dhaka' }, { k: 'target', l: 'Countdown to (YYYY-MM-DD HH:MM, optional)', type: 'text', v: '' }, { k: 'cta', l: 'Call to action', type: 'text', v: 'See you there!' }],
  dur: () => 10,
  draw(c, S, t, d) {
    const { W, H, th } = S; const kp = pr(t, 0.1, 1.1); c.save(); c.globalAlpha = kp; c.font = font(S, 40, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = th.accent; const ks = d.kicker.toUpperCase(); c.letterSpacing = `${lerp(30, 10, eo(kp)) * S.u}px`; c.fillText(ks, W / 2, H * 0.2); c.restore();
    const tp = eb(pr(t, 0.6, 1.3)); text(c, S, d.title, W / 2, H * 0.32, 80, { a: cl(tp * 2), s: lerp(0.7, 1, tp), maxW: W * 0.84 });
    const rows = [['📅', d.date], ['🕓', d.time], ['📍', d.venue]].filter((r) => r[1]); rows.forEach(([ic, v], i) => { const p = eo(pr(t, 1.6 + i * 0.25, 2.1 + i * 0.25)); c.save(); c.globalAlpha = p; c.translate((1 - p) * -80 * S.u, 0); const y = H * 0.48 + i * 90 * S.u; c.font = `${Math.round(46 * S.u)}px system-ui`; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText(ic, W * 0.3, y); c.font = font(S, 44, 700); c.textAlign = 'left'; c.fillStyle = th.text; c.fillText(v, W * 0.34, y); c.restore(); });
    const tg = d.target ? new Date(d.target.replace(' ', 'T')) : null; if (tg && !isNaN(tg)) { const s0 = Math.max(0, Math.floor((tg - (S.now || Date.now())) / 1000) - Math.floor(t)); const parts = [[Math.floor(s0 / 86400), 'DAYS'], [Math.floor(s0 / 3600) % 24, 'HRS'], [Math.floor(s0 / 60) % 60, 'MIN'], [s0 % 60, 'SEC']]; const p = eo(pr(t, 2.6, 3.2));
      parts.forEach(([v, l], i) => { const x = W / 2 + (i - 1.5) * 200 * S.u; const y = H * 0.73; c.save(); c.globalAlpha = p; c.fillStyle = rgba(th.text, 0.12); rrect(c, x - 85 * S.u, y - 85 * S.u, 170 * S.u, 170 * S.u, 24 * S.u); c.fill(); c.fillStyle = th.text; c.font = font(S, 72, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(v).padStart(2, '0'), x, y - 10 * S.u); c.font = font(S, 22, 700); c.fillStyle = th.accent; c.fillText(l, x, y + 52 * S.u); c.restore(); }); }
    const cp = eb(pr(t, 6.5, 7)); if (cp > 0) pill(c, S, d.cta, W / 2, H * 0.88, 50, th.accent, th.bg1, cl(cp * 2), lerp(0.6, 1, cp));
  } });

def('stats', { name: 'Animated Stats / Chart', cat: 'Marketing', desc: 'Bars, columns, donut or big counters that grow from your numbers.', icon: '📊',
  fields: [{ k: 'title', l: 'Title', type: 'text', v: 'Our growth in 2026' }, { k: 'data', l: 'Data ("Label | value" per line)', type: 'area', v: 'Followers | 120000\nOrders | 8400\nCities | 64\nRating | 4.9' }, { k: 'chart', l: 'Chart', type: 'select', o: ['Counters', 'Horizontal bars', 'Columns', 'Donut'], v: 'Counters' }, { k: 'prefix', l: 'Prefix', type: 'text', v: '' }, { k: 'suffix', l: 'Suffix', type: 'text', v: '' }, { k: 'source', l: 'Source / footnote', type: 'text', v: '' }],
  dur: () => 8,
  draw(c, S, t, d) {
    const { W, H, th } = S; const D = lines(d.data).map(pipe).map(([l, v]) => [l, parseFloat(String(v).replace(/,/g, '')) || 0]); const mx = Math.max(1, ...D.map((x) => x[1])); const g = eio(pr(t, 1, 4));
    const fmt = (v, full) => { const dec = full % 1 ? 1 : 0; return `${d.prefix}${v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}${d.suffix}`; };
    text(c, S, d.title, W / 2, H * 0.14, 64, { a: eo(pr(t, 0, 0.6)), maxW: W * 0.86 }); const cols = [th.accent, th.accent2, '#a78bfa', '#facc15', '#34d399', '#f87171'];
    if (d.chart === 'Counters') D.forEach(([l, v], i) => { const portrait = H > W; const per = portrait ? 1 : 2; const x = portrait ? W / 2 : W * (0.3 + (i % 2) * 0.4); const y = portrait ? H * (0.3 + i * 0.16) : H * (0.38 + Math.floor(i / per) * 0.28); const p = eo(pr(t, 0.6 + i * 0.25, 1.2 + i * 0.25)); text(c, S, fmt(v * g, v), x, y, 96, { a: p, color: cols[i % 6] }); text(c, S, l, x, y + 72 * S.u, 36, { a: p, weight: 600 }); });
    if (d.chart === 'Horizontal bars') { const bw = W * 0.7; D.forEach(([l, v], i) => { const y = H * 0.28 + i * 140 * S.u; const p = eo(pr(t, 0.5 + i * 0.15, 1 + i * 0.15)); c.globalAlpha = p; c.fillStyle = th.text; c.font = font(S, 36, 700); c.textAlign = 'left'; c.textBaseline = 'bottom'; c.fillText(l, (W - bw) / 2, y - 10 * S.u); c.fillStyle = rgba(th.text, 0.12); rrect(c, (W - bw) / 2, y, bw, 56 * S.u, 28 * S.u); c.fill(); c.fillStyle = cols[i % 6]; rrect(c, (W - bw) / 2, y, Math.max(56 * S.u, bw * (v / mx) * g), 56 * S.u, 28 * S.u); c.fill(); c.fillStyle = th.text; c.textAlign = 'right'; c.fillText(fmt(v * g, v), (W + bw) / 2, y - 10 * S.u); c.globalAlpha = 1; }); }
    if (d.chart === 'Columns') { const n = D.length; const aw = W * 0.8; const cw = (aw / n) * 0.6; const base = H * 0.78; const mh = H * 0.45; D.forEach(([l, v], i) => { const x = (W - aw) / 2 + (aw / n) * (i + 0.2); const h = mh * (v / mx) * g; c.fillStyle = cols[i % 6]; rrect(c, x, base - h, cw, h, 14 * S.u); c.fill(); c.fillStyle = th.text; c.font = font(S, 30, 700); c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(l, x + cw / 2, base + 16 * S.u); c.textBaseline = 'bottom'; c.fillText(fmt(v * g, v), x + cw / 2, base - h - 10 * S.u); }); }
    if (d.chart === 'Donut') { const sum = D.reduce((s, x) => s + x[1], 0) || 1; const r = Math.min(W, H) * 0.26; const cx = W / 2; const cy = H * 0.45; let a0 = -Math.PI / 2; c.lineWidth = r * 0.38; D.forEach(([l, v], i) => { const a1 = a0 + (v / sum) * Math.PI * 2 * g; c.strokeStyle = cols[i % 6]; c.beginPath(); c.arc(cx, cy, r, a0, a1); c.stroke(); a0 += (v / sum) * Math.PI * 2; });
      D.forEach(([l, v], i) => { const y = cy + r + 110 * S.u + i * 56 * S.u; c.fillStyle = cols[i % 6]; c.fillRect(W * 0.28, y - 14 * S.u, 28 * S.u, 28 * S.u); c.fillStyle = th.text; c.font = font(S, 32, 600); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(`${l} — ${Math.round((v / sum) * 100)}%`, W * 0.28 + 44 * S.u, y); }); }
    if (d.source) text(c, S, d.source, W / 2, H * 0.94, 24, { weight: 500, a: 0.7 });
  } });

def('logoReveal', { name: 'Logo Reveal', cat: 'Branding', desc: 'Six logo intro styles: bounce, blur, glitch, light sweep, spin, ring burst.', icon: '✨',
  fields: [{ k: 'logo', l: 'Logo (PNG/SVG)', type: 'image' }, { k: 'brand', l: 'Brand name (if no logo)', type: 'text', v: 'CSV TREE' }, { k: 'tagline', l: 'Tagline', type: 'text', v: 'Create more, faster' }, { k: 'style', l: 'Style', type: 'select', o: ['Bounce', 'Blur in', 'Glitch', 'Light sweep', 'Spin', 'Ring burst'], v: 'Bounce' }],
  dur: () => 5,
  draw(c, S, t, d) {
    const { W, H, th } = S; const L = S.assets.logo; const sz = Math.min(W, H) * 0.42; const p = pr(t, 0.2, 1.4); let s = 1; let a = 1; let rot = 0; let blur = 0;
    if (d.style === 'Bounce') { s = eb(p); a = cl(p * 3); } if (d.style === 'Blur in') { a = eo(p); blur = (1 - eo(p)) * 30; s = lerp(1.3, 1, eo(p)); } if (d.style === 'Spin') { rot = (1 - eo(p)) * Math.PI * 2; s = eo(p); }
    if (d.style === 'Ring burst') { s = eb(pr(t, 0.6, 1.4)); for (let i = 0; i < 3; i += 1) { const rp = pr(t, 0.2 + i * 0.15, 1.4 + i * 0.15); c.strokeStyle = [th.accent, th.accent2, th.text][i]; c.globalAlpha = 1 - rp; c.lineWidth = 10 * S.u * (1 - rp); c.beginPath(); c.arc(W / 2, H * 0.45, sz * 0.2 + rp * sz, 0, 7); c.stroke(); } c.globalAlpha = 1; }
    const draw = (dx = 0, tint = null) => { c.save(); c.translate(W / 2 + dx, H * 0.45); c.rotate(rot); c.scale(s, s); if (blur) c.filter = `blur(${blur * S.u}px)`; c.globalAlpha = a;
      if (L) { const r = L.naturalWidth / L.naturalHeight; const w = r > 1 ? sz : sz * r; const h = r > 1 ? sz / r : sz; c.drawImage(L, -w / 2, -h / 2, w, h); if (tint) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = tint; c.fillRect(-w / 2, -h / 2, w, h); } }
      else { const Lb = layout(c, S, d.brand, 120, 900, W * 0.86); words(c, S, Lb, 0, 0, 'center', null, { color: tint || th.text, style: 'plain' }); } c.restore(); };
    if (d.style === 'Glitch' && t < 1.6) { const j = Math.floor(t * 20); const k = hash(j) > 0.4 ? 1 : 0; c.globalCompositeOperation = 'lighter'; draw(-12 * S.u * k, rgba('#ff0040', 0.7)); draw(12 * S.u * k, rgba('#00e5ff', 0.7)); c.globalCompositeOperation = 'source-over'; if (hash(j + 3) > 0.5) draw(); } else draw();
    if (d.style === 'Light sweep' && t > 0.8 && t < 2.4) { const x = lerp(-W * 0.4, W * 1.4, pr(t, 0.8, 2.4)); c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(x - 120 * S.u, 0, x + 120 * S.u, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.translate(W / 2, H * 0.45); c.rotate(-0.3); c.translate(-W / 2, -H * 0.45); c.fillRect(0, H * 0.2, W, H * 0.5); c.restore(); }
    if (d.tagline) { const tp = eo(pr(t, 1.6, 2.3)); text(c, S, d.tagline, W / 2, H * 0.45 + sz * 0.62 + (1 - tp) * 30 * S.u, 44, { a: tp, weight: 600, color: th.accent }); }
  } });

def('youtube', { name: 'YouTube Intro / Subscribe / End Screen', cat: 'Branding', desc: 'Channel intro, animated subscribe-button click with bell, or an end screen.', icon: '▶',
  fields: [{ k: 'mode', l: 'Type', type: 'select', o: ['Subscribe reminder', 'Channel intro', 'End screen'], v: 'Subscribe reminder' }, { k: 'channel', l: 'Channel name', type: 'text', v: 'CSV Tree' }, { k: 'handle', l: 'Handle', type: 'text', v: '@csvtree' }, { k: 'avatar', l: 'Channel avatar', type: 'image' }],
  dur: (d) => ({ 'Channel intro': 4.5, 'Subscribe reminder': 5, 'End screen': 10 }[d.mode]),
  draw(c, S, t, d) {
    const { W, H, th } = S; const av = (x, y, r) => { c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); if (S.assets.avatar) cover(c, S.assets.avatar, x - r, y - r, r * 2, r * 2); else { c.fillStyle = th.accent; c.fillRect(x - r, y - r, r * 2, r * 2); c.fillStyle = th.bg1; c.font = font(S, r * 0.9 / S.u, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d.channel.slice(0, 1), x, y + 2); } c.restore(); };
    if (d.mode === 'Channel intro') { for (let i = 0; i < 4; i += 1) { const p = eio(pr(t, i * 0.12, 0.7 + i * 0.12)); c.fillStyle = [th.accent, th.accent2, th.text, th.accent][i]; c.fillRect(-W + p * W * 2 * (i % 2 ? -1 : 1) + (i % 2 ? W * 2 : 0), H * (0.38 + i * 0.06), W, H * 0.04); } const p = eb(pr(t, 0.8, 1.5)); av(W / 2, H * 0.4, 110 * S.u * p); text(c, S, d.channel, W / 2, H * 0.58, 90, { a: cl(p * 2), s: lerp(0.6, 1, p) }); text(c, S, d.handle, W / 2, H * 0.65, 40, { a: eo(pr(t, 1.6, 2.2)), weight: 600, color: th.accent }); return; }
    if (d.mode === 'Subscribe reminder') {
      const sp = eb(pr(t, 0.1, 0.6)); const y = H * 0.62; const sub = t > 2.4; c.save(); c.translate(W / 2, y); c.scale(sp, sp); c.fillStyle = 'rgba(0,0,0,.6)'; rrect(c, -360 * S.u, -80 * S.u, 720 * S.u, 160 * S.u, 80 * S.u); c.fill(); av(-270 * S.u, 0, 56 * S.u);
      c.fillStyle = '#fff'; c.font = font(S, 34, 800); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(d.channel, -195 * S.u, -16 * S.u); c.font = font(S, 24, 500); c.fillStyle = 'rgba(255,255,255,.7)'; c.fillText(d.handle, -195 * S.u, 22 * S.u);
      const bs = t > 2.2 && t < 2.5 ? 0.92 : 1; c.save(); c.translate(185 * S.u, 0); c.scale(bs, bs); c.fillStyle = sub ? '#3f3f46' : '#ff0000'; rrect(c, -105 * S.u, -40 * S.u, 210 * S.u, 80 * S.u, 40 * S.u); c.fill(); c.fillStyle = '#fff'; c.font = font(S, 26, 800); c.textAlign = 'center'; c.fillText(sub ? 'SUBSCRIBED' : 'SUBSCRIBE', 0, 2 * S.u); c.restore();
      if (sub) { const bp = pr(t, 3, 3.3); const ring = Math.sin(pr(t, 3.4, 4.4) * Math.PI * 6) * 0.4 * (1 - pr(t, 3.4, 4.4)); c.save(); c.translate(330 * S.u, 0); c.rotate(ring); c.scale(eb(bp), eb(bp)); c.font = `${Math.round(56 * S.u)}px system-ui`; c.textAlign = 'center'; c.fillText('🔔', 0, 0); c.restore(); } c.restore();
      const cx = lerp(W * 0.95, W / 2 + 185 * S.u, eio(pr(t, 0.9, 2.1))); const cy = lerp(H * 0.9, y + 10 * S.u, eio(pr(t, 0.9, 2.1))); const mx = t > 2.6 ? lerp(cx, W / 2 + 330 * S.u, eio(pr(t, 2.6, 3.1))) : cx; const my = t > 2.6 ? lerp(cy, y, eio(pr(t, 2.6, 3.1))) : cy;
      c.save(); c.translate(mx, my); c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 3 * S.u; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 54 * S.u); c.lineTo(14 * S.u, 42 * S.u); c.lineTo(24 * S.u, 64 * S.u); c.lineTo(34 * S.u, 59 * S.u); c.lineTo(24 * S.u, 38 * S.u); c.lineTo(42 * S.u, 38 * S.u); c.closePath(); c.fill(); c.stroke(); c.restore();
      text(c, S, 'Don\'t forget to subscribe!', W / 2, H * 0.45, 54, { a: eo(pr(t, 0.3, 0.8)) }); return;
    }
    text(c, S, 'Thanks for watching!', W / 2, H * 0.14, 70, { a: eo(pr(t, 0, 0.6)) }); const portrait = H > W; const bw = portrait ? W * 0.8 : W * 0.36; const bh = bw * 9 / 16;
    [0, 1].forEach((i) => { const p = eo(pr(t, 0.4 + i * 0.2, 1 + i * 0.2)); const x = portrait ? (W - bw) / 2 : W * (0.08 + i * 0.4); const y = portrait ? H * (0.25 + i * 0.27) : H * 0.3; c.globalAlpha = p; c.strokeStyle = th.text; c.lineWidth = 4 * S.u; c.setLineDash([16 * S.u, 10 * S.u]); rrect(c, x, y, bw, bh, 20 * S.u); c.stroke(); c.setLineDash([]); c.fillStyle = rgba(th.text, 0.08); c.fill(); c.fillStyle = th.text; c.font = font(S, 30, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i ? 'Best video for you' : 'Latest video', x + bw / 2, y + bh / 2); c.globalAlpha = 1; });
    const p = eb(pr(t, 1, 1.5)); av(portrait ? W / 2 : W * 0.88, portrait ? H * 0.86 : H * 0.48, 90 * S.u * p); text(c, S, 'Subscribe', portrait ? W / 2 : W * 0.88, portrait ? H * 0.93 : H * 0.6, 34, { a: p, color: th.accent });
  } });

const GREET = { 'Eid Mubarak': ['Eid Mubarak', 'moon'], 'Ramadan Kareem': ['Ramadan Kareem', 'moon'], 'Happy Birthday': ['Happy Birthday', 'party'], 'Happy New Year': ['Happy New Year 2027', 'fireworks'], 'Merry Christmas': ['Merry Christmas', 'snow'], 'Shubho Noboborsho': ['শুভ নববর্ষ', 'mandala'], 'Happy Diwali': ['Happy Diwali', 'diya'], Congratulations: ['Congratulations!', 'party'], 'Thank you': ['Thank You', 'hearts'], Custom: ['', 'stars'] };
def('greeting', { name: 'Greeting / Festival Card', cat: 'Branding', desc: 'Eid, Ramadan, Birthday, New Year, Christmas, Noboborsho, Diwali… with themed decorations.', icon: '🎉',
  fields: [{ k: 'preset', l: 'Occasion', type: 'select', o: Object.keys(GREET), v: 'Eid Mubarak' }, { k: 'title', l: 'Title (leave empty for default)', type: 'text', v: '' }, { k: 'msg', l: 'Message', type: 'area', v: 'May this day bring peace, happiness and prosperity to you and your family.' }, { k: 'from', l: 'From', type: 'text', v: '— Team CSV Tree' }],
  dur: () => 8,
  draw(c, S, t, d) {
    const { W, H, th } = S; const [dt, deco] = GREET[d.preset] || GREET.Custom; const title = d.title || dt || 'Hello';
    if (deco === 'moon') { const p = eo(pr(t, 0, 1.2)); c.save(); c.globalAlpha = p; const g = c.createRadialGradient(W * 0.75, H * 0.16, 0, W * 0.75, H * 0.16, 260 * S.u); g.addColorStop(0, rgba('#fde68a', 0.35)); g.addColorStop(1, rgba('#fde68a', 0)); c.fillStyle = g; c.fillRect(0, 0, W, H); crescent(c, W * 0.75, H * 0.16 + (1 - p) * 60 * S.u, 110 * S.u, '#fde68a'); star(c, W * 0.86, H * 0.11, 22 * S.u, '#fde68a'); c.restore(); [0.15, 0.32, 0.55, 0.82].forEach((x, i) => lantern(c, S, W * x, H * (0.14 + (i % 2) * 0.08) * eo(pr(t, 0.3 + i * 0.2, 1.3 + i * 0.2)) + 20, 34 * S.u, t, i % 2 ? th.accent2 : th.accent)); }
    if (deco === 'fireworks') [[0.25, 0.22, 0.3], [0.7, 0.18, 1.1], [0.5, 0.3, 2], [0.2, 0.35, 3.1], [0.8, 0.3, 4], [0.45, 0.15, 5.2], [0.65, 0.28, 6.1]].forEach(([x, y, t0], i) => firework(c, S, W * x, H * y, t0, t, [th.accent, th.accent2, '#facc15', '#fff'][i % 4], i * 1.7));
    if (deco === 'party') for (let i = 0; i < 7; i += 1) { const x = W * (0.08 + i * 0.14); const y = H * 1.1 - ((t * (90 + hash(i) * 60) * S.u + hash(i + 4) * H) % (H * 1.3)); c.fillStyle = [th.accent, th.accent2, '#facc15', '#60a5fa'][i % 4]; c.beginPath(); c.ellipse(x, y, 46 * S.u, 58 * S.u, 0, 0, 7); c.fill(); c.strokeStyle = rgba(th.text, 0.5); c.lineWidth = 2 * S.u; c.beginPath(); c.moveTo(x, y + 58 * S.u); c.quadraticCurveTo(x + 14 * S.u, y + 110 * S.u, x, y + 170 * S.u); c.stroke(); }
    if (deco === 'mandala') { c.save(); c.translate(W / 2, H * 0.42); c.rotate(t * 0.15); for (let r = 1; r <= 4; r += 1) { const n = 8 * r; for (let i = 0; i < n; i += 1) { const a = (i / n) * Math.PI * 2; c.fillStyle = rgba(r % 2 ? th.accent : th.accent2, 0.5 * eo(pr(t, r * 0.2, r * 0.2 + 1))); c.beginPath(); c.ellipse(Math.cos(a) * r * 95 * S.u, Math.sin(a) * r * 95 * S.u, 18 * S.u, 40 * S.u, a, 0, 7); c.fill(); } } c.restore(); }
    if (deco === 'diya') for (let i = 0; i < 5; i += 1) { const x = W * (0.15 + i * 0.175); const y = H * 0.86; const p = eo(pr(t, 0.2 + i * 0.15, 0.8 + i * 0.15)); c.save(); c.globalAlpha = p; c.fillStyle = '#b45309'; c.beginPath(); c.ellipse(x, y, 60 * S.u, 26 * S.u, 0, 0, Math.PI); c.fill(); const fl = 1 + Math.sin(t * 12 + i) * 0.12; const g = c.createRadialGradient(x, y - 40 * S.u, 0, x, y - 40 * S.u, 90 * S.u); g.addColorStop(0, rgba('#fde047', 0.5)); g.addColorStop(1, rgba('#fde047', 0)); c.fillStyle = g; c.fillRect(x - 90 * S.u, y - 130 * S.u, 180 * S.u, 180 * S.u); c.fillStyle = '#fb923c'; c.beginPath(); c.ellipse(x, y - 30 * S.u, 12 * S.u, 30 * S.u * fl, 0, 0, 7); c.fill(); c.restore(); }
    const tp = eb(pr(t, 0.6, 1.5)); const shimmer = 0.5 + 0.5 * Math.sin(t * 3); text(c, S, title, W / 2, H * 0.44, BANGLA.has(S.font) || /[ঀ-৿]/.test(title) ? 100 : 104, { a: cl(tp * 2), s: lerp(0.6, 1, tp), color: shimmer > 0.85 ? '#fff' : th.text, maxW: W * 0.86 });
    const L = layout(c, S, d.msg, 42, 500, W * 0.78); words(c, S, L, W / 2, H * 0.6, 'center', (i) => ({ a: pr(t, 2 + i * 0.07, 2.4 + i * 0.07) }));
    text(c, S, d.from, W / 2, H * 0.6 + L.h / 2 + 80 * S.u, 40, { a: eo(pr(t, 3.5 + L.count * 0.07, 4 + L.count * 0.07)), weight: 700, color: th.accent });
  } });

def('news', { name: 'Breaking News / Headline', cat: 'Branding', desc: 'News-style lower third with label, headline, live clock and ticker.', icon: '📰',
  fields: [{ k: 'label', l: 'Label', type: 'text', v: 'BREAKING NEWS' }, { k: 'headline', l: 'Headline', type: 'text', v: 'New feature launches today for all creators' }, { k: 'sub', l: 'Sub-headline', type: 'text', v: 'Available free on CSV Tree' }, { k: 'image', l: 'Background image', type: 'image' }, { k: 'ticker', l: 'Ticker text', type: 'text', v: 'Markets up 2% · Weather: sunny 28°C · Follow us for live updates' }, { k: 'channel', l: 'Channel badge', type: 'text', v: 'CSV NEWS' }],
  dur: () => 10,
  draw(c, S, t, d) {
    const { W, H } = S; if (S.assets.image) { cover(c, S.assets.image, 0, 0, W, H, 1.05 + 0.08 * t / 10); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, 0, W, H); }
    const by = H * (H > W ? 0.66 : 0.68); const lp = eo(pr(t, 0.2, 0.7)); c.fillStyle = '#dc2626'; c.fillRect(0, by, W * 0.62 * lp, 74 * S.u); c.fillStyle = '#fff'; c.font = font(S, 38, 900); c.textAlign = 'left'; c.textBaseline = 'middle'; c.save(); c.beginPath(); c.rect(0, by, W * 0.62 * lp, 74 * S.u); c.clip(); c.fillText(d.label.toUpperCase(), 36 * S.u, by + 38 * S.u); c.restore();
    const hp = eo(pr(t, 0.6, 1.2)); c.fillStyle = 'rgba(255,255,255,.96)'; const hL = layout(c, S, d.headline, 50, 800, W - 120 * S.u); const hh = hL.h + 110 * S.u; c.fillRect(0, by + 74 * S.u, W * hp, hh);
    c.save(); c.beginPath(); c.rect(0, by + 74 * S.u, W * hp, hh); c.clip(); words(c, S, hL, 40 * S.u, by + 74 * S.u + hL.h / 2 + 24 * S.u, 'left', null, { color: '#111', style: 'plain' }); c.fillStyle = '#444'; c.font = font(S, 32, 500); c.textAlign = 'left'; c.fillText(d.sub, 40 * S.u, by + 74 * S.u + hL.h + 62 * S.u); c.restore();
    const ty = by + 74 * S.u + hh; c.fillStyle = '#111'; c.fillRect(0, ty, W, 70 * S.u); c.fillStyle = '#dc2626'; c.fillRect(0, ty, 240 * S.u, 70 * S.u); c.fillStyle = '#fff'; c.font = font(S, 30, 900); c.textAlign = 'center'; c.fillText(d.channel, 120 * S.u, ty + 36 * S.u);
    c.save(); c.beginPath(); c.rect(240 * S.u, ty, W, 70 * S.u); c.clip(); c.font = font(S, 32, 600); c.textAlign = 'left'; const tw = c.measureText(`${d.ticker}   •   `).width; const x = 240 * S.u + W - ((t * 160 * S.u) % (tw + W)); c.fillStyle = '#fff'; c.fillText(`${d.ticker}   •   ${d.ticker}`, x, ty + 36 * S.u); c.restore();
    c.fillStyle = `rgba(220,38,38,${0.5 + 0.5 * Math.sin(t * 6)})`; c.beginPath(); c.arc(W - 150 * S.u, 80 * S.u, 14 * S.u, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = font(S, 32, 900); c.textAlign = 'left'; c.fillText('LIVE', W - 126 * S.u, 82 * S.u);
  } });

def('steps', { name: 'Tutorial Steps', cat: 'Education', desc: 'Step-by-step how-to with numbered nodes on a progress rail.', icon: '🪜',
  fields: [{ k: 'title', l: 'Title', type: 'text', v: 'How to upload to Adobe Stock' }, { k: 'steps', l: 'Steps ("Title | detail" per line)', type: 'area', v: 'Create a contributor account | It is free\nUpload your files | JPG, EPS or MP4\nAdd metadata | Title + 49 keywords\nSubmit for review | Usually 1–3 days' }, { k: 'per', l: 'Seconds per step', type: 'num', v: 3.5, min: 1.5, max: 10, step: 0.5 }],
  dur: (d) => 2 + lines(d.steps).length * d.per + 1.5,
  draw(c, S, t, d) {
    const { W, H, th } = S; const St = lines(d.steps).map(pipe); const n = St.length; text(c, S, d.title, W / 2, H * 0.12, 60, { a: eo(pr(t, 0, 0.6)), maxW: W * 0.86 });
    const k = Math.min(n - 1, Math.floor(cl(t - 2, 0, 999) / d.per)); const lt = t - 2 - k * d.per; const railX = W * 0.14; const top = H * 0.24; const bot = H * 0.86; const gap = (bot - top) / Math.max(1, n - 1 || 1);
    c.strokeStyle = rgba(th.text, 0.2); c.lineWidth = 8 * S.u; c.beginPath(); c.moveTo(railX, top); c.lineTo(railX, top + gap * (n - 1)); c.stroke();
    if (t > 2) { c.strokeStyle = th.accent; c.beginPath(); c.moveTo(railX, top); c.lineTo(railX, top + gap * Math.min(n - 1, k + eo(cl(lt / d.per)))); c.stroke(); }
    St.forEach(([ti, de], i) => { const y = top + gap * i; const on = t > 2 + i * d.per; const p = on ? eb(pr(t, 2 + i * d.per, 2.4 + i * d.per)) : 0; c.fillStyle = on ? th.accent : rgba(th.text, 0.25); c.beginPath(); c.arc(railX, y, 42 * S.u * (on ? lerp(0.6, 1, p) : 0.8), 0, 7); c.fill(); c.fillStyle = on ? th.bg1 : th.text; c.font = font(S, 36, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(on && i < k ? '✓' : String(i + 1), railX, y + 2 * S.u);
      c.globalAlpha = on ? (i === k ? 1 : 0.55) : 0.25; c.fillStyle = th.text; c.font = font(S, i === k ? 46 : 38, 800); c.textAlign = 'left'; c.fillText(ti, railX + 80 * S.u, y - (de && i === k ? 22 * S.u : 0)); if (de && i === k) { c.globalAlpha = eo(pr(lt, 0.3, 0.8)); c.font = font(S, 32, 500); c.fillStyle = th.accent2; c.fillText(de, railX + 80 * S.u, y + 30 * S.u); } c.globalAlpha = 1; });
  } });

def('codeTyping', { name: 'Code / Terminal Typing', cat: 'Education', desc: 'Syntax-highlighted code typed into an editor window — great for dev content.', icon: '⌨',
  fields: [{ k: 'file', l: 'File name', type: 'text', v: 'hello.js' }, { k: 'code', l: 'Code', type: 'area', v: '// Make a reel with code\nconst video = new Reel({ fps: 30 });\nvideo.add(text("Hello, world!"));\nawait video.export("mp4");' }, { k: 'cps', l: 'Typing speed (chars / s)', type: 'num', v: 28, min: 5, max: 120, step: 1 }, { k: 'caption', l: 'Caption above', type: 'text', v: 'Coding tip #1' }, { k: 'theme', l: 'Editor theme', type: 'select', o: ['Dark', 'Light'], v: 'Dark' }],
  dur: (d) => String(d.code).length / d.cps + 3,
  draw(c, S, t, d) {
    const { W, H, th } = S; const dark = d.theme === 'Dark'; const ww = W * 0.9; const lnN = String(d.code).split('\n'); const fs = Math.min(40, (ww / S.u) / 34) * S.u; const lh = fs * 1.5; const wh = Math.min(H * 0.7, lh * lnN.length + 160 * S.u); const x = (W - ww) / 2; const y = (H - wh) / 2 + 40 * S.u;
    if (d.caption) text(c, S, d.caption, W / 2, y - 80 * S.u, 54, { a: eo(pr(t, 0, 0.5)) });
    c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 50 * S.u; c.fillStyle = dark ? '#1e1e2e' : '#ffffff'; rrect(c, x, y, ww, wh, 24 * S.u); c.fill(); c.restore();
    c.fillStyle = dark ? '#181825' : '#f1f5f9'; rrect(c, x, y, ww, 70 * S.u, 24 * S.u); c.fill(); c.fillRect(x, y + 46 * S.u, ww, 24 * S.u); ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x + 40 * S.u + i * 34 * S.u, y + 35 * S.u, 11 * S.u, 0, 7); c.fill(); });
    c.fillStyle = dark ? '#a6adc8' : '#475569'; c.font = `500 ${Math.round(26 * S.u)}px "Roboto Mono", ui-monospace, monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d.file, W / 2, y + 36 * S.u);
    const col = dark ? { k: '#cba6f7', s: '#a6e3a1', n: '#fab387', c: '#6c7086', y: '#89b4fa', p: '#cdd6f4' } : { k: '#7c3aed', s: '#15803d', n: '#c2410c', c: '#94a3b8', y: '#2563eb', p: '#0f172a' };
    let left = Math.floor((t - 0.5) * d.cps); c.font = `500 ${Math.round(fs)}px "Roboto Mono", ui-monospace, monospace`; c.textAlign = 'left'; let cx = 0; let cy = 0;
    lnN.forEach((ln, li) => { const yy = y + 110 * S.u + li * lh; if (yy > y + wh - 20 * S.u) return; c.fillStyle = dark ? '#45475a' : '#cbd5e1'; c.fillText(String(li + 1).padStart(2), x + 26 * S.u, yy); let xx = x + 100 * S.u;
      tokens(ln).forEach((tk) => { if (left <= 0) return; const part = tk.t.slice(0, Math.max(0, left)); left -= tk.t.length; c.fillStyle = col[tk.k]; c.fillText(part, xx, yy); xx += c.measureText(part).width; cx = xx; cy = yy; }); if (left > 0) { left -= 1; cx = x + 100 * S.u; cy = yy + lh; } });
    if (Math.floor(t * 2) % 2 === 0 || t < String(d.code).length / d.cps + 0.5) { c.fillStyle = th.accent; c.fillRect(cx + 2, cy - fs * 0.55, fs * 0.55, fs * 1.1); }
  } });

// Business Ad pack: definitions + draw live in ad_templates.js; the kinetic
// headline reuses this file's word-animation engine via the helpers object.
makeAdTemplates({ layout, words, text, pill, card, star, rrect, rgba, font, cl, pr, eo, eb, lerp, cover })
  .forEach((tp) => def(tp.id, tp));

const CATS = ['All', AD_CATEGORY, ...[...new Set(Object.values(T).map((x) => x.cat))].filter((c) => c !== AD_CATEGORY)];

// ═════════════════════════════ UI ═════════════════════════════════════════
export function mount(root) {
  let cur = 'quote'; const data = {}; const assets = {}; let playing = false; let t0 = 0; let tPause = 0; let raf = 0; let audioMix = null; let audioNode = null; let actx = null; let mixDirty = true;
  const style = { aspect: '9:16', res: '1080', fps: '30', theme: 'Midnight', font: 'Poppins', textStyle: 'shadow', size: 1, upper: false, bg: 'gradient', dim: 0.45, particles: 'none', grain: 0.06, vignette: 0.35, progress: true, handle: '@yourpage', handlePos: 'bottom', music: null, voice: null, musicVol: 0.6, voiceVol: 1, fade: true, transition: 'auto', textAnim: 'kinetic', sfx: true, sfxVol: 0.8, karaoke: false, durMode: 'auto', durCustom: 10, format: 'mp4', quality: 'high' };
  Object.values(T).forEach((tp) => { data[tp.id] = {}; tp.fields.forEach((f) => { if (f.v !== undefined) data[tp.id][f.k] = f.v; }); assets[tp.id] = {}; });
  const fontsLoaded = new Set();
  const FONT_W = { Anton: '400', 'Bebas Neue': '400', Oswald: '400;500;600;700', Lobster: '400', Pacifico: '400', 'Roboto Mono': '400;500;700', 'Hind Siliguri': '400;500;600;700', 'Noto Sans Bengali': '400;500;600;700;800;900', 'Baloo Da 2': '400;500;600;700;800', Galada: '400' };
  const loadFont = async (f) => { if (f === 'Arial' || fontsLoaded.has(f)) return; fontsLoaded.add(f); const id = `sfvm-font-${f.replace(/\s/g, '')}`; if (!document.getElementById(id)) { const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f)}:wght@${FONT_W[f] || '400;500;600;700;800;900'}&display=swap`; document.head.append(l); } try { await Promise.race([document.fonts.load(`700 40px "${f}"`, 'Aaঅ'), U.sleep(2500)]); } catch { /* offline */ } };

  root.innerHTML = `
  <div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><div class="row cats"></div><div class="small muted">${Object.keys(T).length} templates · MP4 / WebM · CSV batch</div></div>
    <div class="gal tpls" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-top:12px"></div></div>
  <div class="split" style="grid-template-columns:380px minmax(0,1fr)">
    <div>
      <div class="card col fields"></div>
      <div class="card col sty">
        <h3>🎨 Format & style</h3>
        <div class="row"><label style="flex:1">Format<select data-s="aspect">${Object.entries(ASPECTS).map(([k, v]) => `<option value="${k}">${k} — ${v[2]}</option>`).join('')}</select></label></div>
        <div class="row"><label>Resolution<select data-s="res"><option value="720">720p</option><option value="1080" selected>1080p</option><option value="1440">1440p</option><option value="2160">4K</option></select></label><label>FPS<select data-s="fps"><option>24</option><option selected>30</option><option>60</option></select></label><label>Length<select data-s="durMode"><option value="auto">Auto</option><option value="custom">Custom</option></select></label><label>Seconds<input type="number" data-s="durCustom" min="2" max="600" style="width:70px"></label></div>
        <div class="row"><label style="flex:1">Theme<select data-s="theme">${Object.keys(THEMES).map((k) => `<option>${k}</option>`).join('')}</select></label><label style="flex:1">Font<select data-s="font">${FONTS.map((f) => `<option>${f}</option>`).join('')}</select></label></div>
        <div class="row thc">${['bg1', 'bg2', 'text', 'accent', 'accent2'].map((k) => `<label>${k}<input type="color" data-c="${k}"></label>`).join('')}</div>
        <div class="row"><label style="flex:1">Text style<select data-s="textStyle"><option value="shadow">Shadow</option><option value="outline">Outline (TikTok)</option><option value="box">Boxed</option><option value="plain">Plain</option></select></label><label>Text size<input type="range" data-s="size" min="0.6" max="1.6" step="0.05"></label><label class="chk"><input type="checkbox" data-s="upper"> UPPERCASE</label></div>
        <div class="row"><label style="flex:1">Background<select data-s="bg"><option value="gradient">Animated gradient</option><option value="flat">Gradient (still)</option><option value="solid">Solid</option><option value="image">Image</option><option value="video">Video (loops)</option></select></label><label style="flex:1">Particles<select data-s="particles"><option value="none">None</option><option value="bokeh">Bokeh</option><option value="snow">Snow</option><option value="stars">Stars</option><option value="confetti">Confetti</option><option value="dust">Dust</option><option value="hearts">Hearts</option></select></label></div>
        <div class="row bgfile" style="display:none"><label style="flex:1">Background file<input type="file" class="bgIn" accept="image/*,video/*"></label><label>Dim<input type="range" data-s="dim" min="0" max="0.9" step="0.05"></label></div>
        <div class="row"><label>Grain<input type="range" data-s="grain" min="0" max="0.3" step="0.01"></label><label>Vignette<input type="range" data-s="vignette" min="0" max="0.8" step="0.05"></label><label class="chk"><input type="checkbox" data-s="progress"> Progress bar</label></div>
        <div class="row"><label style="flex:1">Handle / watermark<input data-s="handle"></label><label>Where<select data-s="handlePos"><option value="bottom">Bottom</option><option value="top">Top</option></select></label><label>Logo<input type="file" class="logoIn" accept="image/*" style="width:110px"></label></div>
        <div class="row"><label style="flex:1">🎬 Transition (all templates · সব টেমপ্লেটে)<select data-s="transition">${TRANSITIONS.map((x) => `<option value="${x.id}">${x.label}</option>`).join('')}</select></label><label style="flex:1">✨ Text animation<select data-s="textAnim"><option value="kinetic">Kinetic (punch + sweep + CTA pulse)</option><option value="subtle">Subtle</option><option value="off">Off</option></select></label></div>
        <div class="small muted fxNote"></div>
      </div>
      <div class="card col audCard"><h3>🎵 Audio — AI voice · AI music · SRT <span class="small muted">(AI ভয়েস · মিউজিক)</span></h3>
        <h3 style="margin:4px 0 0">🎙 AI voice <span class="small muted">(ভয়েস)</span></h3>
        <div class="small muted">Leave the script empty to voice the template's own text (headline/hook/CTA…). One line = one spoken line. Your own Gemini/Azure key first, then the vault (Pro/included only), then the admin key — it switches keys when quota runs out. (স্ক্রিপ্ট খালি রাখলে টেমপ্লেটের লেখা দিয়েই ভয়েস হবে।)</div>
        <label>Voice script — one line per spoken line (ভয়েস স্ক্রিপ্ট)<textarea class="voScript" rows="4" placeholder="Example:&#10;ঈদ অফার চলছে!&#10;সব পোশাকে বিশেষ ছাড়।&#10;আজই অর্ডার করুন।"></textarea></label>
        <div class="row"><button class="sec small" data-a="scriptFromTpl">Use template text (টেমপ্লেটের লেখা)</button><span class="small muted scriptInfo"></span></div>
        <div class="row"><label style="flex:1">Voice (কণ্ঠ)<select class="voVoice"><option value="auto:Kore">Kore — female (নারী, Auto: Gemini/Azure)</option><option value="auto:Charon">Charon — male (পুরুষ, Auto: Gemini/Azure)</option><option value="azure:bn-BD-NabanitaNeural">Nabanita — Bangla female (বাংলা নারী, Azure only)</option><option value="azure:bn-BD-PradeepNeural">Pradeep — Bangla male (বাংলা পুরুষ, Azure only)</option><option value="azure:bn-IN-TanishaaNeural">Tanishaa — Bangla female (বাংলা নারী, Azure only)</option><option value="azure:bn-IN-BashkarNeural">Bashkar — Bangla male (বাংলা পুরুষ, Azure only)</option></select></label>
        <label>Style (ভঙ্গি)<select class="voStyle"><option value="">Normal (সাধারণ)</option><option value="energetic advertisement announcer, upbeat">Advertiser / energetic (বিজ্ঞাপনী)</option><option value="warm and friendly">Warm / friendly (বন্ধুসুলভ)</option><option value="calm and slow">Calm / slow (শান্ত)</option><option value="excited, fast-paced promo">Promo / fast (প্রোমো)</option></select></label></div>
        <div class="small muted voBanner"></div>
        <div class="row"><button data-a="genVoice">🎙 Generate AI voice (ভয়েস বানান)</button><button class="sec small" data-a="stopVoice" style="display:none">■ Stop (থামান)</button><button class="sec small" data-a="playVoice">▶ Play voice (শুনুন)</button><button class="sec small" data-a="removeVoice">Remove voice (মুছুন)</button></div>
        <div class="small muted voNote"></div>
        <h3 style="margin:8px 0 0">🎼 AI background music (মিউজিক)</h3>
        <div class="small muted">Synth music made in your browser — no external or copyrighted songs, fully royalty-free. It loops to fit the video length. (ব্রাউজারেই তৈরি royalty-free মিউজিক।)</div>
        <div class="row"><label style="flex:1">Mood (মুড)<select class="musMood">${MUSIC_MOOD_IDS.map((id) => `<option value="${id}">${MUSIC_MOODS[id].bn}</option>`).join('')}</select></label>
        <button data-a="genMusic">🎼 Generate music (মিউজিক বানান)</button><button class="sec small" data-a="playMusic">▶ Play (শুনুন)</button><button class="sec small" data-a="removeMusic">Remove music (মুছুন)</button></div>
        <div class="small muted musNote"></div>
        <h3 style="margin:8px 0 0">📝 SRT (for voicing separately · আলাদা ভয়েসের জন্য)</h3>
        <div class="small muted">Download the SRT and voice it in another tool with the same timing. With AI voice it uses the real timing; otherwise timing is estimated across the video length.</div>
        <div class="row"><button class="sec" data-a="srtExport">⬇ Download SRT (ডাউনলোড)</button><label class="small" style="flex:1">SRT import<input type="file" class="srtIn" accept=".srt,.vtt,text/plain"></label></div>
        <div class="small muted srtNote"></div>
        <h3 style="margin:8px 0 0">🎤 Karaoke subtitles (with the voice · সাবটাইটেল)</h3>
        <div class="small muted">When on, each voice line sits at the bottom in bold white and the spoken word lights up cyan — same in preview and export. Word timing comes from the AI voice clips or an imported SRT. Off by default, so existing exports stay unchanged. (চালু করলে শব্দে শব্দে সাবটাইটেল জ্বলবে।)</div>
        <div class="row"><label class="chk"><input type="checkbox" data-s="karaoke"> Karaoke subtitles on (সাবটাইটেল চালু)</label></div>
        <div class="small muted karaokeNote"></div>
        <h3 style="margin:8px 0 0">🔊 Sound effects (SFX · সাউন্ড এফেক্ট)</h3>
        <div class="small muted">Whoosh / pop / ding / cash-register — synth-made in your browser, no external files. They hit when the headline, badge, price and CTA appear, on every template, and stay clear even when music ducks under the voice.</div>
        <div class="row"><label class="chk"><input type="checkbox" data-s="sfx"> SFX on (চালু)</label><label style="flex:1">SFX volume<input type="range" data-s="sfxVol" min="0" max="1.5" step="0.05"></label><button class="sec small" data-a="playSfx">▶ Play SFX (শুনুন)</button></div>
        <div class="small muted sfxNote"></div>
        <h3 style="margin:8px 0 0">📁 Your own files (upload · নিজের ফাইল)</h3>
        <div class="row"><label style="flex:1">Music<input type="file" class="musIn" accept="audio/*"></label><label>Volume<input type="range" data-s="musicVol" min="0" max="1" step="0.05"></label></div>
        <div class="row"><label style="flex:1">Voice-over<input type="file" class="voIn" accept="audio/*"></label><label>Volume<input type="range" data-s="voiceVol" min="0" max="1.5" step="0.05"></label></div>
        <div class="row"><label class="chk"><input type="checkbox" data-s="fade"> Fade music in/out</label><label class="chk"><input type="checkbox" class="duckIn" checked> Duck music under voice (ভয়েসের সময় মিউজিক কমাও)</label><button class="sec small" data-a="clearAudio">Remove audio</button></div><div class="small muted aud"></div></div>
      <div class="card col"><h3>⬇ Export</h3>
        <div class="row"><label>File<select data-s="format"><option value="mp4">MP4 (H.264)</option><option value="webm">WebM</option><option value="mov">MOV</option></select></label><label>Quality<select data-s="quality"><option value="medium">Medium (small)</option><option value="high" selected>High</option><option value="very">Very high</option></select></label></div>
        <div class="row"><button data-a="export">● Export video</button><button class="sec" data-a="png">PNG frame</button><button class="sec" data-a="cancel">Cancel</button></div>
        <div class="progress"><div></div></div><div class="small muted st">Rendering runs faster than real time where the browser supports WebCodecs (Chrome, Edge, Safari 17+).</div>
        <h3 style="margin-top:8px">📑 CSV batch</h3><div class="small muted">One video per CSV row — column names = the field keys of this template. Images/videos are shared by every row.</div>
        <div class="row"><button class="sec small" data-a="csvTpl">Download CSV template</button><label class="small" style="flex:1">CSV file<input type="file" class="csvIn" accept=".csv,text/csv"></label></div>
        <button data-a="batch" class="sec">▶ Render batch (ZIP)</button></div>
    </div>
    <div style="position:sticky;top:70px">
      <div class="preview" style="padding:0;background:#000;min-height:0"><canvas class="pv" style="max-height:72vh;width:auto;max-width:100%;display:block"></canvas></div>
      <div class="card row" style="margin-top:10px;align-items:center"><button data-a="play" style="min-width:90px">▶ Play</button><input type="range" class="scrub" min="0" max="1000" value="0" style="flex:1"><span class="tm small muted" style="min-width:90px;text-align:right">0.0 / 0.0 s</span></div>
    </div>
  </div>`;

  const $ = (s) => U.$(s, root); const pv = $('.pv'); const pc = pv.getContext('2d'); const st = $('.st'); const bar = $('.progress div');
  const th = () => ({ ...THEMES[style.theme], ...(style.custom || {}) });
  const S0 = (W, H) => ({ W, H, u: Math.min(W, H) / 1080, th: th(), font: style.font, textStyle: style.textStyle, size: +style.size, upper: style.upper, bg: style.bg, dim: +style.dim, particles: style.particles, grain: +style.grain, vignette: +style.vignette, progress: style.progress, handle: style.handle, handlePos: style.handlePos, logo: style.logo, bgImg: style.bgImg, bgVideo: style.bgVideo, assets: assets[cur], now: style.now, t: 0, textAnim: style.textAnim, transition: resolveTransition(style.transition, T[cur]) });
  const dims = () => { const [w, h] = ASPECTS[style.aspect]; const k = RES[style.res]; return [Math.round(w * k) & ~1, Math.round(h * k) & ~1]; };
  const durOf = (tp = T[cur], d = data[cur]) => { if (style.durMode === 'custom') return +style.durCustom || 10; const S = S0(1080, 1920); try { return Math.max(1, +tp.dur.call(tp, d, S) || 8); } catch { return 8; } };

  // live frame source: HTMLVideoElement when previewing, Mediabunny frames when exporting
  const liveFrame = async (v, t) => { if (!v) return null; if (!playing) { const tt = Math.min(Math.max(0, t % (v.duration || 1)), (v.duration || 1) - 0.05); if (Math.abs(v.currentTime - tt) > 0.04) { await new Promise((r) => { const h = () => { v.removeEventListener('seeked', h); r(); }; v.addEventListener('seeked', h); v.currentTime = tt; setTimeout(r, 400); }); } } return v; };
  async function render(c, W, H, t, d = data[cur], frameFor = liveFrame) {
    const tp = T[cur]; const S = S0(W, H); S.dur = durOf(tp, d); S.t = t;
    c.save(); c.clearRect(0, 0, W, H); await background(c, S, t, frameFor); particles(c, S, t);
    // Shared scene transition: the whole template layer slides / zooms /
    // wipes / pops / fades in over the background — same maths in preview
    // and export (pure function of t).
    const tr = transitionState(S.transition, t, S.dur);
    c.save();
    if (tr.wipe < 1) { c.beginPath(); c.rect(0, 0, W * tr.wipe, H); c.clip(); }
    c.globalAlpha = tr.a;
    c.translate(W / 2 + tr.dx * W, H / 2 + tr.dy * H);
    c.rotate(tr.rot); c.scale(tr.scale, tr.scale);
    c.translate(-W / 2, -H / 2);
    try { await tp.draw.call(tp, c, S, t, d, frameFor); } catch (e) { c.fillStyle = '#f87171'; c.font = '28px sans-serif'; c.fillText(String(e.message || e), 30, 60); }
    c.restore();
    // Beat accents: a light sweep crosses the frame on headline/price/CTA
    // beats (same schedule as the SFX), so picture and sound hit together.
    if (S.textAnim !== 'off') {
      beatSchedule(tp, S.dur, d).forEach((b) => {
        const bp = pr(t, b.t, b.t + 0.45);
        if (bp <= 0 || bp >= 1 || b.label === 'transition') return;
        const bx = -W * 0.25 + bp * W * 1.5;
        const gr = c.createLinearGradient(bx - W * 0.16, 0, bx + W * 0.16, 0);
        gr.addColorStop(0, rgba(S.th.accent2, 0));
        gr.addColorStop(0.5, rgba(S.th.accent2, 0.24 * Math.sin(bp * Math.PI)));
        gr.addColorStop(1, rgba(S.th.accent2, 0));
        c.fillStyle = gr; c.fillRect(0, 0, W, H);
      });
    }
    if (style.karaoke) drawKaraoke(c, S, t);
    chrome(c, S, t); c.restore();
  }
  const sizePreview = () => { const [W, H] = dims(); const s = Math.min(1, 720 / Math.max(W, H)); pv.width = Math.round(W * s); pv.height = Math.round(H * s); };
  let busy = false; let want = null;
  const draw = async (t) => { if (busy) { want = t; return; } busy = true; try { await render(pc, pv.width, pv.height, t); } finally { busy = false; } if (want != null) { const w = want; want = null; draw(w); } };
  const curT = () => (playing ? (performance.now() - t0) / 1000 : tPause);
  const updTime = (t) => { const D = durOf(); $('.tm').textContent = `${t.toFixed(1)} / ${D.toFixed(1)} s`; $('.scrub').value = String(Math.round((t / D) * 1000)); };
  const loop = () => { if (playing) { let t = curT(); const D = durOf(); if (t >= D) { t0 = performance.now(); t = 0; startAudio(0); if (assets[cur].video) assets[cur].video.currentTime = 0; if (style.bgVideo) style.bgVideo.currentTime = 0; } draw(t); updTime(t); } raf = requestAnimationFrame(loop); };

  // ── audio ──
  // AI voice/music/SRT state. style.voice / style.music stay plain
  // AudioBuffers so preview + export mix exactly as before; this object
  // only remembers how they were made (script, line timings, mood).
  const aud = {
    script: '', voiceSel: 'auto:Kore', voiceStyle: '', generating: false,
    voiceLines: [], voiceDurations: null, voiceTotal: 0, voiceOffset: 0,
    mood: 'happy', musicGenerated: false, musicCacheKey: '', duck: true,
    importedCues: null,
  };
  let previewNode = null;
  const stopPreview = () => { try { previewNode && previewNode.stop(); } catch { /* */ } previewNode = null; };
  async function playBufferAlone(buf) {
    stopPreview(); stopAudio();
    if (!buf) return false;
    actx = actx || new AudioContext(); if (actx.state === 'suspended') await actx.resume();
    previewNode = actx.createBufferSource(); previewNode.buffer = buf; previewNode.connect(actx.destination);
    previewNode.onended = () => { previewNode = null; };
    previewNode.start(0);
    return true;
  }
  const currentScriptLines = () => {
    const typed = scriptLines(aud.script);
    return typed.length ? typed : templateScriptLines(T[cur].fields, data[cur]);
  };
  const updateScriptInfo = () => {
    const typed = scriptLines(aud.script).length;
    const derived = templateScriptLines(T[cur].fields, data[cur]).length;
    $('.scriptInfo').textContent = typed
      ? `${typed} script line(s) (স্ক্রিপ্টে লাইন)`
      : (derived ? `Empty — will use the template's ${derived} line(s)` : 'No speakable text in this template — write a script');
  };

  // Karaoke subtitle cues, best timing source first:
  //  1. AI voice: exact per-clip durations. buildSrtCues starts at
  //     VOICE_OFFSET_S (the silence assembled inside the voice buffer);
  //     buildMix then places that buffer at aud.voiceOffset, so cues are
  //     shifted by the same amount to sit on the actual spoken audio.
  //  2. Imported SRT: the user's own timings, used as-is.
  //  3. Uploaded voice + script: estimated fit over the voice length.
  // No voice and no SRT → no cues (nothing is invented on screen).
  function karaokeCuesFor() {
    if (cur === 'captions' || cur === 'lyrics') return []; // own captions
    const lines = chunkScriptLines(currentScriptLines());
    if (aud.voiceDurations && aud.voiceLines.length
      && aud.voiceLines.join('\n') === lines.join('\n')) {
      return shiftCues(
        buildSrtCues(lines, { durations: aud.voiceDurations }),
        aud.voiceOffset || 0,
      );
    }
    if (aud.importedCues && aud.importedCues.length) return aud.importedCues;
    if (style.voice && lines.length) {
      return buildSrtCues(lines, {
        fitDuration: Math.min(style.voice.duration + 0.3, durOf()), offset: 0.05,
      });
    }
    return [];
  }
  function drawKaraoke(c, S, t) {
    const k = karaokeAt(karaokeCuesFor(), t, S.W > S.H ? 9 : 7);
    if (!k) return;
    const savedAnim = S.textAnim; const savedUpper = S.upper;
    S.textAnim = 'off'; S.upper = false;
    const size = S.W > S.H ? 48 : 54;
    const L = layout(c, S, k.words.join(' '), size, 900, S.W * 0.92);
    const y = S.H - ((S.handle && S.handlePos !== 'top') ? 152 : 104) * S.u;
    words(c, S, L, S.W / 2, y, 'center',
      (i) => ({ a: 1, s: i === k.active ? 1.1 : 1, col: i === k.active ? '#22d3ee' : '#ffffff' }),
      { style: 'box', boxColor: 'rgba(0,0,0,.62)' });
    S.textAnim = savedAnim; S.upper = savedUpper;
  }
  function updateKaraokeNote() {
    const el = $('.karaokeNote'); if (!el) return;
    if (!style.karaoke) {
      el.textContent = 'Karaoke is off — turn it on for word-by-word subtitles with the voice. (Karaoke বন্ধ আছে।)';
    } else if (cur === 'captions' || cur === 'lyrics') {
      el.textContent = 'This template has its own captions/lyrics, so karaoke is not added separately.';
    } else {
      const cues = karaokeCuesFor();
      el.textContent = cues.length
        ? `Karaoke on · timing for ${cues.length} line(s) — subtitles show in Play/export.`
        : 'Karaoke on, but no timing yet — generate AI voice, import an SRT, or upload a voice with its script.';
    }
  }

  async function buildMix(D) {
    // Generated music is re-rendered at the exact export/preview length so
    // the progression loops and fades land on the video duration, even if
    // the length changed after generation. Cached per mood+duration.
    if (aud.musicGenerated) {
      const key = `${aud.mood}|${D.toFixed(2)}`;
      if (aud.musicCacheKey !== key || !style.music) {
        const { buffer } = await renderMusicBuffer(aud.mood, D);
        style.music = buffer; aud.musicCacheKey = key;
      }
    }
    const parts = [];
    if (style.music) parts.push({ buf: style.music, vol: +style.musicVol, fade: style.fade, loop: true, kind: 'music' });
    if (style.voice) parts.push({ buf: style.voice, vol: +style.voiceVol, fade: false, loop: false, kind: 'voice', at: aud.voiceOffset || 0 });
    if (assets[cur].audio) parts.push({ buf: assets[cur].audio, vol: 1, fade: false, loop: false, kind: 'asset' });
    if (cur === 'captions' && assets[cur].videoAudio) parts.push({ buf: assets[cur].videoAudio, vol: 1, fade: false, loop: false, kind: 'asset' });
    // SFX layer: synthesized hits on the shared beat schedule (headline /
    // badge / price / CTA entrances). Present even with no voice/music, so
    // a silent-template export still gets its whoosh/pop/ding track.
    const sfxEvents = style.sfx ? beatSchedule(T[cur], D, data[cur]) : [];
    if (!parts.length && !sfxEvents.length) return null;
    const gains = mixGains({
      musicVol: +style.musicVol, voiceVol: +style.voiceVol, sfxVol: +style.sfxVol,
      hasVoice: !!style.voice, hasMusic: !!style.music, hasSfx: !!sfxEvents.length,
    });
    const sr = 48000; const oc = new OfflineAudioContext(2, Math.max(1, Math.ceil(D * sr)), sr);
    const master = oc.createGain(); master.gain.value = gains.master;
    const comp = oc.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.18;
    master.connect(comp).connect(oc.destination);
    const voiceEnd = style.voice ? Math.min(D, (aud.voiceOffset || 0) + style.voice.duration) : 0;
    parts.forEach((p) => {
      const s = oc.createBufferSource(); s.buffer = p.buf; s.loop = !!p.loop;
      const g = oc.createGain(); const vol = p.vol;
      // Gain timeline: optional fade in/out for music, plus ducking under
      // the voice (music drops to 25% while someone is speaking).
      const ducking = p.kind === 'music' && aud.duck && style.voice && voiceEnd > (aud.voiceOffset || 0);
      const fadeIn = p.fade ? Math.min(1.5, D / 4) : 0;
      const fadeOutFrom = p.fade ? Math.max(fadeIn, D - 2) : D;
      g.gain.setValueAtTime(p.fade ? 0 : vol, 0);
      if (p.fade) g.gain.linearRampToValueAtTime(vol, fadeIn);
      let endGain = vol;
      if (ducking) {
        const a = Math.max(fadeIn, aud.voiceOffset || 0);
        const b = Math.min(fadeOutFrom, voiceEnd);
        if (b > a) {
          g.gain.setValueAtTime(vol, a);
          g.gain.linearRampToValueAtTime(vol * 0.25, Math.min(b, a + 0.25));
          g.gain.setValueAtTime(vol * 0.25, Math.max(a + 0.25, b - 0.25));
          // Rise back only if there is room before the fade-out starts;
          // otherwise stay ducked and let the fade-out take it down.
          if (b + 0.25 <= fadeOutFrom) g.gain.linearRampToValueAtTime(vol, b + 0.25);
          else if (!p.fade) g.gain.linearRampToValueAtTime(vol, Math.min(D, b + 0.25));
          else endGain = vol * 0.25;
        }
      }
      if (p.fade) { g.gain.setValueAtTime(endGain, fadeOutFrom); g.gain.linearRampToValueAtTime(0, D); }
      // Music also dips briefly under loud SFX hits (in addition to voice
      // ducking) so pops/dings/cash read clearly instead of being buried.
      if (p.kind === 'music' && sfxEvents.length && !p.fade) {
        sfxEvents.forEach((ev) => {
          const a = Math.max(0, ev.t - 0.03); const b = Math.min(D, ev.t + 0.35);
          if (b <= a) return;
          g.gain.setValueAtTime(vol, a);
          g.gain.linearRampToValueAtTime(vol * 0.7, Math.min(b, a + 0.05));
          g.gain.linearRampToValueAtTime(vol, b);
        });
      }
      s.connect(g).connect(master); s.start(p.at || 0);
    });
    if (sfxEvents.length) scheduleSfx(oc, sfxEvents, { volume: gains.sfx, destination: master });
    return oc.startRendering();
  }
  async function ensureMix() { if (!mixDirty && audioMix) return audioMix; mixDirty = false; audioMix = await buildMix(durOf()); $('.aud').textContent = audioMix ? `Audio mix ready · ${audioMix.duration.toFixed(1)} s` : ''; return audioMix; }
  function stopAudio() { try { audioNode && audioNode.stop(); } catch { /* */ } audioNode = null; }
  async function startAudio(at) { stopAudio(); stopPreview(); const m = await ensureMix(); if (!m || !playing) return; actx = actx || new AudioContext(); if (actx.state === 'suspended') await actx.resume(); audioNode = actx.createBufferSource(); audioNode.buffer = m; audioNode.connect(actx.destination); audioNode.start(0, at); }

  // ── template gallery with live thumbnails ──
  const drawCats = (sel = 'All') => { $('.cats').innerHTML = CATS.map((c) => `<button class="${c === sel ? '' : 'sec'} small" data-cat="${c}">${c}</button>`).join(''); };
  const drawGallery = async (cat = 'All') => {
    const g = $('.tpls'); g.innerHTML = '';
    for (const tp of Object.values(T).filter((x) => cat === 'All' || x.cat === cat)) {
      const el = U.el(`<div class="card" data-t="${tp.id}" style="padding:0;margin:0;cursor:pointer;overflow:hidden;${tp.id === cur ? 'outline:3px solid var(--sf-acc)' : ''}"><canvas width="160" height="200" style="width:100%;display:block;background:#000"></canvas><div style="padding:8px 10px"><b class="small">${tp.icon} ${tp.name}</b><div class="small muted" style="font-size:11px;line-height:1.3">${tp.desc}</div></div></div>`);
      g.append(el); const cv = U.$('canvas', el); const prev = cur; cur = tp.id; const D = durOf();
      const savedStyle = { theme: style.theme, font: style.font, particles: style.particles, custom: style.custom };
      if (tp.preset) { style.theme = tp.preset.theme; style.font = tp.preset.font; style.particles = tp.preset.particles; style.custom = null; }
      const S = S0(160, 200); S.dur = D; S.t = Math.min(D * 0.55, D - 0.5); const c2 = cv.getContext('2d');
      try { await background(c2, S, D * 0.55, liveFrame); particles(c2, S, D * 0.55); await tp.draw.call(tp, c2, S, Math.min(D * 0.55, D - 0.5), data[tp.id], async () => null); } catch { /* thumbnails are best effort */ }
      Object.assign(style, savedStyle); cur = prev;
    }
  };

  // ── AI ad copy (Business Ad only; no credit charging — pricing pending) ──
  const aiCopy = { product: '', price: '', loading: false, options: null, note: '' };
  const aiCopyHtml = () => {
    if (T[cur].cat !== AD_CATEGORY) return '';
    const opts = (aiCopy.options || []).map((o, i) => `<div class="card" style="margin:0;padding:10px"><b>${U.esc(o.headline)}</b><div class="small muted">${U.esc(o.hook)}</div><div class="row" style="justify-content:space-between;margin-top:6px"><span class="small">Button: ${U.esc(o.cta)}</span><button class="sec small" data-aiapply="${i}">Use this (এটা ব্যবহার করুন)</button></div></div>`).join('');
    return `<div class="card col" style="margin:10px 0 0"><h3>✨ AI ad copy (বিজ্ঞাপনের লেখা)</h3>
      <div class="small muted">Give a product/service name and price and AI writes 3 headline + hook + button options. Your own API key is used first. (পণ্যের নাম আর দাম দিন।)</div>
      <label>Product / service name (পণ্য / সেবা)<input data-ai="product" value="${U.esc(aiCopy.product)}" placeholder="Example: সুতি পাঞ্জাবি"></label>
      <label>Price (দাম)<input data-ai="price" value="${U.esc(aiCopy.price)}" placeholder="Example: ৯৯৯ টাকা"></label>
      <button data-aiwrite="1" ${aiCopy.loading ? 'disabled' : ''}>${aiCopy.loading ? 'AI is writing…' : '✨ Write 3 options (৩টি লেখা বানান)'}</button>
      ${aiCopy.note ? `<div class="small muted">${U.esc(aiCopy.note)}</div>` : ''}${opts}</div>`;
  };
  async function writeAiCopy() {
    if (aiCopy.loading) return;
    aiCopy.loading = true; aiCopy.note = ''; drawFields();
    const runAi = async (prompt) => {
      // Lazy-load the site AI router only on click (same pattern as
      // cartoon_ai.js: runVisionAi with a 1px image, text mode). Enabled
      // free providers only; the router tries the user's keys first.
      const { runVisionAi } = await import('../../services/aiApi');
      const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
      return runVisionAi(prompt, PNG1, 'image/png', { textMode: true, maxTokens: 900, providers: ['cloudflare', 'groq', 'gemini', 'openrouter'], providersMessage: 'No enabled free AI provider key found. (কোনো ফ্রি AI কী পাওয়া যায়নি।)' });
    };
    const r = await aiAdCopy({ product: aiCopy.product, price: aiCopy.price, templateName: T[cur].name, runAi });
    aiCopy.loading = false; aiCopy.options = r.options; aiCopy.note = r.error || 'Press "Use this" on the option you like.';
    drawFields();
  }

  // ── per-template fields ──
  function drawFields() {
    const tp = T[cur]; const d = data[cur];
    $('.fields').innerHTML = `<h3>${tp.icon} ${tp.name}</h3><div class="small muted" style="margin-top:-6px">${tp.desc}</div>` + tp.fields.map((f) => {
      const v = d[f.k]; const id = `f-${f.k}`;
      if (f.type === 'area') return `<label>${f.l}<textarea data-f="${f.k}" rows="5">${U.esc(v ?? '')}</textarea></label>`;
      if (f.type === 'select') return `<label>${f.l}<select data-f="${f.k}">${f.o.map((o) => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`;
      if (f.type === 'num') return `<label>${f.l} <b>${v}</b><input type="range" data-f="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}"></label>`;
      if (f.type === 'check') return `<label class="chk"><input type="checkbox" data-f="${f.k}" ${v ? 'checked' : ''}> ${f.l}</label>`;
      if (['image', 'images', 'video', 'audio', 'srt'].includes(f.type)) { const has = assets[cur][f.k]; const n = Array.isArray(has) ? `${has.length} added` : has ? '✓ added' : ''; const acc = { image: 'image/*', images: 'image/*', video: 'video/*', audio: 'audio/*', srt: '.srt,.vtt,text/plain' }[f.type]; return `<label id="${id}">${f.l} <span class="ok">${n}</span><input type="file" data-af="${f.k}" data-ty="${f.type}" accept="${acc}" ${f.type === 'images' ? 'multiple' : ''}></label>${has ? `<button class="sec small" data-clr="${f.k}" style="align-self:flex-start">Remove</button>` : ''}`; }
      return `<label>${f.l}<input data-f="${f.k}" value="${U.esc(v ?? '')}"></label>`;
    }).join('') + aiCopyHtml();
  }
  const refresh = () => { mixDirty = true; if (!playing) draw(tPause); updTime(curT()); };
  $('.fields').addEventListener('input', (e) => { const ak = e.target.dataset.ai; if (ak) { aiCopy[ak] = e.target.value; return; } const k = e.target.dataset.f; if (!k) return; const f = T[cur].fields.find((x) => x.k === k); data[cur][k] = f.type === 'num' ? +e.target.value : f.type === 'check' ? e.target.checked : e.target.value; if (f.type === 'num') e.target.previousElementSibling.textContent = e.target.value; refresh(); });
  $('.fields').addEventListener('click', (e) => {
    if (e.target.dataset.aiwrite) { writeAiCopy(); return; }
    const aiIdx = e.target.dataset.aiapply;
    if (aiIdx !== undefined && aiCopy.options && aiCopy.options[+aiIdx]) {
      const o = aiCopy.options[+aiIdx];
      data[cur].headline = o.headline; data[cur].hook = o.hook; data[cur].cta = o.cta;
      drawFields(); refresh(); return;
    }
    const k = e.target.dataset.clr; if (!k) return; delete assets[cur][k]; if (k === 'video') delete assets[cur].videoAudio; if (k === 'audio') delete assets[cur].audioEnv; drawFields(); refresh(); });
  $('.fields').addEventListener('change', async (e) => {
    const k = e.target.dataset.af; if (!k) return; const files = [...e.target.files]; if (!files.length) return; const ty = e.target.dataset.ty; st.textContent = 'Loading…';
    try {
      if (ty === 'image') assets[cur][k] = await U.fileToImage(files[0]);
      if (ty === 'images') assets[cur][k] = [...(assets[cur][k] || []), ...(await Promise.all(files.map((f) => U.fileToImage(f))))];
      if (ty === 'srt') assets[cur][k] = parseSRT(await files[0].text());
      if (ty === 'audio') { const b = await U.decodeAudio(files[0]); assets[cur][k] = b; const ch = b.getChannelData(0); const step = Math.floor(b.sampleRate / 60); const env = new Float32Array(Math.ceil(ch.length / step)); let mx = 0; for (let i = 0; i < env.length; i += 1) { let s = 0; for (let j = i * step; j < Math.min(ch.length, (i + 1) * step); j += 4) s += ch[j] * ch[j]; env[i] = Math.sqrt(s / (step / 4)); mx = Math.max(mx, env[i]); } for (let i = 0; i < env.length; i += 1) env[i] = Math.min(1, env[i] / (mx || 1) * 1.2); assets[cur].audioEnv = env; }
      if (ty === 'video') { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(files[0]); await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('Could not open this video')); }); v._file = files[0]; assets[cur][k] = v; try { assets[cur].videoAudio = await U.decodeAudio(files[0]); } catch { /* no audio track */ } }
      st.textContent = 'Loaded ✓';
    } catch (err) { st.textContent = err.message; }
    drawFields(); refresh();
  });

  // ── style panel ──
  const sty = $('.sty');
  const fillStyle = () => { U.$$('[data-s]', root).forEach((el) => { const v = style[el.dataset.s]; if (el.type === 'checkbox') el.checked = !!v; else if (v !== null && typeof v !== 'object') el.value = v; }); const t2 = th(); U.$$('[data-c]', sty).forEach((el) => { el.value = t2[el.dataset.c]; }); $('.bgfile').style.display = ['image', 'video'].includes(style.bg) ? 'flex' : 'none'; };
  fillStyle();
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.s; const c = e.target.dataset.c;
    if (k) { style[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; if (k === 'theme') { style.custom = null; fillStyle(); } if (k === 'font') loadFont(style.font).then(() => draw(curT())); if (k === 'aspect' || k === 'res') sizePreview(); if (k === 'bg') fillStyle(); if (['durMode', 'durCustom', 'musicVol', 'voiceVol', 'fade', 'sfx', 'sfxVol'].includes(k)) { mixDirty = true; if (playing && ['musicVol', 'voiceVol', 'fade', 'sfx', 'sfxVol'].includes(k)) { clearTimeout(style._mixRestart); style._mixRestart = setTimeout(() => { if (playing) startAudio(curT()); }, 300); } } refresh(); }
    if (c) { style.custom = { ...(style.custom || {}), [c]: e.target.value }; refresh(); }
    if (k === 'transition' || k === 'textAnim') updateFxNote();
    if (k === 'karaoke') updateKaraokeNote();
  });
  $('.bgIn').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.type.startsWith('video')) { const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.src = URL.createObjectURL(f); await new Promise((r) => { v.onloadeddata = r; }); v._file = f; style.bgVideo = v; style.bg = 'video'; } else { style.bgImg = await U.fileToImage(f); style.bg = 'image'; } fillStyle(); refresh(); };
  $('.logoIn').onchange = async (e) => { const f = e.target.files[0]; if (f) { style.logo = await U.fileToImage(f); refresh(); } };
  $('.musIn').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { style.music = await U.decodeAudio(f); aud.musicGenerated = false; aud.musicCacheKey = ''; mixDirty = true; $('.musNote').textContent = 'Your uploaded music is set (it loops to the video length).'; await ensureMix(); } catch (err) { st.textContent = err.message; } };
  $('.voIn').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { style.voice = await U.decodeAudio(f); aud.voiceLines = []; aud.voiceDurations = null; aud.voiceTotal = style.voice.duration; aud.voiceOffset = 0; mixDirty = true; $('.voNote').textContent = `Your uploaded voice is set · ${style.voice.duration.toFixed(1)}s`; await ensureMix(); } catch (err) { st.textContent = err.message; } };
  root.querySelector('[data-a="clearAudio"]').onclick = () => { style.music = null; style.voice = null; aud.musicGenerated = false; aud.musicCacheKey = ''; aud.voiceLines = []; aud.voiceDurations = null; aud.voiceTotal = 0; aud.voiceOffset = 0; mixDirty = true; stopPreview(); $('.aud').textContent = 'Uploaded/AI audio removed (the SFX synth stays as it was)'; mixDirty = true; $('.voNote').textContent = ''; $('.musNote').textContent = ''; ['.musIn', '.voIn'].forEach((s) => { $(s).value = ''; }); };

  // ── AI voice / generated music / SRT ──
  // Voice reuses the Cartoon Story chain (cartoon_ai.js): own Gemini/Azure
  // keys → vault (Pro/included only, server-enforced 403 pool-plan-required)
  // → admin keys, with pacing + parking in cartoon_tts.js. Lazy dynamic
  // import on first use, like the AI ad copy router load above. No credit
  // charging is added here (pricing decision pending; admin never charged).
  let voiceAbort = null;
  const voNote = (msg) => { $('.voNote').textContent = msg; };
  async function loadVoiceModule() {
    const mod = await import('./cartoon_ai');
    // Fill the full Gemini voice list once the module is here (the static
    // HTML only carries two Auto defaults + the Azure Bangla voices).
    const sel = $('.voVoice');
    if (sel && !sel.dataset.full && mod.VOICES) {
      const curVal = sel.value;
      const grp = (label, names, gender) => `<optgroup label="${label}">${names.map((v) => `<option value="auto:${v}">${v} — ${gender} (Auto)</option>`).join('')}</optgroup>`;
      const azure = Object.entries(mod.AZURE_VOICES || {}).flatMap(([gender, names]) => names.map((v) => `<option value="azure:${v}">${v.replace('Neural', '')} — Bangla ${gender === 'female' ? 'female (নারী)' : 'male (পুরুষ)'} (Azure only)</option>`)).join('');
      sel.innerHTML = grp('Gemini / Auto — male (পুরুষ)', mod.VOICES.male, 'male (পুরুষ)') + grp('Gemini / Auto — female (নারী)', mod.VOICES.female, 'female (নারী)')
        + `<optgroup label="Azure Bangla only (শুধু Azure বাংলা)">${azure}</optgroup>`;
      sel.value = [...sel.options].some((o) => o.value === curVal) ? curVal : 'auto:Kore';
      sel.dataset.full = '1';
      aud.voiceSel = sel.value;
    }
    return mod;
  }
  async function refreshVoiceBanner() {
    try {
      const mod = await loadVoiceModule();
      const info = await mod.voiceKeyInfo();
      const vault = info.vaultInPlan
        ? `vault ${info.vaultHealthy === null ? '?' : info.vaultHealthy} healthy`
        : (info.vaultAllowed ? 'no vault' : 'vault voice is Pro/included only');
      $('.voBanner').textContent = `Voice keys: yours ${info.own} · admin ${info.admin} · ${vault}. Gemini quota is small (~10 lines/day/key) — more keys means it keeps switching.`;
      if (!info.direct && !info.vaultInPlan) voNote('⚠ No voice key found — add a Gemini/Azure key in API Settings, or download the SRT and voice it separately. (কোনো voice key নেই।)');
    } catch { $('.voBanner').textContent = ''; }
  }
  $('.voScript').addEventListener('input', (e) => { aud.script = e.target.value; aud.importedCues = null; updateScriptInfo(); });
  $('.voVoice').addEventListener('change', (e) => { aud.voiceSel = e.target.value; });
  $('.voStyle').addEventListener('change', (e) => { aud.voiceStyle = e.target.value; });
  $('.musMood').addEventListener('change', (e) => { aud.mood = e.target.value; });
  $('.duckIn').addEventListener('change', (e) => { aud.duck = e.target.checked; mixDirty = true; if (playing) startAudio(curT()); });
  root.querySelector('[data-a="scriptFromTpl"]').onclick = () => {
    const lines = templateScriptLines(T[cur].fields, data[cur]);
    if (!lines.length) { voNote('No speakable text found in this template — write your own script.'); return; }
    aud.script = lines.join('\n'); $('.voScript').value = aud.script; aud.importedCues = null;
    updateScriptInfo(); voNote(`${lines.length} line(s) from the template are in the script — edit them if you like.`);
  };
  root.querySelector('[data-a="genVoice"]').onclick = async (e) => {
    if (aud.generating) return;
    const lines = chunkScriptLines(currentScriptLines());
    if (!lines.length) { voNote('Script is empty — write lines or press “Use template text”.'); return; }
    if (lines.length > 40) { voNote(`${lines.length} script lines — at most 40 lines can be voiced at once. Shorten it and try again.`); return; }
    const [pref, voiceName] = String(aud.voiceSel || 'auto:Kore').split(/:(.+)/).filter(Boolean);
    const providerPref = pref === 'azure' ? 'azure' : '';
    aud.generating = true; e.target.disabled = true;
    const stopBtn = root.querySelector('[data-a="stopVoice"]'); stopBtn.style.display = '';
    voiceAbort = new AbortController();
    try {
      const mod = await loadVoiceModule();
      const clips = [];
      for (let i = 0; i < lines.length; i += 1) {
        voNote(`🎙 Voicing… line ${i + 1}/${lines.length}`);
        // Sequential per line: order + progress stay exact, and the engine
        // paces/rotates keys between lines instead of bursting quota.
        // eslint-disable-next-line no-await-in-loop
        const wav = await mod.ttsWithProvider(providerPref || null, lines[i], voiceName || 'Kore', aud.voiceStyle || '', voiceAbort.signal,
          (note) => voNote(`Line ${i + 1}/${lines.length}: ${note}`));
        const ac = new AudioContext();
        try { clips.push(await ac.decodeAudioData(wav.slice(0))); } finally { ac.close(); }
      }
      const { buffer, durations, total } = await assembleVoiceBuffer(clips);
      style.voice = buffer; aud.voiceLines = lines; aud.voiceDurations = durations;
      aud.voiceTotal = total; aud.voiceOffset = VOICE_OFFSET_S; mixDirty = true;
      let extra = '';
      if (total + 0.6 > durOf()) {
        style.durMode = 'custom'; style.durCustom = Math.ceil(total + 0.6);
        fillStyle(); extra = ` The voice is longer than the video, so the video length was set to ${style.durCustom}s (change it in Format & style).`;
      }
      voNote(`✓ AI voice ready · ${lines.length} line(s) · ${total.toFixed(1)}s. Press Play to hear it with music; it also goes into the export.${extra}`);
      refresh(); await ensureMix();
    } catch (err) {
      voNote(`⚠ ${voiceErrorMessage(err, providerPref)} Any previous voice is kept.`);
    } finally {
      aud.generating = false; e.target.disabled = false; stopBtn.style.display = 'none'; voiceAbort = null;
    }
  };
  root.querySelector('[data-a="stopVoice"]').onclick = () => { if (voiceAbort) voiceAbort.abort(); };
  root.querySelector('[data-a="playVoice"]').onclick = async () => {
    if (previewNode) { stopPreview(); return; }
    if (!style.voice) { voNote('Generate the AI voice first, or upload a voice file.'); return; }
    await playBufferAlone(style.voice);
  };
  root.querySelector('[data-a="removeVoice"]').onclick = () => {
    style.voice = null; aud.voiceLines = []; aud.voiceDurations = null; aud.voiceTotal = 0; aud.voiceOffset = 0;
    mixDirty = true; stopPreview(); $('.voIn').value = ''; voNote('Voice removed. (ভয়েস মুছে ফেলা হয়েছে।)');
  };
  root.querySelector('[data-a="genMusic"]').onclick = async (e) => {
    e.target.disabled = true; $('.musNote').textContent = '🎼 Generating music… (মিউজিক তৈরি হচ্ছে)';
    try {
      const D = durOf();
      const { buffer, plan } = await renderMusicBuffer(aud.mood, D);
      style.music = buffer; aud.musicGenerated = true; aud.musicCacheKey = `${aud.mood}|${D.toFixed(2)}`;
      mixDirty = true;
      $('.musNote').textContent = `✓ Generated music ready · ${MUSIC_MOODS[aud.mood].bn} · ${plan.bpm} BPM · ${D.toFixed(1)}s (re-looped/rendered to the export length). Press Play to hear it with the voice.`;
      await ensureMix();
    } catch (err) { $('.musNote').textContent = `⚠ Music failed: ${err.message || err}`; }
    e.target.disabled = false;
  };
  root.querySelector('[data-a="playMusic"]').onclick = async () => {
    if (previewNode) { stopPreview(); return; }
    if (!style.music) { $('.musNote').textContent = 'Press “Generate music” first, or upload a music file.'; return; }
    await playBufferAlone(style.music);
  };
  root.querySelector('[data-a="removeMusic"]').onclick = () => {
    style.music = null; aud.musicGenerated = false; aud.musicCacheKey = '';
    mixDirty = true; stopPreview(); $('.musIn').value = ''; $('.musNote').textContent = 'Music removed. (মিউজিক মুছে ফেলা হয়েছে।)';
  };
  root.querySelector('[data-a="srtExport"]').onclick = () => {
    const lines = chunkScriptLines(currentScriptLines());
    if (!lines.length) { $('.srtNote').textContent = 'No script/template text found for the SRT.'; return; }
    let cues; let how;
    if (aud.importedCues && aud.importedCues.length === lines.length) {
      cues = aud.importedCues; how = 'the imported SRT timing';
    } else if (aud.voiceDurations && aud.voiceLines.join('\n') === lines.join('\n')) {
      cues = buildSrtCues(lines, { durations: aud.voiceDurations }); how = 'the real AI voice timing';
    } else {
      cues = buildSrtCues(lines, { fitDuration: durOf() }); how = `estimated timing fitted to the ${durOf().toFixed(1)}s video`;
    }
    U.text(formatSrt(cues), `${cur}_voice.srt`, 'application/x-subrip');
    $('.srtNote').textContent = `✓ SRT downloaded · ${cues.length} line(s) · ${how}. Voice it in another tool with this timing to stay in sync.`;
  };
  $('.srtIn').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const cues = parseSrtText(await f.text());
      if (!cues.length) throw new Error('No lines found in the SRT');
      aud.importedCues = cues;
      aud.script = cues.map((c) => c.text).join('\n');
      $('.voScript').value = aud.script; updateScriptInfo();
      $('.srtNote').textContent = `✓ SRT imported · ${cues.length} line(s) are in the script (real timing kept — now generate AI voice or download the SRT again).`;
    } catch (err) { $('.srtNote').textContent = `⚠ SRT import failed: ${err.message || err}`; }
    e.target.value = '';
  };

  // ── FX note + SFX preview ──
  const updateFxNote = () => {
    const tp = T[cur]; const tr = resolveTransition(style.transition, tp);
    const beats = beatSchedule(tp, durOf(), data[cur]);
    $('.fxNote').textContent = `Transition on this template: ${tr}${style.transition === 'auto' ? ' (Auto default)' : ''} · text animation: ${style.textAnim} — press Play to see it at the start.`;
    $('.sfxNote').textContent = style.sfx
      ? `SFX on · ${beats.length} hit(s) (${beats.map((b) => `${b.label} ${b.t.toFixed(1)}s`).join(' · ')})`
      : 'SFX is off — turn it on for sounds at the headline/price/CTA moments.';
    updateKaraokeNote();
  };
  root.querySelector('[data-a="playSfx"]').onclick = async () => {
    actx = actx || new AudioContext(); if (actx.state === 'suspended') await actx.resume();
    stopPreview(); stopAudio();
    const t0s = actx.currentTime + 0.05;
    const evs = beatSchedule(T[cur], durOf(), data[cur]).map((b) => ({ ...b, t: t0s + b.t }));
    scheduleSfx(actx, evs, { volume: +style.sfxVol });
    $('.sfxNote').textContent = `▶ Playing SFX (${evs.length} hit(s), on the video timing)…`;
  };

  // ── transport ──
  const playBtn = root.querySelector('[data-a="play"]');
  const setPlay = async (on) => { playing = on; playBtn.textContent = on ? '❚❚ Pause' : '▶ Play'; const vids = [assets[cur].video, style.bgVideo].filter(Boolean);
    if (on) { t0 = performance.now() - tPause * 1000; vids.forEach((v) => { v.currentTime = tPause % (v.duration || 1); v.play().catch(() => {}); }); startAudio(tPause); } else { tPause = curT(); vids.forEach((v) => v.pause()); stopAudio(); draw(tPause); } };
  playBtn.onclick = () => setPlay(!playing);
  $('.scrub').addEventListener('input', (e) => { const t = (+e.target.value / 1000) * durOf(); tPause = t; if (playing) { t0 = performance.now() - t * 1000; startAudio(t); [assets[cur].video, style.bgVideo].filter(Boolean).forEach((v) => { v.currentTime = t % (v.duration || 1); }); } else draw(t); updTime(t); });

  const select = (id) => { if (playing) setPlay(false); cur = id; const tp = T[id];
    if (tp.preset) { style.theme = tp.preset.theme; style.font = tp.preset.font; style.particles = tp.preset.particles; style.custom = null; fillStyle(); loadFont(style.font).then(() => draw(tPause)); }
    if (tp.cat === AD_CATEGORY && !aiCopy.product) { aiCopy.product = data[id].shop || ''; aiCopy.price = data[id].price || ''; }
    tPause = Math.min(durOf() * 0.5, 3); drawFields(); mixDirty = true; updateScriptInfo(); updateFxNote(); U.$$('.tpls .card', root).forEach((el) => { el.style.outline = el.dataset.t === id ? '3px solid var(--sf-acc)' : ''; }); draw(tPause); updTime(tPause); };
  $('.tpls').addEventListener('click', (e) => { const el = e.target.closest('[data-t]'); if (el) select(el.dataset.t); });
  $('.cats').addEventListener('click', (e) => { const c = e.target.dataset.cat; if (!c) return; drawCats(c); drawGallery(c); });

  // ── export ──
  let abort = null;
  async function frameSourceFor(W, H, D, fps) {
    const vids = [assets[cur].video, style.bgVideo].filter(Boolean); const map = new Map();
    for (const v of vids) {
      try { const mb = await import('mediabunny'); const input = new mb.Input({ source: new mb.BlobSource(v._file), formats: mb.ALL_FORMATS }); const track = await input.getPrimaryVideoTrack(); const sink = new mb.CanvasSink(track, { width: Math.min(W * 2, track.displayWidth), height: Math.round(Math.min(W * 2, track.displayWidth) * track.displayHeight / track.displayWidth), fit: 'fill' });
        const vd = v.duration || D; const times = Array.from({ length: Math.round(D * fps) }, (_, f) => (f / fps) % vd); const it = sink.canvasesAtTimestamps(times); let last = null; map.set(v, { next: async () => { const r = await it.next(); if (!r.done && r.value) last = r.value.canvas; return last; } });
      } catch { map.set(v, null); }
    }
    return async (v, t) => { if (!v) return null; const m = map.get(v); if (m) return m.next(); return liveFrame(v, t); };
  }
  async function exportOne(d, name, { zipOut } = {}) {
    const [W, H] = dims(); const fps = +style.fps; const D = durOf(T[cur], d); const cv = U.canvas(W, H); const c = cv.getContext('2d'); await loadFont(style.font);
    const wasPlaying = playing; if (wasPlaying) await setPlay(false); playing = false;
    const ff = await frameSourceFor(W, H, D, fps); const savedMix = mixDirty ? null : audioMix; const mix = await buildMix(D); if (savedMix) audioMix = savedMix;
    abort = new AbortController(); style.now = Date.now();
    const r = await U.encodeVideo(cv, { fps, duration: D, format: style.format, quality: style.quality, audio: mix, signal: abort.signal, draw: (t) => render(c, W, H, t, d, ff), onProgress: (p) => { bar.style.width = `${p * 100}%`; st.textContent = `Rendering ${name}… ${Math.round(p * 100)}%`; } });
    abort = null; style.now = null; const file = `${name}.${r.ext}`; if (zipOut) zipOut.push({ name: file, blob: r.blob }); else U.download(r.blob, file); return r;
  }
  root.querySelector('[data-a="export"]').onclick = async (e) => { e.target.disabled = true; const t1 = performance.now(); try { const r = await exportOne(data[cur], `${cur}_${style.aspect.replace(':', 'x')}`); st.textContent = `Saved ${r.ext.toUpperCase()} ✓ (${(r.blob.size / 1048576).toFixed(1)} MB, rendered in ${((performance.now() - t1) / 1000).toFixed(1)} s)`; } catch (err) { st.textContent = err.message; } bar.style.width = '0'; e.target.disabled = false; };
  root.querySelector('[data-a="cancel"]').onclick = () => { if (abort) abort.abort(); };
  root.querySelector('[data-a="png"]').onclick = async () => { const [W, H] = dims(); const cv = U.canvas(W, H); await loadFont(style.font); await render(cv.getContext('2d'), W, H, curT()); U.download(await U.canvasBlob(cv), `${cur}_frame.png`); };
  const textFields = () => T[cur].fields.filter((f) => ['text', 'area', 'num', 'select', 'check'].includes(f.type));
  root.querySelector('[data-a="csvTpl"]').onclick = () => { const fs = textFields(); U.text(U.csv([fs.map((f) => f.k), fs.map((f) => data[cur][f.k] ?? ''), fs.map((f) => data[cur][f.k] ?? '')]), `${cur}_batch_template.csv`, 'text/csv'); };
  const parseCSV = (txt) => { const rows = []; let row = []; let cell = ''; let q = false; txt = txt.replace(/^\uFEFF/, ''); for (let i = 0; i < txt.length; i += 1) { const ch = txt[i]; if (q) { if (ch === '"' && txt[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') q = false; else cell += ch; } else if (ch === '"') q = true; else if (ch === ',' || ch === ';') { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (ch !== '\r') cell += ch; } if (cell || row.length) { row.push(cell); rows.push(row); } return rows.filter((r) => r.some((x) => x.trim())); };
  root.querySelector('[data-a="batch"]').onclick = async (e) => {
    const f = $('.csvIn').files[0]; if (!f) { U.toast('Choose a CSV file first'); return; } const rows = parseCSV(await f.text()); if (rows.length < 2) { U.toast('The CSV needs a header row and at least one data row'); return; }
    const head = rows[0].map((h) => h.trim()); const fs = T[cur].fields; e.target.disabled = true; const out = [];
    try { for (let i = 1; i < rows.length; i += 1) { const d = { ...data[cur] }; head.forEach((h, j) => { const fd = fs.find((x) => x.k === h); if (fd && rows[i][j] !== undefined && rows[i][j] !== '') d[h] = fd.type === 'num' ? +rows[i][j] : fd.type === 'check' ? /^(1|true|yes)$/i.test(rows[i][j]) : rows[i][j].replace(/\\n/g, '\n'); }); await exportOne(d, `${cur}_${String(i).padStart(3, '0')}`, { zipOut: out }); }
      await U.zip(out, `${cur}_batch_${out.length}.zip`); st.textContent = `Batch done ✓ ${out.length} videos`; } catch (err) { st.textContent = err.message; }
    bar.style.width = '0'; e.target.disabled = false;
  };

  // ── start ──
  drawCats(); sizePreview(); drawFields(); updateScriptInfo(); updateFxNote();
  // Voice-key banner + full voice list load lazily on first touch of the
  // Audio card, so opening Video Maker does not pull the AI router bundle.
  let bannerLoaded = false;
  $('.audCard').addEventListener('pointerdown', () => { if (!bannerLoaded) { bannerLoaded = true; refreshVoiceBanner(); } });
  $('.audCard').addEventListener('focusin', () => { if (!bannerLoaded) { bannerLoaded = true; refreshVoiceBanner(); } });
  loadFont(style.font).then(() => { draw(tPause); drawGallery(); }); tPause = 2.5; updTime(tPause); loop();
  return () => { cancelAnimationFrame(raf); stopAudio(); stopPreview(); if (voiceAbort) voiceAbort.abort(); if (actx) actx.close(); [style.bgVideo, ...Object.values(assets).map((a) => a.video)].filter(Boolean).forEach((v) => v.pause()); };
}

export const VIDEO_TEMPLATES = Object.values(T).map(({ id, name, cat, desc }) => ({ id, name, cat, desc }));
