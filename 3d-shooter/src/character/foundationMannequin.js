// 3d-shooter/src/character/foundationMannequin.js
// Prompt 0 showcase body: a neutral "Foundation Mannequin" (NOT a hero) that exercises every shared module:
// hierarchy contract, MAER/normal/Skin-LUT materials, cloth/hair chains, hitgroups, VFX sockets,
// 3P test carbine prop and the isolated 1P viewmodel rig.

import * as THREE from 'three';
import { LAYERS } from '../core/constants.js';
import { ZONE, applyVertexZone } from '../core/textures.js';
import { createCharacterMaterial, createWeaponMaterial } from '../core/materials.js';
import {
  createCharacterRig, buildHead, buildTorso, buildLimbs, buildDynamicCloth, attachVFXSockets, getViewmodelRig,
} from './characterBase.js';

const HALF_PI = Math.PI / 2;
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cap = (r, total, radial = 12, caps = 5) => new THREE.CapsuleGeometry(r, Math.max(0.002, total - 2 * r), caps, radial);
const sph = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);

const MATERIAL_DEFS = {
  suit: { bucket: 'character', surface: 'panelSuit', tint: [0.30, 0.34, 0.42], uvScale: [2.2, 2.2] },
  armor: { bucket: 'character', surface: 'brushedSteel', tint: [0.70, 0.74, 0.82], uvScale: [1.5, 1.5] },
  dark: { bucket: 'character', surface: 'darkSteel', tint: [0.30, 0.33, 0.40], uvScale: [1.6, 1.6] },
  accent: { bucket: 'character', surface: 'carCoatFlake', tint: [0.16, 0.52, 0.78], uvScale: [1.4, 1.4] },
  leather: { bucket: 'character', surface: 'leatherGrain', tint: [0.50, 0.40, 0.34], uvScale: [1.8, 1.8] },
  skin: { bucket: 'character', surface: 'leatherGrain', tint: [0.64, 0.48, 0.40], skinMode: true, waxGain: 0.8, normalScale: 0.42, uvScale: [1.6, 1.6] },
  cloth: { bucket: 'character', surface: 'diamondLinen', tint: [0.20, 0.26, 0.42], uvScale: [2.0, 1.6], doubleSide: true },
  ribbon: { bucket: 'character', surface: 'ribbedKnit', tint: [0.18, 0.22, 0.32], uvScale: [1, 2], doubleSide: true },
  gunMetal: { bucket: 'weapon', surface: 'brushedSteel', tint: [0.50, 0.54, 0.60], uvScale: [1.5, 1.5] },
  gunDark: { bucket: 'weapon', surface: 'darkSteel', tint: [0.25, 0.27, 0.32], uvScale: [1.6, 1.6] },
  gunAccent: { bucket: 'weapon', surface: 'goldPlate', tint: [0.86, 0.64, 0.28], uvScale: [1.2, 1.2] },
};

function headSpecs(rig) {
  const m = rig.materials;
  return [
    { parent: 'Head_Group', name: 'head_core', geometry: cap(0.098, 0.262, 16, 6), material: m.skin, position: [0, 0.070, 0.012], zone: ZONE.SKIN_SOFT, hideFP: true },
    { parent: 'Head_Group', name: 'head_visor', geometry: box(0.16, 0.042, 0.03), material: m.dark, position: [0, 0.084, 0.098], zone: ZONE.HARD, hideFP: true },
    { parent: 'Head_Group', name: 'head_brow', geometry: box(0.17, 0.024, 0.055), material: m.armor, position: [0, 0.118, 0.062], zone: ZONE.HARD, hideFP: true },
    { parent: 'Head_Group', name: 'head_jaw', geometry: box(0.12, 0.034, 0.07), material: m.armor, position: [0, 0.024, 0.078], zone: ZONE.HARD, hideFP: true },
    { parent: 'Head_Group', name: 'head_ear_L', geometry: cyl(0.032, 0.032, 0.028, 12), material: m.armor, position: [0.102, 0.068, 0.012], rotation: [0, 0, HALF_PI], zone: ZONE.HARD, hideFP: true },
    { parent: 'Head_Group', name: 'head_ear_R', geometry: cyl(0.032, 0.032, 0.028, 12), material: m.armor, position: [-0.102, 0.068, 0.012], rotation: [0, 0, HALF_PI], zone: ZONE.HARD, hideFP: true },
  ];
}

