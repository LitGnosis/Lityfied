import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {BRIEF_SCHEMA,BRIEF_KEYS,PACKET_SCHEMA,MAX_PACKET_BYTES,LANGUAGES,blankPacket,normalizePacket,parseProjectFile,projectSummary} from '../public/universe/commercial-project-packet-core.mjs';

const brief={schema:BRIEF_SCHEMA,createdAt:'2026-12-24T00:00:00.000Z',fields:Object.fromEntries(BRIEF_KEYS.map(k=>[k,k==='project'?'Example Publisher — أ':k==='service'?'$297 Viral Skit / Ad':'']))};
const draft=()=>{const d=blankPacket(brief);d.languages=['AR','EN'];d.milestones[0].state='feedback_needed';d.milestones[0].date='2027-01-10';d.notes.revisions='Change captions to Spanish.';return d;};
test('reopen prior brief JSON without adding any purchase, confirmation or account',()=>{
 const p=parseProjectFile(JSON.stringify(brief));
 assert.equal(p.schema,PACKET_SCHEMA);
 assert.equal(p.project,brief.fields.project);
 assert.equal(p.reviewOnly,true);
 assert.deepEqual(p.brief,brief);
 assert.equal(p.milestones.length,6);
 assert.ok(p.milestones.every(m=>m.state==='to_plan'));
});
test('structured working draft round trips edits with ordered languages and explicit local review',()=>{
 const p=normalizePacket(draft()),roundtrip=parseProjectFile(JSON.stringify(p)),summary=projectSummary(roundtrip);
 assert.deepEqual(roundtrip,p);
 assert.deepEqual(p.languages,['EN','AR']);
 assert.deepEqual(LANGUAGES,['EN','ES','PT','FR','HI','AR']);
 assert.match(summary,/Scope and written quote: Feedback needed · requested 2027-01-10/);
 assert.match(summary,/Change captions to Spanish/);
 assert.match(summary,/not submitted, booked, contracted, approved or paid/);
 assert.match(summary,/No private assets are attached/);
});
test('rejects oversized, malformed, misleading status and arbitrary data; no prototype or markup interpretation',()=>{
 const cases=[
  '{not-json}', '"text"', '{}','x'.repeat(MAX_PACKET_BYTES+1),
  JSON.stringify({...draft(),reviewOnly:false}),
  JSON.stringify({...draft(),paid:true}),
  JSON.stringify({...draft(),project:'x'.repeat(121)}),
  JSON.stringify({...draft(),languages:['AR','AR']}),
  JSON.stringify({...draft(),languages:['FR','bad']}),
  JSON.stringify({...draft(),milestones:draft().milestones.map(m=>({...m,state:'approved'}))}),
  JSON.stringify({...draft(),milestones:draft().milestones.map((m,i)=>i===0?{...m,date:'2027-02-30'}:m)}),
  JSON.stringify({...draft(),notes:{...draft().notes,rights:'\u0000'}}),
  JSON.stringify({...brief,fields:{...brief.fields,tracking:'not supported'}}),
  '{"schema":"lityfied-commercial-brief/v1","createdAt":"2026-12-24","fields":{"__proto__":{"role":"owner"}}}'
 ];
 for(const c of cases)assert.throws(()=>parseProjectFile(c));
 const p=draft();p.project='<img src=x onerror=alert(1)>';assert.equal(normalizePacket(p).project,p.project);
});
test('local project controls are linked on commercial studio, never mounted as public payment or child navigation',()=>{
 const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
 const html=read('public/commercial-studio.html'),js=read('public/universe/commercial-project-packet.mjs'),core=read('public/universe/commercial-project-packet-core.mjs');
 assert.match(html,/id="project-packet"/);
 for(const id of ['packet-use-brief','packet-file','packet-download','packet-summary','packet-clear'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.doesNotMatch(js+core,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|innerHTML|outerHTML/);
 assert.match(html,/not a hosted client account, asset upload, quote acceptance, payment or studio confirmation/);
 assert.match(html,/Do not enter credentials, bank details, confidential materials or children’s data/);
 for(const f of readdirSync(new URL('../public/family/',import.meta.url),{recursive:true}).filter(x=>x.endsWith('.html')))assert.doesNotMatch(read('public/family/'+f),/project-packet|commercial-order-workspace/);
 assert.doesNotMatch(read('public/universe/lil-lit.html'),/project-packet|commercial-order-workspace/);
});
