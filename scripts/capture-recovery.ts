import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {Battle,type BattleInput} from '../src/battle';
import {rulesHash} from '../src/data';
import {expansionConfig} from '../src/data';
import {newMatch,newProfile,saveEnvelope} from '../src/match';
const target='.backups/v0.6-alpha2-before-recovery';
mkdirSync(target,{recursive:true});
if(existsSync(`${target}/replay-and-save.json`))throw Error('Recovery fixtures already exist.');
const fixtures=['fossil','tera','mega'].map((id,index)=>{
 const input:BattleInput={id:`recovery-${id}`,seed:'recovery-baseline',preset:'expansion-lab',teams:[[{id:1,family:index===2?'charmander':'omanyte',rank:3,pos:35},{id:2,family:'kabuto',rank:2,pos:44}],[{id:3,family:'squirtle',rank:3,pos:27},{id:4,family:'pikachu',rank:2,pos:12}]],powers:[index===2?{kind:'mega',unitId:1,formId:'charizard-mega-x'}:index===1?{kind:'tera',unitId:1,typeId:'grass'}:{kind:'none'},undefined]};
 const result=new Battle(input).run();return {input,hash:result.hash,winner:result.winner,tick:result.tick};
});
const profile=newProfile();profile.dex.pikachu={seen:true,caught:2,evolved:1,shiny:true,favorite:true};profile.research=70;profile.badges=['quarry'];profile.receipts=['recovery-fixture'];
writeFileSync(`${target}/replay-and-save.json`,JSON.stringify({rulesHash,fixtures,save:saveEnvelope(profile,newMatch(expansionConfig('recovery-baseline')))},null,2)+'\n');
console.log('Captured current-alpha reference battles and representative save.');
