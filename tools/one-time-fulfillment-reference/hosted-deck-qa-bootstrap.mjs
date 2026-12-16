import {createHash,randomBytes} from 'node:crypto';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
export const DECK_PROOFS=Object.freeze([
 Object.freeze({sku:'IB54',size:34402,sha:'e37453438a5e0bc783fb525f4a79303c7abd8550b88b7c4d21c57775d0341d62'}),
 Object.freeze({sku:'SO60',size:74341,sha:'b6948012f3562677d42dc35d16e494daeb88ba72dccc11e801ccec9072504c60'})
]);
export async function seedDisposableDeckDb({admin,dir,baselineSql,privatePdfSql}){
 if(typeof admin?.query!=='function'||!dir)throw Error('Missing isolated database bootstrap');
 const location=await realpath(dir);
 const assets=await Promise.all(DECK_PROOFS.map(async x=>{
  const filename=x.sku+'-home-print-sheets.pdf', file=await realpath(resolve(location,filename));
  if(!file.startsWith(location+sep))throw Error('Invalid private fixture root');
  const bytes=await readFile(file);
  if(bytes.length!==x.size||createHash('sha256').update(bytes).digest('hex')!==x.sha)throw Error('Private fixture integrity mismatch');
  return {sku:x.sku,filename,bytes};
 }));
 await admin.query(baselineSql);await admin.query(privatePdfSql);
 await admin.query('BEGIN'); // caller must provide one pinned client, not a pooled query
 try {
  for(const x of assets) await admin.query("INSERT INTO lgu_fulfillment.private_pdf_assets(sku,file_key,filename,pdf_bytes) VALUES($1,'print',$2,$3)",[x.sku,x.filename,x.bytes]);
  // Isolated ingress+fulfillment handler has no direct PDF read rights.
  await admin.query("CREATE ROLE lgu_qa_app NOINHERIT; CREATE ROLE lgu_qa_pdf NOINHERIT; GRANT USAGE ON SCHEMA lgu_fulfillment TO lgu_qa_app,lgu_qa_pdf; GRANT SELECT,INSERT,UPDATE ON lgu_fulfillment.events,lgu_fulfillment.holds,lgu_fulfillment.orders,lgu_fulfillment.outbox TO lgu_qa_app; GRANT USAGE ON ALL SEQUENCES IN SCHEMA lgu_fulfillment TO lgu_qa_app; GRANT EXECUTE ON FUNCTION lgu_fulfillment.read_private_pdf(text,text,text) TO lgu_qa_pdf;");
  await admin.query('COMMIT');
 }catch(e){await admin.query('ROLLBACK');throw e;}
}
export function buildQaDeckCatalog(env){
 const catalog={};
 for(const [sku,amountMinor] of [['IB54',1499],['SO60',1999]]){
  const price=env['LGU_QA_'+sku+'_PRICE'],paymentLink=env['LGU_QA_'+sku+'_LINK'];
  if(!/^price_[A-Za-z0-9]+$/.test(price||'')||!/^plink_[A-Za-z0-9]+$/.test(paymentLink||'')||Object.hasOwn(catalog,price))throw Error('Missing account-local sandbox price or payment link');
  catalog[price]={sku,amountMinor,currency:'usd',enabled:true,paymentLink,files:{print:'private-pdf'}};
 }
 return catalog;
}
// Tokens are generated in process only. Never log code, mailbox, provider payload or authorization.
export function createApprovedQaMailer({inbox,sendOnce}){
 if(typeof inbox!=='string'||typeof sendOnce!=='function')throw Error('Missing permitted one-time sender');
 let used=false;
 return async ({recipient,code})=>{
  if(used||recipient!==inbox.toLowerCase()||!(/^[a-f0-9]{64}$/).test(code))return false;
  used=true; // A provider timeout must not trigger a duplicate send.
  return (await sendOnce({idempotencyKey:'lgu-deck-qa:'+randomBytes(16).toString('hex'),recipient,subject:'Your private deck QA code',body:'Paste this one-time code on the isolated QA page. It expires in 10 minutes.\n\n'+code}))===true;
 };
}
