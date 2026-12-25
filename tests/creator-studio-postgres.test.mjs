import "./creator-studio-http-fixture.mjs";
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {randomUUID,randomBytes} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
test('isolated creator studio: consent, strict ownership, private drafts, templates, moderated snapshot and fail-closed grants',async()=>{
 const db=new PGlite();const q=(sql,args=[])=>db.query(sql,args);const one=async(sql,args=[])=> (await q(sql,args)).rows[0];
 const as=async(name,sql,args=[])=>{await db.exec('SET SESSION AUTHORIZATION '+name);try{return await q(sql,args)}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;')}};
 const api='studio_fixture_api',unrelated='studio_fixture_unrelated';
 const signatures=['set_consent(text,bigint,boolean)','browse_templates()','save_draft(text,bigint,uuid,integer,uuid,uuid,text,text,text)','list_drafts(text)','submit_review(text,bigint,uuid,integer,uuid,boolean,boolean,text,text,text)','list_submissions(text)','moderate_submission(text,uuid,text,text)'];
 const invoke=async(fn,args)=> (await as(api,'SELECT lityfied_studio.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') AS result',args)).rows[0].result;
 const ids={};try{
 for(const file of ['lityfied-adult-accounts.sql','lityfied-studio-staged.sql'])await db.exec(await fs.readFile(new URL('../ops/'+file,import.meta.url),'utf8'));
 for(const t of ['consent','templates','drafts','submissions'])assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_studio.'+t)).n,0);
 assert.equal((await one("SELECT to_regclass('public.orders') AS t")).t,null);
 await db.exec('CREATE ROLE '+api+' LOGIN; CREATE ROLE '+unrelated+' LOGIN; GRANT USAGE ON SCHEMA lityfied_studio TO '+api+'; GRANT EXECUTE ON FUNCTION '+signatures.map(s=>'lityfied_studio.'+s).join(',')+' TO '+api+';');
 const defs=(await q("SELECT p.prosecdef,p.proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='lityfied_studio'")).rows;
 assert.ok(defs.every(f=>f.prosecdef&&f.proconfig.includes('search_path=pg_catalog')));
 for(const t of ['consent','templates','drafts','submissions']){
 assert.equal((await one("SELECT has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE') AS ok",[api,'lityfied_studio.'+t])).ok,false);assert.equal((await one("SELECT relrowsecurity AS rls FROM pg_class WHERE oid=$1::regclass",['lityfied_studio.'+t])).rls,true)
 }
 await assert.rejects(as(api,'SELECT * FROM lityfied_adult.accounts'),/permission denied/i);
 await assert.rejects(as(api,'SELECT * FROM lityfied_studio.drafts'),/permission denied/i);
 await assert.rejects(as(unrelated,'SELECT * FROM lityfied_studio.browse_templates()'),/permission denied/i);
 for(const [name,role] of [['a','player'],['b','client'],['owner','owner'],['expired','client'],['revoked','client'],['disabled','client']]){
 const id=randomUUID(),digest=randomBytes(32).toString('hex');ids[name]={id,digest};
 await q('INSERT INTO lityfied_adult.accounts(id,email,role,salt,verifier,mfa_envelope,disabled_at) VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $7 THEN now() ELSE NULL END)',[id,name+'@example.test',role,'a'.repeat(32),'b'.repeat(64),role==='owner'?'A'.repeat(64):null,name==='disabled']);
 await q("INSERT INTO lityfied_adult.sessions(digest,account_id,expires_at,revoked_at) VALUES($1,$2,now()+CASE WHEN $3 THEN interval '-1 minute' ELSE interval '1 hour' END,CASE WHEN $4 THEN now() ELSE NULL END)",[digest,id,name==='expired',name==='revoked']);
 }
 const [a,b,o,x,r,z]=['a','b','owner','expired','revoked','disabled'].map(k=>ids[k].digest);
 for(const s of [x,r,z,'0'.repeat(64)]){assert.equal((await invoke('list_drafts',[s])).status,'not_found');assert.equal((await invoke('set_consent',[s,0,true])).status,'not_found');assert.equal((await invoke('list_submissions',[s])).status,'not_found')}
 const approved=randomUUID(),unapproved=randomUUID(),notRemix=randomUUID();
 await q("INSERT INTO lityfied_studio.templates(id,slug,title,summary,format,state,remix_permitted,rights_reference,reviewed_by,reviewed_at) VALUES($1,'approved-example','Fixture approved','Synthetic summary','animation','approved_metadata',true,'Fixture rights only',$2,now()),($3,'review-only-example','Metadata only','Synthetic summary','film','approved_metadata',false,'Fixture rights only',$2,now())",[approved,ids.owner.id,notRemix]);
 await q("INSERT INTO lityfied_studio.templates(id,slug,title,summary,format) VALUES($1,'draft-example','Hidden fixture','Synthetic','film')",[unapproved]);
 await assert.rejects(q("INSERT INTO lityfied_studio.templates(slug,title,summary,format,state,rights_reference,reviewed_by,reviewed_at) VALUES('bad-reviewer','Bad','Fixture','film','approved_metadata','Fixture',$1,now())",[ids.a.id]),/review unavailable/i);
 await assert.rejects(q("INSERT INTO lityfied_studio.templates(slug,title,summary,format,audience) VALUES('fixture-family','Family','Fixture','film','family')"),/check constraint/i);
 const catalog=(await as(api,'SELECT * FROM lityfied_studio.browse_templates()')).rows;
 assert.equal(catalog.length,2);assert.ok(catalog.every(t=>!('rights_reference' in t)&&!('reviewed_by' in t)));assert.ok(!catalog.some(t=>t.id===unapproved));
 const req=randomUUID(),draftArgs=[a,0,null,0,req,approved,'Private animation','animation','Creator-only concept'];
 assert.equal((await invoke('save_draft',draftArgs)).status,'consent_required');
 assert.equal((await invoke('set_consent',[a,0,true])).status,'enabled');assert.equal((await invoke('set_consent',[b,0,true])).status,'enabled');
 assert.equal((await invoke('save_draft',[...draftArgs.slice(0,5),unapproved,'Test','film','Private'])).status,'not_found');
 assert.equal((await invoke('save_draft',[...draftArgs.slice(0,5),notRemix,'Test','film','Private'])).status,'not_found');
 const first=await invoke('save_draft',draftArgs);assert.equal(first.status,'saved');const id=first.id;
 assert.equal((await invoke('save_draft',draftArgs)).status,'duplicate');
 assert.equal((await invoke('save_draft',[...draftArgs.slice(0,8),'Changed replay'])).status,'conflict');
 assert.equal((await invoke('save_draft',[b,0,id,1,req,approved,'Steal','animation','Steal'])).status,'not_found');
 assert.equal((await invoke('list_drafts',[a])).drafts.length,1);assert.deepEqual((await invoke('list_drafts',[b])).drafts,[]);assert.deepEqual((await invoke('list_drafts',[o])).drafts,[]);
 await db.exec('GRANT SELECT ON lityfied_studio.drafts TO '+api);assert.equal((await as(api,'SELECT * FROM lityfied_studio.drafts')).rows.length,0);await db.exec('REVOKE SELECT ON lityfied_studio.drafts FROM '+api);
 const sr=randomUUID(),submit=[a,0,id,1,sr,true,true,'Synthetic documented source','no','none'];
 assert.equal((await invoke('submit_review',[...submit.slice(0,5),false,true,...submit.slice(7)])).status,'invalid');
 assert.equal((await invoke('submit_review',[...submit.slice(0,6),false,...submit.slice(7)])).status,'invalid');
 assert.equal((await invoke('submit_review',[b,...submit.slice(1)])).status,'not_found');
 assert.deepEqual((await invoke('list_submissions',[o])).submissions,[]);
 const submitted=await invoke('submit_review',submit);assert.equal(submitted.status,'pending');
 assert.equal((await invoke('submit_review',submit)).status,'duplicate');
 assert.equal((await invoke('submit_review',[...submit.slice(0,4),randomUUID(),...submit.slice(5)])).status,'conflict');
 assert.deepEqual((await invoke('list_submissions',[b])).submissions,[]);
 const pending=(await invoke('list_submissions',[o])).submissions[0];assert.equal(pending.title,'Private animation');assert.equal(pending.state,'pending');
 assert.equal((await invoke('save_draft',[a,0,id,1,req,approved,'Private revision','animation','Changed draft'])).revision,2);
 assert.equal((await invoke('list_submissions',[o])).submissions[0].title,'Private animation');
 assert.equal((await invoke('moderate_submission',[a,submitted.id,'approved_for_review','Owner review fixture'])).status,'not_found');
 assert.equal((await invoke('moderate_submission',[o,submitted.id,'publish','No'])).status,'invalid');
 assert.equal((await invoke('moderate_submission',[o,submitted.id,'approved_for_review','Fixture owner review'])).status,'approved_for_review');
 assert.equal((await invoke('moderate_submission',[o,submitted.id,'approved_for_review','Fixture owner review'])).status,'duplicate');
 assert.equal((await invoke('moderate_submission',[o,submitted.id,'rejected','Changed'])).status,'conflict');
 const unknown=await invoke('submit_review',[a,0,id,2,randomUUID(),true,true,'Fixture','unknown','unknown']);
 assert.equal((await invoke('moderate_submission',[o,unknown.id,'approved_for_review','No rights'])).status,'rights_review_required');
 assert.equal((await invoke('moderate_submission',[o,unknown.id,'rejected','Rights unresolved'])).status,'rejected');
 const edited=await invoke('save_draft',[a,0,id,2,req,approved,'Retired template test','animation','Private revision']);assert.equal(edited.revision,3);
 const retired=await invoke('submit_review',[a,0,id,3,randomUUID(),true,true,'Fixture','no','none']);
 await q("UPDATE lityfied_studio.templates SET state='retired',remix_permitted=false WHERE id=$1",[approved]);
 assert.equal((await invoke('moderate_submission',[o,retired.id,'approved_for_review','Retired template'])).status,'rights_review_required');
 assert.equal((await invoke('set_consent',[a,0,false])).generation,1);
 assert.deepEqual((await invoke('list_submissions',[o])).submissions,[]);assert.deepEqual((await invoke('list_drafts',[a])).drafts,[]);
 assert.equal((await invoke('set_consent',[a,0,true])).status,'conflict');assert.equal((await invoke('set_consent',[a,1,true])).status,'enabled');
 assert.equal((await invoke('save_draft',draftArgs)).status,'conflict');
 assert.equal((await invoke('list_drafts',[b])).enabled,true);
 assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_studio.submissions')).n,0);
 }finally{await db.close()}
});
