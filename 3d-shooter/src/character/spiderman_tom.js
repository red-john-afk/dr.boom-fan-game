// 3d-shooter/src/character/spiderman_tom.js
// Prompt 2 hero: 2. SPIDER-MAN — Tom Holland (MCU Integrated / Classic Red-and-Blue).
// 1.73 m (7.5 H, 1 H = 0.2307 m), Hips root at Y 0.917 m. Compact, agile, gymnastic silhouette:
// lean 0.27 m waist, crisp deltoid caps, springy athletic quads, zero bulky mass.
// Built on the Prompt 0 shared pipeline: MAER textures, Half-Lambert + HDR IBL character shader,
// F5 camera rig, AnimGraph 2, stencil Friend/Foe Fresnel rim and authoritative hitgroups.
// Modular contract: buildHead(), buildTorso(), buildLimbs(), buildDynamicCloth(), attachVFXSockets(),
//                   getHitgroups(), getViewmodelRig().

import { createCharacterRig, getViewmodelRig } from './characterBase.js';
import { SPIDER_MATERIALS, SPIDER_HEIGHT, spiderHitgroups } from './spiderman_tom.prims.js';
import { buildSpiderHead } from './spiderman_tom.head.js';
import { buildSpiderTorso } from './spiderman_tom.torso.js';
import { buildSpiderLimbs } from './spiderman_tom.limbs.js';
import { buildSpiderCloth, attachSpiderSockets } from './spiderman_tom.cloth.js';
import { buildSpiderViewmodel } from './spiderman_tom.rigs.js';

// Signature AnimGraph 2 hooks (unarmed: athletic fists / open web-cast hands + wrist web-shooters):
//  - springy low-center-of-gravity 8-way crouch/run stance (knees coiled, torso angled forward)
//  - rapid turn-in-place hop-shuffle past 60 deg
//  - sharp acrobatic jump knee-tuck + compressed landing shock absorb
//  - snappy counter-strafe crouch dip
//  - wrist-flick web-cast recoil + automatic brief eyeSquint impulse (0.0 -> 0.75 -> 0.25)
export const SPIDER_ANIM_STYLE = Object.freeze({
  strideAmpScale: 1.05,
  cycleDistScale: 0.96,
  weightDrop: 0.85,
  turnThresholdDeg: 60,
  dynamicTurnStep: 58,
  turnStepBoost: 1.35,
  hopShuffle: true,
  lowStance: 1.0,
  acroJump: true,
  dipGain: 1.45,
  webShooter: true,
});

export function createSpiderManTom(opts = {}) {
  const rig = createCharacterRig({
    id: 'spiderman_tom',
    name: 'Spider-Man (Tom Holland)',
    height: SPIDER_HEIGHT,
    faction: opts.faction || 'ENEMY',
    materialDefs: SPIDER_MATERIALS,
    profile: opts.profile || 'menu_showcase',
    // Compact gymnast frame: shoulder joints 0.088 H (0.1522 m) => deltoid line ~0.40 m; eye pivot 0.888 H.
    dimsOverride: { shoulderX: 0.088 * SPIDER_HEIGHT, eyeHeight: 0.888 * SPIDER_HEIGHT },
    hitgroups: spiderHitgroups,
    animStyle: SPIDER_ANIM_STYLE,
  });

  buildSpiderHead(rig);      // Head_Group: red mask, flush webbing, mechanical lens shutters + eyeSquint
  buildSpiderTorso(rig);     // Torso_Group / Neck / Spine / Hips: colour blocking, webbing, emblems
  buildSpiderLimbs(rig);     // Arm_L/R, Leg_L/R: suit sleeves, wrist web-shooter cuffs, athletic fists, boots
  buildSpiderCloth(rig);     // Garment_Dynamic hook: empty (no cloth chains)
  attachSpiderSockets(rig);  // VFX_Sockets: Socket_WebNozzle_L / _R

  rig.viewmodel = buildSpiderViewmodel(rig); // 1P Hands / Gauntlets Pass: both red gloves + web-shooters

  rig.heroInfo = {
    id: 'spiderman',
    prompt: 2,
    name: 'Spider-Man (Tom Holland)',
    height: SPIDER_HEIGHT,
    headUnit: SPIDER_HEIGHT / 7.5,
    shoulderSpan: 0.40,
    waistWidth: 0.27,
    eyeSquintHook: true,
  };
  return rig;
}

export { getViewmodelRig };
