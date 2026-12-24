// 3d-shooter/src/character/doom.torso.js
// Doctor Doom torso stack: Torso_Group (wool tunic, segmented cuirass, plated lames, gorget,
// embossed gold clavicle medallions + 7-link sagging chain), Neck, Spine bridge and Hips
// (thick leather belt, brass buckle, tassets, 2 right-hip ammo pouches, left-hip pistol holster).

import * as THREE from 'three';
import { ZONE } from '../core/textures.js';
import { createBatchSet, paramSurface, facet, xform, aimQuat, normalQuat } from '../core/geoBatch.js';
import {
  HPI, box, cyl, sph, torus, lathe, table, extrudePoly, roundedPlate, ringPlate, mix, sstep,
} from './doom.prims.js';

const TUNIC_KNOTS = [[0, 0.150, 0.112], [0.35, 0.176, 0.130], [0.62, 0.196, 0.140], [0.85, 0.192, 0.128], [1, 0.112, 0.098]];

function buildTorsoGroup(rig) {
  const B = createBatchSet(rig.materials);

  // Sleeveless wool tunic shell (#1A4227)
  B.add('tunicCloth', paramSurface(28, 14, (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const [rx, rz] = table(TUNIC_KNOTS, v);
    const y = mix(-0.300, 0.235, v);
    return [rx * Math.sin(psi), y, -0.006 + rz * Math.cos(psi)];
  }));

  // Segmented steel cuirass with a raised front keel and a V-neck cut
  const CUIR_KNOTS = [[0, 0.186, 0.134], [0.30, 0.202, 0.148], [0.62, 0.210, 0.152], [0.85, 0.202, 0.140], [1, 0.150, 0.112]];
  B.add('plateSteel', paramSurface(32, 12, (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const [rx, rz] = table(CUIR_KNOTS, v);
    const front = Math.abs(psi);
    const keel = 0.014 * Math.pow(Math.max(0, 1 - front / 0.55), 1.3) * sstep(0.0, 0.15, v) * (1 - sstep(0.86, 1.0, v));
    const neckCut = 0.040 * (1 - sstep(0.22, 0.72, front)) * sstep(0.55, 1.0, v);
    const y = mix(-0.060, 0.185, v) - neckCut;
    return [rx * Math.sin(psi), y, -0.006 + (rz + keel) * Math.cos(psi)];
  }));

  // Three overlapping abdominal lames circling the waist
  for (let k = 0; k < 3; k++) {
    const y0 = -0.190 + k * 0.042;
    B.add('plateSteel', paramSurface(28, 3, (u, v) => {
      const psi = -Math.PI + u * Math.PI * 2;
      const rx = 0.163 + (2 - k) * 0.004 + 0.007 * (1 - v);
      const rz = 0.124 + (2 - k) * 0.004 + 0.007 * (1 - v);
      return [rx * Math.sin(psi), mix(y0, y0 + 0.056, v), -0.006 + rz * Math.cos(psi)];
    }));
  }

  // Gorget collar (flared ring around the neck)
  B.add('plateSteel', lathe([[0.130, 0.178], [0.124, 0.196], [0.106, 0.222], [0.095, 0.250], [0.090, 0.264]], 24));
  B.add('plateSteel', torus(0.124, 0.006, 24, 6), xform({ position: [0, 0.198, 0], rotation: [HPI, 0, 0] }));

  // Trapezius / shoulder yoke guard plates
  for (const s of [1, -1]) {
    B.add('plateSteel', paramSurface(5, 3, (u, v) => {
      const xL = mix(0.070, 0.212, u);
      const y = 0.234 - 0.032 * u * u - 0.040 * v * (0.35 + 0.65 * u);
      const z = mix(0.078, -0.095, v) * (1 - 0.22 * u);
      return [s * xL, y, z];
    }, { flat: true, flip: s < 0 }));
  }

  // Embossed circular gold medallions at the clavicles (radius 0.032 m)
  const MED_PROFILE = [
    [0.0, 0.0], [0.027, 0.0], [0.031, 0.004], [0.032, 0.010], [0.030, 0.013], [0.026, 0.011],
    [0.024, 0.008], [0.021, 0.009], [0.019, 0.013], [0.015, 0.015], [0.011, 0.013], [0.007, 0.015], [0.0, 0.017],
  ];
  for (const mx of [0.102, -0.102]) {
    const s = Math.sign(mx);
    const nrm = new THREE.Vector3(s * 0.22, 0.12, 0.97).normalize();
    const q = aimQuat([nrm.x, nrm.y, nrm.z]);
    const pos = new THREE.Vector3(mx, 0.150, 0.130);
    B.add('gold', lathe(MED_PROFILE, 24), xform({ position: pos.toArray(), quaternion: q }));
    B.add('gold', torus(0.0245, 0.0022, 22, 6), xform({
      position: [pos.x + nrm.x * 0.011, pos.y + nrm.y * 0.011, pos.z + nrm.z * 0.011],
      quaternion: normalQuat([nrm.x, nrm.y, nrm.z]),
    }));
    const studM = new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const lm = new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.0225, 0.011, Math.sin(a) * 0.0225);
      B.add('gold', sph(0.0032, 8, 6), studM.clone().multiply(lm));
    }
  }

  // Sagging 7-link gold chain bridged across the upper sternum
  const chainAt = (t) => new THREE.Vector3(
    mix(-0.078, 0.078, t),
    0.150 - 0.050 * Math.sin(Math.PI * t),
    0.150 + 0.034 * (1 - (2 * t - 1) ** 2),
  );
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.5) / 7;
    const p = chainAt(t);
    const tan = chainAt(Math.min(1, t + 0.02)).sub(chainAt(Math.max(0, t - 0.02))).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), tan);
    if (i % 2) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), HPI));
    B.add('gold', torus(0.0115, 0.0038, 16, 7), xform({ position: [p.x, p.y, p.z], quaternion: q, scale: [1.45, 1.0, 1.0] }));
  }

  B.flush(rig, rig.groups.torso, { name: 'Torso', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'torso' });
}

