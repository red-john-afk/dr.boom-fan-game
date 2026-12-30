// 3d-shooter/src/character/doom.cloth.js
// Doctor Doom cloak (Garment_Dynamic): sculpted cowl folds around the neck, fitted shoulder cape caps,
// back yoke, and multi-chain cloth-sim bones for the floor-length A-frame cloak (hem 0.95 m, Y 0.06 m)
// plus split front/back tunic skirt panels hanging to mid-thigh (Y 0.68 m).
// Garment_Dynamic local frame: child of Torso_Group (Spine1), offset (0, 0.215H, -0.135k).

import * as THREE from 'three';
import { ZONE, mix, sstep } from '../core/textures.js';
import { createBatchSet, paramSurface, xform, normalQuat } from '../core/geoBatch.js';
import { attachVFXSockets, buildDynamicCloth } from './characterBase.js';
import { createVFXMaterial } from '../core/materials.js';
import { plane } from './doom.prims.js';

export function garmentOrigin(rig) {
  const d = rig.dims;
  return {
    gy: d.hipsY + d.spineOff + d.spine1Off + d.garmentY,
    gz: d.garmentZ,
  };
}

export function buildDoomCloth(rig) {
  const { gy, gz } = garmentOrigin(rig);
  // world (x, y, z) -> Garment_Dynamic local
  const W = (x, y, z) => [x, y - gy, z - gz];
  const B = createBatchSet(rig.materials);

  // 1. Cowl collar: 7 deep radial fabric folds around the neck flaring onto the shoulders
  B.add('hoodCloth', paramSurface(64, 8, (u, v) => {
    const psi = -Math.PI + u * Math.PI * 2;
    const yW = mix(1.470, 1.655, v);
    const t = Math.pow(v, 0.8);
    const rx = mix(0.198, 0.084, t);
    const rz = mix(0.176, 0.079, t);
    const fold = (0.016 * Math.pow(1 - v, 0.7) * Math.sin(7 * psi + 0.7)
      + 0.007 * Math.pow(1 - v, 0.85) * Math.sin(11 * psi + 1.3));
    return W((rx + fold) * Math.sin(psi), yW, -0.010 + (rz + fold) * Math.cos(psi));
  }));

  // 2. Back cape yoke (connects the shoulder caps to the sim-chain anchor line)
  B.add('hoodCloth', paramSurface(14, 6, (u, v) => {
    const uu = u * 2 - 1;
    const x = uu * mix(0.285, 0.400, v);
    const yW = mix(1.575, 1.298, v) + 0.020 * (1 - uu * uu) * v;
    // Centre sits behind the cuirass back plate for the full height; outer corners wrap forward to the side columns.
    const fold = 0.020 * Math.cos(uu * Math.PI * 4.5) * sstep(0.12, 0.75, Math.abs(uu)) + 0.010 * Math.cos(uu * Math.PI * 5.0);
    const zW = -0.198 + 0.126 * Math.pow(Math.abs(uu), 1.7) + 0.014 * (1 - uu * uu) * (1 - v) - 0.012 * v + fold * (0.35 + 0.65 * v);
    return W(x, yW, zW);
  }));

  // 3. Shoulder cape caps: rounded cloth draped over each pauldron from neck to outer shoulder
  for (const s of [1, -1]) {
    B.add('hoodCloth', paramSurface(8, 7, (u, v) => {
      const x = mix(0.055, 0.292, u);
      const z = mix(0.090, -0.105, v);
      const yBase = 1.618 + 0.062 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.96)), 1.15);
      const zDrop = 0.060 * Math.pow(Math.max(0, Math.abs(v - 0.38) - 0.25) / 0.55, 1.6);
      return W(s * x, yBase - zDrop - 0.012 * u * u, z);
    }, { flip: s < 0 }));
  }

  // Cowl / shoulder caps sit around the 1P eye pivot: hide them in first person (the 3P body parts are hidden
  // by setFirstPerson too) and reveal the full hood/mask/cloak on the F5 swap back to third person.
  B.flush(rig, rig.groups.garment, { name: 'GarmentCape', zone: ZONE.CLOTH, hideFP: true, rim: true, bucket: 'cloth' });

  // 4. Cloth-sim bone chains
  const chains = [];

  // Floor-length A-frame cloak: 7 pleated columns x 5 bones from the yoke (Y ~1.30) to the hem (Y ~0.06).
  // Column centers span 0.72 m, hem ribbon widths 0.218 m (scaled) overlap into folds => 0.95 m hem.
  const capeCols = [-0.360, -0.240, -0.120, 0, 0.120, 0.240, 0.360];
  const pleatZ = [0.014, -0.016, 0.016, -0.016, 0.016, -0.016, 0.014];
  capeCols.forEach((x, i) => {
    const outer = Math.abs(x / 0.360);
    chains.push({
      name: `cape_${i}`,
      parentGroup: 'Garment_Dynamic',
      // anchor line wraps around the body like the yoke bottom edge (centre back -> outer sides forward)
      anchorPos: W(x, 1.300 - 0.032 * Math.pow(outer, 2.2), -0.185 + 0.115 * Math.pow(outer, 1.7) + pleatZ[i]),
      boneCount: 5,
      segmentLength: 0.247 - 0.004 * outer,
      ribbon: { wTop: 0.118, wBottom: 0.218, pleats: 1.25, pleatDepth: 0.020, phase: i * 1.57, nu: 6, nv: 2 },
      material: rig.materials.hoodCloth,
      stiffness: 0.94, damping: 0.972, drag: 0.34, radius: 0.028,
      groundOffset: 0.06, windScale: 0.55, flutter: 0.8, iterations: 7,
    });
  });

  // Wool tunic skirt: split rectangular front and back panels hanging to mid-thigh (Y 0.68 m)
  for (const [panel, zW] of [['tabard_front', 0.134], ['tabard_back', -0.120]]) {
    for (const sx of [-0.060, 0.060]) {
      chains.push({
        name: `${panel}_${sx > 0 ? 'L' : 'R'}`,
        parentGroup: 'Garment_Dynamic',
        anchorPos: W(sx, 0.978, zW),
        boneCount: 2,
        segmentLength: 0.150,
        ribbon: { wTop: 0.132, wBottom: 0.156, pleats: 0.5, pleatDepth: 0.006, phase: sx > 0 ? 0.5 : -0.5, nu: 3, nv: 2 },
        material: rig.materials.tunicCloth,
        stiffness: 0.90, damping: 0.965, drag: 0.42, radius: 0.020,
        groundOffset: 0.02, windScale: 0.35, flutter: 0.5, iterations: 6,
      });
    }
  }

  buildDynamicCloth(rig, {
    solver: { seed: 18801, fixedHz: 120, gravity: 7.2, wind: [0.85, 0.10, -0.45], windStrength: 0.75, turbulence: 0.32 },
    chains,
  });
}

