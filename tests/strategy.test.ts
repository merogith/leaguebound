import test from 'node:test';
import assert from 'node:assert/strict';
import {abilityText,fitItem,roleSearch,matchup,moveSummary} from '../src/preparation/strategy';
import {allianceIdentity,allianceHelp} from '../src/content/alliance-help';
import {tactics} from '../src/league/tactics';
import {Battle,damageFor} from '../src/battle';
import {cardFor,moveMap,expansionConfig,alliances,type Unit} from '../src/data';
import {abilityOptions,playableCards,standardPack} from '../src/content/registry';
import {exactUnit} from '../src/league/encounters';
import {zMoveFor} from '../src/combat/powers';
import {command,newMatch,stockInvariant,autoPosition} from '../src/match';

const unit=(s:string,id:number,pos:number)=>exactUnit(s,50,id,pos);
const duel=(a:string,b:string,pos=11)=>new Battle({id:'roles',seed:'roster',preset:'expansion-lab',teams:[[unit(a,1,35)],[unit(b,2,pos)]]});

test('All enabled forms have valid automatic slots, positive signature cost and real Z reach',()=>{
 for(const card of playableCards){
  const basic=moveMap[card.repeatMove],sig=moveMap[card.signatureMove];
  assert.equal(basic.role,'repeat',card.species);assert.equal(basic.energyCost,0);
  assert.equal(sig.role,'signature',card.species);assert.ok(sig.energyCost>0);
  const z=zMoveFor(sig.id);if(z)assert.ok(moveMap[z].range!>0,card.species+' '+z);
 }
});
test('Tyrunt charges with Bite and cannot start Dragon Claw on empty energy',()=>{
 const b=duel('tyrunt','snorlax',27),a=b.actors[0];
 assert.equal(b.signature(a).energyCost,80);b.step();
 assert.equal(a.action?.move,'bite');assert.equal(a.energy,10);
});
test('Discharge Z selects an enemy within its original radius and actually releases',()=>{
 const b=new Battle({id:'z',seed:'z',preset:'expansion-lab',teams:[[unit('magnemite',1,35)],[unit('snorlax',2,19)]],powers:[{kind:'z',unitId:1,moveId:'discharge'}]});
 b.actors[0].energy=100;
 for(let i=0;i<14;i++)b.step();
 assert.ok(b.events.some(e=>e.kind==='damage'&&e.move?.startsWith('gigavolt-havoc--')));
});
test('A ranged attacker closes for a ready melee signature without overlapping a reserved tile',()=>{
 const b=duel('pidgey','snorlax'),[a,enemy]=b.actors;
 a.energy=b.signature(a).energyCost;enemy.ready=100;
 b.step();assert.equal(a.moving?.to,27);
 for(let i=0;i<35;i++)b.step();
 assert.ok(b.events.some(e=>e.actor===1&&e.move==='wing-attack'&&e.kind==='damage'));
});
test('Use a legal repeat now over following a target immune to it',()=>{
 const b=new Battle({id:'smart',seed:'smart',preset:'expansion-lab',teams:[[unit('gastly',1,35)],[unit('snorlax',2,27),unit('squirtle',3,36)]]});
 const a=b.actors[0];a.target=2;b.step();assert.equal(a.action?.target,3);
});
test('A ready area cast aims at a group, while single-target windups never switch victims',()=>{
 const b=new Battle({id:'aim',seed:'aim',preset:'expansion-lab',teams:[[unit('geodude',1,35)],[unit('squirtle',2,34),unit('pikachu',3,37),unit('eevee',4,38)]]});
 const a=b.actors[0];a.target=2;a.energy=100;b.step();
 assert.ok([3,4].includes(a.action!.target));
 const c=duel('pidgey','snorlax');c.step();c.actors[1].pos=0;c.actors[1].ready=100;c.actors[1].moving=undefined;
 for(let i=0;i<7;i++)c.step();
 assert.ok(c.events.some(e=>e.kind==='miss'&&e.actor===1));
});
test('Formerly idle abilities change actual energy, movement, status and recovery',()=>{
 const b=duel('articuno','squirtle',27),[a,foe]=b.actors;
 for(let i=0;i<7;i++)b.step();
 assert.ok(b.events.some(e=>e.text==='Pressure'&&e.target===2));
 const c=duel('slowpoke','growlithe');assert.equal(c.actors[0].stages.attack,undefined);
 const d=duel('rattata','snorlax',3);d.step();assert.ok(d.actors[0].moving!.end-d.tick<8);
 const e=duel('chansey','snorlax');e.status(e.actors[0],'burn',e.actors[1],1);
 assert.ok(!e.actors[0].statuses.burn);
});
test('Standard alternate attacks have a matching legal slot and load from the selected form',()=>{
 assert.ok(standardPack.options.length>60);
 for(const o of standardPack.options){
  const u={...unit(o.species,1,35),signatureMove:o.move};
  assert.equal(cardFor(u).signatureMove,o.move);
  assert.ok(moveMap[o.move].energyCost>0);assert.ok(o.revision&&o.versionGroup);
 }
});

