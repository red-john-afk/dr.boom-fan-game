// 3d-shooter/src/core/movement.js
// Fixed-tick (128 Hz) kinematic simulation decoupled from animation.
// Swappable presets: Slide Momentum (accelerate/friction slide, counter-strafe) and Snappy Accel (uniform 6.75 m/s).
// Supports subtick_moves (fractional timestamps inside fixed ticks) and impact tagging. Unarmed: no shots, no recoil.

import * as THREE from 'three';
import { MOVEMENT_PRESETS } from './config.js';
import { CAPSULE, FIXED_HZ } from './constants.js';
import { clamp01 } from './textures.js';

export { MOVEMENT_PRESETS };

const _wish = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();

export function createMovementSim(opts = {}) {
  let preset = MOVEMENT_PRESETS[opts.preset || 'cs2'] || MOVEMENT_PRESETS.cs2;
  const tickHz = opts.tickHz || FIXED_HZ;
  const fixedDt = 1 / tickHz;
  const height = opts.height || CAPSULE.refHeight;
  const crouchRatio = CAPSULE.crouchRatio;
  const groundHeightAt = opts.groundHeightAt || (() => 0);
  // Playable-area constraints (set by the viewer per environment): inner rectangle + solid colliders.
  const world = {
    bounds: opts.bounds || null,            // { minX, maxX, minZ, maxZ }
    colliders: opts.colliders || [],        // [{ box: THREE.Box3, name, passThrough }]
    radius: opts.capsuleRadius ?? 0.30,
    stepHeight: opts.stepHeight ?? 0.20,    // curb auto-step height (sidewalk = 0.15 m)
  };

  const state = {
    pos: new THREE.Vector3(opts.position?.x || 0, 0, opts.position?.z || 0), // feet / ground contact point
    vel: new THREE.Vector3(),
    onGround: true,
    crouchBlend: 0,
    crouchHeld: false,
    tagFactor: 1.0,
    tag: { time: 0, active: false, kind: 'direct', strength: 1, ramp: 0, remaining: 0 },
    time: 0,
    tick: 0,
    accumulator: 0,
    input: { wishDir: { x: 0, z: 0 }, crouch: false },
    pendingMoves: [],
    pendingJump: null,
    stats: { subtickMoves: 0, ticks: 0, ticksWithSubMoves: 0, tags: 0 },
    lastTickSub: false,
  };
  state.pos.y = groundHeightAt(state.pos.x, state.pos.z);

  function setPreset(key) {
    const p = MOVEMENT_PRESETS[key];
    if (!p) return false;
    preset = p;
    return true;
  }

  function getMaxSpeed() {
    return preset.runSpeed * (1 - state.crouchBlend * (1 - preset.crouchSpeedScale)) * state.tagFactor;
  }

  function capsuleHeight() {
    return height * (1 - state.crouchBlend * (1 - crouchRatio));
  }

  function eyeHeight() {
    return capsuleHeight() * CAPSULE.eyeRatio;
  }

  function getEyePosition(out = new THREE.Vector3()) {
    return out.set(state.pos.x, state.pos.y + eyeHeight(), state.pos.z);
  }

  // --- subtick queueing -------------------------------------------------------
  function subtickFrac() {
    return clamp01(state.accumulator / fixedDt);
  }

  function queueMove({ frac = null, wishDir, crouch = false } = {}) {
    const f = frac == null ? subtickFrac() : clamp01(frac);
    state.pendingMoves.push({ frac: f, x: wishDir?.x || 0, z: wishDir?.z || 0, crouch: !!crouch });
    state.stats.subtickMoves++;
  }

  function queueJump({ frac = null } = {}) {
    if (state.pendingJump) return;
    state.pendingJump = { frac: frac == null ? subtickFrac() : clamp01(frac) };
  }

  function setInput({ wishDir, crouch = false } = {}) {
    state.input.wishDir.x = wishDir?.x || 0;
    state.input.wishDir.z = wishDir?.z || 0;
    state.input.crouch = !!crouch;
    state.crouchHeld = !!crouch;
  }

  // --- tagging ---------------------------------------------------------------
  function applyTag({ kind = 'direct', strength = 1 } = {}) {
    const tg = preset.tagging;
    state.tag.kind = kind;
    state.tag.strength = clamp01(strength);
    state.tag.time = 0;
    state.tag.ramp = 0;
    state.tag.remaining = tg.decayMs / 1000;
    state.tag.active = true;
    state.stats.tags++;
    if (tg.model === 'power') {
      const impair = (kind === 'heavy' ? tg.heavyImpair : tg.directImpair) * state.tag.strength;
      state.tagFactor = Math.min(state.tagFactor, 1 - impair);
    }
  }

  function updateTag(dt) {
    const tg = preset.tagging;
    if (!state.tag.active) {
      state.tagFactor += (1 - state.tagFactor) * Math.min(1, dt * 6);
      return;
    }
    state.tag.time += dt;
    if (tg.model === 'snappy') {
      if (state.tag.kind === 'direct') {
        // 70% direct: instant retained speed 0.70
        const target = tg.directRetain;
        state.tagFactor += (target - state.tagFactor) * Math.min(1, dt / 0.04);
      } else {
        // 25% heavy: ramped from 1.0 down to 0.75 across rampMs
        const r = clamp01((state.tag.time * 1000) / tg.rampMs);
        state.tag.ramp = r;
        const target = 1 - tg.heavySlow * r;
        state.tagFactor += (target - state.tagFactor) * Math.min(1, dt / 0.04);
      }
    }
    state.tag.remaining -= dt;
    if (state.tag.remaining <= 0) {
      state.tag.active = false;
      state.tagFactor += (1 - state.tagFactor) * Math.min(1, dt / (tg.decayMs / 1000));
    }
  }

  // --- per-tick movement -----------------------------------------------------
  function accelerateSource(wishX, wishZ, wishSpeed, accel, dt) {
    const current = state.vel.x * wishX + state.vel.z * wishZ;
    const add = wishSpeed - current;
    if (add <= 0) return;
    const accelSpeed = Math.min(accel * wishSpeed * dt, add);
    state.vel.x += wishX * accelSpeed;
    state.vel.z += wishZ * accelSpeed;
  }

  function applyFrictionCS(dt, wishMagnitude) {
    const speed = Math.hypot(state.vel.x, state.vel.z);
    if (speed < 0.0001) { state.vel.x = 0; state.vel.z = 0; return; }
    const friction = preset.sv_friction;
    const control = Math.max(speed, preset.sv_stopSpeed);
    const drop = control * friction * dt;
    const newSpeed = Math.max(speed - drop, 0) / speed;
    state.vel.x *= newSpeed;
    state.vel.z *= newSpeed;
  }

  function moveSegment(wishX, wishZ, crouch, jump, dt) {
    // crouch blend (smooth, ~70 ms)
    const crouchTarget = crouch ? 1 : 0;
    state.crouchBlend += (crouchTarget - state.crouchBlend) * Math.min(1, dt / 0.07);
    if (Math.abs(crouchTarget - state.crouchBlend) < 0.001) state.crouchBlend = crouchTarget;

    let wl = Math.hypot(wishX, wishZ);
    if (wl > 1) { wishX /= wl; wishZ /= wl; wl = 1; }
    const maxSpeed = getMaxSpeed();

    // Jump (grounded)
    if (jump && state.onGround) {
      state.vel.y = preset.jumpSpeed;
      state.onGround = false;
    }

    if (preset.key === 'cs2' || preset.sv_accelerate) {
      if (state.onGround) {
        applyFrictionCS(dt, wl);
        if (wl > 0.001) accelerateSource(wishX, wishZ, wl * maxSpeed, preset.sv_accelerate, dt);
      } else {
        if (wl > 0.001) {
          const airWish = Math.min(wl * maxSpeed, preset.airWishSpeedCap);
          accelerateSource(wishX, wishZ, airWish, preset.sv_airaccelerate, dt);
        }
      }
    } else {
      // Valorant snappy: target velocity with exponential approach, near-instant stop
      const tau = state.onGround ? (wl > 0.001 ? preset.accelTauMs / 1000 : preset.stopTauMs / 1000) : (preset.accelTauMs / 1000) / preset.airControlScale;
      const k = 1 - Math.exp(-dt / tau);
      const tx = state.onGround ? wishX * wl * maxSpeed : state.vel.x + (wishX * wl * maxSpeed - state.vel.x) * Math.min(1, k * preset.airControlScale);
      const tz = state.onGround ? wishZ * wl * maxSpeed : state.vel.z + (wishZ * wl * maxSpeed - state.vel.z) * Math.min(1, k * preset.airControlScale);
      state.vel.x += (tx - state.vel.x) * k;
      state.vel.z += (tz - state.vel.z) * k;
    }

    // Gravity + vertical integration
    if (!state.onGround || state.vel.y > 0) state.vel.y -= preset.gravity * dt;

    state.pos.x += state.vel.x * dt;
    state.pos.z += state.vel.z * dt;
    state.pos.y += state.vel.y * dt;

    // Ground clamp with slope height sampler
    const gh = groundHeightAt(state.pos.x, state.pos.z);
    if (state.pos.y <= gh) {
      state.pos.y = gh;
      if (state.vel.y < 0) state.vel.y = 0;
      state.onGround = true;
    } else if (state.onGround) {
      // walking off a ledge / down slope
      if (state.pos.y - gh > 0.06) state.onGround = false;
      else { state.pos.y = gh; }
    }

    resolveWorld();
  }

  // Constrain the capsule to the playable inner rectangle and push out of solid colliders.
  // Low obstacles at or below the step height (curbs, sidewalk tiers) never block the capsule.
  function resolveWorld() {
    const p = state.pos, r = world.radius;
    const b = world.bounds;
    if (b) {
      if (p.x < b.minX + r) { p.x = b.minX + r; if (state.vel.x < 0) state.vel.x = 0; }
      if (p.x > b.maxX - r) { p.x = b.maxX - r; if (state.vel.x > 0) state.vel.x = 0; }
      if (p.z < b.minZ + r) { p.z = b.minZ + r; if (state.vel.z < 0) state.vel.z = 0; }
      if (p.z > b.maxZ - r) { p.z = b.maxZ - r; if (state.vel.z > 0) state.vel.z = 0; }
    }
    const cols = world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c || c.passThrough || !c.box) continue;
      const bx = c.box;
      if (p.y >= bx.max.y - world.stepHeight) continue;      // above it: no block
      if (p.y + height <= bx.min.y) continue;                // below it: no block
      const dl = p.x - (bx.min.x - r), dr = (bx.max.x + r) - p.x;
      const dn = p.z - (bx.min.z - r), df = (bx.max.z + r) - p.z;
      if (dl <= 0 || dr <= 0 || dn <= 0 || df <= 0) continue;
      const m = Math.min(dl, dr, dn, df);
      if (m === dl) { p.x = bx.min.x - r; if (state.vel.x > 0) state.vel.x = 0; }
      else if (m === dr) { p.x = bx.max.x + r; if (state.vel.x < 0) state.vel.x = 0; }
      else if (m === dn) { p.z = bx.min.z - r; if (state.vel.z > 0) state.vel.z = 0; }
      else { p.z = bx.max.z + r; if (state.vel.z < 0) state.vel.z = 0; }
    }
  }

  function processTick() {
    state.tick++;
    state.stats.ticks++;
    const dt = fixedDt;
    state.time += dt;

    // Sort subtick events with fractional timestamps inside this tick.
    const moves = state.pendingMoves.length ? state.pendingMoves.sort((a, b) => a.frac - b.frac) : null;
    const jump = state.pendingJump;
    state.pendingJump = null;
    state.lastTickSub = !!moves;
    if (moves) state.stats.ticksWithSubMoves++;

    if (moves && moves.length > 0) {
      let cursor = 0;
      for (let i = 0; i < moves.length; i++) {
        const ev = moves[i];
        const f = clamp01(ev.frac);
        const span = f - cursor;
        if (span > 1e-6) {
          const prev = i === 0 ? { x: state.input.wishDir.x, z: state.input.wishDir.z, crouch: state.crouchHeld } : moves[i - 1];
          moveSegment(prev.x, prev.z, prev.crouch, false, span * dt);
        }
        cursor = Math.max(cursor, f);
      }
      const last = moves[moves.length - 1];
      const tail = 1 - cursor;
      const jmp = jump && last.frac <= 0.999;
      if (tail > 1e-6) moveSegment(last.x, last.z, last.crouch, jmp, tail * dt);
      // store current input for next tick
      state.input.wishDir.x = last.x; state.input.wishDir.z = last.z; state.input.crouch = last.crouch;
      state.pendingMoves.length = 0;
    } else {
      moveSegment(state.input.wishDir.x, state.input.wishDir.z, state.crouchHeld, !!jump, dt);
    }

    updateTag(dt);
  }

  function advance(dt) {
    const clamped = Math.min(dt, 0.05);
    state.accumulator += clamped;
    let guard = 0;
    while (state.accumulator >= fixedDt && guard < 16) {
      processTick();
      state.accumulator -= fixedDt;
      guard++;
    }
    if (guard >= 16) state.accumulator = 0;
  }

  // Interpolated render state for smooth animation between fixed ticks.
  function copyKinematics(out = {}) {
    out.pos = state.pos;
    out.vel = state.vel;
    out.onGround = state.onGround;
    out.crouchBlend = state.crouchBlend;
    out.capsuleHeight = capsuleHeight();
    out.eyeHeight = eyeHeight();
    out.maxSpeed = getMaxSpeed();
    out.tagFactor = state.tagFactor;
    return out;
  }

  return {
    state,
    get preset() { return preset; },
    get fixedDt() { return fixedDt; },
    get tickHz() { return tickHz; },
    setPreset,
    setWorld({ bounds, colliders, stepHeight, capsuleRadius } = {}) {
      if (bounds !== undefined) world.bounds = bounds;
      if (colliders !== undefined) world.colliders = colliders || [];
      if (stepHeight !== undefined) world.stepHeight = stepHeight;
      if (capsuleRadius !== undefined) world.radius = capsuleRadius;
    },
    resolveWorld,
    get world() { return world; },
    setInput,
    queueMove,
    queueJump,
    subtickFrac,
    applyTag,
    advance,
    copyKinematics,
    getMaxSpeed,
    capsuleHeight,
    eyeHeight,
    getEyePosition,
    groundHeightAt,
  };
}

// Build a world-space normalized wish direction from local input and a yaw (forward = +Z at yaw 0).
export function wishDirFromInput(forwardAxis, rightAxis, yaw, out = { x: 0, z: 0 }) {
  // forward = (sin yaw, 0, cos yaw); right = cross(forward, up) = (-cos yaw, 0, sin yaw)
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = -Math.cos(yaw), rz = Math.sin(yaw);
  let x = fx * forwardAxis + rx * rightAxis;
  let z = fz * forwardAxis + rz * rightAxis;
  const l = Math.hypot(x, z);
  if (l > 1e-6) { x /= l; z /= l; } else { x = 0; z = 0; }
  out.x = x; out.z = z;
  return out;
}
