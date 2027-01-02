import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import controls from '../public/universe/tv-device-controls.js';
const state={active:false,hidden:false,editing:false,dialogOpen:false};
const choose=(ev,st={})=>controls.action(ev,{...state,...st});
test('only explicit remote playback keys control scheduled TV; no repeats, ordinary keys or hidden autoplay',()=>{
 assert.equal(choose({key:'MediaPlayPause'}),'join');
 assert.equal(choose({key:'MediaPlayPause'},{active:true}),'stop');
 assert.equal(choose({key:'Unidentified',keyCode:179}),'join');
 assert.equal(choose({key:'',keyCode:179},{active:true}),'stop');
 assert.equal(choose({key:'MediaPlay'},{active:true}),'consume');
 assert.equal(choose({key:'MediaPause'}),'consume');
 assert.equal(choose({key:'MediaStop'},{active:true}),'stop');
 assert.equal(choose({key:'MediaPlayPause',repeat:true}),'consume');
 for(const ev of [{key:'ArrowRight'},{key:'Enter'},{key:'Escape'},{key:'Backspace',keyCode:4},{key:'Home'},{key:'MediaRewind',keyCode:227},{key:'MediaFastForward',keyCode:228},{key:'MediaPlayPause',ctrlKey:true},{key:'MediaPlayPause',defaultPrevented:true},{key:'MediaPlayPause',shiftKey:true}])assert.equal(choose(ev),null);
 for(const st of [{hidden:true},{editing:true},{dialogOpen:true}])assert.equal(choose({key:'MediaPlayPause'},st),null);
});
test('hidden ordinary TV playback releases its source; explicitly chosen PiP or AirPlay not interrupted',()=>{
 const s={active:true,hidden:true,pictureInPicture:false,wireless:false};assert.equal(controls.suspend(s),true);
 for(const st of [{active:false},{hidden:false},{pictureInPicture:true},{wireless:true}])assert.equal(controls.suspend({...s,...st}),false);
});
test('helper is loaded only on the TV-mode page; no scheduled lineup or source changes',async()=>{
 const tv=await readFile(new URL('../public/universe/tv-mode.html',import.meta.url),'utf8');
 const live=await readFile(new URL('../public/universe/live-guide.html',import.meta.url),'utf8');
 const guide=await readFile(new URL('../public/universe/live-guide.js',import.meta.url),'utf8');
 assert.ok(tv.indexOf('/universe/tv-device-controls.js')<tv.indexOf('/universe/live-guide.js'));
 assert.ok(!live.includes('/universe/tv-device-controls.js'));
 assert.match(guide,/document\.body\.classList\.contains\('tv-mode'\)\?window\.LityfiedTVControls:null/);
 assert.match(guide,/tvControls\?\.suspend[\s\S]*?stop\('TV playback stopped while the page was hidden/);
 assert.match(guide,/if\(action\)\{ev\.preventDefault\(\);if\(action==='stop'\)stop[\s\S]*?else if\(action==='join'\)join\.click\(\)/);
 assert.match(tv,/returning never starts playback automatically/);
});
