// Pure, deterministic local project model; no media bytes, persistence or network.
export const MAX_SECONDS=60, MAX_VISUALS=40, MAX_OVERLAYS=40, MAX_AUDIO=24;
const ASPECTS=['16:9','9:16','1:1','4:5'], PRESETS=['title','caption','lower-third'];
const CAPTION_STYLES=['pop','cyber-neon','clean-pill','sovereign-gold','karaoke-fill','minimal-cinema'],COLOR_LOOKS=['none','warm','cool','soft-film','mono','teal-orange','neon-night','storybook','commercial-clean'],TRANSITIONS=['none','dissolve','dip','soft-zoom','whip-pan','glitch','zoom-punch','flash'];
const choice=(value,allowed,fallback)=>{const v=value===undefined?fallback:value;if(!allowed.includes(v))fail('Unsupported style or effect.');return v;};
const fail=(message)=>{throw Error(message)};
const safeId=id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id);
const ms=x=>Math.round(x*1000);
const secs=x=>x/1000;
const time=(v,min=0,max=MAX_SECONDS)=>{
 if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||Math.abs(v*1000-ms(v))>1e-6)fail('Invalid time: use seconds with at most three decimal places.');
 return secs(ms(v));
};
const num=(v,min,max,label)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('Invalid '+label+'.');return v};
const str=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v))fail('Invalid text.');return v};
const object=(v,keys,label,optional=[])=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)&&!optional.includes(k))||keys.some(k=>!Object.hasOwn(v,k)))fail('Invalid '+label+' fields.');return v};
function id(v,label,seen){if(!safeId(v)||seen?.has(v))fail('Invalid or duplicate '+label+' ID.');seen?.add(v);return v;}
function asset(v,assets,kind,requiredEnd){
 id(v,'asset');
 if(!assets)return v;
 const a=assets instanceof Map?assets.get(v):Object.hasOwn(assets,v)?assets[v]:undefined;
 if(!a||a.kind!==kind||a.id!==undefined&&a.id!==v)fail('Missing or incompatible local asset '+v+'.');
 if(requiredEnd!==undefined&&(!Number.isFinite(a.duration)||a.duration<=0||requiredEnd>a.duration+.001))fail('Clip exceeds source media duration.');
 return v;
}
export function freshProject(){return {schema:'lityfied-cut/v1',version:1,aspect:'16:9',visuals:[],overlays:[],audio:[],layers:[]};}
export function duration(p){return secs(p.visuals.reduce((n,c)=>n+ms(c.duration),0));}
export function validateProject(project,assets){
 const p=object(project,['schema','version','aspect','visuals','overlays','audio'],'project',['layers']);
 if(p.schema!=='lityfied-cut/v1'||p.version!==1||!ASPECTS.includes(p.aspect)||!Array.isArray(p.visuals)||p.visuals.length>MAX_VISUALS||!Array.isArray(p.overlays)||p.overlays.length>MAX_OVERLAYS||!Array.isArray(p.audio)||p.audio.length>MAX_AUDIO)fail('Unsupported or oversized cut project.');
 let offset=0;const seen=new Set();
 const visuals=p.visuals.map(c=>{
  object(c,['id','assetId','start','duration','inPoint','speed','kind'],'visual clip',['colorLook','transition','volume']);id(c.id,'clip',seen);
  if(!['image','video'].includes(c.kind))fail('Invalid visual kind.');
  const start=time(c.start),d=time(c.duration,.1),inPoint=time(c.inPoint,0,3600),speed=num(c.speed,.25,4,'speed'),volume=num(c.volume===undefined?0:c.volume,0,0,'visual lane volume (muted; use separate audio cues)');
  if(ms(start)!==offset)fail('Visual track must be contiguous, with no gaps or overlaps.');
  if(c.kind==='image'&&(inPoint!==0||speed!==1||volume!==0))fail('Still images cannot have source trims, speed or volume.');
  asset(c.assetId,assets,c.kind,c.kind==='video'?inPoint+d*speed:undefined);offset+=ms(d);
  if(offset>MAX_SECONDS*1000)fail('Timeline exceeds 60 seconds.');
  return {id:c.id,assetId:c.assetId,start,duration:d,inPoint,speed,kind:c.kind,volume,colorLook:choice(c.colorLook,COLOR_LOOKS,'none'),transition:choice(c.transition,TRANSITIONS,'none')};
 });
 if(p.layers!==undefined&&(!Array.isArray(p.layers)||p.layers.length>8))fail('Use up to eight image layers.');
 const total=secs(offset);
 const window=(c,label)=>{const start=time(c.start),d=time(c.duration,.1);if(ms(start)+ms(d)>offset)fail(label+' extends beyond visual timeline. Adjust or remove the cue before shortening visuals.');return {start,duration:d}};
 const overlays=p.overlays.map(c=>{object(c,['id','start','duration','text','preset','x','y','scale'],'overlay',['captionStyle']);id(c.id,'overlay',seen);if(!PRESETS.includes(c.preset))fail('Invalid text preset.');return {id:c.id,...window(c,'Overlay'),text:str(c.text,500),preset:c.preset,x:num(c.x,0,1,'x position'),y:num(c.y,0,1,'y position'),scale:num(c.scale,.5,2,'text scale'),captionStyle:choice(c.captionStyle,CAPTION_STYLES,'minimal-cinema')};});
 const audio=p.audio.map(c=>{object(c,['id','assetId','start','duration','inPoint','volume'],'audio cue',['fadeIn','fadeOut']);id(c.id,'audio',seen);const timing=window(c,'Audio cue'),inPoint=time(c.inPoint,0,3600);asset(c.assetId,assets,'audio',inPoint+timing.duration);return {id:c.id,assetId:c.assetId,...timing,inPoint,volume:num(c.volume,0,1,'volume'),fadeIn:time(c.fadeIn??0,0,timing.duration),fadeOut:time(c.fadeOut??0,0,timing.duration)};});
 const layers=(p.layers??[]).map(c=>{object(c,['id','assetId','start','duration','x','y','scale','opacity'],'image layer',['endX','endY','endScale']);id(c.id,'layer',seen);asset(c.assetId,assets,'image');return {id:c.id,assetId:c.assetId,...window(c,'Image layer'),x:num(c.x,0,1,'x'),y:num(c.y,0,1,'y'),scale:num(c.scale,.05,1,'scale'),opacity:num(c.opacity,0,1,'opacity'),endX:num(c.endX??c.x,0,1,'end x'),endY:num(c.endY??c.y,0,1,'end y'),endScale:num(c.endScale??c.scale,.05,1,'end scale')};});
 return {schema:p.schema,version:1,aspect:p.aspect,visuals,overlays,audio,layers};
}
function recalc(p){let n=0;p.visuals.forEach(c=>{c.start=secs(n);n+=ms(c.duration)});return p}
function find(p,id){const i=p.visuals.findIndex(c=>c.id===id);if(i<0)fail('Visual clip not found.');return i;}
export function appendVisual(project,clip,assets){const p=validateProject(project,assets);p.visuals.push({...clip,start:duration(p)});return validateProject(p,assets);}
export function splitVisual(project,id,at,assets){
 const p=validateProject(project,assets),i=find(p,id),c=p.visuals[i],split=time(at),first=ms(split)-ms(c.start),second=ms(c.duration)-first;if(first<100||second<100)fail('Split must leave at least 0.1 seconds on each side.');
 const taken=new Set([...p.visuals,...p.overlays,...p.audio,...p.layers].map(c=>c.id));let rightId;
 for(let n=1;n<=100;n++){const candidate='split-'+c.id.slice(0,50)+'-'+n;if(!taken.has(candidate)){rightId=candidate;break;}}
 if(!rightId)fail('Unable to assign a unique split ID.');
 const inPoint=c.kind==='video'?secs(ms(c.inPoint+secs(first)*c.speed)):0;
 // Reject split where sub-ms rounding would alter source continuity beyond model precision.
 if(c.kind==='video'&&Math.abs(inPoint-(c.inPoint+secs(first)*c.speed))>1e-6)fail('Choose a split aligned to the source millisecond at this playback speed.');
 p.visuals.splice(i,1,{...c,duration:secs(first)},{...c,id:rightId,start:split,duration:secs(second),inPoint,transition:'none'});return validateProject(recalc(p),assets);
}
export function trimVisual(project,id,inPoint,duration,assets){const p=validateProject(project,assets),i=find(p,id);p.visuals[i]={...p.visuals[i],inPoint:time(inPoint,0,3600),duration:time(duration,.1)};return validateProject(recalc(p),assets);}
export function moveVisual(project,id,toIndex,assets){const p=validateProject(project,assets),i=find(p,id);if(!Number.isInteger(toIndex)||toIndex<0||toIndex>=p.visuals.length)fail('Invalid destination clip index.');const [c]=p.visuals.splice(i,1);p.visuals.splice(toIndex,0,c);return validateProject(recalc(p),assets);}
export function removeVisual(project,id,assets){const p=validateProject(project,assets);p.visuals.splice(find(p,id),1);return validateProject(recalc(p),assets);}
function upsert(project,track,cue,assets){const p=validateProject(project,assets),i=p[track].findIndex(c=>c.id===cue.id);if(i>=0)p[track][i]={...cue};else p[track].push({...cue});return validateProject(p,assets);}
function remove(project,track,id,assets){const p=validateProject(project,assets),i=p[track].findIndex(c=>c.id===id);if(i<0)fail('Cue not found.');p[track].splice(i,1);return validateProject(p,assets);}
export const upsertOverlay=(p,c,a)=>upsert(p,'overlays',c,a);
export const removeOverlay=(p,id,a)=>remove(p,'overlays',id,a);
export const upsertAudio=(p,c,a)=>upsert(p,'audio',c,a);
export const removeAudio=(p,id,a)=>remove(p,'audio',id,a);
export const upsertLayer=(p,c,a)=>upsert(p,'layers',c,a);
export const removeLayer=(p,id,a)=>remove(p,'layers',id,a);
export function setAspect(p,aspect,assets){return validateProject({...p,aspect},assets);}
export function createHistory(project=freshProject()){let current=validateProject(project),past=[],future=[];return {get current(){return validateProject(current)},apply(next){const n=validateProject(next);past.push(current);if(past.length>40)past.shift();current=n;future=[];return this.current},undo(){if(past.length){future.push(current);current=past.pop()}return this.current},redo(){if(future.length){past.push(current);current=future.pop()}return this.current},canUndo(){return !!past.length},canRedo(){return !!future.length}};}
