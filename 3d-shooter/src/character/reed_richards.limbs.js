import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { sph } from './reed_richards.prims.js';

function makeChain(rig, parent, count, length, radius, materialKey, namePrefix){
  const bones=[]; const segs=[];
  const segLen=length/count;
  let cur=parent;
  for(let i=0;i<count;i++){
    const bone=new THREE.Bone(); bone.name=`${namePrefix}_b${i}`;
    bone.position.set(0, i===0?0:-segLen, 0);
    cur.add(bone);
    const geo=new THREE.CylinderGeometry(radius*0.92, radius, segLen, 12, 1);
    const mesh=rig.addMesh({parent:bone, geometry:geo, material:materialKey, position:[0,-segLen/2,0], rotation:[0,0,0], zone:ZONE.SKIN_SOFT, rim:true, name:`${namePrefix}_seg${i}`});
    rig.parts.limbs.push(mesh);
    bones.push(bone);
    segs.push(mesh);
    cur=bone;
  }
  return {bones, segs, length};
}

export function buildLimbs(rig){
  const M=rig.materials;
  rig.elastic = rig.elastic || {};
  // arms: 6 bones each
  const armLen=0.52;
  rig.elastic.armL = makeChain(rig, rig.groups.arm_L, 6, armLen, 0.045, 'suitRib', 'ArmL_E');
  rig.elastic.armR = makeChain(rig, rig.groups.arm_R, 6, armLen, 0.045, 'suitRib', 'ArmR_E');
  // hands
  for(const side of [1,-1]){
    const g=side>0?rig.groups.arm_R:rig.groups.arm_L;
    const hand=new THREE.Mesh(sph(0.04,12,8), rig.materials.white);
    hand.position.set(side>0?0.02:-0.02, -armLen-0.02, 0);
    g.add(hand);
    rig.parts.limbs.push(hand);
  }
  // legs
  const legLen=0.88;
  // attach to a hip group proxy: use groups.legL/R
  rig.elastic.legL = makeChain(rig, rig.groups.leg_L, 6, legLen, 0.062, 'suit', 'LegL_E');
  rig.elastic.legR = makeChain(rig, rig.groups.leg_R, 6, legLen, 0.062, 'suit', 'LegR_E');
  // boots
  for(const side of [1,-1]){
    const g=side>0?rig.groups.leg_R:rig.groups.leg_L;
    const boot=new THREE.Mesh(sph(0.075,14,10), rig.materials.white);
    boot.position.set(0,-legLen-0.02,0.02); boot.scale.set(1,1.2,1.3);
    g.add(boot);
    rig.parts.limbs.push(boot);
  }
  // neck elastic chain: 4 bones
  const neckParent = rig.bones['Neck'] ? rig.bones['Neck'].parent : rig.groups.torso;
  rig.elastic.neck = makeChain(rig, neckParent, 4, 0.12, 0.055, 'suit', 'Neck_E');
  // spine elastic: 6 bones (attach to a spine proxy group)
  rig.elastic.spine = makeChain(rig, rig.groups.torso, 6, 0.30, 0.12, 'suitRib', 'Spine_E');
  void makeChain;
}
// store makeChain on rig for main js
export { makeChain };
