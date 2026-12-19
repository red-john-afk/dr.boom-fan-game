/* ==========================================================================
   DOOM'S ARENA — stage renderer
   Bakes one high-resolution courtyard floor to an offscreen canvas at
   startup (and on resize). Per frame we only blit cached layers, draw
   additive stage lights, shadows, characters, labels, and a vignette.
   ========================================================================== */

import { drawCharacter, drawCharacterLabel } from './characters.js';

const TAU = Math.PI * 2;
const INK = '#090a0f';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cheap deterministic hash in [0, 1) for per-tile variation. */
function hash2(i, j, salt) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(salt | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/* --------------------------------------------------------------------------
   Floor bake
   -------------------------------------------------------------------------- */

function paintFloor(g, w, h) {
  const base = g.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#101219');
  base.addColorStop(0.5, '#12151c');
  base.addColorStop(1, '#0f1117');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  // --- Cracked stone/metal tiles, rotated like a courtyard plaza ----------
  const tile = clamp(Math.min(w, h) / 6.2, 86, 150);
  const diag = Math.hypot(w, h);
  const cols = Math.ceil(diag / tile) + 4;
  const half = Math.ceil(cols / 2);
  const shades = ['#171b24', '#181c26', '#161a23', '#1a1f2a', '#151922', '#191d28'];
  const grout = '#0b0d13';

  g.save();
  g.translate(w * 0.5, h * 0.55);
  g.rotate(-0.36);
  g.fillStyle = grout;
  g.fillRect(-half * tile, -half * tile, cols * tile, cols * tile);

  for (let i = -half; i <= half; i++) {
    for (let j = -half; j <= half; j++) {
      const x = i * tile;
      const y = j * tile;
      const r1 = hash2(i, j, 1);
      const r2 = hash2(i, j, 2);
      const r3 = hash2(i, j, 3);

      g.fillStyle = shades[Math.floor(r1 * shades.length)];
      g.fillRect(x + 1.6, y + 1.6, tile - 3.2, tile - 3.2);

      // Bevel: single light edge, dark lower/right edges.
      g.fillStyle = 'rgba(255,255,255,0.028)';
      g.fillRect(x + 2.4, y + 2.4, tile - 4.8, 1.4);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(x + 2.4, y + tile - 4.2, tile - 4.8, 1.8);
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(x + tile - 4.2, y + 2.4, 1.8, tile - 4.8);

      // Some slabs carry an inset metal frame.
      if (r2 > 0.72) {
        g.strokeStyle = 'rgba(8,10,15,0.55)';
        g.lineWidth = 1.4;
        g.strokeRect(x + 11, y + 11, tile - 22, tile - 22);
        g.strokeStyle = 'rgba(160,180,210,0.045)';
        g.lineWidth = 1;
        g.strokeRect(x + 12.5, y + 12.5, tile - 25, tile - 25);
      }

      // Cracks: a few jagged segments per damaged tile.
      if (r3 < 0.24) {
        const cr = mulberry32((i * 73856093) ^ (j * 19349663) ^ 0x9e3779b9);
        let px = x + tile * (0.15 + cr() * 0.7);
        let py = y + tile * (0.1 + cr() * 0.25);
        if (cr() < 0.5) {
          px = x + tile * (0.1 + cr() * 0.2);
          py = y + tile * (0.2 + cr() * 0.6);
        }
        g.beginPath();
        g.moveTo(px, py);
        const segs = 3 + Math.floor(cr() * 3);
        let ang = 0.5 + cr() * 1.2;
        for (let k = 0; k < segs; k++) {
          ang += (cr() - 0.5) * 1.1;
          const len = tile * (0.08 + cr() * 0.14);
          px += Math.cos(ang) * len;
          py += Math.sin(ang) * len;
          g.lineTo(px, py);
          if (cr() < 0.35) {
            g.moveTo(px, py);
            g.lineTo(px + (cr() - 0.5) * tile * 0.16, py + (cr() - 0.5) * tile * 0.16);
            g.moveTo(px, py);
          }
        }
        g.strokeStyle = 'rgba(5,6,10,0.62)';
        g.lineWidth = 1.25;
        g.lineJoin = 'round';
        g.stroke();
        g.strokeStyle = 'rgba(190,205,225,0.04)';
        g.lineWidth = 1;
        g.stroke();
      }

      // Faint scuffs.
      if (r1 > 0.86) {
        const sx = x + tile * (0.2 + r2 * 0.5);
        const sy = y + tile * (0.2 + r3 * 0.5);
        g.strokeStyle = 'rgba(190,205,225,0.045)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + tile * 0.18 * (r2 - 0.5), sy + tile * 0.12);
        g.stroke();
      }
    }
  }
  g.restore();

  // --- Latverian courtyard medallion --------------------------------------
  const cx = w * 0.5;
  const cy = h * 0.57;
  const R = clamp(Math.min(w * 0.255, h * 0.345), 138, 320);

  g.save();
  g.translate(cx, cy);

  // Soft outer shadow + slightly darker metal disc.
  g.beginPath();
  g.arc(0, 0, R * 1.06, 0, TAU);
  g.fillStyle = 'rgba(5,6,10,0.35)';
  g.fill();

  const disc = g.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.08, 0, 0, R);
  disc.addColorStop(0, 'rgba(35,42,57,0.72)');
  disc.addColorStop(0.55, 'rgba(24,29,40,0.72)');
  disc.addColorStop(1, 'rgba(13,16,23,0.82)');
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.fillStyle = disc;
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = INK;
  g.stroke();

  const ring = (r, color, width) => {
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  };

  ring(R * 0.94, rgba(INK, 0.9), 7);
  ring(R * 0.94, 'rgba(120,140,170,0.16)', 1.8);
  ring(R * 0.86, rgba(INK, 0.8), 4);
  ring(R * 0.86, 'rgba(0,168,89,0.22)', 2.2);
  ring(R * 0.66, rgba(INK, 0.75), 5);
  ring(R * 0.66, 'rgba(130,150,180,0.12)', 1.6);
  ring(R * 0.4, rgba(INK, 0.8), 4);
  ring(R * 0.4, 'rgba(130,150,180,0.12)', 1.4);

  // Gear ticks.
  g.strokeStyle = 'rgba(6,7,11,0.8)';
  g.lineWidth = 3;
  for (let k = 0; k < 48; k++) {
    const a = k * TAU / 48;
    g.beginPath();
    g.moveTo(Math.cos(a) * R * 0.875, Math.sin(a) * R * 0.875);
    g.lineTo(Math.cos(a) * R * 0.925, Math.sin(a) * R * 0.925);
    g.stroke();
  }

  // Eight recessed spokes.
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8 + Math.PI / 8;
    g.beginPath();
    g.moveTo(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42);
    g.lineTo(Math.cos(a) * R * 0.64, Math.sin(a) * R * 0.64);
    g.strokeStyle = 'rgba(8,9,14,0.85)';
    g.lineWidth = 8;
    g.stroke();
    g.strokeStyle = 'rgba(150,170,200,0.1)';
    g.lineWidth = 2;
    g.stroke();
  }

  // Eight-point inlay star.
  g.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = k * TAU / 16 - Math.PI / 2;
    const rr = k % 2 === 0 ? R * 0.6 : R * 0.27;
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (k === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fillStyle = 'rgba(10,12,18,0.42)';
  g.fill();
  g.strokeStyle = 'rgba(8,9,14,0.9)';
  g.lineWidth = 4;
  g.lineJoin = 'miter';
  g.stroke();
  g.strokeStyle = 'rgba(150,170,200,0.1)';
  g.lineWidth = 1.6;
  g.stroke();

  // Faint emerald inner diamond.
  g.save();
  g.rotate(Math.PI / 4);
  g.strokeStyle = 'rgba(0,168,89,0.2)';
  g.lineWidth = 2.4;
  g.strokeRect(-R * 0.2, -R * 0.2, R * 0.4, R * 0.4);
  g.restore();

  // Centre boss.
  g.beginPath();
  g.arc(0, 0, R * 0.12, 0, TAU);
  g.fillStyle = 'rgba(28,34,47,0.9)';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, R * 0.045, 0, TAU);
  g.fillStyle = 'rgba(0,230,118,0.28)';
  g.fill();
  g.strokeStyle = 'rgba(0,230,118,0.35)';
  g.lineWidth = 2;
  g.stroke();

  // Cracks in the medallion.
  const cr = mulberry32(0x51a7);
  for (let c = 0; c < 7; c++) {
    const a = cr() * TAU;
    const rr = R * (0.2 + cr() * 0.5);
    let px = Math.cos(a) * rr;
    let py = Math.sin(a) * rr;
    g.beginPath();
    g.moveTo(px, py);
    let ang = a + (cr() - 0.5) * 1.6;
    for (let s = 0; s < 4; s++) {
      ang += (cr() - 0.5) * 0.9;
      const len = R * (0.05 + cr() * 0.09);
      px += Math.cos(ang) * len;
      py += Math.sin(ang) * len;
      g.lineTo(px, py);
    }
    g.strokeStyle = 'rgba(5,6,10,0.55)';
    g.lineWidth = 1.4;
    g.stroke();
  }
  g.restore();

  // --- Broad top/bottom shade for scene depth ------------------------------
  const shade = g.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(6,7,11,0.34)');
  shade.addColorStop(0.35, 'rgba(6,7,11,0.04)');
  shade.addColorStop(0.7, 'rgba(6,7,11,0.02)');
  shade.addColorStop(1, 'rgba(4,5,8,0.42)');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);

  // --- Ben-Day halftone dots in the shadowed corners -----------------------
  const spacing = clamp(Math.min(w, h) / 78, 8.5, 13);
  const cosA = Math.cos(0.52);
  const sinA = Math.sin(0.52);
  const ext = Math.hypot(w, h) / 2 + spacing * 2;
  const hx = w * 0.5;
  const hy = h * 0.5;

  for (let gy = -ext; gy <= ext; gy += spacing) {
    for (let gx = -ext; gx <= ext; gx += spacing) {
      const sx = hx + gx * cosA - gy * sinA;
      const sy = hy + gx * sinA + gy * cosA;
      if (sx < -spacing || sx > w + spacing || sy < -spacing || sy > h + spacing) continue;

      const nx = (sx / w - 0.5) * 2;
      const ny = (sy / h - 0.5) * 2;
      const r = Math.hypot(nx * 0.92, ny * 0.82);
      const edge = smoothstep(0.58, 1.28, r);

      // Extra shadow pools in the lower corners.
      const poolL = 1 - smoothstep(0.0, 0.62, Math.hypot((sx / w - 0.02) / 0.5, (sy / h - 1.02) / 0.42));
      const poolR = 1 - smoothstep(0.0, 0.6, Math.hypot((sx / w - 0.98) / 0.5, (sy / h - 1.0) / 0.42));
      const shadow = Math.max(edge, poolL * 0.85, poolR * 0.85);
      if (shadow < 0.04) continue;

      const dotR = spacing * (0.09 + 0.29 * shadow);
      g.beginPath();
      g.arc(sx, sy, dotR, 0, TAU);
      g.fillStyle = `rgba(5,6,10,${(0.34 + 0.38 * shadow).toFixed(3)})`;
      g.fill();
    }
  }
}

