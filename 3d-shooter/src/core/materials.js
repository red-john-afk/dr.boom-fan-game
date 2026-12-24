// 3d-shooter/src/core/materials.js
// 4 isolated shader categories + stencil-gated Fresnel rim material.
// Every material is registered so lighting presets and tuning profiles update uniforms in one place.

import * as THREE from 'three';
import { getSurfaceSet, getLUTs } from './textures.js';
import { getEnvironment, prebakeEnvironments } from './ibl.js';
import {
  CHARACTER_VERT, CHARACTER_FRAG, WEAPON_FRAG, ENV_VERT, ENV_FRAG, VFX_VERT, VFX_FRAG, RIM_VERT, RIM_FRAG,
} from './shaders.js';
import { PROFILES, LIGHTING_PRESETS, RIM_PRESETS } from './config.js';

const registry = [];
const lighting = { preset: 'studio', env: null };
const stencilDefaults = () => ({
  stencilWrite: true,
  stencilRef: 0,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
});

function register(material, bucket) {
  material.userData.bucket = bucket;
  material.userData.envUniforms = ['uEnv0', 'uEnv1', 'uEnv2', 'uEnv3'];
  registry.push(material);
  if (!lighting.env) lighting.env = getEnvironment(lighting.preset);
  const env = lighting.env;
  if (material.uniforms.uEnv0) {
    for (let i = 0; i < 4; i++) material.uniforms[`uEnv${i}`].value = env.levels[i];
    if (material.uniforms.uKeyDir) material.uniforms.uKeyDir.value.set(...env.keyDir);
    if (material.uniforms.uKeyColor) material.uniforms.uKeyColor.value.set(...env.keyColor);
  }
  return material;
}

function envUniforms() {
  if (!lighting.env) lighting.env = getEnvironment(lighting.preset);
  return {
    uEnv0: { value: lighting.env.levels[0] },
    uEnv1: { value: lighting.env.levels[1] },
    uEnv2: { value: lighting.env.levels[2] },
    uEnv3: { value: lighting.env.levels[3] },
  };
}

function profileUniforms(material, bucket, profileName) {
  const prof = PROFILES[bucket]?.[profileName] || PROFILES[bucket]?.default;
  if (!prof) return;
  material.userData.profile = profileName;
  for (const key of Object.keys(prof)) {
    const u = 'u' + key.charAt(0).toUpperCase() + key.slice(1);
    if (material.uniforms[u]) material.uniforms[u].value = prof[key];
  }
  // Per-material gain multipliers (e.g. darker brushed steel that still keeps sharp glints).
  if (bucket === 'character' || bucket === 'weapon') {
    if (material.userData.specMul) material.uniforms.uSpecGain.value *= material.userData.specMul;
    if (material.userData.diffuseMul) material.uniforms.uDiffuseGain.value *= material.userData.diffuseMul;
    if (material.userData.normalMul !== undefined) material.uniforms.uNormalScale.value *= material.userData.normalMul;
  }
}

export function applyProfile(material, profileName) {
  const bucket = material.userData.bucket;
  if (bucket === 'character' || bucket === 'weapon') profileUniforms(material, bucket, profileName);
}

export function setBucketProfile(bucket, profileName, filter = null) {
  for (const m of registry) {
    if (m.userData.bucket !== bucket) continue;
    if (bucket === 'character' || bucket === 'weapon') {
      if (filter && !filter(m)) continue;
      if (!PROFILES[bucket][profileName]) continue;
      profileUniforms(m, bucket, profileName);
    } else {
      profileUniforms(m, bucket, profileName);
    }
  }
}

