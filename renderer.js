/* ==========================================================================
   DOOM'S ARENA — stage renderer
   Bakes one high-resolution courtyard floor to an offscreen canvas at
   startup (and on resize). Per frame we only blit cached layers, draw
   additive stage lights, shadows, characters, labels, and a vignette.
   ========================================================================== */

import { drawCharacter, drawCharacterLabel, drawMandala, CHARACTER_SCALE } from './characters.js';
import { drawAllies } from './allies.js';

const TAU = Math.PI * 2;
const INK = '#090a0f';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const actorScale = (ch, fallback = 1) => (ch && ch.s ? ch.s : fallback) * CHARACTER_SCALE;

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

/* --------------------------------------------------------------------------
   Campaign biome floors — one procedural palette + geometry per arena
   -------------------------------------------------------------------------- */

const BIOMES = {
  midtown:   { bg: ['#12141b', '#15181f', '#0e1015'], pattern: 'concrete', seal: 'manhole', sealTint: '#00e676', details: ['crosswalk', 'tape'] },
  sanctum:   { bg: ['#1a130f', '#1e1713', '#110d0b'], pattern: 'planks',   seal: 'mandala', sealTint: '#ffd600', details: ['warmGlow'] },
  safehouse: { bg: ['#0f1115', '#121419', '#0b0d11'], pattern: 'concrete', seal: 'none',    sealTint: '#ff1744', details: ['redStrips', 'crates', 'chalk'] },
  baxter:    { bg: ['#0d1620', '#111b28', '#0a121b'], pattern: 'hex',      seal: 'hexseal', sealTint: '#9fd8ff', details: ['arcs'] },
  asgard:    { bg: ['#0f1720', '#121c26', '#0b1219'], pattern: 'stone',    seal: 'rune',    sealTint: '#00e5ff', details: ['mist'] },
  westview:  { bg: ['#120a15', '#180c1b', '#0c0610'], pattern: 'hex',      seal: 'cracks',  sealTint: '#ff1744', details: ['hexGlow'] },
  // ---- Chapter 2: Kamar-Taj & Avengers Tower ----
  kamartaj:  { bg: ['#1a1611', '#1d1913', '#100d0a'], pattern: 'slabs', seal: 'mandala', sealTint: '#ffb300', details: ['brassGrates', 'amberWash'], slabs: ['#241f18', '#2a241b', '#1f1a14', '#2d261c', '#221c15', '#272119'], grout: '#0d0b08', rot: -0.2, size: 7.4 },
  mirror:    { bg: ['#101425', '#13182b', '#0b0e1a'], pattern: 'slabs', seal: 'none', sealTint: '#9fd8ff', details: ['glassFolds'], slabs: ['#1b2238', '#1f2740', '#171d31', '#232b46', '#191f35', '#1d2439'], grout: '#080b14', rot: 0.12, size: 8.6 },
  vault:     { bg: ['#0f1412', '#121815', '#090d0b'], pattern: 'slabs', seal: 'mandala', sealTint: '#6fe0b0', details: ['vaultAlcoves', 'jadeMosaic'], slabs: ['#1a211d', '#1f2823', '#151b17', '#242e28', '#181e1a', '#1c2420'], grout: '#070a08', rot: -0.1, size: 7.0 },
  lobby:     { bg: ['#101216', '#13161b', '#0b0d10'], pattern: 'slabs', seal: 'avengersA', sealTint: '#7fd8e8', details: ['titaniumSeams', 'cyanStrip'], slabs: ['#1b1e24', '#20242b', '#171a20', '#252a32', '#191c22', '#1d2128'], grout: '#08090c', rot: 0, size: 6.6 },
  starkdeck: { bg: ['#0e1116', '#12161c', '#090b0f'], pattern: 'steel', seal: 'none', sealTint: '#ffd600', details: ['blueprintLines', 'cautionBays'], steel: ['#161b22', '#1a2028', '#13181e', '#1e252e', '#151a21', '#191f27'] },
  rooftop:   { bg: ['#0c0e13', '#0f1218', '#08090d'], pattern: 'slabs', seal: 'avengersA', sealTint: '#8a94a6', details: ['helipadRing', 'roofBeacons'], slabs: ['#15181e', '#191d24', '#12151a', '#1d2129', '#14171c', '#171b21'], grout: '#070809', rot: 0, size: 5.8 },
};

function paintHexGrid(g, w, h, B) {
  const crimson = B.seal === 'cracks';
  const ink = crimson ? '#07030a' : '#050b12';
  g.fillStyle = ink;
  g.fillRect(0, 0, w, h);
  const R = clamp(Math.min(w, h) / 11.2, 40, 76);
  const hw = Math.sqrt(3) * R;
  const vstep = R * 1.5;
  const cols = Math.ceil(w / hw) + 3;
  const rows = Math.ceil(h / vstep) + 3;
  const shades = crimson
    ? ['#25122a', '#2b152f', '#1e0e22', '#301736', '#1a0c1e', '#281330']
    : ['#17283a', '#1a2d41', '#142334', '#1d3247', '#122030', '#182a3d'];
  const hexPath = (cx, cy, rad) => {
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + k * Math.PI / 3;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
  };
  for (let r = -1; r < rows; r++) {
    for (let c = -1; c < cols; c++) {
      const cx = c * hw + (r & 1 ? hw / 2 : 0);
      const cy = r * vstep;
      const rv = hash2(c, r, 11);
      hexPath(cx, cy, R - 2.4);
      g.fillStyle = shades[Math.floor(rv * shades.length)];
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 3.6;
      g.stroke();
      if (rv > 0.58) {
        hexPath(cx, cy, R * 0.6);
        g.strokeStyle = crimson ? 'rgba(255,23,68,0.16)' : 'rgba(159,216,255,0.11)';
        g.lineWidth = 1.7;
        g.stroke();
      }
      if (rv < 0.24) {
        const cr = mulberry32((c * 73856093) ^ (r * 19349663) ^ 0x51f15e);
        g.beginPath();
        let px = cx + (cr() - 0.5) * R * 0.5;
        let py = cy + (cr() - 0.5) * R * 0.5;
        g.moveTo(px, py);
        let ang = cr() * TAU;
        for (let s = 0; s < 4; s++) {
          ang += (cr() - 0.5) * 1.2;
          px += Math.cos(ang) * R * (0.16 + cr() * 0.2);
          py += Math.sin(ang) * R * (0.16 + cr() * 0.2);
          g.lineTo(px, py);
        }
        g.strokeStyle = crimson ? 'rgba(255,23,68,0.42)' : 'rgba(4,8,13,0.68)';
        g.lineWidth = crimson ? 1.9 : 1.3;
        g.stroke();
      }
      if (rv > 0.9) {
        g.fillStyle = 'rgba(255,255,255,0.035)';
        g.fillRect(cx - 1.5, cy - R * 0.84, 3, R * 0.34);
      }
    }
  }
}

function paintPlanks(g, w, h, B) {
  g.fillStyle = '#0c0806';
  g.fillRect(0, 0, w, h);
  const ph = clamp(Math.min(w, h) / 26, 24, 40);
  const shades = ['#2a1e16', '#2f2219', '#251a13', '#33261c', '#221812', '#2c2017'];
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(-0.045);
  g.translate(-w * 0.78, -h * 0.78);
  const colsW = w * 1.56;
  const rows = Math.ceil((h * 1.56) / ph) + 1;
  for (let r = 0; r < rows; r++) {
    const y = r * ph;
    let x = -hash2(r, 3, 7) * 240;
    let bi = 0;
    while (x < colsW) {
      const len = 170 + hash2(r, bi, 9) * 220;
      const rv = hash2(r, bi, 13);
      g.fillStyle = shades[Math.floor(rv * shades.length)];
      g.fillRect(x + 1.5, y + 1.5, len - 3, ph - 3);
      g.strokeStyle = 'rgba(0,0,0,0.22)';
      g.lineWidth = 1;
      for (let k = 0; k < 2; k++) {
        const gy = y + ph * (0.3 + k * 0.36 + (rv - 0.5) * 0.1);
        g.beginPath();
        g.moveTo(x + 12, gy);
        g.bezierCurveTo(x + len * 0.3, gy - 3, x + len * 0.6, gy + 3, x + len - 10, gy);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,220,170,0.05)';
      g.fillRect(x + 3, y + 2.5, len - 6, 1.4);
      x += len;
      bi += 1;
    }
  }
  g.restore();
}

function paintStone(g, w, h, B) {
  g.fillStyle = '#070d13';
  g.fillRect(0, 0, w, h);
  const shades = ['#1a2731', '#1e2d39', '#17232c', '#22323f', '#141f28', '#1c2a35'];
  const rowH = clamp(Math.min(w, h) / 9.6, 54, 92);
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(0.03);
  g.translate(-w * 0.74, -h * 0.74);
  const rows = Math.ceil((h * 1.5) / rowH) + 1;
  const colsW = w * 1.5;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    let x = -((r % 2) * 70 + hash2(r, 5, 21) * 50);
    let bi = 0;
    while (x < colsW) {
      const len = 120 + hash2(r, bi, 23) * 170;
      const rv = hash2(r, bi, 29);
      g.beginPath();
      g.moveTo(x + 2, y + 3);
      g.lineTo(x + len - 4, y + 2 + (rv - 0.5) * 4);
      g.lineTo(x + len - 2, y + rowH - 4);
      g.lineTo(x + 5, y + rowH - 2 + (rv - 0.5) * 3);
      g.closePath();
      g.fillStyle = shades[Math.floor(rv * shades.length)];
      g.fill();
      g.strokeStyle = 'rgba(3,7,11,0.78)';
      g.lineWidth = 2.6;
      g.stroke();
      g.strokeStyle = 'rgba(180,220,240,0.05)';
      g.lineWidth = 1.2;
      g.stroke();
      if (rv < 0.32) {
        const cr = mulberry32((r * 374761393) ^ (bi * 668265263) ^ 0x77aa);
        g.beginPath();
        let px = x + len * (0.2 + cr() * 0.5);
        let py = y + 6;
        g.moveTo(px, py);
        for (let s = 0; s < 3; s++) {
          px += (cr() - 0.5) * 34;
          py += rowH * (0.18 + cr() * 0.14);
          g.lineTo(px, py);
        }
        g.strokeStyle = 'rgba(3,6,10,0.64)';
        g.lineWidth = 1.4;
        g.stroke();
      }
      x += len;
      bi += 1;
    }
  }
  g.restore();
}