function buildNeckAndSpine(rig) {
  // Neck: cloth neck wrap under the hood/gorget
  const N = createBatchSet(rig.materials);
  N.add('hoodCloth', lathe([[0.076, -0.075], [0.070, -0.045], [0.064, 0.005], [0.060, 0.045], [0.058, 0.070]], 18, 0, Math.PI * 2), { scale: [1, 1, 0.92] });
  N.add('hoodCloth', torus(0.066, 0.0085, 20, 6), { position: [0, 0.012, 0], rotation: [HPI, 0, 0], scale: [1, 1, 0.92] });
  N.add('hoodCloth', torus(0.070, 0.0075, 20, 6), { position: [0, -0.032, 0], rotation: [HPI, 0, 0], scale: [1, 1, 0.92] });
  N.flush(rig, rig.bones.Neck, { name: 'Neck', zone: ZONE.CLOTH, hideFP: true, rim: true, bucket: 'torso' });

  // Spine bridge: wool tunic waist (keeps the torso connected through bends)
  const S = createBatchSet(rig.materials);
  S.add('tunicCloth', paramSurface(24, 3, (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const y = mix(-0.060, 0.120, v);
    return [mix(0.152, 0.160, v) * Math.sin(psi), y, -0.006 + mix(0.114, 0.122, v) * Math.cos(psi)];
  }));
  S.flush(rig, rig.bones.Spine, { name: 'Waist', zone: ZONE.CLOTH, hideFP: true, rim: true, bucket: 'torso' });
}

function beltFrame(psi) {
  const rx = 0.172, rz = 0.130;
  const p = new THREE.Vector3(Math.sin(psi) * rx, 0, 0.004 + Math.cos(psi) * rz);
  const n = new THREE.Vector3(Math.sin(psi) * rz, 0, Math.cos(psi) * rx).normalize();
  return { p, n, q: normalQuat([n.x, 0, n.z]) };
}

