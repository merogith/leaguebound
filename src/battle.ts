import {honeyTarget,onDefenderHit} from './combat/league-abilities';
import {hasFieldAbilities,updateFields,type FieldModifiers} from './combat/field-abilities';
import { alliances, cardFor, contract, distance, familyMap, hash, moveMap, neighbors, reference, roll, tagsFor, isExpansion, type TeamPower, type Card, type Unit } from './data';
import {ignoresAbilities,releasePriority,grounded,battleWeather,effectiveMove,canonicalMove,changeStage,openingAbilities,beforeCast,soundPulse,accuracy,criticalChance,variablePower,majorStatuses} from './combat/expanded-rules';
import {summonCombee,expireSummons} from './combat/summons';
import {teraStab,validatePower,zMoveFor} from './combat/powers';
import {updateEnvironmentalAbilities,afterDirectKnockout} from './combat/ability-adapters';
import {overtimeDamage,overtimeRecovery,overtimeTick,standardTimeoutTick} from './combat/pacing';

export type Status = { expires:number; next?:number; owner?:number; pulses?:number; potency?:number };
export type Actor = Unit & ExpansionActor & { team:number; card:Card; hp:number; maxHp:number; energy:number; shields:{id:string; hp:number; expires:number}[]; statuses:Record<string,Status>; stages:Record<string,{value:number;expires:number}>; serial:number; ready:number; nextRepeat:number; nextSignature:number; action?:{move:string;target:number;center:number;release:number;serial:number}; moving?:{from:number;to:number;start:number;end:number}; target?:number; flash:boolean; sash:boolean; berry:boolean; flinches:number[]; helmet:Record<number,number>; ranger:boolean; damage:number; healing:number; deadAt?:number };
export type BattleEvent = {tick:number;kind:string;actor:number;target?:number;amount?:number;move?:string;text?:string;from?:number;to?:number};
export type ViewActor = {level?:number;combatTypes?:string[];id:number;species:string;family:string;rank:number;team:number;pos:number;hp:number;maxHp:number;energy:number;energyMax:number;shield:number;status:string[];moving?:Actor['moving'];action?:Actor['action'];deadAt?:number;shiny?:boolean;damage:number;healing:number};
export type Frame = {tick:number;weather:string;terrain?:string;actors:ViewActor[]};
export type BattleResult = {winner:number|null;tick:number;survivors:Actor[];events:BattleEvent[];frames:Frame[];hash:string;input:BattleInput};
export type BattleInput = {seed:string;id:string;teams:[Unit[],Unit[]];preset?:string;trainers?:string[];aces?:(number|undefined)[];megas?:(number|undefined)[];powers?:(TeamPower|undefined)[]};
export type ExpansionActor={
  rootUntil?:number;pressureAt?:Record<number,number>;cureUsed?:boolean;charmUsed?:boolean;regenUsed?:boolean;
  venomUsed?:boolean;hauntUsed?:boolean;
  field?:FieldModifiers;loaf?:boolean;environmentStat?:'attack'|'defense'|'specialAttack'|'specialDefense'|'speed';environmentActive?:boolean;summon?:{owner:number;expires:number};expanded?:boolean;originalTypes?:string[];teraType?:string;zMove?:string;zUsed?:boolean;fossilUsed?:boolean;fossilUntil?:number;fossilBoost?:number;tiers?:Record<string,number>;stationarySince?:number;controls?:number[];controlImmuneUntil?:number;protectedUntil?:number;lastProtect?:number;skin?:Record<number,number>;illusionSpecies?:string;proteanUsed?:boolean;lastSound?:number;soundEnergy?:{tick:number;amount:number}[];disabledMoves?:Record<string,number>;lastDamage?:{physical?:{amount:number;tick:number;source:number};special?:{amount:number;tick:number;source:number}}};
