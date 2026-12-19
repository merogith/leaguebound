import { readFile, writeFile, stat, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const manifest=JSON.parse(await readFile('public/assets/manifest.json','utf8'));
const baseUrl=process.env.LEAGUEBOUND_VERIFY_URL||'http://127.0.0.1:4173';
const build=JSON.parse(await readFile('dist/build-info.json','utf8'));
assert.equal(build.engineRevision,JSON.parse(await readFile('src/content/engine-revision.json','utf8')).engineHash);
assert.equal(build.version,JSON.parse(await readFile('package.json','utf8')).version);
for(const [file,sha256] of Object.entries(build.files))assert.equal(createHash('sha256').update(await readFile(`dist/${file}`)).digest('hex'),sha256,file);
const servedBuild=await fetch(`${baseUrl}/build-info.json`).then(response=>response.json());assert.deepEqual(servedBuild,build);
const health=await fetch(`${baseUrl}/health`).then(response=>response.json());assert.equal(health.version,build.version);
const entries=[...Object.values(manifest.models),...Object.values(manifest.portraits)];
let bytes=0;
for(const entry of entries){
  const file=await readFile(`dist${entry.url}`);
  assert.equal(file.byteLength,entry.bytes,entry.url);
  assert.equal(createHash('sha256').update(file).digest('hex'),entry.sha256,entry.url);
  const response=await fetch(`${baseUrl}${entry.url}`,{method:'HEAD'});
  assert.equal(response.status,200,entry.url);
  assert.equal(Number(response.headers.get('content-length')),entry.bytes,entry.url);
  bytes+=entry.bytes;
}
const scripts=(await readdir('dist/assets')).filter(name=>name.endsWith('.js'));
for(const name of scripts){const response=await fetch(`${baseUrl}/assets/${name}`);assert.equal(response.status,200);assert.ok(response.headers.get('content-type').includes('javascript'));}
const decoder=await fetch(`${baseUrl}/assets/draco/draco_decoder.wasm`,{method:'HEAD'});assert.equal(decoder.headers.get('content-type'),'application/wasm');
for(const file of ['index.html','qa.html','assets/fonts/manifest.json','assets/licenses/three-MIT.txt','assets/licenses/Apache-2.0.txt'])assert.ok((await stat(`dist/${file}`)).size>0,file);
assert.equal((await fetch(`${baseUrl}/package.json`)).status,404);
assert.equal((await fetch(`${baseUrl}/%2e%2e%5cpackage.json`)).status,403);
assert.equal((await fetch(`${baseUrl}/`,{method:'POST'})).status,405);
const initialModels=['wartortle','pikachu','snorlax'].reduce((sum,name)=>sum+manifest.models[name].bytes,0);
const result={checkedAt:new Date().toISOString(),version:build.version,engineRevision:build.engineRevision,buildFilesVerified:Object.keys(build.files).length,models:Object.keys(manifest.models).length,portraits:Object.keys(manifest.portraits).length,verifiedAssetBytes:bytes,sha256:'all match pinned manifest',http:'all assets served with expected lengths',scripts,wasmMime:'application/wasm',sourceFilesExposed:false,pathTraversalBlocked:true,postRejected:true,initialThreeModelBytes:initialModels};
await writeFile(process.argv[2]||'docs/validation/package-report.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
