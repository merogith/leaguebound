import React,{useEffect,useState} from 'react';
import {abilityOptions,ordinaryTypes,megaOptions,standardPack} from './registry';
import {tactics} from '../league/tactics';
import {moveLine,moveSummary,abilityText} from '../preparation/strategy';
import {cardFor,title,moveMap,type Unit,type TeamPower} from '../data';
import {megaName,megaPreview} from '../presentation/power-preview';
import {validatePower,zMoveFor} from '../combat/powers';

export function PowerPanel({unit,team,power,locked=false,kitLocked=locked,enabled=true,choose,ability,signature,weather,hiddenAllowed=true,unlockHint='Available from round 11, after the round-10 rewards.'}:{unit:Unit;team:Unit[];power?:TeamPower;locked?:boolean;kitLocked?:boolean;enabled?:boolean;choose:(value:string)=>void;ability:(value:string)=>void;signature:(value:string)=>void;weather?:string;hiddenAllowed?:boolean;unlockHint?:string}){
 const card=cardFor(unit,'expansion-lab'),selectedPower=power&&power.kind!=='none'&&power.unitId===unit.id?power:undefined;
 const [tera,setTera]=useState(selectedPower?.kind==='tera'?selectedPower.typeId:card.types[0]),[mega,setMega]=useState(selectedPower?.kind==='mega'?selectedPower.formId:megaOptions(card.species)[0]||'');
 useEffect(()=>{setTera(selectedPower?.kind==='tera'?selectedPower.typeId:card.types[0]);setMega(selectedPower?.kind==='mega'?selectedPower.formId:megaOptions(card.species)[0]||'');},[card.species,unit.id,selectedPower]);
 const chosen=power&&power.kind!=='none'?team.find(u=>u.id===power.unitId):undefined;
 const teraOptions=[...card.types,...ordinaryTypes.filter(t=>!card.types.includes(t))];
 const blocked=!enabled?unlockHint:locked?'Locked during battle and the final 5 seconds of League preparation.':unit.pos===null?'Deploy this Pokémon onto the board first.':'';
 // An evolution hint needs only the family path. Current-form moves and
 // abilities can be illegal on the evolved species.
 const finalSpecies=cardFor({id:unit.id,family:unit.family,branch:unit.branch,pos:null,rank:3},'expansion-lab').species;
 const megaReason=unit.restrictedPermit?'Legendary reward partners cannot Mega Evolve.':!mega?(megaOptions(finalSpecies).length?`Evolve into ${title(finalSpecies)} first.${!unit.species?' Reach rank 3 by combining 9 basic copies.':''}`:'No Mega form is available for this Pokémon.'):unit.rank!==3&&!unit.species?'Reach rank 3 by combining 9 basic copies.':'';
 const zReady=!!zMoveFor(card.signatureMove);
 const pick=(value:string)=>{
  if(!enabled||locked||(unit.pos===null&&value!=='none'))return;
  const candidate:TeamPower=value==='none'?{kind:'none'}:value==='z'?{kind:'z',unitId:unit.id,moveId:card.signatureMove}:value.startsWith('mega:')?{kind:'mega',unitId:unit.id,formId:value.slice(5)}:{kind:'tera',unitId:unit.id,typeId:value.slice(5)};
  try{validatePower(candidate,team);}catch{return;}
  choose(value);
 };
 return <section className="power-panel" aria-label="Team power">
  <details className="kit-options"><summary>Ability & automatic moves</summary><label>Active ability<select aria-label="Active ability" disabled={kitLocked} value={card.ability} onChange={e=>{if(!kitLocked)ability(e.target.value);}}>{abilityOptions(card.species).map(a=><option key={a.id} value={a.id} disabled={a.hidden&&!hiddenAllowed}>{title(a.id)}{a.hidden?' (Hidden)':''}</option>)}</select></label><p>{abilityText[card.ability]}</p>{!hiddenAllowed&&<p>Research this partner in Journey, then visit the Center to unlock Hidden Abilities.</p>}{(weather||standardPack.options.some(o=>o.species===card.species))&&<label>Automatic signature<select aria-label="Automatic signature" disabled={kitLocked} value={unit.signatureMove||unit.weatherMove||''} onChange={e=>{if(!kitLocked)signature(e.target.value);}}><option value="">{title(cardFor({...unit,signatureMove:undefined,weatherMove:undefined},'expansion-lab').signatureMove)} · Default</option>{weather&&<option value={weather}>{title(weather)} · Support</option>}{standardPack.options.filter(o=>o.species===card.species).map(o=><option key={o.move} value={o.move}>{title(o.move)} · {tactics({...card,signatureMove:o.move}).job}</option>)}</select></label>}<div className="kit-moves">{[card.repeatMove,card.signatureMove].map((id,i)=><div key={id}><b>{i?'Signature':'Repeat'} · {title(id)}</b><small>{moveLine(card,id)} · {i?moveMap[id].energyCost+' energy':(card.repeatIntervalTicks/20).toFixed(2)+'s'}</small><p>{moveSummary(id)}</p></div>)}</div></details>
  <p className="loadout-caption">{title(card.ability)} · {title(card.repeatMove)} → {title(card.signatureMove)}</p>
  <h3>Team power</h3><p>{enabled?'Choose one for the whole team. It activates automatically in battle.':unlockHint}</p>
  {enabled&&<>
  <div className="power-selection" role="status">{power&&power.kind!=='none'?`${(power.kind==='mega'?megaName(power.formId):power.kind==='tera'?title(power.typeId)+' Tera':'Z-Move')} ready · ${chosen?title(cardFor(chosen).species):'Selected teammate'}`:'No power selected'}</div>
  {blocked&&<p className="power-hint">{blocked}</p>}
  <div className="power-choices">
   <div><button aria-pressed={power?.kind==='mega'&&power.unitId===unit.id} disabled={!!blocked||!!megaReason} onClick={()=>pick(`mega:${mega}`)}>Mega</button><small>{megaReason||megaPreview(unit,mega)}</small>{megaOptions(card.species).length>1&&<select aria-label="Mega form" disabled={!!blocked} value={mega} onChange={e=>setMega(e.target.value)}>{megaOptions(card.species).map(form=><option key={form} value={form}>{megaName(form)}</option>)}</select>}{mega&&selectedPower?.kind==='mega'&&selectedPower.formId!==mega&&<small>Choose Mega to apply {megaName(mega)}.</small>}</div>
   <div><button aria-pressed={power?.kind==='tera'&&power.unitId===unit.id} disabled={!!blocked} onClick={()=>pick(`tera:${tera}`)}>Tera</button><small>Replace {card.types.map(title).join(" / ")} defenses with {title(tera)}. Boost matching attacks.</small></div>
   <div><button aria-pressed={power?.kind==='z'&&power.unitId===unit.id} disabled={!!blocked||!zReady} onClick={()=>pick('z')}>Z-Move</button><small>{zReady?'Commit your first signature to one target. Fainting during windup spends it without a hit.':'Needs a supported damaging signature. This move cannot use Z.'}</small></div>
  </div>
  {power&&power.kind!=='none'&&<button className="text-button" disabled={!enabled||locked} onClick={()=>pick('none')}>Clear team power</button>}
  <details><summary>Change Tera type</summary><label>Recommended: {card.types.map(title).join(' or ')}<select aria-label="Tera type" disabled={locked} value={tera} onChange={e=>setTera(e.target.value)}>{teraOptions.map(t=><option key={t} value={t}>{title(t)}{card.types.includes(t)?' · current type':''}</option>)}</select></label><small>Select Tera above to apply the type.</small></details>
  </>}

 </section>;
}
