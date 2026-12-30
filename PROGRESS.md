# PROGRESS.md — Doom's Campaign 3D polish pass

Scope: turn the playable 3D arena (`3d-shooter/play.html`) into a production-grade experience — graphics, feel,
architecture and profiling — without changing the campaign data or the 2D game.

Legend: `[x]` done and verified · `[~]` done with a documented deviation from the generic checklist · `[ ]` open.

## Milestones

### M0 — Workspace & plan
- [x] Audited repo: root 2D campaign data, `3d-shooter/src/core` engine (custom IBL + LUT shader pipeline, no THREE lights), 7 hero rigs, `game.js` (3.4k lines).
- [x] `AGENTS.md` (invariants, folder map, run + check commands, QA hook).
- [x] `PROGRESS.md` (this file).

### M1 — Core engine & render pipeline
- [x] `game/postfx.js`: dedicated post pipeline, no addons.
  - Scene target: `HalfFloatType` RGBA, stencil buffer, `DepthStencilFormat` depth texture (`UnsignedInt248Type`).
  - Sun shadow map: 2048² `RGBADepthPacking` (`MeshDepthMaterial`), ortho light camera fitted to arena bounds + 5 m margin, `shadow.bias`-equivalent 0.0014, 4-tap PCF, soft border fade.
  - Bloom: half-res bright pass (threshold 0.70, knee 0.50) + 4 separable gaussian blur passes.
  - Composite: FXAA, screen-space shadow (world position rebuilt from depth), ACES filmic (exposure 1.08), grade (sat 1.04, contrast 1.01, display-space cool toe lift 0.05), vignette 0.60, grain 0.014, radial chroma pulse on hit/dash/low HP.
- [x] Renderer: `antialias: true`, `powerPreference: 'high-performance'`, `preserveDrawingBuffer: false`, `pixelRatio = min(dpr, 2)`, `outputColorSpace = SRGBColorSpace`, `toneMapping = ACESFilmicToneMapping` (built-in materials), `shadowMap.enabled = true` + `PCFSoftShadowMap`, `info.autoReset = false` so stats cover every pass.
- [x] Runtime draw calls: main pass ~300 (arena 85 + rigs + VFX), full frame with shadow + post ≈ 305–310. See audit note on the < 100 target.
- [x] Resize path rebuilds scene depth texture and bloom targets.

### M2 — Lighting / environment
- [x] Lighting presets kept (studio / noon / dusk / night from `core/config.js`) and now drive the shadow sun direction (`env.preset.sunDir`) on every stage start.
- [~] Atmosphere: scene relies on the arena's baked skyline, per-preset IBL panorama and background clear colour. No `FogExp2` (the arena sky dome and far skyline are pre-hazed by the source shaders; adding fog would need shader edits across the shared core).
- [~] Three-point rig: custom shader pipeline has no THREE light objects. Key = IBL sun + key LUT, fill = hemisphere IBL panorama (4 roughness levels), rim = stencil-gated Friend-or-Foe Fresnel pass (`beginRimPass`). Real-time light count: 0 THREE lights, 1 ortho shadow camera.

### M3 — Character rigs & materials
- [x] Roster rigs build cleanly for Doom + all 7 enemy rigs (prior session fixed 5 roster bugs in `core/textures.js` and `character/*`). Verified with `probeRig` for all 7 keys.
- [x] Hero + enemy meshes cast shadows (SHADOW_LAYER = 3 enabled per rig at build/acquire).
- [x] Cloth spike guard: root delta > 0.6 m in one frame (teleport / respawn) is zeroed before the verlet step; QA `teleport` resets the cloth anchor.

### M4 — Animation & game feel
- [x] `game/feel.js`: hit-stop freeze (0.035 s kill, 0.085 s boss kill, 0.045 s hurt, 0.06 s steal; cap 0.12 s), kill-chain combo (2.8 s window, +8%/step score, cap ×1.8, tiers DOUBLE KILL → SOVEREIGN WRATH).
- [x] Hit-stop branch in `tick()`: sim freezes, VFX + camera + materials keep running.
- [x] `game/floaters.js`: pooled DOM combat text (28 slots) projected from world space — damage, boss damage, +NS, heal, hurt, stolen power, chain milestone.
- [x] HUD kill-chain badge (`#hud-combo`): ×N, tier label, live chain timer bar, pop animation on each kill.
- [x] Camera: boom 5.7 m back / 0.7 m shoulder / 0.55 m lift, solid-collider raycast pullback (`raycastSolid`, min 1.4 m), separate position (k=15) and look (k=18) exponential damping, smooth sinusoidal shake, damped FOV kicks (dash +8°, overbeam +5°).
- [x] Camera yaw/pitch from mouse, 1–3 pick card, Esc/P pause, M mute, Space dash, hold C siphon, Q/RMB ultimate, LMB fire — unchanged and retested.

