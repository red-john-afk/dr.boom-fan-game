/* ==========================================================================
   DOOM'S ARENA — stage renderer
   Bakes one high-resolution courtyard floor to an offscreen canvas at
   startup (and on resize). Per frame we only blit cached layers, draw
   additive stage lights, shadows, characters, labels, and a vignette.
   ========================================================================== */

import { drawCharacter, drawCharacterLabel, drawMandala } from './characters.js';

const TAU = Math.PI * 2;
const INK = '#090a0f';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Mirrors PLAYER_BASE.dashCooldown in combat.js for the in-world reticle tick.
const DASH_TICK_MAX = 1.5;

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
   Gameplay rendering helpers
   -------------------------------------------------------------------------- */

const FONT_ACTION = '"Bangers", Impact, "Arial Black", sans-serif';

function drawTelegraphs(ctx, game, t) {
  const s = game.scale;
  for (const tg of game.telegraphs) {
    const u = clamp(tg.t / tg.dur, 0, 1);
    if (tg.kind === 'thor') {
      const R = tg.radius;
      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.scale(1, 0.6);
      const g = ctx.createRadialGradient(0, 0, R * 0.15, 0, 0, R);
      g.addColorStop(0, `rgba(255,23,68,${0.08 + 0.22 * u})`);
      g.addColorStop(0.75, `rgba(255,23,68,${0.06 + 0.12 * u})`);
      g.addColorStop(1, 'rgba(255,23,68,0.02)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();
      // Ink rim, then pulsing cyan danger ring.
      ctx.strokeStyle = rgba(INK, 0.9);
      ctx.lineWidth = 10 * s;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#00e5ff', 0.65 + 0.3 * Math.sin(t * 16 + tg.x));
      ctx.lineWidth = 4.5 * s;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgba('#ff1744', 0.8);
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.arc(0, 0, R * (0.2 + 0.78 * u), 0, TAU);
      ctx.stroke();
      ctx.restore();

      // Crosshair ticks.
      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.strokeStyle = rgba('#00e5ff', 0.65);
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R * 0.42 * s, Math.sin(a) * R * 0.25 * s);
        ctx.lineTo(Math.cos(a) * R * 1.06 * s, Math.sin(a) * R * 0.63 * s);
        ctx.stroke();
      }
      ctx.restore();
    } else if (tg.kind === 'reed') {
      const x2 = tg.x + tg.dirX * tg.length;
      const y2 = tg.y + tg.dirY * tg.length;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = rgba(INK, 0.85);
      ctx.lineWidth = tg.width + 7;
      ctx.beginPath();
      ctx.moveTo(tg.x, tg.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = rgba('#ff1744', 0.22 + 0.12 * u);
      ctx.lineWidth = tg.width;
      ctx.beginPath();
      ctx.moveTo(tg.x, tg.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#00e5ff', 0.5 + 0.35 * Math.sin(t * 18));
      ctx.lineWidth = 3 * s;
      ctx.setLineDash([10 * s, 9 * s]);
      ctx.beginPath();
      ctx.moveTo(tg.x, tg.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }
}

function drawPickups(ctx, game, t) {
  if (!game.pickups.length) return;
  const s = game.scale;
  for (const p of game.pickups) {
    const bob = Math.sin(t * 4 + p.phase) * 3 * s;
    const x = p.x;
    const y = p.y - 12 * s + bob;
    ctx.save();
    ctx.translate(x, y);
    // White-hot ink-outlined emerald XP shard.
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 22 * s);
    g.addColorStop(0, 'rgba(0,230,118,0.5)');
    g.addColorStop(1, 'rgba(0,230,118,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 22 * s, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.rotate(t * 2.2 + p.phase);
    ctx.beginPath();
    ctx.moveTo(0, -11 * s);
    ctx.lineTo(6.5 * s, 0);
    ctx.lineTo(0, 11 * s);
    ctx.lineTo(-6.5 * s, 0);
    ctx.closePath();
    ctx.fillStyle = '#00e676';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8 * s;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -6 * s);
    ctx.lineTo(3 * s, 0);
    ctx.lineTo(0, 6 * s);
    ctx.lineTo(-3 * s, 0);
    ctx.closePath();
    ctx.fillStyle = '#d8ffe8';
    ctx.fill();
    ctx.restore();
  }
}

function drawProjectiles(ctx, game, t) {
  const s = game.scale;
  for (const p of game.projectiles) {
    if (p.dead) continue;

    if (p.owner === 'player' && p.kind === 'bolt') {
      const sp = Math.hypot(p.vx, p.vy) || 1;
      const ux = p.vx / sp;
      const uy = p.vy / sp;
      const tx = p.x - ux * 34 * s;
      const ty = p.y - uy * 34 * s;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = rgba(INK, 0.85);
      ctx.lineWidth = 9 * s;
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#00a859', 0.6);
      ctx.lineWidth = 11 * s;
      ctx.stroke();
      ctx.strokeStyle = '#00e676';
      ctx.lineWidth = 4.4 * s;
      ctx.stroke();
      ctx.strokeStyle = '#eafff2';
      ctx.lineWidth = 1.8 * s;
      ctx.stroke();
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 19 * s);
      g.addColorStop(0, 'rgba(185,246,202,0.9)');
      g.addColorStop(0.35, 'rgba(0,230,118,0.45)');
      g.addColorStop(1, 'rgba(0,230,118,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 19 * s, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (p.owner === 'player' && p.kind === 'disc') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 3.5 * s, 0, TAU);
      ctx.fillStyle = rgba(INK, 0.92);
      ctx.fill();
      drawMandala(ctx, 0, 0, t * 1.8, p.rotDir, p.radius * 1.85);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.34, 0, TAU);
      ctx.fillStyle = '#fffbe6';
      ctx.globalCompositeOperation = 'lighter';
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'web') {
      const sp = Math.hypot(p.vx, p.vy) || 1;
      const ux = p.vx / sp;
      const uy = p.vy / sp;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - ux * 20 * s, p.y - uy * 20 * s);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = rgba(INK, 0.8);
      ctx.lineWidth = 7 * s;
      ctx.stroke();
      const webCol = p.owner === 'player' ? (p.color || '#00e5ff') : '#ffffff';
      ctx.strokeStyle = webCol;
      ctx.lineWidth = 3.2 * s;
      ctx.stroke();
      const r = p.radius;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 3 * s, 0, TAU);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fillStyle = webCol;
      ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.85);
      ctx.lineWidth = 2 * s;
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI / 3 + p.age * 2;
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(a) * r, p.y - Math.sin(a) * r);
        ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.6);
      g.addColorStop(0, rgba('#e8f0ff', 0.35));
      g.addColorStop(1, rgba('#e8f0ff', 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 2.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'orb') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (p.trail && p.trail.length) {
        for (let i = 0; i < p.trail.length; i++) {
          const q = p.trail[i];
          const k = (i + 1) / p.trail.length;
          ctx.fillStyle = rgba(p.color || '#ff2d6f', 0.2 * k);
          ctx.beginPath();
          ctx.arc(q.x, q.y, p.radius * (0.4 + 0.8 * k), 0, TAU);
          ctx.fill();
        }
      }
      const r = p.radius;
      let g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.4);
      g.addColorStop(0, rgba(p.color || '#ff2d6f', 0.65));
      g.addColorStop(0.45, rgba(p.color || '#ff2d6f', 0.25));
      g.addColorStop(1, rgba(p.color || '#ff2d6f', 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 3.4, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 3 * s, 0, TAU);
      ctx.fillStyle = INK;
      ctx.fill();
      g = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, 1, p.x, p.y, r);
      g.addColorStop(0, '#ffe3ee');
      g.addColorStop(0.45, p.color || '#ff2d6f');
      g.addColorStop(1, '#7c0a2c');
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();
      // Bright white core so even slow homing orbs read clearly over the floor.
      ctx.beginPath();
      ctx.arc(p.x - r * 0.08, p.y - r * 0.08, r * 0.36, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawStrangeBeams(ctx, game, t) {
  const s = game.scale;
  const len = Math.hypot(game.w, game.h) + 140;
  for (const e of game.enemies) {
    if (e.dead || !e.beam) continue;
    const b = e.beam;
    const sx = e.x;
    const sy = e.y - 104 * s;
    const ex = sx + Math.cos(b.angle) * len;
    const ey = sy + Math.sin(b.angle) * len;
    ctx.save();
    ctx.lineCap = 'round';
    if (!b.fired) {
      const pulse = 0.35 + 0.25 * Math.sin(t * 22 + e.phase);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = rgba(INK, 0.65);
      ctx.lineWidth = 10 * s;
      ctx.stroke();
      ctx.strokeStyle = rgba('#ffd600', pulse);
      ctx.lineWidth = 3 * s;
      ctx.setLineDash([16 * s, 12 * s]);
      ctx.stroke();
      ctx.setLineDash([]);
      drawMandala(ctx, sx, sy, t, 1, 30 * s);
    } else {
      const u = clamp((b.t - b.teleDur) / b.activeDur, 0, 1);
      const w = 24 * s * (1 - 0.35 * u);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = INK;
      ctx.lineWidth = w + 9 * s;
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(sx, sy, ex, ey);
      g.addColorStop(0, 'rgba(255,243,176,0.95)');
      g.addColorStop(0.4, 'rgba(255,214,0,0.85)');
      g.addColorStop(1, 'rgba(255,143,0,0.15)');
      ctx.strokeStyle = g;
      ctx.lineWidth = w;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = Math.max(2, w * 0.28);
      ctx.stroke();
      drawMandala(ctx, sx, sy, t * 2, 1, 34 * s);
      for (let i = 1; i <= 4; i++) {
        const d = i * 92 * s;
        drawMandala(ctx, sx + Math.cos(b.angle) * d, sy + Math.sin(b.angle) * d, t * 2.2, i % 2 ? 1 : -1, 22 * s * (1 - i * 0.15));
      }
    }
    ctx.restore();
  }
}

function drawSiphonBeam(ctx, game, t) {
  const P = game.player;
  if (!P.siphonOn || game.siphonTargetId === null) return;
  const e = game.enemies.find((en) => en.id === game.siphonTargetId && !en.dead);
  if (!e) return;
  const s = game.scale;
  const sx = P.x + P.facing * 22 * s;
  const sy = P.y - 86 * s;
  const ex = e.x;
  const ey = e.y - e.data.bodyOffset * s;
  const dx = ex - sx;
  const dy = ey - sy;
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  const k = clamp(game.siphonCharge / P.siphonTimeReq, 0, 1);
  const segs = 14;
  const strands = [
    { off: 0, amp: 17 * s, color: '#ffd600', width: 6.5 * s, speed: 22, phase: 0 },
    { off: 0, amp: -13 * s, color: '#00e676', width: 4.2 * s, speed: 29, phase: 2.1 },
    { off: 0, amp: 9 * s, color: '#fff7c2', width: 2.2 * s, speed: 35, phase: 4.4 },
  ];

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const build = (amp, speed, phase) => {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    for (let i = 1; i < segs; i++) {
      const u = i / segs;
      const wob = Math.sin(u * Math.PI);
      const j = (Math.sin(t * speed + i * 1.9 + phase) * 0.65 + Math.sin(t * speed * 2.3 + i * 3.7 + phase) * 0.35) * amp * wob;
      ctx.lineTo(sx + dx * u + nx * j, sy + dy * u + ny * j);
    }
    ctx.lineTo(ex, ey);
  };

  // Ink silhouette behind the energy beam.
  build(17 * s, 22, 0);
  ctx.strokeStyle = rgba(INK, 0.85);
  ctx.lineWidth = 17 * s;
  ctx.stroke();

  ctx.globalCompositeOperation = 'lighter';
  for (const st of strands) {
    build(st.amp, st.speed, st.phase);
    ctx.strokeStyle = rgba(st.color, 0.35);
    ctx.lineWidth = st.width + 10 * s;
    ctx.stroke();
    ctx.strokeStyle = st.color;
    ctx.lineWidth = st.width;
    ctx.stroke();
  }

  // Endpoint bloom + charge ring on the target.
  let g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 54 * s);
  g.addColorStop(0, 'rgba(255,214,0,0.65)');
  g.addColorStop(0.5, 'rgba(0,230,118,0.28)');
  g.addColorStop(1, 'rgba(0,230,118,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, 54 * s, 0, TAU);
  ctx.fill();

  const ringR = (38 + 4 * Math.sin(t * 14)) * s;
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = rgba(INK, 0.85);
  ctx.lineWidth = 12 * s;
  ctx.beginPath();
  ctx.arc(ex, ey, ringR, 0, TAU);
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba('#00e676', 0.6);
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.arc(ex, ey, ringR, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = rgba('#ffd600', 0.95);
  ctx.lineWidth = 6 * s;
  ctx.beginPath();
  ctx.arc(ex, ey, ringR, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.04, k));
  ctx.stroke();
  ctx.restore();
}

function drawGuard(ctx, game, t) {
  const P = game.player;
  if (P.guardT <= 0) return;
  const s = game.scale;
  const cx = P.x;
  const cy = P.y - 82 * s;
  const R = 64 * s;
  const fade = clamp(P.guardT / 0.45, 0, 1);
  ctx.save();
  ctx.translate(cx, cy);
  // Elastic arm ribbons looping around Doom.
  for (let i = 0; i < 3; i++) {
    const a0 = t * 2.4 + i * TAU / 3;
    ctx.save();
    ctx.rotate(a0);
    ctx.scale(1, 0.82);
    ctx.beginPath();
    ctx.arc(0, 0, R, -0.85, 0.85);
    ctx.strokeStyle = rgba(INK, 0.88);
    ctx.lineWidth = 13 * s;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#e8f0ff', 0.92 * fade);
    ctx.lineWidth = 7.5 * s;
    ctx.stroke();
    ctx.strokeStyle = rgba('#00e5ff', 0.85 * fade);
    ctx.lineWidth = 3 * s;
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 1.25);
  g.addColorStop(0, 'rgba(0,229,255,0)');
  g.addColorStop(0.8, `rgba(0,229,255,${0.1 * fade})`);
  g.addColorStop(1, 'rgba(232,240,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, R * 1.25, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawRoots(ctx, game, t) {
  const s = game.scale;
  for (const e of game.enemies) {
    if (e.dead || e.rootT <= 0) continue;
    const k = clamp(e.rootT / 2.5, 0, 1);
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.lineCap = 'round';
    // Web mat on the floor.
    ctx.save();
    ctx.scale(1, 0.42);
    ctx.strokeStyle = rgba(INK, 0.85);
    ctx.lineWidth = 8 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 58 * s, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = rgba('#e8f0ff', 0.9);
    ctx.lineWidth = 3.4 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 58 * s, 0, TAU);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + 0.2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 58 * s, Math.sin(a) * 58 * s);
    }
    ctx.stroke();
    ctx.restore();
    // Sticky strands wrapping the silhouette.
    for (let i = 0; i < 4; i++) {
      const y0 = -30 * s - i * 28 * s;
      const w = (26 + i * 5) * s;
      const wob = Math.sin(t * 5 + i * 2 + e.phase) * 5 * s;
      ctx.beginPath();
      ctx.moveTo(-w, y0);
      ctx.quadraticCurveTo(wob, y0 - 15 * s, w, y0 + 5 * s);
      ctx.strokeStyle = rgba(INK, 0.85);
      ctx.lineWidth = 7 * s;
      ctx.stroke();
      ctx.strokeStyle = rgba('#e8f0ff', 0.85 * k + 0.15);
      ctx.lineWidth = 3 * s;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawMuzzles(ctx, game) {
  const s = game.scale;
  for (const m of game.muzzles) {
    const k = 1 - m.t / m.life;
    if (k <= 0) continue;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(m.x, m.y);
    ctx.rotate(m.side > 0 ? 0.4 : Math.PI - 0.4);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 46 * s);
    g.addColorStop(0, `rgba(234,255,242,${0.95 * k})`);
    g.addColorStop(0.3, `rgba(0,230,118,${0.65 * k})`);
    g.addColorStop(1, 'rgba(0,230,118,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 46 * s, 0, TAU);
    ctx.fill();
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(234,255,242,${0.95 * k})`;
    ctx.lineWidth = 3.4 * s;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 8 * s, Math.sin(a) * 8 * s);
      ctx.lineTo(Math.cos(a) * (26 + (i % 2) * 10) * s, Math.sin(a) * (26 + (i % 2) * 10) * s);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawEntryFlash(ctx, e, t) {
  if (e.spawnT <= 0) return;
  const s = e.s;
  const k = clamp(e.spawnT / 0.55, 0, 1);
  const col = e.data.color;
  const cy = e.y - e.data.bodyOffset * s;
  const top = Math.max(0, cy - e.height * 1.5);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  let g = ctx.createLinearGradient(0, top, 0, e.y);
  g.addColorStop(0, rgba(col, 0));
  g.addColorStop(0.55, rgba(col, 0.55 * k));
  g.addColorStop(1, rgba(col, 0.12 * k));
  ctx.fillStyle = g;
  const bw = (30 + (1 - k) * 64) * s;
  ctx.fillRect(e.x - bw / 2, top, bw, e.y - top);
  const rr = 118 * s * (1.15 - 0.45 * k);
  g = ctx.createRadialGradient(e.x, cy, 0, e.x, cy, rr);
  g.addColorStop(0, rgba('#ffffff', 0.78 * k));
  g.addColorStop(0.32, rgba(col, 0.5 * k));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(e.x, cy, rr, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Entry ring on the ground.
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(1, 0.52);
  const ringR = (60 - 34 * k) * s;
  ctx.strokeStyle = rgba(INK, 0.82);
  ctx.lineWidth = 9 * s * (0.6 + k * 0.6);
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, TAU);
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(col, k);
  ctx.lineWidth = 4.5 * s;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function drawEnemyOverlays(ctx, game, t) {
  const P = game.player;
  for (const e of game.enemies) {
    if (e.dead) continue;
    const fullH = e.height || e.data.height * e.s || 180;
    const topY = e.y - fullH - 12;
    const pct = clamp(e.hp / e.maxHp, 0, 1);
    const weak = e.hp < e.maxHp * 0.35;

    // HP bar: ink plate, skewed comic fill.
    const bw = clamp(e.s * 56, 44, 62);
    const bh = 6;
    ctx.save();
    ctx.translate(e.x, topY);
    ctx.transform(1, 0, -0.105, 1, 0, 0);
    ctx.fillStyle = rgba(INK, 0.95);
    ctx.fillRect(-bw / 2 + 3, 3, bw + 4, bh + 4);
    ctx.fillStyle = '#151923';
    ctx.fillRect(-bw / 2 - 2, -2, bw + 4, bh + 4);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-bw / 2 - 2, -2, bw + 4, bh + 4);
    if (pct > 0) {
      ctx.fillStyle = weak ? '#ffd600' : (e.data.color || '#ff1744');
      ctx.fillRect(-bw / 2, 0, bw * pct, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.fillRect(-bw / 2, 0, bw * pct, 1.6);
    }
    ctx.restore();

    if (!weak || e.spawnT > 0.2) continue;

    const isTarget = game.siphonTargetId === e.id;
    if (P.siphonOn && !isTarget) continue;

    const fs = clamp(e.s * 20, 17, 25);
    const pulse = 1 + 0.075 * Math.sin(t * 8 + e.phase);
    ctx.save();
    ctx.translate(e.x, topY - 26 - fs * 0.15);
    ctx.rotate(-0.05 + 0.03 * Math.sin(t * 3.2 + e.phase));
    ctx.scale(pulse, pulse);
    ctx.font = `${fs}px ${FONT_ACTION}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    // Ink silhouette, hard shadow, gold fill.
    ctx.fillStyle = rgba(INK, 0.9);
    ctx.fillText('[C] STEAL', fs * 0.07, fs * 0.1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.strokeText('[C] STEAL', 0, 0);
    ctx.fillStyle = isTarget ? '#fff3b0' : '#ffd600';
    ctx.fillText('[C] STEAL', 0, 0);
    ctx.restore();

    if (isTarget) {
      const k = clamp(game.siphonCharge / P.siphonTimeReq, 0, 1);
      const pbw = 78;
      ctx.save();
      ctx.translate(e.x, topY - 10);
      ctx.transform(1, 0, -0.105, 1, 0, 0);
      ctx.fillStyle = rgba(INK, 0.95);
      ctx.fillRect(-pbw / 2 - 3, -2, pbw + 8, 13);
      ctx.fillStyle = '#141821';
      ctx.fillRect(-pbw / 2, 0, pbw, 8);
      ctx.strokeStyle = '#ffd600';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-pbw / 2, 0, pbw, 8);
      ctx.fillStyle = k >= 0.65 ? '#00e676' : '#ffd600';
      ctx.fillRect(-pbw / 2 + 1, 1, (pbw - 2) * k, 6);
      ctx.restore();
    }
  }
}

/** Subtle pulsing crimson edge when Doom drops below 35% HP. */
function drawLowHpPulse(ctx, w, h, P, t) {
  if (!P || P.maxHp <= 0 || P.hp <= 0) return;
  const ratio = P.hp / P.maxHp;
  if (ratio >= 0.35) return;
  const severity = clamp((0.35 - ratio) / 0.35, 0, 1);
  const pulse = 0.5 + 0.5 * Math.sin(t * (4.5 + severity * 3.5));
  const alpha = (0.14 + severity * 0.24) * (0.55 + 0.45 * pulse);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const g = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.36, cx, cy, Math.hypot(w, h) * 0.56);
  g.addColorStop(0, 'rgba(255, 23, 68, 0)');
  g.addColorStop(0.6, `rgba(255, 23, 68, ${(alpha * 0.32).toFixed(3)})`);
  g.addColorStop(1, `rgba(255, 23, 68, ${alpha.toFixed(3)})`);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawReticle(ctx, aim, game, t) {
  if (!aim) return;
  const P = game.player;
  const col = P.siphonOn ? '#ffd600' : (P.webBoostT > 0 ? '#d8ffe8' : '#00e676');
  const r = (P.siphonOn ? 19 : 16) + Math.sin(t * 6) * 1.2;
  ctx.save();
  ctx.translate(aim.x, aim.y);
  ctx.rotate(Math.sin(t * 1.3) * 0.12);
  ctx.lineCap = 'round';
  const stroke = (color, lw) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI / 2 + Math.PI / 4);
      ctx.beginPath();
      ctx.arc(0, 0, r, -0.34, 0.34);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r + 4, 0);
      ctx.lineTo(r + 11, 0);
      ctx.stroke();
      ctx.restore();
    }
  };
  stroke(INK, 5.8);
  stroke(col, 2.5);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(0, -4.8);
  ctx.lineTo(4.8, 0);
  ctx.lineTo(0, 4.8);
  ctx.lineTo(-4.8, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(0, -2.5);
  ctx.lineTo(2.5, 0);
  ctx.lineTo(0, 2.5);
  ctx.lineTo(-2.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Diegetic micro-arcs: dash recharge tick below the reticle + gold siphon
  // charge arc while a power is actively being stolen.
  ctx.save();
  ctx.lineCap = 'round';

  if (P.dashCd > 0) {
    const ready = 1 - clamp(P.dashCd / DASH_TICK_MAX, 0, 1);
    const dr = r + 9;
    const a0 = Math.PI * 0.2;
    const a1 = Math.PI * 0.8;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, dr, a0, a1);
    ctx.strokeStyle = rgba(INK, 0.72);
    ctx.lineWidth = 5;
    ctx.stroke();
    if (ready > 0.02) {
      ctx.beginPath();
      ctx.arc(aim.x, aim.y, dr, a0, a0 + (a1 - a0) * ready);
      ctx.strokeStyle = ready >= 0.999 ? '#b9f6ca' : '#00e676';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  }

  if (P.siphonOn && game.siphonTargetId !== null) {
    const k = clamp(game.siphonCharge / Math.max(0.001, P.siphonTimeReq), 0, 1);
    const sr = r + 15;
    const start = -Math.PI * 0.5;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, sr, start, start + TAU * 0.999);
    ctx.strokeStyle = rgba(INK, 0.55);
    ctx.lineWidth = 6;
    ctx.stroke();
    if (k > 0.015) {
      const end = start + TAU * k;
      ctx.beginPath();
      ctx.arc(aim.x, aim.y, sr, start, end);
      ctx.strokeStyle = '#ffd600';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(aim.x + Math.cos(end) * sr, aim.y + Math.sin(end) * sr, 3.4, 0, TAU);
      ctx.fillStyle = '#fff7c2';
      ctx.fill();
    }
  }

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
    this.flashCanvas = null;
    this.flashCtx = null;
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

    // Scratch canvas for the two-frame pure-white enemy hit flash.
    this.flashCanvas = makeCanvas(pw, ph);
    this.flashCtx = this.flashCanvas.getContext('2d');
  }

  /** Stamp a permanent charred scorch mark onto the decal layer. */
  addScorch(x, y, r, { seed = 1, rot = null } = {}) {
    if (!this.decals || !this.decals.width) return;
    const { dpr } = this;
    const g = this.decals.getContext('2d');
    let st = (Math.floor(seed) * 9301 + 49297) % 233280;
    const rnd = () => {
      st = (st * 9301 + 49297) % 233280;
      return st / 233280;
    };

    g.save();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.translate(x, y);
    g.scale(1, 0.56);
    g.rotate(rot === null ? rnd() * TAU : rot);
    g.globalCompositeOperation = 'source-over';

    // Sooty radial body.
    const grd = g.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
    grd.addColorStop(0, 'rgba(5,6,10,0.88)');
    grd.addColorStop(0.45, 'rgba(9,10,15,0.64)');
    grd.addColorStop(0.78, 'rgba(14,12,12,0.3)');
    grd.addColorStop(1, 'rgba(10,10,12,0)');
    g.fillStyle = grd;
    g.beginPath();
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      const rr = r * (0.72 + 0.28 * rnd());
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();

    // Charred rays.
    g.strokeStyle = 'rgba(5,6,10,0.5)';
    g.lineWidth = Math.max(1, r * 0.045);
    g.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      const a = rnd() * TAU;
      const r0 = r * (0.45 + rnd() * 0.2);
      const r1 = r * (0.85 + rnd() * 0.35);
      g.beginPath();
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.stroke();
    }

    // Flecks and embers.
    g.fillStyle = 'rgba(4,5,8,0.55)';
    for (let i = 0; i < 9; i++) {
      const a = rnd() * TAU;
      const d = r * (0.5 + rnd() * 0.55);
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, Math.max(0.8, r * 0.05 * (0.4 + rnd())), 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,110,20,0.22)';
    for (let i = 0; i < 5; i++) {
      const a = rnd() * TAU;
      const d = r * (0.15 + rnd() * 0.5);
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, Math.max(0.6, r * 0.025), 0, TAU);
      g.fill();
    }
    g.restore();
  }

  resetDecals() {
    if (!this.decals) return;
    const g = this.decals.getContext('2d');
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.decals.width, this.decals.height);
    g.restore();
    g.save();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    paintDecals(g, this.w, this.h);
    g.restore();
  }

  drawFlashCharacter(ctx, c, t, dt) {
    const { w, h, dpr } = this;
    const fl = this.flashCtx;
    if (!fl) {
      drawCharacter(ctx, c, t, dt);
      return;
    }
    fl.setTransform(1, 0, 0, 1, 0, 0);
    fl.globalCompositeOperation = 'source-over';
    fl.globalAlpha = 1;
    fl.clearRect(0, 0, this.flashCanvas.width, this.flashCanvas.height);
    fl.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCharacter(fl, c, t, dt);
    fl.setTransform(1, 0, 0, 1, 0, 0);
    fl.globalCompositeOperation = 'source-in';
    fl.fillStyle = '#ffffff';
    fl.fillRect(0, 0, this.flashCanvas.width, this.flashCanvas.height);
    fl.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.flashCanvas, 0, 0, w, h);
  }

  render(state) {
    const { ctx, w, h, dpr } = this;
    const { time, dt, game, vfx } = state;
    const enemies = state.enemies || (game ? game.enemies : []);
    const player = state.player || (game ? game.player : null);
    const chars = enemies.filter((e) => !e.dead);
    if (player) chars.push(player);
    const sorted = chars.slice().sort((a, b) => a.y - b.y);
    const shake = vfx ? vfx.getShake() : { x: 0, y: 0 };

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = '#0e1016';
    ctx.fillRect(0, 0, w, h);

    // Camera shake only moves the world layer.
    ctx.save();
    ctx.translate(shake.x, shake.y);

    // Cached layers.
    ctx.drawImage(this.floor, 0, 0, w, h);
    ctx.drawImage(this.decals, 0, 0, w, h);

    if (game) {
      drawArenaLights(ctx, chars, time);
      drawTelegraphs(ctx, game, time);
      drawPickups(ctx, game, time);
    }

    // Grounded shadows.
    for (const c of sorted) drawGroundShadow(ctx, c, time);

    if (vfx) vfx.drawAfterimages(ctx);

    // Characters: white hit-flash for enemies, emerald/gold flare for Doom.
    for (const c of sorted) {
      const isEnemy = c.id !== 'doom';
      if (isEnemy && c.hitFlash > 0) this.drawFlashCharacter(ctx, c, time, dt);
      else drawCharacter(ctx, c, time, dt);
      if (isEnemy && c.spawnT > 0) drawEntryFlash(ctx, c, time);
    }

    if (game) {
      drawRoots(ctx, game, time);
      drawStrangeBeams(ctx, game, time);
      if (player && player.id === 'doom') {
        drawGuard(ctx, game, time);
        drawSiphonBeam(ctx, game, time);
      }
      drawProjectiles(ctx, game, time);
      drawMuzzles(ctx, game);
    }

    if (vfx) vfx.drawWorld(ctx);
    ctx.restore();

    // Subtle corner vignette above the action.
    ctx.drawImage(this.vignette, 0, 0, w, h);

    // Diegetic low-HP edge pulse.
    if (game && game.state === 'playing' && player && player.id === 'doom') {
      drawLowHpPulse(ctx, w, h, player, time);
    }

    // Names and HP / STEAL overlays sit above the vignette.
    for (const c of sorted) drawCharacterLabel(ctx, c, time);
    if (game) drawEnemyOverlays(ctx, game, time);

    if (vfx) vfx.drawScreenFx(ctx);
    if (game && game.state === 'playing' && player && player.id === 'doom') {
      drawReticle(ctx, state.aim, game, time);
    }
    if (vfx) vfx.drawWords(ctx);
  }
}
