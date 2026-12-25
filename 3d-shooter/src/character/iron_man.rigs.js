import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';

export function buildIMViewmodel(rig){
  const M=rig.materials;
  const root=new THREE.Group(); root.name='IMViewmodel';
  const bs=createBatchSet({crimson:M.crimson, gold:M.gold, repulsor:M.repulsor});
  for(const side of [-1,1]){
    bs.add('crimson', new THREE.CapsuleGeometry(0.045,0.16,4,10), new THREE.Matrix4().makeTranslation(side*0.06,-0.05,-0.55));
    bs.add('gold', new THREE.SphereGeometry(0.032,12,8), new THREE.Matrix4().makeTranslation(side*0.06,-0.22,-0.46));
    bs.add('repulsor', new THREE.SphereGeometry(0.014,10,6), new THREE.Matrix4().makeTranslation(side*0.06,-0.20,-0.40));
  }
  bs.flush(rig,root,{name:'IMVM',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'viewmodel'});
  return {root,placement:{baseX:0,baseY:-0.04,baseZ:-0.5},scale:0.9};
}
void mix;
