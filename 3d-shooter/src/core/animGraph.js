// 3d-shooter/src/core/animGraph.js
// Shared layered AnimGraph 2 controller (bottom-to-top evaluation):
//   1. Base locomotion (lower body)  2. Upper-body action layer (masked above Spine1)
//   3. Procedural additive layer     4. Final IK pass (two-bone feet + hands)
//   5. Deterministic ragdoll handoff
// Completely decoupled from physics: reads velocity / isGrounded / crouchBlend / weaponState / aimPitch / aimYaw.

import * as THREE from 'three';
import { CAPSULE } from './constants.js';
import { clamp, clamp01, sstep, mix, wrapPi } from './textures.js';
import { WEAPON_CATEGORIES } from './weaponState.js';

const D2R = Math.PI / 180;
const DOWN = new THREE.Vector3(0, -1, 0);
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3(), _v6 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion();
const _e1 = new THREE.Euler();

export const CATEGORY_POSES = Object.freeze({
  none: { Shoulder_R: [0, -2, 2], Shoulder_L: [0, 2, -2], UpperArm_R: [0, -6, -4], Forearm_R: [-14, 0, 0], Hand_R: [0, 0, 0], UpperArm_L: [0, 6, 4], Forearm_L: [-14, 0, 0], Hand_L: [0, 0, 0] },
  rifle: { Shoulder_R: [0, -10, 6], Shoulder_L: [0, 10, -6], UpperArm_R: [-62, -18, 16], Forearm_R: [-74, 0, 0], Hand_R: [0, 0, 0], UpperArm_L: [-66, 26, -18], Forearm_L: [-62, -8, 0], Hand_L: [0, 0, 0] },
  pistol: { Shoulder_R: [0, -6, 4], Shoulder_L: [0, 6, -4], UpperArm_R: [-70, -10, 10], Forearm_R: [-34, 0, 0], Hand_R: [0, 0, 0], UpperArm_L: [-74, 16, -8], Forearm_L: [-40, 0, 0], Hand_L: [0, 0, 0] },
  heavy: { Shoulder_R: [0, -12, 6], Shoulder_L: [0, 12, -6], UpperArm_R: [-56, -22, 14], Forearm_R: [-84, 4, 0], Hand_R: [0, 0, 0], UpperArm_L: [-58, 24, -16], Forearm_L: [-78, -8, 0], Hand_L: [0, 0, 0] },
});

