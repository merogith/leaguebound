import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {cardFor,familyMap,moveMap,reference,title} from '../src/data.ts';
import {stockInvariant} from '../src/match.ts';
import {evolutionRecipes} from '../src/content/registry.ts';
import {campaignCapacity,campaignLevel,campaignEnemies,campaignNodes} from '../src/journey/campaign.ts';
import {exactUnit} from '../src/league/encounters.ts';
import {chooseBotItem,recruitScore} from '../src/league/bots.ts';

const state=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
async function details(page,name){
 const element=page.locator('details').filter({has:page.getByText(name,{exact:true})});
 if(!await element.evaluate(e=>e.open))await element.locator('summary').click();
}
async function speed(page){
 const control=page.locator('button[title="Playback speed"]');
 while(await control.innerText()!=='4×')await control.click();
}
async function pause(page){const control=page.getByRole('button',{name:'Pause',exact:true});if(await control.count())await control.click();}
async function selectUnit(page,index){
 await page.getByRole('button',{name:'Open formation controls',exact:true}).click();
 const formation=page.getByRole('dialog',{name:'Position your team',exact:true});
 await formation.locator('.formation-units button').nth(index).click();
 await formation.getByRole('button',{name:'Close dialog'}).click();
}

export async function completeLeague(page,{open,output}){
 await open(page);await page.getByRole('button',{name:'Enter the League',exact:false}).click();
 const setup=page.getByRole('dialog',{name:'Enter the League',exact:true});
 await details(page,'Other rulesets & match seed');await setup.getByLabel('Match seed').fill('recovery-browser-complete');
 await setup.getByRole('button',{name:'Start a new League',exact:false}).click();
 await pause(page);await speed(page);
 const rounds=[];let powerAutoDeployChecked=false;
 for(let guard=0;guard<30;guard++){
  let saved=await state(page),m=saved.match;
  if(m.phase==='finished')break;
  assert.equal(m.phase,'prepare');stockInvariant(m);
  await pause(page);
  // Decisions inspect public state, then use actual shop controls. No injected units/gold/results.
  for(let pass=0;pass<3;pass++){
   for(let buys=0;buys<5;buys++){
    m=(await state(page)).match;const s=m.seats[0];
    const options=s.shop.map((family,index)=>({family,index})).filter(o=>o.family&&familyMap[o.family].cost<=s.gold&&(s.units.length<s.level||s.gold>=familyMap[o.family].cost+4)).sort((a,b)=>recruitScore(m,s,b.family,'reroll')-recruitScore(m,s,a.family,'reroll'));
    const next=options[0];if(!next)break;
    const before=s.units.reduce((n,u)=>n+3**(u.rank-1),0);
    await page.locator('.shop-card').nth(next.index).click();
    const branch=page.getByRole('dialog',{name:'Choose Eevee’s path',exact:true});
    if(await branch.count())await branch.locator('.choice-cards button').first().click();
    const after=(await state(page)).match.seats[0].units.reduce((n,u)=>n+3**(u.rank-1),0);
    if(after===before)break; // A full bench may legally reject a recruit.
   }
   m=(await state(page)).match;
   if(pass<2&&m.seats[0].gold>=12)await page.getByRole('button',{name:/Reroll/}).click();else break;
  }
  for(let i=0;i<12;i++){
   m=(await state(page)).match;if(m.seats[0].gold<16||m.seats[0].level===9)break;
   await page.getByRole('button',{name:/^◇ Train/}).click();
  }
  await page.getByRole('button',{name:'Auto deploy',exact:true}).click();
  m=(await state(page)).match;let s=m.seats[0];
  for(const unit of s.units.filter(u=>u.pos!==null&&!u.item)){
   const index=chooseBotItem(unit,s.bag,m.config.preset);if(index<0)continue;
   await selectUnit(page,s.units.findIndex(u=>u.id===unit.id));
   await page.getByRole('button',{name:/^Bag ·/}).click();
   const bag=page.getByRole('dialog',{name:'Your held items',exact:true});
   await bag.locator('.item-list button').nth(index).click();
   const confirm=page.getByRole('button',{name:'Equip with status move disabled',exact:true});if(await confirm.count())await confirm.click();
   await page.getByRole('dialog',{name:'Your held items',exact:true}).getByRole('button',{name:'Close dialog'}).click();
   s=(await state(page)).match.seats[0];
  }
  if(m.megaUnlocked){
   const reserve=s.units.findIndex(u=>u.pos===null);
   if(!powerAutoDeployChecked&&reserve>=0){
    await page.getByRole('button',{name:'Open formation controls',exact:true}).click();
    const formation=page.getByRole('dialog',{name:'Position your team',exact:true});
    await formation.locator('.formation-units button').nth(reserve).click();
    const occupied=s.units.find(u=>u.pos!==null).pos;
    await formation.getByRole('button',{name:`Place selected Pokémon on ${'ABCDEFGH'[occupied%8]}${Math.floor(occupied/8)+1}`,exact:true}).click();
    await formation.getByRole('button',{name:'Close dialog'}).click();
    await page.getByRole('region',{name:'Team power'}).waitFor();await page.getByRole('button',{name:'Tera',exact:true}).click();
    assert.equal((await state(page)).match.seats[0].power.kind,'tera');
    await page.getByRole('button',{name:'Auto deploy',exact:true}).click();
    s=(await state(page)).match.seats[0];assert.equal(s.units[reserve].pos,null);assert.equal(s.power.kind,'none','Auto deploy must cancel the benched partner’s power.');
    powerAutoDeployChecked=true;
   }
   const ace=s.units.findIndex(u=>u.pos!==null);await selectUnit(page,ace);
   await page.getByRole('region',{name:'Team power'}).waitFor();await page.getByRole('button',{name:'Tera',exact:true}).click();
  }
  // Scouting is a real view change, not a separate mutable team.
  if(m.round===3){
   const before=(await state(page)).match.seats[0].units;
   await page.locator('.standings .trainer').filter({hasNotText:'YOU'}).first().click();
   await page.getByRole('button',{name:'Return to my arena',exact:false}).click();
   assert.deepEqual((await state(page)).match.seats[0].units,before);
  }
  await page.getByRole('button',{name:'Ready to battle',exact:false}).click();
  await page.getByRole('dialog').filter({has:page.locator('.damage-table,.final-standings')}).waitFor({timeout:180000});
  saved=await state(page);stockInvariant(saved.match);
  rounds.push({round:m.round,phase:saved.match.phase,hp:saved.match.seats[0].hp,team:s.units.map(u=>({family:u.family,rank:u.rank})),power:s.power});
  writeFileSync(`${output}/league-playthrough.json`,JSON.stringify({completed:false,rounds},null,2)+'\n');
  console.log(`League UI round ${m.round}: ${saved.match.lastResult}, ${saved.match.seats[0].hp} HP`);
  if(saved.match.phase==='finished')break;
  await page.getByRole('dialog').getByRole('button',{name:'Continue',exact:false}).click();
  for(let claims=0;claims<8;claims++){
   saved=await state(page);if(saved.match.phase!=='reward')break;
   const reward=page.getByRole('dialog'),offer=saved.match.rewards[0];
   if(offer.kind==='catch')await reward.getByRole('button',{name:/Take .* gold instead/}).click();
   else await reward.locator('.choice-cards button').first().click();
   stockInvariant((await state(page)).match);
  }
 }
 const saved=await state(page);assert.equal(saved.match.phase,'finished');
 assert.equal(powerAutoDeployChecked,true,'The whole-League UI run must exercise power cancellation through Auto deploy.');
 assert.equal(saved.match.rankings.length,8);assert.equal(new Set(saved.match.rankings).size,8);stockInvariant(saved.match);
 assert.equal(saved.profile.matches,1);assert.equal(new Set(saved.profile.receipts).size,saved.profile.receipts.length);
 await page.getByRole('dialog').filter({has:page.locator('.final-standings')}).waitFor();
 writeFileSync(`${output}/league-playthrough.json`,JSON.stringify({completed:true,powerAutoDeployChecked,rounds,finalMatch:saved.match,profile:saved.profile,limitations:['One deterministic legal UI policy; includes actual bot completion if the human seat is eliminated.']},null,2)+'\n');
 await page.reload();await page.getByRole('button',{name:'Watch a battle',exact:false}).waitFor();
 const restored=await state(page);assert.deepEqual(restored.profile,saved.profile);assert.equal(restored.match.phase,'finished');stockInvariant(restored.match);
}

