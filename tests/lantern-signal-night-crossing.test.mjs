import test from 'node:test';
import assert from 'node:assert/strict';
import {start,act,path,gateOpen,walkable,radius,litTile,CHAPTERS,ENDINGS} from '../public/games/lantern-signal-night-crossing/engine.mjs';
function go(s,x,y){const p=path(s,{x,y});assert.ok(p,'target '+x+','+y+' reachable');for(const m of p)act(s,m);assert.equal(s.status,'run','survive travel: '+s.message);assert.deepEqual(s.p,{x,y});return s;}
function bright(s){act(s,'light');return s;}
test('light selection, limited oil and actual blackout loss',()=>{
 const s=start();const d=start();
 assert.equal(CHAPTERS.length,3);assert.equal(radius(s),2);bright(s);assert.equal(radius(s),4);
 act(s,'right');act(d,'right');act(s,'right');act(d,'right');assert.ok(s.oil<d.oil);
 const q=start();for(let i=0;i<410;i++)act(q,'wait');assert.equal(q.oil,0);assert.equal(q.hp,5);
 go(q,4,10);for(let i=0;i<30;i++)act(q,'wait');
 assert.equal(q.status,'lost');assert.equal(q.ending,'blown');assert.equal(start().hp,5);
});
test('movement changes enemy distance, bright repel and flash cost oil',()=>{
 const s=bright(start());go(s,4,6);assert.equal(litTile(s,{x:6,y:6}),false);go(s,7,4);assert.ok(s.shadows.some((p,i)=>p.x!==s.g.threats[i].x||p.y!==s.g.threats[i].y));
 const o=s.oil;act(s,'flash');assert.ok(s.oil<o-4);
 assert.ok(s.events.includes('flash'));
});
test('all three districts: rescue, dial puzzle, pump bridges, powered ending',()=>{
 const a=bright(start(1));assert.equal(gateOpen(a),false);
 go(a,3,6);go(a,3,2);act(a,'use');assert.deepEqual(a.rescued,['mina']);
 go(a,7,3);act(a,'use');assert.equal(gateOpen(a),false);act(a,'use');
 go(a,8,9);go(a,14,8);go(a,13,5);act(a,'use');assert.equal(gateOpen(a),true);
 go(a,14,3);go(a,15,2);act(a,'use');assert.equal(a.status,'crossed');
 const b=bright(start(2,a.rescued));assert.equal(walkable(b,{x:6,y:6}),false);
 go(b,4,8);go(b,4,6);act(b,'use');assert.equal(walkable(b,{x:6,y:6}),true);assert.equal(walkable(b,{x:10,y:6}),false);
 go(b,9,10);go(b,13,8);go(b,13,6);act(b,'use');assert.equal(walkable(b,{x:10,y:6}),true);
 go(b,14,2);go(b,14,1);act(b,'use');assert.deepEqual(b.rescued,['mina','oren']);go(b,15,10);act(b,'use');assert.equal(b.status,'crossed');
 const c=bright(start(3,b.rescued));go(c,4,11);go(c,6,6);go(c,9,2);go(c,15,2);act(c,'use');
 go(c,10,2);const before=c.oil;act(c,'use');assert.equal(c.status,'won');assert.equal(c.ending,'beacon');assert.equal(c.oil,before-12);
 assert.deepEqual(c.rescued,['mina','oren','nyra']);
});
test('quiet stair actually bypasses beacon qualification and changes ending',()=>{
 const s=bright(start(3));go(s,10,2);act(s,'use');assert.equal(s.status,'run');assert.match(s.message,/at least two/);
 go(s,15,9);go(s,15,11);act(s,'use');assert.equal(s.status,'won');assert.equal(s.ending,'quiet');assert.equal(s.paid,0);
 assert.notEqual(ENDINGS.quiet.note,ENDINGS.beacon.note);
});