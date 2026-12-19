import test from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,command,botPrepare,stockInvariant} from '../src/match';
import {expansionConfig,defaultConfig} from '../src/data';

function recruit(family:string,expanded=true){
 const m=newMatch(expanded?expansionConfig('bot-item-fixture'):defaultConfig('bot-item-fixture')),s=m.seats[0];
 for(const value of s.shop)if(value)m.pool[value]++;
 s.shop=[family,null,null,null,null];m.pool[family]--;
 assert.equal(command(m,0,{type:'buy',index:0},'fixture-buy'),undefined);
 s.gold=0;stockInvariant(m);return {m,s};
}
test('Expansion bot equips a matching type item instead of wasting an incompatible boost',()=>{
 const {m,s}=recruit('squirtle');s.bag=['charcoal','mystic-water'];botPrepare(m,s);
 assert.equal(s.units[0].item,'mystic-water');assert.deepEqual(s.bag,['charcoal']);stockInvariant(m);
});
test('Expansion bot preserves a status signature when a useful alternative to Assault Vest exists',()=>{
 const {m,s}=recruit('oddish');s.bag=['assault-vest','leftovers'];botPrepare(m,s);
 assert.equal(s.units[0].item,'leftovers');assert.deepEqual(s.bag,['assault-vest']);stockInvariant(m);
});
test('Preserved preset retains its original bot equipment ordering',()=>{
 const {m,s}=recruit('squirtle',false);s.bag=['charcoal','mystic-water'];botPrepare(m,s);
 assert.equal(s.units[0].item,'charcoal');stockInvariant(m);
});
function offer(m:ReturnType<typeof newMatch>,seat:number,families:string[]){
 const s=m.seats[seat];for(const f of s.shop)if(f)m.pool[f]++;
 s.shop=[...families];for(const f of families)m.pool[f]--;
}
test('Counter policy buys Grass coverage against the scouted Water opponent before another Water recruit',()=>{
 const m=newMatch(expansionConfig('counter-fixture')),s=m.seats[0];
 offer(m,1,['poliwag']);assert.equal(command(m,1,{type:'buy',index:0},'enemy'),undefined);m.seats[1].units[0].pos=3;
 offer(m,0,['squirtle','bulbasaur']);s.gold=1;s.previousOpponent=1;
 botPrepare(m,s,'counter');assert.equal(s.units[0]?.family,'bulbasaur');stockInvariant(m);
});
test('Contested policy avoids the family visibly collected by another seat when an equal-cost alternative exists',()=>{
 const m=newMatch(expansionConfig('contested-fixture')),s=m.seats[0];
 offer(m,1,['bulbasaur','bulbasaur','bulbasaur']);m.seats[1].gold=8;
 for(let i=0;i<3;i++)assert.equal(command(m,1,{type:'buy',index:i},'enemy-'+i),undefined);
 offer(m,0,['bulbasaur','squirtle']);s.gold=1;
 botPrepare(m,s,'contested');assert.equal(s.units[0]?.family,'squirtle');stockInvariant(m);
});
test('A full-bench expansion bot sells expendable reserve stock to keep pursuing its near-complete upgrade',()=>{
 const m=newMatch(expansionConfig('bench-upgrade')),s=m.seats[0];s.gold=200;
 for(let i=0;i<7;i++){offer(m,0,['charmander']);assert.equal(command(m,0,{type:'buy',index:0},'char-'+i),undefined);}
 const upgraded=s.units.filter(u=>u.family==='charmander'&&u.rank===2);upgraded[0].pos=35;upgraded[1].pos=36;
 for(const family of ['squirtle','oddish','poliwag','vulpix','magnemite','geodude','machop','eevee']){offer(m,0,[family]);assert.equal(command(m,0,{type:'buy',index:0},family),undefined);if(family==='squirtle')s.units.find(u=>u.family==='squirtle')!.pos=51;}
 assert.equal(s.units.filter(u=>u.pos===null).length,8);offer(m,0,['charmander']);s.gold=30;
 // Hold the shop fixed to exercise the sale at exactly eight copies.
 botPrepare(m,s,'opening',{rerolls:false,sales:true,saveXp:true});
 assert.equal(s.units.filter(u=>u.family==='charmander').reduce((n,u)=>n+3**(u.rank-1),0),8);
 stockInvariant(m);
 offer(m,0,['charmander']);s.gold=30;m.megaUnlocked=true;m.round=11;
 botPrepare(m,s,'reroll');
 assert.ok(s.units.some(u=>u.family==='charmander'&&u.rank===3));
 assert.equal(s.power?.kind,'mega');stockInvariant(m);
});
