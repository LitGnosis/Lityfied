(function(root){
'use strict';
const LANGS=['en','es','pt','fr','hi','ar'];
const STYLES=['Cinematic live action','3D animation','Anime','Documentary','Neo-noir','Motion comic','Classic 2D cartoon'];
const safeId=id=>typeof id==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(id);
function allot(total,weights){
 const sum=weights.reduce((a,b)=>a+b,0),shares=weights.map(w=>w*total/sum),out=shares.map(Math.floor);
 const left=total-out.reduce((a,b)=>a+b,0),rank=shares.map((s,i)=>({i,r:s-out[i]})).sort((a,b)=>b.r-a.r||a.i-b.i);
 for(let i=0;i<left;i++)out[rank[i].i]++;return out;
}
function sceneSections(source){
 const lines=source.split(/(?<=\n)|(?<=\r)(?!\n)/),scenes=[];
 const isHeading=s=>/^\s*(?:\.(?!\.)\S|(?:INT\.?\s*\/\s*EXT\.?|EXT\.?\s*\/\s*INT\.?|INT\/EXT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?)\s+.+)/i.test(s);
 let start=0,offset=0,heading='Opening / unmarked material';
 for(const line of lines){if(isHeading(line)){if(offset>start)scenes.push({heading,start,end:offset});start=offset;heading=line.trim().slice(0,240);}offset+=line.length}
 if(offset>start)scenes.push({heading,start,end:offset});return scenes;
}
function planScript(source,minutes,options={}){
 if(typeof source!=='string'||!source.trim()||source.length>1000000)throw Error('Enter a nonempty screenplay of at most 1,000,000 characters.');
 if(!Number.isFinite(minutes)||minutes<.5||minutes>120||!Number.isInteger(minutes*60))throw Error('Duration must be 30 seconds to 120 minutes, in whole seconds.');
 const runtime=minutes*60,scenes=sceneSections(source),language=options.language||'en',style=options.style||'Cinematic live action';
 if(!LANGS.includes(language)||!STYLES.includes(style))throw Error('Select a supported language and visual direction.');
 if(scenes.length>Math.floor(runtime/5))throw Error('Too many scene sections for a minimum five-second shot per scene. Increase runtime or review headings.');
 const weights=scenes.map(s=>Math.max(1,(source.slice(s.start,s.end).match(/\S+/g)||[]).length));
 // Allocate shot counts first, then allot extra seconds globally. Every shot is 5–8 seconds.
 const actCount=runtime<=900?1:Math.ceil(runtime/900);
 const actDurations=Array.from({length:actCount},(_,i)=>Math.floor((i+1)*runtime/actCount)-Math.floor(i*runtime/actCount));
 const minimumCounts=actDurations.map(n=>Math.ceil(n/8)),maximumCounts=actDurations.map(n=>Math.floor(n/5));
 const minTotal=minimumCounts.reduce((a,b)=>a+b,0);
 const count=Math.max(scenes.length,minTotal),counts=minimumCounts.slice(),extraShots=allot(count-scenes.length,weights);
 let add=count-minTotal;
 for(let a=0;a<actCount&&add;a++){const n=Math.min(maximumCounts[a]-counts[a],add);counts[a]+=n;add-=n}
 if(add)throw Error('Too many scene sections for the exact act and five-second shot limits.');
 const acts=[],durations=[];let actStart=0;
 for(let i=0;i<actCount;i++){
  const duration=actDurations[i],n=counts[i],id='act-'+(i+1);
  acts.push({id,sceneIds:[],shotIds:[],startSeconds:actStart,durationSeconds:duration});
  for(let j=0;j<n;j++)durations.push({actId:id,seconds:Math.floor((j+1)*duration/n)-Math.floor(j*duration/n)});
  actStart+=duration;
 }
 let startSeconds=0,used=0;
 const mapped=scenes.map((s,i)=>{
  const id='scene-'+(i+1),start=startSeconds;
  const shotSlots=Array.from({length:1+extraShots[i]},(_,j)=>{
   const timing=durations[used++],durationSeconds=timing.seconds,shot={id:id+'-slot-'+(j+1),actId:timing.actId,startSeconds,durationSeconds,status:'unproduced',visualStyle:style,cameraAngle:'',characterIds:[],dialogueText:'',emotionTag:'',sfxCue:''};const a=acts[Number(timing.actId.slice(4))-1];if(a.sceneIds[a.sceneIds.length-1]!==id)a.sceneIds.push(id);a.shotIds.push(shot.id);startSeconds+=durationSeconds;return shot;
  });
  return {id,heading:s.heading,source:source.slice(s.start,s.end),sourceStart:s.start,sourceEnd:s.end,startSeconds:start,durationSeconds:startSeconds-start,actId:shotSlots[0].actId,actIds:[...new Set(shotSlots.map(s=>s.actId))],shotSlots};
 });
 return {schema:'lityfied-screenplay-manifest',version:2,title:String(options.title||'Untitled film').slice(0,120),source,sourceFormat:options.sourceFormat||'text',targetMinutes:minutes,targetSeconds:runtime,language,targetResolution:options.quality==='4K'?'4K':'1080p',visualStyle:style,timingMethod:'Initial weighted estimate; contiguous 10–15-minute render groups where possible (scene may span groups); 5–8-second scheduling slots. Source offsets use UTF-16 indices. No new dialogue or direction generated.',status:'planning-only',sceneCount:mapped.length,shotSlotCount:count,acts,scenes:mapped};
}
function renameScene(plan,oldId,newId){
 if(!safeId(newId)||plan.scenes.some(s=>s.id===newId&&s.id!==oldId))throw Error('Use a unique 1–64 character ID: letters, digits, hyphen or underscore; start with a letter.');
 const found=plan.scenes.find(s=>s.id===oldId);if(!found)throw Error('Scene not found.');
 const ids=new Map();found.id=newId;found.shotSlots.forEach((s,i)=>{const id=newId+'-slot-'+(i+1);ids.set(s.id,id);s.id=id});
 if(plan.acts)for(const a of plan.acts){a.sceneIds=a.sceneIds.map(s=>s===oldId?newId:s);if(a.shotIds)a.shotIds=a.shotIds.map(s=>ids.get(s)||s);}
 return plan;
}
function editShot(shot,raw,projectStyle){
 const val=(v,n)=>{if(typeof v!=='string'||v.length>n||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v))throw Error('Invalid or oversized shot text.');return v};
 const visualStyle=val(raw.visualStyle||projectStyle,80);if(!STYLES.includes(visualStyle))throw Error('Invalid visual style.');
 const characterIds=Array.isArray(raw.characterIds)?raw.characterIds:raw.characterIds.split(',').map(s=>s.trim()).filter(Boolean);
 if(characterIds.length>16||characterIds.some(id=>!safeId(id))||new Set(characterIds).size!==characterIds.length)throw Error('Enter up to 16 unique file-safe character IDs, separated by commas.');
 const next={visualStyle,cameraAngle:val(raw.cameraAngle,120),characterIds,dialogueText:val(raw.dialogueText,2000),emotionTag:val(raw.emotionTag,120),sfxCue:val(raw.sfxCue,500)};
 Object.assign(shot,next);return shot;
}
if(typeof module==='object'&&module.exports)module.exports={planScript,renameScene,editShot};else root.LityfiedScreenplay={planScript,renameScene,editShot};
})(typeof globalThis!=='undefined'?globalThis:this);
