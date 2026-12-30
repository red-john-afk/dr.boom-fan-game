// 3d-shooter/src/game/game.js
// DOOM'S CAMPAIGN 3D — playable unarmed 3D arena roguelite built on the existing 3D roster pipeline
// (Three.js r188, Midtown arena, character rigs, AnimGraph 2, cloth, HDR IBL, Friend/Foe stencil rim)
// and the existing 2D campaign data (campaign.js nodes/waves/bounties/armory/NS/stars, allies, storage profiles).
// Zero guns: Dr. Doom fights the unarmed hero roster with emerald gauntlet bolts, dash, Siphon and stolen powers.

import * as THREE from 'three';
import { LAYERS } from '../core/constants.js';
import { prebakeTextures, clamp, clamp01 } from '../core/textures.js';
import {
  prebakeMaterials, setLightingPreset, tickMaterials, createEnvironmentMaterial, unregisterMaterial,
} from '../core/materials.js';
import { createMidtownArena } from '../core/arena.js';
import { createMovementSim, wishDirFromInput } from '../core/movement.js';
import { createAbilityState } from '../core/abilityState.js';
import { createAnimGraph } from '../core/animGraph.js';
import { createDoctorDoom } from '../character/doom.js';
import { createSpiderManTom } from '../character/spiderman_tom.js';
import { createSpiderManAndrew } from '../character/spiderman_andrew.js';
import { createHulk } from '../character/hulk.js';
import { createScarletWitch } from '../character/scarlet_witch.js';
import { createDoctorStrange } from '../character/doctor_strange.js';
import { createReedRichards } from '../character/reed_richards.js';
import { createIronMan } from '../character/iron_man.js';
import {
  CHAPTERS, CAMPAIGN_NODES, MAX_PLAYABLE_NODE,
  getNode, getNodeState, canPlayNode, rankTitle, computeLoadout,
  armoryOffers, applyPurchase, resolveStageResult, armoryTier2Unlocked,
} from '../../../campaign.js';
import { ALLY_DEFS, ALLY_ORDER, SYNERGY } from '../../../allies.js';
import { ensureProfile, saveProfile, listProfiles, cleanUsername } from '../../../storage.js';
import { Sfx } from '../../../audio.js';
import { raycastSolid } from '../core/occlusion.js';
import { createPostFX, SHADOW_LAYER } from './postfx.js';
import { createFeel } from './feel.js';
import { createFloaters } from './floaters.js';

/* ==========================================================================
   Constants (ported from combat.js / characters.js mechanics)
   ========================================================================== */
const TAU = Math.PI * 2;
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const pad2 = (n) => String(n).padStart(2, '0');
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const ZERO_VEL = { x: 0, y: 0, z: 0 };
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _vd = new THREE.Vector3();
const _upv = new THREE.Vector3(0, 1, 0);
const _q1 = new THREE.Quaternion();

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function hexRgb(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}
function angleLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return a + d * t;
}
function distPointSeg2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

const PLAYER_BASE = Object.freeze({
  hp: 100, fireInterval: 0.155, boltSpeed: 26, boltDamage: 15,
  dashSpeed: 15.5, dashDur: 0.17, dashCooldown: 1.5,
});

// Each enemy type carries the exact 2D stats plus the 3D roster rig that represents it.
const ENEMY_DEFS = Object.freeze({
  spider:  { rigKey: 'spiderman_tom',   hp: 52,  speed: 4.4, xp: 12, score: 100, radius: 0.46, color: 0xff1744, emis: 0xff4a6a, yawSpeed: 12 },
  strange: { rigKey: 'doctor_strange',  hp: 82,  speed: 2.4, xp: 16, score: 160, radius: 0.50, color: 0xffd600, emis: 0xffe066, yawSpeed: 7 },
  thor:    { rigKey: 'hulk',            hp: 165, speed: 2.3, xp: 26, score: 300, radius: 0.72, color: 0x00e5ff, emis: 0x7fe9ff, yawSpeed: 5 },
  wanda:   { rigKey: 'scarlet_witch',   hp: 76,  speed: 3.2, xp: 16, score: 200, radius: 0.48, color: 0xff2d6f, emis: 0xff6b9d, yawSpeed: 9 },
  reed:    { rigKey: 'reed_richards',   hp: 104, speed: 2.8, xp: 18, score: 180, radius: 0.48, color: 0xe8f0ff, emis: 0xbfe0ff, yawSpeed: 8 },
  mordo:   { rigKey: 'doctor_strange',  hp: 96,  speed: 2.9, xp: 18, score: 210, radius: 0.50, color: 0x8ff0c4, emis: 0x8ff0c4, yawSpeed: 7 },
  wong:    { rigKey: 'doctor_strange',  hp: 134, speed: 2.1, xp: 22, score: 270, radius: 0.56, color: 0xffd600, emis: 0xffe066, yawSpeed: 6 },
  cap:     { rigKey: 'spiderman_andrew', hp: 116, speed: 3.2, xp: 20, score: 240, radius: 0.52, color: 0x6fd8ff, emis: 0x6fd8ff, yawSpeed: 9 },
  ironman: { rigKey: 'iron_man',        hp: 126, speed: 2.6, xp: 24, score: 290, radius: 0.52, color: 0xffb347, emis: 0x8ff2ff, yawSpeed: 7 },
});

const STOLEN_POWERS = Object.freeze({
  spider:  { heroId: 'spider',  name: 'WEB-SNARE NOVA',    color: '#ff1744', cooldown: 10, desc: 'Roots nearby heroes. Faster fire + speed for 4s.' },
  strange: { heroId: 'strange', name: 'MIRROR BARRAGE',    color: '#ffd600', cooldown: 9,  desc: 'Fires a piercing ring of 12 golden mandala discs.' },
  thor:    { heroId: 'thor',    name: 'MJOLNIR STORM',     color: '#00e5ff', cooldown: 12, desc: 'Calls down 5 chain-lightning strikes on the strongest enemies.' },
  wanda:   { heroId: 'wanda',   name: 'CHAOS SURGE',       color: '#ff2d6f', cooldown: 11, desc: 'Vaporizes enemy projectiles and erupts a crimson blast.' },
  reed:    { heroId: 'reed',    name: 'ELASTIC GUARD',     color: '#e8f0ff', cooldown: 10, desc: 'A 3s orbiting barrier deflects projectiles and deals knockback.' },
  mordo:   { heroId: 'mordo',   name: 'TRIBUNAL SLAM',     color: '#ffd600', cooldown: 10, desc: 'Wide shockwave arc that knocks enemies back and stuns.' },
  wong:    { heroId: 'wong',    name: 'SANCTUARY WARD',    color: '#ffd600', cooldown: 11, desc: '3.2s golden ward deletes incoming projectiles and restores +18 HP.' },
  cap:     { heroId: 'cap',     name: 'VIBRANIUM RICOCHET', color: '#6fd8ff', cooldown: 10, desc: 'Hurls a spinning shield along your aim. Ricochets through 5 enemies.' },
  ironman: { heroId: 'ironman', name: 'UNIBEAM OVERDRIVE', color: '#7fe9ff', cooldown: 12, desc: 'Continuous piercing cyan-white beam for 1.1s following your aim.' },
});

const BASE_ULTIMATE = Object.freeze({
  heroId: 'doom', base: true, name: 'LATVERIAN BLAST', color: '#00e676', cooldown: 11,
  desc: 'Emerald-gold arcane shockwave: heavy knockback damage, erases nearby enemy bolts.',
});

const UPGRADES = Object.freeze([
  { id: 'twin',       name: 'TWIN GAUNTLETS',           tag: 'FIRE',     accent: '#2bff8c', max: 1, desc: 'Fire both gauntlets at once. One extra emerald bolt per shot.' },
  { id: 'firerate',   name: '+15% FIRE RATE',           tag: 'SPEED',    accent: '#2bff8c', max: 6, desc: 'Doom fires 15% faster. Stacks with every pick.' },
  { id: 'pierce',     name: 'PIERCING BOLTS',           tag: 'FIRE',     accent: '#ffd24a', max: 3, desc: 'Bolts punch through one more hero before stopping.' },
  { id: 'siphon',     name: 'FASTER SIPHON',            tag: 'SIPHON',   accent: '#ffd24a', max: 3, desc: 'The Latverian Siphon steals 28% faster.' },
  { id: 'dashdmg',    name: 'DASH SHOCKWAVE',           tag: 'DASH',     accent: '#6fe9ff', max: 3, desc: 'Dashing through heroes burns them and throws them back.' },
  { id: 'maxhp',      name: '+10% MAX HP & HEAL',       tag: 'VITALITY', accent: '#ff3b5c', max: 5, desc: 'Gain +10% max HP and heal to full.' },
  { id: 'ultcd',      name: 'SHORTER ULTIMATE COOLDOWN', tag: 'ULTIMATE', accent: '#ffd24a', max: 4, desc: 'Stolen powers recharge 25% faster.' },
  { id: 'overcharge', name: 'COMPANION OVERCHARGE',     tag: 'ALLY',     accent: '#b388ff', max: 3, requiresAllies: true, desc: 'Deployed allies fire 30% faster and hit 25% harder.' },
]);
const FALLBACK_UPGRADE = Object.freeze({ id: 'heal', name: 'SOVEREIGN SURGE', tag: 'VITALITY', accent: '#2bff8c', max: 99, desc: 'Heal 35 HP at once.' });

const RIG_BUILDERS = Object.freeze({
  spiderman_tom: (o) => createSpiderManTom(o),
  spiderman_andrew: (o) => createSpiderManAndrew(o),
  doctor_strange: (o) => createDoctorStrange(o),
  scarlet_witch: (o) => createScarletWitch(o),
  reed_richards: (o) => createReedRichards(o),
  iron_man: (o) => createIronMan(o),
  hulk: (o) => createHulk(o),
});

const BIOME_LOOK = Object.freeze({
  midtown:   { lighting: 'night',  accent: '#39d7ff' },
  sanctum:   { lighting: 'dusk',   accent: '#ffb24a' },
  safehouse: { lighting: 'studio', accent: '#ff5a4a' },
  baxter:    { lighting: 'noon',   accent: '#7fd6ff' },
  asgard:    { lighting: 'dusk',   accent: '#9fd0ff' },
  westview:  { lighting: 'dusk',   accent: '#ff3b6b' },
  kamartaj:  { lighting: 'noon',   accent: '#ffc45a' },
  mirror:    { lighting: 'night',  accent: '#8f9dff' },
  vault:     { lighting: 'night',  accent: '#54e0a0' },
  lobby:     { lighting: 'studio', accent: '#b8c8da' },
  starkdeck: { lighting: 'night',  accent: '#7fe9ff' },
  rooftop:   { lighting: 'night',  accent: '#ffb347' },
});

const TILE_COLORS = Object.freeze({ surge: 0x2bff8c, cursed: 0xc85cff, conduit: 0xffd24a });

/* ==========================================================================
   DOM references + app state
   ========================================================================== */
const $ = (id) => document.getElementById(id);
const dom = {};
function cacheDom() {
  const ids = [
    'game-canvas', 'boot-veil', 'boot-status',
    'entry-screen', 'entry-form', 'username-input', 'entry-error', 'entry-saved-wrap', 'entry-saved',
    'hub-screen', 'hub-rank', 'hub-shards', 'hub-user', 'hub-mute', 'hub-switch',
    'tab-map', 'tab-armory', 'panel-map', 'panel-armory', 'map-scroll', 'node-brief',
    'armory-tier', 'armory-grid', 'armory-shards',
    'hud', 'hud-stage', 'hud-wave', 'hud-wave-label', 'hud-bounty', 'hud-boss', 'boss-name', 'boss-phase', 'boss-fill',
    'hud-score', 'hud-kills', 'hud-ns', 'hud-time', 'hud-mute', 'hud-pause', 'crosshair',
    'hud-combo', 'combo-fill', 'float-layer',
    'wave-banner', 'wave-banner-k', 'wave-banner-t', 'hud-toast', 'hp-fill', 'hp-text', 'xp-fill', 'xp-text',
    'hud-allies', 'slot-dash', 'dash-state', 'slot-siphon', 'siphon-state', 'siphon-fill',
    'slot-ult', 'ult-name', 'ult-state', 'ult-fill',
    'levelup-overlay', 'levelup-eyebrow', 'levelup-title', 'levelup-cards',
    'pause-overlay', 'pause-resume', 'pause-retry', 'pause-armory',
    'result-overlay', 'result-eyebrow', 'result-title', 'result-stars', 'result-starbreak',
    'rs-kills', 'rs-steals', 'rs-score', 'rs-killns', 'rs-bounty', 'rs-first', 'rs-replay-row', 'rs-replay', 'rs-total',
    'result-hint', 'result-next', 'result-retry', 'result-map',
    'damage-flash', 'vignette',
  ];
  for (const id of ids) dom[id] = $(id);
}

const audio = new Sfx();
function playSfx(name, ...args) {
  try { if (typeof audio[name] === 'function') audio[name](...args); } catch (err) { /* audio must never break play */ }
}
function toggleMute() {
  audio.unlock();
  const muted = audio.toggleMute();
  if (dom.hubMute) dom.hubMute.textContent = muted ? '♪ OFF' : '♪ ON';
  if (dom.hudMute) dom.hudMute.textContent = muted ? '✕' : '♪';
  return muted;
}

let profile = null;
let screen = 'boot';       // boot | entry | hub | stage
let hubTab = 'map';
let selectedNodeId = 1;
let paused = false;
let levelUpOpen = false;
let levelUpOffers = [];
let lastTime = 0;
let elapsed = 0;
let damageFlashT = 0;
let camYaw = Math.PI;
let camPitch = -0.10;
let camShake = 0;
let pointerLocked = false;
let firing = false;
let rmbDrag = false;
let menuOrbit = 0.65;
let currentFov = 0;

// Run state (R) + player state (P). Rebuilt per stage.
let R = null;
let P = null;

// 3D engine globals
let renderer = null;
let scene = null;
let camera = null;
let arena = null;
let PLAY_BOUNDS = { minX: -12.2, maxX: 12.2, minZ: -7.8, maxZ: 7.8 };
let groundHeightAt = () => 0;
let playerRig = null;
let playerAnim = null;
let playerAbility = null;
let playerSim = null;
let playerClothPrev = null;
let menuOrbitDist = 6.4;
let postfx = null;
let feel = null;
let floaters = null;
let camFovTarget = 58;
let hitFx = 0;
const casterRoots = [];
const rimRigs = [];

// Shared geometry / texture / material caches
let glowTexture = null;
let sphereGeo = null;
let ringGeo = null;
let circleGeo = null;
let beamGeo = null;
let cylinderUnitGeo = null;
let torusGeo = null;
let wardGeo = null;
let projMatCache = new Map();
let markerMatCache = new Map();
let markerGeo = null;
let particleSys = null;
let ringPool = [];
let columnPool = [];
let siphonTether = null;
let siphonRing = null;
let overbeamMesh = null;
let guardOrbit = null;
let wardDome = null;

const rigPools = Object.create(null);

/* ==========================================================================
   VFX primitives: glow texture, particles, ring pool, columns, helpers
   ========================================================================== */
function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const MAX_PARTICLES = 700;
function initParticles() {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX_PARTICLES * 3);
  const col = new Float32Array(MAX_PARTICLES * 3);
  for (let i = 0; i < MAX_PARTICLES; i++) pos[i * 3 + 1] = -999;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.19, map: glowTexture, transparent: true, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, toneMapped: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  particleSys = {
    points, pos, col, geo, cursor: 0,
    data: Array.from({ length: MAX_PARTICLES }, () => ({ active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, r: 1, g: 1, b: 1, grav: -5, drag: 2 })),
  };
}
function spawnParticle({ x, y, z, vx = 0, vy = 0, vz = 0, life = 0.4, color = 0xffffff, grav = -5, drag = 2 }) {
  if (!particleSys) return;
  const d = particleSys.data[particleSys.cursor];
  particleSys.cursor = (particleSys.cursor + 1) % MAX_PARTICLES;
  const [r, g, b] = hexRgb(color);
  d.active = true; d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz;
  d.life = life; d.maxLife = life; d.r = r; d.g = g; d.b = b; d.grav = grav; d.drag = drag;
}
function burstAt(x, y, z, color, count = 8, speed = 4, opts = {}) {
  const life = opts.life ?? 0.42;
  const up = opts.up ?? 1.4;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU, e = Math.random() * 2 - 1;
    const sp = speed * (0.35 + Math.random() * 0.75);
    const h = Math.sqrt(Math.max(0, 1 - e * e));
    spawnParticle({
      x: x + rand(-0.12, 0.12), y: y + rand(-0.15, 0.15), z: z + rand(-0.12, 0.12),
      vx: Math.cos(a) * h * sp, vy: e * sp * 0.5 + up * rand(0.3, 1.0), vz: Math.sin(a) * h * sp,
      life: life * rand(0.6, 1.15), color, grav: opts.grav ?? -5, drag: 2.0,
    });
  }
}
function updateParticles(dt) {
  if (!particleSys) return;
  const { pos, col, data } = particleSys;
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const d = data[i];
    if (!d.active) continue;
    d.life -= dt;
    if (d.life <= 0) { d.active = false; pos[i * 3 + 1] = -999; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
    d.vy += d.grav * dt;
    const k = Math.exp(-d.drag * dt);
    d.vx *= k; d.vz *= k; d.vy *= k;
    d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    if (d.y < 0.03) { d.y = 0.03; d.vy = Math.abs(d.vy) * 0.25; }
    pos[i * 3] = d.x; pos[i * 3 + 1] = d.y; pos[i * 3 + 2] = d.z;
    const f = Math.pow(clamp01(d.life / d.maxLife), 0.8);
    col[i * 3] = d.r * f; col[i * 3 + 1] = d.g * f; col[i * 3 + 2] = d.b * f;
  }
  particleSys.geo.attributes.position.needsUpdate = true;
  particleSys.geo.attributes.color.needsUpdate = true;
}

function initRingPool() {
  for (let i = 0; i < 28; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    ringPool.push({ active: false, mesh, mat, t: 0, dur: 0.4, r0: 1, r1: 2, baseOp: 0.9 });
  }
}
function spawnRing(x, z, color, r0, r1, dur = 0.4, opacity = 0.85) {
  if (!ringPool.length) return;
  const slot = ringPool.find((s) => !s.active) || ringPool[0];
  slot.active = true; slot.t = 0; slot.dur = dur; slot.r0 = r0; slot.r1 = r1; slot.baseOp = opacity;
  slot.mat.color.setHex(color);
  slot.mat.opacity = opacity;
  slot.mesh.position.set(x, groundHeightAt(x, z) + 0.055, z);
  slot.mesh.scale.setScalar(r0);
  slot.mesh.visible = true;
}
function updateRings(dt) {
  for (const s of ringPool) {
    if (!s.active) continue;
    s.t += dt;
    const k = clamp01(s.t / s.dur);
    if (k >= 1) { s.active = false; s.mesh.visible = false; continue; }
    const r = s.r0 + (s.r1 - s.r0) * easeOutCubic(k);
    s.mesh.scale.setScalar(Math.max(0.01, r));
    s.mat.opacity = s.baseOp * Math.pow(1 - k, 1.4);
  }
}

function initColumnPool() {
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(cylinderUnitGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    columnPool.push({ active: false, mesh, mat, t: 0, dur: 0.45, width: 0.5, height: 7, baseOp: 0.7 });
  }
}
function spawnColumn(x, z, color, height = 7, width = 0.5) {
  if (!columnPool.length) return;
  const slot = columnPool.find((s) => !s.active) || columnPool[0];
  slot.active = true; slot.t = 0; slot.dur = 0.45; slot.width = width; slot.height = height; slot.baseOp = 0.72;
  slot.mat.color.setHex(color);
  slot.mat.opacity = slot.baseOp;
  slot.mesh.position.set(x, groundHeightAt(x, z) + height / 2, z);
  slot.mesh.scale.set(width, height, width);
  slot.mesh.visible = true;
}
function updateColumns(dt) {
  for (const s of columnPool) {
    if (!s.active) continue;
    s.t += dt;
    const k = clamp01(s.t / s.dur);
    if (k >= 1) { s.active = false; s.mesh.visible = false; continue; }
    const widen = 1 + k * 1.6;
    s.mesh.scale.set(s.width * widen, s.height * (1 - 0.18 * k), s.width * widen);
    s.mat.opacity = s.baseOp * (1 - k) * (1 - k);
  }
}

function updateVfx(dt) {
  updateParticles(dt);
  updateRings(dt);
  updateColumns(dt);
}

