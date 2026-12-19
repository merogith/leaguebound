import React from 'react';
import {cardFor,familyMap,presets,moveMap,portrait,reference,tagsFor,title,colors,isExpansion,type Unit,type Card} from '../data';
import {ordinaryTypes,playableCards,standardPack,abilityDescriptions} from '../content/registry';
import {tactics} from '../league/tactics';
import {shopHint} from './shop';
import type {Match} from '../match';

export const abilityText:Record<string,string>={...abilityDescriptions,torrent:'Water moves gain 50% damage at one-third HP or below.',blaze:'Fire moves gain 50% damage at one-third HP or below.',overgrow:'Grass moves gain 50% damage at one-third HP or below.',static:'Contact attacks have a 30% chance to paralyze their attacker.','water-absorb':'Water moves deal no damage and restore 25% maximum HP.','volt-absorb':'Electric moves deal no damage and restore 25% maximum HP.','flash-fire':'Immune to Fire moves. Absorbing one strengthens Fire moves by 50%.',sturdy:'At full HP, survive a lethal direct attack batch with 1 HP.',guts:'Attack rises by 50% with a major status. Ignores the burn damage penalty.',chlorophyll:'Speed doubles in sunlight.',adaptability:'Same-type attack bonus increases from 1.5× to 2×.','thick-fat':'Take half damage from Fire and Ice moves.','tough-claws':'Contact moves gain 30% damage.'};
const roster=new Map<string,Card>();
for(const c of playableCards)if(!roster.has(c.species))roster.set(c.species,c);
const weather=presets.optionalSignatureOverrides as Record<string,string>;
const signatures=new Map<string,string[]>();
for(const {species,move} of standardPack.options){
 const ids=signatures.get(species)||[];ids.push(move);signatures.set(species,ids);
}
function alternateRole(c:Card,league=false){
 const ids=signatures.get(c.species)||[],base=tactics(c);
 const choices=league&&weather[c.species]?[...ids,weather[c.species]]:ids;
 for(const id of choices){
  const next=tactics({...c,signatureMove:id});
  if(next.job!==base.job)return {name:title(id),job:next.job};
 }
}
const searchText=new Map<string,string>();
export function roleSearch(species:string,league=false){
 const cacheKey=species+(league?'@league':'');
 if(searchText.has(cacheKey))return searchText.get(cacheKey)!;
 const c=roster.get(species);if(!c)return '';
 const {job,reach,channel,position}=tactics(c);
 const paths=(signatures.get(species)||[]).map(id=>title(id)+' '+tactics({...c,signatureMove:id}).job);
 const result=[job,reach,channel,position,job==='DPS'?'damage attacker':'',title(c.repeatMove),title(c.signatureMove),...paths,league&&weather[species]?'support '+title(weather[species]):''].join(' ').toLowerCase();
 searchText.set(cacheKey,result);return result;
}
export const roleColors:Record<string,string>={Tank:'#82ceff',Support:'#80e5b6',Control:'#ccb1ff',DPS:'#ffac88'};
const chart=reference.typeEffectivenessPercent as Record<string,Record<string,number>>;
export function matchup(types:string[]){
 const incoming=ordinaryTypes.map(type=>({type,mult:types.reduce((value,t)=>value*chart[type][t]/100,1)}));
 const weak=incoming.filter(t=>t.mult>1).sort((a,b)=>b.mult-a.mult);
 const strong=incoming.filter(t=>t.mult<1).sort((a,b)=>a.mult-b.mult);
 const format=(row:{type:string;mult:number})=>title(row.type)+' ×'+row.mult;
 return {weak:weak.map(format),strong:strong.map(format)};
}
export function moveType(card:Card,id:string){
 const type=moveMap[id].reference.type;
 return type==='normal'&&!moveMap[id].zMove&&card.ability==='refrigerate'?'ice':
  type==='normal'&&!moveMap[id].zMove&&card.ability==='pixilate'?'fairy':type;
}
export function moveSummary(id:string){
 const m=moveMap[id],key=m.canonicalName||id.split('@')[0];
 const fixed:Record<string,string>={
 'leech-seed':'Drains HP every 2s. Grass resists the seed.',
 'will-o-wisp':'Burns a foe. Burn halves physical damage.',
 'heal-bell':'Clears major status across the team.',
 protect:'Blocks ordinary hits for 1s. 5s cooldown.',
 'rain-dance':'Rain for 8s. Boosts Water and weakens Fire.',
 'sunny-day':'Sun for 8s. Boosts Fire and weakens Water.',
 'electric-terrain':'Boosts Electric. Grounded units resist sleep.',
 'psychic-terrain':'Boosts Psychic. Blocks priority against grounded foes.',
 'grassy-terrain':'Boosts Grass and heals grounded units.',
 'misty-terrain':'Protects grounded units from major status and halves Dragon damage.',
 sandstorm:'Sand for 8s. Rock gains special defense. Chips exposed foes.',
 counter:'Returns twice the last physical hit to its source.',
 'mirror-coat':'Returns twice the last special hit to its source.',
 flail:'Power increases at low HP.',spore:'Puts one enemy to sleep.',
 'attack-order':'Calls a temporary Combee.',
 };
 const details:string[]=[];
 const effects:Record<string,number>=m.effects||{};
 if(m.shape==='self-diamond')details.push('Hits up to '+m.maxTargets+' foes within '+m.radius+' tiles.');
 else if(m.maxTargets>1)details.push('Hits up to '+m.maxTargets+' enemies.');
 const classic:Record<string,string>={
  ember:'10% burn chance.',flamethrower:'10% burn chance.','fire-fang':'10% burn and 10% flinch chances.',
  'flare-blitz':'10% burn chance. Recoil costs a third of damage dealt.',
  'thunder-shock':'10% paralysis chance.',thunderbolt:'10% paralysis chance.',
  discharge:'30% paralysis chance.','body-slam':'30% paralysis chance.',
  'water-pulse':'20% confusion chance.','rock-slide':'30% flinch chance.',
  'rock-smash':'50% chance to lower Defense.','bubble-beam':'10% chance to lower Speed.',
  'bug-bite':'Can steal and eat an unused Sitrus Berry.',
  'tri-attack':'20% chance to burn, paralyze or freeze.',
  'mega-drain':'Heal half the HP damage dealt.',absorb:'Heal half the HP damage dealt.',
 };
 if(fixed[key]||classic[key])details.push(fixed[key]||classic[key]);
 if(effects.drain&&!classic[key])details.push(effects.drain>0?'Heal '+effects.drain+'% of damage dealt.':'Take '+(-effects.drain)+'% recoil.');
 if(effects.guaranteedCritical)details.push('Always tries to land a critical hit.');
 else if(effects.crit_rate)details.push('High critical chance.');
 if(effects.ignoreDefenseStages)details.push('Ignores changes to the target’s Defense.');
 if(effects.cureBurn)details.push('Cures the target’s burn.');
 const ailment=({1:'paralyze',2:'put to sleep',3:'freeze',4:'burn',5:'poison',6:'confuse',8:'trap'} as Record<number,string>)[effects.meta_ailment_id];
 if(ailment&&effects.ailment_chance)details.push(effects.ailment_chance+'% chance to '+ailment+'.');
 if(effects.flinch_chance||effects.flinch)details.push((effects.flinch_chance||effects.flinch)+'% flinch chance.');
 if(effects.hitCount)details.push(effects.hitCount+' hits.');
 if(effects['all-stats'])details.push(effects['all-stats']+'% chance to boost all combat stats.');
 if(effects.stat_chance||effects.statChance){
  for(const key of ['attack','defense','specialAttack','specialDefense','speed','accuracy','evasion']){
   if(effects[key])details.push((effects.stat_chance||effects.statChance)+'% chance to '+(effects[key]>0?'raise ':'lower ')+(effects.selfStats||effects[key]>0?'own ':'foe’s ')+key.replace(/([A-Z])/g,' $1').toLowerCase()+'.');
  }
 }
 return details.join(' ')||(m.contact?'Makes contact.':'');
}
export function moveLine(c:Card,id:string){
 const m=moveMap[id],reach=m.shape==='self-diamond'?m.radius:m.range;
 return [title(moveType(c,id)),title(m.reference.category),reach?reach+' tile'+(reach===1?'':'s'):''].filter(Boolean).join(' · ');
}
export function fitItem(card:Card,item:string){
 const boost=({charcoal:'fire',magnet:'electric','mystic-water':'water'} as Record<string,string>)[item];
 if(boost){
  const matching=[card.repeatMove,card.signatureMove].filter(id=>moveMap[id].reference.category!=='status'&&moveType(card,id)===boost);
  return matching.length?'Boosts '+matching.map(title).join(' and '):'No matching attack';
 }
 if(item==='assault-vest'&&moveMap[card.signatureMove].reference.category==='status')return 'Disables '+title(card.signatureMove);
 if(item==='sitrus-berry'&&['gluttony','cheek-pouch'].includes(card.ability))return 'Pairs with '+title(card.ability);
 if(item==='rocky-helmet'&&tactics(card).front)return 'Punish contact up front';
 if(item==='focus-sash'&&card.ability==='sturdy')return 'Already has Sturdy';
 return '';
}
export function RoleLine({card,family,compact=false}:{card:Card;family?:string;compact?:boolean}){
 const t=tactics(card,family);
 return <div className="role-line" style={{'--role':roleColors[t.job]} as React.CSSProperties}>
  <strong>{t.job}</strong><span>{t.reach} · {t.channel}</span>
  {!compact&&<small><b>{t.position} row.</b> {t.note}</small>}
 </div>;
}
export function alternativeLabel(card:Card,league=false){
 const alt=alternateRole(card,league);
 return alt?alt.job+' with '+alt.name:'';
}
export function DexRole({species}:{species:string}){
 const card=roster.get(species),alt=card&&alternateRole(card);
 return card?<><RoleLine card={card}/><p>{title(card.repeatMove)} → {title(card.signatureMove)}</p>{alt&&<p>{title(alt.name)} → {alt.job}</p>}</>:null;
}
export function Matchups({card,types=card.types}:{card:Card;types?:string[]}){
 const incoming=matchup(types);
 const good=new Set([card.repeatMove,card.signatureMove].flatMap(id=>moveMap[id].reference.category==='status'||moveMap[id].effects?.summon?[]:
  ordinaryTypes.filter(t=>chart[moveType(card,id)][t]>100)));
 return <details className="matchups"><summary>Type matchups</summary>
  <p>Type chart only. Dual types combine.</p>
  <p><b>Weak to</b> {incoming.weak.join(', ')||'None'}</p>
  <p><b>Resists or blocks</b> {incoming.strong.join(', ')||'None'}</p>
  <p><b>Hits hard against</b> {[...good].map(title).join(', ')||'None'}</p>
 </details>;
}
export function ShopCard({family,match,selected,index,editable,buy}:{family:string;match:Match;selected?:number;index:number;editable:boolean;buy:()=>void}){
 const s=match.seats[0],f=familyMap[family];
 const unit:Unit={id:0,family,rank:1,pos:null,contentVersion:isExpansion(match.config.preset)?'national-v0.6':undefined};
 const card=cardFor(unit,match.config.preset),t=tactics(card,family);
 const alt=isExpansion(match.config.preset)?alternateRole(card,true):undefined;
 const next=cardFor({...unit,rank:2},match.config.preset);
 const upgradeHint=family==='eevee'?'Three copies unlock a choice of evolution.':
  next.species===card.species?'Three copies raise its rank.':'Three copies → '+title(next.species)+' · '+tactics(next,family).job;
 const hint=shopHint(match,family,selected),upgrade=hint.startsWith('Upgrade')||hint==='Choose branch';
 const tags=tagsFor(unit),left=s.gold-f.cost;
 const interest=(g:number)=>Math.min(3,Math.floor(g/10));
 return <div className="shop-cell" data-slot={index+1} style={{'--role':roleColors[t.job],'--card-color':colors[card.types[0]]||'#a5bcc5'} as React.CSSProperties}>
  <button className={'shop-card'+(upgrade?' is-upgrade':'')} disabled={left<0||!editable} onClick={buy} aria-describedby={'preview-'+index} aria-keyshortcuts={String(index+1)}>
   <div className="shop-portrait"><img src={portrait(card.species)} alt=""/><span className="cost"><span className="coin-dot"/> {f.cost}</span><kbd>{index+1}</kbd></div>
   <div className="shop-info"><b>{title(card.species)}</b>
    <div className="shop-role"><strong>{t.job}{alt?.job==='Support'&&<span className="can-support"> / Support</span>}</strong> {t.reach} · {t.channel}</div>
    <small>{tags.map(title).join(' · ')}</small><em>{left<0?'Need '+(-left)+' gold':hint}</em>
   </div>
  </button>
  <div className="buy-preview" role="tooltip" id={'preview-'+index}>
   <b>{title(card.species)} · {t.position} row</b>
   <p>{t.note}</p>
   {alt&&<p className="swap-role">Switch to {alt.name} for {alt.job}.</p>}
   <p>{title(card.repeatMove)} · {t.range} tile{t.range===1?'':'s'}<br/>{title(card.signatureMove)} · {moveLine(card,card.signatureMove)}</p>
   <p>{title(card.ability)} · {abilityText[card.ability]}</p>
   <p>{upgradeHint}</p>
   <small>{match.pool[family]} left in pool{left>=0?' · '+left+' gold after buy':''}{left>=0&&interest(left)<interest(s.gold)?' · Lose 1 interest':''}</small>
  </div>
 </div>;
}
