'use strict';
(function(root){
function validate(p){
 if(!p||typeof p.title!=='string'||!Number.isInteger(p.runtime_seconds)||p.runtime_seconds<5||p.runtime_seconds>7200||!Array.isArray(p.scenes)||!Array.isArray(p.shots)||p.scenes.length<1||p.scenes.length>1500||p.shots.length<1||p.shots.length>2000)throw Error('Invalid film plan or runtime above 120 minutes');
 let t=0;const ids=new Set(),sceneMap=new Map();
 for(const s of p.scenes){if(typeof s.id!=='string'||ids.has(s.id)||s.start_seconds!==t||!Number.isInteger(s.seconds)||s.seconds<1||typeof s.dramatic_beat!=='string'||s.dramatic_beat.length>10000)throw Error('Scene IDs, times or editorial beats are invalid');ids.add(s.id);sceneMap.set(s.id,{start:t,end:t+s.seconds});t+=s.seconds}
 if(t!==p.runtime_seconds)throw Error('Scene durations do not match runtime');
 t=0;ids.clear();
 for(const s of p.shots){const c=sceneMap.get(s.scene_id);if(typeof s.id!=='string'||ids.has(s.id)||s.start_seconds!==t||!Number.isInteger(s.duration_seconds)||s.duration_seconds<1||!c||t<c.start||t+s.duration_seconds>c.end)throw Error('Shot timeline has a gap, overlap or incorrect scene assignment');ids.add(s.id);t+=s.duration_seconds}
 if(t!==p.runtime_seconds)throw Error('Shot durations do not match runtime');
 return{seconds:t,scenes:p.scenes.length,shots:p.shots.length}
}
const a={validate};if(typeof module==='object'&&module.exports)module.exports=a;else root.LityfiedAdaptation=a
})(typeof globalThis==='object'?globalThis:this);