import fs from 'node:fs/promises';const {PGlite}=await import(process.env.PGLITE_TEST_MODULE || '@electric-sql/pglite');import t from 'node:assert/strict';try{
const db=new PGlite();for(const f of ['lityfied-inquiries-review.sql','lityfied-inquiry-acknowledgment-staged.sql','lityfied-inquiry-dispatcher-staged.sql'])await db.exec(await fs.readFile(new URL('../ops/'+f,import.meta.url),'utf8'));
const x='a'.repeat(64), y='b'.repeat(64),z='c'.repeat(64);for(const [f,e] of [[x,'one@example.org'],[y,'one@example.org'],[z,'two@example.org']])await db.query("SELECT lityfied_intake.submit_with_ack($1,'guild',$2,'Org','US','Synthetic private fixture',true,'ar')",[f,e]);
const Q=(sql,...args)=>db.query(sql,args).then(r=>r.rows);
const claim=f=>Q('SELECT * FROM lityfied_intake.claim_ack($1)',f);
const verdict=(f,v)=>Q('SELECT lityfied_intake.record_ack_verdict($1,$2)',f,v);
const settle=(f,k,o,m)=>Q('SELECT lityfied_intake.settle_ack($1,$2,$3,$4) AS success',f,k,o,m).then(r=>r[0].success);
t.deepEqual(await claim(x),[]);await verdict(x,false);t.deepEqual(await claim(x),[]);await verdict(x,true);
const [proof]=await claim(x);t.equal(proof.locale,'ar');t.equal(proof.recipient,'one@example.org');t.deepEqual(await claim(x),[]);t.equal(await settle(x,'00000000-0000-0000-0000-000000000000','sent','fake'),false);
t.equal(await settle(x,proof.claim_token,'sent',null),false);t.equal(await settle(x,proof.claim_token,'review',null),true);
t.equal(await settle(x,proof.claim_token,'sent','later'),false);t.deepEqual(await claim(x),[]);
await verdict(y,true);t.deepEqual(await claim(y),[]);await verdict(z,true);
await db.exec("UPDATE lityfied_intake.ack_suppression_verdict SET checked_at=now()-interval '31 seconds' WHERE fingerprint=repeat('c',64)");t.deepEqual(await claim(z),[]);await verdict(z,true);
const [p]=await claim(z);t.equal(await settle(z,p.claim_token,'sent','proof123'),true);t.equal(await settle(z,p.claim_token,'sent','proof123'),false);
await db.exec("CREATE ROLE test_dispatch; GRANT USAGE ON SCHEMA lityfied_intake TO test_dispatch; GRANT EXECUTE ON FUNCTION lityfied_intake.claim_ack(text) TO test_dispatch; SET ROLE test_dispatch;");
await t.rejects(verdict(z,true),/permission denied/);await t.rejects(Q("SELECT * FROM lityfied_intake.inquiries"),/permission denied/);
const retired='d'.repeat(64), current='e'.repeat(64);
await db.exec('RESET ROLE');
for(const f of [retired,current])await db.query("SELECT lityfied_intake.submit_with_ack($1,'guild',$2,'Org','US','Synthetic fixture',true,'en')",[f,f.slice(0,2)+'@example.org']);
await verdict(retired,true);await verdict(current,true);
await Q("UPDATE lityfied_intake.inquiries SET received_at=now()-interval '31 days' WHERE fingerprint=$1",retired);
await db.exec("CREATE ROLE test_review; GRANT USAGE ON SCHEMA lityfied_intake TO test_review; GRANT SELECT ON lityfied_intake.owner_queue TO test_review; SET ROLE test_review;");
t.deepEqual((await Q("SELECT reference FROM lityfied_intake.owner_queue WHERE reference IN ($1,$2)",retired,current)).map(r=>r.reference),[current]);
await t.rejects(Q("SELECT lityfied_intake.purge_expired()"),/permission denied/);
await db.exec("RESET ROLE; CREATE ROLE test_retention; GRANT USAGE ON SCHEMA lityfied_intake TO test_retention; GRANT EXECUTE ON FUNCTION lityfied_intake.purge_expired() TO test_retention; SET ROLE test_retention;");
await t.rejects(Q("SELECT * FROM lityfied_intake.owner_queue"),/permission denied/);
t.equal((await Q("SELECT lityfied_intake.purge_expired() AS count"))[0].count,1);
t.equal((await Q("SELECT lityfied_intake.purge_expired() AS count"))[0].count,0);
await db.exec("RESET ROLE");
for(const table of ['inquiries','acknowledgments','ack_suppression_verdict']){
 const rows=await Q("SELECT fingerprint FROM lityfied_intake."+table+" WHERE fingerprint IN ($1,$2)",retired,current);
 t.deepEqual(rows.map(r=>r.fingerprint),[current]);
}
await db.close();console.log("Dispatcher and retention local PostgreSQL assertions passed");
}catch(e){console.error(e.message);process.exitCode=1;}