export function setLightingPreset(name) {
  const env = getEnvironment(name);
  lighting.preset = name;
  lighting.env = env;
  for (const m of registry) {
    if (m.userData.envUniforms && m.uniforms.uEnv0) {
      for (let i = 0; i < 4; i++) m.uniforms[`uEnv${i}`].value = env.levels[i];
    }
    if (m.uniforms.uKeyDir) m.uniforms.uKeyDir.value.set(...env.keyDir);
    if (m.uniforms.uKeyColor) m.uniforms.uKeyColor.value.set(...env.keyColor);
    if (m.userData.bucket === 'environment') {
      if (m.uniforms.uAmbient) m.uniforms.uAmbient.value.set(...env.preset.floor.ambient);
      if (m.uniforms.uTint && m.userData.baseTint) {
        const t = m.userData.baseTint, f = env.preset.floor.tint;
        m.uniforms.uTint.value.set(t[0] * f[0], t[1] * f[1], t[2] * f[2]);
      }
    }
  }
  return env;
}

export function getLightingState() { return lighting; }

export function tickMaterials(timeSeconds) {
  for (const m of registry) {
    if (m.userData.bucket === 'vfx' && m.uniforms.uTime) m.uniforms.uTime.value = timeSeconds;
  }
}

// ---------------------------------------------------------------------------
// Character material (with tuning profile: 1P_viewmodel / 3P_worldmodel / menu_showcase)
// ---------------------------------------------------------------------------
export function createCharacterMaterial(opts = {}) {
  const surface = getSurfaceSet(opts.surface || 'panelSuit');
  const lut = getLUTs();
  const tint = opts.tint || [1, 1, 1];
  const mat = new THREE.ShaderMaterial({
    vertexShader: CHARACTER_VERT,
    fragmentShader: CHARACTER_FRAG,
    uniforms: {
      ...envUniforms(),
      uAlbedo: { value: surface.albedo },
      uMaer: { value: surface.maer },
      uNormal: { value: surface.normal },
      uDiffuseLUT: { value: lut.diffuse },
      uSkinLUT: { value: lut.skin },
      uTint: { value: new THREE.Vector3(tint[0], tint[1], tint[2]) },
      uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
      uKeyColor: { value: new THREE.Vector3(1, 1, 1) },
      uEmissiveColor: { value: new THREE.Vector3(...(opts.emissiveColor || [1.0, 0.65, 0.25])) },
      uEmissiveGain: { value: opts.emissiveGain ?? 0.0 },
      uMetallicScale: { value: opts.metallicScale ?? 1.0 },
      uRoughnessScale: { value: opts.roughnessScale ?? 1.0 },
      uNormalScale: { value: opts.normalScale ?? 1.0 },
      uSpecGain: { value: 1.0 },
      uDiffuseGain: { value: 1.0 },
      uRimGain: { value: 1.0 },
      uExposure: { value: 1.0 },
      uWaxGain: { value: opts.waxGain ?? 1.0 },
      uSkinMode: { value: opts.skinMode ? 1.0 : 0.0 },
      uBoost: { value: 0.0 },
      uTime: { value: 0.0 },
      uUvScale: { value: new THREE.Vector2(opts.uvScale?.[0] ?? 1, opts.uvScale?.[1] ?? 1) },
    },
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    ...stencilDefaults(),
  });
  register(mat, 'character');
  if (opts.specMul) mat.userData.specMul = opts.specMul;
  if (opts.diffuseMul) mat.userData.diffuseMul = opts.diffuseMul;
  mat.userData.normalMul = opts.normalScale ?? 1;
  mat.userData.normalScale = opts.normalScale ?? 1;
  profileUniforms(mat, 'character', opts.profile || 'menu_showcase');
  mat.userData.surface = opts.surface || 'panelSuit';
  return mat;
}