function torsoSpecs(rig) {
  const m = rig.materials;
  return [
    { parent: 'Neck', name: 'neck', geometry: cap(0.048, 0.11, 12, 4), material: m.skin, position: [0, 0.015, 0], zone: ZONE.SKIN, hideFP: true },
    { parent: 'Torso_Group', name: 'chest', geometry: box(0.40, 0.30, 0.24), material: m.suit, position: [0, 0.085, 0], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'chest_plate', geometry: box(0.34, 0.19, 0.055), material: m.armor, position: [0, 0.105, 0.118], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'chest_yoke', geometry: box(0.47, 0.07, 0.23), material: m.armor, position: [0, 0.222, 0], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'collar', geometry: cyl(0.105, 0.125, 0.075, 14), material: m.dark, position: [0, 0.262, 0], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'emblem', geometry: box(0.075, 0.075, 0.02), material: m.accent, position: [0, 0.128, 0.152], rotation: [0, 0, Math.PI / 4], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'backpack', geometry: box(0.24, 0.22, 0.08), material: m.dark, position: [0, 0.10, -0.152], zone: ZONE.HARD, hideFP: true },
    { parent: 'Spine', name: 'belly', geometry: box(0.30, 0.20, 0.20), material: m.suit, position: [0, 0.02, 0], zone: ZONE.HARD, hideFP: true },
    { parent: 'Hips', name: 'pelvis', geometry: box(0.30, 0.15, 0.21), material: m.dark, position: [0, -0.02, 0], zone: ZONE.HARD },
    { parent: 'Hips', name: 'belt', geometry: box(0.325, 0.055, 0.235), material: m.armor, position: [0, 0.042, 0], zone: ZONE.HARD },
    { parent: 'Hips', name: 'buckle', geometry: box(0.065, 0.06, 0.02), material: m.accent, position: [0, 0.042, 0.122], zone: ZONE.HARD },
    { parent: 'Hips', name: 'holster', geometry: box(0.06, 0.125, 0.085), material: m.leather, position: [-0.19, -0.025, 0.02], zone: ZONE.HARD },
    { parent: 'Shoulder_L', name: 'shoulder_pad_L', geometry: sph(0.088, 12, 8), material: m.armor, position: [0, 0.02, 0], scale: [1.12, 0.82, 1.12], zone: ZONE.HARD, hideFP: true },
    { parent: 'Shoulder_R', name: 'shoulder_pad_R', geometry: sph(0.088, 12, 8), material: m.armor, position: [0, 0.02, 0], scale: [1.12, 0.82, 1.12], zone: ZONE.HARD, hideFP: true },
    { parent: 'Garment_Dynamic', name: 'cape_collar', geometry: box(0.60, 0.05, 0.035), material: m.armor, position: [0, 0.012, -0.008], zone: ZONE.HARD, hideFP: true },
  ];
}

