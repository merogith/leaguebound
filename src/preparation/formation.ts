import type {Unit} from '../data';

// Stable reserve locations; legacy saves receive the first available slots.
export function reserveSlots(units:Unit[]):(Unit|undefined)[]{
 const slots:(Unit|undefined)[]=Array(8).fill(undefined),pending:Unit[]=[];
 for(const unit of units.filter(u=>u.pos===null)){
  if(Number.isInteger(unit.benchSlot)&&unit.benchSlot!>=0&&unit.benchSlot!<8&&!slots[unit.benchSlot!])slots[unit.benchSlot!]=unit;
  else pending.push(unit);
 }
 for(const unit of pending){const index=slots.findIndex(u=>!u);if(index>=0)slots[index]=unit;}
 return slots;
}
