import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCALES, acknowledgmentChoice, acknowledgmentMessage } from '../app/api/inquiries/acknowledgment.mjs';
const ref='a'.repeat(64), recipient='owner@example.org';
test('requires a separate affirmative email choice and supported locale',()=>{
 assert.deepEqual(acknowledgmentChoice({consent:true}),{valid:true,requested:false});
 assert.deepEqual(acknowledgmentChoice({acknowledgmentConsent:false}),{valid:true,requested:false});
 for(const bad of [null,[],{acknowledgmentConsent:'true',language:'en'},{acknowledgmentConsent:true,language:'xx'},{acknowledgmentConsent:true,language:['en']}])assert.equal(acknowledgmentChoice(bad).valid,false);
 for(const language of LOCALES)assert.deepEqual(acknowledgmentChoice({acknowledgmentConsent:true,language}),{valid:true,requested:true,language});
});
test('six fixed translations, same durable key, no visitor content echoed',()=>{
 const messages=LOCALES.map(language=>acknowledgmentMessage({recipient,reference:ref,language,details:'UNTRUSTED'}));
 assert.equal(new Set(messages.map(x=>x.subject)).size,6);
 for(const x of messages){assert.equal(x.recipient,recipient);assert.equal(x.dedupeKey,'lityfied-inquiry-ack:'+ref);assert.ok(x.subject.includes(ref));assert.ok(x.body.includes(ref));assert.ok(!x.body.includes('UNTRUSTED'));}
});
test('rejects malformed rows and header injection',()=>{
 for(const row of [{recipient:'a@example.org\r\nBcc:x@example.org',reference:ref,language:'en'},{recipient,reference:'x',language:'en'},{recipient,reference:ref,language:'invalid'},{recipient:'a@example.org,evil@example.org',reference:ref,language:'en'}])assert.throws(()=>acknowledgmentMessage(row));
});
