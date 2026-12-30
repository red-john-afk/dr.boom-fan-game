// 3d-shooter/src/core/animGraph.js
// Shared layered AnimGraph 2 controller (bottom-to-top evaluation), UNARMED superhero showcase:
//   1. Base locomotion (lower body + relaxed arms)  2. Unarmed upper-body ability layer (masked above Spine1)
//   3. Procedural additive layer  4. Final IK pass (two-bone foot grounding)
//   5. Deterministic ragdoll handoff (garments stay attached and slump to the floor)
// Completely decoupled from physics: reads velocity / onGround / crouchBlend / abilityState / aimPitch / aimYaw.

import * as THREE from 'three';
import { clamp, clamp01, sstep, mix, wrapPi } from './textures.js';

const D2R = Math.PI / 180;
const DOWN = new THREE.Vector3(0, -1, 0);
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3(), _v6 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion();
const _e1 = new THREE.Euler();

// Upper-body arm poses (degrees, XYZ). All poses are unarmed: bare hands, gauntlets, fists.
const ARM_POSE_BONES = ['Shoulder_R', 'Shoulder_L', 'UpperArm_R', 'Forearm_R', 'Hand_R', 'UpperArm_L', 'Forearm_L', 'Hand_L'];

export const UNARMED_POSES = Object.freeze({
  // relaxed athletic idle: arms low, elbows softly bent, hands loose
  idle: Object.freeze({
    Shoulder_L: [0, 2, 3], Shoulder_R: [0, -2, -3],
    UpperArm_L: [9, 5, 7], UpperArm_R: [9, -5, -7],
    Forearm_L: [-24, 0, 0], Forearm_R: [-24, 0, 0],
    Hand_L: [0, 0, 0], Hand_R: [0, 0, 0],
  }),
  // guard: forearms up, fists in front of the chest
  guard: Object.freeze({
    Shoulder_L: [0, 6, 4], Shoulder_R: [0, -6, -4],
    UpperArm_L: [-52, 16, 10], UpperArm_R: [-52, -16, -10],
    Forearm_L: [-98, 0, -8], Forearm_R: [-98, 0, 8],
    Hand_L: [-10, 0, 0], Hand_R: [-10, 0, 0],
  }),
  // power / cast: right palm thrust forward, left hand supporting
  cast: Object.freeze({
    Shoulder_L: [0, 4, 2], Shoulder_R: [0, -8, -6],
    UpperArm_L: [-38, 14, 8], UpperArm_R: [-84, -10, -4],
    Forearm_L: [-76, 0, -6], Forearm_R: [-8, 0, 0],
    Hand_L: [0, 0, 0], Hand_R: [-48, 0, 0],
  }),
  // strike combo: jab (right straight), hook (left), upper (right rising)
  jab: Object.freeze({
    Shoulder_L: [0, 6, 4], Shoulder_R: [0, -10, -6],
    UpperArm_L: [-46, 14, 8], UpperArm_R: [-90, -8, -2],
    Forearm_L: [-92, 0, -8], Forearm_R: [-6, 0, 0],
    Hand_L: [-10, 0, 0], Hand_R: [0, 0, 0],
  }),
  hook: Object.freeze({
    Shoulder_L: [0, 12, 6], Shoulder_R: [0, -6, -4],
    UpperArm_L: [-72, 52, 24], UpperArm_R: [-46, -14, -10],
    Forearm_L: [-80, -28, 0], Forearm_R: [-94, 0, 8],
    Hand_L: [-12, 0, 0], Hand_R: [-10, 0, 0],
  }),
  upper: Object.freeze({
    Shoulder_L: [0, 6, 4], Shoulder_R: [0, -8, -8],
    UpperArm_L: [-44, 14, 8], UpperArm_R: [-58, -8, -6],
    Forearm_L: [-90, 0, -8], Forearm_R: [-122, 0, 0],
    Hand_L: [-10, 0, 0], Hand_R: [-14, 0, 0],
  }),
  // inspect / emote: right hand raised to the chin, head tilted
  emote: Object.freeze({
    Shoulder_L: [0, 2, 2], Shoulder_R: [0, -10, -10],
    UpperArm_L: [8, 5, 6], UpperArm_R: [-54, -22, -20],
    Forearm_L: [-26, 0, 0], Forearm_R: [-130, 0, 12],
    Hand_L: [0, 0, 0], Hand_R: [-18, 0, 0],
  }),
  // dash: arms swept back, chest forward
  dash: Object.freeze({
    Shoulder_L: [0, -2, 0], Shoulder_R: [0, 2, 0],
    UpperArm_L: [36, 6, 8], UpperArm_R: [36, -6, -8],
    Forearm_L: [-18, 0, 0], Forearm_R: [-18, 0, 0],
    Hand_L: [0, 0, 0], Hand_R: [0, 0, 0],
  }),
});

// Massive bruiser (Hulk) unarmed poses: roaring chest-out power stance + heavy double-fist melee combo.
// Same convention: X negative = limb raised forward, +Z on the left arm = abduct outward (mirrored on the right).
export const HULK_POSES = Object.freeze({
  // wide roaring chest-out power pose: arms flared wide, elbows bent, fists clenched, shoulders pulled back
  roar: Object.freeze({
    Shoulder_L: [0, 4, 10], Shoulder_R: [0, -4, -10],
    UpperArm_L: [10, 12, 44], UpperArm_R: [10, -12, -44],
    Forearm_L: [-74, 0, -16], Forearm_R: [-74, 0, 16],
    Hand_L: [-18, 0, 0], Hand_R: [-18, 0, 0],
  }),
  // right-arm hammer smash: overhead wind-up
  smashWind: Object.freeze({
    Shoulder_L: [0, 4, 4], Shoulder_R: [0, -8, -10],
    UpperArm_L: [-34, 10, 14], UpperArm_R: [-152, -8, -16],
    Forearm_L: [-78, 0, -8], Forearm_R: [-66, 0, 0],
    Hand_L: [-10, 0, 0], Hand_R: [-20, 0, 0],
  }),
  // right-arm hammer smash: drive down
  smash: Object.freeze({
    Shoulder_L: [0, 6, 4], Shoulder_R: [0, -4, -10],
    UpperArm_L: [-38, 12, 12], UpperArm_R: [-44, -6, -2],
    Forearm_L: [-74, 0, -8], Forearm_R: [-22, 0, 0],
    Hand_L: [-10, 0, 0], Hand_R: [-24, 0, 0],
  }),
  // double-fist overhead ground slam: both fists raised high
  slamWind: Object.freeze({
    Shoulder_L: [0, 6, 10], Shoulder_R: [0, -6, -10],
    UpperArm_L: [-154, 8, 12], UpperArm_R: [-154, -8, -12],
    Forearm_L: [-54, 0, -8], Forearm_R: [-54, 0, 8],
    Hand_L: [-22, 0, 0], Hand_R: [-22, 0, 0],
  }),
  // double-fist overhead ground slam: both fists hammered down in front
  slam: Object.freeze({
    Shoulder_L: [0, 8, -4], Shoulder_R: [0, -8, 4],
    UpperArm_L: [-42, 8, -4], UpperArm_R: [-42, -8, 4],
    Forearm_L: [-18, 0, -4], Forearm_R: [-18, 0, 4],
    Hand_L: [-16, 0, 0], Hand_R: [-16, 0, 0],
  }),
  // huge rising uppercut: right fist drives up, left fist guards the ribs
  upper: Object.freeze({
    Shoulder_L: [0, 6, 4], Shoulder_R: [0, 4, -10],
    UpperArm_L: [-40, 12, 10], UpperArm_R: [-150, -12, -10],
    Forearm_L: [-88, 0, -8], Forearm_R: [-14, 0, 0],
    Hand_L: [-10, 0, 0], Hand_R: [-24, 0, 0],
  }),
});

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeInOut = (t) => t * t * (3 - 2 * t);
// smooth rise / hold / settle envelope: 0 at p=0 and p=1, 1 in the middle
const pulse = (p) => sstep(0.0, 0.16, p) * (1 - sstep(0.62, 1.0, p));

