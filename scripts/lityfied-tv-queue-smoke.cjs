const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const publicDir = path.resolve(__dirname, '../public');
const html = fs.readFileSync(path.join(publicDir, 'universe/tv.html'), 'utf8');
const code = fs.readFileSync(path.join(publicDir, 'universe/lityfied-tv.js'), 'utf8');
class Control extends EventTarget {
  constructor() { super(); this.dataset={}; this.track={mode:'disabled'}; }
  setAttribute(name, value) { this[name] = value; }
  getAttribute(name) { return this[name]; }
  cloneNode() { const c = new Control(); c.id=this.id; return c; }
  replaceWith(next) { controls[this.id]=next; }
  remove() { controls[this.id]=null; }
  focus() { this.focused=true; }
  append(...children) { this.children=children; }
  after(...children) { this.afterNodes=children; }
  replaceChildren(...children) { this.children=children; }
}
const ids = ['player','captions','captions-es','share','title-page','status','now','direct','continuous','next','next-button','retry','controls'];
const controls = Object.fromEntries(ids.map(k => {const c=new Control();c.id=k;return [k,c];}));
const { player, captions, status, now, direct, continuous, next } = controls;
player.pause = () => {};
player.load = () => {};
player.appendChild = next => { controls[next.id]=next; };
player.play = () => Promise.resolve();
const staticSource = new Control();
player.querySelector = selector => selector==='source' ? staticSource : null;
player.hasAttribute = name => player[name]!==undefined;
player.currentTime=0;
captions.track = { mode: 'showing' };
const buttons = Array.from({length:4},()=>new Control());
['borrowed-door','studio-ident','vespera-seventh-window','programming-episode-one'].forEach((slug,i)=>buttons[i].dataset.tvSlug=slug);
const root = {
  querySelector: id => controls[id.replace('#lityfied-tv-','')],
  querySelectorAll: () => buttons
};
const document = new EventTarget();
document.getElementById = () => root;
document.createElement = () => new Control();
const Option = function(textContent,value){return {textContent,value};};
const timerAPI = {setTimeout:()=>1,clearTimeout:()=>{}};
const mockWindow = search => ({location:{search},addEventListener:()=>{}});
vm.runInNewContext(code,{document,window:mockWindow(''),URLSearchParams,Option,...timerAPI});
const fire = (control,type) => control.dispatchEvent(new Event(type));
assert.match(html, /<input id="lityfied-tv-continuous" type="checkbox">/);
assert.match(next.textContent,/Lityfied Studio Ident/);
fire(staticSource,'error');
assert.equal(controls.retry.hidden,false);
assert.match(status.textContent,/The Borrowed Door could not load/);
fire(controls.retry,'click');
assert.match(status.textContent,/Retrying: The Borrowed Door/);
fire(player,'ended');
assert.match(status.textContent,/Finished: The Borrowed Door/);
fire(controls['next-button'],'click');
assert.match(now.textContent,/Lityfied Studio Ident/);
assert.equal(buttons[1]['aria-pressed'],'true');
continuous.checked = true;
fire(player,'ended');
assert.match(now.textContent,/Vespera and the Seventh Window/);
assert.match(direct.href,/short.mp4$/);
assert.ok(fs.statSync(path.join(publicDir,direct.href)).size > 1000);
assert.match(fs.readFileSync(path.join(publicDir,controls.captions.src),'utf8'),/^WEBVTT/);
assert.equal(controls.captions.track.mode,'showing');
assert.equal(controls['next-button'].disabled,false);
controls['captions-es'].track.mode='showing';
fire(player,'ended');
assert.match(now.textContent,/The Programming/);
assert.match(direct.href,/programming-episode-one\/episode.mp4$/);
assert.match(controls.share.href,/title=programming-episode-one/);
assert.equal(controls['title-page'].href,'/universe/watch-programming-episode-one.html');
assert.equal(controls['captions-es'],null);
assert.equal(controls['next-button'].disabled,true);
assert.equal(controls.captions.track.mode,'showing');
fire(player,'ended');
assert.match(status.textContent,/Finished: The Programming/);
player.error = {code:2};
fire(player,'error');
assert.match(status.textContent,/The Programming.*could not load/);
assert.equal(controls.retry.hidden,false);
player.error=null;
fire(controls.retry,'click');
assert.match(status.textContent,/Retrying: The Programming/);
assert.equal(player.focused,true);
fire(buttons[0],'click');
assert.match(now.textContent,/The Borrowed Door/);
assert.equal(controls['next-button'].disabled,false);
assert.ok(controls['captions-es']);
assert.equal(controls['captions-es'].track.mode,'disabled');
let launches=0;player.play=()=>{launches++;return Promise.resolve();};
vm.runInNewContext(code,{document,window:mockWindow('?title=programming-episode-one'),URLSearchParams,Option,...timerAPI});
assert.equal(launches,0);
assert.match(now.textContent,/The Programming/);
assert.match(direct.href,/programming-episode-one\/episode.mp4$/);
assert.equal(controls['captions-es'],null);
console.log('Lityfied TV: opt-in, next, no loop, language-track availability, direct media, deep link, recovery passed');
