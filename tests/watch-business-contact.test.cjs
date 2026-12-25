const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const contact='contact@lityfied.com';
const root=path.join(__dirname,'../public');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('adult studio contact links use the verified direct inbound address, no hidden copies',()=>{
 const allowed=new Map([
  ['universe/policies.html',new Set(['hello@litgnosis.com','support@litgnosis.com'])],
  ['corporate/trust.html',new Set(['hello@litgnosis.com'])],
  ['universe/rights.html',new Set(['licensing@litgnosis.com'])],
  ['universe/wholesale.html',new Set(['publishing@litgnosis.com'])],
  ['universe/partners.html',new Set(['partnerships@litgnosis.com'])],
 ]);
 let count=0;
 function scan(dir){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   const file=path.join(dir,entry.name);
   if(entry.isDirectory()){scan(file);continue;}
   if(!file.endsWith('.html'))continue;
   const rel=path.relative(root,file).replaceAll('\\','/');
   if(rel==='universe/watch-programming-teaser.html')continue; // withdrawn, HTTP 410 in production
   const s=fs.readFileSync(file,'utf8');
   for(const match of s.matchAll(/href="(mailto:[^"]+)"/gi)){
    const u=new URL(match[1].replaceAll('&amp;','&'));
    const addr=u.pathname.toLowerCase();
    if(!/@(?:litgnosis\.com|lityfied\.com)$/.test(addr)&&addr!=='litgnosisllc@gmail.com')continue;
    count++;
    assert.ok(addr===contact||allowed.get(rel)?.has(addr),rel+': '+addr);
    assert.equal(u.searchParams.has('cc'),false,rel);
    assert.equal(u.searchParams.has('bcc'),false,rel);
   }
  }
 }
 scan(root);
 assert.ok(count>100,'expected extensive existing public inquiry surface');
 for(const rel of ['universe/lil-lit.html','universe/glowville-lanterns.html']){
  assert.doesNotMatch(read(rel),/mailto:|contact@lityfied\.com|litgnosisllc@gmail\.com/i);
 }
});
test('verified inbound backup and legal/security recipient remain separate',()=>{
 assert.match(read('universe/policies.html'),/forwarded directly to our monitored business Gmail inbox/);
 assert.match(read('universe/policies.html'),/mailto:hello@litgnosis\.com\?subject=Privacy%20request/);
 assert.match(read('corporate/trust.html'),/mailto:hello@litgnosis\.com\?subject=Lityfied%20security%20report/);
 assert.match(read('.well-known/security.txt'),/^Contact: mailto:hello@litgnosis\.com$/m);
 assert.match(read('config/live-endpoints.js'),/fallback: 'contact@lityfied\.com'/);
 assert.doesNotMatch(read('config/live-endpoints.js'),/press@lityfied\.com|deals@litgnosis\.com/);
 assert.match(read('config/partnership-intake.js'),/businessEmail='contact@lityfied\.com'/);
});