function paintConcrete(g, w, h, B) {
  g.fillStyle = B.seal === 'manhole' ? '#0b0d12' : '#08090d';
  g.fillRect(0, 0, w, h);
  const tile = clamp(Math.min(w, h) / 5.9, 92, 160);
  const shades = B.seal === 'manhole'
    ? ['#1a1d25', '#1d2129', '#171a22', '#20242d', '#161920', '#1b1f28']
    : ['#181c23', '#1b1f27', '#151920', '#1e222b', '#141820', '#191d25'];
  g.save();
  g.translate(w / 2, h * 0.55);
  g.rotate(B.seal === 'manhole' ? -0.02 : 0.05);
  const half = Math.ceil(Math.hypot(w, h) / tile) + 2;
  for (let i = -half; i <= half; i++) {
    for (let j = -half; j <= half; j++) {
      const x = i * tile;
      const y = j * tile;
      const rv = hash2(i, j, 31 + (B.seal === 'manhole' ? 1 : 5));
      g.fillStyle = shades[Math.floor(rv * shades.length)];
      g.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      if (rv > 0.35) {
        g.fillStyle = 'rgba(190,200,215,0.055)';
        for (let k = 0; k < 4; k++) {
          const sx = x + hash2(i * 7 + k, j, 41) * tile;
          const sy = y + hash2(i, j * 7 + k, 43) * tile;
          g.fillRect(sx, sy, 2.2, 2.2);
        }
      }
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(x + 3, y + tile - 4.5, tile - 6, 2);
      if (rv < 0.24) {
        const cr = mulberry32((i * 73856093) ^ (j * 19349663) ^ 0x9e3779b9);
        g.beginPath();
        let px = x + tile * (0.15 + cr() * 0.6);
        let py = y + tile * (0.12 + cr() * 0.3);
        g.moveTo(px, py);
        let ang = 0.4 + cr() * 1.4;
        for (let k = 0; k < 4; k++) {
          ang += (cr() - 0.5) * 1.1;
          px += Math.cos(ang) * tile * (0.08 + cr() * 0.12);
          py += Math.sin(ang) * tile * (0.08 + cr() * 0.12);
          g.lineTo(px, py);
        }
        g.strokeStyle = 'rgba(4,6,10,0.64)';
        g.lineWidth = 1.3;
        g.stroke();
      }
    }
  }
  g.restore();
}

/** Large muted stone / marble / concrete slabs (Chapter 2 floors). */
function paintSlabs(g, w, h, B) {
  const shades = B.slabs;
  const grout = B.grout || '#08090c';
  const tile = clamp(Math.min(w, h) / (B.size || 7), 74, 150);
  const diag = Math.hypot(w, h);
  const cols = Math.ceil(diag / tile) + 4;
  const half = Math.ceil(cols / 2);
  g.save();
  g.translate(w * 0.5, h * 0.54);
  g.rotate(B.rot || 0);
  g.fillStyle = grout;
  g.fillRect(-half * tile, -half * tile, cols * tile, cols * tile);
  for (let i = -half; i <= half; i++) {
    for (let j = -half; j <= half; j++) {
      const x = i * tile;
      const y = j * tile;
      const r1 = hash2(i, j, 31 + (B.rot < 0 ? 7 : 0));
      const r2 = hash2(i, j, 47);
      // Stagger every other row like laid stone.
      const ox = (j & 1) ? tile * 0.5 : 0;
      g.fillStyle = shades[Math.floor(r1 * shades.length)];
      g.fillRect(x + ox + 2, y + 2, tile - 4, tile - 4);
      g.fillStyle = 'rgba(255,255,255,0.03)';
      g.fillRect(x + ox + 3, y + 3, tile - 6, 1.4);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(x + ox + 3, y + tile - 4, tile - 6, 1.8);
      if (r2 > 0.78) {
        g.strokeStyle = 'rgba(8,9,13,0.45)';
        g.lineWidth = 1.3;
        g.strokeRect(x + ox + 12, y + 12, tile - 24, tile - 24);
      }
      if (r2 < 0.13) {
        g.strokeStyle = 'rgba(4,5,8,0.5)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(x + ox + tile * 0.2, y + tile * (0.35 + r1 * 0.3));
        g.lineTo(x + ox + tile * 0.5, y + tile * (0.5 + r1 * 0.2));
        g.lineTo(x + ox + tile * 0.82, y + tile * 0.62);
        g.stroke();
      }
    }
  }
  g.restore();
}

/** Graphite steel plating with rivets and seams (Stark Workshop Deck). */
function paintSteelDeck(g, w, h, B) {
  const shades = B.steel;
  g.fillStyle = '#0a0c10';
  g.fillRect(0, 0, w, h);
  const pw = clamp(w / 6.2, 120, 220);
  const ph = clamp(h / 4.4, 86, 170);
  for (let j = -1; j * ph < h + ph; j++) {
    for (let i = -1; i * pw < w + pw; i++) {
      const x = i * pw + ((j & 1) ? pw * 0.35 : 0);
      const y = j * ph;
      const r1 = hash2(i, j, 61);
      g.fillStyle = shades[Math.floor(r1 * shades.length)];
      g.fillRect(x + 2, y + 2, pw - 4, ph - 4);
      g.fillStyle = 'rgba(210,225,245,0.035)';
      g.fillRect(x + 3, y + 3, pw - 6, 1.6);
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(x + 3, y + ph - 4, pw - 6, 2);
      // Corner rivets.
      g.fillStyle = 'rgba(190,205,225,0.10)';
      for (const [rx, ry] of [[10, 10], [pw - 12, 10], [10, ph - 12], [pw - 12, ph - 12]]) {
        g.beginPath();
        g.arc(x + rx, y + ry, 2.2, 0, TAU);
        g.fill();
      }
      if (r1 > 0.7) {
        g.strokeStyle = 'rgba(6,8,12,0.5)';
        g.lineWidth = 1.4;
        g.strokeRect(x + 16, y + 16, pw - 32, ph - 32);
      }
    }
  }
}

