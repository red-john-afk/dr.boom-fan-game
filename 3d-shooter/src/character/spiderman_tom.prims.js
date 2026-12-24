// 3d-shooter/src/character/spiderman_tom.prims.js
// Spider-Man (Tom Holland / MCU integrated suit) shared primitives, PBR/MAER material definitions,
// flush-printed webbing helpers and authoritative hitgroups.
// Units: 1 unit = 1.0 m, Y-up, +Z forward, ground Y = 0.00 m. Total height 1.73 m (7.5 H, 1 H = 0.2307 m).

import * as THREE from 'three';
import { CAPSULE, HITGROUPS } from '../core/constants.js';
import { mix, sstep, clamp01 } from '../core/textures.js';

export const HPI = Math.PI / 2;
export const SPIDER_HEIGHT = 1.73;
export const SPIDER_HEAD_UNIT = SPIDER_HEIGHT / 7.5; // 0.2307 m

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 14, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const sph = (r, w = 16, h = 10, ps = 0, pl = Math.PI * 2, ts = 0, tl = Math.PI) => new THREE.SphereGeometry(r, w, h, ps, pl, ts, tl);
export const cap = (r, len, radial = 10, caps = 4) => new THREE.CapsuleGeometry(r, Math.max(0.002, len - 2 * r), caps, radial);
export const torus = (R, r, tub = 20, rad = 8, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, rad, tub, arc);
export const plane = (w, h) => new THREE.PlaneGeometry(w, h);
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

export function extrude(shape, depth, bevel = 0.0012) {
  return new THREE.ExtrudeGeometry(shape, {
    depth, steps: 1, curveSegments: 10,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2,
  });
}

