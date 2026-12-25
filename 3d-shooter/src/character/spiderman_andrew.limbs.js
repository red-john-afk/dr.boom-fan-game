// 3d-shooter/src/character/spiderman_andrew.limbs.js
// Spider-Man — Andrew Garfield (TASM2) articulated suit limbs (one merged mesh per material per bone):
//  - Long limbs: upper arms 0.172 H, forearms 0.170 H (longer than Tom Holland), thighs 0.248 H, shins 0.236 H.
//  - Arms: crimson deltoid caps + outer sleeves, cobalt inner arms, physically extruded gunmetal webbing
//    (TubeGeometry) on the red zones, raised gunmetal piping on the red/blue boundary, streamlined
//    uninterrupted crimson glove cuffs (ZERO bulky cuffs / gadgets), long slender gloved hands with open
//    fingers in a relaxed web-shoot athletic posture.
//  - Legs: cobalt thighs/shins, crimson mid-calf boots with full 3D gunmetal webbing, dark rubber soles.
// Character faces +Z; character LEFT = +X, RIGHT = -X. Limb bones extend along local -Y.
// psi convention on limb surfaces: 0 = front (+Z), +psi toward +X.

import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import {
  HPI, sph, torus, lathe, table, splitParam, limbWebTubes, limbRingTube, tubeFromUVPoints, tube3D, ring3D,
  chainSegment, extrudePoly,
} from './spiderman_andrew.prims.js';

function limbSurf(y0, y1, profKnots, cz = 0) {
  return (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const r = table(profKnots, v)[0];
    return [r * Math.sin(psi), mix(y0, y1, v), cz + r * Math.cos(psi)];
  };
}

const SIGN = (s) => (s > 0 ? 1 : -1);
const PIPE = { radius: 0.0013, lift: 0.0007, radial: 4 };

// Piping tube along a constant-psi line on a limb surface.
function limbPipe(surf, psi, v0, v1, n = 16) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([0.5 + psi / (Math.PI * 2), mix(v0, v1, i / n)]);
  return tubeFromUVPoints(surf, pts, PIPE);
}

