// 3d-shooter/src/character/foundationMannequin.js
// Prompt 0 showcase body: a neutral "Foundation Mannequin" (NOT a hero) that exercises every shared module:
// hierarchy contract, MAER/normal/Skin-LUT materials, cloth/hair chains, hitgroups, VFX sockets,
// bare articulated hands and the isolated 1P Hands pass. Unarmed: no carbine, no holster, no weapon bucket.

import * as THREE from 'three';
import { LAYERS } from '../core/constants.js';
import { ZONE, applyVertexZone } from '../core/textures.js';
import { createCharacterMaterial } from '../core/materials.js';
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
    { parent: 'Torso_Group', name: 'chest', geometry: cap(0.135, 0.34, 16, 6), material: m.suit, position: [0, 0.095, 0], scale: [1.32, 1, 0.82], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'chest_plate', geometry: sph(0.135, 16, 10), material: m.armor, position: [0, 0.135, 0.040], scale: [1.14, 0.82, 0.62], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'chest_yoke', geometry: cap(0.060, 0.44, 14, 4), material: m.armor, position: [0, 0.222, 0], rotation: [0, 0, HALF_PI], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'collar', geometry: cyl(0.105, 0.125, 0.075, 14), material: m.dark, position: [0, 0.262, 0], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'emblem', geometry: box(0.075, 0.075, 0.02), material: m.accent, position: [0, 0.135, 0.118], rotation: [0, 0, Math.PI / 4], zone: ZONE.HARD, hideFP: true },
    { parent: 'Torso_Group', name: 'backpack', geometry: cap(0.075, 0.22, 12, 4), material: m.dark, position: [0, 0.11, -0.128], scale: [1.4, 1, 0.5], zone: ZONE.HARD, hideFP: true },
    { parent: 'Spine', name: 'belly', geometry: cap(0.098, 0.24, 14, 4), material: m.suit, position: [0, 0.035, 0], scale: [1.25, 1, 0.82], zone: ZONE.HARD, hideFP: true },
    { parent: 'Hips', name: 'pelvis', geometry: cap(0.095, 0.20, 14, 4), material: m.dark, position: [0, -0.005, 0], scale: [1.32, 1, 0.86], zone: ZONE.HARD },
    { parent: 'Hips', name: 'belt', geometry: cyl(0.175, 0.168, 0.055, 18), material: m.armor, position: [0, 0.042, 0], scale: [1, 1, 0.80], zone: ZONE.HARD },
    { parent: 'Hips', name: 'buckle', geometry: box(0.065, 0.06, 0.02), material: m.accent, position: [0, 0.042, 0.140], zone: ZONE.HARD },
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
    // Arms (hidden in 1P; the Hands pass renders its own unarmed forearms + hands)
    specs.push(
      { parent: 'UpperArm' + tag, name: 'upperarm' + tag, geometry: cap(0.060 * k, L1, 12, 5), material: m.suit, position: [0, -L1 / 2, 0], zone: ZONE.HARD, hideFP: true },
      { parent: 'Forearm' + tag, name: 'elbow' + tag, geometry: sph(0.066 * k, 12, 8), material: m.dark, position: [0, 0, 0], zone: ZONE.HARD, hideFP: true },
      { parent: 'Forearm' + tag, name: 'forearm' + tag, geometry: cap(0.055 * k, L2, 12, 5), material: m.armor, position: [0, -L2 / 2, 0], zone: ZONE.HARD, hideFP: true },
      { parent: 'Forearm' + tag, name: 'wrist_cuff' + tag, geometry: cyl(0.058 * k, 0.056 * k, 0.035, 12), material: m.dark, position: [0, -L2 + 0.028, 0], zone: ZONE.HARD, hideFP: true },
    );
    // Bare articulated hand: palm shell + four fingers + thumb (skin, neutral silhouette testing)
    specs.push(
      { parent: 'Hand' + tag, name: 'palm' + tag, geometry: sph(0.042, 12, 8), material: m.skin, position: [0, -0.046, 0], scale: [1.02, 1.20, 0.52], zone: ZONE.SKIN, hideFP: true },
    );
    for (let f = 0; f < 4; f++) {
      const fx = (-0.0285 + f * 0.019) * (d.scale);
      specs.push({ parent: 'Hand' + tag, name: `finger${tag}_${f}`, geometry: cap(0.0088 * d.scale, 0.072 * d.scale, 8, 3), material: m.skin, position: [fx, -0.106 * d.scale, 0.004], rotation: [0.22, 0, fx * 1.6], zone: ZONE.SKIN, hideFP: true });
    }
    specs.push({ parent: 'Hand' + tag, name: 'thumb' + tag, geometry: cap(0.0105 * d.scale, 0.058 * d.scale, 8, 3), material: m.skin, position: [-0.036 * side * d.scale, -0.056 * d.scale, 0.026], rotation: [0.62, 0, -0.55 * side], zone: ZONE.SKIN, hideFP: true });
    // Legs (visible in 1P when looking down)
    specs.push(
      { parent: 'UpperLeg' + tag, name: 'thigh' + tag, geometry: cap(0.090 * k, T1, 14, 5), material: m.suit, position: [0, -T1 / 2, 0], zone: ZONE.HARD },
      { parent: 'UpperLeg' + tag, name: 'thigh_plate' + tag, geometry: cap(0.055 * k, 0.17, 10, 3), material: m.armor, position: [0, -0.13, 0.062], scale: [1.1, 1, 0.45], zone: ZONE.HARD },
      { parent: 'UpperLeg' + tag, name: 'thigh_strap' + tag, geometry: cyl(0.095 * k, 0.095 * k, 0.03, 14), material: m.dark, position: [0, -0.27, 0], zone: ZONE.HARD },
      { parent: 'LowerLeg' + tag, name: 'knee' + tag, geometry: sph(0.084 * k, 12, 8), material: m.armor, position: [0, 0, 0.02], scale: [1, 1.05, 1.1], zone: ZONE.HARD },
      { parent: 'LowerLeg' + tag, name: 'shin' + tag, geometry: cap(0.072 * k, T2, 14, 5), material: m.suit, position: [0, -T2 / 2, 0], zone: ZONE.HARD },
      { parent: 'LowerLeg' + tag, name: 'shin_guard' + tag, geometry: cap(0.045 * k, 0.20, 10, 3), material: m.armor, position: [0, -0.13, 0.058], scale: [1.1, 1, 0.45], zone: ZONE.HARD },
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
// Isolated 1P Hands pass (both unarmed forearms + bare articulated hands, camera space; own render pass)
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
  const vmSuit = vmMats.suit, vmGlove = vmMats.leather, vmSkin = vmMats.skin, vmDark = vmMats.dark;

  const root = new THREE.Group();
  root.name = 'ViewmodelRig';
  const model = new THREE.Group();
  model.name = 'ViewmodelModel';
  root.add(model);

  const add = (parent, name, geometry, material, position, rotation) => {
    applyVertexZone(geometry, ZONE.HARD);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.layers.set(LAYERS.WORLD);
    if (position) mesh.position.set(position[0], position[1], position[2]);
    if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    parent.add(mesh);
    return mesh;
  };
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

  // Both unarmed arms: forearms enter from the bottom corners, open hands held ready in front of the camera.
  const addArm = (side, name) => {
    const sx = side; // +1 = character left (screen left), -1 = character right
    const wrist = [sx * 0.215, -0.090, 0.165];
    const elbow = [sx * 0.325, -0.360, -0.165];
    limbBetween(elbow, wrist, 0.050, vmSuit, `vm_forearm_${name}`);
    const dir = new THREE.Vector3(wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]).normalize();
    const hx = wrist[0] + dir.x * 0.060, hy = wrist[1] + dir.y * 0.060, hz = wrist[2] + dir.z * 0.060;
    add(model, `vm_cuff_${name}`, new THREE.CylinderGeometry(0.052, 0.050, 0.036, 14), vmDark, wrist, [Math.PI / 2 - 0.55, 0, sx * -0.35]);
    add(model, `vm_palm_${name}`, sph(0.042, 12, 8), vmGlove, [hx, hy, hz], [0, 0, 0]).scale.set(1.04, 1.22, 0.55);
    for (let f = 0; f < 4; f++) {
      const fx = (-0.0285 + f * 0.019) * sx;
      const finger = add(model, `vm_finger_${name}_${f}`, cap(0.009, 0.070, 8, 3), vmSkin, [hx + fx, hy + 0.082, hz - 0.006], [0.30, 0, fx * 1.1]);
      finger.rotation.z = fx * -0.9;
    }
    add(model, `vm_thumb_${name}`, cap(0.0105, 0.056, 8, 3), vmSkin, [hx - 0.036 * sx, hy + 0.030, hz - 0.026], [0.55, 0, 0.55 * sx]);
  };
  addArm(1, 'L');
  addArm(-1, 'R');

  const VM_SCALE = 0.80;
  model.scale.set(VM_SCALE, VM_SCALE, VM_SCALE);
  root.userData.placement = { baseX: 0.0, baseY: -0.075, baseZ: -0.560 };
  return {
    root, model, materials,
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
  });

  buildHead(rig, headSpecs(rig));
  buildTorso(rig, torsoSpecs(rig));
  buildLimbs(rig, limbSpecs(rig));
  buildDynamicCloth(rig, clothSpecs(rig));
  attachVFXSockets(rig, socketSpecs());

  rig.viewmodel = buildViewmodel(rig);

  return rig;
}

export { getViewmodelRig };
