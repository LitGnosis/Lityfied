import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/games/empire-of-consciousness/engine.mjs';
const index=n=>Number(n[1]-1)*7+n.charCodeAt(0)-65;
const locate=(g,who)=>g.units.find(u=>u.key===who);
function plan(g,rows){
 for(const row of rows){const [kind,name,key]=row.split(' ');let ok;
  if(kind==='next')ok=E.next(g);
  else if(kind==='move')ok=E.move(g,locate(g,name)?.id,index(key));
  else if(kind==='hold')ok=E.hold(g,locate(g,name)?.id);
  else if(kind==='repair')ok=E.repair(g,index(name));
  else ok=E.act(g,kind,index(name),key);
  assert.ok(ok,'Cycle '+g.cycle+': '+row);
 }
}
const winnerPlan=[
 'build C4 mine','build D5 barracks','build E4 temple','move guardian D2','next',
 'build D2 tower','train C4 vespera','build E5 observatory','hold guardian','next',
 'train F4 cipher','move vespera B4','research E4 wards','hold guardian','next',
 'move vespera B4','move cipher F2','research E4 mapping','build F4 tower','next',
 'explore F2','move vespera B4','research E4 drills','next',
 'move cipher E3','explore B4','build E3 portal','hold guardian','next',
 'move cipher F4','move vespera C5','hold guardian','next',
 'move cipher G4','move vespera E5','hold guardian','next',
];
test('invalid placements, insufficient orders, pending structures and true resource production',()=>{
 const g=E.start();assert.equal(E.act(g,'build',index('A1'),'mine'),false);
 assert.equal(E.act(g,'build',index('B4'),'tower'),false);
 assert.equal(E.act(g,'build',index('E3'),'portal'),false);
 plan(g,['build C4 mine','build D5 barracks','build E4 temple','move guardian D2']);
 assert.equal(g.orders,0);
 const gold=g.stock.gold;assert.equal(g.structures[index('C4')].pending,true);
 assert.equal(E.act(g,'train',index('F4'),'guardian'),false);
 E.next(g);assert.equal(g.structures[index('C4')].pending,false);assert.equal(g.stock.gold-gold,13);
 assert.equal(g.enemies.some(e=>e.name==='Ash Raider'),true);
});
test('legitimate movement, training, construction, defense and repairs',()=>{
 const g=E.start();
 plan(g,['build D5 barracks','move guardian D2','next','train C4 guardian','build D2 tower','hold guardian','next']);
 assert.equal(g.units.length,2);assert.equal(g.trained,1);
 assert.ok(g.enemies.find(e=>e.name==='Ash Raider').hp<10);
 const tower=g.structures[index('D2')];tower.hp=10;
 const gold=g.stock.gold;assert.ok(E.repair(g,index('D2')));assert.equal(tower.hp,20);
 assert.equal(g.stock.gold,gold-8);
});
test('complete authored victory route requires artifacts, hero, mapped gate, real Titan battle',()=>{
 const g=E.start();
 assert.equal(E.act(g,'seal',E.GATE),false);
 plan(g,winnerPlan);
 assert.equal(g.cycle,9);assert.equal(g.stock.artifacts,2);assert.equal(g.scouted,2);assert.equal(g.trained,2);
 assert.ok(g.tiles.filter(t=>t.owned).length>13);assert.ok(g.defeated>=2&&g.strikes>=3);
 assert.ok(g.tech.mapping&&g.tech.drills&&g.tech.wards);assert.ok(!g.enemies.some(e=>e.guard));
 assert.equal(g.structures[E.HALL].hp,E.START_CORE);
 assert.ok(E.act(g,'seal',E.GATE));assert.ok(g.won);assert.equal(g.stock.artifacts,0);
 assert.ok(!E.next(g));assert.ok(!E.act(g,'build',index('E4'),'mine'));
});
test('idle failure comes from simulated attackers actually destroying core',()=>{
 const g=E.start();
 while(!g.finished)E.next(g);
 assert.equal(g.won,false);assert.match(g.last,/destroyed the Hall/);
 assert.ok(g.cycle<E.ENDS&&g.enemies.length>2);
});
