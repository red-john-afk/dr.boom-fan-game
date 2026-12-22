/* ==========================================================================
   DOOM'S CAMPAIGN — unlockable combat allies + Latverian Duo synergy
   Doombot MK-I (Tech) and Coven Witch (Mystic) orbit Doom and fight on
   their own. Owning both deploys the LATVERIAN DUO synergy.
   ========================================================================== */

import { CHARACTER_SCALE } from './characters.js';
import {
  INK as ART_INK, glow, inkFill, seam, shade, halftone, hatch, spec, ribbon, ribbonChain,
  limb, joint, starBurst, clamp as artClamp,
} from './artUtils.js';

const TAU = Math.PI * 2;
const INK = '#090a0f';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

export const SYNERGY = {
  id: 'latverian-duo',
  name: 'LATVERIAN DUO',
  fireRate: 1.15,
  siphonRange: 1.10,
  desc: 'Tech + Mystic deployed together: +15% ally fire rate and +10% Siphon range.',
};

export const ALLY_DEFS = {
  doombot: {
    id: 'doombot',
    name: 'DOOMBOT MK-I',
    tag: 'TECH // COMPANION',
    accent: '#00e5ff',
    unlockCost: 120,
    rankCosts: [90, 160],
    blurb: 'Autonomous silver-emerald mini Doombot. Orbits Doom and auto-fires emerald bolts at nearby heroes.',
    ranks: [
      { hp: 60, dmg: 8, rate: 0.95 },
      { hp: 90, dmg: 12, rate: 0.86 },
      { hp: 130, dmg: 17, rate: 0.76 },
    ],
  },
  witch: {
    id: 'witch',
    name: 'COVEN WITCH',
    tag: 'MYSTIC // COMPANION',
    accent: '#b388ff',
    unlockCost: 220,
    rankCosts: [140, 240],
    blurb: 'Latverian mystic hovering opposite Doom. Fires curving emerald-violet hex bolts that slow and mark heroes, making them easier to Siphon.',
    ranks: [
      { hp: 45, dmg: 6, rate: 1.5 },
      { hp: 65, dmg: 9, rate: 1.36 },
      { hp: 95, dmg: 13, rate: 1.22 },
    ],
  },
};

export const ALLY_ORDER = ['doombot', 'witch'];

/** Build the live ally objects for a run from the profile loadout. */
export function createAllies(loadout, scale, player) {
  const list = [];
  const active = (loadout && loadout.activeAllies) || [];
  const ranks = (loadout && loadout.allyRanks) || {};
  // Companions use the same 0.83x actor scale as Doom and the hero roster.
  const as = scale * CHARACTER_SCALE;
  for (const id of ALLY_ORDER) {
    if (!active.includes(id)) continue;
    const def = ALLY_DEFS[id];
    if (!def) continue;
    const rank = clamp(Math.round(ranks[id] || 1), 1, 3);
    const st = def.ranks[rank - 1];
    list.push({
      id, def, rank,
      name: def.name,
      accent: def.accent,
      maxHp: st.hp,
      hp: st.hp,
      dmg: st.dmg,
      interval: st.rate,
      s: as,
      x: player.x + (id === 'doombot' ? -110 : 110) * as,
      y: player.y - 20 * as,
      vx: 0, vy: 0,
      facing: 1,
      moving: 0,
      walkPhase: 0,
      bob: rand(0, TAU),
      phase: rand(0, TAU),
      fireT: rand(0.35, 0.8),
      lanceT: rand(0.2, 0.5),
      recoilT: 0,
    });
  }
  return list;
}

export function hasSynergy(allies) {
  if (!allies || allies.length < 2) return false;
  let bot = false;
  let witch = false;
  for (const a of allies) {
    if (a.id === 'doombot') bot = true;
    if (a.id === 'witch') witch = true;
  }
  return bot && witch;
}

