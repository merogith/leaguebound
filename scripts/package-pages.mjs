import {build} from 'vite';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../',import.meta.url));
process.chdir(root);
const json=p=>JSON.parse(readFileSync(p,'utf8'));
const digest=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const check=spawnSync(process.execPath,['scripts/runtime-stamp.mjs','--check'],{stdio:'inherit',windowsHide:true});
assert.equal(check.status,0);
const stage=path.resolve('output/playwright');
mkdirSync(stage,{recursive:true});
const parent=mkdtempSync(path.join(stage,'pages-'));
const site=path.join(parent,'leaguebound');
const assets=path.join(site,'assets');
const manifest=json('public/assets/manifest.json');

// Pages can be mounted in any project directory. Keep the local game's
// stamped engine unchanged. Vite rewrites the worker and CSS paths.
await build({
 base:'./',
 plugins:[{
  name:'leaguebound-pages-media',
  enforce:'pre',
  transform(code,id){
   if(!/\/src\/(arena|data)\.ts$/.test(id))return;
   return code.replaceAll('/assets/portraits/','./assets/portraits/')
              .replaceAll('/assets/pokemon/','./assets/pokemon/')
              .replaceAll('/assets/draco/','./assets/draco/');
  }
 }],
 build:{outDir:site,emptyOutDir:false,copyPublicDir:false,rollupOptions:{input:path.resolve('index.html')}}
});
assert.ok(existsSync(path.join(site,'index.html')));
assert.ok(!existsSync(path.join(site,'qa.html')));
for(const name of ['licenses','fonts','draco','credits.md']){
 cpSync(path.join('public/assets',name),path.join(assets,name),{recursive:true});
}
for(const [kind,folder,ext] of [['models','pokemon','glb'],['portraits','portraits','png']]){
 mkdirSync(path.join(assets,folder),{recursive:true});
 for(const entry of Object.values(manifest[kind])){
  const relative=entry.url.replace(/^\//,'');
  assert.match(relative,new RegExp('^assets/'+folder+'/[a-zA-Z0-9_-]+[.]'+ext+'$'));
  const dest=path.join(site,relative);
  cpSync(path.join('public',relative),dest);
  assert.equal(digest(dest),entry.sha256,relative);
  entry.url='./'+relative;
 }
}
writeFileSync(path.join(assets,'manifest.json'),JSON.stringify(manifest)+'\n');
writeFileSync(path.join(site,'.nojekyll'),'');
const files={};
for(const name of ['index.html','assets/manifest.json',...readdirSync(assets).filter(s=>/\.(js|css)$/.test(s)).map(s=>'assets/'+s)]){
 const file=path.join(site,name);
 if(name!=='assets/manifest.json')assert.doesNotMatch(readFileSync(file,'utf8'),/["'`(]\/assets\//,name);
 files[name]=digest(file);
}
const metadata={schema:1,app:'leaguebound',version:json('package.json').version,engineRevision:json('src/content/engine-revision.json').engineHash,files};
writeFileSync(path.join(site,'build-info.json'),JSON.stringify(metadata,null,2)+'\n');
console.log('Verified Pages site '+site);
