// 3d-shooter/src/core/config.js
// Shared tunables: camera / viewmodel, material profiles, lighting presets, LUT ramps, rim outline presets.

export const VIEWMODEL = Object.freeze({
  fovMin: 60,
  fovMax: 68,
  fovDefault: 60,
  // CS-style slider slots. X[-2.5, 2.5]=1, Y[-2, 2]=1, Z[-2, 2]=-1.
  offsets: Object.freeze({
    x: Object.freeze({ min: -2.5, max: 2.5, def: 1.0 }),
    y: Object.freeze({ min: -2.0, max: 2.0, def: 1.0 }),
    z: Object.freeze({ min: -2.0, max: 2.0, def: -1.0 }),
  }),
  metersPerX: 0.055,
  metersPerY: 0.05,
  metersPerZ: 0.04,
  depthRange: Object.freeze([0.0, 0.1]), // 1P viewmodel pass depth compression inside [0.0, 0.1]
  swapLockMs: 450, // hand-swap re-equip lock
  idleSwayBob: 0.0, // zero idle sway / bob in 1P viewmodel
  near: 0.02,
  far: 2.0,
});

export const SPRING_ARM = Object.freeze({
  defaultLength: 4.0,
  minLength: 0.28,
  wallMargin: 0.10,
  outwardLerp: 4.5, // per second; inward snap is instant
});

// Shoulder offsets for third person. X offset along the character's right vector, plus a small up offset.
export const SHOULDER = Object.freeze({ left: -0.45, center: 0.0, right: 0.45, up: 0.15 });

export const AIM = Object.freeze({
  minPitchDeg: -89,
  maxPitchDeg: 89,
  convergenceDistance: 30.0, // parallax aim target distance from the boom camera (metres)
});

// ---------------------------------------------------------------------------
// 4 isolated shader categories, each with its own tuning profiles.
// ---------------------------------------------------------------------------
export const PROFILES = Object.freeze({
  character: Object.freeze({
    '1P_viewmodel': Object.freeze({ diffuseGain: 0.96, specGain: 0.90, rimGain: 0.0, exposure: 1.02, normalScale: 0.75 }),
    '3P_worldmodel': Object.freeze({ diffuseGain: 1.0, specGain: 1.0, rimGain: 1.0, exposure: 1.0, normalScale: 1.0 }),
    'menu_showcase': Object.freeze({ diffuseGain: 0.98, specGain: 1.16, rimGain: 0.65, exposure: 1.0, normalScale: 1.0 }),
  }),
  weapon: Object.freeze({
    '1P_viewmodel': Object.freeze({ diffuseGain: 0.95, specGain: 1.0, rimGain: 0.0, exposure: 1.02, normalScale: 0.8 }),
    '3P_worldmodel': Object.freeze({ diffuseGain: 1.0, specGain: 1.06, rimGain: 1.0, exposure: 1.0, normalScale: 1.0 }),
    'menu_showcase': Object.freeze({ diffuseGain: 1.04, specGain: 1.16, rimGain: 0.65, exposure: 1.02, normalScale: 1.0 }),
  }),
  environment: Object.freeze({
    default: Object.freeze({ diffuseGain: 0.62, specGain: 0.22, rimGain: 0.0, exposure: 0.94, normalScale: 0.6 }),
  }),
  vfx: Object.freeze({
    default: Object.freeze({ exposure: 1.0 }),
  }),
});

// ---------------------------------------------------------------------------
// Half-Lambert Diffuse Falloff Gradient LUTs (linear RGB multipliers, x = 0..1).
// A dedicated Skin LUT shifts the shadow terminator warmer / redder.
// ---------------------------------------------------------------------------
export const DIFFUSE_LUT_STOPS = Object.freeze([
  [0.085, 0.105, 0.19],
  [0.30, 0.33, 0.45],
  [0.66, 0.66, 0.68],
  [1.03, 0.98, 0.90],
]);

export const SKIN_LUT_STOPS = Object.freeze([
  [0.19, 0.065, 0.05],
  [0.46, 0.19, 0.13],
  [0.80, 0.52, 0.37],
  [1.04, 0.85, 0.68],
]);

// Friend-or-Foe Fresnel angle-gradient LUTs (linear RGB, 0..1; intensity is applied in the shader).
export const RIM_LUT_STOPS = Object.freeze({
  enemy: Object.freeze([
    [0.26, 0.015, 0.008],
    [0.86, 0.10, 0.02],
    [1.0, 0.36, 0.08],
    [1.0, 0.72, 0.22],
  ]),
  ally: Object.freeze([
    [0.02, 0.14, 0.24],
    [0.08, 0.45, 0.72],
    [0.28, 0.78, 0.98],
    [0.72, 0.96, 1.0],
  ]),
});

// Rim pass rule sets: enemy dominance + distance scaling (wider/stronger rim as distance grows).
export const RIM_PRESETS = Object.freeze({
  ENEMY: Object.freeze({
    lut: 'enemy', dominance: 1.0, intensity: 0.82,
    powerNear: 2.6, powerFar: 1.5, gainNear: 0.36, gainFar: 0.80,
    distNear: 1.2, distFar: 14.0,
  }),
  ALLY: Object.freeze({
    lut: 'ally', dominance: 0.36, intensity: 1.35,
    powerNear: 3.6, powerFar: 2.2, gainNear: 0.62, gainFar: 1.10,
    distNear: 1.2, distFar: 14.0,
  }),
});

