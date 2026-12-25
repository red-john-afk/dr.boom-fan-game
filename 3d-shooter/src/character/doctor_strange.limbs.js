import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { sph, spline3D } from './doctor_strange.prims.js';

export function buildLimbs(rig){
  const M=rig.materials;
  for(const side of [1,-1]){
    const A=createBatchSet({tunicOuter:M.tunicOuter, tunicInner:M.tunicInner, leather:M.leather});
    A.add('tunicOuter', sph(0.055,14,10),{position:[side*0.20,0.18,0.0],scale:[1.0,1.6,1.0]});
    A.add('tunicInner', sph(0.046,14,10),{position:[side*0.20,-0.04,0.0],scale:[1.0,1.6,1.0]});
    A.add('tunicOuter', sph(0.040,12,8),{position:[side*0.22,-0.26,0.0],scale:[1.1,0.9,0.85]});
    // sling ring on left index+middle
    if(side<0){
      A.add('slingRing' in M? 'leather' : 'leather', sph(0.012,10,6),{position:[side*0.22,-0.20,0.04],scale:[1.4,0.6,1.0]});
    }
    A.flush(rig, side>0?rig.groups.arm_R:rig.groups.arm_L, {name:side>0?'DSArmR':'DSArmL',zone:ZONE.SKIN_SOFT,hideFP:true,rim:true,bucket:'limbs'});
  }
  // legs with wraps
  for(const side of [1,-1]){
    const L=createBatchSet({trousers:M.trousers, boot:M.boot, leather:M.leather});
    L.add('trousers', sph(0.088,16,12),{position:[side*0.09,-0.10,0.0],scale:[1.0,2.4,1.0]});
    L.add('trousers', sph(0.062,14,10),{position:[side*0.09,-0.42,0.0],scale:[1.0,2.0,1.0]});
    // crisscross wraps
    for(let i=0;i<4;i++){
      L.add('leather', sph(0.012,8,6),{position:[side*0.13,-0.30-i*0.08,0.04],scale:[1.0,0.4,1.0]});
    }
    L.add('boot', sph(0.072,16,12),{position:[side*0.09,-0.62,0.0],scale:[1.0,1.35,1.1]});
    L.flush(rig, side>0?rig.groups.leg_R:rig.groups.leg_L, {name:side>0?'DSLegR':'DSLegL',zone:ZONE.SKIN_SOFT,hideFP:false,rim:true,bucket:'limbs'});
  }
  void spline3D;
}
