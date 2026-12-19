import {alliances,cardFor,content,familyMap,legacy,represented,tagsFor,title,type Unit} from '../data';
import type {Match} from '../match';

export function recruitPaths(family:string,preset:string){
 const branches=family==='eevee'?content.eeveeBranches.map(b=>b.species):[undefined];
 return branches.map(branch=>[...new Set([1,2,3].map(rank=>cardFor({id:0,family,rank,pos:null,branch},preset).species))]);
}
export function familyOdds(match:Match,level:number,family:string){
 const weights=(legacy.economy.tierOdds as Record<number,number[]>)[level];
 const stock=[0,0,0,0,0];
 for(const f of match.config.families)stock[familyMap[f].cost-1]+=match.pool[f];
 const tiers=stock.map((qty,i)=>qty>0?weights[i]:0);
 const total=tiers.reduce((a,b)=>a+b,0),slot=familyMap[family].cost-1;
 if(!stock[slot])return 0;
 return (total?tiers[slot]/total:1/stock.filter(Boolean).length)*match.pool[family]/stock[slot];
}
export function shopHint(match:Match,family:string,selected?:number){
 const seat=match.seats[0],owned=seat.units.filter(u=>!u.restrictedPermit&&u.family===family);
 const copies=owned.reduce((total,u)=>total+represented(u),0);
 const ones=owned.filter(u=>u.rank===1).length;
 const unit:Unit={id:-1,family,pos:32,rank:1,contentVersion:match.config.preset==='expansion-lab'?'national-v0.6':undefined};
 if(ones===2){
  const next=family==='eevee'?'Choose branch':title(cardFor({...unit,rank:owned.filter(u=>u.rank===2).length>=2?3:2},match.config.preset).species);
  return 'Upgrade → '+next;
 }
 const progress='Buy → '+(ones+1)+' of 3 · '+copies+' held';
 const board=seat.units.filter(u=>u.pos!==null);
 const replaced=board.length>=seat.level?board.find(u=>u.id===selected):undefined;
 if(board.length>=seat.level&&!replaced)return copies?progress:'Select ally to compare';
 const after=board.filter(u=>u!==replaced);
 const before=alliances(board),next=alliances([...after,unit]);
 const bonus=tagsFor(unit).find(tag=>next[tag]?.tier>(before[tag]?.tier||0));
 const lost=Object.keys(before).find(tag=>before[tag].tier>(next[tag]?.tier||0));
 if(bonus||lost)return (replaced?'Swap':'Deploy')+' '+[bonus?'+'+title(bonus):'',lost?'−'+title(lost):''].filter(Boolean).join(' ');
 if(copies)return progress;
 return match.pool[family]+' left in pool';
}
