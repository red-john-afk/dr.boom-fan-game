// 3d-shooter/src/character/spiderman_andrew.prims.js
// Spider-Man — Andrew Garfield (The Amazing Spider-Man 2 suit): shared primitives, PBR/MAER material
// definitions, physically extruded 3D webbing helpers (TubeGeometry) and authoritative hitgroups.
// Units: 1 unit = 1.0 m, Y-up, +Z forward, ground Y = 0.00 m. Total height 1.79 m (7.8 H, 1 H = 0.2295 m).

import * as THREE from 'three';
import { CAPSULE, HITGROUPS } from '../core/constants.js';
import { mix, sstep, clamp01 } from '../core/textures.js';

export const HPI = Math.PI / 2;
export const ANDREW_HEIGHT = 1.79;
export const ANDREW_HEAD_UNIT = ANDREW_HEIGHT / 7.8; // 0.22949 m
export const ANDREW_HIPS_Y = 0.53 * ANDREW_HEIGHT;   // 0.9487 m

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 14, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const sph = (r, w = 16, h = 10, ps = 0, pl = Math.PI * 2, ts = 0, tl = Math.PI) => new THREE.SphereGeometry(r, w, h, ps, pl, ts, tl);
export const cap = (r, len, radial = 10, caps = 4) => new THREE.CapsuleGeometry(r, Math.max(0.002, len - 2 * r), caps, radial);
export const torus = (R, r, tub = 20, rad = 8, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, rad, tub, arc);
export const lathe = (pts, seg = 20) =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg);

export function extrude(shape, depth, bevel = 0.0008) {
  return new THREE.ExtrudeGeometry(shape, {
    depth, steps: 1, curveSegments: 10,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2,
  });
}

export function extrudePoly(points, depth, bevel = 0.0008) {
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
  const n = new THREE.Vector3().crossVectors(tu, tv).normalize();
  return { p: new THREE.Vector3(p[0], p[1], p[2]), n, tu: tu.normalize(), tv: tv.normalize() };
}

// Split a parametric quad grid into two geometries by a face-centre predicate (crisp colour blocking).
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
// Physically extruded 3D webbing: spline TubeGeometry, 2.4 mm wide x 2.0 mm tall relief.
// radius 0.0012 m (2.4 mm wide), centre lifted 0.0008 m -> outer crest sits 2.0 mm above the fabric.
// ---------------------------------------------------------------------------
export const WEB = Object.freeze({ radius: 0.0012, lift: 0.0008, radial: 4 });

export function tube3D(points, opts = {}) {
  const pts = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  if (pts.length < 3) return null;
  const curve = new THREE.CatmullRomCurve3(pts, !!opts.closed, 'centripetal');
  const segs = opts.segs ?? 16;
  return new THREE.TubeGeometry(curve, segs, opts.radius ?? WEB.radius, opts.radial ?? WEB.radial, !!opts.closed);
}

export function tubeFromUVPoints(fn, uvPts, opts = {}) {
  if (!uvPts || uvPts.length < 3) return null;
  const lift = opts.lift ?? WEB.lift;
  const closed = !!opts.closed;
  const pts = [];
  for (let i = 0; i < uvPts.length; i++) {
    const uv = uvPts[i];
    const sp = surfacePointNormal(fn, uv[0], uv[1]);
    pts.push(sp.p.addScaledVector(sp.n, lift));
  }
  const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  const segs = Math.max(closed ? 8 : 4, Math.min(36, Math.round(uvPts.length * (opts.segMul ?? 1))));
  return new THREE.TubeGeometry(curve, segs, opts.radius ?? WEB.radius, opts.radial ?? WEB.radial, closed);
}

// Ring perpendicular to an axis around an explicit 3D centre.
export function ring3D(center, axis, radius, opts = {}) {
  const n = new THREE.Vector3(axis[0], axis[1], axis[2]).normalize();
  const up = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const a = new THREE.Vector3().crossVectors(up, n).normalize();
  const b = new THREE.Vector3().crossVectors(n, a).normalize();
  const c = new THREE.Vector3(center[0], center[1], center[2]);
  const count = opts.pts ?? 16;
  const pts = [];
  for (let i = 0; i < count; i++) {
    const th = (i / count) * Math.PI * 2;
    pts.push(c.clone().addScaledVector(a, Math.cos(th) * radius).addScaledVector(b, Math.sin(th) * radius));
  }
  return tube3D(pts, { ...opts, closed: true, segs: opts.segs ?? 22 });
}

