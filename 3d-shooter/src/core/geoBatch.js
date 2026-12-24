// 3d-shooter/src/core/geoBatch.js
// Static geometry batching helpers: merge every same-material part of a modular group (head / torso / limb)
// into ONE mesh so hero detail does not multiply draw calls. No addons required.
//
// - GeoBatch: accumulates transformed geometries and builds a single non-indexed BufferGeometry
//   (position / normal / uv) ready for rig.addMesh().
// - paramSurface(): clean-topology parametric quad grid (smooth or faceted flat-shaded).
// - basisMatrix() / aimQuat(): helpers to place extruded plates and lathe parts along arbitrary directions.

import * as THREE from 'three';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0), _zAxis = new THREE.Vector3(0, 0, 1);
const _xAxis = new THREE.Vector3(1, 0, 0);

// Compose a matrix from position / rotation (Euler radians, XYZ) / scale (array or number).
export function xform(opts = {}) {
  // Accept an already-built Matrix4 (callers often pass xform({...}) results straight through).
  if (opts && opts.isMatrix4) return opts.clone();
  const { position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1], quaternion = null, order = 'XYZ' } = opts;
  if (quaternion) _q.copy(quaternion);
  else _q.setFromEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2], order));
  _p.set(position[0], position[1], position[2]);
  if (Array.isArray(scale)) _s.set(scale[0], scale[1], scale[2]); else _s.set(scale, scale, scale);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

// Quaternion that turns +Y (lathe axis) toward a given direction.
export function aimQuat(dir) {
  return new THREE.Quaternion().setFromUnitVectors(_up, new THREE.Vector3(dir[0], dir[1], dir[2]).normalize());
}

// Quaternion that turns +Z (extrude / plane normal) toward a given surface normal (keeps +Y roughly up).
export function normalQuat(normal, spin = 0) {
  const z = new THREE.Vector3(normal[0], normal[1], normal[2]).normalize();
  const x = new THREE.Vector3().crossVectors(_up, z);
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize();
  const y = new THREE.Vector3().crossVectors(z, x).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  if (spin) q.multiply(_q2.setFromAxisAngle(_zAxis, spin));
  return q;
}

