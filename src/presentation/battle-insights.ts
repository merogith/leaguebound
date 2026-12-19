import {alliances,cardFor,moveMap,reference,title,speciesMap} from '../data';
import type {BattleResult,ViewActor} from '../battle';

export function battleInsights(result:BattleResult,side=0){
 const initial=result.frames[0]?.actors||[],identity=new Map(initial.map(a=>[a.id,a]));
 const chart=reference.typeEffectivenessPercent as Record<string,Record<string,number>>;
 const at=(id:number,tick:number):ViewActor|undefined=>result.frames.findLast(f=>f.tick<=tick)?.actors.find(a=>a.id===id)||identity.get(id);
 const label=(id:number)=>title(identity.get(id)?.species||'partner');
 const powers=result.events.filter(e=>['mega','power'].includes(e.kind)&&identity.get(e.actor)?.team===side).map(e=>`${label(e.actor)}: ${e.text||'Mega Evolution'} at ${(e.tick/20).toFixed(1)}s`);
 const immune=result.events.filter(e=>e.kind==='immune'&&identity.get(e.actor)?.team===side).map(e=>`${label(e.actor)} → ${e.target===undefined?'target':label(e.target)}: ${e.text||'immune'}`);
 const grouped=new Map<string,{attacker:string;target:string;type:string;factor:number;damage:number;own:boolean}>();
 for(const event of result.events){
  if(event.kind!=='damage'||!event.move||event.target===undefined||!event.amount||event.amount<=0)continue;
  const source=at(event.actor,event.tick),target=at(event.target,event.tick),move=moveMap[event.move];if(!source||!target||!move||source.team===target.team)continue;
  let type=move.reference.type;
  let scrappy=false;
  const input=result.input.teams[source.team]?.find(u=>u.id===source.id);
  if(input){try{const card=cardFor({...input,species:source.species},result.input.preset);scrappy=card.ability==='scrappy';if(['pixilate','refrigerate'].includes(card.ability)&&type==='normal'&&!move.zMove&&(move.canonicalName||move.id)!=='tera-blast')type=card.ability==='pixilate'?'fairy':'ice';}catch{/* A summon is identified by its frame, without inventing a source kit. */}}
  if((move.canonicalName||move.id)==='tera-blast'){const power=result.input.powers?.[source.team];if(power?.kind==='tera'&&power.unitId===source.id)type=power.typeId;}
  const factor=(target.combatTypes||cardForSpecies(target.species)).reduce((n,t)=>scrappy&&t==='ghost'&&['normal','fighting'].includes(type)?n:n*(chart[type]?.[t]??100)/100,1);
  const key=`${source.id}:${target.id}:${type}:${factor}`,row=grouped.get(key)||{attacker:title(source.species),target:title(target.species),type,factor,damage:0,own:source.team===side};row.damage+=event.amount;grouped.set(key,row);
 }
 const matchups=[...grouped.values()].filter(r=>r.factor!==1).sort((a,b)=>b.damage-a.damage).slice(0,5);
 const coverage:string[]=[];
 for(const unit of result.input.teams[side]||[]){
  const source=identity.get(unit.id);if(!source)continue;
  const power=result.input.powers?.[side],card=cardFor(unit,result.input.preset,power?.kind==='mega'&&power.unitId===unit.id?power.formId:false);
  const types=[card.repeatMove,card.signatureMove].map(id=>moveMap[id]).filter(m=>m.reference.category!=='status').map(m=>['pixilate','refrigerate'].includes(card.ability)&&m.reference.type==='normal'&&!m.zMove&&(m.canonicalName||m.id)!=='tera-blast'?(card.ability==='pixilate'?'fairy':'ice'):(m.canonicalName||m.id)==='tera-blast'&&power?.kind==='tera'&&power.unitId===unit.id?power.typeId:m.reference.type);
  for(const opponent of initial.filter(a=>a.team!==side))if(types.length&&types.every(type=>(opponent.combatTypes||cardForSpecies(opponent.species)).some(t=>chart[type]?.[t]===0&&!(card.ability==='scrappy'&&t==='ghost'&&['normal','fighting'].includes(type)))))coverage.push(`At battle start, ${title(source.species)} had no damaging attack type that could hit ${title(opponent.species)}. Try another attack type.`);
 }
 const firstFaint=result.events.find(e=>e.kind==='faint'&&identity.get(e.actor)?.team===side);
 let formation=firstFaint?`${label(firstFaint.actor)} was your first partner to faint, at ${(firstFaint.tick/20).toFixed(1)}s.`:'No deployed partner on your side fainted.';
 if(firstFaint){const unit=result.input.teams[side]?.find(u=>u.id===firstFaint.actor);if(unit?.pos!==null&&unit?.pos!==undefined&&firstFaint.tick<=100&&(side===0?unit.pos>=48:unit.pos<16))formation+=' It started in your back rows. Try placing another ally ahead of it.';}
 const lineup=(result.input.teams[side]||[]).map(u=>label(u.id)+' · '+(u.species?'Lv. '+u.level:'Rank '+u.rank)+(u.item?' · '+title(u.item):''));
 const team=result.input.teams[side]||[],active=alliances(team);
 const power=result.input.powers?.[side];
 if(power?.kind==='z'){
  const own=result.events.filter(e=>e.actor===power.unitId&&moveMap[e.move||'']?.zMove);
  const spent=own.some(e=>e.kind==='power'),released=own.some(e=>e.kind==='release');
  const damage=own.reduce((sum,e)=>sum+(e.kind==='damage'?e.amount||0:0),0);
  powers.push(label(power.unitId)+' · '+(!spent?'Z-Move never committed.':released?'Z-Move released for '+damage+' recorded damage.':'Z-Move interrupted before release.'));
 }
 const contributions:string[]=[];
 const totals=new Map<string,{name:string;kind:string;value:number}>();
 for(const e of result.events){
  if(identity.get(e.actor)?.team!==side)continue;
  if(e.kind==='shield'&&e.amount&&e.text){
   const source=e.text==='fossil'?'Ancient Resolve':title(e.text);
   contributions.push(label(e.actor)+' · '+source+' granted '+e.amount+' shield at '+(e.tick/20).toFixed(2)+'s.');
  }
  if(e.kind==='energy'&&e.text==='Sound'&&e.target!==undefined&&e.amount){
   const key=e.actor+'-'+e.target;
   const entry=totals.get(key)||{name:label(e.actor),kind:label(e.target),value:0};
   entry.value+=e.amount;totals.set(key,entry);
  }
  if(e.kind==='status'&&e.target!==undefined&&e.text)contributions.push(label(e.actor)+' applied '+title(e.text)+' to '+label(e.target)+'.');
  if(e.kind==='weather'&&e.text)contributions.push(label(e.actor)+' started '+title(e.text)+'.');
 }
 for(const pulse of totals.values())contributions.push(pulse.name+' · Sound gave '+pulse.kind+' '+pulse.value+' energy.');
 const benefit=(name:string)=>result.events.some(e=>e.kind==='shield'&&e.text===name&&identity.get(e.actor)?.team===side);
 if(active.artificial?.tier&&!benefit('artificial'))contributions.push('Artificial · 0 opening shield. Equip an Artificial member before the fight.');
 if(active.sound?.tier&&!totals.size)contributions.push('Sound · 0 energy transferred. Check sound moves, nearby allies and available energy space.');
 if(active.fossil?.tier&&!benefit('fossil'))contributions.push('Ancient Resolve · 0 shield. A Fossil must survive a hit at one-third HP or lower.');
 return {lineup,contributions:[...new Set(contributions)],powers,immune:[...new Set(immune)].slice(0,4),coverage:coverage.slice(0,3),matchups,formation};
}
function cardForSpecies(species:string){return speciesMap[species]?.types||[];}
