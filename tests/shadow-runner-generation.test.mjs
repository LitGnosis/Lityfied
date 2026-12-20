import {test} from "node:test";
import assert from "node:assert/strict";
import "../public/universe/shadow-runner-generation.js";
test("deterministic endless courses always contain a reachable supported route", () => {
   for(let seed=0;seed<100;seed++){
    let previous=Infinity;
    for(let index=0;index<41;index++){
      const course=globalThis.ShadowRunnerCourse.segment(seed,index);
      const {rows,interval,district}=course;
      assert.deepEqual(globalThis.ShadowRunnerCourse.segment(seed,index),course);
      assert.ok(interval<=previous&&interval>=.68);
      previous=interval;
      assert.equal(district,index%2?"reservoir":"grid");
      assert.equal(rows.length,12);
      let last=1;
      for(const [step,{lane,tiles}] of rows.entries()){
        assert.ok(Math.abs(lane-last)<=1&&lane>=0&&lane<=2);
        assert.equal(tiles.length,3);
        assert.ok("S.JD".includes(tiles[lane]));
        if(step%3===0)assert.equal(tiles[lane],"S");
        last=lane;
      }
    }
   }
});
