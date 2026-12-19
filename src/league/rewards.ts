import {familyMap,itemIds,roll} from '../data';
import type {Match,Profile,Reward,Seat} from '../match';
import {canReceive,receive,nextRound,markDex} from '../match';
import {exactUnit,neutralAt,restrictedSpecies} from './encounters';

function sorted(m:Match,seat:Seat,kind:string,options:string[]){return [...options].sort((a,b)=>roll(`${m.config.seed}|${m.round}|${seat.id}|${kind}|${a}`)-roll(`${m.config.seed}|${m.round}|${seat.id}|${kind}|${b}`)||a.localeCompare(b));}
function reserveCatch(m:Match,s:Seat,tier:number){
 const choices=sorted(m,s,'catch',m.config.families.filter(f=>familyMap[f].cost===tier&&m.pool[f]>0)).slice(0,3);
 choices.forEach(f=>m.pool[f]--);return choices;
}
export function restrictedInvariant(m:Match){
 for(const s of m.seats){
  const units=s.units.filter(u=>u.restrictedPermit),permit=s.restricted;
  if(units.length>1)throw Error('More than one restricted recruit owned.');
  if(permit?.state==='owned'){
   if(units.length!==1||units[0].id!==permit.unitId||units[0].restrictedPermit!==permit.id||units[0].species!==permit.species||units[0].rank!==2||units[0].level!==50)throw Error('Restricted permit ownership drift.');
  }else if(units.length)throw Error('Restricted unit without owned permit.');
  if(permit?.state==='pending'&&!m.rewards.some(r=>r.kind==='restricted'&&r.id===permit.id))throw Error('Pending permit without choice.');
 }
 for(const name of restrictedSpecies)if(m.pool[name]!==undefined||m.config.families.includes(name))throw Error('Restricted species entered ordinary stock.');
}
export function settleExpansionReward(m:Match,s:Seat,r:Reward,value:string,profile?:Profile):string|undefined{
 if(m.processed.includes(r.id))return;
 if(value!=='salvage'&&!r.options.includes(value))return 'Choose an offered reward.';
 if(r.kind==='catch'){
  if(value!=='salvage'){
   if(!canReceive(s,value))return 'Bench full. Sell a Pokémon or take the gold.';
   receive(m,s,value,profile);if(profile)markDex(profile,value,'caught',r.id,m.config.seed);
  }else s.gold+=r.tier||1;
  for(const f of r.options)if(f!==value)m.pool[f]++;
 }else if(r.kind==='item'){
  if(value==='salvage')s.gold+=2;else(s.bag.length<12?s.bag:s.claims).push(value);
 }else if(r.kind==='trainer'){
  if(value==='salvage')return 'Choose a trainer.';s.trainer=value;
 }else if(r.kind==='power')m.megaUnlocked=true;
 else if(r.kind==='restricted'){
  if(s.restricted?.id!==r.id||s.restricted.state!=='pending')return 'This permit is already settled.';
  if(value==='salvage'){s.gold+=5;s.restricted={id:r.id,state:'spent'};}
  else {
   if(s.units.some(u=>u.restrictedPermit)||s.units.filter(u=>u.pos===null).length>=8)return 'Bench full. Sell a Pokémon or take 5 gold.';
   const unit={...exactUnit(value,50,m.nextId++,null),restrictedPermit:r.id};s.units.push(unit);
   s.restricted={id:r.id,state:'owned',species:value,unitId:unit.id};
   if(profile)markDex(profile,value,'caught',r.id,m.config.seed);
  }
 }
 m.processed.push(r.id);return;
}
export function prepareExpansionRewards(m:Match){
 if(m.phase!=='result')return;
 m.rewards=[];const encounter=neutralAt(m.round),alive=m.seats.filter(s=>s.hp>0).sort((a,b)=>a.id-b.id);
 const rotate=m.round%Math.max(1,alive.length);
 for(const s of [...alive.slice(rotate),...alive.slice(0,rotate)]){
  const key=`${m.id}:${m.round}:${s.id}`,offers:Reward[]=[];
  if(encounter?.catchTier)offers.push({id:key+':catch',kind:'catch',options:reserveCatch(m,s,encounter.catchTier),tier:encounter.catchTier});
  if(encounter?.restricted&&!s.restricted){const id=key+':restricted';s.restricted={id,state:'pending'};offers.push({id,kind:'restricted',options:sorted(m,s,'restricted',restrictedSpecies).slice(0,3)});}
  if(encounter?.item)offers.push({id:key+':item',kind:'item',options:sorted(m,s,'item',itemIds).slice(0,3)});
  if(encounter?.trainer)offers.push({id:key+':trainer',kind:'trainer',options:['ace','breeder','ranger']});
  if(encounter?.power){m.megaUnlocked=true;offers.push({id:key+':power',kind:'power',options:['mega-tera-z']});}
  if(s.id===0)m.rewards.push(...offers);
  else for(const r of offers){
   const value=r.kind==='trainer'?r.options[s.id%3]:r.options.find(f=>r.kind==='catch'?canReceive(s,f):r.kind==='restricted'?s.units.filter(u=>u.pos===null).length<8:true)||'salvage';
   const error=settleExpansionReward(m,s,r,value);if(error)throw Error(error);
  }
 }
 if(m.rewards.length){m.phase='reward';m.remaining=20;}else nextRound(m);
}
