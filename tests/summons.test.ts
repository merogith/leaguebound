import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle';
import {exactUnit} from '../src/league/encounters';
import {summonCombee,expireSummons} from '../src/combat/summons';
import {zMoveFor} from '../src/combat/powers';
import {statsFor,tagsFor} from '../src/data';
const setup=()=>new Battle({seed:'summon-contract',id:'queen',preset:'expansion-lab',teams:[[exactUnit('vespiquen',50,1,35)],[exactUnit('snorlax',50,2,27)]]});
test('Attack Order executes a real summon after the batch, with exact stats and next-tick action',()=>{
 const b=setup(),owner=b.actors[0];owner.energy=80;owner.item='leftovers';b.tick=1;b.schedule(owner);assert.equal(owner.action?.move,'attack-order');while(b.tick<13)b.step();const bee=b.actors.find(a=>a.summon)!;assert.ok(bee);assert.deepEqual(bee.card.battleStats,statsFor('combee',50));assert.equal(bee.pos,34);assert.equal(bee.item,undefined);assert.deepEqual(tagsFor(bee),[]);assert.equal(bee.action,undefined);assert.equal(bee.ready,14);b.step();assert.ok(bee.action||bee.moving);assert.equal(zMoveFor('attack-order'),undefined);
});
test('Summon caps, action IDs, reservations and no recursion are deterministic',()=>{
 const a=setup(),b=setup();for(let i=1;i<=3;i++){const x=summonCombee(a,a.actors[0],i)!,y=summonCombee(b,b.actors[0],i)!;assert.equal(x.id,y.id);assert.equal(x.pos,y.pos);assert.equal(summonCombee(a,x,1),undefined);}
 assert.equal(summonCombee(a,a.actors[0],4),undefined);assert.equal(a.actors.filter(x=>x.summon).length,3);a.actors.find(x=>x.summon)!.hp=0;assert.ok(summonCombee(a,a.actors[0],4));
 const c=setup();c.actors[1].moving={from:27,to:34,start:0,end:8};assert.equal(summonCombee(c,c.actors[0],1)?.pos,36);
});
test('Full-board insertion fails, expiry frees the cell, and summons cannot keep a defeated side alive',()=>{
 const b=setup(),owner=b.actors[0];for(let pos=0;pos<64;pos++)if(!b.actors.some(a=>a.pos===pos))b.actors.push({...structuredClone(owner),id:1000+pos,pos});assert.equal(summonCombee(b,owner,1),undefined);
 const c=setup(),bee=summonCombee(c,c.actors[0],1)!;c.tick=120;expireSummons(c);assert.equal(bee.hp,0);assert.ok(c.events.some(e=>e.kind==='despawn'));assert.equal(c.events.some(e=>e.kind==='faint'),false);
 const d=setup();summonCombee(d,d.actors[0],1);d.actors[0].hp=0;d.checkEnd();assert.equal(d.winner,1);assert.equal(d.run().survivors.some(a=>a.summon),false);
});
test('Summon kills never grant Moxie and deterministic full battles include summon playback',()=>{
 const b=setup(),bee=summonCombee(b,b.actors[0],1)!,enemy=b.actors[1];enemy.card.ability='moxie';b.applyPackets([{actor:enemy,target:bee,amount:10000,kind:'direct',move:'body-slam',serial:1,key:'kill-summon'}]);assert.equal(enemy.stages.attack,undefined);
 const first=setup().run(),second=setup().run();assert.equal(first.hash,second.hash);assert.ok(first.events.some(e=>e.kind==='summon'));assert.ok(first.frames.some(f=>f.actors.some(a=>a.species==='combee')));
});
