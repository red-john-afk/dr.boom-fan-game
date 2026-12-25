import { createCharacterRig } from './characterBase.js';
import { DS_MATERIALS, DS_HEIGHT, DS_HIPS_Y, DS_HEAD_UNIT, dsHitgroups, clamp01 } from './doctor_strange.prims.js';
import { buildHead as buildDSHead } from './doctor_strange.head.js';
import { buildTorso as buildDSTorso } from './doctor_strange.torso.js';
import { buildLimbs as buildDSLimbs } from './doctor_strange.limbs.js';
import { buildDynamicCloth as buildDSCloth, attachVFXSockets as attachDSSockets } from './doctor_strange.cloth.js';
import { buildDSViewmodel } from './doctor_strange.rigs.js';

export const DS_ANIM_STYLE = Object.freeze({
  strideAmpScale: 0.95, cycleDistScale: 1.0, weightDrop: 0.9, turnThresholdDeg: 50,
  lowStance:0, hunch:0, levitationIdle:1, dipGain:1.1, dipCrouch:0.4, clothColliderScale:1.15,
});

export function buildHead(rig){ return buildDSHead(rig); }
export function buildTorso(rig){ buildDSTorso(rig); }
export function buildLimbs(rig){ buildDSLimbs(rig); }
export function buildDynamicCloth(rig){ buildDSCloth(rig); }
export function attachVFXSockets(rig){ attachDSSockets(rig); }
export function getHitgroups(rig,out=[]){ return dsHitgroups(rig,out); }
export function getViewmodelRig(rig){ return rig.viewmodel; }
export function getViewerConfig(){ return { sliders:['levitationIdle'], toggles:['levitation-idle'] }; }

export function createDoctorStrange(opts={}){
  const H=DS_HEIGHT;
  const rig=createCharacterRig({
    id:'doctor_strange', name:'Doctor Strange (Stephen Strange)', height:H,
    faction:opts.faction||'ALLY', materialDefs:DS_MATERIALS, profile:opts.profile||'menu_showcase',
    dimsOverride:{ shoulderX:0.20, shoulderY:0.17, eyeHeight:1.62, hipX:0.11, hipDropY:-0.02,
      upperArmLen:0.28, forearmLen:0.26, handLen:0.11, thighLen:0.44, shinLen:0.42, ankleRest:0.09 },
    hitgroups:dsHitgroups, animStyle:DS_ANIM_STYLE,
  });
  rig.levitationIdle = opts.levitationIdle?1:0;
  buildDSHead(rig); buildDSTorso(rig); buildDSLimbs(rig); buildDSCloth(rig); attachDSSockets(rig);
  rig.viewmodel = buildDSViewmodel(rig);
  rig.setLevitationIdle = (v)=>{ rig.levitationIdle = v?1:0; };
  rig.heroInfo={id:'doctor_strange',prompt:6,name:'Doctor Strange',height:H,headUnit:DS_HEAD_UNIT,hipsY:DS_HIPS_Y,shoulderSpan:0.46,chestWidth:0.40};
  return rig;
}
void clamp01;
