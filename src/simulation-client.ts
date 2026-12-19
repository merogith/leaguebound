import type {LeagueJob} from './league-job';
import type {Match,Profile} from './match';

type Result={match:Match;profile:Profile};
type Pending={id:number;job:LeagueJob;resolve:(value:Result)=>void;reject:(error:Error)=>void};
let worker:Worker|undefined,active:Pending|undefined,timer:ReturnType<typeof setTimeout>|undefined,serial=0;
const queue:Pending[]=[];

function fail(message:string){
 if(timer)clearTimeout(timer);timer=undefined;worker?.terminate();worker=undefined;
 const waiting=[...(active?[active]:[]),...queue.splice(0)];active=undefined;
 for(const request of waiting)request.reject(Error(message));
}
function dispatch(){
 if(active||!queue.length)return;
 active=queue.shift();
 if(!worker){
  try{worker=new Worker(new URL('./simulation.worker.ts',import.meta.url),{type:'module'});}
  catch(error){fail(`The battle worker could not start. Reload your checkpoint. ${String(error)}`);return;}
  worker.onerror=event=>fail(event.message||'The battle worker could not start. Reload your checkpoint.');
  worker.onmessage=event=>{
   const response=event.data;if(!active||response.requestId!==active.id)return;
   if(timer)clearTimeout(timer);timer=undefined;const request=active;active=undefined;
   if(response.ok)request.resolve({match:response.match,profile:response.profile});else request.reject(Error(response.error||'The round could not be resolved.'));
   dispatch();
  };
 }
 timer=setTimeout(()=>fail('This round took too long. Your preparation checkpoint is safe; reload to retry.'),60000);
 try{worker.postMessage({requestId:active!.id,job:active!.job});}catch(error){fail(`The battle worker could not receive this round. Reload your checkpoint. ${String(error)}`);}
}
export function runLeagueJob(job:LeagueJob):Promise<Result>{
 return new Promise((resolve,reject)=>{queue.push({id:++serial,job:structuredClone(job),resolve,reject});dispatch();});
}
if(typeof window!=='undefined')window.addEventListener('pagehide',()=>fail('This page was closed before the round finished. Reload the saved checkpoint.'));
