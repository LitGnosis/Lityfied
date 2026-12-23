'use strict';
const TEXT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const ASR_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const TEXT_MODEL = 'openai/gpt-oss-20b';
const ASR_MODEL = 'whisper-large-v3';
const FIXTURE = 'Write one fictional sentence about an imaginary lantern. No real people, brands, customer information or confidential material.';
const GATES = ['LITYFIED_GROQ_OWNER_TEST_ONLY','LITYFIED_GROQ_FREE_ONLY_VERIFIED'];
class GroqTestError extends Error {
  constructor(code) { super(code); this.name='GroqTestError'; this.code=code; }
}
const fail = code => { throw new GroqTestError(code); };
// Fixed locally generated synthetic tone; no customer audio or caller-supplied data.
// Intended for transport tests, not a meaningful speech accuracy benchmark.
function syntheticWav() {
  const rate=16000, samples=rate*2, wav=Buffer.alloc(44+samples*2);
  wav.write('RIFF',0); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*2,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34);
  wav.write('data',36); wav.writeUInt32LE(samples*2,40);
  for(let i=0;i<samples;i++) wav.writeInt16LE(Math.round(Math.sin(2*Math.PI*440*i/rate)*1500),44+i*2);
  return wav;
}
async function boundedJson(res) {
  if(!res.body) fail('INVALID_RESPONSE');
  const reader=res.body.getReader(); let total=0; const chunks=[];
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      total+=value.byteLength;
      if(total>64*1024) { await reader.cancel(); fail('RESPONSE_TOO_LARGE'); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  try {return JSON.parse(Buffer.concat(chunks).toString('utf8'));} catch {fail('INVALID_RESPONSE');}
}
// Deliberately not mounted. Construct once in an isolated owner-run process.
// Injected fetch is reserved for local deterministic tests, never public request input.
function createGroqOwnerTestAdapter({ env=process.env, fetchImpl=globalThis.fetch }={}) {
  const used=new Set();
  let blocked=false;
  function credential() {
    if(blocked) fail('OWNER_TEST_STOPPED');
    if(!GATES.every(name=>env[name]==='true')) fail('OWNER_TEST_DISABLED');
    const key=env.LITYFIED_GROQ_TEST_KEY;
    if(typeof key!=='string'||!/^gsk_[A-Za-z0-9_-]{16,250}$/.test(key)) fail('TEST_CREDENTIAL_MISSING');
    return key;
  }
  async function request(kind, url, body, contentType) {
    const key=credential();
    if(used.has(kind)) fail('LOCAL_TEST_BUDGET_EXHAUSTED');
    used.add(kind);
    let parsed;
    try {
      const headers={Authorization:'Bearer '+key,Accept:'application/json'};
      if(contentType) headers['Content-Type']=contentType;
      const res=await fetchImpl(url,{method:'POST',redirect:'error',headers,body,signal:AbortSignal.timeout(15000)});
      if(res.status===429) { blocked=true; fail('RATE_LIMITED'); }
      if(res.status===401||res.status===403) {blocked=true;fail('AUTHORIZATION_FAILED');}
      if(res.status===402) {blocked=true;fail('BILLING_REQUIRED');}
      if(!res.ok) {blocked=true;fail('PROVIDER_REJECTED');}
      if(!(res.headers.get('content-type')||'').toLowerCase().includes('application/json')) fail('INVALID_RESPONSE');
      parsed=await boundedJson(res);
      const value=kind==='text'?parsed?.choices?.[0]?.message?.content:parsed?.text;
      if(typeof value!=='string'||value.length>4096||value.includes(key)||/gsk_[A-Za-z0-9_-]{16,}/.test(value)||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)||(kind==='text'&&!value.trim())) fail('INVALID_OUTPUT');
      return Object.freeze({fixture:kind,model:kind==='text'?TEXT_MODEL:ASR_MODEL,text:value});
    } catch(e) {
      blocked=true;
      // Never expose provider response bodies, transport messages, headers or causes.
      if(e instanceof GroqTestError) throw e;
      fail(e?.name==='TimeoutError'||e?.name==='AbortError'?'PROVIDER_TIMEOUT':'PROVIDER_UNAVAILABLE');
    }
  }
  return Object.freeze({
    text:()=>request('text',TEXT_URL,JSON.stringify({model:TEXT_MODEL,messages:[{role:'user',content:FIXTURE}],max_completion_tokens:256,stream:false}),'application/json'),
    transcribe:()=>{
      const form=new FormData();
      form.set('model',ASR_MODEL); form.set('response_format','json'); form.set('language','en');
      form.set('file',new Blob([syntheticWav()],{type:'audio/wav'}),'synthetic-tone.wav');
      return request('asr',ASR_URL,form);
    }
  });
}
module.exports={createGroqOwnerTestAdapter,GroqTestError};