### M5 — UI / layout
- [x] Fixed HUD collision: bottom-left vitals panel now lifts above the action slots below 1240 px CSS width (was 1100 px).
- [x] Fixed war-table map clipping: `.chapter-block { flex: none }` so chapter blocks keep their height inside the scroll area instead of being squeezed at 720p (node cards measured 87 px tall, map scrollHeight 1599 px, visible in `shots/v5-02-hub-fixed.png`).
- [x] New styles for `.float*`, `.hud-combo*`, `#float-layer`.
- [x] All new DOM ids registered in `cacheDom()` and present in `play.html` (`hud-combo`, `combo-fill`, `float-layer`).

### M6 — QA surface
- [x] `window.__doom3d` extended: `post(key, value)`, `feel()`, `debug()`, `killOne(i)`, full-frame `rendererInfo()`.

### M7 — Verification & profiling
See audit below (filled from the final browser run).

## Final QA audit

Environment: Chromium (cloud preview), viewport 1280×720 CSS @ DPR 1.5 = 1920×1080 backbuffer, software GL.
Result source: `window.__doom3d` state probes and screenshots `shots/v4-*.png`.

### 1. Architecture & Loop
- [x] PASS — single `requestAnimationFrame` loop: only `frame()` in `game.js` schedules rAF; `tick()` is the only update entry.
- [x] PASS — `dt = Math.min(0.05, Math.max(0.0001, (now - lastTime) / 1000))` in `tick()`; movement sim runs at 128 Hz sub-steps inside `playerSim.advance(dt)`.
- [x] PASS — modules: `core/` engine, `character/` rigs, `game/postfx.js` rendering, `game/feel.js` feel timing, `game/floaters.js` combat text, `game/game.js` state/UI glue, root `campaign.js`/`storage.js`/`audio.js` data + audio.
- [x] PASS — state machine in `game.js`: boot → entry → hub → stage (playing / paused / level-up / won / lost); transient `hitStopT` sub-state in `tick()`.
- [~] PARTIAL — `visibilitychange` is not bound; pause comes from window `blur` + `pointerlockchange` (losing focus or pointer lock in a stage pauses). Headless tab-hide was not tested.
- [x] PASS — `AGENTS.md` + `PROGRESS.md` written/updated this pass.

### 2. Rendering & Lighting
- [x] PASS — `WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance', preserveDrawingBuffer: false })`; pixel ratio capped at 2.
- [x] PASS — `outputColorSpace = THREE.SRGBColorSpace`; `toneMapping = THREE.ACESFilmicToneMapping`; ACES also applied in the composite (source shaders write sRGB, composite linearises → ACES → encodes).
- [x] PASS — composite exposure `1.08` (params.exposure), bloom 0.60, toe lift 0.05 — no blown highlights, shadows stay readable (screenshots v4-00…v4-02).
- [~] PASS with deviation — 3-point look is IBL-based (key LUT + hemisphere panorama + stencil Fresnel rim), not THREE lights; see M2.
- [x] PASS — real-time THREE lights: 0; shadow-casting cameras: 1 ortho.
- [x] PASS — no untextured solid-colour surfaces on heroes/arena: shared `core/textures.js` MAER/albedo/normal surface sets + arena procedural textures.

### 3. Shadows & Atmosphere
- [x] PASS — `renderer.shadowMap.enabled = true`, `shadowMap.type = THREE.PCFSoftShadowMap` (built-in path ready); the game's real shadows are the custom postfx sun map.
- [x] PASS — shadow map 2048×2048 (`postfx.js` `shadowSize: 2048`), `postfx.info.shadowSize === 2048`.
- [x] PASS — ortho frustum: half-width `arena half-X + 5` = 20 m, half-depth `arena half-Z + 5` = 15 m, near 1, far 72 (`setFocus` from arena bounds).
- [x] PASS — depth bias 0.0014, 4-tap PCF (2×2 taps at ±1.5 texels), border fade 4% — no acne or peter-panning visible in v4-02.
- [x] PASS — shadow casters: player rig + every live enemy rig (layer 3); receivers: all world fragments via depth reconstruction.
- [~] PASS with deviation — no `FogExp2`; see M2.

