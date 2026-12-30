// 3d-shooter/src/character/doom.limbs.js
// Doctor Doom articulated plate limbs (one merged mesh per material per bone):
//  - Arms: multi-lame rounded pauldrons, rerebrace, vambrace, articulated gauntlets with raised
//    knuckle ridges, leather strap seams and glowing emerald palm vents.
//  - Legs: overlapping cuisses, sculpted knee cops, greaves with front crest, armored sabatons.
// Character faces +Z; character LEFT = +X, RIGHT = -X. Limb bones extend along local -Y.

import * as THREE from 'three';
import { ZONE } from '../core/textures.js';
import { createBatchSet, xform, aimQuat } from '../core/geoBatch.js';
import { HPI, box, cyl, sph, cap, torus, lathe, extrudePoly, mix } from './doom.prims.js';

function buildArm(rig, tag, s) {
  // ---------------- UpperArm: gambeson, rerebrace, rounded multi-lame pauldron ----------------
  {
    const B = createBatchSet(rig.materials);
    B.add('leather', cap(0.056, 0.30, 14, 5), { position: [0, -0.155, 0], scale: [1, 1, 1.05] });

    // pauldron main dome (outer edge reaches ~x 0.28 on the 0.56 m span)
    B.add('plateSteel', sph(0.068, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), {
      position: [s * 0.006, 0.030, 0], rotation: [0, 0, -s * 0.16], scale: [1.0, 1.10, 1.36],
    });
    // pauldron rim + second overlapping lame
    B.add('plateSteel', torus(0.064, 0.006, 22, 6), {
      position: [s * 0.006, 0.006, 0], rotation: [HPI, 0, -s * 0.16], scale: [1.0, 1.32, 1.0],
    });
    const phi1 = s > 0 ? HPI - 1.30 : -HPI - 1.30;
    B.add('plateSteel', lathe([[0.066, -0.080], [0.072, -0.070], [0.075, -0.054], [0.071, -0.040]], 14, phi1, 2.60), {
      position: [s * 0.004, 0, 0], scale: [1, 1, 1.28],
    });
    // rerebrace shell wrapping the bicep (full ring so the upper arm reads armored from every angle)
    B.add('plateSteel', lathe([[0.057, -0.290], [0.061, -0.230], [0.065, -0.140], [0.067, -0.060], [0.062, -0.044]], 16), {
      scale: [1, 1, 1.06],
    });
    B.add('leather', torus(0.064, 0.0055, 18, 6), { position: [0, -0.215, 0], rotation: [HPI, 0, 0], scale: [1, 1, 1.06] });
    B.flush(rig, rig.bones['UpperArm' + tag], { name: 'UpperArm' + tag, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'limbs' });
  }

  // ---------------- Forearm: elbow cop, fluted vambrace, flared cuff, leather straps ----------------
  {
    const B = createBatchSet(rig.materials);
    B.add('plateSteel', sph(0.058, 16, 10), { position: [0, 0.004, -0.006], scale: [1.02, 0.95, 1.10] });
    B.add('plateSteel', lathe([[0.045, -0.295], [0.048, -0.275], [0.050, -0.215], [0.055, -0.135], [0.061, -0.055], [0.064, -0.015], [0.058, 0.005]], 16), {
      scale: [1, 1, 1.08],
    });
    B.add('plateSteel', lathe([[0.050, -0.300], [0.058, -0.288], [0.060, -0.268], [0.052, -0.258]], 16), { scale: [1, 1, 1.08] });
    // raised longitudinal flutes on the outer/front face
    B.add('plateSteel', cap(0.006, 0.22, 6, 8), { position: [s * 0.047, -0.150, 0.031], rotation: [0, 0, -s * 0.06] });
    B.add('plateSteel', cap(0.0055, 0.20, 6, 8), { position: [s * 0.056, -0.150, 0.004] });
    // leather strap seams
    B.add('leather', torus(0.057, 0.0055, 18, 6), { position: [0, -0.085, 0], rotation: [HPI, 0, 0], scale: [1, 1, 1.08] });
    B.add('leather', torus(0.052, 0.005, 18, 6), { position: [0, -0.235, 0], rotation: [HPI, 0, 0], scale: [1, 1, 1.08] });
    B.flush(rig, rig.bones['Forearm' + tag], { name: 'Forearm' + tag, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'limbs' });
  }

  // ---------------- Hand: articulated gauntlet, knuckle ridges, straps, emerald palm vent ----------------
  {
    const B = createBatchSet(rig.materials);
    // gauntlet cuff + palm core + dorsal plate
    B.add('plateSteel', lathe([[0.050, 0.030], [0.061, 0.008], [0.056, -0.022], [0.047, -0.030]], 16), { scale: [1, 1, 1.05] });
    B.add('plateSteel', sph(0.035, 16, 10), { position: [0, -0.046, 0.003], scale: [0.68, 1.28, 1.30] });
    B.add('plateSteel', sph(0.040, 14, 8), { position: [s * 0.024, -0.062, 0.004], scale: [0.30, 1.12, 1.15] });
    // 4 raised knuckle ridges
    for (let f = 0; f < 4; f++) {
      const z = -0.027 + f * 0.019;
      B.add('plateSteel', box(0.014, 0.024, 0.012), { position: [s * 0.031, -0.089, z], rotation: [0, 0, s * 0.10] });
    }
    // articulated fingers (proximal + distal phalanges, curled toward the palm)
    for (let f = 0; f < 4; f++) {
      const z = -0.027 + f * 0.019;
      const len = f === 3 ? 0.034 : 0.040;
      B.add('plateSteel', cap(0.0088, len, 8, 4), { position: [-s * 0.003, -0.101, z], rotation: [0, 0, -s * 0.20], scale: [0.92, 1, 1] });
      B.add('plateSteel', cap(0.0078, len * 0.86, 8, 4), { position: [-s * 0.016, -0.133, z], rotation: [0, 0, -s * 0.62], scale: [0.9, 1, 1] });
    }
    // thumb (2 segments)
    B.add('plateSteel', cap(0.0092, 0.042, 8, 4), { position: [-s * 0.006, -0.064, 0.048], rotation: [0.75, 0, -s * 0.45] });
    B.add('plateSteel', cap(0.0080, 0.034, 8, 4), { position: [-s * 0.018, -0.088, 0.062], rotation: [0.95, 0, -s * 0.85] });
    // emerald palm vent grille bars + bezel (armor)
    const palmN = [-s, 0, 0];
    for (const dy of [-0.008, 0, 0.008]) {
      B.add('plateSteel', box(0.004, 0.0035, 0.030), { position: [-s * 0.0355, -0.048 + dy, 0.004] });
    }
    B.add('plateSteel', torus(0.019, 0.0028, 18, 6), xform({ position: [-s * 0.031, -0.048, 0.004], quaternion: aimQuat(palmN) }));
    // leather palm pad, wrist band, dorsal strap
    B.add('leather', sph(0.030, 14, 8), { position: [-s * 0.023, -0.048, 0.003], scale: [0.40, 1.15, 1.20] });
    B.add('leather', torus(0.055, 0.0065, 16, 6), { position: [0, 0.010, 0], rotation: [HPI, 0, 0], scale: [1, 1, 1.05] });
    B.add('leather', box(0.012, 0.016, 0.088), { position: [s * 0.026, -0.050, 0.003] });
    // glowing emerald palm vent disc (MAER.B emissive, gain 3.5)
    B.add('emerald', lathe([[0.0, 0.0], [0.016, 0.0], [0.018, 0.003], [0.015, 0.005], [0.011, 0.004], [0.0, 0.0048]], 18), {
      position: [-s * 0.030, -0.048, 0.004], quaternion: aimQuat(palmN),
    });
    B.flush(rig, rig.bones['Hand' + tag], { name: 'Hand' + tag, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'limbs' });
  }
}