export function createAnimGraph(rig, opts = {}) {
  const dims = rig.dims;
  const H = dims.height;
  const bones = rig.bones;
  // Optional per-hero style overrides (rig.animStyle). Defaults reproduce the Prompt 0 mannequin exactly.
  const style = Object.assign({
    strideAmpScale: 1,      // gait swing amplitude multiplier (heavy commanding stride)
    cycleDistScale: 1,      // metres per stride cycle multiplier (longer stride)
    weightDrop: 1,          // heavy footfall pelvis drop + bob weight
    turnThresholdDeg: 60,   // turn-in-place shuffle trigger angle
    breatheShoulder: 0,     // subtle breathing shoulder rise (degrees)
    uprightIdle: 0,         // majestic upright idle correction (degrees)
    dipGain: 1,             // counter-strafe head dip gain
    castKick: false,        // palm-forward power projection kick pose
    castKickGain: 1,
    capeKick: 0,            // cloth impulse on power cast (opposite push direction flare)
    capeWhip: 0,            // cloth impulse on counter-strafe reversal
    dynamicTurnStep: 65,    // step threshold used by the dramatic turn-in-place
    turnStepBoost: 1,
    hopShuffle: false,      // rapid turn-in-place hop-shuffle with vertical bounce
    lowStance: 0,           // springy low-center-of-gravity stance (coiled knees, forward torso)
    acroJump: false,        // acrobatic jump knee-tuck + compressed landing shock absorb
    acroTuck: 1,            // mid-air knee-tuck amplitude multiplier
    looseIdle: 0,           // loose taller athletic idle (upright spine sway, relaxed open arms)
    dipCrouch: 0,           // counter-strafe crouch dip (pelvis drop handled by foot IK)
    webSwing: 0,            // expressive open-palm web-flick / arm swing on cast
    webShooter: false,      // wrist-flick web-cast recoil + eyeSquint impulse (0.0 -> 0.75 -> 0.25)
    // Prompt 4 — massive bruiser (Hulk) hooks. All default off, so earlier heroes are unchanged.
    hunch: 0,               // hunched combat stance flag (scaled by rig.postureHunch: 0 upright .. 1 hunched)
    hunchDrop: 0.16,        // pelvis drop at full hunch (metres)
    hunchBend: 34,          // forward spine fold at full hunch (degrees)
    hunchAbduct: 7,         // wide knee stance at full hunch (degrees)
    heavyStride: 0,         // ground-shaking weight-roll stride (lateral hip roll + torso / shoulder sway)
    massiveBreathe: 0,      // huge slow breathing shoulder heave
    landSquash: 0,          // deep landing squash on touchdown
    roarPower: 0,           // wide roaring chest-out power pose instead of the palm thrust
    hulkSlam: 0,            // heavy hammer smash / double-fist ground slam / uppercut melee combo
    roarSnarl: 0,           // snarlIntensity flare on cast / melee (calls rig.applySnarl)
    clothColliderScale: 1,  // scales leg / torso cloth deflector radii for bigger bodies
  }, rig.animStyle || {});
  const restPos = new Map();
  const restQuat = new Map();
  for (const name of Object.keys(bones)) {
    restPos.set(name, bones[name].position.clone());
    restQuat.set(name, bones[name].quaternion.clone());
  }

  const RAGDOLL_CHUNKS = [
    { name: 'Hips', bone: 'Hips', r: 0.16 },
    { name: 'Head', bone: 'Head', r: 0.11 },
    { name: 'UpperArm_L', bone: 'UpperArm_L', r: 0.055 },
    { name: 'Forearm_L', bone: 'Forearm_L', r: 0.05 },
    { name: 'UpperArm_R', bone: 'UpperArm_R', r: 0.055 },
    { name: 'Forearm_R', bone: 'Forearm_R', r: 0.05 },
    { name: 'UpperLeg_L', bone: 'UpperLeg_L', r: 0.065 },
    { name: 'LowerLeg_L', bone: 'LowerLeg_L', r: 0.06 },
    { name: 'UpperLeg_R', bone: 'UpperLeg_R', r: 0.065 },
    { name: 'LowerLeg_R', bone: 'LowerLeg_R', r: 0.06 },
  ];

  const S = {
    time: 0,
    bodyYaw: opts.initialYaw || 0,
    phase: 0,
    moveBlend: 0,
    runBlend: 0,
    crouchBlend: 0,
    airTime: 0,
    airCrouch: 0,
    landT: 0,
    wasGrounded: true,
    shuffle: 0,
    shufflePhase: 0,
    shuffleDir: 1,
    kick: 0,
    dip: 0,
    dipVel: 0,
    prevStrafe: 0,
    flinchP: 0, flinchPV: 0, flinchR: 0, flinchRV: 0,
    pelvisDrop: 0,
    aimPitchSmooth: 0,
    strafeVel: 0,
    ragdolled: false,
    ragdollChunks: [],
    ragdollSeed: 0,
    ragdollTime: 0,
    seenCastSeq: 0,
    castT: 0,
    castSide: 'R',
    eyeImpulse: 0,
    eyeImpulsePhase: 0,
    eyeImpulseT: 0,
    snarlFlare: 0,
    hulkDropSmooth: 0,
    groundY: 0,
  };

  // Cloth colliders (leg capsules) exposed for the cloth solver.
  const clothColliders = [
    { a: [0, 0, 0], b: [0, 0, 0], r: 0.11 },
    { a: [0, 0, 0], b: [0, 0, 0], r: 0.11 },
    { a: [0, 0, 0], b: [0, 0, 0], r: 0.19 }, // torso
  ];

  function updateClothColliders() {
    const cs = style.clothColliderScale || 1;
    clothColliders[0].r = 0.11 * cs; clothColliders[1].r = 0.11 * cs; clothColliders[2].r = 0.19 * cs;
    rig.root.updateWorldMatrix(true, false);
    const l1 = bones.UpperLeg_L.getWorldPosition(_v1), l2 = bones.LowerLeg_L.getWorldPosition(_v2);
    clothColliders[0].a[0] = l1.x; clothColliders[0].a[1] = l1.y; clothColliders[0].a[2] = l1.z;
    clothColliders[0].b[0] = l2.x; clothColliders[0].b[1] = l2.y; clothColliders[0].b[2] = l2.z;
    const r1 = bones.UpperLeg_R.getWorldPosition(_v1), r2 = bones.LowerLeg_R.getWorldPosition(_v2);
    clothColliders[1].a[0] = r1.x; clothColliders[1].a[1] = r1.y; clothColliders[1].a[2] = r1.z;
    clothColliders[1].b[0] = r2.x; clothColliders[1].b[1] = r2.y; clothColliders[1].b[2] = r2.z;
    const c1 = bones.Spine1.getWorldPosition(_v1), c2 = bones.Hips.getWorldPosition(_v2);
    clothColliders[2].a[0] = c1.x; clothColliders[2].a[1] = c1.y; clothColliders[2].a[2] = c1.z;
    clothColliders[2].b[0] = c2.x; clothColliders[2].b[1] = c2.y; clothColliders[2].b[2] = c2.z;
  }

  // ---------------------------------------------------------------------------
  // Two-bone analytic IK. Rest direction of solved bones is local -Y.
  // Returns world quaternions for the upper and lower bone.
  // ---------------------------------------------------------------------------
  function solveTwoBone(upperPos, targetWorld, poleWorld, L1, L2, outUpperQ, outLowerQ) {
    _v1.copy(targetWorld).sub(upperPos); // P->T
    let dist = _v1.length();
    if (dist < 1e-4) { _v1.set(0, -1, 0); dist = 1e-4; }
    _v2.copy(_v1).multiplyScalar(1 / dist); // dir
    const maxReach = (L1 + L2) * 0.998;
    const clampedDist = clamp(dist, Math.abs(L1 - L2) + 0.01, maxReach);
    // pole projected perpendicular to dir
    _v3.copy(poleWorld).addScaledVector(_v2, -poleWorld.dot(_v2));
    if (_v3.lengthSq() < 1e-8) { _v3.set(0, -1, 0).addScaledVector(_v2, _v2.y); }
    _v3.normalize();
    const cosA = clamp((L1 * L1 + clampedDist * clampedDist - L2 * L2) / (2 * L1 * clampedDist), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    // knee / elbow position
    _v4.copy(upperPos).addScaledVector(_v2, cosA * L1).addScaledVector(_v3, sinA * L1);
    _v5.copy(upperPos).addScaledVector(_v2, clampedDist); // effective end
    _v1.copy(_v4).sub(upperPos).normalize(); // upper dir
    _v2.copy(_v5).sub(_v4).normalize(); // lower dir
    outUpperQ.setFromUnitVectors(DOWN, _v1);
    outLowerQ.setFromUnitVectors(DOWN, _v2);
    return clampedDist;
  }

  function applyEulers(E) {
    for (const name of Object.keys(bones)) {
      const b = bones[name];
      b.position.copy(restPos.get(name));
      b.quaternion.copy(restQuat.get(name));
      const e = E[name];
      if (e && (e[0] || e[1] || e[2])) {
        _e1.set(e[0] * D2R, e[1] * D2R, e[2] * D2R, 'XYZ');
        _q1.setFromEuler(_e1);
        b.quaternion.multiply(_q1);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Additive impulses (called by ability events / viewer)
  // ---------------------------------------------------------------------------
  function applyCastKick(strength = 1) {
    S.kick = Math.min(2.6, S.kick + strength);
  }
  function applyFlinch(dirWorld, strength = 1) {
    // clamp directional head flinch so the head never whips around
    const yaw = S.bodyYaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const lf = dirWorld.x * fx + dirWorld.z * fz;
    const lr = dirWorld.x * rx + dirWorld.z * rz;
    S.flinchPV += clamp(-lf * 26 * strength, -12, 12);
    S.flinchRV += clamp(lr * 26 * strength, -12, 12);
  }
  function notifyHitImpulse() { /* hook: external impact impulse on body */ }

  // ---------------------------------------------------------------------------
  // Ragdoll handoff
  // ---------------------------------------------------------------------------
  function triggerRagdoll({ impulse = new THREE.Vector3(1, 0.4, -1), point = null, seed = 1, groundY = 0 } = {}) {
    if (S.ragdolled) return;
    rig.root.updateWorldMatrix(true, true);
    const rng = mulberry32((seed + 1) >>> 0); // deterministic +1 tick seed
    S.ragdollSeed = (seed + 1) >>> 0;
    S.ragdollTime = 0;
    S.ragdolled = true;
    rig.setRagdoll(true);
    // Garments stay attached: cloth chains are anchored to the live skeleton (Hips chunk + torso), so the
    // cloak / cape / tabard / hair slump and drop to the ground with the torso instead of being hidden.
    rig.root.updateMatrixWorld(true);

    const invRootQ = rig.root.getWorldQuaternion(_q1).invert();
    void invRootQ;
    const impDir = impulse.clone();
    const impLen = impDir.length() || 1;
    impDir.multiplyScalar(1 / impLen);
    const impStrength = Math.min(8.5, 2.2 + impLen * 0.85);
    const hitPoint = point ? point.clone() : bones.Spine1.getWorldPosition(new THREE.Vector3());
    const chunks = [];
    for (const def of RAGDOLL_CHUNKS) {
      const bone = bones[def.bone];
      const worldPos = bone.getWorldPosition(new THREE.Vector3());
      const worldQuat = bone.getWorldQuaternion(new THREE.Quaternion());
      const parent = bone.parent;
      const localPos = bone.position.clone();
      const localQuat = bone.quaternion.clone();
      const inheritVel = getBoneVelocity(def.bone);
      const offset = worldPos.clone().sub(hitPoint);
      const distF = 1 / (1 + offset.length() * 1.6);
      const vel = inheritVel.addScaledVector(impDir, impStrength * (0.55 + 0.75 * distF));
      vel.x += (rng() - 0.5) * 1.4; vel.y += 0.4 + rng() * 1.0; vel.z += (rng() - 0.5) * 1.4;
      const angVel = new THREE.Vector3(
        (rng() - 0.5) * 9 + (offset.z * impDir.y - offset.y * impDir.z) * 4,
        (rng() - 0.5) * 9,
        (rng() - 0.5) * 9 + (offset.x * impDir.y - offset.y * impDir.x) * 4,
      );
      rig.root.attach(bone); // keep world transform
      chunks.push({
        def, bone, parent, localPos, localQuat,
        worldPos, worldQuat, vel, angVel,
        r: def.r * (H / 1.8),
      });
    }
    rig.root.updateMatrixWorld(true);
    // convert simulated state into rig.root-local space
    for (const c of chunks) {
      c.worldPos.copy(c.bone.getWorldPosition(new THREE.Vector3()));
      c.worldQuat.copy(c.bone.getWorldQuaternion(new THREE.Quaternion()));
    }
    S.ragdollChunks = chunks;
    S.ragdollRootPos = rig.root.getWorldPosition(new THREE.Vector3());
    S.ragdollRootQuatInv = rig.root.getWorldQuaternion(new THREE.Quaternion()).invert();
  }

  function stepRagdoll(dt) {
    const groundY = S.ragdollRootPos.y; // root sits at ground height
    S.ragdollTime += dt;
    for (const c of S.ragdollChunks) {
      c.vel.y -= 15.0 * dt;
      c.worldPos.addScaledVector(c.vel, dt);
      const minY = groundY + c.r;
      if (c.worldPos.y < minY) {
        c.worldPos.y = minY;
        if (c.vel.y < 0) c.vel.y = -c.vel.y * 0.18;
        c.vel.x *= 0.62; c.vel.z *= 0.62;
        c.angVel.multiplyScalar(0.72);
      }
      const w = c.angVel.length();
      if (w > 1e-4) {
        _q1.setFromAxisAngle(_v1.copy(c.angVel).multiplyScalar(1 / w), w * dt);
        c.worldQuat.premultiply(_q1).normalize();
      }
      c.angVel.multiplyScalar(Math.exp(-dt * 0.7));
      // write into rig.root local space
      _v2.copy(c.worldPos).sub(S.ragdollRootPos).applyQuaternion(S.ragdollRootQuatInv);
      c.bone.position.copy(_v2);
      c.bone.quaternion.copy(S.ragdollRootQuatInv).multiply(c.worldQuat);
    }
    rig.root.updateMatrixWorld(true);
    // keep the cloth deflectors on the collapsed ragdolled limbs / torso so the cape drapes over them
    updateClothColliders();
  }

  function restoreFromRagdoll() {
    if (!S.ragdolled) return;
    for (const c of S.ragdollChunks) {
      c.parent.add(c.bone);
      c.bone.position.copy(c.localPos);
      c.bone.quaternion.copy(c.localQuat);
    }
    S.ragdollChunks = [];
    S.ragdolled = false;
    rig.setRagdoll(false);
    S.kick = 0; S.dip = 0; S.dipVel = 0; S.flinchP = 0; S.flinchR = 0; S.flinchPV = 0; S.flinchRV = 0;
    S.pelvisDrop = 0; S.phase = 0; S.moveBlend = 0; S.landT = 0;
    rig.root.updateMatrixWorld(true);
    if (rig.cloth) rig.cloth.reset();
  }

  // ---------------------------------------------------------------------------
  // Main update
  // ---------------------------------------------------------------------------
  const E = {};
  for (const name of Object.keys(bones)) E[name] = [0, 0, 0];
  const addE = (name, x, y, z) => { const e = E[name]; if (!e) return; e[0] += x; e[1] += y; e[2] += z; };

  // Upper-body pose scratch: target eulers (degrees) + damped current pose.
  const POSE_T = {};
  const POSE_C = {};
  for (const b of ARM_POSE_BONES) { POSE_T[b] = [0, 0, 0]; POSE_C[b] = [0, 0, 0]; }
  function poseReset() {
    for (const b of ARM_POSE_BONES) {
      const base = UNARMED_POSES.idle[b];
      POSE_T[b][0] = base[0]; POSE_T[b][1] = base[1]; POSE_T[b][2] = base[2];
    }
  }
  function poseAddDelta(pose, weight) {
    if (weight <= 0.0001) return;
    for (const b of ARM_POSE_BONES) {
      const base = UNARMED_POSES.idle[b], p = pose[b], t = POSE_T[b];
      t[0] += (p[0] - base[0]) * weight;
      t[1] += (p[1] - base[1]) * weight;
      t[2] += (p[2] - base[2]) * weight;
    }
  }

  function update(dt, input) {
    dt = Math.min(dt, 0.05);
    S.time += dt;
    if (S.ragdolled) { stepRagdoll(dt); return; }

    const ws = input.ability; // unarmed abilityState (may be null in headless checks)
    const vel = input.vel || _v1.set(0, 0, 0);
    const aimYaw = input.aimYaw || 0;
    const aimPitch = clamp(input.aimPitch || 0, -89, 89);
    const onGround = input.onGround !== false;
    const crouchTarget = clamp01(input.crouchBlend || 0);
    const spin = input.spinOffset || 0;
    const groundHeightAt = input.groundHeightAt || (() => 0);

    // --- body yaw (turns toward aim) + turn-in-place shuffle trigger -------------
    const yawDelta = wrapPi(aimYaw - S.bodyYaw);
    const maxTurn = 780 * D2R * dt;
    S.bodyYaw += clamp(yawDelta, -maxTurn, maxTurn);
    const speed = Math.hypot(vel.x, vel.z);
    const remainingYaw = wrapPi(aimYaw - S.bodyYaw);
    const turnThreshold = (Math.abs(remainingYaw) > style.dynamicTurnStep * D2R && style.turnThresholdDeg > 60)
      ? style.dynamicTurnStep : style.turnThresholdDeg;
    const wantShuffle = speed < 0.35 && Math.abs(remainingYaw) > turnThreshold * D2R;
    if (wantShuffle) {
      S.shuffle = Math.min(1, S.shuffle + dt * 9 * style.turnStepBoost);
      S.shuffleDir = remainingYaw > 0 ? 1 : -1;
      S.shufflePhase += dt * (7.5 + Math.abs(remainingYaw) * 2.2) * style.turnStepBoost;
    } else {
      S.shuffle = Math.max(0, S.shuffle - dt * 7);
    }

    // --- local movement coordinates ---------------------------------------------
    const fy = Math.sin(S.bodyYaw), fz = Math.cos(S.bodyYaw);
    const ry = -Math.cos(S.bodyYaw), rz = Math.sin(S.bodyYaw);
    const localF = vel.x * fy + vel.z * fz;
    const localR = vel.x * ry + vel.z * rz;
    S.strafeVel = localR;
    const maxRun = Math.max(1, input.runMaxSpeed || 6.35);
    const speedT = clamp01(speed / maxRun);
    const movingTarget = speed > 0.14 && onGround ? 1 : 0;
    S.moveBlend += (movingTarget - S.moveBlend) * Math.min(1, dt * 10);
    S.runBlend += (sstep(0.38, 0.82, speedT) - S.runBlend) * Math.min(1, dt * 8);
    S.crouchBlend += (crouchTarget - S.crouchBlend) * Math.min(1, dt * 12);

    // --- 8-directional blend space (raised cosine weights over 8 sectors) --------
    let wFwd = 0, wSide = 0;
    if (speed > 0.02) {
      const localAngle = Math.atan2(localR, localF);
      let wsum = 0;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        let diff = localAngle - a; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const w = Math.max(0, Math.cos(diff));
        wFwd += w * Math.cos(a); wSide += w * Math.sin(a); wsum += w;
      }
      if (wsum > 0) { wFwd /= wsum; wSide /= wsum; }
    }

    // Stride phase advances with travelled distance (decoupled from tick rate).
    const dirActivity = clamp01(Math.hypot(wFwd, wSide) * 1.15);
    if (onGround && S.moveBlend > 0.02) {
      const cycleDist = mix(1.25, 2.65, S.runBlend) * (1 - 0.2 * S.crouchBlend) * style.cycleDistScale;
      S.phase += (speed / Math.max(0.2, cycleDist)) * Math.PI * 2 * dt;
    }

    // --- air / landing -----------------------------------------------------------
    if (!onGround) {
      S.airTime += dt;
      if (crouchTarget > 0.5) S.airCrouch = Math.min(1, S.airCrouch + dt * 8);
    } else {
      if (!S.wasGrounded) S.landT = 1;
      S.airTime = 0;
      S.airCrouch = Math.max(0, S.airCrouch - dt * 8);
    }
    S.wasGrounded = onGround;
    S.landT = Math.max(0, S.landT - dt * 5.2);
    const landComp = S.landT * S.landT;

    // --- Massive bruiser helpers (all zero for earlier heroes) --------------------
    const postureHunch = clamp01(rig.postureHunch ?? 1);
    const castP = ws && ws.state.cast.active ? ws.castProgress() : 0;
    const roarEnv = style.roarPower && castP > 0 ? pulse(castP) : 0;
    const hunch = style.hunch ? postureHunch * style.hunch * (1 - 0.62 * roarEnv) * (1 - 0.35 * S.crouchBlend) : 0;
    let hulkSlamDrop = 0; // + pelvis drop / - rise driven by the heavy melee combo
    if (style.hulkSlam && ws && ws.state.strike.active) {
      const sp = ws.strikeProgress();
      const sEnv = Math.pow(Math.sin(clamp01(sp) * Math.PI), 0.72);
      const sk = ws.state.strike.kind;
      if (sk === 'jab') hulkSlamDrop = sEnv * 0.11;
      else if (sk === 'hook') hulkSlamDrop = sEnv * 0.24;
      else hulkSlamDrop = -sEnv * 0.06;
    }
    S.hulkDropSmooth += (hulkSlamDrop - S.hulkDropSmooth) * Math.min(1, dt * 16);

    // --- reset eulers -----------------------------------------------------------
    for (const name of Object.keys(E)) { E[name][0] = 0; E[name][1] = 0; E[name][2] = 0; }

    // ===========================================================================
    // LAYER 1 — BASE LOCOMOTION (Hips, Spine, legs)
    // ===========================================================================
    const hipsDrop = S.crouchBlend * 0.25 * H * 0.78 + landComp * 0.075 * (H / 1.8);
    const bobAmp = S.moveBlend * (0.012 + 0.022 * S.runBlend) * (H / 1.8) * style.weightDrop;
    const bob = -Math.abs(Math.sin(S.phase)) * bobAmp * (0.5 + 0.5 * dirActivity) * speedT;
    const breathe = Math.sin(S.time * 1.6) * 0.004 * (1 - S.runBlend) * (H / 1.8);
    // heavy footfall: extra pelvis drop on each boot plant
    const footfall = -Math.pow(Math.abs(Math.sin(S.phase)), 3) * 0.014 * (style.weightDrop - 1) * S.moveBlend * (H / 1.8) * (0.6 + 0.4 * S.runBlend);
    // hop-shuffle bounce + acrobatic tuck / compressed landing drop
    const hopY = style.hopShuffle ? Math.abs(Math.sin(S.shufflePhase)) * S.shuffle * 0.048 * (H / 1.8) : 0;
    const airPoseAcro = clamp01(S.airTime * 7) * (onGround ? 0 : 1);
    const tuckAcro = 0.55 + 0.45 * S.airCrouch;
    const acroDrop = style.acroJump ? -(landComp * 0.040 + airPoseAcro * tuckAcro * 0.022) * (H / 1.8) : 0;
    const hulkDropY = -(hunch * style.hunchDrop) - S.hulkDropSmooth - (style.landSquash ? Math.min(0.26, landComp * 0.17 * style.landSquash) : 0);
    const hipsOffsetY = -hipsDrop + bob + breathe + footfall + hopY + acroDrop + hulkDropY;

    const amp = mix(20, 41, S.runBlend) * S.moveBlend * dirActivity * (1 - 0.30 * S.crouchBlend) * style.strideAmpScale;
    const kneeAmp = mix(28, 62, S.runBlend) * S.moveBlend * dirActivity * (1 - 0.15 * S.crouchBlend);

    for (let side = 0; side < 2; side++) {
      const left = side === 0;
      const tag = left ? '_L' : '_R';
      const ph = S.phase + (left ? 0 : Math.PI);
      const swing = Math.sin(ph);
      const lift = Math.max(0, Math.cos(ph));
      // FK walk / strafe / run swing
      addE('UpperLeg' + tag, -swing * amp * wFwd, 0, swing * amp * 0.72 * wSide);
      addE('LowerLeg' + tag, lift * kneeAmp + Math.max(0, -swing) * kneeAmp * 0.22, 0, 0);
      addE('Foot' + tag, -lift * kneeAmp * 0.30, 0, 0);

      // turn-in-place shuffle (alternating steps, throttled by S.shuffle)
      const sh = Math.sin(S.shufflePhase + (left ? 0 : Math.PI));
      const shLift = Math.max(0, sh) * S.shuffle;
      addE('UpperLeg' + tag, -sh * 14 * S.shuffle - shLift * 6, S.shuffleDir * sh * 9 * S.shuffle, 0);
      addE('LowerLeg' + tag, shLift * 30, 0, 0);
      if (style.hopShuffle) {
        // rapid turn-in-place hop-shuffle: higher knee lift + toe flick per step
        addE('UpperLeg' + tag, -shLift * 24 + shLift * 6, 0, 0);
        addE('LowerLeg' + tag, shLift * 28, 0, 0);
        addE('Foot' + tag, -shLift * 12, 0, 0);
      }

      // jump takeoff / air hang / in-air crouch
      const airPose = clamp01(S.airTime * 7) * (onGround ? 0 : 1);
      const tuck = 0.55 + 0.45 * S.airCrouch;
      if (left) {
        addE('UpperLeg' + tag, -30 * airPose * tuck, 0, 0);
        addE('LowerLeg' + tag, 54 * airPose * tuck, 0, 0);
      } else {
        addE('UpperLeg' + tag, -12 * airPose * tuck, 0, 0);
        addE('LowerLeg' + tag, 36 * airPose * tuck, 0, 0);
      }
      addE('Foot' + tag, -landComp * 14, 0, 0);
    }

    // Base hips / spine posture
    addE('Hips', (localF / maxRun) * 3.5 + S.crouchBlend * 3.0 + airPoseLean(S) * 2.0, 0, -(localR / maxRun) * 2.5);
    addE('Spine', (localF / maxRun) * 3.0 + S.crouchBlend * 7.0 + landComp * 6.0 + Math.sin(S.phase * 2) * 0.8 * S.moveBlend, -S.shuffleDir * Math.sin(S.shufflePhase) * 4 * S.shuffle, (localR / maxRun) * 1.8);

    function airPoseLean(s) { return clamp01(s.airTime * 7) * (s.wasGrounded ? 0 : 1); }

    // Hero upright idle posture (majestic stance: shoulders back, chin slightly down)
    if (style.uprightIdle) {
      addE('Spine', -style.uprightIdle * 0.75, 0, 0);
      addE('Spine1', -style.uprightIdle * 0.5, 0, 0);
      addE('Neck', style.uprightIdle * 0.35, 0, 0);
      addE('Head', style.uprightIdle * 0.55, 0, 0);
    }

    // Spider-Man springy low-center-of-gravity stance: coiled knees, forward torso, level chin.
    if (style.lowStance) {
      const ls = style.lowStance;
      addE('Hips', 5 * ls, 0, 0);
      addE('Spine', 7 * ls, 0, 0);
      addE('Spine1', 3 * ls, 0, 0);
      addE('Neck', -6 * ls, 0, 0);
      addE('Head', -3 * ls, 0, 0);
      for (const tag of ['_L', '_R']) {
        addE('UpperLeg' + tag, -13 * ls, 0, 0);
        addE('LowerLeg' + tag, 25 * ls, 0, 0);
        addE('Foot' + tag, -9 * ls, 0, 0);
      }
    }

    // Loose taller athletic idle: slow weight shift, upright spine, small head drift (long-limbed heroes).
    if (style.looseIdle) {
      const li = style.looseIdle;
      const idleW = 1 - S.moveBlend;
      const sway = Math.sin(S.time * 0.85), sway2 = Math.sin(S.time * 0.55 + 0.8);
      addE('Hips', 1.1 * li, 0, sway * 0.9 * li * idleW);
      addE('Spine', -2.4 * li, sway2 * 1.1 * li * (1 - S.runBlend), sway * 1.6 * li * idleW);
      addE('Spine1', -1.6 * li, 0, sway * 1.1 * li * (1 - S.runBlend));
      addE('Neck', 2.2 * li, -sway2 * 1.2 * li * idleW, -sway * 0.8 * li * idleW);
      addE('Head', 1.0 * li + Math.sin(S.time * 1.6) * 0.7 * li, Math.sin(S.time * 0.42) * 2.6 * li * idleW, 0);
    }

    // Massive hunched combat stance: deep forward fold, head pushed forward but level, wide knees.
    // The pelvis drop above is solved by the foot IK, so both feet stay planted flat.
    if (hunch > 0.001) {
      addE('Hips', 5 * hunch, 0, 0);
      addE('Spine', style.hunchBend * 0.52 * hunch, 0, 0);
      addE('Spine1', style.hunchBend * 0.42 * hunch, 0, 0);
      addE('Neck', -style.hunchBend * 0.22 * hunch, 0, 0);
      addE('Head', -style.hunchBend * 0.30 * hunch, 0, 0);
      addE('UpperLeg_L', 0, 0, style.hunchAbduct * hunch);
      addE('UpperLeg_R', 0, 0, -style.hunchAbduct * hunch);
    }

    // Heavy weight-roll stride: hips roll over the planted foot, torso and shoulders counter-sway.
    if (style.heavyStride) {
      const hs = style.heavyStride * S.moveBlend * (1 - 0.35 * S.crouchBlend);
      if (hs > 0.001) {
        const roll = Math.sin(S.phase);
        addE('Hips', 0, 0, roll * 4.2 * hs);
        addE('Spine', 0, 0, -roll * 2.8 * hs);
        addE('Spine1', 0, roll * 5.0 * hs, -roll * 1.6 * hs);
        addE('Head', 0, -roll * 3.4 * hs, 0);
        addE('Shoulder_L', 0, 0, roll * 2.6 * hs);
        addE('Shoulder_R', 0, 0, -roll * 2.6 * hs);
      }
    }

    // Huge slow breathing heave in the chest and shoulders.
    if (style.massiveBreathe) {
      const mb = Math.sin(S.time * 1.15) * style.massiveBreathe * (1 - 0.55 * S.runBlend);
      addE('Spine1', -mb * 1.3, 0, 0);
      addE('Head', mb * 0.9, 0, 0);
    }

    // Deep landing squash: torso folds over the loaded legs (pelvis drop solved by foot IK).
    if (style.landSquash) {
      const lsq = style.landSquash * landComp;
      if (lsq > 0.0001) {
        addE('Spine', 10 * lsq, 0, 0);
        addE('Spine1', 7 * lsq, 0, 0);
        addE('Head', -10 * lsq, 0, 0);
      }
    }

    // Acrobatic jump knee-tuck + compressed landing shock absorb.
    if (style.acroJump) {
      const ap = airPoseAcro;
      const tuck = tuckAcro * style.acroTuck;
      for (const tag of ['_L', '_R']) {
        addE('UpperLeg' + tag, -40 * ap * tuck - 22 * landComp, 0, 0);
        addE('LowerLeg' + tag, 74 * ap * tuck + 36 * landComp, 0, 0);
        addE('Foot' + tag, -18 * ap * tuck, 0, 0);
      }
      addE('Spine', 15 * ap * tuck + 13 * landComp, 0, 0);
      addE('Spine1', 10 * ap * tuck + 8 * landComp, 0, 0);
      addE('Head', -16 * ap * tuck - 8 * landComp, 0, 0);
    }

    // ===========================================================================
    // LAYER 2 — UNARMED UPPER-BODY ABILITY (Spine1 and above, masked). No weapons, no grips.
    // ===========================================================================
    poseReset();
    void landComp; // landing compression is already folded into the locomotion layer

    // Loose idle arms for long-limbed heroes: elbows less bent, hands carried slightly away from the body.
    if (style.looseIdle) {
      const li = style.looseIdle * (1 - 0.6 * S.moveBlend);
      POSE_T.UpperArm_L[0] += -3.0 * li; POSE_T.UpperArm_L[2] += 5.5 * li;
      POSE_T.UpperArm_R[0] += -3.0 * li; POSE_T.UpperArm_R[2] += -5.5 * li;
      POSE_T.Forearm_L[0] += 11.0 * li; POSE_T.Forearm_R[0] += 11.0 * li;
      POSE_T.Shoulder_L[2] += 1.5 * li; POSE_T.Shoulder_R[2] += -1.5 * li;
      POSE_T.Hand_L[2] += 5.0 * li; POSE_T.Hand_R[2] += -5.0 * li;
    }

    // Hunched arms: shoulders rolled forward, elbows out, fists carried low and wide.
    if (style.hunch) {
      const hz = postureHunch * style.hunch * (1 - 0.62 * roarEnv);
      if (hz > 0.001) {
        POSE_T.Shoulder_L[0] += -5 * hz; POSE_T.Shoulder_R[0] += -5 * hz;
        POSE_T.UpperArm_L[0] += -8 * hz; POSE_T.UpperArm_R[0] += -8 * hz;
        POSE_T.UpperArm_L[2] += 9 * hz; POSE_T.UpperArm_R[2] += -9 * hz;
        POSE_T.Forearm_L[0] += -22 * hz; POSE_T.Forearm_R[0] += -22 * hz;
      }
    }

    if (ws) {
      // Guard hold
      poseAddDelta(UNARMED_POSES.guard, ws.guardBlend());

      // Power / cast: palm thrust forward + spine twist (heroes without the roaring power pose)
      if (ws.state.cast.active && !style.roarPower) {
        const p = ws.castProgress();
        const env = pulse(p);
        poseAddDelta(UNARMED_POSES.cast, env);
        addE('Spine1', -7 * env, -13 * env, 0);
        addE('Head', 3 * env, 7 * env, 0);
        addE('Spine', -2 * env, -4 * env, 0);
      }

      // Hulk wide roaring chest-out power pose: back arches, arms flare wide and flexed, head thrown back.
      if (style.roarPower && roarEnv > 0.0005) {
        poseAddDelta(HULK_POSES.roar, roarEnv);
        addE('Spine', -6 * roarEnv, 0, 0);
        addE('Spine1', -11 * roarEnv, 0, 0);
        addE('Neck', -5 * roarEnv, 0, 0);
        addE('Head', -13 * roarEnv, 0, 0);
      }

      // Strike combo: jab / hook / upper, each with a snappy envelope + torso twist
      if (ws.state.strike.active && !style.hulkSlam) {
        const p = ws.strikeProgress();
        const kind = ws.state.strike.kind;
        const env = Math.pow(Math.sin(clamp01(p) * Math.PI), 0.72);
        const pose = UNARMED_POSES[kind] || UNARMED_POSES.jab;
        poseAddDelta(pose, env);
        if (kind === 'jab') addE('Spine1', -5 * env, -18 * env, 0);
        else if (kind === 'hook') addE('Spine1', 3 * env, 30 * env, 0);
        else { addE('Spine1', -10 * env, -12 * env, 0); addE('Spine', -4 * env, -4 * env, 0); }
        addE('Head', 2 * env, kind === 'hook' ? -10 * env : 8 * env, 0);
      }

      // Hulk melee combo: heavy right hammer smash -> double-fist overhead ground slam -> huge uppercut.
      if (style.hulkSlam && ws.state.strike.active) {
        const hp = ws.strikeProgress();
        const hk = ws.state.strike.kind;
        const hEnv = Math.pow(Math.sin(clamp01(hp) * Math.PI), 0.72);
        const windEnv = sstep(0.02, 0.20, hp) * (1 - sstep(0.30, 0.52, hp));
        if (hk === 'jab') {
          poseAddDelta(HULK_POSES.smashWind, windEnv);
          poseAddDelta(HULK_POSES.smash, hEnv);
          addE('Spine', 16 * hEnv - 8 * windEnv, 0, 0);
          addE('Spine1', 18 * hEnv - 6 * windEnv, 14 * hEnv, 0);
          addE('Head', -8 * hEnv, -6 * hEnv, 0);
        } else if (hk === 'hook') {
          poseAddDelta(HULK_POSES.slamWind, windEnv);
          poseAddDelta(HULK_POSES.slam, hEnv);
          addE('Spine', 24 * hEnv - 6 * windEnv, 0, 0);
          addE('Spine1', 20 * hEnv - 5 * windEnv, 0, 0);
          addE('Head', -14 * hEnv, 0, 0);
        } else {
          poseAddDelta(HULK_POSES.upper, hEnv);
          addE('Spine', -10 * hEnv, 0, 0);
          addE('Spine1', -8 * hEnv, -22 * hEnv, 0);
          addE('Head', -6 * hEnv, 12 * hEnv, 0);
        }
      }

      // Inspect / emote: hand to chin, head tilt, torso lean
      if (ws.state.emote.active) {
        const p = ws.emoteProgress();
        const env = pulse(p);
        poseAddDelta(UNARMED_POSES.emote, env);
        addE('Spine1', 3 * env, 10 * env, 0);
        addE('Head', 7 * env, -10 * env, 4 * env);
      }

      // Dash: forward lean, arms swept back
      if (ws.state.dash.active) {
        const p = ws.dashProgress();
        const env = Math.sin(clamp01(p) * Math.PI);
        poseAddDelta(UNARMED_POSES.dash, env);
        addE('Spine', 12 * env, 0, 0);
        addE('Spine1', 6 * env, 0, 0);
        addE('Head', -10 * env, 0, 0);
      }
    }

    // Relaxed arm counter-swing from locomotion + crouch forward weight
    {
      const swing = Math.sin(S.phase) * amp * 0.55 * (1 - S.runBlend * 0.25);
      POSE_T.UpperArm_L[0] += swing; POSE_T.UpperArm_R[0] -= swing;
      const bend = S.runBlend * 26 + S.crouchBlend * 10 + landComp * 14;
      POSE_T.Forearm_L[0] -= bend; POSE_T.Forearm_R[0] -= bend;
      POSE_T.UpperArm_L[0] -= S.crouchBlend * 10 + landComp * 14;
      POSE_T.UpperArm_R[0] -= S.crouchBlend * 10 + landComp * 14;
    }

    // Smooth the arm pose, then write into the euler accumulator.
    const poseRate = Math.min(1, dt * 16);
    for (const b of ARM_POSE_BONES) {
      const t = POSE_T[b], c = POSE_C[b];
      c[0] += (t[0] - c[0]) * poseRate; c[1] += (t[1] - c[1]) * poseRate; c[2] += (t[2] - c[2]) * poseRate;
      addE(b, c[0], c[1], c[2]);
    }

    // Spine1 / Neck / Head aim offset distributed across the chain, total -89..+89 deg pitch.
    S.aimPitchSmooth += (aimPitch - S.aimPitchSmooth) * Math.min(1, dt * 16);
    const aimP = S.aimPitchSmooth;
    addE('Spine1', -aimP * 0.30, 0, 0);
    addE('Neck', -aimP * 0.25, 0, 0);
    addE('Head', -aimP * 0.45, 0, 0);

    // ===========================================================================
    // LAYER 3 — PROCEDURAL ADDITIVE
    // ===========================================================================
    // Counter-strafe head dip on rapid velocity reversals (+ optional cape whip)
    // A quick reversal snaps the local strafe velocity across zero in one frame, so the
    // post-reversal sample can be small: accept any clear sign flip with a fast prior speed.
    if (Math.abs(localR) > 0.05 && Math.abs(S.prevStrafe) > 1.25 && Math.sign(localR) !== Math.sign(S.prevStrafe)) {
      S.dipVel += 1.45 * style.dipGain;
      if (rig.cloth && style.capeWhip > 0) {
        const sgn = Math.sign(localR || 1);
        _v6.set(Math.cos(S.bodyYaw) * sgn, 0.45, -Math.sin(S.bodyYaw) * sgn).normalize();
        rig.cloth.impulse(_v6, style.capeWhip);
      }
    }
    S.prevStrafe = localR;
    // cast recovery (exponential)
    S.kick *= Math.exp(-dt / 0.055);
    if (S.kick < 0.001) S.kick = 0;
    // dip spring (fixed sub-steps so the crouch dip stays sharp at low or uneven frame rates)
    for (let rem = Math.min(dt, 0.1); rem > 1e-6; ) {
      const h = Math.min(rem, 1 / 120);
      S.dipVel += (-150 * S.dip - 19 * S.dipVel) * h;
      S.dip += S.dipVel * h;
      rem -= h;
    }
    S.dip = clamp(S.dip, -0.6, 0.8);
    // flinch spring (capped)
    S.flinchPV += (-120 * S.flinchP - 16 * S.flinchPV) * dt; S.flinchP += S.flinchPV * dt;
    S.flinchRV += (-120 * S.flinchR - 16 * S.flinchRV) * dt; S.flinchR += S.flinchRV * dt;
    S.flinchP = clamp(S.flinchP, -10, 10);
    S.flinchR = clamp(S.flinchR, -10, 10);

    // Apply additive contributions
    addE('Spine1', S.kick * 1.6 - S.dip * 1.6, 0, 0);
    addE('Head', -S.flinchP * 0.55, 0, -S.flinchR * 0.6 + S.dip * 2.2 * style.dipGain * Math.sign(localR || 1));
    addE('Neck', -S.flinchP * 0.25, 0, -S.flinchR * 0.25);

    // Subtle breathing shoulder rise (hero idle)
    if (style.breatheShoulder) {
      const br = Math.sin(S.time * 1.35) * style.breatheShoulder;
      addE('Shoulder_L', 0, 0, br);
      addE('Shoulder_R', 0, 0, -br);
      addE('Spine1', -br * 0.35, 0, 0);
    }

    // Signature power-cast kick: right palm thrust, cloak flares opposite the push direction.
    if (style.castKick) {
      const castSeq = ws ? ws.state.castSeq : 0;
      if (castSeq !== S.seenCastSeq) {
        S.seenCastSeq = castSeq;
        S.castT = 1;
        S.castSide = 'R';
        if (rig.cloth && style.capeKick > 0) {
          _v6.set(-Math.sin(S.bodyYaw) * 0.6, 0.9, -Math.cos(S.bodyYaw) * 0.6).normalize();
          rig.cloth.impulse(_v6, style.capeKick);
        }
      }
      S.castT *= Math.exp(-dt / 0.085);
      if (S.castT < 0.004) S.castT = 0;
      if (S.castT > 0.002) {
        const c = Math.min(1.25, S.castT * style.castKickGain);
        addE('Spine1', -5 * c, 9 * c, 0);
        addE('Head', 3 * c, -6 * c, 0);
        addE('Shoulder_R', 0, 7 * c, 0);
        addE('UpperArm_R', -20 * c, -6 * c, 0);
        addE('Forearm_R', -8 * c, 0, 0);
        addE('Hand_R', -30 * c, 0, 0);
      }
    }
    // Signature web-shooter hook: wrist-flick recoil + automatic eyeSquint impulse (0.0 -> 0.75 -> 0.25).
    if (style.webShooter) {
      const castSeq = ws ? ws.state.castSeq : 0;
      if (castSeq !== S.seenCastSeq) {
        S.seenCastSeq = castSeq;
        S.eyeImpulse = 0.75; S.eyeImpulsePhase = 1; S.eyeImpulseT = 0;
      }
      if (S.eyeImpulsePhase === 1) {
        S.eyeImpulseT += dt;
        if (S.eyeImpulseT >= 0.05) { S.eyeImpulse = 0.25; S.eyeImpulsePhase = 2; }
      } else if (S.eyeImpulsePhase === 2) {
        S.eyeImpulse *= Math.exp(-dt / 0.11);
        if (S.eyeImpulse < 0.002) { S.eyeImpulse = 0; S.eyeImpulsePhase = 0; }
      }
      if (rig.applyEyeSquint) rig.applyEyeSquint(clamp01((rig.eyeSquintBase ?? 0) + S.eyeImpulse));
      const wk = Math.min(1.25, S.kick);
      if (wk > 0.01) {
        addE('Shoulder_R', 0, 0, -5 * wk);
        addE('UpperArm_R', -16 * wk, 0, 0);
        addE('Forearm_R', -30 * wk, 0, 0);
        addE('Hand_R', -58 * wk, 0, 14 * wk);
        addE('Spine1', -2.5 * wk, -3.5 * wk, 0);
      }
      // Expressive open-palm web-flick / swing: elbow opens, palm sweeps outward, left arm counterbalances.
      if (style.webSwing && wk > 0.01) {
        const sw = style.webSwing * wk;
        addE('Shoulder_R', 0, 9 * sw, 4 * sw);
        addE('UpperArm_R', -10 * sw, 12 * sw, -8 * sw);
        addE('Forearm_R', 24 * sw, 8 * sw, 0);
        addE('Hand_R', 16 * sw, 0, -26 * sw);
        addE('UpperArm_L', 9 * sw, 6 * sw, 13 * sw);
        addE('Forearm_L', -12 * sw, 0, 0);
        addE('Spine1', -3 * sw, -9 * sw, 0);
        addE('Head', 1.5 * sw, 5 * sw, 0);
      }
    }
    // Massive bruiser snarl flare: attacks pull the upper lip back to bare the clenched teeth.
    if (style.roarSnarl) {
      let atk = 0;
      if (ws && ws.state.cast.active) atk = Math.max(atk, pulse(clamp01(castP)));
      if (ws && ws.state.strike.active) {
        const snap = Math.pow(Math.sin(clamp01(ws.strikeProgress()) * Math.PI), 0.6);
        atk = Math.max(atk, snap * (ws.state.strike.kind === 'upper' ? 1.0 : 0.85));
      }
      S.snarlFlare += (atk * style.roarSnarl - S.snarlFlare) * Math.min(1, dt * 22);
      if (rig.applySnarl) rig.applySnarl(clamp01((rig.snarlBase ?? 0) + S.snarlFlare));
    }
    // flinch displacement written to Head bone local position after euler application (below)
    const flinchShift = _v1.set(clamp(S.flinchR * 0.0022, -0.02, 0.02), -S.dip * 0.028, clamp(-S.flinchP * 0.0015, -0.012, 0.012));

    // ===========================================================================
    // APPLY FK + ROOT TRANSFORM
    // ===========================================================================
    rig.root.position.set(input.position.x, input.position.y, input.position.z);
    rig.root.rotation.set(0, S.bodyYaw + spin, 0);
    applyEulers(E);
    // Head / Hips offsets
    bones.Head.position.add(flinchShift);
    bones.Hips.position.y += hipsOffsetY;
    // Counter-strafe crouch dip: pelvis drops, the foot IK pass bends the knees to keep both feet planted.
    if (style.dipCrouch) bones.Hips.position.y -= Math.max(0, S.dip) * 0.42 * style.dipCrouch;

    rig.root.updateMatrixWorld(true);

    // ---------------------------------------------------------------------------
    // LAYER 4 — FINAL IK PASS (two-bone foot grounding only: no weapon hand grips)
    // ---------------------------------------------------------------------------
    const fwd = new THREE.Vector3(Math.sin(S.bodyYaw), 0, Math.cos(S.bodyYaw));

    // ---- two-bone foot IK (+ smooth pelvis adjustment) -------------------------
    const footTargets = [];
    let deficit = 0;
    for (let side = 0; side < 2; side++) {
      const tag = side === 0 ? '_L' : '_R';
      const foot = bones['Foot' + tag];
      const fk = foot.getWorldPosition(new THREE.Vector3());
      const gh = groundHeightAt(fk.x, fk.z);
      const groundAnkle = gh + dims.ankleRest;
      const lift = fk.y - groundAnkle;
      const plantW = 1 - sstep(0.015, 0.085, lift);
      const target = new THREE.Vector3(fk.x, mix(fk.y, groundAnkle, plantW), fk.z);
      const hip = bones['UpperLeg' + tag].getWorldPosition(new THREE.Vector3());
      const reach = (dims.thighLen + dims.shinLen) * 0.995;
      const dist = hip.distanceTo(target);
      if (dist > reach) deficit = Math.max(deficit, dist - reach);
      footTargets.push({ tag, target, hip, groundNormalY: gh });
    }
    const dropTarget = Math.min(0.35, deficit);
    S.pelvisDrop += (dropTarget - S.pelvisDrop) * Math.min(1, dt * 12);
    if (S.pelvisDrop > 0.0005) {
      bones.Hips.position.y -= S.pelvisDrop;
      rig.root.updateMatrixWorld(true);
    }

    for (let side = 0; side < 2; side++) {
      const tag = side === 0 ? '_L' : '_R';
      const upper = bones['UpperLeg' + tag];
      const lower = bones['LowerLeg' + tag];
      const foot = bones['Foot' + tag];
      const hipW = upper.getWorldPosition(new THREE.Vector3());
      const target = footTargets[side].target;
      const pole = new THREE.Vector3(fwd.x * 1.0, -0.15, fwd.z * 1.0).normalize();
      const uQ = new THREE.Quaternion(), lQ = new THREE.Quaternion();
      solveTwoBone(hipW, target, pole, dims.thighLen, dims.shinLen, uQ, lQ);
      const parentQ = upper.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      upper.quaternion.copy(parentQ).multiply(uQ);
      lower.quaternion.copy(uQ).invert().multiply(lQ);
      // Foot stays flat on the ground (yaw aligned + slight slope pitch)
      const slopePitch = Math.atan2(groundHeightAt(target.x, target.z + 0.12) - groundHeightAt(target.x, target.z - 0.12), 0.24);
      const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-slopePitch * 0.5, S.bodyYaw, 0, 'YXZ'));
      foot.quaternion.copy(lQ).invert().multiply(flatQ);
    }
    rig.root.updateMatrixWorld(true);

    // update world matrices & record bone velocities for ragdoll handoff
    rig.root.updateMatrixWorld(true);
    if (!S.bonePrev) S.bonePrev = new Map();
    const invDt = 1 / Math.max(dt, 1e-4);
    for (const def of RAGDOLL_CHUNKS) {
      const p = bones[def.bone].getWorldPosition(new THREE.Vector3());
      const prev = S.bonePrev.get(def.bone);
      if (prev) {
        const v = p.clone().sub(prev).multiplyScalar(invDt);
        const l = v.length();
        if (l > 12) v.multiplyScalar(12 / l);
        S.bonePrev.set(def.bone, p);
        if (!S.boneVel) S.boneVel = new Map();
        S.boneVel.set(def.bone, v);
      } else {
        S.bonePrev.set(def.bone, p);
      }
    }
    updateClothColliders();
  }

  function getBoneVelocity(name) {
    return (S.boneVel && S.boneVel.get(name)) ? S.boneVel.get(name).clone() : new THREE.Vector3();
  }

  return {
    state: S,
    dims,
    clothColliders,
    update,
    applyCastKick,
    applyFlinch,
    notifyHitImpulse,
    triggerRagdoll,
    restoreFromRagdoll,
    get bodyYaw() { return S.bodyYaw; },
    setBodyYaw(y) { S.bodyYaw = y; },
    get ragdolled() { return S.ragdolled; },
    getViewmodelState() {
      return {
        kick: S.kick,
        dip: S.dip,
        strafe: S.strafeVel,
        flinchR: S.flinchR,
        time: S.time,
      };
    },
  };
}
