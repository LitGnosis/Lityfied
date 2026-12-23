const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict');
const URL='http://127.0.0.1:19187/universe/games/sovereign-aura/';
(async()=>{const browser=await chromium.launch({executablePath:'/tmp/lityfied-release-20261222/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
let checks=0;
try{
 for(const mobile of [false,true]){
  const con=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1100,height:900},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  const p=await con.newPage();const errors=[],external=[];p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:19187/'))external.push(r.url())});
  await p.goto(URL);await p.locator('#start').click();await p.waitForTimeout(130);
  const capture=()=>p.locator('#arena').evaluate(c=>c.toDataURL());
  let first=await capture();
  if(mobile){
   const box=await p.locator('.well').boundingBox();const client=await con.newCDPSession(p);
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width*.88,y:box.y+box.height/2}]});
   await p.waitForTimeout(700);
   await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   assert.equal(await p.locator('#knob').evaluate(el=>el.style.transform),'translate(0px, 0px)');checks++;
  } else {
   await p.keyboard.down('ArrowRight');await p.waitForTimeout(700);await p.keyboard.up('ArrowRight');
  }
  assert.notEqual(await capture(),first);checks++;
  // A fresh click or key activates actual dodge; inspect cooldown instead of mock state.
  if(mobile)await p.locator('#dash').tap();else await p.keyboard.press('Space');
  await p.waitForTimeout(200);
  assert.match(await p.locator('#dash').innerText(),/s$/);checks++;
  await p.locator('#pause').click();let paused=await p.locator('#timer').innerText();await p.waitForTimeout(1200);assert.equal(await p.locator('#timer').innerText(),paused);checks++;
  await p.locator('#pause').click();await p.waitForTimeout(200);
  await p.locator('#mute').click();assert.equal(await p.locator('#mute').getAttribute('aria-pressed'),'true');checks++;
  await p.screenshot({path:mobile?'tests/mobile.png':'tests/desktop.png',fullPage:true});
  await p.locator('#restart').click();assert.equal(await p.locator('#score').innerText(),'0');assert.equal(await p.locator('#aura').innerText(),'12');checks+=2;
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);checks++;
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);checks+=2;
  console.log(mobile?'mobile touch: verified':'desktop keyboard: verified');
  await con.close();
 }
 console.log('PASS',checks,'browser assertions');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
