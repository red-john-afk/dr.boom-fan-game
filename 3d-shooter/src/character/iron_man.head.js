import * as THREE from 'three';
import { ZONE, mix, sstep, clamp01 } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { paramGrid, sph, lathe, extrudePoly } from './iron_man.prims.js';

const HEAD_Y0=1.70, HEAD_H=0.18; // world-space-ish local from head bone; keep local
// We'll build in head bone local (y 0..0.25)

export function buildHead(rig){
  const M=rig.materials; const refs={faceplate:null, faceplatePivot:null};
  rig._im=refs;
  // cranial dome (crimson)
  {
    const S=createBatchSet({crimson:M.crimson, silver:M.silver, gunmetal:M.gunmetal});
    S.add('crimson', sph(0.115,20,14),{position:[0,0.12,0.0],scale:[1.0,1.05,1.0]});
    S.add('crimson', sph(0.105,18,12),{position:[0,0.06,-0.06],scale:[0.95,0.85,0.9]});
    // ear caps (titanium-silver rotary hinges)
    for(const s of [1,-1]){
      S.add('silver', sph(0.022,12,8),{position:[s*0.105,0.10,-0.01],scale:[0.6,1.1,0.8]});
    }
    // occipital ridge
    S.add('crimson', sph(0.04,12,8),{position:[0,0.16,-0.09],scale:[0.9,0.5,0.7]});
    S.flush(rig,rig.groups.head,{name:'IMHelmet',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
  }
  // faceplate pivot at (0, 1.74, 0.01) world; in head local ~ (0, -0.06? ). Use group at head origin offset.
  const pivot=new THREE.Group(); pivot.name='FaceplatePivot';
  // head bone is at neck+headOff; local head group origin = head bone. Pivot relative: (0, 0.04, 0.02) local approx
  pivot.position.set(0, 0.04, 0.02);
  rig.groups.head.add(pivot);
  refs.faceplatePivot=pivot;
  {
    const F=createBatchSet({gold:M.gold, gunmetal:M.gunmetal, eyeSlit:M.eyeSlit});
    // faceplate (gold)
    F.add('gold', sph(0.105,18,12),{position:[0,-0.02,0.06],scale:[1.0,0.95,0.7]});
    F.add('gold', sph(0.06,14,10),{position:[0,-0.09,0.05],scale:[1.1,0.7,0.6]});
    // V-brow ridge
    F.add('gold', sph(0.04,12,8),{position:[0,0.05,0.09],scale:[1.6,0.35,0.5]});
    // cheekbones
    for(const s of [1,-1]){
      F.add('gold', sph(0.045,12,8),{position:[s*0.055,-0.02,0.07],scale:[0.7,0.9,0.6]});
    }
    // chin guard with mouth slit
    F.add('gold', sph(0.04,12,8),{position:[0,-0.10,0.06],scale:[1.1,0.5,0.5]});
    F.add('gunmetal', sph(0.03,10,6),{position:[0,-0.095,0.075],scale:[1.3,0.15,0.4]});
    // eye slits (ice cyan)
    for(const s of [1,-1]){
      F.add('eyeSlit', sph(0.021,10,6),{position:[s*0.032,0.02,0.11],scale:[1.0,0.25,0.5]});
    }
    const meshes=F.flush(rig,pivot,{name:'IMFaceplate',zone:ZONE.HARD,hideFP:true,rim:true,bucket:'head'});
    refs.faceplate=meshes[0]||null;
    refs.faceplateMeshes=meshes;
  }
  // expose open angle hook later via rig.setFaceplateOpen
  return refs;
}
void extrudePoly; void lathe; void paramGrid; void spline3D; void sph; void mix; void sstep; void clamp01;
