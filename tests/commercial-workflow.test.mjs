import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('..',import.meta.url));
const load=async p=>import('data:text/javascript;base64,'+Buffer.from(await fs.readFile(p)).toString('base64'));
const c=await load(path.join(root,'public/creator-lab/commercial-workflow-core.js'));
const a=await load(process.env.LITY_ANIMATION_PATH||path.join(root,'public/ai-studio/animation.js'));
const examples={en:['Aurora','A ready start.','A clear offer.','Learn more.'],es:['Aurora','Empieza hoy.','Consulta el catálogo.','Más información.'],pt:['Aurora','Comece hoje.','Confira o catálogo.','Saiba mais.'],fr:['Aurora','Commencez aujourd’hui.','Consultez le catalogue.','En savoir plus.'],hi:['प्रकाश','आज से शुरू करें।','जानकारी देखें।','और जानें।'],ar:['نور','ابدأ اليوم.','اطّلع على العرض.','اعرف المزيد.']};
function brief(lang){const [brand,hook,offer,cta]=examples[lang];return {lang,brand,hook,offer,cta,style:'cinematic',aspect:'16:9'};}
for(const lang of c.LANGS)test(lang+' localized, exact copy and round-trip',()=>{
 const b=brief(lang),p=c.buildCommercialPlan(b);assert.equal(c.runtime(p),30);assert.equal(p.shots.length,5);
 assert.deepEqual(p.shots.map(s=>s.caption),[b.hook,'',b.offer,'',b.cta]);
 assert.deepEqual(p.shots.map(s=>s.role),c.COPY[lang].roles);assert.deepEqual(p.shots.map(s=>s.direction),c.COPY[lang].directions);
 assert.equal(p.shots[1].title,b.brand);assert.equal(p.shots[4].title,b.brand);
 const json=c.animationProject(p);assert.equal(json.shape,'16:9');assert.equal(json.audio,null);assert.ok(json.scenes.every(s=>s.image===null));
 assert.deepEqual(a.validateAnimationProject(JSON.parse(JSON.stringify(json))),json);
 const txt=c.productionText(p);for(const word of [b.brand,b.hook,b.offer,b.cta])assert.ok(txt.includes(word));
 assert.deepEqual(c.timeline(p).map(r=>[r.start,r.end]),[[0,5],[5,10],[10,18],[18,24],[24,30]]);
 assert.deepEqual(Object.keys(c.COPY[lang].ui).sort(),Object.keys(c.COPY.en.ui).sort());
});
test('duration edit is enforceable at export',()=>{const p=c.buildCommercialPlan(brief('en'));p.shots[0].seconds=4;assert.throws(()=>c.animationProject(p),/30/);p.shots[1].seconds=6;assert.equal(a.animationDuration(a.validateAnimationProject(c.animationProject(p))),30);p.shots[0].seconds=4.5;assert.throws(()=>c.productionText(p),/whole/);});
test('form rejects incomplete, oversized and invalid input',()=>{assert.throws(()=>c.buildCommercialPlan({...brief('en'),hook:''}));assert.throws(()=>c.buildCommercialPlan({...brief('en'),offer:'a'.repeat(241)}));assert.throws(()=>c.buildCommercialPlan({...brief('ar'),aspect:'bad'}));assert.throws(()=>c.buildCommercialPlan({...brief('es'),style:'__proto__'}));});
test('does not invent words and preserves markup literally as plain text',()=>{const b={...brief('en'),brand:'  A & B  ',hook:'<img src=x onerror=alert(1)>\nLine two',offer:'100% exact offer',cta:'Tap now.'};const p=c.buildCommercialPlan(b);assert.equal(p.shots[0].caption,b.hook);assert.equal(a.validateAnimationProject(c.animationProject(p)).scenes[0].caption,b.hook);assert.equal(p.shots[1].title,b.brand);assert.ok(c.productionText(p).includes(b.hook));});
test('all style and aspect combinations pass current animation validator',()=>{for(const style of Object.keys(c.STYLES))for(const aspect of c.ASPECTS){const plan=c.buildCommercialPlan({...brief('fr'),style,aspect});const exported=c.animationProject(plan);assert.equal(exported.shape,aspect);assert.equal(exported.scenes[0].theme,c.STYLES[style].theme);a.validateAnimationProject(exported);}});
