// 3d-shooter/src/character/hulk.head.js
// Hulk (Bruce Banner) head — heavy square prognathic cranium (0.24 m W x 0.29 m H) on a thick neckless yoke.
// Head_Group local frame: origin at the Head bone joint (world Y 2.25 m upright), +Y up, +Z front.
// Head spans local y -0.040 (chin base) .. +0.250 (crown). Width 0.24 m, depth ~0.20 m.
// Sculpted: thick protruding supraorbital brow (casts shadow over sunken eyes), broad flattened nose,
// deep nasolabial folds, massive square jaw with clenched white teeth, and a live snarlIntensity morph:
//   0.0 = lips closed (teeth hidden)  ->  1.0 = upper lip pulled back to bare clenched teeth, brows dropped.
// Coarse jet-black hair (#111312, roughness 0.78) = hair cap + layered jagged forward-swept clumps.

import * as THREE from 'three';
import { ZONE, sstep, mix, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import {
  table, gaussPsi, gauss1, paramGrid, spline3D, tube3D, sph, lathe, hairClump, HPI,
} from './hulk.prims.js';

export const HEAD_Y0 = -0.040, HEAD_H = 0.29;
const HEAD_CZ = -0.008;

const RX = [[0.00, 0.046], [0.06, 0.080], [0.15, 0.112], [0.30, 0.118], [0.46, 0.114], [0.62, 0.108], [0.80, 0.117], [0.92, 0.100], [0.97, 0.062], [1.00, 0.008]];
const RZ = [[0.00, 0.066], [0.08, 0.088], [0.20, 0.100], [0.45, 0.102], [0.65, 0.104], [0.85, 0.100], [0.95, 0.070], [1.00, 0.008]];

// Square-jawed head surface: u around (0.5 = front +Z, 0/1 = back), v 0 chin base -> 1 crown.
export function hulkHeadSurface(u, v) {
  const vv = Math.min(0.999, Math.max(0.001, v));
  const psi = -Math.PI + u * Math.PI * 2;
  const cp = Math.cos(psi), sp = Math.sin(psi);
  const [rx] = table(RX, vv);
  const [rz2] = table(RZ, vv);
  const sx = Math.sign(sp) * Math.pow(Math.abs(sp), 0.80);       // squarer cross-section (blocky jaw / cranium)
  const sc = Math.sign(cp) * Math.pow(Math.abs(cp), 0.80);
  const y = mix(HEAD_Y0, HEAD_Y0 + HEAD_H, vv);
  let x = rx * sx;
  let z = HEAD_CZ + rz2 * sc;
  // Prognathic jaw / chin: lower face pushed forward.
  z += 0.030 * Math.max(0, cp) * (1 - sstep(0.08, 0.34, vv));
  // Protruding supraorbital brow boss (heavy shelf over the eyes).
  z += 0.021 * gaussPsi(psi, 0, 0.58) * gauss1(vv, 0.610, 0.046);
  // Sunken eye sockets (recess under the brow).
  z -= 0.024 * (gaussPsi(psi, 0.44, 0.20) + gaussPsi(psi, -0.44, 0.20)) * gauss1(vv, 0.515, 0.046);
  // Broad flattened nasal bridge growing out of the brow.
  z += 0.024 * gaussPsi(psi, 0, 0.205) * gauss1(vv, 0.455, 0.090);
  // Oral recess between the nose and the chin boss (lips + teeth sit in/over it).
  z -= 0.016 * gaussPsi(psi, 0, 0.46) * gauss1(vv, 0.150, 0.048);
  // Massive chin boss.
  z += 0.020 * gaussPsi(psi, 0, 0.34) * gauss1(vv, 0.050, 0.042);
  // Cheekbones + masseter (jaw corner) bulge.
  const cheek = gaussPsi(psi, 0.80, 0.26) + gaussPsi(psi, -0.80, 0.26);
  z += 0.010 * cheek * gauss1(vv, 0.40, 0.06);
  x += Math.sign(sp) * 0.007 * cheek * gauss1(vv, 0.40, 0.06);
  const mass = (gaussPsi(psi, 1.18, 0.34) + gaussPsi(psi, -1.18, 0.34)) * gauss1(vv, 0.17, 0.10);
  x += Math.sign(sp) * 0.012 * mass;
  z += 0.006 * mass * cp;
  // Forehead flat plane: slight frontal flattening above brow.
  z -= 0.006 * Math.max(0, cp) * gauss1(vv, 0.80, 0.10);
  return [x, y, z];
}

export const headSurface = hulkHeadSurface;
const uOfPsi = (psi) => ((psi + Math.PI) / (Math.PI * 2));

// ---------------------------------------------------------------------------
// Mouth pieces (clenched teeth + lips). Mouth line at local y = 0.002.
// ---------------------------------------------------------------------------
const TEETH_X = [-0.049, -0.0328, -0.0164, 0, 0.0164, 0.0328, 0.049];
const toothZ = (x) => 0.114 - (x / 0.055) ** 2 * 0.030;

function buildTeeth(B) {
  const UNIT = sph(1, 10, 8);
  for (let i = 0; i < TEETH_X.length; i++) {
    const x = TEETH_X[i];
    const yaw = -(x / 0.052) * 0.42;
    // upper row (taller: brows of the grin revealed as the upper lip lifts)
    B.add('teeth', UNIT, { position: [x, 0.0100, toothZ(x) + 0.002], rotation: [0, yaw, 0], scale: [0.0068, 0.0106, 0.0058] });
    // lower row, slightly narrower and tucked under the upper row
    B.add('teeth', UNIT, { position: [x * 0.96, -0.0085, toothZ(x) - 0.0012], rotation: [0, yaw, 0], scale: [0.0060, 0.0080, 0.0052] });
  }
  // Dark mouth cavity backing plate behind the teeth.
  const pts = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push([Math.cos(a) * 0.058, 0.002 + Math.sin(a) * 0.027]); }
  B.add('mouthDark', extrudedPlate(pts, 0.006, 0.002), { position: [0, 0, 0.094] });
}

