// 3d-shooter/src/viewer/characterViewer.js
// Unarmed superhero showcase scene ("characterViewer"): turntable, F5 perspective cycle, lighting presets,
// Friend/Foe Fresnel toggle, 1P Hands / Gauntlets Pass sliders, pose / ability buttons, movement presets,
// hitgroup debug and ragdoll handoff test. Every hero registers here through the shared character builder contract.

import * as THREE from 'three';
import { ENGINE, CAMERA_STATE, LAYERS, CAPSULE } from '../core/constants.js';
import { VIEWMODEL, SPRING_ARM, MOVEMENT_PRESETS } from '../core/config.js';
import { prebakeTextures, getFloorTexture, clamp, clamp01 } from '../core/textures.js';
import {
  prebakeMaterials, setLightingPreset, setBucketProfile, tickMaterials,
  createEnvironmentMaterial, unregisterMaterial,
} from '../core/materials.js';
import { createMovementSim, wishDirFromInput } from '../core/movement.js';
import { createAbilityState, ABILITIES } from '../core/abilityState.js';
import { createAnimGraph } from '../core/animGraph.js';
import { createCameraRig } from '../core/cameraRig.js';
import { createOcclusionTester, boxCollider } from '../core/occlusion.js';
import { createMidtownArena, sampleStepHeight } from '../core/arena.js';
import { createFoundationMannequin } from '../character/foundationMannequin.js';
import { createDoctorDoom } from '../character/doom.js';
import { createSpiderManTom } from '../character/spiderman_tom.js';
import { createSpiderManAndrew } from '../character/spiderman_andrew.js';
import { createHulk } from '../character/hulk.js';
import { createScarletWitch } from '../character/scarlet_witch.js';
import { createDoctorStrange } from '../character/doctor_strange.js';
import { createReedRichards } from '../character/reed_richards.js';
import { createIronMan } from '../character/iron_man.js';
import { getViewmodelRig, getHitgroups } from '../character/characterBase.js';

