// 3d-shooter/src/character/spiderman_tom.limbs.js
// Spider-Man (Tom Holland) articulated suit limbs (one merged mesh per material per bone):
//  - Arms: crimson deltoid caps + outer sleeves, navy inner arms, flush web rings/rays, raised 2 mm
//    black seam piping, exposed dark-gunmetal web-shooter wrist cuffs with dorsal nozzles and
//    hexagonal red gloves.
//  - Legs: navy springy athletic thighs, crimson mid-calf boots with flush web rings, black soles.
// Character faces +Z; character LEFT = +X, RIGHT = -X. Limb bones extend along local -Y.
// psi convention on limb surfaces: 0 = front (+Z), +psi toward +X.

import * as THREE from 'three';
import { ZONE, mix, sstep } from '../core/textures.js';
import { createBatchSet, xform } from '../core/geoBatch.js';
import {
  HPI, box, cyl, sph, cap, torus, lathe, extrudePoly, table, splitParam, stripsOnSurface, seamTube,
} from './spiderman_tom.prims.js';

const SPHERE_UV = (g) => g;

function limbSurf(y0, y1, profKnots, cz = 0) {
  const fn = (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const r = table(profKnots, v)[0];
    return [r * Math.sin(psi), mix(y0, y1, v), cz + r * Math.cos(psi)];
  };
  fn.psiU = (psi) => 0.5 + psi / (Math.PI * 2);
  return fn;
}

// Flush ring + ray web curves on a limb surface.
function limbWeb(psiCenter, halfArc, rings, rays) {
  const curves = [];
  const uAt = (psi) => 0.5 + psi / (Math.PI * 2);
  for (const v of rings) {
    curves.push({ n: 16, at(t) { return [uAt(psiCenter + mix(-halfArc, halfArc, t)), v]; } });
  }
  for (const off of rays) {
    curves.push({
      n: 12,
      at(t) {
        const v = mix(rays.v0 ?? 0.14, rays.v1 ?? 0.94, t);
        return [uAt(psiCenter + off * (0.75 + 0.25 * Math.sin(t * Math.PI))), v];
      },
    });
  }
  return curves;
}

