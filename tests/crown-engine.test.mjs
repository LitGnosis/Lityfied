import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES,pool,GATES,starter,legalDeck,create,availability,deploy,setStance,step} from '../public/games/crown-of-sovereignty/engine.mjs';
const [v,s,b]=Object.values(starter);
const advance=(game,time,cpu=false)=>{for(let i=0;i<time*10&&!game.finished;i++)step(game,.1,{cpu});};
test('all six-card starters viable, energy, cooldown, lane and territorial defenses',()=>{
 assert.ok([v,s,b].every(legalDeck));assert.equal(legalDeck(['warden','warden', ...v.slice(2)]),false);
 const g=create(v,b,1);
 assert.equal(deploy(g,0,'warden',1),true);assert.equal(g.players[0].energy,1);
 assert.match(availability(g,0,'warden',1),/Cooldown/);
 assert.match(availability(g,0,'smith',0),/Need/);
 assert.ok(setStance(g,0,1,true));advance(g,8);
 assert.ok(g.units[0].pos>21&&g.units[0].pos<23);
 assert.ok(setStance(g,0,1,false));advance(g,10);
 assert.ok(g.units[0].pos>47);assert.equal(g.gate.owner,0);
 assert.equal(g.players[0].captures,1);
});
test('all three gates relocate, Lantern resource gain, Mirror armor and discount, Storm speed',()=>{
 const x=create(v,b,1),y=create(v,b,2);
 x.gate.owner=0;advance(x,4);advance(y,4);
 assert.ok(x.players[0].energy>y.players[0].energy+1);
 let lane=x.gate.lane;advance(x,20);assert.notEqual(x.gate.lane,lane);assert.equal(GATES[x.gate.type].id,'mirror');
 lane=x.gate.lane;advance(x,24);assert.notEqual(x.gate.lane,lane);assert.equal(GATES[x.gate.type].id,'storm');
 const m=create(v,b,4);m.gate.owner=0;m.gate.type=1;m.players[0].energy=5;
 assert.ok(deploy(m,0,'warden',1));assert.ok(deploy(m,0,'veil',1));assert.equal(m.players[0].energy,1);
 assert.equal(m.units[0].shield,6);assert.equal(m.players[0].veil,7);
 const r=create(v,b,5),t=create(v,b,5);
 r.gate.owner=0;r.gate.type=2;t.gate.owner=null;
 deploy(r,0,'warden',1);deploy(t,0,'warden',1);advance(r,3);advance(t,3);
 assert.ok(r.units[0].pos>t.units[0].pos+2);
});
test('Pulse selects enemy clusters; Signal Bind actually freezes their advance',()=>{
 const g=create(v,s,7),j=create(s,v,7);
 deploy(g,1,'strider',0);g.players[0].energy=6;assert.ok(deploy(g,0,'pulse',0));
 assert.equal(g.units[0].hp,pool.strider.hp-8);
 deploy(j,1,'lantern',2);j.players[0].energy=6;assert.ok(deploy(j,0,'roots',2));const before=j.units[0].pos;
 advance(j,3);assert.equal(j.units[0].pos,before);advance(j,4);assert.ok(j.units[0].pos<before);
});
function policy(g){
 const L=[0,1,2].map(i=>({i,num:g.units.filter(u=>u.lane===i&&u.side===0).length,f:g.units.filter(u=>u.lane===i&&u.side===1).length}))
 .sort((a,b)=>(a.num-a.f)-(b.num-b.f)||Number(b.i===g.gate.lane)-Number(a.i===g.gate.lane));
 for(const {i} of L){const pick=['pulse','smith','warden','seer','lantern'].find(c=>!availability(g,0,c,i));if(pick){deploy(g,0,pick,i);break;}}
}
test('tactical input wins against CPU, idling loses; active mixed seed duration and objective results',()=>{
 const active=create(v,s,1),idle=create(v,s,1);
 while(!active.finished){if(active.time%3===0)policy(active);step(active,.1);}
 while(!idle.finished)step(idle,.1);
 assert.equal(active.winner,0);assert.equal(idle.winner,1);
 assert.ok(active.players[0].deployed>=25&&active.players[0].casts>2&&active.players[0].captures>2);
 assert.ok(active.time>=180&&active.time<=300);
 const tied=create(v,b,8);tied.time=RULES.seconds-.1;tied.players[0].captures=1;step(tied,.1,{cpu:false});
 assert.equal(tied.winner,0);
 console.log({activeSeconds:active.time,idleSeconds:idle.time,captures:active.players[0].captures,deployments:active.players[0].deployed});
});
