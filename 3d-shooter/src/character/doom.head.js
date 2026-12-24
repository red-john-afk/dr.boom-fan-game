// 3d-shooter/src/character/doom.head.js
// Doctor Doom head: faceted steel mask faceplate (0.17 m W x 0.23 m H) + heavy-weave forest-green cowl.
// Head_Group local frame: origin at the Head joint (world Y 1.692 m at rest), +Y up, +Z front.
// Mask spans local y -0.050 .. +0.180, x +/-0.085 (world 1.642 .. 1.872 m).

import * as THREE from 'three';
import { ZONE } from '../core/textures.js';
import { createBatchSet, paramSurface, facet, xform, aimQuat, normalQuat } from '../core/geoBatch.js';
import { HPI, box, cyl, sph, torus, lathe, mix, sstep } from './doom.prims.js';

// ---------------------------------------------------------------------------
// Cowl geometry: ellipsoid shell with the face opening cut out, forward brow peak
// (overhangs the steel brow by ~0.015 m) and a thick rolled rim tube around the opening.
// ---------------------------------------------------------------------------
// Hood profile rings: [local y, half-width rx, half-depth rz, centre z]. A rotationally swept cowl shell
// (not an ellipsoid) so the crown closes over the mask, the sides hug the cheeks and the base tucks into the cowl.
const HOOD_PROF = [
  [-0.085, 0.058, 0.054, -0.008],
  [-0.045, 0.082, 0.080, -0.010],
  [0.000, 0.106, 0.104, -0.012],
  [0.045, 0.119, 0.122, -0.014],
  [0.090, 0.124, 0.134, -0.016],
  [0.130, 0.121, 0.136, -0.016],
  [0.160, 0.109, 0.128, -0.016],
  [0.180, 0.088, 0.106, -0.016],
  [0.193, 0.048, 0.062, -0.016],
  [0.198, 0.008, 0.012, -0.016],
];
function hoodProf(y) {
  if (y <= HOOD_PROF[0][0]) return HOOD_PROF[0].slice(1);
  for (let i = 0; i < HOOD_PROF.length - 1; i++) {
    const a = HOOD_PROF[i], b = HOOD_PROF[i + 1];
    if (y <= b[0]) {
      const t = (y - a[0]) / (b[0] - a[0]);
      const s = t * t * (3 - 2 * t);
      return [mix(a[1], b[1], s), mix(a[2], b[2], s), mix(a[3], b[3], s)];
    }
  }
  return HOOD_PROF[HOOD_PROF.length - 1].slice(1);
}
// Face-opening half width per local y: pointed arch above the brow, hugging the cheek edges, narrow under the chin.
const OPEN_KNOTS = [[-0.052, 0.032], [-0.030, 0.052], [0.0, 0.070], [0.040, 0.077], [0.080, 0.078], [0.120, 0.074], [0.148, 0.060], [0.162, 0.044], [0.172, 0.018]];
function openHalfWidth(y) {
  if (y < OPEN_KNOTS[0][0] || y > OPEN_KNOTS[OPEN_KNOTS.length - 1][0]) return 0;
  for (let i = 0; i < OPEN_KNOTS.length - 1; i++) {
    const a = OPEN_KNOTS[i], b = OPEN_KNOTS[i + 1];
    if (y <= b[0]) return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0]));
  }
  return 0;
}
// Forward brow peak: the cowl rim overhangs the steel brow by about 0.015 m and casts the brow shadow.
function hoodPeak(x, y) {
  return 0.040 * sstep(0.085, 0.150, y) * (1 - sstep(0.058, 0.104, Math.abs(x)));
}
function hoodSurfaceZ(x, y) {
  const [rx, rz, cz] = hoodProf(y);
  const q = Math.max(0, 1 - (x / rx) ** 2);
  return cz + rz * Math.sqrt(q) + hoodPeak(x, y);
}

