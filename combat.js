/* ==========================================================================
   DOOM'S ARENA — combat, enemy AI, waves, XP, upgrades and stolen powers
   Simulation owns positions in CSS pixels. Characters are drawn upright at
   their ground point (x, y), while projectiles and beams live in screen space.
   ========================================================================== */

import { createHero, updateDoomCape, resetDoomCape, CHARACTER_SCALE } from './characters.js';
import { createAllies, updateAllies } from './allies.js';
import { CAMPAIGN_NODES, DEFAULT_LOADOUT, NS_RULES } from './campaign.js';
import { haptic, hapticKill } from './mobile.js';

// Actor scale helper: gameplay offsets tied to a character body use s * 0.83.
const CS = CHARACTER_SCALE;
const actorS = (ch, fallback = 1) => (ch && ch.s ? ch.s : fallback) * CS;

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const pad2 = (n) => String(n).padStart(2, '0');
const ease = (t) => 1 - (1 - t) ** 3;

const PLAYER_BASE = {
  hp: 100,
  speed: 285,
  fireInterval: 0.135,
  boltSpeed: 980,
  boltDamage: 15,
  dashSpeed: 980,
  dashDur: 0.17,
  dashCooldown: 1.5,
  pickupRadius: 26,
};

export const HERO_DATA = {
  spider:  { hp: 52,  speed: 218, xp: 12, score: 100, radius: 22, bodyOffset: 84,  bodyRX: 38, bodyRY: 70,  color: '#ff1744', beam: false },
  strange: { hp: 82,  speed: 126, xp: 16, score: 160, radius: 23, bodyOffset: 106, bodyRX: 35, bodyRY: 96,  color: '#ffd600', beam: true },
  thor:    { hp: 165, speed: 92,  xp: 26, score: 300, radius: 30, bodyOffset: 112, bodyRX: 42, bodyRY: 100, color: '#00e5ff', beam: false },
  wanda:   { hp: 76,  speed: 172, xp: 16, score: 200, radius: 24, bodyOffset: 98,  bodyRX: 38, bodyRY: 88,  color: '#ff2d6f', beam: false },
  reed:    { hp: 104, speed: 142, xp: 18, score: 180, radius: 25, bodyOffset: 100, bodyRX: 34, bodyRY: 92,  color: '#e8f0ff', beam: false },
  mordo:   { hp: 96,  speed: 152, xp: 18, score: 210, radius: 24, bodyOffset: 100, bodyRX: 36, bodyRY: 92,  color: '#8ff0c4', beam: false },
  wong:    { hp: 134, speed: 106, xp: 22, score: 270, radius: 28, bodyOffset: 102, bodyRX: 40, bodyRY: 94,  color: '#ffd600', beam: false },
  cap:     { hp: 116, speed: 160, xp: 20, score: 240, radius: 25, bodyOffset: 98,  bodyRX: 38, bodyRY: 90,  color: '#6fd8ff', beam: false },
  ironman: { hp: 126, speed: 140, xp: 24, score: 290, radius: 26, bodyOffset: 104, bodyRX: 38, bodyRY: 94,  color: '#ffb347', beam: true },
};

export const STOLEN_POWERS = {
  spider:  { heroId: 'spider',  name: 'WEB-SNARE NOVA',   color: '#ff1744', cooldown: 10, desc: 'Roots nearby heroes for 2.5s. Faster fire + speed for 4s.' },
  strange: { heroId: 'strange', name: 'MIRROR BARRAGE',   color: '#ffd600', cooldown: 9,  desc: 'Fires a piercing ring of 12 golden mandala discs in all directions.' },
  thor:    { heroId: 'thor',    name: 'MJOLNIR STORM',    color: '#00e5ff', cooldown: 12, desc: 'Calls down 5 chain-lightning strikes on the strongest enemies.' },
  wanda:   { heroId: 'wanda',   name: 'CHAOS SURGE',      color: '#ff2d6f', cooldown: 11, desc: 'Vaporizes enemy projectiles and erupts a crimson blast around Doom.' },
  reed:    { heroId: 'reed',    name: 'ELASTIC GUARD',    color: '#e8f0ff', cooldown: 10, desc: 'A 3s orbiting barrier deflects projectiles and deals knockback damage.' },
  mordo:   { heroId: 'mordo',   name: 'TRIBUNAL SLAM',   color: '#ffd600', cooldown: 10, desc: 'Wide gold-emerald shockwave arc that knocks enemies back and stuns them for 1.1s.' },
  wong:    { heroId: 'wong',    name: 'SANCTUARY WARD',  color: '#ffd600', cooldown: 11, desc: '3.2s golden ward deletes incoming projectiles and restores +18 HP.' },
  cap:     { heroId: 'cap',     name: 'VIBRANIUM RICOCHET', color: '#6fd8ff', cooldown: 10, desc: 'Hurls a spinning shield straight along your manual aim. Ricochets through up to 5 enemies or edges.' },
  ironman: { heroId: 'ironman', name: 'UNIBEAM OVERDRIVE', color: '#7fe9ff', cooldown: 12, desc: 'Continuous piercing cyan-white beam for 1.1s that strictly follows your live manual aim.' },
};

/** Doom's built-in signature Ultimate. Always equipped until a stolen power replaces it. */
export const BASE_ULTIMATE = {
  heroId: 'doom', base: true, name: 'LATVERIAN BLAST', color: '#00e676', cooldown: 11,
  desc: 'Emerald-gold arcane shockwave: heavy knockback damage to nearby foes, erases nearby enemy bullets and leaves a scorch ring.',
};

export const UPGRADES = [
  { id: 'twin',       name: 'TWIN GAUNTLETS',           tag: 'FIRE',      accent: '#00e676', max: 1, desc: 'Fire both gauntlets at once. One extra emerald bolt per shot.' },
  { id: 'firerate',   name: '+15% FIRE RATE',           tag: 'SPEED',     accent: '#00e676', max: 6, desc: 'Doom fires 15% faster. Stacks with every pick.' },
  { id: 'pierce',     name: 'PIERCING BOLTS',           tag: 'FIRE',      accent: '#ffd600', max: 3, desc: 'Bolts punch through one more hero before stopping.' },
  { id: 'siphon',     name: 'FASTER SIPHON',            tag: 'SIPHON',    accent: '#ffd600', max: 3, desc: 'The Latverian Siphon steals 28% faster.' },
  { id: 'dashdmg',    name: 'DASH SHOCKWAVE',           tag: 'DASH',      accent: '#00e5ff', max: 3, desc: 'Dashing through heroes burns them and throws them back.' },
  { id: 'maxhp',      name: '+10% MAX HP & HEAL',       tag: 'VITALITY',  accent: '#ff1744', max: 5, desc: 'Gain +10% max HP and heal to full.' },
  { id: 'ultcd',      name: 'SHORTER ULTIMATE COOLDOWN', tag: 'ULTIMATE',  accent: '#ffd600', max: 4, desc: 'Stolen powers recharge 25% faster.' },
  { id: 'overcharge', name: 'COMPANION OVERCHARGE',     tag: 'ALLY',      accent: '#b388ff', max: 3, requiresAllies: true, desc: 'Deployed allies fire 30% faster and hit 25% harder.' },
];

const FALLBACK_UPGRADE = { id: 'heal', name: 'SOVEREIGN SURGE', tag: 'VITALITY', accent: '#00e676', max: 99, desc: 'Heal 35 HP at once.' };

const BODY = {
  doom: { offset: 112, rx: 34, ry: 102 },
};

function ellipseHit(cx, cy, rx, ry, px, py, extra = 0) {
  const ax = rx + extra;
  const ay = ry + extra;
  const dx = (px - cx) / ax;
  const dy = (py - cy) / ay;
  return dx * dx + dy * dy <= 1;
}

function distPointSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

export class CombatGame {
  constructor({ renderer, vfx, audio, callbacks = {} }) {
    this.renderer = renderer;
    this.vfx = vfx;
    this.audio = audio;
    this.callbacks = callbacks;

    this.w = renderer.w || 1280;
    this.h = renderer.h || 800;
    this.scale = 1;
    this.speedScale = 1;
    this.bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

    this.stage = CAMPAIGN_NODES[0];
    this.loadout = DEFAULT_LOADOUT;
    this.allies = [];
    this.tiles = [];
    this.bountyState = null;

    // Compute real play bounds before the first spawn so Doom starts centered.
    this.resize(this.w, this.h);
    this.reset();
  }

  /** Switch to a campaign node with its permanent loadout, then restart the run. */
  loadStage(stage, loadout) {
    this.stage = stage || CAMPAIGN_NODES[0];
    this.loadout = loadout || DEFAULT_LOADOUT;
    this.reset();
  }

  /** Completely halt the simulation and clear every transient object. */
  stop() {
    this.state = 'idle';
    this.enemies = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.pickups = [];
    this.muzzles = [];
    this.ultStrikes = [];
    this.zones = [];
    this.detonations = [];
    this.allies = [];
    this.tiles = [];
    this.siphonTargetId = null;
    this.siphonCharge = 0;
    if (this.player) { this.player.overbeam = null; this.player.wardT = 0; }
    this.audio.setSiphonHum(false, 0);
  }

  /* ------------------------------ lifecycle --------------------------- */

  resize(w, h) {
    this.w = w;
    this.h = h;
    this.scale = clamp(Math.min(w / 1280, h / 800), 0.55, 1.12);
    this.speedScale = clamp(this.scale, 0.78, 1.08);
    this.bounds = {
      minX: 78 * this.scale + 8,
      maxX: w - 78 * this.scale - 8,
      minY: 238 * this.scale + 8,
      maxY: h - 56,
    };
    if (this.bounds.maxX < this.bounds.minX) this.bounds.maxX = this.bounds.minX;
    if (this.bounds.maxY < this.bounds.minY) this.bounds.maxY = this.bounds.minY;

    if (this.player) {
      this.player.s = this.scale;
      this.player.x = clamp(this.player.x, this.bounds.minX, this.bounds.maxX);
      this.player.y = clamp(this.player.y, this.bounds.minY, this.bounds.maxY);
      resetDoomCape(this.player);
    }
    for (const e of this.enemies || []) e.s = this.scale;
    if (this.tiles) this.buildTiles();
  }

  reset() {
    const s = this.scale;
    const L = this.loadout || DEFAULT_LOADOUT;
    this.time = 0;
    this.runTime = 0;
    this.state = 'playing';
    this.nextId = 1;
    this.enemies = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.pickups = [];
    this.muzzles = [];
    this.ultStrikes = [];
    this.zones = [];
    this.detonations = [];
    this.killTimes = [];
    this.currentOffers = [];
    this.pendingLevelUps = 0;
    this.upgradeCounts = {};
    this.synergyLinkT = 0;

    this.wave = 1;
    this.waveState = 'idle';
    this.waveQueue = [];
    this.waveInterval = 0.85;
    this.waveSpawnT = 0;
    this.waveClearT = 0;
    this.waveLabel = '';

    this.score = 0;
    this.kills = 0;
    this.steals = 0;
    this.nsEarned = 0;

    // Doom always has his built-in Latverian Blast; stealing a hero power swaps
    // it out for that stronger power until the stage resets.
    this.ultimate = { ...BASE_ULTIMATE };
    this.stolenPower = null;
    this.stolenUnique = new Set();
    this.stolenUsedSet = new Set();
    this.stolenUltsUsed = 0;
    this.lowHpDropped = false;
    this.ultCd = 0;
    this.ultCdMax = BASE_ULTIMATE.cooldown;
    this.siphonTargetId = null;
    this.siphonCharge = 0;
    this.siphonFxT = 0;
    this.dmgMult = 1;
    this.heroDmg = L.damageMult || 1;
    this.playerOnTile = null;

    this.upgrades = { twin: 0, firerate: 0, pierce: 0, siphon: 0, dashdmg: 0, maxhp: 0, ultcd: 0, overcharge: 0 };
    this.moveX = 0;
    this.moveY = 0;

    const startX = clamp(this.w * 0.5, this.bounds.minX, this.bounds.maxX);
    const startY = clamp(this.h * 0.6, this.bounds.minY, this.bounds.maxY);
    const P = createHero('doom', startX, startY, s, 0.2);
    P.facing = 1;
    P.maxHp = L.maxHp;
    P.hp = P.maxHp;
    P.vx = 0;
    P.vy = 0;
    P.recoilVx = 0;
    P.recoilVy = 0;
    P.fireCd = 0;
    P.fireRateMult = 1;
    P.boltsPerShot = L.twinSpread ? 2 : 1;
    P.twinSpread = !!L.twinSpread;
    P.boltTier = L.boltTier || 0;
    P.pierce = 0;
    P.siphonTimeReq = 0.35 / (L.siphonSpeedMult || 1);
    P.siphonRangeMult = L.siphonRangeMult || 1;
    P.siphonHeal = 20 + (L.siphonHealBonus || 0);
    P.moveMult = L.moveMult || 1;
    P.dashCdMax = PLAYER_BASE.dashCooldown * (L.dashCdMult || 1);
    P.dashDmg = 0;
    P.ultCdMult = 1;
    P.webBoostT = 0;
    P.slowT = 0;
    P.guardT = 0;
    P.wardT = 0;
    P.overbeam = null;
    P.invulnT = 0;
    P.hurtT = 0;
    P.recoilT = 0;
    P.aimX = startX + 260;
    P.aimY = startY - 105;
    P.trophies = L.clearedNodes || null;
    P.dashT = 0;
    P.dashCd = 0;
    P.dashId = 0;
    P.dashDirX = 1;
    P.dashDirY = 0;
    P.dashHit = new Set();
    P.muzzleSide = 1;
    P.trailT = 0;
    P.lastDodgeWordT = -9;
    P.siphonOn = false;
    P.xp = 0;
    P.level = 1;
    P.xpNext = 36;
    P.guardHitT = new Map();
    this.player = P;
    resetDoomCape(P);

    this.buildTiles();
    this.allies = createAllies(L, s, P);
    this.resetBounty();
    this.startWave(1);
  }

  /* ------------------------------ campaign helpers -------------------- */

  buildTiles() {
    const list = (this.stage && this.stage.tiles) || [];
    const b = this.bounds;
    const s = this.scale;
    this.tiles = list.map((t, i) => ({
      id: i + 1,
      type: t.type,
      x: b.minX + (b.maxX - b.minX) * t.fx,
      y: b.minY + (b.maxY - b.minY) * t.fy,
      r: 72 * s,
    }));
  }

  tileAt(x, y) {
    for (const t of this.tiles) {
      const dx = x - t.x;
      const dy = (y - t.y) / 0.72;
      if (dx * dx + dy * dy <= t.r * t.r) return t;
    }
    return null;
  }

  resetBounty() {
    const b = this.stage && this.stage.bounty;
    this.bountyState = b ? {
      id: b.kind, kind: b.kind, label: b.label, ns: b.ns || 0,
      target: b.target || 1, threshold: b.threshold || 0,
      value: 0, hpPct: 0, done: false,
    } : null;
  }

  awardNs(n) {
    if (n > 0) this.nsEarned += n;
  }

  bumpBounty(kind, amount = 1) {
    const b = this.bountyState;
    if (!b || b.done || b.kind !== kind) return;
    b.value += amount;
    if (b.value >= b.target) this.completeBounty();
  }

  completeBounty() {
    const b = this.bountyState;
    if (!b || b.done) return;
    b.done = true;
    const P = this.player;
    const s = this.scale;
    this.vfx.spawnWord('BOUNTY DONE!', {
      x: P.x + P.facing * 40 * s,
      y: Math.max(160, P.y - 215 * s),
      color: '#00e676',
      size: 42 * this.vfx.uiScale,
    });
    this.vfx.spawnRing(P.x, P.y, { r0: 12 * s, r1: 110 * s, color: '#00e676', dur: 0.4, width: 5, flat: true });
    this.audio.playPickup();
  }

  /* ------------------------------ waves ------------------------------- */

  stageWaves() {
    const st = this.stage;
    return st && Array.isArray(st.waves) && st.waves.length ? st.waves : null;
  }

  buildWave(n) {
    const waves = this.stageWaves();
    if (waves) {
      const idx = clamp(n - 1, 0, waves.length - 1);
      const w = waves[idx];
      return {
        queue: Array.isArray(w.queue) ? w.queue.slice() : [],
        label: w.label,
        interval: w.interval || Math.max(0.42, 0.8 - idx * 0.06),
        boss: !!w.boss,
      };
    }
    // Legacy endless fallback when no stage data is present.
    let queue;
    let label;
    if (n === 1) {
      queue = ['spider', 'spider', 'spider'];
      label = 'SPIDER-MAN SCOUTS';
    } else if (n === 2) {
      queue = ['spider', 'strange', 'spider', 'reed', 'strange'];
      label = 'DR. STRANGE & REED RICHARDS JOIN';
    } else if (n === 3) {
      queue = ['spider', 'spider', 'strange', 'reed', 'reed', 'strange', 'spider'];
      label = 'THE HEROES PRESS IN';
    } else {
      const total = Math.min(16, 6 + (n - 4) * 2);
      const thor = Math.min(3, 1 + Math.floor((n - 4) / 2));
      const wanda = Math.min(3, 1 + Math.floor((n - 4) / 2));
      const strange = Math.min(3, 1 + Math.floor((n - 4) / 3));
      const reed = Math.min(3, 1 + Math.floor((n - 4) / 3));
      const spider = Math.max(2, total - thor - wanda - strange - reed);
      queue = [];
      for (let i = 0; i < thor; i++) queue.push('thor');
      for (let i = 0; i < wanda; i++) queue.push('wanda');
      for (let i = 0; i < strange; i++) queue.push('strange');
      for (let i = 0; i < reed; i++) queue.push('reed');
      for (let i = 0; i < spider; i++) queue.push('spider');
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
      label = n === 4 ? 'THOR & SCARLET WITCH ENTER THE FRAY' : 'ESCALATION PROTOCOL';
    }
    return { queue, label, interval: Math.max(0.38, 0.88 - (n - 1) * 0.055) };
  }

  startWave(n) {
    const comp = this.buildWave(n);
    const stageId = (this.stage && this.stage.id) || 1;
    this.wave = n;
    this.waveQueue = comp.queue;
    this.waveLabel = comp.label;
    this.waveInterval = comp.interval;
    this.waveSpawnT = n === 1 ? 0.85 : 0.55;
    this.waveState = 'active';
    // Stage scaling raises enemy HP, while per-wave scale also feeds Doom's damage.
    this.dmgMult = (1 + Math.min(0.35, 0.03 * (n - 1))) * (1 + 0.04 * (stageId - 1));
    const baseDmg = (this.loadout && this.loadout.damageMult) || 1;
    this.heroDmg = this.dmgMult * baseDmg;
    if (comp.boss && this.stage && this.stage.boss) {
      this.spawnEnemy(this.stage.boss.type, { boss: this.stage.boss });
    }
    if (this.callbacks.onWave) this.callbacks.onWave(`WAVE ${pad2(n)}`, comp.label, { cleared: false });
    this.audio.playWave();
  }

  hostilesRemaining() {
    return this.enemies.length + this.waveQueue.length;
  }

