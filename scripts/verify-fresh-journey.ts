import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {newProfile,saveEnvelope,loadEnvelope} from '../src/match';
import {startCampaign,campaignBattle,settleCampaign,campaignCatch,campaignCenter,campaignEvolve,campaignAdd,campaignRemove,campaignActivity,campaignCapacity,campaignLevel,campaignPower,campaignNodes,campaignEnemies} from '../src/journey/campaign';
import {evolutionRecipes} from '../src/content/registry';
import {cardFor,moveMap,rulesHash,reference} from '../src/data';
import {chooseBotItem} from '../src/league/bots';
import {exactUnit} from '../src/league/encounters';

let profile=newProfile();startCampaign(profile);
const results:unknown[]=[],losses:Record<string,number>={};
function prospective(species:string){
 const j=profile.campaign!;let target=species,budget=profile.research;
 for(let step=0;step<3;step++){const r=evolutionRecipes.find(r=>r.from===target&&r.adapter.minimumLevel<=campaignLevel(j)&&r.adapter.minimumBadges<=j.badges.length&&r.adapter.researchCost<=budget);if(!r)break;target=r.to;budget-=r.adapter.researchCost;}
 return target;
}
for(let attempt=0;attempt<90&&!profile.campaign!.completed;attempt++){
 const j=profile.campaign!;campaignCenter(profile);
 // Only normal starter/capture/reward APIs supply this collection. No injected catches, levels or wins.
 for(const name of ['garden','camp-prepare'])try{campaignActivity(profile,name);}catch{}
 if(j.claims.includes('recruit-choice'))campaignActivity(profile,'rocket-recruit','eevee');
 if(j.claims.includes('item-choice'))campaignActivity(profile,'rocket-item','leftovers');
 const owned=Object.keys(profile.dex).filter(s=>profile.dex[s].caught||profile.dex[s].evolved),targets=campaignEnemies(j).map(u=>cardFor(u,'expansion-lab'));
 const chart=reference.typeEffectivenessPercent as Record<string,Record<string,number>>;
 const candidates=owned.map(species=>{
  const evolved=prospective(species),unit=exactUnit(evolved,campaignLevel(j),0,35),card=cardFor(unit,'expansion-lab');
  const stats=card.battleStats,base=stats.hp/4+stats.attack+stats.defense+stats.specialAttack+stats.specialDefense+stats.speed;
  const coverage=targets.reduce((n,t)=>n+Math.max(...[card.repeatMove,card.signatureMove].map(id=>moveMap[id].reference.category==='status'?0:t.types.reduce((v,type)=>v*chart[moveMap[id].reference.type][type]/100,1))),0)/Math.max(1,targets.length);
  return {species,evolved,unit,card,score:base+coverage*120};
 }).sort((a,b)=>b.score-a.score||a.species.localeCompare(b.species));
 const selected:typeof candidates=[];
 while(selected.length<campaignCapacity(j)){
  const next=candidates.filter(c=>!selected.some(s=>s.unit.family===c.unit.family)).sort((a,b)=>{
   const score=(c:typeof a)=>c.score-c.card.types.filter(type=>selected.some(s=>s.card.types.includes(type))).length*45;
   return score(b)-score(a)||a.species.localeCompare(b.species);
  })[0];if(!next)break;selected.push(next);
 }
 for(const unit of [...j.team])if(!selected.some(c=>c.evolved===unit.species||c.species===unit.species))campaignRemove(profile,unit.id);
 for(const choice of selected)if(!j.team.some(u=>u.species===choice.evolved||u.species===choice.species))campaignAdd(profile,choice.species);
 for(const unit of j.team){
  for(let step=0;step<3;step++){
   const recipe=evolutionRecipes.find(r=>r.from===unit.species&&r.adapter.minimumLevel<=campaignLevel(j)&&r.adapter.minimumBadges<=j.badges.length&&r.adapter.researchCost<=profile.research);
   if(!recipe)break;campaignEvolve(profile,unit.id,recipe.to);
  }
  if(!unit.item){const index=chooseBotItem(unit,j.bag,'expansion-lab');if(index>=0)unit.item=j.bag.splice(index,1)[0];}
 }
 if(j.badges.length>=3){const ace=j.team.find(u=>moveMap[cardFor(u,'expansion-lab').signatureMove].reference.category!=='status');if(ace)campaignPower(profile,{kind:'tera',unitId:ace.id,typeId:moveMap[cardFor(ace,'expansion-lab').signatureMove].reference.type});}
 const node=campaignNodes[j.node],team=j.team.map(u=>({species:u.species,item:u.item,level:u.level})),result=campaignBattle(profile);
 settleCampaign(profile,result);
 const capture=j.capture?.species;while(j.capture&&(j.capture.attempts<2))campaignCatch(profile,j.greatBalls>0);
 results.push({node:node.id,team,winner:result.winner,hash:result.hash,capture,caught:capture?!!profile.dex[capture]?.caught:undefined,badges:j.badges.length});
 const restored=loadEnvelope(saveEnvelope(profile)).profile;
 assert.deepEqual(restored.dex,profile.dex);assert.deepEqual(restored.campaign?.badges,j.badges);profile=restored;
 console.log(`${node.id}: ${result.winner===0?'win':'loss'}; ${j.badges.length} badges`);
 if(result.winner!==0&&(losses[node.id]=(losses[node.id]||0)+1)>=3)break;
}
const report={executedAt:new Date().toISOString(),rulesHash,policy:'legal collection / family-diverse matchup selection / source-condition evolutions',completed:profile.campaign!.completed,badges:profile.campaign!.badges,results,profile,limitations:['Executed simulation and storage APIs from a newProfile; not a browser playthrough or human onboarding.','One deterministic acquisition/evolution policy; not proof of every viable route.']};
mkdirSync('design/recovery-audit-2026-10-26',{recursive:true});writeFileSync(process.argv[2]||'design/recovery-audit-2026-10-26/fresh-journey-matchup.json',JSON.stringify(report,null,2)+'\n');
if(!report.completed)process.exitCode=1;