function buildHoodGeos() {
  const lon = 56, lat = 34, yMin = -0.085, yMax = 0.198;
  const grid = [];
  for (let j = 0; j <= lat; j++) {
    const y = mix(yMin, yMax, j / lat);
    const [rx, rz, cz] = hoodProf(y);
    for (let i = 0; i <= lon; i++) {
      const psi = -Math.PI + (i / lon) * Math.PI * 2;
      const cs = Math.cos(psi);
      const x = rx * Math.sin(psi);
      if (cs >= 0) {
        grid.push([x, y, hoodSurfaceZ(x, y)]);
      } else {
        // pointed drape tail at the back of the hood (peaked medieval cowl silhouette)
        const backN = -cs;
        const tail = 0.046 * sstep(0.55, 1.0, backN) * sstep(-0.02, 0.06, y) * (1 - sstep(0.10, 0.16, y));
        grid.push([x, y - 0.010 * sstep(0.7, 1.0, backN) * sstep(-0.02, 0.06, y), cz + rz * cs - tail]);
      }
    }
  }
  const inOpen = (p) => p[2] > 0.012 && p[1] > -0.054 && p[1] < 0.174 && Math.abs(p[0]) < openHalfWidth(p[1]);
  const pos = [], uv = [];
  const at = (i, j) => grid[j * (lon + 1) + i];
  for (let j = 0; j < lat; j++) {
    for (let i = 0; i < lon; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      const cen = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4];
      if (inOpen(cen)) continue;
      for (const p of [a, b, c, b, d, c]) { pos.push(p[0], p[1], p[2]); uv.push((p[0] + 0.12) * 4.2, (p[1] + 0.10) * 4.2); }
    }
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  shell.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  shell.computeVertexNormals();

  // Rolled hood rim following the arch-shaped face opening (brow peak already pushed forward).
  const rimPts = [];
  const N = 26;
  for (let i = 0; i <= N; i++) { const y = mix(-0.050, 0.170, i / N); const x = openHalfWidth(y); rimPts.push(new THREE.Vector3(x, y, hoodSurfaceZ(x, y) + 0.003)); }
  for (let i = N; i >= 0; i--) { const y = mix(-0.050, 0.170, i / N); const x = -openHalfWidth(y); rimPts.push(new THREE.Vector3(x, y, hoodSurfaceZ(x, y) + 0.003)); }
  const curve = new THREE.CatmullRomCurve3(rimPts, true, 'catmullrom', 0.5);
  const rim = new THREE.TubeGeometry(curve, 84, 0.0088, 8, true);
  const ruv = rim.getAttribute('uv');
  for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * 10, ruv.getY(i) * 2);
  return [shell, rim];
}

