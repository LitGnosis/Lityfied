(function(root){
'use strict';
function planScript(source, minutes, options={}){
 if(typeof source!=='string'||!source.trim()||source.length>1000000)throw Error('Enter a nonempty screenplay of at most 1,000,000 characters.');
 if(!Number.isInteger(minutes)||minutes<1||minutes>120)throw Error('Duration must be a whole number from 1 to 120 minutes.');
 const lines=source.split(/(?<=\n)/);const scenes=[];let buf='',heading='Opening / unmarked material';
 const isHeading=s=>/^\s*(?:\.(?!\.)\S|(?:INT\.?\s*\/\s*EXT\.?|EXT\.?\s*\/\s*INT\.?|INT\/EXT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?)\s+.+)/i.test(s);
 function push(){if(buf.length){scenes.push({heading,source:buf});buf=''}}
 for(const line of lines){if(isHeading(line)){push();heading=line.trim().slice(0,240)}buf+=line}push();
 const runtime=minutes*60;
 if(scenes.length>runtime)throw Error('More scene sections than seconds. Increase the runtime or review the screenplay headings.');
 const weights=scenes.map(s=>Math.max(1,(s.source.match(/\S+/g)||[]).length));const sum=weights.reduce((a,b)=>a+b,0);
 const distributable=runtime-scenes.length;
 const shares=weights.map(w=>w*distributable/sum);
 const lengths=shares.map(s=>1+Math.floor(s));let left=runtime-lengths.reduce((a,b)=>a+b,0);
 const order=shares.map((s,i)=>({i,r:s-Math.floor(s)})).sort((a,b)=>b.r-a.r||a.i-b.i);
 for(let j=0;j<left;j++)lengths[order[j].i]++;
 let offset=0,slots=0;
 const mapped=scenes.map((s,i)=>{const duration=lengths[i],start=offset;offset+=duration;const n=Math.ceil(duration/10);slots+=n;return {id:'scene-'+(i+1),heading:s.heading,source:s.source,startSeconds:start,durationSeconds:duration,shotSlots:Array.from({length:n},(_,j)=>({id:'scene-'+(i+1)+'-slot-'+(j+1),startSeconds:start+j*10,durationSeconds:Math.min(10,duration-j*10),status:'unproduced'}))}});
 return {version:1,title:String(options.title||'Untitled film').slice(0,120),source,sourceFormat:options.sourceFormat||'text',targetMinutes:minutes,targetResolution:options.quality==='4K'?'4K':'1080p',visualStyle:String(options.style||'Cinematic live action'),timingMethod:'word-weighted initial estimate',status:'planning-only',sceneCount:mapped.length,shotSlotCount:slots,scenes:mapped};
}
if(typeof module==='object'&&module.exports)module.exports={planScript};else root.LityfiedScreenplay={planScript};
})(typeof globalThis!=='undefined'?globalThis:this);
