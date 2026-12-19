import {playableCards,playableSpecies} from './content/registry';
import { Arena } from './arena';
import { content, cardFor, reference, title, familyMap, rulesHash, type Unit } from './data';
import type { ViewActor } from './battle';
import './fonts.css';
import {verifyWorkerAgreement} from './qa-worker';
import {Battle} from './battle';

document.head.insertAdjacentHTML('beforeend',`<style>body{margin:0;background:#152735;color:#d7e5e8;font:13px 'DM Sans',sans-serif}header{padding:15px;display:flex;gap:9px;align-items:center;flex-wrap:wrap}h1{font-size:20px;margin:0 20px 0 0}button{background:#314d5c;color:#e1e9df;border:1px solid #7f998e;padding:8px 12px;border-radius:4px;cursor:pointer}button:disabled{opacity:.4}#scene{height:570px;position:relative;overflow:hidden}.arena-labels{position:absolute;inset:0;pointer-events:none}.unit-label{position:absolute;width:85px;background:#142a39b0;color:#fff;font-size:9px;transform:translate(-50%,-50%);padding:2px;border:0}.unit-name{display:block}.hp-track{height:4px;display:block;background:#203b33}.hp-track i{height:100%;display:block}.unit-label.dead{display:none}.energy-track{height:2px;display:block}.energy-track i{background:#7ac8eb;height:100%;display:block}pre{white-space:pre-wrap;margin:15px;padding:15px;background:#102331;border:1px solid #405a65;font-size:12px}#status{margin:0 15px;color:#e9ce91}.floating{display:none}</style>`);
document.getElementById('qa')!.innerHTML=`<header><h1>Leaguebound runtime QA</h1><button id="load">Verify enabled roster</button><button id="next">Next six forms</button><button id="attack">Attack</button><button id="hit">Hit</button><button id="faint">Faint</button><button id="reset">Reset poses</button><button id="normal">12 active</button><button id="stress">18 active + 8 bench</button><button id="low">Low effects</button><button id="cycles">Five load/dispose cycles</button><button id="metrics">Measure</button><button id="export">Export report</button></header><p id="status">Ready.</p><div id="scene"></div><pre id="report"></pre>`;
const host=document.getElementById('scene')!,status=document.getElementById('status')!,report=document.getElementById('report')!;
let arena=new Arena(host,()=>{},text=>status.textContent=text||'All requested models loaded.');
let page=0,low=false;
const cards=playableCards;
const forms=[...playableSpecies];
const inspect=document.createElement('select');inspect.setAttribute('aria-label','Inspect exact form');
for(const species of forms){const option=document.createElement('option');option.value=species;option.textContent=title(species);inspect.append(option);}
document.querySelector('header')!.append(inspect);inspect.onchange=()=>{arena.sync([actor(inspect.value,1,35,0)]);status.textContent=`Inspecting ${title(inspect.value)}. Confirm exact visual identity separately from load checks.`;};
const measurements:unknown[]=[];
const optionsButton=document.createElement('button');optionsButton.textContent='Verify display options';document.querySelector('header')!.append(optionsButton);
optionsButton.onclick=async()=>{
 optionsButton.disabled=true;
 const changes:MutationRecord[]=[];const observer=new MutationObserver(rows=>changes.push(...rows));
 try{
  arena.options(false,false);
  observer.observe(arena.renderer.domElement,{attributes:true,attributeFilter:['width','height']});
  for(let i=0;i<10;i++)arena.options(false,false);
  await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));observer.disconnect();
  const unchangedOptionResizes=changes.length;
  arena.options(true,true);const accessibilityApplied=arena.low&&arena.reduced&&!arena.renderer.shadowMap.enabled;
  const passed=unchangedOptionResizes===0&&accessibilityApplied;
  measurements.push({check:'display-options',passed,unchangedOptionResizes,accessibilityApplied});
  status.textContent=passed?'Display options passed.':'Display options failed.';
 }catch(error){measurements.push({check:'display-options',passed:false,error:String(error)});status.textContent='Display options failed.';}
 finally{observer.disconnect();arena.options(low,false);optionsButton.disabled=false;summary();}
};
const timingButton=document.createElement('button');timingButton.textContent='Verify presentation timing';document.querySelector('header')!.append(timingButton);
timingButton.onclick=async()=>{
 timingButton.disabled=true;
 try{
  await arena.preloadModels(['wartortle','snorlax']);arena.sync([actor('wartortle',1,35,0),actor('snorlax',2,27,1)]);
  const battle=new Battle({seed:'presentation-timing',id:'presentation-timing',teams:[[{id:1,family:'squirtle',rank:2,pos:35}],[{id:2,family:'snorlax',rank:2,pos:27}]]}).run();
  const cast=battle.events.find(e=>e.kind==='cast'&&e.actor===1&&e.move==='water-gun')!,release=battle.events.find(e=>e.kind==='release'&&e.actor===1&&e.move==='water-gun')!;
  if(!cast||!release)throw Error('The real battle did not produce the required move events.');
  arena.trigger([cast]);const beamBeforeRelease=arena.effects.some(f=>f.kind==='beam');
  arena.paused=true;const clockBefore=arena.clock;for(let i=0;i<4;i++)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));const pausedClockStable=arena.clock===clockBefore;
  arena.paused=false;arena.trigger([release]);const beamAfterRelease=arena.effects.some(f=>f.kind==='beam');
  const passed=!beamBeforeRelease&&pausedClockStable&&beamAfterRelease;
  measurements.push({check:'presentation-timing',passed,beamBeforeRelease,pausedClockStable,beamAfterRelease,battleHash:battle.hash});
  status.textContent=passed?'Presentation timing passed.':'Presentation timing failed.';
 }catch(error){measurements.push({check:'presentation-timing',passed:false,error:String(error)});status.textContent='Presentation timing failed.';}
 finally{arena.paused=false;timingButton.disabled=false;summary();}
};
const smoothButton=document.createElement('button');smoothButton.textContent='Verify smooth movement';document.querySelector('header')!.append(smoothButton);
smoothButton.onclick=async()=>{
 smoothButton.disabled=true;
 try{
  await arena.preloadModels(['wartortle']);arena.options(false,true);arena.paused=false;
  const unit=actor('wartortle',1,35,0);unit.moving={from:35,to:36,start:0,end:8};
  (arena as Arena&{playbackRate:number}).playbackRate=1;arena.sync([unit],undefined,0);
  const visual=arena.actors.get(1)!;visual.root.position.copy(arena.tilePosition(35));const start=visual.root.position.x;
  await new Promise(resolve=>setTimeout(resolve,100));const advanced=visual.root.position.x;
  arena.paused=true;const stopped=visual.root.position.x;await new Promise(resolve=>setTimeout(resolve,100));
  const pauseStable=visual.root.position.x===stopped,passed=advanced>start+.05&&pauseStable;
  measurements.push({check:'smooth-movement',passed,start,advanced,pauseStable});status.textContent=passed?'Smooth movement passed.':'Smooth movement failed.';
 }catch(error){measurements.push({check:'smooth-movement',passed:false,error:String(error)});status.textContent='Smooth movement failed.';}
 finally{arena.paused=false;(arena as Arena&{playbackRate:number}).playbackRate=0;arena.options(low,false);smoothButton.disabled=false;summary();}
};
const workerButton=document.createElement('button');workerButton.textContent='Verify worker agreement';document.querySelector('header')!.append(workerButton);
workerButton.onclick=async()=>{workerButton.disabled=true;status.textContent='Comparing main thread and real browser Worker for Mega, Tera and Z…';try{measurements.push(await verifyWorkerAgreement());status.textContent='Worker agreement passed for Mega, Tera and Z.';}catch(error){measurements.push({check:'worker-error',error:String(error)});status.textContent=String(error);}workerButton.disabled=false;summary();};
function actor(species:string,id:number,pos:number,team:number):ViewActor {const card=cards.find(c=>c.species===species)!;return {id,species,family:Object.values(familyMap).find(f=>f.ranks.some(r=>r.species===species))?.id||'eevee',rank:2,team,pos,hp:card.battleStats.hp,maxHp:card.battleStats.hp,energy:30,energyMax:80,shield:0,status:[],damage:0,healing:0};}
function gallery(){const group=forms.slice(page*6,page*6+6);arena.sync(group.map((s,i)=>actor(s,i+1,[35,37,43,18,20,26][i],i<3?0:1)));status.textContent=`Gallery ${page+1}/${Math.ceil(forms.length/6)}: ${group.map(title).join(', ')}`;}
const candidate=new URLSearchParams(location.search).get('candidate');
if(candidate&&['charcadet','armarouge','rabsca','greavard'].includes(candidate)){
 const view=(id:number,pos:number,team:number):ViewActor=>({id,pos,team,species:candidate,family:'source-candidate',rank:1,hp:1,maxHp:1,energy:0,energyMax:80,shield:0,status:[],damage:0,healing:0});
 void arena.preloadModels([candidate]).then(()=>{arena.sync([view(1,35,0),view(2,27,1)]);status.textContent=`Source candidate: ${candidate}. Visual review only; this does not enable content.`;summary();});
}else gallery();
const fxButton=document.createElement('button');fxButton.textContent='Overlapping attacks';document.querySelector('header')!.append(fxButton);let fxTimer:ReturnType<typeof setInterval>|undefined;
fxButton.onclick=()=>{if(fxTimer){clearInterval(fxTimer);fxTimer=undefined;fxButton.textContent='Overlapping attacks';}else{fxTimer=setInterval(()=>{const actors=[...arena.actors.values()].filter(v=>v.data.pos<64);actors.forEach((v,i)=>{const target=actors[(i+Math.ceil(actors.length/2))%actors.length];arena.play(v,'attack',false,0.5);arena.effect(v.root.position,target.root.position,'charge',['water-gun','thunderbolt','water-pulse'][i%3]);});},650);fxButton.textContent='Stop overlapping attacks';}arena.frameTimes=[];};
function summary(extra:unknown={}){report.textContent=JSON.stringify({rulesHash,userAgent:navigator.userAgent,viewport:[innerWidth,innerHeight],devicePixelRatio,lowEffects:low,overlappingAttacks:!!fxTimer,metrics:arena.metrics(),measurements,...extra as object},null,2);}
document.getElementById('load')!.onclick=async()=>{
 const button=document.getElementById('load') as HTMLButtonElement;button.disabled=true;
 const started=performance.now(),rows:{species:string;actions:string[];rendered:boolean;error?:string}[]=[];
 const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
 try{
  for(let offset=0;offset<forms.length;offset+=6){
   const group=forms.slice(offset,offset+6);status.textContent=`Verifying ${offset+1}–${Math.min(offset+6,forms.length)} / ${forms.length}`;
   await arena.preloadModels(group);arena.sync(group.map((s,i)=>actor(s,i+1,[35,37,43,18,20,26][i],i<3?0:1)));
   for(let tries=0;tries<120&&[...arena.actors.values()].some(v=>!v.model);tries++)await frame();
   for(const action of ['idle','walk','attack','faint']){for(const v of arena.actors.values())arena.play(v,action);await frame();await frame();}
   for(const v of arena.actors.values())rows.push({species:v.data.species,actions:[...v.actions.keys()],rendered:!!v.model&&!!v.mixer,error:!v.model?'model missing':undefined});
   measurements.push({check:'cache-after-batch',offset,...arena.metrics()});
  }
  measurements.push({check:'enabled-roster-rendered',forms:rows.length,elapsedMs:Math.round(performance.now()-started),rows,errors:[...arena.errors],note:'Actual WebGL decode/render and animation playback on this device; not a human visual identity review or second-device test.'});
  status.textContent=`Verified ${rows.length} enabled models and action clips. ${rows.filter(r=>!r.rendered).length} failures.`;
 }catch(e){status.textContent=String(e);measurements.push({check:'roster-error',error:String(e),rows});}
 button.disabled=false;summary();
};
document.getElementById('next')!.onclick=()=>{page=(page+1)%Math.ceil(forms.length/6);gallery();};
for(const name of ['attack','hit','faint'])document.getElementById(name)!.onclick=()=>{arena.actors.forEach(v=>{if(name==='faint')v.data.hp=0;arena.play(v,name);});status.textContent=`Playing ${name} on ${arena.actors.size} independent actors.`;};
document.getElementById('reset')!.onclick=()=>{arena.actors.forEach(v=>{v.data.hp=v.data.maxHp;arena.play(v,'idle',true);});};
function stress(count:number,bench=0){const species=['wartortle','pikachu','snorlax'];const entries=Array.from({length:count+bench},(_,i)=>actor(species[i%3],i+1,i>=count?64+i-count:i<Math.ceil(count/2)?32+(i%8)+Math.floor(i/8)*8:8+(i-Math.ceil(count/2)),i<Math.ceil(count/2)||i>=count?0:1));arena.sync(entries);arena.frameTimes=[];status.textContent=`Profiling ${count} active + ${bench} bench actors.`;}
document.getElementById('normal')!.onclick=()=>stress(12);
document.getElementById('stress')!.onclick=()=>stress(18,8);
document.getElementById('low')!.onclick=()=>{low=!low;arena.options(low,false);arena.frameTimes=[];status.textContent=`Low effects ${low?'enabled':'disabled'}.`;};
document.getElementById('metrics')!.onclick=()=>{measurements.push({check:'frame-sample',lowEffects:low,...arena.metrics()});summary();};
document.getElementById('cycles')!.onclick=async()=>{
 const button=document.getElementById('cycles') as HTMLButtonElement;
 button.disabled=true;
 const rows=[],forms=['wartortle','pikachu','snorlax'];
 const nextFrame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
 try{
  for(let i=0;i<5;i++){
   arena.dispose();
   arena=new Arena(host,()=>{},text=>status.textContent=text);
   await arena.preloadModels(forms);
   arena.sync(forms.map((species,n)=>actor(species,n+1,[35,37,44][n],0)));
   // Sync schedules asynchronous model attachment. Counting actor slots alone
   // also counts empty roots, before the renderer has uploaded the models.
   const attached=()=>forms.every((_,n)=>!!arena.actors.get(n+1)?.model);
   for(let tries=0;tries<120&&!attached();tries++)await nextFrame();
   if(!attached())throw Error('Missing model after arena reload '+(i+1));
   const first=arena.renderer.info.render.frame;
   for(let tries=0;tries<120&&arena.renderer.info.render.frame<first+3;tries++)await nextFrame();
   const rendered=arena.renderer.info.render.frame-first;
   if(rendered<3||arena.renderer.getContext().isContextLost())throw Error('Arena failed to render after reload '+(i+1));
   rows.push({cycle:i+1,renderedAfterAttachment:rendered,...arena.metrics()});
  }
  measurements.push({check:'five-dispose-cycles',rendererCounts:rows,note:'GPU resource counters after model attachment and rendering.'});
  summary();
 }finally{button.disabled=false;}
};
document.getElementById('export')!.onclick=()=>{summary();const a=document.createElement('a'),url=URL.createObjectURL(new Blob([report.textContent||''],{type:'application/json'}));a.href=url;a.download='leaguebound-runtime-qa.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
summary();
