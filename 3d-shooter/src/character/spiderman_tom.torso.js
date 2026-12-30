// 3d-shooter/src/character/spiderman_tom.torso.js
// Spider-Man (Tom Holland) torso stack:
//  - Torso_Group: crimson technical-fabric chest/back + navy side ribs, flush printed webbing,
//    raised 2 mm black structural seam piping, compact sharp geometric black spider chest emblem
//    (0.11 x 0.13 m) and rounded octagonal crimson back spider (0.15 x 0.16 m).
//  - Neck: crimson fabric neck with black seam rings.
//  - Spine: navy lower-torso bridge (waist).
//  - Hips: navy pelvis + crimson belt band with raised black seam piping.

import * as THREE from 'three';
import { ZONE, mix, sstep } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import {
  HPI, torus, table, splitParam, stripsOnSurface, seamTube, surfacePointNormal, spiderEmblemGeos, extrudePoly,
} from './spiderman_tom.prims.js';

// Torso profile: [v, rx, rz] from waist (v=0) to shoulder shelf (v=1).
const TK = [[0, 0.138, 0.098], [0.22, 0.135, 0.096], [0.45, 0.152, 0.108], [0.70, 0.178, 0.124], [0.88, 0.186, 0.121], [1.0, 0.148, 0.100]];
const TY0 = -0.150, TY1 = 0.180;

export function torsoAt(psi, v) {
  const [rx, rz] = table(TK, v);
  const y = mix(TY0, TY1, v);
  return [rx * Math.sin(psi), y, -0.004 + rz * Math.cos(psi)];
}
// u 0.5 = front (+Z), u 0/1 = back seam.
export const torsoSkin = (u, v) => torsoAt(-Math.PI + u * Math.PI * 2, v);
// Continuous back patch centred on the back seam (for webbing, seams, emblem).
export const torsoBackSkin = (u, v) => torsoAt(Math.PI + (u - 0.5) * 2.4, v);

function chestWebCurves() {
  const curves = [];
  const u0 = 0.5, v0 = 0.70, ru = 0.24, rv = 0.21;
  for (let k = 0; k < 12; k++) {
    const a = -Math.PI + k * (Math.PI / 6) + Math.PI / 12;
    let maxT = 1;
    if (Math.sin(a) > 1e-4) maxT = Math.min(maxT, (0.98 - u0) / (Math.sin(a) * ru));
    if (Math.sin(a) < -1e-4) maxT = Math.min(maxT, (u0 - 0.02) / (-Math.sin(a) * ru));
    if (Math.cos(a) > 1e-4) maxT = Math.min(maxT, (0.97 - v0) / (Math.cos(a) * rv));
    if (Math.cos(a) < -1e-4) maxT = Math.min(maxT, (v0 - 0.45) / (-Math.cos(a) * rv));
    maxT = Math.max(0.2, Math.min(1, maxT));
    curves.push({
      n: 14,
      at(t) {
        const r = 0.07 + (maxT - 0.07) * t;
        return [u0 + Math.sin(a) * r * ru, v0 + Math.cos(a) * r * rv];
      },
    });
  }
  for (const r of [0.16, 0.32, 0.48, 0.64, 0.80]) {
    curves.push({
      n: 30,
      at(t) {
        const a = t * Math.PI * 2;
        return [u0 + Math.cos(a) * r * ru, Math.min(0.97, Math.max(0.45, v0 + Math.sin(a) * r * rv))];
      },
    });
  }
  return curves;
}

function backWebCurves() {
  const curves = [];
  const u0 = 0.5, v0 = 0.72, ru = 0.30, rv = 0.22;
  for (let k = 0; k < 12; k++) {
    const a = k * (Math.PI / 6) + Math.PI / 12;
    curves.push({
      n: 12,
      at(t) {
        const r = 0.08 + 0.86 * t;
        return [Math.min(0.98, Math.max(0.02, u0 + Math.sin(a) * r * ru)), Math.min(0.97, Math.max(0.5, v0 + Math.cos(a) * r * rv))];
      },
    });
  }
  for (const r of [0.18, 0.36, 0.54, 0.72]) {
    curves.push({
      n: 26,
      at(t) {
        const a = t * Math.PI * 2;
        return [u0 + Math.cos(a) * r * ru, Math.min(0.97, Math.max(0.5, v0 + Math.sin(a) * r * rv))];
      },
    });
  }
  return curves;
}

