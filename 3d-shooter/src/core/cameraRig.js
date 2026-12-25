// 3d-shooter/src/core/cameraRig.js
// F5 perspective state machine hooks: FIRST_PERSON, THIRD_PERSON_BACK, THIRD_PERSON_FRONT, FREE_CAM.
// - 1P Hands / Gauntlets Pass: hide 3P head/upper torso, keep visible 1P legs, isolated viewmodel camera
//   (depth [0.0, 0.1]), configurable viewmodel_fov 60-68, offsets, zero idle sway bob. Renders BOTH
//   unarmed hands / forearms / powers. No guns, no barrels.
// - 3P: spring-arm raycast (4.0 m default, instant inward snap, smooth outward lerp, pass-through ignored,
//   forced to 1P inside a solid wall), shoulder offset left/center/right (0.45 m X, 0.15 m Y),
//   aim ray kept on the ~88.9% eye pivot for inspection.

import * as THREE from 'three';
import { CAMERA_STATE, F5_CYCLE, STENCIL } from './constants.js';
import { VIEWMODEL, SPRING_ARM, SHOULDER, AIM } from './config.js';
import { clamp, clamp01, mix } from './textures.js';
import { raycastSolid } from './occlusion.js';

const D2R = Math.PI / 180;
const WORLD_FOV_FP = 78;
const WORLD_FOV_TP = 52;
const WORLD_FOV_FREE = 45;

// Depth remap: NDC z in [-1, 1] -> [-1, -0.8] so the viewmodel lives in depth [0.0, 0.1].
const DEPTH_REMAP = new THREE.Matrix4().set(
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 0.1, -0.9,
  0, 0, 0, 1,
);

