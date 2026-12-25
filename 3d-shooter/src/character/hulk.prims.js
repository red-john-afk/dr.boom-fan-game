// 3d-shooter/src/character/hulk.prims.js
// Hulk (Bruce Banner) — Prompt 4: shared primitives, PBR/MAER material definitions, sculpting helpers
// (Gaussian muscle relief, parametric surfaces, raised TubeGeometry veins) and authoritative hitgroups.
// Units: 1 unit = 1.0 m, Y-up, +Z forward, ground Y = 0.00 m. Total height 2.50 m upright (2.25 m hunched).

import * as THREE from 'three';
import { CAPSULE, HITGROUPS } from '../core/constants.js';
import { mix, sstep, clamp01, clamp } from '../core/textures.js';

export const HPI = Math.PI / 2;
export const HULK_HEIGHT = 2.50;
export const HULK_HEAD_UNIT = HULK_HEIGHT / 8.5; // 0.2941 m (large head, ~8.5 H)
export const HULK_HIPS_Y = 0.53 * HULK_HEIGHT;   // 1.325 m

export const sph = (r, w = 16, h = 10, ps = 0, pl = Math.PI * 2, ts = 0, tl = Math.PI) => new THREE.SphereGeometry(r, w, h, ps, pl, ts, tl);
export const cap = (r, len, radial = 10, caps = 4) => new THREE.CapsuleGeometry(r, Math.max(0.002, len - 2 * r), caps, radial);
export const torus = (R, r, tub = 20, rad = 8, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, rad, tub, arc);
export const lathe = (pts, seg = 20) =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg);

export function extrude(shape, depth, bevel = 0.002) {
  return new THREE.ExtrudeGeometry(shape, {
    depth, steps: 1, curveSegments: 10,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2,
  });
}

export function extrudePoly(points, depth, bevel = 0.002) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  return extrude(shape, depth, bevel);
}

// Piecewise smooth interpolation through knots [[x, a, b, ...], ...] -> array of values.
export function table(knots, v) {
  const x = clamp(v, 0, 1);
  for (let i = 0; i < knots.length - 1; i++) {
    const k0 = knots[i], k1 = knots[i + 1];
    if (x <= k1[0] || i === knots.length - 2) {
      const t = clamp((x - k0[0]) / (k1[0] - k0[0]), 0, 1);
      const s = t * t * (3 - 2 * t);
      const out = [];
      for (let k = 1; k < k0.length; k++) out.push(mix(k0[k], k1[k], s));
      return out;
    }
  }
  return knots[knots.length - 1].slice(1);
}

