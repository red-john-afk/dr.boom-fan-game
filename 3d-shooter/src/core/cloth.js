// 3d-shooter/src/core/cloth.js
// Deterministic lightweight bone-chain spring / verlet cloth solver.
// Supports pinned root, floor / leg capsule collision clamps, velocity drag, wind oscillation.
// Drives Object3D bone chains (capes, coat-tails, hair ribbons, tattered shorts).

import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * createClothSolver({ seed, fixedHz, gravity, wind, groundY })
 * Add chains with addChain({ boneCount, anchor, segmentLength, stiffness, damping, radius, groundOffset, windScale, name }).
 * anchor: Object3D parent for the chain (first bone is created as child, pointing down -Y).
 * Returns solver with step(dt, ctx), apply(), reset(), setWind(), chains[].
 */
export function createClothSolver(options = {}) {
  const fixedHz = options.fixedHz || 120;
  const fixedDt = 1 / fixedHz;
  const gravity = options.gravity ?? 7.5;
  const baseWind = new THREE.Vector3(...(options.wind || [0.9, 0.15, -0.55]));
  const windStrength = options.windStrength ?? 1.0;
  const turbulence = options.turbulence ?? 0.35;
  const rng = mulberry32(options.seed ?? 1337);
  const chains = [];
  let accumulator = 0;
  let simTime = 0;
  let windScale = 1.0;
  let enabled = true;

  function addChain(spec) {
    const boneCount = spec.boneCount;
    const L = spec.segmentLength;
    const anchor = spec.anchor;
    const bones = [];
    let parent = anchor;
    for (let i = 0; i < boneCount; i++) {
      const b = new THREE.Group();
      b.name = `${spec.name || 'chain'}_seg${i}`;
      parent.add(b);
      bones.push(b);
      if (i > 0) b.position.set(0, -L, 0);
      parent = b;
    }
    // particles: p0..pN (bone origins + free tail). Local rest positions hanging straight down.
    const count = boneCount + 1;
    const pos = [];
    const prev = [];
    const restLocal = [];
    for (let i = 0; i < count; i++) {
      restLocal.push(new THREE.Vector3(0, -L * i, 0));
      pos.push(new THREE.Vector3());
      prev.push(new THREE.Vector3());
    }
    const phase = rng() * Math.PI * 2;
    const chain = {
      name: spec.name || `chain_${chains.length}`,
      bones, anchor, boneCount, count, L,
      pos, prev, restLocal,
      stiffness: spec.stiffness ?? 1.0,
      iterations: spec.iterations ?? 6,
      damping: spec.damping ?? 0.965,
      drag: spec.drag ?? 0.0,
      radius: spec.radius ?? 0.025,
      groundOffset: spec.groundOffset ?? 0.0,
      windScale: spec.windScale ?? 1.0,
      mass: spec.mass ?? 1.0,
      flutter: spec.flutter ?? 1.0,
      phase,
      initialized: false,
      colliderMode: spec.colliderMode || 'capsule',
      tailWeight: spec.tailWeight ?? 0.7,
    };
    chains.push(chain);
    return chain;
  }

  function resetChain(chain) {
    chain.anchor.updateWorldMatrix(true, true);
    tmpQ.copy(chain.anchor.getWorldQuaternion(new THREE.Quaternion()));
    for (let i = 0; i < chain.count; i++) {
      tmpA.copy(chain.restLocal[i]).applyQuaternion(tmpQ).add(chain.anchor.getWorldPosition(tmpB));
      chain.pos[i].copy(tmpA);
      chain.prev[i].copy(tmpA);
    }
    chain.initialized = true;
  }

  function reset() {
    for (const c of chains) resetChain(c);
  }

  // Push a point out of world-space capsule colliders [{a:[x,y,z], b:[x,y,z], r}].
  function pushOutCapsules(p, radius, colliders) {
    for (let ci = 0; ci < colliders.length; ci++) {
      const c = colliders[ci];
      const ax = c.a[0], ay = c.a[1], az = c.a[2];
      const bx = c.b[0], by = c.b[1], bz = c.b[2];
      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const apx = p.x - ax, apy = p.y - ay, apz = p.z - az;
      const abLen2 = abx * abx + aby * aby + abz * abz;
      let t = abLen2 > 1e-8 ? (apx * abx + apy * aby + apz * abz) / abLen2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + abx * t, cy = ay + aby * t, cz = az + abz * t;
      const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      const minD = radius + c.r;
      if (d2 < minD * minD && d2 > 1e-10) {
        const d = Math.sqrt(d2);
        const f = (minD - d) / d;
        p.x += dx * f; p.y += dy * f; p.z += dz * f;
      }
    }
  }

  function substep(h, ctx) {
    const groundY = ctx.groundY ?? 0;
    const colliders = ctx.colliders || [];
    simTime += h;

    for (const chain of chains) {
      if (!chain.initialized) resetChain(chain);
      const anchorPos = chain.anchor.getWorldPosition(tmpA);
      const n = chain.count;
      // pin root
      chain.pos[0].copy(anchorPos);
      chain.prev[0].copy(anchorPos);

      const wBase = (ctx.windStrength ?? windStrength) * windScale * chain.windScale;
      for (let i = 1; i < n; i++) {
        const p = chain.pos[i];
        const pr = chain.prev[i];
        const vx = (p.x - pr.x) * chain.damping;
        const vy = (p.y - pr.y) * chain.damping;
        const vz = (p.z - pr.z) * chain.damping;
        pr.copy(p);
        // gravity + wind (subtle oscillation, stronger at the free tail)
        const flutter = Math.sin(simTime * 2.3 + chain.phase + i * 0.55) * 0.6
          + Math.sin(simTime * 5.1 + chain.phase * 1.7 + i * 1.1) * 0.4;
        const windAmp = wBase * chain.flutter * (0.35 + 0.65 * (i / (n - 1)));
        const ax = baseWind.x * windAmp + flutter * turbulence * windAmp * 0.9 + (rng() - 0.5) * turbulence * windAmp * 0.5;
        const ay = baseWind.y * windAmp * 0.4 + (rng() - 0.5) * turbulence * windAmp * 0.25;
        const az = baseWind.z * windAmp + flutter * turbulence * windAmp * 0.6 + (rng() - 0.5) * turbulence * windAmp * 0.5;
        p.x += vx + ax * h * h * 0.06 * 60;
        p.y += vy + (-gravity + ay) * h * h;
        p.z += vz + az * h * h * 0.06 * 60;
        // world follows pinned root: also apply drag toward velocity of the anchor (ctx.rootDelta)
        if (ctx.rootDelta) {
          p.x += ctx.rootDelta.x * chain.drag;
          p.y += ctx.rootDelta.y * chain.drag;
          p.z += ctx.rootDelta.z * chain.drag;
        }
      }

      // distance constraints (root pinned)
      for (let it = 0; it < chain.iterations; it++) {
        for (let i = 1; i < n; i++) {
          const a = chain.pos[i - 1], b = chain.pos[i];
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const diff = (len - chain.L) / len;
          if (i === 1) {
            // root is pinned: move the free particle fully
            b.x -= dx * diff; b.y -= dy * diff; b.z -= dz * diff;
          } else {
            const k = 0.5 * chain.stiffness;
            a.x += dx * diff * k; a.y += dy * diff * k; a.z += dz * diff * k;
            b.x -= dx * diff * k; b.y -= dy * diff * k; b.z -= dz * diff * k;
          }
        }
        // floor / leg collision clamps during iterations so they hold
        for (let i = 1; i < n; i++) {
          const p = chain.pos[i];
          const minY = groundY + chain.groundOffset + chain.radius * i / (n - 1) + chain.radius;
          if (p.y < minY) {
            p.y = minY;
            // floor friction: keep previous position near so it settles
            if (chain.prev[i].y < minY) chain.prev[i].y = minY;
            chain.prev[i].x += (p.x - chain.prev[i].x) * 0.35;
            chain.prev[i].z += (p.z - chain.prev[i].z) * 0.35;
          }
          if (colliders.length) {
            const before = p.clone();
            pushOutCapsules(p, chain.radius * (0.6 + 0.4 * i / (n - 1)), colliders);
            if (p !== before) {
              // simple friction on collision
              chain.prev[i].x += (p.x - chain.prev[i].x) * 0.15;
              chain.prev[i].z += (p.z - chain.prev[i].z) * 0.15;
            }
          }
        }
      }
    }
  }

  // One-shot velocity impulse on every free particle (cape flare on fire, counter-strafe whip).
  // dir: THREE.Vector3-like {x,y,z} (need not be normalised), strength: world metres of instant displacement.
  function impulse(dir, strength = 0.02) {
    for (const chain of chains) {
      if (!chain.initialized) continue;
      const n = chain.count;
      for (let i = 1; i < n; i++) {
        const w = Math.pow(i / (n - 1), 1.2);
        const s = strength * w;
        chain.prev[i].x -= dir.x * s;
        chain.prev[i].y -= dir.y * s;
        chain.prev[i].z -= dir.z * s;
      }
    }
  }

  function step(dt, ctx = {}) {
    if (!enabled) return;
    accumulator += Math.min(dt, 0.05);
    let guard = 0;
    while (accumulator >= fixedDt && guard < 12) {
      substep(fixedDt, ctx);
      accumulator -= fixedDt;
      guard++;
    }
    if (guard >= 12) accumulator = 0;
  }

  // Apply the last simulated particle positions to the Object3D bone chains.
  function apply() {
    for (const chain of chains) {
      const anchor = chain.anchor;
      anchor.updateWorldMatrix(true, false);
      const parentQ = anchor.getWorldQuaternion(tmpQ);
      const parentQInv = tmpQ2.copy(parentQ).invert();
      const n = chain.count;
      let prevWorldQ = null;
      // local position of first bone = world point -> anchor local
      tmpA.copy(chain.pos[0]);
      anchor.worldToLocal(tmpA);
      chain.bones[0].position.copy(tmpA);
      for (let i = 0; i < chain.boneCount; i++) {
        const a = chain.pos[i], b = chain.pos[i + 1];
        tmpB.set(b.x - a.x, b.y - a.y, b.z - a.z);
        if (tmpB.lengthSq() < 1e-10) tmpB.copy(DOWN); else tmpB.normalize();
        const worldQ = new THREE.Quaternion().setFromUnitVectors(DOWN, tmpB);
        if (i === 0) {
          chain.bones[0].quaternion.copy(parentQInv).multiply(worldQ);
        } else {
          chain.bones[i].position.set(0, -chain.L, 0);
          chain.bones[i].quaternion.copy(prevWorldQ).invert().multiply(worldQ);
        }
        prevWorldQ = worldQ;
      }
    }
  }

  return {
    chains,
    addChain,
    step,
    apply,
    reset,
    impulse,
    get simTime() { return simTime; },
    setWind(strength) { windScale = strength; },
    setEnabled(v) { enabled = v; },
    get enabled() { return enabled; },
    fixedHz,
  };
}
