/* ==========================================================================
   DOOM'S ARENA — boot, input, HUD, overlays and animation loop
   ========================================================================== */

import { ArenaRenderer } from './renderer.js';
import { Vfx } from './vfx.js';
import { Sfx } from './audio.js';
import { CombatGame } from './combat.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game');
const renderer = new ArenaRenderer(canvas);
const vfx = new Vfx();
const audio = new Sfx();

/* ------------------------------ DOM refs ------------------------------- */

const el = {
  hpTrail: $('hpTrail'), hpFill: $('hpFill'), hpText: $('hpText'),
  xpFill: $('xpFill'), lvlText: $('lvlText'), waveNum: $('waveNum'),
  hostileText: $('hostileText'),
  scoreText: $('scoreText'), killsText: $('killsText'),
  slotDash: $('slotDash'), dashFill: $('dashFill'), dashState: $('dashState'),
  slotSiphon: $('slotSiphon'), siphonFill: $('siphonFill'), siphonState: $('siphonState'),
  slotUlt: $('slotUlt'), ultFill: $('ultFill'), ultState: $('ultState'),
  ultName: $('ultName'),
  muteBtn: $('muteBtn'), muteIcon: $('muteIcon'),
  waveBanner: $('waveBanner'), waveBannerTitle: $('waveBannerTitle'), waveBannerSub: $('waveBannerSub'),
  levelUp: $('levelUp'), levelUpNum: $('levelUpNum'), levelUpPending: $('levelUpPending'), upgradeCards: $('upgradeCards'),
  gameOver: $('gameOver'), goWave: $('goWave'), goKills: $('goKills'), goSteals: $('goSteals'), goScore: $('goScore'),
  playAgain: $('playAgain'),
};

/* ------------------------------ state ---------------------------------- */

const MOVE_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
]);
const DASH_CD_MAX = 1.5;

const pressed = new Set();
const pointer = { x: 0, y: 0, has: false, clientX: 0, clientY: 0 };
let firing = false;
let game = null;
let viewW = 0;
let viewH = 0;
let lastTime = 0;
let elapsed = 0;
let bannerTimer = 0;
let resizeQueued = 0;
let hpTrailPct = 100;

const pad2 = (n) => String(n).padStart(2, '0');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* ------------------------------ HUD helpers ---------------------------- */

const textCache = new WeakMap();
function setText(node, text) {
  if (!node) return;
  if (textCache.get(node) !== text) {
    textCache.set(node, text);
    node.textContent = text;
  }
}
function setWidth(node, pct) {
  const v = `${Math.round(clamp(pct, 0, 100) * 10) / 10}%`;
  if (node.__w !== v) {
    node.__w = v;
    node.style.width = v;
  }
}