// Simple extruded flat plate (local XY polygon, thickness along Z).
function extrudedPlate(pts, depth, bevel) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -depth * 0.5);
  void bevel;
  return g;
}

function buildLips(rig, materials) {
  const out = {};
  // Upper lip: thick rolled tube along the mouth arc (skin), lifts with snarlIntensity.
  {
    const B = createBatchSet({ skin: materials.skin });
    const pts = [[-0.068, 0.002, 0.080], [-0.050, 0.004, 0.099], [-0.027, 0.009, 0.110], [0, 0.0135, 0.114], [0.027, 0.009, 0.110], [0.050, 0.004, 0.099], [0.068, 0.002, 0.080]];
    B.add('skin', spline3D(pts, { radius: 0.0110, radial: 8, segs: 28 }));
    const meshes = B.flush(rig, rig.groups.head, { name: 'HulkUpperLip', zone: ZONE.SKIN_SOFT, hideFP: true, rim: true });
    out.upperLip = meshes[0];
  }
  // Lower lip: slightly thinner roll under the lower teeth.
  {
    const B = createBatchSet({ skin: materials.skin });
    const pts = [[-0.062, -0.004, 0.081], [-0.042, -0.010, 0.098], [0, -0.0150, 0.110], [0.042, -0.010, 0.098], [0.062, -0.004, 0.081]];
    B.add('skin', spline3D(pts, { radius: 0.0102, radial: 8, segs: 24 }));
    const meshes = B.flush(rig, rig.groups.head, { name: 'HulkLowerLip', zone: ZONE.SKIN_SOFT, hideFP: true, rim: true });
    out.lowerLip = meshes[0];
  }
  return out;
}

// Heavy supraorbital brow shelf: path follows the face surface above the eye sockets.
function buildBrow(rig, s, materials) {
  const B = createBatchSet({ skinSheen: materials.skinSheen });
  const path = [];
  const stations = [[0.06, 0.588], [0.24, 0.598], [0.44, 0.607], [0.64, 0.617], [0.84, 0.628], [1.00, 0.632]];
  for (const [psi, v] of stations) {
    const p = hulkHeadSurface(uOfPsi(s * psi), v);
    path.push([p[0], p[1] + 0.002, p[2] + 0.0135]);
  }
  // second, slightly lower outer pass = thick outer brow that overhangs the eye corner
  const outer = [];
  for (const [psi, v] of [[0.30, 0.560], [0.52, 0.566], [0.74, 0.578], [0.94, 0.592]]) {
    const p = hulkHeadSurface(uOfPsi(s * psi), v);
    outer.push([p[0], p[1], p[2] + 0.0115]);
  }
  B.add('skinSheen', spline3D(path, { radius: 0.0165, radial: 9, segs: 30 }));
  B.add('skinSheen', spline3D(outer, { radius: 0.0115, radial: 8, segs: 22 }));
  // Knitted inner-brow knot.
  const k = hulkHeadSurface(uOfPsi(s * 0.07), 0.585);
  B.add('skinSheen', sph(0.021, 14, 10), { position: [k[0], k[1] - 0.002, k[2] + 0.012], scale: [1.15, 0.86, 0.95] });
  const meshes = B.flush(rig, rig.groups.head, { name: s > 0 ? 'HulkBrowL' : 'HulkBrowR', zone: ZONE.SKIN_SOFT, hideFP: true, rim: true });
  return meshes[0];
}

