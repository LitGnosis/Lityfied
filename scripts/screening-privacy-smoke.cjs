'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const setup=require('node:vm');
const page=fs.readFileSync(path.join(__dirname,'../public/universe/tv.html'),'utf8');
const source=page.match(/<script>([\s\S]*?)<\/script>/)[1];
function mount(mode='normal',initial=null){
 const events=()=>({handlers:{},addEventListener(k,f){this.handlers[k]=f;}});
 const toggle=events(), clear=events(), output={textContent:''};
 const video=Object.assign(events(),{dataset:{resumeId:'teaser'},duration:28,currentTime:0,readyState:0,querySelector:()=>null});
 const elements={'resume-watch':toggle,'clear-watch':clear,'watch-status':output};
 let raw=initial, result=[];
 const localStorage={getItem:()=>raw,removeItem(){if(mode!=='normal')throw Error();raw=null;},setItem(k,newValue){result.push(newValue);if(mode==='blocked')throw Error();raw=newValue;}};
 setup.runInNewContext(source,{document:{getElementById:id=>elements[id],querySelectorAll:()=>[video]},localStorage});
 return {toggle,clear,output,video,result,value:()=>raw};
}
const stored='{"enabled":true,"positions":{"teaser":8}}';
const fresh=mount();fresh.video.currentTime=7;fresh.video.handlers.pause();assert.equal(fresh.result.length,0);
fresh.toggle.checked=true;fresh.toggle.handlers.change();fresh.video.handlers.pause();assert.equal(JSON.parse(fresh.value()).positions.teaser,7);
const healthy=mount('normal',stored);healthy.video.handlers.loadedmetadata();assert.equal(healthy.video.currentTime,8);
healthy.clear.handlers.click();assert.equal(healthy.toggle.checked,false);assert.equal(healthy.value(),null);
const fallback=mount('remove-error',stored);fallback.clear.handlers.click();assert.equal(fallback.toggle.checked,false);assert.equal(JSON.parse(fallback.value()).enabled,false);
const blocked=mount('blocked',stored);blocked.toggle.checked=false;blocked.toggle.handlers.change();blocked.video.currentTime=9;blocked.video.handlers.pause();
assert.equal(blocked.toggle.checked,false);assert.ok(blocked.output.textContent.includes('off on this page'));assert.equal(blocked.result.length,1);
assert.match(page,/<video[^>]*aria-labelledby="studio-teaser-title"[^>]*>/);
assert.match(page,/<h2 id="studio-teaser-title">/);
console.log('Screening playback tests pass: opt-in, resume, clear, failure-safe opt-out and teaser accessibility.');
