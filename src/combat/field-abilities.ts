import type {Actor,Battle} from '../battle';
import type {Stats} from '../data';

const ruins:Record<string,keyof Stats>={
 'tablets-of-ruin':'attack','sword-of-ruin':'defense',
 'vessel-of-ruin':'specialAttack','beads-of-ruin':'specialDefense'
};
const shared=new Set([...Object.keys(ruins),'flower-veil','fairy-aura','dark-aura','aura-break','plus','minus','battery','power-spot','hadron-engine','armor-tail','sweet-veil','victory-star']);
export const hasFieldAbilities=(actors:Actor[])=>actors.some(a=>shared.has(a.card.ability));
export type FieldModifiers={
 flower?:boolean;dark?:boolean;fairy?:boolean;reverse?:boolean;charged?:boolean;battery?:boolean;powerSpot?:boolean;accuracy?:boolean;electric?:boolean;
 priorityGuard?:boolean;sleepGuard?:boolean;ruins?:Partial<Record<keyof Stats,boolean>>;
};

// Stage-free modifiers. Recompute from the living sources, so copies never stack.
export function updateFields(b:Battle){
 const sources=b.actors.filter(a=>a.hp>0&&shared.has(a.card.ability));
 for(const a of b.actors){
  if(a.hp<=0)continue;
  const field:FieldModifiers={};
  a.field=field;
  for(const other of sources){
   const ability=other.card.ability,stat=ruins[ability];
   if(stat&&a.card.ability!==ability)(field.ruins??={})[stat]=true;
   if(ability==='dark-aura')field.dark=true;
   if(ability==='fairy-aura')field.fairy=true;
   if(ability==='aura-break')field.reverse=true;
   if(other.team!==a.team)continue;
   if(ability==='flower-veil')field.flower=true;
   if(ability==='armor-tail')field.priorityGuard=true;
   if(ability==='sweet-veil')field.sleepGuard=true;
   if(ability==='victory-star')field.accuracy=true;
   if(ability==='hadron-engine'&&a===other&&b.terrain==='electric')field.electric=true;
   if(a===other)continue;
   if(ability==='battery')field.battery=true;
   if(ability==='power-spot')field.powerSpot=true;
   if((ability==='plus'||ability==='minus')&&['plus','minus'].includes(a.card.ability))field.charged=true;
  }
 }
}
