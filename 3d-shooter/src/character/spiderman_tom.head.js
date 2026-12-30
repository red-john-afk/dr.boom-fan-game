// 3d-shooter/src/character/spiderman_tom.head.js
// Spider-Man (Tom Holland) head: compact rounded-oval cranium (0.165 m W x 0.22 m H) in crimson
// technical fabric, flush-printed webbing radiating from the nose bridge, medium sharp triangular-almond
// mechanical aperture lenses: thick matte-black raised 3 mm bezels, concentric overlapping matte-black
// iris shutter blades, crisp white inner lenses and the eyeSquint polymorph (0.0 wide -> 1.0 narrow squint).
// Head_Group local frame: origin at the Head bone joint (world Y 1.513 m at rest), +Y up, +Z front.
// Mask spans local y -0.049 .. +0.173 (world 1.508 .. 1.732 m; Head bone sits at 0.90 H = 1.557 m).

import * as THREE from 'three';
import { ZONE, mix, sstep } from '../core/textures.js';
import { createBatchSet, xform, normalQuat } from '../core/geoBatch.js';
import {
  HPI, box, sph, lathe, almondGeo, almondRingGeo, bladeGeo, stripsOnSurface, surfacePointNormal, clamp01,
} from './spiderman_tom.prims.js';

const HEAD_CY = 0.062, HEAD_RY = 0.111;

// Smooth rounded-oval cranium surface: u around (0.5 = front +Z), v 0 bottom -> 1 crown.
function headSurface(u, v) {
  const psi = (u - 0.5) * Math.PI * 2;
  const th = (1 - v) * Math.PI;
  const st = Math.sin(th), ct = Math.cos(th);
  const y = HEAD_CY + HEAD_RY * ct;
  const jaw = 0.87 + 0.13 * sstep(0.0, 0.42, v);
  // pow(st, 0.78) keeps the crown and chin fuller (less egg-shaped than a pure ellipsoid).
  const fill = Math.pow(Math.max(0, st), 0.78);
  const rx = 0.0835 * fill * jaw;
  const backFull = 1 + 0.06 * Math.max(0, -Math.cos(psi)) * sstep(0.15, 0.6, v);
  const rz = 0.091 * fill * backFull;
  const cp = Math.cos(psi);
  const frontFlat = 1 - 0.05 * Math.max(0, cp);
  const z = 0.004 + rz * cp * (cp > 0 ? frontFlat : 1);
  return [rx * Math.sin(psi), y, z];
}

// Flush-printed mask webbing: rays radiating from the nose bridge + concentric rings.
function maskWebCurves() {
  const curves = [];
  const u0 = 0.5, v0 = 0.50;
  for (let k = -6; k <= 6; k++) {
    const a = k * (Math.PI / 6);
    const maxT = Math.min(
      Math.abs(Math.sin(a)) > 1e-4 ? 0.44 / Math.abs(Math.sin(a)) : 1,
      Math.abs(Math.cos(a)) > 1e-4 ? 0.39 / Math.abs(Math.cos(a)) : 1,
      1,
    );
    curves.push({
      n: 16,
      at(t) {
        const r = 0.07 + (maxT - 0.07) * t;
        return [u0 + Math.sin(a) * r, Math.min(0.97, Math.max(0.03, v0 + Math.cos(a) * r))];
      },
    });
  }
  for (const r of [0.16, 0.29, 0.40]) {
    curves.push({
      n: 28,
      at(t) {
        const a = t * Math.PI * 2;
        return [u0 + Math.cos(a) * r * 0.95, v0 + Math.sin(a) * r * 0.86];
      },
    });
  }
  return curves;
}

// Lens shutter blade layout (lens local: +X outer, +Y up, +Z out of the face; almond aperture 0.0525 x 0.0252).
const BLADES = [
  { y: 0.0128, h: 0.0125, wB: 0.044, wT: 0.020, shift: 0.0056, sgn: 1 },   // top outer blade (wide edge inward)
  { y: 0.0100, h: 0.0080, wB: 0.042, wT: 0.028, shift: 0.0042, sgn: 1 },   // top inner blade
  { y: -0.0124, h: 0.0120, wB: 0.018, wT: 0.042, shift: 0.0054, sgn: -1 }, // bottom outer blade
  { y: -0.0098, h: 0.0080, wB: 0.024, wT: 0.040, shift: 0.0042, sgn: -1 }, // bottom inner blade
];

