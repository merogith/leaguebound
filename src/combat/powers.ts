import {moveMap,type TeamPower,type Unit,cardFor} from '../data';
import {ordinaryTypes,megaOptions} from '../content/registry';

const zNames:Record<string,string>={normal:'breakneck-blitz',fighting:'all-out-pummeling',flying:'supersonic-skystrike',poison:'acid-downpour',ground:'tectonic-rage',rock:'continental-crush',bug:'savage-spin-out',ghost:'never-ending-nightmare',steel:'corkscrew-crash',fire:'inferno-overdrive',water:'hydro-vortex',grass:'bloom-doom',electric:'gigavolt-havoc',psychic:'shattered-psyche',ice:'subzero-slammer',dragon:'devastating-drake',dark:'black-hole-eclipse',fairy:'twinkle-tackle'};
// Source names are the 18 generic Z families in the pinned moves.csv. Power/timing are League adapters.
export function zMoveFor(baseName:string):string|undefined {
  const base=moveMap[baseName];
  if(!base||base.role==='repeat'||base.reference.category==='status'||!base.reference.power||base.reference.power<=0||base.zMove||base.variable)return;
  const name=`${zNames[base.reference.type]}--${baseName}`;
  if(!moveMap[name])moveMap[name]={...base,id:name,range:base.shape==='self-diamond'?base.radius:base.range,shape:'single',maxTargets:1,radius:0,windupTicks:Math.max(12,base.windupTicks),recoveryTicks:4,energyCost:100,contact:false,sound:false,bite:false,punch:false,effects:{},zMove:true,baseMove:baseName,reference:{...base.reference,power:Math.min(200,Math.max(120,Math.floor(base.reference.power*1.6))),accuracy:null}};
  return name;
}
export function validatePower(power:TeamPower,units:Unit[],preset='expansion-lab') {
  if(power.kind==='none')return;
  const unit=units.find(u=>u.id===power.unitId&&u.pos!==null);
  if(!unit)throw Error('Power requires a deployed Pokémon.');
  const card=cardFor(unit,preset);
  if(power.kind==='mega'){
    if((unit.rank!==3&&!unit.species)||!megaOptions(card.species).includes(power.formId)||unit.restrictedPermit)throw Error('Mega requires an eligible final form (rank 3 in League).');
  }else if(power.kind==='tera'){
    if(!ordinaryTypes.includes(power.typeId))throw Error('Choose one of the 18 ordinary Tera types.');
  }else if(power.kind==='z'){
    if(power.moveId!==card.signatureMove||!zMoveFor(power.moveId))throw Error('Z-Moves require a supported damaging signature.');
  }else throw Error('Unknown power path.');
}
export function teraStab(original:string[],tera:string|undefined,moveType:string,adaptability:boolean){
  const originalMatch=original.includes(moveType),teraMatch=tera===moveType;
  if(teraMatch)return originalMatch?(adaptability?2.25:2):(adaptability?2:1.5);
  return originalMatch?(adaptability?2:1.5):1;
}
// Register deterministic identities on both the UI and worker, including spectator replays.
Object.keys(moveMap).forEach(zMoveFor);