/* --------------------------------------------------------------------------
   Vignette + persistent decals
   -------------------------------------------------------------------------- */

function paintVignette(g, w, h) {
  g.clearRect(0, 0, w, h);
  const cx = w * 0.5;
  const cy = h * 0.52;
  const r0 = Math.min(w, h) * 0.34;
  const r1 = Math.hypot(w, h) * 0.6;

  const grd = g.createRadialGradient(cx, cy, r0, cx, cy, r1);
  grd.addColorStop(0, 'rgba(3,4,8,0)');
  grd.addColorStop(0.55, 'rgba(3,4,8,0.18)');
  grd.addColorStop(0.82, 'rgba(3,4,8,0.52)');
  grd.addColorStop(1, 'rgba(2,3,6,0.86)');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);

  const top = g.createLinearGradient(0, 0, 0, h * 0.16);
  top.addColorStop(0, 'rgba(3,4,8,0.5)');
  top.addColorStop(1, 'rgba(3,4,8,0)');
  g.fillStyle = top;
  g.fillRect(0, 0, w, h * 0.16);
}

/** One faint scorch mark. Drawn once into the decal layer. */
function drawScorch(g, x, y, r, seed, rot) {
  const rnd = mulberry32(seed);
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalAlpha = 0.72;

  // Irregular soot blob.
  const grd = g.createRadialGradient(0, 0, r * 0.05, 0, 0, r * 1.15);
  grd.addColorStop(0, 'rgba(4,5,8,0.86)');
  grd.addColorStop(0.35, 'rgba(5,6,10,0.62)');
  grd.addColorStop(0.7, 'rgba(6,7,11,0.26)');
  grd.addColorStop(1, 'rgba(6,7,11,0)');
  g.fillStyle = grd;
  g.beginPath();
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU;
    const rr = r * (0.72 + 0.34 * rnd());
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr * 0.72;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();

  // Radial blast streaks.
  g.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    const a = rnd() * TAU;
    const len = r * (0.85 + rnd() * 0.55);
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25 * 0.72);
    g.lineTo(Math.cos(a) * len, Math.sin(a) * len * 0.72);
    g.strokeStyle = `rgba(4,5,8,${0.18 + rnd() * 0.22})`;
    g.lineWidth = r * (0.035 + rnd() * 0.055);
    g.stroke();
  }

  // Soot splatter + pale ash flecks.
  for (let k = 0; k < 18; k++) {
    const a = rnd() * TAU;
    const rr = r * (0.55 + rnd() * 0.8);
    g.beginPath();
    g.arc(Math.cos(a) * rr, Math.sin(a) * rr * 0.72, r * (0.012 + rnd() * 0.03), 0, TAU);
    g.fillStyle = `rgba(4,5,8,${0.25 + rnd() * 0.3})`;
    g.fill();
  }
  for (let k = 0; k < 7; k++) {
    const a = rnd() * TAU;
    const rr = r * (0.15 + rnd() * 0.55);
    g.beginPath();
    g.arc(Math.cos(a) * rr, Math.sin(a) * rr * 0.72, r * 0.018, 0, TAU);
    g.fillStyle = `rgba(190,200,215,${0.08 + rnd() * 0.1})`;
    g.fill();
  }

  // A barely glowing ember crack at the centre.
  let px = -r * 0.25;
  let py = r * 0.05;
  g.beginPath();
  g.moveTo(px, py);
  for (let k = 0; k < 4; k++) {
    px += r * (0.1 + rnd() * 0.08);
    py += (rnd() - 0.5) * r * 0.22;
    g.lineTo(px, py);
  }
  g.strokeStyle = 'rgba(255,120,40,0.10)';
  g.lineWidth = 1.6;
  g.stroke();
  g.restore();
}

