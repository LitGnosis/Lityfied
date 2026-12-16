import {randomBytes,createHmac,timingSafeEqual} from 'node:crypto';
const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function createQaBuyerAuth({inbox,adultOperatorApproved=false,key,sendCode,now=Date.now}){
 if(!adultOperatorApproved||typeof inbox!=='string'||!/^\S+@\S+\.\S+$/.test(inbox)||!Buffer.isBuffer(key)||key.length<32||typeof sendCode!=='function')throw Error('Missing controlled buyer authorization');
 const principal=inbox.toLowerCase();let pending=null,session=null,next=0;
 const mac=(scope,value)=>createHmac('sha256',key).update(scope+'\0'+value).digest('hex');
 const same=(a,b)=>valid(a)&&valid(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
 return {
  async issue(email){
   if(typeof email!=='string'||email.trim().toLowerCase()!==principal||now()<next)return;
   next=now()+60000;const code=randomBytes(32).toString('hex');
   pending={digest:mac('qa-email',code),expires:now()+600000,attempts:0};
   try{if(await sendCode({recipient:principal,code})!==true)pending=null;}catch{pending=null;}
  },
  redeem(code){
   if(!pending||now()>=pending.expires||pending.attempts>=5)return null;
   pending.attempts++;
   if(!valid(code)||!same(pending.digest,mac('qa-email',code)))return null;
   pending=null;const nonce=randomBytes(32).toString('hex');session={nonce,expires:now()+1800000};
   return nonce+'.'+mac('qa-cookie',nonce);
  },
  verify(cookie){
   if(typeof cookie!=='string'||cookie.length!==129||!session||now()>=session.expires)return null;
   const [nonce,sig]=cookie.split('.');
   if(!same(nonce,session.nonce)||!same(sig,mac('qa-cookie',nonce)))return null;
   return {email:principal,emailVerified:true,adultBuyer:true};
  }
 };
}
