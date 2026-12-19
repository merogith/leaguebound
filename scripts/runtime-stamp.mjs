import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const files=['src/data.ts','src/battle.ts','src/match.ts','src/league-job.ts','src/journey/campaign.ts','src/content/registry.ts','src/content/national-data.json','src/preparation/formation.ts'];
for(const dir of ['src/combat','src/league'])for(const file of readdirSync(path.join(root,dir)))if(file.endsWith('.ts'))files.push(`${dir}/${file}`);
const hashes=Object.fromEntries(files.sort().map(file=>[file,createHash('sha256').update(readFileSync(path.join(root,file))).digest('hex')]));
const result={schema:1,engineHash:createHash('sha256').update(JSON.stringify(hashes)).digest('hex'),files:hashes};
const output=path.join(root,'src/content/engine-revision.json');
if(process.argv.includes('--check')){
 const old=JSON.parse(readFileSync(output,'utf8'));if(old.engineHash!==result.engineHash)throw Error('Engine stamp is stale. Run node scripts/runtime-stamp.mjs before verification/build.');
}else writeFileSync(output,JSON.stringify(result,null,2)+'\n');
console.log(`Engine revision ${result.engineHash.slice(0,12)}`);
