import test from 'node:test';
import assert from 'node:assert/strict';
import {cardFor,tagsFor,familyMap} from '../src/data';
import {playableSpecies,themeMembers} from '../src/content/registry';
import {exactUnit} from '../src/league/encounters';

test('Lightweight alliance metadata agrees with resolved cards for every ordinary exact species',()=>{
 for(const species of playableSpecies){
  if(species.includes('-mega')||species==='aegislash-blade')continue;
  const unit=exactUnit(species,50,1,35),card=cardFor(unit),role=familyMap[unit.family]?.tacticalRole?.toLowerCase();
  assert.deepEqual(tagsFor(unit),[...card.types,...(role==='guardian'||role==='striker'?[role]:[]),...Object.keys(themeMembers).filter(t=>themeMembers[t].has(unit.family))],species);
  card.types.push('test-only');card.battleStats.hp=1;
  assert.equal(cardFor(unit).types.includes('test-only'),false,'Resolved cards must remain independently mutable.');
  assert.notEqual(cardFor(unit).battleStats.hp,1);
 }
});