function buildArm(rig, tag, s) {
  const d = rig.dims;
  const UA = d.upperArmLen, FA = d.forearmLen;
  const outer = s * HPI;

  // ---------------- UpperArm ----------------
  {
    const B = createBatchSet(rig.materials);
    const surf = limbSurf(0.045, -UA, [[0, 0.058], [0.10, 0.060], [0.28, 0.057], [0.55, 0.049], [0.82, 0.043], [1.0, 0.041]]);
    const isRed = (cu, cv) => {
      const psi = -Math.PI + cu * Math.PI * 2;
      return Math.cos(psi - outer) > 0.30;
    };
    const { a: redG, b: blueG } = splitParam(24, 16, surf, isRed);
    if (redG) B.add('suitRed', redG);
    if (blueG) B.add('suitBlue', blueG);

    // crisp deltoid cap
    B.add('suitRed', sph(0.058, 20, 12), { position: [s * 0.004, 0.006, 0], scale: [1.02, 0.98, 1.02] });

    // flush web rings + rays on the crimson outer sleeve
    for (const g of stripsOnSurface(surf, limbWeb(outer, 1.05, [0.34, 0.48, 0.62, 0.76, 0.90], Object.assign([-0.75, -0.28, 0.28, 0.75], { v0: 0.26, v1: 0.95 })), { width: 0.0017, lift: 0.00025 })) B.add('suitBlack', g);

    // raised 2 mm seam piping along the red/blue boundary
    for (const sg of [1, -1]) {
      B.add('suitBlack', seamTube(surf, (t) => [0.5 + (outer + sg * 1.22) / (Math.PI * 2), mix(0.14, 1.0, t)], 0.0010, 16));
    }
    B.flush(rig, rig.bones['UpperArm' + tag], { name: 'UpperArm' + tag, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'limbs' });
  }

  // ---------------- Forearm + exposed web-shooter ----------------
  {
    const B = createBatchSet(rig.materials);
    const surf = limbSurf(0.030, -FA, [[0, 0.044], [0.12, 0.045], [0.36, 0.042], [0.68, 0.037], [0.90, 0.033], [1.0, 0.031]]);
    const isRed = (cu) => {
      const psi = -Math.PI + cu * Math.PI * 2;
      return Math.cos(psi - outer) > 0.18;
    };
    const { a: redG, b: blueG } = splitParam(24, 14, surf, isRed);
    if (redG) B.add('suitRed', redG);
    if (blueG) B.add('suitBlue', blueG);

    // elbow cop pad (navy, blended into the sleeve)
    B.add('suitBlue', sph(0.0425, 16, 10), { position: [0, 0.004, -0.002], scale: [1.0, 0.90, 1.04] });

    // flush web rings + rays on the crimson outer forearm
    for (const g of stripsOnSurface(surf, limbWeb(outer, 1.0, [0.22, 0.36, 0.50, 0.64], Object.assign([-0.70, -0.25, 0.25, 0.70], { v0: 0.16, v1: 0.80 })), { width: 0.0016, lift: 0.00025 })) B.add('suitBlack', g);
    for (const sg of [1, -1]) {
      B.add('suitBlack', seamTube(surf, (t) => [0.5 + (outer + sg * 1.22) / (Math.PI * 2), mix(0.10, 0.80, t)], 0.0009, 14));
    }

    // Exposed dark-gunmetal mechanical web-shooter cuff (thickness 0.012 m) around the wrist
    B.add('gunmetal', lathe([
      [0.033, -0.030], [0.040, -0.026], [0.044, -0.014], [0.045, 0.000], [0.044, 0.014], [0.040, 0.026], [0.033, 0.030],
    ], 22), { position: [0, -FA + 0.022, 0] });
    // machined segment grooves
    for (const dy of [-0.012, 0.002, 0.014]) {
      B.add('bezelBlack', torus(0.0448, 0.0016, 22, 5), { position: [0, -FA + 0.022 + dy, 0], rotation: [HPI, 0, 0] });
    }
    // dorsal nozzle assembly on the outer wrist
    const nx = s * 0.045;
    B.add('gunmetal', box(0.020, 0.042, 0.024), { position: [nx, -FA + 0.020, 0.000] });
    B.add('gunmetal', cyl(0.0075, 0.0090, 0.022, 10), { position: [nx + s * 0.007, -FA + 0.034, 0.002], rotation: [0, 0, s * 0.55] });
    B.add('bezelBlack', cyl(0.0052, 0.0052, 0.006, 10), { position: [nx + s * 0.0135, -FA + 0.0435, 0.002], rotation: [0, 0, s * 0.55] });
    // magazine cartridge + feeder line on the front of the cuff
    B.add('gunmetal', box(0.016, 0.024, 0.012), { position: [s * 0.020, -FA + 0.018, 0.036] });
    B.add('bezelBlack', box(0.008, 0.036, 0.006), { position: [s * 0.036, -FA + 0.024, 0.024], rotation: [0.25, 0, 0] });
    // inner-wrist vent plate (socket anchor)
    B.add('gunmetal', box(0.010, 0.032, 0.022), { position: [-s * 0.036, -FA + 0.024, 0.012] });
    B.add('bezelBlack', box(0.004, 0.020, 0.012), { position: [-s * 0.042, -FA + 0.024, 0.012] });

    B.flush(rig, rig.bones['Forearm' + tag], { name: 'Forearm' + tag, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'limbs' });
  }

  // ---------------- Hand: hexagonal red glove ----------------
  {
    const B = createBatchSet(rig.materials);
    // glove cuff + hexagonal palm block
    B.add('suitRed', lathe([[0.030, 0.022], [0.035, 0.006], [0.034, -0.012], [0.026, -0.022]], 6), { position: [0, 0, 0], scale: [1, 1, 1.04] });
    B.add('suitRed', sph(0.032, 18, 10), { position: [0, -0.040, 0.002], scale: [0.70, 1.18, 1.26] });
    // hexagonal back-of-hand plate (6-sided prism)
    B.add('suitRed', lathe([[0.022, 0.010], [0.026, 0.004], [0.026, -0.004], [0.022, -0.010]], 6), { position: [s * 0.022, -0.042, 0.002], rotation: [0, 0, -s * HPI], scale: [0.85, 1, 1.30] });
    // 4 fingers, softly curled toward the palm
    for (let f = 0; f < 4; f++) {
      const z = -0.024 + f * 0.0155;
      const len = f === 3 ? 0.050 : 0.058;
      B.add('suitRed', cap(0.0078, len, 8, 4), { position: [-s * 0.008, -0.074 - (f === 3 ? 0.002 : 0), z], rotation: [0, 0, -s * 0.34] });
      B.add('suitRed', cap(0.0070, len * 0.82, 8, 4), { position: [-s * 0.024, -0.098, z], rotation: [0, 0, -s * 0.78] });
    }
    // thumb (2 segments)
    B.add('suitRed', cap(0.0082, 0.040, 8, 4), { position: [-s * 0.006, -0.050, 0.042], rotation: [0.72, 0, -s * 0.42] });
    B.add('suitRed', cap(0.0072, 0.032, 8, 4), { position: [-s * 0.020, -0.070, 0.056], rotation: [0.95, 0, -s * 0.80] });
    // black knuckle / glove seams
    B.add('suitBlack', torus(0.0335, 0.0018, 16, 5), { position: [0, 0.006, 0], rotation: [HPI, 0, 0], scale: [1, 1, 1.04] });
    B.add('suitBlack', box(0.004, 0.006, 0.070), { position: [s * 0.036, -0.058, 0.002] });
    B.add('suitBlack', box(0.004, 0.040, 0.006), { position: [s * 0.035, -0.044, -0.022], rotation: [0.3, 0, 0] });
    B.add('suitBlack', box(0.004, 0.040, 0.006), { position: [s * 0.035, -0.044, 0.024], rotation: [-0.3, 0, 0] });
    B.flush(rig, rig.bones['Hand' + tag], { name: 'Hand' + tag, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'limbs' });
  }
}

