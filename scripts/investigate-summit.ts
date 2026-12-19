import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {newMatch,botPrepare,startRound,settleRound,stockInvariant,prepareRewards,defaultRewards} from '../src/match';
import {expansionConfig,rulesHash,cardFor,moveMap,type TeamPower} from '../src/data';
import {Battle} from '../src/battle';
import {megaOptions} from '../src/content/registry';
import {validatePower,zMoveFor} from '../src/combat/powers';
import {battleInsights} from '../src/presentation/battle-insights';

const folder='design/preparation-overhaul-2026-10-26';
const exposure=JSON.parse(readFileSync(`${folder}/summit-exposure-analysis.json`,'utf8'));
assert.equal(exposure.rulesHash,rulesHash);
const wanted=[...exposure.replaySamples.wins,...exposure.replaySamples.losses],rows=[];
for(const seed of [...new Set<string>(wanted.map((r:any)=>r.seed))]){
 const match=newMatch(expansionConfig(seed));
 while(match.phase!=='finished'){
  if(match.seats[0].hp>0)botPrepare(match,match.seats[0]);startRound(match,true);
  if(match.round===25){
   for(const request of wanted.filter((r:any)=>r.seed===seed)){
    const fight=match.fights.find(f=>f.a===request.seat&&f.b<0);assert.ok(fight);assert.equal(fight.result.hash,request.hash,'The diagnostic must reconstruct the actual recorded fight.');
    const result=new Battle(fight.result.input).run();assert.equal(result.hash,request.hash);
    const selected=result.input.powers?.[0],partner=selected&&selected.kind!=='none'?result.input.teams[0].find(u=>u.id===selected.unitId):undefined;
    const alternatives:{power:TeamPower;winner:number|null;tick:number;hash:string}[]=[];
    if(partner){
     const card=cardFor(partner,'expansion-lab'),signature=moveMap[card.signatureMove];
     const choices:TeamPower[]=[{kind:'none'},{kind:'tera',unitId:partner.id,typeId:signature.reference.type},...(zMoveFor(card.signatureMove)?[{kind:'z' as const,unitId:partner.id,moveId:card.signatureMove}]:[]),...megaOptions(card.species).map(formId=>({kind:'mega' as const,unitId:partner.id,formId}))];
     for(const power of choices){
      try{validatePower(power,result.input.teams[0],'expansion-lab');}catch{continue;}
      const input=structuredClone(result.input);input.powers=[power,...(input.powers||[]).slice(1)];const variant=new Battle(input,{captureFrames:false}).run();
      alternatives.push({power,winner:variant.winner,tick:variant.tick,hash:variant.hash});
     }
    }
    rows.push({matchedAlternatives:alternatives,seed,seat:request.seat,winner:result.winner,tick:result.tick,hash:result.hash,input:result.input,actors:result.survivors.map(a=>({id:a.id,species:a.card.species,hp:a.hp,damage:a.damage})),powerEvents:result.events.filter(e=>['power','mega'].includes(e.kind)),observations:battleInsights(result,0)});
   }
   break;
  }
  settleRound(match,undefined,false);stockInvariant(match);if(match.phase==='result')prepareRewards(match);if(match.phase==='reward')defaultRewards(match);stockInvariant(match);
 }
 console.log(`Reconstructed Summit samples for ${seed}.`);
}
assert.equal(rows.length,wanted.length);
writeFileSync(`${folder}/summit-reconstructed-battles.json`,JSON.stringify({engineRevision:exposure.engineRevision,rulesHash,executedAt:new Date().toISOString(),rows,limitations:['Eight exact recorded examples, selected to include wins and losses. Not a causal experiment or representative win-rate estimate.','No balance numbers changed. Aggregate rank/power correlations do not establish power strength.']},null,2)+'\n');