// Radial + concentric web lattice on a parametric surface with UV bounds (rays + clipped ring arcs).
export function webLatticeGeos(fn, cfg = {}) {
  const geos = [];
  const tube = { radius: cfg.radius ?? WEB.radius, lift: cfg.lift ?? WEB.lift, radial: cfg.radial ?? WEB.radial };
  const u0 = cfg.u0 ?? 0.5, v0 = cfg.v0 ?? 0.5;
  const ru = cfg.ru ?? 0.3, rv = cfg.rv ?? 0.25;
  const uMin = cfg.uMin ?? 0.01, uMax = cfg.uMax ?? 0.99;
  const vMin = cfg.vMin ?? 0.01, vMax = cfg.vMax ?? 0.99;
  const rays = cfg.rays ?? 12, rayPhase = cfg.rayPhase ?? 0, rayStart = cfg.rayStart ?? 0.08;
  const inB = (u, v) => u > uMin && u < uMax && v > vMin && v < vMax;
  const lim = (d, from, lo, hi) => (d > 1e-6 ? (hi - from) / d : d < -1e-6 ? (lo - from) / d : 1e9);

  for (let k = 0; k < rays; k++) {
    const a = rayPhase + (k / rays) * Math.PI * 2;
    const dx = Math.sin(a), dy = Math.cos(a);
    const tMax = Math.min(lim(dx * ru, u0, uMin, uMax), lim(dy * rv, v0, vMin, vMax));
    if (tMax <= rayStart + 0.04) continue;
    const n = cfg.rayPts ?? 9;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const r = rayStart + (tMax - rayStart) * (i / n);
      pts.push([
        Math.min(uMax, Math.max(uMin, u0 + dx * r * ru)),
        Math.min(vMax, Math.max(vMin, v0 + dy * r * rv)),
      ]);
    }
    geos.push(tubeFromUVPoints(fn, pts, tube));
  }

  const ringRs = cfg.ringRs ?? [0.2, 0.4, 0.6, 0.8];
  const ringSteps = cfg.ringSteps ?? 44;
  for (const r of ringRs) {
    const samples = [];
    let allIn = true;
    for (let i = 0; i < ringSteps; i++) {
      const a = (i / ringSteps) * Math.PI * 2;
      const u = u0 + Math.cos(a) * r * ru, v = v0 + Math.sin(a) * r * rv;
      const inside = inB(u, v);
      if (!inside) allIn = false;
      samples.push({ u, v, inside });
    }
    if (allIn) {
      geos.push(tubeFromUVPoints(fn, samples.map((s) => [s.u, s.v]), { ...tube, closed: true, segMul: ringSteps / 24 }));
      continue;
    }
    let run = [];
    const flush = () => {
      if (run.length >= 4) geos.push(tubeFromUVPoints(fn, run.slice(), tube));
      run = [];
    };
    for (let i = 0; i < ringSteps; i++) {
      if (samples[i].inside) run.push([samples[i].u, samples[i].v]); else flush();
    }
    flush();
  }
  return geos.filter(Boolean);
}

