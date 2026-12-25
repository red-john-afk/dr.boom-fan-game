# 3D Roster Pipeline — `3d-shooter/`

Unarmed 3D superhero character graphics & animation showcase (Three.js r188, `THREE.WebGLRenderer`, static ES modules, no build step). Every hero uses bare hands, gauntlets, fists or signature powers: there are no guns, holsters, ammo pouches, magazines or gun-holding poses anywhere in this folder. This folder is isolated from the 2D Canvas game at the repository root.

## Run

Serve the **repository root** with any static file server, then open `/3d-shooter/`:

```bash
python3 -m http.server 3000
# http://localhost:3000/3d-shooter/
```

## Engine / units

- Three.js **0.188.0** (r188), vendored from npm `three-0.188.0.tgz` in `vendor/three/` (`three.module.js`, `three.core.js`, `LICENSE`). No addons are imported.
- `THREE.WebGLRenderer` with a stencil buffer (IDs: `1 = Enemy`, `2 = Ally`).
- 1 unit = 1.0 m · right-handed Y-up · `+Z` forward (front face) · ground contact at `Y = 0.00 m`.
- Tactical capsule: 1.80 m standing, 1.35 m crouch (75%), 0.60 m diameter, eye/camera pivot 1.60 m (88.9%).
- Fixed simulation tick: 128 Hz (`Math.min(dt, 0.05)` per frame).

## Modules

| Path | Role |
| --- | --- |
| `src/core/constants.js` | Units, capsule, hitgroups, layers, stencil IDs, camera states, engine metadata |
| `src/core/config.js` | 1P hands pass, spring arm, shoulder, profiles, LUT ramps, rim presets, lighting presets, movement presets |
| `src/core/textures.js` | Procedural MAER packer, micro-normal maps, albedo patterns, LUTs, zone masks, floor grid |
| `src/core/ibl.js` | Pre-baked procedural panoramic HDR studio environments (4 roughness levels per preset) |
| `src/core/shaders.js` | GLSL for the buckets (character / environment / vfx) + rim pass |
| `src/core/materials.js` | Material factories, lighting preset + profile registry |
| `src/core/cloth.js` | Deterministic bone-chain verlet cloth solver (floor + leg capsule collision, wind) |
| `src/core/movement.js` | 128 Hz movement sim, Slide Momentum + Snappy Accel presets, subtick moves, impact tagging |
| `src/core/abilityState.js` | Unarmed ability / pose state: idle, power / cast, strike combo, guard, dash, crouch, jump, inspect |
| `src/core/ballistics.js` | Hitgroup ray-capsule test helpers only (no guns, no damage) |
| `src/core/animGraph.js` | Layered AnimGraph 2 (locomotion, unarmed upper action, additive, foot IK, ragdoll handoff) |
| `src/core/cameraRig.js` | F5 state machine, 1P Hands / Gauntlets Pass, spring arm, parallax convergence |
| `src/core/occlusion.js` | Solid vs pass-through collider raycasts, character occlusion hook |
| `src/character/characterBase.js` | Rig + hierarchy contract, builder factories, hitgroups, viewmodel getter |
| `src/character/foundationMannequin.js` | Prompt 0 showcase body (not a hero): bare articulated hands, cape/hair chains, 1P hands pass |
| `src/viewer/characterViewer.js` | `characterViewer` showcase scene + controls |

## Showcase controls

See the in-page `CONTROLS` panel. `F5` cycles FIRST_PERSON (1P Hands / Gauntlets Pass) -> THIRD_PERSON_BACK -> THIRD_PERSON_FRONT -> FREE_CAM. Pose buttons: Idle, Power Pose, Melee / Strike, Guard, Dash, Crouch, Jump, Inspect / Emote, Ragdoll.
