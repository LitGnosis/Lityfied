import {neon} from '@neondatabase/serverless';
import Stripe from 'stripe';
import {enabled} from './service.mjs';
export function clients(){
 const e=process.env;
 if(!enabled(e))return null;
 return {stripe:new Stripe(e.STUDIO_TEST_KEY),sql:neon(e.STUDIO_TEST_DATABASE),origin:e.STUDIO_TEST_ORIGIN};
}
export async function lookup(req,c){
 const key=req.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!key)return null;
 const [row]=await c.sql`select * from studio_qa where access_key=${key} and expires_at>now()`;
 return row;
}
export const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
