import * as T from 'three';
import { GLTFLoader, type GLTF, type GLTFParser } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSupplementalClips } from './generated-animations';
import { fossilMotion } from './expansion-animations';
import { colors, moveMap, title } from './data';
import type { BattleEvent, ViewActor } from './battle';

type Visual={root:T.Group;model?:T.Object3D;mixer?:T.AnimationMixer;actions:Map<string,T.AnimationAction>;current:string;until:number;label:HTMLButtonElement;data:ViewActor;ring:T.Mesh;generation:number;attackTarget?:number;heading?:number;faceUntil?:number;lunge?:{direction:T.Vector3;start:number;end:number}};
type Effect={object:T.Object3D;expires:number;start:number;kind:string;from:T.Vector3;to:T.Vector3};
// These models already contain their image bytes. Re-fetching each embedded
// texture through a temporary blob URL eventually fails in a long-lived tab.
// Preserve GLTFLoader's sampler, mapping and color-space handling.
function embeddedImages(parser:GLTFParser){
  const fallback=parser.loadImageSource.bind(parser);
  const loaded=new Map<number,Promise<T.Texture>>();
  let failed=false;
  parser.loadImageSource=(index,loader)=>{
    const source=parser.json.images[index];
    if(source.bufferView===undefined||!(loader instanceof T.ImageBitmapLoader)||typeof createImageBitmap!=='function')return fallback(index,loader);
    const cached=loaded.get(index);
    if(cached)return cached.then(texture=>texture.clone());
    const pending=parser.getDependency('bufferView',source.bufferView).then(async(bytes:ArrayBuffer)=>{
      const blob=new Blob([bytes],{type:source.mimeType});
      const bitmap=await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'});
      const texture=new T.Texture(bitmap);
      texture.needsUpdate=true;
      texture.userData={...source.extras,mimeType:source.mimeType};
      return texture;
    }).catch((error:unknown)=>{failed=true;throw error;});
    loaded.set(index,pending);
    return pending;
  };
  return {name:'LeagueboundEmbeddedImages',async afterRoot(gltf:GLTF){
    // GLTFLoader normally accepts null textures. Keep a failed decode out of the model cache.
    if(failed){disposeResources(gltf.scenes);throw Error('Unable to decode an embedded model texture.');}
  }};
}
export class Arena {
  scene=new T.Scene();camera=new T.OrthographicCamera();renderer:T.WebGLRenderer;loader=new GLTFLoader();draco=new DRACOLoader();raycaster=new T.Raycaster();pointer=new T.Vector2();
  actors=new Map<number,Visual>();templates=new Map<string,Promise<GLTF>>();cache=new Map<string,GLTF>();effects:Effect[]=[];tiles:T.Mesh[]=[];labels:HTMLDivElement;selected?:number;tick=0;clock=0;last=0;raf=0;destroyed=false;frameTimes:number[]=[];loaded=0;loading=new Set<string>();errors=new Set<string>();low=false;reduced=false;paused=false;suspended=false;
  resize:ResizeObserver;hover:T.Mesh;selectRing:T.Mesh;hemi:T.HemisphereLight;sun:T.DirectionalLight;
  private cacheUsed=new Map<string,number>();private cacheSerial=0;private preloaded=new Set<string>();
  private drag?:{id:number;x:number;y:number};
  canMove=false;
  playbackRate=0;
  private syncedAt=0;
  readonly cacheModelBudget=24;readonly cacheBufferBudget=128*1024*1024;
  constructor(public host:HTMLElement,public onPick:(unit?:number,tile?:number)=>void,public onStatus:(status:string)=>void,public onMove?:(unit:number,tile:number)=>void,public onSell?:(unit:number)=>void) {
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.0;
    host.append(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','Three dimensional Pokémon arena. Use the Formation panel for keyboard placement.');
    this.labels=document.createElement('div');this.labels.className='arena-labels';host.append(this.labels);
    this.scene.background=new T.Color('#182735');this.scene.fog=new T.Fog('#182735',26,55);
    this.hemi=new T.HemisphereLight('#bee7ff','#65746a',1.5);this.scene.add(this.hemi);
    this.sun=new T.DirectionalLight('#fff2d4',2.0);this.sun.position.set(-5,12,7);this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);Object.assign(this.sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:0.5,far:40});this.sun.shadow.normalBias=0.05;this.scene.add(this.sun);
    const rim=new T.DirectionalLight('#81c9ff',2);rim.position.set(5,5,-8);this.scene.add(rim);
    this.camera.position.set(1.8,13,16);this.camera.lookAt(0,0,0.7);this.camera.near=0.1;this.camera.far=80;
    this.draco.setDecoderPath('/assets/draco/');this.loader.setDRACOLoader(this.draco).register(embeddedImages);
    this.buildWorld();this.batchWorld();
    this.hover=this.ring(0x65dce7,0.47,0.51);this.hover.visible=false;this.scene.add(this.hover);
    this.selectRing=this.ring(0xf4d48d,0.48,0.54);this.selectRing.visible=false;this.scene.add(this.selectRing);
    this.resize=new ResizeObserver(()=>this.fit());this.resize.observe(host);this.fit();
    this.renderer.domElement.style.touchAction='none';
    this.renderer.domElement.addEventListener('pointermove',this.point);this.renderer.domElement.addEventListener('pointerleave',()=>this.hover.visible=false);this.renderer.domElement.addEventListener('pointerdown',this.pointerDown);this.renderer.domElement.addEventListener('pointerup',this.click);this.renderer.domElement.addEventListener('pointercancel',this.cancelDrag);
    this.renderer.domElement.addEventListener('dragover',this.dragOver);this.renderer.domElement.addEventListener('drop',this.drop);
    this.raf=requestAnimationFrame(this.animate);
  }
  material(color:string|number,roughness=0.85){return new T.MeshStandardMaterial({color,roughness,metalness:0.05});}
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:string|number,shadow=true){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),this.material(color));mesh.position.set(x,y,z);mesh.castShadow=shadow;mesh.receiveShadow=true;this.scene.add(mesh);return mesh;}
  ring(color:number,inner:number,outer:number){const m=new T.Mesh(new T.RingGeometry(inner,outer,48),new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:0.8}));m.rotation.x=-Math.PI/2;m.position.y=0.05;return m;}
  tilePosition(pos:number){return new T.Vector3((pos%8-3.5)*1.12,0.04,(Math.floor(pos/8)-3.5)*1.12);}
  buildWorld(){
    this.box(0,-0.7,0,25,0.6,25,'#324b47');this.box(0,-0.29,0,9.9,0.6,9.9,'#4b5b61');this.box(0,-0.04,0,9.4,0.14,9.4,'#7a8787');
    for(let p=0;p<64;p++){const position=this.tilePosition(p);const shade=0.16+((p*17)%7)*0.003;const tile=this.box(position.x,0,position.z,1.10,0.06,1.10,new T.Color().setRGB(shade,shade+0.055,shade+0.045).getHex(),false);tile.userData.tile=p;this.tiles.push(tile);}
    // The court emblem and center line are painted floor markings, not a chess pattern.
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d')!;ctx.strokeStyle='rgba(207,216,195,.27)';ctx.lineWidth=16;ctx.beginPath();ctx.arc(256,256,215,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(42,256);ctx.lineTo(201,256);ctx.moveTo(311,256);ctx.lineTo(470,256);ctx.stroke();ctx.beginPath();ctx.arc(256,256,55,0,Math.PI*2);ctx.stroke();
    const emblem=new T.Mesh(new T.PlaneGeometry(4.9,4.9),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false}));emblem.rotation.x=-Math.PI/2;emblem.position.y=0.045;this.scene.add(emblem);
    for(const side of [-1,1]){
      this.box(side*4.75,0.14,0,0.32,0.65,9.8,'#526572');this.box(side*4.75,0.5,0,0.42,0.1,9.9,'#98a69c');
      for(let z=-4.8;z<=4.8;z+=2.4){this.box(side*4.75,0.65,z,0.6,1.4,0.6,'#5e7179');this.box(side*4.75,1.37,z,0.72,0.14,0.72,'#a4b2aa');
        const lamp=new T.Mesh(new T.SphereGeometry(0.12,10,8),new T.MeshBasicMaterial({color:'#ffe3a3'}));lamp.position.set(side*4.75,1.6,z);this.scene.add(lamp);
        if(Math.abs(z)<3){const light=new T.PointLight('#ffcf83',3,3,2);light.position.copy(lamp.position);this.scene.add(light);}
      }
      for(let z=-6;z<=6;z+=2.8){this.tree(side*(6.0+(z%2)*0.15),z,0.7+(Math.abs(z)%3)*0.12);}
      for(let z=-4;z<=4;z+=0.75){const bush=new T.Mesh(new T.IcosahedronGeometry(0.4,1),this.material('#386e5b'));bush.position.set(side*5.6,0.2,z);bush.scale.y=0.65;this.scene.add(bush);}
    }
    this.box(0,0.15,-4.85,9.8,0.65,0.35,'#526572');this.box(0,0.54,-4.85,9.9,0.14,0.5,'#a4b2aa');
    this.box(0,1.15,-7.5,7.7,3,1.3,'#405868');this.box(0,2.8,-7.4,8.3,0.24,1.8,'#657b89');
    for(const x of [-3.4,-1.9,1.9,3.4]){this.box(x,1.2,-6.74,0.3,3.4,0.32,'#7c9094');this.box(x,3,-6.74,0.6,0.18,0.6,'#b4b6a4');}
    for(const x of [-2.7,2.7]){this.box(x,1.85,-6.68,0.8,1.6,0.04,'#365975');const medallion=this.ring(0xd5b77b,0.18,0.23);medallion.rotation.x=0;medallion.position.set(x,1.9,-6.63);this.scene.add(medallion);}
    this.box(0,1,-6.7,1.4,2.1,0.1,'#253e4e');
    this.box(0,-0.08,5.7,10.2,0.35,1.3,'#46585f');
    for(let i=0;i<8;i++){const x=(i-3.5)*1.12;const pedestal=new T.Mesh(new T.CylinderGeometry(0.46,0.5,0.12,24),this.material('#87948d'));pedestal.position.set(x,0.12,5.7);pedestal.receiveShadow=true;this.scene.add(pedestal);}
    for(let i=0;i<4;i++)this.box(0,-0.15-i*0.12,6.4+i*0.25,10.4+i*0.2,0.15,0.3,'#677b7e');
  }
  tree(x:number,z:number,scale:number){const trunk=new T.Mesh(new T.CylinderGeometry(0.12,0.18,1.8*scale,6),this.material('#5f5547'));trunk.position.set(x,0.4,z);this.scene.add(trunk);for(let i=0;i<3;i++){const leaves=new T.Mesh(new T.IcosahedronGeometry((1.2-i*0.15)*scale,1),this.material(i%2?'#376657':'#315b50'));leaves.position.set(x,1.2+i*0.6,z);leaves.scale.y=0.8;leaves.castShadow=true;this.scene.add(leaves);}}
  batchWorld(){
    this.scene.updateMatrixWorld(true);const groups=new Map<string,T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]>();
    for(const child of [...this.scene.children])if(child instanceof T.Mesh&&child.material instanceof T.MeshStandardMaterial){const key=`${child.material.color.getHex()}|${child.castShadow}|${child.receiveShadow}`;const list=groups.get(key)||[];list.push(child);groups.set(key,list);}
    for(const list of groups.values()){
      const inputs=list.map(mesh=>{let geometry=mesh.geometry.clone();if(geometry.index){const source=geometry;geometry=geometry.toNonIndexed();source.dispose();}return geometry.applyMatrix4(mesh.matrixWorld);});
      const merged=mergeGeometries(inputs);inputs.forEach(g=>g.dispose());if(!merged)continue;
      const batch=new T.Mesh(merged,list[0].material.clone());batch.castShadow=list[0].castShadow;batch.receiveShadow=list[0].receiveShadow;this.scene.add(batch);
      for(const mesh of list){this.scene.remove(mesh);if(!this.tiles.includes(mesh)){mesh.geometry.dispose();mesh.material.dispose();}}
    }
  }
  fit(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;const aspect=w/h;const half=Math.max(5.4,6.9/aspect);this.camera.left=-half*aspect;this.camera.right=half*aspect;this.camera.top=half;this.camera.bottom=-half;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h);}
  point=(event:{clientX:number;clientY:number})=>{const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);this.raycaster.setFromCamera(this.pointer,this.camera);const hit=this.raycaster.intersectObjects(this.tiles)[0];this.hover.visible=!!hit&&this.selected!==undefined&&this.canMove;if(hit){this.hover.position.copy(this.tilePosition(hit.object.userData.tile));this.hover.position.y=0.06;}};
  pointerDown=(event:PointerEvent)=>{if(!this.canMove||event.button!==0)return;this.point(event);const actor=this.raycaster.intersectObjects([...this.actors.values()].map(v=>v.root),true).find(h=>h.object.userData.unit!==undefined);const id=actor?.object.userData.unit;if(id!==undefined&&this.actors.get(id)?.data.team===0){this.drag={id,x:event.clientX,y:event.clientY};this.renderer.domElement.setPointerCapture(event.pointerId);this.onPick(id);}};
  cancelDrag=()=>{this.drag=undefined;};
  click=(event:PointerEvent)=>{this.point(event);const drag=this.drag;this.drag=undefined;if(drag&&this.canMove&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>6){const dest=document.elementFromPoint(event.clientX,event.clientY);if(dest?.closest("[data-sell-target]")){this.onSell?.(drag.id);return;}const reserve=dest?.closest<HTMLElement>('[data-reserve-slot]');if(reserve){this.onMove?.(drag.id,64+Number(reserve.dataset.reserveSlot));return;}const tile=this.raycaster.intersectObjects(this.tiles)[0]?.object.userData.tile;if(tile!==undefined)this.onMove?.(drag.id,tile);return;}const hits=this.raycaster.intersectObjects([...this.actors.values()].map(v=>v.root),true);const actor=hits.find(h=>h.object.userData.unit!==undefined);if(actor)this.onPick(actor.object.userData.unit);else{const hit=this.raycaster.intersectObjects(this.tiles)[0];if(hit)this.onPick(undefined,hit.object.userData.tile);}};
  dragOver=(event:DragEvent)=>{if(!event.dataTransfer?.types.includes('application/x-leaguebound-unit'))return;event.preventDefault();this.point(event);};
  drop=(event:DragEvent)=>{event.preventDefault();const raw=event.dataTransfer?.getData('application/x-leaguebound-unit');if(!raw||!Number.isSafeInteger(Number(raw)))return;this.point(event);const tile=this.raycaster.intersectObjects(this.tiles)[0]?.object.userData.tile;if(tile!==undefined)this.onMove?.(Number(raw),tile);};
  async model(species:string){
    this.cacheUsed.set(species,++this.cacheSerial);
    let request=this.templates.get(species);if(request)return request;
    this.loading.add(species);this.errors.delete(species);this.report();request=this.loader.loadAsync(`/assets/pokemon/${species}.glb`).then(gltf=>{this.loading.delete(species);if(this.destroyed){disposeResources([gltf.scene]);return gltf;}this.loaded++;this.cache.set(species,gltf);this.report();return gltf;}).catch(error=>{this.loading.delete(species);this.templates.delete(species);if(!this.destroyed){this.errors.add(species);this.report();}throw error;});this.templates.set(species,request);return request;
  }
  async preloadModels(species:string[]){this.preloaded=new Set(species);try{await Promise.all(species.map(s=>this.model(s)));}catch(error){this.preloaded.clear();this.trimCache();throw error;}}
  private bufferBytes(g:GLTF):number{return (g.parser.json.buffers||[]).reduce((sum:number,b:{byteLength:number})=>sum+b.byteLength,0);}
  trimCache(){
    const pinned=new Set([...this.actors.values()].map(a=>a.data.species));this.preloaded.forEach(s=>pinned.add(s));this.loading.forEach(s=>pinned.add(s));
    let bytes=[...this.cache.values()].reduce((n,g)=>n+this.bufferBytes(g),0);
    const candidates=[...this.cache.keys()].filter(s=>!pinned.has(s)).sort((a,b)=>(this.cacheUsed.get(a)||0)-(this.cacheUsed.get(b)||0));
    for(const species of candidates){if(this.cache.size<=this.cacheModelBudget&&bytes<=this.cacheBufferBudget)break;const gltf=this.cache.get(species)!;bytes-=this.bufferBytes(gltf);disposeResources([gltf.scene]);this.cache.delete(species);this.templates.delete(species);this.cacheUsed.delete(species);}
  }
  report(){this.onStatus(this.errors.size?`Model load failed: ${[...this.errors].map(title).join(', ')}. Reload to retry.`:this.loading.size?`Loading ${[...this.loading].slice(0,3).map(title).join(', ')}${this.loading.size>3?'…':''}`:'');}
  async addModel(v:Visual){
    const species=v.data.species,generation=++v.generation;
    try{const gltf=await this.model(species);if(this.destroyed||!this.actors.has(v.data.id)||generation!==v.generation)return;
      const model=clone(gltf.scene);model.updateMatrixWorld(true);
      const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3());
      const targetHeight=species==='snorlax'?1.62:species==='pikachu'?1.1:species==='wartortle'?1.35:v.data.rank===3?1.5:v.data.rank===2?1.25:1.0;
      const scale=Math.min(targetHeight/Math.max(size.y,0.01),1.65/Math.max(size.x,size.z,0.01));model.scale.multiplyScalar(scale);model.position.y=-bounds.min.y*scale;
      model.traverse(o=>{o.userData.unit=v.data.id;if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;const mats=Array.isArray(o.material)?o.material:[o.material];o.material=mats.map(mat=>mat.clone());for(const mat of o.material as T.Material[]){if(mat instanceof T.MeshStandardMaterial){mat.roughness=0.8;mat.metalness=0;if(v.data.shiny&&species==='pikachu')mat.color.multiply(new T.Color('#ffb25d'));}}if(mats.length===1)o.material=(o.material as T.Material[])[0];}});
      const sourceClips=[...gltf.animations,...createSupplementalClips(model,species)].filter(c=>c.tracks.length>0);
      const clips=[...sourceClips,...fossilMotion(model,species,sourceClips)];v.model=model;v.root.add(model);v.mixer=new T.AnimationMixer(model);clips.forEach(c=>v.actions.set(c.name.toLowerCase(),v.mixer!.clipAction(c)));
      this.play(v,'idle',true);v.label.classList.remove('pending');
      this.trimCache();
    }catch{v.label.classList.add('failed');}
  }
  play(v:Visual,name:string,loop=false,duration?:number){const action=v.actions.get(name)||v.actions.get('idle');if(!action)return;if(v.current===name&&loop)return;const prior=v.actions.get(v.current);prior?.fadeOut(0.12);action.reset();action.enabled=true;action.setEffectiveWeight(1);action.setEffectiveTimeScale(1);action.setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);action.clampWhenFinished=!loop;if(duration)action.setDuration(duration);action.fadeIn(0.12).play();v.current=name;v.until=loop?Infinity:this.clock+(duration||action.getClip().duration);}
  sync(data:ViewActor[],selected?:number,tick=0){this.tick=tick;this.syncedAt=this.clock;this.selected=selected;const ids=new Set(data.map(a=>a.id));for(const [id,v]of this.actors)if(!ids.has(id)){this.disposeVisual(v);this.actors.delete(id);}
    for(const a of data){let v=this.actors.get(a.id);if(v&&(v.data.species!==a.species||v.data.shiny!==a.shiny)){this.disposeVisual(v);this.actors.delete(a.id);v=undefined;}
      if(!v){const root=new T.Group();this.scene.add(root);const ring=this.ring(a.team===0?0x68d6bc:0xec9b80,0.28,0.31);root.add(ring);const label=document.createElement('button');label.className='unit-label pending';label.onclick=e=>{e.stopPropagation();this.onPick(a.id);};label.draggable=true;label.ondragstart=e=>{if(!this.canMove||this.actors.get(a.id)?.data.team!==0){e.preventDefault();return;}e.dataTransfer?.setData('application/x-leaguebound-unit',String(a.id));this.onPick(a.id);};this.labels.append(label);v={root,ring,label,data:a,actions:new Map(),current:'',until:0,generation:0};this.actors.set(a.id,v);void this.addModel(v);}
      const wasDead=v.data.hp<=0;v.data=a;v.label.setAttribute('aria-label',`${title(a.species)}, ${Math.ceil(a.hp)} of ${a.maxHp} HP`);
      v.label.innerHTML=`<span class="unit-name">${title(a.species)} <em>${'★'.repeat(a.rank)}</em></span><span class="hp-track"><i style="width:${Math.max(0,a.hp/a.maxHp*100)}%;background:${a.team===0?'#83d5ad':'#e59d87'}"></i>${a.shield?'<b class="shield-mark">◆</b>':''}</span><span class="energy-track"><i style="width:${a.energy/a.energyMax*100}%"></i></span>${a.status.length?`<small>${a.status.map(title).join(' · ')}</small>`:''}`;
      v.label.classList.toggle('enemy',a.team===1);v.label.classList.toggle('dead',a.hp<=0);v.ring.visible=a.hp>0;
      if(a.hp<=0&&!wasDead)this.play(v,'faint');
      if(a.hp>0&&v.current==='faint')this.play(v,'idle',true);
    }
    this.preloaded.clear();this.trimCache();
  }
  trigger(events:BattleEvent[]){if(this.suspended)return;for(const e of events){const actor=this.actors.get(e.actor);if(!actor)continue;
    const releaseTarget=e.kind==='release'?events.find(hit=>hit.kind==='damage'&&hit.actor===e.actor&&hit.tick===e.tick&&hit.move===e.move)?.target??actor.attackTarget:undefined;
    const targetId=e.target??releaseTarget,target=targetId!==undefined?this.actors.get(targetId):undefined;
    if(e.kind==='cast'&&e.move){actor.attackTarget=e.target;this.play(actor,'attack',false,Math.max(0.4,moveMap[e.move]?.windupTicks/20||0.5));this.effect(actor.root.position,actor.root.position,'windup',e.move,Math.max(.08,(moveMap[e.move]?.windupTicks||1)/20));}
    if((e.kind==='cast'||e.kind==='release')&&target){const direction=target.root.position.clone().sub(actor.root.position);actor.heading=Math.atan2(direction.x,direction.z);actor.faceUntil=this.clock+.5;}
    if(e.kind==='release'&&e.move){
      if(target&&moveMap[e.move]?.contact&&!this.reduced){actor.lunge={direction:target.root.position.clone().sub(actor.root.position).setY(0).normalize().multiplyScalar(.34),start:this.clock,end:this.clock+.22};}
      this.effect(actor.root.position,target?.root.position||actor.root.position,'charge',e.move);
    }
    if(e.kind==='damage'&&target){if(target.data.hp>0)this.play(target,'hit',false,0.28);if(e.move)this.effect(actor.root.position,target.root.position,'impact',e.move);this.floating(target,`−${e.amount}`,'damage');}
    if(e.kind==='heal'&&target)this.floating(target,`+${e.amount}`,'heal');
    if(e.kind==='faint')this.play(actor,'faint');
    if(e.kind==='immune'&&target)this.floating(target,'Immune','immune');
    if(e.kind==='mega')this.effect(actor.root.position,actor.root.position,'mega','dragon-claw');
    if(e.kind==='shield'){
      if(!this.reduced)this.effect(actor.root.position,actor.root.position,'shield','',.62);
      this.floating(actor,'⬡ +'+e.amount,'barrier');
    }
    if(e.kind==='energy'&&e.text==='Sound'&&target)this.floating(target,'♫ +'+e.amount,'pulse');
    if(e.kind==='weather'&&!this.reduced)this.effect(actor.root.position,actor.root.position,'weather',e.text||'',.9);
    if(e.kind==='power'){this.effect(actor.root.position,actor.root.position,'mega',e.move||'swift');this.floating(actor,e.text||'Power','immune');}
  }}
  floating(v:Visual,text:string,kind:string){const label=document.createElement('span');label.className=`floating ${kind}`;label.textContent=text;label.style.left=v.label.style.left;label.style.top=v.label.style.top;this.labels.append(label);setTimeout(()=>label.remove(),850);}
  effect(from:T.Vector3,to:T.Vector3,kind:string,move:string,duration?:number){if(this.effects.length>(this.low?20:50))return;const type=moveMap[move]?.reference.type||'water',color=new T.Color(colors[type]||'#d0bced');const material=new T.MeshBasicMaterial({color,transparent:true,opacity:0.85,depthWrite:false});let object:T.Mesh;
    const start=from.clone().add(new T.Vector3(0,0.65,0)),end=to.clone().add(new T.Vector3(0,0.45,0));
    if(kind==='shield'){
      material.color.set('#65f4e3');
      object=new T.Mesh(new T.TorusGeometry(.54,.04,5,6),material);object.rotation.x=Math.PI/2;
    }else if(kind==='weather'){
      material.color.set(move==='sun'?'#ffcd64':move==='sand'?'#dfb486':'#87d9ff');
      object=new T.Mesh(new T.RingGeometry(.72,.79,32,1,0,Math.PI*1.65),material);object.rotation.x=-Math.PI/2;
    }else if(kind==='charge'&&['water-gun','flamethrower'].includes(move)){object=new T.Mesh(new T.CylinderGeometry(move==='water-gun'?0.06:0.15,0.035,Math.max(0.01,start.distanceTo(end)),8),material);object.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize());object.position.copy(start).lerp(end,0.5);kind='beam';}
    else if(kind==='charge'&&move==='thunderbolt'){const points=Array.from({length:7},(_,i)=>start.clone().lerp(end,i/6).add(new T.Vector3(i%2?0.18:-0.1,i%2?0.12:-0.06,0)));object=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),12,0.035,4,false),material);kind='beam';}
    else if(kind==='charge'&&move==='water-pulse'){object=new T.Mesh(new T.TorusGeometry(0.25,0.055,6,20),material);object.position.copy(start);object.lookAt(end);kind='pulse';}
    else if(kind==='charge')object=new T.Mesh(new T.SphereGeometry(type==='electric'?0.10:0.14,8,6),material);
    else {object=new T.Mesh(new T.TorusGeometry(kind==='mega'?0.8:0.3,0.035,6,24),material);object.rotation.x=Math.PI/2;}
    if(kind!=='beam')object.position.copy(kind==='charge'||kind==='pulse'?start:end);this.scene.add(object);this.effects.push({object,expires:this.clock+(duration??(kind==='charge'||kind==='beam'?0.3:0.5)),start:this.clock,kind,from:start,to:end});
  }
  options(low:boolean,reduced:boolean){this.low=low;this.reduced=reduced;const ratio=low?1:Math.min(devicePixelRatio,1.5);if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio);this.renderer.shadowMap.enabled=!low;}
  setSuspended(value:boolean){
    if(this.suspended===value||this.destroyed)return;
    this.suspended=value;this.last=0;
    if(value){cancelAnimationFrame(this.raf);for(const fx of this.effects){this.scene.remove(fx.object);const mesh=fx.object as T.Mesh;mesh.geometry.dispose();(mesh.material as T.Material).dispose();}this.effects=[];}
    else this.raf=requestAnimationFrame(this.animate);
  }
  animate=(now:number)=>{if(this.destroyed||this.suspended)return;const dt=Math.min(0.08,(now-(this.last||now))/1000);if(this.last){this.frameTimes.push(now-this.last);if(this.frameTimes.length>1200)this.frameTimes.shift();}this.last=now;this.clock+=this.paused?0:dt;
    // Predict only the already reserved movement, up to one snapshot interval.
    // Damage, targeting and actions still come exclusively from recorded frames.
    const renderTick=this.tick+Math.min(.12,this.clock-this.syncedAt)*20*this.playbackRate;
    for(const v of this.actors.values()){
      const a=v.data;let point=a.pos>=64?new T.Vector3(((a.pos-64)-3.5)*1.12,0.18,5.7):this.tilePosition(a.pos);
      if(a.moving){const alpha=T.MathUtils.clamp((renderTick-a.moving.start)/(a.moving.end-a.moving.start),0,1);point=this.tilePosition(a.moving.from).lerp(this.tilePosition(a.moving.to),alpha);const dir=this.tilePosition(a.moving.to).sub(this.tilePosition(a.moving.from));v.root.rotation.y=Math.atan2(dir.x,dir.z);if(a.hp>0&&this.clock>=v.until)this.play(v,'walk',true);}
      else {v.root.rotation.y=(v.faceUntil||0)>this.clock?v.heading||0:a.team===0&&a.pos<64?Math.PI:0;if(a.hp>0&&(v.current==='walk'||this.clock>=v.until))this.play(v,'idle',true);}
      if(v.lunge&&a.hp>0&&!this.reduced&&this.clock<v.lunge.end)point.addScaledVector(v.lunge.direction,Math.sin(Math.PI*(this.clock-v.lunge.start)/(v.lunge.end-v.lunge.start)));
      v.root.position.lerp(point,this.paused?0:this.reduced?1:Math.min(1,dt*16));if(!this.paused)v.mixer?.update(dt);
      const head=v.root.position.clone().add(new T.Vector3(0,a.pos>=64?1.35:1.75,0)).project(this.camera);v.label.style.left=`${(head.x*0.5+0.5)*100}%`;v.label.style.top=`${(-head.y*0.5+0.5)*100}%`;v.label.style.display=a.pos>=64?'none':'';
      if(a.id===this.selected){this.selectRing.visible=a.hp>0;this.selectRing.position.copy(v.root.position);this.selectRing.position.y+=0.06;}
    }
    if(this.selected===undefined||!this.actors.has(this.selected))this.selectRing.visible=false;
    for(const fx of this.effects){const alpha=(this.clock-fx.start)/(fx.expires-fx.start);if(fx.kind==='charge'||fx.kind==='pulse')fx.object.position.copy(fx.from).lerp(fx.to,alpha);if(fx.kind!=='charge'&&fx.kind!=='beam')fx.object.scale.setScalar(1+alpha*1.8);(fx.object as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>).material.opacity=Math.max(0,1-alpha);}
    this.effects=this.effects.filter(fx=>{if(fx.expires>this.clock)return true;this.scene.remove(fx.object);const mesh=fx.object as T.Mesh;mesh.geometry.dispose();(mesh.material as T.Material).dispose();return false;});
    this.renderer.render(this.scene,this.camera);this.raf=requestAnimationFrame(this.animate);
  };
  metrics(){const times=[...this.frameTimes].sort((a,b)=>a-b);return {frames:times.length,p95Ms:Number((times[Math.floor(times.length*0.95)]||0).toFixed(1)),drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,textures:this.renderer.info.memory.textures,geometries:this.renderer.info.memory.geometries,activeModels:this.actors.size,loadedModels:this.loaded,cachedModels:this.cache.size,cachedBufferMiB:Number(([...this.cache.values()].reduce((n,g)=>n+this.bufferBytes(g),0)/1048576).toFixed(1))};}
  disposeVisual(v:Visual){v.generation++;v.mixer?.stopAllAction();if(v.model)v.mixer?.uncacheRoot(v.model);this.scene.remove(v.root);v.label.remove();v.ring.geometry.dispose();(v.ring.material as T.Material).dispose();v.model?.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.dispose();if(o instanceof T.Mesh){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());if(o.geometry.userData?.leagueboundOwnedMorphGeometry)o.geometry.dispose();}});}
  dispose(){this.destroyed=true;cancelAnimationFrame(this.raf);this.resize.disconnect();this.renderer.domElement.removeEventListener('pointermove',this.point);this.renderer.domElement.removeEventListener('pointerup',this.click);this.renderer.domElement.removeEventListener('pointerdown',this.pointerDown);this.renderer.domElement.removeEventListener('pointercancel',this.cancelDrag);this.renderer.domElement.removeEventListener('dragover',this.dragOver);this.renderer.domElement.removeEventListener('drop',this.drop);this.actors.forEach(v=>this.disposeVisual(v));this.actors.clear();disposeResources([this.scene,...this.tiles,...[...this.cache.values()].map(g=>g.scene)]);this.cache.clear();this.templates.clear();this.draco.dispose();this.renderer.dispose();this.host.replaceChildren();}
}
function disposeResources(roots:T.Object3D[]){const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();roots.forEach(root=>root.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const value of Object.values(m))if(value instanceof T.Texture)textures.add(value);}}}));geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>{t.dispose();if(typeof ImageBitmap!=='undefined'&&t.image instanceof ImageBitmap)t.image.close();});}
