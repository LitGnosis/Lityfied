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
// Narrow read-only bridge for the existing managed Gmail connector. No sender.
async function managedGmailReadAdapter(connector,linkId){
 if(!connector||typeof linkId!=='string'||!/^link_[a-z0-9]+$/.test(linkId))return null;
 const unpack=r=>{
  if(!r||r.isError||!r.structuredContent||r.structuredContent.error_code)throw Error('Mailbox read unavailable');
  return r.structuredContent;
 };
 try{
  const profile=unpack(await connector.getProfile({link_id:linkId}));
  if(profile.email!=='litgnosisllc@gmail.com')return null;
  return Object.freeze({
   async listSent({q,labelIds,maxResults}){
    if(typeof q!=='string'||!/^rfc822msgid:<ack-[a-f0-9-]{36}@lityfied\.com>$/.test(q)||
       maxResults!==2||labelIds?.length!==1||labelIds[0]!=='SENT')throw Error('Unexpected lookup');
    const p=unpack(await connector.searchEmailIds({link_id:linkId,query:q,label_ids:['SENT'],max_results:2}));
    if(!Array.isArray(p.message_ids))throw Error('Missing message IDs');
    return {messages:p.message_ids.map(id=>({id})),nextPageToken:p.next_page_token};
   },
   async getMetadata({id,format,metadataHeaders}){
    if(!providerId.test(id)||format!=='metadata'||JSON.stringify(metadataHeaders)!==JSON.stringify(headersNeeded))throw Error('Unexpected metadata request');
    const m=unpack(await connector.readEmail({link_id:linkId,message_id:id,format:'metadata',metadata_headers:[...headersNeeded]}));
    return {id:m.id,labelIds:m.label_ids,payload:{headers:m.payload?.headers}};
   },
  });
 }catch{return null;}
}
module.exports={getSentLookup,reconcileSent,managedGmailReadAdapter};
