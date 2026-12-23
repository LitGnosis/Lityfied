export const LANGUAGES=Object.freeze(['en','es','pt','fr','hi','ar']);
export const MAX_BYTES=1048576, MAX_CUES=1000, MAX_TEXT=4000, MAX_MS=359999999;
const validText=(s,allowEmpty=false)=>typeof s==='string'&&s.length<=MAX_TEXT&&(allowEmpty||s.trim().length>0)&&!/[<>\u0000-\u0008\u000b-\u001f\u007f]/.test(s)&&!s.includes('-->')&&!/\n[ \t]*\n/.test(s);
function assertText(s,allowEmpty=false){if(!validText(s,allowEmpty))throw Error('Use plain captions (no markup, arrow delimiters, blank lines or control characters; max 4,000 characters per cue).');return s.trim();}
function timestamp(s,separator){
 const pattern=separator==='.'?/^(?:(\d{2,3}):)?(\d{2}):(\d{2})\.(\d{3})$/:/^(\d{2,3}):(\d{2}):(\d{2}),(\d{3})$/;
 const m=pattern.exec(s);if(!m)throw Error('Invalid caption timestamp: '+s.slice(0,32));
 const hours=+(m[1]||0),min=+m[2],sec=+m[3],ms=+m[4];if(min>59||sec>59)throw Error('Minutes and seconds must be below 60.');
 const result=((hours*60+min)*60+sec)*1000+ms;if(result>MAX_MS)throw Error('Caption timing exceeds 99:59:59.999.');return result;
}
function fmt(ms,separator){
 return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(v=>String(v).padStart(2,'0')).join(':')+separator+String(ms%1000).padStart(3,'0');
}
export function parseCaption(input,source='en'){
 if(!LANGUAGES.includes(source))throw Error('Unsupported source language.');
 if(typeof input!=='string'||new TextEncoder().encode(input).length>MAX_BYTES)throw Error('Caption input is limited to 1 MiB.');
 const normalized=input.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim();
 if(!normalized)throw Error('The input contains no captions.');
 const lines=normalized.split('\n');const vtt=/^WEBVTT(?:[ \t].*)?$/.test(lines[0]);
 let body=normalized;
 if(vtt){if(lines.length<3||lines[1].trim()!=='')throw Error('Only plain WebVTT headers are supported.');body=lines.slice(2).join('\n');}
 const cues=[];for(const raw of body.split(/\n[ \t]*\n+/)){
  const block=raw.trim();if(!block)continue;
  if(vtt&&/^NOTE(?:\s|$)/.test(block))continue;
  const l=block.split('\n');if(!l[0].includes('-->')){
   if(!vtt&&!/^\d+$/.test(l[0]))throw Error('Invalid SRT cue number.');
   if(vtt&&/^(STYLE|REGION)\b/.test(l[0]))throw Error('STYLE and REGION WebVTT blocks are not supported; use plain captions.');
   l.shift();
  }
  const mt=/^([^ \t]+)[ \t]+-->[ \t]+([^ \t]+)$/.exec(l.shift()||'');
  if(!mt)throw Error('Each cue needs an exact start/end timestamp; cue positioning settings are not supported.');
  const start=timestamp(mt[1],vtt?'.':','),end=timestamp(mt[2],vtt?'.':',');
  if(end<=start||cues.length&&start<cues.at(-1).start)throw Error('Cue end must follow start, and cues must be in chronological order.');
  const text=assertText(l.join('\n'));cues.push({start,end,translations:Object.fromEntries(LANGUAGES.map(lang=>[lang,lang===source?text:'']))});
  if(cues.length>MAX_CUES)throw Error('Maximum 1,000 cues.');
 }
 if(!cues.length)throw Error('No valid timed captions found.');
 return {schema:'lityfied-localization/v1',source,cues};
}
export function validateProject(project){
 if(!project||project.schema!=='lityfied-localization/v1'||!LANGUAGES.includes(project.source)||!Array.isArray(project.cues)||!project.cues.length||project.cues.length>MAX_CUES)throw Error('Not a valid local caption project.');
 let prev=-1;const cues=project.cues.map(c=>{
  if(!c||!Number.isInteger(c.start)||!Number.isInteger(c.end)||c.start<0||c.start<prev||c.end<=c.start||c.end>MAX_MS)throw Error('Invalid project timing.');
  prev=c.start;return{start:c.start,end:c.end,translations:Object.fromEntries(LANGUAGES.map(lang=>[lang,assertText(c.translations?.[lang],true)]))};
 });
 const result={schema:project.schema,source:project.source,cues};if(new TextEncoder().encode(JSON.stringify(result)).length>MAX_BYTES)throw Error('Project exceeds 1 MiB.');return result;
}
export function updateCue(project,index,lang,text){
 if(!LANGUAGES.includes(lang)||!Number.isInteger(index)||!project.cues[index])throw Error('Select a language and cue.');
 project.cues[index].translations[lang]=assertText(text.replace(/\r\n?/g,'\n'),true);
}
export function status(project,lang){return project.cues.reduce((n,c)=>n+Number(Boolean(c.translations[lang]?.trim())),0);}
export function exportCaption(project,lang,format){
 if(!LANGUAGES.includes(lang)||!['srt','vtt'].includes(format))throw Error('Unsupported export.');
 const p=validateProject(project);if(status(p,lang)!==p.cues.length)throw Error('Complete every cue in this language before export.');
 const sep=format==='srt'?',':'.';const lines=p.cues.map((c,i)=>(format==='srt'?String(i+1)+'\n':'')+fmt(c.start,sep)+' --> '+fmt(c.end,sep)+'\n'+c.translations[lang]);
 return(format==='vtt'?'WEBVTT\n\n':'')+lines.join('\n\n')+'\n';
}
export function exportProject(project){return JSON.stringify(validateProject(project));}
export function importProject(text){if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('Project file exceeds 1 MiB.');return validateProject(JSON.parse(text));}