function journeyChoices(profile){
 const j=profile.campaign,targets=campaignEnemies(j).map(u=>cardFor(u,'expansion-lab')),chart=reference.typeEffectivenessPercent;
 const prospective=species=>{let target=species,budget=profile.research;for(let n=0;n<3;n++){const recipe=evolutionRecipes.find(r=>r.from===target&&r.adapter.minimumLevel<=campaignLevel(j)&&r.adapter.minimumBadges<=j.badges.length&&r.adapter.researchCost<=budget);if(!recipe)break;target=recipe.to;budget-=recipe.adapter.researchCost;}return target;};
 const candidates=Object.keys(profile.dex).filter(s=>profile.dex[s].caught||profile.dex[s].evolved).map(species=>{
  const evolved=prospective(species),unit=exactUnit(evolved,campaignLevel(j),0,35),card=cardFor(unit,'expansion-lab'),stats=card.battleStats;
  const coverage=targets.reduce((n,t)=>n+Math.max(...[card.repeatMove,card.signatureMove].map(id=>moveMap[id].reference.category==='status'?0:t.types.reduce((v,type)=>v*chart[moveMap[id].reference.type][type]/100,1))),0)/Math.max(1,targets.length);
  return {species,evolved,unit,card,score:stats.hp/4+stats.attack+stats.defense+stats.specialAttack+stats.specialDefense+stats.speed+coverage*120};
 });
 const chosen=[];while(chosen.length<campaignCapacity(j)){
  const score=c=>c.score-c.card.types.filter(type=>chosen.some(s=>s.card.types.includes(type))).length*45;
  const next=candidates.filter(c=>!chosen.some(s=>s.unit.family===c.unit.family)).sort((a,b)=>score(b)-score(a)||a.species.localeCompare(b.species))[0];
  if(!next)break;chosen.push(next);
 }return chosen;
}

