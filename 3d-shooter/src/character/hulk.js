// 3d-shooter/src/character/hulk.js
// Prompt 4 hero: 4. HULK (Bruce Banner) — unarmed anatomical mesh showcase.
// 2.50 m upright (2.25 m natural forward-hunched combat stance, ~8.5 H relative to the large 0.24 x 0.29 m head).
// Extreme mass: chest width 1.15 m, shoulder span 1.38 m, zero visible neck (colossal sloping trapezius into
// boulder deltoids r = 0.232 m), forearm r ~0.16 m, pillar thighs r ~0.238 m, wide bare feet 0.42 x 0.20 m with
// 5 thick articulated toes each. Built on the shared unarmed pipeline (3d-shooter/src/core/): MAER skin with the
// dedicated Skin LUT + skin vertex-color mask, Half-Lambert + HDR IBL character shader, raised TubeGeometry veins,
// tattered purple shorts with dynamic tear-strips, F5 camera rig, AnimGraph 2, Friend/Foe Fresnel and hitgroups.
// ZERO guns, zero firearms, zero holsters, zero weapon grips, zero weapons of any kind.
// Modular contract exports: buildHead(), buildTorso(), buildLimbs(), buildDynamicCloth(), attachVFXSockets(),
//                           getHitgroups(), getViewmodelRig().

import { createCharacterRig, getViewmodelRig } from './characterBase.js';
import { HULK_MATERIALS, HULK_HEIGHT, HULK_HEAD_UNIT, HULK_HIPS_Y, hulkHitgroups, clamp01 } from './hulk.prims.js';
import { buildHulkHead, applyHulkSnarl } from './hulk.head.js';
import { buildHulkTorso } from './hulk.torso.js';
import { buildHulkLimbs } from './hulk.limbs.js';
import { buildHulkCloth, attachHulkSockets } from './hulk.cloth.js';
import { buildHulkViewmodel } from './hulk.rigs.js';

// Signature AnimGraph 2 hooks (unarmed heavy brawler):
//  - 2.25 m forward-hunched combat idle default (rig.postureHunch = 1; 0 = upright 2.50 m) with huge slow breathing
//  - ground-shaking heavy weight-roll stride (lateral hip roll + torso / shoulder counter-sway, heavy footfall drop)
//  - wide roaring chest-out power pose (back arch, arms flared, head thrown back), snarlIntensity flare on attacks
//  - heavy hammer smash -> double-fist overhead ground slam -> huge uppercut melee combo (pelvis drop solved by IK)
//  - deep landing squash, grounded two-bone Foot IK with flat 5-toe feet, cloth tear-strips on scaled deflectors
export const HULK_ANIM_STYLE = Object.freeze({
  strideAmpScale: 0.92,
  cycleDistScale: 1.22,
  weightDrop: 1.9,
  turnThresholdDeg: 72,
  dynamicTurnStep: 66,
  turnStepBoost: 0.80,
  lowStance: 0,
  hunch: 1,
  hunchDrop: 0.155,
  hunchBend: 34,
  hunchAbduct: 7.5,
  heavyStride: 1.0,
  massiveBreathe: 1.0,
  landSquash: 1.0,
  roarPower: 1.0,
  hulkSlam: 1.0,
  roarSnarl: 1.0,
  clothColliderScale: 1.88,
  dipGain: 1.2,
});

export function buildHead(rig) { return buildHulkHead(rig); }
export function buildTorso(rig) { buildHulkTorso(rig); }
export function buildLimbs(rig) { buildHulkLimbs(rig); }
export function buildDynamicCloth(rig) { buildHulkCloth(rig); }
export function attachVFXSockets(rig) { attachHulkSockets(rig); }
export function getHitgroups(rig, out = []) { return hulkHitgroups(rig, out); }
export { getViewmodelRig };

