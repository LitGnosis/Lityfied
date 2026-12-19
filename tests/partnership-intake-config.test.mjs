import test from 'node:test';
import assert from 'node:assert/strict';
import {adultResources, optionalTargets, providerOffers, validateOptionalTarget, validateProviderOffer} from '../public/config/monetization.js';
import {businessEmail, capability, contactAddress, inquiryResult, supportsOnlineInquiry} from '../public/config/partnership-intake.js';

test('only exact existing optional workbook and merchandise links resolve',()=>{
  assert.equal(adultResources.books,'https://litgnosis.com/books.html');
  for(const [key,url] of Object.entries(optionalTargets)){
    assert.equal(validateOptionalTarget(key,url),url);
    for(const unexpected of [url+'?ref=x',url+'#other',url+'/',url.replace('https:','http:'),url.replace('https://','https://user@')]){
      assert.equal(validateOptionalTarget(key,unexpected),null);
    }
  }
  assert.equal(validateOptionalTarget('__proto__',optionalTargets.shop),null);
  assert.equal(validateOptionalTarget('books',adultResources.books),null);
});
test('no unapproved payment or service destination is released',()=>{
  for(const [key,value] of Object.entries(providerOffers))assert.equal(validateProviderOffer(key,value),null);
  assert.equal(validateProviderOffer('stripe',{released:true,url:'https://buy.stripe.com/test_00000'}),null);
  assert.equal(validateProviderOffer('gumroadPwyw',{released:false,url:'https://artist.gumroad.com/l/example'}),null);
  assert.equal(validateProviderOffer('ko-fi',{released:true,url:'https://ko-fi.com/example'}),null);
});
test('intake capability and receipts fail closed outside reviewed shapes',()=>{
  assert.deepEqual(capability(200,{enabled:true,acknowledgmentAvailable:true}),{status:'available',acknowledgment:true});
  for(const [http,obj] of [[403,{enabled:true}],[200,{enabled:'true'}],[200,null],[200,{enabled:false,acknowledgmentAvailable:true}]]){
    assert.deepEqual(capability(http,obj),{status:'unavailable',acknowledgment:false});
  }
  const outcomes=[[202,'received_for_review','received'],[400,'invalid_inquiry','invalid'],[409,'acknowledgment_unavailable','acknowledgment-unavailable'],[429,'try_later','rate-limited'],[503,'inquiry_unavailable','unavailable']];
  for(const [http,body,state] of outcomes){
    assert.equal(inquiryResult(http,{status:body}),state);
    assert.equal(inquiryResult(http,{status:'success'}),'unconfirmed');
  }
  assert.equal(inquiryResult(200,{status:'received_for_review'}),'unconfirmed');
  assert.equal(inquiryResult(202,null),'unconfirmed');
});
test('use the exact public contact and never accept investor online',()=>{
  assert.equal(contactAddress('licensing'),businessEmail);
  assert.equal(contactAddress('investor'),businessEmail);
  assert.equal(contactAddress('__proto__'),null);
  assert.equal(supportsOnlineInquiry('investor'),false);
  assert.equal(supportsOnlineInquiry('licensing'),true);
});
