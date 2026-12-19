import * as T from 'three';
import {playableSpecies} from './content/registry';
import {familyMap} from './data';

/** Authored body motions for exact expansion models lacking source clips. Presentation only. */
export function fossilMotion(root:T.Object3D,species:string,existing:T.AnimationClip[]){
  if(!playableSpecies.has(species))return [];
  if(species.startsWith('aegislash-'))root.traverse(node=>{if(node.name==='AegislashShieldGuard')node.visible=species==='aegislash-shield';if(node.name==='AegislashShieldBlade')node.visible=species==='aegislash-blade';});
  const names=new Set(existing.filter(c=>c.tracks.length>0).map(c=>c.name.toLowerCase()));
  const rest=root.position.clone(),rotation=root.quaternion.clone();
  const body=(name:string,duration:number,vertical:number[],angles:number[])=>new T.AnimationClip(name,duration,[
    new T.VectorKeyframeTrack(`${root.uuid}.position`,vertical.map((_,i)=>duration*i/(vertical.length-1)),vertical.flatMap(y=>[rest.x,rest.y+y,rest.z])),
    new T.QuaternionKeyframeTrack(`${root.uuid}.quaternion`,angles.map((_,i)=>duration*i/(angles.length-1)),angles.flatMap(angle=>rotation.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),angle)).toArray())),
  ]);
  const clips=[body('idle',2.4,[0,.02,0,-.01,0],[0,.015,0,-.015,0]),body('walk',.6,[0,.06,0,.06,0],[0,.05,0,-.05,0]),body('attack',.55,[0,.04,.08,0],[0,-.12,.16,0]),body('hit',.3,[0,.02,0],[0,.15,0]),body('faint',.9,[0,-.05,-.18],[0,.2,.7])];
  return clips.filter(c=>!names.has(c.name));
}
