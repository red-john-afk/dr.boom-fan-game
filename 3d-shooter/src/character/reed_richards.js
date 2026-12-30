import { createCharacterRig } from './characterBase.js';
import { RR_MATERIALS, RR_HEIGHT, RR_HIPS_Y, RR_HEAD_UNIT, rrHitgroups, clamp01 } from './reed_richards.prims.js';
import { buildHead as buildRRHead } from './reed_richards.head.js';
import { buildTorso as buildRRTorso } from './reed_richards.torso.js';
import { buildLimbs as buildRRLimbs } from './reed_richards.limbs.js';
import { buildDynamicCloth as buildRRCloth, attachVFXSockets as attachRRSockets } from './reed_richards.cloth.js';
import { buildRRViewmodel } from './reed_richards.rigs.js';

export const RR_ANIM_STYLE = Object.freeze({
  strideAmpScale: 1.0, cycleDistScale: 1.0, weightDrop: 0.85, turnThresholdDeg: 55,
  lowStance:0, hunch:0, dipGain:1.2, dipCrouch:0.5, clothColliderScale:1.0,
});

export function buildHead(rig){ return buildRRHead(rig); }
export function buildTorso(rig){ buildRRTorso(rig); }
export function buildLimbs(rig){ buildRRLimbs(rig); }
export function buildDynamicCloth(rig){ buildRRCloth(rig); }
export function attachVFXSockets(rig){ attachRRSockets(rig); }
export function getHitgroups(rig,out=[]){ return rrHitgroups(rig,out); }
export function getViewmodelRig(rig){ return rig.viewmodel; }
export function getViewerConfig(){ return { sliders:['armStretch','neckStretch','spineStretch'], toggles:['beard'] }; }

export function createReedRichards(opts={}){
  const H=RR_HEIGHT;
  const rig=createCharacterRig({
    id:'reed_richards', name:'Reed Richards (Mister Fantastic)', height:H,
    faction:opts.faction||'ALLY', materialDefs:RR_MATERIALS, profile:opts.profile||'menu_showcase',
    dimsOverride:{ shoulderX:0.20, shoulderY:0.16, eyeHeight:1.64, hipX:0.10, hipDropY:-0.02,
      upperArmLen:0.29, forearmLen:0.27, handLen:0.11, thighLen:0.46, shinLen:0.43, ankleRest:0.09 },
    hitgroups:rrHitgroups, animStyle:RR_ANIM_STYLE,
  });
  rig.beard = !!opts.beard;
  buildRRHead(rig); buildRRTorso(rig); buildRRLimbs(rig); buildRRCloth(rig); attachRRSockets(rig);
  rig.viewmodel = buildRRViewmodel(rig);
  // elastic hooks
  rig.setElasticStretch = function(partName, stretchFactor, bendVector){
    const S=Math.max(1.0, stretchFactor);
    const sx=1/Math.sqrt(S);
    const chain = rig.elastic && rig.elastic[partName];
    if(!chain) return;
    for(const b of chain.bones){
      b.scale.set(sx, S, sx);
    }
    if(bendVector && chain.bones.length){
      // apply bend to last bone
      const last=chain.bones[chain.bones.length-1];
      last.rotation.x = bendVector.x||0;
      last.rotation.z = bendVector.z||0;
    }
  };
  rig.setBeard = function(v){ rig.beard=!!v; if(rig._rr && rig._rr.beardGroup) rig._rr.beardGroup.visible=!!v; };
  rig.heroInfo={id:'reed_richards',prompt:7,name:'Reed Richards',height:H,headUnit:RR_HEAD_UNIT,hipsY:RR_HIPS_Y,shoulderSpan:0.44,chestWidth:0.40};
  return rig;
}
void clamp01;
