import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle,stat} from '../src/battle';
import {exactUnit} from '../src/league/encounters';
import {accuracy,openingAbilities} from '../src/combat/expanded-rules';

const duel=(seed='ability-fixture')=>new Battle({seed,id:seed,preset:'expansion-lab',teams:[[exactUnit('paras',50,1,35)],[exactUnit('snorlax',50,2,27)]]});
// Effect fixtures isolate hook behavior. The content compiler independently
// verifies that offered normal/Hidden Abilities belong to each exact form.
test('Hustle boosts Attack and only reduces ordinary physical accuracy',()=>{
 const b=duel(),a=b.actors[0],target=b.actors[1],base=a.card.battleStats.attack;a.card.ability='hustle';
 assert.equal(stat(a,'attack'),base*1.5);assert.equal(accuracy(b,a,target,'scratch'),8000);assert.equal(accuracy(b,a,target,'thunder-shock'),10000);assert.equal(accuracy(b,a,target,'aura-sphere'),10000);
});
test('Own Tempo blocks confusion and opening Intimidate; Frisk reports actual equipment',()=>{
 const b=duel(),a=b.actors[0],enemy=b.actors[1];a.card.ability='own-tempo';b.status(a,'confusion',enemy,1);assert.equal(a.statuses.confusion,undefined);
 enemy.card.ability='intimidate';openingAbilities(b);assert.equal(a.stages.attack,undefined);
 a.card.ability='frisk';enemy.item='charcoal';openingAbilities(b);assert.ok(b.events.some(e=>e.actor===a.id&&e.target===enemy.id&&e.text?.includes('Frisk')&&e.text?.includes('charcoal')));
});
test('Protosynthesis snapshots the highest staged non-HP stat and stops outside Sun',()=>{
 const b=duel(),a=b.actors[0];a.card.ability='protosynthesis';Object.assign(a.card.battleStats,{attack:100,defense:40,specialAttack:70,specialDefense:40,speed:50});a.stages.specialAttack={value:2,expires:500};b.weather='sun';b.weatherUntil=160;b.step();
 assert.equal(stat(a,'specialAttack',b.tick,'sun'),140*1.3);a.stages.attack={value:6,expires:500};assert.equal(stat(a,'attack',b.tick,'sun'),400);
 b.weather='rain';b.step();assert.equal(stat(a,'specialAttack',b.tick,'rain'),140);
});
test('Quark Drive works in Electric Terrain for an airborne Pokémon and gives Speed 50 percent',()=>{
 const b=duel(),a=b.actors[0];a.card.ability='quark-drive';a.card.types=['flying'];a.card.battleStats.speed=500;b.terrain='electric';b.terrainUntil=160;b.step();assert.equal(stat(a,'speed',b.tick),750);
 b.terrain='';b.step();assert.equal(stat(a,'speed',b.tick),500);
});
test('Beast Boost follows an actual direct knockout and raises one highest stat',()=>{
 const b=duel(),a=b.actors[0],enemy=b.actors[1];a.card.ability='beast-boost';a.card.battleStats.attack=10000;enemy.hp=1;a.action={move:'scratch',target:enemy.id,center:enemy.pos!,serial:1,release:1};b.step();
 assert.equal(enemy.hp,0);assert.equal(a.stages.attack?.value,1);assert.equal(Object.values(a.stages).filter(s=>s.value>0).length,1);
});