function buildArm(rig, tag, s) {
  const d = rig.dims;
  const UA = d.upperArmLen, FA = d.forearmLen;
  const outer = s * HPI;

  // ---------------- UpperArm ----------------
  {
    const B = createBatchSet(rig.materials);
    const surf = limbSurf(0.048, -UA, [[0, 0.062], [0.12, 0.064], [0.32, 0.059], [0.58, 0.051], [0.84, 0.045], [1.0, 0.043]]);
    const { a: redG, b: blueG } = splitParam(24, 16, surf, (cu) => Math.cos(-Math.PI + cu * Math.PI * 2 - outer) > 0.22);
    if (redG) B.add('suitCrimson', redG);
    if (blueG) B.add('suitBlue', blueG);
    // Crimson deltoid cap
    B.add('suitCrimson', sph(0.062, 20, 12), { position: [s * 0.010, 0.006, 0], scale: [1.02, 1.0, 1.02] });
    // Physically extruded gunmetal webbing on the crimson outer sleeve
    const web = limbWebTubes(surf, {
      psiCenter: outer, halfArc: 1.18,
      rings: [0.30, 0.44, 0.58, 0.72, 0.86], ringPts: 12,
      rays: [-0.72, -0.24, 0.24, 0.72], rayV0: 0.22, rayV1: 0.95, rayPts: 8,
    });
    for (const g of web) B.add('gunmetal', g);
    // Raised gunmetal piping on the red / blue boundary (cos = 0.22 -> 1.349 rad)
    for (const sg of [1, -1]) B.add('gunmetal', limbPipe(surf, outer + sg * 1.349, 0.10, 0.96));
    B.flush(rig, rig.bones['UpperArm' + tag], { name: 'UpperArm' + tag, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'limbs' });
  }

  // ---------------- Forearm: long, seamless crimson glove cuff (no gadgets, no bulky cuffs) ----------------
  {
    const B = createBatchSet(rig.materials);
    const surf = limbSurf(0.032, -FA, [[0, 0.047], [0.12, 0.048], [0.36, 0.044], [0.66, 0.038], [0.90, 0.033], [1.0, 0.031]]);
    const { a: redG, b: blueG } = splitParam(24, 16, surf, (cu, cv) => {
      const psi = -Math.PI + cu * Math.PI * 2;
      return Math.cos(psi - outer) > 0.10 || cv > 0.80;   // continuous red glove from v 0.80 down to the wrist
    });
    if (redG) B.add('suitCrimson', redG);
    if (blueG) B.add('suitBlue', blueG);
    // Crimson elbow cap blended into the sleeve
    B.add('suitCrimson', sph(0.044, 16, 10), { position: [0, 0.004, -0.002], scale: [1.0, 0.92, 1.04] });
    // 3D gunmetal webbing rings + rays over the crimson outer sleeve and glove cuff
    const web = limbWebTubes(surf, {
      psiCenter: outer, halfArc: 1.25,
      rings: [0.18, 0.32, 0.46, 0.60, 0.74, 0.90], ringPts: 12,
      rays: [-0.68, -0.22, 0.22, 0.68], rayV0: 0.10, rayV1: 0.95, rayPts: 8,
    });
    for (const g of web) B.add('gunmetal', g);
    // Single gunmetal cuff piping ring where the red glove takes over (streamlined, flush)
    B.add('gunmetal', limbRingTube(surf, 0.80, 24, { radius: 0.0012, lift: 0.0007 }));
    // Piping on the red / blue boundary above the cuff (cos = 0.10 -> 1.4706 rad)
    for (const sg of [1, -1]) B.add('gunmetal', limbPipe(surf, outer + sg * 1.4706, 0.06, 0.78));
    B.flush(rig, rig.bones['Forearm' + tag], { name: 'Forearm' + tag, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'limbs' });
  }

  // ---------------- Hand: long slender crimson glove, open fingers (relaxed web-shoot posture) ----------------
  {
    const B = createBatchSet(rig.materials);
    // Seamless glove base continuing the forearm
    B.add('suitCrimson', lathe([[0.030, 0.022], [0.034, 0.004], [0.033, -0.012], [0.028, -0.026]], 16));
    // Slim elongated palm
    B.add('suitCrimson', sph(0.032, 18, 10), { position: [0, -0.046, 0.002], scale: [0.68, 1.28, 1.22] });
    // Four long fingers, 3 phalanges each, relaxed open with slight spread + gentle inward curl
    const FY = -0.070;
    const fz = [-0.031, -0.0105, 0.0105, 0.031];
    const flen = [[0.034, 0.037, 0.031], [0.037, 0.040, 0.034], [0.034, 0.039, 0.032], [0.027, 0.032, 0.026]];
    for (let f = 0; f < 4; f++) {
      const z = fz[f];
      const a = [0, FY, z];
      const b = [-s * 0.004, FY - flen[f][0], z * 1.22];
      const c = [-s * 0.010, b[1] - flen[f][1], z * 1.40];
      const e = [-s * 0.018, c[1] - flen[f][2], z * 1.52];
      B.add('suitCrimson', chainSegment(a, b, 0.0084, 8, 3));
      B.add('suitCrimson', chainSegment(b, c, 0.0078, 8, 3));
      B.add('suitCrimson', chainSegment(c, e, 0.0068, 8, 3));
    }
    // Long thumb (3 segments)
    const t0 = [-s * 0.004, -0.040, 0.028], t1 = [-s * 0.012, -0.058, 0.050], t2 = [-s * 0.022, -0.078, 0.058], t3 = [-s * 0.030, -0.096, 0.054];
    B.add('suitCrimson', chainSegment(t0, t1, 0.0100, 8, 3));
    B.add('suitCrimson', chainSegment(t1, t2, 0.0090, 8, 3));
    B.add('suitCrimson', chainSegment(t2, t3, 0.0076, 8, 3));
    // 3D gunmetal webbing on the glove: wrist rings + web fan on the back of the hand
    B.add('gunmetal', ring3D([0, 0.010, 0], [0, 1, 0], 0.0340, { radius: 0.0012, segs: 22 }));
    B.add('gunmetal', ring3D([0, -0.008, 0], [0, 1, 0], 0.0334, { radius: 0.0011, segs: 22 }));
    const bx = s * 0.0228;
    B.add('gunmetal', tube3D([[s * 0.032, 0.014, 0], [s * 0.026, -0.026, 0.001], [bx, -0.066, 0.002]], { radius: 0.0011, segs: 12 }));
    for (const z of [-0.032, -0.015, 0.015, 0.032]) {
      B.add('gunmetal', tube3D([[s * 0.032, 0.014, 0], [s * 0.027, -0.024, z * 0.42], [bx, -0.064, z]], { radius: 0.0010, segs: 10 }));
    }
    B.add('gunmetal', tube3D([[bx, -0.064, -0.034], [bx * 1.04, -0.069, 0.0], [bx, -0.064, 0.034]], { radius: 0.0011, segs: 12 }));
    B.flush(rig, rig.bones['Hand' + tag], { name: 'Hand' + tag, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'limbs' });
  }
}

