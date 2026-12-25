// 3d-shooter/src/character/spiderman_andrew.torso.js
// Spider-Man — Andrew Garfield (TASM2) torso stack (taller, leaner than Tom Holland):
//  - Torso_Group: deep crimson chest/back + midnight-cobalt flank panels, physically extruded 3D gunmetal
//    webbing (TubeGeometry) radiating from the chest and back, raised seam piping on the red/blue boundary,
//    tall slender long-legged ink chest spider (0.13 x 0.25 m, ExtrudeGeometry) and large crimson back spider
//    (height 0.24 m, elongated vertical legs).
//  - Neck: crimson fabric with 3D gunmetal web rings.
//  - Spine: red centre / cobalt flank waist bridge carrying the webbing down to the belt.
//  - Hips: narrow cobalt pelvis + continuous red waist-belt stripe (0.055 m H) dipping into a sharp downward
//    V-point at the front navel, edged with raised gunmetal piping.

import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import {
  HPI, torus, table, splitParam, tubeFromUVPoints, webLatticeGeos, limbRingTube,
  spiderEmblemGeos, wrapOnSurface,
} from './spiderman_andrew.prims.js';

// Torso profile: [v, rx, rz] from waist (v=0) to shoulder shelf (v=1) — longer torso, lean waist, broad shoulders.
const TK = [[0, 0.118, 0.088], [0.18, 0.116, 0.086], [0.40, 0.136, 0.100], [0.64, 0.166, 0.117], [0.84, 0.189, 0.119], [0.93, 0.192, 0.116], [1.0, 0.150, 0.098]];
export const TY0 = -0.200, TY1 = 0.188, TH = TY1 - TY0;

export function torsoAt(psi, v) {
  const [rx, rz] = table(TK, v);
  const y = mix(TY0, TY1, v);
  return [rx * Math.sin(psi), y, -0.004 + rz * Math.cos(psi)];
}
// u 0.5 = front (+Z), u 0/1 = back seam.
export const torsoSkin = (u, v) => torsoAt(-Math.PI + u * Math.PI * 2, v);
// Continuous back patch centred on the back seam (for webbing, seams, emblem).
export const torsoBackSkin = (u, v) => torsoAt(Math.PI + (u - 0.5) * 2.4, v);
// Waist bridge (Spine bone local): u 0.5 = front (+Z).
export const waistSkin = (u, v) => {
  const psi = -Math.PI + u * Math.PI * 2;
  const rx = mix(0.108, 0.122, v);
  const rz = mix(0.080, 0.092, v);
  return [rx * Math.sin(psi), mix(-0.085, 0.135, v), -0.004 + rz * Math.cos(psi)];
};

const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const rad = (psi) => Math.abs(wrapPi(psi));
const PIPE = { radius: 0.0013, lift: 0.0007, radial: 4 };

// Piping tube along a constant-psi line on a surface whose u = 0.5 + psi / 2pi (front-facing parametrisation).
function psiLine(fn, psi, v0, v1, n = 18) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([0.5 + psi / (Math.PI * 2), mix(v0, v1, i / n)]);
  return tubeFromUVPoints(fn, pts, PIPE);
}
function psiArc(fn, psi0, psi1, v, n = 14) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([0.5 + mix(psi0, psi1, i / n) / (Math.PI * 2), v]);
  return tubeFromUVPoints(fn, pts, PIPE);
}

