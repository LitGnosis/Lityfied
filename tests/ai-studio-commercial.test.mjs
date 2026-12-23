import test from 'node:test';
import assert from 'node:assert/strict';
import {COMMERCIAL_PACKAGES,buildCommercialPlan,splitMilestones,formatCommercialPlan} from '../public/ai-studio/commercial.js';
const setup = {package:'skit',project:'Sample book launch',audience:'Adult readers',industry:'Publishing / author',region:'EN',targetDate:'2027-02-01',materials:'Illustration',rights:'review'};
const date='2026-12-23T06:00:00.000Z';
test('matches existing quote-only prices and exact midpoint',()=>{
  const expected={skit:29700,anime:79700,brand:149700};
  for (const [id,cents] of Object.entries(expected)) {
    const p=buildCommercialPlan({...setup,package:id,customBudget:'0.01'},date);
    assert.equal(COMMERCIAL_PACKAGES[id].cents,cents);
    assert.equal(p.totalEstimateCents,cents);
    assert.equal(p.milestones.reduce((s,m)=>s+m.proposedAmountCents,0),cents);
    assert.equal(p.brief.schema,'lityfied-commercial-brief/v1');
    assert.equal(p.planningOnly,true);
    assert.match(p.quoteStatus,/Not a quote/);
  }
});
test('custom scope without money cannot fabricate terms; odd cent split exact',()=>{
  const blank=buildCommercialPlan({...setup,package:'custom',customBudget:''},date);
  assert.equal(blank.totalEstimateCents,null);assert.deepEqual(blank.milestones,[]);
  const p=buildCommercialPlan({...setup,package:'custom',customBudget:'799.99'},date);
  assert.deepEqual(p.milestones.map(m=>m.proposedAmountCents),[40000,39999]);
  assert.deepEqual(splitMilestones(1).map(m=>m.proposedAmountCents),[1,0]);
});
test('rejects fabricated package, bad currency, empty scope and impossible date',()=>{
  for(const bad of ['__proto__','constructor','enterprise-plus']) assert.throws(()=>buildCommercialPlan({...setup,package:bad}));
  for(const bad of ['-1','0','1e7','1000001','2.333','xyz']) assert.throws(()=>buildCommercialPlan({...setup,package:'custom',customBudget:bad}));
  assert.throws(()=>buildCommercialPlan({...setup,audience:' '}));
  assert.throws(()=>buildCommercialPlan({...setup,targetDate:'2027-02-30'}));
});
test('never treats material declaration or payment status as rights or entitlement',()=>{
  const p=buildCommercialPlan({...setup,rights:'cleared',entitlement:'premium',payment:'paid'},date);
  assert.match(p.rightsStatus,/not yet verified/i);
  assert.equal(p.planningOnly,true);
  assert.equal('entitlement'in p,false);assert.equal('payment'in p,false);
  const t=formatCommercialPlan(p);assert.match(t,/NOT A BINDING QUOTE, INVOICE, ORDER OR LICENSE/);assert.match(t,/Nothing has been sent, billed or accepted/);
});
test('export compatible brief and deterministic plain text; input remains literal',()=>{
  const p=buildCommercialPlan({...setup,project:'<img src=x onerror=alert(1)>'},date);
  assert.match(formatCommercialPlan(p),/<img src=x onerror=alert\(1\)>/);assert.equal(p.brief.createdAt,date);
  const fields=p.brief.fields;assert.equal(fields.intent,'Proposal request');assert.equal(fields.service,'$297 Viral Skit / Ad');
});