// Smooth Gaussian bump in 2D (used for muscle-bundle relief on parametric skin surfaces).
export const gauss2 = (x, y, cx, cy, sx, sy) => Math.exp(-0.5 * (((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
// Wrapped-angle Gaussian (psi periodic).
export function gaussPsi(psi, c, s) {
  let d = psi - c;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return Math.exp(-0.5 * (d / s) ** 2);
}
// Gaussian along one axis.
export const gauss1 = (x, c, s) => Math.exp(-0.5 * ((x - c) / s) ** 2);

// ---------------------------------------------------------------------------
// Parametric surface helpers
// ---------------------------------------------------------------------------
export function surfacePointNormal(fn, u, v) {
  const d = 1e-3;
  const uu = Math.min(1 - d, Math.max(d, u));
  const vv = Math.min(1 - d, Math.max(d, v));
  const p = fn(uu, vv);
  const pu = fn(uu + d, vv);
  const pv = fn(uu, vv + d);
  const tu = new THREE.Vector3(pu[0] - p[0], pu[1] - p[1], pu[2] - p[2]);
  const tv = new THREE.Vector3(pv[0] - p[0], pv[1] - p[1], pv[2] - p[2]);
  let n = new THREE.Vector3().crossVectors(tu, tv);
  if (n.lengthSq() < 1e-14) n.set(0, 0, 1);
  n.normalize();
  return { p: new THREE.Vector3(p[0], p[1], p[2]), n, tu: tu.normalize(), tv: tv.normalize() };
}

// Build one quad-grid geometry from fn(u, v) -> [x, y, z] (u around, v up). UVs default to (u, v) scaled.
export function paramGrid(nu, nv, fn, opts = {}) {
  const cols = nu + 1, rows = nv + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const uvS = opts.uvScale ?? 1;
  for (let j = 0; j < rows; j++) {
    const v = j / nv;
    for (let i = 0; i < cols; i++) {
      const u = i / nu;
      const p = fn(u, v);
      const k = j * cols + i;
      pos[k * 3] = p[0]; pos[k * 3 + 1] = p[1]; pos[k * 3 + 2] = p[2];
      uv[k * 2] = (p[3] ?? u) * uvS; uv[k * 2 + 1] = (p[4] ?? v) * uvS;
    }
  }
  const idx = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      if (opts.flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Split a parametric quad grid into two geometries by a face-centre predicate (crisp regions).
export function splitParam(nu, nv, fn, test) {
  const cols = nu + 1;
  const P = new Array(cols * (nv + 1));
  const UV = new Array(cols * (nv + 1));
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      const p = fn(u, v);
      const k = j * cols + i;
      P[k] = p;
      UV[k] = [p[3] ?? u, p[4] ?? v];
    }
  }
  const pos = [[], []];
  const uvs = [[], []];
  const push = (bucket, k) => {
    pos[bucket].push(P[k][0], P[k][1], P[k][2]);
    uvs[bucket].push(UV[k][0], UV[k][1]);
  };
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      const cu = (i + 0.5) / nu, cv = (j + 0.5) / nv;
      const cen = [
        (P[a][0] + P[b][0] + P[c][0] + P[d][0]) / 4,
        (P[a][1] + P[b][1] + P[c][1] + P[d][1]) / 4,
        (P[a][2] + P[b][2] + P[c][2] + P[d][2]) / 4,
      ];
      const bucket = test(cu, cv, cen) ? 0 : 1;
      push(bucket, a); push(bucket, b); push(bucket, c);
      push(bucket, b); push(bucket, d); push(bucket, c);
    }
  }
  const mk = (arr, uvarr) => {
    if (!arr.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvarr), 2));
    g.computeVertexNormals();
    return g;
  };
  return { a: mk(pos[0], uvs[0]), b: mk(pos[1], uvs[1]) };
}

// ---------------------------------------------------------------------------
// Curved TubeGeometry helpers: raised veins and smooth muscle-cord tubes.
// ---------------------------------------------------------------------------
export function tube3D(points, opts = {}) {
  const pts = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  if (pts.length < 3) return null;
  const curve = new THREE.CatmullRomCurve3(pts, !!opts.closed, 'centripetal');
  const segs = opts.segs ?? Math.max(8, pts.length * 4);
  return new THREE.TubeGeometry(curve, segs, opts.radius ?? 0.008, opts.radial ?? 5, !!opts.closed);
}

// Smooth Catmull-Rom tube through explicit 3D control points (auto-samples the spline).
export function spline3D(ctrl, opts = {}) {
  const pts = ctrl.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  if (pts.length < 3) return null;
  const curve = new THREE.CatmullRomCurve3(pts, !!opts.closed, 'centripetal');
  const n = opts.segs ?? Math.max(10, pts.length * 6);
  return new THREE.TubeGeometry(curve, n, opts.radius ?? 0.009, opts.radial ?? 6, !!opts.closed);
}

