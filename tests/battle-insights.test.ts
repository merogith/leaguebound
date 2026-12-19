import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle';
import {exactUnit} from '../src/league/encounters';
import {battleInsights} from '../src/presentation/battle-insights';

test('Battle insights report actual Water matchup damage without changing the replay',()=>{
 const result=new Battle({seed:'insights',id:'water',preset:'expansion-lab',teams:[[exactUnit('squirtle',50,1,35)],[exactUnit('geodude',50,2,27)]]}).run();
 const before=JSON.stringify(result),report=battleInsights(result);
 assert.ok(report.matchups.some(m=>m.own&&m.type==='water'&&m.factor===4&&m.damage>0));
 assert.equal(JSON.stringify(result),before);
});
test('Battle insights distinguish type immunity and side-owned Mega activation',()=>{
 const committed=new Battle({seed:'insights',id:'immunity',preset:'expansion-lab',teams:[[exactUnit('pikachu',50,1,35)],[exactUnit('geodude',50,2,27)]]});
 // A committed move can meet an immune target; ordinary targeting avoids it.
 committed.actors[0].action={move:'thunderbolt',target:2,center:27,serial:1,release:1};committed.step();const immune=committed.run();
 assert.ok(battleInsights(immune).immune.some(s=>s.includes('Type immunity')));
 assert.ok(battleInsights(immune).coverage?.some(s=>s.includes('Pikachu')&&s.includes('Geodude')),'The report must explain an opening type-coverage gap even when AI avoids the immune target.');
 const mega=new Battle({seed:'insights',id:'mega',preset:'expansion-lab',teams:[[exactUnit('charizard',50,1,35)],[exactUnit('snorlax',50,2,27)]],powers:[{kind:'mega',unitId:1,formId:'charizard-mega-x'}]}).run();
 assert.equal(battleInsights(mega).powers.length,1);assert.equal(battleInsights(mega,1).powers.length,0);
});
