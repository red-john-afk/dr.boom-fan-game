# 3D Roster — Audit Log

Honest build notes for each hero prompt: exact measured values, what was verified in the live viewer, and known weaknesses.
All numbers were read from the running viewer (`window.__doom3d.viewer`), not estimated. 1 unit = 1.0 m, Y-up, +Z forward, ground Y = 0.00 m.

Shared pipeline: Three.js r188, `THREE.WebGLRenderer` (stencil buffer, no tone mapping), MAER textures + Half-Lambert / HDR IBL character shader, AnimGraph 2, F5 camera rig, Friend/Foe stencil Fresnel rim. Unarmed showcase: **zero guns, zero firearms, zero holsters, zero weapon grips** in any hero module.

---

## Prompt 3 — Spider-Man, Andrew Garfield (The Amazing Spider-Man 2 suit) — unarmed

Module: `src/character/spiderman_andrew.js` (+ `.prims` / `.head` / `.torso` / `.limbs` / `.rigs` / `.cloth`). Viewer key `?hero=spiderman_andrew`.
Default hero and default viewer entry after this prompt.

### Measured values (live viewer)

| Item | Value |
| --- | --- |
| Total height (rest skeleton) | **1.790 m** (7.8 H, 1 H = 0.22949 m) |
| Crown Y in loose idle | 1.7836 m (hips settle 0.943 m with `lowStance 0.26` + breathing) |
| Hips bone rest Y | **0.9487 m** (0.53 H) |
| Eye pivot (`eyeHeight`) | 1.5949 m (0.891 H) |
| Shoulder joints / span | ±0.1620 m, shoulder span 0.436 m |
| Waist width | 0.260 m |
| Segment lengths | upper arm 0.3079, forearm 0.3043, hand 0.128 (long), thigh 0.4439, shin 0.4224, ankle rest 0.0644 m (hip joint 0.520 H = thigh + shin + ankle → soles at Y = 0) |
| Mesh sole min Y (idle) | −0.0012 m (idle foot roll, 1.2 mm) |
| Rig meshes / triangles | 57 meshes (51 suit + 6 VFX socket markers), **57,448 tris**, 10 materials |
| Parts | head 6 meshes / 7,992 tris · torso 13 / 19,840 · limbs 32 / 29,568 · cloth 0 chains · VFX 6 markers |
| Draw calls / tris — Showcase studio, FREE_CAM (3/4 close) | 110 calls / 114,886 tris |
| Draw calls / tris — Midtown night, THIRD_PERSON_FRONT | 137 calls / 143,164 tris (includes arena + rim pass) |
| Draw calls / tris — Midtown night with compare rig on | 255 calls / 233,212 tris |
| GPU memory (Midtown) | 86 geometries / 34 textures (base) |

Head unit: cranium 0.162 m W × 0.232 m H. Tear-drop lenses 0.078 m W × 0.052 m H per eye (rim 0.0865 × 0.0605), wrapped onto the skull curve; satin-black rim (`#15171C`, roughness 0.28) + white-silver mesh (`#EDF2F7`, roughness 0.14, `uClearcoat = 1.0` IBL sheen). Raised webbing: `TubeGeometry` r 0.0012 m, centre lifted 0.0008 m (2.4 mm wide × 2.0 mm relief), gunmetal tint `[0.10, 0.11, 0.122]`, metallicScale 0.38, roughnessScale 1.20 (nominal `#323840` / metalness 0.65 / roughness 0.34 authored before strength reduction to stop the white shimmer in studio light). Suit: crimson tint `[1.30, 0.026, 0.042]` (`#B5161E`) + cobalt `[0.020, 0.066, 0.260]` (`#0E2042`), basketball micro-dimple normal map. Chest emblem ink `#1A1E24` 0.13 × 0.25 m, back emblem crimson 0.16 × 0.24 m; both `ExtrudeGeometry` wrapped onto the torso surface. Red waist-belt stripe 0.055 m tall with a 0.048 m downward V at the front navel. Glove cuffs: single flush piping ring at v = 0.80 of the forearm, no cuff block, no gadget. VFX sockets: `WebNozzle_L/R` (inner wrist), `Chest`, `Head`, `Foot_L/R`.

AnimGraph style (`ANDREW_ANIM_STYLE`): `strideAmpScale 1.12, cycleDistScale 1.10, weightDrop 0.78, lowStance 0.26, looseIdle 1.0, acroJump, acroTuck 1.12, dipGain 1.55, dipCrouch 1.0, webShooter, webSwing 1.0, hopShuffle, turnStepBoost 1.30`.