function buildTorsoGroup(rig) {
  const B = createBatchSet(rig.materials);

  // Colour blocking: crimson central chest/back; navy side ribs + lower torso. Crisp face split.
  const isRed = (cu, cv, cen) => {
    const psi = -Math.PI + cu * Math.PI * 2;
    const ap = Math.abs(psi);
    if (cv > 0.44 && ap < 1.08) return true;
    if (cv > 0.50 && ap > Math.PI - 1.0) return true;
    return false;
  };
  const { a: redGeo, b: blueGeo } = splitParam(36, 26, torsoSkin, isRed);
  if (redGeo) B.add('suitRed', redGeo);
  if (blueGeo) B.add('suitBlue', blueGeo);

  // Trapezius / collar yoke rising from the shoulder shelf toward the neck (crimson).
  B.add('suitRed', splitParam(30, 6, (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const y = mix(0.178, 0.236, v);
    const rx = mix(0.148, 0.042, Math.pow(v, 0.85));
    const rz = mix(0.100, 0.040, Math.pow(v, 0.85));
    return [rx * Math.sin(psi), y, -0.004 + rz * Math.cos(psi)];
  }, () => true).a);
  // Collar lip (black) hugging the neck base.
  B.add('suitBlack', torus(0.050, 0.0026, 26, 6), { position: [0, 0.232, -0.004], rotation: [HPI, 0, 0], scale: [1, 1, 0.94] });

  // Raised 2 mm black structural seam piping on the red/blue boundary.
  const SEAM_R = 0.0010;
  for (const s of [1, -1]) {
    const uSeam = 0.5 + s * 1.08 / (Math.PI * 2);
    B.add('suitBlack', seamTube(torsoSkin, (t) => [uSeam, mix(0.44, 1.0, t)], SEAM_R, 24));
    B.add('suitBlack', seamTube(torsoSkin, (t) => [0.5 + s * t * 1.08 / (Math.PI * 2), 0.44], SEAM_R, 16));
  }
  for (const s of [1, -1]) {
    const uSeam = 0.5 + s * (1.0 / 2.4);
    B.add('suitBlack', seamTube(torsoBackSkin, (t) => [uSeam, mix(0.50, 1.0, t)], SEAM_R, 22));
    B.add('suitBlack', seamTube(torsoBackSkin, (t) => [0.5 + s * t * (1.0 / 2.4), 0.50], SEAM_R, 16));
  }
  // Centre-back vertical seam and waist seam ring (crisp 2 mm piping).
  B.add('suitBlack', seamTube(torsoSkin, (t) => [0.0, mix(0.02, 0.50, t)], SEAM_R, 22));

  // Flush printed webbing (1.8 mm wide, < 0.3 mm relief) over chest and back.
  for (const g of stripsOnSurface(torsoSkin, chestWebCurves(), { width: 0.0018, lift: 0.00025 })) B.add('suitBlack', g);
  for (const g of stripsOnSurface(torsoBackSkin, backWebCurves(), { width: 0.0018, lift: 0.00025 })) B.add('suitBlack', g);

  // Chest emblem: compact sharp-angled geometric black spider (0.11 m W x 0.13 m H) on the sternum.
  {
    const sp = surfacePointNormal(torsoSkin, 0.5, 0.655);
    const M = new THREE.Matrix4().compose(sp.p.clone().addScaledVector(sp.n, 0.0003), new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sp.n).normalize(),
        new THREE.Vector3().crossVectors(sp.n, new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sp.n).normalize()).normalize(),
        sp.n,
      ),
    ), new THREE.Vector3(1, 1, 1));
    for (const g of spiderEmblemGeos(0.11, 0.13, { thick: 0.0032, legW: 0.0050, round: false })) B.add('suitBlack', g, M);
  }

  // Back emblem: rounded octagonal crimson-red spider (0.15 m W x 0.16 m H) between the shoulder blades.
  {
    const sp = surfacePointNormal(torsoBackSkin, 0.5, 0.72);
    const xAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sp.n).normalize();
    const yAxis = new THREE.Vector3().crossVectors(sp.n, xAxis).normalize();
    const M = new THREE.Matrix4().compose(sp.p.clone().addScaledVector(sp.n, 0.0003), new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(xAxis, yAxis, sp.n),
    ), new THREE.Vector3(1, 1, 1));
    for (const g of spiderEmblemGeos(0.15, 0.16, { thick: 0.0032, legW: 0.0058, round: true })) B.add('emblemRed', g, M);
  }

  B.flush(rig, rig.groups.torso, { name: 'SpiderTorso', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'torso' });
}