function updateHud(dt = 0) {
  if (!game) return;
  const P = game.player;

  const hpPct = P.maxHp > 0 ? (P.hp / P.maxHp) * 100 : 0;
  setWidth(el.hpFill, hpPct);
  el.hpFill.classList.toggle('is-low', hpPct <= 35);
  // White/red ghost bar lags behind damage, then catches up smoothly.
  if (hpPct >= hpTrailPct) hpTrailPct = hpPct;
  else hpTrailPct = Math.max(hpPct, hpTrailPct - Math.max(dt, 0) * 42);
  setWidth(el.hpTrail, hpTrailPct);
  setText(el.hpText, `${Math.ceil(P.hp)}/${P.maxHp}`);

  const xpPct = P.xpNext > 0 ? (P.xp / P.xpNext) * 100 : 0;
  setWidth(el.xpFill, xpPct);
  setText(el.lvlText, String(P.level));
  setText(el.waveNum, pad2(game.wave));

  const remaining = game.hostilesRemaining();
  const intermission = game.waveState === 'intermission';
  const waveText = intermission
    ? `NEXT ${Math.max(1, Math.ceil(game.waveClearT))}s`
    : `${remaining} ${remaining === 1 ? 'FOE' : 'FOES'}`;
  setText(el.hostileText, waveText);
  el.hostileText.classList.toggle('is-countdown', intermission);

  setText(el.scoreText, String(game.score).padStart(6, '0'));
  setText(el.killsText, String(game.kills));

  // Dash tile: vertical cooldown sweep + bottom tick.
  const dashReady = P.dashCd <= 0 && P.dashT <= 0;
  setText(el.dashState, dashReady ? 'READY' : `${P.dashCd.toFixed(1)}s`);
  setWidth(el.dashFill, dashReady ? 100 : (1 - P.dashCd / DASH_CD_MAX) * 100);
  el.slotDash.style.setProperty('--cd', String(dashReady ? 0 : clamp(P.dashCd / DASH_CD_MAX, 0, 1)));
  el.slotDash.classList.toggle('is-ready', dashReady);
  el.slotDash.classList.toggle('is-empty', !dashReady);

  // Siphon tile.
  const siphoning = P.siphonOn;
  const locked = siphoning && game.siphonTargetId !== null;
  let siphonPct = 0;
  if (siphoning) siphonPct = locked ? (game.siphonCharge / P.siphonTimeReq) * 100 : 100;
  setText(el.siphonState, siphoning ? (locked ? 'LOCKED' : 'SEEK') : 'OFF');
  setWidth(el.siphonFill, siphonPct);
  el.slotSiphon.classList.toggle('is-active', siphoning);
  el.slotSiphon.classList.toggle('is-searching', siphoning && !locked);
  el.slotSiphon.classList.toggle('is-empty', !siphoning);

  // Ultimate tile: short power name + vertical cooldown sweep.
  const ult = game.ultimate;
  const ultReady = !!ult && game.ultCd <= 0;
  if (ult) {
    // Short first-word name keeps the compact tile readable; full name on hover.
    setText(el.ultName, String(ult.name).split(' ')[0]);
    if (el.slotUlt.title !== ult.name) el.slotUlt.title = ult.name;
    setText(el.ultState, ultReady ? 'READY' : `${game.ultCd.toFixed(1)}s`);
    setWidth(el.ultFill, ultReady ? 100 : (1 - game.ultCd / Math.max(0.001, game.ultCdMax)) * 100);
  } else {
    setText(el.ultName, 'ULTIMATE');
    if (el.slotUlt.title) el.slotUlt.title = '';
    setText(el.ultState, 'EMPTY');
    setWidth(el.ultFill, 0);
  }
  el.slotUlt.style.setProperty('--ult-color', ult ? ult.color : '#ffd600');
  el.slotUlt.style.setProperty('--cd', String(ult && !ultReady ? clamp(game.ultCd / Math.max(0.001, game.ultCdMax), 0, 1) : 0));
  el.slotUlt.classList.toggle('is-ready', ultReady);
  el.slotUlt.classList.toggle('is-empty', !ultReady);
}

/* ------------------------------ overlays ------------------------------- */

function showBanner(title, sub, cleared) {
  el.waveBannerTitle.textContent = title;
  el.waveBannerSub.textContent = sub || '';
  el.waveBanner.classList.toggle('is-cleared', !!cleared);
  el.waveBanner.classList.remove('show');
  void el.waveBanner.offsetWidth; // restart the pop animation
  el.waveBanner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => el.waveBanner.classList.remove('show'), 2200);
}

function renderUpgradeCards(offers, level, pending) {
  el.levelUpNum.textContent = `LEVEL ${level}`;
  el.levelUpPending.textContent = pending > 1 ? `${pending} PICKS QUEUED` : 'PICK ONE UPGRADE';
  el.upgradeCards.innerHTML = '';
  offers.forEach((u, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'upgrade-card';
    btn.style.setProperty('--accent', u.accent);
    btn.style.setProperty('--i', String(i));
    btn.setAttribute('aria-label', `${u.name}: ${u.desc}`);
    btn.innerHTML = `
      <span class="card__key" aria-hidden="true">${i + 1}</span>
      <span class="card__tag">${u.tag}</span>
      <span class="card__name">${u.name}</span>
      <span class="card__desc">${u.desc}</span>
      <span class="card__tier">TIER ${u.tier} // MAX ${u.max}</span>
    `;
    btn.addEventListener('click', () => pickUpgrade(u.id));
    el.upgradeCards.appendChild(btn);
  });
}

