import {cardFor,hash,distance,type Unit} from '../data';
import {speciesFamilies} from '../content/registry';
import type {Actor,Battle} from '../battle';

/** Attack Order's authored League adapter. Source move properties stay in the content record. */
export function summonCombee(b:Battle,owner:Actor,serial:number,ordinal=0):Actor|undefined{
 if(owner.summon||owner.hp<=0||b.actors.filter(a=>a.team===owner.team&&a.hp>0&&a.summon).length>=3)return;
 const occupied=new Set(b.actors.filter(a=>a.hp>0).flatMap(a=>a.moving?[a.pos!,a.moving.to]:[a.pos!]));
 const pos=Array.from({length:64},(_,i)=>i).filter(i=>!occupied.has(i)).sort((a,c)=>distance(owner.pos!,a)-distance(owner.pos!,c)||a-c)[0];
 if(pos===undefined)return;
 const id=2**48+Number.parseInt(hash(`${owner.id}|${serial}|${ordinal}|summon`).slice(0,12),16);
 if(b.actors.some(a=>a.id===id))return;
 const unit:Unit={id,family:speciesFamilies.combee,species:'combee',rank:1,level:owner.card.level,pos,contentVersion:'national-v0.6'};
 const card=cardFor(unit,'expansion-lab');
 const actor:Actor={...unit,team:owner.team,card,hp:card.battleStats.hp,maxHp:card.battleStats.hp,expanded:true,originalTypes:[...card.types],tiers:{},summon:{owner:owner.id,expires:b.tick+120},stationarySince:b.tick,energy:10,shields:[],statuses:{},stages:{},serial:0,ready:b.tick+1,nextRepeat:b.tick+1,nextSignature:b.tick+1,flash:false,sash:false,berry:false,flinches:[],helmet:{},ranger:false,damage:0,healing:0};
 b.actors.push(actor);b.initiative.push(id);b.event('summon',owner,actor,undefined,'Combee answers Attack Order');return actor;
}
export function expireSummons(b:Battle){
 for(const a of b.actors)if(a.summon&&a.hp>0&&a.summon.expires<=b.tick){a.hp=0;a.deadAt=b.tick;a.action=undefined;a.moving=undefined;b.event('despawn',a,undefined,undefined,'Summon departed');}
}
