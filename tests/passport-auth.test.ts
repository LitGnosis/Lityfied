import test from 'node:test';
import assert from 'node:assert/strict';
import {GET, POST} from '../app/api/sandbox/passport-auth/route';

const origin='http://127.0.0.1:4199';
const make = (body:unknown, from=origin, host='127.0.0.1:4199') =>
  new Request(origin+'/api/sandbox/passport-auth', {
    method: 'POST', body: JSON.stringify(body),
    headers: {host, origin:from, 'sec-fetch-site':'same-origin', 'content-type':'application/json'}
  });

test('OTP relay is disabled by default, uses invited users only, and returns only a short-lived access token',async()=>{
  const vars={
    LITYFIED_SANDBOX_ENABLED:'false',
    LITYFIED_SANDBOX_ORIGIN:origin,
    LITYFIED_SANDBOX_SUPABASE_URL:'https://fixturepassport.supabase.co',
    LITYFIED_SANDBOX_SUPABASE_ANON_KEY:'sb_publishable_fixture_public_key',
    LITYFIED_SANDBOX_DATABASE_URL:'postgresql://test:placeholder@ep-lityfied-fixture.neon.tech/lityfied_sandbox?sslmode=require'
  };
  const before=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));
  Object.assign(process.env,vars);
  const original=globalThis.fetch;
  let calls=0;
  try {
    globalThis.fetch=async (target,init)=>{
      calls++;
      const url=new URL(String(target));
      assert.equal(url.origin,vars.LITYFIED_SANDBOX_SUPABASE_URL);
      assert.equal(init?.method,'POST');
      assert.equal(new Headers(init?.headers).get('apikey'),vars.LITYFIED_SANDBOX_SUPABASE_ANON_KEY);
      const body=JSON.parse(String(init?.body));
      if(url.pathname.endsWith('/otp')){
        assert.equal(body.create_user,false);
        return Response.json({}, {status:400}); // unknown address must be indistinguishable
      }
      assert.deepEqual(body,{email:'reader@example.test',token:'123456',type:'email'});
      return Response.json({access_token:'access.token.'+'x'.repeat(50),refresh_token:'do-not-return',expires_in:6000});
    };
    const request={action:'request',email:'reader@example.test'};
    assert.equal((await POST(make(request))).status,404);
    assert.equal(calls,0);
    process.env.LITYFIED_SANDBOX_ENABLED='true';
    const cap=await GET(new Request(origin+'/api/sandbox/passport-auth',{headers:{host:'127.0.0.1:4199'}}));
    assert.deepEqual(await cap.json(),{enabled:true,version:'1'});
    assert.equal((await POST(make(request,'https://other.test'))).status,404);
    assert.equal((await POST(make(request,origin,'lityfied.com'))).status,404);
    assert.equal((await POST(make({...request,action:'verify',code:'12345'}))).status,400);
    assert.equal((await POST(make({...request,email:'a'.repeat(2600)}))).status,400);
    assert.equal(calls,0);
    const sent=await POST(make(request));
    assert.equal(sent.status,202);
    assert.deepEqual(await sent.json(),{requested:true});
    const verified=await POST(make({...request,action:'verify',code:'123456'}));
    assert.equal(verified.status,200);
    assert.deepEqual(await verified.json(),{token:'access.token.'+'x'.repeat(50),expiresIn:3600});
    assert.equal(verified.headers.get('cache-control'),'no-store');
    assert.equal(calls,2);
    process.env.LITYFIED_SANDBOX_SUPABASE_ANON_KEY='sb_secret_dont_use';
    assert.equal((await POST(make(request))).status,404);
    assert.equal(calls,2);
  } finally {
    globalThis.fetch=original;
    for(const [key,value] of Object.entries(before)) {
      if (value===undefined) delete process.env[key]; else process.env[key]=value;
    }
  }
});
