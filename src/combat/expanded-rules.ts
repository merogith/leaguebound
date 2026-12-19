import {openingTrap} from './league-abilities';
import {moveMap,statsFor,speciesMap,distance,reference} from '../data';
import type {Actor,Battle} from '../battle';

export const majorStatuses=['burn','paralysis','poison','toxic','sleep','freeze'];
export const grounded=(a:Actor)=>!a.card.types.includes('flying')&&a.card.ability!=='levitate';
export const battleWeather=(b:Battle)=>b.actors.some(a=>a.hp>0&&['air-lock','cloud-nine'].includes(a.card.ability))?'':b.weather;
export const canonicalMove=(id:string)=>moveMap[id]?.canonicalName||id;
export const ignoresAbilities=(a?:Actor)=>a?.card.ability==='mold-breaker'||a?.card.ability==='turboblaze'||a?.card.ability==='teravolt';
export const releasePriority=(a:Actor,id?:string)=>{
 const m=moveMap[id||''];
 return (m?.reference.priority||0)+(m?.reference.category==='status'&&a.card.ability==='prankster'?1:0);
};
export function effectiveMove(a:Actor|undefined,id:string){
 const move=moveMap[id];
 const conversion=a?.card.ability==='refrigerate'?'ice':a?.card.ability==='pixilate'?'fairy':'';
 return conversion&&move.reference.type==='normal'&&!move.zMove&&canonicalMove(id)!=='tera-blast'?{...move,reference:{...move.reference,type:conversion}}:move;
}

export function changeStage(b:Battle,source:Actor,target:Actor,key:string,delta:number,duration=100){
  if(target.hp<=0)return;
  const hostile=source.team!==target.team&&delta<0;
  const bypass=ignoresAbilities(source);
  if(hostile&&!bypass&&target.field?.flower&&target.card.types.includes('grass'))return;
  if(hostile&&!bypass&&(target.card.ability==='clear-body'||(key==='attack'&&target.card.ability==='hyper-cutter')||(key==='accuracy'&&target.card.ability==='keen-eye')))return;
  if(hostile&&(target.card.ability==='full-metal-body'||(!bypass&&key==='defense'&&target.card.ability==='big-pecks')))return;
  if(target.card.ability==='simple'&&!bypass)delta*=2;
  const previous=target.stages[key]?.value||0,value=Math.max(-6,Math.min(6,previous+delta));
  if(previous===value)return;
  target.stages[key]={value,expires:b.tick+(hostile?b.stageDuration(source,target):duration)};
  b.event('stage',source,target,delta,key);
  if(hostile&&['competitive','defiant'].includes(target.card.ability))changeStage(b,target,target,target.card.ability==='competitive'?'specialAttack':'attack',2);
}

export function openingAbilities(b:Battle){
  // Stable actor order, independent of caller array order. Weather uses the same lowest-ID winner as move casts.
  const actors=b.actors.filter(a=>a.expanded).sort((a,c)=>a.id-c.id),weather:{a:Actor;name:string}[]=[];
  let terrainOwner:Actor|undefined;
  for(const a of actors){
    const ability=a.card.ability,enemies=actors.filter(e=>e.team!==a.team);
    const kind:Record<string,string>={'drizzle':'rain','drought':'sun','sand-stream':'sand','snow-warning':'snow'};
    if(ability==='orichalcum-pulse')weather.push({a,name:'sun'});
    if(ability==='intrepid-sword'||ability==='dauntless-shield')changeStage(b,a,a,ability==='intrepid-sword'?'attack':'defense',1,1000);
    if(!terrainOwner&&['grassy-surge','electric-surge','psychic-surge','misty-surge','hadron-engine'].includes(ability)){
      terrainOwner=a;b.terrain=ability==='hadron-engine'?'electric':ability.split('-')[0];
      b.terrainUntil=160;b.event('terrain',a,undefined,undefined,b.terrain);
    }
    if(ability==='shadow-tag')openingTrap(b,a);
    if(ability==='intimidate')for(const target of enemies)if(target.card.ability==='rattled')changeStage(b,target,target,'speed',1);
    if(kind[ability])weather.push({a,name:kind[ability]});
    if(ability==='intimidate')for(const target of enemies)if(!['inner-focus','own-tempo','scrappy','oblivious'].includes(target.card.ability))changeStage(b,a,target,'attack',-1);
    if(ability==='download'){
      const defense=enemies.reduce((s,e)=>s+e.card.battleStats.defense,0),special=enemies.reduce((s,e)=>s+e.card.battleStats.specialDefense,0);
      changeStage(b,a,a,defense<special?'attack':'specialAttack',1,700);
    }
    if(ability==='frisk')for(const target of enemies.filter(e=>e.item))b.event('ability',a,target,undefined,`Frisk: ${target.item}`);
    if(ability==='anticipation'){const chart=reference.typeEffectivenessPercent as Record<string,Record<string,number>>;if(enemies.some(target=>[target.card.repeatMove,target.card.signatureMove].some(id=>{const move=effectiveMove(target,id);return move.reference.category!=='status'&&a.card.types.reduce((factor,type)=>factor*chart[move.reference.type][type]/100,1)>1;})))b.event('ability',a,undefined,undefined,'Anticipation: super-effective threat');}
    if(ability==='illusion')a.illusionSpecies=actors.filter(e=>e.team===a.team&&e.id!==a.id).at(-1)?.card.species;
  }
  if(weather.length){b.weather=weather[0].name;b.weatherUntil=160;b.event('weather',weather[0].a,undefined,undefined,b.weather);}
}

