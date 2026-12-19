import {chapterSample} from '../data/books.js';
import {digitalEditions,editionUrl} from '../config/live-endpoints.js';
export function setupBookSample(){
 const excerpt=document.getElementById('chapter-excerpt'),audio=document.getElementById('chapter-audio'),listen=document.getElementById('listen-sample'),ambient=document.getElementById('ambient-sample'),status=document.getElementById('sample-status');
 document.getElementById('chapter-source').textContent=chapterSample.source;
 for(const paragraph of chapterSample.paragraphs){const p=document.createElement('p');p.textContent=paragraph;excerpt.append(p);}
 const url=editionUrl('sample',digitalEditions.core.sample);
 let context=null,oscillators=[],timer;
 function stopAmbient(){clearTimeout(timer);for(const o of oscillators){try{o.stop();}catch{}}oscillators=[];if(context){context.close().catch(()=>{});context=null;}ambient.setAttribute('aria-pressed','false');ambient.textContent='Play optional reading ambience';}
 function fallback(){audio.pause();audio.hidden=true;audio.removeAttribute('src');listen.hidden=true;status.textContent='Narrated sample is not available. Read the chapter excerpt or play optional ambience (not narration).';}
 if(url){listen.hidden=false;audio.addEventListener('error',fallback);listen.addEventListener('click',async()=>{listen.disabled=true;stopAmbient();try{if(!audio.src){const response=await fetch(url,{method:'HEAD',cache:'no-store'});if(!response.ok||!/^audio\//i.test(response.headers.get('content-type')||''))throw Error();audio.src=url;}audio.hidden=false;await audio.play();status.textContent='Playing narrated sample.';}catch{fallback();}finally{listen.disabled=false;}});}
 else fallback();
 ambient.addEventListener('click',async()=>{if(context){stopAmbient();status.textContent='Reading ambience stopped.';return;}try{audio.pause();const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error();context=new C();await context.resume();const gain=context.createGain();gain.gain.setValueAtTime(0,context.currentTime);gain.gain.linearRampToValueAtTime(.025,context.currentTime+1);gain.connect(context.destination);for(const frequency of [110,164.81]){const o=context.createOscillator();o.type='sine';o.frequency.value=frequency;o.connect(gain);o.start();oscillators.push(o);}ambient.setAttribute('aria-pressed','true');ambient.textContent='Stop reading ambience';status.textContent='Optional reading ambience playing — not audiobook narration.';timer=setTimeout(()=>{stopAmbient();status.textContent='Reading ambience ended.';},60000);}catch{stopAmbient();status.textContent='Audio is unavailable on this browser. The excerpt remains readable.';}});
 audio.addEventListener('play',stopAmbient);window.addEventListener('pagehide',stopAmbient);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAmbient();});
}