/** Per-frame ally AI. Reads game state, adds projectiles to the game. */
export function updateAllies(dt, game) {
  const list = game.allies;
  if (!list || !list.length) return;
  const P = game.player;
  const s = game.scale;
  const as = s * CHARACTER_SCALE;
  const syn = hasSynergy(list);
  const over = game.upgradeCounts ? (game.upgradeCounts.overcharge || 0) : 0;
  const rateMult = (syn ? SYNERGY.fireRate : 1) * (1 + 0.30 * over);
  const dmgMult = 1 + 0.25 * over;
  const baseDmg = (game.heroDmg || 1) * dmgMult;

  for (const a of list) {
    a.s = as;
    if (a.recoilT > 0) a.recoilT = Math.max(0, a.recoilT - dt * 7);
    // Each ally holds a side of Doom: Doombot top-left, Witch top-right.
    const side = a.id === 'doombot' ? -1 : 1;
    const sway = Math.sin(game.time * 1.7 + a.phase) * 14 * as;
    const tx = clamp(P.x + side * 112 * as + sway, game.bounds.minX, game.bounds.maxX);
    const ty = clamp(P.y - 26 * as + Math.cos(game.time * 2.1 + a.phase) * 16 * as, game.bounds.minY, game.bounds.maxY);
    const ox = a.x;
    const oy = a.y;
    const k = 1 - Math.exp(-dt * 9);
    a.x += (tx - a.x) * k;
    a.y += (ty - a.y) * k;
    a.vx = (a.x - ox) / Math.max(dt, 0.0001);
    a.vy = (a.y - oy) / Math.max(dt, 0.0001);
    if (Math.abs(a.vx) > 20 * s) a.facing = a.vx >= 0 ? 1 : -1;
    a.moving = Math.min(1, Math.hypot(a.vx, a.vy) / (120 * s));

    // Witch hex bolts curve toward the nearest hero in flight.
    if (a.id === 'witch') {
      for (const p of game.projectiles) {
        if (p.dead || p.kind !== 'hexBolt') continue;
        const target = game.nearestEnemy(p.x, p.y);
        if (!target) continue;
        const want = Math.atan2((target.y - target.data.bodyOffset * (target.s || s) * CHARACTER_SCALE) - p.y, target.x - p.x);
        let cur = Math.atan2(p.vy, p.vx);
        let diff = want - cur;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        cur += clamp(diff, -2.6 * dt, 2.6 * dt);
        const sp = Math.hypot(p.vx, p.vy);
        p.vx = Math.cos(cur) * sp;
        p.vy = Math.sin(cur) * sp;
      }
    }

    a.fireT -= dt;
    if (a.fireT > 0) continue;
    if (game.state !== 'playing') continue;

    // Pick the nearest live hero that is inside firing range.
    let target = null;
    let bestD = Infinity;
    const maxRange = (a.id === 'doombot' ? 450 : 470) * s;
    for (const e of game.enemies) {
      if (e.dead || e.spawnT > 0.2) continue;
      const d = Math.hypot(e.x - a.x, e.y - a.y);
      if (d < bestD && d <= maxRange) { bestD = d; target = e; }
    }
    if (!target) { a.fireT = 0.12; continue; }

    a.fireT = (a.interval / rateMult) * rand(0.9, 1.15);
    a.recoilT = 1;
    const mx = a.x + a.facing * 15 * as;
    const my = a.y - (a.id === 'doombot' ? 46 : 58) * as;
    const ty2 = target.y - target.data.bodyOffset * (target.s || s) * CHARACTER_SCALE * 0.9;
    const aim = Math.atan2(ty2 - my, target.x - mx);
    const speed = (a.id === 'doombot' ? 700 : 430) * game.speedScale;
    const jitter = (Math.random() - 0.5) * (a.id === 'witch' ? 0.34 : 0.05);
    a.facing = target.x >= a.x ? 1 : -1;

    if (a.id === 'doombot') {
      game.projectiles.push({
        id: game.nextId++, owner: 'player', kind: 'allyBolt', ally: 'doombot',
        x: mx, y: my, vx: Math.cos(aim + jitter) * speed, vy: Math.sin(aim + jitter) * speed,
        radius: 5 * s, damage: a.dmg * baseDmg, pierceLeft: 0, hitIds: new Set(),
        life: 1.25, color: '#8ef0ff', age: 0, tier: 1,
      });
      game.vfx.spawnSparks(mx, my, {
        color: '#b9f6ff', count: 3, speed: 150, dir: aim, spread: 0.7,
        life: [0.08, 0.2], size: [1.3, 2.1], gravity: 40,
      });
    } else {
      const a0 = aim + (Math.random() < 0.5 ? 1 : -1) * 0.75;
      game.projectiles.push({
        id: game.nextId++, owner: 'player', kind: 'hexBolt', ally: 'witch',
        x: mx, y: my, vx: Math.cos(a0) * speed, vy: Math.sin(a0) * speed,
        radius: 7 * s, damage: a.dmg * baseDmg, pierceLeft: 0, hitIds: new Set(),
        life: 2.6, color: '#b388ff', age: 0, tier: 1, slow: 2.4, mark: 4.6,
      });
      game.vfx.spawnSparks(mx, my, {
        color: '#d1b3ff', count: 4, speed: 150, dir: a0, spread: 0.9,
        life: [0.1, 0.24], size: [1.4, 2.4], gravity: 0,
      });
    }
  }

  // Synergy: a pulsing emerald-violet link bridges the allies.
  if (syn) {
    const a = list[0];
    const b = list[1];
    game.synergyLinkT = (game.synergyLinkT || 0) - dt;
    if (game.synergyLinkT <= 0) {
      game.synergyLinkT = 0.3;
      const mx = (a.x + b.x) * 0.5 + rand(-20, 20) * as;
      const my = (a.y + b.y) * 0.5 - 46 * as + rand(-14, 14) * as;
      const sparkCol = Math.random() < 0.5 ? '#00e676' : '#b388ff';
      game.vfx.spawnSparks(mx, my, { color: sparkCol, count: 1, speed: 90, life: [0.25, 0.5], size: [1.6, 2.6], gravity: -20 });
    }
  }
}

