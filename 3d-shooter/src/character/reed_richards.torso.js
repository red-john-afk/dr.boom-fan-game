import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { paramGrid, sph, extrudePoly } from './reed_richards.prims.js';

const TY0=-0.06, TY1=0.30;
function yOf(v){return mix(TY0,TY1,v);}
function rxOf(v){ if(v<0.5) return mix(0.19,0.20,v/0.5); return mix(0.20,0.17,(v-0.5)/0.5); }
export function rrTorsoSurface(u,v){
  const vv=Math.min(0.999,Math.max(0.001,v));
  const psi=-Math.PI+u*Math.PI*2; const cp=Math.cos(psi),sp=Math.sin(psi);
  const sx=Math.sign(sp)*Math.pow(Math.abs(sp),0.85);
  const sc=Math.sign(cp)*Math.pow(Math.abs(cp),0.85);
  const r=rxOf(vv);
  let x=r*sx, z=0.014*sc;
  return [x,yOf(vv),z];
}

export function buildTorso(rig){
  const M=rig.materials;
  {
    const S=createBatchSet({suit:M.suit, suitRib:M.suitRib, white:M.white, buckle:M.buckle});
    S.add('suit', paramGrid(36,26, rrTorsoSurface,{uvScale:[1,1]}));
    // micro-rib knit normal via suitRib patches on torso
    S.add('suitRib', paramGrid(36,26, rrTorsoSurface,{uvScale:[6,6]}));
    // collar yoke
    S.add('white', sph(0.17,16,8),{position:[0,0.27,0.02],scale:[1.05,0.32,0.85]});
    // belt
    S.add('white', sph(0.18,16,6),{position:[0,0.02,0.0],scale:[1.05,0.22,0.95]});
    // buckle
    S.add('buckle', sph(0.025,12,8),{position:[0,0.02,0.14],scale:[1.0,1.0,0.4]});
    S.flush(rig,rig.groups.torso,{name:'RRTorso',zone:ZONE.SKIN_SOFT,hideFP:false,rim:true,bucket:'torso'});
  }
  // chest emblem at Y=1.42 (local 0.439)
  {
    const E=createBatchSet({white:M.white, suit:M.suit});
    E.add('white', sph(0.062,16,8),{position:[0,0.439,0.16],scale:[1.0,1.0,0.12]});
    E.add('suit', sph(0.066,16,8),{position:[0,0.439,0.155],scale:[1.0,1.0,0.06]}); // border
    // numeral 4 from two boxes
    E.add('suit', new THREE.BoxGeometry(0.012,0.042,0.012),{position:[0.005,0.439,0.168]});
    E.add('suit', new THREE.BoxGeometry(0.040,0.012,0.012),{position:[-0.008,0.448,0.168]});
    E.flush(rig,rig.groups.torso,{name:'RREmblem',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'torso'});
  }
  void extrudePoly;
}
