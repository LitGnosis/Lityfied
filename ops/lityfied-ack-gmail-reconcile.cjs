'use strict';

// Offline-tested reconciliation only. The caller must be the existing approved
// Gmail connector for the authorized mailbox, never an HTTP/public route.
const normalizedEmail = /^[a-z0-9!#$%&*+=?^_`{|}~.\/-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const providerId = /^[A-Za-z0-9_-]{1,180}$/;
const REVIEW=Object.freeze({status:'review',messageId:null});
const headersNeeded=Object.freeze(['Message-ID','To','Cc','Bcc']);

function getSentLookup(claim){
 if(!claim||typeof claim.claim_token!=='string'||!uuid.test(claim.claim_token)||
    typeof claim.recipient!=='string'||claim.recipient.length>254||!normalizedEmail.test(claim.recipient))return null;
 const messageId='<ack-'+claim.claim_token+'@lityfied.com>';
 return {messageId,q:'rfc822msgid:'+messageId,labelIds:['SENT'],maxResults:2,metadataHeaders:[...headersNeeded]};
}

async function reconcileSent(claim,adapter){
 const lookup=getSentLookup(claim);
 if(!lookup||!adapter||typeof adapter.listSent!=='function'||typeof adapter.getMetadata!=='function')return REVIEW;
 try{
  const page=await adapter.listSent({q:lookup.q,labelIds:lookup.labelIds,maxResults:lookup.maxResults});
  if(!page||page.nextPageToken||!Array.isArray(page.messages)||page.messages.length!==1)return REVIEW;
  const id=page.messages[0]?.id;
  if(typeof id!=='string'||!providerId.test(id))return REVIEW;
  const msg=await adapter.getMetadata({id,format:'metadata',metadataHeaders:lookup.metadataHeaders});
  if(msg?.id!==id||!Array.isArray(msg.labelIds)||!msg.labelIds.includes('SENT')||msg.labelIds.includes('DRAFT'))return REVIEW;
  const headers=msg.payload?.headers;
  if(!Array.isArray(headers))return REVIEW;
  const get=name=>headers.filter(h=>typeof h?.name==='string'&&h.name.toLowerCase()===name).map(h=>h.value);
  const to=get('to'), ids=get('message-id');
  if(to.length!==1||typeof to[0]!=='string'||to[0].trim().toLowerCase()!==claim.recipient||
     ids.length!==1||ids[0]!==lookup.messageId||get('cc').length||get('bcc').length)return REVIEW;
  return {status:'sent',messageId:id};
 }catch{return REVIEW;}
}
module.exports={getSentLookup,reconcileSent};
