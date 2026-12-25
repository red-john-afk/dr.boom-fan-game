import { createCharacterRig } from './characterBase.js';
import { IM_MATERIALS, IM_HEIGHT, IM_HIPS_Y, IM_HEAD_UNIT, imHitgroups, clamp01 } from './iron_man.prims.js';
import { buildHead as buildIMHead } from './iron_man.head.js';
import { buildTorso as buildIMTorso } from './iron_man.torso.js';
import { buildLimbs as buildIMLimbs } from './iron_man.limbs.js';
import { buildDynamicCloth as buildIMCloth, attachVFXSockets as attachIMSockets } from './iron_man.cloth.js';
import { buildIMViewmodel } from './iron_man.rigs.js';

export const IM_ANIM_STYLE = Object.freeze({
  strideAmpScale: 0.9, cycleDistScale: 1.0, weightDrop: 0.8, turnThresholdDeg: 55,
  lowStance:0, hunch:0, dipGain:1.0, dipCrouch:0.4, clothColliderScale:1.0,
  hoverMode:0,
});

export function buildHead(rig){ return buildIMHead(rig); }
export function buildTorso(rig){ buildIMTorso(rig); }
export function buildLimbs(rig){ buildIMLimbs(rig); }
export function buildDynamicCloth(rig){ buildIMCloth(rig); }
export function attachVFXSockets(rig){ attachIMSockets(rig); }
export function getHitgroups(rig,out=[]){ return imHitgroups(rig,out); }
export function getViewmodelRig(rig){ return rig.viewmodel; }
export function getViewerConfig(){ return { sliders:['faceplateOpen','flapsDeploy'], toggles:['hoverMode','arcLight'] }; }

export function createIronMan(opts={}){
  const H=IM_HEIGHT;
  const rig=createCharacterRig({
    id:'iron_man', name:'Iron Man (Tony Stark — Mark L/LXXXV)', height:H,
    faction:opts.faction||'ALLY', materialDefs:IM_MATERIALS, profile:opts.profile||'menu_showcase',
    dimsOverride:{ shoulderX:0.27, shoulderY:0.16, eyeHeight:1.64, hipX:0.11, hipDropY:-0.02,
      upperArmLen:0.28, forearmLen:0.26, handLen:0.11, thighLen:0.45, shinLen:0.43, ankleRest:0.09 },
    hitgroups:imHitgroups, animStyle:IM_ANIM_STYLE,
  });
  rig.faceplateOpen = opts.faceplateOpen?1:0;
  rig.flapsDeploy = opts.flapsDeploy||0;
  rig.hoverMode = !!opts.hoverMode;
  rig.arcLightEnabled = opts.arcLight!==false;
  buildIMHead(rig); buildIMTorso(rig); buildIMLimbs(rig); buildIMCloth(rig); attachIMSockets(rig);
  rig.viewmodel = buildIMViewmodel(rig);
  // faceplate open
  rig.setFaceplateOpen = function(t){
    const ang = (clamp01(t)*52)*Math.PI/180;
    const p=rig._im && rig._im.faceplatePivot;
    if(p) p.rotation.x = -ang;
    rig.faceplateOpen = clamp01(t);
  };
  rig.setFlapsDeploy = function(t){
    const v=clamp01(t);
    const f=rig._im && rig._im.flaps;
    if(f){ f.scale.y = v; f.visible = v>0.01; }
    rig.flapsDeploy=v;
  };
  rig.setHoverMode = function(v){
    rig.hoverMode=!!v;
    if(v){ rig.setFlapsDeploy(1); } else { rig.setFlapsDeploy(0); }
  };
  rig.setArcLight = function(v){
    rig.arcLightEnabled=!!v;
    if(rig.arcLight) rig.arcLight.intensity = v?1.2:0;
  };
  // initial
  rig.setFaceplateOpen(rig.faceplateOpen);
  rig.setFlapsDeploy(rig.flapsDeploy);
  rig.setArcLight(rig.arcLightEnabled);
  rig.heroInfo={id:'iron_man',prompt:8,name:'Iron Man',height:H,headUnit:IM_HEAD_UNIT,hipsY:IM_HIPS_Y,shoulderSpan:0.54,chestWidth:0.44};
  return rig;
}
void clamp01;