export async function freshJourney(page,{open,output}){
 await open(page);await page.locator('.camp-nav').getByRole('button',{name:/^Journey/}).click();
 let panel=page.getByRole('dialog',{name:'Indigo Journey',exact:true});await panel.waitFor();
 await panel.getByRole('button',{name:'Close dialog'}).click();await speed(page);
 await page.getByRole('button',{name:'Journey map & Center',exact:true}).click();
 const results=[];let reloaded=false;
 for(let attempt=0;attempt<60;attempt++){
  let saved=await state(page),j=saved.profile.campaign;if(j.completed)break;
  await panel.getByRole('button',{name:'Pokémon Center · free recovery',exact:true}).click();
  await panel.getByRole('tab',{name:'Activities',exact:true}).click();
  const gardenKey=`${j.seed}:activity:${j.badges.length}:garden`;
  if(!saved.profile.receipts.includes(gardenKey))await panel.getByRole('button',{name:'Garden · Sitrus Berry',exact:true}).click();
  await panel.getByRole('button',{name:'Prepare · 5% opening shield',exact:true}).click();
  if(j.claims.includes('recruit-choice'))await panel.locator('.info-note').filter({hasText:'Rocket rescue reward'}).getByRole('button',{name:'Eevee',exact:true}).click();
  if(j.claims.includes('item-choice'))await panel.locator('.info-note').filter({hasText:'Jessie and James reward'}).getByRole('button',{name:'Leftovers',exact:true}).click();
  saved=await state(page);const chosen=journeyChoices(saved.profile);
  await panel.getByRole('tab',{name:'Team',exact:true}).click();
  for(const unit of [...saved.profile.campaign.team])if(!chosen.some(c=>c.evolved===unit.species||c.species===unit.species)){
   j=(await state(page)).profile.campaign;
   await panel.locator('.campaign-team>div').nth(j.team.findIndex(u=>u.id===unit.id)).getByRole('button',{name:'Rest partner',exact:true}).click();
  }
  for(const choice of chosen){
   j=(await state(page)).profile.campaign;
   if(!j.team.some(u=>u.species===choice.evolved||u.species===choice.species))await panel.getByRole('button',{name:`${title(choice.species)} ＋`,exact:true}).click();
  }
  j=(await state(page)).profile.campaign;
  for(let index=0;index<j.team.length;index++){
   for(let step=0;step<3;step++){
    saved=await state(page);j=saved.profile.campaign;
    const recipe=evolutionRecipes.find(r=>r.from===j.team[index].species&&r.adapter.minimumLevel<=campaignLevel(j)&&r.adapter.minimumBadges<=j.badges.length&&r.adapter.researchCost<=saved.profile.research);
    if(!recipe)break;
    await panel.locator('.campaign-team>div').nth(index).getByRole('button',{name:`Evolve to ${title(recipe.to)} ·`,exact:false}).click();
   }
   j=(await state(page)).profile.campaign;const unit=j.team[index],item=chooseBotItem(unit,j.bag,'expansion-lab');
   if(!unit.item&&item>=0)await panel.locator('.campaign-team>div').nth(index).getByRole('combobox').selectOption(j.bag[item]);
  }
  j=(await state(page)).profile.campaign;
  if(j.badges.length>=3){
   const ace=j.team.findIndex(u=>moveMap[cardFor(u,'expansion-lab').signatureMove].reference.category!=='status');
   await panel.getByRole('button',{name:'Close dialog'}).click();await selectUnit(page,ace);
   await page.getByRole('region',{name:'Team power'}).waitFor();
   await details(page,'Change Tera type');await page.getByRole('combobox',{name:'Tera type',exact:true}).selectOption(moveMap[cardFor(j.team[ace],'expansion-lab').signatureMove].reference.type);
   await page.getByRole('button',{name:'Tera',exact:true}).click();
   await page.getByRole('button',{name:'Journey map & Center',exact:true}).click();
  }
  const node=campaignNodes[j.node],before=(await state(page)).profile.campaign;
  await panel.getByRole('button',{name:'Start encounter',exact:false}).click();
  await panel.waitFor({state:'hidden'});await panel.waitFor({timeout:120000});
  saved=await state(page);j=saved.profile.campaign;
  results.push({node:node.id,winner:j.lastResult,badges:j.badges.length,team:before.team,power:before.power});
  console.log(`Journey UI ${node.id}: ${j.lastResult}, ${j.badges.length} badges`);
  while(j.capture&&(j.balls>0||j.greatBalls>0)){
   await panel.getByRole('button',{name:j.greatBalls>0?/^Great Ball ·/:/^Poké Ball ·/}).click();j=(await state(page)).profile.campaign;
  }
  writeFileSync(`${output}/journey-playthrough.json`,JSON.stringify({completed:j.completed,results,profile:(await state(page)).profile},null,2)+'\n');
  if(!reloaded&&j.badges.length>=2){
   const beforeReload=(await state(page)).profile;await page.reload();await page.getByRole('button',{name:'Watch a battle',exact:false}).waitFor();
   assert.deepEqual((await state(page)).profile,beforeReload);
   await page.locator('.camp-nav').getByRole('button',{name:/^Journey/}).click();await panel.waitFor();
   await panel.getByRole('button',{name:'Close dialog'}).click();await speed(page);
   await page.getByRole('button',{name:'Journey map & Center',exact:true}).click();reloaded=true;
  }
  if(results.filter(r=>r.node===node.id&&r.winner!=='Victory').length>=3)assert.fail(`Journey policy stalled at ${node.id}.`);
 }
 const saved=await state(page);assert.equal(saved.profile.campaign.completed,true);assert.equal(saved.profile.campaign.badges.length,8);
 assert.equal(new Set(saved.profile.receipts).size,saved.profile.receipts.length);
 assert.equal(results.filter(r=>r.node.startsWith('rocket-')&&r.winner==='Victory').length,3);
 assert.equal(results.filter(r=>campaignNodes.find(n=>n.id===r.node)?.kind==='finale'&&r.winner==='Victory').length,5);
 assert.equal(reloaded,true);
 writeFileSync(`${output}/journey-playthrough.json`,JSON.stringify({completed:true,results,profile:saved.profile,limitations:['One deterministic legally acquired team policy through real controls; not a human onboarding session.']},null,2)+'\n');
}