function getProjMats(color) {
  let m = projMatCache.get(color);
  if (!m) {
    m = {
      mesh: new THREE.MeshBasicMaterial({ color, toneMapped: false }),
      glow: new THREE.SpriteMaterial({ map: glowTexture, color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    };
    projMatCache.set(color, m);
  }
  return m;
}
function getMarkerMat(color) {
  let m = markerMatCache.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    markerMatCache.set(color, m);
  }
  return m;
}

function placeCylinder(mesh, ax, ay, az, bx, by, bz, radius) {
  _va.set(ax, ay, az); _vb.set(bx, by, bz);
  _vd.subVectors(_vb, _va);
  const len = _vd.length() || 0.001;
  _q1.setFromUnitVectors(_upv, _vd.multiplyScalar(1 / len));
  mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  mesh.quaternion.copy(_q1);
  mesh.scale.set(radius, len, radius);
}

function initFx() {
  glowTexture = makeGlowTexture();
  sphereGeo = new THREE.SphereGeometry(1, 14, 10);
  ringGeo = new THREE.RingGeometry(0.8, 1, 48);
  ringGeo.rotateX(-Math.PI / 2);
  circleGeo = new THREE.CircleGeometry(1, 44);
  circleGeo.rotateX(-Math.PI / 2);
  beamGeo = new THREE.PlaneGeometry(1, 1);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 0.5);
  cylinderUnitGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  markerGeo = new THREE.RingGeometry(0.56, 0.72, 32);
  markerGeo.rotateX(-Math.PI / 2);
  torusGeo = new THREE.TorusGeometry(1.5, 0.05, 8, 48);
  torusGeo.rotateX(Math.PI / 2);
  wardGeo = new THREE.SphereGeometry(2.6, 28, 18);

  initParticles();
  initRingPool();
  initColumnPool();

  siphonTether = new THREE.Mesh(cylinderUnitGeo, new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  siphonTether.visible = false; siphonTether.frustumCulled = false; scene.add(siphonTether);

  siphonRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  siphonRing.visible = false; siphonRing.frustumCulled = false; scene.add(siphonRing);

  overbeamMesh = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  overbeamMesh.visible = false; overbeamMesh.frustumCulled = false; scene.add(overbeamMesh);

  guardOrbit = new THREE.Group();
  const gMatA = new THREE.MeshBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const gMatB = new THREE.MeshBasicMaterial({ color: 0x6fe9ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const g1 = new THREE.Mesh(torusGeo, gMatA);
  const g2 = new THREE.Mesh(torusGeo, gMatB);
  g1.scale.setScalar(0.86); g2.scale.setScalar(1.14);
  guardOrbit.add(g1, g2);
  guardOrbit.visible = false;
  scene.add(guardOrbit);

  wardDome = new THREE.Mesh(wardGeo, new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  wardDome.visible = false;
  scene.add(wardDome);
}

/* ==========================================================================
   Boot: renderer, Midtown arena, player rig, fixed-tick movement sim
   ========================================================================== */
function setLighting(name) {
  const env = setLightingPreset(name);
  const bg = new THREE.Color(env.preset.background);
  renderer.setClearColor(bg, 1);
  if (postfx) { postfx.setClearColor(env.preset.background); postfx.setSun(env.preset.sunDir); }
  if (arena) arena.setLightingPreset(name);
}

// FOV is damped toward a target so dash / overbeam kicks blend instead of snapping.
function setCameraFov(fov) { camFovTarget = fov; }
function updateCameraFov(dt, kick = 0) {
  if (!camera) return;
  const target = camFovTarget + kick;
  if (currentFov === 0) currentFov = target;
  currentFov += (target - currentFov) * (1 - Math.exp(-dt * 8));
  if (Math.abs(camera.fov - currentFov) > 0.001) { camera.fov = currentFov; camera.updateProjectionMatrix(); }
}

function resize() {
  const w = Math.max(320, window.innerWidth);
  const h = Math.max(320, window.innerHeight);
  if (renderer) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
  }
  if (camera) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  if (postfx) postfx.setSize(w, h, Math.min(window.devicePixelRatio || 1, 2));
}

function updateMenuScene(dt) {
  const pos = playerSim.state.pos;
  const sim = playerSim.state;
  if (Math.abs(pos.x) > 0.001 || Math.abs(pos.z) > 0.001 || sim.vel.lengthSq() > 0.0001) {
    pos.set(0, groundHeightAt(0, 0), 0);
    sim.vel.set(0, 0, 0);
    sim.onGround = true;
    sim.tagFactor = 1;
    if (playerClothPrev) playerClothPrev.copy(pos);
  }
  pos.y = groundHeightAt(pos.x, pos.z);
  playerAbility.update(dt);
  playerAnim.update(dt, {
    position: pos, vel: ZERO_VEL, aimYaw: 0.35, aimPitch: 0, onGround: true, crouchBlend: 0,
    runMaxSpeed: 6.35, spinOffset: 0, ability: playerAbility, isFirstPerson: false, groundHeightAt,
  });
  playerRig.setGroundY(pos.y);
  playerRig.setCrouch(0);
  stepPlayerCloth(dt);
  if (arena) arena.update(dt);
  const a = menuOrbit + elapsed * 0.13;
  const camY = 2.5 + Math.sin(elapsed * 0.35) * 0.1;
  camera.position.set(Math.sin(a) * menuOrbitDist, camY, Math.cos(a) * menuOrbitDist);
  camera.lookAt(0, 1.12, 0);
  setCameraFov(48);
  updateCameraFov(dt, 0);
}

function stepPlayerCloth(dt) {
  if (!playerRig.cloth) return;
  const pos = playerSim.state.pos;
  if (!playerClothPrev) playerClothPrev = pos.clone();
  _v1.subVectors(pos, playerClothPrev);
  playerClothPrev.copy(pos);
  // Guard against teleports / respawns: a huge root delta would whip the cape into a sail.
  if (_v1.lengthSq() > 0.36) _v1.set(0, 0, 0);
  playerRig.cloth.step(dt, { groundY: pos.y, colliders: playerAnim.clothColliders, rootDelta: _v1.multiplyScalar(0.55) });
  playerRig.cloth.apply();
  playerRig.root.updateMatrixWorld(true);
}

// Hero + enemy rigs double as sun-shadow casters (postfx layer 3). Called once per rig build.
function enableShadowLayer(root) {
  if (!root) return;
  root.traverse((o) => { if (o.isMesh) o.layers.enable(SHADOW_LAYER); });
}

function renderScene() {
  renderer.info.reset();
  if (postfx) postfx.setHit(hitFx);
  casterRoots.length = 0;
  if (playerRig) casterRoots.push(playerRig.root);
  if (R) for (const e of R.enemies) if (e.alive && e.rig && e.rig.root) casterRoots.push(e.rig.root);
  const draw = () => {
    camera.layers.set(LAYERS.WORLD);
    renderer.render(scene, camera);
    // Friend-or-Foe stencil-gated Fresnel rim pass (Enemy = red, Ally = cyan)
    rimRigs.length = 0;
    if (playerRig) rimRigs.push(playerRig);
    if (R) for (const e of R.enemies) if (e.alive && e.rig) rimRigs.push(e.rig);
    for (const r of rimRigs) r.beginRimPass();
    camera.layers.set(LAYERS.RIM);
    renderer.render(scene, camera);
    for (const r of rimRigs) r.endRimPass();
    camera.layers.set(LAYERS.WORLD);
  };
  if (postfx) {
    postfx.render(scene, camera, draw, casterRoots, { time: elapsed });
  } else {
    renderer.setRenderTarget(null);
    renderer.clear(true, true, true);
    draw();
  }
}

function boot() {
  cacheDom();
  try {
    prebakeTextures();
    prebakeMaterials();
  } catch (err) {
    console.error('prebake failed', err);
  }
  try {
    renderer = new THREE.WebGLRenderer({ canvas: dom['game-canvas'], antialias: true, stencil: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  } catch (err) {
    if (dom['boot-status']) dom['boot-status'].textContent = 'WebGL2 is required to play Doom\'s Campaign 3D. (' + err.message + ')';
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Source shaders grade themselves in postfx (ACES there); built-in helpers follow the renderer.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false; // count every pass of the frame for profiling
  renderer.autoClear = false;
  renderer.setClearColor(0x06080d, 1);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, 1, 0.08, 240);
  currentFov = 58;
  arena = createMidtownArena({ scene });

  postfx = createPostFX(renderer, { shadowSize: 2048 });
  postfx.setFocus(0, 0, (arena.bounds.maxX - arena.bounds.minX) / 2 + 5, (arena.bounds.maxZ - arena.bounds.minZ) / 2 + 5, 36);
  feel = createFeel();
  floaters = createFloaters(dom['float-layer'], camera);

  PLAY_BOUNDS = {
    minX: arena.bounds.minX + 2.4, maxX: arena.bounds.maxX - 2.4,
    minZ: arena.bounds.minZ + 2.2, maxZ: arena.bounds.maxZ - 2.2,
  };
  groundHeightAt = (x, z) => arena.sampleHeight(x, z);

  playerRig = createDoctorDoom({ profile: '3P_worldmodel', faction: 'ALLY' });
  scene.add(playerRig.root);
  enableShadowLayer(playerRig.root);
  playerAnim = createAnimGraph(playerRig, { initialYaw: 0 });
  playerAbility = createAbilityState();
  playerSim = createMovementSim({
    preset: 'cs2', height: playerRig.height, groundHeightAt,
    bounds: arena.bounds, colliders: arena.solidColliders, stepHeight: 0.20, capsuleRadius: 0.30,
  });
  playerSim.state.pos.set(0, groundHeightAt(0, 0), 0);

  initFx();
  setLighting('night');
  resize();
  window.addEventListener('resize', resize);
  bindUi();
  showEntry();

  lastTime = performance.now();
  requestAnimationFrame(frame);
}

/* ==========================================================================
   Entry + War-Table hub (campaign map, node briefings, Armory shop)
   ========================================================================== */
function renderSavedChips() {
  const saved = listProfiles();
  if (!dom['entry-saved-wrap']) return;
  dom['entry-saved-wrap'].hidden = saved.length === 0;
  dom['entry-saved'].innerHTML = saved.slice(0, 8).map((p) =>
    `<button class="saved-chip" type="button" data-name="${escapeHtml(p.displayName || p.username)}">${escapeHtml(p.displayName || p.username)}<i>${p.nornShards || 0} NS</i></button>`
  ).join('');
}

function showEntry() {
  screen = 'entry';
  if (R) { cleanupStage(); R = null; }
  dom['hub-screen'].hidden = true;
  dom.hud.hidden = true;
  dom['result-overlay'].hidden = true;
  dom['pause-overlay'].hidden = true;
  dom['levelup-overlay'].hidden = true;
  dom['entry-screen'].hidden = false;
  dom['entry-error'].textContent = '';
  setLighting('night');
  audio.setMusicState({ playing: false, boss: false });
  renderSavedChips();
  if (dom['username-input']) dom['username-input'].focus();
}

function enterProfile(name) {
  const clean = cleanUsername(name);
  if (!clean) return false;
  profile = ensureProfile(clean);
  if (!profile) return false;
  saveProfile(profile);
  audio.unlock();
  selectedNodeId = Math.min(MAX_PLAYABLE_NODE, Math.max(1, profile.highestUnlockedNode || 1));
  openHub('map');
  return true;
}

function openHub(tab = 'map') {
  if (R) { cleanupStage(); R = null; }
  screen = 'hub';
  paused = false;
  levelUpOpen = false;
  firing = false;
  rmbDrag = false;
  clearKeys();
  if (document.pointerLockElement) document.exitPointerLock();
  dom['entry-screen'].hidden = true;
  dom.hud.hidden = true;
  dom['result-overlay'].hidden = true;
  dom['pause-overlay'].hidden = true;
  dom['levelup-overlay'].hidden = true;
  dom['hub-screen'].hidden = false;
  setLighting('night');
  audio.setSiphonHum(false, 0);
  audio.setMusicState({ playing: false, boss: false });
  refreshHub(tab);
}

function refreshHub(tab) {
  hubTab = tab === 'armory' ? 'armory' : 'map';
  dom['tab-map'].classList.toggle('is-on', hubTab === 'map');
  dom['tab-armory'].classList.toggle('is-on', hubTab === 'armory');
  dom['panel-map'].hidden = hubTab !== 'map';
  dom['panel-armory'].hidden = hubTab !== 'armory';
  dom['hub-rank'].textContent = rankTitle(profile);
  dom['hub-shards'].textContent = `${profile.nornShards || 0} NS`;
  dom['hub-user'].textContent = String(profile.displayName || profile.username || '—').toUpperCase();
  if (hubTab === 'map') { renderMap(); renderNodeBrief(); } else { renderArmory(); }
}

function renderMap() {
  const html = CHAPTERS.map((ch) => {
    const nodes = CAMPAIGN_NODES.filter((n) => n.chapter === ch.id);
    const cards = nodes.map((n) => {
      const state = getNodeState(profile, n);
      const rec = profile.clearedNodes && profile.clearedNodes[String(n.id)];
      const stars = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '';
      const playable = !!n.playable;
      const canPlay = playable && canPlayNode(profile, n);
      const cls = ['node-card'];
      if (state === 'locked') cls.push('is-locked');
      if (state === 'cleared') cls.push('is-cleared');
      if (n.id === selectedNodeId) cls.push('is-selected');
      const sub = playable
        ? (state === 'cleared' ? `${rec.clears || 1} CLEAR${(rec.clears || 1) > 1 ? 'S' : ''}` : canPlay ? 'READY TO DEPLOY' : 'LOCKED')
        : 'COMING SOON';
      const bar = playable ? (state === 'cleared' ? 100 : canPlay ? 34 : 0) : 0;
      return `<button class="${cls.join(' ')}" type="button" data-node="${n.id}" style="--accent:${ch.accent}">
        <span class="node-top"><span class="node-num">NODE ${pad2(n.id)}${playable ? '' : ' · LOCKED'}</span><span class="node-stars">${stars}</span></span>
        <span class="node-name">${escapeHtml(n.name)}</span>
        <span class="node-sub">${escapeHtml(sub)}</span>
        <span class="node-bar"><span style="width:${bar}%"></span></span>
      </button>`;
    }).join('');
    return `<section class="chapter-block">
      <div class="chapter-head">
        <span class="chapter-idx" style="background:${ch.accent}">${ch.id}</span>
        <div><h3>${escapeHtml(ch.title)}</h3><p>${escapeHtml(ch.subtitle)}</p></div>
        <span class="chapter-tag ${ch.playable ? 'is-live' : ''}">${ch.playable ? 'LIVE' : 'LOCKED SAGA'}</span>
      </div>
      <div class="node-grid">${cards}</div>
    </section>`;
  }).join('');
  dom['map-scroll'].innerHTML = html;
}

function renderNodeBrief() {
  const node = getNode(selectedNodeId);
  if (!node || !profile) { dom['node-brief'].innerHTML = '<span class="eyebrow">SELECT A NODE</span>'; return; }
  const ch = CHAPTERS[node.chapter - 1] || CHAPTERS[0];
  const accent = ch.accent || '#ffd24a';
  if (!node.playable) {
    dom['node-brief'].innerHTML = `
      <div class="brief-kicker"><span class="brief-dot" style="background:${accent};box-shadow:0 0 10px ${accent}"></span><span class="eyebrow" style="color:${accent}">CHAPTER ${node.chapter} // ${escapeHtml(ch.title)}</span></div>
      <h2>${escapeHtml(node.name)}</h2>
      <span class="brief-short">NODE ${pad2(node.id)} · LOCKED SAGA</span>
      <p class="brief-lore">${escapeHtml(node.lore || node.teaser || '')}</p>
      <div class="brief-section"><h4>CHAPTER PREVIEW</h4><p class="brief-locked-note">${escapeHtml(ch.teaser || '')}</p></div>
      <div class="brief-actions"><p class="brief-locked-note">This chapter is a preview. Clear Chapter 2 to expand the war table.</p></div>`;
    return;
  }
  const state = getNodeState(profile, node);
  const playable = canPlayNode(profile, node);
  const rec = profile.clearedNodes && profile.clearedNodes[String(node.id)];
  const waves = (node.waves || []).map((w, i) =>
    `<div class="brief-wave ${w.boss ? 'is-boss' : ''}"><i>WAVE ${pad2(i + 1)}</i>${escapeHtml(w.label)}${w.boss ? ' · BOSS' : ''}</div>`
  ).join('');
  dom['node-brief'].innerHTML = `
    <div class="brief-kicker"><span class="brief-dot" style="background:${accent};box-shadow:0 0 10px ${accent}"></span><span class="eyebrow" style="color:${accent}">CHAPTER ${node.chapter} // ${escapeHtml(ch.title)}</span></div>
    <h2>${escapeHtml(node.name)}</h2>
    <span class="brief-short">NODE ${pad2(node.id)} · ${escapeHtml(node.short)} · ${escapeHtml(String(node.biome).toUpperCase())}</span>
    <p class="brief-lore">${escapeHtml(node.lore || '')}</p>
    ${node.modifier ? `<div class="brief-section"><h4>MODIFIER // ${escapeHtml(node.modifier.name)}</h4><div class="brief-mod">${escapeHtml(node.modifier.desc)}</div></div>` : ''}
    <div class="brief-section"><h4>THREATS</h4><div class="brief-tags">${(node.threats || []).map((t) => `<span class="brief-tag">${escapeHtml(t)}</span>`).join('')}</div></div>
    <div class="brief-section"><h4>WAVE SCRIPT</h4><div class="brief-waves">${waves}</div></div>
    <div class="brief-section"><h4>BOUNTY · +${node.bounty.ns} NS</h4><div class="brief-tags"><span class="brief-tag brief-tag--bounty">${escapeHtml(node.bounty.label)}</span><span class="brief-tag brief-tag--boss">BOSS: ${escapeHtml(node.boss.name)}</span></div></div>
    <div class="brief-section"><h4>REWARDS</h4><div class="brief-rewards"><span class="brief-best">FIRST CLEAR +${node.rewards.first} NS</span><span class="brief-best">REPLAY +${node.rewards.replay} NS</span>${rec ? `<span class="brief-best">BEST ★${rec.stars} · ${rec.clears || 1} CLEAR${(rec.clears || 1) > 1 ? 'S' : ''}</span>` : ''}</div></div>
    <div class="brief-actions">
      ${playable ? `<button class="btn btn--primary" type="button" data-deploy="${node.id}">DEPLOY TO ARENA ▸</button>` : `<p class="brief-locked-note">Clear Stage ${pad2(node.id - 1)} to unlock this arena.</p>`}
      <p class="brief-locked-note">${state === 'cleared' ? 'CLEARED — REPLAY FOR SHARDS AND HIGHER STARS' : 'FIRST CLEAR UNLOCKS THE NEXT STAGE'}</p>
    </div>`;
}

function renderArmory() {
  const offers = armoryOffers(profile);
  dom['armory-shards'].textContent = String(profile.nornShards || 0);
  dom['armory-tier'].textContent = armoryTier2Unlocked(profile)
    ? 'Tier II unlocked — every upgrade rank and both allies are available.'
    : 'Permanent upgrades. No random rolls. Clear Stage 06 to unlock Tier II.';
  dom['armory-grid'].innerHTML = offers.map((o, i) => {
    const maxed = o.cost == null;
    const tierLocked = !!o.tier2Locked;
    const pips = Array.from({ length: o.max }, (_, k) => `<i class="${k < o.level ? 'on' : ''}"></i>`).join('');
    const costHtml = tierLocked
      ? '<span class="ac-cost">LOCKED</span>'
      : maxed
        ? '<span class="ac-cost is-free">MAXED</span>'
        : `<span class="ac-cost ${o.canAfford ? '' : 'is-poor'}">${o.cost} NS</span>`;
    return `<article class="armory-card ${maxed ? 'is-maxed' : ''}" style="--accent:${o.accent}">
      <div class="ac-top"><span class="ac-tag">${escapeHtml(o.tag)}</span><span class="ac-level">${o.kind === 'ally' ? 'ALLY' : 'PERMANENT'} · RANK ${o.level}/${o.max}</span></div>
      <h3 class="ac-name">${escapeHtml(o.name)}</h3>
      <p class="ac-blurb">${escapeHtml(o.blurb)}</p>
      <div class="ac-pips">${pips}</div>
      <div class="ac-preview">${escapeHtml(o.preview)}</div>
      <div class="ac-buy">${costHtml}<button class="btn ${o.canAfford ? 'btn--gold' : ''}" type="button" data-buy="${i}" ${o.canAfford ? '' : 'disabled'}>${escapeHtml(o.action)}</button></div>
    </article>`;
  }).join('');
}

/* ==========================================================================
   Stage lifecycle, run state, tiles, bounties & waves
   ========================================================================== */
const keys = Object.create(null);
function clearKeys() { for (const k in keys) keys[k] = false; }

function showWaveBanner(kicker, title, tone = '') {
  dom['wave-banner-k'].textContent = kicker;
  dom['wave-banner-t'].textContent = title;
  dom['wave-banner'].className = 'wave-banner is-on' + (tone ? ' is-' + tone : '');
  if (R) R.bannerT = 2.1;
}
function toast(text, tone = '') {
  dom['hud-toast'].textContent = text;
  dom['hud-toast'].className = 'hud-toast is-on' + (tone ? ' is-' + tone : '');
  if (R) R.toastT = 1.9;
}

function createRun(node, loadout) {
  return {
    node, loadout, state: 'playing', ended: false, time: 0, score: 0, kills: 0, steals: 0, nsEarned: 0,
    enemies: [], projectiles: [], telegraphs: [], zones: [], tiles: [], allies: [],
    wave: 0, waveState: 'idle', waveQueue: [], waveInterval: 0.85, waveSpawnT: 0, waveClearT: 0, waveLabel: '',
    upgrades: { twin: 0, firerate: 0, pierce: 0, siphon: 0, dashdmg: 0, maxhp: 0, ultcd: 0, overcharge: 0 },
    heroDmg: 1, dmgMult: 1,
    bounty: null, killTimes: [], lowHpDropped: false, killsNoLow: 0,
    bossKilled: false, bossSpawned: false,
    pendingLevelUps: 0, playerOnTile: null,
    bannerT: 0, toastT: 0, nextId: 1, player: null,
  };
}

function createPlayerState(loadout) {
  const maxHp = Math.round(loadout.maxHp || 100);
  return {
    loadout, maxHp, hp: maxHp, xp: 0, level: 1, xpNext: 36,
    fireCd: 0, fireRateMult: 1, boltsPerShot: loadout.twinSpread ? 2 : 1, twincast: !!loadout.twinSpread,
    boltTier: loadout.boltTier || 0, pierce: 0,
    siphonTimeReq: 0.35 / (loadout.siphonSpeedMult || 1),
    siphonRangeMult: loadout.siphonRangeMult || 1,
    siphonHeal: 20 + (loadout.siphonHealBonus || 0),
    moveMult: loadout.moveMult || 1,
    dashCdMax: PLAYER_BASE.dashCooldown * (loadout.dashCdMult || 1),
    dashCd: 0, dashT: 0, dashDir: { x: 0, z: 1 }, dashHit: new Set(), dashDmg: 0, trailT: 0,
    invulnT: 0, hurtT: 0, slowT: 0, webBoostT: 0,
    siphonOn: false, siphonTargetId: null, siphonCharge: 0, siphonFxT: 0,
    guardT: 0, guardTickT: 0, wardT: 0, overbeam: null,
    ultCd: 0, ultCdMax: 11, ultCdMult: 1, ultimate: { ...BASE_ULTIMATE },
    stolenPower: null, stolenUnique: new Set(), stolenUsedSet: new Set(), stolenUltsUsed: 0,
    muzzleSide: 1,
  };
}

function resetBounty() {
  const b = R.node.bounty;
  R.bounty = b ? {
    id: b.kind, kind: b.kind, label: b.label, ns: b.ns || 0, target: b.target || 1,
    threshold: b.threshold || 0, value: 0, done: false,
  } : null;
}
function bumpBounty(kind, amount = 1) {
  const b = R.bounty;
  if (!b || b.done || b.kind !== kind) return;
  b.value += amount;
  if (b.kind === 'noLowHp' && R.lowHpDropped) return;
  if (b.value >= b.target) completeBounty();
}
function completeBounty() {
  const b = R.bounty;
  if (!b || b.done) return;
  b.done = true;
  const pos = playerSim.state.pos;
  toast(`BOUNTY COMPLETE — +${b.ns} NS`, 'gold');
  spawnRing(pos.x, pos.z, 0xffd24a, 0.5, 5.5, 0.5, 0.9);
  playSfx('playPickup');
}

function buildTiles() {
  const list = (R.node && R.node.tiles) || [];
  for (const t of list) {
    const x = PLAY_BOUNDS.minX + (PLAY_BOUNDS.maxX - PLAY_BOUNDS.minX) * t.fx;
    const z = PLAY_BOUNDS.minZ + (PLAY_BOUNDS.maxZ - PLAY_BOUNDS.minZ) * t.fy;
    const radius = 2.4;
    const color = TILE_COLORS[t.type] || 0xffd24a;
    const y = groundHeightAt(x, z);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.position.set(x, y + 0.06, z);
    ring.scale.setScalar(radius);
    scene.add(ring);
    const discMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const disc = new THREE.Mesh(circleGeo, discMat);
    disc.position.set(x, y + 0.05, z);
    disc.scale.setScalar(radius);
    scene.add(disc);
    R.tiles.push({ type: t.type, x, z, radius, ring, disc, mat, discMat });
  }
}
function tileAt(x, z) {
  if (!R) return null;
  for (const t of R.tiles) {
    const dx = x - t.x, dz = z - t.z;
    if (dx * dx + dz * dz <= t.radius * t.radius) return t;
  }
  return null;
}
function updateTiles(dt) {
  for (const t of R.tiles) {
    t.ring.rotation.y += dt * 0.35;
    t.mat.opacity = 0.55 + 0.22 * Math.sin(elapsed * 2 + t.x);
  }
  const tile = tileAt(playerSim.state.pos.x, playerSim.state.pos.z);
  R.playerOnTile = tile ? tile.type : null;
}

function stageWaves() {
  const st = R.node;
  return st && Array.isArray(st.waves) && st.waves.length ? st.waves : null;
}
function startWave(n) {
  const waves = stageWaves();
  let comp;
  if (waves) comp = waves[clamp(n - 1, 0, waves.length - 1)];
  else comp = { queue: ['spider', 'spider', 'spider'], label: 'SPIDER-MAN SCOUTS', interval: 0.85 };
  R.wave = n;
  R.waveQueue = Array.isArray(comp.queue) ? comp.queue.slice() : [];
  R.waveLabel = comp.label || '';
  R.waveInterval = comp.interval || 0.8;
  R.waveSpawnT = n === 1 ? 0.95 : 0.55;
  R.waveState = 'active';
  R.dmgMult = (1 + Math.min(0.35, 0.03 * (n - 1))) * (1 + 0.04 * (R.node.id - 1));
  R.heroDmg = R.dmgMult * ((R.loadout && R.loadout.damageMult) || 1);
  if (comp.boss && R.node.boss) {
    spawnEnemy(R.node.boss.type, { boss: R.node.boss, pos: { x: 0, z: -5.4 } });
  }
  showWaveBanner(`WAVE ${pad2(n)}`, R.waveLabel, comp.boss ? 'boss' : '');
  playSfx('playWave');
  updateHud();
}
function updateWaves(dt) {
  if (R.state !== 'playing') return;
  if (R.waveState === 'intermission') {
    R.waveClearT -= dt;
    if (R.waveClearT <= 0) {
      const waves = stageWaves();
      if (waves && R.wave >= waves.length) { finishStage(true); return; }
      startWave(R.wave + 1);
    }
    return;
  }
  if (R.waveState !== 'active') return;
  const aliveCount = R.enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
  if (R.waveQueue.length && aliveCount < 9) {
    R.waveSpawnT -= dt;
    if (R.waveSpawnT <= 0) {
      spawnEnemy(R.waveQueue.shift());
      R.waveSpawnT = R.waveInterval * rand(0.82, 1.18);
    }
  }
  if (!R.waveQueue.length && aliveCount === 0) {
    R.score += 200 * R.wave;
    R.nsEarned += 1;
    const waves = stageWaves();
    if (waves && R.wave >= waves.length) { finishStage(true); return; }
    R.waveState = 'intermission';
    R.waveClearT = 2.0;
    showWaveBanner(`WAVE ${pad2(R.wave)} CLEARED`, 'CATCH YOUR BREATH', 'clear');
    playSfx('playWave');
  }
}

function startStage(node) {
  if (!profile || !node || !canPlayNode(profile, node)) return false;
  if (R) { cleanupStage(); R = null; }
  audio.unlock();
  const loadout = computeLoadout(profile);
  R = createRun(node, loadout);
  P = createPlayerState(loadout);
  R.player = P;

  screen = 'stage';
  paused = false;
  levelUpOpen = false;
  firing = false;
  rmbDrag = false;
  camShake = 0;
  hitFx = 0;
  if (feel) feel.reset();
  if (floaters) floaters.clear();
  clearKeys();
  dom['entry-screen'].hidden = true;
  dom['hub-screen'].hidden = true;
  dom['result-overlay'].hidden = true;
  dom['pause-overlay'].hidden = true;
  dom['levelup-overlay'].hidden = true;
  dom.hud.hidden = false;
  dom['wave-banner'].className = 'wave-banner';
  dom['hud-toast'].className = 'hud-toast';
  dom['hud-allies'].__sig = null;

  const look = BIOME_LOOK[node.biome] || BIOME_LOOK.midtown;
  setLighting(look.lighting);
  audio.setMusicState({ playing: true, boss: false });

  const pos = playerSim.state.pos;
  pos.set(0, groundHeightAt(0, 3.3), 3.3);
  playerSim.state.vel.set(0, 0, 0);
  playerSim.state.onGround = true;
  playerSim.state.tagFactor = 1;
  playerSim.resolveWorld();
  pos.y = groundHeightAt(pos.x, pos.z);
  camYaw = Math.PI;
  camPitch = -0.15;
  playerAnim.setBodyYaw(camYaw);
  playerAbility.reset();
  playerClothPrev = null;

  buildTiles();
  spawnAllies();
  resetBounty();
  prewarmStageRigs(node);
  startWave(1);
  toast('SIPHON HEROES BELOW 35% HP TO STEAL THEIR POWER', 'gold');
  updateHud();
  requestPointerLock();
  return true;
}

function cleanupStage() {
  if (!R) return;
  for (const e of R.enemies) {
    if (e.beam) destroyEnemyBeam(e);
    if (e.rig) releaseRig(e);
    if (e.marker && e.marker.parent) e.marker.parent.remove(e.marker);
  }
  R.enemies.length = 0;
  for (const p of R.projectiles) { if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh); }
  R.projectiles.length = 0;
  for (const tg of R.telegraphs) removeTelegraph(tg);
  R.telegraphs.length = 0;
  for (const z of R.zones) removeZone(z);
  R.zones.length = 0;
  for (const t of R.tiles) { scene.remove(t.ring); scene.remove(t.disc); t.mat.dispose(); t.discMat.dispose(); }
  R.tiles.length = 0;
  for (const a of R.allies) { if (a.mesh) { scene.remove(a.mesh); disposeAllyMesh(a.mesh); } }
  R.allies.length = 0;
  if (siphonTether) siphonTether.visible = false;
  if (siphonRing) siphonRing.visible = false;
  if (overbeamMesh) overbeamMesh.visible = false;
  if (guardOrbit) guardOrbit.visible = false;
  if (wardDome) wardDome.visible = false;
  if (P) { P.siphonOn = false; P.overbeam = null; P.guardT = 0; P.wardT = 0; }
  audio.setSiphonHum(false, 0);
}

/* ==========================================================================
   Enemy rig pools, spawning, procedural animation and update loop
   ========================================================================== */
function acquireRig(rigKey) {
  const pool = rigPools[rigKey] || (rigPools[rigKey] = []);
  let rig = pool.pop();
  if (!rig) {
    const builder = RIG_BUILDERS[rigKey];
    rig = builder({ profile: '3P_worldmodel', faction: 'ENEMY' });
  }
  rig.root.visible = true;
  rig.setFaction('ENEMY');
  enableShadowLayer(rig.root);
  return rig;
}
function releaseRig(e) {
  const rig = e.rig;
  if (!rig) return;
  if (rig.root.parent) rig.root.parent.remove(rig.root);
  e.rig = null;
  const pool = rigPools[e.def.rigKey] || (rigPools[e.def.rigKey] = []);
  pool.push(rig);
}
function prewarmStageRigs(node) {
  const need = new Set();
  for (const w of node.waves || []) for (const t of w.queue || []) { const d = ENEMY_DEFS[t]; if (d) need.add(d.rigKey); }
  if (node.boss) { const d = ENEMY_DEFS[node.boss.type]; if (d) need.add(d.rigKey); }
  for (const key of need) {
    const pool = rigPools[key] || (rigPools[key] = []);
    if (pool.length) continue;
    const builder = RIG_BUILDERS[key];
    if (!builder) continue;
    const rig = builder({ profile: '3P_worldmodel', faction: 'ENEMY' });
    if (rig.root.parent) rig.root.parent.remove(rig.root);
    pool.push(rig);
  }
}

function pickSpawnPoint() {
  const pos = playerSim.state.pos;
  for (let tries = 0; tries < 26; tries++) {
    const a = Math.random() * TAU;
    const r = 8.5 + Math.random() * 3.8;
    const x = clamp(pos.x + Math.cos(a) * r, PLAY_BOUNDS.minX + 0.8, PLAY_BOUNDS.maxX - 0.8);
    const z = clamp(pos.z + Math.sin(a) * r * 0.85, PLAY_BOUNDS.minZ + 0.8, PLAY_BOUNDS.maxZ - 0.8);
    if (Math.hypot(x - pos.x, z - pos.z) < 6.0) continue;
    let clear = true;
    for (const e of R.enemies) {
      if (e.alive && Math.hypot(e.x - x, e.z - z) < 2.2) { clear = false; break; }
    }
    if (clear) return { x, z };
  }
  return { x: PLAY_BOUNDS.minX + 1.5, z: 0 };
}

function createMarker(color, boss) {
  const mesh = new THREE.Mesh(markerGeo, getMarkerMat(color));
  mesh.scale.setScalar(boss ? 2.0 : 1.0);
  return mesh;
}

function spawnEnemy(type, opts = {}) {
  const def = ENEMY_DEFS[type];
  if (!def) return null;
  const boss = opts.boss || null;
  const wave = Math.max(1, R.wave);
  const stageId = R.node.id;
  const hpMult = (1 + 0.09 * Math.max(0, wave - 1)) * (1 + 0.10 * (stageId - 1)) * (boss ? (2.8 + 0.16 * (stageId - 1)) : 1);
  const pos = opts.pos || pickSpawnPoint();
  const id = R.nextId++;
  const rig = acquireRig(def.rigKey);
  const maxHp = Math.round(def.hp * hpMult);
  const e = {
    id, type, def, rig,
    x: pos.x, z: pos.z, y: groundHeightAt(pos.x, pos.z), vx: 0, vz: 0, yaw: 0, yawTarget: 0,
    hp: maxHp, maxHp, alive: true, spawnT: 0.55, age: 0,
    isBoss: !!boss, bossName: boss ? boss.name : null, phase2: false,
    xp: Math.round(def.xp * (boss ? 3 : 1)), score: def.score * (boss ? 6 : 1),
    radius: def.radius * (boss ? 1.22 : 1), scale: boss ? 1.24 : 1.0,
    fireT: boss ? 0.9 : rand(1.3, 2.2), specialT: rand(2.4, 3.8), beamCd: rand(5.0, 7.0),
    orbitDir: Math.random() < 0.5 ? -1 : 1,
    orbitAngle: Math.atan2(pos.z - playerSim.state.pos.z, pos.x - playerSim.state.pos.x),
    rootT: 0, stunT: 0, slowT: 0, markT: 0, knockVx: 0, knockVz: 0, hitFlash: 0, castT: 0,
    beam: null, lungeT: 0, lungeDx: 0, lungeDz: 1, lungeHit: false,
    walkPhase: Math.random() * TAU, phase: rand(0, TAU), marker: null,
  };
  rig.root.name = `Enemy_${type}_${id}`;
  scene.add(rig.root);
  e.marker = createMarker(def.color, boss);
  e.marker.position.set(e.x, e.y + 0.045, e.z);
  scene.add(e.marker);
  R.enemies.push(e);
  spawnRing(e.x, e.z, def.color, 0.4, boss ? 3.2 : 1.6, 0.45, 0.9);
  burstAt(e.x, 1.0, e.z, def.color, 8, 3.5);
  if (boss) {
    R.bossSpawned = true;
    audio.setMusicState({ playing: true, boss: true });
    toast(`${boss.name} ENTERS THE ARENA`, 'red');
    playSfx('playWave');
  }
  return e;
}

function animateEnemy(e, dt) {
  const rig = e.rig;
  if (!rig) return;
  const B = rig.bones;
  const time = elapsed;
  const speed = Math.hypot(e.vx, e.vz);
  const moving = speed > 0.25 && e.spawnT <= 0 && e.rootT <= 0 && e.stunT <= 0;
  e.walkPhase += dt * (moving ? 4.6 + speed * 1.15 : 2.0);
  const amp = moving ? clamp01(speed / Math.max(0.5, e.def.speed)) : 0;
  const sw = Math.sin(e.walkPhase) * 0.62 * amp;
  e.yaw = angleLerp(e.yaw, e.yawTarget ?? e.yaw, 1 - Math.exp(-dt * e.def.yawSpeed));
  const spawnK = e.spawnT > 0 ? 1 - e.spawnT / 0.55 : 1;
  const sc = e.scale * (0.35 + 0.65 * easeOutCubic(spawnK));
  rig.root.position.set(e.x, e.y, e.z);
  rig.root.rotation.set(0, e.yaw, 0);
  rig.root.scale.set(sc, sc, sc);

  const cast = clamp01(e.castT / 0.42);
  const stunned = e.stunT > 0 ? 1 : 0;
  const rooted = e.rootT > 0 ? 1 : 0;
  const bob = Math.abs(Math.sin(e.walkPhase)) * 0.03 * amp;
  const set = (bone, x, y, z) => { const b = B[bone]; if (b) b.rotation.set(x, y, z, 'XYZ'); };

  if (B.Hips) {
    B.Hips.position.set(0, rig.dims.hipsY + bob - 0.04 * stunned, 0);
    B.Hips.rotation.set(0.02 + 0.06 * amp + 0.2 * stunned, 0, Math.sin(e.walkPhase) * 0.04 * amp);
  }
  set('Spine', 0.03 * amp + 0.24 * stunned + 0.03 * cast, 0, 0);
  set('Spine1', Math.sin(time * 1.4 + e.phase) * 0.02 + 0.1 * stunned, Math.sin(e.walkPhase) * 0.05 * amp, 0);
  set('Neck', -0.04 * stunned, Math.sin(time * 0.8 + e.phase) * 0.14, 0);
  set('Head', 0.02 + 0.06 * cast - 0.1 * stunned, Math.sin(time * 0.6 + e.phase * 1.7) * 0.12, 0);

  // legs
  set('UpperLeg_L', -sw - 0.06, 0, 0.03);
  set('UpperLeg_R', sw - 0.06, 0, -0.03);
  set('LowerLeg_L', Math.max(0, -Math.sin(e.walkPhase)) * 0.85 * amp + 0.07 + 0.18 * stunned, 0, 0);
  set('LowerLeg_R', Math.max(0, Math.sin(e.walkPhase)) * 0.85 * amp + 0.07 + 0.18 * stunned, 0, 0);
  set('Foot_L', sw * 0.3 - 0.04, 0, 0);
  set('Foot_R', -sw * 0.3 - 0.04, 0, 0);

  // arms: relaxed swing, right arm raises to cast
  set('Shoulder_L', 0, 0, 0);
  set('Shoulder_R', 0, 0, 0);
  set('UpperArm_L', -0.06 + sw * 0.5 + 0.5 * stunned, 0, 0.09);
  set('UpperArm_R', -0.06 - sw * 0.5 - 1.05 * cast + 0.5 * stunned, 0, -0.09);
  set('Forearm_L', -0.28 - 0.15 * amp, 0, 0);
  set('Forearm_R', -0.28 - 0.22 * cast - 0.12 * amp, 0, 0);
  set('Hand_L', 0, 0, 0);
  set('Hand_R', -0.25 * cast, 0, 0);

  if (rooted) {
    set('UpperArm_L', -0.4, 0, 0.6);
    set('UpperArm_R', -0.4, 0, -0.6);
    set('Forearm_L', -1.0, 0, 0);
    set('Forearm_R', -1.0, 0, 0);
  }
}

function steerToward(e, tx, tz, speed, dt) {
  const dx = tx - e.x, dz = tz - e.z;
  const l = Math.hypot(dx, dz);
  if (l < 0.05) {
    const k = Math.min(1, dt * 6);
    e.vx += (0 - e.vx) * k;
    e.vz += (0 - e.vz) * k;
  } else {
    const slowMul = e.slowT > 0 ? 0.55 : 1;
    const tvx = (dx / l) * speed * slowMul;
    const tvz = (dz / l) * speed * slowMul;
    const k = 1 - Math.exp(-dt * 6);
    e.vx += (tvx - e.vx) * k;
    e.vz += (tvz - e.vz) * k;
  }
  e.x += e.vx * dt;
  e.z += e.vz * dt;
}

function keepRange(e, dist, nx, nz, wantMin, wantMax, speed, dt) {
  if (dist > wantMax) steerToward(e, e.x + nx * 5, e.z + nz * 5, speed, dt);
  else if (dist < wantMin) steerToward(e, e.x - nx * 5, e.z - nz * 5, speed, dt);
  else steerToward(e, e.x + (-nz) * e.orbitDir * 4, e.z + nx * e.orbitDir * 4, speed * 0.72, dt);
}

function clampEnemyPos(e) {
  e.x = clamp(e.x, PLAY_BOUNDS.minX, PLAY_BOUNDS.maxX);
  e.z = clamp(e.z, PLAY_BOUNDS.minZ, PLAY_BOUNDS.maxZ);
}

function updateEnemies(dt) {
  if (R.enemies.some((e) => !e.alive)) R.enemies = R.enemies.filter((e) => e.alive);
  const pos = playerSim.state.pos;
  for (const e of R.enemies) {
    if (!e.alive) continue;
    e.age += dt;
    if (e.spawnT > 0) e.spawnT = Math.max(0, e.spawnT - dt);
    if (e.rootT > 0) e.rootT = Math.max(0, e.rootT - dt);
    if (e.stunT > 0) e.stunT = Math.max(0, e.stunT - dt);
    if (e.slowT > 0) e.slowT = Math.max(0, e.slowT - dt);
    if (e.markT > 0) e.markT = Math.max(0, e.markT - dt);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.castT > 0) e.castT = Math.max(0, e.castT - dt);

    e.x += e.knockVx * dt;
    e.z += e.knockVz * dt;
    const kd = Math.exp(-dt * 8);
    e.knockVx *= kd;
    e.knockVz *= kd;

    if (e.rootT > 0 || e.stunT > 0 || e.spawnT > 0) {
      e.vx = 0;
      e.vz = 0;
    } else if (e.beam) {
      updateEnemyBeam(e, dt);
      e.vx = 0;
      e.vz = 0;
    } else {
      const dx = pos.x - e.x, dz = pos.z - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      e.yawTarget = Math.atan2(dx, dz);
      updateEnemyAI(e, dt, dx, dz, dist);
    }
    clampEnemyPos(e);
    if (e.beam) {
      e.beam.mesh.position.set(e.x, e.y + 0.06, e.z);
    }
    e.y += (groundHeightAt(e.x, e.z) - e.y) * Math.min(1, dt * 14);
    if (e.marker) {
      e.marker.position.set(e.x, e.y + 0.045, e.z);
      e.marker.rotation.y += dt * 1.6;
    }
    animateEnemy(e, dt);
  }

  // soft pairwise separation so heroes fan out instead of stacking
  for (let i = 0; i < R.enemies.length; i++) {
    const a = R.enemies[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < R.enemies.length; j++) {
      const c = R.enemies[j];
      if (!c.alive) continue;
      const dx = c.x - a.x, dz = c.z - a.z;
      const d = Math.hypot(dx, dz) || 0.001;
      const minD = a.radius + c.radius + 0.35;
      if (d < minD) {
        const push = (minD - d) * 0.5;
        const ux = dx / d, uz = dz / d;
        a.x -= ux * push; a.z -= uz * push;
        c.x += ux * push; c.z += uz * push;
        a.knockVx -= ux * 1.4; a.knockVz -= uz * 1.4;
        c.knockVx += ux * 1.4; c.knockVz += uz * 1.4;
      }
    }
  }
  // enemies slide around Doom, never through him
  for (const e of R.enemies) {
    if (!e.alive || e.spawnT > 0.2) continue;
    const dx = e.x - pos.x, dz = e.z - pos.z;
    const d = Math.hypot(dx, dz) || 0.001;
    const minD = e.radius + 0.62;
    if (d < minD) {
      const push = Math.min(minD - d, minD * 0.5);
      const ux = dx / d, uz = dz / d;
      e.x += ux * push;
      e.z += uz * push;
      e.knockVx += ux * push * 4;
      e.knockVz += uz * push * 4;
    }
    clampEnemyPos(e);
  }
}

/* ==========================================================================
   Hero AI kits (ported from Doom's Campaign 2D combat.js)
   ========================================================================== */
function fireWeb(e, nx, nz) {
  const pos = playerSim.state.pos;
  const vel = playerSim.state.vel;
  const sx = e.x + nx * 0.7, sz = e.z + nz * 0.7;
  const speed = 10.5;
  const d = Math.hypot(pos.x - sx, pos.z - sz) || 1;
  const lead = Math.min(0.35, d / (speed * 2.4));
  const tx = pos.x + vel.x * lead, tz = pos.z + vel.z * lead;
  const base = Math.atan2(tx - sx, tz - sz);
  const fan = e.phase2 ? [-0.3, 0, 0.3] : [0];
  for (const off of fan) {
    const a = base + off;
    spawnProjectile({
      owner: 'enemy', kind: 'web', x: sx, z: sz, y: 1.05,
      vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, radius: 0.17,
      damage: (e.isBoss ? 8 : 6) * R.dmgMult, life: 2.8, color: 0xf2f6ff, slow: 1.5, hitIds: new Set(),
    });
  }
  playSfx('playWeb');
}

function updateEnemyAI(e, dt, dx, dz, dist) {
  const pos = playerSim.state.pos;
  const nx = dx / dist, nz = dz / dist;
  const sp = e.def.speed * (e.phase2 ? 1.15 : 1);
  const cast = () => { e.castT = Math.max(e.castT, 0.42); };

  switch (e.type) {
    case 'spider': {
      e.orbitAngle += e.orbitDir * (e.phase2 ? 1.9 : 1.35) * dt;
      const rr = e.phase2 ? 4.6 : 3.9;
      steerToward(e, pos.x + Math.cos(e.orbitAngle) * rr, pos.z + Math.sin(e.orbitAngle) * rr, sp, dt);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.phase2 ? 1.05 : 1.55) * rand(0.9, 1.15);
        cast();
        fireWeb(e, nx, nz);
      }
      e.specialT -= dt;
      if (e.specialT <= 0) { e.specialT = rand(2.6, 4.0); e.orbitDir *= -1; }
      break;
    }
    case 'strange': {
      keepRange(e, dist, nx, nz, 5.6, 8.2, sp, dt);
      e.specialT -= dt;
      if (e.specialT <= 0) {
        e.specialT = rand(4.6, 6.2);
        const a = rand(0, TAU), r = rand(5, 7.5);
        const px = clamp(pos.x + Math.cos(a) * r, PLAY_BOUNDS.minX + 1.5, PLAY_BOUNDS.maxX - 1.5);
        const pz = clamp(pos.z + Math.sin(a) * r, PLAY_BOUNDS.minZ + 1.5, PLAY_BOUNDS.maxZ - 1.5);
        if (Math.hypot(px - e.x, pz - e.z) > 2.0) {
          spawnRing(e.x, e.z, 0xffd600, 0.4, 1.3, 0.32, 0.85);
          e.x = px; e.z = pz; e.vx = 0; e.vz = 0;
          spawnRing(px, pz, 0xffd600, 0.3, 1.5, 0.36, 0.9);
          burstAt(px, 1.1, pz, 0xffd600, 8, 3);
          playSfx('playOrb');
        }
      }
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.phase2 ? 1.65 : 2.35) * rand(0.9, 1.1);
        cast();
        startEnemyBeam(e, {
          color: 0xffd600, dmg: 16 * R.dmgMult, teleDur: e.phase2 ? 0.62 : 0.82,
          activeDur: e.phase2 ? 0.4 : 0.32, range: 18, width: 0.95,
        });
      }
      break;
    }
    case 'thor': {
      keepRange(e, dist, nx, nz, 2.8, 4.2, sp, dt);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.phase2 ? 1.7 : 2.3) * rand(0.9, 1.1);
        cast();
        const speed = 12;
        spawnProjectile({
          owner: 'enemy', kind: 'hammer', x: e.x + nx * 0.9, z: e.z + nz * 0.9, y: 1.2,
          vx: nx * speed, vz: nz * speed, radius: 0.36, damage: 18 * R.dmgMult, life: 2.6,
          color: 0x9fe6ff, glow: true, boomerang: true, outTime: e.phase2 ? 0.55 : 0.85,
          enemyRef: e, hitIds: new Set(),
        });
        playSfx('playLunge');
      }
      e.specialT -= dt;
      if (e.specialT <= 0) {
        e.specialT = e.phase2 ? 2.6 : 4.2;
        const count = e.phase2 ? 3 : 2;
        for (let i = 0; i < count; i++) {
          const off = (i - (count - 1) / 2) * 2.2;
          const sx = clamp(pos.x + rand(-2.6, 2.6) + off, PLAY_BOUNDS.minX, PLAY_BOUNDS.maxX);
          const sz = clamp(pos.z + rand(-2.6, 2.6), PLAY_BOUNDS.minZ, PLAY_BOUNDS.maxZ);
          lightningStrikePlayer(sx, sz, 2.1, 0x9fe6ff, 20 * R.dmgMult, 0.95);
        }
      }
      break;
    }
    case 'wanda': {
      e.orbitAngle += e.orbitDir * 1.1 * dt;
      steerToward(e, pos.x + Math.cos(e.orbitAngle) * 5.0, pos.z + Math.sin(e.orbitAngle) * 4.6, sp, dt);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.phase2 ? 1.15 : 1.7) * rand(0.9, 1.1);
        cast();
        const n = e.phase2 ? 3 : 1;
        const base = Math.atan2(dx, dz);
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.3;
          spawnProjectile({
            owner: 'enemy', kind: 'hex', x: e.x + Math.sin(a) * 0.7, z: e.z + Math.cos(a) * 0.7, y: 1.25,
            vx: Math.sin(a) * 8.5, vz: Math.cos(a) * 8.5, radius: 0.19, damage: 9 * R.dmgMult,
            life: 3.2, color: 0xff2d6f, glow: true, homing: 2.2, hitIds: new Set(),
          });
        }
        playSfx('playOrb');
      }
      e.specialT -= dt;
      if (e.specialT <= 0) {
        e.specialT = e.phase2 ? 3.2 : 4.8;
        const zx = pos.x, zz = pos.z;
        spawnTelegraphCircle({
          x: zx, z: zz, radius: 2.4, teleDur: 0.85, color: 0xff2d6f, onFire: () => {
            spawnZone({ x: zx, z: zz, radius: 2.4, dur: 3.0, color: 0xff2d6f, kind: 'hex', dmg: 8 * R.dmgMult, tick: 0.35 });
          },
        });
      }
      break;
    }
    case 'reed': {
      keepRange(e, dist, nx, nz, 3.2, 5.2, sp, dt);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.phase2 ? 1.4 : 1.9) * rand(0.9, 1.1);
        cast();
        const base = Math.atan2(dx, dz);
        const n = e.phase2 ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.16;
          spawnProjectile({
            owner: 'enemy', kind: 'stretch', x: e.x + Math.sin(a) * 0.6, z: e.z + Math.cos(a) * 0.6, y: 1.05,
            vx: Math.sin(a) * 14, vz: Math.cos(a) * 14, radius: 0.17, damage: 8 * R.dmgMult,
            life: 1.5, color: 0xe8f0ff, glow: true, hitIds: new Set(),
          });
        }
        playSfx('playWeb');
      }
      e.specialT -= dt;
      if (e.specialT <= 0) {
        e.specialT = e.phase2 ? 2.4 : 3.4;
        e.lungeT = 0.34; e.lungeDx = nx; e.lungeDz = nz; e.lungeHit = false;
        playSfx('playLunge');
      }
      if (e.lungeT > 0) {
        e.lungeT -= dt;
        e.x += e.lungeDx * 11 * dt; e.z += e.lungeDz * 11 * dt;
        e.vx = e.lungeDx * 8; e.vz = e.lungeDz * 8;
        if (!e.lungeHit && Math.hypot(pos.x - e.x, pos.z - e.z) < 1.15) {
          e.lungeHit = true;
          hitPlayer(14 * R.dmgMult, e.x, e.z);
          burstAt(pos.x, 1.1, pos.z, 0xe8f0ff, 6, 3.4);
        }
      }
      break;
    }
    case 'mordo': {
      keepRange(e, dist, nx, nz, 4.4, 6.6, sp, dt);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.phase2 ? 1.3 : 1.8) * rand(0.9, 1.1);
        cast();
        const base = Math.atan2(dx, dz);
        const n = e.phase2 ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.18;
          spawnProjectile({
            owner: 'enemy', kind: 'bolt', x: e.x + Math.sin(a) * 0.6, z: e.z + Math.cos(a) * 0.6, y: 1.1,
            vx: Math.sin(a) * 12, vz: Math.cos(a) * 12, radius: 0.17, damage: 8 * R.dmgMult,
            life: 1.8, color: 0x8ff0c4, glow: true, hitIds: new Set(),
          });
        }
        playSfx('playOrb');
      }
      e.specialT -= dt;
      if (e.specialT <= 0) {
        e.specialT = e.phase2 ? 3.4 : 4.6;
        const zx = pos.x, zz = pos.z;
        spawnTelegraphCircle({
          x: zx, z: zz, radius: 2.3, teleDur: 0.65, color: 0x8ff0c4, onFire: () => {
            spawnZone({ x: zx, z: zz, radius: 2.3, dur: 4.0, color: 0x8ff0c4, kind: 'dashSlow' });
          },
        });
        const r = 3.2, ex = e.x, ez = e.z;
        spawnTelegraphCircle({
          x: ex, z: ez, radius: r, teleDur: 0.8, color: 0xffd600, onFire: () => {
            if (Math.hypot(pos.x - ex, pos.z - ez) <= r + 0.2) hitPlayer(18 * R.dmgMult, ex, ez);
            spawnRing(ex, ez, 0xffd600, 0.4, r * 1.1, 0.35, 0.9);
            burstAt(ex, 0.3, ez, 0xffd600, 14, 5);
            playSfx('playThunder');
          },
        });
      }
      break;
    }
    case 'wong': {
      keepRange(e, dist, nx, nz, 5.6, 8.0, sp, dt);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.phase2 ? 1.1 : 1.5) * rand(0.9, 1.1);
        cast();
        const base = Math.atan2(dx, dz);
        const n = e.phase2 ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.2;
          spawnProjectile({
            owner: 'enemy', kind: 'bolt', x: e.x + Math.sin(a) * 0.6, z: e.z + Math.cos(a) * 0.6, y: 1.1,
            vx: Math.sin(a) * 12.5, vz: Math.cos(a) * 12.5, radius: 0.17, damage: 10 * R.dmgMult,
            life: 1.8, color: 0xffd600, glow: true, hitIds: new Set(),
          });
        }
        playSfx('playOrb');
      }
      e.specialT -= dt;
      if (e.specialT <= 0) {
        e.specialT = e.phase2 ? 4.2 : 5.6;
        e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * 0.06));
        spawnRing(e.x, e.z, 0xffd600, 0.4, 2.0, 0.5, 0.85);
        playSfx('playWardChime');
      }
      break;
    }
    case 'cap': {
      keepRange(e, dist, nx, nz, 3.6, 5.4, sp, dt);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.phase2 ? 1.4 : 2.0) * rand(0.9, 1.1);
        cast();
        const a = Math.atan2(dx, dz);
        spawnProjectile({
          owner: 'enemy', kind: 'shield', x: e.x + Math.sin(a) * 0.7, z: e.z + Math.cos(a) * 0.7, y: 1.15,
          vx: Math.sin(a) * 12, vz: Math.cos(a) * 12, radius: 0.34, damage: 12 * R.dmgMult,
          life: 5.0, color: 0x6fd8ff, glow: true, bounce: e.phase2 ? 4 : 3, hitIds: new Set(),
        });
        playSfx('playRicochet');
      }
      e.specialT -= dt;
      if (e.specialT <= 0) {
        e.specialT = e.phase2 ? 3.0 : 4.4;
        e.lungeT = 0.28; e.lungeDx = nx; e.lungeDz = nz; e.lungeHit = false;
        spawnRing(e.x, e.z, 0x6fd8ff, 0.3, 1.2, 0.3, 0.8);
      }
      if (e.lungeT > 0) {
        e.lungeT -= dt;
        e.x += e.lungeDx * 10 * dt;
        e.z += e.lungeDz * 10 * dt;
        if (!e.lungeHit && Math.hypot(pos.x - e.x, pos.z - e.z) < 1.1) {
          e.lungeHit = true;
          hitPlayer(12 * R.dmgMult, e.x, e.z);
          playSfx('playShieldClang', 1);
        }
      }
      break;
    }
    case 'ironman': {
      keepRange(e, dist, nx, nz, 5.4, 8.0, sp, dt);
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT = (e.phase2 ? 1.05 : 1.5) * rand(0.9, 1.1);
        cast();
        const base = Math.atan2(dx, dz);
        for (const off of [-0.06, 0.06]) {
          const a = base + off;
          spawnProjectile({
            owner: 'enemy', kind: 'repulsor', x: e.x + Math.sin(a) * 0.7, z: e.z + Math.cos(a) * 0.7, y: 1.15,
            vx: Math.sin(a) * 15, vz: Math.cos(a) * 15, radius: 0.15, damage: 8 * R.dmgMult,
            life: 1.6, color: 0xffb347, glow: true, hitIds: new Set(),
          });
        }
        playSfx('playOrb');
      }
      e.specialT -= dt;
      if (e.specialT <= 0) {
        e.specialT = e.phase2 ? 3.0 : 4.4;
        cast();
        const n = e.phase2 ? 8 : 6;
        const base = Math.atan2(dx, dz);
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.24;
          spawnProjectile({
            owner: 'enemy', kind: 'missile', x: e.x + Math.sin(a) * 0.6, z: e.z + Math.cos(a) * 0.6, y: 1.35,
            vx: Math.sin(a) * 7, vz: Math.cos(a) * 7, radius: 0.18, damage: 9 * R.dmgMult,
            life: 3.4, color: 0xff8a3c, glow: true, homing: 1.15, hitIds: new Set(),
          });
        }
        playSfx('playMissile');
      }
      e.beamCd -= dt;
      if (e.beamCd <= 0) {
        e.beamCd = e.phase2 ? 4.2 : 6.0;
        cast();
        startEnemyBeam(e, {
          color: 0x8ff2ff, dmg: 24 * R.dmgMult, teleDur: e.phase2 ? 0.72 : 0.9,
          activeDur: e.phase2 ? 0.62 : 0.5, range: 22, width: e.phase2 ? 1.35 : 1.0, fireSfx: 'playUnibeamBlast',
        });
      }
      break;
    }
    default:
      steerToward(e, pos.x, pos.z, sp * 0.5, dt);
      break;
  }
}

/* ==========================================================================
   Enemy beams, projectiles, telegraphs, zones & lightning
   ========================================================================== */
function startEnemyBeam(e, cfg) {
  const group = new THREE.Group();
  const teleMat = new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const tele = new THREE.Mesh(beamGeo, teleMat);
  tele.scale.set(cfg.width * 0.45, 1, cfg.range);
  group.add(tele);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const core = new THREE.Mesh(beamGeo, coreMat);
  core.scale.set(cfg.width * 0.2, 1, cfg.range);
  core.position.y = 0.02;
  core.visible = false;
  group.add(core);
  group.position.set(e.x, e.y + 0.06, e.z);
  scene.add(group);
  const yaw = Math.atan2(playerSim.state.pos.x - e.x, playerSim.state.pos.z - e.z);
  group.rotation.y = yaw;
  e.beam = { cfg, mesh: group, tele, core, teleMat, coreMat, state: 'tele', t: 0, yaw, tickT: 0 };
  playSfx('playBeamCharge');
}

function destroyEnemyBeam(e) {
  const b = e.beam;
  if (!b) return;
  scene.remove(b.mesh);
  b.teleMat.dispose();
  b.coreMat.dispose();
  e.beam = null;
}

function updateEnemyBeam(e, dt) {
  const b = e.beam;
  const cfg = b.cfg;
  const pos = playerSim.state.pos;
  b.t += dt;
  if (b.state === 'tele') {
    const k = clamp01(b.t / cfg.teleDur);
    b.tele.scale.x = cfg.width * (0.3 + 0.5 * k);
    b.teleMat.opacity = 0.2 + 0.32 * k;
    if (Math.random() < dt * 24) {
      const r = rand(1, cfg.range);
      spawnParticle({ x: e.x + Math.sin(b.yaw) * r + rand(-0.15, 0.15), y: 0.12, z: e.z + Math.cos(b.yaw) * r + rand(-0.15, 0.15), vx: 0, vy: rand(0.6, 1.8), vz: 0, life: 0.3, color: cfg.color, grav: 1, drag: 1.2 });
    }
    if (k >= 1) {
      b.state = 'active';
      b.t = 0;
      b.yaw = Math.atan2(pos.x - e.x, pos.z - e.z);
      b.core.visible = true;
      b.tickT = 0;
      playSfx(cfg.fireSfx || 'playBeamFire');
    }
  } else {
    const k = clamp01(b.t / cfg.activeDur);
    if (k < 0.45) b.yaw = angleLerp(b.yaw, Math.atan2(pos.x - e.x, pos.z - e.z), Math.min(1, dt * 2.2));
    const w = cfg.width * (1.15 - 0.3 * k);
    b.tele.scale.x = w;
    b.teleMat.opacity = 0.55;
    b.core.scale.x = w * 0.3;
    b.coreMat.opacity = 0.95 - 0.5 * k * k;
    b.core.position.y = 0.02 + Math.sin(b.t * 70) * 0.008;
    const ex = e.x + Math.sin(b.yaw) * cfg.range, ez = e.z + Math.cos(b.yaw) * cfg.range;
    const d = distPointSeg2D(pos.x, pos.z, e.x, e.z, ex, ez);
    b.tickT -= dt;
    if (d <= w * 0.5 + 0.32 && b.tickT <= 0) {
      b.tickT = 0.3;
      hitPlayer(cfg.dmg, e.x, e.z);
    }
    if (Math.random() < dt * 34) {
      const r = rand(1, cfg.range);
      spawnParticle({ x: e.x + Math.sin(b.yaw) * r + rand(-0.12, 0.12), y: rand(0.15, 0.5), z: e.z + Math.cos(b.yaw) * r + rand(-0.12, 0.12), vx: rand(-1, 1), vy: rand(0.5, 2.2), vz: rand(-1, 1), life: 0.3, color: cfg.color, grav: 1, drag: 1.2 });
    }
    if (b.t >= cfg.activeDur) {
      destroyEnemyBeam(e);
      return;
    }
  }
  b.mesh.position.set(e.x, e.y + 0.06, e.z);
  b.mesh.rotation.y = b.yaw;
}

let projSerial = 1;
function spawnProjectile(cfg) {
  const mats = getProjMats(cfg.color || 0xffffff);
  const r = cfg.radius || 0.16;
  const y = cfg.y ?? 1.1;
  const mesh = new THREE.Mesh(sphereGeo, mats.mesh);
  mesh.scale.setScalar(r);
  mesh.position.set(cfg.x, y, cfg.z);
  const glow = new THREE.Sprite(mats.glow);
  glow.scale.setScalar((cfg.glow ? 0.95 : 0.6) / Math.max(r, 0.05));
  mesh.add(glow);
  scene.add(mesh);
  const p = {
    pid: projSerial++, mesh, x: cfg.x, y, z: cfg.z, radius: r, age: 0, dead: false,
    owner: cfg.owner, kind: cfg.kind, vx: cfg.vx || 0, vz: cfg.vz || 0,
    damage: cfg.damage || 0, life: cfg.life || 2, color: cfg.color || 0xffffff,
    pierce: cfg.pierce || 0, bounce: cfg.bounce ?? null, homing: cfg.homing || 0,
    boomerang: !!cfg.boomerang, outT: cfg.outTime ?? 0.8, enemyRef: cfg.enemyRef || null,
    slow: cfg.slow || 0, hitIds: cfg.hitIds || new Set(),
  };
  R.projectiles.push(p);
  return p;
}

function updateProjectiles(dt) {
  const pos = playerSim.state.pos;
  for (const p of R.projectiles) {
    if (p.dead) continue;
    p.age += dt;
    p.life -= dt;
    if (p.life <= 0) { p.dead = true; continue; }

    if (p.owner === 'player') {
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.x < PLAY_BOUNDS.minX - 1.2 || p.x > PLAY_BOUNDS.maxX + 1.2 || p.z < PLAY_BOUNDS.minZ - 1.2 || p.z > PLAY_BOUNDS.maxZ + 1.2) {
        p.dead = true;
        continue;
      }
      for (const e of R.enemies) {
        if (!e.alive || e.spawnT > 0 || p.hitIds.has(e.id)) continue;
        const dx = e.x - p.x, dz = e.z - p.z;
        const rr = e.radius + p.radius;
        if (dx * dx + dz * dz <= rr * rr) {
          p.hitIds.add(e.id);
          damageEnemy(e, p.damage, p.vx * 0.6, p.vz * 0.6, p.kind === 'ally' || p.kind === 'hex' ? 'ally' : (p.kind === 'shield' || p.kind === 'disc') ? 'ult' : 'bolt');
          if (p.kind === 'hex' && e.alive) {
            e.slowT = Math.max(e.slowT, 1.5);
            if (!e.powerStolen) e.markT = Math.max(e.markT, 4);
          }
          burstAt(p.x, p.y, p.z, 0xffd24a, 3, 2.6, { life: 0.24 });
          if (p.pierce > 0) {
            p.pierce -= 1;
            if (p.kind === 'shield') {
              let nxt = null, nd = 13;
              for (const o of R.enemies) {
                if (!o.alive || o.spawnT > 0 || p.hitIds.has(o.id)) continue;
                const dd = Math.hypot(o.x - p.x, o.z - p.z);
                if (dd < nd) { nd = dd; nxt = o; }
              }
              if (nxt) {
                const sp = Math.hypot(p.vx, p.vz) || 19;
                const a = Math.atan2(nxt.x - p.x, nxt.z - p.z);
                p.vx = Math.sin(a) * sp;
                p.vz = Math.cos(a) * sp;
              }
            }
          } else { p.dead = true; break; }
        }
      }
    } else {
      if (p.homing && p.age < 2.6) {
        const dx = pos.x - p.x, dz = pos.z - p.z;
        const l = Math.hypot(dx, dz) || 1;
        const sp = Math.hypot(p.vx, p.vz) || 1;
        const k = 1 - Math.exp(-dt * p.homing);
        p.vx += ((dx / l) * sp - p.vx) * k;
        p.vz += ((dz / l) * sp - p.vz) * k;
      }
      if (p.boomerang) {
        p.outT -= dt;
        if (p.outT <= 0) {
          const e = p.enemyRef;
          if (!e || !e.alive) { p.dead = true; continue; }
          const dx = e.x - p.x, dz = e.z - p.z;
          const l = Math.hypot(dx, dz) || 1;
          const sp = Math.hypot(p.vx, p.vz) || 12;
          const k = 1 - Math.exp(-dt * 4.5);
          p.vx += ((dx / l) * sp - p.vx) * k;
          p.vz += ((dz / l) * sp - p.vz) * k;
          if (l < 1.1) { p.dead = true; continue; }
        }
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      let bounced = false;
      if (p.x < PLAY_BOUNDS.minX || p.x > PLAY_BOUNDS.maxX) { p.vx = -p.vx; p.x = clamp(p.x, PLAY_BOUNDS.minX, PLAY_BOUNDS.maxX); bounced = true; }
      if (p.z < PLAY_BOUNDS.minZ || p.z > PLAY_BOUNDS.maxZ) { p.vz = -p.vz; p.z = clamp(p.z, PLAY_BOUNDS.minZ, PLAY_BOUNDS.maxZ); bounced = true; }
      if (bounced) {
        if (p.bounce != null && p.bounce > 0) {
          p.bounce -= 1;
          p.hitIds = new Set();
          playSfx('playShieldClang', 0.5);
          burstAt(p.x, p.y, p.z, p.color, 4, 2.5);
        } else {
          p.dead = true;
          burstAt(p.x, p.y, p.z, p.color, 3, 2);
          continue;
        }
      }
      // Elastic Guard orbit deflects incoming fire back at nearby heroes
      if (P && P.guardT > 0 && Math.hypot(p.x - pos.x, p.z - pos.z) < 2.15) {
        p.dead = true;
        burstAt(p.x, p.y, p.z, 0xe8f0ff, 6, 3.4);
        playSfx('playShieldClang', 0.7);
        const a = Math.atan2(p.x - pos.x, p.z - pos.z) || rand(0, TAU);
        for (const e of R.enemies) {
          if (e.alive && e.spawnT <= 0 && Math.hypot(e.x - pos.x, e.z - pos.z) < 3.2) {
            damageEnemy(e, 14 * R.heroDmg, Math.sin(a) * 6, Math.cos(a) * 6, 'guard');
          }
        }
        continue;
      }
      const dx = p.x - pos.x, dz = p.z - pos.z;
      const rr = p.radius + 0.32;
      if (dx * dx + dz * dz <= rr * rr) {
        if (p.kind === 'web') {
          if (P && P.invulnT <= 0) {
            P.slowT = Math.max(P.slowT, p.slow || 1.4);
            burstAt(p.x, p.y, p.z, 0xf2f6ff, 8, 3);
            playSfx('playWeb');
          }
          p.dead = true;
          continue;
        }
        if (P && P.wardT > 0) {
          p.dead = true;
          burstAt(p.x, p.y, p.z, 0xffd24a, 6, 3.2);
          playSfx('playWardChime');
          continue;
        }
        hitPlayer(p.damage, p.x, p.z);
        burstAt(p.x, p.y, p.z, p.color, 6, 3);
        p.dead = true;
        continue;
      }
    }
    p.mesh.position.set(p.x, p.y, p.z);
    if (p.kind === 'shield' || p.kind === 'hammer') p.mesh.rotation.y += dt * 7;
  }

  let write = 0;
  for (let i = 0; i < R.projectiles.length; i++) {
    const p = R.projectiles[i];
    if (p.dead) { if (p.mesh.parent) p.mesh.parent.remove(p.mesh); continue; }
    R.projectiles[write++] = p;
  }
  R.projectiles.length = write;
}

const MAX_TELEGRAPHS = 16;
function removeTelegraph(tg) {
  if (tg.shape === 'circle') {
    scene.remove(tg.fill);
    scene.remove(tg.edge);
  } else {
    scene.remove(tg.group);
  }
  tg.fillMat.dispose();
  if (tg.edgeMat) tg.edgeMat.dispose();
}
function spawnTelegraphCircle({ x, z, radius, teleDur, color, onFire }) {
  if (!R || R.telegraphs.length >= MAX_TELEGRAPHS) return null;
  const y = groundHeightAt(x, z);
  const fillMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const fill = new THREE.Mesh(circleGeo, fillMat);
  fill.position.set(x, y + 0.08, z);
  fill.scale.setScalar(radius * 0.2);
  const edgeMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const edge = new THREE.Mesh(ringGeo, edgeMat);
  edge.position.set(x, y + 0.1, z);
  edge.scale.setScalar(radius);
  scene.add(fill, edge);
  const tg = { shape: 'circle', x, z, radius, t: 0, dur: teleDur, fill, edge, fillMat, edgeMat, onFire };
  R.telegraphs.push(tg);
  return tg;
}
function spawnTelegraphRect({ x, z, yaw, length, width, teleDur, color, onFire }) {
  if (!R || R.telegraphs.length >= MAX_TELEGRAPHS) return null;
  const y = groundHeightAt(x, z) + 0.085;
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yaw;
  const fillMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const fill = new THREE.Mesh(beamGeo, fillMat);
  fill.scale.set(width, 1, length);
  const edgeMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const s1 = new THREE.Mesh(beamGeo, edgeMat);
  s1.scale.set(0.09, 1, length);
  s1.position.set(width / 2, 0.02, 0);
  const s2 = new THREE.Mesh(beamGeo, edgeMat);
  s2.scale.set(0.09, 1, length);
  s2.position.set(-width / 2, 0.02, 0);
  group.add(fill, s1, s2);
  scene.add(group);
  const tg = { shape: 'rect', x, z, yaw, length, width, t: 0, dur: teleDur, group, fill, fillMat, edgeMat, onFire };
  R.telegraphs.push(tg);
  return tg;
}
function updateTelegraphs(dt) {
  for (let i = R.telegraphs.length - 1; i >= 0; i--) {
    const tg = R.telegraphs[i];
    tg.t += dt;
    const k = clamp01(tg.t / tg.dur);
    if (tg.shape === 'circle') {
      tg.fillMat.opacity = 0.10 + 0.24 * k;
      tg.edgeMat.opacity = 0.4 + 0.55 * k;
      tg.fill.scale.setScalar(tg.radius * (0.2 + 0.8 * k));
    } else {
      tg.fillMat.opacity = 0.08 + 0.26 * k;
      tg.edgeMat.opacity = 0.4 + 0.5 * k;
      tg.fill.scale.set(0.3 + 0.7 * k, 1, tg.length);
    }
    if (k >= 1) {
      const fn = tg.onFire;
      removeTelegraph(tg);
      R.telegraphs.splice(i, 1);
      if (fn && R && R.state === 'playing') fn();
    }
  }
}

function removeZone(zn) {
  scene.remove(zn.disc);
  scene.remove(zn.ring);
  zn.mat.dispose();
  zn.ringMat.dispose();
}
function spawnZone({ x, z, radius, dur, color, kind, dmg = 0, tick = 0.35 }) {
  const y = groundHeightAt(x, z);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const disc = new THREE.Mesh(circleGeo, mat);
  disc.position.set(x, y + 0.07, z);
  disc.scale.setScalar(radius);
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.set(x, y + 0.09, z);
  ring.scale.setScalar(radius);
  scene.add(disc, ring);
  R.zones.push({ x, z, radius, dur, kind, dmg, tick, tickT: 0.15, mat, ringMat, disc, ring });
  spawnRing(x, z, color, 0.3, radius, 0.3, 0.8);
}
function updateZones(dt) {
  const pos = playerSim.state.pos;
  for (let i = R.zones.length - 1; i >= 0; i--) {
    const zn = R.zones[i];
    zn.dur -= dt;
    if (zn.dur <= 0) { removeZone(zn); R.zones.splice(i, 1); continue; }
    const fade = clamp01(zn.dur / 0.4);
    zn.mat.opacity = (0.2 + 0.08 * Math.sin(elapsed * 6 + zn.x)) * fade;
    zn.ringMat.opacity = 0.8 * fade;
    zn.ring.rotation.y += dt * 0.6;
    const dx = pos.x - zn.x, dz = pos.z - zn.z;
    if (dx * dx + dz * dz <= zn.radius * zn.radius) {
      if (zn.kind === 'hex') {
        zn.tickT -= dt;
        if (zn.tickT <= 0) {
          zn.tickT = zn.tick;
          hitPlayer(zn.dmg, zn.x, zn.z);
        }
      } else if (zn.kind === 'dashSlow') {
        playerSim.state.tagFactor = Math.min(playerSim.state.tagFactor, 0.72);
      }
    }
  }
}

function creditFriendlyFire(x, z, radius) {
  const b = R && R.bounty;
  if (!b || b.done || b.kind !== 'multikill') return;
  let n = 0;
  for (const e of R.enemies) if (e.alive && e.spawnT <= 0 && Math.hypot(e.x - x, e.z - z) <= radius + 0.3) n++;
  if (n >= 2) bumpBounty('multikill', 1);
}

function lightningStrikePlayer(x, z, radius, color, dmg, teleDur) {
  return spawnTelegraphCircle({
    x, z, radius, teleDur, color, onFire: () => {
      spawnColumn(x, z, color, 9, 0.55);
      spawnRing(x, z, color, 0.4, radius * 1.15, 0.32, 0.95);
      burstAt(x, 0.4, z, color, 16, 6);
      if (Math.hypot(playerSim.state.pos.x - x, playerSim.state.pos.z - z) <= radius + 0.2) hitPlayer(dmg, x, z);
      creditFriendlyFire(x, z, radius);
      playSfx('playThunder');
    },
  });
}

/* ==========================================================================
   Player controller: movement, dash, gauntlet bolts, camera, animation
   ========================================================================== */
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
let siphonHeld = false;

function updatePlayer(dt) {
  const pos = playerSim.state.pos;
  const sim = playerSim.state;

  // timers
  P.fireCd = Math.max(0, P.fireCd - dt);
  P.dashCd = Math.max(0, P.dashCd - dt);
  P.invulnT = Math.max(0, P.invulnT - dt);
  P.hurtT = Math.max(0, P.hurtT - dt);
  P.slowT = Math.max(0, P.slowT - dt);
  P.webBoostT = Math.max(0, P.webBoostT - dt);
  P.guardT = Math.max(0, P.guardT - dt);
  P.wardT = Math.max(0, P.wardT - dt);
  P.ultCd = Math.max(0, P.ultCd - dt);

  // speed modifiers (tagFactor is repurposed as a multiplier by the movement sim)
  let mult = P.moveMult;
  if (P.slowT > 0) mult *= 0.55;
  if (P.siphonOn) mult *= 0.62;
  if (P.webBoostT > 0) mult *= 1.15;
  if (R.playerOnTile === 'surge' && P.webBoostT > 0) mult *= 1.25;
  sim.tagFactor = mult;

  if (keys.Space || keys['ShiftLeft'] || keys['ShiftRight']) tryDash();

  const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const right = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);

  if (P.dashT > 0) {
    P.dashT -= dt;
    const step = PLAYER_BASE.dashSpeed * dt;
    pos.x += P.dashDir.x * step;
    pos.z += P.dashDir.z * step;
    sim.vel.set(P.dashDir.x * PLAYER_BASE.dashSpeed, 0, P.dashDir.z * PLAYER_BASE.dashSpeed);
    sim.onGround = true;
    playerSim.resolveWorld();
    pos.x = clamp(pos.x, PLAY_BOUNDS.minX, PLAY_BOUNDS.maxX);
    pos.z = clamp(pos.z, PLAY_BOUNDS.minZ, PLAY_BOUNDS.maxZ);
    P.trailT -= dt;
    if (P.trailT <= 0) {
      P.trailT = 0.022;
      spawnParticle({ x: pos.x + rand(-0.25, 0.25), y: pos.y + rand(0.25, 1.5), z: pos.z + rand(-0.25, 0.25), vx: -P.dashDir.x * 2.2, vy: rand(0.2, 0.9), vz: -P.dashDir.z * 2.2, life: 0.36, color: 0x6fe9ff, grav: 0.5, drag: 2 });
    }
    if (R.upgrades.dashdmg > 0) {
      for (const e of R.enemies) {
        if (!e.alive || e.spawnT > 0 || P.dashHit.has(e.id)) continue;
        if (Math.hypot(e.x - pos.x, e.z - pos.z) <= e.radius + 0.85) {
          P.dashHit.add(e.id);
          damageEnemy(e, P.dashDmg, P.dashDir.x * 7, P.dashDir.z * 7, 'dash');
          burstAt(e.x, 1.1, e.z, 0x6fe9ff, 8, 4);
        }
      }
    }
    if (P.dashT <= 0) {
      P.dashT = 0;
      sim.vel.set(P.dashDir.x * 2.5, 0, P.dashDir.z * 2.5);
    }
  } else {
    const wish = wishDirFromInput(fwd, right, camYaw);
    playerSim.setInput({ wishDir: { x: wish.x, z: wish.z } });
    playerSim.advance(dt);
    pos.x = clamp(pos.x, PLAY_BOUNDS.minX, PLAY_BOUNDS.maxX);
    pos.z = clamp(pos.z, PLAY_BOUNDS.minZ, PLAY_BOUNDS.maxZ);
  }
  pos.y = groundHeightAt(pos.x, pos.z);
  if (!isFinite(pos.x) || !isFinite(pos.y) || !isFinite(pos.z)) {
    pos.set(0, groundHeightAt(0, 0), 0);
    sim.vel.set(0, 0, 0);
  }

  // siphon hold
  if ((siphonHeld || keys.KeyC) && P.overbeam == null) tryStartSiphon();
  else cancelSiphon();
  updateSiphon(dt);

  // fire gauntlets
  if (firing && P.fireCd <= 0 && P.overbeam == null && !levelUpOpen) {
    shootBolt();
    P.fireCd = PLAYER_BASE.fireInterval * P.fireRateMult;
  }

  updateUltimates(dt);
}

function shootBolt() {
  const pos = playerSim.state.pos;
  const cp = Math.cos(camPitch * 0.55);
  const dx = Math.sin(camYaw) * cp, dz = Math.cos(camYaw) * cp;
  const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
  const n = P.boltsPerShot;
  for (let i = 0; i < n; i++) {
    const lat = n === 1 ? 0 : (i === 0 ? -0.24 : 0.24);
    const sx = pos.x + dx * 0.66 + rx * lat;
    const sz = pos.z + dz * 0.66 + rz * lat;
    const a = Math.atan2(dx, dz) + (n === 1 ? rand(-0.016, 0.016) : rand(-0.012, 0.012));
    const speed = PLAYER_BASE.boltSpeed * (P.webBoostT > 0 ? 1.12 : 1);
    spawnProjectile({
      owner: 'player', kind: 'player', x: sx, z: sz, y: 1.18,
      vx: Math.sin(a) * speed, vz: Math.cos(a) * speed,
      radius: 0.17 + 0.02 * P.boltTier,
      damage: PLAYER_BASE.boltDamage * R.heroDmg * (1 + 0.16 * P.boltTier),
      life: 1.45, color: P.boltTier > 0 ? 0xd8ff5a : 0x2bff8c, pierce: P.pierce, hitIds: new Set(),
    });
    burstAt(sx, 1.18, sz, 0x2bff8c, 2, 2.2, { life: 0.18, up: 0.4 });
  }
  P.muzzleSide *= -1;
  playerAnim.applyCastKick(0.45);
  playerAbility.trigger('cast');
  playSfx('playShoot');
}

function tryDash() {
  if (P.dashCd > 0 || P.dashT > 0) return false;
  const fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const right = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  let dx, dz;
  if (fwd || right) {
    const w = wishDirFromInput(fwd, right, camYaw);
    dx = w.x; dz = w.z;
  } else {
    dx = Math.sin(camYaw); dz = Math.cos(camYaw);
  }
  P.dashDir.x = dx; P.dashDir.z = dz;
  P.dashT = PLAYER_BASE.dashDur;
  P.dashCd = P.dashCdMax;
  P.dashHit = new Set();
  P.dashDmg = (18 + 10 * R.upgrades.dashdmg) * R.heroDmg;
  P.invulnT = Math.max(P.invulnT, 0.24);
  playerAbility.trigger('dash');
  playSfx('playDash');
  const pos = playerSim.state.pos;
  spawnRing(pos.x, pos.z, 0x6fe9ff, 0.3, 1.5, 0.3, 0.75);
  return true;
}

function updatePlayerAnim(dt) {
  const pos = playerSim.state.pos;
  const sim = playerSim.state;
  playerAbility.update(dt);
  playerAnim.update(dt, {
    position: pos, vel: sim.vel, aimYaw: camYaw, aimPitch: camPitch * 57.2958,
    onGround: sim.onGround, crouchBlend: sim.crouchBlend,
    runMaxSpeed: playerSim.preset.runSpeed * Math.max(0.85, P.moveMult),
    spinOffset: 0, ability: playerAbility, isFirstPerson: false, groundHeightAt,
  });
  playerRig.setGroundY(pos.y);
  playerRig.setCrouch(sim.crouchBlend);
  stepPlayerCloth(dt);
}

function updateCamera(dt) {
  const pos = playerSim.state.pos;
  camShake = Math.max(0, camShake - dt * 5.5);
  const tx = pos.x, ty = pos.y + 1.5, tz = pos.z;
  const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
  const fx = Math.sin(camYaw) * cp, fy = sp, fz = Math.cos(camYaw) * cp;
  const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
  const dist = 5.7, shoulder = 0.7, lift = 0.55;
  // Desired boom sits behind the right shoulder, slightly high so the arena reads clearly.
  let ox = -fx * dist + rx * shoulder, oy = -fy * dist + lift, oz = -fz * dist + rz * shoulder;
  // Pull the camera in when a solid blocker sits between Doom and the boom (no wall clipping).
  const oLen = Math.hypot(ox, oy, oz) || 1;
  _v1.set(tx, ty, tz);
  _vb.set(ox / oLen, oy / oLen, oz / oLen);
  const hit = raycastSolid(_v1, _vb, oLen, arena.solidColliders);
  if (hit && hit.t < oLen) {
    const t = Math.max(1.4, hit.t - 0.35);
    ox *= t / oLen; oy *= t / oLen; oz *= t / oLen;
  }
  let cx = tx + ox, cy = ty + oy, cz = tz + oz;
  cx = clamp(cx, arena.bounds.minX + 0.25, arena.bounds.maxX - 0.25);
  cz = clamp(cz, arena.bounds.minZ + 0.25, arena.bounds.maxZ - 0.25);
  const gy = groundHeightAt(cx, cz) + 0.35;
  if (cy < gy) cy = gy;
  const lx = tx + fx * 9, ly = ty + fy * 9, lz = tz + fz * 9;
  if (!R || !R.camReady) {
    camPos.set(cx, cy, cz);
    camLook.set(lx, ly, lz);
    if (R) R.camReady = true;
  } else {
    const kp = 1 - Math.exp(-dt * 15);
    const kl = 1 - Math.exp(-dt * 18);
    camPos.x += (cx - camPos.x) * kp;
    camPos.y += (cy - camPos.y) * kp;
    camPos.z += (cz - camPos.z) * kp;
    camLook.x += (lx - camLook.x) * kl;
    camLook.y += (ly - camLook.y) * kl;
    camLook.z += (lz - camLook.z) * kl;
  }
  camera.position.copy(camPos);
  if (camShake > 0) {
    const s = camShake * 0.055;
    camera.position.x += Math.sin(elapsed * 71.0) * s;
    camera.position.y += Math.sin(elapsed * 53.0 + 1.3) * s;
    camera.position.z += Math.cos(elapsed * 67.0 + 0.4) * s;
  }
  camera.lookAt(camLook);
  updateCameraFov(dt, P.dashT > 0 ? 8 : (P.overbeam != null ? 5 : 0));
}

/* ==========================================================================
   Siphon, stolen powers and ultimates
   ========================================================================== */
function siphonRange() {
  return 13 * P.siphonRangeMult * (R.playerOnTile === 'conduit' ? 1.3 : 1);
}

function tryStartSiphon() {
  const pos = playerSim.state.pos;
  const range = siphonRange();
  let best = null, bestD = Infinity;
  for (const e of R.enemies) {
    if (!e.alive || e.spawnT > 0 || e.powerStolen) continue;
    if (e.markT <= 0 && e.hp / e.maxHp > 0.35) continue;
    const d = Math.hypot(e.x - pos.x, e.z - pos.z);
    if (d > range) continue;
    if (d < bestD) { bestD = d; best = e; }
  }
  if (!best) { cancelSiphon(); return; }
  if (P.siphonTargetId !== best.id) {
    P.siphonTargetId = best.id;
    P.siphonCharge = 0;
    playSfx('playBeamCharge');
  }
  P.siphonOn = true;
}

function cancelSiphon() {
  if (!P) return;
  P.siphonOn = false;
  P.siphonTargetId = null;
  P.siphonCharge = 0;
}

function updateSiphon(dt) {
  const pos = playerSim.state.pos;
  const target = P.siphonOn ? R.enemies.find((e) => e.id === P.siphonTargetId && e.alive) : null;
  if (P.siphonOn && target) {
    const req = Math.max(0.1, P.siphonTimeReq / Math.pow(1.28, R.upgrades.siphon) / (R.playerOnTile === 'conduit' ? 1.35 : 1));
    if (Math.hypot(target.x - pos.x, target.z - pos.z) > siphonRange() + 1.5) {
      cancelSiphon();
    } else {
      P.siphonCharge += dt / req;
      placeCylinder(siphonTether, pos.x, pos.y + 1.28, pos.z, target.x, target.y + 1.05, target.z, 0.075 + 0.035 * Math.sin(elapsed * 32));
      siphonTether.visible = true;
      siphonRing.visible = true;
      siphonRing.position.set(target.x, target.y + 0.07, target.z);
      siphonRing.scale.setScalar(Math.min(1, P.siphonCharge) * 1.05 + 0.06 * Math.sin(elapsed * 9));
      siphonRing.material.opacity = 0.45 + 0.4 * Math.abs(Math.sin(elapsed * 10));
      P.siphonFxT -= dt;
      if (P.siphonFxT <= 0) {
        P.siphonFxT = 0.04;
        spawnParticle({
          x: target.x + rand(-0.32, 0.32), y: target.y + rand(0.45, 1.65), z: target.z + rand(-0.32, 0.32),
          vx: (pos.x - target.x) * 1.7, vy: rand(0.4, 1.5), vz: (pos.z - target.z) * 1.7,
          life: 0.4, color: 0xffd24a, grav: 1.5, drag: 0.6,
        });
      }
      if (P.siphonCharge >= 1) completeSiphon(target);
    }
  } else {
    siphonTether.visible = false;
    siphonRing.visible = false;
  }
  audio.setSiphonHum(!!(P.siphonOn && target), P.siphonCharge);
}

function completeSiphon(t) {
  cancelSiphon();
  t.powerStolen = true;
  const pos = playerSim.state.pos;
  R.steals += 1;
  R.nsEarned += 2;
  R.score += 400;
  healPlayer(P.siphonHeal);
  equipStolenPower(t.type);
  burstAt(t.x, 1.1, t.z, 0xffd24a, 22, 5.5);
  burstAt(t.x, 1.1, t.z, t.def.color, 12, 3.8);
  spawnRing(t.x, t.z, 0xffd24a, 0.3, 3.4, 0.5, 0.95);
  spawnColumn(t.x, t.z, 0xffd24a, 6, 0.6);
  burstAt(pos.x, 1.2, pos.z, 0x2bff8c, 12, 3.5);
  spawnRing(pos.x, pos.z, 0x2bff8c, 0.3, 2.2, 0.4, 0.8);
  playSfx('playSteal');
  camShake = Math.max(camShake, 0.5);
  if (feel) feel.hitStop(0.06);
  if (floaters) floaters.spawn(t.x, t.y + 2.1, t.z, 'POWER STOLEN', 'steal', { life: 1.0, rise: 1.1, jitter: 0, scale: 1.1 });
  bumpBounty('steal', 1);
  if (R.bounty && R.bounty.kind === 'stealMystic' && ['strange', 'mordo', 'wong', 'wanda'].includes(t.type)) bumpBounty('stealMystic', 1);
  const dmg = t.maxHp * 0.25;
  t.hitFlash = 0.25;
  damageEnemy(t, dmg, 0, 0, 'siphon', { silent: true, allowSteal: true });
}

function equipStolenPower(type) {
  const power = STOLEN_POWERS[type];
  if (!power) return;
  P.ultimate = { ...power };
  P.ultCdMax = power.cooldown;
  P.ultCd = Math.min(P.ultCd, power.cooldown * 0.4);
  P.stolenPower = type;
  P.stolenUnique.add(type);
  toast(`STOLEN: ${power.name} — PRESS Q TO UNLEASH`, 'gold');
  const el = dom['slot-ult'];
  el.classList.remove('is-pop');
  void el.offsetWidth;
  el.classList.add('is-pop');
  spawnRing(playerSim.state.pos.x, playerSim.state.pos.z, 0xffd24a, 0.4, 2.6, 0.45, 0.85);
}

function activateUltimate() {
  if (!P || !R || R.state !== 'playing' || P.ultCd > 0 || levelUpOpen) return false;
  const pow = P.ultimate;
  switch (pow.heroId) {
    case 'doom': castLatverianBlast(); break;
    case 'spider': castWebNova(); break;
    case 'strange': castMirrorBarrage(); break;
    case 'thor': castMjolnirStorm(); break;
    case 'wanda': castChaosSurge(); break;
    case 'reed': castElasticGuard(); break;
    case 'mordo': castTribunalSlam(); break;
    case 'wong': castSanctuaryWard(); break;
    case 'cap': castVibraniumRicochet(); break;
    case 'ironman': castUnibeam(); break;
    default: return false;
  }
  P.ultCdMax = pow.cooldown;
  P.ultCd = pow.cooldown;
  if (!pow.base) P.stolenUltsUsed += 1;
  R.ultWindowT = 1.5;
  playSfx('playUltimate', pow.heroId);
  playerAbility.trigger('cast');
  playerAnim.applyCastKick(0.85);
  camShake = Math.max(camShake, 0.5);
  updateHud();
  return true;
}

function castLatverianBlast() {
  const pos = playerSim.state.pos;
  const R0 = 8.4;
  spawnRing(pos.x, pos.z, 0x2bff8c, 0.6, 9.6, 0.55, 0.95);
  spawnRing(pos.x, pos.z, 0xffd24a, 0.4, 8.0, 0.5, 0.8);
  spawnColumn(pos.x, pos.z, 0x2bff8c, 10, 1.3);
  burstAt(pos.x, 1.3, pos.z, 0x2bff8c, 46, 11, { life: 0.65, up: 2.2 });
  burstAt(pos.x, 1.3, pos.z, 0xffd24a, 26, 8, { life: 0.55, up: 1.8 });
  for (const e of R.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.x - pos.x, dz = e.z - pos.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d <= R0 + e.radius) {
      const k = 1 - clamp01(d / 10.5) * 0.5;
      damageEnemy(e, 78 * R.heroDmg * k, (dx / d) * 13, (dz / d) * 13, 'ult');
      e.stunT = Math.max(e.stunT, 0.7);
    }
  }
  for (const p of R.projectiles) {
    if (p.owner === 'enemy' && !p.dead && Math.hypot(p.x - pos.x, p.z - pos.z) <= R0) {
      p.dead = true;
      burstAt(p.x, p.y, p.z, 0xffd24a, 4, 3);
    }
  }
  playSfx('playLatverianBlast');
  camShake = Math.max(camShake, 1.0);
}

function castWebNova() {
  const pos = playerSim.state.pos;
  spawnRing(pos.x, pos.z, 0xff1744, 0.5, 7.6, 0.5, 0.92);
  spawnRing(pos.x, pos.z, 0xffffff, 0.3, 5.6, 0.42, 0.6);
  burstAt(pos.x, 1.1, pos.z, 0xff1744, 30, 8);
  for (const e of R.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    if (Math.hypot(e.x - pos.x, e.z - pos.z) <= 7.6 + e.radius) {
      e.rootT = Math.max(e.rootT, 2.4);
      e.slowT = Math.max(e.slowT, 3.5);
      damageEnemy(e, 10 * R.heroDmg, 0, 0, 'ult');
    }
  }
  P.webBoostT = 4.0;
  toast('WEB-SNARE NOVA — FIRE AND SPEED BOOSTED', 'gold');
}

function castMirrorBarrage() {
  const pos = playerSim.state.pos;
  spawnRing(pos.x, pos.z, 0xffd600, 0.5, 2.8, 0.4, 0.9);
  spawnColumn(pos.x, pos.z, 0xffd600, 5, 0.7);
  for (let i = 0; i < 12; i++) {
    const a = camYaw + (i / 12) * TAU;
    spawnProjectile({
      owner: 'player', kind: 'disc', x: pos.x + Math.sin(a) * 0.6, z: pos.z + Math.cos(a) * 0.6, y: 1.18,
      vx: Math.sin(a) * 17, vz: Math.cos(a) * 17, radius: 0.24,
      damage: 26 * R.heroDmg, life: 1.35, color: 0xffd600, pierce: 3, hitIds: new Set(), glow: true,
    });
  }
  playSfx('playOrb');
}

function castMjolnirStorm() {
  const pos = playerSim.state.pos;
  const targets = R.enemies.filter((e) => e.alive && e.spawnT <= 0).sort((a, b) => b.hp - a.hp).slice(0, 5);
  spawnRing(pos.x, pos.z, 0x9fe6ff, 0.4, 2.4, 0.4, 0.85);
  targets.forEach((e, i) => {
    lightningStrikePlayer(e.x, e.z, 2.0, 0x9fe6ff, 40 * R.heroDmg, 0.45 + i * 0.09);
  });
  if (targets.length < 5) {
    for (let i = targets.length; i < 5; i++) {
      const a = camYaw + (i - 2) * 0.5;
      const r = 4 + i * 1.3;
      lightningStrikePlayer(clamp(pos.x + Math.sin(a) * r, PLAY_BOUNDS.minX, PLAY_BOUNDS.maxX), clamp(pos.z + Math.cos(a) * r, PLAY_BOUNDS.minZ, PLAY_BOUNDS.maxZ), 2.0, 0x9fe6ff, 40 * R.heroDmg, 0.45 + i * 0.09);
    }
  }
  toast('MJOLNIR STORM — THUNDER INBOUND', 'gold');
}

function castChaosSurge() {
  const pos = playerSim.state.pos;
  for (const p of R.projectiles) {
    if (p.owner === 'enemy' && !p.dead) { p.dead = true; burstAt(p.x, p.y, p.z, 0xff2d6f, 3, 2.6); }
  }
  spawnRing(pos.x, pos.z, 0xff2d6f, 0.5, 7.0, 0.5, 0.95);
  spawnColumn(pos.x, pos.z, 0xff2d6f, 9, 1.1);
  burstAt(pos.x, 1.2, pos.z, 0xff2d6f, 40, 9.5, { life: 0.6 });
  for (const e of R.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.x - pos.x, dz = e.z - pos.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d <= 6.6 + e.radius) damageEnemy(e, 50 * R.heroDmg, (dx / d) * 10, (dz / d) * 10, 'ult');
  }
  camShake = Math.max(camShake, 0.8);
}

function castElasticGuard() {
  P.guardT = 3.0;
  const pos = playerSim.state.pos;
  spawnRing(pos.x, pos.z, 0xe8f0ff, 0.4, 2.6, 0.4, 0.9);
  playSfx('playShieldClang', 1);
  toast('ELASTIC GUARD — DEFLECTING FIRE', 'gold');
}

function castTribunalSlam() {
  const pos = playerSim.state.pos;
  spawnTelegraphRect({ x: pos.x, z: pos.z, yaw: camYaw, length: 8.8, width: 6.4, teleDur: 0.3, color: 0xffd600, onFire: null });
  spawnRing(pos.x, pos.z, 0xffd600, 0.5, 4.0, 0.4, 0.9);
  spawnColumn(pos.x + Math.sin(camYaw) * 3.5, pos.z + Math.cos(camYaw) * 3.5, 0xffd600, 7, 1.2);
  burstAt(pos.x + Math.sin(camYaw) * 3.8, 0.6, pos.z + Math.cos(camYaw) * 3.8, 0xffd600, 34, 9);
  for (const e of R.enemies) {
    if (!e.alive || e.spawnT > 0) continue;
    const dx = e.x - pos.x, dz = e.z - pos.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d > 8.8 + e.radius) continue;
    let ang = Math.atan2(dx, dz) - camYaw;
    while (ang > Math.PI) ang -= TAU;
    while (ang < -Math.PI) ang += TAU;
    if (Math.abs(ang) <= 1.05 + 0.25) {
      damageEnemy(e, 55 * R.heroDmg, (dx / d) * 14, (dz / d) * 14, 'ult');
      e.stunT = Math.max(e.stunT, 1.3);
      if (!e.powerStolen) e.markT = Math.max(e.markT, 6);
    }
  }
  camShake = Math.max(camShake, 0.85);
}

function castSanctuaryWard() {
  P.wardT = 3.2;
  const pos = playerSim.state.pos;
  for (const p of R.projectiles) {
    if (p.owner === 'enemy' && !p.dead && Math.hypot(p.x - pos.x, p.z - pos.z) <= 3.4) {
      p.dead = true;
      burstAt(p.x, p.y, p.z, 0xffd24a, 5, 3);
    }
  }
  healPlayer(18);
  spawnRing(pos.x, pos.z, 0xffd24a, 0.4, 3.2, 0.45, 0.95);
  playSfx('playWardChime');
  toast('SANCTUARY WARD — PROJECTILES PURGED, +18 HP', 'gold');
}

function castVibraniumRicochet() {
  const pos = playerSim.state.pos;
  const a = camYaw;
  spawnProjectile({
    owner: 'player', kind: 'shield', x: pos.x + Math.sin(a) * 0.7, z: pos.z + Math.cos(a) * 0.7, y: 1.2,
    vx: Math.sin(a) * 19, vz: Math.cos(a) * 19, radius: 0.4,
    damage: 34 * R.heroDmg, life: 4.5, color: 0x6fd8ff, pierce: 6, hitIds: new Set(), glow: true,
  });
  spawnRing(pos.x, pos.z, 0x6fd8ff, 0.3, 1.6, 0.3, 0.85);
  playSfx('playRicochet');
}

function castUnibeam() {
  P.overbeam = { t: 1.1, tickT: 0, yaw: camYaw };
  spawnRing(playerSim.state.pos.x, playerSim.state.pos.z, 0x7fe9ff, 0.4, 2.4, 0.4, 0.9);
}

function updateUltimates(dt) {
  let rate = 1 + 0.15 * R.upgrades.firerate;
  if (R.playerOnTile === 'surge') rate *= 1.25;
  if (P.webBoostT > 0) rate *= 1.4;
  P.fireRateMult = 1 / rate;
  P.ultCd = Math.max(0, P.ultCd - dt * (1 + 0.25 * R.upgrades.ultcd));
  if (R.ultWindowT > 0) R.ultWindowT -= dt;

  const pos = playerSim.state.pos;
  if (P.guardT > 0) {
    guardOrbit.visible = true;
    guardOrbit.position.set(pos.x, pos.y + 1.02, pos.z);
    guardOrbit.rotation.y += dt * 6.5;
  } else if (guardOrbit.visible) {
    guardOrbit.visible = false;
  }
  if (P.wardT > 0) {
    wardDome.visible = true;
    wardDome.position.set(pos.x, pos.y + 1.25, pos.z);
    wardDome.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.02);
    wardDome.rotation.y += dt * 0.8;
    wardDome.material.opacity = 0.07 + 0.03 * Math.sin(elapsed * 9) + (P.wardT < 0.4 ? P.wardT * 0.12 : 0);
  } else if (wardDome.visible) {
    wardDome.visible = false;
  }
  if (P.overbeam) {
    const ob = P.overbeam;
    ob.t -= dt;
    ob.yaw = angleLerp(ob.yaw, camYaw, Math.min(1, dt * 10));
    overbeamMesh.visible = true;
    overbeamMesh.position.set(pos.x, pos.y + 0.14, pos.z);
    overbeamMesh.rotation.y = ob.yaw;
    overbeamMesh.scale.set(0.62, 1, 19);
    overbeamMesh.material.opacity = 0.5 + 0.18 * Math.sin(elapsed * 44);
    ob.tickT -= dt;
    if (ob.tickT <= 0) {
      ob.tickT = 0.095;
      const dx = Math.sin(ob.yaw), dz = Math.cos(ob.yaw);
      for (const e of R.enemies) {
        if (!e.alive || e.spawnT > 0) continue;
        const rx = e.x - pos.x, rz = e.z - pos.z;
        const along = rx * dx + rz * dz;
        const lat = Math.abs(rx * dz - rz * dx);
        if (along > 0.3 && along < 19 && lat < 0.72 + e.radius) damageEnemy(e, 15 * R.heroDmg, dx * 1.5, dz * 1.5, 'ult');
      }
      for (const p of R.projectiles) {
        if (p.owner !== 'enemy' || p.dead) continue;
        const rx = p.x - pos.x, rz = p.z - pos.z;
        const along = rx * dx + rz * dz;
        const lat = Math.abs(rx * dz - rz * dx);
        if (along > 0.3 && along < 19 && lat < 1.0) { p.dead = true; burstAt(p.x, p.y, p.z, 0x7fe9ff, 4, 3); }
      }
      for (let i = 0; i < 3; i++) {
        const r = rand(1, 18);
        spawnParticle({ x: pos.x + dx * r + rand(-0.35, 0.35), y: rand(0.15, 0.5), z: pos.z + dz * r + rand(-0.35, 0.35), vx: rand(-1.5, 1.5), vy: rand(0.6, 2.6), vz: rand(-1.5, 1.5), life: 0.32, color: 0x7fe9ff, grav: 1, drag: 1.2 });
      }
    }
    if (ob.t <= 0) {
      P.overbeam = null;
      overbeamMesh.visible = false;
    }
  } else if (overbeamMesh.visible) {
    overbeamMesh.visible = false;
  }
}

function healPlayer(amount) {
  if (!P) return;
  const before = P.hp;
  P.hp = Math.min(P.maxHp, P.hp + amount);
  if (P.hp > before) {
    const pos = playerSim.state.pos;
    spawnRing(pos.x, pos.z, 0x2bff8c, 0.3, 1.6, 0.4, 0.8);
    if (amount >= 5) burstAt(pos.x, 1.2, pos.z, 0x2bff8c, 8, 2.5, { life: 0.5, grav: 1.5 });
  }
}

function hitPlayer(dmg, sx = 0, sz = 0) {
  if (!P || !R || R.state !== 'playing' || P.invulnT > 0) return;
  dmg = Math.max(1, Math.round(dmg));
  P.hp -= dmg;
  P.hurtT = 0.5;
  P.invulnT = Math.max(P.invulnT, 0.4);
  damageFlashT = 0.55;
  camShake = Math.max(camShake, 0.4 + dmg * 0.012);
  const pos = playerSim.state.pos;
  if (feel) feel.hitStop(0.045);
  if (floaters) floaters.spawn(pos.x, pos.y + 2.05, pos.z, `-${dmg}`, 'hurt', { life: 0.7, rise: 0.9 });
  spawnRing(pos.x, pos.z, 0xff3b5c, 0.25, 1.1, 0.25, 0.65);
  playSfx('playHurt');
  const dx = pos.x - sx, dz = pos.z - sz;
  const d = Math.hypot(dx, dz);
  if (d > 0.05) {
    playerSim.state.vel.x += (dx / d) * 2.4;
    playerSim.state.vel.z += (dz / d) * 2.4;
  }
  if (P.hp <= 0) {
    P.hp = 0;
    finishStage(false);
    return;
  }
  if (P.hp / P.maxHp < 0.35 && !R.lowHpDropped) {
    R.lowHpDropped = true;
    toast('LOW HP — SIPHON A WOUNDED HERO TO RECOVER', 'red');
  }
  if (R.bounty && R.bounty.kind === 'noLowHp' && !R.lowHpDropped && P.hp / P.maxHp < 0.5) {
    R.lowHpDropped = true;
    toast('BOUNTY FAILED — DROPPED BELOW 50% HP', 'red');
  }
  updateHud();
}

/* ==========================================================================
   Unlockable companions: Doombot MK-I (tech) and Coven Witch (mystic)
   ========================================================================== */
function buildAllyMesh(id) {
  const g = new THREE.Group();
  const mk = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1, opacity });
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const sprite = (color, size, x, y, z) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    s.scale.setScalar(size);
    s.position.set(x, y, z);
    g.add(s);
    return s;
  };

  if (id === 'doombot') {
    const silver = mk(0xc4d0e0), steel = mk(0x7f8ea6), dark = mk(0x161c2b), green = mk(0x2bff8c), gold = mk(0xffd24a);
    // torso
    const torso = add(new THREE.SphereGeometry(0.25, 16, 12), silver, 0, 0, 0);
    torso.scale.set(1.0, 1.15, 0.88);
    add(new THREE.BoxGeometry(0.28, 0.3, 0.05), green, 0, 0.03, 0.225);
    add(new THREE.BoxGeometry(0.16, 0.1, 0.03), dark, 0, 0.07, 0.245);
    add(new THREE.BoxGeometry(0.34, 0.06, 0.36), gold, 0, -0.2, 0);
    // head + hood
    const head = add(new THREE.SphereGeometry(0.16, 14, 10), silver, 0, 0.42, 0.02);
    head.scale.set(1, 1.05, 0.95);
    add(new THREE.BoxGeometry(0.23, 0.055, 0.05), green, 0, 0.44, 0.155);
    const hood = add(new THREE.ConeGeometry(0.17, 0.24, 10), steel, 0, 0.6, -0.03);
    hood.scale.set(1, 1, 0.85);
    add(new THREE.SphereGeometry(0.045, 10, 8), green, 0, 0.74, -0.03);
    // arms with gauntlet muzzles
    for (const s of [-1, 1]) {
      const arm = add(new THREE.CylinderGeometry(0.06, 0.075, 0.32, 8), silver, s * 0.33, -0.02, 0.08);
      arm.rotation.z = s * 0.55;
      arm.rotation.x = -0.25;
      add(new THREE.SphereGeometry(0.075, 10, 8), steel, s * 0.43, -0.12, 0.2);
      add(new THREE.SphereGeometry(0.04, 8, 6), green, s * 0.44, -0.13, 0.27);
      sprite(0x2bff8c, 0.5, s * 0.44, -0.13, 0.29);
    }
    // hover ring + under-thruster
    const ring = add(new THREE.TorusGeometry(0.36, 0.028, 8, 26), green, 0, -0.34, 0);
    ring.rotation.x = Math.PI / 2;
    add(new THREE.ConeGeometry(0.12, 0.18, 10), steel, 0, -0.36, 0);
    sprite(0x2bff8c, 0.9, 0, -0.4, 0);
    g.userData.ring = ring;
  } else {
    const robe = mk(0x3b2a6b), robeDark = mk(0x231846), skin = mk(0xd8c8e8), emerald = mk(0x66ffb2), violet = mk(0xb388ff), gold = mk(0xffd24a);
    // hooded robe
    const body = add(new THREE.ConeGeometry(0.36, 0.86, 14), robe, 0, -0.05, 0);
    body.scale.set(1, 1, 0.9);
    add(new THREE.ConeGeometry(0.3, 0.5, 12), robeDark, 0, 0.14, 0.12).scale.set(0.9, 1, 0.7);
    // hood + face shadow
    add(new THREE.SphereGeometry(0.2, 14, 10), robe, 0, 0.46, 0).scale.set(1, 1.05, 0.95);
    add(new THREE.ConeGeometry(0.2, 0.3, 12), robe, 0, 0.62, -0.06).scale.set(1, 1, 0.85);
    add(new THREE.SphereGeometry(0.12, 12, 8), robeDark, 0, 0.44, 0.11).scale.set(1, 1.1, 0.55);
    add(new THREE.SphereGeometry(0.024, 8, 6), emerald, -0.05, 0.46, 0.19);
    add(new THREE.SphereGeometry(0.024, 8, 6), emerald, 0.05, 0.46, 0.19);
    sprite(0x66ffb2, 0.32, 0, 0.46, 0.2);
    // floating hands with hex glow
    for (const s of [-1, 1]) {
      add(new THREE.SphereGeometry(0.075, 10, 8), skin, s * 0.42, -0.02, 0.16);
      add(new THREE.SphereGeometry(0.05, 8, 6), violet, s * 0.42, 0.02, 0.25);
      sprite(0xb388ff, 0.55, s * 0.42, 0.02, 0.27);
    }
    // waist sash, halo and arcane orb
    add(new THREE.TorusGeometry(0.24, 0.03, 8, 22), gold, 0, 0.08, 0).rotation.x = Math.PI / 2;
    const ring = add(new THREE.TorusGeometry(0.4, 0.02, 8, 28), violet, 0, -0.42, 0);
    ring.rotation.x = Math.PI / 2;
    add(new THREE.SphereGeometry(0.09, 12, 10), emerald, 0, 0.86, 0);
    sprite(0x66ffb2, 0.95, 0, 0.86, 0);
    g.userData.ring = ring;
  }
  return g;
}

function disposeAllyMesh(group) {
  group.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
      else o.material.dispose();
    } else if (o.isSprite) {
      o.material.dispose();
    }
  });
}

function spawnAllies() {
  const loadout = R.loadout;
  if (!loadout || !loadout.activeAllies || !loadout.activeAllies.length) return;
  for (const id of loadout.activeAllies) {
    const def = ALLY_DEFS[id];
    if (!def) continue;
    const rank = clamp(Math.round((loadout.allyRanks && loadout.allyRanks[id]) || 1), 1, 3);
    const st = def.ranks[rank - 1];
    const mesh = buildAllyMesh(id);
    const pos = playerSim.state.pos;
    mesh.position.set(pos.x, pos.y + 1.6, pos.z + 1.5);
    scene.add(mesh);
    R.allies.push({
      id, def, rank, name: def.name, color: id === 'doombot' ? 0x2bff8c : 0xb388ff,
      dmg: st.dmg, baseInterval: st.rate, interval: st.rate * 0.8,
      x: pos.x, z: pos.z + 1.5, y: pos.y + 1.6,
      side: id === 'doombot' ? -1 : 1, fireT: rand(0.6, 1.2), hover: rand(0, TAU), mesh,
    });
  }
}

function updateAllies(dt) {
  if (!R.allies.length) return;
  const pos = playerSim.state.pos;
  const syn = R.loadout && R.loadout.synergy ? SYNERGY.fireRate : 1;
  for (const a of R.allies) {
    a.hover += dt;
    const ang = camYaw + a.side * 0.85;
    const tx = pos.x + Math.sin(ang) * 1.75 + Math.sin(elapsed * 0.9 + a.side) * 0.25;
    const tz = pos.z + Math.cos(ang) * 1.75;
    const ty = pos.y + 1.55 + Math.sin(a.hover * 2.2) * 0.12;
    const k = 1 - Math.exp(-dt * 5.5);
    a.x += (tx - a.x) * k;
    a.z += (tz - a.z) * k;
    a.y += (ty - a.y) * k;

    let target = null, bestD = 15;
    for (const e of R.enemies) {
      if (!e.alive || e.spawnT > 0) continue;
      const d = Math.hypot(e.x - a.x, e.z - a.z);
      if (d < bestD) { bestD = d; target = e; }
    }
    const yaw = target ? Math.atan2(target.x - a.x, target.z - a.z) : camYaw;
    a.mesh.position.set(a.x, a.y, a.z);
    a.mesh.rotation.y = angleLerp(a.mesh.rotation.y, yaw, 1 - Math.exp(-dt * 7));
    a.mesh.rotation.z = Math.sin(a.hover * 1.7) * 0.06 * a.side;
    if (a.mesh.userData.ring) a.mesh.userData.ring.rotation.z += dt * 2.4;

    a.fireT -= dt;
    if (target && a.fireT <= 0) {
      const rate = 1 + 0.30 * R.upgrades.overcharge;
      const dmgMul = 1 + 0.25 * R.upgrades.overcharge;
      a.interval = a.baseInterval / rate / syn;
      a.fireT = a.interval;
      const speed = 22;
      const dd = Math.hypot(target.x - a.x, target.z - a.z) || 1;
      const lead = Math.min(0.25, dd / (speed * 2));
      const ax = target.x + target.vx * lead, az = target.z + target.vz * lead;
      const ang2 = Math.atan2(ax - a.x, az - a.z);
      spawnProjectile({
        owner: 'player', kind: a.id === 'doombot' ? 'ally' : 'hex',
        x: a.x + Math.sin(ang2) * 0.38, z: a.z + Math.cos(ang2) * 0.38, y: 1.15,
        vx: Math.sin(ang2) * speed, vz: Math.cos(ang2) * speed,
        radius: a.id === 'doombot' ? 0.14 : 0.16, damage: a.dmg * dmgMul * R.heroDmg,
        life: 1.15, color: a.color, hitIds: new Set(), pierce: 0,
      });
      burstAt(a.x + Math.sin(ang2) * 0.4, 1.15, a.z + Math.cos(ang2) * 0.4, a.color, 2, 2, { life: 0.18, up: 0.4 });
    }
  }
}

/* ==========================================================================
   Damage, kills, XP, level-up cards, stage finish & result screen
   ========================================================================== */
function damageEnemy(e, dmg, kx = 0, kz = 0, source = 'bolt', opts = {}) {
  if (!R || !e || !e.alive) return;
  if (e.spawnT > 0.2) return;
  dmg = Math.max(1, dmg);
  e.hp -= dmg;
  e.hitFlash = 0.12;
  if (!opts.silent && floaters && source !== 'siphon' && source !== 'tile') {
    floaters.spawn(e.x, e.y + 1.8, e.z, String(Math.round(dmg)), source === 'ult' ? 'dmg-big' : 'dmg', { life: 0.58, rise: 1.0 });
  }
  const kbK = e.isBoss ? 0.4 : 1;
  e.knockVx += kx * 0.55 * kbK;
  e.knockVz += kz * 0.55 * kbK;
  if (!opts.silent) {
    playSfx('playHit');
    if (source === 'bolt' || source === 'ult' || source === 'dash' || source === 'guard') {
      spawnParticle({
        x: e.x + rand(-0.15, 0.15), y: e.y + rand(0.9, 1.4), z: e.z + rand(-0.15, 0.15),
        vx: rand(-2, 2), vy: rand(1, 3), vz: rand(-2, 2), life: 0.25, color: 0xffd24a, grav: -2, drag: 2,
      });
    }
  }
  if (e.isBoss && !e.phase2 && e.hp <= e.maxHp * 0.5 && e.hp > 0) {
    e.phase2 = true;
    toast(`${e.bossName} — PHASE II: ENRAGED`, 'red');
    spawnRing(e.x, e.z, 0xff3b5c, 0.5, 5.0, 0.55, 0.95);
    spawnColumn(e.x, e.z, 0xff3b5c, 9, 1.0);
    burstAt(e.x, 1.4, e.z, 0xff3b5c, 26, 8);
    camShake = Math.max(camShake, 0.7);
    playSfx('playThunder');
  }
  if (e.hp <= 0) killEnemy(e, source, opts);
}

function killEnemy(e, source = 'bolt', opts = {}) {
  if (!e.alive) return;
  e.alive = false;
  e.hp = 0;
  const pos = playerSim.state.pos;
  R.kills += 1;
  R.nsEarned += 1;
  const chain = feel ? feel.registerKill(R.time) : { combo: 1, mult: 1, tier: null };
  R.score += Math.round(e.score * chain.mult);
  if (e.isBoss) {
    R.nsEarned += 4;
    R.bossKilled = true;
    camShake = Math.max(camShake, 1.2);
    spawnColumn(e.x, e.z, 0xffd24a, 12, 1.8);
    spawnRing(e.x, e.z, 0xffd24a, 1, 8.5, 0.7, 0.95);
    burstAt(e.x, 1.3, e.z, 0xffd24a, 50, 10, { life: 0.8 });
    toast(`${e.bossName} DEFEATED`, 'gold');
    if (R.bounty && R.bounty.kind === 'bossHp' && !R.bounty.done && P.hp / P.maxHp >= R.bounty.threshold) completeBounty();
  }
  burstAt(e.x, 1.1, e.z, e.def.color, e.isBoss ? 36 : 16, e.isBoss ? 8 : 5.5, { life: e.isBoss ? 0.8 : 0.55 });
  burstAt(e.x, 1.1, e.z, 0xffd24a, e.isBoss ? 18 : 8, 4.5);
  spawnRing(e.x, e.z, e.def.color, 0.3, e.isBoss ? 4.5 : 2.2, 0.45, 0.9);
  playSfx('playKill');
  if (feel) feel.hitStop(e.isBoss ? 0.085 : 0.035);
  if (floaters) {
    floaters.spawn(e.x, e.y + 2.0, e.z, `+1 NS`, 'ns', { life: 0.72, rise: 1.25 });
    if (chain.tier) floaters.spawn(e.x, e.y + 2.75, e.z, `${chain.tier.label} ×${chain.combo}`, 'chain', { life: 1.05, rise: 0.9, jitter: 0, scale: 1.05 });
  }
  if (e.beam) destroyEnemyBeam(e);
  if (e.marker) { scene.remove(e.marker); e.marker = null; }
  if (e.rig) releaseRig(e);

  const tile = tileAt(e.x, e.z);
  if (tile && tile.type === 'cursed') {
    spawnRing(e.x, e.z, 0xc85cff, 0.4, 3.6, 0.5, 0.95);
    spawnColumn(e.x, e.z, 0xc85cff, 6, 0.8);
    burstAt(e.x, 1.0, e.z, 0xc85cff, 22, 7);
    playSfx('playThunder');
    if (Math.hypot(pos.x - e.x, pos.z - e.z) <= 3.6 + 0.4) hitPlayer(14 * R.dmgMult, e.x, e.z);
    for (const o of R.enemies) {
      if (!o.alive || o === e || o.spawnT > 0) continue;
      const d = Math.hypot(o.x - e.x, o.z - e.z);
      if (d <= 3.6 + o.radius) {
        const nx = (o.x - e.x) / (d || 1), nz = (o.z - e.z) / (d || 1);
        damageEnemy(o, 30 * R.heroDmg, nx * 8, nz * 8, 'tile');
      }
    }
    bumpBounty('tileKills', 1);
  }

  if (R.ultWindowT > 0) bumpBounty('ultKills', 1);
  if (R.bounty && R.bounty.kind === 'noLowHp' && !R.lowHpDropped) bumpBounty('noLowHp', 1);
  if (R.bounty && R.bounty.kind === 'kills12') bumpBounty('kills12', 1);

  R.killTimes.push(R.time);
  R.killTimes = R.killTimes.filter((t) => R.time - t <= 2.6);
  if (R.killTimes.length >= 3) bumpBounty('multikill', 1);

  gainXp(e.xp);
  updateHud();
}

function gainXp(n) {
  if (!P) return;
  P.xp += n;
  let ups = 0;
  while (P.xp >= P.xpNext) {
    P.xp -= P.xpNext;
    P.level += 1;
    P.xpNext = 36 + (P.level - 1) * 26;
    ups += 1;
  }
  R.pendingLevelUps += ups;
  if (ups > 0 && !levelUpOpen && R.state === 'playing') openLevelUp();
}

function offerUpgradeCards() {
  const pool = UPGRADES.filter((u) => R.upgrades[u.id] < u.max && (!u.requiresAllies || (R.loadout.activeAllies || []).length > 0));
  const picks = [];
  const bag = pool.slice();
  while (picks.length < 3 && bag.length) picks.push(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]);
  while (picks.length < 3) picks.push({ ...FALLBACK_UPGRADE });
  return picks;
}

function openLevelUp() {
  levelUpOffers = offerUpgradeCards();
  levelUpOpen = true;
  firing = false;
  rmbDrag = false;
  siphonHeld = false;
  clearKeys();
  cancelSiphon();
  if (document.pointerLockElement) document.exitPointerLock();
  dom['levelup-eyebrow'].textContent = `LEVEL ${P.level} · ${P.loadout.rankTitle || 'LATVERIAN SOVEREIGN'}`;
  dom['levelup-title'].textContent = 'CHOOSE A BOON';
  dom['levelup-cards'].innerHTML = levelUpOffers.map((u, i) => {
    const lvl = R.upgrades[u.id] || 0;
    const rank = u.id === 'heal' ? 'INSTANT' : `RANK ${Math.min(lvl + 1, u.max)}/${u.max}`;
    return `<button class="card ${u.id === 'heal' ? 'is-fallback' : ''}" type="button" data-pick="${i}" style="--accent:${u.accent}">
      <kbd class="card-key">${i + 1}</kbd>
      <span class="card-tag">${escapeHtml(u.tag)}</span>
      <h3>${escapeHtml(u.name)}</h3>
      <p>${escapeHtml(u.desc)}</p>
      <span class="card-level">${escapeHtml(rank)}</span>
    </button>`;
  }).join('');
  dom['levelup-overlay'].hidden = false;
  playSfx('playLevelUp');
}

function applyUpgrade(u) {
  switch (u.id) {
    case 'twin': R.upgrades.twin = 1; P.boltsPerShot += 1; break;
    case 'firerate': R.upgrades.firerate += 1; break;
    case 'pierce': R.upgrades.pierce += 1; P.pierce += 1; break;
    case 'siphon': R.upgrades.siphon += 1; break;
    case 'dashdmg': R.upgrades.dashdmg += 1; break;
    case 'maxhp':
      R.upgrades.maxhp += 1;
      P.maxHp = Math.round(P.maxHp * 1.10);
      P.hp = P.maxHp;
      spawnRing(playerSim.state.pos.x, playerSim.state.pos.z, 0x2bff8c, 0.4, 2.4, 0.45, 0.9);
      break;
    case 'ultcd': R.upgrades.ultcd += 1; break;
    case 'overcharge': R.upgrades.overcharge += 1; break;
    default: healPlayer(35);
  }
  playSfx('playPurchase');
  toast(`${u.name} ACQUIRED`, 'gold');
}

function pickUpgrade(index) {
  if (!levelUpOpen) return;
  const u = levelUpOffers[index];
  if (!u) return;
  applyUpgrade(u);
  R.pendingLevelUps = Math.max(0, R.pendingLevelUps - 1);
  dom['levelup-overlay'].hidden = true;
  levelUpOpen = false;
  if (R.pendingLevelUps > 0) openLevelUp();
  else {
    lastTime = performance.now();
    updateHud();
    requestPointerLock();
  }
}

function setPaused(v) {
  if (screen !== 'stage' || !R || R.state !== 'playing' || levelUpOpen) return;
  paused = !!v;
  dom['pause-overlay'].hidden = !paused;
  firing = false;
  rmbDrag = false;
  siphonHeld = false;
  if (paused) {
    clearKeys();
    cancelSiphon();
    audio.setSiphonHum(false, 0);
    audio.setMusicState({ playing: false, boss: false });
    if (document.pointerLockElement) document.exitPointerLock();
  } else {
    lastTime = performance.now();
    audio.setMusicState({ playing: true, boss: !!(R.bossSpawned && !R.bossKilled) });
    requestPointerLock();
  }
}

function finishStage(won) {
  if (!R || R.ended) return;
  R.ended = true;
  R.state = won ? 'won' : 'lost';
  firing = false;
  rmbDrag = false;
  siphonHeld = false;
  clearKeys();
  cancelSiphon();
  if (document.pointerLockElement) document.exitPointerLock();
  dom['levelup-overlay'].hidden = true;
  dom['pause-overlay'].hidden = true;
  levelUpOpen = false;
  paused = false;
  for (const tg of R.telegraphs) removeTelegraph(tg);
  R.telegraphs.length = 0;
  for (const z of R.zones) removeZone(z);
  R.zones.length = 0;
  for (const e of R.enemies) if (e.beam) destroyEnemyBeam(e);
  if (overbeamMesh) overbeamMesh.visible = false;
  if (P.overbeam) P.overbeam = null;

  if (won && R.bounty && R.bounty.kind === 'clearWithStolen' && P.stolenUltsUsed >= R.bounty.target) completeBounty();
  if (won && R.bounty && R.bounty.kind === 'kills12' && R.kills >= R.bounty.target) completeBounty();

  const stats = {
    kills: R.kills, steals: R.steals, uniqueSteals: P.stolenUnique.size, score: R.score, time: R.time,
    nsEarned: R.nsEarned, hpPct: P.hp / P.maxHp, bounty: R.bounty ? { done: R.bounty.done } : null,
  };
  const res = resolveStageResult(profile, R.node, won, stats);
  saveProfile(profile);
  R.result = res;

  const pos = playerSim.state.pos;
  if (won) {
    spawnRing(pos.x, pos.z, 0xffd24a, 0.5, 6.0, 0.8, 0.95);
    burstAt(pos.x, 1.4, pos.z, 0xffd24a, 34, 8, { life: 0.9, up: 2.4 });
    playSfx('playVictory');
  } else {
    spawnRing(pos.x, pos.z, 0xff3b5c, 0.5, 4.0, 0.7, 0.9);
    playSfx('playGameOver');
  }
  audio.setMusicState({ playing: false, boss: false });

  dom['result-eyebrow'].textContent = `NODE ${pad2(R.node.id)} // ${R.node.name}`;
  dom['result-title'].textContent = won ? 'VICTORY' : 'DEFEATED';
  dom['result-overlay'].classList.toggle('is-lost', !won);
  const resBox = dom['result-overlay'].querySelector('.result-box');
  if (resBox) {
    resBox.classList.toggle('is-win', won);
    resBox.classList.toggle('is-loss', !won);
  }
  dom['result-stars'].innerHTML = won
    ? '★'.repeat(res.stars) + (res.stars < 3 ? `<span class="is-off">${'☆'.repeat(3 - res.stars)}</span>` : '')
    : '<span class="is-off">☆☆☆</span>';
  dom['result-starbreak'].innerHTML = (res.starBreakdown || []).map((l) =>
    `<div class="rs-starline ${l.earned ? 'is-on' : ''}"><span>★</span><b>${escapeHtml(l.text)}</b><i>${l.earned ? 'EARNED' : 'MISSED'}</i></div>`
  ).join('');
  dom['rs-kills'].textContent = String(R.kills);
  dom['rs-steals'].textContent = `${R.steals} · ${P.stolenUnique.size} unique`;
  dom['rs-score'].textContent = String(R.score);
  dom['rs-killns'].textContent = `+${res.killNs} NS`;
  dom['rs-bounty'].textContent = R.bounty ? (R.bounty.done ? `+${res.bountyBonus} NS` : 'INCOMPLETE') : '—';
  dom['rs-first'].textContent = `+${res.firstBonus} NS`;
  dom['rs-replay-row'].hidden = res.replayBonus <= 0;
  dom['rs-replay'].textContent = `+${res.replayBonus} NS`;
  dom['rs-total'].textContent = `${res.totalNs} NS`;
  dom['result-hint'].textContent = won
    ? (res.unlockedNext ? `NODE ${pad2(res.unlockedNext)} UNLOCKED — CONTINUE THE CAMPAIGN` : 'CHAPTER 2 CONQUERED — REPLAY FOR STARS')
    : 'PARTIAL SHARDS ARE KEPT. UPGRADE THE ARMORY AND TRY AGAIN.';
  dom['result-next'].hidden = !(won && res.unlockedNext);
  dom['result-next'].textContent = res.unlockedNext ? 'NEXT STAGE ▸' : 'NEXT STAGE';
  dom['result-retry'].textContent = won ? 'REPLAY STAGE' : 'RETRY STAGE';
  dom['result-overlay'].hidden = false;
  updateHud();
}

/* ==========================================================================
   Input, pointer lock, HUD sync, frame loop & debug API
   ========================================================================== */
function requestPointerLock() {
  if (screen !== 'stage' || !R || R.state !== 'playing' || paused || levelUpOpen) return;
  const canvas = dom['game-canvas'];
  if (!canvas || typeof canvas.requestPointerLock !== 'function') return;
  if (document.pointerLockElement === canvas) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (err) { /* pointer lock unavailable (sandboxed iframe): RMB-drag fallback stays active */ }
}

function bindUi() {
  const canvas = dom['game-canvas'];

  dom['entry-form'].addEventListener('submit', (e) => {
    e.preventDefault();
    if (enterProfile(dom['username-input'].value)) dom['entry-error'].textContent = '';
    else dom['entry-error'].textContent = 'Enter a sovereign name: 2–16 letters, digits, _ or -.';
  });
  dom['entry-saved'].addEventListener('click', (e) => {
    const b = e.target.closest('[data-name]');
    if (b) enterProfile(b.getAttribute('data-name'));
  });
  dom['hub-switch'].addEventListener('click', () => showEntry());
  dom['hub-mute'].addEventListener('click', toggleMute);
  dom['hud-mute'].addEventListener('click', toggleMute);
  dom['tab-map'].addEventListener('click', () => refreshHub('map'));
  dom['tab-armory'].addEventListener('click', () => refreshHub('armory'));
  dom['map-scroll'].addEventListener('click', (e) => {
    const b = e.target.closest('[data-node]');
    if (!b) return;
    selectedNodeId = Number(b.getAttribute('data-node')) || 1;
    renderMap();
    renderNodeBrief();
  });
  dom['node-brief'].addEventListener('click', (e) => {
    const b = e.target.closest('[data-deploy]');
    if (!b) return;
    const node = getNode(Number(b.getAttribute('data-deploy')));
    if (node) startStage(node);
  });
  dom['armory-grid'].addEventListener('click', (e) => {
    const b = e.target.closest('[data-buy]');
    if (!b) return;
    const offer = armoryOffers(profile)[Number(b.getAttribute('data-buy'))];
    if (!offer || !offer.canAfford) return;
    const res = applyPurchase(profile, offer);
    if (res && res.ok) {
      saveProfile(profile);
      playSfx('playPurchase');
      refreshHub('armory');
    }
  });
  dom['levelup-cards'].addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]');
    if (b) pickUpgrade(Number(b.getAttribute('data-pick')));
  });
  dom['pause-resume'].addEventListener('click', () => setPaused(false));
  dom['pause-retry'].addEventListener('click', () => { if (R && R.node) startStage(R.node); });
  dom['pause-armory'].addEventListener('click', () => openHub('armory'));
  dom['result-next'].addEventListener('click', () => {
    if (R && R.result && R.result.unlockedNext) { const n = getNode(R.result.unlockedNext); if (n) startStage(n); }
  });
  dom['result-retry'].addEventListener('click', () => { if (R && R.node) startStage(R.node); });
  dom['result-map'].addEventListener('click', () => {
    if (R && R.result && R.result.unlockedNext) selectedNodeId = R.result.unlockedNext;
    openHub('map');
  });
  dom['hud-pause'].addEventListener('click', () => setPaused(true));

  canvas.addEventListener('mousedown', (e) => {
    if (screen !== 'stage' || !R || R.state !== 'playing' || paused || levelUpOpen) return;
    audio.unlock();
    if (!pointerLocked) {
      if (e.button === 0) { firing = true; requestPointerLock(); }
      else if (e.button === 2) rmbDrag = true;
      return;
    }
    if (e.button === 0) firing = true;
    else if (e.button === 2) { e.preventDefault(); activateUltimate(); }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) firing = false;
    if (e.button === 2) rmbDrag = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', () => {
    clearKeys(); firing = false; rmbDrag = false; siphonHeld = false;
    if (screen === 'stage' && R && R.state === 'playing' && !paused && !levelUpOpen) setPaused(true);
  });
  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === canvas;
    if (!pointerLocked) {
      firing = false; siphonHeld = false;
      if (screen === 'stage' && R && R.state === 'playing' && !paused && !levelUpOpen) setPaused(true);
    }
  });
  document.addEventListener('pointerlockerror', () => { pointerLocked = false; });
  window.addEventListener('mousemove', (e) => {
    if (screen !== 'stage' || !R || R.state !== 'playing' || paused || levelUpOpen) return;
    if (pointerLocked) {
      camYaw -= (e.movementX || 0) * 0.0024;
      camPitch = clamp(camPitch - (e.movementY || 0) * 0.002, -0.62, 0.34);
    } else if (rmbDrag) {
      camYaw -= (e.movementX || 0) * 0.0045;
      camPitch = clamp(camPitch - (e.movementY || 0) * 0.0035, -0.62, 0.34);
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') { toggleMute(); return; }
    if (screen !== 'stage') return;
    if (levelUpOpen) {
      if (e.code === 'Digit1' || e.code === 'Numpad1') pickUpgrade(0);
      else if (e.code === 'Digit2' || e.code === 'Numpad2') pickUpgrade(1);
      else if (e.code === 'Digit3' || e.code === 'Numpad3') pickUpgrade(2);
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (R && R.state === 'playing') { e.preventDefault(); setPaused(!paused); }
      return;
    }
    if (paused || !R || R.state !== 'playing') return;
    if (e.code === 'KeyQ') { activateUltimate(); return; }
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'KeyC') siphonHeld = true;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'KeyC') siphonHeld = false;
  });
}

