import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';

export const DS_HEIGHT=1.83;
export const DS_HEAD_UNIT=DS_HEIGHT/7.8;
export const DS_HIPS_Y=0.970;

export function paramGrid(nu,nv,fn,opts={}){const cols=nu+1,rows=nv+1;const P=[],UV=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const u=i/nu,v=j/nv;const p=fn(u,v);P.push(p);UV.push([u*(opts.uvScale?.[0]??1),v*(opts.uvScale?.[1]??1)]);}const pos=[],uvs=[],idx=[];for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*cols+i,b=a+1,c=a+cols,d=c+1;idx.push(a,c,b,b,c,d);}for(let k=0;k<P.length;k++){pos.push(P[k][0],P[k][1],P[k][2]);uvs.push(UV[k][0],UV[k][1]);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uvs),2));g.setIndex(idx);g.computeVertexNormals();return g;}
export function sph(r,w,h){return new THREE.SphereGeometry(r,w,h);}
export function lathe(pts,seg=16){const prof=pts.map(([r,y])=>new THREE.Vector2(r,y));return new THREE.LatheGeometry(prof,seg);}
export function extrudePoly(pts,depth){const shape=new THREE.Shape();shape.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)shape.lineTo(pts[i][0],pts[i][1]);shape.closePath();const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:1});g.translate(0,0,-depth*0.5);return g;}
export function spline3D(ctrl,opts={}){const pts=ctrl.map(p=>p.isVector3?p.clone():new THREE.Vector3(p[0],p[1],p[2]));if(pts.length<3)return null;const curve=new THREE.CatmullRomCurve3(pts,!!opts.closed,'centripetal');const n=opts.segs??Math.max(10,pts.length*6);return new THREE.TubeGeometry(curve,n,opts.radius??0.009,opts.radial??6,!!opts.closed);}
export function hairClump(base,tip,rMax,bend=null,seg=7){const b=new THREE.Vector3(base[0],base[1],base[2]);const t=new THREE.Vector3(tip[0],tip[1],tip[2]);const mid=bend?b.clone().lerp(t,0.5).add(new THREE.Vector3(bend[0],bend[1],bend[2])):null;const n=6,cols=seg+1;const pos=[],uv=[],idx=[];const up=new THREE.Vector3(0,1,0);const spine=[];for(let i=0;i<=n;i++){const s=i/n;let p,tan;if(mid){const u=1-s;p=b.clone().multiplyScalar(u*u).addScaledVector(mid,2*u*s).addScaledVector(t,s*s);tan=mid.clone().sub(b).multiplyScalar(2*(1-s)).addScaledVector(t.clone().sub(mid),2*s).normalize();}else{tan=t.clone().sub(b).normalize();p=b.clone().lerp(t,s);}spine.push({p,tan});}for(let i=0;i<=n;i++){const s=i/n;const prof=[[0,0.25],[0.25,0.7],[0.5,1.0],[0.75,0.7],[1.0,0.15]];let rad=0.02;for(let k=0;k<prof.length-1;k++){if(s<=prof[k+1][0]||k===prof.length-2){const tt=clamp01((s-prof[k][0])/(prof[k+1][0]-prof[k][0]));rad=mix(prof[k][1],prof[k+1][1],tt*tt*(3-2*tt));break;}}rad*=rMax;const q=new THREE.Quaternion().setFromUnitVectors(up,spine[i].tan);const right=new THREE.Vector3(1,0,0).applyQuaternion(q);const fwd=new THREE.Vector3(0,0,1).applyQuaternion(q);for(let j=0;j<cols;j++){const a=(j/seg)*Math.PI*2;const p=spine[i].p.clone().addScaledVector(right,Math.cos(a)*rad).addScaledVector(fwd,Math.sin(a)*rad*0.5);pos.push(p.x,p.y,p.z);uv.push(j/seg,s);}}for(let i=0;i<n;i++)for(let j=0;j<seg;j++){const a=i*cols+j,bk=a+1,c=a+cols,d=c+1;idx.push(a,c,bk,bk,c,d);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uv),2));g.setIndex(idx);g.computeVertexNormals();return g;}

