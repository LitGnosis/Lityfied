import test from 'node:test';
import assert from 'node:assert/strict';
import {classes,catalogue,starters} from '../public/games/oracle-wars/cards.mjs';
import {validDeck,match,cast,end,attack,attackTargets,targets,canPlay,runAI} from '../public/games/oracle-wars/engine.mjs';
const names=Object.values(starters);
const rand=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
test('eight active classes, valid mixed starters and duplicate/character limits',()=>{
 assert.equal(classes.length,8);assert.ok(names.every(validDeck));assert.equal(new Set(names[1].map(id=>catalogue[id].cls)).size,8);
 assert.ok(!validDeck(names[0].slice(0,11)));
 assert.ok(!validDeck(Array(12).fill('wall')));
});
const put=(s,seat,id)=>{const iid=++s.id;s.seats[seat].hand.push({id,iid});return iid;};
test('summon limits, energy, consecutive class combination, Guard and Ward',()=>{
 const s=match(names[0],names[1],rand(1));s.seats[0].energy=8;
 const a=put(s,0,'lamp'),b=put(s,0,'lamp');
 assert.ok(cast(s,0,a));assert.ok(cast(s,0,b));
 assert.equal(s.seats[0].energy,5);
 assert.equal(s.seats[0].field[0].ready,false);
 assert.ok(end(s,0));s.seats[1].energy=8;
 const g=put(s,1,'wall'),z=put(s,1,'ink');assert.ok(cast(s,1,g));
 const enemyLamp=s.seats[0].field[0];
 assert.ok(cast(s,1,z,{seat:0,uid:enemyLamp.iid}));assert.equal(enemyLamp.health,2);
 assert.equal(enemyLamp.traits.includes('ward'),false);
 assert.ok(end(s,1));const guard=s.seats[1].field[0];
 assert.deepEqual(attackTargets(s,0,a),[{seat:1,uid:guard.iid}]);
 assert.equal(attack(s,0,a,{seat:1,uid:null}),false);
 assert.ok(attack(s,0,a,{seat:1,uid:guard.iid}));assert.equal(guard.health,2);assert.equal(enemyLamp.health,1);
 assert.equal(attack(s,0,a,{seat:1,uid:guard.iid}),false);
});
test('False Door cancels targeted action and Candle Ward reduces next Oracle strike',()=>{
 const s=match(names[0],names[1],rand(3)); s.seats[0].energy=8;
 const c=put(s,0,'counter');assert.ok(cast(s,0,c));assert.equal(s.seats[0].armed,'counterSpell');
 assert.ok(end(s,0)); s.seats[1].energy=8;
 const bolt=put(s,1,'ink');assert.ok(cast(s,1,bolt,{seat:0,uid:null}));assert.equal(s.seats[0].health,24);
 assert.equal(s.seats[0].armed,null);
 const rush=put(s,1,'stalker');assert.ok(cast(s,1,rush));
 assert.ok(end(s,1));s.seats[0].energy=8;
 const ward=put(s,0,'ward');assert.ok(cast(s,0,ward));assert.ok(end(s,0));
 assert.ok(attack(s,1,rush,{seat:0,uid:null}));assert.equal(s.seats[0].health,24);
 assert.equal(s.seats[0].armed,null);
});
test('bounded CPU and viable complete human-side matches, no invalid action loops',()=>{
 let won=0,lost=0;for(let seed=1;seed<=60;seed++){
 const s=match(names[seed%3],names[(seed+1)%3],rand(seed));
 for(let n=0;n<350&&s.phase==='active';n++){
  if(s.turn===1){assert.ok(runAI(s));continue;}
  let a=false;
  if(seed%4!==0){
   for(const u of s.seats[0].field){
    const opts=attackTargets(s,0,u.iid);if(opts.length){a=attack(s,0,u.iid,opts[0]);break;}
   }
   if(a)continue;
   for(const h of s.seats[0].hand){
    if(!canPlay(s,0,h.iid))continue;
    const options=targets(s,0,catalogue[h.id]);a=cast(s,0,h.iid,options?.[0]);if(a)break;
   }
  }
  if(!a)assert.ok(end(s,0));
 }
 assert.equal(s.phase,'finished');if(s.winner===0)won++;if(s.winner===1)lost++;
 }
 assert.ok(won>0&&lost>0);console.log({wins:won,losses:lost});
});

test('local duel allows both human-controlled seats, rejects CPU actions and labels the actual winner',()=>{
 const s=match(names[0],names[1],rand(9),{localDuel:true});
 assert.equal(s.localDuel,true);
 const a=put(s,0,'ink');s.seats[0].energy=8;
 assert.ok(!cast(s,1,a));assert.ok(cast(s,0,a,{seat:1,uid:null}));
 assert.match(s.history[0],/Player 1 played/);
 assert.ok(end(s,0));assert.equal(s.turn,1);assert.equal(runAI(s),false);
 const b=put(s,1,'ink');s.seats[1].energy=8;s.seats[0].health=2;
 assert.ok(cast(s,1,b,{seat:0,uid:null}));
 assert.equal(s.phase,'finished');assert.equal(s.winner,1);
 assert.equal(s.history[0],'Player 2 wins the duel.');
});
