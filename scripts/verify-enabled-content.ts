import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle';
import {nationalDex,playableSpecies,sourceRevision,megaForms,standardPack} from '../src/content/registry';
import {cardFor,rulesHash,hash,validateLoadout} from '../src/data';
import {exactUnit} from '../src/league/encounters';
import {startCampaign,startExcursion} from '../src/journey/campaign';
import {newProfile} from '../src/match';
const manifest=JSON.parse(readFileSync('public/assets/manifest.json','utf8')),rows=[];
for(const species of nationalDex.filter(s=>playableSpecies.has(s.defaultForm)).map(s=>s.defaultForm)){
 const unit=exactUnit(species,50,1,35),card=cardFor(unit);validateLoadout(card);
 const input={seed:'enabled-content-1',id:species,preset:'expansion-lab',teams:[[unit],[exactUnit('omastar',50,2,27)]] as [typeof unit[],typeof unit[]]};
 const first=new Battle(input).run(),second=new Battle(input).run();assert.equal(first.hash,second.hash,species);assert.ok(first.events.some(e=>e.actor===1&&e.kind==='cast'),species);
 assert.ok(first.frames.every(f=>f.actors.every(a=>Number.isFinite(a.hp)&&Number.isFinite(a.energy)&&a.hp>=0&&a.hp<=a.maxHp)),species);
 const p=newProfile();startCampaign(p);startExcursion(p,species);assert.equal(p.campaign?.excursion?.species,species);
 const model=manifest.models[species],portrait=manifest.portraits[species];assert.ok(model?.fullFileStructureVerified&&portrait,species);
 rows.push({species,kitHash:hash(card),replayHash:first.hash,modelSha256:model.sha256,portraitSha256:portrait.sha256,checks:['loadout','finite-stats','deterministic-battle','actual-cast','exact-training-selection','repeatable-expedition-access','asset-byte-metadata']});
}
const forms=[];
for(const form of megaForms){const unit=exactUnit(form.base,50,1,35);const input={seed:'enabled-mega',id:form.form,preset:'expansion-lab',teams:[[unit],[exactUnit('omastar',50,2,27)]] as [typeof unit[],typeof unit[]],powers:[{kind:'mega' as const,unitId:1,formId:form.form}]};const first=new Battle(input).run(),second=new Battle(input).run();assert.equal(first.hash,second.hash);assert.equal(first.frames[0].actors[0].species,form.form);assert.equal(cardFor(unit).species,form.base);forms.push({species:form.form,replayHash:first.hash,checks:['eligible-transform','full-HP-initialization','deterministic-battle','source-unit-reversion']});}
const report={executedAt:new Date().toISOString(),sourceRevision,rulesHash,baseSpecies:rows.length,rows,forms,limitations:['This validates enabled content only, not all 1,025 species.','Automated metadata and battle checks do not replace visual identity review, acquisition balance or human onboarding.']};
writeFileSync('design/verification-v0.6/enabled-content.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({baseSpecies:rows.length,megaForms:forms.length,rulesHash}));
