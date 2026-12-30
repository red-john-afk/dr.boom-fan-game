// 3d-shooter/src/character/spiderman_tom.rigs.js
// Spider-Man 1P Hands / Gauntlets Pass (unarmed showcase).
//  - BOTH hexagonal red gloves with flush black web rings, articulated fingers + thumbs, and compact
//    gunmetal wrist web-shooters (bevelled cuff, machined grooves, dorsal nozzle + cartridge), rendered in
//    the isolated vmScene pass (depth [0.0, 0.1], viewmodel_fov 60, crisp web-cast recoil, zero idle sway bob).
//  - Zero guns, zero grips: only athletic open web-cast hands.

import * as THREE from 'three';
import { LAYERS } from '../core/constants.js';
import { ZONE, applyVertexZone } from '../core/textures.js';
import { GeoBatch, xform, aimQuat, normalQuat, segmentMatrix } from '../core/geoBatch.js';
import { createCharacterMaterial } from '../core/materials.js';
import { SPIDER_MATERIALS, cap, cyl, torus, lathe, mix } from './spiderman_tom.prims.js';

const VM_SCALE = 0.80;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildSpiderViewmodel(rig) {
  const vmMats = {}, materials = [];
  const vmDefs = {
    red: { ...SPIDER_MATERIALS.suitRed, tint: [1.60, 0.060, 0.080], normalScale: 0.80 },
    black: { ...SPIDER_MATERIALS.suitBlack },
    gun: { ...SPIDER_MATERIALS.gunmetal, tint: [0.075, 0.080, 0.098], specMul: 0.22, normalScale: 0.70 },
  };
  for (const key of Object.keys(vmDefs)) {
    const mat = createCharacterMaterial({ ...vmDefs[key], profile: '1P_viewmodel' });
    mat.stencilWrite = false;
    vmMats[key] = mat; materials.push(mat);
  }

  const root = new THREE.Group();
  root.name = 'ViewmodelRig';
  const model = new THREE.Group();
  model.name = 'ViewmodelModel';
  root.add(model);
  const gloveGroup = new THREE.Group(); gloveGroup.name = 'VMGloves'; model.add(gloveGroup);

  const br = new GeoBatch(vmMats.red), bk = new GeoBatch(vmMats.black), bg = new GeoBatch(vmMats.gun);
  const FINGER_UNIT = cap(0.0086, 1.0, 8, 3);

  // One red glove + wrist web-shooter: wrist W, elbow E (model-local camera space).
  const addGlove = (W, E, rW, rE, side) => {
    const back = E.clone().sub(W);                 // wrist -> elbow
    const dn = back.clone().normalize();
    const fwd = dn.clone().multiplyScalar(-1);     // wrist -> fingertips
    const n = V(-side * 0.22, 0.34, -0.91).normalize(); // palm normal faces the camera
    const s = new THREE.Vector3().crossVectors(n, fwd).normalize();
    n.crossVectors(fwd, s).normalize();
    const handQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, n, fwd));

    // suit sleeve with flush black web rings along the forearm
    br.add(lathe([[rW, 0], [mix(rW, rE, 0.30), 0.30], [mix(rW, rE, 0.65), 0.65], [rE * 0.97, 0.88], [rE, 1.0]], 16), segmentMatrix(W.toArray(), E.toArray(), 1));
    for (const t of [0.22, 0.38, 0.54, 0.70]) {
      const p = W.clone().lerp(E, t);
      bk.add(torus(mix(rW, rE, t) * 1.014, 0.0022, 18, 5), xform({ position: p.toArray(), quaternion: normalQuat(dn.toArray()) }));
    }

    // compact gunmetal web-shooter cuff at the wrist (thickness 0.012 m) + machined grooves
    const cw = W.clone().addScaledVector(dn, -0.020);
    bg.add(lathe([[rW * 0.98, -0.034], [rW * 1.20, -0.030], [rW * 1.34, -0.016], [rW * 1.36, 0.000], [rW * 1.34, 0.016], [rW * 1.20, 0.030], [rW * 0.98, 0.034]], 20),
      xform({ position: cw.toArray(), quaternion: aimQuat(dn.toArray()) }));
    for (const off of [-0.014, 0.0, 0.014]) {
      const gp = cw.clone().addScaledVector(dn, off);
      bk.add(torus(rW * 1.335, 0.0022, 20, 5), xform({ position: gp.toArray(), quaternion: normalQuat(dn.toArray()) }));
    }
    // dorsal nozzle block + cartridge on the back of the wrist (outer side)
    const nozzlePos = cw.clone().addScaledVector(s, side * -0.004).addScaledVector(fwd, 0.030).addScaledVector(n, 0.040);
    bg.add(new THREE.BoxGeometry(0.026, 0.046, 0.022), xform({ position: nozzlePos.toArray(), quaternion: handQ }));
    const nozzleDir = n.clone().addScaledVector(fwd, 0.55).normalize();
    bg.add(cyl(0.0095, 0.0115, 0.030, 10), xform({ position: nozzlePos.clone().addScaledVector(nozzleDir, 0.016).toArray(), quaternion: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), nozzleDir) }));

    // ---- hand: hexagonal palm block, red palm shell, black web seams, fingers + thumb ----
    const P = W.clone().addScaledVector(fwd, 0.058).addScaledVector(n, 0.003);
    const handM = new THREE.Matrix4().compose(P, handQ, V(1, 1, 1));
    br.add(new THREE.SphereGeometry(1, 16, 10), handM.clone().multiply(new THREE.Matrix4().makeScale(0.047, 0.022, 0.060)));
    br.add(lathe([[0.038, 0.028], [0.043, 0.006], [0.041, -0.014], [0.031, -0.028]], 6), handM.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.010, -0.012)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)));
    // black web seam cross on the back of the hand
    bk.add(new THREE.BoxGeometry(0.070, 0.004, 0.004), handM.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.023, 0.004)));
    bk.add(new THREE.BoxGeometry(0.004, 0.004, 0.078), handM.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.023, 0.004)));
    // fingers: relaxed open web-cast hand, two phalanges each
    for (const off of [-0.030, -0.0105, 0.0105, 0.030]) {
      const base = P.clone().addScaledVector(s, off).addScaledVector(fwd, 0.054).addScaledVector(n, -0.005);
      const mid = base.clone().addScaledVector(fwd, 0.046).addScaledVector(n, -0.006);
      const tip = mid.clone().addScaledVector(fwd, 0.034).addScaledVector(n, -0.016);
      br.add(FINGER_UNIT, segmentMatrix(base.toArray(), mid.toArray(), 1));
      br.add(FINGER_UNIT, segmentMatrix(mid.toArray(), tip.toArray(), 1).multiply(new THREE.Matrix4().makeScale(1.05, 0.90, 0.95)));
    }
    // thumb
    {
      const base = P.clone().addScaledVector(s, -side * 0.042).addScaledVector(fwd, 0.010).addScaledVector(n, -0.008);
      const mid = base.clone().addScaledVector(s, -side * 0.028).addScaledVector(fwd, 0.038).addScaledVector(n, -0.010);
      const tip = mid.clone().addScaledVector(fwd, 0.028).addScaledVector(n, -0.014);
      br.add(FINGER_UNIT, segmentMatrix(base.toArray(), mid.toArray(), 1));
      br.add(FINGER_UNIT, segmentMatrix(mid.toArray(), tip.toArray(), 1));
    }
  };

  // Both gloves raised in an open web-cast ready stance, elbows off-screen bottom corners.
  addGlove(V(-0.205, -0.095, 0.150), V(-0.315, -0.365, -0.170), 0.046, 0.059, -1);
  addGlove(V(0.210, -0.085, 0.130), V(0.320, -0.365, -0.180), 0.045, 0.058, 1);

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
  toMesh(br, gloveGroup, 'vm_glove_red');
  toMesh(bk, gloveGroup, 'vm_glove_black');
  toMesh(bg, gloveGroup, 'vm_glove_shooter');

  model.scale.set(VM_SCALE, VM_SCALE, VM_SCALE);
  root.userData.placement = { baseX: 0.0, baseY: -0.075, baseZ: -0.560 };

  return {
    root, model, materials, gauntletGroup: gloveGroup,
    setSide(side) { model.scale.set(side === 'left' ? -VM_SCALE : VM_SCALE, VM_SCALE, VM_SCALE); },
  };
}
