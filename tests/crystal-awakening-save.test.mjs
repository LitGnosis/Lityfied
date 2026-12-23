import test from 'node:test';
import assert from 'node:assert/strict';
import {startLevel,chooseMove,move} from '../public/games/crystal-awakening/engine.mjs';
import {checkpoint,restore,normalizeSave,normalizeStats,bumpStats} from '../public/games/crystal-awakening/save.mjs';
test('exact board, RNG, objectives, moves and pauses restore',()=>{
 let state=startLevel(1); state=move(state,...chooseMove(state)).state;
 const snap=checkpoint(state,true);
 const restored=restore(JSON.parse(JSON.stringify(snap)),'challenge',[],8,9);
 assert.equal(restored.paused,true);
 assert.deepEqual(checkpoint(restored.state,true),snap);
 assert.deepEqual(move(restored.state,...chooseMove(restored.state)),move({...state,unlimited:false},...chooseMove(state)));
});
test('legacy migration, gaps, locked IDs and corrupt board safe fallback',()=>{
 assert.deepEqual(normalizeSave({completed:[1,2,2,4,5,999]},0,1).completed,[1,2]);
 const snap=checkpoint(startLevel(8));
 assert.equal(restore(snap,'challenge',[],0,1),null);
 assert.equal(restore({...checkpoint(startLevel(1)),rng:0},'challenge',[],0,1),null);
 assert.equal(restore({...checkpoint(startLevel(1)),board:[{}]},'challenge',[],0,1),null);
 assert.equal(restore({...checkpoint(startLevel(1)),status:'won'},'challenge',[],0,1),null);
});
test('daily invalidated by UTC day; relaxed separate; private counters bounded and opt-out clears',()=>{
 const daily=checkpoint(startLevel(3),false,2);
 assert.ok(restore(daily,'daily',[],2,3));
 assert.equal(restore(daily,'daily',[],3,4),null);
 const relaxed={...startLevel(10),unlimited:true};
 const snap=checkpoint(move(relaxed,...chooseMove(relaxed)).state);
 assert.ok(restore(snap,'relaxed',[],3,4));
 assert.equal(restore(snap,'challenge',[],3,4),null);
 let totals=normalizeStats(null);bumpStats(totals,'moves');assert.equal(totals.moves,1);
 totals=normalizeStats({...totals,enabled:false});bumpStats(totals,'moves');assert.equal(totals.moves,0);
 assert.equal(normalizeStats({moves:'oops'}).moves,0);
});

import {normalizeDailyHistory,markDailyClear,dailyProgress} from '../public/games/crystal-awakening/save.mjs';
test('daily clear history migrates old saves, deduplicates and stays bounded to the latest 30 UTC days',()=>{
 assert.deepEqual(normalizeSave({completed:[1]},100,1).dailyCleared,[]);
 assert.deepEqual(normalizeDailyHistory([101,100,100,70,71,99,NaN,'98'],100),[71,99,100]);
 assert.deepEqual(markDailyClear([99,100],100,100),[99,100]);
 assert.deepEqual(markDailyClear([99],99,100),[99]); // no award for a stale session
 assert.deepEqual(normalizeSave({dailyCleared:[99,100]},100,1).dailyCleared,[99,100]);
 assert.deepEqual(normalizeSave(null,100,1).dailyCleared,[]); // reset
});
test('daily progress displays yesterday’s still-active streak, today, missed days, and seven calendar positions',()=>{
 assert.equal(dailyProgress([97,98,99],100).streak,3);
 assert.equal(dailyProgress([97,98,99],100).today,false);
 assert.equal(dailyProgress([97,98,99,100],100).streak,4);
 assert.equal(dailyProgress([97,98,99],101).streak,0);
 assert.deepEqual(dailyProgress([96,100],100).week.map(x=>x.cleared),[false,false,true,false,false,false,true]);
 assert.equal(dailyProgress(Array.from({length:50},(_,i)=>51+i),100).streak,30);
});