export function createHulk(opts = {}) {
  const H = HULK_HEIGHT;
  const rig = createCharacterRig({
    id: 'hulk',
    name: 'Hulk (Bruce Banner)',
    height: H,
    faction: opts.faction || 'ENEMY',
    materialDefs: HULK_MATERIALS,
    profile: opts.profile || 'menu_showcase',
    // Colossal frame: hips 1.325 m (0.53 H), hip joints 1.295 m (hipDrop -0.030) = thigh 0.600 + shin 0.550 +
    // ankleRest 0.145 -> soles at Y = 0. Shoulder joints +/-0.445 m (span 1.39 m with the boulder deltoids).
    dimsOverride: {
      shoulderX: 0.445,
      shoulderY: 0.185,
      eyeHeight: 2.32,
      hipX: 0.205,
      hipDropY: -0.030,
      upperArmLen: 0.420,
      forearmLen: 0.400,
      handLen: 0.160,
      thighLen: 0.600,
      shinLen: 0.550,
      ankleRest: 0.145,
    },
    hitgroups: hulkHitgroups,
    animStyle: HULK_ANIM_STYLE,
  });

  // Live morph / toggle state read by AnimGraph 2:
  //  postureHunch    1 = hunched combat stance (2.25 m default) .. 0 = upright (2.50 m)
  //  snarlIntensity  morph 0..1 (upper lip pulled back to bare the clenched teeth), rig.snarlBase is the slider base
  //  hitboxMode      'CANON_BOSS' (true hunched bulk, default) | 'NORMALIZED_COMP' (tactical capsule scaled to 2.5 m)
  rig.postureHunch = 1.0;
  rig.snarlBase = 0.0;
  rig.snarlIntensity = 0.0;
  rig.hitboxMode = opts.hitboxMode === 'NORMALIZED_COMP' ? 'NORMALIZED_COMP' : 'CANON_BOSS';

  buildHead(rig);            // Head_Group: heavy square prognathic cranium, brow, snarl morph, coarse black hair
  buildTorso(rig);           // Torso_Group / Spine: chest 1.15 m wide, neckless trap yoke, abs, raised veins
  buildLimbs(rig);           // Arm_L/R, Leg_L/R: boulder deltoids, veined arms, clenched fists, pillar legs, 5-toe feet
  buildDynamicCloth(rig);    // Garment_Dynamic: tattered purple shorts + jagged knee tear-strips on cloth chains
  attachVFXSockets(rig);     // VFX_Sockets: Socket_Fist_L / Socket_Fist_R (+ Chest / Head / Foot_L / Foot_R)

  rig.viewmodel = buildHulkViewmodel(rig); // 1P Hands pass: colossal veined green forearms + clenched fists

  // Morph / toggle hooks (called by the viewer sliders and by AnimGraph attack poses).
  rig.applySnarl = function applySnarl(v) { applyHulkSnarl(rig, v); };
  rig.setSnarlIntensity = function setSnarlIntensity(v) {
    rig.snarlBase = clamp01(v);
    const flare = rig.anim ? rig.anim.state.snarlFlare : 0;
    applyHulkSnarl(rig, clamp01(rig.snarlBase + flare));
  };
  rig.setPosture = function setPosture(hunch) { rig.postureHunch = clamp01(hunch); };
  rig.setHitboxMode = function setHitboxMode(mode) { rig.hitboxMode = mode === 'NORMALIZED_COMP' ? 'NORMALIZED_COMP' : 'CANON_BOSS'; };

  rig.heroInfo = {
    id: 'hulk',
    prompt: 4,
    name: 'Hulk (Bruce Banner)',
    height: H,
    hunchedHeight: 2.25,
    headUnit: HULK_HEAD_UNIT,
    hipsY: HULK_HIPS_Y,
    shoulderSpan: 1.39,
    chestWidth: 1.15,
    eyeHeight: 2.32,
    snarlHook: true,
    postureHook: true,
    hitboxModes: ['CANON_BOSS', 'NORMALIZED_COMP'],
  };
  return rig;
}