// Matrix placing a unit-height (+Y) part from point a to point b.
export function segmentMatrix(a, b, radialScale = 1) {
  const va = new THREE.Vector3(a[0], a[1], a[2]), vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  _q.setFromUnitVectors(_up, dir.clone().normalize());
  _p.copy(va);
  _s.set(radialScale, len, radialScale);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

// Clean-topology parametric surface: fn(u, v) -> [x, y, z] (u across, v up => +front normal when x~u, y~v).
// opts.flat = true produces hard-edged facets (non-indexed, flat normals).
export function paramSurface(nu, nv, fn, opts = {}) {
  const cols = nu + 1, rows = nv + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  for (let j = 0; j < rows; j++) {
    const v = j / nv;
    for (let i = 0; i < cols; i++) {
      const u = i / nu;
      const p = fn(u, v, i, j);
      const k = j * cols + i;
      pos[k * 3] = p[0]; pos[k * 3 + 1] = p[1]; pos[k * 3 + 2] = p[2];
      uv[k * 2] = (p[3] ?? u) * (opts.uvScale ?? 1);
      uv[k * 2 + 1] = (p[4] ?? v) * (opts.uvScale ?? 1);
    }
  }
  const idx = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      if (opts.flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (opts.flat) {
    const flat = g.toNonIndexed();
    g.dispose();
    flat.computeVertexNormals();
    return flat;
  }
  g.computeVertexNormals();
  return g;
}

// Pleated cloth ribbon strip: hangs from local y=0 down to y=-length, width tapers wTop -> wBottom,
// with a vertical pleat wave in Z so cloak columns read as folded fabric (double-sided cloth material).
export function ribbonGeometry(wTop, wBottom, length, opts = {}) {
  const nu = opts.nu ?? 4, nv = opts.nv ?? 2;
  const pleats = opts.pleats ?? 0.85, depth = opts.pleatDepth ?? 0.012, phase = opts.phase ?? 0;
  const cols = nu + 1, rows = nv + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  for (let j = 0; j < rows; j++) {
    const t = j / nv;
    const w = wTop + (wBottom - wTop) * t;
    for (let i = 0; i < cols; i++) {
      const fx = (i / nu) * 2 - 1;
      const k = j * cols + i;
      pos[k * 3] = fx * w * 0.5;
      pos[k * 3 + 1] = -length * t;
      pos[k * 3 + 2] = depth * Math.cos(fx * Math.PI * pleats + phase);
      uv[k * 2] = i / nu;
      uv[k * 2 + 1] = t * 2;
    }
  }
  const idx = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Flat convex polygon from explicit 3D points, auto-oriented away from a reference interior point.
export function facet(points, center) {
  const p = points.map((a) => new THREE.Vector3(a[0], a[1], a[2]));
  const c = new THREE.Vector3(center[0], center[1], center[2]);
  let n = new THREE.Vector3();
  for (let i = 1; i < p.length - 1 && n.lengthSq() < 1e-12; i++) {
    n.crossVectors(_vsub(p[i], p[0]), _vsub(p[i + 1], p[0]));
  }
  const out = _vsub(p[0], c);
  if (n.dot(out) < 0) p.reverse();
  const tri = [];
  const uvArr = [];
  for (let i = 1; i < p.length - 1; i++) {
    tri.push(p[0].x, p[0].y, p[0].z, p[i].x, p[i].y, p[i].z, p[i + 1].x, p[i + 1].y, p[i + 1].z);
    uvArr.push(p[0].x * 3, p[0].y * 3, p[i].x * 3, p[i].y * 3, p[i + 1].x * 3, p[i + 1].y * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvArr), 2));
  g.computeVertexNormals();
  return g;
}

function _vsub(a, b) { return new THREE.Vector3(a.x - b.x, a.y - b.y, a.z - b.z); }

export class GeoBatch {
  constructor(material) {
    this.material = material;
    this.parts = [];
  }

  // Add a geometry with an optional transform matrix (geometry is cloned / converted to non-indexed).
  add(geometry, matrix = null) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const n = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (matrix) g.applyMatrix4(matrix);
    this.parts.push(g);
    return this;
  }

  // Convenience: add(geometry, xform({ position, rotation, scale, quaternion }))
  addAt(geometry, transform = {}) {
    return this.add(geometry, xform(transform));
  }

  get isEmpty() { return this.parts.length === 0; }

  // Merge every accumulated part into one non-indexed BufferGeometry (position / normal / uv).
  build() {
    let total = 0;
    for (const g of this.parts) total += g.getAttribute('position').count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    let o = 0;
    for (const g of this.parts) {
      const p = g.getAttribute('position'), n = g.getAttribute('normal'), t = g.getAttribute('uv');
      pos.set(p.array.subarray(0, p.count * 3), o * 3);
      nor.set(n.array.subarray(0, n.count * 3), o * 3);
      uv.set(t.array.subarray(0, t.count * 2), o * 2);
      o += p.count;
      g.dispose();
    }
    this.parts.length = 0;
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    out.computeBoundingBox();
    return out;
  }
}

// A map of materialKey -> GeoBatch with helpers to merge one material at a time into a parent group.
export function createBatchSet(materialMap) {
  const batches = new Map();
  return {
    get(matKey) {
      if (!batches.has(matKey)) batches.set(matKey, new GeoBatch(materialMap[matKey]));
      return batches.get(matKey);
    },
    add(matKey, geometry, transform) {
      let matrix = null;
      if (transform) matrix = transform.isMatrix4 ? transform : xform(transform);
      this.get(matKey).add(geometry, matrix);
      return this;
    },
    addMatrix(matKey, geometry, matrix) {
      this.get(matKey).add(geometry, matrix);
      return this;
    },
    // Attach one merged mesh per used material to parent (via rig.addMesh).
    flush(rig, parent, opts = {}) {
      const out = [];
      for (const [matKey, batch] of batches) {
        if (batch.isEmpty) continue;
        const mesh = rig.addMesh({
          parent,
          geometry: batch.build(),
          material: batch.material,
          zone: opts.zone,
          hideFP: opts.hideFP,
          rim: opts.rim,
          weapon: opts.weapon,
          vfx: opts.vfx,
          name: `${opts.name || parent.name || 'group'}_${matKey}`,
        });
        if (opts.bucket && rig.parts[opts.bucket]) rig.parts[opts.bucket].push(mesh);
        mesh.userData.batch = matKey;
        out.push(mesh);
      }
      batches.clear();
      return out;
    },
  };
}
