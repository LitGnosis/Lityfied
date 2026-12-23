import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {LORE_RECORDS,searchLore,continuityReview} from '../public/ai-studio/lore.js';
const root=process.env.LITYFIED_PUBLIC_BASE||path.resolve('public');
assert.equal(new Set(LORE_RECORDS.map(r=>r.id)).size,LORE_RECORDS.length);
for(const r of LORE_RECORDS){
 assert.ok(['Published source','Proposed canon'].includes(r.status));
 assert.match(r.source,/^\/(?:universe|corporate\/profiles|franchise-encyclopedia)\//);
 assert.doesNotMatch(r.source,/private|master|glowville|lil-lit/i);
 const [file,fragment]=r.source.split('#');
 const p=path.join(root,file.endsWith('/')?file+'index.html':file);
 assert.ok(fs.existsSync(p),'Missing source path '+r.source);
 if(fragment)assert.ok(fs.readFileSync(p,'utf8').includes('id="'+fragment+'"'),'Missing source anchor '+r.source);
}
assert.equal(searchLore('Cipher-9')[0].id,'cipher-9');
assert.ok(searchLore('mara').some(r=>r.id==='programming-e01'));
assert.ok(searchLore('brass key','Proposed canon').every(r=>r.status==='Proposed canon'));
assert.equal(searchLore('not-existing-query-xyz').length,0);
assert.equal(searchLore('Vespera','Published source','Character')[0].id,'vespera');
const review=continuityReview({draft:'Mara consults Master Sora',selected:['borrowed-door'],checks:{agency:'pass',timeline:'unset',clearance:'pass',family:'pass'}});
assert.ok(review.refs.some(r=>r.id==='mara'),'The named published character has a separate source record');
assert.ok(review.refs.some(r=>r.id==='master-sora')&&review.refs.some(r=>r.id==='borrowed-door'));
assert.ok(review.messages.some(m=>m.includes('Proposed-canon'))&&review.messages.some(m=>m.includes('era')));
assert.equal(continuityReview({draft:'Unindexed person',selected:[],checks:{}}).messages.some(m=>m.includes('No indexed')),true);
console.log('PASS: '+LORE_RECORDS.length+' public records with verified paths/status/anchors; deterministic search and review flags.');
