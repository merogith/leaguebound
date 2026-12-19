import {readFileSync,writeFileSync} from 'node:fs';

type Power={kind:string;unitId?:number};
type SeatRound={seat:number;policy:string;megaEligible:number[];zEligible:number[];selectedPower:Power;composition:{family:string;rank:number}[]};
type Fight={a:number;b:number;ghost:boolean;winner:number|null;tick:number;powerEvents:{kind:string;text:string}[]};
type Result={seed:string;rounds:{round:number;seats:SeatRound[];battles:Fight[]}[];standings:{seat:number;placement:number;policy:string}[]};
type Batch={rulesHash:string;completed:number;results:Result[]};
const [output,...inputs]=process.argv.slice(2);
if(!output||!inputs.length)throw Error('Usage: analyze-recovery.ts OUTPUT INPUT [INPUT ...]');
const seeds=new Set<string>();let pinnedRules:string|undefined,completeMatches=0;
const finalRounds:Record<string,number>={},powers:Record<string,number>={},powerEvents:Record<string,number>={},ranks:Record<string,number>={};
const policies:Record<string,{players:number;wins:number;top4:number;placementTotal:number;megaEligibleSeatRounds:number;selectedPowers:Record<string,number>}>={};
const neutrals:Record<string,{seatBattles:number;wins:number;draws:number;losses:number;ticks:number}>={};
let battles=0,ticks=0,draws=0,seatRounds=0,unlockedSeatRounds=0;
for(const input of inputs){
 const batch:Batch=JSON.parse(readFileSync(input,'utf8'));
 if(pinnedRules&&batch.rulesHash!==pinnedRules)throw Error('Refusing to combine different rules revisions.');pinnedRules=batch.rulesHash;
 if(batch.completed!==batch.results.length)throw Error('Completed-match count disagrees with actual results.');
 for(const result of batch.results){
  if(seeds.has(result.seed))throw Error('Refusing to count duplicate seeds.');seeds.add(result.seed);completeMatches++;
 const last=result.rounds.at(-1);if(!last||result.standings.length!==8)throw Error('Incomplete League result.');
 finalRounds[last.round]=(finalRounds[last.round]||0)+1;
 for(const seat of result.standings){
  const p=policies[seat.policy]||={players:0,wins:0,top4:0,placementTotal:0,megaEligibleSeatRounds:0,selectedPowers:{}};
  p.players++;p.placementTotal+=seat.placement;if(seat.placement===1)p.wins++;if(seat.placement<=4)p.top4++;
 }
 for(const round of result.rounds){
  for(const seat of round.seats){
   seatRounds++;for(const unit of seat.composition)ranks[unit.rank]=(ranks[unit.rank]||0)+1;
   if(round.round<11)continue;unlockedSeatRounds++;
   const kind=seat.selectedPower.kind,p=policies[seat.policy];
   powers[kind]=(powers[kind]||0)+1;p.selectedPowers[kind]=(p.selectedPowers[kind]||0)+1;
   if(seat.megaEligible.length)p.megaEligibleSeatRounds++;
  }
  for(const fight of round.battles){
   battles++;ticks+=fight.tick;if(fight.winner===null)draws++;
   for(const event of fight.powerEvents){const kind=event.kind==='mega'?'mega':event.text==='Z-Move committed'?'zCommitted':event.text?.endsWith(' Tera')?'tera':'other';powerEvents[kind]=(powerEvents[kind]||0)+1;}
   if(fight.b<0){const n=neutrals[round.round]||={seatBattles:0,wins:0,draws:0,losses:0,ticks:0};n.seatBattles++;n.ticks+=fight.tick;if(fight.winner===0)n.wins++;else if(fight.winner===null)n.draws++;else n.losses++;}
  }
 }
}
}
const report={executedAt:new Date().toISOString(),inputFiles:inputs,rulesHash:pinnedRules,completeMatches,distinctSeats:completeMatches*8,seatRounds,unlockedSeatRounds,battles,averageBattleSeconds:Number((ticks/battles/20).toFixed(2)),drawBattles:draws,roundCapMatches:finalRounds[30]||0,finalRounds,selectedPowerSeatRounds:powers,recordedPowerEvents:powerEvents,deployedRankObservations:ranks,policies:Object.fromEntries(Object.entries(policies).map(([name,p])=>[name,{...p,averagePlacement:Number((p.placementTotal/p.players).toFixed(3)),top4Rate:Number((p.top4/p.players).toFixed(3))}])),neutralResults:Object.fromEntries(Object.entries(neutrals).map(([round,n])=>[round,{...n,clearRate:Number((n.wins/n.seatBattles).toFixed(3)),averageSeconds:Number((n.ticks/n.seatBattles/20).toFixed(2))}])),limitations:['Deterministic bot diagnostics, not human balance certification.','Power events count rendered fight records; ghost fights can expose a seat more than once per round. Z commitment does not establish successful damage.','Purchase data records preparation net token/gold changes, not a complete per-command transaction ledger.','This establishes only the supplied current-alpha sample; the complete National release requires its own final-revision evidence.']};
writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({matches:report.completeMatches,battles,selectedPowers:powers,roundCapMatches:report.roundCapMatches}));
