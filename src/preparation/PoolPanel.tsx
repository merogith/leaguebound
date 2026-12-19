import {roleSearch,RoleLine,alternativeLabel} from './strategy';
import {recruitPaths,familyOdds} from './shop';
import React,{useState} from 'react';
import {cardFor,familyMap,legacy,portrait,represented,title} from '../data';
import type {Match} from '../match';

export function PoolPanel({match}:{match:Match}){
 const [search,setSearch]=useState(''),seat=match.seats[0];
 const odds=(legacy.economy.tierOdds as Record<string,number[]>)[seat.level];
 const available=[1,2,3,4,5].filter(cost=>match.config.families.some(f=>familyMap[f].cost===cost&&match.pool[f]>0));
 const total=available.reduce((n,cost)=>n+odds[cost-1],0);
 const paths=Object.fromEntries(match.config.families.map(f=>[f,[...new Set(recruitPaths(f,match.config.preset).flat())].map(title)]));
 const pct=(family:string,level:number)=>(familyOdds(match,level,family)*100).toFixed(2)+'%';
 return <div className="pool-panel"><p>All eight trainers recruit from the same pool. A family becomes harder to find when rivals collect it. Selling a Pokémon returns its copies.</p>
  <h2>Shop odds at trainer level {seat.level}</h2><div className="pool-odds">{[1,2,3,4,5].filter(cost=>match.config.families.some(f=>familyMap[f].cost===cost)).map(cost=><span key={cost}><b>{cost} gold</b><strong>{available.includes(cost)?Math.round((total?odds[cost-1]/total:1/available.length)*100):0}%</strong></span>)}</div>
  <p className="muted">Odds choose a cost, then a family weighted by copies left. Three copies make rank 2. Nine make rank 3. The last column estimates one draw from remaining stock now and at your next level. Held shops reserve copies. Only the first family member is sold.</p>
  <label>Find a recruit<input aria-label="Search shared pool" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, move or role"/></label>
  <div className="pool-table"><table><thead><tr><th>Family</th><th>Cost</th><th>You own</th><th>Rivals own</th><th>In pool</th><th>Lv. {seat.level}{seat.level<9&&" → "+(seat.level+1)}</th></tr></thead><tbody>{match.config.families.filter(f=>roleSearch(f,true).includes(search.trim().toLowerCase())||paths[f].some(name=>name.toLowerCase().includes(search.toLowerCase().trim()))).sort((a,b)=>familyMap[a].cost-familyMap[b].cost||a.localeCompare(b)).map(f=>{
   const own=seat.units.filter(u=>u.family===f).reduce((n,u)=>n+represented(u),0),rivals=match.seats.slice(1).flatMap(s=>s.units).filter(u=>u.family===f).reduce((n,u)=>n+represented(u),0);
   const card=cardFor({id:0,family:f,rank:1,pos:null},match.config.preset);
   return <tr key={f}><td><img src={portrait(f)} alt="" loading="lazy"/>{title(f)}<RoleLine compact family={f} card={card}/>{match.config.preset==='expansion-lab'&&<small>{alternativeLabel(card,true)}</small>}<small>{paths[f].length>1&&(f==="eevee"?" → "+paths[f].slice(1).join(" / "):" → "+paths[f].slice(1).join(" → "))}</small></td><td>{familyMap[f].cost}</td><td>{own}</td><td>{rivals}</td><td>{match.pool[f]} / {familyMap[f].stock}</td><td>{pct(f,seat.level)}{seat.level<9&&" → "+pct(f,seat.level+1)}</td></tr>;
  })}</tbody></table></div></div>;
}
