import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { sph } from './iron_man.prims.js';

export function buildLimbs(rig){
  const M=rig.materials;
  // arms
  for(const side of [1,-1]){
    const g=side>0?rig.groups.arm_R:rig.groups.arm_L;
    const A=createBatchSet({crimson:M.crimson, gold:M.gold, gunmetal:M.gunmetal, repulsor:M.repulsor});
    // upper arm bicep (gold sleeve)
    A.add('gold', sph(0.055,14,10),{position:[side*0.0, -0.12, 0.0],scale:[1.0,1.8,1.0]});
    // forearm (crimson)
    A.add('crimson', sph(0.048,14,10),{position:[side*0.0,-0.36,0.0],scale:[1.0,1.8,1.0]});
    // gauntlet
    A.add('crimson', sph(0.05,12,8),{position:[side*0.0,-0.52,0.0],scale:[1.1,0.9,1.1]});
    // wrist servo (gunmetal)
    A.add('gunmetal', sph(0.042,12,8),{position:[side*0.0,-0.46,0.0],scale:[1.15,0.35,1.15]});
    // repulsor disc in palm
    A.add('repulsor', sph(0.024,12,8),{position:[side*0.0,-0.58,0.06],scale:[1.0,0.3,1.0]});
    A.flush(rig,g,{name:side>0?'IMArmR':'IMArmL',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'limbs'});
  }
  // legs
  for(const side of [1,-1]){
    const g=side>0?rig.groups.leg_R:rig.groups.leg_L;
    const L=createBatchSet({crimson:M.crimson, gold:M.gold, gunmetal:M.gunmetal, jet:M.jet});
    L.add('crimson', sph(0.085,16,12),{position:[0,-0.12,0.0],scale:[1.0,2.2,1.0]});
    // upper thigh gold
    L.add('gold', sph(0.075,14,10),{position:[0,-0.02,0.0],scale:[1.05,0.9,1.05]});
    L.add('crimson', sph(0.062,14,10),{position:[0,-0.42,0.0],scale:[1.0,2.0,1.0]});
    L.add('gunmetal', sph(0.055,12,8),{position:[0,-0.32,0.0],scale:[1.1,0.3,1.1]});
    L.add('crimson', sph(0.072,14,10),{position:[0,-0.62,0.0],scale:[1.0,1.3,1.1]});
    // boot jets under forefoot and heel
    L.add('jet', sph(0.018,10,6),{position:[0,-0.70,0.06],scale:[1.0,0.4,1.0]});
    L.add('jet', sph(0.018,10,6),{position:[0,-0.70,-0.04],scale:[1.0,0.4,1.0]});
    L.flush(rig,g,{name:side>0?'IMLegR':'IMLegL',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'limbs'});
  }
}
