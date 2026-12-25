// 3d-shooter/src/core/arena.js
// Modular, fully procedural 3D Midtown NYC urban combat arena (unarmed superhero stage).
// Right-handed Y-up, +Z forward, 1 unit = 1.0 m. Playable street ground at Y = 0.00 m.
// - 30 m x 20 m sunken asphalt intersection (baked CanvasTexture albedo), outer apron under the buildings.
// - Four raised concrete sidewalk blocks (Y = 0.15 m) with beveled curbs, muted yellow curb paint and curb-cut ramps.
// - Merged multi-story brick / concrete / slate perimeter buildings with instanced window grids, fire escapes,
//   rooftop HVAC, wooden-slat water towers and dim red aircraft beacons.
// - Instanced street furniture (bollards, hydrants, dumpsters, jersey barriers, utility cabinets, debris, grates).
// - Chain-link perimeter fences (alpha-tested, pass-through), swan-neck streetlamps with fake-volumetric amber light.
// - All surfaces route through Prompt 0's environment shader bucket (materials.js). Zero addons.
//
// createMidtownArena(sharedCtx) -> { group, solidColliders, passThroughMeshes, stepSurfaces, bounds,
//                                    sampleHeight, setLightingPreset, update, dispose }

import * as THREE from 'three';
import { createEnvironmentMaterial, unregisterMaterial } from './materials.js';
import { boxCollider } from './occlusion.js';
import { GeoBatch, xform, segmentMatrix } from './geoBatch.js';
import { clamp, clamp01, sstep, mix } from './textures.js';

export const MIDTOWN_BOUNDS = Object.freeze({ minX: -15, maxX: 15, minZ: -10, maxZ: 10, width: 30, depth: 20 });
export const CURB_Y = 0.15;

const ROAD_HALF_X = 4.5;   // vertical street half-width
const ROAD_HALF_Z = 4.0;   // horizontal street half-depth
const SIDEWALK_INNER_Z = 4.0;
const SIDEWALK_OUTER_X = 15.0;
const SIDEWALK_OUTER_Z = 10.0;
const RAMP_HALF_W = 1.2;
const RAMP_LEN = 1.2;

// ---------------------------------------------------------------------------
// Height of the raised sidewalk tiers (shared by physics, foot IK and prop placement)
// stepSurfaces: [{ x0, x1, z0, z1, y, ramp?: { axis:'z', edge:4.0, low:2.8 } }]
// ---------------------------------------------------------------------------
export function sampleStepHeight(stepSurfaces, x, z) {
  let h = 0;
  for (let i = 0; i < stepSurfaces.length; i++) {
    const s = stepSurfaces[i];
    if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
    if (s.ramp) {
      // curb-cut wedge: linear slope from road-level at `low` up to curb height at `edge`
      const r = s.ramp;
      const t = r.edge > r.low ? (z - r.low) / (r.edge - r.low) : (r.low - z) / (r.low - r.edge);
      h = Math.max(h, s.y * clamp01(t));
    } else {
      h = Math.max(h, s.y);
    }
  }
  return h;
}

