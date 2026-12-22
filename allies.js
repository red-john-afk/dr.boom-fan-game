/* ==========================================================================
   DOOM'S CAMPAIGN — unlockable combat allies + Latverian Duo synergy
   Doombot MK-I (Tech) and Coven Witch (Mystic) orbit Doom and fight on
   their own. Owning both deploys the LATVERIAN DUO synergy.
   ========================================================================== */

import { CHARACTER_SCALE } from './characters.js';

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
   Ally vector art (thick ink outlines, grounded shadows, hover bob)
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
  const cy = -46 + bob;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.scale(s * a.facing, s);

  // Thruster glow under the chassis.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const tg = ctx.createRadialGradient(0, cy + 18, 0, 0, cy + 18, 26);
  tg.addColorStop(0, 'rgba(0,230,118,0.55)');
  tg.addColorStop(1, 'rgba(0,230,118,0)');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.arc(0, cy + 18, 26, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Rear stabiliser fin.
  ctx.beginPath();
  ctx.moveTo(-16, cy - 4);
  ctx.lineTo(-27, cy - 14);
  ctx.lineTo(-22, cy + 6);
  ctx.closePath();
  ctx.fillStyle = '#7d8aa0';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Silver chassis.
  const body = ctx.createLinearGradient(0, cy - 18, 0, cy + 16);
  body.addColorStop(0, '#eef3fb');
  body.addColorStop(0.45, '#b7c2d4');
  body.addColorStop(1, '#6f7c92');
  ctx.beginPath();
  ctx.ellipse(0, cy, 19, 16, 0, 0, TAU);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.stroke();

  // Doom mask brow plate + emerald visor.
  ctx.beginPath();
  ctx.moveTo(-13, cy - 7);
  ctx.lineTo(14, cy - 5);
  ctx.lineTo(11, cy + 2);
  ctx.lineTo(-11, cy + 2);
  ctx.closePath();
  ctx.fillStyle = '#181d28';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#00e676';
  ctx.fillRect(-8, cy - 3.6, 7, 3.2);
  ctx.fillRect(2, cy - 3.2, 7, 3.2);
  ctx.restore();

  // Chest vents.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-6, cy + 6 + i * 3);
    ctx.lineTo(6, cy + 6 + i * 3);
    ctx.stroke();
  }

  // Chest emblem.
  ctx.beginPath();
  ctx.arc(0, cy + 11, 4, 0, TAU);
  ctx.fillStyle = '#00e676';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Hover ring under the bot.
  ctx.save();
  ctx.translate(0, cy + 24);
  ctx.scale(1, 0.4);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(0,230,118,0.75)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 15 + Math.sin(t * 5 + a.bob) * 2, 0, TAU);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawCovenWitch(ctx, a, t) {
  const s = a.s;
  const bob = Math.sin(t * 2.4 + a.bob) * 6;
  const base = -14 + bob;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.scale(s * a.facing, s);

  // Emerald-violet aura.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(0, base - 40, 4, 0, base - 40, 52);
  glow.addColorStop(0, 'rgba(179,136,255,0.34)');
  glow.addColorStop(0.55, 'rgba(0,230,118,0.14)');
  glow.addColorStop(1, 'rgba(0,230,118,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, base - 40, 52, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Flowing cloak body.
  const cloak = ctx.createLinearGradient(0, base - 62, 0, base);
  cloak.addColorStop(0, '#7b4be0');
  cloak.addColorStop(0.55, '#4d2a9a');
  cloak.addColorStop(1, '#2a1654');
  ctx.beginPath();
  ctx.moveTo(-13, base - 54);
  ctx.quadraticCurveTo(-26, base - 26, -22 + Math.sin(t * 3 + a.phase) * 3, base + 2);
  ctx.lineTo(4 + Math.sin(t * 2.6 + a.phase) * 4, base + 6);
  ctx.quadraticCurveTo(26, base - 22, 13, base - 54);
  ctx.closePath();
  ctx.fillStyle = cloak;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Emerald hem trim.
  ctx.beginPath();
  ctx.moveTo(-19, base - 6);
  ctx.quadraticCurveTo(-4, base + 2, 8, base + 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.4;
  ctx.stroke();
  ctx.strokeStyle = '#00e676';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Hood + pale face.
  ctx.beginPath();
  ctx.moveTo(-15, base - 50);
  ctx.quadraticCurveTo(0, base - 84, 15, base - 50);
  ctx.quadraticCurveTo(10, base - 40, 0, base - 38);
  ctx.quadraticCurveTo(-10, base - 40, -15, base - 50);
  ctx.closePath();
  ctx.fillStyle = '#5d34b8';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(2, base - 52, 8.5, 9.5, 0, 0, TAU);
  ctx.fillStyle = '#f1e8ff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Glowing eyes.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#00e676';
  ctx.beginPath();
  ctx.arc(-1.5, base - 53, 1.7, 0, TAU);
  ctx.arc(5.5, base - 53, 1.7, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Floating hex orb in the raised hand.
  const orbX = 21;
  const orbY = base - 44 + Math.sin(t * 4 + a.phase) * 3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const og = ctx.createRadialGradient(orbX, orbY, 0, orbX, orbY, 18);
  og.addColorStop(0, 'rgba(255,255,255,0.9)');
  og.addColorStop(0.35, 'rgba(179,136,255,0.8)');
  og.addColorStop(1, 'rgba(179,136,255,0)');
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 18, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(orbX, orbY, 6.5, 0, TAU);
  ctx.fillStyle = '#00e676';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(orbX - 1.6, orbY - 1.6, 2.2, 0, TAU);
  ctx.fillStyle = '#f3fffb';
  ctx.fill();

  // Sleeve reaching toward the orb.
  ctx.beginPath();
  ctx.moveTo(10, base - 40);
  ctx.quadraticCurveTo(18, base - 34, orbX - 2, orbY + 5);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#6a3fd0';
  ctx.lineWidth = 4.2;
  ctx.stroke();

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
