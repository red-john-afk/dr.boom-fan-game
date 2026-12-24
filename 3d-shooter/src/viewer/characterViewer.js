// 3d-shooter/src/viewer/characterViewer.js
// Prompt 0 showcase scene ("characterViewer"): turntable, F5 perspective cycle, lighting presets,
// Friend/Foe Fresnel toggle, viewmodel sliders, action buttons, movement presets, ragdoll handoff test.
// Every upcoming hero registers here through the shared character builder contract.

import * as THREE from 'three';
import { ENGINE, CAMERA_STATE, LAYERS, CAPSULE } from '../core/constants.js';
import { VIEWMODEL, SPRING_ARM, LIGHTING_PRESETS, MOVEMENT_PRESETS } from '../core/config.js';
import { prebakeTextures, getFloorTexture, clamp, clamp01 } from '../core/textures.js';
import {
  prebakeMaterials, setLightingPreset, setBucketProfile, tickMaterials,
  createEnvironmentMaterial, createVFXMaterial,
} from '../core/materials.js';
import { createMovementSim, wishDirFromInput } from '../core/movement.js';
import { createWeaponState, WEAPON_CATEGORIES } from '../core/weaponState.js';
import { createAnimGraph } from '../core/animGraph.js';
import { createCameraRig } from '../core/cameraRig.js';
import { createOcclusionTester, boxCollider, raycastSolid } from '../core/occlusion.js';
import { computeDamage } from '../core/ballistics.js';
import { createFoundationMannequin } from '../character/foundationMannequin.js';
import { createDoctorDoom } from '../character/doom.js';
import { createSpiderManTom } from '../character/spiderman_tom.js';
import { getViewmodelRig, getHitgroups } from '../character/characterBase.js';

const D2R = Math.PI / 180;
const ARENA_LIMIT = 5.4;
// Registered heroes (shared showcase viewer). ?hero=spiderman (default, Prompt 2) | ?hero=doom | ?hero=mannequin.
const HERO_REGISTRY = Object.freeze({
  spiderman: { label: 'Spider-Man / Tom Holland (Prompt 2)', prompt: 2, create: (opts) => createSpiderManTom(opts) },
  doom: { label: 'Doctor Doom (Prompt 1)', prompt: 1, create: (opts) => createDoctorDoom(opts) },
  mannequin: { label: 'Foundation Mannequin (Prompt 0)', prompt: 0, create: (opts) => createFoundationMannequin(opts) },
});
const HERO_PARAM = (new URLSearchParams(window.location.search).get('hero') || 'spiderman').toLowerCase();
const HERO_ID = HERO_REGISTRY[HERO_PARAM] ? HERO_PARAM : 'spiderman';

