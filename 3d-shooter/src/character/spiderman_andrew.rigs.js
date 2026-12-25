// 3d-shooter/src/character/spiderman_andrew.rigs.js
// Spider-Man — Andrew Garfield 1P Hands / Gauntlets Pass (unarmed showcase).
//  - BOTH long slender crimson gloves + forearms (basketball micro-dimple weave) with physically extruded
//    gunmetal 3D webbing rings / rays on the sleeve and a web fan on the back of each hand.
//  - Open fingers in a relaxed web-shoot athletic posture (zero gun grips, zero triggers, zero firearms).
//  - Rendered in the isolated vmScene pass (depth [0.0, 0.1], viewmodel_fov 60, crisp web-cast recoil).

import * as THREE from 'three';
import { LAYERS } from '../core/constants.js';
import { ZONE, applyVertexZone } from '../core/textures.js';
import { GeoBatch, xform, aimQuat, normalQuat, segmentMatrix } from '../core/geoBatch.js';
import { createCharacterMaterial } from '../core/materials.js';
import { ANDREW_MATERIALS, cap, torus, lathe, mix, tube3D, ring3D } from './spiderman_andrew.prims.js';

const VM_SCALE = 0.80;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildAndrewViewmodel(rig) {
  void rig;
  const vmMats = {}, materials = [];
  const vmDefs = {
    red: { ...ANDREW_MATERIALS.suitCrimson, tint: [1.12, 0.024, 0.038], normalScale: 0.95 },
    gun: { ...ANDREW_MATERIALS.gunmetal, tint: [0.16, 0.172, 0.19], specMul: 0.95, normalScale: 0.5 },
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

  const br = new GeoBatch(vmMats.red), bg = new GeoBatch(vmMats.gun);
  const FINGER_UNIT = cap(0.0076, 1.0, 8, 3);
  const WEB_R = 0.0030; // 2.4 mm equivalent after VM_SCALE

  // One long crimson glove + forearm: wrist W, elbow E (model-local camera space).
  const addGlove = (W, E, rW, rE, side) => {
    const back = E.clone().sub(W);
    const dn = back.clone().normalize();            // wrist -> elbow
    const fwd = dn.clone().multiplyScalar(-1);      // wrist -> fingertips
    const n = V(-side * 0.22, 0.34, -0.91).normalize(); // palm normal faces the camera
    const s = new THREE.Vector3().crossVectors(n, fwd).normalize();
    n.crossVectors(fwd, s).normalize();
    const handQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, n, fwd));
    const rAt = (t) => mix(rW, rE, t);

    // Suit sleeve (slim, long)
    br.add(lathe([[rW, 0], [mix(rW, rE, 0.25), 0.25], [mix(rW, rE, 0.62), 0.62], [rE * 0.97, 0.88], [rE, 1.0]], 16), segmentMatrix(W.toArray(), E.toArray(), 1));

    // Gunmetal 3D webbing: rings around the forearm + longitudinal rays along the outer side
    for (const t of [0.14, 0.26, 0.38, 0.50, 0.62, 0.74, 0.86]) {
      const p = W.clone().lerp(E, t);
      bg.add(ring3D(p.toArray(), dn.toArray(), rAt(t) + 0.0022, { radius: WEB_R, radial: 5, segs: 22, pts: 16 }));
    }
    for (const off of [-0.72, 0, 0.72]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = mix(0.08, 0.90, i / 10);
        const p = W.clone().lerp(E, t);
        const radial = n.clone().multiplyScalar(Math.cos(off)).addScaledVector(s, Math.sin(off));
        pts.push(p.addScaledVector(radial, rAt(t) + 0.0018));
      }
      bg.add(tube3D(pts, { radius: WEB_R, segs: 22, radial: 4 }));
    }
    // Flush glove-base ring at the wrist (no bulky cuff, no gadget)
    bg.add(ring3D(W.clone().addScaledVector(dn, -0.004).toArray(), dn.toArray(), rW * 1.04 + 0.0008, { radius: WEB_R, radial: 5, segs: 20, pts: 16 }));

    // ---- hand: long slender palm, open fingers, thumb ----
    const P = W.clone().addScaledVector(fwd, 0.060).addScaledVector(n, 0.002);
    const handM = new THREE.Matrix4().compose(P, handQ, V(1, 1, 1));
    br.add(new THREE.SphereGeometry(1, 16, 10), handM.clone().multiply(new THREE.Matrix4().makeScale(0.043, 0.020, 0.064)));

    // Web fan on the back of the hand (dorsal side = -n)
    const backPt = (sv, fv, plate = 0.0218) => P.clone().addScaledVector(s, sv).addScaledVector(fwd, fv).addScaledVector(n, -plate);
    bg.add(tube3D([backPt(0, -0.052), backPt(0, -0.020), backPt(0, 0.014), backPt(0, 0.046)], { radius: WEB_R, segs: 18, radial: 4 }));
    for (const sv of [-0.028, -0.010, 0.010, 0.028]) {
      bg.add(tube3D([backPt(0, -0.050), backPt(sv * 0.5, -0.016), backPt(sv, 0.016), backPt(sv * 0.95, 0.044), backPt(sv * 0.80, 0.070)], { radius: WEB_R * 0.85, segs: 18, radial: 4 }));
    }
    for (const fv of [-0.014, 0.026]) {
      bg.add(tube3D([backPt(-0.030, fv), backPt(0, fv + 0.004), backPt(0.030, fv)], { radius: WEB_R * 0.85, segs: 14, radial: 4 }));
    }

    // Fingers: 3 phalanges each, relaxed open web-shoot posture (slightly spread, tips lifted open)
    const offs = [-0.030, -0.010, 0.010, 0.030];
    const lens = [[0.040, 0.034, 0.025], [0.044, 0.036, 0.027], [0.041, 0.034, 0.026], [0.034, 0.028, 0.022]];
    for (let f = 0; f < 4; f++) {
      const off = offs[f];
      const base = P.clone().addScaledVector(s, off).addScaledVector(fwd, 0.056).addScaledVector(n, -0.003);
      const dA = fwd.clone().addScaledVector(s, off * 1.15).addScaledVector(n, -0.03).normalize();
      const p1 = base.clone().addScaledVector(dA, lens[f][0]);
      const dB = fwd.clone().addScaledVector(s, off * 1.55).addScaledVector(n, -0.15).normalize();
      const p2 = p1.clone().addScaledVector(dB, lens[f][1]);
      const dC = fwd.clone().addScaledVector(s, off * 1.80).addScaledVector(n, -0.30).normalize();
      const p3 = p2.clone().addScaledVector(dC, lens[f][2]);
      br.add(FINGER_UNIT, segmentMatrix(base.toArray(), p1.toArray(), 1.0));
      br.add(FINGER_UNIT, segmentMatrix(p1.toArray(), p2.toArray(), 0.93));
      br.add(FINGER_UNIT, segmentMatrix(p2.toArray(), p3.toArray(), 0.84));
    }
    // Thumb (3 segments, open)
    {
      const tA = P.clone().addScaledVector(s, -side * 0.038).addScaledVector(fwd, 0.006).addScaledVector(n, -0.004);
      const tB = tA.clone().addScaledVector(s, -side * 0.030).addScaledVector(fwd, 0.022).addScaledVector(n, -0.010);
      const tC = tB.clone().addScaledVector(s, -side * 0.016).addScaledVector(fwd, 0.026).addScaledVector(n, -0.016);
      const tD = tC.clone().addScaledVector(s, -side * 0.004).addScaledVector(fwd, 0.022).addScaledVector(n, -0.016);
      br.add(FINGER_UNIT, segmentMatrix(tA.toArray(), tB.toArray(), 1.10));
      br.add(FINGER_UNIT, segmentMatrix(tB.toArray(), tC.toArray(), 0.98));
      br.add(FINGER_UNIT, segmentMatrix(tC.toArray(), tD.toArray(), 0.86));
    }
  };

  // Both gloves raised in an open web-cast ready stance, elbows off-screen bottom corners.
  // Right hand carried a little higher and further forward (relaxed web-shoot athletic posture).
  addGlove(V(-0.205, -0.085, 0.150), V(-0.318, -0.365, -0.170), 0.040, 0.058, -1);
  addGlove(V(0.210, -0.070, 0.124), V(0.325, -0.365, -0.185), 0.039, 0.057, 1);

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
  toMesh(br, gloveGroup, 'vm_andrew_glove_red');
  toMesh(bg, gloveGroup, 'vm_andrew_webbing');

  model.scale.set(VM_SCALE, VM_SCALE, VM_SCALE);
  root.userData.placement = { baseX: 0.0, baseY: -0.075, baseZ: -0.560 };

  return {
    root, model, materials, gauntletGroup: gloveGroup,
    setSide(side) { model.scale.set(side === 'left' ? -VM_SCALE : VM_SCALE, VM_SCALE, VM_SCALE); },
  };
}

void xform; void aimQuat; void normalQuat; void torus;
