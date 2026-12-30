// Scarlet Witch head: face, voluminous auburn hair, M-shaped tiara.
import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { paramGrid, sph, lathe, extrudePoly, spline3D, hairClump, SW_HEIGHT } from './scarlet_witch.prims.js';

function gauss1(x, c, w) { const d = (x - c) / w; return Math.exp(-0.5 * d * d); }

const HEAD_Y0 = -0.035, HEAD_H = 0.215;
const RX = [[0,0.062],[0.15,0.078],[0.35,0.082],[0.55,0.078],[0.75,0.072],[0.9,0.058],[1,0.030]];
const RZ = [[0,0.070],[0.2,0.082],[0.45,0.086],[0.7,0.080],[0.9,0.062],[1,0.030]];

export function swHeadSurface(u,v){
  const vv=Math.min(0.999,Math.max(0.001,v));
  const psi=-Math.PI+u*Math.PI*2; const cp=Math.cos(psi), sp=Math.sin(psi);
  const [rx]= (function(){const i=Math.min(RX.length-2,Math.floor(vv*(RX.length-1)));const t=vv*(RX.length-1)-i;return [RX[i][1]*(1-t)+RX[i+1][1]*t];})();
  const [rz]= (function(){const i=Math.min(RZ.length-2,Math.floor(vv*(RZ.length-1)));const t=vv*(RZ.length-1)-i;return [RZ[i][1]*(1-t)+RZ[i+1][1]*t];})();
  const sx=Math.sign(sp)*Math.pow(Math.abs(sp),0.85);
  const sc=Math.sign(cp)*Math.pow(Math.abs(cp),0.85);
  const y=mix(HEAD_Y0,HEAD_Y0+HEAD_H,vv);
  let x=rx*sx, z=HEAD_CZ?0:0 + rz*sc;
  // cheekbone
  z+=0.008*(Math.exp(-((psi-0.7)^2)/0.18)+Math.exp(-((psi+0.7)^2)/0.18))*gauss1(vv,0.42,0.07);
  // nose
  z+=0.018*Math.exp(-(psi*psi)/0.12)*gauss1(vv,0.48,0.06);
  // chin
  z+=0.012*Math.exp(-(psi*psi)/0.30)*gauss1(vv,0.12,0.05);
  return [x,y,z];
}
const HEAD_CZ=0;
export const headSurface = swHeadSurface;

export function buildHead(rig){
  const M=rig.materials; const refs={};
  rig._sw=refs;
  // skin shell
  {
    const S=createBatchSet({skin:M.skin});
    S.add('skin', paramGrid(40,28, swHeadSurface,{uvScale:[1,1]}));
    // nose
    S.add('skin', sph(0.016,12,10),{position:[0,0.010,0.086],scale:[0.9,1.1,0.8]});
    // lips
    S.add('skin', sph(0.022,12,8),{position:[0,-0.022,0.078],scale:[1.3,0.5,0.7]});
    // chin
    S.add('skin', sph(0.024,12,10),{position:[0,-0.030,0.062],scale:[1.1,0.8,0.9]});
    for(const s of [1,-1]){
      S.add('skin', sph(0.030,12,10),{position:[s*0.062,0.040,0.010],scale:[0.7,1.0,0.8]});
      // eye socket
      S.add('skin', sph(0.016,10,8),{position:[s*0.032,0.045,0.070],scale:[1.1,0.7,0.6]});
    }
    S.flush(rig,rig.groups.head,{name:'SWHead',zone:ZONE.SKIN_SOFT,hideFP:true,rim:true,bucket:'head'});
  }
  // eyes
  {
    const E=createBatchSet({eye:M.eye});
    for(const s of [1,-1]) E.add('eye',sph(0.011,10,8),{position:[s*0.032,0.045,0.072],scale:[1,0.85,0.7]});
    E.flush(rig,rig.groups.head,{name:'SWEyes',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  }
  // hair: voluminous wavy auburn locks falling past shoulders
  {
    const H=createBatchSet({hair:M.hair});
    // crown cap
    H.add('hair', paramGrid(30,8,(u,v)=>{
      const vv=mix(0.62,0.98,v); const p=swHeadSurface(u,vv);
      const cx=p[0], cz=p[2]; const len=Math.hypot(cx,cz)||1;
      return [p[0]+(cx/len)*0.008, p[1]+0.003, p[2]+(cz/len)*0.008];
    },{uvScale:[1,1]}));
    // side locks
    for(let i=0;i<14;i++){
      const side = i%2===0?1:-1;
      const x0 = side*(0.05+ (i%4)*0.018);
      const y0 = 0.18 - (i%5)*0.025;
      const z0 = 0.02 + (i%3)*0.01;
      const y1 = y0 - 0.28 - (i%4)*0.03;
      const z1 = z0 - 0.04;
      H.add('hair', hairClump([x0,y0,z0],[x0*1.05,y1,z1],0.026+ (i%3)*0.004,[side*0.006,0.01,0.0]));
    }
    // back locks falling to Y=1.18 (local -0.52 from head)
    for(let i=0;i<10;i++){
      const x0 = -0.09 + i*0.02;
      H.add('hair', hairClump([x0,0.16,-0.06],[x0-0.01,-0.52,-0.04],0.028+ (i%3)*0.003,[0.0,-0.02,0.0]));
    }
    H.flush(rig,rig.groups.head,{name:'SWHair',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  }
  // tiara: M-shaped crimson circlet
  {
    const T=createBatchSet({tiara:M.tiara});
    const pts=[];
    for(let i=0;i<=24;i++){
      const a=(i/24)*Math.PI*2;
      const r=0.102;
      pts.push([Math.cos(a)*r, 0.175 + 0.018*Math.sin(a*2), Math.sin(a)*r]);
    }
    // peaks
    const peaks=[[-0.045,0.24,0.095],[0,0.215,0.105],[0.045,0.24,0.095]];
    for(const p of peaks) T.add('tiara', sph(0.018,10,8),{position:p,scale:[0.6,1.2,0.6]});
    T.add('tiara', spline3D(pts,{radius:0.012,radial:8,segs:48}));
    T.flush(rig,rig.groups.head,{name:'SWTiara',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  }
  return refs;
}
void sph; void lathe; void extrudePoly; void spline3D; void hairClump; void paramGrid; void SW_HEIGHT;
