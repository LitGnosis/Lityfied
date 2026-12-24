const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');const assert=require('node:assert/strict');
const origin='http://127.0.0.1:19192',url=origin+'/watch/party';
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const aCtx=await browser.newContext({viewport:{width:1280,height:900}}),bCtx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const a=await aCtx.newPage(),b=await bCtx.newPage(),errors=[],external=[],paths=[];
 for(const p of [a,b]){p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{paths.push(r.url());if(!r.url().startsWith(origin))external.push(r.url())});}
 await a.goto(url);
 if(process.env.WATCH_PARTY_TEST_ENABLED==='0'){
  await a.waitForFunction(()=>document.querySelector('#lobbyStatus').textContent.includes('not enabled'));
  assert.equal(await a.locator('#create').isDisabled(),true);assert.equal(await a.locator('a[href="/watch"]:visible').count(),2);console.log('PASS disabled gate and independent viewing fallback');return;
 }
 await a.locator('#film').selectOption('borrowed-door');await a.locator('#create').click();await a.locator('#invite').waitFor({state:'visible'});
 const link=await a.locator('#invite').inputValue(),code=link.split('#')[1];assert.match(code,/^[A-Za-z0-9_-]{24}$/);
 await b.goto(link);assert.equal(await b.locator('#joinCode').inputValue(),code);assert.equal(new URL(b.url()).hash,'');
 await b.locator('#join').click();await b.waitForFunction(()=>document.querySelector('#roomStatus').textContent.startsWith('Both viewers'));
 await a.waitForFunction(()=>document.querySelector('#roomStatus').textContent.startsWith('Both viewers'));
 assert.equal(await b.locator('#hostControls').isHidden(),true);assert.equal(await a.locator('#hostControls').isVisible(),true);
 for(const p of [a,b]){await p.waitForFunction(()=>document.querySelector('#player').readyState>=1);await p.locator('#activate').click()}
 await a.locator('#play').click();
 await b.waitForFunction(()=>!document.querySelector('#player').paused&&document.querySelector('#player').currentTime>1,{},{timeout:12000});
 const pos=p=>p.locator('#player').evaluate(v=>v.currentTime);
 assert.ok(Math.abs(await pos(a)-await pos(b))<1.3,'clock sync during playback');
 await a.locator('#pause').click();
 await b.waitForFunction(()=>document.querySelector('#player').paused);
 const paused=await pos(b);await b.waitForTimeout(800);assert.ok(Math.abs(await pos(b)-paused)<.15);
 await a.locator('#seek').evaluate(e=>{e.value='15';e.dispatchEvent(new Event('input',{bubbles:true}))});await a.locator('#seekApply').click();
 await b.waitForFunction(()=>Math.abs(document.querySelector('#player').currentTime-15)<.7,{},{timeout:8000});
 assert.ok(Math.abs(await pos(a)-await pos(b))<1);
 await a.locator('#play').click();
 await b.waitForFunction(()=>!document.querySelector('#player').paused&&document.querySelector('#player').currentTime>15.5);
 const wrong=await a.evaluate(async code=>{const r=await fetch('/api/watch-party',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+'A'.repeat(43)},body:JSON.stringify({action:'poll',room:code,seq:0})});return r.status},code);assert.equal(wrong,404);
 const third=await a.evaluate(async code=>{const r=await fetch('/api/watch-party',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'join',room:code})});return r.status},code);assert.equal(third,404);
 // Captions/mute are local, not shared controls.
 await b.locator('#caption').selectOption('es');await b.locator('#mute').click();
 assert.equal(await b.locator('#player').evaluate(v=>v.muted),true);assert.equal(await a.locator('#player').evaluate(v=>v.muted),false);
 for(const p of [a,b]){assert.equal(await p.evaluate(()=>localStorage.length===0&&sessionStorage.length===0&&document.cookie===''),true);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}
 assert.ok(paths.every(x=>!x.includes(code)),'fragment never sent in browser URL');
 // Simulated network failure pauses guest and leaves a real fallback link.
 await b.route('**/api/watch-party',r=>r.abort());
 await b.waitForFunction(()=>document.querySelector('#player').paused&&document.querySelector('#roomStatus').textContent.includes('Connection ended'),{},{timeout:16000});
 assert.equal(await b.locator('#fallback').getAttribute('href'),'/universe/watch-borrowed-door.html');
 await a.locator('#leave').click();assert.equal(await a.locator('#lobby').isVisible(),true);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS actual two-browser private room, fragment join, real video clock play/pause/seek, local captions/mute, wrong token/third seat rejection, no browser storage/external traffic, connection failure fallback');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
