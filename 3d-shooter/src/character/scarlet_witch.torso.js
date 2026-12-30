import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { paramGrid, sph, spline3D, extrudePoly } from './scarlet_witch.prims.js';

const TY0=-0.05, TY1=0.32, TH=TY1-TY0;
function yOf(v){return mix(TY0,TY1,v);}
function rxOf(v){
  // hourglass: bust 0.17, waist 0.13, hips 0.19
  const bust=0.175, waist=0.125, hip=0.195;
  if(v<0.45) return mix(hip,bust,v/0.45);
  if(v<0.62) return mix(bust,waist,(v-0.45)/0.17);
  return mix(waist,bust*0.92,(v-0.62)/0.38);
}
export function swTorsoSurface(u,v){
  const vv=Math.min(0.999,Math.max(0.001,v));
  const psi=-Math.PI+u*Math.PI*2; const cp=Math.cos(psi), sp=Math.sin(psi);
  const sx=Math.sign(sp)*Math.pow(Math.abs(sp),0.82);
  const sc=Math.sign(cp)*Math.pow(Math.abs(cp),0.82);
  const r=rxOf(vv);
  let x=r*sx, z=0.02*sc;
  // front sweetheart dip
  if(cp>0) z+=0.006*cp*gauss1(vv,0.62,0.08);
  return [x,yOf(vv),z];
}
function gauss1(x,c,w){const d=(x-c)/w;return Math.exp(-0.5*d*d);}

export function buildTorso(rig){
  const M=rig.materials;
  // bodice shell
  {
    const S=createBatchSet({bodice:M.bodice, bodicePanel:M.bodicePanel, yoke:M.yoke});
    S.add('bodice', paramGrid(36,26, swTorsoSurface,{uvScale:[1,1]}));
    // chevron armor panels on front
    for(let i=0;i<5;i++){
      const y=0.18-i*0.06;
      S.add('bodicePanel', sph(0.03,12,8),{position:[0,y,0.13],scale:[1.6,0.35,0.4]});
    }
    // shoulder yoke
    S.add('yoke', sph(0.12,16,10),{position:[0,0.28,0.0],scale:[1.3,0.35,0.9]});
    S.flush(rig,rig.groups.torso,{name:'SWTorso',zone:ZONE.SKIN_SOFT,hideFP:false,rim:true,bucket:'torso'});
  }
  // arms attached later; store nothing
  void extrudePoly; void spline3D;
}
export { gauss1 };
