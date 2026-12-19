import {tactics} from './league/tactics';
import type {Campaign} from './journey/campaign';
import {neutralUnits,neutralAt} from './league/encounters';
import {prepareExpansionRewards,settleExpansionReward,restrictedInvariant} from './league/rewards';
import { Battle, type BattleResult } from './battle';
import { alliances, cardFor, compileConfig, content, defaultConfig, familyMap, hash, itemIds, legacy, represented, roll, rulesHash, legacyRulesHash, isExpansion, moveMap, type Config, type Unit, type TeamPower } from './data';
import {abilityOptions,standardPack,megaOptions} from './content/registry';
import {validatePower,zMoveFor} from './combat/powers';
import {botPolicyFor,recruitScore,chooseBotItem,type BotPolicy} from './league/bots';
import {reserveSlots} from './preparation/formation';

export type DexEntry={seen:boolean;caught:number;evolved:number;shiny:boolean;favorite:boolean};
export type Profile={version:1;campaign?:Campaign;dex:Record<string,DexEntry>;research:number;pity:number;badges:string[];receipts:string[];matches:number;wins:number;settings:{sfx:number;music:number;reducedMotion:boolean;lowEffects:boolean;shiny:boolean;shortcuts?:{reroll:string;train:string;bag:string}};journey?:Journey;archivedMatches?:{rulesHash:string;checkpoint:unknown;reason:string}[]};
export type Seat={restricted?:{id:string;state:'pending'|'owned'|'spent';species?:string;unitId?:number};id:number;name:string;hp:number;gold:number;level:number;xp:number;units:Unit[];shop:(string|null)[];locked:boolean;bag:string[];claims:string[];trainer:string;ace?:number;mega?:number;power?:TeamPower;streak:number;lastResult:string;wins:number;dealt:number;placement?:number;previousOpponent?:number;ghosts:number;income?:{base:number;interest:number;win:number;streak:number;total:number}};
export type Reward={id:string;kind:'catch'|'item'|'trainer'|'power'|'restricted';options:string[];tier?:number};
export type RoundFight={a:number;b:number;ghost:boolean;result:BattleResult};
export type Journey={node:number;route:'river'|'trainer';team:Unit[];balls:number;greatBalls:number;defeats:number;checkpoint:number;captureTarget?:string;pendingCapture?:{species:string;attempts:number};complete:boolean;lastResult?:string;seed:string};
export type Match={version:1;id:string;config:Config;round:number;phase:'prepare'|'combat'|'result'|'reward'|'finished';remaining:number;seats:Seat[];pool:Record<string,number>;nextId:number;serial:number;processed:string[];rewards:Reward[];fights:RoundFight[];lastResult?:string;rankings:number[];megaUnlocked:boolean};
export const newProfile=():Profile=>({version:1,dex:{},research:0,pity:0,badges:[],receipts:[],matches:0,wins:0,settings:{sfx:0.5,music:0.15,reducedMotion:false,lowEffects:false,shiny:false}});
export function markDex(profile:Profile,species:string,kind:'seen'|'caught'|'evolved',key?:string,seed='') {
  if(key&&profile.receipts.includes(key))return;
  const entry=profile.dex[species]??={seen:false,caught:0,evolved:0,shiny:false,favorite:false};entry.seen=true;
  if(kind==='caught'){entry.caught++;const shiny=roll(`${seed}|${key}|shiny`,128)===0||profile.pity>=127;entry.shiny ||=shiny;profile.pity=shiny?0:profile.pity+1;profile.research+=10;}
  if(kind==='evolved')entry.evolved++;
  if(key)profile.receipts.push(key);
}
const opponents=['Fern','Orion','Misty','Kai','Sage','Luna','Ash'];
export function newMatch(config=defaultConfig()):Match {
  config=compileConfig(config);
  const m:Match={version:1,id:`league-${hash(config).slice(0,12)}`,config,round:1,phase:'prepare',remaining:config.pace==='quick'?20:45,seats:[],pool:Object.fromEntries(config.families.map(f=>[f,familyMap[f].stock])),nextId:1,serial:0,processed:[],rewards:[],fights:[],rankings:[],megaUnlocked:false};
  for(let id=0;id<8;id++)m.seats.push({id,name:id===0?'You':opponents[id-1],hp:100,gold:8,level:3,xp:0,units:[],shop:[],locked:false,bag:[],claims:[],trainer:'',streak:0,lastResult:'',wins:0,dealt:0,ghosts:0});
  for(const s of m.seats)refresh(m,s);
  return m;
}
function rng(m:Match,label:string,max=10000){return roll(`${m.config.seed}|${m.round}|${m.serial++}|${label}`,max);}
export function refresh(m:Match,s:Seat) {
  for(const f of s.shop)if(f)m.pool[f]++;
  s.shop=[];
  for(let i=0;i<5;i++){
    const odds=(legacy.economy.tierOdds as Record<string,number[]>)[s.level];
    const available=m.config.families.filter(f=>m.pool[f]>0);
    const tiers=[1,2,3,4,5].filter(t=>available.some(f=>familyMap[f].cost===t));
    let total=tiers.reduce((sum,t)=>sum+odds[t-1],0);
    if(!available.length){s.shop.push(null);continue;}
    const weighted=total>0; if(!weighted)total=tiers.length;
    let r=rng(m,`shop-tier-${s.id}`,Math.max(1,total)),tier=tiers[0];
    for(const t of tiers){r-=weighted?odds[t-1]:1;if(r<0){tier=t;break;}}
    const options=available.filter(f=>familyMap[f].cost===tier);let token=rng(m,`shop-family-${s.id}`,options.reduce((sum,f)=>sum+m.pool[f],0)),family=options[0];
    for(const f of options){token-=m.pool[f];if(token<0){family=f;break;}}
    m.pool[family]--;s.shop.push(family);
  }
}
function mergeKey(u:Unit){return `${u.family}|${u.rank}|${u.family==='eevee'&&u.rank>1?u.branch||'flareon':''}`;}
export function mergeUnits(s:Seat,profile?:Profile,preset='leaguebound-lab') {
  for(let rank=1;rank<=2;rank++) {
    const keys=[...new Set(s.units.filter(u=>u.rank===rank&&!u.restrictedPermit).map(mergeKey))];
    for(const key of keys) {let group=s.units.filter(u=>!u.restrictedPermit&&mergeKey(u)===key).sort((a,b)=>Number(b.pos!==null)-Number(a.pos!==null)||a.id-b.id);
      while(group.length>=3){const [anchor,b,c]=group.splice(0,3);for(const u of [b,c])if(u.item)(s.bag.length<12?s.bag:s.claims).push(u.item);s.units=s.units.filter(u=>u.id!==b.id&&u.id!==c.id);anchor.rank++;
        if(anchor.family==='eevee'&&anchor.rank===2){anchor.branch='flareon';anchor.branchPending=true;}
        if(anchor.signatureMove&&!standardPack.options.some(o=>o.species===cardFor({...anchor,ability:undefined,signatureMove:undefined},preset).species&&o.move===anchor.signatureMove))anchor.signatureMove=undefined;
        if(anchor.ability&&!abilityOptions(cardFor({...anchor,ability:undefined},preset).species).some(a=>a.id===anchor.ability))anchor.ability=undefined;
        if(s.power?.kind==='z'&&s.power.unitId===anchor.id&&s.power.moveId!==cardFor(anchor,preset).signatureMove)s.power={kind:'none'};
        if(profile)markDex(profile,cardFor(anchor,preset).species,'evolved');
      }
    }
  }
}
export function canReceive(s:Seat,family:string) {return s.units.filter(u=>u.pos===null).length<8||s.units.filter(u=>!u.restrictedPermit&&u.family===family&&u.rank===1).length>=2;}
export function receive(m:Match,s:Seat,family:string,profile?:Profile) {
  const unit:Unit={id:m.nextId++,family,rank:1,pos:null,shiny:!!profile?.settings.shiny&&!!profile?.dex[family]?.shiny,...(isExpansion(m.config.preset)?{contentVersion:'national-v0.6' as const}:{})};s.units.push(unit);mergeUnits(s,profile,m.config.preset);return unit;
}
export type Command={type:string;index?:number;unit?:number;pos?:number|null;value?:string};
export function command(m:Match,seat:number,c:Command,commandId:string,profile?:Profile):string|undefined {
  if(m.processed.includes(commandId))return;
  const s=m.seats[seat];if(!s||s.hp<=0)return 'This trainer has been eliminated.';
  const combatEdit=m.phase==='combat'&&isExpansion(m.config.preset)&&['buy','reroll','xp','lock','place','sell','equip','claim-item','branch','signature','ability'].includes(c.type);
  if(m.phase!=='prepare'&&!combatEdit&&!(m.phase==='reward'&&['sell','branch','reward'].includes(c.type)))return 'Wait for preparation.';
  const u=s.units.find(u=>u.id===c.unit);
  let error:string|undefined;
  if(c.type==='buy') {
    const family=s.shop[c.index!];if(!family)return 'That recruit is no longer available.';
    if(s.gold<familyMap[family].cost)return 'Not enough gold.';
    if(!canReceive(s,family))return 'Bench full. Sell a Pokémon or complete an evolution.';
    s.gold-=familyMap[family].cost;s.shop[c.index!]=null;receive(m,s,family,profile);if(profile)markDex(profile,family,'seen');
  } else if(c.type==='reroll'){if(s.gold<2)return 'Reroll costs 2 gold.';s.gold-=2;refresh(m,s);}
  else if(c.type==='xp'){if(s.level>=9)return 'Maximum trainer level.';if(s.gold<4)return 'Training costs 4 gold.';s.gold-=4;grantXp(s,4);}
  else if(c.type==='lock')s.locked=!s.locked;
  else if(c.type==='place') {
    if(!u)return 'Select one of your Pokémon.';
    if(c.pos!==null&&(!Number.isInteger(c.pos)||c.pos!<32||c.pos!>=64))return 'Deploy on your half of the arena.';
    const reserves=reserveSlots(s.units),oldSlot=reserves.findIndex(a=>a?.id===u.id);
    const targetSlot=c.pos===null?(c.index??(u.pos===null?oldSlot:reserves.findIndex(a=>!a))):undefined;
    if(targetSlot!==undefined&&(!Number.isInteger(targetSlot)||targetSlot<0||targetSlot>=8))return c.index===undefined?'Bench full.':'Choose one of the eight reserve slots.';
    const other=c.pos===null?reserves[targetSlot!]:s.units.find(other=>other.pos===c.pos&&other.id!==u.id);
    if(other?.id===u.id)return;
    if(c.pos!==null&&u.pos===null&&!other&&s.units.filter(u=>u.pos!==null).length>=s.level)return `Your team capacity is ${s.level}. Swap or train to deploy more.`;
    const old=u.pos;u.pos=c.pos!;u.benchSlot=targetSlot;if(other){other.pos=old;other.benchSlot=old===null?oldSlot:undefined;}
    if(s.mega===u.id&&m.remaining<=5&&u.pos===null)s.mega=undefined;
  } else if(c.type==='sell') {
    if(!u)return 'Select one of your Pokémon.';if(u.restrictedPermit){s.gold+=5;s.restricted={id:u.restrictedPermit,state:'spent'};}else{s.gold+=familyMap[u.family].cost*represented(u);m.pool[u.family]+=represented(u);}if(u.item)(s.bag.length<12?s.bag:s.claims).push(u.item);s.units=s.units.filter(a=>a.id!==u.id);if(s.mega===u.id)s.mega=undefined;
  } else if(c.type==='equip') {
    if(!u)return 'Select one of your Pokémon.';
    if(c.index===-1){if(u.item){(s.bag.length<12?s.bag:s.claims).push(u.item);u.item=undefined;}}
    else {const item=s.bag[c.index!];if(!item)return 'Item unavailable.';s.bag.splice(c.index!,1);if(u.item)s.bag.push(u.item);u.item=item;}
  } else if(c.type==='claim-item') {if(s.bag.length>=12)return 'Equip an item to make room.';const item=s.claims.splice(c.index!,1)[0];if(item)s.bag.push(item);}
  else if(c.type==='branch'){if(!u?.branchPending||!['flareon','vaporeon','jolteon'].includes(c.value||''))return 'This evolution is already decided.';u.branch=c.value;u.branchPending=false;
    const evolved=cardFor({...u,ability:undefined,signatureMove:undefined},m.config.preset);
    if(u.ability&&!abilityOptions(evolved.species).some(o=>o.id===u.ability))u.ability=undefined;
    if(u.signatureMove&&!standardPack.options.some(o=>o.species===evolved.species&&o.move===u.signatureMove))u.signatureMove=undefined;
    if(s.power?.kind==='z'&&s.power.unitId===u.id&&s.power.moveId!==cardFor(u,m.config.preset).signatureMove)s.power={kind:'none'};
    mergeUnits(s,profile,m.config.preset);}
  else if(c.type==='weather'){if(!u)return 'Select a Pokémon.';const species=cardFor(u,m.config.preset).species;const allowed=species==='vulpix'||species==='ninetales'?'sunny-day':['poliwag','poliwhirl','poliwrath'].includes(species)?'rain-dance':'';if(c.value&&c.value!==allowed)return 'This loadout is unavailable.';u.weatherMove=c.value||undefined;u.signatureMove=undefined;if(s.power?.kind==='z'&&s.power.unitId===u.id)s.power={kind:'none'};}
  else if(c.type==='ace'){if(!u)return 'Select a Pokémon.';s.ace=u.id;}
  else if(c.type==='mega'){if(isExpansion(m.config.preset))return 'Choose Mega in the shared power selector.';if(!m.megaUnlocked||!m.config.mega)return 'Mega unlocks after round 10 in the Lab preset.';if(m.remaining<=5)return 'Power commitment is locked.';if(!u||u.family!=='charmander'||u.rank!==3||u.pos===null)return 'Deploy a rank-3 Charizard.';s.mega=s.mega===u.id?undefined:u.id;}
  else if(c.type==='signature'){
    if(!isExpansion(m.config.preset)||!u)return 'Select a Pokémon in the expansion.';
    const species=cardFor({...u,signatureMove:undefined},m.config.preset).species;
    if(c.value&&!standardPack.options.some(o=>o.species===species&&o.move===c.value))return 'Unsupported signature for this form.';
    u.signatureMove=c.value||undefined;u.weatherMove=undefined;if(s.power?.kind==='z'&&s.power.unitId===u.id)s.power={kind:'none'};
  }
  else if(c.type==='ability'){
    if(!isExpansion(m.config.preset))return 'Ability choices require expansion rules.';
    if(!u||!abilityOptions(cardFor({...u,ability:undefined},m.config.preset).species).some(a=>a.id===c.value))return 'That ability is not supported for this form.';
    u.ability=c.value;
  }
  else if(c.type==='power'){
    if(!isExpansion(m.config.preset)||!m.megaUnlocked)return 'Power paths unlock after round 10 in the expansion.';
    if(m.remaining<=5)return 'Power commitment is locked.';
    if(c.value==='none')s.power={kind:'none'};
    else {if(!u)return 'Select a deployed Pokémon.';
      const power:TeamPower=c.value?.startsWith('tera:')?{kind:'tera',unitId:u.id,typeId:c.value.slice(5)}:c.value?.startsWith('mega:')?{kind:'mega',unitId:u.id,formId:c.value.slice(5)}:{kind:'z',unitId:u.id,moveId:cardFor(u,m.config.preset).signatureMove};
      if(!c.value?.startsWith('mega:')&&c.value!=='z'&&!c.value?.startsWith('tera:'))return 'Unknown power path.';
      try{validatePower(power,s.units,m.config.preset);}catch(e){return String(e instanceof Error?e.message:e);}
      s.power=power;s.mega=undefined;
    }
  }
  else if(c.type==='reward')error=claimReward(m,c.index??0,c.value||'',profile);
  else return 'Unknown action.';
  if(!error){if(s.power&&s.power.kind!=='none'&&!s.units.some(x=>x.id===(s.power as Exclude<TeamPower,{kind:'none'}>).unitId&&x.pos!==null))s.power={kind:'none'};m.processed.push(commandId);if(m.processed.length>3000)m.processed.splice(0,1000);}
  return error;
}
export function grantXp(s:Seat,value:number){s.xp+=value;while(s.level<9&&s.xp>=(legacy.economy.nextLevelXp as Record<string,number>)[s.level]){s.xp-=(legacy.economy.nextLevelXp as Record<string,number>)[s.level];s.level++;}if(s.level===9)s.xp=0;}
export function autoPosition(s:Seat) {
  const ranked=[...s.units].sort((a,b)=>b.rank-a.rank||familyMap[b.family].cost-familyMap[a.family].cost||a.id-b.id);
  if(ranked.some(u=>u.contentVersion==='national-v0.6')){
    const positions={Front:[35,36,34,37,33,38,32,39,43],Middle:[43,44,42,45,41,46,40,47,51],Back:[51,52,50,53,49,54,48,55,59]};
    const chosen=ranked.slice(0,s.level).map(unit=>({unit,plan:tactics(cardFor(unit),unit.family)}));
    for(const u of s.units){u.pos=null;u.benchSlot=undefined;}
    const used=new Set<number>();
    for(const {unit,plan} of chosen.sort((a,b)=>Number(b.plan.job==='Tank')-Number(a.plan.job==='Tank'))){
      const tile=positions[plan.position].find(p=>!used.has(p))!;
      unit.pos=tile;used.add(tile);
    }
  }else{
  s.units.forEach(u=>u.pos=null);const front=[35,36,34,37,33,38,32,39],back=[51,52,50,53,49,54,48,55];
  for(const u of ranked.slice(0,s.level)){const ranged=cardFor(u).repeatMove;const melee=u.contentVersion==='national-v0.6'?(moveMap[ranged].range||1)<=1:['rock-smash','tackle','quick-attack','fire-fang','dragon-claw'].includes(ranged);const positions=melee||familyMap[u.family].tacticalRole==='Guardian'?front:back;u.pos=positions.find(p=>!s.units.some(v=>v.pos===p))??front.find(p=>!s.units.some(v=>v.pos===p))??40;}
  }
  const deployed=new Set(s.units.filter(u=>u.pos!==null).map(u=>u.id));
  if(s.power&&s.power.kind!=='none'&&!deployed.has(s.power.unitId))s.power={kind:'none'};
  if(s.mega!==undefined&&!deployed.has(s.mega))s.mega=undefined;
}
export type BotTrial={rerolls:boolean;sales:boolean;saveXp:boolean;record?:(seat:number,event:string,family?:string,amount?:number)=>void};
export function botPrepare(m:Match,s:Seat,strategyOverride?:BotPolicy,trial?:BotTrial) {
  const expanded=isExpansion(m.config.preset),strategy=strategyOverride||botPolicyFor(m.config.seed,s.id);
  const policy=expanded?(strategy==='economy'?0:strategy==='opening'||strategy==='counter'?1:2):s.id%3,budget=Math.max(0,s.gold-(policy===0?Math.min(30,m.round*2):policy===1?8:4));let spent=0;
  for(let pass=0;pass<4;pass++){
    const scores=new Map<string,number>();
    const score=(f:string)=>{
      if(!scores.has(f))scores.set(f,expanded?recruitScore(m,s,f,strategy):s.units.filter(u=>u.family===f).length*3+familyMap[f].cost+(s.units.some(u=>familyMap[u.family].tacticalRole===familyMap[f].tacticalRole)?1:0));
      return scores.get(f)!;
    };
    const options=s.shop.map((family,index)=>({family,index})).filter(o=>o.family).sort((a,b)=>score(b.family!)-score(a.family!));
    for(const o of options){
      const merge=s.units.filter(u=>u.family===o.family&&u.rank===1&&!u.restrictedPermit).length===2;
      if(trial?.record){trial.record(s.id,'offered',o.family!);if(merge&&s.gold>=familyMap[o.family!].cost)trial.record(s.id,'affordableMerge',o.family!);}
      const family=o.family!,cost=familyMap[family].cost;
      // A paid shop must still leave the saving policy able to buy its third copy.
      const completesUpgrade=expanded&&strategy==='economy'&&merge&&s.gold>=cost;
      if(s.units.length<s.level||spent+cost<=budget||completesUpgrade){
        if(expanded&&s.gold>=cost&&!canReceive(s,family)&&s.units.some(u=>u.family===family)){
          const expendable=s.units.filter(u=>u.pos===null&&u.family!==family&&!u.restrictedPermit).sort((a,b)=>recruitScore(m,s,a.family,strategy)-recruitScore(m,s,b.family,strategy)||a.rank-b.rank||a.id-b.id)[0];
          if(expendable&&recruitScore(m,s,family,strategy)>recruitScore(m,s,expendable.family,strategy)+((trial?.sales??true)?0:3)){
            const gold=s.gold;
            if(!command(m,s.id,{type:'sell',unit:expendable.id},`bot-trim-${m.serial++}`))trial?.record?.(s.id,'sale',expendable.family,s.gold-gold);
          }
        }
        const error=command(m,s.id,{type:'buy',index:o.index},`bot-${m.round}-${s.id}-${m.serial++}`);if(!error){spent+=cost;trial?.record?.(s.id,'purchase',family,cost);if(merge)trial?.record?.(s.id,'merged',family);}
      }
    }
    const saving=expanded&&strategy==='economy'&&s.gold<Math.min(30,m.round*2)+2;
    if(!saving&&pass<2&&(policy===2||expanded&&(trial?.rerolls??true))&&s.gold>=12){command(m,s.id,{type:'reroll'},`roll-${m.serial++}`);spent+=2;trial?.record?.(s.id,'reroll',undefined,2);}else break;
  }
  while(s.level<9&&s.gold>=(policy===1&&(!expanded||!(trial?.saveXp??true))?12:30)) {if(command(m,s.id,{type:'xp'},`xp-${m.serial++}`))break;trial?.record?.(s.id,'xp',undefined,4);}
  s.units.forEach(u=>u.branchPending=false);autoPosition(s);
  s.units.filter(u=>u.pos!==null&&!u.item).forEach(u=>{if(s.bag.length){const index=expanded?chooseBotItem(u,s.bag,m.config.preset):0;if(index>=0)u.item=s.bag.splice(index,1)[0];}});
  if(m.megaUnlocked&&m.config.mega)s.mega=s.units.find(u=>u.family==='charmander'&&u.rank===3&&u.pos!==null)?.id;
  if(isExpansion(m.config.preset)&&m.megaUnlocked){
    s.mega=undefined;s.power={kind:'none'};
    const deployed=s.units.filter(u=>u.pos!==null).sort((a,b)=>b.rank-a.rank||familyMap[b.family].cost-familyMap[a.family].cost||a.id-b.id);
    const mega=deployed.find(u=>u.rank===3&&!u.restrictedPermit&&megaOptions(cardFor(u).species).length);
    const burst=deployed.find(u=>zMoveFor(cardFor(u).signatureMove));
    if(mega&&policy!==1)s.power={kind:'mega',unitId:mega.id,formId:megaOptions(cardFor(mega).species)[0]};
    else if(burst&&policy===2)s.power={kind:'z',unitId:burst.id,moveId:cardFor(burst).signatureMove};
    else if(deployed[0]){const ace=deployed[0],card=cardFor(ace);s.power={kind:'tera',unitId:ace.id,typeId:card.types.includes(moveMap[card.signatureMove].reference.type)?moveMap[card.signatureMove].reference.type:card.types[0]};}
  }
}
export function encounter(round:number,preset='leaguebound-lab'):Unit[] {
  if(isExpansion(preset))return neutralUnits(round);
  const def=legacy.encounters.find(e=>e.round===round);if(!def)return [];
  return def.units.map((u,index)=>({id:100000+index,family:u.family,rank:u.rank,pos:(Number(u.tile[1])-1)*8+(u.tile.charCodeAt(0)-65),item:'item'in u?String(u.item).replaceAll('_','-'):undefined}));
}
export function startRound(m:Match,headless=false,trial?:BotTrial) {
  if(m.phase!=='prepare')throw Error('Round already started.');
  for(const s of m.seats.filter(s=>s.hp>0)){if(s.id)botPrepare(m,s,undefined,trial);s.units.forEach(u=>u.branchPending=false);}
  const pve=encounter(m.round,m.config.preset),fights:RoundFight[]=[];
  const alive=m.seats.filter(s=>s.hp>0),used=new Set<number>();
  const make=(a:Seat,b:Seat|undefined,ghost=false)=>{
    const us=a.units.filter(u=>u.pos!==null).map(u=>structuredClone(u));
    const them=b?b.units.filter(u=>u.pos!==null).map(u=>({...structuredClone(u),pos:63-u.pos!})):pve;
    const result=new Battle({seed:m.config.seed,id:`${m.round}:${a.id}:${b?.id??'wild'}`,teams:[us,them],preset:m.config.preset,trainers:[a.trainer,b?.trainer||''],aces:[a.ace,b?.ace],...(isExpansion(m.config.preset)?{powers:[a.power,b?.power]}:{megas:[a.mega,b?.mega]})},{captureFrames:!headless}).run();fights.push({a:a.id,b:b?.id??-1,ghost,result});
  };
  if(pve.length)for(const s of alive)make(s,undefined);
  else {
    const order=[...alive].sort((a,b)=>roll(`${m.config.seed}|pair|${m.round}|${a.id}`)-roll(`${m.config.seed}|pair|${m.round}|${b.id}`));
    for(const a of order){if(used.has(a.id))continue;used.add(a.id);const b=order.find(b=>!used.has(b.id)&&b.id!==a.previousOpponent)||order.find(b=>!used.has(b.id));
      if(b){used.add(b.id);make(a,b);a.previousOpponent=b.id;b.previousOpponent=a.id;}
      else {const source=[...alive].filter(b=>b.id!==a.id).sort((a,b)=>a.ghosts-b.ghosts||a.id-b.id)[0];if(source){source.ghosts++;make(a,source,true);}}
    }
  }
  m.fights=fights;m.phase='combat';m.remaining=35;
}
export function playerFight(m:Match) {return m.fights.find(f=>f.a===0||(!f.ghost&&f.b===0))||m.fights[0];}
export function income(gold:number,kind:string,streak:number){const parts={base:5,interest:Math.min(3,Math.floor(gold/10)),win:kind==='win'?1:0,streak:kind==='pve'||kind==='draw'?0:streak>=6?3:streak>=4?2:streak>=2?1:0};return {...parts,total:Object.values(parts).reduce((a,b)=>a+b,0)};}
export function settleRound(m:Match,profile?:Profile,finishBots=true) {
  if(m.phase!=='combat')return;
  const preHp=m.seats.map(s=>s.hp),outcomes=new Map<number,string>(),pve=encounter(m.round,m.config.preset).length>0;
  const stage=m.round>=26?10:m.round>=21?6:m.round>=11?4:2;
  for(const fight of m.fights){const {a,b,result,ghost}=fight;
    for(const [id,team]of [[a,0],[b,1]]){
      if(id<0||(ghost&&team===1))continue;
      const s=m.seats[id];const won=result.winner===team,draw=result.winner===null;
      let damage=0;if(pve){if(!won)damage=(isExpansion(m.config.preset)?neutralAt(m.round)?.lossHp:legacy.encounters.find(e=>e.round===m.round)?.lossHp)||0;outcomes.set(id,'pve');}
      else {damage=won?0:draw?stage:Math.min(m.round>=26?25:18,stage+result.survivors.filter(u=>u.team!==team).reduce((sum,u)=>sum+u.rank,0));outcomes.set(id,draw?'draw':won?'win':'loss');if(won)s.wins++;}
      s.hp-=damage;if(!pve&&damage&&!ghost)m.seats[team===0?b:a].dealt+=damage;
    }
  }
  for(const [id,kind]of outcomes){const s=m.seats[id];if(kind!=='pve'){s.streak=kind==='draw'?0:kind===s.lastResult?s.streak+1:1;s.lastResult=kind;}s.income=income(s.gold,kind,s.streak);if(s.hp>0){s.gold+=s.income.total;grantXp(s,2);}}
  const eliminated=m.seats.filter(s=>s.hp<=0&&s.placement===undefined).sort((a,b)=>b.hp-a.hp||preHp[b.id]-preHp[a.id]||b.wins-a.wins||b.dealt-a.dealt||roll(`${m.config.seed}|tie|a${a.id}`)-roll(`${m.config.seed}|tie|a${b.id}`));
  const survivors=m.seats.filter(s=>s.hp>0);
  eliminated.forEach((s,i)=>{s.placement=survivors.length+i+1;for(const u of s.units){if(u.restrictedPermit)s.restricted={id:u.restrictedPermit,state:'spent'};else m.pool[u.family]+=represented(u);}for(const f of s.shop)if(f)m.pool[f]++;s.units=[];s.shop=[];});
  const fight=playerFight(m);if(fight){const team=fight.a===0?0:1;m.lastResult=fight.result.winner===null?'Draw':fight.result.winner===team?'Victory':'Defeat';}
  if(survivors.length<=1||m.round>=30){
    const order=[...survivors].sort((a,b)=>b.hp-a.hp||b.wins-a.wins||b.dealt-a.dealt||roll(`${m.config.seed}|tie|${a.id}`)-roll(`${m.config.seed}|tie|${b.id}`));order.forEach((s,i)=>s.placement=i+1);m.rankings=[...m.seats].sort((a,b)=>(a.placement||9)-(b.placement||9)).map(s=>s.id);m.phase='finished';
    if(profile&&!profile.receipts.includes(`${m.id}:result`)){profile.receipts.push(`${m.id}:result`);profile.matches++;if(m.seats[0].placement===1)profile.wins++;profile.research+=Math.max(5,(9-(m.seats[0].placement||8))*5);}return;
  }
  m.phase='result';m.remaining=5;
  // Complete the remaining local bot games after the player is eliminated.
  // Final standings must come from fights, not an early HP ranking.
  if(finishBots&&m.seats[0].hp<=0){
    while((m.phase as string)!=='finished'){prepareRewards(m);startRound(m);settleRound(m,profile,false);}
    m.lastResult='Defeat';
  }
}
function reserveCatch(m:Match,tier:number) {
  let options:string[]=[];
  for(let t=tier;t>=1&&!options.length;t--)options=m.config.families.filter(f=>familyMap[f].cost===t&&m.pool[f]>0).sort((a,b)=>roll(`${m.config.seed}|catch|${m.round}|${a}`)-roll(`${m.config.seed}|catch|${m.round}|${b}`)).slice(0,3);
  options.forEach(f=>m.pool[f]--);return options;
}
export function prepareRewards(m:Match) {
  if(isExpansion(m.config.preset)){prepareExpansionRewards(m);return;}
  if(m.phase!=='result')return;
  m.rewards=[];
  const tier=(legacy.captureRewards.roundTiers as Record<string,number>)[m.round];
  if(m.seats[0].hp>0){
    if(tier)m.rewards.push({id:`${m.id}:${m.round}:catch`,kind:'catch',options:reserveCatch(m,tier),tier});
    if([5,10,15,20,25].includes(m.round))m.rewards.push({id:`${m.id}:${m.round}:item`,kind:'item',options:[...itemIds].sort((a,b)=>roll(`${m.config.seed}|item|${m.round}|${a}`)-roll(`${m.config.seed}|item|${m.round}|${b}`)).slice(0,3)});
    if(m.round===5)m.rewards.push({id:`${m.id}:trainer`,kind:'trainer',options:['ace','breeder','ranger']});
    if(m.round===10&&m.config.mega)m.rewards.push({id:`${m.id}:power`,kind:'power',options:['mega']});
  }
  for(const s of m.seats.filter(s=>s.id&&s.hp>0)){
    if(tier){const options=reserveCatch(m,tier),f=options[0];if(f&&canReceive(s,f))receive(m,s,f);else if(f){m.pool[f]++;s.gold+=familyMap[f].cost;}else s.gold+=tier;options.slice(1).forEach(f=>m.pool[f]++);}
    if([5,10,15,20,25].includes(m.round)){const item=itemIds[rng(m,`bot-item-${s.id}`,itemIds.length)];(s.bag.length<12?s.bag:s.claims).push(item);}
    if(m.round===5)s.trainer=['ace','breeder','ranger'][s.id%3];
  }
  if(m.round===10)m.megaUnlocked=m.config.mega;
  if(m.rewards.length){m.phase='reward';m.remaining=20;}else nextRound(m);
}
export function claimReward(m:Match,index:number,value:string,profile?:Profile,expectedId?:string) {
  if(expectedId&&m.processed.includes(expectedId))return;
  if(expectedId&&m.rewards[index]?.id!==expectedId)return 'This reward has already changed.';
  if(isExpansion(m.config.preset)){const reward=m.rewards[index];if(!reward)return 'Reward already received.';const error=settleExpansionReward(m,m.seats[0],reward,value,profile);if(error)return error;m.rewards.splice(index,1);if(!m.rewards.length)nextRound(m);return;}
  const r=m.rewards[index],s=m.seats[0];if(!r)return 'Reward already received.';
  if(value!=='salvage'&&!r.options.includes(value))return 'Choose one of the offered rewards.';
  if(r.kind==='catch') {
    if(value!=='salvage'){
      if(!canReceive(s,value))return 'Bench full. Sell a Pokémon or take the gold.';
      if(profile)markDex(profile,value,'caught',r.id,m.config.seed);receive(m,s,value,profile);
    }else s.gold+=r.options.length?familyMap[r.options[0]].cost:r.tier||1;
    for(const f of r.options)if(f!==value)m.pool[f]++;
  } else if(r.kind==='item'){if(value==='salvage')s.gold+=2;else(s.bag.length<12?s.bag:s.claims).push(value);}
  else if(r.kind==='trainer'){if(value==='salvage')return 'Choose a trainer.';s.trainer=value;}
  else if(r.kind==='power'){m.megaUnlocked=true;}
  m.rewards.splice(index,1);if(!m.rewards.length)nextRound(m);
}
export function defaultRewards(m:Match,profile?:Profile){while(m.phase==='reward'&&m.rewards.length){const reward=m.rewards[0];const value=reward.options.find(f=>reward.kind==='restricted'?m.seats[0].units.filter(u=>u.pos===null).length<8:reward.kind!=='catch'||canReceive(m.seats[0],f))||'salvage';claimReward(m,0,value,profile);}}
export function nextRound(m:Match) {
  m.round++;m.phase='prepare';m.remaining=m.config.pace==='quick'?15:30;
  const alive=m.seats.filter(s=>s.hp>0);const rotate=m.round%alive.length;
  for(const s of [...alive.slice(rotate),...alive.slice(0,rotate)])if(!s.locked)refresh(m,s);
}
export function stockInvariant(m:Match) {
  if(isExpansion(m.config.preset))restrictedInvariant(m);
  for(const f of m.config.families){const owned=m.seats.reduce((sum,s)=>sum+s.units.filter(u=>u.family===f).reduce((n,u)=>n+represented(u),0),0),shops=m.seats.reduce((sum,s)=>sum+s.shop.filter(v=>v===f).length,0),rewards=m.rewards.filter(r=>r.kind==='catch').reduce((n,r)=>n+r.options.filter(v=>v===f).length,0);if(m.pool[f]<0||m.pool[f]+owned+shops+rewards!==familyMap[f].stock)throw Error(`Stock drift for ${f}: ${m.pool[f]}+${owned}+${shops}+${rewards}`);}
}
export function startJourney(profile:Profile,seed='quarry-path') {profile.journey={node:0,route:'river',team:['bulbasaur','charmander','squirtle'].map((family,i)=>({id:50000+i,family,rank:1,pos:[35,44,53][i],fatigue:0})),balls:2,greatBalls:1,defeats:0,checkpoint:0,complete:false,seed};return profile.journey;}
export function journeyBattle(j:Journey):BattleResult {
  let enemies:Unit[]=[];
  if(j.node===0)enemies=[{id:100000,family:'poliwag',rank:1,pos:19}];
  else if(j.node===1)enemies=(j.route==='river'?['pikachu','oddish']:['vulpix','geodude']).map((family,i)=>({id:100000+i,family,rank:1,pos:[18,21][i]}));
  else if(j.node===3)enemies=encounter(5);
  else throw Error('Visit the Pokémon Center before the gym.');
  return new Battle({seed:j.seed,id:`journey-${j.node}-${j.defeats}`,teams:[j.team,enemies]}).run();
}
export function settleJourney(profile:Profile,result:BattleResult) {
  const j=profile.journey!;if(j.complete)return;
  j.team.forEach(u=>{if(!result.survivors.some(a=>a.id===u.id))u.fatigue=Math.min(3,(u.fatigue||0)+1);});
  const win=result.winner===0;j.lastResult=win?'Victory':'Defeat';
  if(!win){j.defeats++;if(j.defeats>=3){j.node=j.checkpoint;j.defeats=0;j.balls=2;j.greatBalls=1;}return;}
  if(j.node<2&&!(j.node===1&&j.route==='trainer'))j.pendingCapture={species:j.node===0?'poliwag':j.captureTarget==='oddish'?'oddish':'pikachu',attempts:0};
  if(j.node===1&&j.route==='trainer')j.team[0].item='sitrus-berry';
  if(j.node===3){const receipt=`${j.seed}:badge`;if(!profile.receipts.includes(receipt)){const first=!profile.badges.includes('quarry');profile.research+=first?20:5;if(first)profile.badges.push('quarry');profile.receipts.push(receipt);}j.complete=true;}
  j.node++;
}
export function journeyCatch(profile:Profile,great=false):string {
  const j=profile.journey!,capture=j.pendingCapture;if(!capture)return 'No capture waiting.';
  if(great?j.greatBalls<=0:j.balls<=0)return 'No matching PokÃ© Balls left.';
  if(great)j.greatBalls--;else j.balls--;
  const attempt=capture.attempts++;const success=roll(`${j.seed}|${j.node}|capture|${attempt}`,100)<(great?80:70);
  if(success){markDex(profile,capture.species,'caught',`${j.seed}|${j.node}|catch`,j.seed);j.pendingCapture=undefined;return `${capture.species} caught! Sent to your collection.`;}
  profile.research+=5;if(capture.attempts>=2||j.balls+j.greatBalls===0)j.pendingCapture=undefined;return 'It escaped! +5 research. One retry is available while you have a ball.';
}
export function restJourney(j:Journey){j.team.forEach(u=>u.fatigue=0);j.balls=2;j.greatBalls=1;j.defeats=0;j.checkpoint=2;if(j.node===2)j.node=3;}
export function saveEnvelope(profile:Profile,match?:Match) {
 const reportFight=match?.phase==='result'&&isExpansion(match.config.preset)?playerFight(match):undefined;
 const combatInputs=match?.phase==='combat'&&isExpansion(match.config.preset)?match.fights.map(({a,b,ghost,result})=>({a,b,ghost,input:result.input})):undefined;
 const state={version:2,profileSchema:1,rulesHash:match&&!isExpansion(match.config.preset)?legacyRulesHash:rulesHash,profile,match:match?{...match,fights:[],...(reportFight?{reportInput:{a:reportFight.a,b:reportFight.b,ghost:reportFight.ghost,input:reportFight.result.input}}:{}),...(combatInputs?.length?{combatInputs}:{})}:undefined};
 return JSON.stringify({state,checksum:hash(state)});
}
export function loadEnvelope(raw:string):{profile:Profile;match?:Match;migration?:string} {
  const value=JSON.parse(raw);
  if(!value?.state||value.checksum!==hash(value.state)||![1,2].includes(value.state.version))throw Error('Save checksum or schema is invalid. Your original file has not been changed.');
  if(value.state.version===2&&value.state.profileSchema!==1)throw Error('This profile was saved with an unsupported schema.');
  const profile=value.state.profile as Profile;let match=value.state.match as Match|undefined;
  const nonnegative=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
  const strings=(a:unknown)=>Array.isArray(a)&&a.every(x=>typeof x==='string');
  if(!profile||profile.version!==1||!profile.dex||Array.isArray(profile.dex)||typeof profile.dex!=='object'||!strings(profile.badges)||!strings(profile.receipts)||!['research','pity','matches','wins'].every(k=>nonnegative((profile as any)[k])))throw Error('Invalid collection profile.');
  for(const [id,d] of Object.entries(profile.dex))if(!/^[a-z0-9-]+$/.test(id)||!d||!nonnegative(d.caught)||!nonnegative(d.evolved)||!['seen','shiny','favorite'].every(k=>typeof (d as any)[k]==='boolean'))throw Error('Invalid PokÃ©dex record.');
  const settings=profile.settings;
  if(!settings||!['sfx','music'].every(k=>typeof (settings as any)[k]==='number'&&Number.isFinite((settings as any)[k])&&(settings as any)[k]>=0&&(settings as any)[k]<=1)||!['reducedMotion','lowEffects','shiny'].every(k=>typeof (settings as any)[k]==='boolean'))throw Error('Invalid profile settings.');
  if(profile.archivedMatches&&!Array.isArray(profile.archivedMatches))throw Error('Invalid match archive.');
  let migration=value.state.version===1?'Collection upgraded safely to the versioned save format.':undefined;
  if(profile.campaign){const j=profile.campaign;if(j.version!==1||!Array.isArray(j.team)||!Array.isArray(j.badges)||!Number.isInteger(j.node)||j.node<0)throw Error('Invalid campaign checkpoint.');if(j.rulesHash!==rulesHash){if(j.pending){j.archivedAttempts??=[];j.archivedAttempts.push({rulesHash:j.rulesHash,pending:structuredClone(j.pending),team:structuredClone(j.team)});if(j.pending.camp)j.camp='prepared';j.pending=undefined;}j.rulesHash=rulesHash;migration='Campaign progress is preserved. Any incompatible active encounter was archived and can be retried.';}}
  if(match){
    let reason='';
    if(value.state.rulesHash!==(isExpansion(match.config?.preset)?rulesHash:legacyRulesHash))reason='The match uses a different content/rules version.';
    else try{compileConfig(match.config);stockInvariant(match);if(!['prepare','combat','result','reward','finished'].includes(match.phase)||!Number.isFinite(match.remaining))throw Error('Invalid match phase.');}catch{reason='The match checkpoint is incompatible or invalid.';}
    if(reason){profile.archivedMatches??=[];const fingerprint=hash(match);if(!profile.archivedMatches.some(a=>hash(a.checkpoint)===fingerprint))profile.archivedMatches.push({rulesHash:String(value.state.rulesHash),checkpoint:match,reason});match=undefined;migration='Your collection is preserved. The old match is archived in your save export; start a new League with the current rules.';}
    else {
      const saved=match as Match&{reportInput?:{a:number;b:number;ghost:boolean;input:BattleResult['input']};combatInputs?:{a:number;b:number;ghost:boolean;input:BattleResult['input']}[]};
      match.fights=[];
      if(match.phase==='combat'){
        if(isExpansion(match.config.preset)&&saved.combatInputs?.length){
          match.fights=saved.combatInputs.map(({a,b,ghost,input})=>({a,b,ghost,result:new Battle(input).run()}));
        }else{match.phase='prepare';match.remaining=30;}
      }
      if(match.phase==='result'&&saved.reportInput){
        const {a,b,ghost,input}=saved.reportInput;
        match.fights=[{a,b,ghost,result:new Battle(input).run()}];
      }
      delete saved.reportInput;
      delete saved.combatInputs;
      if(match.phase==='prepare')match.remaining=Math.max(15,match.remaining);
    }
  }
  return {profile,match,migration};
}