// ---------------------------------------------------------------------------
export function buildDoomHead(rig) {
  const B = createBatchSet(rig.materials);
  // Shadow interiors (eye sockets, mouth slot) render WITHOUT the Fresnel rim pass so no rim glow outlines them.
  const K = createBatchSet(rig.materials);

  // 0. Continuous faceplate substrate shell: closes every seam between mask plates so no gap ever shows through.
  B.add('maskSteel', paramSurface(10, 14, (u, v) => {
    const uu = u * 2 - 1;
    const y = mix(-0.050, 0.180, v);
    const hw = mix(0.060, 0.084, sstep(-0.05, 0.06, y)) * (1 - 0.08 * sstep(0.12, 0.18, y));
    const z = 0.030 + 0.030 * Math.cos(uu * 1.35) + 0.004 * Math.sin(v * Math.PI);
    return [uu * hw, y, z];
  }), { position: [0, 0, 0] });

  // 1. Forehead plate (faceted, tucked under the hood overhang)
  B.add('maskSteel', paramSurface(8, 3, (u, v) => {
    const uu = u * 2 - 1;
    const y = mix(0.146, 0.180, v);
    const w = mix(0.079, 0.070, v);
    const z = 0.066 + 0.040 * Math.cos(uu * 1.32) - v * 0.010 - 0.004 * Math.abs(uu);
    return [uu * w, y, z];
  }));

  // 2. Sharp inward-sloping angular brow plates (permanent scowl)
  for (const s of [1, -1]) {
    const outTop = [s * 0.086, 0.153, 0.086], outBot = [s * 0.086, 0.126, 0.091];
    const inTop = [s * 0.012, 0.151, 0.110], inBot = [s * 0.012, 0.105, 0.125];
    const bk = 0.009;
    const back = (p) => [p[0], p[1], p[2] - bk];
    B.add('maskSteel', facet([outBot, inBot, inTop, outTop], [s * 0.045, 0.128, 0.085]));                 // front wedge face
    B.add('maskSteel', facet([outBot, back(outBot), back(inBot), inBot], [s * 0.045, 0.160, 0.090]));       // underside overhang
    B.add('maskSteel', facet([outTop, inTop, back(inTop), back(outTop)], [s * 0.045, 0.120, 0.085]));       // top bevel
    B.add('maskSteel', facet([outTop, outBot, back(outBot), back(outTop)], [s * 0.060, 0.140, 0.085]));     // outer end
  }

  // 3. Raised central nasal ridge + two vertical rows of 3 micro-rivets
  {
    const rows = [
      { y: 0.151, hw: 0.013, zf: 0.111, zs: 0.098 },
      { y: 0.118, hw: 0.020, zf: 0.127, zs: 0.110 },
      { y: 0.086, hw: 0.022, zf: 0.133, zs: 0.114 },
      { y: 0.052, hw: 0.013, zf: 0.117, zs: 0.100 },
    ];
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i], b = rows[i + 1];
      for (const s of [1, -1]) {
        B.add('maskSteel', facet([
          [s * a.hw, a.y, a.zs], [s * a.hw, a.y, a.zf], [0, a.y, a.zf + 0.004],
          [0, b.y, b.zf + 0.004], [s * b.hw, b.y, b.zf], [s * b.hw, b.y, b.zs],
        ], [0, (a.y + b.y) / 2, 0.090]));
      }
    }
    B.add('maskSteel', facet([[-rows[0].hw, rows[0].y, rows[0].zs], [rows[0].hw, rows[0].y, rows[0].zs], [rows[0].hw, rows[0].y, rows[0].zf], [-rows[0].hw, rows[0].y, rows[0].zf]], [0, rows[0].y - 0.05, 0.095]));
    B.add('maskSteel', facet([[-rows[3].hw, rows[3].y, rows[3].zs], [rows[3].hw, rows[3].y, rows[3].zs], [rows[3].hw, rows[3].y, rows[3].zf], [-rows[3].hw, rows[3].y, rows[3].zf]], [0, rows[3].y + 0.05, 0.095]));
    const rivY = [0.072, 0.096, 0.120], rx = 0.0105;
    for (const s of [1, -1]) for (const ry of rivY) {
      let zf = 0.127, hw = 0.020, zs = 0.110;
      for (let i = 0; i < rows.length - 1; i++) {
        if (ry >= rows[i + 1].y && ry <= rows[i].y) {
          const t = (rows[i].y - ry) / (rows[i].y - rows[i + 1].y);
          zf = mix(rows[i].zf, rows[i + 1].zf, t); hw = mix(rows[i].hw, rows[i + 1].hw, t); zs = mix(rows[i].zs, rows[i + 1].zs, t);
        }
      }
      const zSurf = zf - (rx / hw) * (zf - zs);
      B.add('maskSteel', cyl(0.0030, 0.0036, 0.007, 8), { position: [s * rx, ry, zSurf + 0.001], rotation: [HPI, 0, 0] });
    }
  }

  // 4. Flat planar cheekbones, eye-corner pillars and lateral cheek guards
  for (const s of [1, -1]) {
    B.add('maskSteel', facet([
      [s * 0.022, 0.089, 0.104], [s * 0.086, 0.085, 0.070],
      [s * 0.083, 0.037, 0.067], [s * 0.026, 0.038, 0.097],
    ], [s * 0.050, 0.060, 0.020]));
    B.add('maskSteel', facet([
      [s * 0.086, 0.127, 0.091], [s * 0.086, 0.085, 0.070],
      [s * 0.076, 0.086, 0.056], [s * 0.078, 0.127, 0.074],
    ], [s * 0.050, 0.100, 0.055]));
    B.add('maskSteel', facet([
      [s * 0.086, 0.138, 0.062], [s * 0.089, 0.120, -0.030],
      [s * 0.083, -0.020, -0.020], [s * 0.081, 0.020, 0.060],
    ], [s * 0.030, 0.060, 0.010]));
    B.add('maskSteel', facet([
      [s * 0.081, 0.020, 0.060], [s * 0.083, -0.020, -0.020],
      [s * 0.060, -0.045, -0.010], [s * 0.060, 0.006, 0.052],
    ], [s * 0.030, -0.010, 0.020]));
  }

  // 5. Deeply recessed trapezoidal eye cavities (#08090B shadow interior) + dark organic eyes
  for (const s of [1, -1]) {
    const o = [
      [s * 0.027, 0.112, 0.101], [s * 0.073, 0.124, 0.086],
      [s * 0.070, 0.090, 0.084], [s * 0.031, 0.089, 0.099],
    ];
    const cc = [s * 0.050, 0.104, 0.092];
    const b = o.map((p) => [mix(p[0], s * 0.050, 0.22), mix(p[1], 0.104, 0.22), 0.054]);
    K.add('cavity', facet(b, [s * 0.050, 0.104, 0.160]));
    for (let i = 0; i < 4; i++) {
      const n = (i + 1) % 4;
      K.add('cavity', facet([o[i], o[n], b[n], b[i]], cc));
    }
    B.add('eyeOrganic', sph(0.0105, 16, 12), { position: [s * 0.050, 0.105, 0.062], scale: [1.32, 0.82, 0.50] });
  }

  // 6. Upper lip plate, recessed mouth slot (0.055 x 0.018) with 6 vertical steel grille bars
  B.add('maskSteel', paramSurface(6, 2, (u, v) => {
    const x = (u * 2 - 1) * 0.070;
    const y = mix(0.0355, 0.061, v);
    const z = 0.096 - 0.24 * x * x - 0.006 * Math.abs(u * 2 - 1) - (1 - v) * 0.004;
    return [x, y, z];
  }));

  {
    const x0 = -0.0275, x1 = 0.0275, y0 = 0.0165, y1 = 0.0345, zf = 0.092, zb = 0.070;
    const o = [[x0, y0, zf], [x1, y0, zf], [x1, y1, zf], [x0, y1, zf]];
    const b = [[x0, y0, zb], [x1, y0, zb], [x1, y1, zb], [x0, y1, zb]];
    K.add('cavity', facet(b, [0, 0.0255, 0.14]));
    for (let i = 0; i < 4; i++) {
      const n = (i + 1) % 4;
      K.add('cavity', facet([o[i], o[n], b[n], b[i]], [0, 0.0255, 0.086]));
    }
    for (const bx of [-0.02125, -0.01275, -0.00425, 0.00425, 0.01275, 0.02125]) {
      B.add('maskSteel', box(0.0036, 0.018, 0.012), { position: [bx, 0.0255, 0.084] });
    }
    // side mouth plates framing the slot
    for (const s of [1, -1]) {
      B.add('maskSteel', facet([
        [s * 0.0295, 0.011, 0.089], [s * 0.064, 0.008, 0.080],
        [s * 0.064, 0.041, 0.080], [s * 0.0295, 0.0345, 0.092],
      ], [s * 0.045, 0.025, 0.020]));
    }
    // lower lip band (bottom edge of the upper mask)
    B.add('maskSteel', facet([[-0.062, 0.002, 0.087], [0.062, 0.002, 0.087], [0.029, 0.0155, 0.094], [-0.029, 0.0155, 0.094]], [0, -0.01, 0.02]));
  }

  // 7. Hinged jaw seam (dark recessed line + hinge bosses) and separate chin guard
  B.add('cavity', box(0.118, 0.010, 0.010), { position: [0, -0.002, 0.074] });
  for (const s of [1, -1]) {
    B.add('maskSteel', cyl(0.0085, 0.0085, 0.014, 12), { position: [s * 0.061, -0.002, 0.050], rotation: [0, 0, HPI] });
    B.add('maskSteel', cyl(0.0042, 0.0042, 0.019, 10), { position: [s * 0.061, -0.002, 0.050], rotation: [0, 0, HPI] });
    B.add('maskSteel', facet([
      [s * 0.061, -0.005, 0.055], [s * 0.064, -0.006, -0.020],
      [s * 0.050, -0.044, -0.012], [s * 0.036, -0.050, 0.046],
    ], [s * 0.020, -0.020, 0.010]));
  }
  B.add('maskSteel', paramSurface(6, 3, (u, v) => {
    const uu = u * 2 - 1;
    const y = mix(-0.050, -0.007, v);
    const hw = mix(0.034, 0.061, Math.pow(v, 0.7));
    const zf = mix(0.078, 0.091, Math.pow(v, 0.75));
    const zs = mix(0.050, 0.058, v);
    const z = zs + (zf - zs) * (1 - Math.pow(Math.abs(uu), 1.5));
    return [uu * hw, y, z];
  }));
  B.add('maskSteel', facet([[-0.036, -0.050, 0.046], [0.036, -0.050, 0.046], [0.048, -0.046, -0.012], [-0.048, -0.046, -0.012]], [0, -0.020, 0.020]));

  // Mask meshes (hidden in 1P view, revealed in 3P). Shadow interiors go out rim-free.
  K.flush(rig, rig.groups.head, { name: 'DoomHeadShadow', zone: ZONE.HARD, hideFP: true, rim: false, bucket: 'head' });
  B.flush(rig, rig.groups.head, { name: 'DoomHead', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'head' });

  // 8. Heavy-weave forest-green cowl (tight over crown/cheeks, overhangs the steel brow)
  const C = createBatchSet(rig.materials);
  for (const g of buildHoodGeos()) C.add('hoodCloth', g, { position: [0, 0, 0] });
  C.flush(rig, rig.groups.head, { name: 'DoomHood', zone: ZONE.CLOTH, hideFP: true, rim: true, bucket: 'head' });
}
