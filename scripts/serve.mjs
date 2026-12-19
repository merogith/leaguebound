import http from 'node:http';
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFile } from 'node:child_process';

const root=fileURLToPath(new URL('../dist/',import.meta.url));
const packageFile=fileURLToPath(new URL('../package.json',import.meta.url));
const version=existsSync(packageFile)?JSON.parse(readFileSync(packageFile,'utf8')).version:'local-build';
const portArg=process.argv.indexOf('--port');
const port=portArg<0?4173:Number(process.argv[portArg+1]);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a port between 1024 and 65535.');
if(!existsSync(path.join(root,'index.html')))throw Error('The production build is missing. Run pnpm build first.');
const url=`http://127.0.0.1:${port}/`;
const shouldOpen=process.argv.includes('--open');
function openBrowser(){
  if(!shouldOpen)return;
  const command=process.platform==='win32'?'cmd.exe':process.platform==='darwin'?'open':'xdg-open';
  const args=process.platform==='win32'?['/c','start','',url]:[url];
  execFile(command,args,{windowsHide:true},error=>{if(error)console.log(`Open ${url} in your browser.`);});
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.glb':'model/gltf-binary','.wasm':'application/wasm','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
  try{
    const pathname=decodeURIComponent(new URL(req.url||'/',url).pathname);
    if(pathname==='/health'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({app:'leaguebound',version}));return;}
    const target=path.resolve(root,`.${pathname==='/'?'/index.html':pathname}`);
    if(!target.startsWith(path.resolve(root)+path.sep)||pathname.includes('\0')){res.writeHead(403);res.end();return;}
    let info=await stat(target);if(!info.isFile())throw Error('Not a file');
    const compressible=/\.(js|css|html|json)$/.test(target);
    let served=target,encoding='';
    if(compressible){
      res.setHeader('Vary','Accept-Encoding');
      const accepted=String(req.headers['accept-encoding']||'').split(',').map(part=>{const [name,...params]=part.trim().toLowerCase().split(';');const q=params.find(p=>p.trim().startsWith('q='));return {name,q:q?Number(q.trim().slice(2)):1};});
      const quality=accepted.find(a=>a.name==='br')?.q??accepted.find(a=>a.name==='*')?.q??0;
      if(quality>0&&existsSync(target+'.br')){served=target+'.br';info=await stat(served);encoding='br';res.setHeader('Content-Encoding',encoding);}
    }
    res.setHeader('Content-Type',mime[path.extname(target)]||'application/octet-stream');
    const etag=`W/"${info.size.toString(16)}-${Math.trunc(info.mtimeMs).toString(16)}-${encoding||'identity'}"`;
    res.setHeader('ETag',etag);
    res.setHeader('Cache-Control',/\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.(js|css)$/.test(pathname)?'public, max-age=31536000, immutable':'no-cache');
    if(String(req.headers['if-none-match']||'').split(',').map(s=>s.trim()).includes(etag)||req.headers['if-none-match']==='*'){res.writeHead(304);res.end();return;}
    res.setHeader('Content-Length',info.size);
    res.writeHead(200);
    if(req.method==='HEAD')res.end();else createReadStream(served).on('error',()=>res.destroy()).pipe(res);
  }catch{res.writeHead(404);res.end('File not found.');}
});
server.on('error',async error=>{
  if(error.code==='EADDRINUSE'){
    try{const response=await fetch(`${url}health`,{signal:AbortSignal.timeout(1500)});const data=await response.json();if(data.app==='leaguebound'){console.log(`Leaguebound is already running: ${url}`);openBrowser();return;}}catch{}
    console.error(`Port ${port} is occupied. Close the other app or run: node scripts/serve.mjs --port ${port+1} --open`);
  }else console.error(error.message);
  process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>{console.log(`Leaguebound is ready: ${url}\nKeep this window open while playing. Press Ctrl+C or close it to stop.\nSaves stay in this browser at this address. Assets and audio work offline.`);openBrowser();});