### 4. Characters & Materials
- [x] PASS — rigs built by `core` + `character/*`: root/pelvis/spine/chest/neck/head, shoulder→arm→forearm→hand, hip→leg→foot; cloth chains on Doom, Strange, Wanda, Reed, Spider-Man.
- [x] PASS — no primitive box people; rigs are layered prim/torso/limb/head/cloth builders with accessories.
- [x] PASS — rigs normalised to metres, ground contact y = 0, `setGroundY` applied every frame.
- [x] PASS — PBR contrast: `PROFILES` + MAER metallic/roughness/AO/emissive channels (`core/materials.js`).
- [x] PASS — materials shared through rig batch sets + material caches (`projMatCache`, `markerMatCache`, `rigPools`).
- [x] PASS — secondary motion: verlet cloth (`core/cloth.js`) stepped per frame with collider + root delta; guard added for teleports.

### 5. Animation & Game Feel
- [x] PASS — `grep`-audit: no `lerp(a, b, 0.1)`; smoothing uses `1 - Math.exp(-k * dt)` in camera/fov; animGraph blends with dt-based weights.
- [x] PASS — locomotion from `core/animGraph.js`: stride cadence, opposite arm/leg swing, pelvis bob, foot IK, layered upper-body cast/dash actions.
- [x] PASS — state blend idle/walk/run/jump/land/dash/cast handled by `abilityState` + `animGraph`.
- [x] PASS — torso lean / banking handled by animGraph from velocity + `applyCastKick` recoil; not re-implemented.
- [x] PASS — hit-stop 30–85 ms (measured: `feel().hitStopT` 0.035 after a kill); camera shake sinusoidal; landing weight from animGraph; floaters give impact feedback.
- [x] PASS — no NaN: position guard in `updatePlayer`, `hitFx`/`feel` finite, `__doom3dLastError` null through the full test run.

### 6. Camera & Controls
- [x] PASS — spring/exponential follow, zero jitter: separate k=15 (position) and k=18 (look) damping; shake decoupled.
- [x] PASS — camera collision: `raycastSolid` from head to boom against `arena.solidColliders`, pull-in to `max(1.4, hit - 0.35)`.
- [x] PASS — controls: WASD/arrows, mouse aim, LMB fire, Space/Shift dash, hold C siphon, Q/RMB ultimate, 1–3 cards, Esc/P pause, M mute (firing + killing exercised via canvas MouseEvent).
- [~] PARTIAL — close-up viewmodel isolation is not used: the game is third-person only.

### 7. Performance & Hygiene (measured in cloud browser, software GL)
- `__doom3d.rendererInfo()` in stage: **calls ≈ 305, triangles ≈ 146k, points 700, lines 548** (sum of shadow, scene, rim, 5 bloom passes, composite; `info.autoReset = false`).
- [~] PARTIAL — < 100 draw calls not met: the arena from `core/arena.js` alone is ~85 calls and each rig adds many material batches; batching the arena is out of scope for this pass. No per-frame allocations added in hot paths (scratch vectors reused; floaters/rings/columns/particles pooled).
- [~] NOT MEASURED on real GPU — cloud browser is software GL and runs the arena at ~0.5–3 fps, so a 60 FPS claim cannot be made from here. Draw calls and triangle counts are recorded above for a real-device check.
- [x] PASS — zero console errors / page errors / `__doom3dLastError` across: boot, entry, hub, stage 1, kills, combo, level-up, victory result, reload.
- [x] PASS — resize handled (`resize()` → renderer, camera aspect, postfx rebuild); stage start/reset rebuilds targets safely.
- [x] PASS — stage 2 (Sanctum, dusk preset): sun direction switches with the preset, `paused` toggles true→false via `__doom3d.pause`, 0 errors, calls 369 / tris 178k.

### 8. Verification log (this pass)
1. `node --check` on `game.js`, `postfx.js`, `feel.js`, `floaters.js` — all OK.
2. Boot: `booted: true`, `screen: 'entry'`, `lastErr: null`, 0 errors.
3. Entry → hub → stage 1: wave 1 spawns 3 Spider-Man rigs, enemies approach, `lastErr: null`.
4. Kill chain: `killOne(0)` ×2 → `kills: 2, combo: 2, score: 208` (100 + 108), floaters active = 2, HUD badge `×2 DOUBLE KILL` visible in `shots/v4-02-chain.png`.
5. Earlier run: `killAll()` ×3 → combo 3, score 324, 3 level-ups queued, cards = 3, `win()` → `stars: 2, totalNs: 63, unlockedNext: 2`, result overlay "VICTORY".
6. Post tuning: v2 (ACES + sat 1.12 + contrast 1.07) crushed dark greens; retuned to exposure 1.08 / sat 1.04 / contrast 1.01 / toe lift 0.05 / bloom 0.6 @ threshold 0.70 — verified in v3-01 vs v3-02 (shadow on/off difference visible, art preserved).
7. Cloth teleport guard added after seeing the cape flare on `teleport()` in v4-02; re-checked on stage 2 start (`shots/v5-01-sanctum.png`, cape hangs naturally).
8. Hub map: chapter cards were clipped at 1280×720 (pre-existing flex shrink); fixed and re-shot in `shots/v5-02-hub-fixed.png`.
9. Stage 2 (Sanctum): boots with dusk preset, pause(true/false) round-trip OK, no errors in any run.

