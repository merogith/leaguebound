import {cardFor,familyMap,tagsFor,title,type Unit} from '../data';
import {themeMembers} from './registry';
export const allianceIdentity:Record<string,[string,string,string]>={
 normal:['◯','#d1d1cb','Shake off drops'],fire:['♨','#ff9976','Rising damage'],water:['◈','#79ceff','Energy flow'],
 grass:['♧','#80e5a1','Regrowth'],electric:['ϟ','#ffe080','Start charged'],ice:['❄','#96ecfa','Sp. Def'],
 fighting:['✊︎','#ff9976','Block physical'],poison:['☣','#e7a4fd','First hit poisons'],ground:['▰','#edae74','Stand firm'],
 flying:['➶','#bbcdff','Fast steps'],psychic:['◉','#ff99c1','Sp. Atk'],bug:['✣','#c5dc68','Fight together'],
 rock:['◆','#ebcb85','Defense'],ghost:['☽','#c6a9ff','Break Sp. Def'],dragon:['♜','#9fa8ff','Late power'],
 dark:['◐','#c7b6ab','Critical hits'],steel:['⛨','#bbd3e1','Self shield'],fairy:['✦','#ffa3dd','Shorter status'],
 guardian:['⬡','#87d5eb','Shield a friend'],striker:['⚔','#ffb478','Attack faster'],fossil:['◒','#e9c48b','Low HP surge'],
 sound:['♫','#c1abff','Share energy'],artificial:['⚙','#82dddb','Item boost'],
};
export const allianceHelp:Record<string,string>={
 normal:'Negative stat stages last 20% / 35% less time.',fire:'+4% / +7% move damage every 5 seconds, up to 5 stacks.',water:'+1 / +2 energy every second.',grass:'Heal 2% / 4% max HP every 5 seconds.',electric:'+15 / +30 starting energy, below the signature threshold.',ice:'+10% / +18% Sp. Def.',fighting:'Take 8% / 14% less direct physical move damage.',poison:'Each member tries to poison on its first damaging repeat hit. Poison and toxic deal 10% / 20% more damage.',ground:'+8% / +14% Defense and Sp. Def after standing still for 2 seconds.',flying:'Move one tile in 0.35 / 0.30s, down from 0.40s.',psychic:'+8% / +14% Sp. Atk.',bug:'+8% / +14% repeat damage near a different allied Bug family.',rock:'+12% / +20% Defense.',ghost:'Each member’s first damaging non-Z signature hit lowers Sp. Def by one stage. Confusion and stat drops last 15% / 25% longer.',dragon:'Rank 3 or level 65 members gain 10% / 18% Attack and Sp. Atk.',dark:'+4 / +8 percentage points critical-hit chance.',steel:'Start with a shield worth 8% / 14% max HP for 6s.',fairy:'Major statuses last 20% / 35% less time.',guardian:'Shield each member and one adjacent ally for 8% / 14% max HP.',striker:'+10% / +20% Speed.',fossil:'At 2 / 4 / 6 families, once after surviving at one-third HP, gain 15% / 25% / 35% shield and 10% / 15% / 20% Attack and Sp. Atk for 6 seconds. Never revives.',sound:'Sound moves pulse 6 / 10 energy to nearby allies. Once per user every 3s. Gain at most 10 per 3s.',artificial:'Equipped members gain 5% / 8% opening shield for 6 seconds and 5% / 8% Attack and Sp. Atk for the battle.'
};
export function allianceTooltip(tag:string,units:Unit[],pool:string[]){
 const contributors=units.filter(u=>u.pos!==null&&tagsFor(u).includes(tag));
 const families=new Set(contributors.map(u=>u.family));
 const candidates=pool.filter(id=>!families.has(id)&&(themeMembers[tag]?.has(id)||familyMap[id].ranks.some(c=>c.types.includes(tag))||familyMap[id].tacticalRole.toLowerCase()===tag||(id==='eevee'&&['fire','water','electric'].includes(tag))));
 return `${allianceHelp[tag]}\nContributors: ${contributors.map(u=>title(cardFor(u).species)).join(', ')||'none'}.\nPossible next families: ${candidates.slice(0,8).map(title).join(', ')||'none in this pool'}. Distinct families count once; some candidates require evolution.`;
}
