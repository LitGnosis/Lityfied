'use strict';
// Run with Chromium: PLAYWRIGHT_MODULE=playwright CHROMIUM_PATH=/usr/bin/chromium node scripts/global-localization-smoke.cjs
const assert = require('node:assert/strict');
const {streamHomeCopy,streamKeys} = require('../src/data/stream-home-copy.ts');
const {storyCopy} = require('../src/data/translations.js');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.LITYFIED_SMOKE_URL || 'http://127.0.0.1:4883';
const otherLanguages = ['es', 'pt', 'fr', 'hi', 'ja', 'ar', 'de', 'ko', 'id'];
const familyPages = ['/universe/glowville-lanterns.html', '/universe/glowville-game.html'];
const otherOrigin = raw => new URL(raw).origin !== new URL(base).origin;
(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH || undefined, args:['--disable-dev-shm-usage']});
  try {
    for (const width of [390,1440]) {
      const ctx = await browser.newContext({viewport:{width,height:860},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
      const p = await ctx.newPage(), pageErrors = [];
      p.on('pageerror', error => pageErrors.push(error.message));
      await p.addInitScript(() => {
        window.globalSmokeShifts = [];
        new PerformanceObserver(entries => {
          window.globalSmokeShifts.push(...entries.getEntries().filter(x => !x.hadRecentInput).map(x => x.value));
        }).observe({type:'layout-shift', buffered:true});
      });
      await p.goto(base+'/', {waitUntil:'domcontentloaded'});
      for (const locale of otherLanguages) {
        assert(await p.locator('a[href="/'+locale+'"]').count(), 'Missing locale link '+locale);
      }
      // The current compact language picker is a disclosure; exercise the
      // real visible links rather than bypassing the interaction or clicking a hidden anchor.
      for (const locale of ['en', ...otherLanguages]) {
        const path=locale==='en'?'/':'/'+locale;
        if(locale!=='en'){
          await p.locator('.language-picker summary').click();
          assert(await p.locator('.language-picker a[href="'+path+'"]').isVisible(), 'Language link hidden: '+locale);
          const [res]=await Promise.all([
            p.waitForResponse(response=>response.url()===base+path&&response.request().isNavigationRequest()),
            p.locator('.language-picker a[href="'+path+'"]').click()
          ]);
          assert.equal(res.status(),200,locale);
          await p.waitForURL(base+path);
        }
        await p.locator('h1').waitFor();
        assert.match(await p.locator('html').getAttribute('lang'),new RegExp('^'+locale+'(?:-|$)','i'));
        assert(await p.locator('link[rel="canonical"]').count());
        assert(await p.locator('link[hreflang="x-default"]').count());
        if(locale==='ar') assert.equal(await p.locator('html').getAttribute('dir'),'rtl');
        const cards=p.locator('.work');
        assert.equal(await cards.count(),3,locale);
        assert.deepEqual(await cards.locator('h3').allTextContents(),['The Programming','The Borrowed Door','Vespera and the Seventh Window']);
        assert.equal(await p.locator('[data-story-copy=programming]').innerText(),storyCopy[locale].programming);
        const expected=streamHomeCopy(locale);
        for(const key of streamKeys){
          const copy=p.locator('[data-stream-copy="'+key+'"]'),aria=p.locator('[data-stream-aria="'+key+'"]');
          assert((await copy.count())+(await aria.count())>0,'Missing rendered marker: '+key);
          for(const actual of await copy.allTextContents())assert.equal(actual.trim(),expected[key],locale+'/'+key);
          for(const node of await aria.all())assert.equal(await node.getAttribute('aria-label'),expected[key],locale+'/'+key);
        }
        assert.equal(await p.locator('.language-picker [aria-current=page]').count(),1);
        assert.equal(await p.locator('.language-picker [aria-current=page]').getAttribute('href'),path);
        if(locale!=='en'){
          for(const key of ['programming','borrowedSynopsis','vesperaSynopsis']){
            const rendered=key==='programming'?await p.locator('[data-story-copy=programming]').innerText():await p.locator('[data-stream-copy="'+key+'"]').innerText();
            assert.notEqual(rendered,key==='programming'?storyCopy.en.programming:streamHomeCopy('en')[key], 'Untranslated current card: '+locale+'/'+key);
          }
        }
        const layout=await p.evaluate(() => ({fits:document.documentElement.scrollWidth<=innerWidth,shift:globalSmokeShifts.reduce((x,y)=>x+y,0)}));
        assert(layout.fits,'Horizontal overflow '+locale+' at '+width);
        assert(layout.shift<0.1,'Unexpected layout shift '+locale+' at '+width+' ('+layout.shift+')');
      }
      for (const route of ['/guild','/channel-matrix.html']) {
        const res=await p.goto(base+route,{waitUntil:'domcontentloaded'});
        assert.equal(res?.status(),200,route);
        assert(await p.locator('h1').count(),route);
      }
      assert.deepEqual(pageErrors,[],'JavaScript errors in adult views');
      await ctx.close();
      for (const route of familyPages) {
        const fctx=await browser.newContext({viewport:{width,height:860}});
        const req=[], familyErrors=[];
        fctx.on('request', event=>req.push(event.url()));
        const f=await fctx.newPage();
        f.on('pageerror', e=>familyErrors.push(e.message));
        const res=await f.goto(base+route,{waitUntil:'load'});
        assert.equal(res?.status(),200,route);
        assert(!req.some(otherOrigin), 'Family route made cross-origin requests');
        for (const url of req) assert(!/\/(?:creator-affiliate|global-localization|localization|passport|channel-matrix)\b/.test(new URL(url).pathname),'Family route loaded adult code');
        assert.deepEqual(await fctx.cookies(),[], 'Family cookies present');
        assert.deepEqual(await f.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0], 'Family storage present');
        assert.equal(await f.locator('a[href*="channel-matrix"],a[href*="affiliate-onboarding"]').count(),0,'Family route links into adult affiliates');
        assert.deepEqual(familyErrors,[], 'JavaScript errors in family view');
        await fctx.close();
      }
      console.log(width+': all ten localized home pages, language disclosure navigation, three exact current synopses, localized controls/ARIA, original titles, metadata, adult endpoints and isolated family network/storage PASS');
    }
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
