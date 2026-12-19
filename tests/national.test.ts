import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Battle,damageFor,immunity} from '../src/battle';
import {nationalPack,nationalForms,nationalDex,supportedAbilities,playableSpecies} from '../src/content/registry';
import {cardFor,moveMap,validateLoadout} from '../src/data';
import {exactUnit} from '../src/league/encounters';
import {accuracy,criticalChance,battleWeather} from '../src/combat/expanded-rules';
import {zMoveFor} from '../src/combat/powers';
import {newProfile,saveEnvelope,loadEnvelope} from '../src/match';
import {startCampaign,startExcursion,campaignBattle,settleCampaign,campaignEvolve} from '../src/journey/campaign';
const duel=(a:string,b='omastar')=>new Battle({seed:'national-effects',id:a,preset:'expansion-lab',teams:[[exactUnit(a,50,1,35)],[exactUnit(b,50,2,27)]]});
const release=(battle:Battle,move:string)=>{const a=battle.actors[0],b=battle.actors[1];a.action={move,target:b.id,center:b.pos!,serial:1,release:battle.tick+1};battle.step();};

test('Every authored National kit has exact identity, legal roles, assets, expedition access and deterministic combat',()=>{
 const manifest=JSON.parse(readFileSync('public/assets/manifest.json','utf8'));
 for(const {card,canonical} of nationalPack.kits){
  validateLoadout(card);assert.deepEqual(card.baseStats,nationalForms[card.species].baseStats);assert.ok(supportedAbilities.has(card.ability));
  assert.equal(moveMap[card.repeatMove].role,'repeat',card.species);assert.equal(moveMap[card.repeatMove].energyCost,0);assert.equal(moveMap[card.signatureMove].role,'signature');
  assert.ok(canonical.learnset.versionGroup);assert.ok(manifest.models[card.species]?.fullFileStructureVerified,card.species);assert.ok(manifest.portraits[card.species]);
  const p=newProfile();startCampaign(p);startExcursion(p,card.species);assert.equal(p.campaign?.excursion?.species,card.species);
  const first=duel(card.species).run(),second=duel(card.species).run();assert.equal(first.hash,second.hash,card.species);
  assert.ok(first.events.some(e=>e.actor===1&&e.kind==='cast'),card.species);
  assert.ok(first.frames.every(f=>f.actors.every(a=>Number.isFinite(a.hp)&&Number.isFinite(a.energy)&&a.hp>=0&&a.hp<=a.maxHp)));
 }
 assert.ok(nationalPack.kits.length>=160);assert.equal(playableSpecies.has('mr-rime'),false);
});
test('Close Combat lowers the caster defenses; Torch Song and Aqua Step raise their caster stats',()=>{
 const b=duel('primeape');release(b,'close-combat');assert.equal(b.actors[0].stages.defense.value,-1);assert.equal(b.actors[0].stages.specialDefense.value,-1);assert.equal(b.actors[1].stages.defense,undefined);
 const c=duel('skeledirge');release(c,'torch-song');assert.equal(c.actors[0].stages.specialAttack.value,1);
 const d=duel('quaquaval');release(d,'aqua-step');assert.equal(d.actors[0].stages.speed.value,1);assert.equal(moveMap['aqua-step'].contact,true);
});
test('Flower Trick guarantees critical chance; armor can block it; Darkest Lariat ignores defense and evasion stages',()=>{
 const b=duel('meowscarada');b.actors[1].card.ability='shell-armor';assert.equal(criticalChance(b.actors[0],'flower-trick'),10000);release(b,'flower-trick');assert.equal(b.events.some(e=>e.kind==='critical'),false); // Omastar's legal alternate normal ability.
 const c=duel('meowscarada','snorlax');release(c,'flower-trick');assert.ok(c.events.some(e=>e.kind==='critical'));
 const d=duel('incineroar'),[a,target]=d.actors;const base=damageFor(a,target,'darkest-lariat');target.stages.defense={value:6,expires:100};target.stages.evasion={value:6,expires:100};assert.equal(damageFor(a,target,'darkest-lariat'),base);assert.equal(accuracy(d,a,target,'darkest-lariat'),10000);
});
test('Bonemerang attributes two packets in the simultaneous batch; protection blocks both',()=>{
 const b=duel('cubone'),target=b.actors[1];release(b,'bonemerang');assert.equal(b.events.filter(e=>e.kind==='damage'&&e.actor===1&&e.move==='bonemerang').length,2);
 const c=duel('cubone');c.actors[1].protectedUntil=20;const hp=c.actors[1].hp;release(c,'bonemerang');assert.equal(c.actors[1].hp,hp);
 // Generic Z is one fixed-power packet, with the original multi-hit effects removed.
 const z=zMoveFor('bonemerang')!;assert.deepEqual(moveMap[z].effects,{});
});
test('Spore uses sleep, Grass is powder-immune, and source sleep/paralysis abilities execute',()=>{
 const b=duel('paras');release(b,'spore');assert.ok(b.actors[1].statuses.sleep);assert.equal(b.actors[1].statuses['leech-seed'],undefined);
 const c=duel('paras','bulbasaur');release(c,'spore');assert.equal(c.actors[1].statuses.sleep,undefined);
 for(const species of ['drowzee','mankey']){const d=duel(species);d.status(d.actors[0],'sleep',d.actors[1],1);assert.equal(d.actors[0].statuses.sleep,undefined);}
 const d=duel('hitmonlee');d.status(d.actors[0],'paralysis',d.actors[1],1);assert.equal(d.actors[0].statuses.paralysis,undefined);
 const e=duel('kangaskhan');e.status(e.actors[0],'sleep',e.actors[1],1);assert.equal(e.actors[0].statuses.sleep.expires,20);
});
test('Swarm, Sand Veil, Cloud Nine and Motor Drive have executed effects',()=>{
 const b=duel('beedrill'),[a,target]=b.actors;const full=damageFor(a,target,a.card.signatureMove);a.hp=1;assert.ok(damageFor(a,target,a.card.signatureMove)>full);
 const c=duel('sandshrew');c.weather='sand';c.weatherUntil=160;assert.equal(accuracy(c,c.actors[1],c.actors[0],'tackle'),8000);c.actors[1].card.ability='cloud-nine';assert.equal(battleWeather(c),'');assert.equal(accuracy(c,c.actors[1],c.actors[0],'tackle'),10000);
 const d=duel('pikachu','electivire');assert.equal(immunity(d.actors[1],'thunderbolt',d.actors[0]),'Motor Drive');release(d,'thunderbolt');assert.equal(d.actors[1].stages.speed.value,1);
});
test('Protect quarter Z damage is rounded only after the full damage multiplier',()=>{
 const b=duel('pikachu','snorlax'),[a,target]=b.actors,z=zMoveFor('thunderbolt')!;const full=damageFor(a,target,z);target.protectedUntil=20;const protectedDamage=damageFor(a,target,z);assert.ok(protectedDamage>=Math.floor(full/4)&&protectedDamage<=Math.ceil(full/4));assert.equal(damageFor(a,target,'thunderbolt'),0);
});
test('Center evolution preserves identity, item and collection history through reload',()=>{
 const p=newProfile(),j=startCampaign(p),u=j.team[0];u.item='leftovers';const id=u.id;campaignEvolve(p,id,'ivysaur');assert.equal(u.id,id);assert.equal(u.item,'leftovers');assert.equal(cardFor(u).species,'ivysaur');assert.equal(p.dex.ivysaur.evolved,1);assert.equal(p.dex.bulbasaur.caught,1);assert.throws(()=>campaignEvolve(p,id,'ivysaur'));const reloaded=loadEnvelope(saveEnvelope(p)).profile;assert.equal(reloaded.campaign?.team[0].species,'ivysaur');
});
test('National family ranks follow source ancestry, including babies and branch siblings',()=>{
 for(const family of nationalPack.families)for(let i=1;i<family.ranks.length;i++){
  const prior=nationalForms[family.ranks[i-1].species],next=nationalForms[family.ranks[i].species];
  assert.ok(prior.id===next.id||nationalDex.find(s=>s.id===next.nationalId)?.evolvesFrom===prior.nationalId,family.id);
 }
 assert.deepEqual(nationalPack.families.find(f=>f.id==='happiny')?.ranks.map(c=>c.species),['happiny','chansey','blissey']);
 assert.deepEqual(nationalPack.families.find(f=>f.id==='tyrogue')?.ranks.map(c=>c.species),['tyrogue','hitmonlee','hitmonlee']);
 assert.deepEqual(nationalPack.families.find(f=>f.id==='farfetchd')?.ranks.map(c=>c.species),['farfetchd','farfetchd','farfetchd']);
});
