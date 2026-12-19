import type {Actor,Battle} from '../battle';
import {battleWeather,changeStage} from './expanded-rules';

const statOrder=['attack','defense','specialAttack','specialDefense','speed'] as const;
export function highestBattleStat(actor:Actor,includeStages=false){
 const value=(key:typeof statOrder[number])=>{const stage=includeStages?actor.stages[key]?.value||0:0;return actor.card.battleStats[key]*(stage>=0?(2+stage)/2:2/(2-stage));};
 return statOrder.reduce((best,key)=>value(key)>value(best)?key:best,statOrder[0] as typeof statOrder[number]);
}
export function updateEnvironmentalAbilities(battle:Battle){
 const weather=battleWeather(battle);
 for(const actor of battle.actors.filter(a=>a.expanded&&a.hp>0)){
  const active=actor.card.ability==='protosynthesis'?weather==='sun':actor.card.ability==='quark-drive'?battle.terrain==='electric':false;
  if(active&&!actor.environmentActive){actor.environmentStat=highestBattleStat(actor,true);battle.event('ability',actor,undefined,undefined,`${actor.card.ability}: ${actor.environmentStat}`);}
  actor.environmentActive=active;if(!active)actor.environmentStat=undefined;
 }
}
export function afterDirectKnockout(battle:Battle,actor:Actor){
 if(actor.card.ability==='beast-boost')changeStage(battle,actor,actor,highestBattleStat(actor),1,700);
}
