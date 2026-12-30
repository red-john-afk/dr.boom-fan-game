import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';

export function buildDSViewmodel(rig){
  const M=rig.materials;
  const root=new THREE.Group(); root.name='DSViewmodel';
  const bs=createBatchSet({tunicOuter:M.tunicOuter, leather:M.leather, slingRing:M.slingRing});
  for(const side of [-1,1]){
    bs.add('tunicOuter', new THREE.CapsuleGeometry(0.04,0.18,4,10), new THREE.Matrix4().makeTranslation(side*0.06,-0.05,-0.55));
    bs.add('leather', new THREE.SphereGeometry(0.032,12,8), new THREE.Matrix4().makeTranslation(side*0.06,-0.22,-0.46));
    if(side<0){
      bs.add('slingRing', new THREE.TorusGeometry(0.012,0.003,8,16), new THREE.Matrix4().makeTranslation(side*0.06,-0.18,-0.42));
    }
  }
  bs.flush(rig,root,{name:'DSVM',zone:ZONE.SKIN_SOFT,hideFP:false,rim:true,bucket:'viewmodel'});
  return {root,placement:{baseX:0,baseY:-0.04,baseZ:-0.5},scale:0.9};
}
void mix;
