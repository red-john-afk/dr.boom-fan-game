// 3d-shooter/src/core/occlusion.js
// Ray / bounding-volume occlusion hooks shared by the spring-arm camera and the character visibility system.
// Colliders: { box: THREE.Box3, name, passThrough: boolean }
// passThrough colliders (foliage, glass) never block the spring arm or the occlusion volume.

import * as THREE from 'three';

const _hit = new THREE.Vector3(); // scratch for Box3 intersection (never aliased with caller dirs)
const _testDir = new THREE.Vector3();
const _ray = new THREE.Ray();

export function makeCollider(box, name = 'wall', passThrough = false) {
  return { box, name, passThrough };
}

export function boxCollider(cx, cy, cz, sx, sy, sz, name, passThrough = false) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const box = new THREE.Box3(new THREE.Vector3(cx - hx, cy - hy, cz - hz), new THREE.Vector3(cx + hx, cy + hy, cz + hz));
  return { box, name, passThrough };
}

// Nearest solid hit along a ray. Returns { t, name, inside } or null.
export function raycastSolid(origin, dir, maxDist, colliders) {
  let best = null;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.passThrough) continue;
    const inside = c.box.containsPoint(origin);
    if (inside) return { t: 0, name: c.name, inside: true };
    _ray.origin.copy(origin);
    _ray.direction.copy(dir);
    const hit = _ray.intersectBox(c.box, _hit);
    if (hit) {
      const t = _hit.sub(origin).dot(dir);
      if (t >= 0 && t <= maxDist && (!best || t < best.t)) best = { t, name: c.name, inside: false };
    }
  }
  return best;
}

/**
 * Ray occlusion tester for characters.
 * test(cameraPos, points[]) -> { occluded, blockedCount }
 * applyToCharacter(character, occluded) -> calls character.rig.setOccluded(occluded)
 */
export function createOcclusionTester({ colliders = [] } = {}) {
  return {
    colliders,
    test(cameraPos, points) {
      let blocked = 0;
      for (const pt of points) {
        const dir = _testDir.copy(pt).sub(cameraPos);
        const dist = dir.length();
        if (dist < 1e-3) continue;
        dir.multiplyScalar(1 / dist);
        const hit = raycastSolid(cameraPos, dir, dist, colliders);
        if (hit && hit.t < dist - 0.06) blocked++;
      }
      return { occluded: blocked > 0, blockedCount: blocked };
    },
    applyToRig(rig, occluded) {
      if (rig && rig.setOccluded) rig.setOccluded(!!occluded);
    },
  };
}