function setHudText(el, v) {
  if (el && el.__v !== v) { el.__v = v; el.textContent = v; }
}
function setHudWidth(el, pct) {
  const p = Math.round(clamp01(pct) * 1000) / 10;
  if (el && el.__w !== p) { el.__w = p; el.style.width = p + '%'; }
}
function setHudClass(el, cls, on) {
  if (el && el.classList.contains(cls) !== !!on) el.classList.toggle(cls, !!on);
}

function updateHud() {
  if (!R || !P || screen !== 'stage') return;
  const node = R.node;
  setHudText(dom['hud-stage'], `${pad2(node.id)} // ${node.name}`);
  setHudText(dom['hud-wave'], `WAVE ${pad2(Math.max(1, R.wave))}`);
  setHudText(dom['hud-wave-label'], R.waveLabel || '');
  const b = R.bounty;
  setHudText(dom['hud-bounty'], b ? (b.done ? `✓ ${b.label}` : `${b.label}  ${Math.min(b.value, b.target)}/${b.target}`) : 'NO BOUNTY');
  if (dom['hud-bounty']) dom['hud-bounty'].classList.toggle('is-done', !!(b && b.done));

  const boss = R.enemies.find((e) => e.alive && e.isBoss);
  if (dom['hud-boss']) {
    dom['hud-boss'].hidden = !boss;
    if (boss) {
      setHudText(dom['boss-name'], boss.bossName || 'BOSS');
      setHudText(dom['boss-phase'], boss.phase2 ? 'PHASE II' : 'PHASE I');
      setHudWidth(dom['boss-fill'], boss.hp / boss.maxHp);
    }
  }

  setHudText(dom['hud-score'], String(Math.round(R.score)).padStart(6, '0'));
  setHudText(dom['hud-kills'], String(R.kills));
  setHudText(dom['hud-ns'], String(R.nsEarned));
  const secs = Math.floor(R.time);
  setHudText(dom['hud-time'], `${pad2(Math.floor(secs / 60))}:${pad2(secs % 60)}`);

  const hpPct = P.hp / P.maxHp;
  setHudWidth(dom['hp-fill'], hpPct);
  setHudText(dom['hp-text'], `${Math.ceil(P.hp)} / ${P.maxHp} · ${Math.ceil(hpPct * 100)}%`);
  if (dom['hp-fill']) dom['hp-fill'].classList.toggle('is-low', hpPct < 0.35);
  setHudWidth(dom['xp-fill'], P.xp / P.xpNext);
  setHudText(dom['xp-text'], `LV ${P.level} · ${Math.floor(P.xp)}/${P.xpNext}`);

  // ally chips
  const alliesEl = dom['hud-allies'];
  if (alliesEl) {
    const sig = R.allies.map((a) => `${a.id}:${a.rank}`).join('|') + `|${R.loadout.synergy ? 1 : 0}`;
    if (alliesEl.__sig !== sig) {
      alliesEl.__sig = sig;
      if (R.allies.length) {
        alliesEl.innerHTML = R.allies.map((a) => `<span class="ally-chip" style="--accent:${a.def.accent}"><b>${escapeHtml(a.name)}</b><i>MK ${a.rank}</i></span>`).join('')
          + (R.loadout.synergy ? `<span class="ally-chip is-synergy"><b>${escapeHtml(SYNERGY.name)}</b><i>SYNERGY</i></span>` : '');
      } else {
        alliesEl.innerHTML = '<span class="ally-chip ally-chip--empty"><b>NO COMPANIONS</b><i>RECRUIT IN ARMORY</i></span>';
      }
    }
  }

  // dash
  const dashReady = P.dashCd <= 0 && P.dashT <= 0;
  setHudText(dom['dash-state'], dashReady ? 'READY' : `${P.dashCd.toFixed(1)}s`);
  setHudClass(dom['slot-dash'], 'is-ready', dashReady);
  setHudClass(dom['slot-dash'], 'is-cd', !dashReady);

  // siphon
  const range = siphonRange();
  const pos = playerSim.state.pos;
  const targetable = R.enemies.some((e) => e.alive && e.spawnT <= 0 && !e.powerStolen && (e.markT > 0 || e.hp / e.maxHp <= 0.35) && Math.hypot(e.x - pos.x, e.z - pos.z) <= range);
  const siphoning = P.siphonOn && P.siphonTargetId != null;
  setHudText(dom['siphon-state'], siphoning ? `STEALING ${Math.floor(clamp01(P.siphonCharge) * 100)}%` : targetable ? 'TARGET IN RANGE — HOLD C' : 'NO WOUNDED TARGET');
  setHudWidth(dom['siphon-fill'], siphoning ? P.siphonCharge : 0);
  setHudClass(dom['slot-siphon'], 'is-ready', targetable && !siphoning);
  setHudClass(dom['slot-siphon'], 'is-active', siphoning);

  // ultimate
  setHudText(dom['ult-name'], P.ultimate.name);
  const ultReady = P.ultCd <= 0;
  setHudText(dom['ult-state'], ultReady ? 'READY — Q' : `${P.ultCd.toFixed(1)}s`);
  setHudWidth(dom['ult-fill'], ultCdReadyFrac());
  setHudClass(dom['slot-ult'], 'is-ready', ultReady);
  setHudClass(dom['slot-ult'], 'is-cd', !ultReady);

  // kill chain badge
  const comboEl = dom['hud-combo'];
  if (comboEl && feel) {
    const on = feel.combo >= 2;
    if (comboEl.__sig !== (on ? feel.combo : 0)) {
      comboEl.__sig = on ? feel.combo : 0;
      comboEl.classList.toggle('is-on', on);
      if (on) {
        const tier = feel.comboTier;
        comboEl.classList.toggle('is-hot', !!(tier && tier.tone !== 'emerald'));
        const cb = comboEl.querySelector('b'), cs = comboEl.querySelector('span');
        if (cb) cb.textContent = `×${feel.combo}`;
        if (cs) cs.textContent = tier ? tier.label : 'KILL CHAIN';
        comboEl.classList.remove('is-pop');
        void comboEl.offsetWidth;
        comboEl.classList.add('is-pop');
      }
    }
    if (on) setHudWidth(dom['combo-fill'], clamp01(feel.comboT / 2.8));
  }
}
function ultCdReadyFrac() {
  if (!P || P.ultCdMax <= 0) return 1;
  return clamp01(1 - P.ultCd / P.ultCdMax);
}