function paintSeal(g, w, h, B) {
  if (B.seal === 'none') return;
  const cx = w * 0.5;
  const cy = h * 0.56;
  const R = clamp(Math.min(w * 0.235, h * 0.32), 118, 285);
  g.save();
  g.translate(cx, cy);
  const tint = B.sealTint;

  if (B.seal === 'manhole') {
    g.beginPath(); g.arc(0, 0, R, 0, TAU);
    g.fillStyle = 'rgba(12,14,19,0.55)'; g.fill();
    g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
    g.beginPath(); g.arc(0, 0, R * 0.84, 0, TAU);
    g.strokeStyle = rgba(INK, 0.9); g.lineWidth = 6; g.stroke();
    g.strokeStyle = rgba(tint, 0.32); g.lineWidth = 2.4; g.stroke();
    g.strokeStyle = rgba('#ffd600', 0.42); g.lineWidth = 5;
    for (let k = 0; k < 24; k++) {
      const a = k * TAU / 24;
      g.beginPath();
      g.moveTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9);
      g.lineTo(Math.cos(a) * R * 0.985, Math.sin(a) * R * 0.985);
      g.stroke();
    }
    g.strokeStyle = rgba(INK, 0.75); g.lineWidth = 3.2;
    for (let k = 0; k < 5; k++) {
      const off = (k - 2) * R * 0.2;
      const len = Math.sqrt(Math.max(0, (R * 0.56) ** 2 - off * off));
      g.beginPath(); g.moveTo(-len, off); g.lineTo(len, off); g.stroke();
    }
    g.beginPath(); g.arc(0, 0, R * 0.16, 0, TAU);
    g.fillStyle = rgba(tint, 0.24); g.fill();
    g.strokeStyle = rgba(tint, 0.55); g.lineWidth = 2.6; g.stroke();
    const cr = mulberry32(0x4d1);
    for (let c = 0; c < 5; c++) {
      let a = cr() * TAU;
      let px = Math.cos(a) * R * 0.2;
      let py = Math.sin(a) * R * 0.2;
      g.beginPath(); g.moveTo(px, py);
      for (let s = 0; s < 4; s++) {
        a += (cr() - 0.5) * 1.1;
        px += Math.cos(a) * R * 0.14;
        py += Math.sin(a) * R * 0.14;
        g.lineTo(px, py);
      }
      g.strokeStyle = 'rgba(5,6,10,0.6)'; g.lineWidth = 1.6; g.stroke();
    }
  } else if (B.seal === 'mandala') {
    const disc = g.createRadialGradient(-R * 0.2, -R * 0.25, R * 0.1, 0, 0, R);
    disc.addColorStop(0, 'rgba(62,44,16,0.78)');
    disc.addColorStop(0.6, 'rgba(34,24,14,0.82)');
    disc.addColorStop(1, 'rgba(16,11,8,0.9)');
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = disc; g.fill();
    g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
    const rings = [[0.94, 6, rgba(INK, 0.9)], [0.94, 2.6, rgba('#ffd600', 0.62)], [0.8, 4.4, rgba(INK, 0.82)], [0.8, 2, rgba('#ffd600', 0.44)], [0.58, 5, rgba(INK, 0.82)], [0.58, 2.2, rgba('#ffb300', 0.52)], [0.34, 4, rgba(INK, 0.82)], [0.34, 2, rgba('#ffd600', 0.58)]];
    for (const [k, lw, col] of rings) {
      g.beginPath(); g.arc(0, 0, R * k, 0, TAU); g.strokeStyle = col; g.lineWidth = lw; g.stroke();
    }
    g.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = k * TAU / 16 - Math.PI / 2;
      const rr = k % 2 === 0 ? R * 0.76 : R * 0.3;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fillStyle = 'rgba(10,8,6,0.45)'; g.fill();
    g.strokeStyle = rgba(INK, 0.9); g.lineWidth = 4; g.stroke();
    g.strokeStyle = rgba('#ffd600', 0.52); g.lineWidth = 1.8; g.stroke();
    for (let k = 0; k < 8; k++) {
      g.save(); g.rotate(k * TAU / 8);
      g.beginPath(); g.ellipse(0, -R * 0.46, R * 0.07, R * 0.16, 0, 0, TAU);
      g.strokeStyle = rgba('#ffd600', 0.4); g.lineWidth = 2.2; g.stroke();
      g.restore();
    }
    g.beginPath(); g.arc(0, 0, R * 0.12, 0, TAU);
    g.fillStyle = rgba('#ffd600', 0.55); g.fill();
    g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
  } else if (B.seal === 'rune') {
    g.beginPath(); g.arc(0, 0, R, 0, TAU);
    g.fillStyle = 'rgba(10,18,26,0.62)'; g.fill();
    g.strokeStyle = INK; g.lineWidth = 7; g.stroke();
    const rings = [[0.92, 5, rgba('#00e5ff', 0.58)], [0.8, 5.4, rgba(INK, 0.85)], [0.76, 2, rgba('#9ff0ff', 0.36)], [0.44, 4.4, rgba(INK, 0.85)], [0.4, 2, rgba('#00e5ff', 0.4)]];
    for (const [k, lw, col] of rings) {
      g.beginPath(); g.arc(0, 0, R * k, 0, TAU); g.strokeStyle = col; g.lineWidth = lw; g.stroke();
    }
    g.lineCap = 'round';
    for (let k = 0; k < 12; k++) {
      g.save(); g.rotate(k * TAU / 12);
      g.beginPath();
      g.moveTo(0, -R * 0.56); g.lineTo(0, -R * 0.72);
      if (k % 3 === 0) { g.moveTo(-R * 0.06, -R * 0.63); g.lineTo(R * 0.06, -R * 0.63); }
      else if (k % 3 === 1) { g.moveTo(-R * 0.055, -R * 0.58); g.lineTo(R * 0.055, -R * 0.7); }
      else { g.moveTo(R * 0.055, -R * 0.58); g.lineTo(-R * 0.055, -R * 0.7); }
      g.strokeStyle = rgba('#9ff0ff', 0.62); g.lineWidth = 3.4; g.stroke();
      g.restore();
    }
    for (let k = 0; k < 3; k++) {
      g.save(); g.rotate(k * TAU / 3 + Math.PI / 6);
      g.beginPath(); g.moveTo(0, -R * 0.3); g.lineTo(R * 0.26, R * 0.15); g.lineTo(-R * 0.26, R * 0.15); g.closePath();
      g.strokeStyle = rgba(INK, 0.9); g.lineWidth = 6; g.stroke();
      g.strokeStyle = rgba('#00e5ff', 0.52); g.lineWidth = 2.4; g.stroke();
      g.restore();
    }
    g.beginPath(); g.arc(0, 0, R * 0.1, 0, TAU);
    g.fillStyle = rgba('#00e5ff', 0.36); g.fill();
    g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
  } else if (B.seal === 'hexseal') {
    const hexPath = (rad) => {
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + k * Math.PI / 3;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
    };
    hexPath(R); g.fillStyle = 'rgba(10,20,32,0.62)'; g.fill();
    g.strokeStyle = INK; g.lineWidth = 6.4; g.stroke();
    hexPath(R * 0.94); g.strokeStyle = rgba('#9fd8ff', 0.56); g.lineWidth = 2.6; g.stroke();
    hexPath(R * 0.7); g.strokeStyle = rgba(INK, 0.85); g.lineWidth = 5; g.stroke();
    hexPath(R * 0.7); g.strokeStyle = rgba('#9fd8ff', 0.38); g.lineWidth = 2.2; g.stroke();
    hexPath(R * 0.42); g.strokeStyle = rgba(INK, 0.85); g.lineWidth = 4; g.stroke();
    hexPath(R * 0.42); g.strokeStyle = rgba('#00e5ff', 0.52); g.lineWidth = 2; g.stroke();
    g.strokeStyle = rgba('#9fd8ff', 0.28); g.lineWidth = 2;
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + k * Math.PI / 3;
      g.beginPath();
      g.moveTo(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42);
      g.lineTo(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7);
      g.stroke();
    }
    g.beginPath(); g.arc(0, 0, R * 0.12, 0, TAU);
    g.fillStyle = rgba('#9fd8ff', 0.42); g.fill();
    g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
  } else if (B.seal === 'avengersA') {
    // Muted low-contrast Avengers "A" circle: helipad mark / lobby floor inlay.
    const tint = B.sealTint || '#7fd8e8';
    g.beginPath(); g.arc(0, 0, R, 0, TAU);
    g.fillStyle = 'rgba(8,10,14,0.34)'; g.fill();
    g.strokeStyle = rgba(INK, 0.78); g.lineWidth = 7; g.stroke();
    g.beginPath(); g.arc(0, 0, R * 0.9, 0, TAU);
    g.strokeStyle = rgba(tint, 0.2); g.lineWidth = 4; g.stroke();
    g.beginPath(); g.arc(0, 0, R * 0.62, 0, TAU);
    g.strokeStyle = rgba(INK, 0.5); g.lineWidth = 3; g.stroke();
    // Block "A" glyph with arrow crossbar.
    g.lineJoin = 'miter';
    g.lineCap = 'butt';
    const aW = R * 0.46;
    g.beginPath();
    g.moveTo(0, -R * 0.58);
    g.lineTo(aW, R * 0.5);
    g.lineTo(aW * 0.52, R * 0.5);
    g.lineTo(0, -R * 0.06);
    g.lineTo(-aW * 0.52, R * 0.5);
    g.lineTo(-aW, R * 0.5);
    g.closePath();
    g.fillStyle = 'rgba(12,14,18,0.6)'; g.fill();
    g.strokeStyle = rgba(tint, 0.26); g.lineWidth = 3.2; g.stroke();
    g.beginPath();
    g.moveTo(-aW * 0.62, R * 0.14);
    g.lineTo(0, R * 0.02);
    g.lineTo(aW * 0.62, R * 0.14);
    g.strokeStyle = rgba(INK, 0.72); g.lineWidth = 6; g.stroke();
    g.strokeStyle = rgba(tint, 0.22); g.lineWidth = 2.4; g.stroke();
  } else if (B.seal === 'cracks') {
    const cr = mulberry32(0x5ca7);
    for (let k = 0; k < 14; k++) {
      const a = cr() * TAU;
      const rr = R * (0.15 + cr() * 0.8);
      const sz = R * (0.08 + cr() * 0.14);
      g.save();
      g.translate(Math.cos(a) * rr, Math.sin(a) * rr);
      g.rotate(cr() * TAU);
      g.beginPath();
      g.moveTo(-sz, 0); g.lineTo(0, -sz * 0.7); g.lineTo(sz, sz * 0.2); g.lineTo(-sz * 0.2, sz * 0.8);
      g.closePath();
      g.fillStyle = 'rgba(12,5,14,0.78)'; g.fill();
      g.strokeStyle = rgba(INK, 0.9); g.lineWidth = 3; g.stroke();
      g.restore();
    }
    for (let k = 0; k < 9; k++) {
      let ang = k * TAU / 9 + cr() * 0.4;
      let px = 0;
      let py = 0;
      g.beginPath(); g.moveTo(0, 0);
      for (let s = 0; s < 5; s++) {
        ang += (cr() - 0.5) * 0.7;
        px += Math.cos(ang) * R * (0.18 + cr() * 0.22);
        py += Math.sin(ang) * R * (0.18 + cr() * 0.22);
        g.lineTo(px, py);
      }
      g.lineJoin = 'round';
      g.strokeStyle = rgba(INK, 0.88); g.lineWidth = 7.5; g.stroke();
      g.strokeStyle = rgba('#ff1744', 0.72); g.lineWidth = 3.2; g.stroke();
      g.strokeStyle = 'rgba(255,220,230,0.8)'; g.lineWidth = 1.2; g.stroke();
    }
  }
  g.restore();
}

