import content from '../design/slice-v0.3.json';
import reference from '../design/pokemon-reference-v0.3.json';
import contract from '../design/battle-contract-v0.4.json';
import legacy from '../design/slice-v0.2.json';
import presets from '../design/rulesets-v0.4.json';
import engineRevision from './content/engine-revision.json';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import {fossilPack,fossilFamilies,standardPack,nationalPack,standardFamilies,expansionFamilies,themeMembers,nationalForms,ordinaryTypes,abilityOptions,playableCards} from './content/registry';

export { content, reference, contract, legacy, presets };
export type Stats = { hp: number; attack: number; defense: number; specialAttack: number; specialDefense: number; speed: number };
export type Unit = { id: number; family: string; rank: number; branch?: string; branchPending?: boolean; item?: string; pos: number | null; benchSlot?:number; weatherMove?: string; shiny?: boolean; fatigue?: number; contentVersion?:'national-v0.6'; species?:string; level?:number; ability?:string;restrictedPermit?:string;signatureMove?:string };
export type TeamPower = {kind:'none'}|{kind:'mega';unitId:number;formId:string}|{kind:'tera';unitId:number;typeId:string}|{kind:'z';unitId:number;moveId:string};
export type Card = { species: string; level: number; baseStats: Stats; battleStats: Stats; types: string[]; ability: string; repeatMove: string; signatureMove: string; repeatIntervalTicks: number };
export type Config = { preset: string; seed: string; families: string[]; mega: boolean; pace: 'standard' | 'quick' };
export const familyMap = Object.fromEntries([...content.families,...fossilPack.families,...standardPack.families,...nationalPack.families].map(f => [f.id, f]));
export type Move = {id:string;role:string;range:number|null;shape:string;radius:number;maxTargets:number;windupTicks:number;recoveryTicks:number;energyCost:number;contact:boolean;sound?:boolean;bite?:boolean;punch?:boolean;canonicalName?:string;variable?:string;defenseStat?:string;adapter?:{signatureCooldownTicks?:number;description?:string};effects?:Record<string,number>;zMove?:boolean;baseMove?:string;reference:{id?:number;name?:string;type:string;category:string;power:number|null;accuracy:number|null;priority:number;pp?:number|null;effectChance?:number|null}};
export const moveMap:Record<string,Move> = Object.fromEntries([...contract.moves,...fossilPack.moves,...standardPack.moves,...nationalPack.moves].map(m => [m.id, m])) as Record<string,Move>;
export const speciesMap = {...nationalForms,...Object.fromEntries(reference.species.map(s => [s.name, s]))};
export const itemIds = contract.items.map(i => i.id);
export const colors: Record<string, string> = { water:'#67c8f4',fire:'#f39a63',grass:'#91d898',electric:'#f3d778',guardian:'#9bb7dc',striker:'#dd9cbe',normal:'#b6bbbc',rock:'#cbb695',ground:'#d1a177',poison:'#be94dc',fighting:'#dc8278',steel:'#b4d1d3',flying:'#a7c4e9',dragon:'#ac9ae9' };
export const title = (value: string) => value==='charizard-mega-x'?'Mega Charizard X':value.split('@')[0].replaceAll('-', ' ').replace(/\b\w/g, c => c.toUpperCase());
export const dexNumber = (species:string) => nationalForms[species]?.nationalId??speciesMap[species]?.id;
export const hash = (value: unknown) => bytesToHex(sha256(utf8ToBytes(typeof value === 'string' ? value : JSON.stringify(value))));
export const roll = (key: string, max = 10000) => new DataView(sha256(utf8ToBytes(key)).buffer).getUint32(0) % max;
export const legacyRulesHash = hash({content,contract,presets});
export const rulesHash = hash({legacyRulesHash,fossilPack,standardPack,nationalPack,engineHash:engineRevision.engineHash,adapterVersion:'0.6.0-alpha.2'});
export const defaultConfig = (seed = 'meadow-2026'): Config => ({preset:'leaguebound-lab',seed,families:content.families.map(f=>f.id),mega:true,pace:'standard'});
export const expansionConfig = (seed='fossil-expedition'):Config=>({...defaultConfig(seed),preset:'expansion-lab',families:standardFamilies});
export const isExpansion=(preset?:string)=>preset==='expansion-lab';
export function compileConfig(config: Config) {
  if (!['leaguebound-lab','kanto-modern','custom','expansion-lab'].includes(config.preset)) throw Error('Unsupported rules era. Choose a modern-battle preset.');
  if(isExpansion(config.preset)&&config.families.some(f=>!standardFamilies.includes(f)))throw Error('Encounter and restricted recruits cannot enter the ordinary shop.');
  if (!config.families.length || new Set(config.families).size !== config.families.length || config.families.some(f=>!familyMap[f])) throw Error('Choose at least one unique, available family.');
  if (!config.families.some(f=>familyMap[f].cost===1)) throw Error('Include a tier-1 family for opening recruits.');
  if (!config.seed.trim() || config.seed.length>80) throw Error('Seed must contain 1–80 characters.');
  if(!isExpansion(config.preset)&&config.families.some(f=>expansionFamilies.has(f)))throw Error('These recruits require the expansion rules.');
  for(const family of config.families)for(const rank of [1,2,3])validateLoadout(cardFor({id:0,family,rank,pos:null},config.preset));
  return {...config,mega:config.preset==='kanto-modern'?false:config.mega};
}
export function validateLoadout(card:Card) {
  const source=speciesMap[card.species];
  if(!source?.abilities.some(a=>a.id===card.ability))throw Error(`Unsupported ability for ${card.species}.`);
  if(moveMap[card.repeatMove]?.role!=='repeat'||moveMap[card.repeatMove].energyCost!==0||!(moveMap[card.signatureMove]?.energyCost>0)||moveMap[card.signatureMove].role==='repeat')throw Error('Invalid automatic move roles for '+card.species);
  const evidence=reference.learnsetEvidence.find(e=>e.species===card.species);
  for(const name of [card.repeatMove,card.signatureMove]) {
    const direct=standardPack.options.some(o=>o.species===card.species&&o.move===name)||(evidence&&(evidence.moves as Record<string,string[]|undefined>)[name]?.includes(presets.learnsetEligibilityVersionGroup))||[...fossilPack.evidence,...standardPack.evidence].some(e=>e.species===card.species&&e.moves.includes(name));
    const retained=presets.eligibilityEvidence.some(e=>e.species===card.species&&e.move===name&&e.via==='retained-through-evolution');
    const national=nationalPack.kits.some(k=>k.card.species===card.species&&[k.card.repeatMove,k.card.signatureMove].includes(name));
    if(!moveMap[name]||(!direct&&!retained&&!national)){const version=nationalPack.kits.find(k=>k.card.species===card.species)?.canonical.learnset.versionGroup||standardPack.evidence.find(e=>e.species===card.species)?.versionGroup||presets.learnsetEligibilityVersionGroup;throw Error(`${card.species}: ${name} is not eligible in ${version}.`);}
  }
}
export function statsFor(species:string,level:number):Stats {
  const base=speciesMap[species]?.baseStats;
  if(!base) throw Error(`Unknown form ${species}`);
  return Object.fromEntries(Object.entries(base).map(([k,v])=>[k,k==='hp'&&v===1?4:k==='hp'?(Math.floor((2*v+31)*level/100)+level+10)*4:Math.floor((2*v+31)*level/100)+5])) as Stats;
}
const exactCards=new Map<string,Card>();
for(const card of playableCards)if(!exactCards.has(card.species))exactCards.set(card.species,card);
function sourceCardFor(u:Unit):Card {
 const family=familyMap[u.family];if(!family)throw Error(`Unknown family ${u.family}`);
 if(u.species){const exact=exactCards.get(u.species);if(!exact)throw Error('This species has no validated playable kit yet.');return exact;}
 if(u.family==='eevee'&&u.rank>1)return content.eeveeBranches.find(b=>b.species===(u.branch||'flareon'))!.ranks[u.rank-2];
 return family.ranks[Math.max(0,Math.min(2,u.rank-1))];
}
export function cardFor(u:Unit,preset=u.contentVersion==='national-v0.6'?'expansion-lab':'leaguebound-lab',mega:boolean|string=false):Card {
  let card:Card=structuredClone(sourceCardFor(u));
  if(!u.species&&preset==='kanto-modern' && card.species==='magnezone') card={...card,species:'magneton',baseStats:speciesMap.magneton.baseStats,battleStats:statsFor('magneton',card.level),types:speciesMap.magneton.types};
  const untransformedSpecies=card.species;
  if(typeof mega==='string'){
    const form=standardPack.forms.find(f=>f.form===mega&&f.base===card.species);
    if(!form)throw Error('Unsupported transformation for this exact species.');
    card={...card,...structuredClone(form.card),level:card.level,battleStats:statsFor(form.form,card.level)};
  }else if(mega && card.species==='charizard' && u.rank===3) card=structuredClone(content.mega);
  if(u.level!==undefined){if(!Number.isInteger(u.level)||u.level<1||u.level>100)throw Error('Battle level must be between 1 and 100.');card.level=u.level;card.battleStats=statsFor(card.species,u.level);card.repeatIntervalTicks=Math.max(12,Math.ceil(4000/(50+card.battleStats.speed)));}
  if(u.ability&&!mega){if(!abilityOptions(card.species).some(a=>a.id===u.ability))throw Error('This ability is not supported for the selected form.');card.ability=u.ability;}
  if(u.weatherMove && (presets.optionalSignatureOverrides as Record<string,string>)[card.species]===u.weatherMove) card.signatureMove=u.weatherMove;
  if(u.signatureMove){if(!isExpansion(preset)||!standardPack.options.some(o=>o.species===untransformedSpecies&&o.move===u.signatureMove))throw Error('Unsupported signature choice for this exact form.');card.signatureMove=u.signatureMove;}
  if(u.fatigue) card.battleStats.hp=Math.floor(card.battleStats.hp*(1-0.05*Math.min(3,u.fatigue)));
  return card;
}
export function tagsFor(u:Unit):string[] {
  const locked=(u as Unit&{tiers?:Record<string,number>}).tiers;
  if(locked)return Object.keys(locked);
  if(u.contentVersion==='national-v0.6'||expansionFamilies.has(u.family)){
    const role=familyMap[u.family]?.tacticalRole?.toLowerCase();return [...sourceCardFor(u).types,...(role==='guardian'||role==='striker'?[role]:[]),...Object.keys(themeMembers).filter(tag=>themeMembers[tag].has(u.family))];
  }
  const tags=[...((contract.familyAllianceTags as Record<string,string[]>)[u.family]||[])];
  if(u.family==='eevee' && u.rank>1) tags.push(...((contract.eeveeBranchAllianceTags as Record<string,string[]>)[u.branch||'flareon']||[]));
  return tags;
}
export function alliances(units:Unit[]) {
  const expanded=units.some(u=>u.contentVersion==='national-v0.6'||expansionFamilies.has(u.family));
  const thresholdsByTag:Record<string,number[]>=expanded?Object.fromEntries([...ordinaryTypes,'guardian','striker','fossil','sound','artificial'].map(tag=>[tag,tag==='fossil'?[2,4,6]:[2,4]])):contract.allianceThresholds;
  const familiesByTag=new Map<string,Set<string>>();
  for(const unit of units)for(const tag of tagsFor(unit)){
    if(!familiesByTag.has(tag))familiesByTag.set(tag,new Set());
    familiesByTag.get(tag)!.add(unit.family);
  }
  return Object.fromEntries(Object.entries(thresholdsByTag).map(([tag,thresholds])=> {
    const count=familiesByTag.get(tag)?.size||0;
    return [tag,{count,tier:thresholds.filter(n=>n<=count).length,next:thresholds.find(n=>n>count)||thresholds.at(-1)!}];
  }));
}
export const distance=(a:number,b:number)=>Math.abs(a%8-b%8)+Math.abs(Math.floor(a/8)-Math.floor(b/8));
export const neighbors=(p:number)=>[p-8,p%8<7?p+1:-1,p+8,p%8>0?p-1:-1].filter(n=>n>=0&&n<64);
export const represented=(u:Unit)=>3**(u.rank-1);
export const portrait=(species:string,shiny=false)=>`/assets/portraits/${species}${shiny&&species==='pikachu'?'-shiny':''}.png`;
