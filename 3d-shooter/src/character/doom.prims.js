// 3d-shooter/src/character/doom.prims.js
// Doctor Doom shared geometry primitives, PBR/MAER material definitions and authoritative hitgroups.
// Units: 1 unit = 1.0 m, Y-up, +Z forward, ground Y = 0.00 m. Total height 1.88 m (H = 0.235 m, 8.0 H).

import * as THREE from 'three';
import { CAPSULE, HITGROUPS } from '../core/constants.js';
import { mix, sstep } from '../core/textures.js';

export const HPI = Math.PI / 2;
export const DOOM_HEIGHT = 1.88;
export const DOOM_EYE_RATIO = 0.889;

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 14, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const sph = (r, w = 16, h = 10, ps = 0, pl = Math.PI * 2, ts = 0, tl = Math.PI) => new THREE.SphereGeometry(r, w, h, ps, pl, ts, tl);
export const cap = (r, len, radial = 10, caps = 4) => new THREE.CapsuleGeometry(r, Math.max(0.002, len - 2 * r), caps, radial);
export const torus = (R, r, tub = 20, rad = 8, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, rad, tub, arc);
export const plane = (w, h) => new THREE.PlaneGeometry(w, h);
// Lathe profiles must be ordered bottom -> top for outward-facing normals.
export const lathe = (pts, seg = 20, phiStart = 0, phiLen = Math.PI * 2) =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg, phiStart, phiLen);

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}

export function extrude(shape, depth, bevel = 0.003) {
  return new THREE.ExtrudeGeometry(shape, {
    depth, steps: 1, curveSegments: 6,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2,
  });
}

export function roundedPlate(w, h, r, depth, bevel = 0.002) {
  return extrude(roundedRectShape(w, h, r), depth, bevel);
}

export function ringPlate(w, h, r, iw, ih, ir, depth, bevel = 0.002) {
  const s = roundedRectShape(w, h, r);
  const hole = roundedRectShape(iw, ih, ir);
  s.holes.push(new THREE.Path(hole.getPoints(8)));
  return extrude(s, depth, bevel);
}

export function extrudePoly(points, depth, bevel = 0.004) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  return extrude(shape, depth, bevel);
}

// Piecewise smooth interpolation through knots [[x, a, b, ...], ...] -> array of values.
export function table(knots, v) {
  const x = Math.max(0, Math.min(1, v));
  for (let i = 0; i < knots.length - 1; i++) {
    const k0 = knots[i], k1 = knots[i + 1];
    if (x <= k1[0] || i === knots.length - 2) {
      const t = Math.min(1, Math.max(0, (x - k0[0]) / (k1[0] - k0[0])));
      const s = t * t * (3 - 2 * t);
      const out = [];
      for (let k = 1; k < k0.length; k++) out.push(mix(k0[k], k1[k], s));
      return out;
    }
  }
  return knots[knots.length - 1].slice(1);
}