// ---------------------------------------------------------------------------
// Small deterministic RNG + canvas procedural textures (created per arena instance, disposed on dispose())
// ---------------------------------------------------------------------------
function rng32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function canvasTexture(canvas, { srgb = true, repeat = false, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

// Playable intersection: dark charcoal-slate damp asphalt, worn crosswalks, faded lane lines, skids, cracks.
function makeIntersectionTexture() {
  const W = 1536, H = 1024;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const rnd = rng32(90210);
  const X = (x) => ((x + 15) / 30) * W;
  const Z = (z) => ((z + 10) / 20) * H;
  const rect = (x0, z0, x1, z1) => [X(x0), Z(z0), (x1 - x0) / 30 * W, (z1 - z0) / 20 * H];

  // base damp asphalt
  g.fillStyle = '#34383e';
  g.fillRect(0, 0, W, H);
  // broad blotches (kept low contrast in the middle 75%)
  for (let i = 0; i < 90; i++) {
    const px = rnd() * W, py = rnd() * H, r = 60 + rnd() * 190;
    const dx = (px / W - 0.5), dy = (py / H - 0.5);
    const centerK = 1 - sstep(0.12, 0.34, Math.hypot(dx * 0.82, dy));
    const a = (0.03 + rnd() * 0.05) * (1 - 0.6 * centerK);
    const grad = g.createRadialGradient(px, py, 0, px, py, r);
    const light = rnd() > 0.5;
    grad.addColorStop(0, light ? `rgba(88,96,106,${a})` : `rgba(22,24,28,${a})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(px - r, py - r, r * 2, r * 2);
  }

  // faded yellow double centre lines on the outer street arms (outside the calm middle)
  g.fillStyle = 'rgba(168,134,52,0.42)';
  for (const s of [-1, 1]) {
    g.fillRect(X(-0.30), Z(s * 7.8), 0.14 / 30 * W, (s > 0 ? 2.2 : 2.2) / 20 * H * (s > 0 ? 1 : -1));
    g.fillRect(X(0.16), Z(s * 7.8), 0.14 / 30 * W, (s > 0 ? 2.2 : 2.2) / 20 * H * (s > 0 ? 1 : -1));
  }
  // horizontal street white dashed lane lines toward the outer edges
  g.fillStyle = 'rgba(178,182,186,0.34)';
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x0 = s * (9.4 + i * 1.55);
      g.fillRect(X(x0), Z(-0.07), 0.9 / 30 * W, 0.14 / 20 * H);
      g.fillRect(X(x0), Z(1.85), 0.9 / 30 * W, 0.14 / 20 * H);
    }
  }

  // worn crosswalk zebra bands on the four street arms
  const wornFill = (alpha) => `rgba(184,186,188,${alpha})`;
  const wear = (x0, z0, x1, z1) => {
    // erase random worn patches so paint reads faded
    g.save();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) {
      const px = X(x0 + rnd() * (x1 - x0)), py = Z(z0 + rnd() * (z1 - z0));
      g.fillStyle = `rgba(0,0,0,${0.18 + rnd() * 0.35})`;
      g.beginPath();
      g.ellipse(px, py, 3 + rnd() * 14, 2 + rnd() * 8, rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };
  // north / south crosswalks (stripes run along Z)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = -4.0 + i * 1.05;
      const z0 = s > 0 ? 5.1 : -7.5;
      const [, py, rw, rh] = rect(x, z0, x + 0.56, z0 + 2.4);
      g.fillStyle = wornFill(0.44);
      g.fillRect(X(x), py, rw, rh);
    }
    wear(-4.2, s > 0 ? 5.0 : -7.6, 4.4, s > 0 ? 7.6 : -5.0);
  }
  // west / east crosswalks (stripes run along X)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const z = -3.42 + i * 1.05;
      const x0 = s > 0 ? 5.1 : -7.5;
      g.fillStyle = wornFill(0.42);
      g.fillRect(X(x0), Z(z), 2.4 / 30 * W, 0.56 / 20 * H);
    }
    wear(s > 0 ? 5.0 : -7.6, -3.6, s > 0 ? 7.6 : -5.0, 3.6);
  }
  // stop bars
  g.fillStyle = 'rgba(178,182,186,0.30)';
  g.fillRect(X(-4.0), Z(5.0), 8.0 / 30 * W, 0.22 / 20 * H);
  g.fillRect(X(-4.0), Z(-5.24), 8.0 / 30 * W, 0.22 / 20 * H);

  // curved tire skid marks (outer street areas only)
  g.lineCap = 'round';
  const skids = [
    [[-8.5, 2.2], [-5.2, 0.9], [-2.2, -1.6], [0.6, -3.4]],
    [[-7.9, 3.1], [-4.8, 1.7], [-1.6, -0.8], [1.4, -2.8]],
    [[8.6, -2.4], [5.4, -1.0], [2.6, 1.4], [0.2, 3.4]],
    [[7.8, -3.2], [4.6, -1.8], [1.6, 0.6], [-0.8, 2.8]],
    [[-2.4, 8.6], [-1.9, 6.2], [-2.2, 5.2], [-2.6, 4.4]],
  ];
  for (const pts of skids) {
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = `rgba(14,16,19,${0.16 - k * 0.04})`;
      g.lineWidth = 16 - k * 4;
      g.beginPath();
      g.moveTo(X(pts[0][0] + k * 0.14), Z(pts[0][1] + k * 0.14));
      g.quadraticCurveTo(X(pts[1][0] + k * 0.1), Z(pts[2][1]), X(pts[3][0] + k * 0.16), Z(pts[3][1]));
      g.stroke();
    }
  }

  // hairline cracks
  for (let i = 0; i < 22; i++) {
    let px = rnd() * W, py = rnd() * H;
    const centerK = 1 - sstep(0.10, 0.30, Math.hypot(px / W - 0.5, py / H - 0.5));
    if (centerK > 0.6 && rnd() < 0.75) continue; // keep the centre calm
    g.strokeStyle = `rgba(15,17,21,${0.34 + rnd() * 0.30})`;
    g.lineWidth = 1 + rnd() * 1.2;
    g.beginPath();
    g.moveTo(px, py);
    const seg = 4 + Math.floor(rnd() * 5);
    let ang = rnd() * Math.PI * 2;
    for (let s = 0; s < seg; s++) {
      ang += (rnd() - 0.5) * 1.5;
      px += Math.cos(ang) * (14 + rnd() * 46); py += Math.sin(ang) * (10 + rnd() * 30);
      g.lineTo(px, py);
    }
    g.stroke();
  }

  // dark rain-puddle roughness variation (soft ellipses)
  for (let i = 0; i < 14; i++) {
    const px = rnd() * W, py = rnd() * H;
    const rx = 40 + rnd() * 120, ry = 22 + rnd() * 60;
    const grad = g.createRadialGradient(px, py, 0, px, py, rx);
    grad.addColorStop(0, 'rgba(16,22,30,0.20)');
    grad.addColorStop(0.75, 'rgba(16,22,30,0.10)');
    grad.addColorStop(1, 'rgba(16,22,30,0)');
    g.save();
    g.translate(px, py); g.scale(1, ry / rx); g.translate(-px, -py);
    g.fillStyle = grad;
    g.beginPath(); g.arc(px, py, rx, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // fine aggregate speckle
  for (let i = 0; i < 5200; i++) {
    const px = rnd() * W, py = rnd() * H;
    g.fillStyle = rnd() > 0.5 ? 'rgba(96,104,114,0.05)' : 'rgba(12,13,16,0.07)';
    g.fillRect(px, py, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  return canvasTexture(c, { srgb: true, aniso: 8 });
}

function makeAsphaltTileTexture() {
  const S = 512;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const rnd = rng32(4711);
  g.fillStyle = '#383c42'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const px = rnd() * S, py = rnd() * S, r = 20 + rnd() * 70;
    const grad = g.createRadialGradient(px, py, 0, px, py, r);
    grad.addColorStop(0, rnd() > 0.5 ? 'rgba(84,90,98,0.10)' : 'rgba(18,20,24,0.12)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(98,104,112,0.07)' : 'rgba(10,11,14,0.09)';
    g.fillRect(rnd() * S, rnd() * S, 1.5, 1.5);
  }
  return canvasTexture(c, { srgb: true, repeat: true });
}

function makeConcreteTexture() {
  const S = 512;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const rnd = rng32(1337);
  g.fillStyle = '#8b8c8c'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 60; i++) {
    const px = rnd() * S, py = rnd() * S, r = 14 + rnd() * 58;
    const grad = g.createRadialGradient(px, py, 0, px, py, r);
    grad.addColorStop(0, rnd() > 0.5 ? 'rgba(176,174,168,0.14)' : 'rgba(86,88,92,0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // expansion seams (2 slabs per tile)
  g.strokeStyle = 'rgba(52,54,58,0.75)'; g.lineWidth = 4;
  for (const p of [0, S / 2]) {
    g.beginPath(); g.moveTo(p + 2, 0); g.lineTo(p + 2, S); g.stroke();
    g.beginPath(); g.moveTo(0, p + 2); g.lineTo(S, p + 2); g.stroke();
  }
  g.strokeStyle = 'rgba(196,192,182,0.20)'; g.lineWidth = 1.5;
  for (const p of [0, S / 2]) {
    g.beginPath(); g.moveTo(p + 6, 0); g.lineTo(p + 6, S); g.stroke();
  }
  // hairline cracks + stains
  for (let i = 0; i < 8; i++) {
    g.strokeStyle = `rgba(58,60,64,${0.35 + rnd() * 0.3})`; g.lineWidth = 1 + rnd();
    let px = rnd() * S, py = rnd() * S, ang = rnd() * 6.28;
    g.beginPath(); g.moveTo(px, py);
    for (let s = 0; s < 5; s++) { ang += (rnd() - 0.5) * 1.4; px += Math.cos(ang) * (12 + rnd() * 26); py += Math.sin(ang) * (12 + rnd() * 26); g.lineTo(px, py); }
    g.stroke();
  }
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(198,196,190,0.06)' : 'rgba(52,54,58,0.08)';
    g.fillRect(rnd() * S, rnd() * S, 1.6, 1.6);
  }
  return canvasTexture(c, { srgb: true, repeat: true });
}

function makeBrickTexture(palette, seed) {
  const S = 512;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const rnd = rng32(seed);
  g.fillStyle = palette.mortar; g.fillRect(0, 0, S, S);
  const rows = 16, cols = 6;
  const bh = S / rows, bw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r & 1) ? bw / 2 : 0;
    for (let k = -1; k <= cols; k++) {
      const x = k * bw + off, y = r * bh;
      const v = rnd();
      const col = v > 0.82 ? palette.hi : v < 0.16 ? palette.lo : palette.base;
      g.fillStyle = col;
      g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      // subtle per-brick grime
      g.fillStyle = `rgba(20,18,16,${rnd() * 0.16})`;
      g.fillRect(x + 1.5, y + bh - 5, bw - 3, 3.5);
    }
  }
  for (let i = 0; i < 26; i++) {
    const px = rnd() * S, py = rnd() * S, r = 20 + rnd() * 70;
    const grad = g.createRadialGradient(px, py, 0, px, py, r);
    grad.addColorStop(0, 'rgba(26,24,22,0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  return canvasTexture(c, { srgb: true, repeat: true });
}

function makeSlateTexture() {
  const S = 512;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const rnd = rng32(8080);
  g.fillStyle = '#565c66'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 80; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(96,104,116,0.12)' : 'rgba(34,38,46,0.16)';
    g.fillRect(rnd() * S, rnd() * S, 30 + rnd() * 90, 8 + rnd() * 24);
  }
  // dressed stone course lines
  g.strokeStyle = 'rgba(30,33,40,0.7)'; g.lineWidth = 3;
  for (let r = 0; r <= 8; r++) { g.beginPath(); g.moveTo(0, r * S / 8); g.lineTo(S, r * S / 8); g.stroke(); }
  g.strokeStyle = 'rgba(120,128,140,0.18)'; g.lineWidth = 1.2;
  for (let r = 0; r <= 8; r++) { g.beginPath(); g.moveTo(0, r * S / 8 + 4); g.lineTo(S, r * S / 8 + 4); g.stroke(); }
  return canvasTexture(c, { srgb: true, repeat: true });
}

function makeWoodSlatTexture() {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const rnd = rng32(2211);
  g.fillStyle = '#3c3026'; g.fillRect(0, 0, S, S);
  const planks = 12, pw = S / planks;
  for (let i = 0; i < planks; i++) {
    const v = rnd();
    g.fillStyle = v > 0.7 ? '#6a5440' : v < 0.3 ? '#4a3a2c' : '#5a4634';
    g.fillRect(i * pw + 1, 0, pw - 2, S);
    g.fillStyle = 'rgba(18,14,10,0.55)';
    g.fillRect(i * pw, 0, 1.5, S);
    for (let k = 0; k < 5; k++) {
      g.fillStyle = 'rgba(28,22,16,0.25)';
      g.fillRect(i * pw + 2, rnd() * S, pw - 4, 1 + rnd() * 2);
    }
  }
  // steel hoops
  g.fillStyle = 'rgba(38,40,46,0.9)';
  g.fillRect(0, S * 0.16, S, 7); g.fillRect(0, S * 0.52, S, 7); g.fillRect(0, S * 0.86, S, 7);
  return canvasTexture(c, { srgb: true, repeat: true });
}

function makeFenceTexture() {
  // diamond chain-link mesh on a transparent background (alpha-tested)
  const S = 128;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  g.strokeStyle = 'rgba(168,176,186,1)';
  g.lineWidth = 2.4;
  const step = 16;
  for (let i = -S; i < S * 2; i += step) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke();
    g.beginPath(); g.moveTo(i + S, 0); g.lineTo(i, S); g.stroke();
  }
  const t = canvasTexture(c, { srgb: true, repeat: true });
  t.repeat.set(5, 4);
  return t;
}

function makeGrateTexture() {
  const S = 128;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.fillStyle = '#1c1e22'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#383c42';
  for (let y = 10; y < S; y += 16) g.fillRect(8, y, S - 16, 7);
  g.strokeStyle = '#0e0f12'; g.lineWidth = 6; g.strokeRect(4, 4, S - 8, S - 8);
  return canvasTexture(c, { srgb: true, repeat: true });
}

function makeNewspaperTexture() {
  const S = 64;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  g.fillStyle = '#c9c7bf'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#6d6f73';
  g.fillRect(6, 6, S - 12, 8);
  for (let y = 20; y < S - 6; y += 8) g.fillRect(6, y, S - 12 - (y % 16 ? 8 : 0), 3);
  g.fillStyle = '#8d8b83'; g.fillRect(S * 0.55, 22, S * 0.36, S * 0.38);
  return canvasTexture(c, { srgb: true });
}

function makeGlowTexture() {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255,214,150,0.95)');
  grad.addColorStop(0.30, 'rgba(255,184,104,0.52)');
  grad.addColorStop(0.70, 'rgba(255,160,80,0.16)');
  grad.addColorStop(1, 'rgba(255,150,70,0)');
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  return canvasTexture(c, { srgb: true });
}

function makeShutterTexture() {
  // Corrugated roll-down steel shutter slats (muted, low contrast).
  const W = 128, H = 128;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const slats = 8, sh = H / slats;
  for (let i = 0; i < slats; i++) {
    const y = i * sh;
    const grad = g.createLinearGradient(0, y, 0, y + sh);
    grad.addColorStop(0.00, '#8e949c');
    grad.addColorStop(0.35, '#6b7179');
    grad.addColorStop(0.78, '#4c5158');
    grad.addColorStop(1.00, '#23272c');
    g.fillStyle = grad;
    g.fillRect(0, y, W, sh);
  }
  const rnd = rng32(3131);
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(24,26,30,${0.05 + rnd() * 0.10})`;
    g.fillRect(rnd() * W, 0, 2 + rnd() * 8, H);
  }
  return canvasTexture(c, { srgb: true, repeat: true });
}

function makeSkyTexture() {
  // Night-sky gradient for the dome: deep navy zenith -> hazy blue-grey horizon (reference street haze).
  const c = makeCanvas(16, 256);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.00, '#05080f');
  grad.addColorStop(0.28, '#0b1220');
  grad.addColorStop(0.40, '#1a283c');
  grad.addColorStop(0.47, '#33465f');
  grad.addColorStop(0.50, '#3d4f66');
  grad.addColorStop(0.53, '#2a3648');
  grad.addColorStop(0.62, '#161d28');
  grad.addColorStop(1.00, '#0c1016');
  g.fillStyle = grad; g.fillRect(0, 0, 16, 256);
  return canvasTexture(c, { srgb: true });
}

// ---------------------------------------------------------------------------
// Geometry helpers (core Three.js only)
// ---------------------------------------------------------------------------
// Remap UVs in metres so tiled CanvasTextures keep a constant world scale on every box face.
function worldUV(geo, tile) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    let u, v;
    if (ny > 0.5) { u = pos.getX(i); v = pos.getZ(i); }
    else if (nx > 0.5) { u = pos.getZ(i); v = pos.getY(i); }
    else { u = pos.getX(i); v = pos.getY(i); }
    uv.setXY(i, u / tile, v / tile);
  }
  uv.needsUpdate = true;
  return geo;
}
const boxG = (w, h, d, tile) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile) worldUV(g, tile);
  return g;
};

// Rounded-rectangle sidewalk slab in XZ, extruded from y = 0 to y = 0.15 with a beveled curb edge.
function sidewalkSlabGeometry(x0, x1, z0, z1, cx, cz, R) {
  // Shape space: (X, -Z) because ExtrudeGeometry is laid flat with rotateX(-PI/2).
  const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; // world XZ, CCW seen from +Y
  const sh = new THREE.Shape();
  const pt = (x, z) => [x, -z];
  for (let i = 0; i < 4; i++) {
    const cur = P[i], prev = P[(i - 1 + 4) % 4], next = P[(i + 1) % 4];
    const isCorner = Math.abs(cur[0] - cx) < 1e-6 && Math.abs(cur[1] - cz) < 1e-6;
    if (!isCorner) {
      const q = pt(cur[0], cur[1]);
      if (i === 0) sh.moveTo(q[0], q[1]); else sh.lineTo(q[0], q[1]);
      continue;
    }
    const toPrev = [prev[0] - cur[0], prev[1] - cur[1]];
    const toNext = [next[0] - cur[0], next[1] - cur[1]];
    const lp = Math.hypot(toPrev[0], toPrev[1]), ln = Math.hypot(toNext[0], toNext[1]);
    const a = pt(cur[0] + toPrev[0] / lp * R, cur[1] + toPrev[1] / lp * R);
    const cQ = pt(cur[0], cur[1]);
    const b = pt(cur[0] + toNext[0] / ln * R, cur[1] + toNext[1] / ln * R);
    if (i === 0) sh.moveTo(a[0], a[1]); else sh.lineTo(a[0], a[1]);
    sh.quadraticCurveTo(cQ[0], cQ[1], b[0], b[1]);
  }
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: CURB_Y, steps: 1, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.018, bevelSegments: 1 });
  geo.rotateX(-Math.PI / 2); // shape (x, y) -> world (x, 0, -y = z); depth -> +Y
  worldUV(geo, 1.15);
  return geo;
}

