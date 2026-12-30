// 3d-shooter/src/character/hulk.torso.js
// Hulk — hyper-muscular torso stack (sculpted as ONE continuous parametric skin per region, no stacked boxes):
//  - Torso_Group (Spine1 local, world Y = 1.85 m upright): colossal barrel chest 1.15 m wide, deep sculpted
//    pectorals with sternum groove + under-pec shelf, lats, shoulder blades, colossal sloping trapezius that
//    rises into a neckless yoke (the head sits directly in the trap cone), neck-side raised veins.
//  - Spine (world Y = 1.5375 m): abdomen with 6-pack abs, linea alba, tendinous grooves, obliques, lower belly.
//  - Hips: hidden skin under the tattered purple shorts (no separate mesh needed; the shorts wrap the pelvis).

import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import {
  table, gaussPsi, gauss1, paramGrid, veinOnSurface, lathe, HPI,
} from './hulk.prims.js';

// ---------------------------------------------------------------------------
// Chest + lats + traps surface (Torso_Group local). v 0 = world 1.73 m (lower ribs) -> v 1 = world 2.29 m (trap apex).
// ---------------------------------------------------------------------------
const TY0 = -0.120, TY1 = 0.385, TCZ = -0.020;
const TK = [
  [0.00, 0.395, 0.285],
  [0.12, 0.435, 0.312],
  [0.30, 0.500, 0.348],
  [0.46, 0.558, 0.366],
  [0.60, 0.572, 0.340],
  [0.72, 0.540, 0.296],
  [0.84, 0.400, 0.222],
  [0.93, 0.245, 0.162],
  [1.00, 0.130, 0.118],
];

// Radial muscle-bundle relief (metres) added to the chest ellipse at (psi, v).
export function chestRelief(psi, v) {
  const pecSide = gaussPsi(psi, 0.44, 0.36) + gaussPsi(psi, -0.44, 0.36);
  const pec = 0.085 * pecSide * gauss1(v, 0.575, 0.118) * sstep(0.40, 0.495, v);
  const sternum = -0.030 * gaussPsi(psi, 0, 0.115) * gauss1(v, 0.60, 0.16);
  const underPec = -0.026 * gaussPsi(psi, 0, 0.66) * gauss1(v, 0.432, 0.034);
  const clavicle = 0.018 * (gaussPsi(psi, 0.55, 0.40) + gaussPsi(psi, -0.55, 0.40)) * gauss1(v, 0.755, 0.055);
  const lats = 0.050 * (gaussPsi(psi, 1.90, 0.36) + gaussPsi(psi, -1.90, 0.36)) * gauss1(v, 0.42, 0.135);
  const traps = 0.058 * (gaussPsi(psi, Math.PI - 0.42, 0.34) + gaussPsi(psi, Math.PI + 0.42, 0.34)) * gauss1(v, 0.80, 0.115);
  const spineGroove = -0.042 * gaussPsi(psi, Math.PI, 0.16) * sstep(0.04, 0.24, v) * (1 - sstep(0.70, 0.87, v));
  const blades = 0.022 * (gaussPsi(psi, Math.PI - 0.95, 0.30) + gaussPsi(psi, Math.PI + 0.95, 0.30)) * gauss1(v, 0.58, 0.10);
  const throatOpen = -0.012 * gaussPsi(psi, 0, 0.42) * gauss1(v, 0.87, 0.08);
  // Serratus anterior: three small rib-side ridges on each flank.
  let serr = 0;
  const sSum = gauss1(v, 0.30, 0.026) + gauss1(v, 0.375, 0.026) + gauss1(v, 0.45, 0.026);
  serr = 0.013 * (gaussPsi(psi, 1.16, 0.17) + gaussPsi(psi, -1.16, 0.17)) * sSum;
  return pec + sternum + underPec + clavicle + lats + traps + spineGroove + blades + throatOpen + serr;
}

export function chestAt(psi, v) {
  const vv = clamp01(v);
  const [rx, rz] = table(TK, vv);
  const d = chestRelief(psi, vv);
  return [
    (rx + d) * Math.sin(psi),
    mix(TY0, TY1, vv),
    TCZ + (rz + d * 0.95) * Math.cos(psi),
  ];
}
// u 0.5 = front (+Z), u 0/1 = back seam.
export const chestSkin = (u, v) => chestAt(-Math.PI + u * Math.PI * 2, v);

// ---------------------------------------------------------------------------
// Abdomen / abs surface on the Spine bone (local). v 0 = world 1.2575 m -> v 1 = world 1.7775 m.
// ---------------------------------------------------------------------------
const AY0 = -0.280, AY1 = 0.240, ACZ = -0.015;
const AK = [
  [0.00, 0.350, 0.255],
  [0.20, 0.388, 0.280],
  [0.50, 0.408, 0.296],
  [0.80, 0.425, 0.308],
  [1.00, 0.430, 0.310],
];