const ARM_POSE_BONES = ['Shoulder_R', 'Shoulder_L', 'UpperArm_R', 'Forearm_R', 'Hand_R', 'UpperArm_L', 'Forearm_L', 'Hand_L'];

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
    castKick: false,        // palm-forward arcane fire kick pose
    castKickGain: 1,
    capeKick: 0,            // cloth impulse on fire (opposite velocity flare)
    capeWhip: 0,            // cloth impulse on counter-strafe reversal
    dynamicTurnStep: 65,    // step threshold used by the dramatic turn-in-place
    turnStepBoost: 1,
    hopShuffle: false,      // rapid turn-in-place hop-shuffle with vertical bounce
    lowStance: 0,           // springy low-center-of-gravity stance (coiled knees, forward torso)
    acroJump: false,        // acrobatic jump knee-tuck + compressed landing shock absorb
    webShooter: false,      // wrist-flick web-fire recoil + eyeSquint impulse (0.0 -> 0.75 -> 0.25)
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
    lastShotSeq: 0,
    seenShotSeq: 0,
    castT: 0,
    castSide: 'L',
    eyeImpulse: 0,
    eyeImpulsePhase: 0,
    eyeImpulseT: 0,
    armed: true,
    groundY: 0,
    fkWeapon: { lower: 0, swapLag: 0 },
  };

  // Cloth colliders (leg capsules) exposed for the cloth solver.
  const clothColliders = [
    { a: [0, 0, 0], b: [0, 0, 0], r: 0.11 },
    { a: [0, 0, 0], b: [0, 0, 0], r: 0.11 },
    { a: [0, 0, 0], b: [0, 0, 0], r: 0.19 }, // torso
  ];

  function updateClothColliders() {
    rig.root.updateWorldMatrix(true, true);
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

  function applyIKBone(bone, parentWorldQuatInv, targetWorldQ) {
    bone.quaternion.copy(parentWorldQuatInv).multiply(targetWorldQ);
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
  // Additive impulses (called by viewer / weapon events)
  // ---------------------------------------------------------------------------
  function applyFireKick(strength = 1) {
    S.kick = Math.min(2.6, S.kick + strength);
    S.lastShotSeq++;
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
  function notifyHitImpulse() { /* hook: external bullet impulse on body */ }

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
    if (rig.weapon3P && rig.weapon3P.group) rig.weapon3P.group.visible = false;
    // Garments stay attached: cloth chains are anchored to the live skeleton (Hips chunk + torso), so the
    // cape/hood slump and drop to the ground with the torso instead of being hidden.
    rig.root.updateMatrixWorld(true);

    const invRootQ = rig.root.getWorldQuaternion(_q1).invert();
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
      const prev = S.bonePrev ? S.bonePrev.get(def.bone) : null;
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
    if (rig.weapon3P && rig.weapon3P.group) rig.weapon3P.group.visible = rig.weapon3P.category !== 'none';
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

  let prevPos = rig.root.position.clone();

  function update(dt, input) {
    dt = Math.min(dt, 0.05);
    S.time += dt;
    if (S.ragdolled) { stepRagdoll(dt); return; }

    const ws = input.weaponState;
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
    const hipsOffsetY = -hipsDrop + bob + breathe + footfall + hopY + acroDrop;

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

    // Acrobatic jump knee-tuck + compressed landing shock absorb.
    if (style.acroJump) {
      const ap = airPoseAcro;
      const tuck = tuckAcro;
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
    // LAYER 2 — UPPER-BODY ACTION (Spine1 and above, masked)
    // ===========================================================================
    const cat = ws ? ws.category : 'rifle';
    const catDef = WEAPON_CATEGORIES[cat] || WEAPON_CATEGORIES.rifle;
    const catPose = CATEGORY_POSES[cat] || CATEGORY_POSES.rifle;

    // smooth upper pose basis
    if (!S.pose) {
      S.pose = {};
      for (const b of ARM_POSE_BONES) S.pose[b] = [0, 0, 0];
    }
    const poseRate = Math.min(1, dt * 12);
    for (const b of ARM_POSE_BONES) {
      const t = catPose[b] || [0, 0, 0];
      const p = S.pose[b];
      p[0] += (t[0] - p[0]) * poseRate; p[1] += (t[1] - p[1]) * poseRate; p[2] += (t[2] - p[2]) * poseRate;
      addE(b, p[0], p[1], p[2]);
    }

    // Spine1 / Neck / Head aim offset distributed across the chain, total -89..+89 deg pitch.
    S.aimPitchSmooth += (aimPitch - S.aimPitchSmooth) * Math.min(1, dt * 16);
    const ap = S.aimPitchSmooth;
    addE('Spine1', -ap * 0.30, 0, 0);
    addE('Neck', -ap * 0.25, 0, 0);
    addE('Head', -ap * 0.45, 0, 0);

    let lower = 0; // 0 = aimed / ready, 1 = lowered
    let inspectRoll = 0, reloadRoll = 0, meleeSwingPitch = 0, meleeSwingYaw = 0, meleeLunge = 0;
    let leftTarget = 'LeftGrip';
    let skipLeftIK = false;
    let skipRightIK = false;
    let reloadPhase = 'none';

    if (ws) {
      // Deploy draw-lock
      const dp = ws.deployProgress();
      if (ws.state.deploy.active) lower = Math.max(lower, 1 - easeInOut(dp));
      // Reload timeline: mag-out / mag-in / bolt, ammo fill synced in weaponState
      if (ws.reloadActive()) {
        reloadPhase = ws.reloadPhase();
        const rp = ws.reloadProgress();
        lower = Math.max(lower, 0.55 + 0.12 * Math.sin(rp * Math.PI * 2));
        reloadRoll = mix(8, -14, Math.sin(rp * Math.PI)) * 0.9;
        if (reloadPhase === 'magOut' || reloadPhase === 'magSwapping') { lower = 0.72; leftTarget = 'MagWell'; }
        else if (reloadPhase === 'magIn' || reloadPhase === 'bolt') { lower = 0.62; leftTarget = reloadPhase === 'bolt' ? 'LeftGrip' : 'MagWell'; if (reloadPhase === 'bolt') meleeLunge = Math.sin(clamp01((ws.reloadProgress() - 0.60) / 0.14) * Math.PI) * 0.5; }
        // left hand knee bend hint during mag grab (FK is overridden by IK)
        if (leftTarget === 'MagWell') addE('Shoulder_L', 0, 0, -8);
      }
      // Inspect: interruptible, upper layer only (lower body keeps animating)
      if (ws.state.inspect.active) {
        const ip = ws.inspectProgress();
        const env = Math.sin(clamp01(ip) * Math.PI);
        lower = Math.max(lower, 0.18 * env);
        inspectRoll = env * 38;
        addE('Spine1', 4 * env, 8 * env, 0);
        addE('Head', 6 * env, -10 * env, 0);
      }
      // Throw charge / release (left arm, right hand keeps weapon low)
      if (ws.state.throw.charging) {
        const tc = ws.throwCharge();
        lower = Math.max(lower, 0.65);
        skipLeftIK = true;
        addE('Spine1', -6 * tc, 20 * tc, 0);
        addE('UpperArm_L', 24 * tc - 70 * tc, 10 * tc, 0);
        addE('Forearm_L', -60 * tc, 0, 0);
        addE('Shoulder_L', 0, 8 * tc, -10 * tc);
      } else if (ws.throwRelease() >= 0) {
        const tr = ws.throwRelease();
        lower = Math.max(lower, 0.55 * (1 - tr));
        skipLeftIK = true;
        const sw = Math.sin(clamp01(tr / 0.55) * Math.PI);
        addE('Spine1', -10 * sw, -16 * sw, 0);
        addE('UpperArm_L', -96 * sw, -10 * sw, 0);
        addE('Forearm_L', -16 * sw, 0, 0);
        addE('Shoulder_L', 0, -14 * sw, 12 * sw);
      }
      // Melee combo
      if (ws.state.melee.active) {
        const mp = ws.meleeProgress();
        const kind = ws.state.melee.kind;
        const env = Math.sin(clamp01(mp) * Math.PI);
        if (kind === 'butt') {
          lower = Math.max(lower, 0.25);
          meleeSwingPitch = -0.5 * env; meleeLunge = env * 0.10;
          addE('Spine1', -4 * env, -22 * env, 0);
        } else if (kind === 'swing') {
          lower = Math.max(lower, 0.20);
          meleeSwingYaw = -1.05 * env; meleeSwingPitch = 0.25 * env; meleeLunge = env * 0.12;
          addE('Spine1', 2 * env, 30 * env, 0);
        } else {
          // forward strike
          lower = Math.max(lower, 0.15);
          meleeSwingPitch = -0.65 * env; meleeLunge = env * 0.18;
          addE('Spine1', -8 * env, -10 * env, 0);
        }
        if (cat === 'none') {
          skipLeftIK = true; // unarmed melee uses FK arm punches
          addE('UpperArm_R', -95 * env, -18 * env, 0);
          addE('Forearm_R', -20 * env, 0, 0);
        }
      }
    }

    // ===========================================================================
    // LAYER 3 — PROCEDURAL ADDITIVE
    // ===========================================================================
    // Counter-strafe head dip on rapid velocity reversals (+ optional cape whip)
    if (Math.abs(localR) > 0.25 && Math.abs(S.prevStrafe) > 1.25 && Math.sign(localR) !== Math.sign(S.prevStrafe)) {
      S.dipVel += 1.15 * style.dipGain;
      if (rig.cloth && style.capeWhip > 0) {
        const sgn = Math.sign(localR || 1);
        _v6.set(Math.cos(S.bodyYaw) * sgn, 0.45, -Math.sin(S.bodyYaw) * sgn).normalize();
        rig.cloth.impulse(_v6, style.capeWhip);
      }
    }
    S.prevStrafe = localR;
    // firing kick / recovery (exponential)
    S.kick *= Math.exp(-dt / 0.055);
    if (S.kick < 0.001) S.kick = 0;
    // dip spring
    S.dipVel += (-150 * S.dip - 19 * S.dipVel) * dt;
    S.dip += S.dipVel * dt;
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

    // Signature palm-forward arcane fire kick + cloak flare opposite shot velocity
    if (style.castKick) {
      const w3 = rig.weapon3P;
      const cCat = ws ? ws.category : 'rifle';
      const armedNow = !!w3 && cCat !== 'none' && rig.weaponPlayerAttached !== false;
      if (S.lastShotSeq !== S.seenShotSeq) {
        S.seenShotSeq = S.lastShotSeq;
        S.castT = 1;
        S.castSide = (armedNow && w3.side === 'left') ? 'R' : armedNow ? 'L' : 'R';
        if (rig.cloth && style.capeKick > 0) {
          _v6.set(-Math.sin(S.bodyYaw) * 0.6, 0.9, -Math.cos(S.bodyYaw) * 0.6).normalize();
          rig.cloth.impulse(_v6, style.capeKick);
        }
      }
      S.castT *= Math.exp(-dt / 0.085);
      if (S.castT < 0.004) S.castT = 0;
      if (S.castT > 0.002) {
        const c = Math.min(1.25, S.castT * style.castKickGain);
        const tag = S.castSide;
        const dirSign = tag === 'L' ? 1 : -1;
        addE('Spine1', -5 * c, dirSign * 9 * c, 0);
        addE('Head', 3 * c, -dirSign * 6 * c, 0);
        addE('Shoulder_' + tag, 0, -dirSign * 7 * c, 0);
        addE('UpperArm_' + tag, -86 * c, dirSign * 6 * c, 0);
        addE('Forearm_' + tag, -9 * c, 0, 0);
        addE('Hand_' + tag, -54 * c, 0, 0);
        if (tag === 'L') skipLeftIK = true;
      }
    }
    // Signature web-shooter hooks: wrist-flick recoil + automatic eyeSquint impulse (0.0 -> 0.75 -> 0.25).
    if (style.webShooter) {
      if (S.lastShotSeq !== S.seenShotSeq) {
        S.seenShotSeq = S.lastShotSeq;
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
        if (wk > 0.04) skipRightIK = true;
      }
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

    rig.root.updateMatrixWorld(true);
    bones.Head.getWorldPosition(_v1); // no-op, primary purpose: ensure matrices valid

    // ===========================================================================
    // 3P WEAPON POSE (decoupled holder in rig.root local space) + IK TARGETS
    // ===========================================================================
    const weapon = rig.weapon3P;
    const firstPersonView = input.isFirstPerson === true;
    const hasWeapon = !!weapon && cat !== 'none' && rig.weaponPlayerAttached !== false;
    const shoulderWorldY = 0.825 * H;
    const aimPitchRad = S.aimPitchSmooth * D2R;
    let poseLowerTarget = lower;
    S.fkWeapon.lower += (poseLowerTarget - S.fkWeapon.lower) * Math.min(1, dt * 11);
    const low = S.fkWeapon.lower;

    if (weapon && weapon.group) {
      // 1P: the 3P weapon prop is hidden; the isolated viewmodel rig is rendered in its own pass instead.
      weapon.group.visible = hasWeapon && !firstPersonView;
      if (hasWeapon && !firstPersonView) {
        // holder local position relative to rig.root (character faces +Z)
        const aimX = 0.132 * (H / 1.8), aimY = shoulderWorldY - 0.085 * (H / 1.8), aimZ = 0.165 * (H / 1.8);
        const lowX = 0.165 * (H / 1.8), lowY = shoulderWorldY - 0.24 * (H / 1.8), lowZ = 0.105 * (H / 1.8);
        const kickBack = S.kick * 0.018;
        const rx = mix(-aimPitchRad * 0.72, 0.58, low) - S.kick * 0.05 + meleeSwingPitch - meleeLunge * 0.8;
        const ryaw = mix(0.0, 0.26, low) + meleeSwingYaw + (ws ? clamp(ws.state.recoil.yaw * 0.2, -0.6, 0.6) * 0.02 : 0);
        const rz = mix(0.0, 0.20, low) + inspectRoll * D2R + reloadRoll * D2R;
        weapon.group.position.set(mix(aimX, lowX, low), mix(aimY, lowY, low), mix(aimZ, lowZ, low) - kickBack - meleeLunge);
        weapon.group.rotation.set(rx, ryaw, rz, 'YXZ');
        // small inspect raise toward the face
        if (ws && ws.state.inspect.active) {
          const env = Math.sin(clamp01(ws.inspectProgress()) * Math.PI);
          weapon.group.position.x = mix(weapon.group.position.x, 0.05, env * 0.7);
          weapon.group.position.y = mix(weapon.group.position.y, shoulderWorldY + 0.02, env * 0.7);
          weapon.group.position.z = mix(weapon.group.position.z, 0.24, env * 0.7);
        }
      }
    }
    rig.root.updateMatrixWorld(true);

    // ---------------------------------------------------------------------------
    // LAYER 4 — FINAL IK PASS
    // ---------------------------------------------------------------------------
    const fwd = new THREE.Vector3(Math.sin(S.bodyYaw), 0, Math.cos(S.bodyYaw));
    const right = new THREE.Vector3(-Math.cos(S.bodyYaw), 0, Math.sin(S.bodyYaw));
    const down = new THREE.Vector3(0, -1, 0);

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
      // keep hips drop effect: recompute target bottom relative to current ground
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

    // ---- two-bone hand IK (weapon grip sockets) --------------------------------
    if (hasWeapon && !firstPersonView && weapon && weapon.sockets) {
      // right hand -> RightGrip
      const gripTarget = weapon.sockets.rightGrip.getWorldPosition(new THREE.Vector3());
      const rightPole = new THREE.Vector3(right.x * 0.85 - fwd.x * 0.25, -0.9, right.z * 0.85 - fwd.z * 0.25).normalize();
      if (!skipRightIK) solveAndApplyArm('_R', gripTarget, rightPole, dims.upperArmLen, dims.forearmLen);

      if (!skipLeftIK) {
        let socket = weapon.sockets.leftGrip;
        if (leftTarget === 'MagWell' && weapon.sockets.magWell) socket = weapon.sockets.magWell;
        const lTarget = socket.getWorldPosition(new THREE.Vector3());
        const leftPole = new THREE.Vector3(-right.x * 0.95 - fwd.x * 0.2, -0.9, -right.z * 0.95 - fwd.z * 0.2).normalize();
        solveAndApplyArm('_L', lTarget, leftPole, dims.upperArmLen, dims.forearmLen, leftTarget === 'MagWell');
      }
      rig.root.updateMatrixWorld(true);
    }

    function solveAndApplyArm(tag, targetWorld, poleWorld, L1, L2, relaxEnd = false) {
      const upper = bones['UpperArm' + tag];
      const lower = bones['Forearm' + tag];
      // The shoulder is between Spine1 and UpperArm; get the actual arm root (UpperArm world pos).
      const pW = upper.getWorldPosition(new THREE.Vector3());
      const uQ = new THREE.Quaternion(), lQ = new THREE.Quaternion();
      solveTwoBone(pW, targetWorld, poleWorld, L1, L2, uQ, lQ);
      const parentQ = upper.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      upper.quaternion.copy(parentQ).multiply(uQ);
      lower.quaternion.copy(uQ).invert().multiply(lQ);
      const hand = bones['Hand' + tag];
      if (relaxEnd) {
        hand.quaternion.setFromEuler(new THREE.Euler(-35 * D2R, 0, 20 * D2R, 'XYZ'));
      }
    }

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
    if (S.boneVel) { /* ragdoll reads S.boneVel for inherited bone velocities */ }
    // store velocities for handoff
    S.lastHipsPos = bones.Hips.getWorldPosition(new THREE.Vector3());
    updateClothColliders();
    prevPos.copy(rig.root.position);
  }

  function getBoneVelocity(name) {
    return (S.boneVel && S.boneVel.get(name)) ? S.boneVel.get(name).clone() : new THREE.Vector3();
  }

  return {
    state: S,
    dims,
    clothColliders,
    update,
    applyFireKick,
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
        swapSide: rig.weapon3P ? rig.weapon3P.side : 'right',
      };
    },
  };
}
