import {cardFor,itemIds,validateLoadout,type Unit,type TeamPower} from '../data';
import {playableSpecies,abilityOptions} from '../content/registry';
import {exactUnit} from '../league/encounters';
import {validatePower} from '../combat/powers';

export type TrainingTeams={own:Unit[];enemy:Unit[]};
export type TrainingPreset={name:string;teams:TrainingTeams;power:TeamPower};
export const trainingStorageKey='leaguebound.training-teams.v1';
export const ordinaryTrainingSpecies=[...playableSpecies].filter(s=>!s.includes('-mega')&&s!=='aegislash-blade');

export function editTrainingSpecies(teams:TrainingTeams,side:'own'|'enemy',species:string,replace?:number):TrainingTeams{
 if(!ordinaryTrainingSpecies.includes(species))throw Error('Choose a playable ordinary Pokémon.');
 const next=structuredClone(teams),old=next[side].find(u=>u.id===replace);
 if(replace!==undefined&&!old)throw Error('That partner is no longer on the team.');
 if(!old&&next[side].length>=9)throw Error('A Training team has at most nine Pokémon.');
 const start=side==='own'?32:0,pos=old?.pos??Array.from({length:32},(_,i)=>start+i).find(p=>!next[side].some(u=>u.pos===p));
 if(pos===undefined)throw Error('No free tile remains.');
 const id=old?.id??Math.max(91000,...next.own.map(u=>u.id),...next.enemy.map(u=>u.id))+1;
 const unit={...exactUnit(species,old?.level||50,id,pos),item:old?.item};
 next[side]=old?next[side].map(u=>u.id===old.id?unit:u):[...next[side],unit];
 return next;
}

export function normalizeTrainingPreset(value:unknown):TrainingPreset{
 const p=value as TrainingPreset;
 if(!p||typeof p.name!=='string'||!p.name.trim()||p.name.length>40||!p.teams)throw Error('Give the saved team a name of 1–40 characters.');
 const ids=new Set<number>(),teams={} as TrainingTeams;
 for(const side of ['own','enemy'] as const){
  const units=p.teams[side];if(!Array.isArray(units)||units.length<1||units.length>9)throw Error('Save one to nine Pokémon on each side.');
  const positions=new Set<number>();
  teams[side]=units.map(raw=>{
   if(!raw||!Number.isSafeInteger(raw.id)||raw.id<1||ids.has(raw.id))throw Error('Saved teams contain an invalid or repeated partner ID.');ids.add(raw.id);
   const species=raw.species||cardFor(raw).species;
   if(!ordinaryTrainingSpecies.includes(species))throw Error('A saved Pokémon is no longer available for Training.');
   const level=raw.level||cardFor(raw).level;
   if(!Number.isInteger(level)||level<1||level>100||!Number.isInteger(raw.pos)||raw.pos!<(side==='own'?32:0)||raw.pos!>(side==='own'?63:31)||positions.has(raw.pos!))throw Error('Saved levels or positions are invalid.');positions.add(raw.pos!);
   if(raw.item&&!itemIds.includes(raw.item))throw Error('A saved item is unavailable.');
   if(raw.ability&&!abilityOptions(species).some(a=>a.id===raw.ability))throw Error('A saved ability is unavailable.');
   const unit={...exactUnit(species,level,raw.id,raw.pos),item:raw.item,ability:raw.ability,signatureMove:raw.signatureMove,shiny:raw.shiny===true};
   validateLoadout(cardFor(unit,'expansion-lab'));return unit;
  });
 }
 const power=p.power||{kind:'none'};validatePower(power,teams.own,'expansion-lab');
 return {name:p.name.trim(),teams,power:structuredClone(power)};
}

export function readTrainingPresets(raw:string|null):TrainingPreset[]{
 if(!raw)return [];
 const data=JSON.parse(raw);if(data.version!==1||!Array.isArray(data.presets)||data.presets.length>12)throw Error('Saved Training teams could not be verified. Your collection is unchanged.');
 return data.presets.map(normalizeTrainingPreset);
}
export function storeTrainingPreset(current:TrainingPreset[],preset:TrainingPreset){
 const normalized=normalizeTrainingPreset(preset),other=current.filter(p=>p.name!==normalized.name);
 if(other.length>=12)throw Error('Remove a saved team before saving another. You can keep twelve.');
 return [...other,normalized];
}
