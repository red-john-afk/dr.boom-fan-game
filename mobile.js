/* ==========================================================================
   DOOM'S CAMPAIGN — mobile touch controls, HUD bridge and haptics
   Pure ES module. Desktop mouse/keyboard play is untouched: nothing here
   activates until a coarse pointer or the first real touch is detected.

   Left thumb: floating comic-ink joystick with an over-pull Dash zone.
     - 0 .. 0.15 R      neutral deadzone
     - 0.15 R .. 1.0 R  proportional 360° walk speed (0 .. 100%)
     - 1.0 R .. 1.38 R  100% walk speed + elastic tension visuals
     - >= 1.38 R        DASH ZONE: ALWAYS full 100% walk vector; fires Dash
                        only if ready AND armed, otherwise keeps walking
   Right thumb: SIPHON and ULT buttons (an empty pocket is left for a future
   Parry button). Pause, Fullscreen and Mute live in the slim top bar.
   Open arena: a dedicated shooting finger (firePointerId) aims at its exact
   world point and fires manual emerald bolts ONLY while held. It never auto-
   aims and never auto-fires. Joystick, dash and dash cooldown never stop it.
   ========================================================================== */

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Joystick geometry. Distances are multiples of the base walk radius R. */
export const MOBILE_TUNING = {
  R_LANDSCAPE: 50,      // base walk radius in px, landscape
  R_PORTRAIT: 42,       // base walk radius in px, portrait
  DEADZONE: 0.15,       // 0 .. 0.15 R: neutral
  FULL_WALK: 1.0,       // 1.0 R: 100% walk speed
  TENSION_END: 1.38,    // 1.0 R .. 1.38 R: full walk + elastic tension
  DASH_ZONE: 1.38,      // >= 1.38 R: dash zone
  REARM: 1.15,          // <= 1.15 R (or thumb lift) re-arms Dash
  EDGE_CLAMP: 1.6,      // stick center stays >= 1.6 R from every screen edge
  PORTRAIT_ZOOM: 0.86,  // portrait camera zoom-out factor
  PORTRAIT_EXTRA_W: 1.18, // portrait world is 18% wider (flanking room)
};

/**
 * Dash re-arm policy.
 * false (default): Dash fires only on the pull that crosses into the dash zone
 *   while armed. If Dash is cooling down, the pull is consumed and Doom keeps
 *   walking at 100%. Finishing the cooldown mid-hold never auto-dashes.
 * true: Dash fires again the moment the cooldown ends while held in-zone.
 */
export const AUTO_DASH_ON_READY = false;

/* ------------------------------ haptics -------------------------------- */

/** Safe vibration helper. Silent no-op when the device has no vibrator. */
export function haptic(pattern) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch (err) { /* ignore blocked vibration */ }
}

let lastKillHaptic = 0;
/** Enemy-kill buzz, throttled to one pulse per 80 ms so multi-kills stay safe. */
export function hapticKill() {
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (now - lastKillHaptic < 80) return;
  lastKillHaptic = now;
  haptic(10);
}

/* ------------------------------ helpers -------------------------------- */

const $ = (id) => document.getElementById(id);

function makeSafeProbe() {
  const probe = document.createElement('div');
  probe.id = 'safeAreaProbe';
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = [
    'position:fixed', 'top:0', 'left:0', 'width:0', 'height:0', 'visibility:hidden',
    'pointer-events:none',
    'padding-top:env(safe-area-inset-top)',
    'padding-right:env(safe-area-inset-right)',
    'padding-bottom:env(safe-area-inset-bottom)',
    'padding-left:env(safe-area-inset-left)',
  ].join(';');
  document.body.appendChild(probe);
  return probe;
}

/* ------------------------------ controls ------------------------------- */