  updateWaves(dt) {
    if (this.waveState === 'intermission') {
      this.waveClearT -= dt;
      if (this.waveClearT <= 0) {
        const waves = this.stageWaves();
        if (waves && this.wave >= waves.length) { this.victory(); return; }
        this.startWave(this.wave + 1);
      }
      return;
    }
    if (this.waveState !== 'active') return;

    if (this.waveQueue.length && this.enemies.length < 10) {
      this.waveSpawnT -= dt;
      if (this.waveSpawnT <= 0) {
        this.spawnEnemy(this.waveQueue.shift());
        this.waveSpawnT = this.waveInterval * rand(0.8, 1.2);
      }
    }

    if (!this.waveQueue.length && this.enemies.length === 0) {
      this.score += 200 * this.wave;
      this.awardNs(NS_RULES.waveClear);
      const waves = this.stageWaves();
      if (waves && this.wave >= waves.length) { this.victory(); return; }
      this.waveState = 'intermission';
      this.waveClearT = 1.8;
      if (this.callbacks.onWave) this.callbacks.onWave(`WAVE ${pad2(this.wave)} CLEARED`, 'CATCH YOUR BREATH', { cleared: true });
      this.audio.playWave();
    }
  }

  pickSpawnPoint() {
    const b = this.bounds;
    const P = this.player;
    let best = { x: b.minX, y: b.minY };
    let bestDist = -1;
    for (let i = 0; i < 14; i++) {
      const side = Math.floor(Math.random() * 4);
      let x;
      let y;
      if (side === 0) { x = b.minX; y = rand(b.minY, b.maxY); }
      else if (side === 1) { x = b.maxX; y = rand(b.minY, b.maxY); }
      else if (side === 2) { x = rand(b.minX, b.maxX); y = b.minY; }
      else { x = rand(b.minX, b.maxX); y = b.maxY; }
      const dP = Math.hypot(x - P.x, y - P.y);
      if (dP < 230 * this.scale) continue;
      let clear = true;
      for (const e of this.enemies) {
        if (Math.hypot(x - e.x, y - e.y) < 85 * this.scale) { clear = false; break; }
      }
      if (!clear) continue;
      if (dP > bestDist) { best = { x, y }; bestDist = dP; }
      if (bestDist > 260 * this.scale) break;
    }
    return best;
  }

  spawnEnemy(type, opts = {}) {
    const data = HERO_DATA[type];
    const pos = opts.pos || this.pickSpawnPoint();
    const s = this.scale;
    const wave = this.wave;
    const stageId = (this.stage && this.stage.id) || 1;
    const boss = opts.boss || null;
    const hpMult = (1 + 0.09 * Math.max(0, wave - 1)) * (1 + 0.10 * (stageId - 1)) * (boss ? (2.8 + 0.16 * (stageId - 1)) : 1);
    const e = createHero(type, pos.x, pos.y, s, rand(0, TAU));
    e.id = this.nextId++;
    e.type = type;
    e.data = data;
    e.name = e.name || type.toUpperCase();
    e.maxHp = Math.round(data.hp * hpMult);
    e.hp = e.maxHp;
    e.dead = false;
    e.spawnT = 0.55;
    e.hitFlash = 0;
    e.rootT = 0;
    e.knockVx = 0;
    e.knockVy = 0;
    e.age = 0;
    e.orbitDir = Math.random() < 0.5 ? -1 : 1;
    e.orbitAngle = Math.atan2(pos.y - this.player.y, pos.x - this.player.x);
    e.fireT = rand(1.25, 2.2);
    e.dashT = 0;
    e.dashCdT = rand(1.6, 3.0);
    e.dashDirX = 1;
    e.dashDirY = 0;
    e.beam = null;
    e.lunge = null;
    e.aimX = 0;
    e.aimY = 1;
    e.castT = 0;
    e.guardCharges = 2;
    e.guardRegenT = 0;
    e.xp = data.xp;
    e.score = data.score;
    e.slowT = 0;
    e.markT = 0;
    e.isBoss = false;
    e.phase2 = false;
    e.isDecoy = false;
    e.decoyOf = 0;
    e.bossReal = false;
    e.leapCd = 0;
    e.slamCd = 0;
    e.pulseCd = 0;
    e.slamCast = 0;
    e.hammerCd = rand(2.2, 3.4);
    e.zoneCd = rand(3.6, 5.2);
    e.stunT = 0;
    e.hurtT = 0;
    e.recoilT = 0;
    e.telegraphT = 0;
    e.telegraphColor = null;
    e.braceT = 0;
    e.braceCd = rand(3.2, 4.8);
    e.shieldOut = 0;
    e.shieldCd = rand(2.4, 3.8);
    e.wardUp = false;
    e.wardFocus = 0;
    e.wardT = 0;
    e.wardCd = rand(2.4, 3.6);
    e.missileCd = rand(2.8, 3.8);
    e.aimAngle = 0;
    e.phase2Tag = '';
    e.portalCd = rand(2.2, 4.0);
    e.unibeamCd = rand(4.6, 6.6);
    e.vaultLeft = 0;
    if (boss) {
      e.isBoss = true;
      e.bossType = type;
      e.name = boss.name;
      e.s = s * 1.24;
      e.bossReal = type === 'strange';
      e.leapCd = 2.2;
      e.slamCd = 2.8;
      e.pulseCd = 3.6;
      e.guardCharges = 4;
      e.xp = data.xp * 3;
      e.score = data.score * 6;
      e.fireT = 1.0;
    }
    if (opts.decoyOf) {
      e.decoyOf = opts.decoyOf;
      e.isDecoy = true;
      e.name = 'MIRROR IMAGE';
      e.maxHp = Math.max(20, Math.round(opts.decoyHp || 24));
      e.hp = e.maxHp;
      e.xp = 6;
      e.score = 40;
      e.fireT = rand(1.2, 2.0);
    }
    this.enemies.push(e);
    this.vfx.spawnEntry(pos.x, pos.y, e.s, data.color);
  }

  /* --------------------------------------------------------------------
     Per-frame update
     -------------------------------------------------------------------- */

  update(dt, input) {
    if (this.state !== 'playing') return;
    this.time += dt;
    this.runTime += dt;

    this.updatePlayer(dt, input || {});
    this.updateSiphon(dt);
    updateAllies(dt, this);
    this.updateUltStrikes(dt);
    this.updateEnemies(dt);
    this.updateTelegraphs(dt);
    this.updateZones(dt);
    this.updateDetonations(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateMuzzles(dt);

    this.enemies = this.enemies.filter((e) => !e.dead);
    this.updateWaves(dt);
  }

  updatePlayer(dt, input) {
    const P = this.player;
    const s = this.scale;
    const b = this.bounds;
    const vfx = this.vfx;

    let ix = Number.isFinite(input.moveX) ? input.moveX : 0;
    let iy = Number.isFinite(input.moveY) ? input.moveY : 0;
    const il = Math.hypot(ix, iy);
    if (il > 1) { ix /= il; iy /= il; }
    this.moveX = ix;
    this.moveY = iy;

    P.fireCd = Math.max(0, P.fireCd - dt);
    // Binding-rune zones from Baron Mordo slow Dash cooldown recharge by 40%
    // (2.5s). They NEVER slow Doom's walk speed.
    let dashRecharge = 1;
    for (const z of this.zones) {
      if (z.kind !== 'dashSlow') continue;
      const zr = (z.activeR || z.r);
      if (Math.hypot(P.x - z.x, (P.y - z.y) / 0.72) <= zr) { dashRecharge = 0.6; break; }
    }
    P.dashCd = Math.max(0, P.dashCd - dt * dashRecharge);
    P.webBoostT = Math.max(0, P.webBoostT - dt);
    P.slowT = Math.max(0, P.slowT - dt);
    P.invulnT = Math.max(0, P.invulnT - dt);
    P.hurtT = Math.max(0, P.hurtT - dt);
    P.recoilT = Math.max(0, P.recoilT - dt * 7);
    if (P.guardT > 0) P.guardT = Math.max(0, P.guardT - dt);
    if (P.wardT > 0) P.wardT = Math.max(0, P.wardT - dt);
    if (this.ultCd > 0) this.ultCd = Math.max(0, this.ultCd - dt);
    if (this.reticleKick > 0) this.reticleKick = Math.max(0, this.reticleKick - dt * 7);

    const aimX = Number.isFinite(input.aimX) ? input.aimX : P.x + P.facing * 220;
    const aimY = Number.isFinite(input.aimY) ? input.aimY : P.y - 90 * s * CS;
    P.facing = aimX >= P.x ? 1 : -1;
    P.aimX = aimX;
    P.aimY = aimY;
    this.aimX = aimX;
    this.aimY = aimY;

    if (P.dashT > 0) {
      P.dashT -= dt;
      const ds = PLAYER_BASE.dashSpeed * this.speedScale;
      P.vx = P.dashDirX * ds;
      P.vy = P.dashDirY * ds;
      P.x += P.vx * dt;
      P.y += P.vy * dt;
      P.moving = 1;
      P.walkPhase += dt * 22;

      P.trailT -= dt;
      if (P.trailT <= 0) {
        vfx.spawnAfterimage(P, '#00e676', 0.3, 0.4);
        P.trailT = 0.035;
      }

      if (P.dashDmg > 0) {
        for (const e of this.enemies) {
          if (e.dead || P.dashHit.has(e.id)) continue;
          if (Math.hypot(e.x - P.x, e.y - P.y) < (72 + e.data.radius * 0.5 * CS) * s) {
            P.dashHit.add(e.id);
            const ang = Math.atan2(e.y - P.y, e.x - P.x);
            this.hurtEnemy(e, P.dashDmg * this.heroDmg, Math.cos(ang), Math.sin(ang), { knock: 330 });
            vfx.spawnRing(e.x, e.y, { r0: 8 * s, r1: 58 * s, color: '#00e676', dur: 0.3, width: 5, flat: true });
            vfx.spawnShards(e.x, e.y - 64 * s, { colors: ['#00e676', '#b9f6ca'], count: 6, speed: 260 });
          }
        }
      }

      if (P.dashT <= 0) {
        P.dashT = 0;
        P.dashHit.clear();
      }
    } else {
      let sp = PLAYER_BASE.speed * this.speedScale * (P.moveMult || 1);
      if (P.siphonOn) sp *= 0.80;
      if (P.slowT > 0) sp *= 0.75;
      if (P.webBoostT > 0) sp *= 1.25;

      const tvx = ix * sp;
      const tvy = iy * sp;
      const k = 1 - Math.exp(-dt * 30);
      P.vx += (tvx - P.vx) * k;
      P.vy += (tvy - P.vy) * k;
      if (Math.abs(tvx) < 0.01 && Math.abs(P.vx) < 1.2) P.vx = 0;
      if (Math.abs(tvy) < 0.01 && Math.abs(P.vy) < 1.2) P.vy = 0;

      P.x += (P.vx + P.recoilVx) * dt;
      P.y += (P.vy + P.recoilVy) * dt;
      const rd = Math.exp(-dt * 13);
      P.recoilVx *= rd;
      P.recoilVy *= rd;

      const speedNow = Math.hypot(P.vx, P.vy);
      const targetMoving = Math.min(1, speedNow / Math.max(1, sp * 0.65));
      P.moving += (targetMoving - P.moving) * (1 - Math.exp(-dt * 12));
      P.walkPhase += dt * (4.5 + speedNow * 0.025) * P.moving;

      // Subtle emerald afterimage trail while moving.
      P.trailT -= dt;
      if (speedNow > sp * 0.35 && P.trailT <= 0) {
        vfx.spawnAfterimage(P, '#00e676', 0.24, 0.14);
        P.trailT = 0.09;
      }
    }

    P.x = clamp(P.x, b.minX, b.maxX);
    P.y = clamp(P.y, b.minY, b.maxY);
    updateDoomCape(P, dt, this.time);

    // Battleworld tactical tiles: Power Surge boosts fire rate while Doom stands inside.
    const onTile = this.tileAt(P.x, P.y);
    this.playerOnTile = onTile ? onTile.type : null;

    // UNIBEAM OVERDRIVE: strictly follows the live manual aim vector.
    if (P.overbeam) this.updateOverbeam(dt, aimX, aimY);

    // Manual only: fires strictly while the fire input is held. Walking, dashing
    // and dash cooldown never block or interrupt the held trigger.
    if (input.firing && !P.siphonOn && P.fireCd <= 0 && !P.overbeam) this.shoot(aimX, aimY);

    // Elastic Guard: orbiting barrier burns and knocks back nearby heroes.
    if (P.guardT > 0) {
      for (const e of this.enemies) {
        if (e.dead) continue;
        const nextHit = P.guardHitT.get(e.id) || 0;
        if (nextHit > this.time) continue;
        if (Math.hypot(e.x - P.x, e.y - P.y) < (68 + e.data.radius * 0.5 * CS) * s) {
          P.guardHitT.set(e.id, this.time + 0.5);
          const ang = Math.atan2(e.y - P.y, e.x - P.x);
          this.hurtEnemy(e, 16 * this.heroDmg, Math.cos(ang), Math.sin(ang), { knock: 340 });
          vfx.spawnRing(e.x, e.y, { r0: 8 * s, r1: 56 * s, color: '#e8f0ff', dur: 0.28, width: 4, flat: true });
          vfx.spawnShards(e.x, e.y - 70 * s, { colors: ['#e8f0ff', '#00e5ff'], count: 5, speed: 240 });
        }
      }
    }
  }

  shoot(aimX, aimY) {
    const P = this.player;
    const s = this.scale;
    const sides = P.boltsPerShot >= 2 ? [-1, 1] : [P.muzzleSide];
    if (P.boltsPerShot < 2) P.muzzleSide *= -1;
    const twinSpread = !!P.twinSpread;
    const spreadMul = twinSpread ? 0.70 : 1;
    const tier = P.boltTier || 0;

    // Gauntlet muzzles follow the 0.83x Doom body.
    const as = s * CS;
    const muzzleY = P.y - 84 * as;
    let baseAim = null;
    for (const side of sides) {
      const mx = P.x + side * 52 * as;
      const my = muzzleY;
      const aim = Math.atan2(aimY - my, aimX - mx) + (twinSpread ? side * 0.055 : 0);
      if (baseAim === null) baseAim = aim;
      const spread = (Math.random() - 0.5) * 0.03;
      const speed = PLAYER_BASE.boltSpeed * this.speedScale;
      this.projectiles.push({
        id: this.nextId++, owner: 'player', kind: 'bolt',
        x: mx, y: my,
        vx: Math.cos(aim + spread) * speed, vy: Math.sin(aim + spread) * speed,
        radius: (6 + tier * 0.55) * s, damage: PLAYER_BASE.boltDamage * this.heroDmg * spreadMul,
        pierceLeft: P.pierce, hitIds: new Set(), life: 1.35, color: '#00e676', age: 0, tier,
      });
      this.muzzles.push({ x: mx, y: my, t: 0, life: 0.075, color: '#00e676', side });
      this.vfx.spawnSparks(mx, my, {
        color: '#b9f6ca', count: 3, speed: 160, dir: aim, spread: 0.8,
        life: [0.08, 0.2], size: [1.4, 2.2], gravity: 60,
      });
    }

    P.recoilVx -= Math.cos(baseAim) * 34;
    P.recoilVy -= Math.sin(baseAim) * 34;
    P.recoilT = 1;
    this.reticleKick = 1;
    const surge = this.playerOnTile === 'surge' ? 1.25 : 1;
    P.fireCd = Math.max(0.045, PLAYER_BASE.fireInterval / (P.fireRateMult * (P.webBoostT > 0 ? 1.65 : 1) * surge));
    this.audio.playShoot();
    this.vfx.addShake(0.85, 0.05, -Math.cos(baseAim), -Math.sin(baseAim));
  }

  /**
   * Power Dash. Optional (dirX, dirY) override lets the touch joystick dash
   * along its exact pull angle. On cooldown or mid-dash this is a clean,
   * silent no-op: no velocity wipe, no lockout timer, no input cancel.
   */
  requestDash(dirX = null, dirY = null) {
    if (this.state !== 'playing') return false;
    const P = this.player;
    if (P.dashCd > 0 || P.dashT > 0) return false;

    let dx = Number.isFinite(dirX) ? dirX : this.moveX;
    let dy = Number.isFinite(dirY) ? dirY : this.moveY;
    if (Math.hypot(dx, dy) < 0.1) {
      dx = P.facing;
      dy = 0;
    }
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;

    P.dashT = PLAYER_BASE.dashDur;
    P.dashCd = P.dashCdMax || PLAYER_BASE.dashCooldown;
    P.dashDirX = dx;
    P.dashDirY = dy;
    P.dashId += 1;
    P.dashHit.clear();
    P.recoilVx = 0;
    P.recoilVy = 0;
    P.invulnT = Math.max(P.invulnT, PLAYER_BASE.dashDur + 0.03);

    const s = this.scale;
    this.vfx.spawnRing(P.x, P.y, { r0: 12 * s, r1: 90 * s, color: '#00e676', dur: 0.42, width: 6, flat: true });
    this.vfx.spawnRing(P.x, P.y, { r0: 6 * s, r1: 52 * s, color: '#b9f6ca', dur: 0.3, width: 3, flat: true, ink: false });
    this.vfx.spawnSparks(P.x, P.y - 70 * s, {
      color: '#00e676', count: 10, speed: 330, dir: Math.atan2(-dy, -dx), spread: 1.1,
    });
    this.vfx.spawnAfterimage(P, '#00e676', 0.32, 0.5);
    this.audio.playDash();
    return true;
  }

  toggleSiphon() {
    if (this.state !== 'playing') return false;
    const P = this.player;
    P.siphonOn = !P.siphonOn;
    this.siphonTargetId = null;
    this.siphonCharge = 0;
    if (!P.siphonOn) {
      this.audio.setSiphonHum(false, 0);
    } else {
      const s = this.scale;
      this.vfx.spawnRing(P.x, P.y, { r0: 10 * s, r1: 66 * s, color: '#ffd600', dur: 0.35, width: 5, flat: true });
    }
    return P.siphonOn;
  }

  updateSiphon(dt) {
    const P = this.player;
    if (!P.siphonOn) {
      this.siphonTargetId = null;
      this.siphonCharge = 0;
      this.audio.setSiphonHum(false, 0);
      return;
    }

    const s = this.scale;
    const as = s * CS;
    // Siphon Conduit tile: +30% Siphon range inside the gold rune ring.
    const onConduit = this.playerOnTile === 'conduit';
    const range = 520 * s * (P.siphonRangeMult || 1) * (onConduit ? 1.3 : 1);
    let best = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0.25) continue;
      // Coven Witch marks lower the Siphon threshold from 35% to 50% HP.
      const threshold = e.markT > 0 ? 0.50 : 0.35;
      if (e.hp < e.maxHp * threshold) {
        const d = Math.hypot(e.x - P.x, e.y - P.y);
        if (d <= range && d < bestD) { bestD = d; best = e; }
      }
    }

    if (!best) {
      this.siphonTargetId = null;
      this.siphonCharge = 0;
      this.audio.setSiphonHum(false, 0);
      return;
    }