function buildLeg(rig, tag, s) {
  // ---------------- UpperLeg: padded under-layer, overlapping thigh cuisses, strap ----------------
  {
    const B = createBatchSet(rig.materials);
    B.add('leather', cap(0.082, 0.44, 14, 5), { position: [0, -0.235, 0], scale: [1, 1, 1.05] });
    const phi = s > 0 ? -0.85 : -1.95;
    B.add('plateSteel', lathe([[0.089, -0.305], [0.094, -0.215], [0.099, -0.115], [0.098, -0.020]], 16, phi, 2.80), { scale: [1, 1, 1.03] });
    B.add('plateSteel', lathe([[0.090, -0.445], [0.094, -0.385], [0.099, -0.315], [0.102, -0.270]], 16, phi, 2.80), { scale: [1, 1, 1.03] });
    B.add('plateSteel', sph(0.088, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), { position: [s * 0.002, -0.042, 0], scale: [0.94, 0.88, 0.98] });
    B.add('leather', torus(0.093, 0.0065, 20, 6), { position: [0, -0.330, 0], rotation: [HPI, 0, 0], scale: [1, 1, 1.03] });
    B.flush(rig, rig.bones['UpperLeg' + tag], { name: 'UpperLeg' + tag, zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'limbs' });
  }

  // ---------------- LowerLeg: sculpted knee cop, winged poleyn, crested greave, straps ----------------
  {
    const B = createBatchSet(rig.materials);
    B.add('leather', cap(0.060, 0.40, 12, 5), { position: [0, -0.210, 0] });
    B.add('plateSteel', sph(0.070, 18, 10), { position: [0, 0.004, 0.020], scale: [0.98, 1.06, 1.14] });
    // pointed poleyn fan facing forward
    B.add('plateSteel', lathe([[0.030, 0.032], [0.050, 0.014], [0.046, -0.010], [0.030, -0.030]], 16), {
      position: [0, 0.006, 0.070], quaternion: aimQuat([0, 0.12, 1]),
    });
    for (const sx of [1, -1]) {
      B.add('plateSteel', sph(0.030, 12, 8), { position: [sx * 0.066, 0.0, 0.006], scale: [0.35, 1.05, 1.0] });
      B.add('plateSteel', cyl(0.006, 0.006, 0.012, 10), { position: [sx * 0.074, 0.0, 0.006], rotation: [0, 0, HPI] });
    }
    B.add('plateSteel', lathe([[0.050, -0.418], [0.052, -0.392], [0.058, -0.305], [0.066, -0.185], [0.071, -0.085], [0.072, -0.025], [0.066, 0.004]], 18), { scale: [1, 1, 1.12] });
    B.add('plateSteel', cap(0.012, 0.34, 8, 5), { position: [0, -0.210, 0.071], scale: [1, 1, 0.80] });
    B.add('plateSteel', lathe([[0.056, -0.416], [0.062, -0.404], [0.060, -0.386], [0.052, -0.380]], 16), { scale: [1, 1, 1.10] });
    B.add('leather', torus(0.067, 0.0055, 18, 6), { position: [0, -0.140, 0], rotation: [HPI, 0, 0], scale: [1, 1, 1.12] });
    B.add('leather', torus(0.061, 0.0055, 18, 6), { position: [0, -0.320, 0], rotation: [HPI, 0, 0], scale: [1, 1, 1.12] });
    B.flush(rig, rig.bones['LowerLeg' + tag], { name: 'LowerLeg' + tag, zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'limbs' });
  }

  // ---------------- Foot: armored sabaton (overlapping instep lames + pointed toe cap) ----------------
  {
    const B = createBatchSet(rig.materials);
    // Lamellar instep shells: lathe around Y, rotated onto +Z so the arc wraps over the top of the foot.
    // Local frame: ankle at y=0, ground at y=-0.099, foot spans z -0.08 (heel) .. +0.20 (toe).
    const lame = (pts, yc, sy) => {
      const g = lathe(pts, 16, Math.PI * 0.30, Math.PI * 1.40);
      g.rotateX(HPI);
      B.add('plateSteel', g, { position: [0, yc, 0], scale: [1.04, sy, 1.0] });
    };
    lame([[0.050, -0.036], [0.056, 0.004], [0.055, 0.046]], -0.040, 1.00);
    lame([[0.052, 0.036], [0.053, 0.070], [0.048, 0.100]], -0.043, 0.94);
    lame([[0.046, 0.090], [0.042, 0.118], [0.032, 0.142]], -0.046, 0.86);
    // steel toe cap + pointed sabaton tip, heel cup, ankle collar
    B.add('plateSteel', sph(0.042, 16, 10), { position: [0, -0.054, 0.148], scale: [0.96, 0.74, 1.22] });
    B.add('plateSteel', sph(0.026, 12, 8), { position: [0, -0.062, 0.190], scale: [0.90, 0.68, 1.10] });
    B.add('plateSteel', sph(0.048, 16, 10), { position: [0, -0.046, -0.026], scale: [0.94, 0.98, 1.02] });
    B.add('plateSteel', lathe([[0.046, -0.022], [0.055, -0.002], [0.051, 0.022], [0.040, 0.040]], 18), {
      position: [0, 0, -0.008], scale: [1, 1, 1.08],
    });
    // leather sole (thin, foot outline extruded) with bottom exactly at local y = -0.099
    const outline = [[-0.040, 0.080], [-0.048, 0.050], [-0.052, -0.010], [-0.054, -0.090], [-0.048, -0.150], [-0.030, -0.186], [0.0, -0.196], [0.030, -0.186], [0.048, -0.150], [0.054, -0.090], [0.052, -0.010], [0.048, 0.050], [0.040, 0.080], [0.0, 0.090]];
    const sole = extrudePoly(outline, 0.010, 0.002);
    sole.rotateX(-HPI);
    B.add('leather', sole, { position: [0, -0.099, 0] });
    // leather ankle strap + instep strap over the lames
    B.add('leather', torus(0.050, 0.0055, 16, 6), { position: [0, -0.020, -0.006], rotation: [HPI, 0, 0], scale: [1, 1, 1.06] });
    B.add('leather', box(0.096, 0.012, 0.028), { position: [0, -0.030, 0.066] });
    B.add('brass', box(0.018, 0.014, 0.006), { position: [0.050 * 0, -0.024, 0.080] });
    B.flush(rig, rig.bones['Foot' + tag], { name: 'Foot' + tag, zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'limbs' });
  }
}

export function buildDoomLimbs(rig) {
  buildArm(rig, '_L', 1);
  buildArm(rig, '_R', -1);
  buildLeg(rig, '_L', 1);
  buildLeg(rig, '_R', -1);
}
