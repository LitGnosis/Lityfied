const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const publicDir = path.resolve(__dirname, '../public');
const html = fs.readFileSync(path.join(publicDir, 'universe/tv.html'), 'utf8');
const code = fs.readFileSync(path.join(publicDir, 'universe/lityfied-tv.js'), 'utf8');
class Control extends EventTarget {
  setAttribute(name, value) { this[name] = value; }
}
const ids = ['player','captions','status','now','direct','continuous','next','next-button','controls'];
const controls = Object.fromEntries(ids.map(k => [k,new Control()]));
const { player, captions, status, now, direct, continuous, next } = controls;
player.pause = () => {};
player.load = () => {};
player.play = () => Promise.resolve();
captions.track = { mode: 'showing' };
const buttons = [new Control(),new Control(),new Control()];
const root = {
  querySelector: id => controls[id.replace('#lityfied-tv-','')],
  querySelectorAll: () => buttons
};
const document = new EventTarget();
document.getElementById = () => root;
vm.runInNewContext(code,{document});
const fire = (control,type) => control.dispatchEvent(new Event(type));
assert.match(html, /<input id="lityfied-tv-continuous" type="checkbox">/);
assert.match(next.textContent,/Lityfied Studio Ident/);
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
assert.match(fs.readFileSync(path.join(publicDir,captions.src),'utf8'),/^WEBVTT/);
assert.equal(captions.track.mode,'showing');
assert.equal(controls['next-button'].disabled,true);
fire(player,'ended');
assert.match(status.textContent,/Finished: Vespera/);
player.error = {code:2};
fire(player,'error');
assert.match(status.textContent,/Vespera and the Seventh Window could not load/);
fire(buttons[0],'click');
assert.match(now.textContent,/The Borrowed Door/);
assert.equal(controls['next-button'].disabled,false);
console.log('Lityfied TV: opt-in, next, no loop, captions, direct media and recovery passed');