// Coarse jet-black hair: skull cap (top + nape) + layered jagged forward-swept locks.
function buildHair(B) {
  // Cap over the crown (v 0.74..0.992).
  B.add('hair', paramGrid(36, 9, (u, v) => {
    const vv = mix(0.74, 0.992, v);
    const p = hulkHeadSurface(u, vv);
    const lift = 0.007 + 0.006 * Math.sin(v * Math.PI);
    const cx = p[0], cz = p[2] - HEAD_CZ;
    const len = Math.hypot(cx, cz) || 1;
    return [p[0] + (cx / len) * lift, p[1] + 0.001 + 0.004 * v, p[2] + (cz / len) * lift];
  }, { uvScale: 1 }));
  // Nape hair cap over the back of the skull.
  B.add('hair', paramGrid(22, 10, (u, v) => {
    const psi = Math.PI + (u - 0.5) * 2 * 1.08;
    const uu = ((psi + Math.PI) / (Math.PI * 2) + 1) % 1;
    const vv = mix(0.28, 0.76, v);
    const p = hulkHeadSurface(uu, vv);
    const lift = 0.008 + 0.005 * Math.sin(v * Math.PI);
    const cx = p[0], cz = p[2] - HEAD_CZ;
    const len = Math.hypot(cx, cz) || 1;
    return [p[0] + (cx / len) * lift, p[1] - 0.004, p[2] + (cz / len) * lift];
  }, { uvScale: 1 }));

  // Forward-swept forehead locks: jagged, tapering, sweeping forward and down over the brow line.
  const bangs = [
    // base x, base y, base z, tip x, tip y, tip z, r, bow
    [-0.098, 0.198, 0.036, -0.112, 0.150, 0.072, 0.022, [-0.010, 0.006, 0.006]],
    [-0.076, 0.214, 0.052, -0.088, 0.146, 0.100, 0.025, [-0.008, 0.010, 0.010]],
    [-0.052, 0.224, 0.066, -0.058, 0.152, 0.116, 0.026, [-0.004, 0.012, 0.012]],
    [-0.026, 0.228, 0.076, -0.024, 0.158, 0.124, 0.026, [-0.002, 0.014, 0.012]],
    [0.000, 0.230, 0.080, 0.008, 0.142, 0.128, 0.027, [0.006, 0.016, 0.012]],
    [0.028, 0.228, 0.076, 0.036, 0.156, 0.124, 0.026, [0.004, 0.014, 0.012]],
    [0.054, 0.224, 0.066, 0.062, 0.150, 0.116, 0.026, [0.006, 0.012, 0.012]],
    [0.078, 0.214, 0.052, 0.092, 0.148, 0.098, 0.025, [0.008, 0.010, 0.010]],
    [0.100, 0.198, 0.036, 0.114, 0.152, 0.070, 0.022, [0.010, 0.006, 0.006]],
  ];
  for (const c of bangs) B.add('hair', hairClump([c[0], c[1], c[2]], [c[3], c[4], c[5]], c[6], c[7]));
  // Second layer of shorter jagged locks riding on top of the bangs (breaks the silhouette).
  const bangs2 = [
    [-0.066, 0.222, 0.040, -0.074, 0.180, 0.086, 0.021, [-0.004, 0.010, 0.012]],
    [-0.020, 0.232, 0.054, -0.018, 0.176, 0.104, 0.022, [0.002, 0.012, 0.014]],
    [0.030, 0.232, 0.050, 0.038, 0.178, 0.100, 0.021, [0.006, 0.012, 0.012]],
    [0.070, 0.220, 0.034, 0.082, 0.178, 0.078, 0.020, [0.008, 0.008, 0.008]],
  ];
  for (const c of bangs2) B.add('hair', hairClump([c[0], c[1], c[2]], [c[3], c[4], c[5]], c[6], c[7]));
  // Crown locks swept forward-up from the crown, jagged tips.
  const crown = [
    [-0.074, 0.232, 0.014, -0.112, 0.196, -0.060, 0.026, [-0.012, 0.014, 0.0]],
    [-0.038, 0.238, 0.018, -0.056, 0.214, -0.080, 0.028, [-0.006, 0.012, 0.0]],
    [0.004, 0.242, 0.016, 0.004, 0.216, -0.086, 0.030, [0.004, 0.012, 0.0]],
    [0.042, 0.236, 0.018, 0.060, 0.210, -0.076, 0.028, [0.008, 0.012, 0.0]],
    [0.076, 0.228, 0.016, 0.114, 0.192, -0.056, 0.026, [0.012, 0.012, 0.0]],
    [-0.056, 0.238, 0.048, -0.082, 0.222, 0.034, 0.022, [-0.008, 0.014, 0.008]],
    [0.052, 0.238, 0.048, 0.076, 0.220, 0.036, 0.022, [0.008, 0.014, 0.008]],
  ];
  for (const c of crown) B.add('hair', hairClump([c[0], c[1], c[2]], [c[3], c[4], c[5]], c[6], c[7]));
  // Temple / sideburn locks.
  for (const s of [1, -1]) {
    B.add('hair', hairClump([s * 0.096, 0.192, 0.026], [s * 0.118, 0.132, 0.042], 0.022, [s * 0.010, 0.004, 0.006]));
    B.add('hair', hairClump([s * 0.102, 0.170, -0.020], [s * 0.120, 0.112, -0.006], 0.022, [s * 0.008, 0.004, 0.004]));
    B.add('hair', hairClump([s * 0.094, 0.144, -0.054], [s * 0.110, 0.086, -0.044], 0.020, [s * 0.008, 0.002, 0.0]));
  }
  // Thick nape locks hanging down the back of the head over the trap yoke.
  const nape = [
    [-0.074, 0.086, -0.096, -0.084, 0.006, -0.102, 0.025, [-0.004, 0.004, -0.008]],
    [-0.042, 0.094, -0.106, -0.046, 0.000, -0.112, 0.027, [-0.002, 0.006, -0.010]],
    [-0.008, 0.098, -0.110, -0.008, -0.004, -0.116, 0.028, [0.000, 0.006, -0.010]],
    [0.026, 0.096, -0.108, 0.030, 0.000, -0.114, 0.027, [0.002, 0.006, -0.010]],
    [0.062, 0.090, -0.100, 0.070, 0.006, -0.104, 0.025, [0.004, 0.004, -0.008]],
    [-0.058, 0.070, -0.098, -0.060, 0.010, -0.108, 0.022, [-0.002, 0.002, -0.006]],
    [0.046, 0.072, -0.100, 0.050, 0.008, -0.108, 0.022, [0.002, 0.002, -0.006]],
  ];
  for (const c of nape) B.add('hair', hairClump([c[0], c[1], c[2]], [c[3], c[4], c[5]], c[6], c[7]));
}