// Raised vein branch on a parametric surface (uv polyline lifted off the skin).
export function veinOnSurface(fn, uvPts, opts = {}) {
  if (!uvPts || uvPts.length < 3) return null;
  const lift = opts.lift ?? 0.004;
  const pts = [];
  for (const uv of uvPts) {
    const sp = surfacePointNormal(fn, uv[0], uv[1]);
    pts.push(sp.p.addScaledVector(sp.n, lift));
  }
  return spline3D(pts, { radius: opts.radius ?? 0.0085, radial: opts.radial ?? 6, segs: opts.segs ?? Math.max(10, pts.length * 5), closed: opts.closed });
}

// Tapered capsule segment between two 3D points (fingers, toes, fist segments).
export function chainSegment(a, b, r, radial = 10, capSegs = 4) {
  const va = new THREE.Vector3(a[0], a[1], a[2]), vb = new THREE.Vector3(b[0], b[1], b[2]);
  const len = va.distanceTo(vb);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), capSegs, radial);
  const dir = vb.clone().sub(va).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const m = new THREE.Matrix4().compose(va.clone().add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return g;
}

// Tapered organic cord (muscle bundle) between two points: lathe teardrop oriented along a -> b.
export function cordBetween(a, b, rMax, opts = {}) {
  const steps = opts.steps ?? 10;
  const pts = [];
  const prof = opts.profile || [[0.02, 0.0], [0.55, 0.08], [0.92, 0.26], [1.0, 0.48], [0.86, 0.72], [0.5, 0.92], [0.02, 1.0]];
  for (const [pr, py] of prof) pts.push([pr * rMax, py]);
  const g = lathe(pts, opts.seg ?? 10);
  const va = new THREE.Vector3(a[0], a[1], a[2]), vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  dir.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const m = new THREE.Matrix4().compose(va.clone(), q, new THREE.Vector3(1, len, 1));
  g.applyMatrix4(m);
  return g;
}