    if (this.siphonTargetId !== best.id) {
      this.siphonTargetId = best.id;
      this.siphonCharge = 0;
      haptic(12); // Siphon lock tick
    }
    // Siphon Conduit tile: +35% faster lock inside the ring.
    this.siphonCharge += dt * (onConduit ? 1.35 : 1);
    const k = clamp(this.siphonCharge / P.siphonTimeReq, 0, 1);
    this.audio.setSiphonHum(true, k);

    // Motes pulled from the victim toward Doom's gauntlets.
    this.siphonFxT -= dt;
    if (this.siphonFxT <= 0) {
      this.siphonFxT = 0.055;
      const ang = rand(0, TAU);
      const rr = rand(8, 34) * as;
      const tx = best.x + Math.cos(ang) * rr;
      const ty = best.y - (best.data.bodyOffset + Math.sin(ang) * rr) * actorS(best, s);
      const dir = Math.atan2(P.y - 82 * as - ty, P.x - tx);
      this.vfx.spawnSparks(tx, ty, {
        color: pick(['#ffd600', '#00e676', '#fff3b0']), count: 1, speed: 230, dir, spread: 0.25,
        life: [0.17, 0.3], size: [1.8, 3.0], gravity: 0,
      });
    }

    if (this.siphonCharge >= P.siphonTimeReq) this.stealPower(best);
  }

  stealPower(e) {
    const P = this.player;
    const s = this.scale;
    const as = s * CS;
    const es = actorS(e, s);
    const power = STOLEN_POWERS[e.type];
    if (!power) return;

    P.hp = Math.min(P.maxHp, P.hp + (P.siphonHeal || 20));
    e.dead = true;
    this.kills += 1;
    this.steals += 1;
    this.score += e.score + 500;
    this.awardNs(NS_RULES.steal);
    this.bumpBounty('steal');
    if (e.isDecoy) { /* decoys vanish with their master */ }
    this.dropXp(e);
    this.removeOwnedAttacks(e.id);

    this.stolenPower = { ...power };
    this.ultimate = { ...power };
    this.stolenUnique.add(e.type);
    this.ultCd = 0;
    this.ultCdMax = power.cooldown * P.ultCdMult;
    if (e.type === 'wong' || e.type === 'strange' || e.type === 'mordo') this.bumpBounty('stealMystic', 1);
    P.recoilT = 1;

    P.siphonOn = false;
    this.siphonTargetId = null;
    this.siphonCharge = 0;
    this.siphonFxT = 0;
    this.audio.setSiphonHum(false, 0);

    const vfx = this.vfx;
    vfx.spawnArcWord('POWER STOLEN!', '#ffd600');
    vfx.spawnRing(P.x, P.y, { r0: 16 * s, r1: 360 * s, color: '#ffd600', dur: 0.72, width: 12, flat: true, fill: true });
    vfx.spawnRing(P.x, P.y, { r0: 10 * s, r1: 250 * s, color: '#00e676', dur: 0.56, width: 9, flat: true });
    vfx.spawnRing(e.x, e.y, { r0: 12 * s, r1: 230 * s, color: '#ffd600', dur: 0.56, width: 8, flat: true });
    vfx.spawnRing(e.x, e.y, { r0: 8 * s, r1: 160 * s, color: '#00e676', dur: 0.42, width: 7, flat: true });
    vfx.spawnBurst(e.x, e.y - 80 * es, '#ffd600', 34, 1.35);
    vfx.spawnBurst(P.x, P.y - 90 * as, '#00e676', 26, 1.15);
    vfx.spawnSmoke(e.x, e.y - 50 * es, { count: 8, size: 20 });
    vfx.spawnBolt(e.x, e.y - 130 * es, P.x, P.y - 100 * as, { color: '#ffd600', life: 0.35, width: 5 });
    vfx.spawnBolt(e.x, e.y - 130 * es, P.x, P.y - 100 * as, { color: '#00e676', life: 0.3, width: 3 });
    vfx.flashScreen('#ffd600', 0.34, 0.36);
    vfx.hitStop(60);
    vfx.addShake(17, 0.55, (e.x - P.x) / 200, (e.y - P.y) / 200);

    this.renderer.addScorch(e.x, e.y, 86 * s, { seed: this.nextId++ });
    this.renderer.addScorch(P.x, P.y, 46 * s, { seed: this.nextId++ });
    this.audio.playSteal();
    haptic([30, 20, 55]); // POWER STOLEN!
  }

  triggerUltimate() {
    if (this.state !== 'playing' || this.ultCd > 0) return false;
    const P = this.player;
    const s = this.scale;
    const power = this.ultimate || BASE_ULTIMATE;

    this.ultCdMax = power.cooldown * P.ultCdMult;
    this.ultCd = this.ultCdMax;
    if (power.base) {
      this.stolenUltsUsed = this.stolenUltsUsed || 0;
    } else {
      this.stolenUltsUsed = (this.stolenUltsUsed || 0) + 1;
      this.stolenUsedSet.add(power.heroId);
    }

    const word = power.base ? 'BOW TO DOOM!' : pick(['MAXIMUM POWER!', 'BOW TO DOOM!']);
    this.vfx.spawnWord(word, {
      x: P.x + P.facing * 70 * s,
      y: Math.max(170 * this.vfx.uiScale, P.y - 210 * s),
      color: power.base ? '#00e676' : (Math.random() < 0.5 ? '#ffd600' : '#00e676'),
      size: 60 * this.vfx.uiScale,
    });
    this.vfx.flashScreen(power.color, 0.22, 0.3);
    this.vfx.addShake(11, 0.4);
    this.vfx.hitStop(60);
    this.audio.playUltimate(power);
    if (power.heroId === 'ironman') this.audio.playUnibeamCharge();
    this.executeUltimate(power);
    return true;
  }

  executeUltimate(power) {
    const P = this.player;
    const s = this.scale;
    const vfx = this.vfx;

    if (power.base || power.heroId === 'doom') {
      // LATVERIAN BLAST — built-in signature Ultimate.
      const R = 250 * s;
      const as = s * CS;
      P.siphonOn = false;
      vfx.spawnRing(P.x, P.y, { r0: 18 * s, r1: R * 1.15, color: '#00e676', dur: 0.62, width: 14, flat: true, fill: true });
      vfx.spawnRing(P.x, P.y, { r0: 12 * s, r1: R, color: '#ffd600', dur: 0.52, width: 9, flat: true });
      vfx.spawnRing(P.x, P.y, { r0: 8 * s, r1: R * 0.62, color: '#fff3b0', dur: 0.4, width: 4, flat: true, ink: false });
      for (let i = -5; i <= 5; i++) {
        const a = (i / 5) * 1.15 - 0.3;
        vfx.spawnSparks(P.x + Math.cos(a) * 60 * s, P.y - 82 * as + Math.sin(a) * 46 * s, {
          color: i % 2 ? '#ffd600' : '#b9f6ca', count: 3, speed: 560, dir: a, spread: 0.25,
          life: [0.2, 0.45], size: [2, 4.2], gravity: 0,
        });
      }
      vfx.spawnBurst(P.x, P.y - 90 * as, '#00e676', 30, 1.3);
      vfx.spawnSmoke(P.x, P.y - 30 * s, { count: 8, size: 18 });
      for (let i = 0; i < 10; i++) {
        const a = (i * TAU) / 10;
        this.renderer.addScorch(P.x + Math.cos(a) * R * 0.78, P.y + Math.sin(a) * R * 0.78 * 0.56, 46 * s, { seed: this.nextId++ });
      }
      for (const p of this.projectiles) {
        if (p.owner !== 'enemy' || p.dead) continue;
        if (Math.hypot(p.x - P.x, p.y - (P.y - 90 * as)) <= R) {
          p.dead = true;
          vfx.spawnSparks(p.x, p.y, { color: '#b9f6ca', count: 4, speed: 200 });
        }
      }
      for (const e of [...this.enemies]) {
        if (e.dead || e.spawnT > 0.25) continue;
        const dx = e.x - P.x;
        const dy = e.y - P.y;
        const d = Math.hypot(dx, dy);
        if (d <= R) {
          const l = d || 1;
          this.hurtEnemy(e, 58 * this.heroDmg, dx / l, dy / l, { knock: 560, shock: true });
        }
      }
      vfx.addShake(14, 0.45);
      this.audio.playLatverianBlast();
    } else if (power.heroId === 'spider') {
      P.webBoostT = 4.0;
      const R = 320 * s;
      vfx.spawnRing(P.x, P.y, { r0: 14 * s, r1: R, color: '#00e676', dur: 0.55, width: 9, flat: true });
      vfx.spawnRing(P.x, P.y, { r0: 8 * s, r1: R * 0.72, color: '#ffffff', dur: 0.42, width: 4, flat: true, ink: false });
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0.25) continue;
        if (Math.hypot(e.x - P.x, e.y - P.y) <= R) {
          e.rootT = Math.max(e.rootT, 2.5);
          e.knockVx = 0;
          e.knockVy = 0;
          if (e.lunge) e.lunge = null;
          vfx.spawnRing(e.x, e.y, { r0: 6 * s, r1: 52 * s, color: '#ffffff', dur: 0.35, width: 4, flat: true });
          vfx.spawnSparks(e.x, e.y - 80 * s, { color: '#e8f0ff', count: 8, speed: 240 });
        }
      }
      vfx.spawnShards(P.x, P.y - 90 * s, { colors: ['#00e676', '#ffffff', '#b9f6ca'], count: 18, speed: 360 });
      this.renderer.addScorch(P.x, P.y, 42 * s, { seed: this.nextId++ });
    } else if (power.heroId === 'strange') {
      for (let i = 0; i < 12; i++) {
        const ang = i * TAU / 12 + this.time;
        const speed = 570 * this.speedScale;
        this.projectiles.push({
          id: this.nextId++, owner: 'player', kind: 'disc',
          x: P.x + Math.cos(ang) * 34 * s, y: P.y - 82 * s + Math.sin(ang) * 34 * s,
          vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
          radius: 13 * s, damage: 32 * this.heroDmg,
          pierceLeft: Infinity, hitIds: new Set(), life: 1.7, color: '#ffd600', age: 0,
          rotDir: i % 2 === 0 ? 1 : -1,
        });
      }
      vfx.spawnRing(P.x, P.y - 60 * s, { r0: 20 * s, r1: 140 * s, color: '#ffd600', dur: 0.45, width: 6, flat: false, ink: false });
      vfx.spawnSparks(P.x, P.y - 82 * s, { color: '#ffd600', count: 20, speed: 420 });
    } else if (power.heroId === 'thor') {
      const targets = this.enemies.filter((e) => !e.dead).sort((a, b) => b.hp - a.hp).slice(0, 5);
      if (targets.length) {
        targets.forEach((e, i) => {
          this.ultStrikes.push({ enemyId: e.id, delay: 0.08 + i * 0.12, primary: 48 * this.heroDmg, chain: 24 * this.heroDmg, x: e.x, y: e.y });
        });
      } else {
        for (let i = 0; i < 5; i++) {
          this.ultStrikes.push({ enemyId: -1, delay: 0.08 + i * 0.12, primary: 0, chain: 0, x: P.x + rand(-160, 160) * s, y: P.y + rand(-110, 110) * s });
        }
      }
      vfx.spawnRing(P.x, P.y, { r0: 14 * s, r1: 150 * s, color: '#00e5ff', dur: 0.45, width: 6, flat: true });
    } else if (power.heroId === 'wanda') {
      for (const p of this.projectiles) {
        if (p.owner === 'enemy') {
          p.dead = true;
          vfx.spawnSparks(p.x, p.y, { color: '#ffd0e0', count: 4, speed: 180, life: [0.12, 0.28] });
        }
      }
      vfx.spawnRing(P.x, P.y, { r0: 22 * s, r1: 330 * s, color: '#ff2d6f', dur: 0.6, width: 12, flat: true, fill: true });
      vfx.spawnRing(P.x, P.y, { r0: 10 * s, r1: 230 * s, color: '#ffd0e0', dur: 0.45, width: 5, flat: true, ink: false });
      vfx.spawnRing(P.x, P.y, { r0: 8 * s, r1: 120 * s, color: '#ff1744', dur: 0.36, width: 6, flat: true, ink: false });
      vfx.spawnBurst(P.x, P.y - 88 * s, '#ff2d6f', 30, 1.25);
      vfx.spawnSmoke(P.x, P.y - 40 * s, { count: 7, size: 18 });
      this.renderer.addScorch(P.x, P.y, 62 * s, { seed: this.nextId++ });
      const R = 285 * s;
      for (const e of [...this.enemies]) {
        if (e.dead || e.spawnT > 0.25) continue;
        const dx = e.x - P.x;
        const dy = e.y - P.y;
        const d = Math.hypot(dx, dy);
        if (d <= R) {
          const l = d || 1;
          this.hurtEnemy(e, 46 * this.heroDmg, dx / l, dy / l, { knock: 380 });
        }
      }
    } else if (power.heroId === 'reed') {
      P.guardT = 3.2;
      P.guardHitT.clear();
      vfx.spawnRing(P.x, P.y - 60 * s, { r0: 16 * s, r1: 112 * s, color: '#e8f0ff', dur: 0.5, width: 6, flat: false });
      vfx.spawnRing(P.x, P.y, { r0: 10 * s, r1: 90 * s, color: '#00e5ff', dur: 0.4, width: 4, flat: true });
      vfx.spawnShards(P.x, P.y - 86 * s, { colors: ['#e8f0ff', '#00e5ff', '#ffffff'], count: 16, speed: 280 });
    } else if (power.heroId === 'mordo') {
      // TRIBUNAL SLAM — wide gold-emerald shockwave arc + 1.1s stun.
      const as = s * CS;
      const oy = P.y - 92 * as;
      const ax = Number.isFinite(this.aimX) ? this.aimX : P.x + P.facing * 300;
      const ay = Number.isFinite(this.aimY) ? this.aimY : P.y - 100;
      const ang = Math.atan2(ay - oy, ax - P.x);
      const R = 320 * s;
      vfx.spawnRing(P.x, P.y, { r0: 14 * s, r1: R, color: '#ffd600', dur: 0.5, width: 10, flat: true, fill: true });
      vfx.spawnRing(P.x, P.y, { r0: 8 * s, r1: R * 0.7, color: '#00e676', dur: 0.4, width: 5, flat: true, ink: false });
      for (let i = -5; i <= 5; i++) {
        const a2 = ang + i * 0.17;
        vfx.spawnSparks(P.x + Math.cos(a2) * 70 * s, oy + Math.sin(a2) * 70 * s, {
          color: i % 2 ? '#ffd600' : '#00e676', count: 2, speed: 560, dir: a2, spread: 0.2,
          life: [0.2, 0.46], size: [2, 4], gravity: 0,
        });
      }
      vfx.spawnSmoke(P.x, P.y - 20 * s, { count: 5, size: 15 });
      this.renderer.addScorch(P.x, P.y, 56 * s, { seed: this.nextId++ });
      for (const e of [...this.enemies]) {
        if (e.dead || e.spawnT > 0.25) continue;
        const dx = e.x - P.x;
        const dy = e.y - P.y;
        const d = Math.hypot(dx, dy);
        if (d > R) continue;
        let da = Math.atan2(dy, dx) - ang;
        while (da > Math.PI) da -= TAU;
        while (da < -Math.PI) da += TAU;
        if (Math.abs(da) > 0.95) continue;
        const l = d || 1;
        e.stunT = Math.max(e.stunT || 0, 1.1);
        this.hurtEnemy(e, 42 * this.heroDmg, dx / l, dy / l, { knock: 460, shock: true, color: '#ffd600' });
      }
      vfx.addShake(12, 0.38);
      this.audio.playLatverianBlast();
    } else if (power.heroId === 'wong') {
      // SANCTUARY WARD — 3.2s projectile-eating golden aura +18 HP.
      P.wardT = 3.2;
      P.hp = Math.min(P.maxHp, P.hp + 18);
      vfx.spawnRing(P.x, P.y - 60 * s, { r0: 16 * s, r1: 132 * s, color: '#ffd600', dur: 0.5, width: 7, flat: false });
      vfx.spawnRing(P.x, P.y, { r0: 10 * s, r1: 150 * s, color: '#fff3b0', dur: 0.42, width: 4, flat: true });
      vfx.spawnShards(P.x, P.y - 84 * s, { colors: ['#ffd600', '#fff3b0', '#ffffff'], count: 16, speed: 260 });
      this.audio.playWardChime();
    } else if (power.heroId === 'cap') {
      // VIBRANIUM RICOCHET — thrown strictly along Doom's manual aim.
      const as = s * CS;
      const mx = P.x + P.facing * 14 * as;
      const my = P.y - 92 * as;
      const ax = Number.isFinite(this.aimX) ? this.aimX : P.x + P.facing * 300;
      const ay = Number.isFinite(this.aimY) ? this.aimY : P.y - 100;
      const aim = Math.atan2(ay - my, ax - mx);
      const speed = 760 * this.speedScale;
      this.projectiles.push({
        id: this.nextId++, owner: 'player', kind: 'vibShield',
        x: mx, y: my, vx: Math.cos(aim) * speed, vy: Math.sin(aim) * speed,
        radius: 22 * s, damage: 46 * this.heroDmg, pierceLeft: Infinity, hitIds: new Set(),
        life: 3.4, color: '#6fd8ff', age: 0, spin: 0, bouncesLeft: 5, weapon: 'cap',
      });
      vfx.spawnRing(mx, my, { r0: 8 * s, r1: 70 * s, color: '#6fd8ff', dur: 0.34, width: 5, flat: false });
      vfx.spawnSparks(mx, my, { color: '#d6f4ff', count: 10, speed: 320, dir: aim, spread: 1.2 });
      this.audio.playRicochet();
    } else if (power.heroId === 'ironman') {
      // UNIBEAM OVERDRIVE — 1.1s piercing beam, live manual aim only.
      const as = s * CS;
      P.overbeam = { t: 0, dur: 1.1, hitT: new Map(), angle: 0 };
      P.recoilT = 1;
      vfx.spawnRing(P.x, P.y - 20 * s, { r0: 14 * s, r1: 130 * s, color: '#7fe9ff', dur: 0.42, width: 6, flat: true });
      vfx.spawnSparks(P.x + P.facing * 14 * as, P.y - 96 * as, { color: '#d6f8ff', count: 18, speed: 320 });
      this.audio.playUnibeamBlast();
    }
  }

  /** UNIBEAM OVERDRIVE: strictly follows live manual aim, never auto-aims. */
  updateOverbeam(dt, aimX, aimY) {
    const P = this.player;
    const ob = P.overbeam;
    if (!ob) return;
    const s = this.scale;
    const as = s * CS;
    const ox = P.x + P.facing * 14 * as;
    const oy = P.y - 96 * as;
    ob.t += dt;
    ob.angle = Math.atan2(aimY - oy, aimX - ox);
    const len = Math.hypot(this.w, this.h) + 180;
    const ex = ox + Math.cos(ob.angle) * len;
    const ey = oy + Math.sin(ob.angle) * len;
    for (const e of [...this.enemies]) {
      if (e.dead || e.spawnT > 0.25) continue;
      const es = actorS(e, s);
      const ecy = e.y - e.data.bodyOffset * es;
      if (distPointSegment(e.x, ecy, ox, oy, ex, ey) <= 30 * s + e.data.bodyRX * es * 0.7) {
        const last = ob.hitT.get(e.id);
        if (last === undefined || ob.t - last >= 0.12) {
          ob.hitT.set(e.id, ob.t);
          this.hurtEnemy(e, 15 * this.heroDmg, Math.cos(ob.angle), Math.sin(ob.angle), { knock: 46 });
          this.vfx.spawnSparks(e.x, ecy, { color: '#bff4ff', count: 5, speed: 280, dir: ob.angle, spread: 1.2, life: [0.1, 0.25] });
        }
      }
    }
    for (const p of this.projectiles) {
      if (p.dead || p.owner !== 'enemy') continue;
      if (distPointSegment(p.x, p.y, ox, oy, ex, ey) <= 34 * s) {
        p.dead = true;
        this.vfx.spawnSparks(p.x, p.y, { color: '#bff4ff', count: 3, speed: 180 });
      }
    }
    if (Math.random() < 0.4) {
      const d = rand(80, Math.min(len, 520)) * s;
      this.vfx.spawnSparks(ox + Math.cos(ob.angle) * d, oy + Math.sin(ob.angle) * d, { color: '#d6f8ff', count: 1, speed: 160, gravity: 0 });
    }
    if (ob.t >= ob.dur) P.overbeam = null;
  }

  updateUltStrikes(dt) {
    if (!this.ultStrikes.length) return;
    for (const st of this.ultStrikes) {
      if (st.done) continue;
      if (st.enemyId !== -1) {
        const target = this.enemies.find((e) => e.id === st.enemyId && !e.dead);
        if (target) { st.x = target.x; st.y = target.y; }
      }
      st.delay -= dt;
      if (st.delay <= 0) {
        st.done = true;
        this.resolveMjolnirStrike(st);
      }
    }
    this.ultStrikes = this.ultStrikes.filter((st) => !st.done);
  }

  resolveMjolnirStrike(st) {
    const s = this.scale;
    const vfx = this.vfx;
    let target = st.enemyId !== -1 ? this.enemies.find((e) => e.id === st.enemyId && !e.dead) : null;
    if (!target && st.enemyId !== -1) {
      target = this.enemies.filter((e) => !e.dead).sort((a, b) => b.hp - a.hp)[0] || null;
    }
    const tx = target ? target.x : st.x;
    const ty = target ? target.y : st.y;

    vfx.spawnBolt(tx + rand(-30, 30) * s, Math.max(-40, ty - 470 * s), tx, ty - 6 * s, { color: '#00e5ff', life: 0.3, width: 6, jag: 26 * s });
    vfx.spawnBolt(tx + rand(-50, 50) * s, ty - 360 * s, tx, ty - 6 * s, { color: '#eaffff', life: 0.24, width: 3, jag: 20 * s });
    vfx.spawnRing(tx, ty, { r0: 10 * s, r1: 128 * s, color: '#00e5ff', dur: 0.5, width: 8, flat: true, fill: true });
    vfx.spawnRing(tx, ty, { r0: 6 * s, r1: 70 * s, color: '#ffd600', dur: 0.36, width: 4, flat: true, ink: false });
    vfx.spawnBurst(tx, ty - 70 * s, '#00e5ff', 16, 1.15);
    vfx.spawnSmoke(tx, ty - 20 * s, { count: 5, size: 14 });
    this.renderer.addScorch(tx, ty, 48 * s, { seed: this.nextId++ });
    this.audio.playThunder();
    vfx.addShake(9, 0.3, target ? (target.x - this.player.x) / 300 : 0, 0.2);

    if (!target) return;
    const dx = target.x - this.player.x;
    const dy = target.y - this.player.y;
    const l = Math.hypot(dx, dy) || 1;
    const chainTargets = this.enemies
      .filter((e) => !e.dead && e.id !== target.id && Math.hypot(e.x - target.x, e.y - target.y) <= 250 * s)
      .sort((a, b) => b.hp - a.hp)
      .slice(0, 2);
    this.hurtEnemy(target, st.primary, dx / l, dy / l, { knock: 190, shock: true });
    for (const c of chainTargets) {
      if (c.dead) continue;
      vfx.spawnBolt(target.x, target.y - 86 * s, c.x, c.y - 86 * s, { color: '#ffd600', life: 0.28, width: 4, jag: 22 * s });
      vfx.spawnSparks(c.x, c.y - 86 * s, { color: '#ffe57f', count: 7, speed: 260 });
      const cdx = c.x - target.x;
      const cdy = c.y - target.y;
      const cl = Math.hypot(cdx, cdy) || 1;
      this.hurtEnemy(c, st.chain, cdx / cl, cdy / cl, { knock: 130 });
    }
  }

  openLevelUp() {
    this.state = 'levelup';
    this.currentOffers = this.rollUpgrades();
    this.audio.setSiphonHum(false, 0);
    this.audio.playLevelUp();
    if (this.callbacks.onLevelUp) this.callbacks.onLevelUp(this.currentOffers, this.player.level, this.pendingLevelUps);
  }

  rollUpgrades() {
    const hasAllies = !!(this.allies && this.allies.length);
    const pool = UPGRADES.filter((u) =>
      this.upgrades[u.id] < u.max &&
      !(u.id === 'twin' && this.player.twinSpread) &&
      (!u.requiresAllies || hasAllies));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    if (!pool.length) return [{ ...FALLBACK_UPGRADE, tier: this.upgrades.heal + 1 }];
    return pool.slice(0, 3).map((u) => ({ ...u, tier: this.upgrades[u.id] + 1 }));
  }

  chooseUpgrade(id) {
    if (this.state !== 'levelup') return { more: false, offers: [], level: this.player.level };
    const offer = this.currentOffers.find((o) => o.id === id);
    if (!offer) return { more: true, offers: this.currentOffers, level: this.player.level };

    const P = this.player;
    switch (id) {
      case 'twin': P.boltsPerShot = 2; break;
      case 'firerate': P.fireRateMult *= 1.15; break;
      case 'pierce': P.pierce += 1; break;
      case 'siphon': P.siphonTimeReq = Math.max(0.14, P.siphonTimeReq * 0.72); break;
      case 'dashdmg': P.dashDmg += 28; break;
      case 'maxhp': P.maxHp = Math.round(P.maxHp * 1.10); P.hp = P.maxHp; break;
      case 'ultcd':
        P.ultCdMult = Math.max(0.35, P.ultCdMult * 0.75);
        this.ultCd *= 0.75;
        this.ultCdMax = this.ultimate ? this.ultimate.cooldown * P.ultCdMult : 0;
        break;
      case 'heal': P.hp = Math.min(P.maxHp, P.hp + 35); break;
      case 'overcharge': break;
      default: break;
    }
    this.upgrades[id] = (this.upgrades[id] || 0) + 1;
    this.upgradeCounts[id] = (this.upgradeCounts[id] || 0) + 1;
    this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);

    if (this.pendingLevelUps > 0) {
      this.currentOffers = this.rollUpgrades();
      return { more: true, offers: this.currentOffers, level: P.level };
    }
    this.currentOffers = [];
    this.state = 'playing';
    return { more: false, offers: [], level: P.level };
  }

  damagePlayer(amount, srcX = null, srcY = null, knock = 160) {
    const P = this.player;
    if (this.state !== 'playing' || P.invulnT > 0 || P.dashT > 0) return false;

    // Siphon Mode grants 40% damage reduction while Doom drains a hero.
    const dmg = P.siphonOn ? amount * 0.60 : amount;
    P.hp = Math.max(0, P.hp - dmg);
    if (P.hp < P.maxHp * 0.5) this.lowHpDropped = true;
    P.invulnT = 0.35;
    P.hurtT = 0.3;

    let dx = 0;
    let dy = 0;
    if (srcX !== null) {
      const l = Math.hypot(P.x - srcX, P.y - srcY) || 1;
      dx = (P.x - srcX) / l;
      dy = (P.y - srcY) / l;
      P.recoilVx += dx * knock;
      P.recoilVy += dy * knock;
    }

    const s = this.scale;
    this.vfx.flashScreen('#ff1744', 0.34, 0.3);
    this.vfx.addShake(8, 0.24, dx, dy);
    this.vfx.spawnSparks(P.x, P.y - 90 * s, { color: '#ff1744', count: 8, speed: 260 });
    this.vfx.spawnShards(P.x, P.y - 80 * s, { colors: ['#ff1744', '#ffd600'], count: 5, speed: 240 });
    this.audio.playHurt();
    haptic(18);

    if (P.hp <= 0) this.gameOver();
    return true;
  }

  collectStats() {
    const P = this.player;
    const b = this.bountyState;
    return {
      wave: this.wave,
      kills: this.kills,
      steals: this.steals,
      uniqueSteals: this.stolenUnique ? this.stolenUnique.size : this.steals,
      stolenUltsUsed: this.stolenUltsUsed || 0,
      score: this.score,
      level: P.level,
      hp: P.hp,
      maxHp: P.maxHp,
      hpPct: P.maxHp > 0 ? P.hp / P.maxHp : 0,
      time: this.runTime,
      nsEarned: this.nsEarned,
      bounty: b ? { id: b.id, done: b.done, value: b.value, target: b.target } : null,
    };
  }

  /** Every stage wave cleared and the boss is down. */
  victory() {
    if (this.state !== 'playing') return;
    const P = this.player;
    const s = this.scale;
    // Rooftop bounty: clear with 2+ stolen powers actually used.
    const bs = this.bountyState;
    if (bs && bs.kind === 'clearWithStolen' && !bs.done) {
      bs.value = this.stolenUsedSet ? this.stolenUsedSet.size : 0;
      if (bs.value >= bs.target) this.completeBounty();
    }
    P.overbeam = null;
    P.wardT = 0;
    this.state = 'victory';
    P.siphonOn = false;
    P.dashT = 0;
    this.siphonTargetId = null;
    this.siphonCharge = 0;
    this.audio.setSiphonHum(false, 0);
    this.audio.playVictory();
    this.vfx.hitStop(60);
    this.vfx.flashScreen('#ffd600', 0.3, 0.5);
    this.vfx.spawnArcWord('STAGE CLEARED!', '#ffd600', 1.6);
    this.vfx.spawnRing(P.x, P.y, { r0: 16 * s, r1: 340 * s, color: '#ffd600', dur: 0.7, width: 10, flat: true, fill: true });
    this.vfx.spawnRing(P.x, P.y, { r0: 10 * s, r1: 230 * s, color: '#00e676', dur: 0.56, width: 7, flat: true });
    this.vfx.spawnBurst(P.x, P.y - 100 * s, '#ffd600', 30, 1.3);
    this.audio.playWave();
    if (this.callbacks.onVictory) this.callbacks.onVictory(this.collectStats());
  }

  handleBossDeath(e) {
    const s = this.scale;
    // Mirror images shatter when the real Sorcerer Supreme falls.
    for (const o of this.enemies) {
      if (o === e || o.dead || o.decoyOf !== e.id) continue;
      o.dead = true;
      this.vfx.spawnBurst(o.x, o.y - 80 * s, '#ffd600', 10, 0.9);
      this.vfx.spawnSmoke(o.x, o.y - 30 * s, { count: 3, size: 11 });
    }
    const b = this.bountyState;
    if (b && b.kind === 'bossHp' && !b.done) {
      b.hpPct = this.player.maxHp > 0 ? this.player.hp / this.player.maxHp : 0;
      b.value = 1;
      if (b.hpPct >= b.threshold) this.completeBounty();
    }
  }

  gameOver() {
    if (this.state === 'gameover') return;
    const P = this.player;
    const s = this.scale;
    this.state = 'gameover';
    P.siphonOn = false;
    P.dashT = 0;
    this.siphonTargetId = null;
    this.siphonCharge = 0;
    this.audio.setSiphonHum(false, 0);
    this.audio.playGameOver();
    this.vfx.flashScreen('#ff1744', 0.45, 0.6);
    this.vfx.addShake(15, 0.55);
    this.vfx.spawnBurst(P.x, P.y - 100 * s, '#00e676', 32, 1.4);
    this.vfx.spawnSmoke(P.x, P.y - 40 * s, { count: 9, size: 20 });
    this.renderer.addScorch(P.x, P.y, 68 * s, { seed: this.nextId++ });
    if (this.callbacks.onGameOver) {
      this.callbacks.onGameOver(this.collectStats());
    }
  }

  dropXp(e) {
    const s = this.scale;
    const count = clamp(Math.round(2 + e.xp / 8), 2, 5);
    const value = e.xp / count;
    for (let i = 0; i < count; i++) {
      // Cap = 60 XP orbs. Overflow merges into the oldest orb instead of spawning.
      if (this.pickups.length >= 60) {
        let oldest = this.pickups[0];
        for (const p of this.pickups) if (p.t > oldest.t) oldest = p;
        oldest.value += value;
        continue;
      }
      const a = rand(0, TAU);
      const sp = rand(60, 170);
      this.pickups.push({
        x: e.x + rand(-8, 8) * s, y: e.y + rand(-5, 5) * s,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        value, t: 0, phase: rand(0, TAU), pulled: false, dead: false,
      });
    }
  }

  updatePickups(dt) {
    if (!this.pickups.length) return;
    const P = this.player;
    const s = this.scale;
    for (const p of this.pickups) {
      p.t += dt;
      const dx = P.x - p.x;
      const dy = P.y - p.y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (p.t > 0.55 || d < 190 * s) p.pulled = true;
      if (p.pulled) {
        const acc = 1350 * this.speedScale;
        p.vx += (dx / d) * acc * dt;
        p.vy += (dy / d) * acc * dt;
        const damp = Math.exp(-dt * 1.7);
        p.vx *= damp;
        p.vy *= damp;
        const sp = Math.hypot(p.vx, p.vy);
        const maxSp = 760 * this.speedScale;
        if (sp > maxSp) { p.vx = (p.vx / sp) * maxSp; p.vy = (p.vy / sp) * maxSp; }
      } else {
        const damp = Math.exp(-dt * 3.4);
        p.vx *= damp;
        p.vy *= damp;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (d < PLAYER_BASE.pickupRadius * s + 6) {
        p.dead = true;
        this.vfx.spawnSparks(p.x, p.y - 8 * s, { color: '#00e676', count: 3, speed: 130, life: [0.12, 0.25], size: [1.4, 2.2] });
        this.collectXp(p.value);
        if (this.state !== 'playing') break;
      }
    }
    this.pickups = this.pickups.filter((p) => !p.dead);
    // Safety merge if a burst ever pushes the list past the cap.
    while (this.pickups.length > 60) {
      const extra = this.pickups.pop();
      this.pickups[0].value += extra.value;
    }
  }

  collectXp(value) {
    const P = this.player;
    P.xp += value;
    this.audio.playPickup();
    if (P.xp >= P.xpNext) {
      while (P.xp >= P.xpNext) {
        P.xp -= P.xpNext;
        P.level += 1;
        P.xpNext = 36 + (P.level - 1) * 26;
        this.pendingLevelUps += 1;
      }
      if (this.state === 'playing') this.openLevelUp();
    }
  }

  updateMuzzles(dt) {
    if (!this.muzzles.length) return;
    for (const m of this.muzzles) m.t += dt;
    this.muzzles = this.muzzles.filter((m) => m.t < m.life);
  }

  /* ------------------------------ enemy AI ---------------------------- */

  updateEnemies(dt) {
    const s = this.scale;
    const b = this.bounds;

    for (const e of this.enemies) {
      if (e.dead) continue;
      e.age += dt;
      if (e.spawnT > 0) e.spawnT = Math.max(0, e.spawnT - dt);
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowT > 0) e.slowT = Math.max(0, e.slowT - dt);
      if (e.markT > 0) e.markT = Math.max(0, e.markT - dt);
      if (e.hurtT > 0) e.hurtT = Math.max(0, e.hurtT - dt);
      if (e.recoilT > 0) e.recoilT = Math.max(0, e.recoilT - dt * 7);
      if (e.telegraphT > 0) e.telegraphT = Math.max(0, e.telegraphT - dt);
      if (e.stunT > 0) e.stunT = Math.max(0, e.stunT - dt);
      if (e.braceT > 0) e.braceT = Math.max(0, e.braceT - dt);
      if (e.shieldOut > 0) e.shieldOut = Math.max(0, e.shieldOut - dt);

      // Aim angle for the character art (front arm + weapon tracking).
      const P = this.player;
      if (P) {
        const es0 = actorS(e, s);
        const ps0 = actorS(P, s);
        e.aimAngle = Math.atan2((P.y - 98 * ps0) - (e.y - 100 * es0), P.x - e.x);
      }
      // Sanctuary Ward: gentle regen for heroes standing inside a live dome.
      if (e.hp < e.maxHp && this.enemyInWard(e)) e.hp = Math.min(e.maxHp, e.hp + 5 * dt);

      e.x += e.knockVx * dt;
      e.y += e.knockVy * dt;
      const kd = Math.exp(-dt * 8);
      e.knockVx *= kd;
      e.knockVy *= kd;

      if (e.rootT > 0) {
        e.rootT = Math.max(0, e.rootT - dt);
        e.vx = 0;
        e.vy = 0;
        e.moving = 0;
      } else if (e.stunT > 0) {
        e.vx = 0;
        e.vy = 0;
        e.moving = 0;
      } else if (e.spawnT > 0) {
        e.vx = 0;
        e.vy = 0;
        e.moving = 0;
      } else {
        this.updateEnemyAI(e, dt);
      }

      e.x = clamp(e.x, b.minX, b.maxX);
      e.y = clamp(e.y, b.minY, b.maxY);
    }

    // Soft pairwise separation so heroes fan out around Doom instead of
    // stacking into one blob. Radii use the 0.83x actor scale; a small
    // velocity nudge makes the pushback read as motion, not teleporting.
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (a.dead) continue;
      const ar = a.data.radius * actorS(a, s);
      for (let j = i + 1; j < this.enemies.length; j++) {
        const c = this.enemies[j];
        if (c.dead) continue;
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const minD = ar + c.data.radius * actorS(c, s);
        if (d < minD) {
          const overlap = minD - d;
          const push = overlap * 0.5;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          c.x += ux * push;
          c.y += uy * push;
          const kv = Math.min(overlap * 9, 110);
          a.knockVx -= ux * kv;
          a.knockVy -= uy * kv;
          c.knockVx += ux * kv;
          c.knockVy += uy * kv;
        }
      }
    }

    // Mild hero-vs-Doom separation: enemies slide around Doom, never through him.
    const P = this.player;
    if (P) {
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0.2) continue;
        const dx = e.x - P.x;
        const dy = e.y - P.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const minD = (e.data.radius + 30) * actorS(e, s);
        if (d < minD) {
          const push = Math.min(minD - d, minD * 0.5);
          const ux = dx / d;
          const uy = dy / d;
          e.x += ux * push;
          e.y += uy * push;
          e.knockVx += ux * push * 6;
          e.knockVy += uy * push * 6;
        }
      }
    }
  }

  steerEnemy(e, tvx, tvy, dt) {
    // Coven Witch hex marks slow heroes by 45%.
    const slowMul = e.slowT > 0 ? 0.55 : 1;
    tvx *= slowMul;
    tvy *= slowMul;
    const k = 1 - Math.exp(-dt * 7);
    e.vx += (tvx - e.vx) * k;
    e.vy += (tvy - e.vy) * k;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    const sp = Math.hypot(e.vx, e.vy);
    const base = (e.data.speed * this.speedScale * slowMul) || 1;
    e.moving += (Math.min(1, sp / base) - e.moving) * (1 - Math.exp(-dt * 10));
    e.walkPhase += dt * (4 + sp * 0.02) * e.moving;
  }

  updateEnemyAI(e, dt) {
    switch (e.type) {
      case 'spider': this.updateSpiderAI(e, dt); break;
      case 'strange': this.updateStrangeAI(e, dt); break;
      case 'thor': this.updateThorAI(e, dt); break;
      case 'wanda': this.updateWandaAI(e, dt); break;
      case 'reed': this.updateReedAI(e, dt); break;
      case 'mordo': this.updateMordoAI(e, dt); break;
      case 'wong': this.updateWongAI(e, dt); break;
      case 'cap': this.updateCapAI(e, dt); break;
      case 'ironman': this.updateIronManAI(e, dt); break;
      default: break;
    }
  }

  updateSpiderAI(e, dt) {
    const P = this.player;
    const data = e.data;
    const s = this.scale;
    const sp = data.speed * this.speedScale;
    const b = this.bounds;

    e.orbitAngle += e.orbitDir * 1.55 * dt;
    const R = (145 + 16 * Math.sin(e.age * 1.3 + e.phase)) * s;
    let tx = clamp(P.x + Math.cos(e.orbitAngle) * R, b.minX, b.maxX);
    let ty = clamp(P.y + Math.sin(e.orbitAngle) * R * 0.82, b.minY, b.maxY);

    e.dashCdT -= dt;
    if (e.phase2) {
      e.leapCd -= dt;
      if (e.leapCd <= 0 && e.dashT <= 0) {
        // Phase 2: acrobatic leap across the arena with a short dodge window.
        e.leapCd = rand(2.3, 3.3);
        const leapA = Math.atan2(P.y - e.y, P.x - e.x) + (Math.random() < 0.5 ? 1 : -1) * rand(0.9, 1.5);
        e.dashDirX = Math.cos(leapA);
        e.dashDirY = Math.sin(leapA);
        e.dashT = 0.34;
        e.orbitDir *= -1;
        this.vfx.spawnRing(e.x, e.y, { r0: 8 * s, r1: 62 * s, color: '#ff1744', dur: 0.3, width: 5, flat: true });
      }
    }
    if (e.dashT > 0) {
      e.dashT -= dt;
      const leapLen = (e.phase2 ? 300 : 220) * s;
      tx = clamp(e.x + e.dashDirX * leapLen, b.minX, b.maxX);
      ty = clamp(e.y + e.dashDirY * leapLen, b.minY, b.maxY);
    } else if (e.dashCdT <= 0 && !e.phase2) {
      e.dashCdT = rand(2.8, 4.4);
      e.dashT = 0.24;
      e.dashDirX = -Math.sin(e.orbitAngle) * e.orbitDir;
      e.dashDirY = Math.cos(e.orbitAngle) * e.orbitDir;
      e.orbitDir *= -1;
    }

    const dx = tx - e.x;
    const dy = ty - e.y;
    const l = Math.hypot(dx, dy) || 1;
    const spd = sp * (e.dashT > 0 ? (e.phase2 ? 2.4 : 2.0) : 1.0);
    this.steerEnemy(e, (dx / l) * spd, (dy / l) * spd, dt);

    e.fireT -= dt;
    if (e.fireT <= 0) {
      e.fireT = rand(1.45, 2.15) * Math.max(0.7, 1 - (this.wave - 1) * 0.025);
      this.fireWeb(e);
    }
  }

  fireWeb(e) {
    const P = this.player;
    const s = this.scale;
    const es = actorS(e, s);
    const sx = e.x;
    const sy = e.y - 76 * es;
    let dx = P.x - sx;
    let dy = P.y - 92 * actorS(P, s) - sy;
    const d = Math.hypot(dx, dy) || 1;
    const speed = 310 * this.speedScale;
    const lead = Math.min(0.32, d / (speed * 2.4));
    dx += P.vx * lead;
    dy += P.vy * lead;
    const baseAng = Math.atan2(dy, dx);
    // Phase 2: a 3-web fan burst replaces the single shot.
    const fan = e.phase2 ? [-0.32, 0, 0.32] : [0];
    for (const off of fan) {
      const a = baseAng + off;
      this.projectiles.push({
        id: this.nextId++, owner: 'enemy', kind: 'web',
        x: sx, y: sy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        radius: 10 * s, damage: (e.isBoss ? 8 : 6) * this.dmgMult, slow: 1.5, life: 2.8,
        color: '#f5f7fa', srcId: e.id, age: 0,
      });
    }
    this.vfx.spawnSparks(sx, sy, {
      color: '#f5f7fa', count: 3, speed: 140, dir: baseAng, spread: 0.5,
      life: [0.1, 0.2], size: [1.4, 2.2], gravity: 40,
    });
    this.audio.playWeb();
  }

  updateStrangeAI(e, dt) {
    const P = this.player;
    const s = this.scale;
    const data = e.data;
    const b = this.bounds;
    const as = actorS(e, s);
    const ps = actorS(P, s);

    // Sling-Ring Portal: reposition out of corners or on a timer.
    e.portalCd -= dt;
    const nearEdge = e.x < b.minX + 84 * s || e.x > b.maxX - 84 * s || e.y < b.minY + 84 * s || e.y > b.maxY - 84 * s;
    if (!e.beam && e.spawnT <= 0 && (nearEdge || e.portalCd <= 0)) {
      e.portalCd = rand(4.0, 6.2);
      const pa = rand(0, TAU);
      const pR = 290 * s;
      const nx = clamp(P.x + Math.cos(pa) * pR, b.minX + 30 * s, b.maxX - 30 * s);
      const ny = clamp(P.y + Math.sin(pa) * pR * 0.8, b.minY + 30 * s, b.maxY - 30 * s);
      if (Math.hypot(nx - e.x, ny - e.y) > 120 * s) {
        this.vfx.spawnRing(e.x, e.y, { r0: 46 * s, r1: 6 * s, color: '#ffd600', dur: 0.32, width: 5, flat: true, fill: true });
        this.vfx.spawnRing(nx, ny, { r0: 8 * s, r1: 56 * s, color: '#ffd600', dur: 0.36, width: 6, flat: true, fill: true });
        this.vfx.spawnSparks(nx, ny - 80 * s, { color: '#ffd600', count: 8, speed: 220 });
        e.x = nx;
        e.y = ny;
        e.vx = 0;
        e.vy = 0;
        this.audio.playOrb();
      }
    }

    if (e.beam) {
      const b = e.beam;
      b.t += dt;
      const sx = e.x;
      const sy = e.y - 104 * as;
      if (b.t <= b.teleDur - 0.18) {
        b.angle = Math.atan2(P.y - 106 * ps - sy, P.x - sx);
      }
      if (!b.fired && b.t >= b.teleDur) {
        b.fired = true;
        this.audio.playBeamFire();
        this.vfx.spawnRing(sx, sy, { r0: 8 * s, r1: 74 * s, color: '#ffd600', dur: 0.3, width: 5, flat: false, ink: false });
      }
      if (b.t >= b.teleDur + b.activeDur) {
        e.beam = null;
        e.fireT = e.phase2 ? rand(1.55, 2.1) : rand(2.2, 3.0);
      }
      e.vx = 0;
      e.vy = 0;
      e.moving = 0;
      return;
    }

    const dx = P.x - e.x;
    const dy = P.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    let mx = 0;
    let my = 0;
    if (d < 235 * s) { mx = dx / d; my = dy / d; }
    else if (d > 315 * s) { mx = -dx / d; my = -dy / d; }
    else { mx = (-dy / d) * e.orbitDir * 0.75; my = (dx / d) * e.orbitDir * 0.75; }
    this.steerEnemy(e, mx * data.speed * this.speedScale, my * data.speed * this.speedScale, dt);

    e.fireT -= dt;
    if (e.fireT <= 0) {
      const sx = e.x;
      const sy = e.y - 104 * as;
      const angle = Math.atan2(P.y - 106 * ps - sy, P.x - sx);
      e.beam = { t: 0, teleDur: e.phase2 ? 0.66 : 0.82, activeDur: e.phase2 ? 0.36 : 0.32, angle, fired: false, hit: false };
      this.audio.playBeamCharge();
    }
  }

  updateThorAI(e, dt) {
    const P = this.player;
    const data = e.data;
    const s = this.scale;
    const b = this.bounds;
    const dx = P.x - e.x;
    const dy = P.y - e.y;
    const d = Math.hypot(dx, dy) || 1;

    if (e.castT > 0) {
      e.castT -= dt;
      e.vx *= Math.exp(-dt * 10);
      e.vy *= Math.exp(-dt * 10);
      e.moving *= Math.exp(-dt * 10);
      return;
    }

    let mx = 0;
    let my = 0;
    if (d > 155 * s) { mx = dx / d; my = dy / d; }
    this.steerEnemy(e, mx * data.speed * this.speedScale, my * data.speed * this.speedScale, dt);

    // Spinning Mjolnir Boomerang: flies out, slows, then returns to Thor.
    e.hammerCd -= dt;
    if (e.hammerCd <= 0 && d < 560 * s && (e.isBoss || e.phase2 || e.age > 1.4)) {
      e.hammerCd = e.phase2 ? rand(2.6, 3.4) : rand(3.6, 4.8);
      e.castT = 0.24;
      const sx = e.x;
      const sy = e.y - 96 * actorS(e, s);
      const lead = Math.min(0.22, d / 900);
      const ax = P.x + P.vx * lead - sx;
      const ay = (P.y - 96 * actorS(P, s)) + P.vy * lead - sy;
      const al = Math.hypot(ax, ay) || 1;
      const hs = 620 * this.speedScale;
      this.projectiles.push({
        id: this.nextId++, owner: 'enemy', kind: 'hammer',
        x: sx, y: sy, vx: (ax / al) * hs, vy: (ay / al) * hs,
        radius: 17 * s, damage: (e.isBoss ? 16 : 13) * this.dmgMult * (e.phase2 ? 1.15 : 1),
        life: 2.8, srcId: e.id, age: 0, t: 0, spin: 0,
      });
      this.vfx.spawnSparks(sx, sy, { color: '#00e5ff', count: 6, speed: 260, dir: Math.atan2(ay, ax), spread: 1.0 });
      this.audio.playBeamFire();
      return;
    }

    e.fireT -= dt;
    if (e.fireT <= 0) {
      e.fireT = (e.phase2 ? rand(2.4, 3.0) : rand(3.0, 3.9)) * Math.max(0.72, 1 - (this.wave - 1) * 0.02);
      e.castT = 0.45;
      if (e.phase2) {
        // Phase 2: 3-Bolt Chain Thunder tracing Doom's path.
        for (let i = 0; i < 3; i++) {
          const step = 0.26 * (i + 1);
          this.telegraphs.push({
            kind: 'thor',
            x: clamp(P.x + P.vx * step, b.minX, b.maxX),
            y: clamp(P.y + P.vy * step, b.minY, b.maxY),
            radius: 92 * s, t: -(i * 0.2), dur: 0.95, ownerId: e.id, color: '#00e5ff',
          });
        }
      } else {
        this.telegraphs.push({
          kind: 'thor', x: clamp(P.x, b.minX, b.maxX), y: clamp(P.y, b.minY, b.maxY),
          radius: 96 * s * (e.isBoss ? 1.12 : 1), t: 0, dur: 0.96, ownerId: e.id, color: '#00e5ff',
        });
      }
      this.audio.playBeamCharge();
    }
  }

  updateWandaAI(e, dt) {
    const P = this.player;
    const data = e.data;
    const s = this.scale;
    const b = this.bounds;

    e.orbitAngle += e.orbitDir * (1.0 + 0.12 * Math.sin(e.age * 0.8 + e.phase)) * dt;
    const R = (210 + 18 * Math.sin(e.age * 1.1 + e.phase)) * s;
    const tx = clamp(P.x + Math.cos(e.orbitAngle) * R, b.minX, b.maxX);
    const ty = clamp(P.y + Math.sin(e.orbitAngle) * R * 0.82, b.minY, b.maxY);
    const dx = tx - e.x;
    const dy = ty - e.y;
    const l = Math.hypot(dx, dy) || 1;
    this.steerEnemy(e, (dx / l) * data.speed * this.speedScale, (dy / l) * data.speed * this.speedScale, dt);

    // Chaos Hex Zone: a telegraphed crimson circle that drains HP inside.
    e.zoneCd -= dt;
    if (e.zoneCd <= 0 && e.spawnT <= 0) {
      e.zoneCd = e.phase2 ? rand(4.2, 5.4) : rand(5.8, 7.4);
      this.telegraphs.push({
        kind: 'hexZone',
        x: clamp(P.x + P.vx * 0.25, b.minX, b.maxX),
        y: clamp(P.y + P.vy * 0.25, b.minY, b.maxY),
        radius: 116 * s, t: 0, dur: 0.95, ownerId: e.id, color: '#ff2d6f',
      });
      this.audio.playBeamCharge();
    }

    // Phase 2: Telekinetic Reality Pulse + twin crimson orb telegraph.
    if (e.phase2) {
      e.pulseCd -= dt;
      if (e.pulseCd <= 0 && e.spawnT <= 0) {
        e.pulseCd = rand(4.6, 5.6);
        this.realityPulse(e);
      }
    }

    e.fireT -= dt;
    if (e.fireT <= 0) {
      e.fireT = (e.phase2 ? rand(1.35, 1.85) : rand(1.85, 2.45)) * Math.max(0.72, 1 - (this.wave - 1) * 0.02);
      if (e.phase2) {
        this.fireHexOrb(e, -0.26);
        this.fireHexOrb(e, 0.26);
      } else {
        this.fireHexOrb(e, 0);
      }
    }
  }

  fireHexOrb(e, angleOff = 0, sx = null, sy = null) {
    const P = this.player;
    const s = this.scale;
    const px = sx === null ? e.x : sx;
    const py = sy === null ? e.y - 92 * actorS(e, s) : sy;
    const a = Math.atan2(P.y - 104 * actorS(P, s) - py, P.x - px) + angleOff;
    const speed = 165 * this.speedScale;
    this.projectiles.push({
      id: this.nextId++, owner: 'enemy', kind: 'orb',
      x: px, y: py, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      speed, turn: 1.45, radius: 11 * s, damage: (e.isBoss ? 12 : 11) * this.dmgMult, life: 4.8,
      color: '#ff2d6f', srcId: e.id, age: 0, trail: [],
    });
    this.vfx.spawnSparks(px, py, { color: '#ff2d6f', count: 4, speed: 150, dir: a, spread: 0.8, life: [0.12, 0.28], size: [1.6, 2.8] });
    this.audio.playOrb();
  }

  realityPulse(e) {
    const P = this.player;
    const s = this.scale;
    const R = 215 * s;
    const vfx = this.vfx;
    vfx.spawnRing(e.x, e.y, { r0: 12 * s, r1: R * 1.5, color: '#ff2d6f', dur: 0.5, width: 9, flat: true, fill: true });
    vfx.spawnRing(e.x, e.y, { r0: 8 * s, r1: R, color: '#ffd0e0', dur: 0.4, width: 4, flat: true, ink: false });
    vfx.spawnBurst(e.x, e.y - 92 * s, '#ff2d6f', 16, 1.1);
    this.audio.playOrb();
    vfx.addShake(7, 0.3);
    // Rebound Doom's bolts as crimson hex orbs.
    for (const p of this.projectiles) {
      if (p.dead || p.owner !== 'player' || p.kind === 'disc') continue;
      if (Math.hypot(p.x - e.x, p.y - (e.y - 92 * actorS(e, s))) > R) continue;
      p.owner = 'enemy';
      p.kind = 'orb';
      p.ally = null;
      p.color = '#ff2d6f';
      p.damage = 9 * this.dmgMult;
      p.life = 1.9;
      p.turn = 0.9;
      p.srcId = e.id;
      p.age = 0;
      p.trail = [];
      p.hitIds = new Set();
      p.pierceLeft = 0;
      p.speed = Math.min(330 * this.speedScale, Math.max(Math.hypot(p.vx, p.vy) * 0.42, 160 * this.speedScale));
      const pl = Math.hypot(p.vx, p.vy) || 1;
      p.vx = (-p.vx / pl) * p.speed;
      p.vy = (-p.vy / pl) * p.speed;
    }
    // Shove Doom back without damage.
    const dx = P.x - e.x;
    const dy = P.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 190 * s && d > 1) {
      P.recoilVx += (dx / d) * 360;
      P.recoilVy += (dy / d) * 360;
    }
    // Twin crimson orbs are telegraphed, then launched.
    this.telegraphs.push({
      kind: 'hexOrbs', x: e.x, y: e.y - 92 * actorS(e, s), t: 0, dur: 0.55, ownerId: e.id, color: '#ff2d6f',
    });
  }

  updateReedAI(e, dt) {
    const P = this.player;
    const s = this.scale;
    const data = e.data;
    const b = this.bounds;
    const sp = this.speedScale;

    // Frontal guard regenerates one deflect charge at a time.
    if (e.guardCharges < (e.isBoss ? 4 : 2)) {
      e.guardRegenT += dt;
      if (e.guardRegenT >= 1.5) { e.guardCharges += 1; e.guardRegenT = 0; }
    }

    // Phase 2: Spinning Rubber Slam — a telegraphed AoE ring around Reed.
    if (e.phase2) {
      if (e.slamCast > 0) {
        e.slamCast -= dt;
        e.vx *= Math.exp(-dt * 12);
        e.vy *= Math.exp(-dt * 12);
        e.moving *= Math.exp(-dt * 12);
        return;
      }
      e.slamCd -= dt;
      if (e.slamCd <= 0 && !e.lunge) {
        e.slamCd = rand(4.0, 5.0);
        e.slamCast = 0.72;
        this.telegraphs.push({ kind: 'reedSlam', x: e.x, y: e.y, radius: 150 * s, t: 0, dur: 0.72, ownerId: e.id, color: '#e8f0ff' });
        this.audio.playBeamCharge();
        return;
      }
    }

    if (e.lunge) {
      const L = e.lunge;
      if (L.phase === 'windup') {
        L.t += dt;
        e.vx = 0; e.vy = 0; e.moving = 0;
        if (L.t >= L.windup) {
          L.phase = 'active';
          L.t = 0;
          L.travel = 0;
          e.lungeHit = false;
          this.audio.playLunge();
        }
      } else if (L.phase === 'active') {
        L.t += dt;
        const step = L.speed * dt;
        const nx = e.x + L.dirX * step;
        const ny = e.y + L.dirY * step;
        const cx = clamp(nx, b.minX, b.maxX);
        const cy = clamp(ny, b.minY, b.maxY);
        const moved = Math.hypot(cx - e.x, cy - e.y);
        e.x = cx;
        e.y = cy;
        L.travel += moved;
        e.vx = L.dirX * L.speed;
        e.vy = L.dirY * L.speed;
        e.moving = 1;
        e.walkPhase += dt * 24;
        if (!e.lungeHit && Math.hypot(P.x - e.x, P.y - e.y) < 46 * s) {
          e.lungeHit = true;
          this.damagePlayer(17 * this.dmgMult, e.x - L.dirX * 40, e.y - L.dirY * 40, 260);
        }
        if (L.t >= L.activeDur || L.travel >= L.dist || moved < step * 0.2) {
          L.phase = 'recover';
          L.t = 0;
        }
      } else {
        L.t += dt;
        e.vx = 0; e.vy = 0; e.moving = 0;
        if (L.t >= L.recover) {
          e.lunge = null;
          e.fireT = rand(2.0, 2.7);
        }
      }
      return;
    }

    const dx = P.x - e.x;
    const dy = P.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.aimX = dx / d;
    e.aimY = dy / d;

    const desired = 170 * s;
    let mx = 0;
    let my = 0;
    if (d > desired + 28 * s) { mx = dx / d; my = dy / d; }
    else if (d < desired - 28 * s) { mx = -dx / d; my = -dy / d; }
    else { mx = (-dy / d) * e.orbitDir * 0.6; my = (dx / d) * e.orbitDir * 0.6; }
    this.steerEnemy(e, mx * data.speed * this.speedScale, my * data.speed * this.speedScale, dt);

    e.fireT -= dt;
    if (e.fireT <= 0 && d < 270 * s) {
      const dist = clamp(d + 70 * s, 150 * s, 295 * s);
      const dirX = dx / d;
      const dirY = dy / d;
      const dur = 0.18;
      e.lunge = {
        phase: 'windup', t: 0, windup: 0.58, activeDur: dur, recover: 0.55,
        dirX, dirY, speed: Math.min(1150 * sp, dist / dur), dist, travel: 0,
      };
      e.aimX = dirX;
      e.aimY = dirY;
      this.telegraphs.push({
        kind: 'reed', x: e.x, y: e.y, dirX, dirY,
        length: dist, width: 46 * s, t: 0, dur: 0.58, ownerId: e.id, color: '#ff1744',
      });
    }
  }

  /* --------------------- Chapter 2 hero AIs ------------------------- */

  /* --- BARON MORDO: diagonal vault-lunges + Binding Ring runes --- */

  mordoVault(e, P) {
    const s = this.scale;
    const b = this.bounds;
    const dx = P.x - e.x;
    const dy = P.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const dirX = dx / d;
    const dirY = dy / d;
    const want = clamp(d + 60 * s, 170 * s, 360 * s);
    const tx = clamp(e.x + dirX * want, b.minX, b.maxX);
    const ty = clamp(e.y + dirY * want, b.minY, b.maxY);
    const dist = Math.hypot(tx - e.x, ty - e.y);
    const dur = 0.2;
    const windup = e.phase2 ? 0.4 : 0.56;
    e.lunge = {
      phase: 'windup', t: 0, windup, activeDur: dur, recover: 0.5, dirX, dirY,
      speed: Math.min(1100 * this.speedScale, Math.max(dist, 1) / dur), dist, travel: 0, sx: e.x, sy: e.y,
    };
    e.telegraphT = windup;
    e.telegraphColor = '#8ff0c4';
    this.telegraphs.push({ kind: 'mordoVault', x: e.x, y: e.y, dirX, dirY, length: dist, width: 44 * s, t: 0, dur: windup, ownerId: e.id, color: '#8ff0c4' });
    this.audio.playBeamCharge();
  }

  updateMordoAI(e, dt) {
    const P = this.player;
    const s = this.scale;
    const data = e.data;
    if (e.lunge) {
      const L = e.lunge;
      if (L.phase === 'windup') {
        L.t += dt;
        e.vx = 0; e.vy = 0; e.moving = 0;
        if (L.t >= L.windup) {
          L.phase = 'active';
          L.t = 0;
          L.travel = 0;
          e.lungeHit = false;
          e.castT = 0.35;
          this.audio.playLunge();
        }
      } else if (L.phase === 'active') {
        L.t += dt;
        const step = L.speed * dt;
        const nx = clamp(e.x + L.dirX * step, this.bounds.minX, this.bounds.maxX);
        const ny = clamp(e.y + L.dirY * step, this.bounds.minY, this.bounds.maxY);
        L.travel += Math.hypot(nx - e.x, ny - e.y);
        e.x = nx;
        e.y = ny;
        e.vx = L.dirX * L.speed;
        e.vy = L.dirY * L.speed;
        e.moving = 1;
        e.walkPhase += dt * 24;
        if (!e.lungeHit && Math.hypot(P.x - e.x, P.y - e.y) < 48 * s) {
          e.lungeHit = true;
          this.damagePlayer((e.phase2 ? 17 : 15) * this.dmgMult, e.x - L.dirX * 40, e.y - L.dirY * 40, 280);
        }
        if (L.t >= L.activeDur || L.travel >= L.dist || L.travel < step * 0.15) {
          L.phase = 'recover';
          L.t = 0;
        }
      } else {
        L.t += dt;
        e.vx = 0; e.vy = 0; e.moving = 0;
        if (L.t >= L.recover) {
          e.lunge = null;
          if (e.phase2 && e.vaultLeft > 0) {
            // Phase 2: Double Vault-Slam.
            e.vaultLeft -= 1;
            this.mordoVault(e, P);
          } else {
            e.fireT = Math.min(e.fireT > 0 ? e.fireT : 2.2, rand(1.6, 2.2));
          }
        }
      }
      return;
    }

    const dx = P.x - e.x;
    const dy = P.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.aimAngle = Math.atan2(P.y - 96 * actorS(P, s) - (e.y - 100 * actorS(e, s)), dx);
    if (e.castT > 0) e.castT = Math.max(0, e.castT - dt);

    e.slamCd -= dt;
    if (e.slamCd <= 0 && d < 430 * s && d > 90 * s) {
      e.slamCd = e.phase2 ? rand(2.4, 3.0) : rand(3.2, 4.0);
      e.vaultLeft = e.phase2 ? 1 : 0;
      this.mordoVault(e, P);
      return;
    }

    let mx = 0;
    let my = 0;
    if (d > 250 * s) { mx = dx / d; my = dy / d; }
    else if (d < 170 * s) { mx = -dx / d; my = -dy / d; }
    else { mx = (-dy / d) * e.orbitDir * 0.8; my = (dx / d) * e.orbitDir * 0.8; }
    this.steerEnemy(e, mx * data.speed * this.speedScale, my * data.speed * this.speedScale, dt);

    // Binding Ring throw: settles into a rune that slows Dash cooldown recharge.
    e.fireT -= dt;
    if (e.fireT <= 0) {
      e.fireT = e.phase2 ? rand(2.0, 2.6) : rand(2.7, 3.5);
      const as = actorS(e, s);
      const sx = e.x;
      const sy = e.y - 92 * as;
      const aim = Math.atan2(P.y - 92 * actorS(P, s) - sy, P.x - sx);
      const speed = 380 * this.speedScale;
      const offs = e.phase2 ? [-0.26, 0.26] : [0];
      for (const off of offs) {
        this.projectiles.push({
          id: this.nextId++, owner: 'enemy', kind: 'bindingRing',
          x: sx, y: sy, vx: Math.cos(aim + off) * speed, vy: Math.sin(aim + off) * speed,
          radius: 12 * s, damage: 0, life: 3, srcId: e.id, age: 0, t: 0, color: '#ffd600', ringR: 16 * s,
        });
      }
      e.castT = 0.35;
      e.recoilT = 1;
      this.vfx.spawnSparks(sx, sy, { color: '#8ff0c4', count: 5, speed: 200, dir: aim, spread: 0.8 });
      this.audio.playOrb();
    }
  }

  /* --- WONG: Mandala Whip sweeps + Sanctuary Ward domes --- */

  plantWard(e) {
    const s = this.scale;
    const P = this.player;
    const R = (e.phase2 ? 150 : 175) * s;
    const dur = 7.5;
    this.zones = this.zones.filter((z) => !(z.kind === 'ward' && z.ownerId === e.id));
    if (this.zones.length > 9) this.zones.splice(0, this.zones.length - 9);
    const mk = (x, y, follow) => ({
      x, y, r: R, activeR: R, t: 0, dur, kind: 'ward', ownerId: e.id, tickT: 0, seed: this.nextId++, follow,
    });
    if (e.phase2) {
      // Master Wong Phase 2: twin orbiting wards.
      const orbit = 78 * s;
      const base = Math.atan2(P.y - e.y, P.x - e.x);
      this.zones.push(mk(e.x + Math.cos(base) * orbit, e.y + Math.sin(base) * orbit * 0.7, { angle: base, orbit }));
      this.zones.push(mk(e.x + Math.cos(base + Math.PI) * orbit, e.y + Math.sin(base + Math.PI) * orbit * 0.7, { angle: base + Math.PI, orbit }));
    } else {
      const bx = clamp((e.x + P.x) * 0.5, this.bounds.minX + 40 * s, this.bounds.maxX - 40 * s);
      const by = clamp((e.y + P.y) * 0.5, this.bounds.minY + 40 * s, this.bounds.maxY - 40 * s);
      this.zones.push(mk(bx, by, null));
    }
  }

  updateWongAI(e, dt) {
    const P = this.player;
    const s = this.scale;
    const data = e.data;
    const dx = P.x - e.x;
    const dy = P.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.aimAngle = Math.atan2(P.y - 96 * actorS(P, s) - (e.y - 100 * actorS(e, s)), dx);

    // Ward lifetime + re-plant timer.
    if (e.wardT > 0) {
      e.wardT -= dt;
      if (e.wardT <= 0) {
        e.wardUp = false;
        this.zones = this.zones.filter((z) => !(z.kind === 'ward' && z.ownerId === e.id));
        e.wardCd = e.phase2 ? 4.5 : 6.5;
      }
    }
    e.wardCd -= dt;
    if (!e.wardUp && e.wardCd <= 0 && e.spawnT <= 0 && !e.isDecoy) {
      e.wardUp = true;
      e.wardFocus = e.phase2 ? 5 : 3;
      e.wardT = 7.5;
      e.wardCd = 99;
      this.plantWard(e);
      this.audio.playWardChime();
    }

    if (e.castT > 0) {
      e.castT = Math.max(0, e.castT - dt);
      e.vx *= Math.exp(-dt * 9);
      e.vy *= Math.exp(-dt * 9);
      e.moving = 0;
      return;
    }

    let mx = 0;
    let my = 0;
    if (d > 300 * s) { mx = dx / d; my = dy / d; }
    else if (d < 190 * s) { mx = -dx / d; my = -dy / d; }
    else { mx = (-dy / d) * e.orbitDir * 0.6; my = (dx / d) * e.orbitDir * 0.6; }
    this.steerEnemy(e, mx * data.speed * this.speedScale, my * data.speed * this.speedScale, dt);

    e.fireT -= dt;
    if (e.fireT <= 0) {
      e.fireT = e.phase2 ? rand(1.5, 2.0) : rand(2.1, 2.8);
      const as = actorS(e, s);
      const ang = Math.atan2(P.y - 96 * actorS(P, s) - (e.y - 92 * as), P.x - e.x);
      const offs = e.phase2 ? [-0.55, 0, 0.55] : [0];
      for (const off of offs) {
        this.telegraphs.push({
          kind: 'wongWhip', x: e.x, y: e.y - 92 * as, angle: ang + off, radius: 280 * s,
          arc: e.phase2 ? 0.34 : 0.72, t: 0, dur: 0.55, ownerId: e.id, color: '#ffd600',
        });
      }
      e.castT = 0.55;
      e.recoilT = 1;
      e.telegraphT = 0.5;
      e.telegraphColor = '#ffd600';
      this.audio.playWardChime();
    }
  }

  /* --- CAPTAIN AMERICA: Vibranium shield ricochets + Shield Brace --- */

  updateCapAI(e, dt) {
    const P = this.player;
    const s = this.scale;
    const data = e.data;
    const dx = P.x - e.x;
    const dy = P.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.aimAngle = Math.atan2(P.y - 96 * actorS(P, s) - (e.y - 100 * actorS(e, s)), dx);
    if (e.castT > 0) e.castT = Math.max(0, e.castT - dt);

    // Telegraph + Shield Brace: blocks frontal primary bolts.
    e.braceCd -= dt;
    if (e.braceT <= 0 && e.braceCd <= 0 && d < 480 * s && e.spawnT <= 0) {
      e.braceT = e.phase2 ? 1.25 : 1.5;
      e.braceCd = e.phase2 ? rand(3.0, 3.9) : rand(4.6, 6.0);
      e.telegraphT = 0.4;
      e.telegraphColor = '#9fe4ff';
      e.castT = 0.35;
      this.audio.playShieldClang(0.3);
    }

    if (e.braceT <= 0) {
      let mx = 0;
      let my = 0;
      const want = 250 * s;
      if (d > want + 50 * s) { mx = dx / d; my = dy / d; }
      else if (d < want - 50 * s) { mx = -dx / d; my = -dy / d; }
      else { mx = (-dy / d) * e.orbitDir * 0.85; my = (dx / d) * e.orbitDir * 0.85; }
      this.steerEnemy(e, mx * data.speed * this.speedScale, my * data.speed * this.speedScale, dt);
    } else {
      e.vx *= Math.exp(-dt * 10);
      e.vy *= Math.exp(-dt * 10);
      e.moving = 0;
    }

    // Shield throw: ricochets off arena borders, then returns to Cap.
    e.shieldCd -= dt;
    if (e.shieldCd <= 0 && e.shieldOut <= 0 && e.spawnT <= 0 && e.braceT <= 0.3) {
      e.shieldCd = e.phase2 ? rand(1.5, 2.1) : rand(3.4, 4.6);
      e.shieldOut = 2.4;
      e.castT = 0.3;
      e.recoilT = 1;
      const as = actorS(e, s);
      const sx = e.x;
      const sy = e.y - 94 * as;
      const aim = Math.atan2(P.y - 94 * actorS(P, s) - sy, P.x - sx);
      const speed = 560 * this.speedScale;
      const offs = e.phase2 ? [-0.24, 0.24] : [0];
      for (const off of offs) {
        this.projectiles.push({
          id: this.nextId++, owner: 'enemy', kind: 'shield',
          x: sx, y: sy, vx: Math.cos(aim + off) * speed, vy: Math.sin(aim + off) * speed,
          radius: 20 * s, damage: (e.phase2 ? 15 : 13) * this.dmgMult, life: 4.2,
          srcId: e.id, age: 0, t: 0, spin: 0, bouncesLeft: e.phase2 ? 3 : 2, returning: false, color: '#6fd8ff',
        });
      }
      this.vfx.spawnSparks(sx, sy, { color: '#bfefff', count: 6, speed: 240, dir: aim, spread: 0.8 });
      this.audio.playRicochet();
    }
  }

  /* --- IRON MAN: Repulsors, telegraphed missiles, charged Unibeam --- */

  updateIronManAI(e, dt) {
    const P = this.player;
    const s = this.scale;
    const data = e.data;
    const as = actorS(e, s);
    const ps = actorS(P, s);
    const dx = P.x - e.x;
    const dy = P.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.aimAngle = Math.atan2(P.y - 96 * ps - (e.y - 100 * as), dx);

    if (e.castT > 0) e.castT = Math.max(0, e.castT - dt);

    // Unibeam: 0.85s sightline warning, then a blazing cyan-white beam.
    // Phase 2 (Stark Protocol Apex) fires a dual-angle Twin Unibeam.
    if (e.beam) {
      const bm = e.beam;
      bm.t += dt;
      e.vx = 0; e.vy = 0; e.moving = 0;
      const sy = e.y - 104 * as;
      if (bm.t <= bm.teleDur - 0.06) bm.angle = Math.atan2(P.y - 98 * ps - sy, P.x - e.x);
      e.castT = Math.max(0, bm.teleDur - bm.t);
      if (!bm.fired && bm.t >= bm.teleDur) {
        bm.fired = true;
        this.audio.playUnibeamBlast();
        this.vfx.spawnRing(e.x, sy, { r0: 10 * s, r1: 96 * s, color: '#7fe9ff', dur: 0.32, width: 6, flat: false, ink: false });
        this.vfx.addShake(8, 0.25);
      }
      if (bm.fired && bm.t <= bm.teleDur + bm.activeDur) {
        const angs = bm.spread ? [bm.angle - bm.spread, bm.angle + bm.spread] : [bm.angle];
        const len = Math.hypot(this.w, this.h) + 140;
        const bodyY = P.y - 104 * ps;
        for (const a of angs) {
          const ex = e.x + Math.cos(a) * len;
          const ey = sy + Math.sin(a) * len;
          if (distPointSegment(P.x, bodyY, e.x, sy, ex, ey) <= (e.phase2 ? 26 : 22) * s) {
            this.damagePlayer((e.phase2 ? 26 : 22) * this.dmgMult, e.x, sy, 240);
            break;
          }
        }
      }
      if (bm.t >= bm.teleDur + bm.activeDur) {
        e.beam = null;
        e.fireT = e.phase2 ? rand(2.0, 2.6) : rand(2.8, 3.6);
      }
      return;
    }

    // Hovering artillery orbit.
    e.orbitAngle += e.orbitDir * (0.35 + (e.phase2 ? 0.2 : 0)) * dt;
    const R = (300 + 24 * Math.sin(e.age * 0.9 + e.phase)) * s;
    const tx = clamp(P.x + Math.cos(e.orbitAngle) * R, this.bounds.minX, this.bounds.maxX);
    const ty = clamp(P.y + Math.sin(e.orbitAngle) * R * 0.78, this.bounds.minY, this.bounds.maxY);
    const mx = tx - e.x;
    const my = ty - e.y;
    const ml = Math.hypot(mx, my) || 1;
    this.steerEnemy(e, (mx / ml) * data.speed * this.speedScale, (my / ml) * data.speed * this.speedScale, dt);

    // Alternating twin repulsor bolts.
    e.fireT -= dt;
    if (e.fireT <= 0) {
      e.fireT = e.phase2 ? rand(1.1, 1.5) : rand(1.65, 2.25);
      const sy = e.y - 96 * as;
      const hmx = e.x + e.facing * 22 * as;
      const aim = Math.atan2(P.y - 96 * ps - sy, P.x - hmx);
      const speed = 440 * this.speedScale;
      const offs = e.phase2 ? [-0.16, 0, 0.16] : [-0.09, 0.09];
      for (const off of offs) {
        this.projectiles.push({
          id: this.nextId++, owner: 'enemy', kind: 'repulsor',
          x: hmx, y: sy, vx: Math.cos(aim + off) * speed, vy: Math.sin(aim + off) * speed,
          radius: 9 * s, damage: (e.isBoss ? 11 : 9) * this.dmgMult, life: 3.2,
          color: e.phase2 ? '#ffb347' : '#7fe9ff', srcId: e.id, age: 0,
        });
      }
      e.recoilT = 1;
      e.castT = 0.2;
      this.vfx.spawnSparks(hmx, sy, { color: '#bff4ff', count: 4, speed: 220, dir: aim, spread: 0.6 });
      this.audio.playOrb();
    }

    // Telegraphed Micro-Missile impact circles (stamp scorch decals).
    e.missileCd -= dt;
    if (e.missileCd <= 0 && e.spawnT <= 0) {
      e.missileCd = e.phase2 ? rand(2.6, 3.4) : rand(3.6, 4.8);
      const n = e.phase2 ? 6 : 3;
      const base = Math.atan2(P.y - e.y, P.x - e.x);
      for (let i = 0; i < n; i++) {
        let px;
        let py;
        if (!e.phase2 && i === 0) {
          px = clamp(P.x + P.vx * 0.22, this.bounds.minX, this.bounds.maxX);
          py = clamp(P.y + P.vy * 0.22, this.bounds.minY, this.bounds.maxY);
        } else if (e.phase2) {
          // Concentric salvo: inner ring of 6 around Doom, then staggered outer.
          const ang = base + i * TAU / n;
          const rr = (i % 2 === 0 ? 70 : 148) * s;
          px = clamp(P.x + Math.cos(ang) * rr, this.bounds.minX, this.bounds.maxX);
          py = clamp(P.y + Math.sin(ang) * rr * 0.8, this.bounds.minY, this.bounds.maxY);
        } else {
          const ang = base + (i - 1) * 0.42;
          px = clamp(P.x + Math.cos(ang) * 120 * s, this.bounds.minX, this.bounds.maxX);
          py = clamp(P.y + Math.sin(ang) * 96 * s, this.bounds.minY, this.bounds.maxY);
        }
        this.telegraphs.push({
          kind: 'missile', x: px, y: py, radius: (e.phase2 ? 72 : 84) * s, t: 0, dur: 0.95 + i * 0.04,
          ownerId: e.id, color: '#ff5a3c',
        });
      }
      this.audio.playBeamCharge();
    }

    // Charged Unibeam.
    e.unibeamCd -= dt;
    if (e.unibeamCd <= 0 && e.spawnT <= 0) {
      e.unibeamCd = e.phase2 ? rand(4.4, 5.4) : rand(6.2, 7.8);
      const sy = e.y - 104 * as;
      const angle = Math.atan2(P.y - 98 * ps - sy, P.x - e.x);
      e.beam = {
        t: 0, teleDur: 0.85, activeDur: e.phase2 ? 0.6 : 0.5, angle, fired: false, hit: false,
        kind: 'unibeam', spread: e.phase2 ? 0.24 : 0, color: e.phase2 ? '#ffb347' : '#7fe9ff',
      };
      e.telegraphT = 0.85;
      e.telegraphColor = '#7fe9ff';
      this.audio.playUnibeamCharge();
    }
  }

  /* ------------------------------ telegraphs -------------------------- */

  updateTelegraphs(dt) {
    if (!this.telegraphs.length) return;
    for (const tg of this.telegraphs) {
      if (tg.done) continue;
      tg.t += dt;
      if (tg.t >= tg.dur) {
        tg.done = true;
        if (tg.kind === 'thor') this.resolveThorStrike(tg);
        else if (tg.kind === 'reedSlam') this.resolveReedSlam(tg);
        else if (tg.kind === 'hexZone') this.spawnHexZone(tg);
        else if (tg.kind === 'hexOrbs') this.resolveHexOrbs(tg);
        else if (tg.kind === 'wongWhip') this.resolveWongWhip(tg);
        else if (tg.kind === 'missile') this.resolveMissile(tg);
      }
    }
    this.telegraphs = this.telegraphs.filter((tg) => !tg.done);
  }

  resolveReedSlam(tg) {
    const s = this.scale;
    const vfx = this.vfx;
    const R = tg.radius;
    vfx.spawnRing(tg.x, tg.y, { r0: 16 * s, r1: R * 1.35, color: '#e8f0ff', dur: 0.48, width: 10, flat: true, fill: true });
    vfx.spawnRing(tg.x, tg.y, { r0: 10 * s, r1: R * 0.9, color: '#00e5ff', dur: 0.36, width: 5, flat: true, ink: false });
    vfx.spawnBurst(tg.x, tg.y - 30 * s, '#e8f0ff', 20, 1.15);
    vfx.spawnSmoke(tg.x, tg.y - 10 * s, { count: 5, size: 15 });
    this.renderer.addScorch(tg.x, tg.y, R * 0.36, { seed: this.nextId++ });
    vfx.addShake(9, 0.3);
    this.audio.playLunge();
    if (Math.hypot(this.player.x - tg.x, this.player.y - tg.y) <= R) {
      this.damagePlayer(22 * this.dmgMult, tg.x, tg.y, 340);
    }
  }

  resolveWongWhip(tg) {
    const s = this.scale;
    const P = this.player;
    const vfx = this.vfx;
    const as = actorS(P, s);
    const dx = P.x - tg.x;
    const dy = (P.y - 90 * as) - tg.y;
    const d = Math.hypot(dx, dy);
    // Golden sweeping arc VFX.
    for (let i = -2; i <= 2; i++) {
      const a2 = tg.angle + i * (tg.arc * 0.42);
      vfx.spawnSparks(tg.x + Math.cos(a2) * tg.radius * 0.55, tg.y + Math.sin(a2) * tg.radius * 0.55, {
        color: '#ffd600', count: 2, speed: 300, dir: a2, spread: 0.3, life: [0.14, 0.3], gravity: 0,
      });
    }
    if (d > 0 && d <= tg.radius) {
      let da = Math.atan2(dy, dx) - tg.angle;
      while (da > Math.PI) da -= TAU;
      while (da < -Math.PI) da += TAU;
      if (Math.abs(da) <= tg.arc) {
        this.damagePlayer(15 * this.dmgMult, tg.x, tg.y, 220);
      }
    }
  }

  resolveMissile(tg) {
    const s = this.scale;
    const vfx = this.vfx;
    vfx.spawnRing(tg.x, tg.y, { r0: 12 * s, r1: tg.radius * 1.15, color: '#ff5a3c', dur: 0.42, width: 9, flat: true, fill: true });
    vfx.spawnRing(tg.x, tg.y, { r0: 8 * s, r1: tg.radius * 0.7, color: '#ffd08a', dur: 0.32, width: 4, flat: true, ink: false });
    vfx.spawnBurst(tg.x, tg.y - 20 * s, '#ff5a3c', 16, 1.1);
    vfx.spawnSmoke(tg.x, tg.y - 16 * s, { count: 4, size: 13 });
    this.renderer.addScorch(tg.x, tg.y, 50 * s, { seed: this.nextId++ });
    vfx.addShake(7, 0.26);
    this.audio.playKill();
    if (Math.hypot(this.player.x - tg.x, this.player.y - tg.y) <= tg.radius) {
      this.damagePlayer(16 * this.dmgMult, tg.x, tg.y, 260);
    }
  }

  spawnHexZone(tg) {
    const owner = this.enemies.find((e) => e.id === tg.ownerId && !e.dead);
    if (!owner) return;
    if (this.zones.length >= 4) this.zones.shift();
    this.zones.push({ x: tg.x, y: tg.y, r: tg.radius, t: 0, dur: 3.1, ownerId: tg.ownerId, tickT: 0, seed: this.nextId++ });
    this.vfx.spawnRing(tg.x, tg.y, { r0: tg.radius * 0.2, r1: tg.radius * 1.08, color: '#ff2d6f', dur: 0.4, width: 6, flat: true });
    this.audio.playOrb();
  }

  updateZones(dt) {
    if (!this.zones.length) return;
    const P = this.player;
    const s = this.scale;
    for (const z of this.zones) {
      z.t += dt;
      // Orbiting wards (Master Wong Phase 2) follow their caster.
      if (z.follow) {
        const owner = this.enemies.find((e) => e.id === z.ownerId && !e.dead);
        if (owner) {
          const a = z.follow.angle + this.time * 0.9;
          z.x = owner.x + Math.cos(a) * z.follow.orbit;
          z.y = owner.y + Math.sin(a) * z.follow.orbit * 0.6;
        }
      }
      // Expand in, hold, then shrink away (wards stay large until they expire).
      let k = 1;
      if (z.kind === 'ward') k = Math.min(1, z.t / 0.3) * Math.min(1, Math.max(0.2, (z.dur - z.t) / 0.5));
      else if (z.t < 0.3) k = z.t / 0.3;
      else if (z.t > z.dur - 0.7) k = Math.max(0, (z.dur - z.t) / 0.7);
      if (z.kind === 'ward') z.activeR = z.r * (0.35 + 0.65 * Math.min(1, k));
      else z.activeR = z.r * (0.55 + 0.45 * k);
      // Wards and Binding-Rune zones do not hurt Doom; they alter hero/dash rules.
      if (z.kind === 'ward' || z.kind === 'dashSlow') continue;
      if (k <= 0.05) continue;
      z.tickT -= dt;
      if (z.tickT <= 0) {
        z.tickT = 0.45;
        if (Math.hypot(P.x - z.x, (P.y - z.y) / 0.72) <= z.activeR) {
          const hit = this.damagePlayer(7 * this.dmgMult, z.x, z.y, 50);
          if (hit) {
            this.vfx.spawnSparks(P.x, P.y - 80 * s, { color: '#ff2d6f', count: 6, speed: 200 });
          }
        }
      }
    }
    this.zones = this.zones.filter((z) => z.t < z.dur);
  }

  resolveHexOrbs(tg) {
    const owner = this.enemies.find((e) => e.id === tg.ownerId && !e.dead);
    if (!owner) return;
    const s = this.scale;
    const os = actorS(owner, s);
    this.fireHexOrb(owner, -0.2, owner.x - 78 * os, owner.y - 118 * os);
    this.fireHexOrb(owner, 0.2, owner.x + 78 * os, owner.y - 118 * os);
    this.vfx.spawnRing(owner.x, owner.y - 92 * os, { r0: 14 * s, r1: 92 * s, color: '#ff2d6f', dur: 0.36, width: 5, flat: false, ink: false });
  }

  updateDetonations(dt) {
    if (!this.detonations.length) return;
    const s = this.scale;
    for (const d of this.detonations) {
      d.t -= dt;
      if (d.t > 0 || d.done) continue;
      d.done = true;
      const vfx = this.vfx;
      vfx.spawnRing(d.x, d.y, { r0: 14 * s, r1: d.r * 1.12, color: '#ff1744', dur: 0.46, width: 9, flat: true, fill: true });
      vfx.spawnRing(d.x, d.y, { r0: 8 * s, r1: d.r * 0.7, color: '#ffd600', dur: 0.34, width: 5, flat: true, ink: false });
      vfx.spawnBurst(d.x, d.y - 40 * s, '#ff1744', 22, 1.2);
      vfx.spawnSmoke(d.x, d.y - 20 * s, { count: 6, size: 16 });
      this.renderer.addScorch(d.x, d.y, 54 * s, { seed: this.nextId++ });
      vfx.addShake(8, 0.3);
      this.audio.playKill();
      if (this.state !== 'playing') continue;
      for (const e of [...this.enemies]) {
        if (e.dead || e.spawnT > 0.25) continue;
        const dx = e.x - d.x;
        const dy = e.y - d.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= d.r) {
          const l = dist || 1;
          this.hurtEnemy(e, 30 * this.heroDmg, dx / l, dy / l, { knock: 320, shock: true, detonated: true });
        }
      }
    }
    this.detonations = this.detonations.filter((d) => !d.done);
  }

  /** Boss Phase 2: comic banner, hit-stop, aura shift and a new attack pattern. */
  enterBossPhase2(e) {
    const s = this.scale;
    const vfx = this.vfx;
    const col = e.data.color;
    e.phase2 = true;
    const isOver = e.type === 'ironman';
    const title = isOver ? 'OVERDRIVE PROTOCOL!' : 'SECOND WIND!';
    e.phase2Tag = isOver ? 'PHASE 2 // OVERDRIVE PROTOCOL' : 'PHASE 2 // SECOND WIND';
    if (this.callbacks.onBanner) this.callbacks.onBanner(title, `${e.name} // PHASE 2`, { boss: true });
    vfx.spawnWord('PHASE 2!', {
      x: e.x, y: Math.max(150 * vfx.uiScale, e.y - 240 * s),
      color: '#ff4d6d', size: 54 * vfx.uiScale,
    });
    vfx.hitStop(60);
    vfx.flashScreen(col, 0.3, 0.4);
    vfx.addShake(13, 0.5);
    vfx.spawnRing(e.x, e.y, { r0: 16 * s, r1: 270 * s, color: '#ffd600', dur: 0.62, width: 10, flat: true, fill: true });
    vfx.spawnRing(e.x, e.y, { r0: 10 * s, r1: 190 * s, color: col, dur: 0.5, width: 7, flat: true });
    vfx.spawnBurst(e.x, e.y - 100 * s, col, 26, 1.3);
    vfx.spawnSmoke(e.x, e.y - 40 * s, { count: 6, size: 16 });
    this.audio.playWave();
    haptic([25, 20, 45]); // boss Phase 2 buzz

    if (e.type === 'strange') this.spawnMirrorDecoys(e);
    else if (e.type === 'spider') e.fireT = 0.3;
    else if (e.type === 'reed') { e.slamCd = 0.7; e.fireT = 0.8; }
    else if (e.type === 'thor') e.fireT = 0.5;
    else if (e.type === 'wanda') { e.pulseCd = 0.8; e.zoneCd = 1.2; }
    else if (e.type === 'mordo') { e.vaultLeft = 2; e.fireT = 0.5; }
    else if (e.type === 'wong') { e.wardUp = false; e.wardCd = 0.35; e.fireT = 0.6; e.castT = 0; }
    else if (e.type === 'cap') { e.shieldCd = 0.45; e.braceCd = 0.7; }
    else if (e.type === 'ironman') { e.fireT = 0.65; e.missileCd = 0.75; }
  }

  spawnMirrorDecoys(e) {
    const s = this.scale;
    const b = this.bounds;
    for (let i = 0; i < 2; i++) {
      const ang = (i === 0 ? 0.7 : 2.5) + rand(-0.25, 0.25);
      const pos = {
        x: clamp(e.x + Math.cos(ang) * 230 * s, b.minX + 30 * s, b.maxX - 30 * s),
        y: clamp(e.y + Math.sin(ang) * 170 * s, b.minY + 30 * s, b.maxY - 30 * s),
      };
      this.spawnEnemy('strange', { pos, decoyOf: e.id, decoyHp: e.maxHp * 0.22 });
    }
  }

  resolveThorStrike(tg) {
    const s = this.scale;
    const x = tg.x;
    const y = tg.y;
    const R = tg.radius;
    const vfx = this.vfx;

    vfx.spawnBolt(x + rand(-22, 22) * s, Math.max(-40, y - 430 * s), x, y - 4 * s, { color: '#00e5ff', life: 0.3, width: 6, jag: 24 * s });
    vfx.spawnBolt(x + rand(-40, 40) * s, y - 300 * s, x, y - 4 * s, { color: '#d9f8ff', life: 0.24, width: 3, jag: 18 * s });
    vfx.spawnRing(x, y, { r0: 10 * s, r1: R * 1.2, color: '#00e5ff', dur: 0.48, width: 8, flat: true, fill: true });
    vfx.spawnRing(x, y, { r0: 6 * s, r1: R * 0.7, color: '#ff1744', dur: 0.34, width: 4, flat: true, ink: false });
    vfx.spawnBurst(x, y - 50 * s, '#00e5ff', 18, 1.1);
    vfx.spawnSmoke(x, y - 20 * s, { count: 5, size: 13 });
    this.renderer.addScorch(x, y, R * 0.46, { seed: this.nextId++ });
    vfx.addShake(9, 0.3, 0, 0.3);
    this.audio.playThunder();

    if (Math.hypot(this.player.x - x, this.player.y - y) <= R) {
      this.damagePlayer(24 * this.dmgMult, x, y, 280);
    }
  }

  /* ------------------------------ projectiles ------------------------- */

  nearestEnemy(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  deflectProjectile(p) {
    const P = this.player;
    const s = this.scale;
    const target = this.nearestEnemy(p.x, p.y);
    let dx;
    let dy;
    if (target) {
      dx = target.x - p.x;
      dy = (target.y - target.data.bodyOffset * actorS(target, s)) - p.y;
    } else {
      dx = -p.vx;
      dy = -p.vy;
    }
    const l = Math.hypot(dx, dy) || 1;
    const speed = Math.max(570 * this.speedScale, Math.hypot(p.vx, p.vy) * 1.2);
    p.vx = (dx / l) * speed;
    p.vy = (dy / l) * speed;
    p.owner = 'player';
    p.kind = (p.kind === 'orb' || p.kind === 'repulsor' || p.kind === 'shield') ? 'orb' : 'web';
    p.damage = (p.kind === 'orb' ? 18 : 12) * this.heroDmg;
    p.life = 2.2;
    p.color = p.kind === 'orb' ? '#e8f0ff' : '#00e5ff';
    p.srcId = null;
    p.hitIds = new Set();
    p.pierceLeft = 0;
    p.turn = 0;
    p.age = 0;
    p.trail = [];
    p.dodgedDashId = null;

    this.vfx.spawnRing(p.x, p.y, { r0: 4 * s, r1: 46 * s, color: '#e8f0ff', dur: 0.26, width: 3, flat: false, ink: false });
    this.vfx.spawnSparks(p.x, p.y, { color: '#e8f0ff', count: 7, speed: 280 });
    this.audio.playDeflect();
    this.vfx.addShake(2, 0.1);
  }

  tryReedDeflect(e, p) {
    if (e.type !== 'reed' || e.guardCharges <= 0) return false;
    const s = this.scale;
    const vx = p.x - e.x;
    const vy = p.y - (e.y - 96 * actorS(e, s));
    const l = Math.hypot(vx, vy) || 1;
    const dot = (vx / l) * e.aimX + (vy / l) * e.aimY;
    if (dot < 0.42) return false;

    e.guardCharges -= 1;
    e.guardRegenT = 0;
    p.dead = true;
    this.vfx.spawnSparks(p.x, p.y, {
      color: '#e8f0ff', count: 9, speed: 280, dir: Math.atan2(-p.vy, -p.vx), spread: 1.5,
    });
    this.vfx.spawnRing(p.x, p.y, { r0: 4 * s, r1: 38 * s, color: '#00e5ff', dur: 0.22, width: 3, flat: false, ink: false });
    this.vfx.spawnShards(p.x, p.y, { colors: ['#e8f0ff', '#00e5ff'], count: 4, speed: 230, life: [0.2, 0.4] });
    this.audio.playDeflect();
    this.vfx.addShake(1.5, 0.08);
    return true;
  }

  /** Mordo's Binding Ring settles into a 5s Dash-recharge rune zone. */
  settleBindingRing(p) {
    if (p.settled) return;
    p.settled = true;
    const s = this.scale;
    const x = clamp(p.x, this.bounds.minX + 20 * s, this.bounds.maxX - 20 * s);
    const y = clamp(p.y, this.bounds.minY + 20 * s, this.bounds.maxY - 20 * s);
    if (this.zones.length > 9) this.zones.splice(0, this.zones.length - 9);
    this.zones.push({ x, y, r: 118 * s, t: 0, dur: 5.0, kind: 'dashSlow', ownerId: p.srcId, tickT: 0, seed: this.nextId++ });
    this.vfx.spawnRing(x, y, { r0: 14 * s, r1: 118 * s, color: '#ffd600', dur: 0.44, width: 6, flat: true });
    this.vfx.spawnRing(x, y, { r0: 8 * s, r1: 82 * s, color: '#8ff0c4', dur: 0.34, width: 3, flat: true, ink: false });
    this.vfx.spawnSparks(x, y, { color: '#ffd600', count: 8, speed: 220, gravity: 0 });
    this.audio.playWardChime();
  }

  /** Captain America's Shield Brace blocks frontal primary bolts (flank or dash past). */
  tryCapBlock(e, p) {
    if (e.type !== 'cap' || e.braceT <= 0) return false;
    const s = this.scale;
    const ecx = e.x;
    const ecy = e.y - 98 * actorS(e, s);
    const vx = p.x - ecx;
    const vy = p.y - ecy;
    const l = Math.hypot(vx, vy) || 1;
    const dot = (vx / l) * Math.cos(e.aimAngle || 0) + (vy / l) * Math.sin(e.aimAngle || 0);
    if (dot < 0.3) return false;
    p.dead = true;
    this.vfx.spawnSparks(p.x, p.y, { color: '#d6f4ff', count: 9, speed: 300, dir: Math.atan2(-p.vy, -p.vx), spread: 1.5 });
    this.vfx.spawnRing(p.x, p.y, { r0: 4 * s, r1: 40 * s, color: '#6fd8ff', dur: 0.22, width: 3, flat: false, ink: false });
    this.audio.playShieldClang(0.7);
    if (this.time - (this.lastDeflectWordT || -9) > 0.6) {
      this.lastDeflectWordT = this.time;
      this.vfx.spawnWord('DEFLECTED!', { x: e.x, y: Math.max(150, e.y - 200 * s), color: '#6fd8ff', size: 42 * this.vfx.uiScale, life: 0.75 });
    }
    return true;
  }

  updateProjectiles(dt) {
    const P = this.player;
    const s = this.scale;
    const w = this.w;
    const h = this.h;
    if (!this.projectiles.length) return;

    // Homing chaos orbs + trails.
    for (const p of this.projectiles) {
      if (p.dead) continue;
      p.age += dt;
      if (p.kind === 'hammer') continue;
      if (p.owner === 'enemy' && p.kind === 'orb') {
        if (p.age > 0.22) {
          const want = Math.atan2(P.y - 104 * actorS(P, s) - p.y, P.x - p.x);
          let cur = Math.atan2(p.vy, p.vx);
          let diff = want - cur;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          cur += clamp(diff, -p.turn * dt, p.turn * dt);
          p.vx = Math.cos(cur) * p.speed;
          p.vy = Math.sin(cur) * p.speed;
        }
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 9) p.trail.shift();
      }
    }

    // Move.
    for (const p of this.projectiles) {
      if (p.dead) continue;
      if (p.kind === 'hammer') continue;

      // Ricocheting shields (Cap's vibranium shield + Doom's stolen throw).
      if (p.kind === 'shield' || p.kind === 'vibShield') {
        p.spin = (p.spin || 0) + dt * 16;
        p.life -= dt;
        let nx = p.x + p.vx * dt;
        let ny = p.y + p.vy * dt;
        const bb = this.bounds;
        let bounced = false;
        if (nx < bb.minX + p.radius) { nx = bb.minX + p.radius; p.vx = Math.abs(p.vx); bounced = true; }
        else if (nx > bb.maxX - p.radius) { nx = bb.maxX - p.radius; p.vx = -Math.abs(p.vx); bounced = true; }
        if (ny < bb.minY + p.radius) { ny = bb.minY + p.radius; p.vy = Math.abs(p.vy); bounced = true; }
        else if (ny > bb.maxY - p.radius) { ny = bb.maxY - p.radius; p.vy = -Math.abs(p.vy); bounced = true; }
        p.x = nx;
        p.y = ny;
        if (bounced) {
          this.vfx.spawnSparks(p.x, p.y, { color: p.kind === 'vibShield' ? '#bfefff' : '#9fe4ff', count: 7, speed: 260 });
          this.vfx.spawnRing(p.x, p.y, { r0: 4 * s, r1: 36 * s, color: '#9fe4ff', dur: 0.22, width: 3, flat: false, ink: false });
          this.audio.playRicochet();
          p.bouncesLeft -= 1;
          if (p.kind === 'vibShield') {
            this.vfx.spawnWord('RICOCHET!', { x: p.x, y: Math.max(150, p.y - 40 * s), color: '#6fd8ff', size: 40 * this.vfx.uiScale, life: 0.6 });
            if (p.bouncesLeft <= 0) { p.dead = true; continue; }
          } else if (!p.returning && p.bouncesLeft <= 0) {
            p.returning = true;
          }
        }
        if (p.kind === 'shield' && p.returning) {
          const owner = this.enemies.find((en) => en.id === p.srcId && !en.dead);
          if (!owner) { p.dead = true; continue; }
          const tx = owner.x;
          const ty = owner.y - 94 * actorS(owner, s);
          const ddx = tx - p.x;
          const ddy = ty - p.y;
          const dl = Math.hypot(ddx, ddy) || 1;
          const hs = 760 * this.speedScale;
          p.vx += ((ddx / dl) * hs - p.vx) * Math.min(1, dt * 10);
          p.vy += ((ddy / dl) * hs - p.vy) * Math.min(1, dt * 10);
          if (dl < 42 * s) p.dead = true;
        }
        if (p.life <= 0) p.dead = true;
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      // Mordo's Binding Ring flies out, then settles into a Dash-recharge rune.
      if (p.kind === 'bindingRing') {
        p.t = (p.t || 0) + dt;
        const bb = this.bounds;
        const hitEdge = p.x < bb.minX + 8 || p.x > bb.maxX - 8 || p.y < bb.minY + 8 || p.y > bb.maxY - 8;
        if (p.t >= 0.62 || hitEdge || p.life <= 0) {
          p.dead = true;
          this.settleBindingRing(p);
        }
        continue;
      }

      if (p.life <= 0 || p.x < -90 || p.x > w + 90 || p.y < -120 || p.y > h + 110) p.dead = true;
    }

    // Spinning Mjolnir boomerangs: fly out, slow down, then return to Thor.
    for (const p of this.projectiles) {
      if (p.dead || p.kind !== 'hammer') continue;
      p.t = (p.t || 0) + dt;
      p.spin = (p.spin || 0) + dt * 24;
      p.life -= dt;
      if (p.life <= 0 || p.x < -110 || p.x > w + 110 || p.y < -140 || p.y > h + 130) { p.dead = true; continue; }
      if (p.t < 0.58) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const dampOut = Math.exp(-dt * 1.7);
        p.vx *= dampOut;
        p.vy *= dampOut;
      } else {
        const owner = this.enemies.find((en) => en.id === p.srcId && !en.dead);
        if (!owner) { p.dead = true; continue; }
        const tx = owner.x;
        const ty = owner.y - 92 * actorS(owner, s);
        const dx = tx - p.x;
        const dy = ty - p.y;
        const l = Math.hypot(dx, dy) || 1;
        const sp = Math.min(760 * this.speedScale, 320 + (p.t - 0.58) * 1500);
        p.x += (dx / l) * sp * dt;
        p.y += (dy / l) * sp * dt;
        if (l < 40 * s) p.dead = true;
      }
    }

    // Elastic Guard: deflect projectiles back at heroes.
    if (P.guardT > 0) {
      const gy = P.y - 82 * actorS(P, s);
      const gr = 64 * s;
      for (const p of this.projectiles) {
        if (p.dead || p.owner !== 'enemy') continue;
        if (Math.hypot(p.x - P.x, p.y - gy) <= gr + p.radius) this.deflectProjectile(p);
      }
    }

    // Player projectiles vs enemies.
    for (const p of this.projectiles) {
      if (p.dead || p.owner !== 'player') continue;
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0.25) continue;
        if (p.hitIds && p.hitIds.has(e.id)) continue;
        const ecx = e.x;
        const es = actorS(e, s);
        const ecy = e.y - e.data.bodyOffset * es;
        if (!ellipseHit(ecx, ecy, e.data.bodyRX * es, e.data.bodyRY * es, p.x, p.y, p.radius)) continue;

        if (e.type === 'reed' && this.tryReedDeflect(e, p)) break;
        if (e.type === 'cap' && e.braceT > 0 && p.kind !== 'disc' && p.kind !== 'vibShield') {
          if (this.tryCapBlock(e, p)) break;
        }

        p.hitIds.add(e.id);
        const sp = Math.hypot(p.vx, p.vy) || 1;
        const dx = p.vx / sp;
        const dy = p.vy / sp;
        this.vfx.spawnSparks(p.x, p.y, {
          color: p.color, count: p.kind === 'disc' ? 5 : 4, speed: 230, dir: Math.atan2(-p.vy, -p.vx), spread: 1.6,
          life: [0.1, 0.26], size: [1.4, 2.6], gravity: 100,
        });
        this.hurtEnemy(e, p.damage, dx, dy, { knock: p.kind === 'disc' ? 150 : 70 });

        // VIBRANIUM RICOCHET: each enemy hit spends one of the 5 ricochets.
        if (p.kind === 'vibShield') {
          p.bouncesLeft -= 1;
          this.vfx.spawnRing(p.x, p.y, { r0: 6 * s, r1: 58 * s, color: '#6fd8ff', dur: 0.24, width: 4, flat: false, ink: false });
          this.vfx.spawnWord('RICOCHET!', { x: p.x, y: Math.max(150, p.y - 46 * s), color: '#6fd8ff', size: 40 * this.vfx.uiScale, life: 0.6 });
          this.audio.playRicochet();
          if (p.bouncesLeft <= 0) { p.dead = true; break; }
        }

        // Coven Witch hex bolts slow and mark heroes, opening them up to Siphon.
        if (p.kind === 'hexBolt' && !e.dead) {
          e.slowT = Math.max(e.slowT || 0, p.slow || 2.4);
          e.markT = Math.max(e.markT || 0, p.mark || 4.6);
          this.vfx.spawnRing(e.x, e.y - 70 * s, { r0: 6 * s, r1: 44 * s, color: '#b388ff', dur: 0.3, width: 3, flat: false, ink: false });
        }

        if (p.pierceLeft > 0) {
          if (Number.isFinite(p.pierceLeft)) p.pierceLeft -= 1;
        } else {
          p.dead = true;
          break;
        }
      }
    }

    // Enemy projectiles vs Doom.
    for (const p of this.projectiles) {
      if (p.dead || p.owner !== 'enemy') continue;
      const ps = actorS(P, s);
      const bodyCy = P.y - BODY.doom.offset * ps;
      if (p.kind === 'bindingRing') continue;

      // SANCTUARY WARD: Doom's golden aura deletes incoming projectiles.
      if (P.wardT > 0 && Math.hypot(p.x - P.x, p.y - bodyCy) <= 116 * s + p.radius) {
        p.dead = true;
        this.vfx.spawnSparks(p.x, p.y, { color: '#ffe57f', count: 6, speed: 240 });
        this.audio.playWardChime(0.4);
        if (this.time - (this.lastWardWordT || -9) > 0.7) {
          this.lastWardWordT = this.time;
          this.vfx.spawnWord('DEFLECTED!', { x: P.x, y: Math.max(150, P.y - 210 * s), color: '#ffd600', size: 42 * this.vfx.uiScale, life: 0.7 });
        }
        continue;
      }

      if (P.dashT > 0) {
        // Close dash dodge: show the comic word once per close call.
        if (p.dodgedDashId !== P.dashId && Math.hypot(p.x - P.x, p.y - bodyCy) < 54 * s) {
          p.dodgedDashId = P.dashId;
          if (this.time - P.lastDodgeWordT > 0.35) {
            P.lastDodgeWordT = this.time;
            this.vfx.spawnWord('PATHETIC!', {
              x: P.x + P.facing * 34 * s,
              y: Math.max(145, P.y - 220 * s),
              color: '#00e676', size: 46 * this.vfx.uiScale,
            });
            this.audio.playDeflect();
          }
        }
        continue;
      }
      if (P.invulnT > 0) continue;
      if (!ellipseHit(P.x, bodyCy, BODY.doom.rx * ps, BODY.doom.ry * ps, p.x, p.y, p.radius)) continue;

      if (p.kind !== 'hammer') p.dead = true;
      if (p.kind === 'web') {
        const hit = this.damagePlayer(p.damage, p.x, p.y, 90);
        if (hit) {
          P.slowT = Math.max(P.slowT, p.slow || 1.5);
          this.vfx.spawnSparks(p.x, p.y, { color: '#f5f7fa', count: 8, speed: 220 });
        }
      } else if (p.kind === 'hammer') {
        const hit = this.damagePlayer(p.damage, p.x, p.y, 280);
        if (hit) this.vfx.spawnSparks(p.x, p.y, { color: '#00e5ff', count: 10, speed: 300 });
      } else {
        const hit = this.damagePlayer(p.damage, p.x, p.y, 170);
        if (hit) this.vfx.spawnBurst(p.x, p.y, '#ff2d6f', 10, 1.05);
      }
    }

    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  /* ------------------------------ damage / kills ---------------------- */

  removeOwnedAttacks(ownerId) {
    this.telegraphs = this.telegraphs.filter((tg) => tg.ownerId !== ownerId);
    this.zones = this.zones.filter((z) => z.ownerId !== ownerId);
  }

  /** True when a hero stands inside a live Sanctuary Ward dome. */
  enemyInWard(e) {
    for (const z of this.zones) {
      if (z.kind !== 'ward') continue;
      const owner = this.enemies.find((en) => en.id === z.ownerId && !en.dead);
      if (!owner) continue;
      const r = z.activeR || z.r;
      if (Math.hypot(e.x - z.x, (e.y - z.y) / 0.72) <= r) return true;
    }
    return false;
  }

  /** Doom breaks Wong's focus: the gold ward shatters and the pop-up fires. */
  breakWard(e) {
    const s = this.scale;
    e.wardUp = false;
    e.wardFocus = 0;
    e.wardT = 0;
    e.wardCd = 6;
    this.zones = this.zones.filter((z) => !(z.kind === 'ward' && z.ownerId === e.id));
    this.vfx.spawnWord('WARD BROKEN!', {
      x: e.x, y: Math.max(150 * this.vfx.uiScale, e.y - 216 * s),
      color: '#ffd600', size: 48 * this.vfx.uiScale,
    });
    this.vfx.spawnRing(e.x, e.y, { r0: 20 * s, r1: 190 * s, color: '#ffd600', dur: 0.42, width: 7, flat: true });
    this.vfx.spawnShards(e.x, e.y - 86 * s, { colors: ['#ffd600', '#fff3b0', '#ffffff'], count: 14, speed: 300 });
    this.audio.playWardChime();
  }

  hurtEnemy(e, amount, dx = 0, dy = 0, opts = {}) {
    if (!e || e.dead || e.spawnT > 0.25 || this.state === 'gameover') return false;
    const s = this.scale;
    const data = e.data;
    // Sanctuary Ward: heroes inside a friendly gold dome take ~30% less damage.
    if (this.enemyInWard(e)) amount *= 0.7;
    // Breaking Wong's focus collapses the ward and cancels his regeneration.
    if (e.type === 'wong' && e.wardUp) {
      e.wardFocus = (e.wardFocus || 0) - 1;
      if (e.wardFocus <= 0) this.breakWard(e);
    }
    e.hp -= amount;
    e.hitFlash = 2 / 60; // pure white for two frames
    e.hurtT = 0.18;
    e.recoilT = 1;
    if (e.isBoss && !e.phase2 && e.hp > 0 && e.hp <= e.maxHp * 0.5) this.enterBossPhase2(e);
    const knock = opts.knock === undefined ? 90 : opts.knock;
    e.knockVx += dx * knock;
    e.knockVy += dy * knock;

    const cx = e.x + rand(-10, 10) * s;
    const cy = e.y - (data.bodyOffset + rand(-25, 20)) * s;
    this.vfx.spawnSparks(cx, cy, {
      color: opts.color || data.color, count: opts.shock ? 6 : 4, speed: 250,
      dir: Math.atan2(-dy, -dx), spread: 1.8, life: [0.12, 0.28], size: [1.6, 2.8],
    });
    this.vfx.addShake(opts.shock ? 2.4 : 1.4, 0.09, dx, dy);

    if (e.hp <= 0) {
      this.killEnemy(e, opts);
    } else if (!opts.noSound) {
      this.audio.playHit();
    }
    return true;
  }

  killEnemy(e, opts = {}) {
    if (e.dead) return;
    const s = this.scale;
    const data = e.data;
    const es = actorS(e, s);
    e.dead = true;
    this.dropXp(e);
    this.kills += 1;
    this.score += e.score;
    this.removeOwnedAttacks(e.id);
    this.awardNs(e.isBoss ? NS_RULES.bossKill : NS_RULES.kill);
    if (opts.stolen) return;

    const killedTile = this.tileAt(e.x, e.y);
    if (killedTile) this.bumpBounty('tileKills', 1);
    this.bumpBounty('kills12', 1);
    if (!this.lowHpDropped) this.bumpBounty('noLowHp', 1);
    if (e.isBoss) this.handleBossDeath(e);
    if (killedTile && killedTile.type === 'cursed' && !opts.detonated) {
      // Volatile Cursed Tile: heroes defeated inside detonate after a short fuse.
      this.detonations.push({ x: e.x, y: e.y, t: 0.16, r: 158 * s, done: false });
    }

    const vfx = this.vfx;
    const cx = e.x;
    const cy = e.y - data.bodyOffset * es * 0.8;
    vfx.spawnBurst(cx, cy, data.color, opts.silent ? 12 : 20, 1.15);
    vfx.spawnRing(e.x, e.y, { r0: 10 * s, r1: 88 * s, color: data.color, dur: 0.38, width: 5, flat: true });
    vfx.spawnSmoke(cx, cy, { count: 5, size: 12 });
    this.renderer.addScorch(e.x, e.y, 34 * s + 8, { seed: this.nextId++ });
    vfx.hitStop(25);
    vfx.addShake(opts.shock ? 7 : 5, 0.2, opts.dx || 0, opts.dy || 0);
    this.audio.playKill();
    hapticKill();

    if (opts.noWord) return;

    this.killTimes.push(this.time);
    this.killTimes = this.killTimes.filter((t) => this.time - t <= 1.2);
    const scale = vfx.uiScale;
    const wx = clamp(e.x, 95 * scale, this.w - 95 * scale);
    const wy = Math.max(135 * scale, e.y - e.height * es * 0.86 - 18);

    if (this.killTimes.length >= 3) {
      this.killTimes = [];
      this.bumpBounty('multikill', 1);
      vfx.spawnWord(pick(['OBLITERATED!', 'UNWORTHY!']), {
        x: wx, y: wy - 8, color: pick(['#ffd600', '#ff1744', '#00e676']), size: 64 * scale,
      });
      vfx.addShake(4, 0.18);
    } else {
      vfx.spawnWord(pick(['KO!', 'CRUSHED!', 'DOOMED!']), {
        x: wx, y: wy, color: pick(['#00e676', '#ffd600', '#ff1744']), size: 46 * scale,
      });
    }
  }
}

