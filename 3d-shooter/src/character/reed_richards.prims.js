import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';

export const RR_HEIGHT=1.85;
export const RR_HEAD_UNIT=RR_HEIGHT/7.9;
export const RR_HIPS_Y=0.981;

export function paramGrid(nu,nv,fn,opts={}){const cols=nu+1;const P=[],UV=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const u=i/nu,v=j/nv;const p=fn(u,v);P.push(p);UV.push([u*(opts.uvScale?.[0]??1),v*(opts.uvScale?.[1]??1)]);}const pos=[],uvs=[],idx=[];for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*cols+i,b=a+1,c=a+cols,d=c+1;idx.push(a,c,b,b,c,d);}for(let k=0;k<P.length;k++){pos.push(P[k][0],P[k][1],P[k][2]);uvs.push(UV[k][0],UV[k][1]);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uvs),2));g.setIndex(idx);g.computeVertexNormals();return g;}
export function sph(r,w,h){return new THREE.SphereGeometry(r,w,h);}
export function lathe(pts,seg=16){const prof=pts.map(([r,y])=>new THREE.Vector2(r,y));return new THREE.LatheGeometry(prof,seg);}
export function extrudePoly(pts,depth){const shape=new THREE.Shape();shape.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)shape.lineTo(pts[i][0],pts[i][1]);shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:1});g.translate(0,0,-depth*0.5);return g;}
export function spline3D(ctrl,opts={}){const pts=ctrl.map(p=>p.isVector3?p.clone():new THREE.Vector3(p[0],p[1],p[2]));if(pts.length<3)return null;const curve=new THREE.CatmullRomCurve3(pts,!!opts.closed,'centripetal');const n=opts.segs??Math.max(10,pts.length*6);return new THREE.TubeGeometry(curve,n,opts.radius??0.009,opts.radial??6,!!opts.closed);}
export function hairClump(base,tip,rMax,bend=null,seg=7){const b=new THREE.Vector3(base[0],base[1],base[2]);const t=new THREE.Vector3(tip[0],tip[1],tip[2]);const mid=bend?b.clone().lerp(t,0.5).add(new THREE.Vector3(bend[0],bend[1],bend[2])):null;const n=6,cols=seg+1;const pos=[],uv=[],idx=[];const up=new THREE.Vector3(0,1,0);const spine=[];for(let i=0;i<=n;i++){const s=i/n;let p,tan;if(mid){const u=1-s;p=b.clone().multiplyScalar(u*u).addScaledVector(mid,2*u*s).addScaledVector(t,s*s);tan=mid.clone().sub(b).multiplyScalar(2*(1-s)).addScaledVector(t.clone().sub(mid),2*s).normalize();}else{tan=t.clone().sub(b).normalize();p=b.clone().lerp(t,s);}spine.push({p,tan});}for(let i=0;i<=n;i++){const s=i/n;const prof=[[0,0.25],[0.25,0.7],[0.5,1.0],[0.75,0.7],[1.0,0.15]];let rad=0.02;for(let k=0;k<prof.length-1;k++){if(s<=prof[k+1][0]||k===prof.length-2){const tt=clamp01((s-prof[k][0])/(prof[k+1][0]-prof[k][0]));rad=mix(prof[k][1],prof[k+1][1],tt*tt*(3-2*tt));break;}}rad*=rMax;const q=new THREE.Quaternion().setFromUnitVectors(up,spine[i].tan);const right=new THREE.Vector3(1,0,0).applyQuaternion(q);const fwd=new THREE.Vector3(0,0,1).applyQuaternion(q);for(let j=0;j<cols;j++){const a=(j/seg)*Math.PI*2;const p=spine[i].p.clone().addScaledVector(right,Math.cos(a)*rad).addScaledVector(fwd,Math.sin(a)*rad*0.5);pos.push(p.x,p.y,p.z);uv.push(j/seg,s);}}for(let i=0;i<n;i++)for(let j=0;j<seg;j++){const a=i*cols+j,bk=a+1,c=a+cols,d=c+1;idx.push(a,c,bk,bk,c,d);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uv),2));g.setIndex(idx);g.computeVertexNormals();return g;}

export const RR_MATERIALS = {
  skin: { bucket:'character', surface:'skinOrganic', tint:[0.82,0.60,0.50], metallicScale:0.0, roughnessScale:0.95, normalScale:0.5, specMul:0.55, skinMode:true, waxGain:0.8, uvScale:[2.0,2.0] },
  suit: { bucket:'character', surface:'matteCloth', tint:[0.11,0.34,0.66], metallicScale:0.05, roughnessScale:0.9, normalScale:0.8, specMul:0.30, uvScale:[3.0,3.0] },
  suitRib: { bucket:'character', surface:'matteCloth', tint:[0.11,0.34,0.66], metallicScale:0.05, roughnessScale:0.9, normalScale:1.4, specMul:0.30, uvScale:[6.0,6.0] },
  white: { bucket:'character', surface:'matteCloth', tint:[0.95,0.96,0.98], metallicScale:0.05, roughnessScale:0.78, normalScale:0.7, specMul:0.32, uvScale:[2.4,2.4] },
  buckle: { bucket:'character', surface:'brushedSteel', tint:[0.70,0.75,0.80], metallicScale:0.88, roughnessScale:0.5, normalScale:0.5, specMul:0.75, uvScale:[2.0,2.0] },
  hair: { bucket:'character', surface:'matteCloth', tint:[0.15,0.12,0.10], metallicScale:0.05, roughnessScale:0.82, normalScale:0.6, specMul:0.28, uvScale:[2.0,2.0] },
  silverHair: { bucket:'character', surface:'matteCloth', tint:[0.84,0.87,0.90], metallicScale:0.05, roughnessScale:0.7, normalScale:0.5, specMul:0.35, uvScale:[2.0,2.0] },
  emblem: { bucket:'character', surface:'matteCloth', tint:[0.11,0.34,0.66], metallicScale:0.05, roughnessScale:0.7, normalScale:0.6, specMul:0.25, uvScale:[2.0,2.0] },
  eye: { bucket:'character', surface:'eyeOrganic', tint:[0.85,0.8,0.75], metallicScale:0.05, roughnessScale:0.7, normalScale:0.3, specMul:0.7, emissiveColor:[0.15,0.1,0.05], emissiveGain:0.1, uvScale:[1,1] },
};

export function rrHitgroups(rig,out=[]){
  const h=rig.height;
  out.push({group:'HEAD',r:0.11,ay:h*0.88,by:h*1.0});
  out.push({group:'CHEST_ARMS',r:0.22,ay:h*0.60,by:h*0.86});
  out.push({group:'STOMACH_PELVIS',r:0.18,ay:h*0.40,by:h*0.60});
  out.push({group:'LEGS',r:0.13,ay:0.0,by:h*0.40});
  return out;
}
export { clamp01, ZONE };
void sstep; void mix;
