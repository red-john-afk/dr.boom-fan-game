// 3d-shooter/src/character/spiderman_andrew.head.js
// Spider-Man — Andrew Garfield (TASM2) head: taller oval sculpted cranium (0.162 m W x 0.232 m H) with a
// narrow, sharply tapered jawline and pushed-forward chin, raised 3D gunmetal webbing radiating from the
// nose bridge, and oversized tear-drop lenses (0.078 m W x 0.052 m H per eye — nearly 2x Tom's area):
// rounded outer contour tapering sharply toward the nasal bridge, thin satin-black rim + white-silver mesh
// with clearcoat IBL sheen (wrapped onto the skull curvature).
// Head_Group local frame: origin at the Head bone joint (world Y 1.611 m at rest), +Y up, +Z front.
// Mask spans local y -0.053 .. +0.179 (world 1.558 .. 1.790 m).

import * as THREE from 'three';
import { ZONE, sstep } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import {
  webLatticeGeos, tearDropLensGeo, tearDropRimGeo, splitParam,
} from './spiderman_andrew.prims.js';

export const HEAD_Y0 = -0.053, HEAD_H = 0.232, HEAD_CY = 0.063, HEAD_RY = 0.116;

// Shared skull profile: fill / jaw taper / radii at parametric height v (0 chin .. 1 crown).
function headProfile(v) {
  const vv = Math.min(0.999, Math.max(0.001, v));
  const th = (1 - vv) * Math.PI;
  const fill = Math.pow(Math.max(0, Math.sin(th)), 0.70);
  const jaw = 0.64 + 0.36 * Math.pow(sstep(0.03, 0.50, vv), 0.85); // sharp taper to a narrow square jaw / chin
  return { vv, th, fill, jaw, rx: 0.081 * fill * jaw };
}

// Smooth taller-oval cranium surface: u around (0.5 = front +Z), v 0 bottom -> 1 crown.
export function andrewHeadSurface(u, v) {
  const psi = (u - 0.5) * Math.PI * 2;
  const { vv, th, fill, rx } = headProfile(v);
  const y = HEAD_CY + HEAD_RY * Math.cos(th);
  const cp = Math.cos(psi);
  const backFull = 1 + 0.085 * Math.max(0, -cp) * sstep(0.14, 0.60, vv);        // fuller occiput
  const frontFlat = 1 - 0.095 * Math.max(0, cp) * sstep(0.22, 0.88, vv);       // flatter facial plane
  const chinPush = 1 + 0.15 * Math.max(0, cp) * (1 - sstep(0.10, 0.44, vv));   // sharper jaw / chin projection
  const cheek = 1 + 0.035 * sstep(0.40, 0.62, vv) * (1 - sstep(0.66, 0.86, vv)) * Math.abs(Math.sin(psi));
  const rz = 0.094 * fill;
  const z = 0.003 + rz * (cp > 0 ? cp * frontFlat * chinPush : cp * backFull);
  return [rx * cheek * Math.sin(psi), y, z];
}

// Bend a flat lens/rim extrusion around the skull: lens-local +X = outer edge, -X = nasal tip.
// side s = +1 (character left, +X) / -1 (character right, -X).
function wrapLensToHead(geo, s, psiC, yCenter, baseZ) {
  const pos = geo.attributes.position;
  const R = 0.071;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
    const y = yCenter + ly;
    const v = (y - HEAD_Y0) / HEAD_H;
    const { vv, th, fill, rx } = headProfile(v);
    const psi = s * (psiC + lx / R);
    const cp = Math.cos(psi);
    const sp = Math.sin(psi);
    const backFull = 1 + 0.085 * Math.max(0, -cp) * sstep(0.14, 0.60, vv);
    const frontFlat = 1 - 0.095 * Math.max(0, cp) * sstep(0.22, 0.88, vv);
    const chinPush = 1 + 0.15 * Math.max(0, cp) * (1 - sstep(0.10, 0.44, vv));
    const cheek = 1 + 0.035 * sstep(0.40, 0.62, vv) * (1 - sstep(0.66, 0.86, vv)) * Math.abs(sp);
    const rz = 0.094 * fill;
    const zSurf = 0.003 + rz * (cp > 0 ? cp * frontFlat * chinPush : cp * backFull);
    pos.setXYZ(i, rx * cheek * sp, HEAD_CY + HEAD_RY * Math.cos(th), zSurf + baseZ + lz);
  }
  pos.needsUpdate = true;
  // The right-side wrap is a mirror (x = -rx * sin(psi)): flip triangle winding so FrontSide faces stay outward.
  if (s < 0) {
    const swapAttr = (attr, size) => {
      if (!attr) return;
      const a = attr.array;
      for (let i = 0; i + 2 < attr.count; i += 3) {
        for (let k = 0; k < size; k++) {
          const i1 = (i + 1) * size + k, i2 = (i + 2) * size + k;
          const t = a[i1]; a[i1] = a[i2]; a[i2] = t;
        }
      }
      attr.needsUpdate = true;
    };
    swapAttr(pos, 3);
    swapAttr(geo.attributes.uv, 2);
    geo.deleteAttribute('normal');
  }
  geo.computeVertexNormals();
  return geo;
}

// Lens layout constants shared with the audit / hitgroups commentary.
export const LENS_SPEC = Object.freeze({ w: 0.078, h: 0.052, psiC: 0.55, yCenter: 0.086 });

export function buildAndrewHead(rig) {
  const B = createBatchSet(rig.materials);

  // 1. Crimson cranium shell (basketball micro-dimple weave)
  B.add('suitCrimson', splitParam(48, 32, andrewHeadSurface, () => true).a);

  // 2. Physically extruded gunmetal mask webbing (TubeGeometry, 2.4 mm wide x 2.0 mm relief)
  const webGeos = webLatticeGeos(andrewHeadSurface, {
    u0: 0.5, v0: 0.50, ru: 0.43, rv: 0.38,
    rays: 13, rayPhase: 0, rayStart: 0.09, rayPts: 9,
    ringRs: [0.16, 0.30, 0.43, 0.56, 0.68], ringSteps: 44,
    uMin: 0.015, uMax: 0.985, vMin: 0.035, vMax: 0.955,
  });
  for (const g of webGeos) B.add('gunmetal', g);

  B.flush(rig, rig.groups.head, { name: 'AndrewHead', zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'head' });

  // 3. Oversized tear-drop lenses: thin satin-black rim + white-silver mesh with clearcoat IBL sheen.
  for (const s of [1, -1]) {
    const L = createBatchSet(rig.materials);
    const rim = wrapLensToHead(tearDropRimGeo(0.0865, 0.0605, 0.0775, 0.0515, 0.0030, 0.0006), s, LENS_SPEC.psiC, LENS_SPEC.yCenter, 0.0012);
    const lens = wrapLensToHead(tearDropLensGeo(0.078, 0.052, 0.0014, 0.0004), s, LENS_SPEC.psiC, LENS_SPEC.yCenter, 0.0008);
    L.add('lensRim', rim);
    L.add('lensWhite', lens);
    L.flush(rig, rig.groups.head, { name: `AndrewLens${s > 0 ? 'L' : 'R'}`, zone: ZONE.HARD, hideFP: true, rim: true, bucket: 'head' });
  }
}

// Kept for callers that want the raw head surface helper.
export { andrewHeadSurface as headSurface };
