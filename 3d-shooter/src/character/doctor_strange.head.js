import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { paramGrid, sph, spline3D, hairClump } from './doctor_strange.prims.js';

const HEAD_Y0=-0.03, HEAD_H=0.23;
const RX=[[0,0.065],[0.2,0.082],[0.4,0.086],[0.6,0.082],[0.8,0.072],[1,0.04]];
const RZ=[[0,0.072],[0.25,0.086],[0.5,0.090],[0.75,0.082],[1,0.045]];
function t(t0,t1,x){const i=Math.min(t0.length-2,Math.floor(x*(t0.length-1)));const tt=x*(t0.length-1)-i;return t0[i]*(1-tt)+t0[i+1]*tt;}
export function dsHeadSurface(u,v){
  const vv=Math.min(0.999,Math.max(0.001,v));
  const psi=-Math.PI+u*Math.PI*2; const cp=Math.cos(psi),sp=Math.sin(psi);
  const rx=t(RX.map(r=>r[1]),RX,vv); const rz=t(RZ.map(r=>r[1]),RZ,vv);
  const sx=Math.sign(sp)*Math.pow(Math.abs(sp),0.85);
  const sc=Math.sign(cp)*Math.pow(Math.abs(cp),0.85);
  const y=mix(HEAD_Y0,HEAD_Y0+HEAD_H,vv);
  let x=rx*sx, z=rz*sc;
  // cheekbones
  z+=0.010*(Math.exp(-((psi-0.7)^2)/0.18)+Math.exp(-((psi+0.7)^2)/0.18))*gauss1(vv,0.45,0.07);
  // nose
  z+=0.016*Math.exp(-(psi*psi)/0.10)*gauss1(vv,0.48,0.06);
  // chin
  z+=0.010*Math.exp(-(psi*psi)/0.32)*gauss1(vv,0.12,0.05);
  return [x,y,z];
}
function gauss1(x,c,w){const d=(x-c)/w;return Math.exp(-0.5*d*d);}

export function buildHead(rig){
  const M=rig.materials; const refs={};
  rig._ds=refs;
  {
    const S=createBatchSet({skin:M.skin});
    S.add('skin', paramGrid(40,28, dsHeadSurface,{uvScale:[1,1]}));
    S.add('skin', sph(0.014,12,10),{position:[0,0.012,0.092],scale:[0.9,1.0,0.75]});
    S.add('skin', sph(0.020,12,10),{position:[0,-0.028,0.070],scale:[1.0,0.7,0.85]});
    for(const s of [1,-1]){
      S.add('skin', sph(0.028,12,10),{position:[s*0.060,0.042,0.010],scale:[0.7,1.0,0.8]});
      S.add('skin', sph(0.014,10,8),{position:[s*0.030,0.048,0.078],scale:[1.05,0.7,0.6]});
    }
    S.flush(rig,rig.groups.head,{name:'DSHead',zone:ZONE.SKIN_SOFT,hideFP:true,rim:true,bucket:'head'});
  }
  // eyes
  {
    const E=createBatchSet({eye:M.eye});
    for(const s of [1,-1]) E.add('eye',sph(0.010,10,8),{position:[s*0.030,0.048,0.078],scale:[1,0.85,0.7]});
    E.flush(rig,rig.groups.head,{name:'DSEyes',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  }
  // hair swept back dark brown with silver temple streaks
  {
    const H=createBatchSet({hair:M.hair, silver:M.silverHair});
    H.add('hair', paramGrid(28,8,(u,v)=>{const vv=mix(0.62,0.98,v);const p=dsHeadSurface(u,vv);const cx=p[0],cz=p[2];const len=Math.hypot(cx,cz)||1;return [p[0]+(cx/len)*0.007,p[1]+0.002,p[2]+(cz/len)*0.007];},{uvScale:[1,1]}));
    // side swept locks
    for(let i=0;i<8;i++){
      const side=i%2===0?1:-1;
      H.add('hair', hairClump([side*(0.06+i*0.012),0.18-i*0.015,0.02],[side*(0.09+i*0.01),0.10-i*0.02,-0.06],0.020,[side*0.006,0.008,0.0]));
    }
    // silver temple streaks above ears
    for(const s of [1,-1]){
      H.add('silver', hairClump([s*0.095,0.16,-0.02],[s*0.115,0.09,-0.04],0.014,[s*0.004,0.004,0.0]));
      H.add('silver', hairClump([s*0.090,0.13,-0.03],[s*0.110,0.06,-0.05],0.012,[s*0.003,0.003,0.0]));
    }
    H.flush(rig,rig.groups.head,{name:'DSHair',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  }
  // goatee + mustache
  {
    const G=createBatchSet({goatee:M.goatee});
    // mustache
    G.add('goatee', sph(0.018,10,6),{position:[-0.018,0.005,0.095],scale:[1.2,0.5,0.6]});
    G.add('goatee', sph(0.018,10,6),{position:[0.018,0.005,0.095],scale:[1.2,0.5,0.6]});
    // van dyke goatee
    G.add('goatee', sph(0.016,10,8),{position:[0,-0.032,0.086],scale:[0.9,1.3,0.7]});
    G.add('goatee', spline3D([[-0.012,-0.018,0.090],[0,-0.030,0.088],[0.012,-0.018,0.090]],{radius:0.004,radial:6,segs:12})||sph(0.001,4,4));
    G.flush(rig,rig.groups.head,{name:'DSFacialHair',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  }
  // Eye of Agamotto on chest handled in torso; sling ring placeholder
  return refs;
}
void sph; void paramGrid; void spline3D; void hairClump; void mix; void sstep; void clamp01;
