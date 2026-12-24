// 3d-shooter/src/character/doom.rigs.js
// Doctor Doom weapon prop + isolated 1P viewmodel rig.
//  - 3P: test carbine prop merged into 3 weapon-bucket meshes with grip / mag / muzzle sockets.
//  - 1P: BOTH steel gauntlet forearms (vambraces, flared cuffs, leather strap seams, knuckle ridges,
//        emerald palm vents + additive glow) holding the carbine, rendered in the isolated vmScene pass
//        (depth compressed to [0.0, 0.1], viewmodel_fov 60, crisp casting recoil, zero idle sway bob).

import * as THREE from 'three';
import { LAYERS } from '../core/constants.js';
import { ZONE, applyVertexZone } from '../core/textures.js';
import { createBatchSet, GeoBatch, xform, aimQuat, normalQuat, segmentMatrix } from '../core/geoBatch.js';
import { createCharacterMaterial, createWeaponMaterial, createVFXMaterial } from '../core/materials.js';
import { DOOM_MATERIALS, HPI, box, cyl, sph, cap, torus, lathe, plane, mix } from './doom.prims.js';

// ---------------------------------------------------------------------------
// 3P test carbine (decoupled holder parented to rig.root, driven by AnimGraph 2)
// ---------------------------------------------------------------------------
export function buildDoomWeapon3P(rig) {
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
  const vmWeaponDefs = {
    gunMetal: { bucket: 'weapon', surface: 'darkSteel', tint: [0.38, 0.42, 0.50], normalScale: 0.6, specMul: 0.18, uvScale: [1.5, 1.5] },
    gunDark: { bucket: 'weapon', surface: 'darkSteel', tint: [0.22, 0.24, 0.29], normalScale: 0.6, specMul: 0.16, uvScale: [1.6, 1.6] },
    gunAccent: { bucket: 'weapon', surface: 'goldPlate', tint: [0.82, 0.62, 0.28], normalScale: 0.6, specMul: 0.20, uvScale: [1.2, 1.2] },
  };
  const wMats = {};
  for (const key of ['gunMetal', 'gunDark', 'gunAccent']) {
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
  const gauntletGroup = new THREE.Group(); gauntletGroup.name = 'VMGauntlets'; model.add(gauntletGroup);
  const glowGroup = new THREE.Group(); glowGroup.name = 'VMGlow'; model.add(glowGroup);

  // ---- viewmodel test carbine (merged into 3 weapon meshes) ----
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

  // ---- both steel gauntlets (merged into armor / leather / emerald VM meshes) ----
  const ba = new GeoBatch(vmMats.plateSteel), bl = new GeoBatch(vmMats.leather), be = new GeoBatch(vmMats.emerald);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const addArm = (wrist, elbow, rW, rE, knuckles) => {
    const a = wrist.toArray(), b = elbow.toArray();
    const dir = elbow.clone().sub(wrist);
    const len = dir.length();
    const dn = dir.clone().normalize();
    // tapered vambrace with raised longitudinal flutes
    ba.add(lathe([[rW, 0], [rW * 1.06, 0.06], [mix(rW, rE, 0.45), 0.45], [rE * 0.96, 0.90], [rE, 1.0]], 16), segmentMatrix(a, b, 1));
    for (const [fx, fy] of [[0.86, 0.0], [0.66, 0.62], [0.0, 0.96]]) {
      const fdir = new THREE.Vector3(fx, 0, fy).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dn));
      const fp = wrist.clone().lerp(elbow, 0.5).addScaledVector(fdir, mix(rW, rE, 0.5));
      ba.add(cap(0.006, len * 0.72, 6, 8), xform({
        position: fp.toArray(), quaternion: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dn), scale: [1, 1, 1],
      }));
      ba.parts[ba.parts.length - 1].applyMatrix4(new THREE.Matrix4());
    }
    // flared cuff at the wrist
    ba.add(lathe([[rW * 1.10, 0], [rW * 1.32, 0.014], [rW * 1.24, 0.046], [rW * 1.02, 0.068]], 16), xform({
      position: wrist.clone().addScaledVector(dn, 0.012).toArray(), quaternion: aimQuat(dn.toArray()),
    }));
    // two leather strap seams around the vambrace
    for (const t of [0.34, 0.72]) {
      const p = wrist.clone().lerp(elbow, t);
      const r = mix(rW, rE, t) * 1.035;
      bl.add(torus(r, 0.0052, 18, 6), xform({ position: p.toArray(), quaternion: normalQuat(dn.toArray()) }));
    }
    // knuckle ridges + finger plates (screen-visible dorsal detail)
    for (let i = 0; i < knuckles.length; i++) {
      const k = knuckles[i];
      ba.add(box(0.014, 0.018, 0.015), xform({ position: [k[0], k[1], k[2]], rotation: [k[3] || 0, 0, k[4] || 0] }));
    }
  };

  // Right gauntlet: wraps the pistol grip, elbow off-screen bottom-right
  const W_R = V(-0.030, -0.085, -0.050), E_R = V(-0.150, -0.330, -0.235);
  addArm(W_R, E_R, 0.047, 0.062, [
    [-0.030, -0.055, -0.050, 0, 0.18], [-0.032, -0.056, -0.032, 0, 0.18], [-0.032, -0.056, -0.014, 0, 0.18], [-0.030, -0.055, 0.003, 0, 0.18],
  ]);
  // right palm + fingers wrapped around the grip
  ba.add(sph(0.034, 16, 10), xform({ position: [-0.002, -0.060, -0.024], scale: [0.70, 1.22, 1.24] }));
  ba.add(sph(0.038, 14, 8), xform({ position: [-0.027, -0.062, -0.024], scale: [0.32, 1.10, 1.12] }));
  bl.add(sph(0.030, 14, 8), xform({ position: [0.018, -0.062, -0.024], scale: [0.36, 1.08, 1.12] }));
  for (let f = 0; f < 4; f++) {
    ba.add(cap(0.0082, 0.038, 8, 4), xform({ position: [-0.026, -0.058, -0.044 + f * 0.015], rotation: [0, 0, HPI] }));
  }
  ba.add(cap(0.0088, 0.040, 8, 4), xform({ position: [0.004, -0.040, -0.016], rotation: [1.05, 0, 0.35] }));

  // Left gauntlet: supports the handguard, elbow off-screen bottom-left
  const W_L = V(0.050, -0.040, 0.230), E_L = V(0.205, -0.320, 0.000);
  addArm(W_L, E_L, 0.046, 0.060, [
    [0.034, -0.002, 0.262, 0.15, 0], [0.036, -0.002, 0.280, 0.15, 0], [0.036, -0.002, 0.298, 0.15, 0], [0.034, -0.002, 0.314, 0.15, 0],
  ]);
  // left palm under the handguard + fingers curling over the top
  ba.add(sph(0.034, 16, 10), xform({ position: [0.010, -0.008, 0.286], scale: [1.15, 0.72, 1.22] }));
  ba.add(sph(0.034, 14, 8), xform({ position: [0.030, -0.004, 0.286], scale: [0.36, 0.86, 1.16] }));
  bl.add(sph(0.030, 14, 8), xform({ position: [-0.010, 0.002, 0.286], scale: [1.05, 0.34, 1.10] }));
  for (let f = 0; f < 4; f++) {
    ba.add(cap(0.0082, 0.046, 8, 4), xform({ position: [-0.004, 0.020, 0.258 + f * 0.019], rotation: [0, 0, -0.85] }));
  }
  ba.add(cap(0.0088, 0.040, 8, 4), xform({ position: [0.022, -0.002, 0.244], rotation: [0.45, 0, -0.55] }));

  // Emerald palm vents (MAER.B emissive, gain 3.5) + radial additive glow sprites on BOTH gauntlets
  const glowMat = createVFXMaterial({ color: [0.017, 0.92, 0.15], intensity: 1.2, pulse: 1.35, radial: true });
  glowMat.stencilWrite = false;
  const ventProfile = [[0.0, 0.0], [0.016, 0.0], [0.019, 0.004], [0.016, 0.007], [0.010, 0.005], [0.0, 0.006]];
  const addVent = (wrist, elbow, t, normal, rArm, glowSize) => {
    const P = wrist.clone().lerp(elbow, t);
    const n = new THREE.Vector3(normal[0], normal[1], normal[2]).normalize();
    const pos = P.clone().addScaledVector(n, rArm * 1.04);
    be.add(lathe(ventProfile, 18), xform({ position: pos.toArray(), quaternion: aimQuat(n.toArray()) }));
    // slotted grille over the vent (armor)
    const qn = normalQuat(n.toArray());
    const gm = new THREE.Matrix4().compose(pos, qn, V(1, 1, 1));
    for (const dy of [-0.008, 0, 0.008]) ba.add(box(0.0035, 0.0032, 0.028), gm.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.0085 + 0, 0)).multiply(new THREE.Matrix4().makeRotationZ(HPI)).multiply(new THREE.Matrix4().makeTranslation(0, dy, 0)));
    const g = plane(glowSize, glowSize);
    g.applyMatrix4(xform({ quaternion: qn }));
    const mesh = new THREE.Mesh(g, glowMat);
    mesh.position.copy(pos).addScaledVector(n, 0.014);
    mesh.layers.set(LAYERS.WORLD);
    mesh.name = 'VMVentGlow';
    glowGroup.add(mesh);
  };
  addVent(W_R, E_R, 0.26, [-0.30, -0.30, -0.90], 0.052, 0.16);
  addVent(W_L, E_L, 0.24, [0.22, -0.34, -0.91], 0.051, 0.16);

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
  toMesh(ba, gauntletGroup, 'vm_gauntlet_armor');
  toMesh(bl, gauntletGroup, 'vm_gauntlet_leather');
  toMesh(be, gauntletGroup, 'vm_gauntlet_emerald');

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