function updateAmbientStage(dt) {
  if (!R || !P) return;
  if (arena) arena.update(dt);
  playerSim.state.vel.set(0, 0, 0);
  playerSim.state.tagFactor = 1;
  updatePlayerAnim(dt);
  tickMaterials(elapsed);
}

function updateStage(dt) {
  R.time += dt;
  if (R.bannerT > 0) { R.bannerT -= dt; if (R.bannerT <= 0) dom['wave-banner'].classList.remove('is-on'); }
  if (R.toastT > 0) { R.toastT -= dt; if (R.toastT <= 0) dom['hud-toast'].classList.remove('is-on'); }

  updateTiles(dt);
  updatePlayer(dt);
  updatePlayerAnim(dt);
  updateWaves(dt);
  if (!R || R.state !== 'playing') return;
  updateEnemies(dt);
  updateAllies(dt);
  updateProjectiles(dt);
  updateTelegraphs(dt);
  updateZones(dt);
  if (!R || R.state !== 'playing') return;
  updateVfx(dt);
  updateCamera(dt);
  if (arena) arena.update(dt);
  tickMaterials(elapsed);
}

function updateDomFx(dt) {
  if (damageFlashT > 0) damageFlashT = Math.max(0, damageFlashT - dt);
  const df = dom['damage-flash'];
  if (df) {
    let v = Math.round(clamp01(damageFlashT / 0.55) * 80) / 100;
    if (R && R.state === 'playing' && P && P.hp / P.maxHp < 0.35) v = Math.max(v, 0.16 + 0.08 * Math.sin(elapsed * 6));
    if (df.__o !== v) { df.__o = v; df.style.opacity = String(v); }
  }
  if (screen === 'stage' && dom['crosshair']) {
    const show = !paused && !levelUpOpen && R && R.state === 'playing';
    const v = show ? '1' : '0';
    if (dom['crosshair'].__o !== v) { dom['crosshair'].__o = v; dom['crosshair'].style.opacity = v; }
    const hit = P ? P.hurtT : 0;
    const h = hit > 0 ? '1' : '0';
    if (dom['crosshair'].__h !== h) { dom['crosshair'].__h = h; dom['crosshair'].classList.toggle('is-hit', hit > 0); }
  }
}

