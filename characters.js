/* ==========================================================================
   DOOM'S CAMPAIGN — stylized procedural Dark Comic Noir roster
   Every hero is drawn by the artUtils cel-shading pipeline (cached glow
   stamps, halftone, ink hatch, rim lights, specular pills, tapered limbs and
   flowing ribbons). No image assets, no per-frame shadowBlur.
   ========================================================================== */

import { INK, TAU, rgba, glow, mandala, starBurst, clamp } from './artUtils.js';
import { animState } from './heroKit.js';
import { HERO_ART_A } from './heroArtA.js';
import { HERO_ART_B } from './heroArtB.js';
import { HERO_ART_C } from './heroArtC.js';
import { HERO_ART_D } from './heroArtD.js';

const FONT_HUD = '"Archivo Black", "Arial Black", Arial, sans-serif';

/** Unified combat-actor scale. Every sprite AND its gameplay metrics use 0.83. */
export const CHARACTER_SCALE = 0.83;

/** Visual/local scale for a hero: world scale times the shared actor factor. */
const actorScale = (ch) => ch.s * CHARACTER_SCALE;

/* --------------------------------------------------------------------------
   Roster specs + layout (6 Phase 1 heroes + 4 Chapter 2 heroes)
   -------------------------------------------------------------------------- */

export const ROSTER_SPECS = [
  { id: 'doom',     name: 'DR. DOOM',      height: 224, shadowW: 64, accent: '#00e676', phase: 0.20 },
  { id: 'spider',   name: 'SPIDER-MAN',    height: 168, shadowW: 60, accent: '#ff1744', phase: 1.35 },
  { id: 'strange',  name: 'DR. STRANGE',   height: 212, shadowW: 52, accent: '#ffd600', phase: 2.40 },
  { id: 'thor',     name: 'THOR',          height: 220, shadowW: 72, accent: '#00e5ff', phase: 3.10 },
  { id: 'wanda',    name: 'SCARLET WITCH', height: 188, shadowW: 62, accent: '#ff2d6f', phase: 4.05 },
  { id: 'reed',     name: 'REED RICHARDS', height: 198, shadowW: 44, accent: '#e8f0ff', phase: 5.20 },
  { id: 'mordo',    name: 'BARON MORDO',   height: 205, shadowW: 54, accent: '#8ff0c4', phase: 0.85 },
  { id: 'wong',     name: 'WONG',          height: 205, shadowW: 66, accent: '#ffd600', phase: 1.90 },
  { id: 'cap',      name: 'CAPTAIN AMERICA', height: 198, shadowW: 58, accent: '#6fd8ff', phase: 2.95 },
  { id: 'ironman',  name: 'IRON MAN',      height: 204, shadowW: 58, accent: '#ffb347', phase: 3.80 },
];

export function createRoster() {
  return ROSTER_SPECS.map((spec) => ({
    ...spec,
    x: 0, y: 0, homeX: 0, homeY: 0, s: 1,
    facing: 1, vx: 0, vy: 0, walkPhase: 0, moving: 0,
    cape: null,
  }));
}

/** Create a single hero object for gameplay (player or enemy). */
export function createHero(id, x, y, s, phase = 0) {
  const spec = ROSTER_SPECS.find((r) => r.id === id) || ROSTER_SPECS[0];
  return {
    ...spec,
    x, y, homeX: x, homeY: y, s,
    facing: 1, vx: 0, vy: 0, walkPhase: 0, moving: 0, phase, cape: null, siphonOn: false,
    recoilT: 0, castT: 0, telegraphT: 0, telegraphColor: null, hurtT: 0,
    aimX: null, aimY: null, aimAngle: null, phase2: false, isBoss: false, trophies: null,
  };
}

/**
 * Place the roster in a showcase formation (legacy helper for the hub art).
 * Desktop: Doom centre; portrait: compact grid.
 */