function limbSpecs(rig) {
  const m = rig.materials;
  const d = rig.dims;
  const k = d.scale;
  const L1 = d.upperArmLen, L2 = d.forearmLen;
  const T1 = d.thighLen, T2 = d.shinLen;
  const specs = [];
  for (const [tag, side] of [['_L', 1], ['_R', -1]]) {
    // Arms (hidden in 1P; the camera looks out from the eye pivot)
    specs.push(
      { parent: 'UpperArm' + tag, name: 'upperarm' + tag, geometry: cap(0.060 * k, L1, 12, 5), material: m.suit, position: [0, -L1 / 2, 0], zone: ZONE.HARD, hideFP: true },
      { parent: 'Forearm' + tag, name: 'elbow' + tag, geometry: sph(0.066 * k, 12, 8), material: m.dark, position: [0, 0, 0], zone: ZONE.HARD, hideFP: true },
      { parent: 'Forearm' + tag, name: 'forearm' + tag, geometry: cap(0.055 * k, L2, 12, 5), material: m.armor, position: [0, -L2 / 2, 0], zone: ZONE.HARD, hideFP: true },
      { parent: 'Forearm' + tag, name: 'wrist_cuff' + tag, geometry: cyl(0.058 * k, 0.056 * k, 0.035, 12), material: m.dark, position: [0, -L2 + 0.028, 0], zone: ZONE.HARD, hideFP: true },
      { parent: 'Hand' + tag, name: 'hand' + tag, geometry: box(0.075, 0.085, 0.060), material: m.skin, position: [0, -0.045, 0], zone: ZONE.SKIN, hideFP: true },
    );
    // Legs (visible in 1P when looking down)
    specs.push(
      { parent: 'UpperLeg' + tag, name: 'thigh' + tag, geometry: cap(0.090 * k, T1, 14, 5), material: m.suit, position: [0, -T1 / 2, 0], zone: ZONE.HARD },
      { parent: 'UpperLeg' + tag, name: 'thigh_plate' + tag, geometry: box(0.135, 0.17, 0.05), material: m.armor, position: [0, -0.13, 0.078], zone: ZONE.HARD },
      { parent: 'UpperLeg' + tag, name: 'thigh_strap' + tag, geometry: box(0.155, 0.03, 0.06), material: m.dark, position: [0, -0.27, 0.052], zone: ZONE.HARD },
      { parent: 'LowerLeg' + tag, name: 'knee' + tag, geometry: sph(0.084 * k, 12, 8), material: m.armor, position: [0, 0, 0.02], scale: [1, 1.05, 1.1], zone: ZONE.HARD },
      { parent: 'LowerLeg' + tag, name: 'shin' + tag, geometry: cap(0.072 * k, T2, 14, 5), material: m.suit, position: [0, -T2 / 2, 0], zone: ZONE.HARD },
      { parent: 'LowerLeg' + tag, name: 'shin_guard' + tag, geometry: box(0.10, 0.20, 0.045), material: m.armor, position: [0, -0.13, 0.068], zone: ZONE.HARD },
      { parent: 'Foot' + tag, name: 'boot' + tag, geometry: box(0.13, 0.062, 0.25), material: m.dark, position: [0, -d.ankleRest + 0.031, 0.05], zone: ZONE.HARD },
      { parent: 'Foot' + tag, name: 'boot_toe' + tag, geometry: box(0.134, 0.05, 0.07), material: m.armor, position: [0, -d.ankleRest + 0.028, 0.158], zone: ZONE.HARD },
    );
  }
  return specs;
}