const BIOME_DETAILS = {
  crosswalk(g, w, h) {
    g.save();
    g.translate(w * 0.5, h * 0.3);
    g.rotate(-0.05);
    const bandW = Math.min(w * 0.86, 1200);
    const bandH = Math.min(h * 0.16, 130);
    g.fillStyle = 'rgba(6,8,12,0.35)';
    g.fillRect(-bandW / 2 - 14, -bandH / 2 - 10, bandW + 28, bandH + 20);
    for (let x = -bandW / 2 + 14; x < bandW / 2 - 18; x += 58) {
      g.fillStyle = 'rgba(226,232,240,0.095)';
      g.beginPath();
      g.moveTo(x, -bandH / 2);
      g.lineTo(x + 30, -bandH / 2);
      g.lineTo(x + 22, bandH / 2);
      g.lineTo(x - 8, bandH / 2);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(6,8,12,0.4)';
      g.lineWidth = 2;
      g.stroke();
    }
    g.restore();
  },
  tape(g, w, h) {
    const strip = (cx, cy, len, ang) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(ang);
      g.fillStyle = 'rgba(9,10,15,0.5)';
      g.fillRect(-len / 2 - 5, -17, len + 10, 34);
      g.fillStyle = 'rgba(255,214,0,0.5)';
      g.fillRect(-len / 2, -12, len, 24);
      g.fillStyle = 'rgba(9,10,15,0.75)';
      for (let x = -len / 2 + 8; x < len / 2 - 18; x += 46) {
        g.save();
        g.translate(x, 0);
        g.rotate(0.5);
        g.fillRect(0, -14, 14, 28);
        g.restore();
      }
      g.restore();
    };
    strip(w * 0.2, h * 0.66, Math.min(w * 0.34, 360), -0.42);
    strip(w * 0.82, h * 0.34, Math.min(w * 0.3, 320), 0.36);
  },
  warmGlow(g, w, h) {
    const grd = g.createRadialGradient(w * 0.5, h * 0.56, 20, w * 0.5, h * 0.56, Math.max(w, h) * 0.55);
    grd.addColorStop(0, 'rgba(255,214,0,0.14)');
    grd.addColorStop(0.5, 'rgba(255,170,40,0.055)');
    grd.addColorStop(1, 'rgba(255,170,40,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  },
  redStrips(g, w, h) {
    const strip = (x, y, sw, sh) => {
      const gr = g.createLinearGradient(x, y, x + sw, y + sh);
      gr.addColorStop(0, 'rgba(255,23,68,0.16)');
      gr.addColorStop(0.55, 'rgba(255,23,68,0.05)');
      gr.addColorStop(1, 'rgba(255,23,68,0)');
      g.fillStyle = gr;
      g.fillRect(x, y, sw, sh);
    };
    strip(0, h * 0.13, w * 0.36, h * 0.05);
    strip(w, h * 0.13, -w * 0.36, h * 0.05);
    strip(w * 0.2, h * 0.93, w * 0.6, h * 0.05);
    g.fillStyle = 'rgba(255,90,110,0.35)';
    g.fillRect(w * 0.1, h * 0.165, w * 0.16, 3);
    g.fillRect(w * 0.74, h * 0.165, w * 0.16, 3);
  },
  crates(g, w, h) {
    const crate = (x, y, size, rot) => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.fillStyle = 'rgba(5,6,10,0.5)';
      g.fillRect(-size / 2 + 8, -size / 2 + 10, size, size);
      g.fillStyle = '#1c232d';
      g.fillRect(-size / 2, -size / 2, size, size);
      g.strokeStyle = INK;
      g.lineWidth = 4;
      g.strokeRect(-size / 2, -size / 2, size, size);
      g.strokeStyle = 'rgba(6,8,12,0.85)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-size / 2, -size / 2); g.lineTo(size / 2, size / 2);
      g.moveTo(size / 2, -size / 2); g.lineTo(-size / 2, size / 2);
      g.stroke();
      g.strokeStyle = 'rgba(160,180,210,0.09)';
      g.lineWidth = 1.6;
      g.strokeRect(-size / 2 + 8, -size / 2 + 8, size - 16, size - 16);
      g.restore();
    };
    const cs = clamp(Math.min(w, h) / 8.5, 60, 96);
    crate(w * 0.12, h * 0.35, cs, -0.1);
    crate(w * 0.88, h * 0.6, cs * 0.9, 0.12);
    crate(w * 0.84, h * 0.86, cs * 0.8, -0.06);
  },
  chalk(g, w, h) {
    g.save();
    g.translate(w * 0.3, h * 0.79);
    g.rotate(-0.16);
    const k = clamp(Math.min(w, h) / 760, 0.7, 1.2);
    g.scale(k, k);
    g.strokeStyle = 'rgba(226,232,240,0.34)';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath(); g.arc(-62, 0, 15, 0, TAU); g.stroke();
    g.beginPath();
    g.moveTo(-46, -4); g.lineTo(10, -10); g.lineTo(52, -34); g.lineTo(86, -22);
    g.moveTo(10, -10); g.lineTo(50, 26); g.lineTo(92, 20);
    g.moveTo(-18, -2); g.lineTo(-42, -34); g.lineTo(-22, -58);
    g.stroke();
    g.restore();
  },
  arcs(g, w, h) {
    g.save();
    g.translate(w * 0.86, h * 0.14);
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(0, 0, 120 + i * 84, Math.PI * 0.45, Math.PI * 1.18);
      g.strokeStyle = 'rgba(4,10,18,0.6)';
      g.lineWidth = 7;
      g.stroke();
      g.strokeStyle = `rgba(210,235,255,${(0.14 - i * 0.025).toFixed(3)})`;
      g.lineWidth = 3;
      g.stroke();
    }
    g.restore();
  },
  mist(g, w, h) {
    const mg = g.createLinearGradient(0, 0, w, 0);
    mg.addColorStop(0, 'rgba(0,229,255,0.13)');
    mg.addColorStop(0.22, 'rgba(0,229,255,0)');
    mg.addColorStop(0.78, 'rgba(0,229,255,0)');
    mg.addColorStop(1, 'rgba(0,229,255,0.13)');
    g.fillStyle = mg;
    g.fillRect(0, 0, w, h);
    const bg = g.createLinearGradient(0, h * 0.7, 0, h);
    bg.addColorStop(0, 'rgba(0,229,255,0)');
    bg.addColorStop(1, 'rgba(0,229,255,0.11)');
    g.fillStyle = bg;
    g.fillRect(0, h * 0.7, w, h * 0.3);
  },
  hexGlow(g, w, h) {
    const gr = g.createRadialGradient(w * 0.5, h * 0.52, Math.min(w, h) * 0.3, w * 0.5, h * 0.52, Math.hypot(w, h) * 0.56);
    gr.addColorStop(0, 'rgba(255,45,111,0)');
    gr.addColorStop(0.7, 'rgba(255,45,111,0.055)');
    gr.addColorStop(1, 'rgba(160,40,220,0.17)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  },
};

/* ---- Chapter 2 biome detail overlays (border-weighted, quiet centre) ---- */
Object.assign(BIOME_DETAILS, {
  brassGrates(g, w, h) {
    const id = g.createLinearGradient(0, 0, 0, h * 0.2);
    id.addColorStop(0, 'rgba(8,6,4,0.5)'); id.addColorStop(1, 'rgba(8,6,4,0)');
    g.fillStyle = id; g.fillRect(0, 0, w, h * 0.2);
    const k = clamp(Math.min(w, h) / 820, 0.7, 1.2);
    for (const [cx, cy, gw, gh] of [[w * 0.12, h * 0.82, 120, 64], [w * 0.88, h * 0.2, 120, 64], [w * 0.82, h * 0.86, 92, 52]]) {
      g.save();
      g.translate(cx, cy);
      g.scale(k, k);
      g.fillStyle = 'rgba(10,8,5,0.72)';
      g.fillRect(-gw / 2 - 6, -gh / 2 - 6, gw + 12, gh + 12);
      g.fillStyle = '#3a2c16';
      g.fillRect(-gw / 2, -gh / 2, gw, gh);
      g.strokeStyle = INK; g.lineWidth = 4;
      g.strokeRect(-gw / 2, -gh / 2, gw, gh);
      g.strokeStyle = 'rgba(255,179,0,0.28)'; g.lineWidth = 2.4;
      for (let x = -gw / 2 + 14; x < gw / 2; x += 20) {
        g.beginPath(); g.moveTo(x, -gh / 2 + 6); g.lineTo(x, gh / 2 - 6); g.stroke();
      }
      g.restore();
    }
  },
  amberWash(g, w, h) {
    const gr = g.createRadialGradient(w * 0.5, h * 0.52, Math.min(w, h) * 0.32, w * 0.5, h * 0.52, Math.hypot(w, h) * 0.56);
    gr.addColorStop(0, 'rgba(255,170,40,0)');
    gr.addColorStop(0.72, 'rgba(255,160,40,0.05)');
    gr.addColorStop(1, 'rgba(255,140,0,0.16)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  },
  glassFolds(g, w, h) {
    // Faint translucent geometric glass-fold fractures near the border.
    const cr = mulberry32(0x91a55);
    const fold = (x, y, s, rot) => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.beginPath();
      g.moveTo(-s, s * 0.8); g.lineTo(-s * 0.2, -s * 0.7); g.lineTo(s, -s * 0.2); g.lineTo(s * 0.4, s * 0.9);
      g.closePath();
      const gr = g.createLinearGradient(-s, -s, s, s);
      gr.addColorStop(0, 'rgba(159,216,255,0.10)');
      gr.addColorStop(0.5, 'rgba(159,216,255,0.02)');
      gr.addColorStop(1, 'rgba(10,14,30,0.24)');
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(9,10,15,0.5)'; g.lineWidth = 3; g.stroke();
      g.beginPath();
      g.moveTo(-s * 0.2, -s * 0.7); g.lineTo(s * 0.12, s * 0.1); g.lineTo(s * 0.4, s * 0.9);
      g.strokeStyle = 'rgba(200,232,255,0.16)'; g.lineWidth = 1.6; g.stroke();
      g.restore();
    };
    const spots = [[0.05, 0.16], [0.94, 0.22], [0.07, 0.8], [0.93, 0.82], [0.5, 0.06], [0.5, 0.95], [0.2, 0.06], [0.8, 0.94]];
    for (const [fx, fy] of spots) {
      fold(w * fx, h * fy, (44 + cr() * 38) * clamp(Math.min(w, h) / 760, 0.7, 1.2), (cr() - 0.5) * 1.3);
    }
    g.strokeStyle = 'rgba(159,216,255,0.07)';
    g.lineWidth = 1.4;
    g.strokeRect(w * 0.03, h * 0.04, w * 0.94, h * 0.92);
  },
  vaultAlcoves(g, w, h) {
    // Deep alcove shadows hugging the border.
    for (const [x, y, sw, sh] of [[0, 0, w * 0.11, h], [w * 0.89, 0, w * 0.11, h]]) {
      const gr = g.createLinearGradient(x === 0 ? w * 0.11 : w * 0.89, 0, x === 0 ? 0 : w, 0);
      gr.addColorStop(0, 'rgba(4,7,6,0)');
      gr.addColorStop(1, 'rgba(4,7,6,0.72)');
      g.fillStyle = gr; g.fillRect(x, y, sw, sh);
    }
    g.fillStyle = 'rgba(6,10,8,0.6)';
    for (let i = 0; i < 5; i++) {
      const ax = i * (w / 5) + w * 0.04;
      g.fillRect(ax, 0, w * 0.032, h * 0.055);
      g.fillRect(ax, h * 0.945, w * 0.032, h * 0.055);
    }
  },
  jadeMosaic(g, w, h) {
    const gr = g.createRadialGradient(w * 0.5, h * 0.54, Math.min(w, h) * 0.12, w * 0.5, h * 0.54, Math.min(w, h) * 0.48);
    gr.addColorStop(0, 'rgba(111,224,176,0.05)');
    gr.addColorStop(0.75, 'rgba(60,150,120,0.03)');
    gr.addColorStop(1, 'rgba(111,224,176,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  },
  titaniumSeams(g, w, h) {
    g.strokeStyle = 'rgba(190,205,225,0.07)'; g.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      const x = w * i / 6;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    }
    g.fillStyle = 'rgba(190,205,225,0.12)';
    for (let i = 1; i < 6; i++) for (let j = 1; j < 5; j++) {
      g.beginPath(); g.arc(w * i / 6, h * j / 5, 2.4, 0, TAU); g.fill();
    }
  },
  cyanStrip(g, w, h) {
    for (const y of [h * 0.05, h * 0.95]) {
      const gr = g.createLinearGradient(0, y - 10, 0, y + 10);
      gr.addColorStop(0, 'rgba(127,216,232,0)');
      gr.addColorStop(0.5, 'rgba(127,216,232,0.16)');
      gr.addColorStop(1, 'rgba(127,216,232,0)');
      g.fillStyle = gr; g.fillRect(0, y - 10, w, 20);
      g.fillStyle = 'rgba(9,10,15,0.7)'; g.fillRect(0, y - 1.4, w, 2.8);
    }
  },
  blueprintLines(g, w, h) {
    g.save();
    g.strokeStyle = 'rgba(120,150,190,0.12)';
    g.lineWidth = 1.2;
    const step = clamp(Math.min(w, h) / 16, 34, 58);
    for (let x = step; x < w; x += step * 2) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    }
    for (let y = step; y < h; y += step * 2) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }
    // Faint schematic arcs + measurement ticks near corners.
    g.strokeStyle = 'rgba(140,175,215,0.16)';
    g.beginPath(); g.arc(w * 0.9, h * 0.1, 74, 0.2, Math.PI * 1.1); g.stroke();
    g.beginPath(); g.arc(w * 0.1, h * 0.9, 64, Math.PI * 0.9, Math.PI * 1.9); g.stroke();
    g.restore();
  },
  cautionBays(g, w, h) {
    const bay = (x, y, bw, bh) => {
      g.save();
      g.beginPath(); g.rect(x, y, bw, bh); g.clip();
      g.fillStyle = 'rgba(14,12,6,0.72)'; g.fillRect(x, y, bw, bh);
      g.strokeStyle = 'rgba(255,214,0,0.34)'; g.lineWidth = 12;
      for (let k = -bh; k < bw + bh; k += 26) {
        g.beginPath(); g.moveTo(x + k, y + bh); g.lineTo(x + k + bh, y); g.stroke();
      }
      g.restore();
      g.strokeStyle = INK; g.lineWidth = 4; g.strokeRect(x, y, bw, bh);
      g.strokeStyle = 'rgba(255,214,0,0.28)'; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, bw - 10, bh - 10);
    };
    const bw = clamp(w * 0.13, 84, 150);
    const bh = clamp(h * 0.085, 46, 76);
    bay(w * 0.02, h * 0.03, bw, bh);
    bay(w * 0.98 - bw, h * 0.03, bw, bh);
    bay(w * 0.02, h * 0.97 - bh, bw, bh);
    bay(w * 0.98 - bw, h * 0.97 - bh, bw, bh);
  },
  helipadRing(g, w, h) {
    // Faint weathered circular helipad seam under the "A" seal.
    g.save();
    g.strokeStyle = 'rgba(6,7,10,0.55)';
    g.lineWidth = 4;
    g.setLineDash([22, 16]);
    g.beginPath();
    g.ellipse(w * 0.5, h * 0.56, Math.min(w, h) * 0.34, Math.min(w, h) * 0.33, 0, 0, TAU);
    g.stroke();
    g.restore();
  },
  roofBeacons(g, w, h) {
    // Dim red aircraft-beacon dots around the rooftop rim.
    const n = 14;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const x = u * w;
      const y = i % 2 ? h * 0.94 : h * 0.06;
      g.fillStyle = 'rgba(9,10,15,0.85)';
      g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,50,60,0.55)';
      g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,170,170,0.5)';
      g.beginPath(); g.arc(x - 1, y - 1, 1.2, 0, TAU); g.fill();
    }
    for (const x of [w * 0.05, w * 0.95]) {
      for (let j = 0; j < 4; j++) {
        const y = h * (0.18 + j * 0.22);
        g.fillStyle = 'rgba(9,10,15,0.85)';
        g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,50,60,0.5)';
        g.beginPath(); g.arc(x, y, 3.2, 0, TAU); g.fill();
      }
    }
  },
});

