import {writeFileSync,mkdirSync} from 'node:fs';
import {newMatch,botPrepare,startRound,settleRound,prepareRewards,defaultRewards,stockInvariant,type BotTrial} from '../src/match';
import {expansionConfig,cardFor,moveMap,rulesHash,type TeamPower} from '../src/data';
import {botPolicyFor} from '../src/league/bots';
import {megaOptions} from '../src/content/registry';
import {zMoveFor} from '../src/combat/powers';
import {Battle,type BattleResult} from '../src/battle';

const [destination,variation,first='3100',count='40']=process.argv.slice(2);
const variants=['control','roll','trim','xp','final'];
const variant=variants.indexOf(variation);
if(variant<0||!destination)throw Error('Use an output directory and '+variants.join(', '));
mkdirSync(destination,{recursive:true});
const results:unknown[]=[];
function experiment(result:BattleResult,side:number,power:TeamPower){
 const input=structuredClone(result.input);
 input.powers![side]=power;
 const replay=new Battle(input,{captureFrames:false}).run();
 const events=replay.events.filter(e=>power.kind!=='none'&&e.actor===power.unitId);
 return {power,win:replay.winner===side,draw:replay.winner===null,activation:events.some(e=>['power','mega'].includes(e.kind)),committed:events.some(e=>e.kind==='power'&&e.text==='Z-Move committed'),released:events.some(e=>e.kind==='release'&&moveMap[e.move||'']?.zMove),zDamage:events.reduce((sum,e)=>sum+(e.kind==='damage'&&moveMap[e.move||'']?.zMove?e.amount||0:0),0),hash:replay.hash};
}
for(let n=Number(first);n<Number(first)+Number(count);n++){
 const match=newMatch(expansionConfig('recovery-'+n));
 const seats=match.seats.map(s=>({seat:s.id,policy:botPolicyFor(match.config.seed,s.id),counts:{} as Record<string,number>,spending:{} as Record<string,number>,offers:{} as Record<string,number>,bought:{} as Record<string,number>,contestedExits:0,firstUpgrade:0,firstRank3:0,megaRound:0,placement:0}));
 const trial:BotTrial={rerolls:variant>=1,sales:variant>=2,saveXp:variant>=3,record(id,event,family,amount){
   const seat=seats[id],counts=seat.counts;
   counts[event]=(counts[event]||0)+1;
   if(amount)seat.spending[event]=(seat.spending[event]||0)+amount;
   if(family&&event==='offered')seat.offers[family]=(seat.offers[family]||0)+1;
   if(family&&event==='purchase')seat.bought[family]=(seat.bought[family]||0)+1;
   if(event==='sale'&&match.seats.some(s=>s.id!==id&&s.hp>0&&s.units.some(u=>u.family===family))&&!match.seats[id].units.some(u=>u.family===family))seat.contestedExits++;
 }};
 const powers:unknown[]=[],summit:unknown[]=[],rounds:unknown[]=[];
 while(match.phase!=='finished'){
   if(match.seats[0].hp>0)botPrepare(match,match.seats[0],undefined,trial);
   startRound(match,true,trial);
   for(const s of match.seats.filter(s=>s.hp>0)){
     const row=seats[s.id],team=s.units.filter(u=>u.pos!==null&&!u.restrictedPermit);
     if(team.some(u=>u.rank>1))row.firstUpgrade||=match.round;
     if(team.some(u=>u.rank===3))row.firstRank3||=match.round;
     if(match.megaUnlocked&&team.some(u=>u.rank===3&&megaOptions(cardFor(u).species).length))row.megaRound||=match.round;
   }
   for(const fight of match.fights){
    const {a,b,result,ghost}=fight;
    if(match.round===25){
     const input=structuredClone(result.input);
     for(const u of input.teams[0])u.pos=u.pos!+7-2*(u.pos!%8);
     const mirror=new Battle(input,{captureFrames:false}).run();
     summit.push({seat:a,original:result.winner===0,mirrored:mirror.winner===0,hashes:[result.hash,mirror.hash]});
    }
    if(!match.megaUnlocked||![0,4].includes(variant))continue;
    for(const side of b<0?[0]:[0,1]){
     const team=result.input.teams[side];
     const ace=team.find(u=>u.rank===3&&!u.restrictedPermit&&megaOptions(cardFor(u).species).length&&zMoveFor(cardFor(u).signatureMove));
     if(!ace)continue;
     const card=cardFor(ace),unitId=ace.id;
     const options:TeamPower[]=[{kind:'none'},{kind:'mega',unitId,formId:megaOptions(card.species)[0]},{kind:'tera',unitId,typeId:card.types.includes(moveMap[card.signatureMove].reference.type)?moveMap[card.signatureMove].reference.type:card.types[0]},{kind:'z',unitId,moveId:card.signatureMove}];
     powers.push({round:match.round,side,ghost,seat:side?b:a,species:card.species,selected:result.input.powers![side],original:result.hash,variants:options.map(p=>experiment(result,side,p))});
    }
   }
   rounds.push({round:match.round,hashes:match.fights.map(f=>f.result.hash)});
   settleRound(match,undefined,false);stockInvariant(match);
   if(match.phase==='result')prepareRewards(match);
   if(match.phase==='reward')defaultRewards(match);
   stockInvariant(match);
 }
 seats.forEach(s=>s.placement=match.seats[s.seat].placement!);
 results.push({seed:match.config.seed,seats,summit,powers,rounds});
 writeFileSync(destination+'/'+variation+'-'+first+'.json',JSON.stringify({rulesHash,variation,results}));
 if(results.length%10===0)console.log(variation,results.length);
}
