import {LANGUAGES,MAX_BYTES,parseCaption,exportCaption,exportProject,importProject,updateCue,status} from './localization-core.mjs';
const names={en:'English',es:'Español',pt:'Português',fr:'Français',hi:'हिन्दी',ar:'العربية'},$=id=>document.getElementById(id);
let project=null,language='en',index=0,dirty=false,loadToken=0;
function notice(text){$('notice').textContent=text;}
function requireSaved(){if(dirty){notice('Apply the edited cue text before changing views or exporting.');return false;}return true;}
function display(){
 $('workspace').hidden=!project;if(!project)return;const cue=project.cues[index];
 $('cue').value=String(index);$('prev').disabled=index===0;$('next').disabled=index===project.cues.length-1;
 $('timing').textContent='Cue '+(index+1)+' / '+project.cues.length+' · '+(cue.start/1000).toFixed(3)+'s → '+(cue.end/1000).toFixed(3)+'s';
 $('original').textContent=cue.translations[project.source];$('original').dir=project.source==='ar'?'rtl':'auto';
 $('translation').value=cue.translations[language];$('translation').dir=language==='ar'?'rtl':'auto';$('translation').lang=language;$('language-label').textContent=names[language]+' caption text';
 for(const b of $('languages').children)b.setAttribute('aria-pressed',String(b.dataset.lang===language));
 $('progress').textContent=status(project,language)+' / '+project.cues.length+' cues completed';dirty=false;
}
function install(p){project=p;language=p.source;index=0;dirty=false;$('cue').replaceChildren(...project.cues.map((_,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent='Cue '+(i+1);return o;}));notice(project.cues.length+' timed cues loaded; no data uploaded.');display();}
for(const lang of LANGUAGES){const b=document.createElement('button');b.type='button';b.dataset.lang=lang;b.textContent=lang.toUpperCase()+' · '+names[lang];b.addEventListener('click',()=>{if(requireSaved()){language=lang;display();}});$('languages').append(b);}
function loadText(text,fileName=''){try{install(fileName.toLowerCase().endsWith('.json')?importProject(text):parseCaption(text,$('source').value));}catch(e){notice(e.message);}}
$('load').addEventListener('click',()=>{if(requireSaved()){loadToken++;loadText($('input').value);}});
$('file').addEventListener('change',async()=>{const f=$('file').files?.[0],token=++loadToken;if(!f||!requireSaved())return;if(f.size>MAX_BYTES){notice('File exceeds the 1 MiB limit.');return;}try{const text=await f.text();if(token===loadToken)loadText(text,f.name);}catch{notice('Could not open that file.');}});
$('reset').addEventListener('click',()=>{loadToken++;project=null;dirty=false;$('input').value='';$('file').value='';$('translation').value='';$('original').textContent='';$('cue').replaceChildren();notice('Workspace cleared.');display();});
$('translation').addEventListener('input',()=>{dirty=true;});$('save').addEventListener('click',()=>{try{updateCue(project,index,language,$('translation').value);notice('Cue saved in memory only.');display();}catch(e){notice(e.message);}});
function go(i){if(requireSaved()){index=i;display();}else $('cue').value=String(index);}
$('prev').addEventListener('click',()=>go(index-1));$('next').addEventListener('click',()=>go(index+1));$('cue').addEventListener('change',()=>go(Number($('cue').value)));
function download(name,data,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
for(const ext of ['srt','vtt'])$(ext).addEventListener('click',()=>{if(!requireSaved())return;try{download('captions-'+language+'.'+ext,exportCaption(project,language,ext),ext==='vtt'?'text/vtt;charset=utf-8':'text/plain;charset=utf-8');notice('Local '+language.toUpperCase()+' '+ext.toUpperCase()+' download prepared.');}catch(e){notice(e.message);}});
$('project').addEventListener('click',()=>{if(!requireSaved())return;try{download('lityfied-localization.json',exportProject(project),'application/json');notice('Local project download prepared.');}catch(e){notice(e.message);}});