export class MobileControls {
  constructor(opts = {}) {
    this.opts = opts;
    this.renderer = opts.renderer || null;
    this.audio = opts.audio || null;
    this.getGame = opts.getGame || (() => null);
    this.getScreen = opts.getScreen || (() => 'entry');

    this.touchMode = false;
    this.portrait = window.innerHeight >= window.innerWidth;
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.safe = { t: 0, r: 0, b: 0, l: 0 };
    this.joyR = MOBILE_TUNING.R_LANDSCAPE;
    this.defX = 0;
    this.defY = 0;
    this.layerDpr = 1;

    this.joy = { id: null, sx: 0, sy: 0, ox: 0, oy: 0, ux: 0, uy: 0, dist: 0, raw: 0, mag: 0, active: false };
    // Dedicated manual shooting finger, separate from joystick and buttons.
    this.firePointerId = null;
    this.fireX = 0;
    this.fireY = 0;
    this.dashArmed = true;
    this.pulseT = 0;

    this.el = {
      ui: $('mobileUi'),
      mtop: $('mtop'),
      capture: $('touchCapture'),
      layer: $('touchLayer'),
      siphon: $('tSiphon'),
      ult: $('tUlt'),
      ultName: $('tUltName'),
      pause: $('mPauseBtn'),
      full: $('mFullBtn'),
      mute: $('mMuteBtn'),
      muteIcon: $('mMuteIcon'),
      hpTrail: $('mHpTrail'),
      hpFill: $('mHpFill'),
      xpFill: $('mXpFill'),
      node: $('mNode'),
      foes: $('mFoes'),
      score: $('mScore'),
      ns: $('mNs'),
      allies: $('mAllies'),
    };
    this.tctx = this.el.layer ? this.el.layer.getContext('2d') : null;
    this.probe = makeSafeProbe();

    this._bind();
    this.layout();
    if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      this.setTouch(true);
    }
  }

  /* --------------------------- detection ----------------------------- */

  _bind() {
    const onFirstTouch = () => this.setTouch(true);
    window.addEventListener('touchstart', onFirstTouch, { capture: true, passive: true });
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.setTouch(true);
    }, { capture: true, passive: true });

    const cap = this.el.capture;
    if (cap) {
      cap.addEventListener('pointerdown', (e) => this._onDown(e));
      cap.addEventListener('pointermove', (e) => this._onMove(e));
      cap.addEventListener('pointerup', (e) => this._onUp(e));
      cap.addEventListener('pointercancel', (e) => this._onUp(e));
      cap.addEventListener('lostpointercapture', (e) => this._onUp(e));
    }

    const tap = (node, fn) => {
      if (!node) return;
      node.addEventListener('click', (e) => {
        e.preventDefault();
        if (this.audio && this.audio.unlock) this.audio.unlock();
        fn(e);
      });
    };
    tap(this.el.siphon, () => this._toggleSiphon());
    tap(this.el.ult, () => this._triggerUlt());
    tap(this.el.pause, () => { if (this.opts.onPauseRequest) this.opts.onPauseRequest(); });
    tap(this.el.mute, () => { if (this.opts.onToggleMute) this.opts.onToggleMute(); });
    tap(this.el.full, () => this.toggleFullscreen());

    window.addEventListener('resize', () => { this.layout(); this.clearTouches(); });
    window.addEventListener('orientationchange', () => { this.layout(); this.clearTouches(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clearTouches();
    });
    document.addEventListener('fullscreenchange', () => this.refreshFullscreenButton());
    document.addEventListener('webkitfullscreenchange', () => this.refreshFullscreenButton());
    window.addEventListener('blur', () => this.clearTouches());
  }

  isTouch() {
    return this.touchMode;
  }

  isPortrait() {
    return this.portrait;
  }

  setTouch(on) {
    const next = !!on;
    if (this.touchMode === next) return;
    this.touchMode = next;
    document.documentElement.dataset.touch = next ? 'on' : 'off';
    if (next) {
      this.layout();
      this.refreshFullscreenButton();
    } else {
      this.clearTouches();
    }
    if (this.opts.onTouchMode) this.opts.onTouchMode(next);
  }

  /* ---------------------------- layout ------------------------------- */

  readSafe() {
    try {
      const cs = getComputedStyle(this.probe);
      return {
        t: parseFloat(cs.paddingTop) || 0,
        r: parseFloat(cs.paddingRight) || 0,
        b: parseFloat(cs.paddingBottom) || 0,
        l: parseFloat(cs.paddingLeft) || 0,
      };
    } catch (err) {
      return { t: 0, r: 0, b: 0, l: 0 };
    }
  }

  layout() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.vw = w;
    this.vh = h;
    this.portrait = h >= w;
    const root = document.documentElement;
    root.dataset.orient = this.portrait ? 'portrait' : 'landscape';
    root.dataset.touch = this.touchMode ? 'on' : 'off';

    this.safe = this.readSafe();
    const R = this.portrait ? MOBILE_TUNING.R_PORTRAIT : MOBILE_TUNING.R_LANDSCAPE;
    this.joyR = R;
    const clampD = MOBILE_TUNING.EDGE_CLAMP * R;
    this.defX = clamp(this.safe.l + 1.9 * R + 10, this.safe.l + clampD, Math.max(this.safe.l + clampD, w - this.safe.r - clampD));
    this.defY = clamp(h - this.safe.b - 1.9 * R - 10, this.safe.t + clampD, Math.max(this.safe.t + clampD, h - this.safe.b - clampD));

    const layer = this.el.layer;
    if (layer) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      this.layerDpr = dpr;
      layer.width = Math.max(1, Math.round(w * dpr));
      layer.height = Math.max(1, Math.round(h * dpr));
    }
    if (this.joy.active) {
      // Keep an active stick inside the freshly clamped glass room.
      this.joy.ox = clamp(this.joy.ox, this.safe.l + clampD, Math.max(this.safe.l + clampD, w - this.safe.r - clampD));
      this.joy.oy = clamp(this.joy.oy, this.safe.t + clampD, Math.max(this.safe.t + clampD, h - this.safe.b - clampD));
    }
  }

  /** Screen regions covered by mobile chrome; edge arrows stay inside them. */
  getHudInsets() {
    const s = this.safe;
    return { top: s.t + (this.portrait ? 68 : 42), right: s.r, bottom: s.b + 6, left: s.l };
  }

  /* ------------------------- pointer tracking ------------------------ */

  inJoyZone(x, y) {
    return x <= this.vw * 0.48 && y >= this.vh * 0.36;
  }

  _onDown(e) {
    if (!this.touchMode || e.pointerType === 'mouse') return;
    const g = this.getGame();
    if (this.getScreen() !== 'stage' || !g) return;
    e.preventDefault();
    const x = e.clientX;
    const y = e.clientY;
    // Left-lower joystick zone is movement only: starting a walk never fires.
    if (this.inJoyZone(x, y)) {
      if (!this.joy.active) {
        try { this.el.capture.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        this._startJoy(e);
      }
      return;
    }
    if (g.state !== 'playing') return;
    // Open arena: take this finger as the manual shooting pointer. Touching
    // the arena while Siphon Mode is ON cancels the beam and resumes manual
    // gauntlet fire at once (desktop left-click parity).
    if (g.player && g.player.siphonOn) this._cancelSiphon();
    if (this.firePointerId === null) {
      this.firePointerId = e.pointerId;
      this.fireX = x;
      this.fireY = y;
      try { this.el.capture.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (this.audio && this.audio.unlock) this.audio.unlock();
    }
  }

  _startJoy(e) {
    const R = this.joyR;
    const clampD = MOBILE_TUNING.EDGE_CLAMP * R;
    const safe = this.safe;
    const ox = clamp(e.clientX, safe.l + clampD, Math.max(safe.l + clampD, this.vw - safe.r - clampD));
    const oy = clamp(e.clientY, safe.t + clampD, Math.max(safe.t + clampD, this.vh - safe.b - clampD));
    this.joy.id = e.pointerId;
    this.joy.sx = e.clientX;
    this.joy.sy = e.clientY;
    this.joy.ox = ox;
    this.joy.oy = oy;
    this.joy.ux = 0;
    this.joy.uy = 0;
    this.joy.dist = 0;
    this.joy.raw = 0;
    this.joy.mag = 0;
    this.joy.active = true;
    this.dashArmed = true;
    this._evaluateDash();
  }

  _onMove(e) {
    if (!this.touchMode) return;
    if (e.pointerId === this.joy.id) {
      if (e.cancelable) e.preventDefault();
      const dx = e.clientX - this.joy.sx;
      const dy = e.clientY - this.joy.sy;
      const dist = Math.hypot(dx, dy);
      this.joy.dist = dist;
      if (dist > 0.001) {
        this.joy.ux = dx / dist;
        this.joy.uy = dy / dist;
      }
      const raw = dist / this.joyR;
      this.joy.raw = raw;
      const dz = MOBILE_TUNING.DEADZONE;
      // 0 .. deadzone: neutral. deadzone .. 1.0 R: proportional 0 .. 100%.
      // >= 1.0 R (tension and dash zones): always full 100% walk speed.
      this.joy.mag = raw <= dz ? 0 : clamp((raw - dz) / (MOBILE_TUNING.FULL_WALK - dz), 0, 1);
      this._evaluateDash();
    } else if (e.pointerId === this.firePointerId) {
      if (e.cancelable) e.preventDefault();
      this.fireX = e.clientX;
      this.fireY = e.clientY;
    }
  }

  _onUp(e) {
    if (e.pointerId === this.joy.id) this._endJoy();
    if (e.pointerId === this.firePointerId) this._endFire();
  }

  _endFire() {
    this.firePointerId = null;
  }

  _endJoy() {
    this.joy.id = null;
    this.joy.active = false;
    this.joy.mag = 0;
    this.joy.raw = 0;
    this.joy.ux = 0;
    this.joy.uy = 0;
    this.joy.dist = 0;
    // Lifting the thumb always re-arms Dash.
    this.dashArmed = true;
  }

  clearTouches() {
    this._endJoy();
    this._endFire();
  }

  /**
   * Dash zone logic, isolated here. Walk output is never touched by this:
   * getMove() already returns the full 100% vector for raw >= 1.0 R.
   */
  _evaluateDash() {
    const g = this.getGame();
    if (!g || g.state !== 'playing' || !this.joy.active) return;
    const raw = this.joy.raw;
    // Hysteresis: pulling back to <= 1.15 R re-arms the next dash.
    if (raw <= MOBILE_TUNING.REARM) {
      this.dashArmed = true;
      return;
    }
    if (raw < MOBILE_TUNING.DASH_ZONE) return;
    const P = g.player;
    if (!P) return;
    const ready = P.dashCd <= 0 && P.dashT <= 0;
    if (AUTO_DASH_ON_READY && ready) this.dashArmed = true;
    if (!this.dashArmed) return;
    // Consume the edge trigger whether or not Dash fires: a cooldown that
    // finishes mid-hold can never surprise-dash the player.
    this.dashArmed = false;
    if (ready) this._fireDash();
  }

  _fireDash() {
    const g = this.getGame();
    const j = this.joy;
    if (!g || !j.active) return;
    const dx = j.ux;
    const dy = j.uy;
    const ok = g.requestDash(dx, dy);
    if (ok) {
      haptic(25);
      this.pulseT = 0.42;
    }
  }

  /* --------------------------- input API ----------------------------- */

  /** Movement vector fed to combat. 100% walk speed from 1.0 R outward. */
  getMove() {
    if (!this.touchMode || !this.joy.active) return { ix: 0, iy: 0 };
    return { ix: this.joy.ux * this.joy.mag, iy: this.joy.uy * this.joy.mag };
  }

  /** True only while the dedicated shooting finger is held on open arena. */
  isFiring() {
    if (!this.touchMode || this.firePointerId === null) return false;
    const g = this.getGame();
    return !!(g && g.state === 'playing' && g.player && !g.player.siphonOn);
  }

  /** Exact world point under the shooting finger, or null when it is lifted. */
  getAimPoint() {
    if (!this.touchMode || this.firePointerId === null) return null;
    const g = this.getGame();
    if (!g || !g.player || g.state !== 'playing') return null;
    if (!this.renderer || !this.renderer.screenToWorld) return null;
    const cv = this.renderer.canvas;
    const r = cv && cv.getBoundingClientRect ? cv.getBoundingClientRect() : { left: 0, top: 0 };
    // Client CSS px -> canvas CSS px -> world through zoom, pan and DPR bake.
    return this.renderer.screenToWorld(this.fireX - r.left, this.fireY - r.top);
  }

  /** Arena touch while Siphon is ON cancels it back to manual shooting. */
  _cancelSiphon() {
    const g = this.getGame();
    if (!g || g.state !== 'playing' || !g.player || !g.player.siphonOn) return;
    g.toggleSiphon();
    haptic(12);
    this._syncSiphon(false, false);
  }

  /* --------------------------- buttons ------------------------------- */

  _toggleSiphon() {
    const g = this.getGame();
    if (!g || this.getScreen() !== 'stage' || g.state !== 'playing') return;
    const on = g.toggleSiphon();
    haptic(12);
    this._syncSiphon(!!on, false);
  }

  _triggerUlt() {
    const g = this.getGame();
    if (!g || this.getScreen() !== 'stage' || g.state !== 'playing') return;
    g.triggerUltimate();
  }

  _syncSiphon(on, weak) {
    const b = this.el.siphon;
    if (!b) return;
    b.classList.toggle('is-on', on);
    b.classList.toggle('has-weak', weak);
    b.setAttribute('aria-pressed', String(on));
  }

  /* -------------------------- fullscreen ----------------------------- */

  fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  fullscreenSupported() {
    const el = document.documentElement;
    return !!(el && (el.requestFullscreen || el.webkitRequestFullscreen));
  }

  refreshFullscreenButton() {
    const b = this.el.full;
    if (!b) return;
    const supported = this.fullscreenSupported();
    b.hidden = !supported;
    const active = !!this.fullscreenElement();
    b.setAttribute('aria-pressed', String(active));
    b.textContent = active ? '\u2921' : '\u26f6';
  }

  toggleFullscreen() {
    try {
      const doc = document;
      const el = document.documentElement;
      if (!el) return;
      if (this.fullscreenElement()) {
        const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
        if (exit) {
          const p = exit.call(doc);
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
        return;
      }
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!req) {
        if (this.el.full) this.el.full.hidden = true;
        return;
      }
      const p = req.call(el);
      if (p && typeof p.catch === 'function') {
        // Browsers such as iPhone Safari can reject programmatic fullscreen.
        p.catch(() => { if (this.el.full) this.el.full.hidden = true; });
      }
    } catch (err) {
      if (this.el.full) this.el.full.hidden = true;
    }
  }

  /* --------------------------- HUD bridge ---------------------------- */

  updateHud(d) {
    const el = this.el;
    if (el.hpFill) {
      el.hpFill.style.width = `${clamp(d.hpPct, 0, 100).toFixed(1)}%`;
      el.hpFill.classList.toggle('is-low', d.hpPct <= 35);
    }
    if (el.hpTrail) el.hpTrail.style.width = `${clamp(d.hpTrailPct, 0, 100).toFixed(1)}%`;
    if (el.xpFill) el.xpFill.style.width = `${clamp(d.xpPct, 0, 100).toFixed(1)}%`;
    if (el.node) el.node.textContent = d.node;
    if (el.foes) {
      el.foes.textContent = d.foes;
      el.foes.classList.toggle('is-countdown', !!d.intermission);
    }
    if (el.score) el.score.textContent = String(d.score).padStart(6, '0');
    if (el.ns) el.ns.textContent = `+${d.ns || 0}`;
    if (el.allies) {
      const tags = [];
      if (d.allies && d.allies.bot) tags.push('BOT');
      if (d.allies && d.allies.witch) tags.push('WITCH');
      if (d.allies && d.allies.duo) tags.push('DUO');
      const txt = tags.join(' \u00b7 ');
      if (el.allies.textContent !== txt) el.allies.textContent = txt;
      el.allies.hidden = !txt;
    }
    this._syncSiphon(!!d.siphoning, !!d.anyWeak);
    if (el.ult) {
      const u = d.ult;
      el.ult.classList.toggle('is-ready', !!(u && u.ready));
      el.ult.classList.toggle('is-empty', !(u && u.ready));
      el.ult.style.setProperty('--ult-color', u ? u.color : '#ffd600');
      el.ult.style.setProperty('--cd', String(u && !u.ready && u.cdMax > 0 ? clamp(u.cd / u.cdMax, 0, 1) : 0));
      el.ult.title = u ? u.name : 'Latverian Blast';
      if (el.ultName) el.ultName.textContent = u ? u.name : 'LATVERIAN';
    }
  }

  /* ----------------------- joystick rendering ------------------------ */

  render(dt) {
    if (!this.touchMode) return;
    const c = this.tctx;
    const g = this.getGame();
    if (!c) return;
    c.setTransform(this.layerDpr || 1, 0, 0, this.layerDpr || 1, 0, 0);
    c.clearRect(0, 0, this.vw, this.vh);
    if (this.getScreen() !== 'stage' || !g) return;
    this._drawJoystick(g, dt || 0);
    this._drawAimReticle(g);
  }

  /** Crisp comic-outlined ring at the held shooting finger's aim point. */
  _drawAimReticle(g) {
    if (this.firePointerId === null || !g || g.state !== 'playing') return;
    const c = this.tctx;
    if (!c) return;
    const P = g.player || {};
    const x = this.fireX;
    const y = this.fireY;
    const col = P.siphonOn ? '#ffd600' : (P.webBoostT > 0 ? '#d8ffe8' : '#00e676');
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() / 1000 : 0;
    const r = 13 + Math.sin(now * 6) * 1.1;
    c.save();
    c.lineCap = 'round';
    const stroke = (color, lw) => {
      c.strokeStyle = color;
      c.lineWidth = lw;
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(x, y);
        c.rotate(i * Math.PI / 2 + Math.PI / 4);
        c.beginPath();
        c.arc(0, 0, r, -0.36, 0.36);
        c.stroke();
        c.beginPath();
        c.moveTo(r + 4.5, 0);
        c.lineTo(r + 9.5, 0);
        c.stroke();
        c.restore();
      }
    };
    // Thick ink silhouette under a crisp colour stroke (comic outline).
    stroke('rgba(9,10,15,0.92)', 5.6);
    stroke(col, 2.2);
    c.beginPath();
    c.arc(x, y, 4.4, 0, TAU);
    c.fillStyle = 'rgba(9,10,15,0.92)';
    c.fill();
    c.beginPath();
    c.arc(x, y, 2.2, 0, TAU);
    c.fillStyle = col;
    c.fill();
    c.restore();
  }

  _drawJoystick(g, dt) {
    const c = this.tctx;
    const P = g.player || {};
    const R = this.joyR;
    const T = MOBILE_TUNING;
    const j = this.joy;
    const active = j.active;
    const ox = active ? j.ox : this.defX;
    const oy = active ? j.oy : this.defY;
    const raw = active ? j.raw : 0;
    const ux = j.ux;
    const uy = j.uy;
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() / 1000 : 0;
    const dashR = R * T.DASH_ZONE;
    const cdMax = P.dashCdMax || 1.5;
    const ready = !(P.dashCd > 0 || P.dashT > 0);
    const cdPct = clamp((P.dashCd || 0) / cdMax, 0, 1);
    const tension = active ? clamp((raw - T.FULL_WALK) / (T.TENSION_END - T.FULL_WALK), 0, 1) : 0;
    const inDash = active && raw >= T.DASH_ZONE;
    if (this.pulseT > 0) this.pulseT = Math.max(0, this.pulseT - dt);

    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Translucent comic-ink base pad.
    c.beginPath();
    c.arc(ox, oy, R, 0, TAU);
    c.fillStyle = active ? 'rgba(9,10,15,0.46)' : 'rgba(9,10,15,0.24)';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = active ? 'rgba(9,10,15,0.94)' : 'rgba(9,10,15,0.55)';
    c.stroke();

    // Inner guide ring.
    c.beginPath();
    c.arc(ox, oy, R * 0.52, 0, TAU);
    c.lineWidth = 1.4;
    c.strokeStyle = active ? 'rgba(238,242,247,0.28)' : 'rgba(238,242,247,0.15)';
    c.stroke();

    if (active) {
      // Walk rim at 1.0 R.
      c.beginPath();
      c.arc(ox, oy, R, 0, TAU);
      c.lineWidth = 2;
      c.strokeStyle = tension > 0 ? 'rgba(0,230,118,0.9)' : 'rgba(0,230,118,0.55)';
      c.stroke();
    } else {
      // Resting faint guide ring + dashed dash-zone hint at default anchor.
      c.beginPath();
      c.arc(ox, oy, R, 0, TAU);
      c.setLineDash([5, 6]);
      c.lineWidth = 1.6;
      c.strokeStyle = 'rgba(0,230,118,0.38)';
      c.stroke();
      c.setLineDash([]);
    }

    // Outer dashed Dash ring at 1.38 R with ink silhouette underneath.
    const ringColor = !active
      ? 'rgba(183,195,214,0.42)'
      : (!ready ? 'rgba(201,138,46,0.9)' : (tension >= 0.99 ? '#eafff2' : '#00e676'));
    const ringAlpha = !active ? 1 : (ready ? 0.5 + 0.5 * tension : 0.95);
    c.save();
    c.globalAlpha = ringAlpha;
    c.setLineDash([9, 7]);
    c.lineDashOffset = active ? -now * 26 : 0;
    c.beginPath();
    c.arc(ox, oy, dashR, 0, TAU);
    c.lineWidth = inDash ? 7 : 5.4;
    c.strokeStyle = 'rgba(9,10,15,0.82)';
    c.stroke();
    c.beginPath();
    c.arc(ox, oy, dashR, 0, TAU);
    c.lineWidth = inDash ? 4 : 2.6;
    c.strokeStyle = ringColor;
    c.stroke();
    c.setLineDash([]);
    c.restore();

    // Radial cooldown sweep: muted amber arc shows remaining recharge time.
    if (active && !ready) {
      const rr = dashR + 8;
      c.beginPath();
      c.arc(ox, oy, rr, 0, TAU);
      c.lineWidth = 5.4;
      c.strokeStyle = 'rgba(9,10,15,0.66)';
      c.stroke();
      c.beginPath();
      c.arc(ox, oy, rr, -Math.PI / 2, -Math.PI / 2 + TAU * cdPct);
      c.lineWidth = 3.2;
      c.strokeStyle = '#c98a2e';
      c.stroke();
    }

    // Subtle outward chevrons once the player pulls into the tension zone.
    if (active && (tension > 0.04 || !ready)) {
      const n = 8;
      const spin = (now * 0.5) % (TAU / n);
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n + spin;
        c.save();
        c.translate(ox + Math.cos(a) * (dashR + 14), oy + Math.sin(a) * (dashR + 14));
        c.rotate(a);
        c.globalAlpha = ready ? 0.25 + 0.7 * tension : 0.55;
        c.beginPath();
        c.moveTo(6.5, 0);
        c.lineTo(0.5, -5);
        c.moveTo(6.5, 0);
        c.lineTo(0.5, 5);
        c.lineWidth = 2.4;
        c.strokeStyle = ready ? '#b9f6ca' : '#c98a2e';
        c.stroke();
        c.restore();
      }
    }

    // Taut glowing tether + stretched knob while pulling past the rim.
    if (active && raw > 0.001) {
      const thumbD = Math.min(raw * R, dashR + 24);
      const tx = ox + ux * thumbD;
      const ty = oy + uy * thumbD;
      if (tension > 0) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.beginPath();
        c.moveTo(ox, oy);
        c.lineTo(tx, ty);
        c.lineWidth = 5 + 5 * tension;
        c.strokeStyle = `rgba(0,230,118,${(0.22 + 0.34 * tension).toFixed(3)})`;
        c.stroke();
        c.beginPath();
        c.moveTo(ox, oy);
        c.lineTo(tx, ty);
        c.lineWidth = 2 + 1.8 * tension;
        c.strokeStyle = inDash ? '#eafff2' : '#7dffb8';
        c.stroke();
        c.restore();
      }
      const kd = raw <= T.FULL_WALK
        ? raw * R
        : R + (Math.min(raw, T.DASH_ZONE) - T.FULL_WALK) * R * 0.62;
      const kx = ox + ux * kd;
      const ky = oy + uy * kd;
      const kr = R * 0.42 * (1 + 0.08 * tension);
      c.beginPath();
      c.arc(kx, ky, kr + 3, 0, TAU);
      c.fillStyle = 'rgba(9,10,15,0.92)';
      c.fill();
      const kg = c.createRadialGradient(kx - kr * 0.3, ky - kr * 0.35, kr * 0.1, kx, ky, kr);
      kg.addColorStop(0, inDash ? '#eafff2' : '#b9f6ca');
      kg.addColorStop(0.55, '#00e676');
      kg.addColorStop(1, '#007a42');
      c.beginPath();
      c.arc(kx, ky, kr, 0, TAU);
      c.fillStyle = kg;
      c.fill();
      c.lineWidth = 2.4;
      c.strokeStyle = '#090a0f';
      c.stroke();
    } else {
      // Center pin.
      c.beginPath();
      c.arc(ox, oy, 4, 0, TAU);
      c.fillStyle = active ? '#00e676' : 'rgba(0,230,118,0.5)';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = 'rgba(9,10,15,0.9)';
      c.stroke();
    }

    // Crisp ring pulse after a successful Dash trigger.
    if (this.pulseT > 0) {
      const k = 1 - this.pulseT / 0.42;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.beginPath();
      c.arc(ox, oy, dashR + k * 48, 0, TAU);
      c.lineWidth = 5.5 * (1 - k) + 1;
      c.strokeStyle = `rgba(216,255,232,${(0.85 * (1 - k)).toFixed(3)})`;
      c.stroke();
      c.beginPath();
      c.arc(ox, oy, R + k * 30, 0, TAU);
      c.lineWidth = 3;
      c.strokeStyle = `rgba(0,230,118,${(0.6 * (1 - k)).toFixed(3)})`;
      c.stroke();
      c.restore();
    }

    c.restore();
  }
}
