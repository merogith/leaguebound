import test from 'node:test';
import assert from 'node:assert/strict';
import {newProfile,loadEnvelope,saveEnvelope,markDex} from '../src/match';
import {startCampaign,campaignBattle,settleCampaign,campaignCenter,campaignActivity,campaignAdd,campaignRemove,campaignAbility,campaignPower,startExcursion,campaignCatch,campaignNodes,campaignCapacity,campaignEvolve} from '../src/journey/campaign';
import {exactUnit} from '../src/league/encounters';
import {hash} from '../src/data';

test('Evolution cannot bypass the same-species team restriction or spend research on rejection',()=>{
 const p=newProfile(),j=startCampaign(p),first=j.team[0];
 campaignEvolve(p,first.id,'ivysaur');
 campaignRemove(p,j.team[2].id);campaignAdd(p,'bulbasaur');
 const second=j.team.find(u=>u.species==='bulbasaur')!,research=p.research;
 assert.throws(()=>campaignEvolve(p,second.id,'ivysaur'),/already.*team/i);
 assert.equal(second.species,'bulbasaur');assert.equal(p.research,research);
 assert.equal(j.team.filter(u=>u.species==='ivysaur').length,1);
});

test('A campaign attempt resumes deterministically, settles once and preserves legacy progress',()=>{
 const p=newProfile();p.badges=['quarry'];p.research=70;const j=startCampaign(p),first=campaignBattle(p);const restored=loadEnvelope(saveEnvelope(p)).profile;
 assert.equal(campaignBattle(restored).hash,first.hash);settleCampaign(restored,first);const after=saveEnvelope(restored);settleCampaign(restored,first);assert.equal(saveEnvelope(restored),after);assert.equal(restored.research,100);assert.ok(restored.badges.includes('quarry'));
});
test('Three distinct completed encounters unlock exact-species Hidden Abilities only at a Center',()=>{
 const p=newProfile(),j=startCampaign(p),unit=j.team[1];assert.throws(()=>campaignAbility(p,unit.id,'solar-power')); // Charmander has Solar Power, but research is locked.
 for(let i=0;i<3;i++){startExcursion(p,'poliwag');const battle=campaignBattle(p);settleCampaign(p,battle);settleCampaign(p,battle);}
 assert.equal(j.research.charmander,3);assert.equal(j.hiddenUnlocked.includes('charmander'),false);campaignCenter(p);assert.ok(j.hiddenUnlocked.includes('charmander'));campaignAbility(p,unit.id,'solar-power');assert.equal(unit.ability,'solar-power');
 assert.throws(()=>campaignAbility(p,unit.id,'rain-dish'));
});
test('Nursery counts completed attempts, restoration and chapter rewards are receipt-protected',()=>{
 const p=newProfile(),j=startCampaign(p);campaignActivity(p,'nursery','riolu');
 for(let i=0;i<3;i++){startExcursion(p,'poliwag');const battle=campaignBattle(p);settleCampaign(p,battle);settleCampaign(p,battle);}
 assert.equal(p.dex.riolu.caught,1);assert.equal(j.egg,undefined);assert.throws(()=>campaignActivity(p,'nursery','togepi'));
 campaignActivity(p,'excavate');assert.throws(()=>campaignActivity(p,'restore','omanyte'));campaignActivity(p,'identify');campaignActivity(p,'restore','omanyte');assert.equal(p.dex.omanyte.caught,1);assert.throws(()=>campaignActivity(p,'excavate'));
 campaignActivity(p,'garden');assert.equal(j.bag.filter(i=>i==='sitrus-berry').length,1);assert.throws(()=>campaignActivity(p,'garden'));
});
test('Camp shield is consumed once at commitment and survives interruption as the same attempt',()=>{
 const p=newProfile(),j=startCampaign(p);campaignActivity(p,'camp-prepare');const result=campaignBattle(p);assert.equal(j.camp,undefined);assert.ok(result.frames[0].actors.filter(a=>a.team===0).every(a=>a.shield>=Math.floor(a.maxHp*.05)));assert.equal(campaignBattle(p).hash,result.hash);settleCampaign(p,result);
 const next=campaignBattle(p);assert.equal(j.pending?.camp,false);assert.equal(next.frames[0].actors.find(a=>a.family==='charmander')?.shield,0);
});
test('Every campaign node executes actual combat, five finale checkpoints, eight badges and Rocket receipts',()=>{
 const p=newProfile(),j=startCampaign(p);const signatures:string[]=[];
 // A pre-owned collection fixture tests campaign state transitions, not acquisition difficulty or onboarding balance.
 for(const s of ['mewtwo','groudon','kyogre','garchomp','metagross','gardevoir','tyranitar','greninja'])markDex(p,s,'caught','fixture:'+s);
 for(let index=0;index<campaignNodes.length;index++){
  campaignCenter(p);const names=campaignNodes[index].id==='current'?['mewtwo','groudon','garchomp']:['mewtwo','kyogre','groudon','garchomp','metagross','gardevoir'];
  j.team=names.slice(0,campaignCapacity(j)).map((s,i)=>exactUnit(s,65,61000+i,[35,36,43,44,51,52][i]));
  if(j.badges.length>=3)campaignPower(p,{kind:'tera',unitId:j.team[0].id,typeId:'psychic'});
  const result=campaignBattle(p);assert.equal(result.winner,0,`${campaignNodes[index].id}: fixture team lost`);signatures.push(result.hash);settleCampaign(p,result);assert.equal(j.node,index+1);
  const restored=loadEnvelope(saveEnvelope(p)).profile;assert.equal(restored.campaign?.node,j.node);
 }
 assert.equal(j.badges.length,8);assert.equal(j.completed,true);assert.equal(campaignNodes.filter(n=>n.kind==='finale').length,5);assert.equal(j.claims.filter(c=>c==='recruit-choice').length,1);assert.equal(j.claims.filter(c=>c==='item-choice').length,1);assert.ok(p.receipts.includes('cosmetic:rocket-case-complete'));assert.equal(new Set(signatures).size,campaignNodes.length);
 campaignActivity(p,'rocket-recruit','eevee');campaignActivity(p,'rocket-item','leftovers');assert.throws(()=>campaignActivity(p,'rocket-recruit','pikachu'));assert.throws(()=>campaignActivity(p,'rocket-item','focus-sash'));
});
test('Incompatible campaign attempt archives independently while badges, research and catches remain',()=>{
 const p=newProfile(),j=startCampaign(p);campaignBattle(p);j.rulesHash='old-content';j.research.charmander=2;j.badges=['quarry'];
 const loaded=loadEnvelope(saveEnvelope(p)).profile;assert.equal(loaded.campaign?.pending,undefined);assert.equal(loaded.campaign?.archivedAttempts?.length,1);assert.equal(loaded.campaign?.research.charmander,2);assert.deepEqual(loaded.campaign?.badges,['quarry']);assert.deepEqual(loaded.dex,p.dex);
});
