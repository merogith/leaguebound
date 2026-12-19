import { processLeagueJob, type LeagueJob } from './league-job';
self.onmessage=(event:MessageEvent<{requestId:number;job:LeagueJob}>)=>{
  const {requestId,job}=event.data;
  try{self.postMessage({requestId,ok:true,...processLeagueJob(job)});}
  catch(error){self.postMessage({requestId,ok:false,error:error instanceof Error?error.message:String(error)});}
};
