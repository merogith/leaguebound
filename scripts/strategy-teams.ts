import {writeFileSync} from 'node:fs';
import {Battle} from '../src/battle';
import {familyMap,cardFor,rulesHash,type Unit} from '../src/data';
import {standardFamilies} from '../src/content/registry';
import {tactics} from '../src/league/tactics';
import assert from 'node:assert/strict';

// Matched lineups isolate one slot. Every family faces the same opposing
// candidates. Copy both supports to both sides and alternate side and ID order.
const rows=[];
for(const rank of [1,2,3]){
 for(const family of standardFamilies){
  const row={family,rank,cost:familyMap[family].cost,wins:0,losses:0,draws:0,casts:0};
  for(let i=0;i<32;i++){
   const rival=standardFamilies[(i*17+rank*9)%64];
   const allies=['squirtle','snorlax','geodude','machop','shieldon'].filter(f=>standardFamilies.includes(f)&&![family,rival].includes(f));
   const partner=['pikachu','jigglypuff','litwick','joltik','oddish','ralts'].filter(f=>![family,rival].includes(f));
   const formation=(pick:string,side:number)=>[allies[i%allies.length],partner[i%partner.length],pick].map((id,j)=>{
    const u:Unit={family:id,rank,id:1+j+3*side,pos:35,contentVersion:'national-v0.6'};
    const pos=j===0?35:j===1?52:tactics(cardFor(u),id).front?36:43;
    u.pos=side===0?pos:63-pos;
    return u;
   });
   for(const side of [0,1]){
    const result=new Battle({id:'team',seed:'team-'+rank+'-'+i,preset:'expansion-lab',teams:[formation(side?rival:family,0),formation(side?family:rival,1)]},{captureFrames:false}).run();
    if(result.winner===null)row.draws++;else if(result.winner===side)row.wins++;else row.losses++;
    row.casts+=result.events.filter(e=>e.actor===3+side*3&&e.kind==='cast').length;
   }
  }
  assert.equal(row.wins+row.draws+row.losses,64);
  rows.push(row);
 }
 console.log('Finished rank',rank);
}
writeFileSync(process.argv[2],JSON.stringify({rulesHash,method:'Mirrored 3v3. Vary one slot against 32 fixed opponents, mixing five front and six partner families, avoiding same-family partners. Both board sides, default kits, no items or powers. Descriptive only.',battles:rows.length*64,rows},null,2)+'\n');