function buildTorsoGroup(rig) {
  const B = createBatchSet(rig.materials);

  // Colour blocking: deep crimson chest + back centre panels (collar to waist) and shoulder shelf; cobalt flanks.
  const isRed = (cu, cv) => {
    const ap = rad(-Math.PI + cu * Math.PI * 2);
    if (cv > 0.90) return true;
    if (ap < 1.02) return true;                        // crimson centre panel: collar to waist
    if (ap > Math.PI - 1.02) return true;              // crimson back panel: collar to waist
    return false;
  };
  const { a: redGeo, b: blueGeo } = splitParam(42, 30, torsoSkin, isRed);
  if (redGeo) B.add('suitCrimson', redGeo);
  if (blueGeo) B.add('suitBlue', blueGeo);

  // Trapezius / collar yoke rising from the shoulder shelf toward the neck (crimson).
  B.add('suitCrimson', splitParam(30, 6, (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const y = mix(0.186, 0.247, v);
    const rx = mix(0.150, 0.040, Math.pow(v, 0.85));
    const rz = mix(0.098, 0.038, Math.pow(v, 0.85));
    return [rx * Math.sin(psi), y, -0.004 + rz * Math.cos(psi)];
  }, () => true).a);
  // Collar lip (gunmetal piping) hugging the neck base.
  B.add('gunmetal', torus(0.047, 0.0024, 26, 6), { position: [0, 0.243, -0.004], rotation: [HPI, 0, 0], scale: [1, 1, 0.94] });

  // Raised 3D gunmetal seam piping on the red/blue boundary (front + back panels).
  const uSeamF = 1.02 / (Math.PI * 2);            // front panel half-width in u
  for (const s of [1, -1]) {
    B.add('gunmetal', psiLine(torsoSkin, s * 1.02, 0.03, 0.90, 26));
    B.add('gunmetal', psiLine(torsoBackSkin, Math.PI - s * 0.505, 0.03, 0.90, 26));
  }
  B.add('gunmetal', psiLine(torsoBackSkin, Math.PI, 0.04, 0.90, 18));

  // Physically extruded 3D webbing radiating from the chest and back hubs (TubeGeometry).
  const chestWeb = webLatticeGeos(torsoSkin, {
    u0: 0.5, v0: 0.62, ru: 0.23, rv: 0.26,
    rays: 12, rayPhase: Math.PI / 12, rayStart: 0.07, rayPts: 9,
    ringRs: [0.18, 0.34, 0.50, 0.66, 0.82, 0.98], ringSteps: 40,
    uMin: 0.338, uMax: 0.662, vMin: 0.025, vMax: 0.975,
  });
  for (const g of chestWeb) B.add('gunmetal', g);
  const backWeb = webLatticeGeos(torsoBackSkin, {
    u0: 0.5, v0: 0.70, ru: 0.44, rv: 0.30,
    rays: 12, rayPhase: 0, rayStart: 0.07, rayPts: 9,
    ringRs: [0.16, 0.32, 0.48, 0.64, 0.80, 0.96], ringSteps: 44,
    uMin: 0.072, uMax: 0.928, vMin: 0.025, vMax: 0.975,
  });
  for (const g of backWeb) B.add('gunmetal', g);

  // Chest emblem: tall, slender, long-legged organic ink spider (0.13 m W x 0.25 m H), wrapped onto the chest.
  {
    const kU = 1 / (Math.PI * 2 * 0.175), kV = 1 / TH;
    for (const g of spiderEmblemGeos(0.13, 0.25, { kind: 'chest', thick: 0.0030 })) {
      B.add('emblemInk', wrapOnSurface(g, torsoSkin, 0.5, 0.541, kU, kV, 0.0002));
    }
  }
  // Back emblem: large crimson spider (height 0.24 m) with elongated vertical legs, wrapped onto the back.
  {
    const kU = 1 / (2.4 * 0.19), kV = 1 / TH;
    for (const g of spiderEmblemGeos(0.16, 0.24, { kind: 'back', thick: 0.0054 })) {
      B.add('emblemRed', wrapOnSurface(g, torsoBackSkin, 0.5, 0.66, kU, kV, 0.0006));
    }
  }

  B.flush(rig, rig.groups.torso, { name: 'AndrewTorso', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'torso' });
}

