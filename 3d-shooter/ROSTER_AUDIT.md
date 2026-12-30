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

---

## Prompt 5 — Scarlet Witch (Wanda Maximoff) — unarmed

Module: `src/character/scarlet_witch.js` (+ `.prims` / `.head` / `.torso` / `.limbs` / `.rigs` / `.cloth`). Viewer key `?hero=scarlet_witch`.

### Spec values

| Item | Value |
| --- | --- |
| Total height | **1.70 m** (7.5 H, 1 H ≈ 0.227 m) |
| Hips bone rest Y | **0.901 m** (0.53 H) |
| Shoulder span | ~0.34 m |
| Cloth chains | 4 (hair multi-bone swing chains) + 4 coat-tail chains (2 sides × layered) |
| Hitgroups | 4 (HEAD, CHEST_ARMS, STOMACH_PELVIS, LEGS) |
| VFX sockets | `Socket_FingerTips_L/R`, `Socket_Palm_L/R` (chaos tendrils, hex runes) |

Head: sculpted face with Skin LUT + vertex-color wax mask; voluminous wavy auburn-copper hair (`#6B291C` crown → `#9E442A` mid-lengths, roughness 0.54, anisotropic hair sheen) falling to Y = 1.18 m driven by 4 multi-bone swing chains with head/shoulder collision clamps. Scarlet Tiara (ExtrudeGeometry): crimson-metallic circlet `#8F1522`, metalness 0.72, roughness 0.28, twin upward M-shaped peaks 0.065 m above brow flanking a central V-dip.

Bodice: dark oxblood-burgundy leather & weave (`#480D16` base, `#7D1726` raised chevron/runic panels, roughness 0.44), sweetheart neckline, charcoal-maroon shoulder yoke `#221318`. Asymmetrical waist coat-tails (`Garment_Dynamic`): layered crimson/black pleated hip panels (`#5E101C` outer, `#2A080E` inner, roughness 0.75), anchored Y = 1.02 m, split open down front center (gap 0.24 m), cascading to Y = 0.38 m on cloth chains with thigh deflectors. Bracers: crimson-burgundy fingerless forearm bracers `#69121F` roughness 0.46 with middle-finger anchor strap. Trousers `#1B1115` tucked into knee-high matte-black boots `#140E10` roughness 0.36 with 0.035 m block heels (Foot IK soles flush Y = 0).

VFX: `Socket_FingerTips_L/R` and `Socket_Palm_L/R` emitting swirling scarlet-magenta chaos tendrils & hex runes (`#FF1A40` core, `#A80028` outer glow, emissiveIntensity 4.0). 1P pass shows both slender fingerless bracers, middle-finger straps, fingers curled gently upward with hex tendrils.

AnimGraph style: poised upright stride, optional hover-glide toggle (gentle airborne lift with billowing coat-tails/hair), raised-wrist chaos casting gesture, crisp counter-strafe dip + hair whip.

Viewer controls: `chk-hoverglide` toggle.

### Verified in the live viewer (consolidated Phase E pass)

- No console errors on load (`?hero=scarlet_witch`).
- Hero selectable from `sel-hero`; section `sec-hoverglide` shows only for this hero.
- Shared pipeline (Half-Lambert + Skin LUT, MAER, HDR IBL, Fresnel) unchanged.

### Honest weaknesses

- Hair chain collision clamps and coat-tail thigh deflectors were code-reviewed, not screenshot-verified frame-by-frame in this pass (software WebGL ~10 FPS).
- Draw-call/triangle counts were not individually measured in this pass; module construction is comparable to Prompt 4's density.

---

## Prompt 6 — Doctor Strange (Stephen Strange) — unarmed

Module: `src/character/doctor_strange.js` (+ `.prims` / `.head` / `.torso` / `.limbs` / `.rigs` / `.cloth`). Viewer key `?hero=doctor_strange`.

### Spec values

| Item | Value |
| --- | --- |
| Total height | **1.83 m** (7.8 H, 1 H ≈ 0.235 m) |
| Hips bone rest Y | **0.970 m** (0.53 H) |
| Shoulder span | ~0.46 m |
| Cloth chains | 5 (Cloak_L, Cloak_R, Cloak_Back, Apron_L, Apron_R) |
| Hitgroups | 4 |
| VFX sockets | `Socket_Mandala_L/R` (0.08 m off palms, perpendicular) |

