import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { buildDynamicCloth as buildChains, attachVFXSockets as attachSockets } from './characterBase.js';
import { sph, spline3D, extrudePoly } from './doctor_strange.prims.js';

export function buildRigidCloak(rig){
  const M=rig.materials;
  const C=createBatchSet({cloak:M.cloak, cloakTrim:M.cloakTrim, agamotto:M.agamotto});
  // high collar crescent rising 0.14 behind neck
  for(let i=0;i<7;i++){
    const a=-0.6+i*0.2;
    C.add('cloak', sph(0.06,10,8),{position:[Math.sin(a)*0.10,0.20+i*0.012,-0.08-Math.cos(a)*0.02],scale:[0.7,1.4,0.6]});
  }
  C.add('cloakTrim', spline3D([[-0.12,0.32,-0.09],[0,0.34,-0.10],[0.12,0.32,-0.09]],{radius:0.010,radial:6,segs:16})||sph(0.001,4,4));
  // clasp at left collarbone
  C.add('cloakTrim', sph(0.018,12,8),{position:[-0.09,0.22,0.10],scale:[1.0,1.0,0.6]});
  C.flush(rig,rig.groups.garment,{name:'DSCloakRigid',zone:ZONE.CLOTH,hideFP:false,rim:true,bucket:'cloth'});
  // apron panels
  const A=createBatchSet({tunicOuter:M.tunicOuter});
  for(let i=0;i<3;i++){
    A.add('tunicOuter', sph(0.12,12,8),{position:[0,-0.05-i*0.12,0.10],scale:[1.4,0.5,0.4]});
  }
  A.flush(rig,rig.groups.garment,{name:'DSAprons',zone:ZONE.CLOTH,hideFP:false,rim:true,bucket:'cloth'});
}

export function buildDynamicCloth(rig){
  buildRigidCloak(rig);
  const M=rig.materials;
  buildChains(rig, {
    chains: [
      {name:'Cloak_L', parentGroup:'Spine', anchorPos:[-0.12,0.26,-0.06], material:M.cloak, zone:ZONE.CLOTH, rim:true, boneCount:8, segmentLength:0.18, stiffness:0.45, damping:0.9, drag:0.3, windScale:1.2, flutter:0.5, ribbon:{wTop:0.28,wBottom:0.46,pleats:2,pleatDepth:0.014,nu:10,nv:12,phase:0.1}},
      {name:'Cloak_R', parentGroup:'Spine', anchorPos:[0.12,0.26,-0.06], material:M.cloak, zone:ZONE.CLOTH, rim:true, boneCount:8, segmentLength:0.18, stiffness:0.45, damping:0.9, drag:0.3, windScale:1.2, flutter:0.5, ribbon:{wTop:0.28,wBottom:0.46,pleats:2,pleatDepth:0.014,nu:10,nv:12,phase:0.6}},
      {name:'Cloak_Back', parentGroup:'Spine', anchorPos:[0,0.26,-0.12], material:M.cloak, zone:ZONE.CLOTH, rim:true, boneCount:9, segmentLength:0.18, stiffness:0.4, damping:0.9, drag:0.32, windScale:1.3, flutter:0.55, ribbon:{wTop:0.34,wBottom:0.52,pleats:3,pleatDepth:0.016,nu:12,nv:14,phase:0.3}},
      {name:'Apron_L', parentGroup:'Hips', anchorPos:[-0.10,0.05,0.10], material:M.tunicOuter, zone:ZONE.CLOTH, rim:true, boneCount:5, segmentLength:0.12, stiffness:0.6, damping:0.85, drag:0.2, windScale:0.8, flutter:0.3, ribbon:{wTop:0.14,wBottom:0.18,pleats:1,pleatDepth:0.008,nu:6,nv:8,phase:0.2}},
      {name:'Apron_R', parentGroup:'Hips', anchorPos:[0.10,0.05,0.10], material:M.tunicOuter, zone:ZONE.CLOTH, rim:true, boneCount:5, segmentLength:0.12, stiffness:0.6, damping:0.85, drag:0.2, windScale:0.8, flutter:0.3, ribbon:{wTop:0.14,wBottom:0.18,pleats:1,pleatDepth:0.008,nu:6,nv:8,phase:0.7}},
    ],
    solver: { seed: 6006, wind:[0.5,0.15,-0.3], windStrength:0.6, turbulence:0.35 },
  });
}

export function attachVFXSockets(rig){
  const sockets=rig.groups.vfx;
  const S=rig.sockets||(rig.sockets={});
  const add=(name,pos)=>{const o=new THREE.Object3D();o.name=name;o.position.set(...pos);sockets.add(o);S[name]=o;};
  // mandala sockets 0.08 off palms, perpendicular to forearms
  add('Socket_Mandala_L',[-0.30,-0.20,0.06]);
  add('Socket_Mandala_R',[0.30,-0.20,0.06]);
  const V=createBatchSet({mandala:rig.materials.mandala});
  for(const n of ['Socket_Mandala_L','Socket_Mandala_R']){
    V.add('mandala', sph(0.04,12,8),{position:S[n].position.toArray()});
  }
  V.flush(rig,sockets,{name:'DSMandalaMarkers',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'vfx'});
}
void attachSockets; void extrudePoly; void spline3D;
