import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle,damageFor,immunity,stat} from '../src/battle';
import {changeStage} from '../src/combat/expanded-rules';
import {exactUnit} from '../src/league/encounters';
import {cardFor} from '../src/data';
const make=(allies:string[],foes=['snorlax'])=>new Battle({id:'abilities',seed:'adapters',preset:'expansion-lab',teams:[allies.map((n,i)=>exactUnit(n,50,i+1,35+i)),foes.map((n,i)=>exactUnit(n,50,i+11,27+i))]});
test('Wonder Guard uses effectiveness, blocks neutral hits and preserves canonical single HP scaling',()=>{
 const b=make(['shedinja']),s=b.actors[0];
 assert.equal(s.maxHp,4);assert.equal(cardFor(exactUnit('shedinja',80,8,32)).battleStats.hp,4);
 assert.equal(immunity(s,'water-gun'),'Wonder Guard');assert.equal(immunity(s,'ember'),'');
});
test('Charged partners, auras and ruins end as allies leave',()=>{
 const b=make(['plusle','minun'],['ting-lu']),a=b.actors[0];
 assert.equal(stat(a,'specialAttack'),a.card.battleStats.specialAttack*1.5*.75);
 b.actors[1].hp=0;b.actors[2].hp=0;b.step();
 assert.equal(stat(a,'specialAttack'),a.card.battleStats.specialAttack);
});
test('Stages and conditional stats are evaluated per actor',()=>{
 const b=make(['meditite','bidoof','fletchling','archen']),[m,s,f,a]=b.actors;
 assert.equal(stat(m,'attack'),m.card.battleStats.attack*2);
 changeStage(b,m,s,'attack',2);assert.equal(s.stages.attack.value,4);
 changeStage(b,b.actors.at(-1)!,f,'defense',-1);assert.equal(f.stages.defense,undefined);
 a.hp=1;assert.equal(stat(a,'attack'),a.card.battleStats.attack/2);
});
test('Opening weather, terrain and stat activations use stable actor order',()=>{
 const b=make(['tapu-koko','tapu-bulu','koraidon','zacian']);
 assert.equal(b.terrain,'electric');assert.equal(b.weather,'sun');assert.equal(b.actors[3].stages.attack.value,1);
 assert.equal(b.events.filter(e=>e.kind==='terrain').length,1);
});
test('Berries wait for Unnerve, then Cheek Pouch adds recovery',()=>{
 const b=make(['skwovet'],['calyrex']),[a,foe]=b.actors;
 a.hp=1;a.item='sitrus-berry';b.berry(a);assert.equal(a.hp,1);
 foe.hp=0;b.berry(a);assert.ok(a.hp>a.maxHp/2);const hp=a.hp;b.berry(a);assert.equal(a.hp,hp);
});
test('Fire immunity, protection, Truant and contact moves use real battle events',()=>{
 const b=make(['dachsbun'],['charmander']),[target,source]=b.actors;
 assert.equal(immunity(target,'ember',source),'Well-Baked Body');
 // The planner avoids an immune target. Resolve an already committed release.
 source.action={move:'ember',target:target.id,center:target.pos!,release:1,serial:1};b.step();
 assert.ok(b.events.some(e=>e.kind==='immune'&&e.text==='Well-Baked Body'));
 assert.equal(target.stages.defense.value,2);
 const c=make(['urshifu-single-strike']),[f,def]=c.actors;
 def.protectedUntil=12;assert.ok(damageFor(f,def,'tackle')>0);assert.equal(damageFor(f,def,'water-gun'),0);
 assert.ok(make(['slaking']).run().events.some(e=>e.text==='Truant'));
});

test('Good as Gold blocks hostile status moves and Corrosion reaches Steel',()=>{
 const b=make(['salandit'],['gholdengo']),[user,target]=b.actors;
 assert.equal(immunity(target,'will-o-wisp',user),'Good as Gold');
 b.status(target,'poison',user,1);assert.ok(target.statuses.poison);
});
test('Aura Break reverses an active aura across the field',()=>{
 const b=make(['xerneas'],['snorlax','zygarde-50']),[user,target,breaker]=b.actors;
 const reduced=damageFor(user,target,'moonblast');
 breaker.hp=0;b.step();assert.ok(damageFor(user,target,'moonblast')>reduced);
});
test('Scrappy reaches Ghost types, Refrigerate changes the actual attack type',()=>{
 const b=make(['flamigo','aurorus'],['gastly']),[bird,ice,ghost]=b.actors;
 assert.ok(damageFor(bird,ghost,'tackle')>0);assert.ok(damageFor(ice,ghost,'round')>0);
});
test('Flower Veil protects living Grass allies from status and drops',()=>{
 const b=make(['florges','bulbasaur'],['snorlax']),[flower,grass,foe]=b.actors;
 changeStage(b,foe,grass,'speed',-1);b.status(grass,'burn',foe,1);
 assert.equal(grass.statuses.burn,undefined);assert.equal(grass.stages.speed,undefined);
 flower.hp=0;b.step();b.status(grass,'burn',foe,2);assert.ok(grass.statuses.burn);
});
