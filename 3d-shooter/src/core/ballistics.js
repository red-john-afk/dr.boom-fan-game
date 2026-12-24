// 3d-shooter/src/core/ballistics.js
// Hitgroup multipliers, ray vs. hitgroup capsule tests and the single-floor damage pipeline:
// CS2 falloff is RangeModifier^(distance_in_Hammer_units / 500); 500 HU ~= 12.7 m, so the meter distance
// is converted to Hammer units before the exponent. One Math.floor() at the very end.
// dmg = floor(baseDamage * RangeModifier^(distMeters * HU_PER_METER / 500) * hitgroup * armorPen * wallPen)

import { HITGROUPS } from './constants.js';

// Source engine scale: 1 meter = 39.3701 Hammer units (1 HU = 0.0254 m).
export const HU_PER_METER = 39.3701;
// 500 Hammer units expressed in meters (~12.7 m).
export const FALLOFF_REF_METERS = 500 / HU_PER_METER;
// Convert a meter distance to the Hammer-unit distance used by the CS2 falloff table.
export function metersToHammerUnits(distanceMeters) { return distanceMeters * HU_PER_METER; }

export const HITGROUP_MULT = Object.freeze({
  HEAD: HITGROUPS.HEAD.mult,
  CHEST_ARMS: HITGROUPS.CHEST_ARMS.mult,
  STOMACH_PELVIS: HITGROUPS.STOMACH_PELVIS.mult,
  LEGS: HITGROUPS.LEGS.mult,
});

export function computeDamage({ baseDamage, rangeModifier = 0.98, distance = 0, hitgroup = 'CHEST_ARMS', armorPen = 1.0, wallPen = 1.0 }) {
  const hg = typeof hitgroup === 'string' ? (HITGROUP_MULT[hitgroup] ?? 1.0) : hitgroup;
  const hammerDistance = metersToHammerUnits(distance);
  return Math.floor(baseDamage * Math.pow(rangeModifier, hammerDistance / 500) * hg * armorPen * wallPen);
}

// Distance between point p and segment a-b (squared avoided for clarity). Returns closest point in out.
export function closestPointOnSegment(p, a, b, out) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const apx = p.x - a.x, apy = p.y - a.y, apz = p.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = len2 > 1e-10 ? (apx * abx + apy * aby + apz * abz) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
  return out;
}

// Robust ray vs. capsule test (ternary search on the convex distance-squared function).
// o, d (normalized direction), a, b (segment endpoints), r. Returns { t, point } or null.
const _cp = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
export function rayCapsule(o, d, a, b, r, maxDist = 200) {
  const distSq = (t) => {
    const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
    // closest point on segment a-b to p
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
    const apx = px - a.x, apy = py - a.y, apz = pz - a.z;
    const len2 = abx * abx + aby * aby + abz * abz;
    let u = len2 > 1e-10 ? (apx * abx + apy * aby + apz * abz) / len2 : 0;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const cx = a.x + abx * u, cy = a.y + aby * u, cz = a.z + abz * u;
    const dx = px - cx, dy = py - cy, dz = pz - cz;
    return dx * dx + dy * dy + dz * dz;
  };
  let lo = 0, hi = maxDist;
  // quick reject: check surface distance at closest approach bounds
  for (let i = 0; i < 44; i++) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    if (distSq(m1) < distSq(m2)) hi = m2; else lo = m1;
  }
  const t = (lo + hi) * 0.5;
  if (distSq(t) > r * r) return null;
  const hitT = Math.max(0, t);
  return { t: hitT, point: { x: o.x + d.x * hitT, y: o.y + d.y * hitT, z: o.z + d.z * hitT } };
}

// Trace a shot against a list of characters (each with rig.hitTest). Returns nearest hit.
export function traceShotAgainstCharacters(origin, dir, characters, maxDist = 120) {
  let best = null;
  for (const ch of characters) {
    if (!ch.rig || ch.rig.isRagdoll || ch.rig.isDead) continue;
    const h = ch.rig.hitTest(origin, dir, best ? best.t : maxDist);
    if (h && (!best || h.t < best.t)) best = { ...h, characterId: ch.id };
  }
  return best;
}
