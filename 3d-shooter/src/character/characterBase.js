// 3d-shooter/src/character/characterBase.js
// Shared character builder contract for all 8 upcoming heroes (and the Prompt 0 foundation mannequin).
// Hierarchy: Root -> Hips (0.53 * H) -> Spine -> Spine1 -> Neck -> Head / Shoulder_L,R -> UpperArm -> Forearm -> Hand
//            Hips -> Leg_L,R -> UpperLeg -> LowerLeg -> Foot
// Modular groups: Head_Group, Torso_Group, Arm_L, Arm_R, Leg_L, Leg_R, Garment_Dynamic, VFX_Sockets.
// Factory contract: buildHead(), buildTorso(), buildLimbs(), buildDynamicCloth(), attachVFXSockets(),
//                   getHitgroups(), getViewmodelRig().
// Units: 1 unit = 1.0 m, Y-up, +Z forward (front face), ground contact at Y = 0.00 m.

import * as THREE from 'three';
import { CAPSULE, HITGROUPS, LAYERS, STENCIL } from '../core/constants.js';
import {
  createCharacterMaterial, createWeaponMaterial, createVFXMaterial,
  createRimMaterial, configureRimMaterial,
} from '../core/materials.js';
import { applyVertexZone, ZONE } from '../core/textures.js';
import { createClothSolver } from '../core/cloth.js';
import { rayCapsule } from '../core/ballistics.js';
import { ribbonGeometry } from '../core/geoBatch.js';

const _p = new THREE.Vector3();
const _a = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
const _b = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };

