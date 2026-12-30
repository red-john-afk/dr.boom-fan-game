// 3d-shooter/src/character/doom.js
// Prompt 1 hero: 1. DOCTOR DOOM (Victor Von Doom) — 1.88 m (8.0 H, 1 H = 0.235 m), Hips at Y 0.996 m.
// Heavy imperial triangular silhouette: broad armored shoulders (0.56 m span) tapering to a belted waist,
// enveloped in a floor-length A-frame cloak flaring to a 0.95 m hem at Y = 0.06 m.
// Built on the Prompt 0 shared pipeline: MAER textures, Half-Lambert + HDR IBL character shader, cloth solver,
// F5 camera rig, AnimGraph 2, stencil Friend/Foe Fresnel rim and authoritative hitgroups.
// Modular contract: buildHead(), buildTorso(), buildLimbs(), buildDynamicCloth(), attachVFXSockets(),
//                   getHitgroups(), getViewmodelRig().

import { createCharacterRig, getViewmodelRig } from './characterBase.js';
import { DOOM_MATERIALS, DOOM_HEIGHT, doomHitgroups } from './doom.prims.js';
import { buildDoomHead } from './doom.head.js';
import { buildDoomTorso } from './doom.torso.js';
import { buildDoomLimbs } from './doom.limbs.js';
import { buildDoomCloth, attachDoomSockets } from './doom.cloth.js';
import { buildDoomViewmodel } from './doom.rigs.js';

// Signature AnimGraph 2 hooks (unarmed: steel gauntlets + emerald palm energy):
//  - heavy commanding 8-way stride (longer stride, weighted footfalls, boot foot IK on slopes)
//  - subtle breathing shoulder rise, majestic upright idle
//  - dramatic turn-in-place step past 65 deg
//  - palm-forward arcane power cast kick + cloak flare opposite push direction
//  - counter-strafe cape whip + head dip
export const DOOM_ANIM_STYLE = Object.freeze({
  strideAmpScale: 0.92,
  cycleDistScale: 1.14,
  weightDrop: 1.55,
  turnThresholdDeg: 66,
  dynamicTurnStep: 66,
  turnStepBoost: 0.85,
  breatheShoulder: 1.6,
  uprightIdle: 3.2,
  dipGain: 1.35,
  castKick: true,
  castKickGain: 1.1,
  capeKick: 0.020,
  capeWhip: 0.016,
});

export function createDoctorDoom(opts = {}) {
  const rig = createCharacterRig({
    id: 'doctor_doom',
    name: 'Doctor Doom',
    height: DOOM_HEIGHT,
    faction: opts.faction || 'ENEMY',
    materialDefs: DOOM_MATERIALS,
    profile: opts.profile || 'menu_showcase',
    // Broader shoulder joints (0.105 H = 0.1974 m) so the pauldron line lands on the 0.56 m span.
    dimsOverride: { shoulderX: 0.105 * DOOM_HEIGHT, eyeHeight: 0.889 * DOOM_HEIGHT },
    hitgroups: doomHitgroups,
    animStyle: DOOM_ANIM_STYLE,
  });

  buildDoomHead(rig);       // Head_Group: faceted mask, hood, eyes, recessed cavities
  buildDoomTorso(rig);      // Torso_Group / Neck / Spine / Hips: tunic, cuirass, medallions, chain, belt, buckle
  buildDoomLimbs(rig);      // Arm_L / Arm_R / Leg_L / Leg_R: plate armor, gauntlets, sabatons
  buildDoomCloth(rig);      // Garment_Dynamic: cowl folds, cape yoke, couch drapes, multi-chain cloak + tabard
  attachDoomSockets(rig);   // VFX_Sockets: palm emitters + additive glow sprites

  rig.viewmodel = buildDoomViewmodel(rig); // 1P Hands / Gauntlets Pass: both steel gauntlets, emerald palms

  rig.heroInfo = {
    id: 'doom',
    prompt: 1,
    name: 'Doctor Doom (Victor Von Doom)',
    height: DOOM_HEIGHT,
    headUnit: DOOM_HEIGHT / 8,
    hemWidth: 0.95,
    hemY: 0.06,
    cloakChains: rig.clothChains.filter((c) => c.name.startsWith('cape_')).length,
    tabardChains: rig.clothChains.filter((c) => c.name.startsWith('tabard_')).length,
  };
  return rig;
}

export { getViewmodelRig };