function buildHips(rig) {
  const B = createBatchSet(rig.materials);

  // Pelvis wool under-layer
  B.add('tunicCloth', paramSurface(24, 5, (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const t = sstep(0.0, 0.55, v);
    return [mix(0.146, 0.160, t) * Math.sin(psi), mix(-0.102, 0.050, v), -0.004 + mix(0.106, 0.120, t) * Math.cos(psi)];
  }));

  // Thick dark-brown leather belt (height 0.065 m, bevelled edges)
  B.add('leather', paramSurface(36, 4, (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const rr = 1 - 0.05 * Math.pow(Math.abs(v - 0.5) * 2, 3);
    return [0.172 * rr * Math.sin(psi), mix(-0.020, 0.045, v), 0.004 + 0.130 * rr * Math.cos(psi)];
  }));
  // belt keeper loops beside the buckle
  for (const s of [1, -1]) {
    B.add('leather', box(0.022, 0.060, 0.018), { position: [s * 0.116, 0.013, 0.110], rotation: [0, s * 0.62, 0] });
  }
  // Large rectangular brass buckle (#C8A232)
  B.add('brass', ringPlate(0.096, 0.078, 0.010, 0.064, 0.048, 0.006, 0.010, 0.002), { position: [0, 0.013, 0.132] });
  B.add('brass', roundedPlate(0.058, 0.042, 0.005, 0.007, 0.0015), { position: [0, 0.013, 0.139] });
  B.add('brass', box(0.022, 0.022, 0.006), { position: [0, 0.013, 0.1455], rotation: [0, 0, Math.PI / 4] });
  for (const s of [1, -1]) B.add('brass', sph(0.0042, 8, 6), { position: [s * 0.036, 0.013, 0.144] });

  // Overlapping armored tassets hanging from the belt
  for (const [a0, a1] of [[0.40, 1.30], [-1.30, -0.40]]) {
    B.add('plateSteel', paramSurface(7, 4, (u, v) => {
      const psi = mix(a0, a1, u);
      const rx = mix(0.194, 0.182, v), rz = mix(0.146, 0.134, v);
      return [rx * Math.sin(psi), mix(-0.172, -0.052, v), 0.004 + rz * Math.cos(psi)];
    }));
    B.add('plateSteel', paramSurface(7, 3, (u, v) => {
      const psi = mix(a0 + 0.05, a1 - 0.05, u);
      const rx = mix(0.186, 0.178, v), rz = mix(0.140, 0.132, v);
      return [rx * Math.sin(psi), mix(-0.100, -0.004, v), 0.004 + rz * Math.cos(psi)];
    }));
  }

  // Two rectangular leather ammo pouches on the RIGHT hip (character right = -X)
  for (const psi of [-0.82, -1.42]) {
    const f = beltFrame(psi);
    const M = new THREE.Matrix4().compose(f.p.clone().addScaledVector(f.n, 0.020), f.q, new THREE.Vector3(1, 1, 1));
    B.add('leather', extrudePoly([[-0.029, -0.040], [0.029, -0.040], [0.031, 0.038], [-0.031, 0.038]], 0.032, 0.005), M.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.028, -0.016)));
    B.add('leather', roundedPlate(0.064, 0.042, 0.008, 0.008, 0.002), M.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.010, 0.016)));
    B.add('brass', sph(0.0046, 8, 6), M.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.020, 0.027)));
  }

  // Fitted leather pistol holster + holstered sidearm on the LEFT hip (+X)
  {
    const f = beltFrame(1.32);
    const tilt = new THREE.Matrix4().makeRotationX(-0.26);
    const M = new THREE.Matrix4().compose(f.p.clone().addScaledVector(f.n, 0.026), f.q, new THREE.Vector3(1, 1, 1)).multiply(tilt);
    const off = (x, y, z) => M.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
    B.add('leather', extrudePoly([[-0.032, 0.040], [0.035, 0.040], [0.043, 0.008], [0.036, -0.062], [0.022, -0.112], [-0.026, -0.106], [-0.038, -0.020]], 0.040, 0.006), off(0, -0.030, -0.020));
    B.add('leather', box(0.074, 0.014, 0.012), off(0, 0.012, 0.024));
    // holstered pistol: slide + beavertail + grip
    B.add('plateSteel', box(0.024, 0.030, 0.092), off(0.002, 0.060, -0.004));
    B.add('plateSteel', box(0.018, 0.020, 0.050), off(0.002, 0.062, 0.052));
    B.add('plateSteel', box(0.023, 0.066, 0.034), off(-0.010, 0.024, -0.046));
    B.add('plateSteel', box(0.026, 0.014, 0.030), off(0.002, 0.078, -0.040));
    B.add('brass', sph(0.0045, 8, 6), off(0.002, 0.070, 0.062));
  }

  B.flush(rig, rig.bones.Hips, { name: 'Hips', zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'torso' });
}

export function buildDoomTorso(rig) {
  buildTorsoGroup(rig);
  buildNeckAndSpine(rig);
  buildHips(rig);
}
