import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle';
import {exactUnit} from '../src/league/encounters';
import {moveMap} from '../src/data';
import {criticalChance} from '../src/combat/expanded-rules';

const fixture=(id:string)=>new Battle({seed:id,id,preset:'expansion-lab',teams:[[exactUnit('paras',50,1,35)],[exactUnit('snorlax',50,2,27)]]});
function release(battle:Battle,move:string){battle.actors[0].action={move,target:2,center:27,serial:1,release:1};battle.step();}
test('Authored Struggle Bug and Mud Slap lower the actual target stages',()=>{
 assert.ok(moveMap['struggle-bug'],'Struggle Bug requires its own source-backed effect contract.');
 const bug=fixture('new-bug');release(bug,'struggle-bug');assert.equal(bug.actors[1].stages.specialAttack?.value,-1);
 const mud=fixture('new-mud');release(mud,'mud-slap');assert.equal(mud.actors[1].stages.accuracy?.value,-1);
});
test('Night Slash and Poison Tail execute their higher critical stage; Poison Tail can poison',()=>{
 assert.ok(moveMap['night-slash'],'Night Slash requires an implemented critical-stage contract.');
 const slash=fixture('new-slash');assert.ok(criticalChance(slash.actors[0],'night-slash')>criticalChance(slash.actors[0],'scratch'));
 assert.ok(criticalChance(slash.actors[0],'poison-tail')>criticalChance(slash.actors[0],'scratch'));
 let poison=false;
 for(let i=0;i<128&&!poison;i++){const battle=fixture(`poison-tail-${i}`);release(battle,'poison-tail');poison=!!battle.actors[1].statuses.poison;}
 assert.equal(poison,true);
});
test('Horn Leech heals from actual damage and Head Charge applies its own recoil fraction',()=>{
 assert.ok(moveMap['horn-leech'],'Drain needs an executed source-backed move contract.');
 const drain=fixture('horn-leech');drain.actors[0].hp=100;release(drain,'horn-leech');
 const dealt=drain.events.find(e=>e.kind==='damage'&&e.actor===1&&e.target===2&&e.move==='horn-leech')!.amount!;
 assert.equal(drain.actors[0].hp,100+Math.floor(dealt/2));
 const recoil=fixture('head-charge'),before=recoil.actors[0].hp;release(recoil,'head-charge');
 const hit=recoil.events.find(e=>e.kind==='damage'&&e.actor===1&&e.target===2&&e.move==='head-charge')!.amount!;
 assert.equal(recoil.actors[0].hp,before-Math.floor(hit/4));
 assert.ok(criticalChance(recoil.actors[0],'psycho-cut')>criticalChance(recoil.actors[0],'scratch'));
});


test('New source ailments and Double Edge recoil execute rather than remaining metadata',()=>{
 for(const move of ['psybeam','scald','ice-fang','dragon-breath','double-edge'])assert.ok(moveMap[move],`${move} needs a real adapter`);
 for(const [move,status] of [['psybeam','confusion'],['scald','burn'],['ice-fang','freeze'],['dragon-breath','paralysis']]){
  let observed=false;for(let i=0;i<256&&!observed;i++){const b=fixture(`${move}-${i}`);release(b,move);observed=!!b.actors[1].statuses[status];}assert.ok(observed,`${move} must apply ${status}`);
 }
 const b=fixture('double-edge'),hp=b.actors[0].hp;release(b,'double-edge');const hit=b.events.find(e=>e.kind==='damage'&&e.actor===1&&e.target===2)!.amount!;assert.equal(b.actors[0].hp,hp-Math.floor(hit*33/100));
});


test('Draco Meteor actually reduces the user special attack by two stages',()=>{
 assert.ok(moveMap['draco-meteor']);const b=fixture('draco-meteor');release(b,'draco-meteor');assert.equal(b.actors[0].stages.specialAttack?.value,-2);assert.equal(b.actors[1].stages.specialAttack,undefined);
});
