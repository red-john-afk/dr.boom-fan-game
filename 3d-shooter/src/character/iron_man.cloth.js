import * as THREE from 'three';
import { ZONE } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';

export function buildDynamicCloth(rig){
  rig.clothChains = rig.clothChains || [];
}

export function attachVFXSockets(rig){
  const sockets=rig.groups.vfx;
  const S=rig.sockets||(rig.sockets={});
  const add=(name,pos)=>{const o=new THREE.Object3D();o.name=name;o.position.set(...pos);sockets.add(o);S[name]=o;};
  // repulsor sockets in palms
  add('Socket_Repulsor_L',[-0.30,-0.46,0.08]);
  add('Socket_Repulsor_R',[0.30,-0.46,0.08]);
  // boot jets
  add('Socket_BootJet_L',[-0.10,-0.78,0.02]);
  add('Socket_BootJet_R',[0.10,-0.78,0.02]);
  // dorsal flaps handled in torso
  const V=createBatchSet({repulsor:rig.materials.repulsor});
  for(const n of ['Socket_Repulsor_L','Socket_Repulsor_R']){
    V.add('repulsor', new THREE.SphereGeometry(0.016,10,6), new THREE.Matrix4().makeTranslation(...S[n].position.toArray()));
  }
  V.flush(rig,sockets,{name:'IMRepulsorMarkers',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'vfx'});
  void createBatchSet; void ZONE;
}
