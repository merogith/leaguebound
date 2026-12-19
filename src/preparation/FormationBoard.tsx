import React from 'react';
import {cardFor,portrait,title,type Unit} from '../data';
import type {Command} from '../match';

export const unitDragType='application/x-leaguebound-unit';
export function startUnitDrag(event:React.DragEvent,id:number){event.dataTransfer.setData(unitDragType,String(id));event.dataTransfer.effectAllowed='move';}
export function droppedUnit(event:React.DragEvent){const value=event.dataTransfer.getData(unitDragType);return value&&Number.isSafeInteger(Number(value))?Number(value):undefined;}
export function FormationBoard({units,selected,execute}:{units:Unit[];selected?:number;execute:(command:Command)=>void}){
 return <div className="formation-grid">{Array.from({length:32},(_,i)=>i+32).map(pos=>{
  const unit=units.find(u=>u.pos===pos);
  return <button key={pos} aria-label={`Place selected Pokémon on ${'ABCDEFGH'[pos%8]}${Math.floor(pos/8)+1}`} draggable={!!unit}
   onDragStart={event=>{if(unit)startUnitDrag(event,unit.id);}}
   onDragOver={event=>{if(event.dataTransfer.types.includes(unitDragType))event.preventDefault();}}
   onDrop={event=>{event.preventDefault();const id=droppedUnit(event);if(id!==undefined)execute({type:'place',unit:id,pos});}}
   onClick={()=>execute({type:'place',unit:selected,pos})} className={unit&&unit.id===selected?'selected':''}>
   {unit?<img src={portrait(cardFor(unit).species)} alt={title(cardFor(unit).species)}/>:<span>{'ABCDEFGH'[pos%8]}{Math.floor(pos/8)+1}</span>}
  </button>;
 })}</div>;
}