/* --------------------------------------------------------------------------
   Ally vector art — Dark Comic Noir cel shading on top of artUtils
   -------------------------------------------------------------------------- */

function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function drawAllyShadow(ctx, a, s, t) {
  const rx = (a.id === 'doombot' ? 24 : 28) * s;
  const ry = rx * 0.36;
  ctx.save();
  ctx.translate(a.x, a.y + 2 * s);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
  g.addColorStop(0, 'rgba(2,3,6,0.62)');
  g.addColorStop(0.6, 'rgba(3,4,8,0.32)');
  g.addColorStop(1, 'rgba(3,4,8,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawDoombot(ctx, a, t) {
  const s = a.s;
  const bob = Math.sin(t * 3.1 + a.bob) * 4;
  const cy = -44 + bob;
  const rec = clamp(a.recoilT || 0, 0, 1);
  const lean = clamp((a.vx || 0) / 300, -0.4, 0.4) * 0.12;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.scale(s * a.facing, s);
  ctx.rotate(lean);

  // Pre-baked glow stamps: thruster bloom under the chassis.
  glow(ctx, 0, cy + 18, 30, '#00e676', 0.5 + 0.12 * Math.sin(t * 9 + a.bob));

  // Rear stabiliser fin with ink hatch.
  const fin = (c) => { c.moveTo(-15, cy - 4); c.lineTo(-27, cy - 15); c.lineTo(-22, cy + 6); c.closePath(); };
  inkFill(ctx, fin, '#7d8aa0', { lw: 2.8 });
  hatch(ctx, fin, { x: -27, y: cy - 15, w: 13, h: 21 }, { alpha: 0.42, gap: 3.6, lw: 0.9 });

  // Silver chassis (cel base + shadow wedge).
  const body = (c) => { c.ellipse(0, cy, 19, 16, 0, 0, TAU); };
  inkFill(ctx, body, '#b7c2d4', { lw: 3.2 });
  shade(ctx, body, (c) => {
    c.beginPath(); c.moveTo(2, cy - 17); c.lineTo(21, cy - 6); c.lineTo(16, cy + 16); c.lineTo(2, cy + 16); c.closePath();
    c.fillStyle = rgba(INK, 0.36); c.fill();
    halftone(c, null, { x: 2, y: cy - 16, w: 18, h: 32 }, { alpha: 0.2, spacing: 4 });
  });
  spec(ctx, -8, cy - 10, 11, 3, -0.45, 0.9);

  // Hooded emerald cowl over the chassis.
  const cowl = (c) => {
    c.moveTo(-18, cy - 4);
    c.quadraticCurveTo(-17, cy - 20, -2, cy - 23);
    c.quadraticCurveTo(12, cy - 22, 17, cy - 8);
    c.quadraticCurveTo(6, cy - 13, -6, cy - 11);
    c.closePath();
  };
  inkFill(ctx, cowl, '#12633f', { lw: 2.6 });
  seam(ctx, (c) => { c.moveTo(-15, cy - 8); c.quadraticCurveTo(-8, cy - 19, 0, cy - 21); }, '#5dd39b', 1.4, 0.6);
  seam(ctx, (c) => { c.moveTo(-15, cy - 5); c.quadraticCurveTo(-6, cy - 10, 12, cy - 10); }, '#d9a521', 1.4, 0.8);

  // Doom mask brow plate + emerald eye slit.
  const face = (c) => { c.moveTo(-10, cy - 12); c.lineTo(13, cy - 11); c.lineTo(14, cy + 1); c.lineTo(8, cy + 8); c.lineTo(-6, cy + 7); c.lineTo(-11, cy); c.closePath(); };
  inkFill(ctx, face, '#c3d0e0', { lw: 2.4 });
  shade(ctx, face, (c) => { c.beginPath(); c.moveTo(3, cy - 12); c.lineTo(15, cy - 8); c.lineTo(10, cy + 8); c.lineTo(3, cy + 8); c.closePath(); c.fillStyle = rgba(INK, 0.28); c.fill(); });
  inkFill(ctx, (c) => { c.rect(-8, cy - 7.4, 20, 5); }, '#121822', { lw: 1.8 });
  for (const ex of [-4, 4.6]) {
    ctx.save();
    ctx.fillStyle = '#b9f6ca';
    ctx.beginPath();
    ctx.moveTo(ex - 3.4, cy - 5.6);
    ctx.lineTo(ex + 3.4, cy - 6);
    ctx.lineTo(ex + 2.8, cy - 3.4);
    ctx.lineTo(ex - 2.8, cy - 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    glow(ctx, ex, cy - 4.6, 11, '#00e676', 0.72);
  }
  // Breather grille.
  for (let i = 0; i < 2; i++) seam(ctx, (c) => { c.moveTo(-4, cy + 2.4 + i * 2.6); c.lineTo(7, cy + 2.4 + i * 2.6); }, '#1a2332', 1.4, 0.85);

  // Riveted shoulder pods.
  for (const side of [-1, 1]) {
    const px = side * 18;
    const pod = (c) => { c.ellipse(px, cy - 2, 7.5, 6, side * 0.3, 0, TAU); };
    inkFill(ctx, pod, '#9fafc4', { lw: 2.4 });
    seam(ctx, (c) => { c.arc(px, cy - 2, 5, side > 0 ? -1.7 : 1.4, side > 0 ? 0.3 : 1.8); }, '#f0f7ff', 1.6, 0.85);
    joint(ctx, px + 1 * side, cy - 1, 1.3, '#e3edf9', { ink: 1 });
  }

  // Tiny forearm blasters (recoil kick) + chest emblem.
  const muzzleX = 21 - rec * 3;
  const muzzleY = cy + 2;
  limb(ctx, 11, cy + 3, muzzleX, muzzleY, 0, 0, 7, 5.5, '#8b9cb3', { ink: 2.2, rimColor: '#eef6ff' });
  glow(ctx, muzzleX, muzzleY, 9 + rec * 12, '#00e676', 0.5 + rec * 0.4);
  if (rec > 0.25) {
    starBurst(ctx, muzzleX + 4, muzzleY, 9 * (0.5 + rec * 0.6), 5, 0.34, t * 9, '#eafff2', INK, 1.5);
  }
  inkFill(ctx, (c) => { c.arc(-1, cy + 12, 3.6, 0, TAU); }, '#00e676', { lw: 1.8 });
  glow(ctx, -1, cy + 12, 10, '#00e676', 0.45);

  // Miniature hovering repulsor ring underneath.
  ctx.save();
  ctx.translate(0, cy + 24);
  ctx.scale(1, 0.4);
  ctx.strokeStyle = rgba(INK, 0.85);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 15 + Math.sin(t * 5 + a.bob) * 2, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,230,118,0.85)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawCovenWitch(ctx, a, t) {
  const s = a.s;
  const bob = Math.sin(t * 2.4 + a.bob) * 6;
  const base = -10 + bob;
  const sway = Math.sin(t * 2.8 + a.phase);
  const rec = clamp(a.recoilT || 0, 0, 1);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.scale(s * a.facing, s);

  // Cached violet-emerald aura (no shadowBlur).
  glow(ctx, 0, base - 42, 56, '#b388ff', 0.34 + 0.1 * Math.sin(t * 3 + a.phase));
  glow(ctx, 0, base - 34, 34, '#00e676', 0.22);

  // Flowing tattered cloak body (outer plum + dark emerald lining).
  const plume = ribbonChain(-8, base - 52, -0.7, 0.85, 62, 5, t * 1.5, a.phase, 0.9, 0.25);
  ribbon(ctx, plume, { width: 22, taper: 0.35, outer: '#3a1c6e', inner: '#101a33', trim: '#00e676', ink: 2.8, tatter: 3, notch: 5 });
  const plume2 = ribbonChain(8, base - 52, 0.25 + sway * 0.1, 0.92, 58, 5, t * 1.7, a.phase + 2.1, 0.9, 0.25);
  ribbon(ctx, plume2, { width: 25, taper: 0.35, outer: '#5b34b8', inner: '#1b1040', trim: '#00e676', ink: 2.8, tatter: 3, notch: 5 });

  // Slender robes with emerald hem trim.
  const body = (c) => {
    c.moveTo(-11, base - 52);
    c.quadraticCurveTo(-22, base - 30, -17 + sway * 1.5, base - 2);
    c.lineTo(3 + sway * 2, base + 4);
    c.quadraticCurveTo(20, base - 24, 12, base - 52);
    c.closePath();
  };
  inkFill(ctx, body, '#4d2a9a', { lw: 3 });
  shade(ctx, body, (c) => {
    c.beginPath(); c.moveTo(1, base - 54); c.lineTo(23, base - 24); c.lineTo(8, base + 6); c.lineTo(0, base + 4); c.closePath();
    c.fillStyle = rgba('#120726', 0.42); c.fill();
    halftone(c, null, { x: 0, y: base - 44, w: 20, h: 46 }, { alpha: 0.22, spacing: 4.2 });
  });
  hatch(ctx, (c) => { c.moveTo(-14, base - 30); c.lineTo(-6, base - 32); c.lineTo(-8, base - 4); c.lineTo(-16, base - 4); c.closePath(); }, { x: -16, y: base - 32, w: 10, h: 28 }, { alpha: 0.42, gap: 3.6, lw: 0.9 });
  // Emerald hem trim.
  seam(ctx, (c) => { c.moveTo(-16, base - 4); c.quadraticCurveTo(-4, base + 3, 8, base + 2); }, '#00e676', 2.8, 0.9);
  seam(ctx, (c) => { c.moveTo(-5, base - 50); c.quadraticCurveTo(-11, base - 28, -6, base - 4); }, '#8e6cf0', 1.4, 0.6);

  // Flared mantle edges over the shoulders.
  for (const side of [-1, 1]) {
    const mp = (c) => {
      c.moveTo(side * 4, base - 54);
      c.quadraticCurveTo(side * 20, base - 58, side * 25, base - 44);
      c.quadraticCurveTo(side * 18, base - 44, side * 12, base - 38);
      c.quadraticCurveTo(side * 10, base - 46, side * 4, base - 46);
      c.closePath();
    };
    inkFill(ctx, mp, side > 0 ? '#5b2fae' : '#33186b', { lw: 2.4 });
    seam(ctx, (c) => { c.moveTo(side * 7, base - 51); c.quadraticCurveTo(side * 18, base - 54, side * 23, base - 45); }, '#00e676', 1.6, 0.8);
  }

  // Hood with dark recessed cavity + pale face.
  const hood = (c) => {
    c.moveTo(-15, base - 50);
    c.quadraticCurveTo(-14, base - 76, 0, base - 84);
    c.quadraticCurveTo(15, base - 76, 15, base - 50);
    c.quadraticCurveTo(8, base - 44, 0, base - 44);
    c.quadraticCurveTo(-8, base - 44, -15, base - 50);
    c.closePath();
  };
  inkFill(ctx, hood, '#5d34b8', { lw: 3 });
  halftone(ctx, hood, { x: -14, y: base - 82, w: 28, h: 36 }, { alpha: 0.2, spacing: 4 });
  seam(ctx, (c) => { c.moveTo(-12, base - 52); c.quadraticCurveTo(-10, base - 72, 0, base - 80); }, '#9a76f0', 1.4, 0.6);
  inkFill(ctx, (c) => { c.ellipse(1, base - 58, 10.5, 12, 0, 0, TAU); }, '#0a0614', { lw: 2.2 });
  inkFill(ctx, (c) => { c.ellipse(1.5, base - 57, 7.6, 9, 0, 0, TAU); }, '#e9dcff', { lw: 2 });
  shade(ctx, (c) => { c.ellipse(1.5, base - 57, 7.6, 9, 0, 0, TAU); }, (cc) => {
    cc.beginPath(); cc.ellipse(5, base - 54, 5, 8, 0, 0, TAU); cc.fillStyle = rgba('#5d34b8', 0.3); cc.fill();
  });
  // Glowing emerald eyes.
  for (const ex of [-1.2, 4.4]) {
    ctx.beginPath();
    ctx.ellipse(ex + 0.6, base - 58, 1.7, 1.2, 0, 0, TAU);
    ctx.fillStyle = '#b9f6ca';
    ctx.fill();
    glow(ctx, ex + 0.6, base - 58, 9, '#00e676', 0.7);
  }

  // Jagged tiny halo circlet above the hood.
  ctx.save();
  ctx.translate(1, base - 82);
  ctx.rotate(t * 0.6 + a.phase);
  ctx.strokeStyle = '#d9a521';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = i * TAU / 8;
    const rr = i % 2 === 0 ? 11 : 6.4;
    const px = Math.cos(ang) * rr;
    const py = Math.sin(ang) * rr * 0.42;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  glow(ctx, 1, base - 82, 16, '#ffd600', 0.32);

  // Sleeve reaching toward the rune lantern orb.
  const orbX = 21 + rec * 2;
  const orbY = base - 44 + Math.sin(t * 4 + a.phase) * 3;
  const hx = 17;
  const hy = base - 38;
  limb(ctx, 9, base - 40, hx, hy, 3, 4, 9.5, 7, '#6a3fd0', { ink: 2.6, rimColor: '#c7b3ff' });
  joint(ctx, hx, hy, 4, '#4d2a9a', { ink: 2 });
  // Rune lantern made of ink rings + cached violet-emerald orb glow.
  glow(ctx, orbX, orbY, 24, '#b388ff', 0.7);
  glow(ctx, orbX, orbY, 15, '#00e676', 0.45);
  inkFill(ctx, (c) => { c.arc(orbX, orbY, 7.4, 0, TAU); }, '#00e676', { lw: 2.6 });
  inkFill(ctx, (c) => { c.arc(orbX, orbY, 4.4, 0, TAU); }, '#f3fffb', { lw: 0 });
  seam(ctx, (c) => { c.arc(orbX, orbY, 10.5, t * 2, t * 2 + 2.2); }, '#ffd600', 1.8, 0.85);
  seam(ctx, (c) => { c.arc(orbX, orbY, 10.5, t * 2 + Math.PI, t * 2 + Math.PI + 2.2); }, '#d1b3ff', 1.8, 0.85);
  if (rec > 0.3) starBurst(ctx, orbX + 3, orbY - 2, 8 * rec, 4, 0.34, t * 8, '#f1e8ff', INK, 1.4);

  ctx.restore();
}

/** Draw both allies, their shadows and the pulsing Latverian Duo link. */
export function drawAllies(ctx, game, t) {
  const list = game.allies;
  if (!list || !list.length) return;
  const s = game.scale;
  const as = s * CHARACTER_SCALE;

  for (const a of list) drawAllyShadow(ctx, a, a.s || as, t);

  if (hasSynergy(list)) {
    const a = list[0];
    const b = list[1];
    const ax = a.x;
    const ay = a.y - (a.id === 'doombot' ? 46 : 54) * as;
    const bx = b.x;
    const by = b.y - (b.id === 'doombot' ? 46 : 54) * as;
    const pulse = 0.45 + 0.35 * Math.sin(t * 3.6);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo((ax + bx) * 0.5, Math.min(ay, by) - 42 * s + Math.sin(t * 2.4) * 8 * s, bx, by);
    ctx.strokeStyle = rgba(INK, 0.55);
    ctx.lineWidth = 7.5 * s;
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(ax, ay, bx, by);
    g.addColorStop(0, rgba('#00e676', pulse));
    g.addColorStop(0.5, rgba('#d1b3ff', pulse * 0.85));
    g.addColorStop(1, rgba('#b388ff', pulse));
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.6 * s;
    ctx.setLineDash([10 * s, 7 * s]);
    ctx.lineDashOffset = -t * 46 * s;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  const sorted = list.slice().sort((a, b) => a.y - b.y);
  for (const a of sorted) {
    if (a.id === 'doombot') drawDoombot(ctx, a, t);
    else drawCovenWitch(ctx, a, t);
  }
}