export function startViewer() {
  const $ = (id) => document.getElementById(id);
  const bootStart = performance.now();
  const surfaceCount = prebakeTextures();
  const envCount = prebakeMaterials();
  const prebakeMs = Math.round(performance.now() - bootStart);

  // ---------------------------------------------------------------------------
  // Renderer (THREE.WebGLRenderer, stencil buffer for Friend/Foe IDs)
  // ---------------------------------------------------------------------------
  const canvas = $('viewer-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  renderer.setClearColor(0x0e1219, 1);

  const worldScene = new THREE.Scene();
  const vmScene = new THREE.Scene();
  const worldCamera = new THREE.PerspectiveCamera(52, 1, 0.05, 90);
  const vmCamera = new THREE.PerspectiveCamera(VIEWMODEL.fovDefault, 1, VIEWMODEL.near, VIEWMODEL.far);
  vmScene.add(vmCamera);

  // ---------------------------------------------------------------------------
  // Environment: dark quiet floor + lower-saturation architectural frames + colliders
  // ---------------------------------------------------------------------------
  const floorMat = createEnvironmentMaterial({ surface: 'matteCloth', albedoTex: getFloorTexture(), tint: [0.72, 0.75, 0.82], uvScale: [2, 2], saturation: 0.62, contrast: 0.86 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), floorMat);
  floor.rotation.x = -Math.PI / 2;
  worldScene.add(floor);

  const envSolidMat = createEnvironmentMaterial({ surface: 'panelSuit', tint: [0.20, 0.22, 0.27], uvScale: [1.5, 1.5], saturation: 0.5, contrast: 0.82 });
  const envDarkMat = createEnvironmentMaterial({ surface: 'brushedSteel', tint: [0.13, 0.15, 0.18], uvScale: [1.2, 1.2], saturation: 0.45, contrast: 0.8 });
  const envGlassMat = createEnvironmentMaterial({ surface: 'brushedSteel', tint: [0.30, 0.50, 0.62], uvScale: [1, 1], saturation: 0.6, contrast: 0.85, opacity: 0.26 });
  envGlassMat.depthWrite = false;

  function addProp(geometry, material, position, rotation) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(position[0], position[1], position[2]);
    if (rotation) m.rotation.set(rotation[0], rotation[1], rotation[2]);
    worldScene.add(m);
    return m;
  }
  // Solid pillar (spring-arm + occlusion test)
  addProp(new THREE.BoxGeometry(1.0, 2.7, 1.0), envSolidMat, [2.7, 1.35, -1.3]);
  addProp(new THREE.BoxGeometry(1.12, 0.12, 1.12), envDarkMat, [2.7, 0.06, -1.3]);
  // Solid low wall
  addProp(new THREE.BoxGeometry(2.4, 1.15, 0.36), envSolidMat, [-3.0, 0.575, 0.4]);
  addProp(new THREE.BoxGeometry(2.5, 0.08, 0.44), envDarkMat, [-3.0, 1.19, 0.4]);
  // Pass-through glass pane (ignored by spring arm and occlusion)
  addProp(new THREE.BoxGeometry(2.2, 2.5, 0.05), envGlassMat, [0.0, 1.25, -4.4]);
  addProp(new THREE.BoxGeometry(2.3, 0.07, 0.10), envDarkMat, [0.0, 2.53, -4.4]);
  // Far value-frame backdrop wall (quiet, low contrast)
  addProp(new THREE.BoxGeometry(16, 3.6, 0.3), envDarkMat, [0, 1.8, -8.4]);

  const solidColliders = [
    boxCollider(2.7, 1.35, -1.3, 1.0, 2.7, 1.0, 'pillar', false),
    boxCollider(-3.0, 0.575, 0.4, 2.4, 1.15, 0.36, 'lowWall', false),
  ];
  const allColliders = [
    ...solidColliders,
    boxCollider(0.0, 1.25, -4.4, 2.2, 2.5, 0.05, 'glass', true),
  ];

  // Toggleable ramp / plateau (tests slope height clamping + two-bone foot IK on uneven ground)
  const rampGroup = new THREE.Group();
  rampGroup.name = 'RampGroup';
  rampGroup.visible = false;
  const rampMat = createEnvironmentMaterial({ surface: 'panelSuit', tint: [0.19, 0.21, 0.26], uvScale: [2, 2], saturation: 0.55, contrast: 0.85 });
  const rampSlope = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.10, 1.6), rampMat);
  rampSlope.position.set(3.0, 0.185, 1.4);
  rampSlope.rotation.z = Math.atan2(0.45, 2.0);
  rampGroup.add(rampSlope);
  const plateau = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.45, 1.6), rampMat);
  plateau.position.set(4.6, 0.225, 1.4);
  rampGroup.add(plateau);
  worldScene.add(rampGroup);

  // ---------------------------------------------------------------------------
  // Character (registered hero through the shared build contract)
  // ---------------------------------------------------------------------------
  const rig = HERO_REGISTRY[HERO_ID].create({ profile: 'menu_showcase', faction: 'ENEMY' });
  worldScene.add(rig.root);
  vmCamera.add(rig.viewmodel.root);
  rig.viewmodel.setSide('right');

  const anim = createAnimGraph(rig, { initialYaw: 0 });
  rig.anim = anim;
  rig.bodyYawProvider = () => anim.bodyYaw;

  // ---------------------------------------------------------------------------
  // Showcase state
  // ---------------------------------------------------------------------------
  const V = {
    turntable: true,
    turntableSpeed: 0.62,
    spin: 0,
    lighting: 'studio',
    profile: 'menu_showcase',
    friendFoe: 'enemy', // 'enemy' | 'ally' | 'off'
    boost: false,
    sockets: false,
    ramp: false,
    playerEffects: true,
    aimRay: false,
    aim: { yaw: 0, pitch: 0 },
    keys: Object.create(null),
    triggerHeld: false,
    dragging: false,
    lastPointer: { x: 0, y: 0 },
    prevMoving: false,
    prevCrouch: false,
    lastShot: null,
    tracerT: 0,
    occluded: false,
    fps: 60,
    frameMs: 16.7,
    lastHudUpdate: 0,
    ragdollAuto: false,
    eyeSquint: 0,
  };

  const presetRef = { current: 'cs2' };
  let weapon = null;

  function groundHeightAt(x, z) {
    if (!V.ramp) return 0;
    if (z > 0.6 && z < 2.2) {
      if (x >= 2.0 && x < 4.0) return (x - 2.0) * 0.225;
      if (x >= 4.0 && x <= 5.4) return 0.45;
    }
    return 0;
  }

  // ---------------------------------------------------------------------------
  // Simulation, weapon state, camera rig, occlusion
  // ---------------------------------------------------------------------------
  const tracerGeo = new THREE.BufferGeometry();
  tracerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const tracerMat = new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, depthTest: false });
  const tracer = new THREE.Line(tracerGeo, tracerMat);
  tracer.frustumCulled = false;
  tracer.visible = false;
  worldScene.add(tracer);

  function handleShot(payload, meta) {
    const org = new THREE.Vector3(payload.origin[0], payload.origin[1], payload.origin[2]);
    const dir = new THREE.Vector3(payload.dir[0], payload.dir[1], payload.dir[2]).normalize();
    anim.applyFireKick(payload.kick ?? 1);
    const dist = 30;
    const dmgChest = computeDamage({ baseDamage: payload.baseDamage, rangeModifier: 0.98, distance: dist, hitgroup: 'CHEST_ARMS', armorPen: 1.0, wallPen: 1.0 });
    const dmgHead = computeDamage({ baseDamage: payload.baseDamage, rangeModifier: 0.98, distance: dist, hitgroup: 'HEAD', armorPen: 1.0, wallPen: 1.0 });
    V.lastShot = {
      tick: meta.tick, frac: meta.frac, fromBoom: !!payload.fromBoom,
      origin: org.toArray().map((n) => +n.toFixed(3)), dir: dir.toArray().map((n) => +n.toFixed(3)),
      base: payload.baseDamage, dist, dmgChest, dmgHead,
    };
    // tracer from the eye-origin aim ray
    const pos = tracerGeo.attributes.position.array;
    const end = org.clone().addScaledVector(dir, 7);
    pos[0] = org.x; pos[1] = org.y; pos[2] = org.z;
    pos[3] = end.x; pos[4] = end.y; pos[5] = end.z;
    tracerGeo.attributes.position.needsUpdate = true;
    tracer.visible = true;
    V.tracerT = 0.07;
  }

  const sim = createMovementSim({
    preset: presetRef.current,
    height: rig.height,
    groundHeightAt,
    onShot: handleShot,
  });

  function applyCameraRegistryHooks() { /* reserved for future hero-specific camera hooks */ }

  weapon = createWeaponState({ presetRef, category: 'rifle' });
  rig.weapon3P.category = weapon.category;
  // WeaponState must be created after sim; hook the sim's weapon category
  sim.setWeaponCategory(weapon.category);

  const cameraRig = createCameraRig({
    worldCamera,
    viewmodelCamera: vmCamera,
    colliders: solidColliders,
    height: rig.height,
    mode: CAMERA_STATE.THIRD_PERSON_FRONT,
  });

  const occlusionTester = createOcclusionTester({ colliders: solidColliders });

  // ---------------------------------------------------------------------------
  // Movement helpers
  // ---------------------------------------------------------------------------
  function resolveArena(pos) {
    pos.x = clamp(pos.x, -ARENA_LIMIT, ARENA_LIMIT);
    pos.z = clamp(pos.z, -ARENA_LIMIT, ARENA_LIMIT);
    const r = 0.30;
    for (const c of solidColliders) {
      const b = c.box;
      if (pos.y > b.max.y - 0.02) continue;
      if (pos.x > b.min.x - r && pos.x < b.max.x + r && pos.z > b.min.z - r && pos.z < b.max.z + r) {
        const dl = Math.abs(pos.x - (b.min.x - r)), dr = Math.abs((b.max.x + r) - pos.x);
        const dn = Math.abs(pos.z - (b.min.z - r)), df = Math.abs((b.max.z + r) - pos.z);
        const m = Math.min(dl, dr, dn, df);
        if (m === dl) pos.x = b.min.x - r;
        else if (m === dr) pos.x = b.max.x + r;
        else if (m === dn) pos.z = b.min.z - r;
        else pos.z = b.max.z + r;
      }
    }
  }

  function setPreset(key) {
    if (!MOVEMENT_PRESETS[key]) return;
    presetRef.current = key;
    sim.setPreset(key);
  }

  // ---------------------------------------------------------------------------
  // UI bindings
  // ---------------------------------------------------------------------------
  function setCameraMode(mode) {
    cameraRig.setMode(mode);
    if (mode === CAMERA_STATE.FREE_CAM) V.triggerHeld = false;
    syncUI();
  }
  function cycleCamera() { cameraRig.cycleF5(); syncUI(); }

  function applyLighting(name) {
    V.lighting = name;
    const env = setLightingPreset(name);
    const p = env.preset;
    renderer.setClearColor(new THREE.Color(p.background), 1);
    syncUI();
  }
  function applyProfile(name) {
    V.profile = name;
    setBucketProfile('character', name, (m) => m.userData.profile !== '1P_viewmodel');
    setBucketProfile('weapon', name, (m) => m.userData.profile !== '1P_viewmodel');
    syncUI();
  }
  function applyFaction(mode) {
    V.friendFoe = mode;
    rig.setFaction(mode === 'ally' ? 'ALLY' : mode === 'off' ? 'OFF' : 'ENEMY');
    syncUI();
  }
  function applyBoost(on) {
    V.boost = !!on;
    rig.setBoostContrast(V.boost);
    syncUI();
  }
  function applySockets(on) {
    V.sockets = !!on;
    rig.setShowSockets(V.sockets);
    syncUI();
  }
  function setRamp(on) {
    V.ramp = !!on;
    rampGroup.visible = V.ramp;
    syncUI();
  }
  function setWeaponCategory(cat) {
    if (!WEAPON_CATEGORIES[cat]) return;
    weapon.setCategory(cat);
    sim.setWeaponCategory(cat);
    rig.weapon3P.category = cat;
    // VM weapon prop visibility (heroes with 1P gauntlets keep the gauntlets visible when unarmed)
    rig.viewmodel.setWeaponVisible?.(cat !== 'none');
    syncUI();
  }
  function requestSwapHand() {
    const ok = weapon.requestSwapHand();
    if (ok) {
      rig.viewmodel.setSide(weapon.side);
      rig.weapon3P.side = weapon.side;
      cameraRig.setVmHand(weapon.side);
    }
    syncUI();
    return ok;
  }
  function toggleRagdoll() {
    if (!anim.ragdolled) {
      const ray = cameraRig.computeAimRay();
      const imp = ray.dir.clone().setY(0.35);
      anim.triggerRagdoll({
        impulse: imp.multiplyScalar(4.2),
        point: rig.bones.Spine1.getWorldPosition(new THREE.Vector3()),
        seed: sim.state.tick,
        groundY: sim.state.pos.y,
      });
      V.triggerHeld = false;
      V.ragdollAuto = true;
      HUD.ragdollTime = 0;
    } else {
      anim.restoreFromRagdoll();
      V.ragdollAuto = false;
    }
    syncUI();
  }

  const HUD = { ragdollTime: 0, message: '' };
  function flashMessage(msg) { HUD.message = msg; HUD.messageT = 1.6; }

  const keyHandlers = {
    f5(e) { e.preventDefault(); cycleCamera(); },
    Digit1() { setCameraMode(CAMERA_STATE.FIRST_PERSON); },
    Digit2() { setCameraMode(CAMERA_STATE.THIRD_PERSON_BACK); },
    Digit3() { setCameraMode(CAMERA_STATE.THIRD_PERSON_FRONT); },
    Digit4() { setCameraMode(CAMERA_STATE.FREE_CAM); },
    Space(e) { if (!e.repeat && !anim.ragdolled) sim.queueJump({ frac: sim.subtickFrac() }); },
    KeyB() { if (!anim.ragdolled) requestSwapHand(); },
    KeyR() { if (!anim.ragdolled) { weapon.startReload(); syncUI(); } },
    KeyG() { if (!anim.ragdolled) { weapon.startMelee(); syncUI(); } },
    KeyT() { if (!anim.ragdolled) { weapon.startInspect(); syncUI(); } },
    KeyH() { if (!anim.ragdolled) { weapon.startThrow(); syncUI(); } },
    KeyX() { toggleRagdoll(); },
  };

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const isForm = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
    if (e.code === 'F5') { e.preventDefault(); cycleCamera(); return; }
    if (isForm) return;
    if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyC') { V.keys.crouch = true; e.preventDefault?.(); return; }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) { V.keys[e.code] = true; return; }
    if (e.code === 'Space') e.preventDefault();
    const h = keyHandlers[e.code];
    if (h) { h(e); return; }
    if (e.code === 'KeyV') { applySockets(!V.sockets); }
    if (e.code === 'KeyP') { toggleTurntable(); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyC') V.keys.crouch = false;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) V.keys[e.code] = false;
    if (e.code === 'KeyH') { weapon.releaseThrow(); }
  });
  window.addEventListener('blur', () => { V.keys = Object.create(null); V.triggerHeld = false; V.dragging = false; });

  function toggleTurntable() { V.turntable = !V.turntable; syncUI(); }

  // Live eyeSquint blendshape / morph slider (0.0 wide open -> 1.0 narrow squint); no-op for heroes without the hook.
  function setEyeSquint(v) {
    V.eyeSquint = clamp01(v);
    rig.eyeSquintBase = V.eyeSquint;
    if (rig.setEyeSquint) rig.setEyeSquint(V.eyeSquint);
    syncUI();
  }

  // Pointer: left = fire, right drag (or left drag in FREE_CAM) = aim / orbit, wheel = free-cam zoom
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus?.();
    V.lastPointer.x = e.clientX; V.lastPointer.y = e.clientY;
    const eff = cameraRig.effectiveMode();
    if (e.button === 2 || (e.button === 0 && eff === CAMERA_STATE.FREE_CAM)) {
      V.dragging = true; canvas.setPointerCapture?.(e.pointerId);
    } else if (e.button === 0) {
      V.triggerHeld = true; canvas.setPointerCapture?.(e.pointerId);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!V.dragging) return;
    const dx = e.clientX - V.lastPointer.x, dy = e.clientY - V.lastPointer.y;
    V.lastPointer.x = e.clientX; V.lastPointer.y = e.clientY;
    if (cameraRig.effectiveMode() === CAMERA_STATE.FREE_CAM) {
      const o = cameraRig.state.orbit;
      o.yaw -= dx * 0.006;
      o.pitch = clamp(o.pitch + dy * 0.004, -0.12, 1.15);
    } else {
      V.aim.yaw -= dx * 0.0032;
      V.aim.pitch = clamp(V.aim.pitch - dy * 0.22, -89, 89);
    }
  });
  const endPointer = (e) => {
    if (e.button === 0) V.triggerHeld = false;
    V.dragging = false;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', (e) => {
    if (cameraRig.effectiveMode() !== CAMERA_STATE.FREE_CAM) return;
    e.preventDefault();
    const o = cameraRig.state.orbit;
    o.dist = clamp(o.dist + e.deltaY * 0.003, 1.6, 9);
  }, { passive: false });

  function bindUI() {
    const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
    const click = (id, fn) => on(id, 'click', (e) => { fn(e); e.currentTarget.blur?.(); });

    click('btn-cam-cycle', cycleCamera);
    click('btn-shoulder-left', () => { cameraRig.setShoulder('left'); syncUI(); });
    click('btn-shoulder-center', () => { cameraRig.setShoulder('center'); syncUI(); });
    click('btn-shoulder-right', () => { cameraRig.setShoulder('right'); syncUI(); });
    on('chk-turntable', 'change', (e) => { V.turntable = e.target.checked; syncUI(); });
    click('btn-turntable', toggleTurntable);

    const heroSel = $('sel-hero');
    if (heroSel) {
      heroSel.value = HERO_ID;
      on('sel-hero', 'change', (e) => {
        const u = new URL(window.location.href);
        u.searchParams.set('hero', e.target.value);
        window.location.href = u.toString();
      });
    }
    on('sel-lighting', 'change', (e) => applyLighting(e.target.value));
    on('sel-profile', 'change', (e) => applyProfile(e.target.value));
    on('sel-faction', 'change', (e) => applyFaction(e.target.value));
    on('chk-boost', 'change', (e) => applyBoost(e.target.checked));
    on('chk-sockets', 'change', (e) => applySockets(e.target.checked));
    on('rng-squint', 'input', (e) => setEyeSquint(parseFloat(e.target.value)));

    on('rng-vmfov', 'input', (e) => { cameraRig.setVmFov(parseFloat(e.target.value)); syncUI(); });
    on('rng-vmx', 'input', (e) => { cameraRig.setVmOffset('x', parseFloat(e.target.value)); syncUI(); });
    on('rng-vmy', 'input', (e) => { cameraRig.setVmOffset('y', parseFloat(e.target.value)); syncUI(); });
    on('rng-vmz', 'input', (e) => { cameraRig.setVmOffset('z', parseFloat(e.target.value)); syncUI(); });
    click('btn-vm-reset', () => {
      cameraRig.setVmFov(VIEWMODEL.fovDefault);
      cameraRig.setVmOffset('x', VIEWMODEL.offsets.x.def);
      cameraRig.setVmOffset('y', VIEWMODEL.offsets.y.def);
      cameraRig.setVmOffset('z', VIEWMODEL.offsets.z.def);
      syncUI();
    });
    click('btn-swap', requestSwapHand);

    on('sel-weapon', 'change', (e) => setWeaponCategory(e.target.value));
    click('btn-deploy', () => { if (!anim.ragdolled) weapon.triggerDeploy(); syncUI(); });
    click('btn-reload', () => { if (!anim.ragdolled) weapon.startReload(); syncUI(); });
    click('btn-melee', () => { if (!anim.ragdolled) weapon.startMelee(); syncUI(); });
    click('btn-inspect', () => { if (!anim.ragdolled) weapon.startInspect(); syncUI(); });
    click('btn-ragdoll', toggleRagdoll);
    const fireBtn = $('btn-fire');
    if (fireBtn) {
      on('btn-fire', 'pointerdown', (e) => { e.preventDefault(); V.triggerHeld = true; });
      on('btn-fire', 'pointerup', () => { V.triggerHeld = false; });
      on('btn-fire', 'pointerleave', () => { V.triggerHeld = false; });
      on('btn-fire', 'pointercancel', () => { V.triggerHeld = false; });
    }
    const throwBtn = $('btn-throw');
    if (throwBtn) {
      on('btn-throw', 'pointerdown', (e) => { e.preventDefault(); if (!anim.ragdolled) weapon.startThrow(); });
      on('btn-throw', 'pointerup', () => { weapon.releaseThrow(); });
      on('btn-throw', 'pointerleave', () => { weapon.releaseThrow(); });
    }

    on('sel-preset', 'change', (e) => { setPreset(e.target.value); syncUI(); });
    on('chk-ramp', 'change', (e) => setRamp(e.target.checked));
    click('btn-tag-direct', () => { sim.applyTag({ kind: 'direct', strength: 1 }); syncUI(); });
    click('btn-tag-wallbang', () => { sim.applyTag({ kind: 'wallbang', strength: 1 }); syncUI(); });
    on('chk-effects', 'change', (e) => { V.playerEffects = e.target.checked; cameraRig.setPlayerEffects(V.playerEffects); syncUI(); });
    click('btn-flash', () => { cameraRig.triggerFlash(0.85); syncUI(); });
    on('chk-aimray', 'change', (e) => { V.aimRay = e.target.checked; syncUI(); });
  }

  // ---------------------------------------------------------------------------
  // HUD / DOM sync
  // ---------------------------------------------------------------------------
  const ui = {};
  function cacheUI() {
    const ids = [
      'chip-mode', 'chip-faction', 'chip-profile', 'chip-fps', 'chip-gpu',
      'cam-state-text', 'dbg-arm', 'dbg-forced', 'dbg-occluded', 'dbg-vm-pass', 'dbg-rm',
      'val-vmfov', 'val-vmx', 'val-vmy', 'val-vmz', 'vm-hand-text', 'vm-lock-text',
      'hud-weapon', 'hud-ammo', 'hud-action', 'hud-hand', 'hud-shot', 'hud-dmg', 'hud-msg',
      'stat-speed', 'stat-tag', 'stat-recoil', 'stat-subticks', 'stat-recoilval', 'stat-pos', 'stat-ground',
      'btn-cam-cycle', 'btn-turntable', 'chk-turntable', 'sel-lighting', 'sel-profile', 'sel-faction', 'chk-boost', 'chk-sockets',
      'rng-vmfov', 'rng-vmx', 'rng-vmy', 'rng-vmz', 'sel-weapon', 'sel-preset', 'chk-ramp', 'chk-effects', 'chk-aimray',
      'rng-squint', 'val-squint', 'sec-squint',
      'ammo-fill', 'reticle', 'fx-dirt', 'fx-flash', 'error-banner',
      'panel', 'panel-toggle', 'left-controls', 'left-toggle', 'brand-title',
    ];
    void HERO_REGISTRY;
    for (const id of ids) ui[id] = $(id);
  }

  function syncUI() {
    const st = cameraRig.state;
    const eff = cameraRig.effectiveMode();
    const vm = st.vm;
    const setText = (k, t) => { if (ui[k]) ui[k].textContent = t; };
    const setVal = (k, v) => { if (ui[k] && ui[k].value !== String(v)) ui[k].value = String(v); };
    const setChk = (k, v) => { if (ui[k]) ui[k].checked = !!v; };

    if (ui['brand-title']) ui['brand-title'].textContent = `${rig.name.toUpperCase()} · PROMPT ${HERO_REGISTRY[HERO_ID].prompt}`;
    setText('chip-mode', eff);
    setText('chip-faction', V.friendFoe === 'enemy' ? 'FRIEND/FOE: ENEMY' : V.friendFoe === 'ally' ? 'FRIEND/FOE: ALLY' : 'FRIEND/FOE: OFF');
    setText('chip-profile', `PROFILE ${V.profile}`);
    setText('cam-state-text', eff + (st.forcedFirstPerson ? ' (forced 1P: inside wall)' : ''));
    setText('dbg-arm', `Spring arm ${st.armCurrent.toFixed(2)} / ${st.armLength.toFixed(2)} m`);
    setText('dbg-forced', st.forcedFirstPerson ? 'FORCED 1P' : '—');
    setText('dbg-occluded', V.occluded ? 'OCCLUDED' : 'visible');
    setText('dbg-vm-pass', `depth [${VIEWMODEL.depthRange[0].toFixed(1)}, ${VIEWMODEL.depthRange[1].toFixed(1)}]`);
    setText('dbg-rm', `eye pivot ${(CAPSULE.eyeRatio * 100).toFixed(1)}% (${CAPSULE.eyeHeight.toFixed(2)} m) · rim ${V.friendFoe}`);
    setText('val-vmfov', `${vm.fov.toFixed(0)}°`);
    setText('val-vmx', vm.x.toFixed(2));
    setText('val-vmy', vm.y.toFixed(2));
    setText('val-vmz', vm.z.toFixed(2));
    setText('vm-hand-text', `hand: ${vm.hand.toUpperCase()}`);
    setText('vm-lock-text', weapon.state.swap.lock > 0 ? `re-equip lock ${(weapon.state.swap.lock * 1000).toFixed(0)} ms` : 'swap ready');
    setVal('rng-vmfov', vm.fov.toFixed(0));
    setVal('rng-vmx', vm.x.toFixed(2));
    setVal('rng-vmy', vm.y.toFixed(2));
    setVal('rng-vmz', vm.z.toFixed(2));
    if (ui['btn-turntable']) ui['btn-turntable'].classList.toggle('is-on', V.turntable);
    setChk('chk-turntable', V.turntable);
    setVal('sel-lighting', V.lighting);
    setVal('sel-profile', V.profile);
    setVal('sel-faction', V.friendFoe);
    setChk('chk-boost', V.boost);
    setChk('chk-sockets', V.sockets);
    setVal('sel-weapon', weapon.category);
    setVal('sel-preset', presetRef.current);
    setChk('chk-ramp', V.ramp);
    setChk('chk-effects', V.playerEffects);
    setChk('chk-aimray', V.aimRay);
    setVal('rng-squint', V.eyeSquint.toFixed(2));
    setText('val-squint', V.eyeSquint.toFixed(2));
    if (ui['sec-squint']) ui['sec-squint'].style.display = rig.setEyeSquint ? '' : 'none';
  }

  function actionLabel() {
    const w = weapon.state;
    if (w.deploy.active) return `DEPLOY draw-lock ${(weapon.deployProgress() * 100).toFixed(0)}%`;
    if (w.reload.active) return `RELOAD ${weapon.reloadPhase()} · fill ${(weapon.ammoFill() * 100).toFixed(0)}%`;
    if (w.melee.active) return `MELEE ${w.melee.index + 1}/${weapon.def.melee.length} (${w.melee.kind})`;
    if (w.inspect.active) return `INSPECT ${(weapon.inspectProgress() * 100).toFixed(0)}%`;
    if (w.throw.charging) return `THROW CHARGE ${(w.throw.charge * 100).toFixed(0)}%`;
    if (weapon.throwRelease() >= 0) return 'THROW RELEASE';
    if (anim.ragdolled) return 'RAGDOLL (AnimGraph disabled)';
    return weapon.category === 'none' ? 'READY (unarmed)' : 'READY';
  }

  function updateHUD() {
    const setText = (k, t) => { if (ui[k]) ui[k].textContent = t; };
    const totalPitch = clamp(V.aim.pitch + weapon.state.recoil.pitch, -89, 89);
    const speed = Math.hypot(sim.state.vel.x, sim.state.vel.z);
    setText('hud-weapon', weapon.def.label);
    setText('hud-ammo', weapon.def.magSize > 0 ? `${weapon.state.ammoInMag} / ${weapon.state.reserve}` : '—');
    setText('hud-action', actionLabel());
    setText('hud-hand', `hand ${weapon.side.toUpperCase()}${weapon.state.swap.lock > 0 ? ` (lock ${(weapon.state.swap.lock * 1000).toFixed(0)} ms)` : ''}`);
    if (ui['ammo-fill']) ui['ammo-fill'].style.width = `${(weapon.ammoFill() * 100).toFixed(1)}%`;
    const ls = V.lastShot;
    setText('hud-shot', ls ? `tick ${ls.tick} frac ${ls.frac.toFixed(3)} · origin (${ls.origin.join(', ')}) ${ls.fromBoom ? '[eye pivot → boom crosshair]' : '[eye pivot]'}` : 'no shots yet');
    setText('hud-dmg', ls ? `dmg@30m: chest ${ls.dmgChest} · head ${ls.dmgHead} (base ${ls.base})` : 'dmg@30m: —');
    setText('stat-speed', `${speed.toFixed(2)} m/s (max ${sim.getMaxSpeed().toFixed(2)})`);
    setText('stat-tag', `${sim.state.tagFactor.toFixed(3)} (${sim.state.tag.active ? sim.state.tag.kind : 'none'})`);
    setText('stat-recoil', `${sim.recoilResetMs} ms`);
    setText('stat-subticks', `moves ${sim.state.stats.subtickMoves} · ticks w/ sub ${sim.state.stats.ticksWithSubMoves}/${sim.state.stats.ticks} · shots ${sim.state.stats.subtickShots}`);
    setText('stat-recoilval', `recoil ${weapon.state.recoil.pitch.toFixed(2)}° / hold ${(weapon.state.recoil.hold * 1000).toFixed(0)} ms · aim pitch ${totalPitch.toFixed(1)}°`);
    setText('stat-pos', `pos ${sim.state.pos.x.toFixed(2)}, ${sim.state.pos.y.toFixed(2)}, ${sim.state.pos.z.toFixed(2)}`);
    setText('stat-ground', `ground ${groundHeightAt(sim.state.pos.x, sim.state.pos.z).toFixed(2)} m · ${sim.state.onGround ? 'grounded' : 'air'} · crouch ${(sim.state.crouchBlend * 100).toFixed(0)}%`);
    setText('chip-fps', `${V.fps.toFixed(0)} FPS · ${V.frameMs.toFixed(1)} ms`);
    if (ui['chip-gpu']) ui['chip-gpu'].textContent = `calls ${renderer.info.render.calls} · tris ${(renderer.info.render.triangles / 1000).toFixed(1)}k`;
    if (HUD.message && HUD.messageT > 0) {
      setText('hud-msg', HUD.message);
    } else {
      setText('hud-msg', anim.ragdolled ? `ragdoll seed tick+1 = ${anim.state.ragdollSeed} · press X to restore` : '');
    }
    const eff = cameraRig.effectiveMode();
    const isFP = eff === CAMERA_STATE.FIRST_PERSON;
    // player_effects gates intrusive HUD dirt / fire overlays; in free cam hide reticle
    if (ui['fx-dirt']) ui['fx-dirt'].style.opacity = (isFP && V.playerEffects && cameraRig.state.effects.dirt) ? '1' : '0';
    if (ui.reticle) ui.reticle.style.opacity = (eff === CAMERA_STATE.FREE_CAM || anim.ragdolled) ? '0' : '1';
    // flashbang / blind stays bound to the eye pivot (screen centre in 1P, projected eye pivot in 3P)
    if (ui['fx-flash']) {
      const f = cameraRig.state.effects;
      if (f.flashActive) {
        if (isFP) {
          ui['fx-flash'].style.opacity = String(f.flashIntensity);
          ui['fx-flash'].style.left = '50%'; ui['fx-flash'].style.top = '50%';
          ui['fx-flash'].style.width = '140vmax'; ui['fx-flash'].style.height = '140vmax';
        } else {
          ui['fx-flash'].style.opacity = String(f.flashIntensity);
          ui['fx-flash'].style.left = `${(f.eyeProjected.x * 100).toFixed(1)}%`;
          ui['fx-flash'].style.top = `${(f.eyeProjected.y * 100).toFixed(1)}%`;
          ui['fx-flash'].style.width = '180px'; ui['fx-flash'].style.height = '180px';
        }
      } else {
        ui['fx-flash'].style.opacity = '0';
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Resize
  // ---------------------------------------------------------------------------
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    cameraRig.setAspect(w / h);
  }
  window.addEventListener('resize', resize);

  // ---------------------------------------------------------------------------
  // Render pipeline: main pass → Friend/Foe Fresnel rim pass (stencil-gated) → isolated 1P VM pass
  // ---------------------------------------------------------------------------
  const _eye = new THREE.Vector3();
  const _ptA = new THREE.Vector3();
  const _ptB = new THREE.Vector3();

  function renderFrame(eff) {
    renderer.info.reset();
    const isFP = eff === CAMERA_STATE.FIRST_PERSON;
    rig.viewmodel.root.visible = isFP;

    // Main opaque pass (writes stencil IDs 1 = Enemy / 2 = Ally)
    worldCamera.layers.set(LAYERS.WORLD);
    renderer.autoClear = true;
    renderer.clear(true, true, true);
    renderer.render(worldScene, worldCamera);

    // Friend-or-Foe Fresnel rim pass: additive, depth-tested, stencil-tested
    if (V.friendFoe !== 'off') {
      rig.beginRimPass();
      worldCamera.layers.set(LAYERS.RIM);
      renderer.autoClear = false;
      renderer.render(worldScene, worldCamera);
      rig.endRimPass();
      worldCamera.layers.set(LAYERS.WORLD);
    }

    // Isolated 1P viewmodel pass (cleared depth, depth range compressed to [0.0, 0.1])
    if (isFP) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(vmScene, vmCamera);
    }
    renderer.autoClear = false;
  }

  // ---------------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------------
  let lastTime = performance.now();
  let firstFrameDone = false;

  function frame(now) {
    requestAnimationFrame(frame);
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
    V.frameMs = V.frameMs * 0.92 + Math.min(rawDt * 1000, 100) * 0.08;
    V.fps = 1000 / Math.max(0.1, V.frameMs);
    const time = now / 1000;

    const effBefore = cameraRig.effectiveMode();
    const ragdolled = anim.ragdolled;
    if (ragdolled && V.ragdollAuto) {
      HUD.ragdollTime += dt;
      if (HUD.ragdollTime > 3.2) { anim.restoreFromRagdoll(); V.ragdollAuto = false; syncUI(); }
    }

    // 1. Input → fixed-tick simulation (subtick fractional timestamps)
    const effNow = cameraRig.effectiveMode();
    const moveYaw = effNow === CAMERA_STATE.FREE_CAM ? cameraRig.state.orbit.yaw + Math.PI : V.aim.yaw;
    const fwdAxis = (V.keys.KeyW ? 1 : 0) - (V.keys.KeyS ? 1 : 0);
    const rightAxis = (V.keys.KeyD ? 1 : 0) - (V.keys.KeyA ? 1 : 0);
    const crouchHeld = !!V.keys.crouch;
    const wish = ragdolled ? { x: 0, z: 0 } : wishDirFromInput(fwdAxis, rightAxis, moveYaw);
    sim.setInput({ wishDir: wish, crouch: crouchHeld });
    const moving = wish.x !== 0 || wish.z !== 0;
    if (!ragdolled && (moving || crouchHeld || V.prevMoving || V.prevCrouch)) {
      sim.queueMove({ frac: sim.subtickFrac(), wishDir: wish, crouch: crouchHeld });
    }
    V.prevMoving = moving; V.prevCrouch = crouchHeld;
    sim.advance(dt);
    if (!ragdolled) resolveArena(sim.state.pos);

    // 2. Weapon state update
    weapon.update(dt);

    // 3. AnimGraph 2 layered evaluation (reads velocity etc. from the fixed-tick sim)
    const totalPitch = clamp(V.aim.pitch + weapon.state.recoil.pitch, -89, 89);
    const totalYaw = V.aim.yaw - weapon.state.recoil.yaw * D2R * 0.6;
    if (V.turntable && effNow !== CAMERA_STATE.FIRST_PERSON && !ragdolled) {
      V.spin += dt * V.turntableSpeed;
    } else if (!V.turntable || effNow === CAMERA_STATE.FIRST_PERSON) {
      const m = ((V.spin % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      V.spin = m > Math.PI ? m - Math.PI * 2 : m;
      V.spin += (0 - V.spin) * Math.min(1, dt * 6);
    }
    anim.update(dt, {
      position: sim.state.pos,
      vel: sim.state.vel,
      aimYaw: totalYaw,
      aimPitch: totalPitch,
      onGround: sim.state.onGround,
      crouchBlend: sim.state.crouchBlend,
      runMaxSpeed: (sim.preset.runSpeeds[weapon.category] ?? sim.preset.runSpeeds.rifle),
      spinOffset: ragdolled ? 0 : V.spin,
      weaponState: weapon,
      isFirstPerson: effNow === CAMERA_STATE.FIRST_PERSON,
      groundHeightAt,
    });

    // 4. Camera rig (F5 state machine, spring arm, parallax convergence, viewmodel projection)
    rig.getEyeWorld(_eye, sim.state.crouchBlend);
    const eff = cameraRig.update(dt, {
      eyeWorld: _eye,
      groundY: sim.state.pos.y,
      aimYaw: totalYaw,
      aimPitchDeg: totalPitch,
      position: sim.state.pos,
    });
    rig.setFirstPerson(eff === CAMERA_STATE.FIRST_PERSON);
    rig.setCrouch(sim.state.crouchBlend);
    rig.setGroundY(sim.state.pos.y);
    rig.weapon3P.category = weapon.category;

    // 5. Cloth / hair solver (deterministic, leg-capsule + floor collision)
    if (rig.cloth) {
      const rd = rig.cloth._prevRoot || (rig.cloth._prevRoot = sim.state.pos.clone());
      const rootDelta = new THREE.Vector3().subVectors(sim.state.pos, rd);
      rd.copy(sim.state.pos);
      rig.cloth.step(dt, {
        groundY: sim.state.pos.y,
        colliders: anim.clothColliders,
        rootDelta: rootDelta.multiplyScalar(0.55),
      });
      rig.cloth.apply();
      rig.root.updateMatrixWorld(true);
    }

    // 6. Occlusion hook (camera → eye/torso bounding volumes; pass-through colliders ignored)
    if (!ragdolled) {
      rig.bones.Spine1.getWorldPosition(_ptA);
      rig.bones.Head.getWorldPosition(_ptB);
      const occ = occlusionTester.test(worldCamera.position, [_ptA, _ptB]);
      V.occluded = occ.occluded;
      rig.setOccluded(occ.occluded);
    } else {
      V.occluded = false;
    }

    // 7. 1P viewmodel placement (camera-space offsets, inertia tilt, zero idle sway bob)
    cameraRig.applyViewmodelPlacement(rig.viewmodel.root, anim.getViewmodelState());

    // 8. Trigger → fire (subtick-shot queued inside fixed ticks). Ray origin is always the eye pivot.
    if (!ragdolled && V.triggerHeld && eff !== CAMERA_STATE.FREE_CAM) {
      if (weapon.canFire()) {
        const ray = cameraRig.computeAimRay();
        const def = weapon.def;
        if (weapon.tryFire()) {
          sim.queueShot({
            frac: sim.subtickFrac(),
            payload: {
              origin: [ray.origin.x, ray.origin.y, ray.origin.z],
              dir: [ray.dir.x, ray.dir.y, ray.dir.z],
              baseDamage: def.baseDamage,
              kick: def.kick ?? 1,
              fromBoom: ray.fromBoom,
            },
          });
        }
      } else if (!weapon.def.auto && V.triggerHeld) {
        // semi-auto: release not required for the showcase, cooldown simply gates repeat shots
      }
    }

    // Tracer decay
    if (V.tracerT > 0) {
      V.tracerT -= dt;
      tracerMat.opacity = clamp01(V.tracerT / 0.07) * 0.9;
      if (V.tracerT <= 0) tracer.visible = false;
    }

    // Debug aim ray (eye pivot origin) toggle
    tickMaterials(time);
    if (V.aimRay) {
      const ray = cameraRig.computeAimRay();
      const arr = tracerGeo.attributes.position.array;
      arr[0] = ray.origin.x; arr[1] = ray.origin.y; arr[2] = ray.origin.z;
      arr[3] = ray.origin.x + ray.dir.x * 5;
      arr[4] = ray.origin.y + ray.dir.y * 5;
      arr[5] = ray.origin.z + ray.dir.z * 5;
      tracerGeo.attributes.position.needsUpdate = true;
      tracer.visible = true;
      tracerMat.opacity = 0.45;
    } else if (V.tracerT <= 0) {
      tracer.visible = false;
    }

    // 9. UI + render
    if (HUD.messageT > 0) HUD.messageT -= dt;
    updateHUD();
    if (now - V.lastHudUpdate > 60) { V.lastHudUpdate = now; syncUI(); }
    renderFrame(eff);

    if (!firstFrameDone) {
      firstFrameDone = true;
      const bootMs = Math.round(performance.now() - bootStart);
      const el = $('boot-status');
      if (el) el.textContent = `pre-bake ${prebakeMs} ms (${surfaceCount} surfaces, ${envCount} HDR env presets) · boot ${bootMs} ms`;
    }
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  cacheUI();
  bindUI();
  resize();
  applyLighting('studio');
  applyProfile('menu_showcase');
  applyFaction('enemy');
  applySockets(false);
  setRamp(false);
  syncUI();

  // Debug / test API (used by automated checks and future hero registration)
  const api = {
    ENGINE,
    characterId: HERO_ID,
    heroInfo: rig.heroInfo || { id: HERO_ID, prompt: HERO_REGISTRY[HERO_ID].prompt, name: rig.name, height: rig.height },
    rig,
    anim,
    weapon,
    sim,
    cameraRig,
    renderer,
    scene: worldScene,
    state: V,
    setOrbit(yaw, pitch, dist, focusY) { cameraRig.setOrbit(yaw, pitch, dist, focusY); },
    setCrouch(on) { V.keys.crouch = !!on; },
    setCameraMode,
    cycleCamera,
    setTurntable(v) { V.turntable = !!v; syncUI(); },
    setLighting(name) { applyLighting(name); },
    setProfile(name) { applyProfile(name); },
    setFaction(mode) { applyFaction(mode); },
    setBoost(on) { applyBoost(on); },
    setSockets(on) { applySockets(on); },
    setRamp(on) { setRamp(on); },
    setWeaponCategory(cat) { setWeaponCategory(cat); },
    swapHand: requestSwapHand,
    toggleRagdoll,
    triggerFlash() { cameraRig.triggerFlash(0.85); },
    setAim(yaw, pitchDeg) { V.aim.yaw = yaw; V.aim.pitch = clamp(pitchDeg, -89, 89); },
    setShoulder(s) { cameraRig.setShoulder(s); syncUI(); },
    setVmOffset(axis, v) { cameraRig.setVmOffset(axis, v); syncUI(); },
    setVmFov(v) { cameraRig.setVmFov(v); syncUI(); },
    setEyeSquint,
    fireOnce() { V.triggerHeld = true; setTimeout(() => { V.triggerHeld = false; }, 60); },
    teleport(x, z) { sim.state.pos.set(x, groundHeightAt(x, z), z); sim.state.vel.set(0, 0, 0); anim.setBodyYaw(V.aim.yaw); },
    snapshot() {
      const eff = cameraRig.effectiveMode();
      return {
        engine: ENGINE,
        hero: HERO_ID,
        heroInfo: api.heroInfo,
        camera: eff,
        forcedFirstPerson: cameraRig.state.forcedFirstPerson,
        armCurrent: cameraRig.state.armCurrent,
        shoulder: cameraRig.state.shoulder,
        turntable: V.turntable,
        lighting: V.lighting,
        profile: V.profile,
        friendFoe: V.friendFoe,
        boost: V.boost,
        sockets: V.sockets,
        ramp: V.ramp,
        playerEffects: V.playerEffects,
        occluded: V.occluded,
        ragdolled: anim.ragdolled,
        ragdollSeed: anim.state.ragdollSeed,
        eyeSquint: rig.eyeSquint ?? 0,
        eyeSquintBase: V.eyeSquint,
        eyeImpulse: anim.state.eyeImpulse ?? 0,
        position: sim.state.pos.toArray(),
        activeBones: anim.state.ragdollChunks.length,
        weapon: { category: weapon.category, ammo: weapon.state.ammoInMag, action: actionLabel(), side: weapon.side, lock: weapon.state.swap.lock },
        movement: {
          preset: presetRef.current, speed: Math.hypot(sim.state.vel.x, sim.state.vel.z), tagFactor: sim.state.tagFactor,
          recoilResetMs: sim.recoilResetMs, subtickMoves: sim.state.stats.subtickMoves, ticks: sim.state.stats.ticks,
          subtickShots: sim.state.stats.subtickShots, ragdolled: anim.ragdolled,
        },
        lastShot: V.lastShot,
        vm: { fov: cameraRig.state.vm.fov, x: cameraRig.state.vm.x, y: cameraRig.state.vm.y, z: cameraRig.state.vm.z, hand: cameraRig.state.vm.hand },
        hitgroups: getHitgroups(rig).map((h) => ({ group: h.group, r: +h.r.toFixed(3), ay: +h.a.y.toFixed(3), by: +h.b.y.toFixed(3) })),
        render: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
        prebake: { surfaces: surfaceCount, envPresets: envCount, ms: prebakeMs },
        viewmodelRig: !!getViewmodelRig(rig),
        cloth: rig.clothChains ? { chains: rig.clothChains.length, names: rig.clothChains.map((c) => c.name) } : null,
      };
    },
  };

  requestAnimationFrame((t) => { lastTime = t; requestAnimationFrame(frame); });
  return api;
}