// Limb web: arcs across the outer sleeve (rings) + longitudinal rays. psi convention: 0 = front (+Z), +psi toward +X.
export function limbWebTubes(fn, cfg = {}) {
  const geos = [];
  const tube = { radius: cfg.radius ?? WEB.radius, lift: cfg.lift ?? WEB.lift, radial: cfg.radial ?? WEB.radial };
  const uAt = (psi) => 0.5 + psi / (Math.PI * 2);
  const pc = cfg.psiCenter ?? 0, halfArc = cfg.halfArc ?? 1.0;
  for (const v of cfg.rings ?? []) {
    const pts = [];
    const n = cfg.ringPts ?? 12;
    for (let i = 0; i <= n; i++) pts.push([uAt(pc + (-halfArc + 2 * halfArc * (i / n))), v]);
    geos.push(tubeFromUVPoints(fn, pts, tube));
  }
  for (const off of cfg.rays ?? []) {
    const v0 = cfg.rayV0 ?? 0.14, v1 = cfg.rayV1 ?? 0.94;
    const n = cfg.rayPts ?? 8;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const bulge = 0.72 + 0.28 * Math.sin(t * Math.PI);
      pts.push([uAt(pc + off * bulge), mix(v0, v1, t)]);
    }
    geos.push(tubeFromUVPoints(fn, pts, tube));
  }
  return geos.filter(Boolean);
}

// Full circle ring tube around a limb surface at parametric height v.
export function limbRingTube(fn, v, phiCount = 22, opts = {}) {
  const pts = [];
  for (let i = 0; i < phiCount; i++) pts.push([i / phiCount, v]);
  return tubeFromUVPoints(fn, pts, { ...opts, closed: true, segMul: 1 });
}

// Wrap a 2D-extruded emblem (XY plane, +Z = relief) onto a parametric surface so it hugs the body.
// u = uC + x * kU, v = vC + y * kV; lift keeps the flat back of the emblem just above the fabric.
export function wrapOnSurface(geo, fn, uC, vC, kU, kV, lift = 0.0002) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
    const sp = surfacePointNormal(fn, uC + lx * kU, vC + ly * kV);
    const w = sp.p.addScaledVector(sp.n, lift + lz);
    pos.setXYZ(i, w.x, w.y, w.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Organic spider emblem — long-legged silhouette built from ExtrudeGeometry pieces.
// kind 'chest': tall slender ink spider (0.13 m W x 0.25 m H). kind 'back': large crimson spider (height 0.24 m).
// ---------------------------------------------------------------------------
function cubic(a, b, c, d, t) {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
}
function cubicD(a, b, c, d, t) {
  const u = 1 - t;
  return 3 * u * u * (b - a) + 6 * u * t * (c - b) + 3 * t * t * (d - c);
}

// Tapered organic leg as an extruded polygon following a cubic curve (coordinates normalised, widths in metres).
function legPolygon(p0, p1, p2, p3, w, h, halfRoot, halfTip, n = 12) {
  const left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const bx = cubic(p0[0], p1[0], p2[0], p3[0], t) * w;
    const by = cubic(p0[1], p1[1], p2[1], p3[1], t) * h;
    const dx = cubicD(p0[0], p1[0], p2[0], p3[0], t) * w;
    const dy = cubicD(p0[1], p1[1], p2[1], p3[1], t) * h;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const hw = halfTip + (halfRoot - halfTip) * Math.pow(1 - t, 1.15);
    left.push([bx + nx * hw, by + ny * hw]);
    right.push([bx - nx * hw, by - ny * hw]);
  }
  return left.concat(right.reverse());
}

const EMBLEM_BODY = {
  chest: {
    head: [[0, 0.205], [-0.046, 0.172], [-0.038, 0.14], [0, 0.122], [0.038, 0.14], [0.046, 0.172]],
    thorax: [[0, 0.16], [-0.085, 0.118], [-0.100, 0.05], [-0.060, 0.0], [0, -0.028], [0.060, 0.0], [0.100, 0.05], [0.085, 0.118]],
    abdomen: [[0, 0.018], [-0.058, -0.02], [-0.080, -0.09], [-0.074, -0.185], [-0.044, -0.285], [-0.016, -0.34], [0, -0.36],
      [0.016, -0.34], [0.044, -0.285], [0.074, -0.185], [0.080, -0.09], [0.058, -0.02]],
  },
  back: {
    head: [[0, 0.225], [-0.050, 0.195], [-0.042, 0.16], [0, 0.142], [0.042, 0.16], [0.050, 0.195]],
    thorax: [[0, 0.17], [-0.100, 0.125], [-0.118, 0.052], [-0.072, -0.002], [0, -0.03], [0.072, -0.002], [0.118, 0.052], [0.100, 0.125]],
    abdomen: [[0, 0.018], [-0.074, -0.022], [-0.105, -0.10], [-0.098, -0.20], [-0.060, -0.30], [-0.024, -0.36], [0, -0.385],
      [0.024, -0.36], [0.060, -0.30], [0.098, -0.20], [0.105, -0.10], [0.074, -0.022]],
  },
};

