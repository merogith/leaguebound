import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Battle,damageFor,stat} from '../src/battle';
import {alliances,cardFor,compileConfig,expansionConfig,hash,moveMap,legacyRulesHash,type Unit} from '../src/data';
import {autoPosition,command,loadEnvelope,newMatch,newProfile,saveEnvelope,stockInvariant} from '../src/match';
import {nationalDex,nationalForms,fossilPack,abilityOptions} from '../src/content/registry';
import {teraStab} from '../src/combat/powers';
const u=(id:number,family:string,pos:number,rank=2):Unit=>({id,family,pos,rank,contentVersion:'national-v0.6'});
const fossil=()=>new Battle({seed:'fossil-check',id:'fossil',preset:'expansion-lab',teams:[[u(1,'omanyte',35),u(2,'lileep',36)],[u(3,'machop',27)]]});
function hit(b:Battle,damage:number){return {actor:b.actors[2],target:b.actors[0],amount:damage,kind:'direct' as const,move:'brick-break',serial:1,key:'3|1|1'};}
test('National identities reconcile 1025 IDs without claiming all playable',()=>{
  assert.deepEqual(nationalDex.map(s=>s.id),Array.from({length:1025},(_,i)=>i+1));
  for(const s of nationalDex){const f=nationalForms[s.defaultForm];assert.equal(f.nationalId,s.id);assert.equal(Object.keys(f.baseStats).length,6);}
});
test('All Fossil cards validate against the pinned authored pack and unique stock families',()=>{const cfg=compileConfig(expansionConfig());assert.equal(cfg.families.length,64);for(const f of fossilPack.families)for(const rank of [1,2,3]){const c=cardFor(u(1,f.id,35,rank));assert.ok(fossilPack.evidence.some(e=>e.species===c.species&&e.moves.includes(c.signatureMove)));}stockInvariant(newMatch(cfg));});
test('Fossil threshold snapshots before Sitrus, expires, and never retriggers',()=>{
  const b=fossil(),a=b.actors[0];a.maxHp=600;a.hp=300;a.item='sitrus-berry';b.applyPackets([hit(b,100)]);assert.equal(a.hp,200);assert.equal(a.shields.find(s=>s.id==='fossil')?.hp,90);b.berry(a);assert.equal(a.hp,350);assert.equal(a.fossilUsed,true);assert.equal(stat(a,'attack',0),a.card.battleStats.attack*1.1);assert.equal(stat(a,'attack',120),a.card.battleStats.attack);a.shields=[];b.applyPackets([hit(b,160)]);assert.equal(a.shields.length,0);
});
test('Lethal hits cannot revive Fossils; shields and zero damage cannot trigger',()=>{const b=fossil(),a=b.actors[0];a.maxHp=600;a.hp=300;b.applyPackets([hit(b,300)]);assert.equal(a.hp,0);assert.equal(a.fossilUsed,undefined);const c=fossil(),v=c.actors[0];v.hp=100;c.applyPackets([hit(c,0)]);assert.equal(v.fossilUsed,undefined);});
test('Fossil count excludes repeated families',()=>{assert.equal(alliances([u(1,'omanyte',35),u(2,'omanyte',36)]).fossil.tier,0);assert.equal(alliances([u(1,'omanyte',35),u(2,'kabuto',36)]).fossil.tier,1);});
test('Tera changes defense while retaining explicitly defined offensive STAB',()=>{const b=new Battle({seed:'tera',id:'t',preset:'expansion-lab',teams:[[u(1,'squirtle',35)],[u(2,'pikachu',27)]],powers:[{kind:'tera',unitId:1,typeId:'ground'}]});assert.deepEqual(b.actors[0].card.types,['ground']);assert.equal(damageFor(b.actors[1],b.actors[0],'thunderbolt'),0);assert.equal(teraStab(['water','flying'],'fire','water',false),1.5);assert.equal(teraStab(['water'],'water','water',true),2.25);assert.equal(teraStab(['water'],'fire','normal',false),1);});
test('Z uses 100 energy, spends on start and stays spent after interruption',()=>{const b=new Battle({seed:'z',id:'z',preset:'expansion-lab',teams:[[u(1,'squirtle',35)],[u(2,'snorlax',27)]],powers:[{kind:'z',unitId:1,moveId:'water-pulse'}]});const a=b.actors[0];a.energy=100;b.tick=1;b.schedule(a);assert.equal(a.zUsed,true);assert.equal(a.energy,0);assert.ok(a.action?.move.startsWith('hydro-vortex'));assert.equal(moveMap[a.action!.move].reference.power,120);b.status(a,'flinch',b.actors[1],1);assert.equal(a.action,undefined);assert.equal(b.signature(a).id,'water-pulse');});
test('Invalid powers, unsupported abilities and type-inferred moves fail',()=>{assert.throws(()=>new Battle({seed:'bad',id:'bad',preset:'expansion-lab',teams:[[u(1,'squirtle',35)],[u(2,'pikachu',27)]],powers:[{kind:'tera',unitId:1,typeId:'fossil'}]}));assert.throws(()=>cardFor({...u(1,'squirtle',35),ability:'blaze'}));assert.equal(abilityOptions('greninja').some(a=>a.id==='battle-bond'),false);});
test('Hidden Ability replaces normal ability and Mega replaces it temporarily',()=>{const unit={...u(1,'charmander',35,3),ability:'solar-power'};assert.equal(cardFor(unit).ability,'solar-power');const b=new Battle({seed:'mega',id:'mega',preset:'expansion-lab',teams:[[unit],[u(2,'snorlax',27)]],powers:[{kind:'mega',unitId:1,formId:'charizard-mega-x'}]});assert.equal(b.actors[0].card.ability,'tough-claws');assert.equal(unit.ability,'solar-power');});
test('Power selection replaces previous choice and removal cancels it',()=>{const m=newMatch(expansionConfig()),s=m.seats[0];s.units=[u(99,'squirtle',35)];m.megaUnlocked=true;assert.equal(command(m,0,{type:'power',unit:99,value:'tera:fire'},'t'),undefined);assert.equal(command(m,0,{type:'power',unit:99,value:'z'},'z'),undefined);assert.equal(s.power?.kind,'z');assert.equal(command(m,0,{type:'place',unit:99,pos:null},'bench'),undefined);assert.equal(s.power?.kind,'none');});
test('Auto deploy cancels a power when its selected partner moves to reserve',()=>{
 const m=newMatch(expansionConfig()),s=m.seats[0];m.megaUnlocked=true;
 s.units=[u(100,'squirtle',35,2),{...u(101,'snorlax',36,3),pos:null},{...u(102,'magikarp',37,3),pos:null},{...u(103,'gible',38,3),pos:null}];
 for(const unit of s.units)m.pool[unit.family]-=3**(unit.rank-1);
 stockInvariant(m);assert.equal(command(m,0,{type:'power',unit:100,value:'tera:water'},'auto-power'),undefined);
 autoPosition(s);assert.equal(s.units[0].pos,null);assert.equal(s.power?.kind,'none');
 assert.doesNotThrow(()=>new Battle({seed:'auto-power',id:'auto-power',preset:'expansion-lab',teams:[s.units.filter(u=>u.pos!==null),[u(200,'pikachu',20)]],powers:[s.power]}));
 stockInvariant(m);
});
test('Auto deploy preserves a deployed power choice and clears a benched classic Mega',()=>{
 const m=newMatch(expansionConfig()),s=m.seats[0];s.level=1;s.units=[u(100,'charmander',35,3),{...u(101,'snorlax',36,2),pos:null}];
 s.power={kind:'mega',unitId:100,formId:'charizard-mega-x'};s.mega=100;autoPosition(s);
 assert.equal(s.power.kind,'mega');assert.equal(s.mega,100);
 s.units[1].rank=3;autoPosition(s);assert.equal(s.power.kind,'none');assert.equal(s.mega,undefined);
});
test('Sleep wakes on direct HP damage; bounded repeat control and poison immunity',()=>{const b=fossil(),a=b.actors[0],enemy=b.actors[2];b.status(a,'sleep',enemy,1);assert.equal(a.statuses.sleep.expires,40);b.applyPackets([hit(b,1)]);assert.equal(a.statuses.sleep,undefined);b.status(a,'freeze',enemy,2);assert.equal(a.statuses.freeze,undefined);b.tick=21;b.status(a,'freeze',enemy,3);assert.equal((a.statuses.freeze as {expires:number}|undefined)?.expires,36);a.card.types=['steel'];b.status(a,'poison',enemy,4);assert.equal(a.statuses.poison,undefined);});
test('Old replay fixtures are unchanged and an old save retains every collection field',()=>{const baseline=JSON.parse(readFileSync('tests/fixtures/v05-preserved.json','utf8'));assert.equal(legacyRulesHash,baseline.rulesHash);for(const f of baseline.fixtures)assert.equal(new Battle(f.input).run().hash,f.hash);const state=loadEnvelope(baseline.save);assert.ok(state.match);assert.equal(state.profile.dex.pikachu.shiny,true);assert.equal(state.profile.dex.pikachu.favorite,true);assert.equal(state.profile.research,70);assert.deepEqual(state.profile.badges,['quarry']);});
test('Incompatible match archives independently while profile round-trips unchanged',()=>{const profile=newProfile();profile.badges=['quarry'];profile.dex.pikachu={seen:true,caught:3,evolved:1,shiny:true,favorite:true};const m=newMatch();const state={version:1,rulesHash:'older-rule-hash',profile,match:m};const migrated=loadEnvelope(JSON.stringify({state,checksum:hash(state)}));assert.equal(migrated.match,undefined);assert.deepEqual(migrated.profile.dex,profile.dex);assert.equal(migrated.profile.archivedMatches?.length,1);assert.deepEqual(loadEnvelope(saveEnvelope(migrated.profile)).profile,migrated.profile);});
test('Bad checksums and unsupported profile schema do not masquerade as migrations',()=>{const raw=JSON.parse(saveEnvelope(newProfile()));raw.state.profile.research=999;assert.throws(()=>loadEnvelope(JSON.stringify(raw)),/checksum/);const state={version:2,profileSchema:42,profile:newProfile()};assert.throws(()=>loadEnvelope(JSON.stringify({state,checksum:hash(state)})),/schema/);});
