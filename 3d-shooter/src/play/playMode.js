// 3d-shooter/src/play/playMode.js
// Direct playable stage entry: 3d-shooter/index.html?mode=play&node=<N>
// Zero guns. Dr. Doom fights unarmed (melee strike + arcane palm burst) against the 3D hero rigs
// that exist on disk, in the Midtown NYC arena (core/arena.js), with a minimal combat HUD.
// The full roguelite shell (entry, war table, armory) keeps living at 3d-shooter/play.html.

import * as THREE from 'three';
import { CAMERA_STATE, LAYERS } from '../core/constants.js';
import { prebakeTextures, clamp, clamp01 } from '../core/textures.js';
import {
  prebakeMaterials, setLightingPreset, tickMaterials, unregisterMaterial,
} from '../core/materials.js';
import { createMidtownArena } from '../core/arena.js';
import { createMovementSim, wishDirFromInput } from '../core/movement.js';
import { createAbilityState } from '../core/abilityState.js';
import { createAnimGraph } from '../core/animGraph.js';
import { createCameraRig } from '../core/cameraRig.js';
import { createDoctorDoom } from '../character/doom.js';
import { createSpiderManTom } from '../character/spiderman_tom.js';
import { createSpiderManAndrew } from '../character/spiderman_andrew.js';
import { createHulk } from '../character/hulk.js';
import { createScarletWitch } from '../character/scarlet_witch.js';
import { createDoctorStrange } from '../character/doctor_strange.js';
import { createReedRichards } from '../character/reed_richards.js';
import { createIronMan } from '../character/iron_man.js';
import { getNode, MAX_PLAYABLE_NODE } from '../../../campaign.js';
import { createPostFX, SHADOW_LAYER } from '../game/postfx.js';

/* ==========================================================================
   Data: enemy roster (every builder maps to a character file that exists), biome lighting
   ========================================================================== */
const TAU = Math.PI * 2;
const pad2 = (n) => String(n).padStart(2, '0');
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const ZERO2 = { x: 0, z: 0 };
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

const RIG_BUILDERS = Object.freeze({
  spiderman_tom: (o) => createSpiderManTom(o),
  spiderman_andrew: (o) => createSpiderManAndrew(o),
  doctor_strange: (o) => createDoctorStrange(o),
  scarlet_witch: (o) => createScarletWitch(o),
  reed_richards: (o) => createReedRichards(o),
  iron_man: (o) => createIronMan(o),
  hulk: (o) => createHulk(o),
});

const ENEMY_DEFS = Object.freeze({
  spider:  { rigKey: 'spiderman_tom',    hp: 52,  speed: 4.4, dmg: 8,  radius: 0.46, color: 0xff1744 },
  strange: { rigKey: 'doctor_strange',   hp: 82,  speed: 2.4, dmg: 11, radius: 0.50, color: 0xffd600 },
  thor:    { rigKey: 'hulk',             hp: 165, speed: 2.3, dmg: 16, radius: 0.72, color: 0x00e5ff },
  wanda:   { rigKey: 'scarlet_witch',    hp: 76,  speed: 3.2, dmg: 10, radius: 0.48, color: 0xff2d6f },
  reed:    { rigKey: 'reed_richards',    hp: 104, speed: 2.8, dmg: 11, radius: 0.48, color: 0xe8f0ff },
  mordo:   { rigKey: 'doctor_strange',   hp: 96,  speed: 2.9, dmg: 11, radius: 0.50, color: 0x8ff0c4 },
  wong:    { rigKey: 'doctor_strange',   hp: 134, speed: 2.1, dmg: 12, radius: 0.56, color: 0xffd600 },
  cap:     { rigKey: 'spiderman_andrew', hp: 116, speed: 3.2, dmg: 12, radius: 0.52, color: 0x6fd8ff },
  ironman: { rigKey: 'iron_man',         hp: 126, speed: 2.6, dmg: 13, radius: 0.52, color: 0xffb347 },
});

const BIOME_LOOK = Object.freeze({
  midtown:   { lighting: 'night' },
  sanctum:   { lighting: 'dusk' },
  safehouse: { lighting: 'studio' },
  baxter:    { lighting: 'noon' },
  asgard:    { lighting: 'dusk' },
  westview:  { lighting: 'dusk' },
  kamartaj:  { lighting: 'noon' },
  mirror:    { lighting: 'night' },
  vault:     { lighting: 'night' },
  lobby:     { lighting: 'studio' },
  starkdeck: { lighting: 'night' },
  rooftop:   { lighting: 'night' },
});

// F5 camera cycle for play mode: third person back -> third person front -> first person hands.
const CAM_MODES = Object.freeze([
  CAMERA_STATE.THIRD_PERSON_BACK,
  CAMERA_STATE.THIRD_PERSON_FRONT,
  CAMERA_STATE.FIRST_PERSON,
]);
const CAM_LABELS = Object.freeze(['3P BACK', '3P FRONT', '1P HANDS']);
const CAM_SHORT = Object.freeze(['3P', '3P FRONT', '1P']);

const FALLBACK_WAVES = Object.freeze([
  { queue: ['spider', 'spider', 'spider'], label: 'SPIDER-MAN SCOUTS' },
]);

/* ==========================================================================
   HUD shell (created only in play mode; viewer DOM is hidden by play.css)
   ========================================================================== */
const SHELL_HTML = `
<div id="play-root" class="play-mode">
  <canvas id="play-canvas" tabindex="0" aria-label="Doom's Campaign 3D play field"></canvas>
  <div id="pl-vignette" aria-hidden="true"></div>
  <div id="pl-hurt" aria-hidden="true"></div>

  <div id="pl-top">
    <a id="pl-menu" class="pl-btn pl-btn--menu" href="../index.html">&larr; Menu</a>
    <div class="pl-chip pl-chip--node"><span>NODE</span><b id="pl-node">01</b><em id="pl-node-name">MIDTOWN NYC</em></div>
    <div class="pl-chip pl-chip--foes"><span>FOES</span><b id="pl-foes">0</b></div>
    <div class="pl-chip pl-chip--hp"><span>HP</span><div class="pl-hpbar"><i id="pl-hp-fill"></i></div><b id="pl-hp-text">100 / 100</b></div>
    <button id="pl-cam" class="pl-btn" type="button" title="F5">CAM &middot; 3P BACK</button>
    <button id="pl-debug-btn" class="pl-btn pl-btn--ghost" type="button" aria-expanded="false">DEBUG</button>
  </div>

  <div id="pl-banner" aria-live="polite"></div>
  <div id="pl-crosshair" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></div>
  <div id="pl-bars" aria-hidden="true"></div>
  <div id="pl-hint">
    <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / ARROWS MOVE</span>
    <span><kbd>LMB</kbd> / <kbd>F</kbd> PALM BURST</span>
    <span><kbd>G</kbd> / <kbd>RMB</kbd> STRIKE</span>
    <span><kbd>SPACE</kbd> JUMP &middot; <kbd>C</kbd> CROUCH</span>
    <span><kbd>F5</kbd> CAMERA</span>
  </div>

  <div id="pl-debug" hidden>
    <b>DEBUG</b>
    <pre id="pl-debug-stats"></pre>
    <a href="./index.html">3D HERO SHOWCASE &#8599;</a>
  </div>

  <div id="pl-touch">
    <div id="pl-stick" aria-label="Move joystick"><i id="pl-stick-nub"></i></div>
    <div id="pl-tbtns">
      <button id="pl-btn-cam2" class="pl-tbtn pl-tbtn--sm" type="button">CAM</button>
      <button id="pl-btn-jump" class="pl-tbtn pl-tbtn--sm" type="button">JUMP</button>
      <button id="pl-btn-crouch" class="pl-tbtn pl-tbtn--sm" type="button">CROUCH</button>
      <button id="pl-btn-strike" class="pl-tbtn" type="button">STRIKE</button>
      <button id="pl-btn-blast" class="pl-tbtn pl-tbtn--blast" type="button">PALM BURST</button>
    </div>
  </div>

  <div id="pl-overlay" hidden>
    <div class="pl-result">
      <span class="pl-result__k" id="pl-result-k">STAGE 01 CLEAR</span>
      <h1 id="pl-result-t">VICTORY</h1>
      <p id="pl-result-s"></p>
      <div class="pl-result__actions">
        <button id="pl-next" class="pl-btn pl-btn--primary" type="button">NEXT NODE &#9654;</button>
        <button id="pl-retry" class="pl-btn" type="button">RETRY</button>
        <a class="pl-btn pl-btn--ghost" href="../index.html">&larr; MENU</a>
      </div>
    </div>
  </div>
</div>`;