export const DS_MATERIALS = {
  skin: { bucket:'character', surface:'skinOrganic', tint:[0.82,0.60,0.50], metallicScale:0.0, roughnessScale:0.95, normalScale:0.5, specMul:0.55, skinMode:true, waxGain:0.8, uvScale:[2.0,2.0] },
  tunicOuter: { bucket:'character', surface:'matteCloth', tint:[0.11,0.20,0.35], metallicScale:0.05, roughnessScale:0.95, normalScale:0.9, specMul:0.28, uvScale:[2.4,2.4] },
  tunicInner: { bucket:'character', surface:'matteCloth', tint:[0.06,0.12,0.23], metallicScale:0.05, roughnessScale:0.95, normalScale:0.8, specMul:0.22, uvScale:[2.0,2.0] },
  sash: { bucket:'character', surface:'matteCloth', tint:[0.13,0.21,0.37], metallicScale:0.05, roughnessScale:0.9, normalScale:0.85, specMul:0.24, uvScale:[2.0,2.0] },
  leather: { bucket:'character', surface:'leatherGrain', tint:[0.23,0.15,0.11], metallicScale:0.2, roughnessScale:0.85, normalScale:0.9, specMul:0.35, uvScale:[2.2,2.2] },
  trousers: { bucket:'character', surface:'matteCloth', tint:[0.09,0.11,0.17], metallicScale:0.05, roughnessScale:0.92, normalScale:0.8, specMul:0.22, uvScale:[2.0,2.0] },
  boot: { bucket:'character', surface:'leatherGrain', tint:[0.17,0.11,0.07], metallicScale:0.18, roughnessScale:0.82, normalScale:0.85, specMul:0.32, uvScale:[2.0,2.0] },
  cloak: { bucket:'character', surface:'matteCloth', tint:[0.55,0.08,0.11], metallicScale:0.05, roughnessScale:0.95, normalScale:0.95, specMul:0.26, uvScale:[2.6,2.6] },
  cloakTrim: { bucket:'character', surface:'brushedSteel', tint:[0.81,0.65,0.22], metallicScale:0.75, roughnessScale:0.6, normalScale:0.6, specMul:0.7, uvScale:[2.0,2.0] },
  hair: { bucket:'character', surface:'matteCloth', tint:[0.15,0.12,0.10], metallicScale:0.05, roughnessScale:0.82, normalScale:0.6, specMul:0.28, uvScale:[2.0,2.0] },
  silverHair: { bucket:'character', surface:'matteCloth', tint:[0.80,0.83,0.86], metallicScale:0.05, roughnessScale:0.7, normalScale:0.5, specMul:0.35, uvScale:[2.0,2.0] },
  goatee: { bucket:'character', surface:'matteCloth', tint:[0.14,0.11,0.09], metallicScale:0.05, roughnessScale:0.85, normalScale:0.5, specMul:0.2, uvScale:[2.0,2.0] },
  agamotto: { bucket:'character', surface:'brushedSteel', tint:[0.79,0.63,0.20], metallicScale:0.9, roughnessScale:0.5, normalScale:0.6, specMul:0.75, uvScale:[2.0,2.0] },
  timeStone: { bucket:'character', surface:'panelSuit', tint:[0.10,1.0,0.43], metallicScale:0.0, roughnessScale:0.3, normalScale:0.2, specMul:0.4, emissiveColor:[0.10,1.0,0.43], emissiveGain:4.5, uvScale:[1,1] },
  slingRing: { bucket:'character', surface:'brushedSteel', tint:[0.78,0.63,0.24], metallicScale:0.92, roughnessScale:0.45, normalScale:0.5, specMul:0.8, uvScale:[2.0,2.0] },
  mandala: { bucket:'character', surface:'panelSuit', tint:[1.0,0.55,0.10], metallicScale:0.0, roughnessScale:0.3, normalScale:0.2, specMul:0.3, emissiveColor:[1.0,0.55,0.10], emissiveGain:4.0, uvScale:[1,1] },
  eye: { bucket:'character', surface:'eyeOrganic', tint:[0.85,0.8,0.75], metallicScale:0.05, roughnessScale:0.7, normalScale:0.3, specMul:0.7, emissiveColor:[0.15,0.1,0.05], emissiveGain:0.1, uvScale:[1,1] },
};

export function dsHitgroups(rig,out=[]){
  const h=rig.height;
  out.push({group:'HEAD',r:0.11,ay:h*0.88,by:h*1.0});
  out.push({group:'CHEST_ARMS',r:0.24,ay:h*0.60,by:h*0.86});
  out.push({group:'STOMACH_PELVIS',r:0.20,ay:h*0.40,by:h*0.60});
  out.push({group:'LEGS',r:0.14,ay:0.0,by:h*0.40});
  return out;
}
export { clamp01, ZONE };
void sstep; void mix;