function clothSpecs(rig) {
  const m = rig.materials;
  const k = rig.dims.scale;
  return {
    solver: { seed: 20260 },
    chains: [
      { name: 'cape_L', parentGroup: 'Garment_Dynamic', anchorPos: [-0.28 * k, 0, -0.01], boneCount: 5, segmentLength: 0.21 * k, width: 0.30, material: m.cloth, stiffness: 0.95, damping: 0.965, drag: 0.34, radius: 0.025, windScale: 1.0 },
      { name: 'cape_C', parentGroup: 'Garment_Dynamic', anchorPos: [0, 0, -0.018], boneCount: 5, segmentLength: 0.215 * k, width: 0.30, material: m.cloth, stiffness: 0.95, damping: 0.965, drag: 0.34, radius: 0.025, windScale: 1.0 },
      { name: 'cape_R', parentGroup: 'Garment_Dynamic', anchorPos: [0.28 * k, 0, -0.01], boneCount: 5, segmentLength: 0.21 * k, width: 0.30, material: m.cloth, stiffness: 0.95, damping: 0.965, drag: 0.34, radius: 0.025, windScale: 1.0 },
      { name: 'hair_L1', parentGroup: 'Head_Group', anchorPos: [0.05 * k, 0.165 * k, -0.078 * k], boneCount: 4, segmentLength: 0.09 * k, width: 0.055, material: m.ribbon, stiffness: 0.9, damping: 0.96, drag: 0.22, radius: 0.018, windScale: 0.7, flutter: 0.6 },
      { name: 'hair_L2', parentGroup: 'Head_Group', anchorPos: [0.088 * k, 0.135 * k, -0.060 * k], boneCount: 4, segmentLength: 0.085 * k, width: 0.05, material: m.ribbon, stiffness: 0.9, damping: 0.96, drag: 0.22, radius: 0.018, windScale: 0.7, flutter: 0.6 },
      { name: 'hair_R1', parentGroup: 'Head_Group', anchorPos: [-0.05 * k, 0.165 * k, -0.078 * k], boneCount: 4, segmentLength: 0.09 * k, width: 0.055, material: m.ribbon, stiffness: 0.9, damping: 0.96, drag: 0.22, radius: 0.018, windScale: 0.7, flutter: 0.6 },
      { name: 'hair_R2', parentGroup: 'Head_Group', anchorPos: [-0.088 * k, 0.135 * k, -0.060 * k], boneCount: 4, segmentLength: 0.085 * k, width: 0.05, material: m.ribbon, stiffness: 0.9, damping: 0.96, drag: 0.22, radius: 0.018, windScale: 0.7, flutter: 0.6 },
    ],
  };
}

function socketSpecs() {
  return [
    { name: 'Chest', parent: 'Torso_Group', position: [0, 0.13, 0.17], boneHideFP: true },
    { name: 'Head', parent: 'Head_Group', position: [0, 0.095, 0.02], boneHideFP: true },
    { name: 'Palm_L', parent: 'Hand_L', position: [0, -0.068, 0.022], color: [0.3, 0.95, 0.85], boneHideFP: true },
    { name: 'Palm_R', parent: 'Hand_R', position: [0, -0.068, 0.022], color: [0.3, 0.95, 0.85], boneHideFP: true },
    { name: 'Back', parent: 'Torso_Group', position: [0, 0.19, -0.17], boneHideFP: true },
    { name: 'Foot_L', parent: 'Foot_L', position: [0, -0.031, 0.10], color: [0.95, 0.72, 0.3] },
    { name: 'Foot_R', parent: 'Foot_R', position: [0, -0.031, 0.10], color: [0.95, 0.72, 0.3] },
  ];
}

