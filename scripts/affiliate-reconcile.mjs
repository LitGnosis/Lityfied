#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const ref = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const currency = /^[A-Z]{3}$/;
const max = 100_000_000_000;
function check(ok,msg) {if(!ok) throw Error(msg);}
function shape(o, fields) {
  check(o && Object.getPrototypeOf(o)===Object.prototype,'Expected plain record');
  check(Object.keys(o).length===fields.length && fields.every(k=>Object.hasOwn(o,k)), 'Unexpected or missing fields; strip all personal data');
}
function day(d) {
  const t=typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(d) : NaN;
  return Number.isFinite(t) && new Date(t).toISOString().slice(0,10)===d;
}
function token(s) {return typeof s==='string' && ref.test(s);}
function amounts(...args) {return args.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=max);}
function sum(a,b) {const n=a+b;check(Number.isSafeInteger(n),'Totals exceed safe range');return n;}
export function reconcile(input) {
  shape(input,['version','provider','coverage','orders','payouts']);
  check(input.version===1 && input.provider==='gumroad','Unsupported snapshot/provider');
  shape(input.coverage,['from','through','sales','payouts']);
  const {from,through}=input.coverage;
  check(day(from)&&day(through)&&from<=through,'Invalid reporting dates');
  check(['unverified','reviewed-export'].includes(input.coverage.sales)&&['unverified','reviewed-export'].includes(input.coverage.payouts),'Invalid evidence coverage');
  check(Array.isArray(input.orders)&&Array.isArray(input.payouts)&&input.orders.length+input.payouts.length<=50000,'Invalid exports');
  const seen=new Set(), groups=new Map(), cash=new Map(), matched=new Set(), payoutEvidence=new Set();
  function unique(key) {check(!seen.has(key),'Duplicate record');seen.add(key);}
  for(const o of input.orders) {
    shape(o,['orderRef','day','audience','campaign','currency','gross','refund','feeNet','commissionNet','taxNet','sellerNet']);
    check(o.audience==='adult','Only adult commerce allowed');
    check(token(o.orderRef)&&token(o.campaign)&&typeof o.currency==='string'&&currency.test(o.currency),'Use opaque IDs, not contact details');
    check(day(o.day)&&from<=o.day&&o.day<=through,'Order outside reporting dates');
    check(amounts(o.gross,o.refund,o.feeNet,o.commissionNet,o.taxNet,o.sellerNet)&& o.gross>0 && o.refund>=0 && o.refund<=o.gross && o.commissionNet>=0 && o.taxNet>=0,'Invalid order amounts');
    check(o.sellerNet===o.gross-o.refund-o.feeNet-o.commissionNet-o.taxNet,'Provider totals do not reconcile');
    unique('sale:'+o.orderRef);
    const key=o.campaign+':'+o.currency;
    const g=groups.get(key)??{campaign:o.campaign,currency:o.currency,conversions:0,refunds:0,fullRefunds:0,gross:0,refund:0,feeNet:0,commissionNet:0,taxNet:0,sellerNet:0};
    g.conversions++; if(o.refund>0)g.refunds++; if(o.refund===o.gross)g.fullRefunds++;
    for(const k of ['gross','refund','feeNet','commissionNet','taxNet','sellerNet'])g[k]=sum(g[k],o[k]);
    groups.set(key,g);
  }
  for(const p of input.payouts) {
    shape(p,['payoutRef','day','currency','amount','providerState','settlementEvidenceRef','settlementAmount','settlementCurrency']);
    check(token(p.payoutRef)&&typeof p.currency==='string'&&currency.test(p.currency)&&day(p.day)&&from<=p.day&&p.day<=through&&amounts(p.amount)&&p.amount>0,'Invalid payout record');
    check(['pending','failed','disbursed'].includes(p.providerState),'Invalid payout state');
    unique('payout:'+p.payoutRef);
    const g=cash.get(p.currency)??{currency:p.currency,providerDisbursed:0,matchedSettlement:0,unmatchedDisbursed:0,pending:0,failed:0};
    if(p.settlementEvidenceRef!==null){
      check(token(p.settlementEvidenceRef)&&p.providerState==='disbursed'&&p.amount===p.settlementAmount&&p.currency===p.settlementCurrency,'Settlement does not match provider evidence');
      check(!payoutEvidence.has(p.settlementEvidenceRef),'Duplicate settlement evidence');
      payoutEvidence.add(p.settlementEvidenceRef); matched.add(p.payoutRef);
    } else check(p.settlementAmount===null&&p.settlementCurrency===null,'Settlement must include evidence');
    if(p.providerState==='disbursed'){
      g.providerDisbursed=sum(g.providerDisbursed,p.amount);
      const k=matched.has(p.payoutRef)?'matchedSettlement':'unmatchedDisbursed';g[k]=sum(g[k],p.amount);
    } else g[p.providerState]=sum(g[p.providerState],p.amount);
    cash.set(p.currency,g);
  }
  return {coverage:input.coverage, attributions:input.coverage.sales==='reviewed-export'?[...groups.values()]:null,
    merchantPayouts:input.coverage.payouts==='reviewed-export'?[...cash.values()]:null,
    caveats:['No click tracking or conversion-rate denominator; provider attribution only.',
      'Merchant settlements are not affiliate bank receipts, campaign revenue, or proof of payee payout.',
      'Settlement matching checks input references only; human must verify source evidence.',
      'No data means unknown unless the owner checked an empty complete export. Separate currencies; no FX.']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try {check(process.argv.length===3,'Usage: node scripts/affiliate-reconcile.mjs SNAPSHOT.json');
    const raw=readFileSync(process.argv[2]);check(raw.byteLength<=12_000_000,'Snapshot too large');
    console.log(JSON.stringify(reconcile(JSON.parse(raw)),null,2));
  } catch(e) { console.error(e instanceof SyntaxError?'Invalid snapshot JSON':typeof e.code==='string'?'Snapshot cannot be read':e.message); process.exitCode=1; }
}