function cacheDom() {
  const ids = [
    'play-root', 'play-canvas', 'pl-vignette', 'pl-hurt', 'pl-menu', 'pl-node', 'pl-node-name',
    'pl-foes', 'pl-hp-fill', 'pl-hp-text', 'pl-cam', 'pl-debug-btn', 'pl-banner', 'pl-crosshair',
    'pl-bars', 'pl-hint', 'pl-debug', 'pl-debug-stats', 'pl-touch', 'pl-stick', 'pl-stick-nub',
    'pl-btn-cam2', 'pl-btn-jump', 'pl-btn-crouch', 'pl-btn-strike', 'pl-btn-blast',
    'pl-overlay', 'pl-result-k', 'pl-result-t', 'pl-result-s', 'pl-next', 'pl-retry',
  ];
  const dom = {};
  for (const id of ids) dom[id] = document.getElementById(id);
  return dom;
}

/* ==========================================================================
   Direct play director
   ========================================================================== */
export function startPlay(opts = {}) {
  const dom = {};
  document.body.classList.add('is-play');
  document.body.insertAdjacentHTML('beforeend', SHELL_HTML);
  for (const [k, v] of Object.entries(cacheDom())) dom[k] = v;

  const ac = new AbortController();
  const signal = ac.signal;

  // ---- state -----------------------------------------------------------------
  let renderer = null;
  let scene = null;
  let camera = null;
  let arena = null;
  let postfx = null;
  let playerRig = null;
  let playerAnim = null;
  let playerAbility = null;
  let playerSim = null;
  let cameraRig = null;
  let vmScene = null;
  let vmCamera = null;
  let cloakPrev = null;
  let groundHeightAt = () => 0;

  let node = null;
  let waves = [];
  let waveIdx = -1;
  let waveState = 'idle';
  let waveQueue = [];
  let waveSpawnT = 0;
  let waveInterval = 0.85;
  let waveClearT = 0;

  let state = 'playing'; // playing | victory | defeat
  let hp = 100;
  let maxHp = 100;
  let hurtT = 0;
  let invulnT = 0;
  let fireCd = 0;
  let meleeCd = 0;
  let camShake = 0;
  let camYaw = Math.PI;
  let camPitch = -0.14;
  let camIdx = 0;
  let jumpQueued = false;
  let firing = false;
  let rmbDrag = false;
  let pointerLocked = false;
  let crouchToggle = false;
  let godMode = false;
  let bannerT = 0;
  let fps = 60;
  let frameMs = 16.7;
  let debugT = 0;
  let booted = false;

  const keys = Object.create(null);
  const touchMove = { x: 0, y: 0 };
  const enemies = [];
  const bolts = [];
  const fxList = [];
  const fxPool = [];
  const casters = [];
  let ringGeo = null;
  let boltGeo = null;
  let boltMat = null;
  let fxGroup = null;
  let PLAY_BOUNDS = { minX: -12, maxX: 12, minZ: -7, maxZ: 7 };

  let nextId = 1;
  let rafId = 0;
  let lastTime = 0;
  let elapsed = 0;
  let ro = null;

  const _eye = new THREE.Vector3();
  const _proj = new THREE.Vector3();

  /* ---- small DOM helpers ---- */
  function setText(el, v) { if (el && el.__v !== v) { el.__v = v; el.textContent = v; } }
  function setWidth(el, pct) {
    const p = Math.round(clamp01(pct) * 1000) / 10;
    if (el && el.__w !== p) { el.__w = p; el.style.width = p + '%'; }
  }

  /* ---- node resolution ---- */
  function resolveNode(raw) {
    const n = Math.floor(Number(raw));
    let found = getNode(Number.isFinite(n) && n >= 1 ? clamp(n, 1, MAX_PLAYABLE_NODE) : 1);
    if (!found || !found.playable) found = getNode(1);
    return found;
  }

  /* ---- render setup ---- */
  function applyLighting(name) {
    const env = setLightingPreset(name);
    renderer.setClearColor(new THREE.Color(env.preset.background), 1);
    if (postfx) { postfx.setClearColor(env.preset.background); postfx.setSun(env.preset.sunDir); }
    if (arena) arena.setLightingPreset(name);
  }

  function enableShadowLayer(root) {
    if (!root) return;
    root.traverse((o) => { if (o.isMesh) o.layers.enable(SHADOW_LAYER); });
  }

  function resize() {
    if (!renderer || !cameraRig) return;
    const root = dom['play-root'];
    const w = Math.max(280, root.clientWidth || window.innerWidth || 1);
    const h = Math.max(240, root.clientHeight || window.innerHeight || 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    cameraRig.setAspect(w / h);
    // Narrow portrait screens: back the third-person boom off so Doom does not fill the frame.
    cameraRig.state.armLength = (w / h) < 0.75 ? 5.4 : 4.0;
    if (postfx) postfx.setSize(w, h, dpr);
  }

  function disposeRig(rig) {
    if (!rig) return;
    const mats = new Set();
    for (const root of [rig.root, rig.viewmodel && rig.viewmodel.root]) {
      if (!root) continue;
      root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const ml = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ml) if (m) mats.add(m);
      });
      if (root.parent) root.parent.remove(root);
    }
    for (const m of mats) { unregisterMaterial(m); m.dispose(); }
  }

  /* ---- FX: pooled ground rings ---- */
  function spawnRing(x, y, z, color, r0, r1, dur, opacity = 0.85) {
    if (!fxGroup) return;
    let fx;
    if (fxPool.length) {
      fx = fxPool.pop();
    } else {
      const mat = new THREE.MeshBasicMaterial({
        transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide, toneMapped: false,
      });
      fx = { mesh: new THREE.Mesh(ringGeo, mat), mat };
    }
    fx.mat.color.setHex(color);
    fx.mat.opacity = opacity;
    fx.mesh.position.set(x, y, z);
    fx.mesh.scale.set(r0, 1, r0);
    fx.mesh.visible = true;
    fxGroup.add(fx.mesh);
    fx.t = 0; fx.dur = Math.max(0.05, dur); fx.r0 = r0; fx.r1 = r1; fx.opacity = opacity;
    fxList.push(fx);
  }

  function updateFx(dt) {
    for (let i = fxList.length - 1; i >= 0; i--) {
      const fx = fxList[i];
      fx.t += dt;
      const k = clamp01(fx.t / fx.dur);
      const r = fx.r0 + (fx.r1 - fx.r0) * easeOutCubic(k);
      fx.mesh.scale.set(r, 1, r);
      fx.mat.opacity = fx.opacity * (1 - k);
      if (k >= 1) {
        fxGroup.remove(fx.mesh);
        fx.mesh.visible = false;
        fxList.splice(i, 1);
        if (fxPool.length < 24) fxPool.push(fx); else fx.mat.dispose();
      }
    }
  }

  /* ---- enemy factory ---- */
  function makeBar(e) {
    const el = document.createElement('div');
    el.className = 'pl-ebar' + (e.isBoss ? ' pl-ebar--boss' : '');
    const fill = document.createElement('i');
    el.appendChild(fill);
    dom['pl-bars'].appendChild(el);
    e.bar = el;
    e.barFill = fill;
  }

  function pickSpawnPoint() {
    const p = playerSim.state.pos;
    for (let tries = 0; tries < 30; tries++) {
      const a = Math.random() * TAU;
      const r = 6.5 + Math.random() * 4.0;
      const x = clamp(p.x + Math.cos(a) * r, PLAY_BOUNDS.minX + 0.8, PLAY_BOUNDS.maxX - 0.8);
      const z = clamp(p.z + Math.sin(a) * r, PLAY_BOUNDS.minZ + 0.8, PLAY_BOUNDS.maxZ - 0.8);
      if (Math.hypot(x - p.x, z - p.z) < 4.2) continue;
      let clear = true;
      for (const e of enemies) {
        if (e.alive && Math.hypot(e.x - x, e.z - z) < 1.9) { clear = false; break; }
      }
      if (clear) return { x, z };
    }
    return { x: PLAY_BOUNDS.minX + 1.5, z: 0 };
  }

  function spawnEnemy(type, o = {}) {
    const def = ENEMY_DEFS[type] || ENEMY_DEFS.spider;
    const builder = RIG_BUILDERS[def.rigKey];
    if (!builder) return null;
    const boss = !!o.boss;
    const pos = o.x != null && o.z != null ? { x: o.x, z: o.z } : pickSpawnPoint();
    const waveScale = 1 + 0.07 * Math.max(0, waveIdx);
    const nodeScale = 1 + 0.10 * (node.id - 1);
    const maxEnemyHp = Math.round(def.hp * nodeScale * waveScale * (boss ? 2.6 : 1));
    let rig = null;
    try {
      rig = builder({ profile: '3P_worldmodel', faction: 'ENEMY' });
    } catch (err) {
      console.error('rig build failed', def.rigKey, err);
      return null;
    }
    scene.add(rig.root);
    enableShadowLayer(rig.root);
    const radius = def.radius * (boss ? 1.22 : 1);
    const e = {
      id: nextId++, type, def, rig, boss,
      isBoss: boss, bossName: boss && node.boss ? node.boss.name : null,
      x: clamp(pos.x, PLAY_BOUNDS.minX, PLAY_BOUNDS.maxX),
      z: clamp(pos.z, PLAY_BOUNDS.minZ, PLAY_BOUNDS.maxZ),
      y: 0, yaw: Math.PI, yawTarget: Math.PI, vx: 0, vz: 0, knockVx: 0, knockVz: 0,
      hp: maxEnemyHp, maxHp: maxEnemyHp, alive: true, spawnT: 0.5, hitFlash: 0,
      stunT: 0, windup: 0, attackCd: rand(0.3, 0.8), atkInterval: boss ? 1.05 : 1.35,
      speed: def.speed * (1 + 0.02 * (node.id - 1)),
      dmg: def.dmg * (1 + 0.06 * (node.id - 1)) * (boss ? 1.35 : 1),
      radius, reach: radius + 1.15 + (boss ? 0.4 : 0), scale: boss ? 1.2 : 1.0,
      walkPhase: Math.random() * TAU, phase: rand(0, TAU), bar: null, barFill: null,
    };
    e.y = groundHeightAt(e.x, e.z);
    rig.root.name = `PlayEnemy_${type}_${e.id}`;
    makeBar(e);
    enemies.push(e);
    return e;
  }

  function angleLerp(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    return a + d * t;
  }

  // Procedural locomotion + windup pose on the rig bones (same bones every hero rig exposes).
  function animateEnemy(e, dt) {
    const rig = e.rig;
    if (!rig) return;
    const B = rig.bones;
    const speed = Math.hypot(e.vx, e.vz);
    const moving = speed > 0.25 && e.spawnT <= 0 && e.windup <= 0 && e.stunT <= 0;
    e.walkPhase += dt * (moving ? 4.6 + speed * 1.1 : 1.8);
    const amp = moving ? clamp01(speed / Math.max(0.5, e.speed)) : 0;
    const sw = Math.sin(e.walkPhase) * 0.62 * amp;
    e.yaw = angleLerp(e.yaw, e.yawTarget, 1 - Math.exp(-dt * 9));
    const spawnK = e.spawnT > 0 ? 1 - e.spawnT / 0.5 : 1;
    const pop = e.hitFlash > 0 ? 1 + 0.05 * (e.hitFlash / 0.18) : 1;
    const sc = e.scale * (0.35 + 0.65 * easeOutCubic(spawnK)) * pop;
    rig.root.position.set(e.x, e.y, e.z);
    rig.root.rotation.set(0, e.yaw, 0);
    rig.root.scale.set(sc, sc, sc);

    const cast = e.windup > 0 ? clamp01(1 - e.windup / 0.3) : 0;
    const stunned = e.stunT > 0 ? 1 : 0;
    const bob = Math.abs(Math.sin(e.walkPhase)) * 0.03 * amp;
    const set = (bone, x, y, z) => { const b = B[bone]; if (b) b.rotation.set(x, y, z, 'XYZ'); };

    if (B.Hips && rig.dims) {
      B.Hips.position.set(0, rig.dims.hipsY + bob - 0.04 * stunned, 0);
      B.Hips.rotation.set(0.02 + 0.06 * amp + 0.16 * stunned, 0, Math.sin(e.walkPhase) * 0.04 * amp);
    }
    set('Spine', 0.03 * amp + 0.2 * stunned + 0.05 * cast, 0, 0);
    set('Spine1', Math.sin(elapsed * 1.4 + e.phase) * 0.02 + 0.08 * stunned, Math.sin(e.walkPhase) * 0.05 * amp, 0);
    set('Neck', -0.04 * stunned, Math.sin(elapsed * 0.8 + e.phase) * 0.14, 0);
    set('Head', 0.02 + 0.06 * cast - 0.08 * stunned, Math.sin(elapsed * 0.6 + e.phase * 1.7) * 0.12, 0);
    set('UpperLeg_L', -sw - 0.06, 0, 0.03);
    set('UpperLeg_R', sw - 0.06, 0, -0.03);
    set('LowerLeg_L', Math.max(0, -Math.sin(e.walkPhase)) * 0.85 * amp + 0.07 + 0.16 * stunned, 0, 0);
    set('LowerLeg_R', Math.max(0, Math.sin(e.walkPhase)) * 0.85 * amp + 0.07 + 0.16 * stunned, 0, 0);
    set('Foot_L', sw * 0.3 - 0.04, 0, 0);
    set('Foot_R', -sw * 0.3 - 0.04, 0, 0);
    set('Shoulder_L', 0, 0, 0);
    set('Shoulder_R', 0, 0, 0);
    set('UpperArm_L', -0.06 + sw * 0.5 + 0.5 * stunned - 0.7 * cast, 0, 0.09 + 0.2 * cast);
    set('UpperArm_R', -0.06 - sw * 0.5 - 1.05 * cast + 0.5 * stunned, 0, -0.09 - 0.2 * cast);
    set('Forearm_L', -0.28 - 0.15 * amp - 0.6 * cast, 0, 0);
    set('Forearm_R', -0.28 - 0.22 * cast - 0.12 * amp, 0, 0);
    set('Hand_L', 0, 0, 0);
    set('Hand_R', -0.25 * cast, 0, 0);
  }

  function aliveCount() {
    let n = 0;
    for (const e of enemies) if (e.alive) n++;
    return n;
  }

  function killEnemy(e) {
    if (!e.alive) return;
    e.alive = false;
    e.hp = 0;
    spawnRing(e.x, e.y + 0.07, e.z, e.isBoss ? 0xffd24a : e.def.color, 0.4, e.isBoss ? 4.4 : 2.5, 0.42, 0.95);
    if (e.bar && e.bar.parentNode) e.bar.parentNode.removeChild(e.bar);
    e.bar = null; e.barFill = null;
    disposeRig(e.rig);
    e.rig = null;
    camShake = Math.min(1.2, camShake + (e.isBoss ? 0.7 : 0.18));
  }

  function damageEnemy(e, dmg, kx = 0, kz = 0) {
    if (!e.alive || e.spawnT > 0.2) return;
    e.hp -= dmg;
    e.hitFlash = 0.18;
    e.knockVx += kx; e.knockVz += kz;
    spawnRing(e.x, e.y + 0.07, e.z, 0x9dff6b, 0.25, 1.1 + e.radius, 0.22, 0.9);
    if (e.hp <= 0) killEnemy(e);
  }

  /* ---- player damage ---- */
  function damagePlayer(dmg) {
    if (godMode || state !== 'playing' || invulnT > 0) return;
    hp = Math.max(0, hp - dmg);
    hurtT = 0.45;
    invulnT = 0.35;
    camShake = Math.min(1.4, camShake + 0.9);
    const p = playerSim.state.pos;
    spawnRing(p.x, p.y + 0.07, p.z, 0xff3355, 0.4, 1.9, 0.3, 0.85);
    if (hp <= 0) finish(false);
  }

  /* ---- enemy AI: chase -> windup -> strike ---- */
  function updateEnemies(dt) {
    const p = playerSim.state.pos;
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (!enemies[i].alive) { enemies.splice(i, 1); continue; }
    }
    for (const e of enemies) {
      if (e.spawnT > 0) e.spawnT = Math.max(0, e.spawnT - dt);
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.stunT > 0) e.stunT = Math.max(0, e.stunT - dt);

      const kd = Math.exp(-dt * 8);
      e.knockVx *= kd; e.knockVz *= kd;
      e.x += e.knockVx * dt; e.z += e.knockVz * dt;

      const dx = p.x - e.x, dz = p.z - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      e.yawTarget = Math.atan2(dx, dz);

      const kSlow = 1 - Math.exp(-dt * 9);
      if (e.stunT > 0 || e.spawnT > 0) {
        e.vx += (0 - e.vx) * kSlow;
        e.vz += (0 - e.vz) * kSlow;
      } else if (e.windup > 0) {
        e.vx += (0 - e.vx) * kSlow;
        e.vz += (0 - e.vz) * kSlow;
      } else if (dist > e.reach) {
        const k = 1 - Math.exp(-dt * 6);
        e.vx += ((dx / dist) * e.speed - e.vx) * k;
        e.vz += ((dz / dist) * e.speed - e.vz) * k;
      } else {
        e.vx += (0 - e.vx) * kSlow;
        e.vz += (0 - e.vz) * kSlow;
        e.attackCd -= dt;
        if (e.attackCd <= 0 && dist <= e.reach + 0.45) {
          e.windup = 0.3;
          e.attackCd = e.atkInterval;
        }
      }
      e.x += e.vx * dt;
      e.z += e.vz * dt;

      if (e.windup > 0) {
        e.windup -= dt;
        if (e.windup <= 0) {
          e.windup = 0;
          const d2 = Math.hypot(p.x - e.x, p.z - e.z);
          spawnRing(e.x, e.y + 0.07, e.z, e.def.color, 0.4, 1.5 + e.radius + (e.isBoss ? 0.8 : 0), 0.26, 0.75);
          if (d2 <= e.reach + 0.75) damagePlayer(e.dmg);
        }
      }

      e.x = clamp(e.x, PLAY_BOUNDS.minX, PLAY_BOUNDS.maxX);
      e.z = clamp(e.z, PLAY_BOUNDS.minZ, PLAY_BOUNDS.maxZ);
      e.y += (groundHeightAt(e.x, e.z) - e.y) * Math.min(1, dt * 14);
    }

    // Soft separation so heroes fan out instead of stacking, and slide around Doom.
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      for (let j = i + 1; j < enemies.length; j++) {
        const c = enemies[j];
        const dx = c.x - a.x, dz = c.z - a.z;
        const d = Math.hypot(dx, dz) || 0.001;
        const minD = a.radius + c.radius + 0.35;
        if (d < minD) {
          const push = (minD - d) * 0.5;
          const ux = dx / d, uz = dz / d;
          a.x -= ux * push; a.z -= uz * push;
          c.x += ux * push; c.z += uz * push;
        }
      }
    }
    for (const e of enemies) {
      if (e.spawnT > 0.2) continue;
      const dx = e.x - p.x, dz = e.z - p.z;
      const d = Math.hypot(dx, dz) || 0.001;
      const minD = e.radius + 0.62;
      if (d < minD) {
        const push = Math.min(minD - d, minD * 0.5);
        e.x += (dx / d) * push;
        e.z += (dz / d) * push;
        e.x = clamp(e.x, PLAY_BOUNDS.minX, PLAY_BOUNDS.maxX);
        e.z = clamp(e.z, PLAY_BOUNDS.minZ, PLAY_BOUNDS.maxZ);
      }
    }
    for (const e of enemies) animateEnemy(e, dt);
  }

  /* ---- waves / victory / defeat ---- */
  function remainingFoes() {
    let n = aliveCount() + waveQueue.length;
    for (let i = waveIdx + 1; i < waves.length; i++) {
      const w = waves[i];
      n += (w && Array.isArray(w.queue) ? w.queue.length : 0) + (w && w.boss ? 1 : 0);
    }
    return n;
  }

  function showBanner(kicker, title, tone = '') {
    dom['pl-banner'].textContent = `${kicker}${title ? ' — ' + title : ''}`;
    dom['pl-banner'].className = 'is-on' + (tone ? ' is-' + tone : '');
    bannerT = 1.9;
  }

  function startWave(i) {
    waveIdx = i;
    const comp = waves[clamp(i, 0, waves.length - 1)] || FALLBACK_WAVES[0];
    waveQueue = Array.isArray(comp.queue) ? comp.queue.slice() : [];
    waveInterval = comp.interval || 0.85;
    waveSpawnT = 0.45;
    waveState = 'active';
    if (comp.boss && node.boss) spawnEnemy(node.boss.type, { boss: true, x: 0, z: -5.4 });
    if (waveQueue.length) spawnEnemy(waveQueue.shift());
    showBanner(`WAVE ${pad2(i + 1)}`, comp.label || node.name, comp.boss ? 'boss' : '');
  }

  function updateWaves(dt) {
    if (state !== 'playing') return;
    if (waveState === 'intermission') {
      waveClearT -= dt;
      if (waveClearT <= 0) {
        if (waveIdx + 1 >= waves.length) finish(true);
        else startWave(waveIdx + 1);
      }
      return;
    }
    if (waveState !== 'active') return;
    const alive = aliveCount();
    if (waveQueue.length && alive < 6) {
      waveSpawnT -= dt;
      if (waveSpawnT <= 0) {
        spawnEnemy(waveQueue.shift());
        waveSpawnT = waveInterval * (0.8 + Math.random() * 0.4);
      }
    }
    if (!waveQueue.length && alive === 0) {
      if (waveIdx + 1 >= waves.length) { finish(true); return; }
      waveState = 'intermission';
      waveClearT = 1.5;
      showBanner(`WAVE ${pad2(waveIdx + 1)} CLEAR`, 'NEXT WAVE INCOMING', 'clear');
    }
  }

  function finish(won) {
    if (state !== 'playing') return;
    state = won ? 'victory' : 'defeat';
    firing = false;
    clearKeys();
    setText(dom['pl-result-k'], won ? `STAGE ${pad2(node.id)} CLEAR` : `STAGE ${pad2(node.id)} FAILED`);
    dom['pl-result-t'].textContent = won ? 'VICTORY' : 'DEFEAT';
    dom['pl-result-t'].className = won ? 'is-win' : 'is-loss';
    dom['pl-result-s'].textContent = won
      ? `${node.name} — ALL HEROES DEFEATED`
      : 'DOOM HAS FALLEN. THE CAMPAIGN WAITS.';
    const hasNext = won && node.id < MAX_PLAYABLE_NODE;
    dom['pl-next'].hidden = !hasNext;
    if (hasNext) dom['pl-next'].textContent = `NEXT NODE ${pad2(node.id + 1)} ▸`;
    dom['pl-overlay'].hidden = false;
    try { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); } catch (err) { /* ignore */ }
  }

  /* ---- player actions ---- */
  function fireBolt() {
    if (state !== 'playing' || fireCd > 0) return false;
    fireCd = 0.19;
    const p = playerSim.state.pos;
    const cp = Math.cos(camPitch * 0.6), sp = Math.sin(camPitch * 0.6);
    const dx = Math.sin(camYaw) * cp, dy = sp, dz = Math.cos(camYaw) * cp;
    const sx = p.x + dx * 0.7, sy = p.y + 1.2 + dy * 0.3, sz = p.z + dz * 0.7;
    const mesh = new THREE.Mesh(boltGeo, boltMat);
    mesh.position.set(sx, sy, sz);
    scene.add(mesh);
    bolts.push({
      mesh, x: sx, y: sy, z: sz,
      vx: dx * 24, vy: dy * 24, vz: dz * 24,
      life: 1.35, dmg: 16 * (1 + 0.03 * (node.id - 1)),
    });
    playerAnim.applyCastKick(0.45);
    playerAbility.trigger('power');
    spawnRing(sx, groundHeightAt(sx, sz) + 0.07, sz, 0x2bff8c, 0.15, 0.9, 0.16, 0.8);
    return true;
  }

  function tryMelee() {
    if (state !== 'playing' || meleeCd > 0) return false;
    meleeCd = 0.48;
    playerAbility.trigger('strike');
    const p = playerSim.state.pos;
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    spawnRing(p.x, p.y + 0.07, p.z, 0x9dff6b, 0.9, 3.0, 0.26, 0.8);
    let hitAny = false;
    for (const e of enemies) {
      if (!e.alive || e.spawnT > 0.2) continue;
      const dx = e.x - p.x, dz = e.z - p.z;
      const d = Math.hypot(dx, dz) || 0.001;
      if (d > 2.9 + e.radius) continue;
      const dot = (dx * fx + dz * fz) / d;
      if (d > 1.5 && dot < Math.cos(1.0)) continue;
      damageEnemy(e, 26 * (1 + 0.03 * (node.id - 1)), (dx / d) * 6.5, (dz / d) * 6.5);
      e.stunT = Math.max(e.stunT, 0.28);
      hitAny = true;
    }
    if (hitAny) camShake = Math.min(1.2, camShake + 0.35);
    return hitAny;
  }

  function updateBolts(dt) {
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.life -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.mesh.position.set(b.x, b.y, b.z);
      let dead = b.life <= 0
        || b.x < PLAY_BOUNDS.minX - 1.5 || b.x > PLAY_BOUNDS.maxX + 1.5
        || b.z < PLAY_BOUNDS.minZ - 1.5 || b.z > PLAY_BOUNDS.maxZ + 1.5
        || b.y < 0.05 || b.y > 14;
      if (!dead) {
        for (const e of enemies) {
          if (!e.alive || e.spawnT > 0.2) continue;
          const dx = e.x - b.x, dz = e.z - b.z;
          const rr = e.radius + 0.42;
          if (dx * dx + dz * dz > rr * rr) continue;
          const eh = ((e.rig && e.rig.height) || 1.8) * e.scale;
          if (b.y < e.y - 0.1 || b.y > e.y + eh + 0.25) continue;
          const hv = Math.hypot(b.vx, b.vz) || 1;
          damageEnemy(e, b.dmg, (b.vx / hv) * 2.4, (b.vz / hv) * 2.4);
          dead = true;
          break;
        }
      }
      if (dead) { scene.remove(b.mesh); bolts.splice(i, 1); }
    }
  }

  function clearKeys() {
    for (const k in keys) keys[k] = false;
    touchMove.x = 0; touchMove.y = 0;
    firing = false; rmbDrag = false; jumpQueued = false;
    if (dom['pl-stick-nub']) dom['pl-stick-nub'].style.transform = 'translate(-50%, -50%)';
  }

  function applyCam() {
    if (!cameraRig) return;
    cameraRig.setMode(CAM_MODES[camIdx]);
    setText(dom['pl-cam'], `CAM · ${CAM_LABELS[camIdx]}`);
    setText(dom['pl-btn-cam2'], `CAM · ${CAM_SHORT[camIdx]}`);
  }

  function cycleCam() {
    camIdx = (camIdx + 1) % CAM_MODES.length;
    applyCam();
  }

  /* ---- movement + sim ---- */
  function updatePlayer(dt) {
    const p = playerSim.state.pos;
    const sim = playerSim.state;

    fireCd = Math.max(0, fireCd - dt);
    meleeCd = Math.max(0, meleeCd - dt);
    hurtT = Math.max(0, hurtT - dt);
    invulnT = Math.max(0, invulnT - dt);
    camShake = Math.max(0, camShake - dt * 4.2);

    const fwdAxis = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + touchMove.y, -1, 1);
    const rightAxis = clamp((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + touchMove.x, -1, 1);
    const crouchHeld = !!(keys.KeyC || keys.ControlLeft || keys.ControlRight || crouchToggle);
    const wish = wishDirFromInput(fwdAxis, rightAxis, camYaw, ZERO2);
    sim.tagFactor = 1;
    playerSim.setInput({ wishDir: wish, crouch: crouchHeld });
    if (jumpQueued) {
      playerSim.queueJump({ frac: 0 });
      jumpQueued = false;
    }
    playerSim.advance(dt);
    if (sim.onGround) p.y = groundHeightAt(p.x, p.z);
    if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z)) {
      p.set(0, groundHeightAt(0, 3.6), 3.6);
      sim.vel.set(0, 0, 0);
    }

    if (firing && fireCd <= 0) fireBolt();
    playerAbility.update(dt);
  }

  function updatePlayerAnim(dt, eff) {
    const p = playerSim.state.pos;
    const sim = playerSim.state;
    playerRig.firstPerson = eff === CAMERA_STATE.FIRST_PERSON;
    playerAnim.update(dt, {
      position: p, vel: sim.vel, aimYaw: camYaw, aimPitch: camPitch * 57.2958,
      onGround: sim.onGround, crouchBlend: sim.crouchBlend,
      runMaxSpeed: playerSim.preset.runSpeed, spinOffset: 0, ability: playerAbility,
      isFirstPerson: eff === CAMERA_STATE.FIRST_PERSON, groundHeightAt,
    });
    playerRig.setGroundY(p.y);
    playerRig.setCrouch(sim.crouchBlend);

    // Cloak solver: zero a huge root delta (teleport / respawn) so the cape never whips.
    if (playerRig.cloth) {
      if (!cloakPrev) cloakPrev = p.clone();
      _eye.subVectors(p, cloakPrev);
      cloakPrev.copy(p);
      if (_eye.lengthSq() > 0.36) _eye.set(0, 0, 0);
      playerRig.cloth.step(dt, { groundY: p.y, colliders: playerAnim.clothColliders, rootDelta: _eye.multiplyScalar(0.55) });
      playerRig.cloth.apply();
      playerRig.root.updateMatrixWorld(true);
    }
  }

  function updateCamera(dt) {
    const p = playerSim.state.pos;
    playerRig.getEyeWorld(_eye, playerSim.state.crouchBlend);
    const eff = cameraRig.update(dt, {
      eyeWorld: _eye,
      groundY: p.y,
      aimYaw: camYaw,
      aimPitchDeg: camPitch * 57.2958,
      position: p,
    });
    playerRig.setFirstPerson(eff === CAMERA_STATE.FIRST_PERSON);
    if (camShake > 0) {
      const s = camShake * 0.05;
      camera.position.x += Math.sin(elapsed * 71.0) * s;
      camera.position.y += Math.sin(elapsed * 53.0 + 1.3) * s;
      camera.position.z += Math.cos(elapsed * 67.0 + 0.4) * s;
    }
    return eff;
  }

  /* ---- HUD ---- */
  function updateBars() {
    for (const e of enemies) {
      if (!e.bar) continue;
      if (!e.alive) { e.bar.style.display = 'none'; continue; }
      const h = ((e.rig && e.rig.height) || 1.8) * e.scale;
      _proj.set(e.x, e.y + h + 0.26, e.z).project(camera);
      if (_proj.z < -1 || _proj.z > 1 || Math.abs(_proj.x) > 1.12 || Math.abs(_proj.y) > 1.12) {
        e.bar.style.display = 'none';
        continue;
      }
      e.bar.style.display = 'block';
      e.bar.style.left = ((_proj.x * 0.5 + 0.5) * 100).toFixed(2) + '%';
      e.bar.style.top = ((-_proj.y * 0.5 + 0.5) * 100).toFixed(2) + '%';
      if (e.barFill) e.barFill.style.width = (clamp01(e.hp / e.maxHp) * 100).toFixed(1) + '%';
    }
  }

  function updateHud(dt) {
    const hpPct = hp / maxHp;
    setText(dom['pl-hp-text'], `${Math.ceil(hp)} / ${maxHp}`);
    setWidth(dom['pl-hp-fill'], hpPct);
    setText(dom['pl-foes'], String(remainingFoes()));
    const bg = hpPct < 0.3 ? '#ff3b5c' : '#2bff8c';
    if (dom['pl-hp-fill'].__bg !== bg) { dom['pl-hp-fill'].__bg = bg; dom['pl-hp-fill'].style.background = bg; }

    const glow = hurtT > 0 ? clamp01(hurtT / 0.45) : (hpPct < 0.3 && state === 'playing' ? 0.22 + 0.1 * Math.sin(elapsed * 6) : 0);
    const go = glow.toFixed(2);
    if (dom['pl-hurt'].__o !== go) { dom['pl-hurt'].__o = go; dom['pl-hurt'].style.opacity = go; }

    if (bannerT > 0) {
      bannerT -= dt;
      if (bannerT <= 0) dom['pl-banner'].className = '';
    }

    if (!dom['pl-debug'].hidden) {
      debugT -= dt;
      if (debugT <= 0) {
        debugT = 0.3;
        const info = renderer.info.render;
        const p = playerSim.state.pos;
        setText(dom['pl-debug-stats'],
          `${fps.toFixed(0)} FPS · ${frameMs.toFixed(1)} ms\n` +
          `calls ${info.calls} · tris ${(info.triangles / 1000).toFixed(1)}k\n` +
          `cam ${CAM_LABELS[camIdx]} · aim ${(camYaw * 57.2958).toFixed(0)}° / ${(camPitch * 57.2958).toFixed(0)}°\n` +
          `pos ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}\n` +
          `alive ${aliveCount()} · queue ${waveQueue.length} · bolts ${bolts.length}\n` +
          `dpr ${renderer.getPixelRatio().toFixed(2)} · node ${node.id}`);
      }
    }
  }

  /* ---- render ---- */
  function renderScene(eff) {
    renderer.info.reset();
    casters.length = 0;
    if (playerRig) casters.push(playerRig.root);
    for (const e of enemies) if (e.alive && e.rig && e.rig.root) casters.push(e.rig.root);

    const draw = () => {
      camera.layers.set(LAYERS.WORLD);
      renderer.render(scene, camera);
      const rim = [];
      if (playerRig) rim.push(playerRig);
      for (const e of enemies) if (e.alive && e.rig) rim.push(e.rig);
      for (const r of rim) r.beginRimPass();
      camera.layers.set(LAYERS.RIM);
      renderer.render(scene, camera);
      for (const r of rim) r.endRimPass();
      camera.layers.set(LAYERS.WORLD);
    };

    if (postfx) postfx.render(scene, camera, draw, casters, { time: elapsed });
    else {
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x06080d, 1);
      renderer.clear(true, true, true);
      draw();
    }

    // 1P Hands pass: isolated viewmodel camera, depth cleared so the gauntlets sit over the frame.
    const isFP = eff === CAMERA_STATE.FIRST_PERSON;
    if (playerRig && playerRig.viewmodel) {
      playerRig.viewmodel.root.visible = isFP;
      if (isFP) {
        cameraRig.applyViewmodelPlacement(playerRig.viewmodel.root, playerAnim.getViewmodelState());
        renderer.setRenderTarget(null);
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(vmScene, vmCamera);
      }
    }
  }

  /* ---- stage reset / teardown ---- */
  function resetStage() {
    for (const e of enemies) {
      if (e.bar && e.bar.parentNode) e.bar.parentNode.removeChild(e.bar);
      disposeRig(e.rig);
    }
    enemies.length = 0;
    for (const b of bolts) scene.remove(b.mesh);
    bolts.length = 0;
    for (const fx of fxList) { fxGroup.remove(fx.mesh); fx.mesh.visible = false; if (fxPool.length < 24) fxPool.push(fx); }
    fxList.length = 0;
    nextId = 1;
    waveQueue = [];
    waveIdx = -1;
    waveState = 'idle';
    waveSpawnT = 0;
    waveClearT = 0;

    hp = maxHp;
    hurtT = 0; invulnT = 0; fireCd = 0; meleeCd = 0;
    camShake = 0;
    state = 'playing';
    clearKeys();
    crouchToggle = false;
    dom['pl-btn-crouch'].classList.remove('is-on');

    const p = playerSim.state.pos;
    p.set(0, groundHeightAt(0, 3.6), 3.6);
    playerSim.state.vel.set(0, 0, 0);
    playerSim.state.onGround = true;
    playerSim.state.tagFactor = 1;
    playerSim.resolveWorld();
    p.y = groundHeightAt(p.x, p.z);
    camYaw = Math.PI;
    camPitch = -0.14;
    cloakPrev = null;
    playerAnim.setBodyYaw(camYaw);
    playerAbility.reset();

    dom['pl-overlay'].hidden = true;
    dom['pl-banner'].className = '';
    bannerT = 0;
    startWave(0);
    updateHud(0);
  }

  function dispose() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    ac.abort();
    if (ro) ro.disconnect();
    try { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); } catch (err) { /* ignore */ }
    for (const e of enemies) disposeRig(e.rig);
    enemies.length = 0;
    for (const b of bolts) if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
    bolts.length = 0;
    for (const fx of fxList) fx.mat.dispose();
    fxList.length = 0;
    for (const fx of fxPool) fx.mat.dispose();
    fxPool.length = 0;
    if (ringGeo) ringGeo.dispose();
    if (boltGeo) boltGeo.dispose();
    if (boltMat) boltMat.dispose();
    disposeRig(playerRig);
    playerRig = null;
    if (arena) { arena.dispose(); arena = null; }
    if (postfx) { postfx.dispose(); postfx = null; }
    if (renderer) { renderer.dispose(); renderer = null; }
    const root = dom['play-root'];
    if (root && root.parentNode) root.parentNode.removeChild(root);
    document.body.classList.remove('is-play');
  }

  /* ---- boot ---- */
  try {
    const bootT0 = performance.now();
    prebakeTextures();
    prebakeMaterials();

    renderer = new THREE.WebGLRenderer({
      canvas: dom['play-canvas'], antialias: true, stencil: true,
      powerPreference: 'high-performance', preserveDrawingBuffer: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.info.autoReset = false;
    renderer.autoClear = false;
    renderer.setClearColor(0x06080d, 1);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(52, 1, 0.08, 240);
    vmScene = new THREE.Scene();
    vmCamera = new THREE.PerspectiveCamera(60, 1, 0.02, 2.0);
    vmScene.add(vmCamera);

    arena = createMidtownArena({ scene });
    PLAY_BOUNDS = {
      minX: arena.bounds.minX + 1.2, maxX: arena.bounds.maxX - 1.2,
      minZ: arena.bounds.minZ + 1.2, maxZ: arena.bounds.maxZ - 1.2,
    };
    groundHeightAt = (x, z) => arena.sampleHeight(x, z);

    postfx = createPostFX(renderer, { shadowSize: 2048 });
    postfx.setFocus(0, 0, (arena.bounds.maxX - arena.bounds.minX) / 2 + 5, (arena.bounds.maxZ - arena.bounds.minZ) / 2 + 5, 36);

    fxGroup = new THREE.Group();
    fxGroup.name = 'PlayFX';
    scene.add(fxGroup);
    ringGeo = new THREE.RingGeometry(0.78, 1, 40);
    ringGeo.rotateX(-Math.PI / 2);
    boltGeo = new THREE.SphereGeometry(0.14, 10, 8);
    boltMat = new THREE.MeshBasicMaterial({
      color: 0x2bff8c, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });

    // Player: Doctor Doom, unarmed (gauntlets only — no guns, no ammo, no holsters).
    playerRig = createDoctorDoom({ profile: '3P_worldmodel', faction: 'ALLY' });
    scene.add(playerRig.root);
    enableShadowLayer(playerRig.root);
    if (playerRig.viewmodel) {
      vmCamera.add(playerRig.viewmodel.root);
      playerRig.viewmodel.root.visible = false;
      if (playerRig.viewmodel.setSide) playerRig.viewmodel.setSide('right');
    }
    playerAnim = createAnimGraph(playerRig, { initialYaw: 0 });
    playerRig.anim = playerAnim;
    playerRig.bodyYawProvider = () => playerAnim.bodyYaw;
    playerAbility = createAbilityState();
    playerAbility.onEvent((type) => { if (type === 'cast') playerAnim.applyCastKick(0.7); });

    playerSim = createMovementSim({
      preset: 'cs2', height: playerRig.height, groundHeightAt,
      bounds: PLAY_BOUNDS, colliders: arena.solidColliders, stepHeight: 0.20, capsuleRadius: 0.30,
    });

    cameraRig = createCameraRig({
      worldCamera: camera, viewmodelCamera: vmCamera, colliders: arena.solidColliders,
      height: playerRig.height, mode: CAM_MODES[0],
    });
    cameraRig.setShoulder('right');

    node = resolveNode(opts.node);
    waves = Array.isArray(node.waves) && node.waves.length ? node.waves : FALLBACK_WAVES;
    maxHp = 100;
    hp = maxHp;

    const look = BIOME_LOOK[node.biome] || BIOME_LOOK.midtown;
    applyLighting(look.lighting);
    applyCam();
    setText(dom['pl-node'], pad2(node.id));
    setText(dom['pl-node-name'], node.name);

    resize();
    resetStage();
    applyCam();

    /* ---- input ---- */
    const canvas = dom['play-canvas'];

    function requestPointerLock() {
      if (typeof canvas.requestPointerLock !== 'function') return;
      if (document.pointerLockElement === canvas) return;
      try {
        const p = canvas.requestPointerLock();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (err) { /* pointer lock unavailable: RMB-drag look stays active */ }
    }

    window.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.code === 'F5') { e.preventDefault(); cycleCam(); return; }
      if (e.code === 'Space') e.preventDefault();
      keys[e.code] = true;
      if (e.repeat || state !== 'playing') return;
      if (e.code === 'Space') { jumpQueued = true; playerAbility.trigger('jump'); }
      else if (e.code === 'KeyF') { if (fireCd <= 0) fireBolt(); }
      else if (e.code === 'KeyG') tryMelee();
    }, { signal });

    window.addEventListener('keyup', (e) => { keys[e.code] = false; }, { signal });
    window.addEventListener('blur', () => { clearKeys(); }, { signal });

    canvas.addEventListener('mousedown', (e) => {
      if (state !== 'playing') return;
      if (e.button === 0) {
        firing = true;
        if (!pointerLocked && !rmbDrag) requestPointerLock();
      } else if (e.button === 2) {
        if (pointerLocked) tryMelee();
        else { rmbDrag = true; firing = true; requestPointerLock(); }
      }
    }, { signal });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) firing = false;
      if (e.button === 2) { rmbDrag = false; firing = false; }
    }, { signal });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    window.addEventListener('mousemove', (e) => {
      if (state !== 'playing') return;
      if (pointerLocked) {
        camYaw -= (e.movementX || 0) * 0.0024;
        camPitch = clamp(camPitch - (e.movementY || 0) * 0.002, -0.95, 0.6);
      } else if (rmbDrag) {
        camYaw -= (e.movementX || 0) * 0.0045;
        camPitch = clamp(camPitch - (e.movementY || 0) * 0.0035, -0.95, 0.6);
      }
    }, { signal });
    document.addEventListener('pointerlockchange', () => {
      pointerLocked = document.pointerLockElement === canvas;
      if (!pointerLocked) { firing = false; rmbDrag = false; }
    }, { signal });
    document.addEventListener('pointerlockerror', () => { pointerLocked = false; }, { signal });

    // HUD buttons
    dom['pl-cam'].addEventListener('click', () => cycleCam(), { signal });
    dom['pl-btn-cam2'].addEventListener('pointerdown', (e) => { e.preventDefault(); cycleCam(); }, { signal });
    dom['pl-debug-btn'].addEventListener('click', () => {
      const hidden = !dom['pl-debug'].hidden;
      dom['pl-debug'].hidden = hidden;
      dom['pl-debug-btn'].setAttribute('aria-expanded', String(!hidden));
      debugT = 0;
    }, { signal });
    dom['pl-retry'].addEventListener('click', () => resetStage(), { signal });
    dom['pl-next'].addEventListener('click', () => {
      const next = clamp(node.id + 1, 1, MAX_PLAYABLE_NODE);
      window.location.href = `./index.html?mode=play&node=${next}`;
    }, { signal });

    // Touch: joystick
    const stick = dom['pl-stick'];
    const nub = dom['pl-stick-nub'];
    let stickId = null, stickCx = 0, stickCy = 0;
    function moveStick(e) {
      const dx = e.clientX - stickCx, dy = e.clientY - stickCy;
      const r = Math.max(1, stick.clientWidth * 0.34);
      const l = Math.hypot(dx, dy);
      const k = l > r ? r / l : 1;
      touchMove.x = (dx * k) / r;
      touchMove.y = -(dy * k) / r;
      nub.style.transform = `translate(calc(-50% + ${(dx * k).toFixed(1)}px), calc(-50% + ${(dy * k).toFixed(1)}px))`;
    }
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stickId = e.pointerId;
      const r = stick.getBoundingClientRect();
      stickCx = r.left + r.width / 2; stickCy = r.top + r.height / 2;
      try { stick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      moveStick(e);
    }, { signal });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); }, { signal });
    const endStick = (e) => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      touchMove.x = 0; touchMove.y = 0;
      nub.style.transform = 'translate(-50%, -50%)';
    };
    stick.addEventListener('pointerup', endStick, { signal });
    stick.addEventListener('pointercancel', endStick, { signal });

    // Touch: look-drag on the play field
    let lookId = null, lookX = 0, lookY = 0;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || state !== 'playing') return;
      e.preventDefault();
      lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }, { signal });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId) return;
      const dx = e.clientX - lookX, dy = e.clientY - lookY;
      lookX = e.clientX; lookY = e.clientY;
      camYaw -= dx * 0.006;
      camPitch = clamp(camPitch - dy * 0.0045, -0.95, 0.6);
    }, { signal });
    const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
    canvas.addEventListener('pointerup', endLook, { signal });
    canvas.addEventListener('pointercancel', endLook, { signal });

    // Touch: action buttons
    function bindHold(el, fn) {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(true); }, { signal });
      const off = () => fn(false);
      el.addEventListener('pointerup', (e) => { e.preventDefault(); off(); }, { signal });
      el.addEventListener('pointercancel', off, { signal });
      el.addEventListener('pointerleave', off, { signal });
    }
    bindHold(dom['pl-btn-blast'], (on) => { if (state === 'playing') firing = on; });
    dom['pl-btn-strike'].addEventListener('pointerdown', (e) => { e.preventDefault(); tryMelee(); }, { signal });
    dom['pl-btn-jump'].addEventListener('pointerdown', (e) => { e.preventDefault(); if (state === 'playing') { jumpQueued = true; playerAbility.trigger('jump'); } }, { signal });
    dom['pl-btn-crouch'].addEventListener('pointerdown', (e) => {
      e.preventDefault();
      crouchToggle = !crouchToggle;
      dom['pl-btn-crouch'].classList.toggle('is-on', crouchToggle);
    }, { signal });

    // Resize
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(() => resize());
      ro.observe(dom['play-root']);
    }
    window.addEventListener('resize', resize, { signal });
    resize();

    /* ---- main loop ---- */
    function frame(now) {
      rafId = requestAnimationFrame(frame);
      try {
        tick(now);
      } catch (err) {
        if (!window.__doom3dLastError) {
          window.__doom3dLastError = String((err && err.stack) || err);
          console.error('play frame error', err);
        }
      }
    }

    // One simulation step (fixed 0.05 s max when called from the frame loop).
    function simulate(dt) {
      let eff;
      if (state === 'playing') {
        updatePlayer(dt);
        eff = updateCamera(dt);
        updatePlayerAnim(dt, eff);
        updateEnemies(dt);
        updateBolts(dt);
        updateWaves(dt);
        updateFx(dt);
      } else {
        // Result overlay: hold position, keep the scene alive (idle pose + FX decay + camera).
        playerSim.setInput({ wishDir: ZERO2, crouch: false });
        playerSim.advance(dt);
        playerAbility.update(dt);
        eff = updateCamera(dt);
        updatePlayerAnim(dt, eff);
        for (const e of enemies) animateEnemy(e, dt);
        updateFx(dt);
        camShake = Math.max(0, camShake - dt * 4.2);
        hurtT = Math.max(0, hurtT - dt);
      }
      return eff;
    }

    function tick(now) {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.0001, rawDt));
      elapsed += dt;
      frameMs = frameMs * 0.92 + Math.min(rawDt * 1000, 100) * 0.08;
      fps = 1000 / Math.max(0.1, frameMs);

      const eff = simulate(dt);
      if (arena) arena.update(dt);
      tickMaterials(elapsed);
      updateBars();
      updateHud(dt);
      renderScene(eff);
      booted = true;
    }

    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);

    /* ---- QA / debug API ---- */
    const api = {
      mode: 'play',
      lastError: null,
      bootMs: Math.round(performance.now() - bootT0),
      get state() {
        const p = playerSim.state.pos;
        return {
          node: node.id, name: node.name, state, hp, maxHp,
          wave: waveIdx + 1, waves: waves.length, queue: waveQueue.length,
          alive: aliveCount(), enemies: enemies.length, foesLeft: remainingFoes(),
          cam: CAM_LABELS[camIdx], camRig: cameraRig.effectiveMode(), arm: +cameraRig.state.armLength.toFixed(2),
          pos: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)],
          yaw: camYaw, pitch: camPitch, bolts: bolts.length, booted,
          overlay: !dom['pl-overlay'].hidden,
        };
      },
      blast: () => { fireCd = 0; return fireBolt(); },
      strike: () => { meleeCd = 0; return tryMelee(); },
      jump: () => { jumpQueued = true; playerAbility.trigger('jump'); },
      cycleCam: () => { cycleCam(); return CAM_MODES[camIdx]; },
      look: (yaw, pitch) => {
        if (yaw != null) camYaw = yaw;
        if (pitch != null) camPitch = clamp(pitch, -0.95, 0.6);
      },
      teleport: (x, z) => {
        const p = playerSim.state.pos;
        p.set(x, groundHeightAt(x, z), z);
        playerSim.state.vel.set(0, 0, 0);
        playerSim.resolveWorld();
        p.y = groundHeightAt(p.x, p.z);
        cloakPrev = null;
      },
      spawnAll: () => { while (waveQueue.length) spawnEnemy(waveQueue.shift()); },
      hitAll: (dmg = 999) => { for (const e of enemies.slice()) if (e.alive) damageEnemy(e, dmg, 0, 0); },
      win: () => finish(true),
      lose: () => { hp = 0; finish(false); },
      retry: () => resetStage(),
      god: (on = true) => { godMode = !!on; return godMode; },
      // QA helper: run the simulation forward without rendering (slow software-GL previews).
      fast: (seconds = 1) => {
        const steps = Math.min(2000, Math.max(1, Math.round(seconds / 0.05)));
        for (let i = 0; i < steps; i++) {
          elapsed += 0.05;
          simulate(0.05);
          if (state !== 'playing') break;
        }
        if (arena) arena.update(0.05);
        updateBars();
        return state;
      },
      debug: () => ({
        state, cam: CAM_LABELS[camIdx], yaw: camYaw, pitch: camPitch,
        input: { ...keys }, touch: { ...touchMove }, firing, crouchToggle, pointerLocked,
        enemies: enemies.map((e) => ({ t: e.type, x: +e.x.toFixed(2), z: +e.z.toFixed(2), hp: Math.round(e.hp), max: e.maxHp, boss: e.isBoss, alive: e.alive, sp: +e.spawnT.toFixed(2), windup: +e.windup.toFixed(2) })),
      }),
      rendererInfo: () => (renderer ? {
        calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        points: renderer.info.render.points, lines: renderer.info.render.lines,
      } : null),
      post: (key, value) => {
        if (!postfx) return null;
        if (value !== undefined) postfx.setParam(key, value);
        return { params: { ...postfx.params }, info: postfx.info };
      },
      dispose,
    };
    return api;
  } catch (err) {
    try { dispose(); } catch (err2) { /* ignore */ }
    throw err;
  }
}