// ---------------------------------------------------------------------------
// 3P test carbine prop (decoupled holder parented to rig.root, driven by AnimGraph 2)
// Local +Z = muzzle direction. Sockets: RightGrip, LeftGrip, MagWell, Muzzle.
// ---------------------------------------------------------------------------
function buildWeapon3P(rig) {
  const gm = rig.weaponMaterials.gunMetal, gd = rig.weaponMaterials.gunDark, ga = rig.weaponMaterials.gunAccent;
  const group = new THREE.Group();
  group.name = 'Weapon3P';
  rig.root.add(group);
  const P = (name, geometry, material, position, rotation) => rig.addMesh({
    parent: group, name, geometry, material, position, rotation, zone: ZONE.HARD, weapon: true, rim: true,
  });
  P('receiver', box(0.052, 0.086, 0.30), gm, [0, 0.02, 0.06]);
  P('handguard', box(0.048, 0.056, 0.22), gd, [0, 0.032, 0.315]);
  P('barrel', cyl(0.012, 0.012, 0.20, 10), gm, [0, 0.034, 0.512], [HALF_PI, 0, 0]);
  P('muzzle', cyl(0.018, 0.016, 0.05, 10), ga, [0, 0.034, 0.622], [HALF_PI, 0, 0]);
  P('stock', box(0.042, 0.095, 0.20), gm, [0, 0.012, -0.17]);
  P('buttpad', box(0.05, 0.11, 0.028), gd, [0, 0.0, -0.276]);
  P('magazine', box(0.032, 0.15, 0.062), gd, [0, -0.078, 0.078], [-0.22, 0, 0]);
  P('grip', box(0.034, 0.10, 0.045), gd, [0, -0.072, -0.035], [0.28, 0, 0]);
  P('rail', box(0.024, 0.018, 0.34), gd, [0, 0.070, 0.10]);
  P('sight', box(0.028, 0.042, 0.06), gm, [0, 0.098, 0.02]);
  P('accent_strip', box(0.020, 0.012, 0.08), ga, [0, 0.02, 0.30]);

  const mk = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); group.add(o); return o; };
  const sockets = {
    rightGrip: mk('RightGrip', 0, -0.012, -0.022),
    leftGrip: mk('LeftGrip', 0, 0.004, 0.30),
    magWell: mk('MagWell', 0, -0.085, 0.085),
    muzzle: mk('Muzzle', 0, 0.034, 0.655),
  };
  return { group, sockets, category: 'rifle', side: 'right' };
}

