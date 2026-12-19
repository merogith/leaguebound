import {processLeagueJob,type LeagueJob} from './league-job';
import {runLeagueJob} from './simulation-client';
import {newMatch,newProfile,stockInvariant} from './match';
import {expansionConfig,hash,rulesHash,cardFor,type TeamPower} from './data';
export async function verifyWorkerAgreement(){
 const rows=[];
 for(const kind of ['mega','tera','z'] as const){
  const match=newMatch(expansionConfig('worker-'+kind)),profile=newProfile(),seat=match.seats[0];match.round=21;match.megaUnlocked=true;seat.level=3;
  seat.units=[{id:1,family:'charmander',rank:3,pos:35,contentVersion:'national-v0.6'},{id:2,family:'squirtle',rank:2,pos:44,contentVersion:'national-v0.6'},{id:3,family:'tyrunt',rank:2,pos:36,contentVersion:'national-v0.6'}];match.nextId=100;
  for(const u of seat.units)match.pool[u.family]-=3**(u.rank-1);
  const power:TeamPower=kind==='mega'?{kind,unitId:1,formId:'charizard-mega-x'}:kind==='tera'?{kind,unitId:1,typeId:'fire'}:{kind,unitId:1,moveId:cardFor(seat.units[0]).signatureMove};seat.power=power;stockInvariant(match);
  const job:LeagueJob={kind:'start',match,profile},main=processLeagueJob(structuredClone(job)),worker=await runLeagueJob(structuredClone(job));
  stockInvariant(main.match);stockInvariant(worker.match);
  // The transport adds an `ok` envelope field. Compare the actual game state,
  // not transport metadata that is intentionally absent from the direct call.
  const mainHash=hash(main),workerHash=hash({match:worker.match,profile:worker.profile});if(mainHash!==workerHash)throw Error(`Worker disagreement: ${kind}; main replays ${main.match.fights.map(f=>f.result.hash).join(',')}; worker replays ${worker.match.fights.map(f=>f.result.hash).join(',')}`);
  rows.push({power:kind,mainHash,workerHash,battles:main.match.fights.length,replays:main.match.fights.map(f=>f.result.hash)});
 }
 return {check:'actual-browser-worker-agreement',rulesHash,rows};
}
