import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
const db=new PGlite(), dispatcher='lityfied_intake_dispatch_fixture', intake='lityfied_intake_service_20261214', verifier='lityfied_intake_verifier_fixture';
const signatures=['submit(text,text,text,text,text,text)','submit_with_ack(text,text,text,text,text,text,boolean,text)','claim_ack(text)','record_ack_verdict(text,boolean)','settle_ack(text,uuid,text,text)','purge_expired()'];
async function load(name){
 const text=await readFile(new URL('../ops/'+name,import.meta.url),'utf8');
 // PGlite fixture database defaults to postgres; emulate psql variable interpolation.
 return text.replace("current_database()<>'lityfied'","current_database()<>'postgres'").replace(":'dispatcher_role'","'"+dispatcher+"'").replace(":'verifier_role'","'"+verifier+"'").replaceAll(String.fromCharCode(92)+'gset',';');
}
const access=async(role,s)=>(await db.query("SELECT has_function_privilege($1,'lityfied_intake.'||$2,'EXECUTE') ok",[role,s])).rows[0].ok;
try{
 await db.exec('CREATE SCHEMA lityfied_intake; CREATE TABLE lityfied_intake.private_fixture(i int); CREATE ROLE '+intake+' LOGIN; CREATE ROLE '+dispatcher+' LOGIN; CREATE ROLE '+verifier+' LOGIN; GRANT USAGE ON SCHEMA lityfied_intake TO '+intake+','+dispatcher+','+verifier);
 for(const s of signatures)await db.exec("CREATE FUNCTION lityfied_intake."+s+" RETURNS boolean LANGUAGE sql SECURITY DEFINER AS 'SELECT false'; REVOKE ALL ON FUNCTION lityfied_intake."+s+" FROM PUBLIC");
 await db.exec('GRANT EXECUTE ON FUNCTION lityfied_intake.'+signatures[0]+' TO '+intake);
 const up=await load('lityfied-intake-release-grants-staged.psql'), down=await load('lityfied-intake-release-grants-rollback.psql');
 const denied=async fn=>{await assert.rejects(fn);await db.exec('ROLLBACK');};
 await db.exec('GRANT SELECT ON lityfied_intake.private_fixture TO '+dispatcher);
 await denied(()=>db.exec(up));assert.equal(await access(intake,signatures[1]),false);
 await db.exec('REVOKE SELECT ON lityfied_intake.private_fixture FROM '+dispatcher);
 await db.exec(up);
 for(const [i,s] of signatures.entries()){
  assert.equal(await access(intake,s),i<2);
  assert.equal(await access(dispatcher,s),i===2||i===4);
  assert.equal(await access(verifier,s),i===3);
 }
 await denied(()=>db.exec(up));
 await db.exec(down);
 for(const [i,s] of signatures.entries()){
  assert.equal(await access(intake,s),i===0);
  assert.equal(await access(dispatcher,s),false);
  assert.equal(await access(verifier,s),false);
 }
 console.log('PASS: scoped grant/denial, no table access, repeated rollout fails closed, exact rollback');
}finally{await db.close();}