// ---------------------------------------------------------------------------
// Weapon bucket material (isolated tuning, no skin / wax)
// ---------------------------------------------------------------------------
export function createWeaponMaterial(opts = {}) {
  const surface = getSurfaceSet(opts.surface || 'brushedSteel');
  const lut = getLUTs();
  const tint = opts.tint || [0.7, 0.72, 0.76];
  const mat = new THREE.ShaderMaterial({
    vertexShader: CHARACTER_VERT,
    fragmentShader: WEAPON_FRAG,
    uniforms: {
      ...envUniforms(),
      uAlbedo: { value: surface.albedo },
      uMaer: { value: surface.maer },
      uNormal: { value: surface.normal },
      uDiffuseLUT: { value: lut.diffuse },
      uSkinLUT: { value: lut.skin },
      uTint: { value: new THREE.Vector3(tint[0], tint[1], tint[2]) },
      uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
      uKeyColor: { value: new THREE.Vector3(1, 1, 1) },
      uEmissiveColor: { value: new THREE.Vector3(...(opts.emissiveColor || [1.0, 0.72, 0.3])) },
      uEmissiveGain: { value: opts.emissiveGain ?? 0.0 },
      uMetallicScale: { value: opts.metallicScale ?? 1.0 },
      uRoughnessScale: { value: opts.roughnessScale ?? 1.0 },
      uNormalScale: { value: opts.normalScale ?? 1.0 },
      uSpecGain: { value: 1.0 },
      uDiffuseGain: { value: 1.0 },
      uRimGain: { value: 1.0 },
      uExposure: { value: 1.0 },
      uWaxGain: { value: 0.0 },
      uSkinMode: { value: 0.0 },
      uBoost: { value: 0.0 },
      uTime: { value: 0.0 },
      uUvScale: { value: new THREE.Vector2(opts.uvScale?.[0] ?? 1, opts.uvScale?.[1] ?? 1) },
    },
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    ...stencilDefaults(),
  });
  register(mat, 'weapon');
  if (opts.specMul) mat.userData.specMul = opts.specMul;
  if (opts.diffuseMul) mat.userData.diffuseMul = opts.diffuseMul;
  mat.userData.normalMul = opts.normalScale ?? 1;
  mat.userData.normalScale = opts.normalScale ?? 1;
  profileUniforms(mat, 'weapon', opts.profile || '3P_worldmodel');
  return mat;
}

// ---------------------------------------------------------------------------
// Environment bucket material (lower saturation / contrast value frame)
// ---------------------------------------------------------------------------
export function createEnvironmentMaterial(opts = {}) {
  const surface = getSurfaceSet(opts.surface || 'matteCloth');
  const lut = getLUTs();
  const tint = opts.tint || [1, 1, 1];
  const env = lighting.env || getEnvironment(lighting.preset);
  const mat = new THREE.ShaderMaterial({
    vertexShader: ENV_VERT,
    fragmentShader: ENV_FRAG,
    uniforms: {
      ...envUniforms(),
      uAlbedo: { value: opts.albedoTex || surface.albedo },
      uMaer: { value: surface.maer },
      uNormal: { value: surface.normal },
      uDiffuseLUT: { value: lut.diffuse },
      uTint: { value: new THREE.Vector3(tint[0], tint[1], tint[2]) },
      uKeyDir: { value: new THREE.Vector3(...env.keyDir) },
      uKeyColor: { value: new THREE.Vector3(...env.keyColor) },
      uAmbient: { value: new THREE.Vector3(...env.preset.floor.ambient) },
      uDiffuseGain: { value: 0.62 },
      uSpecGain: { value: 0.22 },
      uNormalScale: { value: 0.6 },
      uExposure: { value: 0.94 },
      uSaturation: { value: opts.saturation ?? 0.62 },
      uContrast: { value: opts.contrast ?? 0.86 },
      uOpacity: { value: opts.opacity ?? 1.0 },
      uUvScale: { value: new THREE.Vector2(opts.uvScale?.[0] ?? 1, opts.uvScale?.[1] ?? 1) },
    },
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    transparent: (opts.opacity ?? 1) < 1,
    depthWrite: (opts.opacity ?? 1) >= 1,
    ...stencilDefaults(),
  });
  mat.stencilWrite = false;
  register(mat, 'environment');
  profileUniforms(mat, 'environment', 'default');
  if (opts.tintFixed) {
    mat.userData.baseTint = null;
  } else {
    mat.userData.baseTint = tint.slice();
    const f = env.preset.floor.tint;
    mat.uniforms.uTint.value.set(tint[0] * f[0], tint[1] * f[1], tint[2] * f[2]);
  }
  return mat;
}

