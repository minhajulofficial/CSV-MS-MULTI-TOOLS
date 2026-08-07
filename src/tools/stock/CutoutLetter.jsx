/* eslint-disable */

import React, { useRef, useState, useCallback } from 'react';
import { Scissors, Download, Palette, Ruler, Type } from 'lucide-react';
import ToolPanel, { Section, Toggle, ColorField, NumberField, SelectField } from './ToolPanel';
import { useStockGenerator } from './utils';

const CUTOUT_FONTS = [
  '"Arial Black", Gadget, sans-serif',
  'Impact, Haettenschweiler, sans-serif',
  '"Times New Roman", Times, serif',
  'Georgia, "Bookman Old Style", serif',
  '"Courier New", Courier, monospace',
  '"Comic Sans MS", "Comic Sans", cursive',
  'Papyrus, fantasy',
  '"Brush Script MT", cursive',
  '"Segoe Print", cursive',
  '"Segoe Script", cursive',
  'Verdana, Geneva, sans-serif',
  '"Trebuchet MS", sans-serif',
  '"Palatino Linotype", Palatino, serif',
  '"Lucida Console", Monaco, monospace',
  '"Franklin Gothic Medium", "Arial Narrow", sans-serif',
  'Tahoma, sans-serif',
  '"Century Gothic", sans-serif',
  '"Rockwell", serif',
  'Consolas, monospace',
  'Copperplate, "Copperplate Gothic Light", fantasy'
];

const CUTOUT_PALETTES = [
  { bg: "#f2c6d8", ink: "#8e2657" },
  { bg: "#efe6d0", ink: "#3a4f45" },
  { bg: "#f4efe1", ink: "#a13b4c" },
  { bg: "#c96a1e", ink: "#f6d9b0" },
  { bg: "#8b2233", ink: "#f4efe1" },
  { bg: "#8fbf7a", ink: "#2c3a2c" },
  { bg: "#c7ccd1", ink: "#25272b" },
  { bg: "#d8c19a", ink: "#5a3a22" },
  { bg: "#2e8ab8", ink: "#e8536a" },
  { bg: "#f0d23c", ink: "#7a1f4b" },
  { bg: "#c9457a", ink: "#f4efe1" },
  { bg: "#e8dfc8", ink: "#c9457a" },
  { bg: "#e0752c", ink: "#2c2320" },
  { bg: "#f5a6b0", ink: "#ffffff" },
  { bg: "#8bbf3f", ink: "#ffffff" },
  { bg: "#efb8c2", ink: "#efb8c2" },
  { bg: "#1f1c1a", ink: "#f2c6d8" },
  { bg: "#f4efe1", ink: "#1f1c1a" }
];

const CUTOUT_SHAPES = ["torn", "hex", "rounded", "tape", "circleish", "jagged"];

const CUTOUT_BG_COLORS = [
  "#141414", "#1d1c1a", "#0f0f10", "#f4efe1", "#efe6d0",
  "#20211f", "#181513", "#232120"
];

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const choice = (arr) => arr[randInt(0, arr.length - 1)];

function choiceExcluding(arr, excludeVal, tries = 6) {
  let v = choice(arr);
  let n = 0;
  while (v === excludeVal && n < tries && arr.length > 1) {
    v = choice(arr);
    n++;
  }
  return v;
}

function hexToRgb(hex) {
  const m = hex.replace("#", "");
  const bigint = parseInt(m.length === 3 ? m.split("").map(c => c + c).join("") : m, 16);
  return { r: (bigint >> 16) & 255, g: (bigint >> 8) & 255, b: bigint & 255 };
}
function relLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const a = [r, g, b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
}
function contrastOk(hex1, hex2) {
  const L1 = relLuminance(hex1) + 0.05;
  const L2 = relLuminance(hex2) + 0.05;
  const ratio = L1 > L2 ? L1 / L2 : L2 / L1;
  return ratio >= 2.6;
}
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = x => Math.round(255 * x).toString(16).padStart(2, "0");
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}
function hexToHsl(hex) {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  let h, s, l = (max + min) / 2;
  if (max === min) { h = s = 0; }
  else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn: h = (gn - bn) / d + (gn < bn ? 6 : 0); break;
      case gn: h = (bn - rn) / d + 2; break;
      default: h = (rn - gn) / d + 4;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function escapeXml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function buildPaletteBank(randomPalette, accentColor) {
  if (!randomPalette) {
    const base = hexToHsl(accentColor);
    const bank = [];
    for (let i = 0; i < 10; i++) {
      const h = (base.h + rand(-35, 35) + 360) % 360;
      const s = Math.min(95, Math.max(35, base.s + rand(-15, 15)));
      const l = Math.min(88, Math.max(18, base.l + rand(-28, 28)));
      const bg = hslToHex(h, s, l);
      const ink = relLuminance(bg) > 0.45 ? "#201a17" : "#f7efe3";
      bank.push({ bg, ink });
    }
    return bank;
  }
  return CUTOUT_PALETTES;
}

function superRadius(ang, w, h, n) {
  const c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang));
  const rx = w / 2, ry = h / 2;
  const denom = Math.pow(c / rx, n) + Math.pow(s / ry, n);
  return Math.pow(denom, -1 / n);
}