export function buildHulkHead(rig) {
  const M = rig.materials;
  const refs = { upperLip: null, lowerLip: null, browL: null, browR: null, snarlApplied: 0 };
  rig._hulk = refs;

  // ---- 1. Skin batch: blocky cranium shell + nose + chin + jaw corners + ears ----
  {
    const S = createBatchSet({ skin: M.skin, skinSheen: M.skinSheen });
    S.add('skin', paramGrid(44, 32, hulkHeadSurface, { uvScale: 1 }));
    // Broad flattened nose: bridge column growing from the brow boss, wide flattened tip, nostril wings.
    S.add('skin', sph(0.024, 14, 10), { position: [0, 0.094, 0.096], scale: [0.92, 1.75, 0.74] });
    S.add('skin', sph(0.034, 18, 12), { position: [0, 0.052, 0.105], scale: [1.36, 0.60, 0.74] });
    for (const s of [1, -1]) {
      S.add('skin', sph(0.017, 12, 10), { position: [s * 0.034, 0.041, 0.101], scale: [1.10, 0.86, 0.90] });
      // Jaw corners (masseter) + cheekbone pads for the heavy square lower face.
      S.add('skinSheen', sph(0.040, 16, 12), { position: [s * 0.082, 0.050, 0.020], scale: [0.84, 1.18, 1.02] });
      S.add('skin', sph(0.042, 16, 12), { position: [s * 0.068, 0.070, 0.050], scale: [0.92, 0.78, 0.82] });
      // Ears (small, tucked).
      S.add('skin', sph(0.030, 12, 10), { position: [s * 0.118, 0.082, -0.020], rotation: [0, 0, s * 0.16], scale: [0.42, 1.0, 0.72] });
    }
    S.flush(rig, rig.groups.head, { name: 'HulkHead', zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'head' });
  }

  // ---- 2. Skin crease batch: nasolabial folds, under-nose crease, sunken eye sockets + eyes ----
  {
    const C = createBatchSet({ skinCrease: M.skinCrease, eyeSocket: M.eyeSocket, eye: M.eye });
    for (const s of [1, -1]) {
      // Deep nasolabial folds running from the nose wing to the mouth corner.
      C.add('skinCrease', spline3D([
        [s * 0.050, 0.036, 0.104], [s * 0.062, 0.008, 0.103], [s * 0.066, -0.020, 0.098], [s * 0.058, -0.046, 0.084],
      ], { radius: 0.0048, radial: 6, segs: 18 }));
      C.add('skinCrease', sph(0.046, 16, 12), { position: [s * 0.058, 0.066, 0.086], rotation: [0, s * 0.35, 0], scale: [0.30, 1.05, 0.34] });
      // Sunken eye socket cavity + eyeball tucked under the brow shelf.
      C.add('eyeSocket', sph(0.034, 14, 10), { position: [s * 0.046, 0.104, 0.056], scale: [1.25, 0.86, 0.55] });
      C.add('eye', sph(0.0145, 12, 10), { position: [s * 0.045, 0.104, 0.066], scale: [1.0, 0.84, 0.70] });
      C.add('skinCrease', sph(0.0105, 10, 8), { position: [s * 0.045, 0.104, 0.0745], scale: [1.0, 1.0, 0.42] });
    }
    // Under-nose crease + nostril shade.
    C.add('skinCrease', spline3D([[-0.030, 0.026, 0.108], [0, 0.022, 0.112], [0.030, 0.026, 0.108]], { radius: 0.0040, radial: 6, segs: 12 }));
    for (const s of [1, -1]) C.add('eyeSocket', sph(0.011, 10, 8), { position: [s * 0.022, 0.032, 0.112], scale: [1.15, 0.55, 0.55] });
    C.flush(rig, rig.groups.head, { name: 'HulkFaceDetail', zone: ZONE.SKIN_SOFT, hideFP: true, rim: true, bucket: 'head' });
  }

  // ---- 3. Mouth: dark cavity + clenched white teeth + animated lips ----
  {
    const D = createBatchSet({ teeth: M.teeth, mouthDark: M.mouthDark });
    buildTeeth(D);
    D.flush(rig, rig.groups.head, { name: 'HulkTeeth', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'head' });
  }
  const lips = buildLips(rig, M);
  refs.upperLip = lips.upperLip; refs.lowerLip = lips.lowerLip;

  // ---- 4. Brow shelves (separate meshes so snarlIntensity can drop / knit them) ----
  refs.browL = buildBrow(rig, 1, M);
  refs.browR = buildBrow(rig, -1, M);

  // ---- 5. Coarse jet-black hair ----
  {
    const H = createBatchSet({ hair: M.hair });
    buildHair(H);
    H.flush(rig, rig.groups.head, { name: 'HulkHair', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'head' });
  }
  return refs;
}

// Live snarl morph: 0.0 = lips closed, 1.0 = upper lip pulled back, clenched teeth bared, brows dropped.
export function applyHulkSnarl(rig, t) {
  const H = rig._hulk;
  t = clamp01(t);
  rig.snarlIntensity = t;
  if (!H) return;
  if (H.upperLip) {
    H.upperLip.position.set(0, t * 0.0165, -t * 0.008);
    H.upperLip.rotation.x = -t * 0.15;
  }
  if (H.lowerLip) {
    H.lowerLip.position.set(0, -t * 0.0045, -t * 0.002);
    H.lowerLip.rotation.x = t * 0.04;
  }
  if (H.browL) { H.browL.position.set(-t * 0.004, -t * 0.0075, t * 0.001); H.browL.rotation.x = t * 0.11; H.browL.rotation.z = -t * 0.06; }
  if (H.browR) { H.browR.position.set(t * 0.004, -t * 0.0075, t * 0.001); H.browR.rotation.x = t * 0.11; H.browR.rotation.z = t * 0.06; }
  H.snarlApplied = t;
}

void tube3D; void lathe; void HPI;
