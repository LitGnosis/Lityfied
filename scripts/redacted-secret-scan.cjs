'use strict';
// Read-only heuristic scan of Git objects. No network, provider calls, raw
// credential logs, filenames, or matched text. Not a substitute for GHAS.
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const patterns=Object.freeze({
 github_classic_or_oauth:/(?<![A-Za-z0-9_])gh[pousr]_[A-Za-z0-9]{36,255}(?![A-Za-z0-9])/g,
 github_fine_grained:/(?<![A-Za-z0-9_])github_pat_[A-Za-z0-9_]{40,255}(?![A-Za-z0-9_])/g,
 stripe_live_secret:/(?<![A-Za-z0-9_])(?:sk|rk)_live_[A-Za-z0-9]{20,250}(?![A-Za-z0-9])/g,
 stripe_test_secret:/(?<![A-Za-z0-9_])(?:sk|rk)_test_[A-Za-z0-9]{20,250}(?![A-Za-z0-9])/g,
 stripe_webhook_secret:/(?<![A-Za-z0-9_])whsec_[A-Za-z0-9]{24,255}(?![A-Za-z0-9])/g,
 pem_private_key:/-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----\s+[A-Za-z0-9+/=\r\n]{64,}/g,
 aws_access_key_id:/(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])/g,
 slack_token:/(?<![A-Za-z0-9_])xox[baprs]-[A-Za-z0-9-]{15,200}(?![A-Za-z0-9])/g,
 google_api_key:/(?<![A-Za-z0-9_])AIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/g,
 openai_key:/(?<![A-Za-z0-9_])sk-(?:proj-)?[A-Za-z0-9_-]{32,255}(?![A-Za-z0-9_-])/g,
 sendgrid_key:/(?<![A-Za-z0-9_])SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g,
 resend_key:/(?<![A-Za-z0-9_])re_[A-Za-z0-9_]{24,99}(?![A-Za-z0-9_])/g,
 postgres_credential_url:/postgres(?:ql)?:\/\/[^\s:/@'"]{1,128}:[^\s/@'"]{8,256}@[A-Za-z0-9.-]+(?::\d+)?(?:\/[^\s'"]*)?/g
});
const limit=16*1024*1024;
const valid=oid=>/^[a-f0-9]{40,64}$/.test(oid);
function scanText(text){
 const counts={};for(const [kind,rx] of Object.entries(patterns)){rx.lastIndex=0;let n=0;while(rx.exec(text)!==null)n++;if(n)counts[kind]=n;}return counts;
}
function git(args,opts={}){
 const r=spawnSync('git',args,{encoding:opts.binary?null:'utf8',input:opts.input,maxBuffer:limit+8*1024*1024,stdio:['pipe','pipe','ignore']});
 if(r.status!==0||r.error)throw Error('Git object read failed; scanner did not establish coverage.');
 return r.stdout;
}
function selected(mode){
 if(mode==='--head'){
  return git(['ls-tree','-r','-z','HEAD']).split('\0').map(x=>/^\d+ blob ([a-f0-9]+)\t/.exec(x)?.[1]).filter(Boolean);
 }
 if(mode==='--history')return git(['rev-list','--objects','--all']).split('\n').map(x=>x.split(' ',1)[0]).filter(valid);
 if(mode!=='--staged')throw Error('Usage: redacted-secret-scan.cjs [--staged|--head|--history|--self-test]');
 const paths=new Set(git(['diff','--cached','--name-only','--diff-filter=ACMR','-z']).split('\0').filter(Boolean));
 return git(['ls-files','--stage','-z']).split('\0').map(x=>{let m=/^(\d+) ([a-f0-9]+) 0\t([\s\S]+)$/.exec(x);return m&&paths.has(m[3])&&m[2];}).filter(Boolean);
}
function run(mode){
 const oids=[...new Set(selected(mode))].filter(valid);
 const rows=oids.length?git(['cat-file','--batch-check=%(objectname) %(objecttype) %(objectsize)'],{input:oids.join('\n')+'\n'}).trim().split('\n'):[];
 const summary={mode,objects:oids.length,textBlobsScanned:0,binarySkipped:0,oversizedSkipped:0,maxBytes:limit,findings:[]};
 for(const row of rows){
  const [oid,type,sizeText]=row.split(' '),size=Number(sizeText);
  if(type!=='blob')continue;
  if(!valid(oid)||!Number.isSafeInteger(size)||size<0)throw Error('Malformed object metadata.');
  if(size>limit){summary.oversizedSkipped++;continue;}
  const content=git(['cat-file','blob',oid],{binary:true});
  if(content.length!==size)throw Error('Git blob length mismatch.');
  if(content.subarray(0,8192).includes(0)){summary.binarySkipped++;continue;}
  summary.textBlobsScanned++;
  const found=scanText(content.toString('utf8'));
  for(const [pattern,count] of Object.entries(found))summary.findings.push({pattern,count,blob:oid.slice(0,12)});
 }
 console.log(JSON.stringify(summary,null,2));
 if(summary.findings.length){console.error('Potential credential material found. Values withheld. Review locally; do not publish or rotate without owner approval.');process.exitCode=1;}
 if(summary.oversizedSkipped)console.error('Some oversized Git objects were not scanned. Review separately; this scan is not exhaustive.');
}
function selfTest(){
 // Construct synthetic matching values at runtime; never write them into a repo
 // file or print them. No provider API validation is attempted.
 const fake='gh'+'p_'+'x'.repeat(36),stripe='sk_'+'test_'+'Q'.repeat(24),pem='-----BEGIN '+'PRIVATE KEY-----\n'+'a'.repeat(72);
 assert.deepEqual(scanText(fake),{github_classic_or_oauth:1});
 assert.deepEqual(scanText(stripe),{stripe_test_secret:1});
 assert.deepEqual(scanText(pem),{pem_private_key:1});
 assert.deepEqual(scanText('The variable STRIPE_SECRET_KEY is not an actual key; ghp_example'),{});
 console.log('Redacted scanner synthetic tests passed. No credential values printed.');
}
try{const mode=process.argv[2]||'--staged';if(mode==='--self-test')selfTest();else run(mode);}catch(e){console.error(e.message);process.exitCode=2;}
