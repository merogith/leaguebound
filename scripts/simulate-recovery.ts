import {existsSync,mkdirSync,renameSync,writeFileSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {newMatch,botPrepare,startRound,settleRound,prepareRewards,defaultRewards,stockInvariant} from '../src/match';
import {expansionConfig,hash,rulesHash,cardFor,represented} from '../src/data';
import {megaOptions} from '../src/content/registry';
import {zMoveFor} from '../src/combat/powers';
import {botPolicyFor} from '../src/league/bots';

const count=Number(process.argv[2]||25),offset=Number(process.argv[3]||0),output=process.argv[4]||'design/recovery-audit-2026-10-26/matches-0.json';
if(!Number.isInteger(count)||count<1||!Number.isInteger(offset)||offset<0)throw Error('Use positive count and nonnegative offset.');
mkdirSync(path.dirname(output),{recursive:true});
const started=Date.now(),results:unknown[]=[];
let priorMs=0;
if(process.argv.includes('--resume')&&existsSync(output)){
 const saved=JSON.parse(readFileSync(output,'utf8'));
 if(saved.rulesHash!==rulesHash||saved.seedOffset!==offset||saved.requested!==count||saved.completed!==saved.results.length||saved.completed>count||
    !saved.results.every((r:{seed:string;standings:unknown[]},i:number)=>r.seed==='recovery-'+(offset+i)&&r.standings.length===8))throw Error('Partial batch does not match the current rules and seeds.');
 results.push(...saved.results);priorMs=saved.elapsedMs;
}
for(let index=results.length;index<count;index++){
 const m=newMatch(expansionConfig(`recovery-${offset+index}`)),rounds:unknown[]=[],hashes:string[]=[];
 while(m.phase!=='finished'){
  const before=m.seats.map(s=>({gold:s.gold,level:s.level,tokens:s.units.reduce((n,u)=>n+represented(u),0)}));
  if(m.seats[0].hp>0)botPrepare(m,m.seats[0]);startRound(m,true);
  const seats=m.seats.filter(s=>s.hp>0).map(s=>{
   const deployed=s.units.filter(u=>u.pos!==null);
   return {seat:s.id,policy:botPolicyFor(m.config.seed,s.id),hp:s.hp,gold:s.gold,level:s.level,goldSpentPreparation:before[s.id].gold-s.gold,netRecruitTokens:s.units.reduce((n,u)=>n+represented(u),0)-before[s.id].tokens,
    megaEligible:deployed.filter(u=>u.rank===3&&!u.restrictedPermit&&megaOptions(cardFor(u,m.config.preset).species).length).map(u=>u.id),
    zEligible:deployed.filter(u=>zMoveFor(cardFor(u,m.config.preset).signatureMove)).map(u=>u.id),
    selectedPower:s.power||{kind:'none'},composition:deployed.map(u=>({family:u.family,species:cardFor(u,m.config.preset).species,rank:u.rank,item:u.item}))};
  });
  const battles=m.fights.map(f=>{
   hashes.push(f.result.hash);
   return {a:f.a,b:f.b,ghost:f.ghost,winner:f.result.winner,tick:f.result.tick,hash:f.result.hash,powers:f.result.input.powers,
    powerEvents:f.result.events.filter(e=>e.kind==='power'||e.kind==='mega').map(e=>({tick:e.tick,actor:e.actor,kind:e.kind,text:e.text})),
    faints:f.result.events.filter(e=>e.kind==='faint').length};
  });
  rounds.push({round:m.round,seats,battles});settleRound(m,undefined,false);stockInvariant(m);
  if(m.phase==='result')prepareRewards(m);if(m.phase==='reward')defaultRewards(m);stockInvariant(m);
  if(m.round>30)throw Error('Round cap exceeded.');
 }
 results.push({seed:m.config.seed,rounds,hash:hash(hashes),standings:m.rankings.map(id=>({seat:id,placement:m.seats[id].placement,policy:botPolicyFor(m.config.seed,id),wins:m.seats[id].wins,hp:m.seats[id].hp}))});
 const report={status:'executed-current-alpha-diagnostic',rulesHash,engineRevision:JSON.parse(readFileSync('src/content/engine-revision.json','utf8')).engineHash,requested:count,completed:results.length,seedOffset:offset,elapsedMs:priorMs+Date.now()-started,executedAt:new Date().toISOString(),limitations:['Five deterministic local bot policies; not human balance evidence.','No mixing with previous rules revisions. Full National release gates remain separate.'],results};
 writeFileSync(output+'.partial',JSON.stringify(report)+'\n');
 renameSync(output+'.partial',output);
 if((index+1)%5===0||index===count-1)console.log(`${index+1}/${count} complete matches; ${Math.round((Date.now()-started)/1000)}s; stock/permits intact`);
}