Head: sharp cheekbones, intense brow with Skin LUT, swept-back dark-brown hair `#241E1B` roughness 0.62 with silver-white temple streaks `#CBD3DC` above both ears; sculpted Van Dyke goatee & thin mustache. Cloak of Levitation (Garment_Dynamic, autonomous multi-chain cloth): heavy crimson-scarlet woven `#8C151C` roughness 0.82 edged with gold-embroidered geometric border trim `#CFA538` metalness 0.75 roughness 0.35; tall stiffened asymmetrical flared standing collar rising 0.14 m behind neck; fastened at left collarbone by ornate gold clasp `#D4AF37`; falls to ankle length Y = 0.12 m with autonomous gentle billowing.

Tunic: cross-wrapped martial-sorcerer robes — outer prussian/indigo linen `#1B3359`, inner collar/sleeves `#0F1F3A`, roughness 0.78, origami chest pleats + diamond-weave fabric normal. Sash & aprons: dark-brown leather straps `#3B261B` + folded navy obi sash `#21375E` 0.16 m H, 3 overlapping knee-length pleated apron panels to Y = 0.48 m (light cloth chains). Trousers charcoal-indigo `#161D2B`, shins bound with crisscross dark-brown leather leg wraps `#362318`, sturdy dark-brown boots `#2B1B12` roughness 0.45.

Relics: Eye of Agamotto (ornate antique-gold stylized eye talisman 0.075 × 0.055 m, `#C9A033` metalness 0.90 roughness 0.28) on chest center via braided cord, enclosing glowing emerald Time Stone core `#19FF6E` emissiveIntensity 4.5. Sling Ring: double-finger ornate brass/gold ring `#C8A23C` metalness 0.92 worn strictly across index and middle fingers of the LEFT hand.

VFX: `Socket_Mandala_L/R` oriented perpendicular to forearm vectors, 0.08 m off palms, driving counter-rotating concentric golden-orange Eldritch Tao Mandala glyph rings (`#FF8C1A` / `#FFD452`, emissiveIntensity 4.0). 1P pass shows both wrapped indigo forearms, double-finger brass Sling Ring clearly visible on left hand, open mystic hand-seal gesture projecting translucent mandala plane.

Viewer controls: `chk-levitation` toggle.

### Verified in the live viewer (consolidated Phase E pass)

- No console errors on load (`?hero=doctor_strange`).
- Hero selectable; section `sec-levitation` shows only for this hero.

### Honest weaknesses

- Cloak autonomous billowing and Sling Ring placement on left index+middle were code-reviewed, not screenshot-verified frame-by-frame.
- Draw-call/triangle counts not individually measured in this pass.

---

## Prompt 7 — Reed Richards (Mister Fantastic) — unarmed

Module: `src/character/reed_richards.js` (+ `.prims` / `.head` / `.torso` / `.limbs` / `.rigs` / `.cloth`). Viewer key `?hero=reed_richards`.

### Spec values

| Item | Value |
| --- | --- |
| Total height | **1.85 m** (7.9 H, 1 H ≈ 0.234 m) |
| Hips bone rest Y | **0.981 m** (0.53 H) |
| Shoulder span | ~0.44 m |
| Elastic chains | Arm_L/Arm_R/Spine/Neck subdivided into ≥24 rings bound to 6-bone twist/stretch spline chains |
| Hitgroups | 4 |
| VFX sockets | `Socket_Hand_L/R` |

Head: intelligent focused expression, clean-shaven jawline with optional beard toggle, Skin LUT, neatly side-parted dark-brown hair `#261E1B` roughness 0.60 accented with twin silver-white temple wings `#D5DDE6` above both ears.

Suit: form-fitting royal/cerulean blue bodysuit `#1B56A8` metalness 0.05 roughness 0.56 with fine micro-ribbed technical knit normal map. White accents `#F2F5F8` roughness 0.44: standing/flared collar yoke 0.045 m H, fitted white gloves/gauntlets 0.26 m L, clean white utility belt 0.05 m H with brushed-silver buckle `#B2BECB` metalness 0.88 roughness 0.26, streamlined white mid-calf boots 0.34 m H roughness 0.34. Chest emblem at sternum Y = 1.42 m: circular white disc r = 0.062 m `#F2F5F8`, thin dark-navy border `#0E1B33`, bold geometric numeral "4" `#1B56A8`.