function showLevelUp(offers, level, pending) {
  pressed.clear();
  firing = false;
  el.gameOver.hidden = true;
  el.levelUp.hidden = false;
  renderUpgradeCards(offers, level, pending);
}

function pickUpgrade(id) {
  if (!game || game.state !== 'levelup') return;
  const result = game.chooseUpgrade(id);
  audio.playPickup();
  if (result.more) {
    renderUpgradeCards(result.offers, result.level, game.pendingLevelUps);
  } else {
    el.levelUp.hidden = true;
    firing = false;
  }
}

function showGameOver(stats) {
  pressed.clear();
  firing = false;
  el.levelUp.hidden = true;
  el.goWave.textContent = pad2(stats.wave);
  el.goKills.textContent = String(stats.kills);
  el.goSteals.textContent = String(stats.steals);
  el.goScore.textContent = String(stats.score);
  el.gameOver.hidden = false;
}

function toggleMute() {
  const muted = audio.toggleMute();
  el.muteBtn.setAttribute('aria-pressed', String(muted));
  el.muteBtn.setAttribute('aria-label', muted ? 'Sound off. Toggle sound (M)' : 'Sound on. Toggle sound (M)');
  el.muteBtn.classList.toggle('is-muted', muted);
  el.muteIcon.innerHTML = muted ? '&#9834;&#10005;' : '&#9835;';
}

/* ------------------------------ game lifecycle ------------------------- */

function resize() {
  viewW = Math.max(320, window.innerWidth);
  viewH = Math.max(320, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

  renderer.resize(viewW, viewH, dpr);
  vfx.setViewport(viewW, viewH);
  if (game) game.resize(viewW, viewH);

  // Re-project the mouse position from client pixels so aim stays exact after resize.
  if (pointer.has) {
    applyPointer();
  } else {
    pointer.x = viewW * 0.68;
    pointer.y = viewH * 0.42;
  }
}

function scheduleResize() {
  if (resizeQueued) return;
  resizeQueued = requestAnimationFrame(() => {
    resizeQueued = 0;
    resize();
  });
}

function restart() {
  if (!game) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  pressed.clear();
  firing = false;
  el.levelUp.hidden = true;
  el.gameOver.hidden = true;
  clearTimeout(bannerTimer);
  el.waveBanner.classList.remove('show');
  hpTrailPct = 100;
  vfx.clear();
  renderer.resetDecals();
  audio.setSiphonHum(false, 0);
  game.reset();
  game.resize(viewW, viewH);
  updateHud();
}

/* ------------------------------ input ---------------------------------- */

window.addEventListener('keydown', (event) => {
  audio.unlock();
  const code = event.code;

  if (code === 'KeyM') {
    if (!event.repeat) toggleMute();
    return;
  }

  if (!game) return;

  if (game.state === 'levelup') {
    const index = code === 'Digit1' || code === 'Numpad1' ? 0
      : code === 'Digit2' || code === 'Numpad2' ? 1
      : code === 'Digit3' || code === 'Numpad3' ? 2 : -1;
    if (index >= 0) {
      event.preventDefault();
      if (!event.repeat) {
        const offer = game.currentOffers[index];
        if (offer) pickUpgrade(offer.id);
      }
    } else if (code === 'Space' || code === 'Enter' || code === 'ArrowUp' || code === 'ArrowDown') {
      event.preventDefault();
    }
    return;
  }

  if (game.state === 'gameover') {
    if (code === 'Enter' || code === 'Space' || code === 'KeyR') {
      event.preventDefault();
      if (!event.repeat) restart();
    }
    return;
  }

  if (MOVE_CODES.has(code)) {
    pressed.add(code);
    event.preventDefault();
    return;
  }
  if (event.repeat) return;

  if (code === 'Space') {
    event.preventDefault();
    game.requestDash();
  } else if (code === 'KeyC') {
    event.preventDefault();
    game.toggleSiphon();
  } else if (code === 'KeyQ') {
    event.preventDefault();
    game.triggerUltimate();
  }
});

window.addEventListener('keyup', (event) => {
  pressed.delete(event.code);
});

function applyPointer() {
  const r = canvas.getBoundingClientRect();
  pointer.x = clamp(pointer.clientX - r.left, 0, viewW);
  pointer.y = clamp(pointer.clientY - r.top, 0, viewH);
  pointer.has = true;
}

function setPointer(event) {
  pointer.clientX = event.clientX;
  pointer.clientY = event.clientY;
  applyPointer();
}

window.addEventListener('pointermove', setPointer, { passive: true });
window.addEventListener('pointerdown', () => audio.unlock(), { capture: true, passive: true });

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  setPointer(event);
  if (!game) return;
  if (event.button === 0) {
    // A left click while siphoning cancels the beam and resumes firing at once.
    if (game.state === 'playing' && game.player.siphonOn) game.toggleSiphon();
    firing = true;
  } else if (event.button === 2) {
    event.preventDefault();
    game.triggerUltimate();
  }
});
window.addEventListener('pointerup', (event) => {
  if (event.button === 0) firing = false;
});
window.addEventListener('pointercancel', () => { firing = false; });
window.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('blur', () => {
  pressed.clear();
  firing = false;
});
window.addEventListener('pagehide', () => {
  pressed.clear();
  firing = false;
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pressed.clear();
    firing = false;
    lastTime = 0;
  }
});

