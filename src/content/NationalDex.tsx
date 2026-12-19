import {roleSearch,DexRole} from '../preparation/strategy';
import React,{useMemo,useState} from 'react';
import {nationalDex,nationalForms,contentAvailability,sourceRevision,ordinaryTypes,megaOptions} from './registry';
import {generationCoverage,playableBases,standardRoster,restrictedRoster} from './player-guide';
import {title,portrait} from '../data';
import portraitSpecies from './portrait-species.json';

const statNames:Record<string,string>={hp:'HP',attack:'Attack',defense:'Defense',specialAttack:'Sp. Atk',specialDefense:'Sp. Def',speed:'Speed'};
export function NationalDex({train,encounter,locked=false,initialScope='national'}:{train:(species:string)=>void;encounter:(species:string)=>void;locked?:boolean;initialScope?:string}){
 const [query,setQuery]=useState(''),[generation,setGeneration]=useState('all'),[type,setType]=useState('all'),[ready,setReady]=useState(true),[scope,setScope]=useState(initialScope),[page,setPage]=useState(0),[selected,setSelected]=useState(1);
 const results=useMemo(()=>nationalDex.filter(s=>{
  const f=nationalForms[s.defaultForm],text=`${roleSearch(s.defaultForm)} ${s.id} ${s.name} ${f.types.join(' ')} ${f.abilities.map(a=>a.id).join(' ')}`;
  return text.includes(query.trim().toLowerCase())&&(generation==='all'||s.generation===Number(generation))&&(type==='all'||f.types.includes(type))&&(!ready||contentAvailability(s.defaultForm).playable)&&(scope==='national'||(scope==='standard'?standardRoster.has(s.defaultForm):restrictedRoster.has(s.defaultForm)));
 }),[query,generation,type,ready,scope]);
 const pages=Math.max(1,Math.ceil(results.length/48)),currentPage=Math.min(page,pages-1),visible=results.slice(currentPage*48,currentPage*48+48);
 const chosen=visible.find(s=>s.id===selected)||visible[0],form=chosen?nationalForms[chosen.defaultForm]:undefined,availability=chosen?contentAvailability(chosen.defaultForm):undefined,league=chosen?standardRoster.get(chosen.defaultForm):undefined;
 return <div className="national-dex">
  <div className="roster-overview"><strong>{playableBases.length} Pokémon playable now</strong><p>From Generations 1–9. Training lets you try them immediately; Journey lets you encounter and catch them. The full {nationalDex.length.toLocaleString()}-species catalogue is still being completed.</p></div>
  <details className="generation-guide"><summary>Which generations are available?</summary><p>Counts are playable base species / catalogue species. A generation filter shows where a Pokémon was introduced, not a separate game mode.</p><div className="generation-grid">{generationCoverage.map(g=><button key={g.generation} aria-pressed={generation===String(g.generation)} onClick={()=>{setGeneration(String(g.generation));setPage(0);}}><b>Gen {g.generation} · {g.region}</b><span>{g.playable} / {g.total} playable</span></button>)}</div></details>
  <div className="national-controls">
   <input aria-label="Search National Pokédex" placeholder="Name, role, type, move or ability" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/>
   <select aria-label="Available in" value={scope} onChange={e=>{setScope(e.target.value);setPage(0);}}><option value="national">Training & Journey</option><option value="standard">Standard League recruits & evolutions</option><option value="restricted">League legendary rewards</option></select>
   <select aria-label="Generation" value={generation} onChange={e=>{setGeneration(e.target.value);setPage(0);}}><option value="all">All generations</option>{generationCoverage.map(g=><option key={g.generation} value={g.generation}>Gen {g.generation} · {g.region}</option>)}</select>
   <select aria-label="Type" value={type} onChange={e=>{setType(e.target.value);setPage(0);}}><option value="all">All types</option>{ordinaryTypes.map(t=><option key={t} value={t}>{title(t)}</option>)}</select>
   <label><input type="checkbox" checked={ready} onChange={e=>{setReady(e.target.checked);setPage(0);}}/> Ready to battle only</label>
  </div>
  <p className="roster-scope">{scope==='standard'?'64 shop families and their playable League evolutions. Buy three matching copies to upgrade; an evolution is not a separate shop recruit.':scope==='restricted'?'After round 20, choose one of three offered legendary partners. These Pokémon never appear in the shop.':'Every ready entry can be tested in Training or encountered in Journey, even if it is outside the League shop.'}</p>
  <div className="national-layout"><div>
   <p aria-live="polite">{results.length} results · Page {currentPage+1} of {pages}</p>
   {!results.length&&<div className="empty-state"><p>No Pokémon match these filters.</p><button onClick={()=>{setQuery('');setGeneration('all');setType('all');setScope('national');setReady(true);setPage(0);}}>Reset to all playable Pokémon</button><p>To look up unfinished entries, turn off “Ready to battle only”.</p></div>}
   <div className="national-grid">{visible.map(s=><button key={s.id} aria-pressed={s.id===chosen?.id} onClick={()=>setSelected(s.id)}>
    {portraitSpecies.includes(s.defaultForm)&&<img src={portrait(s.defaultForm)} alt="" loading="lazy" width="44" height="44"/>}
    <span><small>#{s.id} · Gen {s.generation}</small><b>{title(s.name)}</b><small>{contentAvailability(s.defaultForm).playable?'Ready to battle':'Not available yet'}</small></span>
   </button>)}</div>
   <div className="national-controls"><button disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous</button><button disabled={currentPage>=pages-1} onClick={()=>setPage(currentPage+1)}>Next</button></div>
  </div>
  <aside className="national-detail">{chosen&&form&&availability&&<>
   <h2>#{chosen.id} {title(chosen.name)}</h2>
   {portraitSpecies.includes(chosen.defaultForm)&&<img src={portrait(chosen.defaultForm)} alt={title(chosen.name)} loading="lazy"/>}
   <p>Gen {chosen.generation} · {form.types.map(title).join(' / ')}{chosen.legendary?' · Legendary':chosen.mythical?' · Mythical':''}</p>
   <DexRole species={chosen.defaultForm}/><div className="availability-paths"><h3>Where can I play it?</h3><p><b>Training & Journey</b><br/>{availability.playable?'Try it now, or win its Journey encounter for a capture chance.':'Not available yet. This entry is for browsing only.'}</p><p><b>Standard League</b><br/>{league?league.rank===1?`Recruit ${title(league.family)} from the shop.`:`Recruit ${title(league.family)}, then upgrade to rank ${league.rank} (${league.rank===2?3:9} basic copies).${league.family==='eevee'?' Choose this evolution when offered.':''}`:restrictedRoster.has(chosen.defaultForm)?'May be offered as a legendary reward after round 20. Not sold in the shop.':'Outside the current League recruit pool.'}</p></div>
   {locked&&<p role="status" className="info-note">Finish the current battle before starting Training or a Journey encounter.</p>}
   <div className="national-actions"><button className="primary" disabled={locked||!availability.playable} onClick={()=>train(chosen.defaultForm)}>Train with this Pokémon</button><button className="secondary" disabled={locked||!availability.playable} onClick={()=>encounter(chosen.defaultForm)}>Journey encounter &amp; capture</button></div>
   {megaOptions(chosen.defaultForm).length>0&&<p className="info-note">Mega available: {megaOptions(chosen.defaultForm).map(title).join(', ')}. Start Training, then select Mega under Team power.</p>}
   <details><summary>Base stats & abilities</summary><dl>{Object.entries(form.baseStats).map(([name,value])=><React.Fragment key={name}><dt>{statNames[name]||name}</dt><dd>{value}</dd></React.Fragment>)}</dl>{form.abilities.map(a=><p key={a.id}>{title(a.id)}{a.hidden?' · Hidden Ability':''}</p>)}<small>Only supported abilities appear in the team selector. Training uses this exact species at level 50.</small></details>
  </>}</aside></div>
  <details><summary>Catalogue & data source</summary><small>{nationalDex.length.toLocaleString()} base species · Pinned snapshot {sourceRevision.slice(0,12)} · Extra battle forms are separate from these counts. League timing and rules are adapted for automatic combat.</small></details>
 </div>;
}
