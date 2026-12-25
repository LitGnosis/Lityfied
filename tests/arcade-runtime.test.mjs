import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {STEP,fixedStepper,noiseEffects}=createRequire(import.meta.url)('../public/games/crystal-awakening/arcade-runtime.js');
test('60Hz fixed simulation, high refresh retains fractional frames, slow frames bounded',()=>{
 const update=[]; const c=fixedStepper();
 assert.deepEqual(c.advance(0,dt=>update.push(dt)),{steps:0,alpha:0});
 assert.equal(c.advance(8,dt=>update.push(dt)).steps,0);
 assert.equal(c.advance(17,dt=>update.push(dt)).steps,1);
 assert.equal(c.advance(34,dt=>update.push(dt)).steps,1);
 assert.deepEqual(update,[STEP,STEP]);
 assert.equal(c.advance(1034,dt=>update.push(dt)).steps,5);
 assert.equal(update.length,7);assert.ok(update.every(dt=>dt===STEP));
 c.reset();assert.equal(c.advance(2000,()=>assert.fail('resume must not catch up')).steps,0);
 assert.equal(c.advance(2000+1000/120,()=>assert.fail('fractional frame must wait')).steps,0);
});
test('same simulated seconds at 30/60/120Hz; consume one-shot input once per real update',()=>{
 for(const hz of [30,60,120]){
  const c=fixedStepper();let count=0,edges=0,pending=false;
  for(let i=0;i<=hz;i++){if(i===1)pending=true;c.advance(i*1000/hz,()=>{count++;if(pending){edges++;pending=false;}});}
  assert.equal(count,60);assert.equal(edges,1);
 }
 const c=fixedStepper();c.advance(0,()=>{});assert.equal(c.advance(80,()=>false).steps,1);assert.equal(c.advance(81,()=>assert.fail('stop must clear pending')).steps,0);
 assert.equal(c.advance(NaN,()=>{}).steps,0);
 assert.throws(()=>fixedStepper(0));assert.throws(()=>fixedStepper(STEP,99));
});
test('effects fail closed without running Web Audio and do not create oscillators or tracks',()=>{
 const fx=noiseEffects();assert.equal(fx.play(null,'crystal'),false);assert.equal(fx.play({state:'suspended'},'counter'),false);fx.stop();
 let voices=0,stops=0,createdNoise=0;
 const param=()=>({setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},value:0});
 const node=()=>({connect(){},disconnect(){}});
 const audio={state:'running',sampleRate:44100,currentTime:0,destination:{},createBuffer(c,n){createdNoise++;const data=new Float32Array(n);return {getChannelData(){return data}}},createBufferSource(){voices++;return {...node(),start(){},stop(){stops++;}}},createBiquadFilter(){return {...node(),frequency:param(),Q:param()}},createGain(){return {...node(),gain:param()}},createOscillator(){assert.fail('nonmusical noise SFX must not generate pitched oscillators')}};
 assert.equal(fx.play(audio,'cascade',4),true);assert.equal(fx.play(audio,'invalid'),true);assert.equal(fx.play(audio,'music'),false);
 assert.equal(createdNoise,1);assert.equal(voices,2);fx.stop();assert.ok(stops>=2);
});
