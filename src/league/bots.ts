import {alliances,cardFor,familyMap,moveMap,reference,represented,roll,tagsFor,type Unit} from '../data';
import type {Match,Seat} from '../match';

export const botPolicies=['economy','opening','reroll','contested','counter'] as const;
export type BotPolicy=typeof botPolicies[number];
export function botPolicyFor(seed:string,seat:number):BotPolicy{return botPolicies[roll(`${seed}|bot-policy|${seat}`,botPolicies.length)];}

// Bot weights are League strategy choices, not canonical Pokemon facts or balance bonuses.
export function recruitScore(m:Match,s:Seat,family:string,policy:BotPolicy){
 const owned=s.units.filter(u=>u.family===family);
 let score=owned.reduce((n,u)=>n+represented(u),0)*3+familyMap[family].cost;
 const unit:Unit={id:0,family,rank:1,pos:null,contentVersion:m.config.preset==='expansion-lab'?'national-v0.6':undefined},card=cardFor(unit,m.config.preset);
 const deployed=s.units.filter(u=>u.pos!==null),counts=alliances(deployed);
 if(!deployed.some(u=>u.family===family))for(const tag of tagsFor(unit)){
  const count=counts[tag]?.count||0;score+=count===1||count===3?3:count>0?1:0;
 }
 if(!deployed.some(u=>familyMap[u.family].tacticalRole===familyMap[family].tacticalRole))score+=1;
 if(policy==='contested'){
  const contested=m.seats.filter(a=>a.id!==s.id&&a.hp>0).flatMap(a=>a.units).filter(u=>u.family===family).reduce((n,u)=>n+represented(u),0);
  score-=contested*2;
 }
 if(policy==='counter'){
  const opponent=m.seats.find(a=>a.id===s.previousOpponent&&a.hp>0)||m.seats.find(a=>a.id!==s.id&&a.hp>0&&a.units.some(u=>u.pos!==null));
  const targets=opponent?.units.filter(u=>u.pos!==null)||[];
  const chart=reference.typeEffectivenessPercent as Record<string,Record<string,number>>;
  if(targets.length){
   const coverage=targets.reduce((n,u)=>{
    const target=cardFor(u,m.config.preset);
    const types=opponent?.power?.kind==='tera'&&opponent.power.unitId===u.id?[opponent.power.typeId]:target.types;
    const effectiveness=[card.repeatMove,card.signatureMove].filter(id=>moveMap[id].reference.category!=='status').map(id=>types.reduce((v,type)=>v*chart[moveMap[id].reference.type][type]/100,1));
    return n+Math.max(0,...effectiveness);
   },0)/targets.length;
   score+=(coverage-1)*7;
  }
 }
 return score;
}

export function chooseBotItem(unit:Unit,bag:string[],preset:string){
 const card=cardFor(unit,preset),moves=[moveMap[card.repeatMove],moveMap[card.signatureMove]];
 const boosts:Record<string,string>={charcoal:'fire',magnet:'electric','mystic-water':'water'};
 let chosen=-1,best=-1;
 bag.forEach((item,index)=>{
  let score=1;
  if(boosts[item])score=moves.reduce((n,m)=>n+(m.reference.category!=='status'&&m.reference.type===boosts[item]?4:0),0)||-1;
  else if(item==='assault-vest')score=moves[1].reference.category==='status'?-1:3;
  else if(item==='leftovers')score=3+card.battleStats.hp/1000;
  else if(item==='sitrus-berry')score=3;
  else if(item==='focus-sash')score=2+200/card.battleStats.hp;
  else if(item==='rocky-helmet')score=2+card.battleStats.defense/100;
  if(score>best){best=score;chosen=index;}
 });
 return chosen;
}
