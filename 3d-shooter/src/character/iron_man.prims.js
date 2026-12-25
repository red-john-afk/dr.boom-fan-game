import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';

export const IM_HEIGHT=1.85;
export const IM_HEAD_UNIT=IM_HEIGHT/7.9;
export const IM_HIPS_Y=0.981;

export function paramGrid(nu,nv,fn,opts={}){const cols=nu+1;const P=[],UV=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const u=i/nu,v=j/nv;const p=fn(u,v);P.push(p);UV.push([u*(opts.uvScale?.[0]??1),v*(opts.uvScale?.[1]??1)]);}const pos=[],uvs=[],idx=[];for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*cols+i,b=a+1,c=a+cols,d=c+1;idx.push(a,c,b,b,c,d);}for(let k=0;k<P.length;k++){pos.push(P[k][0],P[k][1],P[k][2]);uvs.push(UV[k][0],UV[k][1]);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uvs),2));g.setIndex(idx);g.computeVertexNormals();return g;}
export function sph(r,w,h){return new THREE.SphereGeometry(r,w,h);}
export function lathe(pts,seg=16){const prof=pts.map(([r,y])=>new THREE.Vector2(r,y));return new THREE.LatheGeometry(prof,seg);}
export function extrudePoly(pts,depth){const shape=new THREE.Shape();shape.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)shape.lineTo(pts[i][0],pts[i][1]);shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:1});g.translate(0,0,-depth*0.5);return g;}
export function spline3D(ctrl,opts={}){const pts=ctrl.map(p=>p.isVector3?p.clone():new THREE.Vector3(p[0],p[1],p[2]));if(pts.length<3)return null;const curve=new THREE.CatmullRomCurve3(pts,!!opts.closed,'centripetal');const n=opts.segs??Math.max(10,pts.length*6);return new THREE.TubeGeometry(curve,n,opts.radius??0.009,opts.radial??6,!!opts.closed);}

export const IM_MATERIALS = {
  crimson: { bucket:'character', surface:'brushedSteel', tint:[0.62,0.08,0.09], metallicScale:0.94, roughnessScale:0.4, normalScale:0.6, specMul:0.85, uvScale:[2.0,2.0] },
  gold: { bucket:'character', surface:'brushedSteel', tint:[0.85,0.66,0.23], metallicScale:0.95, roughnessScale:0.44, normalScale:0.6, specMul:0.88, uvScale:[2.0,2.0] },
  gunmetal: { bucket:'character', surface:'darkSteel', tint:[0.13,0.14,0.16], metallicScale:0.85, roughnessScale:0.8, normalScale:0.7, specMul:0.5, uvScale:[2.0,2.0] },
  silver: { bucket:'character', surface:'brushedSteel', tint:[0.76,0.79,0.83], metallicScale:0.92, roughnessScale:0.5, normalScale:0.5, specMul:0.75, uvScale:[2.0,2.0] },
  under: { bucket:'character', surface:'matteCloth', tint:[0.08,0.09,0.11], metallicScale:0.3, roughnessScale:0.9, normalScale:0.6, specMul:0.2, uvScale:[2.0,2.0] },
  eyeSlit: { bucket:'character', surface:'panelSuit', tint:[0.66,0.96,1.0], metallicScale:0.0, roughnessScale:0.2, normalScale:0.2, specMul:0.3, emissiveColor:[0.66,0.96,1.0], emissiveGain:3.8, uvScale:[1,1] },
  arc: { bucket:'character', surface:'panelSuit', tint:[0.49,0.93,1.0], metallicScale:0.0, roughnessScale:0.2, normalScale:0.2, specMul:0.3, emissiveColor:[0.49,0.93,1.0], emissiveGain:5.0, uvScale:[1,1] },
  repulsor: { bucket:'character', surface:'panelSuit', tint:[0.56,0.95,1.0], metallicScale:0.0, roughnessScale:0.2, normalScale:0.2, specMul:0.3, emissiveColor:[0.56,0.95,1.0], emissiveGain:4.5, uvScale:[1,1] },
  jet: { bucket:'character', surface:'panelSuit', tint:[0.56,0.95,1.0], metallicScale:0.0, roughnessScale:0.2, normalScale:0.2, specMul:0.3, emissiveColor:[0.56,0.95,1.0], emissiveGain:4.5, uvScale:[1,1] },
  skin: { bucket:'character', surface:'skinOrganic', tint:[0.82,0.60,0.50], metallicScale:0.0, roughnessScale:0.95, normalScale:0.5, specMul:0.55, skinMode:true, waxGain:0.8, uvScale:[2.0,2.0] },
};

export function imHitgroups(rig,out=[]){
  const h=rig.height;
  out.push({group:'HEAD',r:0.12,ay:h*0.88,by:h*1.0});
  out.push({group:'CHEST_ARMS',r:0.26,ay:h*0.60,by:h*0.86});
  out.push({group:'STOMACH_PELVIS',r:0.20,ay:h*0.40,by:h*0.60});
  out.push({group:'LEGS',r:0.15,ay:0.0,by:h*0.40});
  return out;
}
export { clamp01, ZONE };
void sstep; void mix;
