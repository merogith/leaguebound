import {fitItem,RoleLine} from './strategy';
import React from 'react';
import {cardFor,title,itemIds,type Unit} from '../data';

export const itemDescriptions:Record<string,string>={leftovers:'Restore 1/16 maximum HP every 3 seconds.','sitrus-berry':'Once per battle, heal after surviving at half HP or less.','focus-sash':'Survive one lethal direct attack from full HP.','assault-vest':'Sp. Def +50%. Disables status signatures.','rocky-helmet':'Damage enemies that make contact.',magnet:'Electric move damage +20%.',charcoal:'Fire move damage +20%.','mystic-water':'Water move damage +20%.'};
export function ItemPanel({mode,units,selected,inventory,locked,select,equip}:{mode:string;units:Unit[];selected?:number;inventory:string[];locked:boolean;select:(id:number)=>void;equip:(item:string)=>void}){
 const training=mode==='sandbox',unit=units.find(u=>u.id===selected)||units[0],card=unit?cardFor(unit):undefined;
 const items=training?itemIds:[...new Set(inventory)];
 return <div className="item-panel"><p>{training?'Training equipment is free. Each Pokémon can hold one item.':mode==='campaign'?'Journey bag · Items move between your bag and selected partner.':'League bag · Equip one item from this match’s inventory.'}</p>
  {units.length>0&&<label>Equip partner<select aria-label="Equip partner" value={unit?.id} disabled={locked} onChange={e=>select(Number(e.target.value))}>{units.map(u=><option key={u.id} value={u.id}>{title(cardFor(u).species)}</option>)}</select></label>}
  {card&&<RoleLine card={card} family={unit?.family} compact/>}
  {locked&&<p role="status" className="info-note">Equipment is locked during battle. In League, choose items during preparation.</p>}
  <div className="item-list">{items.map(item=><button key={item} aria-label={`Equip ${title(item)}`} disabled={locked||!unit} onClick={()=>equip(item)}><span><b>{title(item)}{!training?` ×${inventory.filter(i=>i===item).length}`:''}</b><small>{itemDescriptions[item]||'One ordinary held item.'}</small>{card&&fitItem(card,item)&&<small className="item-fit">{fitItem(card,item)}</small>}</span><span>Equip</span></button>)}</div>
  {!items.length&&<p className="empty-state">{mode==='campaign'?'Your Journey bag is empty. The Garden in Activities provides a Sitrus Berry; other encounters offer equipment.':'Your bag is empty. Earn equipment after neutral encounters.'}</p>}
  {unit?.item&&<button className="secondary full" disabled={locked} onClick={()=>equip('')}>Remove {title(unit.item)}</button>}
 </div>;
}
