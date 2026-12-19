import {Battle} from '../src/battle';
import {cardFor,familyMap,rulesHash,type Unit} from '../src/data';
import {standardFamilies} from '../src/content/registry';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const rows=[];
for(const rank of [1,2,3]){
 const units:Unit[]=standardFamilies.map((family,i)=>({family,rank,id:i+1,pos:35,contentVersion:'national-v0.6'}));
 const stats=units.map(u=>{const c=cardFor(u);return {rank,family:u.family,species:c.species,cost:familyMap[u.family].cost,repeat:c.repeatMove,signature:c.signatureMove,wins:0,losses:0,draws:0,casts:0,signatures:0,neverActed:0};});
 for(let i=0;i<units.length;i++)for(let j=i+1;j<units.length;j++){
  const result=new Battle({id:'trial',seed:'strategy-'+i+'-'+j+'-'+rank,preset:'expansion-lab',teams:[[units[i]],[{...units[j],pos:11}]]},{captureFrames:false}).run();
  for(const [side,index] of [i,j].entries()){
   const row=stats[index];
   if(result.winner===null)row.draws++;else if(result.winner===side)row.wins++;else row.losses++;
   const actions=result.events.filter(e=>e.actor===units[index].id&&e.kind==='cast');
   row.casts+=actions.length;row.signatures+=actions.filter(e=>e.move===row.signature).length;
   if(!actions.length)row.neverActed++;
  }
 }
 for(const s of stats)assert.equal(s.wins+s.losses+s.draws,units.length-1);
 rows.push(...stats);
 console.log('Rank',rank, [1,2,3,4].map(t=>{const bucket=stats.filter(s=>s.cost===t);return Math.round(bucket.reduce((n,s)=>n+s.wins,0)/bucket.length/63*100)}));
}
writeFileSync(process.argv[2],JSON.stringify({rulesHash,method:'Each unordered pair of Standard families once per rank at distance 3. Default moves, no items or powers. No team synergies. Diagnostic only.',duels:rows.length*63/2,rows},null,2)+'\n');