// [root, ctrl1, ctrl2, tip] in normalised emblem space (y -0.5..0.5 = full height).
const EMBLEM_LEGS = {
  chest: [
    [[0.070, 0.105], [0.20, 0.125], [0.315, 0.30], [0.25, 0.478]],
    [[0.088, 0.07], [0.26, 0.05], [0.415, 0.15], [0.487, 0.235]],
    [[0.088, 0.032], [0.27, -0.01], [0.405, -0.115], [0.47, -0.262]],
    [[0.064, 0.0], [0.215, -0.09], [0.295, -0.30], [0.205, -0.485]],
  ],
  back: [
    [[0.072, 0.108], [0.21, 0.14], [0.30, 0.34], [0.18, 0.492]],
    [[0.095, 0.07], [0.27, 0.05], [0.42, 0.16], [0.49, 0.30]],
    [[0.095, 0.03], [0.28, -0.02], [0.41, -0.14], [0.47, -0.31]],
    [[0.068, -0.005], [0.21, -0.11], [0.28, -0.33], [0.16, -0.492]],
  ],
};

export function spiderEmblemGeos(w, h, opts = {}) {
  const kind = opts.kind === 'back' ? 'back' : 'chest';
  const thick = opts.thick ?? (kind === 'back' ? 0.0034 : 0.0030);
  const bevel = opts.bevel ?? 0.0008;
  const halfRoot = opts.halfRoot ?? (kind === 'back' ? 0.0074 : 0.0062);   // metres (leg half-width at the thorax)
  const halfTip = opts.halfTip ?? (kind === 'back' ? 0.0019 : 0.0016);     // metres (leg half-width at the tip)
  const out = [];
  const body = EMBLEM_BODY[kind];
  const P = (pts) => extrudePoly(pts.map(([x, y]) => [x * w, y * h]), thick, bevel);
  out.push(P(body.head), P(body.thorax), P(body.abdomen));
  for (const s of [1, -1]) {
    for (const L of EMBLEM_LEGS[kind]) {
      const m = (p) => [p[0] * s, p[1]];
      const poly = legPolygon(m(L[0]), m(L[1]), m(L[2]), m(L[3]), w, h, halfRoot, halfTip, 12);
      out.push(extrudePoly(poly, thick, bevel));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tear-drop lens (outer +X rounded, inner -X tapers sharply toward the nasal bridge).
// ---------------------------------------------------------------------------
export function tearDropShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.50, -h * 0.16);
  s.bezierCurveTo(-w * 0.34, h * 0.26, w * 0.02, h * 0.54, w * 0.30, h * 0.44);
  s.bezierCurveTo(w * 0.52, h * 0.34, w * 0.54, -h * 0.22, w * 0.26, -h * 0.44);
  s.bezierCurveTo(w * 0.04, -h * 0.56, -w * 0.26, -h * 0.50, -w * 0.50, -h * 0.16);
  return s;
}

export function tearDropLensGeo(w, h, depth, bevel = 0.0004) {
  return extrude(tearDropShape(w, h), depth, bevel);
}

export function tearDropRimGeo(wOuter, hOuter, wInner, hInner, depth, bevel = 0.0006) {
  const shape = tearDropShape(wOuter, hOuter);
  shape.holes.push(new THREE.Path(tearDropShape(wInner, hInner).getPoints(14)));
  return extrude(shape, depth, bevel);
}

// Tapered capsule segment between two 3D points (fingers, thumbs).
export function chainSegment(a, b, r, radial = 8, capSegs = 3) {
  const va = new THREE.Vector3(a[0], a[1], a[2]), vb = new THREE.Vector3(b[0], b[1], b[2]);
  const len = va.distanceTo(vb);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), capSegs, radial);
  const dir = vb.clone().sub(va).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const m = new THREE.Matrix4().compose(va.clone().add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return g;
}

