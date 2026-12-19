// League adapters. These never change canonical Pokémon stats or the fixed 20 Hz clock.
export const overtimeTick=500;
export const standardTimeoutTick=1100;
export function overtimeDamage(tick:number,expanded:boolean){
 if(tick<overtimeTick)return 1;
 return expanded?1.5*1.12**Math.floor((tick-overtimeTick)/20):1.5;
}
export function overtimeRecovery(tick:number,expanded:boolean){
 if(tick<overtimeTick)return 1;
 return expanded?Math.max(.1,.5*.9**Math.floor((tick-overtimeTick)/20)):.5;
}
export function playbackSpeed(tick:number,requested:number,expanded:boolean){
 return expanded&&tick>=overtimeTick?Math.max(4,requested):requested;
}
