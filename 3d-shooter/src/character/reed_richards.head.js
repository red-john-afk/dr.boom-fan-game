import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { paramGrid, sph, spline3D, hairClump } from './reed_richards.prims.js';

const HEAD_Y0=-0.03, HEAD_H=0.225;
const RX=[[0,0.062],[0.2,0.078],[0.4,0.082],[0.6,0.078],[0.8,0.068],[1,0.038]];
const RZ=[[0,0.070],[0.25,0.084],[0.5,0.088],[0.75,0.080],[1,0.042]];
function t(arr,x){const i=Math.min(arr.length-2,Math.floor(x*(arr.length-1)));const tt=x*(arr.length-1)-i;return arr[i]*(1-tt)+arr[i+1]*tt;}
export function rrHeadSurface(u,v){
  const vv=Math.min(0.999,Math.max(0.001,v));
  const psi=-Math.PI+u*Math.PI*2; const cp=Math.cos(psi),sp=Math.sin(psi);
  const rx=t(RX.map(r=>r[1]),vv); const rz=t(RZ.map(r=>r[1]),vv);
  const sx=Math.sign(sp)*Math.pow(Math.abs(sp),0.85);
  const sc=Math.sign(cp)*Math.pow(Math.abs(cp),0.85);
  const y=mix(HEAD_Y0,HEAD_Y0+HEAD_H,vv);
  let x=rx*sx, z=rz*sc;
  z+=0.014*Math.exp(-(psi*psi)/0.10)*gauss1(vv,0.48,0.06);
  z+=0.008*Math.exp(-(psi*psi)/0.32)*gauss1(vv,0.12,0.05);
  return [x,y,z];
}
function gauss1(x,c,w){const d=(x-c)/w;return Math.exp(-0.5*d*d);}

export function buildHead(rig){
  const M=rig.materials; const refs={beard:rig.beard?null:null};
  rig._rr=refs;
  {
    const S=createBatchSet({skin:M.skin});
    S.add('skin', paramGrid(40,28, rrHeadSurface,{uvScale:[1,1]}));
    S.add('skin', sph(0.013,12,10),{position:[0,0.010,0.090],scale:[0.9,1.0,0.75]});
    S.add('skin', sph(0.018,12,10),{position:[0,-0.026,0.068],scale:[1.0,0.7,0.85]});
    for(const s of [1,-1]){
      S.add('skin', sph(0.026,12,10),{position:[s*0.058,0.040,0.010],scale:[0.7,1.0,0.8]});
      S.add('skin', sph(0.013,10,8),{position:[s*0.028,0.046,0.076],scale:[1.05,0.7,0.6]});
    }
    S.flush(rig,rig.groups.head,{name:'RRHead',zone:ZONE.SKIN_SOFT,hideFP:true,rim:true,bucket:'head'});
  }
  {
    const E=createBatchSet({eye:M.eye});
    for(const s of [1,-1]) E.add('eye',sph(0.010,10,8),{position:[s*0.028,0.046,0.076],scale:[1,0.85,0.7]});
    E.flush(rig,rig.groups.head,{name:'RREyes',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  }
  // hair side-parted dark brown with silver temple wings
  {
    const H=createBatchSet({hair:M.hair, silver:M.silverHair});
    H.add('hair', paramGrid(28,8,(u,v)=>{const vv=mix(0.62,0.98,v);const p=rrHeadSurface(u,vv);const cx=p[0],cz=p[2];const len=Math.hypot(cx,cz)||1;return [p[0]+(cx/len)*0.006,p[1]+0.002,p[2]+(cz/len)*0.006];},{uvScale:[1,1]}));
    // side part locks
    for(let i=0;i<8;i++){const side=i%2===0?1:-1;
      H.add('hair', hairClump([side*(0.04+i*0.012),0.18-i*0.012,0.04],[side*(0.07+i*0.01),0.10-i*0.018,-0.02],0.018,[side*0.005,0.006,0.0]));
    }
    for(const s of [1,-1]){
      H.add('silver', hairClump([s*0.092,0.16,-0.02],[s*0.112,0.09,-0.04],0.013,[s*0.004,0.004,0.0]));
      H.add('silver', hairClump([s*0.088,0.13,-0.03],[s*0.108,0.06,-0.05],0.011,[s*0.003,0.003,0.0]));
    }
    H.flush(rig,rig.groups.head,{name:'RRHair',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  }
  // optional beard mesh (toggle)
  const beardGroup=new THREE.Group(); beardGroup.name='RRBeard'; beardGroup.visible=!!rig.beard;
  rig.groups.head.add(beardGroup);
  const B=createBatchSet({hair:M.hair});
  B.add('hair', sph(0.028,12,8),{position:[0,-0.018,0.088],scale:[1.3,0.7,0.8]});
  for(const s of [1,-1]) B.add('hair', sph(0.016,10,6),{position:[s*0.032,-0.012,0.086],scale:[1.0,0.8,0.7]});
  const bm=B.flush(rig,beardGroup,{name:'RRBeardMesh',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  refs.beardMeshes=bm;
  rig._rr.beardGroup=beardGroup;
  return refs;
}
void sph; void paramGrid; void spline3D; void hairClump; void mix; void sstep; void clamp01;
