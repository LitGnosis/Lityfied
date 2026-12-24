import test from 'node:test';
import assert from 'node:assert/strict';
import { timeline,sceneAt,buildVtt,createVoicePreview,MAX_SCENES,MAX_DIALOGUE } from '../public/universe/anime-studio/dialogue.mjs';

const project={version:1,title:'Studio test',scenes:[
 {id:'a',duration:1.125,speaker:'Kael',dialogue:'A & B <note>\n\n00:00:00.000 --> unsafe'},
 {id:'b',duration:2.5,speaker:'',dialogue:''},
 {id:'c',duration:30,speaker:'Lyra',dialogue:'Sí. مرحبا. 日本語'}
]};
test('timestamps share exact millisecond boundaries and sceneAt uses closed-open intervals',()=>{
 const t=timeline(project);assert.equal(t.duration,33.625);
 assert.deepEqual(t.scenes.map(({start,end,duration})=>[start,end,duration]),[[0,1.125,1.125],[1.125,3.625,2.5],[3.625,33.625,30]]);
 assert.equal(sceneAt(project,0).scene.id,'a');assert.equal(sceneAt(project,1.1249).scene.id,'a');
 assert.equal(sceneAt(project,1.125).scene.id,'b');assert.equal(sceneAt(project,3.625).scene.id,'c');
 for(const seconds of [-1,NaN,Infinity,33.625])assert.equal(sceneAt(project,seconds),null);
 assert.equal(timeline({version:1,scenes:[]}).duration,0);
});
test('invalid durations and oversized projects fail closed',()=>{
 for(const duration of [0,31,NaN,Infinity,'5'])assert.throws(()=>timeline({version:1,scenes:[{duration}]}));
 assert.throws(()=>timeline({version:1,scenes:Array(MAX_SCENES+1).fill({duration:1})}));
 assert.throws(()=>timeline({version:2,scenes:[]}));
});
test('scene dialogue WebVTT is exact, multilingual, not AI captioning and injection-safe',()=>{
 assert.equal(buildVtt(project),'WEBVTT\n\n00:00:00.000 --> 00:00:01.125\nKael: A &amp; B &lt;note&gt; 00:00:00.000 --&gt; unsafe\n\n00:00:03.625 --> 00:00:33.625\nLyra: Sí. مرحبا. 日本語\n');
 assert.equal(buildVtt({version:1,scenes:[{duration:2,dialogue:'   '}]}),'WEBVTT\n\n');
 const vtt=buildVtt({version:1,scenes:[{duration:2,speaker:'A',dialogue:'😀'.repeat(800)}]});
 assert.equal(Array.from(vtt.split('A: ')[1].trim()).length,MAX_DIALOGUE);
});
test('voice capability does not enumerate or speak on initialization; remote voices excluded',()=>{
 const local={name:'Device voice',lang:'en-US',localService:true,default:true};
 const remote={name:'Cloud voice',lang:'en-US',localService:false,default:true};
 let enumerated=0,spoken=[],canceled=0;
 const engine={getVoices(){enumerated++;return [local,remote]},speak(u){spoken.push(u)},cancel(){canceled++}};
 class Utterance {constructor(text){this.text=text}}
 const preview=createVoicePreview({engine,Utterance});
 assert.equal(preview.supported,true);assert.equal(enumerated,0);assert.equal(spoken.length,0);
 assert.deepEqual(preview.listVoices(),[{name:'Device voice',lang:'en-US',default:true}]);
 assert.equal(preview.speak({text:'test',voice:{name:'Cloud voice'}}).ok,false);assert.equal(spoken.length,0);
 let started=0,finished=0;
 assert.equal(preview.speak({text:'test',voice:{name:'Device voice',rate:8,pitch:-2}},{onStart(){started++},onEnd(){finished++}}).ok,true);
 const first=spoken[0];assert.equal(first.voice,local);assert.equal(first.rate,2);assert.equal(first.pitch,0);
 first.onstart();assert.equal(started,1);first.onend();assert.equal(finished,1);
 preview.cancel();first.onend();assert.equal(finished,1);assert.equal(canceled,2);
});
test('no installed voices or API failure does not call speech; transparent captions fallback',()=>{
 const absent=createVoicePreview({engine:null,Utterance:null});assert.equal(absent.supported,false);assert.deepEqual(absent.listVoices(),[]);assert.equal(absent.speak({text:'hello'}).ok,false);assert.equal(absent.cancel(),false);
 let invoked=false;const engine={getVoices(){return [{name:'remote',localService:false}]},cancel(){},speak(){invoked=true}};
 const noLocal=createVoicePreview({engine,Utterance:class{}});assert.deepEqual(noLocal.listVoices(),[]);assert.equal(noLocal.speak({text:'hello'}).ok,false);assert.equal(invoked,false);
});