export function absRelief(psi, v) {
  let d = 0;
  // Three rows of paired abdominal muscles with a central linea alba and horizontal tendinous grooves.
  const cols = gaussPsi(psi, 0.215, 0.150) + gaussPsi(psi, -0.215, 0.150);
  for (const row of [0.50, 0.66, 0.82]) d += 0.034 * cols * gauss1(v, row, 0.060);
  d -= 0.020 * gaussPsi(psi, 0, 0.055) * sstep(0.34, 0.46, v);
  d -= 0.016 * gaussPsi(psi, 0, 0.42) * (gauss1(v, 0.58, 0.021) + gauss1(v, 0.74, 0.021) + gauss1(v, 0.90, 0.019));
  // Obliques.
  d += 0.034 * (gaussPsi(psi, 1.05, 0.24) + gaussPsi(psi, -1.05, 0.24)) * gauss1(v, 0.58, 0.16);
  // Lower belly mass flowing into the shorts waistband.
  d += 0.042 * gaussPsi(psi, 0, 0.52) * gauss1(v, 0.28, 0.10);
  return d;
}

export function absAt(psi, v) {
  const vv = clamp01(v);
  const [rx, rz] = table(AK, vv);
  const d = absRelief(psi, vv);
  return [(rx + d) * Math.sin(psi), mix(AY0, AY1, vv), ACZ + (rz + d * 0.95) * Math.cos(psi)];
}
export const absSkin = (u, v) => absAt(-Math.PI + u * Math.PI * 2, v);

// Raised vein branch on the chest surface: psi/v control points -> TubeGeometry.
const uvOf = (psi, v) => [0.5 + psi / (Math.PI * 2), v];

export function buildHulkTorso(rig) {
  const M = rig.materials;

  // ---------------- Torso_Group: chest / lats / traps ----------------
  {
    const S = createBatchSet({ skin: M.skin, skinSheen: M.skinSheen });
    S.add('skin', paramGrid(60, 44, chestSkin, { uvScale: 1 }));
    // Neck stub dome hidden inside the head / jaw (zero visible neck).
    S.add('skinSheen', lathe([[0.134, 0.0], [0.126, 0.022], [0.098, 0.042], [0.036, 0.056]], 22), { position: [0, 0.379, TCZ], scale: [1, 1, 0.92] });
    S.flush(rig, rig.groups.torso, { name: 'HulkChest', zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'torso' });
  }

  // Raised neck-side + rib-side veins (TubeGeometry lifted off the skin).
  {
    const Vb = createBatchSet({ skinVein: M.skinVein });
    for (const s of [1, -1]) {
      // Neck-side jugular / trapezius vein with two branches.
      Vb.add('skinVein', veinOnSurface(chestSkin, [
        uvOf(s * 0.76, 0.655), uvOf(s * 0.71, 0.735), uvOf(s * 0.63, 0.82), uvOf(s * 0.565, 0.90), uvOf(s * 0.52, 0.972),
      ], { radius: 0.0090, lift: 0.0052, segs: 22 }));
      Vb.add('skinVein', veinOnSurface(chestSkin, [
        uvOf(s * 0.71, 0.735), uvOf(s * 0.81, 0.785), uvOf(s * 0.875, 0.865), uvOf(s * 0.83, 0.945),
      ], { radius: 0.0068, lift: 0.0048, segs: 18 }));
      Vb.add('skinVein', veinOnSurface(chestSkin, [
        uvOf(s * 0.63, 0.82), uvOf(s * 0.49, 0.845), uvOf(s * 0.41, 0.905), uvOf(s * 0.385, 0.965),
      ], { radius: 0.0062, lift: 0.0046, segs: 18 }));
      // Lateral ribcage vein (under the arm, over the lats).
      Vb.add('skinVein', veinOnSurface(chestSkin, [
        uvOf(s * 1.46, 0.20), uvOf(s * 1.39, 0.30), uvOf(s * 1.29, 0.39), uvOf(s * 1.22, 0.50), uvOf(s * 1.24, 0.60),
      ], { radius: 0.0082, lift: 0.0050, segs: 22 }));
      Vb.add('skinVein', veinOnSurface(chestSkin, [
        uvOf(s * 1.29, 0.39), uvOf(s * 1.52, 0.44), uvOf(s * 1.68, 0.52),
      ], { radius: 0.0060, lift: 0.0046, segs: 14 }));
    }
    Vb.flush(rig, rig.groups.torso, { name: 'HulkChestVeins', zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'torso' });
  }

  // ---------------- Spine: abdomen / abs ----------------
  {
    const S = createBatchSet({ skin: M.skin });
    S.add('skin', paramGrid(48, 34, absSkin, { uvScale: 1 }));
    S.flush(rig, rig.bones.Spine, { name: 'HulkAbs', zone: ZONE.SKIN_SOFT, hideFP: false, rim: true, bucket: 'torso' });
  }
}

export { mix, HPI };