type Packet = {actor:Actor;target:Actor;amount:number;kind:'direct'|'residual'|'self'|'retaliation';move?:string;serial:number;key:string};
type Hit = {actor:Actor;target:Actor;move:string;serial:number;amount:number;hpDamage:number};
const stageFactor=(s:number)=>s>=0?(2+s)/2:2/(2-s);
export function stat(a:Actor,name: keyof Card['battleStats'],tick=0,weather='',criticalRole?:'attacker'|'defender'|'ignore') {
  let stage=a.stages[name]?.value||0;if(criticalRole==='attacker')stage=Math.max(0,stage);if(criticalRole==='defender')stage=Math.min(0,stage);if(criticalRole==='ignore')stage=0;
  let v=a.card.battleStats[name]*stageFactor(stage);
  if(a.expanded&&name==='attack'&&a.card.ability==='hustle')v*=1.5;
  if(a.expanded&&a.environmentActive&&a.environmentStat===name)v*=name==='speed'?1.5:1.3;
  if(name==='specialDefense' && a.item==='assault-vest') v*=1.5;
  if(name==='attack' && a.card.ability==='guts' && ['burn','paralysis','poison','toxic','sleep','freeze'].some(s=>a.statuses[s])) v*=1.5;
  if(name==='speed') { if(a.statuses.paralysis&&a.card.ability!=='quick-feet') v*=0.5; if((a.card.ability==='chlorophyll' && weather==='sun')||(a.card.ability==='swift-swim'&&weather==='rain')) v*=2; }
  if(name==='specialAttack'&&a.card.ability==='solar-power'&&weather==='sun')v*=1.5;
  if(a.expanded){
    const ability=a.card.ability;
    if(name==='attack'&&ability==='pure-power')v*=2;
    if(name==='attack'&&ability==='orichalcum-pulse'&&weather==='sun')v*=4/3;
    if(name==='specialAttack'&&a.field?.electric)v*=4/3;
    if(name==='specialAttack'&&a.field?.charged)v*=1.5;
    if(a.field?.ruins?.[name])v*=.75;
    if(name==='speed'&&ability==='quick-feet'&&majorStatuses.some(key=>a.statuses[key]))v*=1.5;
    if(name==='speed'&&ability==='unburden'&&(a.berry||a.sash))v*=2;
    if((name==='attack'||name==='speed')&&ability==='slow-start'&&tick<200)v*=.5;
    if((name==='attack'||name==='specialAttack')&&ability==='defeatist'&&a.hp*2<=a.maxHp)v*=.5;
    const tier=(tag:string)=>a.tiers?.[tag]||0, pick=(tag:string,one:number,two:number)=>tier(tag)?(tier(tag)>=2?two:one):0;
    let bonus=0;
    if(name==='specialDefense')bonus+=pick('ice',10,18);
    if(name==='specialAttack')bonus+=pick('psychic',8,14);
    if(name==='defense')bonus+=pick('rock',12,20);
    if(['defense','specialDefense'].includes(name)&&!a.moving&&tick-(a.stationarySince||0)>=40)bonus+=pick('ground',8,14);
    if(['attack','specialAttack'].includes(name)){
      if(a.rank===3||a.card.level>=65)bonus+=pick('dragon',10,18);
      if(a.item)bonus+=pick('artificial',5,8);
      if((a.fossilUntil||0)>tick)bonus+=a.fossilBoost||0;
    }
    v*=1+bonus/100;
    if(weather==='sand'&&name==='specialDefense'&&a.card.types.includes('rock'))v*=1.5;
    if(weather==='snow'&&name==='defense'&&a.card.types.includes('ice'))v*=1.5;
  }
  return v;
}
export function immunity(target:Actor,move:string,source?:Actor) {
  const m=effectiveMove(source,move).reference;
  const bypass=ignoresAbilities(source)&&m.category!=='status';
  if(m.category==='status'&&source?.team!==target.team){
    if(target.card.ability==='good-as-gold'&&!ignoresAbilities(source))return 'Good as Gold';
    if(source?.card.ability==='prankster'&&target.card.types.includes('dark'))return 'Dark type';
  }
  if(target.field?.priorityGuard&&source?.team!==target.team&&source&&releasePriority(source,move)>0)return 'Armor Tail';
  if(!bypass){
    if(m.type==='fire'&&target.card.ability==='well-baked-body')return 'Well-Baked Body';
    if(canonicalMove(move)==='spore'&&target.card.ability==='overcoat')return 'Overcoat';
    if(m.type==='water' && ['water-absorb','dry-skin'].includes(target.card.ability)) return 'Water Absorb';
    if(m.type==='ground'&&target.card.ability==='levitate')return 'Levitate';
    if(m.type==='grass'&&target.card.ability==='sap-sipper')return 'Sap Sipper';
    if(m.type==='electric' && target.card.ability==='volt-absorb') return 'Volt Absorb';
    if(m.type==='electric' && target.card.ability==='lightning-rod') return 'Lightning Rod';
    if(m.type==='electric' && target.card.ability==='motor-drive') return 'Motor Drive';
    if(m.type==='fire' && target.card.ability==='flash-fire') return 'Flash Fire';
    if(moveMap[move].sound&&target.card.ability==='soundproof')return 'Soundproof';
  }
  if(m.category==='status') return '';
  const chart=reference.typeEffectivenessPercent as Record<string,Record<string,number>>;
  if(!bypass&&target.card.ability==='wonder-guard'&&target.card.types.reduce((x,t)=>x*chart[m.type][t]/100,1)<=1)return 'Wonder Guard';
  return target.card.types.some(t=>chart[m.type][t]===0&&!(source?.card.ability==='scrappy'&&t==='ghost'&&['normal','fighting'].includes(m.type)))?'Type immunity':'';
}
export function damageFor(a:Actor,b:Actor,move:string,tick=0,weather='',fireBonus=1,critical=false):number {
  const m=effectiveMove(a,move); const ref=m.reference,power=variablePower(a,move);
  if(!power || immunity(b,move,a)) return 0;
  const physical=ref.category==='physical';
  const offense=stat(a,physical?'attack':'specialAttack',tick,weather,b.card.ability==='unaware'&&!ignoresAbilities(a)?'ignore':critical?'attacker':undefined),defense=Math.max(1,stat(b,m.defenseStat==='defense'||physical?'defense':'specialDefense',tick,weather,m.effects?.ignoreDefenseStages||a.card.ability==='unaware'?'ignore':critical?'defender':undefined));
  const core=Math.floor((Math.floor(2*a.card.level/5)+2)*power*offense/(50*defense))+2;
  const chart=reference.typeEffectivenessPercent as Record<string,Record<string,number>>;
  let multiplier=b.card.types.reduce((v,t)=>a.card.ability==='scrappy'&&t==='ghost'&&['normal','fighting'].includes(ref.type)?v:v*chart[ref.type][t]/100,1);
  const superEffective=multiplier>1;
  if(m!==moveMap[move])multiplier*=1.2;
  if((a.field?.dark&&ref.type==='dark')||(a.field?.fairy&&ref.type==='fairy'))multiplier*=a.field?.reverse?.75:4/3;
  multiplier*=teraStab(a.originalTypes||a.card.types,a.teraType,ref.type,a.card.ability==='adaptability');
  if(['sun','rain'].includes(weather) && ['fire','water'].includes(ref.type)) multiplier*=((weather==='sun')===(ref.type==='fire'))?1.5:0.5;
  if(a.hp*3<=a.maxHp && ((a.card.ability==='torrent'&&ref.type==='water')||(a.card.ability==='blaze'&&ref.type==='fire')||(a.card.ability==='overgrow'&&ref.type==='grass'))) multiplier*=1.5;
  if(a.hp*3<=a.maxHp&&a.card.ability==='swarm'&&ref.type==='bug')multiplier*=1.5;
  if(a.card.ability==='mega-launcher'&&['water-pulse','dark-pulse','dragon-pulse','aura-sphere','origin-pulse'].includes(m.canonicalName||move))multiplier*=1.5;
  if(a.card.ability==='sand-force'&&weather==='sand'&&['rock','ground','steel'].includes(ref.type))multiplier*=1.3;
  if(a.card.ability==='technician'&&power<=60)multiplier*=1.5;
  if(a.card.ability==='iron-fist'&&m.punch)multiplier*=1.2;
  if(a.card.ability==='punk-rock'&&m.sound)multiplier*=1.3;
  if(a.card.ability==='tough-claws'&&m.contact) multiplier*=1.3;
  if(a.field?.battery&&!physical)multiplier*=1.3;
  if(a.field?.powerSpot)multiplier*=1.3;
  if(a.card.ability==='transistor'&&ref.type==='electric')multiplier*=1.3;
  if(a.card.ability==='dragons-maw'&&ref.type==='dragon')multiplier*=1.5;
  if(a.card.ability==='steelworker'&&ref.type==='steel')multiplier*=1.5;
  if(a.card.ability==='water-bubble'&&ref.type==='water')multiplier*=2;
  if(b.card.ability==='prism-armor'&&superEffective)multiplier*=.75;
  if(b.card.ability==='shadow-shield'&&b.hp===b.maxHp)multiplier*=.5;
  if(a.flash&&ref.type==='fire') multiplier*=1.5;
  if(a.card.ability==='strong-jaw'&&(m.bite||['bite','fire-fang'].includes(move)))multiplier*=1.5;
  if(!ignoresAbilities(a)){
    if(b.card.ability==='fur-coat'&&physical)multiplier*=.5;
    if(b.card.ability==='fluffy'){if(m.contact)multiplier*=.5;if(ref.type==='fire')multiplier*=2;}
    if(['heatproof','water-bubble'].includes(b.card.ability)&&ref.type==='fire')multiplier*=.5;
    if(b.card.ability==='thick-fat'&&['fire','ice'].includes(ref.type)) multiplier*=0.5;
    if(b.card.ability==='punk-rock'&&m.sound)multiplier*=0.5;
    if(b.card.ability==='solid-rock'&&superEffective)multiplier*=0.75;
    if(b.card.ability==='dry-skin'&&ref.type==='fire')multiplier*=1.25;
    if(b.card.ability==='multiscale'&&b.hp===b.maxHp)multiplier*=0.5;
  }
  if(b.expanded&&!ignoresAbilities(a)){
    if(b.card.ability==='telepathy'&&m.maxTargets>1)multiplier*=.75;
    if(b.card.ability==='suction-cups'&&!b.moving&&tick-(b.stationarySince||0)>=40)multiplier*=.9;
  }
  if(physical&&b.tiers?.fighting)multiplier*=b.tiers.fighting>=2?0.86:0.92;
  if(critical)multiplier*=1.5;
  if((b.protectedUntil||0)>tick&&!(m.contact&&a.card.ability==='unseen-fist')){if(!m.zMove)return 0;multiplier*=0.25;}
  if((a.item==='magnet'&&ref.type==='electric')||(a.item==='charcoal'&&ref.type==='fire')||(a.item==='mystic-water'&&ref.type==='water')) multiplier*=1.2;
  if(physical&&a.statuses.burn&&a.card.ability!=='guts') multiplier*=0.5;
  multiplier*=fireBonus*overtimeDamage(tick,!!a.expanded);
  return Math.max(1,Math.floor(core*multiplier+1e-9));
}
const adjacentTiles=Array.from({length:64},(_,pos)=>neighbors(pos));
const tileDistances=adjacentTiles.map((_,i)=>adjacentTiles.map((_,j)=>distance(i,j)));

