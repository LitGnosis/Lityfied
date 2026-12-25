import test from 'node:test';import assert from 'node:assert/strict';
import core from '../public/universe/live-guide-core.js';
const good={canPlayType:()=> 'probably'},mp4Only={canPlayType:t=>t.includes('mp4')?'probably':''};
const p=core.channels[0].programs[2];
test('only exact official silent alternative with one fallback, Safari prefers H264',()=>{
 assert.match(p.mp4,/Cosmic_Cycles-Echoes_of_the_Big_Bang_Concert_1080\.mp4$/);
 assert.deepEqual(core.sourceOrder(p,good,{userAgent:'Mozilla Chrome/130 Safari/537.36'}),[p.src,p.mp4]);
 assert.deepEqual(core.sourceOrder(p,good,{userAgent:'Mozilla iPhone CriOS/130 Safari/604.1'}),[p.mp4,p.src]);
 assert.deepEqual(core.sourceOrder(p,good,{userAgent:'Version/26.5 Safari/605.1'}),[p.mp4,p.src]);
 assert.deepEqual(core.sourceOrder(p,mp4Only,{}),[p.mp4]);
 assert.deepEqual(core.sourceOrder(p,{canPlayType:()=>''},{}),[]);
 for(const program of core.channels[0].programs){assert.equal(program.mp4,program.src.replace(/\.webm$/,'.mp4'));assert.equal(program.silent,true);}
});
