// 3d-shooter/src/core/abilityState.js
// Unarmed ability / pose state shared by AnimGraph 2 and the 1P hands pass.
// Zero guns, zero ammo, zero reloads: every entry is a superhero pose or power trigger.
// Actions: IDLE, POWER / CAST, STRIKE / MELEE (3-hit combo), GUARD, DASH, CROUCH, JUMP, INSPECT / EMOTE.

import { clamp01 } from './textures.js';

export const ABILITIES = Object.freeze({
  idle: Object.freeze({ key: 'idle', label: 'IDLE', kind: 'idle', durMs: 0 }),
  power: Object.freeze({ key: 'power', label: 'POWER / CAST', kind: 'cast', durMs: 760, kick: 1.0 }),
  strike: Object.freeze({
    key: 'strike', label: 'STRIKE / MELEE', kind: 'strike', durMs: 340,
    combo: Object.freeze([
      Object.freeze({ durMs: 320, kind: 'jab' }),
      Object.freeze({ durMs: 340, kind: 'hook' }),
      Object.freeze({ durMs: 460, kind: 'upper' }),
    ]),
  }),
  guard: Object.freeze({ key: 'guard', label: 'GUARD', kind: 'guard', durMs: 0 }),
  dash: Object.freeze({ key: 'dash', label: 'DASH', kind: 'dash', durMs: 320 }),
  crouch: Object.freeze({ key: 'crouch', label: 'CROUCH', kind: 'posture', durMs: 0 }),
  jump: Object.freeze({ key: 'jump', label: 'JUMP', kind: 'posture', durMs: 0 }),
  emote: Object.freeze({ key: 'emote', label: 'INSPECT / EMOTE', kind: 'emote', durMs: 1700 }),
});

