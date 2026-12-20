"""Verify all three actual playable Lil Lit boards and standalone family isolation."""
from os import environ
from playwright.sync_api import sync_playwright
origin=environ['MEMORY_ORIGIN']
path='/family/lil-lit-memory/'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=environ.get('CHROMIUM'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--single-process','--no-zygote'])
 ctx=browser.new_context();page=ctx.new_page();cdp=ctx.new_cdp_session(page)
 errors=[];requests=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 page.on('request',lambda r:requests.append(r.url))
 page.add_init_script("""window.bad=[];window.osc=0;
 const orig=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...x){window.osc++;return orig.apply(this,x)};
 for(const name of ['getItem','setItem','removeItem','clear'])Storage.prototype[name]=function(){window.bad.push('storage')};
 Object.defineProperty(document,'cookie',{get(){window.bad.push('cookie read');return ''},set(){window.bad.push('cookie write');}});
 window.fetch=()=>{window.bad.push('fetch');throw Error('Unexpected fetch')};navigator.sendBeacon=()=>{window.bad.push('beacon');return false};
 if(navigator.serviceWorker)navigator.serviceWorker.register=()=>{window.bad.push('worker');return Promise.reject(Error('Unexpected worker'))};
 if(window.indexedDB)indexedDB.open=()=>{window.bad.push('IndexedDB');throw Error('Unexpected database')};""")
 for w,h in [(320,568),(390,844),(430,932),(768,1024),(844,390),(1024,768),(1366,768),(1440,900)]:
  page.set_viewport_size({'width':w,'height':h})
  touch=w==390;keyboard=w==1440;cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':touch})
  response=page.goto(origin+path+'index.html');assert response.status==200
  headers=response.headers;assert headers['cache-control']=='no-store' and headers['referrer-policy']=='no-referrer' and 'set-cookie' not in headers
  assert "connect-src 'none'" in headers['content-security-policy'] and "worker-src 'none'" in headers['content-security-policy']
  assert page.locator('script').get_attribute('integrity') in headers['content-security-policy']
  assert page.evaluate("document.documentElement.scrollWidth===innerWidth")
  assert not ctx.cookies() and not page.evaluate("window.bad")
  assert page.locator('a, iframe, form[action]').count()==0
  def target(i):
   return page.locator('#grid button').nth(i)
  def activate(loc):
   if keyboard:loc.press('Enter');return
   if not touch:loc.click();return
   loc.scroll_into_view_if_needed()
   r=loc.bounding_box();pt={'x':r['x']+r['width']/2,'y':r['y']+r['height']/2}
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pt]})
   cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  goal={390:('garden',4),768:('trail',6),1440:('lantern',8)}.get(w)
  if not goal:
   print(f'{w}×{h}: isolated family route and layout',flush=True)
   continue
  slug,pair_count=goal
  page.locator('#board-choice').select_option(slug)
  assert page.locator('#grid button').count()==2*pair_count
  assert page.locator('#grid use').count()==0
  assert page.locator('#done').is_hidden() and page.locator('#progress').text_content()==f'0 of {pair_count} pairs'
  if keyboard:
   target(0).focus();page.keyboard.press('ArrowRight')
   assert page.evaluate('document.activeElement.dataset.card')=='1'
   activate(page.locator('#sound'));assert page.evaluate('window.osc')>0
   activate(page.locator('#sound'));assert page.locator('#sound').get_attribute('aria-pressed')=='false'
  seen={};found=set();mismatch_test=False
  for _ in range(90):
   if len(found)==2*pair_count:break
   remain=[i for i in range(2*pair_count) if i not in found]
   pair=next(((i,j) for i in remain for j in remain if i<j and i in seen and seen[i]==seen.get(j)),None)
   if pair:
    i,j=pair
    activate(target(i))
   else:
    i=next(n for n in remain if n not in seen)
    activate(target(i))
    seen[i]=target(i).get_attribute('aria-label').split(', ')[1]
    j=next((n for n in remain if n!=i and seen.get(n)==seen[i]),None)
    if j is None:j=next(n for n in remain if n!=i and n not in seen)
   for _ in range(12):
    if target(i).locator('use').evaluate("(e)=>e.getBBox().width")>0: break
    page.wait_for_timeout(50)
   else: raise AssertionError("Picture failed to paint")
   activate(target(j))
   seen[j]=target(j).get_attribute('aria-label').split(', ')[1]
   if seen[j]==seen[i]:found.update([i,j])
   else:
    assert page.locator('#hide').is_visible()
    if not mismatch_test:
     page.wait_for_timeout(180)
     assert target(i).locator('use').count()==1
     mismatch_test=True
    activate(page.locator('#hide'))
    assert target(i).locator('use').count()==0 and target(j).locator('use').count()==0
   if len(found)<2*pair_count:assert page.locator('#done').is_hidden()
  assert len(found)==2*pair_count
  assert page.locator('#done').is_visible() and page.locator('#progress').text_content()==f'{pair_count} of {pair_count} pairs'
  activate(page.locator('#again'))
  assert page.locator('#done').is_hidden() and page.locator('#progress').text_content()==f'0 of {pair_count} pairs'
  assert page.locator('#grid use').count()==0
  assert not ctx.cookies() and not page.evaluate("window.bad")
  print(f'{w}×{h}: all {pair_count} genuine pairs matched ({slug}), unmatched cards wait, correct finish, clean replay',flush=True)
 assert not errors,errors
 assert all(r.startswith(origin+path) for r in requests),requests
 browser.close()