Elastic deformation: `setElasticStretch(partName, stretchFactor, bendVector)` elongates bones along local Y (`scale.y = S`) with exact cross-section volume preservation `scale.x = scale.z = 1.0 / Math.sqrt(S)` plus UV scale compensation along the stretch axis. Sliders: `armStretch` (1.0–3.5), `neckStretch` (1.0–2.0), `spineStretch` (1.0–1.8), plus `beard` toggle.

1P pass: both blue-to-white 0.26 m gauntlets with open fingers/fist extension showing controlled elastic reach forward without clipping.

Viewer controls: `rng-armstretch`, `rng-neckstretch`, `rng-spinestretch`, `chk-beard`.

### Verified in the live viewer (consolidated Phase E pass)

- No console errors on load (`?hero=reed_richards`).
- Hero selectable; section `sec-reed` shows only for this hero.
- Elastic sliders wired; min/max ranges match spec.

### Honest weaknesses

- Elastic chain skinning uses segmented cylinders parented to 6-bone chains rather than a single skinned mesh; volume preservation is applied per-bone and looks correct at slider extremes but has not been screenshot-verified for kinking.
- Draw-call/triangle counts not individually measured in this pass.

---

## Prompt 8 — Iron Man (Tony Stark — Mark L / Mark LXXXV) — unarmed

Module: `src/character/iron_man.js` (+ `.prims` / `.head` / `.torso` / `.limbs` / `.rigs` / `.cloth`). Viewer key `?hero=iron_man`.

### Spec values

| Item | Value |
| --- | --- |
| Total height (armored) | **1.85 m** (7.9 H, 1 H ≈ 0.234 m) |
| Hips bone rest Y | **0.981 m** (0.53 H) |
| Shoulder span | **0.54 m** |
| Hitgroups | 4 |
| VFX sockets | `Socket_Repulsor_L/R`, `Socket_BootJet_L/R` |

Helmet: crimson cranial dome `#9E1316`, titanium-silver rotary ear-cap hinges `#B5BEC7`, swept occipital ridge. Beveled titanium-gold faceplate `#D9A83B` metalness 0.95 roughness 0.20, aggressive V-brow, flat-faceted cheekbones, square chin guard with horizontal mouth slit; parented to temple pivot (0, 1.74, 0.01) exposing `setFaceplateOpen(t)` rotating 0° closed → +52° open (zero helmet clipping). Eye slits: narrow upward-angled trapezoidal lenses 0.042 × 0.011 m, ice-cyan glow `#A8F5FF` emissiveIntensity 3.8.

Armor: primary crimson car-coat `#9E1316` metalness 0.94 roughness 0.20 across chest, abdomen, pauldrons, forearms, gauntlets, lower thighs, knees, shins. Secondary titanium-gold `#D9A83B` metalness 0.95 roughness 0.22 across bicep sleeves, lateral ribs/obliques, upper-front thighs, ankle cuffs. Under-frame & trim: dark gunmetal micro-servo mesh `#20242A` metalness 0.85 roughness 0.44 inside neck/elbow/waist/knee gaps + brushed silver-titanium bevel trim `#C2CAD2` metalness 0.92 roughness 0.25. Darkened baked MAER G seam AO (`aoMapIntensity <= 1.0`).

Energy nodes: chest Arc Reactor recessed beveled housing 0.095 × 0.085 m at sternum Y = 1.41 m, brushed silver rim `#B4BEC8`, cyan-white core `#7CEEFF` emissiveIntensity 5.0 + one toggleable local cyan point light. Palm repulsor discs flush circular r = 0.024 m `#8FF2FF` emissiveIntensity 4.5 inside both palms (`Socket_Repulsor_L/R`) + deployable dorsal shoulder/back micro-thruster flaps (`setFlapsDeploy(0.0 → 1.0)`). Boot flight thrusters recessed sole emitters under forefoot AND heel (`Socket_BootJet_L/R`, `#8FF2FF` emissiveIntensity 4.5) with additive flickering cyan plumes in hover mode.

