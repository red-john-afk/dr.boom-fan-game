import { createCharacterRig } from './characterBase.js';
import { SW_MATERIALS, SW_HEIGHT, SW_HIPS_Y, SW_HEAD_UNIT, swHitgroups, clamp01 } from './scarlet_witch.prims.js';
import { buildHead as buildSWHead } from './scarlet_witch.head.js';
import { buildTorso as buildSWTorso } from './scarlet_witch.torso.js';
import { buildLimbs as buildSWLimbs } from './scarlet_witch.limbs.js';
import { buildDynamicCloth as buildSWCloth, attachVFXSockets as attachSWSockets } from './scarlet_witch.cloth.js';
import { buildSWViewmodel } from './scarlet_witch.rigs.js';

export const SW_ANIM_STYLE = Object.freeze({
  strideAmpScale: 1.0, cycleDistScale: 1.0, weightDrop: 0.85, turnThresholdDeg: 55,
  lowStance: 0, hunch: 0, hoverGlide: 1, dipGain: 1.2, dipCrouch: 0.5,
  clothColliderScale: 1.1,
});

export function buildHead(rig){ return buildSWHead(rig); }
export function buildTorso(rig){ buildSWTorso(rig); }
export function buildLimbs(rig){ buildSWLimbs(rig); }
export function buildDynamicCloth(rig){ buildSWCloth(rig); }
export function attachVFXSockets(rig){ attachSWSockets(rig); }
export function getHitgroups(rig,out=[]){ return swHitgroups(rig,out); }
export function getViewmodelRig(rig){ return rig.viewmodel; }
export function getViewerConfig(){ return { sliders:['hoverGlide'], toggles:['hover-glide'] }; }

export function createScarletWitch(opts={}){
  const H=SW_HEIGHT;
  const rig=createCharacterRig({
    id:'scarlet_witch', name:'Scarlet Witch (Wanda Maximoff)', height:H,
    faction:opts.faction||'ALLY', materialDefs:SW_MATERIALS, profile:opts.profile||'menu_showcase',
    dimsOverride:{ shoulderX:0.195, shoulderY:0.16, eyeHeight:1.52, hipX:0.105, hipDropY:-0.02,
      upperArmLen:0.265, forearmLen:0.245, handLen:0.105, thighLen:0.405, shinLen:0.385, ankleRest:0.085 },
    hitgroups:swHitgroups, animStyle:SW_ANIM_STYLE,
  });
  rig.hoverGlide = opts.hoverGlide?1:0;
  buildSWHead(rig);
  buildSWTorso(rig);
  buildSWLimbs(rig);
  buildSWCloth(rig);
  attachSWSockets(rig);
  rig.viewmodel = buildSWViewmodel(rig);
  rig.setHoverGlide = (v)=>{ rig.hoverGlide = v?1:0; };
  rig.heroInfo={id:'scarlet_witch',prompt:5,name:'Scarlet Witch (Wanda Maximoff)',height:H,headUnit:SW_HEAD_UNIT,hipsY:SW_HIPS_Y,shoulderSpan:0.42,chestWidth:0.35};
  return rig;
}
void clamp01;