export class Battle {
  private fields=false;
  input:BattleInput; actors:Actor[]; tick=0; events:BattleEvent[]=[]; frames:Frame[]=[]; weather=''; weatherUntil=0; terrain=''; terrainUntil=0; ended=false; winner:number|null=null;
  teamAlliances:ReturnType<typeof alliances>[]; initiative:number[];
  packetLoss=new Map<Packet,number>();
  constructor(input:BattleInput,private options:{captureFrames?:boolean}={}) {
    this.input=structuredClone(input);
    const expanded=isExpansion(input.preset);
    if(input.powers&&!expanded)throw Error('Power paths require expansion rules.');
    if(input.powers&&input.megas?.some(x=>x!==undefined))throw Error('Choose one power path, not a second legacy Mega.');
    input.powers?.forEach((p,t)=>{if(p)validatePower(p,input.teams[t],input.preset);});
    const tagTeams=input.teams.map(units=>units.map(u=>expanded?{...u,contentVersion:'national-v0.6' as const}:u));
    this.teamAlliances=tagTeams.map(alliances);
    this.actors=input.teams.flatMap((units,team)=>units.map(u=>{
      const power=input.powers?.[team],selected=power&&power.kind!=='none'&&power.unitId===u.id;
      const card=cardFor(u,input.preset,selected&&power.kind==='mega'?power.formId:input.megas?.[team]===u.id);
      const originalTypes=[...card.types];if(selected&&power.kind==='tera')card.types=[power.typeId];
      const tags=tagsFor(tagTeams[team].find(x=>x.id===u.id)!);
      return {...structuredClone(u),...(expanded?{contentVersion:'national-v0.6',expanded:true,originalTypes,tiers:Object.fromEntries(tags.map(tag=>[tag,this.teamAlliances[team][tag]?.tier||0])),teraType:selected&&power.kind==='tera'?power.typeId:undefined,zMove:selected&&power.kind==='z'?zMoveFor(power.moveId):undefined,controls:[],skin:{},stationarySince:0}:{}),team,card,hp:card.battleStats.hp,maxHp:card.battleStats.hp,energy:10,shields:[],statuses:{},stages:{},serial:0,ready:1,nextRepeat:1,nextSignature:1,flash:false,sash:false,berry:false,flinches:[],helmet:{},ranger:false,damage:0,healing:0} as Actor;
    }));
    if(new Set(this.actors.map(a=>a.id)).size!==this.actors.length) throw Error('Battle entity IDs must be unique.');
    this.initiative=[...this.actors].sort((a,b)=>hash(`${input.seed}|${input.id}|initiative|${a.id}`).localeCompare(hash(`${input.seed}|${input.id}|initiative|${b.id}`))||a.id-b.id).map(a=>a.id);
    for(let team=0;team<2;team++) {
      const units=this.actors.filter(a=>a.team===team),al=this.teamAlliances[team];
      const trainer=input.trainers?.[team];
      const ace=units.find(a=>a.id===input.aces?.[team])||[...units].sort((a,b)=>b.rank-a.rank||familyMap[b.family].cost-familyMap[a.family].cost||a.id-b.id)[0];
      for(const a of units) {
        if(al.electric.tier&&tagsFor(a).includes('electric')) a.energy+=expanded&&al.electric.tier>=2?30:15;
        if(trainer==='ace'&&a===ace) a.energy+=10;
        a.energy=Math.min(a.energy,this.signature(a).energyCost-1);
        if(a.tiers?.steel)this.shield(a,'steel',a.tiers.steel>=2?0.14:0.08,120);
        if(a.tiers?.artificial&&a.item)this.shield(a,'artificial',a.tiers.artificial>=2?0.08:0.05,120);
        if(a.teraType)this.event('power',a,undefined,undefined,`${a.teraType} Tera`);
        if(al.guardian.tier&&tagsFor(a).includes('guardian')) {
          this.shield(a,'guardian',al.guardian.tier===2?0.14:0.08,120);
          const neighbor=units.filter(b=>!tagsFor(b).includes('guardian')&&distance(a.pos!,b.pos!)===1).sort((a,b)=>a.id-b.id)[0];
          if(neighbor) this.shield(neighbor,'guardian',al.guardian.tier===2?0.14:0.08,120);
        }
        if(a.card.species.includes('-mega')) this.event('mega',a,undefined,undefined,'Mega Evolution');
      }
      if(trainer==='breeder') [...units].sort((a,b)=>a.maxHp-b.maxHp||a.id-b.id).slice(0,2).forEach(a=>this.shield(a,'breeder',0.05,120));
      if(trainer==='ranger') [...units].sort((a,b)=>(team===0?b.pos!-a.pos!:a.pos!-b.pos!)||a.id-b.id).slice(0,2).forEach(a=>a.ranger=true);
    }
    if(expanded){openingAbilities(this);updateEnvironmentalAbilities(this);this.fields=hasFieldAbilities(this.actors);if(this.fields)updateFields(this);}
    this.capture(); this.checkEnd();
  }
  event(kind:string,a:Actor,target?:Actor,amount?:number,text?:string,move?:string) { this.events.push({tick:this.tick,kind,actor:a.id,target:target?.id,amount,text,move}); }
  signature(a:Actor){return moveMap[a.zMove&&!a.zUsed?a.zMove:a.card.signatureMove];}
  shield(a:Actor,id:string,fraction:number,duration:number) {
    const hp=Math.floor(a.maxHp*fraction),old=a.shields.find(s=>s.id===id);
    const gained=hp-(old?.hp||0);
    if(a.expanded&&gained>0)this.event('shield',a,undefined,gained,id);
    if(old) {old.hp=Math.max(hp,old.hp);old.expires=this.tick+duration;} else a.shields.push({id,hp,expires:this.tick+duration});
  }
  heal(a:Actor,value:number,source?:Actor) { if(a.hp<=0) return; const amount=Math.min(a.maxHp-a.hp,Math.floor(value*overtimeRecovery(this.tick,!!a.expanded))); a.hp+=amount;if(amount>0){if(source)source.healing+=amount;this.event('heal',source||a,a,amount);} }
  chance(a:Actor,target:Actor,serial:number,channel:string,bp:number) { return roll(`${this.input.seed}|${this.input.id}|${this.tick}|${a.id}|${serial}|${target.id}|${channel}`)<bp; }
  interval(a:Actor) {
    const tier=this.teamAlliances[a.team].striker.tier,bonus=tagsFor(a).includes('striker')&&tier?1+tier*0.1:1;
    return Math.max(12,Math.ceil(4000/(50+stat(a,'speed',this.tick,battleWeather(this))*bonus)));
  }
  status(a:Actor,name:string,source:Actor,serial:number,reflected=false) {
    if(a.hp<=0) return;
    if(a.card.ability==='comatose'&&majorStatuses.includes(name))return;
    if(a.field?.flower&&a.card.types.includes('grass')&&source.team!==a.team&&!ignoresAbilities(source)&&majorStatuses.includes(name))return;
    if(!ignoresAbilities(source)&&((name==='sleep'&&['insomnia','vital-spirit'].includes(a.card.ability))||(name==='paralysis'&&a.card.ability==='limber')))return;
    if(!ignoresAbilities(source)){
      if(name==='burn'&&['thermal-exchange','water-bubble','water-veil'].includes(a.card.ability))return;
      if(name==='sleep'&&a.field?.sleepGuard)return;
      if((name==='poison'||name==='toxic')&&a.card.ability==='immunity')return;
    }
    if(a.card.ability==='leaf-guard'&&!ignoresAbilities(source)&&battleWeather(this)==='sun'&&majorStatuses.includes(name))return;
    if(name==='confusion'&&a.card.ability==='own-tempo'&&!ignoresAbilities(source))return;
    if(name==='flinch'&&a.card.ability==='inner-focus'&&!ignoresAbilities(source))return;
    if((a.protectedUntil||0)>this.tick&&source.team!==a.team)return;
    if(grounded(a)&&((this.terrain==='electric'&&name==='sleep')||(this.terrain==='misty'&&majorStatuses.includes(name))))return;
    const major=['burn','paralysis','poison','toxic','sleep','freeze'];
    if((name==='burn'&&a.card.types.includes('fire'))||(name==='paralysis'&&a.card.types.includes('electric'))||(name==='leech-seed'&&a.card.types.includes('grass'))||(name==='freeze'&&a.card.types.includes('ice'))||(['poison','toxic'].includes(name)&&source.card.ability!=='corrosion'&&a.card.types.some(t=>['poison','steel'].includes(t)))) return;
    if(!a.expanded&&['poison','toxic','sleep','freeze'].includes(name))return;
    if(major.includes(name)&&Object.keys(a.statuses).some(s=>major.includes(s)&&s!==name)) return;
    if(a.expanded&&a.card.ability==='natural-cure'&&!a.cureUsed&&major.includes(name)&&!ignoresAbilities(source)){
      a.cureUsed=true;this.event('cleanse',a,undefined,undefined,'Natural Cure');return;
    }
    if(name==='flinch') {
      if(a.flinches.at(-1)===this.tick) return;
      a.flinches=a.flinches.filter(t=>t>this.tick-100);const duration=[12,6,3][Math.min(2,a.flinches.length)];a.flinches.push(this.tick);
      a.ready=Math.max(a.ready,this.tick+duration);a.action=undefined; a.statuses.flinch={expires:a.ready};
      if(a.card.ability==='steadfast')changeStage(this,a,a,'speed',1);
    } else {
      const durations:Record<string,number>={burn:120,paralysis:80,confusion:60,'leech-seed':120,poison:160,toxic:160,sleep:40,freeze:30,trapped:120};
      const old=a.statuses[name];
      if(name==='leech-seed'&&old&&old.owner!==source.id) return;
      let duration=durations[name];if(!duration)return;if(name==='sleep'&&a.card.ability==='early-bird')duration*=.5;
      if(major.includes(name)&&a.tiers?.fairy)duration*=a.tiers.fairy>=2?0.65:0.8;
      if(name==='confusion'&&source.tiers?.ghost)duration*=source.tiers.ghost>=2?1.25:1.15;
      if(['sleep','freeze'].includes(name)){
        if((a.controlImmuneUntil||0)>this.tick)return;
        a.controls=(a.controls||[]).filter(t=>t>this.tick-100);if(a.controls.length>=3)return;
        duration*=1/(2**a.controls.length);a.controls.push(this.tick);a.action=undefined;
      }
      const poisonTier=source.tiers?.poison||0;
      a.statuses[name]={expires:this.tick+Math.max(1,Math.ceil(duration)),next:old?.next??(name==='burn'?this.tick+60:['leech-seed','poison','toxic','trapped'].includes(name)?this.tick+40:undefined),owner:source.id,pulses:old?.pulses,potency:old?.potency??(poisonTier>=2?1.2:poisonTier?1.1:1)};
    }
    this.event('status',source,a,undefined,name);
    if(!reflected&&a.card.ability==='synchronize'&&source.team!==a.team&&['burn','paralysis','poison','toxic'].includes(name))this.status(source,name,a,serial,true);
  }
  // One breadth-first traversal per decision, shared across every potential target.
  // Stop as soon as the first reachable tile is found, preserving neighbor order.
  private readonly queue=new Uint8Array(64);
  private readonly parent=new Int8Array(64);
  private readonly depth=new Uint8Array(64);
  private readonly firstStep=new Uint8Array(64);
  private frontier=0;
  private visited=0;
  private beginSearch(a:Actor){
    this.parent.fill(-1);
    for(const other of this.actors)if(other!==a&&other.hp>0){
      this.parent[other.pos!]=-2;
      if(other.moving)this.parent[other.moving.to]=-2;
    }
    const start=a.pos!;
    this.queue[0]=start;this.parent[start]=start;this.depth[start]=0;
    this.frontier=0;this.visited=1;
  }
  private endpoint(target:Actor,range:number){
    const distances=tileDistances[target.pos!];
    for(let i=0;i<this.visited;i++)if(distances[this.queue[i]]<=range)return this.queue[i];
    while(this.frontier<this.visited){
      const tile=this.queue[this.frontier++];
      let hit=-1;
      for(const next of adjacentTiles[tile]){
        if(this.parent[next]!==-1)continue;
        this.queue[this.visited++]=next;this.parent[next]=tile;
        this.depth[next]=this.depth[tile]+1;
        this.firstStep[next]=this.depth[tile]?this.firstStep[tile]:next;
        if(hit===-1&&distances[next]<=range)hit=next;
      }
      if(hit>=0)return hit;
    }
    return -1;
  }
  path(a:Actor,target:Actor,range:number):number[]|null {
    this.beginSearch(a);
    let tile=this.endpoint(target,range);
    if(tile<0)return null;
    const steps:number[]=[];
    while(tile!==a.pos){steps.push(tile);tile=this.parent[tile];}
    return steps.reverse();
  }
  targets(a:Actor,move:string,center:number):Actor[] {
    const m=moveMap[move],enemies=this.actors.filter(b=>b.team!==a.team&&b.hp>0);
    if(['weather','terrain','self'].includes(m.shape))return [];
    if(m.shape==='ally-field')return this.actors.filter(b=>b.team===a.team&&b.hp>0);
    if(m.shape==='single') return enemies.filter(b=>b.id===a.action?.target&&distance(a.pos!,b.pos!)<=(m.range||0));
    const origin=m.shape==='self-diamond'?a.pos!:m.shape==='nearest-distinct'?a.pos!:center;
    const radius=m.shape==='nearest-distinct'?(m.range||0):m.radius;
    return enemies.filter(b=>distance(origin,b.pos!)<=radius).sort((x,y)=>distance(origin,x.pos!)-distance(origin,y.pos!)||x.id-y.id).slice(0,m.maxTargets);
  }
  applyPackets(packets:Packet[]):Hit[] {
    this.packetLoss=new Map();
    const hits:Hit[]=[];
    for(const target of this.actors) {
      const incoming=packets.filter(p=>p.target===target).sort((a,b)=>a.actor.id-b.actor.id||a.serial-b.serial);
      if(!incoming.length||target.hp<=0) continue;
      const prior=target.hp;let total=0,nonDirect=false,bypassSturdy=false;const parts:{p:Packet;shield:number;hp:number}[]=[];
      for(const p of incoming) {
        let damage=p.kind!=='direct'&&!(p.kind==='self'&&!p.move)&&target.card.ability==='magic-guard'?0:p.amount,absorbed=0;
        target.shields.sort((a,b)=>a.expires-b.expires||a.id.localeCompare(b.id));
        for(const shield of target.shields){const take=Math.min(shield.hp,damage);shield.hp-=take;damage-=take;absorbed+=take;}
        if(damage>0&&p.kind!=='direct') nonDirect=true;
        if(damage>0&&p.kind==='direct'&&ignoresAbilities(p.actor))bypassSturdy=true;
        total+=damage;parts.push({p,shield:absorbed,hp:damage});
      }
      let lost=Math.min(prior,total);
      if(total>=prior&&prior===target.maxHp&&!nonDirect&&((target.card.ability==='sturdy'&&!bypassSturdy)||(target.item==='focus-sash'&&!target.sash))) {
        lost=prior-1;if(target.card.ability!=='sturdy'||bypassSturdy)target.sash=true;
        this.event('ability',target,undefined,undefined,target.card.ability==='sturdy'&&!bypassSturdy?'Sturdy':'Focus Sash');
      }
      target.hp-=lost;let attributable=lost;
      for(const {p,shield,hp} of parts){const actual=Math.min(hp,attributable);attributable-=actual;this.packetLoss.set(p,actual);if(p.actor!==target)p.actor.damage+=actual+shield;
        if(actual>0&&p.kind==='direct'&&p.move&&p.actor.team!==target.team){target.illusionSpecies=undefined;target.lastDamage??={};const category=moveMap[p.move].reference.category;if(category==='physical'||category==='special')target.lastDamage[category]={amount:actual,tick:this.tick,source:p.actor.id};}
        if(p.move&&p.kind==='direct') hits.push({actor:p.actor,target,move:p.move,serial:p.serial,amount:actual+shield,hpDamage:actual});
        if(actual+shield>0)this.event(p.kind==='self'?'confusion-hit':'damage',p.actor,target,actual+shield,undefined,p.move);
      }
      if(target.hp===0){target.deadAt=this.tick;target.action=undefined;target.moving=undefined;this.event('faint',target);const finisher=parts.find(x=>x.p.kind==='direct'&&x.p.actor.team!==target.team&&(this.packetLoss.get(x.p)||0)>0)?.p.actor;if(!target.summon&&!finisher?.summon&&finisher&&['moxie','chilling-neigh','grim-neigh'].includes(finisher.card.ability)&&finisher.hp>0)changeStage(this,finisher,finisher,finisher.card.ability==='grim-neigh'?'specialAttack':'attack',1);if(!target.summon)for(const other of this.actors)if(other.hp>0&&other.card.ability==='soul-heart')changeStage(this,other,other,'specialAttack',1);if(!target.summon&&finisher&&!finisher.summon&&finisher.hp>0)afterDirectKnockout(this,finisher);}
      if(target.hp>0&&lost>0){
        if(target.statuses.sleep&&parts.some(p=>p.p.kind==='direct'&&p.hp>0)){delete target.statuses.sleep;target.controlImmuneUntil=this.tick+20;}
        if(target.statuses.freeze&&parts.some(p=>p.p.kind==='direct'&&p.hp>0&&p.p.move&&moveMap[p.p.move]?.reference.type==='fire')){delete target.statuses.freeze;target.controlImmuneUntil=this.tick+20;}
        const tier=target.tiers?.fossil||0;
        if(tier&&!target.fossilUsed&&target.hp*3<=target.maxHp){target.fossilUsed=true;target.fossilUntil=this.tick+120;target.fossilBoost=[10,15,20][tier-1];this.shield(target,'fossil',[.15,.25,.35][tier-1],120);this.event('ability',target,undefined,undefined,'Ancient Resolve');}
      }
    }
    return hits;
  }
  canEat(a:Actor){return !this.actors.some(other=>other.team!==a.team&&other.hp>0&&other.card.ability==='unnerve');}
  eatBerry(a:Actor){this.heal(a,a.maxHp/4,a);if(a.card.ability==='cheek-pouch')this.heal(a,a.maxHp/3,a);}
  berry(a:Actor) {if(a.hp>0&&a.item==='sitrus-berry'&&!a.berry&&a.hp<=a.maxHp*(a.expanded&&a.card.ability==='gluttony'?.75:.5)&&this.canEat(a)){a.berry=true;this.eatBerry(a);this.event('ability',a,undefined,undefined,'Sitrus Berry');}}
  checkEnd() {const alive=[0,1].map(team=>this.actors.some(a=>a.team===team&&a.hp>0&&!a.summon));if(!alive[0]||!alive[1]||this.tick>=(isExpansion(this.input.preset)?standardTimeoutTick:700)){this.ended=true;this.winner=alive[0]===alive[1]?null:alive[0]?0:1;}}
  step() {
    if(this.ended)return;
    this.tick++;
    if(this.tick>=(isExpansion(this.input.preset)?standardTimeoutTick:700)){this.checkEnd();this.capture();return;}
    if(this.tick===overtimeTick&&isExpansion(this.input.preset)&&this.actors[0])this.event('overtime',this.actors[0],undefined,undefined,'Overtime · 4× speed');
    if(this.weatherUntil<=this.tick)this.weather='';
    if(this.terrainUntil<=this.tick)this.terrain='';
    expireSummons(this);updateEnvironmentalAbilities(this);
    if(this.fields)updateFields(this);
    const weather=battleWeather(this);
    const summonRequests:{owner:Actor;serial:number}[]=[];
    const packets:Packet[]=[], heals:{a:Actor;value:number;source?:Actor}[]=[], statusEffects:{a:Actor;name:string;source:Actor;serial:number}[]=[], weatherCasts:{a:Actor;name:string;serial:number}[]=[], repeats=new Set<number>(),cleanses=new Set<Actor>(),terrainCasts:{a:Actor;name:string;serial:number}[]=[],flashActivations=new Set<Actor>();
    const packet=(a:Actor,b:Actor,amount:number,kind:Packet['kind'],serial:number,move?:string)=>packets.push({actor:a,target:b,amount,kind,move,serial,key:`${a.id}|${serial}|${b.id}`});
    for(const a of this.actors.filter(a=>a.hp>0)) {
      if(a.expanded&&a.card.ability==='honey-gather'&&this.tick%100===0){
        const ally=honeyTarget(this,a);
        if(ally){heals.push({a:ally,value:ally.maxHp*.08,source:a});this.event('ability',a,ally,undefined,'Honey Gather');}
      }
      if(this.tick%40===0&&a.card.ability==='bad-dreams')for(const foe of this.actors){
        if(foe.team!==a.team&&foe.hp>0&&(foe.statuses.sleep||foe.card.ability==='comatose'))packet(a,foe,Math.floor(foe.maxHp/8),'residual',-this.tick,'bad-dreams');
      }
      if(this.tick%40===0&&a.card.ability==='healer')for(const ally of this.actors){
        if(ally.team===a.team&&ally!==a&&ally.hp>0&&distance(a.pos!,ally.pos!)===1&&majorStatuses.some(key=>ally.statuses[key])&&this.chance(a,ally,this.tick,'healer',3000)){
          for(const key of majorStatuses)delete ally.statuses[key];
          this.event('cleanse',a,ally,undefined,'Healer');
        }
      }
      if(weather==='rain'&&a.card.ability==='hydration'&&this.tick%40===0)for(const status of majorStatuses)if(a.statuses[status]){
        delete a.statuses[status];this.event('cleanse',a,undefined,undefined,'Hydration');
      }
      a.shields=a.shields.filter(s=>s.expires>this.tick&&s.hp>0);
      for(const [key,value]of Object.entries(a.stages))if(value.expires<=this.tick)delete a.stages[key];
      for(const [name,s] of Object.entries(a.statuses)) {
        const source=this.actors.find(b=>b.id===s.owner);
        if(name==='leech-seed'&&(!source||source.hp<=0)){delete a.statuses[name];continue;}
        if(s.next===this.tick&&this.tick<=s.expires) { s.pulses=(s.pulses||0)+1;const fraction=name==='toxic'?Math.min(4,s.pulses)/32:name==='burn'&&a.card.ability==='heatproof'?1/32:name==='poison'||name==='burn'?1/16:1/8;const value=Math.floor(a.maxHp*fraction*(['poison','toxic'].includes(name)?s.potency||1:1)*(this.tick>=500?1.5:1));if(['poison','toxic'].includes(name)&&a.card.ability==='poison-heal')heals.push({a,value:a.maxHp/8,source:a});else packet(source||a,a,value,'residual',-this.tick,name); s.next+=name==='burn'?60:40; }
        if(s.expires<=this.tick){delete a.statuses[name];if(['sleep','freeze'].includes(name))a.controlImmuneUntil=this.tick+20;}
      }
      if(a.expanded&&a.card.ability==='shed-skin'&&this.tick%60===0&&this.chance(a,a,-this.tick,'shed-skin',3300))for(const name of majorStatuses)delete a.statuses[name];
      if(a.expanded&&a.card.ability==='speed-boost'&&this.tick%100===0)changeStage(this,a,a,'speed',1,700);
      if(a.expanded&&a.card.ability==='dry-skin'&&this.tick%40===0){if(weather==='sun')packet(a,a,Math.floor(a.maxHp/8),'residual',-this.tick,'dry-skin');if(weather==='rain')heals.push({a,value:a.maxHp/8,source:a});}
      if(this.terrain==='grassy'&&grounded(a)&&this.tick%40===0)heals.push({a,value:a.maxHp/32});
      if(a.moving&&a.moving.end<=this.tick){a.pos=a.moving.to;a.moving=undefined;}
      if(a.expanded&&weather==='sand'&&this.tick%40===0&&!['sand-force','sand-veil','overcoat'].includes(a.card.ability)&&!a.card.types.some(t=>['rock','ground','steel'].includes(t)))packet(a,a,Math.floor(a.maxHp/32*(this.tick>=500?1.5:1)),'residual',-this.tick,'sand');
      if(a.card.ability==='solar-power'&&weather==='sun'&&this.tick%20===0)packet(a,a,Math.floor(a.maxHp/32*(this.tick>=500?1.5:1)),'residual',-this.tick,'solar-power');
      if(a.card.ability==='rain-dish'&&weather==='rain'&&this.tick%20===0)heals.push({a,value:a.maxHp/32,source:a});
    }
    for(const a of this.actors.filter(a=>a.hp>0&&a.action?.release===this.tick).sort((a,b)=>a.expanded?releasePriority(b,b.action!.move)-releasePriority(a,a.action!.move)||a.id-b.id:0)) {
      const action=a.action!,name=action.move;
      if(name==='confusion-self') {const core=Math.floor((Math.floor(2*a.card.level/5)+2)*40*stat(a,'attack')/(50*Math.max(1,stat(a,'defense'))))+2;packet(a,a,Math.max(1,Math.floor(core*(a.statuses.burn&&a.card.ability!=='guts'?0.5:1)*(this.tick>=500?1.5:1))),'self',action.serial);a.action=undefined;continue;}
      const move=effectiveMove(a,name);this.event('release',a,undefined,undefined,undefined,name);
      if(move.shape==='weather')weatherCasts.push({a,name:move.effects?.weatherId?['','sun','rain','sand','snow'][move.effects.weatherId]:name==='sunny-day'?'sun':'rain',serial:action.serial});
      if(move.effects?.summon)summonRequests.push({owner:a,serial:action.serial});
      if(name==='protect'){a.protectedUntil=this.tick+20;this.event('protection',a,undefined,undefined,'Protect');}
      if(move.shape==='terrain')terrainCasts.push({a,name:name.replace('-terrain',''),serial:action.serial});
      const releaseTargets=this.targets(a,name,action.center);soundPulse(this,a,name,releaseTargets);
      if(a.expanded&&move.shape==='single'&&!releaseTargets.length)this.event('miss',a,this.actors.find(t=>t.id===action.target),undefined,'Target lost',name);
      for(const b of releaseTargets) {
        if(!this.chance(a,b,action.serial,'accuracy',a.expanded?accuracy(this,a,b,name):(move.reference.accuracy??100)*100)){this.event('miss',a,b,undefined,'Miss',name);continue;}
        const immune=immunity(b,name,a);
        if(immune){this.event('immune',a,b,undefined,immune,name);if(immune.includes('Absorb'))heals.push({a:b,value:b.maxHp/4});if(immune==='Well-Baked Body')changeStage(this,b,b,'defense',2);if(immune==='Sap Sipper')changeStage(this,b,b,'attack',1);if(immune==='Motor Drive')changeStage(this,b,b,'speed',1);if(immune==='Flash Fire')flashActivations.add(b);if(immune==='Lightning Rod')b.stages.specialAttack={value:Math.min(6,(b.stages.specialAttack?.value||0)+1),expires:this.tick+100};continue;}
        if(name==='heal-bell'){cleanses.add(b);continue;}
        if(move.reference.category==='status'){
          if(canonicalMove(name)==='spore'&&b.card.types.includes('grass')){this.event('immune',a,b,undefined,'Powder immunity',name);continue;}
          statusEffects.push({a:b,name:move.effects?.directStatus===2?'sleep':name==='will-o-wisp'?'burn':'leech-seed',source:a,serial:action.serial});
        }
        else {const fireTier=this.teamAlliances[a.team].fire.tier;let bonus=fireTier&&tagsFor(a).includes('fire')?1+Math.min(5,Math.floor(this.tick/100))*(a.expanded&&fireTier>=2?.07:.04):1;
          if(a.tiers?.bug&&move.role==='repeat'&&this.actors.some(other=>other.team===a.team&&other.hp>0&&other.family!==a.family&&other.tiers?.bug&&distance(other.pos!,a.pos!)<=2))bonus*=a.tiers.bug>=2?1.14:1.08;
          const crit=!!a.expanded&&(ignoresAbilities(a)||!['battle-armor','shell-armor'].includes(b.card.ability))&&this.chance(a,b,action.serial,'crit',criticalChance(a,name));
          if(crit)this.event('critical',a,b,undefined,'Critical hit',name);
          if(this.terrain==='misty'&&grounded(b)&&move.reference.type==='dragon')bonus*=.5;
          if(grounded(a)&&((this.terrain==='electric'&&move.reference.type==='electric')||(this.terrain==='grassy'&&move.reference.type==='grass')||(this.terrain==='psychic'&&move.reference.type==='psychic')))bonus*=1.3;
          if(this.terrain==='psychic'&&grounded(b)&&releasePriority(a,name)>0){this.event('immune',a,b,undefined,'Psychic Terrain',name);continue;}
          let amount=damageFor(a,b,name,this.tick,weather,bonus,crit);
          if(move.variable==='reflection'){const previous=b.id===a.lastDamage?.[canonicalMove(name)==='counter'?'physical':'special']?.source?a.lastDamage?.[canonicalMove(name)==='counter'?'physical':'special']:undefined;amount=previous&&previous.tick>=this.tick-100?previous.amount*2:0;if((b.protectedUntil||0)>this.tick)amount=0;if(immunity(b,name,a))amount=0;if(amount>0&&a.lastDamage)delete a.lastDamage[canonicalMove(name)==='counter'?'physical':'special'];}
          for(let hit=0;hit<(move.effects?.hitCount||1);hit++)packet(a,b,amount,'direct',action.serial,name);}
      }
      a.action=undefined;
    }
    // Attribute seed healing from actual HP loss, including shield absorption and survival.
    const hits=this.applyPackets(packets);
    for(const p of packets.filter(p=>p.move==='leech-seed')) {
      heals.push({a:p.actor,value:this.packetLoss.get(p)||0,source:p.actor});
    }
    const secondary:Packet[]=[];
    for(const hit of hits) {
      const {actor:a,target:b,move:moveId,serial}=hit,m=moveMap[moveId],name=canonicalMove(moveId);
      if(hit.amount<=0)continue;
      onDefenderHit(this,a,b,m);
      if(a.expanded&&b.hp>0&&!m.zMove){
        if(a.tiers?.poison&&!a.venomUsed&&m.role==='repeat'){
          a.venomUsed=true;
          statusEffects.push({a:b,name:'poison',source:a,serial});
        }
        if(a.tiers?.ghost&&!a.hauntUsed&&m.role==='signature'){
          a.hauntUsed=true;changeStage(this,a,b,'specialDefense',-1);
        }
      }
      const hitting=effectiveMove(a,moveId).reference;
      switch(b.card.ability){
       case 'color-change':if(!b.teraType&&b.hp>0&&!b.card.types.includes(hitting.type)){b.card.types=[hitting.type];b.originalTypes=[hitting.type];this.event('ability',b,undefined,undefined,'Color Change · '+hitting.type);}break;
       case 'weak-armor':if(hitting.category==='physical'){changeStage(this,b,b,'defense',-1);changeStage(this,b,b,'speed',2);}break;
       case 'justified':if(hitting.type==='dark')changeStage(this,b,b,'attack',1);break;
       case 'rattled':if(['dark','bug','ghost'].includes(hitting.type))changeStage(this,b,b,'speed',1);break;
       case 'water-compaction':if(hitting.type==='water')changeStage(this,b,b,'defense',2);break;
       case 'thermal-exchange':if(hitting.type==='fire')changeStage(this,b,b,'attack',1);break;
       case 'seed-sower':terrainCasts.push({a:b,name:'grassy',serial});break;
      }
      if(m.role==='repeat')repeats.add(a.id);
      if(['absorb','mega-drain'].includes(name))heals.push({a,value:hit.hpDamage/2,source:a});
      if(name==='flare-blitz'&&hit.hpDamage&&a.card.ability!=='rock-head')secondary.push({actor:a,target:a,amount:Math.floor(hit.hpDamage/3*(this.tick>=500?1.5:1)),kind:'self',move:a.expanded?moveId:undefined,serial,key:''});
      const effect=(status:string,bp:number)=>{if(b.card.ability==='shield-dust'&&!ignoresAbilities(a))return;if(this.chance(a,b,serial,status,Math.min(10000,bp*(a.card.ability==='serene-grace'?2:1))))statusEffects.push({a:b,name:status,source:a,serial});};
      if(['ember','flamethrower','fire-fang','flare-blitz'].includes(name))effect('burn',1000);
      if(['thunder-shock','thunderbolt'].includes(name))effect('paralysis',1000);
      if(['discharge','body-slam'].includes(name))effect('paralysis',3000);
      if(name==='water-pulse')effect('confusion',2000);
      if(a.card.ability==='stench'&&!['rock-slide','fire-fang'].includes(name)&&!m.effects?.flinch&&!m.effects?.flinch_chance&&this.chance(a,b,serial,'stench',1000))statusEffects.push({a:b,name:'flinch',source:a,serial});
      if(a.card.ability==='toxic-chain'&&this.chance(a,b,serial,'toxic-chain',3000))statusEffects.push({a:b,name:'toxic',source:a,serial});
      if(name==='rock-slide')effect('flinch',3000);
      if(name==='fire-fang')effect('flinch',1000);
      if(m.effects?.flinch)effect('flinch',m.effects.flinch*100);
      if(m.effects?.['all-stats']&&a.hp>0&&this.chance(a,b,serial,'all-stats',m.effects['all-stats']*100))for(const key of ['attack','defense','specialAttack','specialDefense','speed'])a.stages[key]={value:Math.min(6,(a.stages[key]?.value||0)+1),expires:this.tick+100};
      if(m.effects?.statChance&&b.hp>0&&this.chance(a,b,serial,'stat-drop',m.effects.statChance*100))for(const key of ['attack','defense','specialAttack','specialDefense','speed'])if(m.effects[key])changeStage(this,a,b,key,m.effects[key]);
      if((name==='rock-smash'||name==='bubble-beam')&&b.hp>0&&this.chance(a,b,serial,'stat-drop',name==='rock-smash'?5000:1000)) {const key=name==='rock-smash'?'defense':'speed';if(a.expanded)changeStage(this,a,b,key,-1);else b.stages[key]={value:Math.max(-6,(b.stages[key]?.value||0)-1),expires:this.tick+this.stageDuration(a,b)};}
      if(m.effects?.meta_ailment_id){const names:Record<number,string>={1:'paralysis',2:'sleep',3:'freeze',4:'burn',5:'poison',6:'confusion',8:'trapped'};if(m.effects.meta_ailment_id===-1){const status=['burn','paralysis','freeze'][roll(`${this.input.seed}|${a.id}|${serial}|${b.id}|tri-attack`,3)];effect(status,(m.effects.ailment_chance||0)*100);}else if(names[m.effects.meta_ailment_id])effect(names[m.effects.meta_ailment_id],(m.effects.ailment_chance||0)*100);}
      if(m.effects?.flinch_chance)effect('flinch',m.effects.flinch_chance*100);
      if(m.effects?.drain&&hit.hpDamage){if(m.effects.drain>0)heals.push({a,value:hit.hpDamage*m.effects.drain/100,source:a});else if(a.card.ability!=='rock-head')secondary.push({actor:a,target:a,amount:Math.floor(hit.hpDamage*-m.effects.drain/100*(this.tick>=500?1.5:1)),kind:'self',move:moveId,serial,key:''});}
      if(m.effects?.stat_chance&&this.chance(a,b,serial,'source-stat-effect',Math.min(10000,m.effects.stat_chance*100*(a.card.ability==='serene-grace'?2:1))))for(const key of ['attack','defense','specialAttack','specialDefense','speed','accuracy','evasion']){const delta=m.effects[key],self=!!m.effects.selfStats||delta>0;if(delta&&(self||b.card.ability!=='shield-dust'||ignoresAbilities(a)))changeStage(this,a,self?a:b,key,delta);}
      if(m.effects?.cureBurn&&b.hp>0&&(b.card.ability!=='shield-dust'||ignoresAbilities(a)))delete b.statuses.burn;
      if(name==='bug-bite'&&b.item==='sitrus-berry'&&!b.berry&&a.hp>0&&this.canEat(a)&&(b.card.ability!=='sticky-hold'||ignoresAbilities(a))){b.berry=true;this.eatBerry(a);this.event('ability',a,b,undefined,'Berry eaten');}
      if(b.card.ability==='cursed-body'&&this.chance(b,a,serial,'cursed-body',3000)){a.disabledMoves??={};a.disabledMoves[moveId]=this.tick+60;}
      if(m.contact) {
        if(b.card.ability==='effect-spore'&&!a.card.types.includes('grass')&&a.card.ability!=='overcoat'&&this.chance(b,a,serial,'effect-spore',3000)){
          const ailment=['sleep','poison','paralysis'][roll(this.input.seed+'|'+this.input.id+'|spore|'+b.id+'|'+a.id+'|'+serial,3)];
          statusEffects.push({a,name:ailment,source:b,serial});
        }
        if(b.card.ability==='flame-body'&&this.chance(b,a,serial,'flame-body',3000))statusEffects.push({a,name:'burn',source:b,serial});
        if(b.card.ability==='poison-point'&&this.chance(b,a,serial,'poison-point',3000))statusEffects.push({a,name:'poison',source:b,serial});
        if(b.card.ability==='static'&&this.chance(b,a,serial,'static',3000))statusEffects.push({a,name:'paralysis',source:b,serial});
        if(b.item==='rocky-helmet'&&(b.helmet[a.id]??-100)<=this.tick-20){b.helmet[a.id]=this.tick;secondary.push({actor:b,target:a,amount:Math.floor(a.maxHp/6*(this.tick>=500?1.5:1)),kind:'retaliation',serial,key:''});}
        if(['rough-skin','iron-barbs'].includes(b.card.ability)&&(b.skin?.[a.id]??-100)<=this.tick-20){b.skin??={};b.skin[a.id]=this.tick;secondary.push({actor:b,target:a,amount:Math.floor(a.maxHp/8*(this.tick>=500?1.5:1)),kind:'retaliation',serial,key:''});}
      }
    }
    for(const a of this.actors.filter(a=>a.hp>0)){
      if(a.expanded&&a.card.ability==='regenerator'&&!a.regenUsed&&a.hp*2<=a.maxHp){
        a.regenUsed=true;heals.push({a,value:a.maxHp/6,source:a});this.event('ability',a,undefined,undefined,'Regenerator');
      }
      this.berry(a);if(a.item==='leftovers'&&this.tick%60===0)heals.push({a,value:a.maxHp/16});if(this.teamAlliances[a.team].grass.tier&&tagsFor(a).includes('grass')&&this.tick%100===0)heals.push({a,value:a.maxHp*(a.expanded&&this.teamAlliances[a.team].grass.tier>=2?.04:.02)});}
    for(const h of heals)this.heal(h.a,h.value,h.source);
    flashActivations.forEach(a=>{if(a.hp>0)a.flash=true;});
    cleanses.forEach(a=>{for(const name of majorStatuses)delete a.statuses[name];this.event('cleanse',a,undefined,undefined,'Heal Bell');});
    statusEffects.sort((a,b)=>a.source.id-b.source.id||a.serial-b.serial).forEach(s=>this.status(s.a,s.name,s.source,s.serial));
    if(terrainCasts.length){const cast=terrainCasts.sort((a,b)=>a.a.id-b.a.id||a.serial-b.serial)[0];this.terrain=cast.name;this.terrainUntil=this.tick+160;this.event('terrain',cast.a,undefined,undefined,cast.name);}
    if(weatherCasts.length){const cast=weatherCasts.sort((a,b)=>a.a.id-b.a.id||a.serial-b.serial)[0];this.weather=cast.name;this.weatherUntil=this.tick+160;this.event('weather',cast.a,undefined,undefined,cast.name);}
    updateEnvironmentalAbilities(this);
    this.applyPackets(secondary);this.actors.forEach(a=>this.berry(a));summonRequests.sort((a,b)=>a.owner.id-b.owner.id||a.serial-b.serial).forEach(r=>summonCombee(this,r.owner,r.serial));this.checkEnd();
    if(!this.ended) {
      const order=[...this.initiative.slice(this.tick%this.initiative.length),...this.initiative.slice(0,this.tick%this.initiative.length)];
      for(const id of order) {
        const a=this.actors.find(a=>a.id===id)!;if(a.hp<=0)continue;
        const max=this.signature(a).energyCost;
        a.energy=Math.min(max,a.energy+(repeats.has(id)?10:0)+(this.tick%20===0?5+(this.teamAlliances[a.team].water.tier&&tagsFor(a).includes('water')?(a.expanded&&this.teamAlliances[a.team].water.tier>=2?2:1):0):0));
        if(a.action||a.moving||a.ready>this.tick||a.statuses.sleep||a.statuses.freeze)continue;
        this.schedule(a);
      }
    }
    if(this.tick%2===0||this.ended)this.capture();
  }
  private canAim(a:Actor,b:Actor,id:string){
    const m=moveMap[id],key=canonicalMove(id);
    if(immunity(b,id,a))return false;
    if(this.terrain==='psychic'&&grounded(b)&&releasePriority(a,id)>0)return false;
    if(m.variable==='reflection'){
      const hit=a.lastDamage?.[key==='counter'?'physical':'special'];
      return hit?.source===b.id&&hit.tick>=this.tick+m.windupTicks-100;
    }
    if(m.reference.category!=='status')return true;
    if(key==='leech-seed'){
      const seed=b.statuses['leech-seed'];
      return !b.card.types.includes('grass')&&(!seed||seed.owner===a.id&&seed.expires-this.tick<=40);
    }
    if(majorStatuses.some(s=>b.statuses[s])||b.card.ability==='comatose'||(this.terrain==='misty'&&grounded(b)))return false;
    if(!ignoresAbilities(a)&&(b.field?.flower&&b.card.types.includes('grass')||b.card.ability==='leaf-guard'&&battleWeather(this)==='sun'))return false;
    if(key==='spore')return !b.card.types.includes('grass')&&!(grounded(b)&&this.terrain==='electric')&&
      (b.controlImmuneUntil||0)<=this.tick&&(ignoresAbilities(a)||!b.field?.sleepGuard&&!['insomnia','vital-spirit'].includes(b.card.ability));
    if(key==='will-o-wisp')return !b.card.types.includes('fire')&&(ignoresAbilities(a)||!['thermal-exchange','water-bubble','water-veil'].includes(b.card.ability));
    return true;
  }
  // Score legal endpoints with the range of the move we are actually preparing.
  // Never look through a blocked route or rewrite a target after the cast.
  private aim(a:Actor,id:string){
    const m=moveMap[id],range=m.shape==='self-diamond'?m.radius:m.range||1;
    const available=this.actors.filter(b=>b.team!==a.team&&b.hp>0&&this.canAim(a,b,id));
    const options=available.map(b=>{
      const end=this.endpoint(b,range);
      const hits=m.shape==='target-diamond'?Math.min(m.maxTargets,available.filter(t=>distance(t.pos!,b.pos!)<=m.radius).length):1;
      return {b,end,hits,effective:true};
    }).filter(t=>t.end>=0);
    options.sort((x,y)=>this.depth[x.end]-this.depth[y.end]||y.hits-x.hits||
      Number(y.b.id===a.target)-Number(x.b.id===a.target)||x.b.id-y.b.id);
    return options[0];
  }
  schedule(a:Actor) {
    const repeat=moveMap[a.card.repeatMove],signature=this.signature(a),signatureName=signature.id;
    this.beginSearch(a);
    const enemies=this.actors.filter(b=>b.team!==a.team&&b.hp>0);
    if(!enemies.length)return;
    const canSignature=(a.disabledMoves?.[signatureName]||0)<=this.tick&&a.energy>=signature.energyCost&&this.tick>=a.nextSignature&&!(a.item==='assault-vest'&&signature.reference.category==='status');
    const canRepeat=(a.disabledMoves?.[a.card.repeatMove]||0)<=this.tick;
    let chosen:{b:Actor;end:number;effective:boolean}|undefined;
    let name='',target=enemies[0];
    if(a.expanded){
      if(canSignature){
      if(signature.shape==='self'){if(signature.effects?.summon){if(!a.summon&&this.actors.filter(b=>b.team===a.team&&b.hp>0&&b.summon).length<3)name=signatureName;}else if(signature.id!=='protect'||(a.lastProtect??-100)<=this.tick-100)name=signatureName;}
      else if(signature.shape==='ally-field'){if(this.actors.some(b=>b.team===a.team&&b.hp>0&&Object.keys(b.statuses).some(key=>majorStatuses.includes(key))&&b.card.ability!=='soundproof'))name=signatureName;}
      else if(signature.shape==='terrain'){if(this.terrain!==signatureName.replace('-terrain','')||this.terrainUntil-this.tick<=40)name=signatureName;}
      else if(signature.shape==='weather') {const desired=signature.effects?.weatherId?['','sun','rain','sand','snow'][signature.effects.weatherId]:a.card.signatureMove==='sunny-day'?'sun':'rain';if(this.weather!==desired||this.weatherUntil-this.tick<=40)name=signatureName;}
        else {
          const aim=this.aim(a,signatureName);
          if(aim&&this.depth[aim.end]===0){target=aim.b;name=signatureName;}
          else if(aim&&!a.statuses.trapped&&(a.rootUntil||0)<=this.tick)chosen=aim;
        }
      }
      if(!name&&!chosen&&canRepeat)chosen=this.aim(a,a.card.repeatMove);
      if(!name){
        if(!chosen)return;
        target=chosen.b;
        if(!this.depth[chosen.end]&&this.tick>=a.nextRepeat)name=a.card.repeatMove;
      }else if(['self','ally-field','terrain','weather'].includes(signature.shape))target=a;
    }else{
      // Classic presets keep the original repeat-range lock and priority.
    const targets=this.actors.filter(b=>b.team!==a.team&&b.hp>0).map(b=>({b,end:this.endpoint(b,repeat.range||1),effective:!immunity(b,a.card.repeatMove,a)||!immunity(b,a.card.signatureMove,a)})).filter(p=>p.end>=0);
    targets.sort((x,y)=>Number(y.effective)-Number(x.effective)||Number(y.b.id===a.target)-Number(x.b.id===a.target)||this.depth[x.end]-this.depth[y.end]||x.b.id-y.b.id);
    chosen=targets[0];if(!chosen)return;
    target=chosen.b;const range=signature.range||0;
    if(canSignature) {
      if(signature.shape==='self'){if(signature.effects?.summon){if(!a.summon&&this.actors.filter(b=>b.team===a.team&&b.hp>0&&b.summon).length<3)name=signatureName;}else if(signature.id!=='protect'||(a.lastProtect??-100)<=this.tick-100)name=signatureName;}
      else if(signature.shape==='ally-field'){if(this.actors.some(b=>b.team===a.team&&b.hp>0&&Object.keys(b.statuses).some(key=>majorStatuses.includes(key))&&b.card.ability!=='soundproof'))name=signatureName;}
      else if(signature.shape==='terrain'){if(this.terrain!==signatureName.replace('-terrain','')||this.terrainUntil-this.tick<=40)name=signatureName;}
      else if(signature.shape==='weather') {const desired=signature.effects?.weatherId?['','sun','rain','sand','snow'][signature.effects.weatherId]:a.card.signatureMove==='sunny-day'?'sun':'rain';if(this.weather!==desired||this.weatherUntil-this.tick<=40)name=signatureName;}
      else {
        const useful=targets.filter(({b})=>distance(a.pos!,b.pos!)<=(signature.shape==='self-diamond'?signature.radius:range)&&!immunity(b,a.card.signatureMove,a)&& (a.card.signatureMove!=='will-o-wisp'||(!b.statuses.burn&&!b.statuses.paralysis&&!b.card.types.includes('fire')))&&(a.card.signatureMove!=='leech-seed'||(!b.card.types.includes('grass')&&(!b.statuses['leech-seed']||(b.statuses['leech-seed'].owner===a.id&&b.statuses['leech-seed'].expires-this.tick<=40)))));
        if(useful.length){target=useful[0].b;name=signatureName;}
      }
    }
    if(!name&&(a.disabledMoves?.[a.card.repeatMove]||0)<=this.tick&&!immunity(target,a.card.repeatMove,a)&&distance(a.pos!,target.pos!)<=(repeat.range||1)&&this.tick>=a.nextRepeat)name=a.card.repeatMove;
    }
    if(target!==a)a.target=target.id;
    if(name) {
      if(a.card.ability==='truant'){
        a.loaf=!a.loaf;
        if(!a.loaf){a.ready=this.tick+this.interval(a);this.event('ability',a,undefined,undefined,'Truant');return;}
      }
      const serial=++a.serial;
      if(a.statuses.paralysis&&this.chance(a,a,serial,'full-paralysis',2500)){a.ready=this.tick+this.interval(a);this.event('status',a,undefined,undefined,'Fully paralyzed');return;}
      if(a.statuses.confusion&&this.chance(a,a,serial,'confusion-self',3333)){a.action={move:'confusion-self',target:a.id,center:a.pos!,release:this.tick+1,serial};a.ready=this.tick+this.interval(a);return;}
      const m=moveMap[name];if(a.expanded)beforeCast(this,a,name);if(name==='protect')a.lastProtect=this.tick;a.energy-=m.energyCost;a.ready=this.tick+m.windupTicks+m.recoveryTicks;
      if(m.zMove){a.zUsed=true;this.event('power',a,target,undefined,'Z-Move committed',name);}
      if(m.role==='repeat')a.nextRepeat=this.tick+this.interval(a);else a.nextSignature=this.tick+(m.adapter?.signatureCooldownTicks||20);
      a.action={move:name,target:target.id,center:target.pos!,release:this.tick+m.windupTicks,serial};this.event('cast',a,target,undefined,undefined,name);
    } else if(chosen?.effective&&this.depth[chosen.end]) {
      if(a.statuses.trapped||(a.rootUntil||0)>this.tick)return;
      const to=this.firstStep[chosen.end],baseStep=a.expanded&&a.card.ability==='run-away'&&this.tick<100?6:a.tiers?.flying?(a.tiers.flying>=2?6:7):8,duration=a.expanded?Math.max(4,Math.ceil(baseStep/(a.ranger&&this.tick<100?1.15:1))):a.ranger&&this.tick<100?7:8;
      a.stationarySince=this.tick+duration;
      a.moving={from:a.pos!,to,start:this.tick,end:this.tick+duration};this.events.push({tick:this.tick,kind:'move',actor:a.id,from:a.pos!,to});
    }
  }
  stageDuration(source:Actor,target:Actor){return Math.max(1,Math.ceil(100*(source.tiers?.ghost?(source.tiers.ghost>=2?1.25:1.15):1)*(target.tiers?.normal?(target.tiers.normal>=2?.65:.8):1)));}
  capture() {if(this.options.captureFrames===false)return;this.frames.push({tick:this.tick,weather:this.weather,...(isExpansion(this.input.preset)?{terrain:this.terrain}:{}),actors:this.actors.map(a=>({...(a.expanded?{combatTypes:[...a.card.types],level:a.card.level}:{}),id:a.id,species:a.illusionSpecies||a.card.species,family:a.family,rank:a.rank,team:a.team,pos:a.pos!,hp:a.hp,maxHp:a.maxHp,energy:a.energy,energyMax:this.signature(a).energyCost,shield:a.shields.reduce((s,v)=>s+v.hp,0),status:Object.keys(a.statuses),moving:a.moving?{...a.moving}:undefined,action:a.action?{...a.action}:undefined,deadAt:a.deadAt,shiny:a.shiny,damage:a.damage,healing:a.healing}))});}
  run():BattleResult {while(!this.ended)this.step();return {winner:this.winner,tick:this.tick,survivors:this.actors.filter(a=>a.hp>0&&!a.summon),events:this.events,frames:this.frames,hash:hash({input:this.input,events:this.events,outcome:this.winner}),input:this.input};}
}