function buildLeg(rig, tag, s) {
  const d = rig.dims;
  const TH = d.thighLen, SH = d.shinLen;
  const outer = s * HPI;

  // ---------------- UpperLeg: long lean cobalt thigh ----------------
  {
    const B = createBatchSet(rig.materials);
    const surf = limbSurf(0.050, -TH, [[0, 0.084], [0.10, 0.086], [0.30, 0.080], [0.55, 0.069], [0.80, 0.059], [1.0, 0.053]]);
    B.add('suitBlue', splitParam(26, 16, surf, () => true).a);
    B.add('suitBlue', sph(0.080, 18, 10), { position: [s * -0.004, 0.020, 0], scale: [0.94, 0.92, 1.0] });
    // Raised gunmetal seam piping down outer + inner thigh
    B.add('gunmetal', limbPipe(surf, outer, 0.06, 0.98, 18));
    B.add('gunmetal', limbPipe(surf, outer + Math.PI, 0.12, 0.98, 18));
    B.flush(rig, rig.bones['UpperLeg' + tag], { name: 'UpperLeg' + tag, zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'limbs' });
  }

  // ---------------- LowerLeg: cobalt knee/shin, crimson mid-calf boot with full 3D webbing ----------------
  {
    const B = createBatchSet(rig.materials);
    const surf = limbSurf(0.040, -SH, [[0, 0.055], [0.12, 0.054], [0.30, 0.057], [0.52, 0.048], [0.78, 0.040], [0.93, 0.034], [1.0, 0.033]]);
    const BOOT_V = 0.36; // sleek mid-calf boot top
    const { a: redG, b: blueG } = splitParam(26, 22, surf, (cu, cv) => cv > BOOT_V);
    if (redG) B.add('suitCrimson', redG);
    if (blueG) B.add('suitBlue', blueG);
    B.add('suitBlue', sph(0.052, 18, 10), { position: [0, 0.004, 0.006], scale: [0.98, 1.0, 1.06] });
    // Gunmetal boot top ring + outer leg piping
    B.add('gunmetal', limbRingTube(surf, BOOT_V, 24, { radius: 0.0013, lift: 0.0007 }));
    for (const sg of [1, -1]) B.add('gunmetal', limbPipe(surf, outer + sg * 1.15, 0.08, BOOT_V - 0.02, 10));
    // Boot webbing: full circumference rings + 6 longitudinal rays (all TubeGeometry)
    for (const v of [0.46, 0.58, 0.70, 0.82, 0.93]) B.add('gunmetal', limbRingTube(surf, v, 24));
    for (let k = 0; k < 6; k++) {
      const psi = k * (Math.PI * 2 / 6) + Math.PI / 6;
      B.add('gunmetal', limbPipe(surf, psi, BOOT_V + 0.02, 0.985, 12));
    }
    B.flush(rig, rig.bones['LowerLeg' + tag], { name: 'LowerLeg' + tag, zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'limbs' });
  }

  // ---------------- Foot: crimson boot + gunmetal instep webbing + dark rubber sole ----------------
  {
    const B = createBatchSet(rig.materials);
    const GROUND = -(d.ankleRest);
    const soleT = 0.011;
    const BOOT = [[0, 0.028, -0.032], [0.10, 0.043, -0.010], [0.25, 0.047, 0.002], [0.45, 0.049, -0.002], [0.65, 0.051, -0.013], [0.82, 0.049, -0.025], [0.93, 0.036, -0.037], [1.0, 0.013, -0.046]];
    const BZ0 = -0.082, BZ1 = 0.224, BYB = GROUND + soleT;
    const bootAt = (t, phi) => {
      const [w, yt] = table(BOOT, t);
      const yc = (yt + BYB) / 2, hh = Math.max(0.004, (yt - BYB) / 2);
      return [w * Math.sin(phi), yc + hh * Math.cos(phi), mix(BZ0, BZ1, t)];
    };
    B.add('suitCrimson', splitParam(24, 18, (u, v) => bootAt(u, (v * 2 - 1) * Math.PI), () => true).a);
    // Ankle collar (crimson)
    B.add('suitCrimson', lathe([[0.041, -0.046], [0.051, -0.016], [0.049, 0.012], [0.041, 0.032]], 20), { position: [0, 0, -0.006], scale: [1, 1, 1.08] });

    // Gunmetal instep webbing: arcs across the boot top + longitudinal rays (TubeGeometry)
    const instep = (u, v) => bootAt(mix(0.26, 0.97, v), (u * 2 - 1) * 1.02);
    const webOpt = { radius: 0.0012, lift: 0.0008, radial: 4 };
    for (const v of [0.16, 0.34, 0.52, 0.70, 0.86]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) pts.push([mix(0.05, 0.95, i / 12), v]);
      B.add('gunmetal', tubeFromUVPoints(instep, pts, webOpt));
    }
    for (const u of [0.16, 0.38, 0.62, 0.84]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) pts.push([u, mix(0.02, 0.96, i / 10)]);
      B.add('gunmetal', tubeFromUVPoints(instep, pts, { ...webOpt, radius: 0.0011 }));
    }

    // Dark rubber sole (bottom exactly on the ground plane)
    const outline = [
      [-0.034, 0.085], [-0.044, 0.060], [-0.047, 0.000], [-0.050, -0.080], [-0.046, -0.150], [-0.032, -0.198],
      [0, -0.228], [0.032, -0.198], [0.046, -0.150], [0.050, -0.080], [0.047, 0.000], [0.044, 0.060], [0.034, 0.085], [0, 0.094],
    ];
    const sole = extrudePoly(outline, soleT, 0.0012);
    sole.rotateX(-HPI);
    B.add('soleBlack', sole, { position: [0, GROUND, 0] });
    // Gunmetal ankle seam ring
    B.add('gunmetal', torus(0.050, 0.0021, 20, 5), { position: [0, -0.004, -0.006], rotation: [HPI, 0, 0], scale: [1, 1, 1.08] });
    B.flush(rig, rig.bones['Foot' + tag], { name: 'Foot' + tag, zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'limbs' });
  }
}

export function buildAndrewLimbs(rig) {
  buildArm(rig, '_L', 1);
  buildArm(rig, '_R', -1);
  buildLeg(rig, '_L', 1);
  buildLeg(rig, '_R', -1);
}

void SIGN; void THREE;
