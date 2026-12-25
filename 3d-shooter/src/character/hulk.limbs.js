// 3d-shooter/src/character/hulk.limbs.js
// Hulk — hyper-muscular limbs (one continuous parametric skin per bone + boulder deltoids + raised veins).
//  - Arms: biceps / triceps relief on the upper arm, boulder deltoid (r = 0.232 m, lathe profile) with
//    forehead-sweat sheen, forearm r ~0.16 m tapering to a 0.11 m wrist, massive clenched fists.
//  - Legs: pillar thighs r = 0.238 m with quad / vastus / hamstring / adductor relief, colossal calves with
//    two gastrocnemius heads, kneecaps, wide bare feet (0.42 m L x 0.20 m W) with 5 thick articulated toes.
// Character faces +Z; character LEFT = +X, RIGHT = -X. Limb bones extend along local -Y.
// psi convention on limb surfaces: 0 = front (+Z), +psi toward +X.

import * as THREE from 'three';
import { ZONE, mix, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import {
  table, gaussPsi, gauss1, paramGrid, veinOnSurface, spline3D, chainSegment, sph, lathe, HPI,
} from './hulk.prims.js';

// Generic limb surface: ellipse profile along local -Y with radial muscle relief.
function limbSurf(y0, y1, prof, reliefFn, cz = 0) {
  return (u, v) => {
    const vv = clamp01(v);
    const psi = -Math.PI + u * Math.PI * 2;
    const r = table(prof, vv)[0];
    const d = reliefFn ? reliefFn(psi, vv) : 0;
    return [(r + d) * Math.sin(psi), mix(y0, y1, vv), cz + (r + d * 0.95) * Math.cos(psi)];
  };
}
const uvOf = (psi, v) => [0.5 + psi / (Math.PI * 2), v];

// ---------------------------------------------------------------------------
// ARM
// ---------------------------------------------------------------------------
function buildArm(rig, tag, s) {
  const M = rig.materials;
  const d = rig.dims;
  const UA = d.upperArmLen, FA = d.forearmLen;

  // ---------------- UpperArm: biceps / triceps + boulder deltoid + veins ----------------
  {
    const surf = limbSurf(0.045, -UA, [[0, 0.175], [0.12, 0.195], [0.36, 0.198], [0.68, 0.168], [1.0, 0.135]], (psi, v) => {
      const biceps = 0.044 * gaussPsi(psi, 0, 0.50) * gauss1(v, 0.42, 0.155);
      const bicepsCleft = -0.010 * gaussPsi(psi, 0, 0.07) * gauss1(v, 0.40, 0.12);
      const triceps = 0.040 * gaussPsi(psi, Math.PI, 0.58) * gauss1(v, 0.36, 0.19);
      const latHead = 0.020 * gaussPsi(psi, s * 2.15, 0.32) * gauss1(v, 0.26, 0.14);
      const brachialis = 0.018 * gaussPsi(psi, s * 1.45, 0.32) * gauss1(v, 0.58, 0.12);
      return biceps + bicepsCleft + triceps + latHead + brachialis;
    });

    // Skin shell
    const S = createBatchSet({ skin: M.skin, skinSheen: M.skinSheen });
    S.add('skin', paramGrid(30, 22, surf, { uvScale: 1 }));
    // Boulder deltoid cap (lathe boulder, outer edge 0.445 + 0.018 + 0.232 = 0.695 -> shoulder span 1.39 m)
    const deltPts = [[0.020, -0.225], [0.105, -0.198], [0.170, -0.140], [0.212, -0.060], [0.232, 0.020], [0.226, 0.082], [0.190, 0.142], [0.125, 0.188], [0.045, 0.214], [0.012, 0.220]];
    S.add('skinSheen', lathe(deltPts, 28), { position: [s * 0.018, 0.018, 0.004], scale: [1.0, 1.02, 1.0] });
    S.flush(rig, rig.bones['UpperArm' + tag], { name: 'HulkUpperArm' + tag, zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'limbs' });

    // Raised veins: deltoid branches (3D spline over the boulder dome) + biceps vine.
    const V = createBatchSet({ skinVein: M.skinVein });
    const cD = [s * 0.018, 0.018, 0.004];
    const R = 0.238;
    const dPt = (az, el, lift = 0.004) => [
      cD[0] + s * Math.cos(el) * Math.sin(az) * (R + lift),
      cD[1] + Math.sin(el) * (R + lift),
      cD[2] + Math.cos(el) * Math.cos(az) * (R + lift),
    ];
    V.add('skinVein', spline3D([dPt(0.30, 0.62, 0.006), dPt(0.68, 0.56, 0.006), dPt(1.05, 0.42, 0.006), dPt(1.45, 0.22, 0.006), dPt(1.72, -0.02, 0.006), dPt(1.82, -0.26, 0.006)], { radius: 0.0130, radial: 7, segs: 30 }));
    V.add('skinVein', spline3D([dPt(0.68, 0.56, 0.006), dPt(0.52, 0.36, 0.006), dPt(0.42, 0.14, 0.006), dPt(0.40, -0.08, 0.006)], { radius: 0.0098, radial: 6, segs: 20 }));
    V.add('skinVein', spline3D([dPt(1.05, 0.42, 0.006), dPt(1.20, 0.20, 0.006), dPt(1.16, -0.04, 0.006), dPt(1.02, -0.26, 0.006)], { radius: 0.0094, radial: 6, segs: 20 }));
    V.add('skinVein', spline3D([dPt(1.45, 0.22, 0.006), dPt(1.62, 0.42, 0.006), dPt(1.66, 0.64, 0.006)], { radius: 0.0078, radial: 6, segs: 14 }));
    // Biceps vein with one branch.
    V.add('skinVein', veinOnSurface(surf, [uvOf(s * 0.20, 0.16), uvOf(s * 0.15, 0.30), uvOf(s * 0.05, 0.44), uvOf(-s * 0.03, 0.58)], { radius: 0.0120, lift: 0.0060, segs: 22 }));
    V.add('skinVein', veinOnSurface(surf, [uvOf(s * 0.15, 0.30), uvOf(s * 0.34, 0.38), uvOf(s * 0.44, 0.50), uvOf(s * 0.46, 0.62)], { radius: 0.0090, lift: 0.0060, segs: 18 }));
    V.flush(rig, rig.bones['UpperArm' + tag], { name: 'HulkUpperArmVeins' + tag, zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'limbs' });
  }

  // ---------------- Forearm: r ~0.16 m -> 0.11 m wrist, dorsal veins ----------------
  {
    const surf = limbSurf(0.030, -FA, [[0, 0.160], [0.12, 0.166], [0.34, 0.160], [0.60, 0.142], [0.84, 0.120], [1.0, 0.110]], (psi, v) => {
      const brachio = 0.028 * gaussPsi(psi, s * 0.50, 0.44) * gauss1(v, 0.22, 0.14);
      const flexors = 0.018 * gaussPsi(psi, -s * 0.55, 0.48) * gauss1(v, 0.40, 0.18);
      const extensors = 0.016 * gaussPsi(psi, s * 2.30, 0.48) * gauss1(v, 0.35, 0.20);
      return brachio + flexors + extensors;
    });
    const S = createBatchSet({ skin: M.skin });
    S.add('skin', paramGrid(28, 22, surf, { uvScale: 1 }));
    // Elbow olecranon (back of the elbow).
    S.add('skin', sph(0.124, 18, 12), { position: [0, 0.012, -0.030], scale: [0.96, 1.02, 0.94] });
    S.flush(rig, rig.bones['Forearm' + tag], { name: 'HulkForearm' + tag, zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'limbs' });

    // Dorsal forearm vein tree (outer side) + one inner branch.
    const V = createBatchSet({ skinVein: M.skinVein });
    V.add('skinVein', veinOnSurface(surf, [uvOf(s * 1.32, 0.05), uvOf(s * 1.42, 0.22), uvOf(s * 1.50, 0.42), uvOf(s * 1.50, 0.62), uvOf(s * 1.56, 0.84), uvOf(s * 1.58, 0.96)], { radius: 0.0125, lift: 0.0060, segs: 26 }));
    V.add('skinVein', veinOnSurface(surf, [uvOf(s * 1.42, 0.22), uvOf(s * 1.72, 0.30), uvOf(s * 1.92, 0.42), uvOf(s * 1.98, 0.56), uvOf(s * 1.92, 0.70)], { radius: 0.0098, lift: 0.0060, segs: 20 }));
    V.add('skinVein', veinOnSurface(surf, [uvOf(s * 1.50, 0.42), uvOf(s * 1.26, 0.52), uvOf(s * 1.06, 0.64), uvOf(s * 1.00, 0.78)], { radius: 0.0094, lift: 0.0060, segs: 20 }));
    V.add('skinVein', veinOnSurface(surf, [uvOf(s * 1.50, 0.62), uvOf(s * 1.76, 0.68), uvOf(s * 1.90, 0.80), uvOf(s * 1.86, 0.92)], { radius: 0.0082, lift: 0.0060, segs: 18 }));
    V.add('skinVein', veinOnSurface(surf, [uvOf(-s * 0.62, 0.10), uvOf(-s * 0.52, 0.26), uvOf(-s * 0.40, 0.42), uvOf(-s * 0.36, 0.56)], { radius: 0.0100, lift: 0.0060, segs: 20 }));
    V.flush(rig, rig.bones['Forearm' + tag], { name: 'HulkForearmVeins' + tag, zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'limbs' });
  }

  // ---------------- Hand: massive clenched fist on Hand bone (origin = wrist, extends -Y) ----------------
  {
    const S = createBatchSet({ skin: M.skin, skinSheen: M.skinSheen });
    // Seamless wrist cuff continuing the forearm taper.
    S.add('skin', lathe([[0.110, 0.038], [0.114, 0.000], [0.120, -0.042], [0.132, -0.075]], 20));
    // Back-of-hand / palm mass.
    S.add('skin', sph(0.108, 22, 14), { position: [0, -0.092, 0.004], scale: [1.02, 1.06, 0.92] });
    // Hypothenar heel pad on the palm side.
    S.add('skin', sph(0.050, 14, 10), { position: [-s * 0.030, -0.088, -0.050], scale: [0.95, 1.1, 0.9] });

    // Four curled fingers: knuckle -> down -> curling inward into the palm.
    const zs = [0.064, 0.022, -0.020, -0.058];
    const rs = [0.038, 0.039, 0.038, 0.034];
    for (let i = 0; i < 4; i++) {
      const z = zs[i], r = rs[i];
      const P0 = [s * 0.032, -0.150, z * 1.05];
      const P1 = [s * 0.012, -0.196 - (1 - Math.abs(i - 1.5) * 0.15) * 0.0, z * 1.06];
      const P2 = [-s * 0.038, -0.192, z * 0.98];
      const P3 = [-s * 0.072, -0.142, z * 0.92];
      S.add('skin', chainSegment(P0, P1, r, 12, 4));
      S.add('skin', chainSegment(P1, P2, r * 0.94, 12, 4));
      S.add('skin', chainSegment(P2, P3, r * 0.86, 12, 4));
      // Knuckle head (sheen).
      S.add('skinSheen', sph(r * 1.03, 14, 10), { position: [s * 0.034, -0.150, z * 1.05], scale: [1.0, 0.95, 0.96] });
    }
    // Thumb wrapped across the front of the fist.
    const T0 = [s * 0.020, -0.072, 0.086], T1 = [-s * 0.020, -0.110, 0.120], T2 = [-s * 0.062, -0.100, 0.100];
    S.add('skin', chainSegment(T0, T1, 0.045, 12, 4));
    S.add('skin', chainSegment(T1, T2, 0.038, 12, 4));
    S.flush(rig, rig.bones['Hand' + tag], { name: 'HulkHand' + tag, zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'limbs' });

    // Back-of-hand vein branch.
    const V = createBatchSet({ skinVein: M.skinVein });
    V.add('skinVein', spline3D([
      [s * 0.084, -0.006, 0.022], [s * 0.096, -0.040, 0.032], [s * 0.086, -0.082, 0.046], [s * 0.060, -0.118, 0.054], [s * 0.044, -0.140, 0.058],
    ], { radius: 0.0098, radial: 6, segs: 22 }));
    V.add('skinVein', spline3D([
      [s * 0.096, -0.040, 0.032], [s * 0.084, -0.052, -0.010], [s * 0.068, -0.092, -0.034], [s * 0.052, -0.128, -0.042],
    ], { radius: 0.0060, radial: 6, segs: 18 }));
    V.flush(rig, rig.bones['Hand' + tag], { name: 'HulkHandVein' + tag, zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'limbs' });
  }
}

// ---------------------------------------------------------------------------
// LEG
// ---------------------------------------------------------------------------
function buildLeg(rig, tag, s) {
  const M = rig.materials;
  const d = rig.dims;
  const TH = d.thighLen, SH = d.shinLen;
  const BOT = -d.ankleRest; // ground plane in Foot local space

  // ---------------- UpperLeg: pillar thigh r = 0.238 m ----------------
  {
    const surf = limbSurf(0.050, -TH, [[0, 0.220], [0.12, 0.238], [0.45, 0.225], [0.75, 0.190], [1.0, 0.155]], (psi, v) => {
      const quad = 0.046 * gaussPsi(psi, 0.20, 0.54) * gauss1(v, 0.42, 0.20);
      const vastus = 0.026 * gaussPsi(psi, s * 1.12, 0.34) * gauss1(v, 0.45, 0.22);
      const ham = 0.038 * gaussPsi(psi, Math.PI, 0.60) * gauss1(v, 0.36, 0.20);
      const add = 0.020 * gaussPsi(psi, -s * 0.90, 0.40) * gauss1(v, 0.25, 0.15);
      return quad + vastus + ham + add;
    });
    const S = createBatchSet({ skin: M.skin });
    S.add('skin', paramGrid(34, 26, surf, { uvScale: 1 }));
    // Hip cap hidden under the shorts leg cuff.
    S.add('skin', sph(0.220, 20, 12), { position: [0, 0.028, 0], scale: [1.0, 0.92, 1.0] });
    S.flush(rig, rig.bones['UpperLeg' + tag], { name: 'HulkUpperLeg' + tag, zone: ZONE.SKIN_SOFT, hideFP: false, rim: true, bucket: 'limbs' });
  }

  // ---------------- LowerLeg: colossal calves ----------------
  {
    const surf = limbSurf(0.035, -SH, [[0, 0.150], [0.10, 0.158], [0.28, 0.184], [0.50, 0.160], [0.75, 0.115], [1.0, 0.086]], (psi, v) => {
      const gastroc = 0.046 * (gaussPsi(psi, Math.PI - 0.34, 0.30) + gaussPsi(psi, Math.PI + 0.34, 0.30)) * gauss1(v, 0.285, 0.115);
      const soleus = 0.016 * gaussPsi(psi, Math.PI, 0.70) * gauss1(v, 0.48, 0.10);
      const shin = 0.014 * gaussPsi(psi, 0, 0.16) * gauss1(v, 0.40, 0.25);
      return gastroc + soleus + shin;
    });
    const S = createBatchSet({ skin: M.skin, skinSheen: M.skinSheen });
    S.add('skin', paramGrid(30, 24, surf, { uvScale: 1 }));
    // Kneecap.
    S.add('skinSheen', sph(0.106, 18, 12), { position: [0, 0.008, 0.054], scale: [1.0, 1.06, 0.62] });
    S.flush(rig, rig.bones['LowerLeg' + tag], { name: 'HulkLowerLeg' + tag, zone: ZONE.SKIN_SOFT, hideFP: false, rim: true, bucket: 'limbs' });

    // Calf vein on the outer gastrocnemius.
    const V = createBatchSet({ skinVein: M.skinVein });
    V.add('skinVein', veinOnSurface(surf, [uvOf(s * 2.35, 0.16), uvOf(s * 2.15, 0.28), uvOf(s * 2.02, 0.42), uvOf(s * 2.05, 0.56), uvOf(s * 2.2, 0.70)], { radius: 0.0105, lift: 0.0060, segs: 22 }));
    V.add('skinVein', veinOnSurface(surf, [uvOf(s * 2.15, 0.28), uvOf(s * 2.55, 0.34), uvOf(s * 2.78, 0.46)], { radius: 0.0080, lift: 0.0060, segs: 16 }));
    V.flush(rig, rig.bones['LowerLeg' + tag], { name: 'HulkLowerLegVein' + tag, zone: ZONE.SKIN_SOFT, hideFP: false, rim: true, bucket: 'limbs' });
  }

  // ---------------- Foot: wide bare foot (0.42 m L x 0.20 m W) + 5 thick articulated toes ----------------
  {
    const W = [[0, 0.040], [0.08, 0.078], [0.25, 0.094], [0.50, 0.100], [0.78, 0.102], [0.93, 0.096], [1.0, 0.080]];
    const TOP = [[0, 0.070], [0.12, 0.125], [0.28, 0.150], [0.50, 0.108], [0.75, 0.074], [0.90, 0.058], [1.0, 0.046]];
    const Z0 = -0.125, Z1 = 0.222;
    const footFn = (u, v) => {
      const phi = -Math.PI + u * Math.PI * 2;
      const w = table(W, v)[0];
      const yt = table(TOP, v)[0];
      const yc = (yt + BOT) / 2, hh = (yt - BOT) / 2;
      return [w * Math.sin(phi), yc + hh * Math.cos(phi), mix(Z0, Z1, v)];
    };
    const S = createBatchSet({ skin: M.skin });
    S.add('skin', paramGrid(26, 22, footFn, { uvScale: 1 }));
    // Ankle collar (skin flowing from shin into the foot).
    S.add('skin', lathe([[0.090, 0.040], [0.104, -0.020], [0.112, -0.075], [0.100, -0.112]], 20), { position: [0, 0, -0.018], scale: [1, 1, 1.05] });
    // Heel pad.
    S.add('skin', sph(0.060, 16, 10), { position: [0, -0.105, -0.088], scale: [1.28, 0.66, 1.0] });

    // 5 thick toes: big toe on the medial side (x = -s * 0.060), little toe lateral (x = s * 0.086).
    const xs = [-0.060, -0.016, 0.022, 0.056, 0.086];
    const rs = [0.039, 0.032, 0.030, 0.028, 0.025];
    const l1 = [0.054, 0.046, 0.042, 0.037, 0.031];
    const l2 = [0.048, 0.040, 0.035, 0.031, 0.026];
    const fan = [-0.10, -0.035, 0.035, 0.11, 0.20];
    const zb = [0.208, 0.204, 0.200, 0.194, 0.186];
    for (let i = 0; i < 5; i++) {
      const r = rs[i];
      const yc = BOT + r;
      const ang = s * fan[i];
      const dir = [Math.sin(ang), 0, Math.cos(ang)];
      const P0 = [s * xs[i], yc, zb[i]];
      const P1 = [P0[0] + dir[0] * l1[i], yc + 0.002, P0[2] + dir[2] * l1[i]];
      const P2 = [P1[0] + dir[0] * l2[i], yc, P1[2] + dir[2] * l2[i]];
      S.add('skin', chainSegment(P0, P1, r, 12, 4));
      S.add('skin', chainSegment(P1, P2, r * 0.90, 12, 4));
    }
    S.flush(rig, rig.bones['Foot' + tag], { name: 'HulkFoot' + tag, zone: ZONE.SKIN_SOFT, hideFP: false, rim: true, bucket: 'limbs' });
  }
}

export function buildHulkLimbs(rig) {
  buildArm(rig, '_L', 1);
  buildArm(rig, '_R', -1);
  buildLeg(rig, '_L', 1);
  buildLeg(rig, '_R', -1);
}

void THREE; void HPI;
