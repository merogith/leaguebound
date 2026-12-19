import React,{useMemo} from 'react';
import {title} from '../data';
import type {BattleResult} from '../battle';
import {battleInsights} from './battle-insights';

export function BattleInsights({result,side=0}:{result:BattleResult;side?:number}){
 const insights=useMemo(()=>battleInsights(result,side),[result,side]);
 return <section aria-label="Battle insights" className="battle-insights"><h2>What happened?</h2>
  {insights.contributions.length>0&&<><h3>Battle effects</h3><ul>{insights.contributions.map((line,i)=><li key={i}>{line}</li>)}</ul></>}
  <h3>Team power</h3>{insights.powers.length?<ul>{insights.powers.map((p,i)=><li key={i}>{p}</li>)}</ul>:<p>No team power activation was recorded for your side.</p>}
  {insights.matchups.length>0&&<><h3>Important type matchups</h3><ul>{insights.matchups.map((m,i)=><li key={i}>{m.own?'Your':'Opponent’s'} {m.attacker} → {m.target}: {title(m.type)} ×{m.factor} type matchup, {m.damage} recorded damage.</li>)}</ul><small>Recorded damage includes shields. The type factor is one part of damage; stats, abilities and equipment also matter.</small></>}
  {insights.immune.length>0&&<><h3>Attacks that were blocked</h3><ul>{insights.immune.map((p,i)=><li key={i}>{p}</li>)}</ul></>}
  {insights.coverage.length>0&&<><h3>Opening coverage gaps</h3><ul>{insights.coverage.map((p,i)=><li key={i}>{p}</li>)}</ul></>}
  <details><summary>Starting lineup · {insights.lineup.length} partners</summary><ul>{insights.lineup.map((line,i)=><li key={i}>{line}</li>)}</ul></details>
  <h3>Formation</h3><p>{insights.formation}</p><small>These observations come from this replay. A Z commitment can be interrupted before it deals damage.</small>
 </section>;
}
