import {Battle,type BattleResult} from '../battle';
import {battleInsights} from '../presentation/battle-insights';
import {cardFor,familyMap,hash,roll,rulesHash,title,type TeamPower,type Unit} from '../data';
import {abilityOptions,playableSpecies,evolutionRecipes,nationalForms,nationalDex} from '../content/registry';
import {exactUnit} from '../league/encounters';
import {markDex,type Profile} from '../match';
import {validatePower} from '../combat/powers';

export type CampaignNode={id:string;name:string;kind:'route'|'gym'|'rocket'|'finale';level:number;species:string[];badge?:string;capture?:string;lesson:string};
export const campaignNodes:CampaignNode[]=[
 {id:'meadow',name:'Meadow trail',kind:'route',level:25,species:['poliwag','oddish'],capture:'poliwag',lesson:'Match type advantages and protect your back line.'},
 {id:'quarry',name:'Quarry Gym',kind:'gym',level:35,species:['geodude','graveler','machop'],badge:'quarry',lesson:'Water and Grass break through Rock defenses.'},
 {id:'river',name:'River crossing',kind:'route',level:35,species:['magikarp','poliwhirl'],capture:'magikarp',lesson:'A weak first form can become a powerful partner.'},
 {id:'current',name:'Current Gym',kind:'gym',level:40,species:['wartortle','poliwhirl','lapras'],badge:'current',lesson:'Electric coverage and Water absorption change the matchup.'},
 {id:'rocket-rescue',name:'Rocket: the rescue',kind:'rocket',level:35,species:['zubat','koffing'],lesson:'Break the grunt formation and rescue a partner.'},
 {id:'grove',name:'Old grove',kind:'route',level:40,species:['shroomish','yanma','scyther'],capture:'scyther',lesson:'Bug allies support one another at close range.'},
 {id:'canopy',name:'Canopy Gym',kind:'gym',level:45,species:['ivysaur','breloom','cradily'],badge:'canopy',lesson:'Fire helps, but Cradily can withstand a burst.'},
 {id:'power-station',name:'Power station',kind:'route',level:45,species:['magnemite','joltik','toxel'],capture:'toxel',lesson:'Try a team power; one choice covers the whole team.'},
 {id:'voltage',name:'Voltage Gym',kind:'gym',level:50,species:['raichu','magneton','galvantula','toxtricity-amped'],badge:'voltage',lesson:'Ground immunity is useful, but check the opponent’s second move.'},
 {id:'rocket-duo',name:'Rocket: Jessie and James',kind:'rocket',level:50,species:['arbok','weezing','meowth','wobbuffet'],lesson:'Wobbuffet returns recent physical or special damage. Choose your targets carefully.'},
 {id:'fossil-pass',name:'Fossil pass',kind:'route',level:50,species:['omanyte','kabuto','tyrunt'],capture:'tyrunt',lesson:'Ancient Resolve rewards surviving a low-health hit; it cannot revive.'},
 {id:'frost',name:'Frost Gym',kind:'gym',level:55,species:['glalie','mamoswine','abomasnow','lapras'],badge:'frost',lesson:'Snow strengthens Ice defenses. Change the weather or attack specially.'},
 {id:'bell-tower',name:'Bell tower',kind:'route',level:55,species:['chingling','haunter','ralts'],capture:'ralts',lesson:'Sound support and status cleansing can sustain a formation.'},
 {id:'mind',name:'Mind Gym',kind:'gym',level:60,species:['alakazam','gardevoir','slowbro','claydol'],badge:'mind',lesson:'Dark and Ghost pressure special attackers; avoid Levitate with Ground moves.'},
 {id:'foundry',name:'Abandoned foundry',kind:'route',level:60,species:['beldum','honedge','tinkatuff'],capture:'beldum',lesson:'Equipped Artificial allies gain an opening shield and offensive bonus.'},
 {id:'forge',name:'Forge Gym',kind:'gym',level:65,species:['metagross','scizor','aegislash-shield','tinkaton'],badge:'forge',lesson:'Steel shields buy time; mixed damage avoids relying on one defense.'},
 {id:'rocket-boss',name:'Rocket: Giovanni',kind:'rocket',level:65,species:['persian','rhydon','nidoking'],lesson:'Defeat Giovanni and close the Rocket case. Your partners are never stolen.'},
 {id:'dragon-road',name:'Dragon road',kind:'route',level:65,species:['gabite','dragonair','pupitar'],capture:'gabite',lesson:'Dragon partners reach their full offensive bonus at level 65.'},
 {id:'summit',name:'Summit Gym',kind:'gym',level:65,species:['dragonite','garchomp','tyranitar','goodra','flygon'],badge:'summit',lesson:'Fairy and Ice coverage matter; the opposing team has several weaknesses.'},
 {id:'elite-tide',name:'Elite Four: Tide',kind:'finale',level:65,species:['blastoise','gyarados','lapras','poliwrath','omastar'],lesson:'First final battle. A free Center checkpoint follows each victory.'},
 {id:'elite-echo',name:'Elite Four: Echo',kind:'finale',level:65,species:['exploud','chimecho','chatot','toxtricity-amped','gengar'],lesson:'Disrupt the Sound formation or bring Soundproof.'},
 {id:'elite-forge',name:'Elite Four: Forge',kind:'finale',level:65,species:['metagross','porygon-z','golurk','claydol','magnezone'],lesson:'Artificial does not add extra held-item slots. Focus vulnerable partners.'},
 {id:'elite-dusk',name:'Elite Four: Dusk',kind:'finale',level:65,species:['honchkrow','houndoom','weavile','zoroark','kingambit'],lesson:'Dark critical pressure rewards sturdy positioning.'},
 {id:'champion',name:'Regional Champion',kind:'finale',level:65,species:['charizard','greninja','garchomp','gardevoir','metagross','pikachu'],lesson:'Use everything you learned. This is the final battle of the region.'},
];
export type JourneyReport={
 id:string;hash:string;opponent:string;outcome:'Victory'|'Defeat'|'Draw';expedition?:string;
 moment:string;observations:string[];badge?:string;previousCapacity:number;slots:number;deployed:number;
 catchState?:'offered'|'retry'|'escaped'|'caught'|'skipped';capture?:string;rewards:string[];
};
export type Campaign={version:1;report?:JourneyReport;rulesHash:string;archivedAttempts?:{rulesHash:string;pending:unknown;team:Unit[]}[];seed:string;node:number;attempt:number;nextId:number;team:Unit[];badges:string[];bag:string[];claims:string[];power:TeamPower;completed:boolean;research:Record<string,number>;hiddenUnlocked:string[];pending?:{id:string;node:string;kind:'campaign'|'excursion';capture?:string;camp:boolean};capture?:{species:string;id:string;attempts:number};excursion?:{species:string;level:number};egg?:{species:string;steps:number;id:string};fossil?:{id:string;phase:'excavated'|'identified'};camp?:'prepared';lastResult?:string;balls:number;greatBalls:number;};
export function startCampaign(profile:Profile){
 if(profile.campaign)return profile.campaign;
 const team=['bulbasaur','charmander','squirtle'].map((species,i)=>exactUnit(species,35,60000+i,[35,44,53][i]));
 profile.campaign={version:1,rulesHash,seed:'indigo-national',node:0,attempt:0,nextId:60003,team,badges:[],bag:[],claims:[],power:{kind:'none'},completed:false,research:{},hiddenUnlocked:[],balls:3,greatBalls:1};
 for(const u of team)markDex(profile,u.species!,'caught',`national-starter:${u.species}`,profile.campaign.seed);
 return profile.campaign;
}
export const campaignLevel=(j:Campaign)=>Math.min(65,35+j.badges.length*5);
export const campaignCapacity=(j:Campaign)=>Math.min(6,3+Math.floor(j.badges.length/2));
export function campaignEnemies(j:Campaign){
 if(j.excursion)return [exactUnit(j.excursion.species,j.excursion.level,200000,20)];
 const node=campaignNodes[j.node];if(!node)return [];
 return node.species.map((species,i)=>exactUnit(species,node.id==='rocket-duo'&&species==='wobbuffet'?45:node.level,200000+i,[26,29,18,21,10,13][i]));
}
export function startExcursion(profile:Profile,species:string){
 const j=startCampaign(profile);if(j.pending)throw Error('Finish the current battle first.');
 if(!playableSpecies.has(species)||species.includes('-mega')||species==='aegislash-blade')throw Error('This exact ordinary form has no enabled encounter pack.');
 if(j.capture&&j.report)j.report.catchState='skipped';
 j.excursion={species,level:campaignLevel(j)};j.capture=undefined;
}
export function campaignBattle(profile:Profile){
 const j=startCampaign(profile);if(j.completed&&!j.excursion)throw Error('Region complete. Choose an expedition from the National Pokédex.');
 if(!j.team.length)throw Error('Choose at least one partner.');
 if(j.team.length>campaignCapacity(j))throw Error('Too many partners for the current campaign capacity.');
 if(!j.pending){j.capture=undefined;j.report=undefined;const node=campaignNodes[j.node];j.pending={id:`${j.seed}:attempt:${j.attempt++}`,node:node?.id||'expedition',kind:j.excursion?'excursion':'campaign',capture:j.excursion?.species||node?.capture,camp:j.camp==='prepared'};j.camp=undefined;}
 const teams:[Unit[],Unit[]]=[j.team.map(u=>({...u,level:campaignLevel(j)})),campaignEnemies(j)];
 const battle=new Battle({seed:j.seed,id:j.pending.id,preset:'expansion-lab',teams,powers:[j.badges.length>=3?j.power:{kind:'none'}]});
 if(j.pending.camp)for(const actor of battle.actors.filter(a=>a.team===0))battle.shield(actor,'camp',.05,120);
 // The opening snapshot includes the camp shield; source stats and damage rules are unchanged.
 battle.frames=[];battle.capture();return battle.run();
}
export function settleCampaign(profile:Profile,result:BattleResult){
 const j=profile.campaign!,pending=j.pending;if(!pending||profile.receipts.includes(pending.id))return;
 if(result.input.id!==pending.id)throw Error('Battle does not match the saved campaign attempt.');
 const previousCapacity=campaignCapacity(j),node=campaignNodes[j.node];
 const badgeCount=j.badges.length,egg=j.egg?.species;
 const expedition=pending.kind==='excursion'?pending.capture:undefined;
 const insights=battleInsights(result);
 const threat=insights.matchups.find(hit=>!hit.own&&hit.factor>1);
 const advantage=insights.matchups.find(hit=>hit.own&&hit.factor>1);
 const hit=result.winner===0?advantage:threat;
 const moment=hit?title(hit.type)+' from '+hit.attacker+' hit '+hit.target+' at ×'+hit.factor+' effectiveness.':insights.contributions[0]||insights.coverage[0]||insights.formation;
 profile.receipts.push(pending.id);
 const deployed=new Set(result.input.teams[0].map(u=>cardFor(u,'expansion-lab').species));
 for(const species of deployed)j.research[species]=(j.research[species]||0)+1;
 if(j.egg){j.egg.steps=Math.min(3,j.egg.steps+1);if(j.egg.steps===3){markDex(profile,j.egg.species,'caught',j.egg.id+':hatched',j.seed);j.egg=undefined;}}
 j.team.forEach(u=>{if(!result.survivors.some(a=>a.id===u.id))u.fatigue=Math.min(3,(u.fatigue||0)+1);});
 const won=result.winner===0;j.lastResult=won?'Victory':'Defeat';
 if(won){
  if(pending.capture)j.capture={species:pending.capture,id:pending.id+':capture',attempts:0};
  if(pending.kind==='campaign'){
   const node=campaignNodes[j.node],receipt=`${j.seed}:node:${node.id}`;
   if(!profile.receipts.includes(receipt)){
    profile.receipts.push(receipt);
    if(node.badge){if(!j.badges.includes(node.badge))j.badges.push(node.badge);if(!profile.badges.includes(node.badge))profile.badges.push(node.badge);profile.research+=20;}
    if(node.id==='rocket-rescue')j.claims.push('recruit-choice');
    if(node.id==='rocket-duo')j.claims.push('item-choice');
    if(node.id==='rocket-boss')profile.receipts.push('cosmetic:rocket-case-complete');
   }
   j.node++;j.completed=j.node>=campaignNodes.length;
  }
 }
 j.team.forEach(u=>u.level=campaignLevel(j));
 const rewards:string[]=[];
 if(egg&&!j.egg)rewards.push(title(egg)+' hatched');
 if(j.badges.length>badgeCount)rewards.push('+20 research');
 if(won&&!expedition){
  if(node.id==='rocket-rescue')rewards.push('Choose a rescue partner');
  if(node.id==='rocket-duo')rewards.push('Choose a held item');
  if(node.id==='rocket-boss')rewards.push('Rocket case closed');
 }
 j.report={id:pending.id,hash:result.hash,opponent:expedition?title(expedition)+' expedition':node.name,
  outcome:won?'Victory':result.winner===null?'Draw':'Defeat',expedition,moment,rewards,
  observations:[...new Set([insights.formation,...insights.powers,...insights.contributions,...insights.coverage,...insights.immune])].filter(s=>s!==moment).slice(0,8),
  previousCapacity,slots:campaignCapacity(j),deployed:result.input.teams[0].length,
  badge:j.badges.length>badgeCount?node.badge:undefined,capture:won?pending.capture:undefined,
  catchState:won&&pending.capture?'offered':undefined};
 j.pending=undefined;if(pending.kind==='excursion')j.excursion=undefined;
}
export function campaignCatch(profile:Profile,great=false){
 const j=profile.campaign!,capture=j.capture;if(!capture)return 'No capture is waiting.';
 if(great?j.greatBalls<=0:j.balls<=0)return 'Visit a Center to refill your Poké Balls.';if(great)j.greatBalls--;else j.balls--;
 const attempt=capture.attempts++;
 const source=nationalForms[capture.species];
 // A retryable League capture adapter; source capture rate does not masquerade as a cartridge formula.
 const rate=nationalDex.find(s=>s.id===source?.nationalId)?.captureRate||45;
 const chance=Math.min(90,Math.max(35,Math.floor(rate/3)+35)+(great?15:0));
 if(roll(`${j.seed}|${capture.id}|${attempt}`,100)<chance){markDex(profile,capture.species,'caught',capture.id,j.seed);if(j.report)j.report.catchState='caught';j.capture=undefined;return 'Caught! Choose this partner from your collection.';}
 if(j.report)j.report.catchState=capture.attempts>=2?'escaped':'retry';
 if(capture.attempts>=2)j.capture=undefined;
 return capture.attempts>=2?'It escaped. Repeat its expedition for another chance.':'It escaped. One immediate retry remains.';
}
export function campaignCenter(profile:Profile){
 const j=startCampaign(profile);if(j.pending)throw Error('Finish the active encounter first.');
 j.team.forEach(u=>u.fatigue=0);j.balls=3;j.greatBalls=1;
 for(const [species,count] of Object.entries(j.research))if(count>=3&&!j.hiddenUnlocked.includes(species)){j.hiddenUnlocked.push(species);const receipt=`hidden-research:${species}`;if(!profile.receipts.includes(receipt))profile.receipts.push(receipt);}
}
export function campaignAdd(profile:Profile,species:string){
 const j=startCampaign(profile);if(j.pending)throw Error('Finish the active encounter first.');
 if(!(profile.dex[species]?.caught||profile.dex[species]?.evolved)||!playableSpecies.has(species))throw Error('Catch or evolve an enabled partner first.');
 if(j.team.length>=campaignCapacity(j))throw Error('Team full. Rest a partner before adding another.');
 if(j.team.some(u=>u.species===species))throw Error('That species is already on your team.');
 const positions=[35,36,43,44,51,52],unit=exactUnit(species,campaignLevel(j),j.nextId++,positions.find(pos=>!j.team.some(u=>u.pos===pos))!);j.team.push(unit);
}
export function campaignRemove(profile:Profile,id:number){const j=profile.campaign!;if(j.pending)throw Error('Finish the active encounter first.');const u=j.team.find(u=>u.id===id);if(u?.item)j.bag.push(u.item);j.team=j.team.filter(u=>u.id!==id);if(j.power.kind!=='none'&&j.power.unitId===id)j.power={kind:'none'};}
export function campaignAbility(profile:Profile,id:number,value:string){
 const j=profile.campaign!,unit=j.team.find(u=>u.id===id);if(j.pending||!unit)throw Error('Choose a partner outside combat.');
 const species=cardFor({...unit,ability:undefined},'expansion-lab').species,choice=abilityOptions(species).find(a=>a.id===value);
 if(!choice||(choice.hidden&&!j.hiddenUnlocked.includes(species)))throw Error('Hidden Abilities unlock after three encounters with this species, then a Center visit.');unit.ability=value;
}
export function campaignPower(profile:Profile,power:TeamPower){const j=profile.campaign!;if(j.pending||j.badges.length<3)throw Error('Team powers unlock after the third badge.');validatePower(power,j.team,'expansion-lab');j.power=power;}
export function campaignEvolve(profile:Profile,id:number,to:string){
 const j=profile.campaign!,unit=j.team.find(u=>u.id===id);if(j.pending||!unit)throw Error('Visit the Center outside an active encounter.');
 const species=cardFor(unit,'expansion-lab').species,recipe=evolutionRecipes.find(r=>r.from===species&&r.to===to);
 if(!recipe)throw Error('No enabled evolution recipe for this exact species.');
 if(j.team.some(other=>other.id!==id&&cardFor(other,'expansion-lab').species===to))throw Error('That species is already on your team. Rest a partner before evolving.');
 if(campaignLevel(j)<recipe.adapter.minimumLevel||j.badges.length<recipe.adapter.minimumBadges)throw Error(`Requires level ${recipe.adapter.minimumLevel} and ${recipe.adapter.minimumBadges} badges.`);
 if(profile.research<recipe.adapter.researchCost)throw Error(`The Center catalyst costs ${recipe.adapter.researchCost} research.`);
 const receipt=`${j.seed}:evolve:${unit.id}:${to}`;if(profile.receipts.includes(receipt))throw Error('This evolution was already recorded.');
 const evolved=exactUnit(to,campaignLevel(j),unit.id,unit.pos);evolved.item=unit.item;evolved.fatigue=unit.fatigue;
 profile.research-=recipe.adapter.researchCost;Object.assign(unit,evolved,{ability:undefined,signatureMove:undefined});
 markDex(profile,to,'evolved',receipt,j.seed);if(j.power.kind!=='none'&&j.power.unitId===id)j.power={kind:'none'};
}
export function campaignActivity(profile:Profile,action:string,value?:string){
 const j=startCampaign(profile);if(j.pending)throw Error('Finish the active encounter first.');
 const chapter=j.badges.length,once=(name:string)=>{const key=`${j.seed}:activity:${chapter}:${name}`;if(profile.receipts.includes(key))throw Error('This activity reward was already claimed in this chapter.');profile.receipts.push(key);return key;};
 if(action==='camp-recover'){campaignCenter(profile);j.camp=undefined;}
 else if(action==='camp-prepare')j.camp='prepared';
 else if(action==='garden'){once('garden');(j.bag.length<12?j.bag:j.claims).push('sitrus-berry');}
 else if(action==='nursery'){
  if(j.egg)throw Error('Your current egg is still hatching.');if(!['riolu','togepi','toxel'].includes(value||''))throw Error('Choose an offered egg.');j.egg={species:value!,steps:0,id:once('nursery')};
 }else if(action==='excavate'){if(j.fossil)throw Error('Restore the current fossil first.');j.fossil={id:once('fossil'),phase:'excavated'};}
 else if(action==='identify'){if(!j.fossil)throw Error('Excavate a fossil first.');j.fossil.phase='identified';}
 else if(action==='restore'){if(j.fossil?.phase!=='identified'||!['omanyte','kabuto','lileep','anorith','cranidos','shieldon','tyrunt','aerodactyl'].includes(value||''))throw Error('Choose a supported identified fossil.');markDex(profile,value!,'caught',j.fossil.id+':restored',j.seed);j.fossil=undefined;}
 else if(action==='fish'){if(!['poliwag','magikarp','lapras','omanyte'].includes(value||''))throw Error('Choose a fishing destination.');startExcursion(profile,value!);}
 else if(action==='rocket-recruit'){const index=j.claims.indexOf('recruit-choice');if(index<0||!['pikachu','growlithe','eevee'].includes(value||''))throw Error('No recruit choice is waiting.');j.claims.splice(index,1);markDex(profile,value!,'caught',j.seed+':rocket-recruit',j.seed);}
 else if(action==='rocket-item'){const index=j.claims.indexOf('item-choice');if(index<0||!['leftovers','focus-sash','assault-vest'].includes(value||''))throw Error('No item choice is waiting.');j.claims.splice(index,1);(j.bag.length<12?j.bag:j.claims).push(value!);}
 else throw Error('Unknown activity.');
}