// ---------------------------------------------------------------------------
// Single shared panoramic HDR studio/sky environment generators (4 lighting presets).
// ---------------------------------------------------------------------------
export const LIGHTING_PRESETS = Object.freeze({
  studio: Object.freeze({
    label: 'Studio Neutral',
    background: '#0e1219',
    keyDir: [0.45, 0.78, 0.55],
    keyColor: [0.90, 0.91, 0.95],
    sunDir: [0.45, 0.80, 0.50], sunColor: [1.0, 0.90, 0.76], sunSharp: 150, sunIntensity: 18,
    fillDir: [-0.62, 0.35, -0.35], fillColor: [0.42, 0.60, 0.95], fillSharp: 4, fillIntensity: 1.1,
    rimDir: [-0.30, 0.55, -0.80], rimColor: [1.0, 0.82, 0.62], rimSharp: 24, rimIntensity: 4.5,
    zenith: [0.24, 0.34, 0.54], horizon: [0.62, 0.60, 0.58], groundCol: [0.085, 0.095, 0.125], skyGain: 0.52,
    floor: { tint: [0.80, 0.84, 0.92], ambient: [0.20, 0.23, 0.30] },
  }),
  noon: Object.freeze({
    label: 'Hard Noon',
    background: '#16202b',
    keyDir: [0.25, 0.92, 0.30],
    keyColor: [1.06, 1.02, 0.94],
    sunDir: [0.25, 0.94, 0.28], sunColor: [1.0, 0.95, 0.84], sunSharp: 220, sunIntensity: 26,
    fillDir: [-0.55, 0.45, 0.35], fillColor: [0.55, 0.70, 0.95], fillSharp: 5, fillIntensity: 1.3,
    rimDir: [0.2, 0.35, -0.9], rimColor: [0.85, 0.92, 1.0], rimSharp: 18, rimIntensity: 3.0,
    zenith: [0.30, 0.48, 0.78], horizon: [0.74, 0.80, 0.86], groundCol: [0.11, 0.12, 0.14], skyGain: 1.0,
    floor: { tint: [0.86, 0.86, 0.84], ambient: [0.26, 0.28, 0.31] },
  }),
  dusk: Object.freeze({
    label: 'Dusk Rim',
    background: '#150f17',
    keyDir: [0.78, 0.38, 0.42],
    keyColor: [1.08, 0.78, 0.58],
    sunDir: [0.80, 0.34, 0.40], sunColor: [1.0, 0.56, 0.26], sunSharp: 90, sunIntensity: 22,
    fillDir: [-0.55, 0.40, 0.30], fillColor: [0.55, 0.32, 0.72], fillSharp: 4, fillIntensity: 1.2,
    rimDir: [-0.55, 0.42, -0.72], rimColor: [0.95, 0.52, 0.85], rimSharp: 20, rimIntensity: 5.0,
    zenith: [0.18, 0.14, 0.36], horizon: [0.76, 0.38, 0.30], groundCol: [0.09, 0.07, 0.10], skyGain: 0.78,
    floor: { tint: [0.84, 0.76, 0.76], ambient: [0.24, 0.17, 0.19] },
  }),
  night: Object.freeze({
    label: 'Cold Night',
    background: '#080b12',
    keyDir: [-0.40, 0.72, 0.55],
    keyColor: [0.66, 0.80, 1.02],
    sunDir: [-0.42, 0.74, 0.52], sunColor: [0.62, 0.78, 1.0], sunSharp: 120, sunIntensity: 14,
    fillDir: [0.60, 0.25, 0.35], fillColor: [0.22, 0.38, 0.52], fillSharp: 4, fillIntensity: 0.9,
    rimDir: [0.45, 0.40, -0.80], rimColor: [0.36, 0.74, 1.0], rimSharp: 26, rimIntensity: 4.2,
    zenith: [0.08, 0.14, 0.30], horizon: [0.22, 0.30, 0.42], groundCol: [0.04, 0.05, 0.08], skyGain: 0.72,
    floor: { tint: [0.72, 0.80, 0.92], ambient: [0.14, 0.18, 0.26] },
  }),
});

// ---------------------------------------------------------------------------
// Movement / ballistics presets.
// ---------------------------------------------------------------------------
export const MOVEMENT_PRESETS = Object.freeze({
  cs2: Object.freeze({
    key: 'cs2',
    label: 'CS2 Momentum',
    tickHz: 128,
    runSpeeds: Object.freeze({ none: 6.35, knife: 6.35, rifle: 5.46, pistol: 6.10, heavy: 5.21 }),
    crouchSpeedScale: 0.34,
    sv_accelerate: 5.5, // friction slide, counter-strafe required
    sv_friction: 5.2,
    sv_stopSpeed: 1.9,
    sv_airaccelerate: 12,
    airWishSpeedCap: 0.76,
    gravity: 16.0,
    jumpSpeed: 5.0,
    recoilResetMs: 200,
    tagging: Object.freeze({ model: 'power', directImpair: 0.52, wallbangImpair: 0.30, rampMs: 0, decayMs: 180 }),
  }),
  valorant: Object.freeze({
    key: 'valorant',
    label: 'Valorant Snappy',
    tickHz: 128,
    runSpeeds: Object.freeze({ none: 6.75, knife: 6.75, rifle: 6.75, pistol: 6.75, heavy: 6.75 }),
    crouchSpeedScale: 0.34,
    accelTauMs: 38, // near-instant start
    stopTauMs: 32, // near-instant stop
    airControlScale: 0.35,
    gravity: 16.0,
    jumpSpeed: 4.6,
    recoilResetMs: 375,
    // 70% direct / 25% wallbang, ramped tagging curve (speed retained).
    tagging: Object.freeze({ model: 'valorant', directRetain: 0.70, wallbangRetain: 0.75, wallbangSlow: 0.25, rampMs: 140, decayMs: 220 }),
  }),
});

export const TAGGING_NOTE = 'speed multiplier retained after a tag; 1.0 = untagged';

export const STATS_TIMEOUT_NOTE = 'Math.min(dt, 0.05) every frame';