let booted = false;
function markBooted() {
  if (booted) return;
  booted = true;
  const veil = dom['boot-veil'];
  if (!veil) return;
  veil.style.transition = 'opacity 0.55s ease';
  veil.style.opacity = '0';
  veil.style.pointerEvents = 'none';
  setTimeout(() => { veil.hidden = true; }, 620);
}

function frame(now) {
  requestAnimationFrame(frame);
  try {
    tick(now);
  } catch (err) {
    if (!window.__doom3dLastError) {
      window.__doom3dLastError = String((err && err.stack) || err);
      console.error('frame error', err);
    }
  }
}

function tick(now) {
  if (!renderer || !scene || !camera) return;
  const dt = Math.min(0.05, Math.max(0.0001, (now - lastTime) / 1000));
  lastTime = now;
  elapsed += dt;

  if (screen === 'stage' && R) {
    const frozen = feel && feel.hitStopT > 0;
    if (R.state === 'playing' && !paused && !levelUpOpen) {
      if (frozen) {
        // Hit-stop: freeze the simulation for 30-85 ms, keep camera and VFX alive.
        updateVfx(dt);
        updateCamera(dt);
        tickMaterials(elapsed);
      } else {
        updateStage(dt);
      }
    } else {
      updateVfx(dt);
      updateAmbientStage(dt);
      if (!paused && !levelUpOpen) updateCamera(dt);
    }
    updateHud();
  } else {
    updateVfx(dt);
    updateMenuScene(dt);
    tickMaterials(elapsed);
  }
  if (feel) feel.tick(dt);
  if (floaters) floaters.update(dt);
  updateDomFx(dt);
  hitFx = Math.max(0, hitFx - dt * 2.6);
  if (P && R) {
    hitFx = Math.max(
      hitFx,
      P.dashT > 0 ? 0.55 : 0,
      R.state === 'playing' && P.hp / P.maxHp < 0.35 ? 0.25 + 0.12 * Math.sin(elapsed * 6) : 0,
      damageFlashT > 0.25 ? (damageFlashT - 0.25) * 1.6 : 0,
    );
  }
  renderScene();
  markBooted();
}

