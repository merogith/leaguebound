import test from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,newProfile,loadEnvelope,saveEnvelope,command,startRound,settleRound,autoPosition} from '../src/match';
import {expansionConfig} from '../src/data';
import {campaignBattle,campaignCatch,campaignCenter,campaignNodes,settleCampaign,startCampaign,startExcursion} from '../src/journey/campaign';
import {Battle} from '../src/battle';
import {battleInsights} from '../src/presentation/battle-insights';
import {exactUnit} from '../src/league/encounters';

test('Journey stores the completed fight and capture separately from next node, once across reload',()=>{
 const p=newProfile(),j=startCampaign(p),r=campaignBattle(p);
 settleCampaign(p,r);
 const before=saveEnvelope(p);settleCampaign(p,r);
 assert.equal(saveEnvelope(p),before);
 const copy=loadEnvelope(before).profile;
 const map=copy.campaign!;
 assert.equal(map.report?.hash,r.hash);
 assert.equal(map.report?.opponent,'Meadow trail');
 assert.equal(map.report?.outcome,'Victory');
 assert.equal(campaignNodes[map.node].id,'quarry');
 assert.equal(map.capture?.species,'poliwag');
 campaignCatch(copy);assert.equal(map.report?.hash,r.hash);
});
test('An expedition defeat can be retried after reload without advancing or duplicating rewards',()=>{
 const p=newProfile(),j=startCampaign(p);
 j.team.splice(1);startExcursion(p,'dragonite');
 const first=campaignBattle(p);assert.equal(first.winner,1);settleCampaign(p,first);
 const copy=loadEnvelope(saveEnvelope(p)).profile;
 assert.equal(copy.campaign?.report?.outcome,'Defeat');
 assert.equal(copy.campaign?.report?.expedition,'dragonite');
 assert.equal(copy.campaign?.node,0);assert.equal(copy.campaign?.capture,undefined);
 campaignCenter(copy);startExcursion(copy,'dragonite');
 const second=campaignBattle(copy);assert.notEqual(first.input.id,second.input.id);
 assert.equal(second.input.teams[1][0].species,'dragonite');
});
test('Shield report records only actual shield gains and never revives a fossil',()=>{
 const own=['omastar','cradily','armaldo','tyrantrum'].map((s,i)=>exactUnit(s,50,90001+i,[35,37,43,44][i]));
 const enemy=['machoke','ivysaur','wartortle','snorlax'].map((s,i)=>exactUnit(s,50,91001+i,[27,12,13,28][i]));
 const r=new Battle({seed:'training-ground',id:'showcase',teams:[own,enemy],preset:'expansion-lab',powers:[{kind:'none'}]}).run();
 assert.equal(r.winner,0);
 assert.ok(battleInsights(r).contributions.some(line=>/Omastar.*Ancient Resolve.*145/.test(line)));
 const b=new Battle({seed:'gains',id:'gains',preset:'expansion-lab',teams:[[own[0]],[enemy[0]]]});
 const a=b.actors[0];b.shield(a,'camp',.05,120);b.shield(a,'camp',.05,120);
 assert.equal(b.events.filter(e=>e.kind==='shield'&&e.text==='camp').length,1);
});
test('Post-combat reload keeps the locked report even after a combat shop edit',()=>{
 const m=newMatch(expansionConfig()),p=newProfile();
 command(m,0,{type:'buy',index:0},'one');autoPosition(m.seats[0]);startRound(m);
 const result=m.fights.find(f=>f.a===0)!.result;
 command(m,0,{type:'buy',index:1},'two');
 settleRound(m,p);
 const restored=loadEnvelope(saveEnvelope(p,m)).match!;
 assert.equal(restored.seats[0].units.length,2);
 assert.equal(restored.fights.find(f=>f.a===0)?.result.hash,result.hash);
});

import {recruitPaths,shopHint,familyOdds} from '../src/preparation/shop';
import {regionalPools} from '../src/content/player-guide';
import {megaPreview} from '../src/presentation/power-preview';

test('Offers explain the deployed change and a distinct family, stock odds cover one full draw',()=>{
 const m=newMatch(expansionConfig()),s=m.seats[0];
 s.units=[exactUnit('squirtle',25,1,32),exactUnit('charmander',25,2,33)];
 assert.match(shopHint(m,'houndour'),/Fire/);
 assert.doesNotMatch(shopHint(m,'squirtle'),/Water/);
 assert.match(shopHint(m,'squirtle'),/2 of 3/);
 s.units.push(exactUnit('squirtle',25,3,null));
 assert.match(shopHint(m,'squirtle'),/Wartortle/);
 assert.deepEqual(recruitPaths('froakie',m.config.preset),[['froakie','frogadier','greninja']]);
 for(let level=3;level<=9;level++)assert.ok(Math.abs(1-m.config.families.reduce((n,f)=>n+familyOdds(m,level,f),0))<1e-8);
});
test('Regional pools offer only eligible families and preserve stock and replayable openings',()=>{
 for(const families of Object.values(regionalPools)){
  const c={...expansionConfig(),families},m=newMatch(c);assert.deepEqual(m.seats,newMatch(c).seats);
  assert.ok(m.seats.every(s=>s.shop.every(f=>f&&families.includes(f))));
  assert.ok(!families.includes('mewtwo'));assert.ok(families.length<64);
 }
});
test('Mega preview checks actual contact flags and the chosen form',()=>{
 const u=exactUnit('charizard',65,1,32);
 assert.match(megaPreview(u,'charizard-mega-x'),/Tough Claws.*0 of 2/);
 assert.match(megaPreview(u,'charizard-mega-y'),/Drought.*Sun/);
});

