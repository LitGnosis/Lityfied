import "./cloud-sync-http-fixture.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomUUID,randomBytes} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');

test('isolated watch commerce: exact grants, adult tenant ownership, consent, replay and inactive campaigns',async()=>{
 const db=new PGlite();
 const q=(sql,args=[])=>db.query(sql,args);
 const one=async(sql,args=[])=> (await q(sql,args)).rows[0];
 const role=async(name,fn)=>{
  await db.exec('SET SESSION AUTHORIZATION '+name);
  try{return await fn();}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;');}
 };
 const call=async(name,sql,args=[])=>role(name,()=>q(sql,args));
 const run=async(name,fn,args)=> (await call(name,'SELECT lityfied_watch.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') AS result',args)).rows[0].result;
 const API='watch_fixture_api',OTHER='watch_fixture_unrelated';
 const grants=[
  'browse_catalog(text)','enable_viewing(text,bigint)','clear_viewing(text,bigint)','list_viewing(text)',
  'mutate_viewing(text,text,text,integer,bigint,bigint,uuid)',
  'submit_inquiry(text,text,text,text,text,uuid)','open_campaign(text,uuid,text,uuid)',
  'draft_offer(text,uuid,integer,text,text,uuid)','list_inquiries(text)','read_inquiry(text,uuid)'
 ];
 const ids={};
 try{
  for(const file of ['lityfied-adult-accounts.sql','lityfied-watch-commerce-staged.sql'])await db.exec(await fs.readFile(new URL('../ops/'+file,import.meta.url),'utf8'));
  // Real migration executes before fixture inserts and creates zero catalog,
  // commercial, report or viewing data. No production connections exist.
  for(const table of ['catalog_items','viewing_consent','watchlist','progress','viewing_events','inquiries','campaigns','offers','campaign_reports']){
   assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_watch.'+table)).n,0);
  }
  assert.equal((await one("SELECT to_regclass('public.orders') AS t")).t,null);
  await db.exec('CREATE ROLE '+API+' LOGIN; CREATE ROLE '+OTHER+' LOGIN; GRANT USAGE ON SCHEMA lityfied_watch TO '+API+'; GRANT EXECUTE ON FUNCTION '+grants.map(s=>'lityfied_watch.'+s).join(',')+' TO '+API+';');
  const functionRows=(await q("SELECT p.proname,p.prosecdef,p.proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='lityfied_watch'")).rows;
  assert.ok(functionRows.every(f=>f.prosecdef&&f.proconfig.includes('search_path=pg_catalog')));
  for(const signature of grants)assert.equal((await one("SELECT has_function_privilege($1,$2,'EXECUTE') AS ok",[API,'lityfied_watch.'+signature])).ok,true);
  assert.equal((await one("SELECT has_function_privilege($1,'lityfied_watch.check_campaign()','EXECUTE') AS ok",[API])).ok,false);
  assert.equal((await one("SELECT has_function_privilege($1,'lityfied_adult.identity(text)','EXECUTE') AS ok",[API])).ok,false);
  for(const table of ['catalog_items','viewing_consent','watchlist','progress','viewing_events','inquiries','campaigns','offers','campaign_reports']){
   assert.equal((await one("SELECT has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE') AS ok",[API,'lityfied_watch.'+table])).ok,false);
   assert.equal((await one("SELECT relrowsecurity AS rls FROM pg_class WHERE oid=$1::regclass",['lityfied_watch.'+table])).rls,true);
  }
  for(const [name,kind] of [['a','client'],['b','client'],['owner','owner'],['player','player'],['expired','client']]){
   const id=randomUUID(),digest=randomBytes(32).toString('hex');ids[name]={id,digest};
   await q('INSERT INTO lityfied_adult.accounts(id,email,role,salt,verifier,mfa_envelope) VALUES($1,$2,$3,$4,$5,$6)',[id,name+'@example.test',kind,'a'.repeat(32),'b'.repeat(64),kind==='owner'?'A'.repeat(64):null]);
   await q("INSERT INTO lityfied_adult.sessions(digest,account_id,expires_at) VALUES($1,$2,now()+CASE WHEN $3 THEN interval '-1 minute' ELSE interval '1 hour' END)",[digest,id,name==='expired']);
  }
  const [a,b,o,p,x]=['a','b','owner','player','expired'].map(k=>ids[k].digest);
  const invoke=(fn,args)=>run(API,fn,args);
  // Fictional rows only. They are not actual rights, traffic or sponsor records.
  await q("INSERT INTO lityfied_watch.catalog_items(slug,title,runtime_ms,rights_state,rights_reference,rights_reviewed_at,state,ad_eligible,ad_review_reference,ad_reviewed_at) VALUES('fixture-adult','Synthetic adult test title',90000,'verified','synthetic fixture only',now(),'active',true,'synthetic fixture only',now()),('fixture-no-ads','Synthetic non-ad title',50000,'verified','synthetic fixture only',now(),'active',false,NULL,NULL)");
  await q("INSERT INTO lityfied_watch.catalog_items(slug,title) VALUES('fixture-draft','Synthetic unreviewed title')");
  assert.deepEqual(await one("SELECT state,rights_state,ad_eligible FROM lityfied_watch.catalog_items WHERE slug='fixture-draft'"),{state:'draft',rights_state:'unreviewed',ad_eligible:false});
  await assert.rejects(q("INSERT INTO lityfied_watch.catalog_items(slug,title,audience) VALUES('fixture-family','Child fixture','family')"),/check constraint/i);
  await assert.rejects(q("INSERT INTO lityfied_watch.catalog_items(slug,title,audience) VALUES('fixture-glowville-game','Test family brand','adult')"),/check constraint/i);
  await assert.rejects(q("INSERT INTO lityfied_watch.catalog_items(slug,title,ad_eligible) VALUES('fixture-unreviewed-ad','Unreviewed fixture',true)"),/check constraint/i);
  const listed=(await call(API,'SELECT * FROM lityfied_watch.browse_catalog($1)',[a])).rows;
  assert.equal(listed.length,2);assert.ok(listed.every(v=>v.slug!=='fixture-draft'));
  assert.equal((await call(API,'SELECT * FROM lityfied_watch.browse_catalog($1)',[x])).rows.length,0);
  await assert.rejects(call(OTHER,'SELECT * FROM lityfied_watch.browse_catalog($1)',[a]),/permission denied/i);
  await db.exec('GRANT USAGE ON SCHEMA lityfied_watch TO '+OTHER);
  await assert.rejects(call(OTHER,'SELECT * FROM lityfied_watch.browse_catalog($1)',[a]),/permission denied/i);
  await db.exec('REVOKE USAGE ON SCHEMA lityfied_watch FROM '+OTHER);
  await assert.rejects(call(API,'SELECT * FROM lityfied_watch.catalog_items'),/permission denied/i);
  await assert.rejects(call(API,'SELECT * FROM lityfied_adult.accounts'),/permission denied/i);
  await assert.rejects(call(API,'SELECT * FROM lityfied_adult.identity($1)',[a]),/permission denied/i);
  // Defense-in-depth RLS: an accidentally granted read still reveals no rows.
  await db.exec('GRANT SELECT ON lityfied_watch.catalog_items TO '+API);
  assert.equal((await call(API,'SELECT * FROM lityfied_watch.catalog_items')).rows.length,0);
  await db.exec('REVOKE SELECT ON lityfied_watch.catalog_items FROM '+API);

  const event=randomUUID();
  const mutate=(actor,op,item,value,gen,rev,id=randomUUID())=>invoke('mutate_viewing',[actor,op,item,value,gen,rev,id]);
  assert.equal((await invoke('list_viewing',[a])).opted_in,false);
  assert.equal((await mutate(a,'progress','fixture-adult',1000,0,0,event)).status,'consent_required');
  assert.equal((await invoke('enable_viewing',[a,0])).generation,0);
  assert.equal((await invoke('enable_viewing',[a,0])).generation,0);
  assert.equal((await invoke('enable_viewing',[b,0])).status,'enabled');
  assert.equal((await invoke('enable_viewing',[x,0])).status,'not_found');
  assert.equal((await mutate(a,'progress','fixture-draft',1000,0,0)).status,'not_found');
  assert.equal((await mutate(a,'progress','fixture-adult',90001,0,0)).status,'invalid');
  assert.equal((await mutate(a,'watchlist','fixture-adult',5,0,0)).status,'invalid');
  assert.deepEqual(await mutate(a,'progress','fixture-adult',1000,0,0,event),{status:'saved',revision:1,generation:0});
  assert.deepEqual(await mutate(a,'progress','fixture-adult',1000,0,0,event),{status:'duplicate',revision:1,generation:0});
  assert.equal((await mutate(a,'progress','fixture-adult',2000,0,0,event)).status,'conflict');
  assert.equal((await mutate(a,'watchlist','fixture-adult',1,0,0,event)).status,'conflict');
  assert.equal((await mutate(a,'progress','fixture-adult',2000,0,0)).status,'conflict');
  assert.equal((await mutate(a,'progress','fixture-adult',2000,0,1)).revision,2);
  assert.equal((await mutate(b,'progress','fixture-adult',3000,0,0,event)).status,'saved'); // same UUID, independent tenant
  assert.equal((await invoke('list_viewing',[a])).progress[0].position_ms,2000);
  assert.equal((await invoke('list_viewing',[b])).progress[0].position_ms,3000);
  assert.deepEqual((await invoke('list_viewing',[o])).progress,[]);
  assert.deepEqual((await invoke('list_viewing',[p])).progress,[]);
  const watchEvent=randomUUID();
  assert.equal((await mutate(a,'watchlist','fixture-adult',1,0,0,watchEvent)).revision,1);
  assert.equal((await mutate(a,'watchlist','fixture-adult',0,0,1)).revision,2);
  assert.equal((await mutate(a,'watchlist','fixture-adult',1,0,0,watchEvent)).status,'duplicate'); // no resurrection
  assert.equal((await invoke('list_viewing',[a])).watchlist[0].wanted,false);
  assert.equal((await invoke('clear_viewing',[a,0])).generation,1);
  assert.equal((await invoke('list_viewing',[a])).opted_in,false);
  assert.deepEqual((await invoke('list_viewing',[a])).progress,[]);
  assert.equal((await mutate(a,'progress','fixture-adult',1000,0,0,event)).status,'consent_required');
  assert.equal((await invoke('enable_viewing',[a,0])).status,'conflict');
  assert.equal((await invoke('enable_viewing',[a,1])).generation,1);
  assert.equal((await invoke('clear_viewing',[a,0])).status,'conflict');
  assert.equal((await mutate(a,'progress','fixture-adult',1000,0,0,event)).status,'conflict');
  assert.equal((await mutate(a,'progress','fixture-adult',4000,1,0)).status,'saved');
  assert.equal((await invoke('list_viewing',[b])).progress[0].position_ms,3000);

  // Real role checks, replay ledger and client-derived campaign/quote ownership.
  const inquiryRequest=randomUUID(),details='Synthetic QA commercial inquiry, not a customer or contract.';
  const submit=(actor,kind,item,title,request=inquiryRequest,info=details)=>invoke('submit_inquiry',[actor,kind,item,title,info,request]);
  assert.equal((await submit(p,'sponsorship','fixture-adult','Fixture')).status,'not_found');
  assert.equal((await submit(o,'sponsorship','fixture-adult','Fixture')).status,'not_found');
  assert.equal((await submit(x,'sponsorship','fixture-adult','Fixture')).status,'not_found');
  const ia=(await submit(a,'sponsorship','fixture-adult','Client A fixture')).id;
  const ib=(await submit(b,'ad_campaign','fixture-adult','Client B fixture')).id;
  assert.notEqual(ia,ib);
  assert.deepEqual(await submit(a,'sponsorship','fixture-adult','Client A fixture'),{status:'duplicate',id:ia});
  assert.equal((await submit(a,'sponsorship','fixture-adult','Changed fixture')).status,'conflict');
  const noAd=(await submit(a,'ad_campaign','fixture-no-ads','Ineligible fixture',randomUUID())).id;
  assert.equal((await call(API,'SELECT * FROM lityfied_watch.list_inquiries($1)',[a])).rows.length,2);
  assert.equal((await call(API,'SELECT * FROM lityfied_watch.list_inquiries($1)',[b])).rows.length,1);
  assert.equal((await call(API,'SELECT * FROM lityfied_watch.list_inquiries($1)',[o])).rows.length,3);
  assert.equal((await invoke('read_inquiry',[b,ia])).status,'not_found');
  assert.equal((await invoke('read_inquiry',[a,ib])).status,'not_found');
  assert.equal((await invoke('read_inquiry',[p,ia])).status,'not_found');
  assert.equal((await invoke('read_inquiry',[o,ia])).status,'ok');
  assert.equal((await invoke('read_inquiry',[o,ia])).inquiry.client_account_id,ids.a.id);
  assert.equal(Object.hasOwn((await invoke('read_inquiry',[a,ia])).inquiry,'client_account_id'),false);
  await assert.rejects(q("INSERT INTO lityfied_watch.inquiries(client_id,request_id,kind,title,details) VALUES($1,$2,'sponsorship','Invalid role','Synthetic player attempt')",[ids.player.id,randomUUID()]),/inquiry unavailable/i);
  const caReq=randomUUID(),cbReq=randomUUID();
  assert.equal((await invoke('open_campaign',[a,ia,'Client campaign attempt',caReq])).status,'not_found');
  assert.equal((await invoke('open_campaign',[o,noAd,'Ineligible campaign',randomUUID()])).status,'not_found');
  const ca=(await invoke('open_campaign',[o,ia,'Owner draft A',caReq])).id;
  const cb=(await invoke('open_campaign',[o,ib,'Owner draft B',cbReq])).id;
  assert.ok(ca&&cb);assert.notEqual(ca,cb);
  assert.equal((await invoke('open_campaign',[o,ia,'Owner draft A',caReq])).status,'duplicate');
  assert.equal((await invoke('open_campaign',[o,ib,'Changed request',caReq])).status,'conflict');
  assert.equal((await invoke('open_campaign',[o,ia,'Second campaign',randomUUID()])).status,'conflict');
  assert.equal((await one('SELECT client_id,state,audience,delivery_enabled FROM lityfied_watch.campaigns WHERE id=$1',[ca])).client_id,ids.a.id);
  assert.equal((await one('SELECT delivery_enabled FROM lityfied_watch.campaigns WHERE id=$1',[ca])).delivery_enabled,false);
  assert.deepEqual((await invoke('read_inquiry',[a,ia])).campaigns,[]); // draft not published
  assert.equal((await invoke('read_inquiry',[o,ia])).campaigns[0].id,ca);
  await assert.rejects(q('UPDATE lityfied_watch.campaigns SET delivery_enabled=true WHERE id=$1',[ca]),/campaign unavailable|check constraint/i);
  await assert.rejects(q("UPDATE lityfied_watch.campaigns SET audience='family' WHERE id=$1",[ca]),/campaign unavailable|check constraint/i);
  await assert.rejects(q("UPDATE lityfied_watch.campaigns SET state='active' WHERE id=$1",[ca]),/check constraint/i);
  await assert.rejects(q('UPDATE lityfied_watch.campaigns SET client_id=$1 WHERE id=$2',[ids.b.id,ca]),/campaign unavailable|foreign key/i);
  const offerReq=randomUUID(),scope='Synthetic draft scope only, no commitment.';
  assert.equal((await invoke('draft_offer',[a,ca,5000,'USD',scope,offerReq])).status,'not_found');
  const oa=(await invoke('draft_offer',[o,ca,5000,'USD',scope,offerReq])).id;
  const ob=(await invoke('draft_offer',[o,cb,7000,'EUR',scope,randomUUID()])).id;
  assert.ok(oa&&ob);
  assert.equal((await invoke('draft_offer',[o,ca,5000,'USD',scope,offerReq])).status,'duplicate');
  assert.equal((await invoke('draft_offer',[o,ca,5001,'USD',scope,offerReq])).status,'conflict');
  assert.deepEqual((await invoke('read_inquiry',[a,ia])).offers,[]);
  assert.equal((await invoke('read_inquiry',[o,ia])).offers[0].id,oa);
  await assert.rejects(q('UPDATE lityfied_watch.offers SET client_id=$1 WHERE id=$2',[ids.b.id,oa]),/foreign key/i);

  // Measured-report storage remains empty by default and has no runtime writer.
  assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_watch.campaign_reports')).n,0);
  const report="INSERT INTO lityfied_watch.campaign_reports(campaign_id,client_id,period_start,period_end,impression_count,click_count,evidence_reference,evidence_sha256,reviewed_by,reviewed_at) VALUES($1,$2,'2026-01-01','2026-01-02',3,1,'synthetic private fixture evidence',$3,$4,now())";
  await assert.rejects(q(report,[ca,ids.b.id,'c'.repeat(64),ids.owner.id]),/foreign key/i);
  await assert.rejects(q(report,[ca,ids.a.id,'c'.repeat(64),ids.a.id]),/report review unavailable/i);
  await assert.rejects(call(API,report,[ca,ids.a.id,'c'.repeat(64),ids.owner.id]),/permission denied/i);
  await q(report,[ca,ids.a.id,'c'.repeat(64),ids.owner.id]); // DBA fixture only
  assert.deepEqual((await invoke('read_inquiry',[a,ia])).reports,[]);
  // Fixture simulates future operator-reviewed nonbinding release only; no
  // actual runtime state-transition, payment or ad delivery is exposed.
  await q("UPDATE lityfied_watch.campaigns SET state='review_ready' WHERE id=$1",[ca]);
  await q("UPDATE lityfied_watch.offers SET state='nonbinding_proposed' WHERE id=$1",[oa]);
  const readA=await invoke('read_inquiry',[a,ia]),readB=await invoke('read_inquiry',[b,ib]);
  assert.equal(readA.campaigns[0].id,ca);assert.equal(readA.offers[0].id,oa);assert.equal(readA.reports.length,1);
  assert.equal(readA.reports[0].evidence_reference,null);
  assert.equal((await invoke('read_inquiry',[o,ia])).reports[0].evidence_reference,'synthetic private fixture evidence');
  assert.deepEqual(readB.reports,[]);assert.deepEqual(readB.offers,[]);assert.deepEqual(readB.campaigns,[]);
  assert.equal((await invoke('read_inquiry',[b,ia])).status,'not_found');

  // Rights/ad eligibility can be withdrawn without delivery, new draft denied.
  await q("UPDATE lityfied_watch.catalog_items SET ad_eligible=false WHERE slug='fixture-adult'");
  assert.equal((await invoke('draft_offer',[o,ca,9000,'USD',scope,randomUUID()])).status,'not_found');
  await q("UPDATE lityfied_watch.campaigns SET state='retired' WHERE id=$1",[ca]);
  await q("UPDATE lityfied_adult.sessions SET revoked_at=now() WHERE digest=$1",[a]);
  assert.equal((await invoke('list_viewing',[a])).status,'not_found');
  assert.equal((await invoke('read_inquiry',[a,ia])).status,'not_found');
  await q('DELETE FROM lityfied_adult.accounts WHERE id=$1',[ids.b.id]);
  assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_watch.progress WHERE account_id=$1',[ids.b.id])).n,0);
  assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_watch.inquiries WHERE client_id=$1',[ids.b.id])).n,0);
  assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_watch.campaigns WHERE client_id=$1',[ids.b.id])).n,0);
  assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_watch.offers WHERE client_id=$1',[ids.b.id])).n,0);
  assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_watch.campaign_reports WHERE client_id=$1',[ids.a.id])).n,1);
  console.log('PASS real in-memory SQL: zero seeded records, exact grants/RLS, adult consent, watchlist/progress isolation and replay/clear generation, owner/client inquiry/campaign/quote isolation, child/delivery denial, private report evidence and account deletion');
 }finally{await db.close();}
});
