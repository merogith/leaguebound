import { startRound, settleRound, type Match, type Profile } from './match';
export type LeagueJob={kind:'start'|'settle';match:Match;profile:Profile};
export function processLeagueJob(job:LeagueJob){
  if(job.kind==='start')startRound(job.match);else settleRound(job.match,job.profile);
  return {match:job.match,profile:job.profile};
}
