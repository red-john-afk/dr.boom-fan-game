// 3d-shooter/src/character/hulk.cloth.js
// Hulk — Tattered purple shorts (Garment_Dynamic) + VFX sockets.
//  - Rigid stretched violet-purple fabric clinging across the pelvis / mid-thighs (Y 0.78–1.28 m upright):
//    pelvis wrap + frayed rolled waistband on the Hips bone, torn triangular-hem leg cuffs on each UpperLeg
//    bone (so the cuffs ride with the thighs and never clip when the leg swings).
//  - Jagged triangular cloth tear-strips hanging unevenly around both knees on short dynamic cloth chains
//    (2 segments each, anchored on the UpperLeg hem; the AnimGraph cloth deflectors are scaled to Hulk's
//    thigh / torso radii so the strips slide over the legs instead of clipping).
//  - attachHulkSockets(): Socket_Fist_L / Socket_Fist_R (heavy ground-slam shock VFX) + Chest / Head / Foot.

import * as THREE from 'three';
import { ZONE, mix, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { attachVFXSockets, buildDynamicCloth } from './characterBase.js';
import { paramGrid, sph, table } from './hulk.prims.js';

// Triangular sawtooth 0..1 (1 = tooth tip, 0 = notch).
const tri = (x) => 1 - Math.abs(2 * (x - Math.floor(x)) - 1);
const frac = (x) => x - Math.floor(x);

function buildRigidShorts(rig) {
  const M = rig.materials;

  // ---------------- Pelvis wrap on the Hips bone (local y: -0.265 world 1.06 -> -0.040 world 1.285) ----------------
  {
    const B = createBatchSet({ shortsPurple: M.shortsPurple });
    const PK_X = [[0, 0.452], [0.35, 0.472], [0.75, 0.456], [1.0, 0.436]];
    const PK_Z = [[0, 0.312], [0.35, 0.336], [0.75, 0.346], [1.0, 0.330]];
    const pelvis = (u, v) => {
      const psi = -Math.PI + u * Math.PI * 2;
      const rx = table(PK_X, v)[0], rz = table(PK_Z, v)[0];
      // Soft stretched-cloth folds (radial ripples), stronger toward the thighs.
      const fold = 0.0065 * Math.sin(psi * 9 + v * 3.4) * (0.35 + 0.65 * (1 - v)) + 0.004 * Math.sin(psi * 17 - v * 6);
      return [(rx + fold) * Math.sin(psi), mix(-0.265, -0.040, v), -0.010 + (rz + fold) * Math.cos(psi)];
    };
    B.add('shortsPurple', paramGrid(52, 16, pelvis, { uvScale: 1.6 }));

    // Frayed rolled waistband (z thickness bump, ragged top edge).
    const band = (u, v) => {
      const psi = -Math.PI + u * Math.PI * 2;
      const fray = 0.011 * tri(u * 14 + 0.3) + 0.006 * tri(u * 31 + 0.7);
      const yTop = -0.034 + fray;
      const y = mix(-0.078, yTop, v);
      const rx = 0.448 + 0.020 * Math.sin(Math.PI * clamp01(v)), rz = 0.338 + 0.020 * Math.sin(Math.PI * clamp01(v));
      const wob = 0.004 * Math.sin(psi * 6 + v * 5);
      return [(rx + wob) * Math.sin(psi), y, -0.010 + (rz + wob) * Math.cos(psi)];
    };
    B.add('shortsPurple', paramGrid(44, 6, band, { uvScale: 1.6 }));
    B.flush(rig, rig.bones.Hips, { name: 'HulkShortsPelvis', zone: ZONE.CLOTH, hideFP: false, rim: true, bucket: 'cloth' });
  }

  // ---------------- Torn leg cuffs on each UpperLeg bone (ride with the thigh) ----------------
  for (const [tag, s] of [['_L', 1], ['_R', -1]]) {
    const B = createBatchSet({ shortsPurple: M.shortsPurple });
    const phase = s > 0 ? 0.15 : 0.62;
    const cuff = (u, v) => {
      const psi = -Math.PI + u * Math.PI * 2;
      // Jagged torn hem: triangular teeth hanging unevenly around the knee.
      const tooth = tri(u * 9 + phase);
      const tooth2 = tri(u * 17 + 0.4 + phase * 0.5);
      const yBot = -0.392 - 0.060 * tooth - 0.022 * tooth2;   // torn hem tips down to local -0.474 (world 0.82)
      const y = mix(-0.100, yBot, v);
      const r = table([[0, 0.250], [0.18, 0.270], [0.45, 0.264], [0.75, 0.240], [1.0, 0.214]], v)[0];
      const fold = 0.0065 * Math.sin(psi * 10 + v * 4 + phase * 5) * (0.35 + 0.65 * v) + 0.0035 * Math.sin(psi * 19 - v * 7);
      return [(r + fold) * Math.sin(psi), y, (r + fold) * Math.cos(psi)];
    };
    B.add('shortsPurple', paramGrid(44, 14, cuff, { uvScale: 1.6 }));
    B.flush(rig, rig.bones['UpperLeg' + tag], { name: 'HulkShortsLeg' + tag, zone: ZONE.CLOTH, hideFP: false, rim: true, bucket: 'cloth' });
  }
}

// Dynamic jagged tear-strips hanging around both knees (short 2-bone chains anchored at the torn leg hems).
function buildStrips(rig) {
  const sc = rig.dims.scale; // 1.389 for the 2.5 m frame
  const chains = [];
  // [side, tag, psi around thigh, anchor localY, segLen, wTop, wBottom, drops]
  const defs = [
    ['_L', 0.62, -0.405, 0.105, 0.125, 0.020],
    ['_L', 2.55, -0.420, 0.092, 0.110, 0.018],
    ['_L', -0.95, -0.398, 0.112, 0.130, 0.022],
    ['_R', -0.70, -0.410, 0.108, 0.122, 0.020],
    ['_R', 2.25, -0.398, 0.096, 0.114, 0.018],
    ['_R', 0.98, -0.422, 0.116, 0.132, 0.022],
  ];
  let idx = 0;
  for (const [tag, psi, ay, segLen, wTop, wBottom] of defs) {
    const r = 0.236;
    chains.push({
      name: `Tatter${tag}_${idx++}`,
      parentGroup: 'UpperLeg' + tag,
      anchorPos: [r * Math.sin(psi), ay, r * Math.cos(psi)],
      boneCount: 2,
      segmentLength: segLen,
      material: rig.materials.shortsRag,
      width: wTop / sc,
      zone: ZONE.CLOTH,
      ribbon: { wTop: wTop / sc, wBottom: wBottom / sc, pleats: 0.18, pleatDepth: 0.006, nu: 3, nv: 2, phase: idx * 1.7 },
      stiffness: 0.90,
      damping: 0.955,
      drag: 0.30,
      radius: 0.018,
      groundOffset: 0.006,
      windScale: 0.55,
      flutter: 0.7,
      iterations: 6,
    });
  }
  buildDynamicCloth(rig, {
    solver: { seed: 40404, fixedHz: 120, gravity: 9.0, wind: [0.85, 0.10, -0.50], windStrength: 0.45, turbulence: 0.28 },
    chains,
  });
}

export function buildHulkCloth(rig) {
  buildRigidShorts(rig);
  buildStrips(rig);
}

export function attachHulkSockets(rig) {
  const SHOCK = [0.55, 1.0, 0.35]; // heavy ground-slam shock VFX tint
  const PALE = [0.85, 1.0, 0.75];
  attachVFXSockets(rig, [
    { name: 'Fist_L', parent: 'Hand_L', position: [0, -0.118, 0.012], color: SHOCK, boneHideFP: true },
    { name: 'Fist_R', parent: 'Hand_R', position: [0, -0.118, 0.012], color: SHOCK, boneHideFP: true },
    { name: 'Chest', parent: 'Torso_Group', position: [0, 0.095, 0.345], color: PALE, boneHideFP: true },
    { name: 'Head', parent: 'Head_Group', position: [0, 0.115, 0.105], color: PALE, boneHideFP: true },
    { name: 'Foot_L', parent: 'Foot_L', position: [0, -0.100, 0.095], color: SHOCK },
    { name: 'Foot_R', parent: 'Foot_R', position: [0, -0.100, 0.095], color: SHOCK },
  ]);
}

void THREE; void sph; void frac;
