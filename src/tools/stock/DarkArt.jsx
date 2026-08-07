/* eslint-disable */

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Sparkles, Download, Palette, Ruler, Image as ImageIcon, RefreshCw, ArrowLeftRight, Play, Square } from 'lucide-react';
import ToolPanel from './ToolPanel';
import { downloadCanvas } from './utils';

class DarkArtGenerator {
  constructor() {
    this.generationCount = 0;
    this.lastSeed = null;
    this.usedSeeds = new Set();
  }

  getUniqueSeed() {
    let seed;
    do {
      seed = Date.now() + Math.random() * 1e12 + Math.random() * 1e8;
    } while (this.usedSeeds.has(Math.floor(seed)));
    this.usedSeeds.add(Math.floor(seed));
    if (this.usedSeeds.size > 1000) {
      const first = this.usedSeeds.values().next().value;
      this.usedSeeds.delete(first);
    }
    this.lastSeed = seed;
    return seed;
  }

  seededRandom(seed, index = 0) {
    const x = Math.sin(seed * 9301 + index * 49297 + 233) * 10000;
    return x - Math.floor(x);
  }

  rnd(seed, index, min, max) {
    return min + this.seededRandom(seed, index) * (max - min);
  }

  pick(seed, index, arr) {
    return arr[Math.floor(this.seededRandom(seed, index) * arr.length)];
  }

  async generate(canvas, options) {
    const seed = this.getUniqueSeed();
    const { width, height, style, colors, bgColor } = options;
    const ctx = canvas.getContext('2d');

    canvas.width = width;
    canvas.height = height;

    const styles = ['smoke', 'neon', 'spotlight', 'galaxy', 'lava', 'circuit', 'aurora', 'geometric', 'plasma', 'mixed'];
    const actualStyle = style === 'random' ? this.pick(seed, 0, styles) : style;

    const c1 = colors.color1 || '#0066ff';
    const c2 = colors.color2 || '#00ffff';
    const c3 = colors.color3 || '#ff0066';
    const bg = bgColor || '#000000';

    switch (actualStyle) {
      case 'smoke': await this.drawSmoke(ctx, seed, width, height, c1, c2, c3, bg); break;
      case 'neon': await this.drawNeonLED(ctx, seed, width, height, c1, c2, c3, bg); break;
      case 'spotlight': await this.drawSpotlight(ctx, seed, width, height, c1, c2, c3, bg); break;
      case 'galaxy': await this.drawGalaxy(ctx, seed, width, height, c1, c2, c3, bg); break;
      case 'lava': await this.drawLava(ctx, seed, width, height, c1, c2, c3, bg); break;
      case 'circuit': await this.drawCircuit(ctx, seed, width, height, c1, c2, c3, bg); break;
      case 'aurora': await this.drawAurora(ctx, seed, width, height, c1, c2, c3, bg); break;
      case 'geometric': await this.drawGeometric(ctx, seed, width, height, c1, c2, c3, bg); break;
      case 'plasma': await this.drawPlasma(ctx, seed, width, height, c1, c2, c3, bg); break;
      case 'mixed': await this.drawMixed(ctx, seed, width, height, c1, c2, c3, bg); break;
      default: await this.drawSmoke(ctx, seed, width, height, c1, c2, c3, bg);
    }

    this.generationCount++;
    return { seed, style: actualStyle };
  }

  async drawSmoke(ctx, seed, w, h, c1, c2, c3, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const floorY = h * this.rnd(seed, 10, 0.55, 0.75);
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
    floorGrad.addColorStop(0, 'rgba(40,40,60,0.9)');
    floorGrad.addColorStop(0.3, 'rgba(20,20,35,0.8)');
    floorGrad.addColorStop(1, 'rgba(5,5,10,1)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, w, h - floorY);

    const refGrad = ctx.createLinearGradient(w * 0.1, floorY, w * 0.9, floorY);
    refGrad.addColorStop(0, 'transparent');
    refGrad.addColorStop(0.3, this.hexToRgba(c1, 0.3));
    refGrad.addColorStop(0.5, this.hexToRgba(c2, 0.5));
    refGrad.addColorStop(0.7, this.hexToRgba(c1, 0.3));
    refGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = refGrad;
    ctx.fillRect(0, floorY - 2, w, 4);

    const smokeCount = Math.floor(this.rnd(seed, 20, 8, 18));
    for (let i = 0; i < smokeCount; i++) {
      const sx = this.rnd(seed, 30 + i * 7, -w * 0.2, w * 1.2);
      const sy = this.rnd(seed, 31 + i * 7, floorY * 0.2, floorY * 0.95);
      const sr = this.rnd(seed, 32 + i * 7, w * 0.08, w * 0.35);
      const alpha = this.rnd(seed, 33 + i * 7, 0.05, 0.25);
      const hue = this.rnd(seed, 34 + i * 7, 0, 1);

      const smokeColor = hue < 0.4 ? c1 : hue < 0.7 ? c2 : c3;
      const smokeGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      smokeGrad.addColorStop(0, this.hexToRgba(smokeColor, alpha));
      smokeGrad.addColorStop(0.4, this.hexToRgba(smokeColor, alpha * 0.5));
      smokeGrad.addColorStop(0.8, this.hexToRgba('#ffffff', alpha * 0.15));
      smokeGrad.addColorStop(1, 'transparent');

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, this.rnd(seed, 35 + i * 7, 0.3, 0.7));
      ctx.translate(-sx, -sy);
      ctx.fillStyle = smokeGrad;
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr, sr, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const mistY = floorY * this.rnd(seed, 50, 0.85, 1.0);
    const mistGrad = ctx.createLinearGradient(0, mistY - h * 0.15, 0, mistY + h * 0.1);
    mistGrad.addColorStop(0, 'transparent');
    mistGrad.addColorStop(0.5, `rgba(200,210,255,${this.rnd(seed, 51, 0.06, 0.18)})`);
    mistGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 5; i++) {
      const bx = this.rnd(seed, 60 + i, w * 0.1, w * 0.9);
      const by = this.rnd(seed, 61 + i, floorY * 0.1, floorY * 0.6);
      const br = this.rnd(seed, 62 + i, w * 0.05, w * 0.15);
      const bg2 = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      bg2.addColorStop(0, `rgba(255,255,255,${this.rnd(seed, 63 + i, 0.1, 0.3)})`);
      bg2.addColorStop(1, 'transparent');
      ctx.fillStyle = bg2;
      ctx.fillRect(0, 0, w, h);
    }
  }

