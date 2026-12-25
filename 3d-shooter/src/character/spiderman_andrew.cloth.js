// 3d-shooter/src/character/spiderman_andrew.cloth.js
// Spider-Man — Andrew Garfield (TASM2): dynamic cloth = empty hook only.
// The TASM2 suit is a skin-tight performance suit: no cape / skirt / coat chains are simulated, so every
// garment stays rigidly attached to the skeleton and the rig stays clean during the ragdoll handoff.
// attachAndrewSockets(): flush inner-wrist silk sockets Socket_WebNozzle_L / _R (+ chest / head / feet).

import { attachVFXSockets } from './characterBase.js';

export function buildAndrewCloth(rig) {
  rig.clothChains = rig.clothChains || [];
}

export function attachAndrewSockets(rig) {
  const FA = rig.dims.forearmLen;
  const rW = 0.026;
  const SILK = [0.92, 0.96, 1.0]; // white silk tint
  attachVFXSockets(rig, [
    { name: 'WebNozzle_L', parent: 'Forearm_L', position: [-rW, -FA + 0.030, 0.008], color: SILK, boneHideFP: true },
    { name: 'WebNozzle_R', parent: 'Forearm_R', position: [rW, -FA + 0.030, 0.008], color: SILK, boneHideFP: true },
    { name: 'Chest', parent: 'Torso_Group', position: [0, 0.070, 0.132], color: [0.95, 0.95, 1.0], boneHideFP: true },
    { name: 'Head', parent: 'Head_Group', position: [0, 0.080, 0.090], color: [0.95, 0.95, 1.0], boneHideFP: true },
    { name: 'Foot_L', parent: 'Foot_L', position: [0, -0.052, 0.060], color: [0.95, 0.95, 1.0] },
    { name: 'Foot_R', parent: 'Foot_R', position: [0, -0.052, 0.060], color: [0.95, 0.95, 1.0] },
  ]);
}
