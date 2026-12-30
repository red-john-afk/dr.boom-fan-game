// 3d-shooter/src/character/doom.rigs.js
// Doctor Doom 1P Hands / Gauntlets Pass (unarmed showcase).
//  - BOTH steel gauntlets: tapered vambraces with fluted ridges, flared cuffs, leather strap seams,
//    back-of-hand plates, five articulated fingers each, emerald palm vents (MAER.B emissive) + additive
//    radial glow sprites. Rendered in the isolated vmScene pass (depth [0.0, 0.1], viewmodel_fov 60,
//    crisp power-cast recoil, zero idle sway bob). Zero guns, zero grips.

import * as THREE from 'three';
import { LAYERS } from '../core/constants.js';
import { ZONE, applyVertexZone } from '../core/textures.js';
import { GeoBatch, xform, aimQuat, normalQuat, segmentMatrix } from '../core/geoBatch.js';
import { createCharacterMaterial, createVFXMaterial } from '../core/materials.js';
import { DOOM_MATERIALS, HPI, box, cap, torus, lathe, plane, mix } from './doom.prims.js';

const VM_SCALE = 0.80;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildDoomViewmodel(rig) {
  // Isolated 1P_viewmodel profile materials (excluded from the 3P profile dropdown).
  const vmMats = {}, materials = [];
  const vmArmorDef = { ...DOOM_MATERIALS.plateSteel, tint: [0.42, 0.45, 0.50], normalScale: 0.32, roughnessScale: 1.40, specMul: 0.14 };
  for (const key of ['plateSteel', 'leather', 'emerald']) {
    const def = key === 'plateSteel' ? vmArmorDef : DOOM_MATERIALS[key];
    const mat = createCharacterMaterial({ ...def, profile: '1P_viewmodel' });
    mat.stencilWrite = false;
    vmMats[key] = mat; materials.push(mat);
  }

  const root = new THREE.Group();
  root.name = 'ViewmodelRig';
  const model = new THREE.Group();
  model.name = 'ViewmodelModel';
  root.add(model);
  const gauntletGroup = new THREE.Group(); gauntletGroup.name = 'VMGauntlets'; model.add(gauntletGroup);
  const glowGroup = new THREE.Group(); glowGroup.name = 'VMGlow'; model.add(glowGroup);

  // Merged gauntlet meshes (armor / leather / emerald per hand pair -> 3 draw calls).
  const ba = new GeoBatch(vmMats.plateSteel), bl = new GeoBatch(vmMats.leather), be = new GeoBatch(vmMats.emerald);
  const glowMat = createVFXMaterial({ color: [0.017, 0.92, 0.15], intensity: 1.2, pulse: 1.35, radial: true });
  glowMat.stencilWrite = false;

  const ventProfile = [[0.0, 0.0], [0.016, 0.0], [0.019, 0.004], [0.016, 0.007], [0.010, 0.005], [0.0, 0.006]];
  const FINGER_UNIT = cap(0.0088, 1.0, 8, 3);

  // One steel gauntlet: wrist W, elbow E (model-local camera space). side = +1 left hand, -1 right hand.
  const addGauntlet = (W, E, rW, rE, side) => {
    const back = E.clone().sub(W);                 // wrist -> elbow
    const len = back.length();
    const dn = back.clone().normalize();
    const fwd = dn.clone().multiplyScalar(-1);     // wrist -> fingertips (forward / up)
    // hand basis: f = forward, n = palm normal facing the camera, s = across the palm
    const n = V(-side * 0.20, 0.36, -0.91).normalize();
    const s = new THREE.Vector3().crossVectors(n, fwd).normalize();
    n.crossVectors(fwd, s).normalize();
    const handQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, n, fwd));

    // tapered vambrace with raised longitudinal flutes
    ba.add(lathe([[rW, 0], [rW * 1.06, 0.06], [mix(rW, rE, 0.45), 0.45], [rE * 0.96, 0.90], [rE, 1.0]], 16), segmentMatrix(W.toArray(), E.toArray(), 1));
    const qDir = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dn);
    for (const [fx, fy] of [[0.86, 0.0], [0.66, 0.62], [0.0, 0.96]]) {
      const fdir = V(fx, 0, fy).applyQuaternion(qDir);
      const fp = W.clone().lerp(E, 0.5).addScaledVector(fdir, mix(rW, rE, 0.5));
      ba.add(cap(0.006, len * 0.72, 6, 3), xform({ position: fp.toArray(), quaternion: qDir }));
    }
    // flared cuff at the wrist
    ba.add(lathe([[rW * 1.10, 0], [rW * 1.32, 0.014], [rW * 1.24, 0.046], [rW * 1.02, 0.068]], 16), xform({
      position: W.clone().addScaledVector(dn, 0.012).toArray(), quaternion: aimQuat(dn.toArray()),
    }));
    // two leather strap seams around the vambrace
    for (const t of [0.34, 0.72]) {
      const p = W.clone().lerp(E, t);
      const r = mix(rW, rE, t) * 1.035;
      bl.add(torus(r, 0.0052, 18, 6), xform({ position: p.toArray(), quaternion: normalQuat(dn.toArray()) }));
    }

    // ---- hand: armored palm, back plate, 4 fingers + thumb, emerald palm vent ----
    const P = W.clone().addScaledVector(fwd, 0.058).addScaledVector(n, 0.004);
    const handM = new THREE.Matrix4().compose(P, handQ, V(1, 1, 1));
    // palm shell (thin along the palm normal, wide across, long along the fingers)
    ba.add(new THREE.SphereGeometry(1, 16, 10), handM.clone().multiply(new THREE.Matrix4().makeScale(0.050, 0.022, 0.062)));
    // articulated back-of-hand plate
    ba.add(box(0.086, 0.014, 0.086), handM.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.020, -0.004)));
    for (const kx of [-0.030, -0.010, 0.010, 0.030]) {
      ba.add(box(0.016, 0.012, 0.020), handM.clone().multiply(new THREE.Matrix4().makeTranslation(kx, -0.024, 0.036)));
    }
    // fingers: two phalanges each, relaxed curl toward the palm side
    for (const off of [-0.031, -0.0105, 0.0105, 0.031]) {
      const base = P.clone().addScaledVector(s, off).addScaledVector(fwd, 0.056).addScaledVector(n, -0.006);
      const mid = base.clone().addScaledVector(fwd, 0.048).addScaledVector(n, -0.010);
      const tip = mid.clone().addScaledVector(fwd, 0.034).addScaledVector(n, -0.024);
      const m1 = segmentMatrix(base.toArray(), mid.toArray(), 1);
      const m2 = segmentMatrix(mid.toArray(), tip.toArray(), 1).multiply(new THREE.Matrix4().makeScale(1.05, 0.90, 0.95));
      ba.add(FINGER_UNIT, m1); ba.add(FINGER_UNIT, m2);
    }
    // thumb on the inner side
    {
      const base = P.clone().addScaledVector(s, -side * 0.044).addScaledVector(fwd, 0.010).addScaledVector(n, -0.010);
      const mid = base.clone().addScaledVector(s, -side * 0.030).addScaledVector(fwd, 0.040).addScaledVector(n, -0.014);
      const tip = mid.clone().addScaledVector(fwd, 0.030).addScaledVector(n, -0.018);
      ba.add(FINGER_UNIT, segmentMatrix(base.toArray(), mid.toArray(), 1));
      ba.add(FINGER_UNIT, segmentMatrix(mid.toArray(), tip.toArray(), 1));
    }

    // Emerald palm vent (MAER.B emissive, gain 3.5) + radial additive glow on the palm surface
    const ventPos = P.clone().addScaledVector(n, 0.021);
    be.add(lathe(ventProfile, 18), xform({ position: ventPos.toArray(), quaternion: aimQuat(n.toArray()) }));
    const qn = normalQuat(n.toArray());
    const gm = new THREE.Matrix4().compose(ventPos, qn, V(1, 1, 1));
    for (const dy of [-0.008, 0, 0.008]) {
      ba.add(box(0.028, 0.0032, 0.0035), gm.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.0085, dy)).multiply(new THREE.Matrix4().makeRotationY(HPI)));
    }
    const g = plane(0.16, 0.16);
    g.applyMatrix4(xform({ quaternion: qn }));
    const mesh = new THREE.Mesh(g, glowMat);
    mesh.position.copy(ventPos).addScaledVector(n, 0.016);
    mesh.layers.set(LAYERS.WORLD);
    mesh.name = 'VMVentGlow';
    glowGroup.add(mesh);
  };

  // Both gauntlets raised in an unarmed arcane-ready stance, elbows off-screen bottom corners.
  addGauntlet(V(-0.205, -0.095, 0.150), V(-0.315, -0.365, -0.170), 0.047, 0.060, -1);
  addGauntlet(V(0.210, -0.085, 0.130), V(0.320, -0.365, -0.180), 0.046, 0.059, 1);

  // ---- finalize merged meshes ----
  const toMesh = (batch, parent, name) => {
    if (batch.isEmpty) return null;
    const geo = batch.build();
    applyVertexZone(geo, ZONE.HARD);
    const m = new THREE.Mesh(geo, batch.material);
    m.name = name;
    m.layers.set(LAYERS.WORLD);
    parent.add(m);
    return m;
  };
  toMesh(ba, gauntletGroup, 'vm_gauntlet_armor');
  toMesh(bl, gauntletGroup, 'vm_gauntlet_leather');
  toMesh(be, gauntletGroup, 'vm_gauntlet_emerald');

  model.scale.set(VM_SCALE, VM_SCALE, VM_SCALE);
  root.userData.placement = { baseX: 0.0, baseY: -0.075, baseZ: -0.560 };

  return {
    root, model, materials, gauntletGroup,
    setSide(side) { model.scale.set(side === 'left' ? -VM_SCALE : VM_SCALE, VM_SCALE, VM_SCALE); },
  };
}