export function createCameraRig(opts = {}) {
  const worldCamera = opts.worldCamera;
  const viewmodelCamera = opts.viewmodelCamera;
  const colliders = opts.colliders || [];
  const H = opts.height || 1.8;

  const state = {
    mode: opts.mode || CAMERA_STATE.THIRD_PERSON_FRONT,
    shoulder: 'center',
    armLength: SPRING_ARM.defaultLength,
    armCurrent: SPRING_ARM.defaultLength,
    forcedFirstPerson: false,
    insideWall: false,
    playerEffects: true, // gates intrusive HUD dirt / fire overlays
    fpLegsVisible: true,
    vm: {
      fov: VIEWMODEL.fovDefault,
      x: VIEWMODEL.offsets.x.def,
      y: VIEWMODEL.offsets.y.def,
      z: VIEWMODEL.offsets.z.def,
      hand: 'right',
    },
    orbit: { yaw: 0.4, pitch: 0.18, dist: 4.6, focusY: 0 },
    effects: {
      dirt: true,
      flashActive: false,
      flashT: 0,
      flashDur: 0.85,
      flashIntensity: 0,
      eyeProjected: { x: 0.5, y: 0.5, visible: false },
    },
    aimRay: { origin: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), camOrigin: new THREE.Vector3(), fromBoom: false },
    lastAspect: 1,
    camFov: 0,
  };

  function setAspect(aspect) {
    state.lastAspect = aspect;
    worldCamera.aspect = aspect;
    viewmodelCamera.aspect = aspect;
    refreshCameras();
  }

  function refreshCameras() {
    // Viewmodel camera: fov 60-68, depth compressed into [0.0, 0.1]
    viewmodelCamera.fov = clamp(state.vm.fov, VIEWMODEL.fovMin, VIEWMODEL.fovMax);
    viewmodelCamera.aspect = state.lastAspect;
    viewmodelCamera.near = VIEWMODEL.near;
    viewmodelCamera.far = VIEWMODEL.far;
    viewmodelCamera.updateProjectionMatrix();
    viewmodelCamera.projectionMatrix.premultiply(DEPTH_REMAP);
    viewmodelCamera.projectionMatrixInverse.copy(viewmodelCamera.projectionMatrix).invert();
  }

  function setMode(mode) {
    if (!Object.values(CAMERA_STATE).includes(mode)) return;
    state.mode = mode;
    if (mode !== CAMERA_STATE.THIRD_PERSON_BACK && mode !== CAMERA_STATE.THIRD_PERSON_FRONT) state.armCurrent = state.armLength;
    refreshCameras();
  }

  function cycleF5() {
    const i = F5_CYCLE.indexOf(state.mode);
    setMode(F5_CYCLE[(i + 1) % F5_CYCLE.length]);
    return state.mode;
  }

  function setShoulder(s) {
    if (s === 'left' || s === 'center' || s === 'right') state.shoulder = s;
  }

  function effectiveMode() {
    if (state.mode === CAMERA_STATE.FREE_CAM) return CAMERA_STATE.FREE_CAM;
    if (state.forcedFirstPerson) return CAMERA_STATE.FIRST_PERSON;
    return state.mode;
  }

  function isFirstPerson() { return effectiveMode() === CAMERA_STATE.FIRST_PERSON; }

  function setVmOffset(axis, value) {
    const slot = VIEWMODEL.offsets[axis];
    if (!slot) return;
    state.vm[axis] = clamp(value, slot.min, slot.max);
  }
  function setVmFov(fov) { state.vm.fov = clamp(fov, VIEWMODEL.fovMin, VIEWMODEL.fovMax); refreshCameras(); }
  function setVmHand(side) { state.vm.hand = side === 'left' ? 'left' : 'right'; }

  function triggerFlash(dur = 0.85) {
    state.effects.flashActive = true;
    state.effects.flashT = 0;
    state.effects.flashDur = dur;
  }

  // Offset from CS-style slider values to camera-space metres.
  function viewmodelOffsetMeters() {
    return {
      x: (state.vm.x - 1.0) * VIEWMODEL.metersPerX,
      y: (state.vm.y - 1.0) * VIEWMODEL.metersPerY,
      z: (state.vm.z + 1.0) * VIEWMODEL.metersPerZ,
    };
  }

  // Place the isolated 1P viewmodel rig in camera space (child of viewmodelCamera scene).
  // A hero viewmodel may supply its own camera-space base placement in vmRig.userData.placement.
  function applyViewmodelPlacement(vmRig, vmState = null) {
    if (!vmRig) return;
    const off = viewmodelOffsetMeters();
    const side = state.vm.hand === 'left' ? -1 : 1;
    const pl = vmRig.userData.placement || {};
    const baseX = (pl.baseX ?? 0.19) * side;
    const baseY = pl.baseY ?? -0.17;
    const baseZ = pl.baseZ ?? -0.52;
    let x = baseX + off.x, y = baseY + off.y, z = baseZ + off.z;
    let rx = 0, ry = Math.PI, rz = 0; // hands authored in camera space, facing away from the camera
    if (vmState) {
      // minimal 1P hand inertia / strafe tilt and cast recoil (no idle sway bob)
      const strafeTilt = clamp(-vmState.strafe * 0.012, -0.07, 0.07);
      const kick = vmState.kick || 0;
      const dip = vmState.dip || 0;
      rz = strafeTilt * 0.8;
      rx = -kick * 0.035 + dip * 0.02;
      ry = Math.PI + clamp(-vmState.strafe * 0.004, -0.02, 0.02);
      z -= kick * 0.016;
      y -= dip * 0.012;
    }
    vmRig.position.set(x, y, z);
    vmRig.rotation.set(rx, ry, rz, 'YXZ');
  }

  // ---------------------------------------------------------------------------
  // Per-frame camera update
  // input: { eyeWorld: Vector3, groundY, aimYaw, aimPitchDeg, spinOffset, focus: Vector3 }
  // ---------------------------------------------------------------------------
  const _fwd = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _pivot = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _target = new THREE.Vector3();

  function update(dt, input) {
    dt = Math.min(dt, 0.05);
    const eye = input.eyeWorld;
    const yaw = input.aimYaw || 0;
    const pitchDeg = clamp(input.aimPitchDeg || 0, AIM.minPitchDeg, AIM.maxPitchDeg);
    const pitch = pitchDeg * D2R;
    const groundY = input.groundY || 0;

    _fwd.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    _right.set(-Math.cos(yaw), 0, Math.sin(yaw));
    const rightH = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    const fwdFlat = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));

    // pivot: eye pivot + shoulder offset (X along right, small up offset)
    const sx = state.shoulder === 'right' ? SHOULDER.right : state.shoulder === 'left' ? SHOULDER.left : SHOULDER.center;
    _pivot.copy(eye).addScaledVector(rightH, sx).add(new THREE.Vector3(0, SHOULDER.up, 0));

    // Flash overlay timing
    if (state.effects.flashActive) {
      state.effects.flashT += dt;
      const t = state.effects.flashT / state.effects.flashDur;
      state.effects.flashIntensity = clamp01(1 - t) * (1 - t);
      if (state.effects.flashT >= state.effects.flashDur) { state.effects.flashActive = false; state.effects.flashIntensity = 0; }
    }

    // Forced-1P detection: pivot inside a solid wall collider
    const pivotHit = raycastSolid(_pivot, fwdFlat, 0.001, colliders);
    state.insideWall = !!(pivotHit && pivotHit.inside);

    let mode = state.mode;
    if (mode === CAMERA_STATE.THIRD_PERSON_BACK || mode === CAMERA_STATE.THIRD_PERSON_FRONT) {
      state.forcedFirstPerson = state.insideWall;
      if (state.forcedFirstPerson) mode = CAMERA_STATE.FIRST_PERSON;
    } else {
      state.forcedFirstPerson = false;
    }
    const eff = state.forcedFirstPerson ? CAMERA_STATE.FIRST_PERSON : mode;

    // Camera FOV
    let targetFov = eff === CAMERA_STATE.FIRST_PERSON ? WORLD_FOV_FP : eff === CAMERA_STATE.FREE_CAM ? WORLD_FOV_FREE : WORLD_FOV_TP;
    if (state.camFov !== targetFov) {
      state.camFov = targetFov;
      worldCamera.fov = targetFov;
      worldCamera.updateProjectionMatrix();
    }

    if (eff === CAMERA_STATE.FIRST_PERSON) {
      worldCamera.position.copy(eye);
      worldCamera.rotation.set(pitch, yaw + Math.PI, 0, 'YXZ');
      state.aimRay.origin.copy(eye);
      state.aimRay.dir.copy(_fwd).normalize();
      state.aimRay.camOrigin.copy(worldCamera.position);
      state.aimRay.fromBoom = false;
    } else if (eff === CAMERA_STATE.THIRD_PERSON_BACK) {
      // Spring arm raycast backwards from pivot
      _dir.copy(fwdFlat).multiplyScalar(-1);
      const hit = raycastSolid(_pivot, _dir, state.armLength, colliders);
      const allowed = hit && !hit.inside ? Math.max(SPRING_ARM.minLength, hit.t - SPRING_ARM.wallMargin) : state.armLength;
      if (allowed < state.armCurrent) {
        state.armCurrent = allowed; // inward instant snap
      } else {
        state.armCurrent += (allowed - state.armCurrent) * Math.min(1, dt * SPRING_ARM.outwardLerp); // outward smooth lerp
      }
      worldCamera.position.copy(_pivot).addScaledVector(_dir, state.armCurrent);
      worldCamera.rotation.set(pitch * 0.55, yaw + Math.PI, 0, 'YXZ');
      worldCamera.updateMatrixWorld(true);
      // Parallax aim convergence: screen centre ray -> world point -> eye-pivot aim ray
      const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(worldCamera.quaternion);
      const target = worldCamera.position.clone().addScaledVector(camDir, AIM.convergenceDistance);
      state.aimRay.origin.copy(eye);
      state.aimRay.dir.copy(target).sub(eye).normalize();
      state.aimRay.camOrigin.copy(worldCamera.position);
      state.aimRay.fromBoom = true;
    } else if (eff === CAMERA_STATE.THIRD_PERSON_FRONT) {
      // Spring arm raycast forwards from pivot (camera in front, looking back at the character)
      _dir.copy(fwdFlat);
      const hit = raycastSolid(_pivot, _dir, state.armLength, colliders);
      const allowed = hit && !hit.inside ? Math.max(SPRING_ARM.minLength, hit.t - SPRING_ARM.wallMargin) : state.armLength;
      if (allowed < state.armCurrent) state.armCurrent = allowed;
      else state.armCurrent += (allowed - state.armCurrent) * Math.min(1, dt * SPRING_ARM.outwardLerp);
      worldCamera.position.copy(_pivot).addScaledVector(_dir, state.armCurrent);
      worldCamera.up.set(0, 1, 0);
      _target.set(input.position.x, input.position.y + H * 0.56, input.position.z).addScaledVector(rightH, sx * 0.45);
      worldCamera.lookAt(_target);
      worldCamera.updateMatrixWorld(true);
      // Inspection view: aim ray stays eye-origin along the aim direction.
      state.aimRay.origin.copy(eye);
      state.aimRay.dir.copy(_fwd).normalize();
      state.aimRay.camOrigin.copy(worldCamera.position);
      state.aimRay.fromBoom = false;
    } else {
      // FREE_CAM orbit around the character (focusY lets previews frame the mask up close).
      // Solid building volumes clamp the orbit distance so free cam never sits inside a wall.
      const o = state.orbit;
      const cp = Math.cos(o.pitch), sp = Math.sin(o.pitch);
      const focusY = o.focusY || H * 0.56;
      _target.set(input.position.x, input.position.y + focusY, input.position.z);
      _dir.set(Math.sin(o.yaw) * cp, sp, Math.cos(o.yaw) * cp);
      let dist = o.dist;
      const hit = raycastSolid(_target, _dir, dist, colliders);
      if (hit && !hit.inside) dist = Math.max(SPRING_ARM.minLength, hit.t - SPRING_ARM.wallMargin);
      else if (hit && hit.inside) dist = SPRING_ARM.minLength;
      state.orbitDist = dist;
      worldCamera.position.copy(_target).addScaledVector(_dir, dist);
      worldCamera.lookAt(_target);
      worldCamera.updateMatrixWorld(true);
      state.aimRay.origin.copy(eye);
      state.aimRay.dir.copy(_fwd).normalize();
      state.aimRay.camOrigin.copy(worldCamera.position);
      state.aimRay.fromBoom = false;
    }

    // Project the eye pivot to screen space for the flashbang overlay in third person.
    _v.copy(eye).project(worldCamera);
    state.effects.eyeProjected.visible = _v.z > -1 && _v.z < 1;
    state.effects.eyeProjected.x = (_v.x * 0.5 + 0.5);
    state.effects.eyeProjected.y = (-_v.y * 0.5 + 0.5);

    refreshCameras();
    return eff;
  }

  const _v = new THREE.Vector3();

  return {
    state,
    worldCamera,
    viewmodelCamera,
    colliders,
    setColliders(list) {
      // mutate the shared array in place so every closure (spring arm, forced-1P, free cam) sees the swap
      const next = list || [];
      colliders.length = 0;
      for (const c of next) colliders.push(c);
    },
    update,
    setAspect,
    setMode,
    cycleF5,
    setShoulder,
    effectiveMode,
    isFirstPerson,
    setVmOffset,
    setVmFov,
    setVmHand,
    setOrbit(yaw, pitch, dist, focusY = 0) {
      const o = state.orbit;
      o.yaw = yaw; o.pitch = clamp(pitch, -0.12, 1.15); o.dist = clamp(dist, 0.55, 9); o.focusY = focusY;
    },
    viewmodelOffsetMeters,
    applyViewmodelPlacement,
    triggerFlash,
    computeAimRay() { return state.aimRay; },
    setPlayerEffects(v) { state.playerEffects = !!v; },
  };
}