export function beforeCast(b:Battle,a:Actor,id:string){
  const move=moveMap[id];
  if(a.card.ability==='stance-change'&&move.reference.category!=='status'&&a.card.species==='aegislash-shield'){
    const form='aegislash-blade';a.card={...a.card,species:form,baseStats:speciesMap[form].baseStats,battleStats:statsFor(form,a.card.level),types:a.teraType?[a.teraType]:speciesMap[form].types};
    b.event('form',a,undefined,undefined,'Blade Forme');
  }
  if(a.card.ability==='protean'&&!a.proteanUsed&&!a.teraType&&move.reference.category!=='status'){
    a.proteanUsed=true;a.card.types=[move.reference.type];a.originalTypes=[move.reference.type];b.event('ability',a,undefined,undefined,'Protean');
  }
}

export function soundPulse(b:Battle,a:Actor,id:string,targets:Actor[]){
  if(!a.tiers?.sound||!moveMap[id].sound||!targets.some(t=>t.card.ability!=='soundproof'||ignoresAbilities(a))||(a.lastSound??-60)>b.tick-60)return;
  a.lastSound=b.tick;
  for(const ally of b.actors.filter(x=>x.team===a.team&&x.id!==a.id&&x.hp>0&&distance(x.pos!,a.pos!)<=2).sort((x,y)=>x.id-y.id)){
    ally.soundEnergy=(ally.soundEnergy||[]).filter(x=>x.tick>b.tick-60);
    const spent=ally.soundEnergy.reduce((sum,x)=>sum+x.amount,0);
    const amount=Math.max(0,Math.min(a.tiers.sound>=2?10:6,10-spent,b.signature(ally).energyCost-ally.energy));
    if(amount){ally.energy+=amount;ally.soundEnergy.push({tick:b.tick,amount});b.event('energy',a,ally,amount,'Sound');}
  }
}

export function accuracy(b:Battle,a:Actor,target:Actor,id:string){
  const move=moveMap[id];
  if(move.reference.accuracy===null||a.card.ability==='no-guard'||target.card.ability==='no-guard')return 10000;
  const stage=(target.card.ability==='unaware'&&!ignoresAbilities(a)?0:a.stages.accuracy?.value||0)-(move.effects?.ignoreDefenseStages||a.card.ability==='unaware'?0:a.card.ability==='keen-eye'?Math.min(0,target.stages.evasion?.value||0):(target.stages.evasion?.value||0));
  const weather=battleWeather(b),veil=((target.card.ability==='sand-veil'&&weather==='sand')||(target.card.ability==='snow-cloak'&&weather==='snow'))&&!ignoresAbilities(a)?.8:1;
  return Math.min(10000,move.reference.accuracy*100*(stage>=0?(3+stage)/3:3/(3-stage))*(a.card.ability==='compound-eyes'?1.3:1)*(a.card.ability==='hustle'&&move.reference.category==='physical'?.8:1)*veil*(a.field?.accuracy?1.1:1));
}

export function criticalChance(a:Actor,id:string){
  if(moveMap[id].effects?.guaranteedCritical)return 10000;
  const stage=(moveMap[id].effects?.crit_rate||0)+(a.card.ability==='super-luck'?1:0);
  return Math.min(10000,[417,1250,5000,10000][Math.min(3,stage)]+(a.tiers?.dark?(a.tiers.dark>=2?800:400):0));
}

export function variablePower(a:Actor,id:string){
  if(moveMap[id].variable==='flail-hp'){
    const ratio=Math.floor(48*a.hp/a.maxHp);
    return ratio<=1?200:ratio<=4?150:ratio<=9?100:ratio<=16?80:ratio<=32?40:20;
  }
  return moveMap[id].reference.power||0;
}