function buildNeckAndSpine(rig) {
  // Neck: crimson fabric neck with two black seam rings.
  const N = createBatchSet(rig.materials);
  N.add('suitRed', new THREE.LatheGeometry([
    [0.050, -0.095], [0.049, -0.050], [0.046, 0.000], [0.044, 0.050], [0.043, 0.095],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 20), { scale: [1, 1, 0.94] });
  for (const y of [-0.018, 0.030]) {
    N.add('suitBlack', torus(0.0455, 0.0022, 22, 6), { position: [0, y, 0], rotation: [HPI, 0, 0], scale: [1, 1, 0.94] });
  }
  N.flush(rig, rig.bones.Neck, { name: 'SpiderNeck', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'torso' });

  // Spine bridge: navy lower-torso waist connecting pelvis and chest shell.
  const S = createBatchSet(rig.materials);
  const waist = (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const rx = mix(0.133, 0.144, v);
    const rz = mix(0.095, 0.103, v);
    return [rx * Math.sin(psi), mix(-0.085, 0.135, v), -0.004 + rz * Math.cos(psi)];
  };
  S.add('suitBlue', splitParam(30, 8, waist, () => true).a);
  // flush seam lines across the waist
  for (const v of [0.30, 0.62]) {
    for (const s of [1, -1]) {
      S.add('suitBlack', seamTube(waist, (t) => [0.5 + s * t * 1.08 / (Math.PI * 2), v], 0.0009, 14));
      S.add('suitBlack', seamTube(waist, (t) => [0.5 - s * t * 1.08 / (Math.PI * 2), v], 0.0009, 14));
    }
  }
  S.flush(rig, rig.bones.Spine, { name: 'SpiderWaist', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'torso' });
}

function buildHips(rig) {
  const B = createBatchSet(rig.materials);
  // Navy pelvis shell.
  const pelvis = (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const t = sstep(0.0, 0.45, v);
    const rx = mix(0.132, 0.146, t) * (1 - 0.07 * sstep(0.80, 1.0, v));
    const rz = mix(0.094, 0.104, t) * (1 - 0.06 * sstep(0.80, 1.0, v));
    return [rx * Math.sin(psi), mix(-0.115, 0.070, v), -0.004 + rz * Math.cos(psi)];
  };
  B.add('suitBlue', splitParam(30, 12, pelvis, () => true).a);

  // Crimson belt band around the top of the hips with raised black seam piping on both edges.
  const belt = (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const rr = 1 - 0.03 * Math.pow(Math.abs(v - 0.5) * 2, 3);
    return [0.149 * rr * Math.sin(psi), mix(0.040, 0.100, v), -0.004 + 0.106 * rr * Math.cos(psi)];
  };
  B.add('suitRed', splitParam(32, 6, belt, () => true).a);
  for (const v of [0.0, 1.0]) B.add('suitBlack', seamTube(belt, (t) => [t, v], 0.0011, 40));
  // centre-front seam line of the belt
  B.add('suitBlack', seamTube(belt, (t) => [0.5, t], 0.0010, 8));

  B.flush(rig, rig.bones.Hips, { name: 'SpiderHips', zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'torso' });
}

export function buildSpiderTorso(rig) {
  buildTorsoGroup(rig);
  buildNeckAndSpine(rig);
  buildHips(rig);
}
void extrudePoly;
