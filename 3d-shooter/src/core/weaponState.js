// 3d-shooter/src/core/weaponState.js
// Upper-body action state shared by AnimGraph 2 and the 1P viewmodel:
// categories, deploy (draw-lock), reload timeline synced to ammo fill, fire cooldown, burst,
// melee combo, interruptible inspect, throw charge/release, hand-swap re-equip lock, recoil reset timing.

import { MOVEMENT_PRESETS, VIEWMODEL } from './config.js';
import { clamp01, mix } from './textures.js';

export const WEAPON_CATEGORIES = Object.freeze({
  rifle: Object.freeze({
    key: 'rifle', label: 'Test Carbine (rifle)',
    magSize: 30, reserve: 150, fireIntervalMs: 96, auto: true,
    reloadMs: 2100,
    reloadEvents: Object.freeze({ magOutMs: 220, magInMs: 1020, fillEndMs: 1340, boltMs: 1580 }),
    recoilPitch: 0.62, recoilYaw: 0.20, kick: 1.0,
    deployMs: 520, inspectMs: 2300, throwChargeMs: 900,
    melee: Object.freeze([
      Object.freeze({ durMs: 340, kind: 'butt' }),
      Object.freeze({ durMs: 360, kind: 'swing' }),
      Object.freeze({ durMs: 430, kind: 'strike' }),
    ]),
    baseDamage: 33,
  }),
  pistol: Object.freeze({
    key: 'pistol', label: 'Test Sidearm (pistol)',
    magSize: 15, reserve: 60, fireIntervalMs: 150, auto: false,
    reloadMs: 1700,
    reloadEvents: Object.freeze({ magOutMs: 180, magInMs: 860, fillEndMs: 1120, boltMs: 1260 }),
    recoilPitch: 0.85, recoilYaw: 0.28, kick: 0.9,
    deployMs: 420, inspectMs: 1900, throwChargeMs: 800,
    melee: Object.freeze([
      Object.freeze({ durMs: 320, kind: 'butt' }),
      Object.freeze({ durMs: 340, kind: 'swing' }),
      Object.freeze({ durMs: 380, kind: 'strike' }),
    ]),
    baseDamage: 30,
  }),
  heavy: Object.freeze({
    key: 'heavy', label: 'Test LMG (heavy)',
    magSize: 100, reserve: 200, fireIntervalMs: 110, auto: true,
    reloadMs: 2900,
    reloadEvents: Object.freeze({ magOutMs: 320, magInMs: 1500, fillEndMs: 1900, boltMs: 2200 }),
    recoilPitch: 0.78, recoilYaw: 0.30, kick: 1.25,
    deployMs: 700, inspectMs: 2600, throwChargeMs: 1000,
    melee: Object.freeze([
      Object.freeze({ durMs: 420, kind: 'butt' }),
      Object.freeze({ durMs: 430, kind: 'swing' }),
      Object.freeze({ durMs: 520, kind: 'strike' }),
    ]),
    baseDamage: 27,
  }),
  none: Object.freeze({
    key: 'none', label: 'Unarmed / melee only',
    magSize: 0, reserve: 0, fireIntervalMs: 250, auto: false,
    reloadMs: 0, reloadEvents: Object.freeze({ magOutMs: 0, magInMs: 0, fillEndMs: 0, boltMs: 0 }),
    recoilPitch: 0, recoilYaw: 0, kick: 0,
    deployMs: 260, inspectMs: 0, throwChargeMs: 900,
    melee: Object.freeze([
      Object.freeze({ durMs: 340, kind: 'strike' }),
      Object.freeze({ durMs: 360, kind: 'swing' }),
      Object.freeze({ durMs: 430, kind: 'strike' }),
    ]),
    baseDamage: 40,
  }),
});

