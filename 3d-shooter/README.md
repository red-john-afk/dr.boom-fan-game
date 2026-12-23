# 3D Roster Pipeline — `3d-shooter/`

Prompt 0 foundation for the stylized tactical-shooter character roster (Three.js r188, `THREE.WebGLRenderer`, static ES modules, no build step). This folder is isolated from the 2D Canvas game at the repository root.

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
| `src/core/config.js` | Viewmodel, spring arm, shoulder, profiles, LUT ramps, rim presets, lighting presets, movement presets |
| `src/core/textures.js` | Procedural MAER packer, micro-normal maps, albedo patterns, LUTs, zone masks, floor grid |
| `src/core/ibl.js` | Pre-baked procedural panoramic HDR studio environments (4 roughness levels per preset) |
| `src/core/shaders.js` | GLSL for the 4 buckets (character / weapon / environment / vfx) + rim pass |
| `src/core/materials.js` | Material factories, lighting preset + profile registry |
| `src/core/cloth.js` | Deterministic bone-chain verlet cloth solver (floor + leg capsule collision, wind) |
| `src/core/movement.js` | 128 Hz movement sim, CS2 Momentum + Valorant Snappy presets, subtick moves, tagging, recoil reset |
| `src/core/ballistics.js` | Hitgroups, ray-capsule test, single-floor damage pipeline |
| `src/core/weaponState.js` | Deploy, reload timeline -> ammo fill, fire cooldown, melee combo, inspect, throw, hand swap lock |
| `src/core/animGraph.js` | Layered AnimGraph 2 (locomotion, upper action, additive, foot/hand IK, ragdoll handoff) |
| `src/core/cameraRig.js` | F5 state machine, 1P viewmodel pass, spring arm, parallax convergence, overlays |
| `src/core/occlusion.js` | Solid vs pass-through collider raycasts, character occlusion hook |
| `src/character/characterBase.js` | Rig + hierarchy contract, builder factories, hitgroups, viewmodel getter |
| `src/character/foundationMannequin.js` | Prompt 0 showcase body (not a hero): test carbine, cape/hair chains, VM rig |
| `src/viewer/characterViewer.js` | `characterViewer` showcase scene + controls |

## Showcase controls

See the in-page `CONTROLS` panel. `F5` cycles FIRST_PERSON -> THIRD_PERSON_BACK -> THIRD_PERSON_FRONT -> FREE_CAM.
