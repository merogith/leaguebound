import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {stockInvariant,newProfile,newMatch,saveEnvelope} from '../src/match.ts';
import {defaultConfig} from '../src/data.ts';
import {playableSpecies} from '../src/content/registry.ts';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import {completeLeague,freshJourney} from './browser.playthroughs.mjs';

const args=process.argv.slice(2);
const option=(name,fallback)=>{const index=args.indexOf(name);return index<0?fallback:args[index+1];};
let url=option('--url','');
let localServer;
if(!url){
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 url=`http://127.0.0.1:${port}/`;
 localServer=spawn(process.execPath,['scripts/serve.mjs','--port',String(port)],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{localServer.kill();reject(Error('Local test server did not start.'));},30000);
  localServer.stdout.on('data',data=>{if(String(data).includes('Leaguebound is ready:')){clearTimeout(timeout);resolve();}});
  localServer.once('error',error=>{clearTimeout(timeout);reject(error);});
  localServer.once('exit',code=>{clearTimeout(timeout);reject(Error(`Local test server exited: ${code}`));});
 });
 const health=await fetch(`${url}health`).then(r=>r.json());assert.equal(health.app,'leaguebound');
}
const selected=option('--case','all');
const output=option('--output','output/playwright/integration');
mkdirSync(output,{recursive:true});
let browser;
const report={executedAt:new Date().toISOString(),url,browser:'Microsoft Edge / Playwright; fresh browser per case; default GPU backend',limitations:['Not human onboarding or second-device performance evidence.'],cases:[]};
const entryHtml=await fetch(url).then(r=>r.text()),entryPath=entryHtml.match(/<script[^>]+src="([^"]+)"/)?.[1];
if(entryPath){const response=await fetch(new URL(entryPath,url));report.servedEntry={path:entryPath,sha256:createHash('sha256').update(new Uint8Array(await response.arrayBuffer())).digest('hex')};}
const buildInfo=await fetch(new URL('build-info.json',url)).then(response=>response.ok?response.json():undefined);
report.engineRevision=buildInfo?.engineRevision||null;
report.sourceEngineRevision=JSON.parse(readFileSync('src/content/engine-revision.json','utf8')).engineHash;
report.servedBuild=buildInfo?{version:buildInfo.version,entryMatchesManifest:buildInfo.files[entryPath?.replace(/^\.?\//,'')]===report.servedEntry?.sha256}:undefined;

async function open(page){
 await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
 await page.getByRole('button',{name:'Watch a battle',exact:false}).waitFor();
}
async function pausedBattle(page){
 await open(page);
 await page.getByRole('button',{name:'Watch a battle',exact:false}).click();
 await page.getByRole('button',{name:'Battle underway',exact:false}).waitFor();
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 await page.getByText('Space to resume',{exact:false}).waitFor();
}
async function preparedLeague(page,seed){
 await open(page);
 await page.getByRole('button',{name:'Enter the League',exact:false}).click();
 if(seed){
  await page.getByText('Other rulesets & match seed',{exact:true}).click();
  await page.getByLabel('Match seed').fill(seed);
 }
 await page.getByRole('dialog',{name:'Enter the League',exact:true}).getByRole('button',{name:'Start a new League',exact:false}).click();
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 await page.locator('.shop-card:not(:disabled)').first().click();
 await page.getByRole('button',{name:'Auto deploy',exact:true}).click();
}
import {experienceCases} from './browser.experience.mjs';
const cases=[...experienceCases(open,output),
 ['paused-formation-visual',async page=>{
  await preparedLeague(page,'fossil-expedition');
  await page.locator('.unit-label:not(.enemy):not(.pending):not(.failed)').first().waitFor();
  const label=page.locator('.unit-label:not(.enemy)').first();
  // Placement animates on the 3D clock even while preparation is paused.
  // Wait for the actor to settle before picking a pixel to drag.
  const settled=async()=>{
   await label.waitFor({state:'visible'});
   await label.evaluate(async node=>{
    let last=node.getBoundingClientRect(),stable=0;
    for(let i=0;i<120;i++){
     await new Promise(resolve=>requestAnimationFrame(resolve));
     const rect=node.getBoundingClientRect();
     stable=Math.hypot(rect.x-last.x,rect.y-last.y)<0.2?stable+1:0;
     if(stable>=4)return;
     last=rect;
    }
    throw Error('Formation label did not settle.');
   });
   const box=await label.boundingBox();assert.ok(box);return box;
  };
  const before=await settled();
  await page.getByRole('button',{name:'Open formation controls',exact:true}).click();
  const formation=page.getByRole('dialog',{name:'Position your team',exact:true});
  await formation.getByRole('button',{name:'Place selected Pokémon on A8',exact:true}).click();
  await formation.getByRole('button',{name:'Close dialog'}).click();
  const after=await settled();
  assert.ok(Math.hypot(after.x-before.x,after.y-before.y)>30,'Pausing preparation must still visibly place the Pokémon.');
  // A native HTML drag needs a dragover on the destination before dropping.
  // Exercise the same intermediate pointer moves as the 3D model drag below.
  const slot=page.locator('.bench-slot').nth(5),target=await slot.boundingBox();assert.ok(target);
  const x=target.x+target.width/2,y=target.y+target.height/2;
  await slot.evaluate(el=>el.addEventListener('dragover',event=>{
   if(event.dataTransfer.types.includes('application/x-leaguebound-unit'))el.dataset.dragSeen='true';
  }));
  await page.mouse.move(after.x+after.width/2,after.y+after.height/2);
  await page.mouse.down();await page.mouse.move(x-2,y,{steps:14});await page.mouse.move(x,y);
  await page.waitForFunction(()=>document.querySelector('[data-reserve-slot="5"]')?.dataset.dragSeen==='true',{},{timeout:10000});
  await page.mouse.up();
  await slot.locator('img').waitFor({state:'visible',timeout:10000});
  assert.equal(await slot.locator('img').count(),1,'A board Pokémon can be dragged straight to its reserve slot.');
  await page.getByRole('button',{name:'Open formation controls',exact:true}).click();
  await page.getByRole('button',{name:'Place selected Pokémon on D5',exact:true}).click();
  await page.getByRole('button',{name:'Close dialog'}).click();
  const modelLabel=await settled(),reserve=await page.locator('.bench-slot').nth(7).boundingBox();assert.ok(modelLabel&&reserve);
  await page.mouse.move(modelLabel.x+modelLabel.width/2,modelLabel.y+modelLabel.height/2+42);await page.mouse.down();
  await page.mouse.move(reserve.x+reserve.width/2,reserve.y+reserve.height/2,{steps:15});await page.mouse.up();
  assert.equal(await page.locator('.bench-slot').nth(7).locator('img').count(),1,'Dragging the actual 3D model to a reserve slot must also work.');
 }],
 ['automatic-overtime',async page=>{
  await open(page);await page.getByRole('button',{name:'Try Mega Evolution',exact:true}).click();
  await page.getByRole('button',{name:'Edit training teams',exact:true}).click();
  await page.getByRole('button',{name:'Replace Charizard',exact:true}).click();
  await page.getByRole('textbox',{name:'Find training Pokémon'}).fill('snorlax');
  await page.getByRole('button',{name:'Replace with Snorlax',exact:true}).click();
  await page.locator('[data-training-side="enemy"]').getByRole('button',{name:'Replace Snorlax',exact:true}).click();
  await page.getByRole('textbox',{name:'Find training Pokémon'}).fill('magnemite');
  await page.getByRole('button',{name:'Replace with Magnemite',exact:true}).click();
  await page.getByRole('button',{name:'Return to arena',exact:false}).click();
  await page.getByRole('button',{name:'Start training battle',exact:false}).click();
  await page.locator('.overtime-banner').waitFor({timeout:45000});
  assert.equal(await page.locator('button[title="Playback speed"]').innerText(),'4×');
  await page.screenshot({path:`${output}/automatic-overtime.png`});
  await page.locator('.modal .result-summary').waitFor({timeout:15000});
 }],
 ['league-ui-review',async page=>{
  for(const viewport of [{width:1280,height:720},{width:1440,height:900},{width:390,height:844}]){
   await page.setViewportSize(viewport);await open(page);await page.locator('.loading-chip').waitFor({state:'hidden'});
   await page.screenshot({path:`${output}/home-${viewport.width}.png`});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.getByRole('button',{name:'Enter the League',exact:false}).click();
   const setup=page.getByRole('dialog',{name:'Enter the League',exact:true});
   assert.equal(await setup.getByRole('heading',{name:'Standard League',exact:true}).count(),1);
   const start=setup.getByRole('button',{name:'Start a new League',exact:false}),bounds=await start.boundingBox();
   assert.ok(bounds&&bounds.y+bounds.height<=viewport.height,'The primary action is visible without scrolling.');
   assert.equal(await setup.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
   await page.screenshot({path:`${output}/setup-${viewport.width}.png`});
   await setup.getByRole('button',{name:'Close dialog'}).click();
  }
  await page.setViewportSize({width:1280,height:720});await preparedLeague(page);
  await page.screenshot({path:`${output}/league-1280.png`});
  await page.getByRole('button',{name:'Pool and shop odds',exact:true}).click();
  const pool=page.getByRole('dialog',{name:'Shared pool & shop odds',exact:true});
  await pool.getByRole('textbox',{name:'Search shared pool'}).fill('squirtle');
  assert.equal(await pool.locator('tbody tr').count(),1);
  await page.screenshot({path:`${output}/shared-pool.png`});
  await pool.getByRole('button',{name:'Close dialog'}).click();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Playable League must fit a narrow browser window.');
  assert.ok((await page.locator('.standings').boundingBox()).height<70,'The narrow standings must be a compact scrollable row.');
  await page.screenshot({path:`${output}/league-390.png`,fullPage:true});
 }],
 ['smooth-movement',async page=>{
  await page.goto(new URL('qa.html',url).href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Verify smooth movement',exact:true}).click();
  await page.getByText('Smooth movement passed.',{exact:true}).waitFor({timeout:10000});
 }],
 ['league-combat-planning',async page=>{
  await preparedLeague(page,'next-team-2');
  await page.getByRole('button',{name:'Ready to battle',exact:false}).click();
  await page.getByRole('button',{name:'Battle underway',exact:false}).waitFor();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  assert.ok(await page.locator('.shop-card:not(:disabled)').count(),'The shared shop must stay usable during a Standard battle.');
  await page.locator('.shop-card:not(:disabled)').first().click();
  const reserve=page.locator('.bench-slot').filter({has:page.locator('img')}).first();
  const name=await reserve.locator('img').getAttribute('alt');
  await reserve.dragTo(page.locator('.bench-slot').nth(6));
  assert.equal(await page.locator('.bench-slot').nth(6).locator('img').getAttribute('alt'),name);
  await page.getByRole('button',{name:'Next team',exact:true}).click();
  await page.getByText('Preparing next round',{exact:true}).waitFor();
  await page.locator('.kit-options summary').click();
  assert.equal(await page.getByRole('combobox',{name:'Active ability',exact:true}).isEnabled(),true,'Next-round kit choices must be editable while the current power stays committed.');
  const ability=page.getByRole('combobox',{name:'Active ability',exact:true}),choice=await ability.locator('option:not(:disabled)').last().getAttribute('value');
  assert.equal(choice,'hyper-cutter','The reserve must offer a current-form ability unavailable on Flygon.');
  await ability.selectOption(choice);
  assert.equal(await ability.inputValue(),choice);
  const edited=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state.match);
  assert.ok(edited.seats[0].units.some(u=>u.ability===choice),'The next-round ability must be persisted through the normal command path.');
  await page.locator('.bench-slot').nth(6).dragTo(page.getByRole('button',{name:'Place selected Pokémon on A5',exact:true}));
  await page.getByRole('button',{name:'Watch fight',exact:true}).click();
  await page.screenshot({path:`${output}/combat-shopping.png`});
  await page.reload();
  await page.getByRole('button',{name:/Resume round/}).click();
  await page.getByRole('button',{name:'Battle underway',exact:false}).waitFor();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await page.getByRole('button',{name:'Next team',exact:true}).click();
  assert.ok(await page.getByRole('button',{name:'Place selected Pokémon on A5',exact:true}).locator('img').count(),'Reload preserves next-round formation and resumes the original fight.');
 }],
 ['constrained-loading',async page=>{
  const client=await page.context().newCDPSession(page);await client.send('Network.enable');await client.send('Network.setCacheDisabled',{cacheDisabled:true});
  await client.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:1250000,uploadThroughput:625000,connectionType:'cellular4g'});
  await client.send('Emulation.setCPUThrottlingRate',{rate:4});const started=Date.now();await open(page);const controlsReadyMs=Date.now()-started;
  await page.waitForFunction(()=>document.querySelectorAll('.unit-label').length>=3&&!document.querySelector('.loading-chip'),{},{timeout:120000});const initialModelsReadyMs=Date.now()-started;
  await page.getByRole('button',{name:'Open Pokédex',exact:true}).click();await page.getByRole('textbox',{name:'Search National Pokédex'}).waitFor();
  const resources=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>({name:new URL(r.name).pathname,encodedBodySize:r.encodedBodySize,decodedBodySize:r.decodedBodySize,duration:r.duration})));
  const js=resources.filter(r=>r.name.endsWith('.js'));
  writeFileSync(`${output}/constrained-loading.json`,JSON.stringify({engineRevision:report.engineRevision,controlsReadyMs,initialModelsReadyMs,conditions:{cpuSlowdown:4,latencyMs:80,downloadBitsPerSecond:10000000,coldCache:true},javaScriptEncodedBytes:js.reduce((n,r)=>n+r.encodedBodySize,0),javaScriptDecodedBytes:js.reduce((n,r)=>n+r.decodedBodySize,0),resources,limitations:['CDP emulation on the same physical computer, not a real second lower-end device.','Opening the Dex includes its deferred module; this reports actual transfers, not a claim that splitting removes all parsing work.']},null,2)+'\n');
  await client.send('Emulation.setCPUThrottlingRate',{rate:1});
 }],
 ['server-transfer',async page=>{
  const html=await fetch(url).then(r=>r.text()),entry=html.match(/<script[^>]+src="([^"]+)"/)?.[1];assert.ok(entry);
  const response=await fetch(new URL(entry,url),{headers:{'Accept-Encoding':'br'}}),decoded=await response.text();
  assert.equal(response.headers.get('content-encoding'),'br','The local server must transfer precompressed JavaScript when supported.');
  assert.ok(Number(response.headers.get('content-length'))<Buffer.byteLength(decoded));assert.match(response.headers.get('vary')||'',/Accept-Encoding/i);
  assert.match(response.headers.get('cache-control')||'',/immutable/);const etag=response.headers.get('etag');assert.ok(etag);
  const cached=await fetch(new URL(entry,url),{headers:{'Accept-Encoding':'br','If-None-Match':etag}});assert.equal(cached.status,304);assert.equal((await cached.text()).length,0);
  const identity=await fetch(new URL(entry,url),{headers:{'Accept-Encoding':'br;q=0, identity'}});assert.equal(identity.headers.get('content-encoding'),null);assert.equal(await identity.text(),decoded);
  await open(page);writeFileSync(`${output}/server-transfer.json`,JSON.stringify({encodedBytes:Number(response.headers.get('content-length')),decodedBytes:Buffer.byteLength(decoded),etag,conditionalStatus:cached.status,identityFallback:true},null,2)+'\n');
 }],
 ['candidate-model-review',async page=>{
  for(const species of ['charcadet','armarouge','rabsca','greavard']){
   await page.goto(new URL(`qa.html?candidate=${species}`,url).href,{waitUntil:'domcontentloaded'});
   await page.getByText(`Source candidate: ${species}. Visual review only; this does not enable content.`,{exact:true}).waitFor();
   await page.waitForTimeout(1500);await page.screenshot({path:`${output}/candidate-${species}.png`});
  }
 }],
 ['optional-panel-loading',async page=>{
  const requests=[];page.on('request',request=>requests.push(new URL(request.url()).pathname));
  await open(page);
  assert.equal(requests.some(path=>/\/NationalDex-.*\.js$/.test(path)),false,'The National browser should load when opened.');
  await page.getByRole('button',{name:'Open Pokédex',exact:true}).click();
  await page.getByRole('textbox',{name:'Search National Pokédex'}).waitFor();
  assert.equal(requests.some(path=>/\/NationalDex-.*\.js$/.test(path)),true,'Opening the Dex must fetch its deferred panel module.');
  await page.getByRole('button',{name:'Close dialog'}).click();
  await page.getByRole('button',{name:'Modes & powers explained',exact:true}).click();
  await page.getByRole('button',{name:'Practice team, items & powers',exact:true}).waitFor();
  assert.equal(requests.some(path=>/\/PlayGuide-.*\.js$/.test(path)),true);
 }],
 ['worker-recovery-reuse',async page=>{
  let created=0;page.on('worker',worker=>{if(worker.url().includes('simulation.worker'))created++;});
  await page.addInitScript(()=>{const Native=window.Worker;let inject=true;window.Worker=class extends Native{postMessage(message,...rest){if(inject){inject=false;return super.postMessage(null,...rest);}return super.postMessage(message,...rest);}};});
  await page.goto(new URL('qa.html',url).href,{waitUntil:'domcontentloaded'});
  const run=page.getByRole('button',{name:'Verify worker agreement',exact:true});await run.click();
  // The gallery also writes loading progress to #status. The structured
  // measurement survives a model finishing immediately after the worker fault.
  await page.waitForFunction(()=>JSON.parse(document.querySelector('#report').textContent).measurements
   .some(row=>row.check==='worker-error'&&/Error:/.test(row.error)));
  assert.equal(created,1,'The injected fault must reach the original Worker before retry.');
  await run.click();await page.getByText('Worker agreement passed for Mega, Tera and Z.',{exact:true}).waitFor({timeout:120000});
  assert.equal(created,2,'A real Worker fault must discard it; retry must use one fresh Worker for all subsequent jobs.');
 }],
 ['worker-reuse',async page=>{
  let created=0;page.on('worker',worker=>{if(worker.url().includes('simulation.worker'))created++;});
  await page.goto(new URL('qa.html',url).href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Verify worker agreement',exact:true}).click();
  await page.getByText('Worker agreement passed for Mega, Tera and Z.',{exact:true}).waitFor({timeout:120000});
  assert.equal(created,1,'Sequential simulation jobs must reuse one Worker while preserving all three power replays.');
 }],
 ['interactive-preparation-lesson',async page=>{
  await open(page);await page.getByRole('button',{name:'Modes & powers explained',exact:true}).click();
  const guide=page.getByRole('dialog',{name:'Find your way to play',exact:true});
  await guide.getByRole('button',{name:'Practice team, items & powers',exact:true}).waitFor();
  assert.equal(await guide.getByRole('button',{name:'Practice team, items & powers',exact:true}).count(),1,'Onboarding must exercise the complete preparation loop.');
  await guide.getByRole('button',{name:'Practice team, items & powers',exact:true}).click();
  await page.getByRole('button',{name:'Open formation controls',exact:true}).click();
  const formation=page.getByRole('dialog',{name:'Position your team',exact:true});
  await formation.press('ArrowRight');await formation.press('Enter');
  await formation.getByRole('button',{name:'Close dialog'}).click();
  await page.getByRole('button',{name:/No held item/}).click();
  const bag=page.getByRole('dialog',{name:'Your held items',exact:true});
  await bag.getByRole('button',{name:'Equip Charcoal',exact:true}).click();await bag.getByRole('button',{name:'Close dialog'}).click();
  await page.getByRole('button',{name:'Mega',exact:true}).click();
  assert.equal(await page.locator('[data-lesson-complete="true"]').count(),3);
  await page.getByRole('button',{name:'Start training battle',exact:false}).click();
  await page.locator('button[title="Playback speed"]').click();await page.locator('button[title="Playback speed"]').click();
  const report=page.getByRole('dialog',{name:/Victory|Defeat|draw/});await report.waitFor({timeout:120000});
  await report.getByRole('region',{name:'Battle insights',exact:true}).waitFor();
  await report.getByRole('button',{name:'Back to training',exact:false}).click();
  await page.getByRole('button',{name:'Finish lesson',exact:true}).click();
  assert.equal(await page.getByRole('region',{name:'Active lesson',exact:true}).count(),0);
  assert.equal((await page.locator('.inspector h1').innerText()).toLowerCase(),'charizard','Returning to preparation must show the reverted ordinary partner, not a stale Mega frame.');
 }],
 ['menu-render-suspension',async page=>{
  await page.addInitScript(()=>{window.__arenaDraws=0;const prototype=WebGL2RenderingContext.prototype;const draw=prototype.drawElements;prototype.drawElements=function(...args){window.__arenaDraws++;return draw.apply(this,args);};});
  await open(page);await page.locator('.loading-chip').waitFor({state:'hidden'});await page.waitForTimeout(300);
  await page.getByRole('button',{name:'Open settings',exact:true}).click();
  const start=await page.evaluate(()=>window.__arenaDraws);await page.waitForTimeout(700);const end=await page.evaluate(()=>window.__arenaDraws);
  assert.equal(end,start,'An opaque menu must suspend the covered 3D render loop.');
  await page.getByRole('button',{name:'Close dialog'}).click();await page.waitForTimeout(300);
  assert.ok(await page.evaluate(()=>window.__arenaDraws)>end,'Closing the menu must resume actual WebGL rendering.');
 }],
 ['training-builder-presets',async page=>{
  await open(page);await page.getByRole('button',{name:'Try Mega Evolution',exact:true}).click();
  await page.getByRole('button',{name:'Edit training teams',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'Training teams',exact:true});
  await editor.getByRole('textbox',{name:'Find training Pokémon',exact:true}).waitFor();
  assert.equal(await editor.getByRole('textbox',{name:'Find training Pokémon',exact:true}).count(),1,'Training needs one searchable exact-species builder.');
  await editor.getByRole('textbox',{name:'Find training Pokémon',exact:true}).fill('garchomp');
  await editor.getByRole('button',{name:'Add Garchomp to your team',exact:true}).click();
  assert.equal(await editor.locator('[data-training-side="own"]').count(),2,'Adding a species must retain the current partner.');
  await editor.getByRole('textbox',{name:'Saved team name',exact:true}).fill('Dragon practice');
  await editor.getByRole('button',{name:'Save teams',exact:true}).click();
  await editor.getByRole('button',{name:'Remove Garchomp from your team',exact:true}).click();
  assert.equal(await editor.locator('[data-training-side="own"]').count(),1);
  await editor.getByRole('button',{name:'Load Dragon practice',exact:true}).click();
  assert.equal(await editor.locator('[data-training-side="own"]').count(),2);
  await editor.getByRole('button',{name:'Return to arena',exact:false}).click();
  await page.locator('.bench-slot').first().click();
  await page.getByRole('button',{name:/No held item/}).click();
  const bag=page.getByRole('dialog',{name:'Your held items',exact:true});
  await bag.getByRole('button',{name:'Equip Charcoal',exact:true}).click();
  await bag.getByRole('button',{name:'Close dialog'}).click();
  assert.equal(await page.getByRole('button',{name:/HELD ITEM.*Charcoal/i}).count(),1);
  await page.getByRole('button',{name:'Start training battle',exact:false}).click();
  await page.locator('.game-shell.is-fighting').waitFor();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  assert.equal(await page.locator('.power-panel button').filter({hasText:'Mega'}).isEnabled(),false);
  await page.reload();await page.getByRole('button',{name:'Watch a battle',exact:false}).waitFor();
  await page.locator('.camp-nav').getByRole('button',{name:/^Training grounds/}).click();
  await page.getByRole('button',{name:'Edit training teams',exact:true}).click();
  await editor.getByRole('button',{name:'Load Dragon practice',exact:true}).click();
  assert.equal(await editor.locator('[data-training-side="own"]').count(),2,'Saved teams must survive reload.');
 }],
 ['journey-preparation-items',async page=>{
  await open(page);await page.locator('.camp-nav').getByRole('button',{name:/^Journey/}).click();
  const journey=page.getByRole('dialog',{name:'Indigo Journey',exact:true});
  await journey.getByRole('button',{name:'Prepare Bulbasaur',exact:true}).waitFor();
  assert.equal(await journey.getByRole('button',{name:'Prepare Bulbasaur',exact:true}).count(),1,'Journey partners must be immediately accessible.');
  await journey.getByRole('button',{name:'Prepare Bulbasaur',exact:true}).click();
  await page.getByRole('button',{name:/No held item/}).click();
  const bag=page.getByRole('dialog',{name:'Your held items',exact:true});
  assert.match(await bag.innerText(),/Journey bag/i,'Equipment must use the active mode inventory.');
  await bag.getByRole('button',{name:'Close dialog'}).click();
  await page.getByRole('button',{name:'Journey map & Center',exact:true}).click();
  await journey.getByRole('tab',{name:'Activities',exact:true}).click();
  await journey.getByRole('button',{name:'Garden · Sitrus Berry',exact:true}).click();
  await journey.getByRole('tab',{name:'Team',exact:true}).click();
  await journey.getByRole('button',{name:'Prepare Bulbasaur',exact:true}).click();
  await page.getByRole('button',{name:/No held item/}).click();
  await bag.getByRole('button',{name:'Equip Sitrus Berry',exact:true}).click();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state.profile);
  assert.equal(saved.campaign.team[0].item,'sitrus-berry');
  assert.equal(saved.campaign.bag.includes('sitrus-berry'),false,'Equipping spends exactly one inventory item.');
 }],
 ['player-guide-layout',async page=>{
  for(const size of [{width:1440,height:900},{width:390,height:844}]){
   await page.setViewportSize(size);await open(page);await page.locator('.loading-chip').waitFor({state:'hidden'});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Home must fit the viewport.');
   await page.screenshot({path:`${output}/home-${size.width}.png`,fullPage:true});
   await page.getByRole('button',{name:'Open Pokédex',exact:true}).click();
   const dex=page.getByRole('dialog',{name:'National Pokédex',exact:true});
   await dex.getByText('Which generations are available?',{exact:true}).click();
   assert.equal(await dex.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,'Roster guide must not overflow its dialog.');
   await page.screenshot({path:`${output}/generations-${size.width}.png`});
   await dex.getByRole('button',{name:'Close dialog'}).click();
  }
  await page.setViewportSize({width:1280,height:720});
  await page.getByRole('button',{name:'Modes & powers explained',exact:true}).click();
  await page.getByRole('dialog',{name:'Find your way to play'}).waitFor();
  await page.screenshot({path:`${output}/mode-guide.png`});
 }],
 ['mode-setup-custom',async page=>{
  await open(page);await page.getByRole('button',{name:'Enter the League',exact:false}).click();
  const setup=page.getByRole('dialog',{name:'Enter the League',exact:true});
  await setup.getByText('Other rulesets & match seed',{exact:true}).click();
  await setup.getByRole('combobox',{name:'Ruleset',exact:true}).selectOption('custom');
  await setup.getByRole('button',{name:'Start a new League',exact:false}).click();
  assert.equal(await page.locator('.game-shell.mode-league').count(),1,'Custom practice must start with only the offered demo families.');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
  assert.equal(saved.match.config.families.length,12);stockInvariant(saved.match);
 }],
 ['training-demo-return',async page=>{
  await open(page);await page.getByRole('button',{name:'Try Mega Evolution',exact:true}).click();
  await page.getByRole('button',{name:'Mega',exact:true}).click();
  await page.getByRole('button',{name:'Return to camp',exact:true}).click();
  await page.getByRole('button',{name:'Watch a battle',exact:false}).click();
  await page.locator('.game-shell.is-fighting').waitFor({timeout:15000});
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  assert.equal(await page.locator('.inspector h1').innerText(),'WARTORTLE','Watching the demo must use the demo roster and its own power settings.');
 }],
 ['playable-roster-guide',async page=>{
  await open(page);
  await page.getByRole('button',{name:'Open Pokédex',exact:true}).click();
  const dex=page.getByRole('dialog',{name:'National Pokédex',exact:true});
  assert.equal(await dex.getByRole('checkbox',{name:'Ready to battle only'}).isChecked(),true,'Open on playable Pokémon instead of unfinished catalogue entries.');
  await dex.getByRole('combobox',{name:'Generation',exact:true}).selectOption('9');
  await dex.getByRole('textbox',{name:'Search National Pokédex'}).fill('meowscarada');
  assert.equal(await dex.locator('.national-grid button').count(),1);
  await dex.getByRole('combobox',{name:'Available in',exact:true}).selectOption('standard');
  assert.equal(await dex.locator('.national-grid button').count(),0,'National Training availability must not imply Standard shop availability.');
  await dex.getByRole('combobox',{name:'Generation',exact:true}).selectOption('all');
  await dex.getByRole('textbox',{name:'Search National Pokédex'}).fill('mewtwo');
  assert.equal(await dex.locator('.national-grid button').count(),0,'Restricted rewards are not ordinary shop recruits.');
  await dex.getByRole('combobox',{name:'Available in',exact:true}).selectOption('restricted');
  assert.equal(await dex.locator('.national-grid button').count(),1);
  await dex.getByRole('combobox',{name:'Available in',exact:true}).selectOption('national');
  await dex.getByRole('textbox',{name:'Search National Pokédex'}).fill('ditto');
  assert.equal(await dex.locator('.national-grid button').count(),0);
  await dex.getByRole('checkbox',{name:'Ready to battle only'}).uncheck();
  assert.equal(await dex.locator('.national-grid button').count(),1);
  assert.equal(await dex.getByRole('button',{name:'Train with this Pokémon',exact:true}).isEnabled(),false);
 }],
 ['guided-mega-practice',async page=>{
  await open(page);
  await page.getByRole('button',{name:'Try Mega Evolution',exact:true}).click();
  assert.equal(await page.locator('.power-panel').count(),1,'Mega practice must teach the current shared power controls.');
  await page.getByRole('button',{name:'Tera',exact:true}).click();
  await page.getByRole('button',{name:'Z-Move',exact:true}).click();
  assert.equal(await page.locator('.power-choices button[aria-pressed=true]').count(),1,'Switching powers replaces the previous team choice.');
  await page.getByRole('button',{name:'Mega',exact:true}).click();
  await page.screenshot({path:`${output}/mega-ready.png`});
  await page.getByRole('button',{name:'Start training battle',exact:false}).click();
  await page.getByRole('button',{name:'Battle underway',exact:false}).waitFor();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  assert.equal(await page.locator('.inspector h1').innerText(),'MEGA CHARIZARD X');
  assert.equal(await page.getByRole('button',{name:'Tera',exact:true}).isEnabled(),false,'Powers stay locked during combat.');
 }],
 ['display-options',async page=>{
  await page.goto(new URL('qa.html',url).href,{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('button',{name:'Verify display options',exact:true}).click();
  await page.waitForFunction(()=>{try{return JSON.parse(document.querySelector('#report').textContent).measurements.some(m=>m.check==='display-options');}catch{return false;}});
  const qa=JSON.parse(await page.locator('#report').innerText()),result=qa.measurements.find(m=>m.check==='display-options');
  writeFileSync(`${output}/display-options.json`,JSON.stringify(result,null,2)+'\n');
  assert.equal(result?.passed,true,JSON.stringify(result));
 }],
 ['league-complete',page=>completeLeague(page,{open,output})],
 ['journey-complete',page=>freshJourney(page,{open,output})],
 ['interactive-journey-lesson',async page=>{
  await open(page);await page.getByRole('button',{name:'Modes & powers explained',exact:true}).click();
  await page.getByRole('button',{name:'Practice capture & evolution',exact:true}).click();
  const panel=page.getByRole('dialog',{name:'Indigo Journey',exact:true}),guide=panel.getByRole('region',{name:'Active lesson',exact:true});await guide.waitFor();
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state.profile);
  await panel.getByRole('button',{name:'Close dialog'}).click();
  await page.locator('button[title="Playback speed"]').click();await page.locator('button[title="Playback speed"]').click();
  await page.getByRole('button',{name:'Journey map & Center',exact:true}).click();
  for(let i=0;i<10;i++){
   const current=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state.profile);
   if(Object.values(current.dex).reduce((n,d)=>n+d.caught,0)>Object.values(before.dex).reduce((n,d)=>n+d.caught,0))break;
   if(current.campaign.capture){await guide.getByRole('button',{name:'Throw Poké Ball',exact:true}).click();}
   else {await guide.getByRole('button',{name:'Start encounter',exact:true}).click();await panel.waitFor({state:'hidden'});await panel.waitFor({timeout:120000});}
  }
  assert.equal(await guide.locator('[data-lesson-complete="true"]').count(),1,'A real capture must complete the first lesson step.');
  await guide.getByRole('button',{name:/^Evolve /}).click();
  assert.equal(await guide.locator('[data-lesson-complete="true"]').count(),2);
  await guide.getByRole('button',{name:'Finish lesson',exact:true}).click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('leaguebound.lesson.journey')),'complete');
  await page.reload();await page.getByRole('button',{name:'Watch a battle',exact:false}).waitFor();
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state.profile);
  assert.ok(Object.values(after.dex).reduce((n,d)=>n+d.evolved,0)>Object.values(before.dex).reduce((n,d)=>n+d.evolved,0));
 }],
 ['long-session',async page=>{
  const started=Date.now(),samples=[],durationMs=30*60*1000;
  await page.goto(new URL('qa.html',url).href,{waitUntil:'domcontentloaded',timeout:60000});
  const client=await page.context().newCDPSession(page);await client.send('Performance.enable');
  const navigation=await page.evaluate(()=>performance.getEntriesByType('navigation')[0]?.toJSON());
  let baseline;
  for(let sample=0;Date.now()-started<durationMs;sample++){
   await page.getByRole('button',{name:'18 active + 8 bench',exact:true}).click();
   await page.getByRole('button',{name:'Overlapping attacks',exact:true}).click();
   await page.waitForTimeout(30000);
   await page.getByRole('button',{name:'Stop overlapping attacks',exact:true}).click();
   await page.setViewportSize(sample%2?{width:1280,height:720}:{width:1440,height:900});
   if(sample%4===0){
    await page.getByRole('button',{name:'Verify worker agreement',exact:true}).click();
    await page.getByText('Worker agreement passed for Mega, Tera and Z.',{exact:true}).waitFor({timeout:120000});
   }
   await page.getByRole('button',{name:'Five load/dispose cycles',exact:true}).click();
   await page.waitForFunction(()=>!document.querySelector('#cycles').disabled,{},{timeout:120000});
   await client.send('HeapProfiler.collectGarbage');
   const heap=(await client.send('Performance.getMetrics')).metrics.find(m=>m.name==='JSHeapUsedSize')?.value;
   await page.getByRole('button',{name:'Measure',exact:true}).click();const qa=JSON.parse(await page.locator('#report').innerText());
   const row={sample,elapsedMs:Date.now()-started,heapBytes:heap,metrics:qa.metrics};samples.push(row);
   const cycles=qa.measurements.filter(m=>m.check==='five-dispose-cycles').at(-1)?.rendererCounts;
   assert.equal(cycles?.length,5);
   for(const cycle of cycles){
    assert.equal(cycle.loadedModels,3);
    assert.ok(cycle.renderedAfterAttachment>=3);
    assert.equal(cycle.textures,baseline?.metrics.textures??samples[0].metrics.textures);
    assert.equal(cycle.geometries,baseline?.metrics.geometries??samples[0].metrics.geometries);
   }
   assert.equal(row.metrics.activeModels,3);assert.ok(row.metrics.cachedModels<=3);assert.ok(row.metrics.cachedBufferMiB<=128);
   if(!baseline&&sample>=2)baseline=row;
   if(baseline){assert.equal(row.metrics.textures,baseline.metrics.textures);assert.equal(row.metrics.geometries,baseline.metrics.geometries);assert.ok(heap<baseline.heapBytes+32*1024*1024,'Post-GC heap must remain bounded through scene and Worker reuse.');}
   writeFileSync(`${output}/long-session.json`,JSON.stringify({status:Date.now()-started>=durationMs?'executed':'running',engineRevision:report.engineRevision,elapsedMs:Date.now()-started,durationMs,navigation,samples,limitations:['One local Edge process on one computer, with concurrent CPU simulation work. Frame timing is diagnostic.','Repeated crowded effects, renderer disposal/reload and real Worker/main-thread replay comparisons. Not a physically different lower-end device.']},null,2)+'\n');
   console.log(`Long session: ${Math.round((Date.now()-started)/60000)} minutes, ${samples.length*5} renderer cycles, heap ${(heap/1048576).toFixed(1)} MiB`);
  }
  assert.ok(Date.now()-started>=durationMs);assert.ok(samples.length>=20);
 }],
 ['runtime-stability',async page=>{
  await page.goto(new URL('qa.html',url).href,{waitUntil:'domcontentloaded',timeout:60000});
  const client=await page.context().newCDPSession(page);await client.send('Performance.enable');
  const samples=[],started=Date.now();
  const frames=()=>page.evaluate(()=>new Promise(resolve=>{let count=0;function next(){if(++count>=180)resolve();else requestAnimationFrame(next);}requestAnimationFrame(next);}));
  for(const size of [{width:1280,height:720},{width:1440,height:900}]){
   await page.setViewportSize(size);
   for(const [name,button] of [['normal','12 active'],['crowded','18 active + 8 bench']]){
    await page.getByRole('button',{name:button,exact:true}).click();
    if(name==='crowded')await page.getByRole('button',{name:'Overlapping attacks',exact:true}).click();
    await frames();await page.getByRole('button',{name:'Measure',exact:true}).click();
    const qa=JSON.parse(await page.locator('#report').innerText());
    assert.equal(qa.metrics.activeModels,name==='normal'?12:26);
    assert.ok(qa.metrics.cachedModels<=24&&qa.metrics.cachedBufferMiB<=128);
    await client.send('HeapProfiler.collectGarbage');
    const heap=(await client.send('Performance.getMetrics')).metrics.find(m=>m.name==='JSHeapUsedSize')?.value;
    samples.push({viewport:size,scene:name,heapBytes:heap,metrics:qa.metrics});
    if(name==='crowded')await page.getByRole('button',{name:'Stop overlapping attacks',exact:true}).click();
   }
  }
  await page.getByRole('button',{name:'Low effects',exact:true}).click();await frames();
  await page.getByRole('button',{name:'Measure',exact:true}).click();
  samples.push({scene:'crowded-low-effects',report:JSON.parse(await page.locator('#report').innerText())});
  await page.getByRole('button',{name:'Five load/dispose cycles',exact:true}).click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('#report').textContent).measurements.some(m=>m.check==='five-dispose-cycles'),{},{timeout:120000});
  const qa=JSON.parse(await page.locator('#report').innerText()),cycles=qa.measurements.find(m=>m.check==='five-dispose-cycles').rendererCounts;
  assert.equal(cycles.length,5);
  for(const row of cycles){assert.equal(row.activeModels,3);assert.ok(row.cachedModels<=3);assert.equal(row.textures,cycles[0].textures);assert.equal(row.geometries,cycles[0].geometries);}
  writeFileSync(`${output}/runtime-stability.json`,JSON.stringify({executedAt:new Date().toISOString(),elapsedMs:Date.now()-started,samples,disposeCycles:cycles,limitations:['One local browser/device. Headless frame timing is diagnostic; no general frame-rate claim.','Bounded samples and five disposal cycles, not a long-session or second-device certification.']},null,2)+'\n');
 }],
 ['league-preparation-controls',async page=>{
  // A deliberately persisted Classic fixture exercises storage. The separate practice-isolation
  // case verifies that launching the teaching copy never overwrites a player's save.
  await open(page);
  const fixture=newMatch(defaultConfig('squirtle-first-steps')),seat=fixture.seats[0];
  for(const family of seat.shop)if(family)fixture.pool[family]++;
  seat.shop=['squirtle','pikachu','bulbasaur','charmander','poliwag'];
  for(const family of seat.shop)fixture.pool[family]--;
  seat.units=[{id:fixture.nextId++,family:'squirtle',rank:1,pos:35},{id:fixture.nextId++,family:'squirtle',rank:1,pos:null}];
  fixture.pool.squirtle-=2;seat.bag=['mystic-water'];stockInvariant(fixture);
  await page.evaluate(raw=>localStorage.setItem('leaguebound.save',raw),saveEnvelope(newProfile(),fixture));
  await page.reload();await page.getByRole('button',{name:/Resume round 1/}).click();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
  await page.locator('.shop-card').first().press('Enter');
  let saved=await read(),s=saved.match.seats[0];
  assert.equal(s.units.length,1);assert.equal(s.units[0].rank,2);stockInvariant(saved.match);
  await page.getByRole('button',{name:/^Bag ·/}).click();
  const bag=page.getByRole('dialog',{name:'Your held items',exact:true});
  await bag.locator('.item-list button').filter({hasText:'Mystic Water'}).click();
  await bag.getByRole('button',{name:'Close dialog'}).click();
  assert.equal((await read()).match.seats[0].units[0].item,'mystic-water');
  await page.locator('.shop-card').nth(1).click();await page.getByRole('button',{name:'Auto deploy',exact:true}).click();
  s=(await read()).match.seats[0];const positions=s.units.map(u=>u.pos);
  await page.getByRole('button',{name:'Open formation controls',exact:true}).click();
  const formation=page.getByRole('dialog',{name:'Position your team',exact:true});
  await formation.locator('.formation-units button').first().click();
  const tile=pos=>`Place selected Pokémon on ${'ABCDEFGH'[pos%8]}${Math.floor(pos/8)+1}`;
  await formation.getByRole('button',{name:tile(positions[1]),exact:true}).click();
  assert.deepEqual((await read()).match.seats[0].units.map(u=>u.pos),[positions[1],positions[0]],'Occupied placement swaps both partners.');
  await formation.getByRole('button',{name:'Move selected Pokémon to reserve',exact:true}).click();
  assert.equal((await read()).match.seats[0].units[0].pos,null);
  await formation.press('ArrowRight');await formation.press('Enter');
  assert.equal((await read()).match.seats[0].units[0].pos,36,'Keyboard placement executes the selected tile.');
  await formation.getByRole('button',{name:'Close dialog'}).click();
  saved=await read();const gold=saved.match.seats[0].gold;
  await page.getByRole('button',{name:/^◇ Train/}).click();
  assert.equal((await read()).match.seats[0].gold,gold-4);
  await page.locator('.lock-button').click();assert.equal((await read()).match.seats[0].locked,true);
  await page.locator('.lock-button').click();assert.equal((await read()).match.seats[0].locked,false);
  await page.getByRole('button',{name:/^Sell ·/}).click();saved=await read();stockInvariant(saved.match);
  assert.equal(saved.match.seats[0].bag.includes('mystic-water'),true,'Sale returns the held item.');
  const beforeRoll=saved.match.seats[0].gold;await page.getByRole('button',{name:/Reroll/}).click();
  saved=await read();assert.equal(saved.match.seats[0].gold,beforeRoll-2);stockInvariant(saved.match);
 }],
 ['campaign-interruption',async page=>{
  await open(page);await page.locator('.camp-nav').getByRole('button',{name:/^Journey/}).click();
  const panel=page.getByRole('dialog',{name:'Indigo Journey',exact:true});
  await panel.getByRole('button',{name:'Start encounter',exact:false}).click();
  await page.locator('.game-shell.is-fighting').waitFor();await page.getByRole('button',{name:'Pause',exact:true}).click();
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state.profile),attempt=before.campaign.pending.id;
  await page.reload();await page.getByRole('button',{name:'Watch a battle',exact:false}).waitFor();
  await page.locator('.camp-nav').getByRole('button',{name:/^Journey/}).click();
  await panel.getByText('An interrupted encounter is saved.',{exact:false}).waitFor();
  const restored=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state.profile);
  assert.deepEqual(restored,before);
  await panel.getByRole('button',{name:'Resume encounter',exact:false}).click();
  await page.locator('button[title="Playback speed"]').click();await page.locator('button[title="Playback speed"]').click();
  await panel.waitFor({timeout:120000});
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state.profile);
  assert.equal(after.campaign.pending,undefined);assert.equal(after.receipts.filter(id=>id===attempt).length,1);
  for(const unit of before.campaign.team)assert.equal(after.campaign.research[unit.species],1,'Resumed attempt contributes research once.');
 }],
 ['roster-render',async page=>{
  await page.goto(new URL('qa.html',url).href,{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('button',{name:'Verify enabled roster',exact:true}).click();
  await page.waitForFunction(()=>{try{return JSON.parse(document.querySelector('#report').textContent).measurements.some(m=>m.check==='enabled-roster-rendered'||m.check==='roster-error');}catch{return false;}},{},{timeout:900000});
  const qa=JSON.parse(await page.locator('#report').innerText()),result=qa.measurements.find(m=>m.check==='enabled-roster-rendered');
  assert.ok(result,'Full roster verification must finish.');assert.equal(result.forms,playableSpecies.size);assert.equal(result.rows.filter(r=>!r.rendered).length,0);assert.deepEqual(result.errors,[]);
  writeFileSync(`${output}/webgl-roster.json`,JSON.stringify(qa,null,2)+'\n');
 }],
 ['worker-agreement',async page=>{
  await page.goto(new URL('qa.html',url).href,{waitUntil:'domcontentloaded',timeout:60000});
  await page.getByRole('button',{name:'Verify worker agreement',exact:true}).click();
  await page.getByText('Worker agreement passed for Mega, Tera and Z.',{exact:true}).waitFor({timeout:120000});
  writeFileSync(`${output}/worker-agreement.json`,await page.locator('#report').innerText());
 }],
 ['desktop-layout',async page=>{
  for(const size of [{width:1280,height:720},{width:1440,height:900}]){
   await page.setViewportSize(size);await open(page);
   const layout=await page.locator('.game-shell').evaluate(element=>({width:element.clientWidth,scrollWidth:element.scrollWidth}));
   assert.equal(layout.scrollWidth<=layout.width,true,'Desktop layout must not require horizontal scrolling.');
   const primary=await page.getByRole('button',{name:'Enter the League',exact:false}).boundingBox();
   assert.ok(primary&&primary.x>=0&&primary.y>=0&&primary.x+primary.width<=size.width&&primary.y+primary.height<=size.height);
   await page.screenshot({path:`${output}/desktop-${size.width}.png`});
  }
 }],
 ['presentation-timing',async page=>{
  await page.goto(new URL('qa.html',url).href);
  await page.getByRole('button',{name:'Verify presentation timing',exact:true}).click();
  await page.getByText(/Presentation timing (passed|failed)\./,{exact:true}).waitFor();
  const qa=JSON.parse(await page.locator('#report').innerText()),result=qa.measurements.find(m=>m.check==='presentation-timing');
  assert.equal(result?.passed,true,JSON.stringify(result));
 }],
 ['league-round-and-reward',async page=>{
  await preparedLeague(page);
  await page.locator('button[title="Playback speed"]').click();await page.locator('button[title="Playback speed"]').click();
  await page.getByRole('button',{name:'Ready to battle',exact:false}).click();
  const result=page.getByRole('dialog').filter({hasText:'battle duration'});await result.waitFor({timeout:60000});
  assert.ok(await result.locator('.damage-table>div').count()>0,'The battle report includes the actual team.');
  await result.getByRole('button',{name:'Continue',exact:false}).click();
  const takeGold=page.getByRole('button',{name:/Take .* gold instead/});await takeGold.waitFor();await takeGold.click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state.match.round===2);
  const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
  stockInvariant(state.match);assert.equal(state.match.phase,'prepare');
  assert.equal(new Set(state.profile.receipts).size,state.profile.receipts.length);
  await page.reload();await page.getByRole('button',{name:'Resume round 2',exact:false}).click();
  await page.getByRole('button',{name:'Battle underway',exact:false}).waitFor();
  const restored=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
  stockInvariant(restored.match);assert.equal(restored.match.round,2);assert.equal(restored.match.seats[0].gold,state.match.seats[0].gold);
 }],
 ['worker-failure',async page=>{
  await preparedLeague(page);
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
  await page.route(/\/assets\/simulation\.worker-.*\.js$/,route=>route.abort());
  await page.getByRole('button',{name:'Ready to battle',exact:false}).click();
  await page.getByText(/battle worker could not start|reload your checkpoint/i).waitFor();
  assert.equal(await page.getByRole('button',{name:'Ready to battle',exact:false}).isEnabled(),true);
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
  assert.deepEqual(after.match.seats[0].units,before.match.seats[0].units);assert.equal(after.match.seats[0].gold,before.match.seats[0].gold);stockInvariant(after.match);
 }],
 ['dex-type-search',async page=>{
  await open(page);
  await page.getByRole('button',{name:'Open Pokédex',exact:true}).click();
  const dex=page.getByRole('dialog',{name:'National Pokédex',exact:true});
  await dex.getByRole('textbox',{name:'Search National Pokédex'}).fill('water');
  assert.equal(await dex.locator('.national-grid button').filter({hasText:'Squirtle'}).count(),1,'Type search must find matching species.');
 }],
 ['dex-selection',async page=>{
  await open(page);
  await page.getByRole('button',{name:'Open Pokédex',exact:true}).click();
  const dex=page.getByRole('dialog',{name:'National Pokédex',exact:true});
  await dex.getByRole('textbox',{name:'Search National Pokédex'}).fill('pikachu');
  assert.equal(await dex.locator('.national-detail h2').innerText(),'#25 Pikachu','Filtered results must not leave an unrelated Pokémon selected.');
 }],
 ['training-transition',async page=>{
  await pausedBattle(page);
  await page.getByRole('button',{name:'Open Pokédex',exact:true}).click();
  const dex=page.getByRole('dialog',{name:'National Pokédex',exact:true});
  await dex.getByRole('textbox',{name:'Search National Pokédex'}).fill('omanyte');
  const train=dex.getByRole('button',{name:'Train with this Pokémon',exact:true});
  if(await train.isEnabled()){
   await train.click();
   await page.getByRole('button',{name:'Resume',exact:true}).click();
   await page.getByRole('button',{name:/Wartortle, .* HP/}).waitFor();
   await page.screenshot({path:`${output}/training-transition-before.png`});
   assert.fail('National Training accepted a new roster while the previous battle was active.');
  }
  assert.match(await dex.innerText(),/finish.*battle|battle.*finish/i);
  await dex.getByRole('button',{name:'Close dialog'}).click();
  assert.equal(await page.locator('.inspector h1').innerText(),'WARTORTLE');
  await page.getByRole('button',{name:'Resume',exact:true}).click();
  await page.getByRole('button',{name:/Wartortle, .* HP/}).waitFor();
 }],
 ['training-editor',async page=>{
  await pausedBattle(page);
  assert.equal(await page.getByRole('button',{name:'Edit training teams',exact:true}).isEnabled(),false,'Active combat must lock editing the source team.');
 }],
 ['journey-transition',async page=>{
  await pausedBattle(page);
  await page.locator('.camp-nav').getByRole('button',{name:/^Journey/}).click();
  assert.equal(await page.getByRole('dialog',{name:'Indigo Journey',exact:true}).count(),0,'Journey must not start under another activity’s active battle.');
  assert.match(await page.locator('[role="status"]').innerText(),/finish.*battle|battle.*finish/i);
  const saved=await page.evaluate(()=>localStorage.getItem('leaguebound.save'));
  assert.equal(saved===null||!JSON.parse(saved).state.profile.campaign,true,'Blocked navigation must not start or mutate a campaign.');
 }],
 ['exact-training',async page=>{
  await open(page);
  await page.getByRole('button',{name:'Open Pokédex',exact:true}).click();
  const dex=page.getByRole('dialog',{name:'National Pokédex',exact:true});
  await dex.getByRole('textbox',{name:'Search National Pokédex'}).fill('omanyte');
  await dex.getByRole('button',{name:'Train with this Pokémon',exact:true}).click();
  assert.equal(await page.locator('.inspector h1').innerText(),'OMANYTE');
  await page.getByRole('button',{name:/Omanyte, 440 of 440 HP/}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Start training battle',exact:false}).isEnabled(),true);
 }],
 ['league-reload',async page=>{
  await open(page);
  await page.getByRole('button',{name:'Enter the League',exact:false}).click();
  await page.getByRole('dialog',{name:'Enter the League',exact:true}).getByRole('button',{name:'Start a new League',exact:false}).click();
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await page.locator('.shop-card:not(:disabled)').first().click();
  await page.getByRole('button',{name:'Auto deploy',exact:true}).click();
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
  assert.equal(before.match.seats[0].units.filter(u=>u.pos!==null).length,1);
  await page.getByRole('button',{name:'Ready to battle',exact:false}).click();
  await page.getByRole('button',{name:'Battle underway',exact:false}).waitFor();
  const combatBefore=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
  await page.reload();
  await page.getByRole('button',{name:'Resume round',exact:false}).click();
  await page.getByRole('button',{name:'Battle underway',exact:false}).waitFor();
  const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
  for(const [species,entry] of Object.entries(before.profile.dex))assert.deepEqual(after.profile.dex[species],entry);
  assert.equal(after.profile.dex.poliwag.seen,true,'Encountered wild Pokémon remain seen after interruption.');
  assert.deepEqual(after.match.seats[0].units,combatBefore.match.seats[0].units);
  assert.equal(after.match.seats[0].gold,before.match.seats[0].gold);
  assert.equal(after.match.phase,'combat');
 }],
];
try{
 for(const [name,run] of cases){
  if(selected!=='all'&&!selected.split(',').includes(name))continue;
  if(selected==='all'&&['constrained-loading','candidate-model-review','long-session','roster-render','worker-agreement','league-complete','journey-complete','runtime-stability'].includes(name))continue;
  browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:1280,height:720}});
  const page=await context.newPage();
  page.setDefaultTimeout(60000);
  const errors=[];page.on('pageerror',error=>errors.push(String(error)));
  const start=Date.now();
  try{
   await run(page);
   assert.deepEqual(errors,[],'Unexpected application errors.');
   await page.screenshot({path:`${output}/${name}-passed.png`});
   report.cases.push({name,passed:true,elapsedMs:Date.now()-start});
   console.log(`PASS ${name}`);
  }catch(error){
   await page.screenshot({path:`${output}/${name}-failed.png`}).catch(()=>{});
   report.cases.push({name,passed:false,elapsedMs:Date.now()-start,error:String(error),applicationErrors:errors});
   console.error(`FAIL ${name}: ${error}`);
  }finally{await context.close();await browser.close();browser=undefined;}
 }
}finally{
 await browser?.close();
 localServer?.kill();
 report.passed=report.cases.length>0&&report.cases.every(c=>c.passed);
 writeFileSync(`${output}/report.json`,JSON.stringify(report,null,2)+'\n');
}
if(!report.passed)process.exitCode=1;