// ---------------------------------------------------------------------------
// VFX bucket material (unlit additive sockets / markers)
// ---------------------------------------------------------------------------
export function createVFXMaterial(opts = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VFX_VERT,
    fragmentShader: VFX_FRAG,
    uniforms: {
      uColor: { value: new THREE.Vector3(...(opts.color || [0.2, 0.9, 0.8])) },
      uIntensity: { value: opts.intensity ?? 1.4 },
      uTime: { value: 0 },
      uPulse: { value: opts.pulse ?? 1.0 },
      uRadial: { value: opts.radial ? 1.0 : 0.0 },
    },
    transparent: opts.transparent !== false,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  register(mat, 'vfx');
  return mat;
}

// ---------------------------------------------------------------------------
// Friend-or-Foe Fresnel rim material (stencil-gated additive pass)
// ---------------------------------------------------------------------------
export function createRimMaterial(kind = 'ENEMY', stencilRef = 1, boost = 0) {
  const lut = getLUTs();
  const p = RIM_PRESETS[kind] || RIM_PRESETS.ENEMY;
  const mat = new THREE.ShaderMaterial({
    vertexShader: RIM_VERT,
    fragmentShader: RIM_FRAG,
    uniforms: {
      uRimLUT: { value: p.lut === 'enemy' ? lut.rimEnemy : lut.rimAlly },
      uIntensity: { value: p.intensity },
      uDominance: { value: p.dominance },
      uPowerNear: { value: p.powerNear },
      uPowerFar: { value: p.powerFar },
      uGainNear: { value: p.gainNear },
      uGainFar: { value: p.gainFar },
      uDistNear: { value: p.distNear },
      uDistFar: { value: p.distFar },
      uHeight: { value: 1.8 },
      uGroundY: { value: 0.0 },
      uBoost: { value: boost },
    },
    side: THREE.DoubleSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    stencilWrite: true,
    stencilRef,
    stencilFunc: THREE.EqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  });
  mat.userData.rimKind = kind;
  return mat;
}

export function configureRimMaterial(mat, { kind, stencilRef, height, groundY, boost, enabled = true }) {
  const p = RIM_PRESETS[kind] || RIM_PRESETS.ENEMY;
  const lut = getLUTs();
  mat.uniforms.uRimLUT.value = p.lut === 'enemy' ? lut.rimEnemy : lut.rimAlly;
  mat.uniforms.uIntensity.value = p.intensity * (enabled ? 1 : 0);
  mat.uniforms.uDominance.value = p.dominance;
  mat.uniforms.uPowerNear.value = p.powerNear;
  mat.uniforms.uPowerFar.value = p.powerFar;
  mat.uniforms.uGainNear.value = p.gainNear;
  mat.uniforms.uGainFar.value = p.gainFar;
  mat.uniforms.uDistNear.value = p.distNear;
  mat.uniforms.uDistFar.value = p.distFar;
  mat.uniforms.uHeight.value = height;
  mat.uniforms.uGroundY.value = groundY;
  mat.uniforms.uBoost.value = boost;
  mat.stencilRef = stencilRef;
  mat.userData.rimKind = kind;
};

// Startup pre-bake for every procedural environment map and material LUT.
export function prebakeMaterials() {
  const envNames = prebakeEnvironments();
  lighting.env = getEnvironment(lighting.preset);
  getLUTs();
  return envNames;
}

export function presetHasLighting(name) { return !!LIGHTING_PRESETS[name]; }