import {campaignEvolve,campaignPower,campaignAdd,campaignCapacity} from '../src/journey/campaign';
import {botPrepare,defaultRewards,prepareRewards,stockInvariant} from '../src/match';

test('Voltage Gym gives real evidence of the defeat and two legal paths through the rematch',()=>{
 const p=newProfile(),j=startCampaign(p);
 for(let i=0;i<8;i++){
  campaignCenter(p);
  for(const u of j.team)for(const to of ['ivysaur','venusaur','charmeleon','charizard','wartortle','blastoise']){
   try{campaignEvolve(p,u.id,to);}catch{/* Only the currently eligible evolution applies. */}
  }
  const r=campaignBattle(p);assert.equal(r.winner,0);
  settleCampaign(p,r);
  while(j.capture)campaignCatch(p);
 }
 assert.equal(campaignNodes[j.node].id,'voltage');
 assert.ok(p.dex.toxel.caught);
 campaignCenter(p);const loss=campaignBattle(p);settleCampaign(p,loss);
 assert.equal(j.report?.outcome,'Defeat');
 assert.match(j.report!.moment,/Electric.*Blastoise.*×2/);
 assert.equal(campaignCapacity(j)-j.team.length,1);
 const restart=saveEnvelope(p);
 for(const strategy of ['four','tera']){
  const restored=loadEnvelope(restart).profile;
  campaignCenter(restored);
  const c=restored.campaign!;
  if(strategy==='four')campaignAdd(restored,'toxel');
  else campaignPower(restored,{kind:'tera',unitId:c.team.find(u=>u.species==='blastoise')!.id,typeId:'ground'});
  assert.equal(c.team.length,strategy==='four'?4:3);
  const win=campaignBattle(restored);
  assert.equal(c.report,undefined);
  assert.equal(campaignBattle(restored).hash,win.hash);settleCampaign(restored,win);
  const report=restored.campaign!.report!;
  assert.equal(report.outcome,'Victory');assert.equal(report.badge,'voltage');assert.equal(report.slots,5);
  assert.equal(campaignNodes[c.node].id,'rocket-duo');
  const settled=saveEnvelope(restored);settleCampaign(restored,win);assert.equal(saveEnvelope(restored),settled);
 }
});

test('A missed catch survives a save, expires on the second miss and permits another attempt',()=>{
 const p=newProfile(),j=startCampaign(p),r=campaignBattle(p);settleCampaign(p,r);
 assert.equal(j.team.length,campaignCapacity(j));
 const save=saveEnvelope(p);
 for(let index=0;index<300;index++){
  const first=loadEnvelope(save).profile;
  first.campaign!.seed='miss-test-'+index;
  campaignCatch(first);
  if(first.campaign!.report!.catchState!=='retry')continue;
  const second=loadEnvelope(saveEnvelope(first)).profile;
  assert.equal(second.campaign!.capture?.attempts,1);
  campaignCatch(second);
  if(second.campaign!.report!.catchState!=='escaped')continue;
  assert.equal(second.campaign!.capture,undefined);
  assert.equal(second.dex.poliwag?.caught||0,0);
  startExcursion(second,'poliwag');const retry=campaignBattle(second);
  assert.notEqual(retry.input.id,r.input.id);return;
 }
 assert.fail('No two-miss fixture found');
});

test('Every regional preset completes an eight-seat League with separate permit and shop accounting',()=>{
 for(const families of Object.values(regionalPools)){
  const m=newMatch({...expansionConfig('regional-smoke'),families});
  while(m.phase!=='finished'){
   if(m.seats[0].hp>0)botPrepare(m,m.seats[0]);
   startRound(m,true);settleRound(m,undefined,false);stockInvariant(m);
   if(m.phase==='result')prepareRewards(m);if(m.phase==='reward')defaultRewards(m);stockInvariant(m);
   assert.ok(m.round<=30);
  }
  assert.equal(new Set(m.rankings).size,8);
 }
});

import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {PowerPanel} from '../src/content/PowerPanel';
import {abilityOptions,standardPack} from '../src/content/registry';
import {cardFor as currentCard} from '../src/data';

test('Power preview accepts every current recruit ability and signature before evolution',()=>{
 const ignore=()=>{};
 for(const family of expansionConfig('preview').families){
  const base={id:1,family,pos:35,rank:1 as const};
  const {species}=currentCard(base,'expansion-lab');
  const loadouts=[...abilityOptions(species).map(a=>({ability:a.id})),
    ...standardPack.options.filter(o=>o.species===species).map(o=>({signatureMove:o.move}))];
  for(const loadout of loadouts){
   const unit={...base,...loadout};
   assert.doesNotThrow(()=>renderToStaticMarkup(createElement(PowerPanel,{unit,team:[unit],choose:ignore,ability:ignore,signature:ignore})),species+' '+JSON.stringify(loadout));
  }
 }
});
