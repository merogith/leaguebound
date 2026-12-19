import {build} from 'vite';
import {readFileSync,readdirSync,unlinkSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Optional fast local rebuild. Full `pnpm build` still copies every public asset.
const root=fileURLToPath(new URL('../',import.meta.url));
if(!process.argv.includes('--reuse-assets'))throw Error('Use --reuse-assets only with an existing verified dist/assets copy.');
if(!readFileSync(path.join(root,'public/assets/manifest.json')).equals(readFileSync(path.join(root,'dist/assets/manifest.json'))))throw Error('Media manifests differ. Run the full pnpm build.');
const stamp=spawnSync(process.execPath,['scripts/runtime-stamp.mjs','--check'],{cwd:root,stdio:'inherit',windowsHide:true});
if(stamp.status!==0)throw Error('Refresh and verify the engine stamp before rebuilding.');
const result=await build({build:{emptyOutDir:false,copyPublicDir:false}});
const outputs=Array.isArray(result)?result:[result],keep=new Set(outputs.flatMap(r=>r.output.map(file=>file.fileName)));
const assets=path.join(root,'dist/assets');
for(const file of readdirSync(assets)){
 if(!/\.(js|css)(\.br)?$/.test(file))continue;
 const original=file.replace(/\.br$/,'');
 if(!keep.has(`assets/${original}`))unlinkSync(path.join(assets,file));
}
await import('./stamp-build.mjs');
