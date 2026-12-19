import assert from 'node:assert/strict';
import {stockInvariant} from '../src/match.ts';

const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('leaguebound.save')).state);
const button=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'});
const close=page=>button(page,'Close dialog').click();
const camp=page=>button(page,/LEAGUEBOUND/).click();
async function speed(page){
 const rate=page.locator('button[title="Playback speed"]');
 while(await rate.innerText()!=='4×')await rate.click();
}
async function league(page,seed){
 await button(page,/Enter the League/).click();
 if(seed){
  await page.getByText('Other rulesets & match seed',{exact:true}).click();
  await page.getByLabel('Match seed').fill(seed);
 }
 await button(page,/Start a new League/).click();
 await button(page,'Pause').click();
}
async function voltage(page,open,output,solution){
 await open(page);await button(page,'Explore Journey').click();await close(page);await speed(page);
 await button(page,'Journey map & Center').click();
 const map=page.getByRole('dialog',{name:'Indigo Journey',exact:true});
 for(let attempt=0;attempt<=9;attempt++){
  await button(map,'Pokémon Center · free recovery').click();
  for(let guard=0;guard<8;guard++){
   const choices=map.getByRole('button',{name:/^Evolve to/}).filter({visible:true});
   let changed=false;
   for(let i=0;i<await choices.count();i++)if(await choices.nth(i).isEnabled()){
    await choices.nth(i).click();changed=true;break;
   }
   if(!changed)break;
  }
  if(attempt===9){
   if(solution==='four'){
    await button(map,/^Toxel ＋/).click();
    await button(map,'Prepare Toxel').waitFor();
   }else{
    await button(map,'Prepare Blastoise').click();
    await page.getByText('Change Tera type',{exact:true}).click();
    await page.getByLabel('Tera type',{exact:true}).selectOption('ground');
    await button(page,'Tera').click();
    await button(page,'Journey map & Center').click();
   }
   const j=(await saved(page)).profile.campaign;
   assert.equal(j.team.length,solution==='four'?4:3);
   if(solution==='tera')assert.equal(j.power.typeId,'ground');
  }
  await button(map,/Start encounter/).click();
  await map.waitFor({state:'hidden'});await map.waitFor({timeout:150000});
  const profile=(await saved(page)).profile,r=profile.campaign.report;
  assert.equal(r.outcome,attempt===8?'Defeat':'Victory',r.opponent);
  assert.match(await map.innerText(),new RegExp(r.outcome+' · '+r.opponent));
  if(attempt===7){
   assert.equal(r.opponent,'Power station');assert.equal(r.capture,'toxel');
   assert.equal(await map.locator('.capture-choice .primary').count(),1);
  }
  if(attempt===8){
   assert.equal(r.opponent,'Voltage Gym');assert.equal(r.previousCapacity,4);
   assert.match(await map.innerText(),/1 open team slot/);
   assert.equal(await map.locator('.journey-outcome button.primary').innerText(),'Review team');
   assert.match(await map.innerText(),/Electric.*Blastoise.*×2/);
   await page.screenshot({path:output+'/voltage-loss-'+solution+'.png'});
   await page.reload();await button(page,'Explore Journey').click();
   await map.waitFor();assert.deepEqual((await saved(page)).profile,profile);
   await close(page);await speed(page);await button(page,'Journey map & Center').click();
  }
  if(attempt===9){
   assert.equal(r.badge,'voltage');assert.equal(r.slots,5);
   assert.equal(profile.campaign.badges.length,4);
   assert.match(await map.innerText(),/Jessie and James/);
   await page.screenshot({path:output+'/voltage-win-'+solution+'.png'});
  }
  for(let i=0;i<2&&await button(map,/^Poké Ball ·/).count();i++)await button(map,/^Poké Ball ·/).click();
 }
}
export function experienceCases(open,output){
 return [
 ['voltage-four',page=>voltage(page,open,output,'four')],
 ['voltage-tera',page=>voltage(page,open,output,'tera')],
 ['practice-isolation',async page=>{
  await open(page);await league(page,'practice-preservation');await speed(page);
  await page.locator('.shop-card:not(:disabled)').first().click();await button(page,'Auto deploy').click();
  await button(page,/Ready to battle/).click();await button(page,/Continue →/).click();
  await button(page,/Take .* gold instead/).click();
  await button(page,'Pause').click();await camp(page);
  const before=(await saved(page)).match;assert.equal(before.round,2);stockInvariant(before);
  await button(page,'Learn to play').click();await page.locator('.tutorial-card').waitFor();
  assert.equal((await saved(page)).match.id,before.id,'Practice replaced the active League');
  await page.locator('.shop-card').first().click();
  await button(page,'Got it').click();await camp(page);
  assert.deepEqual((await saved(page)).match,before);
  await page.reload();await button(page,/Resume round 2/).click();
  assert.deepEqual((await saved(page)).match,before);
 }],
 ['collection-identity',async page=>{
  await open(page);await button(page,'Explore Journey').click();await close(page);
  await button(page,/^Collection/).click();
  const search=page.getByLabel('Search Pokémon',{exact:true});
  await page.getByLabel('Pokédex filter').selectOption('all');await search.fill('greninja');
  assert.equal(await page.locator('.dex-detail h2').innerText(),'Greninja');
  await button(page,/Add to favorites/).click();
  await search.fill('nothinghere');assert.equal(await page.locator('.dex-detail button').count(),0);
  await search.fill('');await page.getByLabel('Pokédex filter').selectOption('favorite');
  assert.equal(await page.locator('.dex-detail h2').innerText(),'Greninja');
  await page.reload();await button(page,/Watch a battle/).waitFor();
  const {dex}=(await saved(page)).profile;
  assert.ok(dex.greninja.favorite);assert.ok(!dex.wartortle?.favorite);
 }],
 ['modal-focus',async page=>{
  await open(page);const settings=button(page,'Open settings');await settings.click();
  const dialog=page.getByRole('dialog');
  for(const direction of ['Tab','Shift+Tab']){
   if(direction==='Shift+Tab')await dialog.locator('summary').first().click();
   for(let i=0;i<20;i++){await page.keyboard.press(direction);assert.equal(await dialog.locator(':focus').count(),1,direction+' escaped on press '+(i+1));}
  }
  await page.keyboard.press('Escape');assert.ok(await settings.evaluate(el=>el===document.activeElement));
 }],
 ['strategy-trades',async page=>{
  await open(page);await league(page,'fossil-expedition');
  const get=async()=>{const m=(await saved(page)).match;stockInvariant(m);return m.seats[0];};
  const cards=page.locator('.shop-cell');
  assert.equal(await cards.count(),5);
  for(const card of await cards.all()){
   assert.match(await card.locator('.shop-role').innerText(),/Melee|Ranged/);
   assert.ok(await card.locator('button').evaluate(el=>el.scrollHeight<=el.clientHeight+1));
  }
  const offer=cards.filter({has:page.locator('.shop-info b',{hasText:'Squirtle'})}).first();
  const slot=await offer.getAttribute('data-slot');
  await offer.hover();await offer.locator('.buy-preview').waitFor();
  assert.match(await offer.locator('.buy-preview').innerText(),/Water Gun.*tile/);
  await page.screenshot({path:output+'/shop-preview.png'});
  const gold=(await get()).gold;
  await page.keyboard.press(slot);assert.equal((await get()).gold,gold-1);
  await page.mouse.move(400,200);
  assert.match(await page.locator('.inspector-body .role-line').innerText(),/Tank/);
  await page.keyboard.press('w');assert.equal((await get()).units[0].pos,35);
  await page.keyboard.press('l');assert.equal((await get()).locked,true);
  await page.locator('.kit-options summary').click();
  await page.getByLabel('Active ability').selectOption('rain-dish');
  const signature=page.getByLabel('Automatic signature');
  await signature.focus();await signature.selectOption('ice-beam');
  assert.ok(await signature.evaluate(el=>document.activeElement===el),'Switching a move preserves keyboard focus.');
  const unit=(await get()).units[0];
  assert.equal(unit.ability,'rain-dish');assert.equal(unit.signatureMove,'ice-beam');
  await page.keyboard.press('e');assert.equal((await get()).units.length,1,'Typing in a select must not sell.');
  await page.locator('.matchups summary').click();
  assert.match(await page.locator('.matchups').innerText(),/Electric ×2/);
  await page.screenshot({path:output+'/kit-matchup.png'});
  await button(page,'Pool and shop odds').click();
  const search=page.getByLabel('Search shared pool');
  await search.fill('support');
  assert.match(await page.locator('.pool-table').innerText(),/Support with Heal Bell/);
  await search.fill('tank');assert.match(await page.locator('.pool-table').innerText(),/Squirtle/i);
  await search.press('e');assert.equal((await get()).units.length,1);
  await page.keyboard.press('Escape');
  await page.reload();await button(page,/Resume round 1/).click();
  await button(page,'Pause').click();
  assert.deepEqual((await get()).units[0],unit);assert.ok((await get()).locked);
  await page.keyboard.press('l');assert.equal((await get()).locked,false);
  await page.keyboard.press('2');assert.equal((await get()).units.length,2);
  const bench=page.locator('.bench-slot').filter({has:page.locator('img')}).first();
  await bench.dragTo(page.locator('[data-sell-target]'));
  assert.equal((await get()).units.length,1);assert.equal((await get()).gold,gold-1);
  await page.locator('.shop-card:not(:disabled)').first().click();
  await page.keyboard.press('e');assert.equal((await get()).units.length,1);
  assert.equal((await get()).gold,gold-1);
 }],
 ['regional-opening',async page=>{
  await open(page);await button(page,/Enter the League/).click();
  await page.getByText('Other rulesets & match seed',{exact:true}).click();
  await page.getByLabel('Recruit pool').selectOption({label:'Kanto · 28 families'});
  await button(page,/Start a new League/).click();await button(page,'Pause').click();
  const before=(await saved(page)).match;stockInvariant(before);
  assert.equal(before.config.families.length,28);assert.ok(!before.config.families.includes('froakie'));
  await button(page,'Pool and shop odds').click();await page.getByLabel('Search shared pool').fill('greninja');
  assert.equal(await page.locator('.pool-table tbody tr').count(),0);
  await page.keyboard.press('Escape');
  await page.locator('.shop-card').first().press('Enter');await button(page,'Auto deploy').click();
  const help=page.locator('button.alliance').first();await help.press('Enter');
  const details=page.getByRole('region',{name:'Alliance details'});
  await details.waitFor();assert.match(await details.innerText(),/Contributors/);
  const bounds=await details.boundingBox();
  assert.ok(bounds.y>=0&&bounds.y+bounds.height<=(await page.locator('.bottom-bar').boundingBox()).y,'The entire explanation must fit above the shop.');
  await page.screenshot({path:output+'/regional-shop.png'});
 }],
 ['shop-decision',async page=>{
  await open(page);await league(page,'fossil-expedition');
  await page.locator('.shop-card').filter({hasText:'Squirtle'}).first().press('Enter');
  await page.locator('.shop-card').filter({hasText:'Charmander'}).first().click();
  await button(page,'Auto deploy').click();
  const shop=page.locator('.shop-cards');assert.match(await shop.innerText(),/Deploy \+Fire/i);
  assert.match(await shop.innerText(),/Deploy \+Striker/i);
  const live=await page.locator('.shop-info em').first().isVisible();assert.ok(live);
  await page.screenshot({path:output+'/shop-choice.png'});
  await page.setViewportSize({width:1440,height:900});await page.screenshot({path:output+'/shop-large.png'});
 }],
 ['pool-evolutions',async page=>{
  await open(page);await league(page,'fossil-expedition');
  await button(page,'Pool and shop odds').click();
  const search=page.getByLabel('Search shared pool');await search.fill('greninja');
  const rows=page.locator('.pool-table tbody tr');
  assert.equal(await rows.count(),1);assert.match(await rows.innerText(),/Froakie.*Frogadier.*Greninja/s);
  await search.fill('vaporeon');assert.match(await rows.innerText(),/Eevee.*Vaporeon/s);
  await search.fill('mewtwo');assert.equal(await rows.count(),0);
 }],
 ['new-league-seeds',async page=>{
  await open(page);const games=[];
  for(const seed of [undefined,undefined,'pinned-repeat','pinned-repeat']){
   await league(page,seed);games.push((await saved(page)).match);await camp(page);
  }
  assert.notEqual(games[0].config.seed,games[1].config.seed);
  assert.equal(games[2].config.seed,'pinned-repeat');
  assert.deepEqual(games[2].seats,games[3].seats);
 }],
 ['crowded-accessibility',async page=>{
  await open(page);await button(page,'Open settings').click();
  const settings=page.getByRole('dialog');
  for(const slider of await settings.getByRole('slider').all())await slider.press('Home');
  for(const box of (await settings.getByRole('checkbox').all()).slice(0,2))await box.check();
  const options=(await saved(page)).profile.settings;
  assert.ok(options.lowEffects&&options.reducedMotion&&options.sfx===0&&options.music===0);
  await close(page);await button(page,'Try Mega Evolution').click();await button(page,'Try a Fossil team').click();
  await button(page,'Edit training teams').click();
  const teams=page.getByRole('dialog',{name:'Training teams',exact:true});
  for(const [side,label,names] of [
   ['own','your team',['Garchomp','Magnemite','Whismur','Loudred','Umbreon','Oddish','Pikachu','Ralts','Gastly']],
   ['enemy','opponents',['Venusaur','Blastoise','Snorlax','Tyranitar','Charizard','Wartortle','Pichu','Bulbasaur','Vaporeon']]]){
   await teams.getByLabel('Training side').selectOption(side);
   const team=teams.locator('[data-training-side="'+side+'"]');
   for(const name of names){
    if(await team.count()===9)break;
    await teams.getByLabel('Find training Pokémon').fill(name);
    await button(teams,'Add '+name+' to '+label).click();
   }
   assert.equal(await team.count(),9);
  }
  await button(teams,/Return to arena/).click();
  await button(page,/Start training battle/).click();
  await page.locator('.game-shell.is-fighting').waitFor();
  await button(page,'Pause').click();
  await page.waitForFunction(()=>document.querySelectorAll('.unit-label:not(.pending):not(.failed)').length===18);
  assert.equal(await page.locator('.bench-slot img').count(),9,'All nine training partners must be available to inspect.');
  const ninth=page.locator('.bench-slot').nth(8);
  await page.locator('.bench-slot').first().click();
  await ninth.click();
  assert.equal(await page.locator('.inspector h1').innerText().then(s=>s.toLowerCase()),(await ninth.locator('img').getAttribute('alt')).toLowerCase());
  const pause=await page.locator('.paused-label').boundingBox();
  const arena=await page.locator('.arena-column').boundingBox();
  assert.ok(pause&&arena&&pause.x>arena.x+arena.width*.70,'Paused status should leave the middle of the arena clear.');
  for(const [width,height] of [[1280,720],[1440,900]]){
   await page.setViewportSize({width,height});
   await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
   const resume=await button(page,'Resume').boundingBox();
   assert.ok(resume&&resume.x>=0&&resume.x+resume.width<=width&&resume.y+resume.height<=height);
   await page.screenshot({path:output+'/crowded-'+width+'.png'});
  }
  await button(page,'Resume').click();await button(page,'Export replay').waitFor({timeout:150000});
  assert.equal(await page.locator('.damage-table>div').count(),9);
 }],
 ['reduced-motion-shield',async page=>{
  await open(page);await button(page,'Open settings').click();const modal=page.getByRole('dialog');
  for(const slider of await modal.getByRole('slider').all())await slider.press('Home');
  for(const box of (await modal.getByRole('checkbox').all()).slice(0,2))await box.check();
  const options=(await saved(page)).profile.settings;
  assert.equal(options.sfx,0);assert.equal(options.music,0);
  assert.ok(options.lowEffects&&options.reducedMotion);
  await close(page);await button(page,'Try Mega Evolution').click();await button(page,'Try a Fossil team').click();
  await button(page,/Start training battle/).click();
  await page.locator('.battle-feed').getByText(/Omastar.*Ancient Resolve.*145/).waitFor();
  await button(page,'Pause').click();
  for(const [width,height] of [[1280,720],[1440,900]]){
   await page.setViewportSize({width,height});
   await page.screenshot({path:output+'/muted-'+width+'.png'});
  }
  await button(page,'Resume').click();await button(page,'Export replay').waitFor();
  assert.match(await modal.innerText(),/Ancient Resolve.*145/);
 }],
 ['mega-decision',async page=>{
  await open(page);await button(page,'Try Mega Evolution').click();await speed(page);
  const panel=page.getByRole('region',{name:'Team power'});
  assert.match(await panel.innerText(),/Tough Claws.*0 of 2/);
  await button(page,'Mega').click();
  const form=page.getByLabel('Mega form',{exact:true});await form.selectOption('charizard-mega-y');
  assert.match(await panel.innerText(),/Drought.*Sun/);
  assert.match(await panel.locator('.power-selection').innerText(),/Charizard X/i);
  await button(page,'Mega').click();
  assert.match(await panel.locator('.power-selection').innerText(),/Charizard Mega Y|Mega Charizard Y/i);
  await button(page,/Start training battle/).click();await button(page,'Export replay').waitFor();
  assert.match(await page.getByRole('dialog').innerText(),/Victory/i);
 }],
 ['fossil-shield-report',async page=>{
  await open(page);await button(page,'Try Mega Evolution').click();await speed(page);
  await button(page,'Try a Fossil team').click();await button(page,/Start training battle/).click();
  await button(page,'Export replay').waitFor();
  const report=await page.getByRole('dialog').innerText();
  assert.match(report,/Omastar.*Ancient Resolve.*145/s);
  await page.screenshot({path:output+'/fossil-shield.png'});
 }],
 ['journey-outcome',async page=>{
  await open(page);await button(page,'Explore Journey').click();
  await page.getByRole('dialog').getByRole('button',{name:/Start encounter/}).click();
  await button(page,/^Poké Ball ·/).waitFor();
  const map=page.getByRole('dialog');
  assert.match(await map.innerText(),/Victory.*Meadow trail/is);
  assert.ok(await map.locator('button.primary').filter({hasText:'Poké Ball'}).count());
  const before=(await saved(page)).profile;
  await page.reload();await button(page,'Explore Journey').click();await button(page,/^Poké Ball ·/).waitFor();
  assert.match(await map.innerText(),/Victory.*Meadow trail/is);
  assert.deepEqual((await saved(page)).profile,before);
 }]
 ];
}
