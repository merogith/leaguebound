import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Battle,damageFor,stat} from '../src/battle';
import {cardFor,compileConfig,expansionConfig,familyMap,moveMap,statsFor,validateLoadout,type Unit} from '../src/data';
import {standardPack,standardFamilies,megaForms,ordinaryTypes,themeMembers,supportedAbilities,playableCards} from '../src/content/registry';
import {accuracy,changeStage,soundPulse,battleWeather} from '../src/combat/expanded-rules';
import {newMatch,startRound,settleRound,prepareRewards,defaultRewards,stockInvariant,command,newProfile,saveEnvelope,loadEnvelope,claimReward} from '../src/match';
import {neutralAt,neutralUnits,restrictedSpecies} from '../src/league/encounters';

const u=(id:number,family:string,pos:number,rank=2):Unit=>({id,family,pos,rank,contentVersion:'national-v0.6'});
function duel(a:Unit,b:Unit,seed='standard-fixture'){return new Battle({seed,id:'fixture',preset:'expansion-lab',teams:[[a],[b]]});}
test('64-family pack compiles, all types have five distinct attainable families, themes have five/eight',()=>{
 assert.equal(compileConfig(expansionConfig()).families.length,64);
 for(const type of ordinaryTypes){const count=standardFamilies.filter(id=>familyMap[id].ranks.some(c=>c.types.includes(type))||(id==='eevee'&&['fire','water','electric'].includes(type))).length;assert.ok(count>=5,`${type}: ${count}`);}
 for(const theme of ['sound','artificial'])assert.equal(themeMembers[theme].size,5);
 assert.equal(themeMembers.fossil.size,8);
 for(const f of standardPack.families)for(const c of f.ranks){validateLoadout(c);assert.ok(supportedAbilities.has(c.ability),c.ability);assert.equal(moveMap[c.repeatMove].energyCost,0);assert.ok(moveMap[c.signatureMove].energyCost>0);}
});
test('Every new exact form runs deterministically with finite stats, sourced assets and real move contracts',()=>{
 const manifest=JSON.parse(readFileSync('public/assets/manifest.json','utf8'));
 for(const c of new Map(standardPack.families.flatMap(f=>f.ranks).map(c=>[c.species,c])).values()){
  assert.ok(manifest.models[c.species]?.fullFileStructureVerified,c.species);assert.ok(manifest.portraits[c.species],c.species);
  const family=standardPack.families.find(f=>f.ranks.some(r=>r.species===c.species))!.id;
  const own={...u(1,family,35),species:c.species,level:50},enemy=u(2,'omanyte',27);
  const first=duel(own,enemy).run(),second=duel(own,enemy).run();assert.equal(first.hash,second.hash,c.species);
  assert.ok(first.events.some(e=>e.kind==='cast'&&e.actor===1),c.species);
  assert.ok(first.frames.every(f=>f.actors.every(a=>Number.isFinite(a.hp)&&a.hp>=0&&a.hp<=a.maxHp&&Number.isFinite(a.energy))),c.species);
 }
});
test('All thirteen Mega choices use exact form stats and preserve the source unit',()=>{
 assert.equal(megaForms.length,13);
 for(const form of megaForms){const family=Object.values(familyMap).find(f=>f.ranks.some(c=>c.species===form.base))!;
  const own={...u(1,family.id,35,3),species:form.base,level:50};
  const b=new Battle({seed:'mega-all',id:form.form,preset:'expansion-lab',teams:[[own],[u(2,'snorlax',27)]],powers:[{kind:'mega',unitId:1,formId:form.form}]});
  assert.equal(b.actors[0].card.species,form.form);assert.deepEqual(b.actors[0].card.battleStats,statsFor(form.form,50));assert.equal(b.actors[0].hp,b.actors[0].maxHp);assert.equal(own.species,form.base);
  assert.equal(b.actors[0].card.ability,form.card.ability);
 }
});
test('Sound pulses share a rolling recipient cap and cannot recurse or self-pulse',()=>{
 const b=new Battle({seed:'sound',id:'sound',preset:'expansion-lab',teams:[[u(1,'jigglypuff',35),u(2,'whismur',36),u(3,'squirtle',43)],[u(4,'snorlax',27)]]});
 const [a,c,ally,enemy]=b.actors;ally.energy=0;const old=a.energy;soundPulse(b,a,'disarming-voice',[enemy]);soundPulse(b,c,'hyper-voice',[enemy]);assert.equal(ally.energy,10);assert.equal(a.energy,old+6);
 soundPulse(b,a,'disarming-voice',[enemy]);assert.equal(ally.energy,10);b.tick=60;soundPulse(b,a,'disarming-voice',[enemy]);assert.equal(ally.energy,16);
 enemy.card.ability='soundproof';b.tick=120;soundPulse(b,a,'disarming-voice',[enemy]);assert.equal(ally.energy,16);
});
test('Artificial equipped bonus persists after berry consumption; duplicates do not satisfy the theme',()=>{
 const b=new Battle({seed:'artificial',id:'art',preset:'expansion-lab',teams:[[{...u(1,'magnemite',35),item:'sitrus-berry'},u(2,'beldum',36)],[u(3,'snorlax',27)]]});
 const a=b.actors[0];assert.equal(a.shields.find(s=>s.id==='artificial')?.hp,Math.floor(a.maxHp*.05));a.hp=1;b.berry(a);assert.equal(a.berry,true);assert.equal(stat(a,'attack'),a.card.battleStats.attack*1.05);
});
test('Opening weather, suppression, Intimidate, Levitate and defensive stage protections execute',()=>{
 const b=duel(u(1,'larvitar',35,3),u(2,'rayquaza',27));assert.equal(b.weather,'sand');assert.equal(battleWeather(b),'');b.actors[1].hp=0;assert.equal(battleWeather(b),'sand');
 const c=duel(u(1,'growlithe',35),u(2,'beldum',27));assert.equal(c.actors[1].stages.attack,undefined);
 const d=duel(u(1,'growlithe',35),u(2,'snorlax',27));assert.equal(d.actors[1].stages.attack.value,-1);
 const e=duel(u(1,'baltoy',35),u(2,'groudon',27));assert.equal(damageFor(e.actors[1],e.actors[0],'precipice-blades'),0);
 changeStage(c,c.actors[0],c.actors[1],'defense',-1);assert.equal(c.actors[1].stages.defense,undefined);
});
test('Protect blocks direct moves, permits quarter Z damage and has a real recast lock',()=>{
 const b=duel({...u(1,'squirtle',35),signatureMove:'protect'},u(2,'snorlax',27)),a=b.actors[0],enemy=b.actors[1];a.energy=80;b.tick=1;b.schedule(a);assert.equal(a.action?.move,'protect');
 while(b.tick<5)b.step();assert.equal(a.protectedUntil,25);assert.equal(damageFor(enemy,a,'body-slam',b.tick),0);a.energy=80;a.ready=0;a.action=undefined;b.tick=30;b.schedule(a);assert.notEqual((a.action as {move:string}|undefined)?.move,'protect');
});
test('Terrain releases independently of weather and enforces grounded status rules',()=>{
 const b=duel({...u(1,'magnemite',35),signatureMove:'electric-terrain'},u(2,'snorlax',27)),a=b.actors[0];a.energy=80;b.tick=1;b.schedule(a);assert.equal(a.action?.move,'electric-terrain');while(b.tick<11)b.step();assert.equal(b.terrain,'electric');b.status(a,'sleep',b.actors[1],8);assert.equal(a.statuses.sleep,undefined);a.card.types=['flying'];b.status(a,'sleep',b.actors[1],9);assert.ok(a.statuses.sleep);
});
test('Aegislash changes exact form before attacking, Counter reflects actual recent HP loss',()=>{
 const b=duel(u(1,'honedge',35,3),u(2,'machop',27));b.tick=1;b.schedule(b.actors[0]);assert.equal(b.actors[0].card.species,'aegislash-blade');assert.equal(b.actors[0].card.battleStats.attack,statsFor('aegislash-blade',65).attack);
 const c=duel(u(1,'wobbuffet',35),u(2,'snorlax',27)),[w,e]=c.actors;c.applyPackets([{actor:e,target:w,amount:50,kind:'direct',move:'tackle',serial:1,key:'counter'}]);w.action={move:'counter',target:e.id,center:e.pos!,release:1,serial:1};const before=e.hp;c.step();assert.equal(before-e.hp,100);
});
test('Neutral encounters use exact designed species and levels without stock tokens or hidden rank scaling',()=>{
 assert.deepEqual([1,5,10,15,20,25].map(r=>neutralAt(r)!.lossHp),[0,2,2,3,4,5]);
 assert.deepEqual(neutralUnits(15).map(u=>[u.species,u.level]),[['arbok',50],['weezing',50],['meowth',50],['wobbuffet',45]]);
 for(const unit of neutralUnits(25))assert.deepEqual(cardFor(unit,'expansion-lab').battleStats,statsFor(unit.species!,65));
 const m=newMatch(expansionConfig());m.round=15;const pool={...m.pool};startRound(m);settleRound(m);stockInvariant(m);assert.ok(m.fights.every(f=>f.b===-1));assert.equal(m.seats[0].hp,97);assert.equal(m.seats[0].income?.win,0);assert.equal(m.seats[0].streak,0);
});
test('Legendary permits are idempotent, do not merge, survive reload, and never return ordinary stock on sale',()=>{
 const m=newMatch(expansionConfig('permit')),profile=newProfile();m.round=20;m.phase='result';prepareRewards(m);stockInvariant(m);const permit=m.rewards.find(r=>r.kind==='restricted')!;
 assert.equal(new Set(permit.options).size,3);assert.ok(permit.options.every(s=>restrictedSpecies.includes(s)));
 const species=permit.options[0],pool={...m.pool};assert.equal(claimReward(m,m.rewards.indexOf(permit),species,profile,permit.id),undefined);const s=m.seats[0],unit=s.units.find(u=>u.restrictedPermit)!;assert.equal(unit.level,50);assert.equal(s.restricted?.state,'owned');assert.deepEqual(m.pool,pool);
 claimReward(m,0,species,profile,permit.id);assert.equal(s.units.filter(u=>u.restrictedPermit).length,1);stockInvariant(m);
 defaultRewards(m,profile);const restored=loadEnvelope(saveEnvelope(profile,m)).match!;stockInvariant(restored);const before=restored.seats[0].gold;
 command(restored,0,{type:'sell',unit:unit.id},'sell-permit');assert.equal(restored.seats[0].gold,before+5);assert.equal(restored.seats[0].restricted?.state,'spent');assert.equal(restored.pool[species],undefined);stockInvariant(restored);
});
test('A full bench times out to five gold and a spent permit instead of silently adding a unit',()=>{
 const m=newMatch(expansionConfig('full-permit'));m.round=20;m.phase='result';prepareRewards(m);const s=m.seats[0];
 // Test-only held units debit real available stock before receiving the reward.
 for(let i=0;i<8;i++){const family=m.config.families.find(f=>m.pool[f]>0)!;m.pool[family]--;s.units.push({...u(500+i,family,35,1),pos:null});}
 const before=s.gold;defaultRewards(m);assert.equal(s.restricted?.state,'spent');assert.equal(s.units.length,8);assert.equal(s.gold,before+5);stockInvariant(m);
});
