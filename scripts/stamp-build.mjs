import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {brotliCompressSync,constants} from 'node:zlib';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url)),dist=path.join(root,'dist');
const originals=['index.html','qa.html','assets/manifest.json',...readdirSync(path.join(dist,'assets')).filter(name=>/\.(js|css)$/.test(name)).map(name=>`assets/${name}`)].sort();
if(!process.argv.includes('--check'))for(const file of originals)writeFileSync(path.join(dist,file+'.br'),brotliCompressSync(readFileSync(path.join(dist,file)),{params:{[constants.BROTLI_PARAM_QUALITY]:5}}));
const files=originals.flatMap(file=>[file,file+'.br']);
const metadata={schema:1,app:'leaguebound',version:JSON.parse(readFileSync(path.join(root,'package.json'),'utf8')).version,engineRevision:JSON.parse(readFileSync(path.join(root,'src/content/engine-revision.json'),'utf8')).engineHash,files:Object.fromEntries(files.map(file=>[file,createHash('sha256').update(readFileSync(path.join(dist,file))).digest('hex')]))};
const target=path.join(dist,'build-info.json');
if(process.argv.includes('--check')){
 const saved=JSON.parse(readFileSync(target,'utf8'));
 if(JSON.stringify(saved)!==JSON.stringify(metadata))throw Error('The built files or engine stamp disagree with build-info.json. Rebuild before verification.');
}else writeFileSync(target,JSON.stringify(metadata,null,2)+'\n');
console.log(`Build verified: ${metadata.version} / ${metadata.engineRevision.slice(0,12)} / ${files.length} entries`);
