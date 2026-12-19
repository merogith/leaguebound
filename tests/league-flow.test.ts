import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle';
import {expansionConfig,defaultConfig} from '../src/data';
import {newMatch,newProfile,command,startRound,stockInvariant,saveEnvelope,loadEnvelope,settleRound} from '../src/match';

test('Standard overtime resolves a formerly drawn durable matchup deterministically',()=>{
 const input={seed:'overtime-check',id:'duel',preset:'expansion-lab',teams:[[{id:1,family:'snorlax',rank:2,pos:35,item:'leftovers'}],[{id:2,family:'magnemite',rank:2,pos:27,item:'leftovers'}]]} as const;
 const first=new Battle(structuredClone(input) as any).run();
 assert.notEqual(first.winner,null,'Living teams should get a decisive overtime window.');
 assert.ok(first.tick>500&&first.tick<=1100);
 assert.equal(first.hash,new Battle(structuredClone(input) as any).run().hash);
});
test('Genuine mutual immunity stays a bounded draw rather than an arbitrary HP winner',()=>{
 const result=new Battle({seed:'immunity',id:'duel',preset:'expansion-lab',teams:[[{id:1,family:'snorlax',rank:2,pos:35}],[{id:2,family:'gastly',rank:2,pos:27}]]}).run();
 assert.equal(result.winner,null);assert.equal(result.tick,1100);
});
test('Combat purchases, reserve order and next formation survive reload without changing the current fight',()=>{
 const m=newMatch(expansionConfig('combat-shopping')),profile=newProfile(),s=m.seats[0];
 assert.equal(command(m,0,{type:'buy',index:0},'opening',profile),undefined);
 const first=s.units[0];assert.equal(command(m,0,{type:'place',unit:first.id,pos:35},'deploy'),undefined);
 startRound(m);const original=m.fights.map(f=>f.result.hash),originalInput=structuredClone(m.fights[0].result.input);
 const slot=s.shop.findIndex(Boolean);assert.ok(slot>=0);
 assert.equal(command(m,0,{type:'buy',index:slot},'during-combat',profile),undefined);
 assert.equal(command(m,0,{type:'place',unit:first.id,pos:null,index:6},'next-formation'),undefined);
 assert.equal((first as any).benchSlot,6);assert.equal(m.phase,'combat');
 assert.deepEqual(m.fights[0].result.input,originalInput);stockInvariant(m);
 const restored=loadEnvelope(saveEnvelope(profile,m));
 assert.equal(restored.match?.phase,'combat');
 assert.deepEqual(restored.match?.seats[0],s);
 assert.deepEqual(restored.match?.fights.map(f=>f.result.hash),original);
 stockInvariant(restored.match!);settleRound(restored.match!,restored.profile,false);stockInvariant(restored.match!);
});
test('Reserve slots swap with a board unit even when the reserve is full; duplicates stay conserved',()=>{
 const m=newMatch(expansionConfig('bench-swaps')),s=m.seats[0];
 const family='bulbasaur';s.shop.forEach(f=>{if(f)m.pool[f]++;});s.shop=[];
 s.units=Array.from({length:9},(_,i)=>({id:m.nextId++,family,rank:1,pos:i===0?35:null,...(i?{benchSlot:i-1}:{})}));m.pool[family]-=9;
 const [board,...bench]=s.units;
 assert.equal(command(m,0,{type:'place',unit:board.id,pos:null,index:3},'full-swap'),undefined);
 assert.equal(board.pos,null);assert.equal((board as any).benchSlot,3);assert.equal(bench[3].pos,35);
 assert.equal(command(m,0,{type:'place',unit:board.id,pos:null,index:7},'reorder'),undefined);
 assert.equal((board as any).benchSlot,7);assert.equal((bench[7] as any).benchSlot,3);stockInvariant(m);
});
test('The preserved classic rules keep their combat editing boundary',()=>{
 const m=newMatch(defaultConfig('classic-combat'));startRound(m);
 assert.equal(command(m,0,{type:'reroll'},'classic'), 'Wait for preparation.');
});