export function createAbilityState(opts = {}) {
  const listeners = new Set();
  const W = {
    action: 'idle',
    cast: { active: false, t: 0, dur: ABILITIES.power.durMs / 1000, kick: ABILITIES.power.kick },
    strike: { active: false, t: 0, dur: 0, index: 0, queued: false, kind: 'jab' },
    guard: { held: !!opts.guard, blend: opts.guard ? 1 : 0 },
    dash: { active: false, t: 0, dur: ABILITIES.dash.durMs / 1000 },
    emote: { active: false, t: 0, dur: ABILITIES.emote.durMs / 1000 },
    castSeq: 0, // increments on every power cast (AnimGraph kick / web-shooter / eyeSquint hook)
    eventSeq: 0,
    lastEvent: '',
  };

  function emit(type, data) {
    W.lastEvent = type;
    W.eventSeq++;
    for (const fn of listeners) fn(type, data);
  }
  function onEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  function cancelEmote() {
    if (W.emote.active) { W.emote.active = false; W.emote.t = 0; emit('emoteEnd'); }
  }
  function cancelDash() {
    if (W.dash.active) { W.dash.active = false; W.dash.t = 0; }
  }

  function startCast() {
    cancelEmote();
    if (W.cast.active && W.cast.t < W.cast.dur * 0.35) return false;
    W.cast.active = true; W.cast.t = 0; W.cast.dur = ABILITIES.power.durMs / 1000; W.cast.kick = ABILITIES.power.kick;
    W.castSeq++;
    W.action = 'power';
    emit('cast');
    return true;
  }

  function startStrike() {
    cancelEmote();
    cancelDash();
    if (W.strike.active) { W.strike.queued = true; return true; }
    const hit = ABILITIES.strike.combo[0];
    W.strike.active = true; W.strike.t = 0; W.strike.dur = hit.durMs / 1000;
    W.strike.index = 0; W.strike.queued = false; W.strike.kind = hit.kind;
    W.action = 'strike';
    emit('strike', { index: 0, kind: hit.kind });
    return true;
  }

  function startDash() {
    cancelEmote();
    W.dash.active = true; W.dash.t = 0; W.dash.dur = ABILITIES.dash.durMs / 1000;
    W.action = 'dash';
    emit('dash');
    return true;
  }

  function startEmote() {
    if (W.emote.active) { cancelEmote(); return false; }
    if (W.strike.active) return false;
    cancelDash();
    W.emote.active = true; W.emote.t = 0; W.emote.dur = ABILITIES.emote.durMs / 1000;
    W.action = 'emote';
    emit('emoteStart');
    return true;
  }

  function setGuard(held) {
    W.guard.held = !!held;
    if (W.guard.held) { cancelEmote(); W.action = 'guard'; }
    emit(W.guard.held ? 'guardStart' : 'guardEnd');
    return W.guard.held;
  }

  function reset() {
    W.cast.active = false; W.cast.t = 0;
    W.strike.active = false; W.strike.queued = false;
    W.guard.held = false;
    W.dash.active = false; W.dash.t = 0;
    W.emote.active = false; W.emote.t = 0;
    W.action = 'idle';
    emit('idle');
  }

  // trigger(key) — 'idle' clears all actions; 'guard' toggles; others start their timeline.
  function trigger(key, on = undefined) {
    switch (key) {
      case 'idle': reset(); return true;
      case 'power': return startCast();
      case 'strike': return startStrike();
      case 'guard': return setGuard(on === undefined ? !W.guard.held : !!on);
      case 'dash': return startDash();
      case 'emote': return startEmote();
      case 'crouch':
      case 'jump': emit(key); return true;
      default: return false;
    }
  }

  function update(dt) {
    dt = Math.min(dt, 0.05);
    // guard hold blend
    const gt = W.guard.held ? 1 : 0;
    W.guard.blend += (gt - W.guard.blend) * Math.min(1, dt * 14);
    if (Math.abs(W.guard.blend - gt) < 0.001) W.guard.blend = gt;

    // power cast timeline
    if (W.cast.active) {
      W.cast.t += dt;
      if (W.cast.t >= W.cast.dur) { W.cast.active = false; W.cast.t = 0; emit('castEnd'); }
    }
    // strike combo chain (press again to queue the next hit)
    if (W.strike.active) {
      W.strike.t += dt;
      if (W.strike.t >= W.strike.dur) {
        const combo = ABILITIES.strike.combo;
        const nextIdx = W.strike.queued ? (W.strike.index + 1) % combo.length : -1;
        if (nextIdx >= 0) {
          const hit = combo[nextIdx];
          W.strike.t = 0; W.strike.dur = hit.durMs / 1000; W.strike.index = nextIdx; W.strike.queued = false; W.strike.kind = hit.kind;
          emit('strike', { index: nextIdx, kind: hit.kind });
        } else {
          W.strike.active = false; W.strike.t = 0;
          emit('strikeEnd');
        }
      }
    }
    // dash
    if (W.dash.active) {
      W.dash.t += dt;
      if (W.dash.t >= W.dash.dur) { W.dash.active = false; W.dash.t = 0; emit('dashEnd'); }
    }
    // inspect / emote
    if (W.emote.active) {
      W.emote.t += dt;
      if (W.emote.t >= W.emote.dur) { W.emote.active = false; W.emote.t = 0; emit('emoteEnd'); }
    }

    // current action label source
    if (W.strike.active) W.action = 'strike';
    else if (W.cast.active) W.action = 'power';
    else if (W.dash.active) W.action = 'dash';
    else if (W.emote.active) W.action = 'emote';
    else if (W.guard.held || W.guard.blend > 0.05) W.action = 'guard';
    else W.action = 'idle';
  }

  function activeLabel() {
    if (W.strike.active) return `STRIKE ${W.strike.index + 1}/${ABILITIES.strike.combo.length} (${W.strike.kind})`;
    if (W.cast.active) return `POWER / CAST ${(castProgress() * 100).toFixed(0)}%`;
    if (W.dash.active) return `DASH ${(dashProgress() * 100).toFixed(0)}%`;
    if (W.emote.active) return `INSPECT / EMOTE ${(emoteProgress() * 100).toFixed(0)}%`;
    if (W.guard.held || W.guard.blend > 0.05) return 'GUARD';
    return 'IDLE';
  }

  // progress helpers for AnimGraph / 1P hands pass
  function castProgress() { return W.cast.active ? clamp01(W.cast.t / W.cast.dur) : 0; }
  function strikeProgress() { return W.strike.active ? clamp01(W.strike.t / W.strike.dur) : 0; }
  function guardBlend() { return clamp01(W.guard.blend); }
  function dashProgress() { return W.dash.active ? clamp01(W.dash.t / W.dash.dur) : 0; }
  function emoteProgress() { return W.emote.active ? clamp01(W.emote.t / W.emote.dur) : 0; }

  const api = {
    get def() { return ABILITIES[W.action] || ABILITIES.idle; },
    get action() { return W.action; },
    get state() { return W; },
    onEvent,
    trigger,
    reset,
    update,
    activeLabel,
    castProgress,
    strikeProgress,
    guardBlend,
    dashProgress,
    emoteProgress,
    castActive() { return W.cast.active; },
    strikeActive() { return W.strike.active; },
    dashActive() { return W.dash.active; },
    emoteActive() { return W.emote.active; },
    isBusy() { return W.strike.active || W.cast.active || W.dash.active; },
  };
  if (opts.guard) setGuard(true);
  return api;
}
