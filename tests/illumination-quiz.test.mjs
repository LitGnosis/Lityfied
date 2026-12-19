import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { resolveBrand, safeBundle, safeSignup, scoreAnswers } from '../public/illumination/quiz.js';
import { awardQuizXP } from '../public/illumination/passport-adapter.js';
function createLedger() {
  const saved = new Map(), emitted = [];
  const window = { localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},dispatchEvent:e=>emitted.push(e.type) };
  vm.runInNewContext(fs.readFileSync(new URL('../public/universe/scouter-progress.js', import.meta.url), 'utf8'),{window,Event});
  return {ledger:window.LityfiedScouter, saved, emitted};
}
test('five valid questions map to four ordered stages', () => {
  assert.equal(scoreAnswers([0,0,0,0,0]),0);
  assert.equal(scoreAnswers([0,0,1,1,2]),1);
  assert.equal(scoreAnswers([0,2,2,2,2]),2);
  assert.equal(scoreAnswers([3,3,3,3,3]),3);
  for (const invalid of [[], [3,2,1,0,4], [0,0,0,0,'0'],[0,0,0,0,,]]) assert.throws(()=>scoreAnswers(invalid));
});
test('brand selection uses explicit hostnames', () => {
  assert.equal(resolveBrand('litgnosis.com').key,'litgnosis');
  assert.equal(resolveBrand('www.litgnosis.com').home,'https://litgnosis.com/');
  assert.equal(resolveBrand('evil-litgnosis.com').key,'lityfied');
});
test('disabled or unsafe checkout never becomes a URL', () => {
  for(const entry of [null,{enabled:false,url:'https://test.gumroad.com/l/bundle'},{enabled:true,url:'javascript:alert(1)'},{enabled:true,url:'https://buy.stripe.com/test_de28Je2j9'},{enabled:true,url:'https://buy.stripe.com.evil.test/xJ9FA2e4'},{enabled:true,url:'https://user@buy.stripe.com/xJ9FA2e4'}])
    assert.equal(safeBundle(entry),null);
  assert.equal(safeBundle({enabled:true,url:'https://test.gumroad.com/l/bundle'}),'https://test.gumroad.com/l/bundle');
});
test('quiz award credits exactly 35 XP; repeat/reset never re-awards; preserves quest and invite semantics', () => {
  const {ledger}=createLedger();
  assert.equal(ledger.setDay('quest:day-01',true),true);
  assert.equal(ledger.claimInvite('share'),true);
  assert.equal(awardQuizXP(ledger),'earned');
  assert.equal(ledger.read().score,105);
  assert.equal(awardQuizXP(ledger),'duplicate');
  assert.equal(ledger.reset(),true);
  assert.equal(ledger.read().score,0);
  assert.equal(ledger.inviteClaimed('share'),true);
  assert.equal(ledger.record('quiz:illumination-complete'),false);
  assert.equal(awardQuizXP(ledger),'duplicate');
});
test('legacy and blocked browser storage fail closed without displaying points', () => {
  const {ledger,saved}=createLedger();
  assert.equal(awardQuizXP(null),'unavailable');
  saved.set(ledger.key,'[]x');
  assert.equal(awardQuizXP(ledger),'unavailable');
  assert.equal(awardQuizXP({read(){throw Error()}}),'unavailable');
});

test('only recognized HTTPS signup providers are accepted', () => {
  assert.equal(safeSignup({enabled:true,url:'https://a9f12.sibforms.com/serve/abc-DE_F'}),'https://a9f12.sibforms.com/serve/abc-DE_F');
  assert.equal(safeSignup({enabled:true,url:'https://subscribepage.io/my-newsletter'}),'https://subscribepage.io/my-newsletter');
  assert.equal(safeSignup({enabled:true,url:'https://forms.mailerlite.com.example.net/form/1'}),null);
  assert.equal(safeSignup({enabled:true,url:'https://subscribepage.io/a?email=test'}),null);
});
