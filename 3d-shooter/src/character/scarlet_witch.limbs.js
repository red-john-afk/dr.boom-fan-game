import * as THREE from 'three';
import { ZONE, mix, sstep } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { paramGrid, sph, spline3D, chainSegment } from './scarlet_witch.prims.js';

export function buildLimbs(rig){
  const M=rig.materials; const s=1;
  // arms: upper arm + forearm + hand + bracer
  for(const side of [1,-1]){
    const A=createBatchSet({skin:M.skin, bracer:M.bracer});
    // upper arm
    A.add('skin', sph(0.055,14,10),{position:[side*0.20,0.18,0.0],scale:[1.0,1.6,1.0]});
    // forearm
    A.add('bracer', sph(0.048,14,10),{position:[side*0.27,-0.06,0.0],scale:[1.0,2.0,1.0]});
    // hand
    A.add('skin', sph(0.038,12,8),{position:[side*0.30,-0.26,0.0],scale:[1.1,0.9,0.8]});
    // fingerless bracer wrap over hand back
    A.add('bracer', sph(0.040,12,8),{position:[side*0.30,-0.24,0.02],scale:[1.0,0.7,0.6]});
    // middle finger anchor strap
    A.add('bracer', spline3D([[side*0.28,-0.20,0.04],[side*0.31,-0.28,0.04]],{radius:0.006,radial:6,segs:10})||sph(0.001,4,4));
    A.flush(rig, side>0?rig.groups.arm_R:rig.groups.arm_L, {name:side>0?'SWArmR':'SWArmL',zone:ZONE.SKIN_SOFT,hideFP:true,rim:true,bucket:'limbs'});
  }
  // legs: thigh + calf + boot with 0.035 block heel
  for(const side of [1,-1]){
    const L=createBatchSet({trousers:M.trousers, boot:M.boot});
    L.add('trousers', sph(0.085,16,12),{position:[side*0.09,-0.10,0.0],scale:[1.0,2.4,1.0]});
    L.add('trousers', sph(0.062,14,10),{position:[side*0.09,-0.42,0.0],scale:[1.0,2.0,1.0]});
    L.add('boot', sph(0.068,16,12),{position:[side*0.09,-0.62,0.0],scale:[1.0,1.3,1.1]});
    // block heel
    L.add('boot', sph(0.025,8,6),{position:[side*0.09,-0.78,-0.04],scale:[0.9,0.6,0.9]});
    L.flush(rig, side>0?rig.groups.leg_R:rig.groups.leg_L, {name:side>0?'SWLegR':'SWLegL',zone:ZONE.SKIN_SOFT,hideFP:false,rim:true,bucket:'limbs'});
  }
  void chainSegment;
}
