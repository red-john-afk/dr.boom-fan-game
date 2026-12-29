# AGENTS.md — Doom's Campaign 3D

Working guide for anyone (human or agent) who changes code in this repo. Read it before you edit.

## What this project is

- Root (`/`): the original 2D Canvas game **Doom's Campaign** (campaign data, allies, storage, audio). **Do not edit root gameplay files** unless the task is about the 2D game.
- `3d-shooter/`: the Three.js r188 character pipeline + the playable game.
  - `3d-shooter/index.html` — 3D hero showcase (stable).
  - `3d-shooter/play.html` — **the playable game** ("Doom's Campaign 3D").
- No build step. Static ES modules loaded with a native import map (`three` → `./vendor/three/three.module.js`). No addons, no npm packages at runtime.

## Run + check

```bash
# from repo root
python3 -m http.server 3000
# open http://localhost:3000/3d-shooter/play.html
# syntax check (fast, no deps):
cp 3d-shooter/src/game/game.js /tmp/check.mjs && node --check /tmp/check.mjs
```

Browser QA hook: `window.__doom3d` (see bottom of `game.js`). Console errors are captured in `window.__doom3dLastError`.

## Folder map (`3d-shooter/src`)

| Path | Role | Rule |
| --- | --- | --- |
| `core/` | Shared engine: units, textures, IBL, shaders, materials, cloth, movement sim, anim graph, collision | Reused by both the showcase and the game. Change only for a clear engine fix, keep the showcase working. |
| `character/` | 7 hero rigs + Dr. Doom (prims / torso / limbs / head / cloth / rigs) | Data + builder modules. No game logic. |
| `game/game.js` | Game orchestrator: run state, enemies, waves, powers, UI wiring, main loop | Keep it the only place that owns game state. |
| `game/postfx.js` | Sun shadow map, scene target, bloom, ACES composite, FXAA, grain, vignette, hit chroma | No game state. Pure render pipeline. |
| `game/feel.js` | Hit-stop, kill-chain combo, shake helpers | Pure timing math. No DOM, no Three.js. |
| `game/floaters.js` | Pooled DOM combat text projected from world space | No game state; caller passes world positions. |
| `game/game.css`, `play.html` | HUD + menus shell | IDs used by `cacheDom()` must exist in `play.html`. |

## Invariants (do not break)

1. **One loop.** Only `frame()` in `game.js` calls `requestAnimationFrame`. Everything else is a pure update function.
2. **Time.** `dt = min(0.05, (now - lastTime) / 1000)`. All smoothing uses `1 - Math.exp(-k * dt)` (never frame-count lerp). `tickMaterials(t)` takes seconds.
3. **Zero guns.** Doom fights unarmed with gauntlet bolts, dash, Siphon and stolen powers. No gun meshes, no ammo.
4. **No per-frame allocation in hot paths.** Reuse module-scope scratch (`_v1`, `_v2`, `_q1`, …). Pools for particles, rings, columns, floaters, rigs.
5. **Layers.** `0` WORLD (main pass), `1` RIM (friend-or-foe Fresnel), `2` HITGROUP (debug), `3` SHADOW (game-only, hero + enemy rigs for the sun shadow map). Never `layers.set()` on layer 3 away from rigs.
6. **Rig contract.** Every rig exposes `root`, `setFaction`, `setGroundY`, `setCrouch`, `beginRimPass()`, `endRimPass()`, `cloth`, `height`. Pooled through `rigPools` by `rigKey`.
7. **Balance is data.** Enemy stats, powers, upgrades and bounties mirror the 2D campaign data. Score combo multiplier only affects `bestScore`, never stars or NS payout.
8. **Campaign contract.** Never write the profile directly; go through `resolveStageResult`, `applyPurchase`, `saveProfile` in the root modules.
9. **Renderer.** Custom shader pipeline (`core/shaders.js`): IBL + baked LUT lighting, no THREE lights. Post effects live in `game/postfx.js` and must keep the rim pass working (main target keeps a stencil buffer + depth-stencil texture).
10. **Text.** Use `escapeHtml()` for any profile or data string put into `innerHTML`.

## Conventions

- 2-space indent, semicolons, single quotes in JS; CSS custom properties for colors (`--gold`, `--emerald`, …).
- Section banners: `/* ==== Title ==== */`.
- New DOM id? Add it to `cacheDom()` and to `play.html`.
- Comments explain *why*, not *what*.
- Keep files focused: if a new feature is longer than ~150 lines and has no game-state dependency, it belongs in its own module under `game/`.

## Verification protocol

After each milestone, update `PROGRESS.md`, then run the smallest check that covers the change:
1. `node --check` on every edited JS file.
2. One browser smoke test through `window.__doom3d` (entry → hub → stage → win) with zero console/page errors.
3. Look at fresh screenshots for visual changes (eye level, 3/4 view, close-up). Do not claim a visual change works without seeing it.
