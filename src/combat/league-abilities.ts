import type {Actor,Battle} from '../battle';
import {distance,type Move} from '../data';
import {changeStage,ignoresAbilities} from './expanded-rules';

// League translations of abilities whose usual resource or action is absent.
// No ability changes persistent inventory, gold or the underlying form.
export function openingTrap(b:Battle,a:Actor){
 const target=b.actors.filter(t=>t.hp>0&&t.team!==a.team&&!t.card.types.includes('ghost')&&t.card.ability!=='run-away'&&!t.rootUntil)
  .sort((x,y)=>distance(a.pos!,x.pos!)-distance(a.pos!,y.pos!)||x.id-y.id)[0];
 if(target){target.rootUntil=40;b.event('ability',a,target,undefined,'Shadow Tag');}
}
export function honeyTarget(b:Battle,a:Actor){
 return b.actors.filter(t=>t.team===a.team&&t!==a&&t.hp>0&&t.hp<t.maxHp&&distance(a.pos!,t.pos!)<=2)
  .sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp||x.id-y.id)[0];
}
export function onDefenderHit(b:Battle,a:Actor,target:Actor,m:Move){
 if(!target.expanded||a.hp<=0||ignoresAbilities(a))return;
 if(target.card.ability==='pressure'){
  const history=target.pressureAt??={};
  if((history[a.id]??-20)<=b.tick){
   history[a.id]=b.tick;
   const loss=Math.min(a.energy,5);a.energy-=loss;
   if(loss)b.event('ability',target,a,loss,'Pressure');
  }
 }
 if(target.card.ability==='cute-charm'&&m.contact&&!target.charmUsed&&a.card.ability!=='oblivious'){
  target.charmUsed=true;changeStage(b,target,a,'attack',-1);b.event('ability',target,a,undefined,'Cute Charm');
 }
}