// ---------------------------------------------------------------------------
// Rig creation (armature + materials + states). Hero modules call this first.
// ---------------------------------------------------------------------------
export function createCharacterRig(cfg = {}) {
  const H = cfg.height || CAPSULE.refHeight;
  const k = H / 1.8;
  const dims = {
    height: H,
    scale: k,
    hipsY: 0.53 * H,
    spineOff: 0.085 * H,
    spine1Off: 0.125 * H,
    neckOff: 0.105 * H,
    headOff: 0.055 * H,
    shoulderX: 0.125 * H,
    shoulderY: 0.075 * H,
    upperArmLen: 0.165 * H,
    forearmLen: 0.155 * H,
    handLen: 0.05 * H,
    hipX: 0.058 * H,
    hipDropY: -0.025 * H,
    thighLen: 0.245 * H,
    shinLen: 0.224 * H,
    ankleRest: 0.036 * H,
    eyeHeight: CAPSULE.eyeRatio * H,
    headJointY: 0.90 * H,
    chestY: 0.74 * H,
    garmentY: 0.215 * H,
    garmentZ: -0.135 * k,
  };
  // Hero-specific proportion overrides (e.g. broader/narrower shoulder joints) without touching the shared contract.
  if (cfg.dimsOverride) Object.assign(dims, cfg.dimsOverride);

  const root = new THREE.Group();
  root.name = `Rig_${cfg.id || 'character'}`;

  const bones = {};
  const groups = {};
  function makeGroup(name, parent, x = 0, y = 0, z = 0) {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  function bone(name, parent, x, y, z) {
    const g = makeGroup(name, parent, x, y, z);
    bones[name] = g;
    return g;
  }

  // Contract root: Hips at ~0.53 * totalHeight
  const hips = bone('Hips', root, 0, dims.hipsY, 0);
  const spine = bone('Spine', hips, 0, dims.spineOff, 0);
  const spine1 = bone('Spine1', spine, 0, dims.spine1Off, 0);
  const neck = bone('Neck', spine1, 0, dims.neckOff, 0);
  const head = bone('Head', neck, 0, dims.headOff, 0);

  groups.root = root;
  groups.hips = hips;
  groups.spine = spine;
  groups.spine1 = spine1;
  groups.neck = neck;
  groups.headBone = head;
  groups.head = makeGroup('Head_Group', head, 0, 0, 0);
  groups.torso = makeGroup('Torso_Group', spine1, 0, 0, 0);

  // Arms: character faces +Z, so its right side is -X (right = cross(forward, up)).
  for (const [tag, side] of [['_L', 1], ['_R', -1]]) {
    const shoulder = bone('Shoulder' + tag, groups.torso, side * dims.shoulderX, dims.shoulderY, 0);
    const armGroup = makeGroup('Arm' + tag, shoulder, 0, 0, 0);
    const upperArm = bone('UpperArm' + tag, armGroup, 0, 0, 0);
    const forearm = bone('Forearm' + tag, upperArm, 0, -dims.upperArmLen, 0);
    bone('Hand' + tag, forearm, 0, -dims.forearmLen, 0);
    groups['arm' + tag] = armGroup;
    // Legs
    const legGroup = makeGroup('Leg' + tag, hips, side * dims.hipX, dims.hipDropY, 0);
    const upperLeg = bone('UpperLeg' + tag, legGroup, 0, 0, 0);
    const lowerLeg = bone('LowerLeg' + tag, upperLeg, 0, -dims.thighLen, 0);
    bone('Foot' + tag, lowerLeg, 0, -dims.shinLen, 0);
    groups['leg' + tag] = legGroup;
  }

  groups.garment = makeGroup('Garment_Dynamic', groups.torso, 0, dims.garmentY, dims.garmentZ);
  groups.vfx = makeGroup('VFX_Sockets', groups.torso, 0, 0, 0);

  // ---- Materials (character + weapon buckets, per-rig instances for stencil IDs) -------------
  const materials = {};
  const weaponMaterials = {};
  const materialList = [];
  for (const [key, def] of Object.entries(cfg.materialDefs || {})) {
    const bucket = def.bucket || 'character';
    let mat;
    if (bucket === 'weapon') {
      mat = createWeaponMaterial({ ...def, profile: def.profile || cfg.weaponProfile || '3P_worldmodel' });
      weaponMaterials[key] = mat;
    } else {
      mat = createCharacterMaterial({ ...def, profile: def.profile || cfg.profile || 'menu_showcase' });
      materials[key] = mat;
    }
    mat.userData.rigKey = key;
    mat.userData.rigBucket = bucket;
    materialList.push(mat);
  }

  const faction = cfg.faction === 'ALLY' ? 'ALLY' : cfg.faction === 'OFF' ? 'OFF' : 'ENEMY';
  const stencilId = faction === 'ALLY' ? STENCIL.ALLY : faction === 'ENEMY' ? STENCIL.ENEMY : STENCIL.NONE;
  const rimMaterial = createRimMaterial(faction === 'ALLY' ? 'ALLY' : 'ENEMY', stencilId, 0);

  let rimKind = faction;
  let rimEnabled = true;
  let boostContrast = 0;

  const parts = { all: [], head: [], torso: [], limbs: [], cloth: [], hideFP: [], rimMeshes: [], weapon: [], vfx: [] };
  const sockets = {};

  const rig = {
    id: cfg.id || 'character',
    name: cfg.name || 'Character',
    faction,
    height: H,
    dims,
    root,
    bones,
    groups,
    materials,
    weaponMaterials,
    materialList,
    rimMaterial,
    parts,
    sockets,
    firstPerson: false,
    isRagdoll: false,
    occluded: false,
    crouchBlend: 0,
    groundY: 0,
    bodyYawProvider: null,
    cloth: null,
    clothChains: [],
    customHitgroups: cfg.hitgroups || null,
    animStyle: cfg.animStyle || null,
    weapon3P: null,
    viewmodel: null,
    anim: null,
    showSockets: false,
  };

  // ---- Mesh attachment ------------------------------------------------------------------------
  rig.addMesh = function addMesh(opts) {
    const parent = opts.parent;
    const geo = opts.geometry;
    if (!geo.getAttribute('color')) applyVertexZone(geo, opts.zone || ZONE.NONE);
    const mat = opts.material;
    if (!mat) throw new Error(`addMesh: missing material for ${opts.name || 'mesh'}`);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = opts.name || 'mesh';
    if (opts.position) mesh.position.set(opts.position[0], opts.position[1], opts.position[2]);
    if (opts.rotation) mesh.rotation.set(opts.rotation[0], opts.rotation[1], opts.rotation[2]);
    if (opts.scale) mesh.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    const rim = opts.rim !== false;
    mesh.layers.enable(LAYERS.WORLD);
    if (rim) {
      mesh.layers.enable(LAYERS.RIM);
      parts.rimMeshes.push(mesh);
    }
    if (opts.visible === false) mesh.visible = false;
    parent.add(mesh);
    parts.all.push(mesh);
    if (opts.hideFP) parts.hideFP.push(mesh);
    if (opts.weapon) parts.weapon.push(mesh);
    if (opts.vfx) parts.vfx.push(mesh);
    mesh.userData.added = true;
    return mesh;
  };

  // ---- Camera / render state hooks ------------------------------------------------------------
  rig.setFirstPerson = function setFirstPerson(on) {
    rig.firstPerson = !!on;
    for (const m of parts.hideFP) { if (m.userData && m.userData.socketMarker) continue; m.visible = !on; }
  };

  rig.setFaction = function setFaction(kind) {
    rimKind = kind === 'ALLY' ? 'ALLY' : kind === 'OFF' ? 'OFF' : 'ENEMY';
    rig.faction = rimKind;
    const id = rimKind === 'ALLY' ? STENCIL.ALLY : rimKind === 'ENEMY' ? STENCIL.ENEMY : STENCIL.NONE;
    for (const m of materialList) m.stencilRef = id;
    configureRimMaterial(rimMaterial, {
      kind: rimKind === 'ALLY' ? 'ALLY' : 'ENEMY',
      stencilRef: id,
      height: dims.height,
      groundY: rig.groundY,
      boost: boostContrast,
      enabled: rimEnabled && rimKind !== 'OFF',
    });
  };

  rig.setRimEnabled = function setRimEnabled(on) {
    rimEnabled = !!on;
    rig.setFaction(rimKind);
  };

  rig.setBoostContrast = function setBoostContrast(v) {
    boostContrast = v ? 1 : 0;
    for (const m of materialList) if (m.uniforms.uBoost) m.uniforms.uBoost.value = boostContrast;
    configureRimMaterial(rimMaterial, {
      kind: rimKind === 'ALLY' ? 'ALLY' : 'ENEMY',
      stencilRef: rimMaterial.stencilRef,
      height: dims.height,
      groundY: rig.groundY,
      boost: boostContrast,
      enabled: rimEnabled && rimKind !== 'OFF',
    });
  };

  rig.setCrouch = function setCrouch(blend) { rig.crouchBlend = blend; };
  rig.setGroundY = function setGroundY(y) {
    if (Math.abs(y - rig.groundY) < 1e-4) return;
    rig.groundY = y;
    configureRimMaterial(rimMaterial, {
      kind: rimKind === 'ALLY' ? 'ALLY' : 'ENEMY',
      stencilRef: rimMaterial.stencilRef,
      height: dims.height,
      groundY: y,
      boost: boostContrast,
      enabled: rimEnabled && rimKind !== 'OFF',
    });
  };
  rig.setOccluded = function setOccluded(v) { rig.occluded = !!v; };
  rig.setRagdoll = function setRagdoll(v) { rig.isRagdoll = !!v; };
  rig.setShowSockets = function setShowSockets(v) {
    rig.showSockets = !!v;
    for (const key of Object.keys(sockets)) {
      const mk = sockets[key].userData.marker;
      if (mk) mk.visible = rig.showSockets;
    }
  };
  rig.getBodyYaw = function getBodyYaw() {
    return rig.bodyYawProvider ? rig.bodyYawProvider() : root.rotation.y;
  };

  // Rim pass material swap (stencil already written by the main pass).
  rig.beginRimPass = function beginRimPass() {
    for (const m of parts.rimMeshes) {
      if (!m.userData.mainMat) m.userData.mainMat = m.material;
      m.material = rimMaterial;
    }
  };
  rig.endRimPass = function endRimPass() {
    for (const m of parts.rimMeshes) {
      if (m.userData.mainMat) { m.material = m.userData.mainMat; m.userData.mainMat = null; }
    }
  };

  // Logical eye pivot (external camera) in world space: ~0.889 * H above ground, never the crown.
  rig.getEyeWorld = function getEyeWorld(out = new THREE.Vector3(), crouchBlend = rig.crouchBlend) {
    const h = (1 - crouchBlend * (1 - CAPSULE.crouchRatio)) * dims.eyeHeight;
    return out.set(root.position.x, root.position.y + h, root.position.z);
  };

  // ---- Decoupled authoritative hitgroups (cloaks / hair never absorb damage) ------------------
  rig.getHitgroups = function getHitgroups(out = []) { return getHitgroups(rig, out); };

  rig.hitTest = function hitTest(origin, dir, maxDist = 120) {
    if (rig.isRagdoll || rig.occluded) return null;
    let best = null;
    const volumes = getHitgroups(rig);
    for (const v of volumes) {
      const hit = rayCapsule(origin, dir, v.a, v.b, v.r, best ? best.t : maxDist);
      if (hit && (!best || hit.t < best.t)) {
        best = { t: hit.t, point: hit.point, group: v.group, mult: HITGROUPS[v.group].mult };
      }
    }
    return best;
  };

  // Initialize stencil / rim state
  rig.setFaction(faction);
  return rig;
}

// ---------------------------------------------------------------------------
// Standard factory functions (hero modules supply geometry specs, or replace a builder with custom meshes)
// spec item: { parent, geometry, material, position:[m], rotation:[rad], scale:[x,y,z], zone, hideFP, rim, name }
// ---------------------------------------------------------------------------
function resolveParent(rig, parent) {
  if (typeof parent !== 'string') return parent;
  if (rig.groups[parent]) return rig.groups[parent];
  if (rig.bones[parent]) return rig.bones[parent];
  if (rig.sockets[parent]) return rig.sockets[parent];
  for (const key of Object.keys(rig.groups)) {
    if (rig.groups[key] && rig.groups[key].name === parent) return rig.groups[key];
  }
  for (const key of Object.keys(rig.sockets)) {
    if (rig.sockets[key] && rig.sockets[key].name === `Socket_${parent}`) return rig.sockets[key];
  }
  throw new Error(`Unknown parent "${parent}" in rig ${rig.id}`);
}

function attachSpecList(rig, specList, bucket) {
  const out = [];
  for (const item of specList || []) {
    const parent = resolveParent(rig, item.parent);
    const mesh = rig.addMesh({
      parent,
      geometry: item.geometry,
      material: item.material,
      position: item.position,
      rotation: item.rotation,
      scale: item.scale,
      zone: item.zone,
      hideFP: item.hideFP,
      rim: item.rim,
      visible: item.visible,
      name: item.name || item.parent,
    });
    out.push(mesh);
    if (bucket && rig.parts[bucket]) rig.parts[bucket].push(mesh);
  }
  return out;
}

export function buildHead(rig, spec = []) { return attachSpecList(rig, spec, 'head'); }
export function buildTorso(rig, spec = []) { return attachSpecList(rig, spec, 'torso'); }
export function buildLimbs(rig, spec = []) { return attachSpecList(rig, spec, 'limbs'); }

/**
 * buildDynamicCloth(rig, { solver, chains })
 * chain item: { name, parentGroup, anchorPos:[x,y,z], boneCount, segmentLength, width, material,
 *               stiffness, damping, drag, radius, groundOffset, windScale, flutter, stiffness }
 * Each chain segment gets a ribbon quad (PlaneGeometry) attached to its bone (cape / coat-tail / hair ribbon).
 */
export function buildDynamicCloth(rig, spec = {}) {
  if (!rig.cloth) {
    rig.cloth = createClothSolver({ seed: 20260, fixedHz: 120, gravity: 7.5, wind: [0.95, 0.12, -0.6], windStrength: 0.9, turbulence: 0.38, ...(spec.solver || {}) });
  }
  const solver = rig.cloth;
  const chainsOut = [];
  for (const ch of spec.chains || []) {
    const parentGroup = resolveParent(rig, ch.parentGroup || 'Garment_Dynamic');
    const anchor = new THREE.Group();
    anchor.name = `ClothAnchor_${ch.name}`;
    if (ch.anchorPos) anchor.position.set(ch.anchorPos[0], ch.anchorPos[1], ch.anchorPos[2]);
    if (ch.anchorRot) anchor.rotation.set(ch.anchorRot[0], ch.anchorRot[1], ch.anchorRot[2]);
    parentGroup.add(anchor);
    const chain = solver.addChain({
      name: ch.name,
      anchor,
      boneCount: ch.boneCount,
      segmentLength: ch.segmentLength,
      stiffness: ch.stiffness,
      damping: ch.damping,
      drag: ch.drag,
      radius: ch.radius,
      groundOffset: ch.groundOffset,
      windScale: ch.windScale,
      flutter: ch.flutter,
      iterations: ch.iterations,
    });
    // ribbon quads attached to each bone (bone origin = top of segment, hangs along -Y)
    // Optional ch.ribbon: tapered, pleated cloth strip (hero cloaks) instead of a flat plane.
    const width = (ch.width || 0.2) * (rig.dims.scale);
    const segLen = ch.segmentLength;
    const rib = ch.ribbon || null;
    for (let i = 0; i < chain.boneCount; i++) {
      let geo, meshPos;
      if (rib) {
        const t0 = i / chain.boneCount, t1 = (i + 1) / chain.boneCount;
        const wT = (rib.wTop + (rib.wBottom - rib.wTop) * t0) * rig.dims.scale;
        const wB = (rib.wTop + (rib.wBottom - rib.wTop) * t1) * rig.dims.scale;
        geo = ribbonGeometry(wT, wB, segLen, { pleats: rib.pleats, pleatDepth: rib.pleatDepth, phase: rib.phase || 0, nu: rib.nu ?? 4, nv: rib.nv ?? 2 });
        meshPos = [0, 0, 0];
      } else {
        geo = new THREE.PlaneGeometry(width, segLen);
        meshPos = [0, -segLen / 2, 0];
      }
      const mesh = rig.addMesh({
        parent: chain.bones[i],
        geometry: geo,
        material: ch.material,
        position: meshPos,
        rotation: [0, 0, 0],
        zone: ch.zone || ZONE.CLOTH,
        rim: ch.rim !== false,
        name: `${ch.name}_seg${i}`,
      });
      rig.parts.cloth.push(mesh);
    }
    rig.clothChains.push({ name: ch.name, chain, anchor });
    chainsOut.push(chain);
  }
  return solver;
}

/**
 * attachVFXSockets(rig, [{ name, parent, position:[x,y,z], color? }])
 * Creates named Object3D sockets with a toggleable additive marker (VFX bucket, not in rim pass).
 */
export function attachVFXSockets(rig, spec = []) {
  const markerMats = new Map();
  for (const s of spec) {
    const parent = resolveParent(rig, s.parent);
    const sock = new THREE.Object3D();
    sock.name = `Socket_${s.name}`;
    if (s.position) sock.position.set(s.position[0], s.position[1], s.position[2]);
    if (s.rotation) sock.rotation.set(s.rotation[0], s.rotation[1], s.rotation[2]);
    parent.add(sock);
    const colorKey = JSON.stringify(s.color || [0.25, 0.9, 0.95]);
    if (!markerMats.has(colorKey)) markerMats.set(colorKey, createVFXMaterial({ color: s.color || [0.25, 0.9, 0.95], intensity: 1.5, pulse: 1.0 }));
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.022 * rig.dims.scale, 0), markerMats.get(colorKey));
    applyVertexZone(marker.geometry, ZONE.NONE);
    marker.layers.set(LAYERS.WORLD);
    marker.visible = rig.showSockets;
    marker.userData.socketMarker = true; // visibility is owned by setShowSockets, never by the F5 first-person pass
    sock.add(marker);
    sock.userData.marker = marker;
    rig.sockets[s.name] = sock;
    rig.parts.vfx.push(marker);
    if (s.boneHideFP) rig.parts.hideFP.push(marker);
  }
  return rig.sockets;
}

