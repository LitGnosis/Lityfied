import test from 'node:test';
import assert from 'node:assert/strict';
import {studioBrief} from '../app/api/studio-licensing/policy';
import {GET,POST} from '../app/api/studio-licensing/route';
import {acknowledgmentChoice,normalize} from '../app/api/inquiries/policy';
const fixture={
  track:'screening',email:'buyer@example.test',organization:'Fixture Library',country:'ca',
  project:'Vespera and the Seventh Window',audience:'Adult library screening',
  timeline:'A Saturday in spring',notes:'A community viewing followed by a guided discussion.',
  adultRepresentative:true,consent:true,website:''
};
const make=(data:unknown,origin='https://lityfied.com')=>new Request('https://lityfied.com/api/studio-licensing',{
  method:'POST',headers:{'Content-Type':'application/json','sec-fetch-site':'same-origin',origin},body:JSON.stringify(data)
});
test('routes five inquiry types into the existing review queue without asking for any email',()=>{
 for(const [track,kind] of [['screening','events'],['rights','licensing'],['production','licensing'],['educator','wholesale'],['wholesale','wholesale']]){
  const brief=studioBrief({...fixture,track});
  assert.ok(brief);
  assert.equal(brief.kind,kind);
  assert.match(brief.details,/^Studio portal: [^|]+ \| Title\/project: Vespera/);
  assert.equal(normalize(brief)?.country,'CA');
  assert.deepEqual(acknowledgmentChoice(brief,fixture.email),{requested:false,locale:null});
 }
});
test('blocks unknown tracks/fields, forged acknowledgment, links, excessive input and opt-in bypass',()=>{
 for(const brief of [
   {...fixture,track:'billing'}, {...fixture,consent:false}, {...fixture,adultRepresentative:'true'},
   {...fixture,acknowledgmentRequested:true}, {...fixture,dateOfBirth:'not accepted'},
   {...fixture,website:'robot'}, {...fixture,audience:'www.example.test'}, {...fixture,notes:' \tshort '},
   {...fixture,email:'broken'}, {...fixture,notes:'x'.repeat(321)}, {...fixture,country:'CAN'},
   {...fixture,notes:'Here is an account number 1234567891234567'},
 ])assert.equal(studioBrief(brief),null);
});
test('requires two independent flags, including private queue configuration; checks origin before the provider',async()=>{
 const settings:Record<string,string>={
   ENABLE_LITYFIED_STUDIO_PORTAL:'false',ENABLE_LITYFIED_INQUIRIES:'true',
   LITYFIED_INQUIRY_DATABASE_URL:'postgresql://test:placeholder@ep-fixture.neon.tech/fixture',
   LITYFIED_INQUIRY_DEDUP_SECRET:'fixture_secret_do_not_use_keep_local'
 };
 const old=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));
 Object.assign(process.env,settings);
 try{
  assert.deepEqual(await (await GET()).json(),{enabled:false});
  assert.equal((await POST(make(fixture))).status,503);
  process.env.ENABLE_LITYFIED_STUDIO_PORTAL='true';
  assert.deepEqual(await (await GET()).json(),{enabled:true});
  assert.equal((await POST(make(fixture,'https://other.test'))).status,403);
  assert.equal((await POST(make({...fixture,notes:'x'.repeat(5000)}))).status,400);
 }finally{
  for(const [key,val] of Object.entries(old)) {if(val===undefined)delete process.env[key];else process.env[key]=val;}
 }
});