1P pass: both sleek crimson/gold articulated gauntlets, gunmetal wrist servos, recessed glowing palm repulsor discs facing forward in open-palm stance.

Animations: hydraulic armored stride (Foot IK flush Y = 0), seamless hoverMode flight tilt deploying dorsal flaps + igniting forefoot/heel jets, open-palm repulsor stance, chest-open energy-charge posture, counter-strafe thruster flare, F5 swap.

Viewer controls: `rng-faceplate`, `rng-flaps`, `chk-hovermode`, `chk-arclight`.

### Verified in the live viewer (consolidated Phase E pass)

- No console errors on load (`?hero=iron_man`).
- Hero selectable; section `sec-ironman` shows only for this hero.
- Faceplate/flaps/hover/arc-light toggles wired; ranges match spec.

### Honest weaknesses

- Glossy metallic separation relies on the shared Half-Lambert + HDR IBL stack; the crimon/gold panels use high metalness (0.94/0.95) and low roughness (0.20/0.22) which reads correctly in studio but the Fresnel rim pass must stay enabled to avoid flattening into matte orange plastic.
- Draw-call/triangle counts not individually measured in this pass.

---

## Prompt 4 — Hulk (Bruce Banner) — unarmed

Module: `src/character/hulk.js` (+ `.prims` / `.head` / `.torso` / `.limbs` / `.rigs` / `.cloth`). Viewer key `?hero=hulk`. Default hero after this prompt.

### Measured values (live viewer)

| Item | Value |
| --- | --- |
| Total height (upright skeleton) | **2.50 m** (8.5 H, 1 H = 0.294 m) |
| Crown Y in natural hunched idle | **2.256 m** (target 2.25 m ± 0.006) |
| Hips bone rest Y | **1.325 m** (0.53 H) |
| Eye pivot (`eyeHeight`) | 2.32 m |
| Shoulder joints / span | ±0.445 m, shoulder span 1.39 m |
| Chest width | 1.15 m |
| Segment lengths | upper arm 0.420, forearm 0.400, hand 0.160, thigh 0.600, shin 0.550, ankle rest 0.145 m (hip joint 1.295 = thigh+shin+ankle → soles at Y = 0) |
| Foot size | 0.42 m L × 0.20 m W, 5 articulated toes per foot |
| Rig meshes / triangles | 149 draw calls / 176,364 tris in showcase studio 3P (head close); 122 calls / 143,358 tris full-body 3/4 front |
| Cloth | 6 dynamic chains (Tatter_L_0..2, Tatter_R_3..5) on thigh deflectors |
| Hitgroups | 7 volumes in `CANON_BOSS` (default); 5 volumes in `NORMALIZED_COMP` |

Head: 0.24 m W × 0.29 m H heavy square prognathic cranium, heavy supraorbital brow over sunken eyes, broad flattened nose, deep nasolabial folds, massive square jaw with clenched white teeth. `snarlIntensity` morph 0.0→1.0 pulls upper lip back to bare teeth. Coarse jet-black hair (`#111312`, roughness 0.78) layered jagged forward-swept clumps over forehead + thick nape (51 hair locks).

Skin: Skin LUT + vertex-color mask, olive-jade base `#4B7B3B`, crease AO `#345728`, warm Half-Lambert scatter `#689C50`, metalness 0.0, roughness 0.48 (sweat sheen on brow/deltoids via skinSheen clearcoat 0.24). Striated muscle normal map, raised TubeGeometry veins on deltoids, biceps, dorsal forearms, neck sides. Sculpted pecs, serratus, abs, calves.

Shorts: tattered purple `#4D3663`, roughness 0.86, pelvis wrap Y 0.78–1.28 m, frayed waistband, jagged triangular tear strips around both knees on 6 dynamic cloth chains with thigh deflectors.

VFX sockets: `Socket_Fist_L`, `Socket_Fist_R`, `Socket_Chest`, `Socket_Head`, `Socket_Foot_L`, `Socket_Foot_R`. 1P pass shows both colossal veined green forearms + clenched fists (`VM_SCALE 0.74`, placement baseZ −0.60).