export function layoutRoster(chars, w, h) {
  const aspect = w / h;
  let s;
  let pos;
  if (aspect < 0.85) {
    const topPad = Math.max(86, h * 0.125);
    const bottomHud = clamp(h * 0.10, 70, 110);
    s = clamp(Math.min(w / 560, (h - bottomHud - topPad - 160) / 658, 0.92), 0.38, 0.92);
    const g1 = topPad + 218 * s;
    const g3 = h - bottomHud - 48;
    const g2 = (g1 + g3) / 2;
    pos = {
      thor: [0.25, g1 / h], strange: [0.75, g1 / h],
      spider: [0.25, g2 / h], wanda: [0.75, g2 / h],
      doom: [0.29, g3 / h], reed: [0.71, g3 / h],
    };
  } else {
    s = clamp(Math.min(w / 1280, h / 800), 0.5, 1.18);
    pos = {
      spider: [0.24, 0.455], strange: [0.76, 0.455],
      thor: [0.105, 0.665], wanda: [0.895, 0.665],
      doom: [0.5, 0.555], reed: [0.5, 0.875],
      mordo: [0.29, 0.82], wong: [0.71, 0.82], cap: [0.16, 0.85], ironman: [0.84, 0.85],
    };
  }
  for (const c of chars) {
    const p = pos[c.id] || [0.5, 0.5];
    c.s = s;
    c.x = c.homeX = w * p[0];
    c.y = c.homeY = h * p[1];
    c.vx = 0;
    c.vy = 0;
    c.moving = 0;
    c.walkPhase = 0;
    if (c.id === 'doom') {
      c.facing = 1;
      resetDoomCape(c);
    }
  }
  return { scale: s };
}

/* --------------------------------------------------------------------------
   Doom's cloak node physics (also captured by dash afterimages)
   -------------------------------------------------------------------------- */

const CAPE_NODES = 8;
const CAPE_SEGMENT = 16; // local units

export function resetDoomCape(ch) {
  const as = actorScale(ch);
  const ax = ch.x - ch.facing * 10 * as;
  const ay = ch.y - 150 * as;
  const nodes = [];
  for (let i = 0; i < CAPE_NODES; i++) {
    nodes.push({ x: ax - i * 3 * as, y: ay + i * CAPE_SEGMENT * as * 0.9 });
  }
  ch.cape = { nodes, len: CAPE_SEGMENT * CAPE_NODES };
}

export function updateDoomCape(ch, dt, t) {
  if (!ch.cape || !ch.cape.nodes || ch.cape.nodes.length !== CAPE_NODES) resetDoomCape(ch);
  const as = actorScale(ch);
  const nodes = ch.cape.nodes;
  const seg = CAPE_SEGMENT * as;
  const ax = ch.x - ch.facing * 10 * as;
  const ay = ch.y - 150 * as;
  nodes[0].x = ax;
  nodes[0].y = ay;
  const flare = ch.dashT > 0 ? 1.5 : (ch.siphonOn ? 1.2 : 1);
  for (let i = 1; i < CAPE_NODES; i++) {
    const prev = nodes[i - 1];
    const p = nodes[i];
    const u = i / (CAPE_NODES - 1);
    const wave = Math.sin(t * 3.2 - u * 3.4 + ch.phase) * 9 * as * u * flare;
    // Target hangs back opposite velocity, with a gravity bias downward.
    let dx = -ch.facing * (0.35 + u * 0.25) + wave * 0.09;
    let dy = 0.95 - u * 0.2;
    vDrag(ch, u, dx, dy);
    const dl = Math.hypot(dx, dy) || 1;
    const tx = prev.x + (dx / dl) * seg + wave;
    const ty = prev.y + (dy / dl) * seg;
    const k = 1 - Math.exp(-dt * (10 + i * 2.2));
    p.x += (tx - p.x) * k;
    p.y += (ty - p.y) * k;
    // Hard distance constraint keeps the ribbon connected.
    const ex = p.x - prev.x;
    const ey = p.y - prev.y;
    const el = Math.hypot(ex, ey) || 1;
    p.x = prev.x + (ex / el) * seg;
    p.y = prev.y + (ey / el) * seg;
  }
}

function vDrag(ch, u, dx, dy) {
  dx -= (ch.vx || 0) * 0.0007 * (0.4 + u);
  dy -= (ch.vy || 0) * 0.0005 * (0.4 + u);
  return { dx, dy };
}

/* --------------------------------------------------------------------------
   Public character draw
   -------------------------------------------------------------------------- */

const DRAWERS = { ...HERO_ART_A, ...HERO_ART_B, ...HERO_ART_C, ...HERO_ART_D };

