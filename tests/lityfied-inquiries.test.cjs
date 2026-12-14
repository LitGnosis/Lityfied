const { test }=require('node:test');
const a=require('node:assert/strict');
const {normalize,acknowledgmentChoice,fingerprint,readLimited,MAX_BYTES}=require('../app/api/inquiries/policy.ts');
const good={kind:'licensing',email:' Buyer@Example.org ',organization:'One Academy',country:'us',details:'Screening permission for an adult workshop',adultRepresentative:true,consent:true,website:''};
test('valid adult consent and normalized durable dedupe input',()=>{
 const one=normalize(good),two=normalize({...good,email:'buyer@example.org',country:'US'});
 a.deepEqual(one,two);a.equal(fingerprint('fixture',one),fingerprint('fixture',two));
 a.notEqual(fingerprint('fixture',one),fingerprint('fixture',{...one,kind:'events'}));
 for(const p of [{adultRepresentative:false},{consent:false},{website:'trap'},{kind:'other'},{email:'no-domain'},{details:'Details https://untrusted.invalid'},{details:'short'},{details:'detail string\u0000 with null'}])
  a.equal(normalize({...good,...p}),null);
});
test('bounded stream rejects oversized, invalid JSON, and invalid UTF-8',async()=>{
 a.deepEqual(await readLimited(new Request('https://example.org',{method:'POST',body:'{"a":1}'})),{a:1});
 for(const body of ['x'.repeat(MAX_BYTES+1),'broken',Uint8Array.from([255,254])])
  a.equal(await readLimited(new Request('https://example.org',{method:'POST',body})),null);
});

test('optional acknowledgment is explicit, localized and excluded from durable dedupe',()=>{
 const value=normalize(good);
 a.deepEqual(acknowledgmentChoice(good,value.email),{requested:false,locale:null});
 a.deepEqual(acknowledgmentChoice({...good,acknowledgmentRequested:false},value.email),{requested:false,locale:null});
 for(const lang of ['en','es','pt','fr','hi','ar']){
  const request={...good,acknowledgmentRequested:true,acknowledgmentLocale:lang};
  a.deepEqual(acknowledgmentChoice(request,value.email),{requested:true,locale:lang});
  a.equal(fingerprint('fixture',normalize(request)),fingerprint('fixture',value));
 }
 for(const bad of [{acknowledgmentRequested:'true',acknowledgmentLocale:'en'},{acknowledgmentRequested:true},
  {acknowledgmentRequested:true,acknowledgmentLocale:'en-US'},{acknowledgmentLocale:'en'},{acknowledgmentRequested:null}])
  a.equal(acknowledgmentChoice({...good,...bad},value.email),null);
 a.equal(acknowledgmentChoice({acknowledgmentRequested:true,acknowledgmentLocale:'en'},'ø@example.org'),null);
});
