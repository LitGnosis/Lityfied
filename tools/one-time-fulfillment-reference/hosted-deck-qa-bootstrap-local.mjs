import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {seedDisposableDeckDb,buildQaDeckCatalog,createApprovedQaMailer} from './hosted-deck-qa-bootstrap.mjs';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await seedDisposableDeckDb({admin:{query:async(s,p)=>p?.length?db.query(s,p):db.exec(s)},dir:process.env.DECK_PDF_FIXTURE_DIR,
 baselineSql:await readFile(new URL('./hosted-deck-qa-baseline.sql',import.meta.url),'utf8'),
 privatePdfSql:await readFile(new URL('./private-pdf-storage-staged.sql',import.meta.url),'utf8')});
 assert.equal((await db.query("SELECT count(*)::int AS n FROM lgu_fulfillment.private_pdf_assets")).rows[0].n,2);
 await db.exec('SET ROLE lgu_qa_pdf');
 await assert.rejects(db.query('SELECT * FROM lgu_fulfillment.private_pdf_assets'),e=>e.code==='42501');
 assert.equal((await db.query("SELECT * FROM lgu_fulfillment.read_private_pdf('other@example.invalid','IB54','print')")).rows.length,0);
 await db.exec('RESET ROLE; SET ROLE lgu_qa_app');
 await assert.rejects(db.query("SELECT * FROM lgu_fulfillment.read_private_pdf('other@example.invalid','IB54','print')"),e=>e.code==='42501');
 await db.exec('RESET ROLE');
 assert.throws(()=>buildQaDeckCatalog({}),/sandbox/);
 let attempts=0;const send=createApprovedQaMailer({inbox:'owner@example.invalid',sendOnce:async()=>{attempts++;throw Error('timeout');}});
 assert.equal(await send({recipient:'other@example.invalid',code:'a'.repeat(64)}),false);
 await assert.rejects(send({recipient:'owner@example.invalid',code:'a'.repeat(64)}),/timeout/);
 assert.equal(await send({recipient:'owner@example.invalid',code:'a'.repeat(64)}),false);
 assert.equal(attempts,1);
 console.log('PASS: actual private fixtures staged in disposable PostgreSQL, role isolation, no grant no bytes, no mail retry on uncertain acceptance');
}finally{await db.close();}
