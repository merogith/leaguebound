import {itemIds} from '../data';
import type {Profile} from '../match';

export function equipJourneyItem(profile:Profile,id:number,item:string){
 const journey=profile.campaign,unit=journey?.team.find(u=>u.id===id);
 if(!journey||journey.pending||!unit)throw Error('Choose a Journey partner outside an active encounter.');
 if(item&&!itemIds.includes(item))throw Error('Choose a supported held item.');
 if(unit.item===item)return;
 const index=item?journey.bag.indexOf(item):-1;
 if(item&&index<0)throw Error('That item is no longer in your Journey bag.');
 if(!item&&unit.item&&journey.bag.length>=12)throw Error('Equip an item from your full bag before removing this one.');
 if(index>=0)journey.bag.splice(index,1);
 if(unit.item)journey.bag.push(unit.item);
 unit.item=item||undefined;
}
