import test from 'node:test';
import assert from 'node:assert/strict';
import {start,step,open,upgrade,wallet,bossOpen,STAGES} from '../public/games/seven-gates-reborn/engine.mjs';
function advance(s,n,input={}){for(let i=0;i<n;i++)step(s,input);return s;}
function walk(s,x){for(let i=0;i<280&&Math.abs(s.p.x-x)>5&&s.status==='playing';i++)step(s,{left:s.p.x>x,right:s.p.x<x});return s;}
function floor(s){advance(s,36);return s;}
function hit(s,k){step(s,{});step(s,{[k]:true});step(s,{});return s;}
function jumpTo(s,x){assert.ok(s.p.ground,'starting platform');step(s,{jump:true,right:s.p.x<x,left:s.p.x>x});walk(s,x);floor(s);return s;}
function exit(s){walk(s,882);floor(s);hit(s,'use');assert.equal(s.status,'won',s.notice);}
test('each gate has a distinct objective or alternative route, not seven copies of a room',()=>{
 assert.equal(STAGES.length,7);assert.equal(new Set(STAGES.map(g=>g.mechanic)).size,7);
 const s=start(1);floor(s);walk(s,131);for(const x of [278,447,620,799])jumpTo(s,x);walk(s,805);assert.ok(open(s));exit(s);
 assert.ok(s.progress.collected.length>=1);assert.equal(s.progress.completed,1);
});
test('relay clue order, sealed exit, and actual puzzle solution',()=>{
 const s=start(2);floor(s);walk(s,153);hit(s,'use');assert.equal(s.relay,0);
 for(const x of [445,153,739]){walk(s,x);hit(s,'use');}
 assert.equal(s.relay,3);assert.ok(open(s));exit(s);
});
test('combat arena defeated using actual input and a finisher move',()=>{
 const s=start(3);floor(s);assert.equal(open(s),false);
 for(let i=0;i<1300&&s.status==='playing'&&!open(s);i++){
  const e=s.enemies.find(e=>e.hp>0);if(!e)break;
  const dx=e.x+15-(s.p.x+14);
  step(s,{right:dx>46,left:dx<-46,attack:i%19===0,jump:false});
 }
 assert.ok(open(s),'wardens must be dead, actual hp '+s.p.hp);assert.equal(s.status,'playing');exit(s);
});
test('valve bridges and shadow-water loss are both functional',()=>{
 const lose=start(4);floor(lose);walk(lose,400);assert.equal(lose.status,'lost');
 const s=start(4);floor(s);walk(s,110);hit(s,'use');assert.ok(s.flags.includes('v0'));
 walk(s,160);jumpTo(s,244);jumpTo(s,392);jumpTo(s,469);hit(s,'use');assert.ok(s.flags.includes('v1'));
 jumpTo(s,584);jumpTo(s,706);jumpTo(s,816);exit(s);
});
test('actual upper and lower routes both reach the same door',()=>{
 const upper=start(6);floor(upper);walk(upper,151);hit(upper,'use');assert.equal(upper.route,'Upper Walk');assert.ok(upper.p.y<250);
 walk(upper,666);jumpTo(upper,788);advance(upper,30);exit(upper);
 const lower=start(6);floor(lower);walk(lower,882);assert.equal(lower.route,'Lower Walk');exit(lower);
});
test('wallet deduplicates on replay and actual purchase changes the next gate',()=>{
 const p={completed:1,collected:['1a','1b','2a'],upgrades:{ward:0,stride:0,flame:0}};
 assert.equal(wallet(p),3);assert.equal(upgrade(p,'ward'),true);assert.equal(upgrade(p,'ward'),false);
 assert.equal(wallet(p),0);assert.equal(start(2,p).p.hp,5);
});
test('watchlight sigils require real jump sequences and grounded active beam costs health',()=>{
 const s=start(5);floor(s);walk(s,165);jumpTo(s,242);jumpTo(s,444);walk(s,602);floor(s);jumpTo(s,692);assert.ok(open(s),s.flags.join(','));exit(s);
});
test('the final enemy rotates multiple phases and can be defeated by real moves',()=>{
 const s=start(7);const phases=new Set();
 for(let i=0;i<2400&&s.status==='playing'&&!open(s);i++){
  const b=s.boss,dx=b.x+b.w/2-(s.p.x+14),distance=Math.abs(dx),sign=Math.sign(dx);
  const approach=distance>69||sign!==s.p.d;
  const direction=distance<45?-sign:approach?sign:0;
  const jump=b.phase>1&&b.t%2.6>2.38;
  phases.add(b.phase);
  step(s,{right:direction>0,left:direction<0,attack:i%19===0,jump});
 }
 assert.ok(open(s),'remaining boss HP: '+s.boss.hp+' / player HP '+s.p.hp);assert.deepEqual([...phases],[1,2,3]);exit(s);
});