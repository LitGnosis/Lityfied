'use strict';
// Wiring boundary only: no credentials, route, scheduler, transport, or fallback.
// Caller supplies a dispatcher-role claim/settle adapter and independently
// authorized authoritative consent/suppression reader, never a verdict writer.
const LOCALES = new Set(['en','es','pt','fr','hi','ar']);
const REF = /^[a-f0-9]{64}$(?![\s\S])/;
const TOKEN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$(?![\s\S])/;
const EMAIL = /^[a-z0-9!#$%&*+=?^_`{|}~./-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$(?![\s\S])/;
const PROVIDER_ID = /^[A-Za-z0-9_-]{1,180}$(?![\s\S])/;
const fresh = (t, n) => Number.isSafeInteger(t) && t <= n && n - t <= 15000;

async function dispatchInquiryReceipt(reference, deps) {
 if (deps?.enabled !== true) return 'disabled';
 const {claim, settle, verify, send, now=Date.now} = deps;
 if (typeof reference !== 'string' || !REF.test(reference) ||
     [claim, settle, verify, send, now].some(fn => typeof fn !== 'function')) return 'unavailable';
 let item;
 try { item = await claim(reference); }
 catch { return 'unavailable'; } // An ambiguous claim is never retried here.
 if (!item) return 'not_claimed';
 const {reference: ref, recipient, locale, claim_token: token} = item;
 if (ref !== reference || typeof token !== 'string' || !TOKEN.test(token)) return 'review_unsettled';
 async function record(outcome, id) {
  try { return await settle(reference, token, outcome, id) === true ? outcome : 'review_unsettled'; }
  catch { return 'review_unsettled'; }
 }
 if (typeof recipient !== 'string' || recipient.length > 254 || !EMAIL.test(recipient) ||
     !LOCALES.has(locale)) return record('review', null);
 const exact = Object.freeze({reference, recipient, locale});
 let verdict;
 try { verdict = await verify(exact); }
 catch { return record('review', null); }
 let checked;
 try { checked = now(); } catch { return record('review', null); }
 if (!Number.isSafeInteger(checked) || !verdict || verdict.reference !== reference ||
     verdict.recipient !== recipient || verdict.locale !== locale ||
     verdict.consent !== true || verdict.suppressed !== false ||
     !fresh(verdict.checkedAtMs, checked)) return record('review', null);

 // Acknowledgment adapter owns the static localized receipt template.
 // Do not pass organization, country, inquiry details, or consent data to it.
 // The adapter must return exact verified provider acceptance, not a guess.
 let receipt;
 try { receipt = await send(exact); }
 catch { return record('review', null); }
 if (receipt?.accepted !== true || receipt.reference !== reference ||
     receipt.recipient !== recipient || typeof receipt.messageId !== 'string' ||
     !PROVIDER_ID.test(receipt.messageId)) return record('review', null);
 return record('sent', receipt.messageId);
}
module.exports = {dispatchInquiryReceipt};
