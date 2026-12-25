import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { buildDynamicCloth as buildChains, attachVFXSockets as attachSockets } from './characterBase.js';
import { sph, spline3D } from './scarlet_witch.prims.js';

export function buildRigidCoat(rig){
  const M=rig.materials;
  const C=createBatchSet({coatTail:M.coatTail, coatLining:M.coatLining});
  for(const side of [1,-1,0]){
    const x = side*0.12;
    C.add('coatTail', sph(0.16,14,10),{position:[x,0.12,-0.08],scale:[0.9,0.4,0.6]});
  }
  C.flush(rig,rig.groups.garment,{name:'SWCoatAnchor',zone:ZONE.CLOTH,hideFP:false,rim:true,bucket:'cloth'});
}

export function buildDynamicCloth(rig){
  buildRigidCoat(rig);
  const M=rig.materials;
  buildChains(rig, {
    chains: [
      {name:'CoatTail_L', parentGroup:'Hips', anchorPos:[-0.18,0.12,0.02], material:M.coatTail, zone:ZONE.CLOTH, rim:true, boneCount:6, segmentLength:0.16, stiffness:0.55, damping:0.85, drag:0.25, windScale:1.1, flutter:0.4, ribbon:{wTop:0.16,wBottom:0.22,pleats:3,pleatDepth:0.012,nu:8,nv:10,phase:0.2}},
      {name:'CoatTail_R', parentGroup:'Hips', anchorPos:[0.18,0.12,0.02], material:M.coatTail, zone:ZONE.CLOTH, rim:true, boneCount:6, segmentLength:0.16, stiffness:0.55, damping:0.85, drag:0.25, windScale:1.1, flutter:0.4, ribbon:{wTop:0.16,wBottom:0.22,pleats:3,pleatDepth:0.012,nu:8,nv:10,phase:0.7}},
      {name:'CoatTail_BackL', parentGroup:'Hips', anchorPos:[-0.08,0.12,-0.12], material:M.coatLining, zone:ZONE.CLOTH, rim:true, boneCount:6, segmentLength:0.16, stiffness:0.5, damping:0.85, drag:0.22, windScale:1.0, flutter:0.35, ribbon:{wTop:0.14,wBottom:0.20,pleats:2,pleatDepth:0.010,nu:8,nv:10,phase:0.4}},
      {name:'CoatTail_BackR', parentGroup:'Hips', anchorPos:[0.08,0.12,-0.12], material:M.coatLining, zone:ZONE.CLOTH, rim:true, boneCount:6, segmentLength:0.16, stiffness:0.5, damping:0.85, drag:0.22, windScale:1.0, flutter:0.35, ribbon:{wTop:0.14,wBottom:0.20,pleats:2,pleatDepth:0.010,nu:8,nv:10,phase:0.9}},
    ],
    solver: { seed: 5005, wind: [0.6,0.1,-0.4], windStrength: 0.7, turbulence: 0.3 },
  });
}

export function attachVFXSockets(rig){
  const sockets = rig.groups.vfx;
  const S=rig.sockets||(rig.sockets={});
  const add=(name,pos)=>{const o=new THREE.Object3D();o.name=name;o.position.set(...pos);sockets.add(o);S[name]=o;};
  add('Socket_FingerTips_L',[-0.30,-0.24,0.02]);
  add('Socket_FingerTips_R',[0.30,-0.24,0.02]);
  add('Socket_Palm_L',[-0.29,-0.20,0.05]);
  add('Socket_Palm_R',[0.29,-0.20,0.05]);
  const V=createBatchSet({chaos:rig.materials.chaos});
  for(const n of ['Socket_FingerTips_L','Socket_FingerTips_R','Socket_Palm_L','Socket_Palm_R']){
    V.add('chaos', sph(0.022,10,8),{position:S[n].position.toArray()});
  }
  V.flush(rig,sockets,{name:'SWChaosMarkers',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'vfx'});
}
void attachSockets; void spline3D;