export function buildSpiderHead(rig) {
  const B = createBatchSet(rig.materials);

  // 1. Crimson technical-fabric cranium (0.165 m W x 0.22 m H)
  {
    const nu = 44, nv = 28;
    const P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(headSurface(i / nu, j / nv));
    const p2 = [], u2 = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      for (const k of [a, b, c, b, d, c]) {
        const q = P[k];
        p2.push(q[0], q[1], q[2]);
        u2.push(q[0] * 14 + 0.5, q[1] * 14);
      }
    }
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p2), 3));
    g2.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u2), 2));
    g2.computeVertexNormals();
    B.add('suitRed', g2);
  }

  // 2. Flush printed webbing (#14161B, 1.8 mm wide, 0.25 mm lift)
  for (const g of stripsOnSurface(headSurface, maskWebCurves(), { width: 0.0018, lift: 0.00025 })) {
    B.add('suitBlack', g);
  }

  // 3. Small neck seam ring at the mask base
  B.add('suitBlack', new THREE.TorusGeometry(0.050, 0.0016, 6, 26), { position: [0, -0.034, 0.002], rotation: [HPI, 0, 0], scale: [1, 1, 0.94] });

  B.flush(rig, rig.groups.head, { name: 'SpiderHead', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'head' });

  // 4. Expressive mechanical aperture lenses (both eyes)
  rig.eyeShutters = [];
  for (const s of [1, -1]) {
    const uvU = 0.5 + s * 0.40 / (Math.PI * 2);
    const sp = surfacePointNormal(headSurface, uvU, 0.525);
    const n = sp.n;
    const q = normalQuat(n.toArray(), s * 0.20);
    const origin = sp.p.clone().addScaledVector(n, -0.0012);
    const M = new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1));
    const L = createBatchSet(rig.materials);

    // Matte-black outer bezel: 3 mm raised rim around the silver-white aperture.
    L.add('bezelBlack', almondRingGeo(0.062, 0.034, 0.052, 0.0248, 0.0032, 0.0008), M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.0004)));

    // Crisp white inner lens (#F5F8FC, roughness 0.18) in the aperture floor.
    L.add('lensWhite', almondGeo(0.0525, 0.0252, 0.0016, 0.0004), M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0002)));


    L.flush(rig, rig.groups.head, { name: `SpiderLens${s > 0 ? 'L' : 'R'}`, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'head' });

    // Concentric overlapping matte-black iris shutter blades (one mesh per blade so eyeSquint can slide them).
    for (let i = 0; i < BLADES.length; i++) {
      const b = BLADES[i];
      const geo = bladeGeo(b.wB, b.wT, b.h, 0.0010);
      const local = new THREE.Matrix4().makeTranslation(0, b.y, 0.0024);
      geo.applyMatrix4(M.clone().multiply(local));
      const mesh = rig.addMesh({
        parent: rig.groups.head,
        geometry: geo,
        material: rig.materials.shutterBlack,
        zone: ZONE.HARD,
        hideFP: true,
        rim: true,
        name: `SpiderShutter_${s > 0 ? 'L' : 'R'}_${i}`,
      });
      rig.parts.head.push(mesh);
      // world-space slide axis for the blade (lens local +/-Y in Head_Group space)
      const axis = new THREE.Vector3(0, b.sgn, 0).applyQuaternion(q);
      rig.eyeShutters.push({ mesh, base: mesh.position.clone(), axis, shift: b.shift });
    }
  }

  // 5. eyeSquint polymorph / blendshape hook: 0.0 wide open -> 1.0 narrow squint.
  rig.eyeSquint = 0;
  rig.eyeSquintBase = 0;
  rig.setEyeSquint = function setEyeSquint(v) {
    const sq = clamp01(v);
    rig.eyeSquint = sq;
    for (const sh of rig.eyeShutters) {
      sh.mesh.position.copy(sh.base).addScaledVector(sh.axis, -sq * sh.shift);
    }
  };
  rig.applyEyeSquint = rig.setEyeSquint;
}