function buildNeckAndSpine(rig) {
  // Neck: crimson fabric neck with 3D gunmetal web rings + longitudinal lines.
  const N = createBatchSet(rig.materials);
  const neckFn = (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const r = mix(0.051, 0.044, v);
    return [r * Math.sin(psi), mix(-0.095, 0.095, v), r * 0.94 * Math.cos(psi)];
  };
  N.add('suitCrimson', splitParam(24, 6, neckFn, () => true).a);
  for (const v of [0.24, 0.54, 0.84]) N.add('gunmetal', limbRingTube(neckFn, v, 22));
  for (const psi of [0.62, -0.62, 2.2, -2.2]) {
    const pts = [];
    for (let i = 0; i <= 6; i++) pts.push([0.5 + psi / (Math.PI * 2), mix(0.12, 0.94, i / 6)]);
    N.add('gunmetal', tubeFromUVPoints(neckFn, pts, { radius: 0.0011, lift: 0.0007 }));
  }
  N.flush(rig, rig.bones.Neck, { name: 'AndrewNeck', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'torso' });

  // Spine bridge: crimson centre panels (front + back) with cobalt flanks, carrying the webbing to the belt.
  const S = createBatchSet(rig.materials);
  const isWaistRed = (cu) => {
    const ap = rad(-Math.PI + cu * Math.PI * 2);
    return ap < 1.0 || ap > Math.PI - 0.95;
  };
  const { a: wRed, b: wBlue } = splitParam(32, 10, waistSkin, isWaistRed);
  if (wRed) S.add('suitCrimson', wRed);
  if (wBlue) S.add('suitBlue', wBlue);
  // Piping on the red / blue boundary (front and back).
  for (const s of [1, -1]) {
    S.add('gunmetal', psiLine(waistSkin, s * 1.0, 0.03, 0.97, 12));
    S.add('gunmetal', psiLine(waistSkin, Math.PI - s * 0.95, 0.03, 0.97, 12));
  }
  // Web continuation on the red waist panels: 3 longitudinal rays + 2 arcs front, 2 rays back.
  for (const psi of [-0.5, 0, 0.5]) S.add('gunmetal', psiLine(waistSkin, psi, 0.05, 0.98, 10));
  for (const v of [0.30, 0.68]) S.add('gunmetal', psiArc(waistSkin, -0.98, 0.98, v, 14));
  for (const psi of [Math.PI - 0.35, Math.PI + 0.35]) S.add('gunmetal', psiLine(waistSkin, psi, 0.05, 0.98, 10));
  S.add('gunmetal', psiArc(waistSkin, Math.PI - 0.93, Math.PI + 0.93, 0.45, 14));
  S.flush(rig, rig.bones.Spine, { name: 'AndrewWaist', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'torso' });
}

function buildHips(rig) {
  const B = createBatchSet(rig.materials);
  const pelvisR = (v) => {
    const t = sstep(0.0, 0.45, v);
    const shrink = 1 - 0.05 * sstep(0.82, 1.0, v);
    return [mix(0.122, 0.137, t) * shrink, mix(0.088, 0.099, t) * shrink];
  };
  const pelvis = (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const [rx, rz] = pelvisR(v);
    return [rx * Math.sin(psi), mix(-0.115, 0.066, v), -0.004 + rz * Math.cos(psi)];
  };
  B.add('suitBlue', splitParam(32, 14, pelvis, () => true).a);

  // Continuous crimson waist-belt stripe (0.055 m tall) dipping into a sharp downward V at the front navel.
  const BELT_H = 0.055, BELT_Y = 0.036, V_DROP = 0.048;
  const beltFn = (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const fv = Math.pow(clamp01(1 - rad(psi) / 0.95), 0.95);   // linear V falloff, apex at psi = 0 (front)
    const yMid = BELT_Y - V_DROP * fv;
    const [rx, rz] = pelvisR(clamp01((yMid - (-0.115)) / 0.181));
    const rr = 1 + 0.020 * Math.cos((v - 0.5) * Math.PI);
    const y = yMid + (v - 0.5) * BELT_H;
    return [rx * rr * Math.sin(psi), y, -0.004 + rz * rr * Math.cos(psi)];
  };
  B.add('suitCrimson', splitParam(44, 6, beltFn, () => true).a);
  for (const v of [0.04, 0.96]) {
    const pts = [];
    for (let i = 0; i < 44; i++) pts.push([i / 44, v]);
    B.add('gunmetal', tubeFromUVPoints(beltFn, pts, { closed: true, radius: 0.0013, lift: 0.0007, segMul: 1 }));
  }

  B.flush(rig, rig.bones.Hips, { name: 'AndrewHips', zone: ZONE.HARD, hideFP: false, rim: true, bucket: 'torso' });
}

export function buildAndrewTorso(rig) {
  buildTorsoGroup(rig);
  buildNeckAndSpine(rig);
  buildHips(rig);
}