  async drawNeonLED(ctx, seed, w, h, c1, c2, c3, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, this.hexToRgba(c1, 0.2));
    bgGrad.addColorStop(0.5, this.hexToRgba(c2, 0.1));
    bgGrad.addColorStop(1, 'rgba(0,0,5,0.95)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const dotSpacingX = this.rnd(seed, 100, w * 0.025, w * 0.05);
    const dotSpacingY = this.rnd(seed, 101, h * 0.025, h * 0.055);
    const dotRadius = this.rnd(seed, 102, dotSpacingX * 0.15, dotSpacingX * 0.3);

    const cols = Math.ceil(w / dotSpacingX) + 2;
    const rows = Math.ceil(h * 0.85 / dotSpacingY) + 2;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * dotSpacingX + (r % 2) * dotSpacingX * 0.5;
        const y = r * dotSpacingY;
        const distFromCenter = Math.sqrt(Math.pow(x - w / 2, 2) + Math.pow(y - h * 0.4, 2));
        const maxDist = Math.sqrt(Math.pow(w / 2, 2) + Math.pow(h * 0.5, 2));
        const brightness = Math.pow(1 - distFromCenter / maxDist, 1.5) * this.rnd(seed, 200 + r * 100 + c, 0.3, 1.2);
        if (brightness <= 0) continue;

        const alpha = Math.min(1, brightness * 0.9);
        const colorChoice = this.seededRandom(seed, 300 + r * 50 + c);
        let dotColor;
        if (colorChoice < 0.5) dotColor = c1;
        else if (colorChoice < 0.8) dotColor = c2;
        else dotColor = c3;

        const glowGrad = ctx.createRadialGradient(x, y, 0, x, y, dotRadius * 4);
        glowGrad.addColorStop(0, this.hexToRgba(dotColor, alpha * 0.6));
        glowGrad.addColorStop(0.4, this.hexToRgba(dotColor, alpha * 0.15));
        glowGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(x, y, dotRadius * 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this.hexToRgba('#ffffff', alpha * 0.9);
        ctx.beginPath();
        ctx.arc(x, y, dotRadius * brightness, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this.hexToRgba(dotColor, alpha * 0.7);
        ctx.beginPath();
        ctx.arc(x, y, dotRadius * brightness * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const floorY = h * this.rnd(seed, 110, 0.72, 0.85);
    ctx.strokeStyle = this.hexToRgba(c2, 0.3);
    ctx.lineWidth = w * 0.001;

    const vp = { x: w / 2 + this.rnd(seed, 120, -w * 0.2, w * 0.2), y: floorY };
    const lineCount = 15;
    for (let i = 0; i <= lineCount; i++) {
      const startX = (i / lineCount) * w;
      ctx.beginPath();
      ctx.moveTo(vp.x, vp.y);
      ctx.lineTo(startX, h);
      ctx.globalAlpha = 0.3;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const beamGrad = ctx.createLinearGradient(w * 0.2, floorY, w * 0.8, floorY);
    beamGrad.addColorStop(0, 'transparent');
    beamGrad.addColorStop(0.4, this.hexToRgba(c2, 0.8));
    beamGrad.addColorStop(0.5, this.hexToRgba('#ffffff', 0.9));
    beamGrad.addColorStop(0.6, this.hexToRgba(c2, 0.8));
    beamGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(0, floorY - 2, w, 4);
  }

  async drawSpotlight(ctx, seed, w, h, c1, c2, c3, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const darkGrad = ctx.createRadialGradient(w / 2, h * 0.3, 0, w / 2, h * 0.3, w * 0.8);
    darkGrad.addColorStop(0, 'rgba(10,10,25,0.8)');
    darkGrad.addColorStop(1, 'rgba(0,0,5,1)');
    ctx.fillStyle = darkGrad;
    ctx.fillRect(0, 0, w, h);

    const numLights = Math.floor(this.rnd(seed, 1, 1, 4));

    for (let li = 0; li < numLights; li++) {
      const lightX = this.rnd(seed, 10 + li * 20, w * 0.05, w * 0.95);
      const lightY = this.rnd(seed, 11 + li * 20, -h * 0.1, h * 0.1);
      const coneAngle = this.rnd(seed, 12 + li * 20, 0.2, 0.5);
      const lightColor = li === 0 ? c1 : li === 1 ? c2 : c3;

      const targetX = lightX + this.rnd(seed, 13 + li * 20, -w * 0.3, w * 0.3);
      const targetY = h * this.rnd(seed, 14 + li * 20, 0.6, 0.9);

      const angle = Math.atan2(targetY - lightY, targetX - lightX);
      const coneLength = Math.sqrt(Math.pow(targetX - lightX, 2) + Math.pow(targetY - lightY, 2));

      const numRays = 60;
      for (let ray = 0; ray < numRays; ray++) {
        const rayAngle = angle - coneAngle / 2 + (ray / numRays) * coneAngle;
        const rayAlpha = (1 - Math.abs(ray / numRays - 0.5) * 2) * this.rnd(seed, 15 + li * 20 + ray, 0.02, 0.08);

        ctx.save();
        const x2 = lightX + Math.cos(rayAngle) * coneLength * 1.2;
        const y2 = lightY + Math.sin(rayAngle) * coneLength * 1.2;

        const rayGrad = ctx.createLinearGradient(lightX, lightY, x2, y2);
        rayGrad.addColorStop(0, this.hexToRgba(lightColor, rayAlpha * 3));
        rayGrad.addColorStop(0.3, this.hexToRgba(lightColor, rayAlpha));
        rayGrad.addColorStop(1, 'transparent');

        ctx.strokeStyle = rayGrad;
        ctx.lineWidth = coneLength * 0.025;
        ctx.beginPath();
        ctx.moveTo(lightX, lightY);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
      }

      const beamGrad = ctx.createLinearGradient(lightX, lightY, targetX, targetY);
      beamGrad.addColorStop(0, this.hexToRgba('#ffffff', 0.4));
      beamGrad.addColorStop(0.2, this.hexToRgba(lightColor, 0.25));
      beamGrad.addColorStop(0.7, this.hexToRgba(lightColor, 0.1));
      beamGrad.addColorStop(1, 'transparent');

      ctx.save();
      const halfW = Math.tan(coneAngle / 2) * coneLength;
      ctx.translate(lightX, lightY);
      ctx.rotate(angle);

      const coneShape = ctx.createLinearGradient(0, 0, coneLength, 0);
      coneShape.addColorStop(0, this.hexToRgba('#ffffff', 0.2));
      coneShape.addColorStop(0.5, this.hexToRgba(lightColor, 0.12));
      coneShape.addColorStop(1, 'transparent');

      ctx.fillStyle = coneShape;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(coneLength, -halfW);
      ctx.lineTo(coneLength, halfW);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const floorY = h * this.rnd(seed, 30, 0.65, 0.78);
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
    floorGrad.addColorStop(0, 'rgba(20,25,40,0.95)');
    floorGrad.addColorStop(0.5, 'rgba(10,12,20,0.9)');
    floorGrad.addColorStop(1, 'rgba(2,3,8,1)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, w, h - floorY);

    for (let li = 0; li < numLights; li++) {
      const lightX = this.rnd(seed, 10 + li * 20, w * 0.05, w * 0.95);
      const lightColor = li === 0 ? c1 : li === 1 ? c2 : c3;
      const refGrad = ctx.createRadialGradient(lightX, floorY, 0, lightX, floorY, w * 0.3);
      refGrad.addColorStop(0, this.hexToRgba(lightColor, 0.3));
      refGrad.addColorStop(0.3, this.hexToRgba(lightColor, 0.1));
      refGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = refGrad;
      ctx.fillRect(0, floorY, w, h - floorY);

      const stripeCount = 8;
      for (let s = 0; s < stripeCount; s++) {
        const sy = floorY + s * (h - floorY) / stripeCount;
        const sw = w * (1 - s / stripeCount) * 0.6;
        const sg = ctx.createLinearGradient(lightX - sw / 2, sy, lightX + sw / 2, sy);
        sg.addColorStop(0, 'transparent');
        sg.addColorStop(0.5, this.hexToRgba(lightColor, 0.15 * (1 - s / stripeCount)));
        sg.addColorStop(1, 'transparent');
        ctx.fillStyle = sg;
        ctx.fillRect(lightX - sw / 2, sy, sw, 2);
      }
    }

    for (let i = 0; i < 12; i++) {
      const sx = this.rnd(seed, 40 + i * 3, w * 0.1, w * 0.9);
      const sy = this.rnd(seed, 41 + i * 3, h * 0.1, floorY);
      const sr = this.rnd(seed, 42 + i * 3, w * 0.03, w * 0.12);
      const sGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      sGrad.addColorStop(0, `rgba(100,120,160,${this.rnd(seed, 43 + i * 3, 0.02, 0.08)})`);
      sGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = sGrad;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  async drawGalaxy(ctx, seed, w, h, c1, c2, c3, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const spaceGrad = ctx.createRadialGradient(w * 0.5, h * 0.4, 0, w * 0.5, h * 0.4, w * 0.7);
    spaceGrad.addColorStop(0, this.hexToRgba(c1, 0.15));
    spaceGrad.addColorStop(0.4, this.hexToRgba(c2, 0.08));
    spaceGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spaceGrad;
    ctx.fillRect(0, 0, w, h);

    const starCount = Math.floor(this.rnd(seed, 1, 500, 1500));
    for (let i = 0; i < starCount; i++) {
      const sx = this.rnd(seed, 10 + i * 3, 0, w);
      const sy = this.rnd(seed, 11 + i * 3, 0, h);
      const sr = this.rnd(seed, 12 + i * 3, 0.5, 3);
      const alpha = this.rnd(seed, 13 + i * 3, 0.3, 1);

      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();

      if (alpha > 0.7 && sr > 1.5) {
        ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.4})`;
        ctx.lineWidth = 0.5;
        const len = sr * 4;
        ctx.beginPath();
        ctx.moveTo(sx - len, sy);
        ctx.lineTo(sx + len, sy);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sx, sy - len);
        ctx.lineTo(sx, sy + len);
        ctx.stroke();
      }
    }

    for (let n = 0; n < 6; n++) {
      const nx = this.rnd(seed, 100 + n * 10, 0, w);
      const ny = this.rnd(seed, 101 + n * 10, 0, h);
      const nr = this.rnd(seed, 102 + n * 10, w * 0.1, w * 0.4);
      const nc = n % 3 === 0 ? c1 : n % 3 === 1 ? c2 : c3;
      const nGrad = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
      nGrad.addColorStop(0, this.hexToRgba(nc, this.rnd(seed, 103 + n * 10, 0.15, 0.35)));
      nGrad.addColorStop(0.5, this.hexToRgba(nc, this.rnd(seed, 104 + n * 10, 0.05, 0.15)));
      nGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = nGrad;
      ctx.save();
      ctx.scale(1, this.rnd(seed, 105 + n * 10, 0.4, 0.9));
      ctx.fillRect(0, 0, w, h * 2);
      ctx.restore();
    }

    const coreX = w * this.rnd(seed, 200, 0.3, 0.7);
    const coreY = h * this.rnd(seed, 201, 0.3, 0.7);
    const coreGrad = ctx.createRadialGradient(coreX, coreY, 0, coreX, coreY, w * 0.3);
    coreGrad.addColorStop(0, `rgba(255,255,240,0.8)`);
    coreGrad.addColorStop(0.05, this.hexToRgba(c2, 0.7));
    coreGrad.addColorStop(0.15, this.hexToRgba(c1, 0.4));
    coreGrad.addColorStop(0.4, this.hexToRgba(c1, 0.1));
    coreGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(0, 0, w, h);
  }

  async drawLava(ctx, seed, w, h, c1, c2, c3, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const warmC1 = '#ff3300';
    const warmC2 = '#ff8800';
    const warmC3 = '#ffcc00';

    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, 'rgba(5,0,0,1)');
    bgGrad.addColorStop(0.7, 'rgba(20,5,0,1)');
    bgGrad.addColorStop(1, 'rgba(40,10,0,1)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const blobCount = Math.floor(this.rnd(seed, 1, 15, 30));
    for (let i = 0; i < blobCount; i++) {
      const bx = this.rnd(seed, 10 + i * 5, 0, w);
      const by = this.rnd(seed, 11 + i * 5, 0, h);
      const br = this.rnd(seed, 12 + i * 5, w * 0.03, w * 0.25);
      const bc = this.pick(seed, 13 + i * 5, [warmC1, warmC2, warmC3]);
      const ba = this.rnd(seed, 14 + i * 5, 0.1, 0.5);

      const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      bGrad.addColorStop(0, this.hexToRgba('#ffffff', ba * 0.5));
      bGrad.addColorStop(0.2, this.hexToRgba(bc, ba));
      bGrad.addColorStop(0.7, this.hexToRgba(bc, ba * 0.3));
      bGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.ellipse(bx, by, br, br * this.rnd(seed, 15 + i * 5, 0.3, 0.8), this.rnd(seed, 16 + i * 5, 0, Math.PI), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = `rgba(255,100,0,0.5)`;
    ctx.lineWidth = w * 0.003;
    const crackCount = Math.floor(this.rnd(seed, 50, 5, 12));
    for (let i = 0; i < crackCount; i++) {
      const startX = this.rnd(seed, 60 + i * 10, 0, w);
      const startY = this.rnd(seed, 61 + i * 10, h * 0.5, h);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      let cx = startX, cy = startY;
      const steps = Math.floor(this.rnd(seed, 62 + i * 10, 5, 15));
      for (let s = 0; s < steps; s++) {
        cx += this.rnd(seed, 63 + i * 10 + s, -w * 0.1, w * 0.1);
        cy += this.rnd(seed, 64 + i * 10 + s, -h * 0.05, h * 0.08);
        ctx.lineTo(cx, cy);
      }
      const crackGrad = ctx.createLinearGradient(startX, startY, cx, cy);
      crackGrad.addColorStop(0, 'rgba(255,200,0,0.9)');
      crackGrad.addColorStop(0.5, 'rgba(255,80,0,0.7)');
      crackGrad.addColorStop(1, 'rgba(255,0,0,0.2)');
      ctx.strokeStyle = crackGrad;
      ctx.lineWidth = this.rnd(seed, 65 + i * 10, w * 0.001, w * 0.006);
      ctx.stroke();
    }

    const glowGrad = ctx.createRadialGradient(w / 2, h * 0.8, 0, w / 2, h * 0.8, w * 0.6);
    glowGrad.addColorStop(0, 'rgba(255,50,0,0.2)');
    glowGrad.addColorStop(0.5, 'rgba(255,20,0,0.1)');
    glowGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, w, h);
  }

  async drawCircuit(ctx, seed, w, h, c1, c2, c3, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, this.hexToRgba(c1, 0.05));
    bgGrad.addColorStop(1, this.hexToRgba(c2, 0.08));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const gridSize = this.rnd(seed, 1, w * 0.03, w * 0.08);
    const lineAlpha = this.rnd(seed, 2, 0.1, 0.25);

    ctx.strokeStyle = this.hexToRgba(c1, lineAlpha * 0.3);
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const traceCount = Math.floor(this.rnd(seed, 10, 20, 50));
    for (let t = 0; t < traceCount; t++) {
      let tx = Math.round(this.rnd(seed, 20 + t * 8, 0, w / gridSize)) * gridSize;
      let ty = Math.round(this.rnd(seed, 21 + t * 8, 0, h / gridSize)) * gridSize;
      const traceColor = this.pick(seed, 22 + t * 8, [c1, c2, c3]);
      const traceAlpha = this.rnd(seed, 23 + t * 8, 0.3, 0.9);
      const segments = Math.floor(this.rnd(seed, 24 + t * 8, 4, 20));

      const traceGrad = ctx.createLinearGradient(tx, ty, tx + gridSize * 10, ty);
      traceGrad.addColorStop(0, this.hexToRgba(traceColor, 0));
      traceGrad.addColorStop(0.3, this.hexToRgba(traceColor, traceAlpha));
      traceGrad.addColorStop(0.7, this.hexToRgba(traceColor, traceAlpha));
      traceGrad.addColorStop(1, this.hexToRgba(traceColor, 0));

      ctx.strokeStyle = this.hexToRgba(traceColor, traceAlpha);
      ctx.lineWidth = this.rnd(seed, 25 + t * 8, 1, 3);
      ctx.shadowBlur = 10;
      ctx.shadowColor = traceColor;

      ctx.beginPath();
      ctx.moveTo(tx, ty);
      for (let s = 0; s < segments; s++) {
        const dir = Math.floor(this.seededRandom(seed, 30 + t * 100 + s) * 4);
        const steps = Math.floor(this.rnd(seed, 31 + t * 100 + s, 1, 5));
        const dx = [gridSize, 0, -gridSize, 0][dir];
        const dy = [0, gridSize, 0, -gridSize][dir];
        tx += dx * steps;
        ty += dy * steps;
        tx = Math.max(0, Math.min(w, tx));
        ty = Math.max(0, Math.min(h, ty));
        ctx.lineTo(tx, ty);
      }
      ctx.stroke();

      ctx.fillStyle = this.hexToRgba(traceColor, traceAlpha);
      ctx.shadowBlur = 15;
      ctx.beginPath();
      ctx.arc(tx, ty, gridSize * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.shadowBlur = 0;

    const nodeCount = Math.floor(this.rnd(seed, 50, 10, 30));
    for (let n = 0; n < nodeCount; n++) {
      const nx = this.rnd(seed, 60 + n * 5, 0, w);
      const ny = this.rnd(seed, 61 + n * 5, 0, h);
      const nr = this.rnd(seed, 62 + n * 5, gridSize * 0.1, gridSize * 0.3);
      const nc = this.pick(seed, 63 + n * 5, [c1, c2, c3]);
      const nGrad = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr * 5);
      nGrad.addColorStop(0, this.hexToRgba('#ffffff', 0.9));
      nGrad.addColorStop(0.3, this.hexToRgba(nc, 0.8));
      nGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = nGrad;
      ctx.beginPath();
      ctx.arc(nx, ny, nr * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  async drawAurora(ctx, seed, w, h, c1, c2, c3, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, 'rgba(0,2,10,1)');
    skyGrad.addColorStop(0.6, 'rgba(0,5,15,1)');
    skyGrad.addColorStop(1, 'rgba(5,15,10,1)');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 300; i++) {
      const sx = this.rnd(seed, 10 + i * 4, 0, w);
      const sy = this.rnd(seed, 11 + i * 4, 0, h * 0.9);
      const sa = this.rnd(seed, 12 + i * 4, 0.2, 0.8);
      ctx.fillStyle = `rgba(255,255,255,${sa})`;
      ctx.beginPath();
      ctx.arc(sx, sy, this.rnd(seed, 13 + i * 4, 0.3, 1.5), 0, Math.PI * 2);
      ctx.fill();
    }

    const curtainCount = Math.floor(this.rnd(seed, 100, 3, 7));
    const auroraColors = [c1, c2, c3, '#00ff88', '#ff00aa', '#88ffff'];

    for (let ci = 0; ci < curtainCount; ci++) {
      const ac = this.pick(seed, 110 + ci, auroraColors);
      const startY = this.rnd(seed, 120 + ci * 5, h * 0.05, h * 0.45);
      const endY = startY + this.rnd(seed, 121 + ci * 5, h * 0.15, h * 0.5);
      const waviness = this.rnd(seed, 122 + ci * 5, 10, 40);

      ctx.save();
      ctx.globalAlpha = this.rnd(seed, 123 + ci * 5, 0.3, 0.7);

      const path = new Path2D();
      path.moveTo(0, startY);

      const segments = 50;
      for (let s = 0; s <= segments; s++) {
        const sx = (s / segments) * w;
        const sy = startY + Math.sin(s * waviness / segments + ci) * h * 0.05
          + Math.sin(s * waviness * 2 / segments + ci * 3) * h * 0.02;
        if (s === 0) path.moveTo(sx, sy);
        else path.lineTo(sx, sy);
      }

      for (let s = segments; s >= 0; s--) {
        const sx = (s / segments) * w;
        const sy = endY + Math.sin(s * waviness / segments + ci + 1) * h * 0.05;
        path.lineTo(sx, sy);
      }
      path.closePath();

      const aGrad = ctx.createLinearGradient(0, startY, 0, endY);
      aGrad.addColorStop(0, 'transparent');
      aGrad.addColorStop(0.2, this.hexToRgba(ac, 0.8));
      aGrad.addColorStop(0.5, this.hexToRgba(ac, 0.5));
      aGrad.addColorStop(0.8, this.hexToRgba(ac, 0.3));
      aGrad.addColorStop(1, 'transparent');

      ctx.fillStyle = aGrad;
      ctx.fill(path);
      ctx.restore();
    }

    const groundGrad = ctx.createLinearGradient(0, h * 0.75, 0, h);
    groundGrad.addColorStop(0, 'rgba(0,10,5,0.8)');
    groundGrad.addColorStop(1, 'rgba(0,5,3,1)');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, h * 0.75, w, h * 0.25);
  }

  async drawGeometric(ctx, seed, w, h, c1, c2, c3, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const shapeCount = Math.floor(this.rnd(seed, 1, 20, 60));
    const shapeTypes = ['triangle', 'rect', 'hexagon', 'diamond', 'circle'];

    for (let i = 0; i < shapeCount; i++) {
      const sx = this.rnd(seed, 10 + i * 10, -w * 0.1, w * 1.1);
      const sy = this.rnd(seed, 11 + i * 10, -h * 0.1, h * 1.1);
      const size = this.rnd(seed, 12 + i * 10, w * 0.02, w * 0.25);
      const angle = this.rnd(seed, 13 + i * 10, 0, Math.PI * 2);
      const shapeType = this.pick(seed, 14 + i * 10, shapeTypes);
      const shapeColor = this.pick(seed, 15 + i * 10, [c1, c2, c3]);
      const alpha = this.rnd(seed, 16 + i * 10, 0.05, 0.4);
      const filled = this.seededRandom(seed, 17 + i * 10) > 0.5;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(angle);
      ctx.globalAlpha = alpha;

      if (filled) {
        const grd = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
        grd.addColorStop(0, this.hexToRgba(shapeColor, 0.8));
        grd.addColorStop(0.5, this.hexToRgba(shapeColor, 0.4));
        grd.addColorStop(1, 'transparent');
        ctx.fillStyle = grd;
      } else {
        ctx.strokeStyle = shapeColor;
        ctx.lineWidth = this.rnd(seed, 18 + i * 10, 1, 4);
        ctx.shadowBlur = 15;
        ctx.shadowColor = shapeColor;
      }

      ctx.beginPath();
      switch (shapeType) {
        case 'triangle':
          ctx.moveTo(0, -size);
          ctx.lineTo(size * 0.866, size * 0.5);
          ctx.lineTo(-size * 0.866, size * 0.5);
          ctx.closePath();
          break;
        case 'rect':
          ctx.rect(-size, -size * 0.6, size * 2, size * 1.2);
          break;
        case 'hexagon':
          for (let v = 0; v < 6; v++) {
            const vx = size * Math.cos((v * 60 - 30) * Math.PI / 180);
            const vy = size * Math.sin((v * 60 - 30) * Math.PI / 180);
            v === 0 ? ctx.moveTo(vx, vy) : ctx.lineTo(vx, vy);
          }
          ctx.closePath();
          break;
        case 'diamond':
          ctx.moveTo(0, -size);
          ctx.lineTo(size * 0.6, 0);
          ctx.lineTo(0, size);
          ctx.lineTo(-size * 0.6, 0);
          ctx.closePath();
          break;
        case 'circle':
          ctx.arc(0, 0, size, 0, Math.PI * 2);
          break;
      }

      filled ? ctx.fill() : ctx.stroke();
      ctx.restore();
    }

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;

    const ovGrad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6);
    ovGrad.addColorStop(0, this.hexToRgba(c1, 0.1));
    ovGrad.addColorStop(0.5, this.hexToRgba(c2, 0.05));
    ovGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = ovGrad;
    ctx.fillRect(0, 0, w, h);
  }

  async drawPlasma(ctx, seed, w, h, c1, c2, c3, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const pw = Math.min(w, 400);
    const ph = Math.min(h, 225);
    const imageData = ctx.createImageData(pw, ph);
    const data = imageData.data;

    const freq1 = this.rnd(seed, 1, 1, 5);
    const freq2 = this.rnd(seed, 2, 1, 5);
    const freq3 = this.rnd(seed, 3, 1, 4);
    const freq4 = this.rnd(seed, 4, 1, 4);

    const rgb1 = this.hexToRgbArr(c1);
    const rgb2 = this.hexToRgbArr(c2);
    const rgb3 = this.hexToRgbArr(c3);

    for (let py = 0; py < ph; py++) {
      for (let px = 0; px < pw; px++) {
        const v1 = Math.sin(px * freq1 / pw * Math.PI * 4);
        const v2 = Math.sin(py * freq2 / ph * Math.PI * 4);
        const v3 = Math.sin((px * freq3 + py * freq4) / pw * Math.PI * 3);
        const v4 = Math.sin(Math.sqrt((px - pw / 2) ** 2 + (py - ph / 2) ** 2) * freq1 / pw * Math.PI * 8);
        const v = (v1 + v2 + v3 + v4) / 4;
        const t = (v + 1) / 2;

        let r, g, b;
        if (t < 0.5) {
          const tt = t * 2;
          r = rgb1[0] * (1 - tt) + rgb2[0] * tt;
          g = rgb1[1] * (1 - tt) + rgb2[1] * tt;
          b = rgb1[2] * (1 - tt) + rgb2[2] * tt;
        } else {
          const tt = (t - 0.5) * 2;
          r = rgb2[0] * (1 - tt) + rgb3[0] * tt;
          g = rgb2[1] * (1 - tt) + rgb3[1] * tt;
          b = rgb2[2] * (1 - tt) + rgb3[2] * tt;
        }

        const idx = (py * pw + px) * 4;
        data[idx] = Math.floor(r);
        data[idx + 1] = Math.floor(g);
        data[idx + 2] = Math.floor(b);
        data[idx + 3] = 255;
      }
    }

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = pw;
    tempCanvas.height = ph;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.putImageData(imageData, 0, 0);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tempCanvas, 0, 0, w, h);

    const vigGrad = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.7);
    vigGrad.addColorStop(0, 'transparent');
    vigGrad.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vigGrad;
    ctx.fillRect(0, 0, w, h);
  }

  async drawMixed(ctx, seed, w, h, c1, c2, c3, bg) {
    const base = this.pick(seed, 0, ['smoke', 'spotlight', 'neon']);
    const overlay = this.pick(seed, 1, ['geometric', 'circuit', 'galaxy']);

    if (base === 'smoke') await this.drawSmoke(ctx, seed, w, h, c1, c2, c3, bg);
    else if (base === 'spotlight') await this.drawSpotlight(ctx, seed, w, h, c1, c2, c3, bg);
    else await this.drawNeonLED(ctx, seed, w, h, c1, c2, c3, bg);

    ctx.globalAlpha = 0.4;
    const overlayCanvas = document.createElement('canvas');
    overlayCanvas.width = w;
    overlayCanvas.height = h;
    const overlayCtx = overlayCanvas.getContext('2d');
    overlayCtx.clearRect(0, 0, w, h);

    if (overlay === 'geometric') await this.drawGeometric(overlayCtx, seed + 1, w, h, c1, c2, c3, 'transparent');
    else if (overlay === 'circuit') await this.drawCircuit(overlayCtx, seed + 2, w, h, c1, c2, c3, 'rgba(0,0,0,0)');
    else await this.drawGalaxy(overlayCtx, seed + 3, w, h, c1, c2, c3, 'rgba(0,0,0,0)');

    ctx.drawImage(overlayCanvas, 0, 0);
    ctx.globalAlpha = 1;
  }

  hexToRgba(hex, alpha = 1) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  hexToRgbArr(hex) {
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16)
    ];
  }

  randomColor(seed, index) {
    const hue = Math.floor(this.seededRandom(seed, index) * 360);
    const sat = Math.floor(70 + this.seededRandom(seed, index + 1) * 30);
    const lig = Math.floor(40 + this.seededRandom(seed, index + 2) * 30);
    return this.hslToHex(hue, sat, lig);
  }

  hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => {
      const k = (n + h / 30) % 12;
      const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
      return Math.round(255 * color).toString(16).padStart(2, '0');
    };
    return `#${f(0)}${f(8)}${f(4)}`;
  }

  randomBgColor(seed) {
    const options = [
      '#000000', '#050508', '#030308', '#02020a',
      '#080010', '#001008', '#100800', '#080008',
      '#000510', '#001520', '#150010', '#100500'
    ];
    return this.pick(seed, 999, options);
  }
}

const STYLE_OPTIONS = [
  { id: 'random', label: 'Random' },
  { id: 'smoke', label: 'Smoke' },
  { id: 'neon', label: 'Neon LED' },
  { id: 'spotlight', label: 'Spotlight' },
  { id: 'galaxy', label: 'Galaxy' },
  { id: 'lava', label: 'Lava' },
  { id: 'circuit', label: 'Circuit' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'geometric', label: 'Geometric' },
  { id: 'plasma', label: 'Plasma' }
];

const PRESET_SIZES = [
  { id: 'HD', w: 1920, h: 1080 },
  { id: '4K', w: 3840, h: 2160 },
  { id: 'Square', w: 1080, h: 1080 },
  { id: 'Portrait', w: 1080, h: 1920 },
  { id: '2K', w: 2560, h: 1440 },
  { id: 'Web', w: 800, h: 600 }
];

const inputCls = 'w-full rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200 focus:outline-none focus:border-violet-400 disabled:opacity-40 disabled:cursor-not-allowed';

function Section({ icon: Icon, title, children }) {
  return (
    <div className="pb-4 border-b border-gray-100 dark:border-gray-800 last:border-0 last:pb-0">
      <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-500 uppercase tracking-[0.15em] mb-3">
        {Icon && <Icon size={11} />}
        <span>{title}</span>
      </div>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

function ColorField({ label, value, onChange }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[11px] text-gray-600 dark:text-gray-300">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-7 w-10 cursor-pointer rounded border border-gray-200 dark:border-gray-700 bg-transparent p-0.5" />
    </label>
  );
}

export default function DarkArt() {
  const canvasRef = useRef(null);
  const genRef = useRef(new DarkArtGenerator());
  const latestRef = useRef(() => {});

  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [style, setStyle] = useState('random');
  const [color1, setColor1] = useState('#0066ff');
  const [color2, setColor2] = useState('#00ffff');
  const [color3, setColor3] = useState('#ff0066');
  const [bgColor, setBgColor] = useState('#000000');
  const [format, setFormat] = useState('random');
  const [quality, setQuality] = useState('high');
  const [folder, setFolder] = useState('DarkArt_Exports');
  const [info, setInfo] = useState(null);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);

  const generate = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || busy) return;
    setBusy(true);
    try {
      const w = Math.max(100, Math.min(8000, parseInt(width, 10) || 1920));
      const h = Math.max(100, Math.min(8000, parseInt(height, 10) || 1080));
      const result = await genRef.current.generate(canvas, {
        width: w,
        height: h,
        style,
        colors: { color1, color2, color3 },
        bgColor
      });
      setInfo({ style: result.style, W: w, H: h });
      setCount(c => c + 1);
    } finally {
      setBusy(false);
    }
  }, [busy, width, height, style, color1, color2, color3, bgColor]);

  latestRef.current = generate;

  useEffect(() => {
    latestRef.current();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => latestRef.current(), 3000);
    return () => clearInterval(id);
  }, [auto]);

  const resolveFormat = useCallback(() => {
    if (format !== 'random') return format;
    const pool = ['jpg', 'png', 'svg'];
    return pool[Math.floor(Math.random() * pool.length)];
  }, [format]);

  function download() {
    const canvas = canvasRef.current;
    if (!canvas || !info) return;
    const fmt = resolveFormat();
    const q = quality === 'ultra' ? 1.0 : quality === 'high' ? 0.95 : 0.85;
    const ext = fmt === 'jpg' ? 'jpg' : fmt;
    const fname = `${folder}_${info.style}_${info.W}x${info.H}_${Date.now()}.${ext}`;
    downloadCanvas(canvas, fname, fmt, q);
  }

  function swapDims() {
    const t = width;
    setWidth(height);
    setHeight(t);
  }

  function randomizeColors() {
    const seed = Date.now();
    setColor1(genRef.current.randomColor(seed, 1));
    setColor2(genRef.current.randomColor(seed, 2));
    setColor3(genRef.current.randomColor(seed, 3));
    setBgColor(genRef.current.randomBgColor(seed));
  }

  return (
    <ToolPanel
      icon={Sparkles}
      title="Dark Art Generator"
      subtitle="Cinematic smoke, neon, galaxy and plasma backgrounds"
      accent="from-fuchsia-500 to-purple-700"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5">
        <div className="min-w-0">
          <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 mb-3">
            <canvas ref={canvasRef} style={{ width: '100%' }} className="block h-auto" />
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => latestRef.current()} disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-green-500 to-emerald-500 text-white shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity">
              <Sparkles size={14} /> {busy ? 'Working…' : 'Generate'}
            </button>
            <button onClick={() => setAuto(a => !a)} className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-colors ${auto ? 'border-red-300 dark:border-red-800 text-red-500 bg-red-50 dark:bg-red-900/10' : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
              {auto ? <Square size={13} /> : <Play size={13} />} Auto
            </button>
            <button onClick={download} disabled={!info} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity">
              <Download size={14} /> Download
            </button>
          </div>
          {info && (
            <p className="text-[10px] text-gray-500 dark:text-gray-400">
              Style: {info.style} · {info.W} × {info.H}px · {count} generated this session
            </p>
          )}
        </div>

        <aside className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-4 md:p-5 h-fit lg:sticky lg:top-[72px] space-y-4">
          <Section icon={Ruler} title="Dimensions">
            <div className="flex items-center gap-2">
              <input type="number" min={100} max={8000} value={width} onChange={(e) => setWidth(e.target.value)} className={inputCls} />
              <button onClick={swapDims} className="shrink-0 p-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors" title="Swap dimensions">
                <ArrowLeftRight size={13} />
              </button>
              <input type="number" min={100} max={8000} value={height} onChange={(e) => setHeight(e.target.value)} className={inputCls} />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {PRESET_SIZES.map((p) => (
                <button key={p.id} onClick={() => { setWidth(p.w); setHeight(p.h); }} className="px-1.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-violet-400 transition-colors">
                  {p.id}
                </button>
              ))}
            </div>
          </Section>

          <Section icon={Sparkles} title="Art Style">
            <div className="grid grid-cols-2 gap-1.5">
              {STYLE_OPTIONS.map((s) => (
                <button key={s.id} onClick={() => setStyle(s.id)} className={`px-2 py-1.5 rounded-lg text-[11px] font-bold transition-all border ${style === s.id ? 'bg-violet-500 border-violet-500 text-white' : 'bg-gray-50 dark:bg-gray-800/60 border-gray-100 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:border-violet-400'}`}>
                  {s.label}
                </button>
              ))}
            </div>
          </Section>

          <Section icon={Palette} title="Color Control">
            <div className="grid grid-cols-2 gap-2">
              <ColorField label="Primary" value={color1} onChange={setColor1} />
              <ColorField label="Secondary" value={color2} onChange={setColor2} />
              <ColorField label="Accent" value={color3} onChange={setColor3} />
              <ColorField label="Background" value={bgColor} onChange={setBgColor} />
            </div>
            <button onClick={randomizeColors} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-[11px] font-bold uppercase tracking-wider hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
              <RefreshCw size={12} /> Randomize Colors
            </button>
          </Section>

          <Section icon={ImageIcon} title="Output">
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Format</span>
              <select value={format} onChange={(e) => setFormat(e.target.value)} className={`${inputCls} w-28`}>
                <option value="random">Random</option>
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="svg">SVG</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 dark:text-gray-300">Quality</span>
              <select value={quality} onChange={(e) => setQuality(e.target.value)} className={`${inputCls} w-28`}>
                <option value="ultra">Ultra</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-[11px] text-gray-600 dark:text-gray-300 mb-1">Filename prefix</span>
              <input type="text" value={folder} onChange={(e) => setFolder(e.target.value)} className={inputCls} />
            </label>
          </Section>
        </aside>
      </div>
    </ToolPanel>
  );
}