/** Bake the arena floor for the active campaign biome (falls back to Latveria). */
function paintFloor(g, w, h, biomeKey) {
  const B = BIOMES[biomeKey];
  if (!B) { paintFloorCourtyard(g, w, h); return; }

  const base = g.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, B.bg[0]);
  base.addColorStop(0.5, B.bg[1]);
  base.addColorStop(1, B.bg[2]);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  if (B.pattern === 'hex') paintHexGrid(g, w, h, B);
  else if (B.pattern === 'planks') paintPlanks(g, w, h, B);
  else if (B.pattern === 'stone') paintStone(g, w, h, B);
  else if (B.pattern === 'slabs') paintSlabs(g, w, h, B);
  else if (B.pattern === 'steel') paintSteelDeck(g, w, h, B);
  else paintConcrete(g, w, h, B);

  paintSeal(g, w, h, B);
  for (const d of B.details) {
    const fn = BIOME_DETAILS[d];
    if (fn) fn(g, w, h, B);
  }

  // Broad top/bottom shade for scene depth.
  const shade = g.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(5,6,10,0.42)');
  shade.addColorStop(0.32, 'rgba(5,6,10,0.05)');
  shade.addColorStop(0.72, 'rgba(5,6,10,0.03)');
  shade.addColorStop(1, 'rgba(3,4,7,0.5)');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);

  // Ben-Day halftone dots in the shadowed corners.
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