function shapePoints(shape, w, h) {
  const pts = [];
  if (shape === "rounded" || shape === "tape") {
    const rx = Math.min(w, h) * 0.16, ry = Math.min(w, h) * 0.16;
    pts.push([-w / 2 + rx, -h / 2], [w / 2 - rx, -h / 2], [w / 2, -h / 2 + ry],
      [w / 2, h / 2 - ry], [w / 2 - rx, h / 2], [-w / 2 + rx, h / 2],
      [-w / 2, h / 2 - ry], [-w / 2, -h / 2 + ry]);
  } else if (shape === "hex") {
    for (let i = 0; i < 6; i++) {
      const ang = Math.PI / 6 + i * Math.PI / 3;
      const r = superRadius(ang, w, h, 2.2);
      pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    }
  } else if (shape === "circleish") {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const r = superRadius(ang, w, h, 2) * rand(0.9, 1.05);
      pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    }
  } else {
    const n = randInt(16, 22);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const r = superRadius(ang, w, h, 4) * rand(0.8, 1.1);
      pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    }
  }
  return pts;
}

function buildNoiseDots(w, h, count) {
  const dots = [];
  for (let i = 0; i < count; i++) {
    dots.push({
      x: rand(-w / 2, w / 2) * 0.75,
      y: rand(-h / 2, h / 2) * 0.75,
      r: rand(0.8, 2.6),
      a: rand(0.06, 0.22),
      dark: Math.random() < 0.5,
    });
  }
  return dots;
}

function wrapIntoRows(text) {
  const explicit = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length);
  if (explicit.length > 1) {
    return explicit.map(line => line.split(/\s+/).filter(Boolean));
  }
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [words];

  const targetRows = Math.min(words.length, Math.max(2, Math.round(Math.sqrt(words.length * 1.3))));
  const rows = Array.from({ length: targetRows }, () => ({ words: [], len: 0 }));
  const sorted = [...words].sort((a, b) => b.length - a.length);
  for (const w of sorted) {
    rows.sort((a, b) => a.len - b.len);
    rows[0].words.push(w);
    rows[0].len += w.length + 1;
  }
  return rows.map(r => {
    const orig = words.filter(w => r.words.includes(w));
    return orig.length ? orig : r.words;
  });
}

