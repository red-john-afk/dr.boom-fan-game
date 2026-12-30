// 3d-shooter/src/game/floaters.js
// Pooled floating combat text. DOM nodes are created once and re-used; every frame
// each live item is projected from world space to screen space with the active camera.

import * as THREE from 'three';

const _p = new THREE.Vector3();
const POOL_SIZE = 28;

export function createFloaters(container, camera) {
  if (!container) return { spawn() {}, update() {}, clear() {} };
  const items = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    const el = document.createElement('div');
    el.className = 'float';
    el.style.display = 'none';
    container.appendChild(el);
    items.push({
      el, life: 0, max: 1, x: 0, y: 0, z: 0, rise: 1.2, scale: 1,
      jitter: 0, visible: false, text: '', cls: '',
    });
  }
  let cursor = 0;

  /**
   * spawn(x, y, z, text, kind, opts)
   * kind: 'dmg' | 'dmg-big' | 'ns' | 'heal' | 'steal' | 'hurt' | 'chain'
   */
  function spawn(x, y, z, text, kind = 'dmg', opts = {}) {
    const it = items[cursor];
    cursor = (cursor + 1) % POOL_SIZE;
    it.x = x; it.y = y; it.z = z;
    it.life = it.max = opts.life ?? 0.72;
    it.rise = opts.rise ?? 1.25;
    it.scale = opts.scale ?? 1;
    it.jitter = (Math.random() - 0.5) * (opts.jitter ?? 30);
    const cls = 'float float--' + kind + (opts.cls ? ' ' + opts.cls : '');
    if (cls !== it.cls) { it.cls = cls; it.el.className = cls; }
    if (text !== it.text) { it.text = text; it.el.textContent = text; }
    it.visible = true;
  }

  function hide(it) {
    if (!it.visible) return;
    it.visible = false;
    it.el.style.display = 'none';
  }

  function update(dt) {
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = 0; i < POOL_SIZE; i++) {
      const it = items[i];
      if (it.life <= 0) { hide(it); continue; }
      it.life -= dt;
      if (it.life <= 0) { hide(it); continue; }
      const k = 1 - it.life / it.max;                 // 0 → spawn, 1 → gone
      _p.set(it.x, it.y + it.rise * (1 - (1 - k) * (1 - k)), it.z).project(camera);
      if (_p.z <= -1 || _p.z >= 1) { hide(it); continue; }
      const sx = (_p.x * 0.5 + 0.5) * w + it.jitter * (0.35 + k * 0.9);
      const sy = (-_p.y * 0.5 + 0.5) * h;
      // Pop in fast, drift up, fade over the last 30% of life.
      const pop = Math.min(1, k * 6);
      const sc = it.scale * (0.55 + 0.45 * pop + 0.16 * Math.sin(pop * Math.PI));
      const op = k < 0.68 ? 1 : Math.max(0, 1 - (k - 0.68) / 0.32);
      it.visible = true;
      it.el.style.display = 'block';
      it.el.style.opacity = op.toFixed(2);
      it.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${(sy - 14 * pop).toFixed(1)}px, 0) translate(-50%, -50%) scale(${sc.toFixed(2)})`;
    }
  }

  function clear() {
    for (const it of items) { it.life = 0; hide(it); }
  }

  return { spawn, update, clear, get active() { return items.filter((it) => it.life > 0).length; } };
}