export function extrudePoly(points, depth, bevel = 0.0012) {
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
// Surface helpers
// ---------------------------------------------------------------------------

// Point + outward normal of a parametric surface fn(u, v) -> [x, y, z].
export function surfacePointNormal(fn, u, v) {
  const d = 1e-3;
  const uu = Math.min(1 - d, Math.max(d, u));
  const vv = Math.min(1 - d, Math.max(d, v));
  const p = fn(uu, vv);
  const pu = fn(uu + d, vv);
  const pv = fn(uu, vv + d);
  const tu = new THREE.Vector3(pu[0] - p[0], pu[1] - p[1], pu[2] - p[2]);
  const tv = new THREE.Vector3(pv[0] - p[0], pv[1] - p[1], pv[2] - p[2]);
  const n = new THREE.Vector3().crossVectors(tu, tv).normalize();
  return { p: new THREE.Vector3(p[0], p[1], p[2]), n, tu: tu.normalize(), tv: tv.normalize() };
}

// Split a parametric quad grid into two geometries by a face-centre predicate (crisp colour blocking).
// Returns { a, b }; a geometry is null when no face landed in that bucket.
export function splitParam(nu, nv, fn, test, opts = {}) {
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

// Flush printed web lines: flat ribbon strips riding ON a parametric surface (lift <= 0.3 mm relief).
// curves: [{ at(t) -> [u, v], n? }]. Returns an array of BufferGeometry in surface space.
export function stripsOnSurface(fn, curves, opts = {}) {
  const width = opts.width ?? 0.0018;
  const lift = opts.lift ?? 0.0004;
  const geos = [];
  for (const c of curves) {
    const n = c.n ?? 18;
    const pts = [], nrms = [];
    for (let i = 0; i <= n; i++) {
      const uv = c.at(i / n);
      const { p, n: nr } = surfacePointNormal(fn, uv[0], uv[1]);
      pts.push(p.addScaledVector(nr, lift));
      nrms.push(nr);
    }
    const pos = [], uv = [];
    const vert = [];
    for (let i = 0; i <= n; i++) {
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(n, i + 1)];
      const tan = next.clone().sub(prev);
      if (tan.lengthSq() < 1e-12) tan.set(0, 1, 0);
      tan.normalize();
      const side = new THREE.Vector3().crossVectors(nrms[i], tan).normalize().multiplyScalar(width * 0.5);
      vert.push({ a: pts[i].clone().add(side), b: pts[i].clone().sub(side) });
    }
    for (let i = 0; i < n; i++) {
      const v0 = vert[i], v1 = vert[i + 1];
      const t0 = i / n, t1 = (i + 1) / n;
      const tri = [
        [v0.a, 0, t0], [v0.b, 1, t0], [v1.a, 0, t1],
        [v0.b, 1, t0], [v1.b, 1, t1], [v1.a, 0, t1],
      ];
      for (const [p, s, t] of tri) {
        pos.push(p.x, p.y, p.z);
        uv.push(s, t * 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.computeVertexNormals();
    geos.push(g);
  }
  return geos;
}

// Raised structural seam piping (2 mm diameter tube) following a curve on a parametric surface.
export function seamTube(fn, at, radius = 0.001, segs = 24, lift = 0.0006) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const uv = at(i / segs);
    const { p, n } = surfacePointNormal(fn, uv[0], uv[1]);
    pts.push(p.addScaledVector(n, lift));
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);
  return new THREE.TubeGeometry(curve, Math.max(8, Math.round(segs * 1.5)), radius, 6, false);
}

// Straight crisp bar between two 2D points (spider emblem legs / tech angles).
export function barGeo(x1, y1, x2, y2, w, thick) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const g = new THREE.BoxGeometry(len, w, thick);
  g.rotateZ(Math.atan2(dy, dx));
  g.translate((x1 + x2) / 2, (y1 + y2) / 2, 0);
  return g;
}

// Almond (lens) 2D shape: pointed inner / outer corners, arched top, flatter bottom.
export function almondShape(w, h) {
  const s = new THREE.Shape();
  const x = w / 2, y = h / 2;
  s.moveTo(-x, 0);
  s.quadraticCurveTo(-x * 0.52, y * 1.10, 0, y);
  s.quadraticCurveTo(x * 0.52, y * 1.10, x, 0);
  s.quadraticCurveTo(x * 0.55, -y * 1.04, 0, -y * 0.90);
  s.quadraticCurveTo(-x * 0.55, -y * 1.04, -x, 0);
  return s;
}

// Tapered shutter blade prism (trapezoid in XY, thin along Z, centred on the origin).
export function bladeGeo(wBottom, wTop, h, depth = 0.0010) {
  const g = extrudePoly([[-wBottom / 2, -h / 2], [wBottom / 2, -h / 2], [wTop / 2, h / 2], [-wTop / 2, h / 2]], depth, 0);
  g.translate(0, 0, -depth / 2);
  return g;
}

export function almondGeo(w, h, depth, bevel = 0.0004) {
  return extrude(almondShape(w, h), depth, bevel);
}

export function almondRingGeo(wOuter, hOuter, wInner, hInner, depth, bevel = 0.0006) {
  const shape = almondShape(wOuter, hOuter);
  shape.holes.push(new THREE.Path(almondShape(wInner, hInner).getPoints(12)));
  return extrude(shape, depth, bevel);
}

// Spider emblem (front: sharp tech angles, back: rounded octagonal). Returns 2D XY geometries facing +Z.
export function spiderEmblemGeos(w, h, opts = {}) {
  const thick = opts.thick ?? 0.0035;
  const legW = opts.legW ?? 0.0055;
  const round = !!opts.round;
  const sx = w / 0.112, sy = h / 0.170;
  const P = (x, y) => [x * sx, y * sy];
  const out = [];
  const body = round
    ? [[0, 0.060], [-0.017, 0.048], [-0.021, 0.026], [-0.031, 0.008], [-0.026, -0.028], [-0.014, -0.056], [0, -0.068],
       [0.014, -0.056], [0.026, -0.028], [0.031, 0.008], [0.021, 0.026], [0.017, 0.048]]
    : [[0, 0.066], [-0.010, 0.054], [-0.019, 0.038], [-0.024, 0.018], [-0.017, -0.002], [-0.019, -0.028], [-0.010, -0.054], [0, -0.066],
       [0.010, -0.054], [0.019, -0.028], [0.017, -0.002], [0.024, 0.018], [0.019, 0.038], [0.010, 0.054]];
  out.push(extrudePoly(body.map((p) => P(p[0], p[1])), thick, 0.0010));
  out.push(extrudePoly([[0, 0.082], [-0.012, 0.072], [-0.014, 0.058], [0, 0.050], [0.014, 0.058], [0.012, 0.072]].map((p) => P(p[0], p[1])), thick, 0.0010));
  const legs = [
    [0.014, 0.044, 0.040, 0.068, 0.052, 0.094],
    [0.018, 0.024, 0.048, 0.032, 0.056, 0.056],
    [0.018, 0.002, 0.046, -0.008, 0.054, -0.032],
    [0.014, -0.022, 0.036, -0.048, 0.040, -0.076],
  ];
  for (const s of [1, -1]) {
    for (const L of legs) {
      const a = P(s * L[0], L[1]), b = P(s * L[2], L[3]), c = P(s * L[4], L[5]);
      out.push(barGeo(a[0], a[1], b[0], b[1], legW, thick));
      out.push(barGeo(b[0], b[1], c[0], c[1], legW * 0.86, thick));
    }
  }
  // re-centre the silhouette on the origin
  const shift = -0.009 * sy;
  for (const g of out) g.translate(0, shift, 0);
  return out;
}

// ---------------------------------------------------------------------------
// Character bucket material definitions.
// Suit fabric: micro-hexagonal athletic weave, metalness 0.04, roughness 0.56.
// Crimson #C81D25 on head / chest / shoulders / gloves / belt / boots.
// Navy-royal #13294B on side ribs, lower torso, inner arms, thighs.
// Flush black web lines #14161B, 2 mm black seam piping #0F1115.
// ---------------------------------------------------------------------------
export const SPIDER_MATERIALS = {
  suitRed: { bucket: 'character', surface: 'microHexWeave', tint: [1.55, 0.055, 0.075], metallicScale: 0.5, roughnessScale: 1.30, normalScale: 0.72, specMul: 0.34, uvScale: [3.2, 3.2] },
  suitBlue: { bucket: 'character', surface: 'microHexWeave', tint: [0.030, 0.095, 0.280], metallicScale: 0.5, roughnessScale: 1.30, normalScale: 0.72, specMul: 0.34, uvScale: [3.2, 3.2] },
  suitBlack: { bucket: 'character', surface: 'microHexWeave', tint: [0.020, 0.022, 0.030], metallicScale: 0.4, roughnessScale: 1.10, normalScale: 0.55, specMul: 0.30, uvScale: [4.0, 4.0] },
  bezelBlack: { bucket: 'character', surface: 'microHexWeave', tint: [0.013, 0.015, 0.019], metallicScale: 0.2, roughnessScale: 0.76, normalScale: 0.35, specMul: 0.22, uvScale: [3.0, 3.0] },
  shutterBlack: { bucket: 'character', surface: 'darkSteel', tint: [0.019, 0.021, 0.025], metallicScale: 0.25, roughnessScale: 0.90, normalScale: 0.30, specMul: 0.16, uvScale: [2.0, 2.0] },
  lensWhite: { bucket: 'character', surface: 'panelSuit', tint: [4.0, 4.1, 4.2], metallicScale: 0.10, roughnessScale: 0.43, normalScale: 0.25, specMul: 0.30, uvScale: [2.0, 2.0] },
  gunmetal: { bucket: 'character', surface: 'brushedSteel', tint: [0.070, 0.075, 0.090], metallicScale: 0.90, roughnessScale: 1.07, normalScale: 0.55, specMul: 0.16, uvScale: [2.0, 2.0] },
  emblemRed: { bucket: 'character', surface: 'microHexWeave', tint: [2.10, 0.10, 0.12], metallicScale: 0.5, roughnessScale: 1.10, normalScale: 0.60, specMul: 0.45, uvScale: [3.0, 3.0] },
  // 3P test weapon prop (weapon shader bucket)
  gunMetal: { bucket: 'weapon', surface: 'darkSteel', tint: [0.36, 0.40, 0.47], normalScale: 0.6, specMul: 0.16, uvScale: [1.5, 1.5] },
  gunDark: { bucket: 'weapon', surface: 'darkSteel', tint: [0.20, 0.22, 0.27], normalScale: 0.6, specMul: 0.14, uvScale: [1.6, 1.6] },
  gunAccent: { bucket: 'weapon', surface: 'goldPlate', tint: [0.82, 0.62, 0.28], normalScale: 0.6, specMul: 0.20, uvScale: [1.2, 1.2] },
};

// ---------------------------------------------------------------------------
// Authoritative hitgroups for a compact 1.73 m gymnast frame (independent of the suit panels).
// ---------------------------------------------------------------------------
const _p = new THREE.Vector3();
export function spiderHitgroups(rig, out = []) {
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
  // HEAD: mask cranium only (0.165 x 0.22 m shell, y 1.50..1.73 m).
  add('HEAD', 0, 1.600, 0, 0, 1.640, 0, 0.100);
  // CHEST_ARMS: compact deltoid line, y 1.14..1.48 m.
  add('CHEST_ARMS', 0, 1.430, 0, 0, 1.240, 0, 0.235);
  // STOMACH_PELVIS: narrow 0.27 m waist / pelvis, y 0.80..1.16 m.
  add('STOMACH_PELVIS', 0, 1.080, 0, 0, 0.950, 0, 0.190);
  // LEGS: two springy athletic leg capsules (left at +X, right at -X).
  add('LEGS', 0.098, 0.130, 0, 0.098, 0.640, 0, 0.105);
  add('LEGS', -0.098, 0.130, 0, -0.098, 0.640, 0, 0.105);
  return out;
}

export { mix, sstep, clamp01 };