export function drawCharacter(ctx, ch, t, dt) {
  const draw = DRAWERS[ch.id] || DRAWERS[ch.heroId] || DRAWERS[ch.type];
  if (!draw) return;
  const ds = actorScale(ch);
  const a = animState(ch, t);
  const breathe = a.breathe;

  ctx.save();
  ctx.translate(ch.x, ch.y);
  ctx.scale(ds * (ch.facing >= 0 ? 1 : -1), ds);
  // Squash & stretch: breathing at rest, elongated stretch on Dash.
  ctx.scale(1 - breathe * 0.008 * (1 - a.m) + a.dashK * 0.055, 1 + breathe * 0.012 * (1 - a.m) - a.dashK * 0.04);
  // Forward battle lean + micro recoil tilt on damage.
  ctx.rotate(a.lean + a.hurtK * 0.05);
  draw(ctx, a, dt);

  // Hit micro-recoil shake.
  if (a.hurtK > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22 * a.hurtK;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-4, -100, 40, 96, 0.06, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Wind-up telegraph pose glint.
  const tele = clamp(ch.telegraphT || 0, 0, 1);
  if (tele > 0.02) {
    const col = ch.telegraphColor || '#ffd600';
    const pulse = 0.65 + 0.35 * Math.sin(t * 24);
    glow(ctx, 0, -150, 92, col, 0.4 * tele * pulse);
    ctx.save();
    ctx.globalAlpha = tele;
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -t * 30;
    ctx.beginPath();
    ctx.ellipse(0, -150, 44, 58, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // Phase 2 boss aura evolution: fractured flickering outline + rising embers.
  if (ch.phase2 && ch.isBoss) {
    const col = ch.type === 'ironman' ? '#ff5a3c' : (ch.type === 'wong' ? '#ffd600' : '#ff1744');
    const flick = 0.55 + 0.45 * Math.sin(t * 9 + (ch.phase || 0));
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.35 * flick;
    ctx.strokeStyle = col;
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';
    ctx.setLineDash([16, 10, 5, 12]);
    ctx.lineDashOffset = -t * 34;
    ctx.strokeRect(-46, -208, 92, 208);
    ctx.setLineDash([]);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-46, -208, 92, 208);
    ctx.restore();
    glow(ctx, 0, -150, 140, col, 0.2 + 0.12 * flick);
    for (let i = 0; i < 5; i++) {
      const u = ((t * 0.55 + i * 0.21) % 1);
      const ex = Math.sin(t * 2 + i * 2.1) * 44;
      const ey = -30 - u * 190;
      glow(ctx, ex, ey, 12 + 6 * (1 - u), i % 2 ? col : '#ffd600', 0.65 * (1 - u));
    }
  }
  ctx.restore();
}

/** Sleek comic nameplate — reserved for named Stage Bosses only. */
export function drawCharacterLabel(ctx, ch, t) {
  const vs = actorScale(ch);
  const compact = vs < 0.56;
  const fontSize = compact ? 9.5 : 11;
  const font = `900 ${fontSize}px ${FONT_HUD}`;

  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const tw = ctx.measureText(ch.name).width;
  const padL = 14;
  const padR = 10;
  const h = compact ? 19 : 22;
  const w = tw + padL + padR;
  const bob = Math.sin(t * 1.7 + ch.phase) * 1.6;
  const y = ch.y + 15 + 9 * vs + bob;

  ctx.translate(ch.x, y);
  ctx.transform(1, 0, -0.105, 1, 0, 0);

  ctx.fillStyle = rgba(INK, 0.95);
  ctx.fillRect(-w / 2 + 3.5, 3.5, w, h);
  ctx.fillStyle = rgba('#11141c', 0.93);
  ctx.fillRect(-w / 2, 0, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(-w / 2, 0, w, h);

  ctx.fillStyle = ch.phase2 ? '#ff4d6d' : ch.accent;
  ctx.fillRect(-w / 2 + 3, 3.5, 4, h - 7);
  ctx.fillStyle = rgba('#ffffff', 0.07);
  ctx.fillRect(-w / 2 + 9.5, 2.2, w - 13, 1.5);

  ctx.fillStyle = '#eef2f7';
  ctx.fillText(ch.name, 2, h / 2 + 0.5);
  ctx.restore();
}

/** Rotating gold geometric mandala (shared with projectile + beam VFX). */
export function drawMandala(ctx, cx, cy, t, dir, size) {
  mandala(ctx, cx, cy, t, dir, size, '#ffd600');
}

export { starBurst };
