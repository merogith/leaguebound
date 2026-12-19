import {cardFor,moveMap,title,type Unit} from '../data';
import {abilityDescriptions,megaOptions} from '../content/registry';

export function megaName(form:string){
 const [species,variant]=form.split('-mega');
 return 'Mega '+title(species)+(variant?' '+variant.slice(1).toUpperCase():'');
}

export function megaPreview(unit:Unit,form:string){
 const base=cardFor(unit,'expansion-lab');
 if(!megaOptions(base.species).includes(form))return '';
 const card=cardFor(unit,'expansion-lab',form);
 const contact=[card.repeatMove,card.signatureMove].filter(id=>moveMap[id].contact).length;
 const ability=card.ability==='tough-claws'?contact+' of 2 moves make contact'+(contact?'.':' — no bonus.'):abilityDescriptions[card.ability]||'';
 return megaName(form)+' · '+title(card.ability)+' · '+ability+' Sp. Atk '+base.battleStats.specialAttack+' → '+card.battleStats.specialAttack+'.';
}