function buildLayout(text, canvasW, canvasH, randomPalette, accentColor) {
  const rows = wrapIntoRows(text);
  const paletteBank = buildPaletteBank(randomPalette, accentColor);
  const patches = [];

  let maxRowLetters = 1;
  rows.forEach(row => {
    const letters = row.join(" ").replace(/\s/g, "").length + (row.length - 1) * 0.6;
    maxRowLetters = Math.max(maxRowLetters, letters);
  });

  let baseSize = Math.min(canvasW / (maxRowLetters * 1.05), canvasH / (rows.length * 1.25));
  baseSize = Math.max(28, Math.min(baseSize, Math.min(canvasW, canvasH) * 0.9));

  let prevFont = null, prevShape = null, prevBg = null;

  rows.forEach((row, rowIdx) => {
    const rowY = rowIdx * baseSize * 1.08 + rand(-baseSize * 0.06, baseSize * 0.06);
    let cursor = 0;
    const rowPatches = [];

    row.forEach((word, wIdx) => {
      for (const ch of word) {
        const w = baseSize * rand(0.86, 1.28);
        const h = baseSize * rand(0.9, 1.22);
        const cx = cursor + w * rand(0.42, 0.5);
        cursor += w * rand(0.68, 0.82);

        const font = choiceExcluding(CUTOUT_FONTS, prevFont);
        const shape = choiceExcluding(CUTOUT_SHAPES, prevShape);
        let pal = choiceExcluding(paletteBank, prevBg);
        if (!contrastOk(pal.bg, pal.ink)) {
          pal = { ...pal, ink: relLuminance(pal.bg) > 0.5 ? "#1a1512" : "#f7efe3" };
        }
        prevFont = font; prevShape = shape; prevBg = pal.bg;

        const rotation = Math.random() < 0.18 ? rand(-26, 26) : rand(-13, 13);
        const fontSize = Math.min(w, h) * rand(0.62, 0.8);

        rowPatches.push({
          char: ch,
          cx, cy: rowY,
          w, h,
          rotation,
          font,
          shape,
          bg: pal.bg,
          ink: pal.ink,
          fontSize,
          points: shapePoints(shape, w, h),
          dots: buildNoiseDots(w, h, randInt(3, 7)),
        });
      }
      if (wIdx < row.length - 1) cursor += baseSize * 0.55;
    });

    const rowWidth = cursor;
    rowPatches.forEach(p => { p.cx -= rowWidth / 2; });
    patches.push(...rowPatches);
  });

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  patches.forEach(p => {
    const rad = (p.rotation * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    p.points.forEach(([px, py]) => {
      const wx = p.cx + (px * cos - py * sin);
      const wy = p.cy + (px * sin + py * cos);
      minX = Math.min(minX, wx); maxX = Math.max(maxX, wx);
      minY = Math.min(minY, wy); maxY = Math.max(maxY, wy);
    });
  });

  const bboxW = Math.max(1, maxX - minX);
  const bboxH = Math.max(1, maxY - minY);
  const bboxCenterX = (minX + maxX) / 2;
  const bboxCenterY = (minY + maxY) / 2;

  const marginRatio = 0.07;
  const availW = canvasW * (1 - 2 * marginRatio);
  const availH = canvasH * (1 - 2 * marginRatio);
  const fitScale = Math.min(availW / bboxW, availH / bboxH);

  return {
    patches,
    fitScale,
    bboxCenterX,
    bboxCenterY,
    canvasW,
    canvasH,
  };
}

function drawDesign(context, design, bgFill) {
  const { patches, fitScale, bboxCenterX, bboxCenterY, canvasW, canvasH } = design;

  context.clearRect(0, 0, canvasW, canvasH);
  if (bgFill) {
    context.fillStyle = bgFill;
    context.fillRect(0, 0, canvasW, canvasH);
  }

  context.save();
  context.translate(canvasW / 2, canvasH / 2);
  context.scale(fitScale, fitScale);
  context.translate(-bboxCenterX, -bboxCenterY);

  patches.forEach(p => {
    context.save();
    context.translate(p.cx, p.cy);
    context.rotate((p.rotation * Math.PI) / 180);

    context.beginPath();
    p.points.forEach(([x, y], i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
    context.closePath();
    context.fillStyle = p.bg;
    context.shadowColor = "rgba(0,0,0,0.35)";
    context.shadowBlur = p.w * 0.05;
    context.shadowOffsetY = p.h * 0.03;
    context.fill();
    context.shadowColor = "transparent";
    context.shadowBlur = 0;
    context.shadowOffsetY = 0;

    p.dots.forEach(d => {
      context.beginPath();
      context.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      context.fillStyle = d.dark ? `rgba(0,0,0,${d.a})` : `rgba(255,255,255,${d.a})`;
      context.fill();
    });

    context.font = `900 ${p.fontSize}px ${p.font}`;
    context.fillStyle = p.ink;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(p.char, 0, p.h * 0.02);

    context.restore();
  });

  context.restore();
}

function buildSvg(design, bgFill) {
  const { patches, fitScale, bboxCenterX, bboxCenterY, canvasW, canvasH } = design;

  let body = "";
  if (bgFill) {
    body += `<rect x="0" y="0" width="${canvasW}" height="${canvasH}" fill="${bgFill}"/>\n`;
  }

  body += `<g transform="translate(${canvasW / 2} ${canvasH / 2}) scale(${fitScale}) translate(${-bboxCenterX} ${-bboxCenterY})">\n`;

  patches.forEach(p => {
    const ptsStr = p.points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
    body += `<g transform="translate(${p.cx.toFixed(2)} ${p.cy.toFixed(2)}) rotate(${p.rotation.toFixed(2)})">\n`;
    body += `<polygon points="${ptsStr}" fill="${p.bg}"/>\n`;
    p.dots.forEach(d => {
      const col = d.dark ? "#000000" : "#ffffff";
      body += `<circle cx="${d.x.toFixed(2)}" cy="${d.y.toFixed(2)}" r="${d.r.toFixed(2)}" fill="${col}" fill-opacity="${d.a.toFixed(2)}"/>\n`;
    });
    body += `<text x="0" y="${(p.h * 0.02).toFixed(2)}" font-family="${escapeXml(p.font)}" font-weight="900" font-size="${p.fontSize.toFixed(2)}" fill="${p.ink}" text-anchor="middle" dominant-baseline="middle">${escapeXml(p.char)}</text>\n`;
    body += `</g>\n`;
  });

  body += `</g>\n`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">\n` +
    `<title>Cutout Letter</title>\n` +
    body +
    `</svg>\n`;
}

export default function CutoutLetter() {
  const lastRef = useRef(null);

  const [text, setText] = useState('CUTOUT LETTER');
  const [randomSize, setRandomSize] = useState(false);
  const [width, setWidth] = useState('1080');
  const [height, setHeight] = useState('1080');
  const [minSize, setMinSize] = useState('500');
  const [maxSize, setMaxSize] = useState('1600');
  const [bgColor, setBgColor] = useState('#141414');
  const [randomBg, setRandomBg] = useState(true);
  const [transparent, setTransparent] = useState(true);
  const [accentColor, setAccentColor] = useState('#e8368f');
  const [randomPalette, setRandomPalette] = useState(true);

  const g = useStockGenerator({
    fileBase: () => `cutout_${Date.now()}`,
    format: 'random',
    intervalMs: 2500,
    buildSvg: () => {
      const last = lastRef.current;
      if (!last) return '';
      const bgFill = transparent ? null : last.bg;
      return buildSvg(last.design, bgFill);
    },
    draw: useCallback((canvas) => {
      if (!canvas) return;
      const txt = (text.trim() || 'CUTOUT LETTER');
      let w, h;
      if (randomSize) {
        const mn = Math.max(200, parseInt(minSize, 10) || 500);
        const mx = Math.max(mn, parseInt(maxSize, 10) || 1600);
        w = randInt(mn, mx);
        h = randInt(mn, mx);
        setWidth(String(w));
        setHeight(String(h));
      } else {
        w = Math.max(200, parseInt(width, 10) || 1080);
        h = Math.max(200, parseInt(height, 10) || 1080);
      }
      const bg = randomBg ? choice(CUTOUT_BG_COLORS) : bgColor;
      canvas.width = w;
      canvas.height = h;
      const design = buildLayout(txt, w, h, randomPalette, accentColor);
      const bgFill = transparent ? null : bg;
      drawDesign(canvas.getContext('2d'), design, bgFill);
      lastRef.current = { design, bg, text: txt };
      if (randomBg) setBgColor(bg);
    }, [text, randomSize, width, height, minSize, maxSize, bgColor, randomBg, transparent, accentColor, randomPalette]),
  });

  return (
    <ToolPanel
      engine={g}
      icon={Scissors}
      title="Cutout Letter Generator"
      subtitle="Scrapbook paper-collage letters with torn, jagged and hex cutouts"
      accent="from-pink-500 to-rose-500"
    >
      <Section icon={Type} title="Text">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Type your words" className="w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-violet-400 disabled:opacity-40 disabled:cursor-not-allowed resize-y" />
      </Section>

      <Section icon={Ruler} title="Size">
        <Toggle checked={randomSize} onChange={setRandomSize} label="Random size" />
        <NumberField label="Width (px)" value={width} onChange={setWidth} min={200} max={4000} disabled={randomSize} />
        <NumberField label="Height (px)" value={height} onChange={setHeight} min={200} max={4000} disabled={randomSize} />
        <NumberField label="Min size" value={minSize} onChange={setMinSize} min={200} max={4000} disabled={!randomSize} />
        <NumberField label="Max size" value={maxSize} onChange={setMaxSize} min={200} max={4000} disabled={!randomSize} />
      </Section>

      <Section icon={Palette} title="Colors">
        <Toggle checked={randomBg} onChange={setRandomBg} label="Random background" />
        <ColorField label="Background" value={bgColor} onChange={setBgColor} disabled={randomBg} />
        <Toggle checked={transparent} onChange={setTransparent} label="Transparent (PNG only)" />
        <Toggle checked={randomPalette} onChange={setRandomPalette} label="Random palette" />
        <ColorField label="Accent color" value={accentColor} onChange={setAccentColor} disabled={randomPalette} />
      </Section>

      <Section icon={Download} title="Output">
        <SelectField label="Format" value={g.format} onChange={g.setFormat} options={['random', 'png', 'jpg', 'svg', 'eps', 'ai']} />
      </Section>
    </ToolPanel>
  );
}