// ---------------------------------------------------------------------------
// VFX sockets: palm arcane emitters 0.03 m off each gauntlet palm + additive glow sprites
// ---------------------------------------------------------------------------
export function attachDoomSockets(rig) {
  const EMERALD = [0.141, 1.0, 0.416]; // #24FF6A (socket marker tint)
  const EMERALD_GLOW = [0.017, 0.92, 0.15]; // linear-space emerald => #24FF6A after sRGB encode
  attachVFXSockets(rig, [
    { name: 'Palm_L', parent: 'Hand_L', position: [-0.061, -0.048, 0.004], color: EMERALD, boneHideFP: true },
    { name: 'Palm_R', parent: 'Hand_R', position: [0.061, -0.048, 0.004], color: EMERALD, boneHideFP: true },
    { name: 'Chest', parent: 'Torso_Group', position: [0, 0.170, 0.185], color: [0.95, 0.78, 0.32], boneHideFP: true },
    { name: 'Head', parent: 'Head_Group', position: [0, 0.110, 0.090], color: [0.95, 0.78, 0.32], boneHideFP: true },
    { name: 'Foot_L', parent: 'Foot_L', position: [0, -0.060, 0.060], color: [0.95, 0.72, 0.30] },
    { name: 'Foot_R', parent: 'Foot_R', position: [0, -0.060, 0.060], color: [0.95, 0.72, 0.30] },
  ]);

  // Lightweight additive glow sprite over each palm vent (VFX bucket, not in the rim pass)
  const glowMat = createVFXMaterial({ color: [0.020, 0.85, 0.13], intensity: 0.85, pulse: 1.3, radial: true });
  for (const [tag, s] of [['_L', 1], ['_R', -1]]) {
    const geo = plane(0.085, 0.085);
    geo.applyMatrix4(xform({ quaternion: normalQuat([-s, 0, 0]) }));
    rig.addMesh({
      parent: rig.bones['Hand' + tag],
      geometry: geo,
      material: glowMat,
      position: [-s * 0.062, -0.048, 0.004],
      zone: ZONE.NONE,
      rim: false,
      vfx: true,
      hideFP: true,
      name: `PalmGlow${tag}`,
    });
  }
}