// ---------------------------------------------------------------------------
// Isolated 1P viewmodel rig (arms + test carbine in camera space; rendered in its own pass)
// ---------------------------------------------------------------------------
function buildViewmodel(rig) {
  const vmChars = ['suit', 'armor', 'dark', 'skin', 'leather'];
  const vmMats = {};
  const materials = [];
  for (const key of vmChars) {
    const def = MATERIAL_DEFS[key];
    const mat = createCharacterMaterial({ ...def, profile: '1P_viewmodel' });
    mat.stencilWrite = false;
    vmMats[key] = mat; materials.push(mat);
  }
  // 1P weapon materials: slightly cooler / rougher so near-camera metallic does not blow out warm
  const vmWeaponDefs = {
    gunMetal: { bucket: 'weapon', surface: 'darkSteel', tint: [0.52, 0.56, 0.64], uvScale: [1.5, 1.5] },
    gunDark: { bucket: 'weapon', surface: 'darkSteel', tint: [0.24, 0.26, 0.31], uvScale: [1.6, 1.6] },
    gunAccent: { bucket: 'weapon', surface: 'goldPlate', tint: [0.82, 0.62, 0.28], uvScale: [1.2, 1.2] },
  };
  for (const key of ['gunMetal', 'gunDark', 'gunAccent']) {
    const def = vmWeaponDefs[key];
    const mat = createWeaponMaterial({ ...def, profile: '1P_viewmodel', roughnessScale: 1.2, metallicScale: 0.75 });
    mat.stencilWrite = false;
    vmMats[key] = mat; materials.push(mat);
  }
  const vmSuit = vmMats.suit, vmGlove = vmMats.dark, vmGunMetal = vmMats.gunMetal, vmGunDark = vmMats.gunDark, vmGunAccent = vmMats.gunAccent;

  const root = new THREE.Group();
  root.name = 'ViewmodelRig';
  const model = new THREE.Group();
  model.name = 'ViewmodelModel';
  root.add(model);

  const add = (parent, name, geometry, material, position, rotation, zone) => {
    applyVertexZone(geometry, zone || ZONE.HARD);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.layers.set(LAYERS.WORLD);
    if (position) mesh.position.set(position[0], position[1], position[2]);
    if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    parent.add(mesh);
    return mesh;
  };

  // Test carbine (slightly simplified 3P prop, same silhouette language)
  add(model, 'vm_receiver', box(0.052, 0.086, 0.30), vmGunMetal, [0, 0.02, 0.06]);
  add(model, 'vm_handguard', box(0.048, 0.056, 0.22), vmGunDark, [0, 0.032, 0.315]);
  add(model, 'vm_barrel', cyl(0.012, 0.012, 0.20, 10), vmGunMetal, [0, 0.034, 0.512], [HALF_PI, 0, 0]);
  add(model, 'vm_muzzle', cyl(0.018, 0.016, 0.05, 10), vmGunAccent, [0, 0.034, 0.622], [HALF_PI, 0, 0]);
  add(model, 'vm_stock', box(0.042, 0.095, 0.20), vmGunMetal, [0, 0.012, -0.17]);
  add(model, 'vm_mag', box(0.032, 0.15, 0.062), vmGunDark, [0, -0.078, 0.078], [-0.22, 0, 0]);
  add(model, 'vm_grip', box(0.034, 0.10, 0.045), vmGunDark, [0, -0.072, -0.035], [0.28, 0, 0]);
  add(model, 'vm_rail', box(0.024, 0.018, 0.34), vmGunDark, [0, 0.070, 0.10]);
  add(model, 'vm_sight', box(0.028, 0.042, 0.06), vmGunMetal, [0, 0.098, 0.02]);
  add(model, 'vm_accent', box(0.020, 0.012, 0.08), vmGunAccent, [0, 0.02, 0.30]);

  // Arms: capsule forearms from elbows (off-screen) to gloved hands on grip / handguard.
  const limbBetween = (a, b, radius, material, name) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    const geo = new THREE.CapsuleGeometry(radius, Math.max(0.01, len - radius * 2), 4, 12);
    const mesh = add(model, name, geo, material);
    mesh.position.copy(va).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  };
  limbBetween([0.17, -0.26, -0.26], [0.035, -0.055, -0.035], 0.043, vmSuit, 'vm_forearm_R');
  add(model, 'vm_hand_R', box(0.072, 0.082, 0.066), vmGlove, [0.012, -0.038, -0.018], [0.15, 0, 0.1]);
  limbBetween([-0.18, -0.22, 0.02], [-0.03, -0.015, 0.27], 0.040, vmSuit, 'vm_forearm_L');
  add(model, 'vm_hand_L', box(0.074, 0.075, 0.085), vmGlove, [-0.006, 0.002, 0.285], [0, 0.1, -0.25]);

  const muzzle = new THREE.Object3D();
  muzzle.name = 'VMMuzzle';
  muzzle.position.set(0, 0.034, 0.655);
  model.add(muzzle);

  const VM_SCALE = 0.8;
  model.scale.set(VM_SCALE, VM_SCALE, VM_SCALE);
  return {
    root, model, muzzle, materials,
    setSide(side) { model.scale.set(side === 'left' ? -VM_SCALE : VM_SCALE, VM_SCALE, VM_SCALE); },
  };
}

// ---------------------------------------------------------------------------
// Public factory: Foundation Mannequin (Prompt 0 showcase body)
// ---------------------------------------------------------------------------
export function createFoundationMannequin(opts = {}) {
  const rig = createCharacterRig({
    id: 'foundation_mannequin',
    name: 'Foundation Mannequin',
    height: 1.80,
    faction: opts.faction || 'ENEMY',
    materialDefs: MATERIAL_DEFS,
    profile: opts.profile || 'menu_showcase',
    weaponProfile: '3P_worldmodel',
  });

  buildHead(rig, headSpecs(rig));
  buildTorso(rig, torsoSpecs(rig));
  buildLimbs(rig, limbSpecs(rig));
  buildDynamicCloth(rig, clothSpecs(rig));
  attachVFXSockets(rig, socketSpecs());

  rig.weapon3P = buildWeapon3P(rig);
  rig.viewmodel = buildViewmodel(rig);

  return rig;
}

export { getViewmodelRig };