Shared hooks added (backward compatible, default off for earlier heroes): `uClearcoat` lobe in `CHARACTER_FRAG`; AnimGraph style flags `acroTuck`, `looseIdle`, `dipCrouch`, `webSwing`; dip spring sub-stepped at 120 Hz; counter-strafe trigger accepts a one-frame sign flip with a fast prior strafe speed (> 1.25 m/s).

### Verified in the live viewer (1920×1080 viewport, software WebGL, ~10 FPS)

- No console errors and no error banner on load (`?hero=spiderman_andrew`, default).
- Head close-up: both tear-drop lenses visible (right lens winding flip fixed), clearcoat highlight, mask web lattice reads.
- Torso front: continuous crimson chest panel down to the belt, cobalt flanks, dark gunmetal lattice, tall black spider emblem legible. Back: crimson back panel, brighter raised crimson spider emblem legible over the lattice.
- Full body: red/blue blocking, V belt, boots. Midtown night: reads clearly against the street.
- 1P Hands pass (F5 / `setCameraMode('FIRST_PERSON')`): both long crimson gloves + gunmetal sleeve webbing, open fingers; no trigger/grip pose (nothing weapon-related exists in the module).
- Power / Cast frozen mid-cast (39%): right arm extended with open hand, left hand guarding chest.
- Mid-air pose (sim frozen, onGround false): legs tucked.
- Running in Midtown (`W` held): stride visible, speed 4.28 m/s (`cs2`), `runBlend` 0.37.
- Ramp foot IK: plateau ground 0.45 m → both `Foot_L/R` world Y = 0.5144 m = 0.45 + 0.0644 (ankleRest) exactly.
- Counter-strafe dip: measured `anim.state.dip` pulse 0.048 → 0.053 → decay on a D→A reversal; `dipCrouch` drops the Hips bone by `dip * 0.42`.
- Ragdoll (X): 10 chunks, suit/webbing stay attached, cloth chains 0, restore OK, no console errors.
- Side-by-side silhouette compare toggle (`#chk-compare`, only for this hero): Tom Holland rig (1.73 m) stands at world X +0.74 m beside Andrew, idles with the same spin; `snapshot().compare = { active: true, hero: 'spiderman', offsetX: 0.74, height: 1.73 }`; calls 137 → 255, tris 143,164 → 233,212. Toggle off: back to 137 calls / 143,164 tris, geometries 145 → 86. Toggled 3×: geometries return to 86 every time, no errors.

### Honest weaknesses

- Right lens initially rendered inside-out (mirrored wrap on the skull); fixed by flipping triangle winding for the `s < 0` side. Verified by screenshot after the fix.
- Deltoid caps read as separate rounded "ball" shoulders with a visible crease against the torso; the top of the shoulder is not a single continuous deltoid-trap surface.
- Webbing was first too bright/silvery in studio light; it was darkened twice (gunmetal tint + lower `specMul`). It now reads dark in Midtown night but is subtle; the authored `metalness 0.65 / roughness 0.34` values are scaled down in material multipliers.
- Back emblem is tone-on-tone crimson by design; it was brightened and thickened twice and is now legible in the studio back view, but it still reads faintly in back-lit night shots.
- The chest/waist red panel boundary needed a rework: originally the torso shell stayed cobalt below v = 0.17, which left a blue band between chest and belt; now the crimson centre/back panels run from collar to waist. The waist web continuation is not mathematically identical to the chest lattice spacing (slight style mismatch at the seam line).
- Head close-up: the chin is quite narrow / pointed for a "sharper jawline" read, and the trapezius collar shape flares out like a small yoke rather than blending smoothly into the deltoids.
- Counter-strafe dip was verified numerically (`state.dip` pulse), not in a screenshot; the pelvis drop is about 2–3 cm at peak — subtle by design.
- Compare toggle: after the first toggle-on/off cycle three textures stay referenced (textures 34 → 37, stable over repeated toggles); geometries are fully released.
- Software WebGL ran at ~10 FPS, so animation timing checks used frozen states (`ability.update` / `sim.advance` no-op) where a screenshot had to land on a specific frame.
- Draw calls are reported as whole-frame numbers (arena + rim pass included); the hero's own contribution is 51 suit meshes + 6 socket markers.

