import * as THREE from 'three';
import { ZONE, mix } from '../core/textures.js';
import { createBatchSet } from '../core/geoBatch.js';
import { paramGrid, sph, extrudePoly } from './iron_man.prims.js';

function rxOf(v){ if(v<0.4) return 0.22; if(v<0.6) return 0.20; return 0.18; }
function yOf(v){ return -0.06 + 0.36*v; }
export function imTorsoSurface(u,v){
  const vv=Math.min(0.999,Math.max(0.001,v));
  const psi=-Math.PI+u*Math.PI*2; const cp=Math.cos(psi),sp=Math.sin(psi);
  const sx=Math.sign(sp)*Math.pow(Math.abs(sp),0.85);
  const sc=Math.sign(cp)*Math.pow(Math.abs(cp),0.85);
  const r=rxOf(vv);
  let x=r*sx, z=0.02*sc;
  return [x,yOf(vv),z];
}

export function buildTorso(rig){
  const M=rig.materials;
  // chest/abdomen plates
  {
    const S=createBatchSet({crimson:M.crimson, gold:M.gold, gunmetal:M.gunmetal});
    S.add('crimson', paramGrid(36,24, imTorsoSurface,{uvScale:[1,1]}));
    // lateral ribs/obliques (gold)
    for(const s of [1,-1]){
      S.add('gold', sph(0.06,12,8),{position:[s*0.19,0.10,0.0],scale:[0.4,1.4,0.9]});
    }
    // pauldrons
    for(const s of [1,-1]){
      S.add('crimson', sph(0.085,16,12),{position:[s*0.22,0.24,0.0],scale:[1.1,0.7,1.0]});
      S.add('gunmetal', sph(0.05,12,8),{position:[s*0.20,0.18,-0.02],scale:[0.8,0.6,0.7]});
    }
    S.flush(rig,rig.groups.torso,{name:'IMTorso',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'torso'});
  }
  // arc reactor
  {
    const A=createBatchSet({silver:M.silver, arc:M.arc, gunmetal:M.gunmetal});
    A.add('gunmetal', sph(0.0475,16,12),{position:[0,0.16,0.15],scale:[1.0,1.0,0.45]});
    A.add('silver', sph(0.042,14,10),{position:[0,0.16,0.17],scale:[1.0,1.0,0.3]});
    A.add('arc', sph(0.020,12,8),{position:[0,0.16,0.185]});
    // point light
    const light=new THREE.PointLight(0x7ceeFF, 1.2, 1.5);
    light.position.set(0,0.16,0.22);
    rig.groups.torso.add(light);
    rig.arcLight=light;
    rig.arcLightEnabled=true;
    A.flush(rig,rig.groups.torso,{name:'IMArcReactor',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'torso'});
  }
  // dorsal flaps (deployable) - group
  const flaps=new THREE.Group(); flaps.name='DorsalFlaps'; flaps.scale.set(1,1,0); // deployed via setFlapsDeploy
  rig.groups.torso.add(flaps);
  const F=createBatchSet({crimson:M.crimson});
  F.add('crimson', sph(0.06,12,8),{position:[0,0.20,-0.12],scale:[1.6,0.3,0.6]});
  F.flush(rig,flaps,{name:'IMFlaps',zone:ZONE.HARD,hideFP:false,rim:true,bucket:'torso'});
  rig._im=rig._im||{}; rig._im.flaps=flaps;
  void extrudePoly;
}