function paintDecals(g, w, h) {
  g.clearRect(0, 0, w, h);
  const marks = [
    { x: 0.19, y: 0.60, r: 58, seed: 11, rot: 0.3 },
    { x: 0.33, y: 0.76, r: 38, seed: 29, rot: 1.2 },
    { x: 0.69, y: 0.74, r: 50, seed: 47, rot: 2.1 },
    { x: 0.83, y: 0.50, r: 42, seed: 63, rot: 0.7 },
    { x: 0.59, y: 0.34, r: 34, seed: 83, rot: 1.7 },
  ];
  const size = clamp(Math.min(w, h) / 800, 0.75, 1.25);
  for (const m of marks) drawScorch(g, w * m.x, h * m.y, m.r * size, m.seed, m.rot);
}

/* --------------------------------------------------------------------------
   Per-frame lighting + shadows
   -------------------------------------------------------------------------- */

function drawArenaLights(ctx, chars, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const c of chars) {
    let color;
    let alpha;
    let radius;
    let lift;
    switch (c.id) {
      case 'doom':
        color = '#00e676';
        alpha = 0.105 + 0.025 * Math.sin(t * 2.6);
        radius = 195 * c.s;
        lift = 12 * c.s;
        break;
      case 'strange':
        color = '#ffd600';
        alpha = 0.05;
        radius = 135 * c.s;
        lift = 20 * c.s;
        break;
      case 'wanda':
        color = '#ff1744';
        alpha = 0.06;
        radius = 145 * c.s;
        lift = 18 * c.s;
        break;
      case 'thor':
        color = '#00e5ff';
        alpha = 0.05;
        radius = 125 * c.s;
        lift = 16 * c.s;
        break;
      case 'spider':
        color = '#ff1744';
        alpha = 0.032;
        radius = 105 * c.s;
        lift = 8 * c.s;
        break;
      default:
        color = '#4f7dff';
        alpha = 0.036;
        radius = 100 * c.s;
        lift = 8 * c.s;
    }

    ctx.save();
    ctx.translate(c.x, c.y - lift);
    ctx.scale(1, 0.55);
    const grd = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    grd.addColorStop(0, rgba(color, alpha));
    grd.addColorStop(0.45, rgba(color, alpha * 0.45));
    grd.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

/** Soft, grounded elliptical shadow under a character. */
export function drawGroundShadow(ctx, c, t) {
  const s = c.s;
  const pulse = 1 + 0.025 * Math.sin(t * 2.1 + c.phase);
  const rx = c.shadowW * s * pulse;
  const ry = rx * 0.34;

  ctx.save();
  ctx.translate(c.x, c.y + 1.5 * s);
  ctx.scale(1, ry / rx);

  const grd = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
  grd.addColorStop(0, 'rgba(2,3,6,0.78)');
  grd.addColorStop(0.5, 'rgba(3,4,8,0.52)');
  grd.addColorStop(0.82, 'rgba(3,4,8,0.16)');
  grd.addColorStop(1, 'rgba(3,4,8,0)');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/* --------------------------------------------------------------------------
   Renderer
   -------------------------------------------------------------------------- */

export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.floor = null;
    this.decals = null;
    this.vignette = null;
  }

  resize(w, h, dpr) {
    if (this.w === w && this.h === h && this.dpr === dpr && this.floor) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;

    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    this.bake();
  }

  /** Bake the expensive layers once per viewport size. */
  bake() {
    const { w, h, dpr } = this;
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));

    this.floor = makeCanvas(pw, ph);
    let g = this.floor.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintFloor(g, w, h);

    this.decals = makeCanvas(pw, ph);
    g = this.decals.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintDecals(g, w, h);

    this.vignette = makeCanvas(pw, ph);
    g = this.vignette.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintVignette(g, w, h);
  }

  render(state) {
    const { ctx, w, h, dpr } = this;
    const { chars, time, dt } = state;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;

    // Cached layers.
    ctx.drawImage(this.floor, 0, 0, w, h);
    ctx.drawImage(this.decals, 0, 0, w, h);

    // Additive arena lighting on the floor.
    drawArenaLights(ctx, chars, time);

    // Painter's order: characters farther back draw first.
    const sorted = chars.slice().sort((a, b) => a.y - b.y);

    // Grounded shadows for every character.
    for (const c of sorted) drawGroundShadow(ctx, c, time);

    // Characters.
    for (const c of sorted) drawCharacter(ctx, c, time, dt);

    // Subtle corner vignette above the characters.
    ctx.drawImage(this.vignette, 0, 0, w, h);

    // Labels sit above the vignette so they stay crisp.
    for (const c of sorted) drawCharacterLabel(ctx, c, time);
  }
}
