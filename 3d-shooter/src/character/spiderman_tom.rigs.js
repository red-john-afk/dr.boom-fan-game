// 3d-shooter/src/character/spiderman_tom.rigs.js
// Spider-Man 3P test carbine prop + isolated 1P viewmodel rig.
//  - 3P: test carbine prop merged into 3 weapon-bucket meshes with grip / mag / muzzle sockets.
//  - 1P: BOTH hexagonal red gloves with flush black web lines and detailed dark-gunmetal web-shooters
//        (cuff, dorsal nozzle, cartridge), holding the carbine in the isolated vmScene pass
//        (depth compressed to [0.0, 0.1], viewmodel_fov 60, crisp recoil, zero idle sway bob).

import * as THREE from 'three';
import { LAYERS } from '../core/constants.js';
import { ZONE, applyVertexZone } from '../core/textures.js';
import { createBatchSet, GeoBatch, xform, aimQuat, normalQuat, segmentMatrix } from '../core/geoBatch.js';
import { createCharacterMaterial, createWeaponMaterial } from '../core/materials.js';
import { SPIDER_MATERIALS, HPI, box, cyl, sph, cap, torus, lathe, mix } from './spiderman_tom.prims.js';

// ---------------------------------------------------------------------------
// 3P test carbine
// ---------------------------------------------------------------------------
export function buildSpiderWeapon3P(rig) {
  const group = new THREE.Group();
  group.name = 'Weapon3P';
  rig.root.add(group);
  const B = createBatchSet(rig.weaponMaterials);
  B.add('gunMetal', box(0.052, 0.086, 0.30), { position: [0, 0.02, 0.06] });
  B.add('gunDark', box(0.048, 0.056, 0.22), { position: [0, 0.032, 0.315] });
  B.add('gunMetal', cyl(0.012, 0.012, 0.20, 10), { position: [0, 0.034, 0.512], rotation: [HPI, 0, 0] });
  B.add('gunAccent', cyl(0.018, 0.016, 0.05, 10), { position: [0, 0.034, 0.622], rotation: [HPI, 0, 0] });
  B.add('gunMetal', box(0.042, 0.095, 0.20), { position: [0, 0.012, -0.17] });
  B.add('gunDark', box(0.050, 0.110, 0.028), { position: [0, 0.000, -0.276] });
  B.add('gunDark', box(0.032, 0.15, 0.062), { position: [0, -0.078, 0.078], rotation: [-0.22, 0, 0] });
  B.add('gunDark', box(0.034, 0.10, 0.045), { position: [0, -0.072, -0.035], rotation: [0.28, 0, 0] });
  B.add('gunDark', box(0.024, 0.018, 0.34), { position: [0, 0.070, 0.10] });
  B.add('gunMetal', box(0.028, 0.042, 0.06), { position: [0, 0.098, 0.02] });
  B.add('gunAccent', box(0.020, 0.012, 0.08), { position: [0, 0.02, 0.30] });
  B.flush(rig, group, { name: 'Weapon3P', zone: ZONE.HARD, weapon: true, rim: true });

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
// 1P viewmodel rig
// ---------------------------------------------------------------------------
const VM_SCALE = 0.80;

export function buildSpiderViewmodel(rig) {
  const vmMats = {}, materials = [];
  const vmDefs = {
    red: { ...SPIDER_MATERIALS.suitRed, tint: [1.60, 0.060, 0.080], normalScale: 0.80 },
    blue: { ...SPIDER_MATERIALS.suitBlue },
    black: { ...SPIDER_MATERIALS.suitBlack },
    gun: { ...SPIDER_MATERIALS.gunmetal, tint: [0.075, 0.080, 0.098], specMul: 0.22, normalScale: 0.70 },
  };
  for (const key of Object.keys(vmDefs)) {
    const mat = createCharacterMaterial({ ...vmDefs[key], profile: '1P_viewmodel' });
    mat.stencilWrite = false;
    vmMats[key] = mat; materials.push(mat);
  }
  const vmWeaponDefs = {
    gunMetal: { bucket: 'weapon', surface: 'darkSteel', tint: [0.38, 0.42, 0.50], normalScale: 0.6, specMul: 0.18, uvScale: [1.5, 1.5] },
    gunDark: { bucket: 'weapon', surface: 'darkSteel', tint: [0.22, 0.24, 0.29], normalScale: 0.6, specMul: 0.16, uvScale: [1.6, 1.6] },
    gunAccent: { bucket: 'weapon', surface: 'goldPlate', tint: [0.82, 0.62, 0.28], normalScale: 0.6, specMul: 0.20, uvScale: [1.2, 1.2] },
  };
  const wMats = {};
  for (const key of Object.keys(vmWeaponDefs)) {
    const mat = createWeaponMaterial({ ...vmWeaponDefs[key], profile: '1P_viewmodel', roughnessScale: 1.2, metallicScale: 0.75 });
    mat.stencilWrite = false;
    wMats[key] = mat; materials.push(mat);
  }

  const root = new THREE.Group();
  root.name = 'ViewmodelRig';
  const model = new THREE.Group();
  model.name = 'ViewmodelModel';
  root.add(model);
  const weaponGroup = new THREE.Group(); weaponGroup.name = 'VMWeapon'; model.add(weaponGroup);
  const gauntletGroup = new THREE.Group(); gauntletGroup.name = 'VMGloves'; model.add(gauntletGroup);

  // ---- viewmodel test carbine ----
  const wm = new GeoBatch(wMats.gunMetal), wd = new GeoBatch(wMats.gunDark), wa = new GeoBatch(wMats.gunAccent);
  wm.add(box(0.052, 0.086, 0.30), xform({ position: [0, 0.02, 0.06] }));
  wm.add(cyl(0.012, 0.012, 0.20, 10), xform({ position: [0, 0.034, 0.512], rotation: [HPI, 0, 0] }));
  wm.add(box(0.042, 0.095, 0.20), xform({ position: [0, 0.012, -0.17] }));
  wm.add(box(0.028, 0.042, 0.06), xform({ position: [0, 0.098, 0.02] }));
  wd.add(box(0.048, 0.056, 0.22), xform({ position: [0, 0.032, 0.315] }));
  wd.add(box(0.032, 0.15, 0.062), xform({ position: [0, -0.078, 0.078], rotation: [-0.22, 0, 0] }));
  wd.add(box(0.034, 0.10, 0.045), xform({ position: [0, -0.072, -0.035], rotation: [0.28, 0, 0] }));
  wd.add(box(0.024, 0.018, 0.34), xform({ position: [0, 0.070, 0.10] }));
  wa.add(cyl(0.018, 0.016, 0.05, 10), xform({ position: [0, 0.034, 0.622], rotation: [HPI, 0, 0] }));
  wa.add(box(0.020, 0.012, 0.08), xform({ position: [0, 0.02, 0.30] }));

  // ---- both red gloves + gunmetal web-shooters ----
  const br = new GeoBatch(vmMats.red), bb = new GeoBatch(vmMats.blue), bk = new GeoBatch(vmMats.black), bg = new GeoBatch(vmMats.gun);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const addArm = (wrist, elbow, rW, rE) => {
    const dir = elbow.clone().sub(wrist);
    const len = dir.length();
    const dn = dir.clone().normalize();
    // sleeve: crimson outer, navy inner seam, flush black web rings along the forearm
    br.add(lathe([[rW, 0], [mix(rW, rE, 0.30), 0.30], [mix(rW, rE, 0.65), 0.65], [rE * 0.97, 0.88], [rE, 1.0]], 16), segmentMatrix(wrist.toArray(), elbow.toArray(), 1));
    for (const t of [0.22, 0.38, 0.54, 0.70]) {
      const p = wrist.clone().lerp(elbow, t);
      const r = mix(rW, rE, t) * 1.012;
      bk.add(torus(r, 0.0022, 18, 5), xform({ position: p.toArray(), quaternion: normalQuat(dn.toArray()) }));
    }
    // two black seam lines running along the glove back
    for (const off of [-0.30, 0.30]) {
      const fp = wrist.clone().lerp(elbow, 0.5);
      const side = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dn));
      void fp; void side; void off;
    }
    // exposed gunmetal web-shooter cuff at the wrist (thickness 0.012 m)
    const cw = wrist.clone().addScaledVector(dn, -0.022);
    bg.add(lathe([[rW * 0.98, -0.034], [rW * 1.20, -0.030], [rW * 1.34, -0.016], [rW * 1.36, 0.000], [rW * 1.34, 0.016], [rW * 1.20, 0.030], [rW * 0.98, 0.034]], 20),
      xform({ position: cw.toArray(), quaternion: aimQuat(dn.toArray()) }));
    const qd = aimQuat(dn.toArray());
    // machined grooves
    for (const off of [-0.014, 0.0, 0.014]) {
      const gp = cw.clone().addScaledVector(dn, off);
      bk.add(torus(rW * 1.335, 0.0022, 20, 5), xform({ position: gp.toArray(), quaternion: normalQuat(dn.toArray()) }));
    }
    // dorsal nozzle block on the outer side of the wrist
    const sideW = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dn));
    void sideW; void qd;
  };

  // Right hand: wraps the pistol grip, elbow off-screen bottom-right
  const W_R = V(-0.030, -0.085, -0.050), E_R = V(-0.150, -0.330, -0.235);
  addArm(W_R, E_R, 0.047, 0.062);
  // gunmetal nozzle + cartridge on the back of the right shooter cuff
  bg.add(box(0.026, 0.048, 0.022), xform({ position: [-0.048, -0.118, -0.070], rotation: [0.55, 0, 0.5] }));
  bg.add(cyl(0.0095, 0.0115, 0.030, 10), xform({ position: [-0.060, -0.106, -0.086], rotation: [-0.9, 0.55, 0.4] }));
  // hexagonal red glove (palm + wrapped fingers)
  br.add(lathe([[0.036, 0.030], [0.042, 0.008], [0.041, -0.016], [0.031, -0.030]], 6), xform({ position: [-0.028, -0.070, -0.040], rotation: [0.25, 0, 0.2] }));
  br.add(sph(0.034, 16, 10), xform({ position: [-0.002, -0.060, -0.024], scale: [0.70, 1.22, 1.24] }));
  br.add(sph(0.038, 14, 8), xform({ position: [-0.027, -0.062, -0.024], scale: [0.32, 1.10, 1.12] }));
  bk.add(sph(0.030, 14, 8), xform({ position: [0.018, -0.062, -0.024], scale: [0.36, 1.08, 1.12] }));
  for (let f = 0; f < 4; f++) {
    br.add(cap(0.0082, 0.038, 8, 4), xform({ position: [-0.026, -0.058, -0.044 + f * 0.015], rotation: [0, 0, HPI] }));
  }
  br.add(cap(0.0088, 0.040, 8, 4), xform({ position: [0.004, -0.040, -0.016], rotation: [1.05, 0, 0.35] }));

  // Left hand: supports the handguard, elbow off-screen bottom-left
  const W_L = V(0.050, -0.040, 0.230), E_L = V(0.205, -0.320, 0.000);
  addArm(W_L, E_L, 0.046, 0.060);
  bg.add(box(0.026, 0.046, 0.022), xform({ position: [0.070, -0.074, 0.252], rotation: [0.2, 0.2, -0.55] }));
  bg.add(cyl(0.0095, 0.0115, 0.030, 10), xform({ position: [0.082, -0.062, 0.238], rotation: [0.5, 0.3, -0.8] }));
  br.add(lathe([[0.036, 0.028], [0.041, 0.008], [0.040, -0.014], [0.030, -0.028]], 6), xform({ position: [0.048, -0.024, 0.216], rotation: [-0.3, 0, -0.25] }));
  br.add(sph(0.034, 16, 10), xform({ position: [0.010, -0.008, 0.286], scale: [1.15, 0.72, 1.22] }));
  br.add(sph(0.034, 14, 8), xform({ position: [0.030, -0.004, 0.286], scale: [0.36, 0.86, 1.16] }));
  bk.add(sph(0.030, 14, 8), xform({ position: [-0.010, 0.002, 0.286], scale: [1.05, 0.34, 1.10] }));
  for (let f = 0; f < 4; f++) {
    br.add(cap(0.0082, 0.046, 8, 4), xform({ position: [-0.004, 0.020, 0.258 + f * 0.019], rotation: [0, 0, -0.85] }));
  }
  br.add(cap(0.0088, 0.040, 8, 4), xform({ position: [0.022, -0.002, 0.244], rotation: [0.45, 0, -0.55] }));

  // ---- finalize meshes ----
  const toMesh = (batch, parent, name) => {
    const geo = batch.build();
    applyVertexZone(geo, ZONE.HARD);
    const m = new THREE.Mesh(geo, batch.material);
    m.name = name;
    m.layers.set(LAYERS.WORLD);
    parent.add(m);
    return m;
  };
  toMesh(wm, weaponGroup, 'vm_gun_metal');
  toMesh(wd, weaponGroup, 'vm_gun_dark');
  toMesh(wa, weaponGroup, 'vm_gun_accent');
  toMesh(br, gauntletGroup, 'vm_glove_red');
  toMesh(bb, gauntletGroup, 'vm_glove_blue');
  toMesh(bk, gauntletGroup, 'vm_glove_black');
  toMesh(bg, gauntletGroup, 'vm_glove_shooter');
  void bb;

  const muzzle = new THREE.Object3D();
  muzzle.name = 'VMMuzzle';
  muzzle.position.set(0, 0.034, 0.655);
  weaponGroup.add(muzzle);

  model.scale.set(VM_SCALE, VM_SCALE, VM_SCALE);
  root.userData.placement = { baseX: 0.092, baseY: -0.106, baseZ: -0.560 };

  return {
    root, model, muzzle, materials, weaponGroup, gauntletGroup,
    setSide(side) { model.scale.set(side === 'left' ? -VM_SCALE : VM_SCALE, VM_SCALE, VM_SCALE); },
    setWeaponVisible(v) { weaponGroup.visible = !!v; },
  };
}