## M8 — Direct Play entry + Vercel static path fix (branch `3d-play-stage`)

Goal: root **Play Stage** must open a playable 3D stage on a static host (Vercel) while `3d-shooter/` stays a clean sub-folder.

### Root causes (Vercel showed no 3D)
1. Branch mismatch: Vercel Production serves `main` (`2e7cd89`, 2D only). The 3D files lived only on `3d-roster-v1` (`6e74004`).
2. Root `index.html` / `main.js` had no link to `3d-shooter/` at all: the node popup "PLAY STAGE" button called the 2D `launchStage(id)`.
3. `3d-shooter/index.html` (the only path a root link would hit) booted `src/main.js` → `startViewer()` only; it ignored `?mode=play`, so it could never open a stage.
4. Static-path audit: every relative import in `3d-shooter/src` resolves with exact Linux case (`79` files, `0` missing, `0` case mismatches; `materials.js -> ./shaders.js?v=3` query is valid). Root link uses `./3d-shooter/index.html?mode=play&node=N` (no bare `/3d-shooter` trailing-slash URL). No 404s, syntax errors or shader errors on boot.

### Changes
- `main.js` (root): node popup now shows **PLAY STAGE** → `./3d-shooter/index.html?mode=play&node=<id>` (anchor) + secondary **PLAY 2D CLASSIC** button → existing 2D `launchStage(id)`. `style.css`: `.popup__actions`, `.popup__play2d` styles.
- `3d-shooter/src/main.js`: reads `URLSearchParams`; `?mode=play&node=N` boots `startPlay({node})`, default / `?mode=viewer` boots the unchanged showcase viewer.
- `3d-shooter/src/play/playMode.js` (new): direct playable stage — Midtown arena (`core/arena.js`), Dr. Doom unarmed (WASD/arrows, jump, crouch, F5 camera 3P BACK → 3P FRONT → 1P HANDS hands pass, LMB/F palm burst, G/RMB melee strike), enemies built only from the 7 verified hero rigs and scaled by node/wave, chase → windup → strike AI, projected HP bars, waves from `campaign.js`, victory/defeat overlay with Next Node / Retry / ← Menu (`../index.html`), touch joystick + buttons on coarse/narrow screens, DPR ≤ 2, ResizeObserver, `dispose()`, collisions/bounds so the player cannot leave the map or float (y from `arena.sampleHeight`).
- `3d-shooter/src/play/play.css` (new): play HUD + viewer chrome hidden via `body.is-play`.
- `3d-shooter/index.html`: loads `play.css` (viewer unchanged otherwise). `3d-shooter/play.html` (full roguelite) untouched.
- `localStorage`: play mode never reads or writes profiles; 2D play verified to leave `doom_sovereign_profiles_v1` unchanged.

### Verification (cloud browser, software GL)
- Flow A: root → enter `smoketester` → node 1 popup → PLAY STAGE anchor href `./3d-shooter/index.html?mode=play&node=1` → play boots (`node 1`, 3 waves, first enemy spawned, `lastError: null`) → W moved z 3.6→2.91, Space jump y 0.42, F5 cycled 3P FRONT → 1P HANDS → 3P BACK, F/LMB palm burst bolts, strike dropped two spiders 52→26 HP, enemies damaged the idle player (84 HP, then defeat) → wave clear ×3 → VICTORY overlay → NEXT NODE → node 2 (SANCTUM, dusk) → DEFEAT overlay (next hidden) → RETRY resets to wave 1 / 100 HP → ← Menu returns to `/index.html`. 0 console errors, 0 failed requests.
- Flow B: `/3d-shooter/index.html` viewer boots (Hulk, panels visible, `prompt 0`, boot 1087 ms), 0 errors.
- Flow C: root → node 1 → PLAY 2D CLASSIC → 2D HUD `NODE 01 // NYC`, `100/100`, profile intact, 0 errors.
- Flow D: 390×844 portrait: no overflow, canvas 390×844, touch pad shown; synthetic joystick drag y=1 moved player 3.6→−0.43; PALM BURST hold fires, STRIKE/JUMP/CAM/CROUCH buttons work; victory card fits (18..372 px). Desktop 1280×720 screenshot also checked.
- Static: all 9 enemy types used by nodes 1–12 map to builders and files under `3d-shooter/src/character/` (0 missing).
- Notes: viewer rigs are heavy (~544k tris / ~836 calls with 3 Spider-Man rigs + shadows), so cloud software GL runs ~0.5 fps; real-GPU FPS not measured here.
