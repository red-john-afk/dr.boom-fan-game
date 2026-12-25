// 3d-shooter/src/character/hulk.rigs.js
// Hulk 1P Hands / Gauntlets Pass (unarmed showcase, ZERO weapons):
//  - BOTH colossal veined green forearms + massive clenched fists, framed from the bottom corners so the
//    hands read clearly without filling the whole screen (relaxed heavy-brawler ready stance, fists up).
//  - MAER skin with the dedicated Skin LUT + skin vertex mask, raised TubeGeometry veins, snow-sheen knuckles.
//  - Rendered in the isolated vmScene pass (depth [0.0, 0.1], viewmodel FOV 60, heavy slam recoil on kick).

import * as THREE from 'three';
import { LAYERS } from '../core/constants.js';
import { ZONE, applyVertexZone, mix, clamp01 } from '../core/textures.js';
import { GeoBatch, segmentMatrix } from '../core/geoBatch.js';
import { createCharacterMaterial } from '../core/materials.js';
import { HULK_MATERIALS, cap, sph, lathe, chainSegment, spline3D, cordBetween } from './hulk.prims.js';

const VM_SCALE = 0.74;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildHulkViewmodel(rig) {
  void rig;
  const vmMats = {}, materials = [];
  const vmDefs = {
    skin: { ...HULK_MATERIALS.skin, normalScale: 0.95 },
    skinSheen: { ...HULK_MATERIALS.skinSheen, clearcoat: 0.42, specMul: 1.25 },
    skinVein: { ...HULK_MATERIALS.skinVein, specMul: 1.05 },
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
  const gloveGroup = new THREE.Group();
  gloveGroup.name = 'VMFists';
  model.add(gloveGroup);

  const bs = new GeoBatch(vmMats.skin), bsh = new GeoBatch(vmMats.skinSheen), bv = new GeoBatch(vmMats.skinVein);
  const FINGER_UNIT = cap(1.0, 2.0, 12, 4); // unit capsule scaled per segment via segmentMatrix

  // One colossal forearm + clenched fist. W = wrist, E = elbow (model-local camera space).
  const addArm = (W, E, rW, rE, side) => {
    const back = E.clone().sub(W);
    const len = back.length();
    const dn = back.clone().normalize();            // wrist -> elbow
    const fwd = dn.clone().multiplyScalar(-1);      // wrist -> knuckles
    const n = V(-side * 0.20, 0.36, 0.91).normalize(); // palm normal faces the camera (+Z local)
    const s = new THREE.Vector3().crossVectors(n, fwd).normalize();
    n.crossVectors(fwd, s).normalize();
    const rAt = (t) => mix(rW, rE, t) + 0.030 * Math.sin(Math.PI * clamp01(t));

    // Forearm sleeve: lathe from wrist (0) to elbow (1) with a thick brachioradialis bulge.
    bs.add(lathe([[rW * 0.96, 0.0], [rW, 0.05], [rW * 1.20, 0.16], [rAt(0.32), 0.32], [rAt(0.52), 0.52], [rAt(0.74), 0.74], [rE, 1.0]], 22), segmentMatrix(W.toArray(), E.toArray(), 1));

    // Raised muscle cord along the dorsal ridge.
    const ridgeA = W.clone().addScaledVector(dn, -len * 0.10).addScaledVector(s, side * 0.052).addScaledVector(n, 0.030);
    const ridgeB = W.clone().addScaledVector(dn, len * 0.72).addScaledVector(s, side * 0.060).addScaledVector(n, 0.034);
    bs.add(cordBetween(ridgeA.toArray(), ridgeB.toArray(), 0.050, { seg: 12 }));
    const ridge2A = W.clone().addScaledVector(dn, -len * 0.12).addScaledVector(s, -side * 0.058).addScaledVector(n, 0.020);
    const ridge2B = W.clone().addScaledVector(dn, len * 0.55).addScaledVector(s, -side * 0.060).addScaledVector(n, 0.024);
    bs.add(cordBetween(ridge2A.toArray(), ridge2B.toArray(), 0.042, { seg: 12 }));

    // Raised veins over the forearm: trunk + two branches (curved TubeGeometry).
    const veinPt = (t, az, lift = 0.006) => {
      const p = W.clone().addScaledVector(dn, -len * t);
      const radial = n.clone().multiplyScalar(Math.cos(az)).addScaledVector(s, Math.sin(az));
      const rr = rAt(t) * 0.86 + 0.02 + lift;
      return p.addScaledVector(radial, rr);
    };
    const trunkAz = (t) => side * 0.18 + 0.38 * Math.sin(t * 3.0 + 0.4);
    bv.add(tube([0.06, 0.20, 0.36, 0.52, 0.68, 0.84, 0.96].map((t) => veinPt(t, trunkAz(t))), 0.0125));
    bv.add(tube([0.24, 0.34, 0.44, 0.54, 0.60].map((t, i) => veinPt(t, trunkAz(t) + side * (0.34 + i * 0.07))), 0.0090));
    bv.add(tube([0.46, 0.58, 0.70, 0.82].map((t, i) => veinPt(t, trunkAz(t) - side * (0.30 + i * 0.06))), 0.0082));

    // ---- Fist ----
    const P = W.clone().addScaledVector(fwd, 0.085).addScaledVector(n, 0.004);
    bs.add(sph(1, 20, 14), new THREE.Matrix4().compose(P, quatFromBasis(s, n, fwd), V(0.108, 0.082, 0.100)));
    bs.add(sph(1, 14, 10), new THREE.Matrix4().compose(P.clone().addScaledVector(s, -side * 0.070).addScaledVector(fwd, -0.035), quatFromBasis(s, n, fwd), V(0.060, 0.062, 0.070)));

    // Four curled fingers: knuckle (front) -> down across the palm -> tucked tips. Wide fist.
    const offs = [-0.074, -0.026, 0.024, 0.070];
    const fr = [0.036, 0.039, 0.038, 0.033];
    for (let f = 0; f < 4; f++) {
      const o = offs[f];
      const K0 = P.clone().addScaledVector(s, o).addScaledVector(fwd, 0.086).addScaledVector(n, 0.014);
      const K1 = K0.clone().addScaledVector(fwd, 0.040).addScaledVector(n, -0.086).addScaledVector(s, -side * 0.006);
      const K2 = K1.clone().addScaledVector(fwd, -0.036).addScaledVector(n, -0.044);
      const F = FINGER_UNIT;
      bs.add(F, segmentMatrix(K0.toArray(), K1.toArray(), fr[f]));
      bs.add(F, segmentMatrix(K1.toArray(), K2.toArray(), fr[f] * 0.92));
      bsh.addAt(sph(fr[f] * 1.02, 14, 10), { position: [K0.x, K0.y, K0.z] });
    }
    // Thumb wrapped across the front of the fist.
    const T0 = P.clone().addScaledVector(s, -side * 0.094).addScaledVector(n, 0.040).addScaledVector(fwd, -0.020);
    const T1 = P.clone().addScaledVector(s, -side * 0.070).addScaledVector(n, 0.104).addScaledVector(fwd, 0.030);
    const T2 = P.clone().addScaledVector(s, -side * 0.006).addScaledVector(n, 0.114).addScaledVector(fwd, 0.052);
    bs.add(FINGER_UNIT, segmentMatrix(T0.toArray(), T1.toArray(), 0.044));
    bs.add(FINGER_UNIT, segmentMatrix(T1.toArray(), T2.toArray(), 0.037));
    bsh.addAt(sph(0.044, 14, 10), { position: [T1.x, T1.y, T1.z] });

    // Back-of-hand vein branch over the knuckles.
    bv.add(spline3D([
      P.clone().addScaledVector(s, -side * 0.075).addScaledVector(n, -0.050).addScaledVector(fwd, -0.070).toArray(),
      P.clone().addScaledVector(s, -side * 0.045).addScaledVector(n, -0.074).addScaledVector(fwd, -0.010).toArray(),
      P.clone().addScaledVector(s, side * 0.005).addScaledVector(n, -0.078).addScaledVector(fwd, 0.040).toArray(),
      P.clone().addScaledVector(s, side * 0.040).addScaledVector(n, -0.066).addScaledVector(fwd, 0.074).toArray(),
    ], { radius: 0.0095, radial: 6, segs: 22 }));
    bv.add(spline3D([
      P.clone().addScaledVector(s, -side * 0.045).addScaledVector(n, -0.074).addScaledVector(fwd, -0.010).toArray(),
      P.clone().addScaledVector(s, -side * 0.072).addScaledVector(n, -0.072).addScaledVector(fwd, 0.022).toArray(),
      P.clone().addScaledVector(s, -side * 0.094).addScaledVector(n, -0.058).addScaledVector(fwd, 0.052).toArray(),
    ], { radius: 0.0072, radial: 6, segs: 12 }));
  };

  function quatFromBasis(s, n, fwd) {
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, n, fwd));
  }
  function tube(points, radius) {
    return spline3D(points.map((p) => [p.x, p.y, p.z]), { radius, radial: 6, segs: 26 });
  }

  // Both colossal forearms raised from the bottom corners, fists up in front of the chest (wide, not screen-filling).
  addArm(V(-0.300, -0.150, 0.110), V(-0.445, -0.520, -0.230), 0.100, 0.150, -1);
  addArm(V(0.305, -0.132, 0.095), V(0.452, -0.520, -0.240), 0.099, 0.148, 1);

  const toMesh = (batch, parent, name, zone) => {
    if (batch.isEmpty) return null;
    const geo = batch.build();
    applyVertexZone(geo, zone);
    const m = new THREE.Mesh(geo, batch.material);
    m.name = name;
    m.layers.set(LAYERS.WORLD);
    parent.add(m);
    return m;
  };
  toMesh(bs, gloveGroup, 'vm_hulk_skin', ZONE.SKIN_SOFT);
  toMesh(bsh, gloveGroup, 'vm_hulk_sheen', ZONE.SKIN_SOFT);
  toMesh(bv, gloveGroup, 'vm_hulk_veins', ZONE.SKIN_SOFT);

  model.scale.set(VM_SCALE, VM_SCALE, VM_SCALE);
  root.userData.placement = { baseX: 0.0, baseY: -0.060, baseZ: -0.600 };

  return {
    root, model, materials, gauntletGroup: gloveGroup,
    setSide(side) { model.scale.set(side === 'left' ? -VM_SCALE : VM_SCALE, VM_SCALE, VM_SCALE); },
  };
}

void cordBetween;
