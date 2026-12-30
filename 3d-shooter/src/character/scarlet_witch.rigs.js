import * as THREE from 'three';
import { ZONE, mix, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { getViewmodelRig } from './characterBase.js';

export function buildSWViewmodel(rig){
  const M=rig.materials;
  const root=new THREE.Group(); root.name='SWViewmodel';
  const bs=createBatchSet({skin:M.skin, bracer:M.bracer});
  const addArm=(side)=>{
    const sx=side;
    // forearm
    bs.add('bracer', new THREE.CapsuleGeometry(0.042,0.18,4,10), new THREE.Matrix4().makeTranslation(sx*0.06,-0.05,-0.55));
    // hand
    bs.add('skin', new THREE.SphereGeometry(0.032,12,8), new THREE.Matrix4().makeTranslation(sx*0.06,-0.22,-0.46));
    // middle finger strap
    bs.add('bracer', new THREE.CylinderGeometry(0.006,0.006,0.06,6), new THREE.Matrix4().makeTranslation(sx*0.06,-0.26,-0.42));
  };
  addArm(-1); addArm(1);
  const meshes=bs.flush(rig,root,{name:'SWVM',zone:ZONE.SKIN_SOFT,hideFP:false,rim:true,bucket:'viewmodel'});
  root.userData.meshes=meshes;
  return { root, placement:{baseX:0,baseY:-0.05,baseZ:-0.52}, scale:0.9 };
}
export { getViewmodelRig };
void clamp01; void mix;
