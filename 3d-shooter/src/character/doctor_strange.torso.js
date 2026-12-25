import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { paramGrid, sph, spline3D, extrudePoly } from './doctor_strange.prims.js';

const TY0=-0.06, TY1=0.30;
function yOf(v){return mix(TY0,TY1,v);}
function rxOf(v){ // upright sorcerer: chest 0.20, waist 0.16, hips 0.21
  if(v<0.5) return mix(0.21,0.20,v/0.5);
  return mix(0.20,0.17,(v-0.5)/0.5);
}
export function dsTorsoSurface(u,v){
  const vv=Math.min(0.999,Math.max(0.001,v));
  const psi=-Math.PI+u*Math.PI*2; const cp=Math.cos(psi), sp=Math.sin(psi);
  const sx=Math.sign(sp)*Math.pow(Math.abs(sp),0.85);
  const sc=Math.sign(cp)*Math.pow(Math.abs(cp),0.85);
  const r=rxOf(vv);
  let x=r*sx, z=0.015*sc;
  return [x,yOf(vv),z];
}

export function buildTorso(rig){
  const M=rig.materials;
  {
    const S=createBatchSet({tunicOuter:M.tunicOuter, tunicInner:M.tunicInner, sash:M.sash, leather:M.leather});
    S.add('tunicOuter', paramGrid(36,26, dsTorsoSurface,{uvScale:[1,1]}));
    // inner collar/sleeves peek
    S.add('tunicInner', sph(0.16,16,10),{position:[0,0.26,0.02],scale:[1.05,0.35,0.8]});
    // chest pleats
    for(let i=0;i<6;i++){
      const y=0.16-i*0.05;
      S.add('tunicOuter', sph(0.02,10,6),{position:[0,y,0.16],scale:[2.6,0.25,0.5]});
    }
    // sash/obi at waist
    S.add('sash', sph(0.17,16,8),{position:[0,0.02,0.0],scale:[1.05,0.25,0.95]});
    // leather straps
    S.add('leather', spline3D([[-0.12,0.24,0.10],[0,0.20,0.13],[0.12,0.24,0.10]],{radius:0.010,radial:6,segs:16})||sph(0.001,4,4));
    S.flush(rig,rig.groups.torso,{name:'DSTorso',zone:ZONE.SKIN_SOFT,hideFP:false,rim:true,bucket:'torso'});
  }
  // Eye of Agamotto on chest
  {
    const A=createBatchSet({agamotto:M.agamotto, timeStone:M.timeStone});
    A.add('agamotto', sph(0.0375,16,12),{position:[0,0.18,0.15],scale:[1.0,1.0,0.5]});
    A.add('timeStone', sph(0.018,12,8),{position:[0,0.18,0.165]});
    A.flush(rig,rig.groups.torso,{name:'DSAgamotto',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'torso'});
  }
  void extrudePoly;
}
