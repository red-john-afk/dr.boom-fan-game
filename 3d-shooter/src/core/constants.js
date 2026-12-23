// 3d-shooter/src/core/constants.js
// Locked engine / unit / contract constants for the 3D stylized tactical-shooter pipeline.

export const ENGINE = Object.freeze({
  name: 'Three.js (WebGL2, THREE.WebGLRenderer)',
  version: '0.188.0',
  revision: '188',
  source: 'npm registry tarball three-0.188.0.tgz (build/three.module.js + build/three.core.js)',
  vendoredAt: 'vendor/three/',
  buildStep: 'none (static ES modules + importmap)',
});

// 1 unit = 1.0 m. Right-handed, Y-up, +Z forward (front face). Ground contact at Y = 0.00 m.
export const CAPSULE = Object.freeze({
  refHeight: 1.80,
  crouchHeight: 1.35,
  crouchRatio: 0.75,
  diameter: 0.60,
  radius: 0.30,
  eyeRatio: 0.889, // 1.80 m * 0.889 = 1.6002 m (~1.60 m eye / camera pivot)
  eyeHeight: 1.80 * 0.889,
  hipsRatio: 0.53,
});

export const HITGROUPS = Object.freeze({
  HEAD: Object.freeze({ id: 'HEAD', label: 'Head', mult: 4.0, color: 0xffd24a }),
  CHEST_ARMS: Object.freeze({ id: 'CHEST_ARMS', label: 'Chest & Arms', mult: 1.0, color: 0x59d6ff }),
  STOMACH_PELVIS: Object.freeze({ id: 'STOMACH_PELVIS', label: 'Stomach & Pelvis', mult: 1.25, color: 0xff9f43 }),
  LEGS: Object.freeze({ id: 'LEGS', label: 'Legs', mult: 0.75, color: 0x9dff6b }),
});

export const HITGROUP_ORDER = Object.freeze(['HEAD', 'CHEST_ARMS', 'STOMACH_PELVIS', 'LEGS']);

// Render layers. WORLD = main opaque pass, RIM = friend-or-foe Fresnel pass, HITGROUP = reserved debug layer.
export const LAYERS = Object.freeze({ WORLD: 0, RIM: 1, HITGROUP: 2 });

// Stencil IDs written in the main pass and tested by the Fresnel rim pass.
export const STENCIL = Object.freeze({ NONE: 0, ENEMY: 1, ALLY: 2 });

export const CAMERA_STATE = Object.freeze({
  FIRST_PERSON: 'FIRST_PERSON',
  THIRD_PERSON_BACK: 'THIRD_PERSON_BACK',
  THIRD_PERSON_FRONT: 'THIRD_PERSON_FRONT',
  FREE_CAM: 'FREE_CAM',
});

export const F5_CYCLE = Object.freeze([
  CAMERA_STATE.FIRST_PERSON,
  CAMERA_STATE.THIRD_PERSON_BACK,
  CAMERA_STATE.THIRD_PERSON_FRONT,
  CAMERA_STATE.FREE_CAM,
]);

export const FIXED_HZ = 128; // fixed simulation tick (>= 64 Hz required)
export const SHADER_BUCKETS = Object.freeze(['character', 'weapon', 'environment', 'vfx']);
