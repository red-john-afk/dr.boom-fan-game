// 3d-shooter/src/character/spiderman_tom.cloth.js
// Spider-Man (Tom Holland): dynamic cloth = lightweight wrist web-nozzle harness hook only.
// The MCU integrated suit is a skin-tight performance suit: no cape / skirt chains are simulated.
// attachSpiderSockets(): Socket_WebNozzle_L / _R at the inner-wrist vents for silk / tracer discharge.

import { attachVFXSockets } from './characterBase.js';

export function buildSpiderCloth(rig) {
  // Empty cloth hook: the harness is the exposed gunmetal web-shooter cuff built on each Forearm bone.
  // No cloth solver chains (keeps the character at zero cloth cost); reserved for a future nozzle tether.
  rig.clothChains = rig.clothChains || [];
}

export function attachSpiderSockets(rig) {
  const WEB = [0.90, 0.95, 1.0]; // #E6F2FF silk / tracer tint
  attachVFXSockets(rig, [
    { name: 'WebNozzle_L', parent: 'Forearm_L', position: [-0.040, -0.26815 + 0.024, 0.030], color: WEB, boneHideFP: true },
    { name: 'WebNozzle_R', parent: 'Forearm_R', position: [0.040, -0.26815 + 0.024, 0.030], color: WEB, boneHideFP: true },
    { name: 'Chest', parent: 'Torso_Group', position: [0, 0.070, 0.140], color: [0.95, 0.95, 1.0], boneHideFP: true },
    { name: 'Head', parent: 'Head_Group', position: [0, 0.075, 0.085], color: [0.95, 0.95, 1.0], boneHideFP: true },
    { name: 'Foot_L', parent: 'Foot_L', position: [0, -0.050, 0.060], color: [0.95, 0.95, 1.0] },
    { name: 'Foot_R', parent: 'Foot_R', position: [0, -0.050, 0.060], color: [0.95, 0.95, 1.0] },
  ]);
}