// Lathe clump (hair spikes): teardrop profile along +Y, rotated by quaternion and placed at pos.
export const HAIR_CLUMP = Object.freeze([[0.015, 0.0], [0.055, 0.05], [0.90, 0.24], [1.0, 0.46], [0.82, 0.70], [0.44, 0.90], [0.02, 1.0]]);
export function hairClump(base, tip, rMax, bend = null, seg = 8) {
  // Bezier-ish spine from base to tip with optional sideways bow (bend = midpoint offset [x,y,z]).
  const b = new THREE.Vector3(base[0], base[1], base[2]);
  const t = new THREE.Vector3(tip[0], tip[1], tip[2]);
  const mid = bend ? b.clone().lerp(t, 0.5).add(new THREE.Vector3(bend[0], bend[1], bend[2])) : null;
  const n = 7;
  const pos = [];
  const uv = [];
  const idx = [];
  const cols = seg + 1;
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const spine = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    let p;
    if (mid) {
      // quadratic bezier
      const u = 1 - s;
      p = b.clone().multiplyScalar(u * u).addScaledVector(mid, 2 * u * s).addScaledVector(t, s * s);
      const tan = mid.clone().sub(b).multiplyScalar(2 * (1 - s)).addScaledVector(t.clone().sub(mid), 2 * s).normalize();
      spine.push({ p, tan });
    } else {
      const tan = t.clone().sub(b).normalize();
      spine.push({ p: b.clone().lerp(t, s), tan });
    }
  }
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    // teardrop radius profile
    const prof = [[0, 0.24], [0.10, 0.60], [0.24, 0.88], [0.44, 1.0], [0.68, 0.76], [0.86, 0.38], [1.0, 0.02]];
    let rad = 0.03;
    for (let k = 0; k < prof.length - 1; k++) {
      if (s <= prof[k + 1][0] || k === prof.length - 2) {
        const tt = clamp((s - prof[k][0]) / (prof[k + 1][0] - prof[k][0]), 0, 1);
        rad = mix(prof[k][1], prof[k + 1][1], tt * tt * (3 - 2 * tt));
        break;
      }
    }
    rad *= rMax;
    q.setFromUnitVectors(up, spine[i].tan);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    for (let j = 0; j < cols; j++) {
      const a = (j / seg) * Math.PI * 2;
      // lens-shaped cross-section (1.0 wide x 0.54 thick) so clumps read as flattened locks, not round pods.
      const p = spine[i].p.clone().addScaledVector(right, Math.cos(a) * rad).addScaledVector(fwd, Math.sin(a) * rad * 0.54);
      pos.push(p.x, p.y, p.z);
      uv.push(j / seg, s);
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * cols + j, bk = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, bk, bk, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Character bucket material definitions (MAER surfaces from core/textures.js).
// Hulk skin: dedicated Skin LUT + vertex-color mask, olive-jade base #4B7B3B (linear tint ~[0.24, 0.86, 0.20]),
// deep crease AO #345728 from the striated-muscle MAER.G, warm Half-Lambert scatter #689C50 via the skin wax term.
// metalness 0.0, roughness 0.48 (subtle sweat sheen on brow / deltoids via skinSheen with a small clearcoat lobe).
// ---------------------------------------------------------------------------
export const HULK_MATERIALS = {
  skin: { bucket: 'character', surface: 'striatedMuscle', tint: [0.115, 0.325, 0.075], metallicScale: 0.0, roughnessScale: 1.0, normalScale: 0.30, specMul: 0.42, skinMode: true, waxGain: 0.72, uvScale: [1.25, 1.25] },
  skinSheen: { bucket: 'character', surface: 'striatedMuscle', tint: [0.125, 0.345, 0.080], metallicScale: 0.0, roughnessScale: 0.76, normalScale: 0.28, specMul: 0.95, skinMode: true, waxGain: 0.80, clearcoat: 0.24, uvScale: [1.3, 1.3] },
  skinCrease: { bucket: 'character', surface: 'striatedMuscle', tint: [0.045, 0.140, 0.038], metallicScale: 0.0, roughnessScale: 1.12, normalScale: 0.22, specMul: 0.25, skinMode: true, waxGain: 0.45, uvScale: [2.4, 2.4] },
  skinVein: { bucket: 'character', surface: 'striatedMuscle', tint: [0.090, 0.370, 0.105], metallicScale: 0.0, roughnessScale: 0.78, normalScale: 0.16, specMul: 0.90, skinMode: true, waxGain: 0.62, uvScale: [1.0, 1.0] },
  shortsPurple: { bucket: 'character', surface: 'matteCloth', tint: [0.30, 0.15, 0.48], metallicScale: 0.1, roughnessScale: 0.98, normalScale: 1.15, specMul: 0.38, uvScale: [2.4, 2.4] },
  shortsRag: { bucket: 'character', surface: 'matteCloth', tint: [0.235, 0.115, 0.385], metallicScale: 0.1, roughnessScale: 1.02, normalScale: 1.15, specMul: 0.30, uvScale: [3.2, 3.2], doubleSide: true },
  hair: { bucket: 'character', surface: 'coarseHair', tint: [0.010, 0.011, 0.010], metallicScale: 0.1, roughnessScale: 1.0, normalScale: 1.0, specMul: 0.10, uvScale: [2.6, 2.6] },
  teeth: { bucket: 'character', surface: 'panelSuit', tint: [1.75, 1.66, 1.38], metallicScale: 0.05, roughnessScale: 0.72, normalScale: 0.25, specMul: 0.75, uvScale: [4.0, 4.0] },
  mouthDark: { bucket: 'character', surface: 'matteCloth', tint: [0.035, 0.026, 0.024], metallicScale: 0.05, roughnessScale: 1.2, normalScale: 0.6, specMul: 0.12, uvScale: [3.0, 3.0] },
  eyeSocket: { bucket: 'character', surface: 'leatherGrain', tint: [0.020, 0.026, 0.018], metallicScale: 0.05, roughnessScale: 1.15, normalScale: 0.6, specMul: 0.18, uvScale: [4.0, 4.0] },
  eye: { bucket: 'character', surface: 'eyeOrganic', tint: [0.62, 0.72, 0.56], metallicScale: 0.05, roughnessScale: 0.8, normalScale: 0.3, specMul: 0.7, emissiveColor: [0.42, 0.86, 0.36], emissiveGain: 0.22, uvScale: [1.0, 1.0] },
};

// ---------------------------------------------------------------------------
// Authoritative hitgroups for the 2.50 m colossus. Two selectable sets:
//   CANON_BOSS      (default) — true hunched bulk: 0.56 m radius chest, 0.24 m boulder shoulders, pillar legs.
//   NORMALIZED_COMP — competitive-normalized tactical capsule scaled to 2.50 m (same ratios as other heroes).
// ---------------------------------------------------------------------------
const _p = new THREE.Vector3();
export function hulkHitgroups(rig, out = []) {
  out.length = 0;
  rig.root.getWorldPosition(_p);
  const px = _p.x, py = _p.y, pz = _p.z;
  const yaw = rig.getBodyYaw();
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const mode = rig.hitboxMode === 'NORMALIZED_COMP' ? 'NORMALIZED_COMP' : 'CANON_BOSS';
  const sy = 1 - (rig.crouchBlend || 0) * (1 - CAPSULE.crouchRatio);
  // Hunch lowers the whole upper body; hitboxes follow the current posture (1 = hunched, 0 = upright).
  const hunch = mode === 'CANON_BOSS' ? clamp01(rig.postureHunch ?? 1) : 0;
  const toWorld = (lx, ly, lz, o) => { o.x = px + lx * c + lz * s; o.y = py + ly * sy - hunch * 0.05; o.z = pz - lx * s + lz * c; return o; };
  const add = (group, ax, ay, az, bx, by, bz, r) => {
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    toWorld(ax, ay, az, a); toWorld(bx, by, bz, b);
    out.push({ group, a, b, r, mult: HITGROUPS[group].mult });
  };
  if (mode === 'CANON_BOSS') {
    // 7 volumes (fits the 8-slot hitgroup debug overlay)
    add('HEAD', 0, 2.315, 0.015, 0, 2.435, 0.015, 0.165);                 // heavy square head
    add('CHEST_ARMS', 0, 1.86, 0, 0, 2.16, 0, 0.56);                        // colossal barrel chest
    add('CHEST_ARMS', 0.50, 1.99, 0, 0.50, 2.08, 0, 0.25);                  // left boulder shoulder / arm
    add('CHEST_ARMS', -0.50, 1.99, 0, -0.50, 2.08, 0, 0.25);                // right boulder shoulder / arm
    add('STOMACH_PELVIS', 0, 1.12, 0, 0, 1.56, 0, 0.45);                    // abs / pelvis
    add('LEGS', 0.205, 0.16, 0, 0.205, 1.26, 0, 0.245);                     // left pillar leg
    add('LEGS', -0.205, 0.16, 0, -0.205, 1.26, 0, 0.245);                   // right pillar leg
  } else {
    // Competitive-normalized: tactical capsule scaled to 2.50 m (k = H / 1.8), 5 volumes like every other hero.
    const H = 2.5, k = H / 1.8;
    add('HEAD', 0, 0.862 * H, 0, 0, 0.928 * H, 0, 0.132 * k);
    add('CHEST_ARMS', 0, 0.60 * H, 0, 0, 0.795 * H, 0, 0.295 * k);
    add('STOMACH_PELVIS', 0, 0.37 * H, 0, 0, 0.55 * H, 0, 0.24 * k);
    add('LEGS', 0.062 * H, 0.05 * H, 0, 0.062 * H, 0.40 * H, 0, 0.115 * k);
    add('LEGS', -0.062 * H, 0.05 * H, 0, -0.062 * H, 0.40 * H, 0, 0.115 * k);
  }
  return out;
}

export { mix, sstep, clamp01, clamp };