function paintFloorCourtyard(g, w, h) {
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
    const cs = actorScale(c);
    switch (c.id) {
      case 'doom':
        color = '#00e676';
        alpha = 0.105 + 0.025 * Math.sin(t * 2.6);
        radius = 195 * cs;
        lift = 12 * cs;
        break;
      case 'strange':
        color = '#ffd600';
        alpha = 0.05;
        radius = 135 * cs;
        lift = 20 * cs;
        break;
      case 'wanda':
        color = '#ff1744';
        alpha = 0.06;
        radius = 145 * cs;
        lift = 18 * cs;
        break;
      case 'thor':
        color = '#00e5ff';
        alpha = 0.05;
        radius = 125 * cs;
        lift = 16 * cs;
        break;
      case 'spider':
        color = '#ff1744';
        alpha = 0.032;
        radius = 105 * cs;
        lift = 8 * cs;
        break;
      default:
        color = '#4f7dff';
        alpha = 0.036;
        radius = 100 * cs;
        lift = 8 * cs;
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
  const s = actorScale(c);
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
    } else if (tg.kind === 'reedSlam') {
      const R = tg.radius;
      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.scale(1, 0.62);
      const g = ctx.createRadialGradient(0, 0, R * 0.15, 0, 0, R);
      g.addColorStop(0, `rgba(232,240,255,${0.06 + 0.16 * u})`);
      g.addColorStop(0.75, `rgba(0,229,255,${0.06 + 0.12 * u})`);
      g.addColorStop(1, 'rgba(0,229,255,0.02)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.9);
      ctx.lineWidth = 10 * s;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#e8f0ff', 0.65 + 0.3 * Math.sin(t * 16 + tg.x));
      ctx.lineWidth = 4.5 * s;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#00e5ff', 0.85);
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath(); ctx.arc(0, 0, R * (0.15 + 0.85 * u), 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (tg.kind === 'hexZone') {
      const R = tg.radius;
      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.scale(1, 0.72);
      ctx.globalAlpha = 0.85;
      const g = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
      g.addColorStop(0, `rgba(255,45,111,${0.08 + 0.16 * u})`);
      g.addColorStop(0.8, `rgba(255,23,68,${0.05 + 0.1 * u})`);
      g.addColorStop(1, 'rgba(255,45,111,0.02)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.85);
      ctx.lineWidth = 8 * s;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#ff2d6f', 0.55 + 0.4 * Math.sin(t * 18));
      ctx.lineWidth = 3.4 * s;
      ctx.setLineDash([12 * s, 10 * s]);
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = rgba('#ffd0e0', 0.85);
      ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.arc(0, 0, R * (0.12 + 0.88 * u), 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (tg.kind === 'hexOrbs') {
      ctx.save();
      ctx.translate(tg.x, tg.y);
      const pulse = 0.5 + 0.5 * Math.sin(t * 22);
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sx * 78 * s, 0, (30 + 8 * pulse) * s, 0, TAU);
        ctx.strokeStyle = rgba(INK, 0.85);
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx * 78 * s, 0, (16 + 4 * pulse) * s, 0, TAU);
        ctx.strokeStyle = rgba('#ff2d6f', 0.92);
        ctx.lineWidth = 3.6;
        ctx.stroke();
      }
      ctx.restore();
    } else if (tg.kind === 'wongWhip') {
      // Curved golden Mandala Whip sweep arc.
      const R = tg.radius * (0.35 + 0.65 * u);
      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, tg.angle - tg.arc, tg.angle + tg.arc);
      ctx.closePath();
      ctx.fillStyle = `rgba(255,214,0,${(0.06 + 0.16 * u).toFixed(3)})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius, tg.angle - tg.arc, tg.angle + tg.arc);
      ctx.strokeStyle = rgba(INK, 0.8);
      ctx.lineWidth = 10 * s;
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#ffd600', 0.35 + 0.4 * u);
      ctx.lineWidth = 4.2 * s;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, tg.radius * (0.3 + 0.68 * u), tg.angle - tg.arc, tg.angle + tg.arc);
      ctx.strokeStyle = rgba('#fff7c2', 0.75);
      ctx.lineWidth = 3 * s;
      ctx.stroke();
      ctx.restore();
    } else if (tg.kind === 'missile') {
      // Telegraphed Micro-Missile impact circle.
      const R = tg.radius;
      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.scale(1, 0.72);
      const g2 = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
      g2.addColorStop(0, `rgba(255,90,60,${0.06 + 0.2 * u})`);
      g2.addColorStop(0.8, `rgba(255,90,60,${0.04 + 0.1 * u})`);
      g2.addColorStop(1, 'rgba(255,90,60,0.02)');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.9);
      ctx.lineWidth = 9 * s;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#ff5a3c', 0.6 + 0.35 * Math.sin(t * 20 + tg.x));
      ctx.lineWidth = 4.2 * s;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
      ctx.setLineDash([10 * s, 9 * s]);
      ctx.strokeStyle = rgba('#7fe9ff', 0.7);
      ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.arc(0, 0, R * (0.15 + 0.82 * u), 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // Aim ticks.
      ctx.save();
      ctx.translate(tg.x, tg.y);
      ctx.strokeStyle = rgba('#ffd0c0', 0.85);
      ctx.lineCap = 'round';
      ctx.lineWidth = 3 * s;
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.52);
        ctx.lineTo(Math.cos(a) * R * 1.14, Math.sin(a) * R * 0.82);
        ctx.stroke();
      }
      ctx.restore();
    } else if (tg.kind === 'mordoVault') {
      // Staff vault-slam lane warning.
      const x2 = tg.x + tg.dirX * tg.length;
      const y2 = tg.y + tg.dirY * tg.length;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(INK, 0.85);
      ctx.lineWidth = tg.width + 12;
      ctx.beginPath(); ctx.moveTo(tg.x, tg.y); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(tg.color || '#8ff0c4', 0.16 + 0.26 * u);
      ctx.lineWidth = tg.width;
      ctx.beginPath(); ctx.moveTo(tg.x, tg.y); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = rgba('#fff7c2', 0.55 + 0.35 * Math.sin(t * 18));
      ctx.lineWidth = 3 * s;
      ctx.setLineDash([12 * s, 10 * s]);
      ctx.lineDashOffset = -t * 60;
      ctx.beginPath(); ctx.moveTo(tg.x, tg.y); ctx.lineTo(x2, y2); ctx.stroke();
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
      const tier = p.tier || 0;
      const len = (34 + tier * 6) * s;
      const tx = p.x - ux * len;
      const ty = p.y - uy * len;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = rgba(INK, 0.85);
      ctx.lineWidth = (9 + tier * 1.8) * s;
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#00a859', 0.6);
      ctx.lineWidth = (11 + tier * 2.2) * s;
      ctx.stroke();
      ctx.strokeStyle = tier >= 2 ? '#5dffb0' : '#00e676';
      ctx.lineWidth = (4.4 + tier * 1.15) * s;
      ctx.stroke();
      ctx.strokeStyle = '#eafff2';
      ctx.lineWidth = (1.8 + tier * 0.35) * s;
      ctx.stroke();
      const glowR = (19 + tier * 5) * s;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
      g.addColorStop(0, 'rgba(185,246,202,0.9)');
      g.addColorStop(0.35, 'rgba(0,230,118,0.45)');
      g.addColorStop(1, 'rgba(0,230,118,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glowR, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'allyBolt') {
      // Doombot emerald bolt.
      const sp = Math.hypot(p.vx, p.vy) || 1;
      const ux = p.vx / sp;
      const uy = p.vy / sp;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - ux * 20 * s, p.y - uy * 20 * s);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = rgba(INK, 0.85);
      ctx.lineWidth = 7 * s;
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#00e676';
      ctx.lineWidth = 3.4 * s;
      ctx.stroke();
      ctx.strokeStyle = '#eafff2';
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 14 * s);
      g.addColorStop(0, 'rgba(214,255,236,0.9)');
      g.addColorStop(0.4, 'rgba(0,229,255,0.4)');
      g.addColorStop(1, 'rgba(0,229,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14 * s, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'hexBolt') {
      // Coven Witch emerald-violet hex bolt.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius * 2.6);
      g.addColorStop(0, 'rgba(240,230,255,0.85)');
      g.addColorStop(0.4, 'rgba(179,136,255,0.55)');
      g.addColorStop(1, 'rgba(179,136,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 2.6, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(p.x, p.y);
      ctx.rotate(p.age * 5);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = k * TAU / 6;
        const px = Math.cos(a) * p.radius;
        const py = Math.sin(a) * p.radius;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#b388ff';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3 * s;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.42, 0, TAU);
      ctx.fillStyle = '#b9f6ca';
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
    } else if (p.kind === 'hammer') {
      // Spinning Mjolnir boomerang.
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, 42 * s);
      hg.addColorStop(0, 'rgba(0,229,255,0.55)');
      hg.addColorStop(1, 'rgba(0,229,255,0)');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(0, 0, 42 * s, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.rotate(p.spin || 0);
      ctx.fillStyle = '#5d3c22';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2 * s;
      ctx.fillRect(-4 * s, -p.radius * 1.85, 8 * s, p.radius * 1.7);
      ctx.strokeRect(-4 * s, -p.radius * 1.85, 8 * s, p.radius * 1.7);
      ctx.beginPath();
      ctx.rect(-p.radius * 1.3, -p.radius * 1.3, p.radius * 2.6, p.radius * 1.45);
      ctx.fillStyle = '#c9d6e3';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.6 * s;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-p.radius * 0.9, -p.radius * 1.0, p.radius * 1.8, 3 * s);
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(-p.radius * 0.5, -p.radius * 0.3, p.radius, 2.8 * s);
      ctx.restore();
    } else if (p.kind === 'repulsor') {
      // Repulsor bolt: ink outline, colored band, blazing white core.
      ctx.save();
      ctx.translate(p.x, p.y);
      const col = p.color || '#7fe9ff';
      const r = p.radius;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 3);
      g.addColorStop(0, rgba('#ffffff', 0.7));
      g.addColorStop(0.45, rgba(col, 0.4));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r * 3, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath(); ctx.arc(0, 0, r + 3.2 * s, 0, TAU);
      ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = col; ctx.fill();
      ctx.beginPath(); ctx.arc(-r * 0.1, -r * 0.1, r * 0.46, 0, TAU);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.restore();
    } else if (p.kind === 'bindingRing') {
      // Mordo's rotating emerald-gold Binding Ring.
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.t || 0) * 9 + (p.age || 0) * 3);
      const r = p.ringR || 16 * s;
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(INK, 0.92); ctx.lineWidth = 9 * s;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#ffd600', 0.3); ctx.lineWidth = 7 * s;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#ffd600'; ctx.lineWidth = 3.6 * s;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath(); ctx.arc(0, 0, r, k * TAU / 4 + 0.15, k * TAU / 4 + 1.15); ctx.stroke();
      }
      ctx.strokeStyle = '#8ff0c4'; ctx.lineWidth = 2.4 * s;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.58, 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (p.kind === 'shield' || p.kind === 'vibShield') {
      // Spinning Vibranium shield (enemy Cap throw / Doom's stolen ricochet).
      ctx.save();
      ctx.translate(p.x, p.y);
      const r = p.radius;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(p.kind === 'vibShield' ? '#6fd8ff' : '#9fe4ff', 0.35);
      ctx.lineWidth = 6 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-p.vx * 0.045, -p.vy * 0.045); ctx.lineTo(0, 0); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.rotate(p.spin || 0);
      ctx.beginPath(); ctx.arc(0, 0, r + 3.2 * s, 0, TAU);
      ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = '#c41a2e'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, TAU); ctx.fillStyle = '#f1f4f8'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.fillStyle = '#c41a2e'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.44, 0, TAU); ctx.fillStyle = '#d7dee8'; ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.85); ctx.lineWidth = 1.8 * s;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.stroke();
      // Central star.
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = k * TAU / 10 - Math.PI / 2;
        const rr = k % 2 === 0 ? r * 0.42 : r * 0.17;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6 * s; ctx.stroke();
      // Brushed-metal sheen wedge.
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 0.97, -2.4, -1.5); ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fill();
      if (p.kind === 'vibShield') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba('#7fe9ff', 0.6); ctx.lineWidth = 2.6 * s;
        ctx.beginPath(); ctx.arc(0, 0, r + 5 * s, 0, TAU); ctx.stroke();
      }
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
    const sy = e.y - 104 * actorScale(e);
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
  const sx = P.x + P.facing * 22 * actorScale(P);
  const sy = P.y - 86 * actorScale(P);
  const ex = e.x;
  const ey = e.y - e.data.bodyOffset * actorScale(e);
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

/** Doom's stolen SANCTUARY WARD: gold rune aura that deletes incoming shots. */
function drawWardAura(ctx, P, t, s) {
  if (P.wardT <= 0) return;
  const k = clamp(Math.min(P.wardT / 0.35, 1), 0, 1);
  const cx = P.x;
  const cy = P.y - 84 * actorScale(P);
  const R = 112 * s;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.82);
  ctx.globalAlpha = k;
  ctx.fillStyle = 'rgba(255,214,0,0.07)';
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba(INK, 0.9);
  ctx.lineWidth = 11 * s;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  ctx.setLineDash([18 * s, 12 * s]);
  ctx.lineDashOffset = -t * 50;
  ctx.strokeStyle = rgba('#ffd600', 0.92);
  ctx.lineWidth = 5 * s;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, R * (0.34 + 0.2 * i), R * 0.92, t * 1.6 + i * TAU / 3, 0, TAU);
    ctx.strokeStyle = rgba('#fff3b0', 0.4);
    ctx.lineWidth = 2.4 * s;
    ctx.stroke();
  }
  ctx.restore();
}

/** Doom's stolen UNIBEAM OVERDRIVE: piercing cyan-white beam along live aim. */
function drawOverbeam(ctx, game, t) {
  const P = game.player;
  const ob = P && P.overbeam;
  if (!ob) return;
  const s = game.scale;
  const as = actorScale(P);
  const sx = P.x + P.facing * 14 * as;
  const sy = P.y - 96 * as;
  const len = Math.hypot(game.w, game.h) + 180;
  const ex = sx + Math.cos(ob.angle) * len;
  const ey = sy + Math.sin(ob.angle) * len;
  const flick = 0.85 + 0.15 * Math.sin(t * 46);
  ctx.save();
  ctx.lineCap = 'round';
  const lane = (w, color, alpha) => {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = w * s;
    ctx.stroke();
  };
  ctx.globalAlpha = 1;
  lane(46 * flick, INK, 0.95);
  ctx.globalCompositeOperation = 'lighter';
  lane(34 * flick, '#7fe9ff', 0.35);
  lane(22 * flick, '#7fe9ff', 0.85);
  lane(12 * flick, '#d6f8ff', 0.95);
  lane(5 * flick, '#ffffff', 1);
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 74 * s);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(127,233,255,0.5)');
  g.addColorStop(1, 'rgba(127,233,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(sx, sy, 74 * s, 0, TAU); ctx.fill();
  const dl = Math.min(len, Math.max(game.w, game.h) * 0.7);
  const hx = sx + Math.cos(ob.angle) * dl;
  const hy = sy + Math.sin(ob.angle) * dl;
  const g2 = ctx.createRadialGradient(hx, hy, 0, hx, hy, 90 * s);
  g2.addColorStop(0, 'rgba(255,255,255,0.55)');
  g2.addColorStop(0.4, 'rgba(127,233,255,0.35)');
  g2.addColorStop(1, 'rgba(127,233,255,0)');
  ctx.fillStyle = g2;
  ctx.beginPath(); ctx.arc(hx, hy, 90 * s, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawGuard(ctx, game, t) {
  const P = game.player;
  if (P.guardT <= 0) return;
  const s = game.scale;
  const cx = P.x;
  const cy = P.y - 82 * actorScale(P);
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
  const s = actorScale(e);
  const k = clamp(e.spawnT / 0.55, 0, 1);
  const col = e.data.color;
  const cy = e.y - e.data.bodyOffset * s;
  const top = Math.max(0, cy - e.height * 1.5 * CHARACTER_SCALE);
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
    // Overhead UI follows the 0.83x actor body proportionally.
    const vs = actorScale(e);
    const barS = Math.max(0.8, vs);
    const fullH = (e.height || e.data.height || 180) * vs;
    const topY = e.y - fullH - 10 * vs;
    const pct = clamp(e.hp / e.maxHp, 0, 1);
    // White/red/gold trail: Coven Witch marks lower the Siphon threshold to 50%.
    const weak = e.hp < e.maxHp * (e.markT > 0 ? 0.50 : 0.35);

    // HP bar: ink plate, skewed comic fill. Bosses get a wide phase bar.
    const bw = e.isBoss ? clamp(vs * 118, 88, 148) : clamp(vs * 56, 40, 62);
    const bh = (e.isBoss ? 9 : 6) * barS;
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

    if (e.isBoss && e.spawnT <= 0.2) {
      const tag = e.phase2Tag || (e.phase2 ? 'PHASE 2 // SECOND WIND' : 'STAGE BOSS');
      ctx.save();
      ctx.translate(e.x, topY - 14 * barS);
      ctx.font = '11px "Archivo Black", "Arial Black", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.strokeText(tag, 0, 0);
      ctx.fillStyle = e.phase2 ? '#ff4d6d' : '#ffd600';
      ctx.fillText(tag, 0, 0);
      ctx.restore();
    }

    // Coven Witch mark: violet hex ring signals a lowered Siphon threshold.
    if (e.markT > 0 && e.spawnT <= 0.2) {
      ctx.save();
      ctx.translate(e.x, e.y - e.data.bodyOffset * vs * 0.52);
      ctx.rotate(t * 1.6 + e.phase);
      const rr = 36 * vs;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = k * TAU / 6;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr * 0.8;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(179,136,255,0.85)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    if (!weak || e.spawnT > 0.2) continue;

    const isTarget = game.siphonTargetId === e.id;
    if (P.siphonOn && !isTarget) continue;

    const fs = clamp(vs * 20, 15, 25);
    const pulse = 1 + 0.075 * Math.sin(t * 8 + e.phase);
    ctx.save();
    ctx.translate(e.x, topY - 26 * barS - fs * 0.15);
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
      const pbw = 78 * barS;
      ctx.save();
      ctx.translate(e.x, topY - 10 * barS);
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
  const siphon = !!P.siphonOn;
  const kick = clamp(game.reticleKick || 0, 0, 1);
  // Universal high-contrast comic reticle: pure-white dot + 4 angled white
  // brackets over a thick #090a0f ink outline so it cuts through emerald,
  // gold, crimson, obsidian and sandstone floors alike.
  const r = (siphon ? 17 : 14) + kick * 5 + Math.sin(t * 6) * 0.8;
  ctx.save();
  ctx.translate(aim.x, aim.y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const brackets = (color, lw, rr, len) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI / 2 + Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(rr + len, 0);
      ctx.lineTo(rr + len * 0.42, rr + len * 0.42);
      ctx.lineTo(0, rr + len);
      ctx.stroke();
      ctx.restore();
    }
  };
  // Ink outline (+1.6px contrast border on each side).
  brackets(rgba(INK, 0.96), 5.6, r, 11);
  brackets('#ffffff', 2.4, r - 1.6, 9.8);
  // Center dot: ink backing + pure white 2.2px core.
  ctx.beginPath();
  ctx.arc(0, 0, 4.9, 0, TAU);
  ctx.fillStyle = rgba(INK, 0.96);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 2.2 + kick * 0.6, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // Outer ring turns crisp gold while Siphon Mode is ON.
  if (siphon) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 11, 0, TAU);
    ctx.strokeStyle = rgba(INK, 0.9);
    ctx.lineWidth = 5.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r + 11, 0, TAU);
    ctx.strokeStyle = '#ffd600';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  ctx.restore();

  // Diegetic micro-arcs: dash recharge tick below the reticle + gold siphon
  // charge arc while a power is actively being stolen.
  ctx.save();
  ctx.lineCap = 'round';

  if (P.dashCd > 0) {
    const ready = 1 - clamp(P.dashCd / (P.dashCdMax || DASH_TICK_MAX), 0, 1);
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
   Campaign arena overlays: tactical tiles, hex zones, boss auras
   -------------------------------------------------------------------------- */

function drawTacticalTiles(ctx, game, t) {
  if (!game.tiles || !game.tiles.length) return;
  const P = game.player;
  for (const tl of game.tiles) {
    const surge = tl.type === 'surge';
    const conduit = tl.type === 'conduit';
    const col = conduit ? '#ffd600' : surge ? '#00e676' : '#ff1744';
    const on = P && game.playerOnTile === tl.type && Math.hypot(P.x - tl.x, (P.y - tl.y) / 0.72) <= tl.r / 0.72;
    const pulse = 0.5 + 0.5 * Math.sin(t * (surge ? 3.2 : 4.4) + tl.id * 1.7);
    ctx.save();
    ctx.translate(tl.x, tl.y);
    ctx.scale(1, 0.72);
    const g = ctx.createRadialGradient(0, 0, tl.r * 0.15, 0, 0, tl.r);
    g.addColorStop(0, rgba(col, on ? 0.24 : 0.085 + 0.05 * pulse));
    g.addColorStop(0.75, rgba(col, on ? 0.13 : 0.045));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, tl.r, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, tl.r * 0.86, 0, TAU);
    ctx.strokeStyle = rgba(INK, 0.85); ctx.lineWidth = 9; ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath(); ctx.arc(0, 0, tl.r * 0.86, 0, TAU);
    ctx.strokeStyle = rgba(col, (on ? 0.85 : 0.55) + 0.3 * pulse);
    ctx.lineWidth = on ? 5.4 : 4.2; ctx.stroke();
    ctx.setLineDash(surge ? [14, 12] : [6, 10]);
    ctx.lineDashOffset = surge ? -t * 26 : t * 20;
    ctx.beginPath(); ctx.arc(0, 0, tl.r * 0.66, 0, TAU);
    ctx.strokeStyle = rgba(col, 0.5 + 0.3 * pulse); ctx.lineWidth = 2.4; ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalCompositeOperation = 'source-over';
    if (surge) {
      ctx.save();
      ctx.rotate(t * 0.5);
      ctx.beginPath();
      ctx.moveTo(0, -tl.r * 0.3); ctx.lineTo(tl.r * 0.3, 0); ctx.lineTo(0, tl.r * 0.3); ctx.lineTo(-tl.r * 0.3, 0);
      ctx.closePath();
      ctx.strokeStyle = rgba(INK, 0.8); ctx.lineWidth = 5.5; ctx.stroke();
      ctx.strokeStyle = rgba(col, 0.72); ctx.lineWidth = 2.2; ctx.stroke();
      ctx.restore();
    } else if (conduit) {
      // Siphon Conduit: gold rune ring (rotating triangle + tick crown).
      ctx.save();
      ctx.rotate(t * 0.6);
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = k * TAU / 3 - Math.PI / 2;
        const px = Math.cos(a) * tl.r * 0.36;
        const py = Math.sin(a) * tl.r * 0.36;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = rgba(INK, 0.85); ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = rgba('#ffd600', 0.85); ctx.lineWidth = 2.6; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, tl.r * 0.14, 0, TAU);
      ctx.fillStyle = rgba('#fff3b0', 0.75); ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.9); ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
      for (let k = 0; k < 12; k++) {
        const a = k * TAU / 12 - t * 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * tl.r * 0.74, Math.sin(a) * tl.r * 0.74);
        ctx.lineTo(Math.cos(a) * tl.r * 0.82, Math.sin(a) * tl.r * 0.82);
        ctx.strokeStyle = rgba(col, 0.6 + 0.3 * pulse); ctx.lineWidth = 2.4; ctx.stroke();
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6 + 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * tl.r * 0.2, Math.sin(a) * tl.r * 0.2);
        ctx.lineTo(Math.cos(a + 0.18) * tl.r * 0.62, Math.sin(a + 0.18) * tl.r * 0.62);
        ctx.strokeStyle = rgba(col, 0.55 + 0.3 * pulse);
        ctx.lineWidth = 2.8;
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawZones(ctx, game, t) {
  if (!game.zones || !game.zones.length) return;
  for (const z of game.zones) {
    const R = (z.activeR || z.r);
    if (z.kind === 'ward' || z.kind === 'dashSlow') {
      // Sanctuary Ward dome (gold dashed ring) / Mordo Binding Rune (dash-recharge slow).
      const ward = z.kind === 'ward';
      const col = ward ? '#ffd600' : '#8ff0c4';
      const fade = ward ? clamp(Math.min(z.t / 0.3, (z.dur - z.t) / 0.5), 0.15, 1) : 1;
      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.scale(1, 0.72);
      const gg = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
      gg.addColorStop(0, rgba(col, 0.02));
      gg.addColorStop(0.78, rgba(col, (ward ? 0.11 : 0.08) * fade));
      gg.addColorStop(1, rgba(col, 0.02));
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.88);
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.setLineDash(ward ? [16, 12] : [8, 9]);
      ctx.lineDashOffset = ward ? -t * 24 : t * 18;
      ctx.strokeStyle = rgba(col, (ward ? 0.85 : 0.65) * fade);
      ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.arc(0, 0, R * 0.96, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      if (ward) {
        // Shimmering dome ribs + orbiting rune petals.
        ctx.strokeStyle = rgba('#fff3b0', 0.32 * fade);
        ctx.lineWidth = 2.4;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.ellipse(0, 0, R * (0.35 + 0.22 * i), R * 0.86, t * 1.4 + i * TAU / 3, 0, TAU);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(0, 0, R * 0.3, 0, TAU);
        ctx.strokeStyle = rgba('#ffd600', 0.5 * fade); ctx.lineWidth = 3; ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const a = k * TAU / 6 - t * 0.6;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6, R * 0.055, 0, TAU);
          ctx.fillStyle = rgba('#fff3b0', 0.55 * fade); ctx.fill();
        }
      } else {
        // Binding rune: counter-rotating squares + centre knot.
        ctx.rotate(t * 0.7);
        ctx.strokeStyle = rgba(col, 0.7);
        ctx.lineWidth = 3;
        ctx.strokeRect(-R * 0.42, -R * 0.42, R * 0.84, R * 0.84);
        ctx.rotate(Math.PI / 4);
        ctx.strokeRect(-R * 0.42, -R * 0.42, R * 0.84, R * 0.84);
        ctx.beginPath(); ctx.arc(0, 0, R * 0.2, 0, TAU); ctx.stroke();
      }
      ctx.restore();
      continue;
    }
    const wob = 1 + 0.03 * Math.sin(t * 6 + z.seed);
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.scale(1, 0.72);
    const g = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R * wob);
    g.addColorStop(0, 'rgba(255,45,111,0.08)');
    g.addColorStop(0.8, 'rgba(255,23,68,0.19)');
    g.addColorStop(1, 'rgba(255,45,111,0.03)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, R * wob, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, R * wob, 0, TAU);
    ctx.strokeStyle = rgba(INK, 0.85); ctx.lineWidth = 8; ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath(); ctx.arc(0, 0, R * wob, 0, TAU);
    ctx.strokeStyle = rgba('#ff2d6f', 0.78); ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = t * 0.9 + k * TAU / 6;
      const px = Math.cos(a) * R * 0.55 * wob;
      const py = Math.sin(a) * R * 0.55 * wob;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = rgba('#ffd0e0', 0.55);
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }
}

function drawBossAuras(ctx, game, t) {
  for (const e of game.enemies) {
    if (e.dead || !e.isBoss) continue;
    const s = game.scale;
    const col = e.type === 'ironman'
      ? (e.phase2 ? '#ff8a3d' : '#7fe9ff')
      : e.type === 'wong'
        ? (e.phase2 ? '#ffb347' : '#ffd600')
        : (e.phase2 ? '#ff1744' : '#ffd600');
    const pulse = 0.5 + 0.5 * Math.sin(t * (e.phase2 ? 6.5 : 3.2));
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(1, 0.52);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 20 * s, 0, 0, 118 * s);
    g.addColorStop(0, rgba(col, e.phase2 ? 0.3 : 0.15));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 118 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, (86 + 6 * pulse) * s, 0, TAU);
    ctx.strokeStyle = rgba(col, 0.6 + 0.25 * pulse);
    ctx.lineWidth = 5 * s; ctx.stroke();
    if (e.phase2) {
      ctx.setLineDash([16 * s, 12 * s]);
      ctx.lineDashOffset = -t * 40 * s;
      ctx.beginPath(); ctx.arc(0, 0, 104 * s, 0, TAU);
      ctx.strokeStyle = rgba('#ffd600', 0.55); ctx.lineWidth = 3 * s; ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Mirror-Image tell: the real Sorcerer Supreme gleams bright gold at the amulet.
    if (e.bossReal && e.phase2) {
      const gy = e.y - 116 * s;
      const gl = 0.7 + 0.25 * Math.sin(t * 10);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createRadialGradient(e.x, gy, 0, e.x, gy, 46 * s);
      gg.addColorStop(0, `rgba(255,247,194,${gl.toFixed(3)})`);
      gg.addColorStop(0.4, `rgba(255,214,0,${(gl * 0.5).toFixed(3)})`);
      gg.addColorStop(1, 'rgba(255,214,0,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(e.x, gy, 46 * s, 0, TAU); ctx.fill();
      ctx.translate(e.x, gy);
      ctx.rotate(t * 1.2);
      ctx.strokeStyle = 'rgba(255,250,220,0.92)';
      ctx.lineWidth = 2.6 * s;
      ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(-22 * s, 0); ctx.lineTo(22 * s, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

/* --------------------------------------------------------------------------
   Renderer
   -------------------------------------------------------------------------- */

export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    // w/h are WORLD units. viewW/viewH are CSS screen pixels.
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.viewW = 0;
    this.viewH = 0;
    this.zoom = 1;
    this.extraW = 1;
    this.visW = 0;
    this.visH = 0;
    this.camX = 0;
    this.camY = 0;
    this.edgeInset = { top: 0, right: 0, bottom: 0, left: 0 };
    this.floor = null;
    this.decals = null;
    this.vignette = null;
    this.flashCanvas = null;
    this.flashCtx = null;
    this.biome = 'midtown';
  }

  /** Select the campaign biome floor and re-bake cached layers when it changes. */
  setBiome(key) {
    const next = key || 'midtown';
    if (this.biome === next && this.floor) return;
    this.biome = next;
    if (this.w && this.h) this.bake();
  }

  /**
   * Size the canvas and the world camera. Default (desktop / landscape):
   * zoom 1, world == viewport. Portrait touch mode passes zoom ~0.86 and
   * extraW > 1: the same world->screen transform then feeds rendering, touch
   * aim conversion and hit tests (hitboxes stay in world units).
   */
  resize(viewW, viewH, dpr, opts = {}) {
    const zoom = clamp(opts.zoom || 1, 0.5, 1.25);
    const extraW = Math.max(1, opts.extraW || 1);
    const changed = this.viewW !== viewW || this.viewH !== viewH || this.dpr !== dpr
      || this.zoom !== zoom || this.extraW !== extraW || !this.floor;

    this.viewW = viewW;
    this.viewH = viewH;
    this.dpr = dpr;
    this.zoom = zoom;
    this.extraW = extraW;
    this.visW = viewW / zoom;
    this.visH = viewH / zoom;
    this.w = Math.max(1, Math.round(this.visW * extraW));
    this.h = Math.max(1, Math.round(this.visH));

    this.canvas.width = Math.max(1, Math.round(viewW * dpr));
    this.canvas.height = Math.max(1, Math.round(viewH * dpr));
    this.canvas.style.width = `${viewW}px`;
    this.canvas.style.height = `${viewH}px`;

    if (changed) this.bake();
    else this.clampCamera(null);
  }

  /** Screen regions covered by mobile HUD chrome; edge arrows stay inside it. */
  setEdgeInset(inset) {
    this.edgeInset = inset
      ? { top: inset.top || 0, right: inset.right || 0, bottom: inset.bottom || 0, left: inset.left || 0 }
      : { top: 0, right: 0, bottom: 0, left: 0 };
  }

  /** CSS-pixel screen point -> world coordinates under the current camera. */
  screenToWorld(sx, sy) {
    return { x: sx / this.zoom + this.camX, y: sy / this.zoom + this.camY };
  }

  worldToScreen(wx, wy) {
    return { x: (wx - this.camX) * this.zoom, y: (wy - this.camY) * this.zoom };
  }

  /** True when a world point sits inside the uncluttered playable viewport. */
  isWorldVisible(wx, wy, margin = 0) {
    const p = this.worldToScreen(wx, wy);
    const ins = this.edgeInset;
    return p.x >= ins.left + margin && p.x <= this.viewW - ins.right - margin
      && p.y >= ins.top + margin && p.y <= this.viewH - ins.bottom - margin;
  }

  clampCamera(player) {
    let camX = 0;
    if (this.w > this.visW + 0.5) {
      const focus = player ? player.x : this.w * 0.5;
      camX = clamp(focus - this.visW * 0.5, 0, this.w - this.visW);
    }
    this.camX = camX;
    this.camY = 0;
  }

  /** Bake the expensive layers once per viewport size. */
  bake() {
    const { viewW, viewH, dpr, zoom, w, h } = this;
    const pw = Math.max(1, Math.round(w * zoom * dpr));
    const ph = Math.max(1, Math.round(h * zoom * dpr));

    this.floor = makeCanvas(pw, ph);
    let g = this.floor.getContext('2d');
    g.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
    paintFloor(g, w, h, this.biome);

    this.decals = makeCanvas(pw, ph);
    g = this.decals.getContext('2d');
    g.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
    paintDecals(g, w, h);

    // Vignette and the enemy hit-flash scratch canvas stay in screen space.
    const sw = Math.max(1, Math.round(viewW * dpr));
    const sh = Math.max(1, Math.round(viewH * dpr));
    this.vignette = makeCanvas(sw, sh);
    g = this.vignette.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintVignette(g, viewW, viewH);

    this.flashCanvas = makeCanvas(sw, sh);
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
    g.setTransform(dpr * this.zoom, 0, 0, dpr * this.zoom, 0, 0);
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
    g.setTransform(this.dpr * this.zoom, 0, 0, this.dpr * this.zoom, 0, 0);
    paintDecals(g, this.w, this.h);
    g.restore();
  }

  drawFlashCharacter(ctx, c, t, dt) {
    const { viewH, dpr, zoom, camX, camY } = this;
    const fl = this.flashCtx;
    if (!fl) {
      drawCharacter(ctx, c, t, dt);
      return;
    }
    fl.setTransform(1, 0, 0, 1, 0, 0);
    fl.globalCompositeOperation = 'source-over';
    fl.globalAlpha = 1;
    fl.clearRect(0, 0, this.flashCanvas.width, this.flashCanvas.height);
    // Same world->screen transform as the main render pass.
    fl.setTransform(dpr * zoom, 0, 0, dpr * zoom, -camX * dpr * zoom, -camY * dpr * zoom);
    drawCharacter(fl, c, t, dt);
    fl.setTransform(1, 0, 0, 1, 0, 0);
    fl.globalCompositeOperation = 'source-in';
    fl.fillStyle = '#ffffff';
    fl.fillRect(0, 0, this.flashCanvas.width, this.flashCanvas.height);
    fl.globalCompositeOperation = 'source-over';
    // Draw the screen-sized scratch canvas over the visible world rect while
    // the caller's world transform is active.
    ctx.drawImage(this.flashCanvas, camX, camY, this.visW, viewH / zoom);
  }

  render(state) {
    const { ctx, viewW, viewH, dpr, zoom } = this;
    const { time, dt, game, vfx } = state;
    const enemies = state.enemies || (game ? game.enemies : []);
    const player = state.player || (game ? game.player : null);
    const chars = enemies.filter((e) => !e.dead);
    if (player) chars.push(player);
    const sorted = chars.slice().sort((a, b) => a.y - b.y);
    const shake = vfx ? vfx.getShake() : { x: 0, y: 0 };

    this.clampCamera(player);
    const camX = this.camX;
    const camY = this.camY;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = '#0e1016';
    ctx.fillRect(0, 0, viewW, viewH);

    // World layer: camera zoom + pan (plus shake) move the whole world.
    ctx.save();
    ctx.translate(shake.x, shake.y);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // Cached layers.
    ctx.drawImage(this.floor, 0, 0, this.w, this.h);
    ctx.drawImage(this.decals, 0, 0, this.w, this.h);

    if (game) {
      drawArenaLights(ctx, chars, time);
      drawTacticalTiles(ctx, game, time);
      drawZones(ctx, game, time);
      drawTelegraphs(ctx, game, time);
      drawPickups(ctx, game, time);
    }

    // Grounded shadows.
    for (const c of sorted) drawGroundShadow(ctx, c, time);

    if (vfx) vfx.drawAfterimages(ctx);

    // Characters: white hit-flash for enemies, emerald/gold flare for Doom.
    for (const c of sorted) {
      const isEnemy = c.id !== 'doom';
      ctx.globalAlpha = isEnemy && c.isDecoy ? 0.72 : 1;
      if (isEnemy && c.hitFlash > 0) this.drawFlashCharacter(ctx, c, time, dt);
      else drawCharacter(ctx, c, time, dt);
      ctx.globalAlpha = 1;
      if (isEnemy && c.spawnT > 0) drawEntryFlash(ctx, c, time);
    }

    if (game) {
      drawBossAuras(ctx, game, time);
      drawAllies(ctx, game, time);
      drawRoots(ctx, game, time);
      drawStrangeBeams(ctx, game, time);
      if (player && player.id === 'doom') {
        drawGuard(ctx, game, time);
        drawWardAura(ctx, player, time, game.scale);
        drawSiphonBeam(ctx, game, time);
        drawOverbeam(ctx, game, time);
      }
      drawProjectiles(ctx, game, time);
      drawMuzzles(ctx, game);
    }

    if (vfx) vfx.drawWorld(ctx);
    ctx.restore();

    // Subtle corner vignette above the action (screen space).
    ctx.drawImage(this.vignette, 0, 0, viewW, viewH);

    // Diegetic low-HP edge pulse.
    if (game && game.state === 'playing' && player && player.id === 'doom') {
      drawLowHpPulse(ctx, viewW, viewH, player, time);
    }

    // World-space UI overlays under the camera: boss nameplates, HP bars,
    // [C] STEAL cues. Regular minions never get floating name pills.
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    for (const c of sorted) {
      if (c.isBoss && c.spawnT <= 0.2) drawCharacterLabel(ctx, c, time);
    }
    if (game) drawEnemyOverlays(ctx, game, time);
    ctx.restore();

    if (vfx) vfx.drawScreenFx(ctx);

    // Off-screen enemy chevrons pinned to the inner screen edge.
    if (game) this.drawEdgeArrows(ctx, game, time);

    // Desktop mouse crosshair reticle only; touch mode hides it.
    if (game && game.state === 'playing' && player && player.id === 'doom' && !state.touch) {
      ctx.save();
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);
      drawReticle(ctx, state.aim, game, time);
      ctx.restore();
    }

    if (vfx) {
      vfx.centerX = camX + this.visW * 0.5;
      ctx.save();
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);
      vfx.drawWords(ctx);
      ctx.restore();
    }
  }

  /** Crisp crimson/gold comic chevrons for enemies outside the visible view. */
  drawEdgeArrows(ctx, game, t) {
    const { viewW, viewH, zoom, camX, camY } = this;
    const ins = this.edgeInset;
    const pad = 16;
    const x0 = ins.left + pad;
    const x1 = viewW - ins.right - pad;
    const y0 = ins.top + pad;
    const y1 = viewH - ins.bottom - pad;
    if (x1 <= x0 + 8 || y1 <= y0 + 8) return;
    const cx = (x0 + x1) * 0.5;
    const cy = (y0 + y1) * 0.5;
    ctx.save();
    ctx.lineJoin = 'round';
    for (const e of game.enemies) {
      if (!e || e.dead || e.spawnT > 0.2) continue;
      const vs = (e.s || game.scale) * CHARACTER_SCALE;
      const wx = e.x;
      const wy = e.y - e.data.bodyOffset * vs * 0.8;
      const sx = (wx - camX) * zoom;
      const sy = (wy - camY) * zoom;
      if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) continue;
      const dx = sx - cx;
      const dy = sy - cy;
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) continue;
      let tEdge = Infinity;
      if (dx > 0) tEdge = Math.min(tEdge, (x1 - cx) / dx);
      else if (dx < 0) tEdge = Math.min(tEdge, (x0 - cx) / dx);
      if (dy > 0) tEdge = Math.min(tEdge, (y1 - cy) / dy);
      else if (dy < 0) tEdge = Math.min(tEdge, (y0 - cy) / dy);
      if (!Number.isFinite(tEdge) || tEdge <= 0) continue;
      const px = cx + dx * tEdge;
      const py = cy + dy * tEdge;
      const ang = Math.atan2(dy, dx);
      const pulse = 1 + 0.1 * Math.sin(t * 8 + (e.phase || 0));
      const gold = !!e.isBoss;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.scale(pulse, pulse);
      // Ink silhouette, hard shadow, then crimson (or gold for bosses) wedge.
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -9.5);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-8, 9.5);
      ctx.closePath();
      ctx.fillStyle = rgba(INK, 0.9);
      ctx.save();
      ctx.translate(2, 2.4);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = gold ? '#ffd600' : '#ff1744';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-1, -4);
      ctx.lineTo(-1, 4);
      ctx.closePath();
      ctx.fillStyle = gold ? '#fff3b0' : '#ffe57f';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}
