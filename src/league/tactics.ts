import {familyMap,moveMap,type Card} from '../data';
import {speciesFamilies} from '../content/registry';

// Advice describes a loadout. Guardian and Striker remain separate alliance tags.
const support=new Set(['healer','flower-veil','battery','power-spot','sweet-veil','honey-gather','victory-star','armor-tail']);
const control=new Set(['spore','will-o-wisp','leech-seed','electroweb','nuzzle','infestation','icy-wind','spirit-shackle']);
export function tactics(card:Card,family=speciesFamilies[card.species]){
 const repeat=moveMap[card.repeatMove],signature=moveMap[card.signatureMove];
 const range=repeat.range||1,melee=range===1;
 const moves=[repeat,signature],attacks=moves.filter(m=>m.reference.category!=='status'&&!m.effects?.summon);
 const physical=attacks.some(m=>m.reference.category==='physical'),special=attacks.some(m=>m.reference.category==='special');
 const channel=physical&&special?'Mixed':physical?'Physical':'Special';
 const setup=['weather','terrain','ally-field'].includes(signature.shape)||support.has(card.ability)||!!signature.effects?.summon;
 const disrupt=moves.some(m=>control.has(m.canonicalName||m.id));
 const {hp,defense,specialDefense}=card.baseStats;
 const durable=familyMap[family]?.tacticalRole==='Guardian'||(hp+defense+specialDefense>=270&&hp>=65&&Math.max(defense,specialDefense)>=Math.max(card.baseStats.attack,card.baseStats.specialAttack))||repeat.variable==='reflection';
 const job=setup?'Support':durable?'Tank':disrupt?'Control':'DPS';
 const front=durable||melee;
 const position=front?'Front':range===2?'Middle':'Back';
 const reach=melee?'Melee':'Ranged';
 const note=repeat.variable==='reflection'?'Reflects recent hits. Put it in reach of attackers.':
  signature.shape==='weather'||signature.shape==='terrain'?'Choose allies that benefit from this field.':
  setup?'Protect this partner to support the team.':
  signature.shape==='self-diamond'?'Get close to hit several foes.':
  (signature.range||0)>0&&signature.range!<range?'Closes in when the signature is ready.':
  disrupt?'Disrupt enemies before they can attack.':
  durable?'Draw hits away from fragile allies.':melee?'Flank beside a tank.':'Keep a tank between it and the enemy.';
 return {job,range,reach,channel,position,front,note} as const;
}
