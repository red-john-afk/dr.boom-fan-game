/* ==========================================================================
   DOOM'S ARENA — VFX + game feel juice
   Comic words, hit-stop, directional screen shake, particles, shockwaves,
   lightning bolts, afterimages, and full-screen flashes.
   ========================================================================== */

import { drawCharacter } from './characters.js';

const TAU = Math.PI * 2;
const INK = '#090a0f';
const FONT_DISPLAY = '"Bangers", Impact, "Arial Black", sans-serif';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);

function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export class Vfx {
  constructor() {
    this.time = 0;
    this.w = 1280;
    this.h = 800;
    this.centerX = 640;
    this.centerY = 264;
    this.particles = [];
    this.words = [];
    this.rings = [];
    this.bolts = [];
    this.afterimages = [];
    this.shakes = [];
    this.hitStopMs = 0;
    this.flashState = null;
    this.uiScale = 1;
  }

  setViewport(w, h) {
    this.w = w;
    this.h = h;
    this.centerX = w * 0.5;
    this.centerY = h * 0.32;
    this.uiScale = clamp(Math.min(w, h) / 800, 0.7, 1.15);
  }

  clear() {
    this.particles.length = 0;
    this.words.length = 0;
    this.rings.length = 0;
    this.bolts.length = 0;
    this.afterimages.length = 0;
    this.shakes.length = 0;
    this.hitStopMs = 0;
    this.flashState = null;
  }

  /* ------------------------------ juice ------------------------------- */

  hitStop(ms) {
    this.hitStopMs = Math.max(this.hitStopMs, ms);
  }

  isHitStopped() {
    return this.hitStopMs > 0.01;
  }

  addShake(mag, dur, dx = 0, dy = 0) {
    this.shakes.push({ mag, dur, t: 0, dx, dy, phase: rand(0, TAU) });
    if (this.shakes.length > 14) this.shakes.shift();
  }

  getShake() {
    let x = 0;
    let y = 0;
    for (const sh of this.shakes) {
      const k = 1 - sh.t / sh.dur;
      if (k <= 0) continue;
      const e = k * k;
      const wave = Math.sin(sh.t * 88 + sh.phase);
      x += (Math.sin(sh.t * 93 + sh.phase) * sh.mag + sh.dx * sh.mag * wave * 0.7) * e;
      y += (Math.cos(sh.t * 81 + sh.phase * 1.6) * sh.mag * 0.8 + sh.dy * sh.mag * wave * 0.7) * e;
    }
    return { x, y };
  }

  flashScreen(color, strength = 0.3, dur = 0.28) {
    this.flashState = { color, strength, t: 0, dur };
  }

  /* ------------------------------ update ------------------------------ */

  update(dt) {
    this.time += dt;
    if (this.hitStopMs > 0) this.hitStopMs = Math.max(0, this.hitStopMs - dt * 1000);

    for (let i = this.shakes.length - 1; i >= 0; i--) {
      const sh = this.shakes[i];
      sh.t += dt;
      if (sh.t >= sh.dur) this.shakes.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += dt;
      if (p.t >= p.life) { this.particles.splice(i, 1); continue; }
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag;
      p.vy = p.vy * drag + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.size += p.grow * dt;
    }

    for (let i = this.words.length - 1; i >= 0; i--) {
      const w = this.words[i];
      w.t += dt;
      if (w.t >= w.life) this.words.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t >= r.dur) this.rings.splice(i, 1);
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      if (b.t >= b.life) this.bolts.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.t += dt;
      if (a.t >= a.life) this.afterimages.splice(i, 1);
    }

    if (this.flashState) {
      this.flashState.t += dt;
      if (this.flashState.t >= this.flashState.dur) this.flashState = null;
    }
  }

  /* ------------------------------ spawners ---------------------------- */

  _addParticle(p) {
    // Hard cap keeps the frame budget locked at 60 FPS.
    if (this.particles.length >= 180) this.particles.shift();
    this.particles.push(p);
  }

  /** Never allow more than 6 comic words: keep arcs and multi-kill words first. */
  _enforceWordCap() {
    while (this.words.length > 6) {
      let drop = -1;
      let lowest = Infinity;
      for (let i = 0; i < this.words.length; i++) {
        const w = this.words[i];
        const pr = w.arc ? 4 : (w.priority || 1);
        if (pr < lowest) { lowest = pr; drop = i; }
      }
      if (drop < 0) break;
      this.words.splice(drop, 1);
    }
  }

  spawnSparks(x, y, { color = '#00e676', count = 8, speed = 300, dir = null, spread = TAU, life = [0.18, 0.42], size = [1.8, 3.4], gravity = 300 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = dir === null ? rand(0, TAU) : dir + rand(-spread / 2, spread / 2);
      const v = rand(speed * 0.35, speed);
      this._addParticle({
        kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        t: 0, life: rand(life[0], life[1]), size: rand(size[0], size[1]),
        color, rot: a, vr: 0, gravity, drag: 2.4, grow: 0,
      });
    }
  }

  spawnShards(x, y, { colors = ['#00e676', '#b9f6ca'], count = 8, speed = 280, dir = null, spread = TAU, life = [0.35, 0.7], size = [4, 7], gravity = 160 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = dir === null ? rand(0, TAU) : dir + rand(-spread / 2, spread / 2);
      const v = rand(speed * 0.3, speed);
      this._addParticle({
        kind: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        t: 0, life: rand(life[0], life[1]), size: rand(size[0], size[1]),
        color: pick(colors), rot: rand(0, TAU), vr: rand(-9, 9), gravity, drag: 2.0, grow: -2.5,
      });
    }
  }

  spawnSmoke(x, y, { colors = ['#2b3140', '#3b4252', '#1e2330'], count = 6, size = 8, speed = 70, life = [0.45, 0.95] } = {}) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const v = rand(0, speed);
      this._addParticle({
        kind: 'smoke', x: x + rand(-8, 8), y: y + rand(-6, 6),
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20,
        t: 0, life: rand(life[0], life[1]), size: rand(size * 0.7, size * 1.3),
        color: pick(colors), rot: rand(0, TAU), vr: rand(-1.5, 1.5), gravity: -28, drag: 2.8, grow: size * 1.25,
      });
    }
  }

  spawnBurst(x, y, color, count = 16, power = 1) {
    this.spawnSparks(x, y, { color, count: Math.round(count * 0.6), speed: 340 * power });
    this.spawnShards(x, y, { colors: [color, '#ffffff', '#ffd600'], count: Math.round(count * 0.35), speed: 300 * power });
    this.spawnSmoke(x, y, { count: Math.round(4 * power), size: 9 });
  }

  spawnRing(x, y, { r0 = 10, r1 = 120, color = '#00e676', dur = 0.45, width = 6, flat = true, fill = false, ink = true } = {}) {
    this.rings.push({ x, y, r0, r1, color, t: 0, dur, width, flat, fill, ink });
  }

  spawnBolt(x1, y1, x2, y2, { color = '#00e5ff', life = 0.2, width = 4, segments = 9, jag = 20 } = {}) {
    const pts = [[x1, y1]];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 1; i < segments; i++) {
      const u = i / segments;
      const off = (Math.random() - 0.5) * 2 * jag * Math.sin(u * Math.PI);
      pts.push([x1 + dx * u + nx * off, y1 + dy * u + ny * off]);
    }
    pts.push([x2, y2]);
    this.bolts.push({ pts, color, t: 0, life, width, jit: rand(0, 10) });
  }

  spawnAfterimage(char, color = '#00e676', life = 0.28, alpha = 0.32) {
    if (this.afterimages.length > 22) this.afterimages.shift();
    const snapshot = {
      id: char.id, name: char.name, accent: char.accent,
      x: char.x, y: char.y, s: char.s, facing: char.facing,
      vx: char.vx, vy: char.vy, walkPhase: char.walkPhase, moving: char.moving,
      phase: char.phase, siphonOn: char.siphonOn, cape: null,
    };
    if (char.cape) {
      snapshot.cape = { nodes: char.cape.nodes.map((n) => ({ x: n.x, y: n.y })), len: char.cape.len };
    }
    this.afterimages.push({ snapshot, color, life, alpha, t: 0 });
  }

  spawnEntry(x, y, s, color = '#00e676') {
    this.spawnRing(x, y, { r0: 8 * s, r1: 92 * s, color, dur: 0.52, width: 6, flat: true });
    this.spawnRing(x, y, { r0: 4 * s, r1: 52 * s, color: '#ffffff', dur: 0.38, width: 3, flat: true, ink: false });
    this.spawnBolt(x, y - 250 * s, x, y, { color, life: 0.24, width: 4, jag: 26 * s });
    this.spawnBolt(x - 34 * s, y - 180 * s, x, y, { color: '#ffffff', life: 0.18, width: 2.4, jag: 16 * s });
    this.spawnShards(x, y - 80 * s, { colors: [color, '#ffffff'], count: 8, speed: 260, life: [0.3, 0.55] });
    this.spawnSmoke(x, y, { count: 4, size: 10 });
  }

  /** Standard comic word. x/y are screen pixels. */
  spawnWord(text, { x, y, color = '#ffd600', size = null, rot = null, life = 1.05 } = {}) {
    const s = this.uiScale;
    const label = String(text);
    const priority = (label === 'POWER STOLEN!' || label === 'OBLITERATED!' || label === 'UNWORTHY!'
      || label === 'BOW TO DOOM!' || label === 'WARD BROKEN!' || label === 'PHASE 2!'
      || label === 'DEFLECTED!' || label === 'RICOCHET!' || label === 'CLANG!' || label === 'REBOOTED!') ? 3 : 1;
    // Slight vertical stagger so rapid kills stay readable.
    const active = this.words.filter((w) => !w.arc).length;
    const stagger = (active % 4) * 30 * s;
    const word = {
      text: label,
      x: clamp(x + rand(-16, 16) * s, 130 * s, this.w - 130 * s),
      y: clamp(y - stagger, 120 * s, this.h - 110 * s),
      color,
      size: size || 50 * s,
      rot: rot === null ? rand(-12, 12) * Math.PI / 180 : rot,
      t: 0, life, arc: false, priority,
    };
    this.words.push(word);
    this._enforceWordCap();
    return word;
  }

  /** Huge arc-shaped screen-centred word, e.g. POWER STOLEN! */
  spawnArcWord(text, color = '#ffd600', life = 1.55) {
    const label = String(text);
    const existing = this.words.find((w) => w.arc && w.text === label);
    if (existing) {
      // Re-trigger the arc instead of stacking a duplicate on top of itself.
      existing.t = 0;
      existing.life = life;
      existing.color = color;
      return existing;
    }
    const word = {
      text: label, x: this.centerX, y: this.centerY,
      color, size: 104 * this.uiScale, rot: 0, t: 0, life, arc: true, priority: 4,
    };
    this.words.push(word);
    this._enforceWordCap();
    return word;
  }

  /* ------------------------------ drawing ----------------------------- */

  drawAfterimages(ctx) {
    if (!this.afterimages.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const a of this.afterimages) {
      const k = 1 - a.t / a.life;
      if (k <= 0) continue;
      ctx.globalAlpha = a.alpha * k;
      drawCharacter(ctx, a.snapshot, this.time, 0);
    }
    ctx.restore();
  }

  drawWorld(ctx) {
    // Shockwave rings.
    for (const r of this.rings) {
      const u = clamp(r.t / r.dur, 0, 1);
      const radius = r.r0 + (r.r1 - r.r0) * easeOutCubic(u);
      const alpha = (1 - u) ** 1.4;
      ctx.save();
      ctx.translate(r.x, r.y);
      if (r.flat) ctx.scale(1, 0.56);
      ctx.globalAlpha = alpha;
      if (r.fill) {
        const g = ctx.createRadialGradient(0, 0, radius * 0.25, 0, 0, radius);
        g.addColorStop(0, rgba(r.color, 0));
        g.addColorStop(0.72, rgba(r.color, 0.2));
        g.addColorStop(1, rgba(r.color, 0.02));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, TAU);
        ctx.fill();
      }
      if (r.ink) {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, TAU);
        ctx.strokeStyle = rgba(INK, 0.75);
        ctx.lineWidth = r.width + 4;
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.strokeStyle = rgba(r.color, 0.95);
      ctx.lineWidth = r.width;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.strokeStyle = rgba('#ffffff', 0.65);
      ctx.lineWidth = Math.max(1.2, r.width * 0.26);
      ctx.stroke();
      ctx.restore();
    }

    // Lightning bolts.
    for (const b of this.bolts) {
      const k = 1 - b.t / b.life;
      const pts = b.pts.map(([x, y], i) => {
        if (i === 0 || i === b.pts.length - 1) return [x, y];
        const j = Math.sin(this.time * 70 + i * 3.1 + b.jit) * 3.5 * k;
        return [x + j, y - j * 0.7];
      });
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.globalAlpha = 1;
      ctx.strokeStyle = rgba(INK, 0.7 * k);
      ctx.lineWidth = b.width + 4.5;
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = k;
      ctx.strokeStyle = rgba(b.color, 0.35);
      ctx.lineWidth = b.width + 8;
      ctx.stroke();
      ctx.strokeStyle = rgba(b.color, 0.95);
      ctx.lineWidth = b.width;
      ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', 0.92);
      ctx.lineWidth = Math.max(1.3, b.width * 0.34);
      ctx.stroke();
      ctx.restore();
    }

    // Pass 1: smoke + ink outlines (normal blend).
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const p of this.particles) {
      const u = clamp(p.t / p.life, 0, 1);
      const alpha = 1 - u * u;
      if (p.kind === 'smoke') {
        const a = alpha * 0.55;
        for (let j = 0; j < 3; j++) {
          const ang = p.rot + j * 2.1;
          const ox = Math.cos(ang) * p.size * 0.55;
          const oy = Math.sin(ang) * p.size * 0.4;
          ctx.beginPath();
          ctx.arc(p.x + ox, p.y + oy, p.size * (0.72 + j * 0.16), 0, TAU);
          ctx.fillStyle = rgba(p.color, a);
          ctx.fill();
          ctx.strokeStyle = rgba(INK, a * 0.85);
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
      } else if (p.kind === 'spark') {
        const tail = Math.hypot(p.vx, p.vy) * 0.028 + p.size;
        const tx = p.x - Math.cos(p.rot) * tail;
        const ty = p.y - Math.sin(p.rot) * tail;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = INK;
        ctx.lineWidth = p.size + 3.0;
        ctx.stroke();
      } else if (p.kind === 'shard') {
        this._shardPath(ctx, p.x, p.y, p.rot, p.size + 2.6);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = INK;
        ctx.fill();
      } else if (p.kind === 'ember') {
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size + 2.2, 0, TAU);
        ctx.fillStyle = INK;
        ctx.fill();
      }
    }
    ctx.restore();

    // Pass 2: energy cores under additive blending.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const p of this.particles) {
      if (p.kind === 'smoke') continue;
      const u = clamp(p.t / p.life, 0, 1);
      const alpha = 1 - u * u;
      ctx.globalAlpha = alpha;
      if (p.kind === 'spark') {
        const tail = Math.hypot(p.vx, p.vy) * 0.028 + p.size;
        const tx = p.x - Math.cos(p.rot) * tail;
        const ty = p.y - Math.sin(p.rot) * tail;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = rgba(p.color, 0.95);
        ctx.lineWidth = p.size;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.9, 0, TAU);
        ctx.fillStyle = rgba(p.color, 0.24);
        ctx.fill();
      } else if (p.kind === 'shard') {
        this._shardPath(ctx, p.x, p.y, p.rot, p.size);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.2, 0, TAU);
        ctx.fillStyle = rgba(p.color, 0.22);
        ctx.fill();
      } else if (p.kind === 'ember') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fillStyle = rgba(p.color, 0.95);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 3.2, 0, TAU);
        ctx.fillStyle = rgba(p.color, 0.2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _shardPath(ctx, x, y, rot, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.35);
    ctx.lineTo(size * 0.85, 0);
    ctx.lineTo(0, size * 1.35);
    ctx.lineTo(-size * 0.85, 0);
    ctx.closePath();
    ctx.restore();
  }

  drawScreenFx(ctx) {
    if (!this.flashState) return;
    const f = this.flashState;
    const u = clamp(f.t / f.dur, 0, 1);
    const alpha = f.strength * (1 - u) ** 1.6;
    const g = ctx.createRadialGradient(this.w * 0.5, this.h * 0.52, Math.min(this.w, this.h) * 0.28, this.w * 0.5, this.h * 0.52, Math.hypot(this.w, this.h) * 0.6);
    g.addColorStop(0, rgba(f.color, 0));
    g.addColorStop(0.68, rgba(f.color, alpha * 0.25));
    g.addColorStop(1, rgba(f.color, alpha));
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
  }

  _drawGlyph(ctx, text, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.font = `${size}px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    // Hard ink drop shadow.
    ctx.fillStyle = rgba(INK, 0.92);
    ctx.fillText(text, size * 0.045, size * 0.065);
    // Thick ink outline.
    ctx.strokeStyle = INK;
    ctx.lineWidth = size * 0.2;
    ctx.strokeText(text, 0, 0);
    // Vibrant gradient fill.
    const g = ctx.createLinearGradient(0, -size * 0.44, 0, size * 0.44);
    g.addColorStop(0, rgba('#ffffff', 0.42));
    g.addColorStop(0.3, color);
    g.addColorStop(0.8, color);
    g.addColorStop(1, rgba(INK, 0.28));
    ctx.fillStyle = g;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  drawWords(ctx) {
    if (!this.words.length) return;
    const ordered = this.words.filter((w) => !w.arc).concat(this.words.filter((w) => w.arc));
    for (const w of ordered) {
      const t = w.t;
      // Overshoot scale bounce: 0.2 -> 1.4 -> 1.0.
      let scale;
      if (t < 0.07) scale = 0.2 + 1.2 * easeOutCubic(t / 0.07);
      else if (t < 0.16) scale = 1.4 - 0.4 * easeOutCubic((t - 0.07) / 0.09);
      else scale = 1.0;

      const fallStart = 0.16 + 0.45;
      let offsetY = 0;
      let alpha = 1;
      if (t > fallStart) {
        const u = clamp((t - fallStart) / Math.max(0.1, w.life - fallStart), 0, 1);
        offsetY = -40 * easeOutQuad(u);
        alpha = 1 - u * u;
      }

      ctx.save();
      ctx.globalAlpha = alpha;

      if (w.arc) {
        const size = Math.min(w.size, this.w / 9.6);
        ctx.font = `${size}px ${FONT_DISPLAY}`;
        const chars = [...w.text];
        const gap = size * 0.035;
        const widths = chars.map((c) => (ctx.measureText(c).width + gap));
        const total = widths.reduce((a, b) => a + b, 0);
        const R = total / 1.12; // radians of arc at the top of the circle
        ctx.translate(w.x, w.y + offsetY);
        ctx.rotate(-0.035);
        ctx.scale(scale, scale);
        let cursor = -total / 2;
        for (let i = 0; i < chars.length; i++) {
          const mid = cursor + widths[i] / 2;
          const ang = mid / R;
          const x = Math.sin(ang) * R;
          const y = R - Math.cos(ang) * R + size * 0.36;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(ang);
          this._drawGlyph(ctx, chars[i], 0, 0, size, w.color);
          ctx.restore();
          cursor += widths[i];
        }
      } else {
        ctx.translate(w.x, w.y + offsetY);
        ctx.rotate(w.rot);
        ctx.scale(scale, scale);
        this._drawGlyph(ctx, w.text, 0, 0, w.size, w.color);
      }

      ctx.restore();
    }
  }
}