// Curb-cut wedge (right-triangle prism) that lowers the curb smoothly to road level at Y = 0.
function rampWedgeGeometry(width, len, height, dirZ) {
  // profile in (s, y): s = 0 at the road (low), s = len at the curb (high)
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(len, height); sh.lineTo(len, 0); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: width, steps: 1, bevelEnabled: false });
  // local X -> world Z * dirZ, local Y -> world Y, local Z -> world X
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, dirZ),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(-dirZ, 0, 0),
  );
  geo.applyMatrix4(m);
  worldUV(geo, 1.15);
  return geo; // spans z 0..len*dirZ, y 0..height, x from -width..0
}

// Right-angled triangle prism for jersey barriers, extruded along Z.
function jerseyBarrierGeometry(len) {
  const pts = [[-0.30, 0], [0.30, 0], [0.30, 0.26], [0.14, 0.52], [0.10, 0.86], [-0.10, 0.86], [-0.14, 0.52], [-0.30, 0.26]];
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: len, steps: 1, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
  geo.translate(0, 0, -len / 2);
  worldUV(geo, 1.6);
  return geo;
}

function latheG(pts, seg = 14) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-3), y)), seg);
}

// Apply a transform to a geometry clone, then append its edge positions (threshold >= 35 deg) into an outline list.
const _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();
function collectEdges(List, geometry, matrix, thresholdDeg = 35) {
  const eg = new THREE.EdgesGeometry(geometry, thresholdDeg);
  eg.applyMatrix4(matrix);
  const arr = eg.attributes.position.array;
  for (let i = 0; i < arr.length; i += 3) List.push(arr[i], arr[i + 1], arr[i + 2]);
  eg.dispose();
}

