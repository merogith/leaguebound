import React,{useState} from 'react';
import {equipJourneyItem} from '../preparation/equipment';
import {title,portrait,cardFor,type TeamPower} from '../data';
import {playableSpecies,evolutionRecipes} from '../content/registry';
import type {Profile} from '../match';
import {campaignNodes,campaignLevel,campaignCapacity,campaignCenter,campaignCatch,campaignAdd,campaignRemove,startExcursion,campaignActivity,campaignEvolve} from './campaign';

export function CampaignPanel({profile,refresh,fight,notice,prepare,guide}:{guide?:React.ReactNode;profile:Profile;refresh:()=>void;fight:()=>void;notice:(text:string)=>void;prepare:(id:number)=>void}){
 const j=profile.campaign!,node=campaignNodes[j.node],[search,setSearch]=useState(''),[tab,setTab]=useState('team'),[shown,setShown]=useState(48);
 const act=(fn:()=>unknown)=>{try{const result=fn();if(typeof result==='string')notice(result);refresh();}catch(e){notice(e instanceof Error?e.message:String(e));}};
 const caught=Object.keys(profile.dex).filter(s=>(profile.dex[s].caught||profile.dex[s].evolved)&&playableSpecies.has(s)&&!s.includes('-mega')&&s.includes(search.toLowerCase())).sort();
 const report=!j.pending&&!j.excursion?j.report:undefined;
 const slots=campaignCapacity(j)-j.team.length;
 const next=j.excursion?title(j.excursion.species)+' expedition':node?.name;
 const retry=report?.expedition&&report.outcome!=='Victory'?report.expedition:report?.catchState==='escaped'?report.capture:undefined;
 const tired=j.team.filter(u=>u.fatigue).map(u=>title(u.species!));
 const needsReview=!!report&&report.outcome!=='Victory'&&tired.length>0;
 const prepareTeam=()=>{setTab('team');requestAnimationFrame(()=>document.querySelector('.campaign-team')?.scrollIntoView({block:'start'}));};
 return <div className="campaign-panel">{guide}
  {report&&<section className={'journey-outcome '+report.outcome.toLowerCase()} aria-label="Last encounter">
   <div className="result-lead">
    <strong>{report.outcome} · {report.opponent}</strong>
    {report.badge&&<b>★ {title(report.badge)} Badge earned</b>}
   </div>
   <p>{report.moment}</p>
   {report.slots>report.previousCapacity&&<p>Your team can now bring {report.slots} partners.</p>}
   {report.rewards.length>0&&<b>{report.rewards.join(' · ')}</b>}
   {report.capture&&report.catchState==='caught'&&<p>✓ Caught {title(report.capture)}. {slots>0&&!j.team.some(u=>u.species===report.capture)&&<button className="secondary" onClick={()=>act(()=>campaignAdd(profile,report.capture!))}>Add {title(report.capture)} to team</button>}</p>}
   {report.catchState==='escaped'&&<p>{title(report.capture!)} escaped. You can try another expedition.</p>}
   {report.outcome!=='Victory'&&<div className="retry-advice"><span>{slots>0?'You have '+slots+' open team '+(slots===1?'slot.':'slots.'):j.badges.length>=3?'Check your formation and team power.':'Try a different formation or partner.'}</span><button className={needsReview?'primary':'secondary'} onClick={prepareTeam}>Review team</button></div>}
   {retry&&<button className="secondary" onClick={()=>act(()=>startExcursion(profile,retry))}>Retry {title(retry)} expedition</button>}
   <details><summary>Battle details · {report.deployed} of {report.previousCapacity} deployed</summary>
    {report.observations.map((text,i)=><p key={i}>{text}</p>)}<small>Replay {report.hash.slice(0,12)}</small>
   </details>
  </section>}
  {j.capture&&!j.pending&&<div className="capture-choice">
   <img alt="" src={portrait(j.capture.species)}/>
   <div><b>{title(j.capture.species)} is ready to catch.</b>
    <p>{j.capture.attempts?'One immediate retry remains.':slots>0?'You have room for a new partner.':'Caught partners stay in your collection.'}</p>
    <div className="button-row"><button className="primary" disabled={!j.balls} onClick={()=>act(()=>campaignCatch(profile))}>Poké Ball · {j.balls}</button><button className={j.balls?'secondary':'primary'} disabled={!j.greatBalls} onClick={()=>act(()=>campaignCatch(profile,true))}>Great Ball · {j.greatBalls}</button></div>
   </div></div>}
  <p>{j.badges.length} / 8 badges · Partner level {campaignLevel(j)} · {j.team.length} / {campaignCapacity(j)} team slots</p>
  <h2>{next||'Regional Champion'}</h2>
  <p>{j.excursion?'Win the encounter for a retryable capture opportunity.':node?.lesson||'The regional finale is complete. Visit the National Pokédex for more expeditions.'}</p>
  {j.pending&&<p className="info-note">An interrupted encounter is saved. Resume it to settle this attempt once.</p>}
  {tired.length>0&&<p>Fatigued · {tired.join(', ')}. The Center clears fatigue and refills both kinds of ball for free.</p>}
  <div className="button-row"><button className={j.capture?'text-button':needsReview?'secondary':'primary'} disabled={!j.team.length||!next} onClick={fight}>{j.pending?'Resume encounter':j.capture?'Continue without catching':report?.opponent===next&&report.outcome!=='Victory'?'Start encounter · Retry':'Start encounter'} →</button><button className="secondary" disabled={!!j.pending} onClick={()=>act(()=>campaignCenter(profile))}>Pokémon Center · free recovery</button></div>
  {j.badges.length>=3&&<p className="info-note">Mega, Tera and Z are available. Select a partner on the board, then choose a Team power.</p>}
  <div role="tablist" aria-label="Journey preparation" className="journey-tabs">{['team','activities','route'].map(t=><button key={t} role="tab" aria-selected={tab===t} onClick={()=>setTab(t)}>{title(t)}</button>)}</div>
  {tab==='team'&&<section aria-label="Your partners & collection"><h2>Your partners & collection</h2><div className="campaign-team">{j.team.map(u=><div key={u.id}><img src={portrait(cardFor(u,'expansion-lab').species)} alt=""/><b>{title(cardFor(u,'expansion-lab').species)}</b><button disabled={!!j.pending} onClick={()=>prepare(u.id)}>Prepare {title(cardFor(u,'expansion-lab').species)}</button><small>{j.research[u.species!]||0} encounters researched · {j.hiddenUnlocked.includes(u.species!)?'Hidden choices unlocked':'Center unlock at 3'}</small><button disabled={!!j.pending} onClick={()=>act(()=>campaignRemove(profile,u.id))}>Rest partner</button><label>Held item<select value={u.item||''} disabled={!!j.pending} onChange={e=>act(()=>equipJourneyItem(profile,u.id,e.target.value))}><option value="">None</option>{[...new Set([...j.bag,...(u.item?[u.item]:[])])].map(item=><option key={item} value={item}>{title(item)}</option>)}</select></label>{evolutionRecipes.filter(r=>r.from===u.species).map(r=><button key={r.to} title={j.team.some(other=>other.id!==u.id&&other.species===r.to)?'That species is already on your team.':r.adapter.label} disabled={j.team.some(other=>other.id!==u.id&&other.species===r.to)||!!j.pending||campaignLevel(j)<r.adapter.minimumLevel||j.badges.length<r.adapter.minimumBadges||profile.research<r.adapter.researchCost} onClick={()=>act(()=>campaignEvolve(profile,u.id,r.to))}>Evolve to {title(r.to)} · {r.adapter.label} · Lv.{r.adapter.minimumLevel}{r.adapter.researchCost?` · ${r.adapter.researchCost} research`:''}</button>)}</div>)}</div><input aria-label="Search caught partners" placeholder="Search your caught partners" value={search} onChange={e=>{setSearch(e.target.value);setShown(48);}}/><div className="button-row">{caught.slice(0,shown).map(s=><button key={s} disabled={!!j.pending||j.team.some(u=>u.species===s)||j.team.length>=campaignCapacity(j)} onClick={()=>act(()=>campaignAdd(profile,s))}>{title(s)} ＋</button>)}</div>{caught.length>shown&&<button onClick={()=>setShown(n=>n+48)}>Show more caught partners</button>}<p>New partners come from captures, the Nursery and restoration. Encounters in the National Pokédex cover each currently enabled ordinary species.</p></section>}
  {tab==='activities'&&<section aria-label="Camp & route activities"><h2>Camp & route activities</h2><p>One prepared meal applies to the next encounter. Recovery and preparation replace one another.</p><div className="button-row"><button onClick={()=>act(()=>campaignActivity(profile,'camp-recover'))}>Recovery meal</button><button onClick={()=>act(()=>campaignActivity(profile,'camp-prepare'))}>Prepare · 5% opening shield</button><button onClick={()=>act(()=>campaignActivity(profile,'garden'))}>Garden · Sitrus Berry</button></div><p>{j.camp?'Preparation is ready for the next encounter.':''}</p>
   <h3>Fossil restoration</h3>{!j.fossil?<button onClick={()=>act(()=>campaignActivity(profile,'excavate'))}>Excavate a fossil</button>:j.fossil.phase==='excavated'?<button onClick={()=>act(()=>campaignActivity(profile,'identify'))}>Identify fossil</button>:<div className="button-row">{['omanyte','kabuto','lileep','anorith','cranidos','shieldon','tyrunt','aerodactyl'].map(s=><button key={s} onClick={()=>act(()=>campaignActivity(profile,'restore',s))}>Restore {title(s)}</button>)}</div>}
   <h3>Nursery</h3>{j.egg?<p>{title(j.egg.species)} egg · {j.egg.steps} / 3 completed encounters</p>:<div className="button-row">{['riolu','togepi','toxel'].map(s=><button key={s} onClick={()=>act(()=>campaignActivity(profile,'nursery',s))}>{title(s)} egg</button>)}</div>}
   <h3>Fishing</h3><div className="button-row">{['poliwag','magikarp','lapras','omanyte'].map(s=><button key={s} onClick={()=>act(()=>campaignActivity(profile,'fish',s))}>{title(s)} waters</button>)}</div><p>Garden, Nursery and excavation rewards are available once per badge chapter. They do not affect League.</p>
  </section>}
  {j.claims.includes('recruit-choice')&&<div className="info-note">Rocket rescue reward<div className="button-row">{['pikachu','growlithe','eevee'].map(s=><button key={s} onClick={()=>act(()=>campaignActivity(profile,'rocket-recruit',s))}>{title(s)}</button>)}</div></div>}
  {j.claims.includes('item-choice')&&<div className="info-note">Jessie and James reward<div className="button-row">{['leftovers','focus-sash','assault-vest'].map(s=><button key={s} onClick={()=>act(()=>campaignActivity(profile,'rocket-item',s))}>{title(s)}</button>)}</div></div>}
  {j.claims.filter(c=>!c.endsWith('-choice')).map((item,i)=><button key={`${item}-${i}`} onClick={()=>act(()=>{if(j.bag.length>=12)throw Error('Equip an item to make bag space.');j.claims.splice(j.claims.indexOf(item),1);j.bag.push(item);})}>Claim {title(item)}</button>)}{tab==='route'&&<section aria-label="Regional route & checkpoints"><h2>Regional route & checkpoints</h2>{campaignNodes.map((n,i)=><p key={n.id}>{i<j.node?'✓':i===j.node?'→':'·'} {n.name} · Lv.{n.level} · {n.species.map(title).join(', ')}</p>)}</section>}
 </div>;
}
