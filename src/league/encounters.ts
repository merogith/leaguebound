import {familyMap,type Unit} from '../data';
import {speciesFamilies} from '../content/registry';

export type NeutralEncounter={round:number;name:string;lossHp:number;enemies:{species:string;level:number;pos:number}[];catchTier?:number;item?:boolean;trainer?:boolean;power?:boolean;restricted?:boolean};
export const neutralEncounters:NeutralEncounter[]=[
 {round:1,name:'Wild practice',lossHp:0,enemies:[{species:'poliwag',level:25,pos:19}],catchTier:1},
 {round:5,name:'Quarry',lossHp:2,enemies:[{species:'geodude',level:35,pos:26},{species:'geodude',level:35,pos:29},{species:'machop',level:35,pos:20}],item:true,trainer:true},
 {round:10,name:'Fossil site',lossHp:2,enemies:[{species:'omanyte',level:45,pos:18},{species:'kabuto',level:45,pos:27},{species:'aerodactyl',level:45,pos:21}],catchTier:2,item:true,power:true},
 {round:15,name:'Rocket challenge',lossHp:3,enemies:[{species:'arbok',level:50,pos:26},{species:'weezing',level:50,pos:29},{species:'meowth',level:50,pos:18},{species:'wobbuffet',level:45,pos:20}],item:true},
 {round:20,name:'Legendary birds',lossHp:4,enemies:[{species:'articuno',level:55,pos:18},{species:'zapdos',level:55,pos:20},{species:'moltres',level:55,pos:22}],item:true,restricted:true},
 {round:25,name:'Dragon summit',lossHp:5,enemies:[{species:'dragonite',level:65,pos:26},{species:'garchomp',level:65,pos:29},{species:'tyranitar',level:65,pos:18},{species:'metagross',level:65,pos:21}],item:true},
];
export const restrictedSpecies=['articuno','zapdos','moltres','mewtwo','mew','lugia','ho-oh','kyogre','groudon','rayquaza'];
export function exactUnit(species:string,level:number,id:number,pos:number|null):Unit{
 const family=familyMap[speciesFamilies[species]];
 if(!family)throw Error(`Encounter has no enabled family for ${species}.`);
 return {id,family:family.id,species,level,rank:level>=65?3:level>=50?2:1,pos,contentVersion:'national-v0.6'};
}
export const neutralAt=(round:number)=>neutralEncounters.find(e=>e.round===round);
export const neutralUnits=(round:number)=>neutralAt(round)?.enemies.map((e,i)=>exactUnit(e.species,e.level,100000+i,e.pos))||[];