// ---------------------------------------------------------------------------
// Arena factory
// ---------------------------------------------------------------------------
export function createMidtownArena(sharedCtx = {}) {
  const scene = sharedCtx.scene || null;
  const group = new THREE.Group();
  group.name = 'MidtownArena';

  const ownedTextures = [];
  const ownedMaterials = [];
  const ownedGeometries = [];
  const seenGeos = new Set();
  const solidColliders = [];
  const passThroughMeshes = [];
  const stepSurfaces = [];
  const bounds = { ...MIDTOWN_BOUNDS };
  const beacons = []; // { mesh, phase } handled through one material pulse

  const tex = (t) => { ownedTextures.push(t); return t; };
  const mat = (m) => { ownedMaterials.push(m); return m; };
  const geo = (g) => { ownedGeometries.push(g); return g; };

  // ---- baked textures --------------------------------------------------------
  const texIntersection = tex(makeIntersectionTexture());
  const texAsphalt = tex(makeAsphaltTileTexture());
  const texConcrete = tex(makeConcreteTexture());
  const texBrickRed = tex(makeBrickTexture({ base: '#8a4636', hi: '#a05340', lo: '#743a2f', mortar: '#43464b' }, 101));
  const texBrickBrown = tex(makeBrickTexture({ base: '#7a5f4c', hi: '#8c6e58', lo: '#664f3f', mortar: '#3f4246' }, 202));
  const texSlate = tex(makeSlateTexture());
  const texWood = tex(makeWoodSlatTexture());
  const texFence = tex(makeFenceTexture());
  const texGrate = tex(makeGrateTexture());
  const texNews = tex(makeNewspaperTexture());
  const texGlow = tex(makeGlowTexture());
  const texShutter = tex(makeShutterTexture());
  const texSky = tex(makeSkyTexture());

  // ---- environment-bucket materials (all surfaces) -----------------------------
  const envMat = (o) => mat(createEnvironmentMaterial(o));
  const mAsphaltCenter = envMat({ surface: 'matteCloth', albedoTex: texIntersection, tint: [1.02, 1.04, 1.10], saturation: 0.42, contrast: 0.84, uvScale: [1, 1] });
  const mAsphaltApron = envMat({ surface: 'matteCloth', albedoTex: texAsphalt, tint: [0.92, 0.95, 1.0], saturation: 0.40, contrast: 0.82, uvScale: [1, 1] });
  const mConcrete = envMat({ surface: 'matteCloth', albedoTex: texConcrete, tint: [0.96, 0.94, 0.90], saturation: 0.50, contrast: 0.84, uvScale: [0.62, 0.62] });
  const mConcreteProp = envMat({ surface: 'matteCloth', albedoTex: texConcrete, tint: [0.86, 0.86, 0.85], saturation: 0.46, contrast: 0.82, uvScale: [0.8, 0.8] });
  const mCurbPaint = envMat({ surface: 'panelSuit', tint: [0.74, 0.58, 0.20], saturation: 0.62, contrast: 0.86, uvScale: [1.4, 1.4] });
  const mBrickRed = envMat({ surface: 'matteCloth', albedoTex: texBrickRed, tint: [1.16, 0.86, 0.74], saturation: 0.82, contrast: 0.86 });
  const mBrickBrown = envMat({ surface: 'matteCloth', albedoTex: texBrickBrown, tint: [1.06, 0.88, 0.76], saturation: 0.70, contrast: 0.84 });
  const mSlate = envMat({ surface: 'matteCloth', albedoTex: texSlate, tint: [0.84, 0.88, 0.96], saturation: 0.46, contrast: 0.82 });
  const mTrim = envMat({ surface: 'panelSuit', tint: [0.40, 0.41, 0.44], saturation: 0.42, contrast: 0.82, uvScale: [1.2, 1.2] });
  const mWindowTrim = envMat({ surface: 'panelSuit', tint: [0.20, 0.22, 0.26], saturation: 0.36, contrast: 0.84, uvScale: [1.2, 1.2] });
  const mSteel = envMat({ surface: 'darkSteel', tint: [0.46, 0.48, 0.54], saturation: 0.40, contrast: 0.86, uvScale: [1.4, 1.4] });
  const mWood = envMat({ surface: 'matteCloth', albedoTex: texWood, tint: [0.86, 0.80, 0.74], saturation: 0.48, contrast: 0.84, uvScale: [0.7, 0.7] });
  const mDarkGlass = envMat({ surface: 'panelSuit', tint: [0.16, 0.19, 0.26], saturation: 0.40, contrast: 0.86, uvScale: [1, 1] });
  const mFence = envMat({ surface: 'brushedSteel', albedoTex: texFence, tint: [0.78, 0.82, 0.90], saturation: 0.35, contrast: 0.84, alphaTest: 0.5, doubleSide: true, uvScale: [1, 1] });
  const mGrate = envMat({ surface: 'darkSteel', albedoTex: texGrate, tint: [0.52, 0.54, 0.58], saturation: 0.35, contrast: 0.86, uvScale: [1, 1] });
  const mDebris = envMat({ surface: 'matteCloth', albedoTex: texNews, tint: [0.86, 0.86, 0.84], saturation: 0.35, contrast: 0.84, uvScale: [1, 1], doubleSide: true });
  const mHydrant = envMat({ surface: 'panelSuit', tint: [0.74, 0.22, 0.14], saturation: 0.65, contrast: 0.86, uvScale: [1.6, 1.6] });
  const mDumpster = envMat({ surface: 'darkSteel', tint: [0.20, 0.30, 0.26], saturation: 0.46, contrast: 0.86, uvScale: [1.5, 1.5] });
  const mCabinet = envMat({ surface: 'panelSuit', tint: [0.34, 0.38, 0.36], saturation: 0.42, contrast: 0.84, uvScale: [1.4, 1.4] });
  const mLampSteel = envMat({ surface: 'darkSteel', tint: [0.34, 0.36, 0.42], saturation: 0.36, contrast: 0.86, uvScale: [1.2, 1.2] });
  const mStone = envMat({ surface: 'matteCloth', albedoTex: texConcrete, tint: [1.10, 1.02, 0.90], saturation: 0.46, contrast: 0.82, uvScale: [0.55, 0.55] });
  const mShutter = envMat({ surface: 'brushedSteel', albedoTex: texShutter, tint: [0.96, 0.98, 1.02], saturation: 0.34, contrast: 0.82, uvScale: [0.5, 0.5] });
  const mAwningRed = envMat({ surface: 'matteCloth', tint: [0.44, 0.16, 0.13], saturation: 0.72, contrast: 0.86, uvScale: [1.4, 1.4] });
  const mAwningGreen = envMat({ surface: 'matteCloth', tint: [0.15, 0.30, 0.21], saturation: 0.68, contrast: 0.86, uvScale: [1.4, 1.4] });
  const mSkyline = envMat({ surface: 'matteCloth', tint: [0.62, 0.72, 0.88], saturation: 0.24, contrast: 0.62, uvScale: [0.3, 0.3] });

  // unlit emissive / additive materials (small, purpose-built)
  const makeBasic = (color, opts = {}) => mat(new THREE.MeshBasicMaterial({ color, ...opts }));
  const mLampLens = makeBasic(0xffbe6b, { toneMapped: false });
  const mBeacon = makeBasic(0xff3026, { toneMapped: false });
  const mPool = mat(new THREE.MeshBasicMaterial({ map: texGlow, color: 0xffb066, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const mSky = mat(new THREE.MeshBasicMaterial({ map: texSky, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
  // Additive billboard halo around each lamp head (instanced, camera-facing in the vertex shader).
  const mLampHalo = mat(new THREE.ShaderMaterial({
    uniforms: { uTex: { value: texGlow }, uColor: { value: new THREE.Vector3(1.0, 0.72, 0.40) }, uOpacity: { value: 0.62 }, uSize: { value: 3.2 } },
    vertexShader: /* glsl */`
      uniform float uSize;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 center = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec4 mv = modelViewMatrix * center;
        mv.xy += position.xy * uSize;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform sampler2D uTex; uniform vec3 uColor; uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec4 t = texture2D(uTex, vUv);
        gl_FragColor = vec4(uColor * t.rgb, t.a * uOpacity);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
  }));
  const mCone = mat(new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Vector3(1.0, 0.70, 0.38) }, uOpacity: { value: 0.075 } },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      void main() {
        vUv = uv;
        vec4 lp = vec4(position, 1.0);
        vec3 ln = normal;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          ln = mat3(instanceMatrix) * ln;
        #endif
        vec4 wp = modelMatrix * lp;
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * ln);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform vec3 uColor; uniform float uOpacity;
      varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float edge = pow(abs(dot(normalize(vN), V)), 2.0);        // soft silhouette fade (no hard cone edges)
        float fade = smoothstep(0.0, 0.62, vUv.y) * (1.0 - 0.55 * smoothstep(0.72, 1.0, vUv.y));
        float a = uOpacity * edge * fade;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  const mOutline = mat(new THREE.LineBasicMaterial({ color: 0x0a0c12, transparent: true, opacity: 0.9 }));

  // ---- helpers to add meshes ----------------------------------------------------
  const addMesh = (geometry, material, opts = {}) => {
    const m = new THREE.Mesh(geometry, material);
    m.name = opts.name || 'arena_mesh';
    m.matrixAutoUpdate = false;
    if (opts.matrix) m.matrix.copy(opts.matrix); else m.matrix.identity();
    if (opts.passThrough) { m.userData.passThrough = true; passThroughMeshes.push(m); }
    group.add(m);
    if (opts.disposeGeometry !== false) ownedGeometries.push(geometry);
    return m;
  };
  const makeInstanced = (geometry, material, matrices, opts = {}) => {
    const im = new THREE.InstancedMesh(geometry, material, matrices.length);
    im.name = opts.name || 'arena_inst';
    for (let i = 0; i < matrices.length; i++) im.setMatrixAt(i, matrices[i]);
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = false; im.receiveShadow = false;
    im.frustumCulled = true;
    im.computeBoundingSphere();
    if (opts.color) {
      for (let i = 0; i < matrices.length; i++) im.setColorAt(i, opts.color[i]);
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    group.add(im);
    ownedGeometries.push(geometry);
    if (opts.passThrough) { im.userData.passThrough = true; passThroughMeshes.push(im); }
    return im;
  };

  // ===========================================================================
  // 1. GROUND — playable intersection plane + outer apron (no void cracks from free cam)
  // ===========================================================================
  {
    const gCenter = geo(new THREE.PlaneGeometry(30, 20, 1, 1));
    gCenter.rotateX(-Math.PI / 2);
    addMesh(gCenter, mAsphaltCenter, { name: 'arena_intersection' });
    const gApron = geo(new THREE.PlaneGeometry(180, 180, 1, 1));
    gApron.rotateX(-Math.PI / 2);
    gApron.translate(0, -0.012, 0);
    const uv = gApron.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 31, uv.getY(i) * 33);
    addMesh(gApron, mAsphaltApron, { name: 'arena_apron', passThrough: true });
  }

  // ===========================================================================
  // 2. SIDEWALKS, CURBS, CURB-CUT RAMPS (Y 0 -> 0.15 m)
  // ===========================================================================
  const outlinePts = [];
  {
    const B = new GeoBatch(mConcrete);
    const paint = new GeoBatch(mCurbPaint);
    const cornerR = 1.7;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x0 = sx > 0 ? ROAD_HALF_X : -SIDEWALK_OUTER_X;
        const x1 = sx > 0 ? SIDEWALK_OUTER_X : -ROAD_HALF_X;
        const z0 = sz > 0 ? SIDEWALK_INNER_Z : -SIDEWALK_OUTER_Z;
        const z1 = sz > 0 ? SIDEWALK_OUTER_Z : -SIDEWALK_INNER_Z;
        const cx = sx * ROAD_HALF_X, cz = sz * ROAD_HALF_Z;
        const slab = sidewalkSlabGeometry(x0, x1, z0, z1, cx, cz, cornerR);
        B.add(slab, new THREE.Matrix4());
        collectEdges(outlinePts, slab, new THREE.Matrix4(), 35);
        slab.dispose();
        // step surface (full block; the rounded corner is visual, capsule auto-steps 0.15 m)
        stepSurfaces.push({ x0, x1, z0, z1, y: CURB_Y, name: 'sidewalk' });

        // curb paint strips along the two road-facing edges
        const edgeLenX = (x1 - x0) - cornerR - 0.3;
        const edgeCx = sx * (ROAD_HALF_X + cornerR + 0.15 + edgeLenX / 2);
        paint.add(boxG(edgeLenX, 0.016, 0.15, 1), new THREE.Matrix4().makeTranslation(edgeCx, CURB_Y + 0.002, sz * (SIDEWALK_INNER_Z + 0.11)));
        const edgeLenZ = (z1 - z0) - cornerR - 0.3;
        const edgeCz = sz * (SIDEWALK_INNER_Z + cornerR + 0.15 + edgeLenZ / 2);
        paint.add(boxG(0.15, 0.016, edgeLenZ, 1), new THREE.Matrix4().makeTranslation(sx * (ROAD_HALF_X + 0.11), CURB_Y + 0.002, edgeCz));

        // curb-cut ramp wedge on the horizontal road-facing edge of each block
        const rampCx = sx * 8.0;
        const rx0 = rampCx - RAMP_HALF_W, rx1 = rampCx + RAMP_HALF_W;
        const rLow = sz * (SIDEWALK_INNER_Z - RAMP_LEN), rEdge = sz * SIDEWALK_INNER_Z;
        const wedge = rampWedgeGeometry(RAMP_HALF_W * 2, RAMP_LEN, CURB_Y, sz);
        // wedge spans z 0..(sz*len) and x -width..0; move so it sits at [rx0..rx1] x [rLow..rEdge]
        const mW = new THREE.Matrix4().makeTranslation(rx1, 0, rLow);
        B.add(wedge, mW);
        wedge.dispose();
        stepSurfaces.push({
          x0: rx0, x1: rx1, z0: Math.min(rLow, rEdge), z1: Math.max(rLow, rEdge), y: CURB_Y,
          ramp: { axis: 'z', edge: rEdge, low: rLow }, name: 'curb_cut',
        });
      }
    }
    const mConc = addMesh(B.build(), mConcrete, { name: 'arena_sidewalks' });
    void mConc;
    addMesh(paint.build(), mCurbPaint, { name: 'arena_curb_paint' });
  }

  // Storm-drain grates + manhole covers (InstancedMesh, flush with road)
  {
    const gGrate = geo(boxG(0.86, 0.028, 0.34, 1));
    const grateM = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      grateM.push(new THREE.Matrix4().makeTranslation(sx * (ROAD_HALF_X - 0.62), 0.014, sz * (SIDEWALK_INNER_Z - 0.10)));
      grateM.push(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(sx * (ROAD_HALF_X - 0.10), 0.014, sz * (SIDEWALK_INNER_Z - 0.62)));
    }
    makeInstanced(gGrate, mGrate, grateM, { name: 'arena_grates', passThrough: true });

    const gManhole = geo(new THREE.CylinderGeometry(0.42, 0.44, 0.022, 22));
    const manM = [[-8.6, 3.1], [8.2, -2.8], [1.8, 7.4]].map(([x, z]) => new THREE.Matrix4().makeTranslation(x, 0.012, z));
    makeInstanced(gManhole, mGrate, manM, { name: 'arena_manholes', passThrough: true });
  }

  // ===========================================================================
  // 3. PERIMETER BUILDINGS (merged per material) + instanced window grids
  // ===========================================================================
  // { x0, x1, z0, z1, h, mat: key, face: [nx, nz], setback, tower }
  const BUILDINGS = [
    // North block (z <= -10.2) — street corridor slot open at x in [-4.9, 4.9]
    { x0: -21, x1: -4.9, z0: -25, z1: -10.2, h: 17.5, mk: 'brickRed', face: [0, 1], setback: true, fireEscape: true },
    { x0: 4.9, x1: 12.0, z0: -25, z1: -10.2, h: 14.5, mk: 'brickBrown', face: [0, 1], setback: true },
    { x0: 12.2, x1: 21, z0: -25, z1: -10.2, h: 20.5, mk: 'brickRed', face: [0, 1], setback: true, fireEscape: true, tower: true },
    // South block (z >= 10.2) — street corridor slot open at x in [-4.9, 4.9]
    { x0: -21, x1: -4.9, z0: 10.2, z1: 25, h: 21.0, mk: 'brickBrown', face: [0, -1], setback: true, tower: true },
    { x0: 4.9, x1: 12.4, z0: 10.2, z1: 25, h: 13.8, mk: 'brickRed', face: [0, -1], setback: true, fireEscape: true },
    { x0: 12.6, x1: 21, z0: 10.2, z1: 25, h: 18.6, mk: 'slate', face: [0, -1], setback: true },
    // East block (x >= 15.2) — street corridor slot open at z in [-4.4, 4.4]
    { x0: 15.2, x1: 28, z0: -12.5, z1: -4.4, h: 26.5, mk: 'brickRed', face: [-1, 0], setback: true, tower: true },
    { x0: 15.2, x1: 28, z0: 4.4, z1: 12.5, h: 16.8, mk: 'brickBrown', face: [-1, 0], setback: true, fireEscape: true },
    // West block (x <= -15.2) — street corridor slot open at z in [-4.4, 4.4]
    { x0: -28, x1: -15.2, z0: -12.5, z1: -4.4, h: 15.6, mk: 'slate', face: [1, 0], setback: true, fireEscape: true },
    { x0: -28, x1: -15.2, z0: 4.4, z1: 12.5, h: 23.4, mk: 'brickRed', face: [1, 0], setback: true, fireEscape: true, tower: true },
  ];
  // Distant street-canyon buildings beyond each perimeter block: they carry the street vista down each
  // arm (merged into the same brick/slate batches, no outlines, sparse instanced windows, full colliders).
  const CORRIDOR_BUILDINGS = [
    // North arm (-Z)
    { x0: -15, x1: -4.92, z0: -38.0, z1: -25.3, h: 21.0, mk: 'brickRed', face: [1, 0] },
    { x0: -15, x1: -4.92, z0: -50.0, z1: -38.4, h: 29.0, mk: 'slate', face: [1, 0] },
    { x0: -15, x1: -4.92, z0: -62.0, z1: -50.4, h: 18.5, mk: 'brickBrown', face: [1, 0] },
    { x0: 4.92, x1: 15, z0: -35.0, z1: -25.3, h: 17.0, mk: 'brickBrown', face: [-1, 0] },
    { x0: 4.92, x1: 15, z0: -48.0, z1: -35.4, h: 25.5, mk: 'brickRed', face: [-1, 0] },
    { x0: 4.92, x1: 15, z0: -62.0, z1: -48.4, h: 31.0, mk: 'slate', face: [-1, 0] },
    // South arm (+Z)
    { x0: -15, x1: -4.92, z0: 25.3, z1: 36.0, h: 18.0, mk: 'brickBrown', face: [1, 0] },
    { x0: -15, x1: -4.92, z0: 36.4, z1: 49.0, h: 26.0, mk: 'brickRed', face: [1, 0] },
    { x0: -15, x1: -4.92, z0: 49.4, z1: 62.0, h: 30.5, mk: 'slate', face: [1, 0] },
    { x0: 4.92, x1: 15, z0: 25.3, z1: 37.0, h: 22.5, mk: 'slate', face: [-1, 0] },
    { x0: 4.92, x1: 15, z0: 37.4, z1: 50.0, h: 16.5, mk: 'brickRed', face: [-1, 0] },
    { x0: 4.92, x1: 15, z0: 50.4, z1: 62.0, h: 24.0, mk: 'brickBrown', face: [-1, 0] },
    // East arm (+X)
    { x0: 28.3, x1: 39.0, z0: -15, z1: -4.42, h: 22.0, mk: 'brickBrown', face: [0, 1] },
    { x0: 39.4, x1: 50.0, z0: -15, z1: -4.42, h: 30.0, mk: 'slate', face: [0, 1] },
    { x0: 50.4, x1: 62.0, z0: -15, z1: -4.42, h: 18.0, mk: 'brickRed', face: [0, 1] },
    { x0: 28.3, x1: 37.0, z0: 4.42, z1: 15, h: 17.5, mk: 'brickRed', face: [0, -1] },
    { x0: 37.4, x1: 48.0, z0: 4.42, z1: 15, h: 26.0, mk: 'brickBrown', face: [0, -1] },
    { x0: 48.4, x1: 62.0, z0: 4.42, z1: 15, h: 24.0, mk: 'slate', face: [0, -1] },
    // West arm (-X)
    { x0: -39.0, x1: -28.3, z0: -15, z1: -4.42, h: 19.0, mk: 'slate', face: [0, 1] },
    { x0: -50.0, x1: -39.4, z0: -15, z1: -4.42, h: 27.0, mk: 'brickRed', face: [0, 1] },
    { x0: -62.0, x1: -50.4, z0: -15, z1: -4.42, h: 16.5, mk: 'brickBrown', face: [0, 1] },
    { x0: -37.0, x1: -28.3, z0: 4.42, z1: 15, h: 24.0, mk: 'brickBrown', face: [0, -1] },
    { x0: -48.0, x1: -37.4, z0: 4.42, z1: 15, h: 17.5, mk: 'brickRed', face: [0, -1] },
    { x0: -62.0, x1: -48.4, z0: 4.42, z1: 15, h: 29.0, mk: 'slate', face: [0, -1] },
  ];
  // Far skyline towers in cool haze (single merged batch, no outlines, outside the playable bounds).
  const SKYLINE = [
    { x: 1.5, z: -68, w: 13, d: 12, h: 62 }, { x: -9, z: -70, w: 12, d: 12, h: 48 },
    { x: 13, z: -69, w: 12, d: 12, h: 54 }, { x: -26, z: -64, w: 16, d: 12, h: 40 },
    { x: 28, z: -64, w: 15, d: 12, h: 44 },
    { x: -2, z: 68, w: 14, d: 12, h: 58 }, { x: 11, z: 70, w: 12, d: 12, h: 46 },
    { x: -14, z: 69, w: 12, d: 12, h: 52 }, { x: -30, z: 64, w: 15, d: 12, h: 40 },
    { x: 27, z: 64, w: 16, d: 12, h: 46 },
    { x: 68, z: 1.2, w: 12, d: 14, h: 64 }, { x: 70, z: -9, w: 12, d: 12, h: 48 },
    { x: 69, z: 12, w: 12, d: 12, h: 54 }, { x: 64, z: -27, w: 12, d: 16, h: 42 },
    { x: 64, z: 28, w: 12, d: 15, h: 44 },
    { x: -68, z: -1.5, w: 12, d: 14, h: 60 }, { x: -70, z: 10, w: 12, d: 12, h: 52 },
    { x: -69, z: -13, w: 12, d: 12, h: 44 }, { x: -64, z: 27, w: 12, d: 15, h: 40 },
    { x: -64, z: -28, w: 12, d: 15, h: 44 },
  ];
  const batches = {
    brickRed: new GeoBatch(mBrickRed), brickBrown: new GeoBatch(mBrickBrown),
    slate: new GeoBatch(mSlate), trim: new GeoBatch(mTrim), steel: new GeoBatch(mSteel), wood: new GeoBatch(mWood),
    stone: new GeoBatch(mStone), shutter: new GeoBatch(mShutter),
    awningRed: new GeoBatch(mAwningRed), awningGreen: new GeoBatch(mAwningGreen),
  };

  const windowFrames = [], windowPanes = [], windowLit = [], beaconM = [];
  const rnd = rng32(777);
  const IDENT = new THREE.Matrix4();
  const WINDOW_UNIT = new THREE.Vector3(1, 1, 1);

  // Instanced window grid on one facade (shared by arena-perimeter and corridor buildings).
  const pushFacadeWindows = (nx, nz, faceX, faceZ, along, alongC, h, opts = {}) => {
    const margin = opts.margin ?? 2.4, colStep = opts.colStep ?? 2.7, rowStep = opts.rowStep ?? 3.3;
    const y0 = opts.y0 ?? 6.1, topPad = opts.topPad ?? 2.6, litProb = opts.litProb ?? 0.06;
    const cols = Math.max(1, Math.floor((along - margin) / colStep));
    const rows = Math.max(1, Math.floor((h - (y0 + 0.9)) / rowStep));
    const stepA = (along - margin) / cols;
    const baseQ = nx !== 0
      ? new THREE.Quaternion().setFromEuler(new THREE.Euler(0, nx > 0 ? Math.PI / 2 : -Math.PI / 2, 0))
      : new THREE.Quaternion().setFromEuler(new THREE.Euler(0, nz > 0 ? 0 : Math.PI, 0));
    for (let r = 0; r < rows; r++) {
      const y = y0 + r * rowStep;
      if (y > h - topPad) break;
      for (let c = 0; c < cols; c++) {
        const a = alongC - along / 2 + margin / 2 + stepA * (c + 0.5);
        const px = nx !== 0 ? faceX + nx * 0.06 : a;
        const pz = nz !== 0 ? faceZ + nz * 0.06 : a;
        windowFrames.push(new THREE.Matrix4().compose(new THREE.Vector3(px, y, pz), baseQ, WINDOW_UNIT));
        const mp = new THREE.Matrix4().compose(new THREE.Vector3(px + nx * 0.055, y, pz + nz * 0.055), baseQ, WINDOW_UNIT);
        if (rnd() < litProb) windowLit.push(mp); else windowPanes.push(mp);
      }
    }
    return rows;
  };

  // Masonry ground-floor base + storefront bays (display windows, roll-down shutters, doors, awnings) on the
  // arena-facing facade. Geometry is merged into the stone / shutter / awning / trim batches (no extra per-bay calls).
  const AWNING_TILT = 0.52;
  const addStorefront = (nx, nz, faceX, faceZ, along, cx, cz) => {
    const bandH = 3.55;
    const qF = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(nx, nz), 0));
    const qAwn = qF.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(AWNING_TILT, 0, 0)));
    const fx = nx !== 0 ? faceX : cx, fz = nz !== 0 ? faceZ : cz;
    const mAt = (a, y, out, q = qF, s = WINDOW_UNIT) => new THREE.Matrix4().compose(
      new THREE.Vector3(fx + nx * out + nz * a, y, fz + nz * out - nx * a), q, s);
    batches.stone.add(boxG(along + 0.04, bandH, 0.2, 1.6), mAt(0, bandH / 2, 0.10));
    for (const s of [-1, 1]) batches.stone.add(boxG(0.62, bandH, 0.34, 1.6), mAt(s * (along / 2 - 0.31), bandH / 2, 0.17));
    const cols = Math.max(1, Math.floor(along / 3.9));
    const usable = Math.max(1.4, along - 1.5);
    const step = usable / cols;
    const bw = Math.min(3.15, step - 0.45);
    for (let c = 0; c < cols; c++) {
      const a = -usable / 2 + step * (c + 0.5);
      const kind = rnd();
      let awning = false;
      if (kind < 0.46) {
        // display window: stone lintel + sill + jambs, muted glass pane (some dimly lit), awning
        batches.trim.add(boxG(bw + 0.34, 0.2, 0.22, 1.6), mAt(a, 2.88, 0.14));
        batches.trim.add(boxG(bw + 0.34, 0.16, 0.24, 1.6), mAt(a, 0.64, 0.14));
        for (const s of [-1, 1]) batches.trim.add(boxG(0.16, 2.24, 0.2, 1.6), mAt(a + s * (bw / 2 + 0.08), 1.76, 0.13));
        const paneM = mAt(a, 1.76, 0.205, qF, new THREE.Vector3(bw / 1.18, 1.92 / 1.82, 1));
        if (rnd() < 0.22) windowLit.push(paneM); else windowPanes.push(paneM);
        awning = rnd() < 0.66;
      } else if (kind < 0.78) {
        // corrugated roll-down shutter
        batches.shutter.add(boxG(bw, 2.46, 0.07, 1.0), mAt(a, 1.35, 0.13));
        batches.trim.add(boxG(bw + 0.3, 0.2, 0.2, 1.6), mAt(a, 2.66, 0.13));
        for (const s of [-1, 1]) batches.trim.add(boxG(0.14, 2.5, 0.18, 1.6), mAt(a + s * (bw / 2 + 0.06), 1.3, 0.12));
        awning = rnd() < 0.3;
      } else {
        // service door + transom + handle
        batches.trim.add(boxG(1.16, 2.3, 0.08, 1.6), mAt(a, 1.16, 0.13));
        batches.trim.add(boxG(1.4, 0.15, 0.2, 1.6), mAt(a, 2.42, 0.14));
        batches.trim.add(boxG(0.92, 0.5, 0.07, 1.6), mAt(a, 2.86, 0.13));
        batches.trim.add(boxG(0.07, 0.07, 0.06, 1.6), mAt(a + 0.36, 1.12, 0.18));
      }
      if (awning) {
        const awnBatch = rnd() < 0.5 ? batches.awningRed : batches.awningGreen;
        const aw = bw + 0.34, ad = 1.05;
        const gAwn = boxG(aw, 0.07, ad, 1.2);
        gAwn.translate(0, 0, ad / 2);
        awnBatch.add(gAwn, mAt(a, 3.0, 0.14, qAwn));
        gAwn.dispose();
        const lipOut = 0.14 + Math.cos(AWNING_TILT) * ad;
        const lipY = 3.0 - Math.sin(AWNING_TILT) * ad - 0.11;
        awnBatch.add(boxG(aw, 0.22, 0.05, 1.2), mAt(a, lipY, lipOut));
      }
    }
  };

  for (const b of BUILDINGS) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const batch = batches[b.mk] || batches.slate;
    // main volume
    const mBody = new THREE.Matrix4().makeTranslation(cx, b.h / 2, cz);
    batch.add(boxG(w, b.h, d, b.mk === 'slate' ? 3.2 : 2.6), mBody);
    collectEdges(outlinePts, boxG(w, b.h, d), mBody, 35);
    // ground-floor cornice ledge + roof parapet
    batches.trim.add(boxG(w + 0.34, 0.42, d + 0.34, 2.2), new THREE.Matrix4().makeTranslation(cx, 3.95, cz));
    batches.trim.add(boxG(w + 0.46, 0.55, d + 0.46, 2.2), new THREE.Matrix4().makeTranslation(cx, b.h + 0.275, cz));
    // stepped upper setback tier (crown) on most buildings
    let roofY = b.h + 0.55;
    if (b.setback) {
      const sh = 2.2 + rnd() * 2.2;
      const sw = w * 0.60, sd = d * 0.62;
      batches[b.mk].add(boxG(sw, sh, sd, b.mk === 'slate' ? 3.2 : 2.6), new THREE.Matrix4().makeTranslation(cx, b.h + sh / 2, cz));
      collectEdges(outlinePts, boxG(sw, sh, sd), new THREE.Matrix4().makeTranslation(cx, b.h + sh / 2, cz), 35);
      batches.trim.add(boxG(sw + 0.4, 0.38, sd + 0.4, 2.2), new THREE.Matrix4().makeTranslation(cx, b.h + sh + 0.19, cz));
      roofY = b.h + sh + 0.38;
    }
    b.roofY = roofY;

    // solid collider for the camera spring arm / occlusion (full footprint up to the roof)
    solidColliders.push(boxCollider(cx, roofY / 2, cz, w, roofY, d, `bld_${b.mk}_${Math.round(cx)}_${Math.round(cz)}`, false));

    // ---- instanced window grid + masonry storefront bays on the arena-facing facade ----
    const [nx, nz] = b.face;
    const faceX = nx !== 0 ? (nx > 0 ? b.x1 : b.x0) : 0;
    const faceZ = nz !== 0 ? (nz > 0 ? b.z1 : b.z0) : 0;
    const along = nx !== 0 ? d : w;
    const alongC = nx !== 0 ? cz : cx;
    const rows = pushFacadeWindows(nx, nz, faceX, faceZ, along, alongC, b.h, { litProb: 0.06 });
    addStorefront(nx, nz, faceX, faceZ, along, cx, cz);

    // ---- rooftop clutter, water towers, fire escapes ----
    const roofTop = roofY;
    // HVAC boxes
    batches.steel.add(boxG(1.8, 0.9, 1.3, 1.6), new THREE.Matrix4().makeTranslation(cx - w * 0.18, roofTop + 0.45, cz + (nz !== 0 ? -nz : 0) * d * 0.1));
    batches.steel.add(boxG(1.1, 0.7, 1.1, 1.6), new THREE.Matrix4().makeTranslation(cx + w * 0.22, roofTop + 0.35, cz - (nz !== 0 ? -nz : 0) * d * 0.18));
    // pipe vents
    for (let k = 0; k < 2; k++) {
      batches.steel.add(new THREE.CylinderGeometry(0.11, 0.13, 1.1, 8), new THREE.Matrix4().makeTranslation(cx + (k ? 1 : -1) * w * 0.06, roofTop + 0.55, cz + (k ? 0.4 : -0.3)));
    }
    if (b.tower) {
      const tx = cx + (nx !== 0 ? nx * -1.2 : w * 0.12), tz = cz + (nz !== 0 ? nz * -1.0 : d * 0.1);
      const baseY = roofTop + 0.85;
      // steel support frame + cross braces
      batches.steel.add(boxG(3.0, 0.14, 3.0, 1.6), new THREE.Matrix4().makeTranslation(tx, baseY, tz));
      const legOff = 1.15;
      for (const lx of [-legOff, legOff]) for (const lz of [-legOff, legOff]) {
        const legG = new THREE.CylinderGeometry(0.07, 0.08, 2.6, 6);
        batches.steel.add(legG, xform({ position: [tx + lx * 0.86, baseY + 1.3, tz + lz * 0.86], rotation: [lz * 0.12, 0, -lx * 0.12] }));
      }
      for (const s of [-1, 1]) {
        batches.steel.add(boxG(2.3, 0.07, 0.07, 1.2), xform({ position: [tx + s * 1.0, baseY + 1.3, tz + 1.02], rotation: [0, 0, 0.72] }));
        batches.steel.add(boxG(2.3, 0.07, 0.07, 1.2), xform({ position: [tx + s * 1.0, baseY + 1.3, tz - 1.02], rotation: [0, 0, -0.72] }));
      }
      // wooden slat tank + steel hoops are baked in the wood texture; conical steel roof
      const tankY = baseY + 2.55;
      const tankG = latheG([[0.02, 0.0], [1.55, 0.0], [1.62, 0.25], [1.58, 2.9], [1.64, 3.1], [1.2, 3.9], [0.05, 4.35]], 20);
      const mTank = new THREE.Matrix4().makeTranslation(tx, tankY, tz);
      batches.wood.add(tankG, mTank);
      collectEdges(outlinePts, latheG([[1.6, 0.0], [1.6, 3.1], [0.2, 4.2]], 10), mTank, 35);
      batches.steel.add(new THREE.CylinderGeometry(0.045, 0.045, 0.35, 6), new THREE.Matrix4().makeTranslation(tx, tankY + 4.45, tz));
      // warning beacon on the tower peak
      beaconM.push({ m: new THREE.Matrix4().makeTranslation(tx, tankY + 4.78, tz), phase: 0 });
    }
    if (b.fireEscape) {
      // steel fire-escape platforms + rails + ladders on the facade
      const levels = Math.min(3, rows);
      for (let l = 0; l < levels; l++) {
        const fy = 5.6 + l * 4.9;
        if (fy > b.h - 2.2) break;
        const off = 0.62;
        const cA = alongC + (l % 2 ? along * 0.12 : -along * 0.14);
        const px = nx !== 0 ? faceX + nx * off : cA;
        const pz = nz !== 0 ? faceZ + nz * off : cA;
        const platW = nx !== 0 ? 1.05 : 3.1, platD = nx !== 0 ? 3.1 : 1.05;
        batches.steel.add(boxG(platW, 0.07, platD, 1.4), new THREE.Matrix4().makeTranslation(px, fy, pz));
        // handrail + top rail (along the platform long axis) and verticals
        const railH = 0.98;
        if (nx !== 0) {
          const rxp = faceX + nx * (off + 0.5);
          batches.steel.add(boxG(0.05, 0.05, 3.1, 1.2), new THREE.Matrix4().makeTranslation(rxp, fy + railH, pz));
          for (const dz of [-1.45, -0.5, 0.5, 1.45]) batches.steel.add(boxG(0.04, railH, 0.04, 1.2), new THREE.Matrix4().makeTranslation(rxp, fy + railH / 2, pz + dz));
          // ladder stringers
          batches.steel.add(boxG(0.05, 0.05, 0.05, 1.2), new THREE.Matrix4().makeTranslation(px, fy + 2.45, pz + 1.1));
          batches.steel.add(boxG(0.06, 4.9, 0.06, 1.2), xform({ position: [faceX + nx * (off + 0.25), fy + 2.4, pz + 1.1], rotation: [0.22, 0, 0] }));
        } else {
          const rzp = faceZ + nz * (off + 0.5);
          batches.steel.add(boxG(3.1, 0.05, 0.05, 1.2), new THREE.Matrix4().makeTranslation(px, fy + railH, rzp));
          for (const dx of [-1.45, -0.5, 0.5, 1.45]) batches.steel.add(boxG(0.04, railH, 0.04, 1.2), new THREE.Matrix4().makeTranslation(px + dx, fy + railH / 2, rzp));
          batches.steel.add(boxG(0.06, 4.9, 0.06, 1.2), xform({ position: [px + 1.1, fy + 2.4, faceZ + nz * (off + 0.25)], rotation: [0, 0, 0.22] }));
        }
      }
    }
    // red aircraft warning beacon on the tallest inner roof corners
    if (b.h >= 20) {
      const bx = nx !== 0 ? faceX + nx * 0.4 : b.x0 + 1.4;
      const bz = nz !== 0 ? faceZ + nz * 0.4 : b.z0 + 1.4;
      beaconM.push({ m: new THREE.Matrix4().makeTranslation(bx, b.h + 1.05, bz), phase: 0 });
    }
  }

  // Distant street-canyon buildings: merged into the brick / slate batches, parapet + crown, no outlines.
  for (const b of CORRIDOR_BUILDINGS) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const batch = batches[b.mk] || batches.slate;
    const tile = b.mk === 'slate' ? 3.2 : 2.6;
    batch.add(boxG(w, b.h, d, tile), new THREE.Matrix4().makeTranslation(cx, b.h / 2, cz));
    batches.trim.add(boxG(w + 0.4, 0.5, d + 0.4, 2.2), new THREE.Matrix4().makeTranslation(cx, b.h + 0.25, cz));
    const ch = 1.8 + rnd() * 2.6;
    batch.add(boxG(w * 0.62, ch, d * 0.62, tile), new THREE.Matrix4().makeTranslation(cx, b.h + ch / 2, cz));
    solidColliders.push(boxCollider(cx, b.h / 2, cz, w, b.h, d, `far_${b.mk}_${Math.round(cx)}_${Math.round(cz)}`, false));
    const [nx, nz] = b.face;
    const faceX = nx !== 0 ? (nx > 0 ? b.x1 : b.x0) : 0;
    const faceZ = nz !== 0 ? (nz > 0 ? b.z1 : b.z0) : 0;
    const along = nx !== 0 ? d : w;
    const alongC = nx !== 0 ? cz : cx;
    pushFacadeWindows(nx, nz, faceX, faceZ, along, alongC, b.h, { colStep: 3.2, rowStep: 3.5, y0: 5.8, topPad: 2.4, litProb: 0.08 });
  }

  // flush merged batches
  for (const [key, batch] of Object.entries(batches)) {
    if (batch.isEmpty) continue;
    const mesh = addMesh(batch.build(), batch.material, { name: `arena_buildings_${key}` });
    mesh.userData.arenaBatch = key;
  }

  // 3c. Far skyline silhouettes in cool haze (one merged batch; no outlines, no colliders).
  {
    const B = new GeoBatch(mSkyline);
    for (const t of SKYLINE) {
      B.add(boxG(t.w, t.h, t.d), new THREE.Matrix4().makeTranslation(t.x, t.h / 2, t.z));
      B.add(boxG(t.w * 0.6, t.h * 0.12, t.d * 0.6), new THREE.Matrix4().makeTranslation(t.x, t.h + t.h * 0.06, t.z));
      if (t.h > 50) B.add(new THREE.CylinderGeometry(0.18, 0.32, t.h * 0.14, 6), new THREE.Matrix4().makeTranslation(t.x, t.h * 1.16, t.z));
    }
    addMesh(B.build(), mSkyline, { name: 'arena_skyline' });
  }

  // 3d. Sky dome: camera-following gradient sphere so the high free cam never sees a black void.
  {
    const gSky = geo(new THREE.SphereGeometry(84, 28, 14));
    const sky = new THREE.Mesh(gSky, mSky);
    sky.name = 'arena_sky_dome';
    sky.frustumCulled = false;
    sky.matrixAutoUpdate = false;
    sky.renderOrder = -1000;
    sky.onBeforeRender = function (renderer, scene, camera) {
      this.matrixWorld.makeTranslation(camera.position.x, 0, camera.position.z);
    };
    group.add(sky);
  }

  // instanced window grids: frame plate (trim), dark pane, warm lit pane
  {
    const gFrame = geo(new THREE.BoxGeometry(1.62, 2.2, 0.09));
    const gPane = geo(new THREE.BoxGeometry(1.18, 1.82, 0.07));
    makeInstanced(gFrame, mWindowTrim, windowFrames, { name: 'arena_window_frames' });
    makeInstanced(gPane, mDarkGlass, windowPanes, { name: 'arena_windows_dark' });
    makeInstanced(gPane.clone(), makeBasic(0x9a7444, { toneMapped: false }), windowLit, { name: 'arena_windows_lit' });
  }

  // combined ink crease outlines (ONE LineSegments draw call; only major architecture)
  {
    const gOut = geo(new THREE.BufferGeometry());
    gOut.setAttribute('position', new THREE.BufferAttribute(new Float32Array(outlinePts), 3));
    const lines = new THREE.LineSegments(gOut, mOutline);
    lines.name = 'arena_ink_outlines';
    lines.matrixAutoUpdate = false;
    group.add(lines);
  }

  // ===========================================================================
  // 4. STREET FURNITURE (InstancedMesh)
  // ===========================================================================
  const addCollider = (cx, cz, sx, sy, sz, y0, name) => {
    solidColliders.push(boxCollider(cx, y0 + sy / 2, cz, sx, sy, sz, name, false));
  };

  // ---- bollards (cast-iron) ----
  {
    const gB = geo(latheG([[0.15, 0.0], [0.15, 0.06], [0.10, 0.10], [0.095, 0.84], [0.12, 0.88], [0.11, 0.96], [0.02, 1.0]], 14));
    worldUV(gB, 0.9);
    const ms = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const y = CURB_Y;
      ms.push(new THREE.Matrix4().makeTranslation(sx * 5.6, y, sz * 4.55));
      ms.push(new THREE.Matrix4().makeTranslation(sx * 7.4, y, sz * 4.55));
      ms.push(new THREE.Matrix4().makeTranslation(sx * 9.2, y, sz * 4.55));
      ms.push(new THREE.Matrix4().makeTranslation(sx * 4.98, y, sz * 5.9));
      ms.push(new THREE.Matrix4().makeTranslation(sx * 4.98, y, sz * 7.6));
    }
    makeInstanced(gB, mLampSteel, ms, { name: 'arena_bollards' });
  }
  // ---- fire hydrants ----
  {
    const B = new GeoBatch(mHydrant);
    B.add(latheG([[0.19, 0.0], [0.19, 0.07], [0.13, 0.10], [0.125, 0.52], [0.16, 0.56], [0.15, 0.64], [0.09, 0.72], [0.02, 0.78]], 12), IDENT);
    B.add(new THREE.CylinderGeometry(0.07, 0.07, 0.44, 8), xform({ position: [0, 0.46, 0], rotation: [0, 0, Math.PI / 2] }));
    B.add(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 10), xform({ position: [0.22, 0.46, 0], rotation: [0, 0, Math.PI / 2] }));
    B.add(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 10), xform({ position: [-0.22, 0.46, 0], rotation: [0, 0, Math.PI / 2] }));
    B.add(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8), xform({ position: [0, 0.42, 0.2], rotation: [Math.PI / 2, 0, 0] }));
    const ms = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) ms.push(new THREE.Matrix4().makeTranslation(sx * 11.4, CURB_Y, sz * 6.9));
    makeInstanced(B.build(), mHydrant, ms, { name: 'arena_hydrants' });
  }
  // ---- steel dumpsters with angled lids ----
  {
    const B = new GeoBatch(mDumpster);
    B.add(boxG(2.1, 1.15, 1.25, 1.4), new THREE.Matrix4().makeTranslation(0, 0.575, 0));
    B.add(boxG(2.16, 0.16, 1.3, 1.4), new THREE.Matrix4().makeTranslation(0, 0.24, 0));
    B.add(boxG(2.16, 0.10, 1.3, 1.4), new THREE.Matrix4().makeTranslation(0, 0.92, 0));
    B.add(boxG(2.06, 0.10, 1.24, 1.4), xform({ position: [0, 1.22, -0.05], rotation: [-0.30, 0, 0] }));
    B.add(boxG(2.12, 0.12, 0.12, 1.4), new THREE.Matrix4().makeTranslation(0, 0.04, 0.52));
    B.add(boxG(2.12, 0.12, 0.12, 1.4), new THREE.Matrix4().makeTranslation(0, 0.04, -0.52));
    for (const sx of [-0.72, 0, 0.72]) B.add(boxG(0.09, 1.0, 0.05, 1.4), new THREE.Matrix4().makeTranslation(sx, 0.60, 0.635));
    const dumpSpecs = [[10.6, 8.35, 0.0], [-10.9, -8.3, 0.12], [-9.6, 8.5, -0.10]];
    const ms = dumpSpecs.map(([x, z, r]) => new THREE.Matrix4().makeRotationY(r).setPosition(x, CURB_Y, z));
    const im = makeInstanced(B.build(), mDumpster, ms, { name: 'arena_dumpsters' });
    // colliders (slightly larger than the body)
    for (const [x, z] of dumpSpecs) addCollider(x, z, 2.2, 1.5, 1.4, CURB_Y, 'dumpster');
    collectInstancedEdges(outlinePts, im, 35);
  }
  // ---- concrete jersey barriers ----
  {
    const gJ = geo(jerseyBarrierGeometry(3.0));
    // Street-exit closure rows across the four road mouths at the playable boundary (±15 / ±10).
    const exitSpecs = [];
    for (const sz of [-1, 1]) for (const x of [-3.05, 0, 3.05]) exitSpecs.push([x, sz * 9.82, Math.PI / 2]);
    for (const sx of [-1, 1]) for (const z of [-2.7, 0, 2.7]) exitSpecs.push([sx * 14.86, z, 0]);
    const barSpecs = [
      [-8.4, 5.6, 0.10], [8.5, -5.4, -0.08], [-1.5, -6.7, 1.50], [1.9, 6.8, 1.62],
      [-11.6, 1.2, 1.48], [11.7, -1.0, 1.52],
      ...exitSpecs,
    ];
    const ms = barSpecs.map(([x, z, r]) => new THREE.Matrix4().makeRotationY(r).setPosition(x, 0, z));
    const im = makeInstanced(gJ, mConcreteProp, ms, { name: 'arena_barriers' });
    for (const [x, z, r] of barSpecs) {
      // Barrier length runs along local Z; rotY maps it to (sin r, 0, cos r).
      const alongX = Math.abs(Math.sin(r)) > 0.5;
      addCollider(x, z, alongX ? 3.2 : 1.0, 0.9, alongX ? 1.0 : 3.2, 0, 'barrier');
    }
    collectInstancedEdges(outlinePts, im, 35);
  }
  // ---- utility / electrical cabinets ----
  {
    const B = new GeoBatch(mCabinet);
    B.add(boxG(0.95, 1.2, 0.48, 1.3), new THREE.Matrix4().makeTranslation(0, 0.62, 0));
    B.add(boxG(1.05, 0.08, 0.56, 1.3), new THREE.Matrix4().makeTranslation(0, 1.26, 0));
    B.add(boxG(0.86, 0.05, 0.03, 1.3), new THREE.Matrix4().makeTranslation(0, 0.95, 0.25));
    B.add(boxG(0.86, 0.05, 0.03, 1.3), new THREE.Matrix4().makeTranslation(0, 0.78, 0.25));
    B.add(boxG(0.06, 0.18, 0.03, 1.3), new THREE.Matrix4().makeTranslation(0.34, 0.62, 0.25));
    const specs = [[12.8, 6.1, 0.0], [-12.6, -6.2, 0.06], [6.6, 8.6, Math.PI / 2]];
    const ms = specs.map(([x, z, r]) => new THREE.Matrix4().makeRotationY(r).setPosition(x, CURB_Y, z));
    makeInstanced(B.build(), mCabinet, ms, { name: 'arena_cabinets' });
    for (const [x, z] of specs) addCollider(x, z, 1.05, 1.3, 1.05, CURB_Y, 'cabinet');
  }
  // ---- flat newspaper / debris decal quads (pass-through) ----
  {
    const gQ = geo(new THREE.PlaneGeometry(0.46, 0.34));
    gQ.rotateX(-Math.PI / 2);
    const rndD = rng32(555);
    const ms = [];
    for (let i = 0; i < 18; i++) {
      const sx = rndD() > 0.5 ? 1 : -1, sz = rndD() > 0.5 ? 1 : -1;
      let x, z, y;
      if (i < 10) { x = sx * (4.9 + rndD() * 6.5); z = sz * (4.5 + rndD() * 4.6); y = CURB_Y + 0.006; }
      else { x = (rndD() * 2 - 1) * 13.2; z = (rndD() * 2 - 1) * 8.6; y = 0.006; if (Math.abs(x) < 4.4 || Math.abs(z) < 3.8) { x = sx * (4.9 + rndD() * 4); z = sz * (4.5 + rndD() * 2); } }
      ms.push(new THREE.Matrix4().makeRotationY(rndD() * Math.PI).setPosition(x, y, z));
    }
    makeInstanced(gQ, mDebris, ms, { name: 'arena_debris', passThrough: true });
  }

  // ===========================================================================
  // 5. CHAIN-LINK PERIMETER FENCES (instanced pipe frame + alpha-tested mesh fabric, pass-through)
  // ===========================================================================
  {
    const segW = 2.45, segH = 1.95, fenceY = CURB_Y, postH = 2.2;
    const runs = [];
    // Along the outer sidewalk edges (x = +-14.75 for z in +-4.6..9.7; z = +-9.75 for x in +-4.9..14.75)
    for (const sx of [-1, 1]) {
      for (const zc of [-7.15, -4.7, 4.7, 7.15]) {
        if (Math.abs(zc) - segW / 2 < 4.1) continue;
      }
      for (let z = 4.75; z < 9.6; z += segW) {
        runs.push({ cx: sx * 14.72, cz: z + segW / 2, axis: 'z', sx, len: segW });
        runs.push({ cx: sx * 14.72, cz: -(z + segW / 2), axis: 'z', sx, len: segW });
      }
    }
    for (const sz of [-1, 1]) {
      for (let x = 5.0; x < 14.0; x += segW) {
        runs.push({ cx: x + segW / 2, cz: sz * 9.72, axis: 'x', len: segW });
        runs.push({ cx: -(x + segW / 2), cz: sz * 9.72, axis: 'x', len: segW });
      }
    }
    const planeM = [], postM = [], railM = [];
    const postG = geo(new THREE.CylinderGeometry(0.045, 0.045, postH, 8));
    const railG = geo(new THREE.BoxGeometry(segW + 0.02, 0.055, 0.055));
    const fabricG = geo(new THREE.PlaneGeometry(segW, segH));
    const seenPosts = new Set();
    for (const r of runs) {
      const q = r.axis === 'x' ? new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)) : new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
      planeM.push(new THREE.Matrix4().compose(new THREE.Vector3(r.cx, fenceY + 0.12 + segH / 2, r.cz), q, new THREE.Vector3(1, 1, 1)));
      const railQ = r.axis === 'x' ? new THREE.Quaternion() : new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
      railM.push(new THREE.Matrix4().compose(new THREE.Vector3(r.cx, fenceY + postH - 0.06, r.cz), railQ, new THREE.Vector3(1, 1, 1)));
      railM.push(new THREE.Matrix4().compose(new THREE.Vector3(r.cx, fenceY + 0.10, r.cz), railQ, new THREE.Vector3(1, 1, 1)));
      // posts at both segment ends (deduped)
      const half = segW / 2;
      for (const s of [-1, 1]) {
        const px = r.axis === 'x' ? r.cx + s * half : r.cx;
        const pz = r.axis === 'z' ? r.cz + s * half : r.cz;
        const key = `${px.toFixed(2)}|${pz.toFixed(2)}`;
        if (seenPosts.has(key)) continue;
        seenPosts.add(key);
        postM.push(new THREE.Matrix4().makeTranslation(px, fenceY + postH / 2, pz));
      }
    }
    makeInstanced(postG, mLampSteel, postM, { name: 'arena_fence_posts' });
    makeInstanced(railG, mLampSteel, railM, { name: 'arena_fence_rails' });
    const fabric = makeInstanced(fabricG, mFence, planeM, { name: 'arena_fence_fabric', passThrough: true });
    fabric.castShadow = false;
    void texFence;
  }

  // ===========================================================================
  // 6. STREETLAMPS (instanced swan-neck posts) + FAKE-VOLUMETRIC AMBER LIGHTING
  // ===========================================================================
  const lampposts = [
    { x: -5.9, z: -5.5, arm: [1, 1] }, { x: 5.9, z: -5.5, arm: [-1, 1] },
    { x: -5.9, z: 5.5, arm: [1, -1] }, { x: 5.9, z: 5.5, arm: [-1, -1] },
    { x: -13.0, z: 8.6, arm: [0.92, -0.38] }, { x: 13.0, z: -8.6, arm: [-0.92, 0.38] },
  ];
  {
    // lamp post prototype: stepped lathe base + curved TubeGeometry pole/arm + fixture head
    const B = new GeoBatch(mLampSteel);
    B.add(latheG([[0.24, 0.0], [0.24, 0.10], [0.16, 0.16], [0.15, 0.85], [0.10, 0.95], [0.085, 1.1]], 14), IDENT);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0, 0), new THREE.Vector3(0, 3.4, 0), new THREE.Vector3(0, 6.6, 0),
      new THREE.Vector3(0.32, 7.5, 0), new THREE.Vector3(1.05, 7.86, 0), new THREE.Vector3(1.92, 7.72, 0),
    ], false, 'catmullrom', 0.4);
    B.add(new THREE.TubeGeometry(curve, 26, 0.072, 8, false), IDENT);
    B.add(boxG(0.62, 0.13, 0.30, 1.2), new THREE.Matrix4().makeTranslation(1.98, 7.70, 0));
    B.add(boxG(0.2, 0.09, 0.2, 1.2), new THREE.Matrix4().makeTranslation(1.98, 7.62, 0));
    const postG2 = geo(B.build());
    const postM = [], lensM = [], poolM = [], coneM = [];
    const headLocal = new THREE.Vector3(1.98, 7.56, 0);
    for (const l of lampposts) {
      const yaw = Math.atan2(l.arm[0], l.arm[1]); // local +Z -> arm dir; post curve bends toward +X, so rotate +X to arm dir
      const ry = Math.atan2(-l.arm[1], l.arm[0]);  // +X maps to (cos ry, 0, -sin ry)
      const m4 = new THREE.Matrix4().compose(new THREE.Vector3(l.x, CURB_Y, l.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1));
      void yaw;
      postM.push(m4);
      const head = headLocal.clone().applyMatrix4(m4);
      lensM.push(new THREE.Matrix4().makeTranslation(head.x, head.y, head.z));
      const gy = sampleStepHeight(stepSurfaces, head.x, head.z) + 0.016;
      poolM.push(new THREE.Matrix4().compose(new THREE.Vector3(head.x, gy, head.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)));
      // cone: apex at the lens, flaring down to the ground
      const coneH = Math.max(1.2, head.y - gy - 0.05);
      coneM.push(new THREE.Matrix4().compose(new THREE.Vector3(head.x, gy + coneH / 2, head.z), new THREE.Quaternion(), new THREE.Vector3(1, coneH / 7.5, 1)));
    }
    makeInstanced(postG2, mLampSteel, postM, { name: 'arena_lamp_posts' });
    const lensG = geo(new THREE.BoxGeometry(0.46, 0.075, 0.22));
    makeInstanced(lensG, mLampLens, lensM, { name: 'arena_lamp_lenses' });
    // soft warm halo billboard at each lamp head (reference street-glow bloom)
    const haloG = geo(new THREE.PlaneGeometry(1, 1));
    haloG.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.8);
    const halos = makeInstanced(haloG, mLampHalo, lensM.map((m) => new THREE.Matrix4().makeTranslation(m.elements[12], m.elements[13] + 0.05, m.elements[14])), { name: 'arena_lamp_halos', passThrough: true });
    halos.frustumCulled = false;
    const poolG = geo(new THREE.PlaneGeometry(7.0, 7.0));
    makeInstanced(poolG, mPool, poolM, { name: 'arena_lamp_pools', passThrough: true });
    // ConeGeometry apex points +Y: apex meets the lens (top), open base meets the ground.
    const coneG = geo(new THREE.ConeGeometry(2.45, 7.5, 22, 1, true));
    const cones = makeInstanced(coneG, mCone, coneM, { name: 'arena_lamp_cones', passThrough: true });
    cones.castShadow = false;
  }

  // ===========================================================================
  // 7. AIRCRAFT WARNING BEACONS (instanced emissive spheres, zero extra lights)
  // ===========================================================================
  {
    const gB = geo(new THREE.SphereGeometry(0.15, 10, 8));
    makeInstanced(gB, mBeacon, beaconM.map((b) => b.m), { name: 'arena_beacons' });
  }

  // ===========================================================================
  // 8. REAL-TIME LIGHT BUDGET: 1 cool midnight directional key + 1 restrained hemisphere fill
  // ===========================================================================
  const moon = new THREE.DirectionalLight(0xa8bde8, 0.55);
  moon.position.set(18, 34, -16);
  moon.target.position.set(0, 0, 0);
  group.add(moon); group.add(moon.target);
  const hemi = new THREE.HemisphereLight(0x3d5480, 0x0a0c12, 0.30);
  group.add(hemi);

  // Lighting-preset tuning for the fake street lighting (IBL uniforms are updated globally by materials.js)
  const PRESET_TUNE = {
    studio: { moon: 0.40, hemi: 0.42, pool: 0.42, cone: 0.055, halo: 0.42, lens: 0.92, beacon: 0.85, sky: [0.92, 0.94, 1.0] },
    noon: { moon: 0.28, hemi: 0.58, pool: 0.14, cone: 0.018, halo: 0.12, lens: 0.55, beacon: 0.55, sky: [1.25, 1.30, 1.38] },
    dusk: { moon: 0.48, hemi: 0.30, pool: 0.55, cone: 0.070, halo: 0.60, lens: 1.00, beacon: 0.95, sky: [1.06, 0.76, 0.66] },
    night: { moon: 0.55, hemi: 0.30, pool: 0.62, cone: 0.075, halo: 0.72, lens: 1.00, beacon: 1.00, sky: [1.0, 1.0, 1.0] },
  };
  let currentPreset = 'night';
  function setLightingPreset(name) {
    const t = PRESET_TUNE[name] || PRESET_TUNE.night;
    currentPreset = name;
    moon.intensity = t.moon;
    hemi.intensity = t.hemi;
    mPool.opacity = t.pool;
    mCone.uniforms.uOpacity.value = t.cone;
    mLampHalo.uniforms.uOpacity.value = t.halo;
    mSky.color.setRGB(t.sky[0], t.sky[1], t.sky[2]);
    mLampLens.color.setRGB(1.0 * t.lens, 0.75 * t.lens, 0.42 * t.lens);
    mBeacon.userData.gain = t.beacon;
  }
  setLightingPreset(currentPreset);

  // ===========================================================================
  // 9. UPDATE + DISPOSE
  // ===========================================================================
  let time = 0;
  function update(dt) {
    time += Math.min(dt || 0, 0.05);
    // dim aviation beacons blink slowly (material colour only: zero per-instance cost)
    const g = mBeacon.userData.gain ?? 1;
    const blink = 0.42 + 0.38 * Math.pow(0.5 + 0.5 * Math.sin(time * 2.2), 3);
    mBeacon.color.setRGB(1.0 * blink * g, 0.16 * blink * g, 0.11 * blink * g);
  }

  function dispose() {
    const seenMats = new Set();
    // Traverse BEFORE detaching children so every geometry / material in the subtree is released.
    group.traverse((o) => {
      if (o.geometry && !seenGeos.has(o.geometry)) { seenGeos.add(o.geometry); o.geometry.dispose(); }
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const mm of mats) {
        if (seenMats.has(mm)) continue;
        seenMats.add(mm);
        unregisterMaterial(mm);
        mm.dispose();
      }
    });
    for (const g of ownedGeometries) { if (!seenGeos.has(g)) { seenGeos.add(g); try { g.dispose(); } catch (e) { /* ignore */ } } }
    for (const mm of ownedMaterials) { if (!seenMats.has(mm)) { seenMats.add(mm); unregisterMaterial(mm); mm.dispose(); } }
    for (const t of ownedTextures) { try { t.dispose(); } catch (e) { /* ignore */ } }
    group.clear();
    if (group.parent) group.parent.remove(group);
    ownedGeometries.length = 0; ownedMaterials.length = 0; ownedTextures.length = 0;
    solidColliders.length = 0; passThroughMeshes.length = 0; stepSurfaces.length = 0;
  }

  // Add to the shared world scene when the caller passes it.
  if (scene) scene.add(group);

  return {
    group,
    solidColliders,
    passThroughMeshes,
    stepSurfaces,
    bounds,
    sampleHeight: (x, z) => sampleStepHeight(stepSurfaces, x, z),
    lights: { moon, hemi, count: 2 },
    setLightingPreset,
    update,
    dispose,
  };

  // ---- outline helper for instanced props (collects prototype edges at each instance transform) ----
  function collectInstancedEdges(list, inst, thresholdDeg) {
    // build edges from the shared geometry prototype once, then transform per instance
    const eg = new THREE.EdgesGeometry(inst.geometry, thresholdDeg);
    const base = eg.attributes.position.array;
    const m = new THREE.Matrix4();
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, m);
      for (let k = 0; k < base.length; k += 3) {
        _e1.set(base[k], base[k + 1], base[k + 2]).applyMatrix4(m);
        list.push(_e1.x, _e1.y, _e1.z);
      }
    }
    eg.dispose();
  }
}