export function createWeaponState(opts = {}) {
  const presetRef = opts.presetRef || { current: 'cs2' };
  let category = opts.category || 'rifle';
  let def = WEAPON_CATEGORIES[category] || WEAPON_CATEGORIES.rifle;
  const listeners = new Set();

  const W = {
    category,
    ammoInMag: def.magSize,
    reserve: def.reserve,
    fireCd: 0,
    triggerHeld: false,
    deploy: { active: false, t: 0, dur: def.deployMs / 1000 },
    reload: { active: false, t: 0, dur: def.reloadMs / 1000, fired: {}, ammoAtStart: 0, ammoFill: 0 },
    melee: { active: false, t: 0, dur: 0, index: 0, queued: false, kind: 'strike' },
    inspect: { active: false, t: 0, dur: 0 },
    throw: { charging: false, t: 0, dur: def.throwChargeMs / 1000, charge: 0, releaseT: -1, releaseDur: 0.34 },
    swap: { side: 'right', lock: 0, lockDur: VIEWMODEL.swapLockMs / 1000 },
    recoil: { pitch: 0, yaw: 0, hold: 0 },
    shotSeq: 0, // increments on every fired shot (AnimGraph kick hook)
    lastEvent: '',
  };

  function emit(type, data) {
    W.lastEvent = type;
    for (const fn of listeners) fn(type, data);
  }
  function onEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  function recoilResetS() {
    const p = MOVEMENT_PRESETS[presetRef.current] || MOVEMENT_PRESETS.cs2;
    return p.recoilResetMs / 1000;
  }

  function setCategory(cat) {
    if (!WEAPON_CATEGORIES[cat]) return;
    category = cat;
    def = WEAPON_CATEGORIES[cat];
    W.category = cat;
    W.ammoInMag = def.magSize;
    W.reserve = def.reserve;
    W.reload.active = false;
    W.melee.active = false;
    W.inspect.active = false;
    W.throw.charging = false; W.throw.charge = 0; W.throw.releaseT = -1;
    W.fireCd = 0;
    W.recoil.pitch = 0; W.recoil.yaw = 0; W.recoil.hold = 0;
    if (def.magSize > 0) triggerDeploy(def.deployMs / 1000);
  }

  function triggerDeploy(dur) {
    if (W.category === 'none') { W.deploy.active = false; return; }
    W.deploy.active = true; W.deploy.t = 0; W.deploy.dur = dur ?? def.deployMs / 1000;
    emit('deploy');
  }

  function cancelInspect() {
    if (W.inspect.active) { W.inspect.active = false; W.inspect.t = 0; emit('inspectEnd'); }
  }

  function busy() { return W.deploy.active || W.reload.active || W.melee.active; }

  function startReload() {
    if (busy() || W.throw.charging || W.throw.releaseT >= 0) return false;
    if (W.category === 'none' || W.reload.active) return false;
    if (W.ammoInMag >= def.magSize || W.reserve <= 0) return false;
    cancelInspect();
    W.reload.active = true; W.reload.t = 0; W.reload.dur = def.reloadMs / 1000;
    W.reload.fired = { magOut: false, magIn: false, bolt: false };
    W.reload.ammoAtStart = W.ammoInMag;
    W.reload.ammoFill = 0;
    emit('reloadStart');
    return true;
  }

  function canFire() {
    if (W.category === 'none' || def.magSize === 0) return false;
    if (W.deploy.active || W.reload.active || W.melee.active) return false;
    if (W.throw.charging || W.throw.releaseT >= 0) return false;
    if (W.swap.lock > 0) return false;
    if (W.fireCd > 0) return false;
    return W.ammoInMag > 0;
  }

  function tryFire() {
    if (!canFire()) {
      if (W.ammoInMag <= 0 && !busy()) startReload();
      return false;
    }
    cancelInspect();
    W.ammoInMag--;
    W.fireCd = def.fireIntervalMs / 1000;
    W.recoil.pitch += def.recoilPitch;
    W.recoil.yaw += (Math.random() * 2 - 1) * def.recoilYaw;
    W.recoil.hold = recoilResetS();
    W.shotSeq++;
    emit('fire', { ammoInMag: W.ammoInMag });
    return true;
  }

  function setTrigger(held) { W.triggerHeld = !!held; }

  function startInspect() {
    if (W.category === 'none' || busy() || W.throw.charging || W.throw.releaseT >= 0) return false;
    if (W.inspect.active) { cancelInspect(); return false; }
    W.inspect.active = true; W.inspect.t = 0; W.inspect.dur = def.inspectMs / 1000;
    emit('inspectStart');
    return true;
  }

  function startMelee() {
    if (W.deploy.active || W.reload.active || W.throw.charging || W.throw.releaseT >= 0) return false;
    cancelInspect();
    if (W.melee.active) { W.melee.queued = true; return true; }
    const hit = def.melee[0];
    W.melee.active = true; W.melee.t = 0; W.melee.dur = hit.durMs / 1000; W.melee.index = 0; W.melee.queued = false; W.melee.kind = hit.kind;
    emit('melee', { index: 0, kind: hit.kind });
    return true;
  }

  function startThrow() {
    if (busy() || W.throw.charging || W.throw.releaseT >= 0) return false;
    cancelInspect();
    W.throw.charging = true; W.throw.t = 0; W.throw.dur = def.throwChargeMs / 1000; W.throw.charge = 0;
    emit('throwStart');
    return true;
  }

  function releaseThrow() {
    if (!W.throw.charging) return false;
    W.throw.charging = false;
    W.throw.releaseT = 0;
    emit('throwRelease', { charge: W.throw.charge });
    return true;
  }

  function requestSwapHand() {
    if (W.swap.lock > 0 || W.reload.active || W.deploy.active) return false;
    W.swap.side = W.swap.side === 'right' ? 'left' : 'right';
    W.swap.lock = W.swap.lockDur;
    W.deploy.active = true; W.deploy.t = 0; W.deploy.dur = W.swap.lockDur; // re-equip lock plays the draw animation
    emit('swap', { side: W.swap.side });
    return true;
  }

  function update(dt) {
    dt = Math.min(dt, 0.05);
    if (W.fireCd > 0) W.fireCd = Math.max(0, W.fireCd - dt);
    if (W.swap.lock > 0) W.swap.lock = Math.max(0, W.swap.lock - dt);

    // Deploy (draw-lock)
    if (W.deploy.active) {
      W.deploy.t += dt;
      if (W.deploy.t >= W.deploy.dur) {
        W.deploy.active = false;
        emit('deployed');
      }
    }

    // Reload timeline: timestamps synced to ammo fill
    if (W.reload.active) {
      W.reload.t += dt;
      const ms = W.reload.t * 1000;
      const ev = def.reloadEvents;
      if (!W.reload.fired.magOut && ms >= ev.magOutMs) { W.reload.fired.magOut = true; emit('magOut'); }
      if (!W.reload.fired.magIn && ms >= ev.magInMs) { W.reload.fired.magIn = true; emit('magIn'); }
      if (ms >= ev.magInMs && ms <= ev.fillEndMs) {
        W.reload.ammoFill = clamp01((ms - ev.magInMs) / Math.max(1, ev.fillEndMs - ev.magInMs));
        const need = Math.min(def.magSize - W.reload.ammoAtStart, W.reserve);
        W.ammoInMag = W.reload.ammoAtStart + Math.floor(need * W.reload.ammoFill);
      }
      if (!W.reload.fired.bolt && ms >= ev.boltMs) { W.reload.fired.bolt = true; emit('bolt'); }
      if (W.reload.t >= W.reload.dur) {
        const need = Math.min(def.magSize - W.reload.ammoAtStart, W.reserve);
        W.ammoInMag = W.reload.ammoAtStart + need;
        W.reserve -= need;
        W.reload.active = false;
        W.reload.ammoFill = 1;
        emit('reloadDone');
      }
    }

    // Melee combo
    if (W.melee.active) {
      W.melee.t += dt;
      if (W.melee.t >= W.melee.dur) {
        const nextIdx = W.melee.queued ? (W.melee.index + 1) % def.melee.length : -1;
        if (nextIdx >= 0) {
          const hit = def.melee[nextIdx];
          W.melee.t = 0; W.melee.dur = hit.durMs / 1000; W.melee.index = nextIdx; W.melee.queued = false; W.melee.kind = hit.kind;
          emit('melee', { index: nextIdx, kind: hit.kind });
        } else {
          W.melee.active = false;
          emit('meleeEnd');
        }
      }
    }

    // Inspect (upper-body only, interruptible)
    if (W.inspect.active) {
      W.inspect.t += dt;
      if (W.inspect.t >= W.inspect.dur) cancelInspect();
    }

    // Throw charge / release
    if (W.throw.charging) {
      W.throw.t += dt;
      W.throw.charge = clamp01(W.throw.t / W.throw.dur);
    }
    if (W.throw.releaseT >= 0) {
      W.throw.releaseT += dt;
      if (W.throw.releaseT >= W.throw.releaseDur) W.throw.releaseT = -1;
    }

    // Recoil reset timing
    if (W.recoil.hold > 0) {
      W.recoil.hold = Math.max(0, W.recoil.hold - dt);
    } else {
      const k = Math.exp(-dt / 0.05);
      W.recoil.pitch *= k; W.recoil.yaw *= k;
      if (Math.abs(W.recoil.pitch) < 0.001) W.recoil.pitch = 0;
      if (Math.abs(W.recoil.yaw) < 0.001) W.recoil.yaw = 0;
    }
  }

  // Progress helpers for AnimGraph / viewmodel
  const api = {
    get def() { return def; },
    get category() { return category; },
    get side() { return W.swap.side; },
    get state() { return W; },
    onEvent,
    setCategory,
    triggerDeploy,
    startReload,
    tryFire,
    canFire,
    setTrigger,
    startInspect,
    cancelInspect,
    startMelee,
    startThrow,
    releaseThrow,
    requestSwapHand,
    update,
    recoilResetS,
    // Reload progress helpers
    deployProgress() { return W.deploy.active ? clamp01(W.deploy.t / W.deploy.dur) : 1; },
    reloadActive() { return W.reload.active; },
    reloadProgress() { return W.reload.active ? clamp01(W.reload.t / W.reload.dur) : 0; },
    reloadPhase() {
      if (!W.reload.active) return 'none';
      const ms = W.reload.t * 1000, ev = def.reloadEvents;
      if (ms < ev.magOutMs) return 'magOut';
      if (ms < ev.magInMs) return 'magSwapping';
      if (ms < ev.fillEndMs) return 'magIn';
      if (ms < ev.boltMs) return 'bolt';
      return 'settle';
    },
    ammoFill() {
      if (W.reload.active) return W.reload.ammoFill;
      return def.magSize > 0 ? W.ammoInMag / def.magSize : 0;
    },
    meleeProgress() { return W.melee.active ? clamp01(W.melee.t / W.melee.dur) : 0; },
    inspectProgress() { return W.inspect.active ? clamp01(W.inspect.t / W.inspect.dur) : 0; },
    throwCharge() { return W.throw.charge; },
    throwProgress() { return W.throw.charging ? clamp01(W.throw.t / W.throw.dur) : 0; },
    throwRelease() { return W.throw.releaseT >= 0 ? clamp01(W.throw.releaseT / W.throw.releaseDur) : -1; },
    fireCooldownFrac() { return def.fireIntervalMs > 0 ? clamp01(W.fireCd / (def.fireIntervalMs / 1000)) : 0; },
    mix,
  };
  if (def.magSize > 0) triggerDeploy(opts.skipInitialDeploy ? 0.0001 : def.deployMs / 1000);
  return api;
}