function buildLeg(rig, tag, s) {
  const d = rig.dims;
  const TH = d.thighLen, SH = d.shinLen;
  const outer = s * HPI;

  // ---------------- UpperLeg: navy springy athletic thigh ----------------
  {
    const B = createBatchSet(rig.materials);
    const surf = limbSurf(0.055, -TH, [[0, 0.082], [0.10, 0.084], [0.30, 0.080], [0.55, 0.071], [0.80, 0.062], [1.0, 0.056]]);
    B.add('suitBlue', splitParam(26, 16, surf, () => true).a);
    // raised 2 mm structural seam piping down the outer + inner thigh
    B.add('suitBlack', seamTube(surf, (t) => [0.5 + outer / (Math.PI * 2), mix(0.06, 0.98, t)], 0.0011, 20));
    B.add('suitBlack', seamTube(surf, (t) => [0.5 + (outer + Math.PI) / (Math.PI * 2), mix(0.10, 0.98, t)], 0.0010, 20));
    // hip joint cap tucked under the pelvis shell
    B.add('suitBlue', sph(0.080, 18, 10), { position: [s * -0.004, 0.022, 0], scale: [0.94, 0.92, 1.00] });
    B.flush(rig, rig.bones['UpperLeg' + tag], { name: 'UpperLeg' + tag, zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'limbs' });
  }

  // ---------------- LowerLeg: navy knee, crimson mid-calf boot ----------------
  {
    const B = createBatchSet(rig.materials);
    const surf = limbSurf(0.040, -SH, [[0, 0.056], [0.12, 0.055], [0.30, 0.058], [0.52, 0.050], [0.78, 0.041], [0.93, 0.036], [1.0, 0.035]]);
    const BOOT_V = 0.335; // mid-calf boot top
    const { a: redG, b: blueG } = splitParam(24, 20, surf, (cu, cv) => cv > BOOT_V);
    if (redG) B.add('suitRed', redG);
    if (blueG) B.add('suitBlue', blueG);
    // knee cop pad (navy, blended into the leg)
    B.add('suitBlue', sph(0.052, 18, 10), { position: [0, 0.004, 0.007], scale: [0.98, 1.00, 1.06] });
    // raised 2 mm seam piping at the boot top + outer/inner leg lines
    B.add('suitBlack', seamTube(surf, (t) => [t, BOOT_V], 0.0012, 34));
    B.add('suitBlack', seamTube(surf, (t) => [0.5 + outer / (Math.PI * 2), mix(0.10, BOOT_V, t)], 0.0010, 12));
    // flush web rings + rays down the crimson boot
    const webC = limbWeb(0, 0, [0.46, 0.59, 0.72, 0.85], Object.assign([-2.4, -1.2, 0, 1.2, 2.4], { v0: 0.38, v1: 0.96 }));
    for (const g of stripsOnSurface(surf, webC, { width: 0.0017, lift: 0.00025 })) B.add('suitBlack', g);
    B.flush(rig, rig.bones['LowerLeg' + tag], { name: 'LowerLeg' + tag, zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'limbs' });
  }

  // ---------------- Foot: crimson boot + black sole + flush instep webbing ----------------
  {
    const B = createBatchSet(rig.materials);
    const GROUND = -(d.ankleRest); // local y of the ground plane (-0.0623)
    const soleT = 0.010;
    // Smooth swept boot body: cross-section rings along Z from heel (-0.075) to toe (+0.212).
    // knots: [t, halfWidth, topY] — bottom Y sits on the sole top.
    const BOOT = [[0, 0.028, -0.028], [0.10, 0.042, -0.006], [0.25, 0.046, 0.006], [0.45, 0.048, 0.002], [0.65, 0.050, -0.010], [0.82, 0.048, -0.022], [0.93, 0.036, -0.034], [1.0, 0.014, -0.044]];
    const BZ0 = -0.075, BZ1 = 0.212, BYB = -0.0518;
    const bootAt = (t, phi) => {
      const [w, yt] = table(BOOT, t);
      const yc = (yt + BYB) / 2, hh = Math.max(0.004, (yt - BYB) / 2);
      return [w * Math.sin(phi), yc + hh * Math.cos(phi), mix(BZ0, BZ1, t)];
    };
    B.add('suitRed', splitParam(22, 16, (u, v) => bootAt(u, (v * 2 - 1) * Math.PI), () => true).a);
    // ankle collar
    B.add('suitRed', lathe([[0.042, -0.046], [0.050, -0.016], [0.048, 0.012], [0.040, 0.030]], 20), { position: [0, 0, -0.006], scale: [1, 1, 1.08] });

    // flush web strips over the instep (1.6 mm lines, 0.25 mm lift)
    const instep = (u, v) => bootAt(mix(0.30, 0.95, v), (1 - u * 2) * 1.02);
    const footCurves = [];
    for (const v of [0.16, 0.34, 0.52, 0.70, 0.86]) footCurves.push({ n: 12, at(t) { return [mix(0.08, 0.92, t), v]; } });
    for (const u of [0.16, 0.38, 0.62, 0.84]) footCurves.push({ n: 12, at(t) { return [u, mix(0.02, 0.96, t)]; } });
    for (const g of stripsOnSurface(instep, footCurves, { width: 0.0016, lift: 0.00025 })) B.add('suitBlack', g);

    // black rubber sole (bottom exactly on the ground plane)
    const outline = [
      [-0.036, 0.062], [-0.044, 0.040], [-0.047, -0.010], [-0.050, -0.080], [-0.046, -0.140], [-0.032, -0.180],
      [0, -0.196], [0.032, -0.180], [0.046, -0.140], [0.050, -0.080], [0.047, -0.010], [0.044, 0.040], [0.036, 0.062], [0, 0.070],
    ];
    const sole = extrudePoly(outline, soleT, 0.0015);
    sole.rotateX(-HPI);
    B.add('suitBlack', sole, { position: [0, GROUND, 0] });
    // ankle seam + toe seam rings (black)
    B.add('suitBlack', torus(0.0475, 0.0022, 20, 5), { position: [0, -0.006, -0.006], rotation: [HPI, 0, 0], scale: [1, 1, 1.08] });
    B.flush(rig, rig.bones['Foot' + tag], { name: 'Foot' + tag, zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'limbs' });
  }
}

export function buildSpiderLimbs(rig) {
  buildArm(rig, '_L', 1);
  buildArm(rig, '_R', -1);
  buildLeg(rig, '_L', 1);
  buildLeg(rig, '_R', -1);
}
void xform; void SPHERE_UV;