// ---------------------------------------------------------------------------
// Character bucket material definitions (MAER surfaces from core/textures.js).
// Deep crimson #B5161E + basketball micro-dimple normal map (roughness 0.52);
// midnight-cobalt blue #0E2042 on flanks / inner arms / legs (roughness 0.58);
// 3D webbing in dark gunmetal #323840 (metalness 0.65, roughness 0.34);
// lenses: satin-black rim #15171C (roughness 0.28) + white-silver mesh #EDF2F7 (roughness 0.14, clearcoat IBL).
// ---------------------------------------------------------------------------
export const ANDREW_MATERIALS = {
  suitCrimson: { bucket: 'character', surface: 'basketballDimple', tint: [1.30, 0.026, 0.042], metallicScale: 0.5, roughnessScale: 0.84, normalScale: 0.85, specMul: 0.5, uvScale: [5.0, 5.0] },
  suitBlue: { bucket: 'character', surface: 'basketballDimple', tint: [0.020, 0.066, 0.260], metallicScale: 0.5, roughnessScale: 0.935, normalScale: 0.9, specMul: 0.5, uvScale: [5.0, 5.0] },
  gunmetal: { bucket: 'character', surface: 'brushedSteel', tint: [0.10, 0.11, 0.122], metallicScale: 0.38, roughnessScale: 1.20, normalScale: 0.35, specMul: 0.30, uvScale: [2.0, 2.0] },
  emblemInk: { bucket: 'character', surface: 'basketballDimple', tint: [0.022, 0.030, 0.045], metallicScale: 0.4, roughnessScale: 0.9, normalScale: 0.7, specMul: 0.35, uvScale: [4.0, 4.0] },
  emblemRed: { bucket: 'character', surface: 'basketballDimple', tint: [2.25, 0.040, 0.050], metallicScale: 0.5, roughnessScale: 0.78, normalScale: 0.8, specMul: 1.25, uvScale: [4.0, 4.0] },
  lensRim: { bucket: 'character', surface: 'darkSteel', tint: [0.11, 0.10, 0.105], metallicScale: 0.22, roughnessScale: 0.67, normalScale: 0.25, specMul: 0.9, uvScale: [2.0, 2.0] },
  lensWhite: { bucket: 'character', surface: 'brushedSteel', tint: [2.90, 2.63, 2.24], metallicScale: 0.48, roughnessScale: 0.45, normalScale: 0.12, specMul: 1.9, clearcoat: 1.0, uvScale: [2.0, 2.0] },
  soleBlack: { bucket: 'character', surface: 'basketballDimple', tint: [0.030, 0.032, 0.038], metallicScale: 0.2, roughnessScale: 1.35, normalScale: 0.6, specMul: 0.25, uvScale: [4.0, 4.0] },
};

// ---------------------------------------------------------------------------
// Authoritative hitgroups for the 1.79 m tall, lean, long-limbed frame.
// ---------------------------------------------------------------------------
const _p = new THREE.Vector3();
export function andrewHitgroups(rig, out = []) {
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
  // HEAD: taller sculpted mask shell (0.162 x 0.232 m, y 1.558..1.790 m).
  add('HEAD', 0, 1.672, 0, 0, 1.708, 0, 0.106);
  // CHEST_ARMS: lean chest, long arms (deltoid line y ~1.459 m).
  add('CHEST_ARMS', 0, 1.465, 0, 0, 1.262, 0, 0.238);
  // STOMACH_PELVIS: narrow 0.26 m waist / narrow hips.
  add('STOMACH_PELVIS', 0, 1.100, 0, 0, 0.975, 0, 0.184);
  // LEGS: two long leg capsules (left at +X, right at -X), hip joints at +/-0.091 m.
  add('LEGS', 0.093, 0.135, 0, 0.093, 0.665, 0, 0.104);
  add('LEGS', -0.093, 0.135, 0, -0.093, 0.665, 0, 0.104);
  return out;
}

export { mix, sstep, clamp01 };