el.muteBtn.addEventListener('click', () => {
  audio.unlock();
  toggleMute();
  el.muteBtn.blur();
});
el.playAgain.addEventListener('click', () => {
  audio.unlock();
  restart();
});

window.addEventListener('resize', scheduleResize);
window.addEventListener('orientationchange', scheduleResize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleResize);

/* ------------------------------ loop ----------------------------------- */

function readMove() {
  let ix = 0;
  let iy = 0;
  if (pressed.has('KeyA') || pressed.has('ArrowLeft')) ix -= 1;
  if (pressed.has('KeyD') || pressed.has('ArrowRight')) ix += 1;
  if (pressed.has('KeyW') || pressed.has('ArrowUp')) iy -= 1;
  if (pressed.has('KeyS') || pressed.has('ArrowDown')) iy += 1;
  const len = Math.hypot(ix, iy);
  if (len > 1) {
    ix /= len;
    iy /= len;
  }
  return { ix, iy };
}

function frame(now) {
  if (!lastTime) lastTime = now;
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!Number.isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(dt, 0.05);
  elapsed += dt;

  // VFX and hit-stop timers keep ticking even while simulation is frozen.
  vfx.update(dt);

  if (game) {
    const P = game.player;
    const { ix, iy } = game.state === 'playing' ? readMove() : { ix: 0, iy: 0 };
    const aim = pointer.has
      ? { x: pointer.x, y: pointer.y }
      : { x: P.x + P.facing * 260, y: P.y - 105 * game.scale };

    if (game.state === 'playing' && !vfx.isHitStopped()) {
      game.update(dt, {
        moveX: ix,
        moveY: iy,
        aimX: aim.x,
        aimY: aim.y,
        firing: firing && game.state === 'playing',
      });
    }
    if (game.state !== 'playing') audio.setSiphonHum(false, 0);

    renderer.render({ time: elapsed, dt, game, vfx, aim });
    updateHud(dt);
  }

  requestAnimationFrame(frame);
}

/* ------------------------------ start ---------------------------------- */

resize();
game = new CombatGame({
  renderer, vfx, audio,
  callbacks: {
    onWave: (title, sub, opts) => showBanner(title, sub, opts && opts.cleared),
    onLevelUp: (offers, level, pending) => showLevelUp(offers, level, pending),
    onGameOver: (stats) => showGameOver(stats),
  },
});
game.resize(viewW, viewH);
updateHud();
requestAnimationFrame(frame);
