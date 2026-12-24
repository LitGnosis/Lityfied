'use strict';
// Optional browser QA using a supplied Playwright module and a local browser.
// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/screening-progress-browser.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../public');
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mp4':'video/mp4','.vtt':'text/vtt','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg'};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 const size=fs.statSync(file).size,m=mime[path.extname(file)]||'application/octet-stream';
 const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
 let start=0,end=size-1,code=200;
 if(range){start=Number(range[1]);end=range[2]?Math.min(Number(range[2]),end):end;code=206;}
 if(start<0||start>end||start>=size){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return;}
 const headers={'Content-Type':m,'Accept-Ranges':'bytes','Content-Length':end-start+1,'Cache-Control':'no-store'};
 if(code===206)headers['Content-Range']=`bytes ${start}-${end}/${size}`;
 res.writeHead(code,headers);if(req.method==='HEAD')return res.end();fs.createReadStream(file,{start,end}).pipe(res);
});
const key='lityfied.screening-progress.v1';
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/universe/';
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,headless:true,args:['--no-sandbox']});
 const pageTitle=slug=>base+'watch-'+slug+'.html';
 const episode='programming-episode-one';
 const current=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);
 async function seek(page,s){await page.evaluate(s=>{const v=document.querySelector('video[data-screening-title]');v.currentTime=s},s);await page.waitForFunction(s=>{const v=document.querySelector('video[data-screening-title]');return v.readyState>=1&&!v.seeking&&Math.abs(v.currentTime-s)<1},s);}
 async function open(page,slug){await page.goto(pageTitle(slug));await page.locator('[data-screening-progress]').waitFor();await page.waitForFunction(()=>document.querySelector('video').readyState>=1);}
 try {
  for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
   const context=await browser.newContext({viewport});const page=await context.newPage();
   await open(page,episode);
   assert.equal(await current(page),null,'no implicit persistence');
   assert.equal(await page.locator('[data-resume-title]').isVisible(),false);
   await page.locator('[data-screening-rate]').selectOption('1.25');
   assert.equal(await page.locator('video').evaluate(v=>v.playbackRate),1.25);
   await page.locator('[data-screening-captions]').selectOption('0');
   await page.waitForFunction(()=>document.querySelector('video').textTracks[0].mode==='showing');
   await page.locator('[data-screening-captions]').selectOption('off');
   await page.locator('[data-remember]').check();
   await seek(page,54);await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).positions['programming-episode-one']?.second===54,key);
   await open(page,episode);
   assert.equal(await page.locator('video').evaluate(v=>v.currentTime),0,'no unrequested seek');
   await page.locator('[data-resume-title]').click();
   await page.waitForFunction(()=>Math.abs(document.querySelector('video').currentTime-54)<1&&!document.querySelector('video').seeking);
   assert.equal(await page.locator('video').evaluate(v=>v.paused),true,'resume does not autoplay');
   await open(page,'borrowed-door');await seek(page,12);
   await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).positions['borrowed-door']?.second===12,key);
   await page.goto(base+'screening-slate.html');assert.equal(await page.locator('[data-progress-list] li a').count(),2);
   assert.ok(await page.locator('[data-progress-list] li a').first().getAttribute('href')==='/universe/watch-borrowed-door.html');
   assert.ok(await page.locator('[data-progress-list]').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await page.goto(base+'tv.html');assert.equal(await page.locator('[data-progress-list] li a').count(),2);
   // Existing progress opt-in does not grant recently-watched consent.
   if(!await page.locator('.resume-discovery').evaluate(x=>x.open))await page.locator('.resume-discovery summary').click();
   assert.equal(await page.locator('[data-recent-remember]').isChecked(),false);
   assert.equal(await page.locator('[data-recent-list] li a').count(),0);
   await page.locator('[data-recent-remember]').check();
   await open(page,'borrowed-door');
   await seek(page,32);
   await page.locator('video').evaluate(v=>v.play());
   await page.waitForFunction(k=>!!JSON.parse(localStorage.getItem(k)).recent?.['borrowed-door'],key);
   await page.goto(base+'tv.html');if(!await page.locator('.resume-discovery').evaluate(x=>x.open))await page.locator('.resume-discovery summary').click();
   assert.equal(await page.locator('[data-recent-list] li a').count(),1);
   assert.equal(await page.locator('[data-recent-list] li a').first().getAttribute('href'),'/universe/watch-borrowed-door.html');
   await page.locator('[data-clear-recent]').click();assert.equal(await page.locator('[data-recent-list] li a').count(),0);
   await page.locator('[data-recent-remember]').uncheck();
   assert.equal((await current(page)).recentEnabled,false);
   await page.locator('button[data-tv-program="1"]').click();
   assert.equal(await page.locator('#lityfied-tv-title-page').getAttribute('href'),'/universe/watch-studio-ident.html');
   await open(page,'borrowed-door');await seek(page,33);
   await page.waitForFunction(k=>!JSON.parse(localStorage.getItem(k)).positions['borrowed-door'],key);
   await open(page,episode);await page.locator('[data-restart-title]').click();
   assert.equal(await page.locator('[data-resume-title]').isVisible(),false);
   assert.equal(await page.locator('video').evaluate(v=>v.currentTime),0);
   await page.locator('video').evaluate(v=>v.play());await seek(page,50);
   await page.waitForFunction(k=>!!JSON.parse(localStorage.getItem(k)).positions['programming-episode-one'],key);
   await page.locator('[data-clear-progress]').click();
   await new Promise(r=>setTimeout(r,1200));
   assert.equal(Object.keys((await current(page)).positions).length,0,'clear does not instantly recreate while playing');
   const tab=await context.newPage();await tab.goto(base+'screening-slate.html');
   await tab.locator('[data-remember]').uncheck();
   await page.waitForFunction(()=>!document.querySelector('[data-remember]').checked);
   await page.locator('video').evaluate(v=>{v.pause();v.currentTime=65});
   await seek(page,65);
   assert.equal(await current(page),null,'cross-tab opt-out is authoritative');
   await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({enabled:true,positions:{
    'programming-episode-one':{second:40,updatedAt:Date.now()},
    'borrowed-door':{second:6,updatedAt:Date.now()-91*86400000},
    'https://evil.invalid':{second:5,updatedAt:Date.now()},
    'studio-ident':{second:200,updatedAt:Date.now()}
   }})),key);
   await page.goto(base+'screening-slate.html');assert.equal(await page.locator('[data-progress-list] li a').count(),1,'only valid current allowlisted titles survive');
   assert.equal(await page.locator('[data-progress-list] li a').first().getAttribute('href'),'/universe/watch-programming-episode-one.html');
   await page.goto(base+'glowville-lanterns.html');assert.equal(await page.locator('[data-screening-progress],script[src*="screening-progress"]').count(),0,'family unaffected');
   await context.close();console.log(viewport.width+'px: opt-in, durable resume, no autoplay, captions/speed, TV and slate, complete, restart, clear, cross-tab disable, invalid data and family isolation passed.');
  }
  const context=await browser.newContext();await context.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked');}}));
  const p=await context.newPage();await open(p,episode);
  await p.locator('[data-remember]').click();
  assert.equal(await p.locator('[data-remember]').isDisabled(),true);assert.match(await p.locator('[data-progress-status]').textContent(),/unavailable/);
  await p.locator('video').evaluate(v=>v.play());await p.waitForFunction(()=>document.querySelector('video').currentTime>0.15);
  await context.close();console.log('Blocked browser storage: playback survives, no saved data assumed.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
