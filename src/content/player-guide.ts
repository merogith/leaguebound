import {cardFor,content} from '../data';
import {nationalDex,playableSpecies,standardFamilies} from './registry';
import {restrictedSpecies} from '../league/encounters';

// Use the actual rank/branch resolver, not every National family member.
export function leagueRoster(preset='expansion-lab',families=standardFamilies){
 const roster=new Map<string,{family:string;rank:number}>();
 for(const family of families)for(const rank of [1,2,3]){
  const branches=family==='eevee'&&rank>1?content.eeveeBranches.map(b=>b.species):[undefined];
  for(const branch of branches){
   const species=cardFor({id:0,family,rank,branch,pos:null},preset).species;
   if(!roster.has(species))roster.set(species,{family,rank});
  }
 }
 return roster;
}
export const standardRoster=leagueRoster();
export const restrictedRoster=new Set(restrictedSpecies);
export const playableBases=nationalDex.filter(s=>playableSpecies.has(s.defaultForm));
const regions=['Kanto','Johto','Hoenn','Sinnoh','Unova','Kalos','Alola','Galar / Hisui','Paldea'];
export const generationCoverage=regions.map((region,i)=>({generation:i+1,region,total:nationalDex.filter(s=>s.generation===i+1).length,playable:playableBases.filter(s=>s.generation===i+1).length}));

// Pools restrict the family sold. Later evolutions and neutral encounters stay legal.
const generationByRecruit=new Map(nationalDex.map(s=>[s.defaultForm,s.generation]));
const startersFrom=(...generations:number[])=>standardFamilies.filter(f=>generations.includes(generationByRecruit.get(f)||0));
export const regionalPools:Record<string,string[]>={
 'Kanto':startersFrom(1),
 'Johto & Hoenn':startersFrom(2,3),
 'Hoenn, Sinnoh & Unova':startersFrom(3,4,5),
};
