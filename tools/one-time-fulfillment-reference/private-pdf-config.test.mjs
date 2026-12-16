import assert from 'node:assert/strict';
import test from 'node:test';
import {createFulfillment} from './fulfillment.mjs';
test('partial asset configuration denies downloads before a database or storage read',async()=>{
 for(const files of [undefined,null,'print',[],{}, {print:null},{print:''},Object.create({print:'inherited.pdf'})]){
  const fail=()=>{throw Error('unexpected access')};
  const app=createFulfillment({stripe:{},pool:{query:fail},webhookSecret:'offline-only',catalog:{fixture:{enabled:true,sku:'IB54',files}},readPrivateAsset:fail});
  await assert.rejects(app.download({identity:{email:'fixture@example.invalid',emailVerified:true,adultBuyer:true},sku:'IB54',fileKey:'print'}),e=>e.status===404);
 }
});