// ---------------------------------------------------------------------------
// Character bucket material definitions (MAER surfaces from core/textures.js)
// Mask: albedo ~#A6AEB6, metalness 0.92, roughness 0.28, brushed normal, crease AO.
// Hood #163A22 (r 0.88), tunic #1A4227 (r 0.85), armor #9BA3AB (m 0.90 r 0.30),
// belt #472B18 (r 0.62), gold #D4AF37 (m 0.95 r 0.24), brass #C8A232 (m 0.92).
// ---------------------------------------------------------------------------
export const DOOM_MATERIALS = {
  maskSteel: { bucket: 'character', surface: 'brushedSteel', tint: [0.46, 0.45, 0.44], metallicScale: 0.94, roughnessScale: 1.35, normalScale: 0.35, specMul: 0.045, uvScale: [1.8, 1.8] },
  plateSteel: { bucket: 'character', surface: 'brushedSteel', tint: [0.38, 0.41, 0.45], metallicScale: 0.92, roughnessScale: 1.45, normalScale: 0.30, specMul: 0.10, uvScale: [1.1, 1.1] },
  darkSteel: { bucket: 'character', surface: 'darkSteel', tint: [0.34, 0.37, 0.42], metallicScale: 0.9, roughnessScale: 1.35, normalScale: 0.6, specMul: 0.12, uvScale: [1.8, 1.8] },
  cavity: { bucket: 'character', surface: 'darkSteel', tint: [0.14, 0.15, 0.18], metallicScale: 0.12, roughnessScale: 2.4, normalScale: 0.5, doubleSide: true, uvScale: [2, 2] },
  eyeOrganic: { bucket: 'character', surface: 'eyeOrganic', tint: [0.17, 0.15, 0.12], emissiveColor: [1.0, 0.82, 0.55], emissiveGain: 0.10, uvScale: [3, 3], normalScale: 0.6 },
  hoodCloth: { bucket: 'character', surface: 'matteCloth', tint: [0.040, 0.170, 0.074], roughnessScale: 1.06, uvScale: [2.6, 2.6], doubleSide: true, normalScale: 1.15 },
  tunicCloth: { bucket: 'character', surface: 'diamondLinen', tint: [0.028, 0.130, 0.052], roughnessScale: 1.02, uvScale: [1.15, 1.15], doubleSide: true },
  leather: { bucket: 'character', surface: 'leatherGrain', tint: [0.38, 0.25, 0.15], roughnessScale: 1.12, uvScale: [2.2, 2.2] },
  gold: { bucket: 'character', surface: 'goldOrnament', tint: [0.92, 0.66, 0.20], metallicScale: 0.92, roughnessScale: 1.20, normalScale: 0.6, specMul: 0.22, uvScale: [2.2, 2.2] },
  brass: { bucket: 'character', surface: 'goldPlate', tint: [0.86, 0.60, 0.18], metallicScale: 0.90, roughnessScale: 1.20, normalScale: 0.6, specMul: 0.24, uvScale: [1.6, 1.6] },
  emerald: { bucket: 'character', surface: 'arcaneEmerald', tint: [0.9, 1.0, 0.92], emissiveColor: [0.017, 1.0, 0.145], emissiveGain: 3.5, uvScale: [1.6, 1.6], normalScale: 0.5 },
  // 3P test weapon prop (weapon shader bucket)
  gunMetal: { bucket: 'weapon', surface: 'darkSteel', tint: [0.36, 0.40, 0.47], normalScale: 0.6, specMul: 0.16, uvScale: [1.5, 1.5] },
  gunDark: { bucket: 'weapon', surface: 'darkSteel', tint: [0.20, 0.22, 0.27], normalScale: 0.6, specMul: 0.14, uvScale: [1.6, 1.6] },
  gunAccent: { bucket: 'weapon', surface: 'goldPlate', tint: [0.82, 0.62, 0.28], normalScale: 0.6, specMul: 0.20, uvScale: [1.2, 1.2] },
};

// ---------------------------------------------------------------------------
// Authoritative hitgroups for Doom's anatomy (independent of cloak / chain / hood overhang).
// HEAD matches the faceted steel mask capsule; CHEST_ARMS spans the 0.56 m pauldron line.
// ---------------------------------------------------------------------------
const _p = new THREE.Vector3();
export function doomHitgroups(rig, out = []) {
  out.length = 0;
  rig.root.getWorldPosition(_p);
  const px = _p.x, py = _p.y, pz = _p.z;
  const yaw = rig.getBodyYaw();
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const sy = 1 - (rig.crouchBlend || 0) * (1 - CAPSULE.crouchRatio);
  const toWorld = (lx, ly, lz, o) => { o.x = px + lx * c + lz * s; o.y = py + ly * sy; o.z = pz - lx * s + lz * c; return o; };
  const add = (group, ax, ay, az, bx, by, bz, r) => {
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    toWorld(ax, ay, az, a); toWorld(bx, by, bz, b);
    out.push({ group, a, b, r, mult: HITGROUPS[group].mult });
  };
  // HEAD: mask shell only (x +/-0.085, y 1.640..1.875 m) - hood overhang never absorbs shots.
  add('HEAD', 0, 1.745, 0, 0, 1.768, 0, 0.105);
  // CHEST_ARMS: broad imperial shoulders (span 0.58 m), y 1.25..1.63 m.
  add('CHEST_ARMS', 0, 1.540, 0, 0, 1.340, 0, 0.290);
  // STOMACH_PELVIS: belted waist / pelvis, y 0.82..1.25 m.
  add('STOMACH_PELVIS', 0, 1.055, 0, 0, 1.015, 0, 0.235);
  // LEGS: two armored leg capsules (left at +X, right at -X), y 0.015..0.82 m.
  add('LEGS', 0.112, 0.145, 0, 0.112, 0.690, 0, 0.125);
  add('LEGS', -0.112, 0.145, 0, -0.112, 0.690, 0, 0.125);
  return out;
}

// Hermite helper for hood front shaping (local re-export for the head module).
export { mix, sstep };
