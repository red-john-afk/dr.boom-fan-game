// 3d-shooter/src/character/spiderman_andrew.js
// Prompt 3 hero: 3. SPIDER-MAN — Andrew Garfield (The Amazing Spider-Man 2 suit, unarmed showcase).
// 1.79 m (7.8 H, 1 H = 0.22949 m), Hips root at Y 0.9487 m. Noticeably taller, leaner and longer-limbed than
// Tom Holland (+0.06 m): longer forearms and fingers, narrow hips, taller sculpted skull with a sharper jawline.
// Built on the shared unarmed pipeline: MAER basketball micro-dimple crimson / cobalt fabric, Half-Lambert +
// HDR IBL character shader with clearcoat sheen on silver mesh lenses, physically extruded TubeGeometry 3D
// gunmetal webbing, ExtrudeGeometry emblems, F5 camera rig, AnimGraph 2, Friend/Foe Fresnel and hitgroups.
// ZERO guns, zero firearms, zero holsters, zero weapon grips.
// Modular contract exports: buildHead(), buildTorso(), buildLimbs(), buildDynamicCloth(), attachVFXSockets(),
//                           getHitgroups(), getViewmodelRig().

import { createCharacterRig, getViewmodelRig } from './characterBase.js';
import {
  ANDREW_MATERIALS, ANDREW_HEIGHT, ANDREW_HEAD_UNIT, ANDREW_HIPS_Y, andrewHitgroups,
} from './spiderman_andrew.prims.js';
import { buildAndrewHead } from './spiderman_andrew.head.js';
import { buildAndrewTorso } from './spiderman_andrew.torso.js';
import { buildAndrewLimbs } from './spiderman_andrew.limbs.js';
import { buildAndrewCloth, attachAndrewSockets } from './spiderman_andrew.cloth.js';
import { buildAndrewViewmodel } from './spiderman_andrew.rigs.js';

// Signature AnimGraph 2 hooks (unarmed, long-limbed acrobat):
//  - loose taller acrobatic idle (upright spine sway, slow weight shift, relaxed open arms)
//  - graceful long strides (wider swing amplitude, longer cycle distance, lower footfall weight)
//  - expressive open-palm web-flick / arm swing pose on Power / Cast
//  - mid-air leg tuck (acroJump + acroTuck) and compressed landing absorb
//  - counter-strafe crouch dip (pelvis dip solved by the grounded two-bone Foot IK)
export const ANDREW_ANIM_STYLE = Object.freeze({
  strideAmpScale: 1.12,
  cycleDistScale: 1.10,
  weightDrop: 0.78,
  turnThresholdDeg: 58,
  dynamicTurnStep: 56,
  turnStepBoost: 1.30,
  hopShuffle: true,
  lowStance: 0.26,
  looseIdle: 1.0,
  acroJump: true,
  acroTuck: 1.12,
  dipGain: 1.55,
  dipCrouch: 1.0,
  webShooter: true,
  webSwing: 1.0,
});

export function buildHead(rig) { buildAndrewHead(rig); }
export function buildTorso(rig) { buildAndrewTorso(rig); }
export function buildLimbs(rig) { buildAndrewLimbs(rig); }
export function buildDynamicCloth(rig) { buildAndrewCloth(rig); }
export function attachVFXSockets(rig) { attachAndrewSockets(rig); }
export function getHitgroups(rig, out = []) { return andrewHitgroups(rig, out); }
export { getViewmodelRig };

export function createSpiderManAndrew(opts = {}) {
  const H = ANDREW_HEIGHT;
  const rig = createCharacterRig({
    id: 'spiderman_andrew',
    name: 'Spider-Man (Andrew Garfield)',
    height: H,
    faction: opts.faction || 'ENEMY',
    materialDefs: ANDREW_MATERIALS,
    profile: opts.profile || 'menu_showcase',
    // Tall, lean, long-limbed TASM2 frame:
    //  hips 0.53 H = 0.9487 m, hip joints 0.520 H = 0.9308 m, thigh + shin + ankle = 0.520 H -> soles at Y = 0.
    //  shoulder joints +/-0.0905 H = +/-0.162 m, shoulders ~1.459 m; eye pivot 0.891 H = 1.595 m.
    dimsOverride: {
      shoulderX: 0.0905 * H,
      eyeHeight: 0.891 * H,
      hipX: 0.051 * H,
      hipDropY: -0.010 * H,
      upperArmLen: 0.172 * H,
      forearmLen: 0.170 * H,
      handLen: 0.056 * H,
      thighLen: 0.248 * H,
      shinLen: 0.236 * H,
      ankleRest: 0.036 * H,
    },
    hitgroups: andrewHitgroups,
    animStyle: ANDREW_ANIM_STYLE,
  });

  buildHead(rig);            // Head_Group: tall cranium, oversized tear-drop lenses, 3D gunmetal mask webbing
  buildTorso(rig);           // Torso_Group / Neck / Spine / Hips: crimson+cobalt panels, 3D webbing, emblems, V belt
  buildLimbs(rig);           // Arm_L/R, Leg_L/R: long limbs, red glove cuffs, 3D webbing, boots
  buildDynamicCloth(rig);    // Garment_Dynamic hook: empty (skin-tight suit, zero cloth chains)
  attachVFXSockets(rig);     // VFX_Sockets: flush Socket_WebNozzle_L / _R at the inner wrists

  rig.viewmodel = buildAndrewViewmodel(rig); // 1P Hands / Gauntlets Pass: long red gloves + gunmetal 3D webbing

  rig.heroInfo = {
    id: 'spiderman_andrew',
    prompt: 3,
    name: 'Spider-Man (Andrew Garfield)',
    height: H,
    headUnit: ANDREW_HEAD_UNIT,
    hipsY: ANDREW_HIPS_Y,
    shoulderSpan: 0.436,
    waistWidth: 0.260,
    eyeHeight: 0.891 * H,
    compareHero: 'spiderman', // registry key of Tom Holland (Prompt 2) for the side-by-side silhouette toggle
  };
  return rig;
}