// Small debug / QA surface used for smoke tests from the console.
window.__doom3d = {
  get state() {
    return {
      screen, paused, levelUpOpen, booted,
      user: profile ? profile.username : null,
      run: R ? {
        node: R.node.id, wave: R.wave, waveState: R.waveState, state: R.state,
        queue: R.waveQueue.length, spawnT: R.waveSpawnT, time: R.time, firing, pointerLocked, paused, crosshair: dom['crosshair'] ? dom['crosshair'].style.opacity : null,
        kills: R.kills, steals: R.steals, score: R.score, nsEarned: R.nsEarned,
        enemies: R.enemies.filter((e) => e.alive).length, projectiles: R.projectiles.length,
        level: P.level, xp: P.xp, hp: P.hp, maxHp: P.maxHp, ult: P.ultimate.name, ultCd: P.ultCd,
        thieves: P.stolenUnique.size, pos: [playerSim.state.pos.x, playerSim.state.pos.y, playerSim.state.pos.z],
        combo: feel ? feel.combo : 0, hitStop: feel ? feel.hitStopT : 0,
        result: R.result || null,
      } : null,
    };
  },
  enter: (name) => enterProfile(name),
  hub: (tab) => openHub(tab || 'map'),
  stage: (id) => startStage(getNode(id)),
  win: () => finishStage(true),
  lose: () => finishStage(false),
  killAll: () => { if (R) for (const e of R.enemies) if (e.alive) killEnemy(e, 'ult'); },
  killOne: (i) => { const e = R && R.enemies[i]; if (e && e.alive) killEnemy(e, 'ult'); },
  weakenAll: (frac = 0.25) => { if (R) for (const e of R.enemies) if (e.alive) e.hp = Math.max(1, Math.round(e.maxHp * frac)); },
  grantXp: (n) => gainXp(n),
  pickUpgrade: (i) => pickUpgrade(i),
  probeRig: (key) => { try { const b = RIG_BUILDERS[key]; if (!b) return 'no-builder'; const r = b({ profile: '3P_worldmodel', faction: 'ENEMY' }); return r && r.root ? 'ok' : 'no-root'; } catch (e) { return String((e && e.message) || e); } },
  ult: () => activateUltimate(),
  pause: (v) => setPaused(v),
  teleport: (x, z) => { if (playerSim) { playerSim.state.pos.set(x, groundHeightAt(x, z), z); playerSim.state.vel.set(0, 0, 0); playerClothPrev = null; } },
  rendererInfo: () => renderer ? { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, points: renderer.info.render.points, lines: renderer.info.render.lines } : null,
  post: (key, value) => { if (postfx) { if (value !== undefined) postfx.setParam(key, value); return { params: { ...postfx.params }, info: postfx.info }; } return null; },
  feel: () => feel ? { hitStopT: feel.hitStopT, combo: feel.combo, comboT: feel.comboT, comboBest: feel.comboBest } : null,
  debug: () => (R ? {
    firing, paused, camYaw, camPitch, speedMult: playerSim.state.tagFactor,
    enemies: R.enemies.map((e) => ({ t: e.type, x: +e.x.toFixed(2), z: +e.z.toFixed(2), hp: Math.round(e.hp), alive: e.alive, sp: +e.spawnT.toFixed(2) })),
    floaters: floaters ? floaters.active : 0,
  } : null),
};

try {
  boot();
} catch (err) {
  console.error(err);
  const el = document.getElementById('boot-status');
  if (el) el.textContent = 'Boot error: ' + (err && err.message ? err.message : String(err));
}
