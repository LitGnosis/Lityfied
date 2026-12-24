const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const slow=Number(process.env.AURA_TEST_DELAY_MS)>0,hold=slow?3000:1300,settle=slow?1300:400;
const openDelay=Number(process.env.AURA_TEST_OPEN_DELAY_MS)||0,expectTimeout=openDelay>12000;
const url='http://127.0.0.1:19191/universe/games/sovereign-aura/online/index.html';
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
try{
 const contexts=await Promise.all([browser.newContext({viewport:{width:1000,height:900}}),browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})]);
 const [a,b]=await Promise.all(contexts.map(c=>c.newPage()));let last=[null,null],external=[],errors=[];
 for(const [i,p] of [a,b].entries()){p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:19191/'))external.push(r.url())});p.on('response',async r=>{if(r.url().endsWith('/api/aura-room')&&r.ok()){const v=await r.json().catch(()=>null);if(v?.state)last[i]=v.state}})}
 await Promise.all([a.goto(url),b.goto(url)]);
 let creates=0,joins=0;
 a.on('request',r=>{if(r.url().endsWith('/api/aura-room')&&r.postDataJSON()?.action==='create')creates++});
 b.on('request',r=>{if(r.url().endsWith('/api/aura-room')&&r.postDataJSON()?.action==='join')joins++});
 await a.locator('#create').click();
 if(openDelay>3000){
  await a.waitForFunction(()=>document.querySelector('#lobbyStatus').textContent.startsWith('Still creating'));
  assert.equal(await a.locator('#create').isDisabled(),true);
  assert.equal(await a.locator('#joinForm button').isDisabled(),true);
 }
 if(expectTimeout){
  await a.waitForFunction(()=>document.querySelector('#lobbyStatus').textContent.includes('No automatic retry'),{},{timeout:16000});
  await a.waitForTimeout(1800);
  assert.equal(creates,1);assert.equal(await a.locator('#create').isEnabled(),true);assert.equal(await a.locator('#invite').isHidden(),true);
  console.log('PASS action-specific invitation timeout restores manual retry without duplicate creation');
  return;
 }
 await a.locator('#invite').waitFor({state:'visible'});const code=await a.locator('#invite').inputValue();assert.equal(code.length,24);assert.equal(creates,1);
 await contexts[0].grantPermissions(['clipboard-read','clipboard-write']);await a.locator('#copyLink').click();const link=await a.evaluate(()=>navigator.clipboard.readText());assert.equal(link,url+'#invite='+code,'actual copied invite link');await b.goto('about:blank');await b.goto(link);await b.waitForFunction(()=>document.querySelector('#joinCode').value.length===24);assert.equal(await b.locator('#joinCode').inputValue(),code);assert.equal(new URL(b.url()).hash,'');assert.equal(joins,0,'invite link must not automatically join');await b.locator('#joinForm button').click();
 if(openDelay>3000){
  await b.waitForFunction(()=>document.querySelector('#lobbyStatus').textContent.startsWith('Still joining'));
  assert.equal(await b.locator('#create').isDisabled(),true);
  assert.equal(await b.locator('#joinForm button').isDisabled(),true);
 }
 await b.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Live 2-player'));assert.equal(joins,1);
 await a.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Live 2-player'));
 await a.waitForTimeout(settle);assert.equal(last[0].players.length,2);assert.equal(last[1].players.length,2);
 const x=last[1].players[0].x;
 await a.keyboard.down('ArrowRight');await a.waitForTimeout(hold);await a.keyboard.up('ArrowRight');await a.waitForTimeout(settle);
 assert.ok(last[1].players[0].x>x+50,'remote sees real keyboard movement');
 const bx=last[0].players[1].x,box=await b.locator('.well').boundingBox();const cdp=await contexts[1].newCDPSession(b);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width*.1,y:box.y+box.height/2}]});await b.waitForTimeout(hold);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await b.waitForTimeout(settle);assert.ok(last[0].players[1].x<bx-50,'remote sees actual touch movement');
 await a.keyboard.press('Space');
 const deadline=Date.now()+6500;let localDodge=false,remoteDodge=false;
 while(Date.now()<deadline&&(!localDodge||!remoteDodge)){
   localDodge ||= last[0]?.players[0].cooldown>0;
   remoteDodge ||= last[1]?.players[0].cooldown>0;
   await a.waitForTimeout(80);
 }
 assert.ok(localDodge&&remoteDodge,'both seats observed actual server cooldown');
 const result=await a.evaluate(async room=>{const r=await fetch('/api/aura-room',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+'A'.repeat(43)},body:JSON.stringify({action:'poll',room,seq:999,x:0,y:0,dodge:false})});return r.status},code);assert.equal(result,404);
 const third=await a.evaluate(async room=>{const r=await fetch('/api/aura-room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'join',room})});return r.status},code);assert.equal(third,404);
 await a.screenshot({path:'/tmp/lity-aura-duel-desktop.png',fullPage:true});await b.screenshot({path:'/tmp/lity-aura-duel-mobile.png',fullPage:true});
 await b.locator('#leave').click();await a.waitForFunction(()=>document.querySelector('#status').textContent.includes('Opponent disconnected'));await a.waitForTimeout(settle);assert.equal(last[0].phase,'disconnected');assert.equal(await a.locator('#match').getByRole('link',{name:'Solo practice'}).getAttribute('href'),'../index.html');await a.locator('#leave').click();await a.locator('#create').waitFor({state:'visible'});assert.equal(await a.locator('#create').isEnabled(),true);
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 console.log('PASS real private two-browser match: join, remote keyboard and touch movement, synchronized cooldown, unauthorized poll and third seat rejected, leave propagated, no external requests or errors');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});