const ARENA_LIMIT = 5.4;
// Registered heroes (shared showcase viewer).
// ?hero=hulk (default, Prompt 4) | ?hero=spiderman_andrew | ?hero=spiderman | ?hero=doom | ?hero=mannequin.
const HERO_REGISTRY = Object.freeze({
  hulk: { label: 'Hulk / Bruce Banner (Prompt 4)', prompt: 4, create: (opts) => createHulk(opts) },
  scarlet_witch: { label: 'Scarlet Witch / Wanda Maximoff (Prompt 5)', prompt: 5, create: (opts) => createScarletWitch(opts) },
  doctor_strange: { label: 'Doctor Strange / Stephen Strange (Prompt 6)', prompt: 6, create: (opts) => createDoctorStrange(opts) },
  reed_richards: { label: 'Reed Richards / Mister Fantastic (Prompt 7)', prompt: 7, create: (opts) => createReedRichards(opts) },
  iron_man: { label: 'Iron Man / Tony Stark (Prompt 8)', prompt: 8, create: (opts) => createIronMan(opts) },
  spiderman_andrew: { label: 'Spider-Man / Andrew Garfield (Prompt 3)', prompt: 3, create: (opts) => createSpiderManAndrew(opts) },
  spiderman: { label: 'Spider-Man / Tom Holland (Prompt 2)', prompt: 2, create: (opts) => createSpiderManTom(opts) },
  doom: { label: 'Doctor Doom (Prompt 1)', prompt: 1, create: (opts) => createDoctorDoom(opts) },
  mannequin: { label: 'Foundation Mannequin (Prompt 0)', prompt: 0, create: (opts) => createFoundationMannequin(opts) },
});
const HERO_PARAM = (new URLSearchParams(window.location.search).get('hero') || 'hulk').toLowerCase();
const HERO_ID = HERO_REGISTRY[HERO_PARAM] ? HERO_PARAM : 'hulk';
const COMPARE_HERO = 'spiderman'; // hero registry key for Tom Holland (Prompt 2)
const COMPARE_OFFSET_X = 0.74; // side-by-side silhouette comparison: Tom stands to Andrew's +X side (world X)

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
  // Prompt 0 showcase rigs (turntable floor, pillar, wall, glass, backdrop, ramp) live in their own group so the
  // Midtown arena can be toggled on/off from the Environment select without deleting the test rigs.
  const showcaseGroup = new THREE.Group();
  showcaseGroup.name = 'ShowcaseTest';
  worldScene.add(showcaseGroup);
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
  showcaseGroup.add(floor);

  const envSolidMat = createEnvironmentMaterial({ surface: 'panelSuit', tint: [0.20, 0.22, 0.27], uvScale: [1.5, 1.5], saturation: 0.5, contrast: 0.82 });
  const envDarkMat = createEnvironmentMaterial({ surface: 'brushedSteel', tint: [0.13, 0.15, 0.18], uvScale: [1.2, 1.2], saturation: 0.45, contrast: 0.8 });
  const envGlassMat = createEnvironmentMaterial({ surface: 'brushedSteel', tint: [0.30, 0.50, 0.62], uvScale: [1, 1], saturation: 0.6, contrast: 0.85, opacity: 0.26 });
  envGlassMat.depthWrite = false;

  function addProp(geometry, material, position, rotation) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(position[0], position[1], position[2]);
    if (rotation) m.rotation.set(rotation[0], rotation[1], rotation[2]);
    showcaseGroup.add(m);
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
  // Shared collider list consumed by the camera spring arm, occlusion tester and movement physics.
  // Swapped IN PLACE on environment toggle so every holder keeps the same array reference.
  const activeColliders = [];
  const SHOWCASE_BOUNDS = { minX: -ARENA_LIMIT, maxX: ARENA_LIMIT, minZ: -ARENA_LIMIT, maxZ: ARENA_LIMIT };
  const SHOWCASE_STEP = 0.02;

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
  showcaseGroup.add(rampGroup);

  // ---------------------------------------------------------------------------
  // Character (registered hero through the shared build contract) — unarmed
  // ---------------------------------------------------------------------------
  const rig = HERO_REGISTRY[HERO_ID].create({ profile: 'menu_showcase', faction: 'ENEMY' });
  worldScene.add(rig.root);
  vmCamera.add(rig.viewmodel.root);
  rig.viewmodel.setSide('right');

  const anim = createAnimGraph(rig, { initialYaw: 0 });
  rig.anim = anim;
  rig.bodyYawProvider = () => anim.bodyYaw;

  // Hitgroup debug overlay (authoritative capsules as green line cages, toggled in the UI)
  const hitgroupGroup = new THREE.Group();
  hitgroupGroup.name = 'HitgroupDebug';
  hitgroupGroup.visible = false;
  worldScene.add(hitgroupGroup);
  const hitgroupMat = new THREE.LineBasicMaterial({ color: 0x53f2b0, transparent: true, opacity: 0.9, depthTest: false });
  const hitgroupRings = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 36 * 3), 3));
    const line = new THREE.Line(g, hitgroupMat);
    line.frustumCulled = false;
    hitgroupGroup.add(line);
    hitgroupRings.push(line);
  }
  function updateHitgroupDebug() {
    if (!hitgroupGroup.visible) return;
    const vols = getHitgroups(rig);
    let li = 0;
    for (const v of vols) {
      if (li >= hitgroupRings.length) break;
      const line = hitgroupRings[li++];
      const arr = line.geometry.attributes.position.array;
      const ax = v.a.x, ay = v.a.y, az = v.a.z, bx = v.b.x, by = v.b.y, bz = v.b.z;
      const dx = bx - ax, dy = by - ay, dz = bz - az;
      const len = Math.hypot(dx, dy, dz) || 1;
      // two perpendicular axes for the capsule ring
      const ux = (Math.abs(dy) < 0.9 ? 0 : 1), uy = (Math.abs(dy) < 0.9 ? 1 : 0), uz = 0;
      let px = uy * dz - uz * dy, py = uz * dx - ux * dz, pz = ux * dy - uy * dx;
      const pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
      const qx = (dy * pz - dz * py) / len, qy = (dz * px - dx * pz) / len, qz = (dx * py - dy * px) / len;
      let o = 0;
      const ring = (cx, cy, cz) => {
        for (let k = 0; k <= 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          arr[o++] = cx + Math.cos(a) * px * v.r + Math.sin(a) * qx * v.r;
          arr[o++] = cy + Math.cos(a) * py * v.r + Math.sin(a) * qy * v.r;
          arr[o++] = cz + Math.cos(a) * pz * v.r + Math.sin(a) * qz * v.r;
        }
      };
      ring(ax, ay, az);
      arr[o++] = ax + px * v.r; arr[o++] = ay + py * v.r; arr[o++] = az + pz * v.r;
      arr[o++] = bx + px * v.r; arr[o++] = by + py * v.r; arr[o++] = bz + pz * v.r;
      ring(bx, by, bz);
      line.geometry.attributes.position.needsUpdate = true;
      line.geometry.setDrawRange(0, 36);
      line.visible = true;
    }
    for (let i = li; i < hitgroupRings.length; i++) hitgroupRings[i].visible = false;
  }

  // ---------------------------------------------------------------------------
  // Showcase state
  // ---------------------------------------------------------------------------
  const V = {
    environment: 'midtown', // 'midtown' (3D NYC arena) | 'showcase' (Prompt 0 test rigs)
    turntable: true,
    turntableSpeed: 0.62,
    spin: 0,
    lighting: 'studio',
    profile: 'menu_showcase',
    friendFoe: 'enemy', // 'enemy' | 'ally' | 'off'
    boost: false,
    sockets: false,
    hitgroups: false,
    ramp: false,
    aimRay: false,
    aim: { yaw: 0, pitch: 0 },
    keys: Object.create(null),
    dragging: false,
    lastPointer: { x: 0, y: 0 },
    prevMoving: false,
    prevCrouch: false,
    crouchToggle: false,
    occluded: false,
    fps: 60,
    frameMs: 16.7,
    lastHudUpdate: 0,
    ragdollAuto: false,
    eyeSquint: 0,
    compareTom: false, // Prompt 3: side-by-side silhouette comparison vs Tom Holland
    snarl: 0, // Prompt 4 (Hulk): snarlIntensity morph base 0..1
    postureHunch: 1, // Prompt 4 (Hulk): 1 = hunched combat stance (2.25 m default) .. 0 = upright (2.50 m)
    hitboxMode: 'CANON_BOSS', // Prompt 4 (Hulk): CANON_BOSS | NORMALIZED_COMP
    hoverGlide: false,
    levitationIdle: false,
    armStretch: 1, neckStretch: 1, spineStretch: 1, beard: false,
    faceplateOpen: 0, flapsDeploy: 0, hoverModeIM: false, arcLight: true,
  };

  const presetRef = { current: 'cs2' };

  // Midtown arena (created lazily when the environment is active; disposed on toggle away).
  let arena = null;

  // Side-by-side silhouette comparison rig (Tom Holland, Prompt 2) — only for the Andrew Garfield hero.
  let compareRig = null;
  let compareAnim = null;
  const _cmpPos = new THREE.Vector3();
  const ZERO_VEL = { x: 0, y: 0, z: 0 };

  function disposeRig(rig) {
    if (!rig) return;
    const mats = new Set();
    const kill = (rootObj) => {
      if (!rootObj) return;
      rootObj.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const ml = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ml) if (m) mats.add(m);
      });
      if (rootObj.parent) rootObj.parent.remove(rootObj);
    };
    kill(rig.root);
    if (rig.viewmodel) kill(rig.viewmodel.root);
    for (const m of mats) { unregisterMaterial(m); m.dispose(); }
  }

  function applyCompare(on) {
    const want = !!on && HERO_ID === 'spiderman_andrew';
    V.compareTom = want;
    if (want && !compareRig) {
      compareRig = HERO_REGISTRY[COMPARE_HERO].create({ profile: V.profile, faction: 'OFF' });
      compareRig.root.name = 'CompareRig_TomHolland';
      worldScene.add(compareRig.root);
      compareAnim = createAnimGraph(compareRig, { initialYaw: 0 });
      compareRig.anim = compareAnim;
      compareRig.bodyYawProvider = () => compareAnim.bodyYaw;
    } else if (!want && compareRig) {
      disposeRig(compareRig);
      compareRig = null;
      compareAnim = null;
    }
    syncUI();
  }

  function groundHeightAt(x, z) {
    if (V.environment === 'midtown' && arena) return sampleStepHeight(arena.stepSurfaces, x, z);
    if (!V.ramp) return 0;
    if (z > 0.6 && z < 2.2) {
      if (x >= 2.0 && x < 4.0) return (x - 2.0) * 0.225;
      if (x >= 4.0 && x <= 5.4) return 0.45;
    }
    return 0;
  }

  // ---------------------------------------------------------------------------
  // Simulation, unarmed ability state, camera rig, occlusion
  // ---------------------------------------------------------------------------
  const aimRayGeo = new THREE.BufferGeometry();
  aimRayGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const aimRayMat = new THREE.LineBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.55, depthTest: false });
  const aimRayLine = new THREE.Line(aimRayGeo, aimRayMat);
  aimRayLine.frustumCulled = false;
  aimRayLine.visible = false;
  worldScene.add(aimRayLine);

  const sim = createMovementSim({
    preset: presetRef.current,
    height: rig.height,
    groundHeightAt,
  });

  const ability = createAbilityState();
  ability.onEvent((type) => {
    if (type === 'cast') anim.applyCastKick(0.7);
  });

  const cameraRig = createCameraRig({
    worldCamera,
    viewmodelCamera: vmCamera,
    colliders: activeColliders,
    height: rig.height,
    mode: CAMERA_STATE.THIRD_PERSON_FRONT,
  });

  const occlusionTester = createOcclusionTester({ colliders: activeColliders });

  // ---------------------------------------------------------------------------
  // Environment + playable-world wiring (bounds / solid colliders -> movement, camera, occlusion)
  // ---------------------------------------------------------------------------
  function setActiveWorld(bounds, colliders, stepHeight) {
    activeColliders.length = 0;
    for (const c of colliders) activeColliders.push(c);
    sim.setWorld({ bounds, colliders: activeColliders, stepHeight, capsuleRadius: 0.30 });
  }

  function applyEnvironment(name) {
    const next = name === 'showcase' ? 'showcase' : 'midtown';
    V.environment = next;
    if (next === 'midtown') {
      showcaseGroup.visible = false;
      if (!arena) arena = createMidtownArena({ scene: worldScene });
      arena.group.visible = true;
      setActiveWorld(arena.bounds, arena.solidColliders, 0.20);
      applyLighting('night');
    } else {
      if (arena) { arena.dispose(); arena = null; }
      showcaseGroup.visible = true;
      setActiveWorld(SHOWCASE_BOUNDS, allColliders, SHOWCASE_STEP);
      applyLighting('studio');
    }
    // Clamp the capsule into the new playable rectangle and drop it onto the new ground height.
    sim.resolveWorld();
    sim.state.pos.y = groundHeightAt(sim.state.pos.x, sim.state.pos.z);
    sim.state.vel.set(0, 0, 0);
    syncUI();
  }

  // ---------------------------------------------------------------------------
  // Movement helpers
  // ---------------------------------------------------------------------------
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
    syncUI();
  }
  function cycleCamera() { cameraRig.cycleF5(); syncUI(); }

  function applyLighting(name) {
    V.lighting = name;
    const env = setLightingPreset(name);
    const p = env.preset;
    renderer.setClearColor(new THREE.Color(p.background), 1);
    if (arena) arena.setLightingPreset(name);
    syncUI();
  }
  function applyProfile(name) {
    V.profile = name;
    setBucketProfile('character', name, (m) => m.userData.profile !== '1P_viewmodel');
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
  function applyHitgroups(on) {
    V.hitgroups = !!on;
    hitgroupGroup.visible = V.hitgroups;
    syncUI();
  }
  function setRamp(on) {
    V.ramp = !!on;
    rampGroup.visible = V.ramp;
    syncUI();
  }
  function toggleTurntable() { V.turntable = !V.turntable; syncUI(); }

  // Prompt 4 (Hulk) live controls: snarl morph, upright/hunched posture, hitbox set.
  function setSnarl(v) {
    V.snarl = clamp01(v);
    if (rig.setSnarlIntensity) rig.setSnarlIntensity(V.snarl);
    syncUI();
  }
  function setPosture(v) {
    V.postureHunch = clamp01(v);
    if (rig.setPosture) rig.setPosture(V.postureHunch);
    syncUI();
  }
  function setHitboxMode(mode) {
    V.hitboxMode = mode === 'NORMALIZED_COMP' ? 'NORMALIZED_COMP' : 'CANON_BOSS';
    if (rig.setHitboxMode) rig.setHitboxMode(V.hitboxMode);
    syncUI();
  }
  // Prompt 5 Scarlet Witch
  function setHoverGlide(v){ V.hoverGlide=!!v; if(rig.setHoverGlide) rig.setHoverGlide(V.hoverGlide); else if(rig.setLevitationIdle) {} if(rig.hoverGlide!==undefined) rig.hoverGlide=V.hoverGlide; syncUI(); }
  // Prompt 6 Doctor Strange
  function setLevitationIdle(v){ V.levitationIdle=!!v; if(rig.setLevitationIdle) rig.setLevitationIdle(V.levitationIdle); syncUI(); }
  // Prompt 7 Reed Richards
  function setArmStretch(v){ V.armStretch=clamp(v,1,3.5); if(rig.setElasticStretch) rig.setElasticStretch('armL',V.armStretch); if(rig.setElasticStretch) rig.setElasticStretch('armR',V.armStretch); syncUI(); }
  function setNeckStretch(v){ V.neckStretch=clamp(v,1,2); if(rig.setElasticStretch) rig.setElasticStretch('neck',V.neckStretch); syncUI(); }
  function setSpineStretch(v){ V.spineStretch=clamp(v,1,1.8); if(rig.setElasticStretch) rig.setElasticStretch('spine',V.spineStretch); syncUI(); }
  function setBeard(v){ V.beard=!!v; if(rig.setBeard) rig.setBeard(V.beard); syncUI(); }
  // Prompt 8 Iron Man
  function setFaceplateOpen(v){ V.faceplateOpen=clamp01(v); if(rig.setFaceplateOpen) rig.setFaceplateOpen(V.faceplateOpen); syncUI(); }
  function setFlapsDeploy(v){ V.flapsDeploy=clamp01(v); if(rig.setFlapsDeploy) rig.setFlapsDeploy(V.flapsDeploy); syncUI(); }
  function setHoverModeIM(v){ V.hoverModeIM=!!v; if(rig.setHoverMode) rig.setHoverMode(V.hoverModeIM); syncUI(); }
  function setArcLight(v){ V.arcLight=!!v; if(rig.setArcLight) rig.setArcLight(V.arcLight); syncUI(); }

  function doAbility(key) {
    if (anim.ragdolled && key !== 'idle') { anim.restoreFromRagdoll(); V.ragdollAuto = false; }
    ability.trigger(key);
    syncUI();
  }
  function toggleGuard() { ability.trigger('guard'); syncUI(); }
  function toggleCrouch() {
    if (anim.ragdolled) return;
    V.crouchToggle = !V.crouchToggle;
    syncUI();
  }
  function doJump() {
    if (anim.ragdolled) return;
    sim.queueJump({ frac: sim.subtickFrac() });
    ability.trigger('jump');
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
      ability.reset();
      V.ragdollAuto = true;
      HUD.ragdollTime = 0;
    } else {
      anim.restoreFromRagdoll();
      V.ragdollAuto = false;
    }
    syncUI();
  }

  const HUD = { ragdollTime: 0, message: '', messageT: 0 };
  function flashMessage(msg) { HUD.message = msg; HUD.messageT = 1.6; }

  const keyHandlers = {
    f5(e) { e.preventDefault(); cycleCamera(); },
    Digit1() { setCameraMode(CAMERA_STATE.FIRST_PERSON); },
    Digit2() { setCameraMode(CAMERA_STATE.THIRD_PERSON_BACK); },
    Digit3() { setCameraMode(CAMERA_STATE.THIRD_PERSON_FRONT); },
    Digit4() { setCameraMode(CAMERA_STATE.FREE_CAM); },
    Space(e) { if (!e.repeat) doJump(); },
    KeyG() { doAbility('strike'); },
    KeyQ() { if (!e.repeat) { ability.trigger('guard', true); syncUI(); } },
    KeyF() { if (!e.repeat) doAbility('dash'); },
    KeyT() { if (!e.repeat) doAbility('emote'); },
    KeyX() { toggleRagdoll(); },
    KeyI() { doAbility('idle'); },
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
    if (e.code === 'KeyQ') { ability.trigger('guard', false); syncUI(); }
  });
  window.addEventListener('blur', () => { V.keys = Object.create(null); V.dragging = false; });

  // Live eyeSquint blendshape / morph slider (0.0 wide open -> 1.0 narrow squint); no-op for heroes without the hook.
  function setEyeSquint(v) {
    V.eyeSquint = clamp01(v);
    rig.eyeSquintBase = V.eyeSquint;
    if (rig.setEyeSquint) rig.setEyeSquint(V.eyeSquint);
    syncUI();
  }

  // Pointer: left click = power / cast, right drag (or left drag in FREE_CAM) = aim / orbit, wheel = free-cam zoom
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.focus?.();
    V.lastPointer.x = e.clientX; V.lastPointer.y = e.clientY;
    const eff = cameraRig.effectiveMode();
    if (e.button === 2 || (e.button === 0 && eff === CAMERA_STATE.FREE_CAM)) {
      V.dragging = true; canvas.setPointerCapture?.(e.pointerId);
    } else if (e.button === 0) {
      doAbility('power');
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
  const endPointer = () => { V.dragging = false; };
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
    on('sel-env', 'change', (e) => applyEnvironment(e.target.value));
    on('chk-compare', 'change', (e) => applyCompare(e.target.checked));
    on('sel-lighting', 'change', (e) => applyLighting(e.target.value));
    on('sel-profile', 'change', (e) => applyProfile(e.target.value));
    on('sel-faction', 'change', (e) => applyFaction(e.target.value));
    on('chk-boost', 'change', (e) => applyBoost(e.target.checked));
    on('chk-sockets', 'change', (e) => applySockets(e.target.checked));
    on('chk-hitgroups', 'change', (e) => applyHitgroups(e.target.checked));
    on('chk-aimray', 'change', (e) => { V.aimRay = e.target.checked; syncUI(); });
    on('rng-squint', 'input', (e) => setEyeSquint(parseFloat(e.target.value)));
    on('rng-snarl', 'input', (e) => setSnarl(parseFloat(e.target.value)));
    on('rng-posture', 'input', (e) => setPosture(parseFloat(e.target.value)));
    on('sel-hitbox', 'change', (e) => setHitboxMode(e.target.value));
    on('chk-hoverglide', 'change', (e) => setHoverGlide(e.target.checked));
    on('chk-levitation', 'change', (e) => setLevitationIdle(e.target.checked));
    on('rng-armstretch', 'input', (e) => setArmStretch(parseFloat(e.target.value)));
    on('rng-neckstretch', 'input', (e) => setNeckStretch(parseFloat(e.target.value)));
    on('rng-spinestretch', 'input', (e) => setSpineStretch(parseFloat(e.target.value)));
    on('chk-beard', 'change', (e) => setBeard(e.target.checked));
    on('rng-faceplate', 'input', (e) => setFaceplateOpen(parseFloat(e.target.value)));
    on('rng-flaps', 'input', (e) => setFlapsDeploy(parseFloat(e.target.value)));
    on('chk-hovermode', 'change', (e) => setHoverModeIM(e.target.checked));
    on('chk-arclight', 'change', (e) => setArcLight(e.target.checked));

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

    // Character inspection: pose / ability buttons
    click('btn-idle', () => doAbility('idle'));
    click('btn-power', () => doAbility('power'));
    click('btn-strike', () => doAbility('strike'));
    click('btn-guard', toggleGuard);
    click('btn-dash', () => doAbility('dash'));
    on('btn-crouch', 'pointerdown', (e) => { e.preventDefault(); tickCrouch(true); });
    on('btn-crouch', 'pointerup', () => tickCrouch(false));
    on('btn-crouch', 'pointerleave', () => tickCrouch(false));
    click('btn-jump', doJump);
    click('btn-emote', () => doAbility('emote'));
    click('btn-ragdoll', toggleRagdoll);

    on('sel-preset', 'change', (e) => { setPreset(e.target.value); syncUI(); });
    on('chk-ramp', 'change', (e) => setRamp(e.target.checked));
    click('btn-tag-direct', () => { sim.applyTag({ kind: 'direct', strength: 1 }); syncUI(); });
    click('btn-tag-heavy', () => { sim.applyTag({ kind: 'heavy', strength: 1 }); syncUI(); });
  }
  function tickCrouch(on) { V.keys.crouch = !!on; }

  // ---------------------------------------------------------------------------
  // HUD / DOM sync
  // ---------------------------------------------------------------------------
  const ui = {};
  function cacheUI() {
    const ids = [
      'chip-mode', 'chip-faction', 'chip-profile', 'chip-fps', 'chip-gpu',
      'cam-state-text', 'dbg-arm', 'dbg-forced', 'dbg-occluded', 'dbg-vm-pass', 'dbg-rm',
      'val-vmfov', 'val-vmx', 'val-vmy', 'val-vmz',
      'hud-hero', 'hud-action', 'hud-posture', 'hud-cam', 'hud-msg',
      'stat-speed', 'stat-tag', 'stat-subticks', 'stat-pos', 'stat-ground',
      'btn-cam-cycle', 'btn-turntable', 'chk-turntable', 'sel-env', 'sel-lighting', 'sel-profile', 'sel-faction', 'chk-boost', 'chk-sockets', 'chk-hitgroups',
      'rng-vmfov', 'rng-vmx', 'rng-vmy', 'rng-vmz', 'sel-preset', 'chk-ramp', 'chk-aimray',
      'rng-squint', 'val-squint', 'sec-squint',
      'rng-snarl', 'val-snarl', 'sec-snarl', 'rng-posture', 'val-posture', 'sec-posture', 'sel-hitbox', 'sec-hitbox',
      'sec-hoverglide', 'chk-hoverglide',
      'sec-levitation', 'chk-levitation',
      'sec-reed', 'rng-armstretch', 'val-armstretch', 'rng-neckstretch', 'val-neckstretch', 'rng-spinestretch', 'val-spinestretch', 'chk-beard',
      'sec-ironman', 'rng-faceplate', 'val-faceplate', 'rng-flaps', 'val-flaps', 'chk-hovermode', 'chk-arclight',
      'sec-compare', 'chk-compare', 'compare-readout',
      'error-banner', 'panel', 'panel-toggle', 'left-controls', 'left-toggle', 'brand-title',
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
    setVal('rng-vmfov', vm.fov.toFixed(0));
    setVal('rng-vmx', vm.x.toFixed(2));
    setVal('rng-vmy', vm.y.toFixed(2));
    setVal('rng-vmz', vm.z.toFixed(2));
    if (ui['btn-turntable']) ui['btn-turntable'].classList.toggle('is-on', V.turntable);
    if (ui['btn-guard']) ui['btn-guard'].classList.toggle('is-on', ability.state.guard.held);
    if (ui['btn-crouch']) ui['btn-crouch'].classList.toggle('is-on', !!(V.keys.crouch || V.crouchToggle));
    setChk('chk-turntable', V.turntable);
    setVal('sel-env', V.environment);
    setVal('sel-lighting', V.lighting);
    setVal('sel-profile', V.profile);
    setVal('sel-faction', V.friendFoe);
    setChk('chk-boost', V.boost);
    setChk('chk-sockets', V.sockets);
    setChk('chk-hitgroups', V.hitgroups);
    setChk('chk-ramp', V.ramp);
    setVal('sel-preset', presetRef.current);
    setChk('chk-aimray', V.aimRay);
    setVal('rng-squint', V.eyeSquint.toFixed(2));
    setText('val-squint', V.eyeSquint.toFixed(2));
    if (ui['sec-squint']) ui['sec-squint'].style.display = rig.setEyeSquint ? '' : 'none';
    if (ui['sec-compare']) ui['sec-compare'].style.display = HERO_ID === 'spiderman_andrew' ? '' : 'none';
    setChk('chk-compare', V.compareTom);
    if (ui['sec-snarl']) ui['sec-snarl'].style.display = rig.setSnarlIntensity ? '' : 'none';
    if (ui['sec-posture']) ui['sec-posture'].style.display = rig.setPosture ? '' : 'none';
    if (ui['sec-hitbox']) ui['sec-hitbox'].style.display = rig.setHitboxMode ? '' : 'none';
    if (ui['sec-hoverglide']) ui['sec-hoverglide'].style.display = rig.setHoverGlide ? '' : 'none';
    if (ui['sec-levitation']) ui['sec-levitation'].style.display = rig.setLevitationIdle ? '' : 'none';
    if (ui['sec-reed']) ui['sec-reed'].style.display = rig.setElasticStretch ? '' : 'none';
    if (ui['sec-ironman']) ui['sec-ironman'].style.display = rig.setFaceplateOpen ? '' : 'none';
    // sync values
    setChk('chk-hoverglide', V.hoverGlide);
    setChk('chk-levitation', V.levitationIdle);
    setVal('rng-armstretch', V.armStretch.toFixed(2)); setText('val-armstretch', V.armStretch.toFixed(2));
    setVal('rng-neckstretch', V.neckStretch.toFixed(2)); setText('val-neckstretch', V.neckStretch.toFixed(2));
    setVal('rng-spinestretch', V.spineStretch.toFixed(2)); setText('val-spinestretch', V.spineStretch.toFixed(2));
    setChk('chk-beard', V.beard);
    setVal('rng-faceplate', V.faceplateOpen.toFixed(2)); setText('val-faceplate', `${(V.faceplateOpen*52).toFixed(0)}°`);
    setVal('rng-flaps', V.flapsDeploy.toFixed(2)); setText('val-flaps', V.flapsDeploy.toFixed(2));
    setChk('chk-hovermode', V.hoverModeIM);
    setChk('chk-arclight', V.arcLight);
    setVal('rng-snarl', V.snarl.toFixed(2));
    setText('val-snarl', V.snarl.toFixed(2));
    setVal('rng-posture', V.postureHunch.toFixed(2));
    setText('val-posture', `${(2.50 - 0.25 * V.postureHunch).toFixed(2)} m${V.postureHunch > 0.5 ? ' hunched' : ' upright'}`);
    setVal('sel-hitbox', V.hitboxMode);
  }

  function updateHUD() {
    const setText = (k, t) => { if (ui[k]) ui[k].textContent = t; };
    const speed = Math.hypot(sim.state.vel.x, sim.state.vel.z);
    const eff = cameraRig.effectiveMode();
    setText('hud-hero', `${rig.name} · unarmed`);
    setText('hud-action', anim.ragdolled ? 'RAGDOLL (AnimGraph paused)' : ability.activeLabel());
    setText('hud-posture', `${sim.state.onGround ? 'grounded' : 'air'} · crouch ${(sim.state.crouchBlend * 100).toFixed(0)}% · ${speed.toFixed(1)} m/s`);
    setText('hud-cam', eff + (eff === CAMERA_STATE.FIRST_PERSON ? ' (hands pass)' : ''));
    setText('stat-speed', `${speed.toFixed(2)} m/s (max ${sim.getMaxSpeed().toFixed(2)})`);
    setText('stat-tag', `${sim.state.tagFactor.toFixed(3)} (${sim.state.tag.active ? sim.state.tag.kind : 'none'})`);
    setText('stat-subticks', `moves ${sim.state.stats.subtickMoves} · ticks w/ sub ${sim.state.stats.ticksWithSubMoves}/${sim.state.stats.ticks}`);
    setText('stat-pos', `pos ${sim.state.pos.x.toFixed(2)}, ${sim.state.pos.y.toFixed(2)}, ${sim.state.pos.z.toFixed(2)}`);
    setText('stat-ground', `ground ${groundHeightAt(sim.state.pos.x, sim.state.pos.z).toFixed(2)} m · aim pitch ${V.aim.pitch.toFixed(1)}°`);
    setText('chip-fps', `${V.fps.toFixed(0)} FPS · ${V.frameMs.toFixed(1)} ms`);
    if (ui['chip-gpu']) ui['chip-gpu'].textContent = `calls ${renderer.info.render.calls} · tris ${(renderer.info.render.triangles / 1000).toFixed(1)}k`;
    if (HUD.message && HUD.messageT > 0) {
      setText('hud-msg', HUD.message);
    } else {
      setText('hud-msg', anim.ragdolled ? `ragdoll seed tick+1 = ${anim.state.ragdollSeed} · press X to restore` : '');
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
  // Render pipeline: main pass -> Friend/Foe Fresnel rim pass (stencil-gated) -> isolated 1P Hands pass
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

    // Isolated 1P Hands / Gauntlets Pass (cleared depth, depth range compressed to [0.0, 0.1])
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
    void effBefore;
    const ragdolled = anim.ragdolled;
    if (ragdolled && V.ragdollAuto) {
      HUD.ragdollTime += dt;
      if (HUD.ragdollTime > 3.2) { anim.restoreFromRagdoll(); V.ragdollAuto = false; syncUI(); }
    }

    // 1. Input -> fixed-tick simulation (subtick fractional timestamps)
    const effNow = cameraRig.effectiveMode();
    const moveYaw = effNow === CAMERA_STATE.FREE_CAM ? cameraRig.state.orbit.yaw + Math.PI : V.aim.yaw;
    const fwdAxis = (V.keys.KeyW ? 1 : 0) - (V.keys.KeyS ? 1 : 0);
    const rightAxis = (V.keys.KeyD ? 1 : 0) - (V.keys.KeyA ? 1 : 0);
    const crouchHeld = !!(V.keys.crouch || V.crouchToggle);
    const wish = ragdolled ? { x: 0, z: 0 } : wishDirFromInput(fwdAxis, rightAxis, moveYaw);
    sim.setInput({ wishDir: wish, crouch: crouchHeld });
    const moving = wish.x !== 0 || wish.z !== 0;
    if (!ragdolled && (moving || crouchHeld || V.prevMoving || V.prevCrouch)) {
      sim.queueMove({ frac: sim.subtickFrac(), wishDir: wish, crouch: crouchHeld });
    }
    V.prevMoving = moving; V.prevCrouch = crouchHeld;
    sim.advance(dt);
    if (!ragdolled && arena) arena.update(dt);

    // 2. Unarmed ability state update
    if (!ragdolled) ability.update(dt);

    // 3. AnimGraph 2 layered evaluation (reads velocity etc. from the fixed-tick sim)
    const totalPitch = clamp(V.aim.pitch, -89, 89);
    const totalYaw = V.aim.yaw;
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
      runMaxSpeed: sim.preset.runSpeed,
      spinOffset: ragdolled ? 0 : V.spin,
      ability,
      isFirstPerson: effNow === CAMERA_STATE.FIRST_PERSON,
      groundHeightAt,
    });

    // 3b. Side-by-side silhouette comparison: Tom Holland idles beside Andrew with the same spin / yaw.
    if (compareRig && compareAnim) {
      _cmpPos.set(sim.state.pos.x + COMPARE_OFFSET_X, sim.state.pos.y, sim.state.pos.z);
      compareAnim.update(dt, {
        position: _cmpPos, vel: ZERO_VEL, aimYaw: totalYaw, aimPitch: 0, onGround: true, crouchBlend: 0,
        runMaxSpeed: sim.preset.runSpeed, spinOffset: ragdolled ? 0 : V.spin, ability: null, isFirstPerson: false, groundHeightAt,
      });
    }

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

    // 6. Occlusion hook (camera -> eye/torso bounding volumes; pass-through colliders ignored)
    if (!ragdolled) {
      rig.bones.Spine1.getWorldPosition(_ptA);
      rig.bones.Head.getWorldPosition(_ptB);
      const occ = occlusionTester.test(worldCamera.position, [_ptA, _ptB]);
      V.occluded = occ.occluded;
      rig.setOccluded(occ.occluded);
    } else {
      V.occluded = false;
    }

    // 7. 1P Hands pass placement (camera-space offsets, inertia tilt, zero idle sway bob)
    cameraRig.applyViewmodelPlacement(rig.viewmodel.root, anim.getViewmodelState());

    // 8. Debug overlays (eye-pivot aim ray + hitgroup cages) + material time
    tickMaterials(time);
    if (V.aimRay) {
      const ray = cameraRig.computeAimRay();
      const arr = aimRayGeo.attributes.position.array;
      arr[0] = ray.origin.x; arr[1] = ray.origin.y; arr[2] = ray.origin.z;
      arr[3] = ray.origin.x + ray.dir.x * 5;
      arr[4] = ray.origin.y + ray.dir.y * 5;
      arr[5] = ray.origin.z + ray.dir.z * 5;
      aimRayGeo.attributes.position.needsUpdate = true;
      aimRayLine.visible = true;
    } else {
      aimRayLine.visible = false;
    }
    if (V.hitgroups) updateHitgroupDebug();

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
  applyProfile('menu_showcase');
  applyFaction('enemy');
  applySockets(false);
  applyHitgroups(false);
  setRamp(false);
  applyEnvironment('midtown');
  applyCompare(false);
  if (rig.setSnarlIntensity) rig.setSnarlIntensity(V.snarl);
  if (rig.setPosture) rig.setPosture(V.postureHunch);
  if (rig.setHitboxMode) rig.setHitboxMode(V.hitboxMode);
  syncUI();

  // Debug / test API (used by automated checks and future hero registration)
  const api = {
    ENGINE,
    characterId: HERO_ID,
    heroInfo: rig.heroInfo || { id: HERO_ID, prompt: HERO_REGISTRY[HERO_ID].prompt, name: rig.name, height: rig.height },
    rig,
    anim,
    ability,
    abilities: ABILITIES,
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
    setHitgroups(on) { applyHitgroups(on); },
    setRamp(on) { setRamp(on); },
    setEnvironment(name) { applyEnvironment(name); },
    get arena() { return arena; },
    doAbility,
    triggerAbility(key) { return ability.trigger(key); },
    toggleRagdoll,
    setAim(yaw, pitchDeg) { V.aim.yaw = yaw; V.aim.pitch = clamp(pitchDeg, -89, 89); },
    setShoulder(s) { cameraRig.setShoulder(s); syncUI(); },
    setVmOffset(axis, v) { cameraRig.setVmOffset(axis, v); syncUI(); },
    setVmFov(v) { cameraRig.setVmFov(v); syncUI(); },
    setEyeSquint,
    setSnarl,
    setPosture,
    setHitboxMode,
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
        environment: V.environment,
        arena: arena ? { bounds: arena.bounds, solids: arena.solidColliders.length, passThrough: arena.passThroughMeshes.length, steps: arena.stepSurfaces.length } : null,
        lighting: V.lighting,
        profile: V.profile,
        friendFoe: V.friendFoe,
        boost: V.boost,
        sockets: V.sockets,
        hitgroupsDebug: V.hitgroups,
        ramp: V.ramp,
        occluded: V.occluded,
        ragdolled: anim.ragdolled,
        ragdollSeed: anim.state.ragdollSeed,
        compareTom: !!compareRig,
        compare: compareRig ? { active: true, hero: COMPARE_HERO, offsetX: COMPARE_OFFSET_X, height: compareRig.height } : { active: false },
        eyeSquint: rig.eyeSquint ?? 0,
        eyeSquintBase: V.eyeSquint,
        eyeImpulse: anim.state.eyeImpulse ?? 0,
        snarlIntensity: rig.snarlIntensity ?? 0,
        snarlBase: V.snarl,
        snarlFlare: anim.state.snarlFlare ?? 0,
        postureHunch: rig.postureHunch ?? null,
        postureHeight: rig.postureHunch !== undefined
          ? +(rig.bones.Head.getWorldPosition(new THREE.Vector3()).y - sim.state.pos.y + 0.25).toFixed(3) : null,
        hitboxMode: rig.hitboxMode ?? null,
        position: sim.state.pos.toArray(),
        activeBones: anim.state.ragdollChunks.length,
        ability: {
          action: ability.action,
          label: ability.activeLabel(),
          guard: ability.state.guard.held,
          castSeq: ability.state.castSeq,
        },
        movement: {
          preset: presetRef.current,
          speed: Math.hypot(sim.state.vel.x, sim.state.vel.z),
          tagFactor: sim.state.tagFactor,
          subtickMoves: sim.state.stats.subtickMoves,
          ticks: sim.state.stats.ticks,
          ragdolled: anim.ragdolled,
        },
        vm: { fov: cameraRig.state.vm.fov, x: cameraRig.state.vm.x, y: cameraRig.state.vm.y, z: cameraRig.state.vm.z, hand: cameraRig.state.vm.hand },
        hitgroups: getHitgroups(rig).map((h) => ({ group: h.group, r: +h.r.toFixed(3), ay: +h.a.y.toFixed(3), by: +h.b.y.toFixed(3) })),
        render: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
        prebake: { surfaces: surfaceCount, envPresets: envCount, ms: prebakeMs },
        viewmodelRig: !!getViewmodelRig(rig),
        cloth: rig.clothChains ? { chains: rig.clothChains.length, names: rig.clothChains.map((c) => c.name) } : null,
        hitgroupsCount: getHitgroups(rig).length,
      };
    },
  };

  requestAnimationFrame((t) => { lastTime = t; requestAnimationFrame(frame); });
  return api;
}
