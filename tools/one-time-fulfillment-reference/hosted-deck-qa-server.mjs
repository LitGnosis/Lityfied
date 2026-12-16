// Isolated hosted QA wrapper only. Never mount beside production routes.
import {createServer} from 'node:http';
import {pipeline} from 'node:stream/promises';
import {createQaBuyerAuth} from './hosted-deck-qa-auth.mjs';
import {createFulfillment} from './fulfillment.mjs';
import {createPrivatePdfReader} from './private-pdf-reader.mjs';
async function limited(req,max){
 let size=0;const chunks=[];
 for await(const b of req){size+=b.length;if(size>max)throw Object.assign(Error('too large'),{status:413});chunks.push(b);}
 return Buffer.concat(chunks);
}
const lockHeaders={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
export async function createHostedDeckQa({mode,origin,expectedAccount,stripe,webhookSecret,pool,readerPool,catalog,approvals,mail}){
 if(mode!=='isolated-sandbox'||!/^acct_[A-Za-z0-9]+$/.test(expectedAccount||'')||
    typeof stripe?.accounts?.retrieve!=='function'||typeof webhookSecret!=='string'||!webhookSecret.startsWith('whsec_'))throw Error('Missing isolated Stripe authorization');
 const u=new URL(origin);
 if(u.protocol!=='https:'||u.origin!==origin||!u.hostname.endsWith('.onrender.com'))throw Error('Isolated Render origin required');
 const account=await stripe.accounts.retrieve();
 if(account?.id!==expectedAccount)throw Error('Unexpected Stripe sandbox account');
 if(typeof stripe?.prices?.retrieve!=='function'||Object.keys(catalog??{}).length!==2)throw Error('Missing isolated two-deck catalog');
 const amounts={IB54:1499,SO60:1999}, seen=new Set();
 for(const [id,entry] of Object.entries(catalog)){
  const price=await stripe.prices.retrieve(id);
  if(price?.id!==id||price.livemode!==false||price.active!==true||price.currency!=='usd'||price.type!=='one_time'||
     !Object.hasOwn(amounts,entry?.sku)||seen.has(entry.sku)||price.unit_amount!==amounts[entry.sku]||
     entry.amountMinor!==price.unit_amount||entry.currency!=='usd'||entry.enabled!==true||
     !/^plink_[A-Za-z0-9]+$/.test(entry.paymentLink||'')||!entry.files?.print)throw Error('Unapproved QA price');
  seen.add(entry.sku);
 }
 const approvedInbox=approvals?.inbox?.toLowerCase();
 const scopedStripe={webhooks:stripe.webhooks,paymentIntents:stripe.paymentIntents,charges:stripe.charges,disputes:stripe.disputes,
  checkout:{sessions:{listLineItems:(...args)=>stripe.checkout.sessions.listLineItems(...args),retrieve:async(...args)=>{
   const checkout=await stripe.checkout.sessions.retrieve(...args);
   return checkout?.customer_details?.email?.trim().toLowerCase()===approvedInbox?checkout:{...checkout,payment_status:'unpaid'};
  }}}};
 const f=createFulfillment({stripe:scopedStripe,pool,webhookSecret,catalog,live:false,readPrivateAsset:createPrivatePdfReader(readerPool)});
 const auth=createQaBuyerAuth({...approvals,sendCode:mail});
 return createServer(async(req,res)=>{
  const end=(code,message='')=>{res.writeHead(code,{...lockHeaders,'Content-Type':'text/plain; charset=utf-8'});res.end(message);};
  try{
   const target=new URL(req.url,origin);
   if(target.origin!==origin)return end(400);
   if(req.method==='POST'&&target.pathname==='/webhooks/stripe'){
    await f.handle(await limited(req,1024*1024),req.headers['stripe-signature']);
    return end(200,'OK');
   }
   if(req.method==='GET'&&target.pathname==='/healthz')return end(200,'isolated test only');
   if(req.method==='GET'&&target.pathname==='/buyer'){
    res.writeHead(200,{...lockHeaders,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});
    return res.end('<!doctype html><html lang="en"><meta charset="utf-8"><title>Isolated deck test</title><h1>Isolated deck test</h1><form method="post" action="/buyer/challenge"><label>Designated test email <input required type="email" name="email"></label><button>Send test code</button></form><form method="post" action="/buyer/verify"><label>Code from your inbox <input required name="code" autocomplete="one-time-code" maxlength="64"></label><button>Verify ownership</button></form><p><a href="/private/deck/IB54">Download IB54</a> · <a href="/private/deck/SO60">Download SO60</a></p></html>');
   }
   if(req.method==='POST'&&['/buyer/challenge','/buyer/verify'].includes(target.pathname)){
    if(req.headers.origin!==origin||!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers['content-type']||''))return end(403);
    const form=new URLSearchParams((await limited(req,2048)).toString('utf8'));
    if(target.pathname==='/buyer/challenge'){await auth.issue(form.get('email'));return end(202,'If the designated inbox matches, check it for a code.');}
    const cookie=auth.redeem(form.get('code'));if(!cookie)return end(403,'Invalid or expired code.');
    res.writeHead(303,{...lockHeaders,Location:'/buyer','Set-Cookie':'__Host-lgDeckQa='+cookie+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=1800'});return res.end();
   }
   const deck=target.pathname.match(/^\/private\/deck\/(IB54|SO60)$/);
   if(req.method==='GET'&&deck){
    const candidates=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('__Host-lgDeckQa='));
    const identity=candidates.length===1?auth.verify(candidates[0].slice('__Host-lgDeckQa='.length)):null;
    const {headers,stream}=await f.download({identity,sku:deck[1],fileKey:'print'});
    res.writeHead(200,{...lockHeaders,...headers});return await pipeline(stream,res);
   }
   return end(404);
  }catch(e){if(res.headersSent)return res.destroy();return end([400,401,403,404,413].includes(e?.status)?e.status:503);}
 });
}