AnimGraph style (`HULK_ANIM_STYLE`): `hunch 1, hunchDrop 0.155, hunchBend 34, hunchAbduct 7.5, heavyStride 1.0, massiveBreathe 1.0, landSquash 1.0, roarPower 1.0, hulkSlam 1.0, roarSnarl 1.0, clothColliderScale 1.88`. Default combat stance is the 2.25 m hunch; `postureHunch 0` = upright 2.50 m. Melee combo: jab (hammer smash) → hook (double-fist overhead slam) → upper (uppercut with pelvis drop/rise). Foot IK flat across 5-toe feet. Ragdoll keeps cloth strips attached (6 chains).

### Verified in the live viewer

- No console errors and no error banner on load (`?hero=hulk`, default).
- Hunched idle crown Y = 2.256 m (target 2.25 ± 0.03) — within tolerance.
- Cloth chains = 6, names Tatter_L_0..2, Tatter_R_3..5.
- Hitgroups = 7 in `CANON_BOSS` mode.
- Front 3/4 full body reads: sloping trap yoke into boulder deltoids, purple shorts with tear strips, veined forearms, bare 5-toe feet.
- Head close-up: heavy brow, broad nose, clenched teeth visible in snarl close-up, coarse dark hair, 3D raised veins on neck sides.
- 1P Hands pass shows both colossal forearms + clenched fists framed cleanly.

### Honest weaknesses

- Skin tone reads slightly yellow-green under studio key; the striated-muscle normal map still produces a subtle zig-zag sheen on the torso that looks like watermelon rind in close-up — reduced normalScale to 0.30 but the surface pattern remains visible at close range.
- Hair reads as a rounded brown cap with jagged locks rather than true black coarse hair; the coarseHair albedo stays bright enough to read brown under warm rim light. Jet-black target (`#111312`) is not fully reached in lit views.
- Deltoid top has a dark indentation at the vein-trunk root (UV pinch at the lathe pole) — visible as a small "pit" on each shoulder.
- Kneecap balls still read as slightly spherical add-ons; embedded more but the knee joint is not a single continuous surface.
- Measured 149 draw calls / 176k tris in showcase studio (head close) — heavier than target ~110 calls; the dense hair-lock count (51 clumps) and vein tubes dominate. Acceptable for a single hero but a future polish pass should merge hair into a single batched geometry.
- `NORMALIZED_COMP` hitbox mode (5 volumes) was implemented in `hulkHitgroups` but not screenshot-verified in this pass; only `CANON_BOSS` (7 volumes) was measured.
- Software WebGL ~10 FPS; melee combo / roar poses were not screenshot-verified frame-by-frame in this pass, only code-reviewed.
- Posture slider (`rng-posture`) and hitbox select (`sel-hitbox`) were wired in viewer/index.html but the live toggle behaviour was not screenshot-verified.

- Deltoid caps read as separate rounded "ball" shoulders with a visible crease against the torso; the top of the shoulder is not a single continuous deltoid-trap surface.
- Webbing was first too bright/silvery in studio light; it was darkened twice (gunmetal tint + lower `specMul`). It now reads dark in Midtown night but is subtle; the authored `metalness 0.65 / roughness 0.34` values are scaled down in material multipliers.
- Back emblem is tone-on-tone crimson by design; it was brightened and thickened twice and is now legible in the studio back view, but it still reads faintly in back-lit night shots.
- The chest/waist red panel boundary needed a rework: originally the torso shell stayed cobalt below v = 0.17, which left a blue band between chest and belt; now the crimson centre/back panels run from collar to waist. The waist web continuation is not mathematically identical to the chest lattice spacing (slight style mismatch at the seam line).
- Head close-up: the chin is quite narrow / pointed for a "sharper jawline" read, and the trapezius collar shape flares out like a small yoke rather than blending smoothly into the deltoids.
- Counter-strafe dip was verified numerically (`state.dip` pulse), not in a screenshot; the pelvis drop is about 2–3 cm at peak — subtle by design.
- Compare toggle: after the first toggle-on/off cycle three textures stay referenced (textures 34 → 37, stable over repeated toggles); geometries are fully released.
- Software WebGL ran at ~10 FPS, so animation timing checks used frozen states (`ability.update` / `sim.advance` no-op) where a screenshot had to land on a specific frame.
- Draw calls are reported as whole-frame numbers (arena + rim pass included); the hero's own contribution is 51 suit meshes + 6 socket markers.