test('The new opening, contact and recovery effects execute only on eligible partners',()=>{
 const trap=duel('wynaut','snorlax');assert.equal(trap.actors[1].rootUntil,40);
 for(const immune of ['gastly','rattata'])assert.ok(!duel('wynaut',immune).actors[1].rootUntil);
 const charm=duel('cleffa','zigzagoon',27);
 for(let i=0;i<60;i++)charm.step();
 assert.equal(charm.events.filter(e=>e.text==='Cute Charm').length,1);
 assert.equal(charm.actors[1].stages.attack?.value,-1);
 const berry=duel('zigzagoon','snorlax'),eater=berry.actors[0];
 eater.item='sitrus-berry';eater.hp=Math.floor(eater.maxHp*.7);berry.berry(eater);assert.ok(eater.berry);
 const regen=duel('gossifleur','snorlax'),self=regen.actors[0];self.hp=Math.floor(self.maxHp/2);
 self.ready=regen.actors[1].ready=200;regen.step();assert.ok(self.regenUsed&&self.hp>self.maxHp/2);
 self.hp=10;regen.step();assert.equal(self.hp,10);
 const honey=new Battle({id:'help',seed:'bee',preset:'expansion-lab',teams:[[unit('combee',1,35),unit('squirtle',2,36),unit('pidgey',3,63)],[unit('snorlax',4,3)]]});
 for(const a of honey.actors)a.ready=500;
 honey.actors[1].hp=4;honey.actors[2].hp=1;
 for(let i=0;i<101;i++)honey.step();
 assert.ok(honey.actors[1].hp>4);assert.equal(honey.actors[2].hp,1);
});
test('Telepathy and Suction Cups apply only to area and planted hits respectively',()=>{
 const b=duel('squirtle','wobbuffet'),[a,d]=b.actors;
 const aoe=damageFor(a,d,'rock-slide'),direct=damageFor(a,d,'water-gun');
 d.card={...d.card,ability:'none'};
 assert.ok(damageFor(a,d,'rock-slide')>aoe);assert.equal(damageFor(a,d,'water-gun'),direct);
 const [x,y]=duel('squirtle','lileep').actors;
 assert.ok(damageFor(x,y,'water-gun',39)>damageFor(x,y,'water-gun',40));
});
test('Poison and Ghost provide triggers for different families, once per member',()=>{
 const b=new Battle({id:'tags',seed:'review',preset:'expansion-lab',teams:[[unit('gastly',1,35),unit('duskull',2,36),unit('oddish',3,43)],[unit('squirtle',4,27)]]});
 const [a,d,o,target]=b.actors;
 d.ready=o.ready=target.ready=500;target.hp=target.maxHp=1500;
 assert.equal(a.tiers?.ghost,1);assert.equal(a.tiers?.poison,1);
 for(let i=0;i<11;i++)b.step();
 assert.ok(a.venomUsed&&target.statuses.poison);assert.equal(target.statuses.poison.potency,1.1);
 a.energy=100;
 for(let i=0;i<45;i++)b.step();
 assert.ok(a.hauntUsed);assert.equal(target.stages.specialDefense.value,-1);
 assert.equal(alliances([unit('gastly',1,35),unit('gastly',2,36)]).ghost.tier,0);
});
test('Roles, item fit and type advice follow the actual moves and types',()=>{
 const c=cardFor(unit('squirtle',1,35));
 assert.equal(tactics(c).job,'Tank');assert.equal(tactics(c).channel,'Special');
 assert.equal(tactics(cardFor(unit('combee',2,38))).job,'Support');
 assert.equal(tactics(cardFor(unit('pidgey',3,39))).channel,'Mixed');
 assert.match(moveSummary('water-pulse'),/20% confusion/);
 assert.match(moveSummary('rock-slide'),/30% flinch/);
 assert.match(roleSearch('chingling'),/support/);
 assert.match(roleSearch('vulpix',true),/support/);
 assert.match(fitItem(c,'mystic-water'),/Water Gun/);assert.match(fitItem(c,'charcoal'),/No matching/);
 assert.equal(fitItem({...c,signatureMove:'protect'},'assault-vest'),'Disables Protect');
 const chart=matchup(['flying','fire']);assert.ok(chart.weak.includes('Rock ×4')&&chart.strong.includes('Ground ×0'));
 for(const card of playableCards){assert.ok(abilityText[card.ability],card.ability);assert.ok(roleSearch(card.species));}
 assert.equal(Object.keys(allianceIdentity).length,23);
 assert.equal(new Set(Object.values(allianceIdentity).map(x=>x[2])).size,23);
 for(const k of Object.keys(allianceIdentity))assert.ok(allianceHelp[k]);
});
test('Automatic formation places a tank before a ranged attacker and preserves stock',()=>{
 const m=newMatch(expansionConfig()),seat=m.seats[0];
 for(const [id,family] of ['squirtle','pidgey'].entries()){
  seat.units.push({id:id+100,family,rank:1,pos:null,contentVersion:'national-v0.6'});m.pool[family]--;
 }
 seat.level=2;autoPosition(seat);stockInvariant(m);
 assert.equal(seat.units[0].pos,35);assert.ok(seat.units[1].pos!>=40);
});
