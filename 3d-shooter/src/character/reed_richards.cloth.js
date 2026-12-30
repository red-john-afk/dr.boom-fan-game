import * as THREE from 'three';
import { ZONE } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';

export function buildDynamicCloth(rig){
  rig.clothChains = rig.clothChains || [];
  // no cape; belt already in torso
}

export function attachVFXSockets(rig){
  const sockets=rig.groups.vfx;
  const S=rig.sockets||(rig.sockets={});
  const add=(name,pos)=>{const o=new THREE.Object3D();o.name=name;o.position.set(...pos);sockets.add(o);S[name]=o;};
  add('Socket_Hand_L',[-0.28,-0.24,0.05]);
  add('Socket_Hand_R',[0.28,-0.24,0.05]);
  void createBatchSet; void ZONE;
}
