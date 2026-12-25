import {makeMotionManifest} from './motion-bridge-core.mjs';
export const SCHEMA='lityfied-story-director/v1',MAX_CAST=6,MAX_SHOTS=6,MAX_BYTES=65536;
const clean=(s,max,optional=false)=>{if(typeof s!=='string'||s.length>max||/[\x00-\x1f\x7f]/.test(s)||(!optional&&!s.trim()))throw Error('Invalid or missing project text.');return s.trim();};
const id=s=>{if(typeof s!=='string'||!/^[-a-z0-9]{1,24}$/.test(s))throw Error('Invalid identifier.');return s;};
export function validateProject(raw){
 if(!raw||raw.schema!==SCHEMA||!['9:16','16:9'].includes(raw.aspect)||!Array.isArray(raw.cast)||raw.cast.length>MAX_CAST||!raw.cast.length||!Array.isArray(raw.shots)||!raw.shots.length||raw.shots.length>MAX_SHOTS)throw Error('Invalid project format or cast/shot count.');
 const cast=raw.cast.map(c=>({id:id(c.id),name:clean(c.name,50),appearance:clean(c.appearance,250),wardrobe:clean(c.wardrobe,150),voice:clean(c.voice,120,true)}));
 const ids=new Set(cast.map(c=>c.id));if(ids.size!==cast.length)throw Error('Duplicate cast identifier.');
 const shots=raw.shots.map(s=>{if(!Array.isArray(s.cast)||s.cast.length>MAX_CAST||s.cast.some(c=>!ids.has(c))||new Set(s.cast).size!==s.cast.length||!Number.isInteger(s.duration)||s.duration<1||s.duration>5||!(s.speaker===''||ids.has(s.speaker)&&s.cast.includes(s.speaker)))throw Error('Invalid shot cast, duration or speaker.');
 return {id:id(s.id),name:clean(s.name,80),cast:s.cast.slice(),speaker:s.speaker,duration:s.duration,location:clean(s.location,180),camera:clean(s.camera,100),action:clean(s.action,400),dialogue:clean(s.dialogue,220,true)};});
 if(new Set(shots.map(s=>s.id)).size!==shots.length)throw Error('Duplicate shot identifier.');
 return {schema:SCHEMA,title:clean(raw.title,100),aspect:raw.aspect,style:clean(raw.style,180),world:clean(raw.world,200),cast,shots};
}
export function parseProject(text){if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('Project file exceeds 64 KiB.');return validateProject(JSON.parse(text));}
export function shotPrompt(project,shot){
 const people=shot.cast.map(key=>{const c=project.cast.find(c=>c.id===key);return c.name+': '+c.appearance+'; wardrobe '+c.wardrobe+'.';});
 const prompt=[project.style+'.',project.world+'.',shot.location+'.',...people,shot.camera+'.',shot.action+'.','Consistent face, wardrobe and lighting.'].join(' ');
 if(prompt.length>1600)throw Error('Shot prompt exceeds 1,600 characters; shorten cast or scene descriptions.');
 return prompt;
}
export function prompts(project){const p=validateProject(project);return p.shots.map(s=>shotPrompt(p,s));}
function clock(s){return new Date(s*1000).toISOString().slice(11,23).replace('.',',');}
export function captions(project){const p=validateProject(project);let at=0,n=0;return p.shots.map(s=>{const start=at;at+=s.duration;if(!s.dialogue)return '';const speaker=p.cast.find(c=>c.id===s.speaker);return (++n)+'\n'+clock(start)+' --> '+clock(at)+'\n'+(speaker?speaker.name+': ':'')+s.dialogue+'\n';}).filter(Boolean).join('\n');}
export function motionPack(project,rightsConfirmed){const p=validateProject(project);return makeMotionManifest({title:p.title,aspect:p.aspect,prompts:prompts(p).join('\n'),rightsConfirmed});}
export function sampleProject(){return {schema:SCHEMA,title:'The Price of Yes',aspect:'9:16',style:'Photorealistic neo-noir micro-drama, restrained cinema lighting, warm amber and cool blue contrast',world:'A fictional modern city, one rainy evening, realistic restrained performances',cast:[{id:'naya',name:'Naya',appearance:'Adult woman, deep brown skin, natural short coils, dark brown eyes, composed expression',wardrobe:'Charcoal blazer, simple gold stud earrings',voice:'Calm, deliberate, natural pauses'},{id:'marcus',name:'Marcus',appearance:'Adult man, olive skin, dark slicked-back hair, trimmed beard',wardrobe:'Navy suit, open white collar',voice:'Polished, quietly insistent'}],shots:[
 {id:'s1',name:'The offer',cast:['naya','marcus'],speaker:'marcus',duration:5,location:'Rain-streaked glass office, late evening',camera:'Medium two-shot, slow dolly in',action:'Marcus slides a folder across the desk. Naya looks at it without touching it.',dialogue:'You owe me this one.'},
 {id:'s2',name:'The pressure',cast:['marcus'],speaker:'marcus',duration:5,location:'Same office, amber desk lamp',camera:'Tight portrait, shallow depth of field',action:'Marcus leans forward with a rehearsed smile; rain flickers behind him.',dialogue:'After everything I did for you.'},
 {id:'s3',name:'The pause',cast:['naya'],speaker:'',duration:5,location:'Same office, blue window light',camera:'Close-up, restrained slow push',action:'Naya breathes, studies the unsigned folder, keeps both hands relaxed.',dialogue:''},
 {id:'s4',name:'The boundary',cast:['naya'],speaker:'naya',duration:5,location:'Same office, blue window light',camera:'Eye-level portrait, still camera',action:'Naya looks up calmly and pushes the folder back.',dialogue:'Gratitude is not a debt contract.'},
 {id:'s5',name:'The mask slips',cast:['marcus'],speaker:'marcus',duration:5,location:'Same office, amber desk lamp',camera:'Medium close-up, slight lateral tracking',action:'Marcus loses his smile and glances toward the door.',dialogue:'You have changed.'},
 {id:'s6',name:'The exit',cast:['naya'],speaker:'naya',duration:5,location:'Same office doorway, rain beyond',camera:'Wide silhouette, gentle tracking back',action:'Naya rises, leaves the folder untouched and steps into the hallway.',dialogue:'No. I stopped bargaining with my peace.'}
 ]};}