/**
 * getHitgroups(rig) -> world-space damage volumes.
 * 4 authoritative hitgroups: HEAD (4.0x), CHEST_ARMS (1.0x), STOMACH_PELVIS (1.25x), LEGS (0.75x).
 * Volumes are proportional to the 1.80 m / 0.60 m tactical capsule and scale with crouch (1.35 m at 75%).
 * They are completely decoupled from armor plates, capes and hair meshes.
 */
export function getHitgroups(rig, out = []) {
  if (typeof rig.customHitgroups === 'function') return rig.customHitgroups(rig, out);
  out.length = 0;
  const d = rig.dims;
  const H = d.height * d.scale > 0 ? d.height : 1.8;
  const k = H / 1.8;
  const sy = 1 - (rig.crouchBlend || 0) * (1 - CAPSULE.crouchRatio);
  rig.root.getWorldPosition(_p);
  const px = _p.x, py = _p.y, pz = _p.z;
  const yaw = rig.getBodyYaw();
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const toWorld = (lx, ly, lz, o) => { o.x = px + lx * c + lz * s; o.y = py + ly * sy; o.z = pz - lx * s + lz * c; return o; };
  const add = (group, ax, ay, az, bx, by, bz, r) => {
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    toWorld(ax, ay, az, a); toWorld(bx, by, bz, b);
    out.push({ group, a, b, r });
  };
  // HEAD
  add('HEAD', 0, 0.862 * H, 0, 0, 0.928 * H, 0, 0.132 * k);
  // CHEST_ARMS: torso capsule sized to the 0.60 m tactical capsule diameter
  add('CHEST_ARMS', 0, 0.60 * H, 0, 0, 0.795 * H, 0, 0.295 * k);
  // STOMACH_PELVIS
  add('STOMACH_PELVIS', 0, 0.37 * H, 0, 0, 0.55 * H, 0, 0.24 * k);
  // LEGS: two capsules (character left at +X, right at -X)
  const hx = 0.062 * H;
  add('LEGS', hx, 0.05 * H, 0, hx, 0.40 * H, 0, 0.115 * k);
  add('LEGS', -hx, 0.05 * H, 0, -hx, 0.40 * H, 0, 0.115 * k);
  return out;
}

/** getViewmodelRig(rig) -> isolated 1P viewmodel rig { root, model, muzzle, setSide(), materials } */
export function getViewmodelRig(rig) {
  return rig.viewmodel;
}
