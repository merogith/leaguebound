import {readFileSync,writeFileSync} from 'node:fs';
import {nationalDex,nationalForms,playableSpecies,sourceRevision,nationalPack,megaForms,supportedAbilities,standardFamilies} from '../src/content/registry';
import {rulesHash} from '../src/data';
const read=(file:string)=>{try{return JSON.parse(readFileSync(file,'utf8'));}catch{return undefined;}};
const manifest=read('public/assets/manifest.json'),smokes=read('design/verification-v0.6/enabled-content.json'),webgl=read(process.argv[2]||'design/verification-v0.6/webgl-roster-final.json')||read('design/verification-v0.6/webgl-roster-initial.json');
const balance=read(process.argv[3]||'design/preparation-overhaul-2026-10-26/balance-a0242368c0d2/run.json'),analysis=read(process.argv[4]||'design/preparation-overhaul-2026-10-26/balance-analysis-1000.json');
const currentRevision1000Matches=balance?.rulesHash===rulesHash&&balance?.completed===1000&&analysis?.rulesHash===rulesHash&&analysis?.completeMatches===1000;
const renderRows=webgl?.rulesHash===rulesHash?webgl?.measurements?.findLast((m:any)=>m.check==='enabled-roster-rendered')?.rows||[]:[];
// Model bytes alone do not prove that a species is ready. These are queue entries,
// not fallback move assignments. Keep a separate asset gate for the other bases.
const outstanding:[string[],string,string][]=[
 [['ditto'],'TRANSFORM','Resolve the Transform-only learnset under the two-automatic-move rule and test reversion.'],
 [['unown'],'HIDDEN-POWER','Document a legal second move and variable type adapter before offering the single-move form.'],
 [['smeargle'],'SKETCH','Require an explicit Sketch acquisition rule and evidence for each copied move.'],
 [['phanpy'],'PICKUP','Implement deterministic Pickup with item provenance and end-of-battle cleanup.'],
 [['castform','cherrim','wishiwashi-solo','minior-red-meteor','mimikyu-disguised','cramorant','eiscue-ice','morpeko-full-belly'],'FORM-STATE','Prove the state transition, exact alternate form assets, stat changes and replay reversion.'],
 [['arceus','silvally'],'ITEM-FORM','Resolve form-specific item requirements within the single-item rule and verify each allowed appearance.'],
 [['darmanitan-standard'],'SHEER-FORCE','Classify secondary effects per chosen move and test suppression and damage together.'],
 [['yamask','cofagrigus','runerigus','passimian'],'ABILITY-TRANSFER','Specify legal ability donors, exclusions, simultaneous triggers and battle-only reset.'],
 [['hoopa'],'MAGICIAN','Verify battle-only item transfer and restoration without duplicating held equipment.'],
 [['oricorio-baile'],'DANCER','Identify supported dance moves and define ordering without recursive copies.'],
 [['wimpod','golisopod'],'SWITCH','Resolve switching abilities without adding mid-battle substitutions to the locked lineup.'],
 [['pyukumuku'],'INNARDS-OUT','Verify an exact legal pair and final damage on knockout without recursive retaliation.'],
 [['cosmog','cosmoem'],'LIMITED-KIT','Review the restricted learnset against the two automatic actions and define playable status effects.'],
 [['meltan'],'MAGNET-PULL','Resolve the switching-dependent ability under locked combat teams.'],
 [['yamper'],'BALL-FETCH','Reconcile Ball Fetch with post-battle capture and single-settlement receipts.'],
 [['duraludon'],'WEIGHT','Pin weights and a working weight-sensitive move before offering weight-changing abilities.'],
 [['bramblin','brambleghast'],'WIND-RIDER','Pin wind flags and test the immunity, stage boost and trigger order.'],
 [['toedscool','toedscruel'],'MYCELIUM-MIGHT','Verify status priority and defensive ability bypass on the exact selected status kit.'],
 [['tatsugiri-curly'],'COMMANDER','Specify a supported ally interaction, exact form and occupancy lifecycle.'],
 [['pecharunt'],'POISON-PUPPETEER','Implement poison-source attribution and the resulting confusion, including immunity and reflection.']
];
const rows=nationalDex.map(s=>{
 const form=nationalForms[s.defaultForm],model=manifest.models[s.defaultForm],portrait=manifest.portraits[s.defaultForm],enabled=playableSpecies.has(s.defaultForm),authored=nationalPack.blocked.find(b=>b.species===s.defaultForm);
 const blockers:{id:string;action:string}[]=authored?.blockers.map(b=>({id:b.id,action:b.action}))||[];
 if(!enabled&&!blockers.some(b=>b.id.endsWith('-KIT')||b.id.endsWith('-LEARNSET')))blockers.push({id:`NAT-${s.id}-KIT`,action:'Author an individual exact-form/version kit, evolution/copy policy and effect fixtures; do not infer moves from type.'});
 const next=outstanding.find(([names])=>names.includes(s.defaultForm));
 if(!enabled&&next)blockers.push({id:`NAT-${s.id}-${next[1]}`,action:next[2]});
 if(!model&&!blockers.some(b=>b.id.endsWith('-ASSET')))blockers.push({id:`NAT-${s.id}-ASSET`,action:'Obtain a pinned exact base-form 3D model, verify bytes and appearance; no generic substitute.'});
 if(!portrait)blockers.push({id:`NAT-${s.id}-PORTRAIT`,action:'Import and verify the exact source portrait.'});
 if(!form.abilities.some(a=>!a.hidden&&supportedAbilities.has(a.id))&&!blockers.some(b=>b.id.endsWith('-ABILITY')))blockers.push({id:`NAT-${s.id}-ABILITY`,action:'Specify, source and execute an adapter for a legal normal ability.'});
 const smoke=smokes?.rulesHash===rulesHash?smokes.rows.find((r:any)=>r.species===s.defaultForm):undefined,rendered=renderRows.find((r:any)=>r.species===s.defaultForm&&r.rendered);
 return {nationalId:s.id,species:s.defaultForm,generation:s.generation,status:enabled?'enabled-alpha':'blocked-content',canonical:{revision:sourceRevision,pokemonId:form.id},evidence:{identity:true,exactModelBytes:!!model?.fullFileStructureVerified,portraitBytes:!!portrait,deterministicSmoke:!!smoke,replayHash:smoke?.replayHash,trainingAndExpeditionAccess:!!smoke,webglRender:!!rendered,humanVisualIdentityReview:'not certified'},blockers};
});
const plan=read('design/update-v0.6.json');
const report={generatedAt:new Date().toISOString(),status:'partial implementation; full National release gate open',rulesHash,sourceRevision,target:1025,enabledBaseSpecies:rows.filter(r=>r.status==='enabled-alpha').length,enabledExtraForms:[...playableSpecies].filter(s=>!nationalDex.some(n=>n.defaultForm===s)),standardFamilies:standardFamilies.length,missingBaseModels:rows.filter(r=>!r.evidence.exactModelBytes).length,unimplementedBaseSpecies:rows.filter(r=>r.status!=='enabled-alpha').length,fullNationalReleaseReady:false,releaseGates:{allBaseSpecies:false,allAdvertisedFormAdapters:false,allVisualIdentityReviews:false,final1000Matches:false,fiveFreshHumanOnboardings:false,secondLowerEndDevice:false,currentRevision1000Matches},currentRevisionBalanceEvidence:currentRevision1000Matches?{index:process.argv[3]||'design/preparation-overhaul-2026-10-26/balance-a0242368c0d2/run.json',completeMatches:1000,analysis:process.argv[4]||'design/preparation-overhaul-2026-10-26/balance-analysis-1000.json',boundary:'Current alpha verified. The eventual completed National release must be rerun after any rules change.'}:undefined,deferredMechanics:plan.features.filter((f:any)=>JSON.stringify(f).includes('defer')),rows};
report.deferredMechanics=plan.conceptCoverage.filter((f:any)=>f.disposition!=='required');
const baseNames=new Set(nationalDex.map(s=>s.defaultForm));
const forms=Object.values(nationalForms).filter(f=>!baseNames.has(f.name)).map(f=>{
 const deferred=f.name.includes('-gmax')||f.name.includes('-primal')||['necrozma-ultra','necrozma-dusk','necrozma-dawn','kyurem-black','kyurem-white'].includes(f.name);
 return {species:f.name,nationalId:f.nationalId,status:playableSpecies.has(f.name)?'enabled-alpha':deferred?'excluded-by-design':'not-enabled',canonical:{revision:sourceRevision,pokemonId:f.id},reason:playableSpecies.has(f.name)?'Enabled transformation/stance contract; see executed form fixtures.':deferred?'Special transformation excluded by document 23; ordinary base species remains required.':'FORM-'+f.id+': requires its own eligibility, kit, asset, transformation/reversion and executed fixtures.'};
});
writeFileSync('design/implementation-form-coverage-v0.6.json',JSON.stringify({rulesHash,sourceRevision,inventoryBoundary:'Stat/form identities from the pinned source; cosmetic-only forms without separate stat identities require an additional asset ledger. No complete all-form claim.',forms},null,2)+'\n');
writeFileSync('design/implementation-coverage-v0.6.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({enabledBaseSpecies:report.enabledBaseSpecies,extraForms:report.enabledExtraForms.length,missingModels:report.missingBaseModels,remainingKits:report.unimplementedBaseSpecies,smokeRows:rows.filter(r=>r.evidence.deterministicSmoke).length,renderedRows:rows.filter(r=>r.evidence.webglRender).length}));
