/* ==========================================================================
   DOOM'S ARENA — boot, input and animation loop
   ========================================================================== */

import { ArenaRenderer } from './renderer.js';
import { createRoster, layoutRoster, updateDoomCape } from './characters.js';

const canvas = document.getElementById('game');
const renderer = new ArenaRenderer(canvas);
const roster = createRoster();
const player = roster.find((c) => c.id === 'doom');

const MOVE_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
]);

const pressed = new Set();
let viewW = 0;
let viewH = 0;
let bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
let lastTime = 0;
let elapsed = 0;
let resizeQueued = 0;

/* --------------------------------------------------------------------------
   Layout
   -------------------------------------------------------------------------- */

function computePlayerBounds() {
  const s = player.s;
  bounds = {
    minX: 52 * s + 10,
    maxX: viewW - 52 * s - 10,
    minY: 224 * s + 8,
    maxY: Math.max(viewH * 0.4, viewH - 58),
  };
  if (bounds.maxX < bounds.minX) bounds.maxX = bounds.minX;
  if (bounds.maxY < bounds.minY) bounds.maxY = bounds.minY;
}

function resize() {
  viewW = Math.max(320, window.innerWidth);
  viewH = Math.max(320, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

  renderer.resize(viewW, viewH, dpr);
  layoutRoster(roster, viewW, viewH);
  computePlayerBounds();

  // Keep Dr. Doom inside the playable area after a resize.
  player.x = Math.max(bounds.minX, Math.min(bounds.maxX, player.x || player.homeX));
  player.y = Math.max(bounds.minY, Math.min(bounds.maxY, player.y || player.homeY));
}

function scheduleResize() {
  if (resizeQueued) return;
  resizeQueued = requestAnimationFrame(() => {
    resizeQueued = 0;
    resize();
  });
}

/* --------------------------------------------------------------------------
   Input
   -------------------------------------------------------------------------- */

window.addEventListener('keydown', (event) => {
  if (!MOVE_CODES.has(event.code)) return;
  pressed.add(event.code);
  event.preventDefault();
});

window.addEventListener('keyup', (event) => {
  pressed.delete(event.code);
});

window.addEventListener('blur', () => pressed.clear());
window.addEventListener('pagehide', () => pressed.clear());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pressed.clear();
    lastTime = 0;
  }
});

window.addEventListener('resize', scheduleResize);
window.addEventListener('orientationchange', scheduleResize);

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', scheduleResize);
}

/* --------------------------------------------------------------------------
   Update
   -------------------------------------------------------------------------- */

function update(dt, time) {
  let ix = 0;
  let iy = 0;

  if (pressed.has('KeyA') || pressed.has('ArrowLeft')) ix -= 1;
  if (pressed.has('KeyD') || pressed.has('ArrowRight')) ix += 1;
  if (pressed.has('KeyW') || pressed.has('ArrowUp')) iy -= 1;
  if (pressed.has('KeyS') || pressed.has('ArrowDown')) iy += 1;

  const len = Math.hypot(ix, iy);
  if (len > 0) {
    ix /= len;
    iy /= len;
  }

  const speed = 250 * Math.max(0.8, Math.min(1.15, player.s));
  const targetVx = ix * speed;
  const targetVy = iy * speed;
  const accel = 1 - Math.exp(-dt * 11);

  player.vx += (targetVx - player.vx) * accel;
  player.vy += (targetVy - player.vy) * accel;
  if (Math.abs(player.vx) < 0.4) player.vx = 0;
  if (Math.abs(player.vy) < 0.4) player.vy = 0;

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Clamp to the arena floor.
  if (player.x < bounds.minX) {
    player.x = bounds.minX;
    player.vx = Math.max(0, player.vx);
  } else if (player.x > bounds.maxX) {
    player.x = bounds.maxX;
    player.vx = Math.min(0, player.vx);
  }
  if (player.y < bounds.minY) {
    player.y = bounds.minY;
    player.vy = Math.max(0, player.vy);
  } else if (player.y > bounds.maxY) {
    player.y = bounds.maxY;
    player.vy = Math.min(0, player.vy);
  }

  // Facing + walk cycle drive the cape, legs and cloaked motion.
  const sp = Math.hypot(player.vx, player.vy);
  const targetMoving = Math.min(1, sp / (speed * 0.7));
  player.moving += (targetMoving - player.moving) * (1 - Math.exp(-dt * 10));
  if (Math.abs(player.vx) > 18) player.facing = player.vx > 0 ? 1 : -1;
  player.walkPhase += dt * (2.4 + sp * 0.035) * (player.moving > 0.05 ? 1 : 0.35);

  updateDoomCape(player, dt, time);
}

/* --------------------------------------------------------------------------
   Loop
   -------------------------------------------------------------------------- */

function frame(now) {
  if (!lastTime) lastTime = now;
  let dt = (now - lastTime) / 1000;
  lastTime = now;

  if (!Number.isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(dt, 1 / 30); // clamp long frames so physics stays stable
  elapsed += dt;

  update(dt, elapsed);
  renderer.render({ chars: roster, player, time: elapsed, dt, width: viewW, height: viewH });

  requestAnimationFrame(frame);
}

/* --------------------------------------------------------------------------
   Start
   -------------------------------------------------------------------------- */

resize();
requestAnimationFrame(frame);